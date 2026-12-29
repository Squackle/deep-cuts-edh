import { mainKind } from './units.mjs';
import { CIVIC, COLORS, FLOORS, FLOOR_Z, FOOTPRINTS, HEIGHT, LOT, MAP, NEIGHBORHOODS, PARCELS, WIDTH,
  cityNoise, coord, parcelAt } from './districts.mjs';
import { existingOf, landPrice } from './city.mjs';
import { LIVERY } from './livery.mjs';
import { personPose, platformKey, siteNeedsClearing, towerUse, trainPose } from './sandbox.mjs';
import { CURB, CURB_DRIVES, INTERSECTIONS, ROAD_SEGMENTS, ROAD_WIDTH, SIDEWALK, STATION_BOX,
  carPose, garageDrives, lotWindow, onStreet, parkingBays } from './streets.mjs';

const TILE_X = 40;
const TILE_Y = 19;
const DEPTH = 20;
const FOREST = ['#598169', '#779575', '#496e58'];
// Austin's Capitol and UT Tower are drawn by hand; other cities have neither.
const HAS_CAPITOL = Boolean(MAP.capitol);
const [CAP_X, CAP_Y] = MAP.capitol ?? [-99, -99];
const campusTower = MAP.ut ? { x: MAP.ut[0] - .3, y: MAP.ut[1] - .18, w: .6, d: .36, h: 12, kind: 'ut' } : null;
const RAIL = (MAP.rail ?? []).map(flat => polygonPointsOf(flat));
// Real buildings: top, lit side, shaded side, and window glow for each kind of use.
const KIND_COLORS = {
  tower: ['#7e9097', '#3f5e6b', '#557079', '#b8d2d6a0'], office: ['#87a0ad', '#44606f', '#5a7886', '#c3e2eba0'],
  home: ['#8f9f86', '#4f6658', '#657c69', '#f1d9a090'], hotel: ['#a493a9', '#5d5266', '#766a7c', '#f3d6a8a0'],
  shop: ['#a59380', '#6a5d52', '#82725f', '#efcf9b80'], civic: ['#cbb49a', '#8c7462', '#a58c7a', '#f2deb980'],
  church: ['#d0c0a6', '#8e8270', '#a69986', '#f5e2b880'], campus: ['#b3654c', '#8a6a52', '#a3846a', '#f6dcaa80'],
  garage: ['#8d9393', '#5a6264', '#6e7678', '#cfd6c460'], works: ['#868b7c', '#53594f', '#676d61', '#d9d2b060'],
  crane: ['#c4ae7e', '#7d6e4c', '#988660', '#f0d58a70'],
};
function polygonPointsOf(flat) { return Array.from({ length: flat.length / 2 }, (_, i) => ({ x: flat[i * 2], y: flat[i * 2 + 1] })); }
const polygonPoints = flat => Array.from({ length: flat.length / 2 }, (_, i) => ({ x: flat[i * 2], y: flat[i * 2 + 1] }));
const CELL_AT = new Map(MAP.cells.map(cell => [`${cell.x}:${cell.y}`, cell]));
// Extra height (map units) of an iconic tower's crown when the map data gives none.
const CROWN = { frost: 20, austonian: 8, sixth: 9, independent: 0, waterline: 16, republic: 3, spire: 22 };
function convexOutline(points) {
  let sign = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const c = points[(i + 2) % points.length];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-9) continue;
    if (sign && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return true;
}
// Each real building piece: its block, outline (grid units), base and roof height (map units),
// and, for Austin's landmark towers, the style and height of the crown.
const pieceOf = (cell, id) => (cell.b ?? []).map(([kind, low, high, ...flat], index) => {
  const points = polygonPoints(flat);
  const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
  const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
  const icon = cell.icon?.piece === index ? cell.icon : null;
  const style = icon ? icon.style : kind >= 100 ? 'frost' : null;
  const crown = style ? (Number.isFinite(icon?.crown) ? icon.crown : CROWN[style] ?? 12) : 0;
  const type = MAP.kinds[kind % 100];
  const mast = type === 'crane' && high > 30 && !style ? 22 : 0;
  return { id, kind: type, style, crown, low, high, top: high + Math.max(crown, mast), points, cx, cy, convex: convexOutline(points) };
});
const CIVIC_PIECES = CIVIC.flatMap(cell => pieceOf(cell, null));
const LOT_PIECES = new Map(PARCELS.map(lot => [lot.id, pieceOf(CELL_AT.get(`${lot.x}:${lot.y}`) ?? { b: lot.buildings }, lot.id)]));
const LAKE_SHAPES = MAP.lake.map(polygonPoints);
const GREEN_SHAPES = MAP.green.map(polygonPoints);
// Pedestrian-only streets (UT malls, closed campus drives): unit segments like the car streets.
const PATHS = [...(MAP.streets.pv ?? []).map(([x, y]) => ({ a: { x, y }, b: { x, y: y + 1 }, axis: 'y' })),
  ...(MAP.streets.ph ?? []).map(([x, y]) => ({ a: { x, y }, b: { x: x + 1, y }, axis: 'x' }))];
const GROUNDS = MAP.grounds ?? null;
const HIGHWAY = MAP.highway ?? [];
// One I-35 label, on the main lanes nearest the middle of the map.
const HIGHWAY_LABEL = HIGHWAY.filter(road => (road.lanes ?? 6) > 2).flatMap(road => polygonPoints(road.pts).map(p => ({ ...p, z: road.z ?? 9 })))
  .reduce((best, p) => !best || Math.abs(p.y - MAP.height * .45) < Math.abs(best.y - MAP.height * .45) ? p : best, null);
// The Capitol's footprint (the art is drawn at .55 scale around the dome).
const CAPITOL_BOX = { x0: CAP_X - .85, x1: CAP_X + .85, y0: CAP_Y - .34, y1: CAP_Y + .48 };
function inside(points, x, y) {
  let found = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) found = !found;
  }
  return found;
}
const nearSegment = (segments, x, y) => segments.some(({ a, b, axis }) => axis === 'x' ?
  x >= a.x - CURB && x <= b.x + CURB && Math.abs(y - a.y) <= CURB : y >= a.y - CURB && y <= b.y + CURB && Math.abs(x - a.x) <= CURB);
