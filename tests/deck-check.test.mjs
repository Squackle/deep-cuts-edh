import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {parseDeckText,interpretImport,DECK_URL,roles,isLand,bracketCheck,healthCheck,readSpellbook,pickSwaps,swapCandidates,SWAPS,shareText,key,landTarget,isTutor,isRitual,isCheapMana,isFreeSpell,pressureCheck,canCommand,encodeDeck,decodeDeck,readPodHash,podHash,canonicalText} from "../deck-check-core.js";
import {GAME_CHANGER_NAMES,GAME_CHANGER_CATEGORIES,gameChangerInfo,GAME_CHANGERS_AS_OF} from "../game-changers.js";
import {GAME_CHANGERS} from "../shared.js";

const C=(name,o={})=>({name,cmc:0,type_line:"Instant",oracle_text:"",color_identity:[],legalities:{commander:"legal"},prices:{usd:"1.00"},...o});
const basic=n=>C(n,{type_line:"Basic Land — Forest",oracle_text:"({T}: Add {G}.)"});
const filler=(n,cmc=3)=>C("Filler "+n,{cmc,type_line:"Creature — Bear",oracle_text:"Trample"});
const E=(card,qty=1)=>({name:card.name,qty,card});

test("Game Changers match Wizards' December 14, 2026 list",()=>{
 assert.equal(GAME_CHANGERS_AS_OF,"2026-12-14");
 assert.equal(GAME_CHANGER_NAMES.length,59);
 assert.equal(new Set(GAME_CHANGER_NAMES).size,59);
 assert.equal(GAME_CHANGER_CATEGORIES.fastMana.length,12);
 for(const added of ["Griselbrand","Sylvan Primordial","Entomb","Demonic Consultation","Tainted Pact","Displacer Kitten","Mana Drain","Mox Opal","Mox Amber","Gemstone Caverns"])assert.ok(gameChangerInfo(added),added);
 for(const removed of ["Biorhythm","Coalition Victory","Consecrated Sphinx","Panoptic Mirror","Sol Ring"])assert.equal(gameChangerInfo(removed),null,removed);
 assert.equal(gameChangerInfo("Ancient Tomb").category,"fastMana");
 assert.equal(GAME_CHANGERS.size,59,"shared.js uses the same list");
});

test("parses Moxfield, Archidekt and MTGA exports",()=>{
 const mox=parseDeckText("1 Sol Ring (CMR) 472 *F*\n1 Arcane Signet (ELD) 331\n10 Forest (UST) 216\n\n1 Chainer, Dementia Master (TSR) 100");
 assert.deepEqual(mox.cards.map(c=>c.name),["Sol Ring","Arcane Signet","Forest","Chainer, Dementia Master"]);
 assert.equal(mox.cards[2].qty,10);
 assert.deepEqual(mox.trailing,["Chainer, Dementia Master"]);
 const arch=parseDeckText("1x Chainer, Dementia Master (tsr) 100 [Commander{top}]\n1x Sol Ring (c21) 263 [Ramp]\n1x Lightning Greaves (2xm) 252 [Protection] ^Have,#37d67a^\n1x Tormod's Crypt (c21) 241 [Maybeboard{noDeck}{noPrice}]");
 assert.deepEqual(arch.commanders,["Chainer, Dementia Master"]);
 assert.deepEqual(arch.cards.map(c=>c.name),["Sol Ring","Lightning Greaves"]);
 const mtga=parseDeckText("About\nName Test\n\nCommander\n1 Kinnan, Bonder Prodigy (IKO) 192\n\nDeck\n1 Fire // Ice (MH3) 290\n2 Island\n\nSideboard\n1 Negate");
 assert.deepEqual(mtga.commanders,["Kinnan, Bonder Prodigy"]);
 assert.deepEqual(mtga.cards.map(c=>c.name),["Fire // Ice","Island"]);
 const tapped=parseDeckText("1x Atraxa, Praetors' Voice *CMDR*\n1x Sol Ring");
 assert.deepEqual(tapped.commanders,["Atraxa, Praetors' Voice"]);
 assert.ok(DECK_URL.test("https://moxfield.com/decks/abc123"));
 assert.ok(!DECK_URL.test("https://evil.example/decks/abc"));
});

