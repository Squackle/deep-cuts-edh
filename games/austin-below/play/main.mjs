import { BUILDS, DISTRICTS, build, newGame, objectives, quote, restoreGame, step, towerStats, trainPosition } from './simulation.mjs';
import { createScene } from './scene.mjs';

const $ = id => document.getElementById(id);
const buttons = name => [...document.querySelectorAll(`button[data-${name}]`)];
const markers = buttons('site');
const scene = createScene($('map'), markers);
const SAVE_KEY = 'game-lab:austin-below:alpha';
const PANELS = { floors: ['apartment', 'office', 'retail'], utilities: ['power', 'water', 'lift'], station: ['station', 'parking', 'tunnel'] };

let state = newGame();
try { state = restoreGame(localStorage.getItem(SAVE_KEY)); } catch { /* Browser storage can be unavailable. */ }
let selected = 0;
let view = 'cutaway';
let tool = 'inspect';
let panel = 'floors';
let speed = 1;
let pending = null;
let dragOrigin = null;
let suppressClick = false;
let lastFrame = performance.now();
let lastHud = -Infinity;
let lastSaved = lastFrame;
let floorSignature = '';

const totalQueue = site => state.liftQueue[site].reduce((total, batch) => total + batch.count, 0);
const money = value => value >= 1000 ? `$${(value / 1000).toFixed(2)}M` : `$${value}k`;
const announce = message => { $('game-message').textContent = message; };

function save() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* Continue playing without storage. */ }
}

function pressed(group, value) {
  for (const button of buttons(group)) button.setAttribute('aria-pressed', String(button.dataset[group] === String(value)));
}

function setView(next) {
  view = next;
  pressed('view', view);
}

function setSpeed(next) {
  speed = next;
  pressed('speed', speed);
}

function setTool(next, announceTool = true) {
  tool = next;
  pending = null;
  pressed('tool', tool);
  if (next === 'tunnel') setView('cutaway');
  if (announceTool) {
    announce({
      inspect: 'Select a district to inspect its tower.',
      station: 'Select a district on the map to build its metro station.',
      parking: 'Select an existing station on the map to add parking.',
      tunnel: 'Select two stations, or drag from one station to the other.',
    }[tool]);
  }
  update();
}

function select(site) {
  selected = site;
  pressed('district', selected);
  pressed('site', selected);
  update();
}

function purchase(site, type) {
  const result = build(state, site, type);
  announce(result.message);
  if (result.ok) {
    save();
    if (type === 'tunnel') {
      setView('cutaway');
      setTool('inspect', false);
    }
  }
  update();
}

function actOnSite(site) {
  select(site);
  if (tool === 'inspect') return;
  if (tool !== 'tunnel') {
    purchase(site, tool);
    return;
  }
  const reason = quote(state, site, 'tunnel');
  if (reason) {
    announce(reason);
    return;
  }
  if (pending === null) {
    pending = site;
    announce(`${DISTRICTS[site].name} selected. Choose the other station.`);
  } else if (pending === site) {
    pending = null;
    announce('Choose the first station to start a connection.');
  } else purchase(site, 'tunnel');
  update();
}

function menu(next) {
  panel = next;
  pressed('panel', panel);
  $('build-menu').replaceChildren(...PANELS[panel].map(type => {
    const item = BUILDS[type];
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'build';
    button.dataset.build = type;
    const name = document.createElement('strong');
    name.textContent = item.name;
    const cost = document.createElement('span');
    cost.textContent = money(item.cost);
    const detail = document.createElement('small');
    button.append(name, cost, detail);
    button.addEventListener('click', () => {
      if (type === 'tunnel') setTool('tunnel');
      else purchase(selected, type);
    });
    return button;
  }));
  update();
}

