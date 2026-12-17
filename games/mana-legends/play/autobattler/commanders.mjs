// The commanders a run can start with. Each stands behind its board, has one
// passive and casts one spell on its own during a fight, and each pushes a
// different way to build a board (its `plan`). Pure data and helpers: no DOM.
// simulate() reads these, so changing a number is a rules change.
//
// The first three (The Ur-Dragon, Edgar Markov, Atraxa) are long the three
// most-built commanders on EDHREC's all-time list. The next three (Niv-Mizzet,
// Rafiq, Korvold) are well-known commanders picked because their cards point at
// strategies the first three don't cover. Names, type lines, colors and artists
// match Scryfall. Passives and spells are this game's own effects, inspired by
// each card and named after a real spell in its colors; they are not Oracle text.

export const COMMANDERS = [
  {
    id: 'the-ur-dragon',
    name: 'The Ur-Dragon',
    typeLine: 'Legendary Creature — Dragon Avatar',
    colors: ['W', 'U', 'B', 'R', 'G'],
    art: 'https://cards.scryfall.io/art_crop/front/1/0/10d42b35-844f-4a64-9981-c6118d45e826.jpg?1783915607',
    artist: 'Jaime Jones',
    plan: { name: 'Rainbow', text: 'Field as many different colors as you can.' },
    passive: { kind: 'prism', name: 'Prismatic crown', perColor: 0.3, text: 'Each color on your board gets one extra pip toward its next tier.' },
    spell: {
      kind: 'breath', splash: 0.18, name: "Dragon's Fire", first: 30, every: 44, base: 14, perRound: 6,
      text: 'Burn the strongest enemy. Each color adds 30% damage. With three colors, nearby foes take 18% splash damage.',
      art: 'https://cards.scryfall.io/art_crop/front/3/a/3a06bf6c-1b18-4b00-84a4-d7e36b7ae0c1.jpg?1783908827',
    },
  },
  {
    id: 'edgar-markov',
    name: 'Edgar Markov',
    typeLine: 'Legendary Creature — Vampire Knight',
    colors: ['R', 'W', 'B'],
    art: 'https://cards.scryfall.io/art_crop/front/a/5/a577ba08-0aa8-45be-aa83-d5078770127c.jpg?1783908078',
    artist: 'Volkan Baǵa',
    plan: { name: 'Vampire swarm', text: 'Field Vampires. Each one brings another Vampire token.' },
    passive: { kind: 'vampire', name: 'Blood court', maxTokens: 3, vampireBonus: 0.12, text: 'Start with one lifelink token plus one per Vampire, up to three tokens. Recruited Vampires gain lifelink, +12% life and attack.' },
    spell: {
      kind: 'thirst', feast: 2, name: "Sorin's Thirst", first: 22, every: 34, base: 10, perRound: 5,
      text: 'Drain the weakest enemy to heal a wounded ally. A kill grants your Vampires +2 attack.',
      art: 'https://cards.scryfall.io/art_crop/front/c/0/c0dacbb2-21e1-4220-bf43-75a0729cdc60.jpg?1783932906',
    },
  },
  {
    id: 'atraxa',
    name: "Atraxa, Praetors' Voice",
    typeLine: 'Legendary Creature — Phyrexian Angel Horror',
    colors: ['G', 'W', 'U', 'B'],
    art: 'https://cards.scryfall.io/art_crop/front/d/0/d0d33d52-3d28-4635-b985-51e126289259.jpg?1783930136',
    artist: 'Victor Adame Minguez',
    plan: { name: 'Keywords', text: 'Field creatures with flying, vigilance, deathtouch or lifelink, and shields.' },
    passive: { kind: 'keywords', name: 'Praetors’ Voice', bonus: 0.32, text: 'Creatures with flying, vigilance, deathtouch or lifelink get +32% attack.' },
    spell: {
      kind: 'proliferate', regrow: 0.5, name: "Tezzeret's Gambit", first: 30, every: 46, base: 5, perRound: 2,
      text: 'Raise allied attack and grow existing shields by twice as much. Unshielded keyword allies sprout a small shield.',
      art: 'https://cards.scryfall.io/art_crop/front/2/9/29ad5bb3-927d-41d0-a000-3826ea117e52.jpg?1783906052',
    },
  },
  {
    id: 'niv-mizzet',
    name: 'Niv-Mizzet, Parun',
    typeLine: 'Legendary Creature — Dragon Wizard',
    colors: ['U', 'R'],
    art: 'https://cards.scryfall.io/art_crop/front/8/6/86c5c337-d25f-4c3e-9762-09ed0c2d36d7.jpg?1783911897',
    artist: 'Svetlin Velinov',
    plan: { name: 'Spells', text: 'Field creatures that use abilities. Every ability makes Niv-Mizzet strike.' },
    passive: { kind: 'spellslinger', name: 'Parun', haste: 0.35, text: 'Each allied cast sparks a random enemy. Repeating abilities recharge 35% faster.' },
    spell: {
      kind: 'outburst', perSpark: 0.12, cap: 3, name: "Ral's Outburst", first: 20, every: 30, base: 20, perRound: 9,
      text: 'Blast the back row. Each Spark since the last blast adds 12% damage, up to 36%.',
      art: 'https://cards.scryfall.io/art_crop/front/6/b/6be3dd3e-50d2-4729-9caa-b2cd984f4c97.jpg?1783933389',
    },
  },
  {
    id: 'rafiq',
    name: 'Rafiq of the Many',
    typeLine: 'Legendary Creature — Human Knight',
    colors: ['G', 'W', 'U'],
    art: 'https://cards.scryfall.io/art_crop/front/e/b/ebdd967d-b364-47ad-a1c2-49b155f72c5b.jpg?1783915611',
    artist: 'Michael Komarck',
    plan: { name: 'Go tall', text: 'Field fewer creatures, merged to more stars.' },
    passive: { kind: 'exalted', name: 'Exalted', perSlot: 0.16, maxSlots: 3, text: 'For each open space under your creature limit, your creatures get +16% life and attack (up to +48%).' },
    spell: {
      kind: 'courage', strikes: 1, name: 'Unflinching Courage', first: 19, every: 38, base: 6, perRound: 3,
      text: 'Grant your strongest ally attack and lifelink. Its next attack hits twice.',
      art: 'https://cards.scryfall.io/art_crop/front/a/1/a1201875-b3d8-4f95-801e-bf18ee77919b.jpg?1783908888',
    },
  },
  {
    id: 'korvold',
    name: 'Korvold, Fae-Cursed King',
    typeLine: 'Legendary Creature — Dragon Noble',
    colors: ['B', 'R', 'G'],
    art: 'https://cards.scryfall.io/art_crop/front/6/0/607c1793-8e5a-4ebf-87c6-7f9c99bbd29a.jpg?1783906027',
    artist: 'Wisnu Tan',
    plan: { name: 'Sacrifice', text: 'Field cheap creatures to fall first. Every death makes the rest stronger and pays mana.' },
    passive: { kind: 'sacrifice', name: 'Fae-Cursed', maxTreasure: 2, text: 'Each fallen ally raises allied attack and earns 1 mana next round, up to 2 mana.' },
    spell: {
      kind: 'fling', stun: 3, sacrificeAt: 4, name: 'Fling', first: 20, every: 34, base: 18, perRound: 8,
      text: 'Hit the strongest enemy and stun it for 3 beats. With 4 or more allies, hurl your lowest-life ally too for extra damage.',
      art: 'https://cards.scryfall.io/art_crop/front/a/8/a8beb929-b502-4ed5-940a-d6de233c09a6.jpg?1783908686',
    },
  },
];

