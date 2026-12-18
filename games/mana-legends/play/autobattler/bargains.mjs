// Bargains (2.19): the expedition's risk-reward encounters. On rounds 2 and 5 a
// bargain is on offer before the fight: trade life for mana or experience, bet
// on the fight, or borrow mana against the next round. The run's seed picks
// which one, so a daily expedition offers everyone the same deals. Bargains
// change only the run's mana, life and experience, never a fight, so recorded
// boards and the server's fight check are untouched (no rules bump).
//
// Measured with tools/balance-sim.mjs --bargain (every bargain taken); see
// docs/OVERHAUL-TRACKER.md. Taking them all changes the planner's round 8 rate
// by a few points; the cost is that a run is more often ended by life.
import { mixSeed, mulberry32 } from './rng.mjs';

export const BARGAIN_ROUNDS = [2, 5];

// life: paid when taken. mana / xp: gained when taken.
// win: mana paid next round if this fight is won. loss: more life lost if it is lost.
// debt: mana taken from next round's pay.
export const BARGAINS = [
  { id: 'blood-price', name: 'Blood price', icon: '🩸', color: '#ff5d6c', life: 6, mana: 3,
    text: 'Pay 6 life now for 3 mana now.' },
  { id: 'dark-study', name: 'Forbidden study', icon: '📜', color: '#b98cff', life: 7, xp: 4,
    text: 'Pay 7 life now for 4 XP now.' },
  { id: 'all-in', name: 'All in', icon: '🎲', color: '#ffd166', win: 2, loss: 8,
    text: 'Win this fight for 2 more mana. Lose it and you lose 8 more life.' },
  { id: 'borrowed-mana', name: 'Borrowed mana', icon: '⏳', color: '#7fd4ff', mana: 6, debt: 6,
    text: 'Take 6 mana now. Next round pays 6 less.' },
];

const byId = new Map(BARGAINS.map(deal => [deal.id, deal]));
const SALT = 0x42415247; // 'BARG'

export function bargainById(id) {
  return byId.get(id) || null;
}

// The deal a run's seed puts on offer this round, or null.
export function bargainFor(seed, round) {
  if (!BARGAIN_ROUNDS.includes(round)) return null;
  const rng = mulberry32(mixSeed(seed >>> 0, SALT + round));
  return BARGAINS[Math.floor(rng() * BARGAINS.length)].id;
}

// Short icon-and-number line for a chip: "−4♥ +4◆".
export function bargainShort(deal) {
  if (!deal) return '';
  const parts = [];
  if (deal.life) parts.push('−' + deal.life + '♥');
  if (deal.mana) parts.push('+' + deal.mana + '◆');
  if (deal.xp) parts.push('+' + deal.xp + 'XP');
  if (deal.win) parts.push('W +' + deal.win + '◆');
  if (deal.loss) parts.push('L −' + deal.loss + '♥');
  if (deal.debt) parts.push('next −' + deal.debt + '◆');
  return parts.join(' ');
}
