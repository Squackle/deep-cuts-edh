import { FLOORS, FOOTPRINTS, MONTH_SECONDS, liftFloors } from './districts.mjs';
import { demandAt, market } from './city.mjs';
import { builtFloors } from './construction.mjs';
import { AUTO, TENANTS, TERM, bestOffer, liftDelay, moodFor, needScores, newTenant, offers, rentFor, starsFor, towerFacts, transitScore } from './tenants.mjs';
import { eachUnit, share, unitAt, unitPrice } from './units.mjs';

// Money in $k: a management firm's setup fee and monthly fee, and a month's repair budgets.
export const MANAGER = { hire: 500, wage: 90, budgets: [0, 400, 800], leaseDelay: 3 };
// Units a first tower needs leased (with a manager turning a profit) before a second may go up.
export const PORTFOLIO_LEASES = 8;
export const REPAIR = 180;
// Property tax: about 1% of the book value a year (Texas has no income tax and leans on this one).
export const TAX = .0008;
// Floors of each kind a downtown tower signs in a month at full demand. Apartments lease up
// about two floors (25 to 30 homes) a month, so a 25-storey tower fills in a year or so; offices
// take years to fill; condos sell over months; affordable homes have waitlists.
export const LEASE_UP = { apartments: 2, offices: .8, retail: .7, hotel: 1.2, condos: 1, affordable: 4 };
export const DAY = MONTH_SECONDS / 2;

export function newOperations() {
  return { manager: null, condition: 100, queue: 0, wait: 0, visitors: 0, elevator: 0, clock: 0, stars: 0, fails: 0 };
}

export function newProgress() {
  return { lead: null, portfolio: false, metro: false };
}

// Hour of the day, 0 to 24. A game month holds two days; play starts at 6:00.
export function hourOf(state) {
  return ((state.age / DAY) * 24 + 6) % 24;
}

export function rushOf(hour) {
  if ((hour >= 7 && hour < 9.5) || (hour >= 16.5 && hour < 19)) return 1.6;
  if (hour >= 11.5 && hour < 13.5) return 1.1;
  if (hour >= 22 || hour < 6) return .15;
  return .6;
}

export function servicedFloors(property) {
  return Math.min(builtFloors(property), property.power, property.water, liftFloors(property));
}

// Signed units on floors that have power, water and an elevator.
export function leaseCount(property) {
  const served = servicedFloors(property);
  return eachUnit(property).filter(({ floor, item }) => floor < served && item.tenant).length;
}

export const MAX_GARAGE = 3;

export function garageSpaces(property) {
  return Math.round((property.garage ?? 0) * FLOORS.parking.spaces * FOOTPRINTS[property.footprint].scale);
}

// A month's running costs: building services for the lobby and each finished floor's area,
// property tax on the book value (land and building) and the manager's fee.
export function towerCosts(property) {
  const type = FOOTPRINTS[property.footprint];
  // A renovated low-rise has its own upkeep, by floor area.
  const reno = property.reno ? Math.round(property.reno.area * RENO.upkeep) : 0;
  return (type ? Math.round(60 * type.heft + builtFloors(property) * 20 * type.scale) : 10 + reno) +
    towerTax(property) + (property.operations?.manager ? MANAGER.wage : 0);
}

// A month's property tax on the book value, land and building.
export function towerTax(property) {
  return Math.round((property.basis ?? 0) * TAX);
}

// Floors' worth of a kind of unit that are open, empty and waiting for a tenant or buyer. Condos still
// being built count too: buyers sign presale contracts off the plans.
function vacancies(property, kind) {
  const served = servicedFloors(property);
  const built = builtFloors(property);
  return eachUnit(property).reduce((sum, { floor, item }) =>
    sum + (item.type === kind && (floor < served ? !item.tenant : kind === 'condos' && floor >= built && !item.presold) ? share(property, item) : 0), 0);
}

// A buyer puts down 20% when signing off the plans and pays the rest when the unit opens.
export const PRESALE_DEPOSIT = .2;
// Renovating an old low-rise, per m² of its floor space in $k: the work (about $110 a square foot),
// a month's upkeep, and a month's rent at full demand (older space, about half a new tower's);
// and the months the work takes.
export const RENO = { price: 1.2, months: 2, rent: .045, upkeep: .008 };

