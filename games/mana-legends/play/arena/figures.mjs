// Low-poly figures for the battlefield (Mana Legends 2.7).
// Every creature is built from a few dozen plain low-poly shapes in the style of
// late-1990s console models: straight-edged silhouettes, flat-shaded clothes and
// armor, Gouraud-style color gradients, and faces painted on as a small texture
// instead of modeled. Each card has its own recipe (arena/recipes.mjs); a model
// is built once per card and star level, cached, and shared by every copy.
import * as THREE from '../vendor/three.mjs';
import { choreograph } from './choreography.mjs';
import { figureRecipe } from './recipes.mjs';
import { fieldAt, placePart, surfaceZ } from './sculpt.mjs';
import { thopter, poseThopter } from './thopter.mjs';
import { coat, hairCut, insignia } from './costumes.mjs';
import { beastFur, drakePlates, featherWing, fins, sail } from './wildlife.mjs';
import { boots, lock, loft, mantle, visage } from './facets.mjs';
import { flame, pyromancer, posePyromancer } from './pyromancer.mjs';
import { MODELS, SIGNATURES } from './signatures.mjs';

const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler();
const tmpP = new THREE.Vector3(), tmpS = new THREE.Vector3(), tmpC = new THREE.Color();
const V2 = (x, y) => new THREE.Vector2(x, y);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// ----- geometry kit -----
// Parts are collected per bone and merged into one indexed geometry per bone, so
// a figure costs one draw call per moving part (plus any glow). For figures
// (new Kit({ figure: true })) each shape also keeps its signed-distance
// description (sculpt.mjs), used to delete triangles buried inside another part
// of the same bone: like a hand-made low-poly model, a figure carries no hidden
// geometry. Faces (eyes, brows, mouths) are recorded as decals and painted onto
// the head by instantiate(). Scenery uses the same kit with smooth shapes and an
// ink outline.
export class Kit {
  constructor({ figure = false } = {}) { this.bones = new Map(); this.decals = []; this.figure = figure; }
  // Small details (faces, weapons, jewelry). Kept for the recipes' structure:
  // with { ink: false } they are also left out of the buried-triangle check.
  details(fn, { ink = true } = {}) { if (!ink) this.loose = (this.loose || 0) + 1; try { return fn(); } finally { if (!ink) this.loose--; } }
  bone(name, parent, pos = [0, 0, 0], rot = null) {
    this.bones.set(name, { name, parent, pos, rot, solid: [], thin: [], glow: [], parts: [] });
    return name;
  }
  has(name) { return this.bones.has(name); }
  add(bone, geometry, color, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], glow = false, thin = false, grade = .22, shine = 0 } = {}) {
    const geo = geometry;
    const entry = this.bones.get(bone);
    if (!entry) throw new Error('No bone ' + bone);
    const shape = geo.userData.sdf;
    if (this.figure && shape && !glow && !thin) {
      geo.userData.part = placePart(shape, { p, r, s });
      entry.parts.push(geo.userData.part);
    }
    if (!geo.attributes.normal) geo.computeVertexNormals();
    tmpE.set(r[0], r[1], r[2]);
    tmpQ.setFromEuler(tmpE);
    tmpM.compose(tmpP.set(p[0], p[1], p[2]), tmpQ, tmpS.set(...(typeof s === 'number' ? [s, s, s] : s)));
    geo.applyMatrix4(tmpM);
    const pos = geo.attributes.position.array;
    const count = geo.attributes.position.count;
    let low = Infinity, high = -Infinity;
    for (let i = 1; i < pos.length; i += 3) { if (pos[i] < low) low = pos[i]; if (pos[i] > high) high = pos[i]; }
    tmpC.set(color);
    const colors = new Float32Array(count * 3);
    // Vertex-color shading: each part runs from a darker base to a lighter top
    // (stronger on figures, like the era's Gouraud-painted models).
    const gr = this.figure ? grade * 1.7 : grade;
    for (let v = 0; v < count; v++) {
      const f = glow ? 1 : 1 - gr / 2 + gr * ((pos[v * 3 + 1] - low) / Math.max(1e-4, high - low));
      colors[v * 3] = tmpC.r * f; colors[v * 3 + 1] = tmpC.g * f; colors[v * 3 + 2] = tmpC.b * f;
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    if (shine) geo.setAttribute('shine', new THREE.Float32BufferAttribute(new Float32Array(count).fill(shine), 1));
    entry[glow ? 'glow' : thin || this.loose ? 'thin' : 'solid'].push(geo);
  }
  // outline: ink width for scenery (figures have none).
  blueprint(outline = 0) {
    return [...this.bones.values()].map(bone => {
      if (this.figure) cullBuried(bone.solid);
      const solid = merge(bone.solid), thin = merge(bone.thin);
      const ink = solid && outline ? hull(solid, outline) : null;
      const body = solid && thin ? merge([solid, thin]) : solid || thin;
      return { name: bone.name, parent: bone.parent, pos: bone.pos, rot: bone.rot, solid: body, outline: ink, glow: merge(bone.glow) };
    });
  }
}

// Drop the triangles of each part that lie wholly inside another part of the
// same bone. Plain union, no blending, so nothing visible is ever removed.
function cullBuried(list) {
  const parts = list.map(geo => geo.userData.part).filter(Boolean);
  if (parts.length < 2) return;
  for (const geo of list) {
    const own = geo.userData.part;
    const others = parts.filter(part => part !== own);
    const pos = geo.attributes.position;
    const inside = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) inside[i] = fieldAt(others, pos.getX(i), pos.getY(i), pos.getZ(i), .0005) < -.004 ? 1 : 0;
    const src = geo.index ? geo.index.array : null;
    const total = src ? src.length : pos.count;
    const keep = [];
    for (let t = 0; t < total; t += 3) {
      const a = src ? src[t] : t, b = src ? src[t + 1] : t + 1, c = src ? src[t + 2] : t + 2;
      if (!(inside[a] && inside[b] && inside[c])) keep.push(a, b, c);
    }
    geo.setIndex(keep);
  }
}

export function merge(list) {
  if (!list.length) return null;
  let total = 0, indexCount = 0;
  for (const g of list) { total += g.attributes.position.count; indexCount += g.index ? g.index.count : g.attributes.position.count; }
  const position = new Float32Array(total * 3), normal = new Float32Array(total * 3), color = new Float32Array(total * 3);
  const shine = list.some(g => g.attributes.shine) ? new Float32Array(total) : null;
  const index = new (total > 65535 ? Uint32Array : Uint16Array)(indexCount);
  let offset = 0, at = 0;
  for (const g of list) {
    position.set(g.attributes.position.array, offset * 3);
    normal.set(g.attributes.normal.array, offset * 3);
    color.set(g.attributes.color.array, offset * 3);
    if (shine && g.attributes.shine) shine.set(g.attributes.shine.array, offset);
    if (g.index) for (let i = 0; i < g.index.count; i++) index[at++] = g.index.array[i] + offset;
    else for (let i = 0; i < g.attributes.position.count; i++) index[at++] = i + offset;
    offset += g.attributes.position.count;
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(color, 3));
  if (shine) geo.setAttribute('shine', new THREE.BufferAttribute(shine, 1));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeBoundingSphere();
  return geo;
}

// Ink outline: the same surface pushed out along welded normals, drawn back-faces only.
function hull(geo, width) {
  const pos = geo.attributes.position.array, nor = geo.attributes.normal.array;
  const sums = new Map();
  const keyOf = i => Math.round(pos[i] * 2000) + ',' + Math.round(pos[i + 1] * 2000) + ',' + Math.round(pos[i + 2] * 2000);
  for (let i = 0; i < pos.length; i += 3) {
    const key = keyOf(i);
    const sum = sums.get(key) || [0, 0, 0];
    sum[0] += nor[i]; sum[1] += nor[i + 1]; sum[2] += nor[i + 2];
    sums.set(key, sum);
  }
  const out = new Float32Array(pos.length);
  for (let i = 0; i < pos.length; i += 3) {
    const n = sums.get(keyOf(i));
    const len = Math.hypot(n[0], n[1], n[2]) || 1;
    out[i] = pos[i] + n[0] / len * width; out[i + 1] = pos[i + 1] + n[1] / len * width; out[i + 2] = pos[i + 2] + n[2] / len * width;
  }
  const shell = new THREE.BufferGeometry();
  shell.setAttribute('position', new THREE.BufferAttribute(out, 3));
  shell.setIndex(geo.index);
  shell.computeBoundingSphere();
  return shell;
}

