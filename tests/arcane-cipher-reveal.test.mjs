// A lost (or won) Arcane Cipher / Letter Archive round must reveal the answer.
// Since the sealed dailies began on 2026-12-01 the server sent creature-type
// answers without isCreatureType, and the page crashed on answer.example.
// Run with: node --test tests/arcane-cipher-reveal.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import {onRequestGet,onRequestPost} from "../functions/api/arcane-games.js";
import {buildArcanePuzzle,cipherLetters,chicagoDate} from "../src/arcane-game-data.js";
import {SEALED_DAILY_START,buildSealedDailyPuzzle} from "../src/arcane-daily-seal.js";

const origin="https://deep-cuts-edh.pages.dev";
const client=fs.readFileSync(new URL("../arcane-games.js",import.meta.url),"utf8");

function db(){
 const puzzles=new Map();
 return {prepare(sql){let args=[];return {
  bind(...input){args=input;return this},
  async first(){
   if(sql.includes("INSERT INTO community_limits"))return {attempts:1};
   if(sql.includes("SELECT payload FROM daily_arcane_puzzles"))return puzzles.has(args.join(":"))?{payload:puzzles.get(args.join(":"))}:null;
   return null;
  },
  async all(){return {results:[]}},
  async run(){
   if(sql.includes("INSERT OR IGNORE INTO daily_arcane_puzzles")){const key=args[0]+":"+args[1];if(!puzzles.has(key))puzzles.set(key,args[2])}
   return {meta:{changes:1}};
  }
 }}};
}

// Just enough DOM for arcane-games.js: it builds everything with
// createElement/textContent, so a tiny tree is a faithful stand-in.
class El{
 constructor(tag){this.tagName=String(tag).toUpperCase();this.children=[];this.attrs={};this.dataset={};this.className="";this.hidden=false;this.disabled=false;this.text="";
  this.style={setProperty(){}};this.classList={add:c=>{this.className+=" "+c},contains:c=>this.className.split(/\s+/).includes(c)}}
 append(...items){for(const x of items)this.children.push(x)}
 replaceChildren(...items){this.children=[];this.text="";this.append(...items)}
 set textContent(v){this.text=String(v);this.children=[]}
 get textContent(){return this.text+this.children.map(c=>c.textContent).join("")}
 setAttribute(k,v){this.attrs[k]=String(v)}
 addEventListener(){}
 querySelector(sel){return /^[a-z]+$/.test(sel)?this.find(n=>n!==this&&n.tagName===sel.toUpperCase()):null}
 querySelectorAll(){return []}
 focus(){}
 select(){}
 find(predicate){if(predicate(this))return this;for(const c of this.children){const hit=c.find?.(predicate);if(hit)return hit}return null}
}

async function openPage({path="/games/arcane-cipher.html",storage={}}={}){
 const env={DB:db(),TURNSTILE_SECRET:"test-turnstile"};
 const ids=new Map(),keydown=[],records=[],errors=[];
 const store=new Map(Object.entries(storage));
 const document={
  body:{dataset:{arcaneGame:"cipher"}},readyState:"complete",hidden:false,
  getElementById(id){if(!ids.has(id))ids.set(id,new El("div"));return ids.get(id)},
  createElement:tag=>new El(tag),
  createTextNode:text=>({textContent:String(text)}),
  addEventListener(){}
 };
 const fetch=async(url,opts={})=>{
  const headers={...opts.headers,"CF-Connecting-IP":"198.51.100.7",Origin:origin};
  const request=new Request(url,{method:opts.method||"GET",headers,...(opts.body?{body:opts.body}:{})});
  return (opts.method==="POST"?onRequestPost:onRequestGet)({request,env});
 };
 const context={
  document,fetch,URL,Request,Response,console,crypto:globalThis.crypto,
  location:new URL(origin+path),
  localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)},
  sessionStorage:{getItem:()=>null,setItem(){}},
  navigator:{},matchMedia:()=>({matches:false}),
  setTimeout:()=>0,setInterval:()=>0,
  addEventListener(type,fn){if(type==="keydown")keydown.push(fn)},
  deepCutsChicagoDate:at=>chicagoDate(at),
  DeepCutsArcade:{record:(game,data)=>records.push({game,...data})}
 };
 context.window=context;context.globalThis=context;
 vm.createContext(context);
 vm.runInContext(client,context,{filename:"arcane-games.js"});
 const settle=async()=>{for(let i=0;i<40;i++)await new Promise(r=>setImmediate(r))};
 // The API work is async (WebCrypto, JSON), so wait for the page to go idle.
 const idle=async()=>{
  for(let i=0;i<400;i++){
   await settle();
   if(document.getElementById("arcaneGame").attrs["aria-busy"]==="false")return;
   await new Promise(r=>setTimeout(r,5));
  }
  throw Error("Page never finished its request");
 };
 await idle();
 const press=async key=>{for(const fn of keydown)fn({key,target:{tagName:"BODY"},preventDefault(){}});await idle()};
 return {el:id=>document.getElementById(id),press,records,store,errors};
}

