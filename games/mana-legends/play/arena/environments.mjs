// Planar battlefields: six miniature dioramas, each with its own scenery,
// lighting, palette and ambient life. Scenery stays off the 4 by 8 field and low
// in front of it, so it never covers a creature, a tile or a target.
import * as THREE from '../vendor/three.mjs';
import { Kit, prim } from './figures.mjs';

const { sphere, capsule, cyl, cone, lathe, torus, box, gem, taper } = prim;

// The arena list lives in arena-list.mjs, so the menus can read it without
// loading three.js.
export { ARENAS, arenaById } from './arena-list.mjs';

function seeded(seed) {
  let n = Math.floor(seed * 1e6) + 11;
  return () => { n = (n * 16807) % 2147483647; return n / 2147483647; };
}

// Ring of scenery spots around the field, skipping the field, the daises and
// anything tall in front of the field (nearest the camera).
function spots(rand, count, { minX, maxX, zFar, zNear }) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 40) {
    const x = (rand() * 2 - 1) * maxX;
    const z = zFar - rand() * 6;
    if (Math.abs(x) < minX && z > zFar - 1) continue;
    out.push([x, z]);
  }
  return out;
}

// Builds the static diorama for one arena. Returns the merged scenery blueprint
// plus the animated pieces (banners, hedrons, lanterns) the stage updates.
export function buildArena(def, layout) {
  const rand = seeded(def.id.length * .137 + .21);
  const kit = new Kit();
  kit.bone('env', null);
  const add = (geo, color, opts = {}) => kit.add('env', geo, color, opts);
  const { halfX, halfZ } = layout;
  // Spots the stage keeps clear of scenery ([x, z, radius]): the artifacts' plinths.
  const clear = layout.clear || [];
  const open = (x, z, r = 0) => clear.every(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) > cr + r);
  // The island: a grassy top on a cliff of soil and rock, so the board reads as a tabletop diorama.
  const R = halfX + 3.2;
  add(cyl(R, R * .97, .5, 28), def.grass, { p: [0, -.28, 0], s: [1, 1, .62], grade: .1 });
  add(lathe([[R * .97, 0], [R * .9, -.9], [R * .7, -2.0], [R * .35, -3.2], [0, -3.8]], 22), def.soil, { p: [0, -.5, 0], s: [1, 1, .62], grade: .5 });
  for (let i = 0; i < 22; i++) {
    const a = i / 22 * Math.PI * 2;
    const r = .55 + rand() * .45;
    const x = Math.cos(a) * R * .9, y = -.85 - rand() * .9, z = Math.sin(a) * R * .56;
    add(sphere(r, 12, 8), def.rockColor, { p: [x, y, z], s: [1.05, .72, .95] });
    add(sphere(r * .62, 10, 7), def.soil, { p: [x + r * .3, y - r * .15, z + r * .1], s: [1, .8, .9] });
  }
  // Soft grass clumps around the field, never on a cell.
  for (let i = 0; i < 80; i++) {
    const x = (rand() * 2 - 1) * (R - .6), z = (rand() * 2 - 1) * (R * .6 - .5);
    if (Math.abs(x) < halfX + .55 && Math.abs(z) < halfZ + .5) continue;
    if ((x / R) ** 2 + (z / (R * .6)) ** 2 > .9 || !open(x, z, .1)) continue;
    const r = .08 + rand() * .05;
    add(sphere(r, 10, 8), rand() > .5 ? def.grass : def.grass2, { p: [x, r * .35, z], s: [1.2, .55, 1] });
  }
  // A narrow contact shadow keeps the platform grounded on low graphics.
  add(box(halfX * 2 + .96, .025, halfZ * 2 + .96), def.grass2, { p: [0, -.031, .046], thin: true });
  // The board: a raised stone platform with a rim, then the 32 tiles.
  add(box(halfX * 2 + .7, .26, halfZ * 2 + .7), def.tileEdge, { p: [0, -.08, 0], grade: .3 });
  add(box(halfX * 2 + .9, .12, halfZ * 2 + .9), def.rockColor, { p: [0, -.2, 0], grade: .3 });
  // Brass inlay and corner studs stay outside the hit regions.
  for (const sign of [-1, 1]) {
    add(box(halfX * 2 + .42, .05, .05), '#f0d48a', { p: [0, .06, sign * (halfZ + .21)] });
    add(box(.05, .05, halfZ * 2 + .42), '#f0d48a', { p: [sign * (halfX + .21), .06, 0] });
    for (const end of [-1, 1]) {
      const x = sign * (halfX + .21), z = end * (halfZ + .21);
      add(cyl(.15, .22, .12, 8), '#ae834b', { p: [x, .09, z] });
      add(gem(.11), sign < 0 ? '#57ebcf' : '#ff816c', { p: [x, .19, z], glow: true });
    }
  }
  const animated = [];
  const far = -halfZ - 1.2;
  const near = halfZ + 1.2;
  if (def.id === 'dominaria') dominaria(add, rand, { halfX, halfZ, far, near, R, open }, animated);
  else if (def.id === 'innistrad') innistrad(add, rand, { halfX, halfZ, far, near, R, open }, animated);
  else if (def.id === 'ravnica') ravnica(add, rand, { halfX, halfZ, far, near, R, open }, animated);
  else if (def.id === 'kamigawa') kamigawa(add, rand, { halfX, halfZ, far, near, R, open }, animated);
  else if (def.id === 'theros') theros(add, rand, { halfX, halfZ, far, near, R, open }, animated);
  else zendikar(add, rand, { halfX, halfZ, far, near, R, open }, animated);
  return { scenery: kit.blueprint(.009)[0], animated };
}

