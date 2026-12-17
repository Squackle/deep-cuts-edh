// Board colors: a Planar Gate cosmetic that paints your half of the field.
// The id travels with the board you post, so a player who meets your
// recording sees your colors on your side. Pure data, shared by the client
// and the server's board check; nothing here changes a fight.

export const BOARD_SKINS = [
  { id: 'board-moss', name: 'Mossy board', rarity: 'common', tiles: ['#86a85e', '#6f9150'], accent: '#e4ffb0' },
  { id: 'board-sandstone', name: 'Sandstone board', rarity: 'common', tiles: ['#e3c48e', '#c9a66e'], accent: '#fff1c9' },
  { id: 'board-tide', name: 'Tidepool board', rarity: 'rare', tiles: ['#4fa6b8', '#3a8597'], accent: '#aef6ff' },
  { id: 'board-ember', name: 'Ember board', rarity: 'rare', tiles: ['#bf5a3c', '#9a412d'], accent: '#ffc27a' },
  { id: 'board-starfield', name: 'Starfield board', rarity: 'mythic', tiles: ['#3d2f78', '#2a205a'], accent: '#ffd86a' },
];

const byId = new Map(BOARD_SKINS.map(skin => [skin.id, skin]));

export function boardSkin(id) {
  return typeof id === 'string' ? byId.get(id) || null : null;
}
