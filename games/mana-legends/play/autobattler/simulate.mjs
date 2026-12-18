// Pure combat. No DOM, no storage, no network.
// simulate(boardA, boardB, seed) -> result
// A Pages Function can import this module and replay a saved board pair.
//
// The two 6 by 3 boards face each other on one 6 by 6 field. Side A fills
// field rows 0-2 (its front row is field row 2), side B fills rows 3-5 (its
// front row is field row 3). Creatures walk one cell at a time toward a target
// and attack once it is in range. Each board's commander stands behind it and
// casts its spell on a fixed schedule. Every step is an event, so the page can
// replay the fight exactly.

import { BALANCE, RULES_VERSION, baseStats, cardById, subtypes } from './roster.mjs';
import { bondStats, formation } from './bonds.mjs';
import { applyBonus, bonusFrom, teamTraits, traitLine } from './traits.mjs';
import { mulberry32 } from './rng.mjs';
import { CAST_KINDS, KEYWORD_SET, VAMPIRE_TOKEN, commanderById, deathBonus, exaltedBonus, sparkDamage, spellPower, tokenStats } from './commanders.mjs';
import { CENTER_OUT, ECONOMY, capFor } from './roster.mjs';
import { SPAWN_TOKENS } from './tokens.mjs';
import { artifactById, isEquipment, isRelic } from './artifacts.mjs';
import { ARCHETYPES, activeCombo, comboAmount, comboLimit, comboOf } from './combos.mjs';
import { planeById, planeRevive, planeStats } from './planes.mjs';
import { evolutionEffects } from './evolutions.mjs';
import { timingOf } from './timing.mjs';
import { BOSS_TIMING, bossMoveById, inZone, pickZone } from './bosses.mjs';

export const FIELD = { cols: ECONOMY.cols, rows: ECONOMY.rows * 2 };
const RANGED_TYPES = new Set(['Wizard', 'Shaman', 'Druid', 'Cleric', 'Archer', 'Warlock']);

// Field cell for a board cell. Exported for the page, which draws the same field.
export function fieldCell(side, col, row) {
  return side === 'A' ? { x: col, y: ECONOMY.rows - 1 - row } : { x: col, y: ECONOMY.rows + row };
}

// Attack reach in cells (Chebyshev distance) and beats per step.
export function reachOf(card) {
  // A shooter without a ranged creature type (Walking Ballista) names its reach.
  if (Number.isInteger(card.range)) return card.range;
  const types = subtypes(card.typeLine);
  if (types.some(type => RANGED_TYPES.has(type))) return 3;
  if (types.includes('Dragon')) return 2;
  return 1;
}
export function stepTicks(card) {
  if (card.keywords.includes('flying')) return BALANCE.flyStep;
  if (card.keywords.includes('haste')) return BALANCE.hasteStep;
  return BALANCE.walkStep;
}

