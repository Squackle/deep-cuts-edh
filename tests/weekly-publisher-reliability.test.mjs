import test from 'node:test';
import assert from 'node:assert/strict';
import publisher,{publish,parseStoredIndex,proposalIssues,fitText,tidyProposal} from '../workers/weekly-rescue-publisher.js';
const row=(date,commander='Leader')=>({date,commander,theme:'Distinct strategy',headline:'A genuine headline'});
const article=(date,commander='Leader')=>({date,commander:{name:commander},theme:'Distinct strategy',sections:{headline:'A genuine headline'}});
const memory=(entries=[])=>{const map=new Map(entries),writes=[];return {map,writes,async get(k,t){const v=map.get(k)??null;return t==='json'&&v!==null?JSON.parse(v):v},async put(k,v){writes.push(k);map.set(k,v)}}};
const friday=new Date('2026-11-06T16:00:00Z');
test('publisher index rejects corrupt envelopes and invalid dates, preserves unique newest-first rows',()=>{
 assert.deepEqual(parseStoredIndex(null),[]);
 const old=row('2026-10-30'),latest=row('2026-11-20');
 assert.deepEqual(parseStoredIndex(JSON.stringify([old,latest,old])),[latest,old]);
 for(const invalid of ['{','null','{}',JSON.stringify([row('2026-02-31')]),JSON.stringify([row('2026-11-20'),null])])assert.throws(()=>parseStoredIndex(invalid),/Stored report index/);
});
test('corrupt index never becomes a successful empty response or a replacement publication',async()=>{
 const invalid='{"broken":true}',kv=memory([['index',invalid]]);
 let calls=0;
 const env={REPORTS:kv,AI:{async run(){calls++;throw Error('not reached')}}};
 for(const route of ['index','latest']){
  const res=await publisher.fetch(new Request('https://publisher.test/v1/'+route),env);
  assert.equal(res.status,503);assert.equal(res.headers.get('cache-control'),'no-store');
 }
 const result=await publish(env,friday);
 assert.equal(result.status,'held_for_review');assert.match(result.reason,/Stored report index/);
 assert.equal(calls,0);assert.equal(kv.map.get('index'),invalid);assert.ok(!kv.writes.includes('article:2026-11-06'));
});
test('repairing an older article is idempotent and never replaces the latest edition',async()=>{
 const date='2026-11-06',raw=JSON.stringify(article(date,'Older')),latest=row('2026-11-20','Newer');
 const kv=memory([['index',JSON.stringify([latest])],['article:'+date,raw]]);
 const env={REPORTS:kv,AI:{async run(){throw Error('must not regenerate')}}};
 assert.equal((await publish(env,friday)).status,'already_published');
 assert.equal((await publish(env,friday)).status,'already_published');
 assert.equal(kv.map.get('article:'+date),raw);assert.ok(!kv.writes.includes('article:'+date));
 const index=JSON.parse(kv.map.get('index'));
 assert.deepEqual(index.map(x=>x.date),['2026-11-20',date]);
 const res=await publisher.fetch(new Request('https://publisher.test/v1/latest'),env);
 assert.equal((await res.json()).report.commander,'Newer');
 const saved=await publisher.fetch(new Request('https://publisher.test/v1/report?date='+date),env);
 assert.deepEqual(await saved.json(),{report:article(date,'Older')});
 const missing=await publisher.fetch(new Request('https://publisher.test/v1/report?date=2026-10-30'),env);
 assert.equal(missing.status,404);
 const bad=await publisher.fetch(new Request('https://publisher.test/v1/report?date=2026-02-31'),env);
 assert.equal(bad.status,400);
});
test('publication holds on malformed or misdated article records without rewriting the archive',async()=>{
 const date='2026-11-06',key='article:'+date,index=JSON.stringify([row('2026-11-20')]);
 for(const raw of ['{','null',JSON.stringify(article('2026-11-13')),JSON.stringify({...article(date),sections:{}})]){
  const kv=memory([['index',index],[key,raw]]);
  const env={REPORTS:kv,AI:{async run(){assert.fail('Must not regenerate an existing record')}}};
  const res=await publisher.fetch(new Request('https://publisher.test/v1/report?date='+date),env);
  assert.equal(res.status,503);
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert.equal(res.headers.get('retry-after'),'300');
  assert.deepEqual(await res.json(),{error:'Publication temporarily unavailable'});
  const result=await publish(env,friday);
  assert.equal(result.status,'held_for_review');
  assert.match(result.reason,/Stored article/);
  assert.equal(kv.map.get('index'),index);
  assert.equal(kv.map.get(key),raw);
  assert.deepEqual(kv.writes,['last-status']);
 }
});
test('outline quality checks reject invented candidates, duplicate evidence and impossible theme before article generation',()=>{
 const pool=[{name:'Real Leader'}],good={commander:'Real Leader',usualBuild:'Control',theme:'Artifact token value',hook:'Try a different plan',selectionReason:'Clear alternative',supportCards:Array.from({length:7},(_,i)=>'Card '+i)};
 assert.deepEqual(proposalIssues(good,pool),[]);
 assert.match(proposalIssues({...good,commander:'Invented',theme:'One two three four five six seven',hook:'infinite mana',supportCards:Array(7).fill('Card A'),selectionReason:''},pool).join('\n'),/nonexistent candidate/);
 const issues=proposalIssues({...good,theme:'One two three four five six seven',hook:'infinite mana',supportCards:Array(7).fill('Card A'),selectionReason:''},pool);
 for(const expected of ['Invalid selectionReason','theme must be 2 to 6 words','theme or hook promises infinite effects','Invalid evidence card list'])assert.ok(issues.includes(expected));
});

