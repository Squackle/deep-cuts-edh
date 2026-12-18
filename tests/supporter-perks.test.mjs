import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {supporterLevel,makeSnapshot,readVault,saveSnapshot,removeSnapshot,compareSnapshots,landOdds,hyper,VAULT_KEY,VAULT_MAX} from "../deck-check-vault.js";
import {checkSupporter} from "../src/kofi-adfree.js";
import {encryptEmail} from "../src/profile-email.js";
import {hash} from "../src/community-core.js";
import {onRequestGet} from "../functions/api/ad-entitlement.js";

const memory=()=>{const m=new Map();return {getItem:k=>m.has(k)?m.get(k):null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}};

test("supporter level follows the verified Ko-fi status, not the client",()=>{
 assert.equal(supporterLevel(null),0);
 assert.equal(supporterLevel({adFree:false,tier:"chief"}),0);
 assert.equal(supporterLevel({adFree:true,tier:null}),1,"any monthly member gets the Informant extras");
 assert.equal(supporterLevel({adFree:true,tier:"informant"}),1);
 assert.equal(supporterLevel({adFree:true,tier:"detective"}),2);
 assert.equal(supporterLevel({adFree:true,tier:"chief"}),3);
 assert.equal(supporterLevel({adFree:"true",tier:"chief"}),0);
});

test("saved checks dedupe, cap and delete",()=>{
 const store=memory();
 const snap=(cards,t)=>makeSnapshot({commanders:["Test Commander"],cards,bracket:{floor:2,gcs:[],combosChecked:true,twoCard:[]},health:{metrics:{lands:36,avgMV:3.1,ramp:9,draw:10,interaction:8,wipes:2}},text:"list"},t);
 const a=snap([{name:"Sol Ring",qty:1},{name:"Forest",qty:35}],1000);
 saveSnapshot(store,a);
 saveSnapshot(store,snap([{name:"Forest",qty:35},{name:"sol ring",qty:1}],2000));
 assert.equal(readVault(store).length,1,"same list in another order is one save");
 assert.equal(readVault(store)[0].at,2000,"re-check moves it to the top");
 for(let i=0;i<VAULT_MAX+5;i++)saveSnapshot(store,snap([{name:"Card "+i,qty:1}],3000+i));
 const all=readVault(store);
 assert.equal(all.length,VAULT_MAX);
 assert.match(all[0].cards[0][0],new RegExp("Card "+(VAULT_MAX+4)));
 removeSnapshot(store,all[0].id);
 assert.equal(readVault(store).length,VAULT_MAX-1);
 store.setItem(VAULT_KEY,"{broken");
 assert.deepEqual(readVault(store),[]);
});

test("a full browser store drops the oldest saves instead of failing",()=>{
 const m=new Map();
 const store={getItem:k=>m.get(k)??null,setItem:(k,v)=>{if(String(v).length>4000)throw Error("QuotaExceeded");m.set(k,String(v))}};
 for(let i=0;i<20;i++)saveSnapshot(store,makeSnapshot({commanders:["C"],cards:[{name:"Card "+i,qty:1}],text:"x".repeat(300)},i));
 const left=readVault(store);
 assert.ok(left.length>0&&left.length<20);
 assert.match(left[0].cards[0][0],/Card 19/);
});

test("compare lists cards in and out and stat changes",()=>{
 const base={commanders:["C"],bracket:{floor:3,gcs:[{},{}],combosChecked:true,twoCard:[]},health:{metrics:{lands:35,avgMV:3.4,ramp:8,draw:9,interaction:7,wipes:2}}};
 const older=makeSnapshot({...base,cards:[{name:"Forest",qty:34},{name:"Sol Ring",qty:1},{name:"Cultivate",qty:1}]},1);
 const newer=makeSnapshot({...base,bracket:{floor:2,gcs:[],combosChecked:true,twoCard:[]},health:{metrics:{lands:37,avgMV:3.1,ramp:10,draw:9,interaction:8,wipes:2}},cards:[{name:"Forest",qty:36},{name:"Sol Ring",qty:1},{name:"Circuitous Route",qty:1}]},2);
 const d=compareSnapshots(older,newer);
 assert.deepEqual(d.added,[["Circuitous Route",1],["Forest",2]]);
 assert.deepEqual(d.removed,[["Cultivate",1]]);
 const by=Object.fromEntries(d.stats.map(s=>[s.key,s]));
 assert.equal(by.bracket.delta,-1);assert.equal(by.gcs.delta,-2);assert.equal(by.lands.delta,2);assert.equal(by.avgMV.delta,-0.3);assert.equal(by.draw.delta,0);
});

test("land odds use the hypergeometric distribution with a turn-one draw",()=>{
 // Exact: 36 lands in 99, exactly 3 in 7 = C(36,3)C(63,4)/C(99,7) = 0.285688 (Python math.comb).
 assert.ok(Math.abs(hyper(99,36,7,3)-0.285688)<1e-6);
 const o=landOdds(99,36);
 assert.ok(Math.abs(o.opening+o.screw+o.flood-1)<1e-9,"every opening seven is counted once");
 assert.ok(o.opening>0.78&&o.opening<0.8,String(o.opening));
 assert.ok(o.t3>o.t4&&o.t4>o.t5);
 assert.ok(landOdds(99,40).t3>o.t3,"more lands, more turn-3 land drops");
 assert.equal(landOdds(5,2),null);
 assert.equal(landOdds(99,120),null);
 // CR 103.8c: in multiplayer no player skips the first draw, so turn 3 is 10 cards.
 assert.match(fs.readFileSync("deck-check.js","utf8"),/first 10 cards/);
});

