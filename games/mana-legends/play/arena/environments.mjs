// Planar battlefields: three miniature dioramas, each with its own scenery,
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
