// v1.9 Color Affinities (owner-recommended depth system, Nov 30 2026). GRAFTBOUND's own rule, not a Magic rule:
// each grafted creature counts once for every colored mana symbol color in its real printed mana cost.
// Two of a color wakes its affinity; four empowers it. Colorless and land-only costs count for nothing.
export const AFFINITY_TIERS = [2, 4];
export const AFFINITIES = Object.freeze({
  W: { id: 'W', name: 'Sanctuary', color: 'White', game: 'radiant', glyph: '☀', tiers: [
    { at: 2, text: 'Start every battle with 2 shield.', bonus: { shield: 2 } },
    { at: 4, text: 'Start every battle with 4 shield.', bonus: { shield: 4 } } ] },
  U: { id: 'U', name: 'Insight', color: 'Blue', game: 'tide', glyph: '💧', tiers: [
    { at: 2, text: '+1 maximum mana.', bonus: { maxMana: 1 } },
    { at: 4, text: '+1 maximum mana and +1 mana every turn.', bonus: { maxMana: 1, manaRegen: 1 } } ] },
  B: { id: 'B', name: 'Spite', color: 'Black', game: 'umbral', glyph: '☠', tiers: [
    { at: 2, text: 'Foes that strike you in melee take 1 damage (Spines 1).', bonus: { spines: 1 } },
    { at: 4, text: 'Foes that strike you in melee take 2 damage (Spines 2).', bonus: { spines: 2 } } ] },
  R: { id: 'R', name: 'Fury', color: 'Red', game: 'ember', glyph: '🔥', tiers: [
    { at: 2, text: '+1 power.', bonus: { power: 1 } },
    { at: 4, text: '+2 power.', bonus: { power: 2 } } ] },
  G: { id: 'G', name: 'Growth', color: 'Green', game: 'verdant', glyph: '🌿', tiers: [
    { at: 2, text: '+3 maximum health.', bonus: { maxHealth: 3 } },
    { at: 4, text: '+5 maximum health and +1 movement.', bonus: { maxHealth: 5, move: 1 } } ] },
});
export const AFFINITY_ORDER = ['W', 'U', 'B', 'R', 'G'];
