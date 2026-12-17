// A lost (or won) Arcane Cipher / Letter Archive round must reveal the answer.
// Since the sealed dailies began on 2026-12-01 the server sent creature-type
// answers without isCreatureType, and the page crashed on answer.example.
// Run with: node --test tests/arcane-cipher-reveal.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {onRequestGet} from "../functions/api/arcane-games.js";
import {db,openPage,origin,revealHeading,scryfallLink,wrongGuesses} from "./helpers/arcane-page.mjs";
import {buildArcanePuzzle,cipherLetters,chicagoDate} from "../src/arcane-game-data.js";
import {SEALED_DAILY_START,buildSealedDailyPuzzle} from "../src/arcane-daily-seal.js";

const dailyPuzzle=day=>day>=SEALED_DAILY_START?buildSealedDailyPuzzle("cipher",day,""):buildArcanePuzzle("cipher",day);

test("Every cipher answer the server reveals has a usable Scryfall link",async()=>{
 const day=chicagoDate(),puzzle=await dailyPuzzle(day);
 assert.ok(String(puzzle.edition).startsWith("sealed-cipher-"),"today should be a sealed daily");
 const answer=cipherLetters(puzzle.word),history=wrongGuesses(answer,6);
 const url=new URL(origin+"/api/arcane-games");
 Object.entries({action:"state",game:"cipher",mode:"daily",seed:0,history:JSON.stringify(history)}).forEach(([k,v])=>url.searchParams.set(k,String(v)));
 const response=await onRequestGet({request:new Request(url,{headers:{"CF-Connecting-IP":"198.51.100.8"}}),env:{DB:db()}});
 const data=await response.json();
 assert.equal(response.status,200,JSON.stringify(data));
 assert.equal(data.finished,true);
 assert.equal(data.won,false);
 assert.equal(data.answer.word,puzzle.word);
 assert.equal(data.answer.isCreatureType,true);
 assert.match(data.answer.scryfall,/^https:\/\/scryfall\.com\/search\?q=t%3Acreature/);
 assert.ok(!("example" in data.answer));
});

test("A guest losing today's Letter Archive on the sixth guess sees the answer",async()=>{
 const day=chicagoDate(),puzzle=await dailyPuzzle(day),answer=cipherLetters(puzzle.word);
 const guesses=wrongGuesses(answer,6);
 const page=await openPage({storage:{["deepcuts:arcane:cipher:"+day]:JSON.stringify(guesses.slice(0,5))}});
 assert.equal(page.el("arcaneProgress").textContent,"GUESS 6 / 6");
 for(const letter of guesses[5])await page.press(letter);
 await page.press("Enter");
 assert.equal(revealHeading(page),puzzle.word);
 assert.match(scryfallLink(page).textContent,new RegExp("BROWSE "+puzzle.word+" CREATURES"));
 assert.equal(page.el("arcaneProgress").textContent,"CASE COMPLETE");
 assert.match(page.el("arcaneMessage").textContent,/Case closed/);
 assert.doesNotMatch(page.el("arcaneMessage").textContent,/toUpperCase|undefined/);
 const last=page.records.at(-1);
 assert.equal(last.finished,true,"the arcade journey records the finished loss");
 assert.equal(last.mode,"daily");
 assert.deepEqual(JSON.parse(page.store.get("deepcuts:arcane:cipher:"+day)),guesses);
});

test("Reopening a lost daily shows the closed case instead of an error",async()=>{
 const day=chicagoDate(),puzzle=await dailyPuzzle(day),answer=cipherLetters(puzzle.word);
 const page=await openPage({storage:{["deepcuts:arcane:cipher:"+day]:JSON.stringify(wrongGuesses(answer,6))}});
 assert.equal(revealHeading(page),puzzle.word);
 assert.equal(page.el("arcaneMessage").textContent,"");
 assert.equal(page.records.at(-1).finished,true);
});

test("Practice losses and wins still reveal the creature type",async()=>{
 const seed=4242,puzzle=buildArcanePuzzle("cipher","practice","practice",seed),answer=cipherLetters(puzzle.word);
 const lost=await openPage({path:"/games/arcane-cipher.html?practice="+seed,storage:{["deepcuts:arcane:cipher:practice:"+seed]:JSON.stringify(wrongGuesses(answer,6))}});
 assert.equal(revealHeading(lost),puzzle.word);
 assert.ok(scryfallLink(lost));
 const won=await openPage({path:"/games/arcane-cipher.html?practice="+seed,storage:{["deepcuts:arcane:cipher:practice:"+seed]:JSON.stringify([answer])}});
 assert.equal(revealHeading(won),puzzle.word);
 assert.match(won.el("arcaneGame").textContent,/CASE CLEARED/);
});
