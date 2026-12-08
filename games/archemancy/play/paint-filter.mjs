// Painterly finish for the static battlefield (cosmetic only).
// The terrain is drawn as crisp vector shapes first. This pass re-paints it with brush dabs that sample the
// colour underneath, then grades it with the warm evening light of the painted title screen, so the battle
// sits in the same world as the menus. Units, towers and effects are drawn later on other canvases and stay crisp.
//
// Method (a simple form of Hertzmann's "painterly rendering with curved brush strokes"):
// 1. Measure edges on a coarse grid (luminance gradient).
// 2. Lay a coat of broad dabs everywhere, each oriented along the local edge so strokes follow forms.
// 3. Lay a second coat of small dabs only where edges are strong, so the road, pads and props stay readable.
// 4. Grade: warm key light from the top-left, cool shade at the lower right, a little evening haze.

const lum = (d, i) => d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114;

// Pure helpers are exported for tests.
export function brushPlan(width, height, unit, seed = 9127) {
 let s = seed >>> 0;
 const random = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
 // Dab spacing follows the board scale, with a floor that caps the work at roughly 35k broad and 110k fine dabs
 // so phones repaint quickly on resize.
 const coarse = Math.max(2.5, unit * 2.4, Math.sqrt(width * height / 35000)), fine = Math.max(1.4, unit * 1.2, Math.sqrt(width * height / 110000));
 return {random, coarse, fine, cols: Math.ceil(width / coarse), rows: Math.ceil(height / coarse)};
}

export function gradeStops(season) {
 // Warm gold light and blue-violet shade, as in the river keep painting. Winter is cooler, embers hotter.
 if (season === 'winter') return {light: 'rgba(255,236,210,.20)', shade: 'rgba(40,60,110,.20)', haze: 'rgba(230,240,255,.06)'};
 if (season === 'ember') return {light: 'rgba(255,170,90,.18)', shade: 'rgba(60,10,30,.26)', haze: 'rgba(255,140,80,.05)'};
 if (season === 'autumn') return {light: 'rgba(255,200,120,.22)', shade: 'rgba(60,30,60,.22)', haze: 'rgba(255,220,170,.05)'};
 return {light: 'rgba(255,214,140,.22)', shade: 'rgba(28,40,80,.22)', haze: 'rgba(255,236,200,.05)'};
}