const dailyPuzzle=day=>day>=SEALED_DAILY_START?buildSealedDailyPuzzle("cipher",day,""):buildArcanePuzzle("cipher",day);
const wrongGuesses=(answer,count)=>{
 const letters="ZQXJKVWYFGHPBMUCLDNSTROIAE".split("").filter(x=>!answer.includes(x));
 return Array.from({length:count},(_,i)=>letters[i].repeat(answer.length));
};
const revealHeading=page=>page.el("arcaneGame").find(n=>n.tagName==="H3")?.textContent;
const scryfallLink=page=>page.el("arcaneGame").find(n=>n.tagName==="A"&&/SCRYFALL/.test(n.textContent));

test("Every cipher answer the server reveals has a usable Scryfall link",async()=>{
 const day=chicagoDate(),puzzle=await dailyPuzzle(day);
 assert.ok(String(puzzle.edition).startsWith("sealed-cipher-"),"today should be a sealed daily");
 const answer=cipherLetters(puzzle.word),history=wrongGuesses(answer,6);
 const url=new URL(origin+"/api/arcane-games");
 Object.entries({action:"state",game:"cipher",mode:"daily",seed:0,history:JSON.stringify(history)}).forEach(([k,v])=>url.searchParams.set(k,String(v)));
 const response=await onRequestGet({request:new Request(url,{headers:{"CF-Connecting-IP":"198.51.100.8"}}),env:{DB:db()}});
 const data=await response.json();
 assert.equal(response.status,200,JSON.stringify(data));
 assert.equal(data.finished,true);
 assert.equal(data.won,false);
 assert.equal(data.answer.word,puzzle.word);
 assert.equal(data.answer.isCreatureType,true);
 assert.match(data.answer.scryfall,/^https:\/\/scryfall\.com\/search\?q=t%3Acreature/);
 assert.ok(!("example" in data.answer));
});

test("A guest losing today's Letter Archive on the sixth guess sees the answer",async()=>{
 const day=chicagoDate(),puzzle=await dailyPuzzle(day),answer=cipherLetters(puzzle.word);
 const guesses=wrongGuesses(answer,6);
 const page=await openPage({storage:{["deepcuts:arcane:cipher:"+day]:JSON.stringify(guesses.slice(0,5))}});
 assert.equal(page.el("arcaneProgress").textContent,"GUESS 6 / 6");
 for(const letter of guesses[5])await page.press(letter);
 await page.press("Enter");
 assert.equal(revealHeading(page),puzzle.word);
 assert.match(scryfallLink(page).textContent,new RegExp("BROWSE "+puzzle.word+" CREATURES"));
 assert.equal(page.el("arcaneProgress").textContent,"CASE COMPLETE");
 assert.match(page.el("arcaneMessage").textContent,/Case closed/);
 assert.doesNotMatch(page.el("arcaneMessage").textContent,/toUpperCase|undefined/);
 const last=page.records.at(-1);
 assert.equal(last.finished,true,"the arcade journey records the finished loss");
 assert.equal(last.mode,"daily");
 assert.deepEqual(JSON.parse(page.store.get("deepcuts:arcane:cipher:"+day)),guesses);
});

test("Reopening a lost daily shows the closed case instead of an error",async()=>{
 const day=chicagoDate(),puzzle=await dailyPuzzle(day),answer=cipherLetters(puzzle.word);
 const page=await openPage({storage:{["deepcuts:arcane:cipher:"+day]:JSON.stringify(wrongGuesses(answer,6))}});
 assert.equal(revealHeading(page),puzzle.word);
 assert.equal(page.el("arcaneMessage").textContent,"");
 assert.equal(page.records.at(-1).finished,true);
});

test("Practice losses and wins still reveal the creature type",async()=>{
 const seed=4242,puzzle=buildArcanePuzzle("cipher","practice","practice",seed),answer=cipherLetters(puzzle.word);
 const lost=await openPage({path:"/games/arcane-cipher.html?practice="+seed,storage:{["deepcuts:arcane:cipher:practice:"+seed]:JSON.stringify(wrongGuesses(answer,6))}});
 assert.equal(revealHeading(lost),puzzle.word);
 assert.ok(scryfallLink(lost));
 const won=await openPage({path:"/games/arcane-cipher.html?practice="+seed,storage:{["deepcuts:arcane:cipher:practice:"+seed]:JSON.stringify([answer])}});
 assert.equal(revealHeading(won),puzzle.word);
 assert.match(won.el("arcaneGame").textContent,/CASE CLEARED/);
});