// Primitive helpers. The recipes ask for smooth shapes. While a figure is built
// (lowPoly) the helpers build them low-poly instead, with sides sized to the
// part: 4 to 7 around, so silhouettes break into straight edges and small parts
// stay a handful of triangles. Scenery keeps the smooth counts.
// Each helper's geometry also carries a signed-distance description of the same
// shape (userData.sdf), used to cull buried triangles and to find the face.
let lowPoly = false;
const withSdf = (geo, sdf) => { geo.userData.sdf = sdf; return geo; };
const sides = r => r > .1 ? 6 : r > .04 ? 5 : 4;
const sphere = (r, w = 16, h = 12) => withSdf(new THREE.SphereGeometry(r, ...(!lowPoly ? [w, h] : w >= 20 ? [7, 5] : r > .15 ? [6, 4] : r > .07 ? [5, 3] : [4, 3])), { kind: 'sphere', r });
const capsule = (r, len, cap = 4, rad = 10) => withSdf(new THREE.CapsuleGeometry(r, Math.max(.001, len), lowPoly ? 1 : cap, lowPoly ? (r > .06 ? 5 : 4) : rad), { kind: 'capsule', r, len: Math.max(.001, len) });
const cyl = (rt, rb, h, seg = 12, open = false, start = 0, len = Math.PI * 2) => {
  const geo = new THREE.CylinderGeometry(rt, rb, h, lowPoly ? Math.min(seg, sides(Math.max(rt, rb))) : seg, 1, open, start, len);
  if (open || len < Math.PI * 2 - .01) return geo;
  const round = Math.min(rt || rb, rb || rt, h / 2) * .18;
  return withSdf(geo, { kind: 'cyl', rt: Math.max(.0005, rt - round), rb: Math.max(.0005, rb - round), h: Math.max(.001, h - round * 2), round });
};
const cone = (r, h, seg = 12) => withSdf(new THREE.ConeGeometry(r, h, lowPoly ? Math.min(seg, r > .08 ? 5 : 4) : seg), { kind: 'cone', r, h });
const lathe = (points, seg = 16) => {
  const pts = points.map(([x, y]) => [Math.max(0, x), y]);
  const poly = [0, pts[0][1], ...pts.flat(), 0, pts[pts.length - 1][1]];
  return withSdf(new THREE.LatheGeometry(points.map(([x, y]) => V2(Math.max(0.0001, x), y)), lowPoly ? 6 : seg), { kind: 'lathe', poly });
};
const torus = (r, t, rs = 8, ts = 20, arc = Math.PI * 2) => {
  const geo = new THREE.TorusGeometry(r, t, lowPoly ? 3 : rs, lowPoly ? (r > .15 ? 6 : 5) : ts, arc);
  return arc < Math.PI * 2 - .01 ? geo : withSdf(geo, { kind: 'torus', r, t });
};
const box = (w, h, d) => withSdf(new THREE.BoxGeometry(w, h, d), { kind: 'box', w, h, d, round: Math.min(w, h, d) * .2 });
// Upper part of a sphere (hair, helmets, pauldrons) and a hood open at the front.
const dome = (r, frac = .5, w = 18, h = 10) => withSdf(new THREE.SphereGeometry(r, lowPoly ? 6 : w, lowPoly ? 2 : h, 0, Math.PI * 2, 0, Math.PI * frac), { kind: 'dome', r, cut: r * Math.cos(Math.PI * frac) });
const hood = r => new THREE.SphereGeometry(r, lowPoly ? 6 : 18, lowPoly ? 4 : 12, Math.PI / 2 + .9, Math.PI * 2 - 1.8, 0, Math.PI * .8);
const gem = r => withSdf(new THREE.OctahedronGeometry(r, 0), { kind: 'gem', r });
const rock = (r, d = 0) => withSdf(new THREE.IcosahedronGeometry(r, lowPoly ? 0 : d), { kind: 'sphere', r: r * .92 });
const flat = points => {
  const shape = new THREE.Shape(points.map(([x, y]) => V2(x, y)));
  return new THREE.ShapeGeometry(shape, lowPoly ? 2 : 6);
};
// A tube that tapers from r0 to r1 along a smooth curve (horns, tails, necks, tentacles).
function taper(points, r0, r1, seg = 12, rad = 8) {
  // On figures: two segments and four or three sides, so horns, tails and locks read as wedges.
  if (lowPoly) { seg = 2; rad = Math.max(r0, r1) > .03 ? 4 : 3; }
  const curve = new THREE.CatmullRomCurve3(points.map(p => V3(...p)));
  const frames = curve.computeFrenetFrames(seg, false);
  const position = [], index = [];
  for (let i = 0; i <= seg; i++) {
    const u = i / seg, c = curve.getPointAt(u), r = r0 + (r1 - r0) * u;
    const n = frames.normals[i], b = frames.binormals[i];
    for (let j = 0; j <= rad; j++) {
      const a = j / rad * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
      position.push(c.x + r * (cs * n.x + sn * b.x), c.y + r * (cs * n.y + sn * b.y), c.z + r * (cs * n.z + sn * b.z));
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rad; j++) {
    const a = i * (rad + 1) + j, b = a + rad + 1;
    index.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const tip = curve.getPointAt(1);
  const tipIndex = position.length / 3;
  position.push(tip.x, tip.y, tip.z);
  for (let j = 0; j < rad; j++) index.push(seg * (rad + 1) + j, tipIndex, seg * (rad + 1) + j + 1);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  // Its shape field uses a few round-cone segments along the same curve.
  const path = [], steps = Math.min(seg, 5);
  for (let i = 0; i <= steps; i++) { const c = curve.getPointAt(i / steps); path.push(c.x, c.y, c.z, Math.max(.0005, r0 + (r1 - r0) * i / steps)); }
  return withSdf(geo, { kind: 'tube', path });
}
export const prim = { dome, hood, sphere, capsule, cyl, cone, lathe, torus, box, gem, rock, flat, taper };

function shade(hex, f) {
  tmpC.set(hex);
  return '#' + tmpC.setRGB(Math.min(1, tmpC.r * f), Math.min(1, tmpC.g * f), Math.min(1, tmpC.b * f)).getHexString();
}
const GOLD = '#f0c95a', INK = '#1a1420', WHITE = '#fbf7ee', BOOT = '#4a3424';

// ----- faces -----
// The z of the face at (x, y) on a bone, from the parts added so far;
// falls back to a sphere of radius R when nothing is there.
function faceZ(k, bone, R, x, y) {
  const parts = k.bones.get(bone)?.parts || [];
  const hit = parts.length ? surfaceZ(parts, x, y, { from: R * 2.2, to: -R, blend: .0005 }) : null;
  return hit ?? R * Math.sqrt(Math.max(.05, 1 - (x / R) ** 2 - (y / R) ** 2));
}
// Faces are painted, not modeled: eyes, brows and mouths are recorded as decals
// and drawn into a small texture on the head (see paintFace).
function eyes(k, bone, R, c, { y = 0, spread = .36, size = 1, style = 'kind', color = c.eye || '#1d1a22', brow = c.brow || '#2a1d18' } = {}) {
  k.decals.push({ kind: 'eyes', bone, R, y, spread, size, style, color, brow, glow: c.glow || '#ffffff', skin: c.skin });
}

function mouth(k, bone, R, c, { y = -R * .38, grin = false, fangs = false } = {}) {
  k.decals.push({ kind: 'mouth', bone, R, y, grin, fangs, skin: c.skin });
}

// ----- weapons and held items (blade along +z when the arm hangs) -----
function held(k, bone, kind, c, at, side = 1) {
  return k.details(() => {
  const [hx, hy, hz] = at;
  const steel = '#dfe4e8', grip = '#4a3020';
  const metal = c.trim;
  switch (kind) {
    case 'sword': case 'sabre': case 'rapier': {
      const len = kind === 'rapier' ? .7 : .6, w = kind === 'rapier' ? .035 : .085;
      k.add(bone, capsule(.03, .09, 2, 6), grip, { p: [hx, hy, hz - .02], r: [Math.PI / 2, 0, 0] });
      k.add(bone, kind === 'rapier' ? torus(.08, .018, 5, 12, Math.PI) : box(.24, .05, .06), metal, { p: [hx, hy, hz + .06], r: kind === 'rapier' ? [0, Math.PI / 2, 0] : [0, 0, 0] });
      k.add(bone, box(w, .03, len), steel, { p: [hx, hy, hz + .08 + len / 2], r: kind === 'sabre' ? [.12, 0, 0] : [0, 0, 0] });
      k.add(bone, box(w * .3, .034, len * .85), shade(steel, .8), { p: [hx, hy, hz + .08 + len * .45] });
      k.add(bone, cone(w * .6, .12, 4), steel, { p: [hx, hy, hz + .08 + len + .055], r: [Math.PI / 2, 0, Math.PI / 4], s: [1, 1, .45] });
      k.add(bone, sphere(.04, 8, 6), metal, { p: [hx, hy, hz - .09] });
      break;
    }
    case 'greatsword':
      k.add(bone, capsule(.032, .16, 2, 6), grip, { p: [hx, hy, hz - .04], r: [Math.PI / 2, 0, 0] });
      k.add(bone, box(.32, .06, .07), metal, { p: [hx, hy, hz + .07] });
      k.add(bone, box(.12, .035, .86), steel, { p: [hx, hy, hz + .52] });
      k.add(bone, box(.04, .04, .76), shade(metal, 1.1), { p: [hx, hy, hz + .5] });
      k.add(bone, cone(.085, .16, 4), steel, { p: [hx, hy, hz + 1.02], r: [Math.PI / 2, 0, Math.PI / 4], s: [1, 1, .4] });
      break;
    case 'spear': case 'lance':
      k.add(bone, cyl(.03, .034, kind === 'lance' ? 1.35 : 1.15, 8), kind === 'lance' ? '#3a2020' : '#7a5232', { p: [hx, hy, hz + .2], r: [Math.PI / 2, 0, 0] });
      k.add(bone, cone(.075, .28, 6), kind === 'lance' ? c.glow : steel, { p: [hx, hy, hz + (kind === 'lance' ? .98 : .88)], r: [Math.PI / 2, 0, 0], glow: kind === 'lance' });
      k.add(bone, torus(.035, .012, 5, 10), metal, { p: [hx, hy, hz + (kind === 'lance' ? .84 : .74)] });
      if (kind === 'lance') k.add(bone, cone(.09, .22, 10), metal, { p: [hx, hy, hz + .1], r: [-Math.PI / 2, 0, 0] });
      break;
    case 'axe':
      k.add(bone, cyl(.03, .034, .6, 8), '#7a5232', { p: [hx, hy, hz + .18], r: [Math.PI / 2, 0, 0] });
      k.add(bone, lathe([[0, -.17], [.13, -.13], [.16, 0], [.13, .13], [0, .17]], 12), steel, { p: [hx, hy + .08, hz + .42], s: [.28, 1, 1] });
      k.add(bone, sphere(.03, 8, 6), metal, { p: [hx, hy, hz + .44] });
      break;
    case 'dagger':
      k.add(bone, capsule(.02, .05, 2, 6), grip, { p: [hx, hy, hz], r: [Math.PI / 2, 0, 0] });
      k.add(bone, box(.12, .035, .04), metal, { p: [hx, hy, hz + .05] });
      k.add(bone, cone(.05, .3, 4), steel, { p: [hx, hy, hz + .21], r: [Math.PI / 2, 0, Math.PI / 4], s: [1, 1, .4] });
      break;
    case 'staff': {
      k.add(bone, cyl(.022, .028, 1.12, 8), '#7a5232', { p: [hx, hy + .2, hz] });
      const top = [hx, hy + .78, hz];
      const style = k.staffTop || 'orb';
      if (style === 'leaf') { for (let i = 0; i < 4; i++) k.add(bone, sphere(.06, 8, 6), '#6aa84a', { p: [top[0] + Math.cos(i * 1.6) * .05, top[1] + .02 + (i % 2) * .04, top[2] + Math.sin(i * 1.6) * .05], s: [.6, 1.3, .5], r: [0, i, .4] }); k.add(bone, sphere(.04, 8, 6), c.glow, { p: top, glow: true }); }
      else if (style === 'sun') { k.add(bone, torus(.08, .014, 6, 16), GOLD, { p: top, r: [0, 0, 0] }); k.add(bone, sphere(.045, 10, 8), c.glow, { p: top, glow: true }); }
      else if (style === 'crystal') { k.add(bone, gem(.07), c.glow, { p: [top[0], top[1] + .04, top[2]], s: [.7, 1.4, .7], glow: true }); k.add(bone, torus(.06, .012, 5, 12), c.trim, { p: top, r: [Math.PI / 2, 0, 0] }); }
      else if (style === 'storm') { k.add(bone, sphere(.07, 12, 10), c.glow, { p: top, glow: true }); k.add(bone, torus(.1, .01, 4, 14), '#e8f6ff', { p: top, r: [1.2, .3, 0], glow: true }); }
      else { k.add(bone, torus(.07, .016, 6, 14), c.trim, { p: top, r: [Math.PI / 2, 0, 0] }); k.add(bone, sphere(.05, 10, 8), c.glow, { p: top, glow: true }); }
      break;
    }
    case 'crossbow': {
      // A small ballista held level: stock forward, bow arms across the front,
      // a string, and a loaded bolt whose head glows.
      const wood = '#7a5232';
      k.add(bone, box(.07, .07, .5), wood, { p: [hx, hy, hz + .18] });
      k.add(bone, box(.03, .03, .46), metal, { p: [hx, hy + .045, hz + .2] });
      for (const sx of [-1, 1]) {
        k.add(bone, box(.26, .04, .045), metal, { p: [hx + sx * .14, hy + .02, hz + .38], r: [0, sx * .32, 0] });
        k.add(bone, sphere(.025, 6, 5), c.glow, { p: [hx + sx * .26, hy + .02, hz + .32], glow: true });
      }
      k.add(bone, box(.5, .008, .008), '#e8e0c8', { p: [hx, hy + .02, hz + .3], thin: true });
      k.add(bone, box(.018, .018, .4), '#c9a35a', { p: [hx, hy + .07, hz + .3] });
      k.add(bone, cone(.03, .08, 4), c.glow, { p: [hx, hy + .07, hz + .53], r: [Math.PI / 2, 0, Math.PI / 4], glow: true });
      k.add(bone, box(.05, .12, .05), wood, { p: [hx, hy - .07, hz + .02] });
      break;
    }
    case 'claws':
      for (const x of [-.035, 0, .035]) k.add(bone, cone(.018, .13, 5), '#efe6d2', { p: [hx + x, hy - .02, hz + .07], r: [Math.PI / 2 + .3, 0, 0] });
      break;
    case 'flame':
      flame(k,k.bone(side<0?'sparkL':'sparkR',bone,[hx,hy+.018,hz+.066]),0);
      break;
    case 'lighthand':
      k.add(bone, torus(.08, .012, 5, 18), c.glow, { p: [hx, hy + .06, hz + .06], r: [0, 0, 0], glow: true });
      k.add(bone, sphere(.04, 10, 8), WHITE, { p: [hx, hy + .06, hz + .06], glow: true });
      break;
    case 'aether':
      k.add(bone, torus(.085, .01, 4, 16), c.glow, { p: [hx, hy + .04, hz + .05], r: [1.2, .4, 0], glow: true });
      k.add(bone, torus(.06, .01, 4, 14), '#e8f6ff', { p: [hx, hy + .04, hz + .05], r: [.3, 1.1, 0], glow: true });
      break;
    case 'chalice':
      k.add(bone, lathe([[0, 0], [.05, 0], [.015, .03], [.015, .08], [.07, .12], [.085, .2], [.07, .2], [0, .14]], 14), GOLD, { p: [hx, hy - .02, hz + .06] });
      k.add(bone, sphere(.06, 10, 6), c.glow, { p: [hx, hy + .17, hz + .06], s: [1, .3, 1], glow: true });
      break;
    case 'shield': {
      const style = k.shieldStyle || 'round';
      const g = style === 'kite' ? lathe([[0, -.26], [.13, -.12], [.17, .08], [.15, .18], [0, .2]], 14) : cyl(.21, .21, .04, 16);
      k.add(bone, g, c.main, { p: [hx + side * .05, hy + .06, hz + .1], r: style === 'kite' ? [0, 0, 0] : [Math.PI / 2, 0, 0], s: style === 'kite' ? [1, 1, .18] : [1, 1, 1] });
      k.add(bone, style === 'kite' ? lathe([[0, -.2], [.09, -.09], [.12, .06], [.1, .14], [0, .15]], 14) : cyl(.15, .15, .045, 16), c.second, { p: [hx + side * .05, hy + .06, hz + .125], r: style === 'kite' ? [0, 0, 0] : [Math.PI / 2, 0, 0], s: style === 'kite' ? [1, 1, .2] : [1, 1, 1] });
      k.add(bone, sphere(.045, 10, 8), k.crest || c.trim, { p: [hx + side * .05, hy + .08, hz + .15] });
      if (style !== 'kite') k.add(bone, torus(.205, .018, 6, 24), c.trim, { p: [hx + side * .05, hy + .06, hz + .1] });
      break;
    }
    case 'mirror':
      k.add(bone, cyl(.13, .13, .025, 18), '#dfe9f2', { p: [hx, hy + .08, hz + .1], r: [Math.PI / 2, 0, 0] });
      k.add(bone, cyl(.1, .1, .028, 18), c.glow, { p: [hx, hy + .08, hz + .105], r: [Math.PI / 2, 0, 0], glow: true });
      k.add(bone, torus(.13, .016, 6, 20), c.trim, { p: [hx, hy + .08, hz + .1] });
      break;
  }
  });
}

// ----- wings -----
// Flapping bone plus a fixed child that lays the wing out flat (birds, dragons).
function wingBone(k, parent, name, pos, rotX) {
  k.bone(name, parent, pos);
  return rotX ? k.bone(name + '_o', name, [0, 0, 0], [rotX, 0, 0]) : name;
}
const FLAT = Math.PI / 2 - .75;
// ----- bipeds -----
// Heroic miniature proportions: a big readable head, a broad chest, chunky
// forearms, mitt hands and heavy boots, so a figure reads at a glance from the
// tabletop camera.
const BUILDS = {
  normal: { leg: .3, hip: .1, tor: .35, rad: .19, head: .2, arm: .31, limb: .058 },
  slim: { leg: .31, hip: .09, tor: .34, rad: .16, head: .195, arm: .31, limb: .05 },
  tall: { leg: .38, hip: .1, tor: .39, rad: .18, head: .195, arm: .35, limb: .056 },
  fat: { leg: .25, hip: .13, tor: .36, rad: .27, head: .2, arm: .3, limb: .068 },
  goblin: { leg: .22, hip: .085, tor: .26, rad: .155, head: .23, arm: .27, limb: .05 },
  child: { leg: .24, hip: .08, tor: .26, rad: .14, head: .21, arm: .25, limb: .046 },
  imp: { leg: .23, hip: .085, tor: .27, rad: .16, head: .22, arm: .27, limb: .05 },
  // Ouphes (Kitchen Finks): short legs, a small body and long dangling arms.
  ouphe: { leg: .2, hip: .08, tor: .25, rad: .15, head: .21, arm: .4, limb: .045 },
};

function head(k, bone, spec, R) {
  const c = spec.colors;
  const kind = spec.head || 'human';
  const skin = c.skin;
  if (kind === 'helm') {
    k.add(bone, lathe([[0, -R * .9], [R * .95, -R * .7], [R * 1.02, 0], [R * .95, R * .6], [R * .55, R * .95], [0, R * 1.02]], 18), c.main, { p: [0, 0, 0] });
    k.add(bone, box(R * 1.2, R * .16, R * .2), INK, { p: [0, R * .05, R * .88] });
    k.add(bone, box(R * .9, R * .07, R * .1), c.glow, { p: [0, R * .05, R * .96], glow: true });
    k.add(bone, box(R * .12, R * .9, R * .3), c.trim, { p: [0, R * .6, R * .5], r: [.5, 0, 0] });
    return;
  }
  if (kind === 'eye') {
    // A construct's small dome head with one glowing eye, sunk low between the shoulders.
    k.add(bone, dome(R * .95, .55), c.main, { p: [0, -R * .25, 0], shine: .8 });
    k.add(bone, cyl(R * .95, R * .9, R * .3, 8), c.second, { p: [0, -R * .4, 0] });
    k.add(bone, cyl(R * .3, R * .34, R * .2, 6), c.second, { p: [0, -R * .05, R * .82], r: [Math.PI / 2, 0, 0] });
    k.add(bone, sphere(R * .22), c.glow, { p: [0, -R * .05, R * .92], glow: true });
    k.add(bone, box(R * .14, R * .5, R * .9), c.trim, { p: [0, R * .55, -R * .05], shine: .7 });
    return;
  }
  if (kind === 'praetor') {
    // Smooth, eyeless porcelain head that sweeps up into a crest.
    k.add(bone, sphere(R, 18, 14), skin, { s: [.82, 1.08, .92] });
    k.add(bone, taper([[0, R * .5, -R * .1], [0, R * 1.3, -R * .5], [0, R * 1.9, -R * 1.2]], R * .38, R * .04, 12, 10), skin, {});
    for (const side of [-1, 1]) k.add(bone, taper([[side * R * .5, R * .4, 0], [side * R * 1.1, R * 1.1, -R * .4], [side * R * 1.3, R * 1.7, -R * .9]], R * .14, R * .02, 10, 7), c.second, {});
    k.add(bone, box(R * .9, R * .08, R * .1), c.glow, { p: [0, R * .12, R * .82], glow: true });
    k.add(bone, sphere(R * .5, 12, 8), c.second, { p: [0, -R * .45, R * .35], s: [1, .6, .9] });
    return;
  }
  // Skull shape per head type.
  const shapes = { human: [1, 1.04, .96], elf: [.97, 1.06, .95], goblin: [1.18, .92, 1], vampire: [.95, 1.08, .95], zombie: [1.02, 1.02, .98], lizard: [.9, .9, 1.05], cat: [1.05, .98, 1], devil: [1.02, 1, 1], angel: [.92, 1.08, .96] };
  const painted = ['human','vampire','elf'].includes(kind);
  if (painted) visage(k, bone, skin, R);
  else k.add(bone, sphere(R, 20, 16), skin, { s: shapes[kind] || shapes.human, grade: .14 });
  if (kind === 'lizard') {
    k.add(bone, sphere(R * .6, 14, 10), skin, { p: [0, -R * .25, R * .7], s: [.9, .7, 1.3] });
    k.add(bone, sphere(R * .5, 12, 8), shade(skin, 1.25), { p: [0, -R * .42, R * .78], s: [.8, .4, 1.1] });
    for (let i = 0; i < 4; i++) k.add(bone, cone(R * .1, R * .3, 6), c.trim, { p: [0, R * (.95 - i * .1), -R * (.1 + i * .3)], r: [-.6 - i * .2, 0, 0] });
    for (const side of [-1, 1]) k.add(bone, sphere(R * .26, 10, 8), skin, { p: [side * R * .42, R * .28, R * .62], blend: .03 });
    eyes(k, bone, R, c, { y: R * .3, spread: .42, z: R * .86, size: 1.05, style: spec.eyes, color: '#f0c020', brow: shade(skin, .5) });
    mouth(k, bone, R, c, { y: -R * .46, grin: true });
    return;
  }
  if (kind === 'cat') {
    k.add(bone, sphere(R * .48, 14, 10), '#f6e8c8', { p: [0, -R * .3, R * .72], s: [1.15, .75, .75] });
    k.add(bone, sphere(R * .12, 8, 6), '#7a4436', { p: [0, -R * .16, R * 1.02], s: [1.2, .7, .7] });
    for (const side of [-1, 1]) {
      k.add(bone, cone(R * .3, R * .5, 4), skin, { p: [side * R * .6, R * .85, -R * .05], r: [0, 0, side * -.35], s: [1, 1, .55] });
      k.add(bone, cone(R * .17, R * .3, 4), '#e8b8a0', { p: [side * R * .6, R * .82, R * .06], r: [0, 0, side * -.35], s: [1, 1, .4] });
    }
    eyes(k, bone, R, { ...c, eye: '#3a7a2a' }, { y: R * .12, spread: .34, style: spec.eyes });
    return headHair(k, bone, spec, R);
  }
  // Face planes: a jaw and cheeks under the skull and a brow ridge over the
  // eyes, so a face reads as a face (with shadow under the brow and along the
  // jaw) instead of an egg.
  const jaw = { goblin: [1.14, .78, .95], zombie: [.98, .82, .9], devil: [.96, .8, .9], vampire: [.86, .84, .86], elf: [.86, .78, .86] }[kind] || [.92, .76, .86];
  // A low-poly jaw gives the head its chin; brows, nose and mouth are painted.
  k.add(bone, sphere(R * .8), skin, { p: [0, -R * .26, R * .12], s: jaw, grade: .1 });
  // Nose: a bridge and a rounded tip (a big hooked one for goblins).
  if (kind === 'goblin') {
    k.add(bone, sphere(R * .22, 10, 8), shade(skin, .92), { p: [0, -R * .08, R * .98], s: [1, .85, 1.5] });
  } else if (kind === 'angel') {
    // A porcelain mask: a fine ridge for a nose.
    k.add(bone, sphere(R * .09, 10, 8), skin, { p: [0, -R * .02, R * .9], s: [.7, 1.7, .8], blend: .025 });
  } else if (kind === 'never') {
    k.add(bone, sphere(R * .11, 10, 8), shade(skin, .97), { p: [0, R * .02, R * .9], s: [.8, 1.5, .9], blend: .025 });
    k.add(bone, sphere(R * .125, 10, 8), shade(skin, .97), { p: [0, -R * .13, R * .97], s: [1.1, .9, .95], blend: .025 });
  }
  const ears = spec.ears || (kind === 'vampire' || kind === 'devil' ? 'small' : kind === 'angel' ? 'hidden' : 'none');
  for (const side of [-1, 1]) {
    if (ears === 'goblin') {
      k.add(bone, cone(R * .22, R * 1.05, 8), skin, { p: [side * R * 1.15, R * .12, -R * .05], r: [0, 0, side * -1.32], s: [1, 1, .45] });
      k.add(bone, cone(R * .12, R * .7, 8), '#c87a6a', { p: [side * R * 1.15, R * .12, R * .02], r: [0, 0, side * -1.32], s: [1, 1, .3] });
    } else if (ears === 'elf') {
      k.add(bone, cone(R * .12, R * .6, 8), skin, { p: [side * R * .98, R * .25, -R * .1], r: [-.3, 0, side * -1.0], s: [1, 1, .5] });
    } else if (ears === 'small') {
      k.add(bone, cone(R * .1, R * .32, 6), skin, { p: [side * R * .95, R * .12, -R * .05], r: [0, 0, side * -1.1], s: [1, 1, .5] });
    } else if (kind !== 'zombie' && ears !== 'hidden') {
      k.add(bone, sphere(R * .14, 8, 6), skin, { p: [side * R * .98, R * .02, 0], s: [.5, 1, .8] });
    }
  }
  if (kind === 'zombie') {
    k.add(bone, sphere(R * .55, 12, 8), shade(skin, .85), { p: [0, -R * .55, R * .25], s: [1.1, .55, 1] });
    k.add(bone, box(R * .5, R * .04, R * .04), '#3a2a30', { p: [-R * .25, R * .55, R * .75], r: [0, -.4, .4] });
  }
  if (kind === 'devil') {
    for (const side of [-1, 1]) k.add(bone, taper([[side * R * .45, R * .7, 0], [side * R * .9, R * 1.2, -R * .1], [side * R * .8, R * 1.65, -R * .35]], R * .17, R * .02, 10, 8), '#e8d8b8', {});
  }
  if (spec.horns === 'nubs') for (const side of [-1, 1]) k.add(bone, cone(R * .12, R * .35, 8), c.trim, { p: [side * R * .45, R * .85, -R * .2], r: [-.5, 0, side * -.3] });
  if (spec.warpaint) for (const side of [-1, 1]) k.add(bone, box(R * .35, R * .07, R * .05), '#b8321e', { p: [side * R * .4, -R * .12, R * .84], r: [0, side * .4, side * .2] });
  const brow = spec.hairColor && !['none', 'flame'].includes(spec.hair) ? shade(spec.hairColor, .75) : shade(skin, .45);
  eyes(k, bone, R, c, { y: R * .06, spread: kind === 'goblin' ? .4 : .36, size: kind === 'goblin' ? 1.18 : 1.12, style: spec.eyes, brow });
  mouth(k, bone, R, c, { grin: spec.grin, fangs: spec.fangs });
  if (spec.beard === 'goatee') k.add(bone, cone(R * .16, R * .35, 8), spec.hairColor || INK, { p: [0, -R * .78, R * .7], r: [Math.PI + .3, 0, 0] });
  if (spec.beard === 'full') k.add(bone, sphere(R * .62, 14, 10), spec.hairColor || INK, { p: [0, -R * .55, R * .48], s: [1.05, .9, .6] });
  return headHair(k, bone, spec, R);
}

function headHair(k, bone, spec, R) {
  const c = spec.colors;
  hairCut(k, bone, spec, R);
  switch (spec.helm) {
    case 'morion':
      k.add(bone, dome(R * 1.1, .5), c.trim, { p: [0, R * .2, 0], s: [1, .85, 1.05] });
      k.add(bone, torus(R * 1.1, R * .1, 6, 22), c.trim, { p: [0, R * .35, 0], r: [Math.PI / 2, 0, 0], s: [1, 1.25, 1] });
      k.add(bone, box(R * .14, R * .4, R * 1.6), shade(c.trim, 1.1), { p: [0, R * 1.05, 0] });
      break;
    case 'greathelm':
      k.add(bone, cyl(R * 1.08, R * 1.1, R * 1.7, 16), c.main, { p: [0, R * .15, 0] });
      k.add(bone, box(R * 1.3, R * .14, R * .2), INK, { p: [0, R * .12, R * 1.0] });
      break;
    case 'leafhood':
      k.add(bone, hood(R * 1.16), c.main, { p: [0, R * .08, -R * .04] });
      for (let i = 0; i < 5; i++) k.add(bone, sphere(R * .22, 8, 6), i % 2 ? '#8ac05a' : '#5a9a3a', { p: [(i - 2) * R * .38, R * 1.12 - Math.abs(i - 2) * R * .14, -R * .1], s: [.6, 1.3, .4], r: [0, 0, (i - 2) * .5] });
      k.add(bone, cone(R * .5, R * .8, 10), c.main, { p: [0, R * .2, -R * 1.1], r: [-1.9, 0, 0] });
      break;
    case 'mitre':
      k.add(bone, lathe([[R * .8, 0], [R * .85, R * .5], [R * .5, R * 1.3], [0, R * 1.6]], 14), c.main, { p: [0, R * .55, -R * .05], s: [1, 1, .7] });
      k.add(bone, box(R * .12, R * 1.2, R * .1), GOLD, { p: [0, R * 1.1, R * .5] });
      break;
    case 'circlet':
      k.add(bone, torus(R * 1.0, R * .06, 6, 22), c.trim, { p: [0, R * .45, 0], r: [Math.PI / 2 - .15, 0, 0] });
      k.add(bone, gem(R * .14), c.glow, { p: [0, R * .5, R * .98], glow: true });
      break;
    case 'wingedhelm':
      k.add(bone, dome(R * 1.1, .5), c.trim, { p: [0, R * .39, 0], s: [1, .81, 1.05] });
      for (const side of [-1, 1]) for (let i = 0; i < 3; i++) k.add(bone, sphere(R * .2, 8, 6), WHITE, { p: [side * R * (1.0 + i * .12), R * (.6 + i * .18), -R * (.1 + i * .12)], s: [.4, 1.4, .3], r: [0, 0, side * -.7] });
      break;
    case 'plumed':
      k.add(bone, dome(R * 1.12, .52), c.main, { p: [0, R * .36, 0], s: [1, .84, 1.05] });
      for (const side of [-1, 1]) k.add(bone, sphere(R * .35, 10, 8), c.main, { p: [side * R * .92, -R * .2, -R * .05], s: [.4, 1, .9] });
      k.add(bone, box(R * .12, R * .5, R * .12), c.trim, { p: [0, R * .25, R * 1.02] });
      for (let i = 0; i < 5; i++) k.add(bone, sphere(R * .24, 8, 6), i % 2 ? shade(c.second, 1.2) : c.second, { p: [0, R * (1.2 - i * .05), -R * (.2 + i * .3)], s: [.5, 1, 1.3] });
      break;
    case 'hood':
      k.add(bone, hood(R * 1.16), c.main, { p: [0, R * .08, -R * .04] });
      break;
    case 'angel': {
      const plate = c.plates || WHITE;
      k.add(bone, dome(R * 1.1, .42), plate, { p: [0, R * .06, -R * .12], r: [-.62, 0, 0], shine: .6 });
      k.add(bone, sphere(R * 1.02, 16, 12), plate, { p: [0, R * .05, -R * .3], shine: .6 });
      k.add(bone, taper([[0, R * .7, R * .3], [0, R * 1.15, -R * .2], [0, R * 1.0, -R * .95], [0, R * .5, -R * 1.25]], R * .2, R * .05, 14, 10), plate, { blend: .04, shine: .6 });
      k.details(() => {
        k.add(bone, torus(R * 1.03, R * .045, 6, 28, Math.PI * 1.15), c.trim, { p: [0, R * .12, -R * .1], r: [-.95, 0, -Math.PI * .075], shine: 1 });
        for (const side of [-1, 1]) {
          k.add(bone, taper([[side * R * .55, R * .62, -R * .05], [side * R * 1.15, R * 1.05, -R * .3], [side * R * 1.25, R * 1.7, -R * .75], [side * R * .95, R * 2.25, -R * 1.2]], R * .2, R * .02, 16, 10), INK, { shine: .8 });
          k.add(bone, taper([[side * R * .85, R * .25, -R * .35], [side * R * 1.35, R * .45, -R * .9], [side * R * 1.5, R * .9, -R * 1.45]], R * .12, R * .015, 12, 8), INK, { shine: .8 });
        }
        k.add(bone, gem(R * .13), c.glow, { p: [0, R * .62, R * .78], glow: true });
      });
      break;
    }
  }
  if (spec.halo) k.add(bone, torus(R * .7, R * .07, 6, 24), '#ffe7a0', { p: [0, R * 1.5, -R * .2], r: [Math.PI / 2 - .2, 0, 0], glow: true });
}

function biped(k, spec) {
  const c = spec.colors, B = BUILDS[spec.build] || BUILDS.normal;
  const plate = spec.outfit === 'plate', robe = spec.outfit === 'robe', porcelain = spec.outfit === 'porcelain', bare = spec.outfit === 'none';
  const lower = spec.lower || (robe ? 'robe' : 'legs');
  const armor = porcelain ? c.plates || c.main : plate ? c.main : null;
  const pants = plate ? shade(c.main, .82) : c.second;
  const L = B.leg, T = B.tor, rad = B.rad, limb = B.limb;
  k.bone('root', null);
  const hipY = lower === 'wisp' ? L + .12 : L;
  k.bone('body', 'root', [0, hipY, 0]);
  // Hips: a rounded pelvis the legs and torso grow out of.
  k.add('body', sphere(rad * .92, 16, 10), lower === 'robe' ? c.main : pants, { p: [0, .01, 0], s: [1.02, .62, .82], blend: .04 });
  if (lower === 'legs') {
    for (const side of [-1, 1]) {
      const leg = k.bone(side < 0 ? 'legL' : 'legR', 'body', [side * B.hip, -.01, 0]);
      const leather = spec.boots || (plate ? shade(c.main, .5) : BOOT);
      boots(k, leg, L - .01, limb, pants, leather, plate ? c.trim : spec.boots ? shade(spec.boots, .8) : '#995231', plate ? c.main : null);
    }
  } else if (lower === 'robe') {
    for (const side of [-1, 1]) k.add('body', sphere(limb * 1.5, 10, 8), BOOT, { p: [side * B.hip * .9, -L + .03, rad * .95], s: [1, .6, 1.3] });
  } else if (lower === 'wisp') {
    k.add('body', taper([[0, 0, 0], [0, -L * .5, -.06], [.06, -L * .95, -.16]], rad * .9, .02, 12, 12), c.main, {});
  }
  // Torso: belly, a broad chest and round shoulders.
  k.bone('torso', 'body', [0, .02, 0]);
  // Neck.
  k.add('torso', cyl(rad * .45, rad * .51, T * .38, 10), spec.head === 'helm' ? c.second : c.skin, { p: [0, T * 1.035, 0] });
  if (porcelain) for (let i = 0; i < 3; i++) k.add('torso', torus(rad * .9, .012, 5, 20, Math.PI), c.second, { p: [0, T * (.25 + i * .14), 0], r: [Math.PI / 2, 0, Math.PI], s: [1, .82, 1] });
  if (spec.outfit === 'rags') for (let i = 0; i < 6; i++) k.add('torso', cone(rad * .25, .14, 5), shade(c.main, .85), { p: [Math.cos(i * 1.05) * rad * .85, -.02, Math.sin(i * 1.05) * rad * .7], r: [Math.PI, 0, 0] });
  if (!bare && !porcelain) {
    k.add('torso', torus(rad * .9, .03, 6, 20), shade(c.second, .7), { p: [0, T * .08, 0], r: [Math.PI / 2, 0, 0], s: [1, .84, 1] });
    k.add('torso', box(.07, .055, .03), c.trim, { p: [0, T * .08, rad * .78], detail: true, shine: 1 });
  }
  if (spec.jewelry) k.details(() => { k.add('torso', torus(rad * .7, .025, 6, 18, Math.PI), GOLD, { p: [0, T * .7, rad * .55], r: [.25, 0, Math.PI] }); k.add('torso', gem(.05), c.glow, { p: [0, T * .45, rad * .95], glow: true }); });
  if (spec.collar) k.add('torso', lathe([[rad * .6, 0], [rad * 1.1, .1], [rad * 1.4, .28]], 16), spec.cape || c.second, { p: [0, T * .88, -.03], s: [1, 1, .7], thin: true });
  if (spec.scarf) k.add('torso', torus(rad * .55, .045, 6, 16), spec.scarf, { p: [0, T * .95, 0], r: [Math.PI / 2, 0, 0] });
  if (spec.backpack) {
    k.add('torso', capsule(rad * .7, rad * .6, 4, 10), '#8a5a34', { p: [0, T * .55, -rad * 1.05], s: [1, 1, .65] });
    k.add('torso', cyl(.05, .05, rad * 1.8, 10), '#c84a2a', { p: [0, T * 1.05, -rad * 1.0], r: [0, 0, Math.PI / 2] });
    k.add('torso', cyl(.014, .014, .5, 6), '#7a5232', { p: [rad * .4, T * 1.1, -rad * 1.05], r: [.2, 0, -.3] });
  }
  if (spec.cape) {
    k.bone('cape', 'torso', [0, T * .95, -rad * .55]);
    mantle(k, 'cape', rad * 1.45, T + L * .8, spec.cape, c.trim, c.second, -.14);
  }
  // Head.
  const R = B.head;
  k.bone('head', 'torso', [0, T + R * .82, .01]);
  head(k, 'head', spec, R);
  coat(k, spec, B);
  // Arms: shoulder, upper arm, a chunkier forearm and a mitt hand.
  const sx = rad * 1.08;
  for (const side of [-1, 1]) {
    const arm = k.bone(side < 0 ? 'armL' : 'armR', 'torso', [side * sx, T * .84, 0]);
    const sleeve = robe ? c.main : bare ? c.skin : armor ? shade(armor, .95) : c.main;
    const hand = spec.weapon === 'claws' || bare ? c.skin : plate ? c.trim : spec.gloves || c.skin;
    k.add(arm, taper([[0, 0, 0], [0, -B.arm * .45, -.005], [0, -B.arm * .82, .012]], limb * 1.2, limb * (robe ? 1.35 : 1.12), 8, 10), sleeve, { blend: .03 });
    if (plate) {
      k.add(arm, dome(limb * 2.2, .5, 14, 8), c.main, { p: [side * .012, .005, 0], s: [1.08, .82, 1.05], shine: 1 });
      k.add(arm, torus(limb * 1.9, limb * .3, 6, 16), c.trim, { p: [side * .012, -.01, 0], r: [Math.PI / 2, 0, 0], shine: 1 });
      k.add(arm, cyl(limb * 1.25, limb * 1.35, B.arm * .3, 10), c.main, { p: [0, -B.arm * .7, .01], shine: 1 });
    }
    if (robe) k.add(arm, cyl(limb * 1.45, limb * 2.0, .085, 12), c.trim, { p: [0, -B.arm * .8, .01] });
    k.add(arm, sphere(limb * 1.3, 12, 10), hand, { p: [0, -B.arm, .018], s: [1, 1.08, 1.02], blend: .02 });
    k.add(arm, sphere(limb * .55, 8, 6), hand, { p: [-side * limb * .95, -B.arm + limb * .45, limb * .55], s: [.9, 1.2, .9], blend: .015 });
    const kind = side > 0 ? spec.weapon : spec.offhand;
    if (kind && kind !== 'none') { k.staffTop = spec.staffTop; k.shieldStyle = spec.shield; k.crest = spec.crest; held(k, arm, kind, c, [0, -B.arm, .03], side); }
  }
  insignia(k,spec,B);
  // Wings, tails and horns.
  if (spec.wings) wingsOn(k, 'torso', spec, [0, T * .78, -rad * .7], spec.wings === 'four' ? 1.2 : 1);
  if (spec.tail) tailOn(k, 'body', spec, [0, -.02, -rad * .7]);
  SIGNATURES[spec.id]?.(k, spec, { prim, B, T, rad, R });
  upgrades(k, spec, { headBone: 'head', R, torso: 'torso', T, rad });
  return { height: hipY + T + R * 2.3, headY: hipY + T + R };
}

function wingsOn(k, parent, spec, at, span = 1) {
  const color = spec.wingColor || spec.colors.main;
  const pairs = spec.wings === 'four' ? [[0, 1.05, 0], [-.18, .78, .35]] : [[0, 1, 0]];
  pairs.forEach(([dy, scale, tilt], i) => {
    for (const side of [-1, 1]) {
      const name = k.bone('wing' + (side < 0 ? 'L' : 'R') + (i ? '2' : ''), parent, [at[0] + side * .06, at[1] + dy, at[2]]);
      if (spec.wings === 'bat') sail(k, name, side, color, shade(color, .7), span * scale);
      else featherWing(k, name, side, i && spec.wings === 'four' ? shade(spec.colors.trim, 1.3) : color, span * scale * .95, tilt);
    }
  });
}

function tailOn(k, parent, spec, at) {
  const c = spec.colors;
  k.bone('tail0', parent, at);
  if (spec.tail === 'lizard') k.add('tail0', taper([[0, 0, 0], [0, -.12, -.2], [.05, -.25, -.42]], .07, .01, 10, 8), c.skin, {});
  else if (spec.tail === 'devil') {
    k.add('tail0', taper([[0, 0, 0], [0, -.05, -.25], [.08, .08, -.42]], .022, .012, 10, 6), c.skin, {});
    k.add('tail0', cone(.05, .1, 4), c.skin, { p: [.09, .12, -.44], r: [.6, 0, -.4], s: [1, 1, .4] });
  } else if (spec.tail === 'phyrexian') {
    // Atraxa's long segmented tail: pale vertebrae with a spine on each, curling to the ground.
    const path = [[0, 0, 0], [0, -.12, -.12], [.04, -.3, -.2], [.1, -.5, -.18], [.18, -.62, -.02], [.3, -.66, .1]];
    k.add('tail0', taper(path, .05, .012, 14, 8), c.plates || c.skin, {});
    k.details(() => { for (let i = 1; i < path.length - 1; i++) k.add('tail0', cone(.018, .07, 4), c.second, { p: path[i], r: [-.9, 0, 0] }); });
  } else if (spec.tail === 'cat') k.add('tail0', taper([[0, 0, 0], [0, -.15, -.18], [.05, .05, -.36]], .035, .02, 10, 6), spec.hairColor || c.skin, {});
}

// Visible upgrades: two stars add gold trim and a badge, three stars a crown and a glow.
function upgrades(k, spec, { headBone, R, torso, T, rad }) {
  return k.details(() => {
  if (spec.star >= 2 && torso) {
    for (const side of [-1, 1]) k.add(torso, dome(rad * .4, .5, 12, 6), GOLD, { p: [side * rad * 1.05, T * .92, 0], s: [1.2, .8, 1.2] });
    k.add(torso, gem(rad * .22), spec.colors.glow, { p: [0, T * .62, rad * .92], glow: true });
  }
  if (spec.star >= 3 && headBone) {
    const crownY = spec.plan === 'biped' ? R * 1.05 : R * .9;
    k.add(headBone, cyl(R * .62, R * .55, R * .28, 12, true), GOLD, { p: [0, crownY, -R * .05] });
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.add(headBone, cone(R * .1, R * .28, 5), GOLD, { p: [Math.cos(a) * R * .6, crownY + R * .24, Math.sin(a) * R * .6 - R * .05] }); }
    k.add(headBone, gem(R * .12), spec.colors.glow, { p: [0, crownY + R * .05, R * .58], glow: true });
  }
  });
}

// ----- quadrupeds -----
function quad(k, spec) {
  const c = spec.colors, sp = spec.species || 'bear';
  const P = {
    rat: { bl: .34, br: .17, leg: .12, lr: .045, head: .16, snout: .65, h: .24 },
    bear: { bl: .38, br: .26, leg: .2, lr: .085, head: .2, snout: .4, h: .36 },
    baloth: { bl: .5, br: .33, leg: .24, lr: .11, head: .21, snout: .3, h: .42 },
    thragtusk: { bl: .52, br: .34, leg: .27, lr: .12, head: .23, snout: .38, h: .46 },
    cat: { bl: .42, br: .2, leg: .24, lr: .06, head: .17, snout: .3, h: .38 },
  }[sp] || { bl: .38, br: .26, leg: .2, lr: .085, head: .2, snout: .4, h: .36 };
  const heavy = sp === 'baloth' || sp === 'thragtusk';
  k.bone('root', null);
  k.bone('body', 'root', [0, P.leg + P.br * .72, 0]);
  // Shoulders higher than hips; a hump on heavy beasts; a pale underside.
  k.add('body', sphere(P.br, 16, 12), c.main, { p: [0, .02, P.bl * .25], s: [1.05, 1.02, 1.05], blend: .06 });
  k.add('body', sphere(P.br * .95, 16, 12), c.main, { p: [0, -.01, -P.bl * .25], s: [1, .95, 1.08], blend: .06 });
  if (heavy || sp === 'bear') k.add('body', sphere(P.br * .7, 14, 10), c.main, { p: [0, P.br * .55, P.bl * .2], s: [1.1, .8, 1.1], blend: .07 });
  k.add('body', sphere(P.br * .8, 14, 10), c.second, { p: [0, -P.br * .4, .02], s: [.85, .55, 1.5], blend: .03 });
  if (spec.moss) for (let i = 0; i < 9; i++) k.add('body', sphere(P.br * .3, 8, 6), i % 2 ? '#6aa04a' : '#4f8a3a', { p: [Math.sin(i * 2.1) * P.br * .45, P.br * (.88 + (i % 3) * .1), (i / 8 - .5) * P.bl * 1.15], blend: .02 });
  if (spec.plates) for (let i = 0; i < 6; i++) k.add('body', rock(P.br * .32), c.second, { p: [(i % 2 ? 1 : -1) * P.br * .32, P.br * 1.0, (i / 5 - .5) * P.bl], s: [1, .6, 1.2], blend: .015 });
  if (spec.runes) k.details(() => { for (const side of [-1, 1]) { k.add('body', torus(P.br * .3, .014, 4, 14), c.glow, { p: [side * P.br * 1.02, P.br * .2, P.bl * .3], r: [0, Math.PI / 2, 0], glow: true }); k.add('body', gem(.045), c.glow, { p: [side * P.br * 1.04, P.br * .2, P.bl * .3], glow: true }); } });
  if (spec.fumes) for (let i = 0; i < 3; i++) k.add('body', sphere(.04 + i * .01, 8, 6), c.glow, { p: [(i - 1) * .06, P.br + .05 + i * .05, -P.bl * .1], glow: true });
  for (const [name, x, z] of [['legFL', -1, 1], ['legFR', 1, 1], ['legBL', -1, -1], ['legBR', 1, -1]]) {
    const back = z < 0;
    k.bone(name, 'body', [x * P.br * .6, -P.br * .3, z * P.bl * .4]);
    if (back) k.add(name, sphere(P.br * .5, 12, 10), c.main, { p: [x * .01, 0, -.01], s: [.8, 1, 1], blend: .05 });
    const foot = -P.leg - P.br * .42;
    k.add(name, taper([[0, 0, 0], [0, foot * .5, back ? .02 : .01], [0, foot + P.lr * .6, .01]], P.lr * 1.45, P.lr * 1.1, 6, 10), c.main, { blend: .03 });
    k.add(name, sphere(P.lr * 1.35, 10, 8), sp === 'rat' ? '#e8a0a0' : shade(c.main, .82), { p: [0, foot + P.lr * .5, .03], s: [1.05, .62, 1.3], blend: .02 });
    if (sp === 'bear' || spec.runes || heavy) k.details(() => { for (const cx of [-.45, 0, .45]) k.add(name, cone(P.lr * .3, P.lr * 1.1, 5), '#efe6d2', { p: [cx * P.lr, foot + P.lr * .5, P.lr * 1.45], r: [Math.PI / 2 + .3, 0, 0] }); });
  }
  const H = P.head;
  k.bone('head', 'body', [0, P.br * .42, P.bl * .45 + P.br * .85]);
  // Skull, brow, a long muzzle with a dark nose, cheeks and a jaw.
  k.add('head', sphere(H, 16, 12), c.main, { s: [1.08, .98, 1.02], blend: .05 });
  if (sp === 'rat') {
    k.add('head', taper([[0, -H * .05, H * .5], [0, -H * .18, H * 1.2], [0, -H * .22, H * 1.75]], H * .62, H * .2, 8, 12), c.main, { blend: .05 });
    k.details(() => { for (const side of [-1, 1]) for (const tilt of [-.15, .12]) k.add('head', cyl(.004, .004, H * 1.1, 4), '#2a2420', { p: [side * H * .5, -H * .2, H * 1.55], r: [tilt, 0, side * (Math.PI / 2 - .25)] }); }, { ink: false });
  } else k.add('head', sphere(H * .62, 12, 10), c.second, { p: [0, -H * .28, H * (.55 + P.snout)], s: [.92, .72, 1.25], blend: .05 });
  k.add('head', sphere(H * .2, 8, 6), sp === 'rat' ? '#e88a9a' : INK, { p: sp === 'rat' ? [0, -H * .2, H * 1.95] : [0, -H * .1, H * (1.25 + P.snout * .95)], s: [1.3, .9, .9], detail: true });
  for (const side of [-1, 1]) k.add('head', sphere(H * .42, 10, 8), c.main, { p: [side * H * .55, -H * .25, H * .35], s: [1, .8, 1], blend: .04 });
  k.bone('jaw', 'head', [0, -H * .45, H * .3]);
  k.add('jaw', sphere(H * .5, 10, 8), shade(c.second, .92), { p: [0, -H * .05, H * (.35 + P.snout * .5)], s: [.88, .42, 1.2], blend: .03 });
  eyes(k, 'head', H, { ...c, skin: c.main }, { y: H * .25, spread: .44, z: H * .9, size: sp === 'rat' ? .9 : 1, style: sp === 'rat' ? 'glow' : heavy ? 'fierce' : 'kind', color: c.eye, brow: shade(c.main, .55) });
  for (const side of [-1, 1]) {
    if (sp === 'rat') { k.add('head', sphere(H * .42, 10, 8), c.main, { p: [side * H * .72, H * .78, -H * .1], s: [1, 1, .35] }); k.add('head', sphere(H * .28, 10, 8), '#e8a0a8', { p: [side * H * .72, H * .78, -H * .04], s: [1, 1, .3], detail: true }); }
    else if (sp === 'cat') k.add('head', cone(H * .3, H * .5, 4), c.main, { p: [side * H * .6, H * .85, 0], s: [1, 1, .5] });
    else { k.add('head', sphere(H * .3, 10, 8), c.main, { p: [side * H * .78, H * .72, -H * .1], s: [1, 1, .55] }); k.add('head', sphere(H * .18, 8, 6), c.second, { p: [side * H * .78, H * .72, -H * .02], s: [1, 1, .4], detail: true }); }
    k.details(() => {
      if (sp === 'baloth') k.add('head', taper([[side * H * .5, H * .5, H * .2], [side * H * 1.35, H * .95, H * .6], [side * H * 1.25, H * 1.5, H * 1.25]], H * .28, H * .03, 10, 10), c.trim, {});
      if (spec.tusks) k.add('head', taper([[side * H * .38, -H * .5, H * .95], [side * H * .62, -H * .85, H * 1.45], [side * H * .6, -H * .15, H * 1.95]], H * .24, H * .03, 12, 10), c.trim, {});
    });
  }
  k.bone('tail0', 'body', [0, P.br * .2, -P.bl * .5 - P.br * .6]);
  if (sp === 'rat') k.add('tail0', taper([[0, 0, 0], [0, -.05, -.18], [.06, .02, -.36]], .025, .006, 12, 6), '#d89a9a', {});
  else if (sp === 'cat') k.add('tail0', taper([[0, 0, 0], [0, .1, -.2], [0, .3, -.3]], .04, .025, 10, 6), c.main, {});
  else k.add('tail0', sphere(P.br * .28, 10, 8), c.main, {});
  beastFur(k,spec,P);
  upgradesBeast(k, spec, 'head', H, 'body', P.br);
  return { height: P.leg + P.br * 1.9, headY: P.leg + P.br * 1.2 };
}

function upgradesBeast(k, spec, headBone, H, bodyBone, br) {
  return k.details(() => upgradesBeastParts(k, spec, headBone, H, bodyBone, br));
}
function upgradesBeastParts(k, spec, headBone, H, bodyBone, br) {
  if (spec.star >= 2) {
    k.add(bodyBone, torus(br * .62, .022, 6, 18), GOLD, { p: [0, br * .45, br * .55], r: [.4, 0, 0] });
    k.add(bodyBone, gem(br * .12), spec.colors.glow, { p: [0, br * .2, br * .95], glow: true });
  }
  if (spec.star >= 3) upgrades(k, { ...spec, plan: 'quad' }, { headBone, R: H, torso: null });
}

// ----- dragons -----
function drake(k, spec) {
  const c = spec.colors, fat = spec.fat, slender = spec.slender;
  const br = fat ? .3 : slender ? .22 : .26, bl = slender ? .5 : .46;
  const belly = c.belly || c.second;
  const bands = spec.prism ? ['#f6f0dc', '#3f86c8', '#4a3a5a', '#c8322a', '#4f9a3a'] : null;
  k.bone('root', null);
  k.bone('body', 'root', [0, .5, 0]);
  // A deep chest and heavy haunches, leaning forward, with a plated belly.
  k.add('body', sphere(br * 1.08, 16, 12), c.main, { p: [0, .05, bl * .22], s: [1, 1.02, 1.05], blend: .06 });
  k.add('body', sphere(br, 16, 12), c.main, { p: [0, -.02, -bl * .25], s: [1.02, .95, 1.1], blend: .06 });
  if (fat) k.add('body', sphere(br * 1.05, 16, 12), c.main, { p: [0, -.06, 0], s: [1.08, .9, 1.15], blend: .06 });
  k.add('body', sphere(br * .9, 14, 10), belly, { p: [0, -br * .32, bl * .12], s: [.86, .72, 1.35], blend: .03 });
  for (let i = 0; i < 4; i++) k.add('body', torus(br * (.62 - i * .04), .012, 4, 16, Math.PI), shade(belly, .78), { p: [0, -br * .55 + i * .01, bl * (.38 - i * .17)], r: [Math.PI / 2 + .25, 0, Math.PI], detail: true });
  // Spine ridge.
  if (spec.spikes || bands) k.details(() => { for (let i = 0; i < 6; i++) k.add('body', cone(.05 - i * .004, .15 - i * .01, 6), bands ? bands[i % 5] : c.trim, { p: [0, br * 1.02 - i * .012, bl * .42 - i * bl * .2], r: [-.45, 0, 0], s: [.55, 1, 1] }); });
  if (spec.frill) for (let i = 0; i < 4; i++) k.add('body', sphere(.08, 8, 6), c.second, { p: [0, br * .95, bl * .3 - i * .14], s: [.2, 1.2, .8], thin: true });
  if (bands) for (let i = 0; i < 5; i++) k.add('body', torus(br * (1.0 - Math.abs(i - 2) * .06), .03, 5, 18), bands[i], { p: [0, .02, bl * .45 - i * bl * .22], r: [-.25, 0, 0] });
  // Legs: thick haunches behind, strong forelegs, splayed clawed feet.
  for (const [name, x, z] of [['legFL', -1, 1], ['legFR', 1, 1], ['legBL', -1, -1], ['legBR', 1, -1]]) {
    const back = z < 0;
    k.bone(name, 'body', [x * br * .72, -br * .25, z * bl * .38]);
    if (back) k.add(name, sphere(br * .55, 12, 10), c.main, { p: [x * .01, -.02, -.02], s: [.8, 1, 1.1], blend: .05 });
    k.add(name, taper([[0, 0, 0], [0, -.13, back ? .05 : .02], [0, -.27, back ? -.01 : .02]], back ? .085 : .07, back ? .062 : .058, 6, 10), c.main, { blend: .03 });
    k.add(name, sphere(.07, 10, 8), shade(c.main, .9), { p: [0, -.3, .04], s: [1.15, .6, 1.35] });
    k.details(() => { for (const cx of [-.035, 0, .035]) k.add(name, cone(.018, .07, 5), '#efe6d2', { p: [cx, -.31, .12], r: [Math.PI / 2 + .2, 0, 0] }); });
  }
  // Neck: thick at the shoulders, curving up and forward.
  k.bone('neck0', 'body', [0, br * .55, bl * .5]);
  k.add('neck0', taper([[0, -.06, -.04], [0, .12, .05], [0, .26, .08]], br * .62, br * .46, 8, 12), c.main, { blend: .05 });
  k.add('neck0', taper([[0, -.04, .06], [0, .12, .12], [0, .24, .13]], br * .42, br * .3, 6, 10), belly, { blend: .02 });
  k.bone('neck1', 'neck0', [0, .26, .08]);
  k.add('neck1', taper([[0, -.04, -.02], [0, .1, .04], [0, .18, .1]], br * .46, br * .4, 6, 12), c.main, { blend: .05 });
  if (spec.frill) for (let i = 0; i < 3; i++) k.add('neck1', sphere(.06, 8, 6), c.second, { p: [0, .05 + i * .07, -.06], s: [.2, 1, 1], thin: true });
  // Head: a broad skull, a long snout, brow ridges and a separate lower jaw.
  const H = slender ? .165 : .185;
  k.bone('head', 'neck1', [0, .2, .12]);
  k.add('head', sphere(H, 16, 12), c.main, { s: [1.02, .9, 1.05], blend: .05 });
  k.add('head', sphere(H * .78, 14, 10), c.main, { p: [0, -H * .15, H * 1.02], s: [.82, .62, 1.3], blend: .05 });
  k.add('head', sphere(H * .3, 10, 8), c.main, { p: [0, -H * .02, H * 1.85], s: [1.25, .8, 1], blend: .04 });
  for (const side of [-1, 1]) {
    k.add('head', sphere(H * .3, 10, 8), shade(c.main, .9), { p: [side * H * .46, H * .52, H * .42], s: [1.1, .5, 1.2], blend: .03 });
    k.add('head', sphere(H * .07, 6, 5), INK, { p: [side * H * .2, H * .02, H * 2.08], s: [1, .7, .6], detail: true });
  }
  k.bone('jaw', 'head', [0, -H * .45, H * .3]);
  k.add('jaw', sphere(H * .62, 12, 8), belly, { p: [0, -.005, H * .85], s: [.78, .34, 1.45], blend: .03 });
  k.details(() => { for (const x of [-.55, -.2, .2, .55]) k.add('jaw', cone(H * .07, H * .2, 4), WHITE, { p: [x * H * .5, H * .12, H * 1.25 + Math.abs(x) * -H * .3] }); });
  eyes(k, 'head', H, { ...c, skin: c.main }, { y: H * .26, spread: .46, z: H * .9, size: 1.4, style: 'fierce', color: c.eye && c.eye !== '#1d1a22' ? c.eye : '#f2b632', brow: shade(c.main, .45) });
  for (const side of [-1, 1]) {
    k.details(() => {
      if (spec.horns === 'crown') for (let i = 0; i < 3; i++) k.add('head', taper([[side * H * (.3 + i * .25), H * .5, -H * .1 * i], [side * H * (.6 + i * .3), H * 1.05, -H * (.4 + i * .2)], [side * H * (.7 + i * .3), H * 1.5, -H * (.9 + i * .2)]], H * .2, H * .02, 10, 8), '#efe0c0', {});
      else if (spec.horns === 'long') k.add('head', taper([[side * H * .4, H * .55, -H * .15], [side * H * .8, H * .95, -H * .95], [side * H * .7, H * 1.3, -H * 2.0]], H * .22, H * .015, 12, 10), '#ece0c4', {});
      else if (spec.horns === 'antler') {
        k.add('head', taper([[side * H * .4, H * .5, -H * .1], [side * H * 1.0, H * 1.1, -H * .3], [side * H * 1.3, H * 1.8, -H * .2]], H * .14, H * .03, 10, 7), '#c8b080', {});
        k.add('head', taper([[side * H * .9, H * 1.0, -H * .3], [side * H * 1.5, H * 1.2, -H * .6], [side * H * 1.9, H * 1.5, -H * .5]], H * .09, H * .02, 8, 6), '#c8b080', {});
      } else if (spec.horns !== 'none') {
        k.add('head', taper([[side * H * .42, H * .55, -H * .15], [side * H * .85, H * 1.0, -H * .8], [side * H * .8, H * 1.15, -H * 1.75]], H * .24, H * .02, 12, 10), '#ece0c4', {});
        k.add('head', taper([[side * H * .78, H * .1, -H * .25], [side * H * 1.15, H * .2, -H * .85]], H * .11, H * .01, 6, 8), '#ece0c4', {});
      }
    });
    if (spec.frill) k.add('head', sphere(H * .45, 10, 8), c.second, { p: [side * H * .85, H * .1, -H * .4], s: [.15, 1, 1.2], r: [0, side * .5, 0], thin: true });
  }
  if (spec.crown) k.details(() => {
    k.add('head', cyl(H * .62, H * .55, H * .35, 12, true), GOLD, { p: [0, H * .85, -H * .1] });
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; k.add('head', cone(H * .11, H * .35, 5), GOLD, { p: [Math.cos(a) * H * .6, H * 1.15, Math.sin(a) * H * .6 - H * .1] }); }
    for (let i = 0; i < 3; i++) k.add('head', gem(H * .12), ['#ff4a4a', '#4ad0ff', '#7aff6a'][i], { p: [(i - 1) * H * .4, H * .85, H * .45], glow: true });
  });
  // A ruff of spines around the back of the skull: dark and swept back on the
  // Ur-Dragon, a wide blue fan with red roots on Niv-Mizzet.
  if (spec.mane) {
    const fan = spec.mane === 'fan', n = fan ? 11 : 9, reach = fan ? 2.1 : 1.5, len = H * (fan ? 1.25 : 1.0);
    for (let i = 0; i < n; i++) {
      const a = -reach + i * (2 * reach / (n - 1)), lift = Math.cos(a);
      const at = [Math.sin(a) * H * .78, H * .25 + lift * H * .62, -H * .45];
      if (fan) k.add('head', cone(H * .13, len * .35, 5), c.main, { p: at, r: [-.75, 0, -a], s: [1, 1, .45] });
      k.add('head', cone(H * (fan ? .17 : .13), len * (1 - Math.abs(a) * .12), 5), c.second, { p: [at[0] + Math.sin(a) * H * (fan ? .2 : 0), at[1] + lift * H * (fan ? .2 : 0), at[2] - H * .12], r: [fan ? -.75 : -1.05, 0, -a], s: [1, 1, fan ? .55 : .45] });
    }
  }
  // Korvold's red sash over the shoulders and the embers glowing in his chest.
  if (spec.sash) {
    k.add('body', torus(br * .98, .045, 6, 22, Math.PI * 1.1), spec.sash, { p: [0, br * .28, bl * .2], r: [-.35, 0, Math.PI * -.05] });
    for (const side of [-1, 1]) k.add('body', box(.07, .32, .14), spec.sash, { p: [side * br * 1.0, -br * .08, bl * .15], r: [.15, 0, side * .12] });
  }
  if (spec.embers) for (const [x, y, z, r] of [[0, .12, 1.02, .05], [-.32, .02, .96, .035], [.28, -.05, .98, .04], [.1, -.14, 1.0, .03], [-.12, .3, .95, .03]])
    k.add('body', sphere(r, 8, 6), c.glow, { p: [x * br, y, bl * .22 + z * br], s: [1, .7, .5], glow: true });
  // Wings: big membranes on strong wing arms.
  const wing = spec.wingColor || c.second;
  for (const side of [-1, 1]) {
    const name = wingBone(k, 'body', side < 0 ? 'wingL' : 'wingR', [side * br * .55, br * .7, bl * .2], FLAT);
    sail(k, name, side, wing, c.main, spec.big ? 1.42 : 1.21, spec);
  }
  drakePlates(k, spec, H, br);
  // Tail: thick at the base, tapering to a spade.
  k.bone('tail0', 'body', [0, 0, -bl * .62]);
  k.add('tail0', taper([[0, .02, .06], [0, -.06, -.18], [0, -.13, -.36]], br * .66, br * .4, 8, 12), c.main, { blend: .05 });
  k.bone('tail1', 'tail0', [0, -.13, -.36]);
  k.add('tail1', taper([[0, 0, .02], [0, -.03, -.2], [.04, 0, -.38]], br * .4, .03, 8, 10), c.main, { blend: .04 });
  k.add('tail1', cone(.09, .18, 4), bands ? bands[3] : c.trim, { p: [.04, 0, -.44], r: [-Math.PI / 2, 0, 0], s: [1, 1, .35], detail: true });
  upgradesBeast(k, spec, 'head', H, 'body', br);
  return { height: 1.3, headY: 1.12 };
}

