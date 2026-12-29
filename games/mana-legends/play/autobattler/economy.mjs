import { CENTER_OUT, ECONOMY, MAX_LEVEL, RULES_VERSION, UNITS, capFor, cardById, copiesForStar, incomeFor, interestFor, levelRow, poolMax, sellValue, shopOdds } from './roster.mjs';
import { mixSeed, mulberry32 } from './rng.mjs';
import { COMMANDERS, commanderById, commanderFit, isCommander, treasureFor } from './commanders.mjs';
import { TREASURE_CAP, fitsField, reachOf, simulate } from './simulate.mjs';
import { teamTraits } from './traits.mjs';
import { isPlane, planeById, planeFor, planeIncome, planeLevelCost, planeRerollCost, planeRivalStars } from './planes.mjs';
import { drawLineup, lineupCards } from './lineup.mjs';
import { evolutionById, evolutionOffer, evolutionsAllowed, rivalEvolutions, validEvolutions } from './evolutions.mjs';
import { CACHE_ROUNDS, MAX_ARTIFACTS, artifactById, cacheOffer, isEquipment, isRelic, opponentArtifacts, relicIncome, relicXp } from './artifacts.mjs';
import { bossMoveFor } from './bosses.mjs';
import { bargainById, bargainFor } from './bargains.mjs';

function ok(state, notice = '') {
  // A legacy save may have more recruits than fit the new reserve. Bring
  // them back in order as soon as a place opens, without minting new copies.
  while (state.waiting?.length && state.bench.length < ECONOMY.benchSize) {
    const unit = state.waiting.shift();
    state.bench.push(unit);
    notice += ' ' + cardById(unit.cardId).name + ' returned to the bench.';
  }
  return { ok: true, state, notice, error: '' };
}
function fail(previous, error) {
  return { ok: false, state: previous, notice: '', error };
}

export function emptyPool() {
  return Object.fromEntries(UNITS.map(card => [card.id, poolMax(card)]));
}

function pickTier(rng, level) {
  const odds = shopOdds(level);
  let roll = rng() * 100;
  for (let i = 0; i < odds.length; i++) {
    roll -= odds[i];
    if (roll < 0) return i + 1;
  }
  for (let i = odds.length - 1; i >= 0; i--) if (odds[i] > 0) return i + 1;
  return 1;
}

// A creature you hold below 3 stars is this many times as likely as any other
// of its cost to fill a shop slot. With fifty creatures a copy is harder to
// find than with thirty; this keeps merges about as common as in 2.6
// (measured with tools/balance-sim.mjs). Copies still come from the pool.
export const FAMILIAR_WEIGHT = 3;

// One shop roll never shows more than this many copies of a creature. A pair
// still lets a single roll make a 2-star; a third copy goes to another creature.
export const SHOP_COPY_CAP = 2;

// From round CHASE_ROUND, each shop roll has CHASE_CHANCE to put a copy of your
// costliest 2-star creature in the last slot, so a 3-star stays reachable late
// in a run. A cost 4 or 5 chase shows a pair (2.21).
export const CHASE_ROUND = 5;
export const CHASE_CHANCE = 0.5;

function offerFrom(rng, pool, level, held = new Set(), cards = UNITS, full = new Set()) {
  const first = pickTier(rng, level);
  for (let step = 0; step < 5; step++) {
    const tier = ((first - 1 + step) % 5) + 1;
    const choices = cards.filter(card => card.cost === tier && pool[card.id] > 0 && !full.has(card.id));
    if (!choices.length) continue;
    // One draw either way: with nothing held this is a plain uniform pick.
    const weights = choices.map(card => (held.has(card.id) ? FAMILIAR_WEIGHT : 1));
    let roll = rng() * weights.reduce((sum, weight) => sum + weight, 0);
    let card = choices[choices.length - 1];
    for (let index = 0; index < choices.length; index++) {
      roll -= weights[index];
      if (roll < 0) { card = choices[index]; break; }
    }
    pool[card.id] -= 1;
    return { cardId: card.id, sold: false };
  }
  return { cardId: null, sold: true };
}

function restoreOffer(state, offer) {
  if (!offer?.cardId || offer.sold) return;
  const card = cardById(offer.cardId);
  state.pool[card.id] = Math.min(poolMax(card), (state.pool[card.id] || 0) + 1);
}

export function rollShop(state) {
  for (const offer of state.shop || []) restoreOffer(state, offer);
  const rng = mulberry32(mixSeed(state.seed, state.round * 10000 + state.shopRolls));
  const held = new Set([...(state.board || []), ...(state.bench || [])].filter(unit => unit.star < 3).map(unit => unit.cardId));
  // Only the run's lineup is offered (every creature for a run saved before lineups).
  const cards = lineupCards(state.lineup);
  // Same draws as before; a creature already shown SHOP_COPY_CAP times is left
  // out of the later slots, which take another creature of that cost.
  const shown = {};
  const full = new Set();
  state.shop = Array.from({ length: ECONOMY.shopSize }, () => {
    const offer = offerFrom(rng, state.pool, state.level, held, cards, full);
    if (offer.cardId && (shown[offer.cardId] = (shown[offer.cardId] || 0) + 1) >= SHOP_COPY_CAP) full.add(offer.cardId);
    return offer;
  });
  // Give the opening shop a visible pair, then let one early natural roll
  // complete a pair the player actually kept. Never print extra pool copies.
  const seen = new Set(state.shop.map(offer => offer.cardId));
  let target;
  let pair = false;
  if (state.round === 1 && state.shopRolls === 0 && seen.size === ECONOMY.shopSize) {
    target = state.shop[0].cardId;
  } else if (state.shopRolls === 0 && (state.round === 2 ||
    (state.round === 4 && ![...state.board, ...state.bench].some(unit => unit.star > 1)))) {
    // A player still waiting for a first upgrade gets a second chance at
    // a held pair before the midgame. Locked offers and paid rolls stay intact.
    const held = [...state.board, ...state.bench].filter(unit => unit.star === 1);
    target = held.find(unit => !seen.has(unit.cardId) && held.filter(other => other.cardId === unit.cardId).length === 2)?.cardId;
  }
  if (!target && state.round >= CHASE_ROUND) {
    const chase = [...state.board, ...state.bench].filter(unit => unit.star === 2)
      .map(unit => cardById(unit.cardId))
      .filter(card => state.pool[card.id] > 0 && !seen.has(card.id) && cards.some(entry => entry.id === card.id))
      .sort((a, b) => b.cost - a.cost || (a.id < b.id ? -1 : 1))[0];
    if (chase && rng() < CHASE_CHANCE) { target = chase.id; pair = chase.cost >= 4; }
  }
  if (target && state.pool[target] > 0) {
    restoreOffer(state, state.shop.at(-1));
    state.pool[target]--;
    state.shop[state.shop.length - 1] = { cardId: target, sold: false };
  }
  // A cost 4 or 5 chase shows a pair, in the last two slots.
  if (pair && state.pool[target] > 0) {
    restoreOffer(state, state.shop.at(-2));
    state.pool[target]--;
    state.shop[state.shop.length - 2] = { cardId: target, sold: false };
  }
  return state;
}

