// The Planar Gate (Mana Legends 2.8): a low-poly stone gate around a swirling
// portal, and the models of what comes through it.
//
// Opening it is one sequence, played by update() each frame:
//   roll   the portal and the gate's runes flash through the rarities, fast at
//          first and slowing down until they settle on the one that was hit;
//   crack  the portal swells and the orbiting shards whirl in;
//   burst  a flash, and beams of the rarity's color shine out of the portal;
//   reward the reward rises out of the portal and turns in the light.
// Under reduced motion the gate skips straight to the reward, beams still.
//
// Built with the creatures' kit (figures.mjs), in the same flat-shaded low-poly
// style as the figures and the artifacts. Original models, built from code.
import * as THREE from '../vendor/three.mjs';
import { blueprintFor, disposeRig, instantiate, pose, propBlueprint, triangleCount } from './figures.mjs';
import { slab } from './artifact-models.mjs';

export const RARITY_LOOK = {
  common: { color: '#d3dce8', beams: 6, sparks: 18 },
  rare: { color: '#4aa8ff', beams: 10, sparks: 34 },
  mythic: { color: '#ff7a2a', beams: 14, sparks: 52 },
  legendary: { color: '#ffd24a', beams: 20, sparks: 80 },
};
const ORDER = ['common', 'rare', 'mythic', 'legendary'];
const IDLE = '#a27cff';
// The portal fills the arch: a window from the platform up to the spring of
// the arch, capped by a half circle.
export const PORTAL = { bottom: .5, spring: 2.32, half: .88 };
const CENTER = new THREE.Vector3(0, 1.62, .02);

// ----- models -----
const ARCH = { cy: 2.32, R: 1.1, n: 11 };
function buildGate(k, P) {
  const stone = '#6f6688', pale = '#9d93b8', dark = '#3a3350', gold = '#e6b65c', rune = '#ffffff';
  // Three stepped hexagonal tiers.
  k.add('root', P.cyl(1.78, 1.9, .2, 6), dark, { p: [0, .1, 0], r: [0, Math.PI / 6, 0] });
  k.add('root', P.cyl(1.5, 1.62, .16, 6), stone, { p: [0, .28, 0], r: [0, Math.PI / 6, 0] });
  k.add('root', P.cyl(1.24, 1.32, .12, 6), pale, { p: [0, .42, 0], r: [0, Math.PI / 6, 0] });
  // Glowing rune studs around the top tier.
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    k.add('root', P.box(.1, .03, .1), rune, { p: [Math.cos(a) * 1.42, .37, Math.sin(a) * 1.42], r: [0, -a + Math.PI / 4, 0], glow: true });
  }
  for (const sx of [-1, 1]) {
    const x = sx * 1.1;
    k.add('root', P.box(.5, .24, .5), dark, { p: [x, .6, 0] });
    k.add('root', P.box(.36, 1.56, .36), stone, { p: [x, 1.5, 0] });
    k.add('root', P.box(.48, .18, .48), pale, { p: [x, 2.33, 0] });
    for (const y of [.8, 2.18]) k.add('root', P.box(.39, .06, .39), gold, { p: [x, y, 0], shine: .7 });
    // Three rune slots up the front of each pillar.
    for (let i = 0; i < 3; i++) {
      k.add('root', P.box(.16, .24, .02), dark, { p: [x, 1.08 + i * .42, .18] });
      k.add('root', P.box(.08, .16, .03), rune, { p: [x, 1.08 + i * .42, .19], glow: true });
    }
    // A finial beside the arch.
    k.add('root', P.cone(.12, .3, 4), gold, { p: [sx * 1.42, 2.6, 0], shine: .6 });
  }
  // The arch: wedge stones on a half circle, a gold band inside and a keystone.
  const { cy, R, n } = ARCH;
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (i + .5) / n;
    // Neighbouring wedges overlap at the joints, so alternate their depth:
    // two coplanar faces would flicker in a sawtooth (z-fighting).
    k.add('root', P.box(.36, .33, i % 2 ? .42 : .45), i % 2 ? stone : pale, { p: [Math.cos(a) * R, cy + Math.sin(a) * R, 0], r: [0, 0, a - Math.PI / 2] });
    k.add('root', P.box(.08, .05, .02), rune, { p: [Math.cos(a) * (R - .2), cy + Math.sin(a) * (R - .2), .2], r: [0, 0, a - Math.PI / 2], glow: true });
  }
  k.add('root', P.torus(R - .215, .035, 3, 12, Math.PI), gold, { p: [0, cy, 0], shine: .7, thin: true });
  k.add('root', P.box(.42, .5, .48), gold, { p: [0, cy + R + .06, 0], shine: .5 });
  k.add('root', P.gem(.17), rune, { p: [0, cy + R + .08, .25], s: [1, 1.3, .5], glow: true });
  for (const sx of [-1, 1]) k.add('root', P.cone(.07, .24, 4), gold, { p: [sx * .18, cy + R + .38, 0], r: [0, 0, -sx * .35], shine: .6 });
  k.add('root', P.cone(.09, .34, 4), gold, { p: [0, cy + R + .44, 0], shine: .6 });
}
function buildShard(k, P) {
  k.add('root', P.gem(.16), '#8d80b4', { s: [.75, 1.7, .75] });
  k.add('root', P.torus(.1, .02, 3, 6), '#e6b65c', { r: [Math.PI / 2, 0, 0], shine: .6, thin: true });
  k.add('root', P.box(.03, .12, .03), '#ffffff', { p: [0, 0, .1], glow: true });
}
export function gateBlueprint() { return propBlueprint('gate:arch', buildGate); }
export function shardBlueprint() { return propBlueprint('gate:shard', buildShard); }

