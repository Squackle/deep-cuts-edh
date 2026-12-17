// Frame pacing and automatic quality for the 3D arena (Mana Legends 2.9).
// Pure helpers with no DOM or WebGL, so Node tests can drive them.

// How much the stage lightens itself when frames stay slow. Step 0 is the
// graphics setting as chosen. Step 1 matches Battery saver without a rebuild:
// no shadow pass, no ink outlines, a lower pixel ratio. Step 2 lowers the pixel
// ratio again for phones that are still slow.
export const LITE_STEPS = [
  null,
  { shadows: false, outlines: false, cap: 1.25, budget: 900000, phone: 650000, idleFps: 24 },
  { shadows: false, outlines: false, cap: 1, budget: 700000, phone: 430000, idleFps: 20 },
];
export const MAX_LITE = LITE_STEPS.length - 1;

// Watches frame intervals while the stage renders every frame (a fight) and
// asks for the next lite step when the median frame stays slower than slowMs
// for a few seconds. Stalls (a hidden tab, a long task) and the first second
// of each fight (shader warm-up, actor builds) are ignored, so one hitch never
// counts. A 30 fps cap (iOS Low Power Mode) stays under the default threshold.
//
// With canRise, a remembered lighter step can also be given back: the median
// must stay under fastMs (well under slowMs, so the two never chase each
// other) for riseSeconds of fight time. A rise is reported once and then the
// governor stops judging for the session; the stage keeps its current look and
// the next stage is built at the new step. A governor that has stepped down
// never rises in the same session.
export function makeFrameGovernor({ slowMs = 40, fastMs = 20, riseSeconds = 20, minSamples = 45, minSeconds = 2.5, warmup = 1, maxGap = 250, step = 0, maxStep = MAX_LITE, canRise = false } = {}) {
  const size = minSamples * 2;
  const ring = new Float32Array(size), scratch = new Float32Array(size);
  let count = 0, head = 0, seconds = 0, warm = 0, since = 0, current = Math.max(0, Math.min(maxStep, step | 0));
  let pending = 0, quick = 0, fell = false, rose = false;
  function clear() { count = 0; head = 0; seconds = 0; since = 0; pending = 0; }
  function median() {
    for (let i = 0; i < count; i++) scratch[i] = ring[(head - count + i + size) % size];
    const view = scratch.subarray(0, count).sort();
    return count % 2 ? view[count >> 1] : (view[count / 2 - 1] + view[count / 2]) / 2;
  }
  return {
    get step() { return current; },
    // True once the governor has given a step back this session.
    get rose() { return rose; },
    // Start of a new busy stretch (a fight): forget old samples and warm up again.
    // Fast seconds already counted toward a rise are kept across fights.
    reset() { clear(); warm = 0; },
    // One frame interval in milliseconds. Returns the new step when it changes.
    sample(ms) {
      if (rose || !(ms > 0) || ms > maxGap) return null;
      const mayRise = canRise && !fell && current > 0;
      if (current >= maxStep && !mayRise) return null;
      if (warm < warmup) { warm += ms / 1000; return null; }
      ring[head] = ms; head = (head + 1) % size;
      if (count < size) count += 1;
      seconds += ms / 1000;
      pending += ms / 1000;
      // Judge the latest window of frames, a few times a second at most.
      since += 1;
      if (count < minSamples || seconds < minSeconds || since < 15) return null;
      since = 0;
      const m = median(), judged = pending;
      pending = 0;
      if (m > slowMs) {
        quick = 0;
        if (current >= maxStep) return null;
        current += 1;
        fell = true;
        // Give the lighter settings half a second to settle before judging again.
        clear(); warm = warmup - .5;
        return current;
      }
      if (!mayRise) return null;
      quick = m <= fastMs ? quick + judged : 0;
      if (quick < riseSeconds) return null;
      current -= 1;
      rose = true;
      return current;
    },
  };
}

// The pause between idle frames (no fight, nothing changed): smooth enough for
// breathing figures and drifting motes, well under the display rate.
export function idleInterval({ high = true, lite = 0 } = {}) {
  const fps = LITE_STEPS[lite]?.idleFps || (high ? 35 : 24);
  return 1000 / fps;
}

// What one animation frame should do: 'sleep' draws nothing and restarts the
// frame clock (hidden tab, lost context, a menu over the field, reduced motion
// with nothing new), 'wait' draws nothing until the idle interval has passed,
// 'render' draws. busy covers fights, queued portraits and moving set pieces;
// the caller leaves fights and portraits out of `paused`.
export function frameAction({ stopped = false, hidden = false, paused = false, busy = false, dirty = false, motion = true, sinceLast = Infinity, high = true, lite = 0 } = {}) {
  if (stopped || hidden || paused) return 'sleep';
  if (busy || dirty) return 'render';
  if (!motion) return 'sleep';
  return sinceLast >= idleInterval({ high, lite }) ? 'render' : 'wait';
}

