/* Move from deep-cuts-edh.pages.dev to deepcutsedh.com.
 *
 * Old host:
 *  - Crawlers and repeat visitors get a 301 to the same path on the new domain.
 *  - A person's first page view gets a one-time hand-off page that copies their
 *    saved decks, profile key and game progress (localStorage is per-domain)
 *    to the new domain with a same-tab form POST, then lands on the same page.
 *  - API calls and webhooks (Ko-fi, Stripe) keep working on the old host.
 * New host: www.deepcutsedh.com redirects to the bare domain.
 */
export const CANONICAL_HOST="deepcutsedh.com";
export const CANONICAL_ORIGIN="https://"+CANONICAL_HOST;
export const LEGACY_HOST="deep-cuts-edh.pages.dev";
export const LEGACY_ORIGIN="https://"+LEGACY_HOST;
export const MOVED_COOKIE="dc_moved";
// Saved state the site writes. Caches are left behind; they refill on their own.
export const CARRY_KEY=/^(?:dc-|deepcuts|deep-cuts|hive-)/;
export const SKIP_KEY=/scryfall|cache/i;
export const CARRY_MAX=3_000_000;

const passThrough=path=>path.startsWith("/api/")||path.startsWith("/games/hive-run/api/")||path.startsWith("/cdn-cgi/");
const nonce=()=>{const b=new Uint8Array(16);crypto.getRandomValues(b);return btoa(String.fromCharCode(...b)).replace(/[+/=]/g,"")};
const attr=s=>String(s).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
const jsonScript=v=>JSON.stringify(v).replace(/</g,"\\u003c").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029");
const page=(n,head,body,script)=>`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><meta name="theme-color" content="#172522"><title>Deep Cuts EDH</title>${head}<style nonce="${n}">body{margin:0;min-height:100vh;display:grid;place-items:center;background:#172522;color:#efe6cf;font:16px/1.5 system-ui,sans-serif}a{color:#c9a85a}</style></head><body>${body}<script nonce="${n}">${script}</script></body></html>`;
const htmlHeaders=(n,formAction)=>({
 "Content-Type":"text/html; charset=utf-8",
 "Cache-Control":"no-store, max-age=0",
 "X-Robots-Tag":"noindex",
 "Referrer-Policy":"no-referrer",
 "X-Content-Type-Options":"nosniff",
 "Content-Security-Policy":`default-src 'none'; script-src 'nonce-${n}'; style-src 'nonce-${n}'; base-uri 'none'; form-action ${formAction}; frame-ancestors 'none'`
});

export function canonicalTarget(url){
 const next=new URL(url.pathname+url.search,CANONICAL_ORIGIN);
 next.searchParams.delete("carry");
 return next.href;
}

function handOffPage(target,path){
 const n=nonce();
 const script=`(function(){var to=${jsonScript(target)},keep={},size=0,max=${CARRY_MAX},k,v,i;try{for(i=0;i<localStorage.length;i++){k=localStorage.key(i);if(!${CARRY_KEY}.test(k)||${SKIP_KEY}.test(k))continue;v=localStorage.getItem(k);if(v==null||size+k.length+v.length>max)continue;size+=k.length+v.length;keep[k]=v}}catch(e){}document.cookie="${MOVED_COOKIE}=1; Max-Age=31536000; Path=/; Secure; SameSite=Lax";if(!Object.keys(keep).length){location.replace(to);return}document.getElementById("d").value=JSON.stringify(keep);document.getElementById("f").submit()})();`;
 const body=`<main><p>Deep Cuts EDH is now at <a href="${attr(target)}">deepcutsedh.com</a>. Bringing your saved decks and progress along…</p><form id="f" method="post" action="${CANONICAL_ORIGIN}/carry-over"><input type="hidden" name="to" value="${attr(path)}"><input type="hidden" name="data" id="d"></form></main>`;
 const head=`<link rel="canonical" href="${attr(target)}"><noscript><meta http-equiv="refresh" content="0;url=${attr(target)}"></noscript>`;
 return new Response(page(n,head,body,script),{status:200,headers:htmlHeaders(n,CANONICAL_ORIGIN)});
}

/* Returns a Response when the request should leave this host, else null. */
export function domainMove(request){
 const url=new URL(request.url);
 const method=request.method;
 if(url.hostname==="www."+CANONICAL_HOST){
  const to=new URL(url.pathname+url.search,CANONICAL_ORIGIN).href;
  return new Response(null,{status:method==="GET"||method==="HEAD"?301:308,headers:{Location:to,"Cache-Control":"public, max-age=3600"}});
 }
 if(url.hostname!==LEGACY_HOST)return null;
 if((method!=="GET"&&method!=="HEAD")||passThrough(url.pathname))return null;
 const target=canonicalTarget(url);
 const cookie=request.headers.get("Cookie")||"";
 const moved=new RegExp("(?:^|;\\s*)"+MOVED_COOKIE+"=1(?:;|$)").test(cookie);
 const person=request.headers.get("Sec-Fetch-Mode")==="navigate"&&request.headers.get("Sec-Fetch-Dest")==="document";
 if(method==="GET"&&person&&(!moved||url.searchParams.has("carry"))){
  const path=new URL(target).pathname+new URL(target).search;
  return handOffPage(target,path);
 }
 return new Response(null,{status:301,headers:{Location:target,"Cache-Control":"public, max-age=3600"}});
}

export function safePath(value){
 const s=String(value||"");
 if(!s.startsWith("/")||s.startsWith("//")||s.includes("\\")||/[\u0000-\u001f]/.test(s))return "/";
 try{const u=new URL(s,CANONICAL_ORIGIN);return u.origin===CANONICAL_ORIGIN?u.pathname+u.search:"/"}catch{return "/"}
}

export function carryItems(raw){
 let data;
 try{data=JSON.parse(String(raw||"{}"))}catch{return {}}
 if(!data||typeof data!=="object"||Array.isArray(data))return {};
 const out={};let size=0;
 for(const [k,v] of Object.entries(data)){
  if(typeof v!=="string"||!CARRY_KEY.test(k)||SKIP_KEY.test(k)||k.length>120)continue;
  if(size+k.length+v.length>CARRY_MAX)continue;
  size+=k.length+v.length;out[k]=v;
 }
 return out;
}

/* POST /carry-over on the new domain: write the carried items into this
 * domain's storage (never replacing anything already here) and continue. */
export async function carryOver(request){
 const url=new URL(request.url);
 if(url.hostname!==CANONICAL_HOST)return new Response("Not found",{status:404});
 if(request.headers.get("Origin")!==LEGACY_ORIGIN)return new Response("Origin rejected",{status:403,headers:{"Cache-Control":"no-store"}});
 if(Number(request.headers.get("Content-Length")||0)>CARRY_MAX*2)return new Response("Too large",{status:413});
 let form;
 try{form=await request.formData()}catch{return Response.redirect(CANONICAL_ORIGIN+"/",303)}
 const to=safePath(form.get("to"));
 const items=carryItems(form.get("data"));
 const n=nonce();
 const script=`(function(){var p=JSON.parse(document.getElementById("c").textContent),k;try{for(k in p.items){if(localStorage.getItem(k)===null)localStorage.setItem(k,p.items[k])}}catch(e){}location.replace(p.to)})();`;
 const body=`<main><p>Welcome to the new home of Deep Cuts EDH. <a href="${attr(to)}">Continue</a></p></main><script type="application/json" id="c">${jsonScript({to,items})}</script>`;
 return new Response(page(n,"",body,script),{status:200,headers:htmlHeaders(n,"'none'")});
}
