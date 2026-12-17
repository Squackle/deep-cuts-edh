// Creature roles and shop hints. Display only: a role describes how a creature
// already fights under simulate(); it never changes a stat. Pure: no DOM.
import { commanderById, commanderFit } from './commanders.mjs';
import { capFor, cardById } from './roster.mjs';
import { reachOf } from './simulate.mjs';
import { teamTraits } from './traits.mjs';
import { formation } from './bonds.mjs';
import { mergeAll } from './economy.mjs';

export const ROLES = {
  tank: { name: 'Tank', icon: '⛊', text: 'Lots of life. Holds the front so others can work.' },
  fighter: { name: 'Fighter', icon: '⚔', text: 'Walks up and trades blows in melee.' },
  assassin: { name: 'Assassin', icon: '🗡', text: 'Takes down one important enemy fast.' },
  flier: { name: 'Flier', icon: '🜁', text: 'Flies over the front line to hit the back row.' },
  mage: { name: 'Mage', icon: '✦', text: 'Attacks or casts from range.' },
  shooter: { name: 'Shooter', icon: '➶', text: 'Fires from range and picks off weak enemies.' },
  support: { name: 'Support', icon: '✚', text: 'Shields, speeds up or strengthens allies.' },
  healer: { name: 'Healer', icon: '♥', text: 'Restores life to keep the board standing.' },
  disruptor: { name: 'Disruptor', icon: '⌛', text: 'Stops, grounds or strips enemies.' },
};

// Chosen per creature from what it does in a fight.
const ROLE_OF = {
  'healers-hawk': 'flier', 'siren-stormtamer': 'support', 'typhoid-rats': 'assassin', 'goblin-guide': 'fighter',
  'llanowar-elves': 'support', 'adanto-vanguard': 'tank', 'child-of-night': 'fighter', 'viashino-pyromancer': 'mage',
  'runeclaw-bear': 'fighter', 'qasali-pridemage': 'support', 'ice-fang-coatl': 'flier', 'phantom-warrior': 'assassin',
  'banisher-priest': 'disruptor', 'aether-adept': 'disruptor', 'vampire-nighthawk': 'flier', guttersnipe: 'mage',
  'centaur-courser': 'fighter', 'mayhem-devil': 'fighter', 'reflector-mage': 'disruptor', hellrider: 'fighter',
  'rumbling-baloth': 'tank', 'bloodbraid-elf': 'fighter', 'sheoldred-the-apocalypse': 'fighter', 'serra-angel': 'flier',
  mulldrifter: 'support', 'gray-merchant-of-asphodel': 'mage', 'baneslayer-angel': 'flier', 'consecrated-sphinx': 'flier',
  'thundermaw-hellkite': 'disruptor', thragtusk: 'healer',
  ornithopter: 'support',
  'walking-ballista': 'shooter', 'stromkirk-noble': 'fighter', 'soul-warden': 'healer', 'young-pyromancer': 'mage',
  'thalia-guardian-of-thraben': 'disruptor', 'steel-overseer': 'support', bloodghast: 'fighter', 'stoneforge-mystic': 'support',
  'spellstutter-sprite': 'disruptor', 'sakura-tribe-elder': 'support', 'man-o-war': 'disruptor', 'kitchen-finks': 'healer',
  'eternal-witness': 'support', 'solemn-simulacrum': 'tank', 'ravenous-chupacabra': 'assassin', 'restoration-angel': 'flier',
  'murderous-redcap': 'assassin', 'kalitas-traitor-of-ghet': 'fighter', 'wurmcoil-engine': 'tank', 'craterhoof-behemoth': 'support',
};

export function roleOf(card) {
  const id = ROLE_OF[card.id];
  if (id) return { id, ...ROLES[id] };
  if (card.keywords.includes('flying')) return { id: 'flier', ...ROLES.flier };
  if (reachOf(card) > 1) return { id: 'mage', ...ROLES.mage };
  return { id: card.toughness >= 5 ? 'tank' : 'fighter', ...ROLES[card.toughness >= 5 ? 'tank' : 'fighter'] };
}

export const ROLE_IDS = Object.keys(ROLES);

const FRONT_ROLES = new Set(['tank', 'fighter', 'assassin']);