const byId = new Map(COMMANDERS.map(commander => [commander.id, commander]));

export function commanderById(id) {
  return byId.get(id) || null;
}

export function isCommander(id) {
  return byId.has(id);
}

// The colors The Ur-Dragon adds to: one extra count for each color you already field.
export function extraColors(commanderId, counts) {
  const extra = {};
  if (commanderById(commanderId)?.passive.kind !== 'prism') return extra;
  for (const [color, count] of Object.entries(counts)) if (count > 0) extra[color] = 1;
  return extra;
}

export const KEYWORD_SET = ['flying', 'vigilance', 'deathtouch', 'lifelink'];

// How strong a commander's spell is in a given round.
export function spellPower(commander, round) {
  const safe = Number.isInteger(round) && round > 0 ? round : 1;
  return commander.spell.base + commander.spell.perRound * safe;
}

// The Vampire token Edgar Markov makes. Not a shop card: it exists only in a fight.
export const VAMPIRE_TOKEN = {
  id: 'vampire-token',
  name: 'Vampire token',
  typeLine: 'Token Creature — Vampire',
  colors: ['B'],
  cost: 1,
  power: 1,
  toughness: 1,
  keywords: ['lifelink'],
  token: true,
};

export function tokenStats(round) {
  const safe = Number.isInteger(round) && round > 0 ? round : 1;
  return { hp: 30 + 10 * safe, atk: 4 + safe, interval: 7 };
}