function tree(add, x, z, s, leaf, leaf2, trunk = '#5c3d28') {
  // Layered pine, the same silhouette as the painted lobby trees.
  add(lathe([[.07 * s, 0], [.09 * s, .2 * s], [.05 * s, .7 * s], [.03 * s, 1.15 * s]], 8), trunk, { p: [x, 0, z] });
  const layers = [[0, .55, 0, 1.05, .7], [.04, 1.05, -.03, .78, .62], [-.03, 1.5, .04, .55, .58], [.02, 1.95, 0, .32, .62]];
  for (const [dx, dy, dz, r, h] of layers) {
    add(cone(r * s, h * s, 12), dy > 1.3 ? leaf : leaf2, { p: [x + dx * s, dy * s + h * s * .45, z + dz * s], grade: .35 });
  }
}

// A rounded hedge clump. Replaces the faceted rock blobs.
function hedge(add, x, z, size, color, bloom) {
  add(sphere(size, 12, 8), color, { p: [x, size * .62, z], s: [1.2, .82, 1.05], grade: .45 });
  add(sphere(size * .7, 10, 8), color, { p: [x + size * .55, size * .42, z + size * .08], s: [1, .78, .92] });
  add(sphere(size * .58, 10, 7), color, { p: [x - size * .42, size * .36, z - size * .12] });
  if (bloom) add(sphere(size * .2, 10, 8), bloom, { p: [x + size * .08, size * 1.15, z + size * .28] });
}

// A worn standing stone: a smooth lathe, not a box or a faceted column.
function menhir(add, x, z, h, color) {
  add(lathe([[h * .16, 0], [h * .2, h * .12], [h * .15, h * .55], [h * .1, h * .88], [h * .04, h]], 16), color, { p: [x, 0, z], grade: .35 });
  add(sphere(h * .09, 12, 10), color, { p: [x, h * .94, z], s: [1.25, .6, 1.05] });
}

