import test from 'node:test';
import assert from 'node:assert/strict';
import {detectThemes,classify,scorePackage,buildPackage,roleOf,mdfcSpellFace,packageQuery,bentNote,newSetWindow,newSetHooks,selectCommander,oracleText,FALLBACK_CATALOGS} from '../workers/weekly-rescue-selection.js';
import {card,commander,fakeFetch,CATALOGS} from './helpers/fake-scryfall.mjs';

const catalogs={...FALLBACK_CATALOGS,creatureTypes:CATALOGS['creature-types'],keywords:['changeling','ninjutsu','landfall','cycling','investigate','proliferate']};
const changeling=i=>card('Shifter '+i,{oracle:'Changeling (This card is every creature type.) When this creature enters, scry 1.',type:'Creature — Shapeshifter',colors:['U'],keywords:['Changeling'],rank:3000+i});
const reveal=(name,type)=>card(name,{type:'Tribal Land — '+type,oracle:`As ${name} enters, you may reveal a ${type} card from your hand. If you don't, ${name} enters tapped.\n{T}: Add {U}.`,colors:['U'],rank:6000});
const fell=card('Fell the Profane // Fell Mire',{layout:'modal_dfc',colors:['B'],rank:900,faces:[{name:'Fell the Profane',type_line:'Instant',oracle_text:'Destroy target creature or planeswalker.'},{name:'Fell Mire',type_line:'Land',oracle_text:'As Fell Mire enters, you may pay 3 life. If you don\'t, it enters tapped.\n{T}: Add {B}.'}]});

test('both faces are read: an MDFC land takes a land slot with its spell side as removal',()=>{
 assert.equal(mdfcSpellFace(fell).name,'Fell the Profane');
 assert.deepEqual(roleOf(fell),{role:'land',spellRole:'removal',spellType:'Instant'});
 assert.match(oracleText(fell),/Destroy target creature[\s\S]*Fell Mire enters/);
 const flip=commander('Front // Back','',{faces:[{name:'Front',type_line:'Legendary Creature — Human',oracle_text:'Flying'},{name:'Back',type_line:'Legendary Creature — Human',oracle_text:'Whenever a Merfolk you control attacks, draw a card.'}]});
 assert.ok(detectThemes(flip,catalogs).some(t=>t.id==='typal-merfolk'),'back face text is read for themes');
});

test('own race typal (Nephilim) bends the mana base when changelings fill the deck',()=>{
 const neph=commander('Test Nephilim','Whenever Test Nephilim deals combat damage to a player, draw a card for each creature you control.',{subtype:'Nephilim',colors:['U']});
 const themes=detectThemes(neph,catalogs);
 assert.equal(themes[0].id,'typal-nephilim');
 assert.match(packageQuery(neph,themes),/kw:changeling[\s\S]*reveal a[\s\S]*is:mdfc t:land[\s\S]*id<=u/);
 const cards=[...Array.from({length:14},(_,i)=>changeling(i)),reveal('Wanderwine Hub','Merfolk'),reveal('Murmuring Bosk','Treefolk'),reveal('Secluded Glen','Faerie'),
  card('Path of Ancestry',{type:'Land',oracle:'Path of Ancestry enters tapped.\n{T}: Add one mana of any color in your commander\'s color identity. When that mana is spent to cast a creature spell that shares a creature type with your commander, scry 1.',rank:300+1}),
  card('Unrelated Land',{type:'Land',oracle:'{T}: Add {U}.'})];
 const entries=classify(cards,neph,themes);
 const lands=entries.filter(e=>e.role==='land').map(e=>e.name).sort();
 assert.deepEqual(lands,['Murmuring Bosk','Path of Ancestry','Secluded Glen','Wanderwine Hub']);
 const few=classify([...cards.slice(0,3),...cards.slice(14)],neph,themes);
 assert.equal(few.filter(e=>e.role==='land').length,0,'without enough changelings, reveal lands are just tapped lands');
});

