/* Arcade 2.0 enhancement. The crawlable HTML is the single catalog; no remote data or score writes. */
(()=>{
"use strict";
const host=document.querySelector(".arcade-library-grid");
if(!host)return;
const KEY="deepcuts:arcade-favorites:v1";
const controls=document.getElementById("arcade-library-controls");
const search=document.getElementById("arcade-search");
const sort=document.getElementById("arcade-sort");
const count=document.getElementById("arcade-result-count");
const empty=document.getElementById("arcade-no-results");
const filters=[...controls.querySelectorAll("[data-library-filter]")];
const cards=[...host.children].map((node,index)=>{
 const meta=node.querySelector("[data-library-id]");
 const title=node.querySelector("h2");
 if(!meta||!title)return null;
 return {node,index,id:meta.dataset.libraryId,title:title.textContent.trim(),categories:meta.dataset.categories.split(/\s+/),updated:meta.dataset.updated,release:meta.dataset.release,search:node.textContent.toLowerCase()};
}).filter(Boolean);
const known=new Set(cards.map(c=>c.id));
function loadFavorites(){
 try{
  const raw=localStorage.getItem(KEY);
  if(!raw||raw.length>4096)return new Set();
  const parsed=JSON.parse(raw);
  return new Set(Array.isArray(parsed)?parsed.filter(id=>typeof id==="string"&&known.has(id)):[]);
 }catch{return new Set()}
}
let favorites=loadFavorites(),filter="all";
function element(tag,txt,cls){
 const node=document.createElement(tag);if(txt)node.textContent=txt;if(cls)node.className=cls;return node;
}
function validDate(value){
 return /^\d{4}-\d{2}-\d{2}$/.test(value||"")?Date.parse(value+"T00:00:00Z"):NaN;
}
function age(value){
 const date=validDate(value);
 return Number.isFinite(date)?(Date.now()-date)/86400000:Infinity;
}
function updateButton(card){
 const active=favorites.has(card.id);
 card.favorite.setAttribute("aria-pressed",String(active));
 card.favorite.setAttribute("aria-label",(active?"Remove ":"Add ")+card.title+(active?" from favorites":" to favorites"));
 card.favorite.textContent=active?"★ Favorite":"☆ Favorite";
}
for(const card of cards){
 const button=element("button","","arcade-favorite");
 button.type="button";card.favorite=button;updateButton(card);
 button.addEventListener("click",()=>{
  if(favorites.has(card.id))favorites.delete(card.id);else favorites.add(card.id);
  try{localStorage.setItem(KEY,JSON.stringify([...favorites]));}
  catch{count.textContent="Favorites cannot be saved on this browser. Changes apply to this visit only.";}
  updateButton(card);
  if(filter==="favorites")render();
 });
 card.node.querySelector(".arcade-catalog-meta").append(button);
 const days=age(card.release),updated=age(card.updated);
 if(days>=0&&days<14)card.node.querySelector(".arcade-catalog-meta").append(element("span",card.id==="stackbreaker"?"New mode · Final Turn":"New release","arcade-release-label"));
 else if(updated>=0&&updated<30)card.node.querySelector(".arcade-catalog-meta").append(element("span","Recently updated","arcade-release-label"));
}
function render(){
 const query=search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
 const order=[...cards];
 if(sort.value==="alpha")order.sort((a,b)=>a.title.localeCompare(b.title,"en"));
 else if(sort.value==="recent")order.sort((a,b)=>(validDate(b.updated)||0)-(validDate(a.updated)||0)||a.index-b.index);
 let visible=0;
 for(const card of order){
  const category=filter==="all"||(filter==="favorites"?favorites.has(card.id):card.categories.includes(filter));
  const match=category&&query.every(word=>card.search.includes(word)||card.categories.some(c=>c.includes(word)));
  card.node.hidden=!match;if(match)visible++;
  host.append(card.node);
 }
 count.textContent=visible+" of "+cards.length+" games";
 empty.hidden=visible!==0;
}
for(const button of filters)button.addEventListener("click",()=>{
 filter=button.dataset.libraryFilter;
 for(const other of filters)other.setAttribute("aria-pressed",String(other===button));
 render();
});
search.addEventListener("input",render);
sort.addEventListener("change",render);
window.addEventListener("storage",event=>{
 if(event.key!==KEY&&event.key!==null)return;
 favorites=loadFavorites();cards.forEach(updateButton);render();
});
const daily=document.getElementById("arcade-daily");
const dailyLinks=document.getElementById("arcade-daily-links");
for(const card of cards.filter(c=>c.categories.includes("daily"))){
 const source=card.node.querySelector(".games-feature-actions a[href^='/games/']");
 if(!source)continue;
 const link=element("a",card.id==="stackbreaker"?"Daily Stackbreaker":card.title,"arcade-shelf-link");
 link.href=source.getAttribute("href");dailyLinks.append(link);
}
daily.hidden=!dailyLinks.children.length;
// Existing journey module is authoritative for resumable daily/practice entries. No visit-based guesses.
function placeContinue(){
 const existing=document.querySelector(".arcade-continue-wrap");
 const shelf=document.getElementById("arcade-continue-shelf");
 const links=document.getElementById("arcade-continue-links");
 if(existing){
  const resume=existing.querySelector("a");
  if(resume)resume.textContent="Resume saved puzzle";
  links.append(existing);
 }
 // Both campaign clients actually restore their last selected stage. A return link
 // promises only saved campaign position, never a partially played battle.
 try{
  const last=localStorage.getItem("dc-stackbreaker-last-level");
  if(last&&/^\d{1,3}$/.test(last)&&Number(last)>0&&Number(last)<250){
   const link=element("a","Resume Classic Stackbreaker campaign","arcade-shelf-link");
   link.href="/games/stackbreaker/classic/";links.append(link);
  }
 }catch{}
 try{
  const raw=localStorage.getItem("dc-mana-heist-landfall-v2");
  const mode=localStorage.getItem("dc-mana-heist-mode-v1");
  const save=raw&&raw.length<262144?JSON.parse(raw):null;
  if(mode==="heist"&&save?.v===2&&Number.isInteger(save.index)&&save.index>0&&save.index<500&&save.bests&&typeof save.bests==="object"&&!Array.isArray(save.bests)){
   const link=element("a","Resume Mana Heist campaign","arcade-shelf-link");
   link.href="/games/mana-heist/";links.append(link);
  }
 }catch{}
 shelf.hidden=!links.children.length;
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",placeContinue,{once:true});
else placeContinue();
controls.hidden=false;render();
})();
