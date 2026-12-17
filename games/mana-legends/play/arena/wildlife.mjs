import { facets, loft, lock, tone } from './facets.mjs';

// Rigid primary feathers and a second fan of smaller coverts. The leading
// edges overlap on the inner side, including at maximum wing extension.
export function featherWing(k, bone, side, color, span = 1, tilt = 0) {
  const opts = { s: [side * span, span, span], r: [0, 0, side * tilt] };
  lock(k, bone, color, [-0.06, -0.04, 0], [0.55, 0.24, 0], 0.124, 0.071, opts);
  for (let i = 0; i < 7; i++) {
    const u = i / 6;
    lock(
      k,
      bone,
      tone(color, i % 2 ? 0.87 : 1.06),
      [u * 0.34, 0.096 + u * 0.107, 0],
      [0.16 + 0.68 * u, -0.443 + 0.42 * u * u, -0.07 - u * 0.13],
      0.098,
      0.035,
      opts,
    );
  }
  for (let i = 0; i < 4; i++) {
    lock(
      k,
      bone,
      tone(color, 1.19),
      [i * 0.095, 0.105 + i * 0.035, 0.034],
      [0.16 + i * 0.142, -0.213 + i * 0.073, 0.02],
      0.091,
      0.046,
      opts,
    );
  }
}

// The thumb and wrist are raised. Four membrane panels bow toward the
// trailing edge, with a supporting finger at each seam.
export function sail(k, bone, side, color, frame, span, spec) {
  const opts = { s: [side * span, span, span] };
  const high = spec?.slender ? 0.6 : spec?.fat ? 0.37 : 0.47;
  const root = [0, 0, 0],
    wrist = [0.35, high, -0.04],
    elbow = [0.21, 0.12, 0.006];
  const ends = [
    [0, -0.21, -0.04],
    [0.21, -0.37, -0.12],
    [0.44, -0.235, -0.14],
    [0.64, -0.067, -0.16],
    [0.755, high * 0.47, -0.08],
  ];
  const palette = spec?.prism ? ['#3f9672', '#be3341', '#61458b', '#4984bc'] : null;
  for (let i = 0; i < 4; i++) {
    const a = ends[i],
      b = ends[i + 1],
      mid = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5 + 0.075, -0.11];
    const shade = palette?.[i] || tone(color, [0.94, 1.32, 1.65, 1.1][i]);
    const web = [(mid[0] + wrist[0]) / 2, (mid[1] + high) / 2, -0.135];
    facets(
      k,
      bone,
      shade,
      [wrist, a, mid, b, web],
      [0, 1, 4, 4, 1, 2, 4, 2, 3, 4, 3, 0],
      opts,
      [0.48, 0.67, 1.12, 0.83, 1.91],
    );
    lock(k, bone, frame, wrist, b, i === 3 ? 0.031 : 0.015, 0.019, { ...opts, shine: 0.45 });
  }
  facets(k, bone, color, [root, wrist, ends[0], ends[1]], [0, 1, 2, 0, 2, 3], opts);
  lock(k, bone, frame, [-0.03, -0.034, 0], [0.24, 0.162, 0.001], 0.047, 0.052, opts);
  lock(k, bone, frame, elbow, [0.365, high + 0.04, -0.044], 0.04, 0.047, opts);
  lock(k, bone, '#ffe6ac', [0.328, high - 0.049, -0.027], [0.402, high + 0.122, -0.043], 0.027, 0.031, opts);
}

export function drakePlates(k, spec, H, br) {
  const c = spec.colors,
    paint = spec.plates || (spec.prism ? '#392f61' : spec.slender ? c.second : spec.fat ? '#56632f' : '#561938');
  const edge = spec.plateEdge || (spec.fat ? '#ffc852' : spec.slender ? '#78daff' : '#ffecbb');
  for (const s of [-1, 1]) {
    const opts = { s: [s * H, H, H], shine: 0.48 };
    lock(k, 'head', paint, [0.14, 0.38, 1.066], [1.28, 0.76, -0.632], 0.236, 0.31, opts);
    lock(k, 'head', edge, [0.32, 0.48, 0.79], [1.045, 0.994, -0.645], 0.11, 0.129, opts);
    for (let j = 0; j < 3; j++)
      lock(
        k,
        'head',
        j === 1 ? c.trim : paint,
        [0.77, 0.32 - j * 0.23, 0.347],
        [1.52 - j * 0.169, (spec.slender ? 0.91 : 0.4) - 0.454 * j, -1.084],
        0.211,
        0.38,
        opts,
      );
    lock(k, 'head', '#fff6d8', [0.379, -0.269, 1.544], [0.421, -0.709, 1.601], 0.101, 0.128, opts);
    lock(k, 'neck0', paint, [s * br * 0.23, 0.22, 0.037], [s * br * 0.79, 0.285, -0.231], 0.061, 0.072);
    lock(k, 'neck1', paint, [s * br * 0.16, 0.081, 0], [s * br * 0.61, 0.156, -0.19], 0.056, 0.062);
    lock(k, 'body', paint, [s * br * 0.31, br * 0.86, 0.189], [s * br * 1.33, -0.046, 0.14], 0.091, 0.109);
  }
  lock(k, 'head', c.trim, [0, 1, -0.21], [0, 0.185, 1.98], 0.22, 0.32, { s: H, shine: 0.81 });
  for (let i = 0; i < 5; i++) {
    const y = i * 0.079 + 0.04,
      z = 0.177 + i * 0.016;
    const w = br * (0.43 - i * 0.041);
    facets(
      k,
      i < 3 ? 'neck0' : 'neck1',
      i % 2 ? c.trim : c.belly || c.second,
      [
        [-w, y + 0.058, z - 0.043],
        [0, y + 0.034, z + 0.018],
        [w, y + 0.058, z - 0.043],
        [0, y - 0.081, z + 0.009],
      ],
      [0, 1, 3, 1, 2, 3],
      { p: i < 3 ? [0, 0, 0] : [0, -0.259, -0.078], shine: 0.63 },
    );
  }
}

