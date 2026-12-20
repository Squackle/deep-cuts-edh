// The player's profile on this device: level, commander mastery, achievements,
// which commanders are unlocked, Planar Gate shards and cosmetics. It lives only in this browser's storage,
// separate from the run save, and nothing in it changes a fight: cosmetics are
// looks only. Rewards are earned by playing; nothing is for sale.
import { BOARD_SKINS, boardSkin } from './boards.mjs';
import { COMMANDERS, isCommander } from './commanders.mjs';
import { ECONOMY, TRAIT_TABLE } from './roster.mjs';
import { creatureTitles, recordBattle, recordMerges, validRecords } from './mastery.mjs';
import { teamTraits } from './traits.mjs';
import { mixSeed, mulberry32 } from './rng.mjs';

export const PROFILE_KEY = 'mana-legends-profile';
export const PROFILE_BACKUP_KEY = 'mana-legends-profile-backup';
export const PROFILE_VERSION = 2;
const MAX_BYTES = 60000;

// ----- cosmetics -----
// Rims color the base of your figures; titles show on the results screen;
// arenas change the battlefield. None of them changes a stat.
export const COSMETICS = [
  { id: 'rim-bronze', kind: 'rim', name: 'Bronze rim', rarity: 'common', color: '#c88a4a' },
  { id: 'rim-jade', kind: 'rim', name: 'Jade rim', rarity: 'common', color: '#3fbf7f' },
  { id: 'rim-amethyst', kind: 'rim', name: 'Amethyst rim', rarity: 'common', color: '#a070e0' },
  { id: 'rim-obsidian', kind: 'rim', name: 'Obsidian rim', rarity: 'common', color: '#3a3448' },
  { id: 'title-spark', kind: 'title', name: 'Title: Spark Seeker', rarity: 'common' },
  { id: 'title-tactician', kind: 'title', name: 'Title: Tactician', rarity: 'common' },
  { id: 'title-hoarder', kind: 'title', name: 'Title: Mana Hoarder', rarity: 'common' },
  { id: 'title-gravekeeper', kind: 'title', name: 'Title: Gravekeeper', rarity: 'common' },
  { id: 'arena-innistrad', kind: 'arena', name: 'Innistrad: Moonlit Graveyard', rarity: 'rare', arena: 'innistrad' },
  { id: 'arena-zendikar', kind: 'arena', name: 'Zendikar: Hedron Fields', rarity: 'rare', arena: 'zendikar' },
  { id: 'arena-ravnica', kind: 'arena', name: 'Ravnica: City Rooftops', rarity: 'rare', arena: 'ravnica' },
  { id: 'arena-kamigawa', kind: 'arena', name: 'Kamigawa: Neon Streets', rarity: 'rare', arena: 'kamigawa' },
  { id: 'arena-theros', kind: 'arena', name: 'Theros: Marble Temple', rarity: 'rare', arena: 'theros' },
  { id: 'rim-sunfire', kind: 'rim', name: 'Sunfire rim', rarity: 'rare', color: '#ffb02e' },
  { id: 'rim-frost', kind: 'rim', name: 'Frost rim', rarity: 'rare', color: '#9fe8ff' },
  { id: 'title-dragonlord', kind: 'title', name: 'Title: Dragonlord', rarity: 'rare' },
  { id: 'rim-prismatic', kind: 'rim', name: 'Prismatic rim', rarity: 'mythic', color: '#ff7ae0' },
  { id: 'title-legend', kind: 'title', name: 'Title: Legend of the Multiverse', rarity: 'mythic' },
  // Board colors for your half of the field (autobattler/boards.mjs).
  ...BOARD_SKINS.map(skin => ({ id: skin.id, kind: 'board', name: skin.name, rarity: skin.rarity, colors: [...skin.tiles], accent: skin.accent })),
];
const byCosmetic = new Map(COSMETICS.map(item => [item.id, item]));
export function cosmeticById(id) { return byCosmetic.get(id) || null; }

