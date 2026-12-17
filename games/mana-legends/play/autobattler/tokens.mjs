// Tokens: creatures that exist only inside a fight. None is sold in the shop.
// Edgar Markov's Vampire is made before the fight; the rest are made during it
// by a creature's ability. Pure: no DOM.
import { VAMPIRE_TOKEN } from './commanders.mjs';

export const SPAWN_TOKENS = {
  // Young Pyromancer: one for each spell your commander casts.
  elemental: {
    id: 'elemental-token', name: 'Elemental token', typeLine: 'Token Creature — Elemental',
    colors: ['R'], cost: 1, power: 1, toughness: 1, keywords: [], life: 0.6, token: true,
  },
  // Kalitas, Traitor of Ghet: one for each enemy creature that dies.
  zombie: {
    id: 'zombie-token', name: 'Zombie token', typeLine: 'Token Creature — Zombie',
    colors: ['B'], cost: 1, power: 2, toughness: 2, keywords: [], life: 0.6, token: true,
  },
  // Wurmcoil Engine: two Wurms when it dies, one with deathtouch, one with lifelink.
  // Thragtusk: a 3/3 Beast when it leaves the fight.
  beast: {
    id: 'beast-token', name: 'Beast token', typeLine: 'Token Creature — Beast',
    colors: ['G'], cost: 1, power: 3, toughness: 3, keywords: [], life: 0.8, token: true,
  },
  // The Ur-Dragon's Brood of Colors evolution: a small flying Dragon.
  dragon: {
    id: 'dragon-token', name: 'Dragon whelp token', typeLine: 'Token Creature — Dragon',
    colors: ['R'], cost: 1, power: 2, toughness: 2, keywords: ['flying'], life: 0.7, token: true,
  },
  'wurm-deathtouch': {
    id: 'wurm-token', name: 'Wurm token', typeLine: 'Token Artifact Creature — Phyrexian Wurm',
    colors: [], cost: 1, power: 3, toughness: 3, keywords: ['deathtouch'], life: 0.8, token: true,
  },
  'wurm-lifelink': {
    id: 'wurm-token-lifelink', name: 'Wurm token', typeLine: 'Token Artifact Creature — Phyrexian Wurm',
    colors: [], cost: 1, power: 3, toughness: 3, keywords: ['lifelink'], life: 0.8, token: true,
  },
};

const byId = new Map([VAMPIRE_TOKEN, ...Object.values(SPAWN_TOKENS)].map(card => [card.id, card]));

// The card for a token id, or null when the id is not a token.
export function tokenCard(id) {
  return byId.get(id) || null;
}
