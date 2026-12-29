import { COLORS, FLOORS, FOOTPRINTS, HEIGHT, LOT, MAP, NEIGHBORHOODS, PARCELS, WIDTH, coord, liftFloors, parcelAt } from './districts.mjs';
import { addStop, borrowLoan, buildBridge, buildOnLot, connectTrack, ledger, partnerDeal, portfolio, quotePartnerDeal, quoteSell, refiQuote, refinance, sellLot, worth,
  AGENCY, STATION_DEAL, stationSpend, loadSandbox, newSandbox, orthogonal, parsePlatform, platformFor, platformKey, quoteAddStop, quoteBridge, quoteBuild, quoteRemoveStop, quoteTrack, railPath,
  removeStop, siteNeedsClearing, stopOptions, tickSandbox, towerProgress, towerUse, updateProgress } from './sandbox.mjs';
import { createMap } from './city-map.mjs';
import { icon } from './icons.mjs';
import { operateTower } from './tower-ops.mjs';
import { floorOpens } from './construction.mjs';
import { LOANS, PARTNER, buyout, interestRate, loansOf, partnersOf, quoteBuyout, quoteLoan, quoteRepay, repay } from './finance.mjs';
import { TENANTS } from './tenants.mjs';
import { BONUS_FEE_FLOORS, CORRIDOR_FLOORS, existingOf, inViewCorridor, market, marketTrend, ownedParcels, parcelsOf, removalCost } from './city.mjs';
import { MEASURES } from './measures.mjs';
import { checkMilestones, nextMilestones, short } from './milestones.mjs';
import { AWARDS, newAwards } from './awards.mjs';
import { play, setSound, soundOn } from './sounds.mjs';
import { createTowerInterface } from './tower-ui.mjs';
import { UNITS } from './units.mjs';
import { readSettings, resetLocal, savedGame } from './storage.mjs';
import { cityById, saveKey } from './cities.mjs';

const $ = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const canvas = $('city');
const map = createMap(canvas);
// boot.mjs picks the city and loads its map; each city keeps its own save.
const CITY = globalThis.austinBelowCity ?? cityById('austin');
const SAVE_KEY = saveKey(CITY.id);
const AWARDS_KEY = 'game-lab:austin-below:awards';
const store = (() => { try { return localStorage; } catch { return null; } })();
const params = new URLSearchParams(location.search);
const readJSON = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
let wiped = false;
const writeJSON = (key, value) => { if (wiped) return; try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* Storage may be disabled. */ } };
let earned = readJSON(AWARDS_KEY, []);
let lastStars = {};
const TOOLS = ['select', 'parcel', 'tower', 'station', 'track', 'bridge'];

const HELP = {
  select: 'Tap any lot or building to inspect it.',
  parcel: 'Tap a block to see its parcels and prices.',
  tower: 'Pick an owned parcel to build a tower.',
  station: 'Pick a parcel for a station. Use B1–B3 to build underground.',
  track: 'Pick a platform. Tap to add bends or finish at another platform.',
  bridge: 'Pick a tower, then a facing tower to bridge.',
};
// ?new=1 starts a new game with the menu's settings; otherwise the city's save carries on.
const saved = params.has('new') ? null : savedGame(store, CITY.id);
let state = saved ? loadSandbox(saved) : newSandbox(readSettings(store));
// Milestones passed before they were kept count quietly.
checkMilestones(state);
let selected = null;
let tool = 'select';
let depth = 0;
let speed = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
let hover = null;
let keyboard = null;
let draft = null;
let bridgeOrigin = null;
let xray = false;
let lastTime = performance.now();
let lastHud = -Infinity;
let lastSaved = lastTime;
let currentMessage = state.progress.lead ? 'Double-tap a tower to manage it.' : 'Choose a parcel for your first tower.';
let currentWarning = false;
let selectionSignature = '';
let networkSignature = '';
let pointerPreview = null;
// A new station near a line offers to join it: { id, lines }. Lines the player waved off stay quiet.
let offer = null;
let offerRail = null;
const declined = new Set();
// The line panel, picking a station to add to it, and a stop tapped once to take it off.
let lineView = null;
let stopPick = null;
let armedStop = null;
const pointers = new Map();
let gesture = null;
let accumulator = 0;
let nextAction = [];
let lastMapTap = null;
let announcedProgress = { ...state.progress };
let shownMonth = state.month;
let toastTimer = null;