export function paintify(ctx, {unit = 1, season = 'summer', grade = true, origin = [0, 0], map = [1000, 600]} = {}) {
 const canvas = ctx.canvas;
 const W = canvas.width, H = canvas.height;
 if (!W || !H || typeof ctx.getImageData !== 'function') return false;
 // Richer pigment first: the painting is more saturated and contrasty than flat vector fills.
 if ('filter' in ctx && grade) {
  try {
   const copy = new OffscreenCanvas(W, H), c2 = copy.getContext('2d');
   c2.drawImage(canvas, 0, 0);
   ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'copy';
   ctx.filter = 'saturate(1.22) contrast(1.08)'; ctx.drawImage(copy, 0, 0); ctx.restore();
  } catch {}
 }
 let img;
 try { img = ctx.getImageData(0, 0, W, H); } catch { return false; }
 const d = img.data;
 const plan = brushPlan(W, H, unit);
 const {random, coarse, fine} = plan;
 const at = (x, y) => ((Math.min(H - 1, Math.max(0, y | 0)) * W) + Math.min(W - 1, Math.max(0, x | 0))) * 4;
 // Edge field on a coarse grid.
 const step = Math.max(2, coarse / 2 | 0);
 const gw = Math.ceil(W / step), gh = Math.ceil(H / step);
 const mag = new Float32Array(gw * gh), ang = new Float32Array(gw * gh);
 for (let gy = 0; gy < gh; gy++) for (let gx = 0; gx < gw; gx++) {
  const x = gx * step, y = gy * step;
  const dx = lum(d, at(x + step, y)) - lum(d, at(x - step, y));
  const dy = lum(d, at(x, y + step)) - lum(d, at(x, y - step));
  mag[gy * gw + gx] = Math.hypot(dx, dy);
  ang[gy * gw + gx] = Math.atan2(dy, dx) + Math.PI / 2; // stroke runs along the edge
 }
 const field = (x, y) => { const k = Math.min(gh - 1, y / step | 0) * gw + Math.min(gw - 1, x / step | 0); return [mag[k], ang[k]]; };
 const dab = (x, y, r, alpha, jitter) => {
  const i = at(x, y);
  if (d[i + 3] < 250) return; // never paint over holes (the outskirts canvas leaves the board area empty)
  const [m, a] = field(x, y);
  const v = 1 + (random() - .5) * jitter, t = (random() - .5) * jitter * 60; // value and warm/cool shift
  ctx.fillStyle = `rgba(${Math.max(0, Math.min(255, d[i] * v + t)) | 0},${Math.max(0, Math.min(255, d[i + 1] * v)) | 0},${Math.max(0, Math.min(255, d[i + 2] * v - t)) | 0},${alpha})`;
  ctx.beginPath();
  // Flat areas get rounder, randomly turned dabs; edges get long strokes that follow the form.
  const flat = m < 18;
  ctx.ellipse(x, y, r * (flat ? 1.25 : 1.9), r * (flat ? .8 : .55), flat ? random() * Math.PI : a, 0, Math.PI * 2);
  ctx.fill();
 };
 ctx.save();
 ctx.setTransform(1, 0, 0, 1, 0, 0);
 // Coat 1: broad strokes, skipped on strong edges so outlines are not smeared.
 for (let y = 0; y < H; y += coarse) for (let x = 0; x < W; x += coarse) {
  const px = x + (random() - .5) * coarse, py = y + (random() - .5) * coarse;
  if (field(px, py)[0] > 45) continue;
  dab(px, py, coarse * .7, .62, .16);
 }
 // Coat 2: small strokes along edges keep shapes crisp enough to read.
 for (let y = 0; y < H; y += fine) for (let x = 0; x < W; x += fine) {
  const px = x + (random() - .5) * fine, py = y + (random() - .5) * fine;
  const m = field(px, py)[0];
  if (m < 26 || random() > .55) continue;
  dab(px, py, fine * .75, .5, .08);
 }
 if (grade) {
  // Gradients live in map units so the board and the outskirts canvas grade identically across their seam.
  const g = gradeStops(season);
  const [ox, oy] = origin, [mw, mh] = map;
  const X = x => ox + x * unit, Y = y => oy + y * unit;
  ctx.globalCompositeOperation = 'soft-light';
  let rg = ctx.createRadialGradient(X(-120), Y(-160), 0, X(-120), Y(-160), unit * Math.hypot(mw, mh) * 1.25);
  rg.addColorStop(0, g.light.replace(/[\d.]+\)$/, '.75)'));
  rg.addColorStop(.55, g.light);
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  // Cool shade away from the light.
  ctx.globalCompositeOperation = 'multiply';
  rg = ctx.createLinearGradient(X(0), Y(0), X(mw * 1.1), Y(mh * 1.1));
  rg.addColorStop(0, 'rgba(255,255,255,0)');
  rg.addColorStop(.5, 'rgba(255,255,255,0)');
  rg.addColorStop(1, g.shade);
  ctx.fillStyle = rg; ctx.fillRect(0, 0, W, H);
  // Cloud shadows and sunlit glades: big soft patches of cool shade and warm light, fixed in map units,
  // like the dappled light across the valley in the title painting.
  let cs = 7741;
  const cr = () => { cs = (Math.imul(cs, 1664525) + 1013904223) >>> 0; return cs / 4294967296; };
  for (let k = 0; k < 9; k++) {
   const x = X(-150 + cr() * (mw + 300)), y = Y(-100 + cr() * (mh + 200)), r = unit * (110 + cr() * 140), sunny = k % 3 === 0;
   ctx.globalCompositeOperation = sunny ? 'soft-light' : 'multiply';
   const cg = ctx.createRadialGradient(x, y, 0, x, y, r);
   cg.addColorStop(0, sunny ? 'rgba(255,225,150,.45)' : g.shade.replace(/[\d.]+\)$/, '.16)'));
   cg.addColorStop(1, sunny ? 'rgba(255,225,150,0)' : 'rgba(255,255,255,0)');
   ctx.fillStyle = cg; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Atmospheric haze lifts the blacks slightly, like the painting's evening air.
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = g.haze; ctx.fillRect(0, 0, W, H);
 }
 ctx.restore();
 return true;
}