function dominaria(add, rand, L, animated) {
  const { halfX, far, near } = L;
  // Worn towers behind each army: a lathe of stone with ivy, not a crenellated cylinder.
  for (const side of [-1, 1]) {
    const x = side * (halfX - 1.2), z = far - 1.6;
    add(lathe([[1.25, 0], [1.12, .35], [.95, 1.5], [.86, 2.55], [1.0, 3.15], [.62, 3.55], [.22, 3.95], [.04, 4.15]], 14), '#c5d0dc', { p: [x, 0, z], grade: .4 });
    add(sphere(.42, 14, 12), '#3d7a48', { p: [x + side * .35, 1.15, z + .75], s: [1.1, .8, .9] });
    add(sphere(.3, 12, 10), '#2f6840', { p: [x - side * .15, 1.85, z + .9] });
    add(sphere(.16, 10, 8), '#2a2430', { p: [x, 1.55, z + 1.02] });
    add(sphere(.14, 10, 8), '#2a2430', { p: [x, 2.45, z + .96] });
    add(lathe([[.045, 0], [.03, 1.1], [.02, 1.8]], 8), '#6a4a2e', { p: [x + side * .9, 3.2, z + .3] });
    animated.push({ kind: 'banner', at: [x + side * .9, 4.6, z + .3], color: side < 0 ? '#3fb8a8' : '#d8503f', trim: '#f0c95a', size: [1.0, .7] });
  }
  for (let i = 0; i < 5; i++) {
    const x = -halfX + 1.8 + i * (halfX * 2 - 3.6) / 4, z = far - .6 - (i % 2) * .7;
    if (i === 2) {
      menhir(add, x - 1.0, z - 1.4, 2.5, '#c5d0da');
      menhir(add, x + 1.0, z - 1.4, 1.7, '#c5d0da');
      add(torus(1.05, .22, 12, 24, Math.PI * .7), '#d5dee6', { p: [x, 2.35, z - 1.4], r: [0, 0, .15] });
      continue;
    }
    const h = .9 + rand() * 1.5;
    menhir(add, x, z, h, '#d8e0e8');
    if (h < 1.5) add(sphere(.28, 12, 10), '#c5d0da', { p: [x + .45, .16, z + .28], s: [1.1, .55, .9] });
  }
  for (const [x, z, s] of [[-L.R + 2, far - 1.4, 1.1], [L.R - 2.2, far - 1.2, 1.2], [-L.R + 1.0, far - .2, .9], [L.R - 1.0, far - .4, 1.0], [-3.2, far - 3, 1.25], [3.4, far - 3.2, 1.15]]) tree(add, x, z, s, '#4e8a46', '#356838');
  // Rounded flowering hedges. Footprints stay on the elliptical island.
  const leaf = ['#1d584b', '#237361', '#318058', '#447d43'];
  const bloom = ['#ffe279', '#ffafa4', '#ffecca', '#b39aef'];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 14; i++) {
      const size = .18 + rand() * .22;
      const x = (rand() * 2 - 1) * (halfX + .3);
      const z = side * (near - .1 + rand() * .55);
      if (Math.hypot(x / (L.R - size), z / (L.R * .61 - size)) > 1) continue;
      hedge(add, x, z, size * (side < 0 ? 1.35 : 1), leaf[i % 4], bloom[i % 4]);
    }
    for (const end of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        const scale = .16 + rand() * .22;
        const x = side * (halfX + .95 + rand() * .8);
        const z = end * (1.7 + rand() * .85);
        if (!L.open(x, z, scale)) continue;
        hedge(add, x, z, scale, leaf[j % 4], bloom[j % 4]);
      }
    }
  }
}

