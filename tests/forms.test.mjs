// Every form in a real Chrome, followed from the keyboard to the row in the Sheet and the email to the team.
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { LAPTOP, PAYMENT_PAGE, PHONE, startSite, until } from './helpers/browser.mjs';
import { content } from './helpers/cms.mjs';

const { settings, services, register, riseread } = content;
const devices = { laptop: LAPTOP, phone: PHONE };

const { open } = startSite();

const student = { name: 'Priya Raman', college: 'PSG Tech', city: 'Coimbatore', age: '19', email: 'priya@example.com', phone: '98765 43210', collegeEmail: 'priya@college.edu' };
const money = plan => settings.pricing.currencySymbol + plan.price;

/** Taps one of the choice chips. */
const pick = (form, choice) => form.locator('label', { has: form.page().getByRole('radio', { name: choice, exact: true }) }).click();

/** Taps a plan. */
const choosePlan = (form, value) => form.locator('.s-rg-plan', { has: form.page().locator(`input[value=${JSON.stringify(value)}]`) }).click();
const occupation = plan => register.form[plan === 'student' ? 'occupationStudent' : 'occupationOthers'].at(-1);
const heardFrom = register.form.sourceOptions[0];

/** The Razorpay links come from the CMS and may not be there yet, so these tests bring their own. null = no link for that plan. */
const payAt = (page, links = { student: PAYMENT_PAGE, others: PAYMENT_PAGE }) => page.locator('#panel-habitrise form').evaluate((form, { student, others }) => {
  Object.assign(form.dataset, { payStudent: student ?? '', payOthers: others ?? '' });
  form.dispatchEvent(new Event('change'));
}, links);

/** Fills in the 3-step registration up to (not including) the last button, or as far as the form lets it. */
async function fillRegistration(page, plan, d = student) {
  const panel = page.locator('#panel-habitrise');
  await payAt(page);
  await choosePlan(panel, plan);
  await panel.locator('[data-next]').click();
  await panel.locator('input[name=name]').fill(d.name);
  await pick(panel, occupation(plan));
  if (plan === 'student') await panel.locator('input[name=college]').fill(d.college);
  await panel.locator('input[name=city]').fill(d.city);
  await panel.locator('input[name=age]').fill(d.age);
  await panel.locator('[data-next]').click();
  if (!(await panel.locator('[data-step="2"]').isVisible())) return panel;
  await panel.locator('input[name=email]').fill(d.email);
  await panel.locator('input[name=phone]').fill(d.phone);
  if (plan === 'student') await panel.locator('input[name=collegeEmail]').fill(d.collegeEmail);
  if (heardFrom) await pick(panel, heardFrom);
  await panel.locator('input[name=consent]').check();
  return panel;
}
/** Waits for the message under a form: [kind, text]. */
async function answer(form) {
  const status = form.locator('[data-status]');
  await until(async () => ['ok', 'err'].includes(await status.getAttribute('data-kind')), 'the form never answers');
  return [await status.getAttribute('data-kind'), await status.textContent()];
}
/** What the browser complains about in the field that has the focus. */
const complaint = page => page.evaluate(() => { const el = document.activeElement; return [el.name, el.validity?.valid === false]; });

