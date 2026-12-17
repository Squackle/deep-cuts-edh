// Victory celebrations (quality batch 4): each earned star slams in with a burst of gold sparks, and a win rains
// confetti in the five mana colours. DOM-only and short-lived; skipped entirely under reduced motion.
const COLORS = ['#f6e7b0', '#77b9e6', '#ac8ac3', '#ed8b65', '#9bc889', '#f6c945'];
const reduced = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

export function sparkPlan(count, seed = 1) {
 let s = seed >>> 0 || 1;
 const r = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
 return Array.from({length: count}, (_, i) => ({
  angle: (i / count) * 360 + r() * 18, dist: 38 + r() * 46, size: 4 + r() * 5, delay: r() * 60, color: COLORS[(i + (r() * 6 | 0)) % COLORS.length]
 }));
}

export function starBurst(el, seed = 1) {
 if (!el || reduced()) return 0;
 el.classList.remove('slam'); void el.offsetWidth; el.classList.add('slam');
 const host = el.ownerDocument;
 const plan = sparkPlan(14, seed);
 for (const p of plan) {
  const s = host.createElement('i');
  s.className = 'star-spark';
  s.style.cssText = `--a:${p.angle}deg;--d:${p.dist}px;--s:${p.size}px;--c:${p.color};animation-delay:${p.delay}ms`;
  el.append(s);
  setTimeout(() => s.remove(), 900 + p.delay);
 }
 return plan.length;
}

export function confetti(container, count = 70, seed = 7) {
 if (!container || reduced()) return 0;
 const host = container.ownerDocument, layer = host.createElement('div');
 layer.className = 'confetti';
 const plan = sparkPlan(count, seed);
 plan.forEach((p, i) => {
  const c = host.createElement('i');
  c.style.cssText = `--x:${(i * 37 % 100)}%;--c:${p.color};--r:${p.angle * 3}deg;--t:${1.8 + p.dist / 60}s;animation-delay:${p.delay * 6}ms;width:${p.size + 2}px;height:${p.size * 1.6}px`;
  layer.append(c);
 });
 container.append(layer);
 setTimeout(() => layer.remove(), 4200);
 return count;
}
