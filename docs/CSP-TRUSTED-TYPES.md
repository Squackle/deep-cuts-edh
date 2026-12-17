# CSP and Trusted Types: staged plan (issue #87)

Status, Dec 17 2026: **inventory done, nothing enforced or deployed.** The live
site still sends only the conservative baseline CSP in `_headers`
(`frame-ancestors`, `base-uri`, `object-src`). Every later stage needs its own
owner-approved PR, as `AGENTS.md` and issue #87 require.

Regenerate the inventory any time with `node scripts/csp-inventory.mjs`
(or `--json`). `tests/csp-inventory.test.mjs` fails if page code starts
loading scripts from a third-party origin that is not on its reviewed list, so
the future allowlist cannot drift silently.

## What the inventory found (Dec 17 2026, main f086f48)

- **Third-party script origins (3):** Google AdSense
  (`pagead2.googlesyndication.com`, in static HTML on ad pages and re-added by
  `functions/_middleware.js`), GA4 loader (`www.googletagmanager.com`, created
  at runtime by `site-analytics.js`) and Cloudflare Turnstile
  (`challenges.cloudflare.com`, static on nominations/profile and created by
  `feedback.js`). AdSense and GA4 then load further Google scripts and frames
  that cannot be listed in advance.
- **Executable inline scripts (3 files):** the homepage `dc-js` class bootstrap
  in `index.html`, and the `dailyManifest` block in the two Stackbreaker play
  documents. JSON-LD and `application/json` data blocks are not executed and
  are unaffected by `script-src`.
- **Inline event handlers (5 files):** `onerror` image fallbacks on the four ad
  report pages and in GRAFTBOUND's card markup.
- **Inline styles:** style blocks in 4 pages, style attributes in 13. A strict
  `style-src` is not proposed; style injection is low risk next to script.
- **Trusted Types sinks:** about 119 `innerHTML`-style writes in 18 files,
  almost all inside the games (GRAFTBOUND, Stackbreaker, Mana Heist,
  ARCHEMANCY). The main site's own pages use DOM APIs; only
  `rescue-subscribe.js` writes HTML.

## Recommended shape

A host allowlist cannot cover AdSense and GA4, which load from many rotating
Google origins. Google's recommended pattern is a **nonce-based strict CSP**:

```
script-src 'nonce-{random}' 'strict-dynamic' https: 'unsafe-inline';
object-src 'none'; base-uri 'self'
```

`'strict-dynamic'` lets a trusted (nonced) script load the scripts it needs, so
AdSense, GA4 and Turnstile keep working without listing their origins. The
`https:` and `'unsafe-inline'` parts are only fallbacks for old browsers and are
ignored by current ones. The existing middleware already rewrites every
`<script>` tag with `HTMLRewriter` for asset versioning, so it can add a fresh
nonce per response in the same pass.

## Stages (each a separate owner-approved PR)

1. **Done:** inventory, guard test, this plan.
2. **Report-only, sampled.** Middleware adds nonces and sends
   `Content-Security-Policy-Report-Only` with the policy above plus
   `require-trusted-types-for 'script'`, on a small sample of HTML responses
   (for example 5%), so reporting stays well inside Pages Functions limits.
   Needs an owner decision on where reports go (see below).
3. **Migrate what reports flag:** move the three inline scripts to files or
   nonce them, replace the `onerror` attributes with listeners, and convert the
   game HTML sinks to `textContent`/DOM building or a named Trusted Types
   policy, game by game, with each game's own tests.
4. **Enforce page by page,** starting with pages that have no ads or payments,
   after a full browser pass (Chrome, Safari, Firefox, mobile) including ad
   clicks, sign-in, follow.it, Ko-fi and Cloudflare Access. No blanket global
   strict CSP.

HSTS stays at `max-age=31536000` with no `includeSubDomains`/`preload` on the
Cloudflare-owned `pages.dev` hostname. COOP stays `same-origin-allow-popups` on
the homepage only until popup flows are tested.

## Decision needed before stage 2: where reports go

- **Cloudflare logs only (recommended to start):** a small
  `/api/csp-report` Function that logs a trimmed summary (directive, blocked
  origin, page path; no IP, cookies or full URLs) to Cloudflare's real-time
  logs. Nothing is stored; someone has to watch the log during a review window.
- **Counts in D1:** keeps a daily tally per directive/origin, but needs a new
  table, which means a D1 migration that the owner must approve.
- A third-party reporting service is not recommended, since it would send
  visitor data off the site.
