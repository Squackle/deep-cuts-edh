// The tower's moving life, in real time: people walking in from the sidewalk, the metro and the
// garage, riding the lifts to their own units and back out again; garage cars on the driveway;
// trains at the platforms; street traffic. Purely visual: the game's numbers live elsewhere.
// Positions are world px: x as on screen, y with the street at 0 and floors negative.

const rand = Math.random;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// 1 inside [a, b], easing to 0 over `edge` hours either side.
const bump = (h, a, b, edge = .75) => (h >= a && h <= b ? 1 : h < a ? clamp(1 - (a - h) / edge, 0, 1) : clamp(1 - (h - b) / edge, 0, 1));
const TRAIN = { arrive: 2.6, dwell: 5.4, leave: 2.4 };
const LIFT_CAPACITY = 8;

function pick(list) {
  let total = 0;
  for (const item of list) total += item.weight;
  let r = rand() * total;
  for (const item of list) {
    r -= item.weight;
    if (r <= 0) return item;
  }
  return list[list.length - 1] ?? null;
}

export function createPeople() {
  const sim = {
    agents: [], lifts: [], moving: [], bays: [], trains: [], street: [], walkers: [],
    key: '', spawn: 0, garageClock: 2, metroClock: 1, serial: 0,
  };
  let geo = null;
  let env = null;

  function reset(nextGeo, nextEnv) {
    geo = nextGeo;
    env = nextEnv;
    sim.agents.length = 0;
    sim.moving.length = 0;
    sim.lifts = geo.shafts.map(() => ({ pos: 0, v: 0, dir: 0, doors: false, open: 0,
      timer: 0, load: 0, riders: [], waiting: [] }));
    sim.bays = geo.bays.map(level => level.map(() => null));
    const target = Math.round(env.garageFill * geo.bayCount);
    let left = target;
    for (const level of sim.bays) {
      for (const b of level.keys()) if (left > 0 && rand() < .85) {
        level[b] = parkedCar();
        left--;
      }
    }
    sim.trains = geo.platforms.map((p, i) => ({ d: p.d, axis: p.axis, line: p.line, t: (i * 3.7 + rand() * 4) % period(p.d),
      state: 'none', x: 0, alpha: 0, doors: 0, spawned: false, doorXs: [] }));
    sim.street = [];
    const lanes = Math.max(3, Math.min(9, Math.round(geo.W / (geo.fH * 2.6))));
    for (let i = 0; i < lanes; i++) sim.street.push(streetCar(i % 2, rand() * geo.W));
    sim.walkers = [];
    for (let i = 0; i < 3; i++) sim.walkers.push(walker(rand() * geo.W));
  }

  const period = d => 11 + d * 1.6;
  const parkedCar = () => ({ color: Math.floor(rand() * 7), face: rand() < .5 ? 0 : 1, reserved: false });

  function streetCar(lane, x) {
    const bus = lane === 1 && rand() < .16;
    return { lane, x, bus, color: Math.floor(rand() * 7),
      len: bus ? geo.fH * 3.2 : geo.fH * 1.25, speed: geo.fH * (bus ? 1.9 : 2.2 + rand() * 1.3) * (lane ? 1 : -1) };
  }

  function walker(x) {
    const dir = rand() < .5 ? -1 : 1;
    return { x, dir, speed: geo.fH * (.62 + rand() * .3), look: Math.floor(rand() * 4096), phase: rand() * 9 };
  }

  function newAgent(x, y, L, prog, zone = 'core') {
    return { id: sim.serial++, x, y, L, zone, prog, pc: 0, mode: 0, car: -1, dest: 0, waitX: 0, face: 1, walk: false,
      esc: false, t: 0, look: Math.floor(rand() * 4096), phase: rand() * 9, speed: geo.fH * (.68 + rand() * .25), gone: false };
  }

  function add(agent) {
    if (sim.agents.length >= env.cap) return false;
    sim.agents.push(agent);
    return true;
  }

  // ---- routes ----------------------------------------------------------------------------------
  const offscreen = side => (side < 0 ? -geo.fH * .6 : geo.W + geo.fH * .6);
  const door = side => (side < 0 ? geo.doorL : geo.doorR);

  function intoUnit(unit, steps) {
    steps.push({ t: 'lift', to: unit.L }, { t: 'walk', x: unit.door }, { t: 'gone' });
    return steps;
  }

  function outToStreet(steps, side) {
    steps.push({ t: 'lift', to: 0 }, { t: 'walk', x: door(side) }, { t: 'walk', x: offscreen(side) }, { t: 'gone' });
    return steps;
  }

  function downToTrain(steps) {
    const levels = geo.platforms;
    if (!levels.length) return null;
    const target = levels[Math.floor(rand() * levels.length)];
    steps.push({ t: 'lift', to: 0 }, { t: 'walk', x: geo.esc[0].tx }, { t: 'esc', k: 0, up: false });
    for (let d = 1; d <= target.d; d++) {
      if (d === 1) steps.push({ t: 'walk', x: geo.gateX }, { t: 'pause', s: .35 });
      if (d < target.d) steps.push({ t: 'walk', x: geo.esc[d].tx }, { t: 'esc', k: d, up: false });
    }
    steps.push({ t: 'walk', x: target.x0 + rand() * (target.x1 - target.x0) }, { t: 'board', d: target.d });
    return steps;
  }

  function upFromPlatform(d, steps) {
    for (let level = d; level >= 1; level--) {
      if (level === 1) steps.push({ t: 'walk', x: geo.gateX }, { t: 'pause', s: .3 });
      steps.push({ t: 'walk', x: geo.esc[level - 1].bx }, { t: 'esc', k: level - 1, up: true });
    }
    return steps;
  }

  // ---- trips -----------------------------------------------------------------------------------
  function hourWeights(h) {
    return {
      workIn: bump(h, 7, 9.5) + .12 * bump(h, 9.5, 16) + .45 * bump(h, 13.1, 13.8, .4),
      workOut: bump(h, 16.5, 19) + .1 * bump(h, 9.5, 16) + .2 * bump(h, 11.6, 12.4, .4),
      lunch: .55 * bump(h, 11.6, 13.4, .4),
      homeOut: .9 * bump(h, 6.5, 9.5) + .25 * bump(h, 9.5, 20),
      homeIn: .9 * bump(h, 16.5, 20.5) + .22 * bump(h, 9.5, 16.5) + .1 * bump(h, 20.5, 24, .2),
      shop: .55 * bump(h, 9, 21),
      hotel: .25 * bump(h, 7, 23),
      metro: .5 * bump(h, 5.5, 23.5),
    };
  }

  function inboundUnit(h) {
    const w = hourWeights(h);
    const p = env.places;
    const options = [];
    if (p.office.length) options.push({ list: p.office, weight: w.workIn * p.officeWeight });
    if (p.home.length) options.push({ list: p.home, weight: w.homeIn * p.homeWeight });
    if (p.retail.length) options.push({ list: p.retail, weight: w.shop * p.retailWeight });
    if (p.hotel.length) options.push({ list: p.hotel, weight: w.hotel * p.hotelWeight });
    const choice = options.length ? pick(options) : null;
    return choice && choice.weight > 0 ? pick(choice.list) : null;
  }

  function freeBay() {
    const levels = [];
    for (const [li, level] of sim.bays.entries()) {
      const free = [];
      for (const [b, car] of level.entries()) if (!car) free.push(b);
      if (free.length) levels.push({ li, free, weight: levels.length ? .15 : 1 });
    }
    const level = levels.length ? pick(levels) : null;
    return level ? [level.li, level.free[Math.floor(rand() * level.free.length)]] : null;
  }

  function parkedBay() {
    const list = [];
    for (const [li, level] of sim.bays.entries()) for (const [b, car] of level.entries()) if (car && !car.reserved) list.push([li, b]);
    return list.length ? list[Math.floor(rand() * list.length)] : null;
  }

  function nearLaneClear() {
    for (const car of sim.street) if (car.lane === 1 && car.x < geo.rampTopX && car.x > -car.len * 2.2) return false;
    for (const car of sim.moving) if (car.out === false && car.seg <= 1) return false;
    return true;
  }

  // A car turns off the street, down the ramp and into a bay; its driver walks to the core.
  function arrive(unit) {
    if (!geo.garage || sim.moving.length >= 4 || !nearLaneClear()) return false;
    const spot = freeBay();
    if (!spot) return false;
    const [li, b] = spot;
    const car = parkedCar();
    car.reserved = 'in';
    sim.bays[li][b] = car;
    const path = [[-geo.fH * 1.6, geo.nearY], [geo.rampTopX, geo.R]];
    for (let lev = 1; lev <= li + 1; lev++) path.push([lev % 2 ? geo.rampBotX : geo.rampTopX, geo.rowBottom(lev)]);
    path.push([geo.bays[li][b], geo.rowBottom(li + 1)]);
    sim.moving.push(moving(path, false, li, b, car, unit));
    return true;
  }

  function depart(li, b) {
    const car = sim.bays[li][b];
    if (!car) return;
    sim.bays[li][b] = null;
    const path = [[geo.bays[li][b], geo.rowBottom(li + 1)]];
    for (let lev = li + 1; lev >= 1; lev--) path.push([lev % 2 ? geo.rampBotX : geo.rampTopX, geo.rowBottom(lev)]);
    path.push([geo.rampTopX, geo.R], [geo.rampTopX - geo.fH * 1.1, geo.farY], [-geo.fH * 2, geo.farY]);
    // The bay point is the last entry above for li's own level; drop the duplicate landing.
    sim.moving.push(moving(path, true, li, b, car, null));
  }

  function moving(path, out, li, b, car, unit) {
    return { path, seg: 0, s: 0, out, li, b, color: car.color, car, unit, x: path[0][0], y: path[0][1], ang: 0, face: 1, wait: 0 };
  }

  function spawnTrip() {
    const h = env.hour;
    const w = hourWeights(h);
    const p = env.places;
    const station = geo.platforms.length && env.inService;
    const trips = [
      { k: 'workIn', weight: p.office.length ? w.workIn * p.officeWeight : 0 },
      { k: 'workOut', weight: p.office.length ? w.workOut * p.officeWeight : 0 },
      { k: 'lunch', weight: p.office.length ? w.lunch * p.officeWeight : 0 },
      { k: 'homeIn', weight: p.home.length ? w.homeIn * p.homeWeight : 0 },
      { k: 'homeOut', weight: p.home.length ? w.homeOut * p.homeWeight : 0 },
      { k: 'shopIn', weight: p.retail.length ? w.shop * p.retailWeight : 0 },
      { k: 'shopOut', weight: p.retail.length ? w.shop * p.retailWeight : 0 },
      { k: 'hotelIn', weight: p.hotel.length ? w.hotel * p.hotelWeight : 0 },
      { k: 'hotelOut', weight: p.hotel.length ? w.hotel * p.hotelWeight : 0 },
      { k: 'metro', weight: station ? w.metro * 3 : 0 },
    ];
    const trip = pick(trips);
    if (!trip || trip.weight <= 0) return;
    const side = rand() < .5 ? -1 : 1;
    const list = trip.k.startsWith('work') || trip.k === 'lunch' ? p.office : trip.k.startsWith('home') ? p.home :
      trip.k.startsWith('shop') ? p.retail : p.hotel;
    if (trip.k === 'metro') {
      // A passer-by heads down to the trains.
      const steps = [{ t: 'walk', x: door(side) }];
      add(newAgent(offscreen(side), 0, 0, downToTrain(steps)));
      return;
    }
    const unit = pick(list);
    if (!unit) return;
    if (trip.k.endsWith('In')) {
      if (geo.garage && rand() < .3 && arrive(unit)) return;
      add(newAgent(offscreen(side), 0, 0, intoUnit(unit, [{ t: 'walk', x: door(side) }])));
      return;
    }
    const start = newAgent(unit.door, geo.levelY(unit.L), unit.L, null);
    if (trip.k === 'lunch' && p.retail.length && rand() < .7) {
      start.prog = intoUnit(pick(p.retail), []);
      add(start);
      return;
    }
    const roll = rand();
    if (station && roll < .42) start.prog = downToTrain([]);
    else if (geo.garage && roll < .7) {
      const spot = parkedBay();
      if (spot) {
        sim.bays[spot[0]][spot[1]].reserved = 'out';
        start.prog = [{ t: 'lift', to: -(spot[0] + 1) }, { t: 'walk', x: geo.bays[spot[0]][spot[1]] }, { t: 'car', li: spot[0], b: spot[1] }];
      }
    }
    if (!start.prog) start.prog = outToStreet([], side);
    if (!add(start) && start.prog[start.prog.length - 1].t === 'car') {
      const last = start.prog[start.prog.length - 1];
      sim.bays[last.li][last.b].reserved = false;
    }
  }

  // ---- trains ----------------------------------------------------------------------------------
  function trainStep(train, dt) {
    const p = geo.platforms.find(item => item.d === train.d);
    if (!env.inService || train.line === null || !p) {
      train.state = 'none';
      return;
    }
    const cycle = period(train.d);
    train.t += dt;
    if (train.t >= cycle) {
      train.t -= cycle;
      train.spawned = false;
    }
    const { arrive: a, dwell: d, leave: l } = TRAIN;
    const t = train.t;
    const stop = p.stopX;
    if (t < a) {
      const k = t / a;
      const ease = 1 - (1 - k) * (1 - k) * (1 - k);
      train.state = 'in';
      train.x = stop + (p.sxB - stop + geo.fH * 2) * (1 - ease);
      train.alpha = ease;
      train.doors = 0;
    } else if (t < a + d) {
      train.state = 'dwell';
      train.x = stop;
      train.alpha = 1;
      train.doors = Math.min(clamp((t - a - .3) / .45, 0, 1), clamp((a + d - .25 - t) / .45, 0, 1));
      if (!train.spawned && t > a + .55) {
        train.spawned = true;
        riders(train, p);
      }
    } else if (t < a + d + l) {
      const k = (t - a - d) / l;
      train.state = 'out';
      train.x = stop - (stop + p.length - p.sxA + geo.fH * 2) * k * k;
      train.alpha = 1 - k;
      train.doors = 0;
    } else {
      train.state = 'none';
      train.alpha = 0;
    }
    train.doorXs = p.doorXs;
  }

  function riders(train, p) {
    const busy = .45 + .55 * env.busy;
    let count = Math.round((1 + 4.5 * env.rushN * busy) * (.6 + rand() * .8));
    for (let i = 0; i < count && sim.agents.length < env.cap; i++) {
      const x = p.doorXs[Math.floor(rand() * p.doorXs.length)] + (rand() - .5) * geo.fH * .2;
      const agent = newAgent(x, p.feet, -p.d, upFromPlatform(p.d, []), 'st');
      agent.t = -i * .18;
      const unit = rand() < .6 ? inboundUnit(env.hour) : null;
      if (unit) intoUnit(unit, agent.prog);
      else {
        const side = rand() < .5 ? -1 : 1;
        agent.prog.push({ t: 'walk', x: door(side) }, { t: 'walk', x: offscreen(side) }, { t: 'gone' });
      }
      add(agent);
    }
  }

  // ---- lifts -----------------------------------------------------------------------------------
  function chooseLift(L) {
    let best = 0;
    let cost = Infinity;
    for (const [i, lift] of sim.lifts.entries()) {
      const c = Math.abs(lift.pos - L) / geo.liftSpeed + lift.riders.length * .35 + lift.waiting.length * .4;
      if (c < cost) {
        cost = c;
        best = i;
      }
    }
    return best;
  }

  function liftStep(lift, index, dt) {
    const level = Math.round(lift.pos);
    if (lift.doors) {
      lift.open = Math.min(1, lift.open + dt * 4);
      lift.timer -= dt;
      lift.load -= dt;
      if (lift.load <= 0 && lift.open > .6 && lift.riders.length < LIFT_CAPACITY) {
        const i = lift.waiting.findIndex(agent => agent.L === level);
        if (i >= 0) {
          const agent = lift.waiting.splice(i, 1)[0];
          agent.mode = 3;
          lift.riders.push(agent);
          lift.load = .14;
          lift.timer = Math.max(lift.timer, .4);
        }
      }
      if (lift.timer <= 0) lift.doors = false;
      return;
    }
    lift.open = Math.max(0, lift.open - dt * 4);
    if (lift.open > 0) return;
    let up = Infinity;
    let down = -Infinity;
    const consider = L => {
      if (L >= lift.pos - .001 && L < up) up = L;
      if (L <= lift.pos + .001 && L > down) down = L;
    };
    for (const agent of lift.riders) consider(agent.dest);
    // A full car only drops riders off; hall calls wait for the next trip.
    if (lift.riders.length < LIFT_CAPACITY) for (const agent of lift.waiting) consider(agent.L);
    if (up === Infinity && down === -Infinity) {
      lift.dir = 0;
      lift.v = 0;
      return;
    }
    let target;
    if (lift.dir > 0) target = up !== Infinity ? up : down;
    else if (lift.dir < 0) target = down !== -Infinity ? down : up;
    else target = (lift.pos - down) <= (up - lift.pos) ? down : up;
    const dist = target - lift.pos;
    if (Math.abs(dist) < .004) {
      lift.pos = target;
      lift.v = 0;
      lift.doors = true;
      lift.timer = .7;
      lift.load = .25;
      // Riders for this floor step out.
      for (let i = lift.riders.length - 1; i >= 0; i--) {
        const agent = lift.riders[i];
        if (agent.dest !== target) continue;
        lift.riders.splice(i, 1);
        agent.x = geo.shafts[index].cx + (rand() - .5) * geo.fH * .2;
        agent.y = geo.levelY(target);
        agent.L = target;
        agent.mode = 4;
      }
      const above = lift.riders.some(a => a.dest > target) || lift.waiting.some(a => a.L > target);
      const below = lift.riders.some(a => a.dest < target) || lift.waiting.some(a => a.L < target);
      if (lift.dir > 0 && !above) lift.dir = below ? -1 : 0;
      else if (lift.dir < 0 && !below) lift.dir = above ? 1 : 0;
      return;
    }
    lift.dir = Math.sign(dist);
    const speed = Math.min(geo.liftSpeed, Math.sqrt(2 * geo.liftSpeed * 1.4 * Math.abs(dist)) + .15, lift.v + dt * geo.liftSpeed * 1.6);
    lift.v = speed;
    lift.pos += Math.sign(dist) * Math.min(speed * dt, Math.abs(dist));
  }

  // ---- agents ----------------------------------------------------------------------------------
  function walkTo(agent, x, dt) {
    const dx = x - agent.x;
    const stepLength = agent.speed * dt;
    agent.esc = false;
    if (Math.abs(dx) <= stepLength) {
      agent.x = x;
      agent.walk = false;
      return true;
    }
    agent.face = dx > 0 ? 1 : -1;
    agent.x += agent.face * stepLength;
    agent.walk = true;
    agent.phase += dt * 9.5;
    return false;
  }

  function agentStep(agent, dt) {
    if (agent.t < 0) {
      agent.t += dt;
      agent.walk = false;
      agent.hidden = true;
      return;
    }
    agent.hidden = false;
    for (let guard = 0; guard < 4; guard++) {
      const s = agent.prog[agent.pc];
      if (!s) {
        agent.gone = true;
        return;
      }
      switch (s.t) {
        case 'walk':
          if (!walkTo(agent, s.x, dt)) return;
          agent.pc++;
          break;
        case 'pause':
          agent.walk = false;
          agent.t += dt;
          if (agent.t < s.s) return;
          agent.t = 0;
          agent.pc++;
          break;
        case 'lift': {
          if (agent.mode === 0) {
            if (agent.L === s.to) {
              agent.pc++;
              break;
            }
            agent.car = chooseLift(agent.L);
            agent.dest = s.to;
            const shaft = geo.shafts[agent.car];
            const side = agent.x < shaft.cx ? -1 : 1;
            let queue = 0;
            for (const other of sim.lifts[agent.car].waiting) if (other.L === agent.L) queue++;
            agent.waitX = clamp(shaft.cx + side * (geo.fH * .3 + queue * geo.fH * .17), geo.x0 + 4, geo.x1 - 4);
            agent.mode = 1;
          }
          if (agent.mode === 1) {
            if (!walkTo(agent, agent.waitX, dt)) return;
            agent.mode = 2;
            agent.face = agent.x < geo.shafts[agent.car].cx ? 1 : -1;
            sim.lifts[agent.car].waiting.push(agent);
            return;
          }
          if (agent.mode === 2 || agent.mode === 3) {
            agent.walk = false;
            return;
          }
          agent.mode = 0;
          agent.pc++;
          break;
        }
        case 'esc': {
          const e = geo.esc[s.k];
          const [x0, y0, x1, y1] = s.up ? [e.bx, e.by, e.tx, e.ty] : [e.tx, e.ty, e.bx, e.by];
          if (!agent.esc) {
            agent.esc = true;
            agent.t = 0;
          }
          const length = Math.hypot(x1 - x0, y1 - y0);
          agent.t += dt * geo.fH * .85 / length;
          agent.walk = false;
          agent.face = x1 > x0 ? 1 : -1;
          const k = Math.min(1, agent.t);
          agent.x = x0 + (x1 - x0) * k;
          agent.y = y0 + (y1 - y0) * k;
          if (k < 1) return;
          agent.esc = false;
          agent.t = 0;
          agent.zone = s.up && s.k === 0 ? 'core' : 'st';
          agent.L = s.up ? -s.k : -(s.k + 1);
          agent.pc++;
          break;
        }
        case 'board': {
          const train = sim.trains.find(item => item.d === s.d);
          const ready = train && train.state === 'dwell' && train.t > TRAIN.arrive + 1.1 && train.t < TRAIN.arrive + TRAIN.dwell - .7;
          if (!ready || !train.doorXs.length) {
            agent.walk = false;
            agent.boardX = null;
            return;
          }
          if (agent.boardX == null) {
            let best = train.doorXs[0];
            for (const x of train.doorXs) if (Math.abs(x - agent.x) < Math.abs(best - agent.x)) best = x;
            agent.boardX = best;
          }
          if (!walkTo(agent, agent.boardX, dt)) return;
          agent.gone = true;
          return;
        }
        case 'car':
          depart(s.li, s.b);
          agent.gone = true;
          return;
        default:
          agent.gone = true;
          return;
      }
    }
  }

  // ---- garage cars ------------------------------------------------------------------------------
  function carStep(car, dt) {
    if (car.wait > 0) {
      car.wait -= dt;
      return false;
    }
    const a = car.path[car.seg];
    const b = car.path[car.seg + 1];
    if (!b) return true;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const length = Math.hypot(dx, dy) || 1;
    const flat = Math.abs(dy) < 1;
    const speed = geo.fH * (flat ? (a[1] <= geo.R + 1 && b[1] <= geo.R + 1 ? 2.1 : 1.15) : .95);
    car.s += speed * dt;
    const face = dx > .5 ? 1 : dx < -.5 ? -1 : car.face;
    car.face = face;
    car.ang = face > 0 ? Math.atan2(dy, dx) : Math.atan2(-dy, -dx);
    const k = Math.min(1, car.s / length);
    car.x = a[0] + dx * k;
    car.y = a[1] + dy * k;
    if (k >= 1) {
      car.seg++;
      car.s = 0;
      const next = car.path[car.seg + 1];
      if (next && Math.sign(next[0] - b[0]) !== Math.sign(dx) && Math.abs(next[0] - b[0]) > .5) car.wait = .35;
      if (!next) return true;
    }
    return false;
  }

  function garageStep(dt) {
    if (!geo.garage) return;
    sim.garageClock -= dt;
    for (let i = sim.moving.length - 1; i >= 0; i--) {
      const car = sim.moving[i];
      if (!carStep(car, dt)) continue;
      sim.moving.splice(i, 1);
      if (car.out) continue;
      car.car.reserved = false;
      const x = geo.bays[car.li][car.b];
      const driver = newAgent(x + geo.fH * .3, geo.rowBottom(car.li + 1), -(car.li + 1), null);
      driver.prog = car.unit ? intoUnit(car.unit, []) : outToStreet([], rand() < .5 ? -1 : 1);
      add(driver);
    }
    if (sim.garageClock > 0 || sim.moving.length >= 4) return;
    // Cars that will stay: parked and not about to leave, plus those on their way in.
    let staying = 0;
    for (const level of sim.bays) for (const car of level) if (car && car.reserved !== 'out') staying++;
    const target = Math.round(env.garageFill * geo.bayCount);
    sim.garageClock = (1.2 + rand() * 2) / Math.max(.3, env.rushN);
    if (staying < target) arrive(inboundUnit(env.hour));
    else if (staying > target) {
      const spot = parkedBay();
      if (!spot) return;
      const from = pick([...env.places.office, ...env.places.home]);
      if (!from || sim.agents.length >= env.cap) {
        depart(spot[0], spot[1]);
        return;
      }
      sim.bays[spot[0]][spot[1]].reserved = 'out';
      add(newAgent(from.door, geo.levelY(from.L), from.L,
        [{ t: 'lift', to: -(spot[0] + 1) }, { t: 'walk', x: geo.bays[spot[0]][spot[1]] }, { t: 'car', li: spot[0], b: spot[1] }]));
    }
  }

  // ---- street ----------------------------------------------------------------------------------
  function streetStep(dt) {
    for (const [i, car] of sim.street.entries()) {
      car.x += car.speed * dt;
      if (car.lane === 1 && car.x > geo.W + car.len) sim.street[i] = streetCar(1, -car.len - rand() * geo.fH * 3);
      if (car.lane === 0 && car.x < -car.len) sim.street[i] = streetCar(0, geo.W + car.len + rand() * geo.fH * 3);
    }
    // Keep a little gap behind the car ahead in each lane.
    for (const car of sim.street) {
      for (const other of sim.street) {
        if (other === car || other.lane !== car.lane) continue;
        const ahead = car.lane ? other.x - car.x : car.x - other.x;
        const gap = car.lane ? other.x - other.len / 2 - (car.x + car.len / 2) : car.x - car.len / 2 - (other.x + other.len / 2);
        if (ahead > 0 && gap < geo.fH * .5) car.x -= car.speed * dt * (gap < geo.fH * .2 ? 1 : .5);
      }
    }
    const target = clamp(Math.round(geo.W / 150 * (.35 + env.rushN * .9)), 1, 10);
    for (let i = sim.walkers.length - 1; i >= 0; i--) {
      const w = sim.walkers[i];
      w.x += w.dir * w.speed * dt;
      w.phase += dt * 9.5;
      if (w.x < -geo.fH || w.x > geo.W + geo.fH) {
        if (sim.walkers.length > target) sim.walkers.splice(i, 1);
        else {
          const next = walker(0);
          next.x = next.dir > 0 ? -geo.fH * .8 : geo.W + geo.fH * .8;
          sim.walkers[i] = next;
        }
      }
    }
    if (sim.walkers.length < target && rand() < dt * .8) {
      const next = walker(0);
      next.x = next.dir > 0 ? -geo.fH * .8 : geo.W + geo.fH * .8;
      sim.walkers.push(next);
    }
  }

  function step(nextGeo, nextEnv, dt, key) {
    if (key !== sim.key || !geo) {
      sim.key = key;
      reset(nextGeo, nextEnv);
    }
    geo = nextGeo;
    env = nextEnv;
    dt = clamp(dt, 0, .1);
    if (dt <= 0) return sim;
    streetStep(dt);
    for (const train of sim.trains) trainStep(train, dt);
    garageStep(dt);
    const rate = (.2 + env.volume / 90) * env.rushN;
    sim.spawn += rate * dt;
    while (sim.spawn >= 1) {
      sim.spawn--;
      if (sim.agents.length < env.cap) spawnTrip();
    }
    for (const [i, lift] of sim.lifts.entries()) liftStep(lift, i, dt);
    for (const agent of sim.agents) agentStep(agent, dt);
    let keep = 0;
    for (const agent of sim.agents) {
      if (agent.gone) {
        continue;
      }
      sim.agents[keep++] = agent;
    }
    sim.agents.length = keep;
    return sim;
  }

  return { step, sim };
}