function condoPrice(state, property, item, mood) {
  return Math.round(FLOORS.condos.sale * FOOTPRINTS[property.footprint].scale * share(property, item) * market(state, 'condos') * (.85 + .3 * mood) / 5) * 5;
}

export const leadsFor = (property, kind) => property.operations?.leads?.[kind] ?? 0;

export function progressStatus(state, operatingRent) {
  const property = state.holdings[state.progress.lead];
  if (!property?.footprint) return { stars: 0, target: 2, leased: 0, manager: false, margin: 0, checks: permitChecks(0, false, 0) };
  const margin = operatingRent - towerCosts(property);
  const stars = property.operations.stars ?? 0;
  const manager = Boolean(property.operations.manager);
  return { stars, target: 2, leased: leaseCount(property), manager, margin, checks: permitChecks(stars, manager, margin) };
}

export function permitChecks(stars, manager, margin) {
  return [
    { id: 'stars', icon: 'star', ok: stars >= 2, value: `${stars}/2★`, name: 'First tower rated 2 stars' },
    { id: 'manager', icon: 'manager', ok: manager, value: manager ? '1' : '0', name: 'Manager hired' },
    { id: 'margin', icon: 'cash', ok: margin > 0, value: margin > 0 ? '+' : '−', name: 'Tower earns more than it costs' },
  ];
}

// The metro permit is granted at a month's settlement, so the rating has to hold.
export function refreshProgress(state, operatingRent, settling = false) {
  const status = progressStatus(state, operatingRent);
  const professional = status.manager && status.margin > 0;
  if (professional && status.leased >= PORTFOLIO_LEASES) state.progress.portfolio = true;
  if (settling && status.checks.every(check => check.ok)) state.progress.metro = true;
  return status;
}

export function quoteOperation(state, id, what, floor) {
  const property = state.holdings[id];
  if (!property?.footprint) return { reason: 'Build the tower foundation first', price: 0 };
  const ops = property.operations;
  let reason = '';
  let price = 0;
  if (what === 'lease') {
    const item = unitAt(property, floor);
    if (!item) reason = 'Select a unit first';
    else if (item.tenant) reason = 'This unit is already leased';
    else if (AUTO[item.type]) reason = 'This unit fills by itself';
    else if (floor.floor >= builtFloors(property)) reason = 'Still under construction';
    else if (floor.floor >= servicedFloors(property)) reason = 'Add power, water, and elevator coverage first';
    else if (leadsFor(property, item.type) < share(property, item) - 1e-9) reason = 'No one is looking yet';
    else if (!offers(state, id, floor).length) reason = 'Nobody wants a unit this narrow yet';
    else if (floor?.type && !offers(state, id, floor).some(offer => offer.type === floor.type)) reason = 'That tenant is no longer looking';
  } else if (what === 'hire') {
    price = MANAGER.hire;
    if (ops.manager) reason = 'This tower has a manager';
    else if (property.floors.length < 2) reason = 'Build two floors before hiring a manager';
  } else if (what === 'fire') {
    if (!ops.manager) reason = 'This tower has no manager';
  } else if (what === 'policy') {
    if (!ops.manager) reason = 'Hire a manager first';
    else if (!MANAGER.budgets.includes(floor)) reason = 'Choose a maintenance budget';
  } else if (what === 'reopen') {
    // Repairs up to good condition, and the city's reinspection.
    if (!ops.closed) reason = 'The tower is open';
    else price = Math.round((REPAIR * Math.ceil(Math.max(0, 80 - ops.condition) / 38) + 300) * FOOTPRINTS[property.footprint].heft);
  } else if (what === 'repair') {
    price = Math.round(REPAIR * FOOTPRINTS[property.footprint].heft);
    if (ops.condition >= 98) reason = 'The building is already in good condition';
  } else reason = 'Choose a tower action';
  return { reason: reason || (price > 0 && state.cash < price ? 'Insufficient cash' : ''), price };
}

