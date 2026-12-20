// Earned, local collection data only. Reuse the result screen's attribution,
// including its definition of total damage and healing. Nothing enters a board.
import { fightStats } from './insights.mjs';
import { UNITS, cardById } from './roster.mjs';

const ids = new Set(UNITS.map(card => card.id));
const EMPTY = Object.freeze({ battles: 0, victories: 0, kills: 0, damage: 0, healing: 0, merges: 0, bestDamage: 0, bestHealing: 0, bestKills: 0 });
const fields = Object.keys(EMPTY);
const plain = value => !!value && Object.getPrototypeOf(value) === Object.prototype;
const count = value => Number.isSafeInteger(value) && value >= 0;

export function validRecords(records) {
  return plain(records) && Object.entries(records).every(([id, row]) =>
    ids.has(id) && plain(row) && Object.keys(row).length === fields.length &&
    fields.every(key => count(row[key])) && row.victories <= row.battles &&
    row.bestDamage <= row.damage && row.bestKills <= row.kills && row.bestHealing <= row.healing);
}

export function creatureRecord(profile, id) {
  return profile.creatures?.[id] || EMPTY;
}

function record(profile, id) {
  profile.creatures ||= {};
  return profile.creatures[id] ||= { ...EMPTY };
}

// Called on a writable copy only after the run + round duplicate check.
// Count a card once per battle, aggregating all copies and revivals into its
// per-battle personal best. No token or opponent earns a collection entry.
export function recordBattle(profile, result) {
  const totals = new Map();
  for (const unit of fightStats(result).units) {
    if (unit.side !== 'A' || !ids.has(unit.cardId)) continue;
    const sum = totals.get(unit.cardId) || { damage: 0, healing: 0, kills: 0 };
    sum.damage += unit.damage;
    sum.healing += unit.healing;
    sum.kills += unit.kills;
    totals.set(unit.cardId, sum);
  }
  for (const [id, sum] of totals) {
    const row = record(profile, id);
    row.battles++;
    if (result.winner === 'A') row.victories++;
    row.damage += sum.damage;
    row.healing += sum.healing;
    row.kills += sum.kills;
    row.bestDamage = Math.max(row.bestDamage, sum.damage);
    row.bestHealing = Math.max(row.bestHealing, sum.healing);
    row.bestKills = Math.max(row.bestKills, sum.kills);
  }
}

// A purchase can resolve several merges before the new board renders.
// nextId only advances as units are created, including intermediate ranks.
export function recordMerges(profile, run, merges) {
  if (!merges?.length || !count(run.nextId)) return false;
  const last = profile.lastMerge;
  if (last?.runId === run.runId && last.nextId >= run.nextId) return false;
  for (const unit of merges) record(profile, unit.cardId).merges++;
  profile.lastMerge = { runId: run.runId, nextId: run.nextId };
  return true;
}

const medals = [
  { rank: 'Bronze', battles: 1 },
  { rank: 'Silver', battles: 5 },
  { rank: 'Gold', battles: 15 },
];
const TITLE_WINS = 10;
function title(id) {
  return { id: 'mastery:creature:' + id, name: 'Title: ' + cardById(id).name + ' ally' };
}
export function creatureTitles(profile) {
  return Object.entries(profile.creatures || {}).filter(([, row]) => row.victories >= TITLE_WINS).map(([id]) => title(id));
}

// The disclosure is keyboard and touch accessible without an extra dialog.
export function creatureMedal(el, profile, card) {
  const row = creatureRecord(profile, card.id);
  const next = medals.find(medal => row.battles < medal.battles);
  const rank = medals.filter(medal => row.battles >= medal.battles).at(-1)?.rank;
  const name = (rank || 'Mastery') + ' · ' + row.battles + (row.battles === 1 ? ' fight' : ' fights');
  // Keep the 51-card collection light. Construct the per-card breakdown
  // only on first expansion, reusing it if this card is toggled again.
  const onToggle = ({ currentTarget: panel }) => {
    if (!panel.open || panel.childElementCount > 1) return;
    const line = (label, value) => el('div', {}, el('dt', {}, label), el('dd', {}, String(value)));
    panel.append(el('div', {},
      el('dl', {}, line('Victories', row.victories), line('Merges', row.merges),
        line('Kills', row.kills), line('Damage', row.damage), line('Healing', row.healing)),
      el('strong', {}, 'Best in one fight'),
      el('dl', {}, line('Kills', row.bestKills), line('Damage', row.bestDamage), line('Healing', row.bestHealing)),
      next ? el('p', {}, next.rank + ' at ' + next.battles + (next.battles === 1 ? ' fight.' : ' fights.')) : null,
      el('p', {}, row.victories >= TITLE_WINS ? 'Equip the ' + card.name + ' ally title in Progression.' : 'Win ' + TITLE_WINS + ' fights to earn a title.')));
  };
  return el('details', { class: 'creature-record', 'data-medal': rank, onToggle },
    el('summary', { 'aria-label': card.name + ' · ' + name }, name));
}
