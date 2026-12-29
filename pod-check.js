/* Pod Check on the Deck Check page: 2–4 decks side by side and whether the table is matched.
   Same card data (Scryfall) and combo flags (Commander Spellbook via /api/external) as Deck Check. */
import {parseDeckText,interpretImport,key,canCommand,bracketCheck,pressureCheck,healthCheck,readSpellbook,winLines,canonicalText,encodeDeck,decodeDeck,podHash,BRACKETS} from "./deck-check-core.js";
import {LETTERS,MIN_DECKS,MAX_DECKS,slotKind,podRead,VERDICTS,encodePod,decodePod,tableHash,readTableHash,podShareText} from "./pod-check-core.js";
import {GAME_CHANGERS_SOURCE} from "./game-changers.js";
import {requestJson} from "./tool-request.js";

const $=id=>document.getElementById(id);
const mk=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined&&text!==null)e.textContent=String(text);return e};
const STORE="deepcuts-podcheck-v1";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const front=n=>String(n||"").split(" // ")[0];
const say=t=>{$("pcStatus").textContent=t};
let run=0,decks=[],fromLink=false;

/* ---------- Mode ---------- */
function setMode(pod,{focus=false}={}){
 document.body.classList.toggle("pod-mode",pod);
 $("dcModeDeck").setAttribute("aria-pressed",String(!pod));
 $("dcModePod").setAttribute("aria-pressed",String(pod));
 if(pod&&!location.hash.startsWith("#pod"))history.replaceState(null,"",location.pathname+"#pod");
 if(!pod&&location.hash.startsWith("#pod"))history.replaceState(null,"",location.pathname);
 if(pod&&focus)$("pcIn0")?.focus();
}
$("dcModeDeck").addEventListener("click",()=>setMode(false));
$("dcModePod").addEventListener("click",()=>setMode(true,{focus:true}));

/* ---------- Slots ---------- */
const slots=()=>[...document.querySelectorAll("#pcSlots textarea")];
function addSlot(value=""){
 const n=slots().length;if(n>=MAX_DECKS)return null;
 const box=mk("div","pc-slot");
 const label=mk("label","pc-letter",LETTERS[n]);label.htmlFor="pcIn"+n;label.title="Deck "+LETTERS[n];
 const ta=mk("textarea");ta.id="pcIn"+n;ta.rows=5;ta.maxLength=20000;ta.spellcheck=false;ta.autocomplete="off";
 ta.placeholder="Deck "+LETTERS[n]+": paste a list, or a Moxfield, Archidekt or Deck Check link";
 ta.setAttribute("aria-label","Deck "+LETTERS[n]);ta.value=value;
 box.append(label,ta);
 if(n>=MIN_DECKS){
  const x=mk("button","dc-link pc-x","✕");x.type="button";x.setAttribute("aria-label","Remove deck "+LETTERS[n]);
  x.addEventListener("click",()=>{box.remove();relabel()});box.append(x);
 }
 $("pcSlots").append(box);relabel();
 return ta;
}
function relabel(){
 slots().forEach((ta,i)=>{ta.id="pcIn"+i;const l=ta.previousElementSibling;l.textContent=LETTERS[i];l.className="pc-letter pc-seat-"+i;l.htmlFor=ta.id;ta.setAttribute("aria-label","Deck "+LETTERS[i]);
  ta.placeholder="Deck "+LETTERS[i]+": paste a list, or a Moxfield, Archidekt or Deck Check link";
  const x=ta.parentElement.querySelector(".pc-x");if(x)x.setAttribute("aria-label","Remove deck "+LETTERS[i])});
 $("pcAdd").hidden=slots().length>=MAX_DECKS;
}
function fillSlots(texts){
 $("pcSlots").replaceChildren();
 const n=Math.max(MIN_DECKS,Math.min(MAX_DECKS,texts.length));
 for(let i=0;i<n;i++)addSlot(texts[i]||"");
}
$("pcAdd").addEventListener("click",()=>addSlot()?.focus());
$("pcClear").addEventListener("click",()=>{
 fillSlots([]);run++;decks=[];$("pcResults").hidden=true;say("");
 try{localStorage.removeItem(STORE)}catch{}
 history.replaceState(null,"",location.pathname+"#pod");$("pcIn0").focus();
});

