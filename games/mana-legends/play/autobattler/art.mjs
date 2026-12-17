// Small illustrations for the guides (Mana Legends 2.8): one picture per step
// of How to play, drawn for this game as inline SVG on a 160 × 100 grid.
// Built with createElementNS from fixed shapes, no markup strings. Decorative:
// each sits beside a heading and a sentence that say the same thing.
const NS = 'http://www.w3.org/2000/svg';
const MANA = { W: '#f5e9b8', U: '#4aa8ff', B: '#a07ad0', R: '#ff6a4a', G: '#4ac070' };

function s(tag, attrs = {}, ...kids) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) if (value != null) node.setAttribute(key, String(value));
  for (const kid of kids.flat()) if (kid) node.append(typeof kid === 'string' ? document.createTextNode(kid) : kid);
  return node;
}
function frame(...kids) {
  return s('svg', { viewBox: '0 0 160 100', class: 'guide-art', 'aria-hidden': 'true', focusable: 'false' }, ...kids);
}
// A little figure: a head on a rounded body, in a team color.
function meeple(x, y, scale = 1, color = '#4fd1c5', { stars = 0 } = {}) {
  const g = s('g', { transform: `translate(${x} ${y}) scale(${scale})` },
    s('ellipse', { cx: 0, cy: 15, rx: 11, ry: 3.2, fill: '#0006' }),
    s('path', { d: 'M-8 14 Q-9 0 0 -1 Q9 0 8 14 Z', fill: color, stroke: '#0a1634', 'stroke-width': 1.6 }),
    s('circle', { cx: 0, cy: -7, r: 6.2, fill: color, stroke: '#0a1634', 'stroke-width': 1.6 }),
    s('circle', { cx: -2, cy: -8, r: 1.1, fill: '#0a1634' }), s('circle', { cx: 2.4, cy: -8, r: 1.1, fill: '#0a1634' }));
  for (let i = 0; i < stars; i++) g.append(star(-5 * (stars - 1) / 2 + i * 5, -19, 3.2, '#ffd24a'));
  return g;
}
function star(x, y, r, fill) {
  const pts = [];
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; pts.push((x + Math.cos(a) * rr).toFixed(1) + ',' + (y + Math.sin(a) * rr).toFixed(1)); }
  return s('polygon', { points: pts.join(' '), fill, stroke: '#0a1634', 'stroke-width': .8 });
}
function arrow(x1, y1, x2, y2, color = '#ffd24a', dashed = false) {
  const a = Math.atan2(y2 - y1, x2 - x1), h = 6;
  return s('g', {},
    s('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': 3, 'stroke-linecap': 'round', 'stroke-dasharray': dashed ? '5 4' : null }),
    s('polygon', { points: [[x2 + Math.cos(a) * 2, y2 + Math.sin(a) * 2], [x2 - Math.cos(a - .5) * h, y2 - Math.sin(a - .5) * h], [x2 - Math.cos(a + .5) * h, y2 - Math.sin(a + .5) * h]].map(p => p.map(v => v.toFixed(1)).join(',')).join(' '), fill: color }));
}
function card(x, y, color, cost) {
  return s('g', { transform: `translate(${x} ${y})` },
    s('rect', { x: -15, y: -20, width: 30, height: 40, rx: 4, fill: '#17305b', stroke: '#f0cf8c', 'stroke-width': 2 }),
    s('rect', { x: -11, y: -16, width: 22, height: 18, rx: 2, fill: color, opacity: .55 }),
    meeple(0, -9, .55, color),
    s('rect', { x: -11, y: 5, width: 22, height: 3, rx: 1.5, fill: '#ffffff55' }),
    s('rect', { x: -11, y: 10, width: 15, height: 3, rx: 1.5, fill: '#ffffff33' }),
    s('circle', { cx: 12, cy: -18, r: 6.5, fill: '#4aa8ff', stroke: '#0a1634', 'stroke-width': 1.5 }),
    s('text', { x: 12, y: -15.2, 'text-anchor': 'middle', 'font-size': 8.5, 'font-weight': 800, fill: '#fff' }, String(cost)));
}
function tiles(x, y, cols, rows, glow = -1) {
  const g = s('g', { transform: `translate(${x} ${y})` });
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r * cols + c;
    g.append(s('rect', { x: c * 19, y: r * 13, width: 17, height: 11, rx: 2.5, fill: i === glow ? '#8ff0d8' : (c + r) % 2 ? '#5d8a5a' : '#6f9c63', stroke: i === glow ? '#fff' : '#0a1634', 'stroke-width': i === glow ? 1.6 : .8, opacity: i === glow ? 1 : .9 }));
  }
  return g;
}

