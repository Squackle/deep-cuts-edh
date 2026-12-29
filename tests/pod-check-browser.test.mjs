import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {launchBrowser} from './helpers/browser.mjs';
import {encodePod,tableHash} from '../pod-check-core.js';
const origin='http://podcheck.test';
const types={'.html':'text/html','.css':'text/css','.js':'application/javascript','.mjs':'application/javascript','.svg':'image/svg+xml','.png':'image/png'};
const card=(name,o={})=>({name,cmc:3,type_line:'Creature — Bear',oracle_text:'Trample',color_identity:['G'],legalities:{commander:'legal'},prices:{usd:'0.50'},edhrec_rank:5000,...o});
const known=new Map([
 card('Elf Commander',{type_line:'Legendary Creature — Elf',cmc:4}),
 card('Bear Commander',{type_line:'Legendary Creature — Bear',cmc:4}),
 card('Tomb Commander',{type_line:'Legendary Creature — Human',cmc:4}),
 card('Forest',{type_line:'Basic Land — Forest',cmc:0,oracle_text:'({T}: Add {G}.)',edhrec_rank:1}),
 card('Ancient Tomb',{type_line:'Land',cmc:0,color_identity:[],oracle_text:'{T}: Add {C}{C}. Ancient Tomb deals 2 damage to you.',edhrec_rank:200}),
 ...Array.from({length:60},(_,i)=>card('Bear '+i))
].map(c=>[c.name.toLowerCase(),c]));
const list=(cmdr,extra=[])=>['Commander','1 '+cmdr,'','Deck',...extra,'36 Forest',...Array.from({length:60},(_,i)=>'1 Bear '+i)].join('\n');
const A=list('Elf Commander'),B=list('Bear Commander'),C=list('Tomb Commander',['1 Ancient Tomb']);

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
   calls.external.push(JSON.parse(req.postData()).action);
   return route.fulfill({json:{ok:true,combo:{included:[]},bracket:{bracketTag:'C',cards:[],combos:[]},warnings:[]}});
  }
  if(u.pathname.startsWith('/api/'))return route.fulfill({json:{}});
  const name=u.pathname.slice(1),file=resolve(process.cwd(),extname(name)?name:name+'.html');
  if(!file.startsWith(process.cwd()+'/'))return route.abort();
  try{return route.fulfill({contentType:types[extname(file)]||'application/octet-stream',body:readFileSync(file)})}
  catch{return route.fulfill({status:404,body:'Not found'})}
 });
}
async function open(viewport){
 const browser=await launchBrowser();
 const page=await browser.newPage({viewport});
 const calls={scryfall:0,external:[]},errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await fixture(page,calls);
 return {browser,page,calls,errors};
}

test('Pod Check compares three decks and names the one above the table on a phone',{timeout:60000},async()=>{
 const {browser,page,calls,errors}=await open({width:390,height:850});
 try{
  await page.goto(origin+'/deck-check',{waitUntil:'domcontentloaded'});
  await page.locator('#dcModePod').click();
  assert.equal(await page.locator('#dcInput').isVisible(),false);
  assert.match(page.url(),/#pod$/);
  await page.locator('#pcIn0').fill(A);
  await page.locator('#pcIn1').fill(B);
  await page.locator('#pcAdd').click();
  await page.locator('#pcIn2').fill(C);
  await page.locator('#pcCheck').click();
  await page.locator('#pcStatus').filter({hasText:/^Done\.$/}).waitFor();
  const out=await page.locator('#pcResults').textContent();
  assert.match(out,/Mismatched/);
  assert.match(out,/Table plays at 2 Battlecruiser/);
  assert.match(await page.locator('.pc-notes').textContent(),/C.*Cut Ancient Tomb to play 2\./);
  assert.equal(await page.locator('.pc-dot').count(),3);
  assert.equal(await page.locator('.pc-head .pc-name').count(),3);
  assert.deepEqual(calls.external,['combos','combos','combos']);
  assert.ok(calls.scryfall>=1&&calls.scryfall<=3,'one batched lookup for the table: '+calls.scryfall);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no sideways scroll at 390px');
  assert.equal(await page.getByRole('button',{name:'Copy table link'}).count(),1);
  // Lists come back after a reload, still in pod mode.
  await page.reload({waitUntil:'domcontentloaded'});
  assert.equal(await page.locator('#pcIn2').inputValue(),C);
  assert.equal(await page.locator('#pcForm').isVisible(),true);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});

test('A table link opens and checks every deck without replacing saved lists',{timeout:60000},async()=>{
 const {browser,page,calls,errors}=await open({width:1200,height:900});
 try{
  await page.goto(origin+'/deck-check',{waitUntil:'domcontentloaded'});
  await page.evaluate(()=>localStorage.setItem('deepcuts-podcheck-v1',JSON.stringify(['mine',''])));
  await page.goto(origin+'/deck-check'+tableHash(await encodePod([A,B])),{waitUntil:'domcontentloaded'});
  await page.locator('#pcStatus').filter({hasText:/^Done\.$/}).waitFor();
  assert.match(await page.locator('#pcResults').textContent(),/Even table/);
  assert.equal(await page.locator('.pc-notes').count(),0);
  assert.equal(await page.evaluate(()=>localStorage.getItem('deepcuts-podcheck-v1')),JSON.stringify(['mine','']));
  assert.deepEqual(calls.external,['combos','combos']);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});

test('Deck Check hands its deck to Pod Check, and a bad seat does not stop the rest',{timeout:60000},async()=>{
 const {browser,page,errors}=await open({width:390,height:850});
 try{
  await page.goto(origin+'/deck-check',{waitUntil:'domcontentloaded'});
  await page.locator('#dcInput').fill(C);
  await page.locator('#dcCheck').click();
  await page.locator('#dcStatus').filter({hasText:/^Done\.$/}).waitFor();
  await page.getByRole('button',{name:'👥 Pod check'}).click();
  assert.equal(await page.locator('#pcForm').isVisible(),true);
  assert.match(await page.locator('#pcIn0').inputValue(),/^Commander\n1 Tomb Commander\n\nDeck\n/);
  await page.locator('#pcIn1').fill(A);
  await page.locator('#pcAdd').click();
  await page.locator('#pcIn2').fill('1 Sol Ring\n1 Forest');
  await page.locator('#pcCheck').click();
  await page.locator('#pcStatus').filter({hasText:/^Done\.$/}).waitFor();
  assert.match(await page.locator('.pc-bad').textContent(),/✕ Only 2 cards/);
  assert.match(await page.locator('#pcResults').textContent(),/Mismatched/);
  // Back to one deck: the single check is still there.
  await page.locator('#dcModeDeck').click();
  assert.equal(await page.locator('#dcResults').isVisible(),true);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});
