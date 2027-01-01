// What changes once the Razorpay links, the visitor statistics and the team's edit menu are filled in in the CMS. Tested on a
// copy of the site, so they are proven before the day comes. The payment pages, Cloudflare and Pages CMS are stand-ins.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { startSite, until } from './helpers/browser.mjs';
import { content } from './helpers/cms.mjs';
import { openPage } from './helpers/html.mjs';
import { buildVariant } from './helpers/variant.mjs';

const TOKEN = '0123456789abcdef0123456789abcdef';
const SNIPPET = `<!-- Cloudflare Web Analytics --><script type="module" src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${TOKEN}"}'></script><!-- End Cloudflare Web Analytics -->`;
const KEY = `v1.${'k'.repeat(64)}`;
const MENU = `<script defer\n  src="https://app.pagescms.org/api/site-preview.js"\n  data-project="${KEY}"\n></script>`;
const PAY = { student: 'https://razorpay.example/habitrise-student', others: 'https://razorpay.example/habitrise-professional' };
const fillIn = ({ settings }) => {
  settings.pricing.student.paymentUrl = PAY.student;
  settings.pricing.others.paymentUrl = PAY.others;
  settings.analytics = { cloudflareToken: SNIPPET }; // people paste the whole thing
  settings.editMenu = { script: MENU };
};

const copies = [];
const build = async (change, env) => { const copy = await buildVariant(change, env); copies.push(copy); assert.ok(copy.ok, copy.output); return copy; };
const { open } = startSite(async () => (await build(fillIn)).dir);
after(() => copies.forEach(c => c.remove())); // after the server in one of them has stopped

/** Cloudflare's script, reduced to what matters here: it reports the visit. */
const reports = [];
const cloudflare = {
  'static.cloudflareinsights.com': route => route.fulfill({ contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: `
    const { token } = JSON.parse(document.querySelector('script[data-cf-beacon]').dataset.cfBeacon);
    fetch('https://cloudflareinsights.com/cdn-cgi/rum', { method: 'POST', body: JSON.stringify({ token, page: location.pathname }) });` }),
  'cloudflareinsights.com': route => { reports.push(JSON.parse(route.request().postData())); return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }); },
};
const razorpay = { 'razorpay.example': route => route.fulfill({ contentType: 'text/html', body: '<h1>Razorpay</h1>' }) };

/** Registers on a plan, up to pressing the last button. */
async function registerFor(page, plan) {
  const { form: f } = content.register, panel = page.locator('#panel-habitrise');
  await panel.locator('.s-rg-plan', { has: page.locator(`input[value=${plan}]`) }).click();
  await panel.locator('[data-next]').click();
  await panel.locator('input[name=name]').fill('Priya Raman');
  await panel.locator('label', { has: page.getByRole('radio', { name: (plan === 'student' ? f.occupationStudent : f.occupationOthers)[0], exact: true }) }).click();
  if (plan === 'student') await panel.locator('input[name=college]').fill('PSG Tech');
  await panel.locator('[data-next]').click();
  await panel.locator('input[name=email]').fill('priya@example.com');
  await panel.locator('input[name=phone]').fill('9876543210');
  await panel.locator('input[name=consent]').check();
  await panel.locator('[data-submit]').click();
  return panel;
}

describe('with the Razorpay links in the CMS', { concurrency: 2 }, () => {
  for (const plan of ['student', 'others']) test(`${plan}: the details are saved, then the visitor goes to that plan’s payment page`, async t => {
    const { page, receiver } = await open(t, '/register', { others: { ...cloudflare, ...razorpay } });
    const panel = await registerFor(page, plan);
    await until(async () => (await panel.locator('[data-status]').textContent()) === content.register.form.redirecting, 'no word that the payment page is coming');
    assert.equal(receiver.rows('Registrations').length, 1, 'save first, pay second');
    await page.waitForURL(PAY[plan]);
  });

  test('nobody is sent to pay when saving failed', async t => {
    const { page, google } = await open(t, '/register', { others: { ...cloudflare, ...razorpay } });
    google.answer = route => route.fulfill({ json: { ok: false, error: 'could not save, please try again' }, headers: { 'access-control-allow-origin': '*' } });
    const panel = await registerFor(page, 'student');
    await until(async () => (await panel.locator('[data-status]').getAttribute('data-kind')) === 'err', 'no error shows');
    await page.waitForTimeout(1500);
    assert.match(page.url(), /\/register$/);
  });

  test('a link that isn’t a secure web address counts as no link', async t => {
    for (const odd of ['javascript:document.title="hacked"', 'http://razorpay.example/pay', 'razorpay.example/pay']) {
      const { page } = await open(t, '/register?plan=student', { others: cloudflare });
      await page.locator('#panel-habitrise form').evaluate((form, link) => { form.dataset.payStudent = link; form.dispatchEvent(new Event('change')); }, odd);
      assert.equal(await page.locator('#panel-habitrise [data-next]').isEnabled(), false, odd);
    }
  });

  test('with a link for students only, their plan is chosen from the start', async () => {
    const { dist } = await build(files => { files.settings.pricing.student.paymentUrl = PAY.student; files.settings.pricing.others.paymentUrl = ''; });
    const page = openPage(readFileSync(join(dist, 'register.html'), 'utf8'));
    assert.equal(page.one(el => el.attrs.name === 'plan' && 'checked' in el.attrs).attrs.value, 'student');
    assert.ok(!('disabled' in page.one(el => 'data-next' in el.attrs).attrs));
  });
});

