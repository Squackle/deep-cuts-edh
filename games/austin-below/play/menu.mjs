import { CITIES, cityById } from './cities.mjs';
import { icon } from './icons.mjs';
import { play, setSound, soundOn } from './sounds.mjs';
import { CITY_KEY, EQUITIES, RIVALS, readSettings, resetLocal, savedGame, summarize, writeSettings } from './storage.mjs';

// The main menu: continue the last city, pick a city, and settings for new games. It reads saves
// as plain JSON, so no city's map is loaded here.
const $ = id => document.getElementById(id);
const store = (() => { try { return localStorage; } catch { return null; } })();
// Money is kept in $k: $850k, $12.5M, $340M, $1.25B.
const money = value => {
  const size = Math.abs(Math.round(value));
  const digits = n => n >= 100 ? 0 : n >= 10 ? 1 : 2;
  const text = size >= 1e6 ? (size / 1e6).toFixed(2) + 'B' : size >= 1000 ? (size / 1000).toFixed(digits(size / 1000)) + 'M' : size + 'k';
  return `${value < 0 ? '−' : ''}$${text}`;
};
const go = (id, fresh = false) => location.assign(`${location.pathname}?city=${id}${fresh ? '&new=1' : ''}`);
const summaryOf = id => summarize(store && savedGame(store, id));
const stats = (summary, worth = false) => [['calendar', summary.month, 'Month'], ['tower', summary.towers, 'Towers'],
  ...(worth ? [['cash', money(summary.worth), 'Net worth']] : [])]
  .map(([glyph, value, name]) => `<span title="${name}">${icon(glyph)}${value}</span>`).join('');
const statsLabel = summary => `month ${summary.month}, ${summary.towers} tower${summary.towers === 1 ? '' : 's'}, net worth ${money(summary.worth)}`;
let armed = null;
let armTimer = null;

function renderContinue() {
  const last = cityById(store?.getItem(CITY_KEY));
  const summary = last && summaryOf(last.id);
  $('title-continue').innerHTML = summary ?
    `<button type="button" class="continue" data-play="${last.id}" style="--city:${last.color}" aria-label="Continue ${last.name}, ${statsLabel(summary)}">` +
    `${icon('play')}<b>${last.name}</b><span class="stats">${stats(summary, true)}</span></button>` : '';
}

function renderCities() {
  $('title-cities').innerHTML = CITIES.map(city => {
    const summary = summaryOf(city.id);
    const name = `${city.name}, ${city.state}`;
    const actions = summary ?
      `<button type="button" class="play" data-play="${city.id}" aria-label="Continue ${city.name}, ${statsLabel(summary)}">${icon('play')}<span class="stats">${stats(summary)}</span></button>` +
      `<button type="button" class="chip new${armed === city.id ? ' armed' : ''}" data-new="${city.id}" aria-label="${armed === city.id ? `Tap again to replace your ${city.name} save` : `New ${city.name} game`}">${icon('plus')}${armed === city.id ? '?' : ''}</button>` :
      `<button type="button" class="play" data-new="${city.id}" aria-label="Play ${city.name}">${icon('play')}<span>Play</span></button>`;
    return `<article class="city-card" style="--city:${city.color}" aria-label="${name}">` +
      `<div class="skyline"><img src="./maps/${city.id}-skyline.svg" alt="${city.name} skyline" loading="lazy" decoding="async"></div>` +
      `<h2>${city.name} <small>${city.state}</small></h2><div class="city-actions">${actions}</div></article>`;
  }).join('');
  // A skyline that is missing leaves the card's own colour.
  for (const img of $('title-cities').querySelectorAll('img')) {
    const fail = () => img.parentElement.classList.add('missing');
    img.addEventListener('error', fail);
    if (img.complete && !img.naturalWidth) fail();
  }
}

function renderSettings() {
  const settings = readSettings(store);
  const choice = (key, value, label) => `<button type="button" class="chip${settings[key] === value ? ' on' : ''}" data-setting="${key}" data-value="${value}" aria-pressed="${settings[key] === value}">${label}</button>`;
  const rivals = { off: 'No rivals', normal: 'Rivals', many: 'Many' };
  $('settings').innerHTML =
    `<div><button type="button" class="chip${soundOn() ? ' on' : ''}" id="sound" aria-pressed="${soundOn()}">${icon('sound')}Sound</button></div>` +
    `<div title="New games: investors' equity">${icon('cash')}${EQUITIES.map(value => choice('equity', value, money(value))).join('')}</div>` +
    `<div title="New games: rival developers">${icon('demolish')}${RIVALS.map(value => choice('rivals', value, rivals[value])).join('')}</div>` +
    `<div title="New games: missed payments">${icon('bank')}${choice('relaxed', false, 'Bank can foreclose')}${choice('relaxed', true, 'Relaxed')}</div>` +
    `<div><button type="button" class="chip wipe" id="wipe">${icon('trash')}Reset</button></div>`;
}

function render() {
  renderContinue();
  renderCities();
}

function disarm() {
  clearTimeout(armTimer);
  if (armed === null) return;
  armed = null;
  renderCities();
}

let wired = false;
function wire() {
  if (wired) return;
  wired = true;
  for (const element of document.querySelectorAll('#title [data-icon], #settings-dialog [data-icon]')) element.innerHTML = icon(element.dataset.icon);
  $('title').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.play) return go(button.dataset.play);
    const id = button.dataset.new;
    if (id && (!summaryOf(id) || armed === id)) return go(id, true);
    if (id) {
      // Replacing a save takes a second tap.
      armed = id;
      renderCities();
      $('title-cities').querySelector(`[data-new="${id}"]`)?.focus();
      clearTimeout(armTimer);
      armTimer = setTimeout(disarm, 4000);
      return;
    }
    if (button.id === 'title-settings') {
      renderSettings();
      $('settings-dialog').showModal();
    }
  });
  $('settings').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.setting) {
      const { setting, value } = button.dataset;
      const next = { ...readSettings(store), [setting]: setting === 'equity' ? Number(value) : setting === 'relaxed' ? value === 'true' : value };
      if (store) writeSettings(store, next);
    } else if (button.id === 'sound') {
      setSound(!soundOn());
      play('lease');
    } else if (button.id === 'wipe') {
      $('settings-dialog').close();
      $('wipe-dialog').returnValue = 'cancel';
      $('wipe-dialog').showModal();
      return;
    }
    renderSettings();
  });
  $('wipe-dialog').addEventListener('close', () => {
    if ($('wipe-dialog').returnValue !== 'wipe') {
      renderSettings();
      $('settings-dialog').showModal();
      return;
    }
    try { resetLocal(localStorage); } catch { /* Storage may be disabled. */ }
    location.replace(location.pathname);
  });
}

// failed: a city whose map or game did not load; the menu says so under the title.
export function showMenu({ failed = null } = {}) {
  wire();
  const note = $('title-error');
  note.hidden = !failed;
  note.innerHTML = failed ? `${icon('frown')}<span>${failed.name} didn't load</span>` : '';
  render();
}