// ----- serpents (the coatl) -----
function serpent(k, spec) {
  // girth: how thick the coils are (Wurmcoil Engine and its Wurms are heavy).
  const c = spec.colors, n = spec.segments || 5, g = spec.girth || 1;
  k.bone('root', null);
  k.bone('body', 'root', [0, .1 * g, 0]);
  k.add('body', torus(.2 * g, .09 * g, 8, 18), c.main, { p: [0, .02, -.05], r: [Math.PI / 2, 0, 0] });
  let parent = 'body';
  for (let i = 0; i < n; i++) {
    const name = k.bone('seg' + i, parent, i ? [0, .15, .02] : [0, .08 * g, .1]);
    const r = (.1 - i * .008) * g;
    // Overlapping telescoping joints close the former gaps on the outside of a bend.
    loft(k,name,[c.second,c.main,c.main,c.trim],8,[
      [-.036,r*.77],[.028,r*1.06],[.11,r],[.142,r*.94, r*.94,0,.012],[.203,r*.62,r*.62,0,.026],
    ],{shine:spec.plating?.66:.11});
    lock(k,name,spec.plating?c.glow:c.second,[0,.163,r],[0,-.014,r],r*.53,r*.16);
    parent = name;
  }
  const H = .13 * Math.sqrt(g);
  k.bone('head', parent, [0, .17, .04]);
  k.add('head', sphere(H, 14, 12), c.main, { s: [1, .85, 1.3] });
  k.add('head', sphere(H * .6, 10, 8), c.main, { p: [0, -H * .2, H * .95], s: [.8, .6, 1.2] });
  k.bone('jaw', 'head', [0, -H * .4, H * .3]);
  k.add('jaw', sphere(H * .55, 10, 8), c.second, { p: [0, 0, H * .7], s: [.8, .3, 1.3] });
  for (const side of [-1, 1]) k.add('jaw', cone(H * .07, H * .25, 5), WHITE, { p: [side * H * .3, H * .15, H * 1.25] });
  eyes(k, 'head', H, { ...c, skin: c.main }, { y: H * .2, spread: .55, z: H * .7, style: 'kind' });
  if (spec.frill) for (let i = 0; i < 7; i++) { const a = -1.2 + i * .4; k.add('head', sphere(H * .4, 8, 6), i % 2 ? spec.wingColor : c.trim, { p: [Math.sin(a) * H * 1.1, Math.cos(a) * H * 1.0, -H * .5], s: [.3, 1.6, .4], r: [0, 0, -a] }); }
  if (spec.wings) {
    for (const side of [-1, 1]) {
      const name = wingBone(k, 'seg' + Math.min(2, n - 1), side < 0 ? 'wingL' : 'wingR', [side * .07, .08, -.02], FLAT);
      featherWing(k, name, side, spec.wingColor || c.second, .75);
    }
  }
  upgradesBeast(k, spec, 'head', H, 'seg0', .1 * g);
  return { height: .2 + n * .15 + .3, headY: .2 + n * .15 + .15 };
}

