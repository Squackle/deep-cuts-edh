import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// SEO plan issue #97, Step 05: every public site page in the sitemap names the brand
// and has a complete share preview (title, description, canonical URL, image).
const origin="https://deep-cuts-edh.pages.dev";
const read=path=>fs.readFileSync(path,"utf8");
const locs=[...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);

// Game prototype and promotion directories belong to their own lanes (docs/DEVELOPMENT-LANES.md).
const gameLane=path=>/^\/games\/(hive-run|mana-heist|stackbreaker)\//.test(path);
// Pages currently touched by older open PRs; add them here once those land.
const followUp=new Set(["/games","/nominations"]);

const file=path=>path==="/"?"index.html":path.slice(1)+".html";
const meta=(html,attr,name)=>html.match(new RegExp(`<meta\\s+${attr}=["']${name}["']\\s+content=["']([^"']*)["']`,"i"))?.[1];
const canonical=html=>html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)/i)?.[1];

const pages=locs.map(u=>u.slice(origin.length)||"/").filter(p=>!gameLane(p)&&!followUp.has(p));

test("sitemap still lists the site pages this check covers",()=>{
 assert.ok(pages.length>=20,`expected at least 20 site pages, found ${pages.length}`);
});

for(const path of pages){
 test(`${path} has brand and share metadata`,()=>{
  const html=read(file(path));
  const canon=canonical(html);
  assert.equal(canon,origin+(path==="/"?"/":path),"self canonical");
  assert.equal(meta(html,"property","og:site_name"),"Deep Cuts EDH");
  assert.equal(meta(html,"property","og:url"),canon,"og:url matches the canonical URL");
  assert.ok(meta(html,"property","og:title"),"og:title");
  assert.ok(meta(html,"property","og:description"),"og:description");
  assert.ok(meta(html,"property","og:type"),"og:type");
  assert.match(meta(html,"property","og:image")||"",/^https:\/\/deep-cuts-edh\.pages\.dev\/assets\/.+\.png$/,"absolute og:image");
  assert.ok(meta(html,"name","twitter:card"),"twitter:card");
  for(const name of ["og:site_name","og:url","og:image"])
   assert.equal((html.match(new RegExp(`property=["']${name}["']`,"gi"))||[]).length,1,`one ${name}`);
 });
}

test("the brand is spelled the same way in every share title",()=>{
 for(const path of pages){
  const html=read(file(path));
  const title=meta(html,"property","og:title")||"";
  assert.doesNotMatch(title,/Deepcuts|Deep cuts|Deep Cuts Edh|Deep-Cuts/,`${path}: brand spelling`);
 }
});
