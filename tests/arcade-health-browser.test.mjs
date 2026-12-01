import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import http from "node:http";
import {launchBrowser} from "./helpers/browser.mjs";
import {onRequestGet as dailyGet,onRequestPost as dailyPost} from "../functions/api/daily-games.js";
import {onRequestGet as arcaneGet,onRequestPost as arcanePost} from "../functions/api/arcane-games.js";

const root=process.cwd();
function staticServer(){
 const server=http.createServer((req,res)=>{
  const parsed=new URL(req.url,"http://localhost");
  let pathname=decodeURIComponent(parsed.pathname);
  if(pathname==="/")pathname="/index.html";
  if(!path.extname(pathname))pathname+=".html";
  const filename=path.resolve(root,"."+pathname);
  if(!filename.startsWith(root+path.sep))return res.writeHead(403).end();
  try{
   const body=fs.readFileSync(filename);
   const type=path.extname(filename)===".css"?"text/css":path.extname(filename)===".js"?"text/javascript":"text/html";
   res.writeHead(200,{"Content-Type":type,"Cache-Control":"no-store"}).end(body);
  }catch{res.writeHead(404).end("Not found")}
 });
 return new Promise(resolve=>server.listen(0,"127.0.0.1",()=>resolve({server,origin:"http://127.0.0.1:"+server.address().port})));
}
function env(){
 const db={prepare(){return{bind(){return this},async first(){return null},async all(){return{results:[]}},async run(){return{meta:{changes:1}}}}}};
 return {DB:db};
}
async function routeApi(page,origin){
 await page.route("**/api/daily-games*",async route=>{
  const req=route.request();
  const request=new Request(req.url(),{method:req.method(),headers:{"cf-connecting-ip":"198.51.100.40",origin,...(req.method()==="POST"?{}:{})},...(req.method()==="POST"?{body:req.postData()}:{})});
  const response=await (req.method()==="POST"?dailyPost:dailyGet)({request,env:env()});
  await route.fulfill({status:response.status,contentType:"application/json",body:await response.text()});
 });
 await page.route("**/api/arcane-games*",async route=>{
  const req=route.request();
  const request=new Request(req.url(),{method:req.method(),headers:{origin,"cf-connecting-ip":"198.51.100.40"},...(req.method()==="POST"?{body:req.postData()}:{})});
  const response=await (req.method()==="POST"?arcanePost:arcaneGet)({request,env:env()});
  await route.fulfill({status:response.status,contentType:"application/json",body:await response.text()});
 });
 await page.route("**/api/site-presence*",route=>route.fulfill({status:200,contentType:"application/json",body:'{"online":1}'}));
}

test("Board Space keeps the tile, Ladder Enter does not open preview",{timeout:90000},async t=>{
 const {server,origin}=await staticServer();
 t.after(()=>new Promise(r=>server.close(r)));
 const browser=await launchBrowser();
 t.after(()=>browser.close());
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 const errors=[];
 page.on("pageerror",error=>errors.push(String(error)));
 await routeApi(page,origin);
 await page.goto(origin+"/games/conspiracy-board.html?practice=4242",{waitUntil:"domcontentloaded"});
 const tile=page.locator(".arcane-card button").first();
 await tile.waitFor();
 const name=await tile.innerText();
 await tile.focus();
 await page.keyboard.press("Space");
 const focused=await page.evaluate(()=>({tag:document.activeElement?.tagName,text:document.activeElement?.textContent,cls:document.activeElement?.className||""}));
 assert.equal(focused.text,name);
 assert.equal(focused.tag,"BUTTON");
 assert.equal(await page.locator(".skip-link").evaluate(node=>document.activeElement===node),false);
 assert.match(await page.locator("#arcaneMessage").innerText(),new RegExp(name));
 await page.keyboard.press("Space");
 assert.equal(await page.evaluate(()=>document.activeElement?.textContent),name);

 await page.goto(origin+"/games/obscurity-ladder.html?practice=5151",{waitUntil:"domcontentloaded"});
 const down=page.locator('#ladderRow0 button[data-move="down"]');
 await down.waitFor();
 await down.focus();
 await page.keyboard.press("Enter");
 const after=await page.evaluate(()=>({
  preview:document.activeElement?.classList.contains("games-card-peek")||false,
  move:document.activeElement?.classList.contains("games-move")||false,
  message:document.getElementById("gameMessage")?.textContent||""
 }));
 assert.equal(after.preview,false);
 assert.equal(after.move,true);
 assert.match(after.message,/Moved .+ down to /);
 assert.deepEqual(errors,[]);
});
