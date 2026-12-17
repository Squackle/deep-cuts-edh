// Tower and spell cards that explain themselves (Beta 13.80 UI upgrade).
// Kingdom Rush-style icon stats, Bloons-style per-tower records, Slay the Spire-style keyword chips you can tap.
// Pure helpers (chips, keywords, records) are DOM free so they can be tested; paint*() builds DOM only when its key changes.

// Plain-words glossary. Every keyword chip in a tower or spell card opens one of these.
export const KEYWORDS={
 fliers:{name:"Hits fliers",icon:"🪶",text:"Can shoot flying enemies as well as ground ones."},
 ground:{name:"Ground only",icon:"⛰",text:"Can't hit flying enemies. Pair it with a tower that hits fliers."},
 block:{name:"Blocks",icon:"🛡",text:"Troops stand on the road and stop ground enemies until they're beaten. Fliers pass over them."},
 burn:{name:"Burn",icon:"🔥",text:"Sets enemies on fire, so they keep taking damage for a few seconds."},
 poison:{name:"Poison",icon:"🧪",text:"Damage over time. More hits stack more poison, up to the stack cap."},
 slow:{name:"Frost",icon:"❄",text:"Frozen enemies walk slower for a moment. Bosses are slowed less."},
 root:{name:"Root",icon:"🌿",text:"Rooted enemies can't move for a moment. Fliers and bosses can't be rooted."},
 curse:{name:"Curse",icon:"☠",text:"Cursed enemies take 35% more damage from everything."},
 ward:{name:"Ward",icon:"✦",text:"A shield on your troops that soaks up damage before their health."},
 pierce:{name:"Pierce",icon:"➹",text:"Ignores some or all of an enemy's armor."},
 splash:{name:"Splash",icon:"💥",text:"Hits every ground enemy in a small blast, not just one."},
 chain:{name:"Chain",icon:"⚡",text:"Lightning jumps from enemy to enemy."},
 reach:{name:"Reach",icon:"🏹",text:"These troops can fight fliers too."},
 death:{name:"Death blast",icon:"💀",text:"When your troops fall, they explode and hurt nearby enemies."},
 mana:{name:"Mana",icon:"◆",text:"Earns mana for you to spend on towers and spells."},
 draw:{name:"Draw",icon:"🂠",text:"Puts more spell cards into your hand during battle."},
 shroud:{name:"Shrouded",icon:"👁",text:"Invisible until revealed. Judgment Spires, Hex Sanctums and your troops can spot it."},
 token:{name:"Token",icon:"♟",text:"A creature the spell or commander creates. It fights on the road like a troop."},
 bond:{name:"Guild Bond",icon:"🔗",text:"Two towers of different colors close together form a guild bond. Both get the bonus."},
 veteran:{name:"Veteran",icon:"🎖",text:"Towers earn ranks from kills. Each rank adds damage."},
 storm:{name:"Storm",icon:"🌀",text:"Cast spells back to back to build Storm. Each Storm step makes your next spell stronger."}
};

