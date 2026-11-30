/* Drop aged anonymous daily/practice keys. Never touches the current puzzle,
   guest-streak records, profile keys, or unrelated site storage. */
import {shiftChicagoDate} from "./chicago-date.js";
const INDEX="deepcuts:storage-seen:v1";
const MAX_AGE=14*86400000;
function keysOf(storage){
 const keys=[];
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i);
  if(key)keys.push(key);
 }
 return keys;
}
export function pruneArcadeStorage(storage,today,options={}){
 if(!storage||typeof storage.getItem!=="function"||!/^\d{4}-\d{2}-\d{2}$/.test(today||""))return [];
 const keep=new Set(options.keep||[]);
 const now=Number.isFinite(options.now)?options.now:Date.now();
 const cutoff=shiftChicagoDate(today,-14);
 let seen={};
 try{const parsed=JSON.parse(storage.getItem(INDEX)||"{}");if(parsed&&typeof parsed==="object")seen=parsed}catch{seen={}}
 const removed=[];
 for(const key of keysOf(storage)){
  if(key===INDEX||keep.has(key))continue;
  if(!key.startsWith("deepcuts:daily:")&&!key.startsWith("deepcuts:arcane:"))continue;
  if(key.startsWith("deepcuts:guest-streak:"))continue;
  const dates=key.match(/\d{4}-\d{2}-\d{2}/g);
  if(dates){
   const day=dates[dates.length-1];
   if(day!==today&&day<cutoff){storage.removeItem(key);delete seen[key];removed.push(key)}
   continue;
  }
  if(!Number.isFinite(seen[key]))seen[key]=now;
  else if(now-seen[key]>MAX_AGE){storage.removeItem(key);delete seen[key];removed.push(key)}
 }
 for(const key of Object.keys(seen))if(!keysOf(storage).includes(key))delete seen[key];
 try{storage.setItem(INDEX,JSON.stringify(seen))}catch{}
 return removed;
}
