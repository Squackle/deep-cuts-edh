// Game feel for Mana Legends: hit-stop, camera shake, damage-number pop,
// death squash and shards, merge flourishes, card flights and the fight
// banners. Every tunable number lives in FEEL so one pass can retune the lot.
//
// The helpers only shape how playback looks and sounds. Nothing here reaches
// simulate(), the economy or a saved run, and fight outcomes never change.
//
// Settings: every helper takes `feel`, a plain object
//   { motion: bool, effects: 'full' | 'low', quality: 'high' | 'balanced' | 'low' }
// - motion false (reduced motion): no shake, no hit-stop, no pop, no squash,
//   no extra particles, no flights, no flashes.
// - effects 'low' (Low effects): half shake, fewer particles, no flashes.
// - quality 'low' (Battery saver): fewer extra particles.

export const FEEL = Object.freeze({
  // Camera shake, in the arena's shake units (it decays one unit per second).
  shake: Object.freeze({ big: .16, kill: .07, lastKill: .12, spell: .12, heavySpell: .18, strike: .22, merge: .06, upgrade: .1 }),
  lowShake: .5,
  // Hit-stop: real seconds the fight clock nearly freezes, and how slow it runs.
  // (The last kill of a side already gets the arena's longer slow-motion beat instead.)
  hitStop: Object.freeze({ big: { seconds: .055, scale: .08 }, kill: { seconds: .07, scale: .06 } }),
  hitStopCooldown: .35, // real seconds between two hit-stops, so a busy fight never stutters
  // Damage numbers grow with the hit, then pop in and settle.
  number: Object.freeze({ from: 10, fullAt: 120, maxBoost: 1.3, popIn: .12, popPeak: 1.22, popStart: .6, settle: .3 }),
  // A dying creature squashes flat for a moment before it tips over.
  death: Object.freeze({ squash: .3, time: .16, shards: 12 }),
  // Extra particles, as a share of the full count, under Low effects or Battery saver.
  lowParticles: .4,
  batteryParticles: .6,
  merge: Object.freeze({ shards: 22, beamHeight: 4.5 }),
  victory: Object.freeze({ confetti: 26 }),
  // Card flights in the shop, in milliseconds.
  fly: Object.freeze({ ms: 380, lift: 70 }),
  // Fight banners, in milliseconds.
  banner: Object.freeze({ round: 520, fight: 640, result: 1400, victory: 2600 }),
  flip: Object.freeze({ ms: 420, stagger: 45 }),
  // Kill chains: your kills that land within `ticks` fight ticks of the last
  // one (about a second at 1×) build a chain; 2+ gets a callout.
  chain: Object.freeze({ ticks: 5, calloutMs: 1100 }),
  // Combo triggers on one fight tick step up in pitch, two semitones a step.
  combo: Object.freeze({ semitones: 2, maxSteps: 7 }),
  // Results card: numbers count up and rows come in one after another.
  results: Object.freeze({ countMs: 650, stagger: 70 }),
});

// Phone vibration patterns in milliseconds (navigator.vibrate). Short taps for
// routine actions, longer for the big moments; nothing for every hit.
export const HAPTICS = Object.freeze({
  buy: 10, sell: 8, merge: [16, 40, 24], upgrade: [22, 45, 22, 45, 60], levelup: [14, 30, 22],
  fight: 14, chain: [18, 28, 30], crit: 12, life: [50, 40, 50], win: [24, 50, 36], loss: 70,
  victory: [30, 60, 30, 60, 120], defeat: [90, 60, 90],
});

// Shard colors for a creature's colors (W U B R G); colorless creatures shed steel.
export const SHARD_COLOR = Object.freeze({ W: '#fff4cf', U: '#6fc4ff', B: '#b27ae0', R: '#ff6a3a', G: '#7ee06a', C: '#c8ccd4' });

const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const ease = t => { const v = clamp01(t); return v * v * (3 - 2 * v); };
const on = feel => !!feel && feel.motion !== false;
const low = feel => feel?.effects === 'low';

