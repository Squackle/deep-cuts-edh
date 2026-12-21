/* Weekly Rescue commander selection.
 *
 * Code picks the commander and its cards; the AI only explains them.
 *
 * A commander is worth a Rescue when its text reshapes the deck, not just when
 * it has a long list of matching cards. Every candidate is scored on:
 *  - core: cards that only make sense with this commander's themes;
 *  - bent staples: the land, ramp, draw, removal and protection slots most decks
 *    fill with the same generic cards, swapped for themed versions. Reveal lands
 *    in a changeling deck and double-faced cards whose other side is a land are
 *    the textbook cases;
 * plus how specific the themes are, how rarely the commander is played, new
 *    set support, reader nominations and variety against recent weeks.
 *
 * Every card text read here covers both faces of double-faced cards.
 * Sources: Scryfall public card data only. Scryfall's edhrec_rank counts every
 * deck that runs a card (99 included), not decks led by it; it is used only as
 * a light "how often is this played at all" signal and never shown as a deck
 * count. EDHREC's own terms bar automated queries, so no EDHREC data is read.
 */

export const SCRYFALL='https://api.scryfall.com';
export const SITE_ORIGIN='https://deepcutsedh.com';
const HEADERS={'User-Agent':'DeepCutsEDH-WeeklyRescue/2.0 (+https://deepcutsedh.com/rescues)','Accept':'application/json'};
export const ROLE_LABELS={land:'Land',ramp:'Ramp',draw:'Card draw',removal:'Removal',protection:'Protection'};
export const ROLES=Object.keys(ROLE_LABELS);
// Cards played in nearly every deck (Sol Ring, Swords to Plowshares...) are
// staples anyway, so they never count as a themed swap.
export const STAPLE_RANK=400;
const SEARCH_GAP_MS=550; // Scryfall allows 2 searches per second.

const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const lower=s=>String(s||'').toLowerCase();
const escapeRe=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// ---------- card text helpers (both faces) ----------
export function faces(card){
 return Array.isArray(card?.card_faces)&&card.card_faces.length?card.card_faces:[card||{}];
}
const noReminder=s=>String(s||'').replace(/\([^)]*\)/g,' ');
export function oracleText(card){
 const parts=faces(card).map(f=>String(f?.oracle_text||'')).filter(Boolean);
 if(!parts.length&&card?.oracle_text)parts.push(String(card.oracle_text));
 return parts.join('\n');
}
export function typeLine(card){
 return String(card?.type_line||faces(card).map(f=>f?.type_line||'').join(' // '));
}
const isLandType=t=>/\bLand\b/.test(String(t||''));
// A modal double-faced card with one land face and one spell face: it takes a
// land slot and can be cast as the spell when you need it.
export function mdfcSpellFace(card){
 if(card?.layout!=='modal_dfc'||!Array.isArray(card.card_faces)||card.card_faces.length!==2)return null;
 const land=card.card_faces.filter(f=>isLandType(f.type_line));
 if(land.length!==1)return null;
 return card.card_faces.find(f=>!isLandType(f.type_line))||null;
}
export const isMdfcLand=card=>!!mdfcSpellFace(card);
const hasLandFace=card=>faces(card).some(f=>isLandType(f.type_line))||isLandType(card?.type_line);
const isBasic=card=>/\bBasic\b/.test(typeLine(card));
const isCreature=card=>/\bCreature\b/.test(String(faces(card)[0]?.type_line||card?.type_line||''));
export function isCommanderCard(card){
 const front=String(faces(card)[0]?.type_line||card?.type_line||'');
 return (/\bLegendary\b/.test(front)&&/\bCreature\b/.test(front))||/can be your commander/i.test(oracleText(card));
}
export function eligible(card){
 return !!card&&card.lang==='en'&&card.legalities?.commander==='legal'&&Array.isArray(card.games)&&card.games.includes('paper')&&
  Array.isArray(card.color_identity)&&card.color_identity.length<=5&&!!oracleText(card);
}
const subtypes=card=>{
 const out=[];
 for(const f of faces(card)){const t=String(f?.type_line||'');const i=t.indexOf('—');if(i>=0)out.push(...t.slice(i+1).trim().split(/\s+/))}
 return out;
};