// ----- commanders to unlock -----
// Three commanders are open from the start. Each of the others has its own
// way in, and any of them can also answer a legendary Planar Gate pull.
// Locked commanders can always be tried in practice, which pays no rewards.
export const STARTERS = ['the-ur-dragon', 'edgar-markov', 'atraxa'];
export const COMMANDER_UNLOCKS = {
  'the-ur-dragon': { method: 'starter', label: 'Starter' },
  'edgar-markov': { method: 'starter', label: 'Starter' },
  atraxa: { method: 'starter', label: 'Starter' },
  'niv-mizzet': { method: 'level', label: 'Legend road', level: 4, text: 'Reach player level 4' },
  rafiq: { method: 'quest', label: 'Quest', wins: 10, text: 'Win 10 fights in expeditions' },
  korvold: { method: 'boss', label: 'Boss bounty', text: 'Defeat a round 8 boss' },
};

// ----- Planar Gate -----
// One pull costs shards earned in play. The odds are fixed and shown in full,
// every 10th pull without a rare or better is a guaranteed rare, and a
// duplicate refunds part of its cost. A legendary pull unlocks a commander you
// don't have yet; with every commander unlocked it becomes a mythic. Pulls are
// seeded per profile, so reloading the page cannot reroll one.
export const GATE = {
  cost: 100,
  odds: { common: 64, rare: 26, mythic: 7, legendary: 3 },
  pity: 10,
  refund: { common: 30, rare: 60, mythic: 100 },
};
export const RARITIES = ['common', 'rare', 'mythic', 'legendary'];

// ----- achievements -----
export const ACHIEVEMENTS = [
  { id: 'first-win', name: 'First blood', text: 'Win a fight.', shards: 20 },
  { id: 'two-star', name: 'Better together', text: 'Merge three copies into a 2★ creature.', shards: 20 },
  { id: 'three-star', name: 'Legendary form', text: 'Merge a 3★ creature.', shards: 60 },
  { id: 'full-board', name: 'Full table', text: 'Field 5 creatures at once.', shards: 40 },
  { id: 'banker', name: 'Mana banker', text: 'Hold 30 mana in the shop.', shards: 30 },
  { id: 'color-max', name: 'True colors', text: 'Reach a color bonus\'s top tier (6 of one color).', shards: 50 },
  { id: 'boss', name: 'Boss slayer', text: 'Win the round 8 boss fight.', shards: 80 },
  { id: 'flawless', name: 'Untouched', text: 'Finish an expedition without losing a fight.', shards: 120 },
  { id: 'comeback', name: 'Comeback', text: 'Win an expedition with 10 life or less.', shards: 80 },
  { id: 'big-hit', name: 'Overkill', text: 'Deal 150 or more damage with one blow.', shards: 30 },
  { id: 'all-commanders', name: 'Council of six', text: 'Win a fight with each of the six commanders.', shards: 100 },
  { id: 'mastery-5', name: 'Master', text: 'Reach mastery level 5 with a commander.', shards: 100 },
];
const achievementIds = new Set(ACHIEVEMENTS.map(entry => entry.id));

// ----- levels -----
const MASTERY_STEPS = [0, 60, 160, 320, 540, 820, 1160, 1560, 2020, 2540];
export function masteryLevel(xp) {
  let level = 1;
  MASTERY_STEPS.forEach((need, index) => { if (xp >= need) level = index + 1; });
  const next = MASTERY_STEPS[level] ?? null;
  return { level, xp, next, prev: MASTERY_STEPS[level - 1] };
}
export function playerLevel(xp) {
  let level = 1;
  while (xp >= 100 * level * (level + 1) / 2 && level < 50) level += 1;
  return { level, prev: 100 * (level - 1) * level / 2, next: 100 * level * (level + 1) / 2, xp };
}
// Arenas unlock by player level, or earlier from the Planar Gate.
export const ARENA_UNLOCKS = { dominaria: 1, innistrad: 3, zendikar: 5, ravnica: 7, kamigawa: 9, theros: 12 };

// Mastery rewards are cosmetic.
export const MASTERY_REWARDS = { 3: 'A title for this commander', 5: 'Pearl figure rims whenever you lead with this commander' };

// ----- storage -----
function plain(value) { return !!value && Object.getPrototypeOf(value) === Object.prototype; }
function integer(value, low, high) { return Number.isInteger(value) && value >= low && value <= high; }

