import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {applyPublishedRescues,publishedListHtml} from "../src/published-rescues.js";
import {onRequestGet} from "../functions/nominations.js";

const read=p=>fs.readFileSync(new URL("../"+p,import.meta.url),"utf8");
const archive=html=>{
 const nav=html.match(/<nav\b[^>]*aria-label="Published Commander rescue reports"[^>]*>([\s\S]*?)<\/nav>/i)[1];
 return [...nav.matchAll(/<a\b[^>]*class="[^"]*hub-case-link[^"]*"[^>]*href="([^"]+)"/gi)].map(m=>m[1]);
};
const fold=html=>html.slice(html.indexOf('class="rescue-published-fold"'),html.indexOf("</details>",html.indexOf('class="rescue-published-fold"')));

test("Nominations no longer hardcodes the published-rescue count",()=>{
 const html=read("nominations.html");
 assert.match(html,/<span id="rescuePublishedCount"><\/span>/);
 assert.doesNotMatch(fold(html),/\d+ reports/);
});

test("Published-rescue count and list are derived from the homepage archive",()=>{
 const home=read("index.html"),expected=archive(home);
 assert.ok(expected.length>4,"homepage archive should include Weekly Rescues");
 const out=fold(applyPublishedRescues(read("nominations.html"),home));
 assert.ok(out.includes('<span id="rescuePublishedCount">'+expected.length+' reports ↗</span>'));
 const listed=[...out.matchAll(/<a class="rescue-published-link" href="([^"]+)"/g)].map(m=>m[1]);
 assert.deepEqual(listed,expected);
 // Only original case files link to Community findings.
 for(const path of expected){
  const slug=path.startsWith("/reports/")?path.slice("/reports/".length):null;
  assert.equal(out.includes('href="/community?case='+slug+'&amp;evidence=1"'),!!slug,path);
 }
});

test("Unreadable archive leaves the static fallback untouched",()=>{
 const page=read("nominations.html");
 assert.equal(applyPublishedRescues(page,"<html>no archive</html>"),page);
 assert.equal(applyPublishedRescues(page,undefined),page);
});

test("Published list escapes archive titles",()=>{
 assert.match(publishedListHtml([{title:'<img src=x onerror=alert(1)>',path:"/rescues/2026-10-30"}]),/&lt;img/);
});

test("Pages Function renders the archive into /nominations and fails open",async()=>{
 const page=read("nominations.html"),home=read("index.html");
 const html=()=>new Response(page,{headers:{"Content-Type":"text/html; charset=utf-8"}});
 const ok=await onRequestGet({request:new Request("https://deep-cuts-edh.pages.dev/nominations"),next:async()=>html(),
  env:{ASSETS:{fetch:async()=>new Response(home,{headers:{"Content-Type":"text/html"}})}}});
 assert.ok((await ok.text()).includes(archive(home).length+" reports ↗"));
 const missing=await onRequestGet({request:new Request("https://deep-cuts-edh.pages.dev/nominations"),next:async()=>html(),
  env:{ASSETS:{fetch:async()=>new Response("nope",{status:404})}}});
 assert.equal(await missing.text(),page);
});
