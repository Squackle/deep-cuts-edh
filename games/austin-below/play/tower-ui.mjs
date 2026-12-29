import { FLOORS, LOT, NEIGHBORHOODS, liftFloors } from './districts.mjs';
import { BONUS_FEE_FLOORS, heightLimit } from './city.mjs';
import { quoteBuild, towerProgress, towerUse } from './sandbox.mjs';
import { AUTO, NEEDS, TENANTS, TERM, maxStars, needScores, offers, starChecks, towerFacts } from './tenants.mjs';
import { MANAGER, MAX_GARAGE, garageSpaces, hourOf, leadsFor, leaseCount, quoteOperation, towerCosts } from './tower-ops.mjs';
import { KINDS, UNITS, eachUnit, freeSlots, share, unitAt } from './units.mjs';
import { createTowerScene } from './tower-scene.mjs';
import { builtFloors, floorOpens } from './construction.mjs';
import { icon } from './icons.mjs';

const $ = id => document.getElementById(id);
const TOOLS = ['build', 'services', 'manager', 'metro', 'stars'];
const DRAG = 6;
const pct = value => `${Math.round(value * 100)}%`;
const checkList = checks => `<ul class="checks">${checks.map(check =>
  `<li class="${check.ok ? 'ok' : ''}" title="${check.name}" aria-label="${check.name} ${check.value}${check.ok ? ', done' : ''}">${icon(check.icon)}<span>${check.value}</span>${icon(check.ok ? 'check' : 'close')}</li>`).join('')}</ul>`;

