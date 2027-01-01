// The form receiver (Google Apps Script): what happens to a sign-up after the visitor presses the button.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { startReceiver } from './helpers/google.mjs';

const page = 'https://habitrise.in/register?plan=student';
const register = {
  form: 'register', plan: 'student', name: 'Priya Raman', email: 'priya@example.com', phone: '+91 9876543210', college: 'PSG Tech', city: 'Coimbatore',
  age: '20', occupation: 'College student', source: 'Instagram', consent: 'yes', collegeEmail: 'priya@college.edu', page,
};
const riseread = { form: 'riseread', plan: 'Professional', name: 'Arun Kumar', phone: '+91 9123456780', email: 'arun@example.com', iam: 'Working professional', organisation: 'Acme', collegeEmail: '', page };
const newsletter = { form: 'newsletter', name: 'Meena', email: 'meena@example.com', page };
const interest = { form: 'interest', service: '1:1 Habit Coaching', name: 'Ravi', phone: '+91 9988776655', email: '', organisation: '', message: 'Weekends only, please.', page };

describe('a sign-up becomes a row in the Sheet and an email to the team', () => {
  const cases = [
    { data: register, tab: 'Registrations', subject: 'New registration: Priya Raman (Student)', replyTo: 'priya@example.com', row: {
      Plan: 'student', Name: 'Priya Raman', Email: 'priya@example.com', WhatsApp: '+91 9876543210', 'College / school': 'PSG Tech', City: 'Coimbatore', Age: '20',
      Occupation: 'College student', 'Heard from': 'Instagram', Consent: 'yes', 'College email': 'priya@college.edu', Page: page } },
    { data: riseread, tab: 'Rise & Read', subject: 'Rise & Read sign-up: Arun Kumar (Professional)', replyTo: 'arun@example.com', row: {
      Plan: 'Professional', Name: 'Arun Kumar', WhatsApp: '+91 9123456780', Email: 'arun@example.com', 'I am a': 'Working professional', 'College / company': 'Acme', 'College email': '', Page: page, 'Member check': '' } },
    { data: newsletter, tab: 'Newsletter', subject: 'New newsletter subscriber: meena@example.com', replyTo: 'meena@example.com', row: { Email: 'meena@example.com', 'First name': 'Meena', Page: page } },
    { data: interest, tab: 'Interest', subject: 'New interest: Ravi — 1:1 Habit Coaching', replyTo: undefined, row: {
      Service: '1:1 Habit Coaching', Name: 'Ravi', WhatsApp: '+91 9988776655', Email: '', 'College / company': '', Message: 'Weekends only, please.', Page: page } },
  ];
  for (const c of cases) test(c.tab, () => {
    const r = startReceiver();
    assert.deepEqual(r.post(c.data), { ok: true, emailStatus: 'sent' });
    assert.deepEqual(r.rows(c.tab), [{ Timestamp: '2027-01-04T00:30:00.000Z', ...c.row, 'Email status': 'sent' }]);
    assert.equal(r.mails.length, 1);
    assert.equal(r.mails[0].subject, c.subject);
    assert.equal(r.mails[0].replyTo, c.replyTo);
    for (const value of Object.values(c.row)) assert.ok(r.mails[0].htmlBody.includes(value.replaceAll('&', '&amp;')), `the email leaves out "${value}"`);
    assert.deepEqual(r.tabNames(), [c.tab], 'nothing else is written');
  });

  test('the email goes to the address in the script properties when one is set', () => {
    const r = startReceiver({ properties: { NOTIFY_EMAIL: 'team@example.com' } });
    r.post(register);
    assert.equal(r.mails[0].to, 'team@example.com');
  });

  test('a visitor can leave only a phone number, or only an email', () => {
    const r = startReceiver();
    assert.equal(r.post({ ...interest, email: '' }).ok, true);
    assert.equal(r.post({ ...interest, phone: '', email: 'ravi@example.com' }).ok, true);
    assert.equal(r.rows('Interest').length, 2);
  });

  test('opening the address in a browser shows that it is running', () => {
    assert.deepEqual(startReceiver().get(), { ok: true, service: 'HabitRise form receiver' });
  });
});

