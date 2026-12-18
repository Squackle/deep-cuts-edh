import {createTelemetry} from "./telemetry/client.mjs";
import {MISSIONS,MISSION_RUN_KEY} from "./missions.mjs";
import {createEngine,vetRank,VET_KILLS,VET_NAMES,BOND_PCT,stormBonus,VERSION,MAPS,PERKS,PERK_COSTS,TARGET_MODES,AIMED,FLIGHT_TARGET_MODES,FLIGHT_CAPABLE,ABILITIES,IMMUNE_BOSS_HOLD_TICKS,IMMUNE_BOSS_WARN_TICKS,BOSS_BLAST,ANTE_STEP,ANTE_MAX} from './engine.mjs';
import {createArt} from './art.mjs';
import {chipList,towerKeywords,recordLine,paintChips,paintKeywords,paintRecord,spellKeywords,castHow,bondLines,vetLine,mountCardParts} from './tower-card.mjs';
import {firstFlyerWarning as flyerTip,bossOverlapWarning,earlyOverlapWarning,counterplayWarning as counterTip,troopCardHint,handCycleHint} from './wave-guidance.mjs';
import {paintTerrain as paintMapArt,seasonOf} from './terrain.mjs';
import {paintify} from './paint-filter.mjs';
import {starBurst,confetti} from './celebrate.mjs';
import {createGovernor} from './perf-governor.mjs';
import {applyTitleReveal,revealedAt,TRIAL_TIPS_LEVEL} from './onboarding.mjs';
import {mountEnvironment} from './environment.mjs';
import * as progress from './progress.mjs';
import {resetGameProgress} from './game-reset.mjs';
import {createTitleMenu} from "./title-menu.mjs";
import {createCampaignAtlas} from "./campaign-atlas.mjs";
import {difficultyNames as levelName, missionIntel} from "./mission-briefing.mjs";
import {mountLegendGallery} from "./legend-gallery.mjs";
import {paintWorld,NODES} from './worldmap.mjs';
import {createCardArt} from './cardart.mjs';
import {createFx} from './fx.mjs';
import {createSfx,pickMood,intensityFor} from './sfx.mjs';
import {hubFor} from './hub.mjs';
import {advance,clockRunning} from './clock.mjs';
import {createRoadMotion} from "./road-motion.mjs";
import {animationLoop} from './loop.mjs';
import * as daily from './daily.mjs';
import * as frontier from './frontier.mjs';
import * as feats from './feats.mjs';
import * as achievements from './achievements.mjs';
import {mountAchievements,createToasts} from './achievements-ui.mjs';
import * as campaignLib from './campaign.mjs';
import {BY_ID,LAND_MAX} from './pool.mjs';
import {packEl,openShow,rarityOf,RARITY_LABEL,sparks} from './packfx.mjs';
import {cardData,drawRunCard,shareText,CARD_W,CARD_H} from './runcard.mjs';
import {createFrameStats} from './frame-stats.mjs';
function boot(createEngine){
 const $=id=>document.getElementById(id), canvas=$("field"), ctx=canvas.getContext("2d"),art=createArt(ctx,{portrait:k=>enemyPortrait(k)}),fx=createFx(ctx);let bannerTimer=0;
 // Isu's frost: an icy shell over a frozen troop or commander.
 function drawFrost(x,y){ctx.save();ctx.fillStyle="#cfeeff55";ctx.strokeStyle="#e8f8ff";ctx.lineWidth=1.5;ctx.beginPath();ctx.ellipse(x,y-12,13,17,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();}
 // Troop towers show the real Magic token their troops stand in for (art looked up on Scryfall by token type and color).
 const TROOP_TOKENS={legion:"Soldier",necropolis:"Zombie",goblin:"Goblin",beast:"Beast"};
 const colors={W:"#e5d4a2",U:"#77b9e6",B:"#ac8ac3",R:"#ed8b65",G:"#9bc889",C:"#c5c9cc"};
 const ui=mountCardParts();
 let game=createEngine(1), selected=null, schoolOpen=false, preview=null, heroKey="", speed=1, rallying=false, moving=false, accumulator=0,last=null,lastEvent=-1, selectedCard=null, handKey="", towerCardKey="", kwOpen=null, kwSel="", cardKwOpen=null, cardTipKey="", deckCountKey="", contributionKey="";
 const buttons=[], choices={}, statEls={};
 const portrait=matchMedia("(orientation: portrait)");
 const labels={returns:"Troops returned",sacrifices:"Troops sacrificed",damage:"Damage dealt",towerDamage:"Direct tower damage",troopDamage:"Troop damage",deathDamage:"Death-trigger damage",spellDamage:"Spell damage",manaEarned:"Mana earned",farmMana:"Farm income",killMana:"Kill income",waveMana:"Wave rewards",earlyMana:"Early-call mana",earlyCalls:"Early calls",spent:"Mana spent",refunds:"Resale refunds",kills:"Enemies defeated",leaks:"Enemies escaped",summoned:"Troops summoned",fallen:"Troops fallen",casts:"Spells cast",draws:"Cards drawn",triggers:"Combo triggers",healing:"Healing restored",control:"Control applications",soulMana:"Soul income",spellMana:"Spell income",sandboxMana:"Sandbox grants",commanderMana:"Commander mana",commanderDamage:"Commander damage",commanderArmyDamage:"Commander token damage",blockedEnemyTicks:"Enemy delay (enemy-seconds)",bossBlockedTicks:"Boss delay (enemy-seconds)",commanderBlockedTicks:"Commander delay (enemy-seconds)",commanderArmyBlockedTicks:"Commander token delay (enemy-seconds)",immuneHits:"Immune hits",immuneDamage:"Damage stopped by immunity",resistedDamage:"Damage resisted"};
 const toolLabel=(el,full,short)=>{if(!el)return;el.setAttribute("aria-label",full);el.title=full;const l=el.querySelector(".end-tool-label");if(l)l.textContent=short;};
 const text=(el,value)=>{const s=String(value);if(el.textContent!==s)el.textContent=s;};
 // Drawn icons (SVG) so they look the same in every font.
 const ICONS={pause:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>',play:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.7l-10-6.6A1 1 0 0 0 8 5.5z"/></svg>',sound:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15 9a4.2 4.2 0 0 1 0 6M17.6 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',mute:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5h3.2L12 5.5v13l-4.8-4H4z"/><path d="M15.5 9.5l5 5M20.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',music:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V6.2l10-2.2v11.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="6.6" cy="17.6" r="2.6"/><circle cx="16.6" cy="15.4" r="2.6"/></svg>',musicOff:'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 17.5V6.2l10-2.2v11.3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" opacity=".55"/><circle cx="6.6" cy="17.6" r="2.6" opacity=".55"/><circle cx="16.6" cy="15.4" r="2.6" opacity=".55"/><path d="M3.5 3.5l17 17" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>'};
 let toastTimer=0;
 const notice=(s,hold=false)=>{const el=$("notice");text(el,s);el.title=s;el.classList.add("show");clearTimeout(toastTimer);if(!hold)toastTimer=setTimeout(()=>el.classList.remove("show"),2600);};
 function showDialog(id){for(const d of document.querySelectorAll("dialog[open]"))d.close();$(id).showModal();accumulator=0;}
 function closeDialogs(){for(const d of document.querySelectorAll("dialog[open]"))d.close();accumulator=0;}
 $("menuOpen").addEventListener("click",()=>showDialog("menuDialog"));
 $("waveInfo").addEventListener("click",()=>showDialog("waveDialog"));
 $("statsOpen").addEventListener("click",()=>{ $("statsReport").hidden=true;text($("copyStatus"),"Copy a playtest report to paste into feedback.");showDialog("statsDialog");});
 $("copyStats").addEventListener("click",async()=>{const field=$("statsReport");const report=JSON.stringify(fullReport());field.value=report;const button=$("copyStats");button.disabled=true;try{if(!navigator.clipboard?.writeText)throw Error("Clipboard unavailable");await navigator.clipboard.writeText(report);field.hidden=true;text($("copyStatus"),"Stats copied. Paste the report into your feedback message.");}catch{field.hidden=false;field.focus();field.select();try{field.setSelectionRange(0,report.length);}catch{}text($("copyStatus"),"Automatic copying unavailable. Select and copy the report below.");}finally{button.disabled=false;}});
 $("sandboxOpen").addEventListener("click",()=>showDialog("sandboxDialog"));
 const allCommanders=Object.keys(game.commanders);let storage=null;try{storage=window.localStorage;}catch{}
 let profile=progress.load(storage,allCommanders),seenWaves=0,runXp=0;achievements.sanitize(profile,{...profile});
 const session={time:{},errors:[],started:Date.now()};
 const telemetry=createTelemetry({storage});
 const newTelemetryRun=()=>({id:globalThis.crypto?.randomUUID?.()??null,started:Date.now(),rulesVersion:VERSION,frames:createFrameStats()});
 let telemetryRun=newTelemetryRun();
 addEventListener("online",()=>void telemetry.flush());
 void telemetry.flush();
 const telemetryCheck=$("balanceTelemetry");
 telemetryCheck.checked=telemetry.enabled();
 telemetryCheck.addEventListener("change",()=>{telemetry.setEnabled(telemetryCheck.checked);telemetryCheck.checked=telemetry.enabled();});
 function recordTelemetry(outcome,battle=game,run=telemetryRun,time=session.time){
  if(!telemetry.enabled()||battle.state.wave<1)return;
  try{
   const report=battle.playtestReport();
   report.rulesVersion=run.rulesVersion||report.version;
   report.telemetry={...report.telemetry,occurredAt:new Date().toISOString(),realSeconds:Math.max(0,Math.floor((Date.now()-run.started)/1000)),
    device:navigator.maxTouchPoints>0&&Math.min(screen.width,screen.height)<600?"phone":navigator.maxTouchPoints>0?"touch":"desktop",
    speedSeconds:Object.fromEntries(Object.entries(time).map(([k,v])=>[k,Math.round(v/1000)])),
    ...(run.continuationWave?{continuationWave:run.continuationWave}:{}),...(run.frames?.count?{frameMs:run.frames.summary()}:{})};
   telemetry.record(run.id,outcome,report);
  }catch{/* Telemetry must not interrupt gameplay. */}
 }
 function recordReplacement(key){
  if(!telemetry.enabled())return;
  const currentKey=game.mission?MISSION_RUN_KEY:RUN_KEY;
  const saved=loadRun(key);
  if(key===currentKey&&runLive()&&(!saved||saved.telemetryContext?.id===telemetryRun.id)){
   recordTelemetry("abandoned");return;
  }
  if(!saved?.telemetryContext?.id)return;
  const prior=createEngine(1,saved.state.initialMode,saved.state.mapId,saved.missionId);
  if(prior.restore(saved))recordTelemetry("abandoned",prior,{...saved.telemetryContext,rulesVersion:saved.telemetryContext.rulesVersion||saved.version},saved.telemetryContext.speed||{});
 }

 // Player level chip in the battle HUD: ring shows progress to the next level; tap for details; "+XP" floats up when a wave clears.
 function levelInfo(){const lv=progress.level(profile),max=lv>=progress.MAX_LEVEL,from=progress.xpToReach(lv),to=progress.xpToReach(lv+1),next=max?null:progress.LEVEL_UNLOCKS[lv+1]||{};
  const names=next?[...(next.towers||[]).map(k=>game.roster[k]?.name||k),...(next.maps||[]).map(m=>MAPS[m]?.name||m),...(next.modes||[]).map(m=>({endless:"Endless Siege",onslaught:"Onslaught"})[m]||m),...(progress.levelReward(lv+1)?[progress.rewardText(progress.levelReward(lv+1))]:[])]:[];
  return {lv,max,have:profile.xp-from,need:to-from,pct:max?100:Math.max(0,Math.min(100,(profile.xp-from)/(to-from)*100)),names};}
 function renderHudLevel(){const i=levelInfo(),b=$("hudLevel");text($("hudLv"),String(i.lv));$("hudRing").style.setProperty("--p",i.pct.toFixed(1)+"%");b.setAttribute("aria-label","Level "+i.lv+(i.max?", max level":", "+i.have+" of "+i.need+" XP to level "+(i.lv+1)));b.classList.toggle("max",i.max);}
 function xpPop(n){const b=$("hudLevel"),el=document.createElement("span");el.className="xp-pop";el.textContent="+"+n+" XP";b.append(el);setTimeout(()=>el.remove(),1700);renderHudLevel();}
 let bossArtKey="",legendGallery=null;
 const cardArt=createCardArt({storage,onUpdate:name=>{legendGallery?.refreshArt(name);achMenu?.artUpdated();handKey="";bossArtKey="";if($("campDeckDialog").open)renderCampDeck();if($("battleDeckDialog").open)renderBattleDeck();if($("campShopDialog").open)renderCampShop();if($("draftDialog").open)renderDraft();if($("packDialog").open)renderPack();if($("codexDialog").open)renderCodex();}});
 // On-map enemies show their card's art crop once it has loaded (CORS-enabled so icons can still be exported).
 const portraits={};function enemyPortrait(k){const t=game?.types?.[k];if(!t)return null;let p=portraits[k];if(!p){const a=cardArt.get(t.name);if(!a)return null;const img=new Image();img.crossOrigin="anonymous";p=portraits[k]={img,ok:false};img.onload=()=>{p.ok=true;delete enemyIcons[k];peekKey="";};img.onerror=()=>{};img.src=a.art;}return p.ok?p.img:null;}
 const modelFaces={};
 function modelFace(id){if(!(id in modelFaces)){let url=null;try{const c=document.createElement("canvas");c.width=c.height=192;const x=c.getContext("2d");if(x){x.scale(6,6);createArt(x,{res:6}).unit(id,16,id==="urdragon"?48:41,{ally:true,flying:id==="urdragon",hp:1,showHealth:false,time:0,id:0,animate:false});url=c.toDataURL();}}catch{}modelFaces[id]=url;}return modelFaces[id];}
 function paintArt(el,name){const a=cardArt.get(name);el.classList.toggle("has-art",!!a);if(a)el.style.setProperty("--art",'url("'+a.art+'")');return a;}
 function applyDefaultCommander(){if(game.state.mode==="sandbox"||!profile.last)return;game.command({type:"commander",id:profile.last});}
 function selectableCommanders(mode,starter){
  return starter?progress.STARTERS:[...progress.available(profile,mode,allCommanders),null];
 }
 function rememberCommander(id,mode,starter){
  if(mode==="sandbox")return;
  if(starter)progress.chooseStarter(profile,id);
  else profile.last=id;
  progress.save(storage,profile);
 }
 function openBattleCommanders(){
  const s=game.state,c=s.commander,activeId=c?.id??null;
  const canChoose=!s.daily&&!game.mission?.commander&&s.wave===0&&s.phase==="ready";
  const starter=canChoose&&!profile.starter&&s.mode!=="sandbox"&&!game.mission?.category;
  const liveStatus=c?c.dead?"Returns in "+Math.max(0,Math.ceil((c.respawnAt-s.tick)/10))+"s"
   :`${c.hp} / ${c.maxHp} HP · ${c.attack+c.growth} ATK · ${c.kills} kills`:"No commander assigned";
  moving=false;renderHud();
  legendGallery.open({title:"Commander library",context:canChoose?"Choose before wave 1":s.daily||game.mission?.commander?"Commander assigned for this battle":"Commander selection closes after wave 1 starts",
   activeId,defaultId:starter?progress.STARTERS[0]:activeId,liveStatus,
   selectable:canChoose?selectableCommanders(s.mode,starter):null,
   onMove:c&&!c.dead?selectCommander:null,
   onConfirm:canChoose?id=>{
    if(!game.command({type:"commander",id}))return;
    rememberCommander(id,s.mode,starter);closeDialogs();saveRun();renderHud();
    notice(id?game.commanders[id].name+" leads your defense.":"No commander selected.");
   }:null
  });
 }
 function chooseBeforeBattle(mode,context,launch,onCancel,allowStarter=true){
  const starter=!profile.starter&&mode!=="sandbox"&&allowStarter;
  legendGallery.open({title:starter?"Choose your first commander":"Choose a commander",context,deploy:true,
   selectable:selectableCommanders(mode,starter),defaultId:starter?progress.STARTERS[0]:profile.last,
   onConfirm:id=>{rememberCommander(id,mode,starter);launch(id);},onCancel
  });
 }
 function checkUnlocks(){if(game.mission){if(game.state.waveHistory.length!==achWaves){achWaves=game.state.waveHistory.length;achTick(false);}return;}const s=game.state;if(s.waveHistory.length===seenWaves)return;const lastWave=s.waveHistory.at(-1);if(!lastWave){seenWaves=0;return;}const cleared=s.waveHistory.slice(seenWaves).map(w=>w.wave);seenWaves=s.waveHistory.length;if(s.mode!=="sandbox"&&s.mana>=500&&Object.values(s.towers).some(t=>{const c=game.upgradeCost(t);return c!==null&&c<=s.mana;}))notice("Spare mana: towers with a gold ▲ can be upgraded. Tap one.");const xp0=profile.xp,ups=progress.gainXp(profile,cleared,s.mode),gained=profile.xp-xp0;if(gained>0){runXp+=gained;xpPop(gained);}if(!s.daily)for(const u of ups)for(const k of u.towers||[])game.command({type:"unlock",kind:k});const lvPay=ups.length?payLevels():null;if(ups.length){const top=ups.at(-1),opened=ups.flatMap(u=>[...(u.towers||[]).map(k=>game.roster[k].name),...(u.maps||[]).map(m=>MAPS[m].name),...(u.modes||[]).map(m=>({endless:"Endless Siege",onslaught:"Onslaught"})[m]),...revealedAt(u.level)]).filter((x,i,a)=>a.indexOf(x)===i);const paid=lvPay?.levels.length?levelPayText(lvPay):"";setTimeout(()=>{banner("Level "+top.level+"!",opened.length?"Unlocked: "+opened.join(", "):paid,"win");notice("Level "+top.level+"! "+(opened.length?"Unlocked: "+opened.join(", ")+". ":"")+(paid?"Rewards: "+paid+".":""),true);$("hudLevel").classList.add("leveled");setTimeout(()=>$("hudLevel").classList.remove("leveled"),2600);},900);sfx.play("star");}if(s.frontier){const f=frontier.payout(cleared,s.frontier.paidTo,s.omens?.length||0);s.frontier.paidTo=f.paidTo;if(f.gold>0){s.frontier.gold+=f.gold;camp.treasure+=f.gold;saveCamp();renderCampBar();banner("Frontier wave "+f.paidTo,"+"+f.gold+" ◆ Treasure for your campaign","win");sfx.play("coin");}if(frontier.recordBest(profile,game.map.id,lastWave.wave))progress.save(storage,profile);}checkFeats();achWaves=s.waveHistory.length;achTick(false);const fresh=progress.recordRun(profile,{wave:lastWave.wave,mode:s.mode,difficulty:s.difficulty,fallen:s.stats.fallen,returns:s.stats.returns,sacrifices:s.stats.sacrifices,won:s.phase==="won",colors:Object.values(s.towers).map(t=>game.roster[t.kind].color)});progress.save(storage,profile);if(fresh.length)notice("New commander unlocked: "+fresh.map(id=>game.commanders[id].name).join(", ")+". Choose them before wave 1 of your next run.");}
 $("commanderOpen").setAttribute("aria-haspopup","dialog");
 $("commanderOpen").addEventListener("click",openBattleCommanders);
// Voice barks: towers speak in their school's voice (deeper as they rank up); commanders have their own.
 function towerSay(pad,kind){const t=game.state.towers[pad],p=game.map.pads[pad];if(!t||!p)return;sfx.say({color:game.roster[t.kind]?.color,tier:t.tier},kind,{pan:(p.x/game.map.width*2-1)*.7});}
 function commanderSay(kind){const c=game.state.commander;if(c&&!c.dead)sfx.say({commander:c.id},kind);}
function selectCommander(){commanderSay("select");selectedCard=null;rallying=false;preview=null;schoolOpen=false;selected=null;moving=true;$("padSelect").value="";notice("Tap the road to move your commander. Tap the portrait for details.");renderHud();}
function cancelMove(){if(!moving)return false;moving=false;$("notice").classList.remove("show");renderHud();return true;}
let moveMark=null,movedOnce=false;const heroWalk={actor:null,p:0,casts:0,castAt:-Infinity};
function commanderAt(x,y){const c=game.state.commander;if(!c||c.dead)return false;const q=game.pointAt(heroWalk.actor===c?heroWalk.p:c.progress);return Math.hypot(x-q.x,y-(q.y-10))<=30;}
function onRoad(x,y){const q=game.pointAt(game.nearestPath(x,y));return Math.hypot(x-q.x,y-q.y)<=46;}
document.addEventListener("keydown",e=>{if(!portrait.matches&&e.key==="Escape"&&cancelMove())e.preventDefault();});
 for(const b of document.querySelectorAll("[data-close]"))b.addEventListener("click",closeDialogs);
 $("clearSelection").addEventListener("click",()=>{if(schoolOpen&&!game.state.towers[selected]){schoolOpen=false;preview=null;renderHud();}else selectPad(null);});
 for(const b of document.querySelectorAll("[data-school]"))b.addEventListener("click",()=>{$("colorFilter").value=b.dataset.school;schoolOpen=true;preview=null;renderHud();});
 $("castInstant").addEventListener("click",()=>{if(selectedCard!==null)cast(selectedCard);});
 function cast(index,target={}){
  const id=game.state.hand[index],spell=game.cards[id];
  if(!spell)return false;
  moving=false;
  if(game.command({type:"cast",index,...target})){
   const cmd=game.state.commander,{keep,width,height}=game.map;
   const home={x:Math.max(45,Math.min(width-45,keep.x)),y:Math.max(45,Math.min(height-45,keep.y))};
   const point=spell.target==="ground"?target:spell.target==="tower"?game.map.pads[target.pad]
    :cmd&&!cmd.dead?game.pointAt(cmd.progress):home;
   fx.spell(id,spell.color,point,performance.now());
   selectedCard=null;
   notice(spell.name+" resolved.");
   renderHud();
   return true;
  }
  notice("Invalid spell target or insufficient mana. No mana spent.");
  return false;
 }

 // Keep mono-color weaknesses and position traps visible before spending mana.
 function towerTargetHint(kind,t=null){
  if(kind==="beast")return t?.tier>=3&&t.branch==="A"?"Reach: Beast Pack attacks and blocks flyers; its damage remains physical.":"Ground troops cannot hit flyers or physical-immune enemies. Beast Pack gains Reach at Tier III.";
  if(kind==="thorn")return t?.tier>=3&&t.branch==="B"?"Ground only. Venom Thicket poison bypasses physical immunity over time; its initial attack remains physical.":"Ground only. Physical immunity blocks direct damage. Choose Venom Thicket at Tier III for armor-piercing poison.";
  if(kind==="pyre")return "Ground only; physical-immune enemies ignore blasts.";
  if(kind==="judgment")return t?.tier>=3&&t.branch==="A"?"Hits flyers; full armor penetration, including physical immunity.":"Hits flyers; Titan Slayer at Tier III pierces physical immunity, Crown of Arrows specializes in multiple targets.";
  if(kind==="hex")return "Hits flyers and reveals shroud. Curses amplify damage taken by 35%; Doom Sigil lasts longer, Spreading Curse covers crowds." ;
  if(kind==="grove")return "Mana generation only. Invest in road defense before expanding your economy.";
  if(kind==="arcanum")return t?.tier>=3&&t.branch==="A"?"Hits fliers; Deep Freeze reveals shrouded enemies in range.":"Hits fliers; Deep Freeze at Tier III reveals shrouded enemies.";
  if(kind==="mirror")return t?.tier>=3&&t.branch==="A"?"Hits fliers; physical echoes prioritize magic-immune targets.":"Hits fliers; Endless Reflections at Tier III can hit magic-immune enemies.";
  if(kind==="storm")return "Hits flyers; magic-immune enemies resist its lightning.";
  return ["splash","root","troops"].includes(game.roster[kind]?.kind)?"Ground only.":["arcane","strike","chain","hex","mirror"].includes(game.roster[kind]?.kind)?"Hits fliers.":"";
 }
 function towerPlacementHint(p,d,t=null){
  if(!p||!d)return "";
  if(d.kind==="troops"){const hints=[];if(game.map.tunnel.length)hints.push("Mountain tunnel: ground enemies cannot be blocked inside; set the rally outside.");if(game.map.entrances.length>1)hints.push("Use a shared-road rally to cover both approaches.");if(t&&game.state.wave>=Math.max(3,(t.builtWave||0)+2)&&!t.damage&&!(t.blockTicks>0))hints.push("No recorded combat contribution yet; check this rally point against the active road.");return hints.join(" ");}
  if(!AIMED.includes(d.kind))return "";
  const r=game.towerRange(t||{id:p.id,kind:preview,tier:1,branch:null,growth:0});
  let exposed=0,hidden=0;
  for(const [start,end] of game.map.spans)for(let at=start;at<=end;at+=35){
   const q=game.pointAt(at),dx=q.x-p.x,dy=q.y-p.y;
   if(dx*dx+dy*dy>r*r)continue;
   if(game.map.tunnel.some(z=>q.x>=z.x&&q.x<=z.x+z.w&&q.y>=z.y&&q.y<=z.y+z.h))hidden++;
   else exposed++;
  }
  if(!exposed)return hidden?"Warning: only tunnel road is in range; ground targets stay hidden.":"Warning: no exposed road is within firing range.";
  if(exposed<=3)return "Warning: very limited exposed road coverage at this pad.";
  if(hidden)return "Part of this tower's ground coverage is hidden by the mountain tunnel.";
  return "";
 }
 function selectPad(id){if(selectedCard!==null&&id!==null&&game.cards[game.state.hand[selectedCard]]?.target==="tower"){cast(selectedCard,{pad:id});return;}if(id!==null&&id===selected){id=null;}if(id!==null)$("notice").classList.remove("show");selected=id;rallying=false;moving=false;schoolOpen=false;preview=null;$("padSelect").value=id===null?"":String(id);if(id!==null&&game.state.towers[id])towerSay(id,"select");renderHud();}
 // Pad buttons follow the battlefield; rebuilt when a run starts on another map.
 function buildPads(){$("pads").replaceChildren();buttons.length=0;for(const o of [...$("padSelect").options])if(o.value!=="")o.remove();
 for(const p of game.map.pads){
  const b=document.createElement("button");b.className="pad"+(p.bonus?" "+p.bonus:"");b.type="button";b.style.left=p.x/game.map.width*100+"%";b.style.top=p.y/game.map.height*100+"%";b.addEventListener("click",()=>selectPad(p.id));b.addEventListener("dragover",e=>e.preventDefault());b.addEventListener("drop",e=>{e.preventDefault();const i=Number(e.dataTransfer.getData("application/x-archamancy-card"));if(e.dataTransfer.types.includes("application/x-archamancy-card"))cast(i,{pad:p.id});});$("pads").append(b);buttons.push(b);
  const o=document.createElement("option");o.value=p.id;o.textContent="Pad "+(p.id+1)+(p.bonus==="spring"?" · Mana spring":p.bonus==="height"?" · High ground":"");$("padSelect").append(o);
 }}
 buildPads();
 $("padSelect").addEventListener("change",e=>selectPad(e.target.value===""?null:Number(e.target.value)));
 // Small portraits of each tower, drawn once with the battlefield art, for the ring menu.
 const towerIcons={};try{const k=Math.min(3,Math.max(2,Math.ceil(devicePixelRatio||1)));for(const key of Object.keys(game.roster)){const c=document.createElement("canvas");c.width=76*k;c.height=95*k;const a=c.getContext("2d");a.scale(k,k);createArt(a,{res:k}).tower({kind:key,tier:1},{x:38,y:88});towerIcons[key]=c.toDataURL();}}catch{}
 for(const [key,def] of Object.entries(game.roster)){
  const b=document.createElement("button");b.type="button";b.className="tower-choice";b.style.setProperty("--school",colors[def.color]);b.title=def.role+" "+towerTargetHint(key);b.setAttribute("aria-label",def.name+", "+def.cost+" mana. "+def.role+" "+towerTargetHint(key));
  const stripe=document.createElement("span");stripe.className="stripe";stripe.style.background=colors[def.color];
  const body=document.createElement("span"),name=document.createElement("strong"),desc=document.createElement("small"),price=document.createElement("span");
  name.textContent=def.name;desc.textContent=def.role+" "+towerTargetHint(key);body.append(name,desc);
  // 13.92: anti-air towers carry a badge in the build menu.
  if(FLIGHT_CAPABLE.includes(def.kind)){const air=document.createElement("em");air.className="air-badge";air.textContent="✈";air.title="Anti-air: can hit flying enemies";air.setAttribute("aria-hidden","true");b.append(air);b.setAttribute("aria-label",b.getAttribute("aria-label")+" Anti-air.");}price.className="price";price.textContent=def.cost;b.append(stripe,body,price);
  if(towerIcons[key])b.style.backgroundImage="url("+towerIcons[key]+")";
  b.addEventListener("click",()=>{if(game.atTowerLimit()){notice("Tower limit reached. Sell a tower to build another.");return;}if(game.state.locked?.includes(key)){notice(def.name+" opens at player level "+progress.unlockLevel("towers",key)+". Clear waves to earn XP.");return;}if(preview!==key){preview=key;renderHud();return;}if(game.command({type:"build",pad:selected,kind:key})){towerSay(selected,"build");notice(def.name+" built.");selected=null;preview=null;schoolOpen=false;renderHud();}else notice("Not enough mana.");});
  $("buildMenu").append(b);choices[key]=b;
 }
 for(const [k,label] of Object.entries(labels)){const d=document.createElement("div"),l=document.createElement("span"),v=document.createElement("strong");d.className="stat";l.textContent=label;d.append(l,v);$("statistics").append(d);statEls[k]=v;}
 $("colorFilter").addEventListener("change",renderHud);
 for(const [key,d] of Object.entries(game.cards)){const o=document.createElement("option");o.value=key;o.textContent=d.name;$("sandboxCard").append(o);}
 for(const key of Object.keys(game.types)){const o=document.createElement("option");o.value=key;o.textContent=key;$("sandboxEnemy").append(o);}
 for(const [id,fn] of Object.entries({addMana:()=>({type:"sandboxMana",amount:10000}),healBase:()=>({type:"sandboxHeal"}),clearEnemies:()=>({type:"sandboxClear"}),addCard:()=>({type:"sandboxCard",card:$("sandboxCard").value}),spawn:()=>({type:"sandboxEnemy",enemy:$("sandboxEnemy").value,count:10})}))$(id).addEventListener("click",()=>{notice(game.command(fn())?"Sandbox action applied.":"Sandbox action unavailable (hand or battlefield capacity may be full).");renderHud();});
 ui.stormChip.addEventListener("click",()=>notice("Storm: every spell you cast this wave makes the next one 5% stronger, up to +25%. It resets when a new wave starts."));
 $("cancelCard").addEventListener("click",()=>{selectedCard=null;renderHud();});
 $("discard").addEventListener("click",()=>{if(selectedCard!==null&&game.command({type:"discard",index:selectedCard})){selectedCard=null;notice("Card discarded.");renderHud();}});
 function makeDeckEditor(){const list=$("deckList");list.replaceChildren();for(const [id,d] of Object.entries(game.cards)){const l=document.createElement("label"),s=document.createElement("select"),pic=document.createElement("span"),info=document.createElement("span"),name=document.createElement("strong"),detail=document.createElement("small");l.className="spellbook-entry";l.style.setProperty("--school",colors[d.color]||colors.C);pic.className="spellbook-art";pic.setAttribute("aria-hidden","true");const a=paintArt(pic,d.name);if(!a)pic.textContent="✦";name.textContent=d.name;detail.textContent=d.type+" · "+game.castCost(id)+" mana"+(a?" · Art: "+a.artist:"");info.append(name,detail);l.append(pic,info);s.setAttribute("aria-label",d.name+" copies");s.dataset.card=id;for(let i=0;i<=3;i++){const o=document.createElement("option");o.value=i;o.textContent=i;s.append(o);}s.value=game.state.deck.filter(k=>k===id).length;s.addEventListener("change",updateDeckCount);l.append(s);list.append(l);}updateDeckCount();}
 function configuredDeck(){return [...$("deckList").querySelectorAll("select")].flatMap(s=>Array(Number(s.value)).fill(s.dataset.card));}
 function updateDeckCount(){const n=configuredDeck().length;text($("deckCount"),n+" / 30 cards");$("applyDeck").disabled=n!==30||game.state.wave!==0;}
 $("deckToggle").addEventListener("click",()=>{if(game.state.kit){notice(game.mission?.deck?"This mission uses a fixed spellbook.":"Gauntlet battles use your campaign deck. Change it from the world map: Deck and Shop.",true);return;}makeDeckEditor();showDialog("deckDialog");});
 $("applyDeck").addEventListener("click",()=>{if(game.command({type:"deck",deck:configuredDeck()})){selectedCard=null;closeDialogs();notice("Spellbook applied.");renderHud();}});
 $("start").addEventListener("click",()=>{if(game.command({type:game.state.phase==="won"?"continue":game.state.phase==="active"?"early":"wave"})){notice(game.state.phase==="ready"?"Endless continuation unlocked. Start the next wave.":"Wave "+game.state.wave+" begins."+(game.state.waveCalls.at(-1)?.early?" Early bonus +"+game.state.waveCalls.at(-1).bonus+" mana.":""));if(speed===0)setSpeed(1);selected=null;renderHud();}});
 $("upgrade").addEventListener("click",()=>{const t=game.state.towers[selected];if(!t)return;if(preview!=="upgrade"&&t.tier!==2){preview="upgrade";renderHud();return;}preview=null;if(t.tier===2){const pane=$("branchChoices");pane.replaceChildren();text($("branchTitle"),game.roster[t.kind].name+" · Choose specialization");for(const option of game.branchOptions(t)){const b=document.createElement("button"),name=document.createElement("strong"),desc=document.createElement("span"),ultimate=document.createElement("small"),price=document.createElement("em");b.type="button";b.dataset.branch=option.id;name.textContent=option.name;desc.textContent=option.description;ultimate.textContent="T4 · "+option.ultimate;price.textContent=game.upgradeCost(t).toLocaleString()+" mana";b.disabled=game.state.mana<game.upgradeCost(t);const stats=document.createElement("div");stats.className="stat-chips upgrade-stat-line";paintChips(stats,chipList(game.towerStats(t),game.upgradePreview(t,option.id)));b.append(name,desc,stats,ultimate,price);b.addEventListener("click",()=>{if(game.command({type:"upgrade",pad:selected,branch:option.id})){towerSay(selected,"upgrade");closeDialogs();notice(game.branchName(game.state.towers[selected])+" unlocked.");renderHud();}});pane.append(b);}showDialog("branchDialog");return;}if(game.command({type:"upgrade",pad:selected})){towerSay(selected,"upgrade");notice(game.branchName(t)+" upgraded.");}renderHud();});
 $("sell").addEventListener("click",()=>{if(preview!=="sell"){preview="sell";renderHud();return;}preview=null;if(game.command({type:"sell",pad:selected})){rallying=false;selected=null;notice("Tower sold.");}renderHud();});
 const TARGET_NAMES={first:"First",last:"Last",strong:"Strongest",close:"Closest"},TARGET_ICONS={first:"⇥",last:"⇤",strong:"♛",close:"◎"},TARGET_TIPS={first:"the enemy closest to your keep",last:"the enemy furthest back",strong:"the enemy with the most health",close:"the enemy nearest this tower"};
 const FLIGHT_NAMES={both:"Both",flying:"Flying first",ground:"Ground first"},FLIGHT_ICONS={both:"◎",flying:"✈",ground:"◆"};
 $("clearRubble").addEventListener("click",()=>{const pad=selected;if(pad===null)return;const cost=game.state.rubble?.[pad];if(game.command({type:"clear",pad})){sfx.play("sell");notice("Ruins cleared. Pick a tower school to build here.");renderHud();}else notice("You need "+cost+" mana to clear these ruins.");});
 $("targetMode").addEventListener("click",()=>{const t=game.state.towers[selected];if(!t)return;const m=TARGET_MODES[(TARGET_MODES.indexOf(t.target||"first")+1)%TARGET_MODES.length];if(game.command({type:"target",pad:selected,mode:m})){sfx.play("click");notice("Targeting "+TARGET_NAMES[m]+": shoots "+TARGET_TIPS[m]+".");renderHud();}});
 $("flightMode").addEventListener("click",()=>{const t=game.state.towers[selected];if(!t)return;const m=FLIGHT_TARGET_MODES[(FLIGHT_TARGET_MODES.indexOf(t.flightTarget||"both")+1)%FLIGHT_TARGET_MODES.length];if(game.command({type:"flightTarget",pad:selected,mode:m})){sfx.play("click");notice(m==="both"?"Targeting flying and ground enemies.":m==="flying"?"Prioritizing flying enemies; shoots ground enemies when no eligible flyers are available.":"Prioritizing ground enemies; shoots flyers when no eligible ground enemies are available.");renderHud();}});
 $("rally").addEventListener("click",()=>{selectedCard=null;preview=null;rallying=!rallying;notice(rallying?"Tap a road location within this tower’s rally range.":"Rally selection cancelled.");renderHud();});
 function coords(e){const rect=canvas.getBoundingClientRect();return {x:(e.clientX-rect.left)*game.map.width/rect.width,y:(e.clientY-rect.top)*game.map.height/rect.height};}
 canvas.addEventListener("dragover",e=>e.preventDefault());
 canvas.addEventListener("drop",e=>{e.preventDefault();if(e.dataTransfer.types.includes("application/x-archamancy-card"))cast(Number(e.dataTransfer.getData("application/x-archamancy-card")),coords(e));});
 canvas.addEventListener("click",e=>{const {x,y}=coords(e);if(selectedCard!==null&&game.cards[game.state.hand[selectedCard]]?.target==="ground"){cast(selectedCard,{x,y});return;}if(moving){if(commanderAt(x,y)){cancelMove();return;}if(!onRoad(x,y)){cancelMove();if(selected!==null)selectPad(null);return;}moving=false;if(game.command({type:"commanderMove",x,y})){const q=game.pointAt(game.nearestPath(x,y));moveMark={x:q.x,y:q.y,at:performance.now()};movedOnce=true;sfx.play("click");commanderSay("move");$("notice").classList.remove("show");}else notice("Commander unavailable.");renderHud();return;}if(!rallying&&commanderAt(x,y)){selectCommander();return;}if(!rallying){if(selected!==null)selectPad(null);return;}if(game.command({type:"rally",pad:selected,x,y})){rallying=false;notice("Rally point moved.");}else notice("Choose a road position within the tower’s range.");renderHud();});
 function setSpeed(n){speed=n;accumulator=0;if(n)lastSpeed=n;const pb=document.querySelector("[data-speed='0']");if(pb){const want=n?"pause":"play";if(pb.dataset.icon!==want){pb.dataset.icon=want;pb.innerHTML=n?ICONS.pause:ICONS.play;pb.setAttribute("aria-label",n?"Pause":"Resume");}}for(const b of document.querySelectorAll("[data-speed]"))b.setAttribute("aria-pressed",String(Number(b.dataset.speed)===n));text($("speedCycle"),(n||lastSpeed)+"×");$("speedCycle").setAttribute("aria-pressed",String(n>1));}
 let lastSpeed=1;$("speedCycle").addEventListener("click",()=>setSpeed(speed===0?lastSpeed:speed>=3?1:speed+1));
 for(const b of document.querySelectorAll("[data-speed]"))b.addEventListener("click",()=>setSpeed(speed===0?lastSpeed:0));
 // Seasons the art can draw (terrain.mjs). The picker lists only these, and hides itself while summer is the only one.
 const SEASON_LOOKS=["summer","autumn","winter"];
 const mapSeasons=()=>SEASON_LOOKS.filter(s=>(MAPS[mapPick()].seasons||SEASON_LOOKS).includes(s));
 const seasonPick=()=>{const ok=mapSeasons();return ok.includes(profile.season)?profile.season:ok[0]||"summer";};
 const mapLook=()=>game.map.id+":"+game.map.season;
 let mapKey=mapLook();
 function useMap(){if(mapLook()===mapKey)return;mapKey=mapLook();buildPads();paintTerrain();placeStart();}
 function restart(mode,dc=null,from=null,mission=null,commanderId,difficulty=profile.difficulty,isFrontier=false){
  recordReplacement(mission?MISSION_RUN_KEY:RUN_KEY);
  clearRun(mission?MISSION_RUN_KEY:RUN_KEY);
  telemetryRun=newTelemetryRun();
  game=dc?createEngine(dc.seed,"campaign",dc.map):createEngine(from?.seed??1,mode,mission?.mapId||from?.mapId||mapPick(),mission?.id);
  if(dc){mode="campaign";game.state.daily={date:dc.date,commander:dc.commander,twist:dc.twist};}
  if(!dc&&!mission&&mode==="endless"&&(isFrontier||from?.frontier))game.state.frontier={paidTo:0,gold:0};
  game.command({type:"season",season:dc?dc.season:from?.season||(mission?thumbSeason(mission.mapId):seasonPick())});
  useMap();fx.reset();$("waveBanner").hidden=true;$("endScreen").hidden=true;
  seenWaves=0;runXp=0;achBank={};achWaves=0;achPeak={};renderHudLevel();session.time={};
  if(dc){
   game.command({type:"difficulty",level:dc.difficulty});
   if(dc.onslaught)game.command({type:"onslaught",on:true});
   game.command({type:"locks",towers:daily.dailyLocks(dc,game.roster)});
   game.command({type:"commander",id:dc.commander});
   const dk=daily.dailyKit(dc,game.state.deck);if(dk)game.command({type:"kit",...dk});
  }else if(mode!=="sandbox"){
   game.command({type:"difficulty",level:from?.difficulty||difficulty});
   if(!mission?.category)game.command({type:"perks",perks:from?.perks||profile.perks});
   if(!mission&&mode==="campaign"&&(from?!!from.onslaught:profile.onslaught&&progress.isOpen(profile,"modes","onslaught")))game.command({type:"onslaught",on:true});
   {const om=from?(from.omens||[]):feats.activeOmens(profile);if(!mission&&(mode==="campaign"||game.state.frontier)&&om.length)game.command({type:"omens",omens:om});}
   if(!mission?.category)game.command({type:"locks",towers:Array.isArray(from?.locked)?from.locked:progress.lockedTowers(profile)});
  }
  if(!dc&&!mission?.commander){
   if(commanderId!==undefined)game.command({type:"commander",id:commanderId});
   else if(from)game.command({type:"commander",id:from.commander?.id??null});
   else applyDefaultCommander();
  }
  if(!dc&&(mode==="campaign"||game.state.frontier)&&!mission?.deck){
   const kit=from?.kit&&Array.isArray(from.deck)?{deck:from.deck,relics:from.kit.relics,boons:from.kit.boons,lands:from.kit.lands,up:from.kit.up,ante:from.kit.ante}:campaignLib.kitFor(camp);
   game.command({type:"kit",...kit});
  }
  selected=null;selectedCard=null;rallying=false;moving=false;schoolOpen=false;preview=null;
  heroKey="";lastEvent=-1;handKey="";contributionKey="";
  setSpeed(1);$("padSelect").value="";$("mode").value=mode;closeDialogs();
  notice(dc?"Daily Challenge: "+dc.detail:"New "+mode+" run. Select a build pad.");
  renderHud();
 }
 let restartSource=null;
 function askRestart(source){
  const run=source==="title"?loadRun()?.state:game.state;
  if(!run)return;
  restartSource=source;
  const mission=source==="menu"?game.mission:null;
  const mapName=mission?.name||MAPS[run.mapId]?.name||"this battlefield";
  text($("restartConfirmText"),"Restart "+mapName+" from wave 1? "+(mission?"Your saved Gauntlet will still be available.":"This permanently replaces the current run at wave "+run.wave+". Permanent unlocks and campaign rewards remain."));
  showDialog("restartConfirmDialog");
  $("restartCancel").focus();
 }
 function cancelRestart(){
  const source=restartSource;
  restartSource=null;
  $("restartConfirmDialog").close();
  if(source==="menu")showDialog("menuDialog");
 }
 $("restartCancel").addEventListener("click",cancelRestart);
 $("restartConfirmDialog").addEventListener("cancel",event=>{event.preventDefault();cancelRestart();});
 $("restartConfirm").addEventListener("click",()=>{
  const source=restartSource;
  const run=source==="title"?loadRun()?.state:game.state;
  restartSource=null;
  if(!run){$("restartConfirmDialog").close();return;}
  const challenge=run.daily?dailyOf(run.daily.date):null;
  const mission=source==="menu"?game.mission:null;
  restart(run.mode,challenge,run,mission);
  if(source==="title"){$("titleScreen").hidden=true;sfx.unlock();sfx.music(true);}
  notice(mission?mission.name+" restarted at wave 1.":"Run restarted at wave 1. Your previous run was replaced.",true);
 });
 $("restart").addEventListener("click",()=>askRestart("menu"));
 $("newMode").addEventListener("click",()=>{if(!game.mission)startRun($("mode").value,{onCancel:()=>showDialog("menuDialog")});});
 function waveText(n){return game.waveSpec(n).map(x=>{const [k,c]=x.split(":"),d=game.types[k];return (d.boss&&k!=="titan"?"BOSS ":"")+d.name+" × "+c;}).join(" · ");}
 function traitText(n){const seen=new Set();return game.waveSpec(n).map(x=>x.split(":")[0]).filter(k=>game.types[k].trait&&!seen.has(k)&&seen.add(k)).map(k=>game.types[k].name+": "+game.types[k].trait).join(" ");}
 function ringLabel(b,icon,price,label){const k=icon+"|"+price;if(b.dataset.k!==k){b.dataset.k=k;const i=document.createElement("span"),c=document.createElement("span");i.className="ring-icon";i.textContent=icon;c.className="price";c.textContent=price;b.replaceChildren(i,c);}b.setAttribute("aria-label",label);b.title=label;}
 // Keep the ring anchored to its pad and the description within the viewport.
 function placeRing(pad){
  const ring=$("ring"),rect=canvas.getBoundingClientRect(),rs=Math.max(38,Math.min(52,innerWidth*.052));
  const px=rect.left+pad.x/game.map.width*rect.width,py=rect.top+pad.y/game.map.height*rect.height;
  ring.style.left=pad.x/game.map.width*100+"%";
  ring.style.top=pad.y/game.map.height*100+"%";
  const above=py-48,below=innerHeight-py-8;
  const edge=above<rs*1.9?"top":below<rs*1.9?"bottom":"";
  ring.dataset.edge=edge;
  const info=$("ringInfo"),half=info.offsetWidth/2;
  ring.dataset.info=!edge&&above<rs*1.95+info.offsetHeight?"below":"";
  info.style.setProperty("--shift",(Math.max(half+8,Math.min(innerWidth-half-8,px))-px)+"px");
  for(const group of ring.querySelectorAll(".ring-items")){const items=[...group.children].filter(b=>!b.hidden);const n=items.length;if(!n)continue;
   let angles;if(group.id==="towerActions"){const hasFlight=items.some(b=>b.id==="flightMode");if(hasFlight){const sectors={upgrade:-90,flightMode:0,sell:90,targetMode:180};const top={upgrade:25,flightMode:70,targetMode:110,sell:155},bottom={upgrade:-155,flightMode:-110,targetMode:-70,sell:-25};angles=items.map(b=>(edge==="top"?top:edge==="bottom"?bottom:sectors)[b.id]??180);}else{angles=items.map(b=>b.id==="upgrade"?-90:b.id==="sell"?90:180);/* rally and target never show together */if(edge==="top")angles=angles.map(a=>a===-90?30:a===90?150:90);if(edge==="bottom")angles=angles.map(a=>a===-90?-90:a===90?-150:-30);}}
   else if(!edge)angles=items.map((_,i)=>-90+i*360/n);else{const mid=edge==="top"?90:-90,span=n>3?150:130;angles=items.map((_,i)=>mid-span/2+(n===1?span/2:i*span/(n-1)));}
   items.forEach((b,i)=>{const a=angles[i]*Math.PI/180;b.style.setProperty("--cx",Math.cos(a).toFixed(3));b.style.setProperty("--cy",Math.sin(a).toFixed(3));});}
 }
 function renderHero(){
  const s=game.state,c=s.commander,def=c?game.commanders[c.id]:null,face=$("heroFace");
  const art=def?cardArt.get(def.name):null,key=(c?.id||"none")+(art?"a":"");
  if(heroKey!==key){
   heroKey=key;
   face.classList.toggle("has-art",!!art);
   // No card art yet (offline, blocked or still loading): show the commander's own battlefield model instead of a letter.
   const stand=def&&!art?modelFace(c.id):null;face.classList.toggle("has-art",!!(art||stand));
   if(art||stand)face.style.setProperty("--art",'url("'+(art?art.art:stand)+'")');else face.style.removeProperty("--art");
   text(face,def?(art||stand?"":def.name[0]):"♛");
   if(def)$("commanderOpen").style.setProperty("--school",colors[def.color]);else $("commanderOpen").style.removeProperty("--school");
  }
  const hp=c?(c.dead?0:c.hp/c.maxHp):0;$("heroHp").style.width=Math.round(hp*100)+"%";$("commanderOpen").classList.toggle("fallen",!!c&&c.dead);{const btn=$("commanderOpen"),down=!!c&&c.dead;if(down&&moving)moving=false;const left=down?Math.max(0,c.respawnAt-s.tick):0;btn.style.setProperty("--respawn",down?(1-left/game.commanderRespawn).toFixed(3):"0");const tm=$("heroTimer"),txt=down?String(Math.ceil(left/10)):"";if(tm.textContent!==txt)tm.textContent=txt;tm.hidden=!down;}$("commanderOpen").classList.toggle("selected",moving);$("commanderOpen").setAttribute("aria-label",c?"Commander library · "+game.commanders[c.id].name+(c.dead?", fallen, returns in "+Math.ceil(Math.max(0,c.respawnAt-s.tick)/10)+" seconds":", health "+c.hp+" of "+c.maxHp):"Open commander library");}
 // Next-wave preview beside the wave button: who is coming, how many, and what each one shrugs off.
 const enemyIcons={},PEEK="archemancy.peek.v1";let peekKey="",peekOpen=true,airNotice=null;const smallScreen=()=>matchMedia("(max-width:900px),(max-height:500px)").matches;try{const v=storage?.getItem(PEEK);peekOpen=v==null?!smallScreen():v!=="0";}catch{peekOpen=!smallScreen();}

 function enemyIcon(k,plain){if(enemyIcons[k]!==undefined)return enemyIcons[k];try{const c=document.createElement("canvas"),r=2;c.width=c.height=40*r;const a=c.getContext("2d");a.scale(r,r);createArt(a,{res:r,portrait:plain?null:enemyPortrait}).unit(k,20,game.types[k].flying?40:31,{hp:1,time:0,id:1});enemyIcons[k]=c.toDataURL();}catch{enemyIcons[k]=plain?"":enemyIcon(k,true);}return enemyIcons[k];}
 const HIDDEN_HINT="Hidden: towers can only shoot her inside a Judgment Spire, Hex Sanctum or Deep Freeze Arcanum range, within reach of your troops or commander, for 3 s after any damage, and for 3 s each time she births Stalkers.";let warnedBoss=null;
// Bosses that shrug off one damage type say which towers still hurt them, so idle towers don't look broken.
 const MAGIC_KINDS=["arcane","chain","hex","mirror"];
 function towerNames(magic){return Object.values(game.roster).filter(r=>magic?MAGIC_KINDS.includes(r.kind):["strike","splash","root"].includes(r.kind)).map(r=>r.name);}
 function bossTag(e){return e.shroud&&!e.revealed?"Hidden":e.baseArmor>=100&&e.boss&&e.pushUntil>game.state.tick?"Breakthrough":e.baseArmor>=100&&e.boss&&e.heldAt>=game.state.tick-1&&(e.held||0)>=IMMUNE_BOSS_HOLD_TICKS-IMMUNE_BOSS_WARN_TICKS?"Breaking soon":e.cracked?"Cracked":e.armor>=100?"Magic only":e.resist>=100?"Physical only":"";}
 const BREAKTHROUGH_HINT="Physical-immune bosses warn after 4 seconds of being held and shove past blockers after 6 seconds for a brief window. This is their existing movement behavior.";
 function bossHint(e){const hint=e.shroud?HIDDEN_HINT:e.cracked?"Cracked below 40% health: every tower and troop can hurt it now.":e.armor>=100?"Only magic hurts it: "+towerNames(true).join(", ")+". Below 40% health it cracks and everything can hurt it.":e.resist>=100?"Only physical hurts it: "+towerNames(false).join(", ")+", troops, Endless Reflections Mirrorworks. Below 40% health it cracks and everything can hurt it.":"";return [hint,e.boss&&e.baseArmor>=100?BREAKTHROUGH_HINT:""].filter(Boolean).join(" ");}
 function enemyTags(d){const tags=[];if(d.boss)tags.push(["Boss","boss"]);if(d.flying)tags.push(["Flying","fly"]);if(d.armor>=100)tags.push(["Physical immune","armor"]);else if(d.armor>=40)tags.push(["Armored","armor"]);if(d.resist>=100)tags.push(["Magic immune","magic"]);else if(d.resist>=40)tags.push(["Magic resist","magic"]);if(d.shroud)tags.push(["Shrouded","shroud"]);if(d.regen)tags.push(["Regenerates","regen"]);return tags;}
 function renderPeek(s,early){const peek=$("wavePeek"),n=s.wave+1,overlap=bossOverlapWarning(game,s,n),counter=counterplayWarning(game,s,n),show=$("titleScreen").hidden&&selected===null&&selectedCard===null&&(s.phase==="ready"||(s.phase==="active"&&(early||s.mode==="campaign"&&n===4||!!firstFlyerWarning(game,s,n)||!!overlap||!!counter)))&&(s.mode!=="campaign"||n<=game.waveLimit);peek.hidden=!show;if(!show)return;
  peek.classList.toggle("closed",!peekOpen);$("wavePeekToggle").setAttribute("aria-expanded",String(peekOpen));const hint=[firstFlyerWarning(game,s,n)||overlap,counter,overlap?"":earlyOverlapWarning(game,s,n)].filter(Boolean).join(" "),key=n+"|"+s.phase+"|"+peekOpen+"|"+hint;if(key===peekKey)return;peekKey=key;
  text($("waveCounterHint"),hint);$("waveCounterHint").hidden=!hint;
  // 13.92: the first no-anti-air warning also pops a notice once per battle, so it is seen with the preview collapsed or in Onslaught.
  {const fly=firstFlyerWarning(game,s,n);if(fly&&/None of your towers|cannot hit them/.test(fly)&&airNotice!==game){airNotice=game;notice(fly);}}
  text($("wavePeekTitle"),(s.phase==="active"?"Next: wave ":"Wave ")+n);
  $("wavePeekList").replaceChildren(...game.waveSpec(n).map(x=>{const [k,c]=x.split(":"),d=game.types[k],li=document.createElement("li"),img=document.createElement("img"),name=document.createElement("span"),count=document.createElement("b"),tags=document.createElement("span");
   img.src=enemyIcon(k);img.alt="";name.className="peek-name";name.textContent=d.name;count.textContent="×"+c;tags.className="peek-tags";for(const [t,cls] of enemyTags(d)){const i=document.createElement("i");i.className="tag-"+cls;i.textContent=t;tags.append(i);}
   li.title=d.name+(d.trait?": "+d.trait:"");li.append(img,name,count,tags);if(d.boss)li.className="boss";return li;}));}
 $("wavePeekToggle").addEventListener("click",()=>{peekOpen=!peekOpen;try{storage?.setItem(PEEK,peekOpen?"1":"0");}catch{}renderHud();});
 // Commander ability: one tap power during waves, with a cooldown sweep around the button.
 function renderAbility(s){const b=$("abilityBtn"),c=s.commander,a=c&&ABILITIES[c.id];b.hidden=!a;if(!a)return;const left=Math.max(0,(c.abilityAt||0)-s.tick),ready=!c.dead&&s.phase==="active"&&left===0;
  b.disabled=!ready;b.classList.toggle("ready",ready);b.style.setProperty("--school",colors[game.commanders[c.id].color]);b.style.setProperty("--cd",left?(1-left/(a.cooldown*10)).toFixed(3):"1");text($("abilityName"),a.name);text($("abilityTimer"),left?Math.ceil(left/10)+"s":"");
  const why=c.dead?"Your commander has fallen.":s.phase!=="active"?"Use it during a wave.":left?"Ready in "+Math.ceil(left/10)+" s.":"Ready! Tap or press Q.";const label=a.name+": "+a.text+" "+why;if(b.title!==label){b.title=label;b.setAttribute("aria-label",label);}}
 function useAbility(){const c=game.state.commander;if(!c||!ABILITIES[c.id])return;if(game.command({type:"ability"})){sfx.play("ability");commanderSay("ability");notice(ABILITIES[c.id].name+"!");renderHud();}else notice(c.dead?"Your commander has fallen.":game.state.phase!=="active"?"Commander abilities work during waves.":"Not ready yet.");}
 $("abilityBtn").addEventListener("click",useAbility);addEventListener("keydown",e=>{if(!portrait.matches&&(e.key==="q"||e.key==="Q")&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName||"")&&$("titleScreen").hidden&&!document.querySelector("dialog[open]"))useAbility();});
 function renderHud(){
  const s=game.state,terminal=s.phase==="won"||s.phase==="lost";
  text($("health"),s.health);text($("traitInfo"),traitText(s.phase==="active"?s.wave:s.wave+1)||"No special traits in this wave.");text($("mana"),s.mana.toLocaleString("en-US"));text($("wave"),s.wave+(s.mode==="campaign"?" / "+game.waveLimit:" / ∞"));text($("enemies"),s.enemies.length+s.queue.length);text($("time"),Math.floor(s.tick/10)+"s");text($("phase"),s.phase==="won"?"VICTORY":s.phase==="lost"?"DEFEAT":s.phase==="ready"?"PREPARE":"IN COMBAT");
  const boss=s.enemies.find(e=>e.hp>0&&game.types[e.kind].boss&&e.kind!=="titan");$("bossBar").hidden=!boss;if(boss){$("bossBar").classList.toggle("crackable",!!(boss.baseArmor>=100||boss.baseResist>=100||boss.ability==="phase"));{const nm=game.types[boss.kind].name,el=$("bossName"),k=nm+(cardArt.get(nm)?"a":"");if(bossArtKey!==k){bossArtKey=k;const art=cardArt.get(nm);el.classList.toggle("with-art",!!art);if(art)el.style.setProperty("--art",'url("'+art.art+'")');}}text($("bossName"),game.types[boss.kind].name+(boss.phase?(boss.phase==="iron"?" · immune to physical":" · immune to magic"):""));$("bossFill").style.width=(100*boss.hp/boss.maxHp).toFixed(1)+"%";if(boss.shroud&&warnedBoss!==boss.id){warnedBoss=boss.id;notice(game.types[boss.kind].name+": "+HIDDEN_HINT,true);}const tag=bossTag(boss);$("bossHint").hidden=!tag;if(tag){text($("bossHint"),"ⓘ "+tag);$("bossHint").dataset.kind=boss.kind;$("bossHint").setAttribute("aria-label",bossHint(boss));}}
  const early=game.canCallEarly(),bonus=game.earlyBonus(),active=s.pendingWaves?.length||0;
  text($("preview"),terminal?(s.phase==="won"?(game.mission?"Mission complete.":"The passage is secure. Continue to Endless Siege."):"The fortress has fallen."):s.phase==="active"?"Remaining: "+(s.enemies.length+s.queue.length)+(early?" | Next wave "+(s.wave+1)+" · "+waveText(s.wave+1)+" | Early bonus +"+bonus+" mana ("+game.earlySeconds()+"s remaining)":""):waveText(s.wave+1)+" | Enemy health ×"+game.scale(s.wave+1).toFixed(2));
  const startText=s.phase==="won"?"Continue to endless":s.phase==="lost"?"Run finished":s.phase==="active"?(early?"Call wave "+(s.wave+1)+" early · +"+bonus+" mana · "+active+" active wave"+(active===1?"":"s"):s.mode==="campaign"&&s.wave>=game.waveLimit?"Final wave in progress":"Battlefield at capacity"):"Start wave "+(s.wave+1);
  $("start").disabled=s.phase==="lost"||(s.phase==="won"&&!!game.mission)||(s.phase==="active"&&!early);$("start").hidden=$("start").disabled;renderPeek(s,early);renderAbility(s);if(s.mode!=="sandbox"&&!game.mission)noteSeen(s);const risk=[bossOverlapWarning(game,s,s.wave+1)||earlyOverlapWarning(game,s,s.wave+1),counterplayWarning(game,s,s.wave+1)].filter(Boolean).join(" ");$("start").setAttribute("aria-label",startText+(risk?" "+risk:""));$("start").title=startText+(risk?" "+risk:"");$("start").classList.toggle("early",s.phase==="active");{const ol=game.onslaughtLeft();text($("startLabel"),s.phase==="won"?"Continue":ol!==null?(ol===0&&s.phase==="active"?"Wave "+(s.wave+1)+" waits: 3 on the road":"Wave "+(s.wave+1)+" in "+Math.ceil(ol/10)+"s"):s.phase==="active"?"+"+bonus+" ◈ · "+active+" active":"Wave "+(s.wave+1));}
  $("mode").disabled=$("newMode").disabled=$("replayTutorial").disabled=!!game.mission;
  text($("mode").options[0],game.mission?game.mission.name+" · "+game.waveLimit+" waves":"Gauntlet · 25 waves");
  $("sandbox").hidden=s.mode!=="sandbox";$("sandboxOpen").hidden=s.mode!=="sandbox";$("deckToggle").disabled=s.wave!==0||s.phase!=="ready";
  {const n=s.phase==="active"?s.storm||0:0,b=stormBonus(n);ui.stormChip.hidden=!n;if(n){const t="🌀 Storm "+n+" · next spell +"+Math.round(b*100)+"%";if(ui.stormChip.textContent!==t){text(ui.stormChip,t);ui.stormChip.setAttribute("aria-label","Storm "+n+": your next spell deals "+Math.round(b*100)+"% more damage. Each spell cast this wave adds 5%, up to 25%. Resets when the next wave starts.");}ui.stormChip.classList.toggle("max",b>=.25);}}const cycle=handCycleHint(game,s);text($("zones"),"Library "+s.library.length+" · Graveyard "+s.discard.length+(s.echo?" · Twincast armed":"")+(s.prism?" · Lithoform "+s.prism:"")+(cycle?" · "+cycle:""));
  const activeCard=selectedCard===null?null:game.cards[s.hand[selectedCard]];
  $("cardTip").hidden=!activeCard;if(activeCard)text($("cardName"),activeCard.name+" · "+game.castCost(s.hand[selectedCard])+" ◈");text($("castHint"),activeCard?activeCard.desc+(troopCardHint(game,s,s.hand[selectedCard])?" "+troopCardHint(game,s,s.hand[selectedCard]):""):"Select a card to inspect and cast.");
  // Spell card (13.80): type line, how to cast in one step, tappable keywords, artist credit.
  {const id=activeCard?s.hand[selectedCard]:null,how=activeCard?castHow(activeCard.target):null,kws=activeCard?spellKeywords(activeCard.desc):[],art=activeCard?cardArt.get(activeCard.name):null;const ck=JSON.stringify([id,activeCard?.type,kws,cardKwOpen,art?.artist]);if(ck!==cardTipKey){cardTipKey=ck;text(ui.cardType,activeCard?activeCard.type:"");ui.cardType.hidden=!activeCard?.type;ui.castHow.hidden=!how;if(how){text(ui.castHow,"");const i=document.createElement("span");i.className="how-ico";i.textContent=how.icon;ui.castHow.append(i,document.createTextNode(how.text+(activeCard.target==="ground"?" during a wave":"")));}paintKeywords(ui.cardKw,kws,cardKwOpen,k=>{cardKwOpen=k;renderHud();});text(ui.cardArtist,art?"Art: "+art.artist:"");ui.cardArtist.hidden=!art;}}
  $("castInstant").hidden=!activeCard||activeCard.target!=="none";$("castInstant").disabled=terminal||!activeCard||s.mana<game.castCost(s.hand[selectedCard]);
  $("discard").disabled=selectedCard===null||terminal;$("cancelCard").disabled=selectedCard===null;
  const hk=JSON.stringify([s.hand,selectedCard,game.commanderAlive("quill")]);if(handKey!==hk){handKey=hk;const hand=$("hand");hand.replaceChildren();for(const [i,id] of s.hand.entries()){const d=game.cards[id],b=document.createElement("button");b.type="button";b.className="spell";b.style.setProperty("--school",colors[d.color]);b.dataset.sigil=({W:"☼",U:"≈",B:"◈",R:"✷",G:"❧",C:"✦"})[d.color]||"✦";b.draggable=true;b.title=d.desc;b.setAttribute("aria-label",d.name+", "+game.castCost(id)+" mana. "+d.desc);b.dataset.index=i;b.setAttribute("aria-pressed",String(i===selectedCard));const n=document.createElement("strong"),price=document.createElement("em"),desc=document.createElement("small");n.textContent=d.name;price.textContent=game.castCost(id)+" ◈";desc.textContent=d.desc;const art=paintArt(b,d.name);if(art)b.title=d.desc+" · Art: "+art.artist;const how=castHow(d.target),tg=document.createElement("i");tg.className="tgt";tg.textContent=how.icon;tg.title=how.text;tg.setAttribute("aria-hidden","true");price.textContent=String(game.castCost(id));b.append(tg,n,price,desc);b.addEventListener("click",()=>{rallying=false;selected=null;selectedCard=selectedCard===i?null:i;renderHud();});b.addEventListener("dragstart",e=>{e.dataTransfer.setData("application/x-archamancy-card",String(i));});hand.append(b);}}for(const b of $("hand").children){b.disabled=terminal;b.classList.toggle("unaffordable",s.mana<game.castCost(s.hand[Number(b.dataset.index)]));}
  for(const p of game.map.pads){const b=buttons[p.id],t=s.towers[p.id],def=t?game.roster[t.kind]:null;b.classList.toggle("built",!!t);const up=t?game.upgradeCost(t):null;b.classList.toggle("can-up",up!==null&&up<=s.mana&&s.mode!=="sandbox");b.classList.toggle("rubble",!!s.rubble?.[p.id]);b.style.backgroundColor="";b.style.setProperty("--tier-color",t?colors[def.color]:"transparent");b.setAttribute("aria-pressed",String(selected===p.id));b.setAttribute("aria-label","Pad "+(p.id+1)+(t?", "+game.branchName(t)+", tier "+t.tier:p.bonus?", "+p.bonus:", empty"));text(b,t?"":p.bonus==="spring"?"◆":p.bonus==="height"?"▲":"");}
  const pad=selected===null?null:game.map.pads[selected],t=pad?s.towers[selected]:null;
  const pv=preview&&game.roster[preview]?game.roster[preview]:null;
  const status=t&&!preview?game.towerStatus(t):"";
  text($("towerStatus"),status);$("towerStatus").hidden=!status;
  text($("selection"),pv?pv.name+" · "+pv.cost+" ◈":t?game.branchName(t)+" · Tier "+t.tier:pad?(schoolOpen?({W:"White",U:"Blue",B:"Black",R:"Red",G:"Green"})[$("colorFilter").value]+" towers":"Build a tower"):"");
  text($("details"),pv?pv.role+" Tap again to build.":t&&preview==="upgrade"?(game.upgradeCost(t)===null?"Fully upgraded.":"Upgrade for "+game.upgradeCost(t)+" mana. Tap again to confirm."):t&&preview==="sell"?"Sell for "+Math.floor(t.paid*.7)+" mana. Tap again to confirm.":t?(t.kind==="grove"?"Harvests "+game.farmLimit(t)+" mana per wave, paid steadily while the wave runs"+(s.phase==="active"?" ("+(s.farmPaid[t.id]||0)+"/"+game.farmBudget(t)+" so far)":"")+". Anything left is paid when the wave is cleared.":(t.branch?game.branchOptions(t).find(o=>o.id===t.branch).description:game.roster[t.kind].role)):pad?(pad.bonus==="spring"?"Mana spring: +35% farm yield.":pad.bonus==="height"?"High ground: +30 attack range.":(schoolOpen?"Tap a tower to see it.":"Choose a school of magic.")):"");
  const tips=[];
  // Tower card (13.80): icon stats with green upgrade changes, tappable keywords, the tower's record and one short tip line.
  {let chips=[],kws=[],rec=[],bondInfo=[];if(pad&&(pv||t)&&preview!=="sell"){const sample=t||{id:pad.id,kind:preview,tier:1,branch:null,growth:0},def=game.roster[sample.kind];const current=game.towerStats(sample),next=preview==="upgrade"?game.upgradePreview(sample):null;chips=chipList(current,next);const k=def.kind,reach=!!(next||current).reach;kws=towerKeywords(def,next||current,["arcane","strike","chain","hex","mirror"].includes(k)?"air":["splash","root","troops"].includes(k)&&!reach?"ground":null);if(t&&!preview)rec=recordLine(t);
    // Guild Bonds and Veteran rank lines (13.81).
    {const troops=k==="troops",nameOf=id=>{const o=s.towers[id];return o?game.branchName(o):preview&&game.roster[preview]?game.roster[preview].name:"a tower";};const bl=t?bondLines(game.bondsOf(t),t.id,nameOf,troops,{pct:BOND_PCT}):pv?bondLines(game.bondPreview(pad.id,preview),pad.id,nameOf,troops,{preview:true,pct:BOND_PCT}):[];if(bl.length)kws.push("bond");bondInfo=bl.map(x=>"🔗 "+x);if(pv&&!bl.length&&["arcane","strike","splash","chain","hex","root","mirror","troops"].includes(k))bondInfo=["🔗 No guild bond here. Build near a tower of another color to bond."];if(t&&!preview){const v=vetLine(t.kills,{thresholds:VET_KILLS,names:VET_NAMES});if(v)bondInfo.push("🎖 "+v);if(vetRank(t.kills))kws.push("veteran");}}tips.push(towerTargetHint(sample.kind,t));const advice=towerPlacementHint(pad,def,t);if(advice)tips.push(advice);}
   const sel=selected+"|"+preview;if(sel!==kwSel){kwSel=sel;kwOpen=null;}const ck=JSON.stringify([chips,kws,rec,kwOpen,bondInfo]);if(ck!==towerCardKey){towerCardKey=ck;{const box=ui.towerBonds;box.replaceChildren(...bondInfo.map(x=>{const d=document.createElement("p");d.textContent=x;d.className=x.startsWith("🎖")?"vet-line":x.includes("No guild")?"bond-line none":"bond-line";return d;}));box.hidden=!bondInfo.length;}paintChips(ui.statChips,chips);paintKeywords(ui.kwChips,kws,kwOpen,k=>{kwOpen=k;renderHud();});paintRecord(ui.towerRecord,rec);}}
   // Show defensive contributions and wasted attacks only on selection, not on the battlefield.
  if(t&&!preview){const notes=[];
   if(game.roster[t.kind].kind==="troops")notes.push("Enemy delay: "+((t.blockTicks||0)/10).toFixed(1)+"s"+(t.bossBlockTicks?" (boss "+(t.bossBlockTicks/10).toFixed(1)+"s)":""));
   if(t.immuneHits)notes.push(t.immuneHits+" immune hits");
   if(t.tier===4&&AIMED.includes(game.roster[t.kind].kind))notes.push((t.shots||0)+" shots; "+(t.idle||0)+" idle checks");
   if(notes.length)tips.push(notes.join(" · "));}
  {const tip=tips.filter(Boolean).join(" ");text(ui.towerTip,tip);ui.towerTip.hidden=!tip;}
  {const td=pv||(t?game.roster[t.kind]:null);if(td)$("ringInfo").style.setProperty("--school",colors[td.color]);else $("ringInfo").style.removeProperty("--school");text($("typeLine"),td?"Tower — "+({W:"White",U:"Blue",B:"Black",R:"Red",G:"Green",C:"Colorless"})[td.color]+(td.kind==="troops"?" Barracks":""):"");if(t)$("towerActions").style.setProperty("--school",colors[game.roster[t.kind].color]);{const key=pv?preview:t?t.kind:null,tk=key&&TROOP_TOKENS[key],a=tk?cardArt.get("token:"+tk+":"+game.roster[key].color):null,el=$("infoArt");el.hidden=!a;if(a&&el.dataset.art!==a.art){el.dataset.art=a.art;el.style.setProperty("--art",'url("'+a.art+'")');text(el,tk+" token · art "+a.artist);}}}
  $("ring").hidden=!pad;text($("clearSelection"),schoolOpen&&!t?"‹":"×");$("clearSelection").setAttribute("aria-label",schoolOpen&&!t?"Back to schools":"Close tower menu");$("schools").hidden=!!t||schoolOpen;for(const b of document.querySelectorAll("[data-school]"))b.setAttribute("aria-pressed",String(b.dataset.school===$("colorFilter").value));
  $("buildMenu").hidden=!!t||!schoolOpen;$("towerActions").hidden=!t;{const rub=pad&&!t?s.rubble?.[pad.id]:0;if(pad&&!t&&!rub&&game.atTowerLimit())text($("details"),"Tower limit reached. Sell a tower to build another.");$("rubbleActions").hidden=!rub;if(rub){$("schools").hidden=true;$("buildMenu").hidden=true;ringLabel($("clearRubble"),"⛏",rub,"Clear the ruins for "+rub+" mana");$("clearRubble").classList.toggle("unaffordable",s.mana<rub);$("clearRubble").disabled=terminal;text($("selection"),"Ruins");text($("details"),"Old ruins block this spot. Clear them for "+rub+" mana to build here."+(pad.bonus==="height"?" High ground: +30 attack range.":pad.bonus==="spring"?" Mana spring.":""));}}
  if(t){const price=game.upgradeCost(t);ringLabel($("upgrade"),price===null?"★":"▲",price===null?"Max":price,price===null?"Fully upgraded":t.tier===2?"Specialize for "+price+" mana":t.tier===3?"Ultimate for "+price+" mana":"Upgrade for "+price+" mana");$("upgrade").disabled=terminal||price===null||s.mana<price;$("upgrade").setAttribute("aria-pressed",String(preview==="upgrade"));ringLabel($("sell"),"◈","+"+Math.floor(t.paid*.7),"Sell for "+Math.floor(t.paid*.7)+" mana");$("sell").setAttribute("aria-pressed",String(preview==="sell"));$("sell").disabled=terminal;$("rally").hidden=game.roster[t.kind].kind!=="troops";{const aimed=AIMED.includes(game.roster[t.kind].kind),m=t.target||"first";$("targetMode").hidden=!aimed;$("targetMode").disabled=terminal;if(aimed){ringLabel($("targetMode"),TARGET_ICONS[m],TARGET_NAMES[m],"Targeting: "+TARGET_NAMES[m]+". Tap to switch.");}const flightCapable=FLIGHT_CAPABLE.includes(game.roster[t.kind].kind),flight=t.flightTarget||"both";$("flightMode").hidden=!flightCapable;$("flightMode").disabled=terminal;if(flightCapable)ringLabel($("flightMode"),FLIGHT_ICONS[flight],FLIGHT_NAMES[flight],"Air / ground targeting: "+FLIGHT_NAMES[flight]+". Tap to switch between Both, Flying first and Ground first. Priority modes fall back to the other altitude.");} $("rally").disabled=terminal;$("rally").setAttribute("aria-pressed",String(rallying));ringLabel($("rally"),"⚑",rallying?"Cancel":"Rally",rallying?"Cancel rally":"Set rally point");}
  for(const [k,b] of Object.entries(choices)){b.disabled=terminal||!pad||!!t;b.classList.toggle("locked",!!s.locked?.includes(k));b.classList.toggle("unaffordable",s.mana<game.roster[k].cost);b.setAttribute("aria-pressed",String(preview===k));b.hidden=$("colorFilter").value!=="all"&&$("colorFilter").value!==game.roster[k].color;}
  if(pad)placeRing(pad);renderHero();
  const contributions=[...s.towerHistory,...Object.values(s.towers)];const ck=JSON.stringify(contributions.map(t=>[t.uid,t.tier,t.damage,t.mana,t.summons,t.healing,t.control,t.draws,t.blockTicks,t.bossBlockTicks,t.immuneHits,t.resisted,t.idle,t.sold]));if(ck!==contributionKey){contributionKey=ck;const list=$("contributions");list.replaceChildren();for(const t of contributions){const el=document.createElement("div");el.textContent=game.branchName(t)+" · Pad "+(t.id+1)+" · T"+t.tier+(t.sold?" (sold)":"")+" — Damage "+t.damage+" | Mana "+t.mana+" | Summons "+t.summons+" | Healing "+t.healing+" | Control "+t.control+" | Draws "+t.draws+" | Enemy delay "+((t.blockTicks||0)/10).toFixed(1)+"s"+(t.bossBlockTicks?" (boss "+(t.bossBlockTicks/10).toFixed(1)+"s)":"")+(t.immuneHits?" | Immune hits "+t.immuneHits:"")+(t.resisted?" | Resisted "+t.resisted:"")+" | Shots "+(t.shots||0)+" / Idle checks "+(t.idle||0);list.append(el);}}
  for(const [k,el] of Object.entries(statEls))text(el,k.endsWith("Ticks")?((s.stats[k]||0)/10).toFixed(1)+" s":(s.stats[k]||0).toLocaleString("en-US"));
  if(lastEvent!==s.sequence){lastEvent=s.sequence;const ol=$("eventLog");ol.replaceChildren();for(const e of s.events.slice(-12).reverse()){const li=document.createElement("li");li.textContent=(e.tick/10).toFixed(1)+"s · "+e.type+(e.amount!==undefined?" · "+e.amount+" mana":e.wave?" · wave "+e.wave:"");ol.append(li);}}
 }
 // Build, upgrade and sell animations, from what changed on each pad since the last frame.
 // A new or restored run shows its towers as they are, without animating them.
 const padLook=new Map(),padAnim=new Map(),ANIM={build:950,upgrade:650,sell:700};let lookGame=null;
 function watchTowers(s){const now=performance.now(),quiet=lookGame!==game;if(quiet){lookGame=game;padLook.clear();padAnim.clear();}
  for(const p of game.map.pads){const t=s.towers[p.id],was=padLook.get(p.id);
   if(!quiet){if(t&&(!was||was.uid!==t.uid))padAnim.set(p.id,{type:"build",at:now});else if(t&&(was.tier!==t.tier||was.branch!==t.branch))padAnim.set(p.id,{type:"upgrade",at:now,from:was.look});else if(!t&&was)padAnim.set(p.id,{type:"sell",at:now,from:was.look});}
   if(t)padLook.set(p.id,{uid:t.uid,tier:t.tier,branch:t.branch,look:{id:t.id,kind:t.kind,tier:t.tier,branch:t.branch}});else padLook.delete(p.id);}
  for(const [id,a] of padAnim)if(now-a.at>=ANIM[a.type])padAnim.delete(id);}
 const around=(p,sx,sy)=>{ctx.translate(p.x,p.y);ctx.scale(sx,sy);ctx.translate(-p.x,-p.y);};
 function glowTower(t,p,alpha){if(alpha<=0)return;ctx.save();ctx.globalCompositeOperation="lighter";ctx.globalAlpha=Math.min(1,alpha);art.tower(t,p);ctx.restore();}
 function drawTower(t,p){const a=padAnim.get(t.id);if(!a||a.type==="sell"){art.tower(t,p);return;}const k=Math.min(1,(performance.now()-a.at)/ANIM[a.type]);
  if(a.type==="build"){
   // Scaffolding goes up, the tower rises out of the ground inside it, settles with a small bounce, and the scaffolding fades.
   ctx.save();ctx.globalAlpha=k<.75?1:Math.max(0,1-(k-.75)/.25);art.scaffold(p.x,p.y,Math.min(1,k/.35));ctx.restore();
   if(k>.25){const r=(k-.25)/.75,rise=Math.max(0,1-r/.7),b=r>.7?Math.sin((r-.7)/.3*Math.PI)*.07:0;ctx.save();ctx.beginPath();ctx.rect(p.x-70,p.y-150,140,158);ctx.clip();ctx.translate(0,rise*rise*96);around(p,1-b*.6,1+b);art.tower(t,p);ctx.restore();if(r>.7)glowTower(t,p,(1-r)*1.6);}
   return;}
  // Upgrade: the old tier flashes and shrinks, then the new tier pops in.
  if(k<.35){const r=k/.35,old=a.from;ctx.save();around(p,1-.08*r,1-.12*r);art.tower(old,p);glowTower(old,p,r*.9);ctx.restore();return;}
  const r=(k-.35)/.65,pop=1+.2*Math.sin(r*Math.PI)*(1-r*.6);ctx.save();around(p,pop,pop);art.tower(t,p);glowTower(t,p,(1-r)*.9);ctx.restore();
  ctx.save();ctx.globalAlpha=(1-r)*.8;ctx.strokeStyle="#fff1cf";ctx.lineWidth=2;for(let i=0;i<6;i++){const ang=i/6*Math.PI*2+r*2,d=26+r*26;ctx.beginPath();ctx.moveTo(p.x+Math.cos(ang)*d,p.y-40+Math.sin(ang)*d*.6);ctx.lineTo(p.x+Math.cos(ang)*(d+8),p.y-40+Math.sin(ang)*(d+8)*.6);ctx.stroke();}ctx.restore();}
 // Sold towers shake and sink into the ground.
 function drawSold(a,p){const k=Math.min(1,(performance.now()-a.at)/ANIM.sell),shake=Math.sin(performance.now()/22)*2.5*(1-k);ctx.save();ctx.beginPath();ctx.rect(p.x-70,p.y-150,140,156);ctx.clip();ctx.globalAlpha=1-k*.5;ctx.translate(shake,k*k*100);around(p,1+k*.08,1-k*.1);art.tower(a.from,p);ctx.restore();}
 const terrain=document.createElement("canvas");
 terrain.className="map-terrain";terrain.setAttribute("aria-hidden","true");
 terrain.width=1000;terrain.height=600;
 canvas.before(terrain);
 const paintEnvironment=mountEnvironment(canvas.parentElement);
 let viewScale=1,terrainReady=false;
 function paintTerrain(){const a=terrain.getContext("2d");a.setTransform(viewScale,0,0,viewScale,0,0);paintMapArt(a,game);paintify(a,{unit:viewScale,season:seasonOf(game),map:[game.map.width,game.map.height]});terrainReady=true;paintEnvironment(game,viewScale);}
 // Render at the real screen resolution: the battlefield keeps 1000×600 logical units but the canvas backing store
 // matches its on-screen size × devicePixelRatio, so terrain, sprites and text stay crisp at any size.
 // Trial rules only appear in tips once the player has met Trials on the title screen.
 function firstFlyerWarning(g,s,n){return flyerTip(g,s,n,{trials:progress.level(profile)>=TRIAL_TIPS_LEVEL});}
 function counterplayWarning(g,s,n){return counterTip(g,s,n,{trials:progress.level(profile)>=TRIAL_TIPS_LEVEL});}
 // Phones that can't keep up in crowded waves get a slightly softer battlefield instead of a choppy one.
 const governor=createGovernor({onChange:()=>fitCanvas()});
 // Characters get bigger as the battlefield gets smaller on screen (phones), capped so crowds stay readable.
 const unitZoom=h=>h<380?1.4:h<520?1.28:1.16;
 function fitCanvas(){
  const rect=canvas.getBoundingClientRect();if(!rect.width)return;
  const dpr=Math.min(governor.cap,window.devicePixelRatio||1),k=Math.max(.5,Math.min(4,rect.width*dpr/game.map.width));
  const w=Math.round(game.map.width*k),h=Math.round(game.map.height*k);
  if(canvas.width===w&&canvas.height===h){if(terrainReady)paintEnvironment(game,k);else paintTerrain();return;}
  viewScale=k;canvas.width=w;canvas.height=h;ctx.setTransform(k,0,0,k,0,0);ctx.imageSmoothingQuality="high";
  terrain.width=w;terrain.height=h;paintTerrain();const z=unitZoom(rect.height);art.setZoom(z);art.setRes(Math.ceil(k*.85*z*2)/2);
 }
 fitCanvas();try{const observer=new ResizeObserver(fitCanvas);observer.observe(canvas);observer.observe(canvas.closest(".map-stage"));}catch{addEventListener("resize",fitCanvas);}
 matchMedia?.("(resolution: 1dppx)")?.addEventListener?.("change",fitCanvas);
 function placeStart(){const q=game.pointAt(60);for(const id of ["start","wavePeek"]){$(id).style.left=q.x/game.map.width*100+"%";$(id).style.top=q.y/game.map.height*100+"%";}$("wavePeek").classList.toggle("below",q.y>game.map.height/2);peekKey="";}placeStart();
 const actorMotion=createRoadMotion(),unitVisuals=new Map(),dying=[];
 let actorState=null,actorFrame=0;
 function renderField(){
  const s=game.state,{width:w,height:h,pads}=game.map;ctx.clearRect(0,0,w,h);
  const t=selected===null?null:s.towers[selected],p=selected===null?null:pads[selected];
  const tower=t?game.roster[t.kind]:game.roster[preview];
  const selectedTower=t||(tower?{id:p?.id,kind:preview,tier:1,branch:null,growth:0}:null);
  const range=selectedTower?(game.towerRange(selectedTower)||game.bonus(selectedTower,"aura")):0;
  if(p&&tower&&range){
   ctx.save();
   ctx.fillStyle=t?"#e8d7ae1a":colors[tower.color]+"28";
   ctx.strokeStyle=t?"#f1db9e88":colors[tower.color];
   ctx.lineWidth=t?2:3;
   if(!t)ctx.setLineDash([8,6]);
   ctx.beginPath();ctx.arc(p.x,p.y,range,0,Math.PI*2);ctx.fill();ctx.stroke();
   if(t&&preview==="upgrade"&&t.tier<4&&t.tier!==2){const next=game.upgradePreview(t),r=next?.range||next?.sacrificeRange||next?.rallyRange||next?.auraRange;if(r>range){ctx.setLineDash([6,5]);ctx.strokeStyle=colors[tower.color];ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.stroke();}}
   ctx.restore();
  }
  for(const t of Object.values(s.towers)){const p=pads[t.id],def=game.roster[t.kind];if(def.kind==="troops"&&selected===t.id){const r=game.pointAt(t.rally);ctx.strokeStyle=colors[def.color];ctx.lineWidth=2;ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(r.x,r.y);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle=colors[def.color];ctx.fillRect(r.x-1,r.y-18,3,18);ctx.beginPath();ctx.moveTo(r.x,r.y-18);ctx.lineTo(r.x+14,r.y-13);ctx.lineTo(r.x,r.y-8);ctx.fill();}}
  drawBonds(s,pads);
  const actors=[];
  const animate=s.phase==="active"&&speed>0&&!document.querySelector("dialog[open]");
  const elapsedTick=Math.min(.99,accumulator/game.tickMs);
  const fraction=animate?elapsedTick:1,clock=s.tick+elapsedTick;
  const facing=(progress)=>{const here=game.pointAt(progress),ahead=game.pointAt(progress+12);return ahead.x<here.x?-1:1;};
  for(const [id,cost] of Object.entries(s.rubble||{})){const p=pads[id];if(p)actors.push({y:p.y,draw:()=>art.rubble(p.x,p.y)});}
  watchTowers(s);for(const [id,a] of padAnim)if(a.type==="sell"&&!s.towers[id]&&pads[id])actors.push({y:pads[id].y,draw:()=>drawSold(a,pads[id])});
  for(const t of Object.values(s.towers)){const p=pads[t.id];actors.push({y:p.y,draw:()=>{drawTower(t,p);drawVeteran(t,p);if(t.kind==="grove"&&s.phase==="active")drawHarvest(t,p);const silenced=t.silencedUntil>s.tick,warn=t.silenceWarnUntil>s.tick;if(silenced||warn){ctx.strokeStyle=silenced?"#c48df0":"#c48df099";ctx.lineWidth=silenced?4:2;ctx.setLineDash(warn&&!silenced?[4,4]:[]);ctx.beginPath();ctx.ellipse(p.x,p.y,32,20,0,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);}}});}
  const nowMs=performance.now(),frameId=++actorFrame;
  if(actorState!==s){
   actorState=s;
   unitVisuals.clear();
   dying.length=0;
   heroWalk.actor=null;
  }
  function recordActor(id,kind,x,y,dir,flying,ally,revealed,tunnel=false){
   let visual=unitVisuals.get(id);
   if(!visual){visual={};unitVisuals.set(id,visual);}
   visual.frame=frameId;visual.kind=kind;visual.x=x;visual.y=y;
   visual.dir=dir;visual.flying=flying;visual.ally=ally;visual.revealed=revealed;visual.tunnel=tunnel;
   return visual;
  }
  for(const u of s.troops){
   const t=s.towers[u.source];
   if(u.hp<=0||!t&&u.source!=="cmd")continue;
   const motion=actorMotion.sample(u,s.tick,fraction);
   const q=game.pointAt(motion.progress);
   let x=q.x+(u.id%5-2)*5,y=q.y+((u.id%3)-1)*8;
   const out=t&&u.leave>s.tick?Math.max(0,Math.min(1,(u.leave-clock)/4)):0;
   if(out){
    const p=pads[u.source];
    x+=(p.x-x)*out;
    y+=(p.y+10-y)*out;
   }
   const gait={speed:Math.abs(motion.travel),moving:motion.travel!==0||out>0};
   const kind=u.model||t.kind,dir=facing(motion.progress);
   recordActor(u.id,kind,x,y,dir,u.flier,true,true);
   actors.push({y,draw:()=>{
    art.unit(kind,x,y,{ally:true,flying:u.flier,hp:u.hp/u.maxHp,ward:u.ward,dir,time:clock,id:u.id,animate:animate&&!calmMotion,gait,...art.pose("u"+u.id,u.next,u.hp)});
    if(u.frozenUntil>s.tick)drawFrost(x,y);
   }});
  }

  for(const e of s.enemies){
   const motion=actorMotion.sample(e,s.tick,fraction);
   const q=game.pointAt(motion.progress);
   const visual=recordActor(e.id,e.kind,q.x,q.y,facing(motion.progress),e.flying,false,e.revealed,game.inTunnel(e));
   if(visual.tunnel)continue;
   const def=game.types[e.kind];
   const gait={speed:def.speed,moving:motion.travel!==0};
   actors.push({y:visual.y,draw:()=>drawEnemy(e,visual,def,gait,animate,clock,nowMs)});
  }

  const cm=s.commander;
  if(!cm||cm.dead)heroWalk.actor=null;
  else {
   const motion=actorMotion.sample(cm,s.tick,fraction);
   const casts=cm.abilities||0;
   if(heroWalk.actor!==cm)heroWalk.castAt=-Infinity;
   else if(casts>heroWalk.casts)heroWalk.castAt=nowMs;
   heroWalk.actor=cm;
   heroWalk.casts=casts;
   heroWalk.p=motion.progress;
   const q=game.pointAt(motion.progress),dir=facing(motion.progress),flying=cm.id==="urdragon";
   recordActor(cm.id,cm.id,q.x,q.y,dir,flying,true,true);
   const gait={speed:Math.abs(motion.travel),moving:!!motion.travel};
   actors.push({y:q.y,draw:()=>{
    if(moving){
     const t=nowMs/1000,r=22+Math.sin(t*6)*2.5;
     ctx.strokeStyle="#ffe9a8";ctx.lineWidth=2.5;ctx.setLineDash([6,4]);ctx.lineDashOffset=-t*20;
     ctx.beginPath();ctx.ellipse(q.x,q.y+3,r,r*.45,0,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.lineDashOffset=0;
    }
    ctx.strokeStyle=colors[game.commanders[cm.id].color];ctx.lineWidth=2;
    ctx.beginPath();ctx.ellipse(q.x,q.y+3,17,7,0,0,Math.PI*2);ctx.stroke();
    const cast=(nowMs-heroWalk.castAt)/650;
    art.unit(cm.id,q.x,q.y,{ally:true,flying,hp:cm.hp/cm.maxHp,dir,time:clock,id:0,animate:animate&&!calmMotion,gait,
     casting:!calmMotion&&cast<1?cast:0,castColor:colors[game.commanders[cm.id].color],...art.pose("c"+cm.id,cm.next,cm.hp,nowMs)});
    if(cm.frozenUntil>s.tick)drawFrost(q.x,q.y);
   }});
   if(cm.target!==cm.progress){
    const r=game.pointAt(cm.target);
    ctx.fillStyle=colors[game.commanders[cm.id].color];
    ctx.fillRect(r.x-1,r.y-14,3,14);
   }
  }
  // Deaths leave a brief visual body, while sold or escaped actors clear immediately.
  let fallen;
  for(const [id,visual] of unitVisuals){
   if(visual.frame===frameId)continue;
   unitVisuals.delete(id);
   if(visual.tunnel||dying.length>=40)continue;
   fallen??=new Set(s.events.filter(event=>["enemyKilled","creatureDeath","sacrifice","commanderFall"].includes(event.type)).map(event=>event.id));
   if(fallen.has(id))dying.push({...visual,id,at:nowMs});
  }
  for(let i=dying.length-1;i>=0;i--){
   const d=dying[i],die=(nowMs-d.at)/520;
   if(die>=1){dying.splice(i,1);continue;}
   actors.push({y:d.y,draw:()=>{
    if(!d.revealed)ctx.globalAlpha=.35;
    art.unit(d.kind,d.x,d.y,{ally:d.ally,flying:d.flying,dir:d.dir,time:clock,die:Math.max(.001,die)});
    ctx.globalAlpha=1;
   }});
  }

  actors.sort((a,b)=>a.y-b.y);for(const actor of actors)actor.draw();if(moveMark){const k=(performance.now()-moveMark.at)/900;if(k>=1)moveMark=null;else{const {x,y}=moveMark;ctx.globalAlpha=1-k;ctx.strokeStyle="#ffe9a8";ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(x,y,10+k*14,(10+k*14)*.45,0,0,Math.PI*2);ctx.stroke();ctx.fillStyle="#ffe9a8";ctx.beginPath();ctx.moveTo(x-7,y-16+k*4);ctx.lineTo(x+7,y-16+k*4);ctx.lineTo(x,y-4+k*4);ctx.fill();ctx.globalAlpha=1;}}
  for(const image of s.projectiles){
   if(clock>=image.start+image.duration)continue;
   const target=unitVisuals.get(image.targetId);
   const follows=target&&image.kind!=="chain"&&image.kind!=="splash";
   art.projectile(follows?{...image,tx:target.x,ty:target.y-(target.flying?21:8)}:image,clock);
  }
  fx.draw(performance.now());fx.ambient(performance.now());
  for(const fx of s.effects){if(fx.until<=s.tick)continue;const alpha=(fx.until-s.tick)/7;ctx.globalAlpha=Math.min(1,alpha*.6);ctx.strokeStyle=fx.color;ctx.lineWidth=4;ctx.beginPath();ctx.arc(fx.x,fx.y,fx.r*(1.2-alpha*.4),0,Math.PI*2);ctx.stroke();ctx.globalAlpha=alpha*.14;ctx.fillStyle=fx.color;ctx.fill();ctx.globalAlpha=1;}
 }
 function drawEnemy(enemy,visual,definition,gait,animate,clock,now){
  const {x,y,dir}=visual,state=game.state;
  if(!enemy.revealed)ctx.globalAlpha=.35;
  if(definition.boss&&enemy.kind!=="titan"){
   ctx.strokeStyle=enemy.phase==="iron"?"#c9ccd1":enemy.phase?"#b58df0":"#e0573f";
   ctx.lineWidth=2;
   ctx.beginPath();ctx.ellipse(x,y+4,20,9,0,0,Math.PI*2);ctx.stroke();
  }
  if(enemy.blastAt>state.tick){
   const radius=BOSS_BLAST*(1-.15*((enemy.blastAt-state.tick)%10)/10);
   ctx.save();
   ctx.setLineDash([8,6]);ctx.strokeStyle=enemy.ability==="frost"?"#bfe8ffcc":"#ff7a2ecc";ctx.lineWidth=3;
   ctx.beginPath();ctx.ellipse(x,y,radius,radius*.6,0,0,Math.PI*2);ctx.stroke();
   ctx.restore();
  }
  art.unit(enemy.kind,x,y,{hp:enemy.hp/enemy.maxHp,flying:enemy.flying,dir,time:clock,id:enemy.id,animate:animate&&!calmMotion,gait,...art.pose("e"+enemy.id,enemy.nextAttack,enemy.hp,now)});
  ctx.globalAlpha=1;
  if(enemy.rootUntil>state.tick){
   ctx.strokeStyle="#8fc96faa";ctx.lineWidth=2;
   ctx.beginPath();ctx.ellipse(x,y+3,14,7,0,0,Math.PI*2);ctx.stroke();
  }
  const status={burn:enemy.burnUntil>state.tick,poison:enemy.poisonUntil>state.tick?enemy.poisonStacks:0,freeze:enemy.slowUntil>state.tick,curse:enemy.curseUntil>state.tick||enemy.markUntil>state.tick};
  if(status.burn||status.poison||status.freeze||status.curse){
   if(!enemy.revealed)ctx.globalAlpha=.35;
   art.status(enemy.kind,x,y,status,{flying:enemy.flying,t:now,id:enemy.id});
   ctx.globalAlpha=1;
  }
 }
 function banner(title,sub,tone){text($("bannerTitle"),title);text($("bannerSub"),sub||"");$("bannerSub").hidden=!sub;const b=$("waveBanner");b.dataset.tone=tone||"wave";b.hidden=false;b.classList.remove("play");void b.offsetWidth;b.classList.add("play");clearTimeout(bannerTimer);bannerTimer=setTimeout(()=>{b.hidden=true;},2300);}
 // Mana Grove payouts: a green gem rises from the grove and flies into the mana counter, which pops and chimes on arrival.
 let gemsInFlight=0;const calmMotion=matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
 // Harvest meter under a Mana Grove during a wave: fills as the grove pays out this wave's budget, so its limit is visible.
// Guild Bonds: a soft two-color rope between bonded towers, brighter for the selected tower; a dashed preview while choosing a tower to build.
function drawBonds(s,pads){const sel=selected,pv=preview&&game.roster[preview]&&sel!==null&&!s.towers[sel]?game.bondPreview(sel,preview):[];const list=game.bonds().map(b=>({...b,hot:b.a===sel||b.b===sel}));for(const b of pv)list.push({...b,hot:true,preview:true});if(!list.length)return;ctx.save();ctx.lineCap="round";for(const b of list){const A=pads[b.a],B=pads[b.b];if(!A||!B)continue;const ka=s.towers[b.a]?.kind||(b.a===sel?preview:null),kb=s.towers[b.b]?.kind||(b.b===sel?preview:null);if(!ka||!kb)continue;const g=ctx.createLinearGradient(A.x,A.y,B.x,B.y);g.addColorStop(0,colors[game.roster[ka].color]);g.addColorStop(1,colors[game.roster[kb].color]);ctx.globalAlpha=b.hot?.95:.45;ctx.strokeStyle="#0b1510";ctx.lineWidth=b.hot?7:5;ctx.setLineDash(b.preview?[8,7]:[]);ctx.beginPath();ctx.moveTo(A.x,A.y);ctx.lineTo(B.x,B.y);ctx.stroke();ctx.strokeStyle=g;ctx.lineWidth=b.hot?4:2.5;ctx.stroke();if(b.hot){const mx=(A.x+B.x)/2,my=(A.y+B.y)/2;ctx.setLineDash([]);ctx.globalAlpha=1;ctx.font="800 12px system-ui";const label=b.name+" +"+Math.round(BOND_PCT*100)+"% "+b.stat,w=ctx.measureText(label).width+12;ctx.fillStyle="#0f1c16e6";ctx.beginPath();ctx.roundRect(mx-w/2,my-9,w,18,9);ctx.fill();ctx.strokeStyle="#f2cf6b";ctx.lineWidth=1;ctx.stroke();ctx.fillStyle="#fff3d2";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(label,mx,my+.5);}}ctx.restore();}
// Veteran ranks: gold chevrons above a tower that has earned them.
function drawVeteran(t,p){const r=vetRank(t.kills);if(!r)return;ctx.save();const y=p.y-46,x=p.x+24;ctx.fillStyle="#0f1c16cc";ctx.beginPath();ctx.roundRect(x-9,y-4-r*4,18,10+r*5,5);ctx.fill();ctx.strokeStyle=r>=3?"#ffe27a":r===2?"#f2cf6b":"#d8b46a";ctx.lineWidth=2.4;ctx.lineJoin="round";for(let i=0;i<r;i++){const yy=y+2-i*5;ctx.beginPath();ctx.moveTo(x-6,yy-3);ctx.lineTo(x,yy+2);ctx.lineTo(x+6,yy-3);ctx.stroke();}ctx.restore();}
function drawHarvest(t,p){const budget=game.farmBudget(t);if(!budget)return;const f=Math.min(1,(game.state.farmPaid[t.id]||0)/budget),w=44,x=p.x-w/2,y=p.y+22;ctx.fillStyle="#0b1a0ccc";ctx.fillRect(x-1,y-1,w+2,6);ctx.fillStyle=f>=1?"#f2db6b":"#8ee07a";ctx.fillRect(x,y,w*f,4);}
function manaBump(tier){const el=$("mana").parentElement;el.classList.remove("gain","gain-big");void el.offsetWidth;el.classList.add(tier>=3?"gain-big":"gain");sfx.play(tier>=3?"harvestBig":"harvest");}
 // Harvest gems ride the game clock: a gem launched at tick L-T reaches the mana counter at tick L, the same tick the engine
 // adds its mana, so the number only goes up when the gem arrives. Pausing, menus and game speed move gems and mana together.
 const gems=[];
 function flyGem(c){const g=calmMotion||gemsInFlight>=8||!$("titleScreen").hidden?null:document.createElement("span");
  if(g){g.className="mana-gem"+(c.tier>=3?" big":"");g.style.opacity="0";document.body.append(g);gemsInFlight++;}
  gems.push({el:g,state:game.state,x:c.x,y:c.y,tier:c.tier,land:c.land??game.state.tick,ticks:c.ticks||1,lift:-26-c.tier*4,side:(Math.random()-.5)*30});}
 const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
 function moveGems(){if(!gems.length)return;const s=game.state,cv=$("field").getBoundingClientRect(),to=$("mana").parentElement.getBoundingClientRect(),now=s.tick+(clockRunning(game)?Math.min(1,accumulator/game.tickMs):0);
  for(let i=gems.length-1;i>=0;i--){const m=gems[i],gone=m.state!==s||s.phase==="lost";
   if(gone||s.tick>=m.land){if(m.el){m.el.remove();gemsInFlight--;}gems.splice(i,1);if(!gone)manaBump(m.tier);continue;}
   if(!m.el||!cv.width||!to.width)continue;
   const p=Math.max(0,Math.min(1,(now-(m.land-m.ticks))/m.ticks)),x=cv.left+m.x*cv.width/game.map.width,y=cv.top+m.y*cv.height/game.map.height,dx=to.left+16-x,dy=to.top+to.height/2-y;
   let tx,ty,sc,op;if(p<.22){const k=p/.22;tx=m.side*k;ty=m.lift*k;sc=.3+.85*k;op=k;}else if(p<.38){const k=(p-.22)/.16;tx=m.side*(1+.2*k);ty=m.lift-6*k;sc=1.15-.15*k;op=1;}else{const k=ease((p-.38)/.62);tx=m.side*1.2+(dx-m.side*1.2)*k;ty=m.lift-6+(dy-m.lift+6)*k;sc=1-.55*k;op=1-.1*k;}
   m.el.style.left=x+"px";m.el.style.top=y+"px";m.el.style.opacity=op.toFixed(2);m.el.style.transform="translate(-50%,-50%) translate("+tx.toFixed(1)+"px,"+ty.toFixed(1)+"px) scale("+sc.toFixed(2)+") rotate(45deg)";}}
 function handleCues(cues){for(const c of cues){if(c.type==="sound"){sfx.play(c.name,c.x!=null?{pan:(c.x/game.map.width*2-1)*.7}:undefined);if(c.name.startsWith("shot_")&&c.x!=null&&sfx.attackDue()){const pad=game.map.pads.findIndex((p,i)=>p.x===c.x&&game.state.towers[i]);if(pad>=0)towerSay(pad,"attack");}}else if(c.type==="harvest")flyGem(c);else if(c.type==="gameOver"){recordTelemetry(c.won?"victory":game.state.mode==="endless"?"endless-complete":"defeat");clearRun(game.mission?MISSION_RUN_KEY:RUN_KEY);}if(c.type==="gameOver")setTimeout(()=>showEnd(c.won,c.stars),c.won?900:600);else if(c.type==="banner")banner(c.title,c.sub,c.tone);else if(c.type==="toast")notice(c.text);else if(c.type==="leak"){const el=$("health").parentElement;el.classList.remove("hit");void el.offsetWidth;el.classList.add("hit");}}}
 // Copied battle stats: the engine report plus the device, game speed and pause time, and any errors this session.
 const noteError=m=>{if(session.errors.length<12)session.errors.push(String(m).slice(0,240));};
 addEventListener("error",e=>noteError((e.message||"error")+" @"+(e.filename||"").split("/").pop()+":"+(e.lineno||0)));
 addEventListener("unhandledrejection",e=>noteError("promise: "+(e.reason?.message||e.reason)));
 function fullReport(){const r=game.playtestReport();const secs=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,Math.round(v/1000)]));
  r.client={screen:innerWidth+"x"+innerHeight,dpr:Math.round((devicePixelRatio||1)*100)/100,orientation:innerWidth>innerHeight?"landscape":"portrait",touch:"ontouchstart" in window||navigator.maxTouchPoints>0,ua:navigator.userAgent.slice(0,160),realSecondsInBattle:secs(session.time),sessionMinutes:Math.round((Date.now()-session.started)/60000),errors:session.errors.slice()};return r;}
 let hudPaintAt=-Infinity,hudPaintState=null,hudPaintTick=-1,hudPaintSeq=-1;
 function frame(now){
  if(portrait.matches)return;
  const elapsed=last===null?0:Math.min(250,Math.max(0,now-last));last=now;
  if(speed&&game.state.phase==="active"){governor.sample(elapsed);telemetryRun.frames?.sample(elapsed);}
  if(game.state.phase==="active"&&$("titleScreen").hidden){const k=document.querySelector("dialog[open]")?"menu":speed?"x"+speed:"paused";session.time[k]=(session.time[k]||0)+elapsed;}
  // Between Onslaught waves the clock keeps running too (clock.mjs), so the next wave arrives on time.
  if(speed&&clockRunning(game)&&!document.querySelector("dialog[open]")){accumulator=advance(game,accumulator+elapsed*speed);if(!clockRunning(game)){notice(game.state.phase==="won"?game.mission?"Victory! "+game.mission.name+" is clear.":"Victory! All 25 Gauntlet waves completed. Continue into endless survival.":game.state.phase==="lost"?"Defeat. Open the menu to restart.":"Wave complete. Prepare your next defense.",game.state.phase!=="ready");}}
  else accumulator=0;
  if(now-achPeekAt>1000){achPeekAt=now;achPeek();}
  handleCues(fx.update(game,now));moveGems();const sh=fx.offset(now);$("map").style.transform=sh.x||sh.y?"translate("+sh.x.toFixed(1)+"px,"+sh.y.toFixed(1)+"px)":"";
  checkUnlocks();renderField();
  const state=game.state;
  if(hudPaintState!==state||hudPaintTick!==state.tick||hudPaintSeq!==state.sequence||now-hudPaintAt>=80){
   hudPaintState=state;hudPaintTick=state.tick;hudPaintSeq=state.sequence;hudPaintAt=now;
   renderHud();renderTutorial();musicMood();
  }
  if(now-lastSave>4000&&$("titleScreen").hidden)saveRun();
 }
 // Music follows the game: menu, building, battle (louder from waves 10 and 20), boss, then quiet for the fanfare.
 function musicMood(){const s=game.state;sfx.mood(pickMood({title:!$("titleScreen").hidden,phase:s.phase,boss:s.enemies.some(e=>e.hp>0&&game.types[e.kind].boss&&e.kind!=="titan")}),intensityFor(s.wave));}
 document.addEventListener("visibilitychange",()=>{last=null;accumulator=0;if(document.hidden)saveRun();});
 // Continue: the current run is saved in this browser every few seconds, when the tab is hidden or closed, and when leaving to the menu.
 const RUN_KEY="archemancy.run.v1";let lastSave=0,resettingGame=false;
 function runLive(){const s=game.state;return s.mode!=="sandbox"&&(s.phase==="ready"||s.phase==="active")&&(!!game.mission||s.wave>0||Object.keys(s.towers).length>0);}
 function saveRun(){if(resettingGame||!runLive())return;try{storage?.setItem(game.mission?MISSION_RUN_KEY:RUN_KEY,JSON.stringify({...game.snapshot(),telemetryContext:{...telemetryRun,frames:undefined,speed:{...session.time}}}));lastSave=performance.now();}catch{}}
 function clearRun(key=RUN_KEY){try{storage?.removeItem(key);}catch{}}
 function loadRun(key=RUN_KEY){try{const raw=storage?.getItem(key);if(!raw||raw.length>4*1024*1024)return null;const save=JSON.parse(raw);if(!save||(key===MISSION_RUN_KEY)!==!!save.missionId||!createEngine(1,save.state?.initialMode,save.state?.mapId,save.missionId).restore(save))return null;return save;}catch{return null;}}
 window.addEventListener("pagehide",saveRun);
 function continueRun(key=RUN_KEY){const save=loadRun(key);if(!save){renderTitle();return;}const resumed=createEngine(1,save.state.initialMode,save.state.mapId,save.missionId);if(!resumed.restore(save)){notice("Saved battle could not be restored. Your saved data was retained.",true);renderTitle();return;}sfx.unlock();game=resumed;telemetryRun=save.telemetryContext?.id?{...save.telemetryContext,frames:createFrameStats()}:newTelemetryRun();telemetryRun.rulesVersion||=VERSION;if(save.version!==VERSION&&!telemetryRun.rulesVersion.includes("-mixed-"))telemetryRun.rulesVersion=save.version+"-mixed-"+VERSION;session.time={...telemetryRun.speed};useMap();fx.reset();fx.sync(game);$("waveBanner").hidden=true;$("endScreen").hidden=true;seenWaves=game.state.waveHistory.length;achPrime();runXp=0;renderHudLevel();selected=null;selectedCard=null;rallying=false;moving=false;schoolOpen=false;preview=null;heroKey="";lastEvent=-1;handKey="";contributionKey="";$("padSelect").value="";$("mode").value=game.state.mode;closeDialogs();$("titleScreen").hidden=true;sfx.music(true);const mid=game.state.phase==="active";setSpeed(mid?0:1);notice(mid?"Run restored, paused mid-wave. Press play to resume.":"Run restored. Send the next wave when ready.",true);renderHud();}
 // Players can keep a tab open across releases. Check for a newer build and offer a reload.
 const label=v=>"Beta "+String(v).replace(/^0\.1\.0-beta\./,"");text($("buildVersion"),label(VERSION));
 $("updateReload").addEventListener("click",()=>location.reload());
 fx.sync(game);
 // Title screen, end screen, sound and first-run tips (Beta 12 drop 3).
 const sfx=createSfx(storage);
 const mapPick=()=>MAP_LOOKS.includes(profile.map)&&progress.mapOpen(profile,profile.map)?profile.map:"hollow";
 // Maps the art can draw (terrain.mjs). A new map stays off the title screen until its terrain lands.
 const MAP_LOOKS=["hollow","confluence","frostfen","pass","caldera"];
 // Map select cards: a painted thumbnail of the real battlefield (in the chosen season), name, stars and a lock.
 for(const [id,m] of Object.entries(MAPS)){if(!MAP_LOOKS.includes(id))continue;const b=document.createElement("button");b.type="button";b.className="map-card";b.dataset.map=id;
  b.innerHTML='<span class="map-thumb"><canvas width="320" height="192"></canvas><span class="map-lock" hidden><span class="lock-ico" aria-hidden="true">🔒</span><span class="lock-text"></span></span><span class="map-season" hidden></span></span><span class="map-info"><strong class="map-name"></strong><span class="map-stars" aria-hidden="true"></span><small class="map-sub"></small></span>';
  b.querySelector(".map-name").textContent=m.name;b.querySelector(".map-sub").textContent=m.blurb;
  b.addEventListener("click",()=>{if(b.classList.contains("locked")){sfx.unlock();sfx.play("click");notice(m.name+" opens at level "+progress.unlockLevel("maps",id)+lockHint(id)+". Win waves in any Gauntlet or Endless run to earn XP.");return;}profile.map=id;progress.save(storage,profile);sfx.unlock();sfx.play("click");previewMap();renderTitle();b.scrollIntoView({behavior:"smooth",block:"nearest",inline:"center"});});$("mapChoices").append(b);}
 // Campaign world map: five regions along a trail above the battlefield cards. Winning a region opens the next one early.
 function lockHint(id){const i=progress.regionOf(id);return i>0?", or win "+MAPS[progress.REGIONS[i-1].map].name:"";}
 const world=document.createElement("div");world.className="world-map";world.innerHTML='<canvas width="1000" height="300" aria-hidden="true"></canvas>';
 const worldNodes=progress.REGIONS.map((r,i)=>{const b=document.createElement("button");b.type="button";b.className="world-node";b.style.left=NODES[i][0]*100+"%";b.style.top=NODES[i][1]*100+"%";
  b.innerHTML='<span class="node-num">'+(i+1)+'</span><span class="node-name"></span><span class="node-stars" aria-hidden="true"></span>';b.querySelector(".node-name").textContent=r.name;
  b.addEventListener("click",()=>openAtlas(r.map));world.append(b);return b;});
 $("mapChoices").before(world);
 // Campaign deckbuilding (campaign.mjs): Treasure, Shop and Deck on the world map; a spell draft after each Gauntlet battle.
 // Gauntlet runs (not the Daily) play the campaign deck; Endless, Daily and the Proving Grounds keep the 30-spell list.
 let camp=campaignLib.sanitize(profile.camp,game.cards);
 if(campaignLib.openRelics(camp,feats.relicsFor(profile)).length){profile.camp=camp;progress.save(storage,profile);}
 // Feats: checked after every cleared wave and at the end of each battle. Each one opens a relic for campaign shops and packs.
 function featRun(extra={}){const s=game.state;return {mode:s.mode,won:s.phase==="won",gauntlet:s.mode==="campaign"&&!game.mission&&!s.daily,frontier:!!s.frontier,wave:s.wave,leaks:s.stats.leaks,casts:s.stats.casts,fallen:s.stats.fallen,relics:s.kit?.relics?.length||0,onslaught:!!s.onslaught,difficulty:s.difficulty,health:s.health,...extra};}
 function checkFeats(extra){const fresh=feats.earn(profile,featRun(extra));if(!fresh.length)return;campaignLib.openRelics(camp,fresh.map(f=>f.relic).filter(Boolean));profile.camp=camp;progress.save(storage,profile);achTick(null);}
 function saveCamp(){profile.camp=camp;progress.save(storage,profile);}
 // Level milestones (levels 7-50): Treasure goes into the campaign; mastery stars and titles are read from the level itself.
 function payLevels(){const r=progress.claimLevelRewards(profile);if(r.gold)camp.treasure+=r.gold;saveCamp();if(r.gold)try{renderCampBar();}catch{}return r;}
 function levelPayText(r){const stars=r.levels.reduce((a,l)=>a+l.star,0),titles=r.levels.map(l=>l.title).filter(Boolean);return [r.gold?"+"+r.gold+" ◆ Treasure":"",stars?"+"+stars+" mastery ★":"",...titles.map(t=>"title “"+t+"”")].filter(Boolean).join(", ");}
 {const r=payLevels();if(r.levels.length)setTimeout(()=>notice("Level rewards for levels "+r.levels[0].level+(r.levels.length>1?"-"+r.levels.at(-1).level:"")+": "+levelPayText(r)+".",true),1200);}
 // Achievements (achievements.mjs): a lifetime record banked from each battle, checked after every cleared wave and at the end.
 // New ones pay their reward at once (Treasure into the campaign, a relic opened in shops and packs) and slide in as a toast.
 let achBank={},achWaves=0,achPeak={},achPeekAt=0,achMenu=null;
 const levelTitle=document.createElement("span");levelTitle.className="level-title";levelTitle.hidden=true;$("xpText").after(levelTitle);
 const achToasts=createToasts(document,{avoid:()=>$("notice"),corner:()=>!$("titleScreen").hidden,relicName:id=>BY_ID[id]?.name||id,sound:()=>sfx.play("star"),reduced:()=>matchMedia("(prefers-reduced-motion: reduce)").matches});
 function achCat(){return {towers:Object.keys(game.roster).length,branches:Object.keys(game.roster).length*2,spells:Object.keys(game.cards).length,enemies:Object.keys(game.types).length,codex:Object.keys(game.types).length+Object.keys(game.roster).length+Object.keys(game.cards).length,commanders:Object.keys(game.commanders).length};}
 function achCtx(){return achievements.context(profile,{camp,dailyBook:daily.load(storage),cat:achCat()});}
 function achPeek(){const s=game.state;if(s.mode==="sandbox"||s.phase!=="active")return;const troops=s.troops.filter(u=>u.hp>0).length,pending=(s.pendingWaves||[]).length;achPeak.troops=Math.max(achPeak.troops||0,troops);achPeak.pending=Math.max(achPeak.pending||0,pending);achPeak.storm=Math.max(achPeak.storm||0,s.storm||0);if(troops>=40||pending>=3)achTick(false);}
 function runFacts(over){const s=game.state,all=[...s.towerHistory,...Object.values(s.towers)],cm=s.commander,kills=s.enemyKills||{},sum=f=>Object.entries(kills).filter(([k])=>game.types[k]&&f(game.types[k])).reduce((a,[,n])=>a+n,0);
  return {mode:s.mode,won:s.phase==="won",over:!!over,gauntlet:s.mode==="campaign"&&!game.mission&&!s.daily,kills:s.stats.kills,casts:s.stats.casts,built:all.length,waves:s.waveHistory.length,wave:s.waveHistory.at(-1)?.wave||0,mana:s.stats.manaEarned,farm:s.stats.farmMana,early:s.stats.earlyCalls,
   bosses:sum(t=>t.boss),fliers:sum(t=>t.flying),cmdKills:cm?.kills||0,tokens:s.cmdOwner?.summons||0,storm:Math.max(achPeak.storm||0,s.storm||0),troops:Math.max(achPeak.troops||0,s.troops.filter(u=>u.hp>0).length),sold:s.towerHistory.length,vet:Math.max(0,...all.map(t=>t.kills||0)),
   kinds:[...new Set(all.map(t=>t.kind))],branches:[...new Set(all.filter(t=>t.tier>=4&&t.branch).map(t=>t.kind+":"+t.branch))],spells:Object.keys(s.cardCasts||{}).filter(k=>s.cardCasts[k]>0),
   commander:cm?.id||null,commanderFell:!!(cm&&cm.deaths>0),season:s.season||"summer",health:s.health,difficulty:s.difficulty,omens:s.omens?.length||0,colors:new Set(all.map(t=>game.roster[t.kind]?.color)).size,pending:Math.max(achPeak.pending||0,(s.pendingWaves||[]).length),hour:new Date().getHours()};}
 // A resumed battle was banked up to its last save, so its counts so far are not added again.
 function achPrime(){const f=runFacts(false);achBank={};for(const k of ["kills","casts","built","waves","bosses","fliers","cmdKills","mana"])achBank[k]=f[k]||0;achWaves=game.state.waveHistory.length;achPeak={};}
 function achGrant(fresh,quiet=false){if(!fresh.length)return;let gold=0;for(const a of fresh){gold+=a.reward.gold||0;if(a.reward.relic)campaignLib.openRelics(camp,[a.reward.relic]);}camp.treasure+=gold;saveCamp();renderCampBar();if(!quiet)achToasts.push(fresh);achMenu?.refresh();return gold;}
 // over: true at the end of a battle, false after a cleared wave, null when only the profile changed (a feat, a badge).
 function achTick(over){if(game.state.mode==="sandbox")return;if(over!==null)achBank=achievements.bank(profile.life||(profile.life=achievements.newLife()),runFacts(over),achBank);const fresh=achievements.check(profile,achCtx());progress.save(storage,profile);achGrant(fresh);}
 function achBoot(){
  achMenu=mountAchievements({doc:document,dialog:$("achDialog"),trigger:$("openTrials"),read:achCtx,
   relic:{name:id=>BY_ID[id]?.name||id,card:id=>BY_ID[id],omen:id=>feats.OMEN_CARDS[id]},cardArt,
   onWear:t=>{profile.title=t;progress.save(storage,profile);renderLevel();},onSeen:ids=>{if(achievements.seen(profile,ids))progress.save(storage,profile);},
   beforeOpen:()=>{closeDialogs();sfx.unlock();achToasts.clearNotes();},sound:()=>sfx.play("click")});
  // Old saves: earn whatever the profile already proves, pay it out once, and say so in one line instead of a toast per achievement.
  const fresh=achievements.check(profile,achCtx());
  if(fresh.length){progress.save(storage,profile);const gold=achGrant(fresh,true);setTimeout(()=>achToasts.note("Achievements are here",fresh.length+" earned from past battles",gold?"+"+gold+" ◆ Treasure for your campaign":"Open Achievements under your level"),1200);}
 }

 const KIND_NAMES={relic:"Relic",boon:"Boon",ritual:"Ritual",forbidden:"Forbidden",land:"Land",spell:"Spell"};
 const SUB_NAMES={chips:"Flat damage",mult:"Percent damage",xmult:"Multiplier",econ:"Economy",retrigger:"Double up",utility:"Utility"};
 const tColor=x=>x.kind==="spell"?game.cards[x.id].color:(BY_ID[x.id]?.ci||"C")[0]||"C";
 function campTile({kind,id,upgradePreview=false,landNext=true},extra){const spell=kind==="spell",d=spell?game.cards[id]:BY_ID[id],el=document.createElement("div"),pic=document.createElement("span"),info=document.createElement("div"),n=document.createElement("strong"),t=document.createElement("em"),p=document.createElement("small"),foot=document.createElement("div");
  const school=tColor({kind,id});
  el.className="camp-card";el.style.setProperty("--school",colors[school]||colors.C);
  pic.className="camp-art";pic.dataset.art=d.name;pic.dataset.sigil=({W:"☼",U:"≈",B:"◈",R:"✷",G:"❧",C:"✦"})[school]||"✦";
  const artwork=paintArt(pic,d.name);foot.className="camp-foot";
  const sp=spell?campaignLib.spellUpgradePreview(camp,id,game.cards,profile.perks.spellcraft||0):null;
  n.textContent=d.name+(spell&&camp.up[id]?" "+"+".repeat(camp.up[id]):"");t.textContent=spell?(d.type||"Spell")+" · "+sp.cost+" ◈ · Level "+sp.level:KIND_NAMES[d.kind]+(d.sub?" · "+SUB_NAMES[d.sub]:"")+(d.kind==="relic"?" · "+d.rarity:"");
  p.textContent=spell?d.desc:d.text;info.append(n,t,p);if(artwork){const credit=document.createElement("small");credit.className="camp-art-credit";credit.textContent="Art: "+artwork.artist;pic.append(credit);}
  if(sp&&(sp.level>1||upgradePreview)){const detail=document.createElement("small");detail.className="camp-upgrade-preview";detail.textContent=upgradePreview&&!sp.max?"Upgrade: Lv "+sp.level+" → "+sp.nextLevel+" · "+sp.cost+" → "+sp.nextCost+" mana. "+(sp.damage?"Spell damage bonus +"+sp.damageBonus+"% → +"+sp.nextDamageBonus+"%.":"Effect unchanged." )+(sp.cost===sp.nextCost&&!sp.damage?" No additional benefit at this cost.":""):"Level "+sp.level+(sp.damage?" · +"+sp.damageBonus+"% spell damage":" · Effect unchanged");info.append(detail);}
  if(kind==="land"){const lp=campaignLib.landPreview(camp,d.color),detail=document.createElement("small");detail.className="camp-upgrade-preview";detail.textContent="Level "+lp.level+"/"+LAND_MAX+" · +"+lp.bonus+"% damage and troop health"+(landNext&&!lp.max?". Next: Lv "+lp.nextLevel+" · +"+lp.nextBonus+"% to both.":lp.max?". Maximum level.":".");info.append(detail);}
  el.append(pic,info,foot);if(extra)extra(foot);return el;}
 function btn(label,fn,disabled=false,title=""){const b=document.createElement("button");b.type="button";b.textContent=label;b.disabled=disabled;if(title)b.title=title;b.addEventListener("click",fn);return b;}
 function section(title,items){const h=document.createElement("h3");h.className="camp-head";h.textContent=title;const g=document.createElement("div");g.className="camp-grid";g.append(...items);return [h,g];}
 function renderCampInventory(statusId,description){
  const status=$(statusId),dialog=status.parentNode;
  let inventory=dialog.querySelector(".camp-inventory");
  if(!inventory){
   inventory=document.createElement("dl");
   inventory.className="camp-inventory";
   status.before(inventory);
  }
  const ante=Math.min(ANTE_MAX,camp.wins);
  const values=[["Treasure","◆ "+camp.treasure],["Spells",camp.deck.length+" / "+campaignLib.deckCap(camp)],["Relics",camp.relics.length+" / "+campaignLib.slots(camp)]];
  if(ante)values.push(["Ante "+ante,"+"+Math.round(ante*ANTE_STEP*100)+"% enemy health"]);
  inventory.replaceChildren(...values.map(([label,value])=>{
   const pair=document.createElement("div"),term=document.createElement("dt"),amount=document.createElement("dd");
   term.textContent=label;amount.textContent=value;pair.append(term,amount);return pair;
  }));
  text(status,description);
 }
 function renderCampDeck(){
  renderCampInventory("campDeckStatus","Spell upgrades cut base mana by 15% per level and increase direct damage by 25% per level. Utility and delayed burn effects stay unchanged. Lands strengthen matching-color damage and troops, excluding delayed burn. Keep at least "+campaignLib.MIN_DECK+" spells.");
  const spells=camp.deck.map(id=>campTile({kind:"spell",id,upgradePreview:true},f=>{const cost=campaignLib.upgradeCost(camp,id);f.append(btn(cost===null?"Max level":"Upgrade · "+cost+" ◆",()=>{if(campaignLib.upgrade(camp,id)){saveCamp();sfx.play("upgrade");renderCampDeck();renderWorld();}},cost===null||camp.treasure<cost),btn("Exile · "+campaignLib.EXILE_COST+" ◆",()=>{if(campaignLib.remove(camp,id)){saveCamp();sfx.play("sell");renderCampDeck();renderWorld();}},camp.deck.length<=campaignLib.MIN_DECK||camp.treasure<campaignLib.EXILE_COST));}));
  const relics=camp.relics.map(id=>campTile({kind:"relic",id},f=>f.append(btn("Sell · +"+campaignLib.sellValue(id)+" ◆",()=>{if(campaignLib.sellRelic(camp,id)){saveCamp();sfx.play("sell");renderCampDeck();renderWorld();}}))));
  // Relic slots read like Balatro's Joker row: every slot is drawn, empty ones as dashed sockets.
  for(let i=camp.relics.length;i<campaignLib.slots(camp);i++){const e=document.createElement("div");e.className="camp-socket";e.textContent="Empty relic slot";relics.push(e);}
  const lands="WUBRG".split("").map(c=>campTile({kind:"land",id:"land"+c,landNext:false}));
  const boons=[...camp.boons,...camp.marks].map(id=>campTile({kind:BY_ID[id].kind,id}));
  const empty=s=>{const p=document.createElement("p");p.className="camp-empty";p.textContent=s;return p;};
  $("campDeckList").replaceChildren(...section("Spells · "+camp.deck.length+" of "+campaignLib.deckCap(camp),spells),...section("Relics · "+camp.relics.length+" of "+campaignLib.slots(camp)+" slots"+(camp.relics.length?"":" · buy them in the Shop"),relics),...section("Lands · color damage & troop health (next battle)",lands),...section("Boons",boons.length?boons:[empty("Boons are permanent upgrades. One appears in each Shop.")]));}
 function renderCampShop(){if(!camp.shop){campaignLib.rollShop(camp,game.cards);saveCamp();}if(camp.shop.fresh){campaignLib.seenShop(camp);saveCamp();renderCampBar();}
  renderCampInventory("campShopStatus","The shop restocks after each Gauntlet battle.");
  $("campShopList").replaceChildren(...camp.shop.items.map((it,i)=>campTile(it,f=>{const why=campaignLib.blocker(camp,it,game.cards);f.append(btn(it.sold?"Sold":"Buy · "+it.price+" ◆",()=>buyItem(i),!!why,why||""));if(why&&!it.sold){const s=document.createElement("small");s.className="camp-why";s.textContent=why;f.append(s);}})),...packTiles());
  const r=campaignLib.rerollCost(camp);$("campReroll").textContent="Reroll · "+r+" ◆";$("campReroll").disabled=camp.treasure<r;}
 function buyItem(i){const it=camp.shop.items[i];if(it.kind==="ritual"&&campaignLib.needsTarget(it.id)){pickTarget(it,i);return;}const line=campaignLib.buy(camp,i,game.cards);if(line){saveCamp();sfx.play("coin");notice(line,true);renderCampShop();renderWorld();}}
 function pickTarget(it,i,fromPack=false){const d=BY_ID[it.id],ids=campaignLib.ritualTargets(camp,it.id,game.cards);text($("pickTitle"),d.name);const upgrading=!!d.fx.upgrade;text($("pickStatus"),d.text+(upgrading?" Compare the exact mana and damage changes below before choosing.":" Pick a spell."));
  $("pickList").replaceChildren(...ids.map(id=>campTile({kind:"spell",id,upgradePreview:upgrading},f=>f.append(btn(upgrading?(fromPack?"Upgrade for free":"Upgrade · "+it.price+" ◆"):"Choose",()=>{const line=fromPack?campaignLib.choosePack(camp,it.id,game.cards,id):campaignLib.buy(camp,i,game.cards,id);if(line){saveCamp();sfx.play("coin");notice(line,true);}showDialog("campShopDialog");renderCampShop();renderWorld();})))));showDialog("pickDialog");}
 // Booster packs (campaign.mjs PACKS, look and opening show in packfx.mjs): a foil pack in the Shop; opening one tears it open,
 // deals the cards face down and flips them one by one (rarity flair and sound), then you keep one for free.
 function packTile(kind,extra,sold=false){const P=campaignLib.PACKS[kind],el=document.createElement("div"),pic=document.createElement("span"),info=document.createElement("div"),n=document.createElement("strong"),t=document.createElement("em"),p=document.createElement("small"),foot=document.createElement("div");
  el.className="camp-card camp-pack"+(sold?" is-sold":"");el.dataset.pack=kind;pic.className="camp-art pack-art";pic.append(packEl(kind,P));foot.className="camp-foot";
  n.textContent=P.name;t.textContent="Booster pack · "+KIND_NAMES[kind];p.textContent=P.text;info.append(n,t,p);el.append(pic,info,foot);extra(foot);return el;}
 function packTiles(){const packs=camp.shop.packs||[];if(!packs.length)return [];const h=document.createElement("h3");h.className="camp-head camp-span";h.textContent="Booster packs";
  return [h,...packs.map((pk,i)=>packTile(pk.kind,f=>{const why=campaignLib.packBlocker(camp,i,game.cards);f.append(btn(pk.sold?"Opened":"Open · "+pk.price+" ◆",()=>openPack(i),!!why,why||""));if(why&&!pk.sold){const s=document.createElement("small");s.className="camp-why";s.textContent=why;f.append(s);}},pk.sold))];}
 let packView=null,packFresh=false;const reducedMotion=()=>!!globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
 function openPack(i){if(!campaignLib.openPack(camp,i,game.cards))return;saveCamp();sfx.play("coin");packFresh=true;renderWorld();renderPack();showDialog("packDialog");}
 function dropPackView(){packView?.show.cancel();packView=null;}
 function renderPack(){if(!camp.pack){dropPackView();showDialog("campShopDialog");renderCampShop();return;}
  const kind=camp.pack.kind,P=campaignLib.PACKS[kind],key=kind+":"+camp.pack.opts.join(","),stage=$("packStage");
  // Same pack already on screen (card art arrived, or the dialog was reopened): just repaint art, don't restart the show.
  if(packView&&packView.key===key){for(const el of stage.querySelectorAll(".camp-art[data-art]"))paintArt(el,el.dataset.art);return;}
  dropPackView();const animate=packFresh&&!reducedMotion();packFresh=false;
  text($("packTitle"),P.name);const done=P.text+" It's free; skip to keep nothing.";text($("packStatus"),animate?"Tap the pack to tear it open.":done);
  stage.className="pk-stage pk-on-"+kind;stage.querySelector(".pk-hold")?.remove();
  const slots=camp.pack.opts.map(id=>{const d=kind==="spell"?game.cards[id]:BY_ID[id],r=rarityOf(kind,d),slot=document.createElement("div"),flip=document.createElement("div"),back=document.createElement("div"),tag=document.createElement("span");
   const front=campTile({kind,id},f=>{const why=campaignLib.packCardBlocker(camp,id,game.cards);f.append(btn("Take",()=>takePack(id,slot),!!why,why||""));if(why){const s=document.createElement("small");s.className="camp-why";s.textContent=why;f.append(s);}});
   slot.className="pk-slot r-"+r;slot.dataset.rarity=r;flip.className="pk-flip";front.classList.add("pk-front");back.className="pk-back";tag.className="pk-rarity";tag.textContent=RARITY_LABEL[r];front.append(tag);flip.append(front,back);slot.append(flip);
   if(r==="rare"||r==="mythic")slot.append(sparks(document,12,"pk-rare-sparks"));return slot;});
  $("packList").replaceChildren(...slots);
  if(animate){const hold=document.createElement("div"),tilt=document.createElement("div"),flash=document.createElement("div"),hint=document.createElement("p");hold.className="pk-hold";tilt.className="pk-tilt";flash.className="pk-flash";hint.className="pk-hint";hint.textContent="Tap to tear open";
   tilt.append(packEl(kind,P,{big:true,split:true}),sparks(document,18,"pk-burst"));hold.append(tilt,flash,hint);stage.append(hold);}
  $("packSkip").hidden=animate;
  const show=openShow({stage,slots,sfx,reduced:!animate,onOpen:()=>text($("packStatus"),"Tearing it open…"),onReady:()=>{$("packSkip").hidden=false;text($("packStatus"),done);}});
  packView={key,show,busy:false};}
 {const st=$("packStage");st.addEventListener("click",e=>{if(!packView||packView.busy||st.classList.contains("pk-done"))return;sfx.unlock();packView.show.open();e.stopPropagation();});
  st.addEventListener("pointermove",e=>{const t=st.querySelector(".pk-sealed .pk-tilt");if(!t||e.pointerType==="touch")return;const r=st.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;t.style.setProperty("--ry",(x*24).toFixed(1)+"deg");t.style.setProperty("--rx",(-y*18).toFixed(1)+"deg");});}
 function takePack(id,slot){if(!camp.pack||packView?.busy)return;if(camp.pack.kind==="ritual"&&campaignLib.needsTarget(id)){pickTarget({kind:"ritual",id},-1,true);return;}if(campaignLib.packCardBlocker(camp,id,game.cards))return;
  const finish=()=>{const line=campaignLib.choosePack(camp,id,game.cards);dropPackView();if(line){saveCamp();sfx.play("star");notice(line,true);renderWorld();showDialog("campShopDialog");renderCampShop();}else renderPack();};
  if(!packView||!slot||reducedMotion()){finish();return;}
  packView.busy=true;$("packStage").classList.add("pk-picking");slot.classList.add("pk-picked");sfx.play("packPick");setTimeout(finish,560);}
 $("packSkip").addEventListener("click",()=>{if(packView?.busy)return;if(campaignLib.skipPack(camp)){dropPackView();saveCamp();showDialog("campShopDialog");renderCampShop();}});
 function renderDraft(swapFor=null){if(!camp.draft){closeDialogs();return;}const full=camp.deck.length>=campaignLib.deckCap(camp);
  const take=(id,out=null)=>{if(campaignLib.pickDraft(camp,id,out)){saveCamp();sfx.play("star");notice(game.cards[id].name+" joins your deck"+(out?", replacing "+game.cards[out].name:"")+".");closeDialogs();renderWorld();$("endCamp").querySelector(".reward-draft")?.remove();}};
  // Full deck: Swap in shows your deck so you choose which spell leaves (its upgrades go with it).
  if(swapFor){text($("draftStatus"),"Swap "+game.cards[swapFor].name+" in for which spell? The spell you pick leaves your deck along with its upgrades.");
   $("draftList").replaceChildren(...camp.deck.map(out=>campTile({kind:"spell",id:out},f=>f.append(btn("Swap out",()=>take(swapFor,out))))),btn("Back",()=>{sfx.play("click");renderDraft();}));return;}
  text($("draftStatus"),full?"Your deck is full ("+camp.deck.length+"). Swap a drafted spell in for one of yours, or skip for +2 Treasure.":"Add one spell to your deck, or skip for +2 Treasure.");
  $("draftList").replaceChildren(...camp.draft.map(id=>campTile({kind:"spell",id},f=>f.append(full?btn("Swap in",()=>{sfx.play("click");renderDraft(id);}):btn("Take",()=>take(id))))));}
 // In-battle deck peek: tap the Library · Graveyard line to see what is in hand, still to draw (alphabetical, so the order stays secret), and spent.
 function deckChip(id,n){const d=game.cards[id],el=document.createElement("div"),pic=document.createElement("span"),nm=document.createElement("strong");el.className="peek-chip";el.style.setProperty("--school",colors[d.color]||colors.C);pic.className="camp-art";paintArt(pic,d.name);nm.textContent=d.name+(n>1?" ×"+n:"")+(game.state.kit?.up?.[id]?" "+"+".repeat(game.state.kit.up[id]):"");el.title=d.type+" · "+game.castCost(id)+" mana. "+d.desc;el.append(pic,nm);return el;}
 function chipGroup(title,ids,none){const c={};for(const k of ids)c[k]=(c[k]||0)+1;const keys=Object.keys(c).sort((a,b)=>game.cards[a].name.localeCompare(game.cards[b].name));const h=document.createElement("h3");h.className="camp-head";h.textContent=title+" · "+ids.length;const g=document.createElement("div");g.className="peek-grid";if(keys.length)g.append(...keys.map(k=>deckChip(k,c[k])));else{const p=document.createElement("p");p.className="camp-empty";p.textContent=none;g.append(p);}return [h,g];}
 function renderBattleDeck(){const s=game.state,k=s.kit;text($("battleDeckStatus"),(k?"Campaign deck · "+s.deck.length+" spells":"Spellbook · "+s.deck.length+" cards")+". When the library runs out"+(k?", your graveyard is shuffled back in. You draw 2 spells as each wave starts and 1 more every 12 seconds of battle."+(k.ante?" Ante "+k.ante+": enemies have +"+Math.round(k.ante*ANTE_STEP*100)+"% health, and your spells hit that much harder too.":""):", you stop drawing."));
  const out=[...chipGroup("In hand",s.hand,"Your hand is empty."),...chipGroup("Library",s.library,"Nothing left to draw."),...chipGroup("Graveyard",s.discard,"No spells cast yet.")];
  if(k){const kit=[...k.relics,...k.boons].map(id=>{const d=BY_ID[id],el=document.createElement("div"),pic=document.createElement("span"),nm=document.createElement("strong");el.className="peek-chip";el.style.setProperty("--school",colors[(d.ci||"C")[0]]||colors.C);pic.className="camp-art";paintArt(pic,d.name);nm.textContent=d.name;el.title=d.text;el.append(pic,nm);return el;});const lands=[..."WUBRG"].map(c=>{const p=campaignLib.landPreview({lands:k.lands||{}},c);return BY_ID["land"+c].name+" Lv "+p.level+" (+"+p.bonus+"%)";});const h=document.createElement("h3");h.className="camp-head";h.textContent="Relics and Boons";const g=document.createElement("div");g.className="peek-grid";if(kit.length)g.append(...kit);else{const p=document.createElement("p");p.className="camp-empty";p.textContent="None equipped.";g.append(p);}const lh=document.createElement("h3"),lp=document.createElement("p");lh.className="camp-head";lh.textContent="Land bonuses · this battle";lp.className="camp-empty";lp.textContent=lands.join(" · ")+". Matching-color damage and troop health.";out.push(h,g,lh,lp);}
  $("battleDeckList").replaceChildren(...out);}
 {const z=$("zones");z.setAttribute("role","button");z.tabIndex=0;z.title="See your deck";const open=()=>{sfx.unlock();sfx.play("click");renderBattleDeck();showDialog("battleDeckDialog");};z.addEventListener("click",open);z.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();open();}});}
 $("draftSkip").addEventListener("click",()=>{if(campaignLib.pickDraft(camp,null)){saveCamp();sfx.play("coin");notice("+2 Treasure.");closeDialogs();renderWorld();$("endCamp").querySelector(".reward-draft")?.remove();}});
 $("campReroll").addEventListener("click",()=>{if(campaignLib.reroll(camp,game.cards)){saveCamp();sfx.play("coin");renderCampShop();renderWorld();}});
 $("pickCancel").addEventListener("click",()=>{if(camp.pack){renderPack();showDialog("packDialog");return;}showDialog("campShopDialog");renderCampShop();});
 const campBar=document.querySelector(".field-orders .camp-bar")||document.createElement("div");
 if(!campBar.isConnected){campBar.className="camp-bar";campBar.innerHTML='<span class="camp-gold" aria-label="Treasure"></span><button type="button" class="stone-btn camp-deck">🂠 Deck</button><button type="button" class="stone-btn camp-shop">Shop</button><button type="button" class="stone-btn camp-draft" hidden>✦ Pick a spell</button>';world.after(campBar);}
 campBar.querySelector(".camp-deck").addEventListener("click",()=>{sfx.unlock();sfx.play("click");renderCampDeck();showDialog("campDeckDialog");});
 campBar.querySelector(".camp-shop").addEventListener("click",()=>{sfx.unlock();sfx.play("click");if(camp.pack){renderPack();showDialog("packDialog");return;}renderCampShop();showDialog("campShopDialog");});
 campBar.querySelector(".camp-draft").addEventListener("click",()=>{sfx.unlock();sfx.play("click");renderDraft();showDialog("draftDialog");});
 function renderCampBar(){campBar.querySelector(".camp-gold").textContent="◆ "+camp.treasure;campBar.querySelector(".camp-deck").textContent="🂠 Deck · "+camp.deck.length;campBar.querySelector(".camp-draft").hidden=!camp.draft;const shop=campBar.querySelector(".camp-shop"),fresh=!!(camp.shop?.fresh||camp.pack);shop.classList.toggle("camp-new",fresh);shop.textContent=camp.pack?"Shop · open pack":fresh?"Shop · new stock":"Shop";const balance=$("endCamp").querySelector(".reward-balance");if(balance)text(balance,camp.treasure+" available in the Shop");}
 // After a Gauntlet battle with the campaign deck: pay Treasure once, restock the Shop and offer a draft.
 function campaignPayout(won,stars,firstMissionWin){const s=game.state;if((game.mission&&(!firstMissionWin||game.mission.category))||!s.kit||s.daily||s.mode!=="campaign"&&s.initialMode!=="campaign"||s.campPaid)return null;s.campPaid=true;const r=campaignLib.finishBattle(camp,{won,stars,wave:s.wave,advanceAnte:!game.mission,omens:s.omens?.length||0},game.cards);saveCamp();return r;}
 function renderWorld(){renderCampBar();progress.REGIONS.forEach((r,i)=>{const b=worldNodes[i],open=!!r.map&&progress.mapOpen(profile,r.map),st=r.map?progress.mapStars(profile,r.map):0;b.classList.toggle("locked",!open);b.classList.toggle("current",r.map===mapPick());
  b.querySelector(".node-stars").textContent=r.map?"★".repeat(st)+"☆".repeat(3-st):"Soon";b.setAttribute("aria-label","Explore "+r.name+(open?"":", locked"));});}
 const thumbDone={},thumbScratch=document.createElement("canvas");thumbScratch.width=1000;thumbScratch.height=600;
 function thumbSeason(id){const ss=MAPS[id].seasons||["summer","autumn","winter"];const want=profile.season||"summer";return ss.includes(want)?want:ss[0];}
 function paintThumbs(){for(const b of document.querySelectorAll(".map-card")){const id=b.dataset.map,season=thumbSeason(id),key=id+":"+season;if(b.dataset.thumb===key)continue;b.dataset.thumb=key;
   const cv=b.querySelector("canvas"),draw=()=>{if(!thumbDone[key]){try{const g=createEngine(1,"campaign",id);g.state.season=season;const sx=thumbScratch.getContext("2d");sx.setTransform(1,0,0,1,0,0);sx.clearRect(0,0,1000,600);paintMapArt(sx,g,{still:true});const c=document.createElement("canvas");c.width=320;c.height=192;c.getContext("2d").drawImage(thumbScratch,0,0,320,192);thumbDone[key]=c;}catch{return;}}
    if(b.dataset.thumb===key){const x=cv.getContext("2d");x.clearRect(0,0,320,192);x.drawImage(thumbDone[key],0,0);}};
   (window.requestIdleCallback||setTimeout)(draw);
   const tag=b.querySelector(".map-season");tag.hidden=season==="summer";tag.textContent=season==="winter"?"❄️ Winter":season==="autumn"?"🍂 Autumn":"";}}
 // Behind the title, show the chosen battlefield unless a run is still on the field.
 function previewMap(){if(runLive()||game.map.id===mapPick())return;game=createEngine(1,"campaign",mapPick());useMap();fx.reset();fx.sync(game);}
 previewMap();
 // Star upgrades: spend best-run stars on permanent perks. They apply when a new Gauntlet or Endless run starts.
 function renderPerks(){const free=progress.freeStars(profile),total=progress.totalStars(profile);const mastery=progress.levelStars(profile);text($("perksStatus"),total+mastery?"You have "+free+" of "+(total+mastery)+" ★ to spend"+(mastery?" ("+mastery+" mastery ★ from player levels)":"")+". Earn more by beating the Gauntlet on each map and difficulty, and every 5th player level from 10. Upgrades apply to new Gauntlet and Endless runs. Refund any time.":"Win a Gauntlet to earn your first stars (up to 3 per map and difficulty). Spend them here on permanent upgrades.");
  $("perkList").replaceChildren(...Object.entries(PERKS).map(([k,d])=>{const n=profile.perks[k]||0,row=document.createElement("div"),info=document.createElement("div"),name=document.createElement("strong"),desc=document.createElement("small"),pips=document.createElement("span"),b=document.createElement("button");
   row.className="perk";if(d.color)row.style.setProperty("--school",colors[d.color]);name.textContent=d.name;desc.textContent=d.text;pips.className="pips";pips.setAttribute("aria-label","Rank "+n+" of 3");for(let i=0;i<3;i++){const dot=document.createElement("i");if(i<n)dot.className="on";pips.append(dot);}info.append(name,desc,pips);
   const cost=PERK_COSTS[n];b.type="button";b.textContent=n>=3?"Maxed":"Upgrade · "+cost+" ★";b.disabled=n>=3||free<cost;b.addEventListener("click",()=>{if(progress.buyPerk(profile,k)){progress.save(storage,profile);sfx.play("upgrade");renderPerks();renderTitle();}});row.append(info,b);return row;}));
  $("perksReset").disabled=!progress.spentStars(profile);}
 $("openPerks").addEventListener("click",()=>{sfx.unlock();sfx.play("click");renderPerks();showDialog("perksDialog");});
 $("perksReset").addEventListener("click",()=>{if(progress.resetPerks(profile)){progress.save(storage,profile);sfx.play("sell");renderPerks();renderTitle();}});
 const ONS_TEXT="Waves arrive every 30 s, cleared road or not";
 // Omen toggles sit under the Onslaught toggle in Gauntlet setup; they only show once a feat has unlocked one.
 const omenBox=document.createElement("div");omenBox.className="omen-toggles";$("onslaughtToggle").after(omenBox);
 function renderOmens(){const open=feats.omensFor(profile),on=feats.activeOmens(profile);omenBox.hidden=!open.length;omenBox.replaceChildren(...open.map(k=>{const o=feats.OMEN_CARDS[k],b=document.createElement("button"),sm=document.createElement("small");b.type="button";b.className="onslaught-toggle omen-toggle";b.dataset.omen=k;b.setAttribute("aria-pressed",String(on.includes(k)));b.textContent="Omen · "+o.name+": "+(on.includes(k)?"on":"off");sm.textContent=o.text+" +25% Treasure. Gauntlet and Endless Frontier.";b.append(sm);b.addEventListener("click",()=>{const cur=feats.activeOmens(profile);profile.omens=cur.includes(k)?cur.filter(x=>x!==k):[...cur,k];progress.save(storage,profile);sfx.unlock();sfx.play("click");renderTitle();});return b;}));}
 $("onslaughtToggle").addEventListener("click",()=>{profile.onslaught=!profile.onslaught;progress.save(storage,profile);sfx.unlock();sfx.play("click");renderTitle();});
 // Codex: every enemy, tower and spell met so far, recorded the first time it appears in a run.
 let codexTab="e",seenKey="";
 function noteSeen(s){if(!$("titleScreen").hidden)return;const e=[...new Set(s.enemies.map(x=>x.kind))],t=[...new Set(Object.values(s.towers).map(x=>x.kind))],c=[...new Set(s.hand)],key=e.join()+"|"+t.join()+"|"+c.join();if(key===seenKey)return;seenKey=key;if(progress.see(profile,"e",e)|progress.see(profile,"t",t)|progress.see(profile,"c",c))progress.save(storage,profile);}
 function enemyTip(d){return d.boss?"Bosses stop to smash anything blocking them. Spread troops out and focus fire.":d.flying?"Flies over troops. Only towers marked Hits fliers can shoot it.":d.shroud?"Reveal it with Judgment Spire, Hex Sanctum, Deep Freeze Arcanum, nearby allies, or any damage.":d.armor>=100?"Immune to physical damage: use magic towers (blue, black) or spells.":d.resist>=100?"Immune to magic: use physical damage (Pyre, Judgment, troops, Endless Reflections Mirrorworks).":d.armor>=40?"Heavily armored: magic damage works best.":d.resist>=40?"Resists magic: physical damage works best.":d.regen?"Heals over time: burst it down quickly.":"Any tower handles it.";}
 function codexEntry(kind,id){const row=document.createElement("div"),pic=document.createElement("span"),info=document.createElement("div"),n=document.createElement("strong"),d=document.createElement("small"),seen=profile.seen[kind].includes(id);row.className="codex-entry"+(seen?"":" unseen");pic.className="codex-pic";info.append(n,d);row.append(pic,info);
  if(!seen){n.textContent="???";d.textContent=kind==="e"?"Not met yet.":kind==="t"?"Build it once to add it here.":"Draw it once to add it here.";if(kind==="t"&&!progress.isOpen(profile,"towers",id))d.textContent="Opens at level "+progress.unlockLevel("towers",id)+".";return row;}
  if(kind==="e"){const x=game.types[id],a=paintArt(pic,x.name);if(!a){const img=document.createElement("img");img.src=enemyIcon(id);img.alt="";pic.append(img);}n.textContent=x.name+(x.role?" · "+x.role:"");const tags=enemyTags(x).map(t=>t[0]).join(" · ");d.textContent=(x.card?x.card+(a?" · Art: "+a.artist:"")+". ":"")+"Health "+x.hp+" · Speed "+x.speed+" · Armor "+x.armor+" · Magic resist "+x.resist+(tags?" · "+tags:"")+". "+(x.trait?x.trait+" ":"")+"Tip: "+enemyTip(x);}
  else if(kind==="t"){const x=game.roster[id];if(towerIcons[id]){const img=document.createElement("img");img.src=towerIcons[id];img.alt="";pic.append(img);}row.style.setProperty("--school",colors[x.color]);n.textContent=x.name+" · "+x.cost+" ◈";d.textContent=x.role+(["splash","root","troops"].includes(x.kind)?" Ground only.":AIMED.includes(x.kind)?" Hits fliers.":"")+(x.range?" Range "+x.range+".":"");}
  else{const x=game.cards[id];row.style.setProperty("--school",colors[x.color]||colors.C);const a=paintArt(pic,x.name);if(!a)pic.textContent="✦";n.textContent=x.name+" · "+game.castCost(id)+" ◈";d.textContent=x.desc+(a?" · Art: "+a.artist:"");}
  return row;}
 function renderCodex(){const ids={e:Object.keys(game.types),t:Object.keys(game.roster),c:Object.keys(game.cards)}[codexTab];for(const b of document.querySelectorAll("[data-codex]"))b.setAttribute("aria-pressed",String(b.dataset.codex===codexTab));const got=ids.filter(id=>profile.seen[codexTab].includes(id)).length;text($("codexStatus"),got+" of "+ids.length+" discovered. Entries fill in the first time you meet them in a run.");$("codexList").replaceChildren(...ids.map(id=>codexEntry(codexTab,id)));}
 for(const b of document.querySelectorAll("[data-codex]"))b.addEventListener("click",()=>{codexTab=b.dataset.codex;sfx.play("click");renderCodex();});
 $("openCodex").addEventListener("click",()=>{sfx.unlock();sfx.play("click");renderCodex();showDialog("codexDialog");});
 $("achMenuOpen").addEventListener("click",()=>achMenu.open());
 $("hudLevel").addEventListener("click",()=>{const i=levelInfo();notice(game.state.mode==="sandbox"?"Level "+i.lv+". The Proving Grounds give no XP.":i.max?"Level "+i.lv+" (max). Everything is open.":"Level "+i.lv+": "+i.have+" / "+i.need+" XP to level "+(i.lv+1)+(i.names.length?", which opens "+i.names.join(", "):"")+". Each wave you clear gives 10 + its number in XP.",true);});
 $("bossHint").addEventListener("click",()=>{const e=game.state.enemies.find(x=>x.kind===$("bossHint").dataset.kind&&x.hp>0);if(e)notice(game.types[e.kind].name+": "+bossHint(e),true);});
 function renderLevel(){renderHudLevel();const lv=progress.level(profile),max=lv>=progress.MAX_LEVEL,from=progress.xpToReach(lv),to=progress.xpToReach(lv+1);text($("levelText"),"Level "+lv);{const t=achievements.wornTitle(profile);levelTitle.hidden=!t;levelTitle.textContent=t?"“"+t+"”":"";}$("xpFill").style.width=(max?100:Math.min(100,(profile.xp-from)/(to-from)*100)).toFixed(1)+"%";text($("xpText"),max?"Max level · "+profile.xp+" XP":(profile.xp-from)+" / "+(to-from)+" XP to level "+(lv+1));
  for(const b of document.querySelectorAll("[data-map]")){const id=b.dataset.map,need=progress.unlockLevel("maps",id),open=progress.mapOpen(profile,id);b.classList.toggle("locked",!open);b.setAttribute("aria-disabled",String(!open));b.querySelector(".map-lock").hidden=open;b.querySelector(".lock-text").textContent="Level "+need;b.querySelector(".map-sub").textContent=open?MAPS[id].blurb:"Reach level "+need+lockHint(id)+" to open. You are level "+lv+".";
   const n=progress.bestStars(profile,profile.difficulty||"normal",id),st=b.querySelector(".map-stars");st.textContent="★".repeat(n)+"☆".repeat(3-n);st.title=n+" of 3 stars on "+(levelName[profile.difficulty]||"Normal");}
  {const fOpen=frontier.isOpen(profile),fb=$("playFrontier");fb.hidden=!fOpen;if(fOpen){const top=Math.max(0,...Object.values(profile.frontier||{}));fb.textContent=top?"Frontier · best "+top:"Endless Frontier";fb.title="Endless with your campaign deck and relics. Every 5th wave pays Treasure.";}}const eOpen=progress.isOpen(profile,"modes","endless");$("playEndless").disabled=!eOpen;$("playEndless").textContent=eOpen?"Endless Siege":"Endless · Level "+progress.unlockLevel("modes","endless");
  const oOpen=progress.isOpen(profile,"modes","onslaught");$("onslaughtToggle").disabled=!oOpen;$("onslaughtToggle").lastChild.textContent=oOpen?ONS_TEXT:"Opens at level "+progress.unlockLevel("modes","onslaught");}
 function renderTitle(){applyTitleReveal(progress.level(profile),$);renderOmens();document.querySelector('.title-screen')?.classList.toggle('first-steps',progress.level(profile)<2);renderLevel();renderWorld();renderDaily();titleMenu.render();legendGallery?.updateBadge();{const b=$("onslaughtToggle");b.setAttribute("aria-pressed",String(!!profile.onslaught));b.firstChild.textContent="Onslaught: "+(profile.onslaught&&progress.isOpen(profile,"modes","onslaught")?"on":"off");b.setAttribute("aria-pressed",String(!!profile.onslaught&&progress.isOpen(profile,"modes","onslaught")));achMenu?.updateBadge();{const all=Object.keys(game.types).length+Object.keys(game.roster).length+Object.keys(game.cards).length,seen=profile.seen.e.length+profile.seen.t.length+profile.seen.c.length;text($("codexBadge"),Math.min(seen,all)+" of "+all);}}{const free=progress.freeStars(profile);text($("perksBadge"),free>0?free+" to spend":"");}for(const b of document.querySelectorAll("[data-map]"))b.setAttribute("aria-pressed",String(b.dataset.map===mapPick()));for(const b of document.querySelectorAll("[data-difficulty]"))b.setAttribute("aria-pressed",String(b.dataset.difficulty===profile.difficulty));{const row=$("seasonChoices");const ok=mapSeasons();row.hidden=ok.length<2;for(const b of row.children){b.hidden=!ok.includes(b.dataset.season);b.setAttribute("aria-pressed",String(b.dataset.season===seasonPick()));}}text($("titleStars"),"Best Gauntlet on "+MAPS[mapPick()].name+": "+["easy","normal","hard"].map(l=>{const n=progress.bestStars(profile,l,mapPick());return levelName[l]+" "+(n?"★".repeat(n)+"☆".repeat(3-n):"—");}).join(" · "));text($("titleVersion"),label(VERSION));{const save=loadRun(),b=$("continueRun");b.hidden=!save;$("titleRestart").hidden=!save;if(save){const st=save.state;text($("continueLabel"),(MAPS[st.mapId]&&st.mapId!=="hollow"?MAPS[st.mapId].name+" · ":"")+(st.mode==="endless"?"Endless Siege":"Gauntlet")+" · Wave "+Math.max(1,st.phase==="active"?st.wave:st.wave+1)+(st.mode==="endless"?"":" of 25")+" · "+(levelName[st.difficulty]||"Normal"));}$("playGauntlet").classList.toggle("primary",!save);}renderSound();paintThumbs();{const row=$("mapChoices"),c=row.querySelector(".map-card[aria-pressed=true]");if(c&&row.scrollWidth>row.clientWidth){const cr=c.getBoundingClientRect(),rr=row.getBoundingClientRect();row.scrollLeft+=cr.left-rr.left-(rr.width-cr.width)/2;}}}
 // Sound effects and music are separate switches: the HUD has an icon for each, the title screen a tile for each.
 function renderSound(){const p=sfx.prefs;$("soundToggle").innerHTML=p.sound?ICONS.sound:ICONS.mute;$("soundToggle").setAttribute("aria-label",p.sound?"Sound effects on":"Sound effects off");$("soundToggle").title=p.sound?"Sound effects: on":"Sound effects: off";
  $("musicHud").innerHTML=p.music?ICONS.music:ICONS.musicOff;$("musicHud").setAttribute("aria-label",p.music?"Music on":"Music off");$("musicHud").title=p.music?"Music: on":"Music: off";
  text($("titleSound").querySelector(".tile-label"),"Sound: "+(p.sound?"on":"off"));text($("titleMusic").querySelector(".tile-label"),"Music: "+(p.music?"on":"off"));
  $("titleSound").classList.toggle("off",!p.sound);$("titleMusic").classList.toggle("off",!p.music);
  text($("soundMenuToggle"),"Sound: "+(p.sound?"on":"off"));text($("musicToggle"),"Music: "+(p.music?"on":"off"));text($("voiceToggle"),"Voices: "+(p.voice?"on":"off"));}
 function showTitle(){saveRun();if(updateSeen){location.reload();return;}closeDialogs();$("endScreen").hidden=true;$("titleScreen").hidden=false;setSpeed(0);renderTitle();}
 function dailyOf(date){return daily.dailyFor(date,MAPS,BY_ID);}
 function todayDaily(){return dailyOf(daily.dateKey());}
 const relicNames=dc=>(dc.relics||[]).map(id=>BY_ID[id]?.name).filter(Boolean);
 function startDaily(){const dc=todayDaily();sfx.unlock();restart("campaign",dc);$("titleScreen").hidden=true;sfx.music(true);notice("Daily Challenge · "+game.commanders[dc.commander].name.split(",")[0]+" leads today. "+dc.detail+(dc.relics?.length?" Lent relics: "+relicNames(dc).join(" and ")+".":""),true);}
 function renderDaily(){const dc=todayDaily(),book=daily.load(storage),day=book.days[dc.date],st=daily.streak(book,dc.date),best=day?.best;text($("dailyLabel"),daily.prettyDate(dc.date)+" · "+MAPS[dc.map].name+" · "+game.commanders[dc.commander].name.split(",")[0]+" · "+dc.twistName+(dc.relics?.length?" · Relics: "+relicNames(dc).join(" & "):"")+(best?" · Best: "+(best.won?"★".repeat(best.stars):"wave "+best.wave):"")+(st>1?" · "+st+"-day streak":""));}
 const atlas=createCampaignAtlas({
  profile,
  paintRegion:(ctx,map)=>{const region=createEngine(1,"campaign",map);region.state.season=thumbSeason(map);paintMapArt(ctx,region,{still:true});},
  lockReason:map=>"Reach level "+progress.unlockLevel("maps",map)+lockHint(map)+" to unlock.",
  savedMission:()=>{const saved=loadRun(MISSION_RUN_KEY);return saved?{name:MISSIONS[saved.missionId].name,...savedOrders(saved)}:null;},
  savedFor:mission=>{const save=loadRun(mission.finale?RUN_KEY:MISSION_RUN_KEY);return matchesMission(save,mission)?savedOrders(save):null;},
  scout:mission=>missionIntel(mission,MAPS[mission.mapId],game.types),
  onResume:()=>continueRun(MISSION_RUN_KEY),
  onLaunch:selectMission,
  onNavigate:()=>{sfx.unlock();sfx.play("click");}
 });
 document.querySelector(".game-shell").append(atlas.dialog);
 const atlasButton=document.getElementById("campaignMapButton")||btn("Campaign Map",()=>openAtlas());
 if(!atlasButton.isConnected){atlasButton.className="stone-btn campaign-map-btn";$("playGauntlet").before(atlasButton);}
 else atlasButton.addEventListener("click",()=>openAtlas());
 const titleMenu=createTitleMenu({
  title:$("titleScreen"),
  campaignBar:campBar,
  openBattlefields:()=>{
   sfx.unlock();sfx.play("click");
   const plate=document.querySelector("#battlefieldDialog .world-map canvas");
   if(plate&&!plate.dataset.atlasArt){try{paintWorld(plate.getContext("2d"),1000,300);}catch{}}
   showDialog("battlefieldDialog");titleMenu.revealSelected();
  },
  orders:()=>({
   name:MAPS[mapPick()].name,
   difficulty:levelName[profile.difficulty],
   season:({summer:"Summer",autumn:"Autumn",winter:"Winter"})[seasonPick()],
   onslaught:profile.onslaught&&progress.isOpen(profile,"modes","onslaught"),
   omens:feats.activeOmens(profile).length
  })
 });

 $("endScreen").classList.add("end-illustrated");
 $("draftTitle").tabIndex=-1;
 $("draftTitle").setAttribute("autofocus","");
 for(const [dialogId,actionId] of [["campShopDialog","campReroll"],["draftDialog","draftSkip"]]){
  const action=$(actionId),oldRow=action.parentNode;
  $(dialogId).querySelector(".dialog-head").append(action);
  if(!oldRow.children.length)oldRow.remove();
 }

 function openAtlas(map,selection){
  closeDialogs();
  if(!map){sfx.unlock();sfx.play("click");}
  atlas.open(map,selection);
 }

 function savedOrders(save){return {wave:Math.max(1,save.state.wave),difficulty:save.state.difficulty};}
 function matchesMission(save,mission){
  if(!save)return false;
  if(!mission.finale)return save.missionId===mission.id;
  return save.state.mapId===mission.mapId&&save.state.mode==="campaign"&&!save.state.daily;
 }

 function selectMission(mission,difficulty){
  const key=mission.finale?RUN_KEY:MISSION_RUN_KEY, save=loadRun(key);
  if(matchesMission(save,mission)&&save.state.difficulty===difficulty){continueRun(key);return;}
  const savedName=mission.finale?"battle":MISSIONS[save?.missionId]?.name;
  if(save&&!window.confirm(`Replace your saved ${savedName} run and start ${mission.name} on ${levelName[difficulty]}?`))return;
  const onCancel=()=>openAtlas(mission.mapId,{mission,difficulty});
  if(mission.finale)startRun("campaign",{map:mission.mapId,difficulty,onCancel});
  else startMission(mission,{difficulty,onCancel});
 }

 function startMission(mission,{difficulty=profile.difficulty,onCancel}={}){
  const launch=id=>{
   restart("campaign",null,null,mission,id,difficulty);$("titleScreen").hidden=true;sfx.music(true);
   saveRun();notice(mission.briefing,true);
  };
  if(mission.commander){sfx.unlock();launch();}
  else chooseBeforeBattle("campaign",mission.name+" · "+levelName[difficulty],launch,onCancel,!mission.category);
 }
 function startRun(mode,{map,difficulty=profile.difficulty,onCancel,isFrontier=false}={}){
  const launch=id=>{
   if(map){profile.map=map;progress.save(storage,profile);}
   restart(mode,null,null,null,id,difficulty,isFrontier);$("titleScreen").hidden=true;sfx.music(true);
   notice(isFrontier?"Endless Frontier: your campaign deck and relics hold the road. Every 5th wave pays Treasure.":mode==="sandbox"?"Proving Grounds: open the menu for sandbox tools.":"Tap a building spot to build your first tower.");
  };
  if(mode==="sandbox"){sfx.unlock();launch();}
  else chooseBeforeBattle(mode,(isFrontier?"Endless Frontier":mode==="endless"?"Endless Siege":"Gauntlet")+" · "+MAPS[map||mapPick()].name+" · "+levelName[difficulty],launch,onCancel);
 }
 for(const b of document.querySelectorAll("[data-season]"))b.addEventListener("click",()=>{profile.season=b.dataset.season;progress.save(storage,profile);sfx.unlock();sfx.play("click");renderTitle();});
 for(const b of document.querySelectorAll("[data-difficulty]"))b.addEventListener("click",()=>{profile.difficulty=b.dataset.difficulty;progress.save(storage,profile);sfx.unlock();sfx.play("click");renderTitle();});
 $("titleRestart").addEventListener("click",()=>askRestart("title"));
 // Full reset is separate from Restart Run: it erases ARCHEMANCY progression only after deliberate confirmation.
 $("resetGameProgress").addEventListener("click",()=>{const phrase=$("fullResetPhrase");phrase.value="";$("fullResetConfirm").disabled=true;$("fullResetError").hidden=true;showDialog("fullResetDialog");$("fullResetCancel").focus();});
 $("fullResetPhrase").addEventListener("input",()=>{$("fullResetConfirm").disabled=$("fullResetPhrase").value.trim()!=="RESET";});
 $("fullResetCancel").addEventListener("click",()=>{$("fullResetDialog").close();});
 $("fullResetConfirm").addEventListener("click",()=>{
  if($("fullResetPhrase").value.trim()!=="RESET")return;
  resettingGame=true; // Prevent pagehide/visibilitychange from resurrecting the old saved run.
  if(!resetGameProgress(storage)){resettingGame=false;text($("fullResetError"),"The browser could not erase all saved progress. Check storage permissions and try again.");$("fullResetError").hidden=false;return;}
  location.reload(); // Reconstruct level 1, starter selection, fresh campaign deck and tutorial.
 });
 $("continueRun").addEventListener("click",()=>continueRun());$("playDaily").addEventListener("click",startDaily);$("playGauntlet").addEventListener("click",()=>startRun("campaign"));$("playEndless").addEventListener("click",()=>startRun("endless"));$("playFrontier").addEventListener("click",()=>{if(frontier.isOpen(profile))startRun("endless",{isFrontier:true});});$("playSandbox").addEventListener("click",()=>startRun("sandbox"));
 $("mainMenu").addEventListener("click",showTitle);$("endMenu").addEventListener("click",()=>{
  const mission=game.mission;
  if(mission)profile.map=mission.mapId;
  showTitle();
  if(mission&&!updateSeen)openAtlas(mission.mapId);
 });
 $("endRetry").addEventListener("click",()=>{const {difficulty}=game.state;if(game.mission){startMission(game.mission,{difficulty});return;}if(game.state.daily){const dc=todayDaily();if(dc.date===game.state.daily.date){restart("campaign",dc);return;}}startRun(game.state.daily?"campaign":game.state.mode,{difficulty,isFrontier:!!game.state.frontier});});
 $("endContinue").addEventListener("click",()=>{if(game.command({type:"continue"})){telemetryRun={...newTelemetryRun(),continuationWave:game.state.wave};session.time={};$("endScreen").hidden=true;notice("Endless continues. Start the next wave when ready.");renderHud();}});
 $("endCopy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText(JSON.stringify(fullReport()));toolLabel($("endCopy"),"Battle stats copied","Copied ✓");sfx.play("coin");}catch{$("endScreen").hidden=true;$("statsOpen").click();$("copyStats").click();}});
 const toggleSound=()=>{sfx.unlock();sfx.setSound(!sfx.prefs.sound);if(sfx.prefs.sound)sfx.play("click");renderSound();};
 // Music plays on the title screen and once a run has started; switching it on elsewhere waits until then.
 const toggleMusic=()=>{sfx.unlock();sfx.setMusic(!sfx.prefs.music);if(sfx.prefs.music&&(!$("titleScreen").hidden||game.state.wave>0))sfx.music(true);renderSound();};
 for(const id of ["soundToggle","titleSound","soundMenuToggle"])$(id).addEventListener("click",toggleSound);
 for(const id of ["musicToggle","musicHud","titleMusic"])$(id).addEventListener("click",toggleMusic);
 let lastStars=0,cardBlob=null,cardUrl="";
 function battlefieldImage(){
  const picture=document.createElement("canvas");
  picture.width=canvas.width;picture.height=canvas.height;
  const capture=picture.getContext("2d");
  capture.drawImage(terrain,0,0);
  try{
   canvas.getContext("2d").getImageData(0,0,1,1);
   capture.drawImage(canvas,0,0);
  }catch{}
  return picture;
 }
 function cardInfo(){const s=game.state,dc=s.daily?dailyOf(s.daily.date):null;return cardData(game,{daily:dc&&{...dc,pretty:daily.prettyDate(dc.date)},levelName,stars:lastStars,url:location.origin+"/games/archemancy/"});}
 function openRunCard(){const c=document.createElement("canvas");c.width=CARD_W;c.height=CARD_H;const d=cardInfo();drawRunCard(c.getContext("2d"),d,battlefieldImage());$("cardStatus").textContent="";if(cardUrl)URL.revokeObjectURL(cardUrl);cardBlob=null;cardUrl="";
  c.toBlob(b=>{if(!b){$("cardStatus").textContent="This browser could not make the picture.";return;}cardBlob=b;cardUrl=URL.createObjectURL(b);$("runCardImg").src=cardUrl;},"image/png");$("runCardImg").alt=shareText(d);showDialog("cardDialog");}
 function cardFile(){return new File([cardBlob],"archemancy-run.png",{type:"image/png"});}
 $("endShare").addEventListener("click",()=>{sfx.play("click");openRunCard();});
 $("cardShare").addEventListener("click",async()=>{if(!cardBlob)return;const d=cardInfo(),txt=shareText(d);try{const f=cardFile();if(navigator.canShare?.({files:[f]})){await navigator.share({files:[f],title:"ARCHEMANCY run",text:txt});return;}if(navigator.share){await navigator.share({title:"ARCHEMANCY run",text:txt,url:d.url});return;}await navigator.clipboard.writeText(txt);$("cardStatus").textContent="Copied the result and link. Use Save image for the picture.";}catch(e){if(e?.name!=="AbortError")$("cardStatus").textContent="Sharing didn't work here. Use Save image instead.";}});
 $("cardSave").addEventListener("click",()=>{if(!cardUrl)return;const a=document.createElement("a");a.href=cardUrl;a.download="archemancy-"+(game.state.daily?"daily-"+game.state.daily.date:"run")+".png";document.body.append(a);a.click();a.remove();});
 $("voiceToggle").addEventListener("click",()=>{sfx.setVoice(!sfx.prefs.voice);renderSound();});
 function showEnd(won,stars){const s=game.state;if(s.phase!=="won"&&s.phase!=="lost")return;const campaign=s.mode==="campaign";
  const mission=game.mission;
  const firstMissionWin=!!(won&&mission&&!progress.missionStars(profile,mission));
  if(won&&mission){
   profile.missionStars[mission.id]=Math.max(stars,progress.missionStars(profile,mission));
   if(firstMissionWin&&!mission.category){
    const before=profile.xp;
    progress.gainXp(profile,s.waveHistory.map(w=>w.wave),"campaign");
    runXp=profile.xp-before;payLevels();
   }
   progress.save(storage,profile);
  }
  $("endScreen").scrollTop=0;
  text($("endTitle"),won?"Victory!":campaign?"Defeat":"The siege broke through");$("endScreen").dataset.result=won?"win":"loss";
  text($("endSummary"),game.mission?(won?game.mission.name+" cleared with "+s.health+" fortress left.":"The fortress fell on wave "+s.wave+" of "+game.waveLimit+"."):won?(levelName[s.difficulty]||"Normal")+" Gauntlet cleared with "+s.health+" fortress left."+(s.finalBossLeaked?" The final boss escaped, so this win tops out at 2 stars.":""):campaign?"The fortress fell on wave "+s.wave+" of 25 ("+(levelName[s.difficulty]||"Normal")+").":"You held until wave "+s.wave+".");
  const spans=[...$("endStars").children];$("endStars").hidden=!won;spans.forEach(sp=>sp.classList.remove("on"));if(won){confetti($("endScreen"));spans.forEach((sp,i)=>{if(i<stars)setTimeout(()=>{sp.classList.add("on");starBurst(sp,i+1);sfx.play("star");},500+i*350);});if(!game.mission&&progress.recordStars(profile,s.difficulty,stars,game.map.id)){progress.save(storage,profile);}{const colors=[...s.towerHistory,...Object.values(s.towers)].map(t=>game.roster[t.kind].color),fresh=game.mission?[]:progress.trialBadges({won,mode:s.mode,onslaught:s.onslaught,map:game.map.id,colors}).filter(k=>progress.awardBadge(profile,k));if(fresh.length)progress.save(storage,profile);}}
  const towers=[...s.towerHistory,...Object.values(s.towers)].sort((a,b)=>b.damage-a.damage),best=towers[0];
  const rows=[["Wave reached",s.wave],["Enemies defeated",s.stats.kills.toLocaleString("en-US")],["Damage",s.stats.damage.toLocaleString("en-US")],["Mana earned",s.stats.manaEarned.toLocaleString("en-US")],["Time",Math.floor(s.tick/600)+"m "+Math.floor(s.tick/10)%60+"s"],["Best tower",best?game.branchName(best):"—"]];
  if(s.commander)rows.push([game.commanders[s.commander.id].name.split(",")[0],(s.commander.damage+(s.stats.commanderArmyDamage||0)).toLocaleString("en-US")+" damage"]);
  $("endStats").replaceChildren(...rows.map(([k,v])=>{const d=document.createElement("div"),a=document.createElement("span"),b=document.createElement("strong");a.textContent=k;b.textContent=v;d.append(a,b);return d;}));
  {const i=levelInfo(),x=$("endXp");x.hidden=s.mode==="sandbox"||!!game.mission?.category;if(!x.hidden){text($("endXpLine"),"+"+runXp+" XP this run · Level "+i.lv);$("endXpFill").style.width=i.pct.toFixed(1)+"%";text($("endXpNext"),i.max?"Max level: everything is open.":(i.need-i.have)+" XP to level "+(i.lv+1)+(i.names.length?": "+i.names.join(", "):""));}}
  $("endContinue").hidden=!won||!!game.mission;toolLabel($("endCopy"),"Copy battle stats","Stats");text($("endKicker"),game.map.name+" · "+(game.mission?game.mission.name:campaign?(s.onslaught?"Onslaught ":"")+"Gauntlet":s.frontier?"Endless Frontier":"Endless Siege")+" · "+(levelName[s.difficulty]||"Normal"));lastStars=won?stars:0;$("endShare").hidden=s.mode==="sandbox"||!!game.mission;$("endDaily").hidden=true;
  if(s.frontier&&!campaign){text($("endDaily"),"Frontier best on "+game.map.name+": wave "+frontier.best(profile,game.map.id)+". Treasure earned this run: "+s.frontier.gold+" ◆.");$("endDaily").hidden=false;}
  if(s.daily&&campaign){const dc=dailyOf(s.daily.date),book=daily.load(storage),r=daily.record(book,s.daily.date,{won,stars:won?stars:0,health:s.health,wave:s.wave,kills:s.stats.kills});daily.save(storage,book);text($("endKicker"),"Daily Challenge · "+daily.prettyDate(dc.date)+" · "+dc.twistName);const st=daily.streak(book,dc.date);text($("endDaily"),(r.improved&&r.tries>1?"New best for today! ":r.improved?"":"Today's best: "+(r.best.won?"★".repeat(r.best.stars)+" with "+r.best.health+" fortress left":"wave "+r.best.wave)+". ")+(st>1?st+"-day streak. ":"")+(r.first?"+"+daily.dailyPay(won,st)+" ◆ Treasure sent to your campaign. ":"")+"A new challenge arrives tomorrow.");if(r.first){camp.treasure+=daily.dailyPay(won,st);saveCamp();renderCampBar();}$("endDaily").hidden=false;}
  checkFeats(s.daily?{dailyDays:Object.values(daily.load(storage).days).filter(d=>d.tries>0).length}:{});
  achTick(true);
  const pay=campaignPayout(won,stars,firstMissionWin),reward=$("endCamp");
  reward.hidden=!pay;
  {const back=mission?"Mission road":s.kit&&!s.daily?"World map":"Main menu";toolLabel($("endMenu"),back,back==="Main menu"?"Menu":back==="World map"?"Map":"Road");}
  if(pay){
   const earned=document.createElement("strong"),balance=document.createElement("span");
   earned.textContent="◆ +"+pay.gold+" Treasure";
   balance.className="reward-balance";
   reward.replaceChildren(earned,balance);
   renderCampBar();
   if(pay.draft){
    let opened=false;
    const openDraft=()=>{opened=true;renderDraft();showDialog("draftDialog");};
    const choose=btn("Choose a spell",openDraft);
    choose.className="reward-draft";
    reward.append(choose);
    setTimeout(()=>{if(!opened&&camp.draft&&!$("endScreen").hidden&&!document.querySelector("dialog[open]"))openDraft();},1600);
   }
  }
  $("endScreen").hidden=false;}
 // Guided first battle (Gauntlet only, first time): seven short steps that wait for you to do each thing for real.
 // Build, send a wave, move the commander, use the commander's power, cast a spell, upgrade, and call a wave early.
 // A step that can't happen yet (no mana for an upgrade, power recharging) is passed over and comes back later. Skip any time;
 // "Replay tutorial" in the menu starts it again.
 const TIPS="archemancy.tips.v1";let tipsOn=true;try{tipsOn=!storage?.getItem(TIPS);}catch{}
 const TUT_STEPS=["build","wave","move","power","spell","upgrade","early"];let tut={done:new Set(),seq:-1,state:null};
 function endTips(finished){const was=tipsOn;tipsOn=false;$("tutorial").hidden=true;highlightTutorial(null);try{storage?.setItem(TIPS,"1");}catch{}if(finished&&was){notice("Tutorial complete. You know everything you need. Good luck, archmage!");sfx.play("star");}}
 $("tutorialSkip").addEventListener("click",()=>endTips(false));
 $("replayTutorial")?.addEventListener("click",()=>{try{storage?.removeItem(TIPS);}catch{}tipsOn=true;tut={done:new Set(),seq:-1,state:null};$("menuDialog").close?.();restart("campaign");});
 function tutStep(s){if(tut.state!==s){tut={done:new Set(),seq:-1,state:s};}
  for(const ev of s.events){if(ev.seq<=tut.seq)continue;if(ev.type==="build")tut.done.add("build");else if(ev.type==="upgrade")tut.done.add("upgrade");else if(ev.type==="spellCast")tut.done.add("spell");else if(ev.type==="commanderAbility")tut.done.add("power");else if(ev.type==="waveStart"){tut.done.add("wave");if(ev.early)tut.done.add("early");}}
  tut.seq=s.sequence;if(Object.keys(s.towers).length)tut.done.add("build");if(s.wave>0)tut.done.add("wave");if(movedOnce)tut.done.add("move");
  const c=s.commander,can={build:true,wave:s.phase==="ready",move:!!c&&!c.dead,power:!!c&&!c.dead&&s.phase==="active"&&!!ABILITIES[c.id]&&(c.abilityAt||0)<=s.tick,
   spell:s.hand?.length>0,upgrade:Object.values(s.towers).some(t=>{const u=game.upgradeCost(t);return u!==null&&u<=s.mana;}),early:s.phase==="active"&&s.wave<game.waveLimit&&!$("start").hidden};
  return TUT_STEPS.find(k=>!tut.done.has(k)&&can[k])||null;}
 let tutorialTarget=null;
 function highlightTutorial(target){
  if(tutorialTarget===target)return;
  tutorialTarget?.classList.remove("tip-glow");
  tutorialTarget=target;
  target?.classList.add("tip-glow");
 }
 function placeTutorial(box,target){
  const ring=target===$("ring");
  const anchors=ring
   ? [...target.querySelectorAll(".ring-info,.ring-items button,.ring-close")].filter(el=>el.getClientRects().length&&getComputedStyle(el).position!=="fixed")
   : [target];
  const rects=anchors.map(el=>el.getBoundingClientRect());
  const left=Math.min(...rects.map(r=>r.left)),right=Math.max(...rects.map(r=>r.right));
  const top=Math.min(...rects.map(r=>r.top)),bottom=Math.max(...rects.map(r=>r.bottom));
  const w=box.offsetWidth,h=box.offsetHeight,gap=12;
  const x=Math.max(8,Math.min(innerWidth-w-8,(left+right-w)/2));
  const y=Math.max(54,Math.min(innerHeight-h-8,(top+bottom-h)/2));
  const positions=[[x,bottom+gap],[x,top-h-gap],[right+gap,y],[left-w-gap,y]];
  const controls=[...document.querySelectorAll(".hud,.top-right,.bottom-left,.spell-tray,#start,#wavePeek")];
  const obstacles=[...rects,...controls.map(el=>el.getBoundingClientRect())];
  const score=([x,y])=>obstacles.reduce((area,r)=>area+Math.max(0,Math.min(x+w,r.right)-Math.max(x,r.left))*Math.max(0,Math.min(y+h,r.bottom)-Math.max(y,r.top)),0);
  const fits=positions.filter(([x,y])=>x>=8&&x+w<=innerWidth-8&&y>=54&&y+h<=innerHeight-8);
  const [bx,by]=fits.sort((a,b)=>score(a)-score(b))[0]||[x,y];
  box.style.left=bx+"px";
  box.style.top=by+"px";
 }
 function renderTutorial(){const s=game.state,box=$("tutorial");if(!tipsOn||game.mission||s.mode!=="campaign"||s.daily||!$("titleScreen").hidden||!$("endScreen").hidden||document.querySelector("dialog[open]")){highlightTutorial(null);box.hidden=true;return;}
  const step=tutStep(s);if(TUT_STEPS.every(k=>tut.done.has(k))){endTips(true);return;}if(s.wave>=6){endTips(false);return;}
  if(!step){highlightTutorial(null);box.hidden=true;return;}
  let msg,target;const firstTower=Object.values(s.towers)[0],upTower=Object.values(s.towers).find(t=>{const u=game.upgradeCost(t);return u!==null&&u<=s.mana;});
  if(step==="build"){if(selected===null){msg="Tap a glowing building spot to build your first tower.";target=buttons[4];}else if(!schoolOpen){msg="Pick a school of magic. Each color plays differently.";target=$("ring");}else{msg="Tap a tower to read about it, then tap it again to build.";target=$("ring");}}
  else if(step==="wave"){msg="Start wave 1 with the swords button at the road entrance.";target=$("start");}
  else if(step==="move"){msg=moving?"Now tap a spot on the road to send them there.":"Tap your commander on the road to move them, or open the portrait and choose Move commander.";target=$("commanderOpen");}
  else if(step==="power"){msg="Your commander has a power. Tap it to use it, then it recharges.";target=$("abilityBtn");}
  else if(step==="spell"){msg=selectedCard===null?"Your cards are spells. Tap one to read it, then cast it.":"Follow the card: tap Cast, or tap the tower or road spot it asks for.";target=selectedCard===null||$("cardTip").hidden?$("hand"):$("cardTip");}
  else if(step==="upgrade"){if(selected!==null&&s.towers[selected]){msg="Tap Upgrade to make this tower stronger.";target=$("upgrade");}else{msg="You have mana to spare. Tap a tower to upgrade it.";target=buttons[(upTower||firstTower).id];}}
  else{msg="Call the next wave early with the button on the road. Early waves pay bonus mana.";target=$("start");}
  if(!target||target.hidden){highlightTutorial(null);box.hidden=true;return;}
  {const step=$("tutorialStep");step.setAttribute("aria-label","Tutorial "+(tut.done.size+1)+" of "+TUT_STEPS.length);step.textContent=TUT_STEPS.map((_,i)=>i<tut.done.size?"●":i===tut.done.size?"◉":"○").join(" ");}
  text($("tutorialText"),msg);
  box.hidden=false;
  highlightTutorial(target===$("ring")?null:target);
  placeTutorial(box,target);
 }
 const labBalanceLink=$("labBalanceLink");
 if(labBalanceLink&&location.hostname==="deep-cuts-game-lab.pages.dev"){
  fetch("/archemancy/api/balance-menu",{redirect:"error"})
   .then(response=>{labBalanceLink.hidden=response.status!==204;})
   .catch(()=>{});
 }
 {const hub=hubFor(location.hostname,document.querySelector('meta[name="archemancy-hub"]')?.content);for(const a of document.querySelectorAll(".hub-link")){a.href=hub.href;a.textContent="‹ "+hub.label;}}
 legendGallery=mountLegendGallery({doc:document,dialog:$("commanderDialog"),abilities:ABILITIES,tiles:document.querySelector(".title-icons"),read:()=>({definitions:game.commanders,unlocked:profile.unlocked,starter:profile.starter,last:profile.last,starterIds:progress.STARTERS,requirement:id=>progress.requirement(profile,id)}),getArt:name=>cardArt.get(name),colors,beforeOpen:()=>{closeDialogs();sfx.unlock();sfx.play("click");}});
 achBoot();
 renderTitle();
 document.querySelector(".game-shell").addEventListener("pointerdown",()=>{sfx.unlock();sfx.music(true);},{once:true});
 let rotatedDialog=null,resumeMusic=false;
 function syncOrientation(){
  last=null;
  accumulator=0;
  if(portrait.matches){
   saveRun();
   rotatedDialog=document.querySelector("dialog[open]");
   rotatedDialog?.close();
   resumeMusic=sfx.state.enabled;
   sfx.music(false);
   $("orientationGate").focus({preventScroll:true});
   return;
  }
  fitCanvas();
  rotatedDialog?.showModal();
  rotatedDialog=null;
  if(resumeMusic)sfx.music(true);
 }
 portrait.addEventListener("change",syncOrientation);
 if(portrait.matches)syncOrientation();
 renderHud();
 // Errors in a frame go into the copied battle stats; the game keeps running.
 animationLoop(frame,{onError:e=>{noteError("frame: "+(e?.message||e));console.error(e);}})();
 // A tab left open keeps the old build. One check (on load, every 5 minutes, and when the tab comes back) reads the live version:
 // it shows the reload banner, and reloads on the title screen (runs are saved) or says so mid-run. On load it only shows the banner.
 let updateSeen=false;
 async function checkUpdate(reload=true){try{const r=await fetch("/games/archemancy/play/engine.mjs?check="+Date.now(),{cache:"no-store"});if(!r.ok)return;const live=/export const VERSION="([^"]+)"/.exec(await r.text())?.[1];if(!live||live===VERSION)return;text($("updateText"),label(live)+" is out. You are playing "+label(VERSION)+".");$("updateBanner").hidden=false;if(!reload)return;let tried=null;try{tried=sessionStorage.getItem("archemancy.reloadedFor");}catch{}if(tried===live)return;try{sessionStorage.setItem("archemancy.reloadedFor",live);}catch{}if(!$("titleScreen").hidden){location.reload();return;}if(!updateSeen){updateSeen=true;notice("A new version of ARCHEMANCY is out. It loads next time you open the title screen.",true);}}catch{}}
 checkUpdate(false);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")checkUpdate();});setInterval(()=>{if(document.visibilityState==="visible")checkUpdate();},5*60*1000);
}
boot(createEngine);
