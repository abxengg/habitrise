// Writes the two files Cloudflare reads from dist/: _redirects (old addresses → new ones, as 301s) and
// _headers (security headers a <meta> tag can't set, and how long browsers may keep files).
// Other hosts ignore them; there, Astro's own redirect pages do the same job.
import { writeFileSync } from 'node:fs';

const HEADERS = `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=()
  Content-Security-Policy: frame-ancestors 'none'
  Strict-Transport-Security: max-age=31536000
/_astro/*
  Cache-Control: public, max-age=31536000, immutable
/img/*
  Cache-Control: public, max-age=86400
/ads/*
  Cache-Control: public, max-age=86400
https://:project.:account.workers.dev/*
  X-Robots-Tag: noindex
`;

/** @param {Record<string, string>} moved */
export default function hosting(moved) {
  return {
    name: 'habitrise-hosting',
    hooks: {
      'astro:build:done': (/** @type {{ dir: URL }} */ { dir }) => {
        const lines = Object.entries(moved).map(([from, to]) => `${from} ${to} 301`);
        writeFileSync(new URL('_redirects', dir), lines.join('\n') + '\n');
        writeFileSync(new URL('_headers', dir), HEADERS);
      },
    },
  };
}
