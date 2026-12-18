// Real-browser check of the shared daily kit on today's Arcane Cipher:
// the how-to sheet opens once on a first daily and reopens from "?", and
// finishing the daily opens the results sheet with stats, countdown and Share.
// Run with: node --experimental-default-type=module --test tests/daily-kit-browser.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import {launchBrowser} from "./helpers/browser.mjs";
import {onRequestGet,onRequestPost} from "../functions/api/arcane-games.js";
import {db,wrongGuesses} from "./helpers/arcane-page.mjs";
import {cipherLetters,chicagoDate} from "../src/arcane-game-data.js";
import {buildSealedDailyPuzzle} from "../src/arcane-daily-seal.js";

const root=process.cwd();
function staticServer(){
 const server=http.createServer((req,res)=>{
  let pathname=decodeURIComponent(new URL(req.url,"http://localhost").pathname);
  if(!path.extname(pathname))pathname+=".html";
  const filename=path.resolve(root,"."+pathname);
  if(!filename.startsWith(root+path.sep))return res.writeHead(403).end();
  try{
   const body=fs.readFileSync(filename),ext=path.extname(filename);
   res.writeHead(200,{"Content-Type":ext===".css"?"text/css":ext===".js"?"text/javascript":"text/html","Cache-Control":"no-store"}).end(body);
  }catch{res.writeHead(404).end("Not found")}
 });
 return new Promise(resolve=>server.listen(0,"127.0.0.1",()=>resolve({server,origin:"http://127.0.0.1:"+server.address().port})));
}

test("Daily how-to sheet shows once, results sheet opens at the end",{timeout:90000},async t=>{
 const {server,origin}=await staticServer();
 t.after(()=>new Promise(r=>server.close(r)));
 const browser=await launchBrowser();
 t.after(()=>browser.close());
 const day=chicagoDate(),puzzle=await buildSealedDailyPuzzle("cipher",day,"");
 const guesses=wrongGuesses(cipherLetters(puzzle.word),6);
 const database=db();
 const context=await browser.newContext({viewport:{width:1280,height:900}});
 const page=await context.newPage();
 const errors=[];page.on("pageerror",e=>errors.push(String(e)));
 // Playwright tries the newest route first, so the catch-all goes in first.
 await page.route("**/api/**",route=>route.fulfill({status:200,contentType:"application/json",body:"{}"}));
 await page.route("**/api/arcane-games*",async route=>{
  const req=route.request();
  const request=new Request(req.url(),{method:req.method(),headers:{origin,"cf-connecting-ip":"198.51.100.41"},...(req.method()==="POST"?{body:req.postData()}:{})});
  const response=await (req.method()==="POST"?onRequestPost:onRequestGet)({request,env:{DB:database,TURNSTILE_SECRET:"fixture"}});
  await route.fulfill({status:response.status,contentType:"application/json",body:await response.text()});
 });
 await page.addInitScript(([key,value])=>{if(!sessionStorage.getItem("seeded")){localStorage.setItem(key,value);sessionStorage.setItem("seeded","1")}},
  ["deepcuts:arcane:cipher:"+day,JSON.stringify(guesses.slice(0,5))]);
 await page.goto(origin+"/games/arcane-cipher.html",{waitUntil:"domcontentloaded"});

 const howTo=page.locator("dialog.dk-howto");
 await howTo.waitFor({state:"visible"});
 assert.match(await howTo.innerText(),/6 tries/);
 await howTo.getByRole("button",{name:"Play"}).click();
 await howTo.waitFor({state:"detached"});

 await page.getByRole("button",{name:"Submit guess"}).waitFor();
 for(const letter of guesses[5])await page.keyboard.press(letter);
 await page.keyboard.press("Enter");
 const results=page.locator("dialog.dk-results");
 const where=()=>page.evaluate(()=>({progress:document.getElementById("arcaneProgress")?.textContent,
  message:document.getElementById("arcaneMessage")?.textContent,active:document.activeElement?.tagName,
  dialogs:[...document.querySelectorAll("dialog")].map(d=>d.className+(d.open?" open":""))}));
 try{await page.locator("#arcaneProgress",{hasText:"Done"}).waitFor({timeout:10000})}
 catch(e){throw Error("Last guess didn't finish the daily: "+JSON.stringify({...await where(),errors}))}
 try{await results.waitFor({state:"visible",timeout:10000})}
 catch(e){throw Error("Results sheet didn't open: "+JSON.stringify({...await where(),errors}))}
 const text=await results.innerText();
 assert.match(text,/Out of guesses/);
 assert.match(text,new RegExp(puzzle.word,"i"));
 assert.match(text,/Played/);
 assert.match(text,/Next puzzle\s*\d\d:\d\d:\d\d/);
 await results.getByRole("button",{name:"Share",exact:true}).click();
 await page.waitForFunction(()=>document.querySelector("dialog.dk-results .dk-said")?.textContent?.length>0);
 await results.getByRole("button",{name:"Close"}).click();
 await results.waitFor({state:"detached"});

 // A finished daily on reload: no sheet pops up again, "?" and 📊 still work.
 await page.reload({waitUntil:"domcontentloaded"});
 await page.locator(".arcane-reveal").waitFor();
 await page.waitForTimeout(1200);
 assert.equal(await page.locator("dialog.dk-sheet").count(),0);
 await page.getByRole("button",{name:"How to play"}).click();
 await howTo.waitFor({state:"visible"});
 await page.keyboard.press("Escape");
 await howTo.waitFor({state:"detached"});
 await page.getByRole("button",{name:"Show results and stats"}).click();
 await results.waitFor({state:"visible"});
 assert.match(await results.innerText(),/Played\s*1|1\s*Played/);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,"Horizontal overflow");
 assert.deepEqual(errors,[]);
});
