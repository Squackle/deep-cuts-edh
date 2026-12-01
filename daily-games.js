/* The two Deep Cuts EDH daily puzzles. Server owns the correct answers;
   localStorage only remembers anonymous play, never earns profile trophies. */
const $=id=>document.getElementById(id);
const game=document.body.dataset.dailyGame||"hub";
const gameNames={cold:"Cold Case",ladder:"Obscurity Ladder"};
let state=null,selected="",list=[],working=false,played=false;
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
function fullUrl(){
 return location.origin+(game==="cold"?"/games/cold-case.html":"/games/obscurity-ladder.html");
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
 if(practice)banner.textContent="PRACTICE · No profile scores, badges, or leaderboard entries are saved.";
 else if(status?.authenticated)banner.textContent="✓ Investigator signed in · daily scores and badges save to your profile";
 else{
  const signIn=el("a","games-signin-link","Sign in to your profile");
  signIn.href="/profile#account";
  banner.replaceChildren(signIn,document.createTextNode(" to save achievements. You can still play free without an account."));
 }
}
function renderAwards(awards){
 const holder=$("gameAwards");if(!holder)return;
 holder.replaceChildren();
 if(!awards?.length)return;
 holder.append(el("h3","games-awards-title","Your investigation credentials"));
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
 if(host)host.replaceChildren(el("p","games-loading","Opening today's case files…"));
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
  panelStatus(state);renderAwards(state.awards||[]);
  const label=$("dailyDateLabel");if(label)label.textContent=practice?"PRACTICE CASE · NO BADGES":"TODAY'S FILE · "+state.day+" (CENTRAL)";
  const counter=$("gamesProgress");if(counter){
   counter.textContent=game==="cold"?(state.finished?"CASE CLOSED":"GUESS "+Math.min(5,(state.attempts?.length||0)+1)+" OF 5"):
    state.finished?"VERDICT FILED":"SORT 5 COMMANDERS";
  }
  if(game==="cold")renderCold();else if(game==="ladder")renderLadder();
  updateArcadeJourney();
  await loadBoard();
 }catch(e){
  announce(e.message,true);
  if(host)host.replaceChildren(el("p","games-muted","Unable to load the daily case. Try again shortly."));
 }finally{working=false}
}
function dateChicago(at=new Date()){
 return globalThis.deepCutsChicagoDate(at);
}
async function publishResult(value){
 const mobile=window.matchMedia?.("(max-width: 700px)").matches;
 if(mobile&&navigator.share){
  try{await navigator.share({text:value});announce("Shared your spoiler-free result.");return}catch(error){if(error?.name==="AbortError")return}
 }
 try{
  await navigator.clipboard.writeText(value);
  announce("Copied! Share your result without revealing the answer.");
 }catch{
  const area=el("textarea","games-copy-fallback");area.value=value;
  document.querySelector(".games-result-actions")?.append(area);area.select();announce("Select and copy your result from the text box.");
 }
}
function shareText(){
 const name=gameNames[game],done=state.finished;
 if(!done)return "";
 const score=game==="cold"?(state.won?(state.attempts||[]).length+"/5":"X/5"):(state.score||0)+"/100";
 const icons=game==="cold"?(state.attempts||[]).map(n=>state.solution?.name===n?"🟩":"🟨").join(""):"🪜 "+Math.round((state.score||0)/10)+"/10";
 return "Deep Cuts EDH — "+name+"\n"+(practice?"PRACTICE · ":"")+state.day+" · "+score+"\n"+icons+"\n"+fullUrl();
}
function resultActions(){
 const footer=el("div","games-result-actions");
 const share=el("button","games-button games-button-primary","COPY SPOILER-FREE RESULT");
 share.type="button";share.addEventListener("click",()=>publishResult(shareText()));
 footer.append(share);
 const play=el("button","games-button games-button-quiet","TRY A PRACTICE PUZZLE ↗");
 play.type="button";play.addEventListener("click",startPractice);footer.append(play);
 const other=el("a","games-link",game==="cold"?"TRY OBSCURITY LADDER ↗":"TRY COLD CASE ↗");
 other.href=game==="cold"?"/games/obscurity-ladder.html":"/games/cold-case.html";footer.append(other);
 return footer;
}
function revealBadges(host){
 if(!state.newAwards?.length)return;
 const wrap=el("div","games-new-awards");
 wrap.append(el("h3","","🏆 New achievement unlocked!"));
 state.newAwards.forEach(a=>{
  const row=el("div","games-award-popup dc-earned-achievement");
  row.append(el("strong","",a.title),el("p","",a.detail));
  wrap.append(row);
 });
 if(!state.authenticated)wrap.append(el("p","games-muted","Save your achievements by signing in."));
 host.append(wrap);
}
// Cold Case uses a single, immediately committed guess. A hidden second
// confirmation below the suspect list made the first click appear broken.
async function submitColdGuess(name,button){
 if(working||!state||state.finished||state.attempts?.includes(name))return;
 working=true;
 for(const option of document.querySelectorAll("#gameArea .games-suspect"))option.disabled=true;
 button.textContent="CHECKING…";
 announce("Checking "+name+" against the evidence…");
 try{
  const previous=state.attempts||[];
  const result=await request("POST","guess",{guess:name,history:previous});
  state={...state,...result};
  if(practice||!state.authenticated)saveStorage(storageKey("cold",practice?"practice":state.day),{day:state.day,attempts:state.attempts,finished:!!state.finished,won:!!state.won});
  if(!practice&&state.won)globalThis.deepCutsRecordGuestWin?.(localStorage,"cold",state.day);
  renderCold();updateArcadeJourney();
  const counter=$("gamesProgress");
  if(counter)counter.textContent=state.finished?"CASE CLOSED":"GUESS "+Math.min(5,(state.attempts?.length||0)+1)+" OF 5";
  announce(state.won?"That's our suspect! Case closed.":state.finished?"All leads exhausted. The suspect has been revealed.":"Incorrect suspect. Evidence "+String((state.attempts?.length||0)+1).padStart(2,"0")+" has been unsealed.");
  const target=state.finished?document.querySelector("#gameArea .games-reveal"):document.querySelectorAll("#gameArea .games-clue-open")[(state.clues?.length||1)-1];
  if(target){
   target.tabIndex=-1;
   target.focus({preventScroll:true});
   target.scrollIntoView({behavior:window.matchMedia?.("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"center"});
  }
  if(state.finished)await loadBoard();
 }catch(e){
  announce(e.message,true);
  for(const option of document.querySelectorAll("#gameArea .games-suspect"))if(!option.classList.contains("games-suspect-tried"))option.disabled=false;
  button.textContent="GUESS";
 }finally{working=false}
}
function renderCold(){
 const host=$("gameArea");host.replaceChildren();
 const archive=el("div","games-dossier-head");
 archive.append(el("span","games-file-id","CASE ID · "+state.day),el("span","games-incident","UNKNOWN COMMANDER"));
 host.append(archive);
 const board=el("ol","games-clue-list");
 for(let index=0;index<5;index++){
  const clue=state.clues?.[index],item=el("li","games-clue"+(clue?" games-clue-open":" games-clue-locked"));
  item.append(el("span","games-clue-number",String(index+1).padStart(2,"0")));
  const info=el("div","games-clue-info");
  info.append(el("strong","",clue?.label||"SEALED EVIDENCE"),
   el("p","",clue?.text||"Unseal after the next incorrect guess."));
  item.append(info);board.append(item);
 }
 host.append(board);
 if(state.attempts?.length){
  const previous=el("div","games-guess-history");
  previous.append(el("p","games-overline","YOUR EARLIER SUSPECTS"));
  for(const g of state.attempts){
   const chip=el("span","games-guess-chip"+(g===state.solution?.name?" games-guess-right":""));
   chip.append(commanderLink(g));previous.append(chip);
  }
  host.append(previous);
 }
 if(state.finished){
  const result=el("section","games-reveal");
  result.append(el("p","games-overline",state.won?"✓ CASE SOLVED":"CASE CLOSED · ANSWER REVEALED"));
  const answerHeading=el("h2");answerHeading.append(commanderLink(state.solution.name));result.append(answerHeading);
  result.append(el("p","games-reveal-score",state.won?"Solved in "+state.attempts.length+" of 5 guesses · "+state.score+" points":"The commander evaded all five guesses."));
  const media=el("div","games-reveal-card");
  const art=el("div","games-art-frame");art.append(image(state.solution.name));
  media.append(art);
  const desc=el("div");desc.append(el("p","games-muted","Meet today's forgotten commander."));
  appendLink(desc,"VIEW CARD ON SCRYFALL ↗",state.solution.scryfall);
  appendLink(desc,"DISCOVER ITS EDHREC DECKS ↗",state.solution.edhrec);
  media.append(desc);result.append(media);
  result.append(resultActions());host.append(result);revealBadges(host);return;
 }
 const choose=el("section","games-choose-suspect");
 choose.append(el("h2","","Name your suspect"));
 choose.append(el("p","games-muted","Tap GUESS beside a commander to submit that guess immediately. Every incorrect guess reveals the next clue. Open the commander name separately to view its Scryfall card."));
 const grid=el("div","games-suspect-grid");
 const tried=new Set(state.attempts||[]);
 for(const name of state.choices||[]){
  const entry=el("div","games-suspect-entry");
  const option=el("button","games-suspect",tried.has(name)?"USED":"GUESS");
  option.type="button";
  option.setAttribute("aria-label",tried.has(name)?"Already guessed "+name:"Guess "+name+" and reveal the next clue");
  if(tried.has(name)){
   option.disabled=true;option.classList.add("games-suspect-tried");option.title="Already questioned";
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
 const intro=el("div","games-dossier-head");
 intro.append(el("span","games-file-id","EVIDENCE ORDER · "+state.day),el("span","games-incident","OBSCURITY LADDER"));
 host.append(intro);
 const byRank=state.metric==="rank";
 host.append(el("h2","",byRank?"Least-used card → most-used card":"Least played → most played"));
 host.append(el("p","games-muted",byRank?
  "Use ↑ and ↓ to arrange these legendary cards by their Scryfall EDHREC usage rank. Higher rank numbers mean less-used cards in Commander decks; these are NOT deck-as-commander counts.":
  "Use ↑ and ↓ to move commanders. Put the fewest EDHREC-listed Commander decks at the top."));
 if(state.finished){
  const result=el("section","games-reveal");
  result.append(el("p","games-overline",state.won?"✓ PERFECT ORDER":"VERDICT DELIVERED"));
  result.append(el("h2","",state.score+"/100 POINTS"));
  result.append(el("p","games-muted",(state.correctPairs??Math.round(state.score/10))+
    " of 10 pairs in the correct order. "+(state.sourceExplanation||"")+
    " Data snapshot: "+state.snapshot+"; rankings are not live."));
  const ordered=el("ol","games-reveal-order");
  for(const c of state.solution||[]){
   const row=el("li","games-rank-reveal");
   const frame=el("span","games-small-art");frame.append(image(c.name));
   const text=el("div");
   const metric=byRank?"Scryfall EDHREC card rank #"+Number(c.rank).toLocaleString():Number(c.decks).toLocaleString()+" EDHREC commander decks";
   const commanderName=el("strong");commanderName.append(commanderLink(c.name));
    text.append(commanderName,el("span","games-muted",metric));
   row.append(frame,text);
   appendLink(row,"SOURCE ↗",c.edhrec);ordered.append(row);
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
  const num=el("span","games-ladder-position",index===0?"LEAST":index===4?"MOST":String(index+1));
  const art=el("span","games-small-art");art.append(image(c.name));
  const desc=el("div","games-ladder-name");
   const commanderName=el("strong");commanderName.append(commanderLink(c.name));desc.append(commanderName);
  desc.append(el("span","games-muted","Commander"));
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
 const submit=el("button","games-button games-button-primary","FILE MY FINAL ORDER ↗");
 submit.type="button";submit.addEventListener("click",async()=>{
  if(working)return;working=true;submit.disabled=true;
  try{
   const r=await request("POST","submit",{order:list.map(x=>x.name)});
   state={...state,...r};
   if(!practice&&!state.authenticated)saveStorage(storageKey("ladder",state.day),state);
   if(!practice&&state.won)globalThis.deepCutsRecordGuestWin?.(localStorage,"ladder",state.day);
   announce(state.won?"Perfect line-up! You're a true investigator.":"Verdict filed. Check the official popularity order below.");
   renderLadder();updateArcadeJourney();await loadBoard();
  }catch(e){announce(e.message,true);submit.disabled=false}
  finally{working=false}
 });host.append(submit);
}
function guestStreakLine(){
 if(practice||!globalThis.deepCutsReadGuestStreak)return null;
 const streak=globalThis.deepCutsReadGuestStreak(localStorage,game,dateChicago());
 if(!streak.count)return null;
 const when=streak.lastDay===dateChicago()?"including today":"through "+streak.lastDay;
 return el("p","games-muted","Guest streak on this device: "+streak.count+" day"+(streak.count===1?"":"s")+" ("+when+"). Sign in to save it to your profile.");
}
function countdownLine(){
 if(!globalThis.deepCutsMsUntilChicagoMidnight||!globalThis.deepCutsFormatCountdown)return null;
 return el("p","games-muted","Next Central midnight puzzle in "+globalThis.deepCutsFormatCountdown(globalThis.deepCutsMsUntilChicagoMidnight())+".");
}
async function loadBoard(){
 const host=$("gamesLeaderboard");if(!host)return;
 if(practice){host.replaceChildren(el("p","games-muted","Practice scores do not appear on the daily board."));return}
 try{
  const result=await request("GET","board",{game});
  host.replaceChildren();
  const finishes=Number(result.completions);
  if(Number.isInteger(finishes))host.append(el("p","games-muted",finishes+" signed-in finish"+(finishes===1?"":"es")+" today."));
  if(!result.leaders?.length)host.append(el("p","games-muted","No signed-in investigator has finished today's puzzle yet. Your guest result stays on this device."));
  for(let i=0;i<result.leaders.length;i++){
   const entry=result.leaders[i],row=el("div","games-board-row");
   row.append(el("span","",String(i+1).padStart(2,"0")));
   const profile=el("a","", "@"+entry.handle);
   profile.href="/community.html?profile="+encoded(entry.handle);
   row.append(profile,el("strong","",String(entry.score)+" pts"));
   host.append(row);
  }
  const streak=guestStreakLine();if(streak)host.append(streak);
  const countdown=countdownLine();if(countdown)host.append(countdown);
 }catch{host.replaceChildren(el("p","games-muted","The daily investigator board is temporarily unavailable."))}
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
 loadGame();
 // Refresh after midnight or another tab signs in/out.
 document.addEventListener("visibilitychange",()=>{
  if(!document.hidden&&state&&dateChicago()!==state.day&&!practice)loadGame();
 });
 window.addEventListener("deepcuts:profile-change",()=>{if(!practice&&!working)loadGame()});
}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup,{once:true});
else setup();
