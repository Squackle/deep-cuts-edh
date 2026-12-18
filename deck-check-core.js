/* Deck Check: pure logic (no DOM, no network). Bracket rules follow Wizards' Commander Brackets
   update of December 14, 2026; health targets follow common community baselines. */
import {gameChangerInfo,GAME_CHANGERS_AS_OF} from "./game-changers.js";

export const key=s=>String(s||"").toLowerCase().normalize("NFKC").replace(/[^a-z0-9]/g,"");
const front=name=>String(name||"").split(" // ")[0].trim();

export const BRACKETS={
 1:{name:"Exhibition",turns:"~9 turns"},
 2:{name:"Battlecruiser",turns:"~8 turns"},
 3:{name:"Clash",turns:"~7 turns"},
 4:{name:"High-Power",turns:"~5 turns"},
 5:{name:"Unlimited",turns:"built to win"}
};

/* ---------- Parsing ---------- */
const SECTION=/^(?:\/\/\s*)?\[?\s*(commanders?|companion|deck|main\s*deck|mainboard|main|cards|sideboard|maybeboard|considering|tokens?|about)\s*\]?:?\s*(?:\(\d+\))?$/i;
export const DECK_URL=/^https:\/\/(?:www\.)?(?:moxfield\.com|archidekt\.com|deckstats\.net|tappedout\.net)\/\S+$/i;

export function parseDeckText(text){
 const lines=String(text||"").replace(/\r/g,"").split("\n");
 const cards=new Map(),commanders=[],invalid=[];
 let zone="cards",blocks=[[]];
 for(const raw of lines){
  let line=raw.trim();
  if(!line){if(blocks.at(-1).length)blocks.push([]);continue}
  if(line.startsWith("#")||/^\/\/(?!\s*(commander|deck|main|sideboard))/i.test(line))continue;
  const section=line.match(SECTION);
  if(section){
   const s=section[1].toLowerCase();
   zone=/^commander/.test(s)?"commanders":/^(sideboard|maybeboard|considering|tokens?|about|companion)$/.test(s)?"ignore":"cards";
   if(blocks.at(-1).length)blocks.push([]);
   continue;
  }
  if(zone==="ignore")continue;
  let lineZone=zone;
  // Archidekt categories "[Ramp]" / "[Commander{top}]", tags "^Have,#hex^", Moxfield/TappedOut markers.
  const cat=line.match(/\s\[([^\]]*)\]\s*$/);
  if(cat){
   if(/\bcommander\b/i.test(cat[1]))lineZone="commanders";
   else if(/\b(maybeboard|sideboard|considering)\b/i.test(cat[1]))continue;
  }
  line=line.replace(/\s\^[^^]*\^\s*$/,"").replace(/\s\[[^\]]*\]\s*$/,"").replace(/\s\^[^^]*\^\s*$/,"");
  if(/\s\*CMDR\*/i.test(line)){lineZone="commanders";line=line.replace(/\s\*CMDR\*/ig,"")}
  line=line.replace(/(\s\*[A-Za-z]{1,6}\*)+\s*$/,"").trim();
  const m=line.match(/^(\d{1,3})\s*[xX]?\s+(.+)$/)||line.match(/^()(.+)$/);
  let qty=Number(m[1]||1),name=m[2].trim();
  name=name.replace(/\s+\([A-Za-z0-9]{2,7}\)(\s+[^\s()]+)?\s*$/,"").replace(/\s+<[^>]*>\s*$/,"").trim();
  if(!name||name.length>141||qty<1||qty>250||!/[a-z]/i.test(name)){invalid.push(raw.trim());continue}
  if(lineZone==="commanders"){if(!commanders.some(c=>key(c)===key(name)))commanders.push(name);continue}
  const k=key(name),prev=cards.get(k);
  if(prev)prev.qty+=qty;else cards.set(k,{name,qty});
  blocks.at(-1).push(k);
 }
 for(const c of commanders)cards.delete(key(c));
 const nonEmpty=blocks.filter(b=>b.length);
 // Moxfield/MTGO-style exports often put the commander alone in the last block after a blank line.
 const trailing=!commanders.length&&nonEmpty.length>1&&nonEmpty.at(-1).length<=2?nonEmpty.at(-1).map(k=>cards.get(k)?.name).filter(Boolean):[];
 return {cards:[...cards.values()],commanders:commanders.slice(0,2),trailing,invalid};
}