export function beastFur(k, spec, P) {
  const { species, colors: c } = spec;
  const heavy = ['thragtusk', 'baloth'].includes(species);
  for (const s of [-1, 1]) {
    const opts = { s: [s * P.head, P.head, P.head] };
    for (let i = 0; i < 3; i++)
      lock(
        k,
        'head',
        i === 1 ? c.second : c.main,
        [0.68, 0.49 - 0.32 * i, 0.24],
        [1.25 - i * 0.103, -0.05 - 0.39 * i, -0.32],
        0.279,
        0.36,
        opts,
      );
    if (species === 'rat') {
      lock(k, 'head', '#fff4d3', [0.12, -0.24, 1.79], [0.12, -0.63, 1.7], 0.086, 0.097, opts);
    } else if (species === 'cat') {
      lock(k, 'head', c.glow, [0.085, 0.46, 0.831], [0.76, 0.78, 0.372], 0.066, 0.091, opts);
      lock(k, 'head', '#eddbc0', [0.41, -0.35, 1.34], [0.4, -1.23, 1.41], 0.135, 0.16, opts);
    }
    const y = P.br;
    for (let i = 0; i < 4; i++) {
      const z = P.bl * (0.36 - i * 0.242),
        h = heavy ? 0.98 : 0.82;
      const start = [s * y * 0.44, h * y, z];
      const tip = spec.moss
        ? [s * y * (1.32 - i * 0.05), y * (1.2 - i * 0.2), z - 0.16]
        : spec.plates
          ? [s * y * 0.82, y * 1.57, z - 0.233]
          : [s * y * 1.03, y * 0.091, z - 0.137];
      lock(k, 'body', i % 2 ? c.main : spec.moss ? '#9abb4b' : c.second, start, tip, y * 0.235, y * 0.364);
    }
  }
}

export function fins(k, spec) {
  const c = spec.colors;
  if (spec.plan === 'jelly') {
    loft(
      k,
      'head',
      [c.second, c.main, c.glow],
      8,
      [
        [0.085, 0.185],
        [0.145, 0.145],
        [0.205, 0.071],
        [0.242, 0],
      ],
      { grade: 0.44 },
    );
    for (let i = 0; i < 12; i++) {
      const t = (i * Math.PI) / 6,
        x = Math.sin(t) * 0.238,
        z = Math.cos(t) * 0.238;
      lock(k, 'head', i % 2 ? c.glow : c.trim, [x * 0.92, 0.019, z * 0.92], [x, -0.072, z], 0.036, 0.027, {
        glow: i % 2 === 1,
      });
    }
  }
  for (const s of [-1, 1]) {
    if (spec.plan === 'fish') {
      for (let i = 0; i < 4; i++)
        lock(
          k,
          'body',
          i % 2 ? c.main : c.trim,
          [s * 0.134, 0.093, 0.18 - 0.11 * i],
          [s * 0.33, 0.37 - i * 0.039, -0.038 - 0.13 * i],
          0.07,
          0.096,
        );
      lock(k, 'head', c.glow, [s * 0.097, -0.021, 0.117], [s * 0.328, -0.308, 0.032], 0.018, 0.026);
    }
    if (spec.plan === 'bird') {
      for (let i = 0; i < 3; i++)
        lock(
          k,
          'body',
          i % 2 ? c.main : c.second,
          [s * (0.05 + i * 0.029), 0.151, 0.17 - i * 0.021],
          [s * (0.064 + i * 0.06), -0.19 + 0.048 * i, 0.215 - i * 0.014],
          0.047,
          0.052,
        );
      lock(k, 'head', c.second, [s * 0.032, 0.077, 0.076], [s * 0.196, 0.141, -0.167], 0.046, 0.068);
    }
    if (spec.plan === 'sphinx') {
      for (let i = 0; i < 4; i++)
        lock(
          k,
          'head',
          i % 2 ? c.trim : c.second,
          [s * 0.165, 0.191, -0.076],
          [s * (0.215 + i * 0.015), -0.305 + i * 0.052, 0.116 - 0.065 * i],
          0.064,
          0.073,
        );
    }
    if (spec.plan === 'rider' || spec.plan === 'centaur') {
      for (let i = 0; i < 3; i++)
        lock(
          k,
          'body',
          i % 2 ? c.trim : c.main,
          [s * 0.112, 0.153, 0.16 - i * 0.117],
          [s * 0.219, -0.161 + i * 0.026, 0.085 - i * 0.117],
          0.086,
          0.078,
        );
      lock(k, 'torso', c.trim, [s * 0.162, 0.277, 0], [0, 0.102, 0.139], 0.036, 0.037);
    }
    if (spec.plan === 'praetor') {
      for (let i = 0; i < 3; i++) {
        lock(k, 'torso', c.second, [s * 0.11, 0.29 - i * 0.066, 0.032], [0, 0.18 - i * 0.055, 0.142], 0.025, 0.043);
        lock(k, 'spider' + s + '-' + i, c.skin, [0, 0, 0], [s * 0.256, 0.125, -0.04], 0.052, 0.063);
      }
    }
  }
}