function gap(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}
function spread(a, b) {
  return (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
}

const REPEAT = new Set(['enter_ping', 'enter_stun', 'enter_shield', 'artifact_buff']);
// Triggers: every effect that answers another (a death, a cast, a Treasure, a
// combo) goes through one first-in, first-out queue. A chain of answers to
// answers stops once it is CHAIN_DEPTH links deep (a loop), and a side resolves
// at most TICK_TRIGGERS of them in one beat and FIGHT_TRIGGERS in a fight.
// Combos have their own per-fight limits (combos.mjs), so a real fight stays
// far below these; they only catch runaway loops.
export const CHAIN_DEPTH = 12;
export const TICK_TRIGGERS = 120;
export const FIGHT_TRIGGERS = 2400;
// Most mana a side can bank from Treasure in one fight (creatures and Skullclamp).
export const TREASURE_CAP = 4;

export function lossAmount(survivors, round) {
  const safeRound = Number.isInteger(round) && round > 0 ? round : 1;
  return Math.max(0, survivors | 0) + safeRound;
}

function possessive(name) {
  return name.endsWith('s') ? name + "'" : name + "'s";
}

function compareId(a, b) {
  // Instance ids are local to a board. Opposing casts need a stable side order.
  if (a.side !== b.side) return a.side === 'A' ? -1 : 1;
  return a.instanceId < b.instanceId ? -1 : a.instanceId > b.instanceId ? 1 : 0;
}

export function simulate(boardA, boardB, seed, options = {}) {
  const combatSeed = seed >>> 0;
  const rng = mulberry32(combatSeed || 1);
  const round = boardA?.round || boardB?.round || 1;
  const drafted = [
    ...draft(boardA, 'A'),
    ...draft(boardB, 'B'),
  ];
  const commanders = { A: commanderById(boardA?.commander), B: commanderById(boardB?.commander) };
  const teams = { A: teamBonus(boardA.units, boardA.commander), B: teamBonus(boardB.units, boardB.commander) };
  // Commander evolutions (evolutions.mjs): only the ones each board could have earned by its round.
  const evo = { A: evolutionEffects(boardA), B: evolutionEffects(boardB) };
  // Spell timing (timing.mjs): a switched-off prototype, automatic unless asked for.
  const timing = { A: timingOf(boardA, options), B: timingOf(boardB, options) };
  // How often each once-a-fight-limited evolution has acted, per side.
  const evoUsed = { A: {}, B: {} };
  const evoReady = (side, kind) => {
    const effect = evo[side][kind];
    if (!effect) return null;
    if (effect.max && (evoUsed[side][kind] || 0) >= effect.max) return null;
    evoUsed[side][kind] = (evoUsed[side][kind] || 0) + 1;
    return effect;
  };
  // Edgar's Eternal Court: Vampire tokens fly and grow.
  const court = unit => {
    const crown = evo[unit.side].token_court;
    if (!crown || unit.cardId !== VAMPIRE_TOKEN.id) return unit;
    unit.atk = Math.round(unit.atk * (1 + crown.amount / 100));
    unit.maxHp = Math.round(unit.maxHp * (1 + crown.amount / 100));
    unit.hp = unit.maxHp;
    if (!unit.keywords.includes('flying')) unit.keywords = [...unit.keywords, 'flying'];
    return unit;
  };
  const traits = { A: teams.A.traits, B: teams.B.traits };
  const bonus = { A: teams.A.bonus, B: teams.B.bonus };
  const echoes = { A: 0, B: 0 };
  const charges = { A: 0, B: 0 };
  // Rafiq: open spaces under each side's creature limit.
  const open = {
    A: Math.max(0, capFor(boardA?.level) - drafted.filter(unit => unit.side === 'A').length),
    B: Math.max(0, capFor(boardB?.level) - drafted.filter(unit => unit.side === 'B').length),
  };
  // Planes: each board may carry the plane its run is on. A plane's combat
  // twist applies to that board's own creatures only, so a recorded board keeps
  // the plane it was built on. A board without a plane fights as before.
  const planes = { A: planeById(boardA?.plane)?.id || null, B: planeById(boardB?.plane)?.id || null };
  const facingBoss = { A: boardB?.boss === true, B: boardA?.boss === true };
  const planeBoost = unit => {
    const boost = planeStats(planes[unit.side], unit, commanders[unit.side]?.colors || [], facingBoss[unit.side]);
    if (boost.atk !== 1) unit.atk = Math.max(0, Math.round(unit.atk * boost.atk));
    if (boost.hp !== 1) { unit.maxHp = Math.max(1, Math.round(unit.maxHp * boost.hp)); unit.hp = unit.maxHp; }
    return unit;
  };
  // Innistrad: whether each side's first creature to die has already fallen.
  const risen = { A: false, B: false };
  const units = drafted.map(unit => planeBoost(makeCombatant(unit, bonus[unit.side], commanders[unit.side], open[unit.side], evo[unit.side])));
  // The Ur-Dragon: colors each side fields, for Dragon's Fire.
  const colorCount = side => new Set(drafted.filter(unit => unit.side === side).flatMap(unit => unit.card.colors)).size;
  const events = [];
  // The trigger queue (see CHAIN_DEPTH).
  const queue = [];
  let draining = false;
  let link = 0;
  let tickNow = 0;
  let tickUsed = 0;
  let fightUsed = 0;
  let loops = 0;
  const comboStats = { A: {}, B: {} };
  // Edgar Markov: one Vampire token, plus one for each Vampire fielded, on free
  // back-row cells nearest the middle.
  for (const side of ['A', 'B']) {
    const commander = commanders[side];
    if (commander?.passive.kind !== 'vampire' || !units.some(unit => unit.side === side)) continue;
    const vampires = units.filter(unit => unit.side === side && unit.subtypes.includes('Vampire')).length;
    const count = Math.min(commander.passive.maxTokens, 1 + vampires);
    const taken = new Set(units.filter(unit => unit.side === side).map(unit => unit.col + ':' + unit.row));
    const spots = [];
    for (const row of [2, 1, 0]) for (const col of CENTER_OUT) if (!taken.has(col + ':' + row)) spots.push({ col, row });
    spots.slice(0, count).forEach((spot, index) => units.push(court(planeBoost(makeToken(side, spot, round, bonus[side], index)))));
  }
  // The Ur-Dragon's Brood of Colors: Dragon whelps for each color beyond two.
  for (const side of ['A', 'B']) {
    const brood = evo[side].whelps;
    if (!brood || !units.some(unit => unit.side === side)) continue;
    const count = Math.min(brood.max, Math.ceil(Math.max(0, colorCount(side) - 2) * brood.perColor));
    const taken = new Set(units.filter(unit => unit.side === side).map(unit => unit.col + ':' + unit.row));
    const spots = [];
    for (const row of [2, 1, 0]) for (const col of CENTER_OUT) if (!taken.has(col + ':' + row)) spots.push({ col, row });
    const card = SPAWN_TOKENS.dragon;
    spots.slice(0, count).forEach((spot, index) => {
      const whelp = planeBoost(makeCombatant({ instanceId: side + '-whelp-' + (index + 1), cardId: card.id, star: round >= 6 ? 2 : 1, col: spot.col, row: spot.row, side, card }, bonus[side], commanders[side], 0, evo[side]));
      whelp.maxHp = Math.max(1, Math.round(whelp.maxHp * card.life));
      whelp.hp = whelp.maxHp;
      whelp.ability = null;
      whelp.combo = null;
      whelp.token = true;
      units.push(whelp);
    });
  }
  // Shields that evolutions grant before the fight starts.
  for (const unit of units) {
    const scales = evo[unit.side].color_shields;
    if (scales) unit.shield += scales.perColor * colorCount(unit.side) * round;
    const virtue = evo[unit.side].virtue_shields;
    if (virtue && unit.keywords.some(word => KEYWORD_SET.includes(word))) unit.shield += virtue.amount * round;
  }
  // Rafiq's champion: the side's strongest creature as the fight starts.
  const champion = {};
  for (const side of ['A', 'B']) {
    if (!evo[side].champion_avenges && !evo[side].champion_undying) continue;
    champion[side] = units.filter(unit => unit.side === side).sort((a, b) => b.atk - a.atk || b.hp - a.hp || compareId(a, b))[0] || null;
    if (champion[side] && evo[side].champion_undying) champion[side].undying = evo[side].champion_undying.life / 100;
  }
  const relics = { A: boardRelics(boardA), B: boardRelics(boardB) };
  // Evolutions that bring the commander's spell sooner (Rising Fire, Gleeful Fling).
  const evoHaste = side => Object.values(evo[side]).reduce((sum, effect) => sum + (effect.haste || 0), 0);
  const casters = {
    A: commanders.A && units.some(unit => unit.side === 'A') ? commanderUnit('A', commanders.A, relics.A, timing.A, evoHaste('A')) : null,
    B: commanders.B && units.some(unit => unit.side === 'B') ? commanderUnit('B', commanders.B, relics.B, timing.B, evoHaste('B')) : null,
  };
  // The boss's marked move (bosses.mjs). Only a board built as the boss carries
  // one, so boss fights saved before 2.18 replay as they were fought.
  const bossPlan = Object.fromEntries(['A', 'B'].map(side => {
    const board = side === 'A' ? boardA : boardB;
    const move = board?.boss === true ? bossMoveById(board.bossMove) : null;
    return [side, move && casters[side] ? { move, cells: null, lands: -1 } : null];
  }));
  const treasure = { A: 0, B: 0 };
  // Treasure made in the fight, banked or not.
  const made = { A: 0, B: 0 };
  const spawned = { A: 0, B: 0 };

  const sparks = { A: 0, B: 0 };
  function push(tick, event) {
    events.push({ tick, ...event });
  }
  function living(side) {
    return units.filter(unit => unit.side === side && unit.hp > 0);
  }
  function foesOf(unit) {
    return living(unit.side === 'A' ? 'B' : 'A');
  }
  // How deep a unit stands in its own half: 0 on the front line, larger further back.
  function depth(unit) {
    return unit.side === 'A' ? 3 - unit.y : unit.y - 4;
  }
  // `spell`: an ability or spell picks the target, so shroud (Lightning Greaves) hides a foe.
  function pick(unit, prefer, spell = false) {
    let pool = foesOf(unit);
    if (spell) pool = pool.filter(foe => !foe.shroud);
    if (!pool.length) return null;
    if (prefer === 'flying') {
      const fliers = pool.filter(foe => foe.keywords.includes('flying'));
      if (fliers.length) pool = fliers;
    }
    if (prefer === 'weakest') {
      return [...pool].sort((a, b) => a.hp - b.hp || depth(a) - depth(b) || a.x - b.x || compareId(a, b))[0];
    }
    if (prefer === 'strongest') {
      return [...pool].sort((a, b) => b.atk - a.atk || b.hp - a.hp || compareId(a, b))[0];
    }
    const back = prefer === 'back' || (prefer !== 'front' && (unit.keywords.includes('flying') || unit.keywords.includes('unblockable')));
    if (back) {
      return [...pool].sort((a, b) => depth(b) - depth(a) || Math.abs(a.x - unit.x) - Math.abs(b.x - unit.x) || compareId(a, b))[0];
    }
    return [...pool].sort((a, b) => gap(unit, a) - gap(unit, b) || spread(unit, a) - spread(unit, b) || compareId(a, b))[0];
  }
  // Fliers share the air: they block only other fliers. Walkers block walkers.
  function blocked(unit, x, y) {
    const air = unit.keywords.includes('flying');
    return units.some(other => other !== unit && other.hp > 0 && other.x === x && other.y === y && other.keywords.includes('flying') === air);
  }
  // One step toward the target. Prefers the cell that closes the gap most, then
  // the straightest line, then a fixed order, so the same fight always replays.
  function step(unit, target, tick) {
    const here = gap(unit, target);
    let best = null;
    for (const [dx, dy] of STEPS) {
      const x = unit.x + dx;
      const y = unit.y + dy;
      if (x < 0 || y < 0 || x >= FIELD.cols || y >= FIELD.rows || blocked(unit, x, y)) continue;
      const cell = { x, y };
      const score = [gap(cell, target), spread(cell, target)];
      if (score[0] > here) continue;
      if (score[0] === here && score[1] >= spread(unit, target)) continue;
      if (!best || score[0] < best.score[0] || (score[0] === best.score[0] && score[1] < best.score[1])) best = { x, y, score };
    }
    if (!best) return false;
    unit.x = best.x;
    unit.y = best.y;
    push(tick, { kind: 'move', side: unit.side, sourceId: unit.instanceId, x: unit.x, y: unit.y, beats: unit.step });
    return true;
  }
  function randomFoe(unit, except = null) {
    const pool = foesOf(unit).filter(foe => !foe.shroud && foe !== except).sort(compareId);
    if (!pool.length) return null;
    return pool[Math.floor(rng() * pool.length)];
  }
  function allyWeakest(unit) {
    const allies = living(unit.side);
    if (!allies.length) return unit;
    return [...allies].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp || compareId(a, b))[0];
  }
  function notifySphinx(actor, tick) {
    for (const sphinx of units) {
      if (sphinx.hp > 0 && sphinx.side !== actor.side && sphinx.ability?.kind === 'draw_attack') {
        sphinx.nextAttack = Math.max(tick, sphinx.nextAttack - sphinx.ability.amount);
        push(tick, { kind: 'ability', side: sphinx.side, sourceId: sphinx.instanceId, sourceName: sphinx.name, icon: '✈', text: sphinx.name + ' draws two cards and attacks sooner.' });
      }
    }
  }
  // ----- trigger queue -----
  // The combo creature whose effect is resolving now: a combo never answers itself.
  let answering = null;
  function emit(type, data, tick) {
    queue.push({ type, data: answering ? { ...data, from: answering } : data, tick, link: link + 1 });
    if (!draining) drain();
  }
  function drain() {
    draining = true;
    try {
      while (queue.length) {
        const entry = queue.shift();
        if (entry.tick !== tickNow) { tickNow = entry.tick; tickUsed = 0; }
        if (entry.link > CHAIN_DEPTH || tickUsed >= TICK_TRIGGERS || fightUsed >= FIGHT_TRIGGERS) {
          // A runaway chain: say so once, and let the rest of the queue fizzle.
          loops += 1;
          const dropped = queue.length + 1;
          queue.length = 0;
          push(entry.tick, { kind: 'ability', side: entry.data?.side || 'A', icon: '∞', loop: true, text: 'The chain of triggers loops, so it stops here (' + dropped + (dropped === 1 ? ' effect fizzles).' : ' effects fizzle).') });
          break;
        }
        tickUsed += 1;
        fightUsed += 1;
        const outer = link;
        link = entry.link;
        if (entry.type === 'death') resolveDeath(entry.data.dead, entry.tick, entry.data.killer);
        else fireCombos(entry.type, entry.data, entry.tick);
        link = outer;
      }
    } finally {
      draining = false;
    }
  }
  // Combo creatures listening for `type` (combos.mjs). `data.side` is the side
  // the event happened on; `data.unit` the creature it happened to.
  function listeners(type, data) {
    return units.filter(unit => {
      const combo = unit.combo;
      if (!combo || combo.on !== type || unit.fired >= unit.comboLimit || unit === data.from) return false;
      if (type === 'self_dies') return unit === data.unit;
      if (unit.hp <= 0) return false;
      if (type === 'foe_dies') return unit.side !== data.side;
      if (type === 'kills' || type === 'survives') return unit === data.unit;
      if (type === 'ally_dies' || type === 'ally_casts' || type === 'ally_enters') return unit.side === data.side && unit !== data.unit;
      return unit.side === data.side;
    }).sort(compareId);
  }
  function note(unit, key, amount) {
    const stats = comboStats[unit.side][unit.cardId] ||= { cardId: unit.cardId, name: unit.name, fires: 0, damage: 0, heal: 0, shield: 0, grow: 0, tokens: 0 };
    if (key === 'fires') stats.fires += 1;
    else stats[key] += Math.max(0, amount | 0);
  }
  function comboEvent(unit, tick, text, extra = {}) {
    const icon = ARCHETYPES[unit.combo.archetypes[0]]?.icon || '✦';
    push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon, combo: unit.cardId, text, ...extra });
  }
  function fireCombos(type, data, tick) {
    for (const unit of listeners(type, data)) {
      if (unit.fired >= unit.comboLimit) continue;
      const outer = answering;
      answering = unit;
      try {
        fireCombo(unit, type, data, tick);
      } finally {
        answering = outer;
      }
    }
  }
  function fireCombo(unit, type, data, tick) {
    const combo = unit.combo;
    const amount = comboAmount(combo, unit.star);
    const subject = data.unit && data.unit.hp > 0 ? data.unit : null;
    let done = true;
    if (combo.do === 'ping' || combo.do === 'drain_weakest') {
      const target = combo.do === 'ping' ? randomFoe(unit) : pick(unit, 'weakest', true);
      if (!target) return;
      unit.fired += 1;
      comboEvent(unit, tick, unit.name + (combo.do === 'ping' ? ' answers: ' + amount + ' damage to ' + target.name + '.' : ' drains ' + amount + ' life from ' + target.name + '.'));
      note(unit, 'fires');
      note(unit, 'damage', dealDamage(unit, target, amount, tick, { fromAttack: false, drain: combo.do === 'drain_weakest', combo: true }));
      return;
    }
    if (combo.do === 'grow') {
      const life = (combo.life || 0) * unit.star;
      unit.atk += amount;
      if (life) {
        unit.maxHp += life;
        unit.hp += life;
        push(tick, { kind: 'heal', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, amount: life, hps: hpMap([unit]), icon: '▲', combo: unit.cardId, text: unit.name + ' grows: +' + amount + ' attack and +' + life + ' life.' });
      } else comboEvent(unit, tick, unit.name + ' grows: +' + amount + ' attack.');
      note(unit, 'grow', amount);
    } else if (combo.do === 'grow_source') {
      if (!subject) return;
      subject.atk += amount;
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, allyId: subject.instanceId, allyName: subject.name, icon: '▲', combo: unit.cardId, text: unit.name + ' gives ' + subject.name + ' +' + amount + ' attack.' });
      note(unit, 'grow', amount);
    } else if (combo.do === 'shield_source') {
      if (!subject) return;
      subject.shield += amount;
      push(tick, { kind: 'shield', side: unit.side, sourceId: unit.instanceId, targetId: subject.instanceId, sourceName: unit.name, targetName: subject.name, amount, shield: subject.shield, icon: '⛨', combo: unit.cardId, text: unit.name + ' gives ' + subject.name + ' a shield of ' + amount + '.' });
      note(unit, 'shield', amount);
    } else if (combo.do === 'heal_weakest') {
      const ally = allyWeakest(unit);
      const healed = Math.min(amount, ally.maxHp - ally.hp);
      if (healed <= 0) return;
      ally.hp += healed;
      push(tick, { kind: 'heal', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, amount: healed, hps: hpMap([ally]), icon: '♥', combo: unit.cardId, text: unit.name + ' heals ' + ally.name + ' for ' + healed + '.' });
      note(unit, 'heal', healed);
      unit.fired += 1;
      note(unit, 'fires');
      gained(unit.side, healed, 0, tick, unit);
      return;
    } else if (combo.do === 'token') {
      const made = spawn(unit, SPAWN_TOKENS[combo.token], unit.star, unit, tick, { id: unit.instanceId + '-c' + (unit.fired + 1), text: unit.name + ' makes a ' + SPAWN_TOKENS[combo.token].name + '.' });
      if (!made) return;
      note(unit, 'tokens', 1);
    } else if (combo.do === 'haste_team' || combo.do === 'haste_self') {
      const allies = combo.do === 'haste_self' ? [unit] : living(unit.side);
      for (const ally of allies) ally.nextAttack = Math.max(tick + 1, ally.nextAttack - amount);
      comboEvent(unit, tick, combo.do === 'haste_self' ? unit.name + ' readies to strike again.' : unit.name + ' hurries your creatures: they attack ' + amount + ' sooner.');
    } else if (combo.do === 'stun_killer') {
      const killer = data.killer;
      if (!killer || killer.hp <= 0 || !units.includes(killer)) return;
      stun(unit, killer, amount, tick, unit.name);
    } else done = false;
    if (!done) return;
    unit.fired += 1;
    note(unit, 'fires');
  }
  // Life gained on `side`: `amount` healed, `over` past full. Sets off lifegain combos.
  function growShield(unit, amount, tick, name) {
    unit.shield += amount;
    push(tick, { kind: 'shield', side: unit.side, sourceId: unit.instanceId, targetId: unit.instanceId, sourceName: name, targetName: unit.name, amount, shield: unit.shield, icon: '⛨', text: name + ' grows ' + possessive(unit.name) + ' shield by ' + amount + '.' });
  }
  // Raises a creature's life and its maximum together (Gorge, Compleat Growth).
  function growLife(unit, amount, tick, text) {
    unit.maxHp += amount;
    unit.hp += amount;
    push(tick, { kind: 'heal', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, amount, hps: hpMap([unit]), maxHps: { [unit.instanceId]: unit.maxHp }, icon: '♥', text });
  }
  function weakestFoeOf(side) {
    return living(side === 'A' ? 'B' : 'A').filter(foe => !foe.shroud).sort((a, b) => a.hp - b.hp || compareId(a, b))[0] || null;
  }
  function gained(side, amount, over, tick, source = null) {
    if (amount + over <= 0) return;
    emit('life_gained', { side, unit: source, amount }, tick);
    if (over > 0) emit('overheal', { side, unit: source, amount: over }, tick);
    // Edgar's Endless Hunger: life past full drains the weakest enemy.
    const caster = casters?.[side];
    const target = over > 0 && caster ? weakestFoeOf(side) : null;
    const hunger = target ? evoReady(side, 'overheal_drain') : null;
    if (hunger) {
      push(tick, { kind: 'ability', side, sourceId: caster.instanceId, sourceName: caster.name, targetId: target.instanceId, targetName: target.name, icon: '🩸', evolution: hunger.id, text: hunger.name + ' turns ' + over + ' extra life into damage to ' + target.name + '.' });
      dealDamage(caster, target, over, tick, { fromAttack: false, via: 'commander' });
    }
  }
  function onDeath(dead, tick, killer = null) {
    if (dead.gone) return;
    dead.gone = true;
    dead.hp = 0;
    push(tick, { kind: 'death', side: dead.side, targetId: dead.instanceId, targetName: dead.name, text: dead.name + ' is slain.' });
    queue.push({ type: 'death', data: { dead, killer, side: dead.side }, tick, link: link + 1 });
    if (!draining) drain();
  }
  function resolveDeath(dead, tick, killer) {
    emit('self_dies', { side: dead.side, unit: dead, killer }, tick);
    emit('ally_dies', { side: dead.side, unit: dead }, tick);
    emit('foe_dies', { side: dead.side, unit: dead }, tick);
    if (killer && killer.side !== dead.side && units.includes(killer)) {
      emit('kills', { side: killer.side, unit: killer }, tick);
      if (killer.gear) emit('equipped_kills', { side: killer.side, unit: killer }, tick);
    }
    evolveOnDeath(dead, tick);
    if (dead.ability?.onLeave) {
      const amount = dead.ability.onLeave * dead.star;
      const allies = living(dead.side);
      for (const ally of allies) ally.hp = Math.min(ally.maxHp, ally.hp + amount);
      if (allies.length) {
        push(tick, { kind: 'heal', side: dead.side, sourceId: dead.instanceId, sourceName: dead.name, amount, hps: hpMap(allies), text: dead.name + ' leaves the battlefield and restores ' + amount + ' life.' });
        gained(dead.side, amount, 0, tick);
      }
    }
    const { rally, mend } = bonus[dead.side].effects;
    if (rally || mend) {
      const allies = living(dead.side);
      const sourceName = teams[dead.side].bond.name;
      if (rally && allies.length) {
        for (const ally of allies) ally.atk += rally;
        push(tick, { kind: 'bond', side: dead.side, sourceName, text: sourceName + ' grants survivors +' + rally + ' attack.' });
      }
      if (mend) {
        for (const ally of allies) {
          const amount = Math.min(mend, ally.maxHp - ally.hp);
          if (!amount) continue;
          ally.hp += amount;
          push(tick, { kind: 'heal', side: dead.side, sourceId: dead.instanceId, sourceName, amount, hps: hpMap([ally]), text: sourceName + ' heals ' + ally.name + ' for ' + amount + '.' });
          gained(dead.side, amount, 0, tick);
        }
      }
    }
    // Korvold: each of your deaths feeds your other creatures.
    const king = casters[dead.side];
    if (king?.commander.passive.kind === 'sacrifice') {
      const allies = living(dead.side);
      const amount = deathBonus(round);
      for (const ally of allies) ally.atk += amount;
      if (allies.length) push(tick, { kind: 'ability', side: dead.side, sourceId: king.instanceId, sourceName: king.commander.name, icon: '⚔', text: king.commander.name + ' feeds on ' + dead.name + ': your creatures get +' + amount + ' attack.' });
    }
    const devils = units.filter(unit => unit.hp > 0 && unit.ability?.kind === 'on_death_ping').sort(compareId);
    for (const devil of devils) {
      const target = randomFoe(devil);
      if (target) dealDamage(devil, target, devil.ability.amount * devil.star, tick, { fromAttack: false });
    }
    // Treasure: Sakura-Tribe Elder and Solemn Simulacrum pay mana next round.
    if (dead.ability?.kind === 'treasure_death') bank(dead, dead.ability.amount, tick, dead.name + ' leaves a Treasure');
    if (dead.clamp) bank(dead, dead.clamp, tick, 'Skullclamp draws two cards');
    // Wurmcoil Engine: two Wurms climb out of the wreck.
    if (dead.ability?.kind === 'death_split') {
      spawn(dead, SPAWN_TOKENS['wurm-deathtouch'], dead.star, dead, tick, { id: dead.instanceId + '-w1', text: dead.name + ' leaves a Wurm with deathtouch.' });
      spawn(dead, SPAWN_TOKENS['wurm-lifelink'], dead.star, dead, tick, { id: dead.instanceId + '-w2', text: dead.name + ' leaves a Wurm with lifelink.' });
    }
    if (dead.token) return;
    // Kalitas: an enemy creature that dies comes back on his side as a Zombie.
    const kalitas = units.filter(unit => unit.hp > 0 && unit.side !== dead.side && unit.ability?.kind === 'foe_death_token' && unit.made < unit.ability.max + unit.star).sort(compareId)[0];
    if (kalitas) {
      kalitas.made += 1;
      spawn(kalitas, SPAWN_TOKENS[kalitas.ability.token], kalitas.star, kalitas, tick, { id: kalitas.instanceId + '-t' + kalitas.made, text: kalitas.name + ' exiles ' + dead.name + ' and makes a Zombie.' });
    }
    if (dead.revived) return;
    // Innistrad: the first creature to die on each side returns once, unless Kalitas took it.
    const restless = planeRevive(planes[dead.side]);
    if (restless && !risen[dead.side]) {
      risen[dead.side] = true;
      if (!kalitas) {
        const back = spawn(dead, cardById(dead.cardId), dead.star, dead, tick, { id: dead.instanceId + '-p', life: restless, revived: true, text: dead.name + ' rises again on Innistrad.' });
        if (back) return;
      }
    }
    // Eternal Witness: the first of your other creatures to die comes back.
    const witness = units.filter(unit => unit.hp > 0 && unit.side === dead.side && unit.ability?.kind === 'regrowth' && unit.made < (unit.star >= 3 ? 2 : 1)).sort(compareId)[0];
    if (witness) {
      witness.made += 1;
      spawn(witness, cardById(dead.cardId), dead.star, dead, tick, { id: dead.instanceId + '-r', life: witness.ability.restore, revived: true, text: witness.name + ' returns ' + dead.name + ' to the fight.' });
    }
  }
  // Commander evolutions that answer a death on their own side.
  function evolveOnDeath(dead, tick) {
    const side = dead.side;
    const allies = () => living(side);
    // Edgar's Bloodline: a fallen Vampire rises as a Vampire token.
    if (dead.subtypes.includes('Vampire') && evo[side].vampire_rebirth) {
      const blood = evoReady(side, 'vampire_rebirth');
      if (blood) spawn(dead, VAMPIRE_TOKEN, 1, dead, tick, {
        id: dead.instanceId + '-v', text: blood.name + ': a Vampire token rises where ' + dead.name + ' fell.',
        shape: unit => {
          const base = makeToken(side, { col: unit.col, row: unit.row }, round, bonus[side]);
          Object.assign(unit, { atk: base.atk, maxHp: base.hp, hp: base.hp, interval: base.interval, shield: base.shield, subtypes: ['Vampire'] });
          court(unit);
        },
      });
    }
    // Rafiq's Avenger: the champion grows when another ally falls.
    const hero = champion[side];
    if (evo[side].champion_avenges && hero && hero !== dead && hero.hp > 0) {
      const amount = evo[side].champion_avenges.amount * round;
      hero.atk += amount;
      push(tick, { kind: 'ability', side, sourceId: hero.instanceId, sourceName: hero.name, icon: '⚔', evolution: evo[side].champion_avenges.id, text: hero.name + ' avenges ' + dead.name + ': +' + amount + ' attack.' });
    }
    // Atraxa's Praetor's Legacy: each death proliferates the rest.
    if (evo[side].death_proliferate && allies().length) {
      const legacy = evoReady(side, 'death_proliferate');
      if (legacy) {
        const amount = legacy.amount * round;
        for (const ally of allies()) {
          ally.atk += amount;
          if (ally.shield > 0) growShield(ally, amount, tick, legacy.name);
        }
        push(tick, { kind: 'ability', side, sourceId: casters[side]?.instanceId, sourceName: legacy.name, icon: '✶', evolution: legacy.id, text: legacy.name + ': ' + dead.name + ' falls and your creatures get +' + amount + ' attack.' });
      }
    }
    // Korvold's Gorge: each death feeds your strongest creature.
    if (evo[side].gorge) {
      const big = [...allies()].sort((a, b) => b.atk - a.atk || b.hp - a.hp || compareId(a, b))[0];
      if (big) {
        const amount = evo[side].gorge.amount * round;
        const atk = (evo[side].gorge.atk || 0) * round;
        big.atk += atk;
        growLife(big, amount, tick, big.name + ' gorges on ' + dead.name + ': +' + atk + ' attack and +' + amount + ' life.');
      }
    }
  }
  // Mana for next round, up to TREASURE_CAP a fight for each side.
  // Each Treasure made sets off Treasure combos, even once the bank is full.
  function bank(dead, amount, tick, what) {
    made[dead.side] += amount;
    const gain = Math.min(amount, TREASURE_CAP - treasure[dead.side]);
    if (gain > 0) {
      treasure[dead.side] += gain;
      push(tick, { kind: 'treasure', side: dead.side, sourceId: dead.instanceId, sourceName: dead.name, amount: gain, icon: '◆', text: what + ': +' + gain + ' mana next round.' });
    } else push(tick, { kind: 'ability', side: dead.side, sourceId: dead.instanceId, sourceName: dead.name, icon: '◆', text: what + ' (the bank is full).' });
    for (let count = 0; count < amount; count++) emit('treasure', { side: dead.side, unit: dead.hp > 0 ? dead : null }, tick);
    // Korvold's Dragon's Hoard: each Treasure makes your creatures stronger.
    const hoard = evo[dead.side].hoard;
    const allies = living(dead.side);
    if (hoard && allies.length) {
      const gain = hoard.amount * round * amount;
      for (const ally of allies) ally.atk += gain;
      push(tick, { kind: 'ability', side: dead.side, sourceId: casters[dead.side]?.instanceId, sourceName: hoard.name, icon: '◆', evolution: hoard.id, text: hoard.name + ': your creatures get +' + gain + ' attack.' });
    }
  }
  // The free cell nearest `near`, for a creature made during the fight.
  function freeCell(near, flier) {
    const probe = { keywords: flier ? ['flying'] : [] };
    let best = null;
    for (let y = 0; y < FIELD.rows; y++) {
      for (let x = 0; x < FIELD.cols; x++) {
        if (blocked(probe, x, y)) continue;
        const score = [gap({ x, y }, near), spread({ x, y }, near)];
        if (!best || score[0] < best.score[0] || (score[0] === best.score[0] && score[1] < best.score[1])) best = { x, y, score };
      }
    }
    return best;
  }
  // A token (or a creature that returns) joins the fight next to `near`.
  // It has no ability of its own and starts attacking two beats later.
  function spawn(source, card, star, near, tick, { id, text, life = card.life || 1, revived = false, shape = null }) {
    const side = source.side;
    if (spawned[side] >= 12) return null;
    const cell = freeCell(near, card.keywords.includes('flying'));
    if (!cell) return null;
    spawned[side] += 1;
    const row = Math.max(0, Math.min(ECONOMY.rows - 1, side === 'A' ? ECONOMY.rows - 1 - cell.y : cell.y - ECONOMY.rows));
    const unit = planeBoost(makeCombatant({ instanceId: id, cardId: card.id, star, col: cell.x, row, side, card }, bonus[side], commanders[side], 0, evo[side]));
    unit.x = cell.x;
    unit.y = cell.y;
    unit.maxHp = Math.max(1, Math.round(unit.maxHp * life));
    unit.hp = unit.maxHp;
    unit.nextAttack = tick + 2;
    unit.nextStep = tick + 1;
    unit.ability = null;
    unit.survive = false;
    unit.persist = 0;
    unit.token = !revived;
    unit.revived = revived;
    if (shape) shape(unit);
    units.push(unit);
    push(tick, { kind: 'spawn', side, sourceId: source.instanceId, sourceName: source.name, targetId: unit.instanceId, targetName: unit.name, unit: { ...snapshot(unit), maxHp: unit.maxHp }, icon: '✦', text });
    emit(revived ? 'ally_returns' : 'token_made', { side, unit }, tick);
    emit('ally_enters', { side, unit }, tick);
    return unit;
  }
  function dealDamage(attacker, defender, amount, tick, mode) {
    if (amount <= 0 || defender.hp <= 0) return 0;
    let dealt = amount;
    const warded = defender.pro && (attacker.colors || []).some(color => defender.pro.includes(color));
    if (warded || (defender.keywords.includes('protection') && (attacker.subtypes.includes('Dragon') || attacker.subtypes.includes('Demon')))) {
      dealt = Math.max(1, Math.ceil(dealt / 2));
      push(tick, { kind: 'ability', side: defender.side, sourceId: defender.instanceId, sourceName: defender.name, icon: '⛨', text: possessive(defender.name) + ' protection halves the damage.' });
    }
    const absorbed = Math.min(defender.shield, dealt);
    defender.shield -= absorbed;
    const broke = absorbed > 0 && defender.shield <= 0;
    let hpDamage = dealt - absorbed;
    const before = defender.hp;
    const threshold = Math.max(attacker.keywords.includes('deathtouch') ? BALANCE.deathtouchThreshold : 0, attacker.execute || 0);
    let executed = false;
    if (hpDamage > 0 && before - hpDamage > 0 && threshold > 0 && before - hpDamage <= defender.maxHp * threshold) {
      hpDamage = before;
      executed = true;
    }
    let survived = false;
    let undying = false;
    const nextHp = before - hpDamage;
    if (nextHp <= 0 && !defender.survive && defender.undying) {
      // Rafiq's Undying Knight: the champion refuses to fall, once.
      const back = Math.max(1, Math.round(defender.maxHp * defender.undying));
      defender.undying = 0;
      defender.hp = back;
      undying = true;
      hpDamage = Math.max(0, before - back);
    } else if (nextHp <= 0 && defender.survive) {
      // Persist (Kitchen Finks, Murderous Redcap) returns with part of its life.
      const back = defender.persist ? Math.max(1, Math.round(defender.maxHp * defender.persist)) : 1;
      defender.hp = back;
      defender.survive = false;
      survived = true;
      hpDamage = Math.max(0, before - back);
    } else defender.hp = Math.max(0, nextHp);
    push(tick, {
      kind: 'damage', side: defender.side, sourceId: attacker.instanceId, targetId: defender.instanceId,
      sourceName: attacker.name, targetName: defender.name, amount: dealt, hp: defender.hp, shield: defender.shield, icon: '⚔',
      via: mode.via || (mode.fromAttack ? (mode.reach > 1 ? 'shot' : 'melee') : 'spell'),
      text: attacker.name + ' deals ' + dealt + ' damage to ' + defender.name + '.',
    });
    if (absorbed) push(tick, { kind: 'absorb', side: defender.side, targetId: defender.instanceId, targetName: defender.name, amount: absorbed, text: defender.name + ' prevents ' + absorbed + ' damage.' });
    if (broke) {
      emit('shield_broken', { side: defender.side, unit: defender }, tick);
      // Atraxa's Phyrexian Ward: a broken shield grows the others.
      const shielded = living(defender.side).filter(ally => ally !== defender && ally.shield > 0);
      const ward = shielded.length ? evoReady(defender.side, 'ward_spread') : null;
      if (ward) for (const ally of shielded) growShield(ally, ward.amount * round, tick, ward.name);
    }
    hpDamage = Math.min(before, hpDamage);
    const drain = mode.fromAttack ? (bonus[attacker.side].effects.drain || 0) / 100 : 0;
    const ratio = Math.min(1.5, drain + (attacker.keywords.includes('lifelink') || mode.drain ? 1 : 0) + (attacker.lifesteal || 0));
    const raw = attacker.hp > 0 ? Math.round(hpDamage * ratio) : 0;
    const heal = Math.min(attacker.maxHp - attacker.hp, raw);
    if (raw > 0 && attacker.side) gained(attacker.side, Math.max(0, heal), raw - Math.max(0, heal), tick, attacker.instanceId?.endsWith('-commander') ? null : attacker);
    if (heal > 0) {
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + heal);
      const viaLink = attacker.keywords.includes('lifelink');
      push(tick, {
        kind: 'heal', side: attacker.side, sourceId: attacker.instanceId, sourceName: attacker.name, amount: heal, hps: hpMap([attacker]), icon: '♥',
        text: viaLink ? possessive(attacker.name) + ' lifelink gains ' + heal + ' life.' : attacker.name + ' drains ' + heal + ' life.',
      });
    }
    if (executed && defender.hp <= 0) {
      const how = attacker.keywords.includes('deathtouch') ? 'deathtouch' : 'execute';
      push(tick, { kind: 'ability', side: attacker.side, sourceId: attacker.instanceId, sourceName: attacker.name, targetName: defender.name, icon: '☠', text: possessive(attacker.name) + ' ' + how + ' destroys ' + defender.name + '.' });
    }
    if (undying) {
      push(tick, { kind: 'heal', side: defender.side, sourceId: defender.instanceId, sourceName: defender.name, amount: defender.hp, hps: hpMap([defender]), icon: '↺', evolution: 'rafiq-undying', text: defender.name + ' refuses to fall (Undying Knight) and fights on with ' + defender.hp + ' life.' });
      emit('survives', { side: defender.side, unit: defender }, tick);
    } else if (survived && defender.persist) {
      push(tick, { kind: 'ability', side: defender.side, sourceId: defender.instanceId, sourceName: defender.name, icon: '↺', text: defender.name + ' persists and returns with ' + defender.hp + ' life.' });
      emit('survives', { side: defender.side, unit: defender }, tick);
      emit('ally_returns', { side: defender.side, unit: defender }, tick);
      // It enters again, so an ability that fires once on entering fires again.
      if (CAST_KINDS.has(defender.ability?.kind) && !defender.ability.cooldown) cast(defender, tick);
    } else if (survived) {
      push(tick, { kind: 'ability', side: defender.side, sourceId: defender.instanceId, sourceName: defender.name, icon: '⛨', text: defender.name + ' becomes indestructible and survives with 1 life.' });
      emit('survives', { side: defender.side, unit: defender }, tick);
    }
    if (defender.hp <= 0) onDeath(defender, tick, attacker);
    return hpDamage;
  }
  function cast(unit, tick) {
    const ability = unit.ability;
    if (!ability || unit.hp <= 0) return;
    const kind = ability.kind;
    if (kind === 'enter_ping') {
      const amount = ability.amount * unit.star;
      const targets = ability.target === 'all' ? foesOf(unit) : [pick(unit, ability.target, true)].filter(Boolean);
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '☄', text: unit.name + ' casts a damage spell.' });
      for (const target of targets) dealDamage(unit, target, amount, tick, { fromAttack: false });
    } else if (kind === 'enter_stun') {
      const target = pick(unit, ability.target || 'front', true);
      if (target) {
        target.stun = Math.max(target.stun, ability.ticks + unit.star - 1);
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, targetId: target.instanceId, targetName: target.name, ticks: target.stun, icon: '⌛', text: unit.name + ' removes ' + target.name + ' from combat for ' + target.stun + ' beats.' });
      }
    } else if (kind === 'enter_shield') {
      let target;
      if (ability.target === 'escort') {
        // Re-evaluate after deaths, summons and equipment bonuses on every pulse.
        target = living(unit.side).filter(ally => ally !== unit)
          .sort((a, b) => b.atk - a.atk || b.hp - a.hp || compareId(a, b))[0] || unit;
      } else target = ability.target === 'self' ? unit : allyWeakest(unit);
      const amount = ability.amount * unit.star;
      target.shield += amount;
      push(tick, { kind: 'shield', side: unit.side, sourceId: unit.instanceId, targetId: target.instanceId, sourceName: unit.name, targetName: target.name, amount, shield: target.shield, icon: '⛨', text: unit.name + ' gives ' + target.name + ' a shield of ' + amount + '.' });
    } else if (kind === 'enter_heal') {
      const amount = ability.amount * unit.star;
      const allies = living(unit.side);
      // Gaining life at the start of a fight raises each creature's life past full.
      for (const ally of allies) { ally.maxHp += amount; ally.hp += amount; }
      push(tick, { kind: 'heal', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, amount, hps: hpMap(allies), icon: '♥', text: unit.name + ' gives each ally +' + amount + ' life.' });
      gained(unit.side, amount * allies.length, 0, tick, unit);
    } else if (kind === 'enter_drain') {
      const blacks = units.filter(entry => entry.side === unit.side && entry.hp > 0 && entry.colors.includes('B')).length;
      const amount = ability.mode === 'devotion' ? (ability.amount + (ability.perBlack || 1) * blacks) * unit.star : ability.amount * unit.star;
      const targets = ability.target === 'all' ? foesOf(unit) : [pick(unit, 'weakest', true)].filter(Boolean);
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '♥', text: unit.name + ' drains ' + amount + ' life from ' + (ability.target === 'all' ? 'each opposing creature' : 'the weakest enemy') + '.' });
      for (const target of targets) dealDamage(unit, target, amount, tick, { fromAttack: false, drain: true });
    } else if (kind === 'enter_buff' && ability.target === 'all') {
      // Craterhoof Behemoth: more creatures, bigger stampede.
      const allies = living(unit.side);
      const amount = ability.amount * unit.star * allies.length;
      for (const ally of allies) ally.atk += amount;
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '⚔', team: true, text: unit.name + ' gives each of your creatures +' + amount + ' attack.' });
    } else if (kind === 'enter_buff') {
      const choices = living(unit.side).filter(ally => ally.instanceId !== unit.instanceId);
      const pool = (choices.length ? choices : living(unit.side)).sort(compareId);
      if (pool.length) {
        const target = pool[Math.floor(rng() * pool.length)];
        const amount = ability.amount * unit.star;
        target.atk += amount;
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, targetId: target.instanceId, targetName: target.name, sourceName: unit.name, icon: '⚔', text: possessive(unit.name) + ' cascade gives ' + target.name + ' +' + amount + ' power.' });
      }
    } else if (kind === 'enter_haste') {
      const amount = ability.amount * unit.star;
      for (const ally of living(unit.side)) ally.interval = Math.max(3, ally.interval - amount);
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '⚡', text: unit.name + ' adds mana. Allies attack ' + amount + ' sooner.' });
    } else if (kind === 'exalted') {
      if (living(unit.side).length === 1) {
        const amount = ability.amount * unit.star;
        unit.atk += amount;
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '⚔', text: unit.name + ' is exalted for +' + amount + ' power.' });
      }
      const shielded = foesOf(unit).filter(foe => foe.shield > 0).sort((a, b) => b.shield - a.shield || compareId(a, b));
      if (shielded[0]) {
        const amount = shielded[0].shield;
        shielded[0].shield = 0;
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, targetId: shielded[0].instanceId, targetName: shielded[0].name, sourceName: unit.name, amount, shield: 0, icon: '⛨', text: unit.name + ' destroys a shield of ' + amount + ' on ' + shielded[0].name + '.' });
      }
    } else if (kind === 'enter_slay') {
      const target = pick(unit, 'strongest', true);
      if (target) {
        const percent = ability.percent[unit.star - 1];
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, targetId: target.instanceId, targetName: target.name, icon: '☠', text: unit.name + ' hunts ' + target.name + ' for ' + percent + '% of its life.' });
        dealDamage(unit, target, Math.max(1, Math.round(target.maxHp * percent / 100)), tick, { fromAttack: false });
      }
    } else if (kind === 'artifact_buff') {
      // Steel Overseer: artifact creatures and equipped creatures grow.
      const allies = living(unit.side).filter(ally => ally.artifact || ally.gear);
      const amount = ability.amount * unit.star;
      const life = ability.life * unit.star;
      for (const ally of allies) { ally.atk += amount; ally.maxHp += life; ally.hp += life; }
      if (allies.length) push(tick, { kind: 'heal', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, amount: life, hps: hpMap(allies), icon: '⚙', text: unit.name + ' gives ' + allies.length + (allies.length === 1 ? ' artifact' : ' artifacts') + ' +' + amount + ' attack and +' + life + ' life.' });
    } else if (kind === 'gear_shield') {
      // Stoneforge Mystic: shields your equipped creatures, else your weakest.
      const geared = living(unit.side).filter(ally => ally.gear).sort(compareId);
      const amount = ability.amount * unit.star;
      for (const target of geared.length ? geared : [allyWeakest(unit)]) {
        target.shield += amount;
        push(tick, { kind: 'shield', side: unit.side, sourceId: unit.instanceId, targetId: target.instanceId, sourceName: unit.name, targetName: target.name, amount, shield: target.shield, icon: '⛨', text: unit.name + ' gives ' + target.name + ' a shield of ' + amount + '.' });
      }
    } else if (kind === 'tax') {
      // Thalia: the enemy commander's first spell costs more, so it comes later.
      const enemy = casters[unit.side === 'A' ? 'B' : 'A'];
      const amount = ability.amount * unit.star;
      if (enemy) {
        enemy.nextSpell += amount;
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '⚖', text: unit.name + ' taxes ' + enemy.commander.name + ': its next spell comes ' + amount + ' beats later.' });
      }
    } else if (kind === 'stun_fliers') {
      const fliers = foesOf(unit).filter(foe => foe.keywords.includes('flying'));
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '✈', text: fliers.length ? unit.name + ' taps enemy fliers.' : unit.name + ' finds no enemy fliers.' });
      for (const foe of fliers) {
        foe.stun = Math.max(foe.stun, ability.ticks);
        dealDamage(unit, foe, ability.amount * unit.star, tick, { fromAttack: false });
      }
    }
    if (kind !== 'draw_attack') notifySphinx(unit, tick);
    if (CAST_KINDS.has(kind)) emit('ally_casts', { side: unit.side, unit }, tick);
    const echo = bonus[unit.side].effects.echo;
    if (echo && CAST_KINDS.has(kind) && echoes[unit.side] < 3) {
      const target = pick(unit, 'weakest', true);
      if (target) {
        echoes[unit.side]++;
        push(tick, { kind: 'bond', side: unit.side, text: teams[unit.side].bond.name + ' echoes ' + unit.name + ' for ' + echo + ' damage.' });
        dealDamage(unit, target, echo, tick, { fromAttack: false });
      }
    }
    // Niv-Mizzet: every ability your creatures use makes him strike.
    const niv = casters[unit.side];
    if (niv?.commander.passive.kind === 'spellslinger' && CAST_KINDS.has(kind) && sparks[unit.side] < 40) {
      const target = randomFoe(niv);
      if (target) {
        sparks[unit.side] += 1;
        charges[unit.side] += 1;
        // Niv-Mizzet's Crescendo: each Spark hits harder than the last.
        const crescendo = evo[unit.side].spark_crescendo;
        const amount = sparkDamage(round) + (crescendo ? Math.min(crescendo.cap, crescendo.amount * (sparks[unit.side] - 1)) : 0);
        push(tick, { kind: 'commander', side: unit.side, sourceId: niv.instanceId, sourceName: niv.commander.name, spell: 'Spark', spellKind: 'spark', targetId: target.instanceId, targetName: target.name, amount, icon: '⚡', text: niv.commander.name + ' answers ' + possessive(unit.name) + ' ability with ' + amount + ' damage to ' + target.name + '.' });
        dealDamage(niv, target, amount, tick, { fromAttack: false, via: 'commander' });
        // Chain Lightning: the Spark arcs on to a second enemy.
        const chain = evo[unit.side].spark_chain;
        const next = chain ? randomFoe(niv, target) : null;
        if (next) {
          const arc = Math.max(1, Math.round(amount * chain.amount / 100));
          push(tick, { kind: 'commander', side: unit.side, sourceId: niv.instanceId, sourceName: niv.commander.name, spell: 'Spark', spellKind: 'spark', targetId: next.instanceId, targetName: next.name, amount: arc, icon: '⚡', evolution: chain.id, text: 'The Spark arcs on to ' + next.name + ' for ' + arc + ' damage.' });
          dealDamage(niv, next, arc, tick, { fromAttack: false, via: 'commander' });
        }
        // Mind Flow: the creature that set it off grows stronger.
        const flow = evo[unit.side].spark_empower;
        if (flow && unit.hp > 0) unit.atk += flow.amount * round;
      }
    }
  }
  function attack(unit, target, tick) {
    if (!target) return;
    const first = !unit.struck;
    unit.struck = true;
    const { thorn, frost, hunt } = bonus[unit.side].effects;
    const strike = { fromAttack: true, reach: unit.reach };
    let hit = unit.atk + (first ? thorn || 0 : 0);
    // Critical hits (combos.mjs): double damage on the first attack, or on a
    // target outside its side's front line.
    const crit = unit.crit && ((unit.crit.when === 'first' && first) || (unit.crit.when === 'back' && target.row > 0) || unit.crit.when === 'always');
    if (crit) {
      hit = Math.round(hit * unit.crit.amount);
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '✸', crit: true, combo: unit.cardId, text: unit.name + ' lands a critical hit on ' + target.name + '.' });
      note(unit, 'fires');
    }
    const dealt = dealDamage(unit, target, hit, tick, strike);
    if (crit) note(unit, 'damage', Math.round(dealt / 2));
    if (first && frost && target.hp > 0) stun(unit, target, frost, tick, teams[unit.side].bond.name);
    if (first && hunt) unit.atk += hunt;
    if (unit.doubleStrike) {
      unit.doubleStrike--;
      if (unit.hp && target.hp) {
        push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, ...(unit.flurry ? { icon: '✸', crit: true } : {}), text: unit.name + (unit.flurry ? ' strikes again with a critical hit.' : ' strikes twice.') });
        dealDamage(unit, target, unit.flurry ? unit.atk * 2 : unit.atk, tick, strike);
        if (!unit.doubleStrike) unit.flurry = false;
      }
    }
    // Stromkirk Noble: each attack makes it stronger.
    if (unit.ability?.kind === 'grow' && unit.hp > 0 && unit.made < unit.ability.max) {
      unit.made += 1;
      const amount = unit.ability.amount * unit.star;
      unit.atk += amount;
      push(tick, { kind: 'ability', side: unit.side, sourceId: unit.instanceId, sourceName: unit.name, icon: '▲', text: unit.name + ' grows: +' + amount + ' attack.' });
    }
    // Sword of Fire and Ice: each attack also hits another enemy.
    if (unit.splash && unit.hp > 0) {
      const other = randomFoe(unit, target);
      if (other) dealDamage(unit, other, unit.splash, tick, { fromAttack: false });
    }
    const riders = units.filter(entry => entry.side === unit.side && entry.hp > 0 && entry.ability?.kind === 'attack_ping').sort(compareId);
    for (const rider of riders) {
      const victim = target.hp > 0 ? target : pick(rider, 'front', true);
      if (victim) dealDamage(rider, victim, rider.ability.amount * rider.star, tick, { fromAttack: false });
    }
    unit.nextAttack = tick + unit.interval;
  }

  function stun(source, target, ticks, tick, name) {
    target.stun = Math.max(target.stun, ticks);
    push(tick, { kind: 'ability', side: source.side, sourceId: source.instanceId, targetId: target.instanceId,
      sourceName: name, targetName: target.name, ticks, icon: '⌛', text: name + ' stuns ' + target.name + ' for ' + ticks + ' beats.' });
  }
  function castCommander(caster, tick) {
    const commander = caster.commander;
    let amount = Math.round(spellPower(commander, round) * (caster.timingPower || 1));
    const spell = commander.spell;
    const evolved = evo[caster.side];
    if (spell.kind === 'breath') amount = Math.round(amount * (1 + commander.passive.perColor * colorCount(caster.side)));
    // The Ur-Dragon's Rising Fire: each breath in a fight burns hotter.
    if (spell.kind === 'breath' && evolved.fire_grows) amount = Math.round(amount * (1 + evolved.fire_grows.amount / 100 * ((caster.casts || 0) + 1)));
    caster.casts = (caster.casts || 0) + 1;
    const base = { kind: 'commander', side: caster.side, sourceId: caster.instanceId, sourceName: commander.name, spell: spell.name, spellKind: spell.kind, icon: '✦' };
    // Spellstutter Sprite: counters the spell.
    const stutter = foesOf(caster).filter(unit => unit.counters > 0 && unit.stun <= 0).sort(compareId)[0];
    if (stutter) {
      stutter.counters -= 1;
      push(tick, { kind: 'ability', side: stutter.side, sourceId: stutter.instanceId, sourceName: stutter.name, icon: '✋', text: stutter.name + ' counters ' + possessive(commander.name) + ' ' + spell.name + '.' });
      return;
    }
    if (spell.kind === 'breath') {
      const target = pick(caster, 'strongest', true);
      if (!target) return;
      push(tick, { ...base, targetId: target.instanceId, targetName: target.name, amount, text: commander.name + ' casts ' + spell.name + ' at ' + target.name + '.' });
      dealDamage(caster, target, amount, tick, { fromAttack: false, via: 'commander' });
      if (evolved.fire_storm) {
        // Elemental Storm: every other enemy burns too.
        const burn = Math.round(amount * evolved.fire_storm.amount / 100);
        push(tick, { kind: 'ability', side: caster.side, sourceId: caster.instanceId, sourceName: commander.name, icon: '🌪', evolution: evolved.fire_storm.id, text: 'Elemental Storm burns every other enemy for ' + burn + '.' });
        for (const foe of foesOf(caster).filter(foe => foe !== target).sort(compareId)) dealDamage(caster, foe, burn, tick, { fromAttack: false, via: 'commander' });
      } else if (colorCount(caster.side) >= 3) {
        for (const foe of foesOf(caster).filter(foe => foe !== target && gap(foe, target) <= 1)) {
          dealDamage(caster, foe, Math.round(amount * spell.splash), tick, { fromAttack: false, via: 'commander' });
        }
      }
    } else if (spell.kind === 'thirst') {
      if (evolved.thirst_twice) amount = Math.round(amount * (1 + evolved.thirst_twice.amount / 100));
      const first = pick(caster, 'weakest', true);
      if (!first) return;
      // Edgar's Crimson Feast: the second-weakest enemy is drained too.
      const second = evolved.thirst_twice ? foesOf(caster).filter(foe => foe !== first && !foe.shroud).sort((a, b) => a.hp - b.hp || compareId(a, b))[0] : null;
      for (const target of second ? [first, second] : [first]) {
        if (target.hp <= 0) continue;
        push(tick, { ...base, targetId: target.instanceId, targetName: target.name, amount, text: commander.name + ' casts ' + spell.name + ' on ' + target.name + '.' });
        const lost = dealDamage(caster, target, amount, tick, { fromAttack: false, via: 'commander' });
        const ally = allyWeakest(caster);
        if (!target.hp) {
          const vampires = living(caster.side).filter(unit => unit.subtypes.includes('Vampire'));
          for (const vampire of vampires) vampire.atk += spell.feast;
          if (vampires.length) push(tick, { kind: 'ability', side: caster.side, sourceId: caster.instanceId, text: 'Blood court grants Vampires +' + spell.feast + ' attack.' });
        }
        const drained = Math.min(lost, ally.maxHp - ally.hp);
        if (ally && ally.hp > 0 && drained > 0) {
          ally.hp = Math.min(ally.maxHp, ally.hp + drained);
          push(tick, { kind: 'heal', side: caster.side, sourceId: caster.instanceId, sourceName: commander.name, amount: drained, hps: hpMap([ally]), icon: '♥', text: ally.name + ' drinks ' + drained + ' life.' });
          gained(caster.side, drained, 0, tick);
        }
      }
    } else if (spell.kind === 'outburst') {
      // Niv-Mizzet's Overload: more Sparks count, and the blast splashes.
      const overload = evolved.outburst_overload;
      amount = Math.round(amount * (1 + spell.perSpark * Math.min(overload ? overload.cap : spell.cap, charges[caster.side])));
      charges[caster.side] = 0;
      const target = pick(caster, 'back', true);
      if (!target) return;
      push(tick, { ...base, targetId: target.instanceId, targetName: target.name, amount, text: commander.name + ' casts ' + spell.name + ' at ' + target.name + '.' });
      dealDamage(caster, target, amount, tick, { fromAttack: false, via: 'commander' });
      if (overload) {
        for (const foe of foesOf(caster).filter(foe => foe !== target && gap(foe, target) <= 1).sort(compareId)) {
          dealDamage(caster, foe, Math.round(amount * overload.splash / 100), tick, { fromAttack: false, via: 'commander' });
        }
      }
    } else if (spell.kind === 'courage') {
      const ally = [...living(caster.side)].sort((a, b) => b.atk - a.atk || b.hp - a.hp || compareId(a, b))[0];
      if (!ally) return;
      ally.atk += amount;
      // Rafiq's Flurry: more strikes, each one critical.
      const flurry = evolved.courage_flurry;
      ally.doubleStrike = spell.strikes + (flurry ? flurry.strikes : 0);
      if (flurry) ally.flurry = true;
      if (!ally.keywords.includes('lifelink')) ally.keywords = [...ally.keywords, 'lifelink'];
      push(tick, { ...base, allyId: ally.instanceId, allyName: ally.name, amount, text: commander.name + ' casts ' + spell.name + ' on ' + ally.name + ': +' + amount + ' attack, lifelink and a double strike.' });
    } else if (spell.kind === 'fling') {
      const allies = living(caster.side);
      const target = pick(caster, 'strongest', true);
      if (!allies.length || !target) return;
      // A small team keeps its creatures: Fling only sacrifices once there are spares.
      // Korvold's Gleeful Fling: sacrifices sooner and hurls harder.
      const gleeful = evolved.fling_more;
      const victim = allies.length >= (gleeful ? gleeful.at : spell.sacrificeAt) ? [...allies].sort((a, b) => a.hp - b.hp || compareId(a, b))[0] : null;
      const hurl = amount + (victim ? victim.atk * (gleeful ? gleeful.hurl : 2) : 0);
      if (victim) {
        push(tick, { ...base, allyId: victim.instanceId, allyName: victim.name, targetId: target.instanceId, targetName: target.name, amount: hurl, text: commander.name + ' casts ' + spell.name + ', hurling ' + victim.name + ' at ' + target.name + '.' });
        onDeath(victim, tick);
      } else push(tick, { ...base, targetId: target.instanceId, targetName: target.name, amount: hurl, text: commander.name + ' casts ' + spell.name + ' at ' + target.name + '.' });
      dealDamage(caster, target, hurl, tick, { fromAttack: false, via: 'commander' });
      if (target.hp > 0) stun(caster, target, spell.stun, tick, spell.name);
    } else if (spell.kind === 'proliferate') {
      const allies = living(caster.side);
      if (!allies.length) return;
      const grow = {};
      for (const ally of allies) {
        ally.atk += amount;
        if (ally.shield > 0) ally.shield += amount * 2;
        else if (ally.keywords.some(word => KEYWORD_SET.includes(word))) ally.shield = Math.ceil(amount * spell.regrow);
        grow[ally.instanceId] = ally.shield;
      }
      push(tick, { ...base, amount, shields: grow, text: commander.name + ' casts ' + spell.name + ': each creature gets +' + amount + ' attack and shields grow.' });
      // Atraxa's Compleat Growth: the Gambit adds life as well.
      if (evolved.gambit_life) {
        const life = amount * evolved.gambit_life.amount;
        for (const ally of allies) growLife(ally, life, tick, ally.name + ' grows (Compleat Growth): +' + life + ' life.');
      }
    }
    // Young Pyromancer: an Elemental for each spell your commander casts.
    const pyros = living(caster.side).filter(unit => unit.ability?.kind === 'spawn_on_cast' && unit.made < unit.ability.max + unit.star).sort(compareId);
    for (const pyro of pyros) {
      pyro.made += 1;
      spawn(pyro, SPAWN_TOKENS[pyro.ability.token], pyro.star, pyro, tick, { id: pyro.instanceId + '-t' + pyro.made, text: pyro.name + ' makes an Elemental.' });
    }
    notifySphinx(caster, tick);
    emit('commander_casts', { side: caster.side, unit: null }, tick);
  }

  for (const side of ['A', 'B']) {
    const plane = planeById(planes[side]);
    if (plane && (plane.revive || plane.devotion || (plane.bossLife && facingBoss[side]))) {
      push(0, { kind: 'plane', side, plane: plane.id, icon: plane.icon, text: (side === 'A' ? 'Your ' : 'Enemy ') + 'plane, ' + plane.name + ' · ' + plane.rule });
    }
    const { bond } = teams[side];
    if (bond) {
      push(0, { kind: 'bond', side, text: (side === 'A' ? 'Your ' : 'Enemy ') + bond.name + ' · ' + bond.text });
      const source = living(side)[0];
      const target = pick(source, 'strongest', true);
      if (bond.effects.delay && target) stun(source, target, bond.effects.delay, 0, bond.name);
    }
    for (const trait of traits[side]) {
      if (!trait.tier) continue;
      push(0, { kind: 'trait', side, text: (side === 'A' ? 'Your ' : 'Enemy ') + traitLine(trait), icon: '✦' });
    }
  }
  // The side bit of the seed decides which board resolves enter abilities first.
  const aFirst = (combatSeed & 1) === 0;
  const enterOrder = [...units].sort((a, b) => {
    if (a.side !== b.side) return (a.side === 'A') === aFirst ? -1 : 1;
    return a.row - b.row || a.col - b.col || compareId(a, b);
  });
  for (const unit of enterOrder) {
    if (CAST_KINDS.has(unit.ability?.kind)) cast(unit, 0);
    if (REPEAT.has(unit.ability?.kind) && unit.ability.cooldown) unit.nextAbility = scaledCooldown(unit);
  }
  const opening = units.map(snapshot);
  const commanderInfo = Object.fromEntries(['A', 'B'].filter(side => casters[side]).map(side => [side, {
    attempts: [], id: casters[side].commander.id, name: casters[side].commander.name, spell: casters[side].commander.spell.name,
  }]));
  let tick = 0;
  for (; tick <= BALANCE.maxTicks && living('A').length && living('B').length; tick++) {
    const ready = units.filter(unit => unit.hp > 0 && unit.stun <= 0 && Math.min(unit.nextAttack, unit.nextStep) <= tick);
    const aFirstThisTick = ((combatSeed + tick) & 1) === 0;
    ready.sort((a, b) => {
      if (a.side !== b.side) return (a.side === 'A') === aFirstThisTick ? -1 : 1;
      return depth(a) - depth(b) || a.x - b.x || compareId(a, b);
    });
    const acted = new Set();
    for (const unit of ready) {
      if (unit.hp <= 0 || unit.stun > 0 || acted.has(unit)) continue;
      acted.add(unit);
      if (!unit.target || unit.target.hp <= 0) unit.target = pick(unit, 'auto');
      const target = unit.target;
      if (!target) continue;
      // A closer enemy that walked into reach draws a melee unit's attack.
      const near = unit.reach === 1 && gap(unit, target) > 1 && !unit.keywords.includes('flying') && !unit.keywords.includes('unblockable')
        ? foesOf(unit).filter(foe => gap(unit, foe) <= 1).sort((a, b) => spread(unit, a) - spread(unit, b) || compareId(a, b))[0]
        : null;
      if (near) unit.target = near;
      if (gap(unit, unit.target) <= unit.reach) {
        if (unit.nextAttack <= tick) attack(unit, unit.target, tick);
      } else if (unit.nextStep <= tick) {
        // A packed back line can strand a flier behind an unbroken wall
        // of enemy fliers. Engage an enemy in reach when the route is blocked.
        if (!step(unit, unit.target, tick)) {
          const blocker = foesOf(unit).filter(foe => gap(unit, foe) <= unit.reach)
            .sort((a, b) => spread(unit, a) - spread(unit, b) || compareId(a, b))[0];
          if (blocker) {
            unit.target = blocker;
            if (unit.nextAttack <= tick) attack(unit, blocker, tick);
          }
        }
        unit.nextStep = tick + unit.step;
        unit.nextAttack = Math.max(unit.nextAttack, tick + 1);
      }
    }
    if (tick > 0) {
      const casting = units.filter(unit => unit.hp > 0 && unit.stun <= 0 && REPEAT.has(unit.ability?.kind) && unit.nextAbility <= tick).sort(compareId);
      for (const unit of casting) {
        cast(unit, tick);
        unit.nextAbility = tick + scaledCooldown(unit);
      }
      for (const side of aFirstThisTick ? ['A', 'B'] : ['B', 'A']) {
        const caster = casters[side];
        if (!caster || caster.nextSpell > tick || !living(side).length || !foesOf(caster).length) continue;
        // The playback meter follows actual attempts, including interrupted spells.
        commanderInfo[side].attempts.push(tick);
        castCommander(caster, tick);
        caster.nextSpell = tick + Math.max(10, caster.commander.spell.every - caster.spellHaste);
      }
      // The boss marks the cells where the enemy stands thickest, then strikes
      // them. Creatures that leave the marked cells in time are spared.
      for (const side of aFirstThisTick ? ['A', 'B'] : ['B', 'A']) {
        const plan = bossPlan[side];
        const foeSide = side === 'A' ? 'B' : 'A';
        if (!plan || !living(side).length || !living(foeSide).length) continue;
        if (plan.lands === tick && plan.cells) {
          const { move, cells } = plan;
          const hits = living(foeSide).filter(unit => inZone(cells, unit)).sort(compareId);
          push(tick, { kind: 'boss-move', side, sourceId: casters[side].instanceId, sourceName: casters[side].name, move: move.id, icon: move.icon, cells, hits: hits.map(unit => unit.instanceId), text: move.name + (hits.length ? ' strikes ' + hits.length + (hits.length === 1 ? ' creature.' : ' creatures.') : ' strikes empty ground.') });
          for (const unit of hits) if (unit.hp > 0) dealDamage(casters[side], unit, Math.max(1, Math.round(unit.maxHp * move.power)), tick, { fromAttack: false, via: 'commander' });
          plan.cells = null;
        } else if (tick >= BOSS_TIMING.first && (tick - BOSS_TIMING.first) % BOSS_TIMING.every === 0) {
          // Aim inside the enemy's half only.
          const top = foeSide === 'A' ? 0 : FIELD.rows - ECONOMY.rows;
          const half = { cols: FIELD.cols, rows: ECONOMY.rows };
          const local = living(foeSide).map(unit => ({ x: unit.x, y: unit.y - top }));
          const zone = pickZone(plan.move.shape, local, half);
          if (!zone) continue;
          plan.cells = zone.cells.map(cell => ({ x: cell.x, y: cell.y + top }));
          plan.lands = tick + BOSS_TIMING.warn;
          push(tick, { kind: 'boss-warn', side, sourceId: casters[side].instanceId, sourceName: casters[side].name, move: plan.move.id, icon: plan.move.icon, cells: plan.cells, lands: plan.lands, text: casters[side].name + ' readies ' + plan.move.name + '.' });
        }
      }
      // Korvold's Sacrificial Altar: a steady sacrifice for Treasure.
      for (const side of aFirstThisTick ? ['A', 'B'] : ['B', 'A']) {
        const altar = evo[side].altar;
        const allies = living(side);
        if (!altar || tick % altar.every || allies.length < altar.at || !living(side === 'A' ? 'B' : 'A').length) continue;
        // Only a creature already below half its life is offered up.
        const victim = [...allies].sort((a, b) => a.hp - b.hp || compareId(a, b))[0];
        if (victim.hp * 2 >= victim.maxHp || !evoReady(side, 'altar')) continue;
        push(tick, { kind: 'ability', side, sourceId: casters[side]?.instanceId, sourceName: altar.name, allyId: victim.instanceId, allyName: victim.name, icon: '⚱', evolution: altar.id, text: altar.name + ': ' + victim.name + ' is sacrificed for a Treasure.' });
        const struck = [...living(side === 'A' ? 'B' : 'A')].sort((a, b) => b.atk - a.atk || b.hp - a.hp || compareId(a, b))[0];
        const hurl = victim.atk * altar.hurl;
        onDeath(victim, tick);
        if (struck && hurl > 0 && struck.hp > 0) dealDamage(casters[side] || victim, struck, hurl, tick, { fromAttack: false, via: 'commander' });
        bank(victim, 1, tick, altar.name);
      }
    }
    for (const unit of units) if (unit.stun > 0) unit.stun -= 1;
    if (!living('A').length || !living('B').length) break;
  }
  tick = Math.min(tick, BALANCE.maxTicks);
  const survivors = { A: living('A'), B: living('B') };
  let winner;
  if (survivors.A.length && !survivors.B.length) winner = 'A';
  else if (survivors.B.length && !survivors.A.length) winner = 'B';
  else if (!survivors.A.length && !survivors.B.length) winner = 'draw';
  else {
    const total = side => units.filter(unit => unit.side === side).reduce((sum, unit) => sum + Math.max(0, unit.hp), 0);
    const left = total('A');
    const right = total('B');
    winner = left === right ? 'draw' : left > right ? 'A' : 'B';
  }
  const end = winner === 'draw' ? 'The fight ends in a draw.' : (winner === 'A' ? 'Your board wins the fight.' : 'The opposing board wins the fight.');
  push(tick, { kind: 'end', text: end });
  return {
    rulesVersion: RULES_VERSION,
    seed: combatSeed,
    round,
    level: { A: boardA?.level ?? null, B: boardB?.level ?? null },
    winner,
    ticks: tick,
    survivors: { A: survivors.A.length, B: survivors.B.length },
    survivorUnits: { A: survivors.A.map(publicUnit), B: survivors.B.map(publicUnit) },
    healthLoss: {
      A: winner === 'A' ? 0 : lossAmount(survivors.B.length, round),
      B: winner === 'B' ? 0 : lossAmount(survivors.A.length, round),
    },
    traits: { A: traits.A, B: traits.B },
    commanders: commanderInfo,
    bonds: { A: teams.A.bond?.key || null, B: teams.B.bond?.key || null },
    // Mana each side banks for next round from Treasure (capped by TREASURE_CAP).
    treasure: { A: treasure.A, B: treasure.B },
    // Combo engines that fired (combos.mjs), most active first, and how many
    // runaway trigger chains were stopped. For the post-fight explanation.
    combos: { A: comboList(comboStats.A), B: comboList(comboStats.B) },
    // The commander evolutions each side fought with (evolutions.mjs).
    evolutions: { A: Object.values(evo.A).map(effect => effect.id), B: Object.values(evo.B).map(effect => effect.id) },
    loops,
    opening,
    events,
    log: events.map(event => event.text).filter(Boolean),
  };
}