test('a landfall commander counts MDFC lands as themed land slots, and scores above a plain value pile',()=>{
 const lf=commander('Test Landfall','Landfall — Whenever a land you control enters, create a 1/1 Plant creature token.',{colors:['B','G'],subtype:'Elf Druid'});
 const themes=detectThemes(lf,catalogs);assert.equal(themes[0].id,'lands');
 const core=Array.from({length:16},(_,i)=>card('Land Payoff '+i,{oracle:'Landfall — Whenever a land you control enters, put a +1/+1 counter on target creature.',colors:['G'],rank:2000+i}));
 const ramp=Array.from({length:3},(_,i)=>card('Land Ramp '+i,{type:'Sorcery',oracle:'Search your library for a basic land card, put it onto the battlefield tapped. Landfall payoffs love this; you may play an additional land this turn.',colors:['G'],rank:800+i}));
 const entries=classify([...core,...ramp,fell],lf,themes);
 const mdfc=entries.find(e=>e.name===fell.name);
 assert.equal(mdfc.role,'land');assert.equal(mdfc.spellRole,'removal');
 const good=scorePackage({commander:lf,themes,entries,total:120});
 assert.equal(good.passed,true,good.reasons.join());
 assert.ok(good.signals.bent.land>=1&&good.signals.bent.ramp>=3);
 const plain=commander('Test Plain','Whenever you cast a creature spell, you gain 1 life.',{colors:['B','G']});
 const pThemes=detectThemes(plain,catalogs);
 const pEntries=classify(Array.from({length:16},(_,i)=>card('Gain '+i,{oracle:'When this creature enters, you gain 2 life.',colors:['G'],rank:2000+i})),plain,pThemes);
 const weak=scorePackage({commander:plain,themes:pThemes,entries:pEntries,total:2400});
 assert.ok(good.score>weak.score,`${good.score} > ${weak.score}`);
 const pkg=buildPackage(entries,themes);
 assert.equal(pkg.bentStaples[0].name,fell.name,'land swaps lead the list');
 assert.match(pkg.fillNote,/of the 99\. Fill the other \d+ with your usual lands, ramp, card draw and removal\./);
 assert.ok(pkg.cost.priced>0);
 assert.match(bentNote(pkg.bentStaples[0],themes),/land slot, and its other face is removal/);
});

test('staples played everywhere never count as themed swaps, and thin packages fail',()=>{
 const merf=commander('Test Merfolk','Other Merfolk you control get +1/+1.',{colors:['U']});
 const themes=detectThemes(merf,catalogs);assert.equal(themes[0].id,'typal-merfolk');
 const staple=card('Merfolk Staple Rock',{type:'Artifact',oracle:'{T}: Add {U}. Spend this mana only to cast Merfolk spells.',rank:12});
 const e=classify([staple],merf,themes);assert.equal(e[0].staple,true);
 const s=scorePackage({commander:merf,themes,entries:e,total:1});
 assert.equal(s.signals.bentTotal,0);assert.equal(s.passed,false);assert.match(s.reasons.join(),/core under 12/);
});

test('variety: a repeat color identity or theme from recent weeks costs score; a published commander is refused',()=>{
 const merf=commander('Test Merfolk','Other Merfolk you control get +1/+1.',{colors:['U']});
 const themes=detectThemes(merf,catalogs);
 const entries=classify(Array.from({length:20},(_,i)=>card('Fish '+i,{type:'Creature — Merfolk',oracle:'Islandwalk. When this enters, look around.',rank:4000+i})),merf,themes);
 const base=scorePackage({commander:merf,themes,entries,total:200});
 const repeat=scorePackage({commander:merf,themes,entries,total:200,recent:[{name:'Other',identity:'u',themeIds:['typal-merfolk']}]});
 assert.ok(repeat.score<base.score*0.5);
 const again=scorePackage({commander:merf,themes,entries,total:200,recent:[{name:'Test Merfolk',identity:'w',themeIds:[]}]});
 assert.equal(again.passed,false);
});

test('new set window uses only released or previewed paper sets, and finds the hooks old commanders can use',()=>{
 const w=newSetWindow([{code:'new',name:'New',set_type:'expansion',released_at:'2026-12-10',digital:false},{code:'dig',name:'Digital',set_type:'alchemy',released_at:'2026-12-15',digital:true},{code:'old',name:'Old',set_type:'expansion',released_at:'2026-06-01'}],'2026-12-18');
 assert.deepEqual(w.sets.map(s=>s.code),['new']);assert.equal(w.since,'2026-12-10');
 assert.equal(newSetWindow([{code:'old',set_type:'core',released_at:'2025-01-01'}],'2026-12-18'),null);
 const fresh=Array.from({length:5},(_,i)=>card('New Fish '+i,{type:'Creature — Merfolk',oracle:'Investigate.',keywords:['Investigate']}));
 assert.deepEqual(newSetHooks(fresh,catalogs).sort(),['k:investigate','t:Merfolk']);
});

