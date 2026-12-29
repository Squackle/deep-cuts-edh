import { FOOTPRINTS, MAP } from './districts.mjs';

// Real downtown streets: each grid line is a real street, and a block-long piece of it exists
// where the real street does (data/build.py checks OpenStreetMap). One cell is one city block.
export const ROAD_WIDTH = .13;
export const SIDEWALK = .095;
export const CURB = .12;
export const LANE = .033;
// A car as city-map draws it (grid units): length along its heading, width across it.
export const CAR = { length: .075, width: .036 };
// A car parked at the kerb keeps its whole body on the asphalt.
export const PARK = ROAD_WIDTH / 2 - CAR.width / 2 - .002;
// Where city-map draws a surface station on its block (block-relative): entrance, canopy, elevator.
export const STATION_BOX = { x0: .33, y0: .41, x1: .89, y1: .88 };
const SIDES = [-1, 1];
const BAY_DEPTHS = [.19, .165, .145];
const BAY_OFFSETS = [-.14, 0, .14];
const DRIVEWAY = -.24;

function key(point) { return `${point.x.toFixed(3)},${point.y.toFixed(3)}`; }
function dist(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }

function link(graph, a, b) {
  for (const [from, to] of [[a, b], [b, a]]) {
    const id = key(from);
    if (!graph.has(id)) graph.set(id, []);
    graph.get(id).push(to);
  }
}

