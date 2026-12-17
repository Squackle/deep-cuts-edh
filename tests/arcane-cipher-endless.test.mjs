// Letter Archive (Arcane Cipher) Endless: unranked practice words back to
// back, with a streak, points and best streak kept only on this device.
// Run with: node --test tests/arcane-cipher-endless.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {buildArcanePuzzle,cipherLetters,chicagoDate} from "../src/arcane-game-data.js";
import {buildSealedDailyPuzzle} from "../src/arcane-daily-seal.js";
import {openPage,revealHeading,wrongGuesses} from "./helpers/arcane-page.mjs";

const KEY="deepcuts:arcane:cipher:endless:v1";
const PATH="/games/arcane-cipher.html?endless";
const runOf=page=>JSON.parse(page.store.get(KEY));
const wordOf=page=>buildArcanePuzzle("cipher","practice","practice",runOf(page).seed).word;
const stats=page=>page.el("arcaneGame").find(n=>String(n.className).includes("arcane-endless-stats"))?.textContent;
const nextButton=page=>page.el("arcaneGame").find(n=>n.id==="arcaneEndlessNext");

test("A solved word adds to the streak and Enter moves to the next word",async()=>{
 const page=await openPage({path:PATH});
 const first=runOf(page);
 assert.ok(first.seed>=1&&first.seed<=999999999);
 assert.equal(first.streak,0);
 assert.equal(page.el("arcaneDay").textContent,"∞ ENDLESS · 🔥 0");
 assert.match(page.el("arcaneAccount").textContent,/Unranked/);
 const word=wordOf(page);
 await page.type(cipherLetters(word));
 assert.equal(revealHeading(page),word);
 assert.equal(stats(page),"🔥 1 · ★ 100 · 🏆 1");
 assert.equal(nextButton(page).textContent,"NEXT WORD →");
 assert.equal(page.el("arcaneDay").textContent,"∞ ENDLESS · 🔥 1");
 assert.equal(page.records.length,0,"endless rounds stay out of the arcade journey");
 const roundKey="deepcuts:arcane:cipher:practice:"+first.seed;
 assert.ok(page.store.has(roundKey));
 await page.press("Enter");
 const second=runOf(page);
 assert.notEqual(second.seed,first.seed);
 assert.equal(second.streak,1);
 assert.equal(page.store.has(roundKey),false,"the finished word's guesses are cleared");
 assert.equal(revealHeading(page),undefined);
 assert.equal(page.el("arcaneProgress").textContent,"GUESS 1 / 6");
});

test("A lost word ends the run, survives a reload without double counting, and starts fresh",async()=>{
 const page=await openPage({path:PATH});
 await page.type(cipherLetters(wordOf(page)));
 await page.press("Enter");
 const word=wordOf(page);
 for(const guess of wrongGuesses(cipherLetters(word),6))await page.type(guess);
 assert.equal(revealHeading(page),word,"a lost endless word reveals its answer");
 assert.equal(stats(page),"🔥 1 · ★ 100 · 🏆 1");
 assert.equal(nextButton(page).textContent,"↻ NEW RUN");
 assert.equal(runOf(page).over,true);

 const reopened=await openPage({path:PATH,storage:Object.fromEntries(page.store)});
 assert.equal(revealHeading(reopened),word);
 assert.equal(stats(reopened),"🔥 1 · ★ 100 · 🏆 1");
 assert.match(reopened.el("arcaneBoard").textContent,/Best endless streak on this device: 1/);

 nextButton(reopened).click();
 await reopened.idle();
 const fresh=runOf(reopened);
 assert.deepEqual({streak:fresh.streak,points:fresh.points,best:fresh.best,over:fresh.over},{streak:0,points:0,best:1,over:false});
 assert.equal(revealHeading(reopened),undefined);
});

test("Endless moves use the practice request bucket, not the daily one",async()=>{
 const page=await openPage({path:PATH});
 await page.type(cipherLetters(wordOf(page)));
 const limits=page.env.DB.limits;
 assert.ok(limits.length>0);
 assert.ok(limits.every(x=>x.action==="arcane-cipher-practice"&&x.max===400),JSON.stringify(limits));
});

test("A daily move still uses the daily bucket",async()=>{
 const page=await openPage();
 const daily=await buildSealedDailyPuzzle("cipher",chicagoDate(),"");
 await page.type(wrongGuesses(cipherLetters(daily.word),1)[0]);
 const limits=page.env.DB.limits;
 assert.ok(limits.length>0);
 assert.ok(limits.every(x=>x.action==="arcane-cipher"&&x.max===120),JSON.stringify(limits));
});
