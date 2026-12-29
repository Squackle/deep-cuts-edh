import { MEASURES } from './measures.mjs';

// Long goals for a sandbox that never ends: a ladder on each track. Rungs reached stay in the save
// (state.milestones: rungs reached per track), even if the number later falls back.
export const MILESTONES = [
  { id: 'gain', icon: 'cash', name: 'Net worth gained', money: true, steps: [50000, 100000, 250000, 500000, 1e6, 2.5e6, 5e6] },
  { id: 'towers', icon: 'tower', name: 'Towers', steps: [1, 3, 5, 10, 20] },
  { id: 'stars', icon: 'star', name: 'Best tower', steps: [2, 3, 4, 5] },
  { id: 'trips', icon: 'people', name: 'Metro trips', steps: [1000, 10000, 50000, 250000] },
  { id: 'lines', icon: 'rail', name: 'Metro lines', steps: [1, 3, 6] },
];

// Short numbers for the goal bar: 950, 4.2k, $42M, $1.5B. Money is in $k.
export function short(value, money = false) {
  const n = money ? value * 1000 : value;
  const size = Math.abs(n);
  const [scale, unit] = size >= 1e9 ? [1e9, 'B'] : size >= 1e6 ? [1e6, 'M'] : size >= 1e3 ? [1e3, 'k'] : [1, ''];
  const amount = size / scale;
  const text = (amount < 10 && scale > 1 ? Math.floor(amount * 10) / 10 : Math.floor(amount)) + unit;
  return `${n < 0 ? '−' : ''}${money ? '$' : ''}${text}`;
}

// The next rung on every track not yet climbed: { track, value, target }.
export function nextMilestones(state) {
  const reached = state.milestones ?? {};
  return MILESTONES.filter(track => (reached[track.id] ?? 0) < track.steps.length)
    .map(track => ({ track, value: MEASURES[track.id](state), target: track.steps[reached[track.id] ?? 0] }));
}

// Records every rung now reached and returns the new ones.
export function checkMilestones(state) {
  state.milestones ??= {};
  const fresh = [];
  for (const track of MILESTONES) {
    const value = MEASURES[track.id](state);
    let rung = state.milestones[track.id] ?? 0;
    while (rung < track.steps.length && value >= track.steps[rung]) fresh.push({ track, target: track.steps[rung++] });
    state.milestones[track.id] = rung;
  }
  return fresh;
}