export function freshProfile(seed = 1) {
  return {
    version: PROFILE_VERSION,
    xp: 0,
    shards: 0,
    mastery: Object.fromEntries(COMMANDERS.map(commander => [commander.id, 0])),
    creatures: {},
    wonWith: [],
    achievements: {},
    stats: { runs: 0, victories: 0, fights: 0, wins: 0, bestRecord: 0 },
    cosmetics: { owned: [], rim: null, title: null, arena: 'dominaria', board: null },
    gate: { seed: (seed >>> 0) || 1, pulls: 0, sinceRare: 0, history: [] },
    heroes: { owned: [...STARTERS], fresh: [] },
    tutorial: 'new',
    settled: [],
    noted: [],
  };
}

export function validProfile(profile) {
  if (!plain(profile) || profile.version !== PROFILE_VERSION) return false;
  if (!integer(profile.xp, 0, 1e8) || !integer(profile.shards, 0, 1e7)) return false;
  // The two creature mastery fields are additive for existing v2 profiles.
  if (profile.creatures !== undefined && !validRecords(profile.creatures)) return false;
  const merge = profile.lastMerge;
  if (merge !== undefined && (!plain(merge) || typeof merge.runId !== 'string' || !integer(merge.nextId, 1, Number.MAX_SAFE_INTEGER))) return false;
  if (!plain(profile.mastery)) return false;
  for (const [id, xp] of Object.entries(profile.mastery)) if (!isCommander(id) || !integer(xp, 0, 1e7)) return false;
  if (!Array.isArray(profile.wonWith) || profile.wonWith.some(id => !isCommander(id))) return false;
  if (!plain(profile.achievements)) return false;
  for (const [id, value] of Object.entries(profile.achievements)) if (!achievementIds.has(id) || !integer(value, 0, 1e13)) return false;
  const stats = profile.stats;
  if (!plain(stats) || !['runs', 'victories', 'fights', 'wins', 'bestRecord'].every(key => integer(stats[key], 0, 1e7))) return false;
  const cos = profile.cosmetics;
  if (!plain(cos) || !Array.isArray(cos.owned) || cos.owned.some(id => !byCosmetic.has(id))) return false;
  if (cos.rim !== null && !cos.owned.includes(cos.rim)) return false;
  if (cos.board !== undefined && cos.board !== null && (!boardSkin(cos.board) || !cos.owned.includes(cos.board))) return false;
  if (cos.title !== null && typeof cos.title !== 'string') return false;
  if (!Object.hasOwn(ARENA_UNLOCKS, cos.arena)) return false;
  const gate = profile.gate;
  if (!plain(gate) || !integer(gate.seed, 1, 0xffffffff) || !integer(gate.pulls, 0, 1e6) || !integer(gate.sinceRare, 0, 1e6) || !Array.isArray(gate.history)) return false;
  const heroes = profile.heroes;
  if (!plain(heroes) || !Array.isArray(heroes.owned) || !Array.isArray(heroes.fresh)) return false;
  if (heroes.owned.some(id => !isCommander(id)) || heroes.fresh.some(id => !heroes.owned.includes(id))) return false;
  if (STARTERS.some(id => !heroes.owned.includes(id))) return false;
  if (!['new', 'done', 'skipped'].includes(profile.tutorial)) return false;
  if (!Array.isArray(profile.settled) || profile.settled.length > 40 || profile.settled.some(id => typeof id !== 'string')) return false;
  if (!Array.isArray(profile.noted) || profile.noted.length > 40 || profile.noted.some(id => typeof id !== 'string')) return false;
  return true;
}

// Carries a profile forward from an older layout, and fills fields that a
// partly written profile is missing. Version 1 had every commander open: a
// commander you already played (any mastery, or a win) stays unlocked, and
// one whose unlock you have already earned opens with a reveal.
export function migrateProfile(parsed, seed = 1) {
  if (!plain(parsed)) return null;
  if (parsed.version === PROFILE_VERSION && validProfile(parsed)) return parsed;
  if (parsed.version !== PROFILE_VERSION && parsed.version !== 1) return null;
  const base = freshProfile(seed);
  const next = { ...base, ...parsed, version: PROFILE_VERSION, stats: { ...base.stats, ...(plain(parsed.stats) ? parsed.stats : {}) }, cosmetics: { ...base.cosmetics, ...(plain(parsed.cosmetics) ? parsed.cosmetics : {}) }, gate: { ...base.gate, ...(plain(parsed.gate) ? parsed.gate : {}) }, mastery: { ...base.mastery, ...(plain(parsed.mastery) ? parsed.mastery : {}) } };
  const heroes = plain(parsed.heroes) ? parsed.heroes : {};
  const owned = new Set([...STARTERS, ...(Array.isArray(heroes.owned) ? heroes.owned.filter(isCommander) : [])]);
  if (parsed.version === 1) {
    for (const [id, xp] of Object.entries(next.mastery)) if (isCommander(id) && xp > 0) owned.add(id);
    for (const id of Array.isArray(next.wonWith) ? next.wonWith : []) if (isCommander(id)) owned.add(id);
  }
  next.heroes = { owned: COMMANDERS.map(c => c.id).filter(id => owned.has(id)), fresh: (Array.isArray(heroes.fresh) ? heroes.fresh : []).filter(id => owned.has(id)) };
  if (!validProfile(next)) return null;
  return grantUnlocks(next).profile;
}

