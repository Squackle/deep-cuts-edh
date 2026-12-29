import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { mountGameFullscreen, nativeFullscreen } from '../games/game-fullscreen.js';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');

function fakeEl(tag) {
  const listeners = {}, attrs = {}, classes = new Set();
  return {
    tag, hidden: false, title: '', innerHTML: '', focused: false, listeners, attrs,
    classList: { toggle(c, on) { on ? classes.add(c) : classes.delete(c); }, contains: c => classes.has(c) },
    setAttribute(k, v) { attrs[k] = v; }, getAttribute: k => attrs[k],
    addEventListener(t, fn) { listeners[t] = fn; },
    focus() { this.focused = true; },
  };
}
function setup({ native }) {
  const button = fakeEl('button'), home = fakeEl('a'), frame = fakeEl('iframe'), stage = fakeEl('section');
  home.hidden = true;
  stage.querySelector = s => ({ '.game-fs-button': button, '.game-fs-home': home, iframe: frame })[s];
  const docListeners = {};
  const doc = {
    fullscreenEnabled: native, fullscreenElement: null, documentElement: fakeEl('html'),
    addEventListener(t, fn) { docListeners[t] = fn; },
    exitFullscreen() { doc.fullscreenElement = null; docListeners.fullscreenchange(); return Promise.resolve(); },
  };
  if (native) stage.requestFullscreen = async () => { doc.fullscreenElement = stage; docListeners.fullscreenchange(); };
  const win = { scrollY: 420, scrolled: null, scrollTo(x, y) { this.scrolled = y; } };
  return { button, home, frame, stage, doc, docListeners, win, api: mountGameFullscreen(stage, { doc, win }) };
}

test('native full screen: the stage goes full screen and the button flips', async () => {
  const t = setup({ native: true });
  assert.equal(nativeFullscreen(t.stage, t.doc), true);
  assert.equal(t.button.attrs['aria-label'], 'Full screen');
  assert.match(t.button.innerHTML, /<svg/);
  t.button.listeners.click({ detail: 1 });
  await new Promise(r => setTimeout(r));
  assert.equal(t.doc.fullscreenElement, t.stage);
  assert.equal(t.button.attrs['aria-label'], 'Exit full screen');
  assert.equal(t.home.hidden, false, 'a way back to the Arcade stays visible');
  assert.equal(t.frame.focused, true, 'a tap hands keys to the game');
  assert.equal(t.stage.classList.contains('game-fs-cover'), false);
  t.button.listeners.click({ detail: 0 });
  await new Promise(r => setTimeout(r));
  assert.equal(t.doc.fullscreenElement, null);
  assert.equal(t.button.attrs['aria-label'], 'Full screen');
  assert.equal(t.home.hidden, true);
});

test('no Fullscreen API (iPhone Safari): the stage covers the window, Esc or the button exits', async () => {
  const t = setup({ native: false });
  assert.equal(nativeFullscreen(t.stage, t.doc), false);
  await t.api.enter();
  assert.equal(t.stage.classList.contains('game-fs-cover'), true);
  assert.equal(t.doc.documentElement.classList.contains('game-fs-lock'), true);
  assert.equal(t.button.attrs['aria-label'], 'Exit full screen');
  let prevented = false;
  t.docListeners.keydown({ key: 'Escape', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(t.stage.classList.contains('game-fs-cover'), false);
  assert.equal(t.doc.documentElement.classList.contains('game-fs-lock'), false);
  assert.equal(t.win.scrolled, 420, 'returns to the same place on the page');
  await t.api.enter();
  t.button.listeners.click({ detail: 1 });
  assert.equal(t.api.isActive(), false);
});

test('a rejected full screen request falls back to covering the window', async () => {
  const t = setup({ native: true });
  t.stage.requestFullscreen = async () => { throw new Error('denied'); };
  await t.api.enter();
  assert.equal(t.stage.classList.contains('game-fs-cover'), true);
});

test('all three Arcade games carry the toggle on their stage', () => {
  for (const [path, id] of [['games/archemancy/index.html', 'archemancy-play'], ['games/mana-legends/index.html', 'mana-legends-play'], ['games/austin-below/index.html', 'austin-below-play'], ['games/graftbound.html', 'gb-play']]) {
    const html = read(path);
    assert.match(html, new RegExp(`id="${id}"[^>]*data-game-fullscreen>\\s*<div class="game-fs-bar"><a class="game-fs-home" href="/games" hidden>[^<]+</a><button class="game-fs-button" type="button" aria-label="Full screen"`), path);
    assert.match(html, /<script type="module" src="\/games\/game-fullscreen\.js"><\/script>/, path);
    assert.match(html, /<link rel="stylesheet" href="\/games\/game-fullscreen\.css">/, path);
  }
  const css = read('games/game-fullscreen.css');
  assert.match(css, /\.game-fs-cover\{position:fixed;inset:0/);
  assert.match(css, /html\.game-fs-lock \.gb-wide-stage\{transform:none/);
});
