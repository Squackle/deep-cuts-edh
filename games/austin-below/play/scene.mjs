import { DISTRICTS, trainPosition } from './simulation.mjs';

const WIDTH = 1050;
const HEIGHT = 650;
const FRONT = 9.5;
const DEPTH = 55;

function iso(x, y, z = 0) {
  return [302 + 53 * x - 28 * y, 188 + 14 * x + 21 * y - z];
}

function colorBetween(a, b, rate) {
  return a.map((value, index) => value + (b[index] - value) * rate);
}

export function createScene(canvas, markers) {
  const display = canvas.getContext('2d');
  let ctx = display;
  const background = document.createElement('canvas');
  background.width = WIDTH;
  background.height = HEIGHT;
  let transform = { scale: 1, x: 0, y: 0 };
  let cachedView = '';

  function polygon(points, fill, stroke) {
    ctx.beginPath();
    for (const [i, point] of points.entries()) {
      if (i) ctx.lineTo(...point);
      else ctx.moveTo(...point);
    }
    ctx.closePath();
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }

  function line(points, stroke, width = 1) {
    ctx.beginPath();
    for (const [index, point] of points.entries()) {
      if (index) ctx.lineTo(...point);
      else ctx.moveTo(...point);
    }
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.stroke();
  }

  function plane(x, y, w, d, z, fill, stroke) {
    polygon([iso(x, y, z), iso(x + w, y, z), iso(x + w, y + d, z), iso(x, y + d, z)], fill, stroke);
  }

  function cube(x, y, w, d, low, high, colors, stroke) {
    const [roof, face, side] = colors;
    polygon([iso(x + w, y, high), iso(x + w, y + d, high), iso(x + w, y + d, low), iso(x + w, y, low)], side, stroke);
    polygon([iso(x, y + d, high), iso(x + w, y + d, high), iso(x + w, y + d, low), iso(x, y + d, low)], face, stroke);
    plane(x, y, w, d, high, roof, stroke);
  }

  function towerShape(x, y, w, d, height, theme, seed) {
    const palettes = [
      ['#455765', '#293d4b', '#223543', '#6e8b92'],
      ['#585964', '#394550', '#2b3948', '#ad8d80'],
      ['#4a6469', '#304951', '#263e47', '#7c9f94'],
    ];
    const tint = palettes[theme];
    cube(x, y, w, d, 0, height, tint, '#ffffff18');
    for (let level = 11; level < height - 5; level += 11) {
      for (let j = .11; j < w - .13; j += .22) {
        const lit = Math.sin(j * 820 + level * 62 + seed) > .35;
        polygon([iso(x + j, y + d, level), iso(x + j + .12, y + d, level), iso(x + j + .12, y + d, level + 4), iso(x + j, y + d, level + 4)], lit ? tint[3] : '#172b36');
      }
      line([iso(x + w, y + .06, level), iso(x + w, y + d - .08, level)], '#81979c40', 2);
    }
    cube(x + .14, y + .14, Math.max(.15, w - .38), Math.max(.15, d - .3), height, height + 5, ['#6b797c', '#475962', '#354852']);
  }

  function tree(x, y, size) {
    const base = iso(x, y);
    const [cx, cy] = iso(x, y, size * .8);
    polygon([[base[0] - 5, base[1]], [base[0] + 6, base[1] - 2], [base[0] + 13, base[1] + 2], [base[0] + 4, base[1] + 4]], '#162a2866');
    line([base, [cx, cy]], '#736e52', 1.5);
    polygon([[cx - size * .53, cy + 3], [cx - size * .35, cy - size * .43], [cx + 2, cy - size * .68], [cx + size * .48, cy - 2], [cx + size * .37, cy + size * .24], [cx, cy + size * .41]], '#3a6453');
    polygon([[cx - size * .5, cy + 3], [cx - size * .35, cy - size * .43], [cx + 2, cy - size * .68], [cx + 1, cy + size * .1]], '#537962');
  }

  function cityBase(cutaway) {
    const sky = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, '#101b2a');
    sky.addColorStop(.48, '#24394a');
    sky.addColorStop(1, '#152935');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const glow = ctx.createRadialGradient(790, 200, 25, 790, 200, 330);
    glow.addColorStop(0, '#cf987567');
    glow.addColorStop(1, '#ce987500');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, WIDTH, 490);
    ctx.beginPath();
    ctx.arc(805, 194, 69, 0, Math.PI * 2);
    ctx.fillStyle = '#e0aa827b';
    ctx.fill();
    for (let i = 0; i < 38; i++) {
      const x = (i * 91 + 5) % 1070;
      const height = 15 + (i * 73 % 95);
      const width = 16 + (i * 23 % 45);
      ctx.fillStyle = i % 3 === 0 ? '#29394b' : '#304254';
      ctx.fillRect(x, 344 - height, width, height + 80);
      if (i % 6 === 0) ctx.fillRect(x + width * .42, 336 - height, width * .15, 10);
    }
    const river = ctx.createLinearGradient(0, 325, 0, HEIGHT);
    river.addColorStop(0, '#294953');
    river.addColorStop(1, '#25404d');
    polygon([[0, 402], [1050, 552], [1050, 650], [0, 650]], river);
    for (let i = 0; i < 63; i++) {
      const x = (i * 131 % 1097) - 36;
      const y = 420 + (i * 47 % 253);
      line([[x, y], [x + 18 + (i * 19 % 50), y + 4]], i % 5 ? '#68939c26' : '#91bdba43');
    }
    cue('LADY BIRD LAKE', 339, 547, '#a8c6c9', 13, .25);
    const wallDepth = cutaway ? 100 : 17;
    cube(0, 0, 13.4, FRONT, -wallDepth, 0, ['#46565a', '#26373f', '#293c42'], '#78918c4d');
    if (cutaway) {
      for (let i = 0; i < 130; i++) {
        const x = i * 1.57 % 13.4;
        const depth = 10 + (i * 11 % 89);
        line([iso(x, FRONT, -depth), iso(Math.min(13.4, x + .08 + .015 * (i % 12)), FRONT, -depth - 1)], '#8ca6a334');
      }
      for (const depth of [13, 21, 83, 91]) {
        line([iso(0, FRONT, -depth), iso(13.4, FRONT, -depth)], '#b09d7770');
      }
    }
    plane(0, 8.82, 13.4, .67, 1, '#50695d');
    line([iso(0, 9.24, 2), iso(13.4, 9.24, 2)], '#9b9a77', 1.5);
    for (const y of [.21, 3.0, 6.86, 8.28]) {
      plane(0, y, 13.4, .53, .5, '#263640');
      for (let x = .1; x < 13.2; x += .43) line([iso(x, y + .26, 1), iso(x + .17, y + .26, 1)], '#aeb3a080');
      line([iso(0, y, 1), iso(13.4, y, 1)], '#919c93');
    }
    for (const x of [.43, 4.23, 7.5, 11.64, 12.98]) {
      plane(x, .2, .35, 8.63, 1.2, '#293b45');
      for (let y = .3; y < 8.7; y += .45) line([iso(x + .17, y, 1.3), iso(x + .17, y + .18, 1.3)], '#a9b4ac77');
    }
    for (let i = 0; i < 16; i++) {
      const x = .27 + i * .79;
      tree(x, 8.94, 8 + i % 5);
    }
    for (const [x, y, w, d] of [[.9, 4, 2.88, 2.7], [8.02, 4, 3.28, 2.7], [4.83, 4.05, 2.2, 2.44]]) {
      plane(x, y, w, d, 1.5, '#657471', '#98a19a');
      for (let k = .23; k < w; k += .23) line([iso(x + k, y, 2), iso(x + k, y + d, 2)], '#b6c2ad28');
      for (let k = .37; k < d; k += .37) line([iso(x, y + k, 2), iso(x + w, y + k, 2)], '#b6c2ad28');
    }
    const blocks = [
      [.9, .65, 1.1, 1.25, 57, 0], [2.48, .49, 1.2, 1.4, 83, 2],
      [4.9, .72, 1.05, 1.45, 118, 1], [6.13, 1.1, .72, 1.34, 61, 2],
      [8.16, .65, 1.06, 1.75, 147, 0], [9.74, .78, 1.19, 1.37, 108, 1],
      [12.16, .55, .65, 1.28, 61, 0], [1.12, 3.69, .7, .80, 37, 2],
      [5.18, 3.54, 1.38, 1.37, 45, 1], [6.23, 5.37, .72, 1.04, 19, 2],
      [8.2, 3.55, .86, 1.12, 49, 2], [12.16, 4.25, .66, 2.05, 54, 1],
    ];
    for (const [i, block] of blocks.entries()) towerShape(...block, i);
    cube(8.36, .91, .65, 1.18, 147, 165, ['#54626e', '#384e59', '#263542']);
    line([iso(8.69, 1.12, 165), iso(8.69, 1.12, 184)], '#a5a7a2');
    for (const [x, y] of [[1.02,6.32],[3.64,6.42],[4.98,6.3],[6.77,4.57],[8.31,6.4],[11.03,6.28],[12.54,7.62],[3.53,4.52]]) tree(x,y,11);
  }

  function cue(text, x, y, color, size = 11, rotation = 0) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.fillStyle = color;
    ctx.font = `700 ${size}px system-ui`;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  function commuter(x, y, index, time) {
    const [cx, cy] = iso(x, y, 2);
    const stride = Math.sin(time * 11 + index) * 1.8;
    const palettes = ['#ffd18b', '#abdecb', '#eb987a', '#add5ec', '#ddd1ab'];
    line([[cx - 2, cy + 1], [cx + 2, cy + 2]], '#0e20266b', 2);
    line([[cx, cy - 4], [cx + stride, cy], [cx + 1, cy + 1]], '#14282e', 1.4);
    line([[cx, cy - 4], [cx, cy - 8]], palettes[index % palettes.length], 2.7);
    ctx.fillStyle = '#f6c6a0';
    ctx.fillRect(cx - 1, cy - 11, 2.2, 2.4);
  }

  function playerTower(state, site, selected) {
    const tower = state.towers[site];
    const [x, y] = DISTRICTS[site].lot;
    const [stationX, stationY] = DISTRICTS[site].entrance;
    const accent = selected === site ? '#d4f7a7' : '#799f98';
    const height = 14 + tower.floors.length * 27;
    const lot = [x - .22, y - .19, 1.76, 1.77];
    plane(...lot, 2.2, '#445b5c', accent);
    cube(x, y, 1.3, 1.36, 2, 14, ['#739097', '#365965', '#2a444e'], '#93aeaa');
    for (let floor = 0; floor < tower.floors.length; floor++) {
      const type = tower.floors[floor];
      const low = floor * 27 + 14;
      const high = low + 27;
      const active = floor < Math.min(tower.power, tower.water);
      const colors = type === 'apartment' ? ['#8bafa4', '#466b67', '#315257'] : type === 'office' ? ['#849cad', '#426477', '#2d495d'] : ['#caa071', '#865d46', '#624639'];
      cube(x, y, 1.3, 1.36, low, high, colors, '#b6d3c6a0');
      for (let i = 0; i < 5; i++) {
        const wx = x + .12 + i * .23;
        const lit = active && ((floor * 3 + i + site) % 5 !== 0);
        polygon([iso(wx, y + 1.36, low + 5), iso(wx + .15, y + 1.36, low + 5), iso(wx + .15, y + 1.36, high - 6), iso(wx, y + 1.36, high - 6)], lit ? (type === 'office' ? '#96c3cc' : '#ffe2a1') : '#203741');
      }
      for (let i = 0; i < 4; i++) {
        const wy = y + .17 + i * .27;
        polygon([iso(x + 1.3, wy, low + 7), iso(x + 1.3, wy + .14, low + 7), iso(x + 1.3, wy + .14, high - 6), iso(x + 1.3, wy, high - 6)], active ? '#a9c3ad80' : '#152e40');
      }
    }
    cube(x + .19, y + .19, .53, .56, height, height + 8, ['#a3b6ad', '#657b7d', '#415a61'], '#bad0c3');
    const [px, py] = iso(x + .66, y + 1.37, 11);
    line([[px - 8, py - 2], [px + 9, py + 2]], '#cfeaaf', 3);
    if (tower.parking) {
      plane(x + 1.51, y + .34, .47, 1.15, 3, '#1c3442', '#88b6bc');
      for (let i = 0; i < 3; i++) cube(x + 1.56, y + .41 + i * .35, .27, .19, 3, 7, ['#acaaa0', '#6c898b', '#52656e']);
    }
    plane(stationX - .31, stationY - .27, .62, .58, 2, tower.station ? '#405f57' : '#263d41', accent);
    if (tower.station) {
      cube(stationX - .23, stationY - .13, .46, .37, 2, 17, ['#c6e5b1', '#54766a', '#365651'], '#94b99b');
      const [sx, sy] = iso(stationX, stationY + .25, 13);
      cue('M', sx - 3, sy + 3, '#efffd4', 9);
    }
  }

  function underground(state, pending) {
    const start = DISTRICTS[0].entrance[0];
    const end = DISTRICTS[1].entrance[0];
    const at = (x, offset = 0) => iso(x, FRONT, -DEPTH + offset);
    if (state.line) {
      line([at(start - .6), at(end + .6)], '#10212a', 46);
      line([at(start - .58, 19), at(end + .58, 19)], '#819d92', 2);
      for (let x = start - .57; x < end + .60; x += .20) line([at(x, -17), at(x + .06, -11)], '#5b736d', 2);
      line([at(start - .55, -13), at(end + .55, -13)], '#a9c4b5', 2);
      line([at(start - .55, -19), at(end + .55, -19)], '#618476', 1.5);
      for (let x = start - .27; x < end + .3; x += .62) line([at(x, 14), at(x + .12, 14)], '#9dd5ae', 2);
    } else {
      ctx.setLineDash([7, 6]);
      line([at(start), at(end)], pending !== null ? '#d9f5a7' : '#7ca993a0', pending !== null ? 3 : 1.5);
      ctx.setLineDash([]);
    }
    for (const [site, tower] of state.towers.entries()) {
      const x = DISTRICTS[site].entrance[0];
      if (!tower.station) continue;
      const [cx, cy] = at(x);
      line([iso(x, FRONT, -4), at(x, 17)], '#182932', 13);
      line([iso(x + .04, FRONT, -4), at(x + .04, 17)], '#83b19a', 2);
      line([at(x - .60, -9), at(x + .58, -9)], '#567a70', 13);
      line([at(x - .60, -1), at(x + .58, -1)], '#c4dc94', 3);
      cue(site === 0 ? 'SEAHOLM' : 'CONGRESS', cx - 27, cy + 29, '#c1cdbd', 9, .255);
      for (let i = 0; i < Math.min(10, state.waiting[site]); i++) {
        const [wx, wy] = at(x - .48 + i * .1, 1);
        ctx.fillStyle = i % 2 ? '#f0ad83' : '#c7e1af';
        ctx.fillRect(wx, wy - 6, 2, 4);
      }
    }
    if (!state.line) return;
    const { position, direction } = trainPosition(state);
    const center = start + (end - start) * position;
    for (let car = 0; car < 2; car++) {
      const x = center + (car - .5) * .50;
      polygon([at(x - .24, -11), at(x + .24, -11), at(x + .24, 2), at(x + .19, 6), at(x - .20, 6), at(x - .24, 3)], '#d9edc4', '#e3fff1');
      line([at(x - .23, -8), at(x + .23, -8)], '#5c8d83', 2);
      for (let window = 0; window < 4; window++) {
        const left = x - .17 + window * .09;
        line([at(left, 0), at(left + .054, 0)], '#285261', 4);
      }
    }
    const head = center + direction * .49;
    line([at(head, -4), at(head + direction * .067, -4)], '#fffac2', 3);
  }

  function draw(state, view, selected, pending) {
    const bounds = canvas.getBoundingClientRect();
    const ratio = Math.min(2, devicePixelRatio || 1);
    const width = Math.round(bounds.width * ratio);
    const height = Math.round(bounds.height * ratio);
    if (!width || !height) return;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const scale = Math.min(bounds.width / WIDTH, bounds.height / HEIGHT);
    transform = { scale, x: (bounds.width - WIDTH * scale) / 2, y: (bounds.height - HEIGHT * scale) / 2 };
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const backdrop = ctx.createLinearGradient(0, 0, 0, bounds.height);
    backdrop.addColorStop(0, '#101b2a');
    backdrop.addColorStop(1, '#253f4c');
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, bounds.width, bounds.height);
    ctx.translate(transform.x, transform.y);
    ctx.scale(scale, scale);
    if (cachedView !== view) {
      ctx = background.getContext('2d');
      cityBase(view === 'cutaway');
      ctx = display;
      cachedView = view;
    }
    ctx.drawImage(background, 0, 0);
    if (view === 'cutaway') underground(state, pending);
    for (const [site, district] of DISTRICTS.entries()) {
      playerTower(state, site, selected);
      const tower = state.towers[site];
      const [sx, sy] = district.entrance;
      const [tx, ty] = district.lot;
      const tripAge = state.elapsed - state.arrivals[site];
      for (let i = 0; i < 10; i++) {
        const progress = (state.elapsed * (.035 + .004 * (i % 3)) + i * .173) % 1;
        commuter(sx - 1.55 + progress * 3, 7.38 + i % 3 * .23, i + site, state.elapsed);
      }
      if (tower.station) {
        const count = Math.min(12, state.liftQueue[site].reduce((total, batch) => total + batch.count, 0));
        for (let i = 0; i < count; i++) {
          const progress = Math.max(0, Math.min(1, (tripAge - i * .09) / 1.75));
          const [x, y] = colorBetween([sx, sy], [tx + .69, ty + 1.43], progress);
          commuter(x + (i % 3 - 1) * .07, y + Math.floor(i / 3) * .10, i, state.elapsed);
        }
      }
      const [mx, my] = iso(sx, sy, 24);
      markers[site].style.left = `${transform.x + mx * scale}px`;
      markers[site].style.top = `${transform.y + my * scale}px`;
    }
  }

  return { draw };
}