function parse(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_BYTES) return null;
  try { const value = JSON.parse(raw); return plain(value) ? value : null; } catch { return null; }
}

export function openProfile(storage, seed = 1) {
  const raw = storage.getItem(PROFILE_KEY);
  if (raw == null) return writeProfile(storage, freshProfile(seed));
  const current = migrateProfile(parse(raw), seed);
  if (current) return current;
  // A damaged profile falls back to its backup, then to a fresh one. The
  // damaged copy is kept beside them for support.
  storage.setItem(PROFILE_KEY + '-damaged', raw.slice(0, MAX_BYTES));
  const backup = migrateProfile(parse(storage.getItem(PROFILE_BACKUP_KEY)), seed);
  return writeProfile(storage, backup || freshProfile(seed));
}

export function writeProfile(storage, profile) {
  if (!validProfile(profile)) throw new Error('Refusing to store an invalid Mana Legends profile.');
  const bytes = JSON.stringify(profile);
  const current = storage.getItem(PROFILE_KEY);
  if (current && current !== bytes && validProfile(parse(current))) storage.setItem(PROFILE_BACKUP_KEY, current);
  storage.setItem(PROFILE_KEY, bytes);
  return profile;
}

// ----- commander unlocks -----
export function commanderOwned(profile, id) {
  return profile.heroes.owned.includes(id);
}
// How far along a locked commander's own unlock is: { have, need, text }.
export function unlockProgress(profile, id) {
  const rule = COMMANDER_UNLOCKS[id];
  if (!rule || rule.method === 'starter') return { have: 1, need: 1, text: 'Starter' };
  if (rule.method === 'level') return { have: Math.min(rule.level, playerLevel(profile.xp).level), need: rule.level, text: rule.text };
  if (rule.method === 'quest') return { have: Math.min(rule.wins, profile.stats.wins), need: rule.wins, text: rule.text };
  if (rule.method === 'boss') return { have: profile.achievements.boss ? 1 : 0, need: 1, text: rule.text };
  return { have: 0, need: 1, text: '' };
}
function own(profile, id, fresh) {
  if (profile.heroes.owned.includes(id)) return false;
  profile.heroes.owned = COMMANDERS.map(c => c.id).filter(c => c === id || profile.heroes.owned.includes(c));
  if (fresh) profile.heroes.fresh.push(id);
  return true;
}
// Opens every commander whose own unlock has been earned. Returns the ids that
// opened just now; they wait in heroes.fresh until the app has revealed them.
export function grantUnlocks(previous) {
  const opened = Object.keys(COMMANDER_UNLOCKS).filter(id => {
    if (commanderOwned(previous, id)) return false;
    const progress = unlockProgress(previous, id);
    return progress.have >= progress.need;
  });
  if (!opened.length) return { profile: previous, opened };
  const profile = structuredClone(previous);
  for (const id of opened) own(profile, id, true);
  return { profile, opened };
}
export function markRevealed(previous, id) {
  if (!previous.heroes.fresh.includes(id)) return previous;
  return { ...previous, heroes: { ...previous.heroes, fresh: previous.heroes.fresh.filter(entry => entry !== id) } };
}

// ----- rewards -----
function unlock(profile, id, gained, at) {
  if (Object.hasOwn(profile.achievements, id)) return;
  profile.achievements[id] = at;
  const entry = ACHIEVEMENTS.find(item => item.id === id);
  profile.shards += entry.shards;
  gained.push(entry);
}

function remember(list, id) {
  list.push(id);
  while (list.length > 40) list.shift();
}

