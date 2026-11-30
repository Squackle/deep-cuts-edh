/* Owner-approved D1 retention (issue #95, approved 2026-11-30).
 * Deletes only short-lived abuse counters and long-expired login/recovery
 * records. Never touches scores, decks, profiles, payments, audit trails,
 * Ko-fi/Stripe records or Hive data. Every statement is bounded (LIMIT) and
 * idempotent, so overlapping runs are safe and write cost stays small.
 */
export const RETENTION_DAYS=Object.freeze({counters:45,sessions:30,challenges:14});
export const BATCH=200;
// Table, key column and kind. Day columns hold YYYY-MM-DD text; expiry
// columns hold unix seconds. Table/column names are constants, never input.
export const RETENTION_RULES=Object.freeze([
 {table:"community_limits",column:"date_key",kind:"day"},
 {table:"nomination_limits",column:"date_key",kind:"day"},
 {table:"feedback_limits",column:"day",kind:"day"},
 {table:"deck_share_limits",column:"day",kind:"day"},
 {table:"rules_assist_limits",column:"day",kind:"day"},
 {table:"member_issuer_limits",column:"day_key",kind:"day"},
 {table:"community_device_sessions",column:"expires_at",kind:"sessions"},
 {table:"community_email_challenges",column:"expires_at",kind:"challenges"}
]);
export function cutoffs(now=Date.now()){
 const day=new Date(now-RETENTION_DAYS.counters*86400000).toISOString().slice(0,10);
 const sec=Math.floor(now/1000);
 return {day,sessions:sec-RETENTION_DAYS.sessions*86400,challenges:sec-RETENTION_DAYS.challenges*86400};
}
export function retentionStatements(db,now=Date.now()){
 const c=cutoffs(now);
 return RETENTION_RULES.map(r=>{
  // Day keys must look like a date so malformed legacy text is never removed.
  const guard=r.kind==="day"?` AND ${r.column} GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`:"";
  return db.prepare(`DELETE FROM ${r.table} WHERE rowid IN (SELECT rowid FROM ${r.table} WHERE ${r.column} < ?${guard} LIMIT ${BATCH})`)
   .bind(r.kind==="day"?c.day:c[r.kind]);
 });
}
export async function pruneExpired(db,now=Date.now()){
 if(!db?.prepare)return {skipped:true,deleted:0};
 const statements=retentionStatements(db,now);
 let deleted=0;
 // Run each table separately so a table missing in an older schema
 // (e.g. preview) cannot stop the others.
 for(const [i,stmt] of statements.entries()){
  try{const res=await stmt.run();deleted+=Number(res?.meta?.changes||0)}
  catch(error){console.warn("D1 retention skipped",RETENTION_RULES[i].table,String(error?.message||"error").slice(0,120))}
 }
 return {skipped:false,deleted};
}
// Pages has no cron, so a small share of API writes schedules one bounded
// pass after the response. Data volumes are tiny; this keeps tables tidy
// without a separate Worker, secret or production binding.
export const SAMPLE_RATE=1/50;
export function maybeScheduleRetention(context,random=Math.random){
 try{
  const {request,env}=context;
  if(!env?.DB||request.method!=="POST"||typeof context.waitUntil!=="function")return false;
  if(!new URL(request.url).pathname.startsWith("/api/"))return false;
  if(random()>=SAMPLE_RATE)return false;
  context.waitUntil(pruneExpired(env.DB).catch(()=>{}));
  return true;
 }catch{return false}
}
