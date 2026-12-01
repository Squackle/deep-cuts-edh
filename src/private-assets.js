/* Paths that must not be part of the public Pages asset bundle.
   Two browser modules under /src stay available; everything else there is server code. */
const PUBLIC_SRC=new Set([
 "/src/challenge-source-url.js",
 "/src/studio-rulings-url.mjs"
]);
export function isPrivateAssetPath(pathname){
 const path=String(pathname||"").split("?")[0].replace(/\/+$/,"")||"/";
 if(PUBLIC_SRC.has(path))return false;
 if(path==="/package.json"||path==="/package-lock.json")return true;
 if(path.startsWith("/src/")||path.startsWith("/docs/")||path.startsWith("/tests/")||
    path.startsWith("/scripts/")||path.startsWith("/db/")||path.startsWith("/workers/")||
    path.startsWith("/functions/")||path.startsWith("/.github/"))return true;
 if(/\/package(?:-lock)?\.json$/i.test(path))return true;
 if(/\.(?:md|markdown)$/i.test(path))return true;
 return false;
}
export function privateAssetResponse(){
 return new Response("Not found",{status:404,headers:{
  "Content-Type":"text/plain; charset=utf-8",
  "Cache-Control":"public, max-age=300",
  "X-Content-Type-Options":"nosniff",
  "X-Robots-Tag":"noindex"
 }});
}
