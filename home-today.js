/* Homepage: mark today's daily puzzles as played or done, from this device's own
 * Arcade progress (localStorage only; nothing is sent anywhere). */
(()=>{"use strict";
 const KEY="deepcuts:arcade-journey:v1";
 const today=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 function mark(doc=document,store=localStorage,day=today()){
  let entries={};
  try{const data=JSON.parse(store.getItem(KEY)||"null");if(data&&data.version===1&&data.entries&&typeof data.entries==="object")entries=data.entries}catch{}
  const links=[...doc.querySelectorAll("[data-daily-game]")];let done=0;
  for(const link of links){
   const entry=entries[link.dataset.dailyGame+":daily:"+day];
   const state=link.querySelector(".home-puzzle-state");if(!state)continue;
   if(entry&&entry.day===day&&entry.finished===true){done++;link.classList.add("is-done");state.textContent="Done"}
   else if(entry&&entry.day===day&&Number(entry.progress)>0)state.textContent="Keep going";
  }
  const count=doc.getElementById("homePuzzleCount");
  if(count&&done)count.textContent=done===links.length?"All "+done+" done today. New ones at midnight Central.":done+" of "+links.length+" done today";
  return done;
 }
 globalThis.deepCutsHomeToday=mark;
 if(typeof document!=="undefined")try{mark()}catch{}
})();