// ----- birds -----
function bird(k, spec) {
  const c = spec.colors;
  k.bone('root', null);
  k.bone('body', 'root', [0, .5, 0]);
  // A plump, egg-shaped body with a pale breast and a tucked rump.
  k.add('body', sphere(.21, 16, 12), c.main, { s: [1, 1.05, 1.25], r: [-.35, 0, 0], blend: .05 });
  k.add('body', sphere(.17, 14, 10), shade(c.main, 1.08), { p: [0, -.02, .12], s: [.95, 1, .9], blend: .05 });
  k.add('body', sphere(.12, 12, 10), c.main, { p: [0, -.05, -.2], s: [.9, .8, 1.2], blend: .05 });
  const H = .15;
  k.bone('head', 'body', [0, .22, .16]);
  k.add('head', sphere(H, 16, 12), c.main, { s: [1, 1, 1.05], blend: .05 });
  k.add('head', sphere(H * .75, 12, 10), c.main, { p: [0, -H * .55, -H * .25], blend: .06 });
  // A hooked raptor beak: upper bill with a curled tip, a small lower bill.
  k.details(() => {
    k.add('head', taper([[0, H * .05, H * .7], [0, -H * .05, H * 1.25], [0, -H * .45, H * 1.45]], H * .32, H * .05, 8, 10), c.trim, {});
    k.add('head', sphere(H * .22, 8, 6), shade(c.trim, .8), { p: [0, -H * .3, H * .95], s: [1, .55, 1.3] });
    k.add('head', sphere(H * .3, 8, 6), shade(c.trim, 1.1), { p: [0, H * .05, H * .72], s: [1.2, .7, .6] });
  });
  eyes(k, 'head', H, { ...c, skin: c.main }, { y: H * .22, spread: .5, z: H * .78, size: 1.15, style: 'fierce', brow: shade(c.main, .55) });
  if (spec.crest) k.details(() => { for (let i = 0; i < 3; i++) k.add('head', sphere(H * .3, 8, 6), c.second, { p: [0, H * (.95 - i * .12), -H * (.3 + i * .35)], s: [.3, 1.5, .6], r: [-.7 - i * .2, 0, 0] }); });
  if (spec.aura) k.add('body', torus(.26, .012, 4, 24), c.glow, { p: [0, -.25, 0], r: [Math.PI / 2, 0, 0], glow: true });
  for (const side of [-1, 1]) {
    const leg = k.bone(side < 0 ? 'legL' : 'legR', 'body', [side * .08, -.16, .03]);
    k.add(leg, sphere(.06, 10, 8), c.main, { p: [0, .01, 0], s: [1, 1.2, 1], blend: .03 });
    k.details(() => {
      k.add(leg, cyl(.022, .018, .18, 6), c.trim, { p: [0, -.1, 0] });
      for (const a of [-.45, 0, .45]) k.add(leg, taper([[0, -.19, 0], [Math.sin(a) * .05, -.205, Math.cos(a) * .05], [Math.sin(a) * .07, -.23, Math.cos(a) * .07]], .014, .005, 4, 5), '#3a2a1e', {});
    });
    const wing = wingBone(k, 'body', side < 0 ? 'wingL' : 'wingR', [side * .15, .08, 0], FLAT);
    featherWing(k, wing, side, c.main, .9);
    k.add(wing, sphere(.06, 8, 6), c.second, { p: [side * .5, -.2, 0], s: [.5, 1.6, .2], r: [0, 0, side * .9] });
  }
  k.bone('tail0', 'body', [0, -.06, -.26]);
  k.details(() => { for (let i = -2; i <= 2; i++) k.add('tail0', sphere(.065, 8, 6), i % 2 ? c.second : c.main, { p: [i * .045, 0, -.13], s: [.5, .22, 2.1], r: [0, i * .22, 0] }); });
  upgradesBeast(k, spec, 'head', H, 'body', .2);
  return { height: .88, headY: .8 };
}

