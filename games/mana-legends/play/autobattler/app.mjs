import { rememberFight, historyPanel } from './history.mjs';
import { creatureMedal } from './mastery.mjs';
import { browserStorage } from './storage.mjs';
import { BONDS, formation } from './bonds.mjs';
import { ARTISTS } from './artists.mjs';
import { payloadFromRun, runHasProgress } from './balance.mjs';
import { cardSentence, describeCard } from './cardtext.mjs';
import { COMMANDERS, commanderById, planStatus } from './commanders.mjs';
import { tokenCard } from './tokens.mjs';
import { bossMoveById } from './bosses.mjs';
import { BARGAIN_ROUNDS, bargainById, bargainFor, bargainShort } from './bargains.mjs';
import { installDrag } from './drag.mjs';
import { ARTIFACTS, MAX_ARTIFACTS, artifactById, isEquipment, relicIncome } from './artifacts.mjs';
import {
  BOSS_ROUND, ELITE_REWARD, ELITE_ROUNDS, FAMILIAR_WEIGHT, SHOWDOWN_ROUND, applyOpponent, bargainOffered, bargainTaken, chooseBargain, chooseElite, eliteOffered, buy, buyXp, chooseCommander, equip as equipGear, fight, fillBoard, incomePreview, levelCost, nextRound, pickArtifact, pickEvolution, place, recall, reroll,
  dailyKey, dailyRun, dailySeed, relicsOf, rerollCost, restart, sell, runBoard, streakSummary, toggleLock, unequip,
  useAiOpponent,
} from './economy.mjs';
import { bossPreview, ROUND_TITLES } from './encounters.mjs';
import { PLANES, planeById, planeFor, planeLabel } from './planes.mjs';
import { lineupCards } from './lineup.mjs';
import { COLOR_SHORT, COMMANDER_GUIDE, DIFFICULTY, EFFECT_LOOK, HOW_TO, ROLE_SHORT } from './guide.mjs';
import { GUIDE_ART, WHEEL, wheelLines } from './art.mjs';
import { comboReport, evolutionReport, fightInsights } from './insights.mjs';
import { EVOLUTIONS, EVOLUTION_ROUNDS, evolutionById } from './evolutions.mjs';
import {
  ACHIEVEMENTS, ARENA_UNLOCKS, COMMANDER_UNLOCKS, COSMETICS, GATE, MASTERY_REWARDS, RARITIES, arenaOpen, commanderItem, commanderOwned, cosmeticById, equip,
  markRevealed, masteryLevel, noteFight, noteRun, openProfile, playerLevel, pullGate, setTutorial, settleRun, titleName, titlesFromMastery, unlockProgress, writeProfile,
} from './profile.mjs';
import { COLORS, ECONOMY, MAX_LEVEL, TRAIT_TABLE, UNITS, baseStats, capFor, cardById, rowName, sellValue, shopOdds, xpProgress } from './roster.mjs';
import { fieldChanges, roleOf, shopHints } from './roles.mjs';
import { dismissCoach, openSave, randomSeed, updateSettings, writeSave } from './save.mjs';
import { rewardFlight } from './tally.mjs';
import { BOARD_SKINS, boardSkin } from './boards.mjs';
import { fetchLeaderboard, fetchOpponent, postSnapshot, saveDisplayName, sendBalance, serverOff, submitResult } from './remote.mjs';
import { fieldCell, previewUnit } from './simulate.mjs';
import { makeFlask } from './flask.mjs';
import { makeUpdateWatcher } from './updates.mjs';
import { makeSound } from './sound.mjs';
import { buzz, chainCall, countUp, flipShop, flyCard, introSteps, killChain, playBanner, pulseClass, resultStep, showCallout, stepPitch } from './feel.mjs'; // game feel hooks
import { teamTraits } from './traits.mjs';
import { SHORTCUTS, boardCount, damageReport, shortcutFor, spellCharge } from './view.mjs';
import { arenaById, arenaForPlane, ARENAS } from '../arena/arena-list.mjs';
import { QUALITIES, autoQuality, clampedCores, mayRise, readAutoState, writeAutoLite } from '../arena/perf.mjs';
import { icon } from './icons.mjs';
import { wireFullscreen } from './fullscreen.mjs';

const audio = makeSound();
// Cues with a vibration pattern also buzz the phone (Settings > Vibration).
// Skipping a fight replays its events at once, so nothing buzzes then.
const HAPTIC_OF = Object.freeze({ buy: 'buy', sell: 'sell', merge: 'merge', upgrade: 'upgrade', levelup: 'levelup', fight: 'fight', crit: 'crit', chain: 'chain',
  'round-win': 'win', 'round-loss': 'loss', victory: 'victory', defeat: 'defeat', 'defeat-hit': 'life', 'boss-hit': 'crit' });
let skipping = false;
const sound = Object.assign(Object.create(audio), {
  play(key, options) {
    audio.play(key, options);
    if (HAPTIC_OF[key] && !skipping) buzz(HAPTIC_OF[key], state?.settings?.vibrate !== false);
  },
});
const $ = selector => document.querySelector(selector);
const main = $('#main');
const toast = $('#toast');
const settings = $('#settings');
const panelDialog = $('#panel-dialog');
const canvas = $('#arena');
const wrap = $('#arena-wrap');
const cellsLayer = $('#cells');
const overlay = $('#overlay');
const benchNode = $('#bench');
const infoNode = $('#info');
const resultsNode = $('#results');
const battleBar = $('#battle-bar');
let state = openSave(browserStorage);
let profile = openProfile(browserStorage, randomSeed());
let selected = null;
let lastPlacement = null;
// An enemy creature, shop offer or commander being looked at. Display only.
let inspected = null;
let playing = false, freshPlayback = false, simulationMs = 0;
const timeSimulation = ms => { simulationMs = ms; };
const arenaStats = () => arena ? { ...arena.stats(), simulationMs } : null;
let screen = 'game';
let pickMode = 'expedition';
let pickId = 'edgar-markov';
let sought = '';
let seekTries = 0;
let seekTimer = 0;
let lastRewards = null;
let lastInsights = null;
let tutorialAck = new Set();
// Equipment lifted from the rack by a tap: the next creature tapped wears it.
let gearPicked = null;
// The Cache opens by itself once per round that has one.
let cacheSeen = '';
// The commander's evolution offer opens by itself once too.
let evolutionSeen = '';
const meters = { A: null, B: null };
let metersDirty = true;
const spellArt = new Map();
const spellIcons = { breath: 'flame', thirst: 'skull', proliferate: 'leaf', outburst: 'star', courage: 'swords', fling: 'shard' };
applyAudioSettings();

// replaceChildren() turns null into the text "null", so drop empty slots first.
function fill(node, ...kids) { node.replaceChildren(...kids.flat().filter(kid => kid != null && kid !== false)); return node; }

function el(tag, attrs = {}, ...kids) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key.startsWith('on')) node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === 'disabled' || key === 'checked') node[key] = !!value;
    else node.setAttribute(key, value === true ? '' : String(value));
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    node.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return node;
}

// Short words that show only where there is room (PC, tablet on its side);
// phones keep 2.13.2's icons and numbers. Screen readers already hear these
// words through each control's label, so the copies stay aria-hidden.
// The breakpoint is WIDE in features.css.
function wide(tag, ...kids) { return el(tag, { class: 'wide', 'aria-hidden': 'true' }, ...kids); }

