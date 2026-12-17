import { facets, lock, loft, tone } from './facets.mjs';

// Different cuts for the same base head. Layers sweep away from the eyes,
// with longer pieces behind the ears and a separate accent in the fringe.
export function hairCut(k, bone, spec, R) {
  const { hair, hairColor: dye = '#452839', helm } = spec;
  if (!hair || hair === 'none') return;
  const scale = { s: R };
  const strand = (paint, start, tip, w, d) => lock(k, bone, paint, start, tip, w, d, scale);
  if (hair === 'flame') {
    for (let i = -2; i <= 2; i++)
      strand(
        i % 2 ? '#ff9c22' : '#ffe838',
        [i * 0.25, 0.42, -0.14],
        [i * 0.47 + 0.17, 1.81 - Math.abs(i) * 0.22, -0.49],
        0.33,
        0.39,
      );
    return;
  }
  const pale = tone(dye, 1.42),
    deep = tone(dye, 0.64);
  const short = ['morion', 'plumed', 'wingedhelm'].includes(helm);
  const wild = ['messy', 'spiky'].includes(hair);
  const slick = ['swept', 'slick'].includes(hair);
  const long = hair === 'long',
    braided = hair === 'braid';
  const cascade = long || hair === 'swept';
  loft(
    k,
    bone,
    [deep, dye, pale],
    8,
    [
      [cascade ? -1.86 : -0.91, 0, 0, 0, -0.68],
      [-0.36, 1.03, 0.69, 0, -0.48],
      [0.53, 1.07, 0.96, 0, -0.17],
      [short ? 0.99 : 1.23, 0, 0, 0, -0.17],
    ],
    scale,
  );
  if (hair === 'mane') {
    for (let i = 0; i < 13; i++) {
      const a = (i * 2 * Math.PI) / 13,
        x = Math.cos(a),
        y = Math.sin(a);
      strand(i % 2 ? dye : pale, [x * 0.7, y * 0.72, -0.17], [x * 1.49, y * 1.5 - 0.22, -0.66], 0.43, 0.53);
    }
    return;
  }
  for (const s of [-1, 1]) {
    strand(dye, [s * 0.59, 0.77, 0.41], [s * 0.86, short ? -0.39 : long ? -1.14 : -0.56, 0.36], 0.32, 0.35);
    if (cascade) {
      strand(deep, [s * 0.43, 0.62, -0.23], [s * 1.19, -1.83, -0.91], 0.51, 0.57);
      strand(pale, [s * 0.91, 0.4, -0.1], [s * 1.06, -1.21, -0.46], 0.24, 0.46);
    }
  }
  if (!short) {
    const line = slick ? 0.23 : wild ? 0.13 : 0.27;
    strand(dye, [0.15, 1.09, 0.27], [slick ? 0 : -0.79, line, 0.76], 0.37, 0.41);
    strand(pale, [0.05, 1.01, 0.27], [0.91, 0.19, 0.54], 0.34, 0.39);
    if (wild || slick)
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.36,
          y = (wild ? 1.66 : 1.32) - Math.abs(i) * 0.19;
        strand(i % 2 ? dye : pale, [a * 0.63, 0.56, 0.38], [a * 1.68 + 0.12, y, slick ? -1.21 : -0.49], 0.34, 0.47);
      }
  }
  if (braided) {
    for (let i = 0; i < 6; i++) {
      const y = 0.37 - i * 0.34;
      strand(i % 2 ? dye : pale, [-0.44, y, -0.75], [-0.49 + (i % 2) * 0.21, y - 0.66, -1.24], 0.26 - i * 0.016, 0.28);
    }
  } else if (hair === 'bun') {
    loft(
      k,
      bone,
      [deep, dye, pale],
      6,
      [
        [0.37, 0],
        [0.66, 0.52],
        [1.12, 0.43],
        [1.37, 0],
      ],
      { ...scale, p: [0, 0, -R * 0.74] },
    );
  }
}

// Accent colours are costume choices. Keep gameplay colours on the board.
const thread = {
  'llanowar-elves': '#bee876',
  'eternal-witness': '#ebaa3f',
  'sakura-tribe-elder': '#8a7a4a',
  'aether-adept': '#65e0ff',
  'reflector-mage': '#c8a060',
  'banisher-priest': '#d8b45a',
  'soul-warden': '#d8b45a',
  'stoneforge-mystic': '#944d29',
  'gray-merchant-of-asphodel': '#a83a2a',
  'viashino-pyromancer': '#ffb331',
  'qasali-pridemage': '#a68438',
  'adanto-vanguard': '#8a6a2a',
  'thalia-guardian-of-thraben': '#6a6c74',
  rafiq: '#d8a840',
  'serra-angel': '#deba59',
  'baneslayer-angel': '#915825',
  'restoration-angel': '#7ab0d8',
  'edgar-markov': '#c31e49',
  'kalitas-traitor-of-ghet': '#6a2a2a',
  'steel-overseer': '#c84a3a',
  'solemn-simulacrum': '#4a8a3a',
  'phantom-warrior': '#7ff0ff',
  'goblin-guide': '#eca239',
  'kitchen-finks': '#d27c48',
  'murderous-redcap': '#5b2339',
  guttersnipe: '#e9952a',
  'bloodbraid-elf': '#8a6a3a',
  'spellstutter-sprite': '#d89a3a',
  'siren-stormtamer': '#8a8c96',
  'stromkirk-noble': '#ba2542',
  'vampire-nighthawk': '#6a6c74',
  'vampire-token': '#932035',
  'child-of-night': '#7a2a2a',
  'zombie-token': '#997545',
  bloodghast: '#cf353f',
};

