// No score API, profile identity or replay messages: only a bounded, same-origin readiness signal.
const frame = document.getElementById('graftboundGame');
const status = document.getElementById('frameStatus');
const origin = new URL(frame.src, location.href).origin;
if (origin !== location.origin) throw new Error('GRAFTBOUND must be first-party');
let ready = false;
const apply = value => {
  if (value === 'ready') { ready = true; status.hidden = true; }
  else if (value === 'blocked') { ready = false; status.hidden = false; status.textContent = 'The game could not start. See the game window for details, or reload and try a current WebGL2 browser.'; }
};
window.addEventListener('message', event => {
  if (event.source !== frame.contentWindow || event.origin !== origin || event.data?.type !== 'dc-gb-beta-state') return;
  apply(event.data.status);
});
function readFrame() {
  try { apply(frame.contentDocument?.documentElement?.dataset.siteBetaState); } catch { /* non-same-origin never accepted */ }
}
frame.addEventListener('load', readFrame);
readFrame();
setTimeout(() => {
  readFrame();
  if (!ready && status.textContent.startsWith('Loading')) status.textContent = 'Still loading GRAFTBOUND. Keep the page open, or refresh if the game does not appear.';
}, 25000);
