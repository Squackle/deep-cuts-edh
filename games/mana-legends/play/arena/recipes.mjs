// Character designs for the battlefield figurines.
// Each creature in the roster has its own recipe, written from what the card's
// illustration and type line show (anatomy, outfit, weapon, palette). Cards without
// a recipe get a sensible figure from their creature types, so a new card never
// renders as a blank. Pure module: no DOM or WebGL, safe to test in Node.

// Body plans the model builder knows.
export const PLANS = ['biped', 'quad', 'drake', 'serpent', 'bird', 'thopter', 'fish', 'jelly', 'centaur', 'rider', 'sphinx', 'praetor'];

// Attack presentations. Each one has its own animation and effect in the arena.
export const ATTACKS = ['swing', 'thrust', 'chop', 'stab', 'claw', 'cast', 'bite', 'gore', 'slam', 'breath', 'sting', 'peck'];

const MAGIC = { W: 'holy', U: 'arcane', B: 'shadow', R: 'fire', G: 'nature', C: 'arcane' };

// Colors are [skin, main cloth, second cloth, metal/trim, glow].
const R = {
  'healers-hawk': {
    plan: 'bird', size: .86, flying: true, attack: 'peck', gait: 'glide', projectile: null,
    colors: { main: '#8a5a34', second: '#e8dcc0', trim: '#c89a4a', glow: '#7fd8ff', eye: '#2a2030' },
    crest: true, aura: 'holy',
  },
  'siren-stormtamer': {
    plan: 'biped', size: .9, flying: true, attack: 'cast', gait: 'glide', projectile: 'frost',
    build: 'slim', head: 'human', hair: 'long', hairColor: '#1e2026', eyes: 'kind', outfit: 'leather',
    colors: { skin: '#6a6c78', main: '#2a2c36', second: '#1a1c22', trim: '#8a8c96', glow: '#9ff0ff' },
    wings: 'feather', wingColor: '#2a2a32', weapon: 'staff', staffTop: 'storm', lower: 'legs',
  },
  'typhoid-rats': {
    plan: 'quad', size: .62, attack: 'bite', gait: 'scurry', species: 'rat',
    colors: { skin: '#5e5a3e', main: '#5e5a3e', second: '#8a7a5a', trim: '#d8c9b6', glow: '#b7f06a', eye: '#ff4a3a' },
    fumes: true,
  },
  'goblin-guide': {
    // Art: pale reptilian goblin with a red bony crest and a beak, a pack of scrolls, a map and a pickaxe.
    plan: 'biped', size: .74, attack: 'chop', gait: 'quick', build: 'goblin', head: 'goblin', ears: 'goblin', eyes: 'sly', grin: true,
    hair: 'none', outfit: 'leather', colors: { skin: '#b8ae9a', main: '#6c5d72', second: '#5a4a3e', trim: '#d84a22', glow: '#ffb35c' },
    weapon: 'none', offhand: 'none',
  },
  'llanowar-elves': {
    offhand: 'none',
    plan: 'biped', size: .84, attack: 'cast', gait: 'quick', projectile: 'nature', build: 'slim', head: 'elf', ears: 'elf', eyes: 'kind',
    hair: 'long', hairColor: '#6b4424', helm: 'none', outfit: 'leather',
    colors: { skin: '#d8a878', main: '#6a4a2a', second: '#4a3420', trim: '#a8c46a', glow: '#c9f27a' },
    weapon: 'sabre', staffTop: 'leaf',
  },
  'adanto-vanguard': {
    plan: 'biped', size: .88, attack: 'swing', gait: 'march', build: 'normal', head: 'vampire', eyes: 'fierce', hair: 'short', hairColor: '#e6e0d6',
    helm: 'wingedhelm', outfit: 'plate', cape: '#2a2420',
    colors: { skin: '#e4dbe0', main: '#c8a040', second: '#2a2420', trim: '#e8c860', glow: '#ff6a7a' },
    weapon: 'sabre', offhand: 'shield', shield: 'round',
  },
  'child-of-night': {
    helm: 'hood',
    plan: 'biped', size: .74, attack: 'claw', gait: 'prowl', build: 'child', head: 'vampire', eyes: 'glow', fangs: true,
    hair: 'long', hairColor: '#1e1a24', outfit: 'tunic', cape: '#2a1620',
    colors: { skin: '#e6dde6', main: '#3a3a42', second: '#24242a', trim: '#8a7a96', glow: '#e8e8f0' },
    weapon: 'claws', offhand: 'claws',
  },
  'viashino-pyromancer': {
    plan: 'biped', size: .86, attack: 'cast', gait: 'quick', projectile: 'fire', build: 'slim', head: 'lizard', eyes: 'sly',
    hair: 'none', outfit: 'robe', tail: 'lizard', horns: 'nubs',
    colors: { skin: '#d8783a', main: '#b8542a', second: '#6a2a1a', trim: '#e0a24a', glow: '#ffb03a' },
    weapon: 'flame', offhand: 'flame',
  },
  'runeclaw-bear': {
    plan: 'quad', size: .92, attack: 'claw', gait: 'stomp', species: 'bear',
    colors: { skin: '#8a5a34', main: '#8a5a34', second: '#c8a07a', trim: '#3a2a1e', glow: '#7fe0ff', eye: '#1a1210' },
    runes: true,
  },
  'qasali-pridemage': {
    cape: '#3a2a22',
    plan: 'biped', size: .9, attack: 'cast', gait: 'prowl', projectile: 'holy', build: 'normal', head: 'cat', ears: 'cat', eyes: 'kind',
    hair: 'mane', hairColor: '#ece6da', outfit: 'robe',
    colors: { skin: '#6a5a4a', main: '#ece6da', second: '#3a2a22', trim: '#c8a040', glow: '#fff0a8' },
    weapon: 'staff', staffTop: 'sun', tail: 'cat',
  },
  'ice-fang-coatl': {
    // Art: a lavender feathered serpent coiled in flight, big pale wings, a fanged open mouth, a gold belly.
    plan: 'serpent', model: 'coatl', size: .8, flying: true, attack: 'bite', gait: 'glide', projectile: null,
    colors: { skin: '#8a92d8', main: '#8a92d8', second: '#e8eaf6', trim: '#5a5aa0', glow: '#b8f4ff', eye: '#16202a' },
    wings: 'feather', wingColor: '#eef0fa',
  },
  'phantom-warrior': {
    // Art (this printing): an unarmored man in a grey shirt phasing through a wall in blue swirls.
    plan: 'biped', size: .9, attack: 'claw', gait: 'glide', build: 'normal', head: 'human', eyes: 'fierce', ghost: true,
    hair: 'short', hairColor: '#2a2420', outfit: 'tunic', lower: 'wisp',
    colors: { skin: '#d8c0a8', main: '#7a8a8e', second: '#4a5a60', trim: '#bff0f4', glow: '#7ff0ff' },
    weapon: 'none', offhand: 'none',
  },
  'banisher-priest': {
    plan: 'biped', size: .86, attack: 'cast', gait: 'march', projectile: 'holy', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'short', hairColor: '#e8dcc0', helm: 'none', outfit: 'plate',
    colors: { skin: '#e8bf98', main: '#c8ccd4', second: '#8a8e98', trim: '#d8b45a', glow: '#fff1b0' },
    weapon: 'none', offhand: 'lighthand',
  },
  'aether-adept': {
    plan: 'biped', size: .86, attack: 'cast', gait: 'march', projectile: 'arcane', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'long', hairColor: '#2a1c18', beard: 'none', outfit: 'robe',
    colors: { skin: '#e8c4a8', main: '#e8e4ee', second: '#6a3a8a', trim: '#b89ad8', glow: '#7ff0ff' },
    weapon: 'aether', offhand: 'aether',
  },
  'vampire-nighthawk': {
    plan: 'biped', size: .88, flying: true, attack: 'cast', gait: 'glide', projectile: 'shadow', build: 'slim', head: 'vampire', eyes: 'glow', fangs: true,
    hair: 'slick', hairColor: '#1a1820', outfit: 'leather',
    colors: { skin: '#dcd2dc', main: '#2a2c32', second: '#1a1a20', trim: '#6a6c74', glow: '#ff5a7a' },
    wings: 'bat', wingColor: '#2a2a30', weapon: 'dagger', offhand: 'dagger',
  },
  'guttersnipe': {
    plan: 'biped', size: .76, attack: 'cast', gait: 'quick', projectile: 'fire', build: 'goblin', head: 'goblin', ears: 'goblin', eyes: 'fierce', grin: true,
    hair: 'none', hairColor: '#e06a2a', outfit: 'rags',
    colors: { skin: '#a89a5a', main: '#7a7068', second: '#4a3a2a', trim: '#b88a4a', glow: '#ff8a2a' },
    weapon: 'flame', offhand: 'flame',
  },
  'centaur-courser': {
    plan: 'centaur', size: 1.0, attack: 'thrust', gait: 'gallop', head: 'human', eyes: 'fierce', hair: 'long', hairColor: '#2a1c14', beard: 'none',
    colors: { skin: '#c8905e', main: '#6a4a2a', second: '#8a5a34', trim: '#a8c46a', glow: '#c9f27a', coat: '#7a4a2a' },
    weapon: 'spear', offhand: 'none',
  },
  'mayhem-devil': {
    // Art: a red spiny devil in a stitched burlap sack mask with green eyes, dark horns, a long tail, fireballs, no wings.
    plan: 'biped', size: .8, attack: 'claw', gait: 'quick', build: 'imp', head: 'human', ears: 'none', eyes: 'glow',
    hair: 'none', outfit: 'none', tail: 'devil',
    colors: { skin: '#b8342a', main: '#6a1e18', second: '#2a1414', trim: '#e0a24a', glow: '#ffd23a' },
    weapon: 'flame', offhand: 'flame',
  },
  'reflector-mage': {
    plan: 'biped', size: .88, attack: 'cast', gait: 'march', projectile: 'arcane', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'none', hairColor: '#d9d4c8', helm: 'none', outfit: 'leather',
    colors: { skin: '#8a5a3a', main: '#3a3430', second: '#5a4a3a', trim: '#c8a060', glow: '#fff0c0' },
    weapon: 'staff', staffTop: 'crystal', offhand: 'mirror',
  },
  'hellrider': {
    plan: 'rider', size: 1.02, attack: 'thrust', gait: 'gallop', head: 'devil', eyes: 'glow', grin: true, horns: 'devil',
    colors: { skin: '#b8352a', main: '#3a1c1c', second: '#2a1414', trim: '#d08a3a', glow: '#ffb03a', coat: '#4a2622', mane: '#ff7a2a' },
    weapon: 'lance', mount: 'flamehorse',
  },
  'rumbling-baloth': {
    plan: 'quad', size: 1.12, attack: 'gore', gait: 'stomp', species: 'baloth',
    colors: { skin: '#4a78b8', main: '#4a78b8', second: '#a8b8c8', trim: '#2a2a40', glow: '#c9f27a', eye: '#f2d24a' },
    moss: false,
  },
  'bloodbraid-elf': {
    plan: 'biped', size: .9, attack: 'chop', gait: 'quick', build: 'normal', head: 'elf', ears: 'elf', eyes: 'fierce', warpaint: true,
    hair: 'messy', hairColor: '#2a2018', outfit: 'leather',
    colors: { skin: '#e2b086', main: '#4a3a2a', second: '#3f5a2a', trim: '#c9a35a', glow: '#ff7a3a' },
    weapon: 'axe', offhand: 'axe',
  },
  'sheoldred-the-apocalypse': {
    plan: 'praetor', size: 1.14, attack: 'sting', gait: 'skitter', head: 'praetor', eyes: 'glow',
    colors: { skin: '#4a3a3e', main: '#3a2a2e', second: '#5a2a2a', trim: '#c8302a', glow: '#ff5a3a' },
  },
  'serra-angel': {
    plan: 'biped', size: 1.02, flying: true, attack: 'swing', gait: 'glide', build: 'tall', head: 'human', eyes: 'calm',
    hair: 'long', hairColor: '#f0d89a', helm: 'none', outfit: 'plate', halo: true,
    colors: { skin: '#f0d2b4', main: '#e9edf2', second: '#3f6fa8', trim: '#d9b45a', glow: '#fff4cc' },
    wings: 'feather', wingColor: '#fbf7ec', weapon: 'sword', offhand: 'none',
  },
  'mulldrifter': {
    plan: 'fish', size: .92, flying: true, attack: 'bite', gait: 'glide',
    colors: { skin: '#b8d8e8', main: '#b8d8e8', second: '#eef6fa', trim: '#c8504a', glow: '#bff0ff', eye: '#141a28' },
  },
  'gray-merchant-of-asphodel': {
    // Art: a gaunt grey-blue man in a gold theatrical mask with a huge sack of coins on his back and a red sash.
    plan: 'biped', size: 1.0, attack: 'slam', gait: 'shamble', build: 'tall', head: 'human', eyes: 'glow',
    hair: 'none', outfit: 'robe', jewelry: true,
    colors: { skin: '#8a96a8', main: '#6a6a74', second: '#4a4a54', trim: '#a8302a', glow: '#ffd27a' },
    weapon: 'none', offhand: 'none',
  },
  'baneslayer-angel': {
    plan: 'biped', size: 1.08, flying: true, attack: 'swing', gait: 'glide', build: 'tall', head: 'human', eyes: 'fierce',
    hair: 'long', hairColor: '#e8c87a', helm: 'wingedhelm', outfit: 'plate', halo: false,
    colors: { skin: '#f0d2b4', main: '#f2e2b8', second: '#c9a35a', trim: '#f0c95a', glow: '#fff1b0' },
    wings: 'feather', wingColor: '#e8c870', weapon: 'greatsword', offhand: 'none',
  },
  'consecrated-sphinx': {
    // Art: a skeletal bone-white body, a dark horned metal mask with white eye slits and bronze bat wings.
    plan: 'sphinx', model: 'boneSphinx', size: 1.08, flying: true, attack: 'claw', gait: 'prowl',
    colors: { skin: '#3a3a42', main: '#3a3a42', second: '#e8e0d0', trim: '#c8a060', glow: '#f4fbff' },
    wingColor: '#b8783a',
  },
  'thundermaw-hellkite': {
    plan: 'drake', size: .7, flying: true, attack: 'breath', gait: 'glide', projectile: 'lightning',
    colors: { skin: '#2a2a2e', main: '#2a2a2e', second: '#1a1a1e', trim: '#5a5a60', glow: '#ff9a3a', belly: '#5a4a3a' },
    horns: 'swept', wingColor: '#2e2e34', spikes: true,
  },
  'thragtusk': {
    plan: 'quad', size: 1.16, attack: 'gore', gait: 'stomp', species: 'thragtusk',
    colors: { skin: '#7a3a2a', main: '#7a3a2a', second: '#9a6a5a', trim: '#efe6d0', glow: '#c88ad8', eye: '#f2a23a' },
    tusks: true, plates: true,
  },
  // ----- added in 2.7 -----
  // Walking Ballista: a little wooden construct with brass joints and aether
  // eyes, carrying the ballista it is named for. It shoots bolts from range.
  'walking-ballista': {
    plan: 'biped', size: .72, attack: 'thrust', gait: 'march', projectile: 'bolt', build: 'slim', head: 'helm', eyes: 'glow',
    helm: 'greathelm', outfit: 'plate',
    colors: { skin: '#a07a4e', main: '#9a6a34', second: '#4a3626', trim: '#c8944a', glow: '#5ab8ff' },
    weapon: 'crossbow', offhand: 'none',
  },
  'ornithopter': {
    // Art: a wide copper dome over blue machinery, ringed by canvas sails on long rods.
    plan: 'thopter', model: 'parasol', size: .72, flying: true, attack: 'thrust', gait: 'glide', projectile: null,
    colors: { main: '#cc8439', second: '#285368', trim: '#ffd674', glow: '#45f4ff' },
  },
  'stromkirk-noble': {
    plan: 'biped', size: .82, attack: 'stab', gait: 'prowl', build: 'tall', head: 'vampire', eyes: 'fierce', fangs: true,
    hair: 'slick', hairColor: '#2a1a1a', outfit: 'leather', cape: '#1a1418', collar: true,
    colors: { skin: '#e2d4d8', main: '#a01828', second: '#1a1418', trim: '#d8a840', glow: '#ff4d6d' },
    weapon: 'sabre', offhand: 'none',
  },
  'soul-warden': {
    plan: 'biped', size: .8, attack: 'cast', gait: 'march', projectile: 'holy', build: 'slim', head: 'human', eyes: 'kind',
    hair: 'long', hairColor: '#3a2418', helm: 'none', outfit: 'robe',
    colors: { skin: '#e8bf98', main: '#efe7cf', second: '#b89a5a', trim: '#d8b45a', glow: '#ffe08a' },
    weapon: 'staff', staffTop: 'sun', offhand: 'lighthand',
  },
  'young-pyromancer': {
    plan: 'biped', size: .8, attack: 'cast', gait: 'quick', projectile: 'fire', build: 'slim', head: 'human', eyes: 'fierce',
    model: 'pyromancer', hair: 'ponytail', hairColor: '#1a1210', outfit: 'tunic', cape: '#794026',
    colors: { skin: '#ffc38c', main: '#c71d34', second: '#841528', trim: '#ffb52c', glow: '#ffb03a', eye: '#ee7517' },
    weapon: 'none', offhand: 'flame',
  },
  'thalia-guardian-of-thraben': {
    plan: 'biped', size: .88, attack: 'thrust', gait: 'march', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'long', hairColor: '#ece8de', helm: 'none', outfit: 'plate', cape: '#1e1e24',
    colors: { skin: '#f0d2b4', main: '#3a3c44', second: '#1e1e24', trim: '#a8acb4', glow: '#fff4cc' },
    weapon: 'rapier', offhand: 'none',
  },
  'steel-overseer': {
    // Art: a tall dark-steel construct, a small one-eyed dome head between big pauldrons, a glowing chest disc and tool arms.
    plan: 'biped', size: .86, attack: 'slam', gait: 'march', build: 'tall', head: 'eye', eyes: 'glow',
    outfit: 'plate',
    colors: { skin: '#2e3238', main: '#4e555e', second: '#2a2e34', trim: '#8a929a', glow: '#ff8a2a' },
    weapon: 'none', offhand: 'none',
  },
  'bloodghast': {
    // Art: bronze armor with red trim, a tall pointed helm, a glowing blue skull face and a huge ghostly hand.
    plan: 'biped', size: .82, attack: 'claw', gait: 'glide', build: 'slim', head: 'zombie', eyes: 'glow', fangs: true, grin: true,
    hair: 'none', outfit: 'plate', lower: 'wisp',
    colors: { skin: '#8fd8ff', main: '#a8782e', second: '#6a2a22', trim: '#c8302a', glow: '#5ab8ff', eye: '#e8fbff' },
    weapon: 'claws', offhand: 'none',
  },
  'stoneforge-mystic': {
    plan: 'biped', size: .84, attack: 'swing', gait: 'march', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'short', hairColor: '#ece8e0', outfit: 'robe',
    colors: { skin: '#e8c8a8', main: '#6a3a24', second: '#3a2418', trim: '#c8743a', glow: '#ffa040' },
    weapon: 'sword', offhand: 'none',
  },
  'spellstutter-sprite': {
    plan: 'biped', size: .64, flying: true, attack: 'cast', gait: 'glide', projectile: 'arcane', build: 'child', head: 'elf', ears: 'elf', eyes: 'sly',
    hair: 'messy', hairColor: '#2a2a2a', outfit: 'leather', lower: 'legs',
    colors: { skin: '#a8c890', main: '#5a8a4a', second: '#3a5a2a', trim: '#c8a040', glow: '#ffd27a' },
    wings: 'four', wingColor: '#d89a3a', weapon: 'aether', offhand: 'none',
  },
  'sakura-tribe-elder': {
    plan: 'biped', size: .84, attack: 'cast', gait: 'march', projectile: 'nature', build: 'normal', head: 'lizard', eyes: 'calm',
    hair: 'none', outfit: 'robe', tail: 'lizard',
    colors: { skin: '#4a5a3a', main: '#5a4a32', second: '#3a2a1e', trim: '#8a7a4a', glow: '#c9f27a' },
    weapon: 'staff', staffTop: 'leaf', offhand: 'none',
  },
  'man-o-war': {
    plan: 'jelly', size: .88, attack: 'sting', gait: 'glide', projectile: 'frost',
    colors: { skin: '#7fb8e8', main: '#7fb8e8', second: '#d8ecf6', trim: '#4a7ab8', glow: '#bff0ff', eye: '#16202a' },
  },
  'kitchen-finks': {
    // Art: gangly dark-brown shaggy ouphes with big ears and long clawed arms, carrying a milk jug.
    plan: 'biped', size: .7, attack: 'claw', gait: 'prowl', build: 'ouphe', head: 'goblin', ears: 'none', eyes: 'kind', grin: true,
    hair: 'none', hairColor: '#4a3220', outfit: 'rags',
    colors: { skin: '#5a3e2c', main: '#3e2e22', second: '#2e2219', trim: '#8a6a4a', glow: '#c9f27a', eye: '#e8d070' },
    weapon: 'claws', offhand: 'none',
  },
  'eternal-witness': {
    plan: 'biped', size: .84, attack: 'cast', gait: 'march', projectile: 'nature', build: 'slim', head: 'human', eyes: 'calm',
    hair: 'long', hairColor: '#ead8a0', helm: 'none', outfit: 'robe',
    colors: { skin: '#e2b893', main: '#6a4a30', second: '#4a3420', trim: '#c9a35a', glow: '#c9f27a' },
    weapon: 'staff', staffTop: 'leaf', offhand: 'lighthand',
  },
  'solemn-simulacrum': {
    plan: 'biped', size: .96, attack: 'slam', gait: 'march', build: 'tall', head: 'helm', eyes: 'glow',
    helm: 'greathelm', outfit: 'plate',
    colors: { skin: '#b02a3a', main: '#b02a3a', second: '#7a1a2a', trim: '#4a8a3a', glow: '#ff8aa0' },
    weapon: 'none', offhand: 'none',
  },
  'ravenous-chupacabra': {
    plan: 'quad', size: .92, attack: 'bite', gait: 'prowl', species: 'cat',
    colors: { skin: '#3a3a38', main: '#3a3a38', second: '#5a5650', trim: '#d8cfb0', glow: '#e8d040', eye: '#e8d040' },
    plates: true,
  },
  'restoration-angel': {
    plan: 'biped', size: 1.0, flying: true, attack: 'swing', gait: 'glide', build: 'tall', head: 'human', eyes: 'calm',
    hair: 'long', hairColor: '#c8a060', helm: 'none', outfit: 'robe', cape: '#a8d0e8',
    colors: { skin: '#f0d2b4', main: '#a8d0e8', second: '#e8f2f8', trim: '#e8eef6', glow: '#d8f0ff' },
    wings: 'feather', wingColor: '#eef4fb', weapon: 'sword', offhand: 'none',
  },
  'murderous-redcap': {
    plan: 'biped', size: .74, attack: 'stab', gait: 'quick', build: 'goblin', head: 'goblin', ears: 'goblin', eyes: 'fierce', grin: true,
    hair: 'none', helm: 'hood', outfit: 'rags',
    colors: { skin: '#8a8a84', main: '#a82a2a', second: '#2a2420', trim: '#9a9aa0', glow: '#ff5a3a' },
    weapon: 'dagger', offhand: 'dagger',
  },
  'kalitas-traitor-of-ghet': {
    plan: 'biped', size: 1.0, attack: 'swing', gait: 'march', build: 'tall', head: 'vampire', eyes: 'fierce', fangs: true,
    hair: 'none', outfit: 'plate', cape: '#1a1a1e', collar: true,
    colors: { skin: '#d8d0c8', main: '#1e1c22', second: '#3a1a1a', trim: '#6a6a70', glow: '#ff4d6d' },
    weapon: 'sword', offhand: 'claws',
  },
  'wurmcoil-engine': {
    plan: 'serpent', size: 1.1, attack: 'bite', gait: 'slither', segments: 5, girth: 2, plating: true,
    colors: { skin: '#4a4030', main: '#4a4030', second: '#2a2418', trim: '#8a7a4a', glow: '#d8f04a', eye: '#d8f04a' },
    frill: true, wingColor: '#c9a35a',
  },
  'craterhoof-behemoth': {
    // Art: a giant moss-covered mammoth with long curved tusks crusted in purple crystals.
    plan: 'quad', model: 'mammoth', size: 1.24, attack: 'gore', gait: 'stomp',
    colors: { skin: '#6a5a3a', main: '#6a5a3a', second: '#8a7a5a', trim: '#efe6d0', glow: '#c88ad8', eye: '#f2a23a' },
  },
  // The commanders (they stand on a raised dais behind each board).
  // Each commander follows its card illustration: palette, silhouette and props.
  // Ur-Dragon (Jaime Jones): golden-bronze hide, tan membranes, a ruff of dark spines.
  'the-ur-dragon': {
    plan: 'drake', size: .82, flying: true, attack: 'breath', gait: 'glide', projectile: 'prism',
    colors: { skin: '#a8823e', main: '#a8823e', second: '#3e3226', trim: '#e2c26a', glow: '#ffd98a', belly: '#d9bf86', eye: '#ffcf3a' },
    horns: 'crown', wingColor: '#b8925a', spikes: true, big: true, mane: 'spines', plates: '#5c4a30', plateEdge: '#e8cf8a',
  },
  // Edgar Markov (Volkan Baǵa): long white hair, silver plate inlaid with red, red robes, a sword and a chalice.
  'edgar-markov': {
    plan: 'biped', size: 1.0, attack: 'swing', gait: 'march', build: 'tall', head: 'vampire', eyes: 'fierce', fangs: true,
    hair: 'long', hairColor: '#ece8df', helm: 'none', outfit: 'plate', cape: '#9c1622', collar: true,
    colors: { skin: '#e8d6cf', main: '#dcd8d4', second: '#9c1622', trim: '#c01e2a', glow: '#ff4d6d', eye: '#f0a81e', brow: '#cfcac2' },
    weapon: 'sword', offhand: 'chalice', boots: '#4a2228',
  },
  // Atraxa (Victor Adame Minguez): porcelain body, bony wings with ember undersides, a long spined tail.
  'atraxa': {
    plan: 'biped', size: 1.0, flying: true, attack: 'thrust', gait: 'glide', build: 'tall', head: 'angel', eyes: 'glow',
    hair: 'none', helm: 'angel', outfit: 'porcelain', lower: 'legs', tail: 'phyrexian',
    colors: { skin: '#ece6dc', main: '#2c2a32', second: '#1c1a20', trim: '#c8603c', glow: '#ffd2a0', plates: '#f6f2ea', brow: '#2a2632' },
    wings: 'four', wingColor: '#f2eee4', weapon: 'spear', offhand: 'none', boots: '#e8e2d6',
  },
  // Niv-Mizzet (Svetlin Velinov): crimson scales and wings, a fan of blue spines around the head.
  'niv-mizzet': {
    plan: 'drake', size: .8, flying: true, attack: 'breath', gait: 'glide', projectile: 'lightning',
    colors: { skin: '#b02a26', main: '#b02a26', second: '#3f8fd8', trim: '#d8443a', glow: '#7fd4ff', belly: '#c85a44', eye: '#f4e6a0' },
    horns: 'none', wingColor: '#9a2422', slender: true, mane: 'fan', plates: '#8a1e1c', plateEdge: '#7fd4ff',
  },
  // Rafiq (Michael Komarck): bareheaded and bearded, dark steel studded with gold coins, a gold-hilted greatsword.
  'rafiq': {
    plan: 'biped', size: 1.0, attack: 'swing', gait: 'march', build: 'tall', head: 'human', eyes: 'fierce',
    hair: 'short', hairColor: '#2a2018', beard: 'full', helm: 'none', outfit: 'plate', cape: '#ece4d0',
    colors: { skin: '#c8905e', main: '#6c727e', second: '#ece4d0', trim: '#d8a840', glow: '#fff2b0', eye: '#3a2a1e' },
    weapon: 'greatsword', offhand: 'none',
  },
  // Korvold (Wisnu Tan): slate-green scales, a crown of pale horns, a red sash and embers glowing in the chest.
  'korvold': {
    plan: 'drake', size: .86, flying: true, attack: 'bite', gait: 'stomp', projectile: null,
    colors: { skin: '#4e5648', main: '#4e5648', second: '#2e342c', trim: '#e6dcc2', glow: '#ff8a3a', belly: '#6e6c58', eye: '#ff9a3a' },
    horns: 'crown', wingColor: '#33382f', fat: true, spikes: true, sash: '#b01c22', embers: true, plates: '#3a4036', plateEdge: '#ff9a4a',
  },
  'vampire-token': {
    plan: 'biped', size: .82, attack: 'stab', gait: 'prowl', build: 'slim', head: 'vampire', eyes: 'glow', fangs: true,
    hair: 'slick', hairColor: '#20182a', outfit: 'leather', cape: '#4a1420',
    colors: { skin: '#e2dae2', main: '#2a1a24', second: '#4a1420', trim: '#a89bb7', glow: '#ff8c9a' },
    weapon: 'dagger', offhand: 'none',
  },
  // Tokens made during a fight (autobattler/tokens.mjs).
  'elemental-token': {
    plan: 'biped', size: .62, attack: 'claw', gait: 'glide', build: 'imp', head: 'devil', eyes: 'glow', ghost: true,
    hair: 'flame', outfit: 'none', lower: 'wisp',
    colors: { skin: '#ff7a2a', main: '#e0501e', second: '#7a2a1a', trim: '#ffd23a', glow: '#ffd23a' },
    weapon: 'flame', offhand: 'flame',
  },
  'zombie-token': {
    plan: 'biped', size: .78, attack: 'claw', gait: 'shamble', build: 'normal', head: 'zombie', eyes: 'glow',
    hair: 'none', outfit: 'rags',
    colors: { skin: '#8a9a7a', main: '#4a4a3a', second: '#2a2a22', trim: '#8a7a6a', glow: '#c78bff' },
    weapon: 'claws', offhand: 'claws',
  },
  'beast-token': {
    plan: 'quad', size: .82, attack: 'gore', gait: 'stomp', species: 'baloth',
    colors: { skin: '#5a7a3a', main: '#5a7a3a', second: '#3a4a2a', trim: '#c9b88a', glow: '#c9f27a', eye: '#f2d24a' },
    moss: true,
  },
  'dragon-token': {
    plan: 'drake', size: .52, flying: true, attack: 'breath', gait: 'glide', projectile: 'fire',
    colors: { skin: '#c8452a', main: '#c8452a', second: '#7a2a1a', trim: '#ffd23a', glow: '#ffb35c', belly: '#e8a060' },
    horns: 'swept', wingColor: '#a8341e',
  },
  'wurm-token': {
    plan: 'serpent', size: .8, attack: 'bite', gait: 'slither', segments: 4, girth: 1.5, plating: true,
    colors: { skin: '#8c8e88', main: '#8c8e88', second: '#4a4c48', trim: '#c9a35a', glow: '#c78bff', eye: '#ff4a3a' },
  },
  'wurm-token-lifelink': {
    plan: 'serpent', size: .8, attack: 'bite', gait: 'slither', segments: 4, girth: 1.5, plating: true,
    colors: { skin: '#8c8e88', main: '#8c8e88', second: '#4a4c48', trim: '#c9a35a', glow: '#9dffb8', eye: '#3aff8a' },
  },
};