// A lease takes a unit, { floor, unit }, with type to sign one of the offered tenants.
export function operateTower(state, id, what, floor) {
  const quote = quoteOperation(state, id, what, floor);
  if (quote.reason) return { ok: false, ...quote };
  const ops = state.holdings[id].operations;
  state.cash -= quote.price;
  switch (what) {
    case 'lease': {
      const offer = floor?.type ? offers(state, id, floor).find(item => item.type === floor.type) : bestOffer(state, id, floor);
      const item = unitAt(state.holdings[id], floor);
      item.tenant = newTenant(offer.type, offer.mood);
      ops.leads[item.type] -= share(state.holdings[id], item);
      return { ok: true, price: 0, tenant: offer.type };
    }
    case 'hire':
      ops.manager = { budget: MANAGER.budgets[1], spent: 0, leaseClock: 0 };
      break;
    case 'fire':
      ops.manager = null;
      break;
    case 'policy':
      ops.manager.budget = floor;
      break;
    case 'repair':
      ops.condition = Math.min(100, ops.condition + 38);
      break;
    case 'reopen':
      Object.assign(ops, { condition: Math.max(ops.condition, 80), fails: 0, closed: false });
      break;
  }
  return { ok: true, price: quote.price };
}

export function unitRent(state, id, ref) {
  const tenant = unitAt(state.holdings[id], ref)?.tenant;
  return tenant ? rentFor(state, id, ref, tenant) : 0;
}

export function tickTowerOperations(state, id, seconds, occupants) {
  const property = state.holdings[id];
  if (!property.footprint) return;
  const ops = property.operations;
  const served = servicedFloors(property);
  // Wear follows floors' worth of tenants, so many small units wear a floor no faster than one big one.
  const leases = eachUnit(property).reduce((sum, { floor, item }) => sum + (floor < served && item.tenant ? share(property, item) : 0), 0);
  ops.clock += seconds;
  const delay = liftDelay(property);
  if (ops.clock >= delay) {
    const passengers = Math.min(Math.floor(ops.queue), 8 * property.lift);
    ops.visitors += passengers;
    ops.queue -= passengers;
    ops.elevator = served ? (Math.round(ops.visitors + state.age) % served) + 1 : 0;
    ops.clock -= delay;
  }
  const rush = rushOf(hourOf(state));
  const volume = occupants.homes + occupants.jobs + occupants.shops;
  ops.queue = Math.min(84, ops.queue + volume * .025 * (leases > 0 ? rush : 0) * seconds);
  ops.wait = (ops.wait ?? 0) + (ops.queue - (ops.wait ?? 0)) * Math.min(1, seconds * .1);
  const { heft, scale } = FOOTPRINTS[property.footprint];
  // Wear comes from the people inside and the leased floor area.
  ops.condition = Math.max(18, ops.condition - (volume * .0019 + leases * .015 * scale) * seconds);

  const transit = transitScore(state, id);
  // Drivers need street space or parking; the metro takes the rest. Big towers without it feel cut off.
  ops.cars = Math.round(30 * heft) + garageSpaces(property);
  ops.drivers = Math.round((occupants.homes + occupants.jobs) * (1 - .7 * transit));
  const fit = ops.drivers ? Math.min(1, ops.cars / ops.drivers) : 1;
  ops.access = transit + (1 - transit) * .6 * fit;
  // Prospects arrive with demand and the market, only while there's an empty unit to show them.
  // Leads count in floors' worth, so a studio takes a quarter of one and a whole floor takes one.
  ops.leads ??= {};
  for (const [kind, pace] of Object.entries(LEASE_UP)) {
    const open = vacancies(property, kind);
    if (!open) {
      ops.leads[kind] = Math.min(ops.leads[kind] ?? 0, 0);
      continue;
    }
    const demand = demandAt(state, id, FLOORS[kind].demand) * market(state, kind) * (.7 + .3 * transit);
    ops.leads[kind] = Math.min(open, (ops.leads[kind] ?? 0) + pace * demand * seconds / MONTH_SECONDS);
  }
  const units = eachUnit(property);
  const built = builtFloors(property);
  for (const { floor, unit, item } of units) {
    if (item.type === 'condos' && floor >= built && !item.presold && ops.leads.condos >= share(property, item) - 1e-9) {
      // Presale: a contract and deposit now, at today's price.
      item.presold = condoPrice(state, property, item, .7);
      ops.leads.condos -= share(property, item);
      const deposit = Math.round(item.presold * PRESALE_DEPOSIT);
      state.cash += deposit;
      state.news?.push({ text: `Condo on floor ${floor + 1} presold · +$${(deposit / 1000).toFixed(1)}M`, id, sale: deposit });
      continue;
    }
    if (floor >= served || item.tenant || !AUTO[item.type]) continue;
    const presold = item.type === 'condos' ? item.presold : 0;
    if (!presold && ops.leads[item.type] < share(property, item) - 1e-9) continue;
    const mood = moodFor(AUTO[item.type], needScores(state, id, { floor, unit }, transit), ops.condition);
    item.tenant = newTenant(AUTO[item.type], mood);
    if (!presold) ops.leads[item.type] -= share(property, item);
    if (item.type === 'condos') {
      const sale = presold ? presold - Math.round(presold * PRESALE_DEPOSIT) : condoPrice(state, property, item, mood);
      item.presold = 0;
      state.cash += sale;
      // A sold condo's fit-out leaves the books.
      property.basis = Math.max(0, (property.basis ?? 0) - unitPrice(property.footprint, item.type, item.w));
      state.news?.push({ text: `Condo on floor ${floor + 1} sold · +$${(sale / 1000).toFixed(1)}M`, id, sale });
    }
  }
  const ease = Math.min(1, seconds * .08);
  for (const { floor, unit, item } of units) {
    const tenant = item.tenant;
    if (!tenant || !TENANTS[tenant.type]) continue;
    const target = floor < served ? moodFor(tenant.type, needScores(state, id, { floor, unit }, transit), ops.condition) : .05;
    tenant.mood += (target - tenant.mood) * ease;
  }
  ops.stars = starsFor(towerFacts(state, id, transit), property.footprint);

  if (!ops.manager) return;
  ops.manager.leaseClock += seconds;
  if (ops.manager.leaseClock >= MANAGER.leaseDelay) {
    const vacancy = units.find(({ floor, unit, item }) => floor < served && !item.tenant && !AUTO[item.type] &&
      leadsFor(property, item.type) >= share(property, item) - 1e-9 && offers(state, id, { floor, unit }).length);
    if (vacancy) operateTower(state, id, 'lease', { floor: vacancy.floor, unit: vacancy.unit });
    ops.manager.leaseClock %= MANAGER.leaseDelay;
  }
  const threshold = ops.manager.budget >= MANAGER.budgets.at(-1) ? 86 : 65;
  const repair = quoteOperation(state, id, 'repair');
  if (ops.condition < threshold && !repair.reason && ops.manager.spent + repair.price <= ops.manager.budget) {
    operateTower(state, id, 'repair');
    ops.manager.spent += repair.price;
  }
}

