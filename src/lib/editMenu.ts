// The "Edit this page" menu from Pages CMS, for the team: add #admin to the end of any page's address.
// It needs the project's key, in the CMS under Site settings → Edit button on the website. That field takes the whole script
// from Pages CMS (Admin → Website → Copy script) or just the key. The key is made to be published; editing still needs a sign-in.
// Visitors never load the menu (see the end of layouts/Shell.astro), and no other script can be added this way.
import { settings } from './content';

const typed = (settings.editMenu?.script ?? '').trim();
const project = (typed.match(/data-project="(v1\.[\w.-]+)"/) ?? typed.match(/^(v1\.[\w.-]+)$/))?.[1];
const trigger = typed.match(/data-trigger="([\w-]+)"/)?.[1] ?? 'admin';
export const editMenu = project ? { src: 'https://app.pagescms.org/api/site-preview.js', project, trigger } : null;
