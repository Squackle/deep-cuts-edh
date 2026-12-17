import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {communityRead} from "../src/community-read.js";
import {shareKey,signMilestone,verifyMilestoneToken,loadMilestoneCard} from "../src/share-card-milestone.js";
import {milestoneCardModel,cardSvg,MILESTONE_TOKEN,CARD_VERSION} from "../src/share-card.js";
import {onRequestGet as milestoneRoute} from "../functions/share/milestones/[card].js";
import {socialModel} from "../functions/community.js";

const ID="a".repeat(32),OTHER="b".repeat(32);
const KEY="dcprofile1_"+ID+"_"+"c".repeat(64);
const SECRET={KOFI_EMAIL_HASH_SECRET:"k".repeat(40)};

/* Tiny D1 stand-in. `records` is the owner's stored data and can change
 * between calls, like real records. Every SQL statement is logged. */
function fakeDB(records,log=[]){
 return {prepare(sql){let args=[];return {
  bind(...a){args=a;return this},
  async first(){
   log.push({sql,args});
   if(/FROM community_profiles WHERE id=\? AND key_hash=\?/.test(sql))return args[0]===ID?{id:ID,handle:"Solver_1",bio:"secret bio"}:null;
   if(/SELECT id,handle FROM community_profiles WHERE id=\?/.test(sql))return args[0]===ID?{id:ID,handle:records.handle||"Solver_1"}:null;
   const pick=t=>args[0]===ID?{n:records[t]||0,first:"2026-11-02 10:00:00"}:{n:0,first:null};
   if(sql.includes("community_decks"))return pick("decks");
   if(sql.includes("community_entries"))return pick("entries");
   if(sql.includes("community_comments"))return pick("comments");
   if(sql.includes("community_playtests"))return pick("playtests");
   return null;
  },
  async all(){
   log.push({sql,args});
   if(args[0]!==ID)return {results:[]};
   return {results:sql.includes("daily_arcane_runs")?[]:[{game:"cold",completed:records.won+2,won:records.won,first_completed:1762000000,first_won:1762000000}]};
  }
 }}};
}
const share=(track,env,db,auth=true)=>communityRead(new Request("https://deep-cuts-edh.pages.dev/api/community?action=milestone_share&track="+track,auth?{headers:{Authorization:"Bearer "+KEY}}:{}),db,env);
const route=(card,env)=>milestoneRoute({request:new Request("https://deep-cuts-edh.pages.dev/share/milestones/"+card),env,params:{card}});
const tokenOf=url=>new URL(url).searchParams.get("milestone");

test("Only the signed-in owner can create a share link, and only for a tier they have reached",async()=>{
 const records={won:30,decks:0},log=[];
 const db=fakeDB(records,log);
 assert.equal((await share("solver",SECRET,db,false)).status,401);
 assert.equal(log.length,0,"no reads before sign-in");
 const res=await share("solver",SECRET,db);
 assert.equal(res.status,200);
 assert.equal(res.headers.get("Cache-Control"),"no-store, private");
 const {share:s}=await res.json();
 assert.equal(s.title,"Case Solver");
 assert.equal(s.subtitle,"Gold tier · 25+ daily puzzles solved","30 solved reaches Gold (tiers 1, 10, 25)");
 const token=tokenOf(s.url);
 assert.match(token,MILESTONE_TOKEN);
 assert.equal(s.url,`https://deep-cuts-edh.pages.dev/community?profile=Solver_1&milestone=${token}`);
 assert.equal(s.imagePath,`/share/milestones/${token}.svg?v=${CARD_VERSION}`);
 assert.doesNotMatch(JSON.stringify(s),/secret bio|\b30\b|2026-11/,"no exact counts, dates or profile fields");
 assert.ok(log.every(q=>!/\b(INSERT|UPDATE|DELETE)\b/i.test(q.sql)),"sharing writes nothing");
 assert.ok(log.slice(1).every(q=>q.args[0]===ID),"records are read for the authenticated profile only");
 assert.equal((await share("brewer",SECRET,db)).status,409,"no published decks: nothing to share");
 assert.equal((await share("../solver",SECRET,db)).status,400);
 assert.equal((await share("solver",{},db)).status,503,"no signing secret: sharing stays off");
});

