// Combo engines: what a creature does when something else happens in a fight.
// Pure data and text. simulate.mjs runs every combo through one trigger queue
// (first in, first out), so the same fight always resolves in the same order.
//
// A combo has:
//   on:     the event that sets it off (see TRIGGERS)
//   do:     what it does (see EFFECTS)
//   amount: its size at 1 star; 2 and 3 stars multiply it
//   limit:  how many times it can fire in one fight, by star [1, 2, 3]
// Limits are per creature and keep a fight finite. They are sized so a combo
// that is set up well fires through most of a fight; they are not there to
// keep explosive boards small.

export const ARCHETYPES = {
  sacrifice: { name: 'Sacrifice', icon: '⚱', text: 'Creatures that profit when your own creatures die.' },
  resurrection: { name: 'Resurrection', icon: '↺', text: 'Creatures that come back, and creatures that reward a return.' },
  tokens: { name: 'Token swarm', icon: '✦', text: 'Creatures that make tokens, and creatures that pay off a wide board.' },
  spells: { name: 'Spell chain', icon: '☄', text: 'Abilities that answer other abilities and your commander\u2019s spells.' },
  lifegain: { name: 'Lifegain', icon: '♥', text: 'Life gained turns into damage and growth.' },
  equipment: { name: 'Equipment', icon: '⚙', text: 'Champions that get more from the equipment they wear.' },
  shields: { name: 'Shield wall', icon: '⛨', text: 'Shields that grow, return, or pay off when they break.' },
  treasure: { name: 'Treasure', icon: '◆', text: 'Treasure made in a fight fuels damage and speed.' },
  assassins: { name: 'Assassins', icon: '✈', text: 'Evasive creatures that land critical hits on the back row.' },
};

// Events a combo can listen for. "Your" means the combo creature's side.
export const TRIGGERS = {
  ally_dies: 'another of your creatures dies',
  foe_dies: 'an enemy creature dies',
  self_dies: 'it dies',
  ally_returns: 'one of your creatures returns to the fight',
  survives: 'it survives a deadly blow',
  token_made: 'you make a token',
  ally_enters: 'another creature joins your side',
  ally_casts: 'another of your creatures uses its ability',
  commander_casts: 'your commander casts a spell',
  life_gained: 'your side gains life',
  overheal: 'your side gains life past full',
  shield_broken: 'one of your shields breaks',
  treasure: 'your side makes a Treasure',
  attacks: 'it attacks',
  kills: 'it destroys a creature',
  equipped_kills: 'one of your equipped creatures destroys a creature',
  static: 'always',
};

