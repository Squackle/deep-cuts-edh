// The 3D arena for Mana Legends 2.2: a miniature diorama with both boards, both
// commanders and fight playback from simulate()'s event log. Rendering only: it
// reads boards and events and never changes a result.
import { ECONOMY } from '../autobattler/roster.mjs';
import { bossMoveById } from '../autobattler/bosses.mjs';
import * as THREE from '../vendor/three.mjs';
import { Kit, prim, blueprintFor, instantiate, disposeRig, flashRig, pose, poseActor, prepareFigure, setRigOpacity, toonRamp, muzzle } from './figures.mjs';
import { arenaById, buildArena, makeAnimated } from './environments.mjs';
import { AMBIENT, ambientAt } from './arena-list.mjs';
import { makeGate } from './gate.mjs';
import { ARTIFACT_LOOK, artifactBlueprint } from './artifact-models.mjs';
import { STAR_METAL, abilityCue, placeCastLabel } from './cues.mjs';
import { paintMaterial } from './paint.mjs';
import { installBoardMergeBadgeHider, pairedUnitIds } from './board-badge.mjs';
import { makeBatch, makeSpriteBatch } from './batch.mjs';
import { LITE_STEPS, frameAction, makeFrameGovernor, makeLru, makeSampleRing, shadowDue } from './perf.mjs';
import { entranceTimes, flourishFor, lungeOffset, riseOffset, shieldStage } from './flourish.mjs';
import { FEEL, deathSquash, flashOn, hitStopFor, numberBoost, numberPop, particles, shakeAmount, shardColors } from '../autobattler/feel.mjs';

// Figure portraits outlive one stage (a new stage is built when settings change).
const PORTRAIT_SIZE = 192;
const portraitCache = new Map();

const TEAM = { A: '#3fd6c2', B: '#ff5c4a' };
const TEAM_COLOR = { A: new THREE.Color(TEAM.A), B: new THREE.Color(TEAM.B) };
const BAR = { A: '#5fe3a0', B: '#ff6a55' };
export const CELL = { L: 1.25, W: 1.18 };
export const TICK_MS = 230;
const HALF = { x: ECONOMY.rows * CELL.L, z: ECONOMY.cols / 2 * CELL.W };
const DAIS_X = HALF.x + 1.55;
// Held upright, each commander's dais stands off a corner of the board, like
// a tower: yours below the bottom right (the bench sits beside it), the
// enemy's above the top left. The daises shrink a little there.
// Each dais clears the board by a full step, so a creature in a corner tile never
// stands inside a commander. Yours sits a little further back: from the camera's
// side the figure leans up the screen toward the board.
const UPRIGHT_DAIS = { far: HALF.x + 1.45, near: HALF.x + 1.75, z: HALF.z - .55, scale: .8 };
const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const pulse = (t, a, b) => t <= a || t >= b ? 0 : Math.sin((t - a) / (b - a) * Math.PI);
export const MAGIC_COLOR = { bolt: '#ffe2a0', fire: '#ff7a2a', frost: '#9fe8ff', arcane: '#8a7aff', holy: '#ffe58a', shadow: '#b05aff', nature: '#8ae05a', lightning: '#fff27a', prism: '#ffffff' };
const COLOR_MAGIC = { W: 'holy', U: 'arcane', B: 'shadow', R: 'fire', G: 'nature' };
const SPELL = {
  breath: { color: '#ff8a3a', slow: true }, thirst: { color: '#ff3d5e', slow: true }, proliferate: { color: '#7cf2c8', slow: true },
  spark: { color: '#7fd4ff', slow: false }, outburst: { color: '#ff6a2a', slow: true }, courage: { color: '#ffe08a', slow: true },
  fling: { color: '#e08a3a', slow: true },
};

// World position of a field cell. Column x runs back-to-front on screen, field
// row y runs left (your back row) to right (the enemy's back row).
export function cellToWorld(x, y) {
  return { x: (y + .5) * CELL.L - HALF.x, z: (x + .5) * CELL.W - HALF.z };
}

// ----- small effect helpers -----
function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d'), grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(.35, 'rgba(255,255,255,.6)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
function starTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.translate(64, 64);
  const grad = g.createRadialGradient(0, 0, 0, 0, 0, 60);
  grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(.5, 'rgba(255,255,255,.5)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath();
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, r = i % 2 ? 18 : 62; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.fill();
  return new THREE.CanvasTexture(c);
}

// Burst colors are a handful of fixed hex strings: parse each once.
const burstColors = new Map();
function burstColor(color) {
  if (typeof color !== 'string') return new THREE.Color(color);
  let c = burstColors.get(color);
  if (!c) { if (burstColors.size > 96) burstColors.clear(); c = new THREE.Color(color); burstColors.set(color, c); }
  return c;
}

