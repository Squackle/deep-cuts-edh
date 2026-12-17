/* Profile portraits: every commander Deep Cuts has rescued.
 * The four original case files (five commanders, Alena & Gilanra are partners)
 * plus every Weekly Rescue in the published archive (Worker KV merged with the
 * repository editions, the same list /rescues shows). Registration and profile
 * edits accept any name on this list, so a new Friday rescue becomes a portrait
 * option as soon as it is published, with no code change. */
import {AVATARS} from './community-core.js';
import {loadArchive} from './weekly-rescue-archive.js';

const CASE_PATHS={
 "Chainer, Dementia Master":"/reports/chainer-dementia-master",
 "Commander Mustard":"/reports/commander-mustard",
 "Alena, Kessig Trapper":"/reports/alena-and-gilanra",
 "Gilanra, Caller of Wirewood":"/reports/alena-and-gilanra",
 "Ekthi, Contaminator Priest":"/reports/ekthi-contaminator-priest"
};
export const CASE_FILE_PORTRAITS=Object.freeze(AVATARS.map(name=>Object.freeze({name,source:'case',path:CASE_PATHS[name]})));

// Worker report names are external data: plain card names only.
export const validPortraitName=name=>typeof name==='string'&&name===name.trim()&&/^[^\u0000-\u001f\u007f<>"\\]{2,130}$/.test(name);

// Newest Weekly Rescue first, then the original case files (newest first).
export function portraitList(weeklyRows){
 const seen=new Set(),list=[];
 const add=item=>{const key=item.name.toLowerCase();if(seen.has(key))return;seen.add(key);list.push(item)};
 for(const row of Array.isArray(weeklyRows)?weeklyRows:[]){
  if(!validPortraitName(row?.commander))continue;
  add({name:row.commander,source:'weekly',date:row.date,path:'/rescues/'+row.date});
 }
 for(const item of [...CASE_FILE_PORTRAITS].reverse())add({...item});
 return list;
}

// A complete list is reused for a few minutes per isolate, so profile saves and
// the picker do not each read the Weekly Rescue service.
const TTL=5*60*1000;let cached=null;
export async function rescuedPortraits(fetchJson,now=Date.now()){
 if(!fetchJson&&cached&&now-cached.at<TTL)return {portraits:cached.portraits,unavailable:false};
 const {reports,unavailable}=await loadArchive(fetchJson);
 const portraits=portraitList(reports);
 if(!fetchJson&&!unavailable)cached={at:now,portraits};
 return {portraits,unavailable};
}

// Case-file portraits never need a network read; anything else is checked
// against the published archive.
export async function isRescuedPortrait(name,fetchJson){
 if(AVATARS.includes(name))return true;
 if(!validPortraitName(name))return false;
 const {portraits}=await rescuedPortraits(fetchJson);
 return portraits.some(p=>p.name===name);
}