// ----- fish (Mulldrifter) -----
function fish(k, spec) {
  const c = spec.colors;
  k.bone('root', null);
  k.bone('body', 'root', [0, .55, 0]);
  // A plump, round-fronted body that tapers into the tail, with a pale belly.
  k.add('body', sphere(.24, 18, 14), c.main, { p: [0, 0, .04], s: [.9, .95, 1.2], blend: .06 });
  k.add('body', sphere(.17, 14, 10), c.main, { p: [0, .01, -.2], s: [.75, .85, 1.25], blend: .06 });
  k.add('body', sphere(.2, 14, 10), c.second, { p: [0, -.1, .04], s: [.82, .6, 1.3], blend: .04 });
  k.add('body', sphere(.06, 10, 8), c.trim, { p: [0, .2, -.02], s: [.35, 1.5, 2.2], blend: .02 });
  k.details(() => { for (let i = 0; i < 3; i++) k.add('body', torus(.2 - i * .03, .008, 4, 18, Math.PI), shade(c.main, .78), { p: [0, .02, -.04 - i * .1], r: [0, Math.PI / 2, 0], s: [1, 1, .9] }); });
  k.bone('head', 'body', [0, .02, .22]);
  k.add('head', sphere(.19, 14, 12), c.main, { s: [.95, .95, .9], blend: .06 });
  eyes(k, 'head', .16, c, { y: .05, spread: .58, z: .12, size: 1.6, style: 'kind', brow: shade(c.main, .5) });
  k.bone('jaw', 'head', [0, -.06, .1]);
  k.add('jaw', sphere(.075, 10, 8), shade(c.main, .7), { p: [0, 0, .07], s: [1.3, .5, 1] });
  k.add('jaw', sphere(.06, 10, 8), c.second, { p: [0, -.01, .05], s: [1.3, .45, 1] });
  for (const side of [-1, 1]) {
    const wing = wingBone(k, 'body', side < 0 ? 'wingL' : 'wingR', [side * .16, .06, .05], FLAT);
    k.add(wing, flat([[0, 0], [side * .6, .28], [side * .72, .08], [side * .55, -.12], [side * .3, -.08], [side * .15, -.1]]), c.glow, { thin: true });
    k.details(() => { for (const [x, y] of [[.6, .28], [.72, .08], [.55, -.12], [.3, -.08]]) k.add(wing, taper([[0, 0, 0], [side * x * .5, y * .5 + .03, 0], [side * x, y, 0]], .02, .006, 5, 5), c.trim, {}); });
    k.add(wing, sphere(.05, 8, 6), c.trim, { p: [side * .02, 0, 0], s: [1.2, 1, .8] });
  }
  k.bone('tail0', 'body', [0, 0, -.36]);
  k.add('tail0', cone(.1, .18, 10), c.main, { p: [0, 0, -.02], r: [-Math.PI / 2, 0, 0], blend: .04 });
  k.add('tail0', flat([[0, 0], [-.16, .26], [0, .14], [.16, .26]]), c.glow, { thin: true, r: [0, Math.PI / 2, 0], p: [0, -.09, -.1] });
  k.add('tail0', flat([[0, 0], [-.16, -.26], [0, -.12], [.16, -.26]]), c.glow, { thin: true, r: [0, Math.PI / 2, 0], p: [0, .09, -.1] });
  upgradesBeast(k, spec, 'head', .16, 'body', .2);
  return { height: .85, headY: .6 };
}

