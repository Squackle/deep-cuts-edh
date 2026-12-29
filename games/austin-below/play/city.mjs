import { BUILDING_RATE, FLOORS, FLOOR_Z, FOOTPRINTS, LOT, MAP, PARCELS, demolitionCost, distance } from './districts.mjs';
import { floorsOf } from './units.mjs';

// The city around your towers: land that gets dearer, markets that rise and
// fall, rival developers, and the Capitol view corridor's height cap.
export const RIVAL_EVERY = 4;
export const MAX_RIVALS = 8;
export const CORRIDOR_FLOORS = 25;
// Affordable homes earn extra floors, one for each, up to this many (Austin's density bonus).
export const BONUS_FLOORS = 8;
// Or a fee (about $12 a square foot of the extra floor space) buys this many floors more, up to BONUS_FEES times.
export const BONUS_FEE_FLOORS = 3;
export const BONUS_FEES = 4;
export const BONUS_FEE = .13;
const CYCLE = 96;
const PHASE = [0, 32, 64];

// A rival tower's floor plate, m².
const RIVAL_PLATE = 1200;
const near = (a, b) => distance(LOT[a], LOT[b]) <= 2;

// Congress Avenue south of the Capitol keeps the view open: towers on its blocks stop at 25 floors.
// Only maps with a view corridor have the rule.
export function inViewCorridor(id) {
  const lot = LOT[id];
  return Boolean(lot && MAP.corridor && Math.abs(lot.x + .5 - MAP.corridor.x) <= 1 && lot.y >= MAP.corridor.from);
}

export function existingOf(state, id) {
  // A block you cleared and sold stays clear.
  return state.rivals?.[id] ?? (state.razed?.[id] ? null : LOT[id]?.existing) ?? null;
}

export function rivalsNear(state, id) {
  return Object.keys(state.rivals ?? {}).filter(other => other !== id && near(other, id)).length;
}

// Each lot's demand column after rival towers nearby take their share.
export function demandAt(state, id, column) {
  return LOT[id].demand[column] * (1 - Math.min(.12, .04 * rivalsNear(state, id)));
}

// Austin rents have grown about 2.5% a year over the long run, while a fixed-rate loan stays put.
export const RENT_GROWTH = .025;
export const rentTrend = state => (1 + RENT_GROWTH) ** (Math.max(0, (state.month ?? 1) - 1) / 12);

// Rent for each kind of floor moves on an 8-year cycle, out of step with the others, around a slow rise.
export function market(state, floor) {
  const column = FLOORS[floor]?.demand;
  if (column === null || column === undefined) return 1;
  return (1 + .12 * Math.sin(2 * Math.PI * (state.month + PHASE[column]) / CYCLE)) * rentTrend(state);
}

export function marketTrend(state, column) {
  return Math.cos(2 * Math.PI * (state.month + PHASE[column]) / CYCLE) >= 0 ? 1 : -1;
}

// A 10-year interest cycle adds or takes away up to 0.2% a month.
export function rateCycle(state) {
  return .002 * Math.sin(2 * Math.PI * state.month / 120);
}

// A block's parcels: its owners' own, or, once a rival has assembled it, one parcel with their tower.
export function parcelsOf(state, id) {
  const rival = state.rivals?.[id];
  const lot = LOT[id];
  if (!rival) return state.razed?.[id] ? lot.parcels.map(parcel => ({ ...parcel, bldg: 0, floors: 0, area: 0 })) : lot.parcels;
  const land = lot.parcels.reduce((sum, parcel) => sum + parcel.land, 0);
  const a = lot.parcels.reduce((sum, parcel) => sum + parcel.a, 0);
  // A rival's tower is worth more as it goes up: three years from their purchase to topping out.
  const built = Math.min(1, Math.max(0, (state.month - (rival.since ?? -99)) / 36));
  const area = rivalFloors(rival) * (rival.plate ?? RIVAL_PLATE);
  return [{ a, land, bldg: Math.round(area * BUILDING_RATE.tower * built / 5) * 5, floors: 0, area, name: '', pieces: [], rival: true }];
}

// A rival's floors: given, or (older saves) worked back from its height on the map.
export const rivalFloors = rival => rival.floors ?? Math.max(1, Math.round(rival.height / FLOOR_Z));

// Which of a block's parcels you hold: all of them once the block is yours.
export function ownedParcels(state, id) {
  if (state.holdings[id]) return parcelsOf(state, id).map((_, i) => i);
  return state.assembly?.[id]?.owned ?? [];
}

// Land values swing on their own slow cycle, out of step with rents.
export function landCycle(state) {
  return 1 + .08 * Math.sin(2 * Math.PI * (state.month + 16) / CYCLE);
}