function innistrad(add, rand, L, animated) {
  const { halfX, far, near } = L;
  // A ruined chapel of rounded stone masses and a worn spire.
  const cx = 0, cz = far - 2.6;
  add(sphere(1.55, 22, 16), '#6a6a78', { p: [cx, 1.15, cz], s: [2.5, 1.35, .48], grade: .4 });
  add(sphere(.85, 16, 12), '#5a5a68', { p: [cx, 2.35, cz], s: [1.5, 1.05, .42] });
  add(sphere(.28, 12, 10), '#1a1626', { p: [cx, 1.55, cz + .55], s: [1.6, 2.2, .45] });
  add(sphere(.08, 8, 6), '#c8b8ff', { p: [cx, 1.9, cz + .7], s: [4.2, .35, .4], glow: true });
  add(lathe([[.55, 0], [.48, .8], [.32, 2.2], [.12, 3.4], [.02, 3.8]], 16), '#5a5a66', { p: [cx + 1.8, 0, cz] });
  add(sphere(.38, 14, 10), '#3a3a48', { p: [cx + 1.8, 3.55, cz] });
  for (const side of [-1, 1]) menhir(add, cx + side * 2.6, cz + .2, 1.3 + rand() * .5, '#6a6a78');
  // Rounded gravestones in uneven rows.
  for (let i = 0; i < 16; i++) {
    const x = (rand() * 2 - 1) * (halfX + 2.2), z = far - .4 - rand() * 2.2;
    if (Math.abs(x - cx) < 2.6 && z < cz + 1) continue;
    const h = .45 + rand() * .35;
    add(capsule(.2, h, 6, 12), '#8a8a98', { p: [x, h / 2, z], s: [1, 1, .4], r: [0, rand() * .3, (rand() - .5) * .2] });
  }
  // Dead trees with reaching branches.
  for (const [x, z, s] of [[-halfX - 1.4, far - 1.2, 1.2], [halfX + 1.2, far - 1.6, 1.1], [-L.R + 1.2, far + .3, .9], [L.R - 1.3, far - .2, 1.0]]) {
    add(taper([[x, 0, z], [x + .1 * s, 1.2 * s, z], [x - .2 * s, 2.4 * s, z - .1]], .18 * s, .05 * s, 10, 8), '#3a2e2a', {});
    for (let b = 0; b < 4; b++) { const a = b * 1.7 + .4, y = (1.2 + b * .3) * s; add(taper([[x, y, z], [x + Math.cos(a) * .6 * s, y + .4 * s, z + Math.sin(a) * .3 * s], [x + Math.cos(a) * 1.0 * s, y + .9 * s, z + Math.sin(a) * .4 * s]], .06 * s, .01, 8, 6), '#3a2e2a', {}); }
  }
  // Iron fence posts and lanterns.
  for (let i = 0; i < 18; i++) { const x = -halfX - 1.5 + i * (halfX * 2 + 3) / 17; add(cyl(.03, .03, .9, 6), '#2a2a32', { p: [x, .45, far + .1] }); add(cone(.05, .14, 6), '#2a2a32', { p: [x, .95, far + .1] }); }
  add(box(halfX * 2 + 3, .05, .05), '#2a2a32', { p: [0, .75, far + .1] });
  // Lanterns at the ends of the fence (the artifacts' plinths stand in front of the daises).
  for (const side of [-1, 1]) {
    const x = side * (halfX + 1.75), z = far + .25;
    add(cyl(.05, .06, 1.5, 8), '#2a2a32', { p: [x, .75, z] });
    animated.push({ kind: 'lantern', at: [x, 1.6, z], color: '#ffd27a' });
  }
  for (let i = 0; i < 24; i++) add(sphere(.07, 8, 6), i % 3 ? '#c8b898' : '#e8e0c8', { p: [(rand() * 2 - 1) * (L.R - 1.2), .08, near + rand() * 1.2], s: [1, .7, 1] });
}

