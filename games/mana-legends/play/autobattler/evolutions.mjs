// Commander evolutions (2.13). After fights 3 and 6 a run's commander evolves:
// the player picks one of two upgrades, each a different way to play that
// commander, and keeps it for the rest of the run. AI rivals evolve on the same
// schedule. Pure data and helpers: simulate() reads the effects, so changing a
// number is a rules change.

import { mixSeed, mulberry32 } from './rng.mjs';

// The fights after which an evolution is offered. The pick opens as the next
// round starts (rounds 4 and 7), like the Artifact Cache.
export const EVOLUTION_ROUNDS = [3, 6];

// Each commander: two choices after fight 3 (tier 1) and two after fight 6 (tier 2).
// `effect` names what simulate() does; the numbers ride with it.
export const EVOLUTIONS = {
  'the-ur-dragon': [
    [
      { id: 'ur-rising', icon: '🔥', name: 'Rising Fire', effect: { kind: 'fire_grows', amount: 50, haste: 8 },
        text: "Dragon's Fire comes 8 beats sooner, and each one in a fight burns hotter: the first by 50%, the next by 100%, and so on." },
      { id: 'ur-brood', icon: '🐉', name: 'Brood of Colors', effect: { kind: 'whelps', perColor: 0.5, max: 2 },
        text: 'Start each fight with a Dragon whelp when you field three or four colors, and two with all five. Whelps are two-star from round 6.' },
    ],
    [
      { id: 'ur-storm', icon: '🌪', name: 'Elemental Storm', effect: { kind: 'fire_storm', amount: 80 },
        text: "Dragon's Fire also burns every other enemy for 80% of its damage." },
      { id: 'ur-scales', icon: '◈', name: 'Prismatic Scales', effect: { kind: 'color_shields', perColor: 4 },
        text: 'Your creatures start with a shield: 4 per color you field, times the round.' },
    ],
  ],
  'edgar-markov': [
    [
      { id: 'edgar-bloodline', icon: '🦇', name: 'Bloodline', effect: { kind: 'vampire_rebirth', max: 2 },
        text: 'When one of your Vampires dies, a Vampire token rises in its place, up to two a fight.' },
      { id: 'edgar-feast', icon: '🍷', name: 'Crimson Feast', effect: { kind: 'thirst_twice', amount: 50 },
        text: "Sorin's Thirst hits 50% harder and also drains the second-weakest enemy." },
    ],
    [
      { id: 'edgar-court', icon: '👑', name: 'Eternal Court', effect: { kind: 'token_court', amount: 50 },
        text: 'Your Vampire tokens fly and have 50% more attack and life.' },
      { id: 'edgar-hunger', icon: '🩸', name: 'Endless Hunger', effect: { kind: 'overheal_drain', max: 10 },
        text: 'Life your creatures gain past full drains the weakest enemy for that much, up to ten times a fight.' },
    ],
  ],
  atraxa: [
    [
      { id: 'atraxa-ward', icon: '⛨', name: 'Phyrexian Ward', effect: { kind: 'ward_spread', amount: 3, max: 8 },
        text: 'When an ally’s shield breaks, every other shielded ally’s shield grows by 3 per round, up to eight times a fight.' },
      { id: 'atraxa-virtue', icon: '✧', name: 'Four Virtues', effect: { kind: 'virtue_shields', amount: 6 },
        text: 'Creatures with flying, vigilance, deathtouch or lifelink start with a shield of 6 per round.' },
    ],
    [
      { id: 'atraxa-growth', icon: '🌿', name: 'Compleat Growth', effect: { kind: 'gambit_life', amount: 5 },
        text: "Tezzeret's Gambit also gives each ally five times its attack boost as life." },
      { id: 'atraxa-legacy', icon: '✶', name: 'Praetor’s Legacy', effect: { kind: 'death_proliferate', amount: 1, max: 4 },
        text: 'When an ally dies, the others gain 1 attack per round and their shields grow by as much, up to four times a fight.' },
    ],
  ],
  'niv-mizzet': [
    [
      { id: 'niv-chain', icon: '⚡', name: 'Chain Lightning', effect: { kind: 'spark_chain', amount: 80 },
        text: 'Each Spark arcs on to a second enemy for 80% of its damage.' },
      { id: 'niv-overload', icon: '💥', name: 'Overload', effect: { kind: 'outburst_overload', cap: 6, splash: 50 },
        text: "Ral's Outburst counts up to six Sparks and splashes foes next to its target for half its damage." },
    ],
    [
      { id: 'niv-flow', icon: '🌀', name: 'Mind Flow', effect: { kind: 'spark_empower', amount: 1 },
        text: 'Each Spark gives the creature that set it off +1 attack per round.' },
      { id: 'niv-crescendo', icon: '🎇', name: 'Crescendo', effect: { kind: 'spark_crescendo', amount: 4, cap: 60 },
        text: 'Each Spark in a fight deals 4 more damage than the last, up to 60 more.' },
    ],
  ],
  rafiq: [
    [
      { id: 'rafiq-avenger', icon: '⚔', name: 'Avenger', effect: { kind: 'champion_avenges', amount: 2 },
        text: 'Your strongest creature is your champion. Each time another ally dies, it gets +2 attack per round.' },
      { id: 'rafiq-armory', icon: '🛡', name: 'Armory', effect: { kind: 'gear_mastery', amount: 100 },
        text: 'Equipment gives your creatures twice as much.' },
    ],
    [
      { id: 'rafiq-flurry', icon: '✸', name: 'Flurry', effect: { kind: 'courage_flurry', strikes: 2 },
        text: "Unflinching Courage's strikes are critical and it grants two more of them." },
      { id: 'rafiq-undying', icon: '↺', name: 'Undying Knight', effect: { kind: 'champion_undying', life: 50 },
        text: 'The first time your champion would die each fight, it survives with half its life.' },
    ],
  ],
  korvold: [
    [
      { id: 'korvold-altar', icon: '⚱', name: 'Sacrificial Altar', effect: { kind: 'altar', every: 6, at: 3, max: 3, hurl: 4 },
        text: 'Every 6 beats, with 3 or more allies, your lowest-life creature is sacrificed if it is below half life: it hits the strongest enemy for four times its attack and leaves a Treasure, up to three a fight.' },
      { id: 'korvold-hoard', icon: '◆', name: 'Dragon’s Hoard', effect: { kind: 'hoard', amount: 4 },
        text: 'Each Treasure your creatures make gives your creatures +4 attack per round.' },
    ],
    [
      { id: 'korvold-fling', icon: '☄', name: 'Gleeful Fling', effect: { kind: 'fling_more', at: 2, hurl: 4, haste: 14 },
        text: 'Fling comes 14 beats sooner and hurls an ally with 2 or more allies left, for four times its attack.' },
      { id: 'korvold-gorge', icon: '🍖', name: 'Gorge', effect: { kind: 'gorge', amount: 6, atk: 1 },
        text: 'Each time an ally dies, your strongest creature gains 6 life and 1 attack per round, raising its maximum life.' },
    ],
  ],
};

