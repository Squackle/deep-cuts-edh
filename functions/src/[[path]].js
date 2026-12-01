/* Block published server source. Two client modules stay on their real files. */
import {isPrivateAssetPath,privateAssetResponse} from "../../src/private-assets.js";
export function onRequest(context){
 const path=new URL(context.request.url).pathname;
 if(isPrivateAssetPath(path))return privateAssetResponse();
 return context.next();
}