// Commander Spellbook /card-list-from-url, tolerant of response shape changes.
export function interpretImport(input){
 const data=input?.data??input?.deck??input;
 if(typeof data==="string")return parseDeckText(data);
 if(data?.text&&typeof data.text==="string")return parseDeckText(data.text);
 if(!data||typeof data!=="object")throw Error("That deck link didn't return a list. Paste the exported text instead.");
 const entry=r=>{
  if(typeof r==="string")return {name:r,qty:1};
  const name=r?.card?.name??r?.card??r?.name;
  const qty=Number(r?.quantity??r?.qty??1);
  return typeof name==="string"&&name&&Number.isInteger(qty)&&qty>0&&qty<=250?{name,qty}:null;
 };
 const main=data.main??data.cards??data.mainboard??data.mainBoard??[];
 const cmd=data.commanders??data.commander??[];
 const rows=Array.isArray(main)?main:Object.entries(main).map(([name,quantity])=>({name,quantity}));
 const cards=new Map();
 for(const r of rows){const e=entry(r);if(!e)continue;const k=key(e.name);if(cards.has(k))cards.get(k).qty+=e.qty;else cards.set(k,e)}
 const commanders=(Array.isArray(cmd)?cmd:[cmd]).map(entry).filter(Boolean).map(e=>e.name).slice(0,2);
 for(const c of commanders)cards.delete(key(c));
 if(!cards.size)throw Error("That deck link had no cards we could read. Paste the exported text instead.");
 return {cards:[...cards.values()],commanders,trailing:[],invalid:[]};
}

/* ---------- Card roles (rules-text heuristics) ---------- */
export function cardText(c){return [c?.oracle_text,...(c?.card_faces||[]).map(f=>f.oracle_text)].filter(Boolean).join("\n").toLowerCase()}
const frontType=c=>(c?.card_faces?.[0]?.type_line||String(c?.type_line||"").split(" // ")[0]||"");
export const isLand=c=>/\bLand\b/.test(frontType(c));
export const isMdfcLand=c=>!isLand(c)&&c?.layout==="modal_dfc"&&(c.card_faces||[]).some(f=>/\bLand\b/.test(f.type_line||""));
export const canCommand=c=>/Legendary/.test(frontType(c))&&/Creature/.test(frontType(c))||/can be your commander/i.test(cardText(c));
const PERMANENT=/\b(Artifact|Creature|Enchantment|Planeswalker|Battle)\b/;

export function roles(c){
 if(!c||isLand(c))return [];
 const t=cardText(c),out=[];
 const permanent=PERMANENT.test(frontType(c));
 if((permanent&&/\badd (\{[wubrgc]\}|one mana|two mana|three mana|x mana|mana of any|an amount of|that much)/.test(t))||
  /search your library for[^.]*(land|forest|plains|island|swamp|mountain)[^.]*onto the battlefield/.test(t)||
  /put (a|up to (one|two)) land cards? from your hand onto the battlefield/.test(t)||
  /you may play (an|two) additional lands?/.test(t)||
  (permanent&&/create (a|two|three|x) treasure/.test(t)))out.push("ramp");
 if(/\bdraws? (a|an|one|two|three|four|five|six|seven|x|that many|\d+) (additional )?cards?\b|\bdraws? cards equal/.test(t)||
  /exile the top [^.]*cards? of your library[\s\S]{0,90}you may (play|cast)/.test(t))out.push("draw");
 if(/(destroy|exile) (all|each) (other )?(creatures|creature|nonland permanents|permanents|artifacts|enchantments|nontoken creatures|attacking creatures|planeswalkers)/.test(t)||
  /all (other )?creatures get -/.test(t)||/deals? (\d+|x) damage to each (other )?creature/.test(t)||
  /return all (nonland permanents|creatures|other creatures)/.test(t)||/each (other )?creature[^.]*gets -\d/.test(t))out.push("wipe");
 if(/(destroy|exile) (up to (one|two) )?target (\w+ )?(creature|artifact|enchantment|planeswalker|permanent|nonland|battle)/.test(t)||
  /counter target/.test(t)||/deals? (\d+|x|damage equal[^.]*) damage to (any target|target creature|target planeswalker|up to one target)/.test(t)||
  /deals? damage equal to [^.]* to (any target|target creature)/.test(t)||
  /return (up to one )?target (nonland )?(creature|permanent|artifact|enchantment|nonland permanent)[^.]* to (its|their) owner'?s'? hand/.test(t)||
  /\bfights? (up to one )?(target|another target)/.test(t)||/owner of target (nonland )?permanent shuffles/.test(t)||
  /target (player|opponent) sacrifices/.test(t)||/target creature (an opponent controls )?gets -\d+\/-\d+|target creature gets -x\/-x/.test(t))out.push("interaction");
 return out;
}

