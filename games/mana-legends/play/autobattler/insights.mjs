// What happened in a fight, read from simulate()'s event log: damage, healing,
// shields and kills per creature, the MVP, and a few short lines a player can
// act on. Every number comes from the events. Pure: no DOM.
import { evolutionById } from './evolutions.mjs';
import { TREASURE_CAP } from './simulate.mjs';

const other = side => (side === 'A' ? 'B' : 'A');

export function fightStats(result) {
  const units = new Map();
  const key = (side, id) => side + ':' + id;
  for (const unit of result?.opening || []) {
    units.set(key(unit.side, unit.instanceId), {
      key: key(unit.side, unit.instanceId), side: unit.side, id: unit.instanceId, cardId: unit.cardId, name: unit.name, star: unit.star || 1,
      token: !!unit.token, damage: 0, healing: 0, shielding: 0, taken: 0, prevented: 0, kills: 0, died: false,
    });
  }
  const commander = { A: { damage: 0, casts: 0, healing: 0 }, B: { damage: 0, casts: 0, healing: 0 } };
  const lastHit = new Map();
  for (const event of result?.events || []) {
    if (event.kind === 'spawn' && event.unit) {
      // Made during the fight: counted like a token, never as a creature you fielded.
      const unit = event.unit;
      units.set(key(event.side, unit.instanceId), {
        key: key(event.side, unit.instanceId), side: event.side, id: unit.instanceId, cardId: unit.cardId, name: unit.name, star: unit.star || 1,
        token: true, damage: 0, healing: 0, shielding: 0, taken: 0, prevented: 0, kills: 0, died: false,
      });
    } else if (event.kind === 'damage') {
      const source = units.get(key(other(event.side), event.sourceId));
      const target = units.get(key(event.side, event.targetId));
      if (event.via === 'commander') commander[other(event.side)].damage += event.amount || 0;
      else if (source) source.damage += event.amount || 0;
      if (target) target.taken += event.amount || 0;
      lastHit.set(key(event.side, event.targetId), event.via === 'commander' ? 'commander:' + other(event.side) : source?.key);
    } else if (event.kind === 'absorb') {
      const target = units.get(key(event.side, event.targetId));
      if (target) target.prevented += event.amount || 0;
    } else if (event.kind === 'heal') {
      const total = (event.amount || 0) * Object.keys(event.hps || {}).length;
      const source = units.get(key(event.side, event.sourceId));
      if (source) source.healing += total;
      else if (String(event.sourceId).endsWith('-commander')) commander[event.side].healing += total;
    } else if (event.kind === 'shield') {
      const source = units.get(key(event.side, event.sourceId));
      if (source) source.shielding += event.amount || 0;
    } else if (event.kind === 'commander') {
      commander[event.side].casts += 1;
    } else if (event.kind === 'death') {
      const dead = units.get(key(event.side, event.targetId));
      if (dead) dead.died = true;
      const killer = units.get(lastHit.get(key(event.side, event.targetId)));
      if (killer && killer.side !== event.side) killer.kills += 1;
    }
  }
  const list = [...units.values()];
  for (const unit of list) unit.score = unit.damage + unit.healing * .8 + unit.shielding * .6 + unit.prevented * .3 + unit.kills * 20;
  return { units: list, commander };
}

// The best creature on a side, by damage, healing, shields and kills.
export function mvpOf(stats, side) {
  const mine = stats.units.filter(unit => unit.side === side && !unit.token);
  if (!mine.length) return null;
  return [...mine].sort((a, b) => b.score - a.score || b.damage - a.damage || (a.id < b.id ? -1 : 1))[0];
}

function why(unit) {
  const parts = [];
  if (unit.damage) parts.push(unit.damage + ' damage');
  if (unit.kills) parts.push(unit.kills + (unit.kills === 1 ? ' kill' : ' kills'));
  if (unit.healing) parts.push(unit.healing + ' healing');
  if (unit.shielding) parts.push(unit.shielding + ' shields');
  return parts.join(' · ') || 'held its ground';
}

