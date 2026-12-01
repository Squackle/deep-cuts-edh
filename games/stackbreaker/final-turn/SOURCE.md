# Stackbreaker Final Turn (beta) — main-site promotion

- Production route: `/games/stackbreaker/final-turn/`. Owner approval: issue #53 ("yeah looks good deploy this", 2026-10-16), reconfirmed 2026-12-01.
- Lab source: `Squackle/deep-cuts-game-lab-` main `572844355035e4466ceabfe502aa5f05cc21dc57`:
  - `stackbreaker/final-turn/app.js` → `games/stackbreaker/final-turn/app.js` (unchanged)
  - `stackbreaker/final-turn/drill.css` → `games/stackbreaker/final-turn/drill.css` (unchanged)
  - `stackbreaker/src/final-turn-engine.js` → `games/stackbreaker/src/final-turn-engine.js` (unchanged)
  - `stackbreaker/final-turn/index.html` → `games/stackbreaker/final-turn/play.html` (Lab presence scripts removed, links point to `/games/stackbreaker/classic/` with `target="_top"`, noindex)
- `index.html` is the crawlable page with the shared site header/footer and embeds `play.html` (same-origin frame exception in `_headers`).
- Phase 1 only: one drill ("From the Brink"). Unranked, no score API, no D1, no saves. Daily Stackbreaker and Classic are untouched.
- Card images load from Scryfall at runtime; no committed card images.
- Rollback: revert the promotion commit.
