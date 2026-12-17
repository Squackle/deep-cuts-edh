// Young Pyromancer. The casting palm, flame, hair and striped mantle have
// independent pivots. Measurements are in the same board units as figures.
import { boots, facets, lock, loft, mantle, tone, visage } from './facets.mjs';

const skin = '#ffc38c',
  red = '#c71d34',
  // The card shows a boy with a short dark-red undercut (Mana Legends 2.10.1).
  hairTone = '#6e1e18',
  hairDeep = '#3a1210',
  hairPale = '#94301f',
  fur = '#eadfca',
  trousers = '#6e6e76',
  dark = '#841528';
const gold = '#ffb52c',
  leather = '#794026',
  steel = '#969499';

function head(k) {
  k.bone('head', 'torso', [0, 0.497, 0.019]);
  const R = 0.214;
  visage(k, 'head', skin, R);
  k.decals.push(
    {
      kind: 'eyes',
      bone: 'head',
      R,
      y: -0.009,
      spread: 0.37,
      size: 1.17,
      style: 'fierce',
      color: '#ee7517',
      brow: '#4e1612',
      skin,
    },
    { kind: 'mouth', bone: 'head', R, y: -0.105, skin, determined: true },
  );
  loft(k, 'head', [hairDeep, '#4e1612', hairTone, hairPale], 8, [
    [-0.15, 0, 0, 0, -0.07],
    [-0.056, 0.215, 0.18, 0, -0.069],
    [0.073, 0.242, 0.213, 0, -0.031],
    [0.172, 0.188, 0.173, 0, -0.018],
    [0.235, 0, 0, 0, -0.035],
  ]);
  loft(
    k,
    'head',
    '#612931',
    5,
    [
      [-0.043, 0.021],
      [0.043, 0.021],
    ],
    { p: [0, 0.127, 0.163], r: [0, 0, 1.57] },
  );
  for (const s of [-1, 1]) {
    loft(
      k,
      'head',
      skin,
      5,
      [
        [-0.087, 0],
        [-0.03, 0.041, 0.028],
        [0.033, 0],
      ],
      { p: [s * 0.197, 0, 0.035] },
    );
    lock(k, 'head', gold, [s * 0.211, -0.04, 0.063], [s * 0.214, -0.112, 0.076], 0.018, 0.017, { shine: 0.8 });
    lock(k, 'head', '#2e0e0c', [s * 0.126, 0.19, 0.04], [s * 0.256, -0.049, -0.084], 0.104, 0.125);
    lock(k, 'head', hairTone, [s * 0.106, 0.179, 0.09], [s * 0.155, -0.163, 0.122], 0.092, 0.099);
    lock(k, 'head', '#5a1a14', [s * 0.123, 0.148, 0.139], [s * 0.203, -0.091, 0.094], 0.062, 0.072);
    lock(k, 'head', leather, [s * 0.149, 0.128, 0.18], [s * 0.235, 0.066, -0.126], 0.034, 0.019);
  }
  lock(k, 'head', '#4e1612', [-0.076, 0.188, 0.126], [-0.135, 0.002, 0.175], 0.085, 0.054);
  lock(k, 'head', '#5a1a14', [0.062, 0.197, 0.118], [-0.063, 0.036, 0.207], 0.088, 0.054);
  lock(k, 'head', hairPale, [0.071, 0.181, 0.113], [0.161, 0.016, 0.157], 0.058, 0.047);
  // A short tuft swept up and back off the crown, like a flame; it keeps the
  // old 'ponytail' bone so it still bobs as he walks.
  k.bone('ponytail', 'head', [0, 0.17, 0.02]);
  lock(k, 'ponytail', hairTone, [0, 0, 0.12], [0.02, 0.15, -0.12], 0.07, 0.05);
  lock(k, 'ponytail', hairPale, [0.05, -0.01, 0.08], [0.11, 0.12, -0.14], 0.055, 0.04);
  lock(k, 'ponytail', hairDeep, [-0.05, -0.01, 0.06], [-0.09, 0.1, -0.16], 0.055, 0.04);
}

