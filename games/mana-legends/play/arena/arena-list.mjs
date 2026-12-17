// The three planar battlefields' names, palettes and lighting (Mana Legends).
// Plain data, kept apart from arena/environments.mjs (which builds the
// scenery with three.js) so the menus can list arenas without loading the 3D
// engine at startup.
export const ARENAS = [
  {
    id: 'dominaria', name: 'Dominaria', place: 'Sunlit Ruins',
    blurb: 'Warm stone ruins and old banners on a green hill.',
    sky: ['#1a3f86', '#ff8a48', '#ffd7a6'], fog: '#d8c4b8', fogNear: 24, fogFar: 58,
    hemi: ['#ffe6c8', '#3a4558', 1.05], sun: ['#ffd2a4', 2.35, [-7, 13, 8]], rim: ['#ffb070', .75],
    grass: '#3c7a4a', grass2: '#245438', soil: '#8a5a3c', rockColor: '#7d8ea4',
    tiles: ['#6e82a0', '#627694'], tileEdge: '#3d5270', seam: '#e8c56a', ambient: 'pollen',
    music: 'dominaria',
  },
  {
    id: 'innistrad', name: 'Innistrad', place: 'Moonlit Graveyard',
    blurb: 'Gravestones, a ruined chapel and mist under a cold moon.',
    sky: ['#14182e', '#6a4a78', '#e7b0c4'], fog: '#3a3058', fogNear: 22, fogFar: 52,
    hemi: ['#c0b0e8', '#2a2438', 1.15], sun: ['#e4d4ff', 2.15, [7, 13, -4]], rim: ['#ffb0c8', .85],
    grass: '#3a5244', grass2: '#2c4034', soil: '#4a3a40', rockColor: '#6a6880',
    tiles: ['#3c4060', '#323654'], tileEdge: '#241c36', seam: '#d4c4f4', ambient: 'wisps',
    music: 'innistrad',
  },
  {
    id: 'zendikar', name: 'Zendikar', place: 'Hedron Fields',
    blurb: 'Floating hedrons and wild cliffs in a red-gold dusk.',
    sky: ['#2a5a88', '#ff9a58', '#ffd0a0'], fog: '#f0c4a4', fogNear: 24, fogFar: 58,
    hemi: ['#ffe0c0', '#6a4030', 1.2], sun: ['#ffc898', 2.55, [-10, 11, 5]], rim: ['#ffb070', .85],
    grass: '#6e9a48', grass2: '#4e7a34', soil: '#b86a3c', rockColor: '#a86848',
    tiles: ['#a86840', '#8e5634'], tileEdge: '#6a3c28', seam: '#f0d48a', ambient: 'motes',
    music: 'zendikar',
  },
];

export function arenaById(id) {
  return ARENAS.find(arena => arena.id === id) || ARENAS[0];
}
