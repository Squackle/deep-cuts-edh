import { validEvolutions } from './evolutions.mjs';
import { boardSkin } from './boards.mjs';
import { isCommander } from './commanders.mjs';
import { ECONOMY, RULES_VERSION, capFor, cardById } from './roster.mjs';
import { simulate } from './simulate.mjs';
import { teamTraits } from './traits.mjs';
import { artifactAllowance, isEquipment, isRelic } from './artifacts.mjs';
import { isPlane } from './planes.mjs';
import { maxRound, rosterProblem } from './plausible.mjs';

export const PLAYER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Ids from JSON bodies can be arrays or objects that print like an id, so check the type too.
export function isId(value) {
  return typeof value === 'string' && PLAYER_ID.test(value);
}

const INSTANCE = /^[A-Za-z0-9_-]{1,40}$/;
const BAD_NAME = /\b(fuck|shit|cunt|nigg(?:er|a)|faggot|bitch)(?:s|es|ed|er|ers|ing|y|ty|head|face)?\b/i;
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't' };
export const SNAPSHOT_KEEP = 40;
export const SNAPSHOT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const MAX_BOARD_BYTES = 8000;

export function anonName(playerId) {
  const n = Number.parseInt(String(playerId).replace(/-/g, '').slice(0, 4), 16) % 10000;
  return 'Planeswalker #' + String(Number.isFinite(n) ? n : 0).padStart(4, '0');
}

function stripTags(input) {
  let out = '';
  for (let i = 0; i < input.length; i += 1) {
    if (input[i] !== '<') { out += input[i]; continue; }
    const close = input.indexOf('>', i + 1);
    if (close < 0) return out;
    i = close;
  }
  return out;
}

