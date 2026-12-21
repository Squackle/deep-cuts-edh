// Counts one read, share and Moxgate click per browser per Weekly Rescue.
// Sends only the report date and the kind; nothing about the visitor.
const page=document.querySelector('[data-rescue-date]');
const date=page?.dataset.rescueDate;
const sent=kind=>{try{return localStorage.getItem(`deepcuts:rescue-signal:${date}:${kind}`)==='1'}catch{return true}};
function send(kind){
 if(!date||sent(kind))return;
 try{localStorage.setItem(`deepcuts:rescue-signal:${date}:${kind}`,'1')}catch{return}
 fetch('/api/rescue-signals',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({date,kind}),keepalive:true,credentials:'omit'}).catch(()=>{});
}
if(date){
 // A read is 20 seconds with the page visible.
 let seen=0,last=document.visibilityState==='visible'?Date.now():0;
 const tick=()=>{if(document.visibilityState==='visible'){const now=Date.now();if(last)seen+=now-last;last=now;if(seen>=20000){send('read');clearInterval(timer)}}else last=0};
 const timer=setInterval(tick,2000);
 document.addEventListener('visibilitychange',tick);
 document.addEventListener('click',e=>{
  const t=e.target instanceof Element?e.target:null;
  if(t?.closest('[data-share-action],.share-card-actions a'))send('share');
  if(t?.closest('a.weekly-moxgate'))send('moxgate');
 });
}
