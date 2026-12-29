import test from "node:test";
import assert from "node:assert/strict";
import {podRead,powerOf,slotKind,encodePod,decodePod,readTableHash,tableHash,podShareText,VERDICTS} from "../pod-check-core.js";
import {bracketCheck,pressureCheck,encodeDeck,podHash} from "../deck-check-core.js";

const C=(name,o={})=>({name,cmc:3,type_line:"Creature — Bear",oracle_text:"Trample",color_identity:[],legalities:{commander:"legal"},...o});
const E=(card,qty=1)=>({name:card.name,qty,card});
const filler=n=>Array.from({length:n},(_,i)=>E(C("Bear "+i)));
const deck=(extra=[])=>{const entries=[E(C("Cmdr",{type_line:"Legendary Creature — Elf"})),...extra,...filler(60)];const bracket=bracketCheck(entries,{});return {commanders:["Cmdr"],bracket,pressure:pressureCheck(entries,bracket,{})}};
const stub=(floor,level="typical",ladder=[])=>({commanders:["X"],bracket:{floor,name:"",gcs:[],ladder},pressure:{level,signals:[{text:"7 tutors."}]}});

test("power is the bracket nudged by how hard the deck plays",()=>{
 assert.equal(powerOf({floor:3},{level:"typical"}),3);
 assert.equal(powerOf({floor:3},{level:"strong"}),3.5);
 assert.equal(powerOf({floor:3},{level:"up"}),4);
 assert.equal(powerOf({floor:4},{level:"light"}),3.5);
 assert.equal(powerOf({floor:5},{level:"top"}),5);
});

test("an even table, a close one and a mismatched one",()=>{
 assert.equal(podRead([stub(3),stub(3),stub(3,"strong")]).verdict,"even");
 const close=podRead([stub(3),stub(4)]);
 assert.equal(close.verdict,"close");assert.equal(close.table.floor,3);
 assert.deepEqual(close.notes.map(n=>[n.seat,n.dir]),[["B","up"]]);
 const off=podRead([stub(3),stub(3),stub(3),stub(5,"top",[{bracket:4,cut:["x"]},{bracket:3,cut:["Ancient Tomb","2 Game Changers"]}])]);
 assert.equal(off.verdict,"off");assert.equal(off.table.floor,3);
 assert.equal(off.notes[0].seat,"D");assert.deepEqual(off.notes[0].cut,["Ancient Tomb","2 Game Changers"]);
 for(const v of ["even","close","off"])assert.ok(VERDICTS[v].label);
});

test("the table plays at the lower middle deck, so a weak deck is called out too",()=>{
 const r=podRead([stub(2),stub(4),stub(4),stub(4)]);
 assert.equal(r.table.floor,4);
 assert.deepEqual(r.notes.map(n=>[n.seat,n.dir]),[["A","down"]]);
 // Same bracket but playing above it: no cuts, the strongest signal instead.
 const s=podRead([stub(3),stub(3),stub(3,"up")]);
 assert.equal(s.notes[0].seat,"C");assert.deepEqual(s.notes[0].cut,[]);assert.equal(s.notes[0].signal,"7 tutors.");
});

test("real Deck Check reads: fast mana puts a deck above a casual pod",()=>{
 const casual=deck(),tomb=deck([E(C("Ancient Tomb",{type_line:"Land",cmc:0}))]);
 const r=podRead([casual,casual,tomb]);
 assert.equal(tomb.bracket.floor,4);
 assert.equal(r.table.floor,2);assert.equal(r.verdict,"off");
 assert.equal(r.notes[0].seat,"C");assert.match(r.notes[0].cut.join(),/Ancient Tomb/);
 const text=podShareText({decks:[casual,casual,tomb],read:r,link:"https://x.test/deck-check#pod=z.a"});
 assert.match(text,/^Pod check: ⚠ Mismatched · table plays at 2 Battlecruiser/);
 assert.match(text,/C: cut Ancient Tomb/);
});

test("deck slots take lists, deck links and Deck Check links",async()=>{
 assert.equal(slotKind("  ").kind,"empty");
 assert.equal(slotKind("1 Sol Ring").kind,"text");
 assert.equal(slotKind("https://moxfield.com/decks/abc").kind,"url");
 const code=await encodeDeck("Commander\n1 Cmdr");
 const s=slotKind("https://deepcutsedh.com/deck-check"+podHash(code));
 assert.equal(s.kind,"pod");assert.equal(s.code,code);
 assert.equal(slotKind("https://evil.example/deck-check"+podHash(code)).kind,"text");
});

test("a table link round-trips up to four lists and rejects junk",async()=>{
 const lists=["Commander\n1 A\n\nDeck\n1 Sol Ring","Commander\n1 B","Commander\n1 C","Commander\n1 D","Commander\n1 E"];
 const code=await encodePod(lists);
 assert.equal(readTableHash(tableHash(code)),code);
 assert.deepEqual(await decodePod(code),lists.slice(0,4));
 assert.equal(await decodePod("z.!!"),null);
 assert.equal(await decodePod(await encodeDeck("not json")),null);
 assert.equal(readTableHash("#deck=z.abc"),null);
});