export function coat(k, spec, B) {
  const c = spec.colors,
    plate = spec.outfit === 'plate',
    robe = spec.outfit === 'robe';
  const { rad: w, tor: h, leg: L } = B,
    paint = thread[spec.id] || c.trim;
  const front = plate ? 1.02 : 0.88;
  const opts = { s: [w, h, w], shine: plate ? 0.67 : 0.08 };
  const chest = spec.outfit === 'none' ? c.skin : c.plates || c.main;
  const fat = spec.build === 'fat';
  loft(
    k,
    'torso',
    [tone(chest, 0.7), chest, chest, tone(chest, 1.16)],
    8,
    [
      [-0.12, 0.95, 0.8],
      [0.15, fat ? 1.13 : 0.84, fat ? 1 : 0.71],
      [0.59, 1.13, front],
      [0.83, 1.16, 0.8],
      [1, 0.43, 0.44],
    ],
    opts,
  );
  if (spec.outfit === 'none') return;
  for (const side of [-1, 1]) {
    const x = side;
    // Woven, crossed sash for scouts. Armoured figures have paired inlays.
    const cross = spec.outfit === 'leather';
    const high = [x * 0.99, 0.855, 0.44],
      tip = [cross ? -x * 0.58 : 0, 0.35, 0.89];
    const points = [high, [x * 0.72, 0.945, 0.46], [x * 0.54, 0.65, 0.889], [x * 0.31, 0.706, 0.941], tip];
    if (cross) {
      const z = x * 0.02;
      facets(
        k,
        'torso',
        x < 0 ? paint : '#492631',
        [
          [x * 0.91, 0.901, 0.52],
          [x * 0.65, 0.941, 0.56],
          [x * 0.16, 0.52, 0.94 + z],
          [-x * 0.17, 0.52, 0.94 + z],
          [-x * 0.53, 0.1, 0.67],
          [-x * 0.76, 0.14, 0.57],
        ],
        [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5],
        opts,
      );
    } else {
      points[2][2] = front + 0.013;
      points[3][2] = front + 0.029;
      tip[2] = front - 0.061;
      facets(k, 'torso', paint, points, [0, 1, 2, 1, 2, 3, 2, 3, 4], opts);
    }
    if (plate) {
      lock(k, 'torso', c.trim, [x * 0.82, 0.67, 0.68], [0, 0.22, 0.82], 0.112, 0.127, opts);
      lock(k, 'torso', paint, [x * 0.43, 0.22, 0.58], [x * 0.84, -0.42, 0.65], 0.32, 0.17, opts);
    }
  }
  lock(k, 'torso', c.trim, [0, 0.826, front], [0, 0.383, front], 0.214, 0.12, { ...opts, shine: 0.9 });
  lock(k, 'torso', paint, [0, 0.762, front + 0.097], [0, 0.508, front + 0.11], 0.119, 0.052, opts);
  if (robe) {
    const p = { s: [w, L, w] };
    // One tapered skirt, layered hem and contrasting embroidered front panel.
    loft(
      k,
      'body',
      [tone(c.main, 0.57), paint, c.trim, c.main, c.main],
      8,
      [
        [-0.93, 0],
        [-0.93, 1.46, 1.23],
        [-0.8, 1.43, 1.21],
        [-0.76, 1.4, 1.19],
        [-0.35, 1.14, 0.99],
        [0.15, 0.99, 0.86],
      ],
      p,
    );
    for (const side of [-1, 1]) {
      const x = side;
      facets(
        k,
        'body',
        paint,
        [
          [0, 0.045, 0.945],
          [x * 0.46, 0.046, 0.859],
          [0, -0.4, 1.046],
          [x * 0.38, -0.4, 0.965],
          [0, -0.87, 1.26],
          [x * 0.45, -0.73, 1.14],
        ],
        [0, 1, 2, 1, 2, 3, 2, 3, 4, 3, 4, 5],
        p,
      );
    }
    lock(k, 'body', c.trim, [0, -0.17, 1.026], [0, -0.69, 1.21], 0.14, 0.044, p);
  }
  if (spec.head === 'helm') {
    const head = { s: B.head, shine: 0.81 };
    for (const side of [-1, 1]) {
      lock(k, 'head', paint, [side * 0.97, 0.51, 0.28], [side * 0.62, -0.68, 0.68], 0.24, 0.18, head);
      for (let i = 1; i <= 3; i++)
        lock(
          k,
          'head',
          c.second,
          [side * i * 0.12, -0.16, 0.978 - i * 0.035],
          [side * i * 0.12, -0.61, 0.931 - i * 0.035],
          0.041,
          0.046,
          head,
        );
    }
    lock(k, 'head', c.trim, [0, 1.13, 0.26], [0, 0.216, 1.03], 0.21, 0.25, head);
  }
}