for (const element of all('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
// The keyboard cursor starts on the map's own start cell, or its first named lot.
const firstLot = LOT[Object.keys(MAP.featured ?? {}).find(id => LOT[id])] ?? PARCELS[0];
const START = MAP.start ? { x: MAP.start[0], y: MAP.start[1] } : { x: firstLot.x, y: firstLot.y };
$('map-place').textContent = `${CITY.name}, ${CITY.state}`;
$('map-area').textContent = CITY.area;
canvas.setAttribute('aria-label', canvas.getAttribute('aria-label').replace('Austin', CITY.name));
// Only maps with a view corridor have its rule.
$('how-corridor').hidden = !MAP.corridor;
// Money is kept in $k: $850k, $12.5M, $340M, $1.25B.
const money = value => {
  const size = Math.abs(Math.round(value));
  const digits = n => n >= 100 ? 0 : n >= 10 ? 1 : 2;
  const text = size >= 1e6 ? (size / 1e6).toFixed(2) + 'B' : size >= 1000 ? (size / 1000).toFixed(digits(size / 1000)) + 'M' : size + 'k';
  return `${value < 0 ? '−' : ''}$${text}`;
};
const tower = createTowerInterface({
  city: returnCity, getState: () => state, build: finishBuild, operate, openStation: stationFromTower, money,
});

function openTower(id) {
  if (!state.holdings[id]?.footprint) return;
  lastMapTap = null;
  clearDraft();
  selected = id;
  tower.open(id);
}

function returnCity() {
  tower.close();
  lastMapTap = null;
  setTool('select');
  setDepth(0, { quiet: true });
  announce('Double-tap a tower to manage it.');
  canvas.focus({ preventScroll: true });
}

function stationFromTower(id) {
  returnCity();
  selected = id;
  setTool('station');
}

function permitHint() {
  const status = towerProgress(state);
  return `Metro permit · ${status.stars}/2★ · ${status.manager ? 'manager ✓' : 'manager ✗'} · ${status.margin > 0 ? 'profit ✓' : 'profit ✗'}`;
}

function operate(id, what, option) {
  const result = operateTower(state, id, what, option);
  if (!result.ok) {
    tower.message(result.reason, true);
    return;
  }
  if (what === 'lease') play('lease');
  const messages = {
    lease: `${TENANTS[result.tenant]?.name ?? 'Tenant'} signed for floor ${(option?.floor ?? option) + 1}`,
    hire: 'Manager hired. They will lease serviced units and arrange repairs.',
    fire: 'Manager dismissed.',
    policy: option ? `Maintenance budget set to ${money(option)} per month.` : 'Manual repairs selected.',
    repair: 'Maintenance crew finished repairs.',
    reopen: 'Repaired and reinspected · The city reopened the tower.',
  };
  tower.message(messages[what]);
  updateProgress(state);
  save();
  update();
}


function save() {
  if (wiped) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch { /* Continue without local storage. */ }
}

function announce(message, warning = false) {
  currentMessage = message;
  currentWarning = warning;
  showMessage();
}

function showMessage() {
  const message = pointerPreview?.hint ?? currentMessage;
  if ($('message').textContent !== message) $('message').textContent = message;
  $('message').classList.toggle('warn', pointerPreview ? !pointerPreview.valid : currentWarning);
}

function press(group, value) {
  for (const button of all(`[data-${group}]`)) button.setAttribute('aria-pressed', String(button.dataset[group] === String(value)));
}

function clearDraft() {
  draft = null;
  bridgeOrigin = null;
  pointerPreview = null;
}

function setDepth(value, { quiet = false } = {}) {
  const changed = depth !== value;
  depth = value;
  if (changed) clearDraft();
  press('depth', depth);
  if (!quiet && changed) announce(depth ? `Basement ${depth} · Pick a parcel or build track.` : 'Surface · Pick a parcel to build.');
  update();
}

function setTool(next) {
  lastMapTap = null;
  if (['station', 'track'].includes(next) && !state.progress.metro) {
    announce(permitHint(), true);
    return;
  }
  tool = next;
  clearDraft();
  stopPick = null;
  armedStop = null;
  if (tool === 'track' && !depth) setDepth(1, { quiet: true });
  if (['parcel', 'tower', 'bridge'].includes(tool) && depth) setDepth(0, { quiet: true });
  press('tool', tool);
  canvas.classList.toggle('targeting', tool === 'track' || tool === 'bridge');
  announce(HELP[tool]);
  update();
}

function closeSelection() {
  selected = null;
  offer = null;
  lineView = null;
  stopPick = null;
  armedStop = null;
  clearDraft();
  announce(HELP[tool]);
  update();
}

function finishBuild(id, what, option) {
  // What stood on the site, for the demolition's animation.
  const standing = what === 'demolish' ? existingOf(state, id) : null;
  const purchased = buildOnLot(state, id, what, option);
  if (!purchased.ok) {
    if (tower.active()) tower.message(purchased.reason, true);
    else announce(purchased.reason, true);
    return;
  }
  if (what === 'demolish') {
    map.demolish(id, standing);
    play('demolish');
  }
  const lot = LOT[id];
  const messages = {
    parcel: state.holdings[id] ? `${lot.name} assembled · ${money(purchased.price)}` :
      `Parcel bought · ${money(purchased.price)} · ${ownedParcels(state, id).length}/${parcelsOf(state, id).length}`,
    tower: `${FOOTPRINTS[option]?.name || 'Tower'} · permits and foundation until month ${state.holdings[id]?.ready}`,
    floor: `${option ? `Floor of ${FLOORS[option]?.name.toLowerCase()}` : 'Floor'} ordered · opens month ${floorOpens(state, state.holdings[id], state.holdings[id]?.floors.length - 1) ?? state.month}`,
    unit: `${UNITS[option?.type]?.names[UNITS[option?.type]?.sizes.indexOf(option?.w)] ?? 'Unit'} placed`,
    fill: 'Floor filled',
    clear: 'Unit removed',
    garage: `Garage level P${state.holdings[id]?.garage} dug · ramp from the street`,
    power: 'Power capacity expanded',
    water: 'Water capacity expanded',
    lift: 'Elevator capacity expanded',
    entrance: 'Street entrance open · Build its B1 concourse next',
    concourse: `B${option?.depth} concourse added`,
    platform: `B${option?.depth} platform ready for track`,
    parking: 'Station parking opened',
    demolish: 'Old building removed · Site ready for construction',
    renovate: `Renovating · rents from month ${state.holdings[id]?.reno?.ready}`,
    bonus: `Density bonus · +${BONUS_FEE_FLOORS} floors`,
    canopy: 'Covered entrance opened · Faster station access',
    elevator: 'Station elevator opened · Faster transfers',
    escalator: 'Escalators opened on this level',
    extension: 'Platform extended · More room for boarding',
    partner: `${AGENCY} partner · ${money(state.stations[id]?.partner?.total ?? 0)} back over ${STATION_DEAL.months} months`,
  };
  if (what === 'parcel' && state.holdings[id] && tool !== 'station') setTool('tower');
  if (what === 'platform') {
    setTool('station');
    setDepth(option.depth, { quiet: true });
  }
  if (what === 'tower') {
    openTower(id);
    tower.openPanel('build');
  }
  if (tower.active()) tower.message(messages[what]);
  else announce(messages[what]);
  if (['entrance', 'concourse', 'platform'].includes(what)) offerStops(id);
  updateProgress(state);
  save();
  update();
}

const cost = value => value ? money(value) : '$0';

// After station work, any line running past offers to stop there.
function offerStops(id) {
  const lines = stopOptions(state, id).map(item => item.line.id).filter(line => !declined.has(`${id}:${line}`));
  offer = lines.length ? { id, lines } : null;
  if (offer && !tower.active()) selected = id;
}

function joinLine(lineId, id) {
  const result = addStop(state, lineId, id);
  if (!result.ok) {
    announce(result.reason, true);
    update();
    return;
  }
  if (offer?.id === id) offer.lines = offer.lines.filter(line => line !== lineId);
  if (!offer?.lines.length) offer = null;
  selected = id;
  lineView = null;
  pointerPreview = null;
  play('lease');
  setDepth(result.line.depth, { quiet: true });
  announce(`${result.line.name} · ${result.line.stops.length} stops · ${cost(result.price)}`);
  save();
  update();
}

function dropStop(lineId, key) {
  const result = removeStop(state, lineId, key);
  armedStop = null;
  if (!result.ok) announce(result.reason, true);
  else {
    announce(`${result.line.name} · ${result.line.stops.length} stops`);
    save();
  }
  update();
}

function pickStop(pick) {
  const line = state.lines[stopPick];
  if (!pick.id || !state.stations[pick.id]) {
    announce(`${line.name} · Pick a station`, true);
    update();
    return;
  }
  stopPick = null;
  lineView = null;
  pointerPreview = null;
  selected = pick.id;
  declined.delete(`${pick.id}:${line.id}`);
  offer = { id: pick.id, lines: [line.id] };
  const quote = quoteAddStop(state, line.id, pick.id);
  announce(quote.reason || `${line.name} · ${LOT[pick.id].name}`, Boolean(quote.reason));
  update();
}

function pathTo(key) {
  return railPath(draft.points, coord(LOT[parsePlatform(key).id]),
    platformFor(state, draft.origin).axis, platformFor(state, key).axis);
}

function trackPick(pick) {
  const id = pick.id;
  const key = id ? platformKey(id, depth) : null;
  const platform = key ? platformFor(state, key) : null;
  pointerPreview = null;
  if (!draft) {
    if (!platform) {
      if (id) selected = id;
      announce(`Choose a platform on B${depth}. Use the station tool to build one.`, true);
    } else {
      selected = id;
      draft = { origin: key, points: [coord(LOT[id])], checkpoints: [] };
      announce(`${LOT[id].name} · Tap bends or another platform.`);
    }
    update();
    return;
  }
  if (key === draft.origin && draft.points.length === 1) {
    clearDraft();
    announce('Tunnel draft cleared.');
    update();
    return;
  }
  if (platform && key !== draft.origin) {
    const result = connectTrack(state, draft.origin, key, pathTo(key));
    if (result.ok) {
      selected = id;
      clearDraft();
      announce(`${result.line.name} Line · ${result.line.stops.length} stops · ${money(result.price)}`);
      save();
    } else announce(result.reason, true);
  } else if (pick.cell.x >= 0 && pick.cell.x < WIDTH && pick.cell.y >= 0 && pick.cell.y < HEIGHT) {
    const point = { x: pick.cell.x + .5, y: pick.cell.y + .5 };
    const points = orthogonal(draft.points, point, draft.points.length === 1 ? platformFor(state, draft.origin).axis : 'x');
    if (points.length > draft.points.length) draft.checkpoints.push(draft.points.length);
    draft.points = points;
    announce('Bend pinned · Finish at a platform on this level.');
  }
  update();
}

function bridgePick(id) {
  if (!bridgeOrigin) {
    if (!state.holdings[id]?.footprint) {
      announce('Choose an existing tower for the skybridge.', true);
      return;
    }
    bridgeOrigin = id;
    announce(`${LOT[id].name} · Choose the other tower.`);
  } else if (bridgeOrigin === id) {
    bridgeOrigin = null;
    announce(HELP.bridge);
  } else {
    const result = buildBridge(state, bridgeOrigin, id);
    if (result.ok) {
      bridgeOrigin = null;
      announce(`Level ${result.floor} skybridge opened · ${money(result.price)}`);
      save();
    } else announce(result.reason, true);
  }
  update();
}

function choose(pick) {
  if (stopPick !== null) {
    pickStop(pick);
    return;
  }
  lineView = null;
  armedStop = null;
  if (offer && offer.id !== pick.id) offer = null;
  if (tool === 'track') {
    trackPick(pick);
    return;
  }
  const id = pick.id;
  if (!id) {
    closeSelection();
    return;
  }
  selected = id;
  if (tool === 'bridge') bridgePick(id);
  else if (!state.holdings[id]) announce(siteNeedsClearing(state, id) ?
    'Buy every parcel, then clear the old buildings.' : 'Buy every parcel to build here.');
  else if (siteNeedsClearing(state, id)) announce('Remove the old building to open the site for construction.');
  else if (state.holdings[id].footprint && !depth && (tool === 'select' || tool === 'tower')) announce('Double-tap or use the cutaway icon to enter this tower.');
  else announce(HELP[tool]);
  update();
}

function preview(pick) {
  pointerPreview = null;
  hover = pick.id ?? null;
  if (stopPick !== null) {
    if (pick.id && state.stations[pick.id]) {
      const quote = quoteAddStop(state, stopPick, pick.id);
      pointerPreview = { points: quote.route, valid: !quote.reason, hint: quote.reason || `${LOT[pick.id].name} · ${cost(quote.price)}` };
    }
  } else if (tool === 'track' && draft) {
    const key = pick.id ? platformKey(pick.id, depth) : null;
    if (key && key !== draft.origin && platformFor(state, key)) {
      const points = pathTo(key);
      const quote = quoteTrack(state, draft.origin, key, points);
      pointerPreview = { points, valid: !quote.reason, hint: quote.reason || `${LOT[pick.id].name} · ${quote.length} blocks · ${money(quote.price)}` };
    } else {
      const target = { x: pick.cell.x + .5, y: pick.cell.y + .5 };
      if (target.x >= 0 && target.x < WIDTH && target.y >= 0 && target.y < HEIGHT) {
        pointerPreview = { points: orthogonal(draft.points, target, platformFor(state, draft.origin).axis), valid: true,
          hint: 'Tap to pin a bend or choose a platform.' };
      }
    }
  } else if (tool === 'bridge' && bridgeOrigin && pick.id && pick.id !== bridgeOrigin) {
    const quote = quoteBridge(state, bridgeOrigin, pick.id);
    pointerPreview = { valid: !quote.reason, hint: quote.reason || `Level ${quote.floor} skybridge · ${money(quote.price)}` };
  }
  showMessage();
}

function control(name, glyph, fn, price = 0, unavailable = '', color = '') {
  return { name, glyph, fn, price, unavailable, color };
}

// Lines this station could join at the level shown, unless the offer above already lists them.
function joinControls(id) {
  return stopOptions(state, id).filter(({ line }) => line.depth === depth && !(offer?.id === id && offer.lines.includes(line.id)))
    .map(({ line, quote }) => control(`Add to ${line.name} Line`, 'addStop', () => joinLine(line.id, id), quote.price, quote.reason, COLORS[line.id]));
}

// The transit agency's deal for a station in your own tower: its cost share and the city's and
// state's help around it, in one line.
function partnerControl(id) {
  const station = state.stations[id];
  if (station?.partner) {
    const left = station.partner.total - station.partner.paid;
    return { ...control(`${AGENCY} partner · ${left ? money(left) + ' to come' : 'paid'} · permits −40% · hookups −50% · tax kept 75% within ${STATION_DEAL.reach} blocks`, 'bank', () => {}), active: true };
  }
  return buildControl(id, 'partner', `Partner with ${AGENCY} · ${money(Math.round(stationSpend(state, id) * STATION_DEAL.share))} back over a year · faster permits · cheaper hookups · more tax kept`, 'bank');
}

function buildControl(id, type, name, glyph, option = null) {
  const quote = quoteBuild(state, id, type, option);
  return control(name, glyph, () => finishBuild(id, type, option), quote.price, quote.reason);
}

// A block's parcels: buy them all at once, or one at a time (the holdouts ask more as you go).
const parcelGlyph = parcel => parcel.rival ? 'demolish' : parcel.floors >= 20 ? 'tower' : parcel.floors ? 'smallTower' : 'parking';
function parcelControls(id) {
  const parcels = parcelsOf(state, id);
  const own = new Set(ownedParcels(state, id));
  const left = parcels.length - own.size;
  const all = buildControl(id, 'parcel', left > 1 ? `Buy all ${left} parcels` : 'Buy the block', 'parcel');
  if (parcels.length < 2) return [all];
  return [all, ...parcels.map((parcel, i) => {
    const name = [parcel.name, `${Math.round(parcel.a).toLocaleString()} m²`, parcel.floors ? `${parcel.floors} fl` : ''].filter(Boolean).join(' · ');
    return own.has(i) ? { ...control(`${name} · owned`, 'check', () => {}), active: true } : buildControl(id, 'parcel', name, parcelGlyph(parcel), i);
  })];
}

function actionsFor(id) {
  const property = state.holdings[id];
  const station = state.stations[id];
  if (!property) return parcelControls(id);
  if (siteNeedsClearing(state, id)) return [
    ...(property.reno ? [] : [buildControl(id, 'renovate', 'Renovate and rent it out', 'wrench')]),
    buildControl(id, 'demolish', 'Demolish existing building', 'demolish'),
  ];
  if (tool === 'track') {
    const platform = platformFor(state, platformKey(id, depth));
    if (draft) return [control(draft.points.length > 1 ? 'Undo last bend' : 'Cancel tunnel draft', 'back', () => {
      if (draft.points.length > 1) draft.points.splice(draft.checkpoints.pop());
      else clearDraft();
      pointerPreview = null;
      announce(draft ? 'Choose a bend or another platform.' : HELP.track);
      update();
    })];
    return platform ? [] : [control('Build a platform', 'station', () => setTool('station'))];
  }
  if (tool === 'bridge') return [];
  if (tool === 'station' || depth) {
    if (!station) return [buildControl(id, 'entrance', 'Build street entrance', 'entrance')];
    if (!depth) return [
      control('Open basement 1', 'concourse', () => setDepth(1)),
      buildControl(id, 'parking', 'Build station parking', 'parking'),
      buildControl(id, 'canopy', 'Build covered entrance', 'canopy'),
      buildControl(id, 'elevator', 'Build station elevator', 'lift'),
      partnerControl(id),
    ];
    const level = station.levels[depth];
    if (!level) return [buildControl(id, 'concourse', `Build B${depth} concourse`, 'concourse', { depth }), ...joinControls(id)];
    const escalator = buildControl(id, 'escalator', 'Build escalators', 'escalator', { depth });
    if (level.platform) return [
      ...joinControls(id),
      control('Draw tunnel from this platform', 'rail', () => {
        setTool('track');
        trackPick({ id, cell: LOT[id] });
      }),
      escalator,
      buildControl(id, 'extension', 'Extend platform', 'extension', { depth }),
    ];
    return [
      ...joinControls(id),
      buildControl(id, 'platform', 'Build east–west platform', 'platformX', { depth, axis: 'x' }),
      buildControl(id, 'platform', 'Build north–south platform', 'platformY', { depth, axis: 'y' }),
      escalator,
    ];
  }
  if (property.footprint) return [
    control(`Open ${LOT[id].name} tower`, 'cutaway', () => openTower(id)),
    ...(state.progress.metro ? [control('Build station', 'station', () => setTool('station'))] : []),
  ];
  if (tool === 'tower') return Object.entries(FOOTPRINTS).map(([code, info]) =>
    buildControl(id, 'tower', `${info.name} · up to ${info.floors} floors${info.stars ? ` · needs a ${info.stars}★ tower` : ''}`, info.icon, code));
  return [
    control('Build tower', 'tower', () => setTool('tower')),
    ...(state.progress.metro ? [control('Build station', 'station', () => setTool('station'))] : []),
  ];
}

// The offer to join nearby lines: line, stops after, new tunnel blocks, price, Add and Not now.
function offerRows(id) {
  offerRail = null;
  if (offer?.id !== id) return '';
  return offer.lines.map(lineId => {
    const line = state.lines[lineId];
    const quote = quoteAddStop(state, lineId, id);
    if (quote.reason === 'Already on this line') return '';
    if (quote.reason && quote.reason !== 'Insufficient cash') {
      return `<div class="stop-offer"><i style="background:${COLORS[lineId]}"></i><b>${line.name}</b><small>${quote.reason}</small>` +
        `<button type="button" class="symbol" data-offer-skip="${lineId}" aria-label="Not now" title="Not now">${icon('close')}</button></div>`;
    }
    if (!offerRail && line.depth === depth) offerRail = { points: quote.route, valid: !quote.reason };
    const name = `Add ${LOT[id].name} to ${line.name} Line · ${cost(quote.price)}${quote.reason ? ' · ' + quote.reason : ''}`;
    return `<div class="stop-offer"><i style="background:${COLORS[lineId]}"></i><b>${line.name}</b>` +
      `<span title="Stops">${icon('station')}${line.stops.length + 1}</span>` +
      (quote.blocks ? `<span title="New tunnel blocks">${icon('rail')}+${quote.blocks}</span>` : '') +
      `<button type="button" class="action${quote.reason ? ' unavailable' : ''}" data-offer-add="${lineId}" aria-label="${name}" title="${name}">${icon('addStop')}<span>${cost(quote.price)}</span></button>` +
      `<button type="button" class="symbol" data-offer-skip="${lineId}" aria-label="Not now" title="Not now">${icon('close')}</button></div>`;
  }).join('');
}

// The line panel: its stops (tap twice to take one off) and a button to add a station.
function renderLine(element) {
  const line = state.lines[lineView];
  const full = Math.round(Math.min(1.5, line.load ?? 0) * 100);
  const stops = line.stops.map(key => {
    const { id } = parsePlatform(key);
    const quote = quoteRemoveStop(state, line.id, key);
    const armed = armedStop === key;
    const name = `${LOT[id].name}${quote.reason ? ' · ' + quote.reason : armed ? ' · tap again to remove' : ' · remove stop'}`;
    return `<button type="button" class="stop-chip${armed ? ' armed' : ''}${quote.reason ? ' unavailable' : ''}" data-stop="${key}" aria-label="${name}" title="${name}">${LOT[id].name}${armed ? icon('minus') : ''}</button>`;
  }).join('');
  const signature = JSON.stringify(['line', line.id, line.stops, full, armedStop, stopPick]);
  if (selectionSignature === signature) return;
  selectionSignature = signature;
  element.innerHTML = `<header><i class="line-dot" style="background:${COLORS[line.id]}"></i><h2>${line.name}</h2>` +
    `<small>B${line.depth} · ${line.length} bl · ${full}%</small><button type="button" class="symbol close" aria-label="Close line">${icon('close')}</button></header>` +
    `<div class="stop-list">${stops}<button type="button" class="action${stopPick === line.id ? ' active' : ''}" data-line-add aria-label="Add a stop" title="Add a stop">${icon('addStop')}</button></div>`;
}

function renderSelection() {
  const element = $('selection');
  if (lineView !== null && !state.lines[lineView]) lineView = null;
  element.hidden = !selected && lineView === null;
  if (lineView !== null) {
    offerRail = null;
    renderLine(element);
    return;
  }
  if (!selected) {
    offerRail = null;
    return;
  }
  const lot = LOT[selected];
  const property = state.holdings[selected];
  const stats = towerUse(state, selected);
  const district = NEIGHBORHOODS.find(zone => zone.id === lot.zone);
  nextAction = actionsFor(selected);
  const stat = property?.footprint ? [
    ['home', stats.homes, 'Residents'], ['briefcase', stats.jobs, 'Jobs'],
    ['shop', stats.retail, 'Open shops'], ['power', property.power, 'Powered floors'],
    ['water', property.water, 'Watered floors'], ['lift', liftFloors(property), 'Floors served by lifts'],
  ] : siteNeedsClearing(state, selected) ? [
    ...(existingOf(state, selected).floors ? [['tower', existingOf(state, selected).floors, 'Floors of the tallest building']] : []),
    ['people', existingOf(state, selected).occupants, existingOf(state, selected).rival ? 'Rival tower occupants' : 'Existing occupants'],
    ['demolish', money(removalCost(state, selected)), 'Demolition cost'],
  ] : property ? [] : [
    ['parcel', `${ownedParcels(state, selected).length}/${parcelsOf(state, selected).length}`, 'Parcels owned'],
    ['home', Math.round(lot.demand[0] * 100) + '%', 'Apartment demand'],
    ['briefcase', Math.round(lot.demand[1] * 100) + '%', 'Office demand'],
    ['shop', Math.round(lot.demand[2] * 100) + '%', 'Retail demand'],
    ...(inViewCorridor(selected) ? [['view', `${CORRIDOR_FLOORS} fl`, `Capitol view corridor · ${CORRIDOR_FLOORS} floors max`]] : []),
  ];
  const meta = [district.name, depth ? `B${depth}` : '', property?.footprint ? `${stats.open}/${property.floors.length} fl` : ''].filter(Boolean).join(' · ');
  const offered = offerRows(selected);
  const signature = JSON.stringify([selected, meta, stat, offered, nextAction.map(action => [action.name, action.price, action.unavailable])]);
  if (selectionSignature === signature) return;
  selectionSignature = signature;
  element.innerHTML = `<header><h2>${lot.name}</h2><small>${meta}</small><button type="button" class="symbol close" aria-label="Close selected parcel">${icon('close')}</button></header>` +
    (stat.length ? `<div class="parcel-metrics">${stat.map(([glyph, value, name]) => `<span title="${name}" aria-label="${name} ${value}">${icon(glyph)}${value}</span>`).join('')}</div>` : '') +
    offered +
    (nextAction.length ? `<div class="actions">${nextAction.map((action, index) =>
      `<button class="action${action.unavailable ? ' unavailable' : ''}${action.active ? ' active' : ''}" type="button" data-action="${index}" aria-label="${action.name}" title="${action.name}${action.unavailable ? ' · ' + action.unavailable : ''}"${action.color ? ` style="color:${action.color}"` : ''}>${icon(action.glyph)}${action.price ? `<span>${money(action.price)}</span>` : ''}</button>`
    ).join('')}</div>` : '');
}

function renderNetwork() {
  const full = line => Math.round(Math.min(1.5, line.load ?? 0) * 10) * 10;
  const signature = state.lines.map(line => `${line.stops.length}:${full(line)}`).join(',');
  if (networkSignature === signature) return;
  networkSignature = signature;
  // Lines over 90% full make stations count for less; longer platforms carry more.
  $('network').innerHTML = state.lines.map(line => `<button type="button" data-line="${line.id}" class="${full(line) > 90 ? 'crowded' : ''}" aria-label="${line.name} Line, basement ${line.depth}, ${line.stops.length} stations" title="${line.name} Line · B${line.depth} · ${line.stops.length} stations · ${full(line)}% full"><i style="background:${COLORS[line.id]}"></i>${line.name} <span>${line.stops.length}</span>${full(line) > 90 ? `<span>${icon('people')}${full(line)}%</span>` : ''}</button>`).join('');
}

function update() {
  $('cash').textContent = money(state.cash);
  $('debt').textContent = money(state.debt);
  $('trips').textContent = state.trips.toLocaleString();
  $('month').textContent = String(state.month).padStart(2, '0');
  const hud = `${state.trips} metro trips · ${state.transfers} transfers · ${state.bridgeTrips} skybridge trips`;
  $('trips').parentElement.title = hud;
  // Downtown's street grid is turned 18° from true north.
  $('compass-north').style.transform = `rotate(${map.north().toFixed(1)}deg)`;
  for (const button of all('[data-tool="station"], [data-tool="track"]')) {
    button.classList.toggle('locked', !state.progress.metro);
  }
  if (state.month !== shownMonth) {
    shownMonth = state.month;
    if (state.receipt) {
      monthToast(state.receipt);
      play('month');
    }
  }
  showNews();
  checkStars();
  checkAwards();
  checkGoals();
  renderGoalBar();
  showOver();
  const earnedMetro = !announcedProgress.metro && state.progress.metro;
  const earnedPortfolio = !announcedProgress.portfolio && state.progress.portfolio;
  if (earnedMetro || earnedPortfolio) {
    const notice = earnedMetro ? 'Metro permit earned. Build a station from the city map.' :
      'Portfolio unlocked. You can now start another tower.';
    if (tower.active()) tower.message(notice);
    else announce(notice);
    announcedProgress = { ...state.progress };
    save();
  }
  if (tower.active()) tower.update();
  else renderSelection();
  renderNetwork();
  showMessage();
}

function sparkline(history) {
  if (history.length < 2) return '';
  const values = history.map(item => item.cash);
  const low = Math.min(0, ...values);
  const high = Math.max(1, ...values);
  const x = i => 4 + i * 232 / (values.length - 1);
  const y = value => 52 - (value - low) / (high - low) * 46;
  const zero = low < 0 ? `<line x1="0" x2="240" y1="${y(0)}" y2="${y(0)}" class="zero"/>` : '';
  return `<svg class="spark" viewBox="0 0 240 56" role="img" aria-label="Cash at the end of the last ${values.length} months">${zero}<polyline points="${values.map((value, i) => `${x(i)},${y(value)}`).join(' ')}"/></svg>`;
}

function renderFinance() {
  const forecast = ledger(state);
  const finance = state.finance;
  const rows = [
    ['cash', 'Rent', money(forecast.rent)], ['wrench', 'Upkeep and staff', money(-forecast.operating)],
    ...(forecast.capture ? [['station', 'Value capture', money(forecast.capture)]] : []),
    ...(forecast.grants ? [['bank', `${AGENCY} cost share`, money(forecast.grants)]] : []),
    ...(forecast.partners ? [['people', 'Partners', money(-forecast.partners)]] : []),
    ['debt', 'Loan payment', money(-forecast.principal - forecast.interest)], ['trend', 'Month forecast', money(forecast.net)],
  ];
  const book = portfolio(state);
  const pct = rate => `${(rate * 1200).toFixed(1)}%`;
  const held = loansOf(state).map(loan => {
    const product = LOANS[loan.kind] ?? LOANS.small;
    const quote = quoteRepay(state, loan.id);
    return `<li>${icon(product.icon)}<span>${money(Math.round(loan.balance))}<small>${pct(interestRate(state, loan))} · ${icon('calendar')}${loan.due}</small></span>` +
      `<button type="button" class="action${quote.reason ? ' unavailable' : ''}" data-repay="${loan.id}" aria-label="Repay ${product.name} ${money(Math.round(loan.balance))}" title="Repay ${product.name}${quote.reason ? ' · ' + quote.reason : ''}">${icon('minus')}</button></li>`;
  }).join('');
  const products = Object.entries(LOANS).map(([kind, product]) => {
    const quote = quoteLoan(state, kind, book);
    const rate = product.rate + (70 - finance.credit) * .0004;
    const term = `${product.months / 12}y${product.amort ? '' : ' IO'}`;
    return `<button type="button" class="loan${quote.reason ? ' unavailable' : ''}" data-take="${kind}" aria-label="${product.name}: borrow ${money(product.amount)} at about ${(rate * 100).toFixed(1)}%${quote.reason ? ', ' + quote.reason : ''}" title="${product.name}${quote.reason ? ' · ' + quote.reason : ''}">` +
      `${icon(product.icon)}<strong>${money(product.amount)}</strong><small>${(rate * 100).toFixed(1)}% · ${term}</small></button>`;
  }).join('') + partnersOf(state).map(partner => {
    const quote = quoteBuyout(state, partner.id);
    return `<li>${icon('people')}<span>${money(partner.amount)}<small>${Math.round(partner.share * 100)}% of rent</small></span>` +
      `<button type="button" class="action${quote.reason ? ' unavailable' : ''}" data-buyout="${partner.id}" aria-label="Buy out partner for ${money(quote.amount)}" title="Buy out · ${money(quote.amount)}${quote.reason ? ' · ' + quote.reason : ''}">${icon('minus')}</button></li>`;
  }).join('');
  const partnerQuote = quotePartnerDeal(state);
  const partnerCard = `<button type="button" class="loan${partnerQuote.reason ? ' unavailable' : ''}" data-partner="1" aria-label="Partner: ${money(PARTNER.amount)} for ${PARTNER.share * 100}% of net rent${partnerQuote.reason ? ', ' + partnerQuote.reason : ''}" title="Partner${partnerQuote.reason ? ' · ' + partnerQuote.reason : ''}">` +
    `${icon('people')}<strong>${money(PARTNER.amount)}</strong><small>${PARTNER.share * 100}% of rent</small></button>`;
  const owned = Object.keys(state.holdings).map(id => {
    const property = state.holdings[id];
    const sale = quoteSell(state, id);
    const refi = refiQuote(state, id);
    const refiReason = refi.reason || quoteLoan(state, 'refi', book, { amount: refi.amount, tower: id }).reason;
    const glyph = property.footprint ? FOOTPRINTS[property.footprint].icon : property.reno ? 'wrench' : 'parcel';
    return `<li>${icon(glyph)}<span>${LOT[id].name}<small>${sale.reason ? '' : money(sale.price)}</small></span>` +
      `<button type="button" class="action${refiReason ? ' unavailable' : ''}" data-refi="${id}" aria-label="Refinance ${LOT[id].name}${refi.amount ? ' for ' + money(refi.amount) : ''}" title="Refinance${refi.amount ? ' · ' + money(refi.amount) : ''}${refiReason ? ' · ' + refiReason : ''}">${icon('swap')}</button>` +
      `<button type="button" class="action${sale.reason ? ' unavailable' : ''}" data-sell="${id}" aria-label="Sell ${LOT[id].name}${sale.reason ? '' : ' for ' + money(sale.price)}" title="Sell${sale.reason ? ' · ' + sale.reason : ' · ' + money(sale.price)}">${icon('cash')}</button></li>`;
  }).join('');
  $('statement').innerHTML = `<div class="credit" title="Credit score">${icon('bank')}<strong>${finance.credit}</strong><small>credit · worth ${money(worth(state))}</small></div>` +
    sparkline(finance.history) +
    `<div class="market">${[['home', 'apartments', 0, 'Homes'], ['briefcase', 'offices', 1, 'Offices'], ['shop', 'retail', 2, 'Shops']].map(([glyph, floor, column, name]) =>
      `<span title="${name} market" aria-label="${name} market ${Math.round(market(state, floor) * 100)}%, ${marketTrend(state, column) > 0 ? 'rising' : 'falling'}">${icon(glyph)}${Math.round(market(state, floor) * 100)}%${icon(marketTrend(state, column) > 0 ? 'up' : 'down')}</span>`).join('')}</div>` +
    `<dl>${rows.map(([glyph, name, value]) => `<dt>${icon(glyph)}${name}</dt><dd>${value}</dd>`).join('')}</dl>` +
    (finance.missed ? `<p class="warn">${icon('frown')} ${finance.missed}/3 missed payments</p>` : '') +
    (held ? `<ul class="held" aria-label="Your loans">${held}</ul>` : '') +
    `<div class="loans" aria-label="Loans on offer">${products}${partnerCard}</div>` +
    (owned ? `<ul class="held owned" aria-label="What you own">${owned}</ul>` : '');
}

function showFinance() {
  $('finance-note').textContent = '';
  renderFinance();
  $('finance-dialog').showModal();
}

$('finance-dialog').addEventListener('click', event => {
  const button = event.target.closest('[data-take], [data-repay], [data-partner], [data-buyout], [data-refi], [data-sell]');
  if (!button) return;
  const { take, repay: loan, partner, buyout: deal, refi, sell } = button.dataset;
  if (sell && !button.dataset.confirm) {
    // Selling can't be undone: the first tap arms the button, the second sells.
    button.dataset.confirm = '1';
    button.classList.add('armed');
    $('finance-note').textContent = `Tap again to sell ${LOT[sell].name} for ${money(quoteSell(state, sell).price)}`;
    return;
  }
  const result = take ? borrowLoan(state, take) : loan ? repay(state, loan) : partner ? partnerDeal(state) :
    deal ? buyout(state, deal) : refi ? refinance(state, refi) : sellLot(state, sell);
  if (result.ok) {
    play('lease');
    save();
  }
  $('finance-note').textContent = result.ok ? '' : result.reason;
  renderFinance();
  update();
});

function monthToast(receipt) {
  const toast = $('month-toast');
  toast.innerHTML = `<strong class="${receipt.net < 0 ? 'neg' : ''}">${receipt.net >= 0 ? '+' : ''}${money(receipt.net)}</strong>` +
    `<span title="Rent">${icon('cash')}${money(receipt.rent)}</span><span title="Upkeep and staff">${icon('wrench')}${money(-receipt.operating)}</span>` +
    `<span title="Loan payment">${icon('debt')}${money(-receipt.principal - receipt.interest)}</span>`;
  toast.setAttribute('aria-label', `Month ${receipt.month} closed at ${money(receipt.net)}`);
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 5200);
}

// A failed inspection or a tower the city closed stops the clock and says which tower, with a
// button straight to it.
function inspectionEvent(item) {
  const dialog = $('event-dialog');
  if (dialog.open) return;
  const name = LOT[item.id]?.name ?? 'Your tower';
  speed = 0;
  press('speed', speed);
  $('event-title').textContent = item.event === 'closed' ? `City closed ${name}` : `${name} failed inspection`;
  $('event-facts').innerHTML = (item.event === 'closed'
    ? [['frown', 'No rent until it reopens'], ['wrench', 'Fix and reopen in Utilities']]
    : [['frown', `${item.fails}/3 failed`], ['wrench', `${item.condition}% condition · needs 50%`], ['calendar', `Next inspection month ${item.due}`]])
    .concat(item.fine ? [['cash', `${money(item.fine)} fine`]] : [])
    .map(([glyph, text]) => `<span>${icon(glyph)}${text}</span>`).join('');
  dialog.dataset.lot = item.id;
  dialog.returnValue = '';
  dialog.showModal();
  play('warn');
}

function showNews() {
  if (!state.news.length) return;
  const items = state.news.splice(0);
  const event = items.find(item => item.event && state.holdings[item.id]);
  if (event) inspectionEvent(event);
  const last = items.at(-1);
  const text = items.length > 1 ? `${last.text} · +${items.length - 1} more` : last.text;
  if (tower.active()) tower.message(text, last.warn);
  else announce(text, last.warn);
  if (items.some(item => item.warn)) play('warn');
}

// The bar above the message: the first three steps in a new game, then the next milestone on each track.
let goalSignature = '';
function renderGoalBar() {
  const bar = $('goal-bar');
  const owned = Object.values(state.holdings);
  const steps = [['parcel', owned.length > 0, 'Buy a lot'], ['tower', owned.some(property => property.footprint), 'Build a tower'],
    ['key', MEASURES.leased(state) > 0, 'Sign a tenant']];
  const items = !steps.every(step => step[1]) ? steps.map(([glyph, done, name]) => [glyph, done ? '✓' : '', name, done]) :
    nextMilestones(state).map(({ track, value, target }) => [track.icon, `${short(value, track.money)}/${short(target, track.money)}`, track.name, false]);
  const html = items.map(([glyph, value, name, done]) =>
    `<span class="${done ? 'done' : ''}" title="${name}" aria-label="${name}${value ? ' ' + value : ''}">${icon(glyph)}${value ? `<b>${value}</b>` : ''}</span>`).join('');
  if (goalSignature !== html) bar.innerHTML = goalSignature = html;
  bar.hidden = !items.length;
}

// A milestone reached flashes once; the game carries on.
function checkGoals() {
  const fresh = checkMilestones(state);
  if (!fresh.length) return;
  flash(fresh.map(({ track, target }) => `${icon(track.icon)}${short(target, track.money)}`).join(''),
    `Milestone: ${fresh.map(({ track, target }) => `${track.name} ${short(target, track.money)}`).join(', ')}`);
  play('star');
  save();
}

function renderMenu() {
  const got = AWARDS.filter(award => earned.includes(award.id)).length;
  const awards = AWARDS.map(award => `<span class="${earned.includes(award.id) ? 'got' : ''}" title="${award.name}" aria-label="${award.name}${earned.includes(award.id) ? ', earned' : ''}">${icon(award.icon)}</span>`).join('');
  $('how-equity').textContent = money(state.mode?.equity ?? 250000);
  $('menu').innerHTML =
    `<div class="settings"><div><button type="button" class="chip" id="home">${icon('grid')}Cities</button>` +
      `<button type="button" class="chip${soundOn() ? ' on' : ''}" id="sound" aria-pressed="${soundOn()}">${icon('sound')}Sound</button>` +
      `<button type="button" class="chip start" id="restart">${icon('plus')}New game</button>` +
      `<button type="button" class="chip wipe" id="wipe" title="Reset local save">${icon('trash')}Reset</button></div></div>` +
    `<h3 aria-label="Awards ${got} of ${AWARDS.length}">${icon('trophy')}<small>${got}/${AWARDS.length}</small></h3><div class="awards">${awards}</div>`;
}

function startGame(next) {
  state = next;
  announcedProgress = { ...state.progress };
  shownMonth = state.month;
  lastStars = {};
  $('month-toast').hidden = true;
  tower.close();
  selected = null;
  keyboard = null;
  hover = null;
  setTool('select');
  setDepth(0, { quiet: true });
  map.reset();
  announce('Choose a parcel for your first tower.');
  save();
  update();
}

let flashTimer = null;
function flash(html, label) {
  const toast = $('flash-toast');
  toast.innerHTML = html;
  toast.setAttribute('aria-label', label);
  toast.hidden = false;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

function checkAwards() {
  const fresh = newAwards(state, earned);
  if (!fresh.length) return;
  earned = [...earned, ...fresh.map(award => award.id)];
  writeJSON(AWARDS_KEY, earned);
  flash(fresh.map(award => `${icon(award.icon)}${award.name}`).join(''), `Award: ${fresh.map(award => award.name).join(', ')}`);
  play('award');
}

function checkStars() {
  for (const [id, property] of Object.entries(state.holdings)) {
    if (!property.footprint) continue;
    const stars = property.operations.stars ?? 0;
    if (lastStars[id] !== undefined && stars > lastStars[id]) {
      flash(`${icon('star')}${LOT[id].name} ${stars}★`, `${LOT[id].name} is now rated ${stars} stars`);
      play('star');
    }
    lastStars[id] = stars;
  }
}

function showOver() {
  if (!state.over || $('over-dialog').open) return;
  const towers = Object.values(state.holdings).filter(property => property.footprint);
  const best = towers.reduce((top, property) => Math.max(top, property.operations.stars ?? 0), 0);
  $('over-title').textContent = state.over.reason === 'inspections' ? 'The city closed your tower' : 'The bank foreclosed';
  $('over-stats').innerHTML = [['calendar', state.over.month, 'Months'], ['tower', towers.length, 'Towers'],
    ['star', `${best}★`, 'Best rating'], ['people', state.trips, 'Metro trips']]
    .map(([glyph, value, name]) => `<span title="${name}" aria-label="${name} ${value}">${icon(glyph)}<strong>${value}</strong></span>`).join('');
  $('over-dialog').showModal();
}

function cameraMove(command) {
  if (command === 'left' || command === 'right') {
    map.rotate(command === 'left' ? -1 : 1);
    rotated();
  }
  if (command === 'in' || command === 'out') map.zoom(command === 'in' ? 1.27 : 1 / 1.27);
  if (command === 'reset') map.reset();
  update();
}

// The rotate buttons glow until the player has turned the map once.
function rotated() {
  document.querySelector('.camera')?.classList.remove('hint');
  try {
    localStorage.setItem('austin-below:rotated', '1');
  } catch {}
}
try {
  if (!localStorage.getItem('austin-below:rotated')) document.querySelector('.camera')?.classList.add('hint');
} catch {}

$('selection').addEventListener('click', event => {
  if (event.target.closest('.close')) closeSelection();
  const action = event.target.closest('[data-action]');
  if (action) nextAction[Number(action.dataset.action)]?.fn();
  const add = event.target.closest('[data-offer-add]');
  if (add && offer) joinLine(Number(add.dataset.offerAdd), offer.id);
  const skip = event.target.closest('[data-offer-skip]');
  if (skip && offer) {
    declined.add(`${offer.id}:${skip.dataset.offerSkip}`);
    offer.lines = offer.lines.filter(line => line !== Number(skip.dataset.offerSkip));
    if (!offer.lines.length) offer = null;
    update();
  }
  const stop = event.target.closest('[data-stop]');
  if (stop && lineView !== null) {
    if (armedStop === stop.dataset.stop) dropStop(lineView, stop.dataset.stop);
    else {
      armedStop = stop.dataset.stop;
      const reason = quoteRemoveStop(state, lineView, armedStop).reason;
      if (reason) armedStop = null;
      announce(reason || `${LOT[parsePlatform(stop.dataset.stop).id].name} · Tap again to remove`, Boolean(reason));
      update();
    }
  }
  if (event.target.closest('[data-line-add]') && lineView !== null) {
    stopPick = stopPick === lineView ? null : lineView;
    armedStop = null;
    if (stopPick !== null) setDepth(state.lines[stopPick].depth, { quiet: true });
    announce(stopPick !== null ? `${state.lines[stopPick].name} · Pick a station` : HELP[tool]);
    update();
  }
});
$('network').addEventListener('click', event => {
  const button = event.target.closest('[data-line]');
  if (!button) return;
  const line = state.lines[Number(button.dataset.line)];
  const reopen = lineView === line.id;
  selected = null;
  offer = null;
  armedStop = null;
  stopPick = null;
  lineView = reopen ? null : line.id;
  setDepth(line.depth);
  announce(`${line.name} Line · B${line.depth} · ${line.stops.length} stations`);
  update();
});
for (const button of all('[data-tool]')) button.addEventListener('click', () => setTool(button.dataset.tool));
for (const button of all('[data-depth]')) button.addEventListener('click', () => setDepth(Number(button.dataset.depth)));
for (const button of all('[data-camera]')) button.addEventListener('click', () => cameraMove(button.dataset.camera));
for (const button of all('[data-speed]')) button.addEventListener('click', () => {
  speed = Number(button.dataset.speed);
  press('speed', speed);
});
for (const id of ['finance', 'loan']) $(id).addEventListener('click', showFinance);
$('over-dialog').addEventListener('close', () => {
  if ($('over-dialog').returnValue === 'home') {
    goHome();
    return;
  }
  $('restart-dialog').returnValue = 'reset';
  $('restart-dialog').dispatchEvent(new Event('close'));
});
$('xray').addEventListener('click', () => {
  xray = !xray;
  if (xray && !depth) setDepth(1, { quiet: true });
  $('xray').setAttribute('aria-pressed', String(xray));
  announce(xray ? 'Other track levels are visible as dashed lines.' : 'Only the selected track level is visible.');
});
// Back to the main menu, saving first.
function goHome() {
  save();
  location.assign(location.pathname);
}

$('help').addEventListener('click', () => {
  renderMenu();
  $('help-dialog').showModal();
});
$('menu').addEventListener('click', event => {
  const target = event.target.closest('button');
  if (!target) return;
  if (target.id === 'home') {
    goHome();
    return;
  }
  if (target.id === 'sound') {
    setSound(!soundOn());
    play('lease');
  } else if (target.id === 'wipe') {
    $('help-dialog').close();
    $('wipe-dialog').returnValue = 'cancel';
    $('wipe-dialog').showModal();
    return;
  } else if (target.id === 'restart') {
    $('help-dialog').close();
    $('restart-dialog').returnValue = 'cancel';
    $('restart-dialog').showModal();
    return;
  }
  renderMenu();
});
$('wipe-dialog').addEventListener('close', () => {
  if ($('wipe-dialog').returnValue !== 'wipe') {
    renderMenu();
    $('help-dialog').showModal();
    return;
  }
  wiped = true;
  try { resetLocal(localStorage); } catch { /* Storage may be disabled. */ }
  location.replace(location.pathname);
});
$('event-dialog').addEventListener('close', () => {
  const id = $('event-dialog').dataset.lot;
  if ($('event-dialog').returnValue !== 'go' || !state.holdings[id]?.footprint) return;
  openTower(id);
  tower.openPanel('services');
});
$('restart-dialog').addEventListener('close', () => {
  if ($('restart-dialog').returnValue !== 'reset') return;
  startGame(newSandbox(readSettings(store)));
});

const at = event => {
  const rect = canvas.getBoundingClientRect();
  return { x: event.clientX - rect.left, y: event.clientY - rect.top };
};
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const span = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

canvas.addEventListener('pointerdown', event => {
  if (event.button !== 0 && event.pointerType === 'mouse') return;
  const point = at(event);
  keyboard = null;
  pointers.set(event.pointerId, point);
  canvas.setPointerCapture(event.pointerId);
  if (pointers.size === 1) gesture = { start: point, moved: false };
  else if (pointers.size === 2 && gesture) {
    gesture.moved = true;
    gesture.twist = 0;
  }
});

canvas.addEventListener('pointermove', event => {
  const point = at(event);
  if (!pointers.has(event.pointerId)) {
    if (!pointers.size) preview(map.pick(point.x, point.y, depth));
    return;
  }
  const previous = pointers.get(event.pointerId);
  if (pointers.size === 2) {
    const other = [...pointers].find(([id]) => id !== event.pointerId)[1];
    const before = midpoint(previous, other);
    const after = midpoint(point, other);
    map.pan(after.x - before.x, after.y - before.y);
    map.zoom(span(point, other) / Math.max(1, span(previous, other)), after.x, after.y);
    // A two-finger twist turns the map a quarter at a time.
    if (gesture) {
      let turn = Math.atan2(point.y - other.y, point.x - other.x) - Math.atan2(previous.y - other.y, previous.x - other.x);
      if (turn > Math.PI) turn -= 2 * Math.PI;
      if (turn < -Math.PI) turn += 2 * Math.PI;
      gesture.twist = (gesture.twist ?? 0) + turn;
      if (Math.abs(gesture.twist) > .75) {
        map.rotate(gesture.twist > 0 ? 1 : -1);
        rotated();
        gesture.twist = 0;
        update();
      }
    }
  } else if (pointers.size === 1 && gesture) {
    if (span(point, gesture.start) > 7) gesture.moved = true;
    if (gesture.moved) {
      map.pan(point.x - previous.x, point.y - previous.y);
      canvas.classList.add('grabbing');
      pointerPreview = null;
    }
  }
  pointers.set(event.pointerId, point);
});

function endPointer(event, cancelled) {
  const tracked = pointers.delete(event.pointerId);
  if (!tracked || pointers.size) return;
  canvas.classList.remove('grabbing');
  if (!cancelled && gesture && !gesture.moved) {
    const point = at(event);
    // A second tap on the same spot reaches the lot behind the tower in front.
    const picked = map.pick(point.x, point.y, depth, { cycle: tool !== 'track' });
    const now = performance.now();
    const canOpen = !depth && ['select', 'tower'].includes(tool) && state.holdings[picked.id]?.footprint;
    if (canOpen && lastMapTap?.id === picked.id && now - lastMapTap.time < 420 && span(point, lastMapTap.point) < 36) {
      openTower(picked.id);
    } else {
      lastMapTap = canOpen ? { id: picked.id, time: now, point } : null;
      choose(picked);
    }
  } else lastMapTap = null;
  gesture = null;
}
canvas.addEventListener('pointerup', event => endPointer(event, false));
canvas.addEventListener('pointercancel', event => endPointer(event, true));
canvas.addEventListener('pointerleave', () => {
  if (!pointers.size) {
    hover = null;
    pointerPreview = null;
    showMessage();
  }
});
canvas.addEventListener('wheel', event => {
  event.preventDefault();
  const point = at(event);
  map.zoom(Math.exp(-Math.max(-70, Math.min(70, event.deltaY)) * .006), point.x, point.y);
}, { passive: false });

document.addEventListener('keydown', event => {
  if (event.repeat || document.querySelector('dialog[open]') || event.altKey || event.metaKey || event.ctrlKey) return;
  const key = event.key.toLowerCase();
  if (tower.active()) {
    if (key === 'escape') returnCity();
    return;
  }
  const shortcut = TOOLS[Number(key) - 1];
  if (shortcut) setTool(shortcut);
  if (key === 'q' || key === 'e') cameraMove(key === 'q' ? 'left' : 'right');
  if (key === '=' || key === '+' || key === '-') cameraMove(key === '-' ? 'out' : 'in');
  if (key === 'escape') closeSelection();
  if (event.target !== canvas) return;
  const shift = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
  if (shift || key === 'enter' || key === ' ') {
    event.preventDefault();
    keyboard ??= { ...START };
    if (shift) {
      // Arrows move the same way on screen whichever way the map is turned.
      const [dx, dy] = [shift, [-shift[1], shift[0]], [-shift[0], -shift[1]], [shift[1], -shift[0]]][map.camera.quarter];
      keyboard.x = Math.max(0, Math.min(WIDTH - 1, keyboard.x + dx));
      keyboard.y = Math.max(0, Math.min(HEIGHT - 1, keyboard.y + dy));
    }
    const site = parcelAt(keyboard.x, keyboard.y)?.id;
    if (shift) preview({ id: site, cell: keyboard });
    else choose({ id: site, cell: keyboard });
  }
});

window.addEventListener('pagehide', save);
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });

