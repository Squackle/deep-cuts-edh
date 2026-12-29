export const DISTRICTS = [
  { name: 'Seaholm', tower: 'Seaholm Tower', address: 'West 3rd Street', entrance: [2.9, 7.6], lot: [2.0, 5.1] },
  { name: 'Congress', tower: 'Congress Tower', address: 'Congress Avenue', entrance: [10.3, 7.6], lot: [9.4, 5.1] },
];

export const BUILDS = {
  apartment: { name: 'Apartments', cost: 120, description: '+24 residents', code: 'APT' },
  office: { name: 'Offices', cost: 150, description: '+24 jobs', code: 'OFC' },
  retail: { name: 'Vendor floor', cost: 95, description: 'Coffee shop · earns from foot traffic', code: 'CAF' },
  power: { name: 'Power', cost: 85, description: 'Serves 3 more floors', code: 'PWR' },
  water: { name: 'Water', cost: 70, description: 'Serves 3 more floors', code: 'H₂O' },
  lift: { name: 'Elevator', cost: 110, description: '+16 people per arrival', code: 'LFT' },
  station: { name: 'Metro station', cost: 380 },
  tunnel: { name: 'Connect stations', cost: 520 },
  parking: { name: 'Station parking', cost: 145, description: '+8 potential riders' },
};

const SAVE_VERSION = 1;
export const INITIAL_MINUTES = 7 * 60 + 30;

export function newGame() {
  return {
    version: SAVE_VERSION,
    cash: 2700,
    minutes: INITIAL_MINUTES,
    elapsed: 0,
    towers: [
      { floors: ['apartment', 'apartment'], power: 3, water: 3, lift: 1, station: false, parking: false },
      { floors: ['office', 'office'], power: 3, water: 3, lift: 1, station: false, parking: false },
    ],
    line: false,
    train: { phase: 0, onboard: 0, trip: 0 },
    trips: 0,
    waiting: [0, 0],
    arrivals: [0, 0],
    liftQueue: [[], []],
    vendorSales: 0,
    lastReceipt: null,
    lastRevenueHour: Math.floor(INITIAL_MINUTES / 60),
  };
}

export function restoreGame(raw) {
  try {
    const saved = JSON.parse(raw);
    if (saved?.version === SAVE_VERSION && saved.towers?.length === 2 &&
        Number.isFinite(saved.cash) && saved.liftQueue?.length === 2) return saved;
  } catch {
    // A malformed or obsolete local save starts a fresh district.
  }
  return newGame();
}

export function operatingFloors(tower) {
  return tower.floors.slice(0, Math.min(tower.power, tower.water));
}

export function towerStats(tower) {
  const active = operatingFloors(tower);
  return {
    residents: active.filter(type => type === 'apartment').length * 24,
    jobs: active.filter(type => type === 'office').length * 24,
    vendors: active.filter(type => type === 'retail').length,
    inactive: tower.floors.length - active.length,
    liftCapacity: tower.lift * 16,
  };
}

export function quote(state, district, type) {
  const item = BUILDS[type];
  const tower = state.towers[district];
  if (!item || !tower) return 'Choose a district and a build.';
  if (type === 'station' && tower.station) return 'Station already built';
  if (type === 'parking' && !tower.station) return 'Build a station first';
  if (type === 'parking' && tower.parking) return 'Parking already built';
  if (type === 'tunnel' && state.line) return 'Metro is running';
  if (type === 'tunnel' && !state.towers.every(site => site.station)) return 'Build both stations first';
  if ('code' in item && ['apartment', 'office', 'retail'].includes(type) && tower.floors.length >= 8) return '8-floor permit reached';
  if ((type === 'power' || type === 'water') && tower[type] >= 8) return 'Full tower coverage';
  if (type === 'lift' && tower.lift >= 4) return 'Elevator core is full';
  return state.cash < item.cost ? 'Insufficient funds' : '';
}

