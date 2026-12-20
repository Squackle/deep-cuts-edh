// Sound for Mana Legends: short synthesized effects and small procedural music
// loops, all made in the browser with Web Audio (no audio files). Music and
// effects have separate volumes. Nothing plays until the player turns sound on.
// Each cue is a few short layers, all synthesized:
// - notes: tones played one after another (`gap` apart; 0 plays them together),
//   with an optional pitch `slide` (end/start ratio) and a random `vary` detune
//   so repeated cues don't sound identical;
// - noise: a filtered noise burst (`band` highpass/lowpass/bandpass at `cutoff`,
//   optionally swept to `sweep` for a whoosh) at `noiseLevel`;
// - thump: a low sine that drops in pitch, for weight.
// `min` is the shortest gap in milliseconds between two plays of the same cue.
const cues = {
  buy: { notes: [523, 784], wave: 'triangle', len: .14, level: .05, noise: .16, band: 'bandpass', cutoff: 900, sweep: 3200, noiseLevel: .035 },
  sell: { notes: [1319, 1760], wave: 'square', len: .07, level: .02, gap: .06, thump: { from: 330, to: 220, len: .1, level: .03 } },
  reroll: { notes: [660, 880, 990], wave: 'square', len: .05, level: .02, gap: .04, noise: .05, band: 'highpass', cutoff: 3000, noiseLevel: .03 },
  pickup: { notes: [698], wave: 'sine', len: .08, level: .05, slide: 1.25 },
  drop: { notes: [494, 659], wave: 'sine', len: .1, level: .045, thump: { from: 150, to: 60, len: .12, level: .07 }, noise: .05, band: 'lowpass', cutoff: 500, noiseLevel: .05 },
  merge: { notes: [523, 659, 784, 1047, 1319], wave: 'triangle', len: .22, level: .055, gap: .06, shimmer: [2093, 2637, 3136] },
  upgrade: { notes: [659, 831, 988, 1319, 1568], wave: 'triangle', len: .32, level: .06, gap: .06, shimmer: [2637, 3136, 3951], thump: { from: 110, to: 55, len: .3, level: .06 } },
  levelup: { notes: [392, 523, 659, 784, 1047], wave: 'triangle', len: .2, level: .05, gap: .055, thump: { from: 160, to: 80, len: .2, level: .05 } },
  attack: { noise: .07, notes: [180], wave: 'sawtooth', len: .07, level: .03, slide: .7, vary: .08, min: 45 },
  'hit-big': { noise: .12, band: 'lowpass', cutoff: 1400, noiseLevel: .09, notes: [220], wave: 'sawtooth', len: .14, level: .035, slide: .45, vary: .05, thump: { from: 120, to: 45, len: .2, level: .11 }, min: 90 },
  shot: { notes: [880, 660], wave: 'sine', len: .09, level: .025, gap: .03, vary: .06, min: 45 },
  ability: { notes: [880, 1174], wave: 'sine', len: .16, level: .04, min: 60 },
  critical: { notes: [659, 1320], wave: 'triangle', gap: .026, len: .13, level: .044, thump: { from: 180, to: 53, len: .19, level: .08 }, min: 100 },
  summon: { notes: [369, 554], wave: 'sine', gap: .07, len: .21, level: .03, slide: 1.25, min: 120 },
  spell: { min: 120, notes: [392, 523, 659, 784, 1047], wave: 'sawtooth', len: .3, level: .035, gap: .04, noise: .3, band: 'bandpass', cutoff: 600, sweep: 2400, noiseLevel: .025 },
  death: { notes: [196, 147, 110], wave: 'triangle', len: .18, level: .045, noise: .14, band: 'highpass', cutoff: 2600, noiseLevel: .05, shimmer: [1760, 2349], vary: .04, min: 70 },
  heal: { notes: [523, 659, 880], wave: 'sine', len: .2, level: .035, min: 80 },
  shield: { notes: [740, 988], wave: 'sine', len: .2, level: .03, min: 80 },
  victory: { notes: [392, 494, 587, 784, 988], wave: 'triangle', len: .45, level: .06, gap: .12, shimmer: [1976, 2349, 2960, 3951], thump: { from: 98, to: 49, len: .5, level: .06 } },
  defeat: { notes: [330, 262, 196, 147], wave: 'triangle', len: .45, level: .05, gap: .16 },
  click: { notes: [880], wave: 'sine', len: .04, level: .03, min: 25 },
  'defeat-hit': { noise: .12, notes: [220, 147, 98], wave: 'sawtooth', len: .22, level: .05, gap: .05, thump: { from: 90, to: 40, len: .3, level: .08 } },
  mana: { notes: [1175, 1568], wave: 'sine', len: .07, level: .022, gap: .03 },
  round: { notes: [262, 392, 523], wave: 'square', len: .12, level: .025, gap: .09 },
  fight: { notes: [196, 294, 392], wave: 'triangle', len: .35, level: .035, gap: 0, noise: .25, band: 'bandpass', cutoff: 400, sweep: 3600, noiseLevel: .04, thump: { from: 130, to: 50, len: .25, level: .07 } },
  'round-win': { notes: [523, 659, 784, 1047], wave: 'triangle', len: .2, level: .05, gap: .07, shimmer: [2093] },
  'round-loss': { notes: [392, 349, 294], wave: 'triangle', len: .24, level: .04, gap: .11 },
  reward: { notes: [784, 988, 1175, 1568], wave: 'triangle', len: .25, level: .05, gap: .08 },
  // 2.14: escalation. A critical hit cracks; combo triggers chime up a scale
  // (the app raises the pitch each step); a kill chain rings louder each kill.
  crit: { notes: [1568, 2093], wave: 'square', len: .06, level: .028, gap: .025, noise: .06, band: 'highpass', cutoff: 4000, noiseLevel: .04, thump: { from: 220, to: 90, len: .09, level: .05 }, min: 70 },
  combo: { notes: [1047], wave: 'triangle', len: .12, level: .03, shimmer: [2093], min: 55 },
  // 2.15: a shield shatters, a creature comes back, a commander enters or takes a win.
  'shield-break': { noise: .1, band: 'highpass', cutoff: 3200, noiseLevel: .06, notes: [1760, 1175], wave: 'triangle', len: .08, level: .025, gap: .03, shimmer: [2637, 3520], min: 90 },
  revive: { notes: [392, 523, 784], wave: 'sine', len: .22, level: .035, gap: .07, slide: 1.05, shimmer: [1568], min: 150 },
  entrance: { notes: [196, 294], wave: 'triangle', len: .2, level: .03, gap: .05, noise: .18, band: 'bandpass', cutoff: 500, sweep: 2000, noiseLevel: .025, min: 200 },
  'commander-win': { notes: [523, 784, 1047], wave: 'triangle', len: .24, level: .04, gap: .08, shimmer: [2093, 2637], min: 400 },
  chain: { notes: [659, 988, 1319], wave: 'triangle', len: .16, level: .05, gap: .045, thump: { from: 140, to: 60, len: .18, level: .06 }, shimmer: [2637], min: 120 },
  // 2.18: the boss marks the field, then strikes it.
  'boss-warn': { notes: [110, 104, 98], wave: 'sawtooth', len: .3, level: .03, gap: .14, noise: .4, band: 'lowpass', cutoff: 300, noiseLevel: .03, min: 300 },
  'boss-hit': { noise: .2, band: 'lowpass', cutoff: 900, noiseLevel: .1, notes: [147, 98], wave: 'sawtooth', len: .25, level: .045, gap: .05, thump: { from: 100, to: 35, len: .35, level: .12 }, min: 300 },
};

