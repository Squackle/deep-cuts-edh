// boot.mjs loads the chosen city's map first (globalThis.austinBelowCity); without one, Austin.
const MAP = globalThis.austinBelowCity?.MAP ?? (await import('./map-data.mjs')).MAP;

// The map is a real downtown (OpenStreetMap, built by data/build.py): every column and row is a
// real street, so each grid cell is a real city block, with its real buildings. Austin is the
// first; other cities' maps carry their own block size, market and zones' demand.
export { MAP };
export const WIDTH = MAP.width;
export const HEIGHT = MAP.height;
// First row where the lake begins (the shoreline itself runs through the map's lake polygons).
export const LAKE = MAP.rows.indexOf('Cesar Chavez') + 1;
export const MONTH_SECONDS = 65;

export const NEIGHBORHOODS = MAP.zones;

// The game's named lots sit on real blocks near the places they're named for. place scales the
// block's land value (1 = its part of town's going rate).
const FEATURED_TERMS = {
  'ut-west': { place: .95, demand: [.95, .57, .86] }, 'ut-east': { place: 1.05, demand: [.9, .7, .83] },
  drag: { place: 1.15, demand: [.92, .68, .93] }, 'capitol-west': { place: .95, demand: [.74, .76, .62] },
  'capitol-east': { place: 1.05, demand: [.65, .92, .59] }, medical: { place: 1.05, demand: [.62, .93, .75] },
  'west-sixth': { place: .9, demand: [.83, .61, .85] }, seaholm: { place: .9, demand: [.93, .51, .70] },
  library: { place: 1, demand: [.86, .68, .83] }, warehouse: { place: .95, demand: [.79, .68, .91] },
  republic: { place: 1.05, demand: [.82, .78, .87] }, plaza: { place: 1.15, demand: [.58, .97, .9] },
  congress: { place: 1.2, demand: [.65, .98, .86] }, trinity: { place: 1.05, demand: [.82, .84, .78] },
  rainey: { place: 1, demand: [.94, .55, .88] },
};
const AUSTIN_ZONE_DEMAND = {
  ut: [.91, .60, .83], capitol: [.70, .81, .68], seaholm: [.90, .56, .72],
  warehouse: [.73, .74, .89], congress: [.68, .94, .81], rainey: [.88, .58, .83],
};
const ZONE_DEMAND = Object.fromEntries(MAP.zones.filter(zone => zone.demand).map(zone => [zone.id, zone.demand]));
if (!Object.keys(ZONE_DEMAND).length) Object.assign(ZONE_DEMAND, AUSTIN_ZONE_DEMAND);
const OTHER_DEMAND = [.8, .66, .78];
// Rents, sale prices and build costs against Austin's (1).
export const MARKET = { rent: 1, build: 1, ...MAP.market };

// Money is in $k (1000 = $1M), at today's downtown Austin values.
// One grid cell is a block about 108 m across with its streets; the block itself is about 7,200 m².
export const CELL_M = MAP.cellM ?? 108;
export const BLOCK_M2 = Math.round(7200 * (CELL_M / 108) ** 2);
export const Z_PER_M = MAP.zPerM ?? .41;
// Land, $k per m² of ground: about $1,400 a square foot on Congress, a third of that by campus.
export const LAND_RATE = { congress: 15, warehouse: 12.5, seaholm: 11, rainey: 11, capitol: 8.5, ut: 5.5 };
const OTHER_LAND = 6.5;
// What standing buildings are worth, $k per m² of floor space.
export const BUILDING_RATE = { tower: 4.2, office: 3.8, home: 3.4, hotel: 4, shop: 1.8, civic: 2.2, church: 1.5, campus: 2.6, garage: 1, works: 1.2, crane: 2 };
// Taking a building down: about $150 a m², more for every floor (cranes, shoring, hauling).
export const demolitionCost = (area, floors) => Math.round(60 + area * (.15 + .008 * floors));

export function cityNoise(x, y) {
  const value = Math.sin(x * 73.41 + y * 91.73) * 8501.31;
  return value - Math.floor(value);
}

