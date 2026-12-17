import { ECONOMY, COLORS, UNITS, capFor, cardById } from './roster.mjs';
import { countColors, teamTraits } from './traits.mjs';
import { MAX_ARTIFACTS, artifactAllowance, isEquipment, isRelic } from './artifacts.mjs';
import { manaBudgetFor, maxLevelFor, maxRound, rosterProblem } from './plausible.mjs';
import { minRerollCost } from './planes.mjs';

export const BOARD_COUNT = 8;
export const BALANCE_MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000;
export const BALANCE_ROW_CAP = 2000;
export const FLAG_MIN_SAMPLES = 8;
export const FLAG_PLACEMENT_DELTA = 1;
export const FLAG_TOP4_DELTA = 0.15;
const MAX_PAYLOAD_BYTES = 12000;
const PII_KEYS = new Set(['playerid', 'player_id', 'displayname', 'display_name', 'ip', 'email', 'password', 'cf-connecting-ip']);

export const PLACEMENT_DEFINITION = 'A run faces up to 8 boards, like an 8-player lobby. Placement is 1 through 8. Boards cleared is the round on a gauntlet win, and one less than the round reached otherwise. Placement is 9 minus boards cleared, clamped to 1 through 8: clearing all 8 boards is 1st, and clearing none is 8th. Top 4 means placement 1 to 4, which is 5 or more boards cleared.';

export function placementFor(round, phase) {
  const roundNumber = Number.isInteger(round) ? round : 1;
  const roundReached = Math.max(1, Math.min(16, roundNumber));
  const boardsCleared = phase === 'victory'
    ? Math.min(BOARD_COUNT, roundReached)
    : Math.max(0, Math.min(BOARD_COUNT, roundReached - 1));
  return {
    placement: Math.max(1, Math.min(BOARD_COUNT, BOARD_COUNT + 1 - boardsCleared)),
    roundReached: phase === 'victory' ? boardsCleared : roundReached,
    boardsCleared,
  };
}

export function breakpointFor(count) {
  if (count >= 6) return 6;
  if (count >= 4) return 4;
  if (count >= 2) return 2;
  return 0;
}

export function hasPersonalData(value) {
  if (Array.isArray(value)) return value.some(hasPersonalData);
  if (!value || typeof value !== 'object') return false;
  for (const [key, child] of Object.entries(value)) {
    if (PII_KEYS.has(String(key).toLowerCase())) return true;
    if (hasPersonalData(child)) return true;
  }
  return false;
}

function shopRow(cardId, buys, sells, onBoard, star) {
  return {
    cardId,
    buys,
    sells,
    onBoard: onBoard ? 1 : 0,
    star2: star >= 2 ? 1 : 0,
    star3: star >= 3 ? 1 : 0,
  };
}

export function payloadFromRun(state) {
  const phase = state.phase === 'victory' || state.phase === 'defeat' ? state.phase : 'abandon';
  const place = placementFor(state.round, phase);
  // Artifacts ride in the summary's item slots: a creature's equipment, the board's relics.
  const units = (state.board || []).map(unit => ({ cardId: unit.cardId, star: unit.star, items: isEquipment(unit.gear) ? [unit.gear] : [] }));
  const traits = teamTraits(state.board || [], state.commander)
    .map(trait => ({ color: trait.color, count: trait.count, breakpoint: breakpointFor(trait.count) }))
    .filter(trait => trait.breakpoint > 0);
  const ledger = state.ledger || { buys: {}, sells: {}, stars: {} };
  const ids = new Set([
    ...Object.keys(ledger.buys || {}),
    ...Object.keys(ledger.sells || {}),
    ...units.map(unit => unit.cardId),
  ]);
  const shop = [...ids].map(cardId => {
    const onBoard = units.some(unit => unit.cardId === cardId);
    const boardStar = units.filter(unit => unit.cardId === cardId).reduce((best, unit) => Math.max(best, unit.star), 0);
    const star = Math.max(ledger.stars?.[cardId] || 0, boardStar);
    return shopRow(cardId, ledger.buys?.[cardId] || 0, ledger.sells?.[cardId] || 0, onBoard, star);
  });
  return {
    runId: state.runId,
    phase,
    round: state.round,
    ...place,
    board: { units, items: (state.artifacts || []).filter(isRelic) },
    traits,
    shop,
  };
}

export function runHasProgress(state) {
  if (!state) return false;
  if (state.phase === 'victory' || state.phase === 'defeat' || state.phase === 'resolve') return true;
  if ((state.round || 1) > 1) return true;
  if (state.board?.length || state.bench?.length) return true;
  return Object.values(state.ledger?.buys || {}).some(count => count > 0);
}

