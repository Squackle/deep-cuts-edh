import { MAP } from './districts.mjs';

// Each city's transit look, drawn in the game's flat style (no agency marks): Austin's CapMetro
// light rail is blue with a silver nose and an orange stripe, its electric buses blue with a light
// grey front and a lighter blue band; Houston's METRO is silver-white with blue and red; Dallas's
// DART is silver with red, blue and yellow. The station sign is a tall pylon in the agency's blue.
const LIVERIES = {
  austin: {
    body: '#2f6cc4', shade: '#244f92', nose: '#e4e9ec', accent: '#f08a2c', glass: '#1c2a33',
    bus: { body: '#2b7cc6', front: '#d6dce0', band: '#76b8ec', trim: '#1f3b57' }, sign: '#24448f',
  },
  houston: {
    body: '#e7ebee', shade: '#b8c0c6', nose: '#f3f5f6', accent: '#d23b33', glass: '#1c2a33', band: '#1d58a8',
    bus: { body: '#eef1f3', front: '#dfe4e7', band: '#1d58a8', trim: '#d23b33' }, sign: '#1d58a8',
  },
  dallas: {
    body: '#dde2e5', shade: '#aeb6bb', nose: '#eef1f2', accent: '#d9322b', glass: '#1c2a33', band: '#1f5fb0',
    bus: { body: '#eef1f3', front: '#dde2e5', band: '#1f5fb0', trim: '#f2b632' }, sign: '#1f5fb0',
  },
};

export const LIVERY = LIVERIES[MAP.city?.id] ?? LIVERIES.austin;