// Camera shake for a moment of the given kind; 0 when reduced motion is on.
export function shakeAmount(kind, feel) {
  if (!on(feel)) return 0;
  const base = FEEL.shake[kind] || 0;
  return low(feel) ? base * FEEL.lowShake : base;
}

// Hit-stop for a moment of the given kind, or null. Faster fight speeds get a
// shorter stop so the pause stays the same share of the action.
export function hitStopFor(kind, feel, speed = 1) {
  if (!on(feel)) return null;
  const stop = FEEL.hitStop[kind];
  if (!stop) return null;
  const pace = Math.sqrt(Math.max(1, Number(speed) || 1));
  return { seconds: stop.seconds / pace, scale: stop.scale };
}

// Extra particle count for a new effect, toned down for Low effects and Battery saver.
export function particles(count, feel) {
  if (!on(feel)) return 0;
  let n = count;
  if (low(feel)) n *= FEEL.lowParticles;
  else if (feel.quality === 'low') n *= FEEL.batteryParticles;
  return Math.max(0, Math.round(n));
}

// Bright additive flashes: off with reduced motion or Low effects.
export function flashOn(feel) {
  return on(feel) && !low(feel);
}

// How much bigger a damage number draws for a hit of this size (1 to maxBoost).
export function numberBoost(amount) {
  const { from, fullAt, maxBoost } = FEEL.number;
  const value = Number(amount) || 0;
  return 1 + clamp01((value - from) / (fullAt - from)) * (maxBoost - 1);
}

// The pop-in of a damage number: its scale at progress p (0..1). Reduced motion holds at 1.
export function numberPop(p, feel) {
  if (!on(feel)) return 1;
  const { popIn, popPeak, popStart, settle } = FEEL.number;
  if (p < popIn) return popStart + (popPeak - popStart) * ease(p / popIn);
  return popPeak - (popPeak - 1) * ease((p - popIn) / settle);
}

// How flat a dying creature is `age` seconds after its death (0 = upright).
// The rig scales by (1 + s * .6, 1 - s, 1 + s * .6).
export function deathSquash(age, feel) {
  if (!on(feel) || !(age >= 0)) return 0;
  const { squash, time } = FEEL.death;
  if (age >= time * 2) return 0;
  return age < time ? squash * ease(age / time) : squash * (1 - ease((age - time) / time));
}

// One shard color per creature color, steel for colorless ones.
export function shardColors(colors) {
  const list = (Array.isArray(colors) ? colors : []).map(c => SHARD_COLOR[c]).filter(Boolean);
  return list.length ? [...new Set(list)] : [SHARD_COLOR.C];
}

// The current run of wins or losses at the end of a record path such as 'WWLWW'.
export function streakOf(path) {
  const text = String(path || '');
  const last = text.at(-1);
  if (last !== 'W' && last !== 'L') return { won: false, count: 0 };
  let count = 0;
  for (let i = text.length - 1; i >= 0 && text[i] === last; i--) count++;
  return { won: last === 'W', count };
}

// The banner steps before a fight: the round's name, then "Fight!".
// Quicker at 2x and 3x, since the fight starts sooner.
export function introSteps(round, boss, speed = 1) {
  const pace = Math.sqrt(Math.max(1, Number(speed) || 1));
  return [
    { text: boss ? 'Boss round' : 'Round ' + round, tone: boss ? 'boss' : '', ms: Math.round(FEEL.banner.round / pace) },
    { text: 'Fight!', tone: 'go' + (boss ? ' boss' : ''), ms: Math.round(FEEL.banner.fight / pace) },
  ];
}

// The banner after a fight: won, lost or the run's end, with the streak.
export function resultStep({ winner, path, phase } = {}) {
  if (phase === 'victory') return { text: 'Victory!', sub: 'The expedition is won', tone: 'victory', ms: FEEL.banner.victory };
  if (phase === 'defeat') return { text: 'Defeat', sub: 'The expedition ends here', tone: 'loss', ms: FEEL.banner.result };
  const streak = streakOf(path);
  if (winner === 'A') return { text: 'Round won', sub: streak.won && streak.count >= 2 ? streak.count + ' wins in a row' : '', tone: 'win', ms: FEEL.banner.result };
  if (winner === 'B') return { text: 'Round lost', sub: !streak.won && streak.count >= 2 ? 'Rally! Adjust your field' : '', tone: 'loss', ms: FEEL.banner.result };
  return { text: 'Draw', sub: '', tone: '', ms: FEEL.banner.result };
}

