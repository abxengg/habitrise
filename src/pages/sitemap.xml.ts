// /sitemap.xml — every public page with the date its content last changed (from git).
// Google uses lastmod only when it's honest, and ignores priority and changefreq, so those aren't here.
import type { APIRoute } from 'astro';
import { execFileSync } from 'node:child_process';
import { u } from '../lib/url';

const pages = {
  '/': ['src/content/home.json', 'src/pages/index.astro'],
  '/register': ['src/content/register.json', 'src/pages/register.astro'],
  '/rise-and-read': ['src/content/riseread.json', 'src/pages/rise-and-read.astro'],
  '/services': ['src/content/services.json', 'src/pages/services.astro'],
  '/about': ['src/content/about.json', 'src/content/founder.json', 'src/pages/about.astro'],
  '/privacy': ['src/content/legal.json'],
  '/terms': ['src/content/legal.json'],
};

// No date at all is better than a wrong one, e.g. when the build has no git history.
const lastChange = (files: string[]) => {
  try { return execFileSync('git', ['log', '-1', '--format=%cs', '--', ...files], { encoding: 'utf8' }).trim(); } catch { return ''; }
};

export const GET: APIRoute = ({ site }) => {
  const urls = Object.entries(pages).map(([path, files]) => {
    const date = lastChange(files);
    return `  <url><loc>${new URL(u(path), site).href}</loc>${date && `<lastmod>${date}</lastmod>`}</url>`;
  });
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
