import { FLOORS, FOOTPRINTS, LOT, distance, liftFloors } from './districts.mjs';
import { demandAt, market } from './city.mjs';
import { HOMES, eachUnit, floorsOf, share, slotsOf, unitAt } from './units.mjs';
import { builtFloors } from './construction.mjs';

export function liftDelay(property) {
  const served = Math.min(builtFloors(property), property.power, property.water, liftFloors(property));
  return Math.max(1.4, 2.6 + served * .05 - (property.lift - 1) * .27);
}

// What tenants weigh, in this order, each scored 0 to 1 per floor.
export const NEEDS = [
  { id: 'lift', name: 'Elevator wait', icon: 'lift' },
  { id: 'quiet', name: 'Quiet', icon: 'quiet' },
  { id: 'view', name: 'View', icon: 'view' },
  { id: 'amenities', name: 'Shops and customers', icon: 'shop' },
  { id: 'transit', name: 'Transit', icon: 'station' },
];

// rent: multiplier on the floor's base rent. stars: tower rating needed to sign them.
export const TENANTS = {
  students: { kind: 'apartments', name: 'Students', icon: 'students', rent: .8, stars: 1, needs: [.2, .1, .05, .25, .4] },
  singles: { kind: 'apartments', name: 'Young professionals', icon: 'person', rent: 1, stars: 1, needs: [.2, .15, .15, .25, .25] },
  seniors: { kind: 'apartments', name: 'Retirees', icon: 'leaf', rent: .95, stars: 1, needs: [.4, .3, .1, .15, .05] },
  families: { kind: 'apartments', name: 'Families', icon: 'family', rent: 1.05, stars: 2, min: 3, needs: [.2, .35, .1, .25, .1] },
  luxury: { kind: 'apartments', name: 'Luxury homes', icon: 'gem', rent: 1.6, stars: 3, min: 4, needs: [.25, .2, .35, .15, .05] },
  startup: { kind: 'offices', name: 'Startup', icon: 'rocket', rent: .85, stars: 1, needs: [.15, .05, .05, .3, .45] },
  studio: { kind: 'offices', name: 'Design studio', icon: 'pen', rent: 1, stars: 1, needs: [.2, .2, .2, .2, .2] },
  clinic: { kind: 'offices', name: 'Clinic', icon: 'clinic', rent: 1.05, stars: 2, needs: [.35, .2, 0, .15, .3] },
  law: { kind: 'offices', name: 'Law firm', icon: 'law', rent: 1.4, stars: 3, min: 4, needs: [.25, .25, .3, .1, .1] },
  tech: { kind: 'offices', name: 'Tech headquarters', icon: 'chip', rent: 1.7, stars: 4, min: 5, needs: [.25, .1, .2, .2, .25] },
  cafe: { kind: 'retail', name: 'Café', icon: 'cup', rent: .9, stars: 1, needs: [.05, 0, 0, .45, .5] },
  grocer: { kind: 'retail', name: 'Grocer', icon: 'basket', rent: 1, stars: 1, min: 3, needs: [.1, 0, 0, .6, .3] },
  gym: { kind: 'retail', name: 'Gym', icon: 'gym', rent: 1.1, stars: 2, min: 3, needs: [.2, .1, .1, .4, .2] },
  daycare: { kind: 'retail', name: 'Daycare', icon: 'blocks', rent: .95, stars: 2, min: 3, needs: [.2, .4, 0, .3, .1] },
  restaurant: { kind: 'retail', name: 'Restaurant', icon: 'fork', rent: 1.3, stars: 3, min: 4, needs: [.1, .1, .3, .3, .2] },
  // These fill their floor as soon as it opens and stay: owners bought, guests rotate, waitlists are long.
  owners: { kind: 'condos', name: 'Condo owners', icon: 'condo', rent: 1, stars: 1, stays: true, needs: [.25, .25, .25, .15, .1] },
  guests: { kind: 'hotel', name: 'Hotel guests', icon: 'bed', rent: 1, stars: 1, stays: true, needs: [.15, .2, .25, .2, .2] },
  households: { kind: 'affordable', name: 'Income-qualified households', icon: 'affordable', rent: 1, stars: 1, stays: true, needs: [.2, .25, .05, .25, .25] },
};

export const AUTO = { condos: 'owners', hotel: 'guests', affordable: 'households' };

export const TERM = 12;

// Each star asks for everything below it too. Taller footprints unlock with stars.
export const STARS = [
  null,
  { floors: 1, occupancy: 0, mood: 0 },
  { floors: 10, occupancy: .7, mood: .5 },
  { floors: 20, occupancy: .8, mood: .6, retail: true, manager: true },
  { floors: 30, occupancy: .85, mood: .68, transit: true },
  { floors: 45, occupancy: .9, mood: .76, transit: true, condition: 80 },
];

