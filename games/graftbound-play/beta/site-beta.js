// The Lab bundle stays byte-identical. This is the website-only unranked boot and navigation layer.
import { protectLegacySaves, RELEASE_MARKER } from './site-save-guard.js';

const state = document.documentElement.dataset;
const parentOrigin = location.origin;
function notify(status) {
  state.siteBetaState = status;
  if (window.parent !== window) window.parent.postMessage({ type: 'dc-gb-beta-state', status }, parentOrigin);
}
function fail(message) {
  const p = document.createElement('p');
  p.textContent = message;
  document.getElementById('loading').replaceChildren(p);
  notify('blocked');
}
function updateUI() {
  for (const link of document.querySelectorAll('a.lab-home-link,a.lab-menu-link')) {
    if (link.getAttribute('href') !== '/games') link.setAttribute('href','/games');
    link.target = '_top';
    link.setAttribute('aria-label','Back to the Deep Cuts Arcade');
    if (link.textContent !== '← Back to Arcade') link.textContent = '← Back to Arcade';
  }
  for (const button of document.querySelectorAll('button[data-a="ranked"]')) button.remove();
  if (window.__LC?.battle && document.querySelector('#screen .title-wrap') && state.siteBetaState !== 'ready') notify('ready');
  else if (!document.getElementById('nogl').hidden && state.siteBetaState !== 'blocked') notify('blocked');
}
async function boot() {
  notify('loading');
  let storage = null;
  try { storage = window.localStorage; storage.getItem(RELEASE_MARKER); }
  catch { storage = null; } // Lab's memory-only fallback handles unavailable storage.
  if (storage) {
    try { protectLegacySaves(storage); }
    catch { fail('Your existing adventure could not be backed up safely. Free browser storage and reload before continuing. No existing save was removed.'); return; }
  }
  const observer = new MutationObserver(updateUI);
  for (const id of ['screen','modal']) observer.observe(document.getElementById(id), {childList:true,subtree:true});
  observer.observe(document.getElementById('nogl'), {attributes:true,attributeFilter:['hidden']});
  try { await import('./client/game.62fdfdd11bc9.js'); updateUI(); }
  catch { fail('GRAFTBOUND could not load. Refresh to retry.'); }
}
boot();
