// Boss moves (2.18): the round 8 boss strikes part of your field on a fixed
// beat, and marks the cells a few beats before the blow lands. Each commander's
// boss has its own shape. It aims where your creatures stand thickest when it
// marks, so a spread-out board takes fewer hits; a creature that walks out of
// the marked cells before the blow is spared, and one that walks in is not.
//
// Only a board built as the boss carries a move (`board.bossMove`), so boss
// fights saved before 2.18 replay exactly as they were fought.

// Beats: the first mark, how long a mark waits before it lands, and the gap
// between marks.
export const BOSS_TIMING = { first: 8, warn: 5, every: 14 };

// power: the share of each struck creature's full life the blow deals (shields soak it first).
export const BOSS_MOVES = [
  { id: 'cataclysm', commander: 'the-ur-dragon', name: 'Cataclysm', icon: '☄', shape: 'columns', power: 0.33, color: '#ff8a3a',
    text: 'Burns the two lanes where you stand thickest.' },
  { id: 'blood-moon', commander: 'edgar-markov', name: 'Blood Moon', icon: '☾', shape: 'square', power: 0.24, color: '#ff3d5e',
    text: 'Drains a 3×3 patch at your densest spot.' },
  { id: 'final-verdict', commander: 'atraxa', name: 'Final Verdict', icon: '⚖', shape: 'row', power: 0.36, color: '#f4f0d8',
    text: 'Judges the whole line where you stand thickest.' },
  { id: 'storm-grid', commander: 'niv-mizzet', name: 'Storm Grid', icon: '✚', shape: 'cross', power: 0.27, color: '#7fd4ff',
    text: 'Lightning down a lane and across a line through your densest spot.' },
  { id: 'duelists-end', commander: 'rafiq', name: "Duelist's End", icon: '⚔', shape: 'column', power: 0.48, color: '#ffe08a',
    text: 'One heavy cut down the lane where you stand thickest.' },
  { id: 'gorge', commander: 'korvold', name: 'Gorge', icon: '♨', shape: 'square', power: 0.24, color: '#c9f27a',
    text: 'Devours a 3×3 patch at your densest spot.' },
];
const BY_ID = new Map(BOSS_MOVES.map(move => [move.id, move]));
const BY_COMMANDER = new Map(BOSS_MOVES.map(move => [move.commander, move]));

export function bossMoveById(id) {
  return BY_ID.get(id) || null;
}
export function bossMoveFor(commanderId) {
  return BY_COMMANDER.get(commanderId) || null;
}

// The cells a shape covers from an anchor, clipped to the field.
export function zoneCells(shape, x, y, field) {
  const cells = [];
  const add = (cx, cy) => { if (cx >= 0 && cy >= 0 && cx < field.cols && cy < field.rows) cells.push({ x: cx, y: cy }); };
  if (shape === 'columns') for (let cy = 0; cy < field.rows; cy++) { add(x, cy); add(x + 1, cy); }
  else if (shape === 'column') for (let cy = 0; cy < field.rows; cy++) add(x, cy);
  else if (shape === 'row') for (let cx = 0; cx < field.cols; cx++) add(cx, y);
  else if (shape === 'square') for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) add(x + dx, y + dy);
  else if (shape === 'cross') {
    for (let cy = 0; cy < field.rows; cy++) add(x, cy);
    for (let cx = 0; cx < field.cols; cx++) if (cx !== x) add(cx, y);
  }
  return cells;
}

// Anchors to try for a shape, in a fixed order so the same fight always replays.
function anchors(shape, field) {
  const list = [];
  if (shape === 'columns') for (let x = 0; x < field.cols - 1; x++) list.push({ x, y: 0 });
  else if (shape === 'column') for (let x = 0; x < field.cols; x++) list.push({ x, y: 0 });
  else if (shape === 'row') for (let y = 0; y < field.rows; y++) list.push({ x: 0, y });
  else for (let y = 0; y < field.rows; y++) for (let x = 0; x < field.cols; x++) list.push({ x, y });
  return list;
}

// The zone that covers the most of `targets` (each with x and y). Ties go to
// the zone nearest the middle of the field, then to the first in order.
export function pickZone(shape, targets, field) {
  const middle = { x: (field.cols - 1) / 2, y: (field.rows - 1) / 2 };
  let best = null;
  for (const anchor of anchors(shape, field)) {
    const cells = zoneCells(shape, anchor.x, anchor.y, field);
    const keys = new Set(cells.map(cell => cell.x + ':' + cell.y));
    const hits = targets.filter(unit => keys.has(unit.x + ':' + unit.y)).length;
    const width = shape === 'columns' ? 0.5 : 0;
    const off = shape === 'row' ? Math.abs(anchor.y - middle.y)
      : shape === 'columns' || shape === 'column' ? Math.abs(anchor.x + width - middle.x)
      : Math.abs(anchor.x - middle.x) + Math.abs(anchor.y - middle.y);
    if (!best || hits > best.hits || (hits === best.hits && off < best.off)) best = { ...anchor, cells, hits, off };
  }
  return best ? { x: best.x, y: best.y, cells: best.cells } : null;
}

export function inZone(cells, unit) {
  return cells.some(cell => cell.x === unit.x && cell.y === unit.y);
}
