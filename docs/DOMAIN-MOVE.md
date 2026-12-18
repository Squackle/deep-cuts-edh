# Move to deepcutsedh.com

The site moves from `https://deep-cuts-edh.pages.dev` to `https://deepcutsedh.com`.
Merge the domain PR only after steps 1–4 below are done, so canonicals never point at a domain that doesn't answer yet.

## What the code does (src/domain-move.js, run first in functions/_middleware.js)

- **Old address, crawlers and repeat visits:** 301 to the same path and query on deepcutsedh.com.
- **Old address, a person's first page view:** a one-time `noindex` page copies saved browser data (profile key, decks, collection, game progress: localStorage keys starting `dc-`, `deepcuts`, `deep-cuts`, `hive-`; caches are skipped) to the new domain with a same-tab form POST to `/carry-over`, then lands on the page they asked for. It sets a `dc_moved` cookie so later visits get the plain 301. Add `?carry=1` to any old-address page to run it again.
- **`/carry-over` on the new domain** accepts posts only from the old address (Origin check), keeps only those keys, and never replaces anything already stored on the new domain.
- **API calls and webhooks** (`/api/*`, `/games/hive-run/api/*`) keep working on the old address, so Ko-fi and Stripe webhooks don't break.
- **www.deepcutsedh.com** redirects to the bare domain.
- Hashed preview builds (`*.deep-cuts-edh.pages.dev`) are untouched.

Browsers send `Sec-Fetch-Mode: navigate` on page loads; crawlers don't, so search engines only ever see the 301.

## Cloudflare steps (owner)

1. **Register** deepcutsedh.com: Cloudflare dashboard > Domain Registration > Register Domains. A domain bought there is already a zone in the same account.
2. **Connect it to Pages:** Workers & Pages > `deep-cuts-edh` > Custom domains > Set up a custom domain > `deepcutsedh.com` > Continue > Activate domain. Repeat for `www.deepcutsedh.com`. Wait until both show Active (certificate issued).
3. **Turnstile:** Turnstile > the site's widget > Hostname management > add `deepcutsedh.com` (keep `deep-cuts-edh.pages.dev`). Without this, nominations, feedback and the deck vault fail verification on the new domain.
4. **Access for owner pages:** Zero Trust > Access controls > Applications. Add `deepcutsedh.com` with the same paths and owner-only policy as the existing app: `/member-operations.html`, `/member-operations`, `/api/owner-members`, `/api/kofi-member-issue`, `/api/owner-ops`. (Pages docs: an Access app for pages.dev does not cover a custom domain.)
5. **Merge and deploy** the domain PR. The weekly publisher Worker redeploys on its own (Workers Builds watches `workers/weekly-rescue-*`) and now allows the new origin.
6. **Optional webhooks:** Ko-fi and Stripe can stay on the old address, or be moved to `https://deepcutsedh.com/api/kofi-webhook` and `/api/stripe-webhook` (Stripe gives a new signing secret per endpoint; update `STRIPE_WEBHOOK_SECRET` if you create a new one).

Don't add a Bulk Redirect for pages.dev: it would run before the site code, skip the saved-data carry-over and redirect webhooks.

## Google (owner)

- Search Console: add a Domain property for deepcutsedh.com, submit `https://deepcutsedh.com/sitemap.xml` and `/sitemap-weekly.xml`, then on the old property use Settings > Change of address.
- AdSense: Sites > add deepcutsedh.com; `ads.txt` is already served on the new domain.
- GA4 keeps working (same measurement ID); add the domain to any referral or cross-domain lists if you use them.

## Check after deploy

- `curl -sI https://deep-cuts-edh.pages.dev/library` → `301` to `https://deepcutsedh.com/library`.
- `curl -sI https://www.deepcutsedh.com/` → `301` to `https://deepcutsedh.com/`.
- `https://deepcutsedh.com/robots.txt` and `/sitemap.xml` list only deepcutsedh.com.
- Open the old address in a browser that has a saved deck or profile: it should land on the new domain with the deck and profile still there.
- `npm run test:live` (owner access smoke) now targets deepcutsedh.com.