// The shadow map only needs a redraw when something moved. While idle the
// figures only breathe, so refresh it on every `every`th rendered frame.
export function shadowDue(frame, { busy = false, dirty = false, every = 2 } = {}) {
  return busy || dirty || frame % every === 0;
}

// A small least-recently-used cache (text textures for floating numbers).
// onEvict(value, key) runs for entries pushed out and on clear().
export function makeLru(limit, onEvict = () => {}) {
  const map = new Map();
  return {
    get size() { return map.size; },
    get(key) {
      if (!map.has(key)) return undefined;
      const value = map.get(key);
      map.delete(key); map.set(key, value);
      return value;
    },
    set(key, value) {
      if (map.has(key)) map.delete(key);
      map.set(key, value);
      while (map.size > limit) { const [oldKey, old] = map.entries().next().value; map.delete(oldKey); onEvict(old, oldKey); }
      return value;
    },
    clear() { for (const [key, value] of map) onEvict(value, key); map.clear(); },
  };
}

// Remembered automatic quality, kept apart from the run save so a new run or
// a save migration never drops it. An explicit Graphics choice in Settings
// clears it and turns the automatic step-down off. `drops` counts automatic
// step-downs on this device: a step is given back at most once, so a device
// that is slow again after a rise keeps the lighter step for good.
export const AUTO_QUALITY_KEY = 'mana-legends-auto-graphics';
export function readAutoState(storage) {
  try {
    const raw = JSON.parse(storage?.getItem(AUTO_QUALITY_KEY) || 'null');
    const value = Number(raw?.lite), drops = Number(raw?.drops);
    return {
      lite: Number.isInteger(value) && value > 0 && value <= MAX_LITE ? value : 0,
      drops: Number.isInteger(drops) && drops > 0 ? Math.min(drops, 9) : 0,
    };
  } catch { return { lite: 0, drops: 0 }; }
}
export function readAutoLite(storage) {
  return readAutoState(storage).lite;
}
export function writeAutoLite(storage, lite, { drops = 0 } = {}) {
  try {
    const step = Math.max(0, Math.min(MAX_LITE, lite | 0)), count = Math.max(0, Math.min(9, drops | 0));
    if (!step && !count) storage?.removeItem(AUTO_QUALITY_KEY);
    else storage?.setItem(AUTO_QUALITY_KEY, JSON.stringify(count ? { lite: step, drops: count } : { lite: step }));
    return true;
  } catch { return false; }
}
// May a remembered step be given back? Only once per device (see above).
export function mayRise(storage) {
  const { lite, drops } = readAutoState(storage);
  return lite > 0 && drops < 2;
}

// The graphics level Auto picks before any frame is measured: a remembered
// lighter step or four cores or fewer start on Low, a device reporting 4 GB of
// memory or less starts on Balanced, everything else on High.
// Safari on iPhone and iPad reports a fixed, small core count whatever the chip
// (`clamped`), so that number says nothing there: those start on Balanced, and
// the frame governor still steps down if fights run slow.
export function autoQuality({ lite = 0, cores = 8, memory = 0, clamped = false } = {}) {
  if (lite > 0) return 'low';
  if (clamped) return 'balanced';
  if (cores > 0 && cores <= 4) return 'low';
  if (memory > 0 && memory <= 4) return 'balanced';
  return 'high';
}
// iPhone, iPod and iPad (iPadOS asks for desktop pages as a Mac with touch).
export function clampedCores({ userAgent = '', maxTouchPoints = 0 } = {}) {
  return /iP(hone|od|ad)/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}
export const QUALITIES = ['high', 'balanced', 'low'];

// A fixed-size ring of recent samples (frame intervals, update and render
// times) with percentiles on demand. No allocation per sample; percentiles
// sort a scratch copy, so call them a few times a second at most.
export function makeSampleRing(size = 240) {
  const ring = new Float32Array(size), scratch = new Float32Array(size);
  let count = 0, head = 0, sum = 0;
  return {
    get count() { return count; },
    get last() { return count ? ring[(head - 1 + size) % size] : 0; },
    push(value) {
      if (count === size) sum -= ring[head]; else count += 1;
      ring[head] = value; sum += value; head = (head + 1) % size;
    },
    mean() { return count ? sum / count : 0; },
    // Several percentiles from one sort: percentiles([.5, .95, .99]).
    percentiles(ps) {
      if (!count) return ps.map(() => 0);
      for (let i = 0; i < count; i++) scratch[i] = ring[i];
      const view = scratch.subarray(0, count).sort();
      return ps.map(p => view[Math.min(count - 1, Math.floor(count * p))]);
    },
    clear() { count = 0; head = 0; sum = 0; },
  };
}