const clamp = value => Math.max(0, Math.min(1, value));

// Tenants for a kind of unit: within the tower's rating, and who fit in a unit that wide.
export function tenantsFor(kind, stars = 5, width = Infinity) {
  return Object.entries(TENANTS).filter(([, type]) => type.kind === kind && type.stars <= Math.max(1, stars) &&
    (type.min ?? 0) <= width).map(([id]) => id);
}

export function transitScore(state, id) {
  let best = .3;
  for (const [stationId, station] of Object.entries(state.stations)) {
    if (!station.lines?.length) continue;
    const d = distance(LOT[stationId], LOT[id]);
    const crowded = station.lines.some(lineId => (state.lines.find(line => line.id === lineId)?.load ?? 0) > .9);
    best = Math.max(best, (d === 0 ? 1 : d <= 2 ? .8 : d <= 4 ? .5 : .3) * (crowded ? .85 : 1));
  }
  if (state.bridges.some(bridge => bridge.from === id || bridge.to === id)) best = Math.min(1, best + .2);
  return best;
}

// Towers you own that riders reach by skybridge or by one of your metro lines.
export function connectedTowers(state, id) {
  const linked = new Set();
  for (const bridge of state.bridges) {
    if (bridge.from === id) linked.add(bridge.to);
    if (bridge.to === id) linked.add(bridge.from);
  }
  const lines = new Set(state.stations[id]?.lines ?? []);
  if (lines.size) {
    for (const [other, station] of Object.entries(state.stations)) {
      if (other !== id && station.lines?.some(line => lines.has(line))) linked.add(other);
    }
  }
  return [...linked].filter(other => state.holdings[other]?.footprint);
}

const touching = (a, b) => a !== b && (a.at + a.w === b.at || b.at + b.w === a.at);
const overlapping = (a, b) => a.at < b.at + b.w && b.at < a.at + a.w;

// Scores for one unit, { floor, unit }. Noise comes from shops beside it and right above or below it.
export function needScores(state, id, ref, transit = transitScore(state, id)) {
  const property = state.holdings[id];
  const i = ref.floor;
  const item = unitAt(property, ref);
  const kind = item.type;
  const ops = property.operations;
  // Seconds a rider waits: the queue over what the elevators carry per second.
  const carried = 8 * property.lift / liftDelay(property);
  const lift = clamp(1 - ((ops.wait ?? 0) / carried - 1) / 6 - i * .005 / property.lift);
  const same = property.floors[i].units;
  const stacked = [...(property.floors[i - 1]?.units ?? []), ...(property.floors[i + 1]?.units ?? [])].filter(other => overlapping(other, item));
  const beside = type => same.filter(other => other.type === type && touching(other, item)).length;
  const shopsBeside = beside('retail');
  const shopsStacked = stacked.filter(other => other.type === 'retail').length;
  const quiet = HOMES.includes(kind) ? clamp(1 - .3 * shopsBeside - .15 * shopsStacked - .12 * (beside('offices') + beside('hotel')) - (i < 2 ? .2 : 0))
    : kind === 'offices' || kind === 'hotel' ? clamp(1 - .2 * shopsBeside - .08 * shopsStacked - (i === 0 ? .1 : 0)) : 1;
  const view = clamp((i + 1) / FOOTPRINTS[property.footprint].floors);
  // Floors' worth of leased units of each kind, counted in one pass per tower.
  const counted = new Map();
  const leasedOf = (type, tower = property) => {
    if (!counted.has(tower)) {
      const counts = {};
      for (const shell of tower.floors) for (const unit of shell.units ?? []) if (unit.tenant) counts[unit.type] = (counts[unit.type] ?? 0) + share(tower, unit);
      counted.set(tower, counts);
    }
    return counted.get(tower)[type] ?? 0;
  };
  const shops = demandAt(state, id, 2);
  const linked = connectedTowers(state, id).map(other => state.holdings[other]);
  const people = ['apartments', 'offices', 'condos', 'affordable', 'hotel'].reduce((sum, type) => sum + leasedOf(type), 0);
  // Shops on the first floor catch people walking past on the street.
  const amenities = kind === 'retail'
    ? clamp(.15 + people * .12 + linked.length * .1 + .35 * shops + (i === 0 ? .15 : 0))
    : clamp(.2 + leasedOf('retail') * .3 + linked.reduce((sum, tower) => sum + leasedOf('retail', tower) * .15, 0) + .3 * shops);
  return [lift, quiet, view, amenities, ops.access ?? transit];
}

export function moodFor(type, scores, condition = 100) {
  const weights = TENANTS[type].needs;
  const total = weights.reduce((sum, weight) => sum + weight, 0) || 1;
  const met = weights.reduce((sum, weight, n) => sum + weight * scores[n], 0) / total;
  return clamp(met * (.55 + .45 * condition / 100));
}

