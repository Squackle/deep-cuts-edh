/* Cloudflare Pages middleware. Keep the exact Google AdSense tag in public
 * HTML for Google's crawler/review, but remove it server-side for any
 * authenticated member whose verified email matches an active Ko-fi payment.
 * This avoids client-side flashes, network fetches and tracking for members.
 */
import {checkAdFree} from "../src/kofi-adfree.js";
import {maybeScheduleRetention} from "../src/db-retention.js";
import {assetVersion,versionAssetUrl,versionSrcset,withStaticCache} from "../src/asset-cache.js";
import {domainMove} from "../src/domain-move.js";
const AD_TAG='<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1885127351876276" crossorigin="anonymous"></script>';
const AD_PAGES=new Set([
 "/", "/index.html", "/library", "/library.html",
 "/reports/chainer-dementia-master", "/reports/chainer-dementia-master.html",
 "/reports/alena-and-gilanra", "/reports/alena-and-gilanra.html",
 "/reports/commander-mustard", "/reports/commander-mustard.html",
 "/reports/ekthi-contaminator-priest", "/reports/ekthi-contaminator-priest.html"
]);
const PUBLIC_BADGE='<link rel="stylesheet" href="/site-presence.css"><script defer src="/site-presence.js"></script>';
const HOME_BADGE='<script defer src="/site-presence.js"></script>';
function isPublicHTMLPath(path){
 if(path.startsWith("/api/")||path.startsWith("/games/hive-run/api/")||path.startsWith("/member-operations")||
    path.startsWith("/diagnostics")||path.startsWith("/google"))return false;
 if(path.includes("/."))return false;
 const tail=path.split("/").pop()||"";
 return !tail.includes(".")||tail.endsWith(".html");
}
function decorate(response,path,method,version,base){
 if(method!=="GET"||!isPublicHTMLPath(path)||!response.ok||!/text\/html/i.test(response.headers.get("Content-Type")||""))return response;
 // Cloudflare provides HTMLRewriter globally; Node test harnesses may not.
 if(typeof HTMLRewriter==="undefined")return response;
 // Homepage already includes site-presence.css in home-styles.css; append
 // only the presence script there, and keep the previous badge elsewhere.
 const badge=path==="/"||path==="/index.html"?HOME_BADGE:PUBLIC_BADGE;
 let rewriter=new HTMLRewriter().on("head",{element(element){element.append(badge,{html:true})}});
 if(version){
  const rewrite=attribute=>{
   return {element(element){
    for(const name of ["href","src"]){
     const value=element.getAttribute(name);
     if(!value)continue;
     const next=versionAssetUrl(value,version,base);
     if(next!==value)element.setAttribute(name,next);
    }
    if(attribute){
     const srcset=element.getAttribute("srcset");
     if(!srcset)return;
     const next=versionSrcset(srcset,version,base);
     if(next!==srcset)element.setAttribute("srcset",next);
    }
   }};
  };
  rewriter=rewriter.on("link",rewrite(false)).on("script",rewrite(false)).on("img",rewrite(true)).on("source",rewrite(true));
 }
 return rewriter.transform(response);
}
export async function onRequest(context){
 const request=context.request;
 // Old pages.dev address and www go to https://deepcutsedh.com (see src/domain-move.js).
 const moved=domainMove(request);
 if(moved)return moved;
 const url=new URL(request.url);
 const version=assetVersion(context.env);
 maybeScheduleRetention(context);
 const proceed=async()=>withStaticCache(await context.next(),url.pathname);
 const finish=(response,method=request.method)=>decorate(response,url.pathname,method,version,url.href);
 // The root middleware also runs in front of static assets. A Pages _redirects
 // rule may not execute on Function-served requests, so enforce this here too.
 if((request.method==="GET"||request.method==="HEAD")&&url.pathname==="/games/index.html")
  return Response.redirect(new URL("/games",url),301);
 if(request.method!=="GET"||!AD_PAGES.has(url.pathname))return finish(await proceed());
 const cookie=request.headers.get("Cookie")||"";
 if(!/(?:^|;\s*)__Host-dc_device=dcdevice1_[0-9a-f]{64}(?:;|$)/.test(cookie))return finish(await proceed());
 let adFree=false;
 try{
  const status=await checkAdFree(request,context.env);
  adFree=status.adFree;
 }catch(error){
  // If member status cannot be checked, protect signed-in members' ad-free
  // experience until service recovers. This does not grant paid permissions.
  console.warn("Advertising membership verification temporarily unavailable",String(error?.name||"error"));
  adFree=true;
 }
 if(!adFree)return finish(await proceed());
 const res=await proceed();
 if(!res.ok||!String(res.headers.get("Content-Type")||"").toLowerCase().includes("text/html"))return finish(res);
 const html=await res.text();
 // Only the exact publisher script supplied by the owner can be removed.
 const safe=html.replace(AD_TAG,"");
 const headers=new Headers(res.headers);
 headers.delete("Content-Length");
 headers.delete("ETag");
 headers.set("Cache-Control","private, no-store, max-age=0");
 headers.set("Vary","Cookie");
 headers.set("X-DeepCuts-Ad-Free","member");
 return finish(new Response(safe,{status:res.status,statusText:res.statusText,headers}));
}
