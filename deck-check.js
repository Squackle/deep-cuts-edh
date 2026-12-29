/* Deck Check page. Card data: Scryfall (browser, batched, rate-limited). Combo and land-denial flags:
   Commander Spellbook through /api/external. The pasted list is kept only in this browser. */
import {parseDeckText,interpretImport,DECK_URL,key,canCommand,bracketCheck,pressureCheck,healthCheck,readSpellbook,swapCandidates,allSwapAlts,pickSwaps,shareText,BRACKETS,GC_CATEGORY_NAMES,winLines,canonicalText,encodeDeck,decodeDeck,podHash,readPodHash} from "./deck-check-core.js";
import {GAME_CHANGERS_SOURCE} from "./game-changers.js";
import {requestJson} from "./tool-request.js";
import {supporterLevel,makeSnapshot,readVault,saveSnapshot,removeSnapshot,compareSnapshots,landOdds,pct} from "./deck-check-vault.js";

const $=id=>document.getElementById(id);
const mk=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined&&text!==null)e.textContent=String(text);return e};
const STORE="deepcuts-deckcheck-v1";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const front=n=>String(n||"").split(" // ")[0];
const say=t=>{$("dcStatus").textContent=t};
let run=0,state=null,fromLink=false;

/* ---------- Scryfall ---------- */
const cache=new Map();
async function fetchCards(names,signal){
 const want=[...new Set(names.map(n=>n.trim()).filter(Boolean))].filter(n=>!cache.has(key(n))&&!cache.has(key(front(n))));
 const missing=[];
 for(let i=0;i<want.length;i+=75){
  if(i)await sleep(120); // Scryfall asks for 50–100 ms between requests.
  const identifiers=want.slice(i,i+75).map(name=>({name}));
  const res=await fetch("https://api.scryfall.com/cards/collection",{method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json"},body:JSON.stringify({identifiers}),signal});
  if(!res.ok)throw Error(res.status===429?"Scryfall is busy. Wait a minute and try again.":"Card lookup failed ("+res.status+").");
  const json=await res.json();
  for(const c of json.data||[]){cache.set(key(c.name),c);cache.set(key(front(c.name)),c)}
  for(const nf of json.not_found||[])if(nf?.name)missing.push(nf.name);
 }
 return missing;
}
const card=n=>cache.get(key(n))||cache.get(key(front(n)))||null;
const price=c=>{const v=Number(c?.prices?.usd||c?.prices?.usd_foil);return Number.isFinite(v)&&v>0?v:null};
const money=v=>v==null?"—":"$"+(v<10?v.toFixed(2):Math.round(v));
const rankText=c=>Number.isFinite(c?.edhrec_rank)?"#"+c.edhrec_rank.toLocaleString("en-US"):"unranked";
const scryfallUrl=c=>/^https:\/\/scryfall\.com\//.test(c?.scryfall_uri||"")?c.scryfall_uri.split("?")[0]:"https://scryfall.com/search?q="+encodeURIComponent('!"'+(c?.name||"")+'"');
const buyUrl=n=>"https://www.tcgplayer.com/search/magic/product?productLineName=magic&q="+encodeURIComponent(n)+"&view=grid";
const thumb=c=>{const u=c?.image_uris||c?.card_faces?.find(f=>f.image_uris)?.image_uris;const s=u?.small;return typeof s==="string"&&/^https:\/\/cards\.scryfall\.io\//.test(s)?s:""};

/* ---------- Flow ---------- */
$("dcForm").addEventListener("submit",async e=>{
 e.preventDefault();
 const id=++run,text=$("dcInput").value.trim();
 if(!text){say("Paste a decklist first.");return}
 const shared=fromLink;fromLink=false;
 if(!shared)try{localStorage.setItem(STORE,text.slice(0,20000))}catch{}
 $("dcCheck").disabled=true;$("dcResults").hidden=true;
 try{
  let parsed;
  if(DECK_URL.test(text)){
   say("Reading the deck link…");
   const data=await requestJson("/api/external",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"import",url:text}),timeoutMs:24000});
   parsed=interpretImport(data);
  }else parsed=parseDeckText(text);
  if(id!==run)return;
  const total=parsed.cards.reduce((n,c)=>n+c.qty,0)+parsed.commanders.length;
  if(total<20)throw Error("That doesn't look like a full list ("+total+" cards). Paste all 100.");
  if(parsed.cards.length>250)throw Error("That list is too long for one Commander deck.");
  say("Looking up "+(parsed.cards.length+parsed.commanders.length)+" cards…");
  const missing=await fetchCards([...parsed.commanders,...parsed.cards.map(c=>c.name)]);
  if(id!==run)return;
  let commanders=parsed.commanders.filter(n=>card(n));
  if(!commanders.length&&parsed.trailing.length&&parsed.trailing.every(n=>canCommand(card(n)))){
   commanders=parsed.trailing;
  }
  state={parsed,missing,commanders:commanders.map(n=>card(n).name),spellbook:null,swapsReady:false,shared};
  render();
  await Promise.allSettled([loadSpellbook(id),loadSwaps(id)]);
  if(id!==run)return;
  say(state.spellbook?.combosChecked?"Done.":"Done. Combo check unavailable right now, so two-card combos weren't counted.");
  state.text=text;autoSave();
 }catch(err){if(id===run)say(err?.name==="AbortError"?"Stopped.":err.message||"Something went wrong. Try again.")}
 finally{if(id===run)$("dcCheck").disabled=false}
});

