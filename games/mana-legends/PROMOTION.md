# Mana Legends public copy

Lab source: 20a7bab49aeca07f6b076f77c7e19e836cbf3f8f (Game Lab PR #460), Mana Legends 2.13.6, rules mana-legends-2.13.0-combos.
Synced with `node scripts/mana-legends-sync.mjs --lab <lab checkout> --sha <lab main SHA>`; `--check` (and tests/mana-legends-promotion.test.mjs) verifies every copied file against lab-source.json. Only play/index.html is rewritten (bootstrap: noindex, server-off meta, canonical, title, favicon, Arcade back link, dev gallery link removed).

Scope: the public wrapper at /games/mana-legends/ uses the shared site header/footer and frames the same-origin, noindex game at /games/mana-legends/play/. The `mana-legends-server` meta turns the Lab API off: no /api/mana-legends/ calls, no online opponents, no Lab leaderboard, no display names, no balance reporting. Opponents are AI only; progress stays in the player's browser (Lab-origin saves do not carry over). No D1, Worker, migration, ranking or identity changes. The balance page is not copied.

Owner authorization: Logan asked on Dec 17, 2026 to make Mana Legends public.

Rollback: revert this PR. Local saves on this origin are left alone.
