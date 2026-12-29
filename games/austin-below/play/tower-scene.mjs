import { COLORS, FOOTPRINTS } from './districts.mjs';
import { LIVERY } from './livery.mjs';
import { hourOf, rushOf } from './tower-ops.mjs';
import { freeRuns, wings } from './units.mjs';
import { createPeople } from './tower-people.mjs';

// A side cutaway of one tower: units side by side on each floor either side of a lift core, a
// lobby on the street, a garage with a real driveway under the left half and the metro station
// under the right half. Everything shares one human scale: a floor is ~3.7 m, a person ~1.7 m.

const ROOMS = {
  apartments: { wall: '#789184', dark: '#475e5a', floor: '#8e8269', glow: '#f5d4a0', accent: '#a36e56' },
  offices: { wall: '#6a8695', dark: '#405965', floor: '#788b89', glow: '#d4ebed', accent: '#3f5c6a' },
  retail: { wall: '#a77b63', dark: '#754f44', floor: '#a18c75', glow: '#fad0a2', accent: '#d9925f' },
  hotel: { wall: '#8a7896', dark: '#5a4b66', floor: '#8f7f86', glow: '#f2d6f0', accent: '#7a5f74' },
  condos: { wall: '#7f9a86', dark: '#4b6258', floor: '#9a7b5c', glow: '#fbe3b0', accent: '#5e7d69' },
  affordable: { wall: '#9a9670', dark: '#666245', floor: '#8e8269', glow: '#f5dca0', accent: '#7d7650' },
};
const HOMES = new Set(['apartments', 'condos', 'affordable']);
const SKIN = ['#f1c9a5', '#d9a47c', '#a8714f', '#7a4f36', '#e8b894'];
const SHIRTS = ['#e5b582', '#b4d1b3', '#e19e88', '#9ebdda', '#d5aec5', '#e8d58f', '#8fb5a8', '#c7c2b4', '#d68f6e', '#7f9cc2'];
const PANTS = ['#33464f', '#4b5157', '#5d4c43', '#2c3a52', '#6d6a5f', '#3e4f45'];
const HAIR = ['#2b2220', '#5a3d2b', '#8a6440', '#1e1c1c', '#b9a27a', '#6b6b6b'];
const CARS = ['#c98f6a', '#7ea4b8', '#d8cfa9', '#9a8fb3', '#8fb39a', '#b8b8b2', '#a8645a'];
const AWNINGS = ['#d9925f', '#6f9e8f', '#c76b5e', '#7d8fc0', '#d6b25c'];
const SKY = {
  night: ['#0d1922', '#1a2b36', '#33434a'],
  dusk: ['#243b49', '#616f6a', '#c09676'],
  day: ['#5f8ea3', '#94b6bb', '#d9d4b6'],
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const noise = seed => {
  const value = Math.sin(seed * 78.231) * 8702.933;
  return value - Math.floor(value);
};
const bump = (h, a, b, edge = .75) => (h >= a && h <= b ? 1 : h < a ? clamp(1 - (a - h) / edge, 0, 1) : clamp(1 - (h - b) / edge, 0, 1));

function mix(a, b, k) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - k) + ((pb >> s) & 255) * k);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}