const byId = new Map(Object.entries(EVOLUTIONS).flatMap(([commander, tiers]) =>
  tiers.flatMap((options, tier) => options.map(option => [option.id, { ...option, commander, tier: tier + 1 }]))));

export function evolutionById(id) {
  return byId.get(id) || null;
}

// The two choices a commander offers at a tier (1 or 2).
export function evolutionOffer(commanderId, tier) {
  return (EVOLUTIONS[commanderId]?.[tier - 1] || []).map(option => option.id);
}

// How many evolutions a board may carry in a given round (one from round 4, two from round 7).
export function evolutionsAllowed(round) {
  const safe = Number.isInteger(round) && round > 0 ? round : 1;
  return EVOLUTION_ROUNDS.filter(after => safe > after).length;
}

// Keeps only evolutions that fit: this commander's, at most one per tier, in
// tier order, and no more than the round allows. Anything else is dropped, so a
// recorded or saved board can't carry an upgrade it couldn't have earned.
export function validEvolutions(commanderId, ids, round) {
  if (!Array.isArray(ids) || !EVOLUTIONS[commanderId]) return [];
  const allowed = evolutionsAllowed(round);
  const kept = [];
  for (let tier = 1; tier <= allowed; tier++) {
    const id = ids[tier - 1];
    if (evolutionOffer(commanderId, tier).includes(id)) kept.push(id);
    else break;
  }
  return kept;
}

// The evolution an AI rival takes at each tier, drawn from its own seed.
export function rivalEvolutions(seed, round, commanderId) {
  const picks = [];
  for (let tier = 1; tier <= evolutionsAllowed(round); tier++) {
    const offer = evolutionOffer(commanderId, tier);
    if (!offer.length) break;
    const rng = mulberry32(mixSeed(seed, 900000 + tier * 10 + EVOLUTION_ROUNDS[tier - 1]));
    picks.push(offer[Math.floor(rng() * offer.length)]);
  }
  return picks;
}

// The effects a board carries, keyed by kind, for simulate().
export function evolutionEffects(board) {
  const effects = {};
  for (const id of validEvolutions(board?.commander, board?.evolutions, board?.round)) {
    const option = evolutionById(id);
    effects[option.effect.kind] = { ...option.effect, id, name: option.name };
  }
  return effects;
}
