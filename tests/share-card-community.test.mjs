import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {deckCardModel,challengeCardModel,cardSvg,CARD_VERSION} from "../src/share-card.js";
import {scryfallImageFor} from "../src/share-card-route.js";
import {onRequestGet as deckRoute} from "../functions/share/decks/[card].js";
import {onRequestGet as challengeRoute} from "../functions/share/challenges/[card].js";
import {socialModel,onRequestGet as communityPage} from "../functions/community.js";

const DECK="a".repeat(32);
const decks={[DECK]:{id:DECK,title:"Eldrazi <script>alert(1)</script> Bank",commander:"Kruphix, God of Horizons",version:3,handle:"brewer_1"}};
const challenges={
 "open-001":{id:"open-001",title:"Open Build Showcase",commander:"Any",format:"open",opens_at:"2026-11-01 00:00:00",closes_at:"2026-12-31 23:59:59",entrants:4,status:"active"},
 "rescue-001":{id:"rescue-001",title:"Spoofed title from DB",commander:"Chainer, Dementia Master",format:"commander",opens_at:"2026-10-13 00:00:00",closes_at:"2026-10-20 23:59:59",entrants:1,status:"active"},
 "closed-1":{id:"closed-1",title:"Old",commander:"X",format:"open",status:"closed",entrants:0}
};
function fakeDB(log=[]){
 return {prepare(sql){return {bind(id){return {async first(){
  log.push(sql);
  if(/community_decks/.test(sql)&&!/community_challenges/.test(sql))return decks[id]||null;
  const c=challenges[id];return c&&c.status==="active"?c:null;
 }}}}}};
}
const call=(route,card,env={DB:fakeDB()})=>route({request:new Request("https://deep-cuts-edh.pages.dev/share/x/"+card),env,params:{card}});

test("Deck card model reads only public fields and escapes hostile titles",()=>{
 const m=deckCardModel({...decks[DECK],content:'{"secret":1}',owner_id:"owner-secret",email:"x@example.com"});
 assert.equal(m.url,"https://deep-cuts-edh.pages.dev/community?deck="+DECK);
 assert.equal(m.pngPath,`/share/decks/${DECK}.png?v=${CARD_VERSION}`);
 const svg=cardSvg(m);
 assert.doesNotMatch(svg,/<script|owner-secret|example\.com|secret/i);
 assert.match(svg,/&lt;script&gt;/);
 assert.match(svg,/@brewer_1/);
 assert.throws(()=>deckCardModel({id:"../etc",title:"x",commander:"y"}),/Not a published/);
});

test("Challenge card shows entries and the closing date; featured titles stay canonical",()=>{
 const m=challengeCardModel(challenges["open-001"],{entrants:4});
 assert.match(m.blurb,/4 entries so far\. Entries close 2026-12-31/);
 assert.equal(challengeCardModel({...challenges["open-001"]},{entrants:1}).blurb.startsWith("1 entry "),true);
 assert.throws(()=>challengeCardModel({id:"BAD ID",title:"t",commander:"c"}),/Not a published/);
});

test("Image routes: real deck/challenge get an SVG card, unknown or closed get 404, bad ids never query",async()=>{
 const ok=await call(deckRoute,DECK+".svg");
 assert.equal(ok.status,200);assert.match(ok.headers.get("Content-Type"),/image\/svg\+xml/);
 assert.match(ok.headers.get("Cache-Control"),/max-age=600/);
 assert.match(await ok.text(),/Kruphix, God of Horizons/);
 assert.equal((await call(deckRoute,"b".repeat(32)+".svg")).status,404);
 const log=[];
 assert.equal((await call(deckRoute,"evil.svg",{DB:fakeDB(log)})).status,404);
 assert.equal((await call(deckRoute,DECK+".gif",{DB:fakeDB(log)})).status,404);
 assert.equal(log.length,0,"malformed ids never reach D1");
 const ch=await call(challengeRoute,"rescue-001.svg");
 assert.equal(ch.status,200);
 const body=await ch.text();
 assert.doesNotMatch(body,/Spoofed title/,"featured-case challenges use the canonical title");
 assert.match(body,/Featured Case Challenge/);
 assert.equal((await call(challengeRoute,"closed-1.svg")).status,404);
 assert.equal((await call(deckRoute,DECK+".svg",{})).status,503,"no database binding is a temporary error, not a forged card");
});

test("Scryfall lookup only returns Scryfall CDN images and fails closed",async()=>{
 const json=body=>async()=>new Response(JSON.stringify(body),{headers:{"Content-Type":"application/json"}});
 assert.equal(await scryfallImageFor("Kruphix, God of Horizons",{fetchImpl:json({image_uris:{normal:"https://cards.scryfall.io/normal/front/x.jpg"}})}),"https://cards.scryfall.io/normal/front/x.jpg");
 assert.equal(await scryfallImageFor("Two Faced",{fetchImpl:json({card_faces:[{image_uris:{normal:"https://cards.scryfall.io/normal/front/y.jpg"}}]})}),"https://cards.scryfall.io/normal/front/y.jpg");
 assert.equal(await scryfallImageFor("Evil",{fetchImpl:json({image_uris:{normal:"https://evil.example/x.jpg"}})}),null);
 assert.equal(await scryfallImageFor("Down",{fetchImpl:async()=>{throw Error("offline")}}),null);
 assert.equal(await scryfallImageFor("",{fetchImpl:()=>assert.fail("no request")}),null);
});

test("/community social preview uses the deck or challenge card, and passes other requests through",async()=>{
 const env={DB:fakeDB()};
 assert.equal((await socialModel(new URL("https://x/community?deck="+DECK),env)).kind,"deck");
 assert.equal((await socialModel(new URL("https://x/community?challenge=open-001"),env)).kind,"challenge");
 assert.equal(await socialModel(new URL("https://x/community?deck=nope"),env),null);
 assert.equal(await socialModel(new URL("https://x/community"),env),null);
 const page=new Response("<html><head></head></html>",{headers:{"Content-Type":"text/html"}});
 const res=await communityPage({request:new Request("https://x/community?deck="+DECK),env,next:async()=>page});
 assert.equal(res,page,"without HTMLRewriter (Node) the page is served unchanged");
});

test("Community page loads the share panel script and uses the current card version",()=>{
 assert.match(readFileSync("community-features.js","utf8"),new RegExp(`SHARE_CARD_VERSION="${CARD_VERSION}"`));
 const html=readFileSync("community.html","utf8");
 assert.match(html,/<script defer src="\/share-card\.js"><\/script>/);
 assert.match(html,/href="\/share-card\.css"/);
 const js=readFileSync("community-features.js","utf8");
 assert.match(js,/sharePanel\("deck",r\.deck\.id/);assert.match(js,/sharePanel\("challenge",ch\.id/);
 assert.doesNotMatch(js.slice(js.indexOf("export function sharePanel"),js.indexOf("function cardsFromInput")),/innerHTML/);
});
