// A complete offline week for the Weekly Rescue publisher: one strong Merfolk
// commander with a real package, plus a mock AI that only explains it.
import {card,commander,fakeFetch} from './fake-scryfall.mjs';
import {strongArticle} from './strong-article.mjs';
export const LORD=commander('Test Merfolk Lord','Other Merfolk you control get +1/+1. Whenever another Merfolk you control enters, draw a card.',{subtype:'Merfolk Wizard',colors:['U'],rank:6200});
export const FILLER=commander('Test Plain Leader','Whenever you cast a creature spell, you gain 1 life. This long line keeps the text over the length check.',{colors:['U'],rank:900});
export const CORE=Array.from({length:16},(_,i)=>card('Tide Merfolk '+(i+1),{type:'Creature — Merfolk Rogue',oracle:'When this creature enters, tap target creature an opponent controls.',rank:3000+i}));
export const SWAPS=[
 card('Wanderwine Hub',{type:'Tribal Land — Merfolk',oracle:"As Wanderwine Hub enters, you may reveal a Merfolk card from your hand. If you don't, Wanderwine Hub enters tapped.\n{T}: Add {W} or {U}.",rank:7000,colors:['U']}),
 card('Merfolk Tide Caller',{type:'Creature — Merfolk',oracle:'{T}: Add {U}. Spend this mana only to cast Merfolk spells.',rank:5100}),
 card('Current Verdict',{type:'Sorcery',oracle:'Destroy target creature. If you control a Merfolk, draw a card.',rank:5200})
];
export const PACKAGE=[...CORE,...SWAPS];
export const SUPPORT=['Wanderwine Hub','Current Verdict',...CORE.slice(0,8).map(c=>c.name)];
export function worldFetch(extra={}){
 return fakeFetch({commanders:[LORD,FILLER],packageFor:q=>q.includes('Merfolk')?PACKAGE:Array.from({length:5},(_,i)=>card('Lifegain '+i,{oracle:'You gain 1 life.'})),...extra});
}
export function worldAI({onArticle}={}){
 const prompts=[];let calls=0;
 return {prompts,get calls(){return calls},AI:{async run(_m,{messages}){calls++;const p=messages.at(-1).content;prompts.push(p);
  if(p.includes('Write the outline for this package'))return {response:{usualBuild:'Approximate: Merfolk lords and evasion',theme:'Reveal-land Merfolk',hook:'Every land and removal slot also feeds the school.',selectionReason:'The mana base and removal both care about Merfolk, starting with Wanderwine Hub.',supportCards:SUPPORT}};
  return {response:onArticle?onArticle(calls):{...strongArticle(SUPPORT),swapNotes:[{name:'Wanderwine Hub',why:'Takes a land slot and enters untapped whenever you hold any Merfolk, which this deck almost always does.'}]}};
 }}};
}
