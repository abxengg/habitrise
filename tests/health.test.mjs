// The health check itself: it must stay quiet when all is well, and say what is wrong when it isn't.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { checkHealth } from '../scripts/health.mjs';
import { root } from './helpers/cms.mjs';

const page = name => readFileSync(new URL(`dist/${name}.html`, root), 'utf8');
const healthy = { '/': [200, page('index')], '/register': [200, page('register')], '/exec': [200, '{"ok":true,"service":"HabitRise form receiver"}'] };
const version = healthy['/'][1].match(/data-version="([^"]+)"/)[1];

/** Runs the check against a pretend internet: path → [status, body, headers]. */
async function check(answers, options = {}) {
  const server = createServer((req, res) => { const [status, body, headers = {}] = { ...healthy, ...answers }[req.url]; res.writeHead(status, headers).end(body); });
  await new Promise(r => server.listen(0, r));
  const site = `http://localhost:${server.address().port}`;
  const result = await checkHealth({ site, receiver: `${site}/exec`, wait: 0, ...options });
  server.closeAllConnections();
  server.close();
  return result;
}

test('healthy: nothing to report', async () => {
  const { problems, note } = await check({}, { version });
  assert.deepEqual(problems, []);
  assert.match(note, new RegExp(version));
});

const outages = {
  'the site is down': [{ '/': [500, 'error'] }, /home page answers "500"/],
  'the domain shows something else': [{ '/': [200, '<h1>This domain is for sale</h1>'] }, /something else/],
  'the site hides from Google': [{ '/': [200, healthy['/'][1].replace('content="index, follow', 'content="noindex, follow')] }, /noindex/],
  'the Join page is gone': [{ '/register': [404, 'not found'] }, /Join page answers "404"/],
  'the form receiver shows an error page': [{ '/exec': [200, '<html><title>Error</title>Script function not found</html>'] }, /no sign-up can be saved.*Script function not found/],
};
for (const [name, [answers, expected]] of Object.entries(outages)) test(name, async () => {
  const { problems } = await check(answers);
  assert.equal(problems.length, 1);
  assert.match(problems[0], expected);
});

test('an older release than the one just published', async () => {
  assert.match((await check({}, { version: 'v99.0.0' })).problems[0], /still shows .* instead of v99\.0\.0/);
});

test('no answer at all', async () => {
  const { problems } = await checkHealth({ site: 'http://localhost:1', receiver: 'http://localhost:1/exec', tries: 1, wait: 0 });
  assert.equal(problems.length, 3);
  assert.match(problems[0], /no answer/);
});

test('one hiccup is not an outage', async () => {
  let asked = 0;
  const server = createServer((req, res) => { if (req.url === '/' && asked++ === 0) return req.socket.destroy(); const [status, body] = healthy[req.url]; res.writeHead(status).end(body); });
  await new Promise(r => server.listen(0, r));
  const site = `http://localhost:${server.address().port}`;
  const { problems } = await checkHealth({ site, receiver: `${site}/exec`, wait: 0 });
  server.close();
  assert.deepEqual(problems, []);
  assert.equal(asked, 2);
});

test('until the domain moves, the previous site on Vercel raises no alarm', async () => {
  const old = [200, '<title>HabitRise</title>', { server: 'Vercel' }];
  const { problems, note } = await check({ '/': old, '/register': old });
  assert.deepEqual(problems, []);
  assert.match(note, /previous site/);
});
