// A small way to look around in a built page.
import { parse } from 'parse5';

class Element {
  constructor(node, parent) {
    this.node = node;
    this.parent = parent;
    this.tag = node.tagName ?? '';
    this.attrs = Object.fromEntries((node.attrs ?? []).map(a => [a.name, a.value]));
    this.children = (node.childNodes ?? []).filter(n => n.tagName).map(n => new Element(n, this));
  }
  /** Everything inside that matches: a tag name, a list of tag names, or a function. */
  all(match) {
    const test = typeof match === 'function' ? match : el => [match].flat().includes(el.tag);
    return this.children.flatMap(c => [...(test(c) ? [c] : []), ...c.all(test)]);
  }
  one(match) { return this.all(match)[0]; }
  /** The text inside, the way a search engine joins it. */
  get text() {
    const collect = n => (n.nodeName === '#text' ? n.value : ['script', 'style', 'template'].includes(n.tagName) ? '' : (n.childNodes ?? []).map(collect).join(''));
    return collect(this.node).replace(/\s+/g, ' ').trim();
  }
  /** What a screen reader calls it. */
  get label() { return this.attrs['aria-label'] || this.text || this.all('img').map(i => i.attrs.alt).join(' ').trim(); }
  /** The code inside a <script>. */
  get code() { return (this.node.childNodes ?? []).map(n => n.value).join(''); }
}

export function openPage(html) {
  const page = new Element(parse(html), null);
  const meta = name => page.one(el => el.tag === 'meta' && (el.attrs.name === name || el.attrs.property === name || el.attrs['http-equiv'] === name))?.attrs.content;
  return Object.assign(page, {
    html, meta,
    link: rel => page.one(el => el.tag === 'link' && el.attrs.rel === rel)?.attrs.href,
    ids: new Set(page.all(el => el.attrs.id).map(el => el.attrs.id)),
    data: page.all(el => el.tag === 'script' && el.attrs.type === 'application/ld+json').map(el => JSON.parse(el.code)),
  });
}
