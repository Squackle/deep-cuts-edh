import { saveKey } from './cities.mjs';

// Every key Austin Below keeps in the browser starts with this prefix (saves, stars, awards, settings, sound, Alpha 0.1).
export const PREFIX = 'game-lab:austin-below:';
export const SETTINGS_KEY = PREFIX + 'settings';
export const CITY_KEY = PREFIX + 'city';
// Austin's older saves, newest first: earlier sandbox keys, then the last scenario played (it loads as a sandbox).
export const AUSTIN_PRIOR_KEYS = [PREFIX + 'sandbox-v3', PREFIX + 'sandbox-v2', PREFIX + 'scenario-v1'];

// New-game settings, as the menu's settings sheet sets them. Starting equity is in $k.
export const SETTINGS = { equity: 250000, rivals: 'normal', relaxed: false };
export const EQUITIES = [150000, 250000, 400000];
export const RIVALS = ['off', 'normal', 'many'];

export function ownKeys(storage) {
  const keys = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(PREFIX)) keys.push(key);
  }
  return keys;
}

// Removes this game's keys only; other games on the same origin keep theirs.
export function resetLocal(storage) {
  const keys = ownKeys(storage);
  for (const key of keys) storage.removeItem(key);
  return keys.length;
}

const read = (storage, key) => { try { return storage.getItem(key); } catch { return null; } };

export function readSettings(storage) {
  let saved = {};
  try { saved = JSON.parse(read(storage, SETTINGS_KEY)) ?? {}; } catch { /* Bad data: use the defaults. */ }
  return {
    equity: EQUITIES.includes(saved.equity) ? saved.equity : SETTINGS.equity,
    rivals: RIVALS.includes(saved.rivals) ? saved.rivals : SETTINGS.rivals,
    relaxed: saved.relaxed === true,
  };
}

export function writeSettings(storage, settings) {
  try { storage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* Storage may be disabled. */ }
}

// A city's saved game as stored (JSON text), or null. Austin falls back to its older keys.
export function savedGame(storage, cityId) {
  const keys = [saveKey(cityId), ...(cityId === 'austin' ? AUSTIN_PRIOR_KEYS : [])];
  for (const key of keys) {
    const raw = read(storage, key);
    if (raw) return raw;
  }
  return null;
}

// What the menu shows for a save, without loading the map: month, towers and net worth
// (cash less loans plus land and towers at cost, in $k). Null when there is no usable save.
export function summarize(raw) {
  try {
    const state = JSON.parse(raw);
    if (!state || !Number.isFinite(state.cash) || !Number.isFinite(state.month) || typeof state.holdings !== 'object' || !state.holdings) return null;
    const holdings = Object.values(state.holdings);
    const book = holdings.reduce((sum, property) => sum + (Number(property?.basis) || 0), 0) +
      Object.values(state.assembly ?? {}).reduce((sum, item) => sum + (Number(item?.paid) || 0), 0);
    return {
      month: state.month,
      towers: holdings.filter(property => property?.footprint).length,
      worth: Math.round(state.cash - (Number(state.debt) || 0) + book),
      over: Boolean(state.over),
    };
  } catch {
    return null;
  }
}
