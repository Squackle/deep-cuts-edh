/* Device-only daily win streak. This is not a profile badge or a leaderboard. */
import {previousChicagoDate} from "./chicago-date.js";
const keyFor=game=>"deepcuts:guest-streak:v1:"+game;
export function recordGuestWin(storage,game,day){
 if(!storage||!/^\d{4}-\d{2}-\d{2}$/.test(day||""))return {lastDay:"",count:0};
 const key=keyFor(game);
 let current={lastDay:"",count:0};
 try{const parsed=JSON.parse(storage.getItem(key)||"null");if(parsed&&typeof parsed.lastDay==="string")current=parsed}catch{}
 if(current.lastDay===day&&Number.isInteger(current.count))return {lastDay:day,count:current.count};
 const count=current.lastDay===previousChicagoDate(day)&&Number.isInteger(current.count)?current.count+1:1;
 const next={lastDay:day,count};
 try{storage.setItem(key,JSON.stringify(next))}catch{}
 return next;
}
export function readGuestStreak(storage,game,today){
 let current={lastDay:"",count:0};
 try{const parsed=JSON.parse(storage.getItem(keyFor(game))||"null");if(parsed)current=parsed}catch{}
 if(!Number.isInteger(current.count)||current.count<1)return {lastDay:"",count:0};
 if(current.lastDay!==today&&current.lastDay!==previousChicagoDate(today))return {lastDay:current.lastDay,count:0};
 return {lastDay:current.lastDay,count:current.count};
}