test('selectCommander: code picks the strongest package from a mixed pool, with nominations and no AI',async()=>{
 const neph=commander('Test Nephilim','Whenever Test Nephilim deals combat damage to a player, draw a card for each creature you control.',{subtype:'Nephilim',colors:['U'],rank:9000});
 const plain=commander('Test Plain','Whenever you cast a creature spell, you gain 1 life. This is a long plain text line for the length check.',{colors:['U'],rank:500});
 const nominated=commander('Nominated Leader','Other Merfolk you control get +1/+1 and have islandwalk while you control this Merfolk lord.',{colors:['U'],rank:7000});
 const nephPack=[...Array.from({length:14},(_,i)=>changeling(i)),reveal('Wanderwine Hub','Merfolk'),reveal('Murmuring Bosk','Treefolk'),reveal('Secluded Glen','Faerie'),
  card('Nephilim Draw',{type:'Sorcery',oracle:'Draw a card for each Nephilim you control.',rank:7000})];
 const plainPack=Array.from({length:14},(_,i)=>card('Gain '+i,{oracle:'When this creature enters, you gain 2 life.',rank:2000+i}));
 const fetchJson=async(url,opts={})=>{const r=await fakeFetch({commanders:[neph,plain],nominations:[{name:'Nominated Leader',votes:4},{name:'Test Plain',votes:9}],collection:[nominated],
  packageFor:q=>q.includes('Nephilim')?nephPack:q.includes('Merfolk')&&!q.includes('Nephilim')?Array.from({length:6},(_,i)=>card('Lone Fish '+i,{type:'Creature — Merfolk',oracle:'Merfolk thing.'})):plainPack})(url,opts);if(opts.allow404&&r.status===404)return null;return r.json()};
 const {ranked}=await selectCommander({fetchJson,date:'2026-12-18',exclude:new Set(['Test Plain'])});
 const names=ranked.map(r=>r.card.name);
 assert.ok(!names.includes('Test Plain'),'published commanders are never scored');
 assert.equal(ranked[0].card.name,'Test Nephilim');assert.equal(ranked[0].passed,true);
 assert.ok(ranked.some(r=>r.source==='nomination'&&r.votes===4));
});

test('lands that only "count" for a lands commander are not swaps, and own keyword phrases are not creature types',()=>{
 const lf=commander('Test Landfall','Landfall — Whenever a land you control enters, create a 1/1 Plant creature token.',{colors:['G']});
 const themes=detectThemes(lf,catalogs);
 const plainLand=card('Plain Green Land',{type:'Land',oracle:'Plain Green Land enters tapped. When it enters, you gain 1 life.\n{T}: Add {G}. Lands you control are fine.',colors:['G']});
 assert.equal(classify([plainLand],lf,themes).length,0);
 const bot=commander('Test Robot','More Than Meets the Eye {2}{U}\nWhenever you cast an artifact spell, scry 1.',{colors:['U'],keywords:['More Than Meets the Eye'],subtype:'Robot'});
 assert.ok(!detectThemes(bot,{...catalogs,creatureTypes:[...catalogs.creatureTypes,'Eye']}).some(t=>t.id==='typal-eye'));
});

test('reveal lands unlocked by changelings lead the land swaps in the package',()=>{
 const neph=commander('Test Nephilim','Whenever Test Nephilim deals combat damage to a player, draw a card for each creature you control.',{subtype:'Nephilim',colors:['U']});
 const themes=detectThemes(neph,catalogs);
 const named=Array.from({length:4},(_,i)=>card('Nephilim Land '+i,{type:'Land',oracle:'{T}: Add {U}. Spend this mana only on Nephilim spells.',rank:5000}));
 const cards=[...Array.from({length:14},(_,i)=>changeling(i)),...named,reveal('Wanderwine Hub','Merfolk')];
 const pkg=buildPackage(classify(cards,neph,themes),themes);
 assert.equal(pkg.bentStaples[0].name,'Wanderwine Hub');
 assert.match(bentNote(pkg.bentStaples[0],themes),/changelings let it reveal any creature type/);
});