async function loadSpellbook(id){
 if(!state.commanders.length){state.spellbook=null;return}
 const deckCards=entries(false).map(e=>({name:e.name,qty:e.qty}));
 try{
  const data=await requestJson("/api/external",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"combos",deck:{commanders:state.commanders,cards:deckCards}}),timeoutMs:24000});
  if(id!==run)return;
  state.spellbook=readSpellbook(data);
 }catch{if(id!==run)return;state.spellbook=null}
 renderBracket();
}
async function loadSwaps(id){
 const staples=swapCandidates(entries(true).map(e=>e.name));
 try{if(staples.length)await fetchCards([...staples.map(s=>s.name),...allSwapAlts(staples)])}catch{}
 if(id!==run)return;
 state.swapsReady=true;renderSwaps();
}

function entries(withCommanders){
 const rows=state.parsed.cards.filter(c=>!state.commanders.some(n=>key(n)===key(c.name)||key(front(n))===key(c.name))).map(c=>({name:card(c.name)?.name||c.name,qty:c.qty,card:card(c.name)}));
 return withCommanders?[...state.commanders.map(n=>({name:n,qty:1,card:card(n)})),...rows]:rows;
}
const identity=()=>state.commanders.length?new Set(state.commanders.flatMap(n=>card(n)?.color_identity||[])):null;

/* ---------- Render ---------- */
function render(){
 $("dcResults").hidden=false;
 renderCommanders();renderBracket();renderHealth();renderSwaps();
 $("dcResults").scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth",block:"start"});
}
function renderCommanders(){
 const root=$("dcCommander");root.replaceChildren();
 if(state.commanders.length){
  for(const n of state.commanders){
   const c=card(n),chip=mk("span","dc-cmdr");
   const img=thumb(c);if(img){const i=mk("img");i.src=img;i.alt="";i.width=36;i.height=50;i.loading="lazy";chip.append(i)}
   chip.append(mk("strong",null,n));root.append(chip);
  }
  const change=mk("button","dc-link","Change");change.type="button";change.addEventListener("click",()=>{state.commanders=[];render()});root.append(change);
 }else{
  root.append(mk("span","dc-ask","Which one is your commander?"));
  const options=state.parsed.cards.map(c=>card(c.name)).filter(c=>c&&canCommand(c)).slice(0,10);
  if(!options.length)root.append(mk("span","dc-muted","No legendary creatures found. Add a \"Commander\" line above it."));
  for(const c of options){
   const b=mk("button","dc-chip",c.name);b.type="button";
   b.addEventListener("click",async()=>{state.commanders=[c.name];render();const id=run;await loadSpellbook(id);renderSwaps();});
   root.append(b);
  }
 }
 const notes=$("dcNotes");notes.replaceChildren();
 if(state.missing.length)notes.append(mk("p","dc-muted","Not found: "+state.missing.slice(0,8).join(", ")+(state.missing.length>8?" +"+(state.missing.length-8):"")));
 if(state.parsed.invalid.length)notes.append(mk("p","dc-muted","Skipped "+state.parsed.invalid.length+" unreadable line"+(state.parsed.invalid.length>1?"s":"")+"."));
}

