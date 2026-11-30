/* Catch static paths that have no dedicated Function. Private source, markdown,
   and lockfiles 404 here even when the Pages output directory is the repo root.
   Public files pass through. Cache-Control is set only when the asset response
   did not already choose one, so member and API routes are untouched. */
import {isPrivateAssetPath,privateAssetResponse} from "../src/private-assets.js";
const LONG=/\.(?:css|js|mjs|svg|woff2)$/i;
export async function onRequest(context){
 const {request}=context;
 const path=new URL(request.url).pathname;
 if((request.method==="GET"||request.method==="HEAD")&&isPrivateAssetPath(path))return privateAssetResponse();
 const response=await context.next();
 if(request.method!=="GET"&&request.method!=="HEAD")return response;
 if(response.headers.get("Cache-Control"))return response;
 const headers=new Headers(response.headers);
 if(LONG.test(path)||path.startsWith("/assets/"))headers.set("Cache-Control","public, max-age=86400");
 else if(path.endsWith(".html")||!path.split("/").pop().includes("."))headers.set("Cache-Control","public, max-age=0, must-revalidate");
 else return response;
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}
