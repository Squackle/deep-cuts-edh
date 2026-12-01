// Long-lived static assets, busted by a commit query on HTML so a deploy is
// visible immediately. HTML, APIs and explicit no-store responses are untouched.
const ASSET=/\.(?:css|js|mjs|svg|png|jpe?g|gif|webp|ico|woff2?|ttf)$/i;
const DEFAULT_CACHE=/^public,\s*max-age=0(?:,\s*must-revalidate)?$/i;

export function assetVersion(env){
 const sha=typeof env?.CF_PAGES_COMMIT_SHA==='string'?env.CF_PAGES_COMMIT_SHA:'';
 return /^[0-9a-f]{7,40}$/i.test(sha)?sha.slice(0,12).toLowerCase():'';
}

export function versionAssetUrl(value,version,base){
 if(!version||typeof value!=='string'||!value)return value;
 const trimmed=value.trim();
 if(!trimmed||trimmed.startsWith('data:')||trimmed.startsWith('blob:')||trimmed.startsWith('#')||trimmed.startsWith('//'))return value;
 let url,page;
 try{page=new URL(base);url=new URL(trimmed,page)}catch{return value}
 if(url.origin!==page.origin||url.username||url.password||!ASSET.test(url.pathname)||url.searchParams.has('v'))return value;
 url.searchParams.set('v',version);
 return url.pathname+url.search+url.hash;
}

export function versionSrcset(value,version,base){
 if(!version||typeof value!=='string')return value;
 return value.split(',').map(part=>{
  const bits=part.trim().split(/\s+/);
  if(!bits[0])return part.trim();
  bits[0]=versionAssetUrl(bits[0],version,base);
  return bits.join(' ');
 }).join(', ');
}

export function withStaticCache(response,pathname){
 if(!response||!ASSET.test(pathname||''))return response;
 const current=response.headers.get('Cache-Control')||'';
 if(current&&!DEFAULT_CACHE.test(current))return response;
 const headers=new Headers(response.headers);
 headers.set('Cache-Control','public, max-age=604800');
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
