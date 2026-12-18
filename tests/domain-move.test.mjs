import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {domainMove,carryOver,carryItems,safePath,CANONICAL_ORIGIN,LEGACY_ORIGIN} from "../src/domain-move.js";
import {onRequest} from "../functions/_middleware.js";

const nav={"Sec-Fetch-Mode":"navigate","Sec-Fetch-Dest":"document"};

test("crawlers get a 301 from the old address to the same page on deepcutsedh.com",()=>{
 const r=domainMove(new Request(LEGACY_ORIGIN+"/games/stackbreaker?daily=1"));
 assert.equal(r.status,301);
 assert.equal(r.headers.get("Location"),CANONICAL_ORIGIN+"/games/stackbreaker?daily=1");
 assert.equal(domainMove(new Request(LEGACY_ORIGIN+"/robots.txt",{method:"HEAD"})).status,301);
});

test("a person's first visit gets the one-time hand-off page, repeat visits get the 301",()=>{
 const first=domainMove(new Request(LEGACY_ORIGIN+"/library?q=1",{headers:nav}));
 assert.equal(first.status,200);
 assert.equal(first.headers.get("X-Robots-Tag"),"noindex");
 assert.match(first.headers.get("Content-Security-Policy"),/form-action https:\/\/deepcutsedh\.com/);
 const again=domainMove(new Request(LEGACY_ORIGIN+"/library",{headers:{...nav,Cookie:"x=1; dc_moved=1"}}));
 assert.equal(again.status,301);
 const forced=domainMove(new Request(LEGACY_ORIGIN+"/library?carry=1",{headers:{...nav,Cookie:"dc_moved=1"}}));
 assert.equal(forced.status,200);
});

test("hand-off page posts to the new domain and lands on the same page",async()=>{
 const html=await domainMove(new Request(LEGACY_ORIGIN+"/deck-check?x=%3Cb%3E",{headers:nav})).text();
 assert.match(html,/action="https:\/\/deepcutsedh\.com\/carry-over"/);
 assert.match(html,/name="to" value="\/deck-check\?x=%3Cb%3E"/);
 assert.match(html,/<link rel="canonical" href="https:\/\/deepcutsedh\.com\/deck-check\?x=%3Cb%3E">/);
 assert.ok(!html.includes("<b>"));
});

test("API calls, webhooks and preview builds stay where they are",()=>{
 for(const req of [
  new Request(LEGACY_ORIGIN+"/api/kofi-webhook",{method:"POST",body:"x"}),
  new Request(LEGACY_ORIGIN+"/api/community?action=challenges"),
  new Request(LEGACY_ORIGIN+"/games/hive-run/api/leaderboard"),
  new Request(LEGACY_ORIGIN+"/community",{method:"POST",body:"x"}),
  new Request("https://532c7468.deep-cuts-edh.pages.dev/"),
  new Request(CANONICAL_ORIGIN+"/")
 ])assert.equal(domainMove(req),null,req.url);
});

test("www goes to the bare domain",()=>{
 const r=domainMove(new Request("https://www.deepcutsedh.com/rescues?a=1"));
 assert.equal(r.status,301);assert.equal(r.headers.get("Location"),CANONICAL_ORIGIN+"/rescues?a=1");
 assert.equal(domainMove(new Request("https://www.deepcutsedh.com/api/x",{method:"POST",body:"x"})).status,308);
});

test("middleware applies the move before anything else",async()=>{
 const r=await onRequest({request:new Request(LEGACY_ORIGIN+"/"),env:{},next:()=>{throw Error("should not reach the page")},waitUntil(){}});
 assert.equal(r.status,301);
});

