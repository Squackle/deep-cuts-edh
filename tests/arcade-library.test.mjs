import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const html=fs.readFileSync('games.html','utf8');
const grid=html.split('<div class="games-hub-grid arcade-library-grid">')[1].split('<div class="games-awards-preview"')[0];
test('Arcade library has nine unique catalog cards and original local covers',()=>{
 const ids=[...grid.matchAll(/data-library-id="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(ids,['hive','mana-heist','stackbreaker','cold','ladder','cipher','board','graftbound','archemancy']);
 for(const [,src] of grid.matchAll(/src="(\/assets\/arcade-covers\/[^"]+)"/g)){
  const svg=fs.readFileSync('.'+src,'utf8');
  assert.match(svg,/<svg\b/);
  assert.doesNotMatch(svg,/<script\b|<foreignObject\b|\bon\w+\s*=/i);
 }
 assert.equal((grid.match(/class="arcade-cover"/g)||[]).length,5);
});
test('Unreleased games are discoverable but not promoted as playable or indexed',()=>{
 for(const card of grid.matchAll(/<article class="arcade-pending">([\s\S]*?)<\/article>/g)){
  assert.match(card[1],/NOT PLAYABLE HERE/);
  assert.doesNotMatch(card[1],/<a\b|<button\b/);
 }
 assert.equal((grid.match(/class="arcade-pending"/g)||[]).length,1);
 const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
 assert.equal(schema.hasPart.length,10);
 assert.ok(schema.hasPart.every(p=>!(/graftbound|archamancy/i.test(p.url))));
 assert.ok(schema.hasPart.some(p=>p.url==="https://deep-cuts-edh.pages.dev/games/archemancy/"));
 assert.match(grid,/href="\/games\/archemancy\/" aria-label="Play ARCHEMANCY"/);
 assert.ok(fs.existsSync("games/archemancy/index.html"));
 assert.doesNotMatch(grid,/aggregateRating|reviewCount/);
});
test('Catalog retains independently crawlable play and practice destinations',()=>{
 for(const path of ['/games/hive-run/','/games/mana-heist/','/games/stackbreaker','/games/stackbreaker/classic/','/games/stackbreaker/final-turn/','/games/cold-case','/games/obscurity-ladder','/games/arcane-cipher','/games/conspiracy-board','/games/archemancy/']){
  assert.ok(grid.includes('href="'+path+'"'),path);
 }
 for(const id of ['cold','ladder','cipher','board'])assert.ok(grid.includes('data-random-practice="'+id+'"'));
 assert.match(html,/class="games-awards-preview"/);
 assert.match(html,/rel="canonical" href="https:\/\/deep-cuts-edh\.pages\.dev\/games"/);
 assert.match(html,/src="\/arcade-journey\.js"/);
});
test('Enhancement does not render untrusted HTML, transmit data or clear saves',()=>{
 const js=fs.readFileSync('arcade-library.js','utf8');
 assert.doesNotMatch(js,/innerHTML|outerHTML|insertAdjacentHTML|fetch\(|sendBeacon|localStorage\.clear\(|\/api\//);
 assert.match(js,/known\.has\(id\)/);
 assert.match(js,/raw\.length>4096/);
 assert.match(js,/dc-stackbreaker-last-level/);
 assert.match(js,/dc-mana-heist-landfall-v2/);
});
