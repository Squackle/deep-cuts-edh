/* Supporter extras for Deck Check: saved checks, version compare and land odds.
   Pure helpers (no DOM) so they can be tested in Node. Saved checks live in this
   browser's localStorage only; nothing is uploaded. */
export const VAULT_KEY="deepcuts-deckcheck-saved-v1";
export const VAULT_MAX=50;
export const TIERS=["informant","detective","chief"];

/* Supporter level from GET /api/ad-entitlement: 0 none, 1 Informant (or any monthly
   Ko-fi member whose tier name didn't match), 2 Detective, 3 Chief. */
export function supporterLevel(status){
 if(!status||status.adFree!==true)return 0;
 const i=TIERS.indexOf(status.tier);
 return i<0?1:i+1;
}

const k=s=>String(s||"").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/\s+/g," ").trim();
const cleanName=s=>String(s||"").replace(/[\u0000-\u001f\u007f]/g,"").trim().slice(0,130);

/* One saved check. `cards` holds the full 99 (or fewer) plus commanders, sorted. */
export function makeSnapshot({commanders,cards,bracket,health,text},now=Date.now()){
 const merged=new Map();
 for(const c of cards||[]){
  const name=cleanName(c.name),q=Math.max(1,Math.min(250,Math.floor(Number(c.qty)||1)));
  if(!name)continue;
  const id=k(name),prev=merged.get(id);
  merged.set(id,prev?[prev[0],prev[1]+q]:[name,q]);
 }
 const list=[...merged.values()].sort((a,b)=>a[0].localeCompare(b[0]));
 const m=health?.metrics||{};
 const num=v=>Number.isFinite(Number(v))?Number(v):null;
 return {
  id:Math.floor(now).toString(36)+Math.random().toString(36).slice(2,6),
  at:Math.floor(now),
  commanders:(commanders||[]).map(cleanName).filter(Boolean).slice(0,2),
  bracket:num(bracket?.floor),
  gcs:Array.isArray(bracket?.gcs)?bracket.gcs.length:null,
  combos:bracket?.combosChecked?bracket.twoCard?.length??0:null,
  lands:num(m.lands),avgMV:num(m.avgMV),ramp:num(m.ramp),draw:num(m.draw),interaction:num(m.interaction),wipes:num(m.wipes),
  cards:list,
  text:String(text||"").slice(0,20000)
 };
}

export const fingerprint=s=>k((s.commanders||[]).join("|"))+"::"+(s.cards||[]).map(([n,q])=>k(n)+"x"+q).join(",");

export function readVault(storage){
 try{
  const raw=JSON.parse(storage.getItem(VAULT_KEY)||"[]");
  return Array.isArray(raw)?raw.filter(s=>s&&typeof s.id==="string"&&Array.isArray(s.cards)).slice(0,VAULT_MAX):[];
 }catch{return []}
}
function writeVault(storage,list){
 let keep=list.slice(0,VAULT_MAX);
 // localStorage is usually 5 MB; drop the oldest saves rather than fail.
 for(;;){
  try{storage.setItem(VAULT_KEY,JSON.stringify(keep));return keep}
  catch(e){if(keep.length<=1)throw e;keep=keep.slice(0,-1)}
 }
}
/* Newest first. Re-checking an unchanged list moves it to the top instead of duplicating. */
export function saveSnapshot(storage,snap){
 const fp=fingerprint(snap);
 const rest=readVault(storage).filter(s=>fingerprint(s)!==fp);
 return writeVault(storage,[snap,...rest]);
}
export function removeSnapshot(storage,id){
 return writeVault(storage,readVault(storage).filter(s=>s.id!==id));
}

/* What changed from `older` to `newer`. */
export function compareSnapshots(older,newer){
 const a=new Map(older.cards.map(([n,q])=>[k(n),[n,q]])),b=new Map(newer.cards.map(([n,q])=>[k(n),[n,q]]));
 const added=[],removed=[];
 for(const [id,[n,q]] of b){const was=a.get(id)?.[1]||0;if(q>was)added.push([n,q-was])}
 for(const [id,[n,q]] of a){const now=b.get(id)?.[1]||0;if(q>now)removed.push([n,q-now])}
 const by=(x,y)=>x[0].localeCompare(y[0]);
 const stats=["bracket","gcs","combos","lands","avgMV","ramp","draw","interaction","wipes"].map(key=>{
  const from=older[key],to=newer[key];
  const delta=from==null||to==null?null:Math.round((to-from)*100)/100;
  return {key,from,to,delta};
 });
 return {added:added.sort(by),removed:removed.sort(by),stats};
}

/* Land odds. Commander is multiplayer, and CR 103.8c says no player skips their first
   draw there, so by turn T you have seen 7 + T cards. */
function choose(n,r){
 if(r<0||r>n)return 0;
 r=Math.min(r,n-r);
 let v=1;for(let i=1;i<=r;i++)v=v*(n-r+i)/i;
 return v;
}
export function hyper(library,lands,seen,k){
 const total=choose(library,seen);
 return total?choose(lands,k)*choose(library-lands,seen-k)/total:0;
}
export function atLeast(library,lands,seen,k){
 let p=0;for(let i=k;i<=Math.min(seen,lands);i++)p+=hyper(library,lands,seen,i);
 return Math.max(0,Math.min(1,p));
}
export function landOdds(library,lands){
 library=Math.floor(Number(library)||0);lands=Math.floor(Number(lands)||0);
 if(library<11||lands<0||lands>library)return null;
 let open=0;for(let i=2;i<=5;i++)open+=hyper(library,lands,7,i);
 return {
  opening:Math.min(1,open),            // 2–5 lands in the opening seven
  screw:hyper(library,lands,7,0)+hyper(library,lands,7,1),
  flood:atLeast(library,lands,7,6),
  t3:atLeast(library,lands,10,3),      // 3rd land drop on turn 3
  t4:atLeast(library,lands,11,4),
  t5:atLeast(library,lands,12,5)
 };
}
export const pct=p=>p==null?"?":Math.round(p*100)+"%";
