// Signature parts for figures whose card art has a feature the shared body
// plans can't draw on their own (Mana Legends 2.10.1): Goblin Guide's crest and
// scroll pack, Gray Merchant's mask and coin sack, and so on. Biped signatures
// add parts to the bones biped() already built; the full builders here make
// their own body (Ice-Fang Coatl, Craterhoof Behemoth, Consecrated Sphinx).
// Every part is plain low-poly geometry in the same style as figures.mjs, and
// the same bones exist at every star level.
import { lock, loft, tone } from './facets.mjs';
import { featherWing, sail } from './wildlife.mjs';
import { ornithopter } from './thopter.mjs';

const GOLD = '#f0c95a', INK = '#1a1420', IVORY = '#efe6d0';

// ----- biped signatures -----
// t = { prim, B, T, rad, R } from biped(): the build, torso height, chest radius
// and head radius. A hand sits at [0, -B.arm, .018] on its arm bone.
export const SIGNATURES = {
  'goblin-guide'(k, spec, { prim, B, T, rad, R }) {
    const { cone, cyl, box, taper, sphere, torus } = prim;
    // A bony crest of red and orange plates sweeping back over the skull.
    const plates = [
      [0, '#d8381e', 2.1, 2.0], [-.32, '#e8742a', 1.8, 1.65], [.32, '#e8742a', 1.8, 1.65],
      [-.6, '#c8321e', 1.3, 1.35], [.6, '#c8321e', 1.3, 1.35],
    ];
    for (const [x, paint, up, back] of plates) {
      lock(k, 'head', paint, [x * R * .5, R * .55, R * .45], [x * R * 1.3, R * up, -R * back], R * .3, R * .1);
      lock(k, 'head', '#6a3a6a', [x * R * .5, R * .45, R * .3], [x * R * 1.25, R * (up - .35), -R * (back - .15)], R * .16, R * .06);
    }
    // A hooked beak of a nose.
    k.add('head', cone(R * .2, R * .5, 5), tone(spec.colors.skin, .85), { p: [0, -R * .2, R * 1.1], r: [Math.PI / 2 + .55, 0, 0], s: [1, 1, .8] });
    // A frame of rolled scrolls on the back.
    k.add('torso', box(rad * 1.5, T * .9, .05), '#6a4a2e', { p: [0, T * .6, -rad * 1.05] });
    const scroll = (x, y, z, r, len, rot) => {
      k.add('torso', cyl(r, r, len, 6), '#e6d4a4', { p: [x, y, z], r: rot });
      k.add('torso', cyl(r * .55, r * .55, len + .02, 5), '#9a7a4a', { p: [x, y, z], r: rot });
    };
    scroll(0, T * 1.08, -rad * 1.25, .045, rad * 2.1, [0, 0, Math.PI / 2]);
    scroll(0, T * .78, -rad * 1.3, .05, rad * 2.0, [0, 0, Math.PI / 2]);
    scroll(-rad * .45, T * 1.25, -rad * 1.35, .035, .34, [.25, 0, .2]);
    scroll(rad * .4, T * 1.2, -rad * 1.4, .032, .3, [.35, 0, -.25]);
    // Bandaged forearms.
    for (const arm of ['armL', 'armR']) for (const y of [.62, .78]) k.add(arm, torus(B.limb * 1.2, B.limb * .28, 4, 8), '#e8dcc0', { p: [0, -B.arm * y, .01], r: [Math.PI / 2, 0, 0] });
    // A pickaxe in the right hand and a map in the left.
    const hy = -B.arm;
    k.details(() => {
      k.add('armR', cyl(.02, .024, .56, 5), '#7a5232', { p: [0, hy, .2], r: [Math.PI / 2, 0, 0] });
      k.add('armR', taper([[0, hy + .17, .4], [0, hy + .02, .5], [0, hy - .19, .41]], .03, .008, 6, 5), '#a8acb2', { shine: .6 });
      k.add('armL', box(.22, .008, .16), '#ead8a6', { p: [0, hy - .01, .12], r: [.3, 0, .15] });
      k.add('armL', box(.12, .01, .01), '#b8442a', { p: [.02, hy - .003, .13], r: [.3, .5, .15] });
    }, { ink: false });
    k.add('body', sphere(.05), '#8a5a34', { p: [rad * .85, 0, rad * .2], s: [.8, 1, .6] });
  },

  'kitchen-finks'(k, spec, { prim, B, T, rad, R }) {
    const { lathe, cyl, cone } = prim;
    const fur = spec.hairColor, deep = tone(fur, .7), pale = tone(fur, 1.5);
    // A shaggy mop over the whole head instead of a haircut.
    for (let i = 0; i < 9; i++) {
      const a = (i / 8 - .5) * 3.4, x = Math.sin(a), z = Math.cos(a);
      lock(k, 'head', i % 3 ? fur : pale, [x * R * .35, R * 1.0, z * R * .2 - R * .1], [x * R * 1.15, -R * .2, z * R * .35 - R * .6], R * .36, R * .14);
    }
    lock(k, 'head', deep, [0, R * .95, R * .3], [0, R * .25, R * .95], R * .34, R * .12);
    // Long ears that droop out of the fur.
    for (const sd of [-1, 1]) k.add('head', cone(R * .18, R * .9, 4), spec.colors.skin, { p: [sd * R * 1.55, -R * .05, -R * .1], r: [0, 0, sd * -1.75], s: [1, 1, .4] });
    // Fur down the shoulders, back and arms.
    for (let i = 0; i < 6; i++) {
      const a = (i / 5 - .5) * 3.2;
      lock(k, 'torso', i % 2 ? deep : fur, [Math.sin(a) * rad * .8, T * 1.0, Math.cos(a) * rad * .3 - rad * .3], [Math.sin(a) * rad * 1.3, T * .05, Math.cos(a) * rad * .5 - rad * .6], rad * .45, rad * .14);
    }
    for (const arm of ['armL', 'armR']) lock(k, arm, deep, [0, -.02, -.03], [0, -B.arm * .75, -.08], B.limb * 1.3, B.limb * .5);
    // A stolen milk jug in the left hand.
    k.details(() => {
      k.add('armL', lathe([[0, -.1], [.07, -.09], [.08, -.02], [.055, .05], [.028, .085], [.03, .11], [0, .11]], 8), '#f2eee2', { p: [0, -B.arm - .12, .05] });
      k.add('armL', cyl(.032, .032, .016, 6), '#6a8ac8', { p: [0, -B.arm - .005, .05] });
    });
  },

  'gray-merchant-of-asphodel'(k, spec, { prim, B, T, rad, R }) {
    const { sphere, box, torus, cyl, gem } = prim;
    // A gold theatrical mask with dark eye holes and a wide smile. It has its
    // own bone, so the painted face (decals on 'head') stays off the gold.
    k.bone('mask', 'head');
    k.add('mask', sphere(R * .85), GOLD, { p: [0, -R * .05, R * .58], s: [1.12, 1.28, .52], shine: .9 });
    for (const s of [-1, 1]) k.add('mask', box(R * .36, R * .13, R * .1), INK, { p: [s * R * .34, R * .14, R * 1.0], r: [0, s * .3, s * -.2] });
    k.add('mask', torus(R * .32, R * .055, 3, 6, Math.PI), INK, { p: [0, -R * .4, R * .98], r: [0, 0, Math.PI] });
    // Long dark strands of hair behind the mask.
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++)
      lock(k, 'head', i ? '#2a2630' : '#3a3440', [s * R * (.7 + i * .2), R * .7, -R * .1], [s * R * (1 + i * .15), -R * 1.6, -R * (.2 + i * .2)], R * .18, R * .08);
    // A red sash and a huge sack of coins over the shoulders.
    k.add('torso', torus(rad * .95, .035, 4, 10), '#a8302a', { p: [0, T * .55, 0], r: [Math.PI / 2 + .5, 0, .3], s: [1, 1.15, 1] });
    k.add('torso', sphere(rad * 1.6), '#8a6a44', { p: [0, T * 1.1, -rad * 1.35], s: [1.25, .95, .9] });
    k.add('torso', cyl(rad * .5, rad * .7, .12, 6), '#6a4a2e', { p: [-rad * 1.1, T * 1.35, -rad * .9], r: [0, 0, .9] });
    k.details(() => {
      for (let i = 0; i < 7; i++) {
        const a = i * 2.3, x = Math.cos(a) * rad * .9, z = -rad * 1.35 + Math.sin(a) * rad * .6;
        k.add('torso', cyl(.04, .04, .012, 6), i % 3 ? GOLD : '#d8a840', { p: [x, T * 1.1 + rad * 1.45, z], r: [i * .5, 0, i * .7], shine: 1 });
      }
      k.add('torso', gem(.035), GOLD, { p: [rad * .5, T * 1.12 + rad * 1.5, -rad * 1.1], shine: 1 });
      for (const s of [-1, 1]) k.add('body', sphere(.045), '#6a4a2e', { p: [s * rad * .85, .02, rad * .4], s: [.8, 1.1, .7] });
    });
  },

  'bloodghast'(k, spec, { prim, B, T, rad, R }) {
    const { cone, sphere } = prim;
    const bronze = spec.colors.main, glow = spec.colors.glow;
    // A tall pointed bronze helm with cheek guards around a glowing skull.
    k.add('head', cone(R * 1.05, R * 2.3, 6), bronze, { p: [0, R * 1.35, -R * .12], shine: .7 });
    k.add('head', cone(R * .25, R * .7, 4), spec.colors.trim, { p: [0, R * 2.3, -R * .2] });
    for (const s of [-1, 1]) {
      lock(k, 'head', bronze, [s * R * .95, R * .45, R * .1], [s * R * .8, -R * .95, R * .45], R * .3, R * .14, { shine: .7 });
      lock(k, 'head', spec.colors.trim, [s * R * 1.05, R * .3, -R * .3], [s * R * 1.2, -R * .9, -R * .5], R * .2, R * .1);
    }
    // A huge spectral left hand.
    k.add('armL', sphere(B.limb * 2.6), glow, { p: [0, -B.arm - .04, .04], s: [1.1, .8, 1.2], glow: true });
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * B.limb * 1.1;
      lock(k, 'armL', i % 2 ? '#dff6ff' : glow, [x, -B.arm - .06, .08], [x * 1.6, -B.arm - .3, .22 + (i === 0 ? -.05 : 0)], B.limb * .5, B.limb * .3, { glow: true });
    }
    // Spectral wisps and red streamers trailing from the shoulders.
    for (const s of [-1, 1]) {
      lock(k, 'torso', glow, [s * rad * .9, T * .9, -rad * .4], [s * rad * 1.6, T * .3, -rad * 1.6], rad * .22, rad * .08, { glow: true });
      lock(k, 'torso', '#c8302a', [s * rad * .5, T * .7, -rad * .7], [s * rad * .9, -T * .4, -rad * 1.3], rad * .2, rad * .06);
    }
  },

  'phantom-warrior'(k, spec, { prim, B, T, rad }) {
    const { torus } = prim;
    const glow = spec.colors.glow;
    // Blue swirls where the legs pass through the wall.
    for (let i = 0; i < 3; i++)
      k.add('body', torus(rad * (1.2 - i * .2), .018, 3, 10), i % 2 ? '#dff8ff' : glow, { p: [0, -.05 - i * .1, -.02 - i * .03], r: [Math.PI / 2 + .25, 0, i * .7], glow: true });
    // Streaks of blue light trailing behind him.
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++)
      lock(k, 'torso', i ? '#dff8ff' : glow, [s * rad * (.6 + i * .3), T * (.3 + i * .4), -rad * .5], [s * rad * (1.1 + i * .3), T * (.1 + i * .3), -rad * 2.1], rad * .14, rad * .05, { glow: true });
  },

  'mayhem-devil'(k, spec, { prim, B, T, rad, R }) {
    const { sphere, cone, taper, box, gem } = prim;
    const sack = '#b89a68', thread = '#4a3424';
    // A stitched burlap sack over the head: green eyes and a jagged grin.
    k.bone('mask', 'head');
    k.add('mask', sphere(R * 1.2), sack, { p: [0, R * .05, 0], s: [1.04, 1.08, 1.04], grade: .2 });
    k.add('mask', cone(R * .5, R * .7, 5), sack, { p: [R * .2, R * 1.15, -R * .3], r: [-.6, 0, -.5] });
    k.details(() => {
      for (const s of [-1, 1]) {
        k.add('mask', gem(R * .2), '#7aff6a', { p: [s * R * .38, R * .2, R * 1.08], s: [1.2, .8, .5], glow: true });
        k.add('mask', box(R * .5, R * .05, R * .05), thread, { p: [s * R * .4, R * .52, R * 1.0], r: [0, s * .35, s * .25] });
      }
      k.add('mask', box(R * 1.05, R * .22, R * .1), INK, { p: [0, -R * .38, R * 1.08] });
      for (let i = 0; i < 6; i++) k.add('mask', cone(R * .08, R * .18, 3), IVORY, { p: [(i - 2.5) * R * .17, -R * (i % 2 ? .3 : .46), R * 1.13], r: [i % 2 ? Math.PI : 0, 0, 0] });
      k.add('mask', box(R * .05, R * 1.4, R * .05), thread, { p: [0, R * .55, R * .95], r: [.5, 0, 0] });
    });
    // Dark curved horns through the sack.
    for (const s of [-1, 1]) k.add('mask', taper([[s * R * .5, R * .7, 0], [s * R * 1.15, R * 1.1, -R * .1], [s * R * 1.0, R * 1.75, -R * .4]], R * .17, R * .02, 4, 4), '#2a1a1a', { shine: .5 });
    // Spines down the back and a longer, barbed tail.
    for (let i = 0; i < 5; i++) k.add('torso', cone(.035, .12, 4), '#3a1414', { p: [0, T * (1 - i * .2), -rad * .85], r: [-1.1, 0, 0] });
    k.add('tail0', taper([[.08, .08, -.42], [.02, -.05, -.62], [-.12, .02, -.78]], .02, .012, 4, 4), spec.colors.skin, {});
    k.add('tail0', cone(.05, .1, 4), '#3a1414', { p: [-.14, .04, -.82], r: [1.4, 0, .6], s: [1, 1, .4] });
  },

  'steel-overseer'(k, spec, { prim, B, T, rad }) {
    const { dome, torus, sphere, cyl, box, taper, cone } = prim;
    const steel = spec.colors.main, dark = spec.colors.second, glow = spec.colors.glow;
    // Big rounded pauldrons, a glowing chest disc and a ribbed abdomen.
    for (const arm of ['armL', 'armR']) {
      k.add(arm, dome(rad * .85, .55), steel, { p: [0, .03, 0], s: [1.15, .95, 1.1], shine: .8 });
      k.add(arm, torus(rad * .75, .02, 3, 8), dark, { p: [0, .0, 0], r: [Math.PI / 2, 0, 0], shine: .8 });
    }
    k.add('torso', cyl(rad * .42, rad * .42, .05, 8), dark, { p: [0, T * .62, rad * .85], r: [Math.PI / 2, 0, 0] });
    k.add('torso', cyl(rad * .3, rad * .3, .06, 8), glow, { p: [0, T * .62, rad * .87], r: [Math.PI / 2, 0, 0], glow: true });
    for (let i = 0; i < 3; i++) k.add('torso', torus(rad * (.78 - i * .04), .016, 3, 8), dark, { p: [0, T * (.12 + i * .1), 0], r: [Math.PI / 2, 0, 0], s: [1, .8, 1] });
    // Tool arms: a hooked claw on the left, a hammer on the right.
    const hy = -B.arm;
    k.details(() => {
      k.add('armL', torus(.085, .02, 3, 7, Math.PI * 1.4), '#9aa2aa', { p: [0, hy - .1, .05], r: [0, Math.PI / 2, .6], shine: .8 });
      k.add('armL', cone(.025, .08, 4), '#9aa2aa', { p: [0, hy - .19, .12], r: [2.2, 0, 0] });
      k.add('armR', cyl(.022, .022, .36, 5), dark, { p: [0, hy, .14], r: [Math.PI / 2, 0, 0] });
      k.add('armR', box(.1, .1, .2), '#8a929a', { p: [0, hy, .34], r: [0, Math.PI / 2, 0], shine: .8 });
      k.add('armR', taper([[0, hy, .02], [0, hy - .08, .06], [0, hy - .16, .05]], .02, .005, 4, 4), '#8a929a', {});
    });
    k.add('armR', sphere(B.limb * 1.3), dark, { p: [0, hy * .5, .01] });
    k.add('armL', sphere(B.limb * 1.3), dark, { p: [0, hy * .5, .01] });
  },
};