/* ---------- Scryfall ---------- */
const cache=new Map();
async function fetchCards(names){
 const want=[...new Set(names.map(n=>n.trim()).filter(Boolean))].filter(n=>!cache.has(key(n))&&!cache.has(key(front(n))));
 for(let i=0;i<want.length;i+=75){
  if(i)await sleep(120); // Scryfall asks for 50–100 ms between requests.
  const res=await fetch("https://api.scryfall.com/cards/collection",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({identifiers:want.slice(i,i+75).map(name=>({name}))})});
  if(!res.ok)throw Error(res.status===429?"Scryfall is busy. Wait a minute and try again.":"Card lookup failed ("+res.status+").");
  const json=await res.json();
  for(const c of json.data||[]){cache.set(key(c.name),c);cache.set(key(front(c.name)),c)}
 }
}
const card=n=>cache.get(key(n))||cache.get(key(front(n)))||null;
const thumb=c=>{const u=c?.image_uris||c?.card_faces?.find(f=>f.image_uris)?.image_uris;const s=u?.small;return typeof s==="string"&&/^https:\/\/cards\.scryfall\.io\//.test(s)?s:""};

/* ---------- Check ---------- */
async function readSlot(text){
 const s=slotKind(text);
 if(s.kind==="pod"){const t=await decodeDeck(s.code);if(!t)throw Error("That Deck Check link is damaged.");return parseDeckText(t)}
 if(s.kind==="url"){
  const data=await requestJson("/api/external",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"import",url:s.url}),timeoutMs:24000});
  return interpretImport(data);
 }
 return parseDeckText(s.text);
}
function entriesOf(d,withCommanders){
 const rows=d.parsed.cards.filter(c=>!d.commanders.some(n=>key(n)===key(c.name)||key(front(n))===key(c.name))).map(c=>({name:card(c.name)?.name||c.name,qty:c.qty,card:card(c.name)}));
 return withCommanders?[...d.commanders.map(n=>({name:n,qty:1,card:card(n)})),...rows]:rows;
}
const combos=new Map();
async function loadSpellbook(d){
 d.spellbook=null;if(!d.commanders.length)return;
 const cards=entriesOf(d,false).map(e=>({name:e.name,qty:e.qty}));
 const id=canonicalText(d.commanders,cards);
 if(combos.has(id)){d.spellbook=combos.get(id);return}
 try{
  const data=await requestJson("/api/external",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"combos",deck:{commanders:d.commanders,cards}}),timeoutMs:24000});
  d.spellbook=readSpellbook(data);combos.set(id,d.spellbook);
 }catch{d.spellbook=null}
}
function score(d){
 const all=entriesOf(d,true);
 d.bracket=bracketCheck(all,d.spellbook||{});
 d.pressure=pressureCheck(all,d.bracket,d.spellbook||{});
 d.health=healthCheck(all,d.commanders.map(card));
}