const EXTRA_TURN=/\btakes? an extra turn\b|\btake (two|three|x) extra turns\b/;
// Fallback only, when Commander Spellbook's flags are unavailable. Spellbook's own flags take priority.
const MLD_FALLBACK=new Set(["Armageddon","Ravages of War","Catastrophe","Decree of Annihilation","Jokulhaups","Obliterate","Ruination","Wildfire","Destructive Force","Impending Disaster","Global Ruin","Sunder","Cataclysm","Winter Orb","Static Orb","Hokori, Dust Drinker","Rising Waters","Boom // Bust","Epicenter","Burning of Xinye"].map(key));

/* ---------- Commander Spellbook flags ---------- */
const namesOf=list=>(Array.isArray(list)?list:[]).map(x=>typeof x==="string"?x:x?.card?.name||x?.name||"").filter(Boolean);
const comboCards=v=>{const item=v?.combo||v?.variant||v;return namesOf(item?.uses||item?.cards)};
export function readSpellbook(response){
 const b=response?.bracket,combo=response?.combo;
 const out={available:!!(b&&typeof b==="object"),combosChecked:!!(b||combo),twoCard:[],arguable:[],extraTurnCards:[],mldCards:[],extraTurnCombos:[],mldCombos:[],combos:[]};
 if(b&&typeof b==="object"){
  if(Array.isArray(b.cards)){
   for(const c of b.cards){const n=c?.card?.name||c?.name;if(!n)continue;if(c.extraTurn)out.extraTurnCards.push(n);if(c.massLandDenial)out.mldCards.push(n)}
  }
  if(Array.isArray(b.combos)){
   for(const v of b.combos){
    const cards=comboCards(v);if(!cards.length)continue;
    if(v.definitelyTwoCard)out.twoCard.push(cards);else if(v.arguablyTwoCard)out.arguable.push(cards);
    if(v.extraTurn)out.extraTurnCombos.push(cards);
    if(v.massLandDenial)out.mldCombos.push(cards);
   }
  }
  // Older response shape.
  for(const v of Array.isArray(b.twoCardCombos)?b.twoCardCombos:[])out.twoCard.push(comboCards(v));
  out.extraTurnCards.push(...namesOf(b.extraTurnCards));
  out.mldCards.push(...namesOf(b.massLandDenialCards));
  for(const v of Array.isArray(b.extraTurnsCombos)?b.extraTurnsCombos:[])out.extraTurnCombos.push(comboCards(v));
  for(const v of Array.isArray(b.massLandDenialCombos)?b.massLandDenialCombos:[])out.mldCombos.push(comboCards(v));
 }
 const included=combo?.included??combo?.combos??null;
 if(Array.isArray(included))for(const v of included){
  const cards=comboCards(v);if(!cards.length)continue;
  const item=v?.combo||v?.variant||v;
  const effects=(Array.isArray(item?.produces)?item.produces:[]).map(x=>x?.feature?.name||x?.name).filter(x=>typeof x==="string");
  out.combos.push({cards,effects:effects.slice(0,2),id:/^[a-zA-Z0-9-]+$/.test(String(item?.id||""))?String(item.id):""});
 }
 const uniq=a=>[...new Set(a.filter(Boolean))];
 out.extraTurnCards=uniq(out.extraTurnCards);out.mldCards=uniq(out.mldCards);
 const seen=new Set();out.twoCard=out.twoCard.filter(c=>c.length&&!seen.has(c.map(key).sort().join("+"))&&seen.add(c.map(key).sort().join("+")));
 return out;
}