// ----- full builders -----
// Ice-Fang Coatl: a winged serpent coiled in the air with a fanged open mouth.
// Each segment hangs off a fixed child of the one before it (segN_o) that
// carries the curve, so the pose's per-segment sway still works.
export function coatl(k, spec, tools) {
  const { prim, upgradesBeast, wingBone } = tools;
  const { sphere, cone, torus } = prim;
  const c = spec.colors, belly = '#e8b84a', n = 7;
  k.bone('root', null);
  k.bone('body', 'root', [0, .2, -.15]);
  k.bone('coil', 'body', [0, 0, 0], [-.55, 0, 0]);
  // A small curl of tail under the body.
  k.add('body', torus(.1, .04, 4, 8, Math.PI * 1.5), c.main, { p: [0, -.05, -.12], r: [0, Math.PI / 2, 0] });
  const bends = [[.45, .45], [.5, -.3], [.5, -.45], [.45, .2], [.3, .45], [-.1, .1], [-.3, 0]];
  let parent = 'coil';
  for (let i = 0; i < n; i++) {
    const name = k.bone('seg' + i, parent);
    const r = .085 + Math.sin(Math.PI * (i + 1) / (n + 1)) * .045;
    loft(k, name, [c.second, c.main, c.main, c.trim], 6, [
      [-.03, r * .8], [.03, r * 1.05], [.11, r], [.15, r * .92], [.2, r * .7],
    ], { shine: .2 });
    // Gold belly stripe (the coil's -z side faces the ground) and feather tufts.
    lock(k, name, belly, [0, .17, -r * .95], [0, -.01, -r * .95], r * .5, r * .18);
    lock(k, name, i % 2 ? c.second : tone(c.main, 1.25), [0, .02, r * .8], [0, .2, r * 1.6], r * .55, r * .2);
    const [x, z] = bends[i];
    parent = k.bone('seg' + i + '_o', name, [0, .15, 0], [x, 0, z]);
  }
  // Head: points along the chain, the jaw drops open on the bite.
  const H = .14;
  // The pose sways the head and drops the jaw; fixed parents hold their rest angles.
  k.bone('neck_o', parent, [0, .04, 0], [-Math.PI / 2, 0, 0]);
  k.bone('head', 'neck_o');
  k.add('head', sphere(H), c.main, { p: [0, 0, H * .3], s: [.95, .78, 1.35] });
  k.add('head', sphere(H * .62), c.main, { p: [0, -H * .05, H * 1.3], s: [.85, .55, 1.3] });
  k.add('head', sphere(H * .5), '#5a3a7a', { p: [0, -H * .35, H * 1.1], s: [.9, .3, 1.4] });
  for (const s of [-1, 1]) {
    k.add('head', cone(H * .1, H * .55, 4), IVORY, { p: [s * H * .35, -H * .5, H * 1.55], r: [Math.PI, 0, 0] });
    lock(k, 'head', c.second, [s * H * .5, H * .5, -H * .2], [s * H * 1.4, H * 1.3, -H * 1.4], H * .35, H * .12);
    lock(k, 'head', tone(c.main, 1.25), [s * H * .3, H * .6, -H * .3], [s * H * .7, H * 1.7, -H * 1.5], H * .3, H * .1);
  }
  lock(k, 'head', belly, [0, H * .7, -H * .1], [0, H * 1.8, -H * 1.3], H * .3, H * .1);
  k.bone('jaw_o', 'head', [0, -H * .4, H * .4], [.4, 0, 0]);
  k.bone('jaw', 'jaw_o');
  k.add('jaw', sphere(H * .55), '#c8c0e8', { p: [0, 0, H * .7], s: [.8, .3, 1.5] });
  for (const s of [-1, 1]) k.add('jaw', cone(H * .08, H * .4, 4), IVORY, { p: [s * H * .3, H * .2, H * 1.3] });
  k.decals.push({ kind: 'eyes', bone: 'head', R: H, y: H * .25, spread: .55, z: H * .7, size: 1, style: 'fierce', color: c.eye, brow: tone(c.main, .55), glow: c.glow, skin: c.main });
  // Big pale feathered wings from the middle of the coil.
  for (const side of [-1, 1]) {
    const name = wingBone(k, 'seg2', side < 0 ? 'wingL' : 'wingR', [side * .06, .1, .02], -.3);
    featherWing(k, name, side, spec.wingColor, 1.1);
  }
  upgradesBeast(k, spec, 'head', H, 'seg1', .1);
  return { height: 1.25, headY: .95 };
}

