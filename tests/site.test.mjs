// The built pages, as Google and visitors receive them. Run on both builds: habitrise.in (dist) and the preview (dist-preview).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { content, root } from './helpers/cms.mjs';
import { openPage } from './helpers/html.mjs';
import { none, warn } from './helpers/report.mjs';

const { settings, home, services, riseread, legal } = content;
const LIVE = 'https://habitrise.in';

// A new page belongs in one of these lists (and, if it's public, in src/pages/sitemap.xml.ts)
const PUBLIC = ['/', '/register', '/rise-and-read', '/services', '/about', '/privacy', '/terms'];
const HIDDEN = ['/404', '/legal/community-link-expired'];
const MOVED = { '/join': '/register', '/program': '/#program', '/testimonials': '/#stories' };

const builds = [
  { name: 'habitrise.in', dir: 'dist', site: LIVE, base: '' },
  { name: 'the preview', dir: 'dist-preview', site: process.env.PREVIEW_SITE_URL || 'https://abxengg.github.io', base: (process.env.PREVIEW_BASE_PATH || '/habitrise').replace(/\/$/, '') },
];

for (const { name, dir, site, base } of builds) describe(`the pages of ${name}`, () => {
  const folder = new URL(`${dir}/`, root).pathname;
  const fileOf = path => join(folder, path === '/' ? 'index.html' : `${path}.html`);
  const files = readdirSync(folder, { recursive: true }).map(f => `/${f}`).filter(f => statSync(join(folder, f)).isFile());
  const text = path => readFileSync(join(folder, path), 'utf8');
  const pages = new Map([...PUBLIC, ...HIDDEN].filter(p => existsSync(fileOf(p))).map(p => [p, openPage(readFileSync(fileOf(p), 'utf8'))]));
  /** Runs a check on every page and reports every problem once, with the pages it is on. */
  const everyPage = check => {
    const found = new Map();
    for (const [path, page] of pages) for (const problem of new Set([check(page, path)].flat(2).filter(Boolean))) found.set(problem, [...(found.get(problem) ?? []), path]);
    none([...found].map(([problem, paths]) => `${paths.length === pages.size ? 'Every page' : paths.join(', ')}: ${problem}`));
  };
  const visible = page => page.all(el => el.tag !== 'head' && el.tag !== 'script' && el.tag !== 'style');

  /** Is this address of ours a page or a file that exists, with no redirect on the way? Returns what is wrong with it, or nothing. */
  const broken = address => {
    const url = new URL(address, site);
    if (url.origin !== site) return;
    if (base && url.pathname !== `${base}/` && !url.pathname.startsWith(`${base}/`)) return `${address} leaves out ${base}`;
    const path = decodeURIComponent(url.pathname.slice(base.length)); // a photo may be called "My photo.jpg"
    if (path !== '/' && path.endsWith('/')) return `${address} ends in a slash, which means a detour for visitors and Google`;
    if (path.endsWith('.html')) return `${address} ends in .html, which means a detour for visitors and Google`;
    if (path in MOVED) return `${address} has moved to ${MOVED[path]}`;
    if (files.includes(path)) return;
    const target = pages.get(path);
    if (!target) return `${address} doesn't exist`;
    if (url.hash && !target.ids.has(decodeURIComponent(url.hash.slice(1)))) return `${address} doesn't exist: that page has no "${url.hash}"`;
  };

  test('exactly the pages we expect', () => {
    const built = files.filter(f => f.endsWith('.html')).map(f => f.replace(/\.html$/, '').replace(/^\/index$/, '/')).sort();
    assert.deepEqual(built, [...PUBLIC, ...HIDDEN, ...Object.keys(MOVED)].sort(), 'add a new page to the lists at the top of this test and to the sitemap');
  });

  describe('search engines', () => {
    test('every page has its own title and description', () => {
      everyPage(page => [
        !page.one('title')?.text && 'no title',
        !page.meta('description') && 'no description',
      ]);
      for (const what of ['title', 'description']) {
        const seen = PUBLIC.map(p => (what === 'title' ? pages.get(p).one('title').text : pages.get(p).meta('description')));
        assert.equal(new Set(seen).size, seen.length, `two pages share the same ${what}`);
      }
    });

    test('every page gives its one true address', () => everyPage((page, path) => {
      const address = site + base + path;
      return [page.link('canonical') !== address && `canonical is ${page.link('canonical')}, not ${address}`, page.meta('og:url') !== address && `og:url is ${page.meta('og:url')}`];
    }));

    test(site === LIVE ? 'public pages may be found, the others stay out' : 'nothing here may be found: only habitrise.in belongs in Google', () => everyPage((page, path) => {
      const found = site === LIVE && PUBLIC.includes(path);
      return page.meta('robots').startsWith(found ? 'index, follow' : 'noindex') ? [] : `robots says "${page.meta('robots')}"`;
    }));

    test('one main heading, and no level skipped below it', () => everyPage(page => {
      const headings = page.all(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']), levels = headings.map(h => Number(h.tag[1]));
      return [
        levels.filter(l => l === 1).length !== 1 && `${levels.filter(l => l === 1).length} main headings`,
        ...levels.map((l, i) => l > (levels[i - 1] ?? 0) + 1 && `"${headings[i].text}" is an h${l} right after an h${levels[i - 1] ?? 0}`),
      ];
    }));

    test('shared links show the right title, text and picture', t => everyPage((page, path) => {
      const picture = new URL(page.meta('og:image')), file = join(folder, decodeURIComponent(picture.pathname.slice(base.length)));
      const problems = [
        ...[['og:title', page.one('title').text], ['twitter:title', page.one('title').text], ['og:description', page.meta('description')], ['twitter:description', page.meta('description')], ['twitter:image', page.meta('og:image')]]
          .map(([tag, expected]) => page.meta(tag) !== expected && `${tag} is "${page.meta(tag)}"`),
        !page.meta('og:image:alt') && 'the picture has no description',
        picture.origin !== site && `the picture is on ${picture.origin}`,
      ];
      if (!existsSync(file)) return [...problems, `the picture ${picture.pathname} is missing`];
      const png = readFileSync(file), size = `${png.readUInt32BE(16)}×${png.readUInt32BE(20)}`;
      if (size !== '1200×630' && path !== '/404') warn(t, `${path}: the share picture is ${size}. Use a PNG of 1200×630, or it gets cropped.`);
      return problems;
    }));

    test('the sitemap lists every public page once, with a real date', () => {
      const entries = [...text('/sitemap.xml').matchAll(/<url><loc>(.*?)<\/loc>(?:<lastmod>(.*?)<\/lastmod>)?<\/url>/g)];
      assert.deepEqual(entries.map(e => e[1]).sort(), PUBLIC.map(p => site + base + p).sort());
      none(entries.filter(([, , date]) => date && !(Date.parse(date) <= Date.now() + 864e5)).map(([, loc, date]) => `${loc}: "${date}" is not a date in the past`));
      assert.match(text('/robots.txt'), /^Allow: \/$/m);
      assert.ok(text('/robots.txt').includes(`Sitemap: ${site}${base}/sitemap.xml`));
    });

    test('old addresses lead to their new place', () => {
      for (const [from, to] of Object.entries(MOVED)) {
        const stub = openPage(text(`${from}.html`));
        assert.ok(stub.meta('refresh').endsWith(`url=${base}${to}`), `${from} leads to ${stub.meta('refresh')}`);
        assert.equal(broken(base + to), undefined);
        assert.ok(text('/_redirects').includes(`${from} ${to} 301\n`), `${from} is missing in _redirects`);
      }
    });
  });

  describe('structured data', () => {
    const of = (path, type) => pages.get(path).data.filter(d => d['@type'] === type);

    test('is complete, with working addresses', () => everyPage(page => {
      const problems = ['Organization', 'WebSite'].filter(type => page.data.filter(d => d['@type'] === type).length !== 1).map(type => `no single ${type}`);
      const visit = (value, path) => {
        if (value === null || value === '' || Number.isNaN(value)) problems.push(`${path} is empty`);
        else if (typeof value === 'object') for (const [k, v] of Object.entries(value)) visit(v, `${path}.${k}`);
        else if (/^https?:/.test(value) && !path.endsWith('@context') && !path.endsWith('@id') && broken(value)) problems.push(`${path}: ${broken(value)}`);
      };
      for (const d of page.data) visit(d, d['@type']);
      return problems;
    }));

    test('prices are the ones in the CMS', () => {
      const offers = of('/register', 'Course')[0].offers.map(o => [o.category, o.price, o.priceCurrency, Boolean(o.availability)]);
      assert.deepEqual(offers, [settings.pricing.student, settings.pricing.others].map(p => [p.label, p.price, 'INR', Boolean(p.paymentUrl)]), 'a plan is only "available" once it can be paid');
      const reading = of('/rise-and-read', 'Course')[0];
      assert.deepEqual(reading.offers.map(o => o.category), riseread.pricing.plans.map(p => p.name));
      none(reading.offers.filter((o, i) => !String(riseread.pricing.plans[i].price).replace(/\D/g, '').includes(o.price || '')).map(o => `${o.category}: ${o.price}`));
      assert.equal(reading.hasCourseInstance.startDate, riseread.startDate);
    });

    test('every question, service and page is described', () => {
      assert.equal(of('/', 'FAQPage')[0].mainEntity.length, home.faq.items.length);
      assert.equal(of('/rise-and-read', 'FAQPage')[0].mainEntity.length, riseread.faq.items.length);
      assert.deepEqual(of('/services', 'Service').map(s => s.name), services.services.map(s => s.title));
      assert.equal(of('/about', 'ProfilePage')[0].mainEntity.name, content.founder.name);
      for (const path of ['/register', '/rise-and-read', '/services', '/about']) assert.equal(of(path, 'BreadcrumbList')[0].itemListElement.at(-1).item, site + base + path);
      for (const doc of ['privacy', 'terms']) assert.equal(of(`/${doc}`, 'WebPage')[0].name, legal[doc].seo.title);
    });
  });

  describe('links, texts and pictures', () => {
    test('every link works, without a detour', () => everyPage((page, path) => page.all('a').map(a => {
      const to = a.attrs.href ?? '';
      if (to === '' || to === '#') return `the link "${a.label}" leads nowhere (an address in the CMS is empty or starts with something other than /, # or https://)`;
      if (/^mailto:/.test(to)) return !/^mailto:[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(to) && `the link "${a.label}": ${to} is not an email address`;
      if (/^tel:/.test(to)) return !/^tel:\+?\d{8,15}$/.test(to) && `the link "${a.label}": ${to} is not a phone number`;
      if (/^http:/.test(to)) return `the link "${a.label}" goes to ${to}, which isn't secure (use https)`;
      const problem = broken(to.startsWith('#') ? base + path + to : to);
      return problem && `the link "${a.label}": ${problem}`;
    })));

    test('links to other sites open in a new tab, safely', () => everyPage(page => page.all('a').filter(a => /^https:/.test(a.attrs.href) && !a.attrs.href.startsWith(site))
      .map(a => (a.attrs.target !== '_blank' || !/\bnoopener\b/.test(a.attrs.rel ?? '')) && `${a.attrs.href}: target="${a.attrs.target}" rel="${a.attrs.rel}"`)));

    test('no heading, button, link or label is empty', () => everyPage(page => visible(page)
      .filter(el => ['h1', 'h2', 'h3', 'h4', 'a', 'button', 'legend', 'summary', 'label', 'dt', 'th'].includes(el.tag) && !el.label)
      .map(el => `an empty <${el.tag}>${el.attrs.class ? ` (${el.attrs.class})` : ''}${el.parent?.text ? ` next to "${el.parent.text.slice(0, 60)}"` : ''}. Fill in its text in the CMS`)));

    test('no placeholder or computer word shows through', () => everyPage(page => {
      const shown = [page.one('title').text, page.meta('description'), page.one('body').text, ...page.all(() => true).flatMap(el => ['alt', 'aria-label', 'title', 'placeholder'].map(a => el.attrs[a]).filter(Boolean))];
      return [...new Set(shown.flatMap(s => s.match(/\{\w+\}|\bundefined\b|\bNaN\b|\[object \w+\]|[₹$]\s*null/g) ?? []))]
        .map(found => `"${found}" is shown to visitors. Use {currency} {studentPrice} {othersPrice} {originalPrice} {year} or {nextMonday}, spelled exactly like that.`);
    }));

    test('pictures exist, say what they show and keep their place while loading', () => everyPage(page => page.all('img').flatMap(({ attrs }) => [
      broken(attrs.src),
      attrs.alt === undefined && `${attrs.src} has no alt text`,
      !(attrs.width > 0 && attrs.height > 0) && `${attrs.src} has no width and height`,
    ])));

    test('the pages stay light', t => everyPage((page, path) => {
      const own = [...page.all('link').filter(l => l.attrs.rel === 'stylesheet').map(l => l.attrs.href), ...page.all('script').map(s => s.attrs.src), ...page.all('img').map(i => i.attrs.src)].filter(src => src?.startsWith('/'));
      const kb = Math.round([fileOf(path), ...new Set(own.map(src => join(folder, src.slice(base.length))))].reduce((sum, f) => sum + statSync(f).size, 0) / 1024);
      if (kb > 600) warn(t, `${path} is ${kb} KB before compression. Smaller photos make it faster.`);
      return kb > 2048 && `${kb} KB is too heavy for phones. Make the photos smaller.`;
    }));
  });

  describe('security', () => {
    test('only our own scripts can run', () => everyPage(page => {
      const policy = page.meta('Content-Security-Policy') ?? '', scripts = page.all('script');
      const rule = part => policy.split('; ').find(p => p.startsWith(`${part} `)) ?? '';
      return [
        page.one('head').children.find(el => el.attrs['http-equiv'] || el.tag === 'script')?.attrs['http-equiv'] !== 'Content-Security-Policy' && 'the security policy must come before the first script',
        /unsafe/.test(rule('script-src')) && 'the policy lets any script run',
        ...['object-src', 'base-uri', 'form-action', 'connect-src'].map(part => !rule(part) && `no ${part} rule`),
        ...scripts.filter(s => !s.attrs.src && s.attrs.type !== 'application/ld+json').map(s => !rule('script-src').includes(createHash('sha256').update(s.code).digest('base64')) && `a script would be blocked: ${s.code.slice(0, 60)}`),
        ...scripts.filter(s => s.attrs.src && !s.attrs.src.startsWith('/')).map(s => !rule('script-src').includes(s.attrs.src) && `${s.attrs.src} would be blocked`),
        ...page.all(() => true).flatMap(el => Object.keys(el.attrs).filter(a => /^on/.test(a)).map(a => `${a}="…" on a <${el.tag}> would be blocked`)),
        ...page.all('form').map(f => f.attrs['data-endpoint'] && !rule('connect-src').includes(new URL(f.attrs['data-endpoint']).origin) && 'the forms may not reach the form receiver'),
      ];
    }));

    test('no password or secret key is published', () => {
      const secret = /-----BEGIN [A-Z ]*PRIVATE KEY|GOCSPX-[\w-]{10}|ya29\.[\w-]{20}|"refresh_token"|\bgh[pousr]_\w{30}|github_pat_\w{20}|\bsk_live_\w{10}|\bre_\w{8}_\w{16}|\bcfut_\w{20}|key_secret/;
      none(files.filter(f => /\.(html|js|css|json|xml|txt|webmanifest)$|\/_/.test(f)).filter(f => secret.test(text(f))).map(f => `${f} contains a secret key`));
    });
  });

  test('the small files are right', t => {
    const manifest = JSON.parse(text('/site.webmanifest'));
    none(manifest.icons.filter(i => !files.includes(`/${i.src}`)).map(i => `the icon ${i.src} is missing`));
    for (const f of ['/favicon.ico', '/favicon.png', '/apple-touch-icon.png', '/humans.txt']) assert.ok(files.includes(f), `${f} is missing`);
    const security = text('/.well-known/security.txt'), expires = Date.parse(security.match(/^Expires: (.+)$/m)[1]);
    assert.ok(security.includes(`Contact: mailto:${settings.contact.email}`), 'public/.well-known/security.txt has a different contact email than the CMS');
    if (expires < Date.now() + 30 * 864e5) warn(t, `public/.well-known/security.txt ${expires < Date.now() ? 'has expired' : 'expires within a month'}: give it a new date, up to a year ahead.`);
  });

  test('the footer shows which release this is', () => everyPage(page => !/^v\d+\.\d+\.\d+$/.test(page.one('footer').attrs['data-version']) && `version "${page.one('footer').attrs['data-version']}"`));

  test('visitor statistics: on only when there is a token, and then the Privacy page says so', () => everyPage((page, path) => {
    const on = Boolean(settings.analytics?.cloudflareToken), beacons = page.all('script').filter(s => /cloudflareinsights/.test(s.attrs.src ?? ''));
    return [
      beacons.length !== (on && site === LIVE ? 1 : 0) && `${beacons.length} statistics scripts`,
      path === '/privacy' && page.one('main').text.includes(legal.privacy.analyticsNote) !== on && `the note about statistics ${on ? 'is missing' : 'shows while they are off'}`,
    ];
  }));

  test('the team’s edit menu: only on the real site, and only while its script is in the CMS', () => everyPage(page => {
    const on = Boolean(settings.editMenu?.script) && site === LIVE, file = 'https://app.pagescms.org/api/site-preview.js';
    return [
      page.all('script').filter(s => s.attrs['data-src'] === file).length !== Number(on) && `the edit menu is ${on ? 'missing' : 'there'}`,
      page.all('script').some(s => /pagescms/.test(s.attrs.src ?? '')) && 'visitors would load the edit menu',
      page.meta('Content-Security-Policy').includes(file) !== on && `the security policy ${on ? 'blocks' : 'allows'} the edit menu`,
    ];
  }));
});