class Particles {
  constructor(scene, max, size, texture) {
    // Dead burst particles go back to a pool, so a long fight stops making garbage.
    this.max = max; this.items = []; this.pool = [];
    this.geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.points = new THREE.Points(this.geo, new THREE.PointsMaterial({ size, map: texture, vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
    this.scale = 1;
    scene.add(this.points);
    this.scene = scene;
  }
  take(x, y, z, vx, vy, vz, life, c, g) {
    const p = this.pool.pop() || { pooled: true };
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.age = 0; p.c = c; p.g = g;
    this.items.push(p);
  }
  burst(at, color, count = 14, { speed = 1.6, up = 1, life = .7, spread = 1, gravity = -1.2, inward = false } = {}) {
    if (this.scale <= 0) return;
    const c = burstColor(color);
    count = Math.max(1, Math.round(count * this.scale));
    for (let i = 0; i < count && this.items.length < this.max; i++) {
      const a = Math.random() * Math.PI * 2, r = (.4 + Math.random() * .6) * spread;
      if (inward) {
        this.take(at.x + Math.cos(a) * r, at.y + (Math.random() - .3) * .6, at.z + Math.sin(a) * r, -Math.cos(a) * r / life, 0, -Math.sin(a) * r / life, life, c, 0);
      } else {
        this.take(at.x, at.y, at.z, Math.cos(a) * r * speed, (Math.random() * .8 + .4) * up * speed, Math.sin(a) * r * speed, life * (.7 + Math.random() * .5), c, gravity);
      }
    }
  }
  stream(from, dir, color, count, { speed = 4, spread = .25, life = .45 } = {}) {
    if (this.scale <= 0) return;
    const c = burstColor(color);
    count = Math.max(1, Math.round(count * this.scale));
    for (let i = 0; i < count && this.items.length < this.max; i++) {
      this.take(from.x, from.y, from.z, (dir.x + (Math.random() - .5) * spread) * speed, (dir.y + (Math.random() - .5) * spread) * speed, (dir.z + (Math.random() - .5) * spread) * speed, life * (.7 + Math.random() * .5), c, .4);
    }
  }
  update(dt) {
    let n = 0;
    const items = this.items;
    for (let i = 0; i < items.length; i++) {
      const p = items[i];
      if ((p.age += dt) >= p.life) { if (p.pooled && this.pool.length < this.max) this.pool.push(p); continue; }
      items[n] = p;
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const fade = 1 - p.age / p.life;
      this.pos[n * 3] = p.x; this.pos[n * 3 + 1] = p.y; this.pos[n * 3 + 2] = p.z;
      this.col[n * 3] = p.c.r * fade; this.col[n * 3 + 1] = p.c.g * fade; this.col[n * 3 + 2] = p.c.b * fade;
      n++;
    }
    items.length = n;
    // Keep an empty draw range on the first frame to compile the particle shader.
    this.geo.setDrawRange(0, n);
    if (!n) return;
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
  clear() { for (const p of this.items) if (p.pooled && this.pool.length < this.max) this.pool.push(p); this.items.length = 0; }
  dispose() { this.scene.remove(this.points); this.geo.dispose(); this.points.material.dispose(); }
}

// Shared shapes for frequent effects (scaled per use, never disposed), so a
// projectile or a claw swipe uploads no new geometry mid-fight.
const ORB_GEO = new THREE.SphereGeometry(.11, 10, 8);
const SHARD_GEO = new THREE.OctahedronGeometry(.12, 0).scale(1, 1, 2.2);
const CLAW_GEO = new THREE.PlaneGeometry(.06, .5);

// Floating numbers repeat (the same damage, the same heal), so their painted
// textures are kept in a small cache instead of a new canvas per number. A
// cached texture ignores dispose() from the effect that used it; it is freed
// for real when it falls out of the cache.
const textTextures = makeLru(64, texture => texture.release());
function textTexture(text, color, size, outline) {
  const key = text + '|' + color + '|' + size + '|' + outline;
  const cached = textTextures.get(key);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  canvas.width = 192; canvas.height = 80;
  const ctx = canvas.getContext('2d');
  ctx.font = '900 ' + size + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = 10; ctx.strokeStyle = outline; ctx.strokeText(text, 96, 42);
  ctx.fillStyle = color; ctx.fillText(text, 96, 42);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.release = texture.dispose;
  texture.dispose = () => {};
  return textTextures.set(key, texture);
}
// How a damage or heal number is painted: [text, color, size, outline]. Shared
// by the fight and by fightLabels below, so the intro paints the same keys.
const HEAL_INK = ['#9dffa8', 46, '#0c2a14'];
function damageLabel(amount) {
  const big = amount >= 40;
  return [String(amount) + (big ? '!' : ''), big ? '#ffd35c' : '#ffffff', big ? 60 : 46, '#1b0f12'];
}
function healLabel(amount, wide) { return ['+' + amount + (wide ? ' all' : ''), ...HEAL_INK]; }
// The distinct damage and heal labels a fight will show, in order of first
// use, at most `limit` (less than the cache holds, so none is evicted before
// it is used). The intro paints and uploads them so the fight itself mostly
// reuses textures instead of painting canvases between frames.
export function fightLabels(events, limit = 40) {
  const seen = new Map();
  for (const event of events) {
    if (seen.size >= limit) break;
    let label = null;
    if (event.kind === 'damage' && event.amount > 0) label = damageLabel(event.amount);
    else if (event.kind === 'heal' && event.amount) {
      const wide = Object.keys(event.hps || {}).length > 2;
      label = healLabel(event.amount, wide);
    }
    if (label) seen.set(label.join('|'), label);
  }
  return [...seen.values()];
}
function textSprite(text, color, { size = 46, outline = '#1b0f12', scale = .8 } = {}) {
  const texture = textTexture(text, color, size, outline);
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ name: 'float-text', map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(scale * 2.4, scale, 1);
  sprite.renderOrder = 12;
  return sprite;
}

// ----- the arena -----
export function makeArena(canvas, options = {}) {
  // Graphics: High, Balanced (High's look with a smaller
  // shadow map, a lower resolution cap and a slower idle rate) or Low (Battery
  // saver: no shadows or ink outlines). None of it touches the simulation.
  const quality = ['high', 'balanced', 'low'].includes(options.quality?.()) ? options.quality() : 'high';
  const balanced = quality === 'balanced', high = quality !== 'low';
  let dirty = true;
  // Where each commander's dais stands: behind each end of the board, or
  // beside its corners when the phone is upright (UPRIGHT_DAIS).
  let upright = false;
  const daisGroups = {};
  const daisAt = (side, tall) => (tall
    ? (side === 'A' ? { x: -UPRIGHT_DAIS.near, z: UPRIGHT_DAIS.z } : { x: UPRIGHT_DAIS.far, z: -UPRIGHT_DAIS.z })
    : { x: side === 'A' ? -DAIS_X : DAIS_X, z: 0 });
  const daisSpot = side => daisAt(side, upright);
  let renderer;
  try {
    // MSAA on High and Balanced. Phones render below their screen's density
    // (see resize), so a dense screen still needs it: without it, edges stair-step.
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: high, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  if (!renderer.getContext()) return null;
  installBoardMergeBadgeHider();
  const motion = () => options.motion ? options.motion() : true;
  const lowFx = () => options.effects?.() === 'low';
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = high;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  // The shadow map is redrawn only when something may have moved (shadowDue).
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 2, .1, 120);
  const hemi = new THREE.HemisphereLight('#fff', '#444', 1.2);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight('#fff', 2.2);
  sun.castShadow = high;
  sun.shadow.mapSize.set(balanced ? 512 : 1024, balanced ? 512 : 1024);
  Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 8, bottom: -8, near: 1, far: 50 });
  sun.shadow.bias = -.0006;
  sun.shadow.normalBias = .02;
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight('#fff', .6);
  rim.position.set(4, 6, -10);
  scene.add(rim);
  // A warm back light that only the menu showcase uses. It stays in the scene at
  // zero so turning it on never recompiles the materials.
  const kick = new THREE.DirectionalLight('#ffb36b', 0);
  kick.position.set(-4, 3, -4);
  scene.add(kick);
  function lightFor(def) {
    if (def === 'studio') {
      // Studio light for one posing figure: a warm key from the front left, a
      // cool rim from behind on the right and a warm kick on the left, so the
      // silhouette reads against the painted panorama.
      hemi.color.set('#c9d4ff'); hemi.groundColor.set('#33283d'); hemi.intensity = .5;
      sun.color.set('#ffe9cf'); sun.intensity = 2.2; sun.position.set(-3.5, 5.5, 7); sun.target.position.set(0, 1, .4);
      rim.color.set('#8fc8ff'); rim.intensity = 2.4; rim.position.set(4, 4.5, -5);
      kick.intensity = 1.3;
      renderer.toneMappingExposure = .92;
      return;
    }
    hemi.color.set(def.hemi[0]); hemi.groundColor.set(def.hemi[1]); hemi.intensity = def.hemi[2];
    sun.color.set(def.sun[0]); sun.intensity = def.sun[1]; sun.position.set(...def.sun[2]); sun.target.position.set(0, 0, 0);
    rim.color.set(def.rim[0]); rim.intensity = def.rim[1]; rim.position.set(4, 6, -10);
    kick.intensity = 0;
    renderer.toneMappingExposure = 1.12;
  }
  const dot = dotTexture(), star = starTexture();
  const sparks = new Particles(scene, 700, .16, dot);
  const puffs = new Particles(scene, 260, .55, dot);
  const toon = toonRamp();
  const fxScale = () => (lowFx() ? .45 : 1) * (lite || !high ? .55 : 1);

  // ----- automatic quality (arena/perf.mjs) -----
  // When fights stay slow, the stage lightens itself in place: the shadow map
  // empties at once and its lights switch off once the fight ends (that
  // recompiles shaders, so not mid-fight), ink outlines hide, the resolution
  // drops. The app remembers the step and builds the next stage on Battery saver.
  let lite = Math.max(0, Math.min(LITE_STEPS.length - 1, Number(options.autoLite?.()) | 0));
  const governor = makeFrameGovernor({ step: lite, canRise: !!options.mayRise?.(), minSamples: 24, maxGap: 600 });
  let governed = null, shadowFrame = 0, shadowsOff = !high, emptyShadows = false;
  function hideInk(root) {
    if (!lite || !root) return;
    root.traverse(o => { if (o.isMesh && o.material?.isMeshBasicMaterial && o.material.side === THREE.BackSide) o.visible = false; });
  }
  function applyLite() {
    if (!lite) return;
    hideInk(scene);
    if (!shadowsOff) {
      // One last pass with no casters leaves the shadow map empty.
      scene.traverse(o => { o.castShadow = false; });
      emptyShadows = true;
    }
    sizeKey = '';
    dirty = true;
  }
  function stepLite(next) {
    lite = next;
    applyLite();
    options.onAutoLite?.(lite);
  }

  // ----- environment -----
  let env = null;
  const tileGeo = new THREE.BoxGeometry(CELL.L - .1, .04, CELL.W - .1);
  // Three draws at most for all target squares. Only rebuild instance
  // matrices when target membership changes, not while pulsing.
  const tiles = [];
  for (let y = 0; y < ECONOMY.rows * 2; y++) for (let x = 0; x < ECONOMY.cols; x++) {
    const w = cellToWorld(x, y);
    tiles.push({ key: x + ':' + y, ally: y < ECONOMY.rows, matrix: new THREE.Matrix4().makeTranslation(w.x, .1, w.z) });
  }
  function overlay(color, opacity) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
    const mesh = new THREE.InstancedMesh(tileGeo, mat, tiles.length);
    mesh.frustumCulled = false;
    mesh.renderOrder = 2;
    mesh.count = 0;
    scene.add(mesh);
    return mesh;
  }
  const friendly = overlay('#8ff0d8', .08), hostile = overlay('#ff8a7a', .16), cursor = overlay('#ffd98a', .62);
  const layers = [friendly, hostile, cursor];
  let lastHover, lastEnemies, wasPlanning;
  function highlight(planning, t) {
    if (planning !== wasPlanning || lastHover !== view.hover || lastEnemies !== view.enemyCells) {
      lastHover = view.hover;
      lastEnemies = view.enemyCells;
      wasPlanning = planning;
      for (const layer of layers) layer.count = 0;
      if (planning) for (const tile of tiles) {
        const layer = tile.ally ? (tile.key === lastHover ? cursor : friendly) : lastEnemies?.includes(tile.key) ? hostile : null;
        if (layer) layer.setMatrixAt(layer.count++, tile.matrix);
      }
      for (const layer of layers) {
        layer.visible = layer.count > 0;
        if (layer.visible) layer.instanceMatrix.needsUpdate = true;
      }
    }
    friendly.material.opacity = view.targets ? .3 + Math.sin(t * 4) * .08 : .08;
  }
  function setArena(id) {
    const def = arenaById(id);
    if (env?.def.id === def.id) return def;
    disposeEnv();
    const built = buildArena(def, { halfX: HALF.x, halfZ: HALF.z, outline: high && !lite, clear: relicClearings() });
    const paintOpts = { cellL: CELL.L, cellW: CELL.W, halfX: HALF.x, halfZ: HALF.z };
    // Smooth lighting on the island, hedges and ruins. The tiles stay toon so the
    // grid and the two halves stay easy to read.
    const sceneryMat = paintMaterial(new THREE.MeshLambertMaterial({ vertexColors: true }), { ...paintOpts, key: 'arena-paint-lambert-2' });
    const mat = paintMaterial(new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon }), paintOpts);
    const ink = new THREE.MeshBasicMaterial({ color: '#1a1420', side: THREE.BackSide });
    const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const geometries = [];
    const group = new THREE.Group();
    const mesh = (geo, material, { cast = false, receive = true } = {}) => {
      if (!geo) return null;
      geometries.push(geo);
      const m = new THREE.Mesh(geo, material);
      m.castShadow = cast && high; m.receiveShadow = receive;
      return m;
    };
    // The island is one large mesh. Casting its shadow redraws every tree and
    // hedge into the shadow map. Figures still cast; the ground still receives.
    group.add(mesh(built.scenery.solid, sceneryMat, { cast: false }));
    if (high && built.scenery.outline) group.add(mesh(built.scenery.outline, ink, { receive: false }));
    if (built.scenery.glow) group.add(mesh(built.scenery.glow, glowMat, { receive: false }));
    // The 36 tiles are built per half (sideTiles), so each side can wear a
    // board color. Between them, a rune seam down the middle.
    const kit = new Kit();
    kit.bone('tiles', null);
    for (let i = 0; i < 11; i++) kit.add('tiles', prim.box(.06, .02, .34), def.seam, { p: [0, .07, (i - 5) * .62], glow: true });
    const seam = kit.blueprint(0)[0];
    group.add(mesh(seam.glow, glowMat, { receive: false }));
    seam.solid?.dispose(); seam.outline?.dispose();
    // Commander daises at either end of the field.
    for (const side of ['A', 'B']) {
      const dk = new Kit();
      dk.bone('d', null);
      dk.add('d', prim.cyl(1.31, 1.36, .04, 32), def.grass2, { p: [0, -.035, 0] });
      dk.add('d', prim.cyl(1.05, 1.25, .42, 32), '#796550', { grade: .45 });
      dk.add('d', prim.cyl(.95, .95, .08, 24), side === 'A' ? '#145653' : '#722d38', { p: [0, .24, 0] });
      dk.add('d', prim.torus(.98, .05, 6, 32), '#ffe1a0', { p: [0, .29, 0], r: [Math.PI / 2, 0, 0], glow: true });
      dk.add('d', prim.torus(.69, .013, 4, 40), '#e2b672', { p: [0, .286, 0], r: [Math.PI / 2, 0, 0], thin: true });
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6;
        dk.add('d', prim.box(.095, .01, .095), i % 3 === 0 ? '#ffe09b' : '#b78e5a',
          { p: [Math.cos(a) * .82, .284, Math.sin(a) * .82], r: [0, Math.PI / 4 - a, 0], thin: true });
      }
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; dk.add('d', prim.cyl(.09, .11, .5, 8), '#a89a80', { p: [Math.cos(a) * 1.12, .1, Math.sin(a) * 1.12] }); }
      const d = dk.blueprint(.02)[0];
      const dais = new THREE.Group();
      dais.add(mesh(d.solid, sceneryMat, { cast: true }));
      if (high) dais.add(mesh(d.outline, ink, { receive: false })); else geometries.push(d.outline);
      dais.add(mesh(d.glow, glowMat, { receive: false }));
      const spot = daisSpot(side);
      dais.position.set(spot.x, 0, spot.z);
      dais.scale.setScalar(upright ? UPRIGHT_DAIS.scale : 1);
      daisGroups[side] = dais;
      group.add(dais);
    }
    const halves = { A: sideTiles(def, 'A', boardSkins.A, mat, glowMat), B: sideTiles(def, 'B', boardSkins.B, mat, glowMat) };
    group.add(halves.A.group, halves.B.group);
    scene.add(group);
    const live = makeAnimated(scene, built.animated, toon, high);
    // Ambient life: pollen, wisps or rising motes.
    const look = AMBIENT[def.ambient] || AMBIENT.pollen;
    const ambient = new Particles(scene, 60, look.size, dot);
    const seeds = Array.from({ length: look.count }, (_, i) => ({ x: (Math.random() * 2 - 1) * (HALF.x + 3), y: .3 + Math.random() * 3, z: (Math.random() * 2 - 1) * (HALF.z + 2.5), p: i * 1.7 }));
    lightFor(showcase ? 'studio' : def);
    scene.fog = new THREE.Fog(def.fog, def.fogNear + 14, def.fogFar + 14);
    fogFor(def);
    const host = canvas.parentElement;
    host?.style.setProperty('--sky-top', def.sky[0]);
    host?.style.setProperty('--sky-mid', def.sky[1]);
    host?.style.setProperty('--sky-low', def.sky[2]);
    canvas.dataset.arena = def.id;
    env = { def, group, live, ambient, seeds, halves, mat, glowMat, dispose() {
      scene.remove(group);
      for (const half of Object.values(env?.halves || halves)) half.dispose();
      for (const item of live) { scene.remove(item.mesh); item.dispose(); }
      ambient.dispose();
      for (const geo of geometries) geo?.dispose();
      mat.dispose(); sceneryMat.dispose(); ink.dispose(); glowMat.dispose();
    } };
    hideInk(group);
    return def;
  }
  function disposeEnv() { env?.dispose(); env = null; }
  // One half of the field: 18 tiles in two tones with a soft team tint, a
  // raised face on a darker lip and a small lozenge. A board color repaints
  // the tones and lights the lozenges in its accent.
  let boardSkins = { A: null, B: null };
  function sideTiles(def, side, skin, mat, glowMat) {
    const kit = new Kit();
    kit.bone('tiles', null);
    const rows = Array.from({ length: ECONOMY.rows }, (_, i) => i + (side === 'A' ? 0 : ECONOMY.rows));
    for (const y of rows) for (let x = 0; x < ECONOMY.cols; x++) {
      const w = cellToWorld(x, y);
      const tone = new THREE.Color((skin?.tiles || def.tiles)[(x + y) % 2]).lerp(new THREE.Color(TEAM[side]), skin ? .03 : .07);
      const lip = tone.clone().multiplyScalar(.71);
      kit.add('tiles', prim.box(CELL.L - .043, .085, CELL.W - .043), '#' + lip.getHexString(), { p: [w.x, .014, w.z] });
      if (skin) kit.add('tiles', prim.box(.1, .018, .1), skin.accent, { p: [w.x, .062, w.z], r: [0, Math.PI / 4, 0], glow: true });
      else kit.add('tiles', prim.box(.075, .015, .075), '#' + lip.getHexString(), { p: [w.x, .058, w.z], r: [0, Math.PI / 4, 0] });
      kit.add('tiles', prim.box(CELL.L - .085, .12, CELL.W - .085), '#' + tone.getHexString(), { p: [w.x, 0, w.z], grade: .25 });
    }
    const blue = kit.blueprint(0)[0];
    const group = new THREE.Group();
    const geos = [];
    for (const [geo, material] of [[blue.solid, mat], [blue.glow, glowMat]]) {
      if (!geo) continue;
      geos.push(geo);
      const m = new THREE.Mesh(geo, material);
      m.receiveShadow = material === mat;
      group.add(m);
    }
    if (blue.outline) blue.outline.dispose();
    return { key: skin?.id || '', group, dispose() { group.removeFromParent(); for (const geo of geos) geo.dispose(); } };
  }
  // Paints each half: { A, B } are board skins ({ id, tiles, accent }) or null.
  function setBoardSkins(next = {}) {
    boardSkins = { A: next.A || null, B: next.B || null };
    if (!env) return;
    for (const side of ['A', 'B']) {
      const skin = boardSkins[side];
      if ((skin?.id || '') === env.halves[side].key) continue;
      env.halves[side].dispose();
      env.halves[side] = sideTiles(env.def, side, skin, env.mat, env.glowMat);
      env.group.add(env.halves[side].group);
      dirty = true;
    }
  }
  const ambientSpot = [0, 0, 0, 0];
  // Each seed keeps one particle object, refilled in place every frame.
  function ambientUpdate(t) {
    if (!env) return;
    const p = env.ambient;
    p.items.length = 0;
    if (!lowFx()) {
      const kind = env.def.ambient;
      const c = burstColor((AMBIENT[kind] || AMBIENT.pollen).color);
      for (const s of env.seeds) {
        const [x, y, z, glow] = ambientAt(kind, s, t, ambientSpot);
        const mote = s.mote ||= { vx: 0, vy: 0, vz: 0, life: 2, g: 0 };
        mote.x = x; mote.y = y; mote.z = z;
        mote.age = 2 - 2 * glow * .9; mote.c = c;
        p.items.push(mote);
      }
    }
    p.update(0);
  }

  // ----- actors -----
  const discGeo = new THREE.CylinderGeometry(.44, .48, .09, 28);
  const rimGeo = new THREE.TorusGeometry(.45, .035, 6, 32); rimGeo.rotateX(Math.PI / 2);
  const bubbleGeo = new THREE.SphereGeometry(.6, 20, 14);
  const ringGeo = new THREE.RingGeometry(.5, .62, 40); ringGeo.rotateX(-Math.PI / 2);
  const swooshGeo = new THREE.RingGeometry(.35, .62, 24, 1, -.9, 1.8);
  const shadowGeo = new THREE.CircleGeometry(.52, 20); shadowGeo.rotateX(-Math.PI / 2);
  const pairGeo = new THREE.TorusGeometry(.5, .02, 6, 28); pairGeo.rotateX(Math.PI / 2);
  const discMat = new THREE.MeshToonMaterial({ color: '#243044', gradientMap: toon });
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#140e0c', transparent: true, depthWrite: false, opacity: .38 });
  // Instanced parts (arena/batch.mjs): every creature's ground shadow, base disc,
  // rim, team ring, star gems and health bar strips are drawn a kind at a time.
  // ?batch=0 in the URL (options.batch) draws them one by one, as before 2.12.
  const batching = options.batch?.() !== false;
  // World matrices are updated once per frame by the loop, before the batches
  // read them, so the renderer does not walk the scene a second time.
  scene.matrixWorldAutoUpdate = false;
  const rimBatchMat = new THREE.MeshBasicMaterial({ name: 'rim-batch', color: '#ffffff' });
  const teamBatchMat = new THREE.MeshBasicMaterial({ name: 'team-batch', color: '#ffffff', transparent: true, opacity: .85, depthWrite: false });
  const batches = batching ? {
    shadow: makeBatch(scene, shadowGeo, shadowMat, { renderOrder: 1 }),
    disc: makeBatch(scene, discGeo, discMat, { castShadow: high, receiveShadow: true }),
    rim: makeBatch(scene, rimGeo, rimBatchMat, { color: true }),
    team: makeBatch(scene, ringGeo, teamBatchMat, { color: true }),
    bar: makeSpriteBatch(scene, { renderOrder: 10 }),
  } : null;
  const gemBatches = new Map();
  function batchPart(actor, batch, proxy) {
    if (!batch) return;
    batch.add(proxy);
    (actor.batched ||= []).push([batch, proxy]);
  }
  function syncBatches() {
    if (!batches) return;
    for (const batch of Object.values(batches)) batch.sync(camera);
    for (const batch of gemBatches.values()) batch.sync(camera);
  }
  const gemPacks = new Map();
  function gemSprite(color) {
    let pack = gemPacks.get(color);
    if (!pack) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const g = canvas.getContext('2d');
      g.translate(32, 32);
      const diamond = size => { g.beginPath(); g.moveTo(0, -size); g.lineTo(size * .75, 0); g.lineTo(0, size); g.lineTo(-size * .75, 0); g.closePath(); };
      g.fillStyle = '#140c08';
      diamond(30); g.fill();
      g.fillStyle = color;
      diamond(21); g.fill();
      g.fillStyle = color === STAR_METAL[2] ? '#d5e4f6' : color === STAR_METAL[1] ? '#ffc48a' : '#fff3c0';
      diamond(8); g.fill();
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      pack = { map, material: new THREE.SpriteMaterial({ map, transparent: true, depthTest: false, depthWrite: false }) };
      gemPacks.set(color, pack);
      if (batching) gemBatches.set(color, makeSpriteBatch(scene, { map, color: false, renderOrder: 30, capacity: 16 }));
    }
    const sprite = new THREE.Sprite(pack.material);
    sprite.userData.gem = color;
    sprite.scale.set(.5, .5, 1);
    sprite.renderOrder = 30;
    return sprite;
  }
  // Shader variants that otherwise first appear mid-fight (lightning's line,
  // the plain health-bar sprite, two-sided glows) compile with the first frame:
  // invisible stand-ins drawn once, then hidden but kept, so their compiled
  // programs stay alive. tests/stage.test.mjs checks no program is new in a fight.
  const warmGeo = new THREE.PlaneGeometry(.01, .01), warmLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, .01, 0)]);
  const warm = [
    new THREE.Line(warmLineGeo, new THREE.LineBasicMaterial({ transparent: true, opacity: 0, depthTest: false })),
    new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, opacity: 0, depthTest: false, depthWrite: false })),
    // A textured sprite (projectile glows). The star gems used to compile it in
    // the shop; they are instanced now (arena/batch.mjs).
    new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, transparent: true, opacity: 0, depthWrite: false })),
    // A plain opaque basic mesh (the creatures' rims drew it in the shop before
    // 2.12). Opaque, so it is scaled to nothing below instead of faded.
    Object.assign(new THREE.Mesh(warmGeo, new THREE.MeshBasicMaterial()), { name: 'warm-opaque' }),
    new THREE.Mesh(warmGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })),
    // A textured basic mesh: shield bubbles carry their crack pattern (2.15).
    new THREE.Mesh(warmGeo, new THREE.MeshBasicMaterial({ map: crackMap(0), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })),
    new THREE.Mesh(warmGeo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true })),
  ];
  for (const object of warm) {
    if (object.name === 'warm-opaque') object.scale.setScalar(0);
    object.frustumCulled = false;
    object.onAfterRender = () => { object.onAfterRender = () => {}; object.visible = false; };
    scene.add(object);
  }
  const actors = new Map();
  const fx = [];
  const pool = { spell: [], bolt: [], damage: [], flash: [], ring: [], swoosh: [] };
  const shaft = new THREE.CylinderGeometry(.016, .016, .42, 6).rotateX(Math.PI / 2);
  const tip = new THREE.ConeGeometry(.04, .1, 4).rotateX(Math.PI / 2).translate(0, 0, .24);
  function release(mesh) {
    mesh.material?.dispose?.();
    if (mesh.userData.pool) for (const child of mesh.children) child.material.dispose();
  }
  const floaters = [];
  const later = [];
  let frame = 0, stopped = false, clock = 0, lastFrame = performance.now(), relicsBusy = false, gateBusy = false;
  let view = { shop: true, selected: null, hover: null, targets: false, enemyCells: [] };
  let fight = null;
  let shake = 0, timeScale = 1, slowUntil = 0, focus = null, focusUntil = 0;
  let showcase = null;
  const now = () => clock;
  // Recent frame intervals and the main-thread cost of each drawn frame, split
  // into updating the scene and rendering it (stats() and the ?perf=1 overlay).
  const frameTimes = makeSampleRing(240), updateTimes = makeSampleRing(240), renderTimes = makeSampleRing(240);

  function barSprite(color) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ name: 'bar', color, transparent: true, depthTest: false, depthWrite: false }));
    sprite.renderOrder = 10;
    return sprite;
  }
  const labels = new Map();
  function label(text, color) {
    const key = text + color;
    if (labels.has(key)) return labels.get(key);
    const c = document.createElement('canvas');
    c.width = 160; c.height = 48;
    const g = c.getContext('2d');
    g.font = '900 34px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 8; g.strokeStyle = '#120c08'; g.strokeText(text, 80, 26);
    g.fillStyle = color; g.fillText(text, 80, 26);
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    labels.set(key, texture);
    return texture;
  }

  // The plate under a creature while you plan: its stars, and a chip with the
  // icon of the equipment it wears.
  function rankLabel(star, gear) {
    const key = 'rank:' + star + ':' + (gear || '');
    if (labels.has(key)) return labels.get(key);
    const c = document.createElement('canvas');
    c.width = 200; c.height = 64;
    const g = c.getContext('2d');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const text = star > 1 ? '★'.repeat(star) : '';
    g.font = '900 34px system-ui, sans-serif';
    const textWidth = text ? g.measureText(text).width : 0;
    const chip = gear ? 58 : 0;
    const gap = text && gear ? 6 : 0;
    let x = 100 - (textWidth + gap + chip) / 2;
    if (text) {
      g.lineWidth = 8; g.strokeStyle = '#120c08'; g.strokeText(text, x + textWidth / 2, 34);
      g.fillStyle = '#ffd98a'; g.fillText(text, x + textWidth / 2, 34);
      x += textWidth + gap;
    }
    if (gear) {
      g.beginPath(); g.arc(x + 29, 32, 26, 0, Math.PI * 2);
      g.fillStyle = '#16283a'; g.fill();
      g.lineWidth = 5; g.strokeStyle = '#9fd8ff'; g.stroke();
      g.font = '900 32px system-ui, sans-serif'; g.fillStyle = '#eaf6ff'; g.fillText(gear, x + 29, 34);
    }
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    labels.set(key, texture);
    return texture;
  }

  function createActor(unit) {
    const teamTint = TEAM[unit.side] || '#fff4e0';
    const blueprint = blueprintFor(unit.card, unit.star || 1);
    const rig = instantiate(blueprint, { shadows: high, team: teamTint });
    const holder = new THREE.Group();
    const commander = !!unit.commander;
    const rank = unit.star || 1;
    const starScale = [1, 1.06, 1.1][rank - 1] || 1;
    // Figures fill more of the cell. Commanders stay on their dais at the old proportion.
    const scale = (commander ? 1.26 : 1.12) * Math.min(1.2, rig.spec.size || 1) * starScale * (unit.token ? .85 : 1);
    rig.root.scale.setScalar(scale);
    const lift = new THREE.Group();
    lift.add(rig.root);
    holder.add(lift);
    const base = new THREE.Group();
    let pips = null, pairMark = null, gearSprite = null;
    if (!commander) {
      const shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.position.y = .02;
      shadow.renderOrder = 1;
      shadow.scale.set(1.15, 1, .82);
      holder.add(shadow);
      const disc = new THREE.Mesh(discGeo, discMat);
      disc.position.y = .045; disc.receiveShadow = true; disc.castShadow = high;
      // The rim stays the team color. Star level lives on the gems, not a gold ring.
      const rimMesh = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ color: unit.rim || teamTint }));
      rimMesh.position.y = .09;
      const team = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: teamTint, transparent: true, opacity: .85, depthWrite: false }));
      team.position.y = .095; team.scale.setScalar(.82);
      pips = new THREE.Group();
      // Rank gems: a small row tucked against the front of the base.
      const span = .2;
      for (let i = 0; i < rank; i++) {
        const gem = gemSprite(STAR_METAL[rank] || STAR_METAL[1]);
        gem.scale.set(.22, .22, 1);
        gem.position.set((i - (rank - 1) / 2) * span, .16, .52);
        pips.add(gem);
      }
      base.add(disc, rimMesh, team, pips);
      pairMark = new THREE.Mesh(pairGeo, new THREE.MeshBasicMaterial({ color: '#9fe8ff', transparent: true, opacity: .45, depthWrite: false }));
      pairMark.position.y = .11;
      pairMark.visible = !!unit.pair;
      base.add(pairMark);
      gearSprite = new THREE.Sprite(new THREE.SpriteMaterial({ name: 'gear-chip', map: rankLabel(1, unit.gearIcon || ''), transparent: true, depthTest: true }));
      gearSprite.position.set(0, .2, -.36);
      gearSprite.scale.set(.46, .18, 1);
      gearSprite.visible = !!unit.gearIcon;
      gearSprite.renderOrder = 4;
      base.add(gearSprite);
      base.userData = { team, size: .92 + (scale - .9) * .35 };
      base.scale.setScalar(base.userData.size);
    }
    holder.add(base);
    const bar = new THREE.Group();
    const width = commander ? 0 : .68;
    const bg = barSprite('#1a1214'); bg.scale.set(width + .07, .14, 1);
    const lag = barSprite('#ffe2b0'); lag.scale.set(width, .095, 1); lag.renderOrder = 9;
    const fill = barSprite(BAR[unit.side]); fill.scale.set(width, .095, 1); fill.renderOrder = 11;
    const shield = barSprite('#f4f6ff'); shield.position.y = .075; shield.scale.set(0, .05, 1); shield.renderOrder = 11;
    if (!commander) bar.add(bg, lag, fill, shield);
    const height = rig.dims.height * scale + .18;
    bar.position.y = height;
    holder.add(bar);
    const bubble = new THREE.Mesh(bubbleGeo, new THREE.MeshBasicMaterial({ color: '#cfe8ff', map: crackMap(0), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    bubble.position.y = rig.dims.height * scale * .5;
    bubble.scale.set(scale * 1.1, scale * 1.2, scale * 1.1);
    bubble.visible = false;
    holder.add(bubble);
    const stunRing = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.SpriteMaterial({ name: 'stun', map: star, color: '#ffe680', transparent: true, depthTest: false, blending: THREE.AdditiveBlending });
      const s = new THREE.Sprite(mat);
      s.scale.setScalar(.2); s.userData.a = i / 3 * Math.PI * 2; stunRing.add(s);
    }
    stunRing.position.y = height - .05; stunRing.visible = false;
    holder.add(stunRing);
    const yaw = unit.side === 'A' ? Math.PI / 2 : -Math.PI / 2;
    holder.rotation.y = yaw;
    holder.scale.setScalar(zoomFor(commander));
    scene.add(holder);
    const parts = { batched: null };
    if (batches && !commander) {
      batchPart(parts, batches.shadow, holder.children.find(o => o.geometry === shadowGeo));
      for (const child of base.children) {
        if (child.geometry === discGeo) batchPart(parts, batches.disc, child);
        else if (child.geometry === rimGeo) batchPart(parts, batches.rim, child);
        else if (child.geometry === ringGeo) batchPart(parts, batches.team, child);
      }
      for (const gem of pips?.children || []) batchPart(parts, gemBatches.get(gem.userData.gem), gem);
      for (const sprite of bar.children) batchPart(parts, batches.bar, sprite);
    }
    return {
      batched: parts.batched,
      key: unit.key, side: unit.side, commander, holder, lift, rig, base, bar, fill, lag, shield, width, scale, height, bubble, stunRing,
      pips, pairMark, gearSprite,
      hp: unit.hp, maxHp: unit.maxHp || unit.hp || 1, shown: 1, ratio: 1, shieldValue: unit.shield || 0,
      from: holder.position.clone(), to: holder.position.clone(), moveAt: -9, moveDur: 0,
      attack: 1, attackAt: -9, attackDur: .5, hit: 0, hitAt: -9, castAt: -9, walking: 0, phase: Math.random() * 6,
      yaw, yawTarget: yaw, knock: new THREE.Vector3(), knockAt: -9, dead: false, deadAt: -9, cheerUntil: -9, popAt: -9, stunUntil: -9, flashAt: -9, bubbleAt: -9, riseAt: -9, shieldPeak: unit.shield || 0, crack: 0,
      cardId: unit.card.id, star: rank, rim: unit.rim || null, colors: unit.card.colors || [], gear: unit.gearIcon || null,
      pair: !!unit.pair, castColor: new THREE.Color('#ffe7a8'),
    };
  }

  function disposeActor(actor) {
    for (const [batch, proxy] of actor.batched || []) batch.remove(proxy);
    scene.remove(actor.holder);
    disposeRig(actor.rig);
    for (const child of actor.base.children) {
      if (!child.material || child.material === discMat || child === actor.pips) continue;
      child.material.dispose();
    }
    for (const sprite of actor.bar.children) sprite.material.dispose();
    actor.bubble.material.dispose();
    for (const s of actor.stunRing.children) s.material.dispose();
  }

  const UP = new THREE.Vector3(0, 1, 0);
  const lifted = actor => actor.commander ? .3 : 0;
  function headOf(actor) {
    return actor.holder.position.clone().setY(lifted(actor) + (actor.commander ? actor.rig.dims.headY * actor.scale : actor.height * .72) * actor.holder.scale.y);
  }
  function chestOf(actor) {
    return actor.holder.position.clone().setY(lifted(actor) + (actor.commander ? actor.rig.dims.headY * actor.scale * .8 : actor.height * .5) * actor.holder.scale.y);
  }
  function mouthOf(actor) {
    const m = muzzle(actor.rig).multiplyScalar(actor.scale * actor.holder.scale.y);
    m.applyAxisAngle(UP, actor.yaw);
    return actor.holder.position.clone().add(m).setY(m.y + lifted(actor));
  }
  function face(actor, point) {
    const dx = point.x - actor.holder.position.x, dz = point.z - actor.holder.position.z;
    if (Math.abs(dx) + Math.abs(dz) > .01) actor.yawTarget = Math.atan2(dx, dz);
  }
  // Bars grow from their left edge: shift the sprite's center so its left edge stays put.
  function setBar(sprite, width, part) {
    sprite.scale.x = Math.max(1e-4, width * part);
    sprite.center.x = width / 2 / sprite.scale.x;
  }
  function paintBar(actor) {
    if (!actor.width) return;
    actor.ratio = Math.max(0, Math.min(1, actor.hp / Math.max(1, actor.maxHp)));
    setBar(actor.fill, actor.width, actor.ratio);
    setBar(actor.shield, actor.width, Math.min(1, actor.shieldValue / Math.max(1, actor.maxHp)));
  }
  function homeOf(unit) {
    return unit.commander ? daisSpot(unit.side) : cellToWorld(unit.x, unit.y);
  }

  // A creature made during a fight (a token, or one that returns): its actor
  // joins the field where the event puts it, with a puff when shown live.
  function spawnActor(event, live) {
    const unit = event.unit;
    if (!fight || !unit) return null;
    const key = event.side + ':' + unit.instanceId;
    if (actors.has(key)) return actors.get(key);
    const actor = createActor({ ...unit, key, side: event.side, card: fight.cardFor(unit), rim: fight.rimFor?.(event.side) || null });
    actors.set(key, actor);
    const w = homeOf(unit);
    actor.holder.position.set(w.x, 0, w.z);
    actor.from.copy(actor.holder.position); actor.to.copy(actor.holder.position);
    actor.hp = unit.hp; actor.maxHp = unit.maxHp || unit.hp || 1; actor.shieldValue = unit.shield || 0;
    paintBar(actor);
    actor.shown = actor.ratio;
    setBar(actor.lag, actor.width || 1, actor.ratio);
    // A creature that comes back (not a token) climbs out of the ground in a pale light.
    const back = live && unit.token === false;
    if (back) { canvas.dataset.revives = String((Number(canvas.dataset.revives) || 0) + 1); fight.onCue?.('revive'); }
    if (live && motion()) {
      actor.popAt = now();
      ring(actor.holder.position, unit.token ? '#ffe7a8' : '#9dffb8', 1.1, .6);
      puffs.burst(actor.holder.position.clone().setY(.2), '#fff4d8', 8, { up: .8, speed: .9, life: .6, spread: .6 });
      if (back) {
        actor.riseAt = now();
        if (flashOn(feelNow())) beam(actor.holder.position.clone().setY(5), actor.holder.position.clone().setY(.2), '#cfe8ff');
        sparks.burst(chestOf(actor), '#cfe8ff', particles(16, feelNow()) || 6, { inward: true, life: .5, spread: 1.1 });
        after(.45, () => ring(actor.holder.position, '#e8f4ff', 1.4, .5));
      }
    }
    return actor;
  }

  // The HUD badge already includes a copy sitting on the bench. Mirror it onto
  // the base ring, on top of a pair that is entirely on the board.
  // The badges are read from the DOM after a change, and a few times a second
  // otherwise, not on every frame.
  let marked = new Set(), markedAt = -9;
  function syncPairRings() {
    if (fight) return;
    if (dirty || clock - markedAt > .25 || clock < markedAt) {
      markedAt = clock;
      try { marked = new Set(pairedUnitIds().map(id => 'A:' + id)); } catch { marked = new Set(); }
    }
    for (const actor of actors.values()) {
      if (!actor.pairMark) continue;
      const show = !!(actor.boardPair || marked.has(actor.key)) && view.shop && !actor.dead;
      actor.pair = show;
      actor.pairMark.visible = show;
    }
  }

  // Shop view: place every creature on its cell. Keeps actors that still exist.
  function setScene(next) {
    dirty = true;
    view = { ...view, ...next };
    if (fight) return;
    const seen = new Set();
    // Two copies of the same creature on your half are one merge away. Count
    // them here so the base ring does not need a change in the HUD module.
    const pairCount = new Map();
    for (const unit of next.units || []) {
      if (unit.commander || unit.side !== 'A' || !unit.card || (unit.star || 1) >= 3) continue;
      const id = unit.card.id + ':' + (unit.star || 1);
      pairCount.set(id, (pairCount.get(id) || 0) + 1);
    }
    for (const unit of [...(next.units || []), ...(next.commanders || [])]) {
      seen.add(unit.key);
      let actor = actors.get(unit.key);
      if (actor && (actor.cardId !== unit.card.id || actor.star !== (unit.star || 1) || actor.rim !== (unit.rim || null))) { disposeActor(actor); actor = null; }
      // Equipping only changes the chip on the base. Stars stay on the gems.
      if (actor && actor.gear !== (unit.gearIcon || null) && actor.gearSprite) {
        actor.gear = unit.gearIcon || null;
        actor.gearSprite.material.map = rankLabel(1, actor.gear || '');
        actor.gearSprite.material.needsUpdate = true;
        actor.gearSprite.visible = !!actor.gear;
      }
      const fresh = !actor;
      if (!actor) { actor = createActor(unit); actors.set(unit.key, actor); }
      if (actor.pairMark) {
        const id = unit.card?.id + ':' + (unit.star || 1);
        actor.boardPair = unit.side === 'A' && pairCount.get(id) === 2;
        actor.pair = actor.boardPair;
        actor.pairMark.visible = actor.pair;
      }
      const w = homeOf(unit);
      actor.holder.position.set(w.x, lifted(actor), w.z);
      actor.from.copy(actor.holder.position); actor.to.copy(actor.holder.position);
      actor.moveAt = -9;
      actor.hp = unit.hp; actor.maxHp = unit.maxHp || unit.hp || 1; actor.shieldValue = unit.shield || 0; actor.shown = 1;
      actor.dead = unit.hp <= 0;
      actor.stunUntil = -9; actor.cheerUntil = -9; actor.knockAt = -9; actor.riseAt = -9; actor.shieldPeak = actor.shieldValue; actor.crack = 0;
      actor.hpOrder = actor.shieldOrder = 0;
      actor.enterAt = actor.finishAt = actor.impactAt = actor.critTick = actor.spellTick = -9;
      actor.yawTarget = actor.yaw = unit.side === 'A' ? Math.PI / 2 : -Math.PI / 2;
      actor.holder.rotation.set(0, actor.yaw, 0);
      actor.lift.rotation.set(0, 0, 0); actor.lift.position.set(0, 0, 0);
      if (actor.base.userData.size) actor.base.scale.setScalar(actor.base.userData.size);
      actor.holder.visible = !showcase;
      setRigOpacity(actor.rig, actor.dead ? .3 : 1);
      actor.bar.visible = !actor.dead;
      paintBar(actor);
      actor.shown = actor.ratio;
      setBar(actor.lag, actor.width || 1, actor.ratio);
      if (fresh && next.pop && motion()) { actor.popAt = now(); puffs.burst(actor.holder.position.clone().setY(.2), '#fff4d8', 6, { up: .6, speed: .8, life: .5, spread: .6 }); }
    }
    for (const [keyName, actor] of actors) if (!seen.has(keyName)) { disposeActor(actor); actors.delete(keyName); }
    if (next.celebrate) celebrate(next.celebrate);
  }

  // A merge: light converges on the creature, it pops up a size, stars burst.
  function celebrate(key) {
    const actor = actors.get(key);
    if (!actor) return;
    const at = chestOf(actor);
    if (!motion()) { actor.popAt = now(); return; }
    sparks.burst(at, '#ffe58a', 40, { inward: true, life: .45, spread: 1.3 });
    after(.42, () => {
      actor.popAt = now();
      flashStar(at, '#fff3c0', 1.6);
      sparks.burst(at, '#ffd36a', 30, { up: 1.4, speed: 2, life: .8, gravity: -.6 });
      ring(actor.holder.position, '#ffe58a', 1.4, .6);
      // Feel: a pillar of light, a second shockwave, shards in its colors and a small thump.
      // (particles() thins for Battery saver; the spark pool's own scale thins again for Low effects.)
      const feel = feelNow(), top = actor.star >= 3, shards = particles(FEEL.merge.shards / 2, feel);
      if (flashOn(feel)) beam(actor.holder.position.clone().setY(FEEL.merge.beamHeight), actor.holder.position.clone().setY(.2), top ? '#ffe08a' : '#fff3c0');
      after(.1, () => ring(actor.holder.position, top ? '#ffd36a' : '#fff3c0', top ? 2.4 : 1.9, .55));
      if (shards) for (const color of shardColors(actor.colors)) sparks.burst(at, color, shards, { up: 2, speed: 2.4, life: .7, gravity: -2.4, spread: .5 });
      feelShake(top ? 'upgrade' : 'merge');
    });
  }


  // ----- 2.15 presentation: shield wear, telegraphs, commander flourishes -----
  // Crack patterns painted once per stage and shared by every bubble. White
  // keeps the bubble's glow; the dark lines read as cracks in it.
  function crackMap(stage) {
    const cache = crackMap.cache || (crackMap.cache = []);
    if (cache[stage]) return cache[stage];
    const size = 64, c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.fillRect(0, 0, size, size);
    if (stage) {
      // A fixed pattern (no Math.random), so every bubble cracks the same way.
      let seed = 7 + stage * 31;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      g.strokeStyle = '#1a1a22'; g.lineCap = 'round';
      const lines = stage === 1 ? 2 : stage === 2 ? 5 : 9;
      for (let i = 0; i < lines; i++) {
        let x = size * (.2 + rnd() * .6), y = size * (.15 + rnd() * .7);
        g.lineWidth = stage === 3 ? 2.4 : 1.8;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 4; k++) { x += (rnd() - .5) * size * .4; y += (rnd() - .5) * size * .4; g.lineTo(x, y); }
        g.stroke();
      }
    }
    const texture = new THREE.CanvasTexture(c);
    texture.colorSpace = THREE.SRGBColorSpace;
    cache[stage] = texture;
    return texture;
  }
  const SHIELD_TINT = [null, new THREE.Color('#cfe8ff'), new THREE.Color('#e6dcff'), new THREE.Color('#ffd2b0')];
  function wearShield(actor) {
    if (actor.shieldValue > actor.shieldPeak) actor.shieldPeak = actor.shieldValue;
    const stage = shieldStage(actor.shieldValue, actor.shieldPeak);
    if (stage === actor.crack) return;
    const worse = stage > actor.crack && actor.crack > 0;
    actor.crack = stage;
    actor.bubble.material.map = crackMap(stage - 1);
    actor.bubble.material.color.copy(SHIELD_TINT[stage] || SHIELD_TINT[1]);
    if (worse && motion()) sparks.burst(chestOf(actor), '#e8f4ff', stage === 3 ? 8 : 5, { speed: 1.4, life: .4, spread: .6, gravity: -2 });
  }
  // The shield shatters: glass shards, a white pop and a short ring.
  function shieldBreak(actor) {
    actor.shieldPeak = 0; actor.crack = 0;
    actor.bubble.material.map = crackMap(0);
    actor.bubble.material.color.copy(SHIELD_TINT[1]);
    canvas.dataset.shieldBreaks = String((Number(canvas.dataset.shieldBreaks) || 0) + 1);
    fight?.onCue?.('shield-break');
    const at = chestOf(actor);
    if (!motion()) { ring(actor.holder.position, '#cfe8ff', .9, .35); return; }
    const feel = feelNow(), shards = particles(18, feel);
    sparks.burst(at, '#e8f4ff', shards || 6, { speed: 2.6, up: 1.2, life: .55, gravity: -3, spread: .5 });
    sparks.burst(at, '#9fd8ff', Math.max(3, Math.round((shards || 6) / 2)), { speed: 1.8, up: .6, life: .45, gravity: -2.4, spread: .4 });
    if (flashOn(feel)) flashStar(at, '#f4fbff', 1);
    ring(actor.holder.position, '#cfe8ff', 1.2, .4);
    feelShake('kill');
  }
  // A ground marker that closes in on a spell's target before it lands.
  // A boss move: its cells glow and pulse faster until the blow lands, then
  // flash. All of a mark's cells are one mesh, so a mark costs one draw.
  function cellsGeo(cells) {
    const hx = CELL.L * .45, hz = CELL.W * .45, pos = new Float32Array(cells.length * 18);
    cells.forEach((cell, i) => {
      const w = cellToWorld(cell.x, cell.y), o = i * 18;
      pos.set([w.x - hx, 0, w.z - hz, w.x - hx, 0, w.z + hz, w.x + hx, 0, w.z + hz, w.x - hx, 0, w.z - hz, w.x + hx, 0, w.z + hz, w.x + hx, 0, w.z - hz], o);
    });
    // Normals and uvs like a plane's, so it shares the ring's compiled shader.
    const normal = new Float32Array(pos.length), uv = new Float32Array(cells.length * 12);
    for (let i = 1; i < normal.length; i += 3) normal[i] = 1;
    for (let i = 0; i < cells.length; i++) uv.set([0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0], i * 12);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return geo;
  }
  function cellsMesh(cells, color, y) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(cellsGeo(cells), mat);
    mesh.position.y = y;
    return mesh;
  }
  function bossMark(cells, color, life) {
    canvas.dataset.bossMarks = String((Number(canvas.dataset.bossMarks) || 0) + 1);
    const mesh = cellsMesh(cells, color, .06);
    addFx(mesh, life, p => {
      const beat = motion() ? .5 + .5 * Math.sin(p * p * 26) : 1;
      mesh.material.opacity = (.18 + p * .42) * (.6 + .4 * beat);
    }, () => mesh.geometry.dispose());
  }
  function bossBlow(cells, color) {
    canvas.dataset.bossBlows = String((Number(canvas.dataset.bossBlows) || 0) + 1);
    const mesh = cellsMesh(cells, color, .07);
    addFx(mesh, .5, p => { mesh.material.opacity = .95 * (1 - p); }, () => mesh.geometry.dispose());
    if (motion()) {
      const spots = cells.map(cell => cellToWorld(cell.x, cell.y));
      const mid = new THREE.Vector3(spots.reduce((a, w) => a + w.x, 0) / spots.length, .1, spots.reduce((a, w) => a + w.z, 0) / spots.length);
      const reach = Math.max(...spots.map(w => Math.hypot(w.x - mid.x, w.z - mid.z)));
      ring(mid, color, 1.2 + reach * .9, .55);
      for (const w of spots) sparks.burst(new THREE.Vector3(w.x, .4, w.z), color, 4, { up: 1.8, speed: 1.4, life: .5, spread: .35 });
    }
    feelShake('heavySpell');
  }
  function marker(at, color, life = .45) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(ringGeo, mat);
    mesh.position.set(at.x, .13, at.z);
    canvas.dataset.markers = String((Number(canvas.dataset.markers) || 0) + 1);
    addFx(mesh, life, p => { mesh.scale.setScalar(1.7 - ease(p) * 1.05); mat.opacity = p < .2 ? p * 4 : .8 * (1 - (p - .2) / .8); });
  }
  // A commander's own entrance (kind 'enter') or win (kind 'win').
  function commanderFlourish(side, kind = 'enter') {
    const actor = commanderOf(side);
    if (!actor || !actor.holder.visible) return false;
    const look = flourishFor(actor.cardId), [c0, c1, c2] = look.colors;
    const base = actor.holder.position, head = headOf(actor), chest = chestOf(actor);
    const win = kind === 'win', big = win ? 1.35 : 1;
    canvas.dataset.flourishes = String((Number(canvas.dataset.flourishes) || 0) + 1);
    fight?.onCue?.(win ? 'commander-win' : 'entrance');
    actor.castAt = now(); actor.castColor.set(c0);
    if (win) actor.cheerUntil = now() + 2.2;
    if (!motion()) { ring(base, c0, 1.6, .5); return true; }
    const feel = feelNow(), flash = flashOn(feel), n = count => Math.max(2, particles(count, feel) || Math.round(count * .3));
    switch (look.style) {
      case 'prism':
        look.colors.forEach((color, i) => after(i * .08, () => {
          ring(base, color, (1.4 + i * .22) * big, .55);
          sparks.burst(head.clone().setY(head.y * (.4 + i * .15)), color, n(6), { up: 1.6, speed: 1.2, life: .7, spread: .7, gravity: .2 });
        }));
        break;
      case 'blood':
        puffs.burst(base.clone().setY(.25), c2, n(8), { up: 1, speed: .7, life: .9, spread: 1.1, gravity: .3 });
        sparks.burst(chest, c0, n(22) * big, { inward: true, life: .5, spread: 1.5 });
        after(.35, () => { ring(base, c1, 1.7 * big, .5); sparks.burst(head, c1, n(10), { up: 1.4, speed: 1.6, life: .6, spread: .5 }); });
        break;
      case 'ward':
        ring(base, c0, 1.9 * big, .7);
        sparks.burst(head.clone().add(new THREE.Vector3(0, 1.4, 0)), c0, n(16), { up: -.2, speed: .5, life: 1.3, spread: 1.4, gravity: .5 });
        after(.2, () => { actor.bubbleAt = now(); ring(base, c2, 1.3 * big, .6); });
        break;
      case 'storm':
        if (flash) {
          lightning(head.clone().add(new THREE.Vector3(.3, 4.2, 0)), head, c0);
          after(.16, () => lightning(head.clone().add(new THREE.Vector3(-.3, 4.2, 0)), chest, c1));
        } else ring(base, c0, 1.6, .5);
        after(.2, () => ring(base, c1, 1.7 * big, .5));
        break;
      case 'hoard':
        sparks.burst(chest, c0, n(24) * big, { up: 2.6, speed: 2, life: .9, spread: 1, gravity: -2.4 });
        ring(base, c1, 1.9 * big, .6);
        after(.12, () => puffs.burst(base.clone().setY(.3), c1, n(6), { up: .9, speed: .8, life: .6, spread: 1, gravity: .3 }));
        break;
      default: // 'champion'
        if (flash) beam(base.clone().setY(6), base.clone().setY(.3), c0);
        flashStar(head, c1, 1.3 * big);
        ring(base, c0, 1.8 * big, .6);
    }
    if (win) feelShake('merge');
    dirty = true;
    return true;
  }

  // ----- effects -----
  function after(seconds, fn) {
    const at = now() + seconds;
    let i = later.length;
    while (i && later[i - 1].at <= at) i--;
    later.splice(i, 0, { at, fn });
  }
  function addFx(mesh, life, update, dispose) {
    const item = { mesh, at: now(), life, update, dispose };
    if (fx.length >= (lite || quality === 'low' ? 50 : 70)) { dropFx(item); return; }
    scene.add(mesh);
    fx.push(item);
  }
  function dropFx({ mesh, dispose }) {
    scene.remove(mesh);
    const list = pool[mesh.userData.pool];
    if (list && list.length < 18) {
      // Text textures are owned by the shared label cache.
      if (mesh.userData.pool === 'damage') mesh.material.map = null;
      list.push(mesh);
    }
    else release(mesh);
    dispose?.();
  }
  function flashStar(at, color, size = 1) {
    // Decorative flashes yield to health labels and projectiles during bursts.
    if (fx.length >= (lite || lowFx() ? 22 : 36)) return;
    const sprite = pool.flash.pop() || new THREE.Sprite(new THREE.SpriteMaterial({ name: 'flash-star', map: star, color, transparent: true, depthTest: false, blending: THREE.AdditiveBlending }));
    sprite.userData.pool = 'flash';
    sprite.material.color.set(color);
    sprite.position.copy(at); sprite.renderOrder = 11;
    addFx(sprite, .22, p => { sprite.scale.setScalar(size * (.3 + ease(p) * .9)); sprite.material.opacity = 1 - p; sprite.material.rotation = p * 1.5; });
  }
  // A color bond lights up: motes in the bond's colors spiral up around the
  // commander, one strand per color. No words: the colors say which bond.
  const BOND_HEX = { W: '#fff3c4', U: '#5cb8ff', B: '#b77cff', R: '#ff6a3a', G: '#7ee05a' };
  function bondSwirl(side, colors = []) {
    if (!motion() || !colors.length) return false;
    const actor = [...actors.values()].find(entry => entry.commander && entry.side === side);
    const center = actor ? actor.holder.position.clone() : new THREE.Vector3(daisSpot(side).x, .3, daisSpot(side).z);
    const tall = actor ? Math.max(1.4, actor.rig.dims.headY * actor.scale * actor.holder.scale.y + .5) : 2;
    const strands = colors.length;
    const per = Math.max(5, Math.round(16 / strands));
    for (let s = 0; s < strands; s++) {
      const color = BOND_HEX[colors[s]] || '#ffffff';
      for (let i = 0; i < per; i++) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: i % 3 ? dot : star, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        sprite.renderOrder = 12;
        const offset = s / strands * Math.PI * 2 + i * .42, delay = i * .045, size = i % 3 ? .16 : .3;
        addFx(sprite, 1.9, p => {
          const q = Math.min(1, Math.max(0, (p * 1.9 - delay) / (1.9 - delay)));
          const angle = offset + q * Math.PI * 4.5, radius = .95 - q * .35;
          sprite.position.set(center.x + Math.cos(angle) * radius, .25 + q * tall, center.z + Math.sin(angle) * radius);
          sprite.scale.setScalar(size * (q < .1 ? q * 10 : 1));
          sprite.material.opacity = q <= 0 ? 0 : q < .8 ? 1 : (1 - q) * 5;
        });
      }
      ring(center, color, 2.1 - s * .25, .9);
    }
    puffs.burst(center.clone().setY(tall * .6), BOND_HEX[colors[0]] || '#ffffff', 10, { up: 1.2, speed: .8, life: .8, spread: .9 });
    dirty = true;
    return true;
  }
  // While a bond is active its colors keep circling that side's commander.
  const auras = { A: null, B: null };
  function setBondAura(side, colors = []) {
    const key = colors.join('');
    if ((auras[side]?.key || '') === key) return;
    if (auras[side]) { scene.remove(auras[side].group); for (const mote of auras[side].motes) mote.sprite.material.dispose(); }
    auras[side] = null;
    dirty = true;
    if (!key) return;
    const group = new THREE.Group(), motes = [];
    const per = Math.max(3, Math.round(10 / colors.length));
    colors.forEach((color, s) => {
      for (let i = 0; i < per; i++) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: i % 3 ? dot : star, color: BOND_HEX[color] || '#ffffff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        sprite.renderOrder = 12;
        group.add(sprite);
        motes.push({ sprite, offset: (s / colors.length + i / per) * Math.PI * 2, rise: i / per, size: i % 3 ? .15 : .24 });
      }
    });
    scene.add(group);
    auras[side] = { key, group, motes };
  }
  function animateAuras(t) {
    for (const side of ['A', 'B']) {
      const aura = auras[side];
      if (!aura) continue;
      let actor = null;
      for (const entry of actors.values()) if (entry.commander && entry.side === side) { actor = entry; break; }
      aura.group.visible = !!actor && actor.holder.visible && !actor.dead && !showcase && !gateOn;
      if (!aura.group.visible) continue;
      const at = actor.holder.position, grow = actor.holder.scale.y;
      const tall = Math.max(1.3, actor.rig.dims.headY * actor.scale * grow + .3);
      const moving = motion();
      for (const mote of aura.motes) {
        const angle = mote.offset + (moving ? t * 1.65 : 0);
        const q = moving ? (mote.rise + t * .16) % 1 : .2 + mote.rise * .6;
        const radius = (.8 - q * .22) * grow;
        mote.sprite.position.set(at.x + Math.cos(angle) * radius, .18 + q * tall, at.z + Math.sin(angle) * radius);
        mote.sprite.scale.setScalar(mote.size);
        mote.sprite.material.opacity = Math.sin(q * Math.PI) * .85;
      }
    }
  }
  function flatFx(which, geometry, color) {
    const mesh = pool[which].pop() || new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    }));
    mesh.userData.pool = which;
    mesh.material.color.set(color);
    // These overlays are flat. Rendering both faces separately doubles the
    // submissions without adding depth.
    mesh.material.forceSinglePass = true;
    return mesh;
  }
  function ring(at, color, size = 1, life = .5) {
    const mesh = flatFx('ring', ringGeo, color);
    const mat = mesh.material;
    mesh.position.set(at.x, Math.max(.14, at.y + .08), at.z);
    addFx(mesh, life, p => { mesh.scale.setScalar(size * (.4 + p * 1.2)); mat.opacity = 1 - p; });
  }
  function swoosh(actor, target, color) {
    const mesh = flatFx('swoosh', swooshGeo, color);
    const mat = mesh.material;
    const at = actor.holder.position.clone().lerp(target.holder.position, .45);
    at.y = actor.height * .5 * actor.holder.scale.y;
    mesh.position.copy(at);
    const yaw = Math.atan2(target.holder.position.x - actor.holder.position.x, target.holder.position.z - actor.holder.position.z);
    mesh.rotation.set(0, yaw + Math.PI / 2, 0);
    mesh.scale.setScalar(actor.scale * 1.4 * actor.holder.scale.y);
    addFx(mesh, .22, p => { mesh.rotation.z = -1.2 + p * 2.4; mat.opacity = (1 - p) * .85; });
  }
  function clawMarks(target, color) {
    const at = chestOf(target);
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthTest: false, blending: THREE.AdditiveBlending });
      const mesh = new THREE.Mesh(CLAW_GEO, mat);
      mesh.position.copy(at).add(new THREE.Vector3((i - 1) * .12, 0, .1));
      mesh.renderOrder = 11;
      mesh.lookAt(camera.position);
      mesh.rotateZ(.5);
      addFx(mesh, .3, p => { mesh.scale.y = ease(p * 3); mat.opacity = 1 - p; });
    }
  }
  function travelTime(magic, dur) {
    return magic === 'lightning' ? .05 : magic === 'holy' ? .12 : magic === 'bolt' ? dur * .8 : dur;
  }
  function projectile(from, to, magic, { size = 1, arc = .5, dur = .32, onHit, tint } = {}) {
    const color = tint || MAGIC_COLOR[magic] || '#ffffff';
    if (magic === 'lightning') { lightning(from, to, color); after(.05, () => onHit?.()); return; }
    if (magic === 'holy') { beam(from, to, color); after(.12, () => onHit?.()); return; }
    if (magic === 'bolt') { bolt(from, to, size, dur, onHit); return; }
    const geometry = magic === 'frost' ? SHARD_GEO : ORB_GEO;
    let mesh = pool.spell.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial());
      mesh.userData.pool = 'spell';
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ name: 'projectile', map: dot, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(.6);
      mesh.add(glow);
    }
    mesh.geometry = geometry;
    mesh.material.color.set(color);
    mesh.children[0].material.color.set(color);
    mesh.scale.setScalar(size);
    addFx(mesh, dur, p => {
      mesh.position.lerpVectors(from, to, p);
      mesh.position.y += Math.sin(p * Math.PI) * arc;
      mesh.lookAt(to);
      sparks.burst(mesh.position, color, magic === 'fire' ? 2 : 1, { speed: .25, life: .35, gravity: magic === 'fire' ? .6 : 0, spread: .3 });
    });
    after(dur, () => { impact(to, magic, size); onHit?.(); });
  }
  // A ballista bolt: a wooden shaft with a glowing head, flying almost flat.
  function bolt(from, to, size, dur, onHit) {
    let mesh = pool.bolt.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(shaft, new THREE.MeshBasicMaterial({ color: '#8a6440' }));
      mesh.userData.pool = 'bolt';
      const head = new THREE.Mesh(tip, new THREE.MeshBasicMaterial({ color: '#9feaff' }));
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#6fd8ff', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.scale.setScalar(.32);
      glow.position.z = .26;
      mesh.add(head, glow);
    }
    mesh.scale.setScalar(size);
    const aim = to.clone();
    addFx(mesh, dur * .8, p => {
      mesh.position.lerpVectors(from, aim, p);
      mesh.position.y += Math.sin(p * Math.PI) * .12;
      mesh.lookAt(aim);
    });
    after(dur * .8, () => {
      flashStar(aim, '#9feaff', .6 * size);
      sparks.burst(aim, '#ffe2a0', 8 * size, { speed: 1.4, life: .4, spread: .8 });
      sparks.burst(aim, '#6fd8ff', 5 * size, { speed: 1, life: .35, spread: .5 });
      onHit?.();
    });
  }
  function impact(at, magic, size = 1) {
    const color = MAGIC_COLOR[magic] || '#ffd0a0';
    flashStar(at, color, .9 * size);
    sparks.burst(at, color, 14 * size, { speed: 1.8, life: .5, spread: 1 });
    if (magic === 'fire' || magic === 'shadow') puffs.burst(at, magic === 'fire' ? '#ff9a4a' : '#7a3ac0', 4, { speed: .5, up: .6, life: .6, spread: .6, gravity: .3 });
    if (magic === 'nature') sparks.burst(at, '#c9f27a', 8, { speed: 1, up: 1.2, life: .7, gravity: -2 });
    if (magic === 'frost') sparks.burst(at, '#ffffff', 10, { speed: 1.2, life: .6, gravity: -1.5 });
  }
  function lightning(from, to, color) {
    for (let k = 0; k < 2; k++) {
      const pts = [];
      for (let i = 0; i <= 8; i++) {
        const p = new THREE.Vector3().lerpVectors(from, to, i / 8);
        if (i && i < 8) p.add(new THREE.Vector3((Math.random() - .5) * .35, (Math.random() - .5) * .35, (Math.random() - .5) * .35));
        pts.push(p);
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const mat = new THREE.LineBasicMaterial({ color: k ? '#ffffff' : color, transparent: true, depthTest: false });
      const line = new THREE.Line(geo, mat);
      line.renderOrder = 11;
      addFx(line, .22, p => { mat.opacity = p < .5 ? 1 : 1 - (p - .5) * 2; }, () => geo.dispose());
    }
    impact(to, 'lightning', .9);
  }
  function beam(from, to, color) {
    const len = Math.max(.01, from.distanceTo(to));
    const geo = new THREE.CylinderGeometry(.07, .07, len, 8, 1, true);
    geo.translate(0, len / 2, 0); geo.rotateX(Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(from); mesh.lookAt(to);
    addFx(mesh, .35, p => { mat.opacity = 1 - p; mesh.scale.set(1 + p * 2, 1 + p * 2, 1); }, () => geo.dispose());
    impact(to, 'holy', .9);
  }
  function breath(source, target, magic, dur = .55) {
    const from = mouthOf(source), to = chestOf(target);
    const dir = to.clone().sub(from).normalize();
    const steps = Math.round(dur / .04);
    const palette = magic === 'prism' ? ['#ffffff', '#5aa8ff', '#b05aff', '#ff5a3a', '#6aff6a'] : magic === 'lightning' ? ['#fff27a', '#7fd4ff'] : ['#ffd36a', '#ff7a2a', '#ff4a2a'];
    const dist = from.distanceTo(to);
    for (let i = 0; i < steps; i++) after(i * .04, () => {
      puffs.stream(from, dir, palette[i % palette.length], 3, { speed: dist / .45, spread: .28, life: .45 });
      sparks.stream(from, dir, palette[(i + 1) % palette.length], 2, { speed: dist / .4, spread: .35, life: .42 });
    });
    after(.35, () => impact(to, magic === 'prism' ? 'fire' : magic, 1.2));
  }
  function icon(actor, text, color = '#ffffff') {
    const sprite = textSprite(text, color, { size: 54, scale: .55 });
    const at = headOf(actor).add(new THREE.Vector3(0, .5, 0));
    sprite.position.copy(at);
    addFx(sprite, .9, p => { sprite.position.y = at.y + (motion() ? ease(p) * .35 : 0); sprite.material.opacity = p < .7 ? 1 : 1 - (p - .7) / .3; }, () => sprite.material.map.dispose());
  }
  // Screen pixels, y growing downward, matching the fixed HUD at the top.
  function projectWorld(point) {
    const world = new THREE.Vector3(point.x, point.y, point.z);
    const projected = world.clone().project(camera);
    const rect = canvasRect();
    const dist = Math.max(.4, camera.position.distanceTo(world));
    const px = rect.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * dist);
    return {
      x: rect.left + (projected.x * .5 + .5) * rect.width,
      y: rect.top + (-projected.y * .5 + .5) * rect.height,
      px,
    };
  }
  function labelView() {
    const rect = canvasRect();
    const short = rect.height < 520;
    const side = rect.width * (short ? .16 : .1);
    return {
      left: rect.left + side,
      right: rect.right - side,
      bottom: rect.bottom - 6,
    };
  }
  function hudBottom() {
    const height = canvasRect().height;
    return (height < 520 ? 42 : 52) + 4;
  }
  function pruneFloaters(t) {
    for (let i = floaters.length - 1; i >= 0; i--) if (floaters[i].until <= t) floaters.splice(i, 1);
  }
  function barObstacles(t) {
    const bars = [];
    for (const other of actors.values()) {
      if (other.commander || other.dead || !other.holder.visible) continue;
      const p = other.holder.position;
      bars.push({ x: p.x, y: other.height, z: p.z, w: .95, h: .28, rise: 0, until: t + 2, kind: 'bar', key: '', text: '' });
    }
    return bars;
  }
  // A short ability name near the caster. It steps sideways or down to stay
  // under the HUD and clear of other names and the rising heal numbers.
  function nameplate(actor, text, color) {
    if (!actor) return;
    const t = now();
    pruneFloaters(t);
    const head = headOf(actor);
    const scale = .5;
    const placed = placeCastLabel([...floaters, ...barObstacles(t)], {
      x: head.x, y: head.y + .95, z: head.z, w: scale * 2.4, h: scale,
      key: actor.key, text, kind: 'label', rise: 0,
    }, t, { project: projectWorld, hudBottom: hudBottom(), view: labelView(), life: .85 });
    if (!placed) return;
    floaters.push(placed);
    const sprite = textSprite(text, color, { size: 48, scale, outline: '#12080e' });
    sprite.position.set(placed.x, placed.y, placed.z);
    addFx(sprite, placed.life, p => {
      sprite.material.opacity = p < .72 ? 1 : 1 - (p - .72) / .28;
    }, () => sprite.material.map.dispose());
  }
  // Who hit whom reads from the strike itself: the attacker turns and lunges,
  // the target flashes, is pushed away from the attacker and shows the number,
  // and the impact sparks take the attacker's side color. No beams or target rings.
  const STRIKE_SPARK = { A: '#9ff7ee', B: '#ffb4a2' };
  function beginCast(actor, event) {
    if (!actor) return;
    const cue = abilityCue(event);
    actor.castAt = now();
    actor.castColor.set(cue.color);
    if (!actor.commander) nameplate(actor, cue.name, cue.color);
    else nameplate(actor, cue.name, cue.color);
    ring(actor.holder.position, cue.color, actor.commander ? 1.5 : .9, motion() ? .45 : .4);
    return cue;
  }
  // Floating numbers stay readable in a crowded fight: each creature shows at most
  // three small hits at once, with four additional slots for heavy hits.
  const numberLane = new Map();
  let numbersLive = 0;
  function number(actor, text, color, { big = false, heal = false, boost = 1, size = big ? 60 : 46, outline = heal ? HEAL_INK[2] : '#1b0f12' } = {}) {
    if (!actor) return;
    const busy = numberLane.get(actor.key) || 0;
    if (numbersLive >= 18 || (!big && (busy >= 3 || numbersLive >= 14))) return;
    numbersLive += 1;
    after(big ? 1.1 : .9, () => { numbersLive = Math.max(0, numbersLive - 1); });
    const lane = busy + 1;
    numberLane.set(actor.key, lane);
    after(.5, () => numberLane.set(actor.key, Math.max(0, (numberLane.get(actor.key) || 1) - 1)));
    const scale = (big ? .78 : .55) * boost; // feel: bigger hits draw bigger
    const feel = feelNow();
    const grow = big ? 1.3 : 1;
    const t = now();
    pruneFloaters(t);
    const head = headOf(actor);
    const life = big ? 1.1 : .9;
    const placed = placeCastLabel([...floaters, ...barObstacles(t)], {
      x: head.x + (lane % 2 ? -.18 : .18), y: head.y + .25 + lane * .08, z: head.z,
      w: scale * 2.4 * grow, h: scale * grow, rise: .55, kind: 'number', key: actor.key + ':num', text,
    }, t, { project: projectWorld, hudBottom: hudBottom(), view: labelView(), life, max: 24 });
    const at = placed
      ? new THREE.Vector3(placed.x, placed.y, placed.z)
      : head.clone().add(new THREE.Vector3(lane % 2 ? -.18 : .18, .25 + lane * .08, 0));
    floaters.push(placed || { x: at.x, y: at.y, z: at.z, w: scale * 2.4 * grow, h: scale * grow, rise: .55, until: t + life, kind: 'number', key: '', text });
    const sprite = pool.damage.pop() || textSprite(text, color, { size, scale, outline });
    sprite.userData.pool = 'damage';
    if (!sprite.material.map) sprite.material.map = textTexture(text, color, size, outline);
    sprite.material.opacity = 1;
    sprite.scale.set(scale * 2.4, scale, 1);
    sprite.position.copy(at);
    addFx(sprite, big ? 1.1 : .9, p => {
      const s = big ? (p < .15 ? .6 + p / .15 * .7 : Math.max(1, 1.3 - (p - .15))) : numberPop(p, feel);
      sprite.scale.set(scale * 2.4 * s, scale * s, 1);
      sprite.position.y = at.y + ease(p) * .55;
      sprite.material.opacity = p < .65 ? 1 : 1 - (p - .65) / .35;
    });
  }
  function knockback(target, source, amount) {
    if (!target || !source) return;
    const dir = target.holder.position.clone().sub(source.holder.position).setY(0);
    if (dir.lengthSq() < 1e-4) return;
    target.knock.copy(dir.normalize().multiplyScalar(Math.min(.22, .08 + amount / 400)));
    target.knockAt = now();
  }
  function slowmo(seconds = .45, factor = .35) {
    if (!motion()) return;
    timeScale = factor;
    slowUntil = performance.now() + seconds * 1000;
  }
  function lookAt(point, seconds = .7) {
    if (!motion()) return;
    focus = point.clone();
    focusUntil = clock + seconds;
  }
  // ----- game feel (numbers in autobattler/feel.mjs) -----
  // Settings-aware: reduced motion turns these off, Low effects tones them down.
  const feelNow = () => ({ motion: motion(), effects: options.effects?.() || 'full', quality });
  function feelShake(kind) { shake = Math.max(shake, shakeAmount(kind, feelNow())); }
  let stopReady = 0;
  // Hit-stop: the fight clock nearly freezes for a few frames on a heavy blow.
  // It never interrupts a slow-motion beat and waits out a cooldown between stops.
  function hitStop(kind) {
    const real = performance.now();
    if (real < slowUntil || real < stopReady) return;
    const stop = hitStopFor(kind, feelNow(), fight?.speed?.() || 1);
    if (!stop) return;
    timeScale = Math.min(timeScale, stop.scale);
    slowUntil = real + stop.seconds * 1000;
    stopReady = real + FEEL.hitStopCooldown * 1000;
  }

  const actorFor = (side, id) => id ? actors.get(side + ':' + id) : null;
  const other = side => side === 'A' ? 'B' : 'A';
  const magicOf = actor => actor?.rig.spec.projectile || COLOR_MAGIC[actor?.colors[0]] || 'arcane';

  // ----- fight playback -----
  const tickSeconds = () => TICK_MS / 1000 / Math.max(.25, fight?.speed?.() || 1);
  const strikeTime = () => Math.min(.55, Math.max(.3, tickSeconds() * 2.2));

  // A slow bolt and a faster follow-up can arrive in reverse order. Impact
  // effects follow the projectile, but never roll a later HP reading back.
  function hurt(target, source, event, delay, magic) {
    if (!target) return;
    const order = fight.index;
    const critical = source?.critTick === event.tick && (event.via === 'melee' || event.via === 'shot');
    if (critical) source.critTick = -9;
    target.impactAt = Math.max(target.impactAt || 0, now() + delay);
    after(delay, () => {
      if (target.dead) return;
      fight?.onImpact?.(event, critical);
      target.hitAt = now();
      target.flashAt = now();
      const hadShield = target.shieldValue > 0;
      if (order >= (target.hpOrder || 0) && Number.isFinite(event.hp)) { target.hp = event.hp; target.hpOrder = order; }
      if (order >= (target.shieldOrder || 0) && Number.isFinite(event.shield)) { target.shieldValue = event.shield; target.shieldOrder = order; }
      if (hadShield && target.shieldValue <= 0) shieldBreak(target);
      else if (target.shieldValue > 0) target.bubbleAt = now();
      paintBar(target);
      knockback(target, source, event.amount);
      const big = critical || event.amount >= 40;
      const [text, color, size, outline] = damageLabel(event.amount);
      number(target, critical ? '✸' + event.amount : text, critical ? '#ffae55' : color, { big, boost: numberBoost(event.amount), size, outline });
      if (!magic) { flashStar(chestOf(target), '#fff6e0', big ? 1.2 : .8); sparks.burst(chestOf(target), (source && STRIKE_SPARK[source.side]) || '#ffd8b0', big ? 16 : 9, { speed: 1.6, life: .45 }); }
      if (big) { feelShake('big'); hitStop('big'); }
    });
  }

  function apply(event) {
    fight.onEvent?.(event);
    const order = fight.index;
    switch (event.kind) {
      case 'move': {
        const actor = actorFor(event.side, event.sourceId);
        if (!actor) break;
        const w = cellToWorld(event.x, event.y);
        actor.from.copy(actor.holder.position);
        actor.to.set(w.x, 0, w.z);
        actor.moveAt = now();
        actor.moveDur = Math.max(.15, (event.beats || 3) * tickSeconds() * .85);
        face(actor, actor.to);
        break;
      }
      case 'damage': {
        const target = actorFor(event.side, event.targetId);
        const source = actorFor(other(event.side), event.sourceId);
        const worn = event.via === 'melee' || event.via === 'shot' ? fight.gear?.get(other(event.side) + ':' + event.sourceId) : null;
        if (worn) after(.12, () => useRelic(other(event.side), worn, source));
        if (event.via === 'commander') {
          const travel = source?.spellTick === event.tick ? source.travel : .55;
          hurt(target, source, event, travel, 'spell');
          break;
        }
        if (source && target) face(source, target.holder.position);
        if (event.via === 'melee' && source) {
          source.attackAt = now(); source.attackDur = strikeTime();
          const strikeAt = source.attackDur * .5;
          const kind = source.rig.spec.attack;
          if (target) after(strikeAt * .9, () => {
            if (motion() && (kind === 'claw' || kind === 'bite' || kind === 'gore')) clawMarks(target, kind === 'bite' ? '#ffffff' : '#ffe0c0');
            else if (motion()) swoosh(source, target, source.side === 'A' ? '#dffcff' : '#fff0e6');
          });
          hurt(target, source, event, strikeAt, null);
        } else if (event.via === 'shot' && source && target) {
          source.attackAt = now(); source.attackDur = strikeTime();
          const magic = magicOf(source);
          if (source.rig.spec.attack === 'breath') { after(.18, () => breath(source, target, magic, .35)); hurt(target, source, event, .5, magic); }
          else { after(.2, () => projectile(mouthOf(source), chestOf(target), magic, { size: .9, dur: .28 })); hurt(target, source, event, .2 + travelTime(magic, .28), magic); }
        } else {
          if (source && target) { source.castAt = now(); source.castColor.set(MAGIC_COLOR[magicOf(source)] || '#ffffff'); projectile(mouthOf(source), chestOf(target), magicOf(source), { size: .8, dur: .3, arc: .8 }); }
          hurt(target, source, event, source ? travelTime(magicOf(source), .3) : .05, magicOf(source));
        }
        break;
      }
      case 'heal': {
        const entries = Object.entries(event.hps || {});
        // A heal on many allies shows one number, over its source, to keep the field readable.
        const source = actorFor(event.side, event.sourceId);
        const wide = entries.length > 2;
        for (const [id, hp] of entries) {
          const ally = actorFor(event.side, id);
          if (!ally) continue;
          after(.2, () => {
            if (ally.dead || order < (ally.hpOrder || 0)) return;
            ally.hpOrder = order;
            ally.hp = hp; if (hp > ally.maxHp) ally.maxHp = hp; paintBar(ally);
            sparks.burst(chestOf(ally), '#9dffb8', 8, { up: 1.4, gravity: .4, life: .8, spread: .45 });
            if (event.amount && !wide) number(ally, healLabel(event.amount, false)[0], HEAL_INK[0], { heal: true });
          });
        }
        if (wide && event.amount) after(.2, () => number(source && !source.commander ? source : actorFor(event.side, entries[0][0]), healLabel(event.amount, true)[0], HEAL_INK[0], { heal: true }));
        break;
      }
      case 'shield': {
        const source = actorFor(event.side, event.sourceId);
        const target = actorFor(event.side, event.targetId);
        if (source) { beginCast(source, event); if (target && target !== source) projectile(mouthOf(source), chestOf(target), 'holy'); }
        if (target) after(.15, () => { if (order < (target.shieldOrder || 0)) return; target.shieldOrder = order; target.shieldValue = event.shield; paintBar(target); target.bubbleAt = now(); ring(target.holder.position, '#cfe8ff', 1, .5); });
        break;
      }
      case 'ability': {
        const source = actorFor(event.side, event.sourceId);
        if (event.crit && source) source.critTick = event.tick;
        if (event.icon === '⛨' && !event.targetId && fight.gear?.get(event.side + ':' + event.sourceId) === 'sword-of-fire-and-ice') useRelic(event.side, 'sword-of-fire-and-ice', source, { force: true });
        const cue = source ? beginCast(source, event) : abilityCue(event);
        if (event.icon === '⌛' && event.targetId) {
          const target = actorFor(other(event.side), event.targetId);
          if (target) {
            if (source) { face(source, target.holder.position); projectile(mouthOf(source), chestOf(target), magicOf(source), { size: .8, tint: cue.color }); }
            after(.3, () => { target.stunUntil = now() + (event.ticks || 6) * tickSeconds(); });
          }
        } else if (event.icon === '⚡' && source) {
          for (const ally of actors.values()) if (ally.side === event.side && !ally.dead && !ally.commander) sparks.burst(chestOf(ally), '#c9f27a', 6, { up: 1.2, gravity: .2, life: .6, spread: .3 });
        } else if (event.icon === '⚔' && event.team) {
          for (const ally of actors.values()) if (ally.side === event.side && !ally.dead && !ally.commander) ring(ally.holder.position, '#ff9a5a', .9, .5);
        } else if (event.icon === '⚔' && event.targetId) {
          const ally = actorFor(event.side, event.targetId);
          if (ally) { ring(ally.holder.position, '#ff9a5a', .9, .5); sparks.burst(chestOf(ally), '#ff9a5a', 10, { up: 1.5, gravity: .3, life: .7, spread: .35 }); }
        } else if (Number.isFinite(event.shield) && event.targetId) {
          const target = actorFor(other(event.side), event.targetId);
          if (target) { target.shieldOrder = order; const had = target.shieldValue > 0; target.shieldValue = event.shield; paintBar(target); if (had && target.shieldValue <= 0) shieldBreak(target); else sparks.burst(chestOf(target), '#e8f4ff', 18, { speed: 2, life: .5 }); }
        } else if (event.icon === '☠' && source) {
          puffs.burst(chestOf(source), '#7a3ac0', 4, { speed: .4, up: .5, life: .6, spread: .4, gravity: .2 });
        }
        break;
      }
      case 'commander': {
        const caster = actorFor(event.side, event.sourceId);
        const spell = SPELL[event.spellKind] || { color: '#ffd98a' };
        if (fight.casts) {
          fight.casts[event.side] += 1;
          if (fight.casts[event.side] === 1) useRelic(event.side, 'jeweled-lotus', caster, { force: true });
          after(.25, () => useRelic(event.side, 'arcane-signet', caster, { force: true }));
        }
        fight.onSpell?.(event);
        const target = event.targetId ? actorFor(other(event.side), event.targetId) : null;
        const ally = event.allyId ? actorFor(event.side, event.allyId) : null;
        if (caster) {
          caster.spellTick = event.tick;
          caster.travel = event.spellKind === 'spark' ? .05 : event.spellKind === 'fling' ? .65 : .55;
          const cue = abilityCue(event);
          caster.castAt = now(); caster.attackAt = now(); caster.attackDur = .8;
          caster.castColor.set(cue.color);
          nameplate(caster, cue.name, cue.color);
          ring(caster.holder.position, spell.color, 1.8, .9);
          sparks.burst(headOf(caster), spell.color, 26, { up: 2, gravity: .3, life: 1, spread: .8 });
        }
        if (target) marker(target.holder.position, '#ff6a5a');
        else if (ally) marker(ally.holder.position, '#ffe08a');
        if (spell.slow) { slowmo(.5, .4); if (target || ally) lookAt((target || ally).holder.position, .9); }
        if (event.spellKind === 'breath' && caster && target) {
          after(.25, () => breath(caster, target, 'prism', .6));
          feelShake('spell');
        } else if (event.spellKind === 'thirst' && caster && target) {
          after(.2, () => projectile(chestOf(caster), chestOf(target), 'shadow', { size: 1.3, dur: .35 }));
          after(.6, () => { for (let i = 0; i < 6; i++) after(i * .05, () => sparks.stream(chestOf(target), chestOf(caster).sub(chestOf(target)).normalize(), '#ff3d5e', 3, { speed: 5, life: .5 })); });
        } else if (event.spellKind === 'spark' && caster && target) {
          lightning(headOf(caster), chestOf(target), '#7fd4ff');
        } else if (event.spellKind === 'outburst' && target) {
          const top = chestOf(target).add(new THREE.Vector3(event.side === 'A' ? -1.5 : 1.5, 5, 0));
          after(.15, () => projectile(top, chestOf(target), 'fire', { size: 2.2, dur: .4, arc: 0, onHit: () => { ring(target.holder.position, '#ff6a2a', 2.2, .6); feelShake('heavySpell'); } }));
        } else if (event.spellKind === 'courage' && ally) {
          beam(ally.holder.position.clone().setY(6), ally.holder.position.clone().setY(.2), '#ffe08a');
          ring(ally.holder.position, '#ffe08a', 1.6, .8);
          after(.3, () => number(ally, '+' + event.amount + ' ⚔', '#ffe08a', { big: true }));
        } else if (event.spellKind === 'fling' && ally && target) {
          after(.1, () => projectile(chestOf(ally), chestOf(target), 'fire', { size: 1.8, arc: 2.5, dur: .55, onHit: () => { ring(target.holder.position, '#e08a3a', 2, .6); feelShake('heavySpell'); } }));
        } else if (event.spellKind === 'proliferate') {
          for (const actor of actors.values()) {
            if (actor.side !== event.side || actor.commander || actor.dead) continue;
            ring(actor.holder.position, spell.color, 1.1, .7);
            sparks.burst(chestOf(actor), spell.color, 10, { up: 1.6, gravity: .1, life: .8, spread: .3 });
            const id = actor.key.slice(2);
            if (event.shields?.[id] !== undefined) { actor.shieldOrder = order; actor.shieldValue = event.shields[id]; paintBar(actor); actor.bubbleAt = now(); }
          }
        }
        break;
      }
      case 'boss-warn': {
        const move = bossMoveById(event.move);
        if (!move || !Array.isArray(event.cells)) break;
        const caster = actorFor(event.side, event.sourceId);
        if (caster) { caster.castAt = now(); caster.castColor.set(move.color); nameplate(caster, move.icon + ' ' + move.name, move.color); }
        bossMark(event.cells, move.color, Math.max(.4, (event.lands - event.tick) * tickSeconds()));
        fight.onBossMove?.(event, 'warn');
        break;
      }
      case 'boss-move': {
        const move = bossMoveById(event.move);
        if (!move || !Array.isArray(event.cells)) break;
        const caster = actorFor(event.side, event.sourceId);
        if (caster) { caster.attackAt = now(); caster.attackDur = .6; }
        bossBlow(event.cells, move.color);
        fight.onBossMove?.(event, 'hit');
        break;
      }
      case 'spawn': {
        const source = actorFor(event.side, event.sourceId);
        if (source && !source.dead && !source.dying) source.castAt = now();
        spawnActor(event, true);
        break;
      }
      case 'treasure': {
        const source = actorFor(event.side, event.sourceId);
        if (fight.gear?.get(event.side + ':' + event.sourceId) === 'skullclamp') useRelic(event.side, 'skullclamp', source, { force: true, inward: true });
        if (source) { icon(source, '◆', '#ffd36a'); sparks.burst(chestOf(source), '#ffd36a', 12, { up: 1.6, gravity: .3, life: .8, spread: .4 }); }
        break;
      }
      case 'death': {
        const actor = actorFor(event.side, event.targetId);
        if (!actor || actor.dead) break;
        actor.dying = true;
        after(Math.max(.4, (actor.impactAt || 0) - now() + .06), () => {
          fight?.onDeath?.();
          actor.dead = true; actor.deadAt = now(); actor.hp = 0; paintBar(actor);
          sparks.burst(chestOf(actor), '#fff3d8', 16, { speed: 1.2, up: 1.2, life: .8, gravity: -.4 });
          puffs.burst(actor.holder.position.clone().setY(.3), '#b8aaa0', 6, { speed: .6, up: .4, life: .8, spread: .7, gravity: .2 });
          const left = [...actors.values()].filter(a => a.side === actor.side && !a.dead && !a.dying && !a.commander).length;
          // Feel: shards in the creature's colors, a white pop, a thump and a beat of hit-stop.
          const feel = feelNow(), colors = shardColors(actor.colors), shards = particles(FEEL.death.shards, feel);
          if (shards) for (const color of colors) sparks.burst(chestOf(actor), color, Math.max(1, Math.round(shards / colors.length)), { speed: 2.6, up: 1.8, life: .65, gravity: -3, spread: .35 });
          if (flashOn(feel)) flashStar(chestOf(actor), '#ffffff', 1.1);
          feelShake(left ? 'kill' : 'lastKill');
          if (left) hitStop('kill');
          if (!left) { slowmo(.7, .3); lookAt(actor.holder.position, 1.0); }
        });
        break;
      }
      case 'end': {
        const winner = fight.result.winner;
        after(.7, () => {
          for (const actor of actors.values()) if (!actor.dead && actor.side === winner) {
            actor.cheerUntil = now() + 3;
            if (actor.commander && actor.rim && motion()) sparks.burst(chestOf(actor), actor.rim, 24, { up: 1.4, life: .8 });
          }
        });
        // The round's life damage lands as a commander spell: the side that lost
        // life is struck by the other commander (both, after a draw).
        const loss = fight.result.healthLoss || {};
        const strikes = [['B', 'A', loss.A || 0], ['A', 'B', loss.B || 0]].filter(([, , amount]) => amount > 0);
        // The winner's commander takes its bow once the strikes have landed.
        if (winner === 'A' || winner === 'B') {
          after(strikes.length ? 2.3 + (strikes.length - 1) * .8 : .8, () => commanderFlourish(winner, 'win'));
          if (!strikes.length) fight.end = Math.max(fight.end, fight.t + 2 / tickSeconds());
        }
        if (strikes.length) {
          strikes.forEach(([from, to, amount], i) => after(.9 + i * .8, () => commanderStrike(from, to, amount)));
          // Hold the fight open (in ticks) until the last strike has landed and read.
          fight.end = Math.max(fight.end, fight.t + (.9 + (strikes.length - 1) * .8 + 1.2 + 1.5) / tickSeconds());
        }
        break;
      }
    }
  }

  function play(result, hooks = {}) {
    finishFight(false);
    if (showcase) setShowcase(null);
    for (const actor of actors.values()) actor.dying = false;
    const units = result.opening.map(unit => ({ ...unit, key: unit.side + ':' + unit.instanceId, card: hooks.cardFor(unit), maxHp: unit.maxHp || unit.hp, rim: hooks.rimFor?.(unit.side) || null }));
    setScene({ units, commanders: hooks.commanders || [], shop: false, selected: null, hover: null });
    for (const actor of actors.values()) if (actor.commander) {
      actor.enterAt = now();
      if (actor.rim && motion()) ring(actor.holder.position, actor.rim, 1.8, .75);
    }
    fight = {
      result, events: result.events, index: 0, t: -4, end: (result.events.at(-1)?.tick || 0) + 8,
      onImpact: hooks.onImpact, onDeath: hooks.onDeath, onBossMove: hooks.onBossMove,
      speed: hooks.speed, onEvent: hooks.onEvent, onCue: hooks.onCue, onDone: hooks.onDone, onTick: hooks.onTick, onSpell: hooks.onSpell, onStrike: hooks.onStrike, lastTick: -1,
      cardFor: hooks.cardFor, rimFor: hooks.rimFor,
      // Who wears which equipment, and each side's spell casts so far (for the artifacts' glow).
      gear: new Map(result.opening.filter(unit => unit.gear).map(unit => [unit.side + ':' + unit.instanceId, unit.gear])), casts: { A: 0, B: 0 },
    };
    // Creatures the fight will summon: build their figures during the intro, one
    // per frame, instead of on the frame they appear.
    const summons = new Map();
    for (const event of result.events) if (event.kind === 'spawn' && event.unit) { const card = hooks.cardFor(event.unit); if (card) summons.set(card.id + ':' + (event.unit.star || 1), [card, event.unit.star || 1]); }
    // A stalled frame used to dispatch every overdue prewarm job at once.
    // Prepare at most one new model or two labels in a frame. Skipping the
    // fight drops the jobs with it. A cache miss still works at point of use.
    fight.models = Array.from(summons.values()).reverse();
    fight.labels = fightLabels(result.events).reverse();
    // Lightning Greaves: the creature wearing them charges in at once.
    let greaves = 0;
    for (const [key, id] of fight.gear) if (id === 'lightning-greaves') { const at = .45 + greaves++ * .3; after(at, () => useRelic(key[0], id, actors.get(key), { force: true })); }
    // Each commander makes its entrance while the banner reads.
    const enter = entranceTimes(hooks.speed?.() || 1);
    after(enter.A, () => commanderFlourish('A', 'enter'));
    after(enter.B, () => commanderFlourish('B', 'enter'));
    // Reduced motion still plays the fight, without shake or particle storms,
    // so attack lines, target rings and cast names stay readable.
    timeScale = motion() ? 1 : 1.45;
  }

  // Jump to the end: apply every remaining event's state without effects.
  function skip() {
    if (!fight) return;
    const current = fight;
    for (; current.index < current.events.length; current.index++) {
      const event = current.events[current.index];
      current.onEvent?.(event, true);
      if (event.kind === 'damage') {
        const target = actorFor(event.side, event.targetId);
        if (target) { if (Number.isFinite(event.hp)) target.hp = event.hp; if (Number.isFinite(event.shield)) target.shieldValue = event.shield; paintBar(target); }
      } else if (event.kind === 'death') {
        const target = actorFor(event.side, event.targetId);
        if (target) { target.dead = true; target.hp = 0; paintBar(target); }
      } else if (event.kind === 'move') {
        const actor = actorFor(event.side, event.sourceId);
        if (actor) { const w = cellToWorld(event.x, event.y); actor.to.set(w.x, 0, w.z); actor.holder.position.copy(actor.to); actor.moveAt = -9; }
      } else if (event.kind === 'heal') {
        for (const [id, hp] of Object.entries(event.hps || {})) { const ally = actorFor(event.side, id); if (ally) { ally.hp = hp; if (hp > ally.maxHp) ally.maxHp = hp; paintBar(ally); } }
      } else if (event.kind === 'spawn') spawnActor(event, false);
    }
    later.length = 0;
    numberLane.clear(); numbersLive = 0; floaters.length = 0;
    for (const item of fx) dropFx(item);
    fx.length = 0;
    sparks.clear(); puffs.clear();
    for (const relic of relics.values()) relic.glowAt = -9;
    timeScale = 1;
    for (const actor of actors.values()) {
      actor.stunUntil = -9;
      if (actor.dead) { actor.deadAt = now() - 5; actor.bar.visible = false; }
      else if (actor.side === current.result.winner) actor.cheerUntil = now() + 2.5;
    }
    current.onTick?.(current.result.ticks);
    finishFight(true);
  }

  // ----- round-end strike: one commander's spell carries the life damage -----
  const commanderOf = side => actors.get(side + ':' + side + '-commander') || null;
  function commanderStrike(fromSide, toSide, amount) {
    const caster = commanderOf(fromSide), target = commanderOf(toSide);
    const color = caster ? MAGIC_COLOR[magicOf(caster)] || '#c8b6ff' : '#c8b6ff';
    const aim = target ? chestOf(target) : new THREE.Vector3(daisSpot(toSide).x, 1.4, daisSpot(toSide).z);
    const from = caster ? headOf(caster).add(new THREE.Vector3(0, .35, 0)) : new THREE.Vector3(daisSpot(fromSide).x, 3.4, daisSpot(fromSide).z);
    if (caster) {
      caster.finishAt = now(); caster.castAt = now(); caster.attackAt = now(); caster.attackDur = 1;
      caster.yawTarget = fromSide === 'A' ? Math.PI / 2 : -Math.PI / 2;
      ring(caster.holder.position, color, 2.2, .9);
      sparks.burst(from, color, 34, { inward: true, life: .45, spread: 1.1 });
    }
    fight?.onStrike?.({ phase: 'cast', from: fromSide, to: toSide, amount });
    lookAt(aim, 1.6);
    // A charged orb arcs over the field, trailing sparks.
    after(.45, () => projectile(from, aim, magicOf(caster) === 'lightning' || magicOf(caster) === 'holy' ? 'arcane' : magicOf(caster), {
      tint: color, size: 2.6, arc: 1.4, dur: .75,
      onHit: () => {
        impact(aim, 'arcane', 2);
        ring(target ? target.holder.position : aim, color, 3, .8);
        ring(target ? target.holder.position : aim, '#ff5a6a', 2.2, 1);
        puffs.burst(aim, '#ffffff', 8, { speed: 1, up: .8, life: .7, spread: .8 });
        if (target) {
          target.hitAt = now();
          if (caster) knockback(target, caster, 120);
          lifeNumber(target, amount);
        }
        feelShake('strike');
        slowmo(.35, .45);
        fight?.onStrike?.({ phase: 'hit', from: fromSide, to: toSide, amount });
        canvas.dataset.strikes = String((Number(canvas.dataset.strikes) || 0) + 1);
      },
    }));
  }
  // The life lost this round, big, over the struck commander.
  function lifeNumber(actor, amount) {
    const sprite = textSprite('-' + amount + ' ♥', '#ff4f63', { size: 64, scale: .9, outline: '#2a0710' });
    // Nudge toward the field so it never hangs off the screen edge.
    const at = headOf(actor).add(new THREE.Vector3(actor.side === 'A' ? .9 : -.9, .45, 0));
    sprite.position.copy(at);
    addFx(sprite, 1.9, p => {
      const pop = p < .12 ? .4 + p / .12 * 1 : Math.max(1, 1.4 - (p - .12) * 2);
      sprite.scale.set(.9 * 2.4 * pop, .9 * pop, 1);
      sprite.position.y = at.y + ease(Math.min(1, p * 1.4)) * .6;
      sprite.material.opacity = p < .75 ? 1 : 1 - (p - .75) / .25;
    }, () => sprite.material.map.dispose());
  }

  function finishFight(notify) {
    if (!fight) return;
    const done = fight.onDone;
    fight = null;
    if (notify) done?.();
  }

  function stepFight(dt) {
    if (!fight) return;
    if (fight.models.length) {
      const [card, star] = fight.models.pop();
      prepareFigure(blueprintFor(card, star));
    } else if (fight.labels.length) {
      const deadline = performance.now() + 1.5;
      for (let i = 0; i < 2 && fight.labels.length; i++) {
        const label = fight.labels.pop();
        renderer.initTexture?.(textTexture(...label));
        if (performance.now() >= deadline) break;
      }
    }
    fight.t += dt / tickSeconds();
    const whole = Math.floor(fight.t);
    if (whole !== fight.lastTick && whole >= 0) { fight.lastTick = whole; fight.onTick?.(Math.min(whole, fight.result.ticks)); }
    while (fight && fight.index < fight.events.length && fight.events[fight.index].tick <= fight.t) apply(fight.events[fight.index++]);
    if (fight && fight.index >= fight.events.length && fight.t >= fight.end && !later.length) finishFight(true);
  }

  // ----- artifacts on display -----
  // Each side's artifacts float over small stone plinths in front of its
  // commander's dais, turning slowly. When one is used it glows for a second,
  // twirls, and a spark streaks to whatever it powered.
  // Slots, from the dais: [toward the field, toward the camera]. The first sits nearest the field.
  const RELIC_SLOTS = [[.95, 1.5], [.17, 1.8], [-.6, 1.65]];
  const RELIC_SIZE = .8, RELIC_LIFT = 1.02;
  // Scenery leaves the plinths' ground clear.
  function relicClearings() {
    // Both layouts' plinths, and the upright daises, so turning the phone needs no rebuild.
    return ['A', 'B'].flatMap(side => [
      ...[false, true].flatMap(tall => RELIC_SLOTS.map((_, slot) => { const at = relicAt(side, slot, tall); return [at.x, at.z, .36]; })),
      [daisAt(side, true).x, daisAt(side, true).z, 1.35],
    ]);
  }
  const relicGroup = new THREE.Group();
  scene.add(relicGroup);
  const relics = new Map();
  const plinths = {};
  let relicsSynced = false;
  function plinthParts(side) {
    if (plinths[side]) return plinths[side];
    const pk = new Kit();
    pk.bone('p', null);
    pk.add('p', prim.cyl(.25, .29, .07, 6), '#796550', { p: [0, .035, 0], grade: .4 });
    pk.add('p', prim.cyl(.15, .18, .3, 6), '#a89a80', { p: [0, .22, 0], grade: .45 });
    pk.add('p', prim.cyl(.23, .2, .07, 6), '#a89a80', { p: [0, .4, 0] });
    pk.add('p', prim.cyl(.17, .17, .012, 6), side === 'A' ? '#145653' : '#722d38', { p: [0, .44, 0], thin: true });
    pk.add('p', prim.torus(.215, .018, 4, 6), '#ffe1a0', { p: [0, .436, 0], r: [Math.PI / 2, 0, 0], glow: true });
    const built = pk.blueprint(.015)[0];
    plinths[side] = {
      solid: built.solid, outline: built.outline, glow: built.glow,
      stone: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon }),
      ink: new THREE.MeshBasicMaterial({ color: '#1a1420', side: THREE.BackSide }),
      lit: new THREE.MeshBasicMaterial({ vertexColors: true }),
    };
    return plinths[side];
  }
  function relicSlot(side, slot) {
    return relicAt(side, slot, upright);
  }
  // Upright, the enemy's plinths stand beside its dais off the top of the
  // board; yours stand along the right edge of your half, above your dais.
  function relicAt(side, slot, tall) {
    const index = RELIC_SLOTS[slot] ? slot : 0;
    if (tall) {
      if (side === 'B') return { x: HALF.x + .95, z: -HALF.z + 1.55 + index * 1.05 };
      return { x: -HALF.x + .55 + index * 1.05, z: HALF.z + .62 };
    }
    const [dx, dz] = RELIC_SLOTS[index];
    return side === 'A' ? { x: -DAIS_X + dx, z: dz } : { x: DAIS_X - dx, z: dz };
  }
  function makeRelic(side, id) {
    const blueprint = artifactBlueprint(id);
    if (!blueprint) return null;
    const parts = plinthParts(side);
    const holder = new THREE.Group();
    const stone = new THREE.Mesh(parts.solid, parts.stone);
    stone.castShadow = high; stone.receiveShadow = true;
    holder.add(stone);
    if (high) holder.add(new THREE.Mesh(parts.outline, parts.ink));
    holder.add(new THREE.Mesh(parts.glow, parts.lit));
    const rig = instantiate(blueprint, { shadows: high });
    const [cx, cy, cz] = blueprint.dims.center;
    rig.root.position.set(-cx, -cy, -cz);
    const spin = new THREE.Group();
    spin.add(rig.root);
    holder.add(spin);
    const look = ARTIFACT_LOOK[id] || { glow: '#ffffff', sparks: ['#ffffff'] };
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: look.glow, transparent: true, opacity: .2, depthWrite: false, blending: THREE.AdditiveBlending }));
    holder.add(halo);
    hideInk(holder);
    relicGroup.add(holder);
    const phase = Math.random() * 6;
    return { key: side + ':' + id, side, id, holder, spin, rig, halo, look, color: new THREE.Color(look.glow), fit: RELIC_SIZE / Math.max(.2, blueprint.dims.size), glowAt: -9, popAt: -9, phase, turn: phase };
  }
  function dropRelic(relic) {
    relicGroup.remove(relic.holder);
    disposeRig(relic.rig);
    relic.halo.material.dispose();
  }
  // next: { A: [artifact ids], B: [...] }, at most three a side, in slot order.
  function setArtifacts(next = {}) {
    const seen = new Set();
    for (const side of ['A', 'B']) {
      let slot = 0;
      for (const id of next[side] || []) {
        const key = side + ':' + id;
        if (slot >= RELIC_SLOTS.length || seen.has(key)) continue;
        let relic = relics.get(key);
        const fresh = !relic;
        if (fresh) relic = makeRelic(side, id);
        if (!relic) continue;
        seen.add(key);
        relics.set(key, relic);
        relic.side = side; relic.slot = slot;
        const at = relicSlot(side, slot++);
        relic.holder.position.set(at.x, 0, at.z);
        // A new artifact rises out of its plinth, glowing.
        if (fresh && relicsSynced) { relic.popAt = now(); glowRelic(relic, { force: true, quiet: true }); }
      }
    }
    for (const [key, relic] of relics) if (!seen.has(key)) { dropRelic(relic); relics.delete(key); }
    relicsSynced = true;
    canvas.dataset.artifacts = [...relics.keys()].join(',');
    dirty = true;
  }
  const relicCenter = relic => relic.holder.position.clone().setY(relic.spin.position.y || RELIC_LIFT);
  // Light an artifact for a second. `to`: a point its spark streaks to; `from`:
  // a point a spark streaks in from. Repeated uses (every swing of the creature
  // wearing it) light it at most once every 1.6 seconds unless `force`.
  function glowRelic(relic, { to = null, from = null, force = false, quiet = false } = {}) {
    if (!relic) return false;
    if (!force && now() - relic.glowAt < 1.6) return false;
    relic.glowAt = now();
    dirty = true;
    canvas.dataset.artifactGlows = String((Number(canvas.dataset.artifactGlows) || 0) + 1);
    if (!motion()) return true;
    const at = relicCenter(relic);
    if (!lowFx()) {
      flashStar(at, relic.look.glow, quiet ? .7 : 1);
      for (const color of relic.look.sparks) sparks.burst(at, color, quiet ? 4 : 7, { up: 1, speed: 1.1, life: .6, spread: .35 });
    }
    if (to) after(.06, () => streak(at, to, relic.look));
    if (from) streak(from, at, relic.look);
    return true;
  }
  function streak(from, to, look) {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: look.glow, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
    sprite.renderOrder = 11;
    const start = from.clone(), end = to.clone();
    const dist = start.distanceTo(end), dur = Math.min(.5, .18 + dist * .035), arc = Math.min(1.1, dist * .12);
    addFx(sprite, dur, p => {
      sprite.position.lerpVectors(start, end, ease(p));
      sprite.position.y += Math.sin(p * Math.PI) * arc;
      sprite.scale.setScalar(.45 * (1 - p * .35));
      if (!lowFx()) sparks.burst(sprite.position, look.sparks[Math.floor(p * 12) % look.sparks.length], 1, { speed: .15, life: .35, spread: .1 });
    });
    after(dur, () => flashStar(end, look.glow, .6));
  }
  // An artifact used by a creature (or a commander): glow, and a spark to it.
  function useRelic(side, id, actor, options = {}) {
    const relic = relics.get(side + ':' + id);
    const point = actor && !actor.dead && !actor.dying ? (actor.commander ? headOf(actor) : chestOf(actor)) : null;
    return glowRelic(relic, options.inward ? { force: options.force, from: point } : { force: options.force, to: point });
  }
  // Returns whether any artifact is still glowing or rising (so the loop keeps drawing).
  function animateRelics(t, dt) {
    const moving = motion();
    let busy = false;
    for (const relic of relics.values()) {
      const age = t - relic.glowAt;
      const glow = age < 0 ? 0 : age < .12 ? age / .12 : Math.max(0, 1 - (age - .12) / .9);
      const risen = moving ? ease(Math.min(1, (t - relic.popAt) / .6)) : 1;
      if (moving) {
        relic.turn += dt * (.55 + glow * 5);
        relic.spin.rotation.y = relic.turn;
        relic.spin.position.y = RELIC_LIFT + Math.sin(t * 1.5 + relic.phase) * .035 + glow * .08 - (1 - risen) * .42;
      } else {
        relic.spin.rotation.y = .55;
        relic.spin.position.y = RELIC_LIFT;
      }
      const swell = moving ? 1 + pulse(age / .5, 0, 1) * .22 : 1;
      relic.spin.scale.setScalar(relic.fit * swell * (.25 + .75 * risen));
      for (const material of relic.rig.materials) material.emissive.copy(relic.color).multiplyScalar(glow * .95);
      relic.halo.position.y = relic.spin.position.y;
      relic.halo.material.opacity = .2 + glow * .75;
      relic.halo.scale.setScalar((.85 + glow * 1.1) * risen);
      if (glow > 0 || risen < 1) busy = true;
    }
    return busy;
  }
  // Screen point of an artifact on display (for the HUD's mana blips and tap targets).
  function artifactPoint(side, id) {
    const relic = relics.get(side + ':' + id);
    if (!relic || !relicGroup.visible) return null;
    const rect = canvas.getBoundingClientRect();
    const p = relic.holder.position.clone().setY(RELIC_LIFT).project(camera);
    return { x: (p.x + 1) / 2 * rect.width, y: (1 - p.y) / 2 * rect.height };
  }

  // ----- showcase (menus): one figure, close up, posing -----
  // The figure stands on a stone pedestal with a gold rim, a warm glow behind it
  // and motes rising in its colors. Built once, kept while the arena lives.
  let plinth = null;
  const SHOWCASE_LIFT = .3;
  const MOTE = { W: '#fff1b8', U: '#8fd0ff', B: '#c69bff', R: '#ffa060', G: '#9be37f' };
  function buildPlinth() {
    const pk = new Kit();
    pk.bone('p', null);
    pk.add('p', prim.cyl(1.3, 1.42, .2, 48), '#2f2a44', { p: [0, -.42, 0], grade: .5 });
    pk.add('p', prim.cyl(1.16, 1.26, .16, 48), '#4a4266', { p: [0, -.25, 0], grade: .4 });
    pk.add('p', prim.cyl(1.02, 1.08, .12, 48), '#2a2340', { p: [0, -.11, 0], grade: .3 });
    pk.add('p', prim.cyl(.98, .98, .03, 48), '#3b3258', { p: [0, -.04, 0] });
    pk.add('p', prim.torus(1.03, .04, 8, 64), '#ffd27a', { p: [0, -.05, 0], r: [Math.PI / 2, 0, 0], glow: true });
    pk.add('p', prim.torus(1.27, .025, 6, 64), '#d9a65a', { p: [0, -.17, 0], r: [Math.PI / 2, 0, 0] });
    pk.add('p', prim.torus(.7, .014, 4, 64), '#ffe1a0', { p: [0, -.022, 0], r: [Math.PI / 2, 0, 0], glow: true });
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 + Math.PI / 8;
      pk.add('p', prim.gem(.07), i % 2 ? '#7fe7ff' : '#ffd27a', { p: [Math.cos(a) * 1.22, -.25, Math.sin(a) * 1.22], glow: true });
      pk.add('p', prim.box(.1, .012, .1), '#ffe09b', { p: [Math.cos(a) * .85, -.02, Math.sin(a) * .85], r: [0, Math.PI / 4 - a, 0], thin: true });
    }
    const built = pk.blueprint(.022)[0];
    const group = new THREE.Group();
    const add = (geo, material, opts = {}) => { if (!geo) return; const m = new THREE.Mesh(geo, material); m.castShadow = !!opts.cast && high; m.receiveShadow = opts.receive !== false; group.add(m); };
    const stone = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon });
    const lit = new THREE.MeshBasicMaterial({ vertexColors: true });
    const ink = new THREE.MeshBasicMaterial({ color: '#120e1a', side: THREE.BackSide });
    add(built.solid, stone);
    add(built.glow, lit, { receive: false });
    add(built.outline, ink, { receive: false });
    // The back glow: a soft warm halo the figure stands in front of.
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: dot, color: '#ffc870', transparent: true, opacity: .42, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(0, 1.25, -1.1);
    halo.scale.set(4.4, 4.4, 1);
    group.add(halo);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ map: dot, color: '#ffd889', transparent: true, opacity: .55, depthWrite: false, blending: THREE.AdditiveBlending }));
    pool.rotation.x = -Math.PI / 2;
    pool.position.y = .005;
    group.add(pool);
    group.position.set(0, .1, .4);
    group.scale.setScalar(.8);
    group.visible = false;
    scene.add(group);
    return { group, halo, nextMote: 0 };
  }
  function setShowcase(card) {
    // The menus re-sync often: keep the figure that is already posing.
    if (card && showcase && showcase.id === card.id) return;
    // Menu figures stand on their own dais against a painted panorama.
    if (env && !gateOn) {
      env.group.visible = !card;
      for (const item of env.live) item.mesh.visible = !card;
      lightFor(card ? 'studio' : env.def);
    }
    dirty = true;
    if (showcase) { scene.remove(showcase.group); disposeRig(showcase.rig); showcase = null; }
    for (const actor of actors.values()) actor.holder.visible = !card;
    relicGroup.visible = !card;
    sizeKey = '';
    if (plinth) plinth.group.visible = !!card;
    if (!card) return;
    plinth ||= buildPlinth();
    plinth.group.visible = true;
    plinth.colors = (card.colors?.length ? card.colors : ['W']).map(c => MOTE[c] || MOTE.W);
    const rig = instantiate(blueprintFor(card, 1), { shadows: high });
    const group = new THREE.Group();
    const s = 2.4 / Math.max(.9, rig.dims.height);
    // pose() sets the root scale every frame. Size the parent instead.
    group.scale.setScalar(s);
    group.add(rig.root);
    group.position.set(0, .1, .4);
    scene.add(group);
    // Fliers hover above the pedestal, and held weapons can rise past the head.
    const reach = rig.dims.height + (rig.spec.flying ? .36 * SHOWCASE_LIFT : 0) + .1;
    showcase = { group, rig, at: clock, height: reach * s, id: card.id, card };
  }

  // ----- the Planar Gate (its own menu scene) -----
  let gateView = null, gateOn = false;
  function gateLight(color, amount) {
    kick.color.set(color);
    kick.intensity = 1 + amount * 2.2;
    rim.color.set(color).lerp(new THREE.Color('#8fc8ff'), 1 - amount);
  }
  function setGate(on) {
    if (on === gateOn) return gateView;
    if (on) setShowcase(null);
    gateOn = on;
    dirty = true;
    sizeKey = '';
    if (env) {
      env.group.visible = !on;
      for (const item of env.live) item.mesh.visible = !on;
      env.ambient.points.visible = !on;
    }
    for (const actor of actors.values()) actor.holder.visible = !on;
    relicGroup.visible = !on;
    if (on) {
      gateView ||= makeGate({ scene, sparks, dot, star, high: high && !lite, motion, lowFx, light: gateLight });
      gateView.group.visible = true;
      lightFor('studio');
      return gateView;
    }
    gateView?.reset();
    if (gateView) gateView.group.visible = false;
    sparks.clear();
    kick.color.set('#ffb36b');
    if (env) lightFor(env.def);
    return null;
  }

  // ----- camera -----
  // The diorama view looks across the field from the front and above, your side
  // on the left. Only a narrow portrait canvas looks down the field from behind
  // your commander instead.
  const look = new THREE.Vector3();
  const camBase = new THREE.Vector3();
  let layout = 'diorama';
  // Move the daises, the commanders on them and your plinths when the layout changes.
  function setUpright(next) {
    if (next === upright) return;
    upright = next;
    for (const side of ['A', 'B']) {
      const spot = daisSpot(side);
      daisGroups[side]?.position.set(spot.x, 0, spot.z);
      daisGroups[side]?.scale.setScalar(upright ? UPRIGHT_DAIS.scale : 1);
    }
    for (const actor of actors.values()) {
      if (!actor.commander) continue;
      const spot = daisSpot(actor.side);
      actor.holder.position.x = spot.x; actor.holder.position.z = spot.z;
      if (actor.to) { actor.to.x = spot.x; actor.to.z = spot.z; }
    }
    for (const relic of relics.values()) {
      if (relic.side === undefined) continue;
      const at = relicSlot(relic.side, relic.slot);
      relic.holder.position.set(at.x, 0, at.z);
    }
    dirty = true;
  }
  // Held upright the field reads like a tabletop seen from behind your
  // commander: the board fills the width and the figures stand larger on it.
  const ZOOM = { creature: 1.45, commander: 1.15 };
  function zoomFor(commander) { return layout === 'behind' ? ZOOM[commander ? 'commander' : 'creature'] : 1; }
  function applyZoom() { for (const actor of actors.values()) actor.holder.scale.setScalar(zoomFor(actor.commander)); }
  function framePoints() {
    if (gateOn) return [[-2.1, 0, 0], [2.1, 0, 0], [-2, 3.75, 0], [2, 3.75, 0], [0, 0, 1.7], [0, 3.8, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    if (showcase) {
      const h = showcase.height;
      // The figure, and the pedestal's front edge, which reaches toward the camera.
      return [[-1.2, -.1, .4], [1.2, -.1, .4], [0, -.34, 1.5], [-1.2, h + .05, .4], [1.2, h + .05, .4]].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    }
    if (layout === 'behind') {
      // Seen from high above, like a tabletop: the board's corners, the enemy
      // commander's dais in the top left and yours in the bottom right.
      const out = [];
      for (const x of [-HALF.x - .1, HALF.x + .1]) for (const z of [-HALF.z - .08, HALF.z + .08]) out.push(new THREE.Vector3(x, 0, z));
      // The daises off the corners, with room for the commanders standing on them.
      const a = daisSpot('A'), b = daisSpot('B');
      out.push(new THREE.Vector3(a.x - .95, 0, a.z), new THREE.Vector3(a.x - .95, 0, a.z + .9), new THREE.Vector3(b.x + .5, 1.9, b.z));
      return out;
    }
    const out = [];
    // A short phone screen trims the margins so the tiles stay big enough to tap;
    // the back figures may then reach up under the HUD.
    const tight = canvas.getBoundingClientRect().height < 520;
    const edge = tight ? DAIS_X + .04 : DAIS_X + .28;
    // Phone landscape keeps the tiles tall enough to drag onto. Heads may
    // reach the HUD; the desktop frame includes the full figure.
    const [near, far, tall] = tight ? [-HALF.z + .24, HALF.z - .24, .3] : [-HALF.z - .06, HALF.z + .18, 1.5];
    for (const x of [-edge, edge]) for (const z of [near, far]) { out.push(new THREE.Vector3(x, 0, z)); out.push(new THREE.Vector3(x * .9, tall, z)); }
    return out;
  }
  function place(dist, elevation, yaw) {
    const flat = Math.cos(elevation) * dist;
    camBase.set(look.x + Math.sin(yaw) * flat, look.y + Math.sin(elevation) * dist, look.z + Math.cos(yaw) * flat);
    camera.position.copy(camBase);
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
  }
  // The fog is set for the desktop camera, about FOG_REF from the field. A
  // short phone screen frames the field with a narrow lens from much further
  // back, so the fog moves back with the camera: the field never sits in it.
  const FOG_REF = 17;
  function fogFor(def = env?.def) {
    if (!def || !scene.fog) return;
    const shift = Math.max(0, camBase.distanceTo(look) - FOG_REF);
    scene.fog.near = def.fogNear + 14 + shift;
    scene.fog.far = def.fogFar + 14 + shift;
  }
  function fitCamera(aspect) {
    camera.aspect = aspect;
    layout = gateOn ? 'gate' : showcase ? 'showcase' : aspect < 1.05 ? 'behind' : 'diorama';
    if (layout !== 'gate' && layout !== 'showcase') setUpright(layout === 'behind');
    // The app may reserve screen bands for its HUD and tray: frame the field in
    // the rest, then shift the view so the field sits in that window.
    // A menu may mark where its figure stands (options.showcase: a box in
    // normalized device coordinates); otherwise it stands in the middle.
    const band = gateOn ? { top: .8, bottom: -.7, left: -1, right: 1, ...(options.gate?.() || {}) }
      : showcase ? { top: .52, bottom: -.59, left: -1, right: 1, ...(options.showcase?.() || {}) }
      : { top: .92, bottom: -.96, left: -1, right: 1, ...(options.frame?.() || {}) };
    const center = (band.top + band.bottom) / 2, span = (band.top - band.bottom) / 2;
    const middle = (band.left + band.right) / 2, spanX = (band.right - band.left) / 2;
    const compact = canvas.getBoundingClientRect().height < 520;
    let elevation = compact ? .98 : .72, yaw = 0;
    camera.fov = compact ? 16 : 30;
    camera.clearViewOffset();
    if (layout === 'gate') { look.set(0, 1.75, .3); elevation = .12; camera.fov = 30; }
    else if (layout === 'showcase') { look.set(0, showcase.height * .5, .4); elevation = .18; camera.fov = 26; }
    else if (layout === 'behind') { look.set(0, .2, 0); elevation = .9; yaw = -Math.PI / 2; camera.fov = 34; }
    else if (compact) look.set(0, .1, .19);
    else look.set(0, .3, .2);
    const pts = framePoints();
    let lo = 2, hi = 80;
    for (let i = 0; i < 26; i++) {
      const dist = (lo + hi) / 2;
      place(dist, elevation, yaw);
      const fits = pts.every(point => { const p = point.clone().project(camera); return Math.abs(p.x) <= (layout === 'behind' ? 1 : .98) * spanX && Math.abs(p.y) <= span; });
      if (fits) hi = dist; else lo = dist;
    }
    place(hi, elevation, yaw);
    fogFor();
    applyZoom();
    if (Math.abs(center) > .001 || Math.abs(middle) > .001) {
      const w = 1000, h = Math.round(1000 / aspect);
      camera.setViewOffset(w, h, Math.round(-middle * w / 2), Math.round(center * h / 2), w, h);
      camera.updateMatrixWorld();
    }
  }
  let sizeKey = '', settleResize = false;
  // The canvas rectangle, read once per rendered frame (before the frame's
  // HUD writes) and reused by every projection in that frame.
  let frameRect = null;
  const canvasRect = () => frameRect || canvas.getBoundingClientRect();
  function resize() {
    const rect = canvasRect();
    const w = Math.max(1, Math.round(rect.width)), h = Math.max(1, Math.round(rect.height));
    // A menu showcase or the Planar Gate draws one figure, so it can afford to
    // draw near the screen's density; Low has no MSAA, and this smooths its edges.
    const rich = high && !lite, step = LITE_STEPS[lite];
    const [cap, budget, want] = showcase || gateOn
      ? [rich ? 3 : 2, rich ? 3600000 : 2000000, Math.max(devicePixelRatio || 1, 1.5)]
      : [step ? step.cap : rich ? (balanced ? 1.5 : 2) : 1.25, step ? step.budget : rich ? (balanced ? 1600000 : 2600000) : 640000, devicePixelRatio || 1];
    // Limit fill cost on narrow, high-density displays without resizing hit targets.
    const phone = Math.min(w, h) <= 520;
    // A menu figure or the gate is one model on a plain backdrop: it keeps the
    // menu budget even on a phone, so it is drawn close to the screen's density.
    const phoneBudget = showcase || gateOn ? Infinity : step ? step.phone : rich ? (balanced ? 900000 : 1400000) : 650000;
    const dpr = Math.min(cap, want, Math.sqrt(Math.min(budget, phone ? phoneBudget : Infinity) / (w * h)));
    const box = gateOn ? options.gate?.() : showcase ? options.showcase?.() : null;
    const next = w + 'x' + h + 'x' + dpr + (gateOn ? 'g' : '') + (showcase || gateOn ? 's' + (box ? [box.top, box.bottom, box.left, box.right].map(v => v.toFixed(3)).join() : '') : '');
    if (next === sizeKey) return false;
    dirty = true;
    // WebKit may discard the first presentation when replacing its backing
    // surface. In still scenes present it once more, then go back to sleep.
    settleResize = !!sizeKey && !motion();
    sizeKey = next;
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    fitCamera(w / h);
    options.onLayout?.({ layout, sideView: layout === 'diorama' });
    return true;
  }

  // Screen rectangle (CSS pixels, relative to the canvas) of a field cell.
  function cellRect(x, y) {
    const rect = canvas.getBoundingClientRect();
    const w = cellToWorld(x, y);
    const pts = [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]].map(([dx, dz]) => new THREE.Vector3(w.x + dx * CELL.L, .06, w.z + dz * CELL.W).project(camera));
    const xs = pts.map(p => (p.x + 1) / 2 * rect.width), ys = pts.map(p => (1 - p.y) / 2 * rect.height);
    const center = new THREE.Vector3(w.x, .5, w.z).project(camera);
    return {
      left: Math.min(...xs), top: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys),
      cx: (center.x + 1) / 2 * rect.width, cy: (1 - center.y) / 2 * rect.height,
      corners: pts.map(p => [(p.x + 1) / 2 * rect.width, (1 - p.y) / 2 * rect.height]),
    };
  }
  // Screen point above a commander (for charge meters and spell banners).
  function commanderPoint(side) {
    const rect = canvas.getBoundingClientRect();
    const spot = daisSpot(side);
    const p = new THREE.Vector3(spot.x, 2.9, spot.z).project(camera);
    return { x: (p.x + 1) / 2 * rect.width, y: (1 - p.y) / 2 * rect.height };
  }

  // ----- frame loop -----
  function animateActor(actor, t, dt) {
    // A fully faded rig used to keep drawing its transparent skin, gear and
    // shadow for the rest of the battle. Keep the actor for replay resets.
    if (actor.dead && t - actor.deadAt >= 1) {
      actor.holder.visible = false;
      return;
    }
    if (actor.moveAt > 0) {
      const p = (t - actor.moveAt) / actor.moveDur;
      if (p >= 1) { actor.holder.position.copy(actor.to); actor.moveAt = -9; }
      else { actor.holder.position.lerpVectors(actor.from, actor.to, ease(p)); actor.walking = 1; }
    } else actor.walking = Math.max(0, actor.walking - dt * 5);
    if (!fight && !actor.commander && actor.cheerUntil < t && actor.moveAt < 0) actor.yawTarget = actor.side === 'A' ? Math.PI / 2 : -Math.PI / 2;
    let diff = actor.yawTarget - actor.yaw;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    actor.yaw += diff * Math.min(1, dt * (fight ? 14 : 9));
    actor.holder.rotation.y = actor.yaw;
    // Star gems stay on the camera-facing rim while the figure turns to its target.
    if (actor.pips) actor.pips.rotation.y = -actor.yaw;
    actor.attack = Math.min(1, (t - actor.attackAt) / actor.attackDur);
    const hit = Math.max(0, 1 - (t - actor.hitAt) / .3);
    const cast = pulse((t - actor.castAt) / .7, 0, 1);
    // Knockback in world space, turned into the holder's local space.
    const k = Math.max(0, 1 - (t - actor.knockAt) / .35);
    const kp = k > 0 ? pulse(1 - k, 0, 1) : 0;
    const kx = actor.knock.x * kp, kz = actor.knock.z * kp;
    const c = Math.cos(actor.yaw), s = Math.sin(actor.yaw);
    const lunge = !motion() || actor.rig.spec.attack === 'cast' || actor.commander ? 0 : lungeOffset(actor.attack);
    actor.lift.position.set(kx * c - kz * s, actor.riseAt > 0 ? riseOffset(t - actor.riseAt, motion()) : 0, kx * s + kz * c + lunge);
    if (actor.dead) {
      const age = Math.min(1, (t - actor.deadAt) / 1.0);
      const squash = t - actor.deadAt < .5 ? deathSquash(t - actor.deadAt, feelNow()) : 0; // feel: a quick squash as it falls
      actor.lift.scale.set(1 + squash * .6, 1 - squash, 1 + squash * .6);
      actor.lift.rotation.z = -ease(age * 1.4) * 1.45;
      actor.lift.position.y = -ease(Math.max(0, age - .4) / .6) * .5;
      setRigOpacity(actor.rig, Math.max(0, 1 - age));
      actor.bar.visible = age < .3;
      if (actor.base.userData.size) actor.base.scale.setScalar(Math.max(.01, (1 - ease(age)) * actor.base.userData.size));
      actor.stunRing.visible = false; actor.bubble.visible = false;
      if (actor.pairMark) actor.pairMark.visible = false;
      return;
    }
    const cheer = t < actor.cheerUntil ? 1 : 0;
    poseActor(actor, t, hit, cast, cheer, motion());
    actor.rig.root.scale.multiplyScalar(actor.scale);
    const pop = Math.max(0, 1 - (t - actor.popAt) / .45);
    actor.lift.scale.setScalar(1 + Math.sin(pop * Math.PI) * .25);
    const flash = Math.max(0, 1 - (t - actor.flashAt) / .22);
    flashRig(actor.rig, flash);
    if (cast > 0) for (const material of actor.rig.materials) {
      material.emissive.r += actor.castColor.r * cast;
      material.emissive.g += actor.castColor.g * cast;
      material.emissive.b += actor.castColor.b * cast;
    }
    if (actor.pairMark) {
      const show = !!actor.pair && view.shop && !fight;
      actor.pairMark.visible = show;
      if (show) actor.pairMark.material.opacity = motion() ? .32 + Math.sin(t * 3 + actor.phase) * .16 : .5;
    }
    if (actor.width) {
      const planning = view.shop && !fight;
      for (const child of actor.bar.children) child.visible = !planning;
      actor.shown = actor.shown > actor.ratio ? Math.max(actor.ratio, actor.shown - dt * .9) : actor.ratio;
      setBar(actor.lag, actor.width, actor.shown);
      // An empty shield strip or a caught-up drain strip is still a draw call.
      if (!planning) { actor.shield.visible = actor.shieldValue > 0; actor.lag.visible = actor.shown > actor.ratio + 1e-3; }
    }
    const flashAge = t - actor.bubbleAt;
    const shieldOn = actor.shieldValue > 0 && !actor.commander && (!view.shop || !!fight);
    actor.bubble.visible = shieldOn || flashAge < .4;
    actor.bubble.material.opacity = (shieldOn ? .16 + Math.sin(t * 3 + actor.phase) * .04 : 0) + Math.max(0, .4 - flashAge);
    if (shieldOn) wearShield(actor);
    const stunned = t < actor.stunUntil;
    actor.stunRing.visible = stunned;
    if (stunned) for (const s2 of actor.stunRing.children) { const a = s2.userData.a + t * 4; s2.position.set(Math.cos(a) * .28, Math.sin(t * 6) * .03, Math.sin(a) * .28); }
    actor.rig.root.rotation.z = stunned ? Math.sin(t * 5) * .08 : 0;
    const team = actor.base.userData.team;
    if (team) {
      const picked = view.selected === actor.key;
      team.material.color.copy(picked ? cursor.material.color : TEAM_COLOR[actor.side] || cursor.material.color);
      team.material.opacity = picked ? .7 + Math.sin(t * 6) * .25 : .85;
      // The batch draws every ring at the same opacity; a picked one pulses on its own.
      batches?.team.solo(team, picked);
      team.scale.setScalar(picked ? .9 + Math.sin(t * 6) * .05 : .82);
    }
  }

  const focusAt = new THREE.Vector3();
  let frameCount = 0;
  function resetMetrics() {
    frameTimes.clear();
    updateTimes.clear();
    renderTimes.clear();
    governor.reset();
  }
  function loop(stamp) {
    if (stopped) return;
    frame = requestAnimationFrame(loop);
    // Reduced motion needs a new frame only after interaction, a resize or
    // a queued portrait. Idle scenes draw at a modest rate (perf.mjs), and a
    // hidden tab or a menu over the field draws nothing.
    const action = frameAction({
      stopped, hidden: document.hidden, paused: !!options.paused?.() && !portraitQueue.length && !fight,
      busy: !!fight || portraitQueue.length > 0 || relicsBusy || gateBusy, dirty, motion: motion(), sinceLast: stamp - lastFrame, high: high && !balanced, lite,
    });
    if (action === 'sleep') { lastFrame = stamp; return; }
    if (action === 'wait') return;
    const gap = stamp - lastFrame;
    const real = Math.min(.25, Math.max(0, gap / 1000));
    lastFrame = stamp;
    // Report actual frame intervals, including hitches. Only playback is capped.
    if (fight !== governed) { governed = fight; resetMetrics(); }
    else if (frameCount > 0 && gap > 0) frameTimes.push(gap);
    const work0 = performance.now();
    // Fights render every frame: that is when frame times say something.
    if (fight && options.autoQuality?.() !== false) {
      const next = governor.sample(gap);
      if (next !== null && next > lite) stepLite(next);
      // A rise keeps this stage as it is and builds the next one lighter-free.
      else if (next !== null && next < lite) options.onAutoLite?.(next);
    }
    const wasDirty = dirty;
    frameRect = canvas.getBoundingClientRect();
    if (timeScale < 1 && performance.now() > slowUntil) timeScale = Math.min(1, timeScale + real * 4);
    const dt = real * timeScale;
    clock += dt;
    const t = clock;
    sparks.scale = puffs.scale = motion() ? fxScale() : 0;
    resize();
    stepFight(dt);
    // Run callbacks in deadline order even if two beats land in one frame.
    // An earlier lethal hit must be visible before a later death animation.
    while (later.length && later.at(-1).at <= clock) later.pop().fn();
    for (const actor of actors.values()) if (actor.holder.visible) animateActor(actor, t, dt);
    animateAuras(t);
    relicsBusy = relicGroup.visible && relics.size ? animateRelics(t, dt) : false;
    gateBusy = gateOn ? gateView.update(t, dt) : false;
    if (showcase) {
      showcase.group.rotation.y = motion() ? .5 + Math.sin(t * .4) * .45 : .46;
      const cycle = motion() ? (t - showcase.at) % 4.5 : 1.8;
      if (plinth && motion() && !lowFx() && t > plinth.nextMote) {
        plinth.nextMote = t + .16;
        const a = Math.random() * Math.PI * 2, r = .4 + Math.random() * .45;
        const color = plinth.colors[Math.floor(Math.random() * plinth.colors.length)];
        sparks.burst(new THREE.Vector3(Math.cos(a) * r, .12, .4 + Math.sin(a) * r * .6), color, 1, { up: .9, speed: .25, life: 2.4, gravity: .25, spread: .4 });
      }
      if (plinth) plinth.halo.material.opacity = .36 + Math.sin(t * 1.3) * .06;
      // A tap on the figure makes it cheer for a moment.
      const cheer = showcase.cheer && motion() ? pulse((t - showcase.cheer) / 1.4, 0, 1) : 0;
      if (cheer) dirty = true;
      pose(showcase.rig, { attack: cheer ? 1 : cycle / 1.1, hit: 0, cast: cheer ? 0 : pulse((cycle - 2.4) / 1.2, 0, 1), walking: 0, phase: 1, cheer, lift: SHOWCASE_LIFT }, t);
    }
    highlight(view.shop && !showcase && !gateOn && !fight, t);
    for (let i = fx.length - 1; i >= 0; i--) {
      const item = fx[i];
      const p = Math.min(1, (t - item.at) / item.life);
      item.update?.(p);
      if (p >= 1) { dropFx(item); fx.splice(i, 1); }
    }
    sparks.update(dt); puffs.update(dt);
    syncPairRings();
    if (!showcase && !gateOn) ambientUpdate(t);
    for (const item of env?.live || []) item.update(t);
    // Camera: a short, gentle push toward big moments, and small shakes on heavy hits.
    camera.position.copy(camBase);
    if (focus && clock < focusUntil) camera.position.lerp(focusAt.copy(focus).setY(camBase.y * .6), pulse(1 - (focusUntil - clock), 0, 1) * .08);
    if (shake > 0) {
      shake = Math.max(0, shake - real);
      if (motion()) { camera.position.x += (Math.random() - .5) * shake * .5; camera.position.y += (Math.random() - .5) * shake * .3; }
    }
    // Amortize the full-scene redraw across small batches of portraits.
    for (let count = 0; count < (fight ? 1 : 3) && portraitQueue.length; count++) paintPortrait();
    dirty = settleResize;
    settleResize = false;
    if (emptyShadows) { renderer.shadowMap.needsUpdate = true; emptyShadows = false; }
    else if (!lite) renderer.shadowMap.needsUpdate = shadowDue(shadowFrame++, { busy: !!fight || gateBusy || relicsBusy, dirty: wasDirty });
    // A lighter step switches the shadow light off between fights: that
    // recompiles the lit shaders, which a fight should never wait for.
    if (lite && !shadowsOff && !fight && !emptyShadows) { shadowsOff = true; sun.castShadow = false; }
    scene.updateMatrixWorld();
    syncBatches();
    const work1 = performance.now();
    renderer.render(scene, camera);
    renderTimes.push(performance.now() - work1);
    updateTimes.push(work1 - work0);
    frameRect = null;
    frameCount++;
  }
  // ----- figure portraits -----
  // When a card's art can't load (blocked or slow network), the UI shows the
  // creature's own figure instead. One portrait per frame is painted into a corner
  // of this canvas just before the scene is drawn over it, and copied out in the
  // same task, so it never shows on screen and needs no second WebGL context.
  const portraitScene = new THREE.Scene();
  portraitScene.add(new THREE.HemisphereLight('#fff', '#556', 1.5));
  const portraitSun = new THREE.DirectionalLight('#fff', 2.2);
  portraitSun.position.set(2, 4, 5);
  portraitScene.add(portraitSun);
  const portraitCamera = new THREE.PerspectiveCamera(26, 1, .05, 30);
  const portraitQueue = [];
  function paintPortrait() {
    const job = portraitQueue.shift();
    if (!job) return;
    const size = PORTRAIT_SIZE, ratio = renderer.getPixelRatio();
    if (canvas.width < size || canvas.height < size) { job.resolve(null); return; }
    let rig = null;
    try {
      rig = instantiate(blueprintFor(job.card, 1), { shadows: false });
      pose(rig, { attack: 1, hit: 0, cast: 0, walking: 0, phase: 0, cheer: 0, look: 0 }, .5);
      rig.root.rotation.y = .45;
      portraitScene.add(rig.root);
      const h = rig.dims?.height || 1.2;
      portraitCamera.position.set(0, h * .62, h * 2.6);
      portraitCamera.lookAt(0, h * .5, 0);
      renderer.setScissorTest(true);
      renderer.setViewport(0, 0, size / ratio, size / ratio);
      renderer.setScissor(0, 0, size / ratio, size / ratio);
      renderer.clear();
      renderer.render(portraitScene, portraitCamera);
      const out = document.createElement('canvas');
      out.width = out.height = size;
      out.getContext('2d').drawImage(canvas, 0, canvas.height - size, size, size, 0, 0, size, size);
      job.resolve(out.toDataURL('image/png'));
    } catch {
      job.resolve(null);
    } finally {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, canvas.width / ratio, canvas.height / ratio);
      if (rig) { portraitScene.remove(rig.root); disposeRig(rig); }
    }
  }
  function figurePortrait(card) {
    if (!card?.id) return Promise.resolve(null);
    if (!portraitCache.has(card.id)) portraitCache.set(card.id, new Promise(resolve => portraitQueue.push({ card, resolve })).then(url => { if (!url) portraitCache.delete(card.id); return url; }));
    return portraitCache.get(card.id);
  }

  function lost(event) { event.preventDefault(); stopped = true; options.onLost?.(); }
  function visibility() {
    lastFrame = performance.now();
    resetMetrics();
    dirty = true;
  }
  canvas.addEventListener('webglcontextlost', lost);
  document.addEventListener('visibilitychange', visibility);
  canvas.dataset.renderer = 'webgl';
  setArena(options.arena?.() || 'dominaria');
  applyLite();
  frame = requestAnimationFrame(loop);
  resize();

  return {
    kind: 'webgl',
    figurePortrait,
    setScene,
    setArena,
    setShowcase,
    setBoardSkins,
    setGate(on) { setGate(!!on); },
    // Open the gate: { rarity, item } where item is the reward to model
    // ({ kind: 'rim' | 'title' | 'arena' | 'board' | 'commander', ... }). hooks: onTick,
    // onBurst and onReveal. Returns the seconds until the reveal.
    openGate(pull, hooks = {}) {
      if (!gateOn) setGate(true);
      dirty = true;
      return gateView.open({ ...pull, clock }, hooks);
    },
    resetGate() { gateView?.reset(); dirty = true; },
    skipGate() { gateView?.skip(clock); dirty = true; },
    get gatePhase() { return gateOn ? gateView.phase : null; },
    cheerShowcase() {
      if (!showcase) return false;
      showcase.cheer = clock;
      flashStar(new THREE.Vector3(0, showcase.height * .9, .4), '#ffe39a', 1.4);
      if (motion()) sparks.burst(new THREE.Vector3(0, showcase.height * .75, .4), '#ffd56b', 34, { up: 1.6, speed: 2.2, life: .9, gravity: -.7, spread: 1.4 });
      dirty = true;
      return true;
    },
    setView(next) { dirty = true; view = { ...view, ...next }; },
    // Feel: confetti over the winning side's figures (the run's last win).
    victoryBurst(side = 'A') {
      const feel = feelNow();
      const count = particles(FEEL.victory.confetti, feel);
      if (!count) return false;
      const colors = Object.values(MAGIC_COLOR);
      const standing = [...actors.values()].filter(actor => actor.side === side && !actor.dead && actor.holder.visible);
      standing.forEach((actor, index) => after(index * .08, () => {
        sparks.burst(headOf(actor), colors[index % colors.length], count, { up: 2.6, speed: 2.4, life: 1.3, gravity: -1.6, spread: 1 });
        ring(actor.holder.position, '#ffe08a', actor.commander ? 2.4 : 1.4, .8);
      }));
      feelShake('upgrade');
      dirty = true;
      return true;
    },
    get layout() { return layout; },
    get sideView() { return layout === 'diorama'; },
    play,
    skip,
    cellRect,
    commanderPoint,
    bondSwirl,
    setBondAura,
    setArtifacts,
    artifactPoint,
    // Light an artifact on display (an app action used it): `unit` is the key
    // of the creature it powers ('A:u7'), if any.
    pulseArtifact(side, id, { unit = null } = {}) {
      const actor = unit ? actors.get(unit) : null;
      return useRelic(side, id, actor?.holder.visible ? actor : null, { force: true });
    },
    resize() { const repaint = frameCount > 0 && !motion(); sizeKey = ''; const changed = resize(); settleResize = repaint; return changed; },
    get playing() { return !!fight; },
    stats() {
      const [p50, p95, p99] = frameTimes.percentiles([.5, .95, .99]);
      const mean = frameTimes.mean();
      return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, geometries: renderer.info.memory.geometries, programs: renderer.info.programs?.length || 0, textures: renderer.info.memory.textures,
        fps: mean ? Math.round(1000 / mean) : 0, p50ms: Math.round(p50 * 10) / 10, p95ms: Math.round(p95 * 10) / 10, p99ms: Math.round(p99 * 10) / 10,
        updateMs: updateTimes.last, renderMs: renderTimes.last, updateP95: updateTimes.percentiles([.95])[0], renderP95: renderTimes.percentiles([.95])[0],
        actors: actors.size, visibleActors: [...actors.values()].filter(actor => actor.holder.visible).length, particles: sparks.items.length + puffs.items.length, effects: fx.length + later.length, floaters: floaters.length,
        frameCount, objects: scene.children.length, fighting: !!fight, quality, lite, pixelRatio: renderer.getPixelRatio(),
        cameraDistance: Math.round(camBase.distanceTo(look) * 10) / 10, fogNear: scene.fog ? Math.round(scene.fog.near * 10) / 10 : null };
    },
    dispose() {
      stopped = true;
      cancelAnimationFrame(frame);
      canvas.removeEventListener('webglcontextlost', lost);
      document.removeEventListener('visibilitychange', visibility);
      for (const job of portraitQueue.splice(0)) job.resolve(null);
      for (const actor of actors.values()) disposeActor(actor);
      actors.clear();
      for (const relic of relics.values()) dropRelic(relic);
      relics.clear();
      for (const parts of Object.values(plinths)) { for (const geo of [parts.solid, parts.outline, parts.glow]) geo?.dispose(); parts.stone.dispose(); parts.ink.dispose(); parts.lit.dispose(); }
      if (showcase) setShowcase(null);
      gateView?.dispose();
      disposeEnv();
      for (const item of fx) dropFx(item);
      for (const list of Object.values(pool)) for (const mesh of list) release(mesh);
      shaft.dispose(); tip.dispose();
      sparks.dispose(); puffs.dispose(); warmGeo.dispose(); warmLineGeo.dispose(); for (const object of warm) object.material.dispose(); dot.dispose(); star.dispose();
      for (const texture of labels.values()) texture.dispose();
      for (const geo of [tileGeo, discGeo, rimGeo, bubbleGeo, ringGeo, swooshGeo, shadowGeo, pairGeo]) geo.dispose();
      discMat.dispose(); shadowMat.dispose();
      for (const pack of gemPacks.values()) { pack.material.dispose(); pack.map.dispose(); }
      for (const layer of layers) { layer.dispose(); layer.material.dispose(); }
      if (batches) for (const batch of Object.values(batches)) batch.dispose();
      for (const batch of gemBatches.values()) batch.dispose();
      rimBatchMat.dispose(); teamBatchMat.dispose();
      for (const texture of crackMap.cache || []) texture?.dispose();
      renderer.dispose();
    },
  };
}
