import { cityById } from './cities.mjs';
import { CITY_KEY } from './storage.mjs';

// The page's only entry: the main menu at /austin-below/, a city's game at ?city=<id>. Only the
// chosen city's map is downloaded, before the game modules that read it.
const params = new URLSearchParams(location.search);
const city = cityById(params.get('city'));

async function menu(failed = null) {
  if (params.has('city')) history.replaceState(null, '', location.pathname);
  document.body.dataset.view = 'menu';
  const { showMenu } = await import('./menu.mjs');
  showMenu({ failed });
}

async function play() {
  document.getElementById('boot-note').textContent = `${city.name} …`;
  try {
    const { MAP } = await import(city.map);
    globalThis.austinBelowCity = { ...city, MAP };
    // The board shows while the game's modules load but takes no taps until they have.
    document.body.dataset.loading = '';
    document.body.dataset.view = 'game';
    await import('./game.mjs');
    delete document.body.dataset.loading;
    try { localStorage.setItem(CITY_KEY, city.id); } catch { /* Storage may be disabled. */ }
  } catch (error) {
    console.error(error);
    menu(city);
  }
}

if (city) play();
else menu();