export function toBoard(units, round, level, commander = null, relics = [], plane = null, evolutions = []) {
  const placed = units.map(unit => {
    const entry = { instanceId: unit.instanceId, cardId: unit.cardId, star: unit.star, col: unit.col, row: unit.row };
    if (isEquipment(unit.gear)) entry.gear = unit.gear;
    return entry;
  });
  const board = { round, level, rulesVersion: RULES_VERSION, units: placed, traits: teamTraits(placed, commander) };
  if (isCommander(commander)) board.commander = commander;
  const held = relics.filter(isRelic);
  if (held.length) board.relics = held;
  // The plane rides with the board so a replay applies the same combat twist.
  if (isPlane(plane)) board.plane = plane;
  // Commander evolutions ride with the board so a replay fights the same way.
  const evolved = validEvolutions(board.commander, evolutions, round);
  if (evolved.length) board.evolutions = evolved;
  return board;
}

// ----- artifacts -----
// The run's relics (they sit in the rack) and its equipment that no creature
// wears (it waits in the rack too). Equipment on a creature is unit.gear.
export function relicsOf(state) {
  return (state.artifacts || []).filter(isRelic);
}
export function looseGear(state) {
  const worn = new Set([...state.board, ...state.bench].map(unit => unit.gear).filter(Boolean));
  return (state.artifacts || []).filter(id => isEquipment(id) && !worn.has(id));
}
// The board this run fights with.
export function runBoard(state) {
  return toBoard(state.board, state.round, state.level, state.commander, relicsOf(state), state.plane, state.evolutions || []);
}
// ----- commander evolutions -----
// After fights 3 and 6 the commander evolves: as the next round starts the run
// offers its two upgrades for that tier, and the fight waits for a pick.
export function openEvolution(state) {
  const held = state.evolutions || [];
  const tier = held.length + 1;
  state.evolution = state.phase === 'shop' && tier <= evolutionsAllowed(state.round) && evolutionOffer(state.commander, tier).length
    ? { tier, offer: evolutionOffer(state.commander, tier) }
    : null;
}

export function pickEvolution(previous, id) {
  if (!previous.evolution?.offer?.includes(id)) return fail(previous, 'That evolution is not on offer.');
  const state = structuredClone(previous);
  state.evolutions = [...(state.evolutions || []), id];
  state.evolution = null;
  const option = evolutionById(id);
  return ok(state, commanderById(state.commander).name + ' evolves: ' + option.name + '. ' + option.text);
}
// Opens the Artifact Cache when a round that has one begins.
function openCache(state) {
  const owned = state.artifacts || [];
  state.cache = CACHE_ROUNDS.includes(state.round) && owned.length < MAX_ARTIFACTS
    ? { round: state.round, offer: cacheOffer(state.seed, state.round, owned) }
    : null;
}

export function pickArtifact(previous, id) {
  if (!previous.cache?.offer?.includes(id)) return fail(previous, 'That artifact is not in the Cache.');
  if ((previous.artifacts || []).length >= MAX_ARTIFACTS) return fail(previous, 'You hold ' + MAX_ARTIFACTS + ' artifacts already.');
  const state = structuredClone(previous);
  state.artifacts = [...(state.artifacts || []), id];
  state.cache = null;
  const artifact = artifactById(id);
  return ok(state, isEquipment(id) ? artifact.name + ' is yours. Drag it onto a creature to equip it.' : artifact.name + ' is yours. ' + artifact.text);
}

// Equip one piece of equipment onto a board or bench creature. It moves off
// whatever wore it before; a creature wears one piece at a time.
export function equip(previous, artifactId, instanceId) {
  if (!isEquipment(artifactId) || !(previous.artifacts || []).includes(artifactId)) return fail(previous, 'You do not hold that equipment.');
  const state = structuredClone(previous);
  const all = [...state.board, ...state.bench];
  const target = all.find(unit => unit.instanceId === instanceId);
  if (!target) return fail(previous, 'Choose a creature to equip.');
  if (target.gear === artifactId) return ok(state);
  for (const unit of all) if (unit.gear === artifactId) delete unit.gear;
  const swapped = target.gear;
  target.gear = artifactId;
  const name = artifactById(artifactId).name;
  return ok(state, name + ' equipped to ' + cardById(target.cardId).name + '.' + (swapped ? ' ' + artifactById(swapped).name + ' goes back to the rack.' : ''));
}

export function unequip(previous, instanceId) {
  const state = structuredClone(previous);
  const unit = [...state.board, ...state.bench].find(entry => entry.instanceId === instanceId);
  if (!unit?.gear) return fail(previous, 'That creature has no equipment.');
  const name = artifactById(unit.gear).name;
  delete unit.gear;
  return ok(state, name + ' goes back to the rack.');
}

