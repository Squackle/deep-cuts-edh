import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const page=read('games/stackbreaker/final-turn/index.html');
const game=read('games/stackbreaker/final-turn/play.html');
const app=read('games/stackbreaker/final-turn/app.js');
const hub=read('games.html'),daily=read('games/stackbreaker.html'),headers=read('_headers');
const header=x=>x.match(/<header class="site-header">[\s\S]*?<\/header>/)?.[0];
const footer=x=>x.match(/<footer class="site-footer">[\s\S]*?<\/footer>/)?.[0];
test('Final Turn page uses the shared site header/footer and embeds the drill',()=>{
 assert.equal(header(page)?.replace('FINAL TURN · BETA','ONE STACK. ONE DAY.'),header(daily));
 assert.equal(footer(page),footer(daily));
 assert.ok(page.includes('src="./play.html"'));
 assert.ok(page.includes('rel="canonical" href="https://deep-cuts-edh.pages.dev/games/stackbreaker/final-turn/"'));
});
test('Drill document has no Game Lab dependencies and keeps its controls',()=>{
 for(const id of ['stack','lands','hand','mana','pass','restart','log','feedback','oppLife','myLife'])assert.ok(game.includes('id="'+id+'"'),id);
 assert.ok(game.includes('src="./app.js"')&&game.includes('href="./drill.css"'));
 assert.ok(!/\/lab\//.test(game)&&!game.includes('href="../"'));
 assert.ok(game.includes('name="robots" content="noindex,follow"'));
 assert.ok(app.includes("from '../src/final-turn-engine.js'"));
 assert.ok(fs.existsSync(new URL('../games/stackbreaker/src/final-turn-engine.js',import.meta.url)));
});
test('Arcade links, sitemap and narrow frame policy',()=>{
 assert.ok(hub.includes('href="/games/stackbreaker/final-turn/"'));
 assert.ok(daily.includes('href="/games/stackbreaker/final-turn/"'));
 assert.ok(read('sitemap.xml').includes('/games/stackbreaker/final-turn/'));
 assert.match(headers,/\/games\/stackbreaker\/final-turn\/play\.html\n  ! X-Frame-Options\n  ! Content-Security-Policy\n  X-Frame-Options: SAMEORIGIN/);
 assert.ok(!page.includes('rankedRun')&&!game.includes('stackbreaker-canonical.js'));
});
test('engine plays the opening drill to victory',async()=>{
 const {openingDrill,createDrill,tapMana,castSpell,passPriority,validateDrill}=await import('../games/stackbreaker/src/final-turn-engine.js');
 assert.deepEqual(validateDrill(openingDrill),[]);
 let s=createDrill(openingDrill);
 s=passPriority(castSpell(tapMana(tapMana(s,'island-a'),'island-b'),'Counterspell','enemy-bolt'));
 s=passPriority(passPriority(passPriority(s)));
 s=passPriority(castSpell(tapMana(s,'mountain-a'),'Lava Spike','opponent'));
 assert.equal(s.status,'won');assert.equal(s.life.opponent,0);
});
