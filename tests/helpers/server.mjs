// Serves a build with Cloudflare's own server (wrangler dev), so addresses, redirects and headers behave as they will on habitrise.in.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root } from './cms.mjs';

const project = fileURLToPath(root);
const freePort = () => new Promise(resolve => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); }); });

async function start(dir) {
  const port = await freePort(), own = mkdtempSync(join(tmpdir(), 'habitrise-server-')); // servers must not share their files
  const wrangler = spawn(process.execPath, [join(project, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', own], {
    cwd: dir, stdio: ['ignore', 'pipe', 'pipe'], detached: true, // a group of its own, so it can be stopped with everything it started
    env: { ...process.env, CI: '1', NODE_ENV: 'test', WRANGLER_SEND_METRICS: 'false', WRANGLER_HIDE_BANNER: 'true' },
  });
  let output = '';
  for (const stream of [wrangler.stdout, wrangler.stderr]) stream.on('data', d => (output += d));
  const gone = new Promise(resolve => wrangler.once('close', () => { rmSync(own, { recursive: true, force: true }); resolve(); }));
  const kill = () => { try { process.kill(-wrangler.pid, 'SIGKILL'); } catch { wrangler.kill('SIGKILL'); } };
  process.once('exit', kill);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(1));
  const stop = () => { kill(); return gone; };
  const url = `http://localhost:${port}`;
  for (const giveUp = Date.now() + 40_000; ; await new Promise(r => setTimeout(r, 100))) {
    if (await fetch(url).then(r => r.ok, () => false)) return { url, port, stop };
    if (wrangler.exitCode !== null || Date.now() > giveUp) { await stop(); process.off('exit', kill); throw new Error(`Cloudflare's local server didn't start:\n${output}`); }
  }
}

/** dir is a folder with wrangler.jsonc and dist/. Returns { url, port, stop() }. */
export async function serve(dir = project) {
  // servers that start in the same instant can pick the same internal port; the next try gets another one
  for (let tries = 1; ; tries++) {
    try { return await start(dir); } catch (err) { if (tries === 5) throw err; }
  }
}