function stat(icon,label,value,tone,title){
 const s=mk("div","dc-stat"+(tone?" dc-"+tone:""));s.title=title||label;
 s.append(mk("span","dc-stat-icon",icon),mk("strong",null,value),mk("span","dc-stat-label",label));
 return s;
}
function renderBracket(){
 const b=state.bracket=bracketCheck(entries(true),state.spellbook||{});
 const p=state.pressure=pressureCheck(entries(true),b,state.spellbook||{});
 const root=$("dcBracket");root.replaceChildren();
 const head=mk("div","dc-bracket-head");
 const num=mk("div","dc-bracket-num",b.floor);num.setAttribute("aria-hidden","true");
 const title=mk("div");
 title.append(mk("h2",null,"Bracket "+b.floor+" · "+b.name),mk("p","dc-muted",(b.maybeOne?"Or 1, Exhibition, if it's built around a theme. ":"")+"Expect "+b.turns+(b.floor<5?" of setup before someone loses.":".")));
 if(p.level!=="top")title.append(mk("p","dc-level dc-level-"+p.level,({up:"▲▲ ",strong:"▲ ",light:"▼ ",typical:"● "})[p.level]+p.label));
 head.append(num,title);root.append(head);
 const stats=mk("div","dc-stats");
 const sb=state.spellbook,tutorCount=p.tutors.length+(b.byCategory.tutors?.length||0);
 stats.append(
  stat("💎","Game Changers",b.gcs.length,b.gcs.length>3?"warn":b.gcs.length?"note":"",b.gcs.map(g=>g.name).join(", ")||"None"),
  stat("⚡","Fast mana",b.fast.length,b.fast.length?"warn":"",b.fast.map(g=>g.name).join(", ")||"No fast mana Game Changers"),
  stat("🔗","2-card combos",sb?.combosChecked?b.twoCard.length:"?",b.twoCard.length?"warn":"",sb?.combosChecked?"From Commander Spellbook":"Combo check unavailable"),
  stat("🔍","Tutors",tutorCount,tutorCount>=6?"warn":"","Cards that find a nonland card. Land searches don't count."),
  stat("⏩","Extra turns",b.extraTurnCards.length,b.extraTurnCards.length>1?"warn":"",b.extraTurnCards.join(", ")||"None"),
  stat("🏚","Land denial",b.mld.length?"Yes":"No",b.mld.length?"low":"",b.mld.join(", ")||"None")
 );
 root.append(stats);
 // Every rule the deck crosses, then what pushes it inside its bracket.
 const why=mk("ul","dc-why");
 for(const r of b.reasons){const li=mk("li");li.append(mk("span","dc-pill",r.bracket),document.createTextNode(r.text));why.append(li)}
 for(const s of p.signals){const li=mk("li","dc-why-signal");li.append(mk("span","dc-pill dc-pill-up","▲"),document.createTextNode(s.text));why.append(li)}
 if(!b.reasons.length&&!p.signals.length)why.append(mk("li",null,"No Game Changers, two-card combos, chained extra turns or land denial."));
 root.append(why);
 const cats=Object.entries(b.byCategory);
 if(cats.length){
  const gc=mk("p","dc-small");
  gc.append(mk("span",null,"💎 "));
  cats.forEach(([k,names],i)=>{if(i)gc.append(document.createTextNode(" · "));gc.append(mk("b",null,GC_CATEGORY_NAMES[k]+": "),document.createTextNode(names.join(", ")))});
  root.append(gc);
 }
 for(const step of b.ladder.slice(0,2))if(step.cut.length)root.append(mk("p","dc-small dc-cut","To play "+step.bracket+" "+step.name+": cut "+step.cut.slice(0,5).join(", ")+(step.cut.length>5?" +"+(step.cut.length-5):"")+"."));
 const wins=winLines(sb);
 if(wins.length){
  const ul=mk("ul","dc-wins");
  for(const c of wins.slice(0,5)){
   const li=mk("li");
   const label=c.cards.join(" + ")+(c.effects.length?" → "+c.effects.slice(0,2).join(", "):"");
   if(c.id){const a=mk("a",null,label);a.href="https://commanderspellbook.com/combo/"+encodeURIComponent(c.id)+"/";a.target="_blank";a.rel="noopener noreferrer";li.append(a)}else li.append(document.createTextNode(label));
   ul.append(li);
  }
  if(wins.length>5)ul.append(mk("li","dc-muted","+"+(wins.length-5)+" more"));
  const box=mk("div","dc-wins-box");box.append(mk("h3",null,"🔗 Win lines"),ul);root.append(box);
 }
 if(b.arguable.length)root.append(mk("p","dc-small","Debatable 2-card combo: "+b.arguable[0].join(" + ")+". Mention it to your table."));
 const actions=mk("div","dc-actions");
 const shareBtn=mk("button","dc-btn","Rule 0 card");shareBtn.type="button";shareBtn.addEventListener("click",shareCard);
 const linkBtn=mk("button","dc-btn dc-btn-quiet","Copy pod link");linkBtn.type="button";
 linkBtn.title="A link that opens this check for anyone in your pod";
 linkBtn.addEventListener("click",()=>copy(linkBtn,async()=>await podLink(),"Copy pod link"));
 const copyBtn=mk("button","dc-btn dc-btn-quiet","Copy text");copyBtn.type="button";
 copyBtn.addEventListener("click",()=>copy(copyBtn,async()=>await currentShareText(),"Copy text"));
 const podBtn=mk("button","dc-btn dc-btn-quiet","👥 Pod check");podBtn.type="button";
 podBtn.title="Compare this deck with the rest of your table";
 podBtn.addEventListener("click",()=>dispatchEvent(new CustomEvent("deckcheck:pod",{detail:{text:canonicalText(state.commanders,entries(false).map(e=>({name:e.name,qty:e.qty})))}})));
 actions.append(shareBtn,linkBtn,copyBtn,podBtn);root.append(actions);
 const fine=mk("p","dc-fine","Cards set the floor; how you play sets the rest, so talk it over before you play. ");
 const a=mk("a",null,"Wizards' rules, Dec 14 2026");a.href=GAME_CHANGERS_SOURCE;a.target="_blank";a.rel="noopener noreferrer";
 fine.append(a);root.append(fine);
}
async function copy(btn,get,label){
 try{await navigator.clipboard.writeText(await get());btn.textContent="Copied"}catch{btn.textContent="Copy failed"}
 setTimeout(()=>btn.textContent=label,1800);
}
async function podLink(){
 const text=canonicalText(state.commanders,entries(false).map(e=>({name:e.name,qty:e.qty})));
 return location.origin+"/deck-check"+podHash(await encodeDeck(text));
}
const currentShareText=async()=>shareText({commanders:state.commanders,bracket:state.bracket,health:state.health,pressure:state.pressure,link:await podLink().catch(()=>null)});

