# Deep Cuts EDH — Underplayed Commander Ideas & Rescue Reports

**[Visit the official Deep Cuts EDH website](https://deep-cuts-edh.pages.dev/)**

Deep Cuts EDH is an independent Magic: The Gathering Commander fan project for unusual commander strategies, budget-friendly brewing ideas, community research and free browser games. It is not affiliated with Wizards of the Coast.

- [Weekly Rescue Reports and budget starter cores](https://deep-cuts-edh.pages.dev/rescues) — published investigations and practical strategy guidance; starter cores are not complete price-verified decklists.
- [Commander Matchmaker](https://deep-cuts-edh.pages.dev/matchmaker) and [Deep Cut Finder](https://deep-cuts-edh.pages.dev/deep-cut-finder) — discover commander ideas and potential card synergies.
- [Card Library](https://deep-cuts-edh.pages.dev/library) and [Tools & Resources](https://deep-cuts-edh.pages.dev/deck) — card research and deckbuilding resources.
- [Arcade](https://deep-cuts-edh.pages.dev/games) — daily puzzles, Mana Heist, Hive Run and Stackbreaker.
- [Community](https://deep-cuts-edh.pages.dev/community) and [Nominations](https://deep-cuts-edh.pages.dev/nominations) — community discussion and commander suggestions.

## Current engineering entrypoints

The site uses buildless browser HTML/CSS/JavaScript with Cloudflare Pages Functions and D1 where needed. Start with [local testing](docs/TESTING.md), [developer instructions](AGENTS.md), [development lanes](docs/DEVELOPMENT-LANES.md), and the [Development Control Room](https://github.com/Squackle/deep-cuts-edh/issues/14). The standalone Game Lab has its own repository and release process. Production deployment requires explicit owner approval.

## Historical development archive

The sections below preserve earlier prototype features and release history. They are not a current feature inventory; for example, `/deck` now serves Tools & Resources instead of the original Workshop editor. Consult current code, linked documentation, and the live website before relying on old feature descriptions.

### First deployable website prototype

An **independent, no-framework, static** prototype for an obscure Commander discovery website and a weekly editorial series called **The Rescue Report**.

## Retro styling and Deck Workshop

- `retro.css`: original tabletop-fantasy visual theme, inspired by old-era card aesthetics; not copied Wizards frame artwork.
- `library.html`, `library.js`: paginated, user-triggered Scryfall card search for the complete online catalog, including format legality, card type, color identity, rarity, mana value, price, and sorting.
- `shared.js`: library-to-deck storage in the browser (`localStorage`), not cloud accounts.
- `deck.html`, `deck.js`: import/export text lists, batch-lookup cards from Scryfall, legality and singleton checks, mana source diagnostics, bracket Game Changer checks, reviewable swaps, and Cut to 100 suggestions.
- Bracket results are advisory and cannot automatically validate combos, intent, game speed, mass land denial or every exception. See current https://magic.wizards.com/en/formats/commander .
- The deck assistant never automatically commits cuts to your deck without user confirmation. This is a functional rules-of-thumb prototype, not yet a semantic or AI-powered optimizer.

## Studio 3.0

The new deck generator, Spellbook API bridge, rules lookup, and cloud deck tools are documented in [`docs/STUDIO-3.md`](docs/STUDIO-3.md).

## What's working

- Responsive dark-fantasy editorial homepage.
- 16 editorial commander case files, sourced from the planning list.
- Live search across card names, concepts, mechanics and notes.
- Filter by color identity and article/release status.
- "Surprise me" randomized commander discovery (excludes upcoming cards).
- Clickable case-file detail dialogs with sample tech recommendations.
- Real Rescue Report #001 page for Chainer, Dementia Master, including a curated starter core.
- A "copy starter core" button that exports an intentionally **incomplete** plain-text list.
- Direct Scryfall card/search links, full-card imagery on the two Chainer hero displays.
- No hosting dependencies, no server, no database. Nominations require GitHub sign-in to publish.

## Community nominations — LIVE BACKEND

Cloudflare Pages Functions (`functions/api/nominations.js`) and D1 store community nominations and counts. Visitors nominate through a form directly on the site, with server-side Turnstile verification and anonymous rate-limiting. The public leaderboard displays approved candidates and the live frontrunner. New commander names enter a moderation queue; see `db/OPERATIONS.md` for how to approve nominations or close a voting round. This feature does not auto-write or auto-publish an article.

## Important limitations

- This is a functioning **front-end prototype**, not a complete 100-card deckbuilding application.
- No 100-card validated decklists, live pricing, playtesting results, or real EDHREC deck counts have been produced yet.
- Report #001 is a researched starter case file, but it requires final rules/budget verification and playtesting before representing it as a tested build.
- The $100 figure is a target, not a verified decklist cost.
- Nephilim Epochal and Ekthi, Contaminator Priest are preview cards from Mystery Booster Commander Edition, with official new-to-Magic Commander legality starting **2026-11-13**; do not mark them as currently legal before that date.
- The full Chainer card art is loaded from Scryfall's `cards/named` image endpoint and requires internet access. If blocked/offline, the site shows a fallback text display.

## Free hosting option 1 — Cloudflare Pages Direct Upload (fastest)

1. Open https://dash.cloudflare.com/ and create a free Cloudflare account.
2. Go to **Workers & Pages** → **Create application** → **Pages** → **Drag and drop your files** (wording varies by dashboard version).
3. Upload `deep-cuts-edh.zip`, or a folder containing `index.html` at its root.
4. Choose a project name such as `deep-cuts-edh`, then deploy.
5. You receive a `*.pages.dev` address. No custom domain required.

**Note:** A Pages project created via **Direct Upload** cannot subsequently be converted to Git integration. To enable auto-deploy from GitHub later, create a *new* Pages project with Git integration and connect the repo.

## Free hosting option 2 — GitHub + Cloudflare Pages (recommended long-term)

1. Create an empty GitHub repository, e.g. `deep-cuts-edh`. It may be private.
2. Unzip `deep-cuts-edh.zip`, then upload the **contents** to the repository root. `index.html` must be at root, not within another folder.
3. In Cloudflare dashboard go to **Workers & Pages** → **Create application** → **Pages** → **Connect to Git** (labels vary).
4. Link your GitHub account and select the repository.
5. Framework preset: **None**; build command: `node scripts/pages-output.mjs`; output directory: `dist`.
   The build copies the public site and leaves `src/`, markdown, lockfiles, and tests out of the upload. Pages Functions stay in the repository-root `functions/` directory. Set secret `ARCANE_DAILY_SECRET` before 2026-12-01 00:00 America/Chicago (`wrangler pages secret put ARCANE_DAILY_SECRET`, or Pages → Settings → Variables and Secrets). If it is unset, daily puzzles still generate from a public fallback and the rest of the site keeps working.
6. Deploy. Each later push to the production branch causes Cloudflare Pages to publish a new version.

This is 100% static. There are no environment variables, API keys, or install commands.

## Editing the site

- `index.html` — homepage markup and text.
- `styles.css` — layout/colors/responsive design for both pages.
- `data.js` — the full editorial case-list and Chainer sample cards.
- `app.js` — filtering, search, randomizer, case dialogs.
- `reports/chainer-dementia-master.html` — first full editorial report.
- `reports/report.js` — sample card table and copy function.
- `assets/favicon.svg` — original site icon (not a Wizards logo).

To add a new commander case, insert an object into the `window.DEEP_CUTS` array in `data.js`. Match its fields with neighboring entries.

To add future reports, create a new standalone file under `reports/`, link it from the corresponding case in `app.js`, then update homepage lead content in `index.html`. For production growth we should refactor to a templating system (Astro/Eleventy) so articles do not require manual HTML duplication.

## Card imagery and legal

This is an unofficial Magic fan site intended to be free for all visitors. It follows the Wizards Fan Content Policy disclaimer required by Wizards. Full card imagery is sourced from Scryfall, with the entire card visible and uncropped to retain attribution and copyright statements. Other case files use original abstract CSS design, not third-party artwork.

No fan-content access paywalls or implied Wizards/EDHREC endorsement. Check the current Policies of Wizards and Scryfall before monetization, and check affiliate terms separately.

References:
- https://developers.cloudflare.com/pages/get-started/direct-upload/
- https://developers.cloudflare.com/pages/get-started/git-integration/
- https://company.wizards.com/en/legal/fancontentpolicy
- https://scryfall.com/docs/api
- https://magic.wizards.com/en/news/feature/whats-inside-mystery-booster-commander-edition
## October 2026 — Theme / expanded workshop

- A responsive original logo lives in `assets/deep-cuts-mark.svg` and never overflows its own frame.
- `theme-v2.css` overrides the previous muddy retro palette with deep pine, cream parchment and muted brass.
- `workshop-plus.js` adds probability and mana-curve charts, role classification, simple health estimates, collection/missing-card tools, and outbound research/shop links.
- The TCGplayer links are ordinary non-affiliate shopping links until a separate affiliate account is approved and connected; there are no tracking identifiers in the repository.
- Beyond current scope: full CommanderBracket feature parity (combos, server-side deck import from every provider, rules Judge, automatic validated 100-card construction, ML deck ratings, and cloud account sync).

## October 12 · Navigation simplification
- `nominations.html` is the dedicated public nomination board. The homepage links to it instead of burying the ballot beneath the archive.
- Editor moderation is through the private Cloudflare D1 console; the public board never exposes private nomination messages or approval controls.
- `workspace-ui.js` progressively organizes the existing Deck Workshop tools into accessible tab views without removing features. `workspace-ui.css` provides responsive, low-clutter styles.
- `library-ui.js` collapses advanced card search controls by default while preserving format legality and name search.
### Viewing nominations
- Public: [nominations.html](https://deep-cuts-edh.pages.dev/nominations.html) shows approved candidates and their vote totals, plus an anonymous submission form.
- Owner review: Cloudflare dashboard → D1 → `deep-cuts-nominations` → Console. Use the documented SQL in `db/OPERATIONS.md` to inspect the `pending` queue and approve/reject. The public site never grants anonymous users moderation controls.

## Article visibility and Fill to 100 (October 2026)
- The homepage archive shows **only** `window.DEEP_CUTS` entries with `status: "published"`. Unpublished/queued/upcoming commanders are available as selectable nomination suggestions on `nominations.html` but not as pretend completed articles.
- The nominations page displays the total number of nominations, number of approved candidates with votes, pending count, and large per-commander totals. Suggestions prefill the anonymous nomination form but do **not** submit automatically.
- `fill-deck.js` powers the optional **Fill to 100** button in the My Deck panel. It checks existing cards and commanders against Scryfall, uses mana curve/role heuristics, searches Commander-legal cards in the proper identity, proposes basic lands plus role-based spells, explains each suggestion, and preserves existing choices on confirmation. If it cannot find all missing cards within a budget, it doesn't apply a partial list. A complete Scryfall lookup and browser testing remain necessary for production confidence; estimates omit unavailable printings and shipping.

## Moxgate free-play buttons on every Rescue Report (October 13, 2026)

Every existing commander case file (Chainer; Alena and Gilanra; Commander Mustard; Ekthi preview) has a prominent gold Moxgate link below its hero/sidebar commander art. All four load the shared `reports/moxgate.css` styles. Standard new report pages that load `reports/guide.js` and use the report hero/media classes receive the button automatically if explicit markup is missing. For **every future** report, follow the required [report publishing checklist](docs/REPORT-PUBLISHING.md); pre-release reports must state their legality caveat. Links go to Moxgate, not an automatically imported/verified deck.

## Rescue Reports 002–004 (2026-10-12)

- `reports/alena-and-gilanra.html`: Gruul burst-mana partner guide.
- `reports/commander-mustard.html`: Boros Soldier tribal guide.
- `reports/ekthi-contaminator-priest.html`: PRE-RELEASE preview, mono-white; Ekthi is expected 2026-11-09 and not yet Commander-legal.
- `reports/guide.css` and `reports/guide.js`: shared issue layout and starter-core import/copy. Pre-release card cores are copy-only.
- Article publication is recorded in `data.js` and `app.js`; D1 `nominations.status` should be set to `featured` to hide the finished commander from nomination voting.
- All article cores are incomplete, unpriced, editorial ideas. Budget target is $100, not a verified deck total.

## Sitewide card links and MTG keyword definitions

`card-lexicon.js` lists card names from existing rescue articles and editorial records. `glossary-terms.js` provides concise, rules-grounded definitions of common Magic mechanics and deckbuilding vocabulary. `site-glossary.js` scans visible non-decklist text and adds Scryfall exact-card links and accessible hover/focus/tap explanations, with `site-glossary.css` styling. It watches dynamically rendered tool results and exposes `window.DeepCutsGuide.registerCardNames(names)` for new results.

For **all future published articles**, add their core card names to the lexicon or register them from the page's `#rescue-data` JSON (automatically read at runtime). A linked text match goes to an exact-name Scryfall search unless the underlying card already has `scryfall_uri` (such as Library results), in which case the actual card detail URL is used.

Do not link card names in decklist editors, deck rows or starter-core tables, which remain plain and easy to select. Keyword descriptions are brief learning aids; consult the official rules for unusual interactions. Reference: https://magic.wizards.com/en/keyword-glossary .

## Workshop and sitewide feedback update — 2026-10-12

- Shared art: the Alena & Gilanra Rescue Report now shows **both partner commander cards** side by side. All new-style commander report art uses an understated animated glow that respects `prefers-reduced-motion`; the legacy Chainer report also receives a subtle glow.
- A sitewide **Feedback** launcher opens a native modal for bug reports and feature requests, protected by Cloudflare Turnstile and rate limited to five submissions per IP per day. Feedback goes into the private `site_feedback` D1 table, not GitHub issues. See `docs/FEEDBACK.md`.
- **Historical feature (retired 2026-10-12)**: Optional username/password accounts were briefly prototyped, then disabled before any accounts or deck saves were created. `/api/account` now returns 410 Gone. Only recovery-key vaults are supported.
- Rules Q&A now supports a question and one or two card names. Returns card Oracle text and ranked Scryfall rulings. Optional `env.AI` integration can generate a sourced explanation when a Workers AI binding is independently configured; until then it is a source lookup, not a generative Magic Judge. The model is NOT configured via this repository.
- The Goldfish consistency simulator runs 1,000 approximate opening-hand scenarios to display by-turn mana threshold probabilities for commanders. It does not estimate wins, incorporate every card interaction, or claim to be trained on playtest data.
- The visible roadmap section has been removed. Honest capability limitations remain in documentation and in labels on the features themselves.

## Home dossier / key-only saves / support
- `dossier.css` makes the homepage featured case report resemble an aged, typewritten police investigation with clear commander-name contrast.
- Removed the username/password account panel and script; `/api/account` now responds with HTTP 410 Gone and cannot authenticate or accept registration. Use only the 256-bit recovery-key vault (`/api/vault`).
- The site has a Supporters page advertising a planned **$5/month** founding supporter tier. A genuine checkout URL must be configured in `support-config.js` before payments can begin; do not imply payments are active or invent a subscription link. See [`docs/SUPPORTERS.md`](docs/SUPPORTERS.md).

## Legacy direct-Stripe subscriptions (retired in favor of Ko-fi)
Historical Stripe planning only; public supporter links now go to **Ko-fi**. The unused Stripe test products were not deleted. See [`docs/KO-FI.md`](docs/KO-FI.md).

## Premium Field Office (single package, October 2026)
The key-only premium workspace is at [members.html](members.html); billing is deliberately **not active**. Backend routes: `/api/member`, `/api/member-data`, `/api/member-lab`, `/api/kofi-webhook`, and `/api/supporter-gallery`. All four phases have integration hooks, with full feature/launch limitations documented in [docs/MEMBERSHIPS.md](docs/MEMBERSHIPS.md). D1 migration applied from `db/premium.sql`. **Do not advertise incomplete features as delivered or enable Ko-fi premium keys until verified renewal, expiration and account-claim workflows are ready.**

## Ko-fi supporter page (October 2026)
Official public link: https://ko-fi.com/deepcutsedh . Public website links now point to Ko-fi rather than direct Stripe. The Ko-fi webhook can record validated subscription renewals (once creator secrets are configured), but **cannot detect cancellations** and does not yet issue membership keys. Premium access remains locked until a verified claim + expiration system is completed. See [docs/KO-FI.md](docs/KO-FI.md).

## Tomorrow's Ko-fi migration handoff
See [docs/TOMORROW.md](docs/TOMORROW.md) for verified status, live URLs, blockers and the next-session checklist. The Ko-fi account and Cloudflare private credentials must never be pasted into the repository.


## Field Network community beta (October 13, 2026)

The new [Field Network](community.html) provides free **recovery-key profiles** with Commander portraits and bios, case-file discussions and community moderation reports, profile/case following, public deck publishing and version history, Deck Doctor comments, an owner-operated weekly Rescue Challenge, community-submitted playtest and matchup logs, contribution badges, a followed-activity feed, and an experimental Scryfall Hidden Gem Scanner. The first challenge runs October 13–20, 2026 UTC. Existing key-only vaults and paid Ko-fi settings remain separate; no private decks are automatically published.

**Important:** No email/account recovery, private friend messages, real-time push alerts, automated challenge resets, authoritative win rates, real machine-learning rescue scores, or automatic moderation. This is a limited community beta requiring owner review and controlled testing. See [docs/COMMUNITY.md](docs/COMMUNITY.md) for the migration, privacy/security rules, D1 moderation queries, feature descriptions and launch limitations. Database migration: [db/community.sql](db/community.sql) (applied October 13, 2026).

### Field Network and membership follow-up (October 13)
- Profile portraits are art-cropped with user-adjustable focal points; discussion portraits also use this crop.
- Rescue Challenge supports the original Chainer event plus a separately labeled open-format showcase for experimental lists, including pre-release cards (not legal-game verification). Nonmatching decks are shown with reasons instead of silently hidden.
- The Field Network carries the full navigation menu. Informant / Detective / Chief tools have a public interactive preview at [members.html](members.html) and protected API functionality remains tier-gated.
- Owner-only Ko-fi key issuance is implemented for independently verified paid Ko-fi subscribers; **premium access remains disabled until the verified readiness switch and real payment tests are completed**. See [docs/MEMBER-OWNER-ISSUANCE.md](docs/MEMBER-OWNER-ISSUANCE.md) and the operator-only page, which is intentionally not linked from public navigation.


### Owner console, complimentary keys & email recovery (October 2026)

The existing private [owner operations page](member-operations.html) now includes a server-authenticated member directory (free Field Network profiles, paid/complimentary memberships, device activity, and audit trail). It can issue complimentary tier keys with expiration dates and revocation. These keys activate the existing two-device Field Office without requiring Ko-fi payment; paid Ko-fi membership activation remains gated off pending end-to-end payment testing.

Free profile owners can associate an email **after verification**, then recover access by receiving a short-lived one-time code and replacing their lost `dcprofile1_` key. Old keys are not recoverable from their hashes. **Email recovery is staged and unavailable until a verified sending domain plus server-only `RESEND_API_KEY` and `PROFILE_EMAIL_FROM` are configured**. Existing profiles must link an email while they can still sign in. See [docs/OWNER-COMPLIMENTARY-AND-RECOVERY.md](docs/OWNER-COMPLIMENTARY-AND-RECOVERY.md) and the D1 migration [db/member-and-email-recovery.sql](db/member-and-email-recovery.sql).

A separately encrypted **pending recovery-contact** status is available for existing profiles whose mailbox ownership has been independently confirmed but whose email has not been verified through the website; it is not accepted for key resets. The site requires configured transactional email plus an 8-digit verification challenge before the address becomes an active recovery email. See `db/community-email-pending.sql`.


### Free Gmail email sender (October 2026)

Profile verification and account recovery now support a dedicated **free Gmail + Google Apps Script Web App** sender in addition to the optional Resend provider. See [scripts/google-mailer/README.md](scripts/google-mailer/README.md) and its paste-ready [Code.gs](scripts/google-mailer/Code.gs). The site expects encrypted production `GOOGLE_MAILER_SECRET` and a `GOOGLE_MAILER_URL` pointing to the owner-deployed Apps Script `/exec` endpoint; activation requires the Google account owner to authorize and deploy the script. Sending remains fail-closed until then. The existing profile-key system and Ko-fi subscription flags are independent.

### Field Network portrait close-ups & remembered devices (October 13, 2026)

The previously ineffective vertical avatar slider has been replaced by an actual translated, clipped art crop. Profile registration and editing now offer horizontal position, **functional vertical position**, and **1.8×–4.2× magnification** (2.8× default) to frame the commander's face to fill roughly 70% of the avatar circle. Crops are saved in D1 and reused consistently in public profiles, comments and the editor preview.

Browsers can now remain signed in to their Field Network profile using **90-day, revocable, device-specific sessions**. A `__Host-dc_device` Secure/HttpOnly/SameSite=Strict cookie holds a random session token; only its SHA-256 hash is saved to D1. New logins default to remembered on personal devices, with an unchecked option for temporary sessions on shared computers. Registrations and verified email key recoveries also remember their browser. Signing out invalidates that browser, and resetting the recovery key invalidates all previously remembered browsers. Existing saved localStorage keys are migrated to cookies at the next successful visit. Premium Field Office member sessions are separate. Read [design, rollout and tests](docs/FIELD-NETWORK-PORTRAIT-AND-DEVICES.md) and [D1 migration](db/portrait-and-device-sessions.sql).

### Profile mentions, bio emoji, library search & branded page taglines

Field Network now links `@Username` references in Rescue Challenge entrants, deck authors, discussions and activity feeds to the corresponding public investigator profile. The identity sidebar stacks the avatar and full-width handle for a clearer fit. Registration and profile editing offer an optional single emoji before the bio, with a server-validated allowlist and a separate D1 field.

Card Library retains live Scryfall API browsing and "Add to Deck", with more sorting directions, a **typed maximum price in dollars and cents**, an optional minimum price, printings/unique-art modes, and links to Scryfall's full Advanced Search and Tagger (also linked from individual card details). Every main site destination and published Rescue Report has a unique logo tagline; home anchors and Field Network panels change their tagline dynamically. Details, migration, and verification steps: [October UX bundle](docs/UX-BUNDLE-2026-10-13.md).

## Field Network expansion — five connected community features (October 2026)

The Field Network now has [Community Commander Evidence Boards](community.html#evidence), [My Card Collection](community.html#collection), [Deck Comparison](community.html#compare), [Investigator Reputation](community.html#reputation), and [Field Dispatches](community.html#dispatches). Evidence Boards collect categorized user-submitted card discoveries, peer endorsements, and editor-featured findings approved with the existing private owner credential. Collection records are private to an authenticated profile and support CSV import, owned-card counts, and approximate missing-card completion cost using live Scryfall prices. Comparison works with local Workshop and public decks and highlights shared cards, unique slots, mana-value/price estimates and heuristic card roles. Ranks and achievement badges are calculated from visible contributions, while the private in-site inbox alerts players about mentions, replies, followers, evidence updates and Rescue Challenge votes.

The new features reuse the existing Field Network profile authentication and secure remembered-device cookies. **No accounts, subscription records, published decks, profile keys, or Ko-fi billing settings are migrated or modified by this release.** The D1 migration [db/field-expansion-2026-10.sql](db/field-expansion-2026-10.sql) was applied before the GitHub/Cloudflare rollout. See [complete implementation, quotas, privacy guarantees and verification checklist](docs/FIELD-NETWORK-EXPANSION.md). In-app notifications are enabled, but unsolicited email digests intentionally remain disabled; Scryfall price data is estimated and may be missing.

### Sitewide investigator profile shortcut

Every public site-header page now shows a circular profile button **at the far right of the top bar**. The button loads the signed-in Field Network profile through the existing HttpOnly remembered-device cookie (or existing temporary profile key), and uses the member's chosen Commander portrait, saved vertical/horizontal focus, and zoom. It opens [Your Investigator Dossier](community.html#account); logged-out visitors see a person-icon sign-in shortcut. The header immediately updates after login/logout or changing the portrait. Its layout is responsive and reserves room for the avatar instead of allowing the Field Office navigation link to wrap unnecessarily. See [implementation and verification notes](docs/GLOBAL-HEADER-PROFILE.md).

### Two original free daily MTG games

[Cold Case](games/cold-case.html) and [Obscurity Ladder](games/obscurity-ladder.html) are now linked from the top navigation and the [Games hub](games.html). Cold Case reveals five clues to identify one of twelve possible Commanders; Obscurity Ladder orders five legendary creatures from fewest to most EDHREC-listed Commander decks using a dated snapshot. Anyone may play daily or unlimited practice puzzles. Signed-in Field Network investigators receive server-verified completion scores and eight possible profile-trophy achievements, shown on public dossiers. Results are spoiler-free and shareable. [The complete rules, data sources, privacy details, SEO strategy, migration and verification checklist are documented here](docs/DAILY-MTG-GAMES.md). The game server stores no raw profile keys and never unlocks paid membership benefits. Google indexing is not guaranteed; operators should submit the new sitemap to Search Console.

### Fully autonomous daily puzzle rotation

As of the October 2026 automation upgrade, **Cold Case and Obscurity Ladder refresh automatically through Cloudflare and Scryfall**. Cloudflare creates and freezes each day's puzzles in D1; an independent scheduled Worker prewarms them around midnight Central with on-demand fallback; source Commander card metadata/EDHREC card-usage ranks refresh via a polite, cached weekly Scryfall API query. The first original daily puzzle and curated practice retain their original dated deck-count data. New Ladder puzzles compare **card-use ranks**, not counts of decks led by a commander. Signed-in scores and eight achievements are still awarded by the site's own server. See [full automation audit, source freshness/fallback, and deliberately manual editorial/premium tasks](docs/AUTONOMOUS-SITE-SYSTEMS.md).

### Card Library Research Desk facets (October 2026)

The Card Library now offers a dense, responsive set of clickable Commander color-identity, card type, gameplay role, mana value, rarity and special-trait filters. It retains live Scryfall searches, real USD price bounds and sorting, card details, Scryfall Tagger, pagination, and one-click Add to Deck. Quick sorting/presets, individual active filter removal and shareable/restorable search URLs make obscure-card discovery practical on phones and desktop. No fictitious card-difficulty/bracket labels or fabricated filter counts. See [design and QA details](docs/CARD-LIBRARY-RESEARCH-DESK.md).

### AdSense preparation — October 2026

Publisher code `ca-pub-1885127351876276` is installed only on the homepage, Card Library, and four public Rescue Reports, together with root [ads.txt](ads.txt) and the public [Privacy & Advertising policy](privacy.html). No account, game, or Deck Workshop page contains ad code. The AdSense dashboard controls approval, activation and Auto ad formats; **no revenue or live ad placements can be assumed until Google approves the site and the publisher configures ads**. [Setup and minimal-ad recommendations](docs/ADSENSE-LAUNCH.md).

### Ad-free for active monthly Ko-fi supporters

Any tier's verified recurring Ko-fi subscription payment now grants ad-free browsing to a Field Network account whose **verified email matches the Ko-fi payment email**, while the subscription is paid through. The server removes the AdSense script before sending applicable pages to a recognized member; normal visitors still receive the publisher code. The system records keyed email identifiers, supports owner-verified reconciliation for subscriptions paid before the webhook upgrade, and automatically expires ad-free eligibility when renewals stop. Private Field Office key issuance is *not* enabled by this benefit. [Full privacy, setup and QA notes](docs/KOFI-ADFREE.md).


**Hive Run release naming:** [docs/HIVE-RUN-RELEASE-NAMING.md](docs/HIVE-RUN-RELEASE-NAMING.md) requires a one-word thematic title for each game update. Current title: **Instinct**.