export function sanitizeName(input) {
  if (typeof input !== 'string') return null;
  // NFKC folds full-width and styled letters to plain ones so they cannot dodge the word list.
  // Cut by whole characters, never through the middle of a surrogate pair.
  const cleaned = Array.from(stripTags(input.normalize('NFKC')).replace(/[^\p{L}\p{N} '.-]/gu, '').trim()).slice(0, 24).join('').trim();
  if (cleaned.length < 2 || BAD_NAME.test(cleaned) || BAD_NAME.test(cleaned.replace(/[0-9]/g, digit => LEET[digit] || digit))) return null;
  return cleaned;
}

export function validateBoard(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'A board object is required.' };
  if (JSON.stringify(input).length > MAX_BOARD_BYTES) return { ok: false, error: 'That board is too large.' };
  if (input.rulesVersion !== undefined && input.rulesVersion !== RULES_VERSION) return { ok: false, error: 'Update Mana Legends before posting a board.' };
  const round = input.round;
  const level = input.level;
  if (!Number.isInteger(round) || round < 1 || round > maxRound()) return { ok: false, error: 'That round is not playable.' };
  if (!Number.isInteger(level) || level < 2 || level > 7) return { ok: false, error: 'That level is not playable.' };
  if (!Array.isArray(input.units) || input.units.length < 1) return { ok: false, error: 'The board needs at least one creature.' };
  if (input.units.length > capFor(level) || input.units.length > ECONOMY.cols * ECONOMY.rows) {
    return { ok: false, error: 'That board has more creatures than the level allows.' };
  }
  const seen = new Set();
  const cells = new Set();
  const worn = new Set();
  const units = [];
  for (const unit of input.units) {
    if (!unit || typeof unit !== 'object') return { ok: false, error: 'A creature on the board is invalid.' };
    if (typeof unit.instanceId !== 'string' || !INSTANCE.test(unit.instanceId) || seen.has(unit.instanceId)) {
      return { ok: false, error: 'A creature id is invalid.' };
    }
    let card;
    try { card = cardById(unit.cardId); } catch { return { ok: false, error: 'Unknown creature.' }; }
    if (![1, 2, 3].includes(unit.star)) return { ok: false, error: card.name + ' has an illegal star level.' };
    if (!Number.isInteger(unit.col) || !Number.isInteger(unit.row) || unit.col < 0 || unit.row < 0 || unit.col >= ECONOMY.cols || unit.row >= ECONOMY.rows) {
      return { ok: false, error: card.name + ' is off the board.' };
    }
    const cell = unit.col + ':' + unit.row;
    if (cells.has(cell)) return { ok: false, error: 'Two creatures share a cell.' };
    if (unit.gear !== undefined && (!isEquipment(unit.gear) || worn.has(unit.gear))) return { ok: false, error: card.name + ' has equipment it cannot wear.' };
    seen.add(unit.instanceId);
    cells.add(cell);
    const entry = { instanceId: unit.instanceId, cardId: card.id, star: unit.star, col: unit.col, row: unit.row };
    if (unit.gear !== undefined) { worn.add(unit.gear); entry.gear = unit.gear; }
    units.push(entry);
  }
  // Relics: known, once each. A board carries no more artifacts than the
  // Caches opened by its round (one each at rounds 3, 5 and 7).
  const relics = input.relics === undefined ? [] : input.relics;
  if (!Array.isArray(relics) || !relics.every(isRelic) || new Set(relics).size !== relics.length) return { ok: false, error: 'Those relics are not playable.' };
  if (worn.size + relics.length > artifactAllowance(round)) return { ok: false, error: 'That board has more artifacts than its round allows.' };
  // A board no run could have built: more copies than the pool holds, more mana than a run earns, a level it cannot reach.
  const problem = rosterProblem(units, round, level);
  if (problem) return { ok: false, error: problem };
  if (input.commander !== undefined && input.commander !== null && !isCommander(input.commander)) return { ok: false, error: 'Unknown commander.' };
  const board = { round, level, rulesVersion: RULES_VERSION, units, traits: teamTraits(units, input.commander) };
  if (isCommander(input.commander)) board.commander = input.commander;
  if (relics.length) board.relics = [...relics];
  // Commander evolutions: this commander's, one per tier, no more than the round has offered.
  if (input.evolutions !== undefined) {
    const kept = Array.isArray(input.evolutions) ? validEvolutions(board.commander, input.evolutions, round) : [];
    if (!Array.isArray(input.evolutions) || kept.length !== input.evolutions.length) return { ok: false, error: 'Those commander evolutions are not playable.' };
    if (kept.length) board.evolutions = kept;
  }
  // The run's plane rides along when it is a known one: simulate() reads its combat
  // twist, so the stored board replays the same fight. Anything else is dropped.
  if (isPlane(input.plane)) board.plane = input.plane;
  // A board color is cosmetic: a known one rides along, anything else is dropped.
  if (boardSkin(input.skin)) board.skin = input.skin;
  return { ok: true, board };
}

export function pickOpponent(rows, playerId, round, level, rng = Math.random) {
  // A snapshot is selectable once per opponent. Repeated uploads cannot
  // buy more chances in the draw. Prefer the nearest level, then freshness.
  const candidates = rows.filter(row => row.playerId !== playerId && row.round === round &&
    Math.abs(row.level - level) <= 1 && row.board?.rulesVersion === RULES_VERSION &&
    row.board.round === round && row.board.level === row.level && isCommander(row.board.commander));
  candidates.sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level) || b.createdAt - a.createdAt);
  const seen = new Set(), pool = [];
  for (const row of candidates) {
    if (pool.length === 15 || (pool.length && Math.abs(row.level - level) > Math.abs(pool[0].level - level))) break;
    if (seen.has(row.playerId) || !validateBoard(row.board).ok) continue;
    seen.add(row.playerId);
    pool.push(row);
  }
  if (!pool.length) return null;
  return pool[Math.floor(rng() * pool.length)] || null;
}

export function rankLeaderboard(rows) {
  return [...rows].sort((a, b) => (b.bestRound - a.bestRound) || (b.wins - a.wins) || (a.updatedAt - b.updatedAt));
}

export function pruneSnapshots(rows, { now, round, level, keep = SNAPSHOT_KEEP, maxAgeMs = SNAPSHOT_MAX_AGE_MS }) {
  const expired = new Set(rows.filter(row => now - row.createdAt > maxAgeMs).map(row => row.id));
  const bucket = rows
    .filter(row => !expired.has(row.id) && row.round === round && row.level === level)
    .sort((a, b) => b.createdAt - a.createdAt || b.id - a.id);
  for (const row of bucket.slice(keep)) expired.add(row.id);
  return rows.filter(row => !expired.has(row.id));
}

export function verifyFight(boardA, boardB, seed) {
  const result = simulate(boardA, boardB, seed >>> 0);
  return {
    winner: result.winner,
    healthLoss: result.healthLoss,
    survivors: result.survivors,
    round: result.round,
    ticks: result.ticks,
  };
}
