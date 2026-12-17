/* Investigator Passport record counts (issue #64), read-only. Shared by the
 * signed-in passport view and the verified-milestone Case File Cards (#65), so
 * a shared card is checked against exactly the same stored records the owner
 * sees. The profile id always comes from the server (auth or a signed share
 * token), never from client input. */
export async function passportRecords(db,id){
 const [daily,arcane,decks,entries,comments,playtests]=await Promise.all([
  db.prepare("SELECT game,COUNT(*) AS completed,SUM(CASE WHEN won=1 THEN 1 ELSE 0 END) AS won,MIN(finished_at) AS first_completed,MIN(CASE WHEN won=1 THEN finished_at END) AS first_won FROM daily_game_runs WHERE profile_id=? AND finished_at IS NOT NULL GROUP BY game").bind(id).all(),
  db.prepare("SELECT game,COUNT(*) AS completed,SUM(CASE WHEN won=1 THEN 1 ELSE 0 END) AS won,MIN(finished_at) AS first_completed,MIN(CASE WHEN won=1 THEN finished_at END) AS first_won FROM daily_arcane_runs WHERE profile_id=? AND finished_at IS NOT NULL GROUP BY game").bind(id).all(),
  db.prepare("SELECT COUNT(*) AS n,MIN(created_at) AS first FROM community_decks WHERE owner_id=?").bind(id).first(),
  db.prepare("SELECT COUNT(*) AS n,MIN(created_at) AS first FROM community_entries WHERE member_id=?").bind(id).first(),
  db.prepare("SELECT COUNT(*) AS n,MIN(created_at) AS first FROM community_comments WHERE author_id=? AND status='visible'").bind(id).first(),
  db.prepare("SELECT COUNT(*) AS n,MIN(created_at) AS first FROM community_playtests WHERE author_id=?").bind(id).first()
 ]);
 return {
  games:{daily:daily.results||[],arcane:arcane.results||[]},
  community:{publishedDecks:Number(decks?.n||0),challengeEntries:Number(entries?.n||0),visibleContributions:Number(comments?.n||0),playtests:Number(playtests?.n||0)},
  // Date of the first stored record per category (read-only; no award table).
  firsts:{publishedDecks:decks?.first||null,challengeEntries:entries?.first||null,visibleContributions:comments?.first||null,playtests:playtests?.first||null},
  verifiedSource:true,
  note:"Milestones are computed from these stored records on every read, so refreshing or replaying cannot award anything twice."
 };
}
