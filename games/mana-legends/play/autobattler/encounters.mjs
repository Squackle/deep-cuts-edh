import { bossMoveById } from './bosses.mjs';
import { BOSS_ROUND, buildOpponent } from './economy.mjs';
import { evolutionById } from './evolutions.mjs';
import { cardById } from './roster.mjs';
import { commanderById } from './commanders.mjs';

export const ROUND_TITLES = [
  'Opening battle', 'Bargain + Cache', 'Commander evolution', 'Optional elite + Artifact Cache',
  'Bargain', 'Optional elite + Cache + evolution', 'Rival showdown', 'Legendary boss',
];

const COUNTERS = {
  'edgar-markov': ['Drains your weakest creature to heal a wounded ally.', 'Shield fragile allies and use effects that trigger on deaths.'],
  atraxa: ['Strengthens her army and grows shields.', 'Focus attacks on one target before her shields grow.'],
  'niv-mizzet': ['Spells fuel a blast aimed at your back row.', 'Leave a sturdy creature alone in the back row.'],
  rafiq: ['His strongest ally gains lifelink and strikes twice.', 'Stun his champion or counter his spell.'],
  korvold: ['His army grows as allies fall. Fling stuns your strongest attacker.', 'Use several attackers so a single stun won’t stop you.'],
};

// Compute on demand when opening the roadmap. Use the same lineup and practice
// curve as the actual boss, including the relic that advances its first spell.
export function bossPreview(state) {
  const boss = buildOpponent(state.seed, BOSS_ROUND, state.mode, state.plane, state.lineup);
  const { id, name } = commanderById(boss.commander);
  const cards = boss.units.map(u => cardById(u.cardId));
  const splash = new Set(cards.flatMap(card => card.colors)).size >= 3;
  const evolved = boss.evolutions || [];
  // A few upgrades change targeting, so base-spell positioning can be wrong.
  const variants = {
    'ur-storm': ['Elemental Storm burns every ally, even at a distance.', 'Use team shields or healing to survive the first wave.'],
    'edgar-feast': ['Crimson Feast drains your two weakest creatures.', 'Shield both vulnerable allies or bring death triggers.'],
    'niv-overload': ['Overload blasts the back row and nearby allies.', 'Leave space around a sturdy rear defender.'],
    'rafiq-flurry': ['Flurry gives the strongest enemy repeated critical strikes and lifelink.', 'Stun the champion before the strikes connect.'],
  };
  const usual = id === 'the-ur-dragon'
    ? (splash
      ? ['Fire hits your strongest attacker and nearby allies.', 'Leave a gap around your strongest attacker.']
      : ['Fire targets your strongest attacker.', 'Give your strongest attacker shields or shroud.'])
    : COUNTERS[id];
  const [threat, counter] = variants[evolved.find(id => variants[id])] || usual;
  const opener = boss.relics?.includes('jeweled-lotus') ? 'Jeweled Lotus speeds up the first cast. ' : '';
  return {
    evolutions: evolved.map(evolutionById),
    commander: id, name, move: bossMoveById(boss.bossMove), threat: opener + threat, counter,
    lineup: cards.map((card, i) => card.name + ' ' + boss.units[i].star + '★').join(' · '),
  };
}
