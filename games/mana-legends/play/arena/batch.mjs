// Instanced drawing for the many small, identical parts every creature carries
// (Mana Legends 2.12): base discs, rims, team rings, ground shadows, star gems
// and health bars. Each part stays in the scene graph as a "proxy": an ordinary
// mesh or sprite that the game moves, scales, colors and hides exactly as
// before, but on a layer the camera never draws. Once a frame, after world
// matrices are updated, each batch copies its visible proxies into one
// InstancedMesh, so twenty creatures' bases cost four draws instead of eighty.
//
// Only stock three.js materials and instancing are used: no custom shaders.

import * as THREE from '../vendor/three.mjs';

// The layer proxies move to: no camera, shadow camera or raycaster here enables it.
export const PROXY_LAYER = 31;

// Whether an object would be drawn: it and every ancestor are visible.
export function shown(object) {
  for (let o = object; o; o = o.parent) if (!o.visible) return false;
  return true;
}

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const WHITE = new THREE.Color('#ffffff');
const PLANE = new THREE.PlaneGeometry(1, 1);

// One InstancedMesh for every proxy registered with it. Proxies are drawn with
// their own world matrix, and with their material's color when `color` is set.
// A proxy can opt out for a while with solo(proxy, true): it is then drawn on
// its own again (a selected team ring that pulses its opacity).
// `place(proxy, matrix, camera)` may compute the instance matrix itself
// (camera-facing sprites); otherwise the proxy's matrixWorld is used.
export function makeBatch(scene, geometry, material, { color = false, castShadow = false, receiveShadow = false, renderOrder = 0, capacity = 32, place = null, sort = null } = {}) {
  const proxies = new Set();
  const list = [];
  const matrix = new THREE.Matrix4();
  let mesh = null, warmed = false;
  function build(size) {
    const old = mesh;
    if (old) { scene.remove(old); old.dispose(); }
    mesh = new THREE.InstancedMesh(geometry, material, size);
    mesh.name = 'batch';
    mesh.frustumCulled = false;
    // A larger buffer keeps the shadow setting the lite step may have changed.
    mesh.castShadow = old ? old.castShadow : castShadow; mesh.receiveShadow = receiveShadow;
    mesh.renderOrder = renderOrder;
    // setColorAt makes the color buffer (the vendored three.js subset has no
    // InstancedBufferAttribute export of its own).
    if (color) mesh.setColorAt(0, WHITE);
    scene.add(mesh);
  }
  build(capacity);
  return {
    get mesh() { return mesh; },
    get size() { return proxies.size; },
    add(proxy) { proxy.layers.set(PROXY_LAYER); proxies.add(proxy); return proxy; },
    remove(proxy) { proxies.delete(proxy); },
    has(proxy) { return proxies.has(proxy); },
    solo(proxy, on) {
      if (!proxies.has(proxy)) return;
      proxy.userData.solo = !!on;
      if (on) proxy.layers.enable(0); else proxy.layers.set(PROXY_LAYER);
    },
    // Copy visible proxies into the instance buffers. Call after the scene's
    // world matrices are current and before rendering.
    sync(camera) {
      list.length = 0;
      for (const proxy of proxies) if (!proxy.userData.solo && shown(proxy)) list.push(proxy);
      if (sort) sort(list, camera);
      if (list.length > mesh.instanceMatrix.count) {
        let size = mesh.instanceMatrix.count;
        while (size < list.length) size *= 2;
        build(size);
      }
      let n = 0;
      for (const proxy of list) {
        if (place) place(proxy, matrix, camera); else matrix.copy(proxy.matrixWorld);
        mesh.setMatrixAt(n, matrix);
        if (color) mesh.setColorAt(n, proxy.material.color);
        n++;
      }
      // Draw once with an empty instance before anything shows, so the shader
      // compiles at load and never in the middle of a fight.
      if (!n && !warmed) { mesh.setMatrixAt(0, ZERO); n = 1; warmed = true; }
      mesh.count = n;
      mesh.visible = n > 0;
      mesh.instanceMatrix.needsUpdate = true;
      if (color && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      return n;
    },
    dispose() { if (mesh) { scene.remove(mesh); mesh.dispose(); } proxies.clear(); },
  };
}

// Sprites drawn as camera-facing quads, the same size and anchor as a
// THREE.Sprite (world-space size, `center` anchor, no rotation).
const spritePos = new THREE.Vector3(), spriteQuat = new THREE.Quaternion(), spriteScale = new THREE.Vector3(), spriteOffset = new THREE.Matrix4();
export function placeSprite(sprite, matrix, camera) {
  const e = sprite.matrixWorld.elements;
  spritePos.set(e[12], e[13], e[14]);
  const sx = Math.hypot(e[0], e[1], e[2]), sy = Math.hypot(e[4], e[5], e[6]);
  spriteQuat.copy(camera.quaternion);
  spriteScale.set(sx, sy, 1);
  matrix.compose(spritePos, spriteQuat, spriteScale);
  spriteOffset.makeTranslation(.5 - sprite.center.x, .5 - sprite.center.y, 0);
  return matrix.multiply(spriteOffset);
}

// Back-to-front within each render order, the order three.js would draw the
// separate transparent sprites in.
export function sortSprites(list, camera) {
  const cam = camera.position;
  const dist = s => { const e = s.matrixWorld.elements; return (e[12] - cam.x) ** 2 + (e[13] - cam.y) ** 2 + (e[14] - cam.z) ** 2; };
  for (const s of list) s.userData.depth = dist(s);
  list.sort((a, b) => (a.renderOrder - b.renderOrder) || (b.userData.depth - a.userData.depth));
  return list;
}

export function makeSpriteBatch(scene, { map = null, color = true, depthTest = false, renderOrder = 10, capacity = 32 } = {}) {
  const material = new THREE.MeshBasicMaterial({ name: 'sprite-batch', map, color: '#ffffff', transparent: true, depthTest, depthWrite: false });
  const batch = makeBatch(scene, PLANE, material, { color, renderOrder, capacity, place: placeSprite, sort: sortSprites });
  const dispose = batch.dispose;
  batch.dispose = () => { dispose(); material.dispose(); };
  return batch;
}
