// Read-only inventory for the staged CSP / Trusted Types work in issue #87.
// It lists what a restrictive policy would have to allow or migrate first:
// external script origins (static, injected by middleware, or created at
// runtime), executable inline scripts, inline event handlers, inline styles,
// frames and DOM HTML sinks. It changes nothing and deploys nothing.
//
//   node scripts/csp-inventory.mjs          # markdown report
//   node scripts/csp-inventory.mjs --json   # machine-readable summary
import {execFileSync} from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath,pathToFileURL} from "node:url";

const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
// Paths that never ship to the browser as page code.
const SERVER_ONLY=/^(?:functions|workers|src|docs|migrations|db|incubators|\.github|node_modules)\/|(?:^|\/)(?:tests|scripts)\//;

function tracked(root){
 return execFileSync("git",["ls-files","-z"],{cwd:root,encoding:"utf8"}).split("\0").filter(Boolean);
}
const origin=url=>{try{return new URL(url).origin}catch{return null}};
function add(map,key,file){if(!map.has(key))map.set(key,new Set());map.get(key).add(file)}
const sorted=map=>[...map].sort(([a],[b])=>a.localeCompare(b)).map(([key,files])=>({key,files:[...files].sort()}));

export function inventory(root=ROOT){
 const files=tracked(root).filter(f=>!SERVER_ONLY.test(f)&&/\.(?:html|js|mjs)$/.test(f));
 const scriptOrigins=new Map(),inlineScripts=new Map(),handlers=new Map(),styleAttrs=new Map(),
  styleBlocks=new Map(),frames=new Map(),sinks=new Map();
 for(const file of files){
  const text=fs.readFileSync(path.join(root,file),"utf8");
  if(file.endsWith(".html")){
   for(const m of text.matchAll(/<script\b([^>]*)>/gi)){
    const attrs=m[1],src=/\bsrc\s*=\s*["']([^"']+)/i.exec(attrs)?.[1];
    if(src){const o=origin(src);if(o)add(scriptOrigins,o,file);continue}
    const type=/\btype\s*=\s*["']([^"']+)/i.exec(attrs)?.[1]?.toLowerCase();
    if(!type||type==="module"||type.includes("javascript"))add(inlineScripts,file,file);
   }
   for(const m of text.matchAll(/<iframe\b[^>]*\bsrc\s*=\s*["']([^"']+)/gi))add(frames,origin(m[1])||"same-origin",file);
   if(/<style\b/i.test(text))add(styleBlocks,file,file);
   if(/\sstyle\s*=\s*["']/i.test(text))add(styleAttrs,file,file);
  }
  // Inline handlers in markup or in HTML built by scripts.
  if(/<[a-z][^>]*\son[a-z]+\s*=\s*["']/i.test(text))add(handlers,file,file);
  // Script elements created at runtime, with the origin they load.
  if(/createElement\(\s*["']script["']\s*\)/.test(text)){
   const found=[...text.matchAll(/["'`](https:\/\/[a-z0-9.-]+)\//gi)].map(m=>m[1]).filter(o=>/googletagmanager|challenges\.cloudflare|googlesyndication/.test(o));
   for(const o of found.length?found:["same-origin"])add(scriptOrigins,o,file);
  }
  for(const m of text.matchAll(/\.(innerHTML|outerHTML|insertAdjacentHTML)\b|\bdocument\.write\b|\beval\s*\(|\bnew Function\s*\(/g)){
   add(sinks,file,file);
   const key="count:"+file;sinks.set(key,(sinks.get(key)||0)+1);
  }
 }
 // The AdSense tag is appended server-side by Pages middleware on ad pages.
 const middleware=fs.readFileSync(path.join(root,"functions/_middleware.js"),"utf8");
 for(const m of middleware.matchAll(/<script[^>]*src="(https:\/\/[^"]+)"/g))add(scriptOrigins,origin(m[1]),"functions/_middleware.js");
 const sinkFiles=[...sinks.keys()].filter(k=>!k.startsWith("count:")).sort()
  .map(file=>({file,count:sinks.get("count:"+file)})).sort((a,b)=>b.count-a.count||a.file.localeCompare(b.file));
 return {
  filesScanned:files.length,
  scriptOrigins:sorted(scriptOrigins).filter(x=>x.key!=="same-origin"),
  inlineScripts:sorted(inlineScripts).map(x=>x.key),
  inlineHandlers:sorted(handlers).map(x=>x.key),
  styleAttributes:sorted(styleAttrs).map(x=>x.key),
  styleBlocks:sorted(styleBlocks).map(x=>x.key),
  frames:sorted(frames),
  htmlSinks:{total:sinkFiles.reduce((n,x)=>n+x.count,0),files:sinkFiles}
 };
}

function markdown(r){
 const list=xs=>xs.length?xs.map(x=>"- `"+x+"`").join("\n"):"- none";
 return [
  "# CSP / Trusted Types inventory","",
  `Scanned ${r.filesScanned} browser-facing HTML/JS files.`,"",
  "## External script origins",...r.scriptOrigins.map(x=>`- ${x.key} (${x.files.join(", ")})`),"",
  `## Executable inline scripts (${r.inlineScripts.length})`,list(r.inlineScripts),"",
  `## Inline event handlers (${r.inlineHandlers.length})`,list(r.inlineHandlers),"",
  `## Pages with inline style blocks (${r.styleBlocks.length}) / style attributes (${r.styleAttributes.length})`,"",
  "## Frames",...r.frames.map(x=>`- ${x.key} (${x.files.join(", ")})`),"",
  `## HTML sinks for Trusted Types (${r.htmlSinks.total} in ${r.htmlSinks.files.length} files)`,
  ...r.htmlSinks.files.slice(0,25).map(x=>`- ${x.count} \`${x.file}\``),
  r.htmlSinks.files.length>25?`- …and ${r.htmlSinks.files.length-25} more files`:""
 ].join("\n");
}

if(import.meta.url===pathToFileURL(process.argv[1]).href){
 const result=inventory();
 console.log(process.argv.includes("--json")?JSON.stringify(result,null,1):markdown(result));
}
