-- Deep Cuts EDH lookup indexes. Owner approved (issue #95) 2026-11-30.
-- Applied to production `deep-cuts-nominations` and to the isolated preview
-- community DB on 2026-11-30. Idempotent; safe to re-run.
-- Four lookups that read-only EXPLAIN QUERY PLAN showed as full scans.
CREATE INDEX IF NOT EXISTS community_votes_deck_lookup
 ON community_votes(deck_id, challenge_id);
CREATE INDEX IF NOT EXISTS community_follows_target_lookup
 ON community_follows(target_type, target);
CREATE INDEX IF NOT EXISTS community_playtests_author_lookup
 ON community_playtests(author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS community_decks_commander_lookup
 ON community_decks(commander);
-- Rollback:
-- DROP INDEX IF EXISTS community_votes_deck_lookup;
-- DROP INDEX IF EXISTS community_follows_target_lookup;
-- DROP INDEX IF EXISTS community_playtests_author_lookup;
-- DROP INDEX IF EXISTS community_decks_commander_lookup;