// The AI's board for a round. It picks its commander first and then shops for
// that commander's plan, the way a player would: matching colors and fits are
// weighted up, copies are merged into stars as the rounds go on, and the board
// is set out by role (tough melee in front, ranged and support behind).
// Round 8 is the boss: a full board with more stars.
export const BOSS_ROUND = ECONOMY.roundsToWin;

const OPENING_SKIP = new Set(['edgar-markov', 'rafiq']);

export function opponentPlan(seed, round) {
  const rng = mulberry32(mixSeed(seed, 800000 + round));
  // The commander is drawn first so the rest of the draw stays stable per round.
  // Edgar's tokens and Rafiq's exalted bonus swing a 3-creature opening too far,
  // so the first fight draws from the other four.
  const choices = round === 1 ? COMMANDERS.filter(c => !OPENING_SKIP.has(c.id)) : COMMANDERS;
  const commander = choices[Math.floor(rng() * choices.length)].id;
  return { rng, commander };
}

// The AI's strength per round: its level (how many creatures it fields), the
// mana it builds with, and how many of its creatures start at 2 stars. The
// curve follows a player who levels on schedule and merges a pair or two, so
// a careful run can win while a careless one falls behind from round 3.
// Measured with tools/balance-sim.mjs; see docs/BALANCE-2.2.md. In 2.10 runs
// draw from a smaller lineup and merge more, so the boss fields one more 2-star.
// In 2.18 the boss gets a marked move (bosses.mjs) and one fewer 2-star.
export const OPPONENT_CURVE = [
  null,
  { level: 2, mana: 3, stars: 0 },
  { level: 3, mana: 7, stars: 0 },
  { level: 3, mana: 10, stars: 0 },
  { level: 4, mana: 11, stars: 0 },
  { level: 4, mana: 12, stars: 1 },
  { level: 4, mana: 16, stars: 1 },
  { level: 5, mana: 20, stars: 1 },
  { level: 6, mana: 24, stars: 3 },
];

// Practice is offline, unrewarded and deliberately forgiving while learning.
// Use the same planner, but ease in the first upgraded rival at the boss.
// The rival recruits from the run's lineup, the same creatures the player sees.
// options.elite fields this round's rival with one more upgraded creature (and
// it pays ELITE_REWARD when beaten); options.commander swaps the rival's commander (the round 7 showdown).
export function buildOpponent(seed, round, mode = 'expedition', plane = null, lineup = null, options = {}) {
  const plan = opponentPlan(seed, round);
  const { rng } = plan;
  const commander = isCommander(options.commander) ? options.commander : plan.commander;
  const boss = round >= BOSS_ROUND;
  const elite = options.elite === true && ELITE_ROUNDS.includes(round);
  const difficulty = (mode === 'practice' ? Math.max(1, Math.floor(round / 2)) : round);
  const curve = OPPONENT_CURVE[Math.max(1, Math.min(difficulty, OPPONENT_CURVE.length - 1))];
  const level = Math.min(MAX_LEVEL, curve.level);
  const exalted = commanderById(commander)?.passive.kind === 'exalted';
  // Rafiq's AI fields one fewer creature (but stronger) to use its passive.
  const cap = Math.max(1, capFor(level) - (exalted && round >= 3 ? 1 : 0));
  let mana = curve.mana;
  const own = commanderById(commander);
  const colors = new Set(own?.colors || []);
  const chosen = [];
  const roster = lineupCards(lineup);
  let guard = 0;
  while (chosen.length < cap && mana > 0 && guard++ < 60) {
    const tier = pickTier(rng, level);
    // Only costs its level's shop can offer: no round-1 Baneslayer.
    const odds = shopOdds(level);
    const affordable = roster.filter(card => card.cost <= mana && (odds[card.cost - 1] || 0) > 0);
    if (!affordable.length) break;
    const fieldColors = new Set(chosen.flatMap(card => card.colors));
    const weighted = affordable.map(card => {
      let weight = card.cost === tier ? 3 : 1;
      if (card.colors.some(color => colors.has(color))) weight *= 2;
      if (commanderFit(commander, card, { owned: chosen.map(entry => entry.id), colors: fieldColors })) weight *= 2.5;
      if (chosen.some(entry => entry.id === card.id)) weight *= .5;
      return { card, weight };
    });
    const total = weighted.reduce((sum, entry) => sum + entry.weight, 0);
    let roll = rng() * total;
    let card = weighted[weighted.length - 1].card;
    for (const entry of weighted) { roll -= entry.weight; if (roll < 0) { card = entry.card; break; } }
    mana -= card.cost;
    chosen.push(card);
  }
  // Stars come from the curve: the strongest creatures are the upgraded ones.
  // On a plane that pays more mana (Zendikar), one more rival creature is upgraded.
  const stars = curve.stars + planeRivalStars(plane, difficulty) + (elite ? ELITE_STARS : 0);
  const order = chosen.map((card, index) => ({ card, index })).sort((a, b) => b.card.cost - a.card.cost || a.index - b.index);
  const starOf = new Map(order.slice(0, stars).map(entry => [entry.index, 2]));
  // Formation: melee in front by toughness, ranged and support behind.
  const front = [], back = [];
  chosen.forEach((card, index) => (reachOf(card) > 1 ? back : front).push({ card, index }));
  front.sort((a, b) => b.card.toughness - a.card.toughness || b.card.power - a.card.power || (a.card.id < b.card.id ? -1 : 1));
  back.sort((a, b) => b.card.toughness - a.card.toughness || (a.card.id < b.card.id ? -1 : 1));
  const cells = [];
  const slots = [];
  for (let row = 0; row < ECONOMY.rows; row++) for (const col of CENTER_OUT) slots.push({ col, row });
  const take = rows => { const slot = slots.find(entry => rows.includes(entry.row) && !cells.includes(entry)); if (slot) cells.push(slot); return slot; };
  const placed = [];
  for (const entry of front) placed.push({ ...entry, cell: take([0, 1]) || take([0, 1, 2]) });
  for (const entry of back) placed.push({ ...entry, cell: take([2, 1]) || take([0, 1, 2]) });
  const units = placed.map((entry, order) => ({
    instanceId: 'opp-' + round + '-' + order,
    cardId: entry.card.id,
    star: starOf.get(entry.index) || 1,
    col: entry.cell.col,
    row: entry.cell.row,
  }));
  // Artifacts on the same schedule as a player's Cache: equipment on its
  // strongest creatures, relics on the board.
  // Practice eases the artifacts the same way it eases the creatures.
  const artifacts = opponentArtifacts(seed, difficulty);
  const wearers = units.map((unit, index) => ({ unit, index, card: cardById(unit.cardId) }))
    .sort((a, b) => b.unit.star - a.unit.star || b.card.cost - a.card.cost || a.index - b.index);
  artifacts.filter(isEquipment).forEach((id, index) => { if (wearers[index]) wearers[index].unit.gear = id; });
  const board = { round, level, units, traits: teamTraits(units, commander), commander };
  // Rivals evolve on the same schedule as a player, each pick drawn from the seed.
  const evolutions = rivalEvolutions(seed, difficulty, commander);
  if (evolutions.length) board.evolutions = evolutions;
  const relics = artifacts.filter(isRelic);
  if (relics.length) board.relics = relics;
  if (boss) {
    board.boss = true;
    // The boss's own marked move (bosses.mjs).
    const move = bossMoveFor(commander);
    if (move) board.bossMove = move.id;
  }
  if (elite) board.elite = true;
  if (isCommander(options.commander)) board.showdown = true;
  // The rival fights on the same plane, so a combat twist helps both sides.
  if (isPlane(plane)) board.plane = plane;
  return board;
}