const featuredAt = new Map(Object.entries(MAP.featured).map(([id, item]) => [`${item.x}:${item.y}`, { id, ...item }]));
const zoneOf = (x, y) => NEIGHBORHOODS.reduce((closest, item) => {
  const d = zone => Math.hypot(zone.label[0] - x - .5, zone.label[1] - y - .5);
  return d(item) < d(closest) ? item : closest;
});

const shoelace = flat => {
  let sum = 0;
  for (let i = 0; i < flat.length; i += 2) {
    const j = (i + 2) % flat.length;
    sum += flat[i] * flat[j + 1] - flat[j] * flat[i + 1];
  }
  return Math.abs(sum) / 2;
};
const centroid = flat => {
  let x = 0;
  let y = 0;
  for (let i = 0; i < flat.length; i += 2) { x += flat[i]; y += flat[i + 1]; }
  return [x / (flat.length / 2), y / (flat.length / 2)];
};

// A block is several parcels with their own owners. Until the map data lists them (cells[].parcels),
// each building, with what stands on top of it, is one parcel; open ground is a surface lot.
export function synthParcels(cell, rate) {
  const kinds = MAP.kinds ?? [];
  const pieces = (cell.b ?? []).map((item, i) => {
    const poly = item.slice(3);
    const z0 = item[1];
    const levels = Math.max(1, Math.round((item[2] - z0) / Z_PER_M / 3.6));
    return { i, kind: kinds[item[0] % 100] ?? 'shop', z0, levels, poly, at: centroid(poly), area: shoelace(poly) * CELL_M * CELL_M };
  });
  // An outline drawn round a podium overstates a tower: above six floors only a tower's plate counts.
  const floorsOf = piece => piece.area * Math.min(piece.levels, 6) + Math.min(piece.area, 1800) * Math.max(0, piece.levels - 6);
  const ground = pieces.filter(piece => !piece.z0).sort((a, b) => b.area - a.area);
  const groups = [];
  for (const piece of ground) {
    const near = groups.length ? groups.reduce((best, group) =>
      Math.hypot(group.at[0] - piece.at[0], group.at[1] - piece.at[1]) < Math.hypot(best.at[0] - piece.at[0], best.at[1] - piece.at[1]) ? group : best) : null;
    // Sheds, kiosks and the small corner buildings go with the nearest bigger parcel once there are six.
    if (near && (piece.area < 180 || groups.length >= 6)) near.pieces.push(piece);
    else groups.push({ pieces: [piece], at: piece.at });
  }
  for (const piece of pieces.filter(item => item.z0)) {
    if (!groups.length) groups.push({ pieces: [], at: piece.at });
    groups.reduce((best, group) => Math.hypot(group.at[0] - piece.at[0], group.at[1] - piece.at[1]) <
      Math.hypot(best.at[0] - piece.at[0], best.at[1] - piece.at[1]) ? group : best).pieces.push(piece);
  }
  const built = groups.map(group => {
    const foot = group.pieces.filter(piece => !piece.z0).reduce((sum, piece) => sum + piece.area, 0);
    const floor = group.pieces.reduce((sum, piece) => sum + floorsOf(piece), 0);
    const value = group.pieces.reduce((sum, piece) => sum + floorsOf(piece) * (BUILDING_RATE[piece.kind] ?? 2), 0);
    const floors = Math.max(...group.pieces.map(piece => piece.z0 ? 0 : piece.levels), 0) +
      group.pieces.filter(piece => piece.z0).reduce((sum, piece) => sum + piece.levels, 0);
    return { foot: Math.min(BLOCK_M2, foot), floor, value, floors, pieces: group.pieces.map(piece => piece.i).sort((a, b) => a - b) };
  });
  const covered = Math.min(BLOCK_M2, built.reduce((sum, item) => sum + item.foot, 0));
  const open = BLOCK_M2 - covered;
  const random = cityNoise(cell.x + 5, cell.y + 11);
  const parcels = [];
  // Wide open ground is its own surface lot (or two); a little is the yards and setbacks of its neighbours.
  const lots = !built.length ? 1 + Math.floor(random * 3) : open > BLOCK_M2 * .35 ? 1 + (open > BLOCK_M2 * .7 ? 1 : 0) : 0;
  const yard = lots ? 0 : open;
  for (const item of built) {
    const a = item.foot + (covered ? yard * item.foot / covered : 0);
    parcels.push({ a, floors: item.floors, bldg: Math.round(item.value), area: Math.round(item.floor), pieces: item.pieces });
  }
  const weights = Array.from({ length: lots }, (_, n) => .6 + cityNoise(cell.x + n * 7, cell.y - n * 3));
  for (const weight of weights) {
    parcels.push({ a: open * weight / weights.reduce((sum, item) => sum + item, 0), floors: 0, bldg: 0, area: 0, pieces: [] });
  }
  // The parcels share the whole block between them.
  const total = parcels.reduce((sum, parcel) => sum + parcel.a, 0) || 1;
  for (const parcel of parcels) parcel.a *= BLOCK_M2 / total;
  return parcels.map(parcel => ({
    a: Math.max(60, Math.round(parcel.a)), land: Math.max(25, Math.round(parcel.a * rate / 5) * 5),
    bldg: Math.round(parcel.bldg / 5) * 5, floors: parcel.floors, area: parcel.area,
    name: parcel.floors >= 20 && parcel.floors === Math.max(...parcels.map(item => item.floors)) ? cell.name : '', pieces: parcel.pieces,
  }));
}