function zendikar(add, rand, L, animated) {
  const { halfX, far, near } = L;
  // Tall red-rock spires, roots and ferns at the back.
  for (const [x, z, h] of [[-halfX - .4, far - 2.2, 4.2], [halfX + .8, far - 2.6, 5.0], [-1.6, far - 3.4, 3.4], [2.6, far - 1.6, 2.4]]) {
    add(lathe([[1.15, 0], [1.0, h * .25], [.72, h * .6], [.4, h * .85], [.12, h], [0, h + .15]], 20), '#c4845c', { p: [x, 0, z], grade: .45 });
    add(sphere(.7, 14, 12), '#6e9a44', { p: [x, h * .78, z], s: [1.1, .55, 1] });
    add(sphere(.4, 12, 10), '#8ab85a', { p: [x + .25, h * .7, z + .15] });
  }
  for (let i = 0; i < 6; i++) { const x = -halfX - 1 + i * (halfX * 2 + 2) / 5; add(taper([[x, 0, far], [x + .5, .5, far - .5], [x + .2, 1.2, far - 1.2]], .14, .03, 10, 7), '#7a5a3a', {}); }
  for (let i = 0; i < 14; i++) {
    const x = (rand() * 2 - 1) * (L.R - 1.2), z = far - rand() * 2;
    hedge(add, x, z, .22 + rand() * .12, i % 2 ? '#6e9a44' : '#8ab85a', null);
  }
  for (const [x, z, s] of [[-L.R + 1.4, far, 1.0], [L.R - 1.3, far - .3, .9]]) tree(add, x, z, s, '#8ab85a', '#6e9a44', '#7a5a3a');
  // Floating hedrons with glowing runes drift over the field's back edge.
  const hedrons = [[-halfX - .6, 2.8, far - .8, 1.1], [-2.4, 3.8, far - 1.8, .8], [1.2, 3.2, far - 1.0, 1.25], [halfX + .4, 4.4, far - 2.4, .9], [halfX + 2.2, 2.2, 0, .7], [-halfX - 2.4, 2.6, .6, .75]];
  for (const [x, y, z, s] of hedrons) animated.push({ kind: 'hedron', at: [x, y, z], size: s, color: '#c8a87a', glow: '#9ff0ff' });
  for (let i = 0; i < 16; i++) add(sphere(.12 + rand() * .1, 12, 10), '#c88a5a', { p: [(rand() * 2 - 1) * (L.R - 1.2), .08, near + rand() * 1.1], s: [1.1, .55, .95] });
}

// A house of the endless city: a body, a four-sided roof, lit windows, a chimney.
function house(add, rand, x, z, w, h, roof) {
  add(box(w, h, w * .8), '#9a8a80', { p: [x, h / 2, z], grade: .3 });
  add(cone(w * .7, w * .55, 4), roof, { p: [x, h + w * .27, z], r: [0, Math.PI / 4, 0], grade: .3 });
  for (let row = 0; row < Math.max(1, Math.floor(h / .8)); row++) {
    for (const dx of [-w * .25, w * .25]) {
      if (rand() < .3) continue;
      add(box(.14, .2, .02), '#ffd27a', { p: [x + dx, .5 + row * .8, z + w * .4 + .01], glow: true });
    }
  }
  if (rand() > .4) add(box(.16, .5, .16), '#6a5a56', { p: [x + w * .28, h + w * .35, z - w * .1] });
}

function ravnica(add, rand, L, animated) {
  const { halfX, far, near } = L;
  // Rows of rooftops behind the field, with a tall spire and an arched bridge.
  const roofs = ['#4a5a78', '#5a4a6a', '#6a4a44', '#3e5266'];
  for (let i = 0; i < 9; i++) {
    const x = -halfX - 2.6 + i * (halfX * 2 + 5.2) / 8 + (rand() - .5) * .4;
    house(add, rand, x, far - 1.0 - (i % 2) * .8, .9 + rand() * .4, 1.2 + rand() * 1.4, roofs[i % 4]);
  }
  for (let i = 0; i < 6; i++) {
    const x = -halfX - 1.5 + i * (halfX * 2 + 3) / 5;
    house(add, rand, x, far - 3.4 - rand() * .6, 1.1 + rand() * .3, 2.4 + rand() * 1.6, roofs[(i + 2) % 4]);
  }
  add(lathe([[.9, 0], [.8, 1.5], [.55, 3.6], [.42, 5.2], [.5, 5.5], [.2, 6.4], [.03, 7.2]], 12), '#8a7e90', { p: [-1.2, 0, far - 5.2], grade: .4 });
  add(gem(.22), '#ffd27a', { p: [-1.2, 6.0, far - 4.7], glow: true });
  add(torus(1.6, .18, 8, 18, Math.PI), '#8a7e72', { p: [2.6, 1.9, far - 2.4] });
  add(box(3.4, .16, .5), '#7a6e64', { p: [2.6, 3.5, far - 2.4] });
  // Guild banners on two poles.
  for (const side of [-1, 1]) {
    const x = side * (halfX + .9), z = far - .3;
    add(cyl(.045, .06, 3.2, 8), '#4a3a30', { p: [x, 1.6, z] });
    animated.push({ kind: 'banner', at: [x, 3.1, z], color: side < 0 ? '#3a6ad0' : '#c83a3a', trim: '#f0c070', size: [.8, 1.0] });
  }
  // A low parapet in front, with crates and pots that stay off the plinths.
  for (let i = 0; i < 12; i++) {
    const x = -L.R + 1.4 + i * (L.R * 2 - 2.8) / 11;
    if (!L.open(x, near + .3, .3)) continue;
    add(box(.7, .22, .3), '#8a7e72', { p: [x, .11, near + .35] });
  }
  for (let i = 0; i < 10; i++) {
    const x = (rand() * 2 - 1) * (L.R - 1.4), z = near - .1 + rand() * .5;
    if (!L.open(x, z, .3) || Math.hypot(x / (L.R - .4), z / (L.R * .6 - .4)) > 1) continue;
    if (i % 2) add(box(.26, .26, .26), '#8a6a48', { p: [x, .13, z], r: [0, rand(), 0] });
    else hedge(add, x, z, .16 + rand() * .08, '#4f7a48', '#ff9a7a');
  }
}