// Craterhoof Behemoth: a huge mossy mammoth with long curved tusks crusted in
// purple crystal.
export function mammoth(k, spec, tools) {
  const { prim, upgradesBeast } = tools;
  const { sphere, taper, gem, cone } = prim;
  const c = spec.colors, fur = c.main, deep = tone(fur, .72), moss = '#6a9a3a', crystal = c.glow;
  const br = .37, bl = .48, leg = .32;
  k.bone('root', null);
  k.bone('body', 'root', [0, leg + br * .72, 0]);
  k.add('body', sphere(br), fur, { p: [0, .04, bl * .22], s: [1.05, 1.08, 1.05] });
  k.add('body', sphere(br * .92), fur, { p: [0, -.02, -bl * .3], s: [1, .95, 1.08] });
  k.add('body', sphere(br * .78), fur, { p: [0, br * .7, bl * .3], s: [1.05, .85, 1.05] });
  // Shaggy fur hanging off the flanks and moss over the back.
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const z = (i / 3 - .5) * bl * 1.2;
    lock(k, 'body', i % 2 ? deep : fur, [s * br * .9, br * .2, z], [s * br * 1.1, -br * .85, z - .03], br * .28, br * .1);
  }
  for (let i = 0; i < 7; i++) k.add('body', sphere(br * .3), i % 2 ? moss : '#4f7a2e', { p: [Math.sin(i * 2.1) * br * .4, br * (.9 + (i % 3) * .1), (i / 6 - .5) * bl * 1.2], s: [1, .6, 1] });
  k.details(() => { for (let i = 0; i < 3; i++) k.add('body', gem(.05), crystal, { p: [(i - 1) * br * .5, br * 1.05, (i - 1) * bl * .4], s: [.7, 1.5, .7], glow: true }); });
  for (const [name, x, z] of [['legFL', -1, 1], ['legFR', 1, 1], ['legBL', -1, -1], ['legBR', 1, -1]]) {
    k.bone(name, 'body', [x * br * .58, -br * .3, z * bl * .42]);
    const foot = -leg - br * .42;
    k.add(name, taper([[0, 0, 0], [0, foot * .5, .01], [0, foot + .06, .01]], .13, .11, 6, 6), fur, {});
    k.add(name, sphere(.12), '#3a3226', { p: [0, foot + .05, .02], s: [1.05, .55, 1.1] });
    lock(k, name, deep, [x * .06, -.02, .06], [x * .08, foot * .7, .1], .07, .03);
  }
  // Head: a domed skull, small eyes, a trunk and four tusks.
  const H = .24;
  k.bone('head', 'body', [0, br * .45, bl * .45 + br * .8]);
  k.add('head', sphere(H), fur, { p: [0, .02, 0], s: [1.05, 1.15, 1] });
  for (const s of [-1, 1]) k.add('head', sphere(H * .55), deep, { p: [s * H * .85, -H * .1, -H * .2], s: [.5, 1.1, .9] });
  k.add('head', taper([[0, -H * .1, H * .8], [0, -H * 1.0, H * 1.25], [0, -H * 1.75, H * 1.05]], H * .36, H * .16, 4, 5), tone(fur, .9), {});
  k.bone('jaw', 'head', [0, -H * .55, H * .35]);
  k.add('jaw', sphere(H * .4), deep, { p: [0, 0, H * .2], s: [.8, .5, 1] });
  k.decals.push({ kind: 'eyes', bone: 'head', R: H, y: H * .2, spread: .5, z: H * .9, size: .7, style: 'fierce', color: c.eye, brow: deep, glow: c.glow, skin: fur });
  for (const s of [-1, 1]) {
    k.add('head', taper([[s * H * .45, -H * .45, H * .65], [s * H * .95, -H * 1.7, H * 1.5], [s * H * .7, -H * .9, H * 2.7]], H * .26, H * .05, 4, 5), c.trim, { shine: .4 });
    k.add('head', taper([[s * H * .7, -H * .3, H * .45], [s * H * 1.6, -H * 1.1, H * 1.1], [s * H * 1.7, -H * .1, H * 1.8]], H * .17, H * .04, 4, 4), c.trim, { shine: .4 });
    k.details(() => {
      k.add('head', gem(H * .2), crystal, { p: [s * H * 1.0, -H * 1.6, H * 1.55], glow: true });
      k.add('head', gem(H * .15), crystal, { p: [s * H * .8, -H * 1.1, H * 2.4], s: [.8, 1.4, .8], glow: true });
      k.add('head', gem(H * .14), crystal, { p: [s * H * 1.65, -H * .75, H * 1.4], glow: true });
    });
    lock(k, 'head', moss, [s * H * .3, H * .9, 0], [s * H * .6, H * .4, -H * .9], H * .3, H * .12);
  }
  k.bone('tail0', 'body', [0, br * .2, -bl * .5 - br * .6]);
  k.add('tail0', taper([[0, 0, 0], [0, -.15, -.08], [0, -.3, -.05]], .03, .01, 4, 4), deep, {});
  k.add('tail0', cone(.04, .08, 4), deep, { p: [0, -.32, -.05], r: [Math.PI, 0, 0] });
  upgradesBeast(k, spec, 'head', H, 'body', br);
  return { height: leg + br * 2.1, headY: leg + br * 1.2 };
}