// Korvold: how much each death adds to the attack of your other creatures.
export function deathBonus(round) {
  const safe = Number.isInteger(round) && round > 0 ? round : 1;
  return 2 + safe;
}

// Niv-Mizzet: damage each time one of your creatures uses its ability.
export function sparkDamage(round) {
  const safe = Number.isInteger(round) && round > 0 ? round : 1;
  return 8 + 2 * safe;
}

// Rafiq: the bonus for open spaces under the creature limit.
export function exaltedBonus(commander, open) {
  if (commander?.passive.kind !== 'exalted') return 0;
  return commander.passive.perSlot * Math.max(0, Math.min(commander.passive.maxSlots, open));
}

// Abilities that are "used" (they go through a creature's cast at the start of
// the fight). Niv-Mizzet strikes on these. Passive rules such as deathtouch,
// surviving once or making tokens don't count.
export const CAST_KINDS = new Set(['enter_ping', 'enter_stun', 'enter_shield', 'enter_heal', 'enter_drain', 'enter_buff', 'enter_haste', 'exalted', 'stun_fliers', 'enter_slay', 'artifact_buff', 'gear_shield', 'tax']);

// Korvold's mana after a fight: one for each of your creatures that died.
export function treasureFor(commanderId, result, side = 'A') {
  const commander = commanderById(commanderId);
  if (commander?.passive.kind !== 'sacrifice' || !result?.events) return 0;
  const deaths = result.events.filter(event => event.kind === 'death' && event.side === side).length;
  return Math.min(commander.passive.maxTreasure, deaths);
}

// Why a shop card suits a commander's plan, in a few words, or null.
// `owned` is every card id the player has (board and bench); `colors` the set of
// colors on their board.
export function commanderFit(commanderId, card, { owned = [], colors = new Set() } = {}) {
  const kind = commanderById(commanderId)?.passive.kind;
  const types = (card.typeLine.split('—')[1] || '').split(/\s+/);
  const ability = card.ability?.kind;
  if (kind === 'prism') return card.colors.some(color => !colors.has(color)) ? 'New color' : null;
  if (kind === 'vampire') return types.includes('Vampire') ? 'Vampire' : card.keywords.includes('lifelink') ? 'Lifelink' : null;
  if (kind === 'keywords') {
    const word = KEYWORD_SET.find(entry => card.keywords.includes(entry));
    if (word) return word[0].toUpperCase() + word.slice(1);
    return ability === 'enter_shield' ? 'Shields' : null;
  }
  if (kind === 'spellslinger' && card.ability?.target === 'escort') return 'Escort + Spark';
  if (kind === 'spellslinger') return CAST_KINDS.has(ability) ? 'Ability' : ability === 'spawn_on_cast' ? 'Spell tokens' : null;
  if (kind === 'exalted') return owned.includes(card.id) ? 'Merge' : card.cost >= 4 ? 'Big' : card.keywords.includes('unblockable') ? 'Evasive' : null;
  if (kind === 'sacrifice') {
    if (ability === 'treasure_death') return 'Treasure';
    if (ability === 'on_death_ping' || ability === 'death_split' || ability === 'regrowth' || card.ability?.onLeave || card.ability?.persist) return 'Death value';
    return card.cost <= 2 ? 'Fodder' : null;
  }
  return null;
}

