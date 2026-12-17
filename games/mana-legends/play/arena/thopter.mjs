// A clockwork airframe. +Z is forward. All moving parts use the same crank
// angle so the wing pairs and the wheel stay in sync at any playback speed.
import { facets, loft, lock, tone } from './facets.mjs';

const axis = Math.PI / 2;
const bronze = '#93512a',
  steel = '#142638',
  ivory = '#fff1bd';

// A stiff, bevelled panel with an inset enamel surface on both sides.
// Points are in the plane of the wing, relative to its hinge.
function panel(k, bone, points, rim, enamel, opts) {
  const n = points.length;
  const center = points.reduce((p, v) => p.map((x, i) => x + v[i] / n), [0, 0, 0]);
  const inner = points.map((p) => p.map((x, i) => center[i] + (x - center[i]) * 0.83));
  const lower = points.map(([x, y, z]) => [x, y - 0.025, z]);
  const sides = [],
    fan = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    sides.push(i, j, i + n, j, j + n, i + n);
    fan.push(n, i, j);
  }
  facets(k, bone, bronze, [...points, ...lower], sides, opts);
  facets(k, bone, rim, [...points, ...inner], sides, opts);
  const ridge = [center[0], center[1] + 0.027, center[2]];
  facets(k, bone, enamel, [...inner, ridge], fan, { ...opts, shine: 0.35 }, [
    ...inner.map((_, i) => (i % 2 ? 0.75 : 1.13)),
    1.35,
  ]);
  if (points.length > 4) {
    // The ribs share their end points with the inset surface.
    for (const i of n === 7 ? [1, 2, 4, 5] : [1, 3]) {
      const [x, y, z] = inner[i];
      const dx = x - ridge[0],
        dz = z - ridge[2],
        w = 0.009 / Math.hypot(dx, dz);
      facets(
        k,
        bone,
        bronze,
        [inner[i], [x + dz * w, y + 0.005, z - dx * w], [ridge[0] + dz * w, ridge[1] + 0.008, ridge[2] - dx * w], ridge],
        [0, 1, 2, 0, 2, 3],
        opts,
      );
    }
  }
}

// A toothed flywheel around the illuminated drive hub.
function drive(k, c) {
  k.bone('drive', 'body', [0, 0, 0.295]);
  const outline = [],
    triangles = [];
  for (let i = 0; i < 32; i++) {
    const a = (2 * Math.PI * i) / 32,
      r = i % 4 < 2 ? 0.212 : 0.179;
    outline.push([r * Math.cos(a), r * Math.sin(a), 0]);
    const j = (i + 1) % 32;
    triangles.push(i, j, i + 32, j, j + 32, i + 32);
  }
  const cap = outline.map(([x, y]) => [x, y, 0.045]);
  const inner = cap.map(([x, y]) => [x * 0.71, y * 0.71, 0.046]);
  facets(k, 'drive', bronze, [...outline, ...cap], triangles, { shine: 0.58 });
  facets(k, 'drive', c.trim, [...cap, ...inner], triangles, { shine: 0.86 });
  const socket = { r: [axis, 0, 0], shine: 0.7 };
  loft(
    k,
    'body',
    [steel, c.main, steel],
    10,
    [
      [0.29, 0.171],
      [0.347, 0.151],
      [0.362, 0.126],
      [0.375, 0.103],
    ],
    socket,
  );
  loft(
    k,
    'body',
    [c.glow, '#dcffff'],
    8,
    [
      [0.368, 0.104],
      [0.423, 0.076],
      [0.452, 0],
    ],
    { ...socket, glow: true },
  );
}

function wings(k, c, side, star) {
  const suffix = side < 0 ? 'L' : 'R';
  const opts = { s: [side, 1, 1], shine: 0.78 };
  const wing = k.bone('sail' + suffix, 'body', [side * 0.192, 0.109, 0.095]);
  const aft = k.bone('vane' + suffix, 'body', [side * 0.17, 0.087, -0.144]);
  // Long, swept forward sail and an independently hinged rear plane.
  panel(
    k,
    wing,
    [
      [0.024, 0, 0.021],
      [0.312, 0.096, 0.128],
      [0.755, 0.123, 0.066],
      [0.867, 0.1, -0.056],
      [0.632, 0.064, -0.15],
      [0.312, 0.023, -0.145],
      [0.028, -0.012, -0.03],
    ],
    c.trim,
    ivory,
    opts,
  );
  panel(
    k,
    aft,
    [
      [0.003, 0, 0.029],
      [0.349, 0.044, 0.027],
      [0.649, 0.103, -0.092],
      [0.54, 0.055, -0.219],
      [0.276, 0.004, -0.178],
      [0.009, -0.015, -0.025],
    ],
    c.main,
    '#68b8c2',
    opts,
  );
  lock(k, wing, c.second, [0, 0.01, 0.018], [0.316, 0.095, 0.126], 0.022, 0.024, opts);
  lock(k, aft, c.trim, [0, 0.006, 0.009], [0.578, 0.099, -0.067], 0.025, 0.019, opts);
  for (const name of [wing, aft]) {
    loft(
      k,
      name,
      [c.main, c.trim, steel],
      6,
      [
        [-0.062, 0.054],
        [0.012, 0.064],
        [0.049, 0.056],
        [0.05, 0],
      ],
      { r: [axis, 0, 0], shine: 0.66 },
    );
  }
  if (star >= 2) {
    lock(k, wing, c.main, [0.56, 0.12, 0.092], [0.721, 0.075, -0.111], 0.029, 0.029, opts);
    lock(k, wing, c.glow, [0.591, 0.127, 0.062], [0.689, 0.098, -0.071], 0.016, 0.018, { ...opts, glow: true });
  }
}

