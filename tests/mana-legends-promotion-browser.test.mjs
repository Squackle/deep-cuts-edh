import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import {launchBrowser} from './helpers/browser.mjs';
import {freshRun} from '../games/mana-legends/play/autobattler/economy.mjs';
import {PROFILE_KEY,freshProfile} from '../games/mana-legends/play/autobattler/profile.mjs';
import {SAVE_KEY} from '../games/mana-legends/play/autobattler/save.mjs';

const root=process.cwd();
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png','.json':'application/json','.woff2':'font/woff2','.txt':'text/plain'};
async function serve(){
 const server=createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');let p=resolve(root,'.'+decodeURIComponent(url.pathname));
   if(!p.startsWith(root+sep)){res.writeHead(403).end();return;}
   if(url.pathname.endsWith('/'))p=resolve(p,'index.html');
   const internal=/^\/games\/mana-legends\/play\/(?:index\.html)?$/.test(url.pathname);
   res.writeHead(200,{'Content-Type':types[extname(p)]||'application/octet-stream','X-Frame-Options':internal?'SAMEORIGIN':'DENY','Content-Security-Policy':internal?"frame-ancestors 'self'":"frame-ancestors 'none'"});
   res.end(await readFile(p));
  }catch{if(!res.headersSent)res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {server,origin:'http://127.0.0.1:'+server.address().port};
}
function preparedSave(){
 const save=freshRun(21);
 save.coachSeen=true;save.commander='edgar-markov';save.mana=12;save.nextId=3;
 save.bench=[{instanceId:'u1',cardId:'llanowar-elves',star:1},{instanceId:'u2',cardId:'llanowar-elves',star:1}];
 save.shop[0]={cardId:'llanowar-elves',sold:false};
 return save;
}

test('Mana Legends in the Arcade: site template, a full round inside the frame, no server calls',{timeout:120000},async()=>{
 const {server,origin}=await serve();let browser;
 try{
  browser=await launchBrowser();
  for(const [viewport,touch] of [[{width:1280,height:850},false],[{width:844,height:390},true]]){
   const page=await browser.newPage({viewport,hasTouch:touch,isMobile:touch,reducedMotion:'reduce'});
   const errors=[],api=[];
   page.on('pageerror',e=>errors.push(String(e)));
   page.on('request',r=>{if(new URL(r.url()).pathname.startsWith('/api/mana-legends'))api.push(r.url());});
   await page.route(/^https:\/\//,r=>r.abort());
   await page.addInitScript(({saveKey,profileKey,save,profile})=>{
    if(sessionStorage.getItem('seeded'))return;sessionStorage.setItem('seeded','1');
    localStorage.setItem(saveKey,JSON.stringify(save));localStorage.setItem(profileKey,JSON.stringify(profile));
   },{saveKey:SAVE_KEY,profileKey:PROFILE_KEY,save:preparedSave(),profile:{...freshProfile(5),tutorial:'skipped'}});
   await page.goto(origin+'/games/mana-legends/');
   // Same as tapping PLAY MANA LEGENDS: the game fills the screen.
   await page.evaluate(()=>{document.documentElement.style.scrollBehavior='auto';document.getElementById('mana-legends-play').scrollIntoView({block:'start'});});
   const stage=await page.locator('#mana-legends-play').boundingBox();
   assert.ok(stage.y<=1&&stage.height>=viewport.height-1,'game frame fills the screen: '+JSON.stringify(stage));
   assert.equal(await page.locator('header.site-header').count(),1);
   assert.equal(await page.locator('footer.site-footer').count(),1);
   const frame=page.frameLocator('iframe[title="Mana Legends game"]');
   await frame.getByRole('button',{name:/^Buy Llanowar Elves for 1 mana, shop 1/}).click();
   const merged=frame.getByRole('button',{name:/Llanowar Elves, 2 stars/});
   await merged.waitFor();
   await merged.click();
   await frame.getByRole('button',{name:'Place on front, column 1'}).click();
   await frame.getByRole('button',{name:'Fight',exact:true}).click();
   const skip=frame.getByRole('button',{name:'Skip to result'});
   if(await skip.count())await skip.click();
   await frame.getByText('MVP',{exact:true}).waitFor();
   await frame.getByRole('button',{name:'Next round'}).click();
   await frame.getByText('Round 2',{exact:true}).waitFor();
   await frame.getByRole('button',{name:'Menu',exact:true}).click();
   await frame.getByRole('navigation',{name:'Menu'}).getByRole('button',{name:/^Leaderboard/}).click();
   await frame.getByText('Your commanders by mastery').waitFor();
   assert.equal(await frame.getByRole('button',{name:'Lab players'}).count(),0);
   await frame.getByRole('button',{name:'Close',exact:true}).click();
   assert.equal(await frame.locator('a.home-back').getAttribute('href'),'/games');
   assert.equal(await frame.locator('a.home-back').getAttribute('target'),'_top');
   assert.equal(await frame.locator('[name=display-name]').isVisible(),false);
   assert.ok(await page.evaluate(k=>!!localStorage.getItem(k),PROFILE_KEY));
   // Full screen toggle, last: headless Chromium's viewport emulation can misreport click points after a native full screen exit.
   // Native where the browser allows it, otherwise the stage covers the window.
   const fsButton=page.locator('#mana-legends-play .game-fs-button');
   const fsLabel=label=>page.waitForFunction(l=>document.querySelector('#mana-legends-play .game-fs-button').getAttribute('aria-label')===l,label);
   await fsButton.click();await fsLabel('Exit full screen');
   const full=await page.locator('#mana-legends-play iframe').boundingBox();
   assert.ok(full.y<=40&&full.y+full.height>=viewport.height-1,'full screen frame fills the window: '+JSON.stringify(full));
   await fsButton.click();await fsLabel('Full screen');
   assert.equal(await page.evaluate(()=>document.documentElement.classList.contains('game-fs-lock')),false);
   assert.deepEqual(api,[],'no Game Lab API calls from the site copy');
   assert.equal(errors.length,0,errors.join('; '));
   await page.close();
  }
 }finally{await browser?.close();server.close();}
});