// Month end: leases age, unhappy tenants leave, and every sixth month brings an inspection.
export function settleTowerMonth(state, id, month, news) {
  const property = state.holdings[id];
  if (!property.footprint) return;
  const ops = property.operations;
  for (const { floor, item } of eachUnit(property)) {
    const tenant = item.tenant;
    if (!tenant) continue;
    tenant.months++;
    if (TENANTS[tenant.type].stays) continue;
    tenant.low = tenant.mood < .25 ? tenant.low + 1 : 0;
    const name = TENANTS[tenant.type].name;
    if (tenant.low >= 2) {
      item.tenant = null;
      news.push({ text: `${name} broke their lease on floor ${floor + 1}`, warn: true, id });
    } else if (tenant.months >= TERM) {
      if (tenant.mood >= .5) tenant.months = 0;
      else {
        item.tenant = null;
        news.push({ text: `${name} moved out of floor ${floor + 1}`, warn: true, id });
      }
    }
  }
  if (ops.manager) ops.manager.spent = 0;
  if (month % 6 === 0) {
    if (ops.condition < 50) {
      const fine = Math.round(500 * FOOTPRINTS[property.footprint].heft);
      state.cash -= fine;
      ops.fails = (ops.fails ?? 0) + 1;
      // Three failed inspections in a row and the city closes the tower until it is fixed: no
      // one may use it, so it earns no rent. The rest of the company carries on.
      if (ops.fails >= 3 && !ops.closed) {
        ops.closed = true;
        news.push({ text: `City closed this tower · condition ${Math.round(ops.condition)}% · Reopen it in Utilities`, warn: true, id, fine, event: 'closed' });
      } else if (!ops.closed) {
        news.push({ text: `Inspection failed · ${ops.fails}/3 · repair above 50% by month ${month + 6} or the city closes it`, warn: true, id, fine, event: 'inspection', fails: ops.fails, condition: Math.round(ops.condition), due: month + 6 });
      }
    } else ops.fails = 0;
  }
}