// ----- jellyfish (Man-o'-War) -----
// A domed bell floating over a fringe of trailing tentacles. No limbs: it
// drifts, and its tentacles sway on the tail bones.
function jelly(k, spec) {
  const c = spec.colors;
  k.bone('root', null);
  k.bone('body', 'root', [0, .62, 0]);
  k.bone('head', 'body', [0, 0, 0]);
  k.add('head', dome(.27, .55), c.main, { p: [0, -.05, 0], s: [1, 1.05, 1] });
  k.add('head', sphere(.13), c.glow, { p: [0, .04, 0], glow: true });
  k.add('head', torus(.26, .035), c.second, { p: [0, -.04, 0], r: [Math.PI / 2, 0, 0] });
  k.details(() => { for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; k.add('head', sphere(.045), c.trim, { p: [Math.cos(a) * .26, -.07, Math.sin(a) * .26] }); } });
  eyes(k, 'head', .2, c, { y: .06, spread: .5, size: 1.1, style: 'glow', color: c.eye, brow: shade(c.main, .6) });
  // Two rings of tentacles: short frilled ones in front, long stinging ones behind.
  for (const [name, z, long] of [['tail0', .06, false], ['tail1', -.06, true]]) {
    k.bone(name, 'body', [0, -.08, z]);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * .11, len = long ? .5 : .32;
      k.add(name, taper([[x, 0, 0], [x * 1.1 + .02, -len * .5, (long ? -.05 : .04)], [x * 1.2, -len, (long ? -.1 : .07)]], .03, .008), i % 2 ? c.second : c.main, {});
    }
  }
  upgradesBeast(k, spec, 'head', .2, 'body', .22);
  return { height: .95, headY: .7 };
}

// ----- centaurs and riders -----
function horseBody(k, spec, coat, mane, flame) {
  k.bone('root', null);
  k.bone('body', 'root', [0, .52, 0]);
  // Deep chest, a dipped back and round haunches, so the barrel reads as a horse.
  k.add('body', sphere(.2, 16, 12), coat, { p: [0, .02, .17], s: [.95, 1.05, 1.05], blend: .07 });
  k.add('body', sphere(.19, 16, 12), coat, { p: [0, .03, -.18], s: [1, 1, 1.05], blend: .07 });
  k.add('body', sphere(.15, 12, 10), coat, { p: [0, -.04, 0], s: [1, .9, 1.4], blend: .07 });
  k.add('body', sphere(.13, 12, 10), shade(coat, 1.15), { p: [0, -.1, .05], s: [.9, .5, 1.8], blend: .03 });
  for (const [name, x, z] of [['legFL', -1, 1], ['legFR', 1, 1], ['legBL', -1, -1], ['legBR', 1, -1]]) {
    const back = z < 0;
    k.bone(name, 'body', [x * .11, -.08, z * .22]);
    k.add(name, sphere(back ? .11 : .09, 12, 10), coat, { p: [0, -.02, back ? -.02 : .01], s: [.8, 1.15, 1], blend: .05 });
    k.add(name, taper(back ? [[0, -.05, -.02], [0, -.2, -.06], [0, -.36, -.01]] : [[0, -.05, .01], [0, -.22, .02], [0, -.36, .01]], .06, .035, 6, 10), coat, { blend: .03 });
    k.add(name, sphere(.04, 8, 6), coat, { p: [0, -.25, back ? -.05 : .02], blend: .02 });
    k.add(name, cyl(.045, .058, .07, 10), flame ? spec.colors.glow : '#2a1e16', { p: [0, -.41, 0], glow: !!flame, detail: true });
    k.add(name, torus(.045, .014, 5, 12), flame ? spec.colors.glow : shade(coat, 1.3), { p: [0, -.37, 0], r: [Math.PI / 2, 0, 0], glow: !!flame, detail: true });
  }
  k.bone('tail0', 'body', [0, .08, -.36]);
  k.add('tail0', taper([[0, 0, 0], [0, -.1, -.14], [0, -.32, -.14], [0, -.42, -.08]], .06, .03, 10, 8), mane, { glow: !!flame });
}

function centaur(k, spec, rider = false) {
  const c = spec.colors;
  horseBody(k, spec, c.coat || c.second, rider ? (c.mane || c.glow) : (spec.hairColor || '#3a2618'), rider);
  if (rider) {
    // The flaming horse's head and neck.
    const coat = c.coat || c.second;
    k.bone('neck0', 'body', [0, .12, .3]);
    k.add('neck0', taper([[0, -.04, -.04], [0, .14, .08], [0, .26, .14]], .13, .085, 8, 12), coat, { blend: .05 });
    for (let i = 0; i < 5; i++) k.add('neck0', cone(.05, .17, 6), c.mane || c.glow, { p: [0, .02 + i * .06, -.07 + i * .045], r: [-.6, 0, 0], glow: true });
    k.bone('head', 'neck0', [0, .29, .17]);
    k.add('head', sphere(.09, 12, 10), coat, { s: [.9, 1, 1.05], blend: .04 });
    k.add('head', taper([[0, -.01, .04], [0, -.05, .14], [0, -.08, .2]], .075, .06, 6, 10), coat, { blend: .04 });
    k.add('head', sphere(.06, 10, 8), shade(coat, .7), { p: [0, -.08, .2], s: [1.05, .8, .9], blend: .02 });
    for (const side of [-1, 1]) {
      k.add('head', cone(.03, .09, 6), coat, { p: [side * .045, .1, -.02], r: [-.2, 0, side * -.25] });
      k.add('head', sphere(.012, 6, 5), INK, { p: [side * .025, -.07, .255], detail: true });
    }
    eyes(k, 'head', .08, { ...c, skin: coat }, { y: .03, spread: .75, z: .03, style: 'glow' });
  }
  // The humanoid upper body.
  const at = rider ? [0, .2, -.02] : [0, .15, .26];
  k.bone('torso', 'body', at);
  const rad = .15, T = .32;
  k.add('torso', lathe([[rad * .85, 0], [rad * .95, T * .3], [rad * 1.05, T * .7], [rad * .85, T * .95], [rad * .35, T * 1.05]], 16), rider ? c.main : c.skin, { s: [1, 1, .82] });
  if (!rider) {
    k.add('torso', torus(rad * .9, .03, 6, 18), c.trim, { p: [0, .02, 0], r: [Math.PI / 2, 0, 0], s: [1, .84, 1] });
    k.add('torso', box(.04, T * 1.1, .02), '#3a2618', { p: [0, T * .55, rad * .8], r: [0, 0, .6] });
  } else {
    for (const side of [-1, 1]) k.add('torso', capsule(.05, .14, 4, 8), c.main, { p: [side * .13, -.08, .06], r: [1.3, 0, side * .3] });
  }
  const R = .2;
  k.bone('head2', 'torso', [0, T + R * .7, 0]);
  k.add('head2', cyl(R * .3, R * .36, R * .5, 10), c.skin, { p: [0, -R * .78, 0] });
  head(k, 'head2', spec, R);
  for (const side of [-1, 1]) {
    const arm = k.bone(side < 0 ? 'armL' : 'armR', 'torso', [side * rad * 1.05, T * .86, 0]);
    k.add(arm, sphere(.07, 10, 8), rider ? c.main : c.skin, {});
    k.add(arm, capsule(.048, .2, 4, 8), rider ? c.main : c.skin, { p: [0, -.14, 0] });
    k.add(arm, sphere(.052, 10, 8), c.skin, { p: [0, -.29, .015] });
    const kind = side > 0 ? spec.weapon : spec.offhand;
    if (kind && kind !== 'none') held(k, arm, kind, c, [0, -.29, .03], side);
  }
  upgrades(k, spec, { headBone: 'head2', R, torso: 'torso', T, rad });
  return { height: rider ? 1.35 : 1.3, headY: rider ? 1.15 : 1.1 };
}

// ----- the sphinx -----
function sphinx(k, spec) {
  const c = spec.colors;
  k.bone('root', null);
  k.bone('body', 'root', [0, .42, 0]);
  // A crouching lion: deep chest, a lean waist and powerful haunches.
  k.add('body', sphere(.25, 16, 12), c.main, { p: [0, .04, .2], s: [1, 1.05, 1.05], blend: .08 });
  k.add('body', sphere(.22, 16, 12), c.main, { p: [0, .0, -.22], s: [1, .95, 1.1], blend: .08 });
  k.add('body', sphere(.2, 12, 10), shade(c.main, 1.12), { p: [0, -.1, .2], s: [.9, .7, 1.3], blend: .04 });
  for (const [name, x, z] of [['legFL', -1, 1], ['legFR', 1, 1], ['legBL', -1, -1], ['legBR', 1, -1]]) {
    const back = z < 0;
    k.bone(name, 'body', [x * .16, -.1, z * .26]);
    k.add(name, sphere(back ? .14 : .11, 12, 10), c.main, { p: [x * .02, 0, 0], s: [.8, 1.1, 1.05], blend: .06 });
    k.add(name, taper([[0, -.04, 0], [0, -.18, back ? -.03 : .02], [0, -.27, .02]], .08, .065, 6, 10), c.main, { blend: .04 });
    k.add(name, sphere(.09, 10, 8), c.main, { p: [0, -.3, .05], s: [1.05, .62, 1.3], blend: .03 });
    k.details(() => { for (const cx of [-.04, 0, .04]) k.add(name, cone(.012, .04, 5), '#efe6d2', { p: [cx, -.32, .16], r: [Math.PI / 2 + .3, 0, 0] }); });
  }
  const R = .2;
  k.bone('head', 'body', [0, .3, .4]);
  k.add('head', sphere(R, 18, 14), c.skin, { s: [1, 1.05, .95] });
  // Striped headdress.
  k.add('head', hood(R * 1.15), c.second, { p: [0, R * .1, -R * .05] });
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) k.add('head', capsule(R * .2, R * .5, 3, 8), i % 2 ? c.trim : c.second, { p: [side * R * (.95 + i * .02), -R * (.3 + i * .25), -R * .1], s: [1, 1, .45] });
  k.add('head', cyl(R * .5, R * .5, R * .08, 12), c.trim, { p: [0, R * .55, R * .3], r: [.4, 0, 0] });
  eyes(k, 'head', R, c, { y: R * .05, style: spec.eyes || 'calm' });
  mouth(k, 'head', R, c, {});
  k.add('head', sphere(R * .1, 8, 6), shade(c.skin, .94), { p: [0, -R * .12, R * .97] });
  for (const side of [-1, 1]) {
    const name = wingBone(k, 'body', side < 0 ? 'wingL' : 'wingR', [side * .12, .2, .05], .8);
    featherWing(k, name, side, spec.wingColor || c.second, 1.15);
  }
  k.bone('tail0', 'body', [0, .05, -.42]);
  k.add('tail0', taper([[0, 0, 0], [0, -.1, -.15], [0, .05, -.35]], .035, .02, 10, 6), c.main, {});
  k.add('tail0', sphere(.05, 8, 6), c.second, { p: [0, .06, -.37] });
  upgradesBeast(k, spec, 'head', R, 'body', .24);
  return { height: 1.1, headY: .9 };
}

// ----- Phyrexian praetor (Sheoldred) -----
function praetor(k, spec) {
  const c = spec.colors;
  k.bone('root', null);
  k.bone('body', 'root', [0, .36, 0]);
  k.add('body', sphere(.24, 16, 12), c.main, { p: [0, .05, -.15], s: [1, .75, 1.3] });
  for (let i = 0; i < 4; i++) k.add('body', torus(.2 - i * .02, .018, 5, 18), c.trim, { p: [0, .08, -.05 - i * .1], s: [1, .75, 1] });
  for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const name = k.bone('spider' + side + '-' + i, 'body', [side * .15, 0, .12 - i * .14]);
    k.add(name, taper([[0, 0, 0], [side * .22, .2, .05], [side * .38, -.33, .08]], .035, .012, 10, 6), i % 2 ? c.second : c.main, {});
    k.add(name, cone(.02, .08, 5), c.trim, { p: [side * .38, -.36, .08], r: [Math.PI, 0, 0] });
  }
  // The stinger tail curls up over the back.
  k.bone('tail0', 'body', [0, .12, -.4]);
  k.add('tail0', taper([[0, 0, 0], [0, .25, -.2], [0, .55, -.1], [0, .7, .12]], .07, .025, 14, 8), c.main, {});
  k.add('tail0', cone(.05, .2, 8), c.glow, { p: [0, .72, .22], r: [Math.PI / 2 + .6, 0, 0], glow: true });
  // Regal upper body.
  k.bone('torso', 'body', [0, .12, .14]);
  const rad = .14, T = .36;
  k.add('torso', lathe([[rad * .6, 0], [rad * .9, T * .4], [rad * 1.1, T * .8], [rad * .8, T * 1.0], [rad * .3, T * 1.06]], 16), c.skin, { s: [1, 1, .8] });
  for (let i = 0; i < 3; i++) k.add('torso', torus(rad * .8, .012, 5, 18, Math.PI), c.main, { p: [0, T * (.2 + i * .18), 0], r: [Math.PI / 2, 0, Math.PI], s: [1, .8, 1] });
  k.add('torso', lathe([[rad * .5, 0], [rad * 1.3, .1], [rad * 1.6, .24]], 16), c.second, { p: [0, T * .85, -.04], s: [1, 1, .55], thin: true });
  k.details(() => k.add('torso', torus(rad * 1.6, .012, 4, 20), c.trim, { p: [0, T * .85 + .24, -.04], r: [Math.PI / 2, 0, 0], s: [1, .55, 1] }));
  const R = .17;
  k.bone('head', 'torso', [0, T + R * .8, 0]);
  head(k, 'head', { ...spec, head: 'praetor' }, R);
  for (const side of [-1, 1]) {
    const arm = k.bone(side < 0 ? 'armL' : 'armR', 'torso', [side * rad * 1.15, T * .86, 0]);
    k.add(arm, sphere(.06, 10, 8), c.main, {});
    k.add(arm, capsule(.035, .26, 4, 8), c.skin, { p: [0, -.17, 0] });
    for (const x of [-.02, .02]) k.add(arm, cone(.015, .14, 5), c.main, { p: [x, -.36, .03], r: [Math.PI / 2 + .4, 0, 0] });
  }
  upgrades(k, spec, { headBone: 'head', R, torso: 'torso', T, rad });
  return { height: 1.15, headY: .95 };
}

const BUILDERS = { biped, quad, drake, serpent, bird, thopter, fish, jelly, centaur, rider: (k, s) => centaur(k, s, true), sphinx, praetor };

// ----- blueprint cache -----
const cache = new Map();
// One blueprint per card and star level, built on first sight. Low-poly figures
// build in a millisecond or two, so there is no background worker any more.
export function blueprintFor(card, star = 1) {
  const key = card.id + ':' + star;
  if (cache.has(key)) return cache.get(key);
  const spec = figureRecipe(card, star);
  const kit = new Kit({ figure: true });
  lowPoly = true;
  let dims;
  try {
    const custom = MODELS[spec.model];
    const build = spec.model === 'pyromancer' ? pyromancer : custom ? (k, s) => custom(k, s, { prim, upgradesBeast, wingBone }) : BUILDERS[spec.plan] || biped;
    dims = build(kit, spec);
    if (!custom && ['bird', 'fish', 'jelly', 'praetor', 'sphinx', 'rider', 'centaur'].includes(spec.plan)) fins(kit, spec);
  } finally { lowPoly = false; }
  const blueprint = { spec, dims, bones: kit.blueprint(), decals: kit.decals };
  cache.set(key, blueprint);
  return blueprint;
}
// A low-poly prop in the same style (the artifacts, arena/artifact-models.mjs):
// build(kit, prim) adds parts to a 'root' bone. Its dims are measured from the
// built mesh: height, the widest extent (size) and the middle (center). Cached by key.
export function propBlueprint(key, build) {
  if (cache.has(key)) return cache.get(key);
  const kit = new Kit({ figure: true });
  kit.bone('root', null);
  lowPoly = true;
  try { build(kit, prim); } finally { lowPoly = false; }
  const bones = kit.blueprint();
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (const bone of bones) for (const geo of [bone.solid, bone.glow]) {
    const pos = geo?.attributes.position.array || [];
    for (let i = 0; i < pos.length; i++) { const axis = i % 3; if (pos[i] < lo[axis]) lo[axis] = pos[i]; if (pos[i] > hi[axis]) hi[axis] = pos[i]; }
  }
  const dims = { height: hi[1], size: Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), center: lo.map((v, axis) => (v + hi[axis]) / 2) };
  const blueprint = { spec: { ghost: false, prop: true }, dims, bones, decals: [] };
  cache.set(key, blueprint);
  return blueprint;
}
// Triangles in a blueprint, glow included (for tests and the performance notes).
export function triangleCount(blueprint) {
  let total = 0;
  for (const bone of blueprint.bones) for (const geo of [bone.solid, bone.glow]) if (geo) total += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
  return total;
}