/* ---------- Bracket ---------- */
export function bracketCheck(entries,spellbook={}){
 // entries: [{name,qty,card}] including commanders.
 const gcs=[],extra=new Set(spellbook.extraTurnCards||[]),mld=new Set(spellbook.mldCards||[]);
 for(const e of entries){
  const info=gameChangerInfo(e.name);if(info)gcs.push(info);
  if(!spellbook.available&&e.card){
   if(EXTRA_TURN.test(cardText(e.card))&&!/lose the game/.test(cardText(e.card)))extra.add(e.name);
   if(MLD_FALLBACK.has(key(e.name)))mld.add(e.name);
  }
 }
 const fast=gcs.filter(g=>g.category==="fastMana");
 const twoCard=spellbook.twoCard||[],extraCombos=spellbook.extraTurnCombos||[],mldCombos=spellbook.mldCombos||[];
 const reasons=[];
 const add=(bracket,text,cards=[])=>reasons.push({bracket,text,cards});
 if(gcs.length)add(3,gcs.length+" Game Changer"+(gcs.length>1?"s":""),gcs.map(g=>g.name));
 if(gcs.length>3)add(4,"More than 3 Game Changers",gcs.map(g=>g.name));
 if(fast.length)add(4,"Fast mana Game Changer"+(fast.length>1?"s":""),fast.map(g=>g.name));
 if(gcs.length>6)add(5,"More than 6 Game Changers",gcs.map(g=>g.name));
 if(fast.length>3)add(5,"More than 3 fast mana Game Changers",fast.map(g=>g.name));
 for(const c of twoCard)add(4,"Two-card combo",c);
 if(extra.size>1)add(4,extra.size+" extra-turn cards",[...extra]);
 for(const c of extraCombos)add(4,"Extra-turn combo",c);
 if(mld.size)add(5,"Mass land denial",[...mld]);
 for(const c of mldCombos)add(5,"Mass land denial combo",c);
 const floor=Math.max(2,...reasons.map(r=>r.bracket));
 const top=reasons.filter(r=>r.bracket===floor);
 // What it would take to drop one bracket.
 let lower=null;
 if(floor>2){
  const cut=new Set();
  if(floor===5){
   if(gcs.length>6)cut.add((gcs.length-6)+" Game Changers");
   if(fast.length>3)cut.add((fast.length-3)+" fast mana Game Changers");
   for(const n of mld)cut.add(n);
   for(const c of mldCombos)cut.add(c.join(" + "));
  }else if(floor===4){
   if(gcs.length>3)cut.add((gcs.length-3)+" Game Changer"+(gcs.length-3>1?"s":""));
   for(const g of fast)cut.add(g.name);
   for(const c of twoCard)cut.add(c.join(" + "));
   if(extra.size>1)cut.add((extra.size-1)+" extra-turn card"+(extra.size>2?"s":""));
   for(const c of extraCombos)cut.add(c.join(" + "));
  }else if(floor===3){for(const g of gcs)cut.add(g.name)}
  lower={bracket:floor-1,cut:[...cut]};
 }
 return {floor,name:BRACKETS[floor].name,turns:BRACKETS[floor].turns,maybeOne:floor===2,gcs,fast,twoCard,arguable:spellbook.arguable||[],extraTurnCards:[...extra],mld:[...mld],reasons,top,lower,combosChecked:!!spellbook.combosChecked,asOf:GAME_CHANGERS_AS_OF};
}