export function createTowerInterface({ city, getState, build, operate, openStation, money }) {
  const view = $('tower-view');
  const stage = $('tower-targets');
  const scene = createTowerScene($('tower-canvas'));
  const tools = [...view.querySelectorAll('[data-tower-tool]')];
  let lotId = null;
  let panel = null;
  // The selected floor index, or for a unit { floor, unit }.
  let floor = null;
  // The kind of unit picked on a floor's panel, before its size.
  let kind = null;
  let targets = [];
  let stats = null;
  let actions = [];
  let lastPanel = '';
  let lastReadout = '';
  let lastTargets = '';
  let lastLayout = '';
  let area = '';
  // Floors added per tap: real towers go up by the dozen, so the roof builds 1, 5 or 10 at once.
  const BATCHES = [1, 5, 10];
  let batch = 1;

  function towerAction(name, glyph, type, option, construction = false) {
    const state = getState();
    const quote = construction ? quoteBuild(state, lotId, type, option) : quoteOperation(state, lotId, type, option);
    return { name, glyph, price: quote.price, blocked: quote.reason, fn: () => {
      if (construction) build(lotId, type, option);
      else operate(lotId, type, option);
      // Removing a unit renumbers the floor's units, so go back to the floor.
      if (type === 'clear') activate('floor', option.floor);
    } };
  }

  function open(id) {
    const lot = LOT[id];
    lotId = id;
    panel = null;
    floor = null;
    kind = null;
    lastPanel = '';
    lastTargets = '';
    lastLayout = '';
    view.hidden = false;
    view.parentElement.dataset.mode = 'tower';
    area = NEIGHBORHOODS.find(zone => zone.id === lot.zone).name;
    $('tower-area').textContent = area;
    $('tower-name').textContent = lot.name.endsWith('Tower') ? lot.name : `${lot.name} Tower`;
    message('Tap the roof to add a floor. Drag to look up and down.');
    update();
    $('return-city').focus({ preventScroll: true });
  }

  function close() {
    lotId = null;
    panel = null;
    floor = null;
    kind = null;
    view.hidden = true;
    delete view.parentElement.dataset.mode;
  }

  function message(value, warning = false) {
    $('tower-message').textContent = value;
    $('tower-message').classList.toggle('warn', warning);
  }

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  function activate(next, ref = null) {
    panel = next === panel && same(ref, floor) ? null : next;
    floor = panel === 'floor' || panel === 'unit' ? ref : null;
    if (panel !== 'floor') kind = null;
    update();
  }

  function unitName(item) {
    const sizes = UNITS[item.type].sizes;
    const n = sizes.indexOf(item.w);
    return UNITS[item.type].names[n >= 0 ? n : sizes.length - 1];
  }

  function target(name, label, type, open, ref = null) {
    const button = document.createElement('button');
    button.className = `tower-target ${type}`;
    button.type = 'button';
    button.setAttribute('aria-label', name);
    const caption = document.createElement('span');
    caption.textContent = label;
    caption.setAttribute('aria-hidden', 'true');
    button.append(caption);
    button.addEventListener('click', open);
    return { button, type, ref };
  }

  // One tap target per thing in the cutaway: the roof, each floor and its free space, each unit,
  // the lobby, the garage levels and the station. Units sit above their floor's own target.
  function rebuildTargets(property) {
    const state = getState();
    const units = eachUnit(property);
    const signature = JSON.stringify([property.floors.map(shell => shell.units.map(item => [item.type, item.at, item.w,
      item.tenant ? (item.tenant.mood < .45 ? 'low' : item.tenant.type) : ''])), stats.open, builtFloors(property), property.garage ?? 0, Boolean(state.stations[lotId])]);
    if (lastTargets === signature) return;
    lastTargets = signature;
    lastLayout = '';
    const list = [target('Roof, add floor', 'New floor', 'roof', () => activate('build'))];
    for (const i of property.floors.keys()) {
      const free = freeSlots(property, i);
      const plan = stats.floors[i];
      list.push(target(`Floor ${i + 1}${!plan.built ? ', under construction' : plan.ready ? '' : ', needs utilities'}${free ? `, ${free} free slots` : ''}`,
        String(i + 1).padStart(2, '0'), 'floor', () => activate('floor', i), { floor: i }));
    }
    for (const { floor: i, unit, item } of units) {
      const tenant = item.tenant;
      const low = tenant && tenant.mood < .45;
      const status = !stats.floors[i].built ? 'under construction' : !stats.floors[i].ready ? 'needs utilities' : tenant ? (low ? 'unhappy' : 'leased') : 'vacant';
      const entry = target(`Floor ${i + 1}, ${unitName(item)}, ${tenant ? TENANTS[tenant.type].name + ', ' : ''}${status}`,
        tenant ? TENANTS[tenant.type].name : unitName(item), 'unit', () => activate('unit', { floor: i, unit }), { floor: i, unit });
      if (low) entry.button.insertAdjacentHTML('beforeend', `<i class="mood-flag">${icon('frown')}</i>`);
      list.push(entry);
    }
    list.push(target('Lobby, building manager', 'Lobby', 'lobby', () => activate('manager')));
    for (let level = 0; level < (property.garage ?? 0); level++) {
      list.push(target(`Garage level P${level + 1}`, `P${level + 1}`, 'garage', () => activate('garage'), { level }));
    }
    if (state.stations[lotId]) list.push(target('Metro station', 'Metro', 'station', () => {
      if (getState().progress.metro) openStation(lotId);
      else activate('metro');
    }));
    targets = list;
    stage.replaceChildren(...list.map(entry => entry.button));
  }

  function updateReadout(property) {
    const operations = property.operations;
    const rented = leaseCount(property);
    const rent = stats.rent - towerCosts(property);
    const facts = towerFacts(getState(), lotId);
    const metrics = [
      ['star', `${operations.stars}★`, 'Rating'],
      ['key', `${rented}/${eachUnit(property).length}`, 'Leased units'],
      ['cash', money(rent), 'Monthly margin'],
      ['smile', rented ? pct(facts.mood) : '–', 'Happiness'],
      ['lift', Math.floor(operations.queue), 'Elevator queue'],
      ['wrench', Math.round(operations.condition) + '%', 'Condition'],
    ];
    const signature = JSON.stringify(metrics);
    if (lastReadout === signature) return;
    lastReadout = signature;
    $('tower-readout').innerHTML = metrics.map(([glyph, value, label]) =>
      `<div title="${label}" aria-label="${label} ${value}">${icon(glyph)}<strong>${value}</strong><small>${label}</small></div>`).join('');
  }

  function content(property) {
    const state = getState();
    const ops = property.operations;
    if (panel === 'build') {
      const rising = property.ready > state.month ? ` · ${icon('crane')} month ${property.ready}` :
        builtFloors(property) < property.floors.length ? ` · ${icon('crane')} ${builtFloors(property)}/${property.floors.length}` : '';
      // Real towers go up by the dozen: each tap orders 1, 5 or 10 floors.
      const room = Math.max(1, Math.min(batch, heightLimit(state, lotId) - property.floors.length));
      const floors = (name, glyph, type) => {
        const action = towerAction(name, glyph, 'floor', type, true);
        return { ...action, price: action.price * room, fn: () => {
          for (let i = 0; i < room; i++) {
            const before = getState().holdings[lotId].floors.length;
            build(lotId, 'floor', type);
            if (getState().holdings[lotId].floors.length === before) break;
          }
        } };
      };
      const many = room > 1 ? `${room} floors` : 'a floor';
      const empty = floors(`Add ${room > 1 ? `${room} empty floors` : 'an empty floor'}`, 'cutaway', null);
      empty.caption = money(empty.price);
      return ['Add floor', `${property.floors.length} / ${heightLimit(state, lotId)} floors · P${property.garage ?? 0}/${MAX_GARAGE}${rising}`, [
        { name: `Floors per tap: ${batch}`, glyph: 'plus', caption: `×${batch}`, active: batch > 1, fn: () => {
          batch = BATCHES[(BATCHES.indexOf(batch) + 1) % BATCHES.length];
          update();
        } },
        empty,
        ...KINDS.map(type => floors(`Add ${many} of ${FLOORS[type].name.toLowerCase()}`, FLOORS[type].icon, type)),
        towerAction('Dig a garage level', 'parking', 'garage', null, true),
      ]];
    }
    if (panel === 'floor') {
      const shell = property.floors[floor];
      const plan = stats.floors[floor];
      if (!shell || !plan) return null;
      const free = freeSlots(property, floor);
      const note = !plan.built ? `Under construction · opens month ${floorOpens(state, property, floor)}` : !plan.ready ? 'Add power, water or an elevator to open it' :
        free ? `${free} free · pick a unit, then its size` : 'Full · tap a unit to lease or remove it';
      if (!free) return [`Floor ${floor + 1}`, note, []];
      const kinds = KINDS.map(type => ({ name: `Place ${FLOORS[type].name.toLowerCase()}`, glyph: FLOORS[type].icon,
        active: kind === type, fn: () => { kind = kind === type ? null : type; update(); } }));
      const sizes = kind ? [
        ...UNITS[kind].sizes.map((w, n) => ({ ...towerAction(`${UNITS[kind].names[n]}, ${w} wide`, FLOORS[kind].icon, 'unit', { floor, type: kind, w }, true), bar: w })),
        towerAction(`Fill the floor with ${FLOORS[kind].name.toLowerCase()}`, 'plus', 'fill', { floor, type: kind }, true),
      ] : [];
      return [`Floor ${floor + 1}`, note, [...kinds, ...sizes]];
    }
    if (panel === 'unit') {
      const item = unitAt(property, floor);
      const plan = stats.floors[floor?.floor];
      if (!item || !plan) return null;
      const tenant = item.tenant;
      const where = `floor ${floor.floor + 1}`;
      const remove = { ...towerAction('Remove this unit', 'trash', 'clear', floor, true), caption: null };
      if (!plan.built) return [`${unitName(item)} · ${where}`, `Under construction · opens month ${floorOpens(state, property, floor.floor)}`, [remove]];
      if (!plan.ready) return [`${unitName(item)} · ${where}`, 'Add power, water or an elevator to open it', [remove]];
      if (tenant) {
        const scores = needScores(state, lotId, floor);
        const needs = `<ul class="checks needs">${NEEDS.map((need, n) => TENANTS[tenant.type].needs[n] ?
          `<li class="${scores[n] >= .6 ? 'ok' : scores[n] < .35 ? 'bad' : ''}" title="${need.name}" aria-label="${need.name} ${pct(scores[n])}">${icon(need.icon)}<span>${pct(scores[n])}</span></li>` : '').join('')}</ul>`;
        const rent = plan.units[floor.unit]?.rent ?? 0;
        return [`${TENANTS[tenant.type].name} · ${where}`,
          `${pct(tenant.mood)} happy · ${money(rent)}/mo${TENANTS[tenant.type].stays ? '' : ` · lease ${tenant.months}/${TERM} mo`}`, [remove], needs];
      }
      if (AUTO[item.type]) return [`${unitName(item)} · ${where}`, 'Fills by itself once open', [remove]];
      const choices = offers(state, lotId, floor);
      const waiting = leadsFor(property, item.type) < share(property, item) - 1e-9;
      return [`${unitName(item)} · ${where}`, !choices.length ? 'Too narrow for the tenants looking now' :
        waiting ? 'No one is looking yet · prospects come month by month' : 'Pick a tenant · rent · happiness', [
        ...choices.map(offer => ({
          ...towerAction(`Lease to ${TENANTS[offer.type].name}, ${money(offer.rent)} a month, ${pct(offer.mood)} happy`, TENANTS[offer.type].icon, 'lease', { ...floor, type: offer.type }),
          caption: `${money(offer.rent)} · ${pct(offer.mood)}`,
        })),
        remove,
      ]];
    }
    if (panel === 'garage') {
      return [`Garage · P1–P${property.garage}`, `${garageSpaces(property)} spaces · ${ops.drivers ?? 0} drivers / ${ops.cars ?? 0} spaces with the street`, [
        towerAction('Dig a garage level', 'parking', 'garage', null, true),
      ]];
    }
    if (panel === 'stars') {
      const stars = property.operations.stars;
      const top = maxStars(property.footprint);
      const facts = towerFacts(state, lotId);
      if (stars >= top) return [`${stars}★ · top rating`, stars < 5 ? 'Build a taller footprint for more stars' : `The best address in ${globalThis.austinBelowCity?.name ?? 'Austin'}`, [], checkList(starChecks(facts, stars))];
      return [`${stars}★ → ${stars + 1}★`, `Rent ×${(.9 + .05 * (stars + 1)).toFixed(2)} at ${stars + 1}★`, [], checkList(starChecks(facts, stars + 1))];
    }
    if (panel === 'services') {
      const coverage = Math.min(property.power, property.water, liftFloors(property));
      const fails = property.operations.fails ?? 0;
      const ops = property.operations;
      return ['Utilities & upkeep', `${ops.closed ? 'Closed by the city · ' : ''}${coverage} floors served · ${Math.round(ops.condition)}% condition · cars ${ops.drivers ?? 0}/${ops.cars ?? 0}${fails ? ` · ${fails}/3 failed inspections` : ''}`, [
        towerAction('Add power', 'power', 'power', null, true),
        towerAction('Add water', 'water', 'water', null, true),
        towerAction('Add elevator', 'lift', 'lift', null, true),
        towerAction(`Density bonus: ${BONUS_FEE_FLOORS} more floors of height for a fee`, 'plus', 'bonus', null, true),
        towerAction('Repair building', 'wrench', 'repair'),
        ...(ops.closed ? [towerAction('Fix and reopen: repairs to 80% and the city reinspects', 'check', 'reopen')] : []),
      ]];
    }
    if (panel === 'manager') {
      const note = ops.manager ? `Repairs ${money(ops.manager.spent)} / ${money(ops.manager.budget)} this month` :
        'Auto-leasing and scheduled repairs';
      return ['Building manager', note, ops.manager ? [
        ...MANAGER.budgets.map((budget, i) => ({
          ...towerAction(i === 0 ? 'Manual repairs' : `Maintenance budget ${money(budget)}`, 'wrench', 'policy', budget),
          caption: i ? money(budget) : 'Manual', active: ops.manager.budget === budget,
        })),
        towerAction('Dismiss manager', 'close', 'fire'),
      ] : [
        { ...towerAction('Hire building manager', 'manager', 'hire'), caption: `${money(MANAGER.hire)} · ${money(MANAGER.wage)}/mo` },
      ]];
    }
    if (panel === 'metro') {
      const status = towerProgress(state);
      return [state.progress.metro ? 'Metro access' : 'Metro permit', state.progress.metro ? 'Permit active' : 'Granted at month end', state.progress.metro ? [
        { name: 'Open station tools at this tower', glyph: 'station', fn: () => openStation(lotId) },
      ] : [], state.progress.metro ? '' : checkList(status.checks)];
    }
    return null;
  }

  function renderPanel(property) {
    const detail = content(property);
    const signature = JSON.stringify(detail);
    actions = detail?.[2] ?? [];
    if (signature === lastPanel) return;
    lastPanel = signature;
    if (!detail) {
      $('tower-panel').replaceChildren();
      return;
    }
    const [heading, note, , extra = ''] = detail;
    $('tower-panel').innerHTML = `<header><div><h3>${heading}</h3><p class="panel-note">${note}</p></div><button type="button" class="symbol close" aria-label="Close tower panel">${icon('close')}</button></header>` +
      (actions.length ? `<div class="actions">${actions.map((action, i) =>
        `<button type="button" class="action${action.active ? ' active' : ''}${action.blocked ? ' unavailable' : ''}" data-ops="${i}" aria-label="${action.name}" title="${action.name}${action.blocked ? ' · ' + action.blocked : ''}">${icon(action.glyph)}${action.bar ? `<b class="unit-bar" style="--w:${action.bar}" aria-hidden="true"></b>` : ''}${action.caption || action.price ? `<span>${action.caption ?? money(action.price)}</span>` : ''}</button>`
      ).join('')}</div>` : '') + extra;
  }

  function update() {
    if (!lotId) return;
    const state = getState();
    const property = state.holdings[lotId];
    stats = towerUse(state, lotId);
    const hour = hourOf(state);
    const clock = `${area} · ${String(Math.floor(hour)).padStart(2, '0')}:${String(Math.floor(hour % 1 * 4) * 15).padStart(2, '0')}`;
    if ($('tower-area').textContent !== clock) $('tower-area').textContent = clock;
    rebuildTargets(property);
    updateReadout(property);
    renderPanel(property);
    for (const button of tools) {
      button.setAttribute('aria-pressed', String(panel === button.dataset.towerTool));
      button.classList.toggle('locked', button.dataset.towerTool === 'metro' && !state.progress.metro);
    }
    for (const entry of targets) {
      const pressed = entry.type === 'roof' ? panel === 'build' : entry.type === 'lobby' ? panel === 'manager' :
        entry.type === 'garage' ? panel === 'garage' : entry.type === 'floor' ? panel === 'floor' && floor === entry.ref.floor :
          entry.type === 'unit' ? panel === 'unit' && same(floor, entry.ref) : false;
      entry.button.setAttribute('aria-pressed', String(pressed));
    }
  }

  function focusOf() {
    if (panel === 'build') return 'roof';
    if (panel === 'floor') return { floor };
    if (panel === 'unit') return floor;
    if (panel === 'garage') return 'garage';
    if (panel === 'manager') return 'lobby';
    return null;
  }

  function draw() {
    if (!lotId) return;
    const layout = scene.draw(getState(), lotId, stats, focusOf());
    const rectangles = targets.map(entry => {
      if (entry.type === 'roof') return layout.roof;
      if (entry.type === 'floor') return layout.floors[entry.ref.floor];
      if (entry.type === 'unit') return layout.units[entry.ref.floor]?.[entry.ref.unit];
      if (entry.type === 'lobby') return layout.lobby;
      if (entry.type === 'garage') return layout.garage?.[entry.ref.level];
      return layout.station;
    });
    const signature = JSON.stringify(rectangles);
    if (signature === lastLayout) return;
    lastLayout = signature;
    const height = stage.clientHeight;
    for (const [i, rectangle] of rectangles.entries()) {
      const button = targets[i].button;
      const shown = rectangle && rectangle.y + rectangle.h > 0 && rectangle.y < height;
      button.hidden = !shown;
      if (shown) Object.assign(button.style, { left: `${rectangle.x}px`, top: `${rectangle.y}px`,
        width: `${rectangle.w}px`, height: `${rectangle.h}px` });
    }
  }

  // Drag (or scroll the wheel) to look up the tower and down into the garage and station.
  const area_ = $('tower-stage');
  let drag = null;
  let dragged = false;
  area_.addEventListener('pointerdown', event => {
    drag = { y: event.clientY, id: event.pointerId };
    dragged = false;
  });
  area_.addEventListener('pointermove', event => {
    if (!drag || event.pointerId !== drag.id) return;
    const dy = event.clientY - drag.y;
    if (!dragged && Math.abs(dy) < DRAG) return;
    dragged = true;
    drag.y = event.clientY;
    scene.scrollBy(-dy);
  });
  const end = () => { drag = null; };
  area_.addEventListener('pointerup', end);
  area_.addEventListener('pointercancel', end);
  area_.addEventListener('click', event => {
    if (!dragged) return;
    dragged = false;
    event.stopPropagation();
    event.preventDefault();
  }, true);
  area_.addEventListener('wheel', event => {
    if (!lotId) return;
    event.preventDefault();
    scene.scrollBy(event.deltaY);
  }, { passive: false });

  for (const button of tools) button.addEventListener('click', () => activate(button.dataset.towerTool));
  $('return-city').addEventListener('click', city);
  $('tower-panel').addEventListener('click', event => {
    if (event.target.closest('.close')) {
      panel = null;
      floor = null;
      kind = null;
      update();
      return;
    }
    const button = event.target.closest('[data-ops]');
    if (button) actions[Number(button.dataset.ops)]?.fn();
  });

  return { open, close, update, draw, message, active: () => Boolean(lotId), openPanel: name => {
    if (TOOLS.includes(name)) activate(name);
  } };
}