test('over-long outline text is trimmed to fit instead of losing the week (Dec 4 2026 miss)',()=>{
 const pool=[{name:'Real Leader'}];
 const hook='Barrin draws a card when a permanent returns to your hand. Ninjutsu returns an attacker every combat, so the ninjas pay for themselves. '+'Extra words keep going past the layout limit. '.repeat(3);
 const reason='Most lists bounce opponents. '.repeat(12);
 const tidy=tidyProposal({commander:'Real Leader',usualBuild:'Approximate: '+'tempo '.repeat(20),theme:'Ninja tuition',hook,selectionReason:reason,supportCards:Array.from({length:7},(_,i)=>'Card '+i)});
 assert.deepEqual(proposalIssues(tidy,pool),[]);
 assert.ok(tidy.hook.length<=210&&tidy.hook.endsWith('.'),tidy.hook);
 assert.ok(tidy.selectionReason.length<=220&&tidy.selectionReason.endsWith('.'));
 assert.ok(tidy.usualBuild.length<=70&&tidy.usualBuild.endsWith('…'));
 assert.equal(fitText('Short and fine.',210),'Short and fine.');
 assert.equal(fitText('x'.repeat(300),20).length,20);
 assert.equal(tidyProposal({hook:''}).hook,'','empty fields are still rejected by proposalIssues');
});
test('catch-up retries research only while that Friday report is missing',async()=>{
 const noon=new Date('2026-12-04T18:00:00Z'),date='2026-12-04';
 const done=memory([['index',JSON.stringify([row(date)])],['article:'+date,JSON.stringify(article(date))]]);
 const skip=await publish({REPORTS:done,AI:{async run(){assert.fail('must not regenerate a published week')}}},noon);
 assert.equal(skip.status,'already_published');
 const old=globalThis.fetch;let lookups=0;
 globalThis.fetch=async()=>{lookups++;return new Response('{}',{status:503})};
 let missing;
 try{missing=await publish({REPORTS:memory([['index',JSON.stringify([row('2026-11-27')])]]),AI:{async run(){throw Error('model offline')}}},noon)}
 finally{globalThis.fetch=old}
 assert.equal(missing.status,'held_for_review');
 assert.ok(lookups>0,'a missing week is researched again');
 assert.equal(missing.date,date);
 assert.equal((await publish({REPORTS:memory(),AI:{}},new Date('2026-12-04T20:00:00Z'))).status,'not_release_window');
});
