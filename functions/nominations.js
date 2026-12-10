/* GET /nominations — server-render the "Browse published rescues" count and list
 * from the homepage's published archive, so it always matches every published
 * Rescue Report (original case files plus Weekly Rescues) without a hardcoded
 * number. If the homepage asset cannot be read, the static page is served
 * unchanged (original case files only, no count). */
import {applyPublishedRescues} from '../src/published-rescues.js';

export async function onRequestGet(context){
 const response=await context.next();
 if(!response.ok||!/text\/html/i.test(response.headers.get('Content-Type')||''))return response;
 try{
  const asset=await context.env.ASSETS.fetch(new Request(new URL('/index.html',context.request.url)));
  if(!asset.ok)return response;
  const [page,home]=await Promise.all([response.text(),asset.text()]);
  const rendered=applyPublishedRescues(page,home);
  const headers=new Headers(response.headers);
  headers.delete('Content-Length');headers.delete('ETag');
  return new Response(rendered,{status:response.status,headers});
 }catch(error){
  console.error('Nominations published-rescue archive unavailable',String(error));
  return response;
 }
}