// ----- fallback figures from type lines -----
const words = card => String(card.typeLine || '').toLowerCase().split(/[^a-z]+/).filter(Boolean);
const has = (list, ...names) => names.some(name => list.includes(name));
const PALETTE = {
  W: { skin: '#e8bf98', main: '#efe7cf', second: '#5d7894', trim: '#d4b06a', glow: '#fff1b8' },
  U: { skin: '#d8b08a', main: '#3f78b0', second: '#24425e', trim: '#b8c9d6', glow: '#8fe3ff' },
  B: { skin: '#d9d0d6', main: '#3a2a48', second: '#1f1a28', trim: '#8c7a96', glow: '#c78bff' },
  R: { skin: '#e0b088', main: '#b8452f', second: '#4a2620', trim: '#d49a52', glow: '#ffb35c' },
  G: { skin: '#e0b88e', main: '#4f7a3a', second: '#5a4028', trim: '#a8834c', glow: '#c9f27a' },
  C: { skin: '#9e9a8c', main: '#8c8e88', second: '#575a57', trim: '#b9a77f', glow: '#bfe8ff' },
};

function fallback(card) {
  const w = words(card);
  const color = (card.colors || [card.color || 'C'])[0] || 'C';
  const colors = { ...PALETTE[color] || PALETTE.C };
  const flying = (card.keywords || []).includes('flying');
  const base = { size: .9, flying, colors, generated: true };
  if (has(w, 'dragon', 'drake', 'wyvern', 'hellkite')) return { ...base, plan: 'drake', attack: 'breath', gait: 'glide', projectile: MAGIC[color], horns: 'swept', flying: true, wingColor: colors.second };
  if (has(w, 'serpent', 'snake', 'wurm', 'leviathan', 'naga', 'eel')) return { ...base, plan: 'serpent', attack: 'bite', gait: 'slither', wings: flying ? 'feather' : '' };
  if (has(w, 'fish', 'whale', 'shark')) return { ...base, plan: 'fish', attack: 'bite', gait: 'glide' };
  if (has(w, 'thopter')) return { ...base, plan: 'thopter', size: .72, attack: 'thrust', gait: 'glide', flying: true };
  if (has(w, 'bird', 'bat', 'griffin', 'phoenix', 'owl', 'hawk')) return { ...base, plan: 'bird', attack: 'peck', gait: 'glide', flying: true };
  if (has(w, 'centaur')) return { ...base, plan: 'centaur', attack: 'thrust', gait: 'gallop', head: 'human', hair: 'long', weapon: 'spear' };
  if (has(w, 'sphinx')) return { ...base, plan: 'sphinx', attack: 'claw', gait: 'prowl', head: 'human', wings: 'feather', flying: true };
  if (has(w, 'praetor', 'scorpion', 'spider')) return { ...base, plan: 'praetor', attack: 'sting', gait: 'skitter', head: 'praetor' };
  if (has(w, 'bear', 'wolf', 'cat', 'beast', 'boar', 'rat', 'hound', 'elk', 'rhino', 'dinosaur', 'lizard', 'ox', 'elephant') && !has(w, 'wizard', 'shaman', 'warrior', 'cleric')) {
    const species = has(w, 'rat', 'mouse') ? 'rat' : has(w, 'bear') ? 'bear' : has(w, 'cat', 'wolf', 'hound') ? 'cat' : 'baloth';
    return { ...base, plan: 'quad', attack: species === 'baloth' ? 'gore' : 'bite', gait: species === 'rat' ? 'scurry' : 'stomp', species };
  }
  const caster = has(w, 'wizard', 'shaman', 'druid', 'cleric', 'warlock');
  const knight = has(w, 'knight', 'soldier', 'samurai');
  const head = has(w, 'goblin') ? 'goblin' : has(w, 'elf') ? 'elf' : has(w, 'vampire') ? 'vampire' : has(w, 'zombie', 'skeleton') ? 'zombie'
    : has(w, 'lizard', 'viashino') ? 'lizard' : has(w, 'cat', 'leonin') ? 'cat' : has(w, 'devil', 'demon') ? 'devil' : 'human';
  return {
    ...base, plan: 'biped', head, build: head === 'goblin' ? 'goblin' : 'normal',
    ears: ['goblin', 'elf', 'cat'].includes(head) ? head : 'none', eyes: head === 'vampire' || head === 'zombie' ? 'glow' : 'calm',
    hair: head === 'zombie' ? 'none' : 'short', hairColor: '#4a3020', outfit: caster ? 'robe' : knight ? 'plate' : 'tunic',
    helm: knight ? 'greathelm' : caster ? 'hood' : 'none',
    weapon: caster ? 'staff' : knight ? 'sword' : has(w, 'berserker', 'barbarian') ? 'axe' : 'sword', offhand: knight ? 'shield' : 'none',
    attack: caster ? 'cast' : 'swing', gait: head === 'zombie' ? 'shamble' : 'march', projectile: caster ? MAGIC[color] : null,
    wings: flying ? (head === 'vampire' || head === 'devil' ? 'bat' : 'feather') : '', wingColor: colors.main,
    tail: head === 'lizard' ? 'lizard' : head === 'devil' ? 'devil' : '',
  };
}

// The resolved recipe for a card (and star level, which adds upgrade details).
export function figureRecipe(card, star = 1) {
  const recipe = R[card.id] ? structuredClone(R[card.id]) : fallback(card);
  recipe.id = card.id;
  recipe.star = Math.max(1, Math.min(3, star || 1));
  recipe.colors = { skin: '#e0b88e', main: '#8c8e88', second: '#575a57', trim: '#c9a35a', glow: '#ffe7a8', eye: '#1d1a22', ...recipe.colors };
  recipe.projectile ??= null;
  recipe.legendary = !!card.legendary || /Legendary/.test(card.typeLine || '');
  return recipe;
}

export function hasRecipe(id) { return !!R[id]; }
export const RECIPE_IDS = Object.keys(R);
