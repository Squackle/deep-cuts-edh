import { extraColors } from './commanders.mjs';
import { COLORS, TRAIT_TABLE, cardById, hasAbility } from './roster.mjs';

export function countColors(units) {
  const counts = Object.fromEntries(COLORS.map(color => [color, 0]));
  for (const unit of units) {
    for (const color of cardById(unit.cardId).colors) counts[color] += unit.star || 1;
  }
  return counts;
}

// Highest met threshold only. Multicolor units add their stars to each of their colors.
// extra adds to a color's count (a commander passive), e.g. { R: 1 }.
export function activeTraits(units, extra = {}) {
  const counts = countColors(units);
  for (const color of COLORS) counts[color] += extra?.[color] || 0;
  return COLORS.map(color => {
    const table = TRAIT_TABLE[color];
    const count = counts[color] || 0;
    let best = null;
    let tier = 0;
    table.thresholds.forEach((row, index) => {
      if (count >= row.count) {
        best = row;
        tier = index + 1;
      }
    });
    return {
      color,
      name: table.name,
      flavor: table.flavor,
      count,
      tier,
      label: best ? best.label : 'Inactive',
      shield: best?.shield || 0,
      abilityHaste: best?.abilityHaste || 0,
      lifesteal: best?.lifesteal || 0,
      execute: best?.execute || 0,
      attackSpeed: best?.attackSpeed || 0,
      damage: best?.damage || 0,
      health: best?.health || 0,
    };
  });
}

export function bonusFrom(traits) {
  const bonus = { shield: 0, abilityHaste: 0, lifesteal: 0, execute: 0, attackSpeed: 0, damage: 0, health: 0 };
  for (const trait of traits) {
    for (const key of Object.keys(bonus)) bonus[key] = Math.max(bonus[key], trait[key] || 0);
  }
  return bonus;
}

export function applyBonus(stats, bonus, card) {
  const hp = Math.max(1, Math.round(stats.hp * (1 + (bonus.health || 0))));
  const atk = Math.max(0, Math.round(stats.atk * (1 + (bonus.damage || 0))));
  let interval = stats.interval;
  if (bonus.attackSpeed) interval = Math.max(3, Math.round(interval * (1 - bonus.attackSpeed)));
  if (hasAbility(card) && bonus.abilityHaste) interval = Math.max(3, Math.round(interval * (1 - bonus.abilityHaste)));
  return { ...stats, hp, maxHp: hp, atk, interval, shield: bonus.shield || 0 };
}

export function traitLine(trait) {
  if (!trait.tier) return trait.name + ' ' + trait.count + ': inactive.';
  return trait.name + ' ' + trait.count + ': ' + trait.label + '.';
}

// Include the commander's virtual pips everywhere the battle tiers are shown.
export function teamTraits(units, commander) {
  return activeTraits(units, extraColors(commander, countColors(units)));
}
