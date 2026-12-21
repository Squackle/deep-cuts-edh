import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequestGet,onRequestPost,validReportDate} from '../functions/api/rescue-signals.js';
import {engagementWeights,learnedMultiplier,reportThemes,scorePackage} from '../workers/weekly-rescue-selection.js';
import {readFileSync} from 'node:fs';

// A tiny D1 stand-in for the one table.
function fakeDB({missing=false}={}){
 const rows=new Map();
 return {rows,prepare(sql){let args=[];const st={bind(...a){args=a;return st},
  async run(){if(missing)throw Error('no such table: rescue_signals');assert.match(sql,/INSERT INTO rescue_signals/);const k=args.join('|');const n=rows.get(k)||0;if(n<5000)rows.set(k,n+1);return {meta:{changes:1}}},
  async all(){if(missing)throw Error('D1_ERROR: no such table: rescue_signals');const agg=new Map();for(const [k,n] of rows){const [d,kind]=k.split('|');agg.set(d+'|'+kind,(agg.get(d+'|'+kind)||0)+n)}return {results:[...agg].map(([k,total])=>{const [report_date,kind]=k.split('|');return {report_date,kind,total}})}}};return st}};
}
const post=(body,headers={})=>new Request('https://deepcutsedh.com/api/rescue-signals',{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://deepcutsedh.com',...headers},body:JSON.stringify(body)});

test('signals count anonymous reads, shares and Moxgate clicks per report, and nothing else',async()=>{
 const DB=fakeDB();
 assert.equal((await onRequestPost({request:post({date:'2026-12-18',kind:'read'}),env:{DB}})).status,202);
 assert.equal((await onRequestPost({request:post({date:'2026-12-18',kind:'share',visitor:'abc'}),env:{DB}})).status,202);
 assert.equal((await onRequestPost({request:post({date:'2026-12-18',kind:'moxgate'}),env:{DB}})).status,202);
 for(const key of DB.rows.keys())assert.equal(key.split('|').length,3,'only date, kind and day are stored');
 for(const [body,headers,status] of [[{date:'2026-12-17',kind:'read'},{},400],[{date:'2026-12-18',kind:'like'},{},400],[{date:'2026-12-18',kind:'read'},{Origin:'https://evil.example'},403],[{date:'2026-12-18',kind:'read'},{Origin:''},403],[{date:'2026-12-18',kind:'read'},{'Content-Type':'text/plain'},415]])
  assert.equal((await onRequestPost({request:post(body,headers),env:{DB}})).status,status);
 const res=await onRequestGet({env:{DB}});
 assert.deepEqual((await res.json()).reports,[{date:'2026-12-18',read:1,share:1,moxgate:1}]);
 assert.match(res.headers.get('cache-control'),/max-age=600/);
 assert.deepEqual((await (await onRequestGet({env:{DB:fakeDB({missing:true})}})).json()).reports,[],'no table yet reads as no data');
 assert.equal(validReportDate('2026-10-23'),false);assert.equal(validReportDate('2026-10-30'),true);assert.equal(validReportDate('2099-01-02'),false);
});

test('the table stores no visitor data and has a rollback',()=>{
 const sql=readFileSync('db/rescue-signals-2026-12-21.sql','utf8');
 const columns=[...sql.replace(/--.*$/gm,'').matchAll(/^\s*([a-z_]+) (?:TEXT|INTEGER)/gm)].map(m=>m[1]);
 assert.deepEqual(columns,['report_date','kind','day','count']);
 assert.match(readFileSync('db/rescue-signals-2026-12-21.rollback.sql','utf8'),/DROP TABLE IF EXISTS rescue_signals/);
 const client=readFileSync('weekly-signals.mjs','utf8');
 assert.match(client,/JSON\.stringify\(\{date,kind\}\)/);assert.match(client,/credentials:'omit'/);
});

test('engagement nudges themes that drew readers, by at most 10%, and needs four counted reports',()=>{
 const reports=[{date:'2026-11-27',themes:[{id:'typal-bird',kind:'typal'}]},{date:'2026-12-04',themes:[{id:'typal-ninja',kind:'typal'}]},{date:'2026-12-11',themes:[{id:'graveyard',kind:'mechanic'}]},{date:'2026-12-18',themes:[{id:'copy',kind:'mechanic'}]}];
 const signals=[{date:'2026-11-27',read:200,share:20,moxgate:10},{date:'2026-12-04',read:180,share:15,moxgate:8},{date:'2026-12-11',read:40,share:0,moxgate:0},{date:'2026-12-18',read:30,share:1,moxgate:0}];
 assert.equal(engagementWeights(signals.slice(0,3),reports),null);
 const w=engagementWeights(signals,reports);
 assert.equal(w.reports,4);
 const typal=learnedMultiplier([{id:'typal-merfolk',kind:'typal'}],w),mech=learnedMultiplier([{id:'lands',kind:'mechanic'}],w);
 assert.ok(typal>1&&typal<=1.1&&mech<1&&mech>=0.9,`${typal} ${mech}`);
 assert.equal(learnedMultiplier([{id:'x',kind:'subtype'}],w),1,'unseen kinds stay neutral');
 assert.ok(reportThemes({commander:{name:'X',oracle:'Other Merfolk you control get +1/+1.'}}).some(t=>t.id==='typal-merfolk'&&t.kind==='typal'));
 const base={commander:{name:'C',color_identity:['U'],edhrec_rank:5000},themes:[{id:'typal-merfolk',kind:'typal',weight:1,label:'Merfolk typal'}],entries:Array.from({length:20},(_,i)=>({name:'c'+i,role:'core',themes:['typal-merfolk'],staple:false,strong:true})),total:200};
 assert.ok(scorePackage({...base,learned:w}).score>scorePackage(base).score);
});