describe('with the visitor statistics on', { concurrency: 4 }, () => {
  for (const path of ['/', '/register', '/privacy', '/a-page-that-does-not-exist']) test(`a visit to ${path} is counted, and the security policy allows it`, async t => {
    await open(t, path, { others: cloudflare });
    await until(() => reports.some(r => r.page === path), 'no visit arrives at Cloudflare');
    assert.ok(reports.every(r => r.token === TOKEN));
  });

  test('the Privacy page says so', async t => {
    const { page } = await open(t, '/privacy', { others: cloudflare });
    assert.ok(await page.getByText(content.legal.privacy.analyticsNote).isVisible());
  });

  test('a copy of the site at another address counts nothing, stays out of Google and keeps its links to itself', async () => {
    const { dist } = await build(fillIn, { SITE_URL: 'https://example.com', BASE_PATH: '/copy' });
    for (const file of readdirSync(dist, { recursive: true }).filter(f => f.endsWith('.html'))) {
      const html = readFileSync(join(dist, file), 'utf8'), page = openPage(html);
      assert.doesNotMatch(html, /cloudflareinsights|pagescms/, file);
      assert.match(page.meta('robots') ?? '', /noindex/, file);
      assert.deepEqual(page.all('a').map(a => a.attrs.href).filter(to => to.startsWith('/') && !/^\/copy(\/|$|#)/.test(to)), [], file);
    }
  });
});

describe('with the edit menu on', { concurrency: 3 }, () => {
  /** Pages CMS's menu, reduced to what matters here: it shows after #admin and is remembered until it's hidden. */
  const team = () => {
    const loads = [];
    return { loads, others: { ...cloudflare, 'app.pagescms.org': route => { loads.push(route.request().url()); return route.fulfill({ contentType: 'text/javascript', body: `
      const { src, dataset: { project, trigger } } = document.currentScript, key = 'pagescms:menu:' + new URL(src).origin + ':' + project;
      if (location.hash === '#' + trigger) { history.replaceState(null, '', location.pathname); localStorage.setItem(key, 'on'); }
      if (localStorage.getItem(key) === 'on') document.body.append(Object.assign(document.createElement('pagescms-menu'), { textContent: 'Edit this page', hide: () => localStorage.removeItem(key) }));` }); } } };
  };

  test('visitors never load it', async t => { // a page that contacts Pages CMS without being asked to fails its test
    for (const path of ['/', '/register', '/a-page-that-does-not-exist']) {
      const { page } = await open(t, path, { others: cloudflare });
      await page.waitForLoadState('load');
      assert.equal(await page.locator('pagescms-menu').count(), 0);
    }
  });

  test('#admin brings it, it stays on the next page, and it’s gone once hidden', async t => {
    const { loads, others } = team(), { page } = await open(t, '/services#admin', { others });
    const menu = page.locator('pagescms-menu');
    await menu.waitFor();
    assert.match(page.url(), /\/services$/);
    await page.goto(page.url().replace('/services', '/about'));
    await menu.waitFor();
    await menu.evaluate(el => el.hide());
    await page.reload({ waitUntil: 'load' });
    assert.equal(await menu.count(), 0);
    assert.deepEqual(loads, Array(2).fill('https://app.pagescms.org/api/site-preview.js'));
  });

  test('it also works when #admin is typed on a page that is already open', async t => {
    const { page } = await open(t, '/register', { others: team().others });
    await page.evaluate(() => { location.hash = '#admin'; });
    await page.locator('pagescms-menu').waitFor();
  });

  test('if Pages CMS is down, only the menu is missing', async t => {
    const { page } = await open(t, '/register#admin', { others: { ...cloudflare, 'app.pagescms.org': route => route.abort() } });
    await registerFor(page, 'student');
    await until(async () => (await page.locator('#panel-habitrise [data-status]').textContent()) === content.register.form.redirecting, 'the form no longer works');
  });
});
