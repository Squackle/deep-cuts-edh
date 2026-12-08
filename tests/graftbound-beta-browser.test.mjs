import test from 'node:test';
import assert from 'node:assert/strict';
import {launchBrowser} from './helpers/browser.mjs';
import {serve} from './helpers/graftbound-site-server.mjs';
import {d1} from './helpers/d1-sqlite.mjs';

const SCHEMA=['db/community.sql','db/community-avatar-focus.sql','db/community-bio-emoji.sql','db/portrait-and-device-sessions.sql','db/graftbound-ranked-v1.sql'];
const path='/games/graftbound-play/beta/';
async function open(page,origin){
  await page.route(origin+path,route=>route.fulfill({status:302,headers:{location:path+'?gfx=performance&live=0&anim=instant'}}));
  await page.goto(origin+'/games/graftbound');
  await page.getByRole('link',{name:'PLAY GRAFTBOUND ↓'}).click();
  await page.waitForFunction(()=>document.getElementById('frameStatus')?.hidden,null,{timeout:90000});
  const frame=page.frames().find(f=>new URL(f.url()).pathname===path);
  assert.ok(frame,'same-origin beta frame must exist');
  await page.locator('#graftboundGame').scrollIntoViewIfNeeded();
  return frame;
}
test('public unranked beta: desktop adventure and reload, mobile Daily Graft, zero ranked requests even if a synthetic flag is on',{timeout:240000},async()=>{
  const db=d1(SCHEMA);db.raw.exec('UPDATE graftbound_launch_v1 SET enabled=1'); // isolated SQLite fixture only
  const {server,origin}=await serve({db});
  const browser=await launchBrowser();
  try{
    for(const viewport of [{width:1280,height:900},{width:390,height:844}]){
      const page=await browser.newPage({viewport});
      const scoreRequests=[],errors=[];
      page.on('request',r=>{if(new URL(r.url()).pathname==='/api/graftbound')scoreRequests.push(r.method());});
      page.on('pageerror',e=>errors.push(String(e)));
      await page.route('https://**',r=>r.abort());
      const frame=await open(page,origin);
      assert.equal(await page.locator('header.site-header').count(),1);
      assert.equal(await page.locator('footer.site-footer').count(),1);
      assert.equal(await page.locator('#rankedRun').count(),0);
      assert.equal(await frame.locator('button[data-a="ranked"]').count(),0);
      assert.equal(await frame.locator('a.lab-home-link').getAttribute('href'),'/games');
      assert.equal(await frame.locator('a.lab-home-link').getAttribute('target'),'_top');
      assert.match(await frame.locator('.title-wrap .fine').textContent(),/1\.15\.0-beta/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
      const start=frame.locator('button[data-a="new"]');
      // A real pointer click must work after scrolling the public play area into view.
      await start.scrollIntoViewIfNeeded();
      const target=await start.boundingBox();
      assert.ok(target && target.y>=0 && target.y+target.height<=viewport.height,'primary action fits the browser viewport: '+JSON.stringify(target));
      if(viewport.width>600){
        await start.click();
        if(await frame.locator('[data-a="embark"]').isVisible()) await frame.locator('[data-a="embark"]').click();
        await frame.locator('#screen [data-go]').click();
        await frame.waitForFunction(()=>window.__LC?.mode==='map');
        assert.ok(await frame.evaluate(()=>localStorage.getItem('deepcutsedh.livingcard.run')));
        await page.reload();
        await page.getByRole('link',{name:'PLAY GRAFTBOUND ↓'}).click();
        await page.waitForFunction(()=>document.getElementById('frameStatus')?.hidden,null,{timeout:90000});
        const current=page.frames().find(f=>new URL(f.url()).pathname===path);
        assert.equal(await current.locator('button[data-a="continue"]').count(),1);
        await page.locator('#graftboundGame').scrollIntoViewIfNeeded();
        await current.locator('button[data-a="continue"]').click();
        await current.waitForFunction(()=>window.__LC?.mode==='map');
        assert.ok(await current.locator('[data-node][tabindex="0"]').count()>0);
      }else{
        await frame.locator('button[data-a="daily"]').click();
        assert.match(await frame.locator('#modal').textContent(),/midnight UTC/);
        await frame.locator('#modal [data-go]').click();
        await frame.waitForFunction(()=>window.__LC?.run?.daily && window.__LC.mode==='map');
        assert.ok(await frame.evaluate(()=>localStorage.getItem('deepcutsedh.livingcard.run')));
      }
      assert.deepEqual(scoreRequests,[]);assert.deepEqual(errors,[]);
      await page.close();
    }
    assert.equal(db.raw.prepare('SELECT COUNT(*) n FROM graftbound_attempts_v1').get().n,0);
  }finally{await browser.close();server.close();}
});