export const GUIDE_ART = {
  recruit: () => frame(
    card(38, 52, MANA.G, 2), card(70, 52, MANA.R, 3),
    arrow(92, 52, 116, 52),
    s('rect', { x: 118, y: 36, width: 30, height: 32, rx: 6, fill: '#0a1634', stroke: '#8fd0ff', 'stroke-width': 1.6, 'stroke-dasharray': '4 3' }),
    meeple(133, 50, .7, MANA.G),
    s('text', { x: 133, y: 82, 'text-anchor': 'middle', 'font-size': 9, 'font-weight': 800, fill: '#cfe1ff' }, 'BENCH')),
  place: () => frame(
    tiles(26, 46, 4, 3, 5),
    card(120, 30, MANA.U, 3),
    arrow(110, 38, 68, 56, '#8ff0d8', true),
    meeple(54, 58, .55, MANA.W), meeple(92, 71, .55, MANA.B)),
  merge: () => frame(
    meeple(20, 52, .75, MANA.R), s('text', { x: 34, y: 58, 'font-size': 14, 'font-weight': 900, fill: '#fff' }, '+'),
    meeple(48, 52, .75, MANA.R), s('text', { x: 62, y: 58, 'font-size': 14, 'font-weight': 900, fill: '#fff' }, '+'),
    meeple(76, 52, .75, MANA.R),
    arrow(92, 52, 110, 52),
    s('circle', { cx: 134, cy: 50, r: 22, fill: '#ffd24a33' }),
    meeple(134, 52, 1.25, MANA.R, { stars: 2 })),
  fight: () => frame(
    meeple(42, 58, 1, '#4fd1c5'), meeple(118, 58, 1, '#ff7a8a'),
    s('path', { d: 'M70 44 L90 64 M90 44 L70 64', stroke: '#fff', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    star(80, 54, 11, '#ffd24a'),
    s('path', { d: 'M22 22 Q60 -2 104 30', fill: 'none', stroke: '#b48cff', 'stroke-width': 3, 'stroke-dasharray': '2 5', 'stroke-linecap': 'round' }),
    s('circle', { cx: 22, cy: 24, r: 7, fill: '#f0cf8c', stroke: '#0a1634', 'stroke-width': 1.5 }),
    s('path', { d: 'M18 22 l2 -5 2 3 2 -4 2 4 2 -3 -1 6 z', fill: '#ffd24a', stroke: '#0a1634', 'stroke-width': .8 }),
    star(108, 32, 6, '#b48cff')),
  artifacts: () => frame(
    s('ellipse', { cx: 80, cy: 46, rx: 32, ry: 22, fill: '#ffd24a22' }),
    s('rect', { x: 60, y: 40, width: 40, height: 22, rx: 3, fill: '#7a4a24', stroke: '#0a1634', 'stroke-width': 1.6 }),
    s('path', { d: 'M60 40 Q80 22 100 40 Z', fill: '#9a5e2e', stroke: '#0a1634', 'stroke-width': 1.6 }),
    s('rect', { x: 76, y: 38, width: 8, height: 10, rx: 1.5, fill: '#ffd24a', stroke: '#0a1634', 'stroke-width': 1 }),
    star(56, 26, 4, '#fff4c0'), star(106, 24, 5, '#fff4c0'), star(94, 14, 3, '#fff4c0'),
    ...[1, 2, 3, 4, 5, 6, 7, 8].map(n => s('g', {},
      s('circle', { cx: 24 + (n - 1) * 16, cy: 84, r: 6, fill: n % 2 === 0 && n < 8 ? '#ffd24a' : '#17305b', stroke: '#0a1634', 'stroke-width': 1.2 }),
      s('text', { x: 24 + (n - 1) * 16, y: 87, 'text-anchor': 'middle', 'font-size': 7.5, 'font-weight': 800, fill: n % 2 === 0 && n < 8 ? '#3d1c00' : '#9fb3d6' }, String(n))))),
  win: () => frame(
    s('path', { d: 'M14 70 Q40 40 64 62 T112 50 T146 36', fill: 'none', stroke: '#ffffff33', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    ...[[14, 70], [30, 56], [46, 54], [64, 62], [80, 62], [96, 52], [112, 50]].map(([x, y], i) => s('circle', { cx: x, cy: y, r: 5.5, fill: i < 5 ? '#4ac070' : '#17305b', stroke: '#0a1634', 'stroke-width': 1.2 })),
    s('circle', { cx: 140, cy: 38, r: 11, fill: '#c0392b', stroke: '#0a1634', 'stroke-width': 1.6 }),
    s('path', { d: 'M135 36 a5 5 0 1 1 10 0 v4 h-10 z', fill: '#fff' }),
    s('circle', { cx: 138, cy: 36, r: 1.3, fill: '#0a1634' }), s('circle', { cx: 142, cy: 36, r: 1.3, fill: '#0a1634' }),
    s('path', { d: 'M126 74 h28 l-3 -14 h-22 z', fill: '#ffd24a', stroke: '#0a1634', 'stroke-width': 1.4 }),
    s('rect', { x: 134, y: 74, width: 12, height: 8, fill: '#c98a12', stroke: '#0a1634', 'stroke-width': 1.2 })),
};

// The five colors on a pentagon, the way Magic's color wheel is drawn.
export const WHEEL = { W: [50, 13], U: [87, 40], B: [73, 83], R: [27, 83], G: [13, 40] };
// Lines between the picked colors, drawn behind the color buttons.
export function wheelLines(picked) {
  const svg = s('svg', { viewBox: '0 0 100 100', class: 'wheel-lines', 'aria-hidden': 'true', focusable: 'false' });
  const order = ['W', 'U', 'B', 'R', 'G'];
  svg.append(s('polygon', { points: order.map(c => WHEEL[c].join(',')).join(' '), fill: 'none', stroke: '#ffffff1c', 'stroke-width': 1.2 }));
  const on = order.filter(c => picked.has(c));
  if (on.length >= 2) {
    svg.append(s('polygon', { points: on.map(c => WHEEL[c].join(',')).join(' '), fill: '#ffd24a22', stroke: '#ffd24a', 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  }
  return svg;
}
export { MANA };
