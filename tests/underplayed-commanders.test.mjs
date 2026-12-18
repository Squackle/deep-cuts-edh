import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const html=readFileSync('underplayed-commanders.html','utf8');
const weekly=readFileSync('src/weekly-rescue-editions.js','utf8');
const cards=[...html.matchAll(/<article class="budget-card" id="([a-z0-9-]+)">([\s\S]*?)<\/article>/g)];

test('underplayed hub is a crawlable static page with one H1 and a self-canonical',()=>{
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
 assert.match(html,/<link rel="canonical" href="https:\/\/deepcutsedh\.com\/underplayed-commanders">/);
 assert.ok(!/noindex/.test(html));
 assert.ok(!/<script(?![^>]*(?:header-profile\.js|application\/ld\+json|pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js))/.test(html),'Article content must not depend on page scripts');
 assert.match(readFileSync('sitemap.xml','utf8'),/<loc>https:\/\/deepcutsedh\.com\/underplayed-commanders<\/loc>/);
});
test('every roster entry explains play, popularity and pitfalls, and links to a real report',()=>{
 assert.equal(cards.length,9);
 const ld=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
 assert.equal(ld.mainEntity.numberOfItems,cards.length);
 assert.deepEqual(ld.mainEntity.itemListElement.map(x=>x.url.split('#')[1]),cards.map(c=>c[1]));
 let previous=Infinity;
 for(const [,id,body] of cards){
  for(const part of ['How it plays:','Why it\'s overlooked:','Watch out for:'])assert.ok(body.includes(part),id+' missing '+part);
  const rank=Number(body.match(/EDHREC RANK ([\d,]+)/)[1].replace(/,/g,''));
  assert.ok(rank<=previous,id+' is out of least-played-first order');previous=rank;
  const href=body.match(/class="budget-read" href="([^"]+)"/)[1];
  if(href.startsWith('/reports/'))assert.ok(existsSync(href.slice(1)+'.html'),href+' report file missing');
  else{
   const date=href.match(/^\/rescues\/(\d{4}-\d{2}-\d{2})$/)?.[1];
   assert.ok(date,href+' is not a dated weekly report');
   // 2026-10-30 lives only in the publisher KV archive (verified live 2026-11-28).
   assert.ok(date==='2026-10-30'||weekly.includes(`date:'${date}'`),href+' has no editorial entry');
  }
 }
});
test('Commanders navigation points to the hub on every public page while #archive stays for bookmarks',()=>{
 for(const file of ['index.html','rescues.html','games.html','matchmaker.html','reports/commander-mustard.html','games/cold-case.html']){
  const page=readFileSync(file,'utf8');
  assert.ok(page.includes('<a href="/underplayed-commanders">COMMANDERS</a>')||page.includes('<a href="/underplayed-commanders" aria-current="page">COMMANDERS</a>'),file);
  assert.ok(!page.includes('href="/#archive">COMMANDERS'),file+' still points Commanders at the homepage archive');
 }
 assert.match(readFileSync('index.html','utf8'),/id="archive"/);
 assert.match(readFileSync('src/weekly-rescues-html.js','utf8'),/href="\/underplayed-commanders">COMMANDERS/);
});