$("pcForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const id=++run,texts=slots().map(t=>t.value.trim());
 const filled=texts.map((t,i)=>({t,i})).filter(x=>x.t);
 if(filled.length<MIN_DECKS){say("Add at least two decks.");return}
 const shared=fromLink;fromLink=false;
 if(!shared)try{localStorage.setItem(STORE,JSON.stringify(texts).slice(0,80000))}catch{}
 $("pcCheck").disabled=true;$("pcResults").hidden=true;
 try{
  say("Reading "+filled.length+" decks…");
  const read=await Promise.all(filled.map(async({t,i})=>{
   try{
    const parsed=await readSlot(t);
    const total=parsed.cards.reduce((n,c)=>n+c.qty,0)+parsed.commanders.length;
    if(total<20)throw Error("Only "+total+" cards. Paste all 100.");
    return {slot:i,parsed};
   }catch(err){return {slot:i,error:err?.message||"Couldn't read this deck."}}
  }));
  if(id!==run)return;
  const ok=read.filter(r=>!r.error);
  const names=ok.flatMap(r=>[...r.parsed.commanders,...r.parsed.cards.map(c=>c.name)]);
  say("Looking up "+new Set(names.map(key)).size+" cards…");
  await fetchCards(names);
  if(id!==run)return;
  decks=read.map(r=>{
   if(r.error)return r;
   let commanders=r.parsed.commanders.filter(n=>card(n));
   if(!commanders.length&&r.parsed.trailing.length&&r.parsed.trailing.every(n=>canCommand(card(n))))commanders=r.parsed.trailing;
   return {slot:r.slot,parsed:r.parsed,commanders:commanders.map(n=>card(n).name),spellbook:null};
  });
  const good=decks.filter(d=>!d.error);
  for(const [n,d] of good.entries()){
   if(!d.commanders.length)continue;
   say("Checking combos "+(n+1)+"/"+good.length+"…");
   await loadSpellbook(d);
   if(id!==run)return;
  }
  for(const d of good)score(d);
  render();
  const miss=good.filter(d=>d.commanders.length&&!d.spellbook).length;
  say(good.length<MIN_DECKS?"Fix the decks marked ✕ to compare.":miss?"Done. Combo check unavailable for "+miss+(miss>1?" decks":" deck")+", so two-card combos weren't counted.":"Done.");
 }catch(err){if(id===run)say(err?.message||"Something went wrong. Try again.")}
 finally{if(id===run)$("pcCheck").disabled=false}
});

