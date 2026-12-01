/* Deep Cuts Matchmaker — an editorial starting pool, NOT a popularity ranking.
 * Exact printings, current commander legality, colors and optional prices are
 * checked against Scryfall via /api/tool-cards before anything is recommended.
 */
export const IDEAS=[
 ["Toshiro Umezawa","spells","Mono-black reactive spells","Turn opposing creatures dying into opportunities to cast instants from your graveyard."],
 ["Rionya, Fire Dancer","copy","Big combat with temporary copies","Build around spells and powerful creature abilities, then copy a creature when you attack."],
 ["Tameshi, Reality Architect","artifacts","Artifacts and enchantments from the graveyard","Exchange lands and cards for recurring artifact and enchantment value."],
 ["The Council of Four","politics","Political card draw and tokens","Benefit when opponents draw extra cards or cast multiple spells in a turn."],
 ["Gretchen Titchwillow","ramp","Patient land-based value","Convert excess mana into cards and extra land drops."],
 ["Ghen, Arcanum Weaver","enchantments","Enchantments with a graveyard twist","Trade one enchantment for another from the graveyard."],
 ["Sefris of the Hidden Ways","graveyard","Dungeons and reanimation","Use creature cards moving to the graveyard to advance through dungeons."],
 ["Kros, Defense Contractor","politics","Counters and table manipulation","Place counters on opponents' creatures to encourage attacks elsewhere."],
 ["Mazirek, Kraul Death Priest","sacrifice","Sacrifice-fueled +1/+1 counters","Grow your team whenever a player sacrifices a permanent."],
 ["Ovika, Enigma Goliath","tokens","Noncreature spells into Goblin armies","Cast noncreature spells to build a fast-growing Goblin board."],
 ["Grismold, the Dreadsower","tokens","Shared creature tokens and sacrifice","Give everyone tokens, then profit when creatures die."],
 ["Kaza, Roil Chaser","spells","Wizards casting bigger spells","Use Wizards to reduce the cost of powerful instants and sorceries."],
 ["Kitt Kanto, Mayhem Diva","politics","Creature tokens and goad","Tap your creatures to redirect combat and control opponents' attacks."],
 ["Jaxis, the Troublemaker","copy","Temporary copies and death value","Copy useful creatures for enter-the-battlefield effects and extra cards."],
 ["Kambal, Consul of Allocation","control","Taxing opposing noncreature spells","Drain life when opponents cast noncreature spells."],
 ["Syr Konrad, the Grim","graveyard","Graveyard movement and life loss","Turn milling, discarding, and creature deaths into damage."],
 ["Obeka, Brute Chronologist","control","End-the-turn tricks","Explore the unusual timing opportunities of ending a turn."],
 ["Yurlok of Scorch Thrash","ramp","Dangerous shared mana","Give everyone mana and make unused mana a political weapon."],
 ["Kwain, Itinerant Meddler","politics","Group hug and card draw","Give the table cards and life while choosing what to do with the goodwill."],
 ["Saryth, the Viper's Fang","combat","Deathtouch and untapping","Manipulate tapping to protect attackers and threaten efficient blocks."],
 ["Arjun, the Shifting Flame","spells","Wheels and hand cycling","Change your hand whenever you cast a spell to dig for new options."],
 ["Doran, the Siege Tower","combat","Toughness-based creatures","Attack using creatures whose toughness is much higher than their power."],
 ["Hanna, Ship's Navigator","artifacts","Recurring artifacts and enchantments","Return useful artifacts and enchantments from your graveyard to hand."],
 ["Marisi, Breaker of the Coil","combat","Force opponents into combat","Connect in combat to goad enemy creatures and influence the table."],
 ["Brudiclad, Telchor Engineer","tokens","One type of token becomes an army","Transform all your tokens into copies of your strongest token."],
 ["Svella, Ice Shaper","ramp","Snow artifacts and large spells","Make mana-producing artifacts and use them to cast expensive cards."],
 ["Shirei, Shizo's Caretaker","graveyard","Tiny creatures with repeatable value","Recycle one-power creatures that die under your control."],
 ["Sevinne, the Chronoclasm","spells","Flashback and spell copying","Build around casting spells from the graveyard for additional value."],
 ["Ruxa, Patient Professor","combat","Creatures without abilities","Reward vanilla creatures with bigger attacks and resilience."],
 ["Alandra, Sky Dreamer","tokens","Draw cards and make Drakes","Make flying tokens from card draw, then turn big draws into a stronger attack."]
].map(([name,theme,playstyle,why])=>Object.freeze({name,theme,playstyle,why}));
export const THEMES=Object.freeze({
 any:"Any strategy",spells:"Spellslinger",copy:"Copies and tricks",
 artifacts:"Artifacts",enchantments:"Enchantments",graveyard:"Graveyards",
 politics:"Politics and table talk",ramp:"Ramp and big mana",
 tokens:"Creature tokens",sacrifice:"Sacrifice",control:"Control",
 combat:"Combat"
});
export const COLORS=Object.freeze({any:"Any colors",W:"White",U:"Blue",B:"Black",R:"Red",G:"Green",mono:"Exactly one color",multi:"Multiple colors"});
export function validCandidate(card){
 const type=String(card?.type_line||"");
 const text=String(card?.oracle_text||"");
 return typeof card?.name==="string"&&card.name.trim().length>0&&card.legalities?.commander==="legal"&&
  ((/Legendary/i.test(type)&&/Creature/i.test(type))||
   /can be your commander/i.test(text));
}
export function sameName(a,b){
 return String(a||"").normalize("NFKC").toLowerCase()===String(b||"").normalize("NFKC").toLowerCase();
}
function stableNoise(seed,name){
 let n=(Number(seed)||1)>>>0;
 for(const c of name){n=Math.imul(n^c.charCodeAt(0),16777619)>>>0}
 return (n%1009)/1009;
}
export function selectIdeas(verified,preferences={},seed=99,limit=5){
 const theme=Object.hasOwn(THEMES,preferences.theme)?preferences.theme:"any";
 const color=Object.hasOwn(COLORS,preferences.color)?preferences.color:"any";
 const max=preferences.max==="5"?5:preferences.max==="15"?15:null;
 const picks=[];
 for(const idea of IDEAS){
  const card=verified.find(c=>sameName(c.name,idea.name));
  if(!card||!validCandidate(card))continue;
  const identity=Array.isArray(card.color_identity)?card.color_identity:[];
  if(color==="mono"&&identity.length!==1)continue;
  if(color==="multi"&&identity.length<2)continue;
  if(["W","U","B","R","G"].includes(color)&&!identity.includes(color))continue;
  const value=Number(card.prices?.usd);
  if(max!==null&&(card.prices?.usd==null||!Number.isFinite(value)||value>max))continue;
  const preferred=theme==="any"||idea.theme===theme;
  const score=(preferred?100:0)+stableNoise(seed,idea.name)*14;
  picks.push({...idea,card,score,matchedTheme:preferred});
 }
 picks.sort((a,b)=>b.score-a.score||a.name.localeCompare(b.name));
 // Encourage a variety of archetypes rather than five slight variants.
 const selected=[],themeCounts=new Map();
 for(const p of picks){if((themeCounts.get(p.theme)||0)>=2)continue;
  selected.push(p);themeCounts.set(p.theme,(themeCounts.get(p.theme)||0)+1);if(selected.length>=limit)break;
 }
 return selected;
}
/* Key synergies (issue #63). Every card name, color identity, Commander
 * legality and the Oracle text each reason relies on were checked against
 * Scryfall on 2026-12-01. Each card fits inside its commander's color identity.
 * These are starting points for a brew, not a decklist. */
