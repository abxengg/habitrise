/**
 * HabitRise form receiver — Google Apps Script web app.
 *
 * Every Register / Interest / Newsletter submission from the website:
 *   1. is saved as a row in this Google Sheet FIRST (so nothing is ever lost),
 *   2. is then emailed to NOTIFY_EMAIL,
 *   3. gets its "Email status" cell set to "sent" or "failed: <reason>".
 * If the row can't be written, the details are emailed instead and the visitor is asked to try again.
 * The "Not saved" tab notes every request that didn't become a row and why, without personal details.
 *
 * Setup (once): see scripts/google-apps-script/SETUP.md in the website repo.
 */

// Safety limits
const MAX_BODY = 10000;                 // characters per submission
const MAX_PER_MINUTE = 100;             // submissions per minute, across the whole site (a full classroom fits)
const DUPLICATE_WINDOW_SECONDS = 30;    // exactly the same details within this window are saved once (a double click)
const MAX_NOTES_PER_MINUTE = 30;        // lines per minute in the "Not saved" tab, so bots can't fill it
const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[A-Za-z]{2,24}$/;
const PHONE_RE = /^\+?[0-9][0-9 ()-]{6,18}$/;

// Who gets an email for every submission (comma-separate several addresses). The GitHub deploy fills in
// DEFAULT_NOTIFY_EMAIL from the CMS (Site settings → Forms). A NOTIFY_EMAIL script property, if set, wins over it.
const DEFAULT_NOTIFY_EMAIL = 'manimitit@gmail.com';
const NOTIFY_EMAIL = PropertiesService.getScriptProperties().getProperty('NOTIFY_EMAIL') || DEFAULT_NOTIFY_EMAIL;

// Sheet tabs and their columns. "Timestamp" is added first and "Email status" last, automatically.
const FORMS = {
  register: {
    sheet: 'Registrations',
    subject: d => `New registration: ${d.name} (${d.plan === 'student' ? 'Student' : 'Professional'})`,
    fields: [
      ['plan', 'Plan'], ['name', 'Name'], ['email', 'Email'], ['phone', 'WhatsApp'], ['college', 'College / school'],
      ['city', 'City'], ['age', 'Age'], ['occupation', 'Occupation'], ['source', 'Heard from'], ['consent', 'Consent'], ['collegeEmail', 'College email'], ['page', 'Page'],
    ],
  },
  riseread: {
    sheet: 'Rise & Read',
    subject: d => `Rise & Read sign-up: ${d.name} (${d.plan || d.iam || '—'})`,
    fields: [['plan', 'Plan'], ['name', 'Name'], ['phone', 'WhatsApp'], ['email', 'Email'], ['iam', 'I am a'], ['organisation', 'College / company'], ['collegeEmail', 'College email'], ['page', 'Page'], ['memberCheck', 'Member check']],
  },
  newsletter: {
    sheet: 'Newsletter',
    subject: d => `New newsletter subscriber: ${d.email}`,
    required: ['email'],
    fields: [['email', 'Email'], ['name', 'First name'], ['page', 'Page']],
  },
  interest: {
    sheet: 'Interest',
    subject: d => `New interest: ${d.name} — ${d.service}`,
    fields: [
      ['service', 'Service'], ['name', 'Name'], ['phone', 'WhatsApp'], ['email', 'Email'],
      ['organisation', 'College / company'], ['message', 'Message'], ['page', 'Page'],
    ],
  },
};

