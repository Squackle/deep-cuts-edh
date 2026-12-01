/* Catch static paths that have no dedicated Function. Private source, markdown,
   and lockfiles 404 here even when the Pages output directory is the repo root.
   Public files pass through unchanged so the asset cache from main can apply. */
import {isPrivateAssetPath,privateAssetResponse} from "../src/private-assets.js";
export function onRequest(context){
 const {request}=context;
 if((request.method==="GET"||request.method==="HEAD")&&isPrivateAssetPath(new URL(request.url).pathname))
  return privateAssetResponse();
 return context.next();
}
