// Every page in a real Chrome, on a laptop and a small phone: does it look right, work, and is it usable by everyone?
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { LAPTOP, PHONE, startSite, until } from './helpers/browser.mjs';
import { content } from './helpers/cms.mjs';
import { none } from './helpers/report.mjs';

const axe = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const { settings, home } = content;
const devices = { laptop: LAPTOP, phone: PHONE };
const tidy = text => String(text ?? '').replace(/\s+/g, ' ').trim();
const PAGES = ['/', '/register', '/rise-and-read', '/services', '/about', '/privacy', '/terms', '/legal/community-link-expired', '/a-page-that-does-not-exist'];

/** Runs in the page: texts and fields that reach past the edge of the screen. What scrolls or slides on purpose has a frame of its own. */
function cutOff() {
  const framed = el => el !== document.body && (getComputedStyle(el).overflowX !== 'visible' || framed(el.parentElement));
  return [...document.querySelectorAll('body :is(h1, h2, h3, p, li, a, button, input, textarea, label, summary, dt, dd, small, b, span)')].filter(el => {
    const { left, right, width } = el.getBoundingClientRect();
    return width && !el.closest('[aria-hidden=true]') && el.checkVisibility({ opacityProperty: true }) && (right > innerWidth + 1 || left < -1) && !framed(el.parentElement);
  }).map(el => `<${el.tagName.toLowerCase()}> ${(el.textContent.trim() || el.name || el.className).slice(0, 60)}`);
}

/** Runs in the page: buttons with too little contrast between the text and the colour behind it. */
function unreadableButtons() {
  const parts = colour => colour.match(/[\d.]+/g).map(Number);
  const light = ([r, g, b]) => [r, g, b].map(v => (v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0);
  const behind = el => { const c = parts(getComputedStyle(el).backgroundColor); return c[3] === 0 && el.parentElement ? behind(el.parentElement) : c; };
  return [...document.querySelectorAll('.s-btn')].filter(el => el.getClientRects().length).filter(el => {
    const [a, b] = [light(parts(getComputedStyle(el).color)), light(behind(el))];
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05) < 4.5;
  }).map(el => el.textContent.trim());
}

const { open, address } = startSite();

describe('every page', { concurrency: 4 }, () => {
  for (const path of PAGES) for (const [name, device] of Object.entries(devices)) test(`${path} on a ${name}`, async t => {
    const { page } = await open(t, path, { device, fonts: true });
    await page.waitForLoadState('load');
    await page.evaluate(() => document.fonts.ready);
    assert.ok(await page.locator('h1').isVisible());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, 'the page can be moved sideways');
    none(await page.evaluate(cutOff), 'cut off at the edge of the screen:');

    const dead = await page.evaluate(async () => {
      const images = [...document.images];
      images.forEach(i => (i.loading = 'eager'));
      await Promise.all(images.map(i => i.decode().catch(() => {})));
      return images.filter(i => !i.naturalWidth).map(i => i.src);
    });
    none(dead, 'pictures that don’t show:');
    none((await page.locator('body').innerText()).match(/.*(\bundefined|\bNaN\b|\bnull\d|\[object ).*/g) ?? [], 'computer words that show through:');

    none(await page.evaluate(unreadableButtons), 'buttons whose text is hard to read on their own colour:');

    await page.evaluate(axe);
    const found = await page.evaluate(() => axe.run(document, { preload: false, runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] }));
    none(found.violations.flatMap(v => v.nodes.map(n => `${v.help}: ${n.target.join(' ')}`)), 'hard to use for people with a disability:');
  });
});

describe('getting around', { concurrency: 4 }, () => {
  for (const [name, device, start, menu] of [['the menu on a laptop', LAPTOP, '/', 'header a:visible'], ['the tab bar on a phone', PHONE, '/terms', '.s-tabbar a:visible']]) test(name, async t => {
    const { page } = await open(t, start, { device });
    const links = await page.locator(menu).evaluateAll(all => all.map((a, i) => [i, a.getAttribute('href')]));
    assert.ok(links.length >= 3);
    for (const [i, href] of links.filter(([, href]) => /^\/[^#]*$/.test(href))) {
      await page.locator(menu).nth(i).click();
      await page.waitForURL(address(href));
      assert.ok(await page.locator('h1').isVisible());
      if (href !== '/' || device === PHONE) assert.equal(await page.locator(menu).nth(i).getAttribute('aria-current'), 'page', `${href} isn't marked as the page you're on`);
    }
  });

  test('on a phone, the bars slide away while reading on and come back', async t => {
    const { page } = await open(t, '/', { device: PHONE });
    const away = () => page.evaluate(() => document.documentElement.classList.contains('s-bars-away'));
    await page.evaluate(() => scrollTo(0, 900));
    await until(away, 'the bars stay in the way');
    await page.evaluate(() => scrollTo(0, 600));
    await until(async () => !(await away()), 'the bars don’t come back');
  });

  test('on a phone, one button opens the contact links', async t => {
    const { page } = await open(t, '/about', { device: PHONE });
    const button = page.locator('.s-float-toggle'), whatsapp = page.locator('.s-float .s-wa');
    assert.equal(await button.getAttribute('aria-expanded'), 'false');
    await button.click();
    assert.equal(await button.getAttribute('aria-expanded'), 'true');
    assert.equal(await whatsapp.getAttribute('href'), settings.contact.whatsapp);
    await whatsapp.click({ trial: true });
    await page.mouse.click(40, 300);
    await until(async () => (await button.getAttribute('aria-expanded')) === 'false', 'it doesn’t close');
  });

  test('with the keyboard, one can skip the menu', async t => {
    const { page } = await open(t, '/services');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.textContent), settings.header.skipLabel);
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'main');
  });

  test('the page for expired community links offers WhatsApp and email', async t => {
    const { page } = await open(t, '/legal/community-link-expired');
    assert.equal(await page.locator('main a', { hasText: settings.linkExpired.whatsappButton }).getAttribute('href'), settings.contact.whatsapp);
    assert.equal(await page.locator('main a', { hasText: settings.linkExpired.emailButton }).getAttribute('href'), `mailto:${settings.contact.email}`);
  });

  test('the sleeping clock on the 404 page wakes up', async t => {
    const { page } = await open(t, '/a-page-that-does-not-exist');
    await page.locator('[data-clock]').click();
    await until(async () => (await page.locator('[data-bubble]').textContent()) === (settings.notFound.awake || settings.notFound.bubble || ''), 'it keeps sleeping');
    assert.match(await page.locator('.nf-panel').getAttribute('class'), /\bup\b/);
  });
});