// Music: a bass note, a pad chord and an arpeggio per bar, in each track's own
// key, tempo and mood. Original patterns, written for this game.
const TRACKS = {
  menu: { bpm: 84, root: 50, scale: [0, 2, 4, 7, 9], chords: [[0, 4, 7], [5, 9, 12], [7, 11, 14], [4, 7, 11]], arp: [0, 2, 1, 2], wave: 'triangle', pad: .018, lead: .016 },
  dominaria: { bpm: 96, root: 55, scale: [0, 2, 4, 5, 7, 9, 11], chords: [[0, 4, 7], [7, 11, 14], [9, 12, 16], [5, 9, 12]], arp: [0, 1, 2, 1, 0, 2], wave: 'triangle', pad: .016, lead: .016 },
  innistrad: { bpm: 80, root: 50, scale: [0, 2, 3, 5, 7, 8, 10], chords: [[0, 3, 7], [8, 12, 15], [5, 8, 12], [7, 10, 14]], arp: [0, 2, 1, 2, 0, 1], wave: 'sine', pad: .02, lead: .016 },
  zendikar: { bpm: 104, root: 52, scale: [0, 2, 4, 7, 9], chords: [[0, 4, 7], [2, 5, 9], [9, 12, 16], [7, 11, 14]], arp: [0, 1, 2, 3, 2, 1], wave: 'triangle', pad: .016, lead: .016 },
  ravnica: { bpm: 100, root: 53, scale: [0, 2, 3, 5, 7, 9, 10], chords: [[0, 3, 7], [5, 9, 12], [3, 7, 10], [10, 14, 17]], arp: [0, 2, 1, 2, 0, 1, 2, 1], wave: 'triangle', pad: .016, lead: .014,
    air: { band: 'highpass', cutoff: 2400, level: .012 } },
  kamigawa: { bpm: 92, root: 54, scale: [0, 2, 3, 7, 8], chords: [[0, 3, 7], [8, 12, 15], [3, 7, 10], [7, 10, 14]], arp: [0, 1, 2, 3, 2, 1], wave: 'square', pad: .014, lead: .008,
    air: { band: 'bandpass', cutoff: 900, level: .01 } },
  theros: { bpm: 88, root: 57, scale: [0, 2, 4, 5, 7, 9, 11], chords: [[0, 4, 7], [5, 9, 12], [2, 5, 9], [7, 11, 14]], arp: [0, 2, 1, 2, 3, 2], wave: 'sine', pad: .018, lead: .018,
    air: { band: 'lowpass', cutoff: 500, level: .014 } },
  boss: { bpm: 120, root: 45, scale: [0, 1, 3, 5, 7, 8, 10], chords: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [10, 13, 17]], arp: [0, 1, 2, 1, 0, 2, 1, 2], wave: 'sawtooth', pad: .014, lead: .012 },
};
const hz = midi => 440 * 2 ** ((midi - 69) / 12);

