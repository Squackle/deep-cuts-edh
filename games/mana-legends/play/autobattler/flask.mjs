// The mana flask in the HUD: a round glass flask whose liquid shows your mana.
// The surface is a row of springs (a 1D wave), so a drop of mana landing on it
// sends ripples that travel, bounce off the glass and settle, and the whole
// body sloshes when the level jumps. Marks on the glass show the interest
// steps. Pure canvas 2D; idle when still, so it costs nothing between changes.

const COLUMNS = 24;

export function makeFlask(canvas, { capacity = 20, step = 10, reducedMotion = () => false } = {}) {
  const ctx = canvas.getContext('2d');
  const height = new Float32Array(COLUMNS), speed = new Float32Array(COLUMNS);
  let level = 0, target = 0, tilt = 0, tiltSpeed = 0, frame = 0, last = 0, glow = 0;
  const bubbles = [];
  let size = { w: 0, h: 0, ratio: 1 };

  function measure() {
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.min(2, globalThis.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(rect.width * ratio)), h = Math.max(1, Math.round(rect.height * ratio));
    if (w !== size.w || h !== size.h) { canvas.width = w; canvas.height = h; size = { w, h, ratio }; }
  }

  // Flask geometry in canvas pixels: a round body and a short neck.
  function shape() {
    const { w, h } = size;
    const r = Math.min(w * .46, h * .36);
    const cx = w / 2, cy = h - r - h * .04;
    const neck = { half: r * .36, top: h * .06, bottom: cy - r * .82 };
    return { r, cx, cy, neck };
  }
  function bodyPath(g, inset = 0) {
    const { r, cx, cy, neck } = g;
    const rr = r - inset, nh = neck.half - inset;
    const a = Math.asin(Math.min(.99, nh / rr));
    ctx.beginPath();
    ctx.moveTo(cx - nh, neck.top + inset);
    ctx.lineTo(cx - nh, cy - Math.cos(a) * rr);
    ctx.arc(cx, cy, rr, -Math.PI / 2 - a, -Math.PI / 2 + a, true);
    ctx.lineTo(cx + nh, neck.top + inset);
    ctx.closePath();
  }
  // Liquid height for a fill fraction: the body fills first, then the neck.
  function surfaceY(g, fill) {
    const { r, cy, neck } = g;
    const bottom = cy + r * .94, top = neck.bottom + (neck.top - neck.bottom) * .35;
    return bottom + (top - bottom) * Math.max(0, Math.min(1, fill));
  }

  // fresh: read the canvas size from layout. Frames inside one animation skip
  // it, so the flask never forces a layout while the HUD is changing.
  function draw(fresh = true) {
    if (fresh || size.w < 8 || size.h < 8) measure();
    // Hidden (menus) or too small to hold a flask: nothing to draw yet. The
    // next set() or drop() after the HUD returns draws it.
    if (size.w < 8 || size.h < 8) return;
    const g = shape();
    const { w, h, ratio } = size;
    ctx.clearRect(0, 0, w, h);
    // Glow when the flask holds enough for full interest.
    if (glow > .01) {
      const halo = ctx.createRadialGradient(g.cx, g.cy, g.r * .4, g.cx, g.cy, g.r * 1.5);
      halo.addColorStop(0, 'rgba(110,190,255,' + (.45 * glow) + ')');
      halo.addColorStop(1, 'rgba(110,190,255,0)');
      ctx.fillStyle = halo;
      ctx.fillRect(0, 0, w, h);
    }
    // Glass back.
    bodyPath(g);
    ctx.fillStyle = 'rgba(12,28,52,.78)';
    ctx.fill();
    // Liquid, clipped to the inside of the glass.
    ctx.save();
    bodyPath(g, 1.5 * ratio);
    ctx.clip();
    const base = surfaceY(g, level);
    const left = g.cx - g.r, span = g.r * 2;
    const wave = i => base + height[i] * g.r * .16 + tilt * (i / (COLUMNS - 1) - .5) * g.r * .9;
    ctx.beginPath();
    ctx.moveTo(left, h);
    for (let i = 0; i < COLUMNS; i++) ctx.lineTo(left + span * i / (COLUMNS - 1), wave(i));
    ctx.lineTo(left + span, h);
    ctx.closePath();
    const liquid = ctx.createLinearGradient(0, base - g.r * .2, 0, g.cy + g.r);
    liquid.addColorStop(0, '#8fe0ff');
    liquid.addColorStop(.25, '#3f9dff');
    liquid.addColorStop(1, '#1b3fb8');
    ctx.fillStyle = liquid;
    ctx.fill();
    // A bright meniscus line along the surface.
    ctx.beginPath();
    for (let i = 0; i < COLUMNS; i++) { const x = left + span * i / (COLUMNS - 1), y = wave(i); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
    ctx.strokeStyle = 'rgba(220,248,255,.9)';
    ctx.lineWidth = 1.4 * ratio;
    ctx.stroke();
    for (const b of bubbles) {
      ctx.beginPath();
      ctx.arc(b.x * w, b.y * h, b.r * ratio, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(220,248,255,' + (.5 * b.life) + ')';
      ctx.fill();
    }
    ctx.restore();
    // Interest marks: one per step up to capacity.
    ctx.strokeStyle = 'rgba(255,219,145,.75)';
    ctx.lineWidth = 1.2 * ratio;
    for (let m = step; m < capacity + .5; m += step) {
      const y = surfaceY(g, m / capacity);
      const half = Math.sqrt(Math.max(0, g.r * g.r - (y - g.cy) ** 2));
      const x0 = y < g.neck.bottom ? g.cx - g.neck.half : g.cx - half;
      ctx.beginPath(); ctx.moveTo(x0 + 1.5 * ratio, y); ctx.lineTo(x0 + 6 * ratio, y); ctx.stroke();
    }
    // Glass outline, a highlight and the cork.
    bodyPath(g);
    ctx.strokeStyle = 'rgba(215,236,255,.9)';
    ctx.lineWidth = 1.6 * ratio;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, g.r * .72, Math.PI * 1.08, Math.PI * 1.42);
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = 2 * ratio;
    ctx.stroke();
    ctx.fillStyle = '#b8864a';
    ctx.fillRect(g.cx - g.neck.half * 1.15, 0, g.neck.half * 2.3, g.neck.top + 1.5 * ratio);
  }

  function energy() {
    let e = Math.abs(tilt) + Math.abs(tiltSpeed) + Math.abs(target - level) * 4 + bubbles.length;
    for (let i = 0; i < COLUMNS; i++) e += Math.abs(height[i]) + Math.abs(speed[i]);
    return e;
  }
  function step(dt) {
    level += (target - level) * Math.min(1, dt * 7);
    // Every column springs back to rest and pulls on its neighbors.
    for (let i = 0; i < COLUMNS; i++) speed[i] += (-height[i] * 90 - speed[i] * 3.2) * dt;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < COLUMNS; i++) {
        const l = i ? height[i - 1] : height[i], r = i < COLUMNS - 1 ? height[i + 1] : height[i];
        speed[i] += (l + r - 2 * height[i]) * 260 * dt;
      }
    }
    for (let i = 0; i < COLUMNS; i++) height[i] += speed[i] * dt;
    tiltSpeed += (-tilt * 38 - tiltSpeed * 2.4) * dt;
    tilt += tiltSpeed * dt;
    for (const b of bubbles) { b.y -= b.v * dt; b.x += Math.sin(b.y * 40) * dt * .02; b.life -= dt * .9; }
    for (let i = bubbles.length - 1; i >= 0; i--) if (bubbles[i].life <= 0) bubbles.splice(i, 1);
    glow += ((target >= 1 ? 1 : 0) - glow) * Math.min(1, dt * 4);
  }
  function loop(time) {
    const first = !last;
    const dt = Math.min(.033, last ? (time - last) / 1000 : .016);
    last = time;
    step(dt);
    draw(first);
    if (energy() > .004) frame = requestAnimationFrame(loop);
    else { frame = 0; last = 0; for (let i = 0; i < COLUMNS; i++) { height[i] = 0; speed[i] = 0; } tilt = tiltSpeed = 0; level = target; draw(); }
  }
  function wake() {
    if (reducedMotion()) { level = target; glow = target >= 1 ? 1 : 0; height.fill(0); speed.fill(0); tilt = tiltSpeed = 0; bubbles.length = 0; draw(); return; }
    if (!frame) frame = requestAnimationFrame(loop);
  }

  return {
    // Set the mana shown. A rise or fall sloshes the liquid a little.
    set(mana, { quiet = false } = {}) {
      const next = Math.max(0, Math.min(1.08, mana / capacity));
      if (!quiet && Math.abs(next - target) > 1e-3) tiltSpeed += (next > target ? 1.6 : -2.2) * (Math.random() < .5 ? -1 : 1);
      target = next;
      if (quiet) level = target;
      wake();
    },
    // A drop of mana lands at a point across the surface (0 left .. 1 right).
    drop(at = .5, strength = 1) {
      const i = Math.max(0, Math.min(COLUMNS - 1, Math.round(at * (COLUMNS - 1))));
      speed[i] += 7 * strength;
      if (i) speed[i - 1] += 4 * strength;
      if (i < COLUMNS - 1) speed[i + 1] += 4 * strength;
      tiltSpeed += (at - .5) * 3 * strength;
      for (let k = 0; k < 3; k++) bubbles.push({ x: .38 + Math.random() * .24, y: .9, r: 1 + Math.random() * 1.3, v: .25 + Math.random() * .3, life: 1 });
      wake();
    },
    redraw() { draw(); },
    get level() { return target * capacity; },
  };
}