describe('the home page', { concurrency: 4 }, () => {
  test('the 21-day program, level by level', async t => {
    const { page } = await open(t, '/');
    const { weeks, nextLabel } = home.program, panel = page.locator('.s-panel.on');
    for (const [i, week] of weeks.entries()) {
      assert.equal(await panel.locator('li').count(), 7);
      assert.ok(tidy(await panel.locator('li').last().textContent()).endsWith(tidy(week.lessons[6])), `level ${i + 1} doesn't show its last lesson`);
      assert.equal(await page.locator('.s-tab[aria-selected=true]').getAttribute('data-tab'), String(i));
      if (i < weeks.length - 1) await panel.getByRole('button', { name: nextLabel }).click();
    }
    assert.ok((await panel.getByRole('link').getAttribute('href')).endsWith('/register'));
    await page.locator('.s-tab').first().click();
    assert.ok(tidy(await panel.locator('li').first().textContent()).endsWith(tidy(weeks[0].lessons[0])));
  });

  test('ticking off days in the streak card', async t => {
    const { page } = await open(t, '/');
    const day = n => page.locator(`.s-day[data-day="${n}"]`), count = page.locator('#count');
    assert.equal(await count.textContent(), '14');
    await day(15).click();
    assert.equal(await count.textContent(), '15');
    for (let n = 1; n <= 15; n++) await day(n).click();
    assert.equal(await count.textContent(), '0');
    assert.equal(await page.locator('#flame').textContent(), home.tracker.statusStart ?? '');
    for (let n = 1; n <= 21; n++) await day(n).click();
    assert.equal(await page.locator('#flame').textContent(), home.tracker.statusDone ?? '');
  });

  test('questions open when tapped', async t => {
    const { page } = await open(t, '/', { device: PHONE });
    const first = page.locator('.s-faq details').first();
    assert.equal(await first.locator('p').isVisible(), false);
    await first.locator('summary').click();
    assert.ok(await first.locator('p').isVisible());
  });

  test('with animations on, everything appears and the numbers end up right', async t => {
    const { page } = await open(t, '/', { motion: true });
    await page.evaluate(async () => { // down the page, letting the browser draw at every stop
      for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo({ top: y, behavior: 'instant' }); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); }
    });
    await until(async () => (await page.locator('.rv:not(.in)').count()) === 0, 'some parts never appear');
    const numbers = list => list.map(v => tidy(v).replaceAll(',', '')).join(' | ');
    await until(async () => numbers(await page.locator('.s-bento .s-stat b').allTextContents()) === numbers(home.stats.map(s => s.value)), 'the numbers don’t end at the values from the CMS');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await until(async () => (await page.locator('#count').textContent()) === '14', 'the streak card doesn’t fill up');
  });
});

describe('the next start date is the next Monday in India', { concurrency: 4 }, () => {
  const cases = [
    ['on a Friday', '2027-01-01T10:00:00+05:30', 'Asia/Kolkata', '4 Jan'],
    ['late on Sunday', '2027-01-03T23:59:00+05:30', 'Asia/Kolkata', '4 Jan'],
    ['on Monday itself: the one after', '2027-01-04T00:01:00+05:30', 'Asia/Kolkata', '11 Jan'],
    ['from California, where it is still Sunday', '2027-01-04T01:30:00+05:30', 'America/Los_Angeles', '11 Jan'],
    ['from Auckland, where it is already Monday', '2027-01-03T20:00:00+05:30', 'Pacific/Auckland', '4 Jan'],
    ['over New Year', '2026-12-29T09:00:00+05:30', 'Asia/Kolkata', '4 Jan'],
    ['while the clocks change in New York', '2027-03-13T20:00:00-05:00', 'America/New_York', '15 Mar'],
  ];
  for (const [name, now, timezone, expected] of cases) test(name, async t => {
    const { page } = await open(t, '/register', { now, timezone });
    assert.equal(await page.locator('[data-preview] [data-next-monday]').textContent(), (settings.dates.nextCohortPrefix ?? '') + expected);
  });
});

describe('without JavaScript, as search engines first see it', { concurrency: 4 }, () => {
  for (const path of ['/', '/register', '/rise-and-read', '/services', '/about', '/privacy', '/terms']) test(`${path} shows all its content`, async t => {
    const { page } = await open(t, path, { javascript: false });
    const invisible = await page.locator('main h1, main h2, main h3, main p').evaluateAll(all => all
      .filter(el => !el.closest('[hidden], details, .s-panel:not(.on), [data-status], .s-qf-done') && (getComputedStyle(el).opacity === '0' || !el.getClientRects().length)).map(el => el.textContent.trim().slice(0, 60)));
    none(invisible, 'not visible:');
  });
});
