/* Pod Check: pure logic (no DOM, no network). Compares 2–4 Deck Check reads and says whether
   the table is evenly matched. Builds on bracketCheck and pressureCheck in deck-check-core.js. */
import {BRACKETS,DECK_URL,readPodHash,encodeDeck,decodeDeck} from "./deck-check-core.js";

export const LETTERS=["A","B","C","D"];
export const MIN_DECKS=2,MAX_DECKS=4;

// Where a deck sits: its bracket floor, nudged by how hard it plays inside that bracket.
const NUDGE={light:-.5,typical:0,strong:.5,up:1,top:0};
export function powerOf(bracket,pressure){
 return bracket.floor+(NUDGE[pressure?.level]??0);
}

// One deck slot can hold a pasted list, a public deck link or a Deck Check pod link.
const POD_LINK=/^https?:\/\/(?:www\.)?(?:deepcutsedh\.com|[a-z0-9-]+\.pages\.dev|localhost(?::\d+)?|[a-z0-9.-]+\.test)\/deck-check\/?(#deck=[zt]\.[A-Za-z0-9_-]+)$/i;
export function slotKind(text){
 const t=String(text||"").trim();
 if(!t)return {kind:"empty"};
 const pod=t.match(POD_LINK);
 if(pod){const code=readPodHash(pod[1]);if(code)return {kind:"pod",code}}
 if(DECK_URL.test(t))return {kind:"url",url:t};
 return {kind:"text",text:t};
}

/* The whole table. decks: [{bracket,pressure,...}] in seat order.
   The table plays at the lower middle deck, so a strong outlier is asked to step down
   rather than everyone stepping up. */
export function podRead(decks){
 const seats=decks.map((d,i)=>({i,letter:LETTERS[i],power:powerOf(d.bracket,d.pressure),floor:d.bracket.floor}));
 const sorted=[...seats].sort((a,b)=>a.power-b.power);
 const anchor=sorted[Math.floor((sorted.length-1)/2)];
 const table={power:anchor.power,floor:anchor.floor,name:BRACKETS[anchor.floor].name};
 const powers=seats.map(s=>s.power),spread=Math.max(...powers)-Math.min(...powers);
 const verdict=spread<=.5?"even":spread<=1?"close":"off";
 const notes=[];
 for(const s of seats){
  const d=decks[s.i],gap=s.power-table.power;
  if(Math.abs(gap)<1)continue;
  if(gap>0){
   const step=d.bracket.ladder.find(x=>x.bracket===table.floor);
   const cut=s.floor>table.floor&&step?.cut?.length?step.cut:[];
   const signal=!cut.length?d.pressure?.signals?.[0]?.text||"":"";
   notes.push({seat:s.letter,i:s.i,dir:"up",gap,cut,signal});
  }else if(gap<0)notes.push({seat:s.letter,i:s.i,dir:"down",gap,cut:[],signal:""});
 }
 notes.sort((a,b)=>Math.abs(b.gap)-Math.abs(a.gap));
 return {seats,table,spread,verdict,notes};
}

export const VERDICTS={
 even:{icon:"⚖",label:"Even table"},
 close:{icon:"≈",label:"Close"},
 off:{icon:"⚠",label:"Mismatched"}
};

/* Table link: every list in one hash, packed the same way as a Deck Check pod link. */
export async function encodePod(texts){return encodeDeck(JSON.stringify({v:1,d:texts.slice(0,MAX_DECKS)}))}
export async function decodePod(code){
 const raw=await decodeDeck(code);if(!raw)return null;
 try{
  const o=JSON.parse(raw);
  if(o?.v!==1||!Array.isArray(o.d))return null;
  const d=o.d.filter(t=>typeof t==="string"&&t.trim()).slice(0,MAX_DECKS);
  return d.length?d:null;
 }catch{return null}
}
export const tableHash=code=>"#pod="+code;
export function readTableHash(hash){const m=String(hash||"").match(/^#pod=([zt]\.[A-Za-z0-9_-]+)$/);return m?m[1]:null}

const levelMark={up:" ▲▲",strong:" ▲",light:" ▼",typical:"",top:""};
export function podShareText({decks,read,link}){
 const v=VERDICTS[read.verdict];
 const lines=["Pod check: "+v.icon+" "+v.label+" · table plays at "+read.table.floor+" "+read.table.name];
 decks.forEach((d,i)=>lines.push(LETTERS[i]+" "+(d.commanders.join(" + ")||"Deck")+" · "+d.bracket.floor+" "+d.bracket.name+levelMark[d.pressure?.level||"typical"]+" · 💎 "+d.bracket.gcs.length));
 for(const n of read.notes)if(n.dir==="up"&&n.cut.length)lines.push(n.seat+": cut "+n.cut.slice(0,4).join(", ")+" to play "+read.table.floor);
 lines.push(link||"deepcutsedh.com/deck-check#pod");
 return lines.join("\n");
}
