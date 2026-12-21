/* Weekly Rescue engagement counts: reads, shares and Moxgate clicks per report.
 * Anonymous totals only (no visitor, IP, device or account data). The Friday
 * publisher reads GET to learn which kinds of picks people read and share.
 * Table: db/rescue-signals-2026-12-21.sql.
 */
const HEADERS={"Content-Type":"application/json; charset=utf-8","X-Content-Type-Options":"nosniff"};
const json=(data,status=200,cache="no-store")=>new Response(JSON.stringify(data),{status,headers:{...HEADERS,"Cache-Control":cache}});
export const KINDS=["read","share","moxgate"];
const FIRST_REPORT="2026-10-30";
const DAILY_CAP=5000; // per report, kind and day: keeps a runaway script from swamping the signal
const ALLOWED_ORIGINS=new Set(["https://deepcutsedh.com","https://www.deepcutsedh.com","https://deep-cuts-edh.pages.dev"]);
export function validReportDate(value,now=new Date()){
 if(typeof value!=="string"||!/^20\d\d-\d\d-\d\d$/.test(value))return false;
 const t=Date.parse(value+"T12:00:00Z");
 if(!Number.isFinite(t)||new Date(t).toISOString().slice(0,10)!==value)return false;
 // Weekly reports are Fridays from the first issue up to today.
 return new Date(t).getUTCDay()===5&&value>=FIRST_REPORT&&t<=now.getTime()+12*3600e3;
}
export async function onRequestGet({env}){
 if(!env.DB)return json({reports:[],error:"Signals unavailable"},503);
 try{
  const rows=await env.DB.prepare(`SELECT report_date,kind,SUM(count) AS total FROM rescue_signals GROUP BY report_date,kind ORDER BY report_date DESC LIMIT 600`).all();
  const by=new Map();
  for(const r of rows.results||[]){
   if(!KINDS.includes(r.kind))continue;
   const row=by.get(r.report_date)||{date:r.report_date,read:0,share:0,moxgate:0};
   row[r.kind]=Number(r.total)||0;by.set(r.report_date,row);
  }
  return json({reports:[...by.values()].slice(0,104),method:"Anonymous counts: one read, share and Moxgate click per browser per report"},200,"public, max-age=600");
 }catch(e){
  // Before the table exists, report no data instead of failing the picker.
  if(/no such table/i.test(String(e?.message)))return json({reports:[]},200,"public, max-age=300");
  console.error("Rescue signals GET failed",e);return json({reports:[],error:"Signals unavailable"},503);
 }
}
export async function onRequestPost({request,env}){
 if(!env.DB)return json({error:"Signals unavailable"},503);
 const origin=request.headers.get("Origin");
 if(!origin||!ALLOWED_ORIGINS.has(origin))return json({error:"Origin rejected"},403);
 if(!/^application\/json\b/i.test(request.headers.get("Content-Type")||""))return json({error:"JSON required"},415);
 if(Number(request.headers.get("content-length")||0)>200)return json({error:"Too large"},413);
 let body;try{body=JSON.parse((await request.text()).slice(0,200))}catch{return json({error:"Invalid JSON"},400)}
 const date=body?.date,kind=body?.kind;
 if(!validReportDate(date)||!KINDS.includes(kind))return json({error:"Invalid signal"},400);
 const day=new Date().toISOString().slice(0,10);
 try{
  await env.DB.prepare(`INSERT INTO rescue_signals(report_date,kind,day,count) VALUES(?,?,?,1)
   ON CONFLICT(report_date,kind,day) DO UPDATE SET count=count+1 WHERE count<${DAILY_CAP}`).bind(date,kind,day).run();
  return json({ok:true},202);
 }catch(e){console.error("Rescue signal write failed",e);return json({error:"Signals unavailable"},503)}
}
