// Read-only production health check run by .github/workflows/production-health.yml.
// Checks: today's two daily puzzles exist (Chicago day, same as the site), and
// on Saturday/Sunday that a Friday Rescue Report from the last 8 days is listed,
// and that owner-only pages and APIs are behind Cloudflare Access.
// Prints one line per check and exits 1 if any fail. Never sends personal data.
const BASE=process.env.HEALTH_BASE||"https://deep-cuts-edh.pages.dev";
export const chicagoDay=(now=new Date())=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
async function get(path,attempts=3){
 let last;
 for(let i=0;i<attempts;i++){
  try{const r=await fetch(BASE+path,{headers:{"Cache-Control":"no-cache","User-Agent":"deep-cuts-health-check"}});if(r.ok)return r;last=Error("HTTP "+r.status)}
  catch(e){last=e}
  await new Promise(r=>setTimeout(r,2000*(i+1)));
 }
 throw last;
}
export async function checkPuzzles(now=new Date()){
 const today=chicagoDay(now),out=[];
 for(const game of ["cold","ladder"]){
  try{
   const data=await(await get(`/api/daily-games?action=state&game=${game}`)).json();
   const ok=data?.game===game&&data?.day===today&&!!data?.snapshot;
   out.push({name:`daily puzzle ${game}`,ok,detail:ok?today:`expected ${today}, got ${data?.day||"none"}`});
  }catch(e){out.push({name:`daily puzzle ${game}`,ok:false,detail:String(e?.message||e)})}
 }
 return out;
}
export function latestWeekly(xml){
 const dates=[...xml.matchAll(/\/rescues\/(20\d\d-\d\d-\d\d)</g)].map(m=>m[1]).sort();
 return dates.at(-1)||null;
}
// The newest Friday whose publishing window (10:00-13:59 Chicago) has closed.
// Before Dec 2026 this allowed 8 days and only looked on weekends, so a missed
// Friday went unnoticed until the following week.
export function expectedWeekly(now=new Date()){
 const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
 const back=(d.getUTCDay()-5+7)%7;
 d.setUTCDate(d.getUTCDate()-back);
 if(back===0&&now.getUTCHours()<20)d.setUTCDate(d.getUTCDate()-7);
 return d.toISOString().slice(0,10);
}
export async function checkWeekly(now=new Date()){
 try{
  const latest=latestWeekly(await(await get("/sitemap-weekly.xml")).text());
  const expected=expectedWeekly(now);
  const ok=!!latest&&latest>=expected;
  return [{name:"weekly Rescue Report",ok,detail:latest?`latest ${latest}${ok?"":`, expected ${expected}`}`:"none listed"}];
 }catch(e){return [{name:"weekly Rescue Report",ok:false,detail:String(e?.message||e)}]}
}
export async function checkHome(){
 try{await get("/");return [{name:"homepage",ok:true,detail:"200"}]}
 catch(e){return [{name:"homepage",ok:false,detail:String(e?.message||e)}]}
}
// Owner tools must stay behind Cloudflare Access (issue #108): an anonymous
// request has to be redirected to the Access sign-in, never served.
export const OWNER_PATHS=Object.freeze(["/member-operations.html","/member-operations","/diagnostics.html","/diagnostics",
 "/api/owner-ops","/api/owner-members","/api/kofi-diagnostics","/api/kofi-member-issue"]);
export const accessGuarded=(status,location)=>(status===302||status===303)&&/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com\//.test(location||"");
export async function checkOwnerAccess(){
 const out=[];
 for(const path of OWNER_PATHS){
  try{
   const r=await fetch(BASE+path,{redirect:"manual",headers:{"User-Agent":"deep-cuts-health-check"}});
   const ok=accessGuarded(r.status,r.headers.get("location"));
   out.push({name:`owner sign-in ${path}`,ok,detail:ok?"redirects to Access":`HTTP ${r.status}`});
  }catch(e){out.push({name:`owner sign-in ${path}`,ok:false,detail:String(e?.message||e)})}
 }
 return out;
}
if(import.meta.url===`file://${process.argv[1]}`){
 const results=[...await checkHome(),...await checkOwnerAccess(),...await checkPuzzles(),...await checkWeekly()];
 for(const r of results)console.log(`${r.ok?"PASS":"FAIL"} ${r.name}: ${r.detail}`);
 process.exitCode=results.every(r=>r.ok)?0:1;
}