// Rewards. A rim is the base your figures stand on; a title is a banner; an
// arena is a floating island of it; a commander is its own figure.
function rimBuild(color) {
  return (k, P) => {
    k.add('root', P.cyl(.5, .56, .14, 24), '#2c2838', { p: [0, .07, 0] });
    k.add('root', P.cyl(.44, .44, .02, 24), '#4a4262', { p: [0, .15, 0] });
    k.add('root', P.torus(.52, .06, 6, 24), color, { p: [0, .15, 0], r: [Math.PI / 2, 0, 0], shine: .8 });
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      k.add('root', P.gem(.05), color, { p: [Math.cos(a) * .56, .07, Math.sin(a) * .56], glow: true });
    }
    k.add('root', P.box(.14, .02, .14), color, { p: [0, .17, 0], r: [0, Math.PI / 4, 0], glow: true });
  };
}
// A board color: a 3x3 corner of the field in its two tones with lit
// lozenges, on a stone frame, tipped back so it reads from the front.
function boardBuild(colors, accent) {
  const tilt = .95, cos = Math.cos(tilt), sin = Math.sin(tilt), lift = .62;
  const at = (x, y, z) => [x, lift + y * cos - z * sin, y * sin + z * cos];
  const dark = hex => '#' + new THREE.Color(hex).multiplyScalar(.71).getHexString();
  return (k, P) => {
    k.add('root', P.box(1.12, .1, 1.12), '#3a3248', { p: at(0, -.02, 0), r: [tilt, 0, 0], grade: .3 });
    k.add('root', P.box(1.02, .06, 1.02), '#5a4e6e', { p: at(0, .04, 0), r: [tilt, 0, 0] });
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const tone = colors[(i + j) % 2], x = (i - 1) * .32, z = (j - 1) * .32;
      k.add('root', P.box(.3, .05, .3), dark(tone), { p: at(x, .08, z), r: [tilt, 0, 0] });
      k.add('root', P.box(.27, .07, .27), tone, { p: at(x, .1, z), r: [tilt, 0, 0], grade: .25 });
      k.add('root', P.box(.07, .014, .07), accent, { p: at(x, .14, z), r: [tilt, Math.PI / 4, 0], glow: true });
    }
    for (const [x, z] of [[-.56, -.56], [.56, -.56], [-.56, .56], [.56, .56]]) k.add('root', P.gem(.06), accent, { p: at(x, .04, z), glow: true });
    k.add('root', P.cyl(.05, .07, .36, 8), '#3a3248', { p: [0, .18, -.05] });
  };
}
const CLOTH = { common: '#8a2f43', rare: '#2b4f98', mythic: '#9a3c16' };
function titleBuild(rarity) {
  return (k, P) => {
    const cloth = CLOTH[rarity] || CLOTH.common, gold = '#e6b65c';
    k.add('root', P.capsule(.03, 1.08), '#5a3a24', { p: [0, .56, 0] });
    k.add('root', P.gem(.07), gold, { p: [0, 1.17, 0], shine: .6 });
    k.add('root', P.box(.72, .05, .05), gold, { p: [0, 1.02, .04], shine: .6 });
    k.add('root', slab([[-.3, 0], [.3, 0], [.3, -.72], [0, -.56], [-.3, -.72]], .03), cloth, { p: [0, .99, .08], grade: .35 });
    k.add('root', slab([[-.3, 0], [.3, 0], [.3, -.05], [-.3, -.05]], .035), gold, { p: [0, .93, .08], shine: .5, thin: true });
    k.add('root', slab([[0, .12], [.09, 0], [0, -.12], [-.09, 0]], .04), '#ffe7a0', { p: [0, .62, .09], glow: true });
    for (const sx of [-1, 1]) k.add('root', P.sphere(.03), gold, { p: [sx * .36, 1.02, .04], shine: .6 });
  };
}
function islandBuild(arena) {
  return (k, P) => {
    const look = {
      dominaria: { top: '#6aa84f', soil: '#7a5a3a', rock: '#8a7a62' },
      innistrad: { top: '#4d5c4a', soil: '#3e3530', rock: '#6a6470' },
      zendikar: { top: '#86a45a', soil: '#8a6a44', rock: '#a08a6a' },
      ravnica: { top: '#6a6a72', soil: '#5a4a48', rock: '#7a7484' },
      kamigawa: { top: '#4a4a62', soil: '#3a3040', rock: '#5a5a74' },
      theros: { top: '#8aa060', soil: '#c8a878', rock: '#d8d4cc' },
    }[arena] || { top: '#6aa84f', soil: '#7a5a3a', rock: '#8a7a62' };
    k.add('root', P.cyl(.62, .58, .12, 7), look.top, { p: [0, .5, 0] });
    k.add('root', P.cyl(.58, .48, .14, 7), look.soil, { p: [0, .38, 0] });
    k.add('root', P.cone(.5, .46, 7), look.rock, { p: [0, .08, 0], r: [Math.PI, 0, 0] });
    k.add('root', P.rock(.12), look.rock, { p: [.28, .02, .18] });
    if (arena === 'innistrad') {
      for (const [x, z, h] of [[-.28, .12, .26], [-.02, .26, .2], [.3, -.05, .24]]) {
        k.add('root', P.box(.14, h, .05), '#8f8d9a', { p: [x, .56 + h / 2, z] });
        k.add('root', P.cyl(.07, .07, .05, 6), '#8f8d9a', { p: [x, .56 + h, z], r: [Math.PI / 2, 0, 0] });
      }
      k.add('root', P.cyl(.035, .05, .52, 5), '#3a2e2a', { p: [.08, .82, -.28] });
      k.add('root', P.cyl(.02, .025, .26, 4), '#3a2e2a', { p: [.18, 1.02, -.28], r: [0, 0, -.9] });
      k.add('root', P.box(.08, .1, .08), '#ffcf6a', { p: [-.4, .64, -.2], glow: true });
      k.add('root', P.sphere(.06), '#e8f0ff', { p: [.3, 1.18, -.2], glow: true });
    } else if (arena === 'ravnica') {
      for (const [x, z, h] of [[-.22, -.1, .34], [.06, -.22, .46], [.3, .02, .28]]) {
        k.add('root', P.box(.16, h, .14), '#9a8a80', { p: [x, .56 + h / 2, z] });
        k.add('root', P.cone(.13, .1, 4), '#4a5a78', { p: [x, .61 + h, z], r: [0, Math.PI / 4, 0] });
        k.add('root', P.box(.04, .05, .01), '#ffd27a', { p: [x, .6 + h * .6, z + .075], glow: true });
      }
    } else if (arena === 'kamigawa') {
      k.add('root', P.box(.18, .5, .16), '#2a2844', { p: [.22, .81, -.1] });
      k.add('root', P.box(.03, .26, .06), '#ff4fae', { p: [.32, .86, -.04], glow: true });
      k.add('root', P.cyl(.03, .04, .3, 5), '#4a3036', { p: [-.2, .71, .06] });
      k.add('root', P.sphere(.16), '#ff9ac8', { p: [-.2, .93, .06] });
      k.add('root', P.sphere(.1), '#ffc0dc', { p: [-.08, .98, .12] });
    } else if (arena === 'theros') {
      for (const x of [-.24, -.08, .08, .24]) k.add('root', P.cyl(.035, .04, .34, 6), '#ece6dc', { p: [x, .73, -.08] });
      k.add('root', P.box(.62, .06, .2), '#ece6dc', { p: [0, .93, -.08] });
      k.add('root', P.box(.5, .03, .01), '#e8b84a', { p: [0, .93, .025], glow: true });
    } else if (arena === 'zendikar') {
      for (const [x, y, z, s] of [[-.22, .9, 0, 1], [.24, 1.05, -.1, .8], [0, 1.3, .1, .6]]) {
        k.add('root', P.gem(.14 * s), '#c9b48a', { p: [x, y, z], s: [.7, 1.8, .7], r: [0, .5, .2] });
        k.add('root', P.box(.02, .3 * s, .02), '#7fe7ff', { p: [x, y, z + .06 * s], glow: true });
      }
      k.add('root', P.rock(.1), look.rock, { p: [-.3, .62, .22] });
    } else {
      k.add('root', P.cyl(.05, .07, .42, 5), '#6a4a2a', { p: [-.18, .76, -.12] });
      k.add('root', P.sphere(.24), '#4f8f3a', { p: [-.18, 1.06, -.12] });
      k.add('root', P.sphere(.16), '#5fa548', { p: [-.02, 1.0, -.02] });
      k.add('root', P.box(.14, .34, .14), '#c8b896', { p: [.28, .73, .08] });
      k.add('root', P.box(.2, .06, .2), '#c8b896', { p: [.28, .93, .08] });
    }
  };
}
export function rewardBlueprint(reward) {
  if (reward.kind === 'rim') return propBlueprint('reward:rim:' + reward.color, rimBuild(reward.color));
  if (reward.kind === 'title') return propBlueprint('reward:title:' + reward.rarity, titleBuild(reward.rarity));
  if (reward.kind === 'arena') return propBlueprint('reward:arena:' + reward.arena, islandBuild(reward.arena));
  if (reward.kind === 'board') return propBlueprint('reward:board:' + reward.colors.join() + reward.accent, boardBuild(reward.colors, reward.accent));
  if (reward.kind === 'commander' && reward.card) return blueprintFor(reward.card, 1);
  return null;
}
export { triangleCount };