test("reads Spellbook URL imports in both response shapes",()=>{
 const a=interpretImport({ok:true,data:{commanders:[{card:"Kinnan, Bonder Prodigy",quantity:1}],main:[{card:"Sol Ring",quantity:1},{card:"Island",quantity:30}]}});
 assert.deepEqual(a.commanders,["Kinnan, Bonder Prodigy"]);
 assert.equal(a.cards.find(c=>c.name==="Island").qty,30);
 assert.throws(()=>interpretImport({data:{main:[]}}));
});

test("classifies card roles from rules text",()=>{
 const cases=[
  [C("Sol Ring",{type_line:"Artifact",oracle_text:"{T}: Add {C}{C}."}),["ramp"]],
  [C("Cultivate",{type_line:"Sorcery",oracle_text:"Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle."}),["ramp"]],
  [C("Farseek",{type_line:"Sorcery",oracle_text:"Search your library for a Plains, Island, Swamp, or Mountain card, put it onto the battlefield tapped, then shuffle."}),["ramp"]],
  [C("Llanowar Elves",{type_line:"Creature — Elf Druid",oracle_text:"{T}: Add {G}."}),["ramp"]],
  [C("Dark Ritual",{oracle_text:"Add {B}{B}{B}."}),[]],
  [C("Night's Whisper",{type_line:"Sorcery",oracle_text:"You draw two cards and you lose 2 life."}),["draw"]],
  [C("Opt",{oracle_text:"Scry 1. Draw a card."}),["draw"]],
  [C("Swords to Plowshares",{oracle_text:"Exile target creature. Its controller gains life equal to its power."}),["interaction"]],
  [C("Counterspell",{oracle_text:"Counter target spell."}),["interaction"]],
  [C("Chaos Warp",{oracle_text:"The owner of target permanent shuffles it into their library, then reveals the top card of their library."}),["interaction"]],
  [C("Wrath of God",{type_line:"Sorcery",oracle_text:"Destroy all creatures. They can't be regenerated."}),["wipe"]],
  [C("Blasphemous Act",{type_line:"Sorcery",oracle_text:"This spell costs {1} less to cast for each creature on the battlefield.\nBlasphemous Act deals 13 damage to each creature."}),["wipe"]]
 ];
 for(const [card,want] of cases)assert.deepEqual(roles(card),want,card.name);
 assert.ok(isLand(basic("Forest")));
});

const deckOf=(extra=[],lands=36)=>{
 const cmd=C("Test Commander",{type_line:"Legendary Creature — Human",cmc:4,color_identity:["G","B"]});
 const rows=[E(cmd),E(basic("Forest"),lands)];
 for(const c of extra)rows.push(E(c));
 let n=0;while(rows.reduce((s,r)=>s+r.qty,0)<100)rows.push(E(filler(n++)));
 return {rows,cmd};
};

test("brackets follow the December 2026 limits",()=>{
 assert.equal(bracketCheck(deckOf().rows).floor,2);
 assert.equal(bracketCheck(deckOf().rows).maybeOne,true);
 assert.equal(bracketCheck(deckOf([C("Demonic Tutor")]).rows).floor,3);
 const tomb=bracketCheck(deckOf([C("Ancient Tomb",{type_line:"Land"})]).rows);
 assert.equal(tomb.floor,4);assert.deepEqual(tomb.lower.cut,["Ancient Tomb"]);
 const four=bracketCheck(deckOf(["Demonic Tutor","Vampiric Tutor","Rhystic Study","Smothering Tithe"].map(n=>C(n))).rows);
 assert.equal(four.floor,4);assert.deepEqual(four.lower.cut,["1 Game Changer"]);
 assert.equal(bracketCheck(deckOf(["Demonic Tutor","Vampiric Tutor","Rhystic Study","Smothering Tithe","Necropotence","Cyclonic Rift","Force of Will"].map(n=>C(n))).rows).floor,5);
 assert.equal(bracketCheck(deckOf(["Mana Vault","Grim Monolith","Chrome Mox","Mox Diamond"].map(n=>C(n))).rows).floor,5);
 // Up to three fast mana Game Changers is still High-Power.
 assert.equal(bracketCheck(deckOf(["Mana Vault","Grim Monolith","Chrome Mox"].map(n=>C(n))).rows).floor,4);
 const sb={available:true,combosChecked:true,twoCard:[["Thassa's Oracle","Tainted Pact"]],extraTurnCards:[],mldCards:[],extraTurnCombos:[],mldCombos:[]};
 assert.equal(bracketCheck(deckOf().rows,sb).floor,4);
 const turn=n=>C(n,{type_line:"Sorcery",oracle_text:"Take an extra turn after this one."});
 assert.equal(bracketCheck(deckOf([turn("Time Warp")]).rows).floor,2,"one extra-turn card is fine");
 assert.equal(bracketCheck(deckOf([turn("Time Warp"),turn("Temporal Manipulation")]).rows).floor,4);
 assert.equal(bracketCheck(deckOf([C("Armageddon",{type_line:"Sorcery",oracle_text:"Destroy all lands."})]).rows).floor,5);
 // When Spellbook answers, its land-denial and extra-turn flags replace the fallbacks.
 assert.equal(bracketCheck(deckOf([C("Armageddon")]).rows,{...sb,twoCard:[]}).floor,2);
});