// Silhouette and colour breaks at the shoulders stay visible from the
// overhead combat camera even when the face and chest are turned away.
export function insignia(k, spec, B) {
  const c = spec.colors,
    paint = thread[spec.id] || c.trim;
  const opts = { s: B.head, shine: 0.53 },
    chest = { s: [B.rad, B.tor, B.rad] };
  const plate = spec.outfit === 'plate',
    bare = spec.outfit === 'none';
  if (!bare && !plate && !spec.scarf) {
    loft(
      k,
      'torso',
      [tone(paint, 0.68), paint],
      7,
      [
        [0.815, 0.82, 0.79],
        [0.912, 1.059, 0.908],
        [1.076, 0.69, 0.65],
      ],
      chest,
    );
  }
  for (const s of [-1, 1]) {
    const arm = s < 0 ? 'armL' : 'armR';
    if (plate) {
      lock(k, arm, paint, [s * 0.025, 0.089, 0.007], [s * 0.098, -0.032, 0.109], 0.043, 0.039, { shine: 0.63 });
    } else if (!bare) {
      lock(k, arm, paint, [0, -B.arm * 0.42, 0.039], [0, -B.arm * 0.91, 0.076], 0.048, 0.034);
    }
    switch (spec.id) {
      case 'edgar-markov':
      case 'vampire-nighthawk':
        lock(k, 'torso', paint, [s * 0.53, 0.82, -0.42], [s * 1.84, 1.61, -0.86], 0.39, 0.41, chest);
        lock(k, 'torso', c.trim, [s * 0.87, 1.04, -0.39], [s * 1.85, 1.61, -0.88], 0.06, 0.13, chest);
        break;
      case 'rafiq':
        // Gold coins studding the breastplate and pauldrons, as in the card art.
        lock(k, 'torso', c.trim, [s * 0.3, 0.72, 0.9], [s * 0.42, 0.6, 0.95], 0.12, 0.05, chest);
        lock(k, 'torso', c.trim, [s * 0.62, 0.42, 0.82], [s * 0.72, 0.3, 0.86], 0.11, 0.05, chest);
        lock(k, 'torso', c.trim, [s * 0.75, 0.98, 0.2], [s * 0.9, 0.9, 0.3], 0.12, 0.05, chest);
        // A short dark beard along the jaw.
        lock(k, 'head', spec.hairColor, [s * 0.84, -0.12, 0.66], [s * 0.36, -0.72, 0.98], 0.17, 0.12, opts);
        lock(k, 'head', spec.hairColor, [s * 0.2, -0.62, 1.04], [0, -0.92, 0.96], 0.2, 0.12, opts);
        break;
      case 'atraxa':
        lock(k, 'torso', c.plates, [s * 0.68, 0.316, 0.54], [s * 1.53, -0.54, 0.12], 0.394, 0.371, chest);
        lock(k, 'head', c.trim, [s * 0.83, 0.327, 0.37], [s * 0.31, -0.68, 0.673], 0.074, 0.068, opts);
        break;
      case 'bloodbraid-elf':
        lock(k, 'head', spec.hairColor, [s * 0.69, 0.24, 0.053], [s * 0.83, -1.71, 0.272], 0.19, 0.22, opts);
        break;
      case 'siren-stormtamer':
      case 'spellstutter-sprite':
        for (let i = 0; i < 2; i++)
          lock(
            k,
            'head',
            i ? paint : c.second,
            [s * 0.83, 0.18, 0.23],
            [s * (1.58 - i * 0.41), 0.68 + i * 0.48, -0.41],
            0.118,
            0.197,
            opts,
          );
        break;
      case 'eternal-witness':
      case 'sakura-tribe-elder':
        lock(k, 'head', paint, [s * 0.47, 0.69, -0.061], [s * 1.35, 1.18, -0.52], 0.211, 0.237, opts);
        break;
      case 'murderous-redcap':
        lock(k, 'head', c.main, [s * 0.36, 0.63, -0.21], [-0.66, 1.79, -0.94], 0.52, 0.618, opts);
        break;
      case 'thalia-guardian-of-thraben':
        lock(k, 'head', c.trim, [s * 0.89, 0.611, 0.352], [0, 0.43, 1.06], 0.073, 0.081, opts);
        break;
      case 'child-of-night':
        lock(k, 'head', c.main, [s * 0.6, 0.76, -0.22], [s * 1.389, 1.279, -0.399], 0.244, 0.326, opts);
        break;
      case 'elemental-token':
        lock(k, 'torso', '#ffcf26', [s * 0.65, 0.13, 0.11], [0, 0.877, 1.08], 0.352, 0.27, { ...chest, glow: true });
        lock(k, 'body', '#ffc320', [0, -0.217, -0.077], [s * 0.251, 0.133, 0], 0.076, 0.092, { glow: true });
        break;
    }
  }
}
