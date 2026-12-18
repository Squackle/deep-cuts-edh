// Commander presentation and shield wear for the arena (Mana Legends 2.15.0).
// Plain data and pure helpers, so tests can check them without WebGL.
// Playback only: nothing here reaches simulate(), the economy or a save.

// Each commander's entrance at the start of a fight and its flourish when its
// side wins. `style` picks the arena's effect recipe; `colors` paint it.
export const COMMANDER_FLOURISH = Object.freeze({
  // Five rings, one per color, climbing the dragon: multicolor power.
  'the-ur-dragon': Object.freeze({ style: 'prism', colors: ['#fff3c4', '#5cb8ff', '#b77cff', '#ff6a3a', '#7ee05a'] }),
  // Blood mist rising and drawn in: the vampire lord feeds.
  'edgar-markov': Object.freeze({ style: 'blood', colors: ['#c0203a', '#ff5a6e', '#3a0a18'] }),
  // A pale ward closes over her and feathers drift down.
  atraxa: Object.freeze({ style: 'ward', colors: ['#f4f6ff', '#cfe8ff', '#9fe0b0'] }),
  // Lightning from the sky, blue then red: spells that cascade.
  'niv-mizzet': Object.freeze({ style: 'storm', colors: ['#7fd4ff', '#ff6a3a', '#ffffff'] }),
  // A single gold beam: one champion.
  rafiq: Object.freeze({ style: 'champion', colors: ['#ffe08a', '#ffffff', '#7fd4ff'] }),
  // Treasure thrown up and a ring of fire: greed and destruction.
  korvold: Object.freeze({ style: 'hoard', colors: ['#ffd36a', '#ff6a2a', '#b77cff'] }),
});
const FALLBACK = Object.freeze({ style: 'champion', colors: ['#ffd98a', '#ffffff', '#c8b6ff'] });

export function flourishFor(commanderId) {
  return COMMANDER_FLOURISH[commanderId] || FALLBACK;
}

// When each side's commander enters, in seconds after the fight starts
// playing. Yours first, then the rival. Faster speeds shorten the gap.
export function entranceTimes(speed = 1) {
  const pace = Math.sqrt(Math.max(1, Number(speed) || 1));
  return { A: .12 / pace, B: .5 / pace };
}

// A shield wears in three stages as it soaks damage: whole, cracked, about to
// break. `peak` is the most it held since it went up.
export function shieldStage(value, peak) {
  if (!(value > 0)) return 0;
  const share = value / Math.max(value, peak || value);
  return share > .66 ? 1 : share > .33 ? 2 : 3;
}

// A creature that comes back (not a token) climbs out of the ground.
export function riseOffset(age, motion = true, span = .6) {
  if (!motion || age >= span) return 0;
  if (age <= 0) return -.9;
  const p = age / span, e = p * p * (3 - 2 * p);
  return -.9 * (1 - e);
}

// Before a melee lunge the figure draws back a little, then drives in.
export function lungeOffset(attack) {
  const pulse = (t, a, b) => t <= a || t >= b ? 0 : Math.sin((t - a) / (b - a) * Math.PI);
  return pulse(attack, .35, .75) * .38 - pulse(attack, .04, .36) * .07;
}
