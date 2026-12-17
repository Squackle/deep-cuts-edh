import {createArt} from "./art.mjs";

// Collection metadata is shared by the title library, deployment picker and battle portrait.
export function legendRows({definitions,unlocked=[],starter,last,starterIds=[],requirement=()=>null}){
 const owned=new Set(unlocked);
 return Object.entries(definitions).map(([id,d])=>({
  id,name:d.name,color:d.color,colors:d.colors,archetype:d.archetype,desc:d.desc,
  hp:d.hp,damage:d.damage,owned:owned.has(id),
  starterChoice:!starter&&starterIds.includes(id),selected:owned.has(id)&&last===id,
  requirement:owned.has(id)?null:requirement(id)
 }));
}

export function mountLegendGallery({doc,dialog,tiles,read,getArt,colors,abilities,beforeOpen}){
 const el=(tag,cls="",value="")=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(value)n.textContent=value;return n;};
 const btn=(cls,value,action)=>{const b=el("button",cls,value);b.type="button";b.addEventListener("click",action);return b;};
 let trigger=tiles.querySelector(".legend-tile");
 let count;
 if(trigger){
  count=trigger.querySelector("small")||el("small");
  if(!count.parentElement)trigger.append(count);
  trigger.addEventListener("click",()=>open());
 }else{
  trigger=btn("icon-tile legend-tile","",()=>open());
  const icon=el("span","tile-ico","♜");icon.setAttribute("aria-hidden","true");
  count=el("small");trigger.append(icon,doc.createTextNode("Legends"),count);tiles.append(trigger);
 }
 dialog.classList.add("commander-library");
 const title=el("h2");title.id="commanderTitle";
 const context=el("p","cl-context");
 const heading=el("div");heading.append(title,context);
 const close=btn("cl-close","Close",dismiss);
 const header=el("header","cl-header");header.append(heading,close);
 const body=el("div","cl-body"), deck=el("div","cl-deck");
 const track=el("div","cl-track");track.setAttribute("role","group");track.setAttribute("aria-label","Commander cards");
 const controls=el("nav","cl-controls");controls.setAttribute("aria-label","Browse commanders");
 const previous=btn("cl-arrow","‹",()=>go(index-1)), next=btn("cl-arrow","›",()=>go(index+1));
 previous.setAttribute("aria-label","Previous commander");next.setAttribute("aria-label","Next commander");
 const position=el("span","cl-position");controls.append(previous,position,next);deck.append(track,controls);
 const details=el("section","cl-details");details.tabIndex=0;details.setAttribute("aria-labelledby","commanderCardName");
 body.append(deck,details);
 const footer=el("footer","cl-footer");
 const state=el("p","cl-state");state.setAttribute("aria-live","polite");
 const move=btn("cl-move","Move commander",()=>{const action=session.onMove;dialog.close();action();});
 const confirm=btn("cl-confirm primary","Apply",()=>{
  const row=cards[index]?.row;
  if(row&&session.selectable?.includes(row.id))session.onConfirm(row.id);
 });
 footer.append(state,move,confirm);dialog.replaceChildren(header,body,footer);
 const sprites=new Map();
 let session={},cards=[],index=-1,scrollFrame=0;

 function updateBadge(){const available=legendRows(read()).filter(row=>row.owned).length;count.textContent=available+" unlocked";trigger.setAttribute("aria-label","Commander collection, "+count.textContent);}
 function dismiss(){const cancel=session.onCancel;dialog.close();cancel?.();}
 dialog.addEventListener("cancel",event=>{event.preventDefault();dismiss();});
 function refreshArt(name){
  if(!dialog.open)return;
  const card=cards.find(({row})=>row.name===name);
  if(!card)return;
  const data=getArt(name);
  if(!data)return;
  card.credit.textContent="Art: "+data.artist;
  if(card.art.dataset.url===data.art)return;
  const image=el("img","cl-image");image.alt="";image.decoding="async";image.draggable=false;
  image.addEventListener("load",()=>card.poster.classList.add("has-portrait"),{once:true});
  image.addEventListener("error",()=>{image.remove();card.credit.textContent="";},{once:true});
  card.art.dataset.url=data.art;
  card.art.append(image);image.src=data.art;
 }
 function model(row){
  const canvas=el("canvas","cl-model");canvas.width=228;canvas.height=240;canvas.setAttribute("aria-hidden","true");
  if(!sprites.has(row.id)){
   const sprite=el("canvas");sprite.width=canvas.width;sprite.height=canvas.height;
   const ctx=sprite.getContext("2d");
   if(ctx){ctx.scale(3,3);createArt(ctx,{res:3}).unit(row.id,38,63,{ally:true,flying:row.id==="urdragon",hp:1,showHealth:false,time:0,id:0,animate:false});}
   sprites.set(row.id,sprite);
  }
  canvas.getContext("2d")?.drawImage(sprites.get(row.id),0,0);
  return canvas;
 }
 function cardFor(row,i){
  const owned=row.owned||session.selectable?.includes(row.id)||row.id===session.activeId;
  const starter=row.starterChoice&&!session.title;
  const card=btn("cl-card","",()=>go(i));card.classList.toggle("is-locked",!owned);
  card.style.setProperty("--school",colors[row.color]||colors.C);
  card.setAttribute("aria-label",row.name+(owned?"":starter?", starter choice":", locked"));
  const poster=el("span","cl-poster");
  const art=el("span","cl-art");
  if(row.id)art.append(model(row));else art.append(el("span","cl-empty-model","♜"));
  const credit=el("span","cl-credit");poster.append(art,credit);
  card.append(poster,el("span","cl-card-name",row.name.split(",")[0]));
  if(!owned){const lock=el("span","cl-card-lock",starter?"Starter":"Locked");lock.setAttribute("aria-hidden","true");poster.append(lock);}
  return {row,card,poster,art,credit};
 }
 function updateDetails(i){
  if(i===index||!cards[i])return;
  index=i;
  const {row}=cards[i], ability=abilities[row.id];
  const active=row.id===session.activeId, eligible=session.selectable?.includes(row.id);
  dialog.style.setProperty("--commander-accent",colors[row.color]||colors.C);
  cards.forEach(({card},j)=>{card.tabIndex=j===i?0:-1;card.setAttribute("aria-pressed",String(j===i));});
  previous.disabled=i===0;next.disabled=i===cards.length-1;
  position.textContent=`${i+1} / ${cards.length}`;
  const name=el("h3","",row.name);name.id="commanderCardName";
  const meta=el("p","cl-meta",row.archetype);
  const stats=el("div","cl-stats");
  if(row.id)stats.append(el("span","",`${row.hp} HP`),el("span","",`${row.damage} ATK`));
  if(row.id==="urdragon")stats.append(el("span","","Flying"));
  details.replaceChildren(meta,name,stats,el("p","cl-passive",row.desc));
  if(ability){const power=el("div","cl-ability");power.append(el("strong","",ability.name),el("small","",`${ability.cooldown}s cooldown`),el("p","",ability.text));details.append(power);}
  details.scrollTop=0;
  const requirement=row.starterChoice&&!session.title?"Available as your first commander.":row.requirement;
  state.textContent=(active&&session.liveStatus)||(!row.owned&&!eligible&&row.id&&!active?requirement:"")||"";
  confirm.hidden=!session.onConfirm;
  confirm.disabled=!eligible||(!session.deploy&&active);
  confirm.textContent=!eligible?"Locked":session.deploy?row.id?"Deploy":"Deploy without commander":active?"Leading this run":"Choose commander";
  move.hidden=!session.onMove;
  for(const {row:nearby} of cards.slice(Math.max(0,i-1),i+2))if(nearby.id)refreshArt(nearby.name);
 }
 function offset(card){return card.offsetLeft+(card.offsetWidth-track.clientWidth)/2;}
 function go(i,focus=false){
  const target=cards[Math.max(0,Math.min(cards.length-1,i))];
  if(!target)return;
  updateDetails(cards.indexOf(target));
  if(focus)target.card.focus({preventScroll:true});
  track.scrollLeft=offset(target.card);
 }
 track.addEventListener("scroll",()=>{
  if(scrollFrame)return;
  scrollFrame=requestAnimationFrame(()=>{
   scrollFrame=0;
   if(!dialog.open||!cards.length)return;
   let best=index, distance=Infinity;
   for(let i=0;i<cards.length;i++){
    const delta=Math.abs(offset(cards[i].card)-track.scrollLeft);
    if(delta<distance){best=i;distance=delta;}
   }
   updateDetails(best);
  });
 },{passive:true});
 dialog.addEventListener("keydown",event=>{
  const destinations={ArrowLeft:index-1,ArrowRight:index+1,Home:0,End:cards.length-1};
  if(!Object.hasOwn(destinations,event.key)||event.altKey||event.metaKey||event.ctrlKey)return;
  event.preventDefault();go(destinations[event.key],true);
 });
 new ResizeObserver(()=>{if(dialog.open&&index>=0)track.scrollLeft=offset(cards[index].card);}).observe(track);
 function open(options={}){
  beforeOpen();session=options;
  if(scrollFrame)cancelAnimationFrame(scrollFrame);
  scrollFrame=0;index=-1;
  const rows=legendRows(read());
  const owned=row=>row.owned||options.selectable?.includes(row.id)||row.id===options.activeId;
  rows.sort((a,b)=>Number(owned(b))-Number(owned(a)));
  if(options.selectable?.includes(null)||options.activeId===null)rows.splice(rows.filter(owned).length,0,{
   id:null,name:"No commander",desc:"Defend the road with towers and spells alone.",color:"C",owned:true
  });
  cards=rows.map(cardFor);
  track.replaceChildren(...cards.map(({card})=>card));
  title.textContent=options.title||"Hall of Legends";
  context.textContent=options.context||`${rows.filter(row=>row.owned).length} of ${rows.length} unlocked`;
  close.textContent=options.deploy?"Back":"Close";
  dialog.showModal();
  const preferred=cards.findIndex(({row})=>row.id===options.defaultId);
  go(Math.max(0,preferred));
  dialog.scrollTop=0;close.focus({preventScroll:true});
 }
 updateBadge();
 return {open,updateBadge,refreshArt,dialog};
}