// The combos that fired for a side, as short rows for the results screen:
// { name, fires, text }. Built from result.combos (simulate.mjs).
export function comboReport(result, side = 'A') {
  return (result?.combos?.[side] || []).filter(row => row.fires > 0).map(row => {
    const parts = [];
    if (row.damage) parts.push(row.damage + ' damage');
    if (row.heal) parts.push(row.heal + ' healing');
    if (row.shield) parts.push(row.shield + ' shields');
    if (row.grow) parts.push('+' + row.grow + ' attack');
    if (row.tokens) parts.push(row.tokens + (row.tokens === 1 ? ' token' : ' tokens'));
    return { cardId: row.cardId, name: row.name, fires: row.fires, text: row.name + ' fired ' + row.fires + (row.fires === 1 ? ' time' : ' times') + (parts.length ? ': ' + parts.join(', ') : '') + '.' };
  });
}

// Up to four short lines, from what happened in this fight.
export function fightInsights(result, side = 'A') {
  const stats = fightStats(result);
  const lines = [];
  const mvp = mvpOf(stats, side);
  const foe = other(side);
  const threat = mvpOf(stats, foe);
  const won = result?.winner === side;
  if (mvp) lines.push({ tone: 'good', text: 'MVP: ' + mvp.name + ' (' + why(mvp) + ').' });
  // Combo engines: how often they answered, and who carried the chain.
  const combos = comboReport(result, side);
  const fired = combos.reduce((sum, row) => sum + row.fires, 0);
  if (fired >= 2) lines.push({ tone: 'good', text: (side === 'A' ? 'Your' : 'Their') + ' combos fired ' + fired + ' times. Most: ' + combos[0].text });
  else if (!won) {
    const theirs = comboReport(result, foe);
    const count = theirs.reduce((sum, row) => sum + row.fires, 0);
    if (count >= 3) lines.push({ tone: 'warn', text: 'Their combos fired ' + count + ' times, led by ' + theirs[0].name + '. Removing it early breaks the chain.' });
  }
  // Treasure from creatures and Skullclamp pays out next round, up to the cap.
  const treasure = result?.treasure?.[side] | 0;
  if (treasure > 0) lines.push({ tone: 'good', text: (side === 'A' ? 'Your' : 'Their') + ' creatures left ' + treasure + ' Treasure: +' + Math.min(TREASURE_CAP, treasure) + ' mana next round.' });
  const spell = stats.commander[side];
  if (spell.casts) lines.push({ tone: 'good', text: 'Your commander cast ' + spell.casts + (spell.casts === 1 ? ' spell' : ' spells') + (spell.damage ? ' for ' + spell.damage + ' damage' : '') + (spell.healing ? ' and ' + spell.healing + ' healing' : '') + '.' });
  if (threat && threat.damage > 0 && !won) {
    const taken = stats.units.filter(unit => unit.side === side).reduce((sum, unit) => sum + unit.taken, 0);
    const share = taken ? Math.round(threat.damage / taken * 100) : 0;
    lines.push({ tone: 'warn', text: 'Enemy ' + threat.name + ' dealt ' + threat.damage + ' damage' + (share >= 30 ? ' (' + share + '% of what you took)' : '') + '. A Disruptor or Assassin can stop it early.' });
  }
  const tank = stats.units.filter(unit => unit.side === side).sort((a, b) => b.taken + b.prevented - (a.taken + a.prevented))[0];
  if (tank && tank.taken + tank.prevented > 0 && tank !== mvp) lines.push({ tone: 'info', text: tank.name + ' absorbed ' + (tank.taken + tank.prevented) + ' damage' + (tank.prevented ? ' (' + tank.prevented + ' prevented)' : '') + '.' });
  const lost = stats.units.filter(unit => unit.side === side && unit.died && !unit.token).length;
  const fielded = stats.units.filter(unit => unit.side === side && !unit.token).length;
  if (!won && fielded && lost === fielded) lines.push({ tone: 'warn', text: (fielded === 1 ? 'Your only creature fell.' : fielded === 2 ? 'Both of your creatures fell.' : 'All ' + fielded + ' of your creatures fell.') + ' Merging copies into stars adds the most power.' });
  return { stats, mvp, threat, lines: lines.slice(0, 4) };
}

// The commander evolutions a side fought with, and how often each showed in the log.
export function evolutionReport(result, side) {
  const ids = result?.evolutions?.[side] || [];
  return ids.map(evolutionById).filter(Boolean).map(option => {
    const acted = (result.events || []).filter(event => event.evolution === option.id && event.side === side).length;
    return { id: option.id, name: option.name, icon: option.icon, acted, text: option.icon + ' ' + option.name + (acted ? ': acted ' + acted + (acted === 1 ? ' time.' : ' times.') : '.') };
  });
}
