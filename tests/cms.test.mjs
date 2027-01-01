// The CMS and the site: every word comes from there, and nothing the client does to a text can break the site.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { cms, content } from './helpers/cms.mjs';
import { openPage } from './helpers/html.mjs';
import { none } from './helpers/report.mjs';
import { buildVariant } from './helpers/variant.mjs';

const copies = [];
after(() => copies.forEach(c => c.remove()));

/** Builds a copy of the site after change(field, value) had its say on every text in the CMS. */
async function buildWith(change) {
  const texts = structuredClone(content);
  const walk = (fields, data) => fields.forEach(field => {
    if (!data || ['number', 'boolean', 'image'].includes(field.type)) return;
    if (field.type === 'object') return [field.list ? data[field.name] : [data[field.name]]].flat(2).forEach(d => walk(field.fields, d));
    data[field.name] = Array.isArray(data[field.name]) ? data[field.name].map(v => change(field, v)) : change(field, data[field.name]);
  });
  cms.content.forEach(e => walk(e.fields, texts[e.name]));
  const copy = await buildVariant(files => Object.assign(files, texts));
  copies.push(copy);
  assert.ok(copy.ok, copy.output);
  return copy;
}

test('every word on the site can be changed in the CMS', async () => {
  // replace every text by a sign; whatever can still be read is fixed in the code
  const address = /^(https?:\/\/|mailto:|tel:)|^[/#]\S*$|^\+\d+$|^\S+@\S+$/;
  const { dist } = await buildWith((field, value) => (address.test(value ?? '') || ['id', 'for', 'startDate'].includes(field.name) ? value : '§'));
  const own = text => /\p{L}{2,}/u.test(text.replace(/\S+@\S+/g, '')) && text !== 'Website'; // email addresses are from the CMS; "Website" is the hidden trap for bots
  none(readdirSync(dist, { recursive: true }).filter(f => f.endsWith('.html')).flatMap(file => {
    const page = openPage(readFileSync(join(dist, file), 'utf8'));
    if (page.meta('refresh')) return [];
    const read = node => (node.nodeName === '#text' ? [node.value.trim()] : ['script', 'style'].includes(node.tagName) ? [] : (node.childNodes ?? []).flatMap(read));
    const heard = page.all(() => true).flatMap(el => ['alt', 'aria-label', 'title', 'placeholder'].map(a => el.attrs[a] ?? ''));
    return [...new Set([...read(page.one('body').node), ...heard, page.one('title').text, page.meta('description')].filter(own))].map(text => `${file}: "${text}"`);
  }), 'Move these to src/content and .pages.yml:');
});

test('the site still builds when the client empties every text that isn’t required', () => buildWith((field, value) => (field.required ? value : '')));