// A blossom tree: a leaning trunk and pink crowns.
function blossom(add, x, z, s) {
  add(taper([[x, 0, z], [x + .15 * s, .9 * s, z], [x - .1 * s, 1.7 * s, z - .1]], .14 * s, .05 * s, 10, 8), '#4a3036', {});
  for (const [dx, dy, dz, r] of [[0, 1.9, 0, .7], [.55, 1.6, .1, .5], [-.5, 1.65, -.05, .5], [.1, 2.3, -.1, .45]]) {
    add(sphere(r * s, 12, 9), dy > 2 ? '#ffc0dc' : '#ff9ac8', { p: [x + dx * s, dy * s, z + dz * s], s: [1.2, .8, 1], grade: .35 });
  }
}

function kamigawa(add, rand, L, animated) {
  const { halfX, far, near } = L;
  // Dark towers with glowing signs.
  const neon = ['#ff4fae', '#4ff0ff', '#b48aff', '#ffcf4f'];
  for (let i = 0; i < 8; i++) {
    const x = -halfX - 2.4 + i * (halfX * 2 + 4.8) / 7 + (rand() - .5) * .5;
    const z = far - 1.6 - (i % 3) * 1.2, h = 2.2 + rand() * 3.2, w = .9 + rand() * .5;
    add(box(w, h, w), i % 2 ? '#2a2844' : '#34304e', { p: [x, h / 2, z], grade: .3 });
    add(box(w + .12, .1, w + .12), '#1a1830', { p: [x, h + .05, z] });
    add(box(.1, h * .5, .3), neon[i % 4], { p: [x + w * .52, h * .55, z + w * .2], glow: true });
    for (let row = 0; row < Math.floor(h / .7); row++) {
      if (rand() < .4) continue;
      add(box(w * .6, .08, .02), neon[(i + row) % 4], { p: [x, .45 + row * .7, z + w / 2 + .01], glow: true });
    }
  }
  // A street gate in the middle back.
  const gz = far - .8;
  for (const side of [-1, 1]) add(cyl(.12, .14, 2.6, 10), '#d8483a', { p: [side * 1.3, 1.3, gz] });
  add(box(3.4, .18, .26), '#d8483a', { p: [0, 2.7, gz] });
  add(box(3.0, .12, .2), '#d8483a', { p: [0, 2.3, gz] });
  add(box(.5, .3, .06), '#ffcf4f', { p: [0, 2.5, gz + .12], glow: true });
  for (const [x, z, s] of [[-halfX - 1.0, far - .2, 1.0], [halfX + 1.2, far - .4, 1.1], [-L.R + 1.2, far + .6, .8], [L.R - 1.3, far + .5, .85], [-3.0, far - 2.4, 1.15], [3.6, far - 2.8, 1.0]]) blossom(add, x, z, s);
  // Paper lanterns strung along the back.
  for (let i = 0; i < 6; i++) {
    const x = -halfX + .4 + i * (halfX * 2 - .8) / 5;
    animated.push({ kind: 'lantern', at: [x, 1.9, far + .15], color: i % 2 ? '#ff7ab8' : '#ffb24f' });
  }
  add(box(halfX * 2, .03, .03), '#1a1830', { p: [0, 2.12, far + .15] });
  // Small stone lanterns and fallen petals in front.
  for (let i = 0; i < 8; i++) {
    const x = (rand() * 2 - 1) * (L.R - 1.4), z = near + rand() * .6;
    if (!L.open(x, z, .3) || Math.hypot(x / (L.R - .4), z / (L.R * .6 - .4)) > 1) continue;
    add(lathe([[.12, 0], [.06, .1], [.05, .3], [.16, .34], [.1, .44], [.02, .5]], 8), '#8a8aa0', { p: [x, 0, z] });
    add(box(.07, .06, .07), '#ffcf7a', { p: [x, .28, z], glow: true });
  }
  for (let i = 0; i < 30; i++) add(sphere(.05, 6, 4), i % 3 ? '#ff9ac8' : '#ffd0e4', { p: [(rand() * 2 - 1) * (L.R - 1.2), .06, near - .2 + rand() * 1.2], s: [1.3, .3, 1] });
}

