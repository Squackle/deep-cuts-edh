/* Deep Cuts EDH: full screen toggle for embedded Arcade games.
   Fullscreens the stage that holds the game frame. Where the browser can't
   (iPhone Safari), the stage covers the window instead. No game state access. */
const ICON = {
  enter: 'M4 9.5V4h5.5M14.5 4H20v5.5M20 14.5V20h-5.5M9.5 20H4v-5.5',
  exit: 'M9.5 4v5.5H4M20 9.5h-5.5V4M14.5 20v-5.5H20M4 14.5h5.5V20',
};
const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const fullscreenElement = doc => doc.fullscreenElement || doc.webkitFullscreenElement || null;

export function nativeFullscreen(stage, doc) {
  return !!((doc.fullscreenEnabled || doc.webkitFullscreenEnabled) &&
    (typeof stage.requestFullscreen === 'function' || typeof stage.webkitRequestFullscreen === 'function'));
}

export function mountGameFullscreen(stage, { doc = document, win = window } = {}) {
  const button = stage?.querySelector('.game-fs-button');
  if (!button) return null;
  const home = stage.querySelector('.game-fs-home');
  const frame = stage.querySelector('iframe');
  let cover = false, scrollY = 0;
  const isActive = () => cover || fullscreenElement(doc) === stage;
  const paint = () => {
    const on = isActive(), label = on ? 'Exit full screen' : 'Full screen';
    button.innerHTML = svg(on ? ICON.exit : ICON.enter);
    button.setAttribute('aria-label', label);
    button.title = label;
    if (home) home.hidden = !on;
  };
  const setCover = on => {
    if (on) scrollY = win.scrollY || 0;
    cover = on;
    stage.classList.toggle('game-fs-cover', on);
    doc.documentElement.classList.toggle('game-fs-lock', on);
    paint();
    if (!on) try { win.scrollTo(0, scrollY); } catch { /* old browsers */ }
  };
  async function enter() {
    if (isActive()) return;
    if (nativeFullscreen(stage, doc)) {
      if (typeof stage.requestFullscreen === 'function') {
        try { await stage.requestFullscreen({ navigationUI: 'hide' }); if (fullscreenElement(doc) === stage) return; } catch { /* rejected: cover the window */ }
      } else {
        stage.webkitRequestFullscreen();
        return;
      }
    }
    setCover(true);
  }
  function exit() {
    if (cover) return setCover(false);
    if (fullscreenElement(doc) !== stage) return;
    try { (doc.exitFullscreen || doc.webkitExitFullscreen).call(doc)?.catch?.(() => {}); } catch { /* already closed */ }
  }
  button.addEventListener('click', event => {
    if (isActive()) exit(); else void enter();
    // Taps hand keyboard play back to the game; keyboard presses keep focus here.
    if (event?.detail > 0) frame?.focus?.({ preventScroll: true });
  });
  doc.addEventListener('fullscreenchange', paint);
  doc.addEventListener('webkitfullscreenchange', paint);
  doc.addEventListener('keydown', event => { if (cover && event.key === 'Escape') { event.preventDefault(); setCover(false); } });
  paint();
  return { enter, exit, isActive };
}

if (typeof document !== 'undefined') for (const stage of document.querySelectorAll('[data-game-fullscreen]')) mountGameFullscreen(stage);