// ----- elite encounters and the showdown (2.17) -----
// On rounds 4 and 6 the player may take on an elite instead: the same rival with
// one more upgraded creature, worth extra mana if beaten. Measured with
// tools/balance-sim.mjs --elite: the planner wins round 4 about 70% (93% against
// the usual rival) and round 6 about 59% (78%). Round 7 is the
// showdown: the rival who first beat you comes back (unbeaten, round 6's rival).
export const ELITE_ROUNDS = [4, 6];
export const ELITE_STARS = 1;
export const ELITE_REWARD = 3;
export const SHOWDOWN_ROUND = 7;

// The commander each fight of this run faced, by round (older saves recompute it).
function foeAt(state, round) {
  const saved = Array.isArray(state.foes) ? state.foes[round - 1] : null;
  return isCommander(saved) ? saved : opponentPlan(state.seed, round).commander;
}
export function showdownRival(state) {
  const path = state.record?.path || '';
  const lost = path.slice(0, SHOWDOWN_ROUND - 1).indexOf('L');
  const round = lost >= 0 ? lost + 1 : Math.min(SHOWDOWN_ROUND - 1, Math.max(1, path.length));
  return foeAt(state, round);
}
// This round's AI rival, with the showdown and an elite when chosen.
export function roundOpponent(state, { elite = false } = {}) {
  const options = { elite };
  if (state.round === SHOWDOWN_ROUND) options.commander = showdownRival(state);
  return buildOpponent(state.seed, state.round, state.mode, state.plane, state.lineup, options);
}
export function opponentLabelFor(board) {
  return board?.boss ? 'Boss' : board?.elite ? 'Elite' : board?.showdown ? 'Rival' : 'AI board';
}
export function eliteOffered(state) {
  return state.phase === 'shop' && ELITE_ROUNDS.includes(state.round);
}
// Take on (or turn down) this round's elite. Swaps out a recorded board too.
export function chooseElite(previous, on = true) {
  if (!eliteOffered(previous)) return fail(previous, 'No elite this round.');
  const state = structuredClone(previous);
  state.opponent = roundOpponent(state, { elite: on });
  state.opponentLabel = opponentLabelFor(state.opponent);
  state.match = { source: 'ai', id: null, seed: null };
  return ok(state, on ? 'Elite rival: win for +' + ELITE_REWARD + ' mana.' : '');
}

// ----- bargains (2.19) -----
// Rounds 2 and 5 offer one bargain (bargains.mjs). state.bargain holds the one
// taken this round, { round, id }, until the next round settles it.
export function bargainOffered(state) {
  return state.phase === 'shop' && !!bargainFor(state.seed, state.round);
}
export function bargainTaken(state) {
  const taken = state.bargain;
  return taken && taken.round === state.round ? bargainById(taken.id) : null;
}
// Take this round's bargain, or give it back while what it paid is unspent.
export function chooseBargain(previous, on = true) {
  if (!bargainOffered(previous)) return fail(previous, 'No bargain this round.');
  const deal = bargainById(bargainFor(previous.seed, previous.round));
  const held = bargainTaken(previous);
  if (on === !!held) return ok(previous);
  const state = structuredClone(previous);
  if (on) {
    if (deal.life && state.health <= deal.life) return fail(previous, 'Not enough life for that bargain.');
    state.health -= deal.life || 0;
    state.mana += deal.mana || 0;
    if (deal.xp) { state.xp += deal.xp; state.level = levelRow(state.xp).level; }
    state.bargain = { round: state.round, id: deal.id };
    return ok(state, deal.name + ': ' + deal.text);
  }
  if ((deal.mana || 0) > state.mana) return fail(previous, 'You already spent the mana from that bargain.');
  if (deal.xp) {
    const level = levelRow(state.xp - deal.xp).level;
    if (level < state.level && state.board.length > capFor(level)) return fail(previous, 'Bench a creature first: the XP from that bargain is in use.');
    state.xp -= deal.xp;
    state.level = level;
  }
  state.health += deal.life || 0;
  state.mana -= deal.mana || 0;
  state.bargain = null;
  return ok(state, deal.name + ' given back.');
}

