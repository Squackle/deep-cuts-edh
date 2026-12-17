// Artifacts: free picks from the Artifact Cache, never sold in the shop.
// A run holds at most three. Equipment goes on one creature and fights with
// it; a relic sits in the rack and works for the whole run. Pure: no DOM.
// Printings and artists were looked up on Scryfall on Dec 15, 2026.
import { mixSeed, mulberry32 } from './rng.mjs';
import { ECONOMY } from './roster.mjs';

export const MAX_ARTIFACTS = 3;
// The Cache opens at the start of these rounds: after fights 2, 4 and 6.
export const CACHE_ROUNDS = [3, 5, 7];
export const CACHE_SIZE = 3;

export const ARTIFACTS = [
  {
    id: 'bonesplitter', name: 'Bonesplitter', type: 'equipment', typeLine: 'Artifact — Equipment',
    scryfallId: '690972a8-72df-4050-a353-16e45589167c', icon: '⚔',
    attack: 14,
    short: '+14 attack',
    text: 'Equipped creature gets +14 attack.',
    artist: 'Darrell Riche',
    art: 'https://cards.scryfall.io/art_crop/front/6/9/690972a8-72df-4050-a353-16e45589167c.jpg?1783928693',
  },
  {
    id: 'lightning-greaves', name: 'Lightning Greaves', type: 'equipment', typeLine: 'Artifact — Equipment',
    scryfallId: '659ef698-96ea-4fa9-b63c-0da93a2d1e78', icon: '➶',
    attack: 4, life: 20, haste: true, shroud: true,
    short: '+4/+20, haste, shroud',
    text: 'Equipped creature gets +4 attack and +20 life, attacks right away, walks faster, and can’t be the target of enemy spells or abilities.',
    artist: 'Borja Pindado',
    art: 'https://cards.scryfall.io/art_crop/front/6/5/659ef698-96ea-4fa9-b63c-0da93a2d1e78.jpg?1793197566',
  },
  {
    id: 'loxodon-warhammer', name: 'Loxodon Warhammer', type: 'equipment', typeLine: 'Artifact — Equipment',
    scryfallId: '13eeff85-9e4a-46c9-841f-f3b1c556ef18', icon: '⚒',
    attack: 12, lifelink: true,
    short: '+12 attack, lifelink',
    text: 'Equipped creature gets +12 attack and lifelink.',
    artist: 'Jeremy Jarvis',
    art: 'https://cards.scryfall.io/art_crop/front/1/3/13eeff85-9e4a-46c9-841f-f3b1c556ef18.jpg?1783927510',
  },
  {
    id: 'sword-of-fire-and-ice', name: 'Sword of Fire and Ice', type: 'equipment', typeLine: 'Artifact — Equipment',
    scryfallId: '2626d4c9-fcef-4057-a154-7d987a4a4b84', icon: '⚔',
    attack: 8, life: 30, protection: ['R', 'U'], splash: 6,
    short: '+8/+30, protection',
    text: 'Equipped creature gets +8 attack and +30 life, takes half damage from red and blue sources, and each of its attacks deals 6 damage to another enemy.',
    artist: 'Chris Rahn',
    art: 'https://cards.scryfall.io/art_crop/front/2/6/2626d4c9-fcef-4057-a154-7d987a4a4b84.jpg?1783930092',
  },
  {
    id: 'skullclamp', name: 'Skullclamp', type: 'equipment', typeLine: 'Artifact — Equipment',
    scryfallId: 'e1da8b79-249b-439a-a0ad-c8784bd716df', icon: '☠',
    attack: 8, lifeScale: 0.9, treasure: 2,
    short: '+8 attack, 2 mana on death',
    text: 'Equipped creature gets +8 attack and 10% less life. When it dies, you get 2 mana next round.',
    artist: 'Anna Pavleeva',
    art: 'https://cards.scryfall.io/art_crop/front/e/1/e1da8b79-249b-439a-a0ad-c8784bd716df.jpg?1793021175',
  },
  {
    id: 'sol-ring', name: 'Sol Ring', type: 'relic', typeLine: 'Artifact',
    scryfallId: 'fc817e07-c1f3-469f-9cf7-0945dea7400f', icon: '◎',
    income: 1,
    short: '+1 mana each round',
    text: 'You get 1 more mana at the start of each round.',
    artist: 'Hector Ortiz',
    art: 'https://cards.scryfall.io/art_crop/front/f/c/fc817e07-c1f3-469f-9cf7-0945dea7400f.jpg?1793021181',
  },
  {
    id: 'arcane-signet', name: 'Arcane Signet', type: 'relic', typeLine: 'Artifact',
    scryfallId: '795df2ee-fbfc-4961-852c-e3ec50cc52da', icon: '✦',
    spellHaste: 6,
    short: 'Spells 6 beats sooner',
    text: 'Your commander casts each of its spells 6 beats sooner.',
    artist: 'Tomáš Honz',
    art: 'https://cards.scryfall.io/art_crop/front/7/9/795df2ee-fbfc-4961-852c-e3ec50cc52da.jpg?1793021117',
  },
  {
    id: 'mind-stone', name: 'Mind Stone', type: 'relic', typeLine: 'Artifact',
    scryfallId: '091600ae-6578-4353-8e0f-d170f555bcd0', icon: '◇',
    xp: 1,
    short: '+1 XP each round',
    text: 'You get 1 more XP at the start of each round.',
    artist: 'Racrufi',
    art: 'https://cards.scryfall.io/art_crop/front/0/9/091600ae-6578-4353-8e0f-d170f555bcd0.jpg?1793965409',
  },
  {
    id: 'jeweled-lotus', name: 'Jeweled Lotus', type: 'relic', typeLine: 'Artifact',
    scryfallId: 'd7183700-6941-4a3d-a581-4f33bea795e9', icon: '❀',
    opener: true,
    short: 'First spell at once',
    text: 'Your commander casts its first spell as the fight begins.',
    artist: 'Alayna Danner',
    art: 'https://cards.scryfall.io/art_crop/front/d/7/d7183700-6941-4a3d-a581-4f33bea795e9.jpg?1783915595',
  },
];

