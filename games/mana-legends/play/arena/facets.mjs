// Small, reusable cuts for painted miniatures. All colours are baked into the
// existing bone mesh. A separate material or texture per garment is unnecessary.
import { BufferGeometry, Float32BufferAttribute, Color } from '../vendor/three.mjs';

export const tone = (hex, k) => '#' + new Color(hex).multiplyScalar(k).getHexString();

export function facets(k, bone, color, points, triangles, opts = {}, weights) {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new Float32BufferAttribute(points.flat(), 3));
  geo.setIndex(triangles);
  k.add(bone, geo, color, { thin: true, grade: 0.28, ...opts });
  if (weights) {
    const a = geo.attributes.color.array;
    for (let i = 0; i < a.length; i++) a[i] *= weights[Math.floor(i / 3)];
  }
}

// Cross sections run bottom to top. The first vertex faces forward (+Z).
// A zero radius closes the end in a single point. Each band can have its own
// paint and bevel, including the underside of flared hems and rolled cuffs.
export function loft(k, bone, colors, n, rings, opts = {}) {
  const rows = rings.map(([y, w, d = w, x = 0, z = 0]) =>
    Array.from({ length: w ? n : 1 }, (_, i) => {
      const a = ((i + (opts.offset || 0)) * 2 * Math.PI) / n;
      return [x + Math.sin(a) * w, y, z + Math.cos(a) * d];
    }),
  );
  const joined = [];
  let start = 0;
  for (let j = 1; j < rows.length; j++) {
    const bottom = rows[j - 1],
      top = rows[j],
      tris = [];
    const paint = Array.isArray(colors) ? colors[j - 1] : colors;
    for (let i = 0; i < n; i++) {
      const a = i % bottom.length,
        b = (i + 1) % bottom.length;
      const c = bottom.length + (i % top.length),
        d = bottom.length + ((i + 1) % top.length);
      if (a !== b) tris.push(a, b, c);
      if (c !== d) tris.push(b, d, c);
    }
    if (opts.smooth) joined.push(...tris.map((i) => i + start));
    else facets(k, bone, paint, bottom.concat(top), tris, opts);
    start += bottom.length;
  }
  if (opts.smooth) facets(k, bone, colors, rows.flat(), joined, opts);
}

// A tapered, folded diamond. The line through the middle catches the key
// light. Both faces close, including the back of hair, fins and feathers.
export function lock(k, bone, paint, from, to, width, depth, opts = {}) {
  const [x, y, z] = from.map((v, i) => v * 0.6 + to[i] * 0.4);
  const dx = to[0] - from[0],
    dy = to[1] - from[1];
  const a = Math.atan2(dx, -dy),
    u = Math.cos(a) * width,
    v = Math.sin(a) * width;
  const rim = [
    [x - u, y - v, z],
    [x, y, z + depth],
    [x + u, y + v, z],
    [x, y, z - depth],
  ];
  facets(
    k,
    bone,
    paint,
    [from, to, ...rim],
    [0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 2, 1, 3, 2, 1, 4, 3, 1, 5, 4, 1, 2, 5],
    opts,
    [1, 0.72, 0.73, 1.42, 0.91, 0.68],
  );
}

export function visage(k, bone, skin, R) {
  loft(
    k,
    bone,
    skin,
    10,
    [
      [-0.84, 0, 0, 0, 0.48],
      [-0.66, 0.59, 0.58, 0, 0.21],
      [-0.29, 0.91, 0.88, 0, 0.06],
      [0.24, 0.985, 0.96],
      [0.68, 0.81, 0.75],
      [0.97, 0],
    ],
    { s: R, grade: 0.12, smooth: true },
  );
}

export function boots(k, leg, L, limb, pants, leather, trim, metal, inset = 0) {
  const a = limb * 1.64,
    y = -L;
  loft(k, leg, [pants, pants], 5, [
    [y * 0.72, a * 0.61, a * 0.64],
    [y * 0.4, a * 0.79, a * 0.86, 0, 0.018],
    [0.018 - inset, a * 0.88, a * 0.93],
  ]);
  loft(
    k,
    leg,
    ['#271a22', '#39202a', metal || leather, leather, tone(leather, 0.68), trim, tone(trim, 1.3)],
    6,
    [
      [y, 0],
      [y, a, a * 1.46, 0, a * 0.5],
      [y * 0.91, a * 1.03, a * 1.48, 0, a * 0.5],
      [y * 0.76, a * 0.87, a * 1.08, 0, a * 0.21],
      [y * 0.54, a * 0.94, a],
      [y * 0.52, a * 1.13, a * 1.16],
      [y * 0.36, a * 1.1, a * 1.13, 0, 0.01],
      [y * 0.34, a * 0.72, a * 0.75, 0, 0.012],
    ],
    { shine: metal ? 0.55 : 0.14 },
  );
  lock(k, leg, metal ? '#fff2d6' : trim, [0, y * 0.31, a * 1.18], [0, y * 0.58, a * 1.16], a * 0.25, 0.012, { shine: 0.65 });
}

// Pleats wrap past the shoulders. The tapered stripes follow the folds, so
// the lining, trim and scalloped edge stay together during movement.
export function mantle(k, bone, w, length, cloth, trim, lining, sweep = 0) {
  const row = (t) =>
    Array.from({ length: 9 }, (_, i) => {
      const u = (i - 4) / 4;
      return [
        w * (u * (0.59 + 0.58 * t) + sweep * t * t),
        -length * (t * (1 - 0.13 * u * u - (i % 2) * 0.04) + 0.07 * Math.abs(u)),
        w * ((u * u - 1) * 0.44 - t * 0.55 + (i % 2) * (0.09 + t * 0.12)),
      ];
    });
  const rows = [0, 0.63, 0.72, 0.82, 1].map(row);
  for (let j = 0; j < 4; j++) {
    const indices = [];
    for (let i = 0; i < 8; i++) indices.push(i, i + 9, i + 1, i + 1, i + 9, i + 10);
    facets(
      k,
      bone,
      [cloth, trim, lining, trim][j],
      rows[j].concat(rows[j + 1]),
      indices,
      {},
      Array.from({ length: 18 }, (_, i) => ((i % 9) % 2 ? 0.69 : 1.22)),
    );
  }
}