// Stat chips in the order they are shown. lower:true means a smaller number is better (time between attacks).
const STATS=[
 ["hitDamage","⚔","Damage"],["troopDamage","⚔","Troop dmg"],["attackSeconds","⏱","Hits / s",{rate:true}],["troopHealth","❤","Troop HP"],
 ["troopCapacity","👥","Troops"],["range","◎","Range"],["rallyRange","⚑","Rally"],["targets","🎯","Targets"],
 ["splashRadius","💥","Blast"],["jumpRadius","⚡","Jump"],["heal","✚","Heal"],["ward","✦","Ward"],
 ["manaPerWave","◆","Mana / wave"],["cardsPerPulse","🂠","Cards"],["manaPerDeath","◆","Per death"],
 ["reinforceSeconds","⏱","Respawn",{seconds:true,lower:true}],["pulseSeconds","⏱","Every",{seconds:true,lower:true}],
 ["burnSeconds","🔥","Burn",{seconds:true}],["poisonStacks","🧪","Poison"],["slowSeconds","❄","Frost",{seconds:true}],
 ["rootSeconds","🌿","Root",{seconds:true}],["curseSeconds","☠","Curse",{seconds:true}],["armorPenetration","➹","Pierce",{pct:true}],
 ["smite","✚","Smite"],["deathBlast","💀","Blast"],["innateDeathBlast","💀","Death blast"]
];
const MAX_CHIPS=6;
const round1=v=>Math.round(v*10)/10;
function shown(key,v){const o=STATS.find(s=>s[0]===key)?.[3]||{};if(o.rate)return v>0?round1(1/v):0;return v;}
function fmt(key,v){const o=STATS.find(s=>s[0]===key)?.[3]||{};if(o.rate)return round1(v).toFixed(1);if(o.seconds)return round1(v)+"s";if(o.pct)return Math.round(v)+"%";return Math.round(v).toLocaleString("en-US");}
// [{key,icon,label,value,delta}] for a tower's stats; with `next` (an upgrade preview) each chip carries its change.
export function chipList(now,next=null){
 const out=[];
 for(const [key,icon,label,opts={}] of STATS){
  const a=now?.[key],b=next?.[key];
  if(typeof a!=="number"&&typeof b!=="number")continue;
  const cur=shown(key,a||0),nxt=next?shown(key,b??a??0):cur;
  if(!cur&&!nxt)continue;
  const change=next?round1(nxt-cur):0,better=opts.lower?change<0:change>0;
  out.push({key,icon,label,value:fmt(key,nxt),delta:change?(change>0?"+":"−")+fmt(key,Math.abs(change)):"",better:change?better:null});
 }
 // Upgrades show what improves first.
 if(next)out.sort((x,y)=>(y.delta?1:0)-(x.delta?1:0));
 return out.slice(0,MAX_CHIPS);
}
// Which glossary keywords describe this tower (or its upgrade).
export function towerKeywords(def,stats,targets){
 const k=[],s=stats||{};
 if(def?.kind==="troops")k.push("block");
 if(s.reach)k.push("reach");
 if(targets==="air")k.push("fliers");else if(targets==="ground")k.push("ground");
 if(s.splashRadius)k.push("splash");if(s.jumpRadius)k.push("chain");if(s.burnSeconds)k.push("burn");if(s.poisonStacks)k.push("poison");
 if(s.slowSeconds)k.push("slow");if(s.rootSeconds)k.push("root");if(s.curseSeconds)k.push("curse");if(s.ward)k.push("ward");if(s.armorPenetration)k.push("pierce");
 if(s.innateDeathBlast||s.deathBlast)k.push("death");if(s.manaPerWave||s.manaPerDeath)k.push("mana");if(s.cardsPerPulse)k.push("draw");
 return [...new Set(k)];
}
// Keywords a spell's rules text mentions, for the spell card.
const SPELL_WORDS=[["burn",/\bburn|fire\b|blaze/i],["poison",/poison/i],["slow",/\bfreez|frost|slow/i],["root",/\broot/i],["curse",/curse|hex\b/i],["ward",/\bward|shield/i],["token",/token|summon|create/i],["draw",/\bdraw/i],["mana",/\bgain [^.]*mana|mana\b[^.]*gain/i]];
export function spellKeywords(desc=""){return SPELL_WORDS.filter(([,re])=>re.test(desc)).map(([k])=>k);}
// How to cast, in one short instruction.
export function castHow(target){return target==="tower"?{icon:"🏰",text:"Tap a tower"}:target==="ground"?{icon:"📍",text:"Tap the road"}:{icon:"⚡",text:"Instant: tap Cast"};}
// A tower's battle record, Bloons-style: the three biggest contributions so far.
export function recordLine(t){
 if(!t)return [];
 const r=[["⚔",t.damage,"damage"],["☠",t.kills,"kills"],["◆",t.mana,"mana"],["✚",t.healing,"healed"],["⛨",t.blockTicks?Math.round(t.blockTicks/10):0,"s held"],["🂠",t.draws,"cards"],["♟",t.summons,"troops"]];
 return r.filter(([,v])=>v>0).slice(0,3).map(([icon,v,label])=>({icon,value:v>=10000?round1(v/1000)+"k":Math.round(v).toLocaleString("en-US"),label}));
}

