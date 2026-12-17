// What a real run could hold by a given round. The server cannot replay a run, but it can
// refuse boards and summaries that no sequence of shop actions could produce. Every bound
// below is an upper bound on what the economy can pay, so a real board never fails it.
// It only reads numbers from game-data.mjs, the artifacts and the commanders, so it follows
// the economy when that is tuned; add any new source of mana or XP here too.

import { ARTIFACTS, artifactAllowance } from './artifacts.mjs';
import { COMMANDERS } from './commanders.mjs';
import { ECONOMY, cardById, copiesForStar, incomeFor, levelRow, poolMax, sellValue } from './roster.mjs';
import { TREASURE_CAP } from './simulate.mjs';
import { STREAK_CAP } from './economy.mjs';
import { MAX_PLANE_INCOME, minLevelCost } from './planes.mjs';

// A run is won by beating round 8, and a lost fight there ends it, so no run goes past
// roundsToWin today; 16 is the protocol ceiling both validators already used.
export const MAX_ROUND = 16;

export function maxRound() {
  return MAX_ROUND;
}

const RELICS = ARTIFACTS.filter(artifact => artifact.type === 'relic');
const MAX_COMMANDER_TREASURE = Math.max(0, ...COMMANDERS.map(commander => commander.passive?.maxTreasure || 0));

// The most a player could gain per round from relics, given how many Caches have opened.
function bestRelics(round, field) {
  return RELICS.map(relic => relic[field] || 0).sort((a, b) => b - a).slice(0, artifactAllowance(round)).reduce((sum, value) => sum + value, 0);
}

// Every point of mana a run could have earned by the shop phase of a round: winning every
// fight, holding the maximum interest, Treasure and commander mana, the best relics, the
// richest plane and the largest streak bonus.
export function manaBudgetFor(round) {
  let total = incomeFor(1) + ECONOMY.startBonus;
  for (let next = 2; next <= round; next += 1) {
    total += incomeFor(next) + ECONOMY.winBonus + ECONOMY.interestMax + TREASURE_CAP + MAX_COMMANDER_TREASURE + bestRelics(next - 1, 'income')
      + MAX_PLANE_INCOME + STREAK_CAP;
  }
  return total;
}

// XP a run earns for free by the shop phase of a round: a fixed amount per round plus the best XP relics.
function freeXpFor(round) {
  let xp = ECONOMY.startXp;
  for (let from = 1; from < round; from += 1) xp += ECONOMY.xpPerRound + bestRelics(from, 'xp');
  return xp;
}

// The cheapest Level up on any plane.
const LEVEL_COST = minLevelCost(ECONOMY.xpBuyCost);

// The level a run could reach by a round with its mana spent on XP.
export function maxLevelFor(round, mana = manaBudgetFor(round)) {
  const bought = Math.floor(mana / LEVEL_COST) * ECONOMY.xpBuyAmount;
  return levelRow(freeXpFor(round) + bought).level;
}

// Mana a run must have spent on XP to stand at a level by a round.
function xpCostFor(round, level) {
  const need = ECONOMY.levelUps.find(row => row.level === level)?.xp ?? 0;
  const missing = Math.max(0, need - freeXpFor(round));
  return Math.ceil(missing / ECONOMY.xpBuyAmount) * LEVEL_COST;
}

// units: [{ cardId, star }]. Returns an error string, or '' when the roster could exist.
export function rosterProblem(units, round, level) {
  const copies = new Map();
  let price = 0;
  for (const unit of units) {
    const card = cardById(unit.cardId);
    copies.set(card.id, (copies.get(card.id) || 0) + copiesForStar(unit.star));
    price += sellValue(card, unit.star);
  }
  for (const [id, count] of copies) {
    if (count > poolMax(cardById(id))) return cardById(id).name + ' appears more often than the shop pool allows.';
  }
  if (level !== undefined && xpCostFor(round, level) > manaBudgetFor(round)) return 'That level is not reachable by round ' + round + '.';
  if (price + (level === undefined ? 0 : xpCostFor(round, level)) > manaBudgetFor(round)) return 'That board costs more mana than a run can earn by round ' + round + '.';
  return '';
}
