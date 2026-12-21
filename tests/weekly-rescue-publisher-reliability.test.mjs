import test from 'node:test';
import {strongArticle} from './helpers/strong-article.mjs';
import assert from 'node:assert/strict';
import {worldFetch,worldAI} from './helpers/rescue-world.mjs';
import publisher,{jsonFromModel,localReleaseWindow,publish,scheduledRun,verifiedCardImageUrl} from '../workers/weekly-rescue-publisher.js';

function memoryKV(seed={}){
 const m=new Map(Object.entries(seed).map(([key,value])=>[key,typeof value==='string'?value:JSON.stringify(value)]));
 return {m,async get(key,type){const v=m.get(key);return type==='json'?(v?JSON.parse(v):null):v??null},async put(key,value){m.set(key,value)}};
}
const friday=new Date('2026-11-06T16:00:00Z');
test('Workers AI supports parsed response objects and text/choices without fabricating JSON',()=>{
 const value={commander:'Test Commander',supportCards:['A']};
 assert.deepEqual(jsonFromModel({response:value}),value);
 assert.deepEqual(jsonFromModel({response:JSON.stringify(value)}),value);
 assert.deepEqual(jsonFromModel({choices:[{message:{content:'Result:\n'+JSON.stringify(value)}}]}),value);
 assert.throws(()=>jsonFromModel({response:[value]}),/unsupported/);
 assert.throws(()=>jsonFromModel({response:'not json'}),/no JSON/);
});
test('Friday 10am Chicago passes both DST clocks, outside release hour never publishes',()=>{
 assert.equal(localReleaseWindow(new Date('2026-10-30T15:00:00Z')),true);
 assert.equal(localReleaseWindow(friday),true);
 assert.equal(localReleaseWindow(new Date('2026-11-06T15:00:00Z')),false);
 assert.equal(localReleaseWindow(new Date('2026-11-06T17:00:00Z')),false);
 const wed=new Date('2026-11-04T16:00:00Z');
 assert.equal(localReleaseWindow(wed),false);
});
test('Cron heartbeat is durable even when outside release hour; health reports actual schedule',async()=>{
 const REPORTS=memoryKV();const env={REPORTS,AI:{}};
 const s=await scheduledRun({scheduledTime:Date.parse('2026-11-04T16:00:00Z')},env);
 assert.equal(s.status,'not_release_window');
 assert.equal(JSON.parse(REPORTS.m.get('last-trigger')).releaseWindow,false);
 assert.equal(JSON.parse(REPORTS.m.get('last-run')).status,'not_release_window');
 assert.deepEqual([...REPORTS.m.keys()].sort(),['last-run','last-trigger']);
 const response=await publisher.fetch(new Request('https://example.test/v1/health'),env);
 assert.equal(response.status,200);
 const health=await response.json();
 assert.equal(health.aiConfigured,true);
 assert.equal(health.last,null);
 assert.equal(health.lastTrigger.scheduledAt,'2026-11-04T16:00:00.000Z');
 assert.equal(health.lastRun.status,'not_release_window');
});
test('Index is repaired after a partial published article write; AI not re-invoked',async()=>{
 const article={date:'2026-11-06',commander:{name:'Recovered Commander'},theme:'Good-faith restored theme',sections:{headline:'A recovered editorial headline'}};
 const REPORTS=memoryKV({'article:2026-11-06':article});
 const result=await publish({REPORTS},friday);
 assert.equal(result.status,'already_published');
 assert.equal(result.recoveredIndex,true);
 assert.equal(JSON.parse(REPORTS.m.get('index'))[0].commander,'Recovered Commander');
 assert.equal(JSON.parse(REPORTS.m.get('last-status')).status,'published');
});
test('Validated research commits one real report with an index and a published status',async()=>{
 const REPORTS=memoryKV();
 const oldFetch=globalThis.fetch;
 globalThis.fetch=worldFetch();
 const ai=worldAI();
 try{
  const result=await scheduledRun({scheduledTime:friday.getTime()}, {REPORTS,AI:ai.AI});
  assert.equal(result.status,'published',JSON.stringify(result));
  assert.equal(ai.calls,2);
  const article=JSON.parse(REPORTS.m.get('article:2026-11-06'));
  assert.equal(article.synergies.length,6);
  assert.equal(article.commander.imageUrl,'https://cards.scryfall.io/normal/front/1/1/11111111-1111-4111-8111-111111111111.jpg?1700000000');
  assert.equal(JSON.parse(REPORTS.m.get('index'))[0].imageUrl,article.commander.imageUrl);
  assert.equal(article.status,'AI-assisted and source-checked; not independently playtested');
  assert.equal(JSON.parse(REPORTS.m.get('index')).length,1);
  assert.equal(JSON.parse(REPORTS.m.get('last-status')).status,'published');
  assert.equal(JSON.parse(REPORTS.m.get('last-run')).status,'published');
  assert.ok(REPORTS.m.has('catalogs:v1'),'catalogs are cached for a week');
 }finally{globalThis.fetch=oldFetch}
});
test('A commander whose report fails is skipped by the catch-up retry, which picks the next best package',async()=>{
 const REPORTS=memoryKV();
 const oldFetch=globalThis.fetch;globalThis.fetch=worldFetch();
 try{
  const bad=await publish({REPORTS,AI:{async run(){return {response:'{}'}}}},friday);
  assert.equal(bad.status,'held_for_review');
  assert.deepEqual(JSON.parse(REPORTS.m.get('failed:2026-11-06')),['Test Merfolk Lord']);
  const retry=await publish({REPORTS,AI:{async run(){return {response:'{}'}}}},new Date('2026-11-06T17:15:00Z'));
  assert.equal(retry.status,'held_for_review');
  assert.match(retry.reason,/No commander passed the package check/,'the failed commander is not tried again that day');
 }finally{globalThis.fetch=oldFetch}
});

test('Source card image URLs must be complete Scryfall CDN records, not arbitrary links',()=>{
 const valid='https://cards.scryfall.io/normal/front/1/1/11111111-1111-4111-8111-111111111111.jpg?1700000000';
 assert.equal(verifiedCardImageUrl({image_uris:{normal:valid}}),valid);
 assert.equal(verifiedCardImageUrl({card_faces:[{image_uris:{normal:valid}}]}),valid);
 assert.equal(verifiedCardImageUrl({image_uris:{normal:'https://evil.test/card.jpg'}}),null);
 assert.equal(verifiedCardImageUrl({image_uris:{normal:'https://cards.scryfall.io.evil.test/normal/front/1/1/11111111-1111-4111-8111-111111111111.jpg'}}),null);
 assert.equal(verifiedCardImageUrl({}),null);
});