describe('registering for the 21-day challenge', { concurrency: 4 }, () => {
  for (const [name, device] of Object.entries(devices)) test(`a student, start to finish, on a ${name}`, async t => {
    const { page, receiver } = await open(t, '/register', { device });
    const panel = await fillRegistration(page, 'student'), ticket = panel.locator('[data-preview]');
    assert.equal(await ticket.locator('[data-pv-out=name]').textContent(), student.name);
    assert.equal(await ticket.locator('[data-pv-out=city]').textContent(), student.city);
    assert.equal(await ticket.locator('[data-pv-out=price]').textContent(), money(settings.pricing.student));

    await panel.locator('[data-submit]').click();
    assert.deepEqual(await answer(panel), ['ok', register.form.redirecting]);
    assert.match(await ticket.getAttribute('class'), /stamped/);
    const [{ Timestamp, ...row }] = receiver.rows('Registrations');
    assert.deepEqual(row, {
      Plan: 'student', Name: student.name, Email: student.email, WhatsApp: '+91 9876543210', 'College / school': student.college, City: student.city, Age: student.age,
      Occupation: occupation('student'), 'Heard from': heardFrom ?? '', Consent: 'yes', 'College email': student.collegeEmail, Page: '', 'Email status': 'sent',
    });
    assert.match(receiver.mails[0].subject, /Priya Raman \(Student\)/);
  });

  test('a professional isn’t asked about college', async t => {
    const { page, receiver } = await open(t, '/register');
    const panel = await fillRegistration(page, 'others');
    assert.equal(await panel.locator('input[name=college]').isVisible(), false);
    assert.equal(await panel.locator('input[name=collegeEmail]').isVisible(), false);
    await panel.locator('[data-submit]').click();
    assert.equal((await answer(panel))[0], 'ok');
    const [row] = receiver.rows('Registrations');
    assert.deepEqual([row.Plan, row['College / school'], row['College email'], row.Occupation], ['others', '', '', occupation('others')]);
  });

  test('going back keeps what was typed', async t => {
    const { page } = await open(t, '/register');
    const panel = await fillRegistration(page, 'student');
    await panel.locator('[data-back]').click();
    assert.equal(await panel.locator('input[name=name]').inputValue(), student.name);
    await panel.locator('[data-back]').click();
    assert.equal(await panel.locator('[data-back]').isVisible(), false);
    await panel.locator('[data-next]').click();
    await panel.locator('[data-next]').click();
    assert.equal(await panel.locator('input[name=email]').inputValue(), student.email);
  });

  const mistakes = {
    'no name': ['name', { name: '' }], 'only spaces as a name': ['name', { name: '   ' }], 'under 16': ['age', { age: '15' }], 'a student without a college': ['college', { college: '' }],
    'no email': ['email', { email: '' }], 'half an email address': ['email', { email: 'priya@gmail' }], 'a college email that isn’t one': ['collegeEmail', { collegeEmail: 'priya@college' }],
    'no phone number': ['phone', { phone: '' }], 'a phone number that is too short': ['phone', { phone: '98765' }], 'a landline number': ['phone', { phone: '0422 243 1234' }],
  };
  for (const [name, [field, change]] of Object.entries(mistakes)) test(`${name}: the form points at the field and sends nothing`, async t => {
    const { page, requests } = await open(t, '/register');
    const panel = await fillRegistration(page, 'student', { ...student, ...change });
    if (await panel.locator('[data-submit]').isVisible()) await panel.locator('[data-submit]').click();
    assert.deepEqual(await complaint(page), [field, true]);
    assert.equal(requests.length, 0);
  });

  test('without the consent box ticked, nothing is sent', async t => {
    const { page, requests } = await open(t, '/register');
    const panel = await fillRegistration(page, 'others');
    await panel.locator('input[name=consent]').uncheck();
    await panel.locator('[data-submit]').click();
    assert.deepEqual(await complaint(page), ['consent', true]);
    assert.equal(requests.length, 0);
  });

  test('phone numbers arrive right, however people write them', async t => {
    const { page } = await open(t, '/register');
    const phone = page.locator('#panel-riseread input[name=phone]');
    await page.locator('#tab-riseread').click();
    for (const typed of ['9876543210', '98765 43210', '+91 98765 43210', '+919876543210', '919876543210', '09876543210', '0091 98765 43210', '091-98765-43210', '(+91) 98765-43210']) {
      await phone.fill(typed);
      assert.equal(await phone.inputValue(), '9876543210', typed);
      assert.ok(await phone.evaluate(el => el.checkValidity()), typed);
    }
    await phone.fill('');
    await phone.pressSequentially('+91 91234 56789');
    assert.equal(await phone.inputValue(), '9123456789', 'typed key by key');
  });

  test('a link can choose the plan; a strange link breaks nothing', async t => {
    const chosen = ({ page }) => page.locator('#panel-habitrise input[name=plan]:checked').inputValue();
    for (const plan of ['student', 'others']) assert.equal(await chosen(await open(t, `/register?plan=${plan}`)), plan);
    const usual = await chosen(await open(t, '/register'));
    for (const odd of ['"]', "'><script>alert(1)</script>", 'vip', '\\']) {
      const again = await open(t, `/register?plan=${encodeURIComponent(odd)}`);
      assert.equal(await chosen(again), usual, odd);
      await payAt(again.page);
      await again.page.locator('#panel-habitrise [data-next]').click();
      assert.ok(await again.page.locator('#panel-habitrise input[name=name]').isVisible(), `the form is stuck after ?plan=${odd}`);
    }
  });
});