// Consecrated Sphinx: a skeletal, bone-white body with a dark horned metal
// mask and bronze bat wings.
export function boneSphinx(k, spec, tools) {
  const { prim, upgradesBeast, wingBone } = tools;
  const { sphere, taper, cone, box, torus } = prim;
  const c = spec.colors, bone = c.second, metal = c.main, wing = spec.wingColor;
  k.bone('root', null);
  k.bone('body', 'root', [0, .46, 0]);
  // A dark armoured core wrapped in pale ribs.
  k.add('body', sphere(.2), metal, { p: [0, .04, .14], s: [1, 1.1, 1.1], shine: .6 });
  k.add('body', sphere(.16), metal, { p: [0, 0, -.2], s: [1, .9, 1.2], shine: .6 });
  for (let i = 0; i < 4; i++) k.add('body', torus(.19 - i * .012, .018, 3, 8, Math.PI), bone, { p: [0, .02, .2 - i * .1], r: [0, Math.PI / 2, Math.PI / 2], s: [1, 1.1, 1] });
  k.add('body', taper([[0, .18, .3], [0, .22, 0], [0, .16, -.32]], .04, .025, 4, 4), bone, {});
  for (const [name, x, z] of [['legFL', -1, 1], ['legFR', 1, 1], ['legBL', -1, -1], ['legBR', 1, -1]]) {
    const back = z < 0;
    k.bone(name, 'body', [x * .15, -.06, z * .24]);
    k.add(name, sphere(back ? .1 : .08), bone, { s: [.8, 1.1, 1] });
    k.add(name, taper([[0, 0, 0], [x * .03, -.17, back ? -.08 : .06], [0, -.36, .03]], .05, .03, 4, 4), bone, {});
    k.add(name, sphere(.05), bone, { p: [x * .03, -.17, back ? -.08 : .06] });
    k.details(() => { for (const cx of [-.03, 0, .03]) k.add(name, cone(.012, .07, 4), '#3a3a40', { p: [cx, -.38, .08], r: [Math.PI / 2 + .3, 0, 0] }); });
  }
  // Head: a dark metal mask, white eye slits and swept-back horns.
  const R = .16;
  k.bone('head', 'body', [0, .3, .36]);
  k.add('head', sphere(R), metal, { s: [.9, 1.15, 1.05], shine: .8 });
  k.add('head', sphere(R * .7), metal, { p: [0, -R * .5, R * .45], s: [.85, .6, .9], shine: .8 });
  for (const s of [-1, 1]) {
    k.add('head', box(R * .4, R * .08, R * .1), c.glow, { p: [s * R * .32, R * .1, R * .95], r: [0, s * .3, s * -.2], glow: true });
    k.add('head', taper([[s * R * .5, R * .6, -R * .1], [s * R * 1.0, R * 1.3, -R * .6], [s * R * .9, R * 1.6, -R * 1.4]], R * .2, R * .03, 4, 4), bone, { shine: .5 });
    k.add('head', taper([[s * R * .7, R * .2, -R * .3], [s * R * 1.4, R * .3, -R * .9], [s * R * 1.5, R * .9, -R * 1.4]], R * .12, R * .02, 4, 4), bone, { shine: .5 });
  }
  k.add('head', taper([[0, R * .8, R * .3], [0, R * 1.3, -R * .2], [0, R * 1.2, -R * .9]], R * .12, R * .03, 4, 4), c.trim, { shine: .6 });
  // Bronze bat wings.
  for (const side of [-1, 1]) {
    const name = wingBone(k, 'body', side < 0 ? 'wingL' : 'wingR', [side * .12, .2, .05], .8);
    sail(k, name, side, wing, tone(wing, .5), 1.45);
  }
  k.bone('tail0', 'body', [0, .05, -.36]);
  k.add('tail0', taper([[0, 0, 0], [0, -.12, -.18], [0, .02, -.42]], .035, .012, 4, 4), bone, {});
  upgradesBeast(k, spec, 'head', R, 'body', .22);
  return { height: 1.15, headY: .9 };
}

export const MODELS = { coatl, mammoth, boneSphinx, parasol: ornithopter };
