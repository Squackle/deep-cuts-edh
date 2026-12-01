/* Server-sealed dailies from 2026-12-01 (America/Chicago).
   The selector is an HMAC of the date when ARCANE_DAILY_SECRET is set.
   With no secret, a public fallback still produces one shared puzzle so the
   site keeps working; that fallback is predictable from this repository.
   Already-frozen D1 rows are never rebuilt here. */
import {CIPHER_TYPES} from "./arcane-game-data.js";
import {BOARD_POOL_V3,boardSubset} from "./conspiracy-board-v3.js";
import {shuffleFair} from "./fair-shuffle.js";
export const SEALED_DAILY_START="2026-12-01";
export const PUBLIC_SEAL_FALLBACK="deep-cuts-arcane-public-fallback-v3";
const dayNumber=day=>Math.floor(Date.parse(day+"T00:00:00Z")/86400000);
export async function sealSeed(secret,message){
 const material=typeof secret==="string"&&secret.length?secret:PUBLIC_SEAL_FALLBACK;
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(material),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const bytes=new Uint8Array(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(message)));
 return ((bytes[0]<<24)|(bytes[1]<<16)|(bytes[2]<<8)|bytes[3])>>>0;
}
export async function buildSealedDailyPuzzle(game,day,secret=""){
 if(day<SEALED_DAILY_START)throw new RangeError("Sealed dailies start on "+SEALED_DAILY_START);
 const sealed=typeof secret==="string"&&secret.length>0;
 const offset=dayNumber(day)-dayNumber(SEALED_DAILY_START);
 if(game==="cipher"){
  const catalog=shuffleFair(CIPHER_TYPES,await sealSeed(secret,"arcane-cipher-v4-order"));
  const index=((offset%catalog.length)+catalog.length)%catalog.length;
  const [word,definition]=catalog[index];
  return {word,definition,edition:sealed?"sealed-cipher-v4":"sealed-cipher-v4-public"};
 }
 if(game!=="board")throw new RangeError("Unknown sealed game");
 const order=shuffleFair(BOARD_POOL_V3,await sealSeed(secret,"conspiracy-board-v3-order"));
 const span=4;
 const cycle=Math.floor(order.length/span);
 const slot=((offset%cycle)+cycle)%cycle;
 const appearance=Math.floor(offset/cycle);
 const chosen=order.slice(slot*span,slot*span+span);
 const groups=chosen.map(([title,description,cards])=>({title,description,cards:boardSubset(cards,appearance)}));
 const tiles=shuffleFair(groups.flatMap(group=>group.cards),await sealSeed(secret,"conspiracy-board-v3-tiles:"+day));
 return {groups,tiles,edition:sealed?"sealed-board-v3":"sealed-board-v3-public"};
}
