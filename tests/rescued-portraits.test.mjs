import test from "node:test";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {portraitList,isRescuedPortrait,rescuedPortraits,CASE_FILE_PORTRAITS,validPortraitName} from "../src/rescued-portraits.js";
import {AVATARS} from "../src/community-core.js";
import {EDITORIAL_EDITIONS} from "../src/weekly-rescue-editions.js";
import {socialWrite} from "../src/community-social.js";

const workerDown=async()=>{throw Error("Weekly report service unavailable (503)")};
const workerWith=rows=>async path=>{assert.equal(path,"/v1/index");return {reports:rows}};
const quiet=fn=>async()=>{const e=console.error;console.error=()=>{};try{await fn()}finally{console.error=e}};

test("every rescued commander is a portrait: weekly rescues newest first, then the case files",()=>{
 const list=portraitList([
  {date:"2026-12-11",commander:"Some New Rescue",theme:"x"},
  {date:"2026-10-30",commander:"Vhati il-Dal",theme:"y"}
 ]);
 assert.deepEqual(list.slice(0,2).map(p=>p.name),["Some New Rescue","Vhati il-Dal"]);
 assert.equal(list[0].path,"/rescues/2026-12-11");
 assert.deepEqual(list.slice(2).map(p=>p.name),[...AVATARS].reverse());
 assert.equal(CASE_FILE_PORTRAITS.length,5);
});

test("worker names that are not plain card names are ignored, and duplicates appear once",()=>{
 const list=portraitList([
  {date:"2026-12-11",commander:"<img src=x>"},
  {date:"2026-12-04",commander:"Line\nbreak"},
  {date:"2026-11-27",commander:"Commander Mustard"},
  {date:"2026-11-20",commander:7}
 ]);
 assert.equal(list.filter(p=>p.name==="Commander Mustard").length,1);
 assert.ok(list.every(p=>validPortraitName(p.name)));
 assert.equal(list.length,5);
});

test("the repository editions are always offered, even when the weekly service is down",quiet(async()=>{
 const {portraits,unavailable}=await rescuedPortraits(workerDown);
 assert.equal(unavailable,true);
 for(const e of EDITORIAL_EDITIONS)assert.ok(portraits.some(p=>p.name===e.commander.name),e.commander.name);
}));

test("only rescued commanders are accepted",quiet(async()=>{
 assert.equal(await isRescuedPortrait("Chainer, Dementia Master",workerDown),true);
 assert.equal(await isRescuedPortrait("Barrin, Tolarian Archmage",workerDown),true);
 assert.equal(await isRescuedPortrait("Vhati il-Dal",workerWith([{date:"2026-10-30",commander:"Vhati il-Dal",theme:"One-Toughness Control"}])),true);
 assert.equal(await isRescuedPortrait("Sol Ring",workerDown),false);
 assert.equal(await isRescuedPortrait("",workerDown),false);
 assert.equal(await isRescuedPortrait("a".repeat(200),workerDown),false);
}));

function fakeDb(){
 const runs=[];
 return {runs,prepare(sql){return {bind(...args){return {run:async()=>{runs.push({sql,args});return {}}}}}}};
}
const edit=avatar=>({action:"update_profile",bio:"hi",bioEmoji:"",avatar,focusX:50,focusY:30,focusZoom:2.8});

test("profile edits accept a weekly rescue portrait and refuse anything else",quiet(async()=>{
 const db=fakeDb(),me={id:"p1",avatar:"Commander Mustard"};
 const ok=await socialWrite(db,me,edit("Barrin, Tolarian Archmage"));
 assert.equal(ok.status,200);
 assert.equal(db.runs[0].args[2],"Barrin, Tolarian Archmage");
 const bad=await socialWrite(db,me,edit("Sol Ring"));
 assert.equal(bad.status,400);
 assert.equal(db.runs.length,1);
}));

test("keeping an already saved portrait is always allowed",quiet(async()=>{
 const db=fakeDb(),me={id:"p1",avatar:"Withdrawn Commander"};
 const r=await socialWrite(db,me,edit("Withdrawn Commander"));
 assert.equal(r.status,200);
}));

test("the public portrait list is cacheable only when it is complete",quiet(async()=>{
 const {onRequestGet}=await import("../functions/api/portraits.js");
 const r=await onRequestGet();
 const body=await r.json();
 assert.ok(body.portraits.length>=AVATARS.length+EDITORIAL_EDITIONS.length);
 assert.equal(body.complete,false);
 assert.equal(r.headers.get("Cache-Control"),"no-store");
}));

test("both profile forms use the picker, which loads every rescued commander",async()=>{
 const page=await readFile(new URL("../profile.html",import.meta.url),"utf8");
 const js=await readFile(new URL("../portrait-picker.js",import.meta.url),"utf8");
 const app=await readFile(new URL("../community.js",import.meta.url),"utf8");
 assert.equal((page.match(/data-portrait-picker/g)||[]).length,2);
 assert.doesNotMatch(page,/<select name="avatar"/);
 for(const name of AVATARS)assert.ok(page.includes('value="'+name+'"'),name);
 assert.match(js,/fetch\("\/api\/portraits"/);
 assert.doesNotMatch(js,/innerHTML/);
 assert.doesNotMatch(app,/elements\.avatar\.addEventListener/,"a radio group has no addEventListener");
 assert.match(app,/setupPortraitPicker/);
});