test("Card route accepts only signed tokens and re-checks the tier against stored records",async()=>{
 const records={won:30};
 const env={...SECRET,DB:fakeDB(records)};
 const key=await shareKey(env);
 const token=await signMilestone(key,ID,"solver",3);
 const ok=await route(token+".svg",env);
 assert.equal(ok.status,200);
 assert.match(ok.headers.get("Content-Type"),/image\/svg\+xml/);
 const svg=await ok.text();
 assert.match(svg,/Case Solver/);assert.match(svg,/@Solver_1/);assert.match(svg,/GOLD/);
 assert.doesNotMatch(svg,/<image|secret bio|\b30\b/);

 // Tampering: every altered token fails the signature before any database read.
 const log=[];const strict={...SECRET,DB:fakeDB(records,log)};
 const [id,track,tier,sig]=token.split(".");
 for(const forged of [`${id}.${track}.4.${sig}`,`${OTHER}.${track}.${tier}.${sig}`,`${id}.brewer.${tier}.${sig}`,`${id}.${track}.${tier}.${"A".repeat(22)}`,"evil","../../etc.svg"])
  assert.equal((await route(forged+".svg",strict)).status,404,forged);
 assert.equal(log.length,0,"forged or malformed tokens never reach D1");
 const otherKey=await shareKey({SHARE_CARD_SECRET:"s".repeat(40)});
 assert.equal(await verifyMilestoneToken(otherKey,token),null,"a token from another key is rejected");
 assert.equal((await route(token+".svg",{DB:env.DB})).status,503,"no secret is a temporary error, never an unsigned card");

 // Stale: the records drop below Gold, so the shared card disappears.
 records.won=12;
 assert.equal((await route(token+".svg",env)).status,404);
 assert.equal((await route((await signMilestone(key,ID,"solver",2))+".svg",env)).status,200,"Silver still holds");
});

test("Shared link gets the card as its social preview; unsigned links keep the generic preview",async()=>{
 const env={...SECRET,DB:fakeDB({won:10})};
 const token=await signMilestone(await shareKey(env),ID,"solver",2);
 const m=await socialModel(new URL(`https://deep-cuts-edh.pages.dev/community?profile=Solver_1&milestone=${token}`),env);
 assert.equal(m.kind,"milestone");
 assert.equal(m.pngPath,`/share/milestones/${token}.png?v=${CARD_VERSION}`);
 assert.equal(m.shareTitle,"@Solver_1 reached Case Solver (Silver)");
 assert.equal(await socialModel(new URL("https://deep-cuts-edh.pages.dev/community?profile=Solver_1&milestone=nope"),env),null);
 assert.equal(await loadMilestoneCard(token.replace(/\.2\./,".3."),env),null);
});

test("Milestone card model validates its inputs, escapes text and draws a tier seal instead of art",()=>{
 const token=ID+".solver.1."+"x".repeat(22);
 const m=milestoneCardModel({handle:"Solver_1",token,track:{title:"Case <Solver>",unit:"daily puzzles solved"},tierIndex:1,tiers:5,threshold:1});
 const svg=cardSvg(m);
 assert.match(svg,/Case &lt;Solver&gt;/);
 assert.match(svg,/BRONZE/);assert.match(svg,/TIER 1 \/ 5/);
 assert.match(svg,/VERIFIED MILESTONE · TIER 1 OF 5/);
 assert.doesNotMatch(svg,/<image|<script|href="http/);
 const bad=[{handle:"<x>"},{token:"nope"},{tierIndex:6},{tierIndex:4,tiers:3},{threshold:0}];
 for(const b of bad)assert.throws(()=>milestoneCardModel({handle:"Solver_1",token,track:{title:"t",unit:"u"},tierIndex:1,tiers:5,threshold:1,...b}),/Not a verified milestone/,JSON.stringify(b));
});

test("Passport shares only after the owner presses Share; profile view shows a card only for its own profile",()=>{
 const passport=readFileSync("passport.js","utf8");
 const fetchAt=passport.indexOf("action=milestone_share");
 assert.ok(fetchAt>passport.indexOf("async function shareMilestone"),"share link is requested only inside the click handler");
 assert.match(passport,/addEventListener\("click",\(\)=>shareMilestone/);
 assert.doesNotMatch(passport,/innerHTML/);
 const community=readFileSync("community.js","utf8");
 assert.match(community,/sharedMilestone\.split\("\."\)\[0\]!==profileId/);
 assert.doesNotMatch(community.slice(community.indexOf("function sharedMilestoneCard"),community.indexOf("function sharedMilestoneCard")+900),/innerHTML/);
});