// Your kill chain after one more death. `chain` is { count, tick } or null;
// only deaths on side B (your kills) count, others leave the chain as it was.
export function killChain(chain, event) {
  if (event?.kind !== 'death' || event.side !== 'B') return chain || null;
  const tick = Number(event.tick) || 0;
  const live = chain && tick - chain.tick <= FEEL.chain.ticks;
  return { count: live ? chain.count + 1 : 1, tick };
}

// The callout for a chain of this many kills, or null under two.
export function chainCall(count) {
  if (!(count >= 2)) return null;
  if (count === 2) return { text: 'Double', level: 2 };
  if (count === 3) return { text: 'Triple', level: 3 };
  return { text: 'Rampage', level: 4 };
}

// Pitch multiplier for the n-th step of a run (0 = base): a rising scale, capped.
export function stepPitch(step) {
  const n = Math.max(0, Math.min(FEEL.combo.maxSteps, Math.floor(Number(step) || 0)));
  return Math.pow(2, n * FEEL.combo.semitones / 12);
}

// A vibration pattern for a moment, or 0 when vibration is off.
export function hapticFor(kind, enabled = true) {
  if (!enabled) return 0;
  return HAPTICS[kind] ?? 0;
}

// A number partway through its count-up (ease-out), whole numbers only.
export function countAt(target, p) {
  const t = clamp01(p);
  return Math.round((Number(target) || 0) * (1 - Math.pow(1 - t, 3)));
}

// ----- browser helpers (no effect when imported by Node tests) -----

// Shows banner steps one after another on a node; returns a cancel function.
// onStep(step, index) runs as each step appears (for its sound).
export function playBanner(node, steps, feel, onStep) {
  if (!node || !steps?.length) return () => {};
  const timers = [];
  let at = 0;
  const show = step => {
    node.textContent = step.text;
    if (step.sub) { const sub = document.createElement('small'); sub.className = 'banner-sub'; sub.textContent = step.sub; node.append(sub); }
    node.className = 'round-banner feel-banner' + (step.tone ? ' ' + step.tone : '');
    node.style.setProperty('--banner-ms', step.ms + 'ms');
    node.hidden = false;
    // Restart the CSS entrance for each step.
    node.style.animation = 'none'; void node.offsetWidth; node.style.animation = '';
  };
  // Reduced motion: one still banner (the last step), no sequence.
  const list = on(feel) ? steps : steps.slice(-1);
  list.forEach((step, index) => { timers.push(setTimeout(() => { show(step); onStep?.(step, index); }, at)); at += step.ms; });
  timers.push(setTimeout(() => { node.hidden = true; }, at));
  return () => { for (const id of timers) clearTimeout(id); node.hidden = true; };
}

// Restarts a short CSS class animation on a node (e.g. 'feel-pop').
export function pulseClass(node, name, ms = 500) {
  if (!node) return;
  node.classList.remove(name);
  void node.offsetWidth;
  node.classList.add(name);
  setTimeout(() => node.classList.remove(name), ms);
}

