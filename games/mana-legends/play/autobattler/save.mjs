import { freshRun, restart, nextRound, buildOpponent, roundOpponent, opponentLabelFor, runBoard, emptyPool, isDailyKey, openEvolution } from './economy.mjs';
import { ARTIFACTS, CACHE_SIZE, MAX_ARTIFACTS, isEquipment } from './artifacts.mjs';
import { fitsField, simulate } from './simulate.mjs';
import { PLAYER_ID } from './online.mjs';
import { isCommander } from './commanders.mjs';
import { isPlane } from './planes.mjs';
import { validLineup } from './lineup.mjs';
import { bargainFor } from './bargains.mjs';
import { evolutionOffer, evolutionsAllowed, validEvolutions } from './evolutions.mjs';
import { ECONOMY, RULES_VERSION, UNITS, capFor, cardById, poolMax } from './roster.mjs';

export const SAVE_KEY = 'mana-legends-save';
export const BACKUP_KEY = 'mana-legends-save-backup';
export const LEGACY_KEY = 'mana-legends-save-legacy';
const MAX_BYTES = 200000;
const phases = new Set(['shop', 'resolve', 'victory', 'defeat']);
const ids = new Set(UNITS.map(card => card.id));
const artifactIds = new Set(ARTIFACTS.map(artifact => artifact.id));

export function randomSeed() {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return buf[0] || 1;
}

