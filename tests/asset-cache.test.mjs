import test from 'node:test';
import assert from 'node:assert/strict';
import {assetVersion,versionAssetUrl,versionSrcset,withStaticCache} from '../src/asset-cache.js';

const page='https://deep-cuts-edh.pages.dev/reports/ekthi-contaminator-priest';
test('commit SHA versions same-origin assets and leaves everything else alone',()=>{
 assert.equal(assetVersion({CF_PAGES_COMMIT_SHA:'AbCDEF1234567890'}), 'abcdef123456');
 assert.equal(assetVersion({}),'');
 assert.equal(assetVersion({CF_PAGES_COMMIT_SHA:'short'}),'');
 const version='abcdef123456';
 assert.equal(versionAssetUrl('/styles.css',version,page),'/styles.css?v='+version);
 assert.equal(versionAssetUrl('../retro.css',version,page),'/retro.css?v='+version);
 assert.equal(versionAssetUrl('guide.css',version,page),'/reports/guide.css?v='+version);
 assert.equal(versionAssetUrl('/app.js?x=1',version,page),'/app.js?x=1&v='+version);
 assert.equal(versionAssetUrl('/app.js?v=kept',version,page),'/app.js?v=kept');
 assert.equal(versionAssetUrl('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub',version,page),'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub');
 assert.equal(versionAssetUrl('https://cards.scryfall.io/normal/front/a/b/card.jpg',version,page),'https://cards.scryfall.io/normal/front/a/b/card.jpg');
 assert.equal(versionAssetUrl('/feed.xml',version,page),'/feed.xml');
 assert.equal(versionSrcset('/a.png 146w, https://cdn.example/b.png 488w',version,page),'/a.png?v='+version+' 146w, https://cdn.example/b.png 488w');
 assert.equal(versionAssetUrl('/styles.css','',page),'/styles.css');
});
test('only the platform default asset cache is lengthened',()=>{
 const css=withStaticCache(new Response('body',{headers:{'Cache-Control':'public, max-age=0, must-revalidate','X-Frame-Options':'DENY'}}),'/styles.css');
 assert.equal(css.headers.get('Cache-Control'),'public, max-age=604800');
 assert.equal(css.headers.get('X-Frame-Options'),'DENY');
 const nested=withStaticCache(new Response('x',{headers:{'Cache-Control':'public, max-age=0'}}),'/games/hive-run/styles.css');
 assert.equal(nested.headers.get('Cache-Control'),'public, max-age=604800');
 const kept=withStaticCache(new Response('x',{headers:{'Cache-Control':'no-store, private'}}),'/member-operations.html');
 assert.equal(kept.headers.get('Cache-Control'),'no-store, private');
 const html=withStaticCache(new Response('x',{headers:{'Cache-Control':'public, max-age=0, must-revalidate'}}),'/library');
 assert.equal(html.headers.get('Cache-Control'),'public, max-age=0, must-revalidate');
 const explicit=withStaticCache(new Response('x',{headers:{'Cache-Control':'public, max-age=300'}}),'/share/rescues/2026-11-27.png');
 assert.equal(explicit.headers.get('Cache-Control'),'public, max-age=300');
});