// After any change to a run: board and bench milestones.
export function noteRun(previous, run, at = 0, merges = []) {
  if (run.mode === 'practice') return { profile: previous, gained: [] };
  // Placement is frequent. Copy only the small achievement map unless the
  // shop delivered new merge receipts, and skip storage entirely on no-ops.
  const profile = merges.length ? structuredClone(previous) : { ...previous, achievements: { ...previous.achievements } };
  const merged = recordMerges(profile, run, merges);
  const gained = [];
  const owned = [...run.bench, ...run.board];
  if (owned.some(unit => unit.star >= 2)) unlock(profile, 'two-star', gained, at);
  if (owned.some(unit => unit.star >= 3)) unlock(profile, 'three-star', gained, at);
  if (run.board.length >= 5) unlock(profile, 'full-board', gained, at);
  if (run.phase === 'shop' && run.mana >= 30) unlock(profile, 'banker', gained, at);
  if (!Object.hasOwn(previous.achievements, 'color-max') &&
      teamTraits(run.board, run.commander).some(trait => trait.tier === TRAIT_TABLE[trait.color].thresholds.length)) {
    unlock(profile, 'color-max', gained, at);
  }
  return { profile: merged || gained.length ? profile : previous, gained };
}

// After a fight. Counted once per run and round, so a reload cannot repeat it.
export function noteFight(previous, run, at = 0) {
  const result = run.lastResult;
  const tag = run.runId + ':' + run.round;
  if (run.mode === 'practice' || !result || previous.noted.includes(tag)) return { profile: previous, gained: [], xp: 0, mastery: 0, opened: [] };
  const profile = structuredClone(previous);
  remember(profile.noted, tag);
  recordBattle(profile, result);
  const gained = [];
  const won = result.winner === 'A';
  profile.stats.fights += 1;
  if (won) profile.stats.wins += 1;
  const xp = 10 + (won ? 10 : 0);
  const mastery = 12 + (won ? 12 : 0);
  profile.xp += xp;
  if (isCommander(run.commander)) profile.mastery[run.commander] = (profile.mastery[run.commander] || 0) + mastery;
  if (won) {
    unlock(profile, 'first-win', gained, at);
    if (isCommander(run.commander) && !profile.wonWith.includes(run.commander)) profile.wonWith.push(run.commander);
    if (profile.wonWith.length >= COMMANDERS.length) unlock(profile, 'all-commanders', gained, at);
    if (run.round >= ECONOMY.roundsToWin) unlock(profile, 'boss', gained, at);
  }
  if (result.events.some(event => event.kind === 'damage' && event.amount >= 150 && event.side === 'B')) unlock(profile, 'big-hit', gained, at);
  if (Object.values(profile.mastery).some(value => masteryLevel(value).level >= 5)) unlock(profile, 'mastery-5', gained, at);
  const granted = grantUnlocks(profile);
  return { profile: granted.profile, gained, xp, mastery, opened: granted.opened };
}

// When a run ends (victory or defeat): shards for how far it went. Paid once
// per run id.
export function settleRun(previous, run, at = 0) {
  if (run.mode === 'practice' || (run.phase !== 'victory' && run.phase !== 'defeat')) return { profile: previous, gained: [], shards: 0, xp: 0, opened: [] };
  if (previous.settled.includes(run.runId)) return { profile: previous, gained: [], shards: 0, xp: 0, opened: [], repeat: true };
  const profile = structuredClone(previous);
  remember(profile.settled, run.runId);
  const gained = [];
  const wins = run.record?.wins || 0;
  const victory = run.phase === 'victory';
  const shards = 10 + wins * 8 + (victory ? 40 : 0);
  const xp = 20 + (victory ? 60 : 0);
  profile.shards += shards;
  profile.xp += xp;
  if (isCommander(run.commander) && victory) profile.mastery[run.commander] = (profile.mastery[run.commander] || 0) + 60;
  profile.stats.runs += 1;
  if (victory) profile.stats.victories += 1;
  profile.stats.bestRecord = Math.max(profile.stats.bestRecord, wins);
  if (victory && (run.record?.losses || 0) === 0) unlock(profile, 'flawless', gained, at);
  if (victory && run.health <= 10) unlock(profile, 'comeback', gained, at);
  if (Object.values(profile.mastery).some(value => masteryLevel(value).level >= 5)) unlock(profile, 'mastery-5', gained, at);
  const granted = grantUnlocks(profile);
  return { profile: granted.profile, gained, shards, xp, opened: granted.opened };
}

