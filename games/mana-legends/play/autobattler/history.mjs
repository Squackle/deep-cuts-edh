// A local replay notebook. No network, rewards, account data or expedition writes.
import { commanderById } from './commanders.mjs';
import { buildOpponent, runBoard, ELITE_ROUNDS, SHOWDOWN_ROUND } from './economy.mjs';
import { validLineup } from './lineup.mjs';
import { validateBoard } from './online.mjs';
import { isPlane } from './planes.mjs';
import { ECONOMY, RULES_VERSION } from './roster.mjs';
import { simulate } from './simulate.mjs';
import { browserStorage } from './storage.mjs';

const KEY = 'mana-legends-review-1';
const KEEP = 16, LIMIT = 80000;
const uint = n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff;
const winner = side => ['A', 'B', 'draw'].includes(side);
const label = (side, us = 'A') => side === 'draw' ? 'Draw' : side === us ? 'Win' : 'Loss';

function formation(raw) {
  if (raw?.rulesVersion !== RULES_VERSION || !raw.commander || raw.round > ECONOMY.roundsToWin) return null;
  if (raw.plane != null && !isPlane(raw.plane)) return null;
  const { board } = validateBoard(raw);
  if (!board) return null;
  delete board.traits; // simulate derives these again from card ids
  delete board.skin;
  return board;
}

// A share code only needs relative id ordering for ties. Use new ids so even
// an edited local record cannot append a name in an instanceId.
export function encodeFormation(raw) {
  const board = formation(raw);
  if (!board) return null;
  const ids = board.units.map(unit => unit.instanceId).sort();
  for (const unit of board.units) unit.instanceId = 'u' + (1 + ids.indexOf(unit.instanceId));
  return 'ML1.' + btoa(JSON.stringify(board));
}

export function decodeFormation(code) {
  if (typeof code !== 'string' || code.length > 4096 || !code.startsWith('ML1.')) return null;
  try {
    const board = formation(JSON.parse(atob(code.slice(4))));
    return board && encodeFormation(board) === code ? board : null;
  } catch { return null; }
}

// Seed both legs from an unordered pair of canonical codes. An exhibition
// always gives both friends the same two seatings, with no progression hooks.
export function challenge(raw, code) {
  const mine = encodeFormation(raw);
  const a = decodeFormation(mine), b = decodeFormation(code);
  if (!a || !b || a.round !== b.round) return null;
  let seed = 2166136261;
  for (const char of [mine, code].sort().join('|')) seed = Math.imul(seed ^ char.charCodeAt(0), 16777619) >>> 0;
  return { attack: simulate(a, b, seed), defense: simulate(b, a, seed) };
}

function checked(row) {
  if (row?.version !== RULES_VERSION || !uint(row.seed) || !uint(row.ticks) || !winner(row.winner)) return null;
  const a = formation(row.a);
  if (!a) return null;
  const b = row.b ? formation(row.b) : null;
  if (row.b && (!b || a.round !== b.round)) return null;
  if (!b && (!uint(row.aiSeed) || !validLineup(row.lineup))) return null;
  if (row.rematch != null && (b || a.round !== SHOWDOWN_ROUND || !commanderById(row.rematch))) return null;
  if (row.elite && (b || !ELITE_ROUNDS.includes(a.round))) return null;
  const defenses = Array.isArray(row.defenses) ? row.defenses.filter(d => uint(d?.seed) && winner(d.result)).slice(0, 8) : [];
  return { version: RULES_VERSION, seed: row.seed, ticks: row.ticks, winner: row.winner, a, b,
    elite: row.elite === true, rematch: row.rematch || null, legacyBoss: row.legacyBoss === true,
    practice: row.practice === true, aiSeed: b ? null : row.aiSeed, lineup: b ? null : row.lineup, defenses };
}