/* ---------- Health ---------- */
export function landTarget(avgMV){return avgMV==null?36:avgMV<=2.6?34:avgMV<=3.0?35:avgMV<=3.4?36:37}
export function healthCheck(entries,commanderCards=[]){
 const known=entries.filter(e=>e.card);
 const sum=list=>list.reduce((n,e)=>n+e.qty,0);
 const total=sum(entries);
 const landList=known.filter(e=>isLand(e.card)),mdfc=known.filter(e=>isMdfcLand(e.card));
 const lands=sum(landList)+sum(mdfc);
 const spells=known.filter(e=>!isLand(e.card));
 const avgMV=sum(spells)?spells.reduce((n,e)=>n+(Number(e.card.cmc)||0)*e.qty,0)/sum(spells):null;
 const count=r=>sum(spells.filter(e=>roles(e.card).includes(r)));
 const curve=[0,0,0,0,0,0,0];
 for(const e of spells)curve[Math.min(6,Math.floor(Number(e.card.cmc)||0))]+=e.qty;
 const metrics={total,lands,mdfc:sum(mdfc),avgMV:avgMV==null?null:Math.round(avgMV*100)/100,ramp:count("ramp"),draw:count("draw"),interaction:count("interaction"),wipes:count("wipe"),curve};
 const target=landTarget(avgMV);
 metrics.landTarget=target;
 const status={
  lands:lands<target-1?"low":lands>target+3?"high":"ok",
  avgMV:avgMV==null?"ok":avgMV>3.5?"high":avgMV>3.2?"warn":"ok",
  ramp:metrics.ramp<7?"low":metrics.ramp<10?"warn":"ok",
  draw:metrics.draw<7?"low":metrics.draw<10?"warn":"ok",
  interaction:metrics.interaction<5?"low":metrics.interaction<8?"warn":"ok",
  wipes:"info"
 };
 const fixes=[];
 const fix=(severity,text)=>fixes.push({severity,text});
 // Legality first: these stop the deck being playable.
 const identity=new Set(commanderCards.filter(Boolean).flatMap(c=>c.color_identity||[]));
 const banned=known.filter(e=>e.card.legalities&&e.card.legalities.commander&&e.card.legalities.commander!=="legal").map(e=>e.name);
 const offColor=commanderCards.length&&commanderCards.every(Boolean)?known.filter(e=>(e.card.color_identity||[]).some(c=>!identity.has(c))).map(e=>e.name):[];
 const repeats=known.filter(e=>e.qty>1&&!/Basic Land/.test(frontType(e.card))&&!/any number of cards named|up to seven cards named|up to nine cards named/i.test(cardText(e.card))).map(e=>e.name);
 if(banned.length)fix(100,"Remove "+list(banned)+": not legal in Commander.");
 if(offColor.length)fix(95,"Remove "+list(offColor)+": outside your commander's colors.");
 if(repeats.length)fix(94,"Only one copy each of "+list(repeats)+".");
 if(total!==100&&total>0)fix(90,"Your list has "+total+" cards with the commander. Commander decks are exactly 100.");
 const heavy=spells.filter(e=>(Number(e.card.cmc)||0)>=6&&!roles(e.card).includes("ramp")).sort((a,b)=>b.card.cmc-a.card.cmc);
 if(status.lands==="low")fix((target-lands)*3,"Add "+(target-lands)+" land"+(target-lands>1?"s":"")+" ("+lands+" → "+target+")"+(heavy.length?", cutting "+list(heavy.slice(0,target-lands).map(e=>e.name))+".":"."));
 if(status.avgMV!=="ok"&&heavy.length)fix((avgMV-3)*12,"Your curve is high (avg "+avgMV.toFixed(2)+"). Cut "+Math.min(3,heavy.length)+" of your 6+ drops: "+list(heavy.slice(0,3).map(e=>e.name))+".");
 if(status.ramp!=="ok")fix((10-metrics.ramp)*1.6,"Add "+(10-metrics.ramp)+" ramp ("+metrics.ramp+" → 10). Two-mana rocks or land ramp are best.");
 if(status.draw!=="ok")fix((10-metrics.draw)*1.3,"Add "+(10-metrics.draw)+" card draw ("+metrics.draw+" → 10).");
 if(status.interaction!=="ok")fix((8-metrics.interaction)*1.2,"Add "+(8-metrics.interaction)+" removal or counterspells ("+metrics.interaction+" → 8).");
 if(status.lands==="high")fix(lands-target-3,"Try "+(lands-target-2)+" fewer lands ("+lands+" → "+(target+2)+") for more spells.");
 if(!metrics.wipes&&total>=90)fix(2,"Consider 1–2 board wipes as a reset button.");
 fixes.sort((a,b)=>b.severity-a.severity);
 return {metrics,status,fixes:fixes.slice(0,3).map(f=>f.text),allFixes:fixes.length,banned,offColor};
}
function list(names){const n=[...new Set(names)];return n.length<=3?n.join(", "):n.slice(0,3).join(", ")+" +"+(n.length-3)}