function renderHealth(){
 const h=state.health=healthCheck(entries(true),state.commanders.map(card));
 const m=h.metrics,s=h.status;
 const root=$("dcHealth");root.replaceChildren();
 root.append(mk("h2",null,h.fixes.length?"Health":"Health · looks good"));
 const tone=v=>v==="ok"?"ok":v==="warn"?"warn":v==="info"?"":"low";
 const stats=mk("div","dc-stats");
 stats.append(
  stat("⛰","Lands",m.lands+"/"+m.landTarget,tone(s.lands),"Target for this curve: "+m.landTarget+(m.mdfc?" (includes "+m.mdfc+" spell/land cards)":"")),
  stat("⌀","Avg MV",m.avgMV==null?"?":m.avgMV.toFixed(2),tone(s.avgMV),"Average mana value of nonland cards"),
  stat("🌱","Ramp",m.ramp,tone(s.ramp),"Aim for 10+"),
  stat("🂠","Draw",m.draw,tone(s.draw),"Aim for 10+"),
  stat("🎯","Removal",m.interaction,tone(s.interaction),"Removal and counterspells. Aim for 8+"),
  stat("🌊","Wipes",m.wipes,"")
 );
 root.append(stats);
 root.append(mk("div","dc-odds-slot"));renderOdds();
 const curve=mk("div","dc-curve");curve.setAttribute("role","img");
 curve.setAttribute("aria-label","Mana curve: "+m.curve.map((n,i)=>(i===6?"6+":i)+" MV "+n).join(", "));
 const max=Math.max(1,...m.curve);
 m.curve.forEach((n,i)=>{const col=mk("div","dc-col");const bar=mk("span","dc-bar");bar.style.height=Math.round(n/max*100)+"%";col.append(mk("b",null,n||""),bar,mk("i",null,i===6?"6+":i));curve.append(col)});
 root.append(curve);
 if(h.fixes.length){const ol=mk("ol","dc-fixes");for(const f of h.fixes)ol.append(mk("li",null,f));root.append(ol)}
 else root.append(mk("p","dc-small","Nothing urgent. Counts are rules-text estimates, so a card or two may be miscounted."));
}

