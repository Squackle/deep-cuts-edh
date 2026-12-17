// Recorded sound layer (cosmetic only). Real CC0 recordings from Kenney's Impact Sounds and RPG Audio packs
// (see assets/sfx/LICENSE.md) play under the synth sounds in sfx.mjs, so hits, builds and coins have real weight.
// The synth still plays on its own if a clip has not loaded yet, fails to load, or the browser cannot decode MP3.

const v = (base, n = 3) => Array.from({length: n}, (_, i) => `${base}_${i}`);

// Sound name -> clip variants and level. A random variant plays each time, with a small pitch wobble,
// so repeated hits do not sound like a machine gun of the same file.
export const SAMPLE_MAP = {
 click: {clips: ["metalClick"], vol: .25},
 build: {clips: v("impactPlank_medium"), vol: .7},
 upgrade: {clips: ["metalLatch", "drawKnife1", "drawKnife2"], vol: .45},
 smash: {clips: v("impactPunch_heavy"), vol: .7},
 shot_splash: {clips: v("impactMining"), vol: .22},
 melee_legion: {clips: v("impactMetal_light"), vol: .28},
 melee_necropolis: {clips: v("impactWood_light"), vol: .3},
 melee_goblin: {clips: ["knifeSlice", "knifeSlice2"], vol: .26},
 melee_beast: {clips: v("impactPunch_medium"), vol: .32},
 melee_token: {clips: v("impactSoft_medium"), vol: .26},
 melee_commander: {clips: v("impactMetal_medium"), vol: .36},
 hit: {clips: v("impactGeneric_light"), vol: .16},
 kill: {clips: v("impactSoft_heavy"), vol: .3},
 sell: {clips: ["handleCoins", "handleCoins2"], vol: .5},
 coin: {clips: ["handleCoins", "handleCoins2"], vol: .22},
 harvest: {clips: ["handleCoins", "handleCoins2"], vol: .3},
 harvestBig: {clips: ["handleCoins", "handleCoins2"], vol: .45},
 leak: {clips: v("impactPlate_heavy"), vol: .5},
 boss: {clips: v("impactBell_heavy"), vol: .45},
 cardDeal: {clips: ["bookPlace1"], vol: .35},
 cardFlip: {clips: ["bookFlip1", "bookFlip2", "bookFlip3"], vol: .45},
 packTear: {clips: ["cloth1", "clothBelt"], vol: .5},
};

export const clipNames = () => [...new Set(Object.values(SAMPLE_MAP).flatMap(s => s.clips))];

// Picks a variant and playback rate. `random` is injectable for tests.
export function pickVariant(name, random = Math.random) {
 const s = SAMPLE_MAP[name];
 if (!s) return null;
 const clip = s.clips[Math.floor(random() * s.clips.length) % s.clips.length];
 return {clip, vol: s.vol, rate: .94 + random() * .12};
}

// Loads every clip once, in the background, after the first user gesture has created the AudioContext.
export function createSampler(ac, dest, {base = new URL("./assets/sfx/", import.meta.url).href, fetchImpl = globalThis.fetch, random = Math.random} = {}) {
 const buffers = new Map();
 let started = false;
 function load() {
  if (started || !ac || typeof fetchImpl !== "function") return;
  started = true;
  for (const n of clipNames()) {
   fetchImpl(base + n + ".mp3")
    .then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))
    // Old Safari only has the callback form of decodeAudioData.
    .then(b => new Promise((res, rej) => { const p = ac.decodeAudioData(b, res, rej); if (p?.then) p.then(res, rej); }))
    .then(buf => buffers.set(n, buf))
    .catch(() => {});
  }
 }
 function play(name, {pan = 0, volume = 1} = {}) {
  const pick = pickVariant(name, random);
  const buf = pick && buffers.get(pick.clip);
  if (!buf) return false;
  const src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = buf; src.playbackRate.value = pick.rate; g.gain.value = pick.vol * volume;
  src.connect(g);
  if (ac.createStereoPanner && pan) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); p.connect(dest); }
  else g.connect(dest);
  src.start();
  return true;
 }
 return {load, play, loaded: () => buffers.size};
}
