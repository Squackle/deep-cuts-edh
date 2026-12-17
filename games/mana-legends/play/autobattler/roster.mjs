import game from './game-data.mjs';

export const RULES_VERSION = game.rulesVersion;
export const BALANCE = game.balance;
export const ECONOMY = game.economy;
// Start at the center and alternate left and right, preserving mirror symmetry.
export const CENTER_OUT = Array.from({ length: ECONOMY.cols }, (_, i) =>
  Math.floor((ECONOMY.cols - 1) / 2) + (i % 2 ? (i + 1) / 2 : -i / 2));
export const TRAIT_TABLE = game.traits;
export const UNITS = game.units;
export const COLORS = ['W', 'U', 'B', 'R', 'G'];
const byId = new Map(UNITS.map(card => [card.id, card]));
const ROW_NAMES = ['front', 'middle', 'back'];

export function cardById(id) {
  const card = byId.get(id);
  if (!card) throw new Error('Unknown creature: ' + id);
  return card;
}

export function levelRow(xp) {
  let row = ECONOMY.levelUps[0];
  for (const entry of ECONOMY.levelUps) if (xp >= entry.xp) row = entry;
  return row;
}

export function capFor(level) {
  return (ECONOMY.levelUps.find(entry => entry.level === level) || ECONOMY.levelUps.at(-1)).cap;
}

export function incomeFor(round) {
  return ECONOMY.incomeBase + ECONOMY.incomePerRound * round;
}

// One mana for every full interestStep held when the round ends, up to interestMax.
export function interestFor(mana) {
  return Math.min(ECONOMY.interestMax, Math.floor(Math.max(0, mana) / ECONOMY.interestStep));
}

export const MAX_LEVEL = ECONOMY.levelUps.at(-1).level;

// XP progress inside the current level: { have, need } or null at the top level.
export function xpProgress(xp) {
  const row = levelRow(xp);
  const next = ECONOMY.levelUps.find(entry => entry.level === row.level + 1);
  return next ? { have: xp - row.xp, need: next.xp - row.xp, level: row.level } : null;
}

export function shopOdds(level) {
  return ECONOMY.shopOdds[String(level)] || ECONOMY.shopOdds['7'];
}

export function poolMax(card) {
  return ECONOMY.poolSize[String(card.cost)];
}

export function clampInterval(interval) {
  return Math.min(BALANCE.maxInterval, Math.max(BALANCE.minInterval, interval));
}

export function baseStats(card, star) {
  const scale = BALANCE.starScale[star - 1];
  // A creature printed 0/0 that enters with +1/+1 counters (Walking Ballista) fights at its counters.
  const power = card.power + (card.counters || 0), toughness = card.toughness + (card.counters || 0);
  // A few creatures fight above or below their cost on printed stats alone;
  // their tune scales health and attack (the printed card stays as it is).
  const tune = card.tune || {};
  const hp = Math.max(1, Math.round(toughness * BALANCE.hpPerToughness * scale * (tune.hp ?? 1)));
  const atk = Math.max(0, Math.round(power * BALANCE.atkPerPower * scale * (tune.atk ?? 1)));
  let interval = Math.round(BALANCE.baseInterval + (toughness - power) * BALANCE.intervalWeight);
  if (card.keywords.includes('haste')) interval -= 1;
  interval = clampInterval(interval);
  const nextAttack = card.keywords.includes('first_strike') ? 0 : card.keywords.includes('haste') ? 1 : 2;
  return { hp, atk, interval, nextAttack, star };
}

export function subtypes(typeLine) {
  return (typeLine.split('—')[1] || '').split(/\s+/).filter(Boolean);
}

export function rowName(row) {
  return ROW_NAMES[row] || 'row';
}

export function hasAbility(card) {
  return !!card.ability && card.ability.kind && card.ability.kind !== 'none';
}

export function intent(card) {
  const kind = card.ability?.kind;
  if (card.keywords.includes('flying') || card.keywords.includes('unblockable')) return { icon: '✈', label: 'Hits the backline' };
  if (kind === 'enter_stun' || kind === 'stun_fliers') return { icon: '⌛', label: 'Removes a creature for a moment' };
  if (kind === 'counter' || kind === 'tax') return { icon: '⌛', label: 'Holds back enemy spells' };
  if (kind === 'enter_slay') return { icon: '☠', label: 'Hunts the biggest threat' };
  if (kind === 'spawn_on_cast' || kind === 'foe_death_token' || kind === 'death_split' || kind === 'regrowth') return { icon: '✦', label: 'Adds creatures mid-fight' };
  if (kind === 'treasure_death') return { icon: '◆', label: 'Pays mana when it dies' };
  if (card.keywords.includes('deathtouch')) return { icon: '☠', label: 'Deathtouch executes' };
  if (card.keywords.includes('lifelink') || kind === 'enter_heal' || kind === 'enter_drain') return { icon: '♥', label: 'Restores life' };
  if (card.keywords.includes('first_strike')) return { icon: '⚡', label: 'Strikes first' };
  if (kind === 'enter_ping' || kind === 'attack_ping' || kind === 'on_death_ping') return { icon: '☄', label: 'Deals extra damage' };
  if (kind === 'enter_shield' || card.keywords.includes('protection') || card.keywords.includes('vigilance')) return { icon: '⛨', label: 'Raises a shield' };
  return { icon: '⚔', label: 'Attacks the front line' };
}

export function copiesForStar(star) {
  return 3 ** (star - 1);
}

export function sellValue(card, star) {
  return card.cost * copiesForStar(star);
}
