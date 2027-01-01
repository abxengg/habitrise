// @ts-check
import { defineConfig } from 'astro/config';
import csp from './integrations/csp.mjs';
import hosting from './integrations/hosting.mjs';

// Static output: `npm run build` writes plain HTML/CSS/JS to dist/.
// Defaults target habitrise.in (site root). The GitHub Pages preview builds with
// SITE_URL=https://abxengg.github.io and BASE_PATH=/habitrise instead.
const base = process.env.BASE_PATH || '/';
const at = (/** @type {string} */ path) => base.replace(/\/$/, '') + path;

// Pages of the previous habitrise.in and where each one lives now. Keep these for at least a year after launch,
// so Google and old shared links carry over. Cloudflare sends them as real 301s (integrations/hosting.mjs).
const moved = {
  '/join': '/register',
  '/program': '/#program',
  '/testimonials': '/#stories',
};

export default defineConfig({
  site: process.env.SITE_URL || 'https://habitrise.in',
  base,
  // One address per page, with no slash at the end: /register, not /register/. Same as the previous site and the sitemap.
  trailingSlash: 'never',
  build: { format: 'file' },
  redirects: Object.fromEntries(Object.entries(moved).map(([from, to]) => [from, at(to)])),
  integrations: [csp(), hosting(moved)],
});