// Floor space of a listed parcel: given, or worked back from its value.
const floorArea = parcel => parcel.area ?? Math.round(parcel.bldg / 3.4);

function makeParcel(cell) {
  const { x, y } = cell;
  const zone = zoneOf(x, y);
  const featured = featuredAt.get(`${x}:${y}`);
  const terms = featured ? FEATURED_TERMS[featured.id] ?? null : null;
  const demand = terms ? terms.demand : (ZONE_DEMAND[zone.id] ?? OTHER_DEMAND)
    .map((value, i) => Math.max(.35, Math.min(.98, value + (cityNoise(x + i, y + 23) - .5) * .18)));
  const rate = (LAND_RATE[zone.id] ?? OTHER_LAND) * (terms ? terms.place : .85 + cityNoise(x, y) * .3);
  const parcels = (cell.parcels?.length ? cell.parcels : synthParcels(cell, rate))
    .map(parcel => ({ ...parcel, floors: parcel.floors ?? 0, bldg: parcel.bldg ?? 0, area: floorArea(parcel) }));
  const existing = cell.existing ? {
    ...cell.existing,
    removal: Math.round(parcels.reduce((sum, parcel) => sum + (parcel.bldg ? demolitionCost(parcel.area, parcel.floors) : 0), 0) / 10) * 10 || cell.existing.removal,
  } : null;
  return {
    id: featured ? featured.id : `lot-${x}-${y}`, x, y, zone: zone.id, existing, demand,
    name: featured ? featured.name : cell.name, block: cell.name, parcels,
    cost: parcels.reduce((sum, parcel) => sum + parcel.land + parcel.bldg, 0),
    buildings: cell.b, parking: cell.p ?? [],
    ...(featured ? { featured: true } : {}),
  };
}