export const SYNERGIES=Object.freeze({
 "Toshiro Umezawa":[["Grave Pact","When your creatures die, each other player sacrifices one, and every opposing death lets Toshiro recast an instant."],["Snuff Out","An instant that kills a nonblack creature, so Toshiro can recast it from your graveyard when the next opposing creature dies."]],
 "Rionya, Fire Dancer":[["Siege-Gang Commander","Every hasty copy enters and makes three Goblin tokens that stay after the copy is exiled."],["Inferno Titan","Each copy deals 3 damage when it enters and again when it attacks."]],
 "Tameshi, Reality Architect":[["Azorius Chancery","Its enter trigger returns a land to your hand, which draws you a card off Tameshi."],["Sun Titan","Returns cheap artifacts and enchantments too, stacking recursion on top of Tameshi's."]],
 "The Council of Four":[["Howling Mine","Every player draws a second card in their draw step, so Council draws you a card on each player's turn."],["Kami of the Crescent Moon","A second extra-draw effect that can't be turned off by tapping it."]],
 "Gretchen Titchwillow":[["Lotus Cobra","Each land Gretchen puts onto the battlefield also adds a mana."],["Tatyova, Benthic Druid","Each land Gretchen puts onto the battlefield also gains 1 life and draws a card."]],
 "Ghen, Arcanum Weaver":[["History of Benalia","Sagas go to the graveyard after chapter III, and Ghen brings them back to run again: two more Knights."],["The Eldest Reborn","A Saga worth replaying: an edict, a discard and a reanimation each time Ghen returns it."]],
 "Sefris of the Hidden Ways":[["Entomb","An instant that puts any creature card into your graveyard, starting a venture on demand."],["Buried Alive","Puts up to three creature cards into your graveyard at once to fuel Sefris's reanimation."]],
 "Kros, Defense Contractor":[["Forgotten Ancient","Grows from every spell cast, then moves its counters onto opposing creatures, which goads each of them."],["Ivy Lane Denizen","When your green creatures enter, it can put a +1/+1 counter on an opponent's creature and goad it."]],
 "Mazirek, Kraul Death Priest":[["Viscera Seer","A free sacrifice outlet. Each creature you sacrifice puts a counter on every creature you control."],["Tireless Provisioner","Makes Food or Treasure on every land drop, and sacrificing those tokens triggers Mazirek too."]],
 "Ovika, Enigma Goliath":[["Stroke of Genius","X counts toward mana value on the stack, so a big Stroke draws cards and makes a matching Goblin army."],["Impact Tremors","Every Goblin token Ovika makes deals 1 damage to each opponent as it enters."]],
 "Grismold, the Dreadsower":[["Skullclamp","Equip a 1/1 Plant: it dies, you draw two cards and Grismold gets a counter."],["Zulaport Cutthroat","Each of your tokens that dies drains every opponent for 1."]],
 "Kaza, Roil Chaser":[["Baral, Chief of Compliance","Another Wizard for Kaza's count, and it cuts every instant and sorcery by one more."],["Talrand, Sky Summoner","A Wizard that turns each cheap spell into a 2/2 flying Drake."]],
 "Kitt Kanto, Mayhem Diva":[["Adeline, Resplendent Cathar","Makes a Human token for each opponent every time you attack: spare bodies to tap for Kitt Kanto."],["Raise the Alarm","An instant that makes two tokens, exactly what Kitt Kanto taps on an opponent's turn."]],
 "Jaxis, the Troublemaker":[["Siege-Gang Commander","Each copy makes three Goblins that stay, and the copy draws a card when it's sacrificed."],["Solemn Simulacrum","Each copy fetches a basic land, then draws a card when it dies (Jaxis's copy draws one more)."]],
 "Kambal, Consul of Allocation":[["Thalia, Guardian of Thraben","Taxes the same noncreature spells Kambal punishes."],["Smothering Tithe","Another tax on opponents: a Treasure for you whenever they draw and don't pay 2."]],
 "Syr Konrad, the Grim":[["Living Death","Every creature card leaving a graveyard and every creature dying triggers Konrad, so one Living Death can deal a lot of damage."],["Mesmeric Orb","Every permanent untapping mills a card, and each creature card milled pings each opponent."]],
 "Obeka, Brute Chronologist":[["Final Fortune","Take the extra turn, then tap Obeka to end it before the end step, so the lose-the-game trigger never happens."]],
 "Yurlok of Scorch Thrash":[["Mana Flare","Every land makes extra mana for every player, so unspent mana costs opponents more life."],["Heartbeat of Spring","A green copy of the Mana Flare effect for more mana burn."]],
 "Kwain, Itinerant Meddler":[["Smothering Tithe","Every opponent who accepts Kwain's card either pays 2 or gives you a Treasure."],["Psychosis Crawler","Each card you draw from Kwain costs each opponent 1 life."]],
 "Saryth, the Viper's Fang":[["Gaea's Cradle","Saryth untaps it for a second burst of green mana for each creature."],["Elvish Archdruid","Saryth untaps it to add green mana for every Elf twice in one turn."]],
 "Arjun, the Shifting Flame":[["Psychosis Crawler","Every card Arjun draws makes each opponent lose 1 life."],["Niv-Mizzet, Parun","Every card Arjun draws becomes 1 damage to any target."]],
 "Doran, the Siege Tower":[["Indomitable Ancients","A 2/10 that hits for 10 under Doran."],["Assault Formation","A backup Doran effect that also lets defenders attack."]],
 "Hanna, Ship's Navigator":[["Mind Stone","Ramp now, cash in for a card later, then Hanna returns it to do it again."],["Wayfarer's Bauble","Sacrifice it for a land, then Hanna returns it for another."]],
 "Marisi, Breaker of the Coil":[["Rogue's Passage","Makes one attacker unblockable, so Marisi's goad trigger lands every turn."],["Archetype of Aggression","Gives your creatures trample so combat damage reaches the player and goads their whole board."]],
 "Brudiclad, Telchor Engineer":[["Helm of the Host","Makes a nonlegendary copy of your best creature each combat, then Brudiclad turns every token into it."],["Rite of Replication","Kicked, five token copies of a creature. Brudiclad can then turn all your tokens into the best one."]],
 "Svella, Ice Shaper":[["Coldsteel Heart","A snow mana rock that helps pay for Svella's eight-mana ability."],["Thousand-Year Elixir","Untaps Svella so it can activate a second time each turn."]],
 "Shirei, Shizo's Caretaker":[["Bone Shredder","A 1/1 removal creature that comes back each end step to destroy another creature."],["Viscera Seer","A free way to sacrifice your 1-power creatures so Shirei returns them."]],
 "Sevinne, the Chronoclasm":[["Think Twice","A cheap flashback spell to copy with Sevinne each turn."],["Snapcaster Mage","Gives any instant or sorcery in your graveyard flashback, and Sevinne copies it."]],
 "Ruxa, Patient Professor":[["Ancient Brontodon","A 9/9 with no abilities that Ruxa pumps and lets hit as though unblocked."],["Muraganda Petroglyphs","Gives your creatures with no abilities another +2/+2."]],
 "Alandra, Sky Dreamer":[["Brainstorm","Draws three at instant speed, enough for a Drake on any turn."],["Consecrated Sphinx","Draws you two when an opponent draws, so you reach a second card on their turns too."]]
});