export function freshRun(seed) {
  const safe = (seed >>> 0) || 1;
  const state = {
    version: RULES_VERSION,
    seed: safe,
    runId: crypto.randomUUID(),
    nextId: 1,
    round: 1,
    level: ECONOMY.startLevel,
    xp: ECONOMY.startXp,
    mana: incomeFor(1) + ECONOMY.startBonus,
    health: ECONOMY.startHealth,
    phase: 'shop',
    shopRolls: 0,
    shopLocked: false,
    commander: null,
    pool: emptyPool(),
    shop: [],
    bench: [],
    board: [],
    opponent: null,
    opponentLabel: 'AI board',
    match: { source: 'ai', id: null, seed: null },
    lastResult: null,
    // This run's fights won and lost, and why it ended (null while it goes on).
    // path: one letter per fight, W or L, for the round pips.
    record: { wins: 0, losses: 0, path: '' },
    endReason: null,
    // 'expedition' earns profile rewards and meets recorded boards from other
    // players; 'practice' is offline against the AI and earns nothing.
    mode: 'expedition',
    career: { wins: 0, bestRound: 0 },
    settings: { sound: true, motion: true },
    coachSeen: false,
    ledger: { reported: false, buys: {}, sells: {}, stars: {} },
    // Artifact ids held (at most three) and the Cache's open offer, if any.
    artifacts: [],
    cache: null,
    // The bargain taken this round, if any (2.19).
    bargain: null,
    // Commander evolutions picked so far, in tier order, and the open offer, if any.
    evolutions: [],
    evolution: null,
    // The plane this expedition visits (planes.mjs), rolled from the seed.
    // Runs saved before planes have none and play by the plain rules.
    plane: planeFor(safe),
    // The creatures this run's shops and rivals draw from (lineup.mjs).
    lineup: drawLineup(safe),
  };
  rollShop(state);
  state.opponent = buildOpponent(state.seed, state.round, state.mode, state.plane, state.lineup);
  return state;
}

function completesMerge(state, cardId) {
  const copies = [...state.bench, ...state.board].filter(unit => unit.cardId === cardId && unit.star === 1).length;
  return copies >= 2;
}

function mergeNotice(merges) {
  return merges.map(merge => cardById(merge.cardId).name + ' merges into ' + merge.star + ' stars.').join(' ');
}

export function mergeAll(state) {
  const merges = [];
  let guard = 0;
  while (guard++ < 12) {
    const groups = new Map();
    const all = [
      ...state.bench.map(unit => ({ ...unit, zone: 'bench' })),
      ...state.board.map(unit => ({ ...unit, zone: 'board' })),
    ];
    for (const unit of all) {
      if (unit.star >= 3) continue;
      const key = unit.cardId + ':' + unit.star;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(unit);
    }
    const found = [...groups.values()].find(list => list.length >= 3);
    if (!found) break;
    found.sort((a, b) => {
      if (a.zone !== b.zone) return a.zone === 'bench' ? -1 : 1;
      if (a.zone === 'board' && b.zone === 'board') return a.row - b.row || a.col - b.col || (a.instanceId < b.instanceId ? -1 : 1);
      return a.instanceId < b.instanceId ? -1 : 1;
    });
    const chosen = found.slice(0, 3);
    const spot = chosen.filter(unit => unit.zone === 'board').sort((a, b) => a.row - b.row || a.col - b.col)[0];
    const remove = new Set(chosen.map(unit => unit.instanceId));
    state.bench = state.bench.filter(unit => !remove.has(unit.instanceId));
    state.board = state.board.filter(unit => !remove.has(unit.instanceId));
    const merged = { instanceId: 'u' + state.nextId++, cardId: chosen[0].cardId, star: chosen[0].star + 1 };
    // Equipment moves to the merged creature; any second piece goes back to the rack.
    const gear = chosen.find(unit => unit.zone === 'board' && unit.gear)?.gear || chosen.find(unit => unit.gear)?.gear;
    if (gear) merged.gear = gear;
    if (spot) state.board.push({ ...merged, col: spot.col, row: spot.row });
    else state.bench.push(merged);
    merges.push(merged);
  }
  return merges;
}

function ensureLedger(state) {
  if (!state.ledger || typeof state.ledger !== 'object') state.ledger = { reported: false, buys: {}, sells: {}, stars: {} };
  state.ledger.buys ||= {};
  state.ledger.sells ||= {};
  state.ledger.stars ||= {};
  return state.ledger;
}

function noteStars(state) {
  const ledger = ensureLedger(state);
  for (const unit of [...state.bench, ...state.board]) {
    ledger.stars[unit.cardId] = Math.max(ledger.stars[unit.cardId] || 0, unit.star);
  }
}

export function buy(previous, index) {
  const offer = previous.shop[index];
  if (!offer || offer.sold || !offer.cardId) return fail(previous, 'That shop slot is empty.');
  const card = cardById(offer.cardId);
  if (previous.mana < card.cost) return fail(previous, 'You need ' + card.cost + ' mana.');
  if (previous.bench.length >= ECONOMY.benchSize && !completesMerge(previous, card.id)) return fail(previous, 'The bench is full.');
  const state = structuredClone(previous);
  state.mana -= card.cost;
  state.shop[index] = { ...offer, sold: true };
  state.bench.push({ instanceId: 'u' + state.nextId++, cardId: card.id, star: 1 });
  const merges = mergeAll(state);
  const ledger = ensureLedger(state);
  ledger.buys[card.id] = (ledger.buys[card.id] || 0) + 1;
  noteStars(state);
  return { ...ok(state, mergeNotice(merges)), merges };
}

// What a reroll and a Level up cost on this run's plane.
export function rerollCost(state) {
  return planeRerollCost(state?.plane, ECONOMY.rerollCost);
}
export function levelCost(state) {
  return planeLevelCost(state?.plane, ECONOMY.xpBuyCost);
}

export function reroll(previous) {
  const cost = rerollCost(previous);
  if (previous.mana < cost) return fail(previous, 'Reroll costs ' + cost + ' mana.');
  const state = structuredClone(previous);
  state.mana -= cost;
  state.shopRolls += 1;
  rollShop(state);
  return ok(state);
}

