// Runs the real arcane-games.js page script against the real API handler in a
// small fake DOM (the script only uses createElement/textContent), so tests can
// play Arcane Cipher rounds without a browser.
import fs from "node:fs";
import vm from "node:vm";
import {onRequestGet,onRequestPost} from "../../functions/api/arcane-games.js";
import {chicagoDate} from "../../src/arcane-game-data.js";

export const origin="https://deep-cuts-edh.pages.dev";
const client=fs.readFileSync(new URL("../../arcane-games.js",import.meta.url),"utf8");

export function db(){
 const puzzles=new Map(),limits=[];
 return {limits,prepare(sql){let args=[];return {
  bind(...input){args=input;return this},
  async first(){
   if(sql.includes("INSERT INTO community_limits")){limits.push({action:args[2],max:args[3]});return {attempts:1}}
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
 addEventListener(type,fn){(this.listeners||=new Map()).set(type,[...(this.listeners.get(type)||[]),fn])}
 click(){for(const fn of this.listeners?.get("click")||[])fn({preventDefault(){}})}
 querySelector(sel){return /^[a-z]+$/.test(sel)?this.find(n=>n!==this&&n.tagName===sel.toUpperCase()):null}
 querySelectorAll(){return []}
 focus(){}
 select(){}
 find(predicate){if(predicate(this))return this;for(const c of this.children){const hit=c.find?.(predicate);if(hit)return hit}return null}
}

export async function openPage({path="/games/arcane-cipher.html",storage={}}={}){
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
 const find=predicate=>[...ids.values()].map(el=>el.find(predicate)).find(Boolean)||null;
 const type=async word=>{for(const letter of word)await press(letter);await press("Enter")};
 return {el:id=>document.getElementById(id),press,type,idle,find,records,store,errors,env};
}

export const revealHeading=page=>page.el("arcaneGame").find(n=>n.tagName==="H3")?.textContent;
export const scryfallLink=page=>page.el("arcaneGame").find(n=>n.tagName==="A"&&/scryfall/i.test(n.textContent));
export const wrongGuesses=(answer,count)=>{
 const letters="ZQXJKVWYFGHPBMUCLDNSTROIAE".split("").filter(x=>!answer.includes(x));
 return Array.from({length:count},(_,i)=>letters[i].repeat(answer.length));
};
