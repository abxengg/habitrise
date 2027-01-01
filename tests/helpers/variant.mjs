// Builds a copy of the site with different content, as if the client had changed it in the CMS. The project isn't touched.
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root } from './cms.mjs';

const project = fileURLToPath(root);

/** change(file) gets { settings, home, … } to edit in place. Returns { dir, output, ok, remove() }; the pages are in dir/dist. */
export function buildVariant(change, env = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'habitrise-'));
  for (const part of ['src', 'public', 'integrations', 'package.json', 'astro.config.mjs', 'tsconfig.json', 'wrangler.jsonc', '.pages.yml']) cpSync(join(project, part), join(dir, part), { recursive: true });
  symlinkSync(join(project, 'node_modules'), join(dir, 'node_modules'), 'junction');
  const files = Object.fromEntries(['settings', 'home', 'founder', 'about', 'services', 'register', 'riseread', 'legal'].map(n => [n, join(dir, 'src/content', `${n}.json`)]));
  const content = Object.fromEntries(Object.entries(files).map(([n, f]) => [n, JSON.parse(readFileSync(f, 'utf8'))]));
  change(content);
  for (const [n, f] of Object.entries(files)) writeFileSync(f, JSON.stringify(content[n], null, 2));
  const run = spawnSync(process.execPath, [join(project, 'node_modules/astro/bin/astro.mjs'), 'build'], { cwd: dir, encoding: 'utf8', env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', ...env } });
  return { dir, dist: join(dir, 'dist'), ok: run.status === 0, output: run.stdout + run.stderr, remove: () => rmSync(dir, { recursive: true, force: true }) };
}