/* ---------- Staple swaps ---------- */
// Staple → less-played cards doing the same job. Shown only when live data confirms each swap is
// less played (higher EDHREC rank), legal, in the deck's colors and not already in the deck.
export const SWAPS={
 "Arcane Signet":{role:"Ramp",alts:["Fellwar Stone","Mind Stone","Prismatic Lens"]},
 "Fellwar Stone":{role:"Ramp",alts:["Mind Stone","Prismatic Lens","Guardian Idol"]},
 "Mind Stone":{role:"Ramp",alts:["Prismatic Lens","Guardian Idol"]},
 "Thought Vessel":{role:"Ramp",alts:["Prismatic Lens","Guardian Idol"]},
 "Cultivate":{role:"Ramp",alts:["Circuitous Route","Migration Path"]},
 "Kodama's Reach":{role:"Ramp",alts:["Circuitous Route","Migration Path"]},
 "Rampant Growth":{role:"Ramp",alts:["Edge of Autumn","Grow from the Ashes"]},
 "Farseek":{role:"Ramp",alts:["Edge of Autumn","Grow from the Ashes"]},
 "Nature's Lore":{role:"Ramp",alts:["Edge of Autumn","Grow from the Ashes"]},
 "Three Visits":{role:"Ramp",alts:["Edge of Autumn","Grow from the Ashes"]},
 "Explosive Vegetation":{role:"Ramp",alts:["Migration Path","Hour of Promise"]},
 "Skyshroud Claim":{role:"Ramp",alts:["Migration Path","Hour of Promise"]},
 "Llanowar Elves":{role:"Ramp",alts:["Fyndhorn Elves","Boreal Druid"]},
 "Elvish Mystic":{role:"Ramp",alts:["Fyndhorn Elves","Boreal Druid"]},
 "Birds of Paradise":{role:"Ramp",alts:["Utopia Tree"]},
 "Swords to Plowshares":{role:"Removal",alts:["Fateful Absence","Stroke of Midnight"]},
 "Path to Exile":{role:"Removal",alts:["Fateful Absence","Stroke of Midnight"]},
 "Get Lost":{role:"Removal",alts:["Fateful Absence","Stroke of Midnight"]},
 "Generous Gift":{role:"Removal",alts:["Stroke of Midnight","Fateful Absence"]},
 "Beast Within":{role:"Removal",alts:["Generous Gift","Song of the Dryads"]},
 "Chaos Warp":{role:"Removal",alts:["Generous Gift","Stroke of Midnight"]},
 "Infernal Grasp":{role:"Removal",alts:["Bloodchief's Thirst","Power Word Kill"]},
 "Go for the Throat":{role:"Removal",alts:["Bloodchief's Thirst","Power Word Kill"]},
 "Deadly Rollick":{role:"Removal",alts:["Bloodchief's Thirst","Power Word Kill"]},
 "Snuff Out":{role:"Removal",alts:["Bloodchief's Thirst","Power Word Kill"]},
 "Counterspell":{role:"Counter",alts:["Saw It Coming","Didn't Say Please"]},
 "Arcane Denial":{role:"Counter",alts:["Saw It Coming","Didn't Say Please"]},
 "Blasphemous Act":{role:"Wipe",alts:["Storm's Wrath","Slagstorm"]},
 "Wrath of God":{role:"Wipe",alts:["Fumigate","Hallowed Burial"]},
 "Damnation":{role:"Wipe",alts:["Crux of Fate","Languish"]},
 "Toxic Deluge":{role:"Wipe",alts:["Crux of Fate","Languish"]},
 "Night's Whisper":{role:"Draw",alts:["Sign in Blood","Ancient Craving"]},
 "Phyrexian Arena":{role:"Draw",alts:["Underworld Connections"]},
 "Harmonize":{role:"Draw",alts:["Shamanic Revelation","Return of the Wildspeaker"]},
 "Rishkar's Expertise":{role:"Draw",alts:["Shamanic Revelation"]},
 "Guardian Project":{role:"Draw",alts:["Elemental Bond","Garruk's Uprising"]},
 "Beast Whisperer":{role:"Draw",alts:["Elemental Bond","Garruk's Uprising"]},
 "Heroic Intervention":{role:"Protection",alts:["Flawless Maneuver","Clever Concealment"]},
 "Eternal Witness":{role:"Recursion",alts:["Den Protector","Timeless Witness"]},
 "Demonic Tutor":{role:"Tutor",alts:["Diabolic Intent","Dark Petition"],gc:true},
 "Vampiric Tutor":{role:"Tutor",alts:["Diabolic Intent","Dark Petition"],gc:true}
};
const SWAP_KEYS=new Map(Object.entries(SWAPS).map(([name,v])=>[key(name),{name,...v}]));
export function swapCandidates(names){
 const out=[];
 for(const n of names){const s=SWAP_KEYS.get(key(front(n)));if(s)out.push(s)}
 return out;
}
export function allSwapAlts(staples){return [...new Set(staples.flatMap(s=>s.alts))]}
// cardsByKey: Scryfall cards for deck + alternatives. identity: Set of commander colors (null = unknown).
export function pickSwaps(deckNames,cardsByKey,identity,limit=6){
 const inDeck=new Set(deckNames.map(n=>key(front(n))));
 const rank=c=>Number.isFinite(c?.edhrec_rank)?c.edhrec_rank:Infinity;
 const fits=c=>c&&c.legalities?.commander==="legal"&&(!identity||(c.color_identity||[]).every(x=>identity.has(x)));
 const rows=[];
 for(const s of swapCandidates(deckNames)){
  const staple=cardsByKey.get(key(s.name));
  const alts=s.alts.map(n=>cardsByKey.get(key(n))).filter(c=>fits(c)&&!inDeck.has(key(c.name))&&rank(c)>rank(staple)).slice(0,2);
  if(alts.length)rows.push({staple:s.name,stapleCard:staple||null,role:s.role,gc:!!s.gc,alts});
 }
 rows.sort((a,b)=>(b.gc-a.gc)||(rank(a.stapleCard)-rank(b.stapleCard)));
 return rows.slice(0,limit);
}

/* ---------- Share ---------- */
export function shareText({commanders,bracket,health}){
 const lines=["Deck Check: "+(commanders.join(" + ")||"Commander deck"),
  "Bracket "+bracket.floor+" "+bracket.name+(bracket.maybeOne?" (or 1 Exhibition)":"")+" · "+bracket.turns,
  bracket.gcs.length+" Game Changer"+(bracket.gcs.length===1?"":"s")+(bracket.gcs.length?": "+bracket.gcs.map(g=>g.name).join(", "):""),
  (bracket.combosChecked?bracket.twoCard.length+" two-card combo"+(bracket.twoCard.length===1?"":"s"):"Combos not checked")+" · "+bracket.extraTurnCards.length+" extra-turn · "+(bracket.mld.length?"mass land denial":"no mass land denial")];
 if(health)lines.push(health.metrics.lands+" lands · avg MV "+(health.metrics.avgMV??"?")+" · "+health.metrics.ramp+" ramp · "+health.metrics.draw+" draw");
 lines.push("deep-cuts-edh.pages.dev/deck-check");
 return lines.join("\n");
}