// ----- textures -----
// A spiral of soft arms, drawn once: the portal turns two of them against each other.
function swirlTexture() {
  const size = 256, c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (x - size / 2) / (size / 2), dy = (y - size / 2) / (size / 2);
    const r = Math.hypot(dx, dy), a = Math.atan2(dy, dx);
    const arm = .5 + .5 * Math.cos(a * 3 + r * 9);
    const fade = Math.max(0, 1 - r) ** .7;
    const v = Math.min(1, (arm ** 3 * .85 + Math.max(0, .35 - r) * 1.8) * fade);
    const i = (y * size + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(v * 255);
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.center.set(.5, .5);
  return tex;
}
// A beam: bright at the base, fading along its length and to its edges.
function beamTexture() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 128;
  const g = c.getContext('2d');
  const img = g.createImageData(32, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 32; x++) {
    const across = 1 - Math.abs(x - 15.5) / 16, along = y / 127; // canvas row 127 is the base (v = 0)
    const i = (y * 32 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(255 * across ** 2 * along ** 1.4);
  }
  g.putImageData(img, 0, 0);
  return new THREE.CanvasTexture(c);
}
// The portal's outline as a flat shape, with UVs centered on CENTER.
function portalGeometry() {
  const { bottom, spring, half } = PORTAL;
  const pts = [new THREE.Vector2(-half, bottom), new THREE.Vector2(half, bottom)];
  for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; pts.push(new THREE.Vector2(Math.cos(a) * half, spring + Math.sin(a) * half)); }
  const geo = new THREE.ShapeGeometry(new THREE.Shape(pts), 1);
  const pos = geo.attributes.position, uv = geo.attributes.uv, span = 2.9;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - CENTER.x) / span + .5, (pos.getY(i) - CENTER.y) / span + .5);
  return geo;
}

