// Everything a visitor reads comes from src/content/*.json, which the client edits in
// Pages CMS ("Content Management for HabitRise"). This module loads those files and fills
// the placeholders the copy may use:
//   {currency} {studentPrice} {othersPrice} {originalPrice} {year} {nextMonday}
import settings from '../content/settings.json';
import home from '../content/home.json';
import founder from '../content/founder.json';
import about from '../content/about.json';
import services from '../content/services.json';
import register from '../content/register.json';
import riseread from '../content/riseread.json';
import legal from '../content/legal.json';
import { u } from './url';

export { settings, home, founder, about, services, register, riseread, legal };

// Someone can empty any text in the CMS, so everything below also takes missing text.
type Text = string | null | undefined;

const p = settings.pricing;
const values: Record<string, string> = {
  currency: p.currencySymbol,
  studentPrice: String(p.student.price),
  othersPrice: String(p.others.price),
  originalPrice: String(p.originalPrice),
  year: String(new Date().getFullYear()),
};

/** Plain text with placeholders filled ({nextMonday} becomes "next Monday"). */
export const t = (s?: Text) =>
  (s ?? '').replace(/\{(\w+)\}/g, (m, k) => (k === 'nextMonday' ? 'next Monday' : values[k] ?? m));

const esc = (s: Text) => (s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** HTML-safe text with placeholders filled; {nextMonday} becomes a live date the browser fills in. */
export const rich = (s?: Text) =>
  esc(t((s ?? '').replace(/\{nextMonday\}/g, '\u0000'))).replace(/\u0000/g, `<span data-next-monday>${esc(settings.dates.fallbackDay)}</span>`);

/** Internal links ("/about", "/#how") get the base path; external links and #anchors stay as they are.
 *  Anything that isn't a site path, #anchor, http(s), mailto: or tel: link (e.g. "javascript:…") becomes "#",
 *  so nothing typed into the CMS can run code on the site. */
export const href = (h?: Text) => {
  const v = (h ?? '').trim();
  if (v.startsWith('/') && !v.startsWith('//')) return u(v);
  if (v.startsWith('#') || /^(https?:|mailto:|tel:)/i.test(v)) return v;
  return '#';
};

export const initials = (name?: Text) =>
  (name ?? '').split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();

/** Avatar colours are part of the design, not the content, so they live here. */
const avatarColors = ['#268550', '#976c14', '#6b5bd2', '#cd434a', '#2d7aaf', '#0d2818'];
export const avatar = (i: number) => avatarColors[i % avatarColors.length];

export const money = (n: number) => `${p.currencySymbol}${n}`;
