<div align="center">

<img src="public/img/brand/mark-black.png" alt="HabitRise logo" height="72" />

# HabitRise

**Build the system.** The website for the 21-day 6 AM habit challenge.

[Live site](https://habitrise.theabx.workers.dev) · [Edit content](https://app.pagescms.org/github/abxengg/habitrise/main) · [Releases](https://github.com/abxengg/habitrise/tags)

</div>

---

## About

**HabitRise** is a 21-day live habit challenge run by **Manikandan Rajendran (Mani)**: a PMP-certified delivery
lead, habit coach and Toastmaster. Members show up on Zoom at **6:00 AM IST** every morning, work through the
**S.A.V.E.R.S** routine (Silence, Affirmations, Visualisation, Exercise, Reading, Scribing) and keep each other
accountable in a private Skool community.

This repository is the public website: a fast, static site with every word editable by the client, registrations
that land in a Google Sheet, and payments handed off to Razorpay.

| Page | What it's for |
|---|---|
| `/` | Home: streak-tracker hero, how a morning works, the 21-day program, the Skool community, the founder, member stories, FAQ |
| `/register` | **Join**, with a tab for each program, each a rectangular ticket with a live stub that fills in as you type. **21-Day HabitRise Challenge**: 3-step form (plan → about you → contact), then Razorpay. **Rise & Read 2027**: plan + details. `/register?program=riseread` opens the second tab |
| `/services` | The service cards, styled as index cards (white stock, red header line, faint rules; the flagship is taped on), with icon, tag, one line, 3 points, price and button, with a "Who is it for?" filter that smoothly brings matching cards to the front; cards lean toward the pointer, the icon bounces and the points tick in on hover. Then "How we work together" and an enquiry form of 5 numbered questions with a progress counter |
| `/rise-and-read` | **Rise & Read 2027**: a 21-day reading-habit challenge starting 1 January 2027 (waitlist landing page with its own prices and a sign-up form) |
| `/about` | The founder's story, background and coaching areas |
| `/privacy`, `/terms` | Privacy Policy and Terms of Use, with a sticky contents list (text in the CMS under ⚖️ Privacy & Terms) |
| `404` | A comic panel where the "0" is a sleepy alarm clock that hit snooze; tap it to wake it and save the streak |

**On every page:** the menu marks the page you're on with a small amber ✱ (the phone tab bar lights it up); the footer shows the live release number (e.g. `v1.0.6`)
and the maker's credit; a newsletter signup styled as a letter (footer), floating Instagram / LinkedIn / WhatsApp buttons,
and on phones an app-style tab bar at the bottom with **Join** in the middle. On phones the tab bar and top header slide away while
you scroll down (and return when you scroll up), and the three contact buttons fold into one small button.

---

## How it all fits together

```
 Client edits in Pages CMS ──Save──▶ GitHub repo (src/content/*.json)
                                              │
 Client presses "Redeploy site" ─────▶ GitHub Actions: build → test → deploy → release vX.Y.Z
                                              │
                                              ▼
                       habitrise.in (Cloudflare) + preview (GitHub Pages)
                                              │
 Visitor submits a form ──────────────▶ Google Apps Script ──▶ Google Sheet row + email
                                              │
 Registration ─────────────────────────▶ Razorpay payment link for the chosen plan
```

---

## Editing the website (Pages CMS)

Every word on the site, including buttons, labels, placeholders, form messages, SEO text and the 404 page, lives in
`src/content/*.json` and is edited in **[Pages CMS](https://app.pagescms.org/github/abxengg/habitrise/main)**. The editing screens are defined in
[`.pages.yml`](.pages.yml).

### Giving someone access

The Pages CMS GitHub App must be installed on `abxengg/habitrise` once, by the repo owner. Sign in at app.pagescms.org
with the `abxengg` GitHub account, install the app for this repository, and open the project. After that, add editors
in either of these ways:

- **By email (no GitHub account needed):** in Pages CMS, open the project's **Collaborators** page and invite
  their email. They sign in with a link sent to their inbox.
- **By GitHub account:** in the repo's **Settings → Collaborators → Add people**, give them **Write** access. They sign
  in to Pages CMS with GitHub.

Anyone with access can edit everything in the CMS, including prices and payment links. Every save is a commit with
their name on it, so any change can be traced and undone.

### What's in the sidebar

| Section | Contains |
|---|---|
| ⚙️ **Site settings, prices & payment** | Brand, **prices and Razorpay links**, form receiver URL, newsletter, contact and social links, top menu and phone tab bar, footer, SEO defaults, dates, 404 page |
| 🏠 **Home page** | Hero, streak tracker, audience strip, how it works, stats, program, community, founder teaser, stories, FAQ, final call to action |
| 👤 **Founder (Mani)** | Name, role, photo text, quote, bio, credentials, education, story, journey, coaching areas |
| 📖 **Founder page** | Headings and labels for `/about` |
| 🧭 **Services page** | Services and the interest form, including its chat preview |
| 💳 **Pricing & Register page** | The ticket, form steps, plan cards, live ticket stub and every form label and message |
| 📚 **Rise & Read page** | Everything on `/rise-and-read`: hero and reading card, problem, steps, what you get, who it's for, plans and prices, coach, FAQ, sign-up form |

### Editing from the website

Add **`#admin`** to the end of any page's address, for example `https://habitrise.in/services#admin`. A small menu appears:
the pencil (**Edit this page**) opens that page's section in the CMS. It stays on every page until you hide it with ×.

It's the menu from Pages CMS, and the site only loads it for someone who used `#admin`. Visitors never load it, so it can't
slow down or break the forms. Anyone can make it appear, but editing needs access to the CMS. The script's key is in
*Site settings → Edit button on the website*; which section belongs to which page is set with `site` in `.pages.yml`. In the
CMS, **Open page** does the opposite: it opens the page of the section you're editing.

The paid **live preview** of Pages CMS wouldn't help here. It skips groups and lists, and that's where nearly all texts of this
site are. It would also need permission to show the site inside another page, which the security headers forbid.

### Placeholders

Text can include placeholders that fill in automatically, so a price only ever changes in one place:

| Placeholder | Becomes |
|---|---|
| `{studentPrice}` `{othersPrice}` `{originalPrice}` | Prices from Site settings, e.g. ₹399 |
| `{currency}` | ₹ |
| `{nextMonday}` | The next cohort date (the coming Monday), e.g. "Monday, 23 Nov" |
| `{year}` | The current year |

### Publishing: press "Redeploy site"

**Saving does not publish.** Edits pile up safely until someone presses **Redeploy site** (in the
side menu of Pages CMS), then everything saved so far is tested and goes live in a few minutes. **If a test fails, nothing is
published**: the site that is live stays as it is, and the run on GitHub says in plain words what to fix and where in the
CMS. Things that are only worth improving are listed there too, but don't stop a deploy.

Every deploy is a **release**:

1. The site is built and [every test](#tests) runs.
2. Exactly the files that were tested go to **habitrise.in** on Cloudflare, and to the preview at
   <https://abxengg.github.io/habitrise/>, which is hidden from Google. Until the `CLOUDFLARE_API_TOKEN` secret is set,
   only the preview is updated.
3. `package.json` moves to the next patch version (1.0.5 → 1.0.6 …), committed as **"Release vX.Y.Z"**.
4. That commit is tagged `vX.Y.Z`. The tag message says who deployed and lists every change it published.

A Redeploy with nothing new publishes again without creating a version. Developers can also run the
**Deploy the website** workflow from the repo's **Actions** tab. Pushing code or saving in the CMS runs the tests, but does
**not** deploy. For a
bigger version jump (`v1.1.0`, `v2.0.0`), push that tag by hand; the count continues from there.

Workflow: [`.github/workflows/pages.yml`](.github/workflows/pages.yml).

---

## Forms → Google Sheet + email

The **Register**, **Interest** (services), **Rise & Read** sign-up and **Newsletter** forms post to a Google Apps Script web app,
[`scripts/google-apps-script/Code.gs`](scripts/google-apps-script/Code.gs). For every submission it:

1. **saves a row first**, in the **Registrations**, **Interest**, **Rise & Read** or **Newsletter** tab, so nothing is ever lost;
2. **emails** `NOTIFY_EMAIL`. Reply-to is the visitor's email, and the sender name is "HabitRise Website";
3. writes **`sent`** or **`failed: <reason>`** in the row's **Email status** column.

Tabs and bold headers are created automatically on the first submission. The script also blocks spam bots with a
hidden field and stops spreadsheet-formula injection.

If the row can't be written, the details are emailed with **NOT SAVED** in the subject, and the visitor is asked to try
again. Every request that didn't become a row is noted in the **Not saved** tab with the reason, without personal details.

**Status:** connected. The receiver URL is set in *Site settings → Forms → Form receiver URL*.

> **Rise & Read sign-ups:** to give them their own **Rise & Read** tab, paste the latest `Code.gs` into the Apps
> Script editor and deploy a **New version** (see "Good to know" below). Until then, sign-ups are still saved, in
> the **Interest** tab with the service "Rise & Read 2027" and "I am a: …" in the message column, so none are lost.

### Setting it up again, or for a new Sheet

Full steps are in [`scripts/google-apps-script/SETUP.md`](scripts/google-apps-script/SETUP.md). In short:

1. In the Google Sheet: **Extensions → Apps Script**, paste `Code.gs`, set `NOTIFY_EMAIL`, then **Save**. The script
   must be created from inside the Sheet, because it writes to the Sheet it's attached to.
2. **Deploy → New deployment → Web app**, with **Execute as: Me** and **Who has access: Anyone**. Copy the `/exec` URL.
3. Paste the URL into the CMS (*Site settings → Forms*), Save, and press **Redeploy site**.

### Automatic deploys of the form receiver

The **Deploy form receiver** workflow ([`.github/workflows/apps-script.yml`](.github/workflows/apps-script.yml)) uses
Google's `clasp` to upload `Code.gs` + `appsscript.json` and update the existing web-app deployment, so the `/exec`
URL never changes. It runs when anything in `scripts/google-apps-script/` changes on `main`, when Site settings are
saved in the CMS (so a new notification email goes live), or by hand from the Actions tab. It tests the code first and
ends by checking that the web app still answers.

- **Notification email:** *Site settings → Forms → Email that receives every form submission* in the CMS. (A
  `NOTIFY_EMAIL` script property in Apps Script, if you set one, overrides it.)
- **Secrets** (repo Settings → Secrets and variables → Actions): `CLASPRC_JSON` (the Sheet owner's
  `~/.clasprc.json` after `npx @google/clasp login`), `APPS_SCRIPT_ID`, `APPS_SCRIPT_DEPLOYMENT_ID`.
- The repo is now the source of truth: edits made directly in the Apps Script editor are replaced on the next deploy.
- To revoke access: Google Account → Security → Third-party access → clasp, then delete the `CLASPRC_JSON` secret.

### Good to know

- **Deploying by hand** (only if the automation is off): **Deploy → Manage deployments → ✏️ → Version: New version →
  Deploy**. Saving in the editor alone doesn't change the live script. The URL stays the same.
- **Emails are sent from the Google account that deployed the script.** To send from a domain address, deploy from
  that Google Workspace account, or add the address as a Gmail "Send mail as" alias and switch to `GmailApp` with `from:`.
- **Daily limit:** about 100 emails a day on free Gmail, or 1,500 on Google Workspace. Past that, rows still save and the
  status column shows the reason.
- **Health check:** opening the `/exec` URL in a browser should return `{"ok":true,"service":"HabitRise form receiver"}`.
- **No email?** Check Spam first, then whether the latest version was deployed, then the row's Email status column.

---

## Security

The site is static (no server or database to break into), and the parts that take input are hardened:

- **Content Security Policy** on every page, written at build time by
  [`integrations/csp.mjs`](integrations/csp.mjs). Only the site's own scripts can run (each inline script is
  fingerprinted), so injected `<script>` tags, `onerror=` style handlers and scripts from other sites are blocked.
  The two exceptions are single files that are only there when switched on in the CMS: Cloudflare's visitor statistics and
  the team's [edit menu](#editing-from-the-website), which visitors never load.
  Forms can only send data to the Google Apps Script receiver, and plugins, `<base>` tricks and plain-http loads are
  blocked too. The policy is a `<meta>` tag so it works on any host. On Cloudflare, real headers add anti-framing, HTTPS-only
  and `nosniff` ([`integrations/hosting.mjs`](integrations/hosting.mjs)).
- **No raw HTML from content:** all CMS text is escaped when rendered; live previews use `textContent`.
- **Safe links:** any CMS link that isn't a site path, `#anchor`, `http(s)`, `mailto:` or `tel:` becomes `#`
  (`href()` in `src/lib/content.ts`), and the payment redirect only follows `https://` links.
- **Forms (browser):** control characters stripped, lengths capped, strict email and Indian-mobile formats, a
  hidden spam-trap field.
- **Form receiver (Google Apps Script):** rejects oversized or malformed requests and unknown forms; keeps only
  the fields each form expects; validates email and phone; strips control characters and caps lengths; stores
  anything starting with `= + - @` as text (no spreadsheet formula injection); escapes everything in the email;
  keeps the subject on one line (no header injection); ignores double-clicks; limits floods to 100 a minute; drops
  spam-trap submissions silently; and never returns internal error details.

Tested against script injection, outside scripts, inline handlers, data exfiltration, harmful CMS links, HTML in
names, formula injection, header injection, prototype tricks, oversized and malformed requests, floods and duplicates.

---

## Prices & payment (Razorpay)

Set in *Site settings → Prices & payment links*:

| Plan | Price | Who |
|---|---|---|
| Students | ₹399 | School and college students. They must enter their college or school, and only see student occupations |
| Professionals | ₹699 | Working professionals, entrepreneurs, career switchers and others |
| Regular (struck through) | ~~₹999~~ | Shown as the early-bird comparison |

Prices appear **only on `/register`** (and Rise & Read's own plans on `/rise-and-read`); the rest of the site and the share image have none. After the form is saved,
the visitor gets a "Seat reserved" stamp and is sent to the **Razorpay payment link for their plan**.

**A plan without a link can't be booked yet.** Its button is off and says "Stay tuned!", with a line that leads to WhatsApp.
Paste the link, Save and Redeploy, and the button works; empty it again to close a plan. The texts are in *Pricing & Register
page → Registration form*. Rise & Read has no payment step, so its seats can always be reserved.

Use a Razorpay **Payment Page** for each plan. A Payment *Link* is made for one customer and can be paid only once.

---

## Ads & share images

| File | Size | Use it for |
|---|---|---|
| [`public/ads/habitrise-thumb.png`](public/ads/habitrise-thumb.png) | 1200×630 | **The whole website**: link previews, YouTube-style thumbnails. Also copied to `public/og-image.png`, the share image for every page |
| [`public/ads/habitrise-square.png`](public/ads/habitrise-square.png) | 1080×1080 | **The whole website**: Instagram and LinkedIn posts |
| [`public/ads/rise-and-read-thumb.png`](public/ads/rise-and-read-thumb.png) | 1200×630 | Rise & Read 2027 only; also the share image for `/rise-and-read` |
| [`public/ads/rise-and-read-square.png`](public/ads/rise-and-read-square.png) | 1080×1080 | Rise & Read 2027 posts |

![HabitRise thumbnail](public/ads/habitrise-thumb.png)

They're HTML designs in [`scripts/ads/`](scripts/ads/) rendered with headless Chrome, so text changes are quick: edit
`habitrise.html` or `rise-and-read.html` and run `node scripts/ads/render.mjs` (it renders all four and refreshes
`public/og-image.png`). No prices appear on them.

---

## Admin dashboard

A private dashboard lives in its own private repo, **[abxengg/habitrise-admin](https://github.com/abxengg/habitrise-admin)**:
submissions per form with trends, the latest entries, email delivery, payment links (and payments once a Razorpay
key is added), site and form receiver deploys, changes waiting for Redeploy, CMS edits and the changelog.
Only Google accounts the submissions Sheet is shared with can see it. Open it:
<https://script.google.com/macros/s/AKfycbxMVTJOWO9pwxHwOcv0asTsdgdckaf4lwBFH7pA9jWgcJtDrbsaXV3chDmhyqXMfFXd/exec>

---

## SEO

- **One address per page**, without a slash at the end (`/register`). Links, canonical tags, the sitemap and the previous
  site all agree, so Google never has to follow a redirect inside the site.
- **Old pages carry over.** `/join`, `/program` and `/testimonials` from the previous site send visitors and Google to
  their new places with a permanent redirect (`moved` in [`astro.config.mjs`](astro.config.mjs)). Keep them for at least a
  year. `/legal/community-link-expired` still works too, because the old sign-up emails link to it.
- **Titles and descriptions** come from each page's **SEO** block in the CMS. Titles fit in about 60 characters and
  descriptions in about 155, which is what Google shows.
- **Only habitrise.in is in Google.** Any other copy, such as the GitHub Pages preview, tells search engines to stay away.
- **Sitemap** (`/sitemap.xml`) with the date each page's content last changed, taken from git.
- Structured data (JSON-LD): Organization, WebSite, Course with both offers, founder ProfilePage, Services, Breadcrumbs and
  FAQPage. Google stopped showing FAQ and course boxes in results; other search engines and assistants still read them.
- `en-IN`, Open Graph and Twitter cards, a price-free 1200×630 share image (`public/og-image.png`; re-render it with
  `node scripts/ads/render.mjs`), `/robots.txt`, `/.well-known/security.txt`, web manifest, icons and a custom 404.
- No star-rating markup: the 4.9/5 figure has no verifiable review data behind it.

Lighthouse (phone), 1 January 2027: performance 99, accessibility 100, best practices 100, SEO 100 on `/`, `/register`,
`/rise-and-read` and `/about`.

---

## Going live on habitrise.in

The previous site is on **Vercel** and its sign-up server is on Render, so moving the domain doesn't stop that server.

**Before**

1. Export the member list and finish pending payments in the old system.
2. Cloudflare: create a token with the account permissions *Workers Scripts: Edit* and *Account Settings: Read*. Save it in
   this repo as the secret `CLOUDFLARE_API_TOKEN` (Settings → Secrets and variables → Actions).
3. Press **Redeploy site** and check the `workers.dev` address in the run's summary.

**Switch**

4. Cloudflare → **Add a domain** → `habitrise.in`. Compare the DNS records it finds with the ones at the current provider,
   above all **MX** and **TXT** if anyone uses an `@habitrise.in` email. Turn off DNSSEC at the registrar if it's on.
5. At the registrar, replace the nameservers with the two Cloudflare gives you. Usually minutes, sometimes a day.
6. When the domain is active: delete the old A/CNAME records for `habitrise.in` and `www`. Then open Workers → `habitrise` →
   Settings → Domains & Routes → Add → Custom domain → `habitrise.in`.
7. `www`: Cloudflare → Rules → Redirect Rules → template **Redirect from WWW to root** (301), with a proxied `www` record.

**After**

8. Check `/`, `/join` (goes to `/register`), a test registration and the phone layout. In `.pages.yml`, change
   `settings` → `site` → `url` to `https://habitrise.in`, so **Open page** and **Edit this page** work there, and in the
   admin dashboard `siteUrl` at the top of `src/Code.gs`. Also the **Live site** link at the top of this README.
9. Visitor statistics: Cloudflare → **Web Analytics** → Add a site → `habitrise.in`. Under **Manage site** choose *Enable with
   JS Snippet installation* and copy the snippet. Paste it in the CMS (*Site settings → Visitor statistics*), Save, Redeploy.
10. Google Search Console: add `habitrise.in` as a **Domain** property (one TXT record), submit
   `https://habitrise.in/sitemap.xml`, and ask for indexing of the home page, `/register` and `/rise-and-read`.
11. Leave the Vercel project in place for a few weeks. To undo the switch, put the old nameservers back.

**If Cloudflare has to wait:** set the repo variables `SITE_URL=https://habitrise.in` and `BASE_PATH=/`, add the custom
domain in Settings → Pages, point the domain's A records at GitHub Pages and Redeploy. This works for a short while, but
GitHub doesn't allow business sites on Pages long term, and old links use redirect pages instead of real 301s.

---

## Telemetry and audit

| Question | Where to look |
|---|---|
| How many people visit, from where, and how fast is it? | Cloudflare → **Web Analytics**. Free, no cookies. Off until the snippet is in *Site settings → Visitor statistics*; the Privacy page then says so by itself |
| Who signed up, and where did they come from? | The Google Sheet. The **Page** column keeps the full address, so a link like `habitrise.in/register?utm_source=instagram` shows which post worked |
| Whose sign-up didn't go through? | The **Not saved** tab: when, which form, why. Plus an email with the details when the Sheet couldn't be written |
| Is the site up, and can it take sign-ups? | The **Health check** looks every 3 hours. If something is wrong it opens an issue in this repo, GitHub emails the person in the repo variable `ALERT_TO`, and it closes the issue once all is well |
| Who changed which text, and when? | The commits: "Mani changed src/content/home.json (via Pages CMS)". Names only, because this repository is public |
| Who published what, and when? | The [release tags](https://github.com/abxengg/habitrise/tags), and repo page → **Deployments** |
| Which release is live? | The bottom of any page's source: `data-version` on the `<footer>` |
| Who has access? | GitHub (Settings → Collaborators), Pages CMS (Collaborators), the Google Sheet (Share), Cloudflare (Manage account → Members). Worth a look every few months |

---

## Tests

`npm test` builds habitrise.in and the preview and runs every test. GitHub runs the same on every save and before every
deploy ([`test.yml`](.github/workflows/test.yml)). One file at a time: `node --test tests/forms.test.mjs` (after
`npm run build && npm run build:preview`).

| File in `tests/` | What it makes sure of |
|---|---|
| `content` | Everything in the content files can be edited in the CMS, and no setting would break something (prices, links, phone number, form address …) |
| `site` | Every page, as Google receives it: titles, addresses, headings, links, pictures, prices for search engines, sitemap, old addresses, security policy |
| `hosting` | Redirects, security headers and the 404 page, on Cloudflare's own server |
| `pages` | Every page in a real Chrome, on a laptop and a small phone: nothing broken, cut off or hard to read; menus, tabs and dates work |
| `forms` | Every form from the keyboard to the row in the Sheet and the email: mistakes, double clicks, and what happens when Google or the internet fails |
| `receiver` | The form receiver: no sign-up is lost, bots and tricks are turned away |
| `golive` | A copy of the site with Razorpay links and statistics filled in: save first, then the right payment page |
| `cms` | Every word on the site can be changed in the CMS, and emptying a text never breaks the site |
| `health` | The health check notices outages and raises no false alarms |

The tests read the texts from the content files, so editing a text in the CMS never breaks a test. When you add a page,
add it to the lists at the top of `tests/site.test.mjs` and `tests/pages.test.mjs`.

---

## Design

- **Brand:** the stair "H" mark (`public/img/brand/`: `mark-black.png` on light, `mark-white.png` on dark), amber
  `#f8af3c`, ink `#121212`, the HABITRISE wordmark in **Anton**, body text in **Manrope**, tagline "Build the system".
- **Motion:** one smooth easing curve throughout. Sections fade up as you scroll, numbers count up, an amber progress
  bar runs along the top, the hero streak tracker fills day by day, and buttons, cards and fields ease on hover and
  focus. All of it is switched off for visitors who ask their device for reduced motion, and pages are fully readable
  without JavaScript.
- **Responsive:** checked at every width from 320 px to 1440 px. Phones get the bottom tab bar; tablets get centred,
  stacked sections; laptops keep two columns.
- Other design directions shown to the client are kept on the branches `design-b-sunrise`, `design-c-midnight`,
  `redesign-dawn`, `redesign-founder`, `redesign-minimal` and `redesign-streak`.

---

## For developers

**Stack:** [Astro](https://astro.build) (static output), plain CSS, a little TypeScript; Node 22 (see `.nvmrc`).

```bash
npm install
npm run dev        # http://localhost:4321
npm run build      # static site in dist/ (targets https://habitrise.in)
npm run preview    # serve dist/
npm test           # build everything and run every test (about a minute, needs Google Chrome)
```

| What | Where |
|---|---|
| All text | `src/content/*.json`. When you add a key, add the field to `.pages.yml` too |
| Loading content, placeholders | `src/lib/content.ts`: `t()` plain text, `rich()` HTML with the live date, `href()` links, `money()` |
| Pages | `src/pages/*.astro` |
| Header, footer, tab bar, logo | `src/components/streak/` |
| Styles | `src/styles/streak.css` |
| Scroll motion | `src/scripts/motion.ts` |
| Form handling (browser) | `src/scripts/forms.ts` |
| Form receiver (Google) | `scripts/google-apps-script/Code.gs`, with [`SETUP.md`](scripts/google-apps-script/SETUP.md) |
| `<head>`, SEO, JSON-LD | `src/layouts/Shell.astro` |
| Sitemap, robots | `src/pages/sitemap.xml.ts`, `src/pages/robots.txt.ts` |
| Ads + share image | `scripts/ads/*.html`, rendered by `scripts/ads/render.mjs` |
| Tests | `tests/` |
| Tests, deploy and release, health check | `.github/workflows/` `test.yml`, `pages.yml`, `health.yml` |

**Base path:** the preview on GitHub Pages lives under `/habitrise/`, so internal links and images go through `u()`
(`src/lib/url.ts`) or `href()`. The workflow builds it with `SITE_URL=https://abxengg.github.io` and
`BASE_PATH=/habitrise`; a plain build targets `https://habitrise.in` at the root.

---

## Launch checklist

- [x] Every word editable in Pages CMS; publishing via **Redeploy site** with automatic releases
- [x] Forms connected to the Google Sheet with email notifications
- [x] Form receiver deploys automatically from the repo (adds the Rise & Read tab and the security checks on first run)
- [ ] Rise & Read: confirm prices (Free / ₹199 / ₹499), the first book, the vision-board session date and the weekly live-session time
- [ ] Paste both **Razorpay payment links** (Site settings → Prices & payment links), then Redeploy. Until then the button says "Stay tuned!" and nobody can register
- [ ] Give the client access to Pages CMS
- [ ] Mani to review the Privacy Policy and Terms (especially cancellations and refunds) in ⚖️ Privacy & Terms
- [ ] Confirm the member stories are from real members (copied from the old site)
- [ ] Replace the placeholder Services copy and the illustrative Skool card and leaderboard with real details
- [ ] Founder to review the story text (👤 Founder in the CMS)
- [ ] Rise & Read: after 1 January 2027, update the start date and the "before 1 January" and "January cohort" texts, or close sign-ups
- [ ] Newsletter: it says "coming soon" and collects addresses. Before the first letter, choose who sends it and how people unsubscribe
- [ ] Visitor statistics: paste the Cloudflare snippet (Site settings → Visitor statistics), then Redeploy
- [ ] Follow **Going live on habitrise.in** above

---

## Credits

Designed and built by **[ABX](https://theabx.in)**. The maker's mark lives in the footer ("</> Crafted by ABX"), in
[`/humans.txt`](public/humans.txt), in each page's `<meta name="designer">` and source comment, and in the browser console.

---

## Licence

**© 2026 HabitRise. All rights reserved.** This repository is public so the site can be hosted and reviewed. It is
**not** open source: the code, design, text, photos, logo and brand may not be copied, reused or redistributed
without written permission. See [`LICENSE`](LICENSE).

Third-party software keeps its own licence: [Astro](https://github.com/withastro/astro) (MIT) and the fonts
[Manrope](https://fonts.google.com/specimen/Manrope) and [Anton](https://fonts.google.com/specimen/Anton)
(SIL Open Font License), loaded from Google Fonts.
