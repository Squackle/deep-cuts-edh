// Pure helpers for what the page shows. Nothing here changes a run or a fight.
import { ECONOMY, TRAIT_TABLE, capFor } from './roster.mjs';

// Enemy rows to draw, front row last. Empty back rows are hidden so the
// opposing board takes only the space it uses. The front row always shows.
export function enemyRows(units) {
  const deepest = units.reduce((most, unit) => Math.max(most, unit.row), 0);
  const rows = [];
  for (let row = deepest; row >= 0; row--) rows.push(row);
  return rows;
}

// How many copies of a creature, at each star, the player already owns.
export function copiesOwned(state, cardId) {
  const owned = [...state.bench, ...state.board].filter(unit => unit.cardId === cardId);
  return {
    one: owned.filter(unit => unit.star === 1).length,
    two: owned.filter(unit => unit.star === 2).length,
    any: owned.length,
  };
}

// What buying one more copy would do: nothing, add a pair, or finish a merge.
export function mergeHint(state, cardId) {
  const owned = copiesOwned(state, cardId);
  if (!owned.any) return null;
  if (owned.one >= 2) {
    const toThree = owned.two >= 2;
    return { kind: 'merge', text: toThree ? '★★★' : '★★', label: toThree ? 'completes a merge into 3 stars' : 'completes a merge into 2 stars' };
  }
  if (owned.one === 1) return { kind: 'pair', text: '2/3', label: 'you own 1 copy' };
  return { kind: 'owned', text: 'owned', label: 'you own a higher star copy' };
}

export function boardCount(state) {
  return { used: state.board.length, cap: capFor(state.level) };
}

// The next breakpoint for a trait, or null when it is maxed or unused.
export function traitGoal(trait) {
  if (!trait.count) return null;
  const table = TRAIT_TABLE[trait.color];
  const next = table.thresholds.find(row => row.count > trait.count);
  return next ? { count: next.count, label: next.label } : null;
}

// Both boards can use the same instance ids (a saved player board may also
// have a "u3"), so units on screen are keyed by side and id.
export function unitKey(side, id) {
  return side + ':' + id;
}

const other = side => (side === 'A' ? 'B' : 'A');

// Which side the source and the target of a fight event belong to.
export function eventKeys(event) {
  const side = event.side;
  if (!side) return { source: null, target: null };
  if (event.kind === 'damage') return { source: event.sourceId ? unitKey(other(side), event.sourceId) : null, target: unitKey(side, event.targetId) };
  if (event.kind === 'ability' && event.targetId) return { source: unitKey(side, event.sourceId), target: unitKey(other(side), event.targetId) };
  return {
    source: event.sourceId ? unitKey(side, event.sourceId) : null,
    target: event.targetId ? unitKey(side, event.targetId) : null,
  };
}

// Follows life and shields through a fight from its event log.
export function makeLifeTracker(opening) {
  const units = new Map();
  for (const unit of opening || []) units.set(unitKey(unit.side, unit.instanceId), { hp: unit.hp, max: unit.hp, shield: unit.shield || 0 });
  return {
    get(key) { return units.get(key) || null; },
    apply(event) {
      const changed = [];
      const touch = (key, patch) => {
        const entry = key && units.get(key);
        if (!entry) return;
        Object.assign(entry, patch);
        changed.push(key);
      };
      const { target } = eventKeys(event);
      if (event.kind === 'damage' && Number.isFinite(event.hp)) touch(target, { hp: event.hp, ...(Number.isFinite(event.shield) ? { shield: event.shield } : {}) });
      else if (event.kind === 'heal' && event.hps) for (const [id, hp] of Object.entries(event.hps)) touch(unitKey(event.side, id), { hp, ...(Number.isFinite(event.maxHps?.[id]) ? { max: event.maxHps[id] } : {}) });
      else if (event.kind === 'shield' && Number.isFinite(event.shield)) touch(target, { shield: event.shield });
      else if (event.kind === 'ability' && Number.isFinite(event.shield)) touch(target, { shield: event.shield });
      else if (event.kind === 'death') touch(target, { hp: 0, shield: 0 });
      else if (event.kind === 'spawn' && event.unit) {
        const key = unitKey(event.side, event.unit.instanceId);
        units.set(key, { hp: event.unit.hp, max: event.unit.maxHp || event.unit.hp, shield: event.unit.shield || 0 });
        changed.push(key);
      }
      return changed;
    },
  };
}

export const BENCH_SIZE = ECONOMY.benchSize;

// Damage each creature dealt in a fight, highest first, from the event log.
// Damage events carry the defender's side, so the source is on the other side.
export function damageReport(result) {
  const totals = new Map();
  for (const event of result?.events || []) {
    if (event.kind !== 'damage' || !event.sourceId || !event.side) continue;
    const side = other(event.side);
    const key = unitKey(side, event.sourceId);
    const entry = totals.get(key) || { key, side, id: event.sourceId, name: event.sourceName || 'A creature', damage: 0 };
    entry.damage += event.amount || 0;
    totals.set(key, entry);
  }
  return [...totals.values()].sort((a, b) => b.damage - a.damage || (a.key < b.key ? -1 : 1));
}

// Keys a desktop player can press during the shop. Never fires while typing in a field.
export const SHORTCUTS = [
  { key: 'd', label: 'D', action: 'reroll', text: 'Reroll the shop' },
  { key: 'f', label: 'F', action: 'level', text: 'Level up' },
  { key: 'l', label: 'L', action: 'lock', text: 'Lock or unlock the shop' },
  { key: 'e', label: 'E', action: 'sell', text: 'Sell the selected creature' },
  { key: ' ', label: 'Space', action: 'fight', text: 'Fight, next round, or skip the fight' },
  { key: 'escape', label: 'Esc', action: 'clear', text: 'Clear the selection' },
];

export function shortcutFor(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const tag = event.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable) return null;
  const key = String(event.key || '').toLowerCase();
  return SHORTCUTS.find(entry => entry.key === key)?.action || null;
}

// Replay can jump over multiple beats. Derive the charge from the timeline
// instead of relying on the last animation callback to have fired.
export function spellCharge(attempts, tick, interval) {
  let start = 0;
  for (const beat of attempts) {
    if (beat > tick) return (tick - start) / (beat - start);
    start = beat;
  }
  return Math.min(1, (tick - start) / interval);
}