/* ---------- Render ---------- */
const MARK={up:"▲▲",strong:"▲",light:"▼",typical:"",top:""};
function render(){
 const root=$("pcResults");root.replaceChildren();root.hidden=false;
 const good=decks.filter(d=>!d.error);
 if(good.length>=MIN_DECKS){
  const read=podRead(good);
  root.append(verdictBlock(read),scale(read,good));
  if(read.notes.length)root.append(notesList(read,good));
 }
 root.append(grid());
 if(good.length>=MIN_DECKS)root.append(actions());
 const fine=mk("p","dc-fine","Brackets follow Wizards' rules; the ▲ ▼ inside a bracket is an estimate from tutors, combos, fast mana and curve. Talk it over before you shuffle. ");
 const a=mk("a",null,"Rules, Dec 14 2026");a.href=GAME_CHANGERS_SOURCE;a.target="_blank";a.rel="noopener noreferrer";fine.append(a);
 root.append(fine);
 root.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});
}
const seatOf=d=>LETTERS[d.slot];
function verdictBlock(read){
 const v=VERDICTS[read.verdict],box=mk("div","pc-verdict pc-"+read.verdict);
 const icon=mk("div","pc-verdict-icon",v.icon);icon.setAttribute("aria-hidden","true");
 const text=mk("div");
 text.append(mk("h2",null,v.label),mk("p","dc-muted","Table plays at "+read.table.floor+" "+read.table.name+(read.verdict==="close"?" · within one step":"")));
 box.append(icon,text);return box;
}
// Bracket line 2–5 with a dot per deck where it plays.
function scale(read,good){
 const box=mk("div","pc-scale");box.setAttribute("role","img");
 box.setAttribute("aria-label",good.map((d,i)=>seatOf(d)+" at "+read.seats[i].power).join(", "));
 const track=mk("div","pc-track");
 for(let b=2;b<=5;b++){const t=mk("span","pc-tick",b);t.style.left=((b-2)/3*100)+"%";t.title=BRACKETS[b].name;track.append(t)}
 const used={};
 read.seats.forEach((s,i)=>{
  const p=Math.max(2,Math.min(5,s.power)),row=used[p]=(used[p]||0)+1;
  const dot=mk("span","pc-dot pc-seat-"+good[i].slot,seatOf(good[i]));
  dot.style.left=((p-2)/3*100)+"%";dot.style.setProperty("--row",row-1);
  dot.title=(good[i].commanders.join(" + ")||"Deck")+" · "+good[i].pressure.label;
  track.append(dot);
 });
 box.append(track);return box;
}
function notesList(read,good){
 const ul=mk("ul","pc-notes");
 for(const n of read.notes){
  const d=good[n.i],li=mk("li","pc-note-"+n.dir);
  li.append(mk("span","pc-letter pc-seat-"+d.slot,seatOf(d)));
  let text;
  if(n.dir==="down")text="▼ Below the table ("+d.bracket.floor+" "+d.bracket.name+"). Expect it to fall behind.";
  else if(n.cut.length)text="▲ Cut "+n.cut.slice(0,4).join(", ")+(n.cut.length>4?" +"+(n.cut.length-4):"")+" to play "+read.table.floor+".";
  else text="▲ "+d.pressure.label+". "+(n.signal||"");
  li.append(mk("span",null,text.trim()));ul.append(li);
 }
 return ul;
}
const ROWS=[
 ["#","Bracket",d=>d.bracket.floor,"hi"],
 ["💎","Game Changers",d=>d.bracket.gcs.length,"hi"],
 ["⚡","Fast mana",d=>d.bracket.fast.length,"hi"],
 ["🔗","Win combos",d=>d.spellbook?.combosChecked?winLines(d.spellbook).length:null,"hi"],
 ["🔍","Tutors",d=>d.pressure.tutors.length+(d.bracket.byCategory.tutors?.length||0),"hi"],
 ["⏩","Extra turns",d=>d.bracket.extraTurnCards.length,"hi"],
 ["⌀","Avg mana value",d=>d.health.metrics.avgMV,"lo"],
 ["🎯","Removal and counters",d=>d.health.metrics.interaction,"hi"],
 ["🏚","Land denial",d=>d.bracket.mld.length,"hi"]
];
function grid(){
 const g=mk("div","pc-grid");g.style.setProperty("--n",decks.length);
 g.append(mk("span","pc-corner"));
 for(const d of decks)g.append(head(d));
 for(const [icon,label,get,best] of ROWS){
  const cell=mk("span","pc-rowhead",icon);cell.title=label;cell.setAttribute("aria-label",label);g.append(cell);
  const vals=decks.map(d=>d.error||!d.bracket?null:get(d));
  const nums=vals.filter(v=>typeof v==="number");
  const top=nums.length>1?(best==="lo"?Math.min(...nums):Math.max(...nums)):null;
  const lone=top!=null&&nums.filter(v=>v===top).length===1&&(best==="lo"||top>0);
  vals.forEach((v,i)=>{
   const d=decks[i];
   let text=v==null?(d.error||!d.bracket?"":"?"):icon==="⌀"?v.toFixed(2):icon==="🏚"?(v?"Yes":"—"):String(v);
   const c=mk("span","pc-cell"+(lone&&v===top?" pc-top":""),text);
   if(icon==="#"&&d.pressure&&MARK[d.pressure.level]){c.append(mk("small","pc-lvl pc-lvl-"+d.pressure.level,MARK[d.pressure.level]));c.title=d.pressure.label}
   c.setAttribute("aria-label",(d.error?"":seatOf(d)+" ")+label+": "+(text||"—"));
   g.append(c);
  });
 }
 g.append(mk("span","pc-corner"));
 for(const d of decks){
  const c=mk("span","pc-cell pc-open");
  if(!d.error&&d.bracket){const a=mk("a",null,"Full check ↗");a.target="_blank";a.rel="noopener";a.href="/deck-check";
   encodeDeck(canonicalText(d.commanders,entriesOf(d,false).map(e=>({name:e.name,qty:e.qty})))).then(code=>{a.href="/deck-check"+podHash(code)});c.append(a)}
  g.append(c);
 }
 return g;
}
function head(d){
 const h=mk("div","pc-head");
 h.append(mk("span","pc-letter pc-seat-"+d.slot,LETTERS[d.slot]));
 if(d.error){h.classList.add("pc-bad");h.append(mk("span","pc-err","✕ "+d.error));return h}
 if(d.commanders.length){
  const img=thumb(card(d.commanders[0]));
  if(img){const im=mk("img");im.src=img;im.alt="";im.width=36;im.height=50;im.loading="lazy";h.append(im)}
  h.append(mk("strong","pc-name",d.commanders.join(" + ")));
 }else{
  h.append(mk("span","pc-ask","Commander?"));
  const options=d.parsed.cards.map(c=>card(c.name)).filter(c=>c&&canCommand(c)).slice(0,4);
  for(const c of options){
   const b=mk("button","dc-chip",c.name);b.type="button";
   b.addEventListener("click",async()=>{d.commanders=[c.name];const id=run;say("Checking combos…");await loadSpellbook(d);if(id!==run)return;score(d);render();say("Done.")});
   h.append(b);
  }
 }
 return h;
}
function actions(){
 const row=mk("div","dc-actions");
 const link=mk("button","dc-btn","Copy table link");link.type="button";link.title="A link that opens this pod check for everyone at the table";
 link.addEventListener("click",()=>copy(link,tableLink,"Copy table link"));
 const text=mk("button","dc-btn dc-btn-quiet","Copy text");text.type="button";
 text.addEventListener("click",()=>copy(text,async()=>{const good=decks.filter(d=>!d.error);return podShareText({decks:good,read:podRead(good),link:await tableLink().catch(()=>null)})},"Copy text"));
 row.append(link,text);return row;
}
async function copy(btn,get,label){
 try{await navigator.clipboard.writeText(await get());btn.textContent="Copied"}catch{btn.textContent="Copy failed"}
 setTimeout(()=>btn.textContent=label,1800);
}
async function tableLink(){
 const texts=decks.filter(d=>!d.error).map(d=>canonicalText(d.commanders,entriesOf(d,false).map(e=>({name:e.name,qty:e.qty}))));
 return location.origin+"/deck-check"+tableHash(await encodePod(texts));
}