function arms(k, star) {
  // Raised, bent left arm. The second axis of the bracer runs towards +Z.
  k.bone('armL', 'torso', [-0.161, 0.285, 0]);
  loft(k, 'armL', [skin, '#442421', leather], 5, [
    [-0.165, 0.051, 0.051, -0.103, 0.037],
    [-0.072, 0.055, 0.054, -0.051, 0],
    [-0.045, 0.066, 0.065, -0.038, 0],
    [0.021, 0.079, 0.079],
  ]);
  loft(
    k,
    'armL',
    [leather, '#442421', '#985430', gold, skin, skin],
    5,
    [
      [-0.035, 0.05],
      [0.038, 0.067],
      [0.058, 0.069],
      [0.119, 0.059],
      [0.133, 0.057],
      [0.187, 0.075, 0.057],
      [0.225, 0],
    ],
    { p: [-0.1, -0.157, 0.049], r: [1.21, -0.34, 0] },
  );
  loft(
    k,
    'armL',
    skin,
    5,
    [
      [-0.128, 0],
      [-0.089, 0.07, 0.06],
      [-0.055, 0],
    ],
    { p: [-0.163, 0, 0.222] },
  );
  // A curled mitt with two shallow creases between the knuckles.
  loft(k, 'armL', [skin, '#ffd599', skin], 5, [
    [-0.111, 0.054, 0.057, -0.17, 0.224],
    [-0.081, 0.067, 0.045, -0.17, 0.25],
    [-0.041, 0.053, 0.029, -0.17, 0.259],
    [-0.034, 0, 0, -0.17, 0.249],
  ]);
  for (const x of [-0.19, -0.154])
    facets(
      k,
      'armL',
      '#c58150',
      [
        [x - 0.005, -0.039, 0.288],
        [x + 0.005, -0.039, 0.288],
        [x, -0.084, 0.296],
      ],
      [0, 1, 2],
    );
  lock(k, 'armL', skin, [-0.137, -0.117, 0.177], [-0.094, -0.039, 0.214], 0.03, 0.033);
  k.bone('ember', 'armL', [-0.165, -0.043, 0.217]);
  flame(k, 'ember', star);
  k.bone('armR', 'torso', [0.171, 0.284, 0]);
  loft(k, 'armR', [skin, skin, leather, '#4d2723', leather, skin, '#4d2723', leather, leather], 5, [
    [-0.36, 0, 0, 0.068, 0.07],
    [-0.336, 0.055, 0.046, 0.069, 0.067],
    [-0.312, 0.06, 0.053, 0.066, 0.052],
    [-0.268, 0.063, 0.061, 0.064, 0.044],
    [-0.241, 0.066, 0.067, 0.063, 0.031],
    [-0.173, 0.072, 0.07, 0.057, 0.012],
    [-0.084, 0.051, 0.049, 0.037, 0.002],
    [-0.056, 0.058, 0.059, 0.022, 0],
    [0.007, 0.082, 0.075],
    [0.064, 0],
  ]);
  lock(k, 'armR', skin, [0.05, -0.267, 0.084], [0.012, -0.325, 0.1], 0.029, 0.034);
  for (const y of [-0.2, -0.259])
    lock(k, 'armR', gold, [0.064, y + 0.017, 0.099], [0.064, y - 0.017, 0.099], 0.015, 0.01, { shine: 0.8 });
}

export function flame(k, bone, star) {
  // A curled silhouette with a bright inner tongue on each side.
  loft(
    k,
    bone,
    ['#fd5320', '#ff9221', '#ffd545', '#ff9e25'],
    5,
    [
      [0, 0],
      [0.053, 0.066, 0.057],
      [0.125, 0.053, 0.048, 0.007],
      [0.182, 0.028, 0.022, -0.014],
      [0.257, 0, 0, 0.023],
    ],
    { glow: true },
  );
  for (const s of [-1, 1]) {
    lock(k, bone, '#fff9b7', [0.002, 0.016, s * 0.042], [0.007, 0.158, s * 0.045], 0.043, 0.028, { glow: true });
    lock(k, bone, '#ffb020', [s * 0.029, 0.026, 0.002], [s * 0.09, 0.151, 0.005], 0.032, 0.032, { glow: true });
  }
  for (let i = 0; i <= star; i++) {
    const p = (i % 2 ? -1 : 1) * (0.051 + 0.011 * i),
      y = 0.18 + i * 0.037;
    lock(k, bone, '#ffe063', [p, y, 0], [p + 0.012, y + 0.036, 0], 0.01, 0.012, { glow: true });
  }
}