function shortest(graph, start, end) {
  const endKey = key(end);
  const startKey = key(start);
  const points = new Map([[startKey, start]]);
  const from = new Map();
  const costs = new Map([[startKey, 0]]);
  const heap = [[dist(start, end), startKey]];
  const push = item => {
    heap.push(item);
    for (let i = heap.length - 1; i > 0;) {
      const parent = (i - 1) >> 1;
      if (heap[parent][0] <= heap[i][0]) break;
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
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };
  const closed = new Set();
  while (heap.length) {
    const [, active] = pop();
    if (closed.has(active)) continue;
    closed.add(active);
    if (active === endKey) {
      const route = [end];
      for (let step = endKey; from.has(step);) {
        step = from.get(step);
        route.push(points.get(step));
      }
      return route.reverse();
    }
    for (const point of graph.get(active) ?? []) {
      const next = key(point);
      const cost = costs.get(active) + dist(points.get(active), point);
      if (cost >= (costs.get(next) ?? Infinity)) continue;
      costs.set(next, cost);
      points.set(next, point);
      from.set(next, active);
      push([cost + dist(point, end), next]);
    }
  }
  return [];
}

function dedupe(points) {
  return points.filter((point, i) => !i || dist(point, points[i - 1]) > .0001);
}

// Right-hand traffic: the lane offset for driving from a to b.
function offset(a, b) {
  if (a.x !== b.x) return { x: 0, y: Math.sign(b.x - a.x) * LANE };
  return { x: -Math.sign(b.y - a.y) * LANE, y: 0 };
}

// Street centre line to lane line. Turns bend inside the junction box; a U-turn swings across it.
function lanePath(path) {
  const out = [];
  path.forEach((point, i) => {
    const start = i ? offset(path[i - 1], point) : null;
    const end = i + 1 < path.length ? offset(point, path[i + 1]) : null;
    if (start && end && start.x === -end.x && start.y === -end.y) {
      out.push({ x: point.x + start.x, y: point.y + start.y }, { x: point.x + end.x, y: point.y + end.y });
      return;
    }
    const a = start ?? { x: 0, y: 0 };
    const b = end ?? { x: 0, y: 0 };
    const elbow = a.x !== 0 && b.y !== 0 || a.y !== 0 && b.x !== 0;
    out.push({ x: point.x + (elbow ? a.x + b.x : b.x || a.x), y: point.y + (elbow ? a.y + b.y : b.y || a.y) });
  });
  return out;
}

const overlaps = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;

function rect(along, alongRange, acrossRange) {
  const [a0, a1] = [Math.min(...alongRange), Math.max(...alongRange)];
  const [c0, c1] = [Math.min(...acrossRange), Math.max(...acrossRange)];
  return along === 'x' ? { x0: a0, x1: a1, y0: c0, y1: c1 } : { x0: c0, x1: c1, y0: a0, y1: a1 };
}

// Builds the street network of a map. The game uses the real map below; tests can pass a small one.
export function createStreets(map) {
  const streets = map.streets ?? {};
  const cells = map.cells ?? [];
  const cellKey = (x, y) => `${x}:${y}`;
  const civic = new Set(cells.filter(cell => cell.civic).map(cell => cellKey(cell.x, cell.y)));
  const dry = new Set(cells.map(cell => cellKey(cell.x, cell.y)));
  const civicLand = (x, y) => civic.has(cellKey(x, y));
  const dryLand = (x, y) => dry.has(cellKey(x, y));

  const ROAD_SEGMENTS = [];
  // Pedestrian-only walkways (UT malls): people walk them, cars never do.
  const PED_SEGMENTS = [];
  const INTERSECTIONS = [];
  const junctions = new Map();
  const corners = new Map();
  const roadGraph = new Map();
  const footGraph = new Map();
  const segmentAt = new Map();
  const vertical = new Set((streets.v ?? []).map(([x, y]) => cellKey(x, y)));
  const horizontal = new Set((streets.h ?? []).map(([x, y]) => cellKey(x, y)));
  const walkV = new Set((streets.pv ?? []).map(([x, y]) => cellKey(x, y)).filter(id => !vertical.has(id)));
  const walkH = new Set((streets.ph ?? []).map(([x, y]) => cellKey(x, y)).filter(id => !horizontal.has(id)));

  // The part of a block inside its sidewalks: buildings and towers stand here.
  function lotWindow(x, y) {
    const v = id => vertical.has(id) || walkV.has(id);
    const h = id => horizontal.has(id) || walkH.has(id);
    return {
      x0: x + (v(cellKey(x, y)) ? CURB : 0), y0: y + (h(cellKey(x, y)) ? CURB : 0),
      x1: x + 1 - (v(cellKey(x + 1, y)) ? CURB : 0), y1: y + 1 - (h(cellKey(x, y + 1)) ? CURB : 0),
    };
  }

  function junction(x, y) {
    const id = key({ x, y });
    if (!junctions.has(id)) {
      const point = { x, y, legs: {} };
      junctions.set(id, point);
      INTERSECTIONS.push(point);
    }
    return junctions.get(id);
  }

  function addSegment(a, b, axis, cars) {
    const segment = { a, b, axis };
    const horizontalAxis = axis === 'x';
    if (cars) {
      ROAD_SEGMENTS.push(segment);
      segmentAt.set(`${axis}:${a.x}:${a.y}`, segment);
      link(roadGraph, a, b);
      junction(a.x, a.y).legs[horizontalAxis ? 'east' : 'south'] = true;
      junction(b.x, b.y).legs[horizontalAxis ? 'west' : 'north'] = true;
    } else {
      PED_SEGMENTS.push(segment);
    }
    for (const end of [a, b]) corners.set(key(end), end);
    const [along, across] = horizontalAxis ? ['x', 'y'] : ['y', 'x'];
    for (const side of SIDES) {
      link(footGraph, { [along]: a[along] + SIDEWALK, [across]: a[across] + side * SIDEWALK },
        { [along]: b[along] - SIDEWALK, [across]: b[across] + side * SIDEWALK });
    }
  }

  for (const [x, y] of streets.h ?? []) addSegment({ x, y }, { x: x + 1, y }, 'x', true);
  for (const [x, y] of streets.v ?? []) addSegment({ x, y }, { x, y: y + 1 }, 'y', true);
  for (const id of walkH) { const [x, y] = id.split(':').map(Number); addSegment({ x, y }, { x: x + 1, y }, 'x', false); }
  for (const id of walkV) { const [x, y] = id.split(':').map(Number); addSegment({ x, y }, { x, y: y + 1 }, 'y', false); }
  const FOOT_SEGMENTS = [...ROAD_SEGMENTS, ...PED_SEGMENTS];

  // Crosswalks and corners: every street or walkway end links the sidewalks around it.
  for (const { x, y } of corners.values()) {
    for (const o of SIDES) {
      link(footGraph, { x: x + o * SIDEWALK, y: y - SIDEWALK }, { x: x + o * SIDEWALK, y: y + SIDEWALK });
      link(footGraph, { x: x - SIDEWALK, y: y + o * SIDEWALK }, { x: x + SIDEWALK, y: y + o * SIDEWALK });
    }
  }

  // Connected pieces of the road network, so a car only plans trips it can actually drive.
  const component = new Map();
  for (const start of roadGraph.keys()) {
    if (component.has(start)) continue;
    const queue = [start];
    component.set(start, start);
    while (queue.length) {
      for (const next of roadGraph.get(queue.pop())) {
        const id = key(next);
        if (!component.has(id)) { component.set(id, start); queue.push(id); }
      }
    }
  }
  const hubs = INTERSECTIONS.filter(point => Object.keys(point.legs).length > 1);

  function onStreet(point, halfWidth = SIDEWALK + .04) {
    return ROAD_SEGMENTS.some(({ a, b, axis }) => axis === 'x' ?
      point.x >= a.x && point.x <= b.x && Math.abs(point.y - a.y) <= halfWidth :
      point.y >= a.y && point.y <= b.y && Math.abs(point.x - a.x) <= halfWidth);
  }

  // Road segments by the blocks they touch, for quick point tests.
  const nearby = new Map();
  for (const segment of ROAD_SEGMENTS) {
    const reach = ROAD_WIDTH;
    for (let x = Math.floor(segment.a.x - reach); x <= Math.floor(segment.b.x + reach); x++) {
      for (let y = Math.floor(segment.a.y - reach); y <= Math.floor(segment.b.y + reach); y++) {
        const id = cellKey(x, y);
        if (!nearby.has(id)) nearby.set(id, []);
        nearby.get(id).push(segment);
      }
    }
  }

  // On the asphalt with `margin` to spare: on a street or inside a junction box.
  function onRoadway(point, margin = 0) {
    const half = ROAD_WIDTH / 2 - margin;
    return (nearby.get(cellKey(Math.floor(point.x), Math.floor(point.y))) ?? []).some(({ a, b, axis }) => axis === 'x' ?
      point.x >= a.x - half && point.x <= b.x + half && Math.abs(point.y - a.y) <= half :
      point.y >= a.y - half && point.y <= b.y + half && Math.abs(point.x - a.x) <= half);
  }

  function nearestStreet(point, segments = ROAD_SEGMENTS) {
    let best;
    for (const segment of segments) {
      const [along, across] = segment.axis === 'x' ? ['x', 'y'] : ['y', 'x'];
      const side = Math.sign(point[across] - segment.a[across]) || 1;
      const projection = {
        [along]: Math.max(segment.a[along] + SIDEWALK, Math.min(segment.b[along] - SIDEWALK, point[along])),
        [across]: segment.a[across] + side * SIDEWALK,
      };
      const cost = dist(point, projection);
      if (!best || cost < best.cost) best = { segment, side, along, across, projection, cost };
    }
    return best;
  }

  // People walk the main sidewalk network: a cut-off stub of street can't take them anywhere.
  const footRoot = new Map();
  const findRoot = id => {
    while (footRoot.get(id) !== id) { footRoot.set(id, footRoot.get(footRoot.get(id))); id = footRoot.get(id); }
    return id;
  };
  for (const { a, b } of FOOT_SEGMENTS) {
    for (const end of [a, b]) if (!footRoot.has(key(end))) footRoot.set(key(end), key(end));
    footRoot.set(findRoot(key(a)), findRoot(key(b)));
  }
  const footSize = new Map();
  for (const { a } of FOOT_SEGMENTS) footSize.set(findRoot(key(a)), (footSize.get(findRoot(key(a))) ?? 0) + 1);
  const mainRoot = [...footSize].reduce((best, next) => next[1] > best[1] ? next : best, [null, 0])[0];
  const MAIN_FOOT = FOOT_SEGMENTS.filter(({ a }) => findRoot(key(a)) === mainRoot);

  // Nearest street, taking one on the point's own block first so nobody cuts through a neighbour.
  function frontage(point, segments) {
    const cx = Math.floor(point.x);
    const cy = Math.floor(point.y);
    const own = segments.filter(({ a, axis }) => axis === 'x' ? a.x === cx && (a.y === cy || a.y === cy + 1) :
      a.y === cy && (a.x === cx || a.x === cx + 1));
    return nearestStreet(point, own.length ? own : segments);
  }

  function approach(point, segments = FOOT_SEGMENTS) {
    const near = frontage(point, segments);
    if (!near) return null;
    const { segment, side, along, across, projection } = near;
    const corner = [segment.a, segment.b].map((end, i) => ({
      [along]: end[along] + (i ? -SIDEWALK : SIDEWALK),
      [across]: projection[across],
    })).reduce((best, next) => dist(next, projection) < dist(best, projection) ? next : best);
    const start = { ...point, [across]: Math.floor(point[across]) + (side > 0 ? .2 : .8) };
    return { segment, corner, path: [start, { ...start, [along]: projection[along] }, projection, corner] };
  }

  const walks = new Map();
  function walkPath(a, b) {
    const id = `${key(a)}:${key(b)}`;
    if (!walks.has(id)) {
      if (walks.size >= 900) walks.clear();
      let first = approach(a);
      let last = approach(b);
      if (first && last && findRoot(key(first.segment.a)) !== findRoot(key(last.segment.a))) {
        first = approach(a, MAIN_FOOT);
        last = approach(b, MAIN_FOOT);
      }
      const interior = first && last ? shortest(footGraph, first.corner, last.corner) : [];
      walks.set(id, first && last && interior.length ? dedupe([...first.path, ...interior, ...last.path.reverse()]) : [a, b]);
    }
    return walks.get(id);
  }

  const tripsFrom = point => {
    const group = component.get(key(point));
    return hubs.filter(hub => component.get(key(hub)) === group && dist(hub, point) > 6 && dist(hub, point) < 23);
  };
  const drivableMemo = new Map();
  const drivable = segment => {
    if (!drivableMemo.has(segment)) drivableMemo.set(segment, tripsFrom(segment.a).length > 0 && tripsFrom(segment.b).length > 0);
    return drivableMemo.get(segment);
  };

  function makeDrive(segment, parkAt, side, index, driveway = null, hidden = false) {
    const [along, across] = segment.axis === 'x' ? ['x', 'y'] : ['y', 'x'];
    // Right-hand traffic: positive along x, negative along y. Take the lane beside the bay.
    const direct = segment.axis === 'x' ? side > 0 : side < 0;
    const entrance = direct ? segment.a : segment.b;
    const exit = direct ? segment.b : segment.a;
    const remote = tripsFrom(entrance);
    const origin = remote[(index * 29 + 8) % remote.length];
    const destination = remote[(index * 43 + 19) % remote.length];
    if (!origin || !destination) return null;
    const inbound = shortest(roadGraph, origin, entrance);
    const outbound = shortest(roadGraph, exit, destination);
    const lane = { [along]: parkAt[along], [across]: segment.a[across] + side * LANE };
    const merge = driveway ? { ...lane, [along]: driveway[along] } : lane;
    const enterBay = driveway ? [merge, driveway, { ...driveway, [across]: parkAt[across] }, parkAt] : [lane, parkAt];
    const reach = lanePath([...inbound, exit]).slice(0, -1);
    const leave = lanePath([entrance, ...outbound]).slice(1);
    return { inbound: dedupe([...reach, ...enterBay]), outbound: dedupe([...enterBay].reverse().concat(leave)),
      index, parked: parkAt, heading: segment.axis, bay: Boolean(driveway), ...(hidden ? { hidden } : {}) };
  }

  // Cars parked at the kerb mid-block, never on a bridge (the kerb side has to be a dry block).
  const CURB_DRIVES = ROAD_SEGMENTS.filter((segment, index) => index % 11 === 4)
    .map((segment, index) => {
      const side = index % 2 ? 1 : -1;
      const [along, across] = segment.axis === 'x' ? ['x', 'y'] : ['y', 'x'];
      const kerb = segment.axis === 'x' ? [segment.a.x, segment.a.y - (side > 0 ? 0 : 1)] :
        [segment.a.x - (side > 0 ? 0 : 1), segment.a.y];
      if (!dryLand(...kerb)) return null;
      const at = { [along]: (segment.a[along] + segment.b[along]) / 2, [across]: segment.a[across] + side * PARK };
      return makeDrive(segment, at, side, index);
    }).filter(Boolean);

  // What stands on a station block: the station itself and the player's tower (state optional).
  function keepOut(parcel, state) {
    const box = (x0, y0, x1, y1) => ({ x0: parcel.x + x0, y0: parcel.y + y0, x1: parcel.x + x1, y1: parcel.y + y1 });
    const rects = [];
    if (!state || state.stations?.[parcel.id]) rects.push(box(STATION_BOX.x0, STATION_BOX.y0, STATION_BOX.x1, STATION_BOX.y1));
    const size = FOOTPRINTS[state?.holdings?.[parcel.id]?.footprint]?.size;
    if (size) rects.push(box((1 - size) / 2, (1 - size) / 2, (1 + size) / 2, (1 + size) / 2));
    return rects;
  }

  // Surface bays on the block's own street front, clear of the station and the tower. With no room
  // left, cars use a garage ramp at the kerb and are hidden while parked.
  function parkingBays(parcel, state) {
    const { x, y } = parcel;
    const edges = [
      { axis: 'x', at: [x, y], side: 1 }, { axis: 'x', at: [x, y + 1], side: -1 },
      { axis: 'y', at: [x, y], side: 1 }, { axis: 'y', at: [x + 1, y], side: -1 },
    ].map(edge => ({ ...edge, segment: segmentAt.get(`${edge.axis}:${edge.at[0]}:${edge.at[1]}`) }))
      .filter(edge => edge.segment)
      // A street joined to the rest of downtown first: a cut-off stub can't bring cars in.
      .sort((a, b) => Number(drivable(b.segment)) - Number(drivable(a.segment)));
    if (!edges.length) return { segment: null, side: 0, along: 'x', across: 'y', bays: [], driveway: null };
    const blocked = keepOut(parcel, state);
    const half = CAR.width / 2 + .004;
    for (const { segment, side, axis } of edges) {
      const [along, across] = axis === 'x' ? ['x', 'y'] : ['y', 'x'];
      const line = segment.a[across];
      const mid = parcel[along] + .5;
      const driveway = { [along]: mid + DRIVEWAY, [across]: line + side * SIDEWALK };
      for (const depth of BAY_DEPTHS) {
        const bayAt = line + side * depth;
        const swept = [
          rect(along, [mid + DRIVEWAY - half, mid + BAY_OFFSETS[2] + CAR.length / 2 + .004], [bayAt - half, bayAt + half]),
          rect(along, [mid + DRIVEWAY - half, mid + DRIVEWAY + half], [driveway[across], bayAt]),
        ];
        if (swept.some(area => blocked.some(other => overlaps(area, other)))) continue;
        const bays = BAY_OFFSETS.map(o => ({ [along]: mid + o, [across]: bayAt }));
        return { segment, side, along, across, bays, driveway };
      }
    }
    const { segment, side, axis } = edges[0];
    const [along, across] = axis === 'x' ? ['x', 'y'] : ['y', 'x'];
    const ramp = { [along]: parcel[along] + .5 + DRIVEWAY, [across]: segment.a[across] + side * SIDEWALK };
    return { segment, side, along, across, bays: [], driveway: null, ramp };
  }

  const garages = new Map();
  function garageDrives(parcel, state) {
    const id = `${parcel.id}|${state ? `${Boolean(state.stations?.[parcel.id])}${state.holdings?.[parcel.id]?.footprint ?? ''}` : ''}`;
    if (!garages.has(id)) {
      if (garages.size >= 200) garages.clear();
      const { segment, side, bays, driveway, ramp } = parkingBays(parcel, state);
      const base = ROAD_SEGMENTS.length + parcel.x * 5 + parcel.y * 8;
      const drives = !segment ? [] : ramp ?
        [0, 1, 2].map(i => makeDrive(segment, ramp, side, base + i, null, true)) :
        bays.map((bay, i) => makeDrive(segment, bay, side, base + i, driveway));
      garages.set(id, drives.filter(Boolean));
    }
    return garages.get(id);
  }

  const HIGHWAY_DRIVES = highwayDrives(map.highway);

  return { ROAD_SEGMENTS, PED_SEGMENTS, INTERSECTIONS, CURB_DRIVES, HIGHWAY_DRIVES, civicLand, dryLand, lotWindow,
    onStreet, onRoadway, nearestStreet, walkPath, parkingBays, garageDrives, keepOut };
}

// I-35 main lanes on the deck: cars loop along each carriageway (right-hand side), in stop-and-go.
const HIGHWAY_SPEED = .3;
const HIGHWAY_WAVE = .1;
const HIGHWAY_GAP = .36;
function highwayDrives(roads = []) {
  const drives = [];
  for (const road of roads ?? []) {
    const flat = road?.pts ?? [];
    const points = [];
    for (let i = 0; i + 1 < flat.length; i += 2) {
      const point = { x: flat[i], y: flat[i + 1] };
      if (!points.length || dist(point, points.at(-1)) > 1e-6) points.push(point);
    }
    if (points.length < 2) continue;
    const width = road.w ?? .3;
    const perSide = Math.max(1, Math.min(3, Math.round((road.lanes ?? 4) / 2)));
    for (const forward of [true, false]) {
      const line = forward ? points : [...points].reverse();
      for (let lane = 0; lane < perSide; lane++) {
        // Lane centres across the right-hand half of the deck.
        const shift = width / 2 * (lane + .5) / perSide;
        const path = offsetLine(line, shift);
        const length = path.reduce((sum, p, i) => sum + (i ? Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y) : 0), 0);
        const count = Math.min(14, Math.floor(length / HIGHWAY_GAP));
        for (let car = 0; car < count && drives.length < 120; car++) {
          drives.push({ path, length, z: road.z ?? 0, start: car * length / count, index: 500 + drives.length, highway: true });
        }
      }
    }
  }
  return drives;
}

