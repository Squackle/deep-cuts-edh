// Permanent, between-run progression: statistics, achievements, unlocks, settings. Never auto-resets.
import { HERO_ORDER, heroUnlocked, isHero, DEFAULT_HERO } from '../data/heroes.js';
export const META_VERSION = 7;
export const DEFAULT_SETTINGS = { sound: true, music: true, graphics: 'auto', animSpeed: 'cinematic', cardMotion: 'auto', autoEnd: true, ambient: true };
export function newMeta() {
  return {
    v: META_VERSION, tutorialDone: false, introSeen: false, hints: {}, seen: {}, achievements: {}, unlocks: {},
    stats: { runs: 0, wins: 0, losses: 0, battlesWon: 0, cardsAbsorbed: 0, spellsCast: 0, kills: 0, bestDepth: 0, bestAct: 0, highestPower: 1, highestToughness: 1 },
    settings: { ...DEFAULT_SETTINGS },
    records: {},   // v0.6 LOCAL personal records (unverified; never uploaded)
    finalizedRunKeys: [],  // bounded idempotence ledger for refresh/skip-safe victory statistics
    daily: newDailyBook(),  // v1.12 Daily Graft results (local)
    depth: { unlocked: 0, best: 0 },  // v1.13 Depth ladder: highest level open / won
    lastKeepsake: '',  // v1.14 last chosen keepsake id
    heroes: newHeroBook(),  // v1.15 starting heroes: last pick, seen (for NEW badges), per-hero runs/wins/Depth
  };
}
export const ACHIEVEMENTS = [
  { id: 'first_blood',   name: 'First Ink',          text: 'Win your first battle.',                        test: c => c.event === 'battleWon' },
  { id: 'clean_page',    name: 'Clean Page',         text: 'Win a battle without losing health.',           test: c => c.event === 'battleWon' && c.battleStats.damageTaken === 0 },
  { id: 'pure_magic',    name: 'Marginalia',         text: 'Win a battle without making an attack.',        test: c => c.event === 'battleWon' && c.attacks === 0 },
  { id: 'alpha_down',    name: 'Gloam Breaker',      text: 'Defeat an Elite Lair.',                         test: c => c.event === 'battleWon' && c.elite },
  { id: 'thornmother',   name: 'Grove Guardian Fallen', text: 'Defeat Nemata or Arasta, the Act I guardian.',                       test: c => c.event === 'bossDown' && c.act === 0, unlock: 'act1' },
  { id: 'matron',        name: 'Warrens Unbound', text: 'Defeat Drakuseth or Krenko, the Act II guardian.',                       test: c => c.event === 'bossDown' && c.act === 1, unlock: 'act2' },
  { id: 'unwritten',     name: 'The Final Graft', text: 'Defeat The Scarab God or Toxrill to finish the adventure. Unlocks challenges.', test: c => c.event === 'runWon', unlock: 'firstVictory' },
  { id: 'lethal_step',   name: 'Lethal Footprint',   text: 'Possess Deathtouch and Trample together.',      test: c => c.evo && c.evo.keywords.deathtouch && c.evo.keywords.trample },
  { id: 'night_wing',    name: 'Night on the Wing',  text: 'Possess Flying and Deathtouch together.',       test: c => c.evo && c.evo.keywords.flying && c.evo.keywords.deathtouch },
  { id: 'titan',         name: 'Titan of the Graft', text: 'Reach 10 power in a single run.',               test: c => c.evo && c.evo.power >= 10 },
  { id: 'resonant',      name: 'Resonance',          text: 'Graft an ability you already have.',            test: c => c.evo && c.evo.resonance > 0 },
  { id: 'chimera',       name: 'Chimera',            text: 'Graft creatures of four different colors.',     test: c => c.evo && Object.keys(c.evo.colors).length >= 4 },
  { id: 'daily_first',   name: 'Daily Ink',          text: 'Finish a Daily Graft, win or lose.',            test: c => c.event === 'dailyDone' },
  { id: 'daily_win',     name: 'Daily Champion',     text: 'Win a Daily Graft.',                            test: c => c.event === 'dailyDone' && c.won },
  { id: 'daily_streak3', name: 'Three-Day Graft',    text: 'Finish the Daily Graft three days in a row.',   test: c => c.event === 'dailyDone' && c.streak >= 3 },
  { id: 'depth_1',       name: 'Into the Deep',      text: 'Win an adventure at Depth 1 or deeper.',        test: c => c.event === 'runWon' && (c.run.depth || 0) >= 1 },
  { id: 'depth_5',       name: 'Deep Graft',         text: 'Win an adventure at Depth 5 or deeper.',        test: c => c.event === 'runWon' && (c.run.depth || 0) >= 5 },
  { id: 'depth_10',      name: 'Bottom of the Hollow', text: 'Win an adventure at Depth 10.',               test: c => c.event === 'runWon' && (c.run.depth || 0) >= 10 },
  { id: 'paper_crown',   name: 'Paper Crown',        text: 'Win a run on the Paper Thin challenge.',        test: c => c.event === 'runWon' && c.run.challenges.includes('paperThin') },
];
export function evaluateAchievements(meta, ctx) {
  const earned = [];
  for (const a of ACHIEVEMENTS) {
    if (meta.achievements[a.id]) continue;
    let ok = false; try { ok = !!a.test(ctx); } catch { ok = false; }
    if (ok) { meta.achievements[a.id] = Date.now(); if (a.unlock) meta.unlocks[a.unlock] = true; earned.push(a); }
  }
  return earned;
}
export function recordRunEnd(meta, run, won) {
  if(!run)return false;
  // Save the completed run identity in the persistent meta BEFORE showing the cinematic.
  // The same completed run may be reopened after a refresh, but must never count twice.
  const key=`${run.seed >>> 0}:${run.startedAt ?? 'legacy'}:${run.ranked?.revision || 0}`;
  meta.finalizedRunKeys=Array.isArray(meta.finalizedRunKeys)?meta.finalizedRunKeys:[];
  if(meta.finalizedRunKeys.includes(key))return false;
  meta.finalizedRunKeys.push(key);
  if(meta.finalizedRunKeys.length>120)meta.finalizedRunKeys.splice(0,meta.finalizedRunKeys.length-120);
  const s = meta.stats;
  s.runs++; if (won) s.wins++; else s.losses++;
  s.battlesWon += run.stats.battlesWon; s.cardsAbsorbed += run.stats.cardsAbsorbed; s.spellsCast += run.stats.spellsCast; s.kills += run.stats.kills;
  const depth = run.current != null ? run.map.nodes.find(n => n.id === run.current).depth : 0;
  s.bestDepth = Math.max(s.bestDepth, (run.act || 0) * 8 + depth); s.bestAct = Math.max(s.bestAct || 0, run.act || 0);
  s.highestPower = Math.max(s.highestPower, run.evo.power); s.highestToughness = Math.max(s.highestToughness, run.evo.toughness);
  recordHeroRun(meta, run, won);
  return true;
}

