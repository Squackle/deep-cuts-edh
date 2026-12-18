// Shared daily-game kit: puzzle numbers, spoiler-free share text and the
// device-only stats behind the results sheet. Also checks that Conspiracy
// Board only sends its per-guess color grid once the board is over.
// Run with: node --test tests/daily-kit.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {buildArcanePuzzle} from "../src/arcane-game-data.js";
import {onRequestGet} from "../functions/api/arcane-games.js";
import {db,origin} from "./helpers/arcane-page.mjs";

function loadKit(){
 const store=new Map();
 const localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 const context={localStorage,location:{host:"deep-cuts-edh.pages.dev"},Date,JSON,Math,Number,String,Object,Array,setInterval,clearInterval};
 context.globalThis=context;
 vm.runInNewContext(fs.readFileSync(new URL("../daily-kit.js",import.meta.url),"utf8"),context);
 return {kit:context.DeepCutsDaily,store,context};
}

test("Puzzle numbers count from the Arcade's first daily",()=>{
 const {kit}=loadKit();
 assert.equal(kit.number("2026-10-13"),1);
 assert.equal(kit.number("2026-12-18"),67);
 assert.equal(kit.number("practice"),0);
});

test("Share text names the puzzle, shows only colored rows and a short link",()=>{
 const {kit}=loadKit();
 assert.equal(kit.shareText({game:"board",day:"2026-12-18",score:"4/4",rows:["🟨🟨🟩🟨","🟩🟩🟩🟩"]}),
  "Conspiracy Board #67 4/4\n🟨🟨🟩🟨\n🟩🟩🟩🟩\ndeep-cuts-edh.pages.dev/games/conspiracy-board");
 const practice=kit.shareText({game:"cold",day:"practice",practice:true,score:"X/5",rows:["⬛⬛⬛⬛⬛"]});
 assert.match(practice,/^Cold Case practice X\/5\n/);
 assert.doesNotMatch(practice,/https:|\.html/);
 assert.match(kit.shareText({game:"cipher",day:"2026-12-18",endless:true,score:"3/6"}),/^Arcane Cipher ∞ 3\/6\n/);
});

test("Stats keep the first result per day and summarize wins and the chart",()=>{
 const {kit,context}=loadKit();
 context.deepCutsReadGuestStreak=()=>({count:2,lastDay:"2026-12-18"});
 kit.recordResult("cipher","2026-12-16",{won:false,bucket:6});
 kit.recordResult("cipher","2026-12-17",{won:true,bucket:2});
 kit.recordResult("cipher","2026-12-18",{won:true,bucket:3});
 kit.recordResult("cipher","2026-12-18",{won:false,bucket:6}); // a reload can't rewrite today
 kit.recordResult("cipher","not-a-day",{won:true,bucket:0});
 const s=kit.summarize("cipher","2026-12-18",7);
 assert.equal(s.played,3);
 assert.equal(s.wins,2);
 assert.equal(s.winPct,67);
 assert.deepEqual([...s.dist],[0,0,1,1,0,0,1]);
 assert.equal(s.streak,2);
 assert.equal(s.best,2);
 assert.deepEqual([...s.today],[1,3]);
});

test("Countdown reads as hh:mm:ss",()=>{
 const {kit}=loadKit();
 assert.equal(kit.clock(3723000),"01:02:03");
 assert.equal(kit.clock(0),"00:00:00");
});

async function boardState(seed,history){
 const url=new URL(origin+"/api/arcane-games");
 for(const [k,v] of Object.entries({action:"state",game:"board",mode:"practice",seed,history:JSON.stringify(history)}))url.searchParams.set(k,String(v));
 const response=await onRequestGet({request:new Request(url,{headers:{"CF-Connecting-IP":"198.51.100.9"}}),env:{DB:db()}});
 assert.equal(response.status,200);
 return response.json();
}

test("Conspiracy Board sends its color grid only after the board ends",async()=>{
 const seed=7,puzzle=buildArcanePuzzle("board","practice","practice",seed);
 const g=puzzle.groups.map(x=>x.cards);
 const mixed=i=>g.map(cards=>cards[i]);
 const late=[g[0][2],g[0][3],g[1][2],g[3][2]];
 const mid=await boardState(seed,[mixed(0),g[2]]);
 assert.equal(mid.finished,false);
 assert.ok(!("grid" in mid),"mid-game colors would leak the groups");
 assert.equal(mid.solved[0].group,2);
 const over=await boardState(seed,[mixed(0),mixed(1),g[2],late,[g[0][0],g[1][0],g[1][1],g[3][0]]]);
 assert.equal(over.finished,true);
 assert.deepEqual(over.grid,[[0,1,2,3],[0,1,2,3],[2,2,2,2],[0,0,1,3],[0,1,1,3]]);
});
