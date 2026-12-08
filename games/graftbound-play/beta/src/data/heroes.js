// v1.15 Starting heroes. Pure data + DOM-free helpers.
// Each hero is a Blank that woke up already carrying one real Magic creature graft, a small real-card kit,
// one signature rule and one weakness. All named cards were checked on Scryfall (name, cost, colors, P/T, text)
// and are already in the GRAFTBOUND real-card pool. The Blank stays exactly as before.
// Ranked Expeditions and the Daily Graft always use the Blank, so they stay the same for every player.

/** Display order on the hero select screen (also the unlock order a new player usually meets). */
export const HERO_ORDER = ['blank', 'kindled', 'warden', 'gloam', 'mossborn', 'inkwitch'];
export const DEFAULT_HERO = 'blank';

/**
 * mods use the same keys as engine/mods.js (power, maxHealth, graftCap, maxMana, battleShield, recoveryBonus).
 * graft: a real creature already grafted at the start (it uses a graft slot, so heroes with one get +1 slot).
 * kit: real spells (inscribed) and gear (carried) at the start.
 * skinTone: a fixed SKIN_PALETTES index so the hero always looks the same (null = from the run seed).
 */
export const HEROES = {
  blank: {
    name: 'The Blank', epithet: 'Living parchment', mana: 'C', colorName: 'Colorless', difficulty: 1,
    line: 'The classic start: no kit and no weakness. Graft anything.',
    flavor: 'A 1/1 scrap of living parchment. No claws. No wings. No name.',
    graft: null, kit: [], mods: {}, skinTone: null,
    signature: { name: 'Blank Slate', text: 'No starting graft, so every slot is yours to fill.' },
    weakness: null, unlock: null,
  },
  kindled: {
    name: 'The Kindled', epithet: 'Ember-born', mana: 'R', colorName: 'Red', difficulty: 2,
    line: 'Hits hard and moves fast from turn one, but starts fragile.',
    flavor: 'It woke in the ash of a goblin camp, already running.',
    graft: 'mtg:raging-goblin', kit: ['mtg:shock'], mods: { power: 1, maxHealth: -3, graftCap: 1 }, skinTone: 3,
    signature: { name: 'Ember Heart', text: '+1 power.' },
    weakness: { name: 'Thin Hide', text: '3 less Maximum Health.' },
    unlock: { kind: 'runs', need: 1, text: 'Finish 1 adventure, win or lose.' },
  },
  warden: {
    name: 'The Warden', epithet: 'Dawn-sworn', mana: 'W', colorName: 'White', difficulty: 1,
    line: 'Starts every battle behind a shield, but hits softly.',
    flavor: 'A chapel bell rang once, and the page stood up to guard it.',
    graft: 'mtg:daybreak-chaplain', kit: ['mtg:accorder-s-shield'], mods: { battleShield: 2, power: -1, graftCap: 1 }, skinTone: 0,
    signature: { name: 'Morning Ward', text: 'Begin every battle with 2 Shield.' },
    weakness: { name: 'Gentle Hands', text: '1 less power.' },
    unlock: { kind: 'battles', need: 8, text: 'Win 8 battles across all adventures.' },
  },
  gloam: {
    name: 'The Gloam', epithet: 'Rat-king’s page', mana: 'B', colorName: 'Black', difficulty: 2,
    line: 'Kills anything it touches and drinks deep after a win, but bleeds.',
    flavor: 'It learned from the rats: one bite is enough.',
    graft: 'mtg:typhoid-rats', kit: ['mtg:disfigure'], mods: { recoveryBonus: 0.2, maxHealth: -2, graftCap: 1 }, skinTone: 6,
    signature: { name: 'Blood Feast', text: 'Recover 20% more missing health after each battle.' },
    weakness: { name: 'Pale Page', text: '2 less Maximum Health.' },
    unlock: { kind: 'achievement', id: 'alpha_down', need: 1, text: 'Defeat an Elite Lair (Gloam Breaker).' },
  },
  mossborn: {
    name: 'The Mossborn', epithet: 'Grove-grown', mana: 'G', colorName: 'Green', difficulty: 1,
    line: 'Grows the biggest body with an extra graft slot, but has less mana.',
    flavor: 'Bears slept on it all winter. In spring, it got up.',
    graft: 'mtg:grizzly-bears', kit: ['mtg:giant-growth'], mods: { graftCap: 2, maxMana: -1 }, skinTone: 5,
    signature: { name: 'Deep Roots', text: 'Hold one extra graft in every act.' },
    weakness: { name: 'Slow Sap', text: '1 less maximum mana.' },
    unlock: { kind: 'achievement', id: 'thornmother', need: 1, text: 'Defeat the Act I guardian (Nemata or Arasta).' },
  },
  inkwitch: {
    name: 'The Inkwitch', epithet: 'Margin-scribe', mana: 'U', colorName: 'Blue', difficulty: 3,
    line: 'Starts with two spells and extra mana, but holds fewer grafts.',
    flavor: 'It reads the spells written on its own skin.',
    graft: 'mtg:fugitive-wizard', kit: ['mtg:opt', 'mtg:frost-breath'], mods: { maxMana: 1, graftCap: 0 }, skinTone: 1,
    signature: { name: 'Wellspring', text: '+1 maximum mana.' },
    weakness: { name: 'Crowded Margins', text: 'Its starting graft uses a slot: one fewer free graft.' },
    unlock: { kind: 'spells', need: 30, text: 'Cast 30 spells across all adventures.' },
  },
};

export const isHero = id => typeof id === 'string' && Object.hasOwn(HEROES, id);
export const heroOf = run => (run && isHero(run.hero) ? run.hero : DEFAULT_HERO);

/** How far a player is toward unlocking a hero. Counts only ever go up, so unlocks never undo themselves. */
export function heroUnlockProgress(meta, id) {
  const h = HEROES[id]; if (!h) return { unlocked: false, have: 0, need: 1, text: '' };
  const u = h.unlock; if (!u) return { unlocked: true, have: 1, need: 1, text: '' };
  const s = meta?.stats || {};
  const have = u.kind === 'runs' ? s.runs || 0 : u.kind === 'battles' ? s.battlesWon || 0 : u.kind === 'spells' ? s.spellsCast || 0
    : u.kind === 'achievement' ? (meta?.achievements?.[u.id] ? 1 : 0) : 0;
  return { unlocked: have >= u.need, have: Math.min(have, u.need), need: u.need, text: u.text };
}
export const heroUnlocked = (meta, id) => heroUnlockProgress(meta, id).unlocked;
export const unlockedHeroes = meta => HERO_ORDER.filter(id => heroUnlocked(meta, id));