// What a creature adds to each commander's plan, as { commander, text } rows.
// Only real effects in a fight count (a lifelink creature that isn't a Vampire
// gets nothing from Edgar, so it isn't listed). Every creature also has a
// job of its own (roles.mjs); these are the extras on top.
const listed = words => words.length > 1 ? words.slice(0, -1).join(', ') + ' and ' + words.at(-1) : words[0];
export function synergiesOf(card) {
  const rows = [];
  const types = (card.typeLine.split('—')[1] || '').split(/\s+/);
  const ability = card.ability?.kind;
  const named = id => commanderById(id);
  for (const commander of COMMANDERS) {
    const kind = commander.passive.kind;
    let text = null;
    if (kind === 'prism' && card.colors.length > 1) text = 'counts as ' + card.colors.length + ' colors for Dragon\u2019s Fire.';
    else if (kind === 'vampire' && types.includes('Vampire')) text = 'brings one more Vampire token, and gains lifelink and +' + Math.round(commander.passive.vampireBonus * 100) + '% life and attack.';
    else if (kind === 'keywords') {
      const words = KEYWORD_SET.filter(word => card.keywords.includes(word));
      // A creature with no attack of its own (Ornithopter) gains nothing from +attack.
      if (words.length && card.power + (card.counters || 0) > 0) text = listed(words) + (words.length === 1 ? ' gives' : ' give') + ' it +' + Math.round(commander.passive.bonus * 100) + '% attack.';
      else if (ability === 'enter_shield') text = 'Tezzeret\u2019s Gambit grows the shields it gives.';
    } else if (kind === 'spellslinger' && CAST_KINDS.has(ability)) text = 'each use of its ability sparks an enemy.';
    else if (kind === 'exalted') {
      const fit = commanderFit(commander.id, card);
      if (fit === 'Big') text = 'a big creature to carry a small, merged board.';
      else if (fit === 'Evasive') text = 'can\u2019t be blocked, so a lone exalted attacker gets through.';
    } else if (kind === 'sacrifice') {
      const fit = commanderFit(commander.id, card);
      if (fit === 'Treasure') text = 'its death pays mana from it and from Korvold.';
      else if (fit === 'Death value') text = 'gets value from dying, and each death makes the rest stronger.';
      else if (fit === 'Fodder') text = 'cheap fodder: each fallen ally pays mana and makes the rest stronger.';
    }
    if (text) rows.push({ commander: commander.id, name: named(commander.id).name, text });
  }
  return rows;
}

// A few words on how well the current board follows the commander's plan, for
// the chip beside the commander. `cards` are the fielded creatures' cards;
// `cap` is the level's creature limit.
export function planStatus(commanderId, cards, cap) {
  const commander = commanderById(commanderId);
  if (!commander) return null;
  const kind = commander.passive.kind;
  if (kind === 'prism') {
    const colors = new Set(cards.flatMap(card => card.colors)).size;
    return colors + (colors === 1 ? ' color' : ' colors') + ' · fire +' + Math.round(colors * commander.passive.perColor * 100) + '%';
  }
  if (kind === 'vampire') {
    const vampires = cards.filter(card => card.typeLine.includes('Vampire')).length;
    const tokens = cards.length ? Math.min(commander.passive.maxTokens, 1 + vampires) : 0;
    return tokens + (tokens === 1 ? ' token' : ' tokens');
  }
  if (kind === 'keywords') {
    const count = cards.filter(card => card.keywords.some(word => KEYWORD_SET.includes(word))).length;
    return count + ' with keywords';
  }
  if (kind === 'spellslinger') {
    const count = cards.filter(card => CAST_KINDS.has(card.ability?.kind)).length;
    return count + (count === 1 ? ' caster' : ' casters');
  }
  if (kind === 'exalted') {
    const open = Math.max(0, cap - cards.length);
    return open + ' open · +' + Math.round(exaltedBonus(commander, open) * 100) + '%';
  }
  if (kind === 'sacrifice') {
    const cheap = cards.filter(card => card.cost <= 2).length;
    return cheap + ' fodder';
  }
  return null;
}