function renderSwaps(){
 const root=$("dcSwaps");root.replaceChildren();
 root.append(mk("h2",null,"Deep cut swaps"));
 if(!state.swapsReady){root.append(mk("p","dc-muted","Finding swaps…"));return}
 const rows=pickSwaps(entries(true).map(e=>e.name),cache,identity());
 if(!rows.length){root.append(mk("p","dc-muted","No common staples to swap. This list already runs its own way."));return}
 root.append(mk("p","dc-small","Same job, fewer decks. #rank is EDHREC popularity; higher means less played."));
 for(const r of rows){
  const row=mk("div","dc-swap");
  const from=mk("div","dc-from");
  from.append(mk("span","dc-role",r.role+(r.gc?" · 💎":"")),mk("strong",null,r.staple),mk("span","dc-meta",rankText(r.stapleCard)+" · "+money(price(r.stapleCard))));
  row.append(from,mk("span","dc-arrow","→"));
  const alts=mk("div","dc-alts");
  for(const c of r.alts){
   const alt=mk("div","dc-alt");
   const link=mk("a","dc-alt-name",c.name);link.href=scryfallUrl(c);link.target="_blank";link.rel="noopener noreferrer";
   const buy=mk("a","dc-buy",money(price(c)));buy.href=buyUrl(c.name);buy.target="_blank";buy.rel="noopener noreferrer";buy.title="Find "+c.name+" on TCGplayer";
   alt.append(link,mk("span","dc-meta",rankText(c)+" · "+Math.round(c.cmc||0)+" MV"),buy);
   alts.append(alt);
  }
  row.append(alts);root.append(row);
 }
 if(rows.some(r=>r.gc))root.append(mk("p","dc-small","💎 Swapping a Game Changer can lower your bracket."));
 root.append(mk("p","dc-fine","Prices: Scryfall, cheapest common printing may differ. Ranks change weekly."));
}