// Toon ramp: three painted tones plus a highlight.
let ramp = null;
export function toonRamp() {
  if (ramp) return ramp;
  // A soft painted terminator rather than hard bands: the baked occlusion and
  // edge highlights now carry the form, and hard bands fought them.
  const tones = [92, 98, 112, 150, 196, 224, 240, 250];
  const data = new Uint8Array(tones.flatMap(v => [v, v, v, 255]));
  ramp = new THREE.DataTexture(data, tones.length, 1, THREE.RGBAFormat);
  // three.js LinearFilter (1006): the vendored subset exports only NearestFilter.
  ramp.minFilter = ramp.magFilter = 1006;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

// ----- painted faces -----
// A face is a 64 px texture projected straight onto the front of the head and
// shown only on skin-colored surface, so hair, helmets and collars are never
// painted. Big eyes with a dark lid, a tall iris and a catchlight; brows angled
// by temperament; a short mouth, fangs or a grin. Textures are shared per face.
const FACE_PX = 128;
const faceCache = new Map();
function hexRgb(hex, f = 1) {
  tmpC.set(hex);
  const ch = [tmpC.r, tmpC.g, tmpC.b].map(v => Math.max(0, Math.min(255, Math.round(Math.pow(v, 1 / 2.2) * 255 * f))));
  return 'rgb(' + ch.join(',') + ')';
}
function makeCanvas() {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(FACE_PX, FACE_PX);
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = c.height = FACE_PX; return c; }
  return null;
}
export function paintFace(decals) {
  const key = JSON.stringify(decals);
  if (faceCache.has(key)) return faceCache.get(key);
  const color = makeCanvas(), lit = makeCanvas();
  if (!color || !lit) return null;
  const R = decals[0].R, faceW = R * 2.1, faceY = -R * .12, S = FACE_PX;
  const g = color.getContext('2d'), e = lit.getContext('2d');
  const X = x => (x / faceW + .5) * S, Y = y => (.5 - (y - faceY) / faceW) * S, L = d => d / faceW * S;
  const ell = (c, x, y, rx, ry, rot = 0) => { c.beginPath(); c.ellipse(x, y, Math.max(.5, rx), Math.max(.5, ry), rot, 0, Math.PI * 2); c.fill(); };
  for (const d of decals) {
    if (d.kind === 'eyes') {
      for (const side of [-1, 1]) {
        const cx = X(side * R * d.spread), cy = Y(d.y), ew = L(R * .34 * d.size), eh = L(R * .42 * d.size);
        const tilt = { fierce: .38, sly: side > 0 ? .28 : -.08, calm: 0, kind: -.18, glow: .32 }[d.style] ?? -.12;
        if (d.style === 'glow') {
          g.fillStyle = '#140c18'; ell(g, cx, cy, ew * .62, eh * .3, -side * .3);
          g.fillStyle = d.glow; e.fillStyle = '#fff';
          ell(g, cx, cy, ew * .46, eh * .19, -side * .3); ell(e, cx, cy, ew * .46, eh * .19, -side * .3);
        } else {
          // Paint in eye-local coordinates, mirrored at the bridge. Eyelids
          // follow the expression, while both eyes reflect the same key light.
          g.save(); g.translate(cx,cy); g.scale(ew*side, eh);
          g.rotate(-tilt*.48);
          const arch = d.style === 'fierce' ? -.36 : -.51;
          const lid = () => {
            g.beginPath(); g.moveTo(-.54,.08);
            g.quadraticCurveTo(-.46,arch-.02,.02,arch);
            g.quadraticCurveTo(.53,arch-.03,.54,.01);
            g.quadraticCurveTo(.45,.47,.03,.47);
            g.quadraticCurveTo(-.48,.46,-.54,.08);
          };
          const white = g.createLinearGradient(0,-.37,0,.39);
          white.addColorStop(0,'#ac92a4'); white.addColorStop(.37,'#fff9ef'); white.addColorStop(1,'#fff6df');
          lid(); g.fillStyle=white; g.fill();
          g.lineWidth=.045; g.strokeStyle='#6c382f'; g.stroke();
          g.save(); g.clip();
          const oval = (paint,x,y,w,h) => {
            g.fillStyle=paint; g.beginPath(); g.ellipse(x,y,w,h,0,0,Math.PI*2); g.fill();
          };
          const grad = g.createLinearGradient(0,-.36,0,.42);
          grad.addColorStop(0,'#221321'); grad.addColorStop(.54,d.color);
          grad.addColorStop(1,d.color === '#1d1a22' ? '#ac6b3d' : hexRgb(d.color,1.65));
          oval('#24111a',-.035,-.017,.355,.464);
          oval(grad,-.035,-.017,.313,.421);
          oval('#210f1a',-.045,-.081,.153,.273);
          oval('#ffffff',-.044-side*.147,-.149,.102,.087);
          oval('#fff5d4',.095,.262,.05,.034);
          g.restore();
          g.fillStyle='#2a1421';
          g.beginPath(); g.moveTo(-.59,-.03);
          g.quadraticCurveTo(-.48,arch-.15,.034,arch-.127);
          g.quadraticCurveTo(.51,arch-.17,.711,arch-.083);
          g.lineTo(.527,arch+.05); g.lineTo(.678,arch+.087);
          g.lineTo(.53,.13); g.quadraticCurveTo(.41,arch-.074,.022,arch+.008);
          g.quadraticCurveTo(-.43,arch-.014,-.59,.115); g.fill();
          g.restore();
        }
        g.save(); g.translate(cx,cy-eh*.61); g.scale(ew*side,eh); g.rotate(-tilt);
        g.fillStyle = d.brow;
        g.beginPath(); g.moveTo(-.6,0); g.quadraticCurveTo(.04,-.32,.65,.016);
        g.quadraticCurveTo(.05,-.107,-.54,.107); g.fill(); g.restore();
      }
      if (d.style !== 'glow') {
        for (const side of [-1,1]) {
          const x = X(side*.54*R), y = Y(d.y-R*.289);
          const blush = g.createRadialGradient(x,y,0,x,y,L(R*.215));
          blush.addColorStop(0,'#ec633c55'); blush.addColorStop(1,'#ed462500');
          g.fillStyle=blush; ell(g,x,y,L(R*.23),L(R*.14));
        }
      }
    } else if (d.kind === 'mouth') {
      const mx = X(0), my = Y(d.y), mw = L(R * (d.grin ? .5 : .26));
      g.strokeStyle = '#4a1820'; g.lineWidth = Math.max(1.2, L(R * .045)); g.lineCap = 'round';
      g.fillStyle = 'rgba(139,57,27,.42)';
      g.beginPath(); g.moveTo(mx-L(R*.056),my-L(R*.147)); g.lineTo(mx+L(R*.05),my-L(R*.144));
      g.lineTo(mx-L(R*.02),my-L(R*.21)); g.fill();
      if (d.determined) {
        g.beginPath(); g.moveTo(mx-mw*.49,my); g.quadraticCurveTo(mx,my-mw*.19,mx+mw*.49,my); g.stroke();
      } else if (d.grin) {
        g.fillStyle = '#3a1418'; g.beginPath(); g.ellipse(mx, my - mw * .08, mw * .5, mw * .32, 0, 0, Math.PI); g.fill();
        g.fillStyle = '#fbf7ee'; g.fillRect(mx - mw * .4, my - mw * .08, mw * .8, mw * .1);
      } else {
        g.beginPath(); g.moveTo(mx - mw * .5, my - mw * .05); g.quadraticCurveTo(mx, my + mw * .18, mx + mw * .5, my - mw * .05); g.stroke();
      }
      if (d.fangs) { g.fillStyle = '#fff'; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(mx + sx * mw * .2, my); g.lineTo(mx + sx * mw * .34, my); g.lineTo(mx + sx * mw * .27, my + mw * .3); g.fill(); } }
    }
  }
  const texture = c => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    // Soft, bilinear-filtered texels (three.js LinearFilter, 1006), like the era's hardware.
    t.magFilter = t.minFilter = 1006; t.generateMipmaps = false;
    return t;
  };
  tmpC.set(decals[0].skin);
  const face = { map: texture(color), lit: texture(lit), faceW, faceY, skin: new THREE.Vector3(tmpC.r, tmpC.g, tmpC.b) };
  faceCache.set(key, face);
  return face;
}

// ----- materials -----
// Lambert lighting. Clothes, armor and hide are flat-shaded so every facet
// reads; the head stays smooth so its painted face does. Metal parts (the
// per-vertex 'shine' attribute) get a broad sheen.
export function figureMaterial({ ghost = false, face = null, team = '#fff4e0' } = {}) {
  const teamColor = new THREE.Color(team);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: ghost ? .72 : 1, side: THREE.DoubleSide, flatShading: !face });
  material.onBeforeCompile = shader => {
    shader.uniforms.uTeam = { value: teamColor };
    if (face) Object.assign(shader.uniforms, { faceMap: { value: face.map }, faceLit: { value: face.lit }, faceW: { value: face.faceW }, faceY: { value: face.faceY }, faceSkin: { value: face.skin } });
    shader.vertexShader = 'attribute float shine;\nvarying float vShine;\nvarying vec3 vLocal;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vShine = shine;\n  vLocal = position;');
    shader.fragmentShader = 'varying float vShine;\nvarying vec3 vLocal;\nuniform vec3 uTeam;\n'
      + (face ? 'uniform sampler2D faceMap; uniform sampler2D faceLit; uniform float faceW; uniform float faceY; uniform vec3 faceSkin;\n' : '')
      + shader.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
  float faceA = 0.0, faceE = 0.0;
  ${face ? `if (vLocal.z > 0.0) {
    vec2 fuv = vec2(vLocal.x / faceW + .5, (vLocal.y - faceY) / faceW + .5);
    float skin = step(distance(normalize(vColor.rgb + 1e-4), normalize(faceSkin + 1e-4)), .07);
    if (skin > .5 && fuv.x > 0.0 && fuv.x < 1.0 && fuv.y > 0.0 && fuv.y < 1.0) {
      vec4 paint = texture2D(faceMap, fuv);
      faceA = paint.a; faceE = texture2D(faceLit, fuv).r;
      diffuseColor.rgb = mix(diffuseColor.rgb, paint.rgb, paint.a);
    }
  }` : ''}`)
        .replace('#include <opaque_fragment>', `{
    vec3 viewDir = normalize( vViewPosition );
    vec3 halfDir = normalize( viewDir + normalize( vec3( 0.35, 0.8, 0.45 ) ) );
    float ndh = max( dot( normal, halfDir ), 0.0 );
    outgoingLight += diffuseColor.rgb * pow( ndh, 6.0 ) * vShine * 0.4 + vec3( 1.0, 0.96, 0.86 ) * pow( ndh, 40.0 ) * vShine * 0.35;
    // A painted face reads flat-lit; catchlights and glowing eyes are full bright.
    outgoingLight = mix( outgoingLight, diffuseColor.rgb * 1.05, faceA * 0.45 );
    outgoingLight = mix( outgoingLight, diffuseColor.rgb * 1.6, faceE );
    // Inverted-hull style rim: a dark edge, then a thin team-colored fresnel so
    // your side and the enemy side separate without a second mesh.
    float fres = pow( 1.0 - clamp( abs( dot( normalize( normal ), viewDir ) ), 0.0, 1.0 ), 1.7 );
    outgoingLight = mix( outgoingLight, vec3( 0.03, 0.018, 0.04 ), smoothstep( 0.12, 0.7, fres ) * 0.88 );
    outgoingLight += uTeam * smoothstep( 0.42, 0.95, fres ) * 0.7;
  }
  #include <opaque_fragment>`);
  };
  material.forceSinglePass = true;
  material.customProgramCacheKey = () => 'figure-rim-1' + (face ? '-face' : '');
  return material;
}

// ----- one draw per figure -----
// A figure is a tree of bones, each with its own merged part. Drawn one mesh per
// bone that is ~8 draw calls (and as many shadow draws) per figure. Instead the
// parts are baked once per blueprint into one geometry in the root's space, each
// vertex tagged with its bone, and drawn as a rigid skin: the renderer's skinning
// path moves every vertex by its own bone's matrix, so the figure poses exactly
// as before in one draw (plus one for its glow). Faces keep their own mesh, since
// their painted texture reads bone-local positions. ?parts=1 turns batching off.
const FLOAT = 1015; // THREE.FloatType (not in the tree-shaken bundle)
let batching = !(typeof location !== 'undefined' && /[?&]parts=1(&|$)/.test(location.search || ''));
export function setFigureBatching(on) { batching = !!on; }

// The bone texture the renderer's skinning shader reads, filled from the bones'
// world matrices once per frame (the renderer calls update()).
class RigidSkeleton {
  constructor(bones, boneInverses) {
    this.bones = bones;
    this.boneInverses = boneInverses;
    this.boneMatrices = new Float32Array(bones.length * 16);
    this.boneTexture = null;
  }
  computeBoneTexture() {
    const size = Math.max(4, Math.ceil(Math.sqrt(this.bones.length * 4) / 4) * 4);
    const data = new Float32Array(size * size * 4);
    data.set(this.boneMatrices);
    this.boneMatrices = data;
    this.boneTexture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, FLOAT);
    this.boneTexture.needsUpdate = true;
    return this;
  }
  update() {
    const out = this.boneMatrices;
    for (let i = 0; i < this.bones.length; i++) tmpM.multiplyMatrices(this.bones[i].matrixWorld, this.boneInverses[i]).toArray(out, i * 16);
    if (this.boneTexture) this.boneTexture.needsUpdate = true;
  }
  dispose() { if (this.boneTexture) { this.boneTexture.dispose(); this.boneTexture = null; } }
}

// A Mesh the renderer draws through its skinning path ('attached' bind mode).
class RigidSkin extends THREE.Mesh {
  constructor(geometry, material, skeleton) {
    super(geometry, material);
    this.isSkinnedMesh = true;
    this.type = 'SkinnedMesh';
    this.bindMode = 'attached';
    this.bindMatrix = new THREE.Matrix4();
    this.bindMatrixInverse = new THREE.Matrix4();
    this.skeleton = skeleton;
    // Parts swing past the rest pose's bounds; figures are always on the board.
    this.frustumCulled = false;
  }
  bind(matrix) { this.bindMatrix.copy(matrix); this.bindMatrixInverse.copy(matrix).invert(); }
  updateMatrixWorld(force) { super.updateMatrixWorld(force); this.bindMatrixInverse.copy(this.matrixWorld).invert(); }
}

// Each bone's rest transform below the root (the root's own transform left out).
// Bones only move and turn (no scale), so normals turn with the same matrix.
function restMatrices(bones) {
  const index = new Map(bones.map((bone, i) => [bone.name, i]));
  return bones.map(() => new THREE.Matrix4()).map((m, i, all) => {
    const bone = bones[i];
    if (!bone.parent) return m;
    tmpE.set(...(bone.rot || [0, 0, 0]));
    m.compose(tmpP.set(...bone.pos), tmpQ.setFromEuler(tmpE), tmpS.set(1, 1, 1));
    return m.premultiply(all[index.get(bone.parent)]);
  });
}

// The baked batch for one blueprint: body (all solid parts but faces) and glow,
// each with skinIndex/skinWeight. Null when it would not save a draw.
function batchFor(blueprint, faced) {
  if (blueprint.batch !== undefined) return blueprint.batch;
  const bones = blueprint.bones;
  let batch = null;
  if (bones.length > 1 && !bones[0].parent && bones.slice(1).every(bone => bone.parent)) {
    const rest = restMatrices(bones);
    const bake = (pick, withNormals) => {
      const list = bones.map((bone, i) => [pick(bone), i]).filter(([geo]) => geo);
      if (list.length < 2) return null;
      let total = 0, indexCount = 0;
      for (const [geo] of list) { total += geo.attributes.position.count; indexCount += geo.index ? geo.index.count : geo.attributes.position.count; }
      const position = new Float32Array(total * 3), color = new Float32Array(total * 3);
      const normal = withNormals ? new Float32Array(total * 3) : null;
      const shine = list.some(([geo]) => geo.attributes.shine) ? new Float32Array(total) : null;
      const skinIndex = new Uint16Array(total * 4), skinWeight = new Uint8Array(total * 4);
      const index = new (total > 65535 ? Uint32Array : Uint16Array)(indexCount);
      const v = new THREE.Vector3();
      let offset = 0, at = 0;
      for (const [geo, bone] of list) {
        const m = rest[bone], count = geo.attributes.position.count;
        const src = geo.attributes.position.array, nor = geo.attributes.normal?.array;
        for (let k = 0; k < count; k++) {
          v.fromArray(src, k * 3).applyMatrix4(m).toArray(position, (offset + k) * 3);
          if (normal && nor) v.fromArray(nor, k * 3).transformDirection(m).toArray(normal, (offset + k) * 3);
          skinIndex[(offset + k) * 4] = bone;
          skinWeight[(offset + k) * 4] = 255;
        }
        color.set(geo.attributes.color.array, offset * 3);
        if (shine && geo.attributes.shine) shine.set(geo.attributes.shine.array, offset);
        if (geo.index) for (let k = 0; k < geo.index.count; k++) index[at++] = geo.index.array[k] + offset;
        else for (let k = 0; k < count; k++) index[at++] = k + offset;
        offset += count;
      }
      const out = new THREE.BufferGeometry();
      out.setAttribute('position', new THREE.BufferAttribute(position, 3));
      if (normal) out.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      out.setAttribute('color', new THREE.BufferAttribute(color, 3));
      if (shine) out.setAttribute('shine', new THREE.BufferAttribute(shine, 1));
      out.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
      out.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4, true));
      out.setIndex(new THREE.BufferAttribute(index, 1));
      out.computeBoundingSphere();
      return { geometry: out, bones: list.map(([, bone]) => bone) };
    };
    const body = bake(bone => faced.has(bone.name) ? null : bone.solid, true);
    const glow = bake(bone => bone.glow, false);
    if (body || glow) batch = { body, glow };
  }
  blueprint.batch = batch;
  return batch;
}