export function thopter(k, spec) {
  const c = spec.colors;
  k.bone('root', null);
  k.bone('body', 'root', [0, 0.47, 0]);
  // Concentric cowl, fluted engine casing and tapered tail boom.
  loft(
    k,
    'body',
    [c.trim, steel, c.main, c.second, bronze, c.main, steel, c.trim, c.main],
    8,
    [
      [-0.736, 0],
      [-0.67, 0.059],
      [-0.354, 0.085],
      [-0.302, 0.127],
      [-0.168, 0.196],
      [-0.127, 0.219],
      [0.099, 0.233],
      [0.167, 0.225],
      [0.214, 0.216],
      [0.306, 0.174],
    ],
    { r: [axis, 0, 0], shine: 0.65, offset: 0.5 },
  );
  drive(k, c);
  // Raised spine and intake louvres remain visible from the board camera.
  loft(
    k,
    'body',
    [steel, c.trim, '#187180', '#57ccd2'],
    6,
    [
      [0.151, 0.118, 0.212],
      [0.209, 0.109, 0.177],
      [0.222, 0.095, 0.155],
      [0.274, 0.069, 0.096],
      [0.295, 0],
    ],
    { p: [0, 0, -0.04], shine: 0.78 },
  );
  lock(k, 'body', c.glow, [0, 0.295, -0.09], [0, 0.29, 0.013], 0.022, 0.014, { glow: true });
  for (const s of [-1, 1]) {
    wings(k, c, s, spec.star);
    const opts = { s: [s, 1, 1], shine: 0.72 };
    // Side crankcases with a recessed circular power port.
    loft(
      k,
      'body',
      [bronze, c.trim, steel, c.glow],
      8,
      [
        [0.131, 0.121],
        [0.228, 0.13],
        [0.251, 0.106],
        [0.256, 0.079],
        [0.272, 0],
      ],
      { p: [0, -0.049, 0], r: [0, 0, -s * axis], shine: 0.8 },
    );
    for (let i = 0; i < 3; i++) {
      const z = 0.084 - i * 0.072;
      lock(k, 'body', steel, [0.089, 0.217, z], [0.21, 0.079, z - 0.029], 0.018, 0.019, opts);
    }
    // Twin swept, rigid tail fins and short horizontal stabilizers.
    panel(
      k,
      'body',
      [
        [0.015, 0.033, -0.43],
        [0.224, 0.035, -0.574],
        [0.257, 0.025, -0.711],
        [0.039, 0.019, -0.655],
      ],
      c.trim,
      c.second,
      opts,
    );
    const fin = [
      [0.049, 0.012, -0.462],
      [0.12, 0.211, -0.64],
      [0.145, 0.227, -0.746],
      [0.068, 0.013, -0.641],
    ];
    facets(k, 'body', c.main, fin, [0, 1, 2, 0, 2, 3], opts);
    lock(k, 'body', c.trim, [0.063, 0.017, -0.639], [0.144, 0.227, -0.746], 0.021, 0.023, opts);
    if (spec.star >= 3) {
      lock(k, 'body', c.trim, [0.067, 0.148, 0.149], [0.205, 0.27, -0.264], 0.044, 0.052, opts);
      lock(k, 'body', c.glow, [0.08, 0.176, 0.121], [0.204, 0.284, -0.264], 0.021, 0.033, { ...opts, glow: true });
    }
  }
  return { height: 1.03, headY: 0.47 };
}

export function poseThopter(B, t, a, wind, strike) {
  const angle = t * 10 + a.phase;
  B.drive.rotation.z = angle * 0.5;
  B.body.rotation.x += -0.075 + 0.13 * a.walking + 0.16 * strike;
  B.body.rotation.z += 0.09 * Math.sin(angle * 0.24) * a.walking;
  const front = 0.3 + 0.39 * Math.sin(angle) + 0.23 * wind;
  const rear = -0.14 + 0.29 * Math.sin(angle - Math.PI * 0.66);
  B.sailL.rotation.z = -front;
  B.sailR.rotation.z = front;
  B.vaneL.rotation.z = -rear;
  B.vaneR.rotation.z = rear;
}