function surface(w, h) {
  const width = Math.max(1, Math.ceil(w));
  const height = Math.max(1, Math.ceil(h));
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Night factor: 1 at night, 0 by day.
function nightOf(h) {
  if (h >= 8 && h <= 17) return 0;
  if (h > 17 && h < 20.5) return (h - 17) / 3.5;
  if (h >= 20.5 || h < 5) return 1;
  return 1 - (h - 5) / 3;
}

function skyColors(h) {
  const n = nightOf(h);
  const dusk = h > 15 && h < 21 ? bump(h, 18, 19.3, 2) : h > 4 && h < 10 ? bump(h, 6.3, 7, 1.6) : 0;
  return [0, 1, 2].map(i => {
    const base = mix(SKY.day[i], SKY.night[i], n);
    const hex = '#' + base.match(/\d+/g).map(v => (+v).toString(16).padStart(2, '0')).join('');
    return mix(hex, SKY.dusk[i], dusk * .75);
  });
}

// Floor bitmaps kept between frames before those far off screen are let go.
const CACHE_FLOORS = 40;

export function createTowerScene(canvas, options = {}) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const now = options.now ?? (() => performance.now());
  const people = createPeople();
  let originY = 0;
  let lastTower = null;
  let lastTime = null;
  let bounds = { lo: -Infinity, hi: Infinity, reset: 0 };
  let height = 1;
  let geo = null;
  let geoKey = '';
  let places = null;
  let placesFor = null;
  let ratio = 1;
  const sprites = { key: '', cars: [], rear: [], front: [], bus: null };
  const floorCache = new Map();
  const sky = { key: '', gradient: null, skyline: null, glow: null };

  // ---- primitives -------------------------------------------------------------------------------
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }

  function poly(points, fill) {
    ctx.beginPath();
    ctx.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function line(x0, y0, x1, y1, color, width = 1) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }

  let font = '';
  function text(label, x, y, color, size, align = 'left', weight = 700) {
    const next = `${weight} ${size}px system-ui,sans-serif`;
    if (next !== font || ctx.font !== font) ctx.font = font = next;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(label, x, y);
  }

  // A person standing on `feet`. mode 0 stands, 1 walks, 2 sits (no legs; drawn behind a desk).
  function person(x, feet, look, phase, mode, face = 1, g = ctx) {
    const s = geo.person;
    const skin = SKIN[look % SKIN.length];
    const shirt = SHIRTS[(look >> 3) % SHIRTS.length];
    const pants = PANTS[(look >> 6) % PANTS.length];
    const hair = HAIR[(look >> 9) % HAIR.length];
    const lift = mode === 2 ? s * .27 : 0;
    const hip = feet - s * .47 - lift;
    const swing = mode === 1 ? Math.sin(phase) * s * .17 : 0;
    if (mode !== 2) {
      g.strokeStyle = pants;
      g.lineWidth = Math.max(1.3, s * .12);
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, hip);
      g.lineTo(x - swing, feet - .5);
      g.moveTo(x, hip);
      g.lineTo(x + swing, feet - .5);
      g.stroke();
    }
    const top = feet - s * .82 - lift;
    g.fillStyle = shirt;
    g.fillRect(x - s * .13, top, s * .26, s * .4);
    if (mode === 1) {
      g.strokeStyle = shirt;
      g.lineWidth = Math.max(1, s * .08);
      g.beginPath();
      g.moveTo(x, top + s * .05);
      g.lineTo(x + swing * .9, top + s * .32);
      g.stroke();
    }
    g.fillStyle = skin;
    g.beginPath();
    g.arc(x + face * s * .015, top - s * .085, s * .095, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = hair;
    g.fillRect(x - s * .095 - face * s * .01, top - s * .19, s * .19, s * .06);
  }

  // ---- sprites -----------------------------------------------------------------------------------
  function sideCar(g, L, H, body) {
    const r = H * .2;
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(L * .03, -H * .2);
    g.lineTo(L * .01, -H * .5);
    g.quadraticCurveTo(L * .02, -H * .6, L * .09, -H * .61);
    g.lineTo(L * .24, -H * .62);
    g.lineTo(L * .34, -H * .96);
    g.quadraticCurveTo(L * .36, -H, L * .42, -H);
    g.lineTo(L * .6, -H);
    g.quadraticCurveTo(L * .64, -H, L * .67, -H * .95);
    g.lineTo(L * .78, -H * .64);
    g.lineTo(L * .94, -H * .58);
    g.quadraticCurveTo(L * .995, -H * .55, L * .995, -H * .42);
    g.lineTo(L * .985, -H * .2);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(20,30,34,.22)';
    g.fillRect(L * .03, -H * .3, L * .955, H * .1);
    g.fillStyle = '#2a3c44';
    g.beginPath();
    g.moveTo(L * .3, -H * .63);
    g.lineTo(L * .37, -H * .92);
    g.lineTo(L * .495, -H * .92);
    g.lineTo(L * .495, -H * .63);
    g.closePath();
    g.moveTo(L * .515, -H * .63);
    g.lineTo(L * .515, -H * .92);
    g.lineTo(L * .62, -H * .92);
    g.lineTo(L * .725, -H * .64);
    g.closePath();
    g.fill();
    g.fillStyle = 'rgba(190,214,220,.35)';
    g.fillRect(L * .38, -H * .9, L * .1, H * .07);
    g.fillRect(L * .53, -H * .9, L * .08, H * .07);
    g.fillStyle = 'rgba(20,30,34,.35)';
    g.fillRect(L * .5, -H * .6, Math.max(1, L * .008), H * .36);
    g.fillStyle = '#f6e3b0';
    g.fillRect(L * .955, -H * .52, L * .035, H * .09);
    g.fillStyle = '#d4604a';
    g.fillRect(L * .012, -H * .5, L * .03, H * .1);
    for (const cx of [L * .2, L * .79]) {
      g.fillStyle = '#1d2629';
      g.beginPath();
      g.arc(cx, -r, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#a7b2b0';
      g.beginPath();
      g.arc(cx, -r, r * .45, 0, Math.PI * 2);
      g.fill();
    }
  }

  function endCar(g, W, H, body, rear) {
    g.fillStyle = '#1d2629';
    g.fillRect(W * .06, -H * .24, W * .17, H * .24);
    g.fillRect(W * .77, -H * .24, W * .17, H * .24);
    g.fillStyle = body;
    g.beginPath();
    g.moveTo(W * .02, -H * .2);
    g.lineTo(W * .02, -H * .55);
    g.quadraticCurveTo(W * .03, -H * .63, W * .12, -H * .64);
    g.lineTo(W * .2, -H * .97);
    g.lineTo(W * .8, -H * .97);
    g.lineTo(W * .88, -H * .64);
    g.quadraticCurveTo(W * .97, -H * .63, W * .98, -H * .55);
    g.lineTo(W * .98, -H * .2);
    g.closePath();
    g.fill();
    g.fillStyle = '#2a3c44';
    g.beginPath();
    g.moveTo(W * .2, -H * .66);
    g.lineTo(W * .26, -H * .91);
    g.lineTo(W * .74, -H * .91);
    g.lineTo(W * .8, -H * .66);
    g.closePath();
    g.fill();
    g.fillStyle = rear ? '#d4604a' : '#f6e3b0';
    g.fillRect(W * .05, -H * .56, W * .16, H * .1);
    g.fillRect(W * .79, -H * .56, W * .16, H * .1);
    g.fillStyle = rear ? '#e9e4d2' : '#2a3c44';
    g.fillRect(W * .36, -H * .42, W * .28, H * .1);
    g.fillStyle = 'rgba(20,30,34,.25)';
    g.fillRect(W * .02, -H * .26, W * .96, H * .06);
  }

  // An electric city bus in the agency's colours: body, a light front section, a band sweeping
  // down the side, dark glass, a bike rack on the nose (the right end faces forward).
  function busSprite(g, L, H) {
    const bus = LIVERY.bus;
    g.fillStyle = bus.body;
    g.beginPath();
    g.moveTo(L * .01, -H * .12);
    g.lineTo(L * .01, -H * .9);
    g.quadraticCurveTo(L * .01, -H, L * .04, -H);
    g.lineTo(L * .96, -H);
    g.quadraticCurveTo(L * .995, -H, L * .995, -H * .85);
    g.lineTo(L * .995, -H * .12);
    g.closePath();
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = bus.front;
    g.beginPath();
    g.moveTo(L * .74, -H * .12);
    g.lineTo(L * .82, -H);
    g.lineTo(L, -H);
    g.lineTo(L, -H * .12);
    g.closePath();
    g.fill();
    g.fillStyle = bus.band;
    g.beginPath();
    g.moveTo(L * .5, -H * .12);
    g.lineTo(L * .62, -H * .5);
    g.lineTo(L * .72, -H * .5);
    g.lineTo(L * .64, -H * .12);
    g.closePath();
    g.fill();
    g.fillStyle = bus.trim;
    g.fillRect(0, -H * .3, L * .52, H * .05);
    g.restore();
    g.fillStyle = '#16232a';
    g.fillRect(L * .04, -H * .88, L * .72, H * .38);
    g.fillRect(L * .9, -H * .92, L * .085, H * .66);
    g.fillStyle = '#2c4450';
    for (let x = L * .14; x < L * .74; x += L * .15) g.fillRect(x, -H * .88, L * .012, H * .38);
    g.fillStyle = '#41545c';
    g.fillRect(L * .79, -H * .86, L * .07, H * .72);
    g.strokeStyle = '#8d979b';
    g.lineWidth = Math.max(1, H * .05);
    g.strokeRect(L * .995, -H * .42, L * .02, H * .2);
    g.fillStyle = '#f6e3b0';
    g.fillRect(L * .975, -H * .24, L * .02, H * .07);
    for (const cx of [L * .2, L * .82]) {
      g.fillStyle = '#1d2629';
      g.beginPath();
      g.arc(cx, -H * .12, H * .13, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#a7b2b0';
      g.beginPath();
      g.arc(cx, -H * .12, H * .055, 0, Math.PI * 2);
      g.fill();
    }
  }

  function bake(w, h, paint) {
    const pad = 2;
    const image = surface((w + pad * 2) * ratio, (h + pad * 2) * ratio);
    const g = image.getContext('2d');
    g.setTransform(ratio, 0, 0, ratio, pad * ratio, (h + pad) * ratio);
    paint(g);
    return { image, w: w + pad * 2, h: h + pad * 2, pad };
  }

  function bakeSprites() {
    const key = `${geo.fH}:${ratio}`;
    if (sprites.key === key) return;
    sprites.key = key;
    const L = geo.carLen;
    const H = geo.carH;
    const W = geo.carW;
    sprites.cars = CARS.map(color => bake(L, H, g => sideCar(g, L, H, color)));
    sprites.rear = CARS.map(color => bake(W, H, g => endCar(g, W, H, color, true)));
    sprites.front = CARS.map(color => bake(W, H, g => endCar(g, W, H, color, false)));
    sprites.bus = bake(geo.fH * 3.2, geo.fH * .82, g => busSprite(g, geo.fH * 3.2, geo.fH * .82));
  }

  // Draws a baked sprite with its bottom-centre at (x, y), facing right unless face < 0.
  function sprite(item, x, y, face = 1, angle = 0) {
    if (!angle && face > 0) {
      ctx.drawImage(item.image, x - item.w / 2, y - item.h + item.pad, item.w, item.h);
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    if (face < 0) ctx.scale(-1, 1);
    ctx.drawImage(item.image, -item.w / 2, -item.h + item.pad, item.w, item.h);
    ctx.restore();
  }

  // ---- layout ------------------------------------------------------------------------------------
  function layout(width, property, station, inService) {
    const fp = FOOTPRINTS[property.footprint] ?? FOOTPRINTS.standard;
    const slots = fp.slots ?? 10;
    const half = wings(property.footprint)[0][1];
    // A real-height tower has a lift bank for every 8 floors; the cutaway shows a few shafts of it,
    // so the floors keep most of the width on a phone.
    const lifts = Math.max(1, Math.min(width < 550 ? 3 : 4, property.lift | 0 || 1));
    const garage = clamp(property.garage | 0, 0, 3);
    const levels = station ? [1, 2, 3].filter(d => station.levels?.[d]) : [];
    const sd = levels.length ? levels[levels.length - 1] : 0;
    const signature = levels.map(d => {
      const level = station.levels[d];
      return `${d}${level.platform ? level.platform.axis + level.platform.line : '-'}${level.extension ? 'e' : ''}${level.escalator ? 's' : ''}`;
    }).join('') + (station ? `${station.elevator ? 'E' : ''}${station.canopy ? 'C' : ''}${inService ? 'S' : ''}` : '');
    const key = `${width}|${property.footprint}|${lifts}|${garage}|${signature}`;
    if (key === geoKey && geo) return geo;
    geoKey = key;
    floorCache.clear();
    const fH = width < 550 ? 46 : 60;
    const g = { key, W: width, fH, slots, half, lifts, garage, sd, levels, station, inService };
    g.slab = Math.max(2, Math.round(fH * .05));
    g.lobbyH = Math.round(fH * 1.25);
    g.R = Math.round(fH * .66);
    g.sw = fH * .12;
    g.bH = Math.round(fH * 1.2);
    g.person = fH * .44;
    g.carLen = fH * 1.25;
    g.carH = fH * .42;
    g.carW = fH * .49;
    g.nearY = g.R - fH * .03;
    g.farY = g.R - fH * .29;
    g.liftW = clamp(fH * .4, 15, 26);
    g.stairW = fH * .32;
    const pad = fH * .1;
    const coreW = lifts * g.liftW + (lifts - 1) * 2 + g.stairW + pad * 2;
    const leftM = garage ? fH * 1.2 : fH * .55;
    const rightM = sd ? fH * 1.1 : fH * .55;
    const facade = 5;
    const avail = width - leftM - rightM;
    g.slotW = Math.max(8, Math.min(fH * .95, (avail - coreW - facade * 2) / slots));
    const bw = slots * g.slotW + coreW + facade * 2;
    g.bx0 = Math.round(leftM + Math.max(0, avail - bw) / 2);
    g.bx1 = g.bx0 + bw;
    g.x0 = g.bx0 + facade;
    g.x1 = g.bx1 - facade;
    g.coreX0 = g.x0 + half * g.slotW;
    g.coreX1 = g.coreX0 + coreW;
    g.shafts = [];
    for (let i = 0; i < lifts; i++) {
      const x = g.coreX0 + pad + i * (g.liftW + 2);
      g.shafts.push({ x, w: g.liftW, cx: x + g.liftW / 2 });
    }
    g.stairX = g.coreX1 - pad - g.stairW;
    g.doorL = g.x0 + fH * .2;
    g.doorR = g.x1 - fH * .2;
    g.liftSpeed = clamp(fp.floors / 4, 3, 6.5);
    g.slotX = s => (s < half ? g.x0 + s * g.slotW : g.coreX1 + (s - half) * g.slotW);
    g.levelY = L => (L > 0 ? -g.lobbyH - (L - 1) * fH : L === 0 ? 0 : g.R + -L * g.bH);
    g.rowTop = k => g.R + (k - 1) * g.bH;
    g.rowBottom = k => g.R + k * g.bH;
    g.coreBottom = Math.max(garage, sd ? 1 : 0);
    // Garage: a driveway ramp from the street's curb down under the sidewalk to P1, then
    // switchback ramps stacked under it, bays side by side along the aisle.
    g.rampTopX = g.bx0 - fH * .98;
    g.rampBotX = g.bx0 + fH * .72;
    g.gx0 = g.rampTopX - fH * .2;
    g.gx1 = sd ? g.coreX0 - 2 : g.x1;
    const bayW = fH * .64;
    const row = [];
    for (let x = g.rampBotX + fH * .16; x + bayW <= g.gx1 - fH * .1; x += bayW) {
      if (x + bayW > g.coreX0 - fH * .05 && x < g.coreX1 + fH * .05) {
        x = g.coreX1 + fH * .05 - bayW;
        continue;
      }
      row.push(x + bayW / 2);
    }
    g.bayW = bayW;
    g.bays = garage ? Array.from({ length: garage }, () => row) : [];
    g.bayCount = row.length * garage;
    // Station under the right half, running out under the plaza.
    g.sxA = g.coreX1 + fH * .12;
    g.sxB = Math.min(width - 3, g.bx1 + fH * 1.6);
    g.stFeet = d => (station?.levels?.[d]?.platform ? g.rowBottom(d) - fH * .13 : g.rowBottom(d));
    g.esc = [];
    g.platforms = [];
    g.stLevels = [];
    if (sd) {
      const span = g.sxB - g.sxA;
      const drop0 = g.stFeet(1);
      const run0 = drop0 / clamp(drop0 / (span * .55), .62, 1);
      g.esc.push({ tx: g.sxA + fH * .35, ty: 0, bx: g.sxA + fH * .35 + run0, by: drop0 });
      for (let k = 1; k < sd; k++) {
        const ty = g.stFeet(k);
        const by = g.stFeet(k + 1);
        const run = (by - ty) / .78;
        const tx = k % 2 ? g.sxB - fH * .35 : g.sxA + fH * .35;
        g.esc.push({ tx, ty, bx: k % 2 ? tx - run : tx + run, by });
      }
      g.gateX = sd >= 2 ? (g.esc[0].bx + g.esc[1].tx) / 2 : Math.min(g.esc[0].bx + fH * .55, g.sxB - fH * .5);
      for (const d of levels) {
        const level = station.levels[d];
        const p = level.platform;
        const x0 = d === 1 ? g.gateX + fH * .3 : g.sxA + fH * .3;
        const x1 = g.sxB - fH * .3;
        const info = { d, feet: g.stFeet(d), platform: p, line: p?.line ?? null, axis: p?.axis ?? 'x', x0, x1, sxA: g.sxA, sxB: g.sxB,
          cars: level.extension ? 4 : 3, carLen: fH * 4.2, gap: fH * .12 };
        info.length = info.cars * info.carLen + (info.cars - 1) * info.gap;
        info.stopX = (g.sxA + g.sxB) / 2 - info.length / 2;
        info.doorXs = [];
        if (info.axis === 'y') {
          const c = (x0 + x1) / 2;
          info.doorXs.push(c - fH * .55, c + fH * .55);
        } else {
          for (let c = 0; c < info.cars; c++) {
            for (const off of [.2, .5, .8]) {
              const x = info.stopX + c * (info.carLen + info.gap) + off * info.carLen;
              if (x > x0 + fH * .1 && x < x1 - fH * .1) info.doorXs.push(x);
            }
          }
        }
        if (!info.doorXs.length) info.doorXs.push((x0 + x1) / 2);
        g.stLevels.push(info);
        if (p && p.line !== null && p.line !== undefined) g.platforms.push(info);
      }
    }
    geo = g;
    return g;
  }

  function placesOf(property, stats) {
    const p = { office: [], home: [], retail: [], hotel: [], officeWeight: 0, homeWeight: 0, retailWeight: 0, hotelWeight: 0 };
    for (const [i, floor] of property.floors.entries()) {
      const row = stats?.floors?.[i];
      if (row && !row.ready) continue;
      for (const [u, unit] of (floor.units ?? []).entries()) {
        const data = row?.units?.[u];
        const leased = data ? data.leased : Boolean(unit.tenant);
        if (!leased) continue;
        const x = geo.slotX(unit.at);
        const w = unit.w * geo.slotW;
        const entry = { floor: i, unit: u, L: i + 1, door: unit.at < geo.half ? x + w - geo.fH * .17 : x + geo.fH * .17,
          weight: Math.max(1, data?.occupied ?? unit.w * 2) };
        const kind = unit.type === 'offices' ? 'office' : HOMES.has(unit.type) ? 'home' : unit.type === 'retail' ? 'retail' : 'hotel';
        p[kind].push(entry);
        p[kind + 'Weight'] += entry.weight;
      }
    }
    return p;
  }

  // ---- background --------------------------------------------------------------------------------
  function skyline(width) {
    const hS = geo.fH * 7.5;
    const body = [surface(width * ratio, hS * ratio), surface(width * ratio, hS * ratio)];
    const lit = surface(width * ratio, hS * ratio);
    const paint = (g, night) => {
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      for (let r = 0; r < 2; r++) {
        let x = -25;
        for (let i = 0; x < width + 60; i++) {
          const n = noise(i + r * 125);
          const w = geo.fH * (.6 + 1.5 * n);
          const h = geo.fH * (1.2 + n * (r ? 3.2 : 5.6));
          const color = night ? (r ? '#1c2b33' : '#26353d') : (r ? '#42606a' : '#536873');
          g.fillStyle = color;
          g.fillRect(x, hS - h, w, h);
          g.fillStyle = night ? '#33444b' : r ? '#607578' : '#79857f';
          g.fillRect(x + 5, hS - h - 4, w - 10, 4);
          x += w + 5;
        }
      }
    };
    paint(body[0].getContext('2d'), false);
    paint(body[1].getContext('2d'), true);
    const g = lit.getContext('2d');
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    let x = -25;
    for (let i = 0; x < width + 60; i++) {
      const n = noise(i + 125);
      const w = geo.fH * (.6 + 1.5 * n);
      const h = geo.fH * (1.2 + n * 3.2);
      for (let k = 9; k < h - 8; k += geo.fH * .28) {
        for (let j = 6; j < w - 5; j += geo.fH * .24) {
          if (noise(k * 9 + j + i) > .58) {
            g.fillStyle = noise(k + j * 3 + i) > .5 ? '#f2d29a' : '#c9d9d2';
            g.fillRect(x + j, hS - k - 5, 3, 4);
          }
        }
      }
      x += w + 5;
    }
    return { body, lit, h: hS };
  }

  function background(width, viewTop, viewBottom, hour, night, topWorld) {
    const key = `${width}:${ratio}:${geo.fH}`;
    if (sky.key !== key) {
      sky.key = key;
      sky.skyline = skyline(width);
      const r = Math.min(width * .1, 70);
      const glow = surface(r * 6 * ratio, r * 6 * ratio);
      const g = glow.getContext('2d');
      g.setTransform(ratio, 0, 0, ratio, 0, 0);
      const gradient = g.createRadialGradient(r * 3, r * 3, 0, r * 3, r * 3, r * 3);
      gradient.addColorStop(0, '#efc08daa');
      gradient.addColorStop(1, '#efc08d00');
      g.fillStyle = gradient;
      g.fillRect(0, 0, r * 6, r * 6);
      sky.glow = { image: glow, r };
      sky.gradKey = '';
    }
    const gradKey = `${Math.round(hour * 4)}:${Math.round(topWorld)}`;
    if (sky.gradKey !== gradKey) {
      sky.gradKey = gradKey;
      const [top, mid, low] = skyColors(hour);
      const gradient = ctx.createLinearGradient(0, topWorld, 0, 0);
      gradient.addColorStop(0, top);
      gradient.addColorStop(.62, mid);
      gradient.addColorStop(1, low);
      sky.gradient = gradient;
    }
    if (viewTop < 0) {
      ctx.fillStyle = sky.gradient;
      ctx.fillRect(0, viewTop, width, Math.min(0, viewBottom) - viewTop);
    }
    // Sun by day, moon by night.
    const day = clamp((hour - 6) / 13, 0, 1);
    const { r, image } = sky.glow;
    if (hour > 5.5 && hour < 20) {
      const sx = width * (.12 + .76 * day);
      const sy = -geo.fH * 2.4 - Math.sin(Math.PI * day) * geo.fH * 6;
      ctx.globalAlpha = 1 - night * .8;
      ctx.drawImage(image, sx - r * 3, sy - r * 3, r * 6, r * 6);
      ctx.beginPath();
      ctx.arc(sx, sy, r * .45, 0, Math.PI * 2);
      ctx.fillStyle = '#f2cf9a';
      ctx.fill();
      ctx.globalAlpha = 1;
    } else {
      const k = ((hour + 24 - 20) % 24) / 10;
      ctx.beginPath();
      ctx.arc(width * (.15 + .7 * k), -geo.fH * 6 - Math.sin(Math.PI * k) * geo.fH * 3, r * .28, 0, Math.PI * 2);
      ctx.fillStyle = '#dfe3d2';
      ctx.fill();
    }
    const s = sky.skyline;
    if (viewTop < 0 && viewBottom > -s.h) {
      ctx.drawImage(s.body[0], 0, -s.h, width, s.h);
      if (night > 0) {
        ctx.globalAlpha = night;
        ctx.drawImage(s.body[1], 0, -s.h, width, s.h);
        ctx.drawImage(s.lit, 0, -s.h, width, s.h);
        ctx.globalAlpha = 1;
      }
    }
    // Earth under the street.
    if (viewBottom > geo.R) {
      rect(0, geo.R, width, viewBottom - geo.R + 2, '#2a383b');
      for (let y = geo.R + geo.bH * .55; y < viewBottom; y += geo.bH * .9) rect(0, y, width, 1.5, '#33434566');
    }
  }

  // ---- street ------------------------------------------------------------------------------------
  function street(width, sim, night) {
    const { fH, R, sw } = geo;
    rect(0, 0, width, sw, '#abb09b');
    rect(0, sw, width, 2, '#d0c5a5');
    rect(0, sw + 2, width, R - sw - 2, '#3a4a4e');
    for (let x = 6; x < width; x += fH * .9) rect(x, R - fH * .26, fH * .38, 1.6, '#cfc79a99');
    rect(0, R - 2, width, 2, '#2c3a3d');
    if (geo.garage) {
      // Curb cut and driveway apron where the ramp drops from the street.
      poly([geo.rampTopX - fH * 1.2, R, geo.rampTopX - fH * .5, sw + 2, geo.rampTopX + fH * .4, sw + 2, geo.rampTopX + fH * .05, R], '#55666a');
      rect(geo.rampTopX - fH * .5, 0, fH * .9, sw, '#c3c4ad');
      // A parking sign on a post.
      const px = geo.bx0 - fH * .18;
      rect(px, -fH * .62, 2, fH * .62, '#55676b');
      rect(px - fH * .1, -fH * .82, fH * .22, fH * .22, '#3f74a8');
      text('P', px + 1, -fH * .71, '#eef2f0', Math.round(fH * .17), 'center', 800);
    }
    for (const car of sim.street) if (car.lane === 0) streetVehicle(car, geo.farY);
    for (const car of sim.moving) garageCar(car, true);
    for (const car of sim.street) if (car.lane === 1) streetVehicle(car, geo.nearY);
    // Headlights at night.
    if (night > .5) {
      ctx.fillStyle = `rgba(250,226,170,${(night - .5) * .16})`;
      for (const car of sim.street) {
        const y = car.lane ? geo.nearY : geo.farY;
        const nose = car.x + Math.sign(car.speed) * car.len / 2;
        ctx.beginPath();
        ctx.moveTo(nose, y - geo.carH * .45);
        ctx.lineTo(nose + Math.sign(car.speed) * fH * .9, y - geo.carH * .6);
        ctx.lineTo(nose + Math.sign(car.speed) * fH * .9, y - geo.carH * .1);
        ctx.closePath();
        ctx.fill();
      }
    }
    for (const w of sim.walkers) person(w.x, sw * .85, w.look, w.phase, 1, w.dir);
  }

  function streetVehicle(car, y) {
    const face = car.speed > 0 ? 1 : -1;
    sprite(car.bus ? sprites.bus : sprites.cars[car.color], car.x, y, face);
  }

  function garageCar(car, onStreet) {
    const street = car.y <= geo.R + 1;
    if (street !== onStreet) return;
    if (car.wait > 0 && !street) {
      // Turning: show a quick end-on view.
      sprite(sprites.front[car.color], car.x, car.y, 1);
      return;
    }
    sprite(sprites.cars[car.color], car.x, car.y, car.face, car.ang);
  }

  // ---- garage ------------------------------------------------------------------------------------
  function garageLevels(viewTop, viewBottom, sim) {
    const { fH, slab } = geo;
    const rects = [];
    for (let k = 1; k <= geo.garage; k++) {
      const top = geo.rowTop(k);
      const bottom = geo.rowBottom(k);
      rects.push({ x: geo.gx0, y: top, w: geo.gx1 - geo.gx0, h: bottom - top });
      if (bottom < viewTop || top > viewBottom) continue;
      rect(geo.gx0, top, geo.gx1 - geo.gx0, bottom - top, '#56646a');
      rect(geo.gx0, bottom - fH * .14, geo.gx1 - geo.gx0, fH * .14, '#646f70');
      rect(geo.gx0, top, geo.gx1 - geo.gx0, slab + 1, '#8a9793');
      // Ceiling lights and columns.
      for (let x = geo.gx0 + fH * .6; x < geo.gx1 - fH * .3; x += fH * 1.4) rect(x, top + slab + 2, fH * .4, 2, '#dfe8d8');
      for (const [b, x] of geo.bays[k - 1].entries()) {
        rect(x - geo.bayW / 2, bottom - 1.5, 1.5, 1.5, '#e7e1c0');
        if (b % 3 === 0) rect(x - geo.bayW / 2 - fH * .05, top + slab, fH * .1, bottom - top - slab, '#6e7a7b');
      }
      // Wall marker near the core.
      text(`P${k}`, geo.coreX0 - fH * .12, top + fH * .3, '#d6dcc8', Math.round(fH * .2), 'right', 800);
      // Ramp for this level: a sloped slab from the level above.
      const [xa, xb] = k % 2 ? [geo.rampTopX, geo.rampBotX] : [geo.rampBotX, geo.rampTopX];
      const t = fH * .12;
      poly([xa, top, xb, bottom, xb, bottom + t, xa, top + t], '#7d8a87');
      line(xa, top, xb, bottom, '#a9b4ab', 1.5);
      const mx = (xa + xb) / 2;
      const my = (top + bottom) / 2;
      const dir = Math.sign(xb - xa);
      line(mx - dir * fH * .12, my - fH * .1, mx + dir * fH * .08, my - fH * .03, '#e7e1c0', 1.2);
      for (const [b, x] of geo.bays[k - 1].entries()) {
        const car = sim.bays[k - 1]?.[b];
        if (!car || car.reserved === 'in') continue;
        sprite((car.face ? sprites.front : sprites.rear)[car.color], x, bottom - 1);
      }
    }
    if (geo.garage) {
      // Retaining wall where the driveway leaves the street.
      rect(geo.gx0 - 3, geo.R, 3, geo.rowBottom(geo.garage) - geo.R, '#7c8885');
    }
    return rects;
  }

  // ---- metro station -----------------------------------------------------------------------------
  function station(viewTop, viewBottom, sim) {
    const { fH, slab, sxA, sxB } = geo;
    if (!geo.sd) return null;
    for (const info of geo.stLevels) {
      const top = geo.rowTop(info.d);
      const bottom = geo.rowBottom(info.d);
      if (bottom < viewTop || top > viewBottom) continue;
      rect(sxA, top, sxB - sxA, bottom - top, '#3e585b');
      for (let y = top + fH * .25; y < bottom - fH * .2; y += fH * .18) rect(sxA, y, sxB - sxA, 1, '#4b676999');
      rect(sxA, top, sxB - sxA, slab + 2, '#2c3f42');
      for (let x = sxA + fH * .4; x < sxB - fH * .3; x += fH * 1.1) rect(x, top + slab + 2, fH * .5, 2, '#e4efe0');
      const color = info.line !== null && COLORS[info.line] ? COLORS[info.line] : '#9bb0a8';
      rect(sxA, top + fH * .36, sxB - sxA, fH * .05, color);
      if (info.platform) platformLevel(info, top, bottom, color, sim);
      else rect(sxA, bottom - fH * .1, sxB - sxA, fH * .1, '#a59f88');
      if (info.d === 1) concourse(info, top, bottom);
      // Side walls: tunnel mouths on platform levels.
      rect(sxA - 2, top, 3, bottom - top, '#7c8885');
      rect(sxB - 1, top, 3, bottom - top, '#7c8885');
    }
    if (geo.station.elevator) {
      const x = sxB - fH * .95;
      const yb = geo.stFeet(geo.sd);
      rect(x, -geo.lobbyH * .1, fH * .34, yb + geo.lobbyH * .1, '#9fc0bd55');
      rect(x + fH * .03, yb - fH * .62, fH * .28, fH * .6, '#c8ddd4aa');
    }
    for (const [k, e] of geo.esc.entries()) {
      if (Math.max(e.ty, e.by) < viewTop || Math.min(e.ty, e.by) - fH > viewBottom) continue;
      const wide = k > 0 && geo.station.levels[k]?.escalator;
      escalator(e, wide);
    }
    return { x: sxA, y: geo.R, w: sxB - sxA, h: geo.rowBottom(geo.sd) - geo.R };
  }

  function concourse(info, top, bottom) {
    const { fH } = geo;
    const feet = info.feet;
    // Ticket machines on the free side, under the escalator.
    for (let i = 0; i < 2; i++) {
      const x = geo.sxA + fH * (.18 + i * .3);
      rect(x, feet - fH * .48, fH * .22, fH * .48, '#2f4a4f');
      rect(x + fH * .03, feet - fH * .42, fH * .16, fH * .12, '#9fd6cf');
      rect(x + fH * .05, feet - fH * .24, fH * .12, fH * .03, '#e8d58f');
    }
    // Fare gates.
    for (let i = -1; i <= 1; i++) {
      const x = geo.gateX + i * fH * .26;
      rect(x - fH * .05, feet - fH * .3, fH * .1, fH * .3, '#b8c3bd');
      rect(x - fH * .05, feet - fH * .3, fH * .1, fH * .04, i === 0 ? '#e8d58f' : '#9fd6cf');
    }
    rect(geo.gateX - fH * .45, feet - fH * .72, fH * .9, fH * .14, '#1d2e33');
    rect(geo.gateX - fH * .4, feet - fH * .69, fH * .2, fH * .08, '#9fd6cf');
    for (const [i, id] of (geo.station.lines ?? []).slice(0, 4).entries()) {
      ctx.beginPath();
      ctx.arc(geo.gateX - fH * .05 + i * fH * .12, feet - fH * .65, fH * .04, 0, Math.PI * 2);
      ctx.fillStyle = COLORS[id] ?? '#9bb0a8';
      ctx.fill();
    }
  }

  function platformLevel(info, top, bottom, color, sim) {
    const { fH } = geo;
    const feet = info.feet;
    const train = sim.trains.find(t => t.d === info.d);
    // Track bed behind the platform.
    rect(geo.sxA, feet - fH * .02, geo.sxB - geo.sxA, bottom - feet + fH * .02, '#22302f');
    if (info.axis === 'y') {
      // Tracks run into the screen: a tunnel mouth, and a cut-away car when a train is in.
      const c = (info.x0 + info.x1) / 2;
      const w = fH * 1.05;
      const yTop = feet - fH * .98;
      rect(c - w / 2, yTop + w * .3, w, feet - yTop - w * .3, '#141e20');
      ctx.beginPath();
      ctx.arc(c, yTop + w * .5, w / 2, Math.PI, 0);
      ctx.fillStyle = '#141e20';
      ctx.fill();
      if (train && train.alpha > 0) {
        ctx.globalAlpha = train.alpha;
        const tw = w * .86;
        rect(c - tw / 2, yTop + fH * .12, tw, feet - yTop - fH * .1, color);
        rect(c - tw / 2 + fH * .06, yTop + fH * .22, tw - fH * .12, fH * .3, '#2a3c44');
        rect(c - tw / 2 + fH * .06, yTop + fH * .56, tw - fH * .12, feet - yTop - fH * .7, '#cdd6cc');
        rect(c - fH * .01, yTop + fH * .56, 2, feet - yTop - fH * .7, '#8a958f');
        const gap = train.doors * fH * .12;
        rect(c - tw / 2 - 1, feet - fH * .62, 3 + gap, fH * .6, '#1a2629');
        rect(c + tw / 2 - 2 - gap, feet - fH * .62, 3 + gap, fH * .6, '#1a2629');
        ctx.globalAlpha = 1;
      }
    } else if (train && train.state !== 'none') {
      ctx.save();
      ctx.beginPath();
      ctx.rect(geo.sxA, top, geo.sxB - geo.sxA, bottom - top);
      ctx.clip();
      trainSide(train, info, feet, color);
      ctx.restore();
    }
    // Platform edge and safety line, in front of the train's wheels.
    rect(geo.sxA, feet, geo.sxB - geo.sxA, bottom - feet, '#a59f88');
    rect(geo.sxA, feet, geo.sxB - geo.sxA, Math.max(1.5, fH * .035), '#e8d58f');
    // Benches and a sign.
    const x = info.x0 + (info.x1 - info.x0) * .35;
    rect(x, feet - fH * .12, fH * .34, fH * .04, '#8a6a52');
    rect(x + fH * .02, feet - fH * .08, fH * .03, fH * .08, '#55443a');
    rect(x + fH * .29, feet - fH * .08, fH * .03, fH * .08, '#55443a');
  }

  // A long low-floor light rail train in the agency's livery: a rounded silver nose with a dark
  // windscreen at each end, a stripe low on the body, and the line's own colour along the roof.
  function trainSide(train, info, feet, color) {
    const { fH } = geo;
    const H = fH * .9;
    for (let c = 0; c < info.cars; c++) {
      const x = train.x + c * (info.carLen + info.gap);
      if (x > geo.sxB || x + info.carLen < geo.sxA) continue;
      const y = feet - H + fH * .08;
      const first = c === 0;
      const last = c === info.cars - 1;
      const r = fH * .14;
      const nose = fH * .5;
      const body = () => {
        ctx.beginPath();
        ctx.moveTo(x + (first ? nose : 0), y);
        ctx.lineTo(x + info.carLen - (last ? nose : 0), y);
        if (last) ctx.quadraticCurveTo(x + info.carLen, y, x + info.carLen, y + H * .55);
        else ctx.lineTo(x + info.carLen, y);
        ctx.lineTo(x + info.carLen, feet + fH * .1);
        ctx.lineTo(x, feet + fH * .1);
        if (first) {
          ctx.lineTo(x, y + H * .55);
          ctx.quadraticCurveTo(x, y, x + nose, y);
        } else ctx.lineTo(x, y);
        ctx.closePath();
      };
      body();
      ctx.fillStyle = LIVERY.body;
      ctx.fill();
      ctx.save();
      body();
      ctx.clip();
      if (first) rect(x, y, nose * 1.3, feet - y + fH * .1, LIVERY.nose);
      if (last) rect(x + info.carLen - nose * 1.3, y, nose * 1.3, feet - y + fH * .1, LIVERY.nose);
      if (first) rect(x, y + H * .1, nose * .9, H * .42, LIVERY.glass);
      if (last) rect(x + info.carLen - nose * .9, y + H * .1, nose * .9, H * .42, LIVERY.glass);
      ctx.restore();
      rect(x + (first ? nose : 0), y, info.carLen - (first ? nose : 0) - (last ? nose : 0), fH * .07, color);
      rect(x + (first ? nose * 1.3 : fH * .06), y + H * .2, info.carLen - (first ? nose * 1.3 : fH * .06) - (last ? nose * 1.3 : fH * .06), H * .32, LIVERY.glass);
      if (LIVERY.band) rect(x, feet - fH * .3, info.carLen, fH * .06, LIVERY.band);
      rect(x, feet - fH * .22, info.carLen, fH * .045, LIVERY.accent);
      rect(x, feet - fH * .12, info.carLen, fH * .04, '#00000026');
      for (const off of [.3, .7]) {
        const dx = x + off * info.carLen;
        const dw = fH * .34;
        const open = train.doors * dw * .48;
        rect(dx - dw / 2 - 1, y + H * .12, dw + 2, feet - y - H * .12, '#00000030');
        if (open > 0) rect(dx - open, y + H * .14, open * 2, feet - y - H * .14, '#1d2a2d');
        rect(dx - dw / 2 - open, y + H * .14, dw / 2, feet - y - H * .14, LIVERY.shade);
        rect(dx + open, y + H * .14, dw / 2, feet - y - H * .14, LIVERY.shade);
        rect(dx - dw / 2 - open + 2, y + H * .22, dw / 2 - 4, H * .3, LIVERY.glass);
        rect(dx + open + 2, y + H * .22, dw / 2 - 4, H * .3, LIVERY.glass);
      }
      if (first) rect(x + fH * .04, feet - fH * .36, fH * .07, fH * .05, '#f6e3b0');
      if (last) rect(x + info.carLen - fH * .11, feet - fH * .36, fH * .07, fH * .05, '#d4604a');
    }
  }

  function escalator(e, wide) {
    const { fH } = geo;
    const t = fH * .16;
    const passes = wide ? 2 : 1;
    for (let p = passes - 1; p >= 0; p--) {
      const o = p * fH * .08;
      ctx.globalAlpha = p ? .7 : 1;
      poly([e.tx, e.ty + o, e.bx, e.by + o, e.bx, e.by + t + o, e.tx, e.ty + t + o], '#6f7d79');
      ctx.globalAlpha = 1;
    }
    const n = Math.max(3, Math.round(Math.hypot(e.bx - e.tx, e.by - e.ty) / (fH * .09)));
    ctx.strokeStyle = '#c4cabe';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const x = e.tx + (e.bx - e.tx) * k;
      const y = e.ty + (e.by - e.ty) * k;
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - fH * .03);
    }
    ctx.stroke();
    const rail = fH * .24;
    poly([e.tx, e.ty, e.bx, e.by, e.bx, e.by - rail, e.tx, e.ty - rail], 'rgba(196,222,214,.16)');
    line(e.tx, e.ty - rail, e.bx, e.by - rail, '#22343a', Math.max(1.5, fH * .04));
    rect(e.tx - 1, e.ty - rail, 2, rail, '#22343a');
    rect(e.bx - 1, e.by - rail, 2, rail, '#22343a');
    rect(e.tx - fH * .12, e.ty - fH * .02, fH * .24, fH * .04, '#9ea9a2');
    rect(e.bx - fH * .12, e.by - fH * .02, fH * .24, fH * .04, '#9ea9a2');
  }

  // ---- units -------------------------------------------------------------------------------------
  function unitArt(g, unit, x, top, w, h, leased, occupied, night, seed, work) {
    const { fH } = geo;
    const kind = ROOMS[unit.type] ?? ROOMS.apartments;
    const floorY = top + h;
    const leftWing = unit.at < geo.half;
    // Local u runs from the far wall (0) to the door end (w).
    const X = (u, iw) => (leftWing ? x + u : x + w - u - iw);
    const B = (u, up, iw, ih, color) => {
      g.fillStyle = color;
      g.fillRect(X(u, iw), floorY - up - ih, iw, ih);
    };
    const wall = leased ? kind.wall : '#55666a';
    g.fillStyle = wall;
    g.fillRect(x, top, w, h);
    g.fillStyle = leased ? kind.dark : '#46565a';
    g.fillRect(x, top, w, Math.max(2, h * .06));
    g.fillStyle = leased ? kind.floor : '#6b7771';
    g.fillRect(x, floorY - fH * .05, w, fH * .05);
    // Back-wall windows.
    const doorZone = fH * .42;
    const span = w - doorZone - fH * .08;
    if (unit.type === 'offices' && !work) occupied = false;
    const big = unit.type === 'condos' || unit.type === 'hotel';
    const winW = Math.min(fH * (big ? .7 : .48), Math.max(fH * .22, span * .7));
    const count = Math.max(1, Math.floor(span / (winW + fH * .22)));
    const glass = leased && occupied && night > .35 ? mix(kind.glow, '#f5d4a0', .3) : night > .5 ? '#22323a' : mix('#a9c4c3', '#34474e', night);
    const wy = fH * (big ? .2 : .26);
    const wh = fH * (big ? .5 : .38);
    for (let i = 0; i < count && span > fH * .2; i++) {
      const u = fH * .08 + (span - count * winW) / (count + 1) * (i + 1) + i * winW;
      B(u - 1.5, wy - 1.5, winW + 3, wh + 3, '#334b51');
      B(u, wy, winW, wh, glass);
      B(u + winW / 2 - .5, wy, 1, wh, '#62787688');
    }
    // Door near the core.
    B(w - fH * .33, 0, fH * .25, fH * .58, leased ? kind.accent : '#45555a');
    B(w - fH * .3, fH * .26, fH * .03, fH * .03, '#e8d58f');
    if (!leased) {
      // For-lease tag hanging in the first window.
      const u = fH * .08 + (span - count * winW) / (count + 1);
      B(u + winW * .3, wy + wh * .2, fH * .2, fH * .13, '#e9d9a8');
      B(u + winW * .3 + fH * .03, wy + wh * .2 + fH * .05, fH * .04, fH * .04, '#5a5143');
      return;
    }
    const room = w - doorZone - fH * .06;
    let c = fH * .08;
    const fits = need => c + need <= room;
    if (unit.type === 'offices') {
      B(fH * .1, fH * .4, Math.min(room * .4, fH * .42), fH * .2, '#c9d1c8');
      while (fits(fH * .5)) {
        B(c, fH * .19, fH * .44, fH * .03, '#c0ac8d');
        B(c + fH * .03, 0, fH * .025, fH * .19, '#514f46');
        B(c + fH * .39, 0, fH * .025, fH * .19, '#514f46');
        B(c + fH * .15, fH * .22, fH * .16, fH * .11, '#243e49');
        B(c + fH * .165, fH * .235, fH * .13, fH * .08, occupied && night < .9 ? '#a7d2d0' : '#4f6670');
        B(c + fH * .2, fH * .21, fH * .06, fH * .01, '#243e49');
        c += fH * .58;
      }
      if (fits(fH * .16)) {
        B(c, 0, fH * .1, fH * .1, '#b07a5a');
        B(c - fH * .03, fH * .1, fH * .16, fH * .22, '#6f9a6b');
      }
    } else if (unit.type === 'retail') {
      const cafe = noise(seed) > .5;
      const awning = AWNINGS[Math.floor(noise(seed + 3) * AWNINGS.length)];
      g.fillStyle = awning;
      g.fillRect(x, top + h * .06, w, fH * .1);
      g.fillStyle = '#ffffff33';
      for (let s = x; s < x + w; s += fH * .16) g.fillRect(s, top + h * .06, fH * .08, fH * .1);
      if (cafe) {
        B(c, 0, fH * .5, fH * .27, '#7a5444');
        B(c - fH * .01, fH * .27, fH * .52, fH * .03, '#d9c7a4');
        B(c + fH * .08, fH * .3, fH * .1, fH * .12, '#3c4448');
        B(c + fH * .3, fH * .3, fH * .06, fH * .06, '#f2e8d6');
        c += fH * .66;
        while (fits(fH * .4)) {
          B(c, fH * .2, fH * .3, fH * .03, '#d9c7a4');
          B(c + fH * .135, 0, fH * .03, fH * .2, '#55443a');
          B(c - fH * .06, 0, fH * .02, fH * .13, '#55443a');
          B(c + fH * .34, 0, fH * .02, fH * .13, '#55443a');
          c += fH * .5;
        }
      } else {
        while (fits(fH * .42)) {
          B(c, 0, fH * .38, fH * .52, '#7a5c48');
          for (let s = 0; s < 3; s++) {
            B(c + fH * .02, fH * (.06 + s * .16), fH * .34, fH * .02, '#5d4536');
            for (let i = 0; i < 4; i++) {
              const col = ['#dfc192', '#9ebdda', '#e19e88', '#b4d1b3'][(i + s + seed) % 4];
              B(c + fH * (.04 + i * .08), fH * (.08 + s * .16), fH * .06, fH * .08, col);
            }
          }
          c += fH * .48;
        }
        B(room - fH * .02 + fH * .04, 0, fH * .32, fH * .27, '#936550');
        B(room + fH * .04, fH * .27, fH * .32, fH * .025, '#dfb789');
      }
    } else if (unit.type === 'hotel') {
      B(c, fH * .05, fH * .62, fH * .1, '#a58a74');
      B(c, fH * .15, fH * .62, fH * .06, '#f4efe6');
      B(c + fH * .2, fH * .14, fH * .42, fH * .08, '#b996b4');
      B(c, fH * .05, fH * .05, fH * .34, '#7a5f74');
      B(c + fH * .06, fH * .21, fH * .12, fH * .045, '#ffffff');
      c += fH * .68;
      if (fits(fH * .2)) {
        B(c, 0, fH * .16, fH * .18, '#8d6f57');
        B(c + fH * .06, fH * .18, fH * .02, fH * .12, '#3b4a4c');
        B(c + fH * .02, fH * .3, fH * .12, fH * .08, night > .3 ? '#ffe6b0' : '#f2dca8');
        c += fH * .3;
      }
      if (fits(fH * .6)) {
        B(c, fH * .02, fH * .55, fH * .12, '#6e8fa0');
        B(c, fH * .14, fH * .55, fH * .1, '#5a7888');
        c += fH * .65;
      }
      if (fits(fH * .2)) B(c, 0, fH * .14, fH * .2, '#c27c5a');
    } else {
      const condo = unit.type === 'condos';
      const plain = unit.type === 'affordable';
      if (fits(fH * .55)) {
        B(c, 0, fH * .55, fH * .24, plain ? '#c9c2a8' : '#d9d2bd');
        B(c - fH * .01, fH * .24, fH * .57, fH * .025, condo ? '#3f4c4e' : '#8a8172');
        if (!plain) B(c, fH * .5, fH * .55, fH * .13, mix(kind.wall, condo ? '#f2ece0' : '#d9cfb4', .55));
        B(c + fH * .08, fH * .27, fH * .1, fH * .05, '#9aa7a5');
        c += fH * .65;
      }
      if (w >= geo.slotW * 3 && fits(fH * .62)) {
        const col = condo ? '#4f6d7a' : plain ? '#8f8a6d' : '#b07c62';
        B(c, fH * .02, fH * .56, fH * .12, col);
        B(c, fH * .14, fH * .56, fH * .1, mix(col, '#1f2d33', .25));
        B(c - fH * .02, fH * .02, fH * .06, fH * .17, mix(col, '#1f2d33', .35));
        B(c + fH * .52, fH * .02, fH * .06, fH * .17, mix(col, '#1f2d33', .35));
        if (!plain) B(c + fH * .1, fH * .44, fH * .26, fH * .16, condo ? '#d6b25c' : '#2d3c41');
        c += fH * .72;
      }
      if (fits(fH * .6)) {
        B(c, fH * .05, fH * .56, fH * .09, '#8d6f57');
        B(c, fH * .14, fH * .56, fH * .05, '#eee6d6');
        B(c + fH * .18, fH * .13, fH * .38, fH * .08, plain ? '#9aa78a' : condo ? '#c9a7d6' : '#d6a27e');
        B(c, fH * .05, fH * .05, fH * .27, '#6e5444');
        B(c + fH * .06, fH * .19, fH * .1, fH * .04, '#f8f2e8');
        c += fH * .68;
      }
      if (!plain && fits(fH * .18)) {
        B(c, 0, fH * .1, fH * .1, '#b07a5a');
        B(c - fH * .03, fH * .1, fH * .16, fH * .22, '#6f9a6b');
      }
    }
    if (night > .35 && occupied) {
      g.fillStyle = 'rgba(255,214,150,.12)';
      g.fillRect(x, top, w, h);
    }
  }

  // People inside units, at their desks, tables and counters.
  function unitPeople(unit, x, top, w, h, data, hour, t, seed) {
    const { fH } = geo;
    const share = data ? clamp(data.occupied / Math.max(1, data.capacity || 1), 0, 1) : (unit.tenant ? .7 : 0);
    if (share <= 0) return;
    const floorY = top + h;
    const leftWing = unit.at < geo.half;
    const X = u => (leftWing ? x + u : x + w - u);
    const room = w - fH * .48;
    if (unit.type === 'offices') {
      const presence = bump(hour, 8.6, 17.4, 1);
      let c = fH * .08;
      let i = 0;
      while (c + fH * .5 <= room) {
        if (noise(seed + i * 7) < share * presence) person(X(c + fH * .22), floorY, (seed * 31 + i * 97) & 4095, 0, 2, leftWing ? 1 : -1);
        c += fH * .58;
        i++;
      }
      return;
    }
    let presence;
    let max;
    if (unit.type === 'retail') {
      presence = bump(hour, 9, 21);
      max = Math.max(1, Math.floor(room / (fH * .45)));
    } else if (unit.type === 'hotel') {
      presence = .3 + .7 * Math.max(bump(hour, 18, 23.5), hour < 7 ? 1 : 0);
      max = 1;
    } else {
      presence = .15 + .85 * Math.max(bump(hour, 17.5, 23.5), hour < 8 ? 1 : 0);
      max = w >= geo.slotW * 3 ? 2 : 1;
    }
    const n = Math.round(max * share * presence + noise(seed) * .45);
    for (let i = 0; i < n; i++) {
      const base = fH * .2 + noise(seed + i * 13) * Math.max(1, room - fH * .3);
      const sway = Math.sin(t * .4 + seed + i * 2) * fH * .08;
      const walking = unit.type === 'retail' && i % 2 === 1;
      const px = clamp(base + (walking ? Math.sin(t * .25 + i) * fH * .3 : sway * .3), fH * .12, Math.max(fH * .12, room));
      person(X(px), floorY, (seed * 17 + i * 211) & 4095, t * 6 + i, walking ? 1 : 0, Math.cos(t * .25 + i) > 0 ? 1 : -1);
    }
  }

  function floorImage(property, stats, i, night, hour) {
    const floor = property.floors[i];
    const row = stats?.floors?.[i];
    const units = floor?.units ?? [];
    const rising = row?.built === false;
    let key = `${rising ? 2 : row ? (row.ready ? 1 : 0) : 1}${Math.round(night * 4)}${hour >= 8 && hour < 18 ? 1 : 0}`;
    for (const [u, unit] of units.entries()) {
      const data = row?.units?.[u];
      const leased = data ? data.leased : Boolean(unit.tenant);
      key += `|${unit.type}${unit.at},${unit.w}${leased ? 1 : 0}${(data ? data.occupied > 0 : leased) ? 1 : 0}`;
    }
    const cached = floorCache.get(i);
    if (cached?.key === key) return cached.image;
    const { fH, slab } = geo;
    const w = geo.bx1 - geo.bx0;
    const image = cached?.image ?? surface(w * ratio, fH * ratio);
    const g = image.getContext('2d');
    g.setTransform(ratio, 0, 0, ratio, -geo.bx0 * ratio, 0);
    g.clearRect(geo.bx0, 0, w, fH);
    const top = slab;
    const h = fH - slab;
    g.fillStyle = '#263940';
    g.fillRect(geo.bx0, 0, w, fH);
    // Bare shell where no unit stands yet: raw concrete with a faint setting-out grid.
    for (const [a, b] of freeRuns(property, i)) {
      const x = geo.slotX(a);
      const ww = (b - a) * geo.slotW;
      g.fillStyle = '#4f5d61';
      g.fillRect(x, top, ww, h);
      g.fillStyle = '#5c6b6e';
      for (let s = 0; s <= b - a; s++) g.fillRect(x + s * geo.slotW - .5, top, 1, h);
      g.fillRect(x, top + h * .5, ww, 1);
      g.fillStyle = '#6d7b7c';
      g.fillRect(x, top + h - fH * .04, ww, fH * .04);
    }
    for (const [u, unit] of units.entries()) {
      const data = row?.units?.[u];
      const leased = data ? data.leased : Boolean(unit.tenant);
      const occupied = data ? data.occupied > 0 : leased;
      const x = geo.slotX(unit.at);
      const uw = unit.w * geo.slotW;
      unitArt(g, unit, x, top, uw, h, leased, occupied, night, i * 31 + unit.at * 7, hour >= 8 && hour < 18);
      g.fillStyle = '#2e4446';
      g.fillRect(x, top, 1.5, h);
      g.fillRect(x + uw - 1.5, top, 1.5, h);
    }
    // Core: lift shafts with landing doors, and the stair.
    g.fillStyle = '#30454b';
    g.fillRect(geo.coreX0, top, geo.coreX1 - geo.coreX0, h);
    for (const shaft of geo.shafts) {
      g.fillStyle = '#192f39';
      g.fillRect(shaft.x, 0, shaft.w, fH);
      g.fillStyle = '#7d958f';
      g.fillRect(shaft.x - 1, fH - fH * .64, 1.5, fH * .64);
      g.fillRect(shaft.x + shaft.w - .5, fH - fH * .64, 1.5, fH * .64);
      g.fillRect(shaft.x - 1, fH - fH * .65, shaft.w + 2, 1.5);
      g.fillStyle = '#e8d58f';
      g.fillRect(shaft.x + shaft.w + 1.5, fH - fH * .36, 2, 2);
    }
    g.strokeStyle = '#5b7272';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(geo.stairX, fH);
    g.lineTo(geo.stairX + geo.stairW, fH * .5);
    g.lineTo(geo.stairX, top + 2);
    g.stroke();
    if (rising) {
      // Still going up: bare frame with cross bracing over whatever is planned there.
      g.fillStyle = '#3b4a4ee6';
      g.fillRect(geo.bx0, 0, w, fH);
      g.strokeStyle = '#d8c690';
      g.lineWidth = 1.4;
      const bays = Math.max(2, Math.round(w / (fH * 1.6)));
      g.beginPath();
      for (let b = 0; b < bays; b++) {
        const left = geo.bx0 + b * w / bays;
        g.moveTo(left + 3, fH - 2);
        g.lineTo(left + w / bays - 3, top + 2);
        g.moveTo(left + 3, top + 2);
        g.lineTo(left + w / bays - 3, fH - 2);
        g.fillStyle = '#8d9a92';
        g.fillRect(left, top, 3, h);
      }
      g.stroke();
    } else if (row && !row.ready) {
      g.fillStyle = '#16242cb8';
      g.fillRect(geo.bx0, 0, w, fH);
    }
    g.fillStyle = '#b8c3ac';
    g.fillRect(geo.bx0, 0, w, slab);
    floorCache.set(i, { key, image });
    return image;
  }

  // ---- lobby -------------------------------------------------------------------------------------
  function lobby(ops) {
    const { fH, slab, lobbyH } = geo;
    const top = -lobbyH;
    const w = geo.x1 - geo.x0;
    rect(geo.x0, top, w, lobbyH, '#8a947f');
    rect(geo.x0, top, w, slab, '#b8c3ac');
    // Tall back glazing.
    const panes = Math.max(2, Math.round(w / (fH * 1.1)));
    for (let i = 0; i < panes; i++) {
      const x = geo.x0 + fH * .15 + i * (w - fH * .3) / panes;
      rect(x, top + lobbyH * .14, (w - fH * .3) / panes - 4, lobbyH * .6, i % 2 ? '#b7c4b0' : '#aebdb0');
      rect(x, top + lobbyH * .44, (w - fH * .3) / panes - 4, 1, '#8b9a8e');
    }
    rect(geo.x0, -fH * .06, w, fH * .06, '#bcac8c');
    // Doors at both ends.
    for (const x of [geo.bx0, geo.x1 - fH * .02]) {
      rect(x, -fH * .66, fH * .3, fH * .66, '#cddbd2');
      rect(x + fH * .02, -fH * .63, fH * .26, fH * .63, '#9fbcb6');
      rect(x + fH * .145, -fH * .63, 1.5, fH * .63, '#6f8783');
    }
    // Reception desk, plants and a bench.
    const deskX = geo.coreX0 - fH * 1.45;
    if (deskX > geo.x0 + fH * .6) {
      rect(deskX, -fH * .3, fH * .95, fH * .3, '#725e51');
      rect(deskX - 2, -fH * .33, fH * .95 + 4, fH * .04, '#d6b58a');
      rect(deskX + fH * .6, -fH * .44, fH * .2, fH * .12, '#314a51');
      if (ops?.manager) person(deskX + fH * .32, 0, 1234, 0, 2, 1);
      rect(deskX - fH * .55, -fH * .14, fH * .14, fH * .14, '#b07a5a');
      rect(deskX - fH * .6, -fH * .44, fH * .24, fH * .3, '#6f9a6b');
    }
    if (!geo.sd) {
      const bx = geo.coreX1 + fH * .5;
      rect(bx, -fH * .16, fH * .7, fH * .05, '#8a6a52');
      rect(bx + fH * .04, -fH * .11, fH * .04, fH * .11, '#55443a');
      rect(bx + fH * .62, -fH * .11, fH * .04, fH * .11, '#55443a');
    }
    // Core at lobby level.
    rect(geo.coreX0, top + slab, geo.coreX1 - geo.coreX0, lobbyH - slab, '#3a5157');
    for (const shaft of geo.shafts) {
      rect(shaft.x, top, shaft.w, lobbyH, '#192f39');
      rect(shaft.x - 1, -fH * .66, shaft.w + 2, 1.5, '#a6b8a8');
    }
    if (geo.sd) {
      // Metro entrance: a lit sign and the escalator well dropping to the concourse.
      const e = geo.esc[0];
      const sx = e.tx + fH * .55;
      // The escalator's balustrade sinks into the floor opening as it heads down.
      const rail = fH * .24;
      const dip = rail * (e.bx - e.tx) / (e.by - e.ty);
      poly([e.tx - fH * .1, -rail, e.tx, -rail, e.tx + dip, 0, e.tx - fH * .1, 0], 'rgba(216,232,226,.5)');
      line(e.tx - fH * .1, -rail, e.tx, -rail, '#22343a', Math.max(1.5, fH * .04));
      line(e.tx, -rail, e.tx + dip, 0, '#22343a', Math.max(1.5, fH * .04));
      rect(e.tx - fH * .1, -rail, 2, rail, '#22343a');
      rect(e.tx - fH * .12, -fH * .02, dip + fH * .3, fH * .02, '#e8d58f');
      rect(sx - 1, top + slab, 2, lobbyH * .2, '#55676b');
      const sy = top + lobbyH * .22;
      const sw = fH * .52;
      const sh = fH * .34;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(sx - sw / 2, sy, sw, sh, fH * .06) : ctx.rect(sx - sw / 2, sy, sw, sh);
      ctx.fillStyle = LIVERY.sign;
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = Math.max(1.5, fH * .045);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(sx - sw * .26, sy + sh * .78);
      ctx.lineTo(sx - sw * .26, sy + sh * .24);
      ctx.lineTo(sx, sy + sh * .58);
      ctx.lineTo(sx + sw * .26, sy + sh * .24);
      ctx.lineTo(sx + sw * .26, sy + sh * .78);
      ctx.stroke();
      const lines = geo.station.lines ?? [];
      for (const [i, id] of lines.slice(0, 4).entries()) rect(sx - sw / 2 + i * sw / 4 + 1, sy + sh + 2, sw / 4 - 2, fH * .05, COLORS[id] ?? '#9bb0a8');
      if (!lines.length) rect(sx - sw / 2, sy + sh + 2, sw, fH * .05, '#6d7b7c');
      if (geo.station.canopy) {
        const cx = geo.bx1;
        rect(cx, -fH * .78, fH * .9, fH * .06, '#c9d6cf');
        rect(cx + fH * .82, -fH * .72, 2, fH * .72, '#55676b');
      }
    }
    rect(geo.bx0, top, 5, lobbyH - fH * .66, '#9cae9b');
    rect(geo.x1, top, 5, lobbyH - fH * .66, '#96a898');
  }

  // ---- lifts -------------------------------------------------------------------------------------
  function liftY(pos) {
    const base = Math.floor(pos);
    const k = pos - base;
    const a = geo.levelY(base);
    return k ? a + (geo.levelY(base + 1) - a) * k : a;
  }

  function liftCars(sim, viewTop, viewBottom, topY) {
    const { fH } = geo;
    const carH = fH * .66;
    for (const [i, lift] of sim.lifts.entries()) {
      const shaft = geo.shafts[i];
      const y = liftY(lift.pos);
      if (y < viewTop || y - carH > viewBottom) continue;
      line(shaft.cx, topY, shaft.cx, y - carH, '#7b96917e', 1);
      rect(shaft.x + 1, y - carH, shaft.w - 2, carH, '#a1bca6');
      rect(shaft.x + 2.5, y - carH + 2.5, shaft.w - 5, carH - 4, '#d3ddcc');
      rect(shaft.x + 1, y - carH, shaft.w - 2, 2, '#f2d4a2');
      const n = Math.min(3, lift.riders.length);
      for (let r = 0; r < n; r++) {
        const rider = lift.riders[r];
        const px = shaft.x + shaft.w * (n === 1 ? .5 : .28 + r * (.44 / Math.max(1, n - 1)));
        ctx.save();
        ctx.beginPath();
        ctx.rect(shaft.x + 2, y - carH, shaft.w - 4, carH);
        ctx.clip();
        person(px, y - 1.5, rider.look, 0, 0, rider.face);
        ctx.restore();
      }
      // Sliding doors.
      const leaf = (shaft.w - 4) / 2 * (1 - lift.open);
      if (leaf > .5) {
        ctx.globalAlpha = .45;
        rect(shaft.x + 2, y - carH + 2, leaf, carH - 3, '#6f8f8a');
        rect(shaft.x + shaft.w - 2 - leaf, y - carH + 2, leaf, carH - 3, '#6f8f8a');
        ctx.globalAlpha = 1;
      }
    }
  }

  // ---- frame -------------------------------------------------------------------------------------
  function draw(state, id, stats, focus) {
    const box = canvas.getBoundingClientRect();
    const width = Math.max(1, box.width);
    height = Math.max(1, box.height);
    ratio = Math.min(2, (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1);
    const pixels = [Math.round(width * ratio), Math.round(height * ratio)];
    if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) {
      canvas.width = pixels[0];
      canvas.height = pixels[1];
    }
    const property = state.holdings[id];
    const ops = property.operations ?? {};
    const st = state.stations?.[id];
    const inService = Boolean(st?.lines?.length);
    const g = layout(width, property, st, inService);
    bakeSprites();
    const { fH, slab, lobbyH } = g;
    const n = property.floors.length;
    const maxFloors = (FOOTPRINTS[property.footprint] ?? FOOTPRINTS.standard).floors;
    const roofY = -lobbyH - n * fH;
    const buttonY = roofY - fH * .55;
    const sceneTop = buttonY - fH * .75;
    const sceneBottom = g.rowBottom(Math.max(g.garage, g.sd, 0)) + fH * .5;
    // Open on the whole tower when it fits; otherwise on the street, lobby and as many floors as
    // fit up to the roof's add button, with the street no lower than 85% down.
    const span = sceneBottom - sceneTop;
    const reset = Math.round(span <= height ? -sceneTop + (height - span) / 2 :
      clamp(-sceneTop + 4, height * .62, height * .85));
    // Let the basements scroll up past the panel and tool bar that sit over the bottom of the view.
    const below = Math.min(260, height * .4);
    bounds = { lo: Math.min(reset, height - sceneBottom - below), hi: Math.max(reset, -sceneTop), reset };
    if (id !== lastTower) {
      lastTower = id;
      originY = reset;
    }
    originY = clamp(originY, bounds.lo, bounds.hi);
    const oy = Math.round(originY);
    const viewTop = -oy;
    const viewBottom = height - oy;

    const hour = hourOf(state);
    const night = nightOf(hour);
    const rush = rushOf(hour);
    if (placesFor !== stats || !places || places.geo !== g) {
      placesFor = stats;
      places = placesOf(property, stats);
      places.geo = g;
    }
    const total = places.officeWeight + places.homeWeight + places.retailWeight + places.hotelWeight;
    const volume = stats ? (stats.homes ?? 0) + (stats.jobs ?? 0) + (stats.shops ?? 0) : total;
    let garageFill = .1;
    if (total > 0) {
      const demand = (places.officeWeight * bump(hour, 8.5, 17.5, 1.2) * .95 +
        places.homeWeight * (1 - .65 * bump(hour, 9, 17, 1.5)) * .9 +
        places.retailWeight * bump(hour, 10, 20) * .5 + places.hotelWeight * .6) / total;
      const share = ops.cars > 0 ? clamp((ops.drivers ?? 0) / ops.cars, .15, 1) : .7;
      garageFill = clamp(.08 + demand * share, 0, .95);
    }
    const time = now() / 1000;
    const dt = lastTime === null ? 0 : time - lastTime;
    lastTime = time;
    const sim = people.step(g, {
      hour, rush, rushN: clamp(rush / 1.6, .1, 1), places, volume, busy: clamp(volume / 150, 0, 1), garageFill, inService,
      cap: width < 550 ? 45 : 80,
    }, dt, `${g.key}|${id}`);
    options.inspect?.(sim, g);

    ctx.setTransform(ratio, 0, 0, ratio, 0, oy * ratio);
    background(width, viewTop, viewBottom, hour, night, Math.min(sceneTop, -height));

    // Basements first: they sit behind the street band.
    const garage = garageLevels(viewTop, viewBottom, sim);
    const stationRect = station(viewTop, viewBottom, sim);
    if (g.coreBottom > 0) {
      const bottom = g.rowBottom(g.coreBottom);
      rect(g.coreX0, g.R, g.coreX1 - g.coreX0, bottom - g.R, '#3a5157');
      for (const shaft of g.shafts) rect(shaft.x, 0, shaft.w, bottom, '#192f39');
      for (let k = 1; k <= g.coreBottom; k++) {
        for (const shaft of g.shafts) rect(shaft.x - 1, g.rowBottom(k) - fH * .66, shaft.w + 2, 1.5, '#a6b8a8');
      }
    }

    // Building shell.
    const shade = Math.min(26, Math.max(10, (g.bx1 - g.bx0) * .045));
    poly([g.bx1, roofY, g.bx1 + shade, roofY - shade * .47, g.bx1 + shade, -shade * .47, g.bx1, 0], '#3b555d');
    for (let i = 0; i <= n; i++) {
      const y = roofY + i * fH;
      if (y < viewTop - fH || y > viewBottom + fH) continue;
      poly([g.bx1, y, g.bx1 + shade, y - shade * .47, g.bx1 + shade, y - shade * .47 + 2.4, g.bx1, y + 2.4], '#728b85');
    }
    rect(g.bx0, roofY, g.bx1 - g.bx0, -roofY, '#263940');
    const floors = [];
    const units = [];
    const empty = [];
    const t = time;
    const w = g.bx1 - g.bx0;
    for (let i = 0; i < n; i++) {
      const y = g.levelY(i + 1) - fH;
      floors.push({ x: g.bx0, y: y + oy, w, h: fH });
      const floor = property.floors[i];
      const row = stats?.floors?.[i];
      units.push((floor?.units ?? []).map(unit => ({ x: g.slotX(unit.at), y: y + slab + oy, w: unit.w * g.slotW, h: fH - slab })));
      empty.push(freeRuns(property, i).map(([a, b]) => ({ x: g.slotX(a), y: y + slab + oy, w: (b - a) * g.slotW, h: fH - slab, at: a, slots: b - a })));
      if (y > viewBottom || y + fH < viewTop) continue;
      ctx.drawImage(floorImage(property, stats, i, night, hour), g.bx0, y, w, fH);
      if (!row || row.ready) {
        for (const [u, unit] of (floor?.units ?? []).entries()) {
          const data = row?.units?.[u];
          if (data ? !data.leased : !unit.tenant) continue;
          unitPeople(unit, g.slotX(unit.at), y + slab, unit.w * g.slotW, fH - slab, data, hour, t, i * 31 + unit.at * 7);
        }
      }
      text(String(i + 1), g.bx0 - 4, y + fH * .55, '#c8d2bd99', Math.max(8, Math.round(fH * .18)), 'right', 700);
    }
    // A 70-storey tower would keep 70 floor bitmaps: keep only those near the view.
    if (floorCache.size > CACHE_FLOORS) {
      const near = i => {
        const y = g.levelY(i + 1) - fH;
        return y < viewBottom + fH * 8 && y + fH > viewTop - fH * 8;
      };
      for (const i of floorCache.keys()) if (!near(i)) floorCache.delete(i);
    }
    rect(g.bx0, roofY, 5, -roofY - lobbyH, '#9cae9b');
    rect(g.x1, roofY, 5, -roofY - lobbyH, '#96a898');
    lobby(ops);

    // Moving people indoors, in the station and the garage, then lift cars over the shafts.
    liftCars(sim, viewTop, viewBottom, roofY);
    for (const agent of sim.agents) {
      if (agent.hidden || agent.mode === 3) continue;
      if (agent.y < viewTop - fH || agent.y - fH > viewBottom) continue;
      person(agent.x, agent.y, agent.look, agent.phase, agent.walk ? 1 : 0, agent.face);
    }
    for (const car of sim.moving) garageCar(car, false);

    street(width, sim, night);

    // Roof and the add-floor button.
    const roofEdge = roofY - 4;
    poly([g.bx0 - 2, roofEdge, g.bx0 + shade, roofEdge - shade * .47, g.bx1 + shade + 2, roofEdge - shade * .47, g.bx1 + 2, roofEdge],
      focus === 'roof' ? '#d7c38c' : '#a3b5a2');
    rect(g.bx0 - 2, roofEdge, g.bx1 - g.bx0 + 4, 5, '#bdc8aa');
    rect(g.bx0 + w * .12, roofEdge - fH * .22, fH * .5, fH * .22, '#8a9a94');
    rect(g.bx0 + w * .7, roofEdge - fH * .3, fH * .3, fH * .3, '#7f908b');
    const bx = g.bx0 + w * .49;
    const by = buttonY;
    ctx.beginPath();
    ctx.arc(bx, by, 11, 0, Math.PI * 2);
    ctx.fillStyle = n < maxFloors ? '#e0eba8' : '#7b968f';
    ctx.fill();
    rect(bx - 5, by - .8, 10, 1.6, '#31504c');
    if (n < maxFloors) rect(bx - .8, by - 5, 1.6, 10, '#31504c');

    // Highlight.
    const outline = (r, inset = 0) => {
      ctx.strokeStyle = '#f7d79a';
      ctx.lineWidth = 2;
      ctx.strokeRect(r.x + inset, r.y - oy + inset, r.w - inset * 2, r.h - inset * 2);
    };
    const floorFocus = typeof focus === 'number' ? { floor: focus } : focus && typeof focus === 'object' ? focus : null;
    if (floorFocus && floors[floorFocus.floor]) {
      if (Number.isInteger(floorFocus.unit) && units[floorFocus.floor][floorFocus.unit]) outline(units[floorFocus.floor][floorFocus.unit], 1);
      else outline(floors[floorFocus.floor], 1);
    }
    const lobbyRect = { x: g.bx0, y: -lobbyH + oy, w, h: lobbyH };
    const garageRects = garage.map(r => ({ ...r, y: r.y + oy }));
    const stationOut = stationRect ? { ...stationRect, y: stationRect.y + oy } : null;
    if (focus === 'garage') for (const r of garageRects) outline(r, 1);
    if (focus === 'station' && stationOut) outline(stationOut, 1);
    if (focus === 'lobby') outline(lobbyRect, 1);

    return { roof: { x: bx - 53, y: by - 14 + oy, w: 106, h: 29 }, floors, units, empty, lobby: lobbyRect,
      garage: garageRects, station: stationOut, ground: oy };
  }

  function scrollBy(dy) {
    originY = clamp(originY - dy, bounds.lo, bounds.hi);
  }

  function resetView() {
    originY = bounds.reset || Math.round(height * .62);
  }

  return { draw, scrollBy, resetView };
}