export function validateBalance(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'A run summary is required.' };
  if (hasPersonalData(input)) return { ok: false, error: 'Personal data is not accepted.' };
  if (JSON.stringify(input).length > MAX_PAYLOAD_BYTES) return { ok: false, error: 'That summary is too large.' };
  if (typeof input.runId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.runId)) {
    return { ok: false, error: 'Invalid run.' };
  }
  if (input.phase !== 'victory' && input.phase !== 'defeat' && input.phase !== 'abandon') {
    return { ok: false, error: 'Invalid run ending.' };
  }
  if (!Number.isInteger(input.round) || input.round < 1 || input.round > maxRound()) return { ok: false, error: 'That round is not playable.' };
  // A win only counts from the last round on, so an earlier victory was never played.
  if (input.phase === 'victory' && input.round < ECONOMY.roundsToWin) return { ok: false, error: 'Invalid run ending.' };
  const place = placementFor(input.round, input.phase);
  const board = input.board;
  if (!board || !Array.isArray(board.units) || !Array.isArray(board.items)) return { ok: false, error: 'A board summary is required.' };
  if (board.items.length > MAX_ARTIFACTS || !board.items.every(isRelic) || new Set(board.items).size !== board.items.length) return { ok: false, error: 'Those relics are not playable.' };
  if (board.units.length > Math.min(16, capFor(maxLevelFor(input.round)))) return { ok: false, error: 'That board has too many creatures.' };
  const units = [];
  const worn = new Set();
  for (const unit of board.units) {
    if (!unit || typeof unit !== 'object') return { ok: false, error: 'A creature on the board is invalid.' };
    let card;
    try { card = cardById(unit.cardId); } catch { return { ok: false, error: 'Unknown creature.' }; }
    if (![1, 2, 3].includes(unit.star)) return { ok: false, error: card.name + ' has an illegal star level.' };
    if (!Array.isArray(unit.items) || unit.items.length > 1 || !unit.items.every(isEquipment)) return { ok: false, error: 'That equipment is not playable.' };
    if (unit.items.some(id => worn.has(id))) return { ok: false, error: 'That equipment is not playable.' };
    for (const id of unit.items) worn.add(id);
    units.push({ cardId: card.id, star: unit.star, items: [...unit.items] });
  }
  // A board carries no more artifacts than the Caches opened by its round.
  if (worn.size + board.items.length > artifactAllowance(input.round)) return { ok: false, error: 'Those relics are not playable.' };
  const problem = rosterProblem(units, input.round);
  if (problem) return { ok: false, error: problem };
  if (!Array.isArray(input.traits) || input.traits.length > 5) return { ok: false, error: 'Traits are invalid.' };
  const pips = countColors(units);
  const seenColors = new Set();
  const traits = [];
  for (const trait of input.traits) {
    if (!trait || !COLORS.includes(trait.color) || seenColors.has(trait.color)) return { ok: false, error: 'Traits are invalid.' };
    if (!Number.isInteger(trait.count) || trait.count < 2 || trait.count > 25) return { ok: false, error: 'Traits are invalid.' };
    // A commander can add virtual pips (at most one per color), so a trait cannot sit far above what the creatures make.
    if (trait.count > pips[trait.color] + COLORS.length) return { ok: false, error: 'Traits are invalid.' };
    seenColors.add(trait.color);
    traits.push({ color: trait.color, count: trait.count, breakpoint: breakpointFor(trait.count) });
  }
  if (!Array.isArray(input.shop) || input.shop.length > UNITS.length) return { ok: false, error: 'Shop stats are invalid.' };
  const seenCards = new Set();
  const shop = [];
  // Every shop roll shows shopSize offers and each reroll after the free one costs mana (1 at the least, on Ravnica), so a run
  // has a hard ceiling on how many purchases it can make (selling refunds in full, so mana alone is no limit).
  const slots = ECONOMY.shopSize * (input.round + Math.floor(manaBudgetFor(input.round) / minRerollCost(ECONOMY.rerollCost)));
  let totalBuys = 0;
  for (const row of input.shop) {
    let card;
    try { card = cardById(row?.cardId); } catch { return { ok: false, error: 'Unknown creature.' }; }
    if (seenCards.has(card.id)) return { ok: false, error: 'Shop stats repeat a creature.' };
    if (![row.buys, row.sells].every(value => Number.isInteger(value) && value >= 0 && value <= 400) || row.sells > row.buys) {
      return { ok: false, error: 'Shop counts are invalid.' };
    }
    totalBuys += row.buys;
    if (totalBuys > slots) return { ok: false, error: 'Shop counts are invalid.' };
    seenCards.add(card.id);
    const onBoard = units.some(unit => unit.cardId === card.id);
    const star = Math.max(row.star3 ? 3 : row.star2 ? 2 : 1, ...units.filter(unit => unit.cardId === card.id).map(unit => unit.star));
    shop.push({
      cardId: card.id,
      buys: row.buys,
      sells: row.sells,
      onBoard: onBoard ? 1 : 0,
      star2: star >= 2 || row.star2 === 1 ? 1 : 0,
      star3: star >= 3 || row.star3 === 1 ? 1 : 0,
    });
  }
  return {
    ok: true,
    run: {
      runId: input.runId,
      phase: input.phase,
      ...place,
      verified: 0,
      units,
      items: [...board.items],
      traits,
      shop,
    },
  };
}