describe('no sign-up is lost', () => {
  test('when the email fails, the row is still saved and says why', () => {
    const r = startReceiver();
    r.broken.mail = true;
    assert.deepEqual(r.post(register), { ok: true, emailStatus: 'failed' });
    assert.equal(r.rows('Registrations')[0]['Email status'], 'failed: Service mail timed out');
  });

  for (const [name, fail] of [['the Sheet can’t be opened', r => { r.broken.sheet = true; }], ['the row can’t be written', r => r.failOnce('appendRow')]]) {
    test(`when ${name}, the visitor is told, and trying again right away saves it`, () => {
      const r = startReceiver();
      fail(r);
      assert.deepEqual(r.post(register), { ok: false, error: 'could not save, please try again' });
      r.broken.sheet = false;
      r.later(5);
      assert.equal(r.post(register).ok, true);
      assert.equal(r.rows('Registrations').length, 1, 'the second try was taken for a double click and thrown away');
    });
  }

  test('when saving fails, the team gets the details by email', () => {
    const r = startReceiver();
    r.broken.sheet = true;
    r.post(register);
    assert.equal(r.mails.length, 1);
    assert.equal(r.mails[0].subject, 'NOT SAVED: New registration: Priya Raman (Student)');
    for (const detail of ['Priya Raman', 'priya@example.com', '+91 9876543210', 'Service sheet timed out']) assert.ok(r.mails[0].htmlBody.includes(detail), detail);
  });

  test('a double click is saved once', () => {
    const r = startReceiver();
    r.post(register);
    r.later(2);
    assert.equal(r.post(register).ok, true);
    assert.equal(r.rows('Registrations').length, 1);
    assert.equal(r.mails.length, 1);
    r.later(60);
    r.post(register);
    assert.equal(r.rows('Registrations').length, 2, 'the same details a minute later are a new sign-up');
  });

  test('two identical requests at the same moment are saved once', () => {
    const r = startReceiver();
    r.lock.beforeGranted = () => r.post(register); // while the first one waits for its turn, the second one gets in
    r.post(register);
    assert.equal(r.rows('Registrations').length, 1);
  });

  test('a correction right after signing up is saved too', () => {
    const r = startReceiver();
    r.post(register);
    r.later(10);
    r.post({ ...register, plan: 'others' });
    assert.deepEqual(r.rows('Registrations').map(x => x.Plan), ['student', 'others']);
  });

  test('a full classroom can sign up in the same minute, without waiting for each other’s emails', () => {
    const r = startReceiver();
    const answers = Array.from({ length: 60 }, (_, i) => r.post({ ...register, name: `Student ${i}`, email: `s${i}@example.com` }));
    assert.equal(answers.filter(a => a.ok).length, 60);
    assert.equal(r.rows('Registrations').length, 60);
    assert.equal(r.lock.mailsWhileHeld, 0);
    assert.equal(r.lock.rowsOutside, 0, 'rows are written one at a time, so they never collide');
  });

  test('the line moves on after a failure and after a double click', () => {
    const r = startReceiver();
    r.broken.sheet = true;
    r.post(register);
    assert.equal(r.lock.held, false);
    r.broken.sheet = false;
    r.post(register);
    r.post(register);
    assert.equal(r.lock.held, false);
  });
});

describe('what is turned away, and noted in the "Not saved" tab', () => {
  const cases = {
    'not JSON': ['<xml>', 'bad request'],
    'a list instead of a form': ['[1,2]', 'bad request'],
    'nothing at all': ['null', 'bad request'],
    'far too long': [JSON.stringify({ ...interest, message: 'x'.repeat(10001) }), 'too large'],
    'a form that does not exist': [{ ...register, form: 'admin' }, 'unknown form'],
    'a form named after something inside JavaScript': [{ ...register, form: 'constructor' }, 'unknown form'],
    'no name': [{ ...register, name: '   ' }, 'missing required details'],
    'no way to reach them': [{ ...interest, phone: '', email: '' }, 'missing required details'],
    'a newsletter sign-up without an email': [{ ...newsletter, email: '' }, 'missing required details'],
    'an email without an ending': [{ ...register, email: 'priya@gmail' }, 'invalid email'],
    'an email with a hidden second line': [{ ...register, email: 'priya@example.com\nBcc: all@example.com' }, 'invalid email'],
    'a phone number with letters': [{ ...register, phone: '98765abcde' }, 'invalid phone'],
    'a broken college email': [{ ...register, collegeEmail: 'priya@' }, 'invalid college email'],
  };
  for (const [name, [body, error]] of Object.entries(cases)) test(name, () => {
    const r = startReceiver();
    assert.deepEqual(r.post(body), { ok: false, error });
    assert.equal(r.mails.length, 0);
    assert.deepEqual(r.tabNames(), ['Not saved']);
    const [note] = r.rows('Not saved');
    assert.equal(note['What happened'], error);
    assert.doesNotMatch(JSON.stringify(note), /priya|ravi|meena|98765|99887/i, 'the note must not contain personal details');
  });

  test('a request with no body', () => assert.equal(startReceiver().raw(undefined).ok, false));

  test('a bot that fills the hidden field hears "ok", but nothing is saved', () => {
    const r = startReceiver();
    assert.deepEqual(r.post({ ...register, website: 'https://spam.example' }), { ok: true, emailStatus: 'sent' });
    assert.equal(r.mails.length, 0);
    assert.deepEqual(r.tabNames(), ['Not saved']);
    assert.match(r.rows('Not saved')[0]['What happened'], /bot/);
  });

  test('a flood is stopped, and sign-ups work again a minute later', () => {
    const r = startReceiver();
    const send = i => r.post({ ...register, email: `s${i}@example.com` });
    for (let i = 0; i < 100; i++) send(i);
    assert.deepEqual(send(100), { ok: false, error: 'busy, please try again in a minute' });
    for (let i = 101; i < 200; i++) send(i);
    assert.equal(r.rows('Registrations').length, 100);
    assert.equal(r.rows('Not saved').length, 30, 'a flood must not fill the notes either');
    r.later(61);
    assert.equal(send(200).ok, true);
  });

  test('a failed save is noted with the reason', () => {
    const r = startReceiver();
    const real = { ...register };
    r.post(newsletter);
    r.failOnce('appendRow');
    r.post(real);
    assert.equal(r.rows('Not saved')[0]['What happened'], 'could not save: Service sheet timed out');
    assert.equal(r.rows('Not saved')[0].Page, 'https://habitrise.in/register', 'only the page, without anything after the "?"');
  });

  test('if even the note fails, the visitor still gets an answer', () => {
    const r = startReceiver();
    r.broken.sheet = true;
    assert.deepEqual(r.post({ ...register, phone: 'abc' }), { ok: false, error: 'invalid phone' });
  });
});