// A fluted marble column with a square cap.
function column(add, x, z, h, color = '#ece6dc') {
  add(box(.5, .12, .5), color, { p: [x, .06, z] });
  add(cyl(.17, .2, h, 12), color, { p: [x, .12 + h / 2, z], grade: .25 });
  add(box(.5, .14, .5), color, { p: [x, .19 + h, z] });
}

function theros(add, rand, L, animated) {
  const { halfX, far, near } = L;
  // A temple: three steps, a row of columns, a beam and a low gable.
  const tz = far - 2.4, tw = 6.4;
  for (let i = 0; i < 3; i++) add(box(tw + .9 - i * .3, .18, 2.4 - i * .3), '#ddd6ca', { p: [0, .09 + i * .18, tz], grade: .2 });
  for (let i = 0; i < 6; i++) column(add, -tw / 2 + .4 + i * (tw - .8) / 5, tz + .7, 2.6);
  add(box(tw + .2, .32, 1.9), '#ece6dc', { p: [0, 3.55, tz], grade: .2 });
  // A three-sided prism turned so one edge points up: the gable.
  add(cyl(.9, .9, tw + .2, 3), '#e2dbd0', { p: [0, 4.16, tz], r: [-Math.PI / 2, 0, Math.PI / 2], grade: .25 });
  add(box(tw - .6, .06, .02), '#e8b84a', { p: [0, 3.52, tz + .96], glow: true });
  // Ruined columns and a standing statue at the sides.
  for (const [x, z, h] of [[-halfX - 1.6, far - .6, 1.7], [-halfX - .6, far - 1.4, 1.0], [halfX + 1.0, far - .9, 2.1], [halfX + 2.2, far - 1.6, .7]]) column(add, x, z, h);
  for (const side of [-1, 1]) {
    const x = side * (halfX + 2.4), z = far - 2.6;
    add(box(.8, .9, .8), '#ddd6ca', { p: [x, .45, z] });
    add(lathe([[.3, 0], [.36, .5], [.26, 1.2], [.3, 1.5], [.12, 1.75], [0, 1.8]], 12), '#f0ead8', { p: [x, .9, z], grade: .35 });
    add(sphere(.17, 12, 10), '#f0ead8', { p: [x, 2.85, z] });
    add(cyl(.025, .025, 2.0, 6), '#d8b04a', { p: [x + side * .4, 1.9, z], r: [0, 0, side * .1] });
  }
  // Olive trees: twisted trunks, grey-green crowns.
  for (const [x, z, s] of [[-L.R + 1.5, far + .2, 1.0], [L.R - 1.5, far, 1.0], [-3.8, far - 4.0, 1.2], [4.2, far - 4.2, 1.1]]) {
    add(taper([[x, 0, z], [x - .2 * s, .7 * s, z], [x + .1 * s, 1.3 * s, z]], .13 * s, .06 * s, 10, 8), '#6a5a48', {});
    hedge(add, x, z, .55 * s, '#7a9468', null);
  }
  // Golden braziers in front of the steps.
  for (const side of [-1, 1]) {
    const x = side * (tw / 2 + .2), z = far + .1;
    add(lathe([[.1, 0], [.06, .6], [.24, .74], [.3, .86], [.26, .9]], 12), '#c89a3a', { p: [x, 0, z] });
    animated.push({ kind: 'lantern', at: [x, 1.02, z], color: '#ffa040' });
  }
  // Marble fragments and an amphora in front.
  for (let i = 0; i < 10; i++) {
    const x = (rand() * 2 - 1) * (L.R - 1.4), z = near + rand() * .6;
    if (!L.open(x, z, .3) || Math.hypot(x / (L.R - .4), z / (L.R * .6 - .4)) > 1) continue;
    if (i % 3 === 0) add(lathe([[.05, 0], [.14, .12], [.16, .28], [.06, .42], [.07, .52]], 10), '#c86a3a', { p: [x, 0, z] });
    else add(cyl(.14, .14, .3, 10), '#e4ded2', { p: [x, .14, z], r: [Math.PI / 2, rand(), 0] });
  }
}