export function build(state, district, type) {
  const reason = quote(state, district, type);
  if (reason) return { ok: false, message: reason };
  const tower = state.towers[district];
  state.cash -= BUILDS[type].cost;
  switch (type) {
    case 'station':
    case 'parking':
      tower[type] = true;
      break;
    case 'tunnel':
      state.line = true;
      state.waiting[0] = demand(state, 0);
      break;
    case 'power':
    case 'water':
      tower[type] += 3;
      break;
    case 'lift':
      tower.lift++;
      break;
    default:
      tower.floors.push(type);
  }
  return { ok: true, message: type === 'tunnel' ? 'Mint Line is open. Trains now serve both districts.' : `${BUILDS[type].name} built · ${DISTRICTS[district].name}` };
}

function demand(state, origin) {
  const from = towerStats(state.towers[origin]);
  const to = towerStats(state.towers[1 - origin]);
  const morning = state.minutes % 1440 < 13 * 60;
  const commuters = morning === (origin === 0)
    ? Math.min(from.residents, to.jobs)
    : Math.min(from.jobs, to.residents);
  const daytime = state.minutes % 1440 >= 6 * 60 && state.minutes % 1440 < 22 * 60;
  return Math.min(28, Math.ceil(commuters * (daytime ? .48 : .12)) + (to.vendors ? 4 : 0) + (state.towers[origin].parking ? 8 : 0));
}

const CYCLE = 24;
const LEGS = [[3, 11], [15, 23]];
export function trainPosition(state) {
  const age = state.train.phase;
  const [out, back] = LEGS;
  if (age < out[0]) return { position: 0, direction: 1, moving: false };
  if (age < out[1]) return { position: (age - out[0]) / (out[1] - out[0]), direction: 1, moving: true };
  if (age < back[0]) return { position: 1, direction: -1, moving: false };
  if (age < back[1]) return { position: 1 - (age - back[0]) / (back[1] - back[0]), direction: -1, moving: true };
  return { position: 0, direction: 1, moving: false };
}

function railEvent(state, phase) {
  if (phase === LEGS[0][0] || phase === LEGS[1][0]) {
    const origin = phase === LEGS[0][0] ? 0 : 1;
    state.train.onboard = state.waiting[origin];
    state.waiting[origin] = 0;
    return;
  }
  const destination = phase === LEGS[0][1] ? 1 : 0;
  const count = state.train.onboard;
  state.trips += count;
  state.train.onboard = 0;
  state.train.trip++;
  state.waiting[destination] = demand(state, destination);
  state.arrivals[destination] = state.elapsed;
  if (count) state.liftQueue[destination].push({ count, readyAt: state.elapsed + 2 });
}

function serveLobbies(state) {
  for (const [district, queue] of state.liftQueue.entries()) {
    const batch = queue[0];
    if (!batch || state.elapsed < batch.readyAt) continue;
    const { liftCapacity, vendors } = towerStats(state.towers[district]);
    const served = Math.min(batch.count, liftCapacity);
    if (vendors) {
      const sales = Math.min(served, vendors * 12);
      state.vendorSales += sales;
      state.cash += sales;
    }
    batch.count -= served;
    if (batch.count) batch.readyAt = state.elapsed + 4;
    else queue.shift();
  }
}

export function step(state, seconds) {
  state.elapsed += seconds;
  state.minutes += seconds * 3;
  if (state.line) {
    const start = state.train.phase;
    const end = start + seconds;
    for (const boundary of LEGS.flat()) {
      const event = boundary <= start ? boundary + CYCLE : boundary;
      if (event <= end) railEvent(state, boundary);
    }
    state.train.phase = end % CYCLE;
    serveLobbies(state);
  }
  const hour = Math.floor(state.minutes / 60);
  if (hour > state.lastRevenueHour) {
    const leases = state.towers.reduce((sum, tower) => {
      const { residents, jobs, vendors } = towerStats(tower);
      const access = state.line && tower.station ? 1.25 : 1;
      return sum + Math.round((residents * .35 + jobs * .45 + vendors * 4) * access);
    }, 0);
    const net = leases - (state.line ? 9 : 0);
    state.cash += net * (hour - state.lastRevenueHour);
    state.lastReceipt = net;
    state.lastRevenueHour = hour;
  }
}

export function objectives(state) {
  return [state.towers.every(tower => tower.station), state.line, state.trips >= 40, state.vendorSales >= 12];
}