export const COMBOS = {
  // ----- Sacrifice -----
  'mayhem-devil': { archetypes: ['sacrifice', 'treasure'], on: 'treasure', do: 'ping', amount: 6, limit: [3, 5, 7], text: 'Whenever you make a Treasure, deals {amount} damage to a random enemy.' },
  bloodghast: { archetypes: ['sacrifice', 'resurrection'], on: 'ally_dies', do: 'grow', amount: 3, limit: [3, 4, 6], text: 'Whenever another of your creatures dies, gets +{amount} attack.' },
  'typhoid-rats': { archetypes: ['sacrifice'], on: 'self_dies', do: 'stun_killer', amount: 6, limit: [1, 1, 1], text: 'When it dies, the creature that killed it is stunned for {amount} beats.' },
  'sakura-tribe-elder': { archetypes: ['sacrifice', 'treasure'], on: 'static', do: 'none', text: 'Leaves a Treasure when it dies: fodder that feeds Treasure and sacrifice combos.' },
  'murderous-redcap': { archetypes: ['sacrifice', 'resurrection'], on: 'ally_returns', do: 'ping', amount: 8, limit: [2, 3, 4], text: 'Whenever one of your creatures returns to the fight, deals {amount} damage to a random enemy.' },
  // ----- Resurrection -----
  'adanto-vanguard': { archetypes: ['resurrection'], on: 'survives', do: 'grow', amount: 8, limit: [1, 1, 1], text: 'When it survives a deadly blow, gets +{amount} attack.' },
  'eternal-witness': { archetypes: ['resurrection'], on: 'static', do: 'none', text: 'Returns the first of your creatures to die (the first two at 3 stars).' },
  'kitchen-finks': { archetypes: ['resurrection', 'lifegain'], on: 'static', do: 'none', text: 'Persists once, and gives life again when it returns.' },
  'restoration-angel': { archetypes: ['resurrection', 'shields'], on: 'ally_returns', do: 'shield_source', amount: 12, limit: [2, 3, 4], text: 'Whenever one of your creatures returns to the fight, gives it a shield of {amount}.' },
  // ----- Token swarm -----
  thragtusk: { archetypes: ['tokens', 'lifegain'], on: 'self_dies', do: 'token', token: 'beast', amount: 1, limit: [1, 1, 1], text: 'When it dies, leaves a 3/3 Beast token.' },
  'craterhoof-behemoth': { archetypes: ['tokens'], on: 'token_made', do: 'grow_source', amount: 4, limit: [4, 6, 8], text: 'Whenever you make a token, it gets +{amount} attack.' },
  'soul-warden': { archetypes: ['tokens', 'lifegain'], on: 'ally_enters', do: 'heal_weakest', amount: 4, limit: [4, 6, 8], text: 'Whenever another creature joins your side, heals your weakest creature for {amount}.' },
  hellrider: { archetypes: ['tokens'], on: 'static', do: 'none', text: 'Each of your attacks deals extra damage, so a wide board of tokens hits hardest.' },
  'kalitas-traitor-of-ghet': { archetypes: ['tokens', 'lifegain'], on: 'static', do: 'none', text: 'Turns fallen enemies into Zombie tokens.' },
  'wurmcoil-engine': { archetypes: ['tokens', 'lifegain'], on: 'static', do: 'none', text: 'Splits into two Wurm tokens when it dies.' },
  // ----- Spell chain -----
  'young-pyromancer': { archetypes: ['spells', 'tokens'], on: 'ally_casts', do: 'token', token: 'elemental', amount: 1, limit: [1, 2, 3], text: 'Also makes an Elemental whenever another of your creatures uses its ability.' },
  guttersnipe: { archetypes: ['spells'], on: 'ally_casts', do: 'ping', amount: 4, limit: [3, 4, 6], text: 'Whenever another of your creatures uses its ability, deals {amount} damage to a random enemy.' },
  'viashino-pyromancer': { archetypes: ['spells'], on: 'commander_casts', do: 'ping', amount: 6, limit: [2, 3, 4], text: 'Whenever your commander casts a spell, deals {amount} damage to a random enemy.' },
  'walking-ballista': { archetypes: ['spells', 'equipment'], on: 'static', do: 'none', text: 'Pings again and again: every ping counts as an ability for spell combos.' },
  // ----- Lifegain -----
  'healers-hawk': { archetypes: ['lifegain', 'assassins'], on: 'life_gained', do: 'grow', amount: 1, life: 4, limit: [3, 5, 7], text: 'Whenever your side gains life, gets +{amount} attack and +{life} life.' },
  'child-of-night': { archetypes: ['lifegain'], on: 'overheal', do: 'drain_weakest', amount: 4, limit: [3, 4, 6], text: 'Whenever your side gains life past full, drains {amount} life from the weakest enemy.' },
  'sheoldred-the-apocalypse': { archetypes: ['lifegain'], on: 'life_gained', do: 'ping', amount: 4, limit: [4, 6, 8], text: 'Whenever your side gains life, deals {amount} damage to a random enemy.' },
  // ----- Equipment -----
  'runeclaw-bear': { archetypes: ['equipment'], on: 'static', do: 'gear_boost', amount: 50, text: 'Equipment on it gives {amount}% more attack and life.' },
  'centaur-courser': { archetypes: ['equipment'], on: 'static', do: 'gear_boost', amount: 50, text: 'Equipment on it gives {amount}% more attack and life.' },
  'stoneforge-mystic': { archetypes: ['equipment', 'shields'], on: 'equipped_kills', do: 'grow_source', amount: 4, limit: [2, 3, 4], text: 'Whenever one of your equipped creatures destroys a creature, it gets +{amount} attack.' },
  'steel-overseer': { archetypes: ['equipment'], on: 'static', do: 'none', text: 'Grows your artifact and equipped creatures again and again.' },
  ornithopter: { archetypes: ['equipment', 'shields'], on: 'static', do: 'none', text: 'An artifact that shields your strongest creature.' },
  // ----- Shield wall -----
  'siren-stormtamer': { archetypes: ['shields', 'spells'], on: 'shield_broken', do: 'shield_source', amount: 8, limit: [2, 3, 4], text: 'Whenever one of your shields breaks, gives that creature a new shield of {amount}.' },
  'serra-angel': { archetypes: ['shields', 'assassins'], on: 'shield_broken', do: 'grow', amount: 3, limit: [3, 4, 6], text: 'Whenever one of your shields breaks, gets +{amount} attack.' },
  'baneslayer-angel': { archetypes: ['shields', 'lifegain'], on: 'static', do: 'none', text: 'Shields itself, and its lifelink feeds lifegain combos.' },
  // ----- Treasure -----
  'llanowar-elves': { archetypes: ['treasure'], on: 'treasure', do: 'haste_team', amount: 1, limit: [2, 3, 4], text: 'Whenever you make a Treasure, your creatures attack {amount} beats sooner.' },
  'solemn-simulacrum': { archetypes: ['treasure', 'sacrifice'], on: 'static', do: 'none', text: 'Leaves Treasure when it dies.' },
  // ----- Assassins -----
  'phantom-warrior': { archetypes: ['assassins'], on: 'attacks', do: 'crit', when: 'back', amount: 2, text: 'Its attacks on enemies placed behind their front row are critical: double damage.' },
  'ice-fang-coatl': { archetypes: ['assassins'], on: 'attacks', do: 'crit', when: 'back', amount: 2, text: 'Its attacks on enemies placed behind their front row are critical: double damage.' },
  'goblin-guide': { archetypes: ['assassins'], on: 'attacks', do: 'crit', when: 'first', amount: 2, text: 'Its first attack is critical: double damage.' },
  'vampire-nighthawk': { archetypes: ['assassins', 'lifegain'], on: 'kills', do: 'haste_self', amount: 4, limit: [2, 3, 4], text: 'Whenever it destroys a creature, it attacks again {amount} beats sooner.' },
  'thundermaw-hellkite': { archetypes: ['assassins'], on: 'static', do: 'none', text: 'Grounds enemy fliers when it enters.' },
};

