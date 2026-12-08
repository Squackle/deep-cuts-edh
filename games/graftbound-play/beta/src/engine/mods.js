// v1.12 Replay hooks: run modifiers shared by the Daily Graft (and later Depth and Keepsakes).
// Pure + DOM-free. A run with no daily/depth/keepsake gets ZERO modifiers, so normal adventures and
// Ranked Expedition replays behave exactly as before.
import { hashSeed } from '../core/rng.js';
import { HEROES } from '../data/heroes.js';

/** Daily twists: one per day, the same for everyone. Each is a small, readable rule change. */
export const TWISTS = {
  thickHide: { name: 'Thick Hides',     text: 'Every foe has +1 health.',                               mods: { enemyHp: 1 } },
  feral:     { name: 'Feral Wilds',     text: 'Every foe has +1 power.',                                mods: { enemyPower: 1 } },
  pauper:    { name: 'Pauper’s Pack', text: 'Boosters never contain Rare or Mythic cards.',        mods: { noRares: true } },
  mending:   { name: 'Mending Moss',    text: 'Recover 75% of missing health after each battle (not 50%).', mods: { recovery: 0.75 } },
  wideSeams: { name: 'Wide Seams',      text: 'Hold one extra graft in every act.',                      mods: { graftCap: 1 } },
  glassInk:  { name: 'Glass Ink',       text: '+1 power, but 2 less Maximum Health.',                    mods: { power: 1, maxHealth: -2 } },
  restless:  { name: 'Restless World',  text: 'World Threat starts one level higher.',                   mods: { threat: 1 } },
};
const TWIST_ORDER = ['thickHide', 'mending', 'feral', 'wideSeams', 'restless', 'glassInk', 'pauper'];

/** Daily gifts: one real card you begin with. Only simple, always-castable commons/uncommons and gear from the pool. */
export const DAILY_GIFTS = [
  'mtg:shock', 'mtg:giant-growth', 'mtg:healing-salve', 'mtg:frost-breath', 'mtg:disfigure', 'mtg:raise-the-alarm',
  'mtg:bonesplitter', 'mtg:snakeskin-veil', 'mtg:lightning-strike', 'mtg:feat-of-resistance', 'mtg:last-gasp',
  'mtg:accorder-s-shield', 'mtg:titanic-growth', 'mtg:brute-force', 'mtg:vulshok-morningstar',
];

const DAY_MS = 86400000;
/** UTC calendar date 'YYYY-MM-DD' so every player shares the same daily. */
export function dailyDate(now = Date.now()) { return new Date(now).toISOString().slice(0, 10); }
export function dayNumber(date) { return Math.floor(Date.parse(date + 'T00:00:00Z') / DAY_MS); }
export function prevDate(date) { return dailyDate(Date.parse(date + 'T00:00:00Z') - DAY_MS); }

/** Everything that defines one day's Daily Graft. Deterministic from the date alone. */
export function dailySetup(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(dayNumber(date))) throw new Error('Bad daily date');
  const n = dayNumber(date), h = hashSeed('graftbound-daily:' + date);
  return {
    date, seed: h,
    twist: TWIST_ORDER[((n % TWIST_ORDER.length) + TWIST_ORDER.length) % TWIST_ORDER.length],
    // Gift steps by 4 (coprime with the 15 gifts) so neighbouring days never repeat a card.
    gift: DAILY_GIFTS[(((n * 4) % DAILY_GIFTS.length) + DAILY_GIFTS.length) % DAILY_GIFTS.length],
  };
}

