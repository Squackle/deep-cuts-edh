// Shape fields for the low-poly figures: a signed-distance description of each
// part a recipe places. The figure builder uses them to delete triangles buried
// inside other parts and to find where a face's surface is. (Until 2.6 they were
// also meshed into one smooth sculpted surface; 2.7's low-poly look replaced that.)
// Pure math with no three.js or DOM, and deterministic.

// ----- small vector helpers -----
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const len2 = (x, y) => Math.sqrt(x * x + y * y);
const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);

// Euler XYZ (three.js default order) to a 3x3 rotation matrix, row-major.
function rotation([ax, ay, az]) {
  const a = Math.cos(ax), b = Math.sin(ax), c = Math.cos(ay), d = Math.sin(ay), e = Math.cos(az), f = Math.sin(az);
  const ae = a * e, af = a * f, be = b * e, bf = b * f;
  return [
    c * e, -c * f, d,
    af + be * d, ae - bf * d, -b * c,
    bf - ae * d, be + af * d, a * c,
  ];
}

// ----- primitive distance functions, in the primitive's own space -----
// Shapes follow three.js geometry conventions so a part sculpts where its mesh
// version would have been drawn.
function sdCappedCone(px, py, pz, h, r1, r2) {
  // Cone along y from y=-h (radius r1) to y=+h (radius r2). Inigo Quilez's formula.
  const qx = len2(px, pz), qy = py;
  const k1x = r2, k1y = h, k2x = r2 - r1, k2y = 2 * h;
  const cax = qx - Math.min(qx, qy < 0 ? r1 : r2), cay = Math.abs(qy) - h;
  const k2d = k2x * k2x + k2y * k2y;
  const t = clamp(((k1x - qx) * k2x + (k1y - qy) * k2y) / k2d, 0, 1);
  const cbx = qx - k1x + k2x * t, cby = qy - k1y + k2y * t;
  const s = cbx < 0 && cay < 0 ? -1 : 1;
  return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby));
}
function sdRoundCone(px, py, pz, ax, ay, az, bx, by, bz, r1, r2) {
  // Capsule whose radius runs from r1 at a to r2 at b. Inigo Quilez's formula.
  const bax = bx - ax, bay = by - ay, baz = bz - az;
  const l2 = bax * bax + bay * bay + baz * baz;
  if (l2 < 1e-12) return len3(px - ax, py - ay, pz - az) - Math.max(r1, r2);
  const rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
  const pax = px - ax, pay = py - ay, paz = pz - az;
  const y = pax * bax + pay * bay + paz * baz, z = y - l2;
  const xx = pax * l2 - bax * y, xy = pay * l2 - bay * y, xz = paz * l2 - baz * y;
  const x2 = xx * xx + xy * xy + xz * xz, y2 = y * y * l2, z2 = z * z * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(z) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(y) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + y * rr) * il2 - r1;
}
function sdPolygon2(px, py, pts) {
  // Signed distance to a closed 2D polygon (pts as flat [x0,y0,x1,y1,...]).
  const n = pts.length / 2;
  let d = (px - pts[0]) ** 2 + (py - pts[1]) ** 2, s = 1;
  for (let i = 0, j = n - 1; i < n; j = i, i++) {
    const vix = pts[i * 2], viy = pts[i * 2 + 1], vjx = pts[j * 2], vjy = pts[j * 2 + 1];
    const ex = vjx - vix, ey = vjy - viy, wx = px - vix, wy = py - viy;
    const t = clamp((wx * ex + wy * ey) / (ex * ex + ey * ey || 1), 0, 1);
    const bx = wx - ex * t, by = wy - ey * t;
    d = Math.min(d, bx * bx + by * by);
    const c1 = py >= viy, c2 = py < vjy, c3 = ex * wy > ey * wx;
    if ((c1 && c2 && c3) || (!c1 && !c2 && !c3)) s = -s;
  }
  return s * Math.sqrt(d);
}

// Local distance for a shape descriptor. Descriptors come from the figure
// builder's primitive helpers (see figures.mjs `prim`).
export function shapeDistance(shape, x, y, z) {
  switch (shape.kind) {
    case 'sphere': return len3(x, y, z) - shape.r;
    case 'capsule': { const h = shape.len / 2; const cy = clamp(y, -h, h); return len3(x, y - cy, z) - shape.r; }
    case 'cyl': return sdCappedCone(x, y, z, shape.h / 2, shape.rb, shape.rt) - shape.round;
    case 'cone': return sdCappedCone(x, y, z, shape.h / 2, shape.r, shape.r * .04);
    case 'box': {
      const rr = shape.round;
      const qx = Math.abs(x) - shape.w / 2 + rr, qy = Math.abs(y) - shape.h / 2 + rr, qz = Math.abs(z) - shape.d / 2 + rr;
      return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - rr;
    }
    case 'dome': return Math.max(len3(x, y, z) - shape.r, shape.cut - y);
    case 'lathe': return sdPolygon2(len2(x, z), y, shape.poly);
    case 'torus': return len2(len2(x, y) - shape.r, z) - shape.t;
    case 'gem': return (Math.abs(x) + Math.abs(y) + Math.abs(z) - shape.r) * .57735;
    case 'tube': {
      const p = shape.path; let d = Infinity;
      for (let i = 0; i + 4 < p.length; i += 4) d = Math.min(d, sdRoundCone(x, y, z, p[i], p[i + 1], p[i + 2], p[i + 4], p[i + 5], p[i + 6], p[i + 3], p[i + 7]));
      return d;
    }
  }
  return Infinity;
}

