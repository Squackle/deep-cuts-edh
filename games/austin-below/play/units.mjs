import { FLOORS, FOOTPRINTS, MARKET } from './districts.mjs';

// A floor is an empty shell first. Units of set widths go into it side by side, on either side of
// the central elevator core, so a floor can hold a café next to two flats and a small office.
// Widths are in slots; a footprint's floor has FOOTPRINTS[...].slots of them, half on each side.
export const UNITS = {
  apartments: { sizes: [2, 3, 4], names: ['Studio', 'Flat', 'Big flat'] },
  offices: { sizes: [3, 4, 5], names: ['Small office', 'Office', 'Big office'] },
  retail: { sizes: [2, 3, 4], names: ['Kiosk', 'Shop', 'Big shop'] },
  hotel: { sizes: [2, 4], names: ['Room', 'Suite'] },
  condos: { sizes: [3, 4], names: ['Condo', 'Big condo'] },
  affordable: { sizes: [2, 3], names: ['Studio', 'Flat'] },
};
export const KINDS = Object.keys(UNITS);
export const HOMES = ['apartments', 'condos', 'affordable'];

export function slotsOf(footprint) {
  return FOOTPRINTS[footprint]?.slots ?? 10;
}

// The two wings either side of the core: [first slot, slot after the last].
export function wings(footprint) {
  const slots = slotsOf(footprint);
  const half = Math.floor(slots / 2);
  return [[0, half], [half, slots]];
}

export function newFloor() {
  return { units: [] };
}

export function unitsOn(floor) {
  return floor?.units ?? [];
}

// Every unit in the tower, bottom floor first: { floor, unit, item }.
export function eachUnit(property) {
  const list = [];
  for (const [floor, shell] of (property?.floors ?? []).entries()) {
    for (const [unit, item] of unitsOn(shell).entries()) list.push({ floor, unit, item });
  }
  return list;
}

export function unitAt(property, ref) {
  return property?.floors?.[ref?.floor]?.units?.[ref?.unit] ?? null;
}

// Free runs of slots on a floor, per wing, as [start, end).
export function freeRuns(property, floorIndex) {
  const taken = unitsOn(property.floors[floorIndex]);
  const runs = [];
  for (const [start, end] of wings(property.footprint)) {
    let at = start;
    for (const item of [...taken].filter(u => u.at >= start && u.at < end).sort((a, b) => a.at - b.at)) {
      if (item.at > at) runs.push([at, item.at]);
      at = Math.max(at, item.at + item.w);
    }
    if (at < end) runs.push([at, end]);
  }
  return runs;
}

export function freeSlots(property, floorIndex) {
  return freeRuns(property, floorIndex).reduce((sum, [a, b]) => sum + b - a, 0);
}

// The first place a unit of width w fits, or null.
export function fitAt(property, floorIndex, w) {
  const run = freeRuns(property, floorIndex).find(([a, b]) => b - a >= w);
  return run ? run[0] : null;
}

// Units of one kind that fill what is free on a floor: the middle size first, then smaller ones,
// and a leftover too thin for any unit widens the unit beside it.
export function fillPlan(property, floorIndex, kind, prefer = null) {
  const sizes = UNITS[kind].sizes;
  const main = prefer ?? sizes[Math.floor((sizes.length - 1) / 2)];
  const plan = [];
  for (const [start, end] of freeRuns(property, floorIndex)) {
    let at = start;
    while (end - at >= sizes[0]) {
      const room = end - at;
      const w = room >= main ? main : [...sizes].reverse().find(size => size <= room);
      plan.push({ type: kind, at, w });
      at += w;
    }
    const last = plan.at(-1);
    if (at < end && last && last.at + last.w === at) last.w += end - at;
  }
  return plan;
}

export function placeUnit(property, floorIndex, kind, w, at = fitAt(property, floorIndex, w)) {
  if (at === null) return null;
  const item = { type: kind, at, w, tenant: null };
  property.floors[floorIndex].units.push(item);
  property.floors[floorIndex].units.sort((a, b) => a.at - b.at);
  return { floor: floorIndex, unit: property.floors[floorIndex].units.indexOf(item) };
}

// How much of a full floor a unit is, so floor-sized rents and counts carry over.
export function share(property, item) {
  return item.w / slotsOf(property.footprint);
}

// Floors' worth of units that pass a test: two half-floor shops count as one shop floor.
export function floorsOf(property, test) {
  let sum = 0;
  for (const shell of property?.floors ?? []) for (const item of unitsOn(shell)) sum += test(item) ? share(property, item) : 0;
  return sum;
}

export function kindsOn(floor) {
  return [...new Set(unitsOn(floor).map(item => item.type))];
}

// The use that covers most of a floor, for the city map's tint.
export function mainKind(floor) {
  const widths = {};
  for (const item of unitsOn(floor)) widths[item.type] = (widths[item.type] ?? 0) + item.w;
  return Object.entries(widths).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export const sameRef = (a, b) => a && b && a.floor === b.floor && a.unit === b.unit;

// A bare floor (slab, skin, core and risers) costs the same whatever goes in it; each unit pays its
// share of the rest of a floor's price as fit-out. A floor filled with one kind costs what a
// one-use floor of that kind did.
// SHELL is per PLATE m², like FLOORS' prices: about a third of a finished floor.
export const SHELL = Math.round(5500 * MARKET.build / 50) * 50;
export const shellPrice = footprint => Math.round(SHELL * FOOTPRINTS[footprint].scale / 50) * 50;
export const unitPrice = (footprint, type, w) =>
  Math.max(5, Math.round((FLOORS[type].price - SHELL) * FOOTPRINTS[footprint].scale * w / slotsOf(footprint) / 5) * 5);
export const floorCost = (footprint, floor) =>
  shellPrice(footprint) + unitsOn(floor).reduce((sum, item) => sum + unitPrice(footprint, item.type, item.w), 0);