const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;};
// Keyword chips are buttons; tapping one shows its plain-words meaning under the row. One open at a time.
export function paintKeywords(box,keys,open,onToggle){
 box.replaceChildren();box.hidden=!keys.length;
 const row=el("div","kw-row");
 for(const k of keys){const d=KEYWORDS[k];if(!d)continue;const b=el("button","kw-chip");b.type="button";b.dataset.kw=k;b.setAttribute("aria-expanded",String(open===k));b.setAttribute("aria-label",d.name+": "+d.text);b.append(el("span","kw-ico",d.icon),el("span","",d.name));b.addEventListener("click",ev=>{ev.stopPropagation();onToggle(open===k?null:k);});row.append(b);}
 box.append(row);
 if(open&&keys.includes(open))box.append(el("p","kw-text",KEYWORDS[open].text));
}
export function paintChips(box,chips){
 box.replaceChildren();box.hidden=!chips.length;
 for(const c of chips){const d=el("div","stat-chip"+(c.better===true?" up":c.better===false?" down":""));d.title=c.label;d.append(el("span","sc-ico",c.icon),el("strong","sc-val",c.value));if(c.delta)d.append(el("em","sc-delta",c.delta));d.append(el("small","sc-lbl",c.label));box.append(d);}
}
export function paintRecord(box,items){
 box.replaceChildren();box.hidden=!items.length;
 if(!items.length)return;
 box.append(el("span","rec-head","Record"));
 for(const r of items){const s=el("span","rec-item");s.append(el("b","",r.icon+" "+r.value),document.createTextNode(" "+r.label));box.append(s);}
}

// The card parts are added from here, so the shared page markup stays untouched. Returns the elements by name.
export const CARD_PARTS={afterDetails:[["div","towerBonds","tower-bonds"],["div","statChips","stat-chips"],["div","kwChips","kw-chips"],["div","towerRecord","tower-record"],["small","towerTip","tower-tip"]],beforeHint:[["em","cardType","card-type"]],afterHint:[["p","castHow","cast-how"],["div","cardKw","kw-chips"],["small","cardArtist","card-artist"]],beforeHand:[["button","stormChip","storm-chip"]]};
export function mountCardParts(doc=document){
 const out={},make=([tag,id,cls])=>{let e=doc.getElementById(id);if(!e){e=doc.createElement(tag);e.id=id;e.className=cls;e.hidden=true;}out[id]=e;return e;};
 const details=doc.getElementById("details"),hint=doc.getElementById("castHint");
 details?.after(...CARD_PARTS.afterDetails.map(make));hint?.before(...CARD_PARTS.beforeHint.map(make));hint?.after(...CARD_PARTS.afterHint.map(make));doc.getElementById("hand")?.before(...CARD_PARTS.beforeHand.map(make));out.stormChip.type="button";
 return out;
}

// Guild Bonds and Veteran ranks in plain words (13.81).
const BOND_WORD={damage:"damage",speed:"attack speed",range:"range"},TROOP_WORD={damage:"troop damage",speed:"faster respawn",range:"troop health"};
export function bondEffect(stat,troops,pct=.1){return "+"+Math.round((troops&&stat==="range"?pct*1.5:pct)*100)+"% "+(troops?TROOP_WORD:BOND_WORD)[stat];}
// bonds: [{a,b,name,stat}] touching selfId; nameOf(padId) gives the partner tower's name.
export function bondLines(bonds,selfId,nameOf,troops,{preview=false,pct=.1}={}){
 return bonds.map(b=>{const other=b.a===selfId?b.b:b.a;return (preview?"Forms ":"")+b.name+" Bond with "+nameOf(other)+": "+bondEffect(b.stat,troops,pct)+(preview?" for both towers":"");});
}
export function vetLine(kills,{thresholds=[20,60,150],names=["Recruit","Veteran","Elite","Legend"],pct=.08}={}){
 const k=kills||0,r=thresholds.filter(n=>k>=n).length,next=thresholds[r];
 if(!k)return "";
 return (r?names[r]+": +"+Math.round(r*pct*100)+"% damage. ":"")+(next?"Next rank at "+next+" kills ("+k+" now).":"Top rank.");
}
