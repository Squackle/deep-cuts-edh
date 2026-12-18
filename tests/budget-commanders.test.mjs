import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {budgetDrafts} from '../scripts/review-budget-decks.mjs';
const html=readFileSync('budget-commanders.html','utf8');
const snapshot=JSON.parse(readFileSync('reports/budget-price-snapshot-2026-12-01.json','utf8'));
const drafts=budgetDrafts(JSON.parse(readFileSync('reports/premade-decks.json','utf8')));
const money=c=>'$'+Math.floor(c/100)+'.'+String(c%100).padStart(2,'0');
const decoded=s=>s.replace(/&#x27;/g,"'").replace(/&amp;/g,'&').replace(/&quot;/g,'"');

test('budget hub shows exactly the three reviewed 100-card budget lists',()=>{
 const shown=[...html.matchAll(/<article class="bc-deck" id="([a-z-]+)">/g)].map(m=>m[1]);
 assert.deepEqual(shown.sort(),drafts.map(d=>d.slug).sort());
 for(const draft of drafts){
  const block=html.split(`id="${draft.slug}"`)[1].split('</article>')[0];
  const plain=decoded(block.match(/<pre class="bc-import"[^>]*>([\s\S]*?)<\/pre>/)[1]);
  assert.equal(plain,draft.rows.map(r=>r.qty+' '+r.name).join('\n'),draft.slug+' page list drifted from premade-decks.json');
  assert.equal(draft.rows.reduce((n,r)=>n+r.qty,0),100);
 }
});
test('dated price snapshot matches the page and keeps every deck under $100',()=>{
 assert.equal(snapshot.retrievedAt,'2026-12-01');
 assert.match(html,/December 1, 2026/);
 for(const draft of drafts){
  const deck=snapshot.decks[draft.slug];
  assert.deepEqual(deck.cards.map(c=>c.qty+' '+c.name),draft.rows.map(r=>r.qty+' '+r.name));
  for(const card of deck.cards)assert.ok(Number.isInteger(card.unitCents)&&card.unitCents>0,card.name+' has no known price');
  const total=deck.cards.reduce((n,c)=>n+c.unitCents*c.qty,0);
  assert.equal(total,deck.totalCents);
  assert.ok(total<10000,draft.slug+' is over $100');
  assert.ok(html.split(`id="${draft.slug}"`)[1].includes('<strong>'+money(total)+'</strong>'));
 }
});
test('budget hub is static, honest about prices and linked from related pages',()=>{
 assert.ok(!/<script(?![^>]*(?:header-profile\.js|pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js))/.test(html));
 assert.match(html,/not a checkout quote/);
 assert.match(html,/exclude tax and shipping/);
 assert.match(readFileSync('sitemap.xml','utf8'),/\/budget-commanders<\/loc>/);
 for(const file of ['rescues.html','underplayed-commanders.html'])assert.ok(readFileSync(file,'utf8').includes('href="/budget-commanders"'),file);
});
