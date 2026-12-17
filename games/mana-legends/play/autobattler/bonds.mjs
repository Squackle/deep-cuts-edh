// One identity for the entire field. Order and duplicate colors never break a
// tie. Only drafted units contribute. The simulator, preview and guide share
// these values, including the numbers in the descriptions.
import { COLORS, cardById } from './roster.mjs';

const formulas = {
  ward: n => 'Everyone starts with ' + n + ' extra shield.',
  delay: n => 'The strongest enemy is stunned for the first ' + n + ' beats.',
  drain: n => 'Attacks restore ' + n + '% of life damage dealt.',
  haste: n => 'Attack intervals shrink by ' + n + ' beat.',
  grow: n => 'Everyone starts with ' + n + '% more life.',
  power: n => 'Everyone gains ' + n + '% attack.',
  execute: n => 'Hits finish enemies at ' + n + '% life or less.',
  frost: n => 'Each ally’s first attack stuns for ' + n + ' beats.',
  rally: n => 'Each fallen ally gives survivors +' + n + ' attack.',
  mend: n => 'Each fallen ally heals all survivors for ' + n + ' life.',
  echo: n => 'The first three allied casts each launch a ' + n + ' damage bolt at the weakest enemy.',
  thorn: n => 'Each ally’s first attack deals ' + n + ' extra damage.',
  study: n => 'Repeating abilities have ' + n + '% shorter cooldowns.',
  shelter: n => 'Front-row allies start with ' + n + ' extra shield.',
  hunt: n => 'Each ally gains +' + n + ' attack after its first strike.',
};
// Named for Magic's color groups: the mono colors, the ten two-color guilds,
// the five shards and five wedges, the four-color Nephilim and five-color.
const entries = [
  ['W', 'Mono-White', { ward: 24 }],
  ['U', 'Mono-Blue', { delay: 10, study: 10 }],
  ['B', 'Mono-Black', { drain: 15, execute: 18 }],
  ['R', 'Mono-Red', { thorn: 12, haste: 1 }],
  ['G', 'Mono-Green', { grow: 18 }],
  ['WU', 'Azorius', { ward: 9, delay: 6 }],
  ['WB', 'Orzhov', { drain: 12, mend: 14 }],
  ['WR', 'Boros', { shelter: 16, thorn: 8 }],
  ['WG', 'Selesnya', { ward: 10, grow: 8 }],
  ['UB', 'Dimir', { delay: 6, execute: 15 }],
  ['UR', 'Izzet', { study: 10, echo: 16 }],
  ['UG', 'Simic', { grow: 7, hunt: 2 }],
  ['BR', 'Rakdos', { thorn: 7, rally: 2 }],
  ['BG', 'Golgari', { grow: 6, mend: 16 }],
  ['RG', 'Gruul', { power: 9, hunt: 2 }],
  ['WUB', 'Esper', { frost: 3, drain: 9 }],
  ['WUR', 'Jeskai', { ward: 8, echo: 13 }],
  ['WUG', 'Bant', { shelter: 16, grow: 7, study: 8 }],
  ['WBR', 'Mardu', { thorn: 6, mend: 10, rally: 1 }],
  ['WBG', 'Abzan', { ward: 7, mend: 13 }],
  ['WRG', 'Naya', { shelter: 14, power: 9 }],
  ['UBR', 'Grixis', { echo: 12, execute: 12 }],
  ['UBG', 'Sultai', { study: 10, drain: 9, grow: 6 }],
  ['URG', 'Temur', { frost: 3, power: 8 }],
  ['BRG', 'Jund', { grow: 6, rally: 2 }],
  ['WUBR', 'Yore-Tiller', { ward: 6, echo: 10, drain: 6 }],
  ['WUBG', 'Witch-Maw', { frost: 2, mend: 9, grow: 5 }],
  ['WURG', 'Ink-Treader', { shelter: 12, study: 8, hunt: 1 }],
  ['WBRG', 'Dune-Brood', { ward: 6, power: 6, rally: 1 }],
  ['UBRG', 'Glint-Eye', { delay: 4, execute: 10, hunt: 1 }],
  ['WUBRG', 'Five-Color', { ward: 5, study: 5, drain: 5, power: 5, grow: 5 }],
];

export const BONDS = entries.map(([key, name, effects]) => ({
  key, name, effects, text: Object.entries(effects).map(([id, n]) => formulas[id](n)).join(' '),
}));
const byKey = new Map(BONDS.map(bond => [bond.key, bond]));

export function formation(units) {
  const colors = new Set();
  let stars = 0;
  for (const unit of units) {
    for (const color of cardById(unit.cardId).colors) colors.add(color);
    stars += unit.star || 1;
  }
  const key = COLORS.filter(color => colors.has(color)).join('');
  return { key, stars, bond: byKey.get(key) || null, active: stars >= 2 && !!key };
}

// Static bonuses apply after normal color tiers. Triggered effects are handled
// by simulate so they appear in the deterministic event stream.
export function bondStats(stats, effects, row) {
  const hp = Math.round(stats.hp * (1 + (effects.grow || 0) / 100));
  return {
    ...stats, hp, maxHp: hp,
    atk: Math.round(stats.atk * (1 + (effects.power || 0) / 100)),
    shield: stats.shield + (effects.ward || 0) + (row === 0 ? effects.shelter || 0 : 0),
    interval: Math.max(3, stats.interval - (effects.haste || 0)),
  };
}