/* ---------- Share card (PNG) ---------- */
function wrap(ctx,text,x,y,width,lh,maxLines){
 const words=String(text).split(" ");let line="",lines=0;
 for(let i=0;i<words.length;i++){
  const test=line?line+" "+words[i]:words[i];
  if(ctx.measureText(test).width>width&&line){
   if(lines===maxLines-1){ctx.fillText(line+"…",x,y);return y+lh}
   ctx.fillText(line,x,y);y+=lh;lines++;line=words[i];
  }else line=test;
 }
 if(line)ctx.fillText(line,x,y);
 return y+lh;
}
function drawCard(){
 const b=state.bracket,h=state.health,p=state.pressure,W=1080,H=1350;
 const cv=document.createElement("canvas");cv.width=W;cv.height=H;
 const x=cv.getContext("2d");
 const g=x.createLinearGradient(0,0,W,H);g.addColorStop(0,"#1e342b");g.addColorStop(1,"#0d1410");
 x.fillStyle=g;x.fillRect(0,0,W,H);
 x.strokeStyle="#cfb179";x.lineWidth=4;x.strokeRect(36,36,W-72,H-72);
 x.fillStyle="#cfb179";x.font="800 28px system-ui,sans-serif";x.fillText("RULE 0 · DEEP CUTS EDH",80,110);
 x.fillStyle="#f7edda";x.font="700 54px Georgia,serif";
 let y=wrap(x,state.commanders.join(" + ")||"Commander deck",80,190,920,62,2);
 x.beginPath();x.arc(190,y+120,105,0,Math.PI*2);x.fillStyle="#e2c488";x.fill();
 x.fillStyle="#1e342b";x.font="700 140px Georgia,serif";x.textAlign="center";x.fillText(String(b.floor),190,y+168);x.textAlign="left";
 x.fillStyle="#f7edda";x.font="700 60px Georgia,serif";x.fillText(b.name,330,y+88);
 x.fillStyle="#d8d6c4";x.font="400 34px system-ui,sans-serif";x.fillText((b.maybeOne?"or 1 Exhibition · ":"")+b.turns,330,y+140);
 if(p&&p.level!=="top"){x.fillStyle=p.level==="up"||p.level==="strong"?"#e8c77a":"#a9d8a0";x.font="700 32px system-ui,sans-serif";wrap(x,p.label,330,y+190,670,38,2)}
 y+=300;
 const row=(icon,label,value,detail)=>{
  x.fillStyle="#cfb179";x.font="700 34px system-ui,sans-serif";x.fillText(icon+"  "+label,80,y);
  x.fillStyle="#f7edda";x.textAlign="right";x.fillText(String(value),1000,y);x.textAlign="left";y+=50;
  if(detail){x.fillStyle="#d8d6c4";x.font="400 28px system-ui,sans-serif";y=wrap(x,detail,120,y-6,880,38,2)+8}else y+=8;
 };
 const wins=winLines(state.spellbook);
 row("💎","Game Changers",b.gcs.length,b.gcs.map(g=>g.name).join(", "));
 row("🔗","Win combos",b.combosChecked?wins.length:"not checked",wins.slice(0,3).map(c=>c.cards.join(" + ")).join(" · "));
 row("🔍","Tutors",p?p.tutors.length+(b.byCategory.tutors?.length||0):"?");
 row("⏩","Extra-turn cards",b.extraTurnCards.length);
 row("🏚","Mass land denial",b.mld.length?"yes":"no");
 if(h)row("⛰","Lands · avg MV",h.metrics.lands+" · "+(h.metrics.avgMV??"?"));
 x.fillStyle="#cfb179";x.font="600 26px system-ui,sans-serif";
 x.fillText("deepcutsedh.com/deck-check",80,H-80);
 x.textAlign="right";x.fillText("Rules: Dec 14 2026",1000,H-80);x.textAlign="left";
 return cv;
}
async function shareCard(){
 const cv=drawCard();
 const blob=await new Promise(r=>cv.toBlob(r,"image/png"));
 if(!blob){say("Couldn't make the image on this device.");return}
 const file=new File([blob],"rule-0.png",{type:"image/png"});
 try{
  if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],text:await currentShareText()});return}
 }catch(e){if(e?.name==="AbortError")return}
 const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="rule-0.png";document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(a.href),5000);
 say("Saved rule-0.png.");
}