// Spend mana for XP now instead of waiting for the passive XP each round.
export function buyXp(previous) {
  if (previous.phase !== 'shop') return fail(previous, 'Level up between fights.');
  if (previous.level >= MAX_LEVEL) return fail(previous, 'You are at the top level.');
  const cost = levelCost(previous);
  if (previous.mana < cost) return fail(previous, 'Leveling up costs ' + cost + ' mana.');
  const state = structuredClone(previous);
  state.mana -= cost;
  state.xp += ECONOMY.xpBuyAmount;
  state.level = levelRow(state.xp).level;
  const notice = state.level > previous.level
    ? 'Level ' + state.level + (capFor(state.level) > capFor(previous.level) ? '. You can field ' + capFor(state.level) + ' creatures.' : '. Better odds for rare recruits.')
    : '+' + ECONOMY.xpBuyAmount + ' XP.';
  return ok(state, notice);
}

// A locked shop is kept for the next round instead of rolling a new one.
export function toggleLock(previous) {
  const state = structuredClone(previous);
  state.shopLocked = !previous.shopLocked;
  return ok(state, state.shopLocked ? 'Shop locked for next round.' : 'Shop unlocked.');
}

// ----- streaks -----
// Two or more fights won, or lost, in a row pay a little mana next round:
// one for a streak of 2 or 3, two for 4 or more. A winning run feels it, and a
// losing run gets a hand back up. Read from the run's W/L path.
export const STREAK_START = 2;
export const STREAK_CAP = 2;
export function streakOf(path) {
  const text = typeof path === 'string' ? path : '';
  const last = text.at(-1);
  if (last !== 'W' && last !== 'L') return { kind: null, length: 0 };
  let length = 0;
  for (let index = text.length - 1; index >= 0 && text[index] === last; index--) length++;
  return { kind: last === 'W' ? 'win' : 'loss', length };
}
export function streakBonus(length) {
  if (!Number.isInteger(length) || length < STREAK_START) return 0;
  return Math.min(STREAK_CAP, Math.floor(length / 2));
}
// Words for the HUD's streak chip. In the shop the streak was paid when the
// round began; after a fight it pays when the next round begins.
export function streakSummary(path, phase) {
  const { kind, length } = streakOf(path);
  if (length < STREAK_START) return null;
  const bonus = streakBonus(length);
  const more = streakBonus(length + 1) > bonus;
  const when = phase === 'shop' ? 'this round' : 'next round';
  const word = kind === 'win' ? 'Win' : 'Loss';
  const tail = kind === 'win'
    ? (more ? ' The next win makes it +' + streakBonus(length + 1) + '.' : ' The most a streak pays.')
    : ' A losing run earns mana back while it rebuilds.';
  return {
    kind, length, bonus,
    short: length + (kind === 'win' ? ' wins' : ' losses'),
    label: word + ' streak of ' + length + ': +' + bonus + ' mana ' + when + '.' + tail,
  };
}

// What the next round pays, given the current mana and the fight just played.
// Call it once the fight is on the record (the resolve phase) for the streak to count it.
export function incomePreview(state, won) {
  const base = incomeFor(state.round + 1);
  const win = won ? ECONOMY.winBonus : 0;
  const interest = interestFor(state.mana);
  // Korvold: mana for your creatures that died in the last fight.
  const treasure = treasureFor(state.commander, state.lastResult);
  // Treasure left by creatures and Skullclamp in the last fight, and Sol Ring.
  const loot = Math.max(0, Math.min(TREASURE_CAP, state.lastResult?.treasure?.A | 0));
  const relics = relicIncome(relicsOf(state));
  const plane = planeIncome(state.plane);
  const streak = streakOf(state.record?.path);
  const run = streakBonus(streak.length);
  // Beating an elite pays extra.
  const elite = won && state.opponent?.elite ? ELITE_REWARD : 0;
  // A bargain taken this round: All in pays on a win, Borrowed mana is repaid.
  const deal = bargainTaken(state);
  const bargain = (won && deal?.win ? deal.win : 0) - (deal?.debt || 0);
  return { base, win, interest, treasure, loot, relics, plane, elite, bargain, bargainName: deal && bargain ? deal.name : null,
    streak: run, streakKind: run ? streak.kind : null, streakLength: run ? streak.length : 0,
    total: Math.max(0, base + win + interest + treasure + loot + relics + plane + elite + bargain + run) };
}

export function sell(previous, instanceId) {
  const unit = previous.board.find(entry => entry.instanceId === instanceId) || previous.bench.find(entry => entry.instanceId === instanceId);
  if (!unit) return fail(previous, 'Select a creature to sell.');
  const card = cardById(unit.cardId);
  const value = sellValue(card, unit.star);
  const state = structuredClone(previous);
  state.mana += value;
  state.pool[card.id] = Math.min(poolMax(card), state.pool[card.id] + copiesForStar(unit.star));
  state.board = state.board.filter(entry => entry.instanceId !== instanceId);
  state.bench = state.bench.filter(entry => entry.instanceId !== instanceId);
  const ledger = ensureLedger(state);
  ledger.sells[card.id] = (ledger.sells[card.id] || 0) + 1;
  const back = unit.gear ? ' ' + artifactById(unit.gear).name + ' goes back to the rack.' : '';
  return ok(state, 'Sold ' + card.name + ' for ' + value + ' mana.' + back);
}