// Ornithopter as its card art draws it: a wide copper dome over a ring of blue
// machinery, with a ring of canvas sails on long rods all the way round. The
// sails are split into four groups that flap like the classic airframe's
// wings (front pair sailL/R, rear pair vaneL/R), and the drive is a toothed
// wheel under the dome that spins flat.
export function ornithopter(k, spec) {
  const c = spec.colors,
    canvas = '#efe2bd',
    rod = '#3a3028';
  k.bone('root', null);
  k.bone('body', 'root', [0, 0.5, 0]);
  loft(
    k,
    'body',
    [bronze, c.main, c.main, c.trim],
    10,
    [
      [-0.02, 0.4],
      [0.04, 0.41],
      [0.1, 0.36],
      [0.17, 0.25],
      [0.215, 0],
    ],
    { shine: 0.7 },
  );
  lock(k, 'body', c.trim, [0, 0.2, 0], [0, 0.29, 0], 0.03, 0.03, { shine: 0.8 });
  // Blue machinery ring and a glowing core under the dome.
  loft(
    k,
    'body',
    [steel, c.second, steel],
    10,
    [
      [-0.12, 0.17],
      [-0.08, 0.3],
      [-0.025, 0.33],
      [-0.02, 0],
    ],
    { shine: 0.6 },
  );
  loft(
    k,
    'body',
    [c.glow, '#dcffff'],
    6,
    [
      [-0.2, 0],
      [-0.16, 0.07],
      [-0.115, 0],
    ],
    { glow: true },
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * 2 * Math.PI;
    lock(k, 'body', bronze, [Math.sin(a) * 0.19, -0.11, Math.cos(a) * 0.19], [Math.sin(a) * 0.32, -0.04, Math.cos(a) * 0.32], 0.02, 0.018);
  }
  // The drive: a flat toothed wheel under the core (rest-tilted so its z spin is level).
  k.bone('drive', 'body', [0, -0.14, 0], [-axis, 0, 0]);
  const outline = [],
    triangles = [];
  for (let i = 0; i < 16; i++) {
    const a = (2 * Math.PI * i) / 16,
      r = i % 2 ? 0.12 : 0.15;
    outline.push([r * Math.cos(a), r * Math.sin(a), 0]);
    const j = (i + 1) % 16;
    triangles.push(i, j, i + 16, j, j + 16, i + 16);
  }
  const cap = outline.map(([x, y]) => [x, y, -0.03]);
  facets(k, 'drive', bronze, [...outline, ...cap], triangles, { shine: 0.6 });
  facets(k, 'drive', c.trim, [...outline, ...outline.map(([x, y]) => [x * 0.6, y * 0.6, 0.004])], triangles, { shine: 0.85 });
  // Twelve sails, three in each quarter.
  for (const s of [-1, 1]) {
    const suffix = s < 0 ? 'L' : 'R';
    for (const [name, angles] of [
      ['sail' + suffix, [15, 45, 75]],
      ['vane' + suffix, [105, 135, 165]],
    ]) {
      const front = angles[0] < 90;
      const hinge = [s * 0.18, 0.02, front ? 0.1 : -0.1];
      k.bone(name, 'body', hinge);
      angles.forEach((deg, n) => {
        const t = (deg * Math.PI) / 180,
          d = [s * Math.sin(t), 0, Math.cos(t)],
          p = [s * Math.cos(t), 0, -Math.sin(t)];
        // Each canvas stands up off its rod like a fan blade, so it reads from the side too.
        const at = (u, v, y = 0) => [d[0] * u + p[0] * v * 0.5 - hinge[0], y + v * 0.85 - 0.06 * (u - 0.3), d[2] * u + p[2] * v * 0.5 - hinge[2]];
        lock(k, name, rod, at(0.3, 0), at(0.9, 0, 0.02), 0.014, 0.012, { shine: 0.4 });
        const pts = [at(0.38, 0.01), at(0.6, 0.01), at(0.86, 0.01), at(0.82, 0.13, 0.015), at(0.6, 0.12, 0.02), at(0.42, 0.09, 0.01)];
        const tint = n % 2 ? 0.92 : 1.04;
        facets(k, name, tone(canvas, tint), pts, [0, 1, 4, 0, 4, 5, 1, 2, 3, 1, 3, 4, 0, 4, 1, 0, 5, 4, 1, 3, 2, 1, 4, 3], {}, [1, 0.94, 1, 1.08, 1.04, 1]);
        facets(k, name, tone(canvas, 0.72), [at(0.6, 0.01, 0.005), at(0.6, 0.12, 0.025), at(0.61, 0.12, 0.025), at(0.61, 0.01, 0.005)], [0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]);
      });
      if (spec.star >= 2 && front) lock(k, name, c.glow, at0(hinge, s, 45, 0.88), at0(hinge, s, 45, 0.96), 0.02, 0.02, { glow: true });
    }
  }
  if (spec.star >= 3) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 2 * Math.PI;
    lock(k, 'body', c.glow, [Math.sin(a) * 0.3, 0.1, Math.cos(a) * 0.3], [Math.sin(a) * 0.36, 0.06, Math.cos(a) * 0.36], 0.025, 0.02, { glow: true });
  }
  return { height: 0.85, headY: 0.5 };
}

function at0(hinge, s, deg, u) {
  const t = (deg * Math.PI) / 180;
  return [s * Math.sin(t) * u - hinge[0], -0.06 * (u - 0.3), Math.cos(t) * u - hinge[2]];
}
