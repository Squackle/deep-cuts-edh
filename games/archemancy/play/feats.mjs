// Feats: achievements earned across runs. Each one unlocks a reward for later runs: a new relic in campaign
// shops and packs (pool.mjs entries with `feat`), or an Omen (an opt-in run modifier, engine OMENS). Saved in the profile as profile.feats (ids).
// run = {mode, won, gauntlet (a 25-wave Gauntlet, not a mission or daily), frontier, wave, leaks, casts, fallen,
//        relics (held in this battle), dailyDays (days with a finished daily), onslaught, difficulty, health}. Missing fields never count.
export const FEATS = [
 { id: "devotee", name: "Daily Devotee", text: "Finish Daily Challenges on 3 different days.", relic: "cryptolith", test: r => (r.dailyDays || 0) >= 3 },
 { id: "spellslinger", name: "Spellslinger", text: "Cast 40 spells in one battle.", relic: "guttersnipe", test: r => (r.casts || 0) >= 40 },
 { id: "graveyard", name: "Graveyard Shift", text: "Lose 100 troops in one battle and still clear wave 15.", relic: "bloodartist", test: r => (r.fallen || 0) >= 100 && (r.wave || 0) >= 15 },
 { id: "untouched", name: "Untouched", text: "Win a 25-wave Gauntlet without a single enemy reaching the keep.", relic: "procession", test: r => !!(r.won && r.gauntlet && r.leaks === 0) },
 { id: "arsenal", name: "Full Arsenal", text: "Win a 25-wave Gauntlet holding 5 relics.", relic: "feastfamine", test: r => !!(r.won && r.gauntlet && (r.relics || 0) >= 5) },
 { id: "frontier", name: "Frontier Warden", text: "Reach wave 30 in Endless Frontier.", relic: "purphoros", test: r => !!(r.frontier && (r.wave || 0) >= 30) },
 { id: "stampede", name: "Stampede", text: "Win an Onslaught Gauntlet.", omen: "crossroads", test: r => !!(r.won && r.gauntlet && r.onslaught) },
 { id: "hardroad", name: "The Hard Road", text: "Win a 25-wave Gauntlet on Hard.", omen: "growth", test: r => !!(r.won && r.gauntlet && r.difficulty === "hard") },
 { id: "laststand", name: "Last Stand", text: "Win a 25-wave Gauntlet with 5 fortress or less left.", omen: "vortex", test: r => !!(r.won && r.gauntlet && r.health > 0 && r.health <= 5) }
];
// Omens are named after real Magic cards (unofficial fan content); tools/verify-cards.mjs checks them on Scryfall.
// Each active omen makes the battle harder and adds OMEN_BONUS to the Gauntlet Treasure payout (+1 per Endless Frontier payout).
export const OMEN_BONUS = .25;
export const OMEN_CARDS = {
 growth: { id: "growth", name: "Unnatural Growth", ci: "G", type: "Enchantment", has: "double the power and toughness", text: "Enemies have 25% more health." },
 crossroads: { id: "crossroads", name: "Concordant Crossroads", ci: "G", type: "Enchantment", has: "haste", text: "Enemies move 15% faster." },
 vortex: { id: "vortex", name: "Sulfuric Vortex", ci: "R", type: "Enchantment", has: "deals 2 damage to that player", text: "Your fortress starts with 5 less." }
};
// Omens the profile has unlocked, and the active ones it can actually use.
export const omensFor = p => (p.feats || []).map(k => BY_FEAT[k]?.omen).filter(Boolean);
export const activeOmens = p => (p.omens || []).filter(k => omensFor(p).includes(k));
export const sanitizeOmens = raw => Array.isArray(raw) ? [...new Set(raw.filter(k => typeof k === "string" && Object.hasOwn(OMEN_CARDS, k)))] : [];
// Gauntlet Treasure with n omens active (rounded up), and the Frontier payout step bonus.
export const omenGold = (gold, n) => n > 0 && gold > 0 ? Math.ceil(gold * (1 + OMEN_BONUS * n)) : gold;
export const BY_FEAT = Object.fromEntries(FEATS.map(f => [f.id, f]));
export const sanitize = raw => Array.isArray(raw) ? [...new Set(raw.filter(k => typeof k === "string" && Object.hasOwn(BY_FEAT, k)))] : [];
// Adds newly earned feats to the profile; returns them. The Proving Grounds never counts.
export function earn(p, run) {
 if (!run || run.mode === "sandbox") return [];
 const have = new Set(p.feats || []), fresh = FEATS.filter(f => !have.has(f.id) && f.test(run));
 if (fresh.length) p.feats = [...have, ...fresh.map(f => f.id)];
 return fresh;
}
// Relic ids the profile's feats have unlocked.
export const relicsFor = p => (p.feats || []).map(k => BY_FEAT[k]?.relic).filter(Boolean);
