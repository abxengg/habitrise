// The content files together with the CMS form that edits them (.pages.yml), so a test can name a field the way
// the client sees it: "Home page → Success stories → Stories 3 → Name".
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

export const root = new URL('../../', import.meta.url);
export const read = path => readFileSync(new URL(path, root), 'utf8');

export const cms = parse(read('.pages.yml'));
/** The content files by their CMS name: content.home, content.settings, … */
export const content = Object.fromEntries(cms.content.map(e => [e.name, JSON.parse(read(e.path))]));

const plainLabel = label => String(label).replace(/^[^\p{L}'"]+/u, '');

function* walk(fields, data, path) {
  for (const field of fields) {
    const value = data?.[field.name];
    yield { field, value, where: [...path, field.label].join(' → ') };
    if (field.type !== 'object') continue;
    if (field.list) for (const [i, item] of (value ?? []).entries()) yield* walk(field.fields, item, [...path, `${field.label} ${i + 1}`]);
    else yield* walk(field.fields, value, [...path, field.label]);
  }
}

/** Every field of every content file: { field, value, where }. */
export const allFields = () => cms.content.flatMap(e => [...walk(e.fields, content[e.name], [plainLabel(e.label)])]);

/** Things in the files that the CMS form doesn't show. */
export function unknownKeys() {
  const extra = (fields, data, path) => Object.entries(data ?? {}).flatMap(([key, value]) => {
    const field = fields.find(f => f.name === key);
    if (!field) return [`${path}.${key}`];
    if (field.type !== 'object') return [];
    return (field.list ? value : [value]).flatMap((v, i) => extra(field.fields, v, `${path}.${key}${field.list ? `[${i}]` : ''}`));
  });
  return cms.content.flatMap(e => extra(e.fields, content[e.name], e.path));
}