export function pyromancer(k, spec) {
  k.bone('root', null);
  k.bone('body', 'root', [0, 0.37, 0]);
  for (const s of [-1, 1]) {
    const leg = k.bone(s < 0 ? 'legL' : 'legR', 'body', [s * 0.112, 0, s * -0.021]);
    boots(k, leg, 0.37, 0.056, trousers, leather, steel, '#888990', 0.095);
  }
  k.bone('torso', 'body');
  loft(k, 'torso', [dark, leather, red, '#ac1027', red, red, leather, skin], 8, [
    [-0.095, 0.17, 0.144],
    [-0.084, 0.205, 0.172],
    [-0.046, 0.198, 0.166],
    [0.039, 0.155, 0.119],
    [0.078, 0.133, 0.118],
    [0.16, 0.178, 0.147],
    [0.293, 0.155, 0.117],
    [0.324, 0.078, 0.075],
    [0.379, 0.068, 0.069],
  ]);
  loft(k, 'torso', ['#4e231d', leather, '#9f5123'], 8, [
    [0.031, 0.157, 0.137],
    [0.043, 0.158, 0.14],
    [0.089, 0.15, 0.135],
    [0.094, 0.148, 0.135],
  ]);
  for (const s of [-1, 1]) {
    lock(k, 'torso', '#a25329', [s * 0.177, 0.303, 0.03], [0, 0.216, 0.151], 0.054, 0.045);
    for (let i = 0; i < 2; i++)
      lock(
        k,
        'torso',
        i ? steel : '#484047',
        [s * i * 0.063, 0.243 + i * 0.022, 0.156],
        [s * (i + 1) * 0.063, 0.266 + i * 0.022, 0.13 - i * 0.047],
        0.026,
        0.021,
        { shine: 0.84 },
      );
    lock(k, 'torso', gold, [s * 0.083, 0.083, 0.121], [s * 0.083, 0.044, 0.124], 0.014, 0.013, { shine: 0.8 });
  }
  loft(
    k,
    'torso',
    [steel, '#443238'],
    4,
    [
      [0, 0.061, 0.04],
      [0.012, 0.061, 0.04],
      [0.013, 0],
    ],
    { r: [Math.PI / 2, 0, 0], p: [0, 0.065, 0.138], shine: 0.84 },
  );
  // Fur trim at the collar and the hem of the coat.
  loft(k, 'torso', [fur, tone(fur, 0.85)], 7, [
    [0.27, 0.16, 0.13],
    [0.31, 0.185, 0.155],
    [0.345, 0.1, 0.09],
  ]);
  loft(k, 'torso', [tone(fur, 0.85), fur], 8, [
    [-0.115, 0.21, 0.178],
    [-0.09, 0.218, 0.184],
    [-0.06, 0.2, 0.17],
  ]);
  k.bone('cape', 'torso', [0, 0.305, 0.026]);
  mantle(k, 'cape', 0.3, 0.4, dark, fur, red, -0.3);
  head(k);
  arms(k, spec.star);
  return { height: 1.28, headY: 0.867 };
}

export function posePyromancer(B, t, breath, { wind, strike }, { cast, cheer, walking }) {
  const lift = wind * 0.57 + strike * 0.2 + cast * 0.56 + (cheer || 0) * 0.72;
  B.armL.rotation.set(-0.096 - lift - 0.045 * breath, wind * 0.16 - strike * 0.75, 0.012);
  B.armL.position.z = strike * 0.104;
  B.armR.rotation.z = 0.18 + lift * 0.41;
  B.ember.rotation.set(
    -B.armL.rotation.x - B.torso.rotation.x - B.body.rotation.x,
    0.22 * Math.sin(t * 4),
    0.09 * Math.sin(t * 9),
  );
  const size = 1 + lift * 0.51;
  B.ember.scale.set(size, size * (1 + 0.1 * Math.sin(t * 13) + 0.055 * Math.cos(t * 8)), size);
  B.ponytail.rotation.set(walking * 0.28 + breath * 0.057 + strike * 0.24, 0.18 * Math.sin(t * 2), 0.06 * breath);
  B.legL.rotation.y = -0.22;
  B.legR.rotation.y = 0.26;
}