/** v1.12 Daily Graft book. The FIRST finished try each day sets that day's result and the streak; later tries can only raise the best score. */
export const DAILY_KEEP = 60;
export function newDailyBook() { return { days: {}, streak: 0, bestStreak: 0, last: null }; }
export function recordDaily(meta, { date, prev, won, act, score }) {
  const book = meta.daily = { ...newDailyBook(), ...(meta.daily || {}) }; book.days = { ...(book.days || {}) };
  const day = book.days[date];
  if (day) { day.tries = (day.tries || 1) + 1; if (score > (day.best || 0)) day.best = score; return { first: false, day, streak: book.streak }; }
  book.days[date] = { won: !!won, act: act || 0, score: score || 0, best: score || 0, tries: 1 };
  book.streak = book.last === prev ? book.streak + 1 : 1; book.last = date;
  book.bestStreak = Math.max(book.bestStreak || 0, book.streak);
  const keys = Object.keys(book.days).sort(); while (keys.length > DAILY_KEEP) delete book.days[keys.shift()];
  return { first: true, day: book.days[date], streak: book.streak };
}
/** The streak as the title screen should show it today: it survives until a whole day is missed. */
export function liveStreak(meta, today, yesterday) { const b = meta.daily || {}; return b.last === today || b.last === yesterday ? b.streak || 0 : 0; }

/** v1.13 Depth: the first full win opens Depth 1; winning at Depth N opens N+1 (up to 10). Dailies and ranked never count.
 *  v1.15: every hero has its own ladder (like Ascension per character). The Blank keeps the original meta.depth book,
 *  the others live in meta.heroes.depth[id]. Saves from before v1.15 are migrated in save.js (a first victory there
 *  was always a Blank victory), so a first victory with another hero no longer opens the Blank's Depth 1. */
export function depthBook(meta, hero = DEFAULT_HERO) {
  const d = (hero === DEFAULT_HERO ? meta.depth : meta.heroes?.depth?.[hero]) || {};
  const legacy = hero === DEFAULT_HERO && !meta.heroes && meta.unlocks?.firstVictory ? 1 : 0;
  return { unlocked: Math.min(10, Math.max(d.unlocked || 0, legacy)), best: Math.min(10, d.best || 0) };
}
export function recordDepthWin(meta, run) {
  const hero = isHero(run?.hero) ? run.hero : DEFAULT_HERO;
  if (!run || run.ranked || run.daily) return depthBook(meta, hero);
  const book = depthBook(meta, hero), d = run.depth || 0;
  const next = { unlocked: Math.min(10, Math.max(book.unlocked, d + 1)), best: Math.max(book.best, d) };
  if (hero === DEFAULT_HERO) meta.depth = next;
  else { meta.heroes = normHeroBook(meta.heroes); meta.heroes.depth[hero] = next; }
  return next;
}

/** v1.15 hero book. */
export function newHeroBook() { return { last: DEFAULT_HERO, seen: { [DEFAULT_HERO]: 1 }, depth: {}, record: {} }; }
export function normHeroBook(b) {
  const d = newHeroBook(); b = b && typeof b === 'object' ? b : {};
  return { last: isHero(b.last) ? b.last : d.last, seen: { ...d.seen, ...(b.seen || {}) }, depth: { ...(b.depth || {}) }, record: { ...(b.record || {}) } };
}
/** Runs and wins per hero (adventures only; dailies and ranked are always the Blank and are not counted here). */
export function heroRecord(meta, hero) { const r = meta.heroes?.record?.[hero] || {}; return { runs: r.runs || 0, wins: r.wins || 0 }; }
function recordHeroRun(meta, run, won) {
  if (run.ranked || run.daily) return;
  const hero = isHero(run.hero) ? run.hero : DEFAULT_HERO;
  meta.heroes = normHeroBook(meta.heroes);
  const r = meta.heroes.record[hero] = { ...heroRecord(meta, hero) }; r.runs++; if (won) r.wins++;
}
/** Heroes unlocked now but never shown in the hero select yet (they get a NEW badge). */
export const newlyUnlockedHeroes = meta => HERO_ORDER.filter(id => heroUnlocked(meta, id) && !meta.heroes?.seen?.[id]);
export function markHeroesSeen(meta, ids) { meta.heroes = normHeroBook(meta.heroes); for (const id of ids) meta.heroes.seen[id] = 1; }
