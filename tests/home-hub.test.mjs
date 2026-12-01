import test from 'node:test';
import "./guest-session.test.mjs";
import "./budget-commander-seo.test.mjs";
import "./weekly-rescue-publisher-reliability.test.mjs";
import "./home-weekly-feature.test.mjs";
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const html=readFileSync('index.html','utf8');
const css=readFileSync('home-hub.css','utf8');
// This contract identifies the actual script tag and the complete approved
// AdSense URL, including the existing public publisher ID.
const approvedAdScript='https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1885127351876276';
// Deliberately narrow static-source contract: consume each selected opening
// tag completely. Do not reinterpret decoded HTML or silently skip bad tokens.
function fixtureTags(markup,starts){
 const tags=[];
 const token=/\s+([A-Za-z_:][A-Za-z0-9_:.-]*)(?:\s*=\s*(?:"([^"<>]*)"|'([^'<>]*)'|([^\s"'=<>`]+)))?/y;
 for(let match;(match=starts.exec(markup));){
  if(match[0]==="<!--"){
   const end=markup.indexOf("-->",starts.lastIndex);
   assert.ok(end>=0,"Unterminated fixture comment");
   starts.lastIndex=end+3;
   continue;
  }
  const attrs=new Map();
  let cursor=starts.lastIndex;
  while(true){
   token.lastIndex=cursor;
   const attr=token.exec(markup);
   if(!attr)break;
   const name=attr[1].toLowerCase();
   assert.ok(!attrs.has(name),"Duplicate fixture attribute: "+name);
   attrs.set(name,attr[2]??attr[3]??attr[4]??null);
   cursor=token.lastIndex;
  }
  const close=/\s*>/y;close.lastIndex=cursor;
  assert.ok(close.exec(markup),"Malformed fixture opening tag");
  starts.lastIndex=close.lastIndex;
  tags.push({attrs,end:close.lastIndex});
 }
 return tags;
}
function hasApprovedAdScript(markup){
 try{return fixtureTags(markup,/<!--|<script(?=[\s/>])/gi).filter(({attrs})=>attrs.get("src")===approvedAdScript).length===1}catch{return false}
}
const officialSource='https://github.com/Squackle/deep-cuts-edh';
const officialWebsite='https://deep-cuts-edh.pages.dev/';
function hasOfficialSourceLink(markup){
 try{
  const candidates=fixtureTags(markup,/<!--|<a(?=[\s/>])/gi).filter(({attrs,end})=>attrs.get("href")===officialSource||markup.startsWith("GITHUB SOURCE ↗</a>",end));
  if(candidates.length!==1)return false;
  const {attrs,end}=candidates[0];
  return attrs.get("href")===officialSource&&attrs.get("target")==="_blank"&&attrs.get("rel")==="noopener noreferrer"&&attrs.get("class")==="dc-footer-subscribe"&&attrs.get("style")==="margin-left:12px"&&markup.startsWith("GITHUB SOURCE ↗</a>",end);
 }catch{return false}
}
const hasOfficialDirectory=(notes)=>notes.split(/\r?\n/).includes('- **Official public source repository:** '+officialSource)&&notes.split(/\r?\n/).includes('- **Official live website:** '+officialWebsite);
test('Homepage URL contracts reject lookalikes and substring matches',()=>{
 assert.equal(hasApprovedAdScript('<script async src="'+approvedAdScript+'"></script>'),true);
 for(const src of ['https://evil.example/?url='+approvedAdScript,'https://pagead2.googlesyndication.com.evil.example/pagead/js/adsbygoogle.js','https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js-extra',approvedAdScript+'&extra=1','https://pagead2.googlesyndication.com@evil.example/pagead/js/adsbygoogle.js']){
  assert.equal(hasApprovedAdScript('<script src="'+src+'"></script>'),false);
 }
 assert.equal(hasApprovedAdScript('<script data-src="'+approvedAdScript+'"></script>'),false);
 assert.equal(hasApprovedAdScript('<script src="https://evil.example/" src="'+approvedAdScript+'"></script>'),false);
 assert.equal(hasApprovedAdScript('<!-- <script src="'+approvedAdScript+'"></script> -->'),false);
 assert.equal(hasApprovedAdScript('<script src="'+approvedAdScript+'"junk></script>'),false);
 assert.equal(hasApprovedAdScript('<script src="'+approvedAdScript+'"></script><script src="'+approvedAdScript+'"></script>'),false);
 const directory=src=>'- **Official live website:** '+officialWebsite+'\n- **Official public source repository:** '+src;
 assert.equal(hasOfficialDirectory(directory(officialSource)),true);
 for(const bad of [officialSource+'-evil',officialSource+'/extra','https://evil.example/?next='+officialSource,officialSource+'?redirect=evil'])assert.equal(hasOfficialDirectory(directory(bad)),false);
 const anchor=src=>'<a class="dc-footer-subscribe" style="margin-left:12px" href="'+src+'" target="_blank" rel="noopener noreferrer">GITHUB SOURCE ↗</a>';
 const valid=anchor(officialSource);
 assert.equal(hasOfficialSourceLink(valid),true);
 for(const bad of [officialSource+'-evil',officialSource+'/extra','http://github.com/Squackle/deep-cuts-edh','https://evil.example/?next='+officialSource,officialSource+'?redirect=evil'])assert.equal(hasOfficialSourceLink(anchor(bad)),false);
 for(const bad of [valid+valid,valid+anchor(officialSource+'-evil'),'<!-- '+valid+' -->',valid.replace('target="_blank"','target="_self"'),valid.replace('noopener noreferrer','noopener'),valid.replace('href="','href="https://evil.example/" href="'),valid.replace('>GITHUB','junk>GITHUB')])assert.equal(hasOfficialSourceLink(bad),false);
});
test('Homepage is a navigational landing page, not full feature documentation',()=>{
 assert.match(html,/<main id="main">/);
 assert.match(html,/id="directory"/);
 assert.match(html,/id="latest"/);
 assert.match(html,/id="archive"/);
 assert.match(html,/Hive Run, Mana Heist, Stackbreaker, and four daily puzzles\./);
 assert.equal((html.match(/<h1\b/g)||[]).length,1);
 assert.equal((html.match(/class="hub-card /g)||[]).length,8);
 assert.ok(Buffer.byteLength(html)<13500, 'Hub homepage should stay intentionally concise');
 assert.ok(Buffer.byteLength(html)+Buffer.byteLength(css)<25500, 'Combined hub HTML and CSS budget (expanded accessible feature + overview)');
 for(const old of ['process-section','method-grid','home-set-watch','archiveGrid','caseDialog','searchInput','colorFilter','featured-premise','supporter-strip','closing-cta'])
  assert.ok(!html.includes(old),'Removed full-page feature should not render on hub: '+old);
});
test('All destination pages remain reachable from explicit semantic links',()=>{
 const required={
  '/library':'library.html','/deck':'deck.html','/set-watch':'set-watch.html',
  '/games':'games.html','/games/hive-run/':'games/hive-run/index.html',
  '/community':'community.html','/nominations':'nominations.html',
  '/games/cold-case':'games/cold-case.html',
  '/games/obscurity-ladder':'games/obscurity-ladder.html',
  '/games/arcane-cipher':'games/arcane-cipher.html',
  '/games/conspiracy-board':'games/conspiracy-board.html',
  '/reports/commander-mustard':'reports/commander-mustard.html'
 };
 for(const [link,file] of Object.entries(required)){
  assert.ok(existsSync(file),file+' exists');
  assert.ok(html.includes('href="'+link+'"'),link+' is accessible');
 }
 assert.ok(html.includes('href="#latest"'));
 assert.ok(html.includes('href="/underplayed-commanders"'));
 assert.ok(html.includes('id="archive"'),'#archive anchor stays for old bookmarks');
 assert.ok(html.includes('href="#directory"'));
});
test('Homepage loads only the shared lightweight UI scripts',()=>{
 for(const removed of ['app.js','data.js','set-watch.js','site-glossary.js','glossary-terms.js','card-lexicon.js']){
  assert.ok(!html.includes('src="'+removed+'"'),'Unexpected heavy homepage JS: '+removed);
 }
 for(const kept of ['/header-profile.js','/header-tagline.js','/feedback.js']){
  assert.ok(html.includes('src="'+kept+'"'),kept+' retained');
 }
 assert.ok(hasApprovedAdScript(html),'AdSense retained');
 assert.ok(html.includes('href="/home-styles.css"'));
});
test('Branding, indexing, and accessible structure remain',()=>{
 assert.match(html,/<link rel="canonical" href="https:\/\/deep-cuts-edh\.pages\.dev\/"/);
 assert.match(html,/<meta name="google-site-verification"/);
 assert.match(html,/<header class="site-header">/);
 assert.match(html,/<nav class="primary-nav"/);
 assert.match(html,/<footer class="site-footer">/);
 for(const id of ['main','directory','latest','archive']) assert.ok(html.includes('id="'+id+'"'));
 assert.match(css,/@media\(max-width:430px\)/);
 assert.match(css,/prefers-reduced-motion/);
});

test('The homepage explains the full site and enlarges the featured card without losing its hover tilt',()=>{
 const selected='Discover the less-played side of Commander with detailed commander breakdowns, a searchable Magic card library, deck and combo research tools, community discussions, Rescue Challenges, and a growing collection of daily MTG games.';
 assert.ok(html.includes('<p>'+selected+'</p>'),'Exact owner-selected overview must appear');
 assert.match(css,/\.hub-feature\{[^\n]*transform:rotate\(1deg\)/);
 assert.match(css,/\.hub-feature:hover\{transform:rotate\(0\) translateY\(-3px\)/);
 assert.match(css,/\.hub-feature\{[^\n]*transition:transform \.2s,box-shadow \.2s/);
 assert.match(css,/\.hub-feature-main\{[^\n]*grid-template-columns:154px minmax\(0,1fr\)/);
 assert.match(css,/\.hub-feature-portrait\{[^\n]*width:154px;height:215px/);
 assert.match(css,/@media\(max-width:430px\)\{\.hub-feature-main\{grid-template-columns:110px/);
 assert.match(html,/id="homeWeeklyFeature" data-weekly-date="2026-11-27" href="\/rescues\/2026-11-27"/);
});

test('Desktop feature expands only into the right gutter without shifting its grid origin',()=>{
 assert.match(css,/@media\(min-width:1229px\)\{\.hub-page \.hub-feature-stage\{width:calc\(100% \+ clamp\(0px, calc\(50vw - 614px\), 240px\)\)\}/);
 assert.match(css,/\.hub-feature-stage\{position:relative;isolation:isolate;min-width:0\}/);
 assert.match(css,/\.hub-feature\{[^\n]*transform:rotate\(1deg\);transition:transform \.2s/);
 assert.match(css,/\.hub-feature:hover\{transform:rotate\(0\) translateY\(-3px\)/);
 assert.match(css,/@media\(max-width:980px\)/);
});

test("PageSpeed changes stabilize homepage layout without touching AdSense or authentication",()=>{
 const stability=readFileSync('home-stability.css','utf8');
 assert.match(html,/<script>document\.documentElement\.classList\.add\("dc-js"\)<\/script>/);
 assert.ok(html.includes('href="/home-styles.css"') &&
  readFileSync('home-styles.css','utf8').includes('/* SOURCE: home-stability.css */'),
  'Homepage stability CSS is present in the critical stylesheet bundle');
 assert.match(stability,/site-header:not\(:has\(>\.site-supporter-strip\)\)::after/);
 assert.match(stability,/header-inner:not\(\.header-profile-enabled\)/);
 assert.match(stability,/hub-card-top\{color:#435b47\}/);
 assert.match(stability,/hub-card-desc.*#455c49/);
 assert.ok(html.includes('src="https://cards.scryfall.io/normal/front/b/f/bf708169-a307-494b-b8d8-baae53b2e2f2.jpg?1783904418"'),'Featured card image must use exact trusted Scryfall CDN URL');
 assert.ok(hasApprovedAdScript(html),'Approved AdSense script retained');
 assert.match(html,/name="google-site-verification"/);
 assert.match(html,/name="follow.it-verification-code"/);
});

test('Residual homepage navigation and report badges meet WCAG AA contrast',()=>{
 const stability=readFileSync('home-stability.css','utf8');
 for(const rule of [
  /\.hub-page \.hub-case-number\{color:#3f5d43\}/,
  /\.hub-page \.hub-index-note\{color:#455a43\}/,
  /\.hub-page :is\(\.hub-directory,\.hub-reports\) \.hub-eyebrow\{color:#455d45\}/,
  /dc-home-nav-handoff 1ms 1\.25s backwards/,
  /prefers-reduced-motion:reduce/
 ])assert.match(stability,rule);
 const l=hex=>{
  const v=hex.match(/[a-f0-9]{2}/gi).map(c=>parseInt(c,16)/255)
   .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
  return v[0]*.2126+v[1]*.7152+v[2]*.0722;
 };
 const ratio=(a,b)=>(Math.max(l(a),l(b))+.05)/(Math.min(l(a),l(b))+.05);
 for(const [fg,bg] of [
  ['3f5d43','e7ede1'],['455a43','eee9d8'],
  ['455d45','eee9d8'],['455d45','f9f6eb']
 ])assert.ok(ratio(fg,bg)>=4.5,`Contrast below WCAG AA: #${fg} on #${bg}`);
});

test('Home CSS bundle preserves every source exactly in cascade order',()=>{
 const assets=['styles.css','retro.css','theme-v2.css','header-profile.css',
  'release-polish.css','home-hub.css','rescue-subscribe.css',
  'feedback.css','home-stability.css','site-presence.css'];
 const bundle=readFileSync('home-styles.css','utf8');
 assert.equal((html.match(/<link rel="stylesheet"/g)||[]).length,1,
  'Homepage should issue one render-blocking author CSS request');
 let previous=-1;
 for(let i=0;i<assets.length;i++){
  const name=assets[i],marker='/* SOURCE: '+name+' */';
  const start=bundle.indexOf(marker);
  assert.ok(start>previous,'CSS cascade order changed at '+name);
  const from=start+marker.length;
  const end=i===assets.length-1?bundle.length:bundle.indexOf('/* SOURCE: '+assets[i+1]+' */');
  assert.ok(end>from,'Missing following CSS boundary '+name);
  assert.equal(bundle.slice(from,end).trim(),readFileSync(name,'utf8').trim(),
   'Bundled CSS has drifted from '+name);
  previous=start;
 }
 for(const name of assets)assert.equal(html.includes('href="/'+name+'"'),false,'Redundant CSS request '+name);
 assert.ok(hasApprovedAdScript(html),'Preserve owner-approved AdSense script');
});

test('Supporter ticker measures its duplicated strip without a second forced reflow',()=>{
 const ticker=readFileSync('header-profile.js','utf8');
 assert.match(ticker,/const pixels=repeats\*tileWidth;/);
 assert.doesNotMatch(ticker,/group\.getBoundingClientRect\(\)\.width/);
});

test("Homepage public-presence badge ships CSS only once and preserves security headers",()=>{
 const mw=readFileSync("functions/_middleware.js","utf8");
 const headers=readFileSync("_headers","utf8");
 assert.match(mw,/const HOME_BADGE=/);
 assert.match(mw,/path==="\/"\|\|path==="\/index\.html"\?HOME_BADGE:PUBLIC_BADGE/);
 assert.match(mw,/const PUBLIC_BADGE=.*site-presence\.css/);
 assert.match(headers,/\/\n  Cross-Origin-Opener-Policy: same-origin-allow-popups/);
 assert.match(headers,/Strict-Transport-Security: max-age=31536000/);
 assert.match(headers,/Content-Security-Policy: frame-ancestors/);
});

test('Brand-search copy describes the actual Commander site without losing its identity',()=>{
 const title=html.match(/<title>([^<]+)<\/title>/)?.[1]||'';
 const desc=html.match(/<meta name="description" content="([^"]+)"/)?.[1]||'';
 const ogTitle=html.match(/<meta property="og:title" content="([^"]+)"/)?.[1]||'';
 const ogDesc=html.match(/<meta property="og:description" content="([^"]+)"/)?.[1]||'';
 assert.match(title,/^Deep Cuts EDH \| Underplayed &amp; Budget Commander Ideas$/);
 assert.ok(title.length<65,'Brand title must remain concise');
 assert.ok(desc.length>=100&&desc.length<=160,'Search snippet must be clear, not bloated');
 assert.match(desc,/underplayed MTG commanders/i);
 assert.match(desc,/budget-friendly commander ideas/i);
 assert.match(desc,/Rescue Reports/);
 assert.match(ogTitle,/Deep Cuts EDH/);
 assert.match(ogDesc,/overlooked commanders/i);
 const schema=html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1];
 assert.ok(schema,'Provide a structured WebSite identity');
 const data=JSON.parse(schema);
 assert.equal(data['@type'],'WebSite');
 assert.equal(data.name,'Deep Cuts EDH');
 assert.equal(data.url,'https://deep-cuts-edh.pages.dev/');
 assert.match(data.description,/Underplayed Commander ideas/);
 assert.match(html,/DEEP CUTS EDH \/ UNDERPLAYED COMMANDERS/);
 assert.match(html,/<h1 id="hubTitle">Old legends\.<br><em>New purpose\.<\/em><\/h1>/);
 assert.match(html,/<a href="\/matchmaker">FIND BUDGET-FRIENDLY COMMANDERS ↗<\/a>/);
 const matchmaker=readFileSync('matchmaker.html','utf8');
 assert.match(matchmaker,/COMMANDER CARD PRICE/);
 assert.match(matchmaker,/not an entire deck/,'Never imply the Matchmaker prices complete decklists');
 const inputs=[title,desc,ogTitle,ogDesc];
 for(const input of inputs)assert.ok((input.toLowerCase().match(/deep cuts edh/g)||[]).length<=1,'No brand keyword stuffing');
 assert.ok(html.includes('href="/underplayed-commanders"'),'Step 08 hub is linked from the homepage navigation');
 assert.ok(!html.includes('href="/budget-commanders"'),'Budget hub waits for reviewed complete decklists');
 assert.ok(Buffer.byteLength(html)+Buffer.byteLength(css)<26000,'Preserve strict combined homepage performance budget');
 assert.match(html,/name="google-site-verification"/);
 assert.match(html,/name="follow.it-verification-code"/);
 assert.ok(hasApprovedAdScript(html),'Approved AdSense script retained');
});

test("The official source link and brand directory are public, accurate and safe",()=>{
 const source='https://github.com/Squackle/deep-cuts-edh';
 assert.ok(hasOfficialSourceLink(html),'Exactly one complete protected official source anchor');
 const notes=readFileSync('docs/BRAND-AND-OFFICIAL-LINKS.md','utf8');
 assert.equal(source,officialSource);
 assert.ok(hasOfficialDirectory(notes),'Link directory identifies the exact official site and source repository');
 assert.match(notes,/no homepage URL, no description, and no topics/i);
 assert.match(notes,/PR #96/,'Root README must wait for active older PR');
 assert.match(notes,/commander-card price filter/i,'Brand copy must not imply verified full-deck budgets');
 assert.equal(fixtureTags(html,/<!--|<a(?=[\s/>])/gi).filter(({attrs})=>attrs.get("href")===officialSource).length,1);
 assert.ok(Buffer.byteLength(html)+Buffer.byteLength(css)<25500,'Official link must preserve page-performance byte cap');
 assert.ok(!html.includes('href="/about"'),'Never link an About page that does not exist');
 assert.equal((html.match(/class="footer-links"/g)||[]).length,1);
 assert.equal((html.match(/class="dc-footer-subscribe"/g)||[]).length,2,'Preserve the email and official source links together');
});