describe('a plan without a Razorpay link can’t be booked yet', { concurrency: 4 }, () => {
  /** What the button and the line below it say, and whether the button works. */
  const button = async panel => ({
    works: await panel.locator('[data-next]').isEnabled(),
    says: (await panel.locator('[data-next]').innerText()).trim(),
    below: (await panel.locator('[aria-live] p:not([hidden])').innerText()).trim(),
  });
  const { next, form: f } = { next: `${register.wizard.next} →`, form: register.form };
  const open_ = { works: true, says: next, below: (f.secureNote ?? '').trim() };
  const soon = { works: false, says: f.soonButton, below: [f.soonNote, f.soonLink].filter(Boolean).join(' ') };

  test('on the site as it is now, each plan follows its link in the CMS', async t => {
    const { page } = await open(t, '/register');
    const panel = page.locator('#panel-habitrise'), expected = plan => (settings.pricing[plan].paymentUrl ? open_ : soon);
    assert.deepEqual(await button(panel), expected(await panel.locator('input[name=plan]:checked').inputValue()), 'when the page opens');
    for (const plan of ['student', 'others']) {
      await choosePlan(panel, plan);
      assert.deepEqual(await button(panel), expected(plan), plan);
    }
  });

  for (const [name, device] of Object.entries(devices)) test(`with a link for one plan only, the button follows the choice, on a ${name}`, async t => {
    const { page, requests } = await open(t, '/register', { device });
    const panel = page.locator('#panel-habitrise');
    await payAt(page, { student: PAYMENT_PAGE, others: null });
    await choosePlan(panel, 'student');
    assert.deepEqual(await button(panel), open_);
    await choosePlan(panel, 'others');
    assert.deepEqual(await button(panel), soon);
    if (f.soonLink) assert.equal(await panel.getByText(f.soonLink).getAttribute('href'), settings.contact.whatsapp);

    await panel.locator('[data-next]').click({ force: true });
    await panel.locator('input[name=plan]:checked').press('Enter');
    assert.equal(await panel.locator('[data-step="1"]').isVisible(), false, 'the form goes on although the plan can’t be booked');
    await panel.locator('form').evaluate(form => form.requestSubmit());
    assert.equal(requests.length, 0);
  });

  test('going back to a plan without a link stops there', async t => {
    const { page } = await open(t, '/register');
    const panel = page.locator('#panel-habitrise');
    await payAt(page, { student: PAYMENT_PAGE, others: null });
    await choosePlan(panel, 'student');
    await panel.locator('[data-next]').click();
    await panel.locator('[data-back]').click();
    await choosePlan(panel, 'others');
    assert.deepEqual(await button(panel), soon);
  });

  test('Rise & Read has no payment step, so its seats can always be reserved', async t => {
    const { page } = await open(t, '/register?program=riseread');
    assert.ok(await page.locator('#panel-riseread button[type=submit]').isEnabled());
  });
});

describe('when something goes wrong, nobody is told they are signed up', { concurrency: 4 }, () => {
  const html = { status: 200, contentType: 'text/html', body: '<title>Error</title>Service unavailable', headers: { 'access-control-allow-origin': '*' } };
  const failures = {
    'the receiver can’t save': route => route.fulfill({ json: { ok: false, error: 'could not save, please try again' }, headers: { 'access-control-allow-origin': '*' } }),
    'Google answers with an error page': route => route.fulfill(html),
    'Google answers "server error"': route => route.fulfill({ ...html, status: 500 }),
    'the internet is gone': route => route.abort('internetdisconnected'),
  };
  for (const [name, fail] of Object.entries(failures)) test(name, async t => {
    const { page, receiver, google } = await open(t, '/register', { expectErrors: true });
    const panel = await fillRegistration(page, 'student');
    google.answer = fail;
    await panel.locator('[data-submit]').click();
    assert.deepEqual(await answer(panel), ['err', register.form.error]);
    assert.doesNotMatch(await panel.locator('[data-preview]').getAttribute('class'), /stamped/);
    assert.equal(await panel.locator('input[name=email]').inputValue(), student.email, 'what was typed must stay');

    google.answer = null; // and then it works again
    await panel.locator('[data-submit]').click();
    await until(async () => (await panel.locator('[data-status]').getAttribute('data-kind')) === 'ok', 'the second try doesn’t go through');
    assert.equal(receiver.rows('Registrations').length, 1);
  });

  test('an impatient visitor can’t send twice', async t => {
    const { page, requests, google } = await open(t, '/register');
    const panel = await fillRegistration(page, 'others'), button = panel.locator('[data-submit]');
    let finish;
    google.answer = async route => { await new Promise(r => (finish = r)); return route.fulfill({ json: { ok: true }, headers: { 'access-control-allow-origin': '*' } }); };
    await button.click();
    await until(() => button.isDisabled(), 'the button can be pressed again while sending');
    assert.equal(await panel.locator('[data-status]').textContent(), register.form.sending);
    await button.click({ force: true });
    await panel.locator('input[name=email]').press('Enter');
    finish();
    assert.equal((await answer(panel))[0], 'ok');
    assert.equal(requests.length, 1);
  });
});

