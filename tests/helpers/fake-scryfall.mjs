// Offline Scryfall and nominations stand-ins for the Weekly Rescue selector.
const IMG='https://cards.scryfall.io/normal/front/1/1/11111111-1111-4111-8111-111111111111.jpg?1700000000';
export function card(name,{oracle='',type='Creature',colors=['U'],rank=5000,keywords=[],faces=null,layout='normal',price='0.50',released='2020-01-01',reprint=false,power,toughness}={}){
 const c={name,lang:'en',legalities:{commander:'legal'},games:['paper'],color_identity:colors,colors,type_line:type,oracle_text:oracle,keywords,layout,
  edhrec_rank:rank,scryfall_uri:'https://scryfall.com/card/tst/1/'+encodeURIComponent(name.toLowerCase().replace(/\W+/g,'-')),image_uris:{normal:IMG},prices:{usd:price},released_at:released,reprint};
 if(power!==undefined){c.power=String(power);c.toughness=String(toughness)}
 if(faces){c.card_faces=faces;c.type_line=faces.map(f=>f.type_line).join(' // ');delete c.oracle_text}
 return c;
}
export const commander=(name,oracle,opts={})=>card(name,{type:'Legendary Creature — '+(opts.subtype||'Human Wizard'),oracle,rank:opts.rank??4000,colors:opts.colors||['U'],...opts});
export const CATALOGS={'creature-types':['Merfolk','Treefolk','Nephilim','Elf','Human','Wizard','Goblin','Zombie','Soldier','Faerie','Kithkin','Elemental','Giant'],'keyword-abilities':['Flying','Changeling','Ninjutsu','Landfall','Cycling'],'keyword-actions':['Investigate','Proliferate','Mill'],'land-types':['Gate','Desert'],'artifact-types':['Treasure','Clue','Equipment'],'enchantment-types':['Aura','Saga'],'spell-types':['Adventure']};
// routes: {commanders:[...], packages: {commanderName: [...] } | [...], nominations:[...], sets:[...], collection:[...]}
export function fakeFetch(routes,log=[]){
 return async(url,options={})=>{
  const u=new URL(String(url));log.push(u.pathname+(u.search?'?'+u.searchParams.get('q'):''));
  const ok=data=>new Response(JSON.stringify(data),{status:200,headers:{'Content-Type':'application/json'}});
  if(u.origin==='https://deepcutsedh.com'&&u.pathname==='/api/nominations')return ok({candidates:routes.nominations||[]});
  if(u.origin==='https://deepcutsedh.com'&&u.pathname==='/api/rescue-signals')return ok({reports:routes.signals||[]});
  if(u.origin!=='https://api.scryfall.com')throw Error('Unexpected fixture request '+u.href);
  if(u.pathname.startsWith('/catalog/'))return ok({data:CATALOGS[u.pathname.slice(9)]||[]});
  if(u.pathname==='/sets')return ok({data:routes.sets||[]});
  if(u.pathname==='/cards/collection'&&options.method==='POST')return ok({data:routes.collection||[]});
  if(u.pathname==='/cards/search'){
   const q=u.searchParams.get('q')||'';
   if(q.startsWith('is:commander'))return ok({data:routes.commanders||[],total_cards:(routes.commanders||[]).length});
   if(q.startsWith('game:paper -is:reprint'))return ok({data:routes.newCards||[]});
   const pkg=Array.isArray(routes.packages)?routes.packages:Object.entries(routes.packages||{}).find(([name])=>q.includes('id<='))?.[1];
   if(routes.packageFor){const list=routes.packageFor(q);return list?ok({data:list,total_cards:list.length}):new Response('{}',{status:404})}
   return ok({data:pkg||[],total_cards:(pkg||[]).length});
  }
  throw Error('Unexpected fixture request '+u.href);
 };
}
