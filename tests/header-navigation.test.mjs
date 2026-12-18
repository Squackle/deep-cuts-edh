import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const js=fs.readFileSync("header-profile.js","utf8"),css=fs.readFileSync("header-profile.css","utf8");
test("Desktop navigation is a progressive enhancement, not a replacement for failed JS",()=>{
 assert.match(js,/site-desktop-ready/);
 assert.match(css,/site-desktop-ready>\.primary-nav\{display:none\}/);
 assert.match(css,/\.site-desktop-navigation\{display:none\}/);
 assert.match(js,/root\.insertBefore\(desktop,nav\)/);
});
test("Five plain desktop destinations: three menus and two direct links",()=>{
 for(const group of ['["Commanders",[','["Cards",[','["Community",['])
  assert.ok(js.includes(group),"Missing grouped destination "+group);
 assert.ok(js.includes('["Deck tools","/deck","TOOLS & RESOURCES"]'));
 assert.ok(js.includes('["Games","/games","ARCADE"]'));
 assert.match(js,/site-desktop-arcade/);
 assert.match(js,/node\("details","site-desktop-group"\)/);
 assert.match(js,/node\("summary","site-desktop-trigger"\)/);
 assert.doesNotMatch(js,/section\("(?:DISCOVER|RESOURCES|CONNECT)"/,"Menu labels are sentence case");
});
test("Core site pages and the Commander tools remain reachable",()=>{
 for(const [label,href] of [["Weekly rescues","/rescues"],["Underplayed commanders","/underplayed-commanders"],["Commander matchmaker","/matchmaker"],
   ["Nominate a commander","/nominations"],["Card library","/library"],["Deep Cut Finder","/deep-cut-finder"],["Combo finder","/combos"],
   ["Set Watch","/set-watch"],["Deck Check","/deck-check"],["Deck tools","/deck"],["Games","/games"],["Community","/community"],["Members","/members"]]){
  assert.ok(js.includes('["'+label+'","'+href+'"'),"Lost navigation link "+label);
 }
 // Each fallback link a page ships maps to one menu entry, so its classes carry over.
 for(const key of ["RESCUE REPORT","COMMANDERS","CARD LIBRARY","TOOLS & RESOURCES","ARCADE","NOMINATIONS","COMMUNITY","MEMBERS' LOUNGE"])
  assert.ok(js.includes(',"'+key+'"]'),"Fallback link not mapped: "+key);
});
test("Mobile menu structure and quick links are preserved",()=>{
 for(const marker of ['site-menu-toggle','site-mobile-shortcuts','site-mobile-games',
   'site-mobile-watch','site-nav-heading','site-nav-group','site-nav-open']){
  assert.ok(js.includes(marker),"Missing mobile UI "+marker);
 }
 assert.match(js,/const mobileGroup=/);
 assert.match(js,/mobileGroup\("Decks and games"/);
 assert.match(js,/if\(!used\.has\(link\)&&!\/\^#\/\.test/,"Unknown page links stay reachable");
});
test("Dropdowns support keyboard, focus, Escape and outside-click dismissal",()=>{
 assert.match(js,/details\.addEventListener\("toggle"/);
 assert.match(js,/document\.addEventListener\("pointerdown"/);
 assert.match(js,/e\.key!=="Escape"/);
 assert.match(js,/opened\.querySelector\("summary"\)\?\.focus\(\)/);
 assert.match(css,/:focus-visible/);
 assert.match(css,/prefers-reduced-motion/);
});
test("Desktop and mobile breakpoints keep separate navigation systems",()=>{
 assert.match(css,/@media\(min-width:1181px\)/);
 assert.match(css,/@media\(max-width:1180px\)/);
 assert.match(js,/max-width: 1180px/);
});
// These static fallback labels are intentionally plain text. Never reconstruct
// apparently valid labels by stripping nested or malformed markup.
function fallbackLabels(nav){
 const labels=[];
 const anchor=/<a(?=\s)((?:\s+(?:href|class|aria-current)="[^"<>]*")+)\s*>([^<>]+)<\/a>/y;
 let cursor=0;
 while(cursor<nav.length){
  const space=/\s*/y;space.lastIndex=cursor;space.exec(nav);cursor=space.lastIndex;
  if(cursor===nav.length)break;
  anchor.lastIndex=cursor;
  const match=anchor.exec(nav);
  assert.ok(match,"Fallback nav must contain complete anchors with plain text labels");
  const attrs=new Map();
  for(const [,name,value] of match[1].matchAll(/\s+(href|class|aria-current)="([^"<>]*)"/g)){
   assert.ok(!attrs.has(name),"Duplicate fallback attribute");
   attrs.set(name,value);
  }
  assert.ok(attrs.has("href")&&attrs.get("href").length>0,"Fallback anchor must have a destination");
  labels.push(match[2].trim());cursor=anchor.lastIndex;
 }
 return labels;
}
test("Fallback labels reject nested and reconstructed markup",()=>{
 assert.deepEqual(fallbackLabels('<a href="/deck">TOOLS & RESOURCES</a>'),["TOOLS & RESOURCES"]);
 for(const markup of ['<a href="/deck">TOOLS & RESOURCES','<a-extra href="/deck">TOOLS & RESOURCES</a>','<a href="/bad" href="/deck">TOOLS & RESOURCES</a>','<!-- <a href="/deck">TOOLS & RESOURCES</a> -->','<a href="/deck">TOOLS & RESOURCES</a><broken>'])assert.throws(()=>fallbackLabels(markup),{code:"ERR_ASSERTION"});
 for(const value of ['COMM<b></b>UNITY','COMM<scr<script>ipt>UNITY','COMMUNITY<!--hidden-->','COMMUNITY<img src=x onerror=alert(1)>']){
  assert.throws(()=>fallbackLabels('<a href="/community">'+value+'</a>'),/plain text/);
 }
});
test("All public pages retain the same eight fallback links",()=>{
 const pages=["index.html","games.html","community.html","deck.html","library.html","nominations.html",
 "set-watch.html","supporters.html","deep-cut-finder.html","binder-to-brew.html",
 "games/arcane-cipher.html","games/conspiracy-board.html"];
 const expected=["RESCUE REPORT","COMMANDERS","CARD LIBRARY","TOOLS & RESOURCES","ARCADE","NOMINATIONS","COMMUNITY","MEMBERS' LOUNGE"];
 for(const file of pages){
  const html=fs.readFileSync(file,"utf8");
  const match=html.match(/<nav\b[^>]*class="primary-nav"[^>]*>([\s\S]*?)<\/nav>/);
  assert.ok(match,file+" has no primary links");
  const labels=fallbackLabels(match[1]);
  assert.deepEqual(labels,expected,file+" fallback nav labels differ");
 }
});

test("Community, Members' Lounge, and Connect labels are clear and consistent",()=>{
 const pages=["index.html","community.html","members.html","supporters.html","deck.html","games.html","library.html","nominations.html","set-watch.html","privacy.html","deep-cut-finder.html","binder-to-brew.html","404.html",
 "games/cold-case.html","games/obscurity-ladder.html","games/arcane-cipher.html","games/conspiracy-board.html",
 "reports/chainer-dementia-master.html","reports/alena-and-gilanra.html","reports/commander-mustard.html","reports/ekthi-contaminator-priest.html"];
 for(const file of pages){
  const html=fs.readFileSync(file,"utf8");
  assert.ok(html.includes(">COMMUNITY</a>"),file+" Community link missing");
  assert.ok(html.includes(">MEMBERS' LOUNGE</a>"),file+" Members' Lounge link missing");
  assert.doesNotMatch(html,/>FIELD NETWORK<\/a>|>FIELD OFFICE<\/a>/,file+" legacy menu remains");
  assert.match(html,/href="\/community(?:\.html)?"/,file+" must preserve community URL");
  assert.match(html,/href="\/members(?:\.html)?"/,file+" must preserve membership URL");
 }
 assert.ok(js.includes('["Community",[\n   ["Community","/community","COMMUNITY"],\n   ["Members","/members","MEMBERS\' LOUNGE"]]]'));
 assert.match(fs.readFileSync("community.html","utf8"),/<h1>THE <em>COMMUNITY\.<\/em><\/h1>/);
 assert.match(fs.readFileSync("members.html","utf8"),/<h1>Members' <em>Lounge\.<\/em><\/h1>/);
 assert.match(fs.readFileSync("index.html","utf8"),/<strong>Community<\/strong>/);
});