/* Server side: tier comes from the verified Ko-fi renewal, never from the browser. */
async function fakeEnv({adFreeUntil,renewalTier}){
 const env={KOFI_EMAIL_HASH_SECRET:"test-secret-for-supporter-perks"};
 const key="dcprofile1_"+"a".repeat(32)+"_"+"b".repeat(64);
 const keyHash=await hash(key);
 const cipher=await encryptEmail("fan@example.com",env);
 const now=Math.floor(Date.now()/1000);
 env.DB={prepare(sql){return {bind:(...args)=>({first:async()=>{
  if(/FROM community_profiles/.test(sql))return args[1]===keyHash?{id:"a".repeat(32),handle:"fan"}:null;
  if(/community_profile_emails/.test(sql))return {email_cipher:cipher};
  if(/MAX\(paid_until\)/.test(sql))return {paid_until:adFreeUntil?now+adFreeUntil:0};
  if(/SELECT tier FROM kofi_renewals/.test(sql))return renewalTier?{tier:renewalTier}:null;
  throw Error("unexpected SQL "+sql);
 }})}}};
 const request=new Request("https://deep-cuts-edh.pages.dev/api/ad-entitlement",{headers:{Authorization:"Bearer "+key}});
 return {env,request};
}

test("supporter status reports the paid tier and nothing private",async()=>{
 let {env,request}=await fakeEnv({adFreeUntil:86400,renewalTier:"detective"});
 const s=await checkSupporter(request,env);
 assert.equal(s.adFree,true);assert.equal(s.tier,"detective");assert.equal("digest" in s,false);
 const res=await onRequestGet({request,env});
 const body=await res.json();
 assert.equal(body.tier,"detective");assert.equal(body.adFree,true);
 assert.doesNotMatch(JSON.stringify(body),/[0-9a-f]{64}|example\.com/,"no hash or email leaves the server");
 ({env,request}=await fakeEnv({adFreeUntil:0,renewalTier:"chief"}));
 const lapsed=await (await onRequestGet({request,env})).json();
 assert.equal(lapsed.adFree,false);assert.equal(lapsed.tier,null,"no tier without a current payment");
 ({env,request}=await fakeEnv({adFreeUntil:86400,renewalTier:"made-up"}));
 assert.equal((await checkSupporter(request,env)).tier,null);
});

test("supporter page says plainly what each tier gets and keeps prices and promises",()=>{
 const html=fs.readFileSync("supporters.html","utf8");
 const text=html.replace(/<[^>]+>/g," ").replace(/\s+/g," ");
 for(const [name,price] of [["The Informant","$5"],["The Detective","$10"],["The Chief Investigator","$25"]]){
  assert.ok(text.includes(name),name);assert.match(text,new RegExp("\\"+price+" / month"));
 }
 // Live perks
 for(const phrase of ["No ads anywhere","saves your last 50 checks","supporter strip","Compare any two saved checks","Land odds on Deck Check","Listed first"])assert.ok(text.includes(phrase),phrase);
 // Earlier tier promises stay listed
 for(const phrase of ["Deck Dossier","strategy packages","research notes","Supporter Showcase","Members' Lounge themes","collection list","watchlist","research question","consultation request a quarter","Rescue Report","Credit for editorial","editorial request"])assert.ok(text.includes(phrase),phrase);
 assert.match(html,/href="profile#account"/);
 assert.match(html,/href="\/deck-check"/);
 // Plain wording: no eyebrows, no hype, no stale launch caveats, only Ko-fi takes money.
 assert.doesNotMatch(html,/support-eyebrow|ACCESS PENDING|paid activation awaits|Choose your badge/);
 const outbound=[...html.matchAll(/href="(https:[^"]+)"/g)].map(m=>new URL(m[1]).hostname);
 assert.ok(outbound.every(h=>["ko-fi.com","deep-cuts-edh.pages.dev","scryfall.com","company.wizards.com","github.com"].includes(h)),outbound.join(","));
 assert.doesNotMatch(fs.readFileSync("supporters.js","utf8"),/stripe|checkout\.session/i);
});

test("Deck Check loads the extras from the verified status and keeps saves local",()=>{
 const js=fs.readFileSync("deck-check.js","utf8"),html=fs.readFileSync("deck-check.html","utf8");
 assert.match(js,/fetch\("\/api\/ad-entitlement"/);
 assert.match(html,/id="dcVault"/);
 assert.doesNotMatch(js+fs.readFileSync("deck-check-vault.js","utf8"),/innerHTML|insertAdjacentHTML|document\.write/);
 assert.doesNotMatch(fs.readFileSync("deck-check-vault.js","utf8"),/fetch\(/,"saved checks are never uploaded");
});
