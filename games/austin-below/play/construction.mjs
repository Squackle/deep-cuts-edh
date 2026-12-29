import { FOOTPRINTS, MONTH_SECONDS } from './districts.mjs';
import { floorCost } from './units.mjs';

// Towers go up the way Austin's do: months of permits, digging and foundation, then about two
// floors a month (structure, skin and fit-out together: a 25-storey tower tops out and opens in
// about a year, a 72-storey one in three). Floors open only once they're built.
export const FLOOR_MONTHS = .5;

export function builtFloors(property) {
  if (!property?.footprint) return 0;
  return Math.min(property.floors.length, property.built ?? property.floors.length);
}

export function rising(property) {
  return builtFloors(property) < (property?.floors?.length ?? 0);
}

export const permitMonths = footprint => FOOTPRINTS[footprint]?.months ?? 0;

// Month the next floor tops out, or null when nothing is queued.
export function nextFloorMonth(state, property) {
  if (!rising(property)) return null;
  const start = Math.max(state.month, property.ready ?? 0);
  const left = Math.max(0, FLOOR_MONTHS * MONTH_SECONDS - (property.work ?? 0));
  return start + Math.ceil(left / MONTH_SECONDS);
}

// A repeatable roll from 0 to 1 for this lot and step, so a save replays the same luck.
export function roll(id, step, salt = 0) {
  let hash = 2166136261;
  for (const char of `${id}:${step}:${salt}`) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return ((hash >>> 0) % 10000) / 10000;
}

// About one permit in three slips 1 to 3 months; about one floor in four runs 5 to 20% over budget.
export const DELAY_CHANCE = .3;
export const OVERRUN_CHANCE = .25;

export function tickConstruction(state, seconds) {
  for (const [id, property] of Object.entries(state.holdings)) {
    if (property.reno && !property.reno.open && state.month >= property.reno.ready) property.reno.open = true;
    if (!property.footprint) continue;
    property.built ??= property.floors.length;
    if (property.ready !== undefined && !property.permitted && state.month >= property.ready) {
      property.permitted = true;
      if (roll(id, property.ready, 'permit') < DELAY_CHANCE) {
        const months = 1 + Math.floor(roll(id, property.ready, 'months') * 3);
        property.ready += months;
        state.news?.push({ text: `Permit delay · +${months} mo`, warn: true, id });
      }
    }
    if (!rising(property) || state.month < (property.ready ?? 0)) {
      property.work = 0;
      continue;
    }
    property.work = (property.work ?? 0) + seconds;
    while (rising(property) && property.work >= FLOOR_MONTHS * MONTH_SECONDS) {
      property.work -= FLOOR_MONTHS * MONTH_SECONDS;
      const floor = property.built++;
      if (roll(id, floor, 'overrun') < OVERRUN_CHANCE) {
        const extra = Math.round(floorCost(property.footprint, property.floors[floor]) * (.05 + .15 * roll(id, floor, 'size')) / 10) * 10;
        state.cash -= extra;
        property.basis = (property.basis ?? 0) + extra;
        state.news?.push({ text: `Cost overrun · floor ${floor + 1} · −$${(extra / 1000).toFixed(2)}M`, warn: true, id });
      }
    }
    if (!rising(property)) property.work = 0;
  }
}

// Month a queued floor opens, counting the floors below it.
export function floorOpens(state, property, index) {
  const next = nextFloorMonth(state, property);
  if (next === null || index < builtFloors(property)) return null;
  return Math.ceil(next + (index - builtFloors(property)) * FLOOR_MONTHS - 1e-9);
}