// Live pieces: waving banners, glowing lanterns and bobbing hedrons.
export function makeAnimated(scene, items, toon, shadows) {
  const live = [];
  for (const item of items) {
    if (item.kind === 'banner') {
      const [w, h] = item.size;
      const geo = new THREE.PlaneGeometry(w, h, 10, 4);
      geo.translate(w / 2, -h / 2, 0);
      const mat = new THREE.MeshToonMaterial({ color: item.color, gradientMap: toon, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...item.at);
      mesh.castShadow = shadows;
      scene.add(mesh);
      const base = geo.attributes.position.array.slice();
      live.push({ mesh, update(t) {
        const pos = geo.attributes.position.array;
        for (let i = 0; i < pos.length; i += 3) pos[i + 2] = base[i + 2] + Math.sin(t * 3 + base[i] * 4) * .12 * (base[i] / w);
        geo.attributes.position.needsUpdate = true;
        geo.computeVertexNormals();
      }, dispose() { geo.dispose(); mat.dispose(); } });
    } else if (item.kind === 'hedron') {
      const geo = new THREE.OctahedronGeometry(.55, 0);
      geo.scale(.7, 1.8, .7);
      const mat = new THREE.MeshToonMaterial({ color: item.color, gradientMap: toon });
      const mesh = new THREE.Mesh(geo, mat);
      const ringGeo = new THREE.TorusGeometry(.42, .03, 4, 4);
      ringGeo.rotateX(Math.PI / 2);
      const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: item.glow }));
      mesh.add(ring);
      mesh.scale.setScalar(item.size);
      mesh.position.set(...item.at);
      mesh.castShadow = shadows;
      scene.add(mesh);
      const phase = item.at[0], glow = new THREE.Color(item.glow);
      live.push({ mesh, update(t) {
        mesh.position.y = item.at[1] + Math.sin(t * .7 + phase) * .25;
        mesh.rotation.y = t * .25 + phase;
        ring.material.color.copy(glow).multiplyScalar(.75 + Math.sin(t * 2 + phase) * .25);
      }, dispose() { geo.dispose(); mat.dispose(); ringGeo.dispose(); ring.material.dispose(); } });
    } else if (item.kind === 'lantern') {
      const geo = new THREE.SphereGeometry(.16, 12, 10);
      const mat = new THREE.MeshBasicMaterial({ color: item.color, transparent: true });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(...item.at);
      scene.add(mesh);
      const cage = new THREE.Mesh(new THREE.ConeGeometry(.2, .18, 4), new THREE.MeshBasicMaterial({ color: '#1a1a22' }));
      cage.position.set(item.at[0], item.at[1] + .2, item.at[2]);
      scene.add(cage);
      const phase = item.at[0];
      live.push({ mesh, update(t) { mat.opacity = .8 + Math.sin(t * 6 + phase) * .1 + Math.sin(t * 13 + phase) * .06; },
        dispose() { scene.remove(cage); geo.dispose(); mat.dispose(); cage.geometry.dispose(); cage.material.dispose(); } });
    }
  }
  return live;
}
