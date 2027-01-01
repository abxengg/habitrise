// How habitrise.in answers: addresses, redirects from the old site, headers and the 404 page, on Cloudflare's own server.
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { request } from 'node:http';
import { after, before, describe, test } from 'node:test';
import { root } from './helpers/cms.mjs';
import { serve } from './helpers/server.mjs';

describe('how habitrise.in answers', () => {
  let site;
  before(async () => { site = await serve(); });
  after(() => site?.stop());
  const get = path => fetch(site.url + path, { redirect: 'manual' });
  const goesTo = async path => { const r = await get(path); return [r.status, r.headers.get('location')?.replace(site.url, '')]; };

  for (const path of ['/', '/register', '/rise-and-read', '/services', '/about', '/privacy', '/terms', '/legal/community-link-expired']) test(`${path} opens`, async () => {
    const r = await get(path);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /^text\/html/);
  });

  test('the old site’s addresses move for good, and keep campaign tags', async () => {
    assert.deepEqual(await goesTo('/join'), [301, '/register']);
    assert.deepEqual(await goesTo('/program'), [301, '/#program']);
    assert.deepEqual(await goesTo('/testimonials'), [301, '/#stories']);
    assert.deepEqual(await goesTo('/join?utm_source=instagram'), [301, '/register?utm_source=instagram']);
  });

  test('other ways to write an address lead to the one true address', async () => {
    for (const path of ['/register/', '/register.html']) {
      const [status, to] = await goesTo(path);
      assert.ok([301, 307, 308].includes(status), `${path} answers ${status}`);
      assert.equal(to, '/register');
    }
  });

  test('a page that doesn’t exist says so, with our own 404 page', async () => {
    for (const path of ['/nope', '/register/nope', '/wp-login.php']) {
      const r = await get(path);
      assert.equal(r.status, 404, path);
      assert.match(await r.text(), /class="nf/);
    }
  });

  test('files have the right type', async () => {
    const types = { '/sitemap.xml': 'application/xml', '/robots.txt': 'text/plain', '/site.webmanifest': 'application/manifest+json', '/favicon.ico': 'image/', '/og-image.png': 'image/png', '/.well-known/security.txt': 'text/plain' };
    for (const [path, type] of Object.entries(types)) { const r = await get(path); assert.equal(r.status, 200, path); assert.ok(r.headers.get('content-type').startsWith(type), `${path} is ${r.headers.get('content-type')}`); }
  });

  test('every answer carries the security headers', async () => {
    for (const path of ['/', '/register', '/nope', '/og-image.png']) {
      const { headers } = await get(path);
      assert.equal(headers.get('x-content-type-options'), 'nosniff', path);
      assert.equal(headers.get('content-security-policy'), "frame-ancestors 'none'", path);
      assert.equal(headers.get('referrer-policy'), 'strict-origin-when-cross-origin', path);
      assert.match(headers.get('strict-transport-security'), /^max-age=\d{7,}/, path);
      assert.match(headers.get('permissions-policy'), /camera=\(\)/, path);
    }
  });

  test('pages are always fresh, files with a version in their name are kept for a year', async () => {
    assert.match((await get('/')).headers.get('cache-control'), /max-age=0, must-revalidate/);
    const [file] = readdirSync(new URL('dist/_astro/', root));
    assert.equal((await get(`/_astro/${file}`)).headers.get('cache-control'), 'public, max-age=31536000, immutable');
  });

  test('only habitrise.in may be found by Google, not Cloudflare’s own workers.dev address', async () => {
    const robots = host => new Promise((resolve, reject) => request({ port: site.port, host: '127.0.0.1', path: '/', headers: { host } }, r => { r.resume(); resolve(r.headers['x-robots-tag']); }).on('error', reject).end());
    assert.equal(await robots('habitrise.someone.workers.dev'), 'noindex');
    assert.equal(await robots('habitrise.in'), undefined);
  });

  test('the setup files stay private', async () => {
    for (const path of ['/_headers', '/_redirects', '/wrangler.jsonc', '/package.json', '/.git/config']) assert.equal((await get(path)).status, 404, path);
  });
});
