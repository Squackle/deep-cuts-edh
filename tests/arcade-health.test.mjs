import test from "node:test";
import assert from "node:assert/strict";
import {BOARD_POOL_V3} from "../src/conspiracy-board-v3.js";
import {buildSealedDailyPuzzle,SEALED_DAILY_START} from "../src/arcane-daily-seal.js";
import {buildArcanePuzzle} from "../src/arcane-game-data.js";
import {coldCase} from "../src/daily-games-data.js";
import {pruneArcadeStorage} from "../shared/storage-prune.js";
import {recordGuestWin,readGuestStreak} from "../shared/guest-streak.js";
import {isPrivateAssetPath} from "../src/private-assets.js";
import {stampAssetUrl} from "../src/asset-version.js";
import {chicagoDate} from "../shared/chicago-date.js";

const dayAfter=(day,n)=>new Date(Date.parse(day+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);

test("sealed Conspiracy Board days do not reuse a category inside a cycle",async()=>{
 const titles=BOARD_POOL_V3.map(group=>group[0]);
 assert.equal(new Set(titles).size,titles.length);
 const cards=BOARD_POOL_V3.flatMap(group=>group[2]);
 assert.equal(new Set(cards).size,cards.length);
 assert.ok(BOARD_POOL_V3.length>=40);
 const span=4,cycle=Math.floor(BOARD_POOL_V3.length/span);
 const secret="test-secret";
 const seen=[];
 for(let i=0;i<cycle;i++){
  const puzzle=await buildSealedDailyPuzzle("board",dayAfter(SEALED_DAILY_START,i),secret);
  assert.equal(puzzle.edition,"sealed-board-v3");
  assert.equal(puzzle.groups.length,4);
  assert.equal(new Set(puzzle.tiles).size,16);
  for(const group of puzzle.groups){
   assert.equal(group.cards.length,4);
   assert.equal(seen.includes(group.title),false,group.title+" repeated on day "+i);
   seen.push(group.title);
  }
 }
 assert.equal(new Set(seen).size,cycle*span);
 const again=await buildSealedDailyPuzzle("board",SEALED_DAILY_START,secret);
 const first=await buildSealedDailyPuzzle("board",SEALED_DAILY_START,secret);
 assert.deepEqual(again,first);
 const other=await buildSealedDailyPuzzle("board",SEALED_DAILY_START,"different-secret");
 assert.notDeepEqual(other.groups.map(group=>group.title),first.groups.map(group=>group.title));
 const later=await buildSealedDailyPuzzle("board",dayAfter(SEALED_DAILY_START,cycle),secret);
 assert.notDeepEqual(later.groups[0].cards,first.groups.find(group=>group.title===later.groups[0].title)?.cards);
});

test("today's published arcane daily stays on the pre-seal generator",()=>{
 const board=buildArcanePuzzle("board","2026-11-30");
 const cipher=buildArcanePuzzle("cipher","2026-11-30");
 assert.equal(board.edition,"hand-curated-v2");
 assert.equal(cipher.edition,"creature-types-v3");
 assert.equal(chicagoDate(new Date("2026-11-30T18:00:00Z")),"2026-11-30");
});

test("Cold Case practice answer slots stay near uniform",()=>{
 const slots=Array(12).fill(0);
 for(let seed=1;seed<=3000;seed++){
  const puzzle=coldCase("practice","practice",seed);
  const index=puzzle.choices.indexOf(puzzle.answer.name);
  assert.ok(index>=0);
  slots[index]++;
 }
 for(const count of slots){
  const share=count/3000;
  assert.ok(share>0.06&&share<0.11,slots.join(","));
 }
});

test("storage prune keeps today and unrelated keys",()=>{
 const data=new Map();
 const storage={
  get length(){return data.size},
  key(i){return [...data.keys()][i]},
  getItem(k){return data.has(k)?data.get(k):null},
  setItem(k,v){data.set(k,v)},
  removeItem(k){data.delete(k)}
 };
 storage.setItem("deepcuts:daily:cold:2026-11-01",'{"day":"2026-11-01"}');
 storage.setItem("deepcuts:daily:cold:2026-11-30",'{"day":"2026-11-30"}');
 storage.setItem("deepcuts:arcane:board:practice:99","[]");
 storage.setItem("dc-profile-key","keep");
 storage.setItem("deepcuts:guest-streak:v1:cold",'{"lastDay":"2026-11-30","count":2}');
 const removed=pruneArcadeStorage(storage,"2026-11-30",{now:Date.parse("2026-11-30T18:00:00Z"),keep:["deepcuts:daily:cold:2026-11-30"]});
 assert.ok(removed.includes("deepcuts:daily:cold:2026-11-01"));
 assert.equal(storage.getItem("deepcuts:daily:cold:2026-11-30"),'{"day":"2026-11-30"}');
 assert.equal(storage.getItem("dc-profile-key"),"keep");
 assert.equal(storage.getItem("deepcuts:guest-streak:v1:cold"),'{"lastDay":"2026-11-30","count":2}');
 assert.equal(storage.getItem("deepcuts:arcane:board:practice:99"),"[]");
 const later=pruneArcadeStorage(storage,"2026-12-20",{now:Date.parse("2026-12-20T18:00:00Z")});
 assert.ok(later.includes("deepcuts:arcane:board:practice:99"));
 const streak=recordGuestWin(storage,"cold","2026-11-30");
 assert.equal(streak.count>=1,true);
 assert.equal(readGuestStreak(storage,"cold","2026-11-30").count,streak.count);
});

test("private asset paths 404 while the two browser modules stay public",()=>{
 for(const path of ["/src/arcane-game-data.js","/src/hive-server/leaderboard.js","/AGENTS.md","/README.md","/package.json","/package-lock.json","/docs/TESTING.md"])
  assert.equal(isPrivateAssetPath(path),true,path);
 assert.equal(isPrivateAssetPath("/src/challenge-source-url.js"),false);
 assert.equal(isPrivateAssetPath("/src/studio-rulings-url.mjs"),false);
 assert.equal(isPrivateAssetPath("/games/cold-case.html"),false);
 assert.equal(stampAssetUrl("/daily-games.js","abc"),"/daily-games.js?v=abc");
 assert.equal(stampAssetUrl("https://www.googletagmanager.com/gtag/js?id=G-1","abc"),"https://www.googletagmanager.com/gtag/js?id=G-1");
});
