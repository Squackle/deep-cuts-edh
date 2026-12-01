import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
const root=new URL('../',import.meta.url);
const DECK='c'.repeat(32);

// The deck route bundles exactly like Pages Functions; D1 is a tiny inline fake.
test('workerd: community deck share card renders a 1200x630 PNG with Scryfall art',{timeout:60000},async t=>{
 const entry=`import {onRequestGet} from ${JSON.stringify(new URL('functions/share/decks/[card].js',root).pathname)};
const row={id:${JSON.stringify(DECK)},title:'Mana Bank',commander:'Kruphix, God of Horizons',version:2,handle:'brewer'};
const DB={prepare:()=>({bind:id=>({first:async()=>id===row.id?row:null})})};
export default {fetch(request,env,ctx){const card=new URL(request.url).pathname.split('/').pop();return onRequestGet({request,env:{...env,DB},params:{card},waitUntil:p=>ctx.waitUntil(p)})}};`;
 const wasmPlugin={name:'wasm',setup(b){b.onResolve({filter:/\.wasm$/},()=>({path:'./index_bg.wasm',external:true}))}};
 const bundle=await build({stdin:{contents:entry,resolveDir:root.pathname,loader:'js'},bundle:true,write:false,format:'esm',platform:'browser',plugins:[wasmPlugin]});
 const upstream=[];
 const mf=new Miniflare({
  modules:[{type:'ESModule',path:'worker.js',contents:bundle.outputFiles[0].text},
   {type:'CompiledWasm',path:'index_bg.wasm',contents:readFileSync(new URL('src/vendor/resvg-wasm/index_bg.wasm',root))}],
  compatibilityDate:'2026-07-01',
  serviceBindings:{ASSETS:async request=>{const p=new URL(request.url).pathname;
   if(!/^\/assets\/share-fonts\/[A-Za-z-]+\.ttf$/.test(p))return new Response('nope',{status:404});
   return new Response(readFileSync(new URL('.'+p,root)))}},
  outboundService:async request=>{const u=new URL(request.url);upstream.push(u.href);
   if(u.hostname==='api.scryfall.com')return Response.json({image_uris:{normal:'https://cards.scryfall.io/normal/front/2/7/27427233-da58-45af-ade8-e0727929efaa.jpg'}});
   if(u.hostname==='cards.scryfall.io')return new Response(readFileSync(new URL('tests/fixtures/synthetic-card.jpg',root)),{headers:{'Content-Type':'image/jpeg'}});
   throw Error('blocked '+u.hostname)}
 });
 t.after(()=>mf.dispose());
 const png=await mf.dispatchFetch(`https://site.invalid/share/decks/${DECK}.png`);
 assert.equal(png.status,200,await png.clone().text().catch(()=>''));
 assert.equal(png.headers.get('Content-Type'),'image/png');
 const bytes=new Uint8Array(await png.arrayBuffer());
 const view=new DataView(bytes.buffer);assert.equal(view.getUint32(16),1200);assert.equal(view.getUint32(20),630);
 const svg=await (await mf.dispatchFetch(`https://site.invalid/share/decks/${DECK}.svg`)).text();
 assert.match(svg,/<image [^>]*href="data:image\/jpeg;base64,/);
 assert.ok(upstream.some(u=>u.startsWith('https://api.scryfall.com/cards/named?exact=Kruphix')));
 const missing=await mf.dispatchFetch(`https://site.invalid/share/decks/${'d'.repeat(32)}.png`);
 assert.equal(missing.status,404);await missing.text();
});
