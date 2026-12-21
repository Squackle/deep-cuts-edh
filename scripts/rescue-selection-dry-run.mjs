// Dry run of the Weekly Rescue commander picker against live Scryfall data.
// No AI, no writes. Shows what the code would pick for each Friday and how
// named commanders score.
//   node scripts/rescue-selection-dry-run.mjs [--dates 2026-11-27,2026-12-04] [--cases "Name;Name"] [--json out.json]
import {appendFileSync,writeFileSync} from 'node:fs';
import {selectCommander,scoreCandidate,deepScore,loadCatalogs,newSetWindow,buildPackage,bentNote,SCRYFALL} from '../workers/weekly-rescue-selection.js';
const WORKER='https://deep-cuts-weekly-publisher.logan-ottfamily.workers.dev';
const UA={'User-Agent':'DeepCutsEDH-RescueDryRun/1.0 (+https://deepcutsedh.com/rescues)','Accept':'application/json'};
const arg=name=>{const i=process.argv.indexOf('--'+name);return i>0?process.argv[i+1]:null};
async function fetchJson(url,{method='GET',body,allow404=false}={}){
 for(let attempt=0;attempt<3;attempt++){
  const r=await fetch(url,{method,body,headers:method==='POST'?{...UA,'Content-Type':'application/json'}:UA,signal:AbortSignal.timeout(20000)});
  if(allow404&&r.status===404)return null;
  if(r.status===429){await new Promise(res=>setTimeout(res,31000));continue}
  if(!r.ok)throw Error('HTTP '+r.status+' '+url);
  return r.json();
 }
 throw Error('rate limited '+url);
}
const fridays=()=>{const out=[];const d=new Date('2026-10-30T12:00:00Z');const end=Date.now()+7*864e5;while(d.getTime()<=end){out.push(d.toISOString().slice(0,10));d.setUTCDate(d.getUTCDate()+7)}return out};
const dates=(arg('dates')||'').split(',').filter(Boolean);
const useDates=dates.length?dates:fridays();
const memKV=new Map();const kv={get:async k=>memKV.get(k)??null,put:async(k,v)=>{memKV.set(k,v)}};
let index=[];try{index=(await fetchJson(WORKER+'/v1/index')).reports||[]}catch(e){console.error('index unavailable',e.message)}
const reports=new Map();
async function reportFor(date){if(!reports.has(date)){try{reports.set(date,(await fetchJson(WORKER+'/v1/report?date='+date)).report)}catch{reports.set(date,null)}}return reports.get(date)}
const lines=[];const out=s=>{lines.push(s);console.log(s)};
const fmtSignals=s=>`core ${s.core}, swaps ${s.bentTotal} (land ${s.bent.land}, ramp ${s.bent.ramp}, draw ${s.bent.draw}, removal ${s.bent.removal}, protection ${s.bent.protection}), matches ${s.total}, new ${s.newCards}, votes ${s.votes}, variety x${s.variety}`;
const json={dates:{},cases:[]};
out('# Weekly Rescue picker dry run\n');
out(`Published so far: ${index.map(r=>r.date+' '+r.commander).join('; ')||'none read'}\n`);
for(const date of useDates){
 const before=index.filter(r=>r.date<date);
 const recent=[];
 for(const r of before.filter(r=>(Date.parse(date)-Date.parse(r.date))/864e5<=35).slice(0,5)){const a=await reportFor(r.date);if(a)recent.push({name:a.commander.name,identity:(a.commander.identity||[]).join('').toLowerCase()||'c',themeIds:(a.selection?.themes||[]).map(t=>t.id)})}
 const exclude=new Set(before.map(r=>r.commander));
 let res;try{res=await selectCommander({fetchJson,kv,date,recent,exclude,log:m=>console.error(date,m)})}catch(e){out(`## ${date}\nFailed: ${e.message}\n`);continue}
 const {ranked,window,hooks}=res;const pick=ranked.find(r=>r.passed);
 const actual=index.find(r=>r.date===date);
 out(`## ${date}${actual?` (published: ${actual.commander})`:''}`);
 out(`New set window: ${window?window.sets.map(s=>s.code).join(', ')+' since '+window.since:'none'}${hooks?.length?'; hooks '+hooks.join(', '):''}`);
 out(`Scored ${ranked.length}, passed ${ranked.filter(r=>r.passed).length}`);
 for(const r of ranked.slice(0,6))out(`- ${r.passed?'✓':'✗'} **${r.card.name}** ${r.score} [${r.source}${r.page?' p'+r.page:''}, rank ${r.card.edhrec_rank??'n/a'}] ${(r.themes||[]).map(t=>t.label).join(' + ')} · ${r.signals?fmtSignals(r.signals):''}${r.reasons?.length?' · '+r.reasons.join(', '):''}`);
 if(pick){
  const pkg=buildPackage(pick.entries,pick.themeDefs);
  out(`\nPick: **${pick.card.name}** — core ${pkg.core.length}, swaps ${pkg.bentStaples.length}, ~$${pkg.cost.usd} for ${pkg.cost.priced}/${pkg.cost.total} priced`);
  out('Swaps: '+pkg.bentStaples.map(x=>`${x.name} (${x.role}${x.spellRole?'/'+x.spellRole:''}) — ${bentNote(x,pick.themeDefs)}`).join(' | '));
  out('Core: '+pkg.core.map(x=>x.name).join(', '));
  json.dates[date]={pick:pick.card.name,score:pick.score,themes:pick.themes,signals:pick.signals,package:pkg,ranked:ranked.map(r=>({name:r.card.name,score:r.score,passed:r.passed,source:r.source,reasons:r.reasons}))};
 }
 out('');
}
const cases=(arg('cases')||'').split(';').map(s=>s.trim()).filter(Boolean);
const caseNames=[...new Set([...cases,...index.map(r=>r.commander)])];
if(caseNames.length){
 out('## Named commanders');
 const catalogs=await loadCatalogs(fetchJson,kv);
 let window=null;try{window=newSetWindow((await fetchJson(SCRYFALL+'/sets')).data,new Date().toISOString().slice(0,10))}catch{}
 const {makeSearch}=await import('../workers/weekly-rescue-selection.js');const search=makeSearch(fetchJson);
 for(const name of caseNames){
  try{
   await new Promise(r=>setTimeout(r,600));
   const card=await fetchJson(SCRYFALL+'/cards/named?exact='+encodeURIComponent(name));
   const first=await scoreCandidate(search,{card,source:'case'},catalogs,{window});
   const r=first.cards?await deepScore(search,first,{window}):first;
   const pkg=r.entries?buildPackage(r.entries,r.themeDefs):null;
   out(`- ${r.passed?'✓':'✗'} **${card.name}** ${r.score} [rank ${card.edhrec_rank??'n/a'}] ${(r.themes||[]).map(t=>t.label).join(' + ')} · ${r.signals?fmtSignals(r.signals):''}${r.reasons?.length?' · '+r.reasons.join(', '):''}`);
   if(pkg)out(`  - swaps: ${pkg.bentStaples.map(x=>x.name+' ('+x.role+(x.spellRole?'/'+x.spellRole:'')+')').join(', ')||'none'}`);
   json.cases.push({name:card.name,score:r.score,passed:r.passed,themes:r.themes,signals:r.signals,swaps:pkg?.bentStaples.map(x=>x.name)});
  }catch(e){out(`- ${name}: ${e.message}`)}
 }
}
if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
const jsonPath=arg('json');if(jsonPath)writeFileSync(jsonPath,JSON.stringify(json,null,1));
