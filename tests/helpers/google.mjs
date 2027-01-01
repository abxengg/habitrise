// Runs the form receiver (scripts/google-apps-script/Code.gs) outside Google. Code.gs runs unchanged; this file is a
// small stand-in for the Google services it uses, with a spreadsheet and a mailbox the tests can look into.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const code = readFileSync(new URL('../../scripts/google-apps-script/Code.gs', import.meta.url), 'utf8');

export function startReceiver({ properties = {} } = {}) {
  let now = Date.parse('2027-01-04T06:00:00+05:30');
  const tabs = new Map();
  const mails = [];
  const logs = [];
  const cache = new Map();
  const broken = { sheet: false, mail: false }; // set to true to make that service fail, as Google's sometimes do
  const lock = { held: false, mailsWhileHeld: 0, rowsOutside: 0, beforeGranted: null };
  let failing = null; // the name of one call that fails the next time it's used
  const check = (service, call) => {
    if (call && call === failing) { failing = null; throw new Error(`Service ${service} timed out`); }
    if (broken[service]) throw new Error(`Service ${service} timed out`);
  };

  // What a cell shows: a leading apostrophe means "this is text" and isn't displayed
  const shown = v => (typeof v === 'object' && v ? new Date(+v).toISOString() : String(v ?? '').replace(/^'/, ''));

  const newTab = name => {
    const rows = [];
    const range = (r, c, height = 1, width = 1) => {
      const self = {
        setValue: v => { check('sheet'); rows[r - 1][c - 1] = v; return self; },
        setValues: values => { check('sheet'); values.slice(0, height).forEach((line, i) => { const row = (rows[r - 1 + i] ??= []); line.slice(0, width).forEach((v, j) => (row[c - 1 + j] = v)); }); return self; },
        setFontWeight: () => self, setBackground: () => self, setFontColor: () => self,
      };
      return self;
    };
    return {
      rows,
      appendRow: row => { check('sheet', 'appendRow'); if (!lock.held && name !== 'Not saved') lock.rowsOutside++; rows.push([...row]); },
      getLastRow: () => rows.length,
      getLastColumn: () => Math.max(0, ...rows.map(r => r.length)),
      getRange: range,
      getDataRange: () => ({ getDisplayValues: () => rows.map(r => r.map(shown)) }),
      setFrozenRows: () => {},
    };
  };
  const spreadsheet = {
    getSheetByName: name => { check('sheet'); return tabs.get(name) ?? null; },
    insertSheet: name => { check('sheet'); tabs.set(name, newTab(name)); return tabs.get(name); },
    getUrl: () => 'https://docs.google.com/spreadsheets/d/test/edit',
  };
  const scriptCache = {
    get: key => { const hit = cache.get(key); return hit && hit.until > now ? hit.value : null; },
    put: (key, value, seconds) => cache.set(key, { value: String(value), until: now + seconds * 1000 }),
  };
  const scriptLock = {
    waitLock: () => { const first = lock.beforeGranted; lock.beforeGranted = null; first?.(); lock.held = true; },
    releaseLock: () => { lock.held = false; },
  };

  const context = vm.createContext({
    clock: () => now,
    console: { error: e => logs.push(String(e)), log: () => {}, warn: () => {} },
    PropertiesService: { getScriptProperties: () => ({ getProperty: key => properties[key] ?? null }) },
    CacheService: { getScriptCache: () => scriptCache },
    LockService: { getScriptLock: () => scriptLock },
    SpreadsheetApp: { getActiveSpreadsheet: () => spreadsheet, flush: () => {} },
    MailApp: { sendEmail: mail => { if (lock.held) lock.mailsWhileHeld++; check('mail'); mails.push({ ...mail }); } },
    ContentService: { MimeType: { JSON: 'application/json' }, createTextOutput: text => ({ text, setMimeType(type) { this.type = type; return this; } }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (algorithm, text) => [...createHash(algorithm).update(text).digest()],
      base64EncodeWebSafe: bytes => Buffer.from(bytes).toString('base64url'),
    },
  });
  vm.runInContext('Date = class extends Date { constructor(...a) { a.length ? super(...a) : super(clock()); } static now() { return clock(); } };', context);
  vm.runInContext(code, context, { filename: 'Code.gs' });

  return {
    /** Sends a request the way the website does and returns the receiver's answer. */
    post: body => JSON.parse(context.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text),
    get: () => JSON.parse(context.doGet().text),
    raw: event => JSON.parse(context.doPost(event).text),
    /** The rows of a tab, each as { column label: what the cell shows }. */
    rows: name => { const [head = [], ...rest] = tabs.get(name)?.rows ?? []; return rest.map(r => Object.fromEntries(head.map((h, i) => [h, shown(r[i])]))); },
    /** The same, but exactly as written, including the apostrophe that marks a value as text. */
    written: name => (tabs.get(name)?.rows ?? []).slice(1),
    header: name => tabs.get(name)?.rows[0],
    addTab: (name, rows) => { tabs.set(name, newTab(name)); tabs.get(name).rows.push(...rows); },
    tabNames: () => [...tabs.keys()],
    later: seconds => { now += seconds * 1000; },
    failOnce: call => { failing = call; },
    mails, logs, broken, lock,
  };
}