// The polyline moved `shift` to its right (y points south, so right of east is south).
function offsetLine(points, shift) {
  const normal = (a, b) => {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: -(b.y - a.y) / length, y: (b.x - a.x) / length };
  };
  return points.map((point, i) => {
    const before = i ? normal(points[i - 1], point) : null;
    const after = i + 1 < points.length ? normal(point, points[i + 1]) : null;
    const n = before && after ? { x: before.x + after.x, y: before.y + after.y } : before ?? after;
    const length = Math.hypot(n.x, n.y) || 1;
    const unit = { x: n.x / length, y: n.y / length };
    const miter = shift / Math.max(.5, unit.x * (before ?? after).x + unit.y * (before ?? after).y);
    return { x: point.x + unit.x * miter, y: point.y + unit.y * miter };
  });
}

// Where a highway car is at `age` seconds: { x, y, z, axis, dx, dy, angle, index, highway }.
export function highwayPose(drive, age) {
  const omega = HIGHWAY_SPEED / HIGHWAY_WAVE;
  // A stop-and-go wave that rolls backwards through traffic (speed never drops below zero).
  const travelled = drive.start + HIGHWAY_SPEED * age + HIGHWAY_WAVE * Math.sin(omega * age - drive.start * 2.2);
  let remaining = ((travelled % drive.length) + drive.length) % drive.length;
  const { path } = drive;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (remaining <= length || i === path.length - 1) {
      const t = length ? Math.min(1, remaining / length) : 0;
      const dx = length ? (b.x - a.x) / length : 1;
      const dy = length ? (b.y - a.y) / length : 0;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: drive.z, axis: Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y',
        dx, dy, angle: Math.atan2(dy, dx), index: drive.index, parked: false, highway: true };
    }
    remaining -= length;
  }
  return null;
}

