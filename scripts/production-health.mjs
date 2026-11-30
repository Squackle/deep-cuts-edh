// Read-only production health check run by .github/workflows/production-health.yml.
// Checks: today's two daily puzzles exist (Chicago day, same as the site), and
// on Saturday/Sunday that a Friday Rescue Report from the last 8 days is listed.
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
export async function checkWeekly(now=new Date()){
 const dow=now.getUTCDay();
 if(dow!==6&&dow!==0)return [];
 try{
  const latest=latestWeekly(await(await get("/sitemap-weekly.xml")).text());
  const age=latest?(now-Date.parse(latest+"T00:00:00Z"))/86400000:Infinity;
  return [{name:"weekly Rescue Report",ok:age<=8,detail:latest?`latest ${latest}`:"none listed"}];
 }catch(e){return [{name:"weekly Rescue Report",ok:false,detail:String(e?.message||e)}]}
}
export async function checkHome(){
 try{await get("/");return [{name:"homepage",ok:true,detail:"200"}]}
 catch(e){return [{name:"homepage",ok:false,detail:String(e?.message||e)}]}
}
if(import.meta.url===`file://${process.argv[1]}`){
 const results=[...await checkHome(),...await checkPuzzles(),...await checkWeekly()];
 for(const r of results)console.log(`${r.ok?"PASS":"FAIL"} ${r.name}: ${r.detail}`);
 process.exitCode=results.every(r=>r.ok)?0:1;
}