const onRoad = (x, y) => nearSegment(ROAD_SEGMENTS, x, y) || nearSegment(PATHS, x, y);
const builtUp = new Set([...CIVIC_PIECES, ...[...LOT_PIECES.values()].flat()].map(p => `${Math.floor(p.cx * 4)}:${Math.floor(p.cy * 4)}`));
// The Capitol's lawns keep only their real trees (from the map data), so the gardens stay open.
const LAWNS = (GROUNDS?.lawn ?? []).map(polygonPoints);
const underCapitol = (x, y) => x > CAPITOL_BOX.x0 - .05 && x < CAPITOL_BOX.x1 + .05 && y > CAPITOL_BOX.y0 - .05 && y < CAPITOL_BOX.y1 + .05;
// Trees in the parks and on the campus lawns; small waves on the lake.
const TREES = [];
const treeCount = Math.round(260 * WIDTH * HEIGHT / (17 * 28));
for (let i = 0; TREES.length < treeCount && i < treeCount * 25; i++) {
  const x = cityNoise(i, 31) * WIDTH;
  const y = cityNoise(i, 57) * HEIGHT;
  if (GREEN_SHAPES.some(shape => inside(shape, x, y)) && !onRoad(x, y) && !underCapitol(x, y) && !LAWNS.some(shape => inside(shape, x, y)) &&
      !builtUp.has(`${Math.floor(x * 4)}:${Math.floor(y * 4)}`)) {
    TREES.push({ x, y, seed: cityNoise(i, 8) });
  }
}
for (const [x, y] of GROUNDS?.trees ?? []) {
  if (!underCapitol(x, y)) TREES.push({ x, y, seed: cityNoise(x * 7.3, y * 3.1), size: .72 });
}
const WAVES = [];
for (const [s, shape] of LAKE_SHAPES.entries()) {
  const xs = shape.map(p => p.x);
  const ys = shape.map(p => p.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const want = Math.min(160, Math.round((x1 - x0) * (y1 - y0) * 1.1));
  for (let i = 0, found = 0; found < want && i < want * 30; i++) {
    const x = x0 + cityNoise(i + s * 997, 4) * (x1 - x0);
    const y = y0 + cityNoise(i + s * 997, 14) * (y1 - y0);
    const length = .15 + cityNoise(i, 19) * .8;
    if (inside(shape, x, y) && inside(shape, x + length, y)) {
      WAVES.push({ x, y, length, i });
      found++;
    }
  }
}
// Zoom past which district names give way to landmark names (kept in step with the map's size).
const NEAR = 2.05 * (WIDTH + HEIGHT) / 45;
const VEHICLE_PALETTES = [
  ['#d7b997', '#86766b', '#ae9782'], ['#add1cd', '#58777f', '#73a3a7'],
  ['#e4ab8e', '#88564e', '#bd7766'], ['#d3d6cc', '#7f8d8b', '#9aa8a1'],
  ['#97b3d3', '#5b6e88', '#748aa4'], ['#d3c484', '#867d51', '#afa266'],
];

export function createMap(canvas) {
  const display = canvas.getContext('2d', { alpha: false });
  let ctx = display;
  const terrainCache = document.createElement('canvas');
  const scratch = document.createElement('canvas').getContext('2d');
  let terrainKey = '';
  let frame = { width: 1, height: 1, ratio: 1 };
  let hits = [];
  const camera = { zoom: 1, quarter: 0, panX: 0, panY: 0 };

  function rotated(x, y) {
    const dx = x - WIDTH / 2;
    const dy = y - HEIGHT / 2;
    return [[dx, dy], [dy, -dx], [-dx, -dy], [-dy, dx]][camera.quarter];
  }

  function centerY() {
    return frame.height * (frame.width <= 600 && frame.height <= 650 ? .40 : .51);
  }

  function scale() {
    const span = WIDTH + HEIGHT;
    return Math.min(frame.width / (span * 40.7), frame.height / (span * 22.4)) * camera.zoom;
  }

  // Hand-drawn landmarks are drawn in their own frame, scaled onto their real spot.
  let local = null;
  function project(x, y, z = 0) {
    if (local) {
      x = local.x + (x - local.cx) * local.k;
      y = local.y + (y - local.cy) * local.k;
      z *= local.kz;
    }
    const [u, v] = rotated(x, y);
    const s = scale();
    return { x: frame.width / 2 + camera.panX + (u - v) * TILE_X * s,
      y: centerY() + camera.panY + ((u + v) * TILE_Y - z) * s };
  }

  function inverse(x, y, z) {
    const s = scale();
    const across = (x - frame.width / 2 - camera.panX) / (TILE_X * s);
    const forward = (y - centerY() - camera.panY + z * s) / (TILE_Y * s);
    const u = (across + forward) / 2;
    const v = (forward - across) / 2;
    const [dx, dy] = [[u, v], [-v, u], [-u, -v], [v, -u]][camera.quarter];
    return { x: dx + WIDTH / 2, y: dy + HEIGHT / 2 };
  }

  function polygon(points, fill, stroke, width = 1) {
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = width;
      ctx.stroke();
    }
  }

  function line(points, stroke, width = 1) {
    ctx.beginPath();
    points.forEach((point, index) => index ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y));
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function corners(x, y, w, d, z) {
    return [project(x, y, z), project(x + w, y, z), project(x + w, y + d, z), project(x, y + d, z)];
  }

  function slab(x, y, w, d, z, fill, stroke, width) {
    polygon(corners(x, y, w, d, z), fill, stroke, width);
  }

  function block(x, y, w, d, low, high, colors, stroke) {
    const top = corners(x, y, w, d, high);
    const base = corners(x, y, w, d, low);
    const visible = [[1, 2], [2, 3], [3, 0], [0, 1]][camera.quarter];
    // The first visible side is always the right-hand face, so light falls the same in every view.
    visible.forEach((side, index) => {
      const next = (side + 1) % 4;
      polygon([top[side], top[next], base[next], base[side]], colors[index ? 1 : 2], stroke);
    });
    polygon(top, colors[0], stroke);
  }

  function label(string, at, size, tint, bold = false) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `${bold ? '750' : '600'} ${size}px system-ui,sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#17292de0';
    ctx.strokeText(string, at.x, at.y);
    ctx.fillStyle = tint;
    ctx.fillText(string, at.x, at.y);
  }

  function tree(x, y, seed, size = 1) {
    const s = scale() * size;
    const at = project(x, y, (8 + seed * 7) * size);
    const base = project(x, y);
    line([at, base], '#514e3b', 1.4 * s);
    const w = (5 + seed * 3) * s;
    polygon(canopy(at, w), FOREST[Math.floor(seed * FOREST.length)]);
  }

  function canopy(at, w) {
    return [
      { x: at.x - w, y: at.y + w * .3 }, { x: at.x - w * .55, y: at.y - w * .65 },
      { x: at.x + w * .26, y: at.y - w }, { x: at.x + w, y: at.y - w * .26 },
      { x: at.x + w * .5, y: at.y + w * .62 }, { x: at.x - w * .34, y: at.y + w * .68 },
    ];
  }

  function streetSlab(segment, halfWidth, z, tint) {
    const { a, b, axis } = segment;
    if (axis === 'x') slab(a.x, a.y - halfWidth, b.x - a.x, halfWidth * 2, z, tint);
    else slab(a.x - halfWidth, a.y, halfWidth * 2, b.y - a.y, z, tint);
  }

  function streetArt() {
    const asphalt = '#263c44';
    const curb = '#a7aaa0';
    const half = ROAD_WIDTH / 2;
    for (const segment of ROAD_SEGMENTS) streetSlab(segment, CURB, .85, curb);
    for (const { x, y } of INTERSECTIONS) slab(x - CURB, y - CURB, CURB * 2, CURB * 2, .92, curb);
    for (const segment of ROAD_SEGMENTS) {
      streetSlab(segment, half + .01, 1, '#53666a');
      streetSlab(segment, half, 1.05, asphalt);
    }
    for (const { x, y, legs } of INTERSECTIONS) {
      slab(x - half, y - half, ROAD_WIDTH, ROAD_WIDTH, 1.15, asphalt);
      if (scale() < .45) continue;
      for (const [direction, active] of Object.entries(legs)) {
        if (!active) continue;
        const alongX = direction === 'west' || direction === 'east';
        const sign = direction === 'west' || direction === 'north' ? -1 : 1;
        for (let stripe = -.05; stripe < .051; stripe += .025) {
          if (alongX) slab(x + sign * (SIDEWALK - .01) - .022, y + stripe - .006, .044, .012, 1.37, '#e0d9c0');
          else slab(x + stripe - .006, y + sign * (SIDEWALK - .01) - .022, .012, .044, 1.37, '#e0d9c0');
        }
      }
      if (Object.keys(legs).length === 4 && (x + y) % 3 !== 0) {
        for (const sign of [-1, 1]) {
          const px = x + sign * .108;
          const py = y - sign * .108;
          block(px, py, .01, .01, 1.4, 8.4, ['#b3a990', '#565e5d', '#6f7670']);
          const lamp = project(px + .005, py + .005, 8.6);
          ctx.fillStyle = sign > 0 ? '#d7a086' : '#c6e4a4';
          ctx.fillRect(lamp.x - .6, lamp.y - .6, 1.2, 1.2);
        }
      }
    }
    if (scale() < .35) return;
    for (const { a, b, axis } of ROAD_SEGMENTS) {
      const horizontal = axis === 'x';
      const at = position => horizontal ? project(position, a.y, 1.3) : project(a.x, position, 1.3);
      const first = horizontal ? a.x : a.y;
      const last = horizontal ? b.x : b.y;
      for (let i = first + .2; i < last - .2; i += .2) {
        line([at(i), at(Math.min(last - .16, i + .08))], '#ddbb787d', Math.max(.65, scale() * .6));
      }
    }
  }

  // The city that doesn't move: ground, lake, streets, and every real building still standing.
  // It is drawn once per camera into a cache; moving things draw over it each frame.
  let staticObjects = [];
  let staticHits = [];
  let staticGrid = new Map();
  let cacheRatio = 1;
  // While the map pans or zooms, the cached city is moved and scaled as a picture, and redrawn
  // once the camera rests. It is drawn with a margin so a short pan shows no empty edge.
  const MARGIN = .25;
  let cached = null;
  let cameraKey = '';
  let cameraMoved = 0;
  let margin = 0;
  function cacheShift() {
    const k = camera.zoom / cached.zoom;
    const cx = frame.width / 2;
    const cy = centerY();
    return { k, x: cx + camera.panX - (cx + cached.panX) * k, y: cy + camera.panY - (cy + cached.panY) * k };
  }
  const toCache = (point, shift) => ({ x: (point.x - shift.x) / shift.k, y: (point.y - shift.y) / shift.k });

  function terrain(standing = '') {
    const signature = [frame.width, frame.height, frame.ratio, camera.quarter, standing].join(':');
    const now = performance.now();
    const view = [camera.zoom, camera.panX, camera.panY].join(':');
    if (view !== cameraKey) {
      cameraKey = view;
      cameraMoved = now;
    }
    const resting = now - cameraMoved > 140;
    const shift = cached && cacheShift();
    const stale = !cached || signature !== terrainKey ||
      (resting && (shift.k !== 1 || shift.x !== 0 || shift.y !== 0)) ||
      shift.k < .55 || shift.k > 1.8 || Math.abs(shift.x) > frame.width * MARGIN * 1.6 || Math.abs(shift.y) > frame.height * MARGIN * 1.6;
    if (stale) {
      terrainKey = signature;
      cached = { zoom: camera.zoom, panX: camera.panX, panY: camera.panY };
      const { width, height } = frame;
      // Phones cap a canvas near 16M pixels; the cache stays well under that.
      const ratio = Math.min(frame.ratio, Math.sqrt(12e6 / (width * height * (1 + 2 * MARGIN) ** 2)));
      cacheRatio = ratio;
      margin = MARGIN;
      terrainCache.width = Math.max(1, Math.round(width * (1 + 2 * MARGIN) * ratio));
      terrainCache.height = Math.max(1, Math.round(height * (1 + 2 * MARGIN) * ratio));
      ctx = terrainCache.getContext('2d');
      ctx.setTransform(ratio, 0, 0, ratio, width * MARGIN * ratio, height * MARGIN * ratio);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      groundArt();
      // Everything that stands up is sorted back to front by footprint, so a long or wide
      // object (the Capitol's wings, an I-35 deck, a tree beside a tower) lands in the right place.
      staticObjects = depthOrder(standingSprites(standing));
      for (const item of staticObjects) item.paint();
      staticGrid = gridOf(staticObjects, FINE);
      staticHits = staticObjects.filter(item => item.piece?.id);
      margin = 0;
      ctx = display;
    }
    const { k, x, y } = cacheShift();
    ctx.drawImage(terrainCache, x - frame.width * MARGIN * k, y - frame.height * MARGIN * k,
      frame.width * (1 + 2 * MARGIN) * k, frame.height * (1 + 2 * MARGIN) * k);
  }

  // The flat city: ground, lake, lots, parks, streets and walkways. Nothing here hides anything.
  function groundArt() {
    const s = scale();
    block(0, 0, WIDTH, HEIGHT, -13, 0, ['#65776a', '#37494a', '#283e45'], '#a4b5a64d');
    for (const shape of LAKE_SHAPES) {
      polygon(shape.map(p => project(p.x, p.y, .5)), '#315b66');
      line(shape.map(p => project(p.x, p.y, .6)), '#67846f', Math.max(1, 3 * s));
    }
    for (const wave of WAVES) {
      line([project(wave.x, wave.y, 1), project(wave.x + wave.length, wave.y, 1)], wave.i % 3 ? '#659ba349' : '#a7c2ab5e');
    }
    for (const lot of PARCELS) {
      const w = lotWindow(lot.x, lot.y);
      const tint = cityNoise(lot.x + 2, lot.y + 1) > .62 ? '#647566' : '#596b60';
      slab(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0, .52, tint, '#bcc5a53d');
      for (const flat of lot.parking) polygon(polygonPoints(flat).map(p => project(p.x, p.y, .6)), '#46575b', '#7d8b8740');
    }
    for (const cell of CIVIC) {
      const w = lotWindow(cell.x, cell.y);
      slab(w.x0, w.y0, w.x1 - w.x0, w.y1 - w.y0, .52, cell.kind === 'highway' ? '#5d6461' : '#8f9483', '#b2bfa140');
    }
    for (const shape of GREEN_SHAPES) polygon(shape.map(p => project(p.x, p.y, 1.4)), '#6b8967', '#b2bfa140');
    for (const lot of PARCELS) {
      if (!lot.featured) continue;
      const w = lotWindow(lot.x, lot.y);
      slab(w.x0 + .05, w.y0 + .05, w.x1 - w.x0 - .1, w.y1 - w.y0 - .1, 1.5, lot.existing ? null : '#344c4cb0', '#c1d2bca0', 1);
    }
    for (const flat of GROUNDS?.lawn ?? []) polygon(polygonPoints(flat).map(p => project(p.x, p.y, 1.45)), '#80a76c', '#b9d29a70');
    pathArt();
    streetArt();
    const walk = Math.max(1.2, .085 * TILE_X * s);
    const walks = GROUNDS ? GROUNDS.walks ?? [] : capitolWalk();
    for (const flat of walks) line(polygonPoints(flat).map(p => project(p.x, p.y, 1.5)), '#a69a7b', walk + Math.max(1, s));
    for (const flat of walks) line(polygonPoints(flat).map(p => project(p.x, p.y, 1.55)), '#e3d6b2', walk);
    // The city's own light rail at street level (Houston's METRORail, Dallas's DART).
    for (const track of RAIL) {
      const points = track.map(p => project(p.x, p.y, 1.6));
      line(points, '#4c5b61', Math.max(1.6, .07 * TILE_X * s));
      line(points, '#b7c3c6', Math.max(.6, .018 * TILE_X * s));
    }
    // Shade under the I-35 deck.
    for (const road of HIGHWAY) {
      if ((road.z ?? 9) < 2) continue;
      line(polygonPoints(road.pts).map(p => project(p.x, p.y, 1.2)), '#13232a73', Math.max(2, (road.w ?? .5) * 1.15 * TILE_X * s));
    }
  }

  // Until the map data has the Capitol grounds, the Great Walk runs from 11th St to the south steps.
  function capitolWalk() {
    const row = MAP.rows.indexOf('11th');
    return HAS_CAPITOL && row > CAP_Y ? [[CAP_X, CAPITOL_BOX.y1 + .02, CAP_X, row - CURB]] : [];
  }

  // Walkways for people only: pale pavers with a darker edge, no lanes, no cars.
  function pathArt() {
    if (!PATHS.length) return;
    const s = scale();
    for (const segment of PATHS) streetSlab(segment, CURB * .95, .9, '#958c74');
    for (const segment of PATHS) streetSlab(segment, CURB * .78, .95, '#cdbf9c');
    for (const segment of PATHS) {
      const { a, b, axis } = segment;
      const at = (t, side) => axis === 'x' ? project(t, a.y + side, 1) : project(a.x + side, t, 1);
      line([at(axis === 'x' ? a.x : a.y, 0), at(axis === 'x' ? b.x : b.y, 0)], '#ddd2b3', Math.max(.8, s * 2.2));
      if (s < .5) continue;
      const [first, last] = axis === 'x' ? [a.x, b.x] : [a.y, b.y];
      for (let t = first + .06; t < last; t += .09) line([at(t, -CURB * .7), at(t, CURB * .7)], '#b3a582a0', Math.max(.5, s * .7));
      for (let t = first + .25; t < last - .1; t += .5) {
        for (const side of [-1, 1]) {
          const p = axis === 'x' ? { x: t, y: a.y + side * CURB * .86 } : { x: a.x + side * CURB * .86, y: t };
          block(p.x - .006, p.y - .006, .012, .012, 1, 6.5, ['#b3a990', '#565e5d', '#6f7670']);
          const lamp = project(p.x, p.y, 6.8);
          ctx.fillStyle = '#f4dfa0';
          ctx.fillRect(lamp.x - .7, lamp.y - .7, 1.4, 1.4);
        }
      }
    }
  }

  // ---- Depth sorting --------------------------------------------------------------------
  // A sprite is anything that stands up: its footprint as a box in the rotated (u, v) plane,
  // its height range, its screen box and outline, and how to paint it.
  function sprite(foot, z0, z1, paint, extra = {}) {
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    const points = [];
    for (const p of foot) {
      const [u, v] = rotated(p.x, p.y);
      if (u < u0) u0 = u;
      if (u > u1) u1 = u;
      if (v < v0) v0 = v;
      if (v > v1) v1 = v;
      points.push(project(p.x, p.y, z0), project(p.x, p.y, z1));
    }
    const item = { u0, u1, v0, v1, z0, z1, key: u0 + u1 + v0 + v1, paint, ...extra };
    if (extra.shape === false) {
      item.box ??= bounds(points);
      return item;
    }
    item.cover = extra.outline ? hull(extra.outline.map(p => project(p.x, p.y, p.z))) : hull(points);
    for (const p of extra.peaks ?? []) points.push(project(p.x, p.y, p.z));
    for (const p of extra.screen ?? []) points.push(p);
    item.hull = points.length > item.cover.length * 2 ? hull(points) : item.cover;
    item.box ??= bounds(points);
    return item;
  }

  // Which of two sprites is nearer the camera. A footprint that ends before the other begins,
  // along either ground axis, is behind it whatever their heights; stacked pieces go bottom up.
  const EPS = 1e-3;
  function compare(a, b) {
    if (a.u1 <= b.u0 + EPS) return -1;
    if (b.u1 <= a.u0 + EPS) return 1;
    if (a.v1 <= b.v0 + EPS) return -1;
    if (b.v1 <= a.v0 + EPS) return 1;
    if (a.z1 <= b.z0 + EPS) return -1;
    if (b.z1 <= a.z0 + EPS) return 1;
    // Footprints whose boxes only just overlap (neighbours at an angle to the grid) go by the
    // axis they overlap least on; truly overlapping ones go lower roof first.
    const su = (Math.min(a.u1, b.u1) - Math.max(a.u0, b.u0)) / Math.max(EPS, Math.min(a.u1 - a.u0, b.u1 - b.u0));
    const sv = (Math.min(a.v1, b.v1) - Math.max(a.v0, b.v0)) / Math.max(EPS, Math.min(a.v1 - a.v0, b.v1 - b.v0));
    if (Math.min(su, sv) < .5) return su < sv ? (a.u0 + a.u1) - (b.u0 + b.u1) || 1 : (a.v0 + a.v1) - (b.v0 + b.v1) || 1;
    return (a.z1 - b.z1) || (a.key - b.key);
  }

  const CELL = 64;
  // Finer cells for finding what stands in front of a car or walker each frame.
  const FINE = 20;
  const bucketKey = (gx, gy) => (gx + 8192) * 16384 + gy + 8192;
  function gridOf(items, size = CELL) {
    const grid = new Map();
    items.forEach((item, index) => {
      const [x0, y0, x1, y1] = item.box;
      for (let gx = Math.floor(x0 / size); gx <= Math.floor(x1 / size); gx++) {
        for (let gy = Math.floor(y0 / size); gy <= Math.floor(y1 / size); gy++) {
          const key = bucketKey(gx, gy);
          const list = grid.get(key);
          if (list) list.push(index);
          else grid.set(key, [index]);
        }
      }
    });
    return grid;
  }

  // Back-to-front order: only sprites whose screen boxes overlap are compared, then a
  // topological sort (nearest-first ties broken by depth) paints each one after all it hides.
  function depthOrder(items) {
    const n = items.length;
    const grid = gridOf(items);
    const after = Array.from({ length: n }, () => []);
    const waiting = new Int32Array(n);
    for (const [key, list] of grid) {
      if (list.length < 2) continue;
      const gx = Math.floor(key / 16384) - 8192;
      const gy = key % 16384 - 8192;
      for (let i = 0; i < list.length; i++) {
        const a = items[list[i]];
        for (let j = i + 1; j < list.length; j++) {
          const b = items[list[j]];
          const ox = Math.max(a.box[0], b.box[0]);
          const oy = Math.max(a.box[1], b.box[1]);
          if (ox > Math.min(a.box[2], b.box[2]) || oy > Math.min(a.box[3], b.box[3])) continue;
          // Each overlapping pair is compared once, in the cell holding its overlap's corner.
          if (Math.floor(ox / CELL) !== gx || Math.floor(oy / CELL) !== gy) continue;
          const [first, second] = compare(a, b) < 0 ? [list[i], list[j]] : [list[j], list[i]];
          after[first].push(second);
          waiting[second]++;
        }
      }
    }
    const byKey = Array.from({ length: n }, (_, i) => i).sort((a, b) => items[a].key - items[b].key || a - b);
    const rank = new Int32Array(n);
    byKey.forEach((index, order) => { rank[index] = order; });
    const heap = [];
    const push = index => {
      heap.push(index);
      for (let i = heap.length - 1; i > 0;) {
        const parent = (i - 1) >> 1;
        if (rank[heap[parent]] <= rank[heap[i]]) break;
        [heap[parent], heap[i]] = [heap[i], heap[parent]];
        i = parent;
      }
    };
    const pop = () => {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        for (let i = 0; ;) {
          const l = i * 2 + 1;
          const r = l + 1;
          let m = i;
          if (l < heap.length && rank[heap[l]] < rank[heap[m]]) m = l;
          if (r < heap.length && rank[heap[r]] < rank[heap[m]]) m = r;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    for (const index of byKey) if (!waiting[index]) push(index);
    const done = new Uint8Array(n);
    const out = [];
    let cursor = 0;
    while (out.length < n) {
      if (!heap.length) {
        // A cycle (rare, from odd footprints): release the nearest-to-back sprite left.
        while (done[byKey[cursor]]) cursor++;
        push(byKey[cursor]);
      }
      const index = pop();
      if (done[index]) continue;
      done[index] = 1;
      out.push(items[index]);
      for (const next of after[index]) if (--waiting[next] === 0 && !done[next]) push(next);
    }
    return out;
  }

  // Every standing thing in the cached city, as sprites.
  function standingSprites(standing) {
    const list = [];
    const pieces = [...CIVIC_PIECES, ...PARCELS.filter(lot => standing.includes(`|${lot.id}|`)).flatMap(lot => LOT_PIECES.get(lot.id))];
    for (const piece of pieces) {
      if (inFrame(piece.cx, piece.cy, piece.top + 20)) list.push(pieceSprite(piece));
    }
    for (const item of TREES) {
      if (inFrame(item.x, item.y, 20)) list.push(treeSprite(item));
    }
    if (HAS_CAPITOL && inFrame(CAP_X, CAP_Y, 60)) list.push(...capitolSprites());
    if (campusTower && inFrame(campusTower.x, campusTower.y, campusTower.h + 30)) {
      const { x, y, w, d, h } = campusTower;
      list.push(sprite([{ x, y }, { x: x + w, y }, { x: x + w, y: y + d }, { x, y: y + d }], 0, h + 30, () => backgroundBuilding(campusTower)));
    }
    for (const road of HIGHWAY) list.push(...deckSprites(road.pts, road.w ?? .5, road.z ?? 9, 'highway', road.lanes ?? 6));
    for (const [width, ...flat] of MAP.bridges) list.push(...deckSprites(flat, width, 1.3, 'bridge'));
    return list;
  }

  function pieceSprite(piece, paint = () => paintPiece(piece)) {
    const { points, low, high, top } = piece;
    const peaks = [];
    if (top > high) {
      peaks.push({ x: piece.cx, y: piece.cy, z: top });
      if (piece.style !== 'frost' && piece.style !== 'spire') for (const p of points) peaks.push({ ...p, z: high + piece.crown });
    }
    if (piece.style === 'independent') {
      for (const offset of jengaShifts(piece)) for (const p of points) peaks.push({ x: p.x + offset.x, y: p.y + offset.y, z: high });
    }
    const item = sprite(points, low, top, paint, { piece, peaks, convex: piece.convex && piece.style !== 'independent' });
    item.top = points.map(p => project(p.x, p.y, high));
    item.base = points.map(p => project(p.x, p.y, low));
    return item;
  }

  function treeSprite(item) {
    const size = item.size ?? 1;
    const s = scale() * size;
    const w = (5 + item.seed * 3) * s;
    const at = project(item.x, item.y, (8 + item.seed * 7) * size);
    const foot = [{ x: item.x - .02, y: item.y - .02 }, { x: item.x + .02, y: item.y + .02 }];
    return sprite(foot, 0, 15 * size, () => tree(item.x, item.y, item.seed, size), {
      screen: [{ x: at.x - w, y: at.y - w }, { x: at.x + w, y: at.y + w * .7 }], convex: false, canopy: canopy(at, w),
    });
  }

  // A long deck (an I-35 viaduct or a lake bridge) cut into short pieces so each sorts on its own.
  function deckSprites(flat, width, z, kind, lanes = 2) {
    const out = [];
    const points = polygonPoints(flat);
    let count = 0;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      if (length < 1e-6) continue;
      const pieces = Math.max(1, Math.ceil(length / .45));
      const dir = { x: (b.x - a.x) / length, y: (b.y - a.y) / length };
      const across = { x: -dir.y * width / 2, y: dir.x * width / 2 };
      for (let j = 0; j < pieces; j++) {
        const p0 = { x: a.x + (b.x - a.x) * j / pieces, y: a.y + (b.y - a.y) * j / pieces };
        const p1 = { x: a.x + (b.x - a.x) * (j + 1) / pieces, y: a.y + (b.y - a.y) * (j + 1) / pieces };
        if (!inFrame((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, z + 4)) {
          count++;
          continue;
        }
        const quad = [{ x: p0.x - across.x, y: p0.y - across.y }, { x: p1.x - across.x, y: p1.y - across.y },
          { x: p1.x + across.x, y: p1.y + across.y }, { x: p0.x + across.x, y: p0.y + across.y }];
        const seed = count++;
        const paint = kind === 'highway' ? () => highwayArt(quad, p0, p1, dir, width, z, lanes, seed) :
          () => bridgeDeck(quad, p0, p1, dir, width, seed);
        out.push(sprite(quad, 0, Math.max(z, 1.2) + (kind === 'highway' ? 3.2 : 1), paint, { deck: kind }));
      }
    }
    return out;
  }

  // I-35: a slab of stained concrete on fat pillars, walls of jersey barrier, and traffic that
  // isn't going anywhere.
  function highwayArt(quad, p0, p1, dir, width, z, lanes, seed) {
    const s = scale();
    const raised = z >= 2;
    z = Math.max(z, 1.2);
    const under = raised ? Math.max(.8, z - 1.8) : .8;
    if (raised && seed % 2 === 0) {
      for (const side of [-.3, .3]) {
        const px = p0.x - dir.y * width * side;
        const py = p0.y + dir.x * width * side;
        prism(square(px, py, .055), 0, under, ['#8d8f88', '#575d5b', '#686d69'], '#2f3b3d70');
        if (s > .6) line([project(px - .05, py + .05, under * .35), project(px + .05, py + .05, under * .4)], '#3c4544a0', Math.max(.6, s));
      }
    }
    prism(quad, under, z, ['#6a6e69', '#454c4b', '#555c5a'], '#26343780');
    // Oil stains and patched concrete.
    if (seed % 3 !== 1) {
      const t = cityNoise(seed, 3) * .6;
      const side = (cityNoise(seed, 7) - .5) * .6;
      const at0 = { x: p0.x + (p1.x - p0.x) * t - dir.y * width * side, y: p0.y + (p1.y - p0.y) * t + dir.x * width * side };
      polygon(square(at0.x, at0.y, width * .18).map(p => project(p.x + dir.x * width * .2 * (p.x - at0.x > 0 ? 1 : -1), p.y, z + .02)), '#4f544f70');
    }
    const at = (t, side, rise = 0) => project(p0.x + (p1.x - p0.x) * t - dir.y * width * side, p0.y + (p1.y - p0.y) * t + dir.x * width * side, z + rise);
    if (s > .3) {
      for (let k = 1; k < lanes; k++) {
        const side = -.5 + k / lanes;
        if (k === lanes / 2) continue;
        for (let t = .1; t < 1; t += .4) line([at(t, side, .05), at(Math.min(1, t + .18), side, .05)], '#d3ccb0a0', Math.max(.6, s * .8));
      }
    }
    // Stalled traffic, every lane, both ways: dashes from afar, cars up close.
    if (s > .28 && s <= .9) {
      ctx.setLineDash([.07 * TILE_X * s, .12 * TILE_X * s]);
      for (let k = 0; k < lanes; k++) {
        const side = -.5 + (k + .5) / lanes;
        line([at(0, side, 1.2), at(1, side, 1.2)], VEHICLE_PALETTES[(seed + k) % VEHICLE_PALETTES.length][1], Math.max(1, .03 * TILE_X * s));
      }
      ctx.setLineDash([]);
    } else if (s > .9) {
      const half = lanes / 2;
      const step = .17 / Math.max(.05, Math.hypot(p1.x - p0.x, p1.y - p0.y));
      for (let k = 0; k < lanes; k++) {
        const side = -.5 + (k + .5) / lanes;
        for (let t = step * cityNoise(seed, k); t < 1; t += step) {
          const noise = cityNoise(seed * 13 + k, t * 31);
          if (noise > .72) continue;
          const cx = p0.x + (p1.x - p0.x) * t - dir.y * width * side;
          const cy = p0.y + (p1.y - p0.y) * t + dir.x * width * side;
          const along = { x: dir.x * .035, y: dir.y * .035 };
          const wide = { x: -dir.y * .016, y: dir.x * .016 };
          const car = [{ x: cx - along.x - wide.x, y: cy - along.y - wide.y }, { x: cx + along.x - wide.x, y: cy + along.y - wide.y },
            { x: cx + along.x + wide.x, y: cy + along.y + wide.y }, { x: cx - along.x + wide.x, y: cy - along.y + wide.y }];
          const truck = noise < .1;
          prism(car, z, z + (truck ? 5 : 3.6), truck ? ['#d5d2c4', '#7b7d74', '#9a9b91'] : VEHICLE_PALETTES[Math.floor(noise * 60) % VEHICLE_PALETTES.length]);
          if (s > .9) {
            const tail = project(cx - (k < half ? -1 : 1) * along.x * 1.05, cy - (k < half ? -1 : 1) * along.y * 1.05, z + 1.8);
            ctx.fillStyle = '#ff5a4a';
            ctx.fillRect(tail.x - .8, tail.y - .6, 1.6, 1.2);
          }
        }
      }
    }
    // Jersey barriers on both edges and down the middle.
    const barrier = Math.max(.7, s * .9);
    for (const side of [-.5, .5]) line([at(0, side * .97, 1.1), at(1, side * .97, 1.1)], '#9a9c94', barrier);
  }

  // A lake bridge: a low deck on piers, with railings.
  function bridgeDeck(quad, p0, p1, dir, width, seed) {
    const s = scale();
    const road = width >= .15;
    const mid = { x: (p0.x + p1.x) / 2, y: (p0.y + p1.y) / 2 };
    if (seed % 2 === 0 && LAKE_SHAPES.some(shape => inside(shape, mid.x, mid.y))) {
      prism(square(p0.x, p0.y, Math.min(.05, width * .3)), 0, .7, ['#8c8a80', '#55595a', '#686c69']);
    }
    prism(quad, .62, 1.12, road ? ['#4d5c5f', '#6f716a', '#868780'] : ['#aaa493', '#6b6c64', '#85857b'], '#2b3a3e60');
    if (road) {
      const inset = quad.map(p => ({ x: p.x + (mid.x - p.x) * .12, y: p.y + (mid.y - p.y) * .12 }));
      polygon(inset.map(p => project(p.x, p.y, 1.13)), '#2c4148');
    }
    const at = (t, side) => project(p0.x + (p1.x - p0.x) * t - dir.y * width * side, p0.y + (p1.y - p0.y) * t + dir.x * width * side, 1.9);
    for (const side of [-.5, .5]) line([at(0, side), at(1, side)], '#cfc8b4', Math.max(.6, s * 1.1));
  }

  function square(x, y, r) {
    return [{ x: x - r, y: y - r }, { x: x + r, y: y - r }, { x: x + r, y: y + r }, { x: x - r, y: y + r }];
  }

  function bounds(points) {
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const p of points) {
      box[0] = Math.min(box[0], p.x);
      box[1] = Math.min(box[1], p.y);
      box[2] = Math.max(box[2], p.x);
      box[3] = Math.max(box[3], p.y);
    }
    return box;
  }

  function hull(points) {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
    const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
    const half = list => {
      const out = [];
      for (const p of list) {
        while (out.length >= 2 && cross(out.at(-2), out.at(-1), p) <= 0) out.pop();
        out.push(p);
      }
      return out.slice(0, -1);
    };
    return [...half(sorted), ...half([...sorted].reverse())];
  }

  // A real building piece: the walls that face the camera, back to front, then the roof.
  function prism(points, low, high, colors, stroke) {
    const uv = points.map(p => rotated(p.x, p.y));
    let area = 0;
    for (let i = 0; i < uv.length; i++) {
      const j = (i + 1) % uv.length;
      area += uv[i][0] * uv[j][1] - uv[j][0] * uv[i][1];
    }
    const sign = area < 0 ? -1 : 1;
    const top = points.map(p => project(p.x, p.y, high));
    const base = points.map(p => project(p.x, p.y, low));
    const walls = [];
    for (let i = 0; i < uv.length; i++) {
      const j = (i + 1) % uv.length;
      const du = uv[j][0] - uv[i][0];
      const dv = uv[j][1] - uv[i][1];
      const nu = sign * dv;
      const nv = -sign * du;
      if (nu + nv <= 0) continue;
      walls.push({ i, j, depth: uv[i][0] + uv[i][1] + uv[j][0] + uv[j][1], tint: nu > nv ? colors[2] : colors[1],
        length: Math.hypot(du, dv) });
    }
    walls.sort((a, b) => a.depth - b.depth);
    for (const wall of walls) polygon([top[wall.i], top[wall.j], base[wall.j], base[wall.i]], wall.tint, stroke);
    polygon(top, colors[0], stroke);
    return { top, base, walls };
  }

  function paintPiece(piece, highlight = null) {
    const colors = KIND_COLORS[piece.kind] ?? KIND_COLORS.tower;
    const { low, high, points } = piece;
    const s = scale();
    const stroke = highlight ?? (s > .5 ? '#acb6a54a' : null);
    if (piece.style === 'independent') jenga(piece, colors, stroke);
    else {
      const { walls } = prism(points, low, high, colors, stroke);
      windowLines(points, walls, low, high, colors);
    }
    if (piece.style) crownArt(piece, colors, stroke);
    else if (piece.kind === 'crane' && high > 30 && s > .3) {
      line([project(piece.cx, piece.cy, high), project(piece.cx, piece.cy, high + 22)], '#e0b44c', Math.max(1, 1.6 * s));
      line([project(piece.cx - .2, piece.cy, high + 21), project(piece.cx + .12, piece.cy, high + 21)], '#e0b44c', Math.max(1, 1.4 * s));
    }
  }

  function windowLines(points, walls, low, high, colors) {
    const s = scale();
    if (s <= .42 || high - low <= 10) return;
    for (const wall of walls) {
      if (wall.length < .1) continue;
      const a = points[wall.i];
      const b = points[wall.j];
      const count = Math.min(16, Math.round(wall.length * 15));
      for (let i = 0; i < count; i++) {
        const f = (i + .5) / count;
        const x = a.x + (b.x - a.x) * f;
        const y = a.y + (b.y - a.y) * f;
        line([project(x, y, low + 3), project(x, y, high - 2)], i % 5 === 4 ? '#23363c' : colors[3], Math.max(.8, 2.2 * s));
      }
    }
  }

  const shrink = (piece, f, points = piece.points) => points.map(p => ({ x: piece.cx + (p.x - piece.cx) * f, y: piece.cy + (p.y - piece.cy) * f }));
  const lighter = (colors, glow) => [glow ?? colors[0], colors[1], colors[2], colors[3]];

  // A pyramid from an outline up to a point, far faces first.
  function pyramid(base, z, apex, tints, stroke) {
    const tip = project(apex.x, apex.y, apex.z);
    const faces = base.map((p, i) => {
      const q = base[(i + 1) % base.length];
      const [u, v] = rotated((p.x + q.x) / 2, (p.y + q.y) / 2);
      return { p, q, depth: u + v, i };
    }).sort((a, b) => a.depth - b.depth);
    for (const face of faces) polygon([project(face.p.x, face.p.y, z), project(face.q.x, face.q.y, z), tip], tints[face.i % 2], stroke);
  }

  // The Independent: floors stacked in blocks that slide back and forth along the long side.
  function jengaShifts(piece) {
    const xs = piece.points.map(p => p.x);
    const ys = piece.points.map(p => p.y);
    const wide = Math.max(...xs) - Math.min(...xs) >= Math.max(...ys) - Math.min(...ys);
    const length = wide ? Math.max(...xs) - Math.min(...xs) : Math.max(...ys) - Math.min(...ys);
    const count = Math.max(3, Math.min(9, Math.round((piece.high - piece.low) / 13)));
    const steps = [0, .1, -.06, .13, -.09, .05, -.12, .08, -.03];
    return Array.from({ length: count }, (_, i) => wide ? { x: steps[i] * length, y: 0 } : { x: 0, y: steps[i] * length });
  }

  function jenga(piece, colors, stroke) {
    const shifts = jengaShifts(piece);
    const span = (piece.high - piece.low) / shifts.length;
    shifts.forEach((shift, i) => {
      const outline = piece.points.map(p => ({ x: p.x + shift.x, y: p.y + shift.y }));
      const low = piece.low + span * i;
      const { walls } = prism(outline, low, low + span, colors, stroke);
      windowLines(outline, walls, low - 2, low + span + 1, colors);
      if (scale() > .4) line([project(outline[0].x, outline[0].y, low + span), project(outline[1].x, outline[1].y, low + span)], '#dfe6dc70', 1);
    });
  }

  // Austin's skyline crowns, each from its tower's own top.
  function crownArt(piece, colors, stroke) {
    const { high, crown, cx, cy } = piece;
    const s = scale();
    const metal = ['#c7d0cc', '#7d8b8b', '#9aa7a6'];
    const glass = ['#cdeef0c8', '#6fa1b3c8', '#8fbccac8'];
    switch (piece.style) {
      case 'frost': {
        let z = high;
        let outline = piece.points;
        for (const f of [.86, .7, .54]) {
          outline = shrink(piece, f);
          prism(outline, z, z + crown * .16, lighter(colors, '#a9c3c5'), stroke);
          z += crown * .16;
        }
        pyramid(outline, z, { x: cx, y: cy, z: high + crown * .78 }, ['#9fbdc1', '#8aa8ab'], '#b7dbd477');
        line([project(cx, cy, high + crown * .7), project(cx, cy, high + crown)], '#e3e7dc', Math.max(1, 1.4 * s));
        break;
      }
      case 'austonian': {
        prism(shrink(piece, .94), high, high + crown * .25, ['#f6e5ad', '#c9a85c', '#ddbf78'], stroke);
        prism(shrink(piece, .82), high + crown * .25, high + crown * .6, colors, stroke);
        prism(shrink(piece, .62), high + crown * .6, high + crown * .82, ['#f8eab8', '#d4b46c', '#e6ca86'], stroke);
        prism(shrink(piece, .36), high + crown * .82, high + crown * .94, ['#fff3c9', '#e0c27a', '#ecd396']);
        line([project(cx, cy, high + crown * .9), project(cx, cy, high + crown * 1.25)], '#e6d6ad', Math.max(.8, s));
        break;
      }
      case 'sixth': {
        prism(shrink(piece, .84), high, high + crown * .45, colors, stroke);
        prism(shrink(piece, .66), high + crown * .45, high + crown, glass, '#dff6f4a0');
        break;
      }
      case 'waterline': {
        prism(shrink(piece, .7), high, high + crown * .55, colors, stroke);
        const fins = [];
        const outline = piece.points;
        for (let i = 0; i < outline.length; i++) {
          const a = outline[i];
          const b = outline[(i + 1) % outline.length];
          const count = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) * 14));
          for (let k = 0; k < count; k++) {
            const f = k / count;
            const p = { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
            const [u, v] = rotated(p.x, p.y);
            fins.push({ p, depth: u + v, rise: crown * (.72 + .28 * Math.abs(Math.sin(fins.length * 1.7))) });
          }
        }
        fins.sort((a, b) => a.depth - b.depth);
        for (const fin of fins) line([project(fin.p.x, fin.p.y, high - 1), project(fin.p.x, fin.p.y, high + fin.rise)], '#dbe5e1', Math.max(.8, 1.5 * s));
        break;
      }
      case 'republic': {
        const notched = [];
        const outline = shrink(piece, .97);
        for (let i = 0; i < outline.length; i++) {
          const prev = outline[(i + outline.length - 1) % outline.length];
          const p = outline[i];
          const next = outline[(i + 1) % outline.length];
          notched.push({ x: p.x + (prev.x - p.x) * .16, y: p.y + (prev.y - p.y) * .16 },
            { x: p.x + (next.x - p.x) * .16, y: p.y + (next.y - p.y) * .16 });
        }
        prism(notched, high, high + crown, lighter(colors, '#b7c7c4'), stroke);
        break;
      }
      default: {
        prism(shrink(piece, .55), high, high + crown * .18, metal, stroke);
        line([project(cx, cy, high + crown * .18), project(cx, cy, high + crown)], '#dfe2d6', Math.max(.9, 1.3 * s));
      }
    }
  }

  function dome(x, y) {
    const profile = [[.47, 24], [.47, 32], [.49, 33], [.45, 35], [.42, 39],
      [.34, 44], [.23, 48], [.115, 51], [.10, 56], [.075, 57], [0, 60]];
    const faces = [];
    const count = 22;
    const ring = (radius, z, index) => {
      const theta = index / count * Math.PI * 2;
      return { x: x + Math.cos(theta) * radius, y: y + Math.sin(theta) * radius, z };
    };
    for (let tier = 1; tier < profile.length; tier++) {
      for (let i = 0; i < count; i++) {
        const lower = profile[tier - 1];
        const upper = profile[tier];
        const vertices = [ring(...lower, i), ring(...lower, i + 1), ring(...upper, i + 1), ring(...upper, i)];
        const middle = (i + .5) / count * Math.PI * 2;
        // Light comes from the same screen side in every view.
        const [mu, mv] = rotated(x + Math.cos(middle), y + Math.sin(middle));
        const [ou, ov] = rotated(x, y);
        const light = Math.round((-.227 * (mu - ou) - .974 * (mv - ov)) * 19);
        const shade = tier === 2 || tier === 3 ? 20 : tier === 1 && i % 2 ? -8 : 0;
        const rgb = [177, 132, 112].map(value => value + light + shade);
        const order = vertices.reduce((sum, point) => sum + rotated(point.x, point.y).reduce((n, value) => n + value, 0), 0);
        faces.push({ vertices, tint: `rgb(${rgb.join(',')})`, order });
      }
    }
    faces.sort((a, b) => a.order - b.order || a.vertices[0].z - b.vertices[0].z);
    for (const face of faces) polygon(face.vertices.map(point => project(point.x, point.y, point.z)), face.tint);
    const foot = project(x, y, 59);
    const crown = project(x, y, 65);
    line([foot, crown], '#f2d7ad', Math.max(1, scale() * 1.75));
    const hand = project(x + .056, y - .035, 66);
    line([project(x, y, 63), hand], '#e9cea6', Math.max(1, scale()));
  }

  // The Capitol is hand drawn in its own frame (12, 8.4 is the dome) and scaled onto its block.
  const CAPITOL_FRAME = { x: CAP_X, y: CAP_Y, cx: 12, cy: 8.4, k: .55, kz: .6 };
  function inCapitol(paint) {
    return () => {
      local = CAPITOL_FRAME;
      try {
        paint();
      } finally {
        local = null;
      }
    };
  }

  // Each part of the Capitol sorts on its own, so a wing in front of the rotunda is drawn after
  // it and one behind is drawn before it, in all four views.
  function capitolSprites() {
    const stone = ['#cdab92', '#a97d69', '#ba907c'];
    const trim = ['#e2c0a2', '#b48c74', '#c5a18a'];
    const roof = ['#82947d', '#647d70', '#738c76'];
    const { x: ox, y: oy, cx, cy, k, kz } = CAPITOL_FRAME;
    const parts = [];
    const world = (px, py, z) => ({ x: ox + (px - cx) * k, y: oy + (py - cy) * k, z: z * kz });
    const part = (x, y, w, d, low, high, paint, outline, name = 'capitol') => {
      parts.push(sprite([world(x, y), world(x + w, y), world(x + w, y + d), world(x, y + d)], low * kz, high * kz, inCapitol(paint), { outline, name }));
    };
    for (const [x, w] of [[10.54, .79], [12.65, .79]]) {
      const y = 8.05;
      const d = .67;
      part(x, y, w, d, 1, 16, () => {
        block(x, y, w, d, 1, 16, stone, '#edc7aa66');
        for (const level of [5, 11]) windows({ x, y, w, d }, level, level + 3.7, '#5d5753', 5);
      }, undefined, x < 12 ? 'capitol:west-wing' : 'capitol:east-wing');
      part(x, y - .025, w, d + .05, 16, 18, () => block(x, y - .025, w, d + .05, 16, 18, trim));
      part(x + .06, y + .07, w - .12, d - .14, 18, 21, () => block(x + .06, y + .07, w - .12, d - .14, 18, 21, roof));
    }
    part(11.35, 7.90, 1.28, .96, 1, 22, () => {
      block(11.35, 7.90, 1.28, .96, 1, 22, stone, '#ebc3a789');
      for (const level of [5, 12]) windows({ x: 11.35, y: 7.90, w: 1.28, d: .96 }, level, level + 4, '#5d5753', 7);
    }, undefined, 'capitol:centre');
    // The cornice stays inside the wings' x range, or the wings and the dome would each be
    // both in front of and behind it.
    part(11.35, 7.86, 1.28, 1.0, 22, 24, () => block(11.35, 7.86, 1.28, 1.0, 22, 24, trim));
    for (let i = 0; i < 4; i++) {
      const x = 11.56 - i * .045;
      const y = 8.86 + i * .08;
      part(x, y, .86 + i * .09, .08, 1, 5 - i, () => block(x, y, .86 + i * .09, .08, 1, 5 - i, trim));
    }
    for (let i = 0; i < 6; i++) {
      const x = 11.57 + i * .154;
      part(x, 8.88, .055, .055, 5, 16, () => block(x, 8.88, .055, .055, 5, 16, trim, '#e1baa27a'));
    }
    part(11.51, 8.86, .95, .16, 16, 18, () => block(11.51, 8.86, .95, .16, 16, 18, trim));
    part(11.49, 9.02, .98, .001, 18, 24, () => {
      polygon([project(11.49, 9.02, 18), project(12.47, 9.02, 18), project(11.98, 9.02, 24)], '#d7ad91', '#edcbad92');
    }, [world(11.49, 9.02, 18), world(12.47, 9.02, 18), world(11.98, 9.02, 24)]);
    const drum = [];
    for (let i = 0; i < 16; i++) {
      const a = i / 16 * Math.PI * 2;
      for (const [r, z] of [[.47, 24], [.49, 33], [.34, 44]]) drum.push(world(12 + Math.cos(a) * r, 8.34 + Math.sin(a) * r, z));
    }
    drum.push(world(12, 8.34, 60));
    part(11.53, 7.87, .94, .94, 24, 66, () => dome(12, 8.34), drum, 'capitol:dome');
    return parts;
  }

  function windows(item, low, high, glow, count = 4) {
    if (scale() < .28) return;
    const { x, y, w, d } = item;
    const roof = corners(x, y, w, d, high);
    const bottom = corners(x, y, w, d, low);
    const visible = [[1, 2], [2, 3], [3, 0], [0, 1]][camera.quarter];
    for (const side of visible) {
      const next = (side + 1) % 4;
      for (let i = 0; i < count; i++) {
        const fraction = (i + .51) / count;
        const position = (edge) => ({ x: edge[side].x + (edge[next].x - edge[side].x) * fraction, y: edge[side].y + (edge[next].y - edge[side].y) * fraction });
        line([position(roof), position(bottom)], i % 5 === 0 ? '#23363c' : glow, Math.max(1, 3.2 * scale()));
      }
    }
  }

  // A band painted along the sides the camera can see, from height low to high.
  // Only the faces in sides (0: y edge, 1: x + w edge, 2: y + d edge, 3: x edge) are painted.
  function sideBand(item, low, high, fill, sides) {
    const { x, y, w, d } = item;
    const top = corners(x, y, w, d, high);
    const base = corners(x, y, w, d, low);
    for (const side of [[1, 2], [2, 3], [3, 0], [0, 1]][camera.quarter]) {
      if (!sides.includes(side)) continue;
      const next = (side + 1) % 4;
      polygon([top[side], top[next], base[next], base[side]], fill);
    }
  }

  // The map's train is the same light rail as the tower view: two cars in the agency's colours,
  // rounded silver cabs at both ends, a window band, the agency stripes, the line's colour on the roof.
  function lightRail(pose, z, color) {
    const alongX = pose.axis === 'x';
    const length = .44;
    const wide = .17;
    const cab = .08;
    const gap = .02;
    const detail = scale() >= .28;
    const box = (from, to, inset = 0) => alongX
      ? { x: pose.x + from, y: pose.y - wide / 2 + inset, w: to - from, d: wide - inset * 2 }
      : { x: pose.x - wide / 2 + inset, y: pose.y + from, w: wide - inset * 2, d: to - from };
    const long = alongX ? [0, 2] : [1, 3];
    const pieces = [];
    for (const [from, to] of [[-length - gap / 2, -gap / 2], [gap / 2, length + gap / 2]]) {
      const front = from < 0;
      const middle = front ? [from + cab, to] : [from, to - cab];
      const end = front ? [from, from + cab] : [to - cab, to];
      const body = box(...middle);
      const nose = box(...end);
      const cabSides = [...long, alongX ? (front ? 3 : 1) : (front ? 0 : 2)];
      const brow = box(front ? end[0] + cab * .45 : end[0], front ? end[1] : end[1] - cab * .45, .015);
      pieces.push({ at: body, draw() {
        block(body.x, body.y, body.w, body.d, z + 3, z + 11, ['#c9d0d4', LIVERY.body, LIVERY.shade], '#0b161a80');
        slab(body.x + (alongX ? 0 : body.w * .3), body.y + (alongX ? body.d * .3 : 0), alongX ? body.w : body.w * .4, alongX ? body.d * .4 : body.d, z + 11.05, color);
        if (!detail) return;
        sideBand(body, z + 6.4, z + 8.9, LIVERY.glass, long);
        if (LIVERY.band) sideBand(body, z + 5.1, z + 5.8, LIVERY.band, long);
        sideBand(body, z + 4.2, z + 4.9, LIVERY.accent, long);
        // Two doors a side, and the pantograph on the front car.
        for (const at of [.3, .7]) {
          const a = middle[0] + (middle[1] - middle[0]) * at;
          sideBand(box(a - .022, a + .022), z + 3.4, z + 9.2, LIVERY.shade, long);
          sideBand(box(a - .016, a + .016), z + 6.4, z + 8.9, LIVERY.glass, long);
        }
        if (front) {
          const mid = (middle[0] + middle[1]) / 2;
          const c = alongX ? { x: pose.x + mid, y: pose.y } : { x: pose.x, y: pose.y + mid };
          const off = alongX ? { x: .035, y: 0 } : { x: 0, y: .035 };
          line([project(c.x - off.x, c.y - off.y, z + 11), project(c.x, c.y, z + 12.4), project(c.x + off.x, c.y + off.y, z + 11)], '#2a3439', Math.max(1, 1.1 * scale()));
        }
      } });
      // The cab: a lower silver nose under a rounded, set-back windscreen.
      pieces.push({ at: nose, draw() {
        block(nose.x, nose.y, nose.w, nose.d, z + 3, z + 8.6, [LIVERY.nose, LIVERY.nose, '#b9c2c7'], '#0b161a80');
        block(brow.x, brow.y, brow.w, brow.d, z + 8.6, z + 10.6, ['#d6dcdf', LIVERY.glass, LIVERY.glass], '#0b161a60');
        if (!detail) return;
        sideBand(nose, z + 6.4, z + 8.2, LIVERY.glass, cabSides);
        if (LIVERY.band) sideBand(nose, z + 5.1, z + 5.8, LIVERY.band, cabSides);
        sideBand(nose, z + 4.2, z + 4.9, LIVERY.accent, cabSides);
      } });
    }
    // Farther pieces first, so the near cab or car is drawn over the far one.
    const near = piece => project(piece.at.x + piece.at.w / 2, piece.at.y + piece.at.d / 2, z).y;
    pieces.sort((a, b) => near(a) - near(b)).forEach(piece => piece.draw());
  }

  function backgroundBuilding(item) {
    const { x, y, w, d, h, kind } = item;
    const palettes = [
      ['#6e7b74', '#364e59', '#465c66'], ['#958982', '#58636a', '#6e7476'],
      ['#74858c', '#3e5d6b', '#526d76'], ['#7c8576', '#4d655d', '#61756a'],
    ];
    const tint = palettes[kind] ?? palettes[1];
    block(x, y, w, d, 1, h, tint, '#acb6a54a');
    if (scale() > .38) {
      for (let z = 7; z < h - 3; z += 7) windows(item, z, z + 2.5, '#b9c7b090', h > 30 ? 5 : 3);
    }
    if (kind === 'plant') {
      for (let i = 0; i < 3; i++) block(x + .11 + i * .27, y + .15, .105, .13, h, h + 14, ['#c6b19a', '#8e7566', '#a58a73']);
    } else if (kind === 'ut') {
      block(x + .2, y + .08, w - .4, d - .16, h, h + 28, ['#b2a58b', '#7e7664', '#a29a81'], '#dcc4a0a0');
      block(x + .18, y + .06, w - .36, d - .12, h + 26, h + 30, ['#c9b99a', '#ac9b81', '#94826b']);
      // A clock face on each side the camera sees.
      const ring = corners(x + .2, y + .08, w - .4, d - .16, h + 23);
      ctx.fillStyle = '#e4c781';
      for (const side of [[1, 2], [2, 3], [3, 0], [0, 1]][camera.quarter]) {
        const a = ring[side];
        const b = ring[(side + 1) % 4];
        ctx.beginPath();
        ctx.arc((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(1.2, 2.4 * scale()), 0, 2 * Math.PI);
        ctx.fill();
      }
    } else if (kind === 'frost') {
      const apex = project(x + w * .5, y + d * .5, h + 18);
      const roof = corners(x, y, w, d, h);
      for (let i = 0; i < roof.length; i++) polygon([roof[i], roof[(i + 1) % 4], apex], i % 2 ? '#9fbdc1' : '#9ab2b0', '#b7dbd477');
    } else if (h > 23) {
      block(x + .14, y + .13, w - .26, d - .26, h, h + 3, ['#8a998c', '#53686b', '#637375']);
    }
  }

  function inFrame(x, y, height = 0) {
    const foot = project(x, y);
    const pad = 42 * scale() + 24 + Math.max(frame.width, frame.height) * margin;
    return foot.x > -pad && foot.x < frame.width + pad &&
      foot.y > -pad && foot.y - height * scale() < frame.height + pad;
  }

  function statusShown(state, lot, settings) {
    return Boolean(state.holdings[lot.id]) || settings.selected === lot.id || settings.hover === lot.id ||
      (settings.land && !settings.depth && !existingOf(state, lot.id)) || (lot.featured && !settings.depth);
  }

  function parcelStatus(state, lot, settings) {
    const owned = Boolean(state.holdings[lot.id]);
    const selected = settings.selected === lot.id;
    const hovered = settings.hover === lot.id;
    const available = settings.land && !settings.depth && !existingOf(state, lot.id);
    if (!statusShown(state, lot, settings)) return;
    const tint = selected || hovered ? '#f6dd9a' : owned ? '#c6e8a8' : available ? '#d6d6a992' : '#c1d2bca0';
    const z = settings.depth ? -DEPTH * settings.depth + .35 : 1.5;
    const w = lotWindow(lot.x, lot.y);
    // A block with real buildings still standing is outlined, not covered.
    const standing = !settings.depth && LOT_PIECES.get(lot.id).length && siteNeedsClearing(state, lot.id) && !state.rivals?.[lot.id];
    slab(w.x0 + .05, w.y0 + .05, w.x1 - w.x0 - .1, w.y1 - w.y0 - .1, z,
      standing ? null : selected ? '#859369b8' : owned ? '#789470a8' : available ? '#7083726e' : '#344c4cb0', tint, selected ? 2 : 1);
  }

  function buildingHit(id, item, height = item.h) {
    const { x, y, w, d } = item;
    const roof = corners(x, y, w, d, height);
    const floor = corners(x, y, w, d, 1);
    hits.push({ id, points: roof });
    for (const side of [[1, 2], [2, 3], [3, 0], [0, 1]][camera.quarter]) {
      const next = (side + 1) % 4;
      hits.push({ id, points: [roof[side], roof[next], floor[next], floor[side]] });
    }
  }

  // A rival developer's tower: a plain tower about 40 m across, drawn like the real buildings.
  const RIVAL_SIZE = .36;
  const RIVAL_KINDS = ['tower', 'office', 'home', 'hotel'];
  function rivalPiece(lot, existing) {
    const c = { x: lot.x + .5, y: lot.y + .5 };
    return { id: lot.id, kind: RIVAL_KINDS[existing.kind % 4] ?? 'tower', style: null, crown: 0, low: 0, high: existing.height, top: existing.height,
      points: square(c.x, c.y, RIVAL_SIZE / 2), cx: c.x, cy: c.y, convex: true };
  }
  function existingBuilding(lot, existing) {
    const piece = rivalPiece(lot, existing);
    paintPiece(piece);
    const item = { x: lot.x + .5 - RIVAL_SIZE / 2, y: lot.y + .5 - RIVAL_SIZE / 2, w: RIVAL_SIZE, d: RIVAL_SIZE };
    buildingHit(lot.id, item, existing.height);
    return corners(item.x, item.y, item.w, item.d, 0).concat(corners(item.x, item.y, item.w, item.d, existing.height));
  }

  // Your tower, on the real buildings' scale: a storey is FLOOR_Z high and the plate the
  // footprint's real width. Floors of one use, lit or dark alike, are one block with window
  // strips and a line at each floor, so even a supertall is a few dozen strokes.
  function towerBox(lot, property) {
    const { size } = FOOTPRINTS[property.footprint];
    return { x: lot.x + (1 - size) / 2, y: lot.y + (1 - size) / 2, w: size, d: size };
  }
  const towerTop = property => property.floors.length ? property.floors.length * FLOOR_Z + 2 : 9;
  const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  // Each use's colour on the roof and, darker, on the two walls (solid, so nothing shows through).
  const shade = (hex, k) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + 0x1f * k)
    .toString(16).padStart(2, '0')).join('');
  const FLOOR_TINTS = Object.fromEntries([...Object.entries(FLOORS), ['shell', { color: '#8a9693' }], ['frame', { color: '#9ba49e' }]]
    .map(([type, { color }]) => [type, [color, shade(color, .42), shade(color, .26)]]));

  function facade(b, z0, z1, count, glow) {
    const s = scale();
    if (s < .3) return;
    const roof = corners(b.x, b.y, b.w, b.d, z1);
    const base = corners(b.x, b.y, b.w, b.d, z0);
    const sides = [[1, 2], [2, 3], [3, 0], [0, 1]][camera.quarter];
    const inset = Math.min(.4, .3 * FLOOR_Z / (z1 - z0));
    const strips = Math.max(3, Math.min(12, Math.round(b.w * 15)));
    for (const side of sides) {
      const next = (side + 1) % 4;
      for (let k = 0; k < strips; k++) {
        const f = (k + .5) / strips;
        const top = lerp(roof[side], roof[next], f);
        const bottom = lerp(base[side], base[next], f);
        line([lerp(top, bottom, inset), lerp(bottom, top, inset)], k % 5 === 4 ? '#23363c' : glow, Math.max(.8, 1.7 * s));
      }
    }
    // A line at every floor once floors are a few pixels tall.
    if (FLOOR_Z * s < 2.4 || count < 2) return;
    ctx.beginPath();
    for (const side of sides) {
      const next = (side + 1) % 4;
      for (let k = 1; k < count; k++) {
        const a = lerp(base[side], roof[side], k / count);
        const c = lerp(base[next], roof[next], k / count);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(c.x, c.y);
      }
    }
    ctx.strokeStyle = '#1d2f356b';
    ctx.lineWidth = Math.max(.6, .45 * s);
    ctx.stroke();
  }

  function playerTower(state, lot, selected) {
    const property = state.holdings[lot.id];
    if (!property?.footprint) return;
    const b = towerBox(lot, property);
    const use = towerUse(state, lot.id);
    const rim = selected ? '#ebd69aa0' : '#cee3c766';
    const floors = property.floors;
    // The plaza round its foot; until the first floor, the dug foundation and the core going up.
    slab(b.x - .04, b.y - .04, b.w + .08, b.d + .08, 1.56, '#a3a596', selected ? rim : '#cfd3bd60');
    if (!floors.length) {
      block(b.x, b.y, b.w, b.d, .6, 1.8, ['#8e9890', '#56625f', '#6b7773'], rim);
      block(b.x + b.w * .36, b.y + b.d * .36, b.w * .28, b.d * .28, 1.8, 9, ['#c2c0ad', '#7d7c70', '#949385']);
    }
    // Runs of storeys drawn as one block: by the use that fills most of each floor, whether anyone
    // is in, and floors still under construction as bare frame.
    const kinds = floors.map((floor, i) => use.floors[i]?.built === false ? 'frame' : mainKind(floor) ?? 'shell');
    for (let i = 0; i < floors.length;) {
      const type = kinds[i];
      const lit = use.floors[i]?.occupied > 0;
      let j = i + 1;
      while (j < floors.length && kinds[j] === type && (use.floors[j]?.occupied > 0) === lit) j++;
      block(b.x, b.y, b.w, b.d, i * FLOOR_Z, j * FLOOR_Z, FLOOR_TINTS[type], rim);
      if (type !== 'frame') facade(b, i * FLOOR_Z, j * FLOOR_Z, j - i, lit ? (type === 'offices' ? '#c0e9efd0' : '#ffe1a3d0') : '#38515aa0');
      i = j;
    }
    // The roof's plant room.
    const top = floors.length * FLOOR_Z;
    if (floors.length) block(b.x + b.w * .22, b.y + b.d * .22, b.w * .56, b.d * .56, top, top + 2, ['#b7c4a1', '#607772', '#749386']);
    buildingHit(lot.id, b, towerTop(property));
    return corners(b.x - .04, b.y - .04, b.w + .08, b.d + .08, 0).concat(corners(b.x, b.y, b.w, b.d, towerTop(property)));
  }

  function surfaceStation(state, lot) {
    const station = state.stations[lot.id];
    if (!station) return;
    const x = lot.x + .6;
    const y = lot.y + .48;
    block(x - .05, y - .04, .30, .38, 1.7, 3.4, ['#bbb99f', '#728275', '#92a38e'], '#d7d6ba');
    const count = 6;
    for (let step = 0; step < count; step++) {
      const stepY = y + step * .045;
      slab(x + .01, stepY, .18, .046, 2.4 + step * .51, step % 2 ? '#b8c2aa' : '#8caa9a');
    }
    for (const rail of [x, x + .205]) {
      line([project(rail, y, 5.4), project(rail, y + .28, 8)], '#e0c88c', 1.25);
      for (const support of [0, .13, .26]) line([project(rail, y + support, 3), project(rail, y + support, 5.4 + support * 8)], '#c0c8a3', .7);
    }
    if (station.canopy) {
      for (const px of [x - .015, x + .226]) {
        for (const py of [y - .015, y + .28]) block(px, py, .024, .024, 3, 12, ['#a5c4b3', '#4b7478', '#739b97']);
      }
      block(x - .05, y - .05, .32, .40, 12, 14, ['#8dd2bb', '#4e837e', '#6db49e'], '#c3e6ca');
      slab(x + .015, y, .19, .26, 14.1, '#639c96', '#d0e5be80');
    }
    if (station.elevator) {
      // A glass elevator headhouse, as the downtown station plans draw them.
      block(x - .24, y + .08, .18, .22, 2, 15, ['#d8ecf0', '#6f9fb4', '#9cc6d4'], '#e8f6f8a0');
      block(x - .25, y + .06, .21, .26, 15, 17, ['#e1ecef', '#8aa3ad', '#a9bcc3']);
      line([project(x - .17, y + .31, 4), project(x - .17, y + .31, 13)], '#b6e1d7', 1.5);
    }
    // The station's sign: a tall pylon in the agency's colour.
    const pegX = x + .24;
    block(pegX - .025, y + .32, .05, .05, 1.5, 17, [LIVERY.sign, LIVERY.sign, LIVERY.sign], '#ffffff60');
    if (scale() >= .34) label('M', project(pegX, y + .345, 18), Math.max(8, 11 * scale()), '#ffffff', true);
    if (station.parking) {
      const { bays, along } = parkingBays(lot);
      for (const bay of bays) {
        const w = along === 'x' ? .11 : .06;
        const d = along === 'x' ? .06 : .11;
        slab(bay.x - w / 2, bay.y - d / 2, w, d, 1.9, '#3a5056', '#d3caa7', .7);
      }
    }
  }

  function drawCar(car) {
    const alongX = car.axis === 'x';
    const w = alongX ? .075 : .036;
    const d = alongX ? .036 : .075;
    const x = car.x - w / 2;
    const y = car.y - d / 2;
    const palette = VEHICLE_PALETTES[car.index % VEHICLE_PALETTES.length];
    block(x, y, w, d, 1.45, 4.55, palette, '#14252c92');
    const insetX = alongX ? .017 : .006;
    const insetY = alongX ? .006 : .017;
    block(x + insetX, y + insetY, w - 2 * insetX, d - 2 * insetY, 4.55, 6.2,
      [palette[0], '#35545b', '#506d73'], '#cbd2be50');
  }

  // A skybridge: a glass walkway about 6 m wide and one storey high, at its floor.
  const bridgeZ = bridge => (bridge.floor - 1) * FLOOR_Z;
  const BRIDGE_W = .06;
  function bridgeArt(bridge) {
    const a = coord(LOT[bridge.from]);
    const b = coord(LOT[bridge.to]);
    const z = bridgeZ(bridge) + .15;
    const x = Math.min(a.x, b.x);
    const y = Math.min(a.y, b.y);
    const w = Math.abs(a.x - b.x) || BRIDGE_W;
    const d = Math.abs(a.y - b.y) || BRIDGE_W;
    block(x - (w === BRIDGE_W ? BRIDGE_W / 2 : 0), y - (d === BRIDGE_W ? BRIDGE_W / 2 : 0), w, d, z, z + FLOOR_Z * .9,
      ['#a9cbd0', '#4c7385', '#699ba2'], '#aed9ce');
  }

  function drawPerson(pose, z, fade = 1) {
    const at = project(pose.x, pose.y, z);
    const s = scale();
    const size = Math.max(.9, 2.6 * s);
    ctx.globalAlpha = fade;
    ctx.fillStyle = ['#f2bd93', '#e9ddab', '#abe0c5', '#bcdaf0', '#e2b7c9'][pose.id % 5];
    ctx.fillRect(at.x - size / 2, at.y - size * 2, size, size * 1.7);
    ctx.fillStyle = '#f6d0a9';
    ctx.fillRect(at.x - size * .28, at.y - size * 2.55, size * .56, size * .61);
    ctx.globalAlpha = 1;
  }

  // A demolition: the building drops a storey at a time into a cloud of dust, with a little
  // debris, then the rubble settles and the cleared site shows. It is drawn over the cached city,
  // which is redrawn once, without the building, as the demolition starts.
  const WRECK_MS = 2200;
  const DUST = ['#d3c6aa', '#bfb196', '#e0d5bd'];
  const RUBBLE = ['#a0957f', '#615a4e', '#7b7361'];
  let wrecks = [];
  function demolish(id, existing = null) {
    const lot = LOT[id];
    if (!lot || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) return false;
    const pieces = existing?.rival ? [rivalPiece(lot, existing)] : LOT_PIECES.get(id) ?? [];
    if (!pieces.length) return false;
    const xs = pieces.flatMap(piece => piece.points.map(p => p.x));
    const ys = pieces.flatMap(piece => piece.points.map(p => p.y));
    const area = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    wrecks = wrecks.filter(item => item.id !== id);
    wrecks.push({ id, lot, pieces, area, tallest: Math.max(...pieces.map(piece => piece.top)), start: performance.now() });
    return true;
  }

  const smooth = t => t * t * (3 - 2 * t);
  const storeys = z => Math.floor(z / FLOOR_Z) * FLOOR_Z;

  function wreckSprites(dynamic, now) {
    wrecks = wrecks.filter(item => now - item.start < WRECK_MS);
    for (const wreck of wrecks) {
      const t = Math.max(0, (now - wreck.start) / WRECK_MS);
      const { area, tallest } = wreck;
      const cx = (area.x0 + area.x1) / 2;
      const cy = (area.y0 + area.y1) / 2;
      if (!inFrame(cx, cy, tallest + 20)) continue;
      // A shudder, then the fall, quicker as it goes; the rubble settles into the ground.
      const fall = Math.min(1, Math.max(0, (t - .1) / .6));
      const left = 1 - fall * fall;
      const shake = t < .14 ? Math.sin(now * .09) * .006 : 0;
      const rubble = t < .45 ? 0 : 2.4 * Math.min(1, (t - .45) / .15) * (1 - smooth(Math.max(0, (t - .72) / .28)));
      for (const piece of wreck.pieces) {
        const high = storeys(piece.high * left);
        const low = storeys(piece.low * left);
        const crown = piece.crown * left * left;
        const standing = high - low > .4;
        if (!standing && rubble <= .05) continue;
        const points = piece.points.map(p => ({ x: p.x + shake, y: p.y }));
        const shape = { ...piece, points, low, high, crown, top: high + crown };
        const paint = () => {
          if (rubble > .05) prism(shrink(piece, .96, points), 0, rubble, RUBBLE, '#4d473e60');
          if (standing) paintPiece(shape);
        };
        dynamic.push(sprite(points, 0, Math.max(rubble, standing ? shape.top : 0) || .1, paint, { convex: false, kind: 'wreck' }));
      }
      // Each puff and chunk sorts on its own spot, so the building hides the ones behind it.
      for (const puff of dust(wreck, t, left, cx, cy)) {
        const item = pointSprite(puff.gx, puff.gy, .02, .02, puff.z, puff.z + 1, () => {
          ctx.globalAlpha = puff.alpha;
          ctx.fillStyle = puff.color;
          if (puff.chunk) ctx.fillRect(puff.x - puff.r, puff.y - puff.r, puff.r * 2, puff.r * 2);
          else {
            ctx.beginPath();
            ctx.arc(puff.x, puff.y, puff.r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }, 'dust');
        item.box = [puff.x - puff.r, puff.y - puff.r, puff.x + puff.r, puff.y + puff.r];
        dynamic.push(item);
      }
    }
  }

  // Dust rolling out from the foot of the building and off its falling top, and a few pieces of debris.
  function dust(wreck, t, left, cx, cy) {
    const s = scale();
    const { area, tallest, lot } = wreck;
    const rx = (area.x1 - area.x0) / 2 + .04;
    const ry = (area.y1 - area.y0) / 2 + .04;
    const reach = Math.max(rx, ry);
    const big = .7 + Math.min(1, tallest / 60);
    const grow = smooth(Math.min(1, t / .8));
    const fade = Math.min(1, t / .08) * (1 - smooth(Math.max(0, (t - .5) / .5)));
    const out = [];
    if (fade > .01) {
      for (let k = 0; k < 12; k++) {
        const n = cityNoise(lot.x * 13 + k, lot.y * 7);
        const angle = k / 12 * Math.PI * 2 + n;
        const d = (.75 + .55 * grow) * (.85 + .3 * n);
        const gx = cx + Math.cos(angle) * rx * d;
        const gy = cy + Math.sin(angle) * ry * d;
        const z = 1 + grow * (2 + 5 * n);
        const at = project(gx, gy, z);
        out.push({ gx, gy, z, x: at.x, y: at.y, r: (4 + 8 * grow * (.7 + .5 * n)) * s * big, alpha: .66 * fade, color: DUST[k % 3] });
      }
      if (left > .02 && left < .995) {
        const z = tallest * left;
        for (let k = 0; k < 4; k++) {
          const n = cityNoise(lot.x + k * 5, lot.y * 3 + k);
          const gx = cx + (n - .5) * rx * .6;
          const gy = cy + (cityNoise(k, lot.x) - .5) * ry * .6;
          const at = project(gx, gy, z + 2 * n);
          out.push({ gx, gy, z, x: at.x, y: at.y, r: (5 + 5 * n) * s * big, alpha: .55 * fade, color: DUST[(k + 1) % 3] });
        }
      }
    }
    // Debris thrown out as the floors give way.
    for (let k = 0; k < 10; k++) {
      const n = cityNoise(lot.y * 11 + k, lot.x * 5 + k);
      const t0 = .12 + .45 * n;
      const age = t - t0;
      if (age <= 0) continue;
      const fall0 = Math.min(1, Math.max(0, (t0 - .1) / .6));
      const z = tallest * (1 - fall0 * fall0) * .8 + 30 * age - 260 * age * age;
      if (z <= 0) continue;
      const angle = k * 2.4 + n * 3;
      const d = reach * .8 + age * (.35 + .4 * n);
      const gx = cx + Math.cos(angle) * d;
      const gy = cy + Math.sin(angle) * d;
      const at = project(gx, gy, z);
      out.push({ gx, gy, z, x: at.x, y: at.y, r: Math.max(.8, (.9 + n) * s), alpha: 1, color: '#5b584e', chunk: true });
    }
    return out;
  }

  // Lots whose real buildings still stand (bought or not), as a key for the cached city.
  function standingKey(state) {
    let key = '|';
    for (const lot of PARCELS) {
      if (LOT_PIECES.get(lot.id).length && siteNeedsClearing(state, lot.id) && !state.rivals?.[lot.id]) key += `${lot.id}|`;
    }
    return key;
  }

  function drawSurface(state, settings) {
    terrain(standingKey(state));
    const dynamic = [];
    const box = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
    const outlined = [];
    for (const lot of PARCELS) {
      if (!inFrame(lot.x + .5, lot.y + .5, 146)) continue;
      if (statusShown(state, lot, settings)) outlined.push(lot);
      const existing = existingOf(state, lot.id);
      if (existing && siteNeedsClearing(state, lot.id)) {
        if (state.rivals?.[lot.id]) {
          const paint = () => existingBuilding(lot, existing);
          const r = RIVAL_SIZE / 2;
          dynamic.push(sprite(box(lot.x + .5 - r, lot.y + .5 - r, lot.x + .5 + r, lot.y + .5 + r), 0, existing.height, paint, { shape: false, box: boxAround(paint) }));
        } else if (settings.selected === lot.id || settings.hover === lot.id) {
          for (const piece of LOT_PIECES.get(lot.id)) dynamic.push(pieceSprite(piece, () => paintPiece(piece, '#f6dd9a')));
        }
      } else if (state.holdings[lot.id]) {
        // The tower and the station entrance beside it sort on their own.
        const property = state.holdings[lot.id];
        if (property.footprint) {
          const b = towerBox(lot, property);
          const paint = () => playerTower(state, lot, settings.selected === lot.id);
          dynamic.push(sprite(box(b.x - .04, b.y - .04, b.x + b.w + .04, b.y + b.d + .04), 0, towerTop(property), paint, { shape: false, box: boxAround(paint) }));
        }
        if (state.stations[lot.id]) {
          const s = STATION_BOX;
          const paint = () => {
            surfaceStation(state, lot);
            return corners(lot.x + s.x0, lot.y + s.y0, s.x1 - s.x0, s.y1 - s.y0, 0).concat(corners(lot.x + s.x0, lot.y + s.y0, s.x1 - s.x0, s.y1 - s.y0, 18));
          };
          dynamic.push(sprite(box(lot.x + s.x0, lot.y + s.y0, lot.x + s.x1, lot.y + s.y1), 0, 18, paint, { shape: false, box: boxAround(paint) }));
        }
      }
    }
    if (wrecks.length) wreckSprites(dynamic, performance.now());
    for (const bridge of state.bridges) {
      const a = LOT[bridge.from];
      const b = LOT[bridge.to];
      const z = bridgeZ(bridge);
      const paint = () => {
        bridgeArt(bridge);
        return [project(a.x + .5, a.y + .5, z), project(b.x + .5, b.y + .5, z + FLOOR_Z + 1)];
      };
      const x0 = Math.min(a.x, b.x) + .5 - BRIDGE_W / 2;
      const y0 = Math.min(a.y, b.y) + .5 - BRIDGE_W / 2;
      dynamic.push(sprite(box(x0, y0, Math.max(a.x, b.x) + .5 + BRIDGE_W / 2, Math.max(a.y, b.y) + .5 + BRIDGE_W / 2), z, z + FLOOR_Z, paint, { shape: false, box: boxAround(paint) }));
    }
    // Lot outlines sit on the ground, so the buildings in front of them hide them. Named lots
    // are outlined in the cached city; the chosen and owned ones sort with the moving things;
    // the land tool's many open lots are simply drawn first.
    for (const lot of outlined) {
      const chosen = lot.id === settings.selected || lot.id === settings.hover;
      if (!chosen && !state.holdings[lot.id] && lot.featured && !(settings.land && !existingOf(state, lot.id))) continue;
      if (!chosen && !state.holdings[lot.id]) parcelStatus(state, lot, settings);
      else {
        const w = lotWindow(lot.x, lot.y);
        dynamic.push(sprite(box(w.x0, w.y0, w.x1, w.y1), 0, 1.6, () => parcelStatus(state, lot, settings), { shape: false }));
      }
    }
    const garageTrips = Object.entries(state.stations).filter(([, station]) => station.parking)
      .flatMap(([id]) => garageDrives(LOT[id]));
    for (const drive of [...CURB_DRIVES, ...garageTrips]) {
      const car = carPose(drive, state.age);
      if (!car || !inFrame(car.x, car.y, 8)) continue;
      const [rx, ry] = car.axis === 'x' ? [.038, .018] : [.018, .038];
      dynamic.push(pointSprite(car.x, car.y, rx, ry, 1.45, 6.2, () => drawCar(car), 'car'));
    }
    for (const person of state.people) {
      const pose = personPose(person);
      if (!pose || pose.depth > .2 || !inFrame(pose.x, pose.y, 140)) continue;
      const edge = person.path[person.edge];
      const bridge = pose.raised && state.bridges.find(item => [item.from, item.to].includes(edge.from) && [item.from, item.to].includes(edge.to));
      const z = bridge ? bridgeZ(bridge) + .4 : 3;
      const walker = pointSprite(pose.x, pose.y, .012, .012, z - 2, z + 7, () => drawPerson(pose, z), 'walker');
      const size = Math.max(.9, 2.6 * scale());
      const foot = project(pose.x, pose.y, z);
      walker.box = [foot.x - size, foot.y - size * 2.7, foot.x + size, foot.y + 1];
      dynamic.push(walker);
    }
    layers = depthOrder(withOccluders(dynamic));
    for (const item of layers) item.paint();

    const zoneLabelSize = frame.width < 650 ? 10 : 13;
    for (const zone of NEIGHBORHOODS) {
      const point = project(...zone.label, 7);
      if (camera.zoom < NEAR) label(zone.name, point, zoneLabelSize, zone.color, true);
    }
    if (HAS_CAPITOL && camera.zoom >= NEAR) label('TEXAS CAPITOL', project(CAP_X, CAP_Y + .9, 2), zoneLabelSize, '#ecd4a7', true);
    if (MAP.lake.length) label(MAP.lakeName || 'LADY BIRD LAKE', project(MAP.lakeLabel[0], MAP.lakeLabel[1], 0), frame.width < 650 ? 8 : 11, '#a7cdd1');
    if (HIGHWAY_LABEL && inFrame(HIGHWAY_LABEL.x, HIGHWAY_LABEL.y, 20)) {
      label(MAP.highwayName || 'I-35', project(HIGHWAY_LABEL.x, HIGHWAY_LABEL.y, HIGHWAY_LABEL.z + 9), frame.width < 650 ? 9 : 12, '#f0b49a', true);
    }
    for (const lot of PARCELS) {
      if (state.holdings[lot.id] || !inFrame(lot.x + .5, lot.y + .5, 80)) continue;
      const active = settings.hover === lot.id || settings.selected === lot.id;
      const existing = existingOf(state, lot.id);
      const purchasable = lot.featured || (settings.land && !existing && scale() > .52);
      if (!purchasable && !active) continue;
      const at = project(lot.x + .5, lot.y + .5, existing ? existing.height + 3 : 2);
      label(active ? `$${landPrice(state, lot.id)}k` : '+', at, active ? 13 : 10, active ? '#f6dd9a' : '#bcccaf', true);
      if (lot.featured) hits.push({ id: lot.id, points: [
        { x: at.x - 6, y: at.y - 6 }, { x: at.x + 6, y: at.y - 6 },
        { x: at.x + 6, y: at.y + 6 }, { x: at.x - 6, y: at.y + 6 },
      ] });
    }
  }

  // Moving things and the player's buildings are drawn over the cached city. Any cached piece
  // (building, tree, deck) that stands in front of one and overlaps it on screen is drawn again
  // on top, in depth order. A car or walker wholly behind a solid tower is skipped.
  let layers = [];
  let stamp = new Uint32Array(0);
  let stampRound = 0;
  function withOccluders(dynamic) {
    if (stamp.length < staticObjects.length) stamp = new Uint32Array(staticObjects.length);
    const shift = cached ? cacheShift() : { k: 1, x: 0, y: 0 };
    const out = [];
    const added = new Map();
    for (const item of dynamic) {
      const [bx0, by0, bx1, by1] = item.box;
      const c = [(bx0 - shift.x) / shift.k, (by0 - shift.y) / shift.k, (bx1 - shift.x) / shift.k, (by1 - shift.y) / shift.k];
      const front = [];
      let hidden = false;
      stampRound = stampRound + 1 >>> 0 || 1;
      for (let gx = Math.floor(c[0] / FINE); gx <= Math.floor(c[2] / FINE) && !hidden; gx++) {
        for (let gy = Math.floor(c[1] / FINE); gy <= Math.floor(c[3] / FINE) && !hidden; gy++) {
          for (const index of staticGrid.get(bucketKey(gx, gy)) ?? []) {
            if (stamp[index] === stampRound) continue;
            stamp[index] = stampRound;
            const other = staticObjects[index];
            const b = other.box;
            if (b[0] > c[2] || b[2] < c[0] || b[1] > c[3] || b[3] < c[1]) continue;
            if (item.piece && other.piece === item.piece) continue;
            if (compare(item, other) >= 0) continue;
            if (item.small && other.convex && inside(other.cover, c[0], c[1]) && inside(other.cover, c[2], c[1]) &&
                inside(other.cover, c[0], c[3]) && inside(other.cover, c[2], c[3])) {
              hidden = true;
              break;
            }
            if (touches(other.hull, c)) front.push(other);
          }
        }
      }
      if (hidden) continue;
      out.push(item);
      for (const other of front) {
        let copy = added.get(other);
        if (!copy) {
          copy = Object.create(other);
          copy.box = [other.box[0] * shift.k + shift.x, other.box[1] * shift.k + shift.y, other.box[2] * shift.k + shift.x, other.box[3] * shift.k + shift.y];
          copy.reach = [Infinity, Infinity, -Infinity, -Infinity];
          copy.kind = 'copy';
          copy.of = other;
          copy.paint = () => uncover(other, copy.reach);
          added.set(other, copy);
          out.push(copy);
        }
        const r = copy.reach;
        if (c[0] < r[0]) r[0] = c[0];
        if (c[1] < r[1]) r[1] = c[1];
        if (c[2] > r[2]) r[2] = c[2];
        if (c[3] > r[3]) r[3] = c[3];
      }
    }
    return out;
  }

  // A cached piece in front of moving things is put back over them by copying its own pixels
  // from the cached city, clipped to its outline and to the part of the screen they cover: one
  // small image copy instead of drawing the building again.
  function uncover(other, reach) {
    const pad = frame.width * MARGIN;
    const padY = frame.height * MARGIN;
    const x0 = Math.max(-pad, other.box[0], reach[0] - 1);
    const y0 = Math.max(-padY, other.box[1], reach[1] - 1);
    const x1 = Math.min(frame.width + pad, other.box[2], reach[2] + 1);
    const y1 = Math.min(frame.height + padY, other.box[3], reach[3] + 1);
    if (x1 <= x0 || y1 <= y0) return;
    const { k, x, y } = cacheShift();
    ctx.save();
    // Work in the cached city's own coordinates, where the outline was measured.
    ctx.transform(k, 0, 0, k, x, y);
    ctx.clip(other.path ??= outlinePath(other));
    ctx.drawImage(terrainCache, (x0 + pad) * cacheRatio, (y0 + padY) * cacheRatio, (x1 - x0) * cacheRatio, (y1 - y0) * cacheRatio,
      x0, y0, x1 - x0, y1 - y0);
    ctx.restore();
  }

  function outlinePath(item) {
    const path = new Path2D();
    for (const outline of silhouette(item)) {
      let area = 0;
      for (let i = 0; i < outline.length; i++) {
        const a = outline[i];
        const b = outline[(i + 1) % outline.length];
        area += a.x * b.y - b.x * a.y;
      }
      // Every outline wound the same way, so overlapping faces add up instead of cancelling.
      const list = area < 0 ? [...outline].reverse() : outline;
      list.forEach((p, i) => (i ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
      path.closePath();
    }
    return path;
  }

  function silhouette(item) {
    if (item.canopy) return [item.canopy];
    if (item.convex !== false || !item.top) return [item.cover];
    const { top, base } = item;
    return [top, base, ...top.map((p, i) => [p, top[(i + 1) % top.length], base[(i + 1) % top.length], base[i]])];
  }

  function touches(outline, [x0, y0, x1, y1]) {
    if (inside(outline, (x0 + x1) / 2, (y0 + y1) / 2) || inside(outline, x0, y0) || inside(outline, x1, y0) ||
        inside(outline, x0, y1) || inside(outline, x1, y1)) return true;
    for (const p of outline) if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) return true;
    return false;
  }

  // A small moving thing (a car, a walker) as a sprite: a footprint of half-size r around a point.
  function pointSprite(x, y, rx, ry, z0, z1, paint, kind) {
    const [u, v] = rotated(x, y);
    const r = Math.max(rx, ry);
    const a = project(x, y, z0);
    const b = project(x, y, z1);
    const s = scale();
    const wide = (rx + ry) * TILE_X * s;
    const deep = (rx + ry) * TILE_Y * s;
    return { u0: u - r, u1: u + r, v0: v - r, v1: v + r, z0, z1, key: (u + v) * 2, paint, small: true, kind,
      box: [a.x - wide, b.y - deep, a.x + wide, a.y + deep] };
  }

  // Screen box of something the player built, measured by drawing it once off screen.
  function boxAround(paint) {
    const saved = ctx;
    ctx = scratch;
    const drawn = paint();
    ctx = saved;
    return bounds(drawn);
  }

  function trackArt(points, z, color, dry = false) {
    const track = points.map(point => project(point.x, point.y, z));
    if (dry) {
      ctx.setLineDash([6, 5]);
      line(track, color, 2);
      ctx.setLineDash([]);
      return;
    }
    const s = scale();
    line(track, '#11232d', Math.max(6, s * 20));
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const length = Math.abs(dx) + Math.abs(dy);
      const offsets = dx ? [0, .11] : [.11, 0];
      const along = (fraction, side) => project(a.x + dx * fraction + offsets[0] * side, a.y + dy * fraction + offsets[1] * side, z);
      line([along(0, -1), along(1, -1)], color, Math.max(1.1, s * 2.5));
      line([along(0, 1), along(1, 1)], color, Math.max(1.1, s * 2.5));
      for (let j = .12; j < length; j += .24) {
        line([along(j / length, -1.32), along(j / length, 1.32)], '#82958bba', Math.max(.65, s * 1.35));
      }
    }
  }

  function stationAtDepth(state, lot, settings, z) {
    const station = state.stations[lot.id];
    const level = station?.levels[settings.depth];
    if (!level) return;
    const { x, y } = coord(lot);
    const platform = level.platform;
    const tint = platform?.line != null ? COLORS[platform.line] : '#b9d2cf';
    slab(x - .43, y - .43, .86, .86, z + 1, '#536b70', '#adc0ad');
    for (const offset of [-.25, -.10, .05, .20]) {
      line([project(x - .43, y + offset, z + 1.2), project(x + .43, y + offset, z + 1.2)], '#9eb9b085', .75);
      line([project(x + offset, y - .43, z + 1.2), project(x + offset, y + .43, z + 1.2)], '#9eb9b085', .75);
    }
    const shaftX = x + .23;
    const shaftY = y - .34;
    if (station.elevator) {
      block(shaftX, shaftY, .18, .19, z + 1, z + 16, ['#a9d2c5', '#4d7887', '#70a49f'], '#d3e5c9');
      line([project(shaftX + .10, shaftY + .19, z + 2), project(shaftX + .10, shaftY + .19, z + 14)], '#bce8db', 1.45);
    }
    const stairX = x - .37;
    const stairY = y - .31;
    const stairWidth = level.escalator ? .31 : .16;
    for (let step = 0; step < 7; step++) {
      const py = stairY + step * .042;
      slab(stairX, py, stairWidth, .043, z + 2 + step * 1.25, step % 2 ? '#afc0af' : '#6e8d8b');
    }
    if (level.escalator) {
      for (const offset of [0, .155, .31]) {
        line([project(stairX + offset, stairY, z + 5), project(stairX + offset, stairY + .28, z + 14)], '#f3d897', 1.7);
      }
    }
    if (platform) {
      const alongX = platform.axis === 'x';
      const length = level.extension ? 1.63 : 1.04;
      const width = level.extension ? .46 : .37;
      const w = alongX ? length : width;
      const d = alongX ? width : length;
      const at = (lengthwise, across, rise) => alongX ?
        project(x + lengthwise, y + across, z + rise) : project(x + across, y + lengthwise, z + rise);
      block(x - w / 2, y - d / 2, w, d, z + 1, z + 4, ['#435b65', '#293d4b', '#344957'], '#a8bdb0');
      for (const offset of [-width * .42, width * .42]) {
        line([at(-length / 2, offset, 4), at(length / 2, offset, 4)], tint, 1.9);
      }
      if (level.extension) {
        for (const end of [-.65, .65]) {
          line([at(end - .11, 0, 7.3), at(end + .11, 0, 7.3)], '#a9c2b8', 2.9);
          line([at(end - .09, 0, 4), at(end - .09, 0, 7.3)], '#98b3ac', 1.2);
          line([at(end + .09, 0, 4), at(end + .09, 0, 7.3)], '#98b3ac', 1.2);
        }
      }
    }
    const at = project(x + .29, y + .28, z + 5);
    label(Object.values(station.levels).filter(item => item.platform?.line != null).length > 1 ? '⇆' : 'M',
      at, Math.max(9, 14 * scale()), tint, true);
  }

  function underground(state, settings) {
    ctx.globalAlpha = .31;
    terrain(standingKey(state));
    ctx.globalAlpha = 1;
    const z = -DEPTH * settings.depth;
    block(0, 0, WIDTH, HEIGHT, z - 24, z - 14, ['#203440', '#192a33', '#223741'], '#354650');
    block(0, 0, WIDTH, HEIGHT, z - 14, z - 8, ['#474947', '#334047', '#3b4b4d'], '#84908a4c');
    block(0, 0, WIDTH, HEIGHT, z - 8, z, ['#23343c', '#35454c', '#2b3e4a'], '#7a938d89');
    ctx.globalAlpha = .17;
    for (const street of ROAD_SEGMENTS) streetSlab(street, .17, z + .10, '#769795');
    ctx.globalAlpha = 1;
    for (let x = 1; x < WIDTH; x++) line([project(x, 0, z), project(x, HEIGHT, z)], '#a5bcb51f');
    for (let y = 1; y < HEIGHT; y++) line([project(0, y, z), project(WIDTH, y, z)], '#a5bcb51f');
    for (const lot of PARCELS) parcelStatus(state, lot, settings);
    for (const route of state.lines) {
      if (route.depth === settings.depth) route.segments.forEach(points => trackArt(points, z + 2, COLORS[route.id]));
      else if (settings.xray) route.segments.forEach(points => trackArt(points, z + 1, COLORS[route.id] + '75', true));
    }
    for (const lot of PARCELS) stationAtDepth(state, lot, settings, z);
    for (const person of state.people) {
      const pose = personPose(person);
      if (pose && Math.abs(pose.depth - settings.depth) < .5) drawPerson(pose, z + 6);
    }
    for (const route of state.lines) {
      if (route.depth !== settings.depth) continue;
      lightRail(trainPose(route), z, COLORS[route.id]);
    }
    if (settings.rail?.length > 1) trackArt(settings.rail, z + 6, settings.railValid ? '#dcf9a3' : '#ffb38c', true);
    if (settings.rail?.length) {
      for (const point of settings.rail) slab(point.x - .1, point.y - .1, .2, .2, z + 6, '#e4d399');
    }
    for (const lot of PARCELS) {
      if (platformKey(lot.id, settings.depth) === settings.railOrigin) {
        slab(lot.x + .07, lot.y + .07, .86, .86, z + 6, null, '#edf9a2', 2);
      }
    }
    for (const zone of NEIGHBORHOODS) {
      const at = project(...zone.label, z + 1);
      if (camera.zoom < NEAR * .88) label(zone.name, at, frame.width < 650 ? 9 : 12, '#839b9d');
    }
  }

  function draw(state, settings) {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(2, devicePixelRatio || 1);
    frame = { width: bounds.width, height: bounds.height, ratio };
    const width = Math.max(1, Math.round(bounds.width * ratio));
    const height = Math.max(1, Math.round(bounds.height * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const haze = ctx.createRadialGradient(width / ratio * .52, height / ratio * .37, 5, width / ratio * .5, height / ratio * .47, Math.max(frame.width, frame.height) * .7);
    haze.addColorStop(0, settings.depth ? '#2d4b55' : '#53685e');
    haze.addColorStop(.57, '#223842');
    haze.addColorStop(1, '#15262e');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, frame.width, frame.height);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    hits = [];
    if (settings.depth) underground(state, settings);
    else drawSurface(state, settings);
    if (settings.keyboard) {
      const point = settings.keyboard;
      slab(point.x + .055, point.y + .055, .89, .89, -settings.depth * DEPTH + 2, null, '#fff5c7', 2);
    }
  }

  function inside(points, x, y) {
    let found = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i];
      const b = points[j];
      if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) found = !found;
    }
    return found;
  }

  // Is a screen point on a real building piece's drawn shape (walls, roof or crown)?
  function onPiece(item, x, y) {
    const [x0, y0, x1, y1] = item.box;
    if (x < x0 || x > x1 || y < y0 || y > y1) return false;
    if (item.convex) return inside(item.hull, x, y);
    const { top, base } = item;
    if (inside(top, x, y) || inside(base, x, y)) return true;
    for (let i = 0; i < top.length; i++) {
      const j = (i + 1) % top.length;
      if (inside([top[i], top[j], base[j], base[i]], x, y)) return true;
    }
    return item.piece.top > item.piece.high && y < Math.max(...top.map(p => p.y)) && inside(item.hull, x, y);
  }

  // What's under a screen point: the player's buildings first, then real buildings front to
  // back, then the block on the ground. Tapping the same spot again steps to the next one back,
  // so a lot hidden behind a tower can still be reached without turning the map.
  let lastTap = null;
  function pick(x, y, depth, options = {}) {
    const point = inverse(x, y, -DEPTH * depth);
    const cell = { x: Math.floor(point.x), y: Math.floor(point.y) };
    const at = cached ? toCache({ x, y }, cacheShift()) : { x, y };
    const ids = [];
    const add = id => {
      if (id && !ids.includes(id)) ids.push(id);
    };
    for (let i = hits.length - 1; i >= 0; i--) if (inside(hits[i].points, x, y)) add(hits[i].id);
    // The player's own towers keep their double tap, so taps on them never step behind.
    const own = ids.length > 0;
    if (!depth) for (let i = staticHits.length - 1; i >= 0; i--) if (onPiece(staticHits[i], at.x, at.y)) add(staticHits[i].piece.id);
    add(depth || !onStreet(point) ? parcelAt(cell.x, cell.y)?.id : undefined);
    let index = 0;
    if (options.cycle && !own) {
      const now = performance.now();
      const list = ids.join('|');
      if (lastTap && lastTap.list === list && lastTap.quarter === camera.quarter && now - lastTap.time < 4000 &&
          Math.hypot(x - lastTap.x, y - lastTap.y) < 12) index = (lastTap.index + 1) % Math.max(1, ids.length);
      lastTap = { x, y, list, index, time: now, quarter: camera.quarter };
    }
    return { cell, id: ids[index], behind: ids.length - 1 - index };
  }

  function zoom(factor, x = frame.width / 2, y = centerY()) {
    const anchor = inverse(x, y, 0);
    // The closest zoom shows a block at the same size however big the map grows.
    camera.zoom = Math.max(.7, Math.min(5 * (WIDTH + HEIGHT) / 45, camera.zoom * factor));
    const here = project(anchor.x, anchor.y);
    camera.panX += x - here.x;
    camera.panY += y - here.y;
  }

  function rotate(direction) {
    const center = inverse(frame.width / 2, centerY(), 0);
    camera.quarter = (camera.quarter + direction + 4) % 4;
    const here = project(center.x, center.y);
    camera.panX += frame.width / 2 - here.x;
    camera.panY += centerY() - here.y;
  }

  function pan(x, y) {
    camera.panX += x;
    camera.panY += y;
  }

  function reset() {
    Object.assign(camera, { zoom: 1, quarter: 0, panX: 0, panY: 0 });
  }

  // Screen direction of true north, in degrees clockwise from up (downtown's grid runs about
  // 17° east of north).
  function north() {
    const a = project(WIDTH / 2, HEIGHT / 2);
    const b = project(WIDTH / 2 - .292, HEIGHT / 2 - .956);
    return Math.atan2(b.x - a.x, a.y - b.y) * 180 / Math.PI;
  }

  // For tests: the sorted cached city, its pick shapes, the last frame's moving layer, the
  // depth rule and the cache's placement.
  const inspect = () => ({ statics: staticObjects, hits: staticHits, layers, compare, shift: cached ? cacheShift() : null });

  return { draw, pick, zoom, rotate, pan, reset, project, inverse, camera, north, inspect, demolish, demolishing: () => wrecks.length > 0 };
}