// ----- the gate -----
// roll is in [0, 100). The pity rule only ever upgrades a common.
export function gateRarity(roll, sinceRare) {
  let edge = GATE.odds.legendary;
  if (roll < edge) return 'legendary';
  if (roll < (edge += GATE.odds.mythic)) return 'mythic';
  if (roll < edge + GATE.odds.rare) return 'rare';
  return sinceRare + 1 >= GATE.pity ? 'rare' : 'common';
}
// The commander item a legendary pull reveals.
export function commanderItem(id) {
  const commander = COMMANDERS.find(entry => entry.id === id);
  return commander ? { id: 'commander:' + id, kind: 'commander', name: commander.name, rarity: 'legendary', commander: id } : null;
}

export function pullGate(previous) {
  if (previous.shards < GATE.cost) return { ok: false, error: 'You need ' + GATE.cost + ' shards. Play fights and expeditions to earn them.', profile: previous };
  const profile = structuredClone(previous);
  const rng = mulberry32(mixSeed(profile.gate.seed, 900000 + profile.gate.pulls));
  let rarity = gateRarity(rng() * 100, profile.gate.sinceRare);
  const pick = rng();
  profile.shards -= GATE.cost;
  profile.gate.pulls += 1;
  profile.gate.sinceRare = rarity === 'common' ? profile.gate.sinceRare + 1 : 0;
  if (rarity === 'legendary') {
    const locked = COMMANDERS.map(c => c.id).filter(id => !profile.heroes.owned.includes(id));
    if (locked.length) {
      const id = locked[Math.floor(pick * locked.length)];
      own(profile, id, false);
      const item = commanderItem(id);
      profile.gate.history.push(item.id);
      while (profile.gate.history.length > 20) profile.gate.history.shift();
      return { ok: true, profile, item, duplicate: false, refund: 0, rolled: 'legendary' };
    }
    rarity = 'mythic';
  }
  const pool = COSMETICS.filter(item => item.rarity === rarity);
  const item = pool[Math.floor(pick * pool.length)];
  const duplicate = profile.cosmetics.owned.includes(item.id);
  let refund = 0;
  if (duplicate) { refund = GATE.refund[rarity]; profile.shards += refund; }
  else profile.cosmetics.owned.push(item.id);
  profile.gate.history.push(item.id);
  while (profile.gate.history.length > 20) profile.gate.history.shift();
  return { ok: true, profile, item, duplicate, refund, rolled: rarity };
}

export function arenaOpen(profile, arena) {
  return playerLevel(profile.xp).level >= (ARENA_UNLOCKS[arena] ?? 99) || profile.cosmetics.owned.includes('arena-' + arena);
}

export function equip(previous, patch) {
  const profile = structuredClone(previous);
  if ('arena' in patch && Object.hasOwn(ARENA_UNLOCKS, patch.arena) && arenaOpen(profile, patch.arena)) profile.cosmetics.arena = patch.arena;
  if ('rim' in patch && (patch.rim === null || profile.cosmetics.owned.includes(patch.rim))) profile.cosmetics.rim = patch.rim;
  if ('board' in patch && (patch.board === null || (boardSkin(patch.board) && profile.cosmetics.owned.includes(patch.board)))) profile.cosmetics.board = patch.board;
  if ('title' in patch && (patch.title === null || profile.cosmetics.owned.includes(patch.title) || titlesFromMastery(profile).some(entry => entry.id === patch.title))) profile.cosmetics.title = patch.title;
  return profile;
}

export function titlesFromMastery(profile) {
  return COMMANDERS.filter(commander => masteryLevel(profile.mastery[commander.id] || 0).level >= 3)
    .map(commander => ({ id: 'mastery:' + commander.id, name: 'Title: ' + commander.name.split(',')[0] + ' adept' })).concat(creatureTitles(profile));
}

export function titleName(profile) {
  const id = profile.cosmetics.title;
  if (!id) return null;
  if (id.startsWith('mastery:')) return titlesFromMastery(profile).find(entry => entry.id === id)?.name.replace('Title: ', '') || null;
  return cosmeticById(id)?.name.replace('Title: ', '') || null;
}

export function setTutorial(previous, value) {
  return { ...previous, tutorial: value };
}
