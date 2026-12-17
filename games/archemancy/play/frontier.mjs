// Endless Frontier: the endless mode after the campaign. It opens once the Ember Wastes (the last region) has been won,
// and plays an Endless Siege with your campaign deck, relics, boons and lands. Every 5th wave cleared pays campaign
// Treasure, and the best wave reached on each battlefield is kept in the profile (profile.frontier).
import {mapStars} from "./progress.mjs";

export const FRONTIER_MAP="caldera"; // winning this region's Gauntlet opens the Frontier
export const PAY_EVERY=5;
// Treasure for clearing wave w: 1 at wave 5, 2 at waves 10-15, 3 from wave 20 on.
export const payFor=w=>Number.isInteger(w)&&w>0&&w%PAY_EVERY===0?Math.min(3,Math.floor(w/10)+1):0;
export const isOpen=p=>mapStars(p,FRONTIER_MAP)>0;
export const best=(p,map)=>p.frontier?.[map]||0;
// Returns true when wave beats the saved best for that map.
export function recordBest(p,map,wave){if(!/^[a-z]+$/.test(map)||!Number.isInteger(wave)||wave<=best(p,map))return false;p.frontier={...(p.frontier||{}),[map]:wave};return true;}
export function sanitize(raw){const out={};if(raw&&typeof raw==="object")for(const [k,v] of Object.entries(raw))if(/^[a-z]+$/.test(k)&&Number.isInteger(v)&&v>0)out[k]=Math.min(v,1e4);return out;}
// Treasure owed for newly cleared waves, given the highest wave already paid. Returns {gold, paidTo}.
// bonus: extra Treasure on each paying wave (one per active omen).
export function payout(cleared,paidTo=0,bonus=0){let gold=0,top=paidTo;for(const w of cleared)if(Number.isInteger(w)&&w>top){const g=payFor(w);gold+=g?g+bonus:0;top=w;}return {gold,paidTo:top};}
