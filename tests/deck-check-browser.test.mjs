import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {launchBrowser} from './helpers/browser.mjs';
import {encodeDeck,podHash} from '../deck-check-core.js';
const origin='http://deckcheck.test';
const types={'.html':'text/html','.css':'text/css','.js':'application/javascript','.mjs':'application/javascript','.svg':'image/svg+xml','.png':'image/png'};
const card=(name,o={})=>({name,cmc:3,type_line:'Creature — Bear',oracle_text:'Trample',color_identity:['G'],legalities:{commander:'legal'},prices:{usd:'0.50'},edhrec_rank:5000,...o});
const known=new Map([
 card('Test Commander',{type_line:'Legendary Creature — Elf',cmc:4,color_identity:['G']}),
 card('Forest',{type_line:'Basic Land — Forest',cmc:0,oracle_text:'({T}: Add {G}.)',edhrec_rank:1}),
 card('Ancient Tomb',{type_line:'Land',cmc:0,color_identity:[],oracle_text:'{T}: Add {C}{C}. Ancient Tomb deals 2 damage to you.',edhrec_rank:200}),
 card('Cultivate',{type_line:'Sorcery',oracle_text:'Search your library for up to two basic land cards, reveal those cards, put one onto the battlefield tapped and the other into your hand, then shuffle.',edhrec_rank:20}),
 card('Circuitous Route',{type_line:'Sorcery',cmc:4,oracle_text:'Search your library for up to two basic land cards and/or Gate cards, put them onto the battlefield tapped, then shuffle.',edhrec_rank:2500,prices:{usd:'0.25'}}),
 ...Array.from({length:60},(_,i)=>card('Bear '+i))
].map(c=>[c.name.toLowerCase(),c]));
const decklist=['Commander','1 Test Commander','','Deck','1 Ancient Tomb','1 Cultivate','35 Forest',...Array.from({length:60},(_,i)=>'1 Bear '+i),'1 Mystery Card'].join('\n');

async function fixture(page,calls){
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url());
  if(u.hostname==='api.scryfall.com'&&u.pathname==='/cards/collection'){
   const ids=JSON.parse(req.postData()).identifiers;calls.scryfall++;
   assert.ok(ids.length<=75);
   const data=[],not_found=[];
   for(const id of ids){const c=known.get(id.name.toLowerCase());c?data.push(c):not_found.push(id)}
   return route.fulfill({json:{data,not_found}});
  }
  if(u.hostname==='cards.scryfall.io')return route.fulfill({status:404,body:''});
  if(u.origin!==origin)return route.abort();
  if(u.pathname==='/api/external'){
   const body=JSON.parse(req.postData());calls.external.push(body.action);
   return route.fulfill({json:{ok:true,combo:{included:[]},bracket:{bracketTag:'C',cards:[],combos:[]},warnings:[]}});
  }
  if(u.pathname.startsWith('/api/'))return route.fulfill({json:{}});
  const name=u.pathname.slice(1),file=resolve(process.cwd(),extname(name)?name:name+'.html');
  if(!file.startsWith(process.cwd()+'/'))return route.abort();
  try{return route.fulfill({contentType:types[extname(file)]||'application/octet-stream',body:readFileSync(file)})}
  catch{return route.fulfill({status:404,body:'Not found'})}
 });
}

test('Deck Check shows bracket, health and swaps for a pasted list on a phone',{timeout:45000},async()=>{
 const browser=await launchBrowser();
 try{
  const page=await browser.newPage({viewport:{width:390,height:850}});
  const calls={scryfall:0,external:[]};
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await fixture(page,calls);
  await page.goto(origin+'/deck-check',{waitUntil:'domcontentloaded'});
  await page.locator('#dcInput').fill(decklist);
  await page.locator('#dcCheck').click();
  await page.locator('#dcStatus').filter({hasText:/^Done\.$/}).waitFor();
  assert.equal(await page.locator('#dcResults').isVisible(),true);
  assert.match(await page.locator('#dcCommander').textContent(),/Test Commander/);
  assert.match(await page.locator('#dcNotes').textContent(),/Mystery Card/);
  const bracket=await page.locator('#dcBracket').textContent();
  assert.match(bracket,/Bracket 4/);assert.match(bracket,/Ancient Tomb is Permanent Fast Mana\. Clash allows none\./);
  assert.match(bracket,/Plays like 3 Clash apart from Ancient Tomb/);
  assert.match(bracket,/To play 3 Clash: cut Ancient Tomb\./);
  assert.equal(await page.getByRole('button',{name:'Rule 0 card'}).count(),1);
  assert.equal(await page.getByRole('button',{name:'Copy pod link'}).count(),1);
  const health=await page.locator('#dcHealth').textContent();
  assert.match(health,/36\/36/);
  assert.ok(await page.locator('#dcHealth .dc-fixes li').count()>=1);
  await page.locator('#dcSwaps .dc-swap').first().waitFor();
  assert.match(await page.locator('#dcSwaps').textContent(),/Cultivate[\s\S]*Circuitous Route/);
  assert.deepEqual(calls.external,['combos']);
  assert.ok(calls.scryfall>=2&&calls.scryfall<=4,'batched card lookups: '+calls.scryfall);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no sideways scroll at 390px');
  assert.deepEqual(errors,[]);
  // The pasted list survives a reload, and Clear removes it.
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#dcInput').inputValue(),decklist);
  await page.locator('#dcClear').click();
  assert.equal(await page.locator('#dcInput').inputValue(),'');
 }finally{await browser.close()}
});

test('Deck Check asks which commander when the list does not say',{timeout:45000},async()=>{
 const browser=await launchBrowser();
 try{
  const page=await browser.newPage({viewport:{width:390,height:850}});
  const calls={scryfall:0,external:[]};
  await fixture(page,calls);
  await page.goto(origin+'/deck-check',{waitUntil:'domcontentloaded'});
  const list=['35 Forest','1 Test Commander',...Array.from({length:60},(_,i)=>'1 Bear '+i),'1 Cultivate'].join('\n');
  await page.locator('#dcInput').fill(list);
  await page.locator('#dcCheck').click();
  await page.getByRole('button',{name:'Test Commander'}).waitFor();
  assert.deepEqual(calls.external,[],'no combo check before a commander is chosen');
  await page.getByRole('button',{name:'Test Commander'}).click();
  await page.locator('#dcCommander strong',{hasText:'Test Commander'}).waitFor();
  await page.waitForFunction(()=>document.querySelector('#dcBracket')?.textContent.includes('Bracket'));
  assert.deepEqual(calls.external,['combos']);
 }finally{await browser.close()}
});

test('A pod link opens and checks the shared list without replacing the saved one',{timeout:45000},async()=>{
 const browser=await launchBrowser();
 try{
  const page=await browser.newPage({viewport:{width:390,height:850}});
  const calls={scryfall:0,external:[]};
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await fixture(page,calls);
  await page.goto(origin+'/deck-check',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>localStorage.setItem('deepcuts-deckcheck-v1','my own list'));
  const hash=podHash(await encodeDeck(decklist));
  await page.goto(origin+'/deck-check'+hash,{waitUntil:'domcontentloaded'});
  await page.locator('#dcStatus').filter({hasText:/^Done\.$/}).waitFor();
  assert.match(await page.locator('#dcCommander').textContent(),/Test Commander/);
  assert.match(await page.locator('#dcBracket').textContent(),/Bracket 4/);
  assert.equal(await page.evaluate(()=>localStorage.getItem('deepcuts-deckcheck-v1')),'my own list');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
