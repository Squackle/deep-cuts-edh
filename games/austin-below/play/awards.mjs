import { MEASURES } from './measures.mjs';

// Awards are kept per browser across every game and city.
export const AWARDS = [
  { id: 'first-lease', name: 'First tenant', icon: 'key', check: state => MEASURES.leased(state) >= 1 },
  { id: 'three-stars', name: '3★ tower', icon: 'star', check: state => MEASURES.stars(state) >= 3 },
  { id: 'five-stars', name: '5★ tower', icon: 'gem', check: state => MEASURES.stars(state) >= 5 },
  { id: 'supertall', name: 'Supertall', icon: 'supertall', check: state => Object.values(state.holdings).some(property => property.footprint === 'supertall') },
  { id: 'portfolio', name: '5 towers', icon: 'tower', check: state => MEASURES.towers(state) >= 5 },
  { id: 'metro', name: 'First metro line', icon: 'rail', check: state => state.lines.length >= 1 },
  { id: 'riders', name: '1,000 metro trips', icon: 'people', check: state => state.trips >= 1000 },
  { id: 'debt-free', name: 'Debt free with 25 floors leased', icon: 'debt', check: state => state.debt <= 0 && MEASURES.leased(state) >= 25 },
  { id: 'rich', name: '$500M ahead', icon: 'cash', check: state => MEASURES.gain(state) >= 500000 },
  { id: 'buyout', name: 'Bought out a rival', icon: 'demolish', check: state => (state.boughtOut ?? 0) >= 1 },
  { id: 'decade', name: '10 years open', icon: 'calendar', check: state => !state.over && state.month >= 121 },
  { id: 'billion', name: '$1B ahead', icon: 'trophy', check: state => MEASURES.gain(state) >= 1e6 },
];

export function newAwards(state, earned) {
  const fresh = AWARDS.filter(award => !earned.includes(award.id) && award.check(state));
  return fresh;
}