describe('tricks hidden in what people type', () => {
  test('a formula stays text in the Sheet', () => {
    const r = startReceiver();
    r.post({ ...interest, name: '=HYPERLINK("https://evil.example","click")', organisation: '@SUM(A1)', message: '-1+1' });
    for (const cell of r.written('Interest')[0].filter(v => typeof v === 'string')) assert.doesNotMatch(cell, /^[=+\-@]/, `"${cell}" would run as a formula`);
    assert.equal(r.rows('Interest')[0].Name, '=HYPERLINK("https://evil.example","click")', 'it still reads the way it was typed');
  });

  test('HTML is shown as text in the email', () => {
    const r = startReceiver();
    r.post({ ...interest, name: '<img src=x onerror=alert(1)>', message: '"><script>alert(1)</script>' });
    assert.doesNotMatch(r.mails[0].htmlBody, /<img|<script/);
  });

  test('the email subject stays one short line', () => {
    const r = startReceiver();
    r.post({ ...interest, name: `Ravi\r\nBcc: all@example.com ${'x'.repeat(300)}` });
    assert.doesNotMatch(r.mails[0].subject, /[\r\n]/);
    assert.ok(r.mails[0].subject.length <= 150);
  });

  test('invisible characters are removed and long answers are cut', () => {
    const r = startReceiver();
    r.post({ ...interest, name: 'Ra\u0000vi\u0007', organisation: 'x'.repeat(500), message: 'y'.repeat(3000) });
    const [row] = r.rows('Interest');
    assert.equal(row.Name, 'Ravi');
    assert.equal(row['College / company'].length, 200);
    assert.equal(row.Message.length, 1000);
  });

  test('only a real web address is kept as the page', () => {
    const r = startReceiver();
    r.post({ ...newsletter, page: 'javascript:alert(1)' });
    assert.equal(r.rows('Newsletter')[0].Page, '');
  });
});

describe('Rise & Read: is this really a HabitRise member?', () => {
  const claim = { ...riseread, plan: 'HabitRise member' };
  const withMember = member => { const r = startReceiver(); r.post({ ...register, ...member }); return r; };
  const check = r => r.rows('Rise & Read')[0]['Member check'];

  test('found by email, whatever the capitals', () => {
    const r = withMember({ email: 'Arun@Example.com' });
    r.post(claim);
    assert.equal(check(r), 'OK - matches Registrations row 2 (email)');
  });
  test('found by WhatsApp number, however it is written', () => {
    const r = withMember({ phone: '091234 56780' });
    r.post(claim);
    assert.equal(check(r), 'OK - matches Registrations row 2 (WhatsApp)');
  });
  test('not found', () => {
    const r = withMember({});
    r.post(claim);
    assert.equal(check(r), 'NOT FOUND - check before confirming the free seat');
  });
  test('nobody registered yet', () => {
    const r = startReceiver();
    r.post(claim);
    assert.equal(check(r), 'NOT FOUND - no registrations to check against');
  });
  test('the visitor never learns the result', () => {
    const found = withMember({ email: claim.email }).post(claim), notFound = startReceiver().post(claim);
    assert.deepEqual(found, notFound);
  });
});

describe('the Sheet', () => {
  test('when a form gains a field, the old header row is completed', () => {
    const r = startReceiver();
    r.addTab('Newsletter', [['Timestamp', 'Email', 'Email status'], ['2026-11-01', 'old@example.com', 'sent']]);
    r.post(newsletter);
    assert.deepEqual(r.header('Newsletter'), ['Timestamp', 'Email', 'First name', 'Page', 'Email status']);
    assert.equal(r.rows('Newsletter').length, 2, 'the old row is still there');
  });

  test('columns the team added on the right stay', () => {
    const r = startReceiver();
    r.post(newsletter);
    r.header('Newsletter').push('Replied?');
    r.later(60);
    r.post(newsletter);
    assert.equal(r.header('Newsletter').at(-1), 'Replied?');
  });
});
