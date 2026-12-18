import {IDEAS,THEMES,COLORS,SYNERGIES,selectIdeas} from "./matchmaker-core.js";
const $=id=>document.getElementById(id);
const node=(tag,txt,cls)=>{const el=document.createElement(tag);if(txt!==undefined)el.textContent=String(txt);if(cls)el.className=cls;return el};
const prep=()=>({theme:$("mmTheme").value,color:$("mmColor").value,max:$("mmBudget").value});
const freshSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
let cardsPromise=null,busy=false,requestVersion=0,lastSeed=0,lastPreferences={theme:"any",color:"any",max:"any"};
function status(text,failed=false){const box=$("mmStatus");box.textContent=text;box.dataset.error=failed?"true":"false"}
function setBusy(value){
 busy=value;
 $("mmMatch").disabled=$("mmSurprise").disabled=$("mmShuffle").disabled=value;
 $("mmResults").setAttribute("aria-busy",String(value));
}
function cardArt(url){
 try{const u=new URL(url);if(u.protocol==="https:"&&(u.hostname==="cards.scryfall.io"||u.hostname.endsWith(".scryfall.io")))return u.href}catch{}
 return "";
}
function outbound(href){
 try{const u=new URL(href);if(u.protocol==="https:"&&u.hostname==="scryfall.com")return u.href}catch{}
 return null;
}
async function fetchVerifiedCards(){
 if(!cardsPromise)cardsPromise=(async()=>{
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),18000);
  try{
   const r=await fetch("/api/tool-cards",{method:"POST",headers:{"Content-Type":"application/json"},
     body:JSON.stringify({names:IDEAS.map(x=>x.name)}),credentials:"same-origin",cache:"no-store",signal:controller.signal});
   const body=await r.json().catch(()=>null);
   if(!r.ok||!Array.isArray(body?.cards))throw Error(typeof body?.error==="string"?body.error:"Card verification is temporarily unavailable. Try again shortly.");
   const cards=body.cards.filter(card=>card&&typeof card.name==="string"&&Array.isArray(card.color_identity));
   if(!cards.length)throw Error("No card records could be verified. Try again shortly.");
   return cards;
  }catch(error){
   if(controller.signal.aborted)throw Error("Card verification timed out. Try again shortly.");
   throw error;
  }finally{clearTimeout(timeout)}
 })().catch(error=>{cardsPromise=null;throw error});
 return cardsPromise;
}
function profileLink(name){
 const a=node("a","Find deep cuts for this commander","mm-link");
 a.href="/deep-cut-finder?commander="+encodeURIComponent(name);
 return a;
}
function resultCard(pick,index){
 const {card}=pick;
 const item=node("article",undefined,"mm-card");
 const art=node("div",undefined,"mm-card-art");
 const img=cardArt(card.image);
 if(img){const picture=node("img");picture.src=img;picture.alt=card.name+" card illustration";picture.loading="lazy";picture.decoding="async";picture.addEventListener("error",()=>art.replaceChildren(node("span","CARD ART UNAVAILABLE","mm-no-art")),{once:true});art.append(picture)}
 else art.append(node("span","CARD ART UNAVAILABLE","mm-no-art"));
 const info=node("div",undefined,"mm-card-info");
 const line=node("div",undefined,"mm-card-meta");
 line.append(node("span",String(index+1).padStart(2,"0")+" / COMMANDER LEAD"));
 line.append(node("span",(card.color_identity?.length?card.color_identity.join(" · "):"COLORLESS")+" IDENTITY"));
 const title=node("h3",card.name);
 const theme=node("p",pick.playstyle,"mm-card-theme");
 const why=node("p",pick.why,"mm-card-why");
 const footer=node("div",undefined,"mm-card-tags");
 footer.append(node("span",THEMES[pick.theme]||pick.theme));
 if(!pick.matchedTheme)footer.append(node("span","Alternative playstyle"));
 if(card.prices?.usd!=null&&Number.isFinite(Number(card.prices.usd)))footer.append(node("span","Card from $"+Number(card.prices.usd).toFixed(2)+"*"));
 info.append(line,title,theme,why);
 // Current Oracle text from the verified Scryfall record, so the pitch can be checked.
 const oracle=String(card.oracle_text||"").trim();
 if(oracle){const d=node("details",undefined,"mm-oracle");d.append(node("summary","WHAT THE CARD SAYS"),node("p",oracle.length>700?oracle.slice(0,699)+"…":oracle));info.append(d)}
 const synergies=SYNERGIES[card.name]||[];
 if(synergies.length){
  const box=node("div",undefined,"mm-synergies");box.append(node("h4","KEY SYNERGIES"));
  const list=node("ul");
  for(const [name,reason] of synergies){
   const li=node("li");const a=node("a",name+" ↗");
   a.href="https://scryfall.com/search?q="+encodeURIComponent('!"'+name+'"');a.target="_blank";a.rel="noopener noreferrer";
   li.append(a,node("span"," "+reason));list.append(li);
  }
  box.append(list,node("p","Starting points, not a decklist.","mm-synergy-note"));info.append(box);
 }
 info.append(footer);
 const buttons=node("div",undefined,"mm-card-links");
 buttons.append(profileLink(card.name));
 const share=node("a","Make a share card","mm-link mm-muted");
 share.href="/case-file?commander="+encodeURIComponent(card.name);buttons.append(share);
 const library=node("a","Find in card library","mm-link mm-muted");
 library.href="/library?q="+encodeURIComponent(card.name);buttons.append(library);
 const scryfall=outbound(card.scryfall_uri);
 if(scryfall){const a=node("a","Card on Scryfall ↗","mm-link mm-muted");a.href=scryfall;a.target="_blank";a.rel="noopener noreferrer";buttons.append(a)}
 info.append(buttons);item.append(art,info);return item;
}
function resultURL(prefs,seed){
 const url=new URL("/matchmaker",location.origin);
 for(const [key,value] of Object.entries(prefs))if(value!=="any")url.searchParams.set(key,value);
 url.searchParams.set("seed",String(seed>>>0));
 return url.href;
}
async function find(prefs,seed){
 if(busy)return;
 const version=++requestVersion;
 setBusy(true);
 $("mmResultActions").hidden=true;$("mmResults").replaceChildren();
 status("Checking the archive against current Commander card data…");
 try{
  const cards=await fetchVerifiedCards();
  if(version!==requestVersion)return;
  const picks=selectIdeas(cards,prefs,seed,5);
  if(!picks.length){
   status("No verified Commanders matched these filters. Try any colors, a higher commander-card price, or another strategy.",true);
   return;
  }
  const frag=document.createDocumentFragment();
  for(let i=0;i<picks.length;i++)frag.append(resultCard(picks[i],i));
  $("mmResults").append(frag);
  $("mmResultActions").hidden=false;
  lastSeed=seed;lastPreferences={...prefs};
  const matches=picks.filter(pick=>pick.matchedTheme).length;
  const summary=picks.length+" verified Commander "+(picks.length===1?"idea":"ideas")+" from the Deep Cuts archive. ";
  status(summary+(matches<picks.length?(matches?matches+" match your playstyle; the rest are alternatives. ":"No exact playstyle matches; these are alternatives. "):"")+(picks.length<5?"Widen your filters to see more.":"Pick one and open its research file."));
  history.replaceState(null,"",new URL(resultURL(prefs,seed)).pathname+new URL(resultURL(prefs,seed)).search);
 }catch(error){if(version===requestVersion)status(error?.message||"Sorry, card verification is unavailable.",true)}
 finally{if(version===requestVersion)setBusy(false)}
}
$("mmForm").addEventListener("submit",event=>{event.preventDefault();find(prep(),freshSeed())});
$("mmSurprise").addEventListener("click",()=>{for(const id of ["mmTheme","mmColor","mmBudget"])$(id).value="any";find(prep(),freshSeed())});
$("mmShuffle").addEventListener("click",()=>find(prep(),freshSeed()));
$("mmReset").addEventListener("click",()=>{requestVersion++;setBusy(false);for(const id of ["mmTheme","mmColor","mmBudget"])$(id).value="any";history.replaceState(null,"","/matchmaker");status("Ready to discover something new.");$("mmResults").replaceChildren();$("mmResultActions").hidden=true});
$("mmCopy").addEventListener("click",async()=>{
 const version=requestVersion,link=resultURL(lastPreferences,lastSeed);
 try{await navigator.clipboard.writeText(link);if(version===requestVersion)status("Discovery link copied. Share it with another brewer.")}catch{
  if(version!==requestVersion)return;
  const input=node("input");input.value=link;input.readOnly=true;
  const original=$("mmStatus");original.replaceChildren(node("span","Copy this link: "),input);input.select();
 }
});
const initial=new URLSearchParams(location.search);
const theme=initial.get("theme"),color=initial.get("color"),max=initial.get("max"),seed=initial.get("seed");
if(theme&&Object.hasOwn(THEMES,theme))$("mmTheme").value=theme;
if(color&&Object.hasOwn(COLORS,color))$("mmColor").value=color;
if(["5","15"].includes(max))$("mmBudget").value=max;
if(seed&&/^\d{1,10}$/.test(seed)&&Number(seed)<=4294967295)find(prep(),Number(seed))
// Arriving from a filter form (the homepage) shows results straight away.
else if(theme||color||max)find(prep(),freshSeed());