describe('Rise & Read', { concurrency: 4 }, () => {
  const { plans } = riseread.pricing, f = riseread.final, [asStudent, ...others] = f.iAmOptions, asOther = others[0] ?? asStudent;
  // The page links plans to "I am a" by the words in a plan's name. Without such a plan there is nothing to test.
  const named = word => plans.find(p => new RegExp(word, 'i').test(p.name));
  const needs = (...words) => { const missing = words.find(w => !named(w)); return missing ? { skip: `no plan has "${missing}" in its name` } : {}; };
  const reader = { name: 'Arun Kumar', phone: '9123456780', email: 'arun@example.com', organisation: 'Acme' };
  const fillReader = async form => { for (const [name, value] of Object.entries(reader)) await form.locator(`input[name=${name}]`).fill(value); };
  const checked = (form, name) => form.locator(`input[name=${name}]:checked`).inputValue();

  test('its tab on the Join page, start to finish', async t => {
    const { page, receiver } = await open(t, '/register');
    await page.locator('#tab-riseread').click();
    const panel = page.locator('#panel-riseread'), plan = plans.at(-1);
    await choosePlan(panel, plan.name);
    await pick(panel, asOther);
    await choosePlan(panel, plan.name);
    await fillReader(panel);
    const iam = await checked(panel, 'iam');
    assert.equal(await panel.locator('[data-rr-out=name]').textContent(), reader.name);
    assert.equal(await panel.locator('[data-rr-out=price]').textContent(), plan.price);
    await panel.locator('button[type=submit]').click();
    assert.deepEqual(await answer(panel), ['ok', f.success]);
    const [{ Timestamp, 'Member check': memberCheck, ...row }] = receiver.rows('Rise & Read');
    assert.deepEqual(row, { Plan: plan.name, Name: reader.name, WhatsApp: '+91 9123456780', Email: reader.email, 'I am a': iam, 'College / company': reader.organisation, 'College email': '', Page: '', 'Email status': 'sent' });
  });

  test('the plan and "I am a" stay in step', needs('student', 'professional'), async t => {
    const { page } = await open(t, '/register?program=riseread');
    const panel = page.locator('#panel-riseread');
    await pick(panel, asStudent);
    assert.equal(await checked(panel, 'plan'), named('student').name);
    assert.ok(await panel.locator('input[name=collegeEmail]').isVisible());
    await pick(panel, asOther);
    assert.equal(await checked(panel, 'plan'), named('professional').name);
    assert.equal(await panel.locator('input[name=collegeEmail]').isVisible(), false);
    await choosePlan(panel, named('student').name);
    assert.equal(await checked(panel, 'iam'), asStudent);
  });

  test('a link can open its tab', async t => {
    for (const path of ['/register?program=riseread', '/register#rise-and-read']) {
      const { page } = await open(t, path);
      assert.ok(await page.locator('#panel-riseread').isVisible(), path);
      assert.equal(await page.locator('#panel-habitrise').isVisible(), false, path);
      assert.equal(await page.locator('[role=tab][aria-selected=true]').getAttribute('id'), 'tab-riseread');
    }
  });

  test('a free seat is checked against the members, and the visitor isn’t told', needs('member'), async t => {
    const { page, receiver } = await open(t, '/register?program=riseread');
    const panel = page.locator('#panel-riseread');
    await choosePlan(panel, named('member').name);
    await pick(panel, asOther);
    assert.equal(await checked(panel, 'plan'), named('member').name, 'a member may be a student or not');
    await fillReader(panel);
    await panel.locator('button[type=submit]').click();
    assert.deepEqual(await answer(panel), ['ok', f.success]);
    assert.match(receiver.rows('Rise & Read')[0]['Member check'], /^NOT FOUND/);
  });

  test('the sign-up on its own page; the student price picks "Student"', needs('student'), async t => {
    const { page, receiver } = await open(t, '/rise-and-read', { device: PHONE });
    const form = page.locator('#reserve form');
    await page.locator('#pricing article a').nth(plans.indexOf(named('student'))).click();
    assert.equal(await checked(form, 'iam'), asStudent);
    await fillReader(form);
    await form.locator('button[type=submit]').click();
    assert.deepEqual(await answer(form), ['ok', f.success]);
    assert.equal(receiver.rows('Rise & Read')[0]['I am a'], asStudent);
  });

  test('with an older form receiver, sign-ups land in the Interest tab instead of getting lost', async t => {
    const { page, receiver, google } = await open(t, '/rise-and-read');
    const form = page.locator('#reserve form');
    google.answer = (route, body) => route.fulfill({ json: JSON.parse(body).form === 'riseread' ? { ok: false, error: 'unknown form' } : receiver.post(body), headers: { 'access-control-allow-origin': '*' } });
    await fillReader(form);
    await pick(form, asOther);
    await form.locator('button[type=submit]').click();
    assert.equal((await answer(form))[0], 'ok');
    const [row] = receiver.rows('Interest');
    assert.equal(row.Name, reader.name);
    assert.ok(row.Message.includes(asOther));
  });
});