test("reads Commander Spellbook bracket flags (current and older shapes)",()=>{
 const now=readSpellbook({combo:{included:[{id:"1-2",uses:[{card:{name:"Thassa's Oracle"}},{card:{name:"Demonic Consultation"}}],produces:[{feature:{name:"Win the game"}}]}]},
  bracket:{bracketTag:"R",cards:[{card:{name:"Armageddon"},massLandDenial:true,extraTurn:false},{card:{name:"Time Warp"},extraTurn:true}],
   combos:[{combo:{uses:[{card:{name:"Thassa's Oracle"}},{card:{name:"Demonic Consultation"}}]},definitelyTwoCard:true},{combo:{uses:[{card:{name:"A"}},{card:{name:"B"}}]},arguablyTwoCard:true}]}});
 assert.deepEqual(now.twoCard,[["Thassa's Oracle","Demonic Consultation"]]);
 assert.deepEqual(now.arguable,[["A","B"]]);
 assert.deepEqual(now.mldCards,["Armageddon"]);assert.deepEqual(now.extraTurnCards,["Time Warp"]);
 assert.equal(now.combos[0].effects[0],"Win the game");
 const old=readSpellbook({bracket:{twoCardCombos:[{uses:[{card:{name:"X"}},{card:{name:"Y"}}]}],extraTurnCards:[{name:"Time Warp"}],massLandDenialCards:[]}});
 assert.deepEqual(old.twoCard,[["X","Y"]]);
 assert.equal(readSpellbook(null).combosChecked,false);
});