// A bought card's ghost arcs from the shop to its bench slot, then the slot pops.
export function flyCard(fromRect, toNode, { art = '', feel } = {}) {
  if (!fromRect || !toNode || !on(feel) || typeof document === 'undefined') return;
  const to = toNode.getBoundingClientRect();
  if (!to.width || !fromRect.width) return;
  const ghost = document.createElement('div');
  ghost.className = 'feel-fly' + (low(feel) ? ' low' : '');
  ghost.setAttribute('aria-hidden', 'true');
  const size = Math.min(fromRect.width, 96);
  Object.assign(ghost.style, { left: fromRect.left + fromRect.width / 2 - size / 2 + 'px', top: fromRect.top + fromRect.height / 2 - size * .65 + 'px', width: size + 'px', height: size * 1.3 + 'px' });
  if (art) ghost.style.backgroundImage = 'url("' + String(art).replace(/["\\]/g, '') + '")';
  document.body.append(ghost);
  const dx = to.left + to.width / 2 - (fromRect.left + fromRect.width / 2);
  const dy = to.top + to.height / 2 - (fromRect.top + fromRect.height / 2);
  const end = Math.max(.2, to.width / size);
  // The slot stays empty until the card lands in it.
  toNode.classList.add('feel-incoming');
  let landed = false;
  const done = () => {
    if (landed) return;
    landed = true;
    ghost.remove();
    toNode.classList.remove('feel-incoming');
    pulseClass(toNode, 'feel-land', 360);
  };
  setTimeout(done, FEEL.fly.ms + 250); // in case the animation never reports back
  if (!ghost.animate) { done(); return; }
  const anim = ghost.animate([
    { transform: 'translate(0, 0) scale(1) rotate(0deg)', opacity: 1 },
    { transform: `translate(${dx * .45}px, ${dy * .45 - FEEL.fly.lift}px) scale(${(1 + end) / 2 * 1.05}) rotate(${dx > 0 ? 8 : -8}deg)`, opacity: 1, offset: .5 },
    { transform: `translate(${dx}px, ${dy}px) scale(${end}) rotate(0deg)`, opacity: .85 },
  ], { duration: FEEL.fly.ms, easing: 'cubic-bezier(.3, .1, .3, 1)' });
  anim.onfinish = done;
  anim.oncancel = done;
}

// Vibrates the phone for a moment, where the browser can. Never throws.
export function buzz(kind, enabled = true) {
  const pattern = hapticFor(kind, enabled);
  if (!pattern) return false;
  try { return !!globalThis.navigator?.vibrate?.(pattern); } catch { return false; }
}

// Counts every [data-count] number inside a node up from 0, and staggers its
// [data-enter] rows in. Reduced motion: numbers and rows show as they are.
export function countUp(root, feel) {
  if (!root || !on(feel) || typeof requestAnimationFrame !== 'function') return;
  root.querySelectorAll('[data-enter]').forEach((node, i) => { node.style.setProperty('--enter-delay', i * FEEL.results.stagger + 'ms'); node.classList.add('feel-enter'); });
  const nodes = [...root.querySelectorAll('[data-count]')];
  if (!nodes.length) return;
  const targets = nodes.map(node => Number(node.dataset.count) || 0);
  const start = performance.now();
  const step = time => {
    const p = (time - start) / FEEL.results.countMs;
    nodes.forEach((node, i) => { if (node.isConnected && node.firstChild) node.firstChild.nodeValue = (node.dataset.prefix || '') + countAt(targets[i], p); });
    if (p < 1) requestAnimationFrame(step);
  };
  nodes.forEach(node => { if (node.firstChild) node.firstChild.nodeValue = (node.dataset.prefix || '') + '0'; });
  requestAnimationFrame(step);
}

// A callout over the fight ("Double", "Triple", "Rampage"), restarted on each.
let calloutTimer = 0;
export function showCallout(node, call, feel) {
  if (!node || !call) return;
  node.textContent = call.text;
  node.className = 'kill-callout level-' + call.level + (low(feel) ? ' low' : '');
  node.hidden = false;
  node.style.animation = 'none'; void node.offsetWidth; node.style.animation = '';
  clearTimeout(calloutTimer);
  calloutTimer = setTimeout(() => { node.hidden = true; }, FEEL.chain.calloutMs);
}

// A rerolled shop flips its cards in, one after another.
export function flipShop(shopNode, feel) {
  if (!shopNode || !on(feel)) return;
  shopNode.querySelectorAll('.offer').forEach((card, i) => card.style.setProperty('--flip-delay', i * FEEL.flip.stagger + 'ms'));
  pulseClass(shopNode, 'feel-flip', FEEL.flip.ms + FEEL.flip.stagger * 6);
}