export function judgeVerified(run, matches) {
  const verifiedMatches = (matches || []).filter(match => match && (match.winner === 'A' || match.winner === 'B' || match.winner === 'draw'));
  if (!verifiedMatches.length) return { ...run, verified: 0 };
  const maxRound = Math.max(...verifiedMatches.map(match => match.round));
  const wins = verifiedMatches.filter(match => match.winner === 'A').length;
  const plausible = run.roundReached <= maxRound + 1 && run.boardsCleared <= wins + 1;
  return { ...run, verified: plausible ? 1 : 0 };
}

function mean(values) {
  if (!values.length) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function rate(count, total) {
  if (!total) return 0;
  return count / total;
}

export function aggregateBalance(runs) {
  const list = runs || [];
  const total = list.length;
  const verified = list.filter(run => run.verified === 1).length;
  const unitStats = UNITS.map(card => {
    const played = list.filter(run => run.units.some(unit => unit.cardId === card.id));
    const samples = played.length;
    const top4 = played.filter(run => run.placement <= 4).length;
    return {
      id: card.id,
      name: card.name,
      samples,
      pickRate: rate(samples, total),
      avgPlacement: samples ? mean(played.map(run => run.placement)) : 0,
      top4Rate: rate(top4, samples),
    };
  });
  const traits = [];
  for (const color of COLORS) {
    for (const breakpoint of [2, 4, 6]) {
      const played = list.filter(run => run.traits.some(trait => trait.color === color && trait.breakpoint >= breakpoint));
      const samples = played.length;
      traits.push({
        color,
        breakpoint,
        samples,
        pickRate: rate(samples, total),
        avgPlacement: samples ? mean(played.map(run => run.placement)) : 0,
        top4Rate: rate(played.filter(run => run.placement <= 4).length, samples),
      });
    }
  }
  const shop = UNITS.map(card => {
    const bought = list.filter(run => run.shop.some(row => row.cardId === card.id && row.buys > 0));
    const samples = bought.length;
    const rows = bought.map(run => run.shop.find(row => row.cardId === card.id));
    return {
      id: card.id,
      name: card.name,
      samples,
      buys: rows.reduce((sum, row) => sum + row.buys, 0),
      sells: rows.reduce((sum, row) => sum + row.sells, 0),
      boardRate: rate(rows.filter(row => row.onBoard === 1).length, samples),
      star2Rate: rate(rows.filter(row => row.star2 === 1).length, samples),
      star3Rate: rate(rows.filter(row => row.star3 === 1).length, samples),
    };
  });
  return {
    placement: PLACEMENT_DEFINITION,
    runs: { total, verified, unverified: total - verified },
    units: unitStats,
    traits,
    items: [],
    shop,
    flags: flagOutliers(unitStats),
  };
}

export function flagOutliers(units, options = {}) {
  const minSamples = options.minSamples ?? FLAG_MIN_SAMPLES;
  const placementDelta = options.placementDelta ?? FLAG_PLACEMENT_DELTA;
  const top4Delta = options.top4Delta ?? FLAG_TOP4_DELTA;
  const eligible = (units || []).filter(unit => unit.samples >= minSamples);
  const placementMean = mean(eligible.map(unit => unit.avgPlacement));
  const top4Mean = mean(eligible.map(unit => unit.top4Rate));
  const over = [];
  const under = [];
  if (eligible.length >= 2) {
    for (const unit of eligible) {
      if (unit.avgPlacement <= placementMean - placementDelta) over.push({ id: unit.id, metric: 'placement', value: unit.avgPlacement, mean: placementMean, samples: unit.samples });
      else if (unit.avgPlacement >= placementMean + placementDelta) under.push({ id: unit.id, metric: 'placement', value: unit.avgPlacement, mean: placementMean, samples: unit.samples });
      if (unit.top4Rate >= top4Mean + top4Delta) over.push({ id: unit.id, metric: 'top4', value: unit.top4Rate, mean: top4Mean, samples: unit.samples });
      else if (unit.top4Rate <= top4Mean - top4Delta) under.push({ id: unit.id, metric: 'top4', value: unit.top4Rate, mean: top4Mean, samples: unit.samples });
    }
  }
  return { minSamples, placementDelta, top4Delta, over, under };
}
