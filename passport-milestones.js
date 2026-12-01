/* Investigator Passport milestones (issue #64). Pure functions, no storage.
 *
 * VERIFIED milestones are computed on every read from counts the server already
 * stores for the signed-in profile (daily runs, decks, challenge entries,
 * visible findings, playtests). Nothing is written, so refreshes, extra tabs or
 * replays cannot award anything twice, and nothing retroactive is invented: a
 * tier is reached exactly when the stored count reaches it.
 *
 * DEVICE milestones read only this browser's local data and are always labeled
 * as unverified. They are never sent to the server.
 */
export const VERIFIED_TRACKS=Object.freeze([
 {id:"solver",title:"Case Solver",unit:"daily puzzles solved",describe:"Solve signed-in daily Arcade puzzles (Cold Case, Obscurity Ladder, Arcane Cipher, Conspiracy Board).",tiers:[1,10,25,50,100],source:"won",first:"first_won",link:"/games"},
 {id:"regular",title:"Field Regular",unit:"daily puzzles finished",describe:"Finish signed-in daily puzzles, solved or not.",tiers:[1,7,30,100],source:"completed",first:"first_completed",link:"/games"},
 {id:"brewer",title:"Deck Brewer",unit:"published decks",describe:"Publish Commander decks to the Community deck gallery.",tiers:[1,3,10],source:"publishedDecks",link:"/community#decks"},
 {id:"rescuer",title:"Rescue Entrant",unit:"challenge entries",describe:"Enter a published deck in a Rescue Challenge.",tiers:[1,3,10],source:"challengeEntries",link:"/community#challenge"},
 {id:"researcher",title:"Field Researcher",unit:"public findings",describe:"Post visible findings and discussion on cases and decks.",tiers:[1,10,50],source:"visibleContributions",link:"/community"},
 {id:"playtester",title:"Playtest Investigator",unit:"playtest logs",describe:"Log playtest games for a commander.",tiers:[3,10,25],source:"playtests",link:"/community#lab"}
]);
export const TIER_NAMES=["Bronze","Silver","Gold","Platinum","Legend"];

const safeCount=v=>{const n=Number(v);return Number.isSafeInteger(n)&&n>=0?n:null};

// SQLite epoch seconds (games) or "YYYY-MM-DD HH:MM:SS" UTC text (community).
export function recordDate(value){
 if(value==null||value==="")return null;
 if(value instanceof Date)return Number.isFinite(value.getTime())?value:null;
 if(typeof value==="number"||/^\d+$/.test(String(value))){
  const n=Number(value);const d=new Date(n>1e11?n:n*1000);
  return Number.isFinite(d.getTime())&&n>0?d:null;
 }
 const m=/^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(String(value));
 if(!m)return null;
 const d=new Date(m[1]+"T"+m[2]+"Z");
 return Number.isFinite(d.getTime())?d:null;
}

export function trackProgress(track,count,firstAt){
 const n=safeCount(count);
 if(n===null)return null;
 const reached=track.tiers.filter(t=>n>=t).length;
 const next=track.tiers[reached]??null;
 const floor=reached?track.tiers[reached-1]:0;
 return {
  id:track.id,title:track.title,description:track.describe,unit:track.unit,link:track.link,count:n,
  tier:reached?TIER_NAMES[reached-1]:null,tierIndex:reached,tiers:track.tiers.length,
  next,remaining:next===null?0:next-n,
  percent:next===null?100:Math.round(100*(n-floor)/(next-floor)),
  // Only the FIRST tier has a provable date (the first stored record).
  earnedAt:reached?recordDate(firstAt):null
 };
}

/* passport = /api/community?action=passport response. Returns null when the
 * response is not a verified record set, so the UI shows "unavailable", never 0. */
export function verifiedMilestones(passport){
 if(passport?.verifiedSource!==true||!Array.isArray(passport.games?.daily)||!Array.isArray(passport.games?.arcane))return null;
 const rows=[...passport.games.daily,...passport.games.arcane];
 const games={completed:0,won:0,first_completed:null,first_won:null};
 for(const r of rows){
  const c=safeCount(r?.completed),w=safeCount(r?.won);
  if(c===null||w===null||w>c)return null;
  games.completed+=c;games.won+=w;
  for(const k of ["first_completed","first_won"]){
   const d=recordDate(r?.[k]);
   if(d&&(!games[k]||d<games[k]))games[k]=d;
  }
 }
 const c=passport.community||{},f=passport.firsts||{};
 const out=[];
 for(const t of VERIFIED_TRACKS){
  const value=t.source in games?games[t.source]:c[t.source];
  const first=t.first?games[t.first]:f[t.source];
  const p=trackProgress(t,value,first);
  if(!p)return null;
  out.push(p);
 }
 return out;
}

/* Device-only exploration, read defensively from this browser's storage. */
export function deviceMilestones(storage){
 const read=key=>{try{return JSON.parse(storage?.getItem(key)||"null")}catch{return null}};
 const journey=read("deepcuts:arcade-journey:v1");
 const results=Array.isArray(journey?.results)?journey.results:[];
 const practice=results.filter(x=>x&&x.mode==="practice").length;
 const brews=read("deepcuts-saved-brews-v1");
 const collection=read("deepcuts-collection-v1");
 const owned=collection&&typeof collection==="object"&&!Array.isArray(collection)?Object.keys(collection).length:0;
 return [
  {id:"practice",title:"Practice cases on this device",count:Math.min(practice,80),link:"/games"},
  {id:"brews",title:"Saved Workshop brews on this device",count:Array.isArray(brews)?Math.min(brews.length,12):0,link:"/deck"},
  {id:"collection",title:"Cards in this device's Workshop collection",count:Math.min(owned,100000),link:"/deck"}
 ];
}