function comboList(stats) {
  return Object.values(stats).sort((a, b) => b.fires - a.fires || b.damage - a.damage || (a.cardId < b.cardId ? -1 : 1));
}

// True when every creature on a recorded board stands on the current field (each
// side is FIELD.cols wide and ECONOMY.rows deep) with a known card and star.
// Boards recorded before the field changed size can hold creatures on rows that
// no longer exist; draft() throws on those, so callers check first.
export function fitsField(board) {
  if (!board || !Array.isArray(board.units)) return false;
  const cells = new Set();
  return board.units.every(unit => {
    if (!unit || typeof unit !== 'object' || ![1, 2, 3].includes(unit.star)) return false;
    try { cardById(unit.cardId); } catch { return false; }
    if (!Number.isInteger(unit.col) || unit.col < 0 || unit.col >= FIELD.cols || !Number.isInteger(unit.row) || unit.row < 0 || unit.row >= ECONOMY.rows) return false;
    const cell = unit.col + ':' + unit.row;
    if (cells.has(cell)) return false;
    cells.add(cell);
    return true;
  });
}

function draft(board, side) {
  if (!board || !Array.isArray(board.units)) throw new Error('Board ' + side + ' needs a units array.');
  // Each piece of equipment fights on one creature only.
  const worn = new Set();
  return board.units.map((unit, index) => {
    const card = cardById(unit.cardId);
    if (![1, 2, 3].includes(unit.star)) throw new Error(card.name + ' needs a star level of 1, 2, or 3.');
    if (!Number.isInteger(unit.col) || unit.col < 0 || unit.col >= FIELD.cols || !Number.isInteger(unit.row) || unit.row < 0 || unit.row >= ECONOMY.rows) {
      throw new Error(card.name + ' is off the 6 by 3 board.');
    }
    return {
      instanceId: typeof unit.instanceId === 'string' && unit.instanceId ? unit.instanceId : side + index,
      cardId: card.id,
      star: unit.star,
      col: unit.col,
      row: unit.row,
      side,
      card,
      gear: isEquipment(unit.gear) && !worn.has(unit.gear) && worn.add(unit.gear) ? unit.gear : null,
    };
  });
}