describe('services', { concurrency: 4 }, () => {
  test('"Who is it for?" brings the right services to the front', async t => {
    const { page } = await open(t, '/services');
    for (const audience of services.hero.filters) {
      await page.locator(`[data-filter="${audience.id}"]`).click();
      const shown = await page.locator('.s-svc:not(.s-dim)').evaluateAll(all => all.map(el => el.id));
      assert.deepEqual(shown, services.services.filter(s => audience.id === 'all' || s.for?.includes(audience.id)).map(s => s.id));
      if (shown.length) assert.equal(await page.locator('.s-svc').first().getAttribute('id'), shown[0]);
    }
  });

  test('an enquiry, start to finish', async t => {
    const { page, receiver } = await open(t, '/services');
    const service = services.services.at(-1), form = page.locator('#interest form'), { interest } = services;
    await pick(form, service.title);
    await form.locator('input[name=name]').fill('Ravi');
    await form.locator('input[name=phone]').fill('99887 76655');
    await form.locator('textarea').fill('40 people, in March.');
    assert.equal(await form.locator('[data-qf-count]').textContent(), (interest.progressLabel ?? '').replace('{n}', 4).replace('{total}', 5));
    await form.locator('button[type=submit]').click();
    assert.deepEqual(await answer(form), ['ok', interest.success]);
    assert.ok(await form.locator('.s-qf-done').isVisible());
    const [row] = receiver.rows('Interest');
    assert.deepEqual([row.Service, row.Name, row.WhatsApp, row.Message], [service.title, 'Ravi', '+91 9988776655', '40 people, in March.']);
  });

  const asks = services.services.findLast(s => s.buttonHref === '#interest');
  test('"I’m interested" picks that service in the form', asks ? {} : { skip: 'no service uses the form' }, async t => {
    const { page } = await open(t, '/services');
    await page.locator('.s-svc a').nth(services.services.indexOf(asks)).click();
    assert.equal(await page.locator('#interest input[name=service]:checked').inputValue(), asks.title);
  });
});

describe('the newsletter list', { concurrency: 4 }, () => {
  for (const [name, device] of Object.entries(devices)) test(`from the bottom of any page, on a ${name}`, async t => {
    const { page, receiver } = await open(t, '/privacy', { device });
    const form = page.locator('.s-letter'), done = form.locator('.s-letter-done');
    await form.locator('input[name=email]').fill('meena@example.com');
    await form.locator('button[type=submit]').click();
    await until(() => done.isVisible(), 'the thank-you never shows');
    assert.equal(await done.locator('[data-sub-email]').textContent(), 'meena@example.com');
    assert.equal(receiver.rows('Newsletter')[0].Email, 'meena@example.com');
    await done.locator('[data-again]').click();
    await form.locator('input[name=email]').fill('arun@example.com');
    await form.locator('button[type=submit]').click();
    await until(async () => (await done.locator('[data-sub-email]').textContent()) === 'arun@example.com', 'a second address doesn’t work');
    assert.equal(receiver.rows('Newsletter').length, 2);
  });
});