// Do a blueprint's one-time work (its batch and painted faces) ahead of need,
// so a figure that appears mid-fight costs no build on that frame.
export function prepareFigure(blueprint) {
  const faces = {};
  for (const decal of blueprint.decals || []) (faces[decal.bone] ||= []).push(decal);
  for (const list of Object.values(faces)) paintFace(list);
  if (batching) batchFor(blueprint, new Set(Object.keys(faces)));
  return blueprint;
}

// A live rig: a tree of groups whose meshes share the cached geometry.
export function instantiate(blueprint, { shadows = true, team = '#fff4e0' } = {}) {
  const ghost = !!blueprint.spec.ghost;
  const material = figureMaterial({ ghost, team });
  const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true });
  const materials = [material];
  const faces = {};
  for (const decal of blueprint.decals || []) (faces[decal.bone] ||= []).push(decal);
  const bones = {};
  const batch = batching ? batchFor(blueprint, new Set(Object.keys(faces))) : null;
  const order = [];
  for (const bone of blueprint.bones) {
    const group = new THREE.Group();
    group.position.set(...bone.pos);
    if (bone.rot) group.rotation.set(...bone.rot);
    group.userData.rest = group.position.clone();
    bones[bone.name] = group;
    order.push(group);
    if (bone.solid && !(batch?.body && !faces[bone.name])) {
      const face = faces[bone.name] ? paintFace(faces[bone.name]) : null;
      let skin = material;
      if (face) { skin = figureMaterial({ ghost, face, team }); materials.push(skin); }
      const mesh = new THREE.Mesh(bone.solid, skin);
      mesh.castShadow = shadows;
      group.add(mesh);
    }
    if (bone.glow && !batch?.glow) group.add(new THREE.Mesh(bone.glow, glowMaterial));
    if (bone.parent) bones[bone.parent].add(group);
  }
  const root = order[0];
  const skeletons = [];
  if (batch) {
    root.updateMatrixWorld(true);
    // Body and glow share one skeleton, so the bones upload once per frame.
    const skeleton = new RigidSkeleton(order, order.map(group => new THREE.Matrix4().copy(group.matrixWorld).invert()));
    skeletons.push(skeleton);
    for (const [part, mat, castShadow] of [[batch.body, material, shadows], [batch.glow, glowMaterial, false]]) {
      if (!part) continue;
      const mesh = new RigidSkin(part.geometry, mat, skeleton);
      mesh.castShadow = castShadow;
      root.add(mesh);
      mesh.updateMatrixWorld(true);
      mesh.bind(mesh.matrixWorld);
    }
  }
  const action = { attack: 1, hit: 0, cast: 0, cheer: 0, walking: 0, phase: 0 };
  const curve = { wind: 0, strike: 0, impact: 0 };
  return { root: bones.root, action, curve, bones, material, materials, glowMaterial, skeletons, spec: blueprint.spec, dims: blueprint.dims, ghost };
}

export function setRigOpacity(rig, value) {
  const base = rig.ghost ? .72 : 1;
  for (const material of rig.materials) material.opacity = base * value;
  rig.glowMaterial.opacity = value;
}

// The white hit flash, on every lit material of the rig.
export function flashRig(rig, amount) {
  for (const material of rig.materials) material.emissive.setRGB(amount * .9, amount * .8, amount * .7);
}

export function disposeRig(rig) {
  for (const material of rig.materials) material.dispose();
  rig.glowMaterial.dispose();
  for (const skeleton of rig.skeletons || []) skeleton.dispose();
}

// ----- animation -----
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const outBack = t => { const s = 1.7; t -= 1; return t * t * ((s + 1) * t + s) + 1; };
function set(bone, x = 0, y = 0, z = 0) { if (bone) bone.rotation.set(x, y, z); }
// Attack phases: anticipation, a fast strike, then recovery.
export function attackCurve(p, curve = {}) {
  if (p >= 1 || p < 0) {
    curve.wind = curve.strike = curve.impact = 0;
    return curve;
  }
  const wind = p < .42 ? ease(p / .42) : p < .55 ? 1 - ease((p - .42) / .13) : 0;
  const strike = p < .42 ? 0 : p < .55 ? outBack(Math.min(1, (p - .42) / .13)) : 1 - ease((p - .55) / .45);
  const impact = p > .5 && p < .7 ? 1 - Math.abs(p - .6) / .1 : 0;
  curve.wind = wind; curve.strike = strike; curve.impact = impact;
  return curve;
}

const GAITS = {
  quick: { f: 15, amp: .75, bounce: .06 }, march: { f: 10, amp: .55, bounce: .035 }, stomp: { f: 7, amp: .45, bounce: .03 },
  shamble: { f: 6, amp: .5, bounce: .03 }, prowl: { f: 11, amp: .6, bounce: .03 }, glide: { f: 8, amp: .3, bounce: 0 },
  scurry: { f: 20, amp: .6, bounce: .04 }, gallop: { f: 12, amp: .7, bounce: .06 }, skitter: { f: 16, amp: .4, bounce: .02 },
  slither: { f: 8, amp: .4, bounce: 0 },
};

const WING_POSES = [['wingL', -1, 1], ['wingR', 1, 1], ['wingL2', -1, .7], ['wingR2', 1, .7]];
const ARM_POSES = {
  rest: [-.3, -1.6, .2],
  swing: [-.3, -2.7, .35],
  chop: [-.3, -2.7, .45],
  slam: [-.3, -2.9, .5],
  thrust: [-1.25, -.9, -1.55],
  stab: [-.6, -.3, -1.4],
  claw: [-.4, -2.2, .2],
  cast: [-.35, -1.0, -1.5],
  sting: [-.3, -1.2, -.6]
};

// Each arena actor owns its action state. A reduced-motion viewer still sees
// targeting, spell colors and health changes with a steady neutral silhouette.
export function poseActor(actor, t, hit, cast, cheer, motion) {
  const action = actor.rig.action;
  action.phase = actor.phase;
  action.attack = motion ? actor.attack : 1;
  action.hit = motion ? hit : 0;
  action.cast = motion ? cast : 0;
  action.walking = motion ? actor.walking : 0;
  action.cheer = motion && !actor.commander ? cheer : 0;
  pose(actor.rig, action, motion ? t : 0);
  if (motion) choreograph(actor, t, cast, cheer);
}

// Pose a rig for one frame. a = { attack (0..1, 1 = idle), hit, cast, walking, phase, cheer, look, lift }.
export function pose(rig, a, t) {
  const B = rig.bones, S = rig.spec;
  const gait = GAITS[S.gait] || GAITS.march;
  const phase = t * 2 + a.phase;
  const breath = Math.sin(phase);
  const curve = attackCurve(a.attack, rig.curve);
  const { wind, strike, impact } = curve;
  const walk = a.walking, cast = a.cast, hit = a.hit, cheer = a.cheer || 0;
  const step = Math.sin(t * gait.f + a.phase);
  const flying = S.flying;
  // a.lift scales the hover (the menu pedestal keeps fliers close to it).
  const hover = flying ? (.28 + Math.sin(t * 2.2 + a.phase) * .06) * (a.lift ?? 1) : 0;
  const bodyRest = B.body.userData.rest;
  // Root: squash on hit and impact, hop when cheering.
  const squash = hit * .1 + impact * .04;
  rig.root.scale.set(1 + squash * .6, 1 - squash, 1 + squash * .6);
  B.body.position.y = bodyRest.y + hover + breath * .01 + Math.abs(step) * gait.bounce * walk + Math.abs(Math.sin(t * 9)) * .12 * cheer;
  B.body.position.z = bodyRest.z;
  let lean = -hit * .3 + strike * .18 - wind * .08;
  if (S.gait === 'shamble') lean += .12 + Math.sin(t * 3 + a.phase) * .04;
  if (S.gait === 'prowl' || S.gait === 'scurry') lean += .1;
  B.body.rotation.set(lean, 0, (S.gait === 'stomp' || S.gait === 'shamble' ? Math.sin(t * gait.f * .5 + a.phase) * .06 * walk : 0) + Math.sin(phase * .5) * .012);
  if (S.plan === 'thopter') return poseThopter(B, t, a, wind, strike);
  const kind = S.attack;
  if (B.torso) {
    let twist = 0, bend = 0;
    if (kind === 'swing' || kind === 'chop' || kind === 'slam') { twist = wind * .45 - strike * .4; bend = strike * .25 - wind * .1; }
    else if (kind === 'thrust' || kind === 'stab') { twist = wind * .3 - strike * .2; bend = strike * .15; }
    else if (kind === 'cast') { bend = -cast * .12 - wind * .1 + strike * .1; }
    else if (kind === 'claw') { bend = strike * .3 - wind * .15; }
    B.torso.rotation.set(bend + (S.build === 'fat' ? .05 : 0), twist + Math.sin(phase * .4) * .04, 0);
    B.torso.scale.y = 1 + breath * .018;
  }
  const headBone = B.head2 || B.head;
  if (headBone && !B.neck0) headBone.rotation.set(-hit * .25 + Math.sin(phase * .7) * .04 - cheer * .3, Math.sin(phase * .27) * .22 * (1 - wind) + (a.look || 0), Math.sin(phase * .19) * .05);
  // Arms.
  if (B.armR) {
    const [rest, up, down] = ARM_POSES[kind] || ARM_POSES.rest;
    let r = rest + (up - rest) * wind + (down - rest) * strike * (1 - wind);
    let l = -.25;
    if (kind === 'cast') { r = rest - cast * 1.1 + (up - rest) * wind + (down - rest) * strike; l = -.3 - cast * 1.2 - wind * .8 - strike * .9; }
    if (kind === 'claw' || kind === 'slam') l = r;
    if (kind === 'chop' && S.offhand === 'axe') l = rest + (up - rest) * strike + (down - rest) * wind;
    const sway = walk * step * gait.amp * .7;
    r += sway + breath * .03; l -= sway - breath * .03;
    if (S.gait === 'shamble') { r = Math.min(r, -1.2); l = Math.min(l, -1.1); }
    if (cheer) { r = -2.8 + Math.sin(t * 9) * .2; l = -2.8 - Math.sin(t * 9) * .2; }
    set(B.armR, r, 0, -.12 - (kind === 'thrust' ? strike * .1 : 0));
    set(B.armL, l - (S.offhand === 'shield' ? hit * .9 : 0), 0, .12);
    if (kind === 'thrust' || kind === 'stab') B.armR.position.z = B.armR.userData.rest.z + strike * .14 - wind * .08;
  }
  if (B.armR && !B.ember) {
    // Let the hands clear the body; tall accessories frame the face.
    const tall = ['staff','lance','spear','rapier'].includes(S.weapon);
    B.armR.rotation.z += (tall ? -.089 : .31) * (1 - strike);
    B.armR.position.x = B.armR.userData.rest.x + (tall ? .039 : 0) * (1 - strike);
    B.armL.rotation.z -= .31 * (1 - strike);
  }
  if (S.attack === 'thrust' && B.armR) B.armR.rotation.y += .52 * (1 - strike) * (1 - walk);
  if (B.legL && B.torso && !B.ember) {
    B.legL.position.x = B.legL.userData.rest.x - .009;
    B.legR.position.x = B.legR.userData.rest.x + .009;
  }
  // Legs.
  if (B.legL) { set(B.legL, step * gait.amp * walk + (S.gait === 'shamble' ? Math.max(0, step) * .3 * walk : 0), 0, 0); set(B.legR, -step * gait.amp * walk, 0, 0); }
  if (B.legFL) {
    const g = Math.max(walk, kind === 'gore' || kind === 'bite' || kind === 'claw' ? strike * .6 : 0) * gait.amp;
    const s2 = S.gait === 'gallop' ? Math.sin(t * gait.f + a.phase + 1) : -step;
    set(B.legFL, step * g - strike * (kind === 'claw' ? .9 : 0), 0, 0); set(B.legBR, step * g, 0, 0);
    set(B.legFR, s2 * g - strike * (kind === 'claw' ? .7 : 0), 0, 0); set(B.legBL, s2 * g, 0, 0);
  }
  if (B.sparkR || B.sparkL) {
    for (const spark of [B.sparkR,B.sparkL]) if (spark) {
      const scale = .83 + .09*Math.sin(t*11+a.phase) + cast*.44;
      spark.scale.set(.87,scale,.87);
      spark.rotation.x = -spark.parent.rotation.x - B.torso.rotation.x;
    }
  }
  if (B.ember) posePyromancer(B, t, breath, curve, a);
  // Heads on necks and beasts: bite, gore, breath.
  if (B.neck0) {
    const rear = kind === 'breath' ? wind * .6 + cast * .3 : wind * .35;
    const lunge = strike * (kind === 'breath' ? .55 : .7);
    set(B.neck0, -rear + lunge * .6 + Math.sin(phase) * .04, Math.sin(phase * .4) * .12, 0);
    set(B.neck1, -rear * .5 + lunge * .4, 0, 0);
    if (B.head && B.neck1) set(B.head, rear * .3 - lunge * .2 + Math.sin(phase * .7) * .05, Math.sin(phase * .3) * .1, 0);
  } else if (B.head && !B.armR && !B.seg0) {
    const pull = kind === 'gore' ? wind * .45 : -wind * .3;
    set(B.head, pull - strike * (kind === 'gore' ? .6 : -.25) - hit * .2 + Math.sin(phase * .7) * .04, Math.sin(phase * .3) * .18 * (1 - wind), 0);
  }
  if (B.jaw) set(B.jaw, Math.max(strike, kind === 'breath' ? Math.max(cast, strike) : 0) * .6 + (Math.sin(phase * .5) > .95 ? .15 : 0), 0, 0);
  // Wings.
  const flapRate = S.plan === 'bird' || S.plan === 'fish' ? 9 : 4.5;
  const flap = flying ? Math.sin(t * flapRate + a.phase) * .55 + wind * .3 : Math.sin(phase) * .06 - .3;
  for (const [name, side, scale] of WING_POSES) {
    if (B[name]) set(B[name], 0, side * (S.plan === 'biped' ? .85 : .45) * (flying ? 1 : 1.4), side * (flap * scale + .1));
  }
  if (B.cape) set(B.cape, .12 + walk * .25 + Math.sin(phase * 1.3) * .04 + hit * .2, 0, 0);
  if (B.tail0) set(B.tail0, Math.sin(phase * .8) * .08 + (kind === 'sting' ? -wind * .7 + strike * .9 : 0), Math.sin(t * 2.6 + a.phase) * .3, 0);
  if (B.tail1) set(B.tail1, 0, Math.sin(t * 2.6 + a.phase - 1) * .35, 0);
  if (B.seg0) for (let i = 0; B['seg' + i]; i++) {
    set(B['seg' + i], Math.sin(t * 2 + i * .9 + a.phase) * .1 + (i > 2 ? strike * .3 - wind * .2 : 0), 0, Math.sin(t * 1.5 + i * .7 + a.phase) * .14);
  }
  if (B['spider1-0']) for (const side of [-1, 1]) for (let i = 0; i < 3; i++) {
    const leg = B['spider' + side + '-' + i];
    if (leg) set(leg, Math.sin(t * gait.f + i * 2.1 + (side > 0 ? 1 : 0)) * .25 * walk, side * Math.sin(phase + i) * .05, 0);
  }
}

// The point a projectile or effect comes from, in the rig's root space.
export function muzzle(rig) {
  const S = rig.spec, d = rig.dims;
  if (S.plan === 'thopter') return rig.root.worldToLocal(rig.bones.body.localToWorld(V3(0, 0, .45)));
  if (rig.bones.ember) return rig.root.worldToLocal(rig.bones.ember.localToWorld(V3(0, .1, 0)));
  if (S.plan === 'drake' || S.plan === 'serpent' || S.plan === 'bird' || S.plan === 'fish' || S.plan === 'jelly') return V3(0, d.headY, .45);
  if (S.weapon === 'staff') return V3(.25, d.headY + .15, .1);
  if (S.weapon === 'crossbow') return V3(.22, d.headY * .5, .6);
  return V3(.2, d.headY * .75, .25);
}
