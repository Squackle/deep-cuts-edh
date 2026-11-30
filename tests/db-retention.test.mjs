import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {pruneExpired,maybeScheduleRetention,RETENTION_RULES,BATCH} from "../src/db-retention.js";

// Minimal D1-shaped adapter over node:sqlite (synthetic data only).
function d1(sqlite){
 return {prepare(sql){let args=[];return {bind(...a){args=a;return this},
  async run(){const r=sqlite.prepare(sql).run(...args);return {meta:{changes:Number(r.changes)}}}}}};
}
function schema(){
 const s=new DatabaseSync(":memory:");
 s.exec(`CREATE TABLE community_limits(subject TEXT,date_key TEXT,action TEXT,attempts INTEGER,PRIMARY KEY(subject,date_key,action));
 CREATE TABLE nomination_limits(ip_hash TEXT,date_key TEXT,attempts INTEGER,PRIMARY KEY(ip_hash,date_key));
 CREATE TABLE feedback_limits(visitor_hash TEXT,day TEXT,count INTEGER,PRIMARY KEY(visitor_hash,day));
 CREATE TABLE deck_share_limits(ip_hash TEXT,day TEXT,attempts INTEGER,PRIMARY KEY(ip_hash,day));
 CREATE TABLE rules_assist_limits(visitor_hash TEXT,day TEXT,count INTEGER,PRIMARY KEY(visitor_hash,day));
 CREATE TABLE member_issuer_limits(day_key TEXT,ip_hash TEXT,attempts INTEGER,PRIMARY KEY(day_key,ip_hash));
 CREATE TABLE community_device_sessions(token_hash TEXT PRIMARY KEY,profile_id TEXT,expires_at INTEGER);
 CREATE TABLE community_email_challenges(id TEXT PRIMARY KEY,profile_id TEXT,expires_at INTEGER);
 CREATE TABLE community_decks(id TEXT PRIMARY KEY,owner_id TEXT,title TEXT,commander TEXT,content TEXT,created_at TEXT);`);
 return s;
}
const NOW=Date.parse("2027-01-02T03:00:00Z"); // crosses a year boundary
const count=(s,t)=>s.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n;

test("deletes only rows past the approved cutoffs and keeps user content",async()=>{
 const s=schema();const now=Math.floor(NOW/1000);
 s.exec(`INSERT INTO community_limits VALUES('a','2026-11-17','x',1),('b','2026-11-18','x',1),('c','2027-01-01','x',1),('d','not-a-date','x',1);
 INSERT INTO feedback_limits VALUES('a','2026-10-01',1);
 INSERT INTO member_issuer_limits VALUES('2026-12-31','a',1);
 INSERT INTO community_decks VALUES('d1','p','t','Atraxa','{}','2020-01-01');`);
 s.prepare("INSERT INTO community_device_sessions VALUES('old','p',?),('recent','p',?),('live','p',?)").run(now-31*86400,now-29*86400,now+86400);
 s.prepare("INSERT INTO community_email_challenges VALUES('old','p',?),('new','p',?)").run(now-15*86400,now-13*86400);
 const res=await pruneExpired(d1(s),NOW);
 // 2026-11-17 is 46 days before 2027-01-02, 2026-11-18 is exactly 45.
 assert.deepEqual(s.prepare("SELECT date_key FROM community_limits ORDER BY date_key").all().map(r=>r.date_key),["2026-11-18","2027-01-01","not-a-date"]);
 assert.equal(count(s,"feedback_limits"),0);
 assert.equal(count(s,"member_issuer_limits"),1);
 assert.deepEqual(s.prepare("SELECT token_hash FROM community_device_sessions ORDER BY token_hash").all().map(r=>r.token_hash),["live","recent"]);
 assert.deepEqual(s.prepare("SELECT id FROM community_email_challenges").all().map(r=>r.id),["new"]);
 assert.equal(count(s,"community_decks"),1);
 assert.equal(res.deleted,4);
 // Second (or overlapping) run is a no-op.
 assert.equal((await pruneExpired(d1(s),NOW)).deleted,0);
});

test("each pass is bounded and empty or missing tables do not fail",async()=>{
 const s=new DatabaseSync(":memory:");
 s.exec("CREATE TABLE community_limits(subject TEXT,date_key TEXT,action TEXT,attempts INTEGER,PRIMARY KEY(subject,date_key,action))");
 const ins=s.prepare("INSERT INTO community_limits VALUES(?,?,?,1)");
 for(let i=0;i<BATCH+50;i++)ins.run("s"+i,"2026-01-01","x");
 const res=await pruneExpired(d1(s),NOW); // other tables are missing
 assert.equal(res.deleted,BATCH);
 assert.equal(count(s,"community_limits"),50);
 assert.deepEqual(await pruneExpired(null),{skipped:true,deleted:0});
});

test("rules never name protected tables",()=>{
 const names=RETENTION_RULES.map(r=>r.table).join(" ");
 for(const banned of ["score","deck","profile","kofi","stripe","payment","audit","member_access","hive"])
  assert.ok(!names.split(" ").some(n=>n.includes(banned)&&!n.endsWith("_limits")),banned);
});

test("only sampled API POSTs schedule a background pass",()=>{
 const make=(method,path)=>{const jobs=[];return {jobs,ctx:{request:new Request("https://x.test"+path,{method}),env:{DB:{prepare(){return {bind(){return this},run:async()=>({meta:{changes:0}})}}}},waitUntil:p=>jobs.push(p)}}};
 let m=make("POST","/api/feedback");assert.equal(maybeScheduleRetention(m.ctx,()=>0),true);assert.equal(m.jobs.length,1);
 m=make("POST","/api/feedback");assert.equal(maybeScheduleRetention(m.ctx,()=>0.5),false);
 m=make("GET","/api/feedback");assert.equal(maybeScheduleRetention(m.ctx,()=>0),false);
 m=make("POST","/library");assert.equal(maybeScheduleRetention(m.ctx,()=>0),false);
 assert.equal(maybeScheduleRetention({request:new Request("https://x.test/api/a",{method:"POST"}),env:{}},()=>0),false);
});

test("middleware wires retention in and index migration is idempotent",()=>{
 assert.match(readFileSync(new URL("../functions/_middleware.js",import.meta.url),"utf8"),/maybeScheduleRetention\(context\)/);
 const s=new DatabaseSync(":memory:");
 s.exec(`CREATE TABLE community_votes(challenge_id TEXT,voter_id TEXT,deck_id TEXT,created_at TEXT);
 CREATE TABLE community_follows(follower_id TEXT,target_type TEXT,target TEXT);
 CREATE TABLE community_playtests(id TEXT,author_id TEXT,created_at TEXT);
 CREATE TABLE community_decks(id TEXT,commander TEXT);`);
 const sql=readFileSync(new URL("../db/maintenance-indexes-2026-11-30.sql",import.meta.url),"utf8");
 s.exec(sql);s.exec(sql);
 assert.equal(s.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE type='index' AND name LIKE '%_lookup'").get().n,4);
});
