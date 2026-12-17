// Prototype (2.13, switched off): commander spell timing. A player could set
// their commander to cast early (sooner, but less often) or late (later, but
// harder). The spell still casts by itself, so fights stay automatic, and the
// choice rides on the board so a replay is the same fight.
//
// It stays off until it is shown to be fair in asynchronous play: a recorded
// board can't react to the board it meets, so a timing that counters common
// boards could become a free edge. While SPELL_TIMING_LIVE is false, simulate()
// ignores a board's timing unless a caller asks for it ({ spellTiming: true }),
// and neither saved runs nor online boards carry it.

export const SPELL_TIMING_LIVE = false;

export const SPELL_TIMINGS = {
  auto: { name: 'Automatic', first: 0, every: 0, power: 1, text: 'Casts on its usual beat.' },
  early: { name: 'Early', first: -8, every: 4, power: 1, text: 'First spell 8 beats sooner; each later spell 4 beats later.' },
  late: { name: 'Late', first: 8, every: 0, power: 1.2, text: 'First spell 8 beats later; every spell 20% stronger.' },
};

// The timing a board fights with: only when switched on, and only a known one.
export function timingOf(board, options = {}) {
  if (!(SPELL_TIMING_LIVE || options.spellTiming === true)) return SPELL_TIMINGS.auto;
  return SPELL_TIMINGS[board?.timing] || SPELL_TIMINGS.auto;
}