export function place(previous, instanceId, col, row) {
  if (!Number.isInteger(col) || !Number.isInteger(row) || col < 0 || row < 0 || col >= ECONOMY.cols || row >= ECONOMY.rows) {
    return fail(previous, 'That cell is off the board.');
  }
  const fromBench = previous.bench.findIndex(unit => unit.instanceId === instanceId);
  const fromBoard = previous.board.findIndex(unit => unit.instanceId === instanceId);
  if (fromBench < 0 && fromBoard < 0) return fail(previous, 'Select a creature first.');
  const state = structuredClone(previous);
  const occupant = state.board.findIndex(unit => unit.col === col && unit.row === row && unit.instanceId !== instanceId);
  if (fromBench >= 0) {
    const moving = state.bench[fromBench];
    if (occupant >= 0) {
      const swapped = state.board[occupant];
      state.bench[fromBench] = benchEntry(swapped);
      state.board[occupant] = { ...benchEntry(moving), col, row };
      return ok(state);
    }
    if (state.board.length >= capFor(state.level)) return fail(state, 'Field limit ' + capFor(state.level) + '. Swap, bench or merge a creature.');
    state.bench.splice(fromBench, 1);
    state.board.push({ ...moving, col, row });
    return ok(state);
  }
  const moving = state.board[fromBoard];
  if (occupant >= 0) {
    const swapped = state.board[occupant];
    const previousCol = moving.col;
    const previousRow = moving.row;
    moving.col = col;
    moving.row = row;
    swapped.col = previousCol;
    swapped.row = previousRow;
    return ok(state);
  }
  moving.col = col;
  moving.row = row;
  return ok(state);
}

// Optional one-tap deployment. Respect all placed creatures and their cells.
// Give higher stars priority. Ranged creatures occupy protected rows first.
export function fillBoard(previous) {
  if (previous.phase !== 'shop') return fail(previous, 'Deploy between fights.');
  const state = structuredClone(previous);
  const cap = capFor(state.level);
  const candidates = [...state.bench].sort((a, b) => b.star - a.star || cardById(b.cardId).cost - cardById(a.cardId).cost);
  for (const unit of candidates) {
    if (state.board.length >= cap) break;
    const ranged = reachOf(cardById(unit.cardId)) > 1;
    const rows = ranged ? [2, 1, 0] : [0, 1, 2];
    const spot = rows.flatMap(row => CENTER_OUT.map(col => ({ row, col })))
      .find(cell => !state.board.some(held => held.row === cell.row && held.col === cell.col));
    if (!spot) break;
    state.bench.splice(state.bench.indexOf(unit), 1);
    state.board.push({ ...unit, ...spot });
  }
  if (state.board.length === previous.board.length) return fail(previous, 'No open slot or benched creature.');
  return ok(state);
}

// A creature as the bench holds it: no cell, but it keeps its equipment.
function benchEntry(unit) {
  const entry = { instanceId: unit.instanceId, cardId: unit.cardId, star: unit.star };
  if (unit.gear) entry.gear = unit.gear;
  return entry;
}

export function recall(previous, instanceId) {
  const index = previous.board.findIndex(unit => unit.instanceId === instanceId);
  if (index < 0) return fail(previous, 'That creature is not on the board.');
  if (previous.bench.length >= ECONOMY.benchSize) return fail(previous, 'The bench is full.');
  const state = structuredClone(previous);
  const [unit] = state.board.splice(index, 1);
  state.bench.push(benchEntry(unit));
  return ok(state);
}

// A run starts by choosing one commander. It cannot change until the next run.
export function chooseCommander(previous, id) {
  if (!isCommander(id)) return fail(previous, 'Choose a commander.');
  if (previous.commander) return fail(previous, 'Your commander is set for this run.');
  const state = structuredClone(previous);
  state.commander = id;
  // A run that hasn't recruited or rerolled yet redraws its lineup leaning
  // toward the commander's plan, then opens its first shop and rival from it.
  const untouched = state.round === 1 && !state.shopRolls && !state.board.length && !state.bench.length &&
    !Object.keys(state.ledger?.buys || {}).length && Array.isArray(state.lineup);
  if (untouched) {
    state.lineup = drawLineup(state.seed, id);
    rollShop(state);
    state.opponent = buildOpponent(state.seed, state.round, state.mode, state.plane, state.lineup);
  }
  return ok(state);
}

export function fight(previous, onSimulation) {
  if (!previous.board.length) return fail(previous, 'Place at least one creature.');
  if (previous.cache) return fail(previous, 'Choose an artifact from the Cache first.');
  if (previous.evolution) return fail(previous, 'Choose how your commander evolves first.');
  const state = structuredClone(previous);
  const boardA = runBoard(state);
  const boardB = state.opponent?.units?.length ? { ...state.opponent, round: state.round } : buildOpponent(state.seed, state.round, state.mode, state.plane, state.lineup);
  const combatSeed = state.match?.source === 'player' && Number.isInteger(state.match.seed)
    ? (state.match.seed >>> 0) || 1
    : mixSeed(state.seed, 400000 + state.round);
  const start = onSimulation ? performance.now() : 0;
  const result = simulate(boardA, boardB, combatSeed);
  if (onSimulation) onSimulation(performance.now() - start);
  state.lastResult = result;
  state.opponent = boardB;
  state.career.bestRound = Math.max(state.career.bestRound || 0, state.round);
  state.record ||= { wins: 0, losses: 0, path: '' };
  state.record.path = (state.record.path || '') + (result.winner === 'A' ? 'W' : 'L');
  const foes = Array.isArray(state.foes) ? state.foes.slice(0, state.round - 1) : [];
  while (foes.length < state.round - 1) foes.push(null);
  foes.push(isCommander(boardB.commander) ? boardB.commander : null);
  state.foes = foes;
  // An expedition is exactly eight fights. Round 8 is the boss: beat it to win
  // the run. Losing it, or running out of life earlier, ends the run.
  const last = state.round >= ECONOMY.roundsToWin;
  if (result.winner === 'A') {
    state.record.wins += 1;
    state.phase = last ? 'victory' : 'resolve';
    state.endReason = last ? 'boss' : null;
    if (state.phase === 'victory') state.career.wins = (state.career.wins || 0) + 1;
  } else {
    state.record.losses += 1;
    // All in: a lost bet costs more life.
    const deal = bargainTaken(state);
    if (deal?.loss) state.bargain.lost = deal.loss;
    state.health = Math.max(0, state.health - result.healthLoss.A - (deal?.loss || 0));
    state.phase = state.health <= 0 || last ? 'defeat' : 'resolve';
    state.endReason = state.health <= 0 ? 'life' : last ? 'boss' : null;
  }
  return ok(state);
}

