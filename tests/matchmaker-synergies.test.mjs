import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {IDEAS,SYNERGIES} from "../matchmaker-core.js";

// Color identities as returned by Scryfall on 2026-12-01 (commanders and synergy cards).
const ID={"Toshiro Umezawa":"B","Rionya, Fire Dancer":"R","Tameshi, Reality Architect":"WU","The Council of Four":"WU","Gretchen Titchwillow":"GU","Ghen, Arcanum Weaver":"BRW","Sefris of the Hidden Ways":"BUW","Kros, Defense Contractor":"GUW","Mazirek, Kraul Death Priest":"BG","Ovika, Enigma Goliath":"RU","Grismold, the Dreadsower":"BG","Kaza, Roil Chaser":"RU","Kitt Kanto, Mayhem Diva":"GRW","Jaxis, the Troublemaker":"R","Kambal, Consul of Allocation":"BW","Syr Konrad, the Grim":"B","Obeka, Brute Chronologist":"BRU","Yurlok of Scorch Thrash":"BGR","Kwain, Itinerant Meddler":"UW","Saryth, the Viper's Fang":"G","Arjun, the Shifting Flame":"RU","Doran, the Siege Tower":"BGW","Hanna, Ship's Navigator":"UW","Marisi, Breaker of the Coil":"GRW","Brudiclad, Telchor Engineer":"RU","Svella, Ice Shaper":"GR","Shirei, Shizo's Caretaker":"B","Sevinne, the Chronoclasm":"RUW","Ruxa, Patient Professor":"G","Alandra, Sky Dreamer":"U",
 "Grave Pact":"B","Snuff Out":"B","Siege-Gang Commander":"R","Inferno Titan":"R","Azorius Chancery":"WU","Sun Titan":"W","Howling Mine":"","Kami of the Crescent Moon":"U","Lotus Cobra":"G","Tatyova, Benthic Druid":"GU","History of Benalia":"W","The Eldest Reborn":"B","Entomb":"B","Buried Alive":"B","Forgotten Ancient":"G","Ivy Lane Denizen":"G","Viscera Seer":"B","Tireless Provisioner":"G","Stroke of Genius":"U","Impact Tremors":"R","Skullclamp":"","Zulaport Cutthroat":"B","Baral, Chief of Compliance":"U","Talrand, Sky Summoner":"U","Adeline, Resplendent Cathar":"W","Raise the Alarm":"W","Solemn Simulacrum":"","Thalia, Guardian of Thraben":"W","Smothering Tithe":"W","Living Death":"B","Mesmeric Orb":"","Final Fortune":"R","Mana Flare":"R","Heartbeat of Spring":"G","Psychosis Crawler":"","Gaea's Cradle":"G","Elvish Archdruid":"G","Niv-Mizzet, Parun":"RU","Indomitable Ancients":"W","Assault Formation":"G","Mind Stone":"","Wayfarer's Bauble":"","Rogue's Passage":"","Archetype of Aggression":"R","Helm of the Host":"","Rite of Replication":"U","Coldsteel Heart":"","Thousand-Year Elixir":"","Bone Shredder":"B","Think Twice":"U","Snapcaster Mage":"U","Ancient Brontodon":"G","Muraganda Petroglyphs":"G","Brainstorm":"U","Consecrated Sphinx":"U"};

test("Every Matchmaker idea has 1-2 key synergies, none of them the commander itself",()=>{
 assert.deepEqual(Object.keys(SYNERGIES).sort(),IDEAS.map(i=>i.name).sort());
 for(const [commander,list] of Object.entries(SYNERGIES)){
  assert.ok(list.length>=1&&list.length<=2,commander);
  for(const [name,why] of list){
   assert.notEqual(name,commander);
   assert.ok(why.length>=20&&why.length<=160,`${name}: reason length`);
  }
 }
});

test("Every synergy card fits inside its commander's color identity (Scryfall-checked)",()=>{
 for(const [commander,list] of Object.entries(SYNERGIES)){
  const allowed=new Set(ID[commander].split(""));
  assert.ok(commander in ID,commander);
  for(const [name] of list){
   assert.ok(name in ID,`identity recorded for ${name}`);
   for(const c of ID[name])assert.ok(allowed.has(c),`${name} (${ID[name]}) is outside ${commander} (${ID[commander]})`);
  }
 }
});

test("Result cards render synergies, Oracle text and library links as text only",()=>{
 const js=readFileSync("matchmaker.js","utf8");
 assert.match(js,/SYNERGIES\[card\.name\]/);
 assert.match(js,/"\/library\?q="\+encodeURIComponent\(card\.name\)/);
 assert.match(js,/WHAT THE CARD SAYS/);
 assert.doesNotMatch(js,/innerHTML|insertAdjacentHTML/);
});