const STEPS = [[0, 1], [0, -1], [-1, 0], [1, 0], [-1, 1], [1, 1], [-1, -1], [1, -1]];

function teamBonus(units, commander) {
  const traits = teamTraits(units, commander);
  const group = formation(units);
  const bond = group.active ? group.bond : null;
  return { traits, bond, bonus: { ...bonusFrom(traits), effects: bond?.effects || {} } };
}

// Same pre-cast stats for the arena, inspector and replay. No opening casts.
export function previewUnit(unit, units, commander, level, plane = null, facingBoss = false) {
  const { bonus } = teamBonus(units, commander);
  const preview = makeCombatant({ ...unit, card: cardById(unit.cardId), side: 'A' }, bonus, commanderById(commander), capFor(level) - units.length);
  const boost = planeStats(plane, preview, commanderById(commander)?.colors || [], facingBoss);
  if (boost.atk !== 1) preview.atk = Math.max(0, Math.round(preview.atk * boost.atk));
  if (boost.hp !== 1) { preview.maxHp = Math.max(1, Math.round(preview.maxHp * boost.hp)); preview.hp = preview.maxHp; }
  return preview;
}

function makeCombatant(unit, bonus, commander, open = 0, evolved = {}) {
  const stats = bondStats(applyBonus(baseStats(unit.card, unit.star), bonus, unit.card), bonus.effects, unit.row);
  let shield = stats.shield;
  if (unit.card.keywords.includes('vigilance')) shield += BALANCE.vigilanceShield * unit.star;
  if (commander?.passive.kind === 'keywords' && unit.card.keywords.some(word => KEYWORD_SET.includes(word))) {
    stats.atk = Math.max(0, Math.round(stats.atk * (1 + commander.passive.bonus)));
  }
  const exalted = exaltedBonus(commander, open);
  if (exalted) {
    stats.atk = Math.max(0, Math.round(stats.atk * (1 + exalted)));
    stats.hp = Math.max(1, Math.round(stats.hp * (1 + exalted)));
  }
  const types = subtypes(unit.card.typeLine);
  let keywords = unit.card.keywords;
  if (commander?.passive.kind === 'vampire' && types.includes('Vampire')) {
    if (!keywords.includes('lifelink')) keywords = [...keywords, 'lifelink'];
    stats.atk = Math.max(0, Math.round(stats.atk * (1 + commander.passive.vampireBonus)));
    stats.hp = Math.max(1, Math.round(stats.hp * (1 + commander.passive.vampireBonus)));
  }
  const haste = (bonus.effects.study || 0) / 100 + (bonus.abilityHaste || 0) + (commander?.passive.kind === 'spellslinger' ? commander.passive.haste : 0);
  // Equipment: flat bonuses on top of everything else, so it suits any creature.
  const gear = isEquipment(unit.gear) ? artifactById(unit.gear) : null;
  let step = stepTicks(unit.card);
  let nextAttack = stats.nextAttack;
  const combo = comboOf(unit.card);
  // Equipment champions (combos.mjs gear_boost) get more from what they wear.
  // Rafiq's Armory evolution adds to every creature's gear.
  const boost = 1 + (combo?.do === 'gear_boost' ? combo.amount / 100 : 0) + (evolved.gear_mastery ? evolved.gear_mastery.amount / 100 : 0);
  if (gear) {
    stats.atk += Math.round((gear.attack || 0) * boost);
    stats.hp += Math.round((gear.life || 0) * boost);
    if (gear.lifeScale) stats.hp = Math.max(1, Math.round(stats.hp * gear.lifeScale));
    if (gear.lifelink && !keywords.includes('lifelink')) keywords = [...keywords, 'lifelink'];
    if (gear.haste) {
      nextAttack = 0;
      step = Math.min(step, BALANCE.hasteStep);
    }
  }
  const ability = unit.card.ability?.kind && unit.card.ability.kind !== 'none' ? unit.card.ability : null;
  const persist = ability?.persist || 0;
  const cell = fieldCell(unit.side, unit.col, unit.row);
  return {
    x: cell.x,
    y: cell.y,
    reach: reachOf(unit.card),
    step,
    nextStep: 0,
    target: null,
    instanceId: unit.instanceId,
    cardId: unit.cardId,
    name: unit.card.name,
    star: unit.star,
    col: unit.col,
    row: unit.row,
    side: unit.side,
    colors: unit.card.colors,
    keywords,
    subtypes: types,
    ability,
    maxHp: stats.hp,
    hp: stats.hp,
    atk: stats.atk,
    interval: stats.interval,
    nextAttack,
    nextAbility: Infinity,
    shield,
    stun: 0,
    survive: ability?.kind === 'survive_once' || persist > 0,
    persist,
    artifact: /\bArtifact\b/.test(unit.card.typeLine),
    gear: gear?.id || null,
    shroud: !!gear?.shroud,
    pro: gear?.protection || null,
    splash: gear?.splash || 0,
    clamp: gear?.treasure || 0,
    // Spellstutter Sprite's counters; tokens and growth made so far.
    counters: ability?.kind === 'counter' ? ability.amount + (unit.star === 3 ? 1 : 0) : 0,
    made: 0,
    lifesteal: bonus.lifesteal || 0,
    execute: Math.max(bonus.execute || 0, (bonus.effects.execute || 0) / 100),
    abilityHaste: Math.min(0.6, haste),
    // Combo engines (combos.mjs): what it answers, and how often it may.
    combo: activeCombo(unit.card),
    fired: 0,
    comboLimit: activeCombo(unit.card) ? comboLimit(activeCombo(unit.card), unit.star) : 0,
    crit: combo?.do === 'crit' ? { when: combo.when, amount: combo.amount } : null,
    gone: false,
  };
}