function doPost(e) {
  const raw = (e && e.postData && e.postData.contents) || '';
  let data = {};
  const refuse = (error, details) => { noteNotSaved(data, details || error); return json({ ok: false, error: error }); };

  if (raw.length > MAX_BODY) return refuse('too large');
  try { data = JSON.parse(raw || '{}'); } catch (err) { return refuse('bad request'); }
  if (!data || typeof data !== 'object' || Array.isArray(data)) { data = {}; return refuse('bad request'); }

  // bots fill the hidden "website" field: pretend all is well, save nothing
  if (clean(data.website)) { noteNotSaved(data, 'looks like a bot: it filled in the hidden field'); return json({ ok: true, emailStatus: 'sent' }); }

  const form = Object.prototype.hasOwnProperty.call(FORMS, data.form) ? FORMS[data.form] : null;
  if (!form) return refuse('unknown form');

  // keep only the fields this form stores, each cleaned and length-capped
  const d = {};
  form.fields.forEach(([key]) => { d[key] = clean(data[key], key === 'message' ? 1000 : 200); });
  if (d.page && !/^'?https:\/\//.test(d.page)) d.page = '';

  const missing = form.required
    ? form.required.some(k => !d[k])
    : !d.name || (!d.phone && !d.email); // register / interest / riseread: name + a way to reach them
  if (missing) return refuse('missing required details');
  if (d.email && !EMAIL_RE.test(plain(d.email))) return refuse('invalid email');
  if (d.phone && !PHONE_RE.test(plain(d.phone))) return refuse('invalid phone');
  if (d.collegeEmail && !EMAIL_RE.test(plain(d.collegeEmail))) return refuse('invalid college email');

  // flood protection
  const cache = CacheService.getScriptCache();
  const minute = 'n:' + Math.floor(Date.now() / 60000);
  const count = Number(cache.get(minute) || 0);
  if (count >= MAX_PER_MINUTE) return refuse('busy, please try again in a minute');
  cache.put(minute, String(count + 1), 120);

  // Rise & Read "HabitRise member" (free) claims are checked against past registrations.
  // The result goes only to the Sheet and the notification email, never back to the visitor,
  // so the form can't be used to find out who is a member.
  if (data.form === 'riseread') d.memberCheck = /member/i.test(plain(d.plan)) ? memberCheck(d) : '';

  // 1) save the row first. One submission at a time, so rows never collide; nothing slow happens while the others wait.
  const clickKey = 'd:' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, data.form + JSON.stringify(d), Utilities.Charset.UTF_8));
  const row = [new Date(), ...form.fields.map(([key]) => d[key]), 'pending'];
  const lock = LockService.getScriptLock();
  let sheet, rowIndex, failure;
  try {
    lock.waitLock(20000);
    if (cache.get(clickKey)) return json({ ok: true, emailStatus: 'sent', duplicate: true });
    sheet = getSheet(form);
    sheet.appendRow(row);
    rowIndex = sheet.getLastRow();
    cache.put(clickKey, '1', DUPLICATE_WINDOW_SECONDS); // only once it's saved: a retry after a failure is not a double click
  } catch (err) {
    console.error(err); // the details stay in the Apps Script log, never in the reply
    failure = reason(err);
  } finally {
    lock.releaseLock();
  }
  if (failure) {
    notify(form, d, failure); // the team still gets the details
    return refuse('could not save, please try again', 'could not save: ' + failure);
  }

  // 2) then try the email, and 3) record what happened
  const emailStatus = notify(form, d);
  try { sheet.getRange(rowIndex, row.length).setValue(emailStatus); } catch (err) { console.error(err); }
  return json({ ok: true, emailStatus: emailStatus === 'sent' ? 'sent' : 'failed' });
}

// Emails a submission to the team. Returns what belongs in the "Email status" column.
function notify(form, d, notSavedBecause) {
  try {
    const lines = form.fields.map(([key, label]) => `<tr><td style="padding:4px 12px 4px 0;color:#666">${escapeHtml(label)}</td><td style="padding:4px 0"><b>${escapeHtml(plain(d[key]) || '—')}</b></td></tr>`).join('');
    const intro = notSavedBecause
      ? `<b>This one is NOT in the Sheet</b> (${escapeHtml(notSavedBecause)}). The visitor was asked to try again, so check whether they did, or add it by hand.`
      : 'A new submission arrived from the HabitRise website.';
    MailApp.sendEmail({
      to: NOTIFY_EMAIL,
      subject: oneLine((notSavedBecause ? 'NOT SAVED: ' : '') + form.subject(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, plain(v)])))),
      htmlBody: `<p>${intro}</p><table>${lines}</table>` + (notSavedBecause ? '' : `<p><a href="${escapeHtml(SpreadsheetApp.getActiveSpreadsheet().getUrl())}">Open the sheet</a></p>`),
      replyTo: d.email ? plain(d.email) : undefined,
      name: 'HabitRise Website',
    });
    return 'sent';
  } catch (err) {
    return 'failed: ' + reason(err);
  }
}