const byId = new Map(ARTIFACTS.map(artifact => [artifact.id, artifact]));

export function artifactById(id) {
  return byId.get(id) || null;
}
export function isEquipment(id) {
  return byId.get(id)?.type === 'equipment';
}
export function isRelic(id) {
  return byId.get(id)?.type === 'relic';
}

// The three artifacts the Cache offers at a round: seeded by the run, never
// one the player already holds.
export function cacheOffer(seed, round, owned = []) {
  const rng = mulberry32(mixSeed(seed, 700000 + round));
  const pool = ARTIFACTS.filter(artifact => !owned.includes(artifact.id)).map(artifact => artifact.id);
  const offer = [];
  while (offer.length < CACHE_SIZE && pool.length) offer.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return offer;
}

// How many artifacts a board may carry by a round: one per Cache already opened.
export function artifactAllowance(round) {
  return CACHE_ROUNDS.filter(at => round >= at).length;
}

// Relics a player holds that change the next round's income and XP.
export function relicIncome(relics = []) {
  return relics.reduce((sum, id) => sum + (byId.get(id)?.income || 0), 0);
}
export function relicXp(relics = []) {
  return relics.reduce((sum, id) => sum + (byId.get(id)?.xp || 0), 0);
}

// The AI's artifacts for a round. Its own seeded draw, so the creatures it
// buys stay the same; it takes only artifacts that change a fight. It opens
// each Cache a round after you do, so the fight right after your pick is
// yours to enjoy; the boss carries all three. Measured with
// tools/balance-sim.mjs: on your schedule the AI took about 20 points off a
// careful player's expedition win rate.
const AI_CHOICES = ['bonesplitter', 'lightning-greaves', 'loxodon-warhammer', 'sword-of-fire-and-ice', 'skullclamp', 'arcane-signet', 'jeweled-lotus'];
export function opponentArtifactCount(round) {
  return Math.min(MAX_ARTIFACTS, round >= ECONOMY.roundsToWin ? artifactAllowance(round) : artifactAllowance(round - 1));
}
export function opponentArtifacts(seed, round) {
  const rng = mulberry32(mixSeed(seed, 900000 + round));
  const pool = [...AI_CHOICES];
  const picks = [];
  const count = opponentArtifactCount(round);
  while (picks.length < count && pool.length) picks.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
  return picks;
}
