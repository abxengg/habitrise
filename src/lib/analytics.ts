// Visitor statistics: Cloudflare Web Analytics (free, no cookies). Off until a token is pasted in the CMS:
// Site settings → Visitor statistics. The field takes the token or the whole snippet Cloudflare shows.
// Setting a token also opens the security policy for it (integrations/csp.mjs) and adds the note to the Privacy page.
import { settings } from './content';

const typed = (settings.analytics?.cloudflareToken ?? '').trim();
export const analyticsToken = (typed.match(/"token":\s*"([\w-]+)"/) ?? typed.match(/^([\w-]+)$/))?.[1] ?? '';