function plain(value) {
  return !!value && Object.getPrototypeOf(value) === Object.prototype;
}
function integer(value, low, high) {
  return Number.isInteger(value) && value >= low && value <= high;
}
function tryParse(raw) {
  if (typeof raw !== 'string' || raw.length > MAX_BYTES) return null;
  try {
    const parsed = JSON.parse(raw);
    return plain(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function validSave(save) {
  if (!plain(save) || save.version !== RULES_VERSION) return false;
  if (!integer(save.seed, 1, 0xffffffff) || !integer(save.nextId, 1, 1000000)) return false;
  if (!integer(save.round, 1, 99) || !integer(save.level, 2, 7) || !integer(save.xp, 0, 100000)) return false;
  if (!integer(save.mana, 0, 100000) || !integer(save.health, 0, ECONOMY.startHealth)) return false;
  if (!phases.has(save.phase)) return false;
  if (!plain(save.career) || !integer(save.career.wins, 0, 1000000) || !integer(save.career.bestRound, 0, 99)) return false;
  if (!plain(save.settings) || typeof save.settings.sound !== 'boolean' || typeof save.settings.motion !== 'boolean') return false;
  if (typeof save.coachSeen !== 'boolean') return false;
  if (typeof save.shopLocked !== 'boolean') return false;
  if (save.commander !== null && !isCommander(save.commander)) return false;
  if (!plain(save.pool) || !Array.isArray(save.shop) || !Array.isArray(save.bench) || !Array.isArray(save.board)) return false;
  if (save.shop.length !== ECONOMY.shopSize || save.bench.length > ECONOMY.benchSize || save.board.length > ECONOMY.cols * ECONOMY.rows) return false;
  if (save.board.length > capFor(save.level)) return false;
  for (const card of UNITS) if (!integer(save.pool[card.id], 0, poolMax(card))) return false;
  if (!validLineup(save.lineup)) return false;
  const seen = new Set();
  for (const offer of save.shop) {
    if (!plain(offer) || typeof offer.sold !== 'boolean') return false;
    if (offer.cardId !== null && !ids.has(offer.cardId)) return false;
  }
  if (!validArtifacts(save)) return false;
  if (!validEvolutionState(save)) return false;
  if (save.waiting !== undefined && (!Array.isArray(save.waiting) || save.waiting.length > 6)) return false;
  const worn = new Set();
  for (const unit of [...save.bench, ...save.board, ...(save.waiting || [])]) {
    if (!plain(unit) || typeof unit.instanceId !== 'string' || seen.has(unit.instanceId)) return false;
    if (!ids.has(unit.cardId) || ![1, 2, 3].includes(unit.star)) return false;
    // Equipment a creature wears must be held, and worn by one creature only.
    if (unit.gear !== undefined && (!isEquipment(unit.gear) || !save.artifacts.includes(unit.gear) || worn.has(unit.gear))) return false;
    if (unit.gear !== undefined) worn.add(unit.gear);
    seen.add(unit.instanceId);
  }
  const cells = new Set();
  for (const unit of save.board) {
    if (!integer(unit.col, 0, ECONOMY.cols - 1) || !integer(unit.row, 0, ECONOMY.rows - 1)) return false;
    const cell = unit.col + ':' + unit.row;
    if (cells.has(cell)) return false;
    cells.add(cell);
  }
  if (!PLAYER_ID.test(save.runId || '')) return false;
  if (typeof save.opponentLabel !== 'string' || save.opponentLabel.length < 1 || save.opponentLabel.length > 32) return false;
  if (!plain(save.match) || (save.match.source !== 'ai' && save.match.source !== 'player')) return false;
  if (save.match.source === 'player' && (!PLAYER_ID.test(save.match.id || '') || !integer(save.match.seed, 0, 0xffffffff))) return false;
  if (!plain(save.opponent) || !Array.isArray(save.opponent.units) || !integer(save.opponent.round, 1, 99)) return false;
  if (save.lastResult !== null && !plain(save.lastResult)) return false;
  if (!plain(save.ledger) || typeof save.ledger.reported !== 'boolean') return false;
  if (!plain(save.record) || !integer(save.record.wins, 0, 99) || !integer(save.record.losses, 0, 99)) return false;
  if (save.record.path !== undefined && (typeof save.record.path !== 'string' || !/^[WL]{0,99}$/.test(save.record.path))) return false;
  if (save.endReason !== null && !['life', 'boss'].includes(save.endReason)) return false;
  // The commander each fight faced (2.17), by round; older runs have none.
  if (save.foes !== undefined && (!Array.isArray(save.foes) || save.foes.length > 99 || !save.foes.every(id => id === null || isCommander(id)))) return false;
  // The bargain taken this round (2.19): the one this run's seed offers now.
  if (save.bargain !== undefined && save.bargain !== null && (!plain(save.bargain) || save.bargain.round !== save.round
    || save.bargain.id !== bargainFor(save.seed, save.round) || (save.bargain.lost !== undefined && !integer(save.bargain.lost, 1, 99)))) return false;
  if (save.mode !== 'expedition' && save.mode !== 'practice') return false;
  // A run from before planes has none; it plays by the plain rules to the end.
  if (save.plane !== undefined && save.plane !== null && !isPlane(save.plane)) return false;
  // A daily expedition names its day; any other run has no such field.
  if (save.daily !== undefined && !isDailyKey(save.daily)) return false;
  if (!validCounts(save.ledger.buys, 0, 400) || !validCounts(save.ledger.sells, 0, 400) || !validCounts(save.ledger.stars, 1, 3)) return false;
  try {
    for (const unit of save.opponent.units) cardById(unit.cardId);
  } catch {
    return false;
  }
  return true;
}

// Artifacts held (known, once each, at most three) and the Cache's open offer.
function validArtifacts(save) {
  const held = save.artifacts;
  if (!Array.isArray(held) || held.length > MAX_ARTIFACTS || new Set(held).size !== held.length) return false;
  if (!held.every(id => artifactIds.has(id))) return false;
  if (save.cache === null) return true;
  if (!plain(save.cache) || !integer(save.cache.round, 1, 99) || !Array.isArray(save.cache.offer)) return false;
  const offer = save.cache.offer;
  return offer.length >= 1 && offer.length <= CACHE_SIZE && new Set(offer).size === offer.length
    && offer.every(id => artifactIds.has(id) && !held.includes(id));
}

// Commander evolutions held (in tier order, only what the round allows) and the open offer.
function validEvolutionState(save) {
  const held = save.evolutions === undefined ? [] : save.evolutions;
  if (!Array.isArray(held) || validEvolutions(save.commander, held, save.round).length !== held.length) return false;
  if (save.evolution === undefined || save.evolution === null) return true;
  const { tier, offer } = save.evolution;
  if (!plain(save.evolution) || tier !== held.length + 1 || tier > evolutionsAllowed(save.round) || !Array.isArray(offer)) return false;
  const expected = evolutionOffer(save.commander, tier);
  return offer.length === expected.length && offer.every((id, index) => id === expected[index]);
}

function archiveOnce(storage, raw) {
  if (!storage.getItem(BACKUP_KEY)) storage.setItem(BACKUP_KEY, raw);
  else if (!storage.getItem(LEGACY_KEY)) storage.setItem(LEGACY_KEY, raw);
}

function commit(storage, save) {
  if (!validSave(save)) throw new Error('Refusing to store an invalid Mana Legends run.');
  // A long battle can exceed the read cap. Its input boards are already
  // saved, so keep just the seed in that case, never truncate the log.
  let bytes = JSON.stringify(save);
  if (bytes.length > MAX_BYTES && save.lastResult?.rulesVersion === RULES_VERSION) {
    bytes = JSON.stringify({ ...save, lastResult: { replaySeed: save.lastResult.seed } });
  }
  const current = storage.getItem(SAVE_KEY);
  const currentSave = tryParse(current);
  const backup = storage.getItem(BACKUP_KEY);
  const backupSave = tryParse(backup);
  if (current && validSave(currentSave) && current !== bytes && (!backup || validSave(backupSave))) storage.setItem(BACKUP_KEY, current);
  storage.setItem(SAVE_KEY, bytes);
  return save;
}

function validCounts(map, low, high) {
  if (!plain(map)) return false;
  const keys = Object.keys(map);
  if (keys.length > UNITS.length) return false;
  for (const key of keys) if (!ids.has(key) || !integer(map[key], low, high)) return false;
  return true;
}

function emptyLedger() {
  return { reported: false, buys: {}, sells: {}, stars: {} };
}

// Older autobattler saves that can be carried forward in place.
const UPGRADABLE = new Set(['mana-legends-1.0.0-autobattler', 'mana-legends-1.1.0-multiplayer', 'mana-legends-1.2.0-balance', 'mana-legends-1.3.0-economy', 'mana-legends-2.0.0-arena', 'mana-legends-2.1.0-commanders', 'mana-legends-2.2.0-diorama', 'mana-legends-2.4.0-bonds']);
// Versions whose finished fight can be settled once under its old payout.
const SETTLE = new Set(['mana-legends-2.2.0-diorama', 'mana-legends-2.4.0-bonds']);
const bare = unit => plain(unit) ? Object.fromEntries(Object.entries(unit).filter(([key]) => key !== 'gear')) : unit;

// An old run could hold eight deployed recruits plus eight on the bench.
// Preserve each instance and its gear. New purchases still use the normal bench limit.
function fitLegacyTeam(run) {
  if (!Array.isArray(run.board) || !Array.isArray(run.bench) || !Array.isArray(run.opponent?.units)) return;
  const cap = capFor(run.level);
  if (run.board.length > cap && run.board.length <= 8 && run.board.every(plain)) {
    const ranked = [...run.board].sort((a, b) => b.star - a.star || Number(!!b.gear) - Number(!!a.gear));
    run.board = ranked.slice(0, cap);
    run.bench = [...run.bench, ...ranked.slice(cap).map(({ col, row, ...unit }) => unit)];
  }
  // Center the old four columns. Keep front and middle positions, then
  // move overlapping rear ranks to the closest free tile on the back row.
  const occupied = new Set();
  run.board = run.board.map(unit => {
    const row = Math.min(unit?.row, ECONOMY.rows - 1);
    const preferred = unit?.col + 1;
    const col = Array.from({ length: ECONOMY.cols }, (_, i) => i)
      .filter(i => !occupied.has(row + ':' + i))
      .sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred))[0];
    occupied.add(row + ':' + col);
    return { ...unit, col, row };
  });
  if (run.bench.length > ECONOMY.benchSize) {
    run.bench.sort((a, b) => Number(!!b?.gear) - Number(!!a?.gear));
    run.waiting = run.bench.splice(ECONOMY.benchSize);
  }
  // Rebuild the rival on the smaller grid without replaying a settled fight.
  run.opponent = buildOpponent(run.seed, run.round, run.mode, run.plane, run.lineup);
}

// 2.21 changes balance numbers only: color tiers, commander numbers, cost 4
// and 5 pools. A 2.13 run keeps everything, gains the new pool copies and
// never replays an old fight under the new numbers.
const POOL_2_13 = { 4: 6, 5: 4 };
function upgradeFrom213(parsed) {
  if (!plain(parsed.pool)) return null;
  const pool = { ...emptyPool(), ...parsed.pool };
  for (const card of UNITS) if (POOL_2_13[card.cost] && Number.isInteger(pool[card.id])) pool[card.id] = Math.min(poolMax(card), pool[card.id] + poolMax(card) - POOL_2_13[card.cost]);
  const next = { ...parsed, pool, version: RULES_VERSION, lastResult: null };
  if (!validSave(next)) return null;
  if (next.phase === 'resolve') {
    // The fight already counted: settle it once, never refight it.
    const result = parsed.lastResult;
    const winner = next.record?.path?.endsWith('W') ? 'A' : 'B';
    const events = Array.isArray(result?.events) ? result.events.filter(e => e?.kind === 'death') : [];
    next.lastResult = { winner: result?.winner ?? winner, events, treasure: result?.treasure };
    return nextRound(next).state;
  }
  if (next.phase === 'shop') {
    next.opponent = roundOpponent(next, { elite: parsed.opponent?.elite === true });
    next.opponentLabel = opponentLabelFor(next.opponent);
    next.match = { source: 'ai', id: null, seed: null };
  }
  return validSave(next) ? next : null;
}

function upgradeAutobattler(parsed) {
  if (parsed?.version === 'mana-legends-2.13.0-combos') return upgradeFrom213(parsed);
  if (['mana-legends-2.11.0-roles', 'mana-legends-2.10.0-lineups', 'mana-legends-2.9.4-planes', 'mana-legends-2.9.1-six', 'mana-legends-2.9.0-mastery', 'mana-legends-2.8.0-unified', 'mana-legends-2.7.0-artifacts', 'mana-legends-2.7.1-escort', 'mana-legends-2.8.0-ballista'].includes(parsed?.version)) {
    // Same roster and inventory. Never simulate an old seed under new combat rules.
    if (!plain(parsed.pool)) return null;
    // Commander evolutions arrive in 2.13: a run in progress is offered the first one it has passed.
    const next = { ...parsed, pool: { ...emptyPool(), ...parsed.pool }, version: RULES_VERSION, lastResult: null, evolutions: [], evolution: null };
    // 2.9.1 and later saves already use the six-column field; only older ones are re-centered.
    // A run saved before lineups keeps every creature in its shops (no lineup).
    if (!['mana-legends-2.9.1-six', 'mana-legends-2.9.4-planes', 'mana-legends-2.10.0-lineups', 'mana-legends-2.11.0-roles'].includes(parsed.version)) fitLegacyTeam(next);
    if (!validSave(next)) return null;
    if (next.phase === 'resolve') {
      const result = parsed.lastResult;
      const winner = next.record.path?.endsWith('W') ? 'A' : 'B';
      const events = Array.isArray(result?.events) ? result.events.filter(e => e?.kind === 'death') : [];
      next.lastResult = { winner: result?.winner ?? winner, events, treasure: result?.treasure };
      return nextRound(next).state;
    }
    if (next.match.source === 'player') {
      next.match = { source: 'ai', id: null, seed: null };
      next.opponent = roundOpponent(next);
      next.opponentLabel = opponentLabelFor(next.opponent);
    }
    openEvolution(next);
    return next;
  }
  if (!parsed || !UPGRADABLE.has(parsed.version)) return null;
  const next = {
    ...parsed,
    version: RULES_VERSION,
    // New creatures arrive with full pools; artifacts start with the next Cache.
    pool: plain(parsed.pool) ? { ...emptyPool(), ...parsed.pool } : parsed.pool,
    artifacts: [],
    cache: null,
    evolutions: [],
    evolution: null,
    board: Array.isArray(parsed.board) ? parsed.board.map(bare) : parsed.board,
    bench: Array.isArray(parsed.bench) ? parsed.bench.map(bare) : parsed.bench,
    shopLocked: parsed.shopLocked === true,
    commander: isCommander(parsed.commander) ? parsed.commander : null,
    // A fight from the old rules cannot be replayed on the new field.
    lastResult: null,
    phase: parsed.phase === 'resolve' ? 'shop' : parsed.phase,
    runId: PLAYER_ID.test(parsed.runId || '') ? parsed.runId : crypto.randomUUID(),
    opponentLabel: typeof parsed.opponentLabel === 'string' ? parsed.opponentLabel.slice(0, 32) : 'AI board',
    match: parsed.match?.source === 'player' || parsed.match?.source === 'ai' ? parsed.match : { source: 'ai', id: null, seed: null },
    record: plain(parsed.record) && integer(parsed.record.wins, 0, 99) && integer(parsed.record.losses, 0, 99) ? parsed.record : { wins: 0, losses: 0, path: '' },
    endReason: null,
    mode: parsed.mode === 'practice' ? 'practice' : 'expedition',
    ledger: validCounts(parsed.ledger?.buys, 0, 400) && validCounts(parsed.ledger?.sells, 0, 400) && validCounts(parsed.ledger?.stars, 1, 3)
      ? { reported: parsed.ledger.reported === true, buys: parsed.ledger.buys, sells: parsed.ledger.sells, stars: parsed.ledger.stars }
      : emptyLedger(),
  };
  if (next.phase === 'shop' && next.round > ECONOMY.roundsToWin) {
    // Under 2.1 a run could go past round 8 after a loss. An expedition is
    // exactly 8 fights now, so such a run ends where it stands.
    next.phase = 'defeat';
    next.endReason = 'boss';
  }
  fitLegacyTeam(next);
  if (!validSave(next)) return null;
  // A 2.2 to 2.6 result already cost life and recorded a win or loss. Settle
  // that round once with its original payout, never refight it under new rules.
  if (SETTLE.has(parsed.version) && parsed.phase === 'resolve' && parsed.round < ECONOMY.roundsToWin) {
    const events = Array.isArray(parsed.lastResult?.events) ? parsed.lastResult.events.filter(event => event?.kind === 'death') : [];
    return nextRound({ ...next, phase: 'resolve', lastResult: { winner: parsed.lastResult?.winner, events } }).state;
  }
  if (next.match.source === 'player') {
    next.match = { source: 'ai', id: null, seed: null };
    next.opponent = buildOpponent(next.seed, next.round);
    next.opponentLabel = next.opponent.boss ? 'Boss' : 'AI board';
  }
  if (['life', 'boss'].includes(parsed.endReason)) next.endReason = parsed.endReason;
  openEvolution(next);
  return next;
}

function restoreReplay(save) {
  if (!validSave(save)) return null;
  if (save.lastResult?.replaySeed !== undefined) {
    if (!integer(save.lastResult.replaySeed, 0, 0xffffffff)) return null;
    try {
      const board = runBoard(save);
      save.lastResult = simulate(board, save.opponent, save.lastResult.replaySeed);
    } catch { return null; }
  }
  return save;
}

// A recorded rival saved before the field shrank can stand on rows that no longer
// exist: it shows off the board and can't be fought. Swap in this round's AI board.
function fitOpponent(storage, save) {
  if (save.phase === 'resolve' || !Array.isArray(save.opponent?.units) || fitsField(save.opponent)) return save;
  const next = { ...save, opponent: roundOpponent(save), match: { source: 'ai', id: null, seed: null } };
  next.opponentLabel = opponentLabelFor(next.opponent);
  return validSave(next) ? commit(storage, next) : save;
}

export function openSave(storage, seedSource = randomSeed) {
  const make = () => freshRun(seedSource() || 1);
  const raw = storage.getItem(SAVE_KEY);
  if (raw == null) return commit(storage, make());
  const parsed = tryParse(raw);
  if (restoreReplay(parsed)) return fitOpponent(storage, parsed);
  const upgraded = upgradeAutobattler(parsed);
  if (upgraded) return commit(storage, upgraded);
  archiveOnce(storage, raw);
  const backup = storage.getItem(BACKUP_KEY);
  const recovered = tryParse(backup);
  if (backup && backup !== raw) {
    const previous = restoreReplay(recovered) || upgradeAutobattler(recovered);
    if (previous) return commit(storage, previous);
  }
  return commit(storage, make());
}

export function writeSave(storage, save) {
  return commit(storage, save);
}

export function updateSettings(save, patch) {
  return { ...save, settings: { ...save.settings, ...patch } };
}

export function dismissCoach(save) {
  return { ...save, coachSeen: true };
}

export { freshRun, restart };
