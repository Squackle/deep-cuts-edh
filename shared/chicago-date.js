/* America/Chicago calendar dates, including daylight-saving midnights.
   One implementation for Pages Functions and the browser kit. */
export function chicagoDate(now=new Date()){
 const parts=new Intl.DateTimeFormat("en-US",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
 const get=k=>parts.find(p=>p.type===k)?.value||"";
 return get("year")+"-"+get("month")+"-"+get("day");
}
export function previousChicagoDate(day){
 return new Date(Date.parse(day+"T00:00:00Z")-86400000).toISOString().slice(0,10);
}
export function shiftChicagoDate(day,delta){
 return new Date(Date.parse(day+"T00:00:00Z")+delta*86400000).toISOString().slice(0,10);
}
export function msUntilNextChicagoDate(now=new Date()){
 const today=chicagoDate(now),start=now.getTime();
 let low=start,high=start+27*60*60*1000;
 while(high-low>1000){
  const mid=Math.floor((high+low)/2);
  if(chicagoDate(new Date(mid))===today)low=mid;else high=mid;
 }
 return Math.max(0,high-start);
}
export function formatCountdown(ms){
 const total=Math.max(0,Math.ceil(ms/60000));
 const hours=Math.floor(total/60),minutes=total%60;
 return hours+"h "+String(minutes).padStart(2,"0")+"m";
}
