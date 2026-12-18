/* The two Deep Cuts EDH daily puzzles. Server owns the correct answers;
   localStorage only remembers anonymous play, never earns profile trophies. */
const $=id=>document.getElementById(id);
const game=document.body.dataset.dailyGame||"hub";
const gameNames={cold:"Cold Case",ladder:"Obscurity Ladder"};
let state=null,selected="",list=[],working=false,played=false,sheetShown=false;
const kit=()=>globalThis.DeepCutsDaily;
const query=new URL(location.href).searchParams;
const practice=query.has("practice");
const seed=practice?Number(query.get("practice"))||1:0;
const storageKey=(name,day)=>"deepcuts:daily:"+name+":"+day+(practice?":p"+seed:"");
const el=(tag,cls,content)=>{
 const n=document.createElement(tag);
 if(cls)n.className=cls;if(content!==undefined)n.textContent=String(content);
 return n;
};
const small=(value)=>el("span","games-muted",value);
function announce(message,bad=false){
 const host=$("gameMessage");if(!host)return;
 host.textContent=message;host.dataset.kind=bad?"error":"info";
}
function tryStorage(key){
 try{return JSON.parse(localStorage.getItem(key)||"null")}catch{return null}
}
function saveStorage(key,data){
 try{localStorage.setItem(key,JSON.stringify(data))}catch{}
}
const encoded=x=>encodeURIComponent(x);
function cdnUrl(value){
 try{const u=new URL(value);return u.protocol==="https:"&&u.hostname==="cards.scryfall.io"?u.href:""}catch{return ""}
}
function portrait(name){
 if(state?.portraits?.[name])return state.portraits[name];
 if(state?.solution?.name===name)return state.solution;
 const rows=[...(Array.isArray(state?.solution)?state.solution:[]),...(state?.cards||[])];
 return rows.find(card=>card?.name===name)||null;
}
function artUrl(name,size){
 const card=typeof name==="object"?name:portrait(name)||{};
 if(size==="normal")return cdnUrl(card.normal)||cdnUrl(card.art)||cdnUrl(card.small);
 return cdnUrl(card.small)||cdnUrl(card.art);
}
function legacyImage(name,version){
 return "https://api.scryfall.com/cards/named?exact="+encoded(name)+"&format=image&version="+version;
}
function image(card){
 const name=typeof card==="string"?card:card.name;
 const img=el("img","games-card-art");
 img.alt="Card art: "+name;img.loading="lazy";img.decoding="async";
 img.referrerPolicy="no-referrer";
 const src=artUrl(card,"small")||(name?legacyImage(name,"small"):"");
 if(!src){img.hidden=true;return img}
 img.src=src;
 img.addEventListener("error",()=>{img.hidden=true;img.parentElement?.classList.add("games-no-art")});
 return img;
}
function appendLink(host,title,url){
 const link=el("a","games-link",title);link.href=url;link.target="_blank";link.rel="noopener noreferrer";host.append(link);return link;
}
// Scryfall full-card previews use only an image request: no external scripts,
// tracked links, name lookup API or new data collection. Links still open Scryfall.
let previewPanel=null,previewTimer=0,previewSource=null,previewPinned=false;
function hideCardPreview(force=false){
 clearTimeout(previewTimer);
 if(previewPinned&&!force)return;
 if(previewSource)previewSource.setAttribute("aria-expanded","false");
 if(previewPanel)previewPanel.hidden=true;
 previewSource=null;previewPinned=false;
}
function previewElement(){
 if(previewPanel)return previewPanel;
 previewPanel=el("div","games-card-tooltip");previewPanel.id="gamesCardTooltip";
 previewPanel.hidden=true;previewPanel.setAttribute("role","tooltip");
 const img=el("img","games-full-card-image");img.alt="";img.decoding="async";
 img.referrerPolicy="no-referrer";
 img.addEventListener("error",()=>{previewPanel.classList.add("games-card-preview-error")});
 previewPanel.append(img);document.body.append(previewPanel);
 document.addEventListener("pointerdown",event=>{
  if(previewPinned&&!event.target.closest(".games-commander-name"))hideCardPreview(true);
 });
 document.addEventListener("keydown",event=>{if(event.key==="Escape")hideCardPreview(true)});
 window.addEventListener("scroll",()=>hideCardPreview(true),{passive:true});
 window.addEventListener("resize",()=>hideCardPreview(true));
 return previewPanel;
}
function showCardPreview(name,anchor,pinned=false){
 clearTimeout(previewTimer);
 const panel=previewElement();
 if(previewSource&&previewSource!==anchor)previewSource.setAttribute("aria-expanded","false");
 previewSource=anchor;previewPinned=pinned;
 anchor.setAttribute("aria-expanded","true");
 const img=panel.querySelector("img");
 const src=artUrl(name,"normal")||("https://api.scryfall.com/cards/named?exact="+encoded(name)+"&format=image&version=normal");
 if(img.getAttribute("src")!==src){panel.classList.remove("games-card-preview-error");img.alt="Full Magic card preview: "+name;img.src=src}
 panel.hidden=false;
 const rect=anchor.getBoundingClientRect();
 const width=Math.min(292,window.innerWidth-22),height=Math.min(416,window.innerHeight-24);
 const left=Math.min(window.innerWidth-width-11,Math.max(11,
  window.innerWidth<620?(window.innerWidth-width)/2:(rect.right+width+16<window.innerWidth?rect.right+10:rect.left-width-10)));
 const top=Math.max(10,Math.min(rect.top-45,window.innerHeight-height-10));
 panel.style.left=left+"px";panel.style.top=top+"px";
 panel.style.width=width+"px";
}
function commanderLink(name){
 const wrapper=el("span","games-commander-name");
 const link=el("a","games-commander-link",name);
 link.href="https://scryfall.com/search?q="+encoded('!"'+name+'"');
 link.target="_blank";link.rel="noopener noreferrer";
 link.title="Hover for full card; click to open Scryfall";
 link.addEventListener("pointerenter",event=>{
  if(event.pointerType==="touch")return;
  clearTimeout(previewTimer);
  previewTimer=setTimeout(()=>showCardPreview(name,link),180);
 });
 link.addEventListener("pointerleave",()=>hideCardPreview());
 link.addEventListener("focus",()=>showCardPreview(name,link));
 link.addEventListener("blur",()=>{if(!previewPinned)hideCardPreview()});
 const peek=el("button","games-card-peek","▣");
 peek.type="button";peek.setAttribute("aria-label","Preview "+name+" card");
 peek.setAttribute("aria-expanded","false");peek.title="Show full card preview";
 peek.addEventListener("click",event=>{
  event.preventDefault();event.stopPropagation();
  if(previewPinned&&previewSource===peek){hideCardPreview(true);return}
  showCardPreview(name,peek,true);
 });
 wrapper.append(link,peek);
 return wrapper;
}
async function request(method,action,params={}){
 let url=new URL("/api/daily-games",location.origin);
 const opts={method,credentials:"same-origin",cache:"no-store",headers:{"Accept":"application/json"}};
 const profileKey=globalThis.deepCutsReadProfileKey?globalThis.deepCutsReadProfileKey():"";
 if(profileKey)opts.headers.Authorization="Bearer "+profileKey;
 if(method==="GET"){
  url.searchParams.set("action",action);
  for(const [key,value] of Object.entries(params)){
   url.searchParams.set(key,typeof value==="object"?JSON.stringify(value):String(value));
  }
 }else{
  opts.headers["Content-Type"]="application/json";
  opts.body=JSON.stringify({action,game,mode:practice?"practice":"daily",seed,day:state?.day,...params});
 }
 const r=globalThis.deepCutsFetchRetry?await globalThis.deepCutsFetchRetry(url,opts,profileKey):await fetch(url,opts);
 let v;try{v=await r.json()}catch{throw Error("The puzzle server returned an unexpected response. Try refreshing.")}
 if(!r.ok)throw Error(v.error||"Couldn't reach today's game. Try again.");
 return v;
}
function panelStatus(status){
 const banner=$("gamesAccountStatus");if(!banner)return;
 if(practice)banner.textContent="Practice · not scored";
 else if(status?.authenticated)banner.textContent="✓ Signed in · scores save to your profile";
 else{
  const signIn=el("a","games-signin-link","Sign in");
  signIn.href="/profile#account";
  banner.replaceChildren(signIn,document.createTextNode(" to save scores and badges."));
 }
}
function renderAwards(awards){
 const holder=$("gameAwards");if(!holder)return;
 holder.replaceChildren();
 if(!awards?.length)return;
 holder.append(el("h3","games-awards-title","Your badges"));
 for(const award of awards.slice(0,8)){
  const badge=el("span","games-achievement",award.title);badge.title=award.detail||"";holder.append(badge);
 }
}
function updateArcadeJourney(){
 if(!state||!["cold","ladder"].includes(game))return;
 // Only the server response supplies completion and scores; never calculate ranking client-side.
 window.DeepCutsArcade?.record(game,{
  mode:practice?"practice":"daily",seed,day:state.day,finished:!!state.finished,
  score:state.score,progress:game==="cold"?(state.attempts?.length||0):state.finished?1:0
 });
}
async function loadGame(){
 working=true;const host=$("gameArea");
 if(host)host.replaceChildren(el("p","games-loading","Loading…"));
 announce("");
 try{
  const params={game,mode:practice?"practice":"daily",seed};
  let old=null;
  if(!practice){
   // Previous anonymous progress only affects what this browser sees.
   const day = dateChicago();
   old=tryStorage(storageKey(game,day));
  }else old=tryStorage(storageKey(game,"practice"));
  if(game==="cold"&&old?.attempts?.length)params.history=old.attempts;
  const data=await request("GET","state",params);
  state=data;
  if(game==="ladder"&&!practice&&!data.authenticated&&old?.finished&&old.day===data.day){
   state={...data,...old,authenticated:false};
  }
  panelStatus(state);renderAwards(state.awards||[]);settleDaily();
  const label=$("dailyDateLabel"),num=kit()?.number(state.day);
  if(label)label.textContent=practice?"Practice":num?"#"+num:state.day;
  updateCounter();
  if(game==="cold")renderCold();else if(game==="ladder")renderLadder();
  updateArcadeJourney();
  await loadBoard();
 }catch(e){
  announce(e.message,true);
  if(host)host.replaceChildren(el("p","games-muted","Couldn't load the puzzle. Try again in a moment."));
 }finally{working=false}
}
function dateChicago(at=new Date()){
 return globalThis.deepCutsChicagoDate(at);
}
function updateCounter(){
 const counter=$("gamesProgress");if(!counter)return;
 counter.textContent=state.finished?"Done":game==="cold"?"Guess "+Math.min(5,(state.attempts?.length||0)+1)+"/5":"Sort 5";
}
async function publishResult(value){
 if(kit())return kit().share(value,announce);
 try{await navigator.clipboard.writeText(value);announce("Copied.")}
 catch{
  const area=el("textarea","games-copy-fallback");area.value=value;
  document.querySelector(".games-result-actions")?.append(area);area.select();announce("Copy the result below.");
 }
}
// Spoiler-free rows. Cold Case: one square per clue (⬛ missed, 🟩 solved,
// ⬜ never needed). Ladder: one square per position (🟩 right, 🟥 wrong).
function shareRows(){
 if(game==="cold"){
  const tries=state.attempts||[],won=!!state.won;
  return [Array.from({length:5},(_,i)=>i<tries.length?(won&&i===tries.length-1?"🟩":"⬛"):"⬜").join("")];
 }
 const sol=(state.solution||[]).map(c=>c.name),mine=state.submitted||[];
 if(!sol.length||mine.length!==sol.length)return [];
 return [mine.map((n,i)=>n===sol[i]?"🟩":"🟥").join("")];
}
const pairs=()=>state.correctPairs??Math.round((state.score||0)/10);
function shareScore(){
 if(game==="cold")return (state.won?(state.attempts||[]).length:"X")+"/5";
 return pairs()+"/10";
}
function shareText(){
 if(!state?.finished)return "";
 const rows=shareRows(),text=kit()?.shareText({game,day:state.day,practice,score:shareScore(),rows});
 if(text)return text;
 return [gameNames[game]+" "+shareScore(),...rows,location.host+(game==="cold"?"/games/cold-case":"/games/obscurity-ladder")].join("\n");
}
// Results chart: guesses for Cold Case, pairs right for the Ladder.
const distLabels=()=>game==="cold"?["1","2","3","4","5","X"]:["10","9","8","7","≤6"];
function bucket(){
 if(game==="cold")return state.won?Math.min(4,Math.max(0,(state.attempts||[]).length-1)):5;
 return Math.min(4,Math.max(0,10-pairs()));
}
function settleDaily(){
 if(practice||!state?.finished)return;
 kit()?.recordResult(game,state.day,{won:!!state.won,bucket:bucket()});
}
function openResults(){
 if(!state?.finished||!kit())return;
 const links=[];
 const answer=game==="cold"?state.solution?.name:"";
 if(game==="cold"){
  if(state.solution?.scryfall)links.push({label:"Scryfall ↗",href:state.solution.scryfall,external:true});
  if(state.solution?.edhrec)links.push({label:"EDHREC ↗",href:state.solution.edhrec,external:true});
 }
 kit().results({game,day:state.day,practice,won:!!state.won,
  headline:game==="cold"?(state.won?"Solved in "+(state.attempts||[]).length+"/5":"Not solved"):(state.won?"Perfect order":pairs()+" of 10 pairs right"),
  score:(state.score||0)+" pts",detail:answer?el("p","dk-answer",answer):null,
  distLabels:distLabels(),bucket:bucket(),text:shareText(),links,authenticated:!!state.authenticated});
}
function autoResults(){
 if(practice||sheetShown||!state?.finished)return;
 sheetShown=true;setTimeout(openResults,500);
}
function resultActions(){
 const footer=el("div","games-result-actions dk-result-bar");
 const share=el("button","games-button games-button-primary","Share");
 share.type="button";share.addEventListener("click",()=>publishResult(shareText()));
 footer.append(share);
 if(!practice&&kit()){
  const stats=el("button","games-button games-button-quiet","📊 Stats");stats.type="button";
  stats.setAttribute("aria-label","Show results and stats");stats.addEventListener("click",openResults);footer.append(stats);
 }
 const play=el("button","games-button games-button-quiet","Practice");
 play.type="button";play.addEventListener("click",startPractice);footer.append(play);
 return footer;
}
function revealBadges(host){
 if(!state.newAwards?.length)return;
 const wrap=el("div","games-new-awards");
 wrap.append(el("h3","","🏆 New badge"));
 state.newAwards.forEach(a=>{
  const row=el("div","games-award-popup dc-earned-achievement");
  row.append(el("strong","",a.title),el("p","",a.detail));
  wrap.append(row);
 });
 if(!state.authenticated)wrap.append(el("p","games-muted","Sign in to keep it."));
 host.append(wrap);
}
// Cold Case uses a single, immediately committed guess. A hidden second
// confirmation below the suspect list made the first click appear broken.
async function submitColdGuess(name,button){
 if(working||!state||state.finished||state.attempts?.includes(name))return;
 working=true;
 for(const option of document.querySelectorAll("#gameArea .games-suspect"))option.disabled=true;
 button.textContent="…";
 announce("");
 try{
  const previous=state.attempts||[];
  const result=await request("POST","guess",{guess:name,history:previous});
  state={...state,...result};
  if(practice||!state.authenticated)saveStorage(storageKey("cold",practice?"practice":state.day),{day:state.day,attempts:state.attempts,finished:!!state.finished,won:!!state.won});
  if(!practice&&state.won)globalThis.deepCutsRecordGuestWin?.(localStorage,"cold",state.day);
  settleDaily();renderCold();updateArcadeJourney();updateCounter();
  announce(state.won?"Solved in "+state.attempts.length+".":state.finished?"Out of guesses.":"Not it. Clue "+((state.attempts?.length||0)+1)+" unlocked.");
  const target=state.finished?document.querySelector("#gameArea .games-reveal"):document.querySelectorAll("#gameArea .games-clue-open")[(state.clues?.length||1)-1];
  if(target){
   target.tabIndex=-1;
   target.focus({preventScroll:true});
   target.scrollIntoView({behavior:window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"center"});
  }
  if(state.finished){autoResults();await loadBoard();}
 }catch(e){
  announce(e.message,true);
  for(const option of document.querySelectorAll("#gameArea .games-suspect"))if(!option.classList.contains("games-suspect-tried"))option.disabled=false;
  button.textContent="Guess";
 }finally{working=false}
}
function renderCold(){
 const host=$("gameArea");host.replaceChildren();
 const board=el("ol","games-clue-list");
 for(let index=0;index<5;index++){
  const clue=state.clues?.[index],item=el("li","games-clue"+(clue?" games-clue-open":" games-clue-locked"));
  item.append(el("span","games-clue-number",clue?String(index+1):"🔒"));
  const info=el("div","games-clue-info");
  info.append(el("strong","",clue?.label||"Clue "+(index+1)),
   el("p","",clue?.text||"Unlocks after a wrong guess"));
  item.append(info);board.append(item);
 }
 host.append(board);
 if(state.attempts?.length){
  const previous=el("div","games-guess-history");
  previous.append(el("p","games-overline","Guessed"));
  for(const g of state.attempts){
   const chip=el("span","games-guess-chip"+(g===state.solution?.name?" games-guess-right":""));
   chip.append(commanderLink(g));previous.append(chip);
  }
  host.append(previous);
 }
 if(state.finished){
  const result=el("section","games-reveal");
  result.append(el("p","games-overline",state.won?"✓ Solved":"Answer"));
  const answerHeading=el("h2");answerHeading.append(commanderLink(state.solution.name));result.append(answerHeading);
  result.append(el("p","games-reveal-score",state.won?state.attempts.length+"/5 · "+state.score+" pts":"Not solved"));
  const media=el("div","games-reveal-card");
  const art=el("div","games-art-frame");art.append(image(state.solution.name));
  media.append(art);
  const desc=el("div");
  appendLink(desc,"Scryfall ↗",state.solution.scryfall);
  appendLink(desc,"EDHREC decks ↗",state.solution.edhrec);
  media.append(desc);result.append(media);
  result.append(resultActions());host.append(result);revealBadges(host);return;
 }
 const choose=el("section","games-choose-suspect");
 const grid=el("div","games-suspect-grid");
 const tried=new Set(state.attempts||[]);
 for(const name of state.choices||[]){
  const entry=el("div","games-suspect-entry");
  const option=el("button","games-suspect",tried.has(name)?"✗":"Guess");
  option.type="button";
  option.setAttribute("aria-label",tried.has(name)?"Already guessed "+name:"Guess "+name+" and reveal the next clue");
  if(tried.has(name)){
   option.disabled=true;option.classList.add("games-suspect-tried");option.title="Already guessed";
  }else option.addEventListener("click",()=>submitColdGuess(name,option));
  entry.append(commanderLink(name),option);grid.append(entry);
 }
 choose.append(grid);host.append(choose);
}
function move(listIndex,change){
 const other=listIndex+change;
 if(other<0||other>=list.length)return;
 const name=list[listIndex].name;
 [list[listIndex],list[other]]=[list[other],list[listIndex]];
 renderLadder();
 const row=$("ladderRow"+other);
 const direction=change<0?"up":"down";
 const same=row?.querySelector('button[data-move="'+direction+'"]:not(:disabled)');
 const fallback=row?.querySelector(".games-move:not(:disabled)");
 (same||fallback)?.focus();
 const place=other===0?"least used":other===list.length-1?"most used":"position "+(other+1)+" of "+list.length;
 announce("Moved "+name+" "+direction+" to "+place+".");
}
function renderLadder(){
 const host=$("gameArea");host.replaceChildren();
 const byRank=state.metric==="rank";
 host.append(el("h2","",byRank?"Least-used card → most-used card":"Least played → most played"));
 if(!state.finished)host.append(el("p","games-muted",byRank?"By EDHREC card rank. Least used on top.":"By EDHREC decks. Fewest on top."));
 if(state.finished){
  const result=el("section","games-reveal");
  result.append(el("p","games-overline",state.won?"✓ Perfect":"Result"));
  result.append(el("h2","",pairs()+"/10 pairs"));
  result.append(el("p","games-muted",state.score+" pts · data from "+state.snapshot));
  const ordered=el("ol","games-reveal-order");
  for(const c of state.solution||[]){
   const row=el("li","games-rank-reveal");
   const frame=el("span","games-small-art");frame.append(image(c.name));
   const text=el("div");
   const metric=byRank?"Rank #"+Number(c.rank).toLocaleString():Number(c.decks).toLocaleString()+" decks";
   const commanderName=el("strong");commanderName.append(commanderLink(c.name));
    text.append(commanderName,el("span","games-muted",metric));
   row.append(frame,text);
   appendLink(row,"EDHREC ↗",c.edhrec);ordered.append(row);
  }
  result.append(ordered,resultActions());host.append(result);revealBadges(host);return;
 }
 if(!list.length)list=[...(state.cards||[])];
 const current=new Map((state.cards||[]).map(x=>[x.name,x]));
 list=list.filter(x=>current.has(x.name));
 if(list.length!==5)list=[...(state.cards||[])];
 const ordered=el("ol","games-ladder-list");
 for(let index=0;index<list.length;index++){
  const c=list[index],row=el("li","games-ladder-row");row.id="ladderRow"+index;
  const num=el("span","games-ladder-position",index===0?"Least":index===4?"Most":String(index+1));
  const art=el("span","games-small-art");art.append(image(c.name));
  const desc=el("div","games-ladder-name");
   const commanderName=el("strong");commanderName.append(commanderLink(c.name));desc.append(commanderName);
  const controls=el("div","games-move-buttons");
  for(const [label,direction] of [["↑",-1],["↓",1]]){
   const btn=el("button","games-move",label);btn.type="button";
   btn.disabled=index+direction<0||index+direction>=list.length;
   btn.dataset.move=direction<0?"up":"down";
   btn.setAttribute("aria-label","Move "+c.name+(direction<0?" up":" down"));
   btn.addEventListener("click",()=>move(index,direction));controls.append(btn);
  }
  row.append(num,art,desc,controls);ordered.append(row);
 }
 host.append(ordered);
 const submit=el("button","games-button games-button-primary","Submit");
 submit.type="button";submit.addEventListener("click",async()=>{
  if(working)return;working=true;submit.disabled=true;
  try{
   const r=await request("POST","submit",{order:list.map(x=>x.name)});
   state={...state,...r};
   if(!practice&&!state.authenticated)saveStorage(storageKey("ladder",state.day),state);
   if(!practice&&state.won)globalThis.deepCutsRecordGuestWin?.(localStorage,"ladder",state.day);
   announce(state.won?"Perfect order.":pairs()+" of 10 pairs right.");
   settleDaily();renderLadder();updateArcadeJourney();updateCounter();autoResults();await loadBoard();
  }catch(e){announce(e.message,true);submit.disabled=false}
  finally{working=false}
 });host.append(submit);
}
async function loadBoard(){
 const host=$("gamesLeaderboard");if(!host)return;
 if(practice){host.replaceChildren(el("p","games-muted","Practice isn't ranked."));return}
 try{
  const result=await request("GET","board",{game});
  host.replaceChildren();
  const finishes=Number(result.completions);
  if(Number.isInteger(finishes)&&finishes)host.append(el("p","games-muted",finishes+" finish"+(finishes===1?"":"es")+" today"));
  if(!result.leaders?.length)host.append(el("p","games-muted","No finishes yet today."));
  for(let i=0;i<result.leaders.length;i++){
   const entry=result.leaders[i],row=el("div","games-board-row");
   row.append(el("span","",String(i+1).padStart(2,"0")));
   const profile=el("a","", "@"+entry.handle);
   profile.href="/community.html?profile="+encoded(entry.handle);
   row.append(profile,el("strong","",String(entry.score)+" pts"));
   host.append(row);
  }
 }catch{host.replaceChildren(el("p","games-muted","Leaderboard is unavailable right now."))}
}
function startPractice(){
 const rand=new Uint32Array(1);crypto.getRandomValues(rand);
 location.href=location.pathname+"?practice="+((rand[0]%999999998)+1);
}
function setupHub(){
 const status=$("hubDay");
 if(status)status.textContent="NEW PUZZLES EVERY DAY · MIDNIGHT CENTRAL";
 const buttons=document.querySelectorAll("[data-random-practice]");
 for(const button of buttons){
  button.addEventListener("click",()=>{
   const routes={cold:"cold-case",ladder:"obscurity-ladder",cipher:"arcane-cipher",board:"conspiracy-board"};
   const kind=routes[button.dataset.randomPractice];if(!kind)return;
   const n=new Uint32Array(1);crypto.getRandomValues(n);
   location.href="/games/"+kind+".html?practice="+(n[0]%999999998+1);
  });
 }
}
function setup(){
 if(game==="hub")return setupHub();
 const today=dateChicago();
 globalThis.deepCutsPruneStorage?.(localStorage,today,{keep:[storageKey(game,practice?"practice":today)]});
 $("newPractice")?.addEventListener("click",startPractice);
 if(practice){
  const back=$("dailyReturn");if(back){back.hidden=false;back.href=location.pathname}
  const message=$("practiceNote");if(message)message.hidden=false;
 }
 kit()?.howTo({game,auto:!practice,
  lines:game==="cold"?[["🕵️","Name the mystery commander in 5 guesses."],["🔓","Each wrong guess unlocks a clue."],["▣","Tap ▣ to see a card."]]:
   [["🪜","Sort 5 commanders by how often they're played."],["↕️","Use ↑ ↓ to move them. Fewest on top."],["✅","Submit once. Each pair in the right order scores."]],
  example:game==="cold"?{row:"⬛⬛🟩⬜⬜",caption:"Solved on the third clue."}:
   {row:"🟩🟩🟩🟥🟥",caption:"Three spots right."}});
 loadGame();
 // Refresh after midnight or another tab signs in/out.
 document.addEventListener("visibilitychange",()=>{
  if(!document.hidden&&state&&dateChicago()!==state.day&&!practice)loadGame();
 });
 window.addEventListener("deepcuts:profile-change",()=>{if(!practice&&!working)loadGame()});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup,{once:true});
else setup();