export const PARCELS = MAP.cells.filter(cell => !cell.civic).map(makeParcel);
// Parks, the Capitol grounds and the UT campus: not for sale, drawn with their real buildings.
export const CIVIC = MAP.cells.filter(cell => cell.civic);
export const LOT = Object.fromEntries(PARCELS.map(parcel => [parcel.id, parcel]));
const parcelsAt = new Map(PARCELS.map(parcel => [`${parcel.x}:${parcel.y}`, parcel]));
export const parcelAt = (x, y) => parcelsAt.get(`${x}:${y}`);
export const POINTS = MAP.points;
// Player towers are on the same scale as the real buildings: a storey is 3.7 m, as the map's own
// buildings are drawn (data/build.py), and a footprint's side is its floor plate's, in metres.
export const FLOOR_M = 3.7;
export const FLOOR_Z = FLOOR_M * Z_PER_M;
// FLOORS' rents and build costs are for PLATE m² of floor; a tower's floors scale by its own plate.
export const PLATE = 4000;
// A purchase of power, water or one elevator serves this many floors.
export const SERVICE_FLOORS = 8;
// Tower foundations: permits, digging, the core and the podium, paid when the tower is placed,
// before any floor goes on. months: from placement until floors can start going up (Austin site
// plan review, excavation, foundation). heft scales the building-wide costs (repairs, fines, fixed
// upkeep); scale is a floor's share of PLATE. slots: unit widths across a floor (units.mjs), about
// 3.6 m each along the plate's face.
const tower = (name, side, floors, price, heft, icon, extra = {}) => ({
  name, side, size: side / CELL_M, plate: side * side, scale: side * side / PLATE, floors, price, heft, icon,
  // People on a floor: about 29 for every PLATE m².
  capacity: Math.round(29 * side * side / PLATE * 10) / 10, ...extra,
});
const built = price => Math.round(price * MARKET.build / 50) * 50;
export const FOOTPRINTS = {
  compact: tower('Compact tower', 32, 12, built(12000), .75, 'smallTower', { months: 4, slots: 8 }),
  standard: tower('Standard tower', 36, 25, built(20000), 1, 'tower', { months: 6, slots: 10 }),
  wide: tower('Wide tower', 46, 30, built(32000), 1.35, 'wideTower', { months: 7, slots: 14 }),
  tall: tower('Tall tower', 38, 45, built(55000), 1.1, 'tallTower', { months: 9, slots: 10, stars: 3 }),
  supertall: tower('Supertall tower', 40, 72, built(100000), 1.2, 'supertall', { months: 12, slots: 12, stars: 4 }),
};
// Floors a tower's elevators reach.
export const liftFloors = property => property.lift * SERVICE_FLOORS;
// Monthly rent is in $k for PLATE m² of floor with a content tenant, at the top of today's downtown
// asking rents; price is the build cost of that much floor (shell, skin, core and fit-out). demand
// is the lot's demand column the floor draws on. Condos sell once (sale) and then pay a small
// owners' fee as rent. Parking (garage levels) holds cars instead of tenants.
export const FLOORS = {
  apartments: { name: 'Apartments', price: 17000, rent: 320, demand: 0, color: '#a5c6a0', icon: 'home' },
  offices: { name: 'Offices', price: 19000, rent: 380, demand: 1, color: '#9bbad1', icon: 'briefcase' },
  retail: { name: 'Retail', price: 15000, rent: 290, demand: 2, color: '#e3b384', icon: 'shop' },
  hotel: { name: 'Hotel', price: 21000, rent: 430, demand: 2, color: '#c9a7d6', icon: 'bed' },
  condos: { name: 'Condos', price: 21000, rent: 45, sale: 30000, demand: 0, color: '#b9d6b0', icon: 'condo' },
  affordable: { name: 'Affordable homes', price: 15000, rent: 200, demand: 0, color: '#d6cf98', icon: 'affordable' },
  parking: { name: 'Parking', price: 6500, rent: 0, demand: null, color: '#8c979b', icon: 'parking', spaces: 70 },
};
for (const floor of Object.values(FLOORS)) {
  floor.price = built(floor.price);
  floor.rent = Math.round(floor.rent * MARKET.rent);
  if (floor.sale) floor.sale = Math.round(floor.sale * MARKET.rent / 50) * 50;
}
export const floorPrice = (footprint, type) => Math.round(FLOORS[type].price * FOOTPRINTS[footprint].scale / 50) * 50;
export const COLORS = ['#bcef9d', '#ecaa7d', '#8ccdf5', '#eab1d9', '#e8ce76', '#b6a4f2'];
export const LINE_NAMES = ['Mint', 'Cedar', 'Lake', 'Orchid', 'Gold', 'Violet'];
export const distance = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
export const coord = parcel => ({ x: parcel.x + .5, y: parcel.y + .5 });
