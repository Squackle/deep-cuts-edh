/* Shared Pages Function plumbing for Case File Cards beyond Rescue Reports
 * (community decks, Rescue Challenges). The caller loads a PUBLIC record from
 * D1 and turns it into a card model; anything missing or unpublished is a 404,
 * so no card can be forged for content that does not exist. */
import {cardSvg,fetchCardArt,svgResponse,pngResponse,CARD_VERSION} from './share-card.js';

const text=(body,status,extra={})=>new Response(body,{status,headers:{'Content-Type':'text/plain; charset=utf-8','X-Content-Type-Options':'nosniff',...extra}});
export const notFound=()=>text('Not found',404);
export const unavailable=()=>text('Card temporarily unavailable',503,{'Retry-After':'300'});

// Look up the commander's Scryfall "normal" image by exact name. Returns a
// cards.scryfall.io URL or null; fetchCardArt re-verifies the host anyway.
export async function scryfallImageFor(name,{fetchImpl=fetch,timeoutMs=5000}={}){
 const exact=String(name||'').normalize('NFKC').trim();
 if(exact.length<2||exact.length>140)return null;
 try{
  const res=await fetchImpl('https://api.scryfall.com/cards/named?exact='+encodeURIComponent(exact),{
   headers:{Accept:'application/json','User-Agent':'DeepCutsEDH/1.0 (share cards)'},signal:AbortSignal.timeout(timeoutMs)});
  if(!res.ok)return null;
  const card=await res.json();
  const url=card?.image_uris?.normal||card?.card_faces?.[0]?.image_uris?.normal;
  return typeof url==='string'&&url.startsWith('https://cards.scryfall.io/')?url:null;
 }catch{return null}
}

async function renderPng(svg,env,request){
 const {renderCardPng}=await import('./share-card-png-worker.js');
 const loadFont=async path=>{
  const res=await env.ASSETS.fetch(new Request(new URL(path,request.url)));
  if(!res.ok)throw Error('Font unavailable '+res.status);
  return res.arrayBuffer();
 };
 return renderCardPng(svg,loadFont);
}

/* load(id,env) -> {model, artName?} | null. */
export function shareCardRoute({prefix,idPattern,load}){
 const parse=card=>{
  const m=/^(.+)\.(svg|png)$/.exec(String(card||''));
  return m&&idPattern.test(m[1])?{id:m[1],format:m[2]}:null;
 };
 return async function onRequestGet({request,env,params,waitUntil}){
  const p=parse(params.card);if(!p)return notFound();
  const cache=typeof caches!=='undefined'?caches.default:null;
  const cacheKey=cache?new Request(new URL(`/share/${prefix}/${p.id}.${p.format}?v=${CARD_VERSION}`,request.url)):null;
  if(cache){try{const hit=await cache.match(cacheKey);if(hit)return hit}catch{}}
  if(!env?.DB)return unavailable();
  let found;
  try{found=await load(p.id,env)}catch(error){console.error('Share card read failed',prefix,String(error?.message||error));return unavailable()}
  if(!found?.model)return notFound();
  const art=found.artName?await fetchCardArt(await scryfallImageFor(found.artName)):null;
  const svg=cardSvg(found.model,{art});
  const store=response=>{
   // Short cache: deck titles/versions and challenge entry counts change.
   const r=new Response(response.body,response);r.headers.set('Cache-Control','public, max-age=600, s-maxage=600');
   if(cache&&art){const put=cache.put(cacheKey,r.clone()).catch(()=>{});waitUntil?waitUntil(put):put}
   return r;
  };
  if(p.format==='svg')return store(svgResponse(svg));
  try{return store(pngResponse(await renderPng(svg,env,request)))}
  catch(error){console.error('Share card PNG render failed',String(error));return unavailable()}
 };
}
