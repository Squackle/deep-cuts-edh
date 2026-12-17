import {state} from "./community.js";
import {verifiedMilestones,deviceMilestones} from "./passport-milestones.js";
const $=id=>document.getElementById(id);
const node=(tag,value,cls)=>{const el=document.createElement(tag);if(value!=null)el.textContent=String(value);if(cls)el.className=cls;return el};
const card=(name,value)=>{const box=node("div",null,"passport-stat");box.append(node("strong",String(value)),node("span",name));return box};
let nonce=0,active=null;
async function json(url,headers,signal){
 const r=await fetch(url,{cache:"no-store",credentials:"same-origin",headers,signal});
 const d=await r.json().catch(()=>null);
 if(!r.ok||!d)throw Error("Your field records are temporarily unavailable.");
 return d;
}
function count(value){
 if(typeof value!=="number"&&(typeof value!=="string"||!value.trim()))throw Error("Missing record count");
 const n=Number(value);
 if(!Number.isSafeInteger(n)||n<0)throw Error("Invalid record count");
 return n;
}
function renderStats(stats,passport){
 if(passport?.verifiedSource!==true||!Array.isArray(passport.games?.daily)||!Array.isArray(passport.games?.arcane))
  throw Error("Verified record data was unavailable.");
 const all=[...passport.games.daily,...passport.games.arcane];
 const completed=all.reduce((n,r)=>n+count(r?.completed),0);
 const wins=all.reduce((n,r)=>n+count(r?.won),0);
 if(wins>completed)throw Error("Invalid game record count");
 const c=passport.community||{};
 stats.replaceChildren(
  card("Daily games completed",completed),
  card("Daily games solved",wins),
  card("Published decks",count(c.publishedDecks)),
  card("Rescue entries",count(c.challengeEntries)),
  card("Public findings",count(c.visibleContributions)),
  card("Playtest logs",count(c.playtests))
 );
}
function renderAwards(awards,results){
 if(!Array.isArray(results?.badges)||results.badges.some(b=>!b||typeof b.title!=="string"||!b.title.trim()))
  throw Error("Verified award data was unavailable.");
 awards.replaceChildren();
 if(!results.badges.length)awards.append(node("p","No verified game awards yet. Finish a daily puzzle while signed in to begin.","cm-note"));
 else for(const badge of results.badges.slice(0,24)){
  const item=node("article",null,"passport-award");
  item.append(node("strong",badge.title));
  if(badge.detail)item.append(node("span",badge.detail));
  if(badge.awardedAt){
   const epoch=Number(badge.awardedAt);
   const date=new Date(epoch>100000000000?epoch:epoch*1000);
   if(Number.isFinite(date.getTime()))item.append(node("small","Earned "+date.toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"})));
  }
  awards.append(item);
 }
}
const dateText=d=>d.toLocaleDateString(undefined,{year:"numeric",month:"short",day:"numeric"});
// Case File Card sharing (issue #65) is opt-in per milestone: nothing is public
// until the owner presses Share, which asks the server for a signed link.
let shareAssets=null;
function loadShareAssets(){
 if(shareAssets)return shareAssets;
 if(!document.querySelector('link[href="/share-card.css"]')){const l=document.createElement("link");l.rel="stylesheet";l.href="/share-card.css";document.head.append(l)}
 return shareAssets=(window.DeepCutsShareCards?Promise.resolve():import("/share-card.js")).catch(()=>{shareAssets=null});
}
function sharePanel(share){
 const panel=node("section",null,"share-card-panel passport-share");
 Object.assign(panel.dataset,{shareCard:"",shareUrl:share.url,shareImage:share.imagePath,shareFile:share.file,shareText:share.alt});
 panel.setAttribute("aria-label","Share card for "+share.title);
 const img=node("img",null,"share-card-preview");
 Object.assign(img,{src:share.imagePath,width:1200,height:630,decoding:"async",alt:share.alt});
 const actions=node("div",null,"share-card-actions");
 const btn=(label,action)=>{const b=node("button",label);b.type="button";b.dataset.shareAction=action;return b};
 const svg=node("a","DOWNLOAD SVG");svg.href=share.imagePath;svg.download=share.file+".svg";
 const nat=btn("SHARE…","native");nat.hidden=typeof navigator.share!=="function";
 actions.append(btn("COPY LINK","copy"),btn("DOWNLOAD IMAGE (PNG)","png"),svg,nat);
 const status=node("p",null,"share-card-status");status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 panel.append(img,node("p","Anyone with this link can see this milestone, your handle and the tier. Your exact counts and the rest of your passport stay private.","share-card-text"),actions,status);
 return panel;
}
async function shareMilestone(item,m,button){
 const profile=state.me;if(!profile)return;
 button.disabled=true;
 const note=item.querySelector(".passport-share-status")||item.appendChild(node("small",null,"passport-share-status"));
 note.setAttribute("role","status");note.textContent="Creating your share card…";
 try{
  const headers={};if(state.key)headers.Authorization="Bearer "+state.key;
  const r=await fetch("/api/community?action=milestone_share&track="+encodeURIComponent(m.id),{cache:"no-store",credentials:"same-origin",headers});
  const d=await r.json().catch(()=>null);
  if(state.me!==profile)return;
  if(!r.ok||!d?.share?.url||!/^\/share\/milestones\/[A-Za-z0-9._-]+\.svg\?v=\d+$/.test(d.share.imagePath))throw Error(d?.error||"Sharing is unavailable right now.");
  await loadShareAssets();
  item.querySelector(".passport-share")?.remove();
  item.append(sharePanel(d.share));
  note.textContent="";button.hidden=true;
 }catch(error){note.textContent=error.message||"Sharing is unavailable right now.";button.disabled=false}
}
function renderMilestones(box,passport){
 const list=verifiedMilestones(passport);
 if(!list)throw Error("Verified milestone data was unavailable.");
 box.replaceChildren();
 for(const m of list){
  const item=node("article",null,"passport-milestone"+(m.tier?" is-earned":""));
  const head=node("div",null,"passport-milestone-head");
  head.append(node("strong",m.title),node("span",m.tier?m.tier+" · tier "+m.tierIndex+" of "+m.tiers:"Not started",m.tier?"passport-tier":"passport-tier is-locked"));
  item.append(head,node("p",m.description,"passport-milestone-desc"));
  const bar=node("div",null,"passport-progress");
  bar.setAttribute("role","progressbar");bar.setAttribute("aria-valuemin","0");bar.setAttribute("aria-valuemax","100");bar.setAttribute("aria-valuenow",String(m.percent));
  bar.setAttribute("aria-label",m.title+" progress");
  const fill=node("span");fill.style.width=m.percent+"%";bar.append(fill);item.append(bar);
  item.append(node("small",m.next===null?m.count+" "+m.unit+" · every tier reached":m.count+" "+m.unit+" · "+m.remaining+" more for "+(m.tier?"the next tier":"your first tier")+" ("+m.next+")"));
  if(m.earnedAt)item.append(node("small","First earned "+dateText(m.earnedAt),"passport-earned"));
  if(m.tier){
   const share=node("button","SHARE THIS MILESTONE","passport-share-button");share.type="button";
   share.setAttribute("aria-label","Share your "+m.title+" milestone as a Case File Card");
   share.addEventListener("click",()=>shareMilestone(item,m,share));
   item.append(share);
  }
  box.append(item);
 }
}
function renderDevice(box){
 if(!box)return;
 let items=[];try{items=deviceMilestones(window.localStorage)}catch{}
 box.replaceChildren();
 for(const m of items){
  const a=node("a",null,"passport-device-item");a.href=m.link;
  a.append(node("strong",String(m.count)),node("span",m.title));
  box.append(a);
 }
}
// The milestone sections are added next to the existing awards list, so the
// shared profile page template does not need to change.
function ensureSections(){
 const awards=$("passportAwards");
 if(!awards||$("passportMilestones"))return;
 const h=node("h4","Verified Milestones","passport-subhead");
 const m=node("div",null,"passport-milestones");m.id="passportMilestones";
 const h2=node("h4","On This Device ","passport-subhead");h2.append(node("small","not verified · never uploaded","passport-unverified"));
 const d=node("div",null,"passport-device");d.id="passportDevice";
 const text=node("p","Verified milestones are worked out from your saved records each time you open this page, so nothing can be earned twice. Device counts come only from this browser and are not part of your verified record.");
 // The fine print stays in one closed box at the end of the passport.
 const fine=awards.parentElement?.querySelector(":scope>.profile-fineprint");
 if(fine){fine.append(text);awards.after(h,m,h2,d)}
 else{const note=node("details",null,"profile-fineprint");note.append(node("summary","How milestones are counted"),text);awards.after(h,m,h2,d,note)}
}
async function refresh(){
 ensureSections();
 const p=state.me,stats=$("passportStats"),awards=$("passportAwards"),status=$("passportStatus"),milestones=$("passportMilestones");
 renderDevice($("passportDevice"));
 if(!stats||!awards||!status)return;
 // pageshow and the profile event may arrive together; share the pending read.
 if(p&&active?.profile===p)return;
 const seq=++nonce;
 active?.controller.abort();active=null;
 // Never display the previous investigator's numbers while a new read is pending.
 stats.replaceChildren();awards.replaceChildren();milestones?.replaceChildren();
 if(!p){status.textContent="Sign in to see your field records.";return}
 const controller=new AbortController();
 active={profile:p,controller};
 const timer=setTimeout(()=>controller.abort(),12000);
 status.textContent="Checking verified records for @"+p.handle+"…";
 const headers={};if(state.key)headers.Authorization="Bearer "+state.key;
 try{
  const [passport,results]=await Promise.allSettled([
   json("/api/community?action=passport",headers,controller.signal),
   json("/api/daily-games?action=badges&handle="+encodeURIComponent(p.handle),{},controller.signal)
  ]);
  if(seq!==nonce||state.me!==p)return;
  let statsOk=false,awardsOk=false;
  if(passport.status==="fulfilled"){
   try{renderStats(stats,passport.value);statsOk=true}catch{/* unavailable, not zero */}
   if(statsOk&&milestones){try{renderMilestones(milestones,passport.value)}catch{milestones.replaceChildren(node("p","Milestones are temporarily unavailable.","cm-note"))}}
  }
  if(results.status==="fulfilled"){
   try{renderAwards(awards,results.value);awardsOk=true}catch{/* unavailable, not zero */}
  }
  if(!statsOk)stats.append(node("p","Verified statistics are temporarily unavailable.","cm-note"));
  if(!statsOk&&milestones)milestones.append(node("p","Milestones are temporarily unavailable.","cm-note"));
  if(!awardsOk)awards.append(node("p","Verified game awards are temporarily unavailable.","cm-note"));
  status.textContent=statsOk&&awardsOk?"Passport updated from existing saved and verified records."
   :statsOk||awardsOk?"Some verified records are temporarily unavailable. Available records are shown below."
   :"Your field records are temporarily unavailable. Try refreshing the page.";
 }finally{
  clearTimeout(timer);
  if(seq===nonce)active=null;
 }
}
window.addEventListener("deepcuts:profile-change",refresh);
window.addEventListener("pageshow",refresh);
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",refresh,{once:true});
else refresh();