export function starRent(stars) {
  return .9 + .05 * stars;
}

// A unit pays its share of a whole floor's rent, by width.
export function rentFor(state, id, ref, tenant) {
  const property = state.holdings[id];
  const item = unitAt(property, ref);
  const floor = FLOORS[item.type];
  const base = floor.rent * FOOTPRINTS[property.footprint].scale * share(property, item);
  const demand = demandAt(state, id, floor.demand);
  // Homes and offices within two blocks of a running metro station rent for about 8% more.
  const station = transitScore(state, id) >= .75 ? 1.08 : 1;
  return Math.round(base * station * TENANTS[tenant.type].rent * (.55 + .6 * tenant.mood) * (.7 + .4 * demand) *
    starRent(property.operations.stars ?? 1) * market(state, item.type));
}

// Up to three tenants want the unit, and the list changes each month.
export function offers(state, id, ref) {
  const property = state.holdings[id];
  const item = unitAt(property, ref);
  if (!item) return [];
  const types = tenantsFor(item.type, property.operations.stars ?? 1, item.w);
  if (!types.length) return [];
  const scores = needScores(state, id, ref);
  const shift = (state.month + ref.floor + ref.unit) % types.length;
  return [...types.slice(shift), ...types.slice(0, shift)].slice(0, 3).map(type => {
    const tenant = { type, mood: moodFor(type, scores, property.operations.condition) };
    return { ...tenant, rent: rentFor(state, id, ref, tenant) };
  });
}

export function bestOffer(state, id, ref) {
  return offers(state, id, ref).reduce((best, offer) => !best || offer.rent > best.rent ? offer : best, null);
}

export function newTenant(type, mood) {
  return { type, mood, months: 0, low: 0 };
}

export function towerFacts(state, id, transit = transitScore(state, id)) {
  const property = state.holdings[id];
  const ops = property.operations;
  const built = builtFloors(property);
  const units = eachUnit(property).filter(({ floor }) => floor < built).map(({ item }) => item);
  const tenants = units.map(item => item.tenant).filter(Boolean);
  // Bare shell space counts as empty: a tower is as leased as its finished floors are full.
  const leasable = built * slotsOf(property.footprint);
  const leasedWidth = units.reduce((sum, item) => sum + (item.tenant ? item.w : 0), 0);
  return {
    floors: built,
    occupancy: leasable ? leasedWidth / leasable : 0,
    mood: tenants.length ? tenants.reduce((sum, tenant) => sum + tenant.mood, 0) / tenants.length : 0,
    retail: units.some(item => item.type === 'retail' && item.tenant),
    manager: Boolean(ops.manager),
    transit: transit >= .75,
    condition: ops.condition,
    leased: tenants.length,
  };
}

export function starChecks(facts, level) {
  const step = STARS[level];
  if (!step) return [];
  return [
    { id: 'floors', icon: 'cutaway', ok: facts.floors >= step.floors, value: `${facts.floors}/${step.floors}`, name: 'Floors' },
    level === 1 ? { id: 'leased', icon: 'key', ok: facts.leased > 0, value: `${facts.leased}/1`, name: 'Leases' }
      : { id: 'occupancy', icon: 'key', ok: facts.occupancy >= step.occupancy, value: `${Math.round(facts.occupancy * 100)}/${step.occupancy * 100}%`, name: 'Leased' },
    step.mood ? { id: 'mood', icon: 'smile', ok: facts.mood >= step.mood, value: `${Math.round(facts.mood * 100)}/${Math.round(step.mood * 100)}%`, name: 'Happiness' } : null,
    step.retail ? { id: 'retail', icon: 'shop', ok: facts.retail, value: facts.retail ? '1' : '0', name: 'Shop open' } : null,
    step.manager ? { id: 'manager', icon: 'manager', ok: facts.manager, value: facts.manager ? '1' : '0', name: 'Manager' } : null,
    step.transit ? { id: 'transit', icon: 'station', ok: facts.transit, value: facts.transit ? '1' : '0', name: 'Metro within 2 blocks' } : null,
    step.condition ? { id: 'condition', icon: 'wrench', ok: facts.condition >= step.condition, value: `${Math.round(facts.condition)}/${step.condition}%`, name: 'Condition' } : null,
  ].filter(Boolean);
}

export function starsFor(facts, footprint) {
  let stars = 0;
  for (let level = 1; level < STARS.length; level++) {
    if (STARS[level].floors > FOOTPRINTS[footprint].floors) break;
    if (!starChecks(facts, level).every(check => check.ok)) break;
    stars = level;
  }
  return stars;
}

export function bestStars(state) {
  return Object.values(state.holdings).reduce((best, property) => Math.max(best, property.operations?.stars ?? 0), 0);
}

export function maxStars(footprint) {
  return STARS.findLastIndex(step => step && step.floors <= FOOTPRINTS[footprint].floors);
}
