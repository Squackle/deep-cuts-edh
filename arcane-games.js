/* Arcane Cipher / Conspiracy Board. Text-only DOM construction: no raw card
   names in innerHTML and no input-controlled markup. */
(()=>{"use strict";
 const $=id=>document.getElementById(id);
 const game=document.body.dataset.arcaneGame;
 if(!["cipher","board"].includes(game))return;
 const query=new URL(location.href).searchParams;
 // Endless: unranked back-to-back practice words with a local streak.
 const endless=game==="cipher"&&query.has("endless"),practice=query.has("practice")||endless;
 const ENDLESS_KEY="deepcuts:arcane:cipher:endless:v1";
 const randomSeed=()=>{try{const x=new Uint32Array(1);crypto.getRandomValues(x);return (x[0]%999999998)+1}catch{return Math.floor(Math.random()*999999998)+1}};
 const validRunSeed=n=>Number.isSafeInteger(n)&&n>=1&&n<=999999999;
 const count=n=>Number.isSafeInteger(n)&&n>=0?n:0;
 const freshRun=(best=0)=>({seed:randomSeed(),streak:0,points:0,best:count(best),counted:0,over:false});
 const readRun=()=>{
  try{const x=JSON.parse(localStorage.getItem(ENDLESS_KEY)||"null");
   if(x&&validRunSeed(x.seed))return {seed:x.seed,streak:count(x.streak),points:count(x.points),best:count(x.best),counted:Number(x.counted)||0,over:x.over===true};
  }catch{}
  return null;
 };
 const saveRun=()=>{try{localStorage.setItem(ENDLESS_KEY,JSON.stringify(run))}catch{}};
 let run=endless?(readRun()||freshRun()):null;
 if(endless)saveRun();
 let seed=endless?run.seed:practice?Math.max(1,Math.min(999999999,Number(query.get("practice"))||1)):0;
 const name=game==="cipher"?"Arcane Cipher":"Conspiracy Board";
 let state=null,entry="",selected=new Set(),working=false,displayOrder=[];
 const node=(tag,cls="",text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e};
 const link=(name,url,cls="")=>{const a=node("a",cls,name);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a};
 const exactCard=name=>"https://scryfall.com/search?q="+encodeURIComponent('!"'+name+'"');
 const centralDay=(at=new Date())=>globalThis.deepCutsChicagoDate(at);
 // Oct 22 launches a fresh Conspiracy Board edition. Do not replay an
 // anonymous visitor's moves from the retired same-day board into new tiles.
 const boardEdition=game==="board"&&!practice?"v2:":"";
 const memoryKey=day=>"deepcuts:arcane:"+game+":"+(practice?"practice:"+seed:boardEdition+day);
 const readLocal=day=>{try{const x=JSON.parse(localStorage.getItem(memoryKey(day))||"[]");return Array.isArray(x)?x:[]}catch{return []}};
 const writeLocal=(day,history)=>{try{localStorage.setItem(memoryKey(day),JSON.stringify(history))}catch{}};
 /* The answer and score stay server-authoritative; the 16 *positions* are
    local display-only state. A new daily date or practice seed gets a fresh
    cryptographically shuffled layout, retained on refresh in this tab. */
 const boardLayoutKey=day=>"deepcuts:arcane:board-layout:v1:"+(practice?"practice:"+seed:"daily:"+day);
 const randomIndex=max=>{try{const out=new Uint32Array(1);crypto.getRandomValues(out);return out[0]%max}catch{return Math.floor(Math.random()*max)}};
 const reshuffle=items=>{
  const a=[...items];
  for(let i=a.length-1;i>0;i--){const j=randomIndex(i+1);[a[i],a[j]]=[a[j],a[i]]}
  if(a.length>1&&a.every((value,i)=>value===items[i]))[a[0],a[1]]=[a[1],a[0]];
  return a;
 };
 const validLayout=(candidate,tiles)=>Array.isArray(candidate)&&candidate.length===tiles.length&&
  new Set(candidate).size===tiles.length&&candidate.every(x=>tiles.includes(x));
 const saveBoardLayout=(day,order)=>{try{sessionStorage.setItem(boardLayoutKey(day),JSON.stringify(order))}catch{}};
 const initialBoardLayout=data=>{
  const tiles=[...(data.tiles||[])];
  if(!tiles.length)return tiles;
  try{
   const prior=JSON.parse(sessionStorage.getItem(boardLayoutKey(data.day))||"null");
   if(validLayout(prior,tiles))return prior;
  }catch{}
  const fresh=reshuffle(tiles);saveBoardLayout(data.day,fresh);return fresh;
 };
 const msToCentralMidnight=()=>Math.max(1000,(globalThis.deepCutsMsUntilChicagoMidnight?.()||86400000)+30);
 const status=(text,bad=false)=>{const e=$("arcaneMessage");e.textContent=text;e.dataset.kind=bad?"error":"info"};
 const setBusy=busy=>{working=busy;const t=$("arcaneGame");if(t)t.setAttribute("aria-busy",String(busy))};
 function profileKey(){return globalThis.deepCutsReadProfileKey?globalThis.deepCutsReadProfileKey():""}
 async function request(method,action,data={}){
  const url=new URL("/api/arcane-games",location.origin),key=profileKey();
  const opts={method,credentials:"same-origin",cache:"no-store",headers:{"Accept":"application/json"}};
  if(key)opts.headers.Authorization="Bearer "+key;
  if(method==="GET"){url.searchParams.set("action",action);url.searchParams.set("game",game);url.searchParams.set("mode",practice?"practice":"daily");url.searchParams.set("seed",String(seed));
   for(const [k,v] of Object.entries(data))url.searchParams.set(k,typeof v==="string"?v:JSON.stringify(v));
  }else{opts.headers["Content-Type"]="application/json";opts.body=JSON.stringify({action,game,mode:practice?"practice":"daily",seed,day:state?.day,...data})}
  const res=globalThis.deepCutsFetchRetry?await globalThis.deepCutsFetchRetry(url,opts,key):await fetch(url,opts);
  let result;try{result=await res.json()}catch{throw Error("Puzzle server returned an unexpected response. Refresh and retry.")}
  if(!res.ok)throw Error(result.error||"The puzzle could not be reached.");
  return result;
 }
 function buildHistory(){return practice||!state?.authenticated?readLocal(state?.day||centralDay()):[]}
 function iconLegend(){
  const row=node("div","arcane-hint-legend");
  for(const [name,type] of [["Right spot","correct"],["Wrong spot","present"],["Not in word","absent"]]){
   const label=node("span");label.append(node("i","arcane-mini "+type),document.createTextNode(name));row.append(label);
  }
  return row;
 }
 function progress(current,total){
  const rail=node("div","arcane-progress-rail"),fill=node("span");fill.style.width=Math.min(100,Math.round(current/total*100))+"%";rail.append(fill);return rail;
 }
 function title(text,subtitle){
  const h=node("div","arcane-panel-heading");h.append(node("h2","",text),node("p","",subtitle));return h;
 }
 function cipherColorPriority(x){return x==="correct"?3:x==="present"?2:x==="absent"?1:0}
 function renderCipher(root){
  const length=Number(state.wordLength)||5,pattern=state.pattern||"_".repeat(length);
  const fixed=new Map((state.hintLetters||[]).map(item=>[item.index,item.letter]));
  const remaining=length-fixed.size;
  root.append(title("THE LETTER ARCHIVE",length+" letters to uncover · six guesses."),progress(state.attempts,6));
  const board=node("div","arcane-word-grid");
  board.style.setProperty("--cipher-columns",String(pattern.length));
  board.setAttribute("aria-label","Six rows of "+length+"-letter guesses; punctuation is prefilled");
  const known=new Map();
  // Hint letters stay green on the active row and in every subsequent turn.
  for(let i=0;i<6;i++){
   const row=node("div","arcane-word-row"),guess=state.guesses[i];
   const locked=new Map((guess?.locked||(!guess?state.hintLetters?.map(h=>h.index):[])||[]).map(index=>
    [index,fixed.get(index)||state.hintLetters?.find(h=>h.index===index)?.letter]));
   const isCurrent=i===state.attempts&&!state.finished;
   let letter=0,typed=0;
   if(guess?.hint){row.classList.add("arcane-hint-row");row.setAttribute("aria-label","Hint spent one guess and revealed green letters");}
   for(const symbol of pattern){
    if(symbol!=="_"){
     const mark=node("span","arcane-letter arcane-separator",symbol);
     mark.setAttribute("role","img");
     mark.setAttribute("aria-label",symbol===" "?"space":symbol==="-"?"hyphen":"apostrophe");
     row.append(mark);continue;
    }
    const held=locked.get(letter);
    // A hint row shows only its revealed green tiles, not guessed letters.
    const char=guess?.hint?(held||""):guess?guess.guess[letter]||"":held|| (isCurrent?entry[typed++]||"":"");
    const grade=held?"correct":guess&&!guess.hint?guess.feedback[letter]||"":"";
    const tile=node("span","arcane-letter"+(char?" filled":"")+(grade?" "+grade:""),char);
    tile.setAttribute("role","img");
    tile.setAttribute("aria-label",char?(char+", "+(grade==="correct"?"correct position":grade==="present"?"wrong position":"not in answer")):"empty");
    if(held)tile.setAttribute("aria-label",char+", revealed by hint; fixed correct position");
    row.append(tile);
    if(guess&&!guess.hint){
     const prior=known.get(char)||"";
     if(cipherColorPriority(grade)>cipherColorPriority(prior))known.set(char,grade);
    }
    letter++;
   }
   board.append(row);
  }
  for(const {letter} of state.hintLetters||[])known.set(letter,"correct");
  root.append(board,iconLegend());
  if(!state.finished){
   const controls=node("div","arcane-hint-controls");
   const hint=node("button","arcane-hint-button","✦ REVEAL "+state.hintRevealCount+" GREEN "+(state.hintRevealCount===1?"LETTER":"LETTERS")+" · COSTS 1 GUESS");
   hint.type="button";
   hint.disabled=!state.hintAvailable||entry.length>0;
   hint.setAttribute("aria-label",state.hintAvailable?"Reveal "+state.hintRevealCount+" correct letters, spend one guess":"No hints available");
   hint.addEventListener("click",()=>move("hint",{}));
   const summary=node("span","arcane-hint-count","HINTS "+state.hintCount+" / "+state.maxHints);
   controls.append(hint,summary);
   if(!state.hintAvailable){
    const reason=state.hintCount>=state.maxHints?"Hint limit reached":state.attemptsLeft<=1?"Last guess must be played":"All positions are already known";
    controls.append(node("span","arcane-hint-reason",reason));
   }else if(entry.length)controls.append(node("span","arcane-hint-reason","Clear typed letters to use a hint"));
   root.append(controls);
   const kb=node("div","arcane-keyboard");kb.setAttribute("aria-label","On-screen letter keyboard");
   for(const line of ["QWERTYUIOP","ASDFGHJKL","↵ZXCVBNM⌫"]){
    const r=node("div","arcane-key-row");
    const chars=line.startsWith("↵")?["ENTER",..."ZXCVBNM","BACKSPACE"]:[...line];
    for(const char of chars){
     const action=char==="ENTER"?"enter":char==="BACKSPACE"?"backspace":char;
     const key=node("button","arcane-key"+(char.length>1?" special":"")+(known.get(char)?" "+known.get(char):""),char==="BACKSPACE"?"⌫":char==="ENTER"?"ENTER":char);
     key.type="button";key.setAttribute("aria-label",char==="BACKSPACE"?"Delete last letter":char==="ENTER"?"Submit guess":char);
     key.addEventListener("click",()=>inputKey(action));r.append(key);
    }kb.append(r);
   }root.append(kb);
   const note=node("p","games-muted","Fill "+remaining+" open "+(remaining===1?"letter":"letters")+". Green hint letters are locked in. Spaces and punctuation are automatic.");
   note.style.textAlign="center";root.append(note);
  }
  if(state.finished)root.append(reveal());
 }
 function solvedBlock(group,index){
  const section=node("div","arcane-solved-group");
  section.append(node("h3","",group.title),node("p","",group.description));
  const cards=node("div","arcane-solved-cards");
  for(const name of group.cards)cards.append(node("span","",name));
  section.append(cards);return section;
 }
 function renderBoard(root){
  root.append(title("THE CONNECTIONS BOARD","Choose four cards with one shared secret."));
  const counter=node("div","arcane-counter");counter.append(node("strong","",state.solved.length+" OF 4 CONNECTIONS"));
  const markers=node("div","arcane-attempts");markers.setAttribute("aria-label",state.remaining+" mistakes remaining");
  for(let i=0;i<4;i++)markers.append(node("span",i<state.remaining?"":"spent"));counter.append(markers);
  root.append(counter,progress(state.solved.length,4));
  if(state.solved.length){
   const completed=node("div","arcane-solved");
   state.solved.forEach((g,i)=>completed.append(solvedBlock(g,i)));root.append(completed);
  }
  const solvedNames=new Set(state.solved.flatMap(g=>g.cards));
  const remain=(displayOrder.length?displayOrder:state.tiles).filter(n=>!solvedNames.has(n));
  if(!state.finished){
   const grid=node("div","arcane-board-grid");grid.setAttribute("aria-label","Select four Magic card names that belong together");
   for(const card of remain){
    const item=node("div","arcane-card"+(selected.has(card)?" selected":""));
    const b=node("button","",card);b.type="button";b.setAttribute("aria-pressed",String(selected.has(card)));
    b.addEventListener("keydown",event=>{
     if(event.key===" "||event.key==="Enter")event.preventDefault();
    });
    b.addEventListener("keyup",event=>{
     if(event.key!==" "&&event.key!=="Enter")return;
     event.preventDefault();
     toggleCard(card);
    });
    b.addEventListener("click",event=>{
     if(event.detail===0)return;
     toggleCard(card);
    });
    const cardLink=link("VIEW CARD ↗",exactCard(card));
    cardLink.setAttribute("aria-label","View "+card+" on Scryfall (new tab)");
    item.append(b,cardLink);grid.append(item);
   }root.append(grid);
   const actions=node("div","arcane-game-actions");
   const send=node("button","arcane-action primary","SUBMIT GROUP · "+selected.size+"/4");send.type="button";send.disabled=selected.size!==4||working;
   send.addEventListener("click",submitBoard);actions.append(send);
   const shuffle=node("button","arcane-action secondary","SHUFFLE");shuffle.type="button";shuffle.addEventListener("click",()=>{
    const list=reshuffle(remain);
    displayOrder=[...state.tiles.filter(n=>solvedNames.has(n)),...list];
    saveBoardLayout(state.day,displayOrder);render();
   });actions.append(shuffle);
   const clear=node("button","arcane-action secondary","CLEAR");clear.type="button";clear.disabled=!selected.size;
   clear.addEventListener("click",()=>{selected.clear();render()});actions.append(clear);root.append(actions);
   root.append(node("p","games-muted","Mistakes remaining: "+state.remaining+". Card links open separately and do not select a tile."));
  }else{if(!state.won&&state.answerGroups){
   const lost=node("div","arcane-solved");
   lost.append(node("p","games-muted","The undiscovered connections:"));
   state.answerGroups.filter(g=>!state.solved.some(s=>s.title===g.title)).forEach((g,i)=>lost.append(solvedBlock(g,i)));
   root.append(lost);
  }root.append(reveal());}
 }
 function reveal(){
  const section=node("section","arcane-reveal");
  section.append(node("span","arcane-seal",state.won?"✓ CASE CLEARED":"CASE FILE CLOSED"));
  if(game==="cipher"){
   section.append(node("h3","",state.answer?.word||"Cipher closed"));
   if(state.assisted)section.append(node("p","arcane-assisted","ASSISTED · "+state.hintCount+" HINT"+(state.hintCount===1?"":"S")+" USED"));
   section.append(node("div","arcane-result-score",state.score+" / 100 POINTS"));
   section.append(node("p","",state.answer?.definition||""));
   const example=typeof state.answer?.example==="string"?state.answer.example:"";
   if(state.answer?.scryfall&&(state.answer.word||example))section.append(link(example?"EXPLORE "+example.toUpperCase()+" ON SCRYFALL ↗":"BROWSE "+state.answer.word+" CREATURES ON SCRYFALL ↗",state.answer.scryfall));
  }else{
   section.append(node("h3","",state.won?"All four connections found!":"The evidence is complete."));
   section.append(node("div","arcane-result-score",state.score+" / 100 POINTS"));
   section.append(node("p","",state.won?"Solved in "+state.attempts+" group selections with "+state.mistakes+" mistake"+(state.mistakes===1?"":"s")+".":"You discovered "+state.solved.length+" of four connections before your fourth mistake."));
  }
  if(endless){section.append(endlessSummary());return section;}
  const actions=node("div","arcane-game-actions");
  const copy=node("button","arcane-copy","COPY SPOILER-FREE RESULT ↗");copy.type="button";copy.addEventListener("click",share);actions.append(copy);
  const other=node("a","arcane-action secondary",game==="cipher"?"TRY CONSPIRACY BOARD ↗":"TRY ARCANE CIPHER ↗");
  other.href=game==="cipher"?"/games/conspiracy-board.html":"/games/arcane-cipher.html";actions.append(other);
  section.append(actions);return section;
 }
 function endlessStats(){
  const line=node("div","arcane-endless-stats","🔥 "+run.streak+" · ★ "+run.points+" · 🏆 "+run.best);
  line.setAttribute("aria-label","Streak "+run.streak+", "+run.points+" points, best streak "+run.best);
  return line;
 }
 function endlessSummary(){
  const wrap=node("div","arcane-endless");
  wrap.append(endlessStats());
  const actions=node("div","arcane-game-actions");
  const next=node("button","arcane-action",run.over?"↻ NEW RUN":"NEXT WORD →");next.type="button";next.id="arcaneEndlessNext";
  next.addEventListener("click",nextEndless);actions.append(next);wrap.append(actions);
  return wrap;
 }
 // Count a finished word once, even across reloads.
 function settleEndless(){
  if(!endless||!state?.finished||run.counted===run.seed)return;
  run.counted=run.seed;
  if(state.won){run.streak++;run.points+=Number(state.score)||0;run.best=Math.max(run.best,run.streak)}
  else run.over=true;
  saveRun();
 }
 function nextEndless(){
  if(!endless||working||!state?.finished)return;
  try{localStorage.removeItem(memoryKey(state.day))}catch{}
  if(run.over)run=freshRun(run.best);
  else run.seed=randomSeed();
  saveRun();seed=run.seed;state=null;load();
 }
 function render(focus){
  if(!state)return;
  const host=$("arcaneGame");host.replaceChildren();
  if(game==="cipher")renderCipher(host);else renderBoard(host);
  if(focus?.card){
   const button=[...host.querySelectorAll(".arcane-card button")].find(item=>item.textContent===focus.card);
   button?.focus({preventScroll:true});
  }
  $("arcaneDay").textContent=endless?"∞ ENDLESS · 🔥 "+run.streak:(practice?"PRACTICE CASE":"TODAY'S FILE")+" · "+state.day+" CENTRAL";
  $("arcaneProgress").textContent=state.finished?"CASE COMPLETE":game==="cipher"?"GUESS "+(state.attempts+1)+" / 6":"GROUPS "+state.solved.length+" / 4";
  const banner=$("arcaneAccount");
  if(endless)banner.textContent="∞ Unranked · streak kept on this device";
  else if(practice)banner.textContent="PRACTICE · No scores, badges, or leaderboard entries are saved.";
  else if(state.authenticated)banner.textContent="✓ Investigator signed in · daily scores and badges saved to your profile";
  else {banner.replaceChildren();banner.append(link("Sign in to your profile","/profile#account"),document.createTextNode(" to save daily scores and trophies. Playing without an account is free."));banner.querySelector("a").target="_self";}
  const awards=$("arcaneAwards");awards.replaceChildren();
  if(state.newBadges?.length)for(const b of state.newBadges){const wrap=node("div","arcane-new-badge");wrap.append(node("strong","",b.title),node("span","",b.detail));awards.append(wrap);}
  if(state.finished){const existing=state.badges||[];if(existing.length){const wrap=node("div","arcane-new-badge");wrap.append(node("strong","","Your investigator trophies"));wrap.append(node("span","",existing.map(x=>x.title).join(" · ")));awards.append(wrap)}}
 }
 function updateArcadeJourney(){
  if(!state||endless)return;
  window.DeepCutsArcade?.record(game,{
   mode:practice?"practice":"daily",seed,day:state.day,finished:!!state.finished,
   score:state.score,progress:Number(state.attempts)||0
  });
 }
 function inputKey(key){
  if(working||!state||state.finished||game!=="cipher")return;
  if(key==="enter"){submitCipher();return}
  if(key==="backspace")entry=entry.slice(0,-1);
  else if(/^[A-Za-z]$/.test(key)&&entry.length<(state.wordLength||5)-(state.hintLetters?.length||0))entry+=key.toUpperCase();
  else return;
  status("");render();
 }
 function toggleCard(card){
  if(working||state?.finished||game!=="board")return;
  if(selected.has(card))selected.delete(card);
  else if(selected.size<4)selected.add(card);
  else {status("Four cards maximum. Submit or deselect one first.",true);return}
  status(selected.has(card)?card+" selected. "+selected.size+" of 4.":card+" cleared. "+selected.size+" of 4.");
  render({card});
 }
 async function move(action,payload){
  if(working||!state||state.finished)return;setBusy(true);
  try{
   const before=buildHistory();
   const updated=await request("POST",action,{...payload,...((practice||!state.authenticated)?{history:before}:{})});
   state={...state,...updated};settleEndless();
   if(practice||!state.authenticated)writeLocal(state.day,[...before,game==="cipher"?(action==="hint"?"!HINT":payload.guess):payload.cards]);
   if(!practice&&state.won)globalThis.deepCutsRecordGuestWin?.(localStorage,game,state.day);
   selected.clear();entry="";render();updateArcadeJourney();
   if(state.finished){status(state.won?"Case solved. Outstanding investigation!":"Case closed. Review the revealed answer below.");loadLeaderboard();}
   else if(game==="board")status(state.oneAway?"One away! Three of those cards share an unsolved connection.":state.solved.length?"Correct group filed. Keep investigating.":"Not quite. Review the four cards and try again.",!state.oneAway&&state.remaining<4);
   else status(action==="hint"?"Hint recorded: green letters revealed. One guess spent.":"Guess recorded. The next line is ready.");
  }catch(e){status(e.message,true);if(/another tab|already finished|changed|submitted/i.test(e.message))load();}
  finally{setBusy(false)}
 }
 function submitCipher(){
  const locked=new Map((state?.hintLetters||[]).map(item=>[item.index,item.letter]));
  const length=(state?.wordLength||5),required=length-locked.size;
  if(entry.length!==required){status("Fill the remaining "+required+" letters before submitting.",true);return}
  let typed=0,guess="";
  for(let i=0;i<length;i++)guess+=locked.get(i)||entry[typed++];
  if(state?.guesses?.some(g=>g.guess===guess)){status("You have already tried that word.",true);return}
  move("guess",{guess});
 }
 function submitBoard(){
  if(selected.size!==4){status("Select exactly four cards.",true);return}
  move("group",{cards:[...selected]});
 }
 function guestExtras(host){
  if(practice)return;
  const today=centralDay();
  const streak=globalThis.deepCutsReadGuestStreak?.(localStorage,game,today);
  if(streak?.count)host.append(node("p","games-muted","Guest streak on this device: "+streak.count+" day"+(streak.count===1?"":"s")+(streak.lastDay===today?" including today":" through "+streak.lastDay)+"."));
  if(globalThis.deepCutsMsUntilChicagoMidnight&&globalThis.deepCutsFormatCountdown)host.append(node("p","games-muted","Next Central midnight puzzle in "+globalThis.deepCutsFormatCountdown(globalThis.deepCutsMsUntilChicagoMidnight())+"."));
 }
 async function loadLeaderboard(){
  if(endless){$("arcaneBoard").replaceChildren(node("p","games-muted","🏆 Best endless streak on this device: "+run.best));return;}
  if(practice){$("arcaneBoard").replaceChildren(node("p","games-muted","Practice mode has no leaderboard."));return;}
  const host=$("arcaneBoard");
  try{
   const data=await request("GET","board");host.replaceChildren();
   const finishes=Number(data.completions);
   if(Number.isInteger(finishes))host.append(node("p","games-muted",finishes+" signed-in finish"+(finishes===1?"":"es")+" today."));
   if(!data.leaders?.length)host.append(node("p","games-muted","No signed-in investigator has finished today's puzzle yet. Your guest result stays on this device."));
   data.leaders.forEach((r,i)=>{const row=node("div","arcane-leader-row");
    row.append(node("span","",String(i+1).padStart(2,"0")+" · "+r.handle+(r.assisted?" · Assisted":"")),node("strong","",r.score+" PTS"));host.append(row)});
   guestExtras(host);
  }catch{host.replaceChildren(node("p","games-muted","Investigator board is temporarily unavailable."))}
 }
 async function load(){
  if(working)return;
  setBusy(true);status("");
  const host=$("arcaneGame");host.replaceChildren(node("p","games-loading","Unsealing today's puzzle…"));
  try{
   const history=(practice||!profileKey())?readLocal(centralDay()):[];
   const data=await request("GET","state",{history});
   state=data;settleEndless();entry="";selected.clear();displayOrder=game==="board"?initialBoardLayout(data):[...(data.tiles||[])];render();updateArcadeJourney();
   setBusy(false); // The puzzle is playable even if leaderboard retrieval is slow.
   await loadLeaderboard();
  }catch(e){status(e.message,true);host.replaceChildren(node("p","games-muted","The case cannot be opened yet. Please try again shortly."))}
  finally{setBusy(false)}
 }
 function share(){
  if(!state?.finished)return;
  const marks=game==="cipher"?state.guesses.map(g=>g.feedback.map(x=>x==="correct"?"🟩":x==="present"?"🟨":"⬛").join("")).join("\n"):
   "🧩 "+state.solved.length+"/4 groups · "+state.mistakes+" mistakes";
  const score=state.won?state.score+"/100":"X/100";
  const url=location.origin+(game==="cipher"?"/games/arcane-cipher.html":"/games/conspiracy-board.html");
  const text=name+" · "+state.day+"\n"+(practice?"PRACTICE · ":"")+score+"\n"+marks+"\n"+url;
 const mobile=window.matchMedia?.("(max-width: 700px)").matches;
  if(mobile&&navigator.share){
   navigator.share({text}).then(()=>status("Spoiler-free result shared.")).catch(error=>{if(error?.name!=="AbortError")copyFallback(text)});
   return;
  }
  if(navigator.clipboard?.writeText)navigator.clipboard.writeText(text).then(()=>status("Spoiler-free result copied.")).catch(()=>copyFallback(text));
  else copyFallback(text);
 }
 function copyFallback(text){
  const area=node("textarea");area.value=text;area.style.width="100%";area.rows=5;$("arcaneAwards").replaceChildren(area);area.select();status("Select and copy the result shown below.");
 }
 async function beginPractice(){
  if(working)return;
  if(game==="board"){
   setBusy(true);const button=$("arcanePractice");button.disabled=true;
   try{
    const answer=await request("GET","new-practice",{previousTiles:state?.tiles||[]});
    if(!Number.isSafeInteger(answer.seed)||answer.seed<1||answer.seed>999999999)throw Error("Practice generator returned an invalid round.");
    location.href=location.pathname+"?practice="+answer.seed;
   }catch(e){status(e.message||"Could not start a fresh practice round.",true);button.disabled=false;setBusy(false)}
   return;
  }
  let n;try{const x=new Uint32Array(1);crypto.getRandomValues(x);n=(x[0]%999999998)+1}catch{n=(Math.floor(Math.random()*999999998)+1)}
  location.href=location.pathname+"?practice="+n;
 }
 function setup(){
  const today=centralDay();
  globalThis.deepCutsPruneStorage?.(localStorage,today,{keep:[memoryKey(practice?"practice":today),...(endless?[ENDLESS_KEY]:[])]});
  $("arcanePractice").addEventListener("click",beginPractice);
  if(practice){$("arcaneReturn").hidden=false;$("arcanePracticeNote").hidden=endless;}
  const endlessLink=$("arcaneEndless");if(endlessLink)endlessLink.hidden=endless;
  window.addEventListener("keydown",e=>{
   if(endless&&state?.finished&&e.key==="Enter"&&!/INPUT|TEXTAREA|SELECT|BUTTON|A/.test(e.target?.tagName||"")){e.preventDefault();nextEndless();return}
   if(game!=="cipher"||!state||state.finished||e.ctrlKey||e.altKey||e.metaKey||/INPUT|TEXTAREA|SELECT|BUTTON|A/.test(e.target?.tagName||""))return;
   if(e.key==="Enter"){e.preventDefault();inputKey("enter")}
   else if(e.key==="Backspace"){e.preventDefault();inputKey("backspace")}
   else if(/^[A-Za-z]$/.test(e.key)){e.preventDefault();inputKey(e.key)}
  });
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!practice&&state&&centralDay()!==state.day)load()});
  // A tab left open overnight must switch to the new daily case even if the
  // visitor never hides the tab or refreshes it.
  if(!practice){
   const refreshDay=()=>{if(!document.hidden&&!working&&state&&centralDay()!==state.day)load()};
   const scheduleMidnight=()=>window.setTimeout(()=>{refreshDay();scheduleMidnight()},msToCentralMidnight());
   scheduleMidnight();
   window.setInterval(refreshDay,60000); // Sleep/wake and system-clock-change fallback.
  }
  window.addEventListener("deepcuts:profile-change",()=>{if(!practice&&!working)load()});
  load();
 }
 if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",setup,{once:true});else setup();
})();