export function nextRound(previous) {
  if (previous.phase !== 'resolve') return fail(previous, 'The fight is not over.');
  const state = structuredClone(previous);
  const won = state.lastResult?.winner === 'A';
  const lifeLoss = won ? 0 : (state.lastResult?.healthLoss?.A || 0) + (bargainTaken(state)?.loss || 0);
  state.lastLog = (state.lastResult?.log || state.lastLog || []).slice(-80);
  const pay = incomePreview(state, won);
  state.round += 1;
  state.xp += ECONOMY.xpPerRound + relicXp(relicsOf(state));
  state.level = levelRow(state.xp).level;
  state.mana += pay.total;
  state.phase = 'shop';
  state.shopRolls = 0;
  state.lastResult = null;
  state.bargain = null;
  const keep = state.shopLocked && state.shop.some(offer => offer.cardId && !offer.sold);
  state.shopLocked = false;
  if (!keep) rollShop(state);
  state.opponent = roundOpponent(state);
  state.opponentLabel = opponentLabelFor(state.opponent);
  state.match = { source: 'ai', id: null, seed: null };
  openCache(state);
  openEvolution(state);
  const parts = [pay.base + ' income'];
  if (pay.win) parts.push(pay.win + ' for the win');
  if (pay.interest) parts.push(pay.interest + ' interest');
  if (pay.treasure) parts.push(pay.treasure + ' from Korvold');
  if (pay.loot) parts.push(pay.loot + ' from Treasure');
  if (pay.relics) parts.push(pay.relics + ' from Sol Ring');
  if (pay.elite) parts.push(pay.elite + ' for the elite');
  if (pay.bargain > 0) parts.push(pay.bargain + ' from ' + pay.bargainName);
  if (pay.bargain < 0) parts.push(pay.bargain + ' repaid');
  if (pay.plane) parts.push(pay.plane + ' from ' + planeById(state.plane).name);
  if (pay.streak) parts.push(pay.streak + ' for a ' + pay.streakLength + '-' + (pay.streakKind === 'win' ? 'win' : 'loss') + ' streak');
  const notice = (won ? 'You won the fight. ' : 'You lost ' + lifeLoss + ' life. ') + '+' + pay.total + ' mana (' + parts.join(', ') + ')' + (keep ? '. Shop kept.' : '.');
  return ok(state, notice);
}

export function applyOpponent(previous, offer) {
  if (!offer?.opponent?.units?.length || typeof offer.matchId !== 'string' || !Number.isInteger(offer.seed)) return previous;
  if (offer.opponent.rulesVersion !== RULES_VERSION || offer.opponent.round !== previous.round ||
      !Number.isInteger(offer.opponent.level) || Math.abs(offer.opponent.level - previous.level) > 1) return previous;
  // A recorded board without a commander would leave the enemy dais empty: keep the AI opponent.
  if (!isCommander(offer.opponent.commander)) return previous;
  // A board recorded on an older, larger field would crash the fight: keep the AI opponent.
  if (!fitsField(offer.opponent)) return previous;
  const state = structuredClone(previous);
  state.opponent = { ...offer.opponent, round: state.round };
  state.opponentLabel = String(offer.name || 'Planeswalker').slice(0, 32);
  state.match = { source: 'player', id: offer.matchId, seed: offer.seed >>> 0 };
  return state;
}

// Swap a recorded opponent for this round's AI board (used when a recorded board cannot be fought).
export function useAiOpponent(previous) {
  const state = structuredClone(previous);
  state.opponent = roundOpponent(state);
  state.opponentLabel = opponentLabelFor(state.opponent);
  state.match = { source: 'ai', id: null, seed: null };
  return state;
}

// ----- daily expedition -----
// One seed a day, the same for every player: the UTC date picks it, so the day's
// plane, shops and rivals match for everyone. Played offline; nothing is posted.
const DAILY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAILY_SALT = 0x4441494c; // 'DAIL'
export function isDailyKey(key) {
  const match = typeof key === 'string' && DAILY_KEY.exec(key);
  if (!match) return false;
  const date = new Date(Date.UTC(+match[1], +match[2] - 1, +match[3]));
  return date.toISOString().slice(0, 10) === key;
}
export function dailyKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}
export function dailySeed(key) {
  if (!isDailyKey(key)) throw new Error('A daily key is a date like 2026-12-17.');
  return mixSeed(Number(key.replaceAll('-', '')), DAILY_SALT) || 1;
}
// A fresh daily run: the day's seed, an expedition's rules, and its date.
export function dailyRun(previous, key) {
  const next = restart(previous, dailySeed(key), 'expedition');
  next.mode = 'expedition';
  next.daily = key;
  return next;
}

export function restart(previous, seed, mode = previous?.mode) {
  const next = freshRun(seed);
  if (mode === 'practice') next.mode = 'practice';
  next.career = {
    wins: previous?.career?.wins || 0,
    bestRound: previous?.career?.bestRound || 0,
  };
  next.settings = {
    // 2.14: sound starts on for a new player (browsers still wait for the first
    // tap before any audio plays); a player who turned it off keeps it off.
    sound: previous?.settings?.sound !== false,
    motion: previous?.settings?.motion !== false,
  };
  // Volume and fight speed are preferences, not run state, so they carry over.
  if (Number.isFinite(previous?.settings?.volume)) next.settings.volume = Math.min(100, Math.max(0, previous.settings.volume));
  if (previous?.settings?.speed === 2 || previous?.settings?.speed === 3) next.settings.speed = previous.settings.speed;
  if (['high', 'balanced', 'low'].includes(previous?.settings?.quality)) next.settings.quality = previous.settings.quality;
  if (Number.isFinite(previous?.settings?.music)) next.settings.music = Math.min(100, Math.max(0, previous.settings.music));
  if (previous?.settings?.effects === 'low') next.settings.effects = 'low';
  if (previous?.settings?.vibrate === false) next.settings.vibrate = false;
  if (previous?.settings?.planeField === false) next.settings.planeField = false;
  next.coachSeen = previous?.coachSeen === true;
  return next;
}