function makeToken(side, spot, round, bonus, index = 0) {
  const base = tokenStats(round);
  const stats = bondStats({ ...base, shield: bonus.shield || 0 }, bonus.effects, spot.row);
  const cell = fieldCell(side, spot.col, spot.row);
  const hp = Math.max(1, Math.round(stats.hp * (1 + (bonus.health || 0))));
  return {
    x: cell.x, y: cell.y, reach: 1, step: BALANCE.walkStep, nextStep: 0, target: null,
    instanceId: side + '-vampire' + (index ? '-' + (index + 1) : ''), cardId: VAMPIRE_TOKEN.id, name: VAMPIRE_TOKEN.name, star: round >= 6 ? 2 : 1, col: spot.col, row: spot.row, side,
    colors: VAMPIRE_TOKEN.colors, keywords: VAMPIRE_TOKEN.keywords, subtypes: ['Vampire'], ability: null,
    maxHp: hp, hp, atk: Math.max(1, Math.round(stats.atk * (1 + (bonus.damage || 0)))), interval: stats.interval, nextAttack: 2, nextAbility: Infinity,
    shield: stats.shield, stun: 0, survive: false, lifesteal: bonus.lifesteal || 0, execute: Math.max(bonus.execute || 0, (bonus.effects.execute || 0) / 100), abilityHaste: 0, gone: false, token: true,
  };
}