// What one more copy of a card would do for this run, best first. Each hint is
// { id, text }. `state` is the run (board, bench, commander).
export function shopHints(state, card) {
  const hints = [];
  const owned = [...state.bench, ...state.board];
  const sameOne = owned.filter(unit => unit.cardId === card.id && unit.star === 1).length;
  const sameTwo = owned.filter(unit => unit.cardId === card.id && unit.star === 2).length;
  if (sameOne >= 2) hints.push({ id: 'merge', label: sameTwo >= 2 ? 'Merge ★★★' : 'Merge ★★', text: sameTwo >= 2 ? 'Completes 3★ upgrade' : 'Completes 2★ upgrade' });
  else if (sameOne === 1) hints.push({ id: 'pair', label: 'Pair 2/3', text: 'Makes a pair. One more copy for 2★.' });
  else if (state.shop?.filter(offer => !offer.sold && offer.cardId === card.id).length > 1) {
    hints.push({ id: 'match', label: 'Shop pair', text: 'Another copy is in this shop.' });
  }
  const fieldColors = new Set(state.board.flatMap(unit => cardById(unit.cardId).colors));
  const fit = state.commander ? commanderFit(state.commander, card, { owned: owned.map(unit => unit.cardId), colors: fieldColors }) : null;
  if (fit) hints.push({ id: 'commander', label: '✦ ' + fit, text: 'Commander synergy · ' + fit });
  // Distinguish a purchase that upgrades the field immediately from a
  // hypothetical deployment. A full field requires a choice of replacement.
  const shadow = { nextId: state.nextId + 1, board: [...state.board], bench: [...state.bench,
    { cardId: card.id, star: 1, instanceId: 'u' + state.nextId }] };
  const merged = mergeAll(shadow).at(-1);
  const onField = merged && shadow.board.some(unit => unit.instanceId === merged.instanceId);
  if (onField || shadow.board.length < capFor(state.level)) {
    const field = onField ? shadow.board : [...shadow.board, merged || { cardId: card.id, star: 1 }];
    const changes = fieldChanges(state, field, onField ? 'On merge' : 'If fielded');
    hints.splice(sameOne || hints[0]?.id === 'match' ? 1 : 0, 0, ...changes);
  } else {
    // Full board: show one concrete way to change the bond, with the
    // weakest rank first. Never imply a purchase by itself changes the field.
    const current = formation(shadow.board);
    const replacement = [...shadow.board].sort((a, b) => a.star - b.star).find(unit => {
      const field = shadow.board.map(ally => ally === unit ? (merged || { cardId: card.id, star: 1 }) : ally);
      const next = formation(field);
      return next.active && next.key !== current.key;
    });
    if (replacement) {
      const field = shadow.board.map(ally => ally === replacement ? (merged || { cardId: card.id, star: 1 }) : ally);
      const change = fieldChanges(state, field, 'Swap out ' + cardById(replacement.cardId).name).find(h => h.id === 'bond');
      if (change) hints.push({ ...change, id: 'swap' });
    } else hints.push({ id: 'swap', text: capFor(state.level) < capFor(state.level + 1) ? 'Field full. Swap with a creature or level up.' : 'Five recruits fielded. Swap one out or merge a pair.' });
  }
  const roles = state.board.map(unit => roleOf(cardById(unit.cardId)).id);
  const role = roleOf(card).id;
  if (FRONT_ROLES.has(role) && roles.filter(id => FRONT_ROLES.has(id)).length < 2) hints.push({ id: 'front', text: 'Adds frontline' });
  else if (reachOf(card) > 1 && !state.board.some(unit => reachOf(cardById(unit.cardId)) > 1)) hints.push({ id: 'ranged', text: 'Adds ranged' });
  return hints;
}

// A short line on what a commander's board is missing, for the shop header.
export function boardNeeds(state) {
  if (!state.board.length) return 'Place a creature on a glowing tile to fight.';
  const roles = state.board.map(unit => roleOf(cardById(unit.cardId)).id);
  if (!roles.some(id => FRONT_ROLES.has(id))) return 'Your board has no frontline: add a Tank or Fighter.';
  if (!state.board.some(unit => reachOf(cardById(unit.cardId)) > 1) && state.board.length >= 3) return 'Consider a Mage or Flier to reach the back row.';
  const commander = commanderById(state.commander);
  return commander ? 'Plan: ' + commander.plan.text : null;
}

// Compare the same formations and tier counts that combat will use.
export function fieldChanges(state, field, prefix = 'If fielded') {
  const prev = formation(state.board);
  const next = formation(field);
  const changes = [];
  if (next.active && (!prev.active || next.key !== prev.key)) {
    const label = (prev.active ? prev.bond.name + ' → ' : '') + next.bond.name;
    changes.push({ id: 'bond', label: next.bond.name, text: prefix + ' · ' + label + '. ' + next.bond.text });
  }
  const before = teamTraits(state.board, state.commander);
  teamTraits(field, state.commander).forEach((trait, i) => {
    if (trait.tier === before[i].tier) return;
    changes.push({ id: 'color', label: trait.name + ' ' + trait.count, text: prefix + ' · ' + trait.name + ' ' + trait.count + ' · ' + trait.label });
  });
  return changes;
}