// ----- mana flask -----
// The HUD flask fills with your mana. When mana is gained, blue blips fly from
// where it came from (a sold creature, your commander for round income) and
// the flask's count ticks up as each one lands.
const flask = makeFlask($('#mana-flask'), { capacity: ECONOMY.interestStep * ECONOMY.interestMax, step: ECONOMY.interestStep, reducedMotion: () => !motionOn() });
let flaskReady = false, manaShown = null, manaFlight = 0;
const manaBlips = new Set();
function screenPoint(local) {
  const rect = $('#arena').getBoundingClientRect();
  return { x: rect.left + local.x, y: rect.top + local.y };
}
function rectCenter(node) {
  const rect = node?.getBoundingClientRect();
  return rect && rect.width ? { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } : null;
}
// Where a mana gain between two states came from, as a screen point.
function manaSource(before, after) {
  const kept = new Set([...after.board, ...after.bench].map(unit => unit.instanceId));
  const sold = [...before.board, ...before.bench].find(unit => !kept.has(unit.instanceId));
  if (sold) {
    const slot = rectCenter(document.querySelector('[data-drag="unit:' + sold.instanceId + '"]'));
    if (slot) return slot;
    const onBoard = before.board.find(unit => unit.instanceId === sold.instanceId);
    if (onBoard && arena) {
      const cell = fieldCell('A', onBoard.col, onBoard.row);
      const rect = arena.cellRect(cell.x, cell.y);
      return screenPoint({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    }
  }
  if (arena && screen === 'game') {
    const point = arena.commanderPoint('A');
    const local = screenPoint({ x: point.x, y: point.y + 60 });
    if (local.x > 0 && local.y > 0 && local.x < innerWidth && local.y < innerHeight) return local;
  }
  return rectCenter($('#shop')) || { x: innerWidth / 2, y: innerHeight * .6 };
}
// A new round's mana from Sol Ring flies out of the ring on its plinth.
function solRingShare(before, after, gained) {
  if (!arena || screen !== 'game' || before.phase !== 'resolve' || after.phase !== 'shop') return null;
  const amount = Math.min(gained, relicIncome(relicsOf(after)));
  const point = amount > 0 ? arena.artifactPoint?.('A', 'sol-ring') : null;
  return point ? { from: screenPoint(point), amount } : null;
}
// The HUD's mana: the number shows; " mana" is read aloud (the flask is the icon).
function showMana(amount) { fill($('#hud-mana'), String(amount), el('span', { class: 'sr-only wide-show' }, ' mana')); }
function settleMana() {
  manaFlight += 1;
  for (const node of manaBlips) node.remove();
  manaBlips.clear();
  if (manaShown !== null) { manaShown = null; showMana(state.mana); flask.set(state.mana); }
}
// sources: [{ from, amount }], or one screen point with `amount`.
function flyMana(sources, amount, start) {
  settleMana();
  const target = rectCenter($('#mana-flask'));
  const list = (Array.isArray(sources) ? sources : [{ from: sources, amount }]).filter(source => source.from && source.amount > 0);
  if (!target || !motionOn() || !list.length) return;
  const flight = manaFlight;
  // Split each source's amount over its blips so their sum is exact.
  const plan = list.flatMap(source => {
    const n = Math.min(source.amount, 10);
    return Array.from({ length: n }, (_, i) => ({ from: source.from, worth: Math.floor(source.amount * (i + 1) / n) - Math.floor(source.amount * i / n) }));
  });
  const count = plan.length;
  manaShown = start;
  showMana(manaShown);
  let landed = 0, lastSound = 0;
  for (let i = 0; i < count; i++) {
    const { from, worth } = plan[i];
    const blip = el('i', { class: 'mana-blip', 'aria-hidden': 'true' });
    document.body.append(blip);
    manaBlips.add(blip);
    const jitter = { x: (Math.random() - .5) * 40, y: (Math.random() - .5) * 24 };
    const start0 = { x: from.x + jitter.x, y: from.y + jitter.y };
    // Arc up and over, but keep the whole path on screen: the flask sits
    // in the top bar, so an arc above it would leave the viewport.
    const lift = Math.max(36, Math.min(start0.y, target.y) - 50 - Math.random() * 70);
    const control = { x: start0.x + (target.x - start0.x) * (.2 + Math.random() * .3) + (Math.random() - .5) * 140, y: lift };
    const delay = i * 75, duration = 620 + Math.random() * 180;
    const began = performance.now() + delay;
    blip.style.transform = 'translate(' + start0.x + 'px,' + start0.y + 'px) scale(0)';
    let trailTick = 0;
    const tick = now => {
      if (flight !== manaFlight) return;
      const p = Math.max(0, Math.min(1, (now - began) / duration));
      const e = p < .5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      const x = (1 - e) ** 2 * start0.x + 2 * (1 - e) * e * control.x + e * e * target.x;
      const y = (1 - e) ** 2 * start0.y + 2 * (1 - e) * e * control.y + e * e * target.y;
      const scale = p <= 0 ? 0 : p < .15 ? p / .15 * 1.25 : 1.25 - p * .45;
      blip.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + scale + ')';
      if (p > 0 && p < .95 && ++trailTick % 2 === 0) {
        const dot = el('i', { class: 'mana-trail', 'aria-hidden': 'true', style: 'transform:translate(' + x + 'px,' + y + 'px)' });
        document.body.append(dot);
        manaBlips.add(dot);
        dot.animate([{ opacity: .8, transform: dot.style.transform + ' scale(1)' }, { opacity: 0, transform: dot.style.transform + ' scale(.2)' }], { duration: 320, easing: 'ease-out' }).onfinish = () => { dot.remove(); manaBlips.delete(dot); };
      }
      if (p < 1) { requestAnimationFrame(tick); return; }
      blip.remove();
      manaBlips.delete(blip);
      manaShown = (manaShown ?? start) + worth;
      showMana(manaShown);
      flask.set(manaShown);
      flask.drop(.3 + Math.random() * .4, 1 + worth * .15);
      const box = $('#mana-box');
      box.classList.remove('gain'); void box.offsetWidth; box.classList.add('gain');
      if (now - lastSound > 60) { sound.play('mana'); lastSound = now; }
      landed += 1;
      if (landed === count) { manaShown = null; showMana(state.mana); flask.set(state.mana); }
    };
    requestAnimationFrame(tick);
  }
}

// The reload banner for a new deploy (wired up near the end of this file).
let updateReady = null, updateDismissed = null;
function renderUpdate() {
  const banner = $('#update-banner');
  const show = !!updateReady && updateDismissed !== updateReady.build && !playing;
  if (show) $('#update-title').textContent = updateReady.version ? 'Update ' + updateReady.version : 'Update ready';
  if (banner.hidden === !show) return;
  banner.hidden = !show;
  if (show) sound.play('ability');
}

function motionOn() {
  return state.settings.motion && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
function applyAudioSettings() {
  sound.setVolume((state.settings.volume ?? 70) / 100);
  sound.setMusicVolume((state.settings.music ?? 45) / 100);
  sound.setEnabled(state.settings.sound);
}

let toastTimer = 0;
function say(message, tone = 'info') {
  clearTimeout(toastTimer);
  toast.textContent = message || '';
  toast.dataset.tone = tone;
  toast.classList.toggle('show', !!message);
  if (message) toastTimer = setTimeout(() => toast.classList.remove('show'), tone === 'error' ? 3200 : 2600);
}

// Words for screen readers only, for things the screen shows as pictures.
function announce(message) {
  const node = $('#sr-status');
  if (!node) return;
  node.textContent = '';
  requestAnimationFrame(() => { node.textContent = message; });
}
function persist(next) {
  state = next;
  writeSave(browserStorage, state);
}
function saveProfile(next) {
  profile = next;
  writeProfile(browserStorage, profile);
}
const practice = () => state.mode === 'practice';
// Practice and the daily expedition never touch the server: no recorded rivals, no posts.
const offline = (run = state) => run?.mode === 'practice' || !!run?.daily;

// ----- the 3D arena -----
let arena = null;
function currentArena() {
  const id = profile.cosmetics.arena;
  return arenaOpen(profile, id) ? id : 'dominaria';
}
// The battlefield on screen: during a run, the plane the run visits (unless
// Settings turns plane battlefields off); in the menus, the one you picked.
function fieldArena() {
  if (screen === 'game' && state.settings.planeField !== false) return arenaForPlane(state.plane) || currentArena();
  return currentArena();
}
// The screen band the field is framed in: below the HUD, above the tray.
// Phones held upright: matches portrait.css.
const uprightQuery = window.matchMedia('(orientation: portrait) and (max-width: 600px)');
// The band is in the canvas's own coordinates, as the camera frames it. The
// window's innerHeight can differ from the canvas on iPhone Safari (toolbars,
// right after a turn), which pushed the field up and shrank it.
function frameBand() {
  const box = canvas.getBoundingClientRect();
  const height = box.height || innerHeight || 1, top0 = box.height ? box.top : 0;
  const hud = $('.hud').getBoundingClientRect();
  const tray = $('#tray');
  let bottomPx = height;
  // Leave the front row accessible even on short phones.
  // Upright, the bench sits on the scene beside your commander's dais, so the
  // field reaches down to the shop cards.
  if (screen === 'game' && !playing && state.phase === 'shop' && !tray.hidden) bottomPx = (uprightQuery.matches ? $('.shop-row').getBoundingClientRect().top : tray.getBoundingClientRect().top) - top0 + (height < 520 ? -1 : 4);
  else if (screen === 'game' && playing) { const bar = battleBar.getBoundingClientRect(); bottomPx = bar.height ? bar.top - top0 : height - 60; }
  const topPx = screen === 'game' ? hud.bottom - top0 + (height < 520 ? 5 : 2) : 8;
  return { top: Math.min(.95, 1 - 2 * topPx / height), bottom: Math.max(-.97, 1 - 2 * bottomPx / height) };
}
// Where a menu wants its posing commander: the [data-showcase] box of the
// screen on show, in the canvas's normalized device coordinates.
function showcaseBox() {
  const box = document.querySelector('.screen:not([hidden]) [data-showcase]');
  const canvasRect = $('#arena').getBoundingClientRect();
  if (!box || canvasRect.width < 1 || canvasRect.height < 1) return null;
  const r = box.getBoundingClientRect();
  if (r.width < 40 || r.height < 60) return null;
  const x = v => (v - canvasRect.left) / canvasRect.width * 2 - 1, y = v => 1 - (v - canvasRect.top) / canvasRect.height * 2;
  return { top: y(r.top), bottom: y(r.bottom), left: x(r.left), right: x(r.right) };
}
// Where the gate screen wants the Planar Gate drawn.
function gateBox() {
  const box = document.querySelector('#gate:not([hidden]) [data-gate]');
  const canvasRect = $('#arena').getBoundingClientRect();
  if (!box || canvasRect.width < 1 || canvasRect.height < 1) return null;
  const r = box.getBoundingClientRect();
  if (r.width < 40 || r.height < 60) return null;
  const x = v => (v - canvasRect.left) / canvasRect.width * 2 - 1, y = v => 1 - (v - canvasRect.top) / canvasRect.height * 2;
  return { top: y(r.top), bottom: y(r.bottom), left: x(r.left), right: x(r.right) };
}
// Default modest devices to the lighter meshes. An explicit choice wins; next,
// a lighter step the arena took by itself when fights ran slow (arena/perf.mjs).
function localStore() { try { return globalThis.localStorage; } catch { return null; } }
// Developer switches in the page address: ?perf=1 shows the performance
// overlay (arena/perf-overlay.mjs, loaded only then), ?batch=0 draws bases,
// gems and health bars one by one again, for before/after comparisons.
const devParams = (() => { try { return new URLSearchParams(globalThis.location?.search || ''); } catch { return new URLSearchParams(); } })();
const batching = devParams.get('batch') !== '0';
// Auto (no choice saved) picks a level from the device (arena/perf.mjs).
function graphics() {
  if (QUALITIES.includes(state.settings.quality)) return state.settings.quality;
  return autoQuality({ lite: readAutoState(localStore()).lite, cores: navigator.hardwareConcurrency || 0, memory: navigator.deviceMemory || 0, clamped: clampedCores(navigator) });
}
async function createArena() {
  try {
    const { makeArena } = await import('../arena/stage.mjs');
    arena = makeArena(canvas, {
      motion: motionOn,
      paused: () => panelDialog.open || settings.open,
      quality: graphics,
      batch: () => batching,
      // Automatic step-down only while Graphics has never been picked in Settings.
      autoQuality: () => !state.settings.quality,
      autoLite: () => state.settings.quality ? 0 : readAutoState(localStore()).lite,
      // A remembered lighter step may be given back once fights run fast.
      mayRise: () => !state.settings.quality && mayRise(localStore()),
      onAutoLite: step => {
        const was = readAutoState(localStore());
        const fell = step > was.lite;
        writeAutoLite(localStore(), step, { drops: was.drops + (fell ? 1 : 0) });
        if (fell && step === 1) say('Graphics lowered to keep fights smooth. Settings can change it back.');
      },
      effects: () => state.settings.effects || 'full',
      arena: fieldArena,
      frame: frameBand,
      showcase: showcaseBox,
      gate: gateBox,
      onLayout: info => { metersDirty = true; $('#arena-wrap').dataset.view = info?.layout || ''; placeCells(); },
      onLost: () => {
        // The GPU dropped the page's WebGL context: fall back to the flat board.
        const was = playing;
        arena?.dispose();
        arena = null;
        canvas.dataset.renderer = 'flat';
        sceneKey = '';
        wrap.classList.add('flat');
        say('3D view lost. Showing the flat board.', 'error');
        playing = false;
        $('#spell-banner').hidden = true;
        lifeShown = null;
        render();
        if (was && freshPlayback) fightEndCue(state);
        freshPlayback = false;
      },
    });
  } catch (error) {
    console.warn('Mana Legends: 3D arena unavailable', error);
    arena = null;
  }
  wrap.classList.toggle('flat', !arena);
  canvas.dataset.renderer = arena ? 'webgl' : 'flat';
}
await createArena();
if (devParams.get('perf') === '1') {
  import('../arena/perf-overlay.mjs')
    .then(({ mountPerfOverlay }) => mountPerfOverlay({ stats: arenaStats, batch: batching }))
    .catch(error => console.warn('Mana Legends: performance overlay unavailable', error));
}

function portrait(card, lazy) {
  return withFigureFallback(el('img', { alt: '', src: card.art, decoding: 'async', loading: lazy ? 'lazy' : 'eager', draggable: 'false' }), card);
}
// If the card art can't load (blocked or slow network), show the creature's own
// battlefield figure instead of a broken image.
function withFigureFallback(image, card) {
  image.addEventListener('error', () => {
    const holder = image.parentElement;
    if (!holder?.isConnected) return;
    holder.classList.add('no-art');
    holder.dataset.monogram = card.name.split(/[ ,’-]+/u).slice(0, 2).map(part => part[0]).join('').toUpperCase();
    if (image.classList.contains('figure-art')) { image.remove(); return; }
    image.style.visibility = 'hidden';
    // A hidden screen can be left for the next render.
    if (holder.closest('[hidden]')) { image.remove(); return; }
    const pending = arena?.figurePortrait?.(card);
    if (!pending) { image.remove(); return; }
    pending.then(url => {
      if (!url) { image.remove(); return; }
      if (!holder.isConnected) return;
      holder.removeAttribute('data-monogram');
      image.classList.add('figure-art');
      image.src = url;
      image.style.visibility = '';
    }, () => image.remove());
  });
  return image;
}
const stars = star => '★'.repeat(star);
const plural = star => star + (star > 1 ? ' stars' : ' star');
const pct = (value, max) => Math.max(0, Math.min(100, Math.round(value / Math.max(1, max) * 100)));
const shortName = name => name.split(',')[0];
function pips(colors) { return colors.map(color => el('i', { class: 'pip pip-' + color, 'aria-hidden': 'true' }, color)); }
function roleIcon(card) { const role = roleOf(card); return el('span', { class: 'role-icon', title: role.name, 'aria-hidden': 'true' }, role.icon); }

function findUnit(id) {
  return state.board.find(unit => unit.instanceId === id) || state.bench.find(unit => unit.instanceId === id);
}
function shownStats(unit, units) {
  const foe = units === state.opponent?.units;
  // The plane each board carries adds its start-of-fight twist (Theros, Dominaria) to the numbers shown.
  return foe
    ? previewUnit(unit, units, state.opponent.commander, state.opponent.level, state.opponent.plane, false)
    : previewUnit(unit, units, state.commander, state.level, state.plane, state.opponent?.boss === true);
}
function pairHint(unit) {
  if (unit.star >= 3) return null;
  const same = [...state.bench, ...state.board].filter(entry => entry.cardId === unit.cardId && entry.star === unit.star).length;
  return same === 2 ? { kind: 'pair', text: '2/3' } : null;
}

// ----- the arena scene -----
function commanderCard(id) {
  const commander = commanderById(id);
  if (!commander) return null;
  return {
    id: commander.id, name: commander.name, typeLine: commander.typeLine, colors: commander.colors, cost: 6, toughness: 6, art: commander.art,
    keywords: commander.id === 'atraxa' ? ['flying', 'vigilance', 'deathtouch', 'lifelink'] : /Dragon/.test(commander.typeLine) ? ['flying'] : [],
    legendary: true,
  };
}
function commanderScene() {
  const list = [];
  for (const [side, id] of [['A', state.commander], ['B', state.opponent?.commander]]) {
    const card = commanderCard(id);
    if (card) list.push({ key: side + ':' + side + '-commander', card, commander: true, side, hp: 1, maxHp: 1, star: 1, rim: side === 'A' ? rimColor() : null });
  }
  return list;
}
function cardFor(unit) {
  return tokenCard(unit.cardId) || cardById(unit.cardId);
}
// Your figures' base rim: an equipped cosmetic, or pearl at mastery 5.
function rimColor() {
  const rim = cosmeticById(profile.cosmetics.rim);
  if (rim?.color) return rim.color;
  if (state.commander && masteryLevel(profile.mastery[state.commander] || 0).level >= 5) return '#eef3ff';
  return null;
}
function shopScene() {
  const units = [];
  const rim = rimColor();
  for (const [side, list] of [['A', state.board], ['B', state.opponent?.units || []]]) {
    for (const unit of list) {
      const card = cardById(unit.cardId);
      const stats = shownStats(unit, list);
      const cell = fieldCell(side, unit.col, unit.row);
      units.push({ key: side + ':' + unit.instanceId, instanceId: unit.instanceId, card, star: unit.star, side, x: cell.x, y: cell.y, hp: stats.hp, maxHp: stats.hp, shield: stats.shield, rim: side === 'A' ? rim : null,
        gearIcon: artifactById(unit.gear)?.icon || null });
    }
  }
  return units;
}
// After a fight (or a reload during one) the field shows who is left standing.
function resultScene(result) {
  const units = [];
  const rim = rimColor();
  for (const side of ['A', 'B']) {
    for (const unit of result.survivorUnits?.[side] || []) {
      const opening = result.opening?.find(entry => entry.side === side && entry.instanceId === unit.instanceId);
      units.push({ key: side + ':' + unit.instanceId, instanceId: unit.instanceId, card: cardFor(unit), star: unit.star || 1, side,
        x: unit.x ?? opening?.x ?? 0, y: unit.y ?? opening?.y ?? 0, hp: unit.hp, maxHp: unit.maxHp || opening?.hp || unit.hp, token: opening?.token, rim: side === 'A' ? rim : null });
    }
  }
  return units;
}

let sceneKey = '';
let celebrateKey = null;
// The artifacts on display beside each dais: yours, and the enemy's relics and worn equipment.
function artifactScene() {
  const opponent = state.opponent;
  const foe = opponent ? [...(opponent.relics || []), ...(opponent.units || []).map(unit => unit.gear)] : [];
  return { A: (state.artifacts || []).filter(id => artifactById(id)), B: [...new Set(foe.filter(id => artifactById(id)))] };
}
let shownArtifacts = { arena: null, key: '' };
function syncArena() {
  if (!arena || playing) return;
  arena.setArena(fieldArena());
  arena.setGate?.(screen === 'gate');
  if (screen === 'gate') return;
  // Menus show one commander posing on a dais: the featured one on the home
  // screen, the highlighted one on commander select.
  if (screen === 'pick' || screen === 'home') {
    arena.setShowcase(commanderCard(pickId));
    return;
  }
  arena.setShowcase(null);
  // Your board color on your half; a recorded opponent's on theirs.
  arena.setBoardSkins?.({ A: boardSkin(profile.cosmetics.board), B: state.match?.source === 'player' ? boardSkin(state.opponent?.skin) : null });
  // An active color bond swirls its colors around that side's commander.
  const bondColors = units => { const group = formation(units); return group.active ? group.key.split('') : []; };
  arena.setBondAura?.('A', bondColors(state.board));
  arena.setBondAura?.('B', bondColors(state.opponent?.units || []));
  const relicScene = artifactScene(), relicKey = JSON.stringify(relicScene);
  if (shownArtifacts.arena !== arena || shownArtifacts.key !== relicKey) { shownArtifacts = { arena, key: relicKey }; arena.setArtifacts?.(relicScene); placeCells(); }
  const shop = state.phase === 'shop';
  const units = shop ? shopScene() : state.lastResult ? resultScene(state.lastResult) : shopScene();
  const enemyCells = shop ? (state.opponent?.units || []).map(unit => { const cell = fieldCell('B', unit.col, unit.row); return cell.x + ':' + cell.y; }) : [];
  const selectedKey = selected && state.board.some(unit => unit.instanceId === selected) ? 'A:' + selected : inspected?.startsWith('B:') ? inspected : null;
  arena.setView({ shop: shop && screen === 'game', selected: selectedKey, targets: shop && !!selected, hover: null, enemyCells });
  const key = JSON.stringify([shop, units.map(unit => [unit.key, unit.card.id, unit.star, unit.x, unit.y, unit.hp, unit.maxHp, unit.shield, unit.rim, unit.gearIcon]), state.commander, state.opponent?.commander]);
  if (key === sceneKey) return;
  sceneKey = key;
  arena.setScene({ units, commanders: commanderScene(), shop, pop: true, celebrate: celebrateKey });
  celebrateKey = null;
}
let bandKey = '';
function refreshBand() {
  // Held upright, your commander's panel sits just above the tray.
  const trayBox = $('#tray').getBoundingClientRect();
  const bottom = canvas.getBoundingClientRect().bottom || innerHeight;
  if (trayBox.height > 0) document.documentElement.style.setProperty('--tray-h', Math.round(bottom - trayBox.top) + 'px');
  if (!arena) return;
  const band = frameBand();
  const key = band.top.toFixed(3) + ':' + band.bottom.toFixed(3) + ':' + screen;
  if (key === bandKey) return;
  bandKey = key;
  arena.resize();
}

// ----- cells over the field (tap targets, drop targets and screen reader buttons) -----
function unitLabel(unit, side) {
  const card = cardById(unit.cardId);
  return (side === 'B' ? 'Enemy ' : '') + card.name + ', ' + plural(unit.star) + ', ' + rowName(unit.row) + ' column ' + (unit.col + 1) + '. ' + roleOf(card).name + '.';
}

function renderCells() {
  const nodes = [];
  const shop = state.phase === 'shop' && !playing && screen === 'game';
  if (shop) {
    for (let row = ECONOMY.rows - 1; row >= 0; row--) {
      for (let col = 0; col < ECONOMY.cols; col++) {
        const unit = state.board.find(entry => entry.col === col && entry.row === row);
        const cell = fieldCell('A', col, row);
        const where = rowName(row) + ', column ' + (col + 1);
        if (unit) {
          const card = cardById(unit.cardId);
          const hint = pairHint(unit);
          nodes.push(el('button', {
            type: 'button', class: 'cell filled' + (selected === unit.instanceId ? ' selected' : '') + (gearPicked ? ' gear-target' : ''), 'data-cell': col + ':' + row,
            'data-field': cell.x + ':' + cell.y, 'data-drag': 'unit:' + unit.instanceId, 'data-unit': unit.instanceId, 'data-color': card.colors[0] || 'C',
            'aria-label': gearPicked ? 'Equip ' + artifactById(gearPicked).name + ' to ' + unitLabel(unit, 'A') : unitLabel(unit, 'A') + gearText(unit),
            'aria-pressed': selected === unit.instanceId ? 'true' : 'false',
            onClick: () => tapBoardUnit(unit, col, row),
          }, arena ? null : portrait(card, true), el('span', { class: 'cell-name' }, card.name), el('span', { class: 'cell-star', 'aria-hidden': 'true' }, stars(unit.star)),
          hint ? el('span', { class: 'merge-badge pair', 'aria-hidden': 'true' }, hint.text) : null));
        } else {
          nodes.push(el('button', {
            type: 'button', class: 'cell empty' + (selected ? ' target' : ''), 'data-cell': col + ':' + row, 'data-field': cell.x + ':' + cell.y,
            'aria-label': selected ? 'Place on ' + where : 'Empty ' + where,
            onClick: () => { if (gearPicked) { gearPicked = null; inspected = null; render(); } else if (selected) placeSelected(col, row); },
          }));
        }
      }
    }
    for (const unit of state.opponent?.units || []) {
      const card = cardById(unit.cardId);
      const cell = fieldCell('B', unit.col, unit.row);
      const key = 'B:' + unit.instanceId;
      nodes.push(el('button', {
        type: 'button', class: 'cell enemy' + (inspected === key ? ' selected' : ''), 'data-field': cell.x + ':' + cell.y, 'data-color': card.colors[0] || 'C',
        'aria-label': unitLabel(unit, 'B'), 'aria-pressed': inspected === key ? 'true' : 'false',
        onClick: () => { inspected = inspected === key ? null : key; selected = null; render(); },
      }, arena ? null : portrait(card, true), el('span', { class: 'cell-name' }, card.name), el('span', { class: 'cell-star', 'aria-hidden': 'true' }, stars(unit.star))));
    }
  }
  // The artifacts on their plinths: a tap shows one's card, like its rack chip
  // (the rack chips are the keyboard and screen reader route, so these stay out of it).
  if (shop && arena) {
    const shown = artifactScene();
    for (const side of ['A', 'B']) for (const id of shown[side].slice(0, MAX_ARTIFACTS)) {
      const key = side === 'A' ? 'artifact:' + id : 'foe-artifact:' + id;
      nodes.push(el('i', { class: 'relic-spot' + (inspected === key ? ' selected' : ''), 'data-relic': side + ':' + id, 'aria-hidden': 'true', title: artifactById(id).name,
        onClick: () => {
          if (side === 'A' && isEquipment(id)) gearPicked = gearPicked === id ? null : id;
          else gearPicked = null;
          selected = null;
          inspected = inspected === key && !gearPicked ? null : key;
          render();
        } }));
    }
  }
  fill(cellsLayer, ...nodes);
  cellsLayer.hidden = !shop;
  placeCells();
}

function placeCells() {
  if (!arena) {
    const upright = uprightQuery.matches;
    for (const node of cellsLayer.children) {
      const [x, y] = node.dataset.field.split(':').map(Number);
      // The flat board lies like the 3D one: your side on the left, or at the
      // bottom on a phone held upright. Empty enemy cells still reserve their
      // place. Only occupied ones have buttons, so CSS order alone would
      // collapse the opposing half.
      node.style.gridColumn = String(upright ? x + 1 : y + 1);
      node.style.gridRow = String(upright ? ECONOMY.rows * 2 - y : ECONOMY.cols - x);
    }
    cellsLayer.style.gridTemplateColumns = 'repeat(' + ECONOMY.cols + ', 1fr)';
    cellsLayer.style.gridTemplateRows = 'repeat(' + ECONOMY.rows * 2 + ', 1fr)';
    return;
  }
  const cell = arena.cellRect(0, 0);
  for (const node of cellsLayer.children) {
    if (node.dataset.relic) {
      // Sized to a plinth and the artifact floating over it.
      const [side, id] = node.dataset.relic.split(':');
      const point = arena.artifactPoint?.(side, id);
      const size = Math.max(40, Math.min(72, cell.width * .5));
      node.hidden = !point;
      if (point) Object.assign(node.style, { left: point.x - size / 2 + 'px', top: point.y - size * .55 + 'px', width: size + 'px', height: size * 1.25 + 'px' });
      continue;
    }
    const [x, y] = node.dataset.field.split(':').map(Number);
    const rect = arena.cellRect(x, y);
    Object.assign(node.style, { left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px' });
  }
}

// Tap-to-place: once the creature lands, drop the selection so the field is clear.
function placeSelected(col, row) {
  inspected = null;
  if (commit(place(state, selected, col, row))) { selected = null; render(); }
}

function tapBoardUnit(unit, col, row) {
  if (gearPicked) { equipTo(unit.instanceId); return; }
  if (selected && selected !== unit.instanceId) {
    placeSelected(col, row);
    return;
  }
  selected = selected === unit.instanceId ? null : unit.instanceId;
  inspected = null;
  render();
}

// ----- HUD and corners -----
// The expedition's map: bargains on 2 and 5, elites may be fought on 4 and 6, the rematch is 7, the boss 8.
function roundKind(round) {
  return round === BOSS_ROUND ? ' boss' : round === SHOWDOWN_ROUND ? ' rival' : ELITE_ROUNDS.includes(round) ? ' elite' : BARGAIN_ROUNDS.includes(round) ? ' bargain' : '';
}
function roundWords(round) {
  return round === BOSS_ROUND ? ', boss' : round === SHOWDOWN_ROUND ? ', rematch' : ELITE_ROUNDS.includes(round) ? ', elite on offer' : BARGAIN_ROUNDS.includes(round) ? ', bargain on offer' : '';
}
function renderHud() {
  const kind = state.round >= BOSS_ROUND ? 'Boss · ' : state.opponent?.elite ? 'Elite · ' : state.opponent?.showdown ? 'Rematch · ' : '';
  $('#hud-round').textContent = kind + 'Round ' + state.round;
  $('.hud-round').setAttribute('aria-label', 'Round ' + state.round + ' · ' + ROUND_TITLES[state.round - 1] + '. Expedition route and boss preview');
  const pipsNode = $('#round-pips');
  const results = roundHistory();
  fill(pipsNode, ...Array.from({ length: ECONOMY.roundsToWin }, (_, index) => {
    const round = index + 1;
    const tone = results[index] || (round === state.round && state.phase === 'shop' ? 'now' : '');
    return el('i', { class: tone + roundKind(round) });
  }));
  const life = lifeShown ?? state.health;
  const lifeNode = $('#hud-life');
  fill(lifeNode, el('b', {}, String(life)), el('span', { class: 'sr-only wide-show' }, ' life'));
  // Upright, life shows as a bar in your player card.
  lifeNode.style.setProperty('--life', Math.max(0, Math.min(1, life / ECONOMY.startHealth)).toFixed(3));
  $('.hud-round').dataset.phase = playing ? 'Battle' : state.phase === 'shop' ? 'Shop phase' : 'Result';
  showMana(manaShown ?? state.mana);
  if (manaShown === null) flask.set(state.mana, { quiet: !flaskReady });
  flaskReady = true;
  const progress = xpProgress(state.xp);
  const levelNode = $('#hud-level');
  levelNode.title = 'Level ' + state.level + (progress ? ' · ' + progress.have + '/' + progress.need + ' XP' : state.level >= MAX_LEVEL ? ' · max' : '');
  fill(levelNode, el('span', { class: 'sr-only' }, levelNode.title),
    el('b', { 'aria-hidden': 'true' }, 'Lv ' + state.level), el('small', { 'aria-hidden': 'true' }, progress ? ' ' + progress.have + '/' + progress.need : state.level >= MAX_LEVEL ? ' max' : ''));
  levelNode.style.setProperty('--xp', progress ? (progress.have / progress.need).toFixed(3) : '1');
  const mode = $('#hud-mode');
  mode.hidden = !practice() && !state.daily;
  mode.textContent = practice() ? 'Practice' : state.daily ? 'Daily' : '';
  renderRunFeatures();
}
// The run's plane and its streak, beside the round. The plane chip opens the
// list of planes; the streak chip shows only while two or more results match.
function renderRunFeatures() {
  const node = $('#hud-feats');
  if (!node) return;
  const plane = planeById(state.plane);
  // While a fight plays, its result is already on the record: leave it out until the fight ends.
  const path = playing ? (state.record?.path || '').slice(0, -1) : state.record?.path;
  const streak = streakSummary(path, playing ? 'shop' : state.phase);
  const lineup = Array.isArray(state.lineup) ? state.lineup : null;
  node.hidden = !plane && !streak && !lineup;
  fill(node,
    lineup ? el('button', { type: 'button', class: 'plane-chip lineup-chip', title: 'This run\'s ' + lineup.length + ' creatures',
      'aria-label': 'This run has ' + lineup.length + ' creatures in its shops. Open the list.',
      onClick: () => { if (!playing) openLineup(); } },
    el('i', { 'aria-hidden': 'true' }, '❖'), el('b', {}, lineup.length)) : null,
    plane ? el('button', { type: 'button', class: 'plane-chip', 'data-plane': plane.id, title: planeLabel(plane.id) + '. ' + plane.rule,
      'aria-label': 'Plane: ' + planeLabel(plane.id) + '. ' + plane.rule + ' Open the list of planes.',
      onClick: () => { if (!playing) openPlanes(); } },
    el('i', { 'aria-hidden': 'true' }, plane.icon), el('b', {}, plane.name)) : null,
    streak ? el('span', { class: 'streak-chip ' + streak.kind + (streak.bonus >= 2 ? ' hot' : ''), role: 'img', title: streak.label, 'aria-label': streak.label },
      el('i', { 'aria-hidden': 'true' }, streak.kind === 'win' ? '▲' : '▼'), el('b', {}, streak.short), el('small', { 'aria-hidden': 'true' }, '+' + streak.bonus)) : null);
}
$('.hud-round').addEventListener('click', () => { if (!playing) openRoute(); });
function openRoute() {
  const boss = bossPreview(state);
  const results = roundHistory();
  openPanel('Expedition route',
    el('section', { class: 'boss-scout' },
      el('h3', {}, 'Round 8 · ' + boss.name),
      boss.move ? el('p', {}, el('b', {}, boss.move.name + ' · '), boss.move.text) : null, el('p', {}, boss.threat),
      el('p', {}, el('b', {}, 'Counterplay · '), boss.counter),
      el('details', {}, el('summary', {}, 'Scout the formation'), el('p', {}, boss.lineup),
        ...boss.evolutions.map(e => el('p', {}, el('b', {}, e.name + ' · '), e.text)))),
    el('ol', { class: 'route-steps' }, ...ROUND_TITLES.map((title, i) =>
      el('li', { 'aria-current': state.round === i + 1 ? 'step' : null }, title,
        el('small', {}, results[i] === 'win' ? 'Won' : results[i] ? 'Lost' : i + 1 === state.round ? 'Now' : '')))));
}

// Every plane and its rule, the run's own first.
function openPlanes() {
  const here = planeById(state.plane);
  const order = here ? [here, ...PLANES.filter(plane => plane !== here)] : PLANES;
  openPanel('Planes',
    el('button', { type: 'button', class: 'tool', onClick: openRoute }, 'Expedition route and boss preview'),
    el('p', { class: 'guide-lede' }, here ? 'One plane per run. It bends one rule.' : 'This run plays by the plain rules.'),
    el('ul', { class: 'plane-list' }, ...order.map(plane => el('li', { class: 'plane-row' + (plane === here ? ' here' : ''), 'data-plane': plane.id },
      el('span', { class: 'plane-sigil', 'aria-hidden': 'true' }, plane.icon),
      el('span', {}, el('b', {}, plane.name), el('small', {}, plane.title + (plane === here ? ' · this run' : '')), el('span', { class: 'plane-rule' }, plane.rule))))),
    streakHelp());
}
// The creatures this run's shops and rivals draw from, by cost.
function openLineup() {
  const cards = lineupCards(state.lineup);
  const costs = [...new Set(cards.map(card => card.cost))].sort((a, b) => a - b);
  openPanel('This run\'s creatures',
    el('p', { class: 'guide-lede' }, cards.length + '/' + UNITS.length + ' creatures this run. Shops and rivals use only these.'),
    ...costs.map(cost => el('section', { class: 'lineup-tier' },
      el('h3', {}, cost + ' mana'),
      el('div', { class: 'grid' }, ...cards.filter(card => card.cost === cost).map(card => {
        const role = roleOf(card);
        return el('div', { class: 'tile', 'data-color': card.colors[0] || 'C' },
          el('span', { class: 'portrait' }, portrait(card, true)),
          el('b', {}, card.name), el('span', {}, ...pips(card.colors), ' ' + role.icon + ' ' + role.name),
          el('span', { class: 'note' }, describeCard(card, 1).short));
      })))));
}
function streakHelp() {
  return el('p', { class: 'note' }, 'Streaks: two or three wins or losses in a row pay +1 mana at the start of the next round; four or more pay +2.');
}
// A short banner when a run arrives on its plane. It never blocks a tap.
function revealPlane() {
  const plane = planeById(state.plane);
  if (!plane) return;
  document.querySelector('.plane-reveal')?.remove();
  const banner = el('div', { class: 'plane-reveal', 'data-plane': plane.id, 'aria-hidden': 'true' },
    el('span', { class: 'plane-sigil' }, plane.icon),
    el('span', {}, el('b', {}, plane.name), el('span', {}, plane.rule)));
  document.body.append(banner);
  announce('Plane: ' + planeLabel(plane.id) + '. ' + plane.rule);
  setTimeout(() => banner.remove(), 5200);
}
// Wins and losses per round, from this run's record and the current result.
function roundHistory() {
  return [...(state.record?.path || '')].slice(0, ECONOMY.roundsToWin).map(entry => (entry === 'W' ? 'win' : 'loss'));
}

function colorNames(key) {
  return [...key].map(color => TRAIT_TABLE[color].name).join(' · ');
}
// The color guide: the five colors on a wheel. Tap colors to see the bond
// their mix makes, shown as icons. Below, each color's three tiers as a meter.
function effectChips(bond) {
  return el('div', { class: 'effect-chips' }, ...Object.entries(bond.effects).map(([id, n]) => {
    const look = EFFECT_LOOK[id];
    return el('span', { class: 'effect-chip' }, el('i', { 'aria-hidden': 'true' }, look?.icon || '✦'), look ? look.short(n) : id + ' ' + n);
  }));
}
function bondGuide(units = state.board, commander = state.commander, enemy = false) {
  const group = formation(units);
  const traits = teamTraits(units, commander);
  const selectedColors = new Set(group.key);
  const preview = el('div', { class: 'bond-preview', 'aria-live': 'polite' });
  const lines = el('div', { class: 'wheel-back' });
  const buttons = COLORS.map(color => el('button', { type: 'button', class: 'wheel-orb pip-' + color, 'data-color': color, style: 'left:' + WHEEL[color][0] + '%;top:' + WHEEL[color][1] + '%',
    'aria-label': TRAIT_TABLE[color].name, onClick: () => {
      if (selectedColors.has(color)) selectedColors.delete(color);
      else selectedColors.add(color);
      sound.play('click');
      update();
    } }, el('b', { 'aria-hidden': 'true' }, color), el('span', {}, TRAIT_TABLE[color].name)));
  const center = el('div', { class: 'wheel-center', 'aria-hidden': 'true' });
  function update() {
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(selectedColors.has(COLORS[i]))));
    const key = COLORS.filter(color => selectedColors.has(color)).join('');
    const bond = BONDS.find(entry => entry.key === key);
    const live = group.active && key === group.key;
    fill(lines, wheelLines(selectedColors));
    fill(center, bond ? el('b', {}, bond.name) : el('small', {}, 'Tap colors'));
    fill(preview, el('small', { class: live ? 'live' : '' }, live ? (enemy ? 'Enemy bond' : 'Active bond') : bond ? key.length + '-color bond' : 'Try a combination'),
      el('h3', {}, bond?.name || 'Pick one or more colors'),
      bond ? effectChips(bond) : el('p', {}, 'Every mix of colors has its own bond: 31 in all.'),
      bond ? el('details', { class: 'in-words' }, el('summary', {}, 'In words'), el('p', {}, bond.text)) : null);
  }
  update();
  const tierRows = traits.map(trait => {
    const table = TRAIT_TABLE[trait.color];
    const top = table.thresholds.at(-1).count;
    return el('div', { class: 'tier-row' + (trait.tier ? ' on' : ''), 'data-color': trait.color },
      el('span', { class: 'tier-orb pip-' + trait.color, 'aria-hidden': 'true' }, trait.color),
      el('b', {}, table.name, el('small', {}, ' ' + trait.count + ' pip' + (trait.count === 1 ? '' : 's'))),
      el('span', { class: 'tier-meter', role: 'img', 'aria-label': table.name + ': ' + trait.count + ' of ' + top + ' pips' },
        ...Array.from({ length: top }, (_, i) => el('i', { class: (i < trait.count ? 'got ' : '') + (table.thresholds.some(row => row.count === i + 1) ? 'step' : '') }))),
      el('span', { class: 'tier-steps' }, ...table.thresholds.map((row, i) => el('span', { class: trait.tier === i + 1 ? 'current' : trait.count >= row.count ? 'reached' : '' },
        el('em', {}, String(row.count)), ' ' + row.label))));
  });
  openPanel('Color guide',
    el('ol', { class: 'how-strip', 'aria-label': 'How color bonds work' },
      el('li', {}, el('span', { class: 'step-art', 'aria-hidden': 'true' }, '★'), el('span', {}, 'Each star adds a pip to its creature’s colors')),
      el('li', {}, el('span', { class: 'step-art', 'aria-hidden': 'true' }, '★★'), el('span', {}, 'Two stars on the field turn on a bond')),
      el('li', {}, el('span', { class: 'step-art wheel-mini', 'aria-hidden': 'true' }), el('span', {}, 'The exact mix of colors picks the bond'))),
    el('div', { class: 'bond-explorer' },
      el('div', { class: 'color-wheel color-picker' }, lines, center, ...buttons),
      el('div', { class: 'bond-side' }, preview,
        el('div', { class: 'guide-tools' },
          el('button', { type: 'button', onClick: () => { selectedColors.clear(); update(); } }, 'Clear'),
          el('button', { type: 'button', onClick: () => { selectedColors.clear(); for (const c of group.key) selectedColors.add(c); update(); } }, enemy ? 'Their field' : 'My field')))),
    el('h3', {}, 'Color tiers'),
    el('p', { class: 'note' }, 'Pips of one color power that color. Only the highest step counts. Bench creatures, tokens and commanders add none.' +
      (commander === 'the-ur-dragon' ? ' Prismatic crown adds one pip per color in play.' : '')),
    el('div', { class: 'tier-table' }, ...tierRows));
}
$('#pick-guide').addEventListener('click', () => bondGuide([], pickId));
// The color guide button is an icon; its name is the label and tooltip.
{ const guideButton = $('#pick-guide'); guideButton.setAttribute('aria-label', 'Color guide'); guideButton.title = 'Color guide'; fill(guideButton, icon('wheel')); }
function traitChips(units, label, commander) {
  const group = formation(units);
  const shown = teamTraits(units, commander).filter(trait => trait.count > 0);
  const title = group.active ? group.bond.name : group.key ? '1 more star' : 'Color guide';
  const text = group.active ? group.bond.text : 'Field at least one colored creature and two stars in total to activate a bond.';
  const canOpen = state.phase === 'shop' && !playing;
  function showBonus() {
    openPanel(title, el('div', { class: 'bond-brief' },
      el('div', { class: 'brief-colors' }, ...pips(group.key.split(''))),
      el('p', {}, text),
      ...shown.filter(t => t.tier).map(t => el('div', { class: 'brief-tier' }, el('b', {}, t.name), t.label)),
      el('button', { type: 'button', class: 'tool', onClick: () => bondGuide(units, commander, label.startsWith('Enemy')) }, 'Color guide')));
  }
  return el(canOpen ? 'button' : 'div', { class: 'bond-open' + (group.active ? ' active' : ''), type: canOpen ? 'button' : null,
    title: title + ' · View bonuses', 'aria-label': label + ' · ' + title + '. ' + text + ' ' + shown.map(t => t.name + ' ' + t.label).join('. '),
    onClick: canOpen ? showBonus : null }, el('span', { 'aria-hidden': 'true' }, '✦'));
}

function commanderChip(id, side) {
  const commander = commanderById(id);
  if (!commander) return null;
  const units = side === 'A' ? state.board : state.opponent?.units || [];
  const level = side === 'A' ? state.level : state.opponent?.level;
  const status = planStatus(commander.id, units.map(unit => cardById(unit.cardId)), capFor(level));
  return el('button', {
    type: 'button', class: 'commander-chip side-' + side,
    'aria-label': (side === 'A' ? 'Your commander: ' : 'Enemy commander: ') + commander.name + '. Plan: ' + commander.plan.name + (status ? ', ' + status : '') + '. Spell: ' + commander.spell.name,
    onClick: () => { inspected = 'commander:' + commander.id + ':' + side; selected = null; render(); },
  }, el('span', { class: 'art' }, withFigureFallback(el('img', { src: commander.art, alt: '', loading: 'lazy', draggable: 'false' }), commander)),
  el('span', {}, el('b', {}, shortName(commander.name) + evolvedMarks(side)), status ? el('small', { title: commander.plan.name }, status) : wide('small', commander.plan.name)));
}
// The boss's marked move: icon first, its name on wide screens, what it does on hover.
function bossMoveChip() {
  const move = state.opponent?.boss ? bossMoveById(state.opponent.bossMove) : null;
  if (!move) return null;
  return el('span', { class: 'boss-move', style: '--move:' + move.color, title: move.name + ': ' + move.text + ' It marks the cells first. Spread out to take fewer hits.', 'aria-label': 'Boss move: ' + move.name + '. ' + move.text },
    el('span', { 'aria-hidden': 'true' }, move.icon), wide('span', ' ' + move.name));
}
// The evolutions a side's commander fights with, for its chip and info sheet.
function evolutionsOf(side) {
  return ((side === 'A' ? state.evolutions : state.opponent?.evolutions) || []).map(evolutionById).filter(Boolean);
}
function evolvedMarks(side) {
  const held = evolutionsOf(side);
  return held.length ? ' ' + held.map(option => option.icon).join('') : '';
}

function renderSides() {
  const { used, cap } = boardCount(state);
  const count = el('span', { class: 'board-count' + (used >= cap ? ' full' : ''), 'aria-label': used + ' of ' + cap + ' creatures fielded' }, used + '/' + cap);
  // Each side's label is a count or a tag; "Your board" and "Opponent" are read aloud only.
  fill($('#side-a'), el('span', { class: 'board-label', title: 'Your board' }, el('span', { class: 'sr-only wide-show' }, 'Your board '), count), commanderChip(state.commander, 'A'), artifactRack(), traitChips(state.board, 'Your colors', state.commander));
  const recorded = state.match?.source === 'player' && !state.opponent?.boss;
  // Boss, elite and rematch rivals wear a visible tag; any other opponent is read aloud only.
  const tag = state.opponent?.boss ? 'Boss' : state.opponent?.elite ? 'Elite' : state.opponent?.showdown ? 'Rematch' : null;
  const caption = tag || 'Opponent';
  fill($('#side-b'), el('span', {
    class: 'board-label' + (tag ? ' tag-' + tag.toLowerCase() : '') + (tag || recorded ? '' : ' sr-only wide-show'),
    title: recorded ? 'A board another player saved earlier. Not a live match.' : state.opponent?.showdown ? 'The rival who beat you first is back' : null,
  }, tag ? caption : el('span', { class: 'sr-only wide-show' }, caption), recorded ? el('span', { 'aria-hidden': 'true' }, ' ⟲') : null, recorded ? el('span', { class: 'sr-only' }, ' Saved board, not a live match.') : null),
    commanderChip(state.opponent?.commander, 'B'), bossMoveChip(), enemyRack(), traitChips(state.opponent?.units || [], 'Enemy colors', state.opponent?.commander));
}

// ----- artifacts -----
function gearText(unit) {
  const gear = artifactById(unit.gear);
  return gear ? ' Equipped: ' + gear.name + '.' : '';
}
function wearerOf(id) {
  return [...state.board, ...state.bench].find(unit => unit.gear === id) || null;
}
// Your rack: every artifact you hold, plus the Cache while it waits for a pick.
// Equipment chips drag onto a creature, or tap one and then a creature.
function artifactRack() {
  const held = state.artifacts || [];
  if (!held.length && !state.cache) return null;
  const shop = state.phase === 'shop' && !playing;
  const chips = held.map(id => {
    const artifact = artifactById(id);
    if (!artifact) return null;
    const equipment = isEquipment(id);
    const wearer = equipment ? wearerOf(id) : null;
    const status = equipment ? (wearer ? 'on ' + shortName(cardById(wearer.cardId).name) : 'not equipped') : 'relic';
    const picked = gearPicked === id;
    return el('button', {
      type: 'button', class: 'rack-chip ' + artifact.type + (equipment && !wearer ? ' loose' : '') + (picked ? ' picked' : ''),
      'data-drag': shop && equipment ? 'gear:' + id : null, 'aria-pressed': equipment ? String(picked) : null,
      'aria-label': artifact.name + ', ' + status + '. ' + artifact.text + (equipment && shop ? ' Tap, then tap a creature to equip it, or drag it onto one.' : ''),
      title: artifact.name + ' · ' + artifact.short,
      onClick: () => {
        if (!shop) return;
        gearPicked = equipment && !picked ? id : null;
        inspected = picked ? null : 'artifact:' + id;
        selected = null;
        render();
      },
    }, el('span', { class: 'rack-icon', 'aria-hidden': 'true' }, artifact.icon),
    el('span', { class: 'rack-text' }, el('b', {}, artifact.name), el('small', {}, status)));
  });
  const cache = state.cache && shop ? el('button', {
    type: 'button', class: 'rack-chip cache', 'aria-label': 'Open the Artifact Cache: pick one artifact for free', onClick: openCache,
  }, el('span', { class: 'rack-icon', 'aria-hidden': 'true' }, '✧'), el('span', { class: 'rack-text' }, el('b', {}, 'Cache'))) : null;
  return el('div', { class: 'rack', role: 'group', 'aria-label': 'Your artifacts, ' + held.length + ' of ' + MAX_ARTIFACTS }, ...chips, cache);
}
// The enemy's relics and the equipment its creatures wear. Look, don't touch.
function enemyRack() {
  const opponent = state.opponent;
  if (!opponent) return null;
  const ids = [...(opponent.relics || []), ...(opponent.units || []).map(unit => unit.gear).filter(Boolean)].filter(id => artifactById(id));
  if (!ids.length) return null;
  const shop = state.phase === 'shop' && !playing;
  return el('div', { class: 'rack enemy', role: 'group', 'aria-label': 'Enemy artifacts' }, ...ids.map(id => {
    const artifact = artifactById(id);
    const wearer = (opponent.units || []).find(unit => unit.gear === id);
    const status = wearer ? 'on ' + shortName(cardById(wearer.cardId).name) : 'relic';
    return el('button', {
      type: 'button', class: 'rack-chip ' + artifact.type, 'aria-label': 'Enemy ' + artifact.name + ', ' + status + '. ' + artifact.text, title: artifact.name + ' · ' + artifact.short,
      onClick: () => { if (!shop) return; gearPicked = null; selected = null; inspected = inspected === 'foe-artifact:' + id ? null : 'foe-artifact:' + id; render(); },
    }, el('span', { class: 'rack-icon', 'aria-hidden': 'true' }, artifact.icon), el('span', { class: 'rack-text' }, el('b', {}, artifact.name), el('small', {}, status)));
  }));
}
function equipTo(instanceId) {
  const id = gearPicked;
  gearPicked = null;
  if (act(() => equipGear(state, id, instanceId))) equipped(id, instanceId);
}
function equipped(id, instanceId) {
  sound.play('upgrade');
  arena?.pulseArtifact?.('A', id, { unit: 'A:' + instanceId });
}
function artifactArt(artifact) {
  const image = el('img', { src: artifact.art, alt: '', decoding: 'async', draggable: 'false' });
  image.addEventListener('error', () => {
    const holder = image.parentElement;
    if (holder) { holder.classList.add('no-art'); holder.dataset.monogram = artifact.icon; }
    image.remove();
  });
  return image;
}
function artifactHead(artifact, sub) {
  return el('div', { class: 'info-head' }, el('span', { class: 'portrait artifact-art' }, artifactArt(artifact)),
    el('div', {}, el('p', { class: 'info-name' }, artifact.icon + ' ' + artifact.name), el('p', { class: 'info-role' }, sub)));
}
function artifactInfo(id, foe) {
  const artifact = artifactById(id);
  if (!artifact) return null;
  const equipment = isEquipment(id);
  const wearer = foe ? (state.opponent?.units || []).find(unit => unit.gear === id) : equipment ? wearerOf(id) : null;
  const kind = equipment ? 'Equipment' : 'Relic';
  const lines = [
    artifactHead(artifact, (foe ? 'Enemy ' : '') + kind + (wearer ? ' · on ' + cardById(wearer.cardId).name : equipment && !foe ? ' · in your rack' : '')),
    el('p', { class: 'artifact-text' }, artifact.text),
    !foe && equipment ? el('p', { class: 'fit-line' }, '✦ ' + (gearPicked === id ? 'Tap one of your creatures to equip it.' : 'Tap it in the rack, then a creature. Or drag it onto one.') + ' A creature wears one piece; merging keeps it.') : null,
    !foe && !equipment ? el('p', { class: 'note' }, 'Relics work for the whole run from the rack.') : null,
    el('p', { class: 'credit' }, 'Art: ' + artifact.artist + ' via Scryfall'),
  ];
  return [...lines, el('div', { class: 'info-actions' },
    !foe && wearer ? el('button', { type: 'button', class: 'tool', onClick: () => { gearPicked = null; act(() => unequip(state, wearer.instanceId)); } }, 'Unequip') : null,
    doneButton())];
}

// The Artifact Cache: a free pick of one from three, after fights 2, 4 and 6.
function openCache() {
  if (!state.cache || state.phase !== 'shop' || playing || screen !== 'game') return;
  cacheSeen = state.runId + ':' + state.cache.round;
  const held = (state.artifacts || []).length;
  openPanel('Artifact Cache',
    el('p', { class: 'cache-lead', title: 'Pick one to keep for this run. Equipment goes on one creature (drag it, or tap it and then a creature) and follows merges. Relics just work. The shop never sells artifacts.' },
      'Free · ', el('b', {}, held + '/' + MAX_ARTIFACTS), el('span', { class: 'sr-only' }, ' artifacts held. Pick one to keep for this run.'), wide('span', ' · Pick one to keep for this run')),
    el('div', { class: 'cache-offer' }, ...state.cache.offer.map(id => {
      const artifact = artifactById(id);
      const equipment = isEquipment(id);
      return el('button', {
        type: 'button', class: 'cache-card ' + artifact.type, 'aria-label': 'Take ' + artifact.name + '. ' + (equipment ? 'Equipment' : 'Relic') + '. ' + artifact.text,
        onClick: () => takeArtifact(id),
      }, el('span', { class: 'cache-art', 'aria-hidden': 'true' }, artifactArt(artifact)),
      el('span', { class: 'cache-kind', 'aria-hidden': 'true' }, artifact.icon + ' ' + (equipment ? 'Equipment' : 'Relic')),
      el('b', { class: 'cache-name' }, artifact.name),
      el('span', { class: 'cache-short', title: artifact.text }, artifact.short),
      el('span', { class: 'cache-text wide', 'aria-hidden': 'true' }, artifact.text),
      el('span', { class: 'credit' }, 'Art: ' + artifact.artist));
    })),
  );
}
function takeArtifact(id) {
  if (!commit(pickArtifact(state, id))) return;
  panelDialog.close();
  sound.play('reward');
  // Hand new equipment straight to the player: the next creature tapped wears it.
  if (isEquipment(id) && state.board.length + state.bench.length) { gearPicked = id; inspected = 'artifact:' + id; render(); }
  queueMicrotask(maybeOpenCache);
}
function maybeOpenCache() {
  if (screen !== 'game' || state.phase !== 'shop' || playing || panelDialog.open) return;
  if (state.cache && cacheSeen !== state.runId + ':' + state.cache.round) { openCache(); return; }
  if (state.evolution && evolutionSeen !== state.runId + ':' + state.evolution.tier) openEvolutionPanel();
}

// Commander evolution: one of two upgrades after fights 3 and 6, kept for the run.
function openEvolutionPanel() {
  if (!state.evolution || state.phase !== 'shop' || playing || screen !== 'game') return;
  evolutionSeen = state.runId + ':' + state.evolution.tier;
  const commander = commanderById(state.commander);
  openPanel(commander.name + ' evolves',
    el('div', { class: 'cache-offer' }, ...state.evolution.offer.map(id => {
      const option = evolutionById(id);
      return el('button', {
        type: 'button', class: 'cache-card relic', 'aria-label': 'Choose ' + option.name + '. ' + option.text,
        onClick: () => takeEvolution(id),
      }, el('span', { class: 'cache-art', 'aria-hidden': 'true' }, option.icon),
      el('span', { class: 'cache-kind', 'aria-hidden': 'true', title: 'Evolution ' + state.evolution.tier + ' of ' + EVOLUTION_ROUNDS.length }, '⬆ ' + state.evolution.tier + '/' + EVOLUTION_ROUNDS.length),
      el('b', { class: 'cache-name' }, option.name),
      el('span', { class: 'cache-text' }, option.text));
    })));
}
function takeEvolution(id) {
  const picked = pickEvolution(state, id);
  if (!picked.ok || !commit({ ...picked, notice: '✦ ' + evolutionById(id).name })) return;
  panelDialog.close();
  sound.play('reward');
  render();
}

// ----- bench -----
$('#deploy').addEventListener('click', () => {
  selected = null;
  if (act(() => fillBoard(state))) sound.play('click');
});
$('#undo').addEventListener('click', () => {
  if (!lastPlacement || state.phase !== 'shop' || playing) return;
  persist({ ...state, ...lastPlacement });
  lastPlacement = null;
  inspected = selected = null;
  say('Placement undone.');
  render();
});
function renderBench() {
  $('#deploy').disabled = !state.bench.length || state.board.length >= capFor(state.level);
  $('#undo').disabled = !lastPlacement;
  const slots = [];
  for (let index = 0; index < ECONOMY.benchSize; index++) {
    const unit = state.bench[index];
    if (!unit) {
      slots.push(el('div', { class: 'bench-slot empty', 'aria-hidden': 'true' }));
      continue;
    }
    const card = cardById(unit.cardId);
    const hint = pairHint(unit);
    const pressed = selected === unit.instanceId;
    const gear = artifactById(unit.gear);
    slots.push(el('button', {
      type: 'button', class: 'bench-slot unit' + (pressed ? ' selected' : '') + (gearPicked ? ' gear-target' : ''), 'data-drag': state.phase === 'shop' ? 'unit:' + unit.instanceId : null,
      'data-unit': unit.instanceId, 'data-color': card.colors[0] || 'C', 'aria-pressed': pressed ? 'true' : 'false',
      'aria-label': (gearPicked ? 'Equip ' + artifactById(gearPicked).name + ' to bench ' : 'Bench ') + (index + 1) + ': ' + card.name + ', ' + plural(unit.star) + '. ' + roleOf(card).name + '.' + gearText(unit),
      disabled: state.phase !== 'shop' || playing,
      onClick: () => {
        if (gearPicked) { equipTo(unit.instanceId); return; }
        selected = pressed ? null : unit.instanceId; inspected = null; render();
      },
    }, portrait(card, true), roleIcon(card), el('span', { class: 'cell-name' }, card.name), el('span', { class: 'cell-star', 'aria-hidden': 'true' }, stars(unit.star)),
    gear ? el('span', { class: 'gear-badge', 'aria-hidden': 'true', title: gear.name }, gear.icon) : null,
    hint ? el('span', { class: 'merge-badge pair', 'aria-hidden': 'true' }, hint.text) : null));
  }
  fill(benchNode, el('p', { class: 'bench-count', 'aria-label': state.bench.length + ' of ' + ECONOMY.benchSize + ' bench slots used' }, wide('span', 'Bench '), el('b', {}, state.bench.length + '/' + ECONOMY.benchSize)), ...slots);
}

// ----- shop -----
function levelButton() {
  const progress = xpProgress(state.xp);
  if (!progress) return el('span', { class: 'tool level-max', 'aria-label': 'Top level', title: 'Top level' }, 'Max');
  const cost = levelCost(state);
  const space = capFor(state.level + 1) > capFor(state.level) && progress.have + ECONOMY.xpBuyAmount >= progress.need && state.board.length === capFor(state.level) && state.bench.length && state.mana >= cost;
  const label = 'Level up for ' + cost + ' mana, ' + progress.have + ' of ' + progress.need + ' XP to level ' + (state.level + 1);
  // Past the last field slot a level only improves the shop, so the button says so.
  const oddsOnly = capFor(state.level + 1) === capFor(state.level);
  return el('button', {
    type: 'button', class: 'tool level-up' + (space ? ' opens-slot' : ''), 'aria-label': label + (space ? ', opens a field slot now' : oddsOnly ? ', better shop odds' : ''), 'aria-keyshortcuts': 'F', title: 'Buy ' + ECONOMY.xpBuyAmount + ' XP (F). Field up to five recruits. Higher levels improve shop odds.',
    disabled: state.mana < cost, onClick: doLevel,
  }, el('span', { 'aria-hidden': 'true' }, el('i', { class: 'tool-glyph' }, space ? '+▦' : oddsOnly ? '🎲' : '⬆'), wide('span', space ? '+1 slot ' : oddsOnly ? 'Odds ' : 'Level '), el('b', { class: cost < ECONOMY.xpBuyCost ? 'plane-price' : null }, '◆' + cost)), el('span', { class: 'xp-bar', 'aria-hidden': 'true' }, el('span', { style: 'width:' + pct(progress.have, progress.need) + '%' })));
}
function doReroll() { if (state.phase === 'shop' && !playing && act(() => reroll(state))) { sound.play('reroll'); flipShop($('#shop'), feelNow()); } }
function doLevel() {
  if (state.phase !== 'shop' || playing) return;
  const before = state.level;
  if (act(() => buyXp(state)) && state.level > before) { sound.play('levelup'); pulseClass($('#hud-level'), 'feel-pop', 600); }
}
function doLock() { if (state.phase === 'shop' && !playing) act(() => toggleLock(state)); }
// Rounds 4 and 6: swap in the elite rival (one more upgraded creature, +3 mana if beaten), or back.
// Rounds 2 and 5: take this round's bargain, or give it back while it is unspent.
function doBargain() { if (bargainOffered(state) && !playing && act(() => chooseBargain(state, !bargainTaken(state)))) sound.play(bargainTaken(state) ? 'merge' : 'reroll'); }
function doElite() { if (eliteOffered(state) && !playing && act(() => chooseElite(state, state.opponent?.elite !== true))) sound.play(state.opponent?.elite ? 'merge' : 'reroll'); }

// The tag on a shop card; the full reason is in its label and info sheet.
const HINT_LABEL = { front: 'Frontline', ranged: 'Ranged' };
function renderShop() {
  const rerollPrice = rerollCost(state);
  fill($('#shop-tools'),
    levelButton(),
    el('button', {
      type: 'button', class: 'tool reroll', 'aria-label': 'Reroll shop for ' + rerollPrice + ' mana', 'aria-keyshortcuts': 'D', title: 'New offers (D)',
      disabled: state.mana < rerollPrice, onClick: doReroll,
    }, el('i', { class: 'tool-glyph', 'aria-hidden': 'true' }, '↻'), wide('span', 'Reroll '), el('b', { class: rerollPrice < ECONOMY.rerollCost ? 'plane-price' : null, 'aria-hidden': 'true' }, '◆' + rerollPrice)),
    el('button', {
      type: 'button', class: 'tool lock' + (state.shopLocked ? ' on' : ''), 'aria-pressed': state.shopLocked ? 'true' : 'false',
      'aria-label': 'Lock shop for next round', 'aria-keyshortcuts': 'L', title: 'Keep these offers next round (L)', onClick: doLock,
    }, el('i', { class: 'tool-glyph', 'aria-hidden': 'true' }, state.shopLocked ? '🔒' : '🔓'), wide('span', state.shopLocked ? 'Locked' : 'Lock')));
  fill($('#shop'), ...state.shop.map((offer, index) => {
    if (!offer.cardId || offer.sold) return el('div', { class: 'offer-slot' }, el('div', { class: 'offer sold', 'aria-hidden': 'true' }, 'Sold'));
    const card = cardById(offer.cardId);
    const hints = shopHints(state, card);
    const top = hints.find(hint => hint.id !== 'swap');
    const base = baseStats(card, 1);
    const text = describeCard(card, 1);
    const role = roleOf(card);
    const blocked = state.bench.length >= ECONOMY.benchSize && top?.id !== 'merge';
    const buyButton = el('button', {
      type: 'button', class: 'offer' + (top?.id === 'merge' ? ' hint-merge' : ''),
      'aria-label': 'Buy ' + card.name + ' for ' + card.cost + ' mana, shop ' + (index + 1) + (hints.length ? ', ' + hints.map(hint => hint.text).join(', ') : ''),
      'aria-description': role.name + '. Life ' + base.hp + ', attack ' + base.atk + '. ' + cardSentence(card, 1),
      title: card.name + ' — ' + role.name + '. ' + cardSentence(card, 1),
      'data-drag': 'shop:' + index, 'data-color': card.colors[0] || 'C',
      disabled: state.mana < card.cost || blocked,
      onClick: event => {
        const from = event.currentTarget.getBoundingClientRect(), benchBefore = state.bench.length; // feel: for the card's flight
        if (act(() => buy(state, index))) { sound.play('buy'); buyFeel(from, card, benchBefore); }
      },
    }, withFigureFallback(el('img', { class: 'shop-print', alt: '', loading: 'eager', fetchpriority: 'high',
      referrerpolicy: 'no-referrer', draggable: 'false', src: card.art }), card),
    el('span', { class: 'cost-pip', 'aria-hidden': 'true' }, String(card.cost)),
    el('span', { class: 'role-icon', 'aria-hidden': 'true', title: role.name }, role.icon),
    el('span', { class: 'offer-colors', 'aria-hidden': 'true' }, ...pips(card.colors)),
    top ? el('span', { class: 'hint ' + top.id, 'aria-hidden': 'true', title: top.text }, top.label || HINT_LABEL[top.id] || top.text) : null,
    el('span', { class: 'cell-name' }, card.name),
    el('span', { class: 'offer-text wide', 'aria-hidden': 'true' }, text.short),
    el('span', { class: 'offer-meta', 'aria-hidden': 'true' }, role.name + ' · ♥' + base.hp + ' ⚔' + base.atk));
    const about = el('button', {
      type: 'button', class: 'offer-about', 'aria-label': 'What does ' + card.name + ' do?',
      onClick: () => { inspected = 'shop:' + index; selected = null; render(); },
    }, 'i');
    return el('div', { class: 'offer-slot' }, buyButton, about);
  }));
  const empty = state.board.length === 0;
  const pay = incomePreview(state, false);
  const short = ECONOMY.interestStep - (state.mana % ECONOMY.interestStep);
  fill($('#fight-box'),
    state.cache
      ? el('button', { type: 'button', class: 'primary big cache-ready', 'aria-label': 'Open the Artifact Cache before you fight', onClick: openCache }, 'Cache ✧')
      : state.evolution
      ? el('button', { type: 'button', class: 'primary big cache-ready', 'aria-label': 'Choose your commander’s evolution before you fight', onClick: openEvolutionPanel }, 'Evolve ✦')
      // With only reserves, Fight fields them first (see onFight); it waits only with no creatures at all.
      : el('button', { type: 'button', class: 'primary big', disabled: empty && !state.bench.length, 'aria-keyshortcuts': 'Space', onClick: onFight }, 'Fight'),
    eliteOffered(state) && !state.cache && !state.evolution ? eliteToggle() : null,
    bargainOffered(state) && !state.cache && !state.evolution ? bargainToggle() : null,
    // Interest as a number: "+2" earned next round, or "3→+1" mana still to bank for the next point.
    el('p', { class: 'mana-line' }, pay.interest
      ? el('span', { class: 'interest on', title: '+1 mana next round for every ' + ECONOMY.interestStep + ' you hold, up to ' + ECONOMY.interestMax }, '+' + pay.interest, wide('span', ' interest'), el('span', { class: 'sr-only' }, ' interest next round'))
      : el('span', { class: 'interest', title: 'Bank ' + short + ' more mana for +1 next round' }, short + '→+1', wide('span', ' interest'), el('span', { class: 'sr-only' }, ' mana to interest'))),
    empty ? el('p', { class: 'fight-hint wide', 'aria-hidden': 'true' }, state.bench.length ? 'Place or fill board' : 'Recruit a creature') : null);
}

function eliteToggle() {
  const on = state.opponent?.elite === true;
  const label = on ? 'Elite rival on: win for +' + ELITE_REWARD + ' mana. Press to face the usual rival.' : 'Face the elite rival: one more upgraded creature, +' + ELITE_REWARD + ' mana if you win.';
  return el('button', { type: 'button', class: 'elite-toggle' + (on ? ' on' : ''), 'aria-pressed': String(on), 'aria-label': label, title: label, onClick: doElite },
    icon('flame'), el('b', { 'aria-hidden': 'true' }, '+' + ELITE_REWARD), wide('span', ' Elite'));
}

function bargainToggle() {
  const deal = bargainById(bargainFor(state.seed, state.round));
  const on = !!bargainTaken(state);
  const label = deal.name + (on ? ' taken: ' : ': ') + deal.text + (on ? ' Press to give it back.' : ' Press to take it.');
  return el('button', { type: 'button', class: 'bargain-toggle' + (on ? ' on' : ''), style: '--deal:' + deal.color, 'aria-pressed': String(on), 'aria-label': label, title: label, onClick: doBargain },
    el('i', { 'aria-hidden': 'true' }, deal.icon), el('b', { 'aria-hidden': 'true' }, bargainShort(deal)), wide('span', ' ' + deal.name));
}

// ----- info sheet -----
function rulesBlock(card, star, others = []) {
  const info = describeCard(card, star, others);
  return el('div', { class: 'rules' },
    el('p', { class: 'rules-role' }, info.role),
    el('ul', { class: 'rules-lines' }, ...info.lines.map(line => el('li', {},
      line.name === 'Ability' || line.name === 'Vanilla' ? null : el('b', {}, line.name + '. '), line.text))));
}
// Stats as icons and numbers; each one's word is its tooltip and is read aloud.
function statLine(stats) {
  const stat = (glyph, value, word) => el('span', { title: word }, el('i', { 'aria-hidden': 'true' }, glyph), String(value), el('span', { class: 'sr-only' }, ' ' + word.toLowerCase()));
  return el('p', { class: 'stat-line' },
    stat('♥', stats.hp, 'Life'), stat('⚔', stats.atk, 'Attack'), stat('⏱', stats.interval, 'Beats between attacks'),
    stats.shield ? stat('⛨', stats.shield, 'Shield') : null);
}
function commanderInfo(commander, held = null) {
  const tiers = EVOLUTIONS[commander.id] || [];
  const chosen = new Set((held || []).map(option => option.id));
  return [
    // Passive and spell: a glyph, the name and what it does; the timing as numbers.
    el('div', { class: 'power-line passive' }, el('b', {}, el('span', { 'aria-hidden': 'true', title: 'Passive' }, '✦ '), el('span', { class: 'sr-only wide-show' }, 'Passive: '), commander.passive.name), el('p', {}, commander.passive.text)),
    el('div', { class: 'power-line spell' }, el('b', {}, el('span', { 'aria-hidden': 'true', title: 'Spell' }, '⚡ '), el('span', { class: 'sr-only wide-show' }, 'Spell: '), commander.spell.name,
      el('small', { class: 'spell-time', title: 'First at beat ' + commander.spell.first + ', then every ' + commander.spell.every + ' beats' }, ' ⏱' + commander.spell.first + ' ↻' + commander.spell.every)), el('p', {}, commander.spell.text)),
    // Its evolutions: what it has, or the choices ahead after fights 3 and 6.
    ...tiers.map((options, index) => {
      const taken = options.find(option => chosen.has(option.id));
      const label = 'Evolution after fight ' + EVOLUTION_ROUNDS[index];
      // Taken: its name and effect. Ahead: the options as icons and names; each effect is its tooltip.
      return taken
        ? el('div', { class: 'power-line passive', title: label }, el('b', {}, taken.icon + ' ' + taken.name), el('p', {}, taken.text))
        : el('div', { class: 'power-line evo-ahead', title: label + (held ? ' · not chosen yet' : ' · choose one') },
          el('span', { class: 'sr-only' }, label + ': '), el('small', { 'aria-hidden': 'true' }, '⬆' + EVOLUTION_ROUNDS[index]),
          ...options.map(option => el('span', { class: 'evo-option', title: option.text }, option.icon + ' ' + option.name, el('span', { class: 'sr-only' }, ': ' + option.text))));
    }),
  ];
}
function infoHead(card, title, sub) {
  return el('div', { class: 'info-head' }, el('span', { class: 'portrait' }, portrait(card, false)),
    el('div', {}, el('p', { class: 'info-name' }, title), el('p', { class: 'info-role' }, sub)));
}
const doneButton = () => el('button', { type: 'button', class: 'tool', onClick: () => { inspected = null; selected = null; gearPicked = null; render(); } }, 'Done');

function infoCard() {
  if (state.phase !== 'shop' || playing || screen !== 'game') return null;
  if (inspected?.startsWith('commander:')) {
    const [, id, side = 'A'] = inspected.split(':');
    const commander = commanderById(id);
    if (!commander) return null;
    return [infoHead(commander, commander.name, 'Commander · ' + commander.plan.name), ...commanderInfo(commander, evolutionsOf(side)),
      el('p', { class: 'credit' }, 'Art: ' + commander.artist + ' via Scryfall'), el('div', { class: 'info-actions' }, doneButton())];
  }
  if (inspected?.startsWith('artifact:')) return artifactInfo(inspected.slice(9), false);
  if (inspected?.startsWith('foe-artifact:')) return artifactInfo(inspected.slice(13), true);
  if (inspected?.startsWith('shop:')) {
    const index = Number(inspected.split(':')[1]);
    const offer = state.shop[index];
    if (!offer?.cardId || offer.sold) return null;
    const card = cardById(offer.cardId);
    const role = roleOf(card);
    const hints = shopHints(state, card);
    const blocked = state.bench.length >= ECONOMY.benchSize && hints[0]?.id !== 'merge';
    return [infoHead(card, card.name, role.icon + ' ' + role.name + ' · ' + card.cost + ' mana'),
      statLine(baseStats(card, 1)), rulesBlock(card, 1, ownCards()),
      ...hints.map(hint => el('p', { class: 'fit-line' }, '✦ ' + hint.text)),
      blocked ? el('p', {}, 'Bench full. Make room before buying.') : null,
      el('div', { class: 'info-actions' },
        el('button', { type: 'button', class: 'tool', disabled: state.mana < card.cost || blocked, onClick: () => { inspected = null; if (act(() => buy(state, index))) sound.play('buy'); } }, 'Buy for ' + card.cost + ' mana'),
        doneButton())];
  }
  if (inspected?.startsWith('B:')) {
    const unit = state.opponent?.units?.find(entry => 'B:' + entry.instanceId === inspected);
    if (!unit) return null;
    const card = cardById(unit.cardId);
    return [infoHead(card, 'Enemy ' + card.name + ' ' + stars(unit.star), roleOf(card).icon + ' ' + roleOf(card).name),
      statLine(shownStats(unit, state.opponent.units)), gearLine(unit), rulesBlock(card, unit.star), el('div', { class: 'info-actions' }, doneButton())];
  }
  const unit = selected && findUnit(selected);
  if (!unit) return null;
  const card = cardById(unit.cardId);
  const onBoard = state.board.some(entry => entry.instanceId === unit.instanceId);
  return [infoHead(card, card.name + ' ' + stars(unit.star), roleOf(card).icon + ' ' + roleOf(card).name + (onBoard ? ' · on the field' : ' · on the bench')),
    statLine(onBoard ? shownStats(unit, state.board) : baseStats(card, unit.star)), gearLine(unit), rulesBlock(card, unit.star, ownCards(unit.instanceId)),
    ...(!onBoard && state.board.length < capFor(state.level) ? fieldChanges(state, [...state.board, unit]).map(change => el('p', { class: 'fit-line' }, '✦ ' + change.text)) : []),
    unit.star < 3 ? el('p', { class: 'note' }, (unit.star === 1 ? 'Three copies merge into 2★: +80% life and attack.' : 'Three 2★ copies merge into 3★: the strongest form.')) : null,
    el('p', { class: 'credit' }, 'Art: ' + (ARTISTS[card.id] || 'Scryfall') + ' via Scryfall · 3D figure: original'),
    el('div', { class: 'info-actions' },
      el('button', { type: 'button', class: 'tool', 'aria-keyshortcuts': 'E', onClick: () => { if (act(() => sell(state, unit.instanceId))) sound.play('sell'); } }, 'Sell ' + card.name + ' for ' + sellValue(card, unit.star) + ' mana'),
      onBoard ? el('button', { type: 'button', class: 'tool', onClick: () => act(() => recall(state, unit.instanceId)) }, 'Move to bench') : null,
      unit.gear ? el('button', { type: 'button', class: 'tool', onClick: () => act(() => unequip(state, unit.instanceId)) }, 'Unequip') : null,
      ...(unit.gear ? [] : (state.artifacts || []).filter(id => isEquipment(id) && !wearerOf(id)).map(id => el('button', {
        type: 'button', class: 'tool equip', onClick: () => { gearPicked = id; equipTo(unit.instanceId); },
      }, 'Equip ' + artifactById(id).icon + ' ' + artifactById(id).name))),
      doneButton())];
}
function gearLine(unit) {
  const gear = artifactById(unit.gear);
  return gear ? el('p', { class: 'gear-line' }, el('b', {}, gear.icon + ' ' + gear.name + '. '), gear.text) : null;
}
function renderInfo() {
  const kids = infoCard()?.filter(Boolean);
  infoNode.hidden = !kids;
  document.body.classList.toggle('has-info', !!kids);
  if (kids) {
    // Head, then a scrolling body, then the buttons: a side card on wide
    // screens, a sheet over the shop on short phone screens.
    const actions = kids.at(-1)?.classList?.contains('info-actions') ? kids.pop() : null;
    const head = kids.shift();
    fill(infoNode, head, el('div', { class: 'info-body' }, ...kids), actions);
    const color = inspected?.startsWith('commander:') ? null : (selected && findUnit(selected) ? cardById(findUnit(selected).cardId).colors[0] : null);
    if (color) infoNode.dataset.color = color; else delete infoNode.dataset.color;
  }
}

// ----- after a fight -----
// The cards a player holds (board and bench), for combo connections.
function ownCards(except = null) {
  return [...state.board, ...state.bench].filter(unit => unit.instanceId !== except).map(unit => cardById(unit.cardId));
}
// The combos that fired, for the results screen.
function comboSummary(result) {
  const rows = comboReport(result, 'A');
  const evolved = evolutionReport(result, 'A');
  if (!rows.length && !evolved.length) return null;
  return el('details', { class: 'result-bond result-combos' }, el('summary', { title: 'Combo triggers' }, '∞ ' + rows.reduce((sum, row) => sum + row.fires, 0), el('span', { class: 'sr-only wide-show' }, ' combo triggers')),
    el('ul', {}, ...rows.slice(0, 6).map(row => el('li', {}, row.text))),
    evolved.length ? el('p', { class: 'note' }, 'Commander evolutions: ' + evolved.map(row => row.text).join(' ')) : null,
    result.loops ? el('p', { class: 'note' }, 'A chain of triggers looped and was stopped.') : null);
}
function damageSummary(result) {
  const rows = damageReport(result);
  if (!rows.length) return null;
  const top = Math.max(...rows.map(row => row.damage), 1);
  const column = (side, title) => {
    const mine = rows.filter(row => row.side === side).slice(0, 4);
    return el('div', { class: 'dmg-col' }, el('h3', {}, title),
      mine.length ? el('ol', {}, ...mine.map(row => el('li', { class: 'dmg-row side-' + side, 'data-enter': '' },
        el('span', { class: 'dmg-name' }, row.name),
        el('span', { class: 'dmg-bar', 'aria-hidden': 'true' }, el('span', { style: '--w:' + pct(row.damage, top) + '%;width:' + pct(row.damage, top) + '%' })),
        el('span', { class: 'dmg-num', 'data-count': String(row.damage) }, String(row.damage)))))
        : el('p', { class: 'note' }, '0'));
  };
  return el('section', { class: 'damage-summary', 'aria-label': 'Damage dealt' }, el('h2', { class: 'sr-only wide-show' }, 'Damage dealt'),
    el('div', { class: 'dmg-cols' }, column('A', 'Yours'), column('B', 'Theirs')));
}
function outcomeOf(result) {
  const record = state.record ? state.record.wins + '–' + state.record.losses : '';
  if (state.phase === 'victory') return { tone: 'win', title: 'Victory!', short: '🏆 ' + record, text: 'You beat the boss and finished the expedition ' + record + '.' };
  if (state.phase === 'defeat') {
    const text = state.endReason === 'boss' ? 'The boss won. Your expedition ends ' + record + '.' : 'Your life reached 0. The expedition ends ' + record + '.';
    return { tone: 'loss', title: 'Expedition over', short: record, text };
  }
  if (!result) return null;
  if (result.winner === 'A') return { tone: 'win', title: 'Victory', short: (ECONOMY.roundsToWin - state.round) + ' to go', text: 'You win this fight. ' + (ECONOMY.roundsToWin - state.round) + ' fights to go.' };
  const enemies = result.survivors?.B ?? 0;
  const why = enemies ? ' (' + enemies + (enemies === 1 ? ' enemy' : ' enemies') + ' survived, plus ' + result.round + ' for the round)' : '';
  // All in: a lost bet costs more life.
  const bet = state.bargain?.lost || 0;
  const lost = result.healthLoss.A + bet;
  return { tone: 'loss', title: result.winner === 'draw' ? 'Draw' : 'Defeat', short: '−' + lost + ' ♥', text: 'You lose ' + lost + ' life' + why + (bet ? ', and ' + bet + ' for the lost bet' : '') + '.' };
}
function logSection(lines) {
  const list = el('ol', { id: 'result-log', class: 'combat-log result-log', 'aria-label': 'Combat log' }, ...lines.map(line => el('li', {}, line)));
  const button = el('button', {
    type: 'button', class: 'log-toggle', 'aria-expanded': 'false', 'aria-controls': 'result-log',
    onClick: () => {
      const open = list.classList.toggle('is-open');
      button.setAttribute('aria-expanded', String(open));
      button.setAttribute('aria-label', open ? 'Hide combat log' : 'Combat log');
    },
    'aria-label': 'Combat log', title: 'Combat log',
  }, el('span', { class: 'narrow' }, 'Log'), wide('span', 'Combat log'));
  return { list, button };
}
function renderResults() {
  const show = screen === 'game' && !playing && state.phase !== 'shop';
  resultsNode.hidden = !show;
  document.body.classList.toggle('after', show);
  if (!show) return;
  const result = state.lastResult;
  const outcome = outcomeOf(result);
  const insights = result ? (lastInsights?.result === result ? lastInsights.value : fightInsights(result, 'A')) : null;
  lastInsights = { result, value: insights };
  const mvp = insights?.mvp;
  const mvpCard = mvp ? (tokenCard(mvp.cardId) ? null : cardById(mvp.cardId)) : null;
  const bond = BONDS.find(item => item.key === result?.bonds?.A);
  const ended = state.phase === 'victory' || state.phase === 'defeat';
  const next = state.phase === 'resolve'
    ? el('button', { type: 'button', class: 'primary big', onClick: goNext }, 'Next round')
    : el('button', { type: 'button', class: 'primary big', onClick: () => openPick(state.mode) }, 'New run');
  const rewards = ended && lastRewards ? el('div', { class: 'rewards', 'aria-label': 'Rewards' },
    el('span', { title: 'Shards', 'data-enter': '' }, el('b', { 'data-count': String(lastRewards.shards), 'data-prefix': '+' }, '+' + lastRewards.shards), icon('shard'), el('span', { class: 'sr-only wide-show' }, ' shards')),
    el('span', { 'data-enter': '' }, el('b', { 'data-count': String(lastRewards.xp), 'data-prefix': '+' }, '+' + lastRewards.xp), ' XP'),
    ...lastRewards.gained.map(entry => el('span', {}, '🏆 ' + entry.name))) : null;
  const log = logSection(result?.log || state.lastLog || []);
  fill(resultsNode, el('div', { class: 'results-card' },
    outcome ? el('div', { class: 'results-hero' },
      el('h2', { class: 'results-title ' + outcome.tone }, outcome.title),
      el('p', { class: 'result results-sub ' + outcome.tone, title: outcome.text }, el('span', { class: 'narrow', 'aria-hidden': 'true' }, outcome.short), el('span', { class: 'sr-only wide-show' }, outcome.text))) : null,
    el('div', { class: 'results-body' },
      mvp ? el('div', { class: 'mvp' }, mvpCard ? el('span', { class: 'portrait' }, portrait(mvpCard, false)) : null,
        el('div', {}, el('b', {}, 'MVP'), el('strong', {}, mvp.name + ' ' + stars(mvp.star)),
          el('span', { class: 'note mvp-stats' }, ...[[mvp.damage, '⚔', 'damage'], [mvp.kills, '☠', 'kills'], [mvp.healing, '✚', 'healing'], [mvp.shielding, '⛨', 'shields']].filter(([n]) => n)
            .map(([n, glyph, word]) => el('span', { title: word }, el('i', { 'aria-hidden': 'true' }, glyph), String(n), el('span', { class: 'sr-only wide-show' }, ' ' + word)))))) : null,
      // Two lessons at most; the rest of the fight is in the log.
      insights?.lines.length ? el('ul', { class: 'insights', 'aria-label': 'What happened' }, ...insights.lines.slice(mvp ? 1 : 0, (mvp ? 1 : 0) + 2).map(line => el('li', { class: line.tone }, line.text))) : null,
      bond ? el('details', { class: 'result-bond' }, el('summary', { title: colorNames(bond.key) }, '✦ ' + bond.name), el('p', {}, bond.text)) : null,
      result ? comboSummary(result) : null,
      result ? damageSummary(result) : null,
      ended ? runRecap() : null,
      rewards,
      result ? el('button', { type: 'button', class: 'tool replay-link', onClick: () => openLeaderboard('history') }, icon('play'), 'Replays & sharing') : null,
      practice() && ended ? el('p', { class: 'note' }, 'Practice · no rewards') : null,
      state.match?.source === 'player' ? el('p', { class: 'unranked', title: 'A board another player recorded earlier. It is not live play, and nothing here is ranked.' }, 'Recorded board · unranked') : null),
    log.list,
    el('div', { class: 'results-actions' }, next,
      result && arena ? el('button', { type: 'button', class: 'tool', 'aria-label': 'Watch again', title: 'Watch again', onClick: replayFight }, '↺', wide('span', ' Watch again')) : null,
      ended ? el('button', { type: 'button', class: 'tool', onClick: () => showScreen('home') }, 'Home') : null,
      log.button)));
  // Numbers count up and rows come in once per result, not on every repaint.
  if (result !== countedResult) { countedResult = result; countUp(resultsNode, feelNow()); }
}
let countedResult = null;
// The end of an expedition looks back on the run: each round's win or loss and
// the field that finished it.
function runRecap() {
  const path = roundHistory();
  const field = [...state.board].sort((a, b) => b.star - a.star || (cardById(b.cardId)?.cost || 0) - (cardById(a.cardId)?.cost || 0)).slice(0, 8);
  return el('section', { class: 'run-recap', 'aria-label': 'Your expedition' },
    el('ol', { class: 'recap-path', 'aria-label': 'Rounds' }, ...path.map((tone, i) => el('li', { class: tone + (i + 1 === BOSS_ROUND ? ' boss' : ''), 'data-enter': '', title: 'Round ' + (i + 1) + ': ' + tone },
      el('b', { 'aria-hidden': 'true' }, tone === 'win' ? '✓' : '✕'), el('span', { class: 'sr-only' }, 'Round ' + (i + 1) + ', ' + tone)))),
    field.length ? el('ul', { class: 'recap-field', 'aria-label': 'Final field' }, ...field.map(unit => {
      const card = tokenCard(unit.cardId) ? null : cardById(unit.cardId);
      return el('li', { 'data-enter': '', title: (card?.name || '') + ' ' + stars(unit.star) },
        card ? el('span', { class: 'portrait' }, portrait(card, false)) : null,
        el('i', { class: 'recap-stars', 'aria-hidden': 'true' }, '★'.repeat(unit.star)),
        el('span', { class: 'sr-only' }, (card?.name || 'Token') + ', ' + unit.star + ' star'));
    })) : null);
}

// ----- battle controls and commander meters -----
function renderBattleBar() {
  battleBar.hidden = !playing;
  if (!playing) { overlay.replaceChildren(); return; }
  fill(battleBar,
    el('h2', { class: state.round >= BOSS_ROUND ? 'boss-tag' : 'sr-only' }, state.round >= BOSS_ROUND ? 'Boss' : 'Battle'),
    el('button', { type: 'button', class: 'tool', 'aria-label': 'Speed ' + (state.settings.speed || 1) + '×', title: 'Fight speed', onClick: toggleSpeed }, wide('span', 'Speed '), (state.settings.speed || 1) + '×'),
    el('button', { type: 'button', class: 'tool', 'aria-label': 'Skip to result', title: 'Skip (Space)', 'aria-keyshortcuts': 'Space', onClick: skipFight }, '⏭', wide('span', ' Skip')));
}
// Keep only the current pair of cards. Spell playback reuses the loaded
// image node or a local glyph. It never initiates a request at cast time.
function prepareSpellArt() {
  if (!motionOn()) return;
  const ids = [state.commander, state.opponent?.commander];
  for (const id of spellArt.keys()) if (!ids.includes(id)) spellArt.delete(id);
  for (const id of ids) {
    if (spellArt.has(id)) continue;
    const art = commanderById(id)?.spell.art;
    if (art) spellArt.set(id, el('img', { alt: '', decoding: 'async', fetchpriority: 'low', referrerpolicy: 'no-referrer', src: art }));
  }
}
function makeMeters(result) {
  metersDirty = true;
  overlay.replaceChildren();
  for (const side of ['A', 'B']) {
    const id = side === 'A' ? state.commander : state.opponent?.commander;
    const commander = commanderById(id);
    meters[side] = null;
    if (!commander) continue;
    const bar = el('i', { style: 'transform:scaleX(0);transform-origin:left' });
    const node = el('div', { class: 'meter side-' + side }, el('b', {}, commander.spell.name), el('span', { class: 'ring' }, bar));
    node.addEventListener('animationend', () => node.classList.remove('cast'));
    overlay.append(node);
    meters[side] = { node, bar, commander, attempts: result.commanders[side]?.attempts || [] };
  }
}
// A fixed camera keeps its projection between layout changes. Read both
// bounding boxes before positioning either meter. Ordinary ticks change only
// a compositor transform and the ready state.
function placeMeters() {
  const width = canvas.clientWidth || innerWidth;
  const top = overlay.getBoundingClientRect().top;
  const positions = [];
  for (const side of ['A', 'B']) {
    const meter = meters[side];
    if (!meter) continue;
    const point = arena.commanderPoint(side);
    const panel = $(side === 'A' ? '#side-a' : '#side-b')?.getBoundingClientRect();
    const floor = panel?.height ? panel.bottom - top + meter.node.offsetHeight + 4 : 0;
    positions.push([meter.node, Math.max(62, Math.min(width - 62, point.x)), Math.max(floor, point.y)]);
  }
  for (const [node, x, y] of positions) {
    node.style.left = x + 'px';
    node.style.top = y + 'px';
  }
  metersDirty = false;
}
function updateMeters(tick) {
  if (!arena) return;
  if (metersDirty) placeMeters();
  for (const side of ['A', 'B']) {
    const meter = meters[side];
    if (!meter) continue;
    const spell = meter.commander.spell;
    const charge = spellCharge(meter.attempts, tick, meter.attempts.length ? spell.every : spell.first);
    const value = Math.max(0, Math.min(1, charge));
    if (meter.value === value) continue;
    meter.bar.style.transform = 'scaleX(' + value + ')';
    if ((meter.value === 1) !== (value === 1)) meter.node.classList.toggle('ready', value === 1);
    meter.value = value;
  }
}
let spellTimer = 0;
function spellBanner(event) {
  const node = $('#spell-banner');
  const commander = commanderById(event.side === 'A' ? state.commander : state.opponent?.commander);
  if (!commander || event.spellKind === 'spark') return;
  const meter = meters[event.side];
  meter?.node.classList.add('cast');
  const image = spellArt.get(commander.id);
  const art = image?.complete && image.naturalWidth ? image : icon(spellIcons[commander.spell.kind] || 'star', 'spell-glyph');
  fill(node, art,
    el('span', {}, el('b', {}, commander.spell.name), el('small', {}, (event.side === 'A' ? 'Your ' : 'Enemy ') + shortName(commander.name) + ' casts')));
  node.className = 'spell-banner side-' + event.side;
  node.hidden = false;
  clearTimeout(spellTimer);
  spellTimer = setTimeout(() => { node.hidden = true; }, Math.max(750, 1450 / (state.settings.speed || 1)));
}

// ----- render -----
function render() {
  renderUpdate();
  document.body.classList.toggle('no-motion', !motionOn());
  document.body.classList.toggle('low-fx', state.settings.effects === 'low'); // feel.css tones down under Low effects
  document.body.classList.toggle('shop-phase', state.phase === 'shop' && !playing);
  document.body.classList.toggle('battle', playing);
  document.body.className = document.body.className.replace(/\bscreen-\w+/g, '').trim() + ' screen-' + screen;
  $('#home').hidden = screen !== 'home';
  $('#pick').hidden = screen !== 'pick';
  $('#gate').hidden = screen !== 'gate';
  $('#tray').hidden = !(screen === 'game' && state.phase === 'shop' && !playing);
  if (screen === 'home') renderHome();
  if (screen === 'pick') renderPick();
  if (screen === 'gate') renderGate();
  if (screen !== 'home') flight?.finish();
  // Rewards fly in first; a commander they unlocked is revealed after.
  if (screen === 'home' && !flight && owedRewards() && !panelDialog.open && !settings.open) requestAnimationFrame(flyRewards);
  else if (screen === 'home' && !flight && profile.heroes.fresh.length && !panelDialog.open && !settings.open) queueMicrotask(() => revealUnlock(profile.heroes.fresh[0]));
  if (screen === 'game') {
    renderHud();
    renderSides();
    if (state.phase === 'shop') { renderBench(); renderShop(); prepareSpellArt(); }
  }
  renderInfo();
  renderResults();
  renderBattleBar();
  renderCells();
  syncArena();
  refreshBand();
  renderTutorial();
  updateMusic();
  seekOpponent();
  maybeOpenCache();
}

function commit(result) {
  if (!result?.ok) { say(result?.error || '', 'error'); return false; }
  if (selected && !result.state.board.some(unit => unit.instanceId === selected) && !result.state.bench.some(unit => unit.instanceId === selected)) selected = null;
  // Only undo movement. Purchases, sales, shop RNG, XP and profile rewards
  // are never rewound, and a recorded opponent arriving late is retained.
  const next = result.state;
  const before = formation(state.board);
  const after = formation(next.board);
  const placement = state.phase === 'shop' && next.phase === 'shop' && state.mana === next.mana &&
    state.nextId === next.nextId && state.shopLocked === next.shopLocked && String(state.artifacts) === String(next.artifacts);
  lastPlacement = placement ? { board: state.board, bench: state.bench, waiting: state.waiting } : null;
  const gained = after.active && (!before.active || after.key !== before.key);
  const merged = /merges into/.test(result.notice || '');
  let upgrade;
  if (merged) {
    const before = new Set([...state.board, ...state.bench].map(unit => unit.instanceId));
    upgrade = [...next.board, ...next.bench].find(unit => !before.has(unit.instanceId) && unit.star > 1);
    if (upgrade && next.board.includes(upgrade)) celebrateKey = 'A:' + upgrade.instanceId;
  }
  const manaBefore = state.mana, manaAfter = next.mana;
  const manaFrom = manaAfter > manaBefore ? manaSource(state, next) : null;
  if (manaFrom === null) settleMana();
  const ringShare = manaFrom ? solRingShare(state, next, manaAfter - manaBefore) : null;
  persist(result.state);
  if (manaFrom) flyMana(ringShare ? [{ from: manaFrom, amount: manaAfter - manaBefore - ringShare.amount }, ringShare] : manaFrom, manaAfter - manaBefore, manaBefore);
  noteProfile(result.merges);
  // A new bond shows itself as its colors swirling around your commander; the
  // name goes to screen readers only.
  if (upgrade) {
    const card = cardById(upgrade.cardId);
    const stats = baseStats(card, upgrade.star);
    say(card.name + ' ' + stars(upgrade.star) + ' · Base ' + stats.atk + ' attack · ' + stats.hp + ' life', 'good');
  } else say(result.notice || '', 'info');
  render();
  if (gained) {
    announce(after.bond.name + ' bond active.');
    const colors = after.key.split('');
    arena?.bondSwirl?.('A', colors);
    if (!merged) sound.play('ability');
  }
  if (upgrade) {
    const slot = state.bench.findIndex(unit => unit.instanceId === upgrade.instanceId);
    if (slot >= 0) benchNode.querySelectorAll('.bench-slot')[slot]?.classList.add('just-merged');
  }
  if (merged) sound.play(/3 stars/.test(result.notice) ? 'upgrade' : 'merge');
  return true;
}
function act(change) {
  inspected = null;
  gearPicked = null;
  return commit(change());
}
function noteProfile(merges) {
  if (practice()) return;
  const { profile: next, gained } = noteRun(profile, state, Date.now(), merges);
  if (next !== profile) saveProfile(next);
  if (gained.length) celebrate(gained);
}
function celebrate(gained) {
  for (const entry of gained) setTimeout(() => { say('🏆 ' + entry.name + ' · +' + entry.shards + ' shards', 'good'); sound.play('reward'); }, 300);
}

function toggleSpeed() {
  const speed = (state.settings.speed || 1) >= 3 ? 1 : (state.settings.speed || 1) + 1;
  persist(updateSettings(state, { speed }));
  renderBattleBar();
}
// ----- game feel hooks (numbers and helpers in autobattler/feel.mjs) -----
// The feel settings: reduced motion, Low effects and Battery saver.
function feelNow() {
  return { motion: motionOn(), effects: state.settings.effects || 'full', quality: graphics() };
}
// Fight banners play in steps ("Round 3", "Fight!", "Round won"), each with its sound.
let cancelBanner = () => {};
function showBanner(steps, onStep) {
  cancelBanner();
  cancelBanner = playBanner($('#round-banner'), steps, feelNow(), onStep);
}
// A bought card arcs from the shop into its bench slot (or the slot it merged into).
function buyFeel(from, card, benchBefore) {
  const slots = benchNode.querySelectorAll('.bench-slot');
  const slot = benchNode.querySelector('.bench-slot.just-merged') || (state.bench.length > benchBefore ? slots[state.bench.length - 1] : null);
  flyCard(from, slot, { art: card.art, feel: feelNow() });
}

// ----- fights -----
function onFight() {
  if (playing || state.phase !== 'shop' || screen !== 'game') return;
  if (state.cache) { openCache(); return; }
  if (state.evolution) { openEvolutionPanel(); return; }
  // An empty field with creatures in reserve: place them, then fight.
  if (!state.board.length && state.bench.length && !act(() => fillBoard(state))) return;
  if (!state.board.length) { say('Recruit a creature first.', 'error'); return; }
  let result;
  try {
    result = fight(state, timeSimulation);
  } catch (error) {
    // A recorded opponent that cannot be fought (say, from an older field) must
    // never leave Fight dead: face this round's AI board instead.
    console.error('Mana Legends: fight failed', error);
    if (state.match?.source === 'player') {
      try { result = fight(useAiOpponent(state), timeSimulation); } catch (again) { console.error('Mana Legends: AI fight failed', again); }
    }
    if (!result) { say('That fight could not start. Try again.', 'error'); return; }
  }
  if (!result.ok) { say(result.error, 'error'); return; }
  selected = null;
  inspected = null;
  lastPlacement = null;
  lifeBefore = state.health;
  const outcome = result.state;
  persist(outcome);
  afterFightProfile();

  play(outcome.lastResult, true);
}
// While a fresh fight plays, the HUD keeps the life you had going in; the round's
// loss lands with the enemy commander's strike at the end (see stage commanderStrike).
let lifeShown = null;
// Life going into the fight being played: life can't drop below 0, so the
// loss added back to what is left can overshoot it.
let lifeBefore = null;
function lifeStruck(amount) {
  lifeShown = null;
  const pill = $('#hud-life');
  fill(pill, el('b', {}, String(state.health)), el('span', { class: 'sr-only wide-show' }, ' life'));
  pill.style.setProperty('--life', Math.max(0, Math.min(1, state.health / ECONOMY.startHealth)).toFixed(3));
  pill.classList.remove('struck');
  void pill.offsetWidth;
  pill.classList.add('struck');
  const rect = pill.getBoundingClientRect();
  const tag = el('span', { class: 'life-drop', 'aria-hidden': 'true', style: 'left:' + Math.round(rect.left + rect.width / 2) + 'px;top:' + Math.round(rect.bottom + 4) + 'px' }, '-' + amount);
  document.body.append(tag);
  setTimeout(() => tag.remove(), 1400);
}
function play(result, fresh) {
  if (!arena || !motionOn()) {
    render();
    if (fresh) fightEndCue(state);
    return;
  }
  freshPlayback = fresh;
  playing = true;
  skipping = false;
  killRun = null; comboRun = null;
  sceneKey = '';
  lifeShown = fresh && result === state.lastResult && result.healthLoss?.A ? (lifeBefore ?? state.health + result.healthLoss.A) : null;
  lifeBefore = null;
  render();
  makeMeters(result);
  showBanner(introSteps(state.round, state.round >= BOSS_ROUND, state.settings.speed || 1), (step, index) => sound.play(index ? 'fight' : 'round'));
  arena.play(result, {
    cardFor,
    rimFor: side => (side === 'A' ? rimColor() : null),
    commanders: commanderScene(),
    speed: () => state.settings.speed || 1,
    onTick: updateMeters,
    onSpell: event => { spellBanner(event); sound.play('spell'); },
    onBossMove(event, phase) {
      if (skipping) return;
      sound.play(phase === 'warn' ? 'boss-warn' : 'boss-hit');
    },
    onCue: key => { if (!skipping) sound.play(key); },
    onStrike(strike) {
      if (strike.phase === 'cast') sound.play('spell');
      else { sound.play(strike.to === 'A' ? 'defeat-hit' : 'shot'); if (strike.to === 'A' && lifeShown !== null) lifeStruck(strike.amount); }
    },
    onImpact(event, crit) { sound.play(crit ? 'critical' : event.amount >= 40 ? 'hit-big' : event.via === 'shot' || event.via === 'spell' ? 'shot' : 'attack'); },
    onDeath() { sound.play('death'); },
    onEvent(event, skipped) {
      if (skipping || skipped) return;
      escalate(event);
      if (event.kind === 'spawn' && event.unit?.token) sound.play('summon');
      else if (event.kind === 'heal') sound.play('heal');
      else if (event.kind === 'shield') sound.play('shield');
      else if (event.kind === 'ability') sound.play('ability');
    },
    onDone() {
      freshPlayback = false;
      playing = false;
      skipping = false;
      lifeShown = null;
      sceneKey = 'after-fight';
      $('#spell-banner').hidden = true;
      render();
      if (fresh) fightEndCue(state);
    },
  });
}
function replayFight() {
  if (playing || !state.lastResult) return;
  play(state.lastResult, false);
}
function afterFightProfile() {
  if (practice()) { lastRewards = null; return; }
  let settledOpened = [];
  const fought = noteFight(profile, state, Date.now());
  let next = fought.profile;
  let gained = fought.gained;
  lastRewards = null;
  if (state.phase === 'victory' || state.phase === 'defeat') {
    const settled = settleRun(next, state, Date.now());
    settledOpened = settled.opened || [];
    next = settled.profile;
    gained = [...gained, ...settled.gained];
    lastRewards = { shards: settled.shards, xp: settled.xp + fought.xp, gained };
  }
  const opened = [...(fought.opened || []), ...(lastRewards ? settledOpened : [])];
  if (next !== profile) saveProfile(next);
  if (gained.length) celebrate(gained);
  for (const id of opened) setTimeout(() => { say('👑 ' + shortName(commanderById(id).name) + ' unlocked! Visit the menu to meet them.', 'good'); sound.play('upgrade'); }, 900);
}
function skipFight() {
  if (!playing) return;
  skipping = true;
  $('#kill-callout').hidden = true;
  arena?.skip();
}
// Escalation (2.14): your kills close together build a chain with a callout and
// a cue that rises each kill; your combo triggers on the same beat chime up a
// scale; your critical hits crack. Playback only: nothing here touches the fight.
let killRun = null, comboRun = null;
function escalate(event) {
  const before = killRun;
  killRun = killChain(killRun, event);
  if (killRun !== before) {
    const call = chainCall(killRun.count);
    if (call) { showCallout($('#kill-callout'), call, feelNow()); sound.play('chain', { pitch: stepPitch(killRun.count - 2) }); }
  }
  if (event.side !== 'A') return;
  if (event.crit) { sound.play('crit'); return; }
  if (event.combo && (event.kind === 'ability' || event.kind === 'heal' || event.kind === 'shield')) {
    const tick = Number(event.tick) || 0;
    comboRun = comboRun && tick - comboRun.tick <= 1 ? { step: comboRun.step + 1, tick } : { step: 0, tick };
    sound.play('combo', { pitch: stepPitch(comboRun.step) });
  }
}
function fightEndCue(saved) {
  rememberFight(saved);
  if (!offline(saved)) void reportFight(saved);
  if (saved.phase === 'victory') { sound.play('victory'); arena?.victoryBurst?.('A'); }
  else if (saved.phase === 'defeat') sound.play('defeat');
  else sound.play(saved.lastResult?.winner === 'A' ? 'round-win' : 'round-loss');
  // Feel: the result, with the current streak, as a short banner.
  showBanner([resultStep({ winner: saved.lastResult?.winner, path: saved.record?.path, phase: saved.phase })]);
}
function goNext() {
  if (state.phase !== 'resolve') return;
  cancelBanner();
  sceneKey = '';
  if (!act(() => nextRound(state))) return;
  for (const id of ['sol-ring', 'mind-stone']) if (relicsOf(state).includes(id)) arena?.pulseArtifact?.('A', id);
  if (state.round >= BOSS_ROUND) say('Round 8: the boss. Win this fight to finish the expedition.', 'good');
}

function seekOpponent() {
  // Practice, the daily expedition, the boss, the rematch and a chosen elite always face the AI.
  if (offline() || screen !== 'game' || state.phase !== 'shop' || !state.commander || state.round >= BOSS_ROUND || state.round === SHOWDOWN_ROUND || state.opponent?.elite) return;
  const key = state.runId + ':' + state.round + ':' + state.level;
  if (sought === key) return;
  sought = key;
  const { round, level, runId } = state;
  void fetchOpponent(round, level, runId).then(offer => {
    if (state.phase !== 'shop' || state.round !== round || state.level !== level || state.runId !== runId || playing) return;
    if (!offer) {
      if (seekTries < 2) {
        seekTries += 1;
        sought = '';
        clearTimeout(seekTimer);
        seekTimer = setTimeout(seekOpponent, 350 * seekTries);
      }
      return;
    }
    seekTries = 0;
    if (!offer.opponent) return;
    const next = applyOpponent(state, offer);
    if (next === state) return;
    persist(next);
    render();
  }).catch(() => {});
}
async function reportFight(saved) {
  const board = runBoard(saved);
  // The board color rides along so whoever meets this recording sees it.
  const skin = boardSkin(profile.cosmetics.board);
  if (skin) board.skin = skin.id;
  if (!await postSnapshot(board, saved.runId)) await postSnapshot(board, saved.runId);
  if (saved.match?.source === 'player' && saved.match.id) {
    if (!await submitResult(saved.match.id)) await submitResult(saved.match.id);
  }
  if (saved.phase === 'victory' || saved.phase === 'defeat') reportBalance(saved);
}
function reportBalance(saved) {
  if (offline(saved) || !saved?.ledger || saved.ledger.reported || !runHasProgress(saved)) return;
  saved.ledger.reported = true;
  // A slow response from a completed run must never replace the new run.
  if (state.runId === saved.runId) {
    state.ledger.reported = true;
    persist(state);
  }
  sendBalance(payloadFromRun(saved));
}

// ----- home screen -----
function runInProgress() {
  return !!state.commander && state.phase !== 'victory' && state.phase !== 'defeat';
}
function showScreen(name) {
  screen = name;
  selected = null;
  inspected = null;
  sceneKey = '';
  bandKey = '';
  render();
}
// The home screen: brand, player card and play on the left, the featured
// commander posing live in the middle, and the destinations on the right.
// The arrows choose the commander that Play preselects.
function featureCommander(step) {
  const at = Math.max(0, COMMANDERS.findIndex(commander => commander.id === pickId));
  pickId = COMMANDERS[(at + step + COMMANDERS.length) % COMMANDERS.length].id;
  sound.play('click');
  renderHome();
  syncArena();
}
function nextUnlock(level) {
  const locked = ARENAS.find(def => ARENA_UNLOCKS[def.id] > level && !arenaOpen(profile, def.id));
  return locked ? 'Level ' + ARENA_UNLOCKS[locked.id] + ' unlocks the ' + locked.name + ' arena' : null;
}
// Your profile on the main Deep Cuts EDH site. A plain link: the game shares
// no account, progress or score with it.
const SITE_PROFILE = 'https://deep-cuts-edh.pages.dev/profile';

// ----- run rewards flying home -----
// The XP and shards the menu last showed. Anything earned since (a run's
// fights, its finish, achievements) flies in from a banner the next time the
// menu opens: XP into the bar, shards into the Planar Gate card.
let shown = { xp: profile.xp, shards: profile.shards };
let flight = null;
let shownLevel = playerLevel(profile.xp).level;
function owedRewards() { return profile.xp > shown.xp || profile.shards > shown.shards; }
function homeView() {
  if (profile.xp < shown.xp) shown.xp = profile.xp;
  if (profile.shards < shown.shards) shown.shards = profile.shards;
  if (flight) return flight.values();
  if (owedRewards() && !motionOn()) shown = { xp: profile.xp, shards: profile.shards };
  return { ...shown };
}
function xpText(level) {
  return level.level >= 50 ? { pct: 100, label: 'MAX', aria: 'Top level' }
    : { pct: pct(level.xp - level.prev, level.next - level.prev), label: (level.xp - level.prev) + '/' + (level.next - level.prev), aria: (level.xp - level.prev) + ' of ' + (level.next - level.prev) + ' XP to the next level' };
}
function gateText(shards) {
  const ready = shards >= GATE.cost;
  return { ready, pct: Math.min(100, pct(shards, GATE.cost)), note: ready ? 'Ready to open' : (GATE.cost - shards) + ' more shards to open' };
}
// Updates the numbers in place while the rewards fly, without rebuilding the menu.
function applyTally(view) {
  const home = $('#home');
  const level = playerLevel(view.xp);
  const xp = xpText(level);
  const bar = home.querySelector('.lobby-xp');
  if (bar) {
    bar.setAttribute('aria-label', xp.aria);
    bar.querySelector('i').style.width = xp.pct + '%';
    bar.querySelector('em').textContent = xp.label;
  }
  if (level.level !== shownLevel) {
    const rose = level.level > shownLevel;
    shownLevel = level.level;
    const shield = home.querySelector('.level-shield');
    if (shield) {
      shield.querySelector('b').textContent = String(level.level);
      if (rose) { shield.classList.remove('level-pop'); void shield.offsetWidth; shield.classList.add('level-pop'); }
    }
    const name = home.querySelector('.player-text strong');
    if (name?.firstChild) name.firstChild.textContent = 'Level ' + level.level;
    if (rose && flight) { say('⬆ Player level ' + level.level + '!', 'good'); sound.play('upgrade'); }
  }
  const pill = home.querySelector('.pill.shards b');
  if (pill) pill.textContent = String(view.shards);
  const card = home.querySelector('.gate-card');
  if (card) {
    const gate = gateText(view.shards);
    const count = card.querySelector('.gate-count');
    if (count?.firstChild) count.firstChild.textContent = String(view.shards);
    card.querySelector('.gauge i').style.width = gate.pct + '%';
    card.setAttribute('aria-label', 'Planar Gate ' + view.shards + ' of ' + GATE.cost + ' shards. ' + gate.note);
    const note = card.querySelector('.gate-note');
    if (note) note.textContent = gate.note;
    if (gate.ready && !card.classList.contains('ready')) { card.classList.add('ready', 'tally-ready'); if (flight) sound.play('reward'); }
  }
}
function flyRewards() {
  if (flight || screen !== 'home' || !owedRewards()) return;
  const to = { xp: profile.xp, shards: profile.shards };
  let landed = 0;
  flight = rewardFlight({
    from: { ...shown },
    to,
    title: runInProgress() ? 'Rewards so far' : 'Run rewards',
    origin: () => $('#home-stage'),
    xpTarget: () => $('#home .lobby-xp'),
    shardTarget: () => $('#home .gate-card'),
    onFrame: applyTally,
    onLand: () => { if (landed++ % 2 === 0) sound.play('pickup'); },
    onDone: () => {
      shown = { ...to };
      flight = null;
      // The numbers are already final in place. Rebuilding the menu here could
      // swap out a button mid-tap, so only a waiting unlock reveal re-renders.
      if (profile.heroes.fresh.length) setTimeout(() => { if (screen === 'home' && !flight) render(); }, 250);
    },
  });
}

function renderHome() {
  const view = homeView();
  const level = playerLevel(view.xp);
  shownLevel = level.level;
  const done = Object.keys(profile.achievements).length;
  const featured = commanderById(pickId) || COMMANDERS[0];
  const xp = xpText(level);
  const title = titleName(profile);
  const gem = (name, tone = '') => el('span', { class: 'gem ' + tone, 'aria-hidden': 'true' }, icon(name));
  // Top bar: the player's level and XP, what they hold, settings.
  fill($('#home-top'),
    el('div', { class: 'player-badge' },
      el('span', { class: 'level-shield', 'aria-hidden': 'true' }, el('b', {}, String(level.level))),
      el('span', { class: 'player-text' },
        el('strong', { class: 'sr-only wide-show' }, 'Level ' + level.level, title ? el('small', {}, ' · ' + title) : null),
        el('span', { class: 'lobby-xp', role: 'img', 'aria-label': xp.aria },
          el('i', { style: 'width:' + xp.pct + '%' }), el('em', { 'aria-hidden': 'true' }, xp.label)))),
    el('div', { class: 'wallet' },
      el('span', { class: 'pill shards', title: 'Shards, earned by playing' }, icon('shard'), el('b', {}, String(view.shards)), el('span', { class: 'sr-only' }, ' shards')),
      el('span', { class: 'pill wins', title: 'Expeditions won' }, icon('trophy'), el('b', {}, String(profile.stats.victories || 0)), el('span', { class: 'sr-only' }, ' expeditions won')),
      el('a', { class: 'round-button profile-link', href: SITE_PROFILE, target: '_blank', rel: 'noopener noreferrer', title: 'My Deep Cuts EDH profile', 'aria-label': 'My Deep Cuts EDH profile (opens the main site in a new tab)' }, icon('profile')),
      soundButton('round-button'),
      homeFullscreen(),
      el('button', { type: 'button', class: 'round-button', 'aria-label': 'Settings', onClick: openSettings }, icon('gear'))));
  // Left rail: the featured commander's mastery and the road to the next unlock.
  const mastery = masteryLevel(profile.mastery[featured.id] || 0);
  const masteryPct = mastery.next ? pct(mastery.xp - mastery.prev, mastery.next - mastery.prev) : 100;
  const nextReward = Object.entries(MASTERY_REWARDS).find(([at]) => mastery.level < Number(at));
  const road = ARENAS.map(def => ({ def, at: ARENA_UNLOCKS[def.id], open: arenaOpen(profile, def.id) }));
  const ahead = road.find(stop => !stop.open);
  // Icons and numbers; the words are in each card's label and tooltip.
  const masteryNote = 'Mastery ' + mastery.level + ' with ' + shortName(featured.name) + '. ' + (nextReward ? 'Level ' + nextReward[0] + ': ' + nextReward[1] : 'Every mastery reward earned');
  fill($('#home-rail-left'),
    el('div', { class: 'rail-card mastery-card trim', role: 'img', 'aria-label': masteryNote, title: masteryNote },
      el('div', { class: 'rail-head' }, gem('flame', 'gold'), wide('b', 'Mastery', el('small', {}, ' ' + shortName(featured.name))), el('span', { class: 'gate-count' }, String(mastery.level))),
      el('span', { class: 'gauge', 'aria-hidden': 'true' }, el('i', { style: 'width:' + masteryPct + '%' })),
      wide('p', nextReward ? el('b', {}, 'Lv ' + nextReward[0] + ': ') : null, nextReward ? nextReward[1] : 'Every reward earned')),
    el('div', { class: 'rail-card road-card trim' },
      el('div', { class: 'rail-head', title: ahead ? 'Next arena at level ' + ahead.at : 'All arenas open' }, gem('ladder', 'teal'),
        wide('b', ahead ? 'Next arena' : 'Arenas'),
        el('span', { class: 'gate-count' }, ahead ? el('small', {}, 'Lv ') : null, ahead ? String(ahead.at) : icon('check'))),
      el('ol', { class: 'road', 'aria-label': 'Arena unlocks' }, ...road.map(stop => el('li', { class: stop.open ? 'open' : level.level + 1 >= stop.at ? 'near' : '', title: stop.def.name },
        el('span', { class: 'stop', 'aria-hidden': 'true' }, stop.open ? icon('check') : el('b', {}, String(stop.at))),
        wide('span', stop.def.name),
        el('span', { class: 'sr-only' }, stop.def.name + (stop.open ? ', open' : ', unlocks at level ' + stop.at)))))));
  // Centre: the featured commander's nameplate, carousel and the figure itself.
  const at = Math.max(0, COMMANDERS.findIndex(commander => commander.id === featured.id));
  const featuredOpen = commanderOwned(profile, featured.id);
  const featuredGoal = unlockProgress(profile, featured.id);
  fill($('#home-stage'),
    featuredOpen ? null : el('div', { class: 'lock-plate trim', role: 'img', 'aria-label': 'Locked. ' + unlockLabel(featured.id) + ': ' + featuredGoal.have + ' of ' + featuredGoal.need, title: unlockLabel(featured.id) },
      icon('lock'), el('b', { 'aria-hidden': 'true' }, featuredGoal.have + '/' + featuredGoal.need), wide('small', unlockLabel(featured.id)),
      el('span', { class: 'gauge', 'aria-hidden': 'true' }, el('i', { style: 'width:' + pct(featuredGoal.have, featuredGoal.need) + '%' }))),
    el('div', { class: 'nameplate' + (featuredOpen ? '' : ' locked') },
      el('span', { class: 'mastery-badge', title: 'Mastery ' + mastery.level, 'aria-hidden': 'true' }, String(mastery.level)),
      el('span', { class: 'nameplate-text' },
        el('strong', {}, shortName(featured.name)),
        el('span', { class: 'commander-meta', title: featured.plan.name }, ...pips(featured.colors), el('span', { class: 'style-name wide', 'aria-hidden': 'true' }, featured.plan.name)))),
    el('div', { class: 'stage-figure', 'data-showcase': '', 'aria-hidden': 'true', onClick: () => { if (arena?.cheerShowcase?.()) sound.play('merge'); } }),
    el('button', { type: 'button', class: 'feature-step prev', 'aria-label': 'Previous commander', onClick: () => featureCommander(-1) }, icon('play')),
    el('button', { type: 'button', class: 'feature-step next', 'aria-label': 'Next commander', onClick: () => featureCommander(1) }, icon('play')),
    el('div', { class: 'carousel-dots', 'aria-hidden': 'true' }, ...COMMANDERS.map((_, i) => el('i', { class: i === at ? 'on' : '' }))));
  // Play: one big button, practice beside it; a run in progress shows its path.
  const actions = [];
  if (runInProgress()) {
    const runner = commanderById(state.commander);
    actions.push(el('ol', { class: 'run-path', 'aria-label': 'Expedition path, round ' + state.round + ' of ' + BOSS_ROUND },
      ...Array.from({ length: BOSS_ROUND }, (_, i) => {
        const round = i + 1, result = roundHistory()[i];
        return el('li', { class: [round < state.round ? 'done' : round === state.round ? 'now' : '', result || ''].join(' ').trim() + roundKind(round) },
          round === BOSS_ROUND ? icon('skull') : el('b', { 'aria-hidden': 'true' }, String(round)),
          el('span', { class: 'sr-only' }, 'Round ' + round + roundWords(round) + (result ? ', ' + result : round === state.round ? ', next' : '')));
      })));
    const runLabel = 'Continue · Round ' + state.round + (practice() ? ' (practice)' : '') + ' · ' + shortName(runner.name) + ' · ' + state.health + ' life · ' +
      (state.record?.wins || 0) + '–' + (state.record?.losses || 0) + (planeById(state.plane) ? ' · ' + planeById(state.plane).name : '');
    actions.push(el('button', { type: 'button', class: 'play-big', 'aria-label': runLabel, title: runLabel, onClick: () => showScreen('game') },
      el('span', { class: 'play-icon', 'aria-hidden': 'true' }, icon('swords')),
      el('span', { class: 'play-text', 'aria-hidden': 'true' }, el('b', {}, 'Continue'),
        wide('small', 'Round ' + state.round + '/' + BOSS_ROUND + (practice() ? ' · Practice' : '') + (planeById(state.plane) ? ' · ' + planeById(state.plane).name : ''))),
      el('span', { class: 'play-chips', 'aria-hidden': 'true' },
        el('span', { class: 'play-chip life' }, '♥', el('b', {}, String(state.health))),
        el('span', { class: 'play-chip' }, el('b', {}, (state.record?.wins || 0) + '–' + (state.record?.losses || 0))))));
  } else if (!featuredOpen) {
    actions.push(el('button', { type: 'button', class: 'play-big locked', 'aria-label': 'Try ' + shortName(featured.name) + ' in practice · ' + featuredGoal.have + ' / ' + featuredGoal.need + ' to unlock', onClick: () => openPick('practice') },
      el('span', { class: 'play-icon', 'aria-hidden': 'true' }, icon('lock')),
      el('span', { class: 'play-text', 'aria-hidden': 'true' }, el('b', {}, 'Try'), wide('small', 'In practice · ' + featuredGoal.have + '/' + featuredGoal.need + ' to unlock'))));
  } else {
    actions.push(el('button', { type: 'button', class: 'play-big', 'aria-label': 'Play expedition', title: 'Expedition as ' + shortName(featured.name) + ' · ' + BOSS_ROUND + ' fights', onClick: () => openPick('expedition') },
      el('span', { class: 'play-icon', 'aria-hidden': 'true' }, icon('swords')),
      el('span', { class: 'play-text', 'aria-hidden': 'true' }, el('b', {}, 'Play'), wide('small', 'Expedition · ' + BOSS_ROUND + ' fights'))));
  }
  actions.push(el('div', { class: 'play-row' },
    el('button', { type: 'button', class: 'play-side practice', 'aria-label': 'Practice: easier AI, no rewards', title: 'Easier AI · no rewards', onClick: () => openPick('practice') }, gem('leaf'), el('span', { 'aria-hidden': 'true' }, el('b', {}, 'Practice'), wide('small', 'No rewards'))),
    dailyButton(),
    runInProgress() ? el('button', { type: 'button', class: 'play-side fresh', 'aria-label': 'New expedition: abandon this run', title: 'Abandon this run', onClick: () => openPick('expedition') }, gem('play'), el('span', { 'aria-hidden': 'true' }, el('b', {}, 'New'), wide('small', 'Ends this run'))) : null));
  fill($('#home-actions'), ...actions);
  // Right rail: the Planar Gate and the next achievement.
  const gate = gateText(view.shards);
  const goal = ACHIEVEMENTS.find(entry => !profile.achievements[entry.id]);
  // An icon, a count and a bar each; the full words are in the label and one tap away.
  const goalNote = goal ? 'Next: ' + goal.name + '. ' + goal.text + ' +' + goal.shards + ' shards' : 'Every achievement earned';
  fill($('#home-rail-right'),
    el('button', { type: 'button', class: 'rail-card gate-card trim' + (gate.ready ? ' ready' : ''), 'aria-label': 'Planar Gate ' + view.shards + ' of ' + GATE.cost + ' shards. ' + gate.note, title: 'Planar Gate', onClick: () => openGate() },
      el('div', { class: 'rail-head', 'aria-hidden': 'true' }, el('span', { class: 'css-gate mini' }, el('i'), el('i')),
        wide('b', 'Planar Gate'),
        el('span', { class: 'gate-count' }, String(view.shards), el('small', {}, '/' + GATE.cost)),
        el('span', { class: 'ready-dot' }, '!')),
      el('span', { class: 'gauge violet', 'aria-hidden': 'true' }, el('i', { style: 'width:' + gate.pct + '%' })),
      el('p', { class: 'wide gate-note', 'aria-hidden': 'true' }, gate.note)),
    el('button', { type: 'button', class: 'rail-card goal-card trim', 'aria-label': 'Achievements ' + done + ' of ' + ACHIEVEMENTS.length + '. ' + goalNote, title: goalNote, onClick: openAchievements },
      el('div', { class: 'rail-head', 'aria-hidden': 'true' }, gem('star', 'gold'), wide('b', 'Achievements'), el('span', { class: 'gate-count' }, String(done), el('small', {}, '/' + ACHIEVEMENTS.length))),
      el('span', { class: 'gauge gold', 'aria-hidden': 'true' }, el('i', { style: 'width:' + pct(done, ACHIEVEMENTS.length) + '%' })),
      wide('p', goal ? el('b', {}, goal.name + ': ') : null, goal ? goal.text : 'Every achievement earned')));
  const tab = (name, label, onClick, badge, tone = '') => el('button', { type: 'button', class: 'nav-tab ' + tone, 'aria-label': badge === undefined ? label : label + ' · ' + badge, title: label, onClick },
    gem(name, tone), el('span', { class: 'tab-label sr-only wide-show' }, label), badge === undefined ? null : el('span', { class: 'count' }, badge));
  fill($('#home-menu'),
    tab('crown', 'Commanders', () => openPick(null), profile.heroes.owned.length + '/' + COMMANDERS.length, 'gold'),
    tab('cards', 'Collection', () => openCollection(), undefined, 'blue'),
    tab('trophy', 'Leaderboard', () => openLeaderboard(), undefined, 'violet'),
    tab('ladder', 'Progression', openProgress, 'Lv ' + level.level, 'teal'),
    tab('wheel', 'Color guide', () => bondGuide(), undefined, 'rose'),
    tab('book', 'How to play', openHowTo, undefined, 'blue'));
}

// The daily expedition: today's seed and plane, the same for everyone, played offline.
function dailyButton() {
  const key = dailyKey();
  const plane = planeById(planeFor(dailySeed(key)));
  const today = state.daily === key && runInProgress();
  return el('button', { type: 'button', class: 'play-side daily', 'data-plane': plane.id,
    'aria-label': 'Daily expedition for ' + key + ' on ' + planeLabel(plane.id) + '. Same seed for every player, played offline.' + (today ? ' In progress.' : ''),
    title: plane.name + ' · same for all',
    onClick: () => (today ? showScreen('game') : openPick('daily')) },
  el('span', { class: 'plane-sigil daily-sigil', 'aria-hidden': 'true' }, plane.icon),
  el('span', { 'aria-hidden': 'true' }, el('b', {}, 'Daily'), wide('small', plane.name + (today ? ' · continue' : ' · same for all'))), today ? el('span', { class: 'side-badge', 'aria-hidden': 'true' }, '▶') : null);
}

// ----- commander screen -----
function openPick(mode) {
  pickMode = mode;
  // Continuing to commander select keeps the run's commander highlighted;
  // a new run starts from the commander featured on the home screen.
  if (mode === null && runInProgress()) pickId = state.commander;
  showScreen('pick');
}
function renderPick() {
  // The mode as an icon and a short word or count; the full words are for screen readers and the tooltip.
  const dailyPlane = planeById(planeFor(dailySeed(dailyKey())));
  const [modeIcon, modeShort, modeFull] = pickMode === 'practice' ? ['leaf', 'Practice', 'Practice']
    : pickMode === 'expedition' ? ['swords', String(BOSS_ROUND), 'Expedition · ' + BOSS_ROUND + ' fights']
      : pickMode === 'daily' ? ['star', dailyPlane.name, 'Daily expedition · ' + dailyPlane.name]
        : ['crown', profile.heroes.owned.length + '/' + COMMANDERS.length, 'Commanders · ' + profile.heroes.owned.length + ' of ' + COMMANDERS.length + ' unlocked'];
  $('#pick-mode').title = modeFull;
  fill($('#pick-mode'), icon(modeIcon), el('span', { class: 'narrow', 'aria-hidden': 'true' }, ' ' + modeShort), el('span', { class: 'sr-only wide-show' }, ' ' + modeFull));
  fill($('#commander-list'), ...COMMANDERS.map(commander => {
    const open = commanderOwned(profile, commander.id);
    return el('label', { class: 'commander-option' + (pickId === commander.id ? ' picked' : '') + (open ? '' : ' locked') },
      el('input', { type: 'radio', name: 'commander', value: commander.id, checked: pickId === commander.id, onChange: () => { pickId = commander.id; sound.play('click'); renderPick(); syncArena();
        $('#commander-list input:checked')?.focus({ preventScroll: true });
        $('#commander-list input:checked')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }),
      withFigureFallback(el('img', { src: commander.art, alt: '', loading: 'eager', draggable: 'false' }), commander),
      el('span', {},
        el('b', { class: 'commander-name' }, shortName(commander.name)),
        el('span', { class: 'commander-meta' }, ...pips(commander.colors), el('span', { class: 'style-name wide', 'aria-hidden': 'true' }, open ? commander.plan.name : 'Locked'))),
      open ? null : el('span', { class: 'lock-badge', 'aria-hidden': 'true' }, icon('lock')),
      open ? null : el('span', { class: 'sr-only' }, ', locked'));
  }));
  const chosen = commanderById(pickId);
  const guide = COMMANDER_GUIDE[pickId];
  const mastery = masteryLevel(profile.mastery[pickId] || 0);
  const names = ids => el('div', { class: 'chips' }, ...ids.map(id => el('span', {}, cardById(id).name)));
  fill($('#hero-label'), wide('small', chosen.plan.name), el('strong', {}, shortName(chosen.name)));
  $('#commander-detail').scrollTop = 0;
  const chosenOpen = commanderOwned(profile, pickId);
  const goal = unlockProgress(profile, pickId);
  const planLine = () => el('p', { class: 'plan-line' }, el('b', {}, chosen.plan.name + '. '), chosen.plan.text);
  const quickGuide = () => el('div', { class: 'quick-guide' },
    el('h4', {}, 'Strengths'), el('p', {}, guide.strengths[0]),
    el('h4', {}, 'Weaknesses'), el('p', {}, guide.weaknesses[0]));
  fill($('#commander-detail'),
    // Locked: the one rule to unlock it, a bar and a count. A legendary gate pull also unlocks one (tooltip).
    chosenOpen ? null : el('div', { class: 'unlock-box trim', title: 'Or a legendary pull from the Planar Gate. You can try it in practice now.' },
      el('b', {}, icon('lock'), el('span', {}, unlockLabel(pickId))),
      el('span', { class: 'gauge', role: 'img', 'aria-label': goal.have + ' of ' + goal.need }, el('i', { style: 'width:' + pct(goal.have, goal.need) + '%' }), el('em', {}, goal.have + ' / ' + goal.need))),
    el('h3', {}, chosen.name),
    el('p', { class: 'commander-meta', title: guide.style + ' · ' + DIFFICULTY[guide.difficulty] }, ...pips(chosen.colors),
      el('span', { class: 'difficulty d' + guide.difficulty, 'aria-hidden': 'true' }, '★'.repeat(guide.difficulty)),
      el('span', { class: 'sr-only wide-show' }, ' ' + DIFFICULTY[guide.difficulty]), wide('span', ' · ' + guide.style)),
    el('div', { class: 'mastery-line', title: 'Mastery ' + mastery.level }, el('span', { class: 'sr-only wide-show' }, 'Mastery '), el('b', {}, String(mastery.level)),
      el('span', { class: 'bar' }, el('i', { style: 'width:' + (mastery.next ? pct(mastery.xp - mastery.prev, mastery.next - mastery.prev) : 100) + '%' }))),
    ...commanderInfo(chosen),
    // With room, the plan and the top strength and weakness sit in view;
    // on a phone they are under More with the rest.
    el('div', { class: 'wide pick-quick' }, planLine(), quickGuide()),
    el('details', { class: 'strategy more' }, el('summary', {}, 'More'),
      el('div', { class: 'narrow' }, planLine(), quickGuide()),
      el('h4', {}, 'Example team'), names(guide.team),
      el('p', {}, guide.tip), el('ul', { class: 'pros' }, ...guide.strengths.slice(1).map(text => el('li', {}, text))),
      el('ul', { class: 'cons' }, ...guide.weaknesses.slice(1).map(text => el('li', {}, text))),
      el('h4', {}, 'Recommended creatures'), names(guide.recommended),
      el('p', { class: 'credit' }, 'Art by ' + chosen.artist + ' via Scryfall. Original 3D figure.')));
  fill($('#arena-choice'), ...ARENAS.map(def => {
    const open = arenaOpen(profile, def.id);
    return el('button', {
      type: 'button', class: 'arena-option' + (currentArena() === def.id ? ' picked' : ''), role: 'radio', 'aria-checked': currentArena() === def.id ? 'true' : 'false', disabled: !open,
      title: open ? def.blurb : 'Unlocks at player level ' + ARENA_UNLOCKS[def.id] + ', or from the Planar Gate.',
      onClick: () => { saveProfile(equip(profile, { arena: def.id })); sceneKey = ''; render(); },
    }, def.name, open ? wide('small', ' ' + def.place) : el('small', {}, ' 🔒 ' + ARENA_UNLOCKS[def.id]));
  }));
  // One word on the button; the full action is its accessible name and tooltip.
  const start = $('#start-run');
  const [startWord, startLabel] = pickMode === null && runInProgress() ? ['Continue', 'Back to the run']
    : !chosenOpen && pickMode !== 'practice' ? ['Try', 'Try in practice as ' + shortName(chosen.name)]
      : ['Start', 'Start the run as ' + shortName(chosen.name)];
  start.setAttribute('aria-label', startLabel);
  start.title = startLabel;
  fill(start, el('span', { 'aria-hidden': 'true' }, startWord), startWord === 'Continue' ? null : wide('small', ' as ' + shortName(chosen.name)));
  start.classList.toggle('locked', !chosenOpen);
}
function startRun() {
  // A locked commander can lead practice runs only.
  const mode = commanderOwned(profile, pickId) ? pickMode : 'practice';
  if (pickMode === null && runInProgress()) { showScreen('game'); return; }
  const fresh = !state.commander && state.round === 1 && state.board.length === 0 && state.bench.length === 0;
  reportBalance(state);
  let next;
  if (mode === 'daily') next = dailyRun(state, dailyKey());
  else {
    next = fresh ? structuredClone(state) : restart(state, randomSeed(), mode || 'expedition');
    next.mode = mode === 'practice' ? 'practice' : 'expedition';
  }
  next = dismissCoach(next);
  const chosen = chooseCommander(next, pickId);
  if (chosen.ok) next = chosen.state;
  persist(next);
  lastRewards = null;
  lastPlacement = null;
  selected = null;
  inspected = null;
  sought = '';
  showScreen('game');
  say(shortName(commanderById(state.commander).name) + (practice() ? ' leads a practice run.' : state.daily ? ' leads the daily expedition. Round 8 is the boss.' : ' leads. Round 8 is the boss.'), 'good');
  revealPlane();
}
$('#start-run').addEventListener('click', startRun);
$('#pick-back').addEventListener('click', () => showScreen(runInProgress() ? 'game' : 'home'));

// ----- panels: collection, gate, progression, achievements, how to play -----
function openPanel(title, ...kids) {
  $('#panel-title').textContent = title;
  fill($('#panel-body'), ...kids);
  panelDialog.scrollTop = 0;
  if (!panelDialog.open) panelDialog.showModal();
}
$('#close-panel').addEventListener('click', () => panelDialog.close());
// The Collection: what you own and can wear, like a locker. Cosmetics come
// from the Planar Gate, battlefields from levels or the gate, commanders from
// their unlocks; every creature and artifact is listed for reference.
let collectionTab = 'cosmetics';
const LOCKER_KINDS = [
  ['board', 'Board colors', 'Your half of the field. Players who meet your recording see it too.'],
  ['rim', 'Figure rims', 'Creature bases and your commander’s entrance and victory colors.'],
  ['title', 'Titles', 'Shown beside your level.'],
];
function lockerItem(item, owned, on, use, lockedNote) {
  return el('div', { class: 'locker-item rarity-' + item.rarity + (owned ? '' : ' locked') + (on ? ' on' : '') },
    swatch(item),
    el('b', {}, item.name.replace('Title: ', '')),
    el('small', { class: 'sr-only wide-show' }, RARITY_NAME[item.rarity]),
    owned ? el('button', { type: 'button', class: on ? 'equipped' : '', 'aria-pressed': on ? 'true' : 'false', onClick: use }, on ? 'Equipped' : 'Use')
      : el('span', { class: 'locker-lock', title: lockedNote }, icon('lock'), el('span', { class: 'sr-only wide-show' }, lockedNote)));
}
function openCollection(tab = collectionTab) {
  collectionTab = tab;
  const owned = id => profile.cosmetics.owned.includes(id);
  const refresh = () => { render(); openCollection(collectionTab); };
  const tabs = el('div', { class: 'locker-tabs', role: 'group', 'aria-label': 'Collection sections' },
    ...[['cosmetics', 'Cosmetics', 'gate'], ['commanders', 'Commanders', 'crown'], ['creatures', 'Creatures', 'cards']].map(([id, label, glyph]) =>
      el('button', { type: 'button', 'aria-pressed': id === tab ? 'true' : 'false', onClick: () => openCollection(id) }, icon(glyph), label)));
  let body;
  if (tab === 'cosmetics') {
    const count = COSMETICS.filter(item => owned(item.id)).length;
    body = [
      el('p', { class: 'note count-line', title: 'From the Planar Gate. Nothing here changes a fight.' }, el('b', {}, count + '/' + COSMETICS.length), el('span', { class: 'sr-only wide-show' }, ' cosmetics owned')),
      ...LOCKER_KINDS.map(([kind, title, text]) => el('section', { class: 'locker-group' },
        el('h3', { title: text }, title), el('p', { class: 'note wide', 'aria-hidden': 'true' }, text),
        el('div', { class: 'locker-grid' }, ...COSMETICS.filter(item => item.kind === kind).map(item => lockerItem(item, owned(item.id), cosmeticOn(item),
          () => { useCosmetic(item); refresh(); }, 'Planar Gate'))))),
      el('section', { class: 'locker-group' }, el('h3', {}, 'Battlefields'),
        el('div', { class: 'locker-grid' }, ...ARENAS.map(def => {
          const open = arenaOpen(profile, def.id);
          const item = { id: 'arena-' + def.id, kind: 'arena', name: def.name, rarity: COSMETICS.find(entry => entry.arena === def.id)?.rarity || 'common', arena: def.id };
          return lockerItem(item, open, profile.cosmetics.arena === def.id, () => { useCosmetic(item); refresh(); }, 'Level ' + ARENA_UNLOCKS[def.id] + ' or the gate');
        }))),
      el('button', { type: 'button', class: 'primary', onClick: () => { panelDialog.close(); openGate(); } }, icon('gate'), 'Planar Gate'),
    ];
  } else if (tab === 'commanders') {
    body = [
      el('p', { class: 'note count-line', title: 'A locked commander can still lead practice runs.' }, el('b', {}, profile.heroes.owned.length + '/' + COMMANDERS.length), el('span', { class: 'sr-only wide-show' }, ' commanders unlocked')),
      el('div', { class: 'locker-heroes' }, ...COMMANDERS.map(commander => {
        const open = commanderOwned(profile, commander.id);
        const goal = unlockProgress(profile, commander.id);
        return el('div', { class: 'locker-hero' + (open ? '' : ' locked') },
          el('span', { class: 'portrait' }, withFigureFallback(el('img', { src: commander.art, alt: '', loading: 'lazy', draggable: 'false' }), commander), open ? null : el('i', { class: 'lock-badge', 'aria-hidden': 'true' }, icon('lock'))),
          el('b', {}, shortName(commander.name)),
          open ? null : el('small', {}, unlockLabel(commander.id)),
          open ? null : el('span', { class: 'gauge gold', role: 'img', 'aria-label': goal.have + ' of ' + goal.need }, el('i', { style: 'width:' + pct(goal.have, goal.need) + '%' })),
          el('button', { type: 'button', onClick: () => { panelDialog.close(); pickId = commander.id; openPick(open ? 'expedition' : 'practice'); } }, open ? 'Lead' : 'Try in practice'));
      })),
    ];
  } else {
    const cards = [...UNITS].sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
    body = [
      el('p', { class: 'note count-line' }, el('b', {}, String(cards.length)), el('span', { class: 'sr-only wide-show' }, ' creatures'), el('small', {}, ' · Card art via Scryfall · original 3D figures')),
      el('div', { class: 'grid' }, ...cards.map(card => {
        const role = roleOf(card);
        return el('div', { class: 'tile', 'data-color': card.colors[0] || 'C' },
          el('span', { class: 'portrait' }, portrait(card, true)),
          el('b', {}, card.name), el('span', { title: card.cost + ' mana · ' + role.name }, ...pips(card.colors), ' ' + card.cost, el('span', { class: 'sr-only' }, ' mana'), ' · ' + role.icon, el('span', { class: 'sr-only' }, ' ' + role.name)),
          el('span', { class: 'note' }, describeCard(card, 1).short), el('span', { class: 'credit' }, 'Art: ' + (ARTISTS[card.id] || 'see Scryfall')), creatureMedal(el, profile, card));
      })),
      el('h3', {}, 'Artifacts'),
      el('p', { class: 'note', title: 'Found only in the Artifact Cache after fights 2, 4 and 6, never in the shop.' }, 'Cache only · hold ' + MAX_ARTIFACTS),
      el('div', { class: 'grid' }, ...ARTIFACTS.map(artifact => el('div', { class: 'tile artifact-tile' },
        el('span', { class: 'portrait artifact-art' }, artifactArt(artifact)),
        el('b', {}, artifact.icon + ' ' + artifact.name), el('span', {}, isEquipment(artifact.id) ? 'Equipment' : 'Relic'),
        el('span', { class: 'note' }, artifact.text), el('span', { class: 'credit' }, 'Art: ' + artifact.artist)))),
    ];
  }
  openPanel('Collection', tabs, el('div', { class: 'locker locker-' + tab }, ...body));
}
// ----- Planar Gate -----
// Its own screen: the 3D gate stands in the middle, the reward card appears
// beside it once the reveal lands. The odds, pity count and every cosmetic
// sit one tap away. A commander unlocked by play is revealed here too.
const RARITY_NAME = { common: 'Common', rare: 'Rare', mythic: 'Mythic', legendary: 'Legendary' };
const KIND_NAME = { rim: 'Figure rim', title: 'Title', arena: 'Battlefield', board: 'Board color', commander: 'Commander' };
let gateReveal = null;
function rewardModel(item) {
  if (!item) return null;
  if (item.kind === 'commander') return { kind: 'commander', card: commanderCard(item.commander) };
  if (item.kind === 'rim') return { kind: 'rim', color: item.color };
  if (item.kind === 'title') return { kind: 'title', rarity: item.rarity };
  if (item.kind === 'arena') return { kind: 'arena', arena: item.arena };
  if (item.kind === 'board') return { kind: 'board', colors: item.colors, accent: item.accent };
  return null;
}
function pullRarity(pull) { return pull.item.kind === 'commander' ? 'legendary' : pull.item.rarity; }
function openGate() {
  gateReveal = null;
  arena?.resetGate?.();
  showScreen('gate');
}
function startReveal(pull, unlock = null) {
  gateReveal = { pull, unlock, shown: false };
  const rarity = pullRarity(pull);
  document.body.dataset.gateRarity = '';
  const done = () => {
    if (!gateReveal || gateReveal.pull !== pull) return;
    gateReveal.shown = true;
    document.body.dataset.gateRarity = rarity;
    renderGate();
    $('#gate-reveal button')?.focus({ preventScroll: true });
  };
  if (!arena?.openGate) {
    sound.play(rarity === 'common' ? 'buy' : 'reward');
    done();
    return;
  }
  arena.openGate({ rarity, item: rewardModel(pull.item) }, {
    onTick: (shown, last) => { document.body.dataset.gateRarity = shown; sound.play(last ? 'pickup' : 'click'); },
    onBurst: () => sound.play(rarity === 'legendary' || rarity === 'mythic' ? 'upgrade' : 'reward'),
    onReveal: done,
  });
  renderGate();
}
function doPull() {
  if (gateReveal && !gateReveal.shown) return;
  const pulled = pullGate(profile);
  if (!pulled.ok) { say(pulled.error, 'error'); return; }
  saveProfile(pulled.profile);
  startReveal(pulled);
}
// A commander whose unlock was earned in play opens through the gate.
function revealUnlock(id) {
  if (!profile.heroes.fresh.includes(id)) return;
  saveProfile(markRevealed(profile, id));
  showScreen('gate');
  startReveal({ item: commanderItem(id), duplicate: false, refund: 0 }, id);
}
function skipReveal() {
  if (!gateReveal || gateReveal.shown) return;
  arena?.skipGate?.();
}
function unlockLabel(id) {
  const rule = COMMANDER_UNLOCKS[id];
  return rule.method === 'starter' ? 'Starter' : rule.label + ': ' + rule.text.charAt(0).toLowerCase() + rule.text.slice(1);
}
function cosmeticOn(item) {
  return profile.cosmetics.rim === item.id || profile.cosmetics.title === item.id || profile.cosmetics.board === item.id || (!!item.arena && profile.cosmetics.arena === item.arena);
}
function swatch(item) {
  const style = item.kind === 'board' ? '--swatch:' + item.colors[0] + ';--swatch2:' + item.colors[1] + ';--swatch3:' + item.accent : item.color ? '--swatch:' + item.color : null;
  return el('span', { class: 'swatch kind-' + item.kind, style, 'aria-hidden': 'true' }, item.kind === 'title' ? icon('star') : item.kind === 'arena' ? icon('gate') : null);
}
function useCosmetic(item, toggle = true) {
  const on = cosmeticOn(item);
  saveProfile(equip(profile, item.kind === 'arena' ? { arena: item.arena } : { [item.kind]: on && toggle ? null : item.id }));
  sceneKey = '';
}
function rewardCard() {
  const { pull, unlock } = gateReveal;
  const item = pull.item, rarity = pullRarity(pull);
  const commander = item.kind === 'commander' ? commanderById(item.commander) : null;
  // A new cosmetic needs no sentence; a duplicate shows its refund, a commander why it came.
  const note = commander
    ? el('p', {}, unlock ? unlockLabel(unlock) + ' complete.' : 'Legendary pull.')
    : pull.duplicate ? el('p', { class: 'refund', title: 'You already own this' }, el('span', { class: 'sr-only' }, 'You already own this: '), '+' + pull.refund, icon('shard'), el('span', { class: 'sr-only' }, ' shards back'))
      : null;
  const actions = [];
  if (commander) actions.push(el('button', { type: 'button', class: 'primary', onClick: () => { pickId = commander.id; openPick('expedition'); } }, 'Lead with ' + shortName(commander.name)));
  else if (!pull.duplicate && item.kind !== 'title') actions.push(el('button', { type: 'button', class: 'primary', disabled: cosmeticOn(item), onClick: () => { useCosmetic(item, false); renderGate(); say(item.name + ' equipped.', 'good'); } }, cosmeticOn(item) ? 'Equipped' : 'Use it'));
  else if (!pull.duplicate) actions.push(el('button', { type: 'button', class: 'primary', disabled: cosmeticOn(item), onClick: () => { useCosmetic(item, false); renderGate(); } }, cosmeticOn(item) ? 'Equipped' : 'Wear title'));
  if (!unlock && profile.shards >= GATE.cost) actions.push(el('button', { type: 'button', class: 'again', onClick: doPull }, 'Open again'));
  actions.push(el('button', { type: 'button', class: 'ghost-button', onClick: () => { gateReveal = null; arena?.resetGate?.(); renderGate(); } }, unlock ? 'Continue' : 'Done'));
  return el('div', { class: 'reward-card rarity-' + rarity, role: 'group', 'aria-label': RARITY_NAME[rarity] + ' reward' },
    el('span', { class: 'reward-ribbon' }, unlock ? 'New commander' : RARITY_NAME[rarity]),
    el('small', {}, KIND_NAME[item.kind] || ''),
    el('h3', {}, commander ? commander.name : item.name.replace('Title: ', '')),
    commander ? el('span', { class: 'commander-meta', title: commander.plan.name }, ...pips(commander.colors)) : null,
    note,
    el('div', { class: 'actions' }, ...actions));
}
function gateOddsPanel() {
  const total = Object.values(GATE.odds).reduce((sum, value) => sum + value, 0);
  const locked = COMMANDERS.filter(commander => !commanderOwned(profile, commander.id));
  openPanel('Planar Gate odds',
    el('p', {}, el('b', {}, 'Shards are earned only by playing. There is nothing to buy.')),
    el('div', { class: 'odds-bars' }, ...RARITIES.map(rarity => {
      const items = rarity === 'legendary' ? locked.length : COSMETICS.filter(item => item.rarity === rarity).length;
      return el('div', { class: 'odds-bar rarity-' + rarity },
        el('b', {}, RARITY_NAME[rarity]),
        el('span', { class: 'odds-track', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(2, GATE.odds[rarity] / total * 100) + '%' })),
        el('span', { role: 'cell' }, Math.round(GATE.odds[rarity] / total * 100) + '%'),
        el('small', { title: rarity === 'legendary' ? 'A commander you lack' : 'Items · shards back for a duplicate' }, rarity === 'legendary' ? (items ? items + ' commanders' : 'a mythic')
          : items + ' · ↩' + GATE.refund[rarity]));
    })),
    el('p', { class: 'note' }, 'Rare or better at least every ' + GATE.pity + ' pulls. Reloading never changes a pull.'),
    el('button', { type: 'button', class: 'primary', onClick: () => openCollection('cosmetics') }, 'See your collection'));
}
function renderGate() {
  const ready = profile.shards >= GATE.cost;
  const rolling = gateReveal && !gateReveal.shown;
  fill($('#gate-shards'), icon('shard'), el('b', {}, String(profile.shards)), el('span', { class: 'sr-only' }, ' shards'));
  $('#gate-wrap').classList.toggle('flat-gate', !arena);
  fill($('#gate-reveal'), gateReveal?.shown ? rewardCard() : null);
  const pity = GATE.pity - profile.gate.sinceRare;
  fill($('#gate-foot'),
    rolling ? el('button', { type: 'button', class: 'ghost-button gate-skip', onClick: skipReveal }, 'Skip') : null,
    // "Open" and its price; the pips fill toward a guaranteed rare.
    rolling || gateReveal?.shown ? null : el('button', { type: 'button', class: 'gate-open primary big', disabled: !ready,
      'aria-label': 'Open the gate, ' + (ready ? GATE.cost + ' shards' : 'need ' + (GATE.cost - profile.shards) + ' more shards'), onClick: doPull },
      el('span', { 'aria-hidden': 'true' }, 'Open'), el('small', { 'aria-hidden': 'true' }, icon('shard'), ready ? String(GATE.cost) : profile.shards + '/' + GATE.cost)),
    rolling || gateReveal?.shown ? null : el('div', { class: 'gate-meta' },
      el('span', { class: 'pity', title: pity <= 1 ? 'Next pull is rare or better' : 'Rare or better within ' + pity }, el('span', { class: 'pity-pips', 'aria-hidden': 'true' },
        ...Array.from({ length: GATE.pity }, (_, i) => el('i', { class: i < profile.gate.sinceRare ? 'on' : '' }))),
        el('span', { class: 'sr-only wide-show' }, pity <= 1 ? 'Next pull is rare or better' : 'Rare or better within ' + pity)),
      el('button', { type: 'button', class: 'ghost-button', onClick: gateOddsPanel }, 'Odds')));
}
$('#gate-back').addEventListener('click', () => { if (gateReveal && !gateReveal.shown) return; gateReveal = null; showScreen('home'); });
// Progression: the player's level road with what each level unlocks, the
// stats as big numbers, and each commander's mastery as a ring.
function levelRewards(level) {
  const out = [];
  for (const def of ARENAS) if (ARENA_UNLOCKS[def.id] === level && level > 1) out.push({ kind: 'arena', name: def.name, icon: 'gate' });
  for (const [id, rule] of Object.entries(COMMANDER_UNLOCKS)) if (rule.method === 'level' && rule.level === level) out.push({ kind: 'commander', name: shortName(commanderById(id).name), id });
  return out;
}
function openProgress() {
  const level = playerLevel(profile.xp);
  const last = Math.max(8, level.level + 3);
  const road = el('ol', { class: 'level-road', 'aria-label': 'Level road' }, ...Array.from({ length: last }, (_, i) => {
    const at = i + 1, rewards = levelRewards(at);
    const state = at < level.level ? 'done' : at === level.level ? 'now' : '';
    return el('li', { class: state + (rewards.length ? ' prize' : '') },
      el('span', { class: 'road-node' }, at <= level.level ? icon('check') : el('b', {}, String(at))),
      el('span', { class: 'road-level' }, 'Lv ' + at),
      ...rewards.map(reward => el('span', { class: 'road-prize ' + reward.kind },
        reward.kind === 'commander' ? withFigureFallback(el('img', { src: commanderById(reward.id).art, alt: '', loading: 'lazy', draggable: 'false' }), commanderById(reward.id)) : icon(reward.icon),
        el('small', {}, reward.name))));
  }));
  const stat = (name, value, label) => el('div', { class: 'stat-tile' }, icon(name), el('b', {}, String(value)), el('small', {}, label));
  const winRate = profile.stats.fights ? Math.round(profile.stats.wins / profile.stats.fights * 100) + '%' : '–';
  openPanel('Progression',
    el('div', { class: 'level-hero' },
      el('span', { class: 'level-shield big', 'aria-hidden': 'true' }, el('b', {}, String(level.level))),
      el('div', {},
        el('h3', { class: 'sr-only wide-show' }, 'Player level ' + level.level),
        el('span', { class: 'gauge', role: 'img', title: 'Fights and expeditions give XP. Practice gives none.', 'aria-label': (level.xp - level.prev) + ' of ' + (level.next - level.prev) + ' XP' }, el('i', { style: 'width:' + pct(level.xp - level.prev, level.next - level.prev) + '%' }),
          el('em', {}, (level.xp - level.prev) + '/' + (level.next - level.prev))),
        el('p', { class: 'note wide', 'aria-hidden': 'true' }, 'Fights and expeditions give XP. Practice gives none.'))),
    road,
    el('div', { class: 'stat-tiles' },
      stat('swords', profile.stats.wins + '/' + profile.stats.fights, 'fights'),
      stat('trophy', profile.stats.victories, 'expeditions'),
      stat('ladder', profile.stats.bestRecord, 'best run'),
      stat('flame', winRate, 'win rate')),
    el('h3', {}, 'Commanders'),
    el('div', { class: 'mastery-grid' }, ...COMMANDERS.map(commander => {
      const mastery = masteryLevel(profile.mastery[commander.id] || 0);
      const open = commanderOwned(profile, commander.id);
      const goal = unlockProgress(profile, commander.id);
      const ring = mastery.next ? pct(mastery.xp - mastery.prev, mastery.next - mastery.prev) : 100;
      return el('div', { class: 'mastery-card' + (open ? '' : ' locked') },
        el('span', { class: 'mastery-ring', style: '--ring:' + (open ? ring : pct(goal.have, goal.need)), 'aria-hidden': 'true' },
          withFigureFallback(el('img', { src: commander.art, alt: '', loading: 'lazy', draggable: 'false' }), commander),
          el('b', {}, open ? String(mastery.level) : icon('lock'))),
        el('b', { class: 'mastery-name' }, shortName(commander.name)),
        open ? el('span', { class: 'mastery-steps' }, ...Object.keys(MASTERY_REWARDS).map(at => el('span', { class: mastery.level >= Number(at) ? 'got' : '', title: MASTERY_REWARDS[at] },
          mastery.level >= Number(at) ? icon('check') : icon(Number(at) === 3 ? 'star' : 'shard'), String(at))))
          : el('small', { class: 'unlock-how', title: unlockLabel(commander.id) }, icon('lock'), goal.have + '/' + goal.need),
        el('span', { class: 'sr-only' }, open ? 'Mastery ' + mastery.level : 'Locked. ' + unlockLabel(commander.id)));
    })),
    el('p', { class: 'note wide', 'aria-hidden': 'true' }, 'Mastery rewards: ' + Object.entries(MASTERY_REWARDS).map(([at, text]) => 'Lv ' + at + ' ' + text.charAt(0).toLowerCase() + text.slice(1)).join(' · ')),
    el('h3', {}, 'Title'),
    el('div', { class: 'chips' }, ...[null, ...profile.cosmetics.owned.filter(id => cosmeticById(id).kind === 'title'), ...titlesFromMastery(profile).map(entry => entry.id)].map(id => el('button', {
      type: 'button', class: 'tool' + (profile.cosmetics.title === id ? ' on' : ''), 'aria-pressed': profile.cosmetics.title === id ? 'true' : 'false',
      onClick: () => { saveProfile(equip(profile, { title: id })); openProgress(); },
    }, id === null ? 'No title' : id.startsWith('mastery:') ? titlesFromMastery(profile).find(entry => entry.id === id).name.replace('Title: ', '') : cosmeticById(id).name.replace('Title: ', '')))),
    el('button', { type: 'button', class: 'primary', onClick: () => openLeaderboard() }, icon('trophy'), 'Leaderboard'));
}
// ----- leaderboard -----
// The Lab's board of players (best round reached, then fights won against
// recorded players), with you pinned, and your own records. Unranked: it is a
// Game Lab board and never writes to the main site.
let leaderTab = 'players';
let leaderCache = null;
function openLeaderboard(tab = leaderTab) {
  // With no server (the Deep Cuts EDH copy) there is no players board, only your own records.
  const local = serverOff();
  if (local && tab === 'players') tab = 'mine';
  leaderTab = tab;
  const tabs = el('div', { class: 'locker-tabs', role: 'group', 'aria-label': 'Leaderboard sections' },
    ...[['players', 'Lab players', 'trophy'], ['mine', 'My records', 'star'], ['history', 'Replays', 'play']].filter(([id]) => !local || id !== 'players').map(([id, label, glyph]) =>
      el('button', { type: 'button', 'aria-pressed': id === tab ? 'true' : 'false', onClick: () => openLeaderboard(id) }, icon(glyph), label)));
  if (tab === 'history') return openPanel('Leaderboard', tabs, historyPanel(el));
  if (tab === 'mine') {
    const stats = profile.stats;
    const tile = (glyph, value, label) => el('div', { class: 'stat-tile' }, icon(glyph), el('b', {}, String(value)), el('span', {}, label));
    const ranked = [...COMMANDERS].sort((a, b) => (profile.mastery[b.id] || 0) - (profile.mastery[a.id] || 0));
    openPanel('Leaderboard', tabs, el('div', { class: 'board-mine' },
      el('div', { class: 'stat-tiles' }, tile('trophy', stats.victories || 0, 'expeditions'), tile('swords', stats.wins || 0, 'fights won'),
        tile('flame', stats.bestRecord || 0, 'best streak'), tile('play', stats.runs || 0, 'runs')),
      el('h3', {}, 'Your commanders by mastery'),
      el('ol', { class: 'board-list' }, ...ranked.map((commander, i) => {
        const mastery = masteryLevel(profile.mastery[commander.id] || 0);
        return el('li', { class: commanderOwned(profile, commander.id) ? '' : 'locked' },
          el('span', { class: 'board-rank' }, String(i + 1)),
          el('span', { class: 'board-face' }, withFigureFallback(el('img', { src: commander.art, alt: '', loading: 'lazy', draggable: 'false' }), commander)),
          el('b', {}, shortName(commander.name)), el('span', { class: 'board-score', title: (profile.mastery[commander.id] || 0) + ' XP' }, el('span', { class: 'sr-only wide-show' }, 'Mastery '), String(mastery.level)));
      }))));
    return;
  }
  const body = el('div', { class: 'board-players', 'aria-live': 'polite' }, el('p', { class: 'note' }, 'Loading the board…'));
  openPanel('Leaderboard', tabs, body);
  const show = data => {
    if (leaderTab !== 'players' || !panelDialog.open) return;
    const note = el('p', { class: 'note', title: 'Climb by winning fights against recorded players: your best round counts first, then fights won. It never writes to the main site.' }, 'Game Lab · unranked');
    if (!data) { fill(body, note, el('p', { class: 'board-empty' }, 'The leaderboard is unavailable right now. You can still play offline.')); return; }
    const rows = data.rows || [];
    const podium = rows.slice(0, 3);
    const medal = ['gold', 'silver', 'bronze'];
    const line = (row, i) => el('li', { class: row.you ? 'you' : '' },
      el('span', { class: 'board-rank' }, String(i + 1)), el('b', {}, row.name, row.you ? el('small', {}, ' (you)') : null),
      el('span', { class: 'board-score' }, 'Round ' + row.bestRound, el('small', {}, ' · ' + row.wins + ' wins')));
    const me = data.me;
    fill(body, note,
      rows.length ? el('div', { class: 'podium', role: 'list', 'aria-label': 'Top three' }, ...[1, 0, 2].filter(i => podium[i]).map(i => el('div', { class: 'podium-step ' + medal[i] + (podium[i].you ? ' you' : ''), role: 'listitem' },
        el('span', { class: 'podium-medal', 'aria-hidden': 'true' }, String(i + 1)),
        el('b', {}, podium[i].name), el('span', {}, 'Round ' + podium[i].bestRound), el('small', {}, podium[i].wins + ' wins'),
        el('i', { class: 'podium-block', 'aria-hidden': 'true' }, i === 0 ? '1st' : i === 1 ? '2nd' : '3rd'))))
        : el('p', { class: 'board-empty' }, 'No one is on the board yet. Win a fight against a recorded player to be first.'),
      rows.length > 3 ? el('ol', { class: 'board-list', start: '4' }, ...rows.slice(3).map((row, i) => line(row, i + 3))) : null,
      el('div', { class: 'board-me' },
        el('span', { class: 'board-rank' }, me?.position ? '#' + me.position : '—'),
        el('b', {}, me?.name || 'You'),
        el('span', { class: 'board-score', title: me?.position ? null : 'Beat a recorded player in an expedition' }, me?.position ? 'Round ' + me.bestRound + ' · ' + me.wins + ' wins' : 'Not on the board yet'),
        el('button', { type: 'button', class: 'tool', onClick: () => { panelDialog.close(); openSettings(); settings.querySelector('[name=display-name]')?.focus(); } }, 'Change name')));
  };
  if (leaderCache && Date.now() - leaderCache.at < 30000) show(leaderCache.data);
  void fetchLeaderboard().then(data => { leaderCache = { at: Date.now(), data }; show(data); });
}
function openAchievements() {
  openPanel('Achievements',
    el('div', { class: 'grid' }, ...ACHIEVEMENTS.map(entry => {
      const at = profile.achievements[entry.id];
      return el('div', { class: 'tile' + (at ? ' on' : ' locked') }, el('b', {}, (at ? '🏆 ' : '🔒 ') + entry.name), el('span', {}, entry.text),
        el('span', { class: 'note reward-shards' }, '+' + entry.shards, icon('shard'), el('span', { class: 'sr-only wide-show' }, ' shards')));
    })));
}
// How to play: six picture cards, then the roles as icons.
function openHowTo() {
  const roles = ['tank', 'fighter', 'assassin', 'flier', 'mage', 'shooter', 'support', 'healer', 'disruptor'];
  openPanel('How to play',
    el('p', { class: 'guide-lede' }, 'Build a team in the shop, then watch it fight.'),
    el('ol', { class: 'step-cards' }, ...HOW_TO.map((step, i) => el('li', { class: 'step-card' },
      GUIDE_ART[step.art](),
      el('span', { class: 'step-num', 'aria-hidden': 'true' }, String(i + 1)),
      el('b', {}, step.title),
      el('span', {}, step.text)))),
    el('h3', {}, 'Reading the field'),
    el('div', { class: 'rank-key' }, ...['Recruit', 'Merged', 'Max rank'].map((label, i) =>
      el('span', {}, el('b', { 'aria-hidden': 'true' }, '◆'.repeat(i + 1)), label + ' · ' + (i + 1) + '★'))),
    el('p', { class: 'note' }, 'Field up to five recruits on your half of the 6×6 board. The bench holds five reserves. The diamonds beside a creature show its rank. Three matching creatures of the same rank merge. A glowing blue ring means you have a pair.'),
    el('details', { class: 'shop-rates' }, el('summary', {}, 'Shop odds by level'),
      el('table', {}, el('thead', {}, el('tr', {}, ...['Level', '1 mana', '2 mana', '3 mana', '4 mana', '5 mana'].map(label => el('th', { scope: 'col' }, label)))),
        el('tbody', {}, ...ECONOMY.levelUps.map(({ level }) => el('tr', { class: level === state.level ? 'current' : '' },
          el('th', { scope: 'row' }, String(level)), ...shopOdds(level).map(chance => el('td', {}, chance + '%')))))),
      el('p', { class: 'note' }, 'Base odds by mana cost. Each run\'s shops draw from its own lineup of ' + (ECONOMY.lineup ? Object.values(ECONOMY.lineup).reduce((a, b) => a + b, 0) : UNITS.length) + ' creatures (tap the ❖ chip to see them). Within each cost, recruits you hold below 3★ have ' + FAMILIAR_WEIGHT + '× the weight. Empty pools move the roll to another cost. The first shop offers a pair. Fresh shops in round 2 and, if you have no upgrades, round 4 can complete a pair.')),
    el('h3', {}, 'Planes and streaks'),
    el('p', { class: 'note' }, 'Each expedition visits one plane, shown under the round. It bends one rule for the whole run: cheaper rerolls on Ravnica, the restless dead of Innistrad, and so on. Tap the plane to read it.'),
    streakHelp(),
    el('div', { class: 'actions' }, el('button', { type: 'button', onClick: openPlanes }, 'See every plane')),
    el('h3', {}, 'Roles'),
    el('div', { class: 'role-grid' }, ...roles.map(id => {
      const card = UNITS.find(unit => roleOf(unit).id === id);
      const role = roleOf(card);
      return el('div', { class: 'role-chip', title: role.text }, el('i', { 'aria-hidden': 'true' }, role.icon), el('b', {}, role.name), el('small', {}, ROLE_SHORT[id] || role.text));
    })),
    el('h3', {}, 'Colors'),
    el('div', { class: 'color-row' }, ...Object.entries(TRAIT_TABLE).map(([color, table]) => el('div', { class: 'color-chip' },
      el('span', { class: 'tier-orb pip-' + color, 'aria-hidden': 'true' }, color),
      el('b', {}, table.name), el('small', {}, COLOR_SHORT[color])))),
    el('div', { class: 'actions' },
      el('button', { type: 'button', onClick: () => bondGuide() }, 'Explore color bonds'),
      el('button', { type: 'button', onClick: () => { panelDialog.close(); restartTutorial(); } }, 'Replay the tutorial')));
}

// ----- tutorial -----
const TUTORIAL = [
  { id: 'buy', title: 'Recruit a creature', text: 'Tap a shop card to buy it. Look for a matching pair. Three copies merge automatically.', target: '#shop', done: () => state.bench.length + state.board.length > 0 || state.round > 1 },
  { id: 'place', title: 'Place it on the field', text: 'Tap your recruit, then a tile on your half of the field. Or use Fill board.', target: '.bench-row', done: () => state.board.length > 0 || state.round > 1 },
  { id: 'fight', title: 'Fight!', text: 'Field two stars to unlock a color bond. Press Fight when ready.', target: '#fight-box .primary', done: () => playing || state.phase !== 'shop' || state.round > 1 },
  { id: 'watch', title: 'Your commander casts spells', text: 'Each commander’s meter fills during battle. When it is full, the spell fires.', target: null, done: () => !playing },
  { id: 'results', title: 'Read the result', text: 'The MVP and tips come from this fight. Press Next round to continue.', target: '.results-card', done: () => state.round > 1 && state.phase === 'shop' },
  { id: 'merge', title: 'Merge for power', text: 'Three copies make a 2★. Tap your color bond to explore combinations. Defeat the boss in round 8.', target: null, manual: true, done: () => tutorialAck.has('merge') },
];
let tutorialFocus = null;
function renderTutorial() {
  const node = $('#tutorial');
  if (tutorialFocus) { tutorialFocus.classList.remove('tut-focus'); tutorialFocus = null; }
  const active = profile.tutorial === 'new' && screen === 'game' && !!state.commander;
  const index = active ? TUTORIAL.findIndex(step => !step.done()) : -1;
  document.body.classList.toggle('tutorial-on', index >= 0);
  if (index < 0) {
    node.hidden = true;
    if (active) saveProfile(setTutorial(profile, 'done'));
    return;
  }
  const step = TUTORIAL[index];
  $('#tutorial-step').textContent = (index + 1) + '/' + TUTORIAL.length;
  $('#tutorial-step').setAttribute('aria-label', 'Tutorial ' + (index + 1) + ' of ' + TUTORIAL.length);
  $('#tutorial-title').textContent = step.title;
  $('#tutorial-text').textContent = step.text;
  $('#tutorial-next').hidden = !step.manual;
  node.hidden = false;
  if (step.target) {
    tutorialFocus = document.querySelector(step.target);
    tutorialFocus?.classList.add('tut-focus');
  }
}
$('#tutorial-next').addEventListener('click', () => { tutorialAck.add('merge'); render(); });
$('#tutorial-skip').addEventListener('click', () => { saveProfile(setTutorial(profile, 'skipped')); render(); });
function restartTutorial() {
  tutorialAck = new Set();
  saveProfile(setTutorial(profile, 'new'));
  render();
}

// ----- music -----
function updateMusic() {
  let track = 'menu';
  if (screen === 'game') track = state.round >= BOSS_ROUND && (playing || state.phase === 'shop') ? 'boss' : arenaById(fieldArena()).music;
  sound.music(track);
}

// ----- settings and global controls -----
function openSettings() {
  settings.querySelector('[name=sound]').checked = state.settings.sound;
  settings.querySelector('[name=motion]').checked = state.settings.motion;
  settings.querySelector('[name=volume]').value = String(state.settings.volume ?? 70);
  settings.querySelector('[name=music]').value = String(state.settings.music ?? 45);
  settings.querySelector('[name=quality]').value = QUALITIES.includes(state.settings.quality) ? state.settings.quality : '';
  settings.querySelector('[name=effects]').value = state.settings.effects || 'full';
  settings.querySelector('[name=speed]').value = String(state.settings.speed || 1);
  settings.querySelector('[name=vibrate]').checked = state.settings.vibrate !== false;
  settings.querySelector('[name=plane-field]').checked = state.settings.planeField !== false;
  settings.showModal();
}
$('#open-settings').replaceChildren(icon('gear'));
wireFullscreen($('#toggle-fullscreen'));
// One-tap sound: the HUD and the home bar carry a speaker that mutes or unmutes
// effects and music together (the same switch as Settings > Sound effects).
function paintSound(button) {
  const on = state.settings.sound === true;
  button.replaceChildren(icon(on ? 'sound' : 'mute'));
  button.setAttribute('aria-label', 'Sound');
  button.setAttribute('aria-pressed', on ? 'true' : 'false');
  button.title = on ? 'Sound on' : 'Sound off';
}
function setSound(on) {
  persist(updateSettings(state, { sound: on }));
  applyAudioSettings();
  updateMusic();
  if (on) sound.play('click');
  document.querySelectorAll('[data-sound-toggle]').forEach(paintSound);
  const box = settings.querySelector('[name=sound]');
  if (box) box.checked = on;
}
function soundButton(className) {
  const button = el('button', { type: 'button', class: className, 'data-sound-toggle': '', onClick: event => { setSound(state.settings.sound !== true); if (event?.detail > 0) event.currentTarget.blur?.(); } });
  paintSound(button);
  return button;
}
// The home bar is rebuilt on every render, so its full screen button is made fresh each time.
function homeFullscreen() {
  const button = el('button', { type: 'button', class: 'round-button', 'data-fullscreen': '' });
  return wireFullscreen(button) ? button : null;
}
$('#open-home').replaceChildren(icon('home'));
$('#open-settings').addEventListener('click', openSettings);
$('#open-home').addEventListener('click', () => { skipFight(); showScreen('home'); });
settings.querySelector('[name=sound]').addEventListener('change', event => setSound(event.target.checked));
{
  const hud = $('#toggle-sound');
  paintSound(hud);
  hud.addEventListener('click', event => { setSound(state.settings.sound !== true); if (event?.detail > 0) hud.blur?.(); });
}
// Vibration shows only where the browser can vibrate (Android; not iPhone Safari).
if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') settings.querySelector('[data-vibrate-setting]')?.removeAttribute('hidden');
settings.querySelector('[name=plane-field]').addEventListener('change', event => {
  persist(updateSettings(state, { planeField: event.target.checked }));
  sceneKey = '';
  render();
});
settings.querySelector('[name=vibrate]').addEventListener('change', event => {
  persist(updateSettings(state, { vibrate: event.target.checked }));
  if (event.target.checked) buzz('buy');
});
settings.querySelector('[name=motion]').addEventListener('change', event => {
  persist(updateSettings(state, { motion: event.target.checked }));
  render();
});
settings.querySelector('[name=volume]').addEventListener('input', event => {
  persist(updateSettings(state, { volume: Number(event.target.value) }));
  applyAudioSettings();
});
settings.querySelector('[name=music]').addEventListener('input', event => {
  persist(updateSettings(state, { music: Number(event.target.value) }));
  sound.setMusicVolume(state.settings.music / 100);
});
settings.querySelector('[name=effects]').addEventListener('change', event => {
  persist(updateSettings(state, { effects: event.target.value === 'low' ? 'low' : 'full' }));
});
settings.querySelector('[name=speed]').addEventListener('change', event => {
  persist(updateSettings(state, { speed: Math.min(3, Math.max(1, Number(event.target.value) || 1)) }));
});
settings.querySelector('[name=quality]').addEventListener('change', async event => {
  // An empty value is Auto: forget the choice and let the device decide.
  const value = QUALITIES.includes(event.target.value) ? event.target.value : undefined;
  persist(updateSettings(state, { quality: value }));
  writeAutoLite(localStore(), 0);
  skipFight();
  arena?.dispose();
  arena = null;
  sceneKey = '';
  bandKey = '';
  await createArena();
  render();
});
settings.querySelector('#new-run').addEventListener('click', () => { settings.close(); openPick(state.mode || 'expedition'); });
settings.querySelector('#replay-tutorial').addEventListener('click', () => { settings.close(); if (screen !== 'game') showScreen('game'); restartTutorial(); });
// No server, no shared name: hide the name field.
if (serverOff()) for (const node of [settings.querySelector('[name=display-name]')?.closest('label'), settings.querySelector('#save-name')]) node?.setAttribute('hidden', '');
settings.querySelector('#save-name').addEventListener('click', async () => {
  const name = settings.querySelector('[name=display-name]').value;
  const saved = await saveDisplayName(name);
  say(saved?.name ? 'Name saved as ' + saved.name + '.' : 'That name was not saved.');
});
settings.querySelector('#close-settings').addEventListener('click', () => settings.close());
settings.querySelector('#shortcut-list')?.replaceChildren(...SHORTCUTS.map(entry => el('li', {}, el('kbd', {}, entry.label), ' ' + entry.text)));

// Phones play held upright or sideways: the field turns to suit the screen.
window.screen.orientation?.addEventListener?.('change', () => { bandKey = ''; refreshBand(); maybeOpenCache(); });
window.addEventListener('resize', () => { bandKey = ''; refreshBand(); if (!arena) placeCells(); });
window.addEventListener('pointerdown', () => sound.unlock(), { once: true });
// A phone that sleeps or switches apps keeps the run: it is saved after every
// action. Music pauses while the page is hidden.
document.addEventListener('visibilitychange', () => { if (document.hidden) sound.music(null); else { updateMusic(); updates.check(); } });

// ----- new deploys -----
// build.json changes with every deploy (tools/build-stamp.mjs). An open page
// checks it every few minutes and when it comes back to the foreground, and
// asks the player to reload once a different build is live. It never
// interrupts a fight: the banner waits until the fight has played out.
const updates = makeUpdateWatcher({ url: new URL('../build.json', import.meta.url).href, onUpdate: stamp => { updateReady = stamp; renderUpdate(); } });
$('#update-reload').addEventListener('click', () => { persist(state); location.reload(); });
$('#update-later').addEventListener('click', () => { updateDismissed = updateReady?.build || null; renderUpdate(); });
updates.check({ force: true });
setInterval(() => updates.check(), 5 * 60 * 1000);
addEventListener('online', () => updates.check());
window.addEventListener('keydown', event => {
  // On the home screen the arrow keys browse the featured commander, unless
  // focus is in a control that uses them.
  if (screen === 'home' && !document.querySelector('dialog[open]') && (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
    !event.altKey && !event.ctrlKey && !event.metaKey && !event.target?.closest?.('input, select, textarea')) {
    event.preventDefault();
    featureCommander(event.key === 'ArrowLeft' ? -1 : 1);
    return;
  }
  if (document.querySelector('dialog[open]') || screen !== 'game') return;
  const action = shortcutFor(event);
  if (!action) return;
  if (action === 'fight' && event.target?.closest?.('button, a, [role=button]')) return;
  event.preventDefault();
  sound.unlock();
  if (action === 'reroll') doReroll();
  else if (action === 'level') doLevel();
  else if (action === 'lock') doLock();
  else if (action === 'clear') { if (selected || inspected || gearPicked) { selected = null; inspected = null; gearPicked = null; render(); } }
  else if (action === 'sell') {
    if (state.phase === 'shop' && selected && !playing) { if (act(() => sell(state, selected))) sound.play('sell'); }
    else say('Select one of your creatures to sell it.');
  } else if (action === 'fight') {
    if (playing) skipFight();
    else if (state.phase === 'shop') onFight();
    else if (state.phase === 'resolve') goNext();
  }
});
window.addEventListener('pagehide', () => {
  if (offline(state) || !state?.ledger || state.ledger.reported || !runHasProgress(state)) return;
  state.ledger.reported = true;
  try { writeSave(browserStorage, state); } catch { /* the page is going away */ }
  sendBalance(payloadFromRun(state), { beacon: true });
});

installDrag(main, {
  state: () => (playing || screen !== 'game' ? { ...state, phase: 'fight' } : state),
  sound(key) { sound.play(key); },
  ghostFor(source) {
    if (source.kind === 'gear') {
      const artifact = artifactById(source.id);
      return el('div', { class: 'ghost-gear' }, el('span', { class: 'rack-icon' }, artifact.icon), el('b', {}, artifact.name));
    }
    const card = cardById(source.cardId);
    const unit = source.kind === 'unit' ? findUnit(source.id) : null;
    return el('div', { class: 'ghost-card', 'data-color': card.colors[0] || 'C' }, portrait(card, false), el('span', { class: 'cell-name' }, card.name),
      el('span', { class: 'cell-star' }, stars(unit?.star || 1)));
  },
  picked(source) {
    if (source.kind === 'gear') { gearPicked = null; document.body.classList.add('equipping'); return; }
    if (source.kind === 'unit') selected = null;
    arena?.setView({ targets: true });
    document.body.classList.add('placing');
  },
  hover(zone) {
    arena?.setView({ hover: zone ? fieldCell('A', zone.col, zone.row).x + ':' + fieldCell('A', zone.col, zone.row).y : null, targets: !!zone || document.body.classList.contains('dragging') });
    if (!zone && !document.body.classList.contains('dragging')) { document.body.classList.remove('placing', 'equipping'); arena?.setView({ targets: !!selected }); }
  },
  nearestCell(x, y) {
    let best = null;
    for (const node of cellsLayer.querySelectorAll('[data-cell]')) {
      const rect = node.getBoundingClientRect();
      const dx = Math.max(rect.left - x, 0, x - rect.right);
      const dy = Math.max(rect.top - y, 0, y - rect.bottom);
      const distance = Math.hypot(dx, dy);
      if (distance < 36 && (!best || distance < best.distance)) {
        const [col, row] = node.dataset.cell.split(':').map(Number);
        best = { col, row, node, distance };
      }
    }
    return best;
  },
  drop({ action, source, zone }) {
    document.body.classList.remove('placing', 'equipping');
    if (action === 'equip') {
      if (commit(equipGear(state, source.id, zone.unitId))) equipped(source.id, zone.unitId);
      return;
    }
    if (action === 'buy' || action === 'buy-place') {
      let result = buy(state, source.index);
      if (!result.ok) { say(result.error, 'error'); return; }
      if (action === 'buy-place') {
        const previousIds = new Set([...state.bench, ...state.board].map(unit => unit.instanceId));
        const created = [...result.state.bench, ...result.state.board].filter(unit => !previousIds.has(unit.instanceId));
        const id = created.at(-1)?.instanceId;
        if (id) {
          const placed = place(result.state, id, zone.col, zone.row);
          if (!placed.ok) { say(placed.error, 'error'); return; }
          result = { ...placed, notice: result.notice, merges: result.merges };
        }
      }
      if (commit(result)) sound.play('buy');
      return;
    }
    const change = action === 'sell' ? sell(state, source.id) : action === 'recall' ? recall(state, source.id) : place(state, source.id, zone.col, zone.row);
    if (commit(change) && action === 'sell') sound.play('sell');
  },
});

// The model gallery link is a dev tool: it shows only when the page runs
// locally or with ?dev in the address, never to players on the live site.
{
  const host = location.hostname;
  const dev = host === 'localhost' || host === '127.0.0.1' || new URLSearchParams(location.search).has('dev');
  const link = document.querySelector('.dev-model-gallery');
  if (link) link.hidden = !dev;
}

// First load: a run in progress opens straight onto the field; otherwise the home screen.
// A first-time player goes straight to commander select: the quickest way into
// a first fight. A finished run returns to the home screen.
screen = runInProgress() ? 'game' : !state.commander && profile.stats.fights === 0 ? 'pick' : 'home';
if (screen === 'pick') pickMode = 'expedition';
if (!state.commander && profile.tutorial === 'new' && profile.stats.fights === 0) pickId = 'edgar-markov';
else if (commanderById(state.commander)) pickId = state.commander;
render();
// The 3D view frames the field after the first layout settles.
requestAnimationFrame(() => { bandKey = ''; refreshBand(); placeCells(); });
window.__manaLegends = { checkForUpdate: () => updates.check({ force: true }), stats: arenaStats, get state() { return state; }, get profile() { return profile; } };
