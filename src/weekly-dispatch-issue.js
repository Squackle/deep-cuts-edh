/* Weekly Dispatch issue composer (issue #66).
 * Builds a deterministic digest from content that is ALREADY published on the
 * site: the Weekly Rescue Report archive, the four daily Arcade puzzles and the
 * public Commander tools. It never invents new content, never reads profiles,
 * drafts or private posts, and never sends email. Delivery of new Rescue Reports
 * stays with the free follow.it feed subscription (/feed.xml, /subscribe).
 */
import {renderWeeklyDispatch} from './weekly-dispatch-template.js';

const DAY=86400000;
export const DISPATCH_GAMES=Object.freeze([
 {title:'Cold Case: identify a forgotten commander in five clues',url:'/games/cold-case'},
 {title:'Obscurity Ladder: rank five legends by Commander usage',url:'/games/obscurity-ladder'},
 {title:'Arcane Cipher: crack today\'s card cipher',url:'/games/arcane-cipher'},
 {title:'Conspiracy Board: connect today\'s suspects',url:'/games/conspiracy-board'}
]);
export const DISPATCH_TOOLS=Object.freeze([
 {title:'No commander idea yet? Try the Commander Matchmaker',url:'/matchmaker'},
 {title:'Find surprising synergy cards with the Deep Cut Finder',url:'/deep-cut-finder'}
]);
const dateOk=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d+'T12:00:00Z'));
const clip=(s,n)=>{s=String(s||'').replace(/\s+/g,' ').trim();return s.length>n?s.slice(0,n-1).trimEnd()+'…':s};
const longDate=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric',timeZone:'UTC'});
const reportStory=r=>({title:clip(r.commander+(r.theme?': '+r.theme:''),90),url:'/rescues/'+r.date});

// Week label = the Monday of the week containing `now` (America/Chicago is close
// enough to UTC for a weekly label; the label is display-only).
export function weekOf(now=new Date()){
 const d=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
 d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7));
 return d.toISOString().slice(0,10);
}

/* Returns {ok, reason?, warnings[], issue?, rendered?, sources}.
 * ok=false means "do not send this week" (no published reports at all). */
export function composeWeeklyDispatch({reports,now=new Date(),archiveUnavailable=false}={}){
 const rows=(Array.isArray(reports)?reports:[])
  .filter(r=>r&&dateOk(r.date)&&typeof r.commander==='string'&&r.commander.trim()&&Date.parse(r.date+'T00:00:00Z')<=now.getTime())
  .sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
 const warnings=[];
 if(archiveUnavailable)warnings.push('The weekly report service was unreachable, so only reports kept in the repository are listed.');
 if(!rows.length)return {ok:false,reason:'No published Weekly Rescue Report exists yet, so there is nothing real to feature.',warnings,sources:[]};
 const lead=rows[0];
 const ageDays=Math.floor((now.getTime()-Date.parse(lead.date+'T00:00:00Z'))/DAY);
 // Repetition guard: a digest whose lead story is more than a week old would
 // repeat last week's issue. It still previews, but is flagged as not send-ready.
 const fresh=ageDays<=7;
 if(!fresh)warnings.push('The newest Rescue Report is '+ageDays+' days old, so this issue would repeat last week. Skip sending until a new report is published.');
 const weekLabel='Week of '+longDate(weekOf(now));
 const issue={
  weekLabel,
  featured:reportStory(lead),
  stories:[...rows.slice(1,4).map(reportStory),...DISPATCH_TOOLS],
  games:DISPATCH_GAMES.map(g=>({...g}))
 };
 const rendered=renderWeeklyDispatch({...issue,preview:true});
 return {
  ok:true,sendReady:fresh&&!archiveUnavailable,warnings,issue,rendered,
  lead:{date:lead.date,commander:lead.commander,theme:lead.theme||'',headline:clip(lead.headline,220)},
  sources:[lead,...rows.slice(1,4)].map(r=>({date:r.date,commander:r.commander,url:'https://deep-cuts-edh.pages.dev/rescues/'+r.date}))
 };
}
