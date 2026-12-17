// Planes: each expedition takes place on one plane of the Multiverse, rolled
// from the run's seed. A plane bends one rule for the whole run. The twists
// are this game's own; only the plane names come from Magic.
//
// Pure data and pure functions. simulate() reads the combat twists from a
// board's `plane` field, so a replay of the same boards and seed gives the same
// fight on the client and on the server. Economy twists never reach simulate().
// No imports from economy.mjs or simulate.mjs, so both can import this module.

import { mixSeed, mulberry32 } from './rng.mjs';

// Each plane names exactly one twist:
//   reroll     the shop's reroll cost
//   levelCost  the mana one Level up costs
//   income     extra mana at the start of every round after the first
//   revive     the first of each side's creatures to die returns with this share of its life
//   devotion   attack bonus for creatures that share a color with their commander
//   bossLife   life bonus for a side facing the round 8 boss
export const PLANES = [
  { id: 'ravnica', name: 'Ravnica', title: 'Market Districts', icon: '◈', colors: ['W', 'U', 'B', 'R', 'G'], reroll: 1,
    rule: 'Rerolls cost 1 mana.' },
  { id: 'innistrad', name: 'Innistrad', title: 'Restless Dead', icon: '☾', colors: ['B'], revive: 0.5,
    rule: 'In every fight, the first creature to die on each side returns with half its life.' },
  { id: 'zendikar', name: 'Zendikar', title: 'Landfall', icon: '⛰', colors: ['G', 'R'], income: 1,
    rule: '+1 mana every round. From round 7, rivals field one more 2★ creature.' },
  { id: 'kamigawa', name: 'Kamigawa', title: 'Neon Streets', icon: '⛩', colors: ['U', 'W'], levelCost: 3,
    rule: 'Level up costs 3 mana instead of 4.' },
  { id: 'theros', name: 'Theros', title: 'Devotion', icon: '☀', colors: ['W', 'U'], devotion: 0.1,
    rule: 'Creatures that share a color with their commander get +10% attack. Rivals too.' },
  { id: 'dominaria', name: 'Dominaria', title: "Heroes' Legacy", icon: '⚜', colors: ['W', 'R'], bossLife: 0.15,
    rule: 'Against the round 8 boss, your creatures get +15% life.' },
];

const BY_ID = new Map(PLANES.map(plane => [plane.id, plane]));
// A salt no other stream of the run uses (shops use round*10000+rolls,
// combat 400000+round, the AI 800000+round, caches their own).
const PLANE_SALT = 0x504c414e; // 'PLAN'

export function isPlane(id) {
  return typeof id === 'string' && BY_ID.has(id);
}
export function planeById(id) {
  return isPlane(id) ? BY_ID.get(id) : null;
}

// The plane a run on this seed visits. Same seed, same plane, everywhere.
export function planeFor(seed) {
  const rng = mulberry32(mixSeed((seed >>> 0) || 1, PLANE_SALT));
  return PLANES[Math.floor(rng() * PLANES.length)].id;
}

// ----- economy twists -----
export function planeRerollCost(id, base) {
  const plane = planeById(id);
  return Number.isInteger(plane?.reroll) ? plane.reroll : base;
}
export function planeLevelCost(id, base) {
  const plane = planeById(id);
  return Number.isInteger(plane?.levelCost) ? plane.levelCost : base;
}
export function planeIncome(id) {
  return planeById(id)?.income || 0;
}
// The AI's board is capped by its level, not its mana, so extra mana would
// buy it nothing. On a plane that pays more, its rivals upgrade one more
// creature to 2 stars from round 5 instead.
export const RIVAL_STAR_ROUND = 7;
export function planeRivalStars(id, round) {
  return planeIncome(id) && round >= RIVAL_STAR_ROUND ? 1 : 0;
}

// The cheapest any plane makes these, for validators that bound what a run can do.
export function minRerollCost(base) {
  return Math.min(base, ...PLANES.map(plane => plane.reroll ?? base));
}
export function minLevelCost(base) {
  return Math.min(base, ...PLANES.map(plane => plane.levelCost ?? base));
}
export const MAX_PLANE_INCOME = Math.max(0, ...PLANES.map(plane => plane.income || 0));

// ----- combat twists (read by simulate) -----
// Multipliers for one creature at the start of a fight. `commanderColors` are
// its own side's commander colors; `facingBoss` is true when the other board is the boss.
export function planeStats(id, card, commanderColors = [], facingBoss = false) {
  const plane = planeById(id);
  let atk = 1, hp = 1;
  if (!plane) return { atk, hp };
  if (plane.devotion && card.colors.some(color => commanderColors.includes(color))) atk += plane.devotion;
  if (plane.bossLife && facingBoss) hp += plane.bossLife;
  return { atk, hp };
}
export function planeRevive(id) {
  return planeById(id)?.revive || 0;
}

// One line for the HUD, the run start and the menu: "Innistrad · Restless Dead".
export function planeLabel(id) {
  const plane = planeById(id);
  return plane ? plane.name + ' · ' + plane.title : '';
}