// One line in the "Not saved" tab: when, which form, why and on which page. No names, emails or phone numbers.
function noteNotSaved(data, why) {
  try {
    const cache = CacheService.getScriptCache();
    const minute = 'l:' + Math.floor(Date.now() / 60000);
    const count = Number(cache.get(minute) || 0);
    if (count >= MAX_NOTES_PER_MINUTE) return;
    cache.put(minute, String(count + 1), 120);
    const page = (clean(data.page).match(/^https:\/\/[^?#]+/) || [''])[0];
    getTab('Not saved', ['Timestamp', 'Form', 'What happened', 'Page']).appendRow([new Date(), clean(data.form, 40), clean(why), page]);
  } catch (err) {
    console.error(err); // a note must never get in the way of the answer
  }
}

// Visiting the web-app URL in a browser just confirms it's running.
function doGet() {
  return json({ ok: true, service: 'HabitRise form receiver' });
}

// Looks for the same WhatsApp number (last 10 digits) or email in the Registrations tab.
function memberCheck(d) {
  try {
    const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(FORMS.register.sheet);
    if (!sh || sh.getLastRow() < 2) return 'NOT FOUND - no registrations to check against';
    const values = sh.getDataRange().getDisplayValues();
    const head = values[0];
    const ec = head.indexOf('Email'), pc = head.indexOf('WhatsApp');
    const email = plain(d.email).toLowerCase();
    const phone = plain(d.phone).replace(/\D/g, '').slice(-10);
    for (let r = 1; r < values.length; r++) {
      const e2 = ec >= 0 ? String(values[r][ec]).replace(/^'/, '').trim().toLowerCase() : '';
      const p2 = pc >= 0 ? String(values[r][pc]).replace(/\D/g, '').slice(-10) : '';
      const how = email && e2 === email ? 'email' : phone.length === 10 && p2 === phone ? 'WhatsApp' : '';
      if (how) return `OK - matches Registrations row ${r + 1} (${how})`;
    }
    return 'NOT FOUND - check before confirming the free seat';
  } catch (err) {
    return 'could not check: ' + reason(err);
  }
}

function getSheet(form) {
  return getTab(form.sheet, ['Timestamp', ...form.fields.map(([, label]) => label), 'Email status']);
}

// The tab with this name and header row; both are created when missing.
function getTab(name, header) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sheet.getLastRow() === 0 || sheet.getLastColumn() < header.length) {
    // new, or a form gained a field: (re)write the header row so the labels match the columns
    sheet.getRange(1, 1, 1, header.length).setValues([header]).setFontWeight('bold').setBackground('#121212').setFontColor('#f8af3c');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

// Remove control characters, trim, cap the length, and stop spreadsheet formula injection:
// anything starting with = + - @ (or a tab / carriage return) is stored as plain text.
function clean(v, max) {
  let s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max || 200);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s;
}

// The value without the leading apostrophe added by clean(), for emails and checks.
function plain(s) {
  return String(s || '').replace(/^'/, '');
}

// Email subjects must stay on one line (no header injection) and short.
function oneLine(s) {
  return String(s).replace(/[\r\n\t]+/g, ' ').slice(0, 150);
}

// An error as one short line, for a cell or an email.
function reason(err) {
  return oneLine(err && err.message ? err.message : String(err));
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"'`]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' })[c]);
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
