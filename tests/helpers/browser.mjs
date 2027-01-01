// Opens pages in a real Chrome, as a visitor. Forms reach the real receiver code (helpers/google.mjs) instead of Google,
// so a test can follow a sign-up from the keyboard to its row in the Sheet.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before } from 'node:test';
import { chromium } from 'playwright-core';
import { startReceiver } from './google.mjs';
import { none } from './report.mjs';
import { serve } from './server.mjs';

const chrome = [
  process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/opt/pw-browsers/chromium',
].find(path => path && existsSync(path));

const startChrome = () => { assert.ok(chrome, 'Google Chrome not found. Set CHROME to its path.'); return chromium.launch({ executablePath: chrome }); };

export const LAPTOP = { viewport: { width: 1280, height: 850 } };
export const PHONE = { viewport: { width: 360, height: 740 }, hasTouch: true };

/** Waits until check() is true. */
export async function until(check, message, ms = 15_000) {
  for (const giveUp = Date.now() + ms; !(await check()); await new Promise(r => setTimeout(r, 40))) assert.ok(Date.now() < giveUp, message);
}

/** Other sites the pages may contact. The tests don't add visits to Cloudflare's statistics, and the pretend payment page never opens. */
export const PAYMENT_PAGE = 'https://razorpay.example/pay';
const quiet = {
  'razorpay.example': route => route.fulfill({ status: 204 }),
  'static.cloudflareinsights.com': route => route.fulfill({ contentType: 'text/javascript', body: '' }),
  'cloudflareinsights.com': route => route.fulfill({ status: 204 }),
};

/** Starts the site and Chrome before the first test of a file and closes them after the last. dir: a folder as in serve(), or a function that makes one. */
export function startSite(dir) {
  let site, browser, visit;
  before(async () => {
    site = await serve(typeof dir === 'function' ? await dir() : dir);
    browser = await startChrome();
    visit = visitor(browser, site.url);
  });
  after(async () => { await browser?.close(); await site?.stop(); });
  return { open: (...args) => visit(...args), address: path => site.url + path };
}

/**
 * open(t, '/register', { device, motion, javascript, now, timezone, fonts, others }) → { page, receiver, requests, google }
 * The real fonts only load with { fonts: true }, so the other tests don't depend on Google. others: { 'host': route => … }
 * answers for more sites; a page that contacts any other site fails its test.
 * After the test, anything that went wrong in the background (script errors, blocked or missing files, calls to other sites) fails it.
 */
const visitor = (browser, site) => async (t, path, { device = LAPTOP, motion = false, javascript = true, now, timezone = 'Asia/Kolkata', fonts = false, others = {}, expectErrors = false } = {}) => {
  const context = await browser.newContext({ ...device, reducedMotion: motion ? 'no-preference' : 'reduce', javaScriptEnabled: javascript, timezoneId: timezone, locale: 'en-IN' });
  context.setDefaultTimeout(15_000);
  const receiver = startReceiver(), requests = [], problems = [];
  const google = { answer: null }; // set to a function (route, body) to answer instead of the receiver
  await context.route(url => !url.href.startsWith(site), async route => {
    const { host } = new URL(route.request().url());
    if (/^fonts\.(googleapis|gstatic)\.com$/.test(host)) return fonts ? route.continue() : route.fulfill({ contentType: 'text/css', body: '' });
    const answer = { ...quiet, ...others }[host];
    if (answer) return answer(route);
    if (host !== 'script.google.com') { problems.push(`the page contacted ${host}`); return route.abort(); }
    const body = route.request().postData();
    requests.push(JSON.parse(body));
    if (google.answer) return google.answer(route, body);
    return route.fulfill({ json: receiver.post(body), headers: { 'access-control-allow-origin': '*' } });
  });
  const page = await context.newPage();
  page.on('pageerror', e => problems.push(`script error: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) problems.push(`console: ${m.text()}`); });
  page.on('response', r => { if (r.status() >= 400 && r.request().resourceType() !== 'document') problems.push(`${r.status()} ${r.url()}`); });
  t.after(async () => { await context.close(); if (!expectErrors) none(problems, `${path}:`); });
  if (now) await page.clock.setFixedTime(new Date(now));
  await page.goto(site + path, { waitUntil: 'domcontentloaded' });
  return { page, receiver, requests, google };
};