function measure(path) { return path.reduce((sum, point, i) => sum + (i ? dist(path[i - 1], point) : 0), 0); }

function alongDrive(path, remaining) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const length = dist(a, b);
    if (remaining <= length) return {
      x: a.x + (b.x - a.x) * remaining / length, y: a.y + (b.y - a.y) * remaining / length,
      axis: Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? 'x' : 'y', parked: false,
    };
    remaining -= length;
  }
  return null;
}

// Where a street car is at `age` seconds, or null while it is off the map or parked in a garage.
export function carPose(drive, age) {
  const speed = drive.bay ? .89 : 1.15;
  const inbound = measure(drive.inbound) / speed;
  const outbound = measure(drive.outbound) / speed;
  const stay = drive.bay || drive.hidden ? 12 : 8;
  const time = (age + drive.index * .89) % (inbound + stay + outbound + 2 + drive.index % 4);
  if (drive.hidden && time >= inbound && time < inbound + stay) return null;
  const result = time < inbound ? alongDrive(drive.inbound, time * speed) :
    time < inbound + stay ? { ...drive.parked, axis: drive.heading, parked: true } :
      alongDrive(drive.outbound, (time - inbound - stay) * speed);
  return result && { ...result, index: drive.index };
}

const STREETS = createStreets(MAP);
export const { ROAD_SEGMENTS, PED_SEGMENTS, INTERSECTIONS, CURB_DRIVES, HIGHWAY_DRIVES, civicLand, dryLand, lotWindow,
  onStreet, onRoadway, nearestStreet, walkPath, parkingBays, garageDrives, keepOut } = STREETS;