// The commander acts like a creature that never takes damage and stands off the field.
// Relics: Arcane Signet brings every spell sooner; Jeweled Lotus casts the first at once.
function commanderUnit(side, commander, relics = [], timing = null, haste = 0) {
  const spellHaste = relics.reduce((sum, id) => sum + (artifactById(id).spellHaste || 0), 0) - (timing?.every || 0) + haste;
  const opener = relics.some(id => artifactById(id).opener);
  const first = commander.spell.first + (timing?.first || 0);
  return {
    instanceId: side + '-commander', name: commander.name, side, commander, x: (FIELD.cols - 1) / 2, y: side === 'A' ? -1 : FIELD.rows,
    hp: 1, maxHp: 1, keywords: [], subtypes: [], colors: commander.colors, lifesteal: 0, execute: 0, atk: 0,
    nextSpell: opener ? 1 : Math.max(1, first - spellHaste - (timing?.every || 0)), spellHaste, timingPower: timing?.power || 1,
  };
}

// A board's relics: known relic ids, once each, at most three.
function boardRelics(board) {
  if (!Array.isArray(board?.relics)) return [];
  return [...new Set(board.relics.filter(isRelic))].slice(0, 3);
}

function scaledCooldown(unit) {
  return Math.max(4, Math.round(unit.ability.cooldown * (1 - (unit.abilityHaste || 0))));
}

// Display only: the life each listed unit has after a heal. Outcomes never read it.
function hpMap(list) {
  return Object.fromEntries(list.map(unit => [unit.instanceId, unit.hp]));
}

function snapshot(unit) {
  return {
    instanceId: unit.instanceId, cardId: unit.cardId, name: unit.name, side: unit.side, star: unit.star,
    row: unit.row, col: unit.col, x: unit.x, y: unit.y, hp: unit.maxHp, shield: unit.shield, atk: unit.atk, interval: unit.interval,
    reach: unit.reach, token: unit.token === true, gear: unit.gear || null,
  };
}

function publicUnit(unit) {
  return {
    instanceId: unit.instanceId, cardId: unit.cardId, name: unit.name, star: unit.star,
    col: unit.col, row: unit.row, x: unit.x, y: unit.y, hp: unit.hp, maxHp: unit.maxHp,
  };
}
