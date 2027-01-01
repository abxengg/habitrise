// What the client can edit in the CMS. Anything that would break the site stops the deploy and says where to fix it;
// anything that is only worth improving is a warning (⚠).
import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { describe, test } from 'node:test';
import { allFields, cms, content, root, unknownKeys } from './helpers/cms.mjs';
import { none, warn } from './helpers/report.mjs';

const { settings, register, riseread, services, founder } = content;
const fields = allFields();
const empty = v => v === undefined || v === null || v === '';
const isWebAddress = v => { try { return new URL(v).protocol === 'https:'; } catch { return false; } };
const EMAIL = /^[^\s@<>"']+@[^\s@<>"']+\.[A-Za-z]{2,24}$/;

describe('the CMS form and the content files fit together', () => {
  test('everything in the files can be edited in the CMS', () => none(unknownKeys(), 'Not in .pages.yml:'));

  test('the form itself is written correctly', () => {
    const known = new Set(['name', 'label', 'type', 'description', 'required', 'list', 'fields', 'options', 'pattern']);
    const types = new Set(['object', 'string', 'text', 'number', 'boolean', 'image']);
    none(fields.flatMap(({ field, where }) => [
      ...Object.keys(field).filter(k => !known.has(k)).map(k => `${where}: "${k}" is not an option (is a label with a comma missing its quotes?)`),
      ...(types.has(field.type) ? [] : [`${where}: unknown type "${field.type}"`]),
    ]));
  });

  test('each save says who changed which file, the way the admin dashboard looks for it', () => {
    for (const [action, message] of Object.entries(cms.settings.commit.templates)) {
      assert.match(message, action === 'rename' ? /\{oldPath\}.*\{newPath\}/ : /\{path\}/, action);
      assert.match(message, /^\{userName\} .*\(via Pages CMS\)$/, action);
      assert.doesNotMatch(message, /email/i, 'this repository is public');
    }
  });

  test('“Open page” and “Edit this page” lead to the right place', () => {
    const { url } = cms.settings.site, linked = cms.content.filter(e => e.site), pages = ['/', '/register', '/rise-and-read', '/services', '/about', '/privacy', '/terms'];
    assert.ok(['https://habitrise.in', 'https://habitrise.theabx.workers.dev'].includes(url), `.pages.yml → settings → site: ${url} isn’t an address of this site`);
    none(linked.filter(e => !pages.includes(e.site.path)).map(e => `${e.name}: ${e.site.path} isn’t a page`));
    const editable = linked.filter(e => e.site.menu !== false).map(e => e.site.path);
    none(editable.filter((path, i) => editable.indexOf(path) !== i).map(path => `${path} belongs to two sections, so “Edit this page” can’t choose: give one of them menu: false`));
  });

  test('every value has the right kind', () => {
    const fits = (type, v) => (type === 'number' ? Number.isFinite(v) : type === 'boolean' ? typeof v === 'boolean' : type === 'object' ? typeof v === 'object' && !Array.isArray(v) : typeof v === 'string');
    none(fields.filter(({ field, value }) => !empty(value) && !(field.list ? Array.isArray(value) && value.every(v => fits(field.type, v)) : fits(field.type, value)))
      .map(({ field, where }) => `${where} must be ${field.list ? 'a list of ' : ''}${field.type}`));
  });

  test('lists have as many items as the design needs', () => {
    none(fields.filter(({ field }) => field.list && typeof field.list === 'object').flatMap(({ field: { list }, value, where }) => {
      const n = value?.length ?? 0;
      return (list.min !== undefined && n < list.min) || (list.max !== undefined && n > list.max)
        ? [`${where}: has ${n}, needs ${list.min === list.max ? `exactly ${list.min}` : `${list.min ?? 0} to ${list.max ?? 'any number'}`}`] : [];
    }));
  });

  test('required fields are filled in', () => none(fields.filter(({ field, value }) => field.required && empty(value)).map(f => `${f.where} is empty`)));
});

describe('settings that would break something for visitors', () => {
  const set = (label, value, ok, hint) => test(label, () => assert.ok([value].flat().every(ok), `Site settings → ${label}: ${hint} It is now "${value}".`));
  const { pricing, forms, contact, seo, socials, analytics, editMenu } = settings;

  set('Prices', [pricing.student.price, pricing.others.price, pricing.originalPrice], p => Number.isInteger(p) && p > 0, 'prices are whole numbers above 0.');
  set('Razorpay payment links', [pricing.student.paymentUrl, pricing.others.paymentUrl], v => empty(v) || isWebAddress(v), 'paste the full link, starting with https://, or leave it empty.');
  set('Form receiver URL', forms.endpoint, v => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(v), 'it starts with https://script.google.com/macros/s/ and ends in /exec. Without it no form works.');
  set('Notification email', String(forms.notifyEmail).split(','), v => EMAIL.test(v.trim()), 'use name@example.com, with a comma between several.');
  set('Country code', forms.countryCode, v => /^\+[1-9]\d{0,2}$/.test(v), 'use a plus and the number, like +91. Otherwise every sign-up is turned away.');
  set('Contact email', contact.email, v => EMAIL.test(v), 'use name@example.com.');
  set('WhatsApp link', contact.whatsapp, v => /^https:\/\/wa\.me\/[1-9]\d{7,14}(\?text=\S+)?$/.test(v), 'use https://wa.me/ and the number with its country code, like https://wa.me/919876543210.');
  set('Social links', Object.values(socials), v => empty(v) || isWebAddress(v), 'paste the full address, starting with https://, or leave it empty.');
  set('Website address', seo.siteUrl, v => v === 'https://habitrise.in', 'it must be https://habitrise.in, or Google is told to leave the site out.');
  set('Cloudflare Web Analytics token', analytics?.cloudflareToken, v => empty(v) || /"token":\s*"[\w-]{16,}"/.test(v) || /^[\w-]{16,}$/.test(v.trim()), 'paste the token or the whole snippet from Cloudflare, or leave it empty.');
  set('Edit button on the website', editMenu?.script, v => empty(v) || /data-project="v1\.[\w.-]{32,512}"/.test(v) || /^v1\.[\w.-]{32,512}$/.test(v.trim()), 'paste the script from Pages CMS → Admin → Website, or leave it empty.');
  set('Google Search Console code', seo.googleVerification, v => empty(v) || /^[\w-]{20,}$/.test(v), 'paste only the part inside content="…".');
  set('X/Twitter handle', seo.twitterHandle, v => empty(v) || /^@\w{1,15}$/.test(v), 'use @name.');

  test('Rise & Read start date', () => {
    const d = riseread.startDate;
    assert.ok(/^\d{4}-\d\d-\d\d$/.test(d) && new Date(d).toISOString().startsWith(d), `Rise & Read page → Start date must be a real date like 2027-01-01. It is now "${d}".`);
  });

  test('Rise & Read: "Student" is the first "I am a" choice', () => {
    assert.match(riseread.final.iAmOptions[0], /student/i, 'Rise & Read page → Sign-up form → the student choice must stay first: it shows the college email field.');
  });

  test('services have their own id, and an audience that exists', () => {
    const ids = services.services.map(s => s.id), audiences = services.hero.filters.map(f => f.id);
    assert.equal(new Set(ids).size, ids.length, `Services page → two services share an id: ${ids}`);
    none(services.services.flatMap(s => (s.for ?? []).filter(a => !audiences.includes(a)).map(a => `Services page → ${s.title}: audience "${a}" is not one of ${audiences.join(', ')}`)));
  });

  test('photos are there and not too heavy', t => {
    for (const [name, path] of Object.entries(founder.photos)) {
      const file = new URL(`public${path}`, root), where = `Founder → Photos → ${name}`;
      assert.match(path, /^\/img\/.+\.(webp|jpe?g|png|avif)$/i, `${where}: choose a .webp, .jpg or .png photo`);
      assert.ok(existsSync(file), `${where}: the photo ${path} is missing`);
      const kb = Math.round(statSync(file).size / 1024);
      assert.ok(kb <= 1024, `${where}: ${path} is ${kb} KB. Make it smaller than 1 MB (200 KB is ideal), or phones load the page slowly.`);
      if (kb > 300) warn(t, `${where}: ${path} is ${kb} KB. Under 200 KB loads faster.`);
    }
  });
});

describe('worth a look (these never stop a deploy)', () => {
  const optional = /optional|payment link|visitor statistics/i;

  test('texts that are empty', t => {
    const blanks = fields.filter(({ field, value, where }) => ['string', 'text'].includes(field.type) && !field.list && !field.required && empty(value) && !optional.test(where + (field.description ?? '')));
    for (const { where } of blanks) warn(t, `${where} is empty`);
  });

  test('titles and descriptions fit in Google’s results', t => {
    const { pricing: p, seo } = settings;
    const fill = s => String(s ?? '').replaceAll('{studentPrice}', p.student.price).replaceAll('{othersPrice}', p.others.price).replaceAll('{currency}', p.currencySymbol);
    for (const e of cms.content) for (const [where, block] of [[e.label, content[e.name]], ...Object.entries(content[e.name])]) {
      if (!block?.seo?.title) continue;
      const title = fill(block.seo.title) + (e.name === 'home' ? '' : seo.titleSuffix), text = fill(block.seo.description);
      if (title.length > 60) warn(t, `${where}: the page title is ${title.length} characters, Google shows about 60: "${title}"`);
      if (text.length > 160 || text.length < 50) warn(t, `${where}: the description is ${text.length} characters, 50 to 160 works best`);
    }
  });

  test('prices, dates and the brand name', t => {
    const { student, others, originalPrice } = settings.pricing;
    if (student.price > others.price || others.price > originalPrice) warn(t, `Prices: students ${student.price}, professionals ${others.price}, regular ${originalPrice}. Is that the right way round?`);
    const closed = [student, others].filter(p => !p.paymentUrl).map(p => p.label);
    if (closed.length) warn(t, `No Razorpay link yet for ${closed.join(' and ')}: the button says "${register.form.soonButton}" and nobody can register for ${closed.length > 1 ? 'these plans' : 'this plan'}.`);
    if (Date.parse(riseread.startDate) < Date.now() - 864e5) warn(t, `Rise & Read started on ${riseread.startDate}. Update its dates, or close the sign-ups.`);
    for (const plan of riseread.pricing.plans) if (/free/i.test(plan.price) && !/member/i.test(plan.name)) warn(t, `Rise & Read: the free plan "${plan.name}" needs the word "member" in its name, or free seats aren't checked.`);
    for (const { where, value } of fields) if (/habit rise/i.test(JSON.stringify(value ?? '')) && typeof value === 'string') warn(t, `${where}: "Habit Rise" is written as one word, HabitRise`);
  });
});