const NO_LIMIT = [0, 0, 0];

// The combo of a card, or null.
export function comboOf(cardOrId) {
  const id = typeof cardOrId === 'string' ? cardOrId : cardOrId?.id;
  return COMBOS[id] || null;
}

// Combos that fire in a fight (not 'static' or text-only).
export function activeCombo(cardOrId) {
  const combo = comboOf(cardOrId);
  return combo && combo.on !== 'static' && combo.do !== 'none' && combo.do !== 'gear_boost' && combo.do !== 'crit' ? combo : null;
}

export function comboLimit(combo, star) {
  return (combo.limit || NO_LIMIT)[Math.max(0, Math.min(2, (star || 1) - 1))];
}

export function comboAmount(combo, star) {
  // Growth and healing scale with stars like other abilities; crits double.
  if (combo.do === 'crit' || combo.do === 'gear_boost' || combo.do === 'stun_killer' || combo.do === 'token') return combo.amount;
  return combo.amount * (star || 1);
}

// One line of card text for the combo, or null.
export function comboLine(card, star = 1) {
  const combo = comboOf(card);
  if (!combo) return null;
  const limit = comboLimit(combo, star);
  const text = combo.text.replace('{amount}', comboAmount(combo, star)).replace('{life}', (combo.life || 0) * star).replace(/\b1 beats\b/, '1 beat');
  return text + (limit ? ' Up to ' + limit + (limit === 1 ? ' time' : ' times') + ' a fight.' : '');
}

export function archetypesOf(card) {
  return comboOf(card)?.archetypes || [];
}

// Which other cards connect with this one: they share an archetype, or one
// sets off the other's combo. `others` are cards (board and bench).
export function comboPartners(card, others) {
  const mine = new Set(archetypesOf(card));
  if (!mine.size) return [];
  const seen = new Set();
  const partners = [];
  for (const other of others) {
    if (!other || other.id === card.id || seen.has(other.id)) continue;
    if (archetypesOf(other).some(name => mine.has(name))) {
      seen.add(other.id);
      partners.push(other);
    }
  }
  return partners;
}

// The archetypes a board leans into: each with the creatures on it.
export function boardArchetypes(cards) {
  const counts = new Map();
  for (const card of cards) {
    for (const name of archetypesOf(card)) {
      if (!counts.has(name)) counts.set(name, new Set());
      counts.get(name).add(card.id);
    }
  }
  return [...counts.entries()]
    .map(([id, set]) => ({ id, ...ARCHETYPES[id], count: set.size }))
    .filter(entry => entry.count >= 2)
    .sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : 1));
}