export function historyRows(storage = browserStorage) {
  try {
    const json = storage.getItem(KEY);
    if (!json || json.length > LIMIT) return [];
    const rows = JSON.parse(json);
    return Array.isArray(rows) ? rows.slice(0, KEEP).map(checked).filter(Boolean) : [];
  } catch { return []; }
}

function write(rows, storage) {
  rows.length = Math.min(rows.length, KEEP);
  while (rows.length && JSON.stringify(rows).length > LIMIT) rows.pop();
  storage.setItem(KEY, JSON.stringify(rows));
}

export function rememberFight(state, storage = browserStorage) {
  const result = state.lastResult;
  if (result?.rulesVersion !== RULES_VERSION) return;
  const row = checked({ version: result.rulesVersion, seed: result.seed, ticks: result.ticks, winner: result.winner,
    a: runBoard(state), b: state.match?.source === 'player' ? state.opponent : null,
    elite: state.opponent?.elite, rematch: state.opponent?.showdown ? state.opponent.commander : null,
    legacyBoss: !!state.opponent?.boss && !state.opponent.bossMove,
    aiSeed: state.seed, lineup: state.lineup, practice: state.mode === 'practice' });
  if (row) write([row, ...historyRows(storage)], storage);
}

export function replay(record) {
  const row = checked(record);
  if (!row) return null;
  // Rebuild AI from the original pool. Its copy and star rules differ from
  // those of a player, and round eight requires the real boss flag.
  const rival = row.b || buildOpponent(row.aiSeed, row.a.round, row.practice ? 'practice' : 'expedition', row.a.plane, row.lineup,
    { elite: row.elite, commander: row.rematch });
  if (!row.b && row.legacyBoss) delete rival.bossMove;
  const result = simulate(row.a, rival, row.seed);
  return result.ticks === row.ticks && result.winner === row.winner ? result : null;
}

// Scrubbing reads only the event stream. A flyer and a walker can share a
// tile and both armies can carry the same instance id.
export function replayAt(result, tick) {
  const units = new Map(result.opening.map(unit => [unit.side + ':' + unit.instanceId, { ...unit }]));
  for (const event of result.events) {
    if (event.tick > tick) break;
    const key = event.side + ':';
    if (event.kind === 'death') units.delete(key + event.targetId);
    if (event.kind === 'spawn') units.set(key + event.unit.instanceId, { ...event.unit });
    const target = units.get(key + event.targetId);
    if (target && (event.kind === 'damage' || event.kind === 'shield')) {
      if (Number.isFinite(event.hp)) target.hp = event.hp;
      if (Number.isFinite(event.shield)) target.shield = event.shield;
    }
    if (event.kind === 'heal') for (const [id, hp] of Object.entries(event.hps || {})) {
      const healed = units.get(key + id);
      if (healed) healed.hp = hp;
    }
    const moving = event.kind === 'move' && units.get(key + event.sourceId);
    if (moving) { moving.x = event.x; moving.y = event.y; }
  }
  return [...units.values()];
}

