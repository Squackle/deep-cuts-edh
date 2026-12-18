/* Shared pieces for the four daily puzzles: the "?" how-to sheet, the end of
   game results sheet (stats, guess chart, countdown) and spoiler-free share
   text. Stats live on this device only and never affect scores or rankings.
   Built with DOM APIs only; no HTML strings. */
(()=>{"use strict";
 const GAMES={
  cold:{name:"Cold Case",path:"/games/cold-case"},
  ladder:{name:"Obscurity Ladder",path:"/games/obscurity-ladder"},
  cipher:{name:"Arcane Cipher",path:"/games/arcane-cipher"},
  board:{name:"Conspiracy Board",path:"/games/conspiracy-board"}
 };
 const ORDER=["cold","ladder","cipher","board"];
 // Puzzle #1 is the Arcade's first daily, October 13 2026 (Central).
 const EPOCH=Date.UTC(2026,9,13);
 const DAY=/^\d{4}-\d{2}-\d{2}$/;
 const number=day=>DAY.test(day||"")?Math.floor((Date.parse(day+"T00:00:00Z")-EPOCH)/86400000)+1:0;
 const hostName=()=>{try{return location.host||"deep-cuts-edh.pages.dev"}catch{return "deep-cuts-edh.pages.dev"}};
 const shortLink=game=>hostName()+(GAMES[game]?.path||"/games");

 /* Share text: name, puzzle number and score on one line, the colored rows,
    then a bare link (no https://, no .html) so it reads cleanly in chats. */
 function shareText({game,day,practice=false,endless=false,score="",rows=[]}){
  const label=(GAMES[game]?.name||"Deep Cuts")+(endless?" ∞":practice?" practice":number(day)>0?" #"+number(day):"");
  return [label+(score?" "+score:""),...rows.filter(Boolean),shortLink(game)].join("\n");
 }

 // Local stats: {days:{"YYYY-MM-DD":[won 0|1, bucket]}}. First result per day wins.
 const statsKey=game=>"deepcuts:stats:v1:"+game;
 const store=()=>{try{return globalThis.localStorage||null}catch{return null}};
 function readStats(game){
  try{const x=JSON.parse(store()?.getItem(statsKey(game))||"null");if(x&&x.days&&typeof x.days==="object")return x}catch{}
  return {days:{}};
 }
 function recordResult(game,day,{won,bucket}){
  if(!GAMES[game]||!DAY.test(day||""))return readStats(game);
  const stats=readStats(game);
  if(!stats.days[day]){
   stats.days[day]=[won?1:0,Number.isInteger(bucket)?bucket:-1];
   const days=Object.keys(stats.days).sort();
   for(const old of days.slice(0,Math.max(0,days.length-400)))delete stats.days[old];
   try{store()?.setItem(statsKey(game),JSON.stringify(stats))}catch{}
  }
  return stats;
 }
 const nextDay=day=>new Date(Date.parse(day+"T00:00:00Z")+86400000).toISOString().slice(0,10);
 function summarize(game,today,size){
  const days=readStats(game).days,keys=Object.keys(days).filter(d=>DAY.test(d)).sort();
  const dist=Array(size).fill(0);let wins=0,best=0,run=0,prev="";
  for(const day of keys){
   const [won,bucket]=days[day]||[];
   if(won){wins++;run=prev&&nextDay(prev)===day&&run>0?run+1:1}else run=0;
   prev=day;best=Math.max(best,run);
   if(Number.isInteger(bucket)&&bucket>=0&&bucket<size)dist[bucket]++;
  }
  const guest=globalThis.deepCutsReadGuestStreak?.(store(),game,today)||{count:0};
  const streak=Number(guest.count)||0;
  return {played:keys.length,wins,winPct:keys.length?Math.round(wins/keys.length*100):0,dist,streak,best:Math.max(best,streak),today:days[today]||null};
 }

 const node=(tag,cls="",text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=String(text);return e};
 const clock=ms=>{const s=Math.max(0,Math.ceil(ms/1000));return [Math.floor(s/3600),Math.floor(s/60)%60,s%60].map(n=>String(n).padStart(2,"0")).join(":")};

 let open=null;
 function sheet(cls,label){
  open?.close?.();
  const dialog=node("dialog","dk-sheet "+cls);
  dialog.setAttribute("aria-label",label);
  const close=node("button","dk-close","✕");close.type="button";close.setAttribute("aria-label","Close");
  close.addEventListener("click",()=>dialog.close());
  dialog.addEventListener("click",event=>{if(event.target===dialog)dialog.close()});
  // Focus goes back to "?" or 📊 on close; drop it so the game's keys work.
  dialog.addEventListener("close",()=>{dialog.remove();if(open===dialog)open=null;
   setTimeout(()=>{const a=document.activeElement;if(a?.closest?.(".dk-tools,.dk-result-bar"))a.blur()},0)});
  const body=node("div","dk-body");dialog.append(close,body);
  document.body.append(dialog);
  open=dialog;
  return {dialog,body,show(){if(typeof dialog.showModal==="function")dialog.showModal();else dialog.setAttribute("open","");close.focus()}};
 }

 /* How-to sheet: a few short lines plus one worked example, opened from a
    "?" icon and shown once automatically on a player's first daily. */
 // An example is letter tiles, card chips or a share row, with one caption.
 function exampleNode({tiles=[],chips=[],row="",caption=""}){
  const ex=node("div","dk-example");
  if(row)ex.append(node("div","dk-row",row));
  if(tiles.length){const row=node("div","dk-tiles");for(const [letter,kind] of tiles)row.append(node("span","dk-tile "+kind,letter));ex.append(row)}
  if(chips.length){const row=node("div","dk-chiprow");for(const name of chips)row.append(node("span","dk-chip on",name));ex.append(row)}
  if(caption)ex.append(node("p","",caption));
  return ex;
 }
 function howTo({game,lines=[],example=null,auto=true}){
  const seenKey="deepcuts:howto:v1:"+game;
  const show=()=>{
   const s=sheet("dk-howto","How to play "+(GAMES[game]?.name||""));
   s.body.append(node("h2","dk-title",GAMES[game]?.name||"How to play"));
   const list=node("ul","dk-lines");
   for(const [icon,text] of lines){const li=node("li");li.append(node("span","dk-icon",icon),node("span","",text));list.append(li)}
   s.body.append(list);
   if(example)s.body.append(exampleNode(example));
   const go=node("button","dk-primary","Play");go.type="button";go.addEventListener("click",()=>s.dialog.close());
   s.body.append(go);s.show();
   try{store()?.setItem(seenKey,"1")}catch{}
  };
  const status=document.querySelector(".games-puzzle-status");
  if(status&&!status.querySelector(".dk-help")){
   const tools=node("span","dk-tools");
   const help=node("button","dk-icon-button dk-help","?");help.type="button";help.setAttribute("aria-label","How to play");
   help.addEventListener("click",show);tools.append(help);status.append(tools);
  }
  let seen=true;try{seen=store()?.getItem(seenKey)==="1"}catch{}
  if(auto&&!seen)show();
  return show;
 }

 async function share(text,say=()=>{}){
  const mobile=globalThis.matchMedia?.("(max-width: 700px)").matches;
  if(mobile&&navigator.share){
   try{await navigator.share({text});say("Shared.");return true}catch(error){if(error?.name==="AbortError")return false}
  }
  try{await navigator.clipboard.writeText(text);say("Copied. Paste it anywhere.");return true}
  catch{
   const area=node("textarea","dk-copy");area.value=text;area.rows=Math.min(8,text.split("\n").length+1);area.readOnly=true;
   (open?.querySelector(".dk-body")||document.body).append(area);area.select();say("Select and copy the text.");
   return false;
  }
 }

 /* Results sheet. distLabels names the chart rows (e.g. 1..5 and X);
    bucket is today's row. The sheet never sends anything anywhere. */
 function results({game,day,practice=false,won=false,headline="",score="",detail=null,distLabels=[],bucket=-1,text="",links=[],authenticated=false,onShare}){
  const s=sheet("dk-results",(GAMES[game]?.name||"")+" results");
  const top=node("div","dk-score"+(won?" dk-won":""));
  top.append(node("span","dk-headline",headline),node("strong","dk-points",score));
  s.body.append(top);
  if(detail)s.body.append(detail);
  if(!practice&&DAY.test(day||"")){
   const today=globalThis.deepCutsChicagoDate?.()||day;
   const sum=summarize(game,today,distLabels.length);
   const row=node("div","dk-stats");
   for(const [value,label] of [[sum.played,"Played"],[sum.winPct,"Win %"],["🔥 "+sum.streak,"Streak"],[sum.best,"Best"]]){
    const cell=node("div","dk-stat");cell.append(node("strong","",value),node("span","",label));row.append(cell);
   }
   s.body.append(row);
   if(distLabels.length){
    const chart=node("ol","dk-dist");chart.setAttribute("aria-label","Results by "+(game==="board"?"mistakes":game==="ladder"?"pairs right":"guesses"));
    const max=Math.max(1,...sum.dist);
    distLabels.forEach((label,i)=>{
     const li=node("li",i===bucket?"dk-today":"");
     const bar=node("span","dk-bar",sum.dist[i]);bar.style.width=Math.max(8,Math.round(sum.dist[i]/max*100))+"%";
     li.append(node("span","dk-bar-label",label),bar);chart.append(li);
    });
    s.body.append(chart);
   }
   if(!authenticated&&sum.streak>=3){
    const nudge=node("p","dk-nudge");const a=node("a","","Sign in");a.href="/profile#account";
    nudge.append(a,document.createTextNode(" to keep your 🔥 "+sum.streak+" on any device."));s.body.append(nudge);
   }
  }
  const go=node("button","dk-primary","Share");go.type="button";
  const said=node("p","dk-said");said.setAttribute("role","status");
  go.addEventListener("click",async()=>{const ok=await share(text,m=>{said.textContent=m});if(ok)onShare?.()});
  s.body.append(go,said);
  if(!practice){
   const next=node("p","dk-next");const t=node("strong","dk-countdown");
   next.append(document.createTextNode("Next puzzle "),t);s.body.append(next);
   const tick=()=>{t.textContent=clock(globalThis.deepCutsMsUntilChicagoMidnight?.()||0)};tick();
   const timer=setInterval(tick,1000);s.dialog.addEventListener("close",()=>clearInterval(timer));
  }
  const nav=node("div","dk-links");
  for(const l of links){const a=node("a","",l.label);a.href=l.href;if(l.external){a.target="_blank";a.rel="noopener noreferrer"}nav.append(a)}
  const other=nextGame(game);if(other){const a=node("a","dk-next-game",GAMES[other].name+" →");a.href=GAMES[other].path;nav.append(a)}
  s.body.append(nav);
  s.show();
  return s.dialog;
 }
 // Point to a daily the player hasn't finished today, else the next in order.
 function nextGame(game){
  const today=globalThis.deepCutsChicagoDate?.();
  const rest=[...ORDER.slice(ORDER.indexOf(game)+1),...ORDER.slice(0,ORDER.indexOf(game))];
  return rest.find(g=>!readStats(g).days[today])||rest[0]||"";
 }

 globalThis.DeepCutsDaily={GAMES,number,shareText,shortLink,recordResult,readStats,summarize,howTo,results,share,clock};
})();
