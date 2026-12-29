import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {launchBrowser} from './helpers/browser.mjs';
async function serve(){
 const root=process.cwd();
 const server=http.createServer((req,res)=>{
  let p=new URL(req.url,'http://localhost').pathname;
  if(p==='/games')p='/games.html';
  else if(p.endsWith('/'))p+='index.html';
  else if(!path.extname(p))p+='.html';
  const file=path.resolve(root,'.'+p);
  if(!file.startsWith(root+path.sep))return res.writeHead(403).end();
  try{
   const mime={'.html':'text/html','.css':'text/css','.js':'application/javascript','.mjs':'application/javascript','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.ico':'image/x-icon'}[path.extname(file)]||'application/octet-stream';
   const bytes=fs.readFileSync(file);
   res.writeHead(200,{'Content-Type':mime}).end(bytes);
  }catch{if(!res.headersSent)res.writeHead(404);res.end('Not found')}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {server,origin:'http://127.0.0.1:'+server.address().port};
}
test('Arcade library desktop and mobile: search, all filters, sort, persistence, keyboard, real routes',{timeout:120000},async()=>{
 const {server,origin}=await serve();
 let browser;
 try{
  browser=await launchBrowser();
  for(const width of [390,1280]){
   const context=await browser.newContext({viewport:{width,height:850},reducedMotion:'reduce'});
   try{
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.route(/^https:\/\//,route=>route.abort());
    await page.goto(origin+'/games',{waitUntil:'domcontentloaded'});
    await page.locator('#arcade-library-controls').waitFor({state:'visible'});
    const visible=page.locator('.arcade-library-grid > :not([hidden])');
    const choose=async label=>page.getByRole('button',{name:label,exact:true}).click();
    assert.equal(await visible.count(),11);
    const compact=await page.evaluate(()=>{
     const grid=document.querySelector('.arcade-library-grid');
     const cards=[...grid.children].map(el=>el.getBoundingClientRect());
     const wrap=document.querySelector('.games-main>.games-wrap').getBoundingClientRect();
     return {columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,maxCardHeight:Math.max(...cards.map(c=>c.height)),wrapWidth:wrap.width,heroHeight:document.querySelector('.arcade-hub-masthead').getBoundingClientRect().height,detailsOpen:document.querySelector('.arcade-info-details').open};
    });
    assert.equal(compact.columns,width===1280?4:1);
    assert.ok(compact.maxCardHeight<420,'Compact cards at '+width+': '+compact.maxCardHeight);
    if(width===1280)assert.ok(compact.wrapWidth>=1150&&compact.heroHeight<180,'Use desktop width and compact header');
    assert.equal(compact.detailsOpen,false);
    await page.locator('.arcade-info-details>summary').click();
    assert.equal(await page.locator('.arcade-info-details').getAttribute('open'),'');
    await page.locator('.arcade-info-details>summary').click();
    assert.equal(await page.locator('#arcade-daily-links a').count(),5);
    assert.equal(await page.locator('#arcade-continue-shelf').isVisible(),false);
    for(const [filter,n] of [['Daily',5],['Campaign',5],['Strategy',6],['Action',1],['Puzzles',6],['Endless',3],['Ranked',6],['Favorites',0],['All games',11]]){
     await choose(filter);
     assert.equal(await visible.count(),n,filter+' at '+width);
    }
    const search=page.getByRole('searchbox');
    await search.fill('final turn');
    assert.equal(await visible.count(),1);
    assert.match(await visible.first().innerText(),/Stackbreaker/);
    await search.fill('no-such-game');
    assert.equal(await visible.count(),0);
    assert.ok(await page.locator('#arcade-no-results').isVisible());
    await search.fill('');
    const sort=page.getByLabel('Sort by');
    await sort.selectOption('alpha');
    const titles=await visible.locator('h2').allTextContents();
    assert.deepEqual(titles,[...titles].sort((a,b)=>a.localeCompare(b,'en')));
    await sort.selectOption('recent');
    assert.match(await visible.first().innerText(),/Austin Below/);
    await sort.selectOption('featured');
    assert.match(await visible.first().innerText(),/Hive Run/);
    await page.getByRole('button',{name:'Add Mana Heist to favorites'}).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.getByRole('button',{name:'Remove Mana Heist from favorites'}).getAttribute('aria-pressed'),'true');
    await choose('Favorites');
    assert.equal(await visible.count(),1);
    await page.reload({waitUntil:'domcontentloaded'});
    await choose('Favorites');
    assert.equal(await visible.count(),1);
    await page.getByRole('button',{name:'Remove Mana Heist from favorites'}).click();
    assert.equal(await visible.count(),0);
    await page.evaluate(()=>{
     localStorage.setItem('deepcuts:arcade-favorites:v1','["unknown","__proto__","<img src=x>"]');
     localStorage.setItem('dc-stackbreaker-last-level','4');
     localStorage.setItem('dc-mana-heist-mode-v1','heist');
     localStorage.setItem('dc-mana-heist-landfall-v2',JSON.stringify({v:2,index:7,bests:{}}));
     localStorage.setItem('deepcuts:arcade-journey:v1',JSON.stringify({version:1,entries:{'cold:practice:12':{game:'cold',mode:'practice',seed:12,day:'2026-12-07',progress:1,finished:false,updated:Date.now()}},results:[]}));
    });
    await page.reload({waitUntil:'domcontentloaded'});
    assert.ok(await page.locator('#arcade-continue-shelf').isVisible());
    assert.equal(await page.locator('#arcade-continue-links a[href="/games/cold-case?practice=12"]').count(),1);
    assert.equal(await page.locator('#arcade-continue-links a[href="/games/stackbreaker/classic/"]').count(),1);
    assert.equal(await page.locator('#arcade-continue-links a[href="/games/mana-heist/"]').count(),1);
    await choose('Favorites');
    assert.equal(await visible.count(),0);
    await choose('All games');
    assert.equal(await page.locator('.arcade-pending a').count(),0);
    assert.equal(await page.getByRole('link',{name:'Play ARCHEMANCY',exact:true}).getAttribute('href'),'/games/archemancy/');
    assert.equal(await page.getByRole('link',{name:'Play GRAFTBOUND',exact:true}).getAttribute('href'),'/games/graftbound');
    assert.equal(await page.getByRole('link',{name:'Play Mana Legends',exact:true}).getAttribute('href'),'/games/mana-legends/');
    assert.equal(await page.getByRole('link',{name:'Play Austin Below',exact:true}).getAttribute('href'),'/games/austin-below/');
    assert.equal(await page.locator('[data-stackbreaker-mode]').count(),3);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+3),'No horizontal overflow at '+width);
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.arcade-cover')].every(i=>i.getAttribute('width')==='960'&&i.getAttribute('height')==='540')));
    assert.equal(errors.length,0,errors.join('; '));
   }finally{await context.close()}
  }
  const context=await browser.newContext({javaScriptEnabled:false});
  try{
   const page=await context.newPage();
   await page.goto(origin+'/games');
   assert.equal(await page.locator('.arcade-library-grid a[href^="/games/"]').count(),13);
   assert.ok(await page.locator('.games-awards-preview').isVisible());
   assert.equal(await page.locator('#arcade-library-controls').isVisible(),false);
  }finally{await context.close()}
 }finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
});
