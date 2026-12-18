import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve,extname} from 'node:path';
import {launchBrowser} from './helpers/browser.mjs';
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
  if(u.pathname==='/api/ad-entitlement'){calls.status++;return route.fulfill({json:calls.supporter})}
  if(u.pathname.startsWith('/api/'))return route.fulfill({json:{}});
  const name=u.pathname.slice(1),file=resolve(process.cwd(),extname(name)?name:name+'.html');
  if(!file.startsWith(process.cwd()+'/'))return route.abort();
  try{return route.fulfill({contentType:types[extname(file)]||'application/octet-stream',body:readFileSync(file)})}
  catch{return route.fulfill({status:404,body:'Not found'})}
 });
}


async function check(page,list){
 await page.locator('#dcInput').fill(list);
 await page.locator('#dcCheck').click();
 await page.locator('#dcStatus').filter({hasText:/^Done\.$/}).waitFor();
}

test('Detective supporters get saved checks, compare and land odds on a phone',{timeout:60000},async()=>{
 const browser=await launchBrowser();
 try{
  const page=await browser.newPage({viewport:{width:390,height:850}});
  const calls={scryfall:0,external:[],status:0,supporter:{adFree:true,authenticated:true,verifiedEmail:true,tier:'detective'}};
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await fixture(page,calls);
  await page.goto(origin+'/deck-check',{waitUntil:'domcontentloaded'});
  await page.locator('#dcVault h2',{hasText:'Saved checks'}).waitFor();
  await check(page,decklist);
  await page.locator('#dcVault .dc-vault-row').first().waitFor();
  const odds=await page.locator('#dcHealth .dc-odds').textContent();
  assert.match(odds,/Land odds/);assert.match(odds,/\d+%/);assert.match(odds,/36 lands in 99 cards/);
  // Second version: two more lands, Cultivate out.
  await check(page,decklist.replace('35 Forest','37 Forest').replace('1 Cultivate\n',''));
  assert.equal(await page.locator('#dcVault .dc-vault-row').count(),2);
  const boxes=page.locator('#dcVault input[type=checkbox]');
  await boxes.nth(0).check();await boxes.nth(1).check();
  const compare=await page.locator('#dcVault .dc-compare').textContent();
  assert.match(compare,/2 Forest/);assert.match(compare,/Cultivate/);assert.match(compare,/36 → 38/);
  // Saves survive a reload and can be reopened and deleted.
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#dcVault .dc-vault-row').nth(1).waitFor();
  await page.locator('#dcVault .dc-vault-row').nth(1).getByRole('button',{name:'Open'}).click();
  await page.locator('#dcStatus').filter({hasText:/^Done\.$/}).waitFor();
  assert.match(await page.locator('#dcInput').inputValue(),/35 Forest/);
  await page.locator('#dcVault .dc-vault-del').first().click();
  assert.equal(await page.locator('#dcVault .dc-vault-row').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no sideways scroll at 390px');
  assert.ok(await page.evaluate(()=>!JSON.stringify(localStorage).includes('dcprofile1')),'no keys in saved checks');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
});

test('Informant gets saves without compare; non-supporters see one line and nothing is saved',{timeout:60000},async()=>{
 const browser=await launchBrowser();
 try{
  const page=await browser.newPage({viewport:{width:1200,height:900}});
  const calls={scryfall:0,external:[],status:0,supporter:{adFree:true,tier:null}};
  await fixture(page,calls);
  await page.goto(origin+'/deck-check',{waitUntil:'domcontentloaded'});
  await check(page,decklist);
  await page.locator('#dcVault .dc-vault-row').first().waitFor();
  assert.equal(await page.locator('#dcVault input[type=checkbox]').count(),0);
  assert.equal(await page.locator('#dcHealth .dc-odds').count(),0);
  assert.match(await page.locator('#dcVault').textContent(),/come with Detective/);

  const fresh=await browser.newPage({viewport:{width:390,height:850}});
  const none={scryfall:0,external:[],status:0,supporter:{adFree:false,authenticated:false}};
  await fixture(fresh,none);
  await fresh.goto(origin+'/deck-check',{waitUntil:'domcontentloaded'});
  await check(fresh,decklist);
  const pitch=fresh.locator('#dcVault .dc-vault-pitch');
  await pitch.waitFor();
  assert.equal(await pitch.locator('a').getAttribute('href'),'/supporters#tiers');
  assert.equal(await fresh.evaluate(()=>localStorage.getItem('deepcuts-deckcheck-saved-v1')),null);
  assert.equal(await fresh.locator('#dcHealth .dc-odds').count(),0);
 }finally{await browser.close()}
});