/* ---------- From a single Deck Check ---------- */
// Deck Check's "Pod check" button hands its list over; it lands in the first empty seat.
addEventListener("deckcheck:pod",e=>{
 const text=String(e.detail?.text||"");
 setMode(true);
 if(!slots().length)fillSlots([]);
 if(text&&!slots().some(t=>t.value.trim()===text)){
  const empty=slots().find(t=>!t.value.trim())||addSlot();
  if(empty)empty.value=text;
 }
 (slots().find(t=>!t.value.trim())||$("pcCheck")).focus();
 $("pcSlots").scrollIntoView({behavior:"auto",block:"nearest"});
});

/* ---------- Start ---------- */
async function openTable(){
 const code=readTableHash(location.hash);
 if(!code){if(location.hash==="#pod")setMode(true);return}
 setMode(true);
 const texts=await decodePod(code);
 if(!texts){say("That table link is damaged. Ask for a new one.");return}
 fillSlots(texts);fromLink=true;$("pcForm").requestSubmit();
}
(function start(){
 let saved=[];try{saved=JSON.parse(localStorage.getItem(STORE)||"[]");if(!Array.isArray(saved))saved=[]}catch{saved=[]}
 fillSlots(saved.filter(t=>typeof t==="string"));
 openTable();
 addEventListener("hashchange",()=>{if(location.hash.startsWith("#pod"))openTable();else if(location.hash.startsWith("#deck="))setMode(false)});
})();
