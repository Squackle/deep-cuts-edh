// The six planar battlefields' names, palettes and lighting (Mana Legends).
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
  {
    id: 'ravnica', name: 'Ravnica', place: 'City Rooftops',
    blurb: 'Slate roofs, lit windows and guild banners over an endless city.',
    sky: ['#232a58', '#9a5a8a', '#ffb98a'], fog: '#8c7a9a', fogNear: 24, fogFar: 56,
    hemi: ['#ffd8c8', '#3a3448', 1.1], sun: ['#ffc8a0', 2.3, [8, 12, 6]], rim: ['#a8b8ff', .9],
    grass: '#6a6a72', grass2: '#55545e', soil: '#5a4a48', rockColor: '#7a7484',
    tiles: ['#8a7466', '#7a6558'], tileEdge: '#4a3a36', seam: '#f0c070', ambient: 'drizzle',
    music: 'ravnica',
  },
  {
    id: 'kamigawa', name: 'Kamigawa', place: 'Neon Streets',
    blurb: 'Neon signs, paper lanterns and cherry blossoms at night.',
    sky: ['#120f30', '#5a2a78', '#ff7ab8'], fog: '#3a2a5a', fogNear: 22, fogFar: 52,
    hemi: ['#c8b8ff', '#2a2040', 1.2], sun: ['#ffd0f0', 2.1, [-8, 12, 6]], rim: ['#5ef0ff', 1.1],
    grass: '#4a4a62', grass2: '#3a3a52', soil: '#3a3040', rockColor: '#5a5a74',
    tiles: ['#4a4a6e', '#3e3e60'], tileEdge: '#262242', seam: '#ff8ad0', ambient: 'petals',
    music: 'kamigawa',
  },
  {
    id: 'theros', name: 'Theros', place: 'Marble Temple',
    blurb: 'White columns, olive trees and golden braziers above the sea.',
    sky: ['#2a72c8', '#8ac8f0', '#fff0c8'], fog: '#d8e8f0', fogNear: 26, fogFar: 62,
    hemi: ['#fff4e0', '#5a6a70', 1.15], sun: ['#fff0d0', 2.6, [-6, 14, 7]], rim: ['#ffe0a0', .7],
    grass: '#8aa060', grass2: '#6e8a4a', soil: '#c8a878', rockColor: '#d8d4cc',
    tiles: ['#d8d0c4', '#c8bfb2'], tileEdge: '#8a7e70', seam: '#e8b84a', ambient: 'glints',
    music: 'theros',
  },
];

// The battlefield a run on this plane fights on (every plane has one).
export function arenaForPlane(plane) {
  return ARENAS.some(arena => arena.id === plane) ? plane : null;
}

export function arenaById(id) {
  return ARENAS.find(arena => arena.id === id) || ARENAS[0];
}

// Ambient life over each battlefield: color, particle size and count, and
// where seed s floats at time t. Pure, so tests can check every kind.
export const AMBIENT = {
  pollen: { color: '#fff4c0', size: .12, count: 40 },
  wisps: { color: '#b8ffb0', size: .2, count: 28 },
  motes: { color: '#ffd88a', size: .2, count: 28 },
  drizzle: { color: '#c8d8ff', size: .08, count: 44 },
  petals: { color: '#ffb0d4', size: .15, count: 36 },
  glints: { color: '#fff0a8', size: .16, count: 30 },
};
// Fills out with [x, y, z, brightness 0..1] for seed { x, y, z, p } (no garbage per frame).
export function ambientAt(kind, s, t, out = [0, 0, 0, 0]) {
  let x = s.x + Math.sin(t * .4 + s.p) * .8, y = s.y + Math.sin(t * .7 + s.p) * .3, z = s.z + Math.cos(t * .3 + s.p) * .6;
  let glow = .7;
  if (kind === 'wisps') glow = Math.max(0, Math.sin(t * 1.3 + s.p));
  else if (kind === 'motes') y += (t * .25 + s.p) % 3.5;
  else if (kind === 'drizzle') { x = s.x + ((t * .4 + s.p) % 1) * .3; y = 3.6 - (t * 2.8 + s.p) % 3.6; z = s.z; glow = .5; }
  else if (kind === 'petals') { x = s.x + Math.sin(t * .9 + s.p) * .5 + ((t * .3 + s.p) % 4) * .4; y = 3.4 - (t * .45 + s.p) % 3.4; z = s.z + Math.cos(t * .7 + s.p) * .3; glow = .8; }
  else if (kind === 'glints') glow = Math.max(0, Math.sin(t * 2.1 + s.p * 3)) ** 3;
  out[0] = x; out[1] = Math.max(.05, y); out[2] = z; out[3] = glow;
  return out;
}