// Rough size of a shape: radius of a sphere around its local origin that holds it,
// and its thinnest dimension (thin parts are drawn as plain meshes instead).
export function shapeExtent(shape) {
  switch (shape.kind) {
    case 'sphere': return { reach: shape.r, thin: shape.r };
    case 'capsule': return { reach: shape.len / 2 + shape.r, thin: shape.r };
    case 'cyl': { const r = Math.max(shape.rt, shape.rb); return { reach: len2(r, shape.h / 2) + shape.round, thin: Math.min(Math.max(shape.rt, shape.rb), shape.h / 2) }; }
    case 'cone': return { reach: len2(shape.r, shape.h / 2), thin: Math.min(shape.r, shape.h / 2) * .7 };
    case 'box': return { reach: len3(shape.w, shape.h, shape.d) / 2, thin: Math.min(shape.w, shape.h, shape.d) / 2 };
    case 'dome': return { reach: shape.r, thin: Math.min(shape.r, (shape.r - shape.cut) / 2) };
    case 'lathe': { let reach = 0, wide = 0; for (let i = 0; i < shape.poly.length; i += 2) { reach = Math.max(reach, len2(shape.poly[i], shape.poly[i + 1])); wide = Math.max(wide, shape.poly[i]); } return { reach, thin: wide }; }
    case 'torus': return { reach: shape.r + shape.t, thin: shape.t };
    case 'gem': return { reach: shape.r, thin: shape.r * .5 };
    case 'tube': { let reach = 0, thin = Infinity; const p = shape.path; for (let i = 0; i < p.length; i += 4) { reach = Math.max(reach, len3(p[i], p[i + 1], p[i + 2]) + p[i + 3]); thin = Math.min(thin, Math.max(p[i + 3], .001)); } return { reach, thin: Math.max(thin, p[3] * .6) }; }
  }
  return { reach: 1, thin: 0 };
}

// A placed part: shape, transform (position, Euler rotation, scale), and paint.
export function placePart(shape, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], color = [1, 1, 1], grade = .22, blend = null, shine = 0 } = {}) {
  const sc = typeof s === 'number' ? [s, s, s] : s;
  const m = rotation(r);
  const ext = shapeExtent(shape);
  const maxS = Math.max(sc[0], sc[1], sc[2]), minS = Math.min(sc[0], sc[1], sc[2]);
  return {
    shape, m, p, s: sc, minS, color, grade, shine, blend,
    reach: ext.reach * maxS, thin: ext.thin * minS,
    low: Infinity, high: -Infinity,
  };
}

// Distance from a bone-space point to a placed part.
function partDistance(part, x, y, z) {
  const dx = x - part.p[0], dy = y - part.p[1], dz = z - part.p[2];
  const m = part.m;
  // Inverse rotation = transpose; then undo scale.
  const lx = (m[0] * dx + m[3] * dy + m[6] * dz) / part.s[0];
  const ly = (m[1] * dx + m[4] * dy + m[7] * dz) / part.s[1];
  const lz = (m[2] * dx + m[5] * dy + m[8] * dz) / part.s[2];
  return shapeDistance(part.shape, lx, ly, lz) * part.minS;
}


// Polynomial smooth minimum: blends two surfaces over a band of width k.
function smin(a, b, k) {
  if (k <= 0) return a < b ? a : b;
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * .25;
}

// The blended surface's distance at a point (exact, no grid).
export function fieldAt(parts, x, y, z, blend = .035) {
  let f = 1e3;
  for (const part of parts) f = smin(f, partDistance(part, x, y, z), part.blend ?? blend);
  return f;
}

// Where a ray from (x, y, far in front) first meets the surface: the z of the
// face at that point, so painted-on details (eyes, brows, mouths) sit on the
// sculpted skin however the face was shaped. Null if the ray misses.
export function surfaceZ(parts, x, y, { from = 1, to = -1, blend = .035 } = {}) {
  let z = from;
  for (let i = 0; i < 96 && z > to; i++) {
    const d = fieldAt(parts, x, y, z, blend);
    if (d < 1e-4) return z;
    z -= Math.max(d * .9, 1e-4);
  }
  return null;
}
