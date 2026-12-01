import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {verifiedMilestones,deviceMilestones,trackProgress,recordDate,VERIFIED_TRACKS} from "../passport-milestones.js";

const passport=(over={})=>({verifiedSource:true,
 games:{daily:[{game:"cold",completed:8,won:5,first_completed:1761000000,first_won:1761100000}],arcane:[{game:"cipher",completed:4,won:5-0,first_completed:1760000000,first_won:1760500000}]},
 community:{publishedDecks:3,challengeEntries:0,visibleContributions:12,playtests:2},
 firsts:{publishedDecks:"2026-10-20 18:00:00",visibleContributions:"2026-10-21 09:30:00"},...over});

test("Tiers are reached exactly at the stored count, with progress to the next tier",()=>{
 const t=VERIFIED_TRACKS.find(x=>x.id==="solver");
 assert.deepEqual([0,1,9,10,100,500].map(n=>trackProgress(t,n).tierIndex),[0,1,1,2,5,5]);
 const p=trackProgress(t,12);
 assert.equal(p.tier,"Silver");assert.equal(p.next,25);assert.equal(p.remaining,13);assert.equal(p.percent,13);
 assert.equal(trackProgress(t,100).percent,100);assert.equal(trackProgress(t,100).next,null);
 assert.equal(trackProgress(t,-1),null);assert.equal(trackProgress(t,"x"),null);
});

test("Verified milestones combine daily and arcane games and date only the first tier",()=>{
 const wins=passport().games.arcane[0].won;
 assert.equal(verifiedMilestones(passport({games:{daily:[],arcane:[{completed:2,won:3}]}})),null,"more wins than games is rejected");
 const list=verifiedMilestones(passport({games:{daily:[{completed:8,won:5,first_completed:1761000000,first_won:1761100000}],arcane:[{completed:4,won:wins>4?4:wins,first_completed:1760000000,first_won:1760500000}]}}));
 const by=Object.fromEntries(list.map(m=>[m.id,m]));
 assert.equal(by.regular.count,12);assert.equal(by.solver.count,9);
 assert.equal(by.regular.earnedAt.getTime(),1760000000*1000,"earliest finish across both tables");
 assert.equal(by.solver.earnedAt.getTime(),1760500000*1000);
 assert.equal(by.brewer.tier,"Silver");assert.equal(by.brewer.earnedAt.toISOString(),"2026-10-20T18:00:00.000Z");
 assert.equal(by.rescuer.tier,null);assert.equal(by.rescuer.earnedAt,null,"no date for an unearned milestone");
 assert.equal(by.playtester.tier,null,"2 playtests is short of the first tier (3)");
 assert.equal(by.researcher.tier,"Silver");
});

test("Unverified or malformed responses never render as zero",()=>{
 assert.equal(verifiedMilestones(null),null);
 assert.equal(verifiedMilestones({...passport(),verifiedSource:false}),null);
 assert.equal(verifiedMilestones(passport({community:{}})),null);
 assert.equal(verifiedMilestones(passport({games:{daily:[{completed:"bad",won:0}],arcane:[]}})),null);
});

test("recordDate accepts epoch seconds and SQLite UTC text only",()=>{
 assert.equal(recordDate(1761000000).getTime(),1761000000000);
 assert.equal(recordDate("2026-10-20 18:00:00").toISOString(),"2026-10-20T18:00:00.000Z");
 assert.equal(recordDate("yesterday"),null);assert.equal(recordDate(null),null);assert.equal(recordDate(0),null);
});

test("Device milestones read local storage defensively",()=>{
 const store=data=>({getItem:k=>k in data?data[k]:null});
 assert.deepEqual(deviceMilestones(store({})).map(x=>x.count),[0,0,0]);
 assert.deepEqual(deviceMilestones(store({"deepcuts:arcade-journey:v1":"{bad","deepcuts-saved-brews-v1":"{}","deepcuts-collection-v1":"[]"})).map(x=>x.count),[0,0,0]);
 const d=deviceMilestones(store({"deepcuts:arcade-journey:v1":JSON.stringify({results:[{mode:"practice"},{mode:"daily"},{mode:"practice"}]}),"deepcuts-saved-brews-v1":JSON.stringify([{},{}]),"deepcuts-collection-v1":JSON.stringify({"Sol Ring":1,"Arcane Signet":2})}));
 assert.deepEqual(d.map(x=>x.count),[2,2,2]);
 assert.deepEqual(deviceMilestones({getItem(){throw Error("blocked")}}).map(x=>x.count),[0,0,0]);
});

test("Passport stays read-only: no writes, no award table, device data never uploaded",()=>{
 const js=readFileSync("passport.js","utf8")+readFileSync("passport-milestones.js","utf8");
 assert.doesNotMatch(js,/method:\s*["']POST|localStorage\.setItem|innerHTML/);
 const server=readFileSync("src/community-read.js","utf8");
 const block=server.slice(server.indexOf('action==="passport"'),server.indexOf('action==="profile"'));
 assert.doesNotMatch(block,/INSERT|UPDATE|DELETE/i);
 assert.match(readFileSync("passport.js","utf8"),/m\.id="passportMilestones"[\s\S]*d\.id="passportDevice"/);
});
