import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
import {shareKey,signMilestone} from '../src/share-card-milestone.js';
const root=new URL('../',import.meta.url);
const ID='e'.repeat(32),SECRET='k'.repeat(40);

// Bundled exactly like Pages Functions; D1 is a tiny inline fake. Checks the
// Web Crypto signing and the resvg PNG path inside workerd itself.
test('workerd: verified milestone card renders a 1200x630 PNG and rejects a forged tier',{timeout:60000},async t=>{
 const token=await signMilestone(await shareKey({KOFI_EMAIL_HASH_SECRET:SECRET}),ID,'brewer',2);
 const entry=`import {onRequestGet} from ${JSON.stringify(new URL('functions/share/milestones/[card].js',root).pathname)};
const ID=${JSON.stringify(ID)};
const DB={prepare:sql=>({bind:id=>({
 first:async()=>id!==ID?null:sql.includes('SELECT id,handle FROM community_profiles')?{id,handle:'Brewer_9'}:{n:sql.includes('community_decks')?4:0,first:'2026-11-02 10:00:00'},
 all:async()=>({results:[]})})})};
export default {fetch(request,env,ctx){const card=new URL(request.url).pathname.split('/').pop();return onRequestGet({request,env:{...env,DB,KOFI_EMAIL_HASH_SECRET:${JSON.stringify(SECRET)}},params:{card},waitUntil:p=>ctx.waitUntil(p)})}};`;
 const wasmPlugin={name:'wasm',setup(b){b.onResolve({filter:/\.wasm$/},()=>({path:'./index_bg.wasm',external:true}))}};
 const bundle=await build({stdin:{contents:entry,resolveDir:root.pathname,loader:'js'},bundle:true,write:false,format:'esm',platform:'browser',plugins:[wasmPlugin]});
 const mf=new Miniflare({
  modules:[{type:'ESModule',path:'worker.js',contents:bundle.outputFiles[0].text},
   {type:'CompiledWasm',path:'index_bg.wasm',contents:readFileSync(new URL('src/vendor/resvg-wasm/index_bg.wasm',root))}],
  compatibilityDate:'2026-07-01',
  serviceBindings:{ASSETS:async request=>{const p=new URL(request.url).pathname;
   if(!/^\/assets\/share-fonts\/[A-Za-z-]+\.ttf$/.test(p))return new Response('nope',{status:404});
   return new Response(readFileSync(new URL('.'+p,root)))}},
  outboundService:async request=>{throw Error('blocked '+new URL(request.url).hostname)}
 });
 t.after(()=>mf.dispose());
 const png=await mf.dispatchFetch(`https://site.invalid/share/milestones/${token}.png`);
 assert.equal(png.status,200,await png.clone().text().catch(()=>''));
 assert.equal(png.headers.get('Content-Type'),'image/png');
 const bytes=new Uint8Array(await png.arrayBuffer());
 const view=new DataView(bytes.buffer);assert.equal(view.getUint32(16),1200);assert.equal(view.getUint32(20),630);
 const svg=await (await mf.dispatchFetch(`https://site.invalid/share/milestones/${token}.svg`)).text();
 assert.match(svg,/Deck Brewer/);assert.match(svg,/SILVER/);assert.match(svg,/@Brewer_9/);
 const forged=await mf.dispatchFetch(`https://site.invalid/share/milestones/${token.replace('.2.','.3.')}.png`);
 assert.equal(forged.status,404);await forged.text();
});
