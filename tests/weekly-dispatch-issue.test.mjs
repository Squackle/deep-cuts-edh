import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {composeWeeklyDispatch,weekOf} from "../src/weekly-dispatch-issue.js";
import {mergeIndex} from "../src/weekly-rescue-archive.js";
const linksIn=t=>(t.match(/https:\/\/[^\s"'<>)]+/g)||[]).map(u=>new URL(u));

const now=new Date("2026-12-01T15:00:00Z");
const rows=[
 {date:"2026-11-27",commander:"Abigale, Eloquent First-Year",theme:"Drawback Surgery",headline:"Erase the drawback, keep the body."},
 {date:"2026-11-20",commander:"Kruphix, God of Horizons",theme:"Mana Bank Eldrazi",headline:"Bank it."},
 {date:"2026-11-13",commander:"Third",theme:"T"},{date:"2026-11-06",commander:"Fourth",theme:"F"},{date:"2026-10-30",commander:"Fifth",theme:"V"}
];

test("Dispatch features the newest published report and links only to real public pages",()=>{
 const d=composeWeeklyDispatch({reports:rows,now});
 assert.equal(d.ok,true);assert.equal(d.sendReady,true);
 assert.equal(d.issue.featured.url,"/rescues/2026-11-27");
 assert.match(d.rendered.html,/Abigale, Eloquent First-Year: Drawback Surgery/);
 assert.ok(linksIn(d.rendered.text).some(u=>u.host==='deepcutsedh.com'&&u.pathname.startsWith('/rescues/2026-11-20')));
 assert.match(d.rendered.text,/\/games\/cold-case/);
 assert.match(d.rendered.text,/\/matchmaker/);
 assert.doesNotMatch(d.rendered.text,/Fifth/,"only the three previous reports are listed");
 assert.equal(d.sources.length,4);
 assert.equal(d.issue.weekLabel,"Week of November 30, 2026");
});

test("Future-dated or malformed reports are never featured",()=>{
 const d=composeWeeklyDispatch({reports:[{date:"2026-12-04",commander:"Not yet",theme:"x"},{date:"bad",commander:"x"},...rows],now});
 assert.equal(d.lead.date,"2026-11-27");
});

test("A stale lead story is flagged as not send-ready, and an empty archive refuses to build",()=>{
 const later=composeWeeklyDispatch({reports:rows,now:new Date("2026-12-10T12:00:00Z")});
 assert.equal(later.ok,true);assert.equal(later.sendReady,false);
 assert.match(later.warnings.join(" "),/repeat last week/);
 const none=composeWeeklyDispatch({reports:[],now});
 assert.equal(none.ok,false);assert.equal(none.rendered,undefined);
 assert.equal(composeWeeklyDispatch({reports:rows,now,archiveUnavailable:true}).sendReady,false);
});

test("Repository editions alone produce a real issue when the Worker archive is down",()=>{
 const d=composeWeeklyDispatch({reports:mergeIndex([]),now:new Date("2026-11-28T12:00:00Z"),archiveUnavailable:true});
 assert.equal(d.ok,true);assert.ok(d.lead.date<="2026-11-28");
});

test("weekOf returns the Monday of the week",()=>{
 assert.equal(weekOf(new Date("2026-12-06T23:00:00Z")),"2026-11-30");
 assert.equal(weekOf(new Date("2026-11-30T00:00:00Z")),"2026-11-30");
});

test("The composer and owner view never send mail or read subscriber/profile data",()=>{
 for(const f of ["src/weekly-dispatch-issue.js"]){
  const s=fs.readFileSync(f,"utf8");
  assert.doesNotMatch(s,/fetch\(|\.send\(|google-mailer|community_profiles|recovery/i);
 }
 const ops=fs.readFileSync("functions/api/owner-ops.js","utf8");
 const block=ops.slice(ops.indexOf("dispatch:async"),ops.indexOf("overview:async"));
 assert.match(block,/automaticCustomSends:false/);
 assert.doesNotMatch(block,/db\.|prepare\(|email/i);
 const ui=fs.readFileSync("owner-v2.js","utf8");
 assert.match(ui,/\["dispatch","Weekly Dispatch"\]/);
 assert.match(ui,/setAttribute\("sandbox",""\)/,"email preview renders in a sandboxed frame");
});