function review(el, result) {
  const slider = el('input', { type: 'range', min: 0, max: result.ticks, value: 0, 'aria-label': 'Replay beat', style: 'width:100%;min-height:44px' });
  const board = el('div', { style: 'display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:2px;width:min(100%,340px);margin:auto' });
  const report = el('div', { class:'note', 'aria-live':'polite' });
  function show() {
    const tick = Number(slider.value);
    const units = replayAt(result, tick);
    const cells = [];
    for (let y = 5; y >= 0; y--) for (let x = 0; x < 6; x++) {
      const here = units.filter(unit => unit.x === x && unit.y === y);
      const name = unit => (unit.side === 'A' ? 'Ally ' : 'Rival ') + unit.name + ' · ' + unit.hp + ' life' +
        (unit.shield ? ' · ' + unit.shield + ' shield' : '');
      cells.push(el('span', {
        title: here.map(name).join(', '),
        style: 'border-radius:5px;background:' + (y < 3 ? '#123649' : '#38253e') + ';display:grid;text-align:center;align-content:center;min-height:34px;font:700 12px/1.25 system-ui',
      }, ...here.map(unit => el('span', {
        'aria-label': name(unit), style: 'color:' + (unit.side === 'A' ? '#81ffdd' : '#ffb096'),
      }, unit.name.split(' ').slice(0,2).map(part => part[0]).join(''),
        el('small', { class: 'replay-life' }, String(unit.hp) + (unit.shield ? ' ◇' : ''))))));
    }
    board.replaceChildren(...cells);
    const events = result.events.filter(e => e.tick === tick && e.text);
    report.replaceChildren(el('b', {}, 'Beat ' + tick + ' of ' + result.ticks),
      ...events.map(event => el('div', {}, event.text)));
  }
  slider.addEventListener('input', show);
  show();
  return el('section', { class:'locker-group' }, el('p', { class:'note' }, 'Allies in teal · Rivals in orange. Slide to review each beat.'),
    board, slider, report);
}

export function historyPanel(el) {
  const rows = historyRows();
  const note = text => el('p', { class:'note' }, text);
  if (!rows.length) return note('Finish a fight to review it here. This device keeps up to 16 fights from the current rules.');
  const picker = el('select', { 'aria-label':'Recorded fight', style:'width:100%;min-height:44px' },
    ...rows.map(({a, winner, b, practice}, i) => el('option', { value:i },
      (i ? '#' + (i+1) : 'Latest') + ' · R' + a.round + ' · ' + commanderById(a.commander).name + ' · ' + label(winner) + (practice ? ' · Practice' : b ? ' · Recorded' : ''))));
  const body = el('div', {style:'min-width:0'});
  const button = (title, onClick) => el('button', { type:'button', class:'tool', onClick }, title);
  function select() {
    const row = rows[Number(picker.value)];
    const result = replay(row);
    if (!result) { body.replaceChildren(note('This fight could not be reproduced.')); return; }
    const field = el('textarea', { 'aria-label':'Formation code', rows:2, maxlength:4096, placeholder:'Paste a friend’s formation code',
      style:'width:100%;resize:vertical;font:14px monospace' });
    const status = el('div', { role:'status', class:'note' });
    const record = el('p', { class:'note' });
    function stats() {
      const wins = row.defenses.filter(d => d.result === 'B').length;
      const draws = row.defenses.filter(d => d.result === 'draw').length;
      record.textContent = row.defenses.length ? 'Recent local defenses · ' + wins + ' wins · ' + draws + ' draws · ' + (row.defenses.length - wins - draws) + ' losses' : '';
    }
    stats();
    body.replaceChildren(
      el('details', { class:'review-invite' }, el('summary', {}, 'Share or challenge a friend'),
        note('Compare round ' + row.a.round + ' formations offline. Each takes both sides. No rewards or rankings.'), field,
        el('div', { class:'info-actions' },
          button('Copy mine', async () => {
            field.value = encodeFormation(row.a);
            try { await navigator.clipboard.writeText(field.value); status.textContent = 'Formation copied.'; }
            catch { field.select(); status.textContent = 'Select and copy the code above.'; }
          }),
          button('Challenge', () => {
            const pair = challenge(row.a, field.value.trim());
            if (!pair) { status.textContent = 'Use a valid formation from this rules version and round.'; return; }
            const { seed, winner } = pair.defense;
            row.defenses = [{ seed, result:winner }, ...row.defenses.filter(d => d.seed !== seed)].slice(0,8);
            write(rows, browserStorage);
            stats();
            status.textContent = 'Attack · ' + label(pair.attack.winner) + '  /  Defense · ' + label(winner, 'B');
          })), status, record),
      review(el, result));
  }
  picker.addEventListener('change', select);
  select();
  return el('section', {style:'min-width:0'}, picker, body);
}