/* ---------- Supporter extras ---------- */
let level=null,picked=[];
const profileKey=()=>{try{const v=sessionStorage.getItem("dc-profile-key")||localStorage.getItem("dc-profile-key")||"";return /^dcprofile1_[0-9a-f]{32}_[0-9a-f]{64}$/.test(v)?v:""}catch{return ""}};
async function loadLevel(){
 try{
  const headers={Accept:"application/json"},token=profileKey();
  if(token)headers.Authorization="Bearer "+token;
  const res=await fetch("/api/ad-entitlement",{credentials:"same-origin",cache:"no-store",headers});
  level=res.ok?supporterLevel(await res.json()):0;
 }catch{level=0}
 renderVault();renderOdds();
 if(level>=1&&state?.bracket&&state?.text)autoSave();
}
const storage=()=>{try{return window.localStorage}catch{return null}};
function autoSave(){
 if(!(level>=1)||!state?.commanders?.length||state.shared||!storage())return;
 try{
  saveSnapshot(storage(),makeSnapshot({commanders:state.commanders,cards:entries(true).map(e=>({name:e.name,qty:e.qty})),bracket:state.bracket,health:state.health,text:state.text}));
  renderVault();
 }catch{say("Done. This browser is out of space, so the check wasn't saved.")}
}
function renderOdds(){
 const slot=document.querySelector("#dcHealth .dc-odds-slot");
 if(!slot||!state?.health)return;
 slot.replaceChildren();
 if(!(level>=2))return;
 const library=state.health.metrics.total-state.commanders.length;
 const o=landOdds(library,state.health.metrics.lands);
 if(!o)return;
 const box=mk("div","dc-odds");
 box.append(mk("h3",null,"★ Land odds"));
 const stats=mk("div","dc-stats");
 const tone=p=>p>=.75?"ok":p>=.65?"warn":"low";
 stats.append(
  stat("🖐","2–5 lands in 7",pct(o.opening),tone(o.opening),"Opening seven with 2 to 5 lands. Under 2: "+pct(o.screw)+" · 6+: "+pct(o.flood)),
  stat("3","Lands by turn 3",pct(o.t3),tone(o.t3),"At least 3 lands in the first 10 cards"),
  stat("4","Lands by turn 4",pct(o.t4),"","At least 4 lands in the first 11 cards"),
  stat("5","Lands by turn 5",pct(o.t5),"","At least 5 lands in the first 12 cards")
 );
 box.append(stats,mk("p","dc-fine",state.health.metrics.lands+" lands in "+library+" cards, no mulligans or ramp. In multiplayer everyone draws on turn 1."));
 slot.append(box);
}
const when=t=>new Date(t).toLocaleDateString(undefined,{month:"short",day:"numeric"})+" "+new Date(t).toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
function renderVault(){
 const root=$("dcVault");if(!root)return;
 root.replaceChildren();
 if(level==null){root.hidden=true;return}
 root.hidden=false;
 if(level<1){
  const p=mk("p","dc-vault-pitch","★ Supporters keep every check, compare versions and see land odds. ");
  const a=mk("a",null,"See tiers");a.href="/supporters#tiers";p.append(a);
  root.append(p);return;
 }
 const saved=storage()?readVault(storage()):[];
 picked=picked.filter(id=>saved.some(s=>s.id===id));
 const head=mk("div","dc-vault-head");
 head.append(mk("h2",null,"★ Saved checks"),mk("span","dc-muted",saved.length?String(saved.length):"Your checks save here"));
 root.append(head);
 if(!saved.length)return;
 if(level>=2)root.append(mk("p","dc-small",picked.length===1?"Pick one more to compare.":"Tick two to compare."));
 const list=mk("ul","dc-vault-list");
 const show=root.dataset.all==="1"?saved:saved.slice(0,6);
 for(const s of show){
  const li=mk("li","dc-vault-row");
  if(level>=2){
   const box=mk("input");box.type="checkbox";box.checked=picked.includes(s.id);
   box.setAttribute("aria-label","Compare "+(s.commanders.join(" + ")||"deck")+", "+when(s.at));
   box.addEventListener("change",()=>{picked=box.checked?[...picked.filter(x=>x!==s.id),s.id].slice(-2):picked.filter(x=>x!==s.id);renderVault()});
   li.append(box);
  }
  li.append(mk("span","dc-vault-num",s.bracket??"?"));
  const info=mk("span","dc-vault-info");
  info.append(mk("strong",null,s.commanders.join(" + ")||"Deck"),mk("span","dc-meta",when(s.at)+(s.lands!=null?" · ⛰ "+s.lands:"")+(s.avgMV!=null?" · ⌀ "+s.avgMV.toFixed(2):"")));
  li.append(info);
  const open=mk("button","dc-link","Open");open.type="button";
  open.addEventListener("click",()=>{if(!s.text)return;$("dcInput").value=s.text;$("dcForm").requestSubmit()});
  const del=mk("button","dc-link dc-vault-del","✕");del.type="button";del.setAttribute("aria-label","Delete "+(s.commanders.join(" + ")||"deck")+", "+when(s.at));
  del.addEventListener("click",()=>{try{removeSnapshot(storage(),s.id)}catch{}renderVault()});
  li.append(open,del);list.append(li);
 }
 root.append(list);
 if(saved.length>show.length){const more=mk("button","dc-link","Show all "+saved.length);more.type="button";more.addEventListener("click",()=>{root.dataset.all="1";renderVault()});root.append(more)}
 if(level===1)root.append(mk("p","dc-fine","Compare versions and land odds come with Detective."));
 if(level>=2&&picked.length===2)root.append(renderCompare(saved.filter(s=>picked.includes(s.id)).sort((a,b)=>a.at-b.at)));
}
function renderCompare([older,newer]){
 const d=compareSnapshots(older,newer);
 const box=mk("div","dc-compare");
 box.append(mk("h3",null,when(older.at)+" → "+when(newer.at)));
 const names={bracket:["#","Bracket"],gcs:["💎","Game Changers"],combos:["🔗","2-card combos"],lands:["⛰","Lands"],avgMV:["⌀","Avg MV"],ramp:["🌱","Ramp"],draw:["🂠","Draw"],interaction:["🎯","Removal"],wipes:["🌊","Wipes"]};
 const stats=mk("div","dc-stats");
 for(const s of d.stats){
  if(s.from==null&&s.to==null)continue;
  const val=(s.from??"?")+" → "+(s.to??"?");
  const tone=!s.delta?"":(s.key==="avgMV"||s.key==="bracket"||s.key==="gcs"||s.key==="combos")?(s.delta<0?"ok":"warn"):(s.delta>0?"ok":"warn");
  stats.append(stat(names[s.key][0],names[s.key][1],val,tone,s.delta?((s.delta>0?"+":"")+s.delta):"No change"));
 }
 box.append(stats);
 const cols=mk("div","dc-compare-cols");
 const col=(title,rows,cls)=>{const c=mk("div","dc-compare-col "+cls);c.append(mk("h4",null,title+" "+rows.reduce((n,r)=>n+r[1],0)));const ul=mk("ul");for(const [n,q] of rows)ul.append(mk("li",null,(q>1?q+" ":"")+n));if(!rows.length)ul.append(mk("li","dc-muted","—"));c.append(ul);return c};
 cols.append(col("+",d.added,"dc-in"),col("−",d.removed,"dc-out"));
 box.append(cols);
 return box;
}

/* ---------- Start ---------- */
// A pod link opens with the shared list and checks it right away, without replacing your own saved list.
async function openPodLink(){
 const code=readPodHash(location.hash);if(!code)return false;
 const text=await decodeDeck(code);
 if(!text){say("That pod link is damaged. Ask for a new one.");return false}
 fromLink=true;$("dcInput").value=text;$("dcForm").requestSubmit();
 return true;
}
openPodLink().then(opened=>{if(opened)return;try{const saved=localStorage.getItem(STORE);if(saved&&!$("dcInput").value)$("dcInput").value=saved}catch{}});
addEventListener("hashchange",openPodLink);
$("dcClear").addEventListener("click",()=>{$("dcInput").value="";if(location.hash)history.replaceState(null,"",location.pathname);try{localStorage.removeItem(STORE)}catch{}run++;$("dcResults").hidden=true;say("");$("dcInput").focus()});
loadLevel();
