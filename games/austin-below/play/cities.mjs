// The downtowns Austin Below can be played in. Each city's map (built by data/build.py from
// OpenStreetMap) loads only when that city is chosen, so the menu itself stays light.
export const CITIES = [
  { id: 'austin', name: 'Austin', state: 'TX', map: './map-data.mjs', agency: 'CapMetro', area: 'Downtown, UT and South Congress', color: '#bcef9d' },
  { id: 'houston', name: 'Houston', state: 'TX', map: './maps/houston.mjs', agency: 'METRO', area: 'Downtown and Main Street', color: '#8ccdf5' },
  { id: 'dallas', name: 'Dallas', state: 'TX', map: './maps/dallas.mjs', agency: 'DART', area: 'Main Street District', color: '#ecaa7d' },
];

export const cityById = id => CITIES.find(city => city.id === id) ?? null;

// Austin keeps the save key it always had, so old saves carry on.
export const saveKey = id => id === 'austin' ? 'game-lab:austin-below:sandbox-v4' : `game-lab:austin-below:${id}:sandbox-v4`;