const ease = p => 1 - (1 - p) ** 3;
const clamp01 = v => Math.max(0, Math.min(1, v));

// ctx: { scene, sparks, dot, star, motion(), lowFx(), high, light(color, amount) }
export function makeGate(ctx) {
  const { scene, sparks, dot, star } = ctx;
  const group = new THREE.Group();
  group.visible = false;
  scene.add(group);
  const gate = instantiate(gateBlueprint(), { shadows: ctx.high });
  gate.glowMaterial.color.set(IDLE);
  group.add(gate.root);
  const shards = Array.from({ length: 6 }, (_, i) => {
    const rig = instantiate(shardBlueprint(), { shadows: false });
    rig.glowMaterial.color.set(IDLE);
    rig.phase = i / 6 * Math.PI * 2;
    group.add(rig.root);
    return rig;
  });
  // The portal: a dark well, two counter-turning swirls and a bright core.
  const swirlTex = swirlTexture(), beamTex = beamTexture();
  const geo = portalGeometry();
  const well = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: '#120a24' }));
  const swirlA = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: swirlTex, color: IDLE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const tex2 = swirlTex.clone(); tex2.needsUpdate = true; tex2.center.set(.5, .5);
  const swirlB = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex2, color: '#ffffff', transparent: true, opacity: .45, blending: THREE.AdditiveBlending, depthWrite: false }));
  well.position.z = .0; swirlA.position.z = .01; swirlB.position.z = .02;
  swirlA.renderOrder = 3; swirlB.renderOrder = 4;
  const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: IDLE, transparent: true, opacity: .7, blending: THREE.AdditiveBlending, depthWrite: false }));
  core.position.copy(CENTER).setZ(.1);
  core.scale.setScalar(1.4);
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: IDLE, transparent: true, opacity: .35, blending: THREE.AdditiveBlending, depthWrite: false }));
  aura.position.copy(CENTER).setZ(-.3);
  aura.scale.setScalar(5.2);
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: star, color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  flash.position.copy(CENTER).setZ(.4);
  flash.renderOrder = 8;
  group.add(well, swirlA, swirlB, core, aura, flash);
  // Beams fan out from the portal's center, in the portal's plane, tilted a little toward the viewer.
  const beamGeo = new THREE.PlaneGeometry(.34, 1);
  beamGeo.translate(0, .5, 0);
  const beamMat = new THREE.MeshBasicMaterial({ map: beamTex, color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beams = new THREE.Group();
  beams.position.copy(CENTER).setZ(.15);
  beams.renderOrder = 7;
  const beamList = Array.from({ length: 20 }, (_, i) => {
    const mesh = new THREE.Mesh(beamGeo, beamMat);
    mesh.rotation.z = i / 20 * Math.PI * 2;
    mesh.userData.len = 2.4 + (i * 7 % 5) * .45;
    mesh.renderOrder = 7;
    beams.add(mesh);
    return mesh;
  });
  group.add(beams);
  // The reward stands in front of the portal on a halo of its rarity's color.
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#ffffff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  halo.position.set(0, 1.6, .5);
  group.add(halo);
  const holder = new THREE.Group();
  holder.position.set(0, 1.1, .85);
  group.add(holder);

  let state = { phase: 'idle', at: 0 };
  let reward = null;
  let lastMote = 0;
  const cur = new THREE.Color(IDLE), target = new THREE.Color(IDLE);
  const motion = () => ctx.motion();

  function tint(color, { snap = false } = {}) {
    target.set(color);
    if (snap) cur.copy(target);
  }
  function applyTint(glow) {
    swirlA.material.color.copy(cur);
    core.material.color.copy(cur);
    aura.material.color.copy(cur);
    gate.glowMaterial.color.copy(cur).lerp(new THREE.Color('#ffffff'), .25 * glow);
    for (const rig of shards) rig.glowMaterial.color.copy(cur);
  }
  function clearReward() {
    if (!reward) return;
    // The rig sits inside `inner`, which is what holder holds.
    holder.remove(reward.inner);
    disposeRig(reward.rig);
    reward = null;
    holder.scale.setScalar(.001);
  }
  function showReward(item) {
    clearReward();
    const blueprint = item ? rewardBlueprint(item) : null;
    if (!blueprint) return;
    const rig = instantiate(blueprint, { shadows: false });
    const prop = !!blueprint.spec.prop;
    const height = prop ? blueprint.dims.size : blueprint.dims.height;
    const size = (item.kind === 'commander' ? 1.3 : item.kind === 'arena' ? 1.45 : 1.25) / Math.max(.4, height);
    const inner = new THREE.Group();
    inner.add(rig.root);
    if (prop) { const c = blueprint.dims.center; rig.root.position.set(-c[0], item.kind === 'rim' ? -.08 : 0, -c[2]); }
    if (item.kind === 'rim') inner.rotation.x = .55;
    holder.add(inner);
    reward = { rig, inner, size, item, prop };
    holder.scale.setScalar(0.001);
  }
  // A schedule of rarity ticks that slows down and ends on `rarity`.
  function rollPlan(rarity) {
    const times = [];
    let t = 0, gap = .065;
    while (t < 2.35) { times.push(t); t += gap; gap *= 1.17; }
    const last = ORDER.indexOf(rarity);
    const start = ((last - (times.length - 1)) % 4 + 4) % 4;
    return times.map((at, i) => ({ at, rarity: ORDER[(start + i) % 4] }));
  }
  let hooks = {};
  function open({ rarity = 'common', item = null, clock = 0 } = {}, nextHooks = {}) {
    hooks = nextHooks;
    clearReward();
    beamMat.opacity = 0;
    halo.material.opacity = 0;
    const look = RARITY_LOOK[rarity] || RARITY_LOOK.common;
    if (!motion()) {
      tint(look.color, { snap: true });
      showReward(item);
      state = { phase: 'reward', at: clock, rarity, look, burstAt: clock - 10 };
      hooks.onBurst?.(rarity);
      hooks.onReveal?.(rarity);
      return 0;
    }
    const plan = rollPlan(rarity);
    const crackAt = clock + plan.at(-1).at + .5;
    state = { phase: 'roll', at: clock, rarity, look, item, plan, tick: 0, crackAt, burstAt: crackAt + .55, revealed: false };
    return state.burstAt + 1 - clock;
  }
  // Jump to the reward: the roll and the swell are skipped, the reveal still fires.
  function skip(t) {
    if (state.phase !== 'roll' && state.phase !== 'crack') return;
    tint(state.look.color, { snap: true });
    state.burstAt = t - 1;
    burst(t);
  }
  function reset() {
    clearReward();
    state = { phase: 'idle', at: 0 };
    tint(IDLE);
    beamMat.opacity = 0;
    halo.material.opacity = 0;
    flash.material.opacity = 0;
  }
  function burst(t) {
    const { look, rarity } = state;
    state.phase = 'reward';
    showReward(state.item);
    hooks.onBurst?.(rarity);
    ctx.light?.(look.color, 1);
    if (!ctx.lowFx()) {
      sparks.burst(CENTER.clone().setZ(.3), look.color, look.sparks, { speed: 3.2, up: .9, life: 1.3, gravity: -.6, spread: 1.6 });
      sparks.burst(CENTER.clone().setZ(.3), '#ffffff', Math.round(look.sparks / 2), { speed: 2.4, up: 1.2, life: .9, gravity: -.4, spread: 1.2 });
    }
  }
  function update(t, dt) {
    if (!group.visible) return false;
    const m = motion();
    let busy = m;
    // Roll: flash through the rarities, each tick a little later than the last.
    if (state.phase === 'roll') {
      busy = true;
      while (state.tick < state.plan.length && t >= state.at + state.plan[state.tick].at) {
        const step = state.plan[state.tick++];
        tint(RARITY_LOOK[step.rarity].color, { snap: true });
        hooks.onTick?.(step.rarity, state.tick === state.plan.length);
        if (!ctx.lowFx()) sparks.burst(CENTER.clone().setZ(.2), RARITY_LOOK[step.rarity].color, 6, { speed: 1.4, up: .4, life: .5, gravity: 0, spread: .9 });
      }
      if (t >= state.crackAt) state.phase = 'crack';
    }
    if (state.phase === 'crack') {
      busy = true;
      if (t >= state.burstAt) burst(t);
    }
    cur.lerp(target, Math.min(1, dt * 6));
    const since = state.burstAt != null ? t - state.burstAt : -1;
    const crack = state.phase === 'crack' ? clamp01((t - state.crackAt) / (state.burstAt - state.crackAt)) : 0;
    const glow = state.phase === 'reward' ? Math.max(.5, 1 - since * .4) : state.phase === 'roll' ? .6 : crack;
    applyTint(glow);
    // The portal turns: slowly at rest, faster while rolling, a rush as it cracks.
    const spin = state.phase === 'idle' ? .35 : state.phase === 'roll' ? 1.6 : state.phase === 'crack' ? 4 : .8;
    if (m) { swirlA.material.map.rotation -= dt * spin; swirlB.material.map.rotation += dt * spin * .6; }
    const swell = 1 + crack * .12 + (state.phase === 'idle' && m ? Math.sin(t * 1.4) * .015 : 0);
    swirlA.scale.setScalar(swell); swirlB.scale.setScalar(swell * 1.02); well.scale.setScalar(swell);
    for (const mesh of [swirlA, swirlB, well]) mesh.position.y = CENTER.y * (1 - swell);
    swirlB.material.opacity = .4 + crack * .5 + (state.phase === 'roll' ? .15 : 0);
    core.material.opacity = (state.phase === 'idle' ? .55 + (m ? Math.sin(t * 2) * .1 : 0) : .8) + crack * .2;
    core.scale.setScalar(1.3 + crack * 1.4 + (state.phase === 'reward' ? .4 : 0));
    aura.material.opacity = state.phase === 'idle' ? .3 + (m ? Math.sin(t * 1.1) * .05 : 0) : .45 + crack * .3;
    // The shards orbit the gate, and whirl in as it cracks.
    shards.forEach((rig, i) => {
      const speed = state.phase === 'crack' ? 2.6 : state.phase === 'roll' ? 1.2 : .35;
      if (m) rig.phase += dt * speed;
      const r = 2.05 - crack * .6;
      rig.root.position.set(Math.cos(rig.phase) * r, 1.55 + Math.sin(rig.phase * 2 + i) * .35, Math.sin(rig.phase) * r * .45 - .4);
      rig.root.rotation.y = rig.phase * 2;
    });
    // Burst: a flash, then beams that keep turning slowly behind the reward.
    if (state.phase === 'reward') {
      const look = state.look;
      const k = m ? clamp01(since / .35) : 1;
      flash.material.opacity = m ? Math.max(0, 1 - since / .5) : 0;
      flash.material.color.set(look.color).lerp(new THREE.Color('#ffffff'), .5);
      flash.scale.setScalar(2 + ease(clamp01(since / .5)) * 6);
      beamMat.color.set(look.color);
      beamMat.opacity = (.55 + (m ? Math.sin(t * 3) * .08 : 0)) * k;
      if (m) beams.rotation.z += dt * .18;
      beamList.forEach((mesh, i) => {
        mesh.visible = i < look.beams;
        if (!mesh.visible) return;
        mesh.rotation.z = i / look.beams * Math.PI * 2;
        const len = mesh.userData.len * (look.beams >= 14 ? 1.2 : 1) * ease(k) * (1 + (m ? Math.sin(t * 2.3 + i * 1.7) * .12 : 0));
        mesh.scale.set(1 + (i % 3) * .25, len, 1);
      });
      halo.material.color.set(look.color);
      halo.material.opacity = .55 * k;
      halo.scale.setScalar(2.4 + (m ? Math.sin(t * 1.6) * .1 : 0));
      if (reward) {
        const rise = m ? ease(clamp01((since - .1) / .8)) : 1;
        holder.scale.setScalar(Math.max(.001, reward.size * rise));
        holder.position.set(0, 1.0 + rise * .2 + (m ? Math.sin(t * 1.5) * .04 : 0), .2 + rise * .75);
        reward.inner.rotation.y = m ? .5 + Math.sin(t * .7) * .55 + (1 - rise) * 4 : .5;
        if (!reward.prop) pose(reward.rig, { attack: 0, hit: 0, cast: 0, walking: 0, phase: 1, cheer: m ? clamp01(1 - Math.abs(since - 1.4) / .7) : 0, lift: .3 }, t);
        if (!state.revealed && since >= .9) { state.revealed = true; hooks.onReveal?.(state.rarity); }
        // Legendary pulls rain gold.
        if (state.rarity === 'legendary' && m && !ctx.lowFx() && t > lastMote) {
          lastMote = t + .05;
          sparks.burst(new THREE.Vector3((Math.random() - .5) * 3.6, 3.4, (Math.random() - .2) * 1.2), Math.random() < .5 ? '#ffd24a' : '#fff4c0', 1, { speed: .4, up: -.2, life: 2.4, gravity: -.5, spread: .2 });
        }
      }
      ctx.light?.(look.color, m ? Math.max(.35, 1 - since * .5) : .35);
      busy = busy || (m && since < 2);
    } else {
      flash.material.opacity = 0;
      beamMat.opacity = 0;
      halo.material.opacity = 0;
      ctx.light?.(cur.getStyle(), state.phase === 'idle' ? .2 : .45);
      // Motes drift up from the platform into the portal.
      if (m && !ctx.lowFx() && t > lastMote) {
        lastMote = t + (state.phase === 'idle' ? .12 : .04);
        const a = Math.random() * Math.PI * 2;
        sparks.burst(new THREE.Vector3(Math.cos(a) * .9, .5, Math.sin(a) * .5 + .3), '#' + cur.getHexString(), 1, { speed: .35, up: 1.3, life: 1.8, gravity: .15, spread: .3 });
      }
    }
    return busy;
  }
  return {
    group,
    open,
    skip,
    reset,
    update,
    get phase() { return state.phase; },
    get rarity() { return state.rarity || null; },
    dispose() {
      clearReward();
      scene.remove(group);
      disposeRig(gate);
      for (const rig of shards) disposeRig(rig);
      geo.dispose(); beamGeo.dispose(); beamMat.dispose();
      swirlTex.dispose(); tex2.dispose(); beamTex.dispose();
      for (const mesh of [well, swirlA, swirlB]) mesh.material.dispose();
      for (const sprite of [core, aura, flash, halo]) sprite.material.dispose();
    },
  };
}