// What one parcel's owner asks: its land and buildings at today's value, plus what's around it.
// Towers and stations nearby lift land; the market cycle moves it; the view corridor's height cap
// holds it down; a tall building's owner wants a premium to give it up (a supertall's, several times
// its worth); a rival wants 30% more;
// and every parcel you already hold on the block makes the holdouts ask more.
export function parcelPrice(state, id, i) {
  return ask(state, id, parcelsOf(state, id)[i], 1 + Math.min(.6, .12 * ownedParcels(state, id).length));
}

function ask(state, id, parcel, holdout) {
  if (!parcel) return 0;
  const towers = Object.entries(state.holdings).filter(([other, property]) => property.footprint && other !== id && near(other, id)).length;
  const stations = Object.entries(state.stations).some(([other, station]) => station.lines?.length && near(other, id));
  const lift = 1 + .08 * Math.min(4, towers) + .05 * rivalsNear(state, id) + (stations ? .2 : 0) + Math.min(.3, .004 * state.month);
  const land = parcel.land * lift * landCycle(state) * (inViewCorridor(id) ? .85 : 1);
  const over = Math.max(0, parcel.floors - 30);
  const trophy = 1 + .025 * over + .0003 * over * over;
  return Math.round((land + parcel.bldg * trophy) * holdout * (parcel.rival ? 1.3 : 1) / 10) * 10;
}

// The block's price: what you still have to buy of it.
export function landPrice(state, id) {
  const owned = new Set(ownedParcels(state, id));
  return parcelsOf(state, id).reduce((sum, _, i) => sum + (owned.has(i) ? 0 : parcelPrice(state, id, i)), 0);
}

// What a whole block would fetch from a buyer today: every parcel at its owner's price, buildings
// still standing included, with no holdouts to pay off.
export function landValue(state, id) {
  const cleared = state.holdings[id]?.cleared;
  return parcelsOf(state, id).reduce((sum, parcel) => sum + ask(state, id, cleared ? { ...parcel, bldg: 0, floors: 0 } : parcel, 1), 0);
}

// Taking down whatever stands on the block.
export function removalCost(state, id) {
  const rival = state.rivals?.[id];
  if (rival) return demolitionCost(rivalFloors(rival) * (rival.plate ?? RIVAL_PLATE), rivalFloors(rival));
  if (state.razed?.[id]) return 0;
  return LOT[id]?.existing?.removal ?? 0;
}

// What your holdings are on the books for: land at what you paid, buildings at what they cost
// (basis), and what you've paid so far for parcels on blocks you're still assembling.
export function bookValue(state) {
  return Object.values(state.holdings).reduce((sum, property) => sum + (property.basis ?? 0), 0) +
    Object.values(state.assembly ?? {}).reduce((sum, item) => sum + (item.paid ?? 0), 0);
}

export function heightLimit(state, id) {
  const property = state.holdings[id];
  // Austin's downtown density bonus: floors' worth of affordable homes, or a fee for each few floors more.
  const bonus = Math.min(BONUS_FLOORS, Math.floor(floorsOf(property, item => item.type === 'affordable') + 1e-6)) + (property.bonus ?? 0) * BONUS_FEE_FLOORS;
  const limit = FOOTPRINTS[property.footprint].floors + bonus;
  return inViewCorridor(id) ? Math.min(CORRIDOR_FLOORS, limit) : limit;
}

// Every few months a rival developer takes the most valuable free lot near your towers.
export function rivalMonth(state, news) {
  state.rivals ??= {};
  const mode = state.mode ?? {};
  if (mode.rivals === 'off') return;
  const every = mode.rivals === 'many' ? 2 : RIVAL_EVERY;
  const most = mode.rivals === 'many' ? 14 : MAX_RIVALS;
  if (state.month % every || Object.values(state.rivals).filter(item => !item.sold).length >= most) return;
  const mine = Object.keys(state.holdings).filter(id => state.holdings[id].footprint);
  if (!mine.length) return;
  // Rivals build on empty land or replace low-rise blocks, as Austin's developers do.
  const free = PARCELS.filter(lot => !state.holdings[lot.id] && !state.assembly?.[lot.id] && (!lot.existing || lot.existing.floors <= 4) && !state.rivals[lot.id] &&
    !inViewCorridor(lot.id) && mine.some(id => distance(lot, LOT[id]) <= 3));
  if (!free.length) return;
  const pick = free.reduce((best, lot) => landPrice(state, lot.id) > landPrice(state, best.id) ? lot : best);
  // 15 to 38 floors, drawn at the real storey height.
  const floors = 15 + ((state.month * 7 + pick.x * 3 + pick.y) % 24);
  const height = Math.round(floors * FLOOR_Z + 2);
  state.rivals[pick.id] = { kind: (pick.x + pick.y) % 4, height, floors, occupants: Math.round(floors * 2.4),
    removal: demolitionCost(floors * RIVAL_PLATE, floors), rival: true, since: state.month };
  news.push({ text: `A rival developer took ${pick.name}`, warn: true, id: pick.id });
}