function update() {
  const tower = state.towers[selected];
  const district = DISTRICTS[selected];
  const stats = towerStats(tower);
  const done = objectives(state);
  const time = Math.floor(state.minutes) % 1440;

  $('cash').textContent = money(state.cash);
  $('cash').title = state.lastReceipt === null ? 'Construction funds' : `Last hour: +${money(state.lastReceipt)} after metro operating costs`;
  $('trips').textContent = state.trips.toLocaleString();
  $('clock').textContent = `${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`;
  $('clock').title = `Day ${1 + Math.floor(state.minutes / 1440)}`;
  $('progress').textContent = done.every(Boolean) ? 'Complete' : `${done.filter(Boolean).length} / 4`;
  [...$('goals').children].forEach((item, index) => {
    item.classList.toggle('done', done[index]);
    item.setAttribute('aria-label', `${item.textContent} (${done[index] ? 'complete' : 'in progress'})`);
  });
  $('address').textContent = district.address;
  $('tower-name').textContent = district.tower;
  $('levels').textContent = `${tower.floors.length} FL`;
  $('residents').textContent = stats.residents;
  $('jobs').textContent = stats.jobs;
  $('queue').textContent = totalQueue(selected);
  $('capacity').textContent = `Power ${Math.min(8, tower.power)} floors · Water ${Math.min(8, tower.water)} floors · Lifts ${stats.liftCapacity}/arrival`;
  $('capacity').classList.toggle('warning', stats.inactive > 0);
  $('vendor-count').textContent = `${state.vendorSales} vendor sales`;
  $('line-status').textContent = state.line
    ? (trainPosition(state).moving ? `${state.train.onboard} aboard` : 'At platform')
    : `${state.towers.filter(site => site.station).length}/2 stations`;
  $('map-note').textContent = pending !== null
    ? `Connect from ${DISTRICTS[pending].name}` : state.line
      ? `${state.waiting.reduce((sum, count) => sum + count, 0)} waiting at platforms`
      : 'Downtown district';
  for (const marker of markers) marker.classList.toggle('built', state.towers[Number(marker.dataset.site)].station);

  const signature = `${tower.floors.join(',')}:${stats.inactive}`;
  if (signature !== floorSignature) {
    floorSignature = signature;
    $('floors').replaceChildren(...tower.floors.map((type, index) => {
      const level = document.createElement('div');
      level.className = `floor ${type}`;
      const number = document.createElement('span');
      number.textContent = String(index + 1).padStart(2, '0');
      const label = document.createElement('strong');
      label.textContent = type === 'retail' ? 'Coffee shop' : BUILDS[type].name;
      const active = document.createElement('small');
      active.textContent = index < tower.floors.length - stats.inactive ? 'Open' : 'Needs utilities';
      level.classList.toggle('inactive', active.textContent !== 'Open');
      level.append(number, label, active);
      return level;
    }).reverse());
  }

  for (const button of buttons('build')) {
    const type = button.dataset.build;
    const reason = quote(state, selected, type);
    button.disabled = Boolean(reason);
    button.querySelector('small').textContent = reason || BUILDS[type].description ||
      (type === 'station' ? 'Place an entrance and platform' : 'Start the train between both districts');
  }
  for (const button of buttons('tool')) {
    button.classList.toggle('finished', button.dataset.tool === 'tunnel' && state.line);
  }
}

for (const button of buttons('view')) button.addEventListener('click', () => setView(button.dataset.view));
for (const button of buttons('tool')) button.addEventListener('click', () => setTool(button.dataset.tool));
for (const button of buttons('speed')) button.addEventListener('click', () => setSpeed(Number(button.dataset.speed)));
for (const button of buttons('panel')) button.addEventListener('click', () => menu(button.dataset.panel));
for (const button of buttons('district')) button.addEventListener('click', () => select(Number(button.dataset.district)));
for (const marker of markers) {
  marker.addEventListener('click', () => {
    if (!suppressClick) actOnSite(Number(marker.dataset.site));
  });
  marker.addEventListener('pointerdown', event => {
    if (tool === 'tunnel' && event.button === 0) {
      dragOrigin = Number(marker.dataset.site);
      marker.setPointerCapture(event.pointerId);
    }
  });
}
document.addEventListener('pointerup', event => {
  if (dragOrigin === null) return;
  const origin = dragOrigin;
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-site]');
  dragOrigin = null;
  if (!target || Number(target.dataset.site) === origin) return;
  suppressClick = true;
  select(Number(target.dataset.site));
  purchase(selected, 'tunnel');
  setTimeout(() => { suppressClick = false; }, 0);
});
document.addEventListener('pointercancel', () => { dragOrigin = null; });

document.addEventListener('keydown', event => {
  if (event.repeat || $('restart-dialog').open || event.ctrlKey || event.metaKey || event.altKey) return;
  const shortcut = { '1': 'inspect', '2': 'station', '3': 'tunnel', '4': 'parking' }[event.key];
  if (shortcut) setTool(shortcut);
  if (event.key === 'Escape') setTool('inspect');
});
$('reset').addEventListener('click', () => {
  $('restart-dialog').returnValue = 'cancel';
  $('restart-dialog').showModal();
});
$('restart-dialog').addEventListener('close', () => {
  if ($('restart-dialog').returnValue !== 'reset') return;
  state = newGame();
  setView('cutaway');
  setSpeed(1);
  select(0);
  setTool('inspect', false);
  menu('floors');
  announce('Build a station at each district, then connect them.');
  save();
});
window.addEventListener('pagehide', save);

function frame(now) {
  const seconds = Math.min(.10, (now - lastFrame) / 1000) * speed;
  lastFrame = now;
  if (seconds > 0 && !$('restart-dialog').open) step(state, seconds);
  scene.draw(state, view, selected, pending);
  if (now - lastHud > 200) {
    lastHud = now;
    update();
  }
  if (now - lastSaved > 2500) {
    lastSaved = now;
    save();
  }
  requestAnimationFrame(frame);
}

setSpeed(matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1);
menu('floors');
requestAnimationFrame(frame);
