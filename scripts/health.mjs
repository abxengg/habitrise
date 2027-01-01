// Is habitrise.in up, findable on Google and able to take sign-ups? Every 3 hours (.github/workflows/health.yml) and after each deploy.
//   node scripts/health.mjs                       the live site
//   node scripts/health.mjs <address> <version>   another address, and this release must be on it
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const settings = JSON.parse(readFileSync(new URL('../src/content/settings.json', import.meta.url), 'utf8'));

/** Returns { problems, note }: what is wrong, in plain words (empty = healthy), and anything worth knowing. */
export async function checkHealth({ site = settings.seo.siteUrl, receiver = settings.forms.endpoint, version, tries = 3, wait = 15_000 } = {}) {
  const get = (path = '') => fetch(path ? new URL(path, site) : receiver, { signal: AbortSignal.timeout(20_000), headers: { 'cache-control': 'no-cache' } });
  const problems = [];
  let note = '';
  /** One hiccup is not an outage, so each check gets a few tries. look() returns what is wrong, or nothing. */
  const check = async look => {
    for (let n = 1; ; n++) {
      const problem = await look().catch(err => `no answer (${err.cause?.code ?? err.name})`);
      if (!problem) return;
      if (n >= tries) return problems.push(problem);
      await new Promise(r => setTimeout(r, wait));
    }
  };

  await Promise.all([
    check(async () => {
      const r = await get('/'), html = await r.text();
      if (r.headers.get('server') === 'Vercel') { note = `${site} still shows the previous site on Vercel, so the new one isn't checked yet.`; return; }
      const live = html.match(/data-version="([^"]+)"/)?.[1];
      if (!r.ok) return `The home page answers "${r.status}".`;
      if (!live) return 'The address shows something else than the HabitRise site.';
      if (version && live !== version) return `The site still shows ${live} instead of ${version}.`;
      if (!/<meta name="robots" content="index, follow/.test(html)) return 'Google is told to leave the site out (noindex).';
      note = `${site} shows release ${live}.`;
    }),
    check(async () => {
      const r = await get('/register'), html = await r.text();
      if (r.headers.get('server') === 'Vercel') return;
      if (!r.ok) return `The Join page answers "${r.status}".`;
      if (!html.includes('data-kind="register"')) return 'The Join page has no registration form.';
    }),
    check(async () => {
      const r = await get(), body = await r.text();
      if (!/"ok":\s*true/.test(body)) return `The form receiver doesn't answer, so no sign-up can be saved (it says "${body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120)}").`;
    }),
  ]);
  return { problems, note };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [site, version] = process.argv.slice(2);
  const { problems, note } = await checkHealth({ site: site || undefined, version: version || undefined });
  console.log([...problems.map(p => `- ❌ ${p}`), ...(problems.length ? [] : ['- ✅ The site, the Join page and the form receiver all answer.']), ...(note ? [`- ${note}`] : [])].join('\n'));
  process.exitCode = problems.length ? 1 : 0;
}
