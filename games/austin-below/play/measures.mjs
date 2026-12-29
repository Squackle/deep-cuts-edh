import { bookValue } from './city.mjs';
import { worth } from './sandbox.mjs';
import { floorsOf } from './units.mjs';

// What milestones and awards read. Each takes the game state and returns a number.
const towers = state => Object.entries(state.holdings).filter(([, property]) => property.footprint);

export const MEASURES = {
  towers: state => towers(state).length,
  stars: state => towers(state).reduce((best, [, property]) => Math.max(best, property.operations.stars), 0),
  // Equity gained at book value: cash less loans, plus land and towers at what they cost, less what
  // you started with.
  net: state => Math.round(state.cash - state.debt + bookValue(state) - (state.mode?.equity ?? 0)),
  // Net worth gained since the game began: cash plus what the towers are worth, less loans.
  gain: state => worth(state) - (state.mode?.startWorth ?? 0),
  trips: state => state.trips,
  lines: state => state.lines.length,
  // Floors' worth of leased units, so two half-floor shops make one floor.
  leased: state => Math.floor(towers(state).reduce((sum, [, property]) => sum + floorsOf(property, item => item.tenant), 0) * 10 + 1e-6) / 10,
};