function frame(now) {
  const delta = Math.min(.10, (now - lastTime) / 1000);
  lastTime = now;
  if (speed && !document.querySelector('dialog[open]')) {
    accumulator += delta * speed;
    while (accumulator >= .10) {
      tickSandbox(state, .10);
      accumulator -= .10;
    }
  }
  if (tower.active()) tower.draw();
  else map.draw(state, { selected: bridgeOrigin ?? selected, depth, hover, keyboard, xray, land: tool === 'parcel', railOrigin: draft?.origin,
    rail: pointerPreview?.points ?? draft?.points ?? offerRail?.points, railValid: pointerPreview?.valid ?? offerRail?.valid ?? true });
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

press('speed', speed);
updateProgress(state);
// Phones start closer in, by as much as the map has grown past its first 17 x 28 blocks.
if (matchMedia('(max-width: 600px)').matches) map.camera.zoom = 1.55 * (WIDTH + HEIGHT) / 45;
update();
// A new game is saved at once, so a reload carries it on rather than starting again.
if (params.has('new')) {
  save();
  params.delete('new');
  history.replaceState(null, '', `${location.pathname}?${params}`);
}
// ?tower=<lot> opens one of your towers straight away, for links and tests.
// The lot id is taken from your own holdings, never straight from the address.
const askedTower = Object.keys(state.holdings).find(id => id === params.get('tower'));
if (askedTower && state.holdings[askedTower].footprint) openTower(askedTower);
requestAnimationFrame(frame);