/** v1.13 Depth: an opt-in ladder after your first win. Each level keeps every rule above it. */
export const DEPTHS = [
  { name: 'Thick Hides',      text: 'Every foe has +1 health.',                                   mods: { enemyHp: 1 } },
  { name: 'Shallow Mending',  text: 'Recover only 35% of missing health after a battle.',         mods: { recovery: 0.35 } },
  { name: 'Alpha Instinct',   text: 'Elite and boss foes have +1 power.',                         mods: { elitePower: 1 } },
  { name: 'Thin Page',        text: '1 less Maximum Health.',                                     mods: { maxHealth: -1 } },
  { name: 'Restless World',   text: 'World Threat starts one level higher.',                      mods: { threat: 1 } },
  { name: 'Tight Seams',      text: 'Hold one fewer graft in every act.',                         mods: { graftCap: -1 } },
  { name: 'Thicker Hides',    text: 'Every foe has another +1 health.',                           mods: { enemyHp: 1 } },
  { name: 'Ancient Guardians', text: 'Bosses have +4 health.',                                    mods: { bossHp: 4 } },
  { name: 'Feral Depths',     text: 'Every foe has +1 power.',                                    mods: { enemyPower: 1 } },
  { name: 'Scant Mending',    text: 'Recover only 25% of missing health after a battle.',         mods: { recovery: 0.25 } },
];
export const MAX_DEPTH = DEPTHS.length;
export const clampDepth = d => Math.max(0, Math.min(MAX_DEPTH, Math.floor(Number(d) || 0)));

/** v1.14 Keepsakes: one small starting perk per normal adventure, each unlocked by an achievement. */
export const KEEPSAKES = {
  sparePage:  { name: 'Spare Page',  text: '+1 Maximum Health.',                                   unlock: 'first_blood', mods: { maxHealth: 1 } },
  inkwell:    { name: 'Inkwell',     text: 'Begin with a random real spell already inscribed.',    unlock: 'pure_magic',  spell: true },
  whetstone:  { name: 'Whetstone',   text: 'Begin carrying the real Bonesplitter gear.',           unlock: 'alpha_down',  gear: 'mtg:bonesplitter' },
  extraSeam:  { name: 'Extra Seam',  text: 'Hold one extra graft in every act.',                   unlock: 'chimera',     mods: { graftCap: 1 } },
  mossBed:    { name: 'Moss Bed',    text: 'Recover 15% more missing health after each battle.',   unlock: 'daily_first', mods: { recoveryBonus: 0.15 } },
  deepInk:    { name: 'Deep Ink',    text: '+1 power.',                                            unlock: 'depth_1',     mods: { power: 1 } },
};
export const keepsakeUnlocked = (meta, id) => !!(KEEPSAKES[id] && meta?.achievements?.[KEEPSAKES[id].unlock]);
/** Inkwell's spell: one of the simple gift spells, chosen by the run seed. */
export function inkwellSpell(seed) { const spells = DAILY_GIFTS.filter(id => !GIFT_GEAR.has(id)); return spells[(seed >>> 0) % spells.length]; }
const GIFT_GEAR = new Set(['mtg:bonesplitter', 'mtg:accorder-s-shield', 'mtg:vulshok-morningstar']);

const ZERO = Object.freeze({ enemyHp: 0, enemyPower: 0, elitePower: 0, bossHp: 0, recovery: null, recoveryBonus: 0, maxHealth: 0, power: 0, graftCap: 0, threat: 0, noRares: false, maxMana: 0, battleShield: 0 });
function add(into, m) {
  for (const [k, v] of Object.entries(m || {})) {
    if (k === 'recovery') into.recovery = into.recovery == null ? v : Math.min(into.recovery, v);
    else if (k === 'noRares') into.noRares = into.noRares || !!v;
    else into[k] += v;
  }
  return into;
}
/** All active modifiers for a run, summed. Ranked runs never carry modifiers. */
export function runMods(run) {
  const out = { ...ZERO };
  if (!run || run.ranked) return out;
  if (run.twist && TWISTS[run.twist]) add(out, TWISTS[run.twist].mods);
  for (let i = 0; i < clampDepth(run.depth); i++) add(out, DEPTHS[i].mods);
  if (run.keepsake && KEEPSAKES[run.keepsake]) add(out, KEEPSAKES[run.keepsake].mods);
  // v1.15 starting hero (the Blank has none, so Blank runs are unchanged).
  if (run.hero && Object.hasOwn(HEROES, run.hero)) add(out, HEROES[run.hero].mods);
  return out;
}
export const hasMods = run => !!(run && !run.ranked && (run.twist || run.depth || run.keepsake || (run.hero && run.hero !== 'blank')));