test("health check gives plain, ordered fixes",()=>{
 const low=deckOf([],30);
 const h=healthCheck(low.rows,[low.cmd]);
 assert.equal(h.metrics.total,100);assert.equal(h.metrics.lands,30);
 assert.equal(h.status.lands,"low");
 assert.match(h.fixes[0],/^Add \d+ lands \(30 → \d+\)/);
 assert.ok(h.fixes.length<=3);
 const bad=deckOf([C("Primeval Titan",{legalities:{commander:"banned"},color_identity:["G"]}),C("Lightning Bolt",{color_identity:["R"],oracle_text:"Lightning Bolt deals 3 damage to any target."})]);
 const hb=healthCheck(bad.rows,[bad.cmd]);
 assert.match(hb.fixes[0],/Primeval Titan: not legal/);
 assert.match(hb.fixes[1],/Lightning Bolt: outside your commander's colors/);
 const short=deckOf();short.rows.pop();
 assert.ok(healthCheck(short.rows,[short.cmd]).fixes.some(f=>/99 cards/.test(f)));
 assert.equal(landTarget(2.5),34);assert.equal(landTarget(3.6),37);
});

test("staple swaps are less played, in color, legal and new to the deck",()=>{
 for(const [staple,{alts,role}] of Object.entries(SWAPS)){
  assert.ok(role&&alts.length,staple);
  for(const alt of alts){assert.notEqual(key(alt),key(staple));assert.equal(gameChangerInfo(alt),null,alt+" is a Game Changer")}
 }
 const cards=new Map([
  ["Swords to Plowshares",{edhrec_rank:3,color_identity:["W"]}],["Fateful Absence",{edhrec_rank:900,color_identity:["W"]}],["Stroke of Midnight",{edhrec_rank:1500,color_identity:["W"]}],
  ["Cultivate",{edhrec_rank:20,color_identity:["G"]}],["Circuitous Route",{edhrec_rank:2500,color_identity:["G"]}],["Migration Path",{edhrec_rank:10,color_identity:["G"]}],
  ["Demonic Tutor",{edhrec_rank:5,color_identity:["B"]}],["Diabolic Intent",{edhrec_rank:700,color_identity:["B"]}],["Dark Petition",{edhrec_rank:1200,color_identity:["B"],legalities:{commander:"banned"}}],
  ["Beast Within",{edhrec_rank:30,color_identity:["G"]}],["Generous Gift",{edhrec_rank:300,color_identity:["W"]}],["Song of the Dryads",{edhrec_rank:200,color_identity:["G"]}]
 ].map(([name,o])=>[key(name),{name,legalities:{commander:"legal"},...o}]));
 const rows=pickSwaps(["Swords to Plowshares","Cultivate","Demonic Tutor","Beast Within","Song of the Dryads"],cards,new Set(["W","G","B"]));
 assert.equal(rows[0].staple,"Demonic Tutor","Game Changer swaps first");
 assert.deepEqual(rows[0].alts.map(c=>c.name),["Diabolic Intent"],"banned alternative dropped");
 assert.deepEqual(rows.find(r=>r.staple==="Cultivate").alts.map(c=>c.name),["Circuitous Route"],"more-played alternative dropped");
 assert.ok(!rows.some(r=>r.staple==="Beast Within"&&r.alts.some(c=>c.name==="Song of the Dryads")),"already in deck");
 const green=pickSwaps(["Swords to Plowshares"],cards,new Set(["G"]));
 assert.equal(green.length,0,"off-color alternatives dropped");
 assert.equal(swapCandidates(["Sol Ring"]).length,0);
});

test("share text names the bracket and its reasons",()=>{
 const d=deckOf([C("Ancient Tomb",{type_line:"Land"})]);
 const text=shareText({commanders:["Test Commander"],bracket:bracketCheck(d.rows),health:healthCheck(d.rows,[d.cmd])});
 assert.match(text,/Bracket 4 High-Power/);assert.match(text,/Ancient Tomb/);assert.match(text,/deck-check/);
});

test("Deck Check page uses the site template, is listed and avoids unsafe HTML",()=>{
 const html=fs.readFileSync("deck-check.html","utf8"),js=fs.readFileSync("deck-check.js","utf8");
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
 assert.match(html,/<link rel="canonical" href="https:\/\/deepcutsedh\.com\/deck-check">/);
 assert.match(html,/src="\/deck-check\.js"/);
 for(const id of ["dcForm","dcInput","dcCheck","dcStatus","dcResults","dcBracket","dcHealth","dcSwaps"])assert.ok(html.includes('id="'+id+'"'),id);
 assert.doesNotMatch(js,/innerHTML|insertAdjacentHTML|document\.write/);
 assert.match(fs.readFileSync("sitemap.xml","utf8"),/\/deck-check<\/loc>/);
 assert.match(fs.readFileSync("header-profile.js","utf8"),/\["Deck Check","\/deck-check"\]/);
});

test("bracket reasons are plain sentences and name what to cut",()=>{
 const tomb=bracketCheck(deckOf([C("Ancient Tomb",{type_line:"Land"}),C("Rhystic Study")]).rows);
 assert.equal(tomb.top[0].text,"Ancient Tomb is Permanent Fast Mana. Clash allows none.");
 assert.ok(tomb.reasons.some(r=>r.text==="2 Game Changers: Ancient Tomb, Rhystic Study. Brackets 1 and 2 allow none."));
 assert.deepEqual(tomb.ladder.map(l=>[l.bracket,l.cut]),[[3,["Ancient Tomb"]],[2,["Ancient Tomb","Rhystic Study"]]]);
 assert.deepEqual(tomb.byCategory,{fastMana:["Ancient Tomb"],resources:["Rhystic Study"]});
 const sb={available:true,combosChecked:true,twoCard:[["Thassa's Oracle","Demonic Consultation"]],extraTurnCards:["Time Warp","Temporal Manipulation"],mldCards:["Armageddon"],extraTurnCombos:[],mldCombos:[]};
 const big=bracketCheck(deckOf([C("Demonic Consultation")]).rows,sb);
 assert.equal(big.floor,5);
 assert.equal(big.top[0].text,"Armageddon is mass land denial. Only Unlimited allows it.");
 assert.ok(big.reasons.some(r=>r.text==="Thassa's Oracle + Demonic Consultation is a two-card combo. Clash and below allow none."));
 assert.ok(big.reasons.some(r=>/^2 extra-turn cards: Time Warp, Temporal Manipulation\. Clash and below expect one at most\.$/.test(r.text)));
 assert.deepEqual(big.ladder[0].cut,["Armageddon"],"High-Power keeps combos and extra turns");
 assert.deepEqual(big.ladder[1].cut,["Armageddon","Thassa's Oracle + Demonic Consultation","1 extra-turn card"]);
 assert.deepEqual(big.ladder[2].cut,["Armageddon","Thassa's Oracle + Demonic Consultation","1 extra-turn card","Demonic Consultation"]);
});

test("tutors, rituals, cheap mana and free spells are read from rules text",()=>{
 const T=(name,text,o={})=>C(name,{oracle_text:text,...o});
 assert.ok(isTutor(T("Diabolic Intent","As an additional cost to cast this spell, sacrifice a creature.\nSearch your library for a card, put that card into your hand, then shuffle.")));
 assert.ok(isTutor(T("Eladamri's Call","Search your library for a creature card, reveal that card, put it into your hand, then shuffle.")));
 assert.ok(isTutor(T("Stoneforge Mystic","When Stoneforge Mystic enters, you may search your library for an Equipment card, reveal it, put it into your hand, then shuffle.",{type_line:"Creature — Kor Artificer"})));
 assert.ok(!isTutor(T("Cultivate","Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.")),"land ramp isn't a tutor");
 assert.ok(!isTutor(T("Farseek","Search your library for a Plains, Island, Swamp, or Mountain card, put it onto the battlefield tapped, then shuffle.")));
 assert.ok(!isTutor(T("Expedition Map","{2}, {T}, Sacrifice Expedition Map: Search your library for a land card, reveal it, put it into your hand, then shuffle.",{type_line:"Artifact"})));
 assert.ok(!isTutor(T("Squadron Hawk","When Squadron Hawk enters, you may search your library for up to three cards named Squadron Hawk, reveal them, put them into your hand, then shuffle.",{type_line:"Creature — Bird"})));
 assert.ok(!isTutor(T("Misty Rainforest","{T}, Pay 1 life, Sacrifice Misty Rainforest: Search your library for a Forest or Island card, put it onto the battlefield, then shuffle.",{type_line:"Land"})));
 assert.ok(isRitual(T("Dark Ritual","Add {B}{B}{B}.",{cmc:1})));
 assert.ok(isRitual(T("Seething Song","Add {R}{R}{R}{R}{R}.",{cmc:3})));
 assert.ok(!isRitual(T("Pyretic Ritual","Add {R}{R}{R}.",{cmc:3})));
 assert.ok(isCheapMana(T("Llanowar Elves","{T}: Add {G}.",{cmc:1,type_line:"Creature — Elf Druid"})));
 assert.ok(!isCheapMana(T("Sol Ring","{T}: Add {C}{C}.",{cmc:1,type_line:"Artifact"})),"Sol Ring is in every deck");
 assert.ok(!isCheapMana(T("Arcane Signet","{T}: Add one mana of any color in your commander's color identity.",{cmc:2,type_line:"Artifact"})));
 assert.ok(isFreeSpell(T("Force of Negation","If it's not your turn, you may exile a blue card from your hand rather than pay this spell's mana cost.\nCounter target noncreature spell.")));
 assert.ok(isFreeSpell(T("Deflecting Swat","If you control a commander, you may cast this spell without paying its mana cost.\nYou may choose new targets for target spell or ability.")));
 assert.ok(!isFreeSpell(T("Counterspell","Counter target spell.")));
 assert.ok(canCommand(C("Raised by Giants",{type_line:"Legendary Enchantment — Background"})),"Backgrounds can be commanders");
});

test("pressure says where a deck sits inside its bracket",()=>{
 const plain=deckOf();
 const b2=bracketCheck(plain.rows);
 assert.equal(pressureCheck(plain.rows,b2).level,"typical");
 const tutor=n=>C(n,{type_line:"Sorcery",cmc:2,oracle_text:"Search your library for a card, put that card into your hand, then shuffle."});
 const rit=n=>C(n,{cmc:1,oracle_text:"Add {B}{B}{B}."});
 const dork=n=>C(n,{cmc:1,type_line:"Creature — Elf",oracle_text:"{T}: Add {G}."});
 const tuned=deckOf([...["T1","T2","T3","T4","T5","T6"].map(tutor),...["R1","R2","R3"].map(rit),...["D1","D2","D3"].map(dork)]);
 const tb=bracketCheck(tuned.rows);
 assert.equal(tb.floor,2,"no Game Changers, so the rules floor stays at 2");
 const p=pressureCheck(tuned.rows,tb);
 assert.equal(p.level,"strong");assert.equal(p.label,"Strong for Battlecruiser");
 assert.match(p.signals[0].text,/^6 tutors that aren't Game Changers: T1, T2, T3 \+3\.$/);
 const combos=[{cards:["A","B","C"],effects:["Infinite mana"]},{cards:["D","E","F"],effects:["Win the game"]},{cards:["G","H","I"],effects:["Infinite death triggers"]},{cards:["J","K","L"],effects:["Draw a card"]}];
 const up=pressureCheck(tuned.rows,tb,{combos});
 assert.equal(up.level,"up");assert.equal(up.label,"Plays like 3 Clash");assert.equal(up.winCombos.length,3);
 const tomb=deckOf([C("Ancient Tomb",{type_line:"Land"})]);
 const lb=bracketCheck(tomb.rows);
 assert.equal(pressureCheck(tomb.rows,lb).label,"Plays like 3 Clash apart from Ancient Tomb");
 const capped=deckOf(["Demonic Tutor","Rhystic Study","Smothering Tithe"].map(n=>C(n)));
 assert.ok(pressureCheck(capped.rows,bracketCheck(capped.rows)).signals.some(s=>s.text==="Uses all 3 Game Changers Clash allows."));
});

test("pod links round-trip a list in the URL hash",async()=>{
 const text=canonicalText(["Chainer, Dementia Master"],[{name:"Sol Ring",qty:1},{name:"Swamp",qty:35},{name:"Lim-Dûl's Vault",qty:1}]);
 const code=await encodeDeck(text);
 assert.match(code,/^[zt]\.[A-Za-z0-9_-]+$/);
 assert.equal(readPodHash(podHash(code)),code);
 assert.equal(await decodeDeck(code),text);
 const parsed=parseDeckText(text);
 assert.deepEqual(parsed.commanders,["Chainer, Dementia Master"]);
 assert.equal(parsed.cards.find(c=>c.name==="Swamp").qty,35);
 assert.equal(await decodeDeck("z.@@@"),null);
 assert.equal(readPodHash("#deck=<script>"),null);
 const long=canonicalText(["Cmd"],Array.from({length:99},(_,i)=>({name:"Some Card Name "+i,qty:1})));
 assert.ok((await encodeDeck(long)).length<1500,"a 100-card list fits a short link");
});

test("share text carries the Rule 0 basics",()=>{
 const d=deckOf([C("Ancient Tomb",{type_line:"Land"})]);
 const b=bracketCheck(d.rows,{combosChecked:true,twoCard:[]});
 const text=shareText({commanders:["Test Commander"],bracket:b,health:healthCheck(d.rows,[d.cmd]),pressure:pressureCheck(d.rows,b),link:"https://deepcutsedh.com/deck-check#deck=t.YQ"});
 assert.match(text,/^Rule 0: Test Commander\nBracket 4 High-Power · ~5 turns · Plays like 3 Clash apart from Ancient Tomb/);
 assert.match(text,/No win combos found/);assert.match(text,/#deck=t\.YQ$/);
});
