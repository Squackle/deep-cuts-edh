/* Copy the public site into dist/ for Cloudflare Pages.
   functions/ stays at the repository root, where Pages compiles it.
   Run: node scripts/pages-output.mjs
   Dashboard: build command `node scripts/pages-output.mjs`, output directory `dist`. */
import {cpSync,mkdirSync,readdirSync,rmSync,statSync} from "node:fs";
import {join,relative} from "node:path";
import {isPrivateAssetPath} from "../src/private-assets.js";
const root=process.cwd();
const out=join(root,"dist");
const skip=new Set(["dist","node_modules",".git",".github","functions","coverage",".wrangler"]);
rmSync(out,{recursive:true,force:true});
mkdirSync(out,{recursive:true});
function walk(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  if(entry.name.startsWith("."))continue;
  const abs=join(dir,entry.name);
  const rel=relative(root,abs).split("\\").join("/");
  if(!rel.includes("/")&&skip.has(rel))continue;
  const url="/"+rel;
  if(isPrivateAssetPath(url))continue;
  if(entry.isDirectory()){
   if(rel.split("/")[0]&&skip.has(rel.split("/")[0]))continue;
   walk(abs);
  }else if(entry.isFile()){
   mkdirSync(join(out,rel,".."),{recursive:true});
   cpSync(abs,join(out,rel));
  }
 }
}
walk(root);
const leaked=[];
function audit(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
  const abs=join(dir,entry.name);
  if(entry.isDirectory())audit(abs);
  else{
   const rel="/"+relative(out,abs).split("\\").join("/");
   if(isPrivateAssetPath(rel))leaked.push(rel);
  }
 }
}
audit(out);
if(leaked.length)throw new Error("Private files copied into dist: "+leaked.join(", "));
console.log("Wrote",out,"without private source, markdown, or lockfiles.");