// ---------- staple roles ----------
const RAMP=/\badd \{[wubrgcx]|\badd (?:one|two|three|x|that much|an amount of) mana|\badd [^.]*mana of any|\bsearch your library for [^.]*\bland cards?\b[^.]*onto the battlefield|\bput (?:a|up to (?:one|two)) land cards? from your hand onto the battlefield|\bcreate (?:a|an|one|two|three|x) (?:tapped )?treasure/;
const DRAW=/\bdraws? (?:a|an|one|two|three|four|x|that many|seven)\b[^.]*\bcards?\b|\bdraw cards? equal|\binvestigate\b|\bcreate (?:a|an|one|two|x) clue|\blook at the top [^.]*\bput [^.]*into your hand|\bexile the top [^.]*\byou may (?:play|cast)/;
const REMOVAL=/\b(?:destroy|exile) (?:target|each|all|up to (?:one|two|three|x)|another target)\b|\bdeals? (?:\d+|x|that much) damage to (?:target|any target|each (?:creature|opponent|other creature)|up to)|\bdeals damage equal to [^.]* to (?:target|any target|each)|\bfights? (?:target|another target|up to)|\b(?:target|each) (?:player|opponent) sacrifices|\bcounter target (?:spell|creature|noncreature|activated|triggered)|\breturn (?:target|up to one target|each) (?:nonland )?(?:creature|permanent|artifact|enchantment|nonland permanent)s?[^.]* to (?:its|their) owners?'? hands?|\bgets? -\d+\/-\d+|\bgets? -x\/-x/;
const PROTECTION=/\b(?:gains?|gain|have|has|get) (?:hexproof|indestructible|shroud|protection from)|\bphases? out\b|\bcan't be the targets? of|\bcounter target spell that targets|\bregenerate target/;
export function textRole(text){
 const t=lower(noReminder(text));
 if(RAMP.test(t))return 'ramp';
 if(REMOVAL.test(t))return 'removal';
 if(DRAW.test(t))return 'draw';
 if(PROTECTION.test(t))return 'protection';
 return null;
}
// What slot a card takes in a deck. Creatures are core unless they are mana
// creatures, which take a ramp slot.
export function roleOf(card){
 const spell=mdfcSpellFace(card);
 if(spell)return {role:'land',spellRole:textRole(spell.oracle_text)||'spell',spellType:String(spell.type_line||'')};
 if(hasLandFace(card))return {role:'land'};
 const role=textRole(oracleText(card));
 if(isCreature(card))return {role:role==='ramp'?'ramp':'core'};
 return {role:role||'core'};
}

// ---------- catalogs ----------
// Used when Scryfall's catalog endpoints are briefly unavailable.
const FALLBACK_TYPES='Advisor Angel Ape Artificer Assassin Avatar Beast Bird Cat Changeling Cleric Construct Demon Devil Dinosaur Djinn Dog Dragon Drake Druid Dwarf Elemental Elf Faerie Fox Frog Fungus Giant Gnome Goblin Golem Gorgon Hag Halfling Horror Human Hydra Illusion Imp Insect Kithkin Knight Kor Merfolk Minotaur Monk Mouse Mutant Myr Naga Nephilim Ninja Noble Octopus Ogre Ooze Orc Peasant Phoenix Pirate Plant Rabbit Raccoon Rat Rebel Rogue Saproling Satyr Scarecrow Shade Shaman Shapeshifter Skeleton Sliver Snake Soldier Sphinx Spider Spirit Squirrel Thopter Treefolk Troll Unicorn Vampire Vedalken Warlock Warrior Werewolf Wizard Wolf Wurm Zombie'.split(' ');
export const FALLBACK_CATALOGS={creatureTypes:FALLBACK_TYPES,keywords:[],landTypes:['Cave','Desert','Gate','Lair','Locus','Sphere','Town','Urza’s'],artifactTypes:['Clue','Equipment','Food','Treasure','Vehicle','Blood','Map','Powerstone','Gold','Junk','Incubator'],enchantmentTypes:['Aura','Saga','Class','Case','Room','Shrine','Cartouche','Background','Role','Curse','Rune','Shard'],spellTypes:['Adventure','Arcane','Lesson','Trap','Omen']};
const CATALOG_PATHS={creatureTypes:'creature-types',abilities:'keyword-abilities',actions:'keyword-actions',landTypes:'land-types',artifactTypes:'artifact-types',enchantmentTypes:'enchantment-types',spellTypes:'spell-types'};
export async function loadCatalogs(fetchJson,kv){
 const key='catalogs:v1';
 if(kv)try{const raw=await kv.get(key);if(raw){const c=JSON.parse(raw);if(c?.savedAt&&Date.now()-Date.parse(c.savedAt)<7*864e5)return c}}catch{}
 const out={...FALLBACK_CATALOGS};
 try{
  let got=0;
  for(const [name,path] of Object.entries(CATALOG_PATHS)){
   try{const data=await fetchJson(SCRYFALL+'/catalog/'+path);if(Array.isArray(data?.data)&&data.data.length){out[name]=data.data;got++}}catch{}
   await sleep(120);
  }
  if(got<3)return out;
  out.keywords=[...new Set([...(out.abilities||[]),...(out.actions||[])])];
  out.savedAt=new Date().toISOString();
  if(kv)try{await kv.put(key,JSON.stringify(out))}catch{}
 }catch{/* fall back to the built-in lists */}
 return out;
}

// ---------- themes ----------
const IRREGULAR={Elf:'Elves',Dwarf:'Dwarves',Wolf:'Wolves',Werewolf:'Werewolves',Mouse:'Mice',Ox:'Oxen',Fungus:'Fungi',Thief:'Thieves',Faerie:'Faeries',Merfolk:'Merfolk',Kithkin:'Kithkin',Treefolk:'Treefolk',Kor:'Kor',Sheep:'Sheep',Moonfolk:'Moonfolk',Leech:'Leeches',Fish:'Fish',Elk:'Elk',Plant:'Plants',Sphinx:'Sphinxes',Fox:'Foxes',Phoenix:'Phoenixes',Lich:'Liches',Witch:'Witches',Dryad:'Dryads',Fractal:'Fractals'};
export const pluralType=t=>IRREGULAR[t]||(/(?:s|x|ch|sh)$/.test(t)?t+'es':/[^aeiou]y$/.test(t)?t.slice(0,-1)+'ies':t+'s');
// Class and job types describe half of Magic. Typal decks around one of these
// rarely bend the 99, so only race-like types count as "own type" typal.
const CLASS_TYPES=new Set('Advisor Ally Archer Artificer Assassin Bard Berserker Citizen Cleric Coward Detective Druid Employee Knight Mercenary Monk Noble Ninja Peasant Pilot Performer Pirate Rebel Rogue Samurai Scout Shaman Soldier Survivor Warlock Warrior Wizard Human God Child Wall'.split(' '));
// Keywords that are everywhere, or that every deck does anyway.
const COMMON_KEYWORDS=new Set([...'activate attach cast counter create destroy discard double exchange exile fight play reveal sacrifice search shuffle tap untap transform convert flying first strike double strike deathtouch defender flash haste hexproof indestructible lifelink menace reach trample vigilance ward protection enchant equip landfall mill scry vote meld assemble partner companion choose time travel open an attraction roll to visit'.split(' '),'partner with','friends forever','choose a background','doctor\'s companion','more than meets the eye','living weapon','for mirrodin!','backup','food','treasure','clue','blood','map']);

const q=s=>`"${String(s).replace(/"/g,'')}"`;
const has=(card,re)=>re.test(lower(noReminder(oracleText(card))));
const hasType=(card,type)=>new RegExp('\\b'+escapeRe(type)+'\\b','i').test(typeLine(card));
const keywords=card=>(Array.isArray(card?.keywords)?card.keywords:[]).map(lower);
const isChangeling=card=>keywords(card).includes('changeling')||/\bchangeling\b/i.test(oracleText(card));
// Does the card name this creature type anywhere (type line, text, or by being
// a changeling, which is every creature type)?
function typalTest(type){
 const words=[...new Set([type,pluralType(type)])].map(escapeRe).join('|');
 const re=new RegExp('\\b(?:'+words+')\\b','i');
 return card=>isChangeling(card)||hasType(card,type)||re.test(noReminder(oracleText(card)));
}
const typalQuery=type=>{const p=pluralType(type);return `(t:${q(type)} or o:${q(type)}${p!==type?` or o:${q(p)}`:''} or kw:changeling)`};

// Rule table: each rule reads the commander's own text (both faces, name and
// reminder text removed) and yields a theme with a Scryfall query fragment and
// a matching local test, so code can sort found cards into roles.
const RULES=[
 {id:'counters-plus',label:'+1/+1 counters',weight:0.8,detect:/\+1\/\+1 counters?/,query:'(o:"+1/+1 counter" or o:proliferate)',test:/\+1\/\+1 counter|\bproliferate\b/},
 {id:'counters-minus',label:'-1/-1 counters',weight:0.9,detect:/-1\/-1 counters?/,query:'(o:"-1/-1 counter" or o:proliferate or kw:wither)',test:/-1\/-1 counter|\bproliferate\b|\bwither\b/},
 {id:'graveyard',label:'Graveyard value',weight:0.75,detect:/\bgraveyards?\b|\bmill\b|\bsurveil\b/,query:'(o:"from your graveyard" or o:"in your graveyard" or o:mill or o:surveil or kw:flashback or kw:unearth or kw:escape)',test:/from your graveyard|in your graveyard|\bmill|\bsurveil|\bflashback\b|\bunearth\b|\bescape\b/},
 {id:'sacrifice',label:'Sacrifice and death',weight:0.7,detect:/\bsacrifices? (?:a|an|another|one or more|x|two)\b|\bdies\b|\bdie this turn\b/,query:'(o:"sacrifice a" or o:"sacrifice another" or o:"creature you control dies" or o:"another creature dies")',test:/sacrifice (?:a|another)\b|creature you control dies|another creature dies/},
 {id:'spells',label:'Instants and sorceries',weight:0.75,detect:/instant or sorcery|instant and sorcery|noncreature spells?|\bprowess\b|\bmagecraft\b/,query:'(o:"instant or sorcery" or o:"noncreature spell" or kw:prowess or kw:magecraft)',test:/instant or sorcery|noncreature spell|\bprowess\b|\bmagecraft\b/},
 {id:'lands',label:'Lands matter',weight:0.8,detect:/\blandfall\b|\blands? (?:you control )?enters?\b|\bplay an additional land\b|\bland cards?\b|\blands you control\b|\bsacrifice a land\b/,query:'(kw:landfall or o:"land enters" or o:"lands enter" or o:"additional land" or o:"lands you control" or o:"land card")',test:/\blandfall\b|\blands? enters?\b|additional land|lands you control|land card/},
 {id:'bounce',label:'Return your own permanents',weight:0.85,detect:/to (?:its owner's|your|their owners') hands?\b|\binto your hand from the battlefield\b|\bninjutsu\b/,query:'(o:"to its owner\'s hand" or kw:ninjutsu or o:"return a creature you control")',test:/to its owner's hand|\bninjutsu\b|return a creature you control/},
 {id:'blink',label:'Enter and blink',weight:0.75,detect:/\bwhenever (?:another |a )?(?:nontoken )?(?:creature|permanent)s?[^.]* enters\b|\bexile [^.]*\breturn [^.]*to the battlefield\b|\bleaves the battlefield\b/,query:'((o:exile o:"to the battlefield under") or o:"enters or leaves")',test:/exile[^.]*to the battlefield under|enters or leaves/},
 {id:'tokens',label:'Tokens',weight:0.5,detect:/\bcreate[^.]*\btokens?\b|\btokens? you control\b|\bnontoken\b/,query:'(o:"create" o:"token")',test:/\bcreate\b[^.]*\btoken/},
 {id:'artifacts',label:'Artifacts',weight:0.45,detect:/\bartifacts?\b/,query:'(t:artifact or o:artifact)',test:card=>/\bArtifact\b/.test(typeLine(card))||has(card,/\bartifacts?\b/)},
 {id:'equipment',label:'Equipment',weight:0.75,detect:/\bequipment\b|\bequipped\b|\bequip\b/,query:'(t:equipment or o:equipment or o:equipped)',test:card=>hasType(card,'Equipment')||has(card,/\bequipment\b|\bequipped\b/)},
 {id:'vehicles',label:'Vehicles',weight:0.85,detect:/\bvehicles?\b|\bcrew\b/,query:'(t:vehicle or o:crew or o:vehicle)',test:card=>hasType(card,'Vehicle')||has(card,/\bcrew\b|\bvehicle/)},
 {id:'enchantments',label:'Enchantments',weight:0.5,detect:/\benchantments?\b/,query:'(t:enchantment or o:enchantment)',test:card=>/\bEnchantment\b/.test(typeLine(card))||has(card,/\benchantments?\b/)},
 {id:'auras',label:'Auras',weight:0.75,detect:/\bauras?\b|\benchanted creature\b/,query:'(t:aura or o:aura)',test:card=>hasType(card,'Aura')||has(card,/\bauras?\b/)},
 {id:'lifegain',label:'Life gain',weight:0.7,detect:/\bgains? (?:\d+ |x |that much )?life\b|\byou gain life\b|\blifelink\b/,query:'(o:"you gain" or o:"gain life" or o:"gains life" or kw:lifelink)',test:/you gain|gain life|gains life|\blifelink\b/},
 {id:'drain',label:'Drain opponents',weight:0.65,detect:/\b(?:each opponent|target player|target opponent|that player) loses (?:\d+|x|that much|life)/,query:'(o:"each opponent loses" or o:"target opponent loses")',test:/each opponent loses|target opponent loses/},
 {id:'discard',label:'Discard',weight:0.7,detect:/\bdiscards?\b/,query:'(o:discard or kw:madness)',test:/\bdiscards?\b|\bmadness\b/},
 {id:'draw-matters',label:'Drawing extra cards',weight:0.6,detect:/\bwhenever you draw\b|\bsecond card\b|\bdraws? (?:two|three) or more\b/,query:'(o:"draw two cards" or o:"draw three cards" or o:"each player draws")',test:/draw two cards|draw three cards|each player draws/},
 {id:'big-power',label:'Big creatures',weight:0.65,detect:/\bpower (?:\d+) or greater\b|\bgreatest power\b|\btotal power\b/,query:'pow>=4',test:card=>Number(faces(card)[0]?.power??card?.power)>=4},
 {id:'toughness',label:'Toughness and walls',weight:0.85,detect:/\btoughness rather than\b|\btoughness greater than its power\b|\bdefender\b/,query:'(kw:defender or o:"toughness rather than its power" or tou>pow)',test:card=>keywords(card).includes('defender')||has(card,/toughness rather than/)||Number(card?.toughness)>Number(card?.power)},
 {id:'x-spells',label:'X spells',weight:0.8,detect:/\{x\}|\bx spells?\b|\bvalue of x\b/,query:'(o:"{X}" or m:{X})',test:card=>/\{X\}/.test(oracleText(card))||/\{X\}/.test(String(card?.mana_cost||faces(card).map(f=>f.mana_cost).join('')))},
 {id:'colorless',label:'Colorless spells',weight:0.75,detect:/\bcolorless (?:spells?|creatures?|permanents?|mana)\b|\{c\}/,query:'(o:"{C}" or t:eldrazi or o:"colorless spell")',test:card=>/\{C\}|colorless spell/.test(oracleText(card))||hasType(card,'Eldrazi')},
 {id:'snow',label:'Snow',weight:0.95,detect:/\bsnow\b/,query:'(t:snow or o:snow)',test:card=>/\bSnow\b/.test(typeLine(card))||has(card,/\bsnow\b/)},
 {id:'energy',label:'Energy',weight:0.95,detect:/\{e\}|\benergy\b/,query:'o:"{E}"',test:card=>/\{E\}/.test(oracleText(card))},
 {id:'dice',label:'Dice rolling',weight:0.95,detect:/\broll(?:s)? (?:a|one or more|two)? ?(?:d\d+|dice|die)\b|\bd20\b/,query:'(o:"roll a" or o:"d20" or o:"roll one or more")',test:/roll a\b|\bd20\b|roll one or more/},
 {id:'coins',label:'Coin flips',weight:0.95,detect:/\bflips? (?:a|one or more) coins?\b/,query:'o:"flip a coin"',test:/flip a coin/},
 {id:'goad',label:'Forced combat',weight:0.9,detect:/\bgoad|\battacks each combat if able\b/,query:'(o:goad or o:"attacks each combat if able")',test:/\bgoad|attacks each combat if able/},
 {id:'poison',label:'Poison and proliferate',weight:0.9,detect:/\bpoison\b|\btoxic\b|\binfect\b|\bproliferate\b/,query:'(o:poison or kw:toxic or kw:infect or o:proliferate)',test:/\bpoison|\btoxic\b|\binfect\b|\bproliferate\b/},
 {id:'legendary',label:'Legends and history',weight:0.6,detect:/\blegendary\b|\bhistoric\b/,query:'(t:legendary or o:historic)',test:card=>/\bLegendary\b/.test(typeLine(card))||has(card,/\bhistoric\b/)},
 {id:'copy',label:'Copies',weight:0.6,detect:/\bcop(?:y|ies)\b/,query:'o:copy',test:/\bcop(?:y|ies)\b/},
 {id:'exile-cast',label:'Casting from exile',weight:0.7,detect:/\b(?:play|cast)[^.]* from exile\b|\bforetell\b|\bplot\b/,query:'((o:"exile the top" o:"you may play") or kw:foretell or kw:plot or (o:cast o:"from exile"))',test:/exile the top[^.]*you may play|\bforetell\b|\bplot\b|from exile/},
 {id:'extra-combat',label:'Extra combats',weight:0.9,detect:/\badditional combat\b/,query:'o:"additional combat"',test:/additional combat/},
 {id:'flash',label:"Opponents' turns",weight:0.6,detect:/\bduring (?:an|each) opponent's turn\b|\bflash\b/,query:'kw:flash',test:card=>keywords(card).includes('flash')},
 {id:'untap',label:'Tap and untap',weight:0.6,detect:/\buntap (?:target|all|each|another)\b|\bbecomes tapped\b/,query:'(o:"untap target" or o:"untap all" or o:"untap another")',test:/untap target|untap all|untap another/},
 {id:'face-down',label:'Face-down creatures',weight:0.9,detect:/\bface[- ]down\b|\bmorph\b|\bmanifest\b|\bdisguise\b|\bcloak\b/,query:'(kw:morph or kw:megamorph or kw:disguise or o:manifest or o:cloak or o:"face-down")',test:/\bmorph\b|\bmegamorph\b|\bdisguise\b|\bmanifest\b|\bcloak\b|face-down/},
 {id:'theft',label:"Using opponents' cards",weight:0.8,detect:/\bgain control\b|\byou don't own\b|\ban opponent owns\b|\bopponents? (?:library|libraries|graveyards?)\b/,query:'(o:"gain control" or o:"you don\'t own" or o:"an opponent owns")',test:/gain control|you don't own|an opponent owns/},
 {id:'library-top',label:'Top of the library',weight:0.6,detect:/\btop (?:card )?of your library\b/,query:'(o:"top of your library" or o:"top card of your library")',test:/top of your library|top card of your library/},
 {id:'hand-size',label:'Big hand',weight:0.7,detect:/\bmaximum hand size\b|\bcards in (?:your )?hand\b/,query:'(o:"maximum hand size" or o:"cards in your hand")',test:/maximum hand size|cards in your hand/},
 {id:'any-type',label:'Chosen creature type',weight:0.9,detect:/\bchosen (?:creature )?type\b|\bcreature type of your choice\b|\bshare a creature type\b|\bchoose a creature type\b/,query:'(kw:changeling or o:"creature type")',test:card=>isChangeling(card)||has(card,/creature type/),typalBridge:true},
 {id:'targets',label:'Targeting your own creatures',weight:0.85,detect:/\bheroic\b|\bbecomes the target of (?:a|an) (?:spell|aura|instant)|\btargets? (?:a|another) creature you control\b/,query:'(kw:heroic or o:"target creature you control" or t:aura)',test:card=>keywords(card).includes('heroic')||hasType(card,'Aura')||has(card,/target creature you control/)},
 {id:'monarch',label:'Monarch and initiative',weight:0.9,detect:/\bmonarch\b|\binitiative\b/,query:'(o:monarch or o:initiative)',test:/\bmonarch\b|\binitiative\b/},
 {id:'dungeon',label:'Dungeons',weight:0.9,detect:/\bventure\b|\bdungeon\b/,query:'(o:venture or o:dungeon)',test:/\bventure\b|\bdungeon\b/}
];
const ruleTest=rule=>typeof rule.test==='function'?rule.test:(card=>has(card,rule.test));

// The commander's own text with its name removed, so "Merfolk Lord, Something"
// does not read as a Merfolk payoff.
function commanderTextFor(card){
 let text=noReminder(oracleText(card));
 // Its own keyword phrases ("More Than Meets the Eye", "Partner with X") are not themes or types.
 for(const kw of Array.isArray(card?.keywords)?card.keywords:[])if(COMMON_KEYWORDS.has(lower(kw)))text=text.replace(new RegExp('\\b'+escapeRe(kw)+'\\b[^\\n]*','gi'),' ');
 const names=[card?.name,...faces(card).map(f=>f?.name)].filter(Boolean);
 for(const n of names){for(const part of [n,String(n).split(',')[0]])if(part&&part.length>2)text=text.split(part).join('CARDNAME')}
 return text;
}
export function detectThemes(commander,catalogs=FALLBACK_CATALOGS){
 const text=commanderTextFor(commander),low=lower(text);
 const themes=[];const at=re=>{const m=low.search(re);return m<0?1e9:m};
 for(const rule of RULES){if(rule.detect.test(low))themes.push({id:rule.id,label:rule.label,kind:'mechanic',weight:rule.weight,query:rule.query,test:ruleTest(rule),typalBridge:!!rule.typalBridge,at:at(rule.detect)})}
 // Creature types the text names (Merfolk, Elves, Zombies...).
 const types=new Set(catalogs.creatureTypes||FALLBACK_TYPES);
 const mentioned=new Map();
 for(const m of text.matchAll(/\b[A-Z][a-z'’-]+\b/g)){
  const w=m[0];let type=types.has(w)?w:null;
  if(!type)for(const t of types){if(pluralType(t)===w){type=t;break}}
  if(type&&!mentioned.has(type))mentioned.set(type,m.index);
 }
 for(const [type,index] of mentioned)themes.push({id:'typal-'+lower(type),label:type+' typal',kind:'typal',type,weight:1,query:typalQuery(type),test:typalTest(type),typalBridge:true,at:index});
 // Its own creature type, when that type is a race rather than a job: few such
 // cards exist, so changelings fill the deck (Nephilim, Treefolk...).
 if(isCreature(commander))for(const type of subtypes(commander).filter(t=>types.has(t)&&!CLASS_TYPES.has(t)&&!mentioned.has(t)).slice(0,1)){
  themes.push({id:'typal-'+lower(type),label:type+' typal',kind:'own-typal',type,weight:0.6,query:typalQuery(type),test:typalTest(type),typalBridge:true,at:5e8});
 }
 // Artifact, enchantment, land and spell subtypes (Saga, Room, Desert, Food...).
 const sub=[...(catalogs.artifactTypes||[]),...(catalogs.enchantmentTypes||[]),...(catalogs.landTypes||[]).filter(t=>!['Plains','Island','Swamp','Mountain','Forest'].includes(t)),...(catalogs.spellTypes||[])];
 for(const type of new Set(sub)){
  if(['Equipment','Vehicle','Aura'].includes(type))continue;
  const re=new RegExp('\\b'+escapeRe(type)+'s?\\b');
  const m=text.search(re);if(m<0)continue;
  themes.push({id:'sub-'+lower(type),label:type+' cards',kind:'subtype',weight:0.9,query:`(t:${q(type)} or o:${q(type)})`,test:card=>hasType(card,type)||re.test(oracleText(card)),at:m});
 }
 // Named counters (oil, shield, lore, time...).
 for(const m of low.matchAll(/\b([a-z]+) counters?\b/g)){
  const w=m[1];if(['a','the','those','that','of','x','its','two','three','one','more','each','loyalty','any','no','additional','another','many','all','five','four','six','seven'].includes(w))continue;
  const id='counter-'+w;if(themes.some(t=>t.id===id))continue;
  themes.push({id,label:w[0].toUpperCase()+w.slice(1)+' counters',kind:'mechanic',weight:0.9,query:`(o:${q(w+' counter')} or o:proliferate)`,test:card=>has(card,new RegExp('\\b'+escapeRe(w)+' counter|\\bproliferate\\b')),at:m.index});
 }
 // Mechanics the text names (ninjutsu, investigate, connive...).
 for(const kw of catalogs.keywords||[]){
  const k=lower(kw);if(k.length<4||COMMON_KEYWORDS.has(k)||themes.some(t=>t.id==='kw-'+k||t.id==='sub-'+k||t.query.includes(k)))continue;
  const re=new RegExp('\\b'+escapeRe(k)+'(?:s|ed|ing)?\\b');const m=low.search(re);if(m<0)continue;
  themes.push({id:'kw-'+k,label:kw[0].toUpperCase()+kw.slice(1),kind:'mechanic',weight:0.9,query:`(kw:${q(k)} or o:${q(k)})`,test:card=>keywords(card).includes(k)||has(card,re),at:m});
 }
 // Keywords it rewards on other creatures ("creatures you control with flying").
 for(const kw of ['flying','deathtouch','lifelink','trample','haste','menace','vigilance','first strike','double strike','reach','hexproof','indestructible','defender']){
  const re=new RegExp('\\b(?:with|have|has|gain|gains|without) '+kw+'\\b');const m=low.search(re);if(m<0)continue;
  themes.push({id:'kw-'+kw.replace(' ','-'),label:kw[0].toUpperCase()+kw.slice(1),kind:'keyword',weight:0.6,query:`kw:${q(kw)}`,test:card=>keywords(card).includes(kw),at:m});
 }
 // Strongest and most specific first; earlier mention breaks ties.
 const seen=new Set();
 return themes.filter(t=>!seen.has(t.id)&&seen.add(t.id)).sort((a,b)=>b.weight-a.weight||a.at-b.at).slice(0,3);
}

// ---------- package query and scoring ----------
const identity=card=>(card?.color_identity||[]).map(lower).join('')||'c';
export function packageQuery(commander,themes){
 const parts=themes.map(t=>t.query);
 if(themes.some(t=>t.typalBridge))parts.push('(t:land (o:"creature type" or o:"reveal a"))');
 parts.push('(is:mdfc t:land)');
 return `(${parts.join(' or ')}) id<=${identity(commander)} legal:commander game:paper -t:basic`;
}
// Type-caring lands ("reveal a Merfolk card", "choose a creature type") work in
// any typal deck once enough changelings count as every type.
const TYPE_LAND=/creature type|reveal an? [a-z]+ card/i;
export function classify(cards,commander,themes,{newSince=null}={}){
 const entries=[];const lands=themes.some(t=>t.id==='lands');const spells=themes.some(t=>t.id==='spells');
 let changelings=0;
 for(const card of cards){
  if(!card||!eligible(card)||card.name===commander.name||isBasic(card))continue;
  if(!(card.color_identity||[]).every(c=>(commander.color_identity||[]).includes(c)))continue;
  const info=roleOf(card);const matched=[];
  for(const t of themes){
   if(info.spellRole){
    // A land that is also a spell: judge it by its spell face.
    const spell=mdfcSpellFace(card);
    if(t.test({...spell,keywords:card.keywords,type_line:spell.type_line,card_faces:undefined})||(t.id==='spells'&&/\b(?:Instant|Sorcery)\b/.test(info.spellType)))matched.push(t.id);
   }else if(t.test(card))matched.push(t.id);
  }
  // A land with a spell on its other face counts when that spell fits a
  // theme, or when the commander cares about lands or spells themselves.
  if(info.spellRole&&!matched.length){if(lands)matched.push('lands');else if(spells)matched.push('spells');else continue}
  const typeLand=info.role==='land'&&!info.spellRole&&TYPE_LAND.test(oracleText(card));
  if(!matched.length&&!typeLand)continue;
  if(isChangeling(card))changelings++;
  // Only specific themes make a staple slot a real swap. A land that only
  // "counts" because the commander likes lands is just a land.
  const strongThemes=matched.filter(id=>{const t=themes.find(x=>x.id===id);return t&&t.weight>=0.6&&!(id==='lands'&&info.role==='land'&&!info.spellRole)});
  const rank=Number.isInteger(card.edhrec_rank)?card.edhrec_rank:null;
  const released=String(card.released_at||'');
  entries.push({card,name:card.name,role:info.role,spellRole:info.spellRole||null,themes:matched,strong:strongThemes.length>0,typeLand,rank,
   staple:rank!==null&&rank<=STAPLE_RANK,isNew:!!newSince&&released>=newSince&&card.reprint===false,
   price:Number.isFinite(Number(card.prices?.usd))?Number(card.prices.usd):null});
 }
 // Type-caring lands only bend when the deck really can reveal any type.
 const bridge=themes.some(t=>t.typalBridge)&&changelings>=6;
 return entries.filter(e=>e.themes.length||(e.typeLand&&bridge)).map(e=>({...e,bridge:e.typeLand&&!e.themes.length,strong:e.strong||(e.typeLand&&bridge)}))
  // A land matched only by "lands matter" is neither core nor a swap.
  .filter(e=>!(e.role==='land'&&!e.strong&&!e.spellRole));
}
const WEIGHTS={land:3,removal:2,ramp:1.5,draw:1.5,protection:1};
const CAPS={land:5,removal:5,ramp:5,draw:5,protection:3};
export function scorePackage({commander,themes,entries,total,votes=0,recent=[],learned=null}){
 const core=entries.filter(e=>e.role==='core');
 const bent=entries.filter(e=>e.role!=='core'&&!e.staple&&e.strong);
 const byRole=Object.fromEntries(ROLES.map(r=>[r,bent.filter(e=>e.role===r).length]));
 const bentRaw=ROLES.reduce((s,r)=>s+Math.min(byRole[r],CAPS[r])*WEIGHTS[r],0);
 const breadth=ROLES.filter(r=>byRole[r]>=2).length;
 const bentNorm=(bentRaw+breadth*2)/(43+10);
 const depth=Math.min(core.length,25)/25;
 const specificity=total<=300?1:Math.max(0.35,Math.pow(300/total,0.35));
 const used=themes.filter(t=>entries.some(e=>e.themes.includes(t.id)));
 const themeWeight=used.length?used.reduce((s,t)=>s+t.weight,0)/used.length:0;
 const rank=Number.isInteger(commander.edhrec_rank)?commander.edhrec_rank:null;
 const obscurity=rank===null?0.5:Math.min(1,Math.max(0,(Math.log10(rank)-2.3)/2.1));
 const newSupport=Math.min(entries.filter(e=>e.isNew).length,6)/6;
 const nomination=votes>0?Math.min(1,0.3+votes/10):0;
 const reasons=[];
 if(core.length<12)reasons.push('core under 12 cards');
 if(core.length+bent.length<18)reasons.push('package under 18 cards');
 if(!used.length)reasons.push('no theme matched any card');
 let variety=1;const id=identity(commander);
 for(const r of recent){
  if(r.name===commander.name)reasons.push('already published');
  if(r.identity===id)variety*=0.7;
  if(Array.isArray(r.themeIds)&&used.some(t=>r.themeIds.includes(t.id)))variety*=0.6;
 }
 const learnedX=learnedMultiplier(used,learned);
 const base=0.25*depth+0.45*bentNorm*themeWeight+0.10*specificity+0.08*obscurity+0.07*newSupport+0.05*nomination;
 const score=Math.round(1000*base*variety*learnedX)/10;
 return {score,passed:!reasons.length,reasons,signals:{core:core.length,bent:byRole,bentTotal:bent.length,total,specificity:+specificity.toFixed(2),themeWeight:+themeWeight.toFixed(2),obscurity:+obscurity.toFixed(2),newCards:entries.filter(e=>e.isNew).length,votes,variety:+variety.toFixed(2),learned:+learnedX.toFixed(3)},themes:used.map(t=>({id:t.id,label:t.label,kind:t.kind}))};
}

// ---------- learning from reads, shares and Moxgate clicks ----------
// signals: [{date,read,share,moxgate}] from the site's anonymous counts.
// reports: [{date,themes:[{id,kind}]}] for past Rescues.
// Each report's engagement is compared with the median; themes and theme
// kinds that drew more than usual nudge similar picks up a little (at most
// 10% either way), so the package check still decides.
export function engagementWeights(signals,reports){
 const usable=[];
 for(const s of Array.isArray(signals)?signals:[]){
  const read=Number(s?.read)||0;if(read<15)continue;
  const rep=(reports||[]).find(r=>r.date===s.date);if(!rep||!rep.themes?.length)continue;
  usable.push({e:read+3*(Number(s.share)||0)+5*(Number(s.moxgate)||0),themes:rep.themes});
 }
 if(usable.length<4)return null;
 const sorted=usable.map(x=>x.e).sort((a,b)=>a-b);const median=Math.max(1,sorted[Math.floor(sorted.length/2)]);
 const byId=new Map(),byKind=new Map();const add=(m,k,v)=>{if(!k)return;const a=m.get(k)||[];a.push(v);m.set(k,a)};
 for(const x of usable){const v=Math.max(-2,Math.min(2,Math.log2(Math.max(1,x.e)/median)));for(const t of x.themes){add(byId,t.id,v);add(byKind,t.kind,v)}}
 const avg=m=>new Map([...m].map(([k,a])=>[k,{n:a.length,v:a.reduce((s,y)=>s+y,0)/a.length}]));
 return {byId:avg(byId),byKind:avg(byKind),reports:usable.length,median};
}
export function learnedMultiplier(themes,weights){
 if(!weights||!themes?.length)return 1;
 const vals=themes.map(t=>{const i=weights.byId.get(t.id);if(i&&i.n>=2)return i.v;const k=weights.byKind.get(t.kind);return k&&k.n>=2?k.v:0});
 const m=vals.reduce((s,x)=>s+x,0)/vals.length;
 return Math.max(0.9,Math.min(1.1,1+0.05*m));
}
// Themes of a past report: stored with v3 reports, derived from the stored
// Oracle text for older ones.
export function reportThemes(article,catalogs=FALLBACK_CATALOGS){
 const stored=article?.selection?.themes;
 if(Array.isArray(stored)&&stored.length&&stored.every(t=>t?.id&&t?.kind))return stored.map(t=>({id:t.id,kind:t.kind}));
 const c=article?.commander;if(!c?.oracle)return [];
 return detectThemes({name:c.name,oracle_text:c.oracle,type_line:'Legendary Creature'},catalogs).map(t=>({id:t.id,kind:t.kind}));
}

// ---------- the report's package ----------
const mini=(e,limit=420)=>({name:e.name,role:e.role,spellRole:e.spellRole,type:typeLine(e.card).slice(0,120),oracle:oracleText(e.card).replace(/\s+/g,' ').slice(0,limit),url:scryfallUrl(e.card),price:e.price,themes:e.themes});
export function scryfallUrl(card){try{const u=new URL(String(card?.scryfall_uri||''));if(u.hostname!=='scryfall.com')return null;u.searchParams.delete('utm_source');return u.href}catch{return null}}
export function buildPackage(entries,themes){
 const order=new Map(themes.map((t,i)=>[t.id,i]));
 const firstTheme=e=>Math.min(...e.themes.map(id=>order.get(id)??9),9);
 const byFit=(a,b)=>b.themes.length-a.themes.length||firstTheme(a)-firstTheme(b)||(a.rank??1e6)-(b.rank??1e6);
 const core=entries.filter(e=>e.role==='core').sort(byFit).slice(0,22);
 const perRole={};const bent=[];
 // Within a role, the surprising swaps lead: reveal lands that changelings
 // unlock, then two-faced lands whose spell side fits a theme.
 const distinct=e=>(e.bridge?2:0)+(e.spellRole&&e.themes.some(t=>t!=='lands'&&t!=='spells')?1:0);
 for(const e of entries.filter(e=>e.role!=='core'&&!e.staple&&e.strong).sort((a,b)=>ROLES.indexOf(a.role)-ROLES.indexOf(b.role)||distinct(b)-distinct(a)||byFit(a,b))){
  perRole[e.role]=(perRole[e.role]||0)+1;if(perRole[e.role]<=3&&bent.length<10)bent.push(e);
 }
 const priced=[...core,...bent].filter(e=>e.price!==null);
 const usd=Math.round(priced.reduce((s,e)=>s+e.price,0));
 const count=core.length+bent.length;
 return {core:core.map(e=>mini(e)),bentStaples:bent.map(e=>mini(e)),
  fillNote:`That's ${count} of the 99. Fill the other ${99-count} with your usual lands, ramp, card draw and removal.`,
  cost:{usd,priced:priced.length,total:count}};
}
// Plain fallback note for a bent staple when the AI's note is missing or weak.
export function bentNote(staple,themes){
 const labels=themes.filter(t=>(staple.themes||[]).includes(t.id)).map(t=>t.label);
 const works=labels.length?`it also works with ${labels.join(' and ')}`:'changelings let it reveal any creature type';
 const face={removal:'removal',protection:'protection',draw:'card draw',ramp:'ramp'}[staple.spellRole];
 if(staple.spellRole)return `Takes a land slot, and its other face is ${face||'a spell'} when you need it${labels.length?'; '+works:''}.`;
 return `${ROLE_LABELS[staple.role]||'A staple'} slot, but ${works}.`;
}

// ---------- candidate pool ----------
export const numericHash=s=>{let n=2166136261;for(const c of String(s)){n^=c.charCodeAt(0);n=Math.imul(n,16777619)}return n>>>0};
// Scryfall pages of commanders ordered by card-use rank (175 per page). Deeper
// pages are less played. Rotates weekly so different bands come up.
export const rankPages=date=>{const w=Math.floor(Date.parse(date+'T00:00:00Z')/604800000);return [[3,7,12],[4,9,14],[5,10,16],[2,8,13]][w%4]};
export const deeperPages=date=>rankPages(date).map(p=>p+5).slice(0,2);
export function makeSearch(fetchJson){
 let last=0;
 return async function search(query,{order='edhrec',dir='asc',page=1}={}){
  const wait=last+SEARCH_GAP_MS-Date.now();if(wait>0)await sleep(wait);last=Date.now();
  const u=new URL(SCRYFALL+'/cards/search');
  u.searchParams.set('q',query);u.searchParams.set('order',order);u.searchParams.set('dir',dir);u.searchParams.set('unique','cards');u.searchParams.set('page',String(page));
  const data=await fetchJson(u.href,{allow404:true});
  return {cards:Array.isArray(data?.data)?data.data:[],total:Number.isFinite(data?.total_cards)?data.total_cards:0};
 };
}
const COMMANDER_QUERY='is:commander legal:commander game:paper';
function pickFrom(pool,count,seed,exclude){
 const ok=pool.filter(c=>eligible(c)&&isCommanderCard(c)&&oracleText(c).length>=65&&!exclude.has(c.name));
 const out=[];if(!ok.length)return out;
 const start=numericHash(seed)%ok.length;
 for(let j=0;j<ok.length&&out.length<count;j++){const c=ok[(start+j)%ok.length];if(!out.some(x=>x.name===c.name))out.push(c)}
 return out;
}
export async function rankBandCandidates(search,date,exclude,pages=rankPages(date),each=3){
 const out=[];
 for(const page of pages){
  const {cards}=await search(COMMANDER_QUERY,{page});
  for(const c of pickFrom(cards,each,date+':'+page,new Set([...exclude,...out.map(x=>x.name)])))out.push({card:c,source:'rank-band',page});
 }
 return out;
}
// Reader nominations from the public nominations board (approved only).
export async function nominationCandidates(fetchJson,exclude,limit=3){
 let list=[];
 try{const data=await fetchJson(SITE_ORIGIN+'/api/nominations');list=Array.isArray(data?.candidates)?data.candidates:[]}catch{return []}
 const wanted=list.filter(x=>typeof x?.name==='string'&&x.name.length<=100&&!exclude.has(x.name)).sort((a,b)=>(Number(b.votes)||0)-(Number(a.votes)||0)).slice(0,limit);
 if(!wanted.length)return [];
 let found=[];
 try{
  const data=await fetchJson(SCRYFALL+'/cards/collection',{method:'POST',body:JSON.stringify({identifiers:wanted.map(x=>({name:x.name}))})});
  found=Array.isArray(data?.data)?data.data:[];
 }catch{return []}
 return found.filter(c=>eligible(c)&&isCommanderCard(c)&&!exclude.has(c.name)).map(card=>{
  const n=wanted.find(x=>lower(x.name)===lower(card.name)||lower(card.name).startsWith(lower(x.name)));
  return {card,source:'nomination',votes:Math.max(0,Number(n?.votes)||0)};
 });
}
// The newest set that is out or being previewed. Scryfall lists only officially
// previewed or released cards, so nothing here comes from leaks.
const SET_TYPES=new Set(['expansion','core','commander','draft_innovation','masters','funny']);
export function newSetWindow(sets,today){
 const now=Date.parse(today+'T00:00:00Z');
 const fresh=(sets||[]).filter(s=>s&&!s.digital&&SET_TYPES.has(s.set_type)&&s.released_at&&Math.abs(Date.parse(s.released_at+'T00:00:00Z')-now)<=40*864e5)
  .sort((a,b)=>b.released_at.localeCompare(a.released_at));
 if(!fresh.length)return null;
 const since=fresh.map(s=>s.released_at).sort()[0];
 return {since,sets:fresh.map(s=>({code:s.code,name:s.name,released_at:s.released_at}))};
}
// Old commanders that a new set suddenly supports: tally the creature types
// and mechanics on the new cards, then look for older commanders that name them.
export function newSetHooks(cards,catalogs=FALLBACK_CATALOGS){
 const types=new Set(catalogs.creatureTypes||FALLBACK_TYPES),tally=new Map();
 for(const c of cards){
  if(isChangeling(c))continue;
  for(const t of subtypes(c))if(types.has(t)&&!CLASS_TYPES.has(t))tally.set('t:'+t,(tally.get('t:'+t)||0)+1);
  for(const k of keywords(c))if(!COMMON_KEYWORDS.has(k)&&k.length>=4)tally.set('k:'+k,(tally.get('k:'+k)||0)+1);
 }
 return [...tally].filter(([,n])=>n>=4).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([key])=>key);
}
export async function newSetCandidates(search,date,window,catalogs,exclude,limit=3){
 if(!window)return {candidates:[],hooks:[]};
 const {cards}=await search(`game:paper -is:reprint -t:basic date>=${window.since}`,{order:'released',dir:'desc'});
 const hooks=newSetHooks(cards,catalogs);
 if(!hooks.length)return {candidates:[],hooks};
 const parts=hooks.map(h=>h.startsWith('t:')?`o:${q(h.slice(2))} or o:${q(pluralType(h.slice(2)))}`:`o:${q(h.slice(2))}`);
 const {cards:old}=await search(`${COMMANDER_QUERY} date<${window.since} (${parts.join(' or ')})`);
 // Skip the most played half: the point is forgotten commanders.
 const tail=old.slice(Math.floor(old.length/3));
 return {hooks,candidates:pickFrom(tail.length?tail:old,limit,date+':new',exclude).map(card=>({card,source:'new-set'}))};
}

// ---------- whole selection ----------
export function themeQueries(commander,themes){
 const base=` id<=${identity(commander)} legal:commander game:paper -t:basic`;
 return themes.map(t=>(t.typalBridge?`(${t.query} or (t:land (o:"creature type" or o:"reveal a")))`:t.query)+base);
}
// Triage: one combined search per candidate.
export async function scoreCandidate(search,cand,catalogs,{recent=[],window=null,learned=null}={}){
 const commander=cand.card;const themes=detectThemes(commander,catalogs);
 if(!themes.length)return {...cand,score:0,passed:false,reasons:['no theme in its text'],themes:[]};
 const {cards,total}=await search(packageQuery(commander,themes));
 const entries=classify(cards,commander,themes,{newSince:window?.since||null});
 const result=scorePackage({commander,themes,entries,total,votes:cand.votes||0,recent,learned});
 return {...cand,...result,themeDefs:themes,entries,cards,total};
}
// Final look for the best few: one search per theme, so cards for a narrow
// theme (reveal lands, a rare creature type) are not crowded out by a broad one.
export async function deepScore(search,scored,{recent=[],window=null,learned=null}={}){
 const commander=scored.card;const seen=new Set(scored.cards.map(c=>c.name));const cards=[...scored.cards];
 for(const query of themeQueries(commander,scored.themeDefs)){
  const {cards:found}=await search(query);
  for(const c of found)if(!seen.has(c.name)){seen.add(c.name);cards.push(c)}
 }
 const entries=classify(cards,commander,scored.themeDefs,{newSince:window?.since||null});
 const result=scorePackage({commander,themes:scored.themeDefs,entries,total:scored.total,votes:scored.votes||0,recent,learned});
 return {...scored,...result,entries,deep:true};
}
export async function selectCommander({fetchJson,kv=null,date,recent=[],exclude=new Set(),history=null,log=()=>{}}){
 const search=makeSearch(fetchJson);
 const catalogs=await loadCatalogs(fetchJson,kv);
 const learned=history?engagementWeights(history.signals,(history.articles||[]).map(a=>({date:a.date,themes:reportThemes(a,catalogs)}))):null;
 if(learned)log('learning from '+learned.reports+' reports');
 const skip=new Set([...exclude,...recent.map(r=>r.name)]);
 let window=null;
 try{const sets=await fetchJson(SCRYFALL+'/sets');window=newSetWindow(sets?.data,date)}catch{}
 const pool=[];const add=list=>{for(const c of list)if(!pool.some(p=>p.card.name===c.card.name)&&!skip.has(c.card.name))pool.push(c)};
 add(await rankBandCandidates(search,date,skip));
 add(await nominationCandidates(fetchJson,skip));
 let hooks=[];
 try{const fresh=await newSetCandidates(search,date,window,catalogs,skip);hooks=fresh.hooks;add(fresh.candidates)}catch(e){log('new set check skipped: '+e.message)}
 const scored=[];
 for(const cand of pool.slice(0,15)){
  try{scored.push(await scoreCandidate(search,cand,catalogs,{recent,window,learned}))}catch(e){log('score failed for '+cand.card.name+': '+e.message)}
 }
 // Reach deeper when the package check filtered out most of the pool.
 if(scored.filter(s=>s.passed).length<3){
  const more=(await rankBandCandidates(search,date,new Set([...skip,...pool.map(p=>p.card.name)]),deeperPages(date),2)).slice(0,4);
  for(const cand of more)try{scored.push(await scoreCandidate(search,cand,catalogs,{recent,window,learned}))}catch(e){log('score failed for '+cand.card.name+': '+e.message)}
 }
 const byScore=(a,b)=>(b.passed-a.passed)||b.score-a.score||a.card.name.localeCompare(b.card.name);
 scored.sort(byScore);
 const finals=[];
 for(const s of scored.filter(x=>x.passed).slice(0,3)){try{finals.push(await deepScore(search,s,{recent,window,learned}))}catch(e){log('deep score failed for '+s.card.name+': '+e.message)}}
 const ranked=[...finals.sort(byScore),...scored.filter(s=>!finals.some(f=>f.card.name===s.card.name))];
 return {ranked,window,hooks,catalogs,learned};
}
// A compact record of why a commander was picked, kept with the report.
export function selectionRecord(pick,ranked,window,learned=null){
 return {score:pick.score,learnedFrom:learned?learned.reports:0,source:pick.source,themes:pick.themes,signals:pick.signals,
  newSet:window?{since:window.since,sets:window.sets.map(s=>s.code)}:null,
  runnersUp:ranked.filter(r=>r!==pick&&r.passed).slice(0,3).map(r=>({name:r.card.name,score:r.score})),
  method:'Scored by code from Scryfall card searches: core cards plus themed land, ramp, draw, removal and protection swaps, both card faces read.'};
}