export function makeSound() {
  let context = null;
  let enabled = false;
  let sfxVolume = .7;
  let musicVolume = .5;
  let sfxBus = null, musicBus = null;
  let track = null, nextBar = 0, bar = 0, timer = 0;
  let wanted = null;
  const lastPlayed = {};
  // Track the scheduled notes as well as those already audible. Do not let
  // stale bars play after a tab resumes or a new expedition starts.
  const voices = new Map();
  function watch(source, gain, bus, filter = null) {
    const release = () => {
      source.onended = null;
      source.disconnect();
      filter?.disconnect();
      gain.disconnect();
      voices.delete(source);
    };
    voices.set(source, { bus, release });
    source.onended = release;
  }
  function silence(bus) {
    for (const [source, voice] of voices) {
      if (voice.bus !== bus) continue;
      source.stop();
      voice.release();
    }
  }
  function init() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return null;
    if (!context) {
      context = new Audio();
      sfxBus = context.createGain();
      musicBus = context.createGain();
      sfxBus.gain.value = sfxVolume;
      musicBus.gain.value = musicVolume;
      sfxBus.connect(context.destination);
      musicBus.connect(context.destination);
    }
    if (context.state === 'suspended') context.resume().catch(() => {});
    return context;
  }
  function tone(bus, freq, at, duration, level, wave = 'sine', attack = .015, slide = 0) {
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, at);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), at + duration);
    gain.gain.setValueAtTime(.0001, at);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0001, level), at + attack);
    gain.gain.exponentialRampToValueAtTime(.0001, at + duration);
    osc.connect(gain);
    gain.connect(bus);
    watch(osc, gain, bus);
    osc.start(at);
    osc.stop(at + duration + .05);
  }
  // One second of white noise, made once and reused by every burst.
  let noiseBuffer = null;
  function noiseData() {
    if (!noiseBuffer) {
      noiseBuffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    return noiseBuffer;
  }
  function noise(at, duration, level, { band = 'highpass', cutoff = 1200, sweep = 0 } = {}) {
    noiseData();
    const length = Math.min(.95, Math.max(.01, duration));
    const source = context.createBufferSource();
    const gain = context.createGain();
    const filter = context.createBiquadFilter();
    filter.type = band;
    filter.frequency.setValueAtTime(cutoff, at);
    if (sweep) filter.frequency.exponentialRampToValueAtTime(sweep, at + length);
    if (band === 'bandpass') filter.Q.value = 1.2;
    source.buffer = noiseBuffer;
    gain.gain.setValueAtTime(level, at);
    gain.gain.exponentialRampToValueAtTime(.0001, at + length);
    source.connect(filter); filter.connect(gain); gain.connect(sfxBus);
    watch(source, gain, sfxBus, filter);
    source.start(at, Math.random() * (1 - length), length + .02);
  }
  // Schedules a bar or two ahead so the loop never stutters.
  function schedule() {
    if (!track || !musicVolume || !context || context.state !== 'running') return;
    const def = TRACKS[track];
    const beat = 60 / def.bpm;
    while (nextBar < context.currentTime + 1.2) {
      const chord = def.chords[bar % def.chords.length];
      const at = Math.max(nextBar, context.currentTime + .05);
      tone(musicBus, hz(def.root - 12 + chord[0]), at, beat * 3.6, def.pad * 1.6, 'sine', .05);
      for (const step of chord) tone(musicBus, hz(def.root + step), at, beat * 3.8, def.pad, def.wave === 'sawtooth' ? 'triangle' : 'sine', .25);
      def.arp.forEach((index, i) => {
        const step = chord[index % chord.length] + (index >= chord.length ? 12 : 0);
        tone(musicBus, hz(def.root + 12 + step), at + i * beat * 4 / def.arp.length, beat * .7, def.lead, def.wave, .01);
      });
      nextBar = at + beat * 4;
      bar += 1;
    }
  }
  // A plane's air under its music: rain hiss, street hum or sea wind. One
  // looping filtered noise source on the music bus, faded in and out.
  let air = null;
  function stopAir() {
    if (!air) return;
    const { source, gain } = air;
    air = null;
    try {
      gain.gain.setTargetAtTime(.0001, context.currentTime, .3);
      source.stop(context.currentTime + 1.5);
    } catch { /* already stopped */ }
  }
  function startAir(def) {
    stopAir();
    if (!def) return;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noiseData();
    source.loop = true;
    filter.type = def.band;
    filter.frequency.value = def.cutoff;
    gain.gain.setValueAtTime(.0001, context.currentTime);
    gain.gain.setTargetAtTime(def.level, context.currentTime, .8);
    source.connect(filter); filter.connect(gain); gain.connect(musicBus);
    source.onended = () => { source.disconnect(); filter.disconnect(); gain.disconnect(); };
    source.start();
    air = { source, gain };
  }
  function startTrack(name) {
    if (track === name) return;
    silence(musicBus);
    track = name;
    bar = 0;
    clearInterval(timer);
    timer = 0;
    if (context) stopAir();
    if (!name || !enabled || !init()) return;
    nextBar = context.currentTime + .1;
    schedule();
    timer = setInterval(schedule, 400);
    startAir(TRACKS[name].air);
  }
  return {
    setEnabled(value) {
      if (enabled === (value === true)) return;
      enabled = value === true;
      if (enabled) { init(); const name = wanted; track = null; startTrack(name); }
      else {
        startTrack(null);
        silence(sfxBus);
        context?.suspend?.().catch(() => {});
      }
    },
    setVolume(value) {
      sfxVolume = Math.min(1, Math.max(0, Number(value) || 0));
      if (sfxBus) sfxBus.gain.value = sfxVolume;
    },
    setMusicVolume(value) {
      musicVolume = Math.min(1, Math.max(0, Number(value) || 0));
      if (musicBus) musicBus.gain.value = musicVolume;
      if (!musicVolume) silence(musicBus);
    },
    music(name) {
      wanted = TRACKS[name] ? name : null;
      if (enabled) startTrack(wanted);
    },
    get track() { return track; },
    unlock() { if (enabled) { init(); if (wanted && !timer) { const name = wanted; track = null; startTrack(name); } } },
    // options.pitch multiplies every note (1 = as written), for rising runs.
    play(key, options) {
      const cue = cues[key];
      if (!enabled || !sfxVolume || !cue || !init() || context.state !== 'running') return;
      // Don't stack the same cue (a busy fight plays many hits a second).
      const stamp = context.currentTime * 1000;
      if (stamp - (lastPlayed[key] ?? -1e9) < (cue.min ?? 30)) return;
      lastPlayed[key] = stamp;
      const at = context.currentTime + .02;
      const pitch = Math.min(4, Math.max(.25, Number(options?.pitch) || 1));
      const detune = (cue.vary ? 1 + (Math.random() * 2 - 1) * cue.vary : 1) * pitch;
      if (cue.noise) noise(at, cue.noise, cue.noiseLevel ?? .05, cue);
      cue.notes.forEach((freq, index) => tone(sfxBus, freq * detune, at + index * (cue.gap ?? .05), cue.len, cue.level, cue.wave, .015, cue.slide || 0));
      if (cue.thump) tone(sfxBus, cue.thump.from, at, cue.thump.len, cue.thump.level, 'sine', .005, cue.thump.to / cue.thump.from);
      if (cue.shimmer) {
        const tail = at + (cue.notes.length - 1) * (cue.gap ?? .05);
        cue.shimmer.forEach((freq, index) => tone(sfxBus, freq * pitch, tail + index * .045, .18, cue.level * .35, 'sine', .005));
      }
    },
  };
}

export const MUSIC_TRACKS = Object.keys(TRACKS);
// The tracks that carry a plane's air bed, for tests.
export const AIR_TRACKS = Object.keys(TRACKS).filter(name => TRACKS[name].air);
// The effect cues, for tests (every cue the game plays exists and stays short).
export const SOUND_CUES = cues;
