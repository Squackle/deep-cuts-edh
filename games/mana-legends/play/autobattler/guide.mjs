// Advice shown on the commander screen and in the guide. Display only: nothing
// here is read by simulate(). Recommended creatures follow each commander's
// passive and spell as the rules in commanders.mjs define them.

export const COMMANDER_GUIDE = {
  'the-ur-dragon': {
    difficulty: 2,
    style: 'Flexible midrange',
    strengths: ['Every color bonus activates sooner', 'Dragon\'s Fire grows with each color you field', 'Works with almost any creature'],
    weaknesses: ['Few merges: spreading colors means fewer copies', 'Splash needs three colors and grouped enemies'],
    recommended: ['llanowar-elves', 'viashino-pyromancer', 'mulldrifter', 'thundermaw-hellkite'],
    team: ['adanto-vanguard', 'llanowar-elves', 'viashino-pyromancer', 'ice-fang-coatl', 'child-of-night'],
    tip: 'Field one creature of each color early, then upgrade the best ones.',
  },
  'edgar-markov': {
    difficulty: 1,
    style: 'Wide lifelink swarm',
    strengths: ['Free Vampire tokens every fight', 'Lifelink keeps a wide board alive', 'A finishing drain powers up your Vampires'],
    weaknesses: ['Area damage punishes many small creatures', 'Needs Vampires to make the most tokens'],
    recommended: ['child-of-night', 'vampire-nighthawk', 'bloodbraid-elf', 'gray-merchant-of-asphodel'],
    team: ['child-of-night', 'vampire-nighthawk', 'adanto-vanguard', 'typhoid-rats', 'goblin-guide'],
    tip: 'Every Vampire you field adds a token, up to three.',
  },
  atraxa: {
    difficulty: 2,
    style: 'Keyword value',
    strengths: ['+32% attack on creatures with keywords', 'Proliferate grows every shield', 'Strong late game'],
    weaknesses: ['Shield breakers like Qasali Pridemage', 'Slow start without keyword creatures'],
    recommended: ['serra-angel', 'vampire-nighthawk', 'typhoid-rats', 'healers-hawk'],
    team: ['serra-angel', 'healers-hawk', 'typhoid-rats', 'vampire-nighthawk', 'ice-fang-coatl'],
    tip: 'Vigilance gives a shield, and Proliferate grows it.',
  },
  'niv-mizzet': {
    difficulty: 3,
    style: 'Ability engine',
    strengths: ['Every ability your creatures use deals extra damage', 'Abilities recharge 35% faster', 'Sparks charge a bigger back-row blast'],
    weaknesses: ['Plain fighters add nothing to the engine', 'Fragile casters need a front line'],
    recommended: ['siren-stormtamer', 'viashino-pyromancer', 'aether-adept', 'mulldrifter'],
    team: ['adanto-vanguard', 'viashino-pyromancer', 'aether-adept', 'siren-stormtamer', 'mulldrifter'],
    tip: 'Count your casters: each one triggers Niv-Mizzet.',
  },
  rafiq: {
    difficulty: 2,
    style: 'Go tall',
    strengths: ['Up to +48% life and attack with open space', 'Unflinching Courage turns one creature into a threat', 'Rewards merging stars'],
    weaknesses: ['Few creatures means one removal hurts', 'Swarm boards can surround you'],
    recommended: ['centaur-courser', 'rumbling-baloth', 'serra-angel', 'baneslayer-angel'],
    team: ['rumbling-baloth', 'centaur-courser', 'serra-angel'],
    tip: 'Leave space open under your creature limit and merge copies instead.',
  },
  korvold: {
    difficulty: 3,
    style: 'Sacrifice for value',
    strengths: ['Each death makes your other creatures stronger', 'Pays mana for creatures that died', 'Fling turns a small creature into a big hit'],
    weaknesses: ['Needs cheap creatures that die first', 'Weak if your board is all big creatures'],
    recommended: ['goblin-guide', 'typhoid-rats', 'mayhem-devil', 'thragtusk'],
    team: ['goblin-guide', 'typhoid-rats', 'mayhem-devil', 'llanowar-elves', 'bloodbraid-elf'],
    tip: 'Put cheap creatures in front: they fall first and fuel the rest.',
  },
};

export const DIFFICULTY = ['', 'Easy', 'Medium', 'Hard'];

// How to play: six steps, each a picture (art.mjs) and one short line.
export const HOW_TO = [
  { art: 'recruit', title: 'Recruit', text: 'Tap a shop card to buy it with mana.' },
  { art: 'place', title: 'Place', text: 'Drag it onto a glowing tile. The front row fights first.' },
  { art: 'merge', title: 'Merge', text: 'Three copies become one stronger 2★. Three 2★ make a 3★.' },
  { art: 'fight', title: 'Fight', text: 'Your team fights on its own. Your commander casts its spell.' },
  { art: 'artifacts', title: 'Artifacts', text: 'After fights 2, 4 and 6, pick a free artifact.' },
  { art: 'win', title: 'Win', text: 'Win 8 fights. Round 8 is the boss.' },
];
// Roles in a few words.
export const ROLE_SHORT = {
  tank: 'Holds the front', fighter: 'Brawls up close', assassin: 'Hunts one target', flier: 'Hits the back row',
  mage: 'Strikes from range', shooter: 'Picks off from afar', support: 'Boosts allies', healer: 'Restores life', disruptor: 'Stops enemies',
};
// Each bond effect as an icon and a few words (the full sentence stays in bonds.mjs).
export const EFFECT_LOOK = {
  ward: { icon: '🛡', short: n => '+' + n + ' shield' },
  delay: { icon: '⏳', short: n => 'Stun top foe ' + n },
  drain: { icon: '🩸', short: n => n + '% lifesteal' },
  haste: { icon: '⚡', short: n => 'Faster by ' + n },
  grow: { icon: '❤', short: n => '+' + n + '% life' },
  power: { icon: '⚔', short: n => '+' + n + '% attack' },
  execute: { icon: '☠', short: n => 'Finish below ' + n + '%' },
  frost: { icon: '❄', short: n => 'First hit stuns ' + n },
  rally: { icon: '⬆', short: n => '+' + n + ' attack per fallen ally' },
  mend: { icon: '✚', short: n => 'Heal ' + n + ' per fallen ally' },
  echo: { icon: '✦', short: n => '3 bolts of ' + n },
  thorn: { icon: '✴', short: n => 'First hit +' + n },
  study: { icon: '⟳', short: n => n + '% faster abilities' },
  shelter: { icon: '⛨', short: n => 'Front row +' + n + ' shield' },
  hunt: { icon: '🎯', short: n => '+' + n + ' attack after first hit' },
};
// What each color's tiers give, in a word or two.
export const COLOR_SHORT = { W: 'Shields', U: 'Faster abilities', B: 'Lifesteal', R: 'Attack speed', G: 'More life' };
