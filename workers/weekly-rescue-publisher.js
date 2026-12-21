/* Deep Cuts EDH autonomous weekly Rescue Report research.
 * Cron every 15 minutes 15:00-18:45 UTC on Fridays. The Chicago local-hour guard
 * publishes at 10:00 every season; 11:00-13:59 local are catch-up retries that
 * only run while that Friday's report is still missing (Dec 4 2026 was lost
 * because every 10:00 attempt failed one outline check and nothing retried).
 * No access to production identity, billing, game data or their database.
 * Sources: Scryfall public card records; originality is editorial, never a measured EDHREC deck percentage.
 * Since Dec 21 2026 code picks the commander and its cards (weekly-rescue-selection.js):
 * it scores core cards and themed land/ramp/draw/removal swaps, reading both card faces.
 * The AI only explains the package it is given.
 */
import {selectCommander,buildPackage,bentNote,selectionRecord,SITE_ORIGIN} from './weekly-rescue-selection.js';
export const MODEL='@cf/meta/llama-3.3-70b-instruct-fp8-fast';
const SOURCE='https://api.scryfall.com';
const headers={'User-Agent':'DeepCutsEDH-WeeklyRescue/1.0 (+https://deepcutsedh.com/rescues)','Accept':'application/json'};
const publicHeaders={'Content-Type':'application/json; charset=utf-8','Cache-Control':'public, max-age=180','Access-Control-Allow-Origin':'https://deepcutsedh.com','X-Content-Type-Options':'nosniff'};
const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:publicHeaders});
const chicago=(d=new Date())=>Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(d).map(x=>[x.type,x.value]));
const dateKey=p=>`${p.year}-${p.month}-${p.day}`;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const fail=msg=>{throw Error(msg)};
const clean=(x,max=1500)=>typeof x==='string'?x.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max):'';
// Workers AI can return parsed JSON in .response or textual choices.
export const jsonFromModel=x=>{
 const value=typeof x==='string'?x:(x?.response??x?.choices?.[0]?.message?.content??'');
 if(value&&typeof value==='object'&&!Array.isArray(value))return value;
 if(typeof value!=='string')fail('AI supplied unsupported JSON response');
 const start=value.indexOf('{'),end=value.lastIndexOf('}');
 if(start<0||end<start)fail('AI supplied no JSON');
 const parsed=JSON.parse(value.slice(start,end+1));
 if(!parsed||typeof parsed!=='object'||Array.isArray(parsed))fail('AI supplied invalid JSON object');
 return parsed;
};
// Card art comes from the image CDN URL included with the verified Scryfall
// record. Never make an image request to the rate-limited /cards/named API.
export const verifiedCardImageUrl=card=>{
 const value=card?.image_uris?.normal||card?.card_faces?.find(face=>face.image_uris?.normal)?.image_uris?.normal;
 if(typeof value!=='string')return null;
 try{const u=new URL(value);return u.protocol==='https:'&&u.hostname==='cards.scryfall.io'&&/^\/normal\/(?:front|back)\/[a-f0-9]\/[a-f0-9]\/[a-f0-9-]{36}\.jpg$/.test(u.pathname)?u.href:null}
 catch{return null}
};
const scryfallLink=url=>{try{const u=new URL(String(url||''));u.searchParams.delete('utm_source');return u.href}catch{return null}};
const eligible=x=>x&&x.lang==='en'&&x.legalities?.commander==='legal'&&x.games?.includes('paper')&&Array.isArray(x.color_identity)&&x.color_identity.length<=5&&!!(x.oracle_text||x.card_faces?.[0]?.oracle_text);
const cardMini=x=>({name:x.name,oracle:clean(x.oracle_text||x.card_faces?.map(f=>f.oracle_text).join(' // ')||'',1100),type:clean(x.type_line,120),colors:x.color_identity,rank:Number.isInteger(x.edhrec_rank)?x.edhrec_rank:null,scryfall:scryfallLink(x.scryfall_uri),price:Number.isFinite(Number(x.prices?.usd))?Number(x.prices.usd):null,imageUrl:verifiedCardImageUrl(x)});
// One JSON request to Scryfall or the site's public nominations board.
async function fetchJson(url,{method='GET',body,allow404=false}={}){
 const response=await fetch(url,{method,headers:method==='POST'?{...headers,'Content-Type':'application/json'}:headers,body,signal:AbortSignal.timeout(16000)});
 if(allow404&&response.status===404)return null;
 if(!response.ok)fail('Source request failed '+response.status);
 return response.json();
}
async function think(env,messages,max_tokens){if(!env.AI)fail('Workers AI binding missing');const response=await env.AI.run(MODEL,{messages,max_tokens,temperature:0.35});return jsonFromModel(response)}
const editorialSystem=`You are a careful Magic: The Gathering Commander researcher. Use ONLY supplied Scryfall Oracle descriptions and candidate data as established facts. Do not invent EDHREC commander deck counts, adoption rates, test results, prices, unsupported rules, or citations. Avoid definitive combo or infinite-loop claims. Distinguish original strategic hypotheses from verified Oracle text. Return a single valid JSON object and no markdown.`;
// House style for the published article. Learned from weak automated drafts:
// vague verbs, a placeholder headline, and card notes that misread Oracle text.
const STYLE=`House style: write like a sharp Commander columnist talking to a friend. Short, concrete sentences. Every claim about a card must follow directly from its supplied Oracle text; never say a card makes a type or color of mana its text does not mention. Explain HOW each card connects to the commander's own text, naming the exact words that make it work. Never use the words utilize, leverage, synergy, synergize, advantage, unique, or "game-changing". The headline is a punchy full sentence about the strategy (not "<Commander> Rescue Report", not just the commander's name). The theme is 2 to 6 words and never promises infinite mana or combos.`;
// Measurable editorial floor. A report that fails is rewritten, never published.
const BANNED=/\b(infinite combo|guaranteed (?:win|kill)|always win|100%|according to EDHREC|\d+% of (?:decks|players)|playtested|proven in testing)\b/i;
const VAGUE=/\b(utiliz\w*|leverag\w*|synerg\w*|game-changing)\b/i;
export function qualityIssues(report){
 const issues=[];const s=report?.sections||{};const name=String(report?.commander?.name||'');
 const first=name.split(',')[0].trim().toLowerCase();const headline=String(s.headline||'').trim().toLowerCase();
 if(!headline||/rescue report$/.test(headline)||headline===first||headline===name.toLowerCase())issues.push('headline is a placeholder; write a full sentence about the strategy');
 if(/\binfinite\b/i.test(String(report?.theme||'')+' '+String(report?.hook||'')))issues.push('theme or hook promises infinite effects');
 const words=String(report?.theme||'').trim().split(/\s+/).filter(Boolean).length;if(words<2||words>6)issues.push('theme must be 2 to 6 words');
 const minimum={diagnosis:220,prescription:300,earlyGame:140,midGame:140,lateGame:140,risks:180,verdict:150};
 for(const [key,min] of Object.entries(minimum))if(String(s[key]||'').length<min)issues.push(key+' is too thin (at least '+min+' characters)');
 const syn=Array.isArray(report?.synergies)?report.synergies:[];
 if(syn.length<6)issues.push('at least six key cards need explanations');
 for(const x of syn)if(String(x?.why||'').length<70)issues.push('the note for '+x?.name+' is too short; explain how it works with the commander');
 const prose=Object.values(s).join(' ');
 const cited=syn.filter(x=>x?.name&&prose.includes(x.name)).length;if(cited<3)issues.push('the strategy sections must name at least three of the key cards');
 const swaps=Array.isArray(report?.package?.bentStaples)?report.package.bentStaples:[];
 if(swaps.length>=2&&!swaps.some(x=>x?.name&&prose.includes(x.name)))issues.push('the prescription must name at least two of the themed staple swaps and the slot each replaces');
 if(VAGUE.test(prose+' '+syn.map(x=>x?.why).join(' ')+' '+String(report?.hook||'')))issues.push('replace vague words (utilize, leverage, synergy) with what the cards actually do');
 return issues;
}
// The model often writes a hook or reason a little past the layout limit.
// Trim it at a sentence (or word) boundary instead of discarding the week.
export function fitText(value,limit){
 const text=clean(value,4000).replace(/\s+/g,' ');
 if(text.length<=limit)return text;
 const cut=text.slice(0,limit);
 const sentence=Math.max(cut.lastIndexOf('. '),cut.lastIndexOf('! '),cut.lastIndexOf('? '));
 if(sentence>=limit*0.5)return cut.slice(0,sentence+1);
 const word=cut.slice(0,limit-1).lastIndexOf(' ');
 return (word>=limit*0.5?cut.slice(0,word):cut.slice(0,limit-1)).replace(/[\s,;:—-]+$/,'')+'…';
}
export function tidyProposal(proposal){
 if(!proposal||typeof proposal!=='object')return proposal;
 const next={...proposal};
 for(const [field,limit] of [['usualBuild',70],['hook',210],['selectionReason',220]])if(typeof next[field]==='string')next[field]=fitText(next[field],limit);
 return next;
}
// Reject an invalid outline before spending card lookup or article tokens.
export function proposalIssues(proposal,pool,allowed=null){
 const issues=[];
 if(!pool.some(x=>x.name===proposal?.commander))issues.push('Model selected nonexistent candidate');
 for(const [field,limit] of [['usualBuild',70],['theme',80],['hook',210],['selectionReason',220]]){
  if(typeof proposal?.[field]!=='string'||!proposal[field].trim()||proposal[field].length>limit)issues.push('Invalid '+field);
 }
 const words=String(proposal?.theme||'').trim().split(/\s+/).filter(Boolean).length;
 if(words<2||words>6)issues.push('theme must be 2 to 6 words');
 if(/\binfinite\b/i.test(String(proposal?.theme||'')+' '+String(proposal?.hook||'')))issues.push('theme or hook promises infinite effects');
 const names=Array.isArray(proposal?.supportCards)?proposal.supportCards.map(n=>clean(n,130).toLowerCase()).filter(Boolean):[];
 if(new Set(names).size<7||names.length>14)issues.push('Invalid evidence card list');
 if(allowed){const ok=new Set([...allowed].map(n=>n.toLowerCase()));const extra=names.filter(n=>!ok.has(n));if(extra.length)issues.push('supportCards must come from the supplied package; not in it: '+extra.slice(0,4).join(', '))}
 return issues;
}
const lowerId=c=>(Array.isArray(c)?c:[]).map(x=>String(x).toLowerCase()).join('')||'c';
const daysBetween=(a,b)=>Math.abs(Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/864e5;
// Published commanders are never picked again; the last five weeks also steer
// the pick away from repeating a color identity or theme.
async function recentContext(env,date){
 const list=await readIndex(env);const recent=[];
 for(const row of list.filter(r=>r.date<date&&daysBetween(r.date,date)<=35).slice(0,5)){
  try{const a=await readArticle(env,row.date);if(a)recent.push({name:a.commander.name,identity:lowerId(a.commander.identity),themeIds:(a.selection?.themes||[]).map(t=>t.id)})}catch{}
 }
 let failed=[];try{failed=JSON.parse(await env.REPORTS.get('failed:'+date)||'[]')}catch{}
 // Anonymous reads, shares and Moxgate clicks per report (site D1, via its public API).
 let history=null;
 try{
  const data=await fetchJson(SITE_ORIGIN+'/api/rescue-signals');
  const signals=Array.isArray(data?.reports)?data.reports:[];
  const articles=[];
  for(const row of list.filter(r=>r.date<date&&signals.some(s=>s.date===r.date)).slice(0,30)){try{const a=await readArticle(env,row.date);if(a)articles.push(a)}catch{}}
  history={signals,articles};
 }catch(e){console.log('Rescue signals unavailable',clean(e?.message,120))}
 return {recent,history,exclude:new Set([...list.map(r=>r.commander),...(Array.isArray(failed)?failed:[])])};
}
async function rememberFailure(env,date,name){
 try{const raw=await env.REPORTS.get('failed:'+date);const list=JSON.parse(raw||'[]');if(!list.includes(name))list.push(name);await env.REPORTS.put('failed:'+date,JSON.stringify(list),{expirationTtl:14*86400})}catch{}
}
const brief=x=>({name:x.name,type:x.type,role:x.role==='core'?undefined:x.role,otherFace:x.spellRole||undefined,oracle:clean(x.oracle,300)});
async function research(env,date){
 const {recent,exclude,history}=await recentContext(env,date);
 const {ranked,window,learned}=await selectCommander({fetchJson,kv:env.REPORTS,date,recent,exclude,history,log:m=>console.log('Rescue selection',m)});
 const pick=ranked.find(r=>r.passed);
 if(!pick)fail('No commander passed the package check ('+ranked.length+' scored)');
 const commander=cardMini(pick.card);
 const pkg=buildPackage(pick.entries,pick.themeDefs);
 const packageNames=[...pkg.core,...pkg.bentStaples].map(x=>x.name);
 try{return await write(env,date,{pick,ranked,window,learned,commander,pkg,packageNames})}
 catch(e){await rememberFailure(env,date,commander.name);throw e}
}
async function write(env,date,{pick,ranked,window,learned,commander,pkg,packageNames}){
 const themes=pick.themes.map(t=>t.label);
 const facts={themes,coreCards:pkg.core.length,themedSwaps:pkg.bentStaples.length,swapsByRole:pick.signals.bent,listedPriceUsd:pkg.cost.usd};
 const proposalMessages=[{role:'system',content:editorialSystem},{role:'user',content:`Our code picked this week's commander because its own text reshapes the deck: it has a real core of cards that only work with it, and it bends the slots most decks fill with the same staples (lands, ramp, draw, removal) toward its theme. Double-faced cards with a land on one face count as land slots. You do not choose the commander or the cards. Write the outline for this package. Never claim numeric theme adoption. Return JSON with: "usualBuild" (max 70 chars; label as approximate), "theme" (max 80 chars), "hook" (max 210 chars), "selectionReason" (max 220 chars; say what makes the deck different, naming at least one themed land, ramp, draw or removal swap), "supportCards" (array of 8-12 exact names taken ONLY from the package below that best show the plan). ${STYLE} Commander: ${JSON.stringify(commander)}. Found by code: ${JSON.stringify(facts)}. Core cards: ${JSON.stringify(pkg.core.map(brief))}. Themed staple swaps: ${JSON.stringify(pkg.bentStaples.map(brief))}`}];
 let proposal,problems=[];
 for(let attempt=0;attempt<3;attempt++){
  const messages=problems.length?proposalMessages.map((message,i)=>i===proposalMessages.length-1?{...message,content:message.content+'\nThe previous outline was rejected: '+problems.join('; ')+'. Return a corrected outline using only the supplied package.'}:message):proposalMessages;
  try{proposal=tidyProposal({...await think(env,messages,1550),commander:commander.name});problems=proposalIssues(proposal,[commander],packageNames)}
  catch(e){problems=[clean(e?.message,140)||'unreadable outline']}
  if(!problems.length)break;
  await sleep(300);
 }
 if(problems.length)fail('Editorial outline rejected: '+problems.join('; '));
 const evidence=[...pkg.core,...pkg.bentStaples];
 const validByName=new Map(evidence.map(x=>[x.name.toLowerCase(),x]));
 const featured=proposal.supportCards.map(n=>validByName.get(clean(n,130).toLowerCase())).filter(Boolean);
 const articlePrompt=`Write an honest original Commander Rescue Report for this package, anchored STRICTLY to these English Scryfall Oracle texts. Our code found the cards; explain how they work with the commander. Only cite names supplied here and do not state a precise rule interaction without direct support. No deck is playtested; do not claim verified combos, a 100-card list, prices or measured archetype adoption. In the prescription, name at least two of the themed staple swaps and say which ordinary slot each replaces. Return JSON ONLY with string fields: "headline" (max 95 chars), "diagnosis" (max 500 chars), "prescription" (max 650 chars), "earlyGame" (max 360 chars), "midGame" (max 360 chars), "lateGame" (max 360 chars), "risks" (max 450 chars), "verdict" (max 380 chars), a "synergies" array of at least SIX objects {"name":"exact card name from the featured cards","why":"explanation up to 240 chars"}, and a "swapNotes" array with one object per themed staple swap {"name":"exact swap name","why":"up to 180 chars: which ordinary slot it fills and why it is better here"}. Commander: ${JSON.stringify(commander)}. Hypothesis: ${JSON.stringify({usualBuild:proposal.usualBuild,theme:proposal.theme,hook:proposal.hook,selectionReason:proposal.selectionReason})}. Featured cards: ${JSON.stringify(featured.map(brief))}. Themed staple swaps: ${JSON.stringify(pkg.bentStaples.map(brief))}. Rest of the core (names only): ${JSON.stringify(pkg.core.map(x=>x.name).filter(n=>!featured.some(f=>f.name===n)))}\n${STYLE}`;
 let feedback='';let lastIssues=[];
 for(let attempt=0;attempt<3;attempt++){
  const article=await think(env,[{role:'system',content:editorialSystem},{role:'user',content:articlePrompt+feedback}],3400);
  let item;try{item=assemble(article)}catch(e){lastIssues=[clean(e?.message,140)];feedback=`\nYour previous draft was rejected: ${lastIssues.join('; ')}. Fix every point.`;continue}
  lastIssues=qualityIssues(item);
  if(!lastIssues.length)return item;
  feedback=`\nYour previous draft was rejected by the editor: ${lastIssues.slice(0,6).join('; ')}. Rewrite the whole report and fix every point.`;
  await sleep(300);
 }
 fail('Editorial quality floor not met: '+lastIssues.slice(0,3).join('; '));
 function assemble(article){
 if(!Array.isArray(article.synergies))fail('No synergies');let examples=[];for(const row of article.synergies){const v=validByName.get(clean(row?.name,130).toLowerCase());if(v&&!examples.some(x=>x.name===v.name)&&clean(row.why).length>=25)examples.push({name:v.name,why:clean(row.why,240),oracle:v.oracle,url:v.url})}
 if(examples.length<5)fail('Not enough verified named synergy cards');
 const keys=['headline','diagnosis','prescription','earlyGame','midGame','lateGame','risks','verdict'];const sections={};for(const key of keys){sections[key]=clean(article[key],key==='prescription'?650:500);if(sections[key].length<(key==='headline'?18:55))fail('Incomplete researched section '+key)}
 const notes=new Map((Array.isArray(article.swapNotes)?article.swapNotes:[]).map(x=>[clean(x?.name,130).toLowerCase(),fitText(x?.why,180)]));
 const bentStaples=pkg.bentStaples.map(x=>{const note=notes.get(x.name.toLowerCase())||'';const ok=note.length>=40&&!VAGUE.test(note)&&!BANNED.test(note);return {name:x.name,role:x.role,otherFace:x.spellRole||null,url:x.url,price:x.price,why:ok?note:bentNote(x,pick.themeDefs)}});
 if([Object.values(sections).join(' '),examples.map(x=>x.why).join(' ')].some(x=>BANNED.test(x)))fail('Unsafe or unsupported editorial certainty');
 return {version:3,date,createdAt:new Date().toISOString(),commander:{name:commander.name,identity:commander.colors,oracle:commander.oracle,scryfall:commander.scryfall,edhrecCardUseRank:commander.rank,imageUrl:commander.imageUrl},theme:clean(proposal.theme,80),usualBuild:clean(proposal.usualBuild,70),hook:clean(proposal.hook,210),selectionReason:clean(proposal.selectionReason,220),sections,synergies:examples.slice(0,8),
  package:{core:pkg.core.map(x=>({name:x.name,url:x.url,price:x.price})),bentStaples,fillNote:pkg.fillNote,cost:{...pkg.cost,asOf:date,source:'Scryfall listed USD price of the printing Scryfall shows; cheaper printings may exist'}},
  selection:selectionRecord(pick,ranked,window,learned),
  methodology:'Commander and cards picked by code from live Scryfall searches: it scores the cards that only work with this commander plus themed swaps for the usual lands, ramp, draw and removal, reading both faces of double-faced cards. The AI wrote the explanations from Oracle text. The EDHREC card-use rank is NOT the commander-as-leader deck count. Strategy adoption was not measured; interactions have not been playtested or judge-certified.',status:'AI-assisted and source-checked; not independently playtested'};
 }
}
export const localReleaseWindow=now=>{const p=chicago(now);return p.weekday==='Fri'&&Number(p.hour)===10};
// Retries after a failed 10:00 run. publish() skips them once the report exists.
export const catchUpWindow=now=>{const p=chicago(now);const h=Number(p.hour);return p.weekday==='Fri'&&h>=11&&h<=13};
const asJSON=(value,fallback)=>{try{return JSON.parse(value??'null')??fallback}catch{return fallback}};
const status=(env,data)=>env.REPORTS.put('last-status',JSON.stringify({...data,checkedAt:new Date().toISOString()}));
const validDate=value=>typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
const validRow=row=>row&&validDate(row.date)&&typeof row.commander==='string'&&row.commander.trim()&&typeof row.theme==='string'&&row.theme.trim();
// Corruption must not masquerade as an empty archive or erase published rows.
export function parseStoredIndex(raw){
 if(raw===null||raw===undefined)return [];
 let list;
 try{list=JSON.parse(raw)}catch{fail('Stored report index is invalid JSON')}
 if(!Array.isArray(list)||list.some(row=>!validRow(row)))fail('Stored report index contains invalid rows');
 const byDate=new Map();
 for(const row of list)if(!byDate.has(row.date))byDate.set(row.date,row);
 return [...byDate.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
const readIndex=async env=>parseStoredIndex(await env.REPORTS.get('index'));
function articleRow(item){
 const row={date:item?.date,commander:item?.commander?.name,theme:item?.theme,headline:item?.sections?.headline,imageUrl:item?.commander?.imageUrl||null};
 if(!validRow(row)||typeof row.headline!=='string'||!row.headline.trim())fail('Stored article cannot be indexed');
 return row;
}
async function readArticle(env,date){
 const raw=await env.REPORTS.get('article:'+date);
 if(raw===null)return null;
 let item;
 try{item=JSON.parse(raw)}catch{fail('Stored article is invalid JSON')}
 if(item?.date!==date)fail('Stored article date mismatch');
 articleRow(item);
 return item;
}
const indexArticle=async(env,item)=>{
 const row=articleRow(item);
 const list=await readIndex(env);
 const next=[row,...list.filter(x=>x.date!==row.date)].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,104);
 await env.REPORTS.put('index',JSON.stringify(next));
};
async function recoverExisting(env,date,item){
 await indexArticle(env,item);
 await status(env,{status:'published',date,commander:item.commander.name,recoveredIndex:true});
 return {status:'already_published',date,recoveredIndex:true};
}
export async function publish(env,now){if(!env.REPORTS)fail('Rescue-only KV binding missing');
 const parts=chicago(now);
 const catchUp=!localReleaseWindow(now)&&catchUpWindow(now);
 if(!localReleaseWindow(now)&&!catchUp)return {status:'not_release_window',local:dateKey(parts)+' '+parts.hour};
 const date=dateKey(parts);
 try{
  // Repair the public index if an earlier run saved an article but crashed.
  const existing=await readArticle(env,date);
  if(existing)return await recoverExisting(env,date,existing);
  if(catchUp)console.log('Rescue catch-up retry',date);
  await readIndex(env);
  await status(env,{status:'researching',date});
  const item=await research(env,date);
  // A second read narrows the overlap window for delayed retries. KV is
  // eventually consistent; this is not a cross-isolate atomic lock.
  const recovered=await readArticle(env,date);
  if(recovered)return await recoverExisting(env,date,recovered);
  // Recheck index before saving to avoid publishing against known corruption.
  await readIndex(env);
  await env.REPORTS.put('article:'+date,JSON.stringify(item));
  await indexArticle(env,item);
  await status(env,{status:'published',date,commander:item.commander.name});
  return {status:'published',date,commander:item.commander.name};
 }catch(e){
  const reason=clean(e?.message,170);
  await status(env,{status:'held_for_review',date,reason});
  return {status:'held_for_review',date,reason};
 }
}
export async function scheduledRun(event,env){
 if(!env.REPORTS)fail('Rescue-only KV binding missing');
 // Use the scheduled timestamp to survive delayed Cloudflare cron execution.
 const epoch=Number(event?.scheduledTime);
 const scheduledAt=new Date(Number.isFinite(epoch)&&epoch>0?epoch:Date.now());
 await env.REPORTS.put('last-trigger',JSON.stringify({scheduledAt:scheduledAt.toISOString(),observedAt:new Date().toISOString(),releaseWindow:localReleaseWindow(scheduledAt),catchUpWindow:catchUpWindow(scheduledAt)}));
 const result=await publish(env,scheduledAt);
 await env.REPORTS.put('last-run',JSON.stringify({...result,scheduledAt:scheduledAt.toISOString(),observedAt:new Date().toISOString()}));
 return result;
}
export default {
 async scheduled(event,env,ctx){
  ctx.waitUntil(scheduledRun(event,env).then(x=>console.log('Rescue publication',x.status,x.date||'')).catch(async e=>{
   console.error('Rescue release worker failed',String(e));
   if(env.REPORTS)try{await status(env,{status:'worker_error',reason:clean(e?.message,170)})}catch(writeError){console.error('Rescue status write failed',String(writeError))}
  }));
 },
 async fetch(request,env){const u=new URL(request.url);if(request.method!=='GET')return reply({error:'Method not allowed'},405);if(!env.REPORTS)return reply({error:'Publication store unavailable'},503);
  if(u.pathname==='/v1/health')return reply({ok:true,schedule:'Friday at 10:00 America/Chicago, retries until 13:59 if missing',aiConfigured:!!env.AI,last:asJSON(await env.REPORTS.get('last-status'),null),lastTrigger:asJSON(await env.REPORTS.get('last-trigger'),null),lastRun:asJSON(await env.REPORTS.get('last-run'),null)});
  if(u.pathname==='/v1/index'||u.pathname==='/v1/latest'){
   try{const list=await readIndex(env);return reply(u.pathname==='/v1/index'?{reports:list}:{report:list[0]||null})}
   catch{return new Response(JSON.stringify({error:'Publication index temporarily unavailable'}),{status:503,headers:{...publicHeaders,'Cache-Control':'no-store','Retry-After':'300'}})}
  }
  if(u.pathname==='/v1/report'){
   const date=u.searchParams.get('date')||'';
   if(!validDate(date))return reply({error:'Invalid report date'},400);
   try{
    const report=await readArticle(env,date);
    return report?reply({report}):reply({error:'Report not found'},404);
   }catch{
    return new Response(JSON.stringify({error:'Publication temporarily unavailable'}),{status:503,headers:{...publicHeaders,'Cache-Control':'no-store','Retry-After':'300'}});
   }
  }
  return reply({error:'Not found'},404);
 }
};
