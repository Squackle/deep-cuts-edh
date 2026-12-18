// Full screen toggle for the HUD and the home bar. Uses the browser's Fullscreen
// API on the whole page. Where the page can't go full screen (iPhone Safari, or a
// frame that doesn't allow it, like the Deep Cuts EDH copy) no button is made: the
// page already fills the screen there, and the site's own wrapper has its button.
import { icon } from './icons.mjs';

export function canFullscreen(doc = globalThis.document) {
  const root = doc?.documentElement;
  return !!(root && (doc.fullscreenEnabled || doc.webkitFullscreenEnabled) && (root.requestFullscreen || root.webkitRequestFullscreen));
}

export function isFullscreen(doc = globalThis.document) {
  return !!(doc?.fullscreenElement || doc?.webkitFullscreenElement);
}

export function toggleFullscreen(doc = globalThis.document) {
  try {
    const root = doc.documentElement;
    const done = isFullscreen(doc)
      ? (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc)
      : (root.requestFullscreen || root.webkitRequestFullscreen).call(root, { navigationUI: 'hide' });
    done?.catch?.(() => {});
  } catch { /* the browser said no; the button stays as it was */ }
}

// Sets a button's icon and label for the current state.
export function paintFullscreen(button, doc = globalThis.document) {
  const on = isFullscreen(doc);
  const name = on ? 'Exit full screen' : 'Full screen';
  button.replaceChildren(icon(on ? 'collapse' : 'expand'));
  button.setAttribute('aria-label', name);
  button.title = name;
}

// Wires one button, or returns false (and hides it) where full screen isn't
// available. A tap drops focus afterwards so Space and Enter keep driving the game.
const watched = new WeakSet();
export function wireFullscreen(button, doc = globalThis.document) {
  if (!button) return false;
  if (!canFullscreen(doc)) { button.hidden = true; return false; }
  button.hidden = false;
  paintFullscreen(button, doc);
  button.addEventListener('click', event => { toggleFullscreen(doc); if (event?.detail > 0) button.blur?.(); });
  if (!watched.has(doc)) {
    watched.add(doc);
    const repaint = () => doc.querySelectorAll?.('[data-fullscreen]').forEach(b => paintFullscreen(b, doc));
    doc.addEventListener('fullscreenchange', repaint);
    doc.addEventListener('webkitfullscreenchange', repaint);
  }
  return true;
}
