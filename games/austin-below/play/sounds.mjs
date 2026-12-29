// Soft, short tones made in the browser. Off with one button, remembered per browser.
const KEY = 'game-lab:austin-below:sound';
const NOTES = {
  lease: [[659, .12]],
  month: [[523, .1], [659, .14]],
  star: [[523, .09], [659, .09], [784, .18]],
  award: [[587, .1], [740, .1], [880, .22]],
  warn: [[330, .2]],
  demolish: [[196, .12], [147, .34]],
};
let context = null;
let on = true;
try { on = localStorage.getItem(KEY) !== 'off'; } catch { /* Storage may be disabled. */ }

export const soundOn = () => on;

export function setSound(value) {
  on = value;
  try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* Storage may be disabled. */ }
}

export function play(name) {
  if (!on || !NOTES[name] || typeof AudioContext === 'undefined') return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume();
    let at = context.currentTime + .01;
    for (const [frequency, length] of NOTES[name]) {
      const tone = context.createOscillator();
      const gain = context.createGain();
      tone.type = 'sine';
      tone.frequency.value = frequency;
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(.06, at + .02);
      gain.gain.exponentialRampToValueAtTime(.0001, at + length + .2);
      tone.connect(gain).connect(context.destination);
      tone.start(at);
      tone.stop(at + length + .25);
      at += length;
    }
  } catch { /* Audio is optional. */ }
}