test("carry-over only accepts the old address and only saved site data",async()=>{
 const post=(origin,fields)=>new Request(CANONICAL_ORIGIN+"/carry-over",{method:"POST",headers:{Origin:origin,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams(fields)});
 assert.equal((await carryOver(post("https://evil.example",{to:"/",data:"{}"}))).status,403);
 const r=await carryOver(post(LEGACY_ORIGIN,{to:"/games?x=1",data:JSON.stringify({"dc-profile-key":"k</script>","deepcuts-deck-v1":"[]","other":"no","dc-stackbreaker-scryfall-cards-v1":"cache","hive-mode-v1":"7"})}));
 assert.equal(r.status,200);
 assert.match(r.headers.get("Content-Security-Policy"),/script-src 'nonce-/);
 const html=await r.text();
 const data=JSON.parse(html.match(/<script type="application\/json" id="c">(.*?)<\/script>/s)[1]);
 assert.deepEqual(data,{to:"/games?x=1",items:{"dc-profile-key":"k</script>","deepcuts-deck-v1":"[]","hive-mode-v1":"7"}});
 assert.ok(!html.includes("k</script>"));
 assert.match(html,/localStorage\.getItem\(k\)===null/,"never overwrites data already on the new domain");
});

test("carry-over refuses off-site destinations",()=>{
 for(const bad of ["//evil.example","https://evil.example/","javascript:alert(1)","/\\evil","", "/ok\nx"])assert.equal(safePath(bad),"/",bad);
 assert.equal(safePath("/rescues/2026-10-30?a=b"),"/rescues/2026-10-30?a=b");
 assert.deepEqual(carryItems("not json"),{});
 assert.deepEqual(carryItems("[1]"),{});
});

test("no public page, feed or sitemap still points at the old address",()=>{
 for(const f of ["sitemap.xml","robots.txt","index.html","games.html","src/share-card.js","src/rescue-report-feed.js","functions/sitemap-weekly.xml.js","workers/weekly-rescue-publisher.js"])
  assert.ok(!fs.readFileSync(f,"utf8").includes("deep-cuts-edh.pages.dev"),f);
 assert.match(fs.readFileSync("robots.txt","utf8"),/Sitemap: https:\/\/deepcutsedh\.com\/sitemap\.xml/);
});

test("both inline scripts run: hand-off copies saved data, carry-over writes only missing keys",async()=>{
 const store=new Map([["dc-profile-key","abc"],["deepcuts-deck-v1","[1]"],["dc-stackbreaker-scryfall-cards-v1","big"],["unrelated","x"]]);
 const localStorage={get length(){return store.size},key:i=>[...store.keys()][i],getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v))};
 const html=await domainMove(new Request(LEGACY_ORIGIN+"/",{headers:nav})).text();
 const script=html.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
 const field={value:""};let submitted=false,cookie="";
 const document={getElementById:id=>id==="d"?field:{submit(){submitted=true}},set cookie(v){cookie=v}};
 new Function("localStorage","document","location",script)(localStorage,document,{replace(){throw Error("should post")}});
 assert.ok(submitted);assert.match(cookie,/^dc_moved=1;.*Secure/);
 assert.deepEqual(JSON.parse(field.value),{"dc-profile-key":"abc","deepcuts-deck-v1":"[1]"});

 const r=await carryOver(new Request(CANONICAL_ORIGIN+"/carry-over",{method:"POST",headers:{Origin:LEGACY_ORIGIN,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({to:"/library",data:field.value})}));
 const out=await r.text();
 const json=out.match(/<script type="application\/json" id="c">([\s\S]*?)<\/script>/)[1];
 const inline=out.match(/<script nonce="[^"]+">([\s\S]*?)<\/script>/)[1];
 const fresh=new Map([["deepcuts-deck-v1","[9]"]]);let went="";
 new Function("localStorage","document","location",inline)(
  {getItem:k=>fresh.has(k)?fresh.get(k):null,setItem:(k,v)=>fresh.set(k,v)},
  {getElementById:()=>({textContent:json})},{replace:u=>{went=u}});
 assert.equal(went,"/library");
 assert.equal(fresh.get("dc-profile-key"),"abc");
 assert.equal(fresh.get("deepcuts-deck-v1"),"[9]");
});
