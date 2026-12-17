
// Dossiers are discovered from persisted, server-verified Arcade evolution
// milestones, NOT unverified local claims or proof of defeating a boss.
export const HIVE_CODEX=Object.freeze([
 {id:"stalker",at:2,name:"BURROW STALKER",title:"THE AMBUSH BELOW",ability:"BURROW DASH",captures:2,tip:"Watch its marked escape tile. Close paths with your body."},
 {id:"warden",at:4,name:"HATCHERY WARDEN",title:"GUARDIAN OF THE BROOD",ability:"BROOD SEAL",captures:3,tip:"Keep a retreat lane around the sealing tiles."},
 {id:"weaver",at:6,name:"TUNNEL WEAVER",title:"THE SILKEN SNARE",ability:"WEB SNARE",captures:2,tip:"Avoid webbed tiles while closing the trap."},
 {id:"guardian",at:8,name:"RIFT GUARDIAN",title:"THE FRACTURED DEPTH",ability:"RIFT PULSE",captures:3,tip:"Watch the warning tiles and plan a path out."}
]);
export function discoveredDossiers(records){
 // Only the server-authorized /api/hive-profile response is passed here.
 const max=Math.max(0,...records.filter(x=>x.mode==="hunt").map(x=>Number(x.bestEvolution)||0));
 return HIVE_CODEX.map(x=>({...x,discovered:max>=x.at}));
}
// Compact codex: four tiles. The explanation sits in a closed fine-print box.
export function appendHiveCodex(root,records,host=root){
 if(!root||root.id!=="ownProfile")return;
 const panel=document.createElement("section");panel.className="hive-codex";
 const heading=document.createElement("h4");heading.className="passport-subhead";heading.textContent="Hive Codex";panel.append(heading);
 const grid=document.createElement("div");grid.className="hive-codex-grid";
 for(const entry of discoveredDossiers(records)){
  const card=document.createElement("article");card.className="hive-codex-entry"+(entry.discovered?" is-discovered":"");
  const title=document.createElement("strong");title.textContent=entry.discovered?entry.name:"🔒 Undiscovered";
  const status=document.createElement("small");
  status.textContent=entry.discovered?entry.ability+" · "+entry.captures+" captures":"Reach evolution "+entry.at;
  card.append(title,status);
  if(entry.discovered)card.title=entry.title+". "+entry.tip;
  grid.append(card);
 }
 const intro=document.createElement("details");intro.className="profile-fineprint";
 const summary=document.createElement("summary");summary.textContent="How discovery works";
 const note=document.createElement("p");
 note.textContent="Discover each boss by reaching its evolution milestone in a server-verified Predator Hunt Arcade run. Records persist on your profile. Discovery does not claim the boss was defeated.";
 intro.append(summary,note);
 panel.append(grid,intro);host.append(panel);
}
// On My Profile the records go into the Game Records list (host) as a closed
// row; on a public profile they stay a small paper card inside the dossier.
export async function attachHiveRecords(root,handle,host=root){
 const own=host!==root;
 host.querySelectorAll(":scope>[data-hive-records]").forEach(n=>n.remove());
 const panel=document.createElement(own?'details':'section');panel.className=own?'profile-game':'cm-paper hive-records';panel.dataset.hiveRecords='';
 let body=panel;
 if(own){
  const summary=document.createElement('summary');
  const icon=document.createElement('span');icon.className='profile-game-icon';icon.setAttribute('aria-hidden','true');icon.textContent='🐝';
  const title=document.createElement('span');title.className='profile-game-title';
  const name=document.createElement('strong');name.textContent='Hive Run';const sub=document.createElement('small');sub.textContent='Verified records & codex';
  title.append(name,sub);summary.append(icon,title);panel.append(summary);
  body=document.createElement('div');body.className='profile-game-body';panel.append(body);
 }else{
  const heading=document.createElement('h3');heading.textContent='HIVE RUN · VERIFIED RECORDS';panel.append(heading);
 }
 // Verified games first; the unranked Game Lab preview row stays last.
 const last=own?host.querySelector(':scope>.profile-game-static'):null;
 if(last)last.before(panel);else host.append(panel);
 try{
  const response=await fetch('/api/hive-profile?handle='+encodeURIComponent(handle),{credentials:'same-origin',cache:'no-store'});
  if(!response.ok)throw Error('unavailable');const data=await response.json();
  if(!panel.isConnected)return;
  const list=document.createElement('ul');list.className='hive-record-list';
  for(const record of data.records){const p=document.createElement('li');p.textContent=(record.mode==='classic'?'Brood Trail':'Predator Hunt')+' · '+String(record.rulesVersion||'legacy').replace('hive-','')+': '+Number(record.bestScore).toLocaleString()+' points · evolution '+record.bestEvolution+' in that run · '+record.rankedRuns+' ranked runs';list.append(p)}
  if(data.records.length)body.append(list);
  else{const p=document.createElement('p');p.className='cm-note';p.textContent='No verified Hive Run scores yet. Open the game on this site after signing in and remembering your device; earlier guest scores remain unverified.';body.append(p)}
  if(root.id==="ownProfile")appendHiveCodex(root,data.records,body);
  const a=document.createElement('a');a.href='/games/hive-run/';a.textContent='ENTER THE HIVE ↗';a.className=own?'cm-btn cm-outline':'';body.append(a);
 }catch{panel.remove()}
}
