// Low-poly models of the artifacts (Mana Legends 2.7).
// Each is built with the creatures' kit (figures.mjs): the same handful of plain
// low-poly shapes, flat-shaded with a bottom-to-top color gradient, a metal
// sheen on gold and steel, and full-bright glow parts for gems and magic. Each
// follows the object its card's art shows: Bonesplitter's hooked bone blade,
// the Greaves' crackling boots, the Warhammer's heavy head with Loxodon tusks,
// the Sword's fire edge and ice edge, a skull held in Skullclamp, Sol Ring's
// sun, Arcane Signet's seal, Mind Stone's rune and the Jeweled Lotus' gem petals.
// Models are original work, built from code; no card art is traced or copied.
import * as THREE from '../vendor/three.mjs';
import { lock } from './facets.mjs';
import { propBlueprint } from './figures.mjs';

const V2 = (x, y) => new THREE.Vector2(x, y);
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qe = new THREE.Euler();
const AXIS_X = new THREE.Vector3(1, 0, 0), AXIS_Y = new THREE.Vector3(0, 1, 0);

// Euler angles (three.js XYZ order) for a part tilted out by `tilt` about x,
// then turned by `yaw` about y: a petal opening outward at angle `yaw`.
function yawTilt(yaw, tilt) {
  qa.setFromAxisAngle(AXIS_Y, yaw).multiply(qb.setFromAxisAngle(AXIS_X, tilt));
  qe.setFromQuaternion(qa, 'XYZ');
  return [qe.x, qe.y, qe.z];
}
// Where a point `along` the tilted part ends up (for the petals' jewel tips).
function tipOf(yaw, tilt, along, base) {
  return [base[0] + Math.sin(tilt) * Math.sin(yaw) * along, base[1] + Math.cos(tilt) * along, base[2] + Math.sin(tilt) * Math.cos(yaw) * along];
}

// A flat outline given thickness: blades, petals, lightning bolts and runes.
// Points are [x, y] in the xy plane; the slab is `depth` thick along z.
export function slab(points, depth) {
  let area = 0;
  for (let i = 0; i < points.length; i++) { const [x0, y0] = points[i], [x1, y1] = points[(i + 1) % points.length]; area += x0 * y1 - x1 * y0; }
  const ring = area < 0 ? [...points].reverse() : points;
  const face = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([x, y]) => V2(x, y))));
  const fp = face.attributes.position.array;
  const fi = face.index ? Array.from(face.index.array) : [...Array(fp.length / 3).keys()];
  face.dispose();
  const n = fp.length / 3, h = depth / 2;
  const position = [], index = [];
  for (const z of [h, -h]) for (let i = 0; i < n; i++) position.push(fp[i * 3], fp[i * 3 + 1], z);
  for (let t = 0; t < fi.length; t += 3) index.push(fi[t], fi[t + 1], fi[t + 2], fi[t] + n, fi[t + 2] + n, fi[t + 1] + n);
  const base = n * 2;
  for (const [x, y] of ring) position.push(x, y, h, x, y, -h);
  for (let i = 0; i < ring.length; i++) {
    const a = base + i * 2, b = base + ((i + 1) % ring.length) * 2;
    index.push(a, a + 1, b, b, a + 1, b + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}
// A ring with a set number of sides (the figures' low-poly torus has five or six).
function band(r, t, sides = 8, tube = 4) {
  const geo = new THREE.TorusGeometry(r, t, tube, sides);
  geo.userData.sdf = { kind: 'torus', r, t };
  return geo;
}
// A star outline with n points.
function star(n, outer, inner) {
  const points = [];
  for (let i = 0; i < n * 2; i++) {
    const a = Math.PI / 2 + i * Math.PI / n, r = i % 2 ? inner : outer;
    points.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return points;
}
// A lightning bolt, about .3 tall, tip at the bottom.
const BOLT = [[-.02, .3], [-.05, .13], [0, .13], [-.04, 0], [.07, .17], [.02, .17], [.06, .3]];
const MANA = ['#fff3c4', '#4aa8ff', '#7a5a9a', '#ff4a3a', '#3ac06a'];
const JEWELS = ['#ff4a6a', '#4a8aff', '#3ac078', '#a05aff', '#ffd04a'];

const MODELS = {
  // A broad, hooked shard of bone with a notched edge, lashed to a wrapped haft.
  bonesplitter(k, P) {
    const bone = '#e9dfc6', grip = '#5a3a24', wrap = '#34221a', stain = '#8a4a34';
    k.add('root', P.capsule(.042, .24), grip, { p: [0, .2, 0] });
    for (const y of [.11, .19, .27]) k.add('root', P.torus(.048, .014), wrap, { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
    k.add('root', P.rock(.065), bone, { p: [0, .04, 0] });
    k.add('root', P.cyl(.058, .07, .08, 6), '#4a2e1c', { p: [0, .37, 0] });
    const blade = [[-.07, .38], [.09, .38], [.15, .47], [.12, .51], [.2, .59], [.16, .63], [.24, .73], [.19, .77], [.25, .87], [.17, .96], [.05, 1.03], [-.03, .98], [-.08, .84], [-.06, .66], [-.09, .5]];
    k.add('root', slab(blade, .05), bone, { grade: .3, shine: .15 });
    k.add('root', slab([[-.045, .42], [-.005, .42], [-.015, .9], [-.055, .85]], .058), '#c4b38c', { thin: true });
    k.add('root', slab([[.13, .6], [.18, .66], [.15, .7], [.11, .65]], .058), stain, { thin: true });
    k.add('root', slab([[.17, .8], [.22, .86], [.18, .9]], .058), stain, { thin: true });
    for (const z of [-.03,.03]) {
      lock(k,'root','#fff3cd',[.015,.42,z],[.066,.974,z],.037,.018);
      lock(k,'root',grip,[.048,.38,z],[.109,.652,z],.033,.022);
    }
  },
  // A pair of steel greaves, gold-ridged and finned, with lightning crackling round them.
  'lightning-greaves'(k, P) {
    const steel = '#aab6c4', bright = '#d7e0ea', gold = '#e2b86a';
    for (const side of [-1, 1]) {
      const x = side * .17;
      k.add('root', P.box(.15, .09, .28), steel, { p: [x, .05, .05], shine: .8 });
      k.add('root', P.cone(.075, .16, 4), steel, { p: [x, .05, .26], r: [Math.PI / 2, 0, Math.PI / 4], s: [1, 1, .6], shine: .8 });
      k.add('root', P.cyl(.08, .07, .4, 6), steel, { p: [x, .3, -.01], shine: .8 });
      k.add('root', P.box(.035, .34, .03), gold, { p: [x, .31, .07], shine: .6 });
      k.add('root', P.sphere(.085), bright, { p: [x, .53, .02], s: [1, .8, 1], shine: .9 });
      k.add('root', P.cone(.035, .09, 4), gold, { p: [x, .53, .1], r: [Math.PI / 2, 0, 0], shine: .6 });
      k.add('root', P.torus(.085, .016), gold, { p: [x, .12, -.01], r: [Math.PI / 2, 0, 0], shine: .6 });
      k.add('root', slab([[0, 0], [.15, .07], [.03, .11]], .02), gold, { p: [x + side * .075, .13, -.03], r: [0, Math.PI / 2, 0], shine: .6 });
      k.add('root', slab(BOLT, .012), '#bff0ff', { p: [x, .24, .09], s: .55, glow: true });
      k.add('root', slab(BOLT, .014), side > 0 ? '#fff27a' : '#bff0ff', { p: [side * .33, .12, .02], r: [0, 0, side * .35], s: 1.25, glow: true });
    }
    k.add('root', slab(BOLT, .014), '#dff6ff', { p: [0, .38, .06], r: [0, 0, .2], s: .9, glow: true });
    for (const s of [-1,1]) for (const x of [-.05,.05]) {
      lock(k,'root',gold,[s*.17+x,.113,.062],[s*.17+x,.021,.227],.014,.02,{shine:.93});
    }
  },
  // A long-hafted hammer: a heavy steel head with a broad face at either end,
  // a gold Loxodon face plate and ivory tusks sweeping down from it.
  'loxodon-warhammer'(k, P) {
    const steel = '#d6dbe0', gold = '#e8c26a', wood = '#5b3d28', ivory = '#f3ecd8';
    // The haft's ends sit inside the head and the pommel: kept out of the buried-triangle cull.
    k.add('root', P.cyl(.038, .044, .86, 6), wood, { p: [0, .47, 0], thin: true });
    for (const y of [.14, .42, .7]) k.add('root', P.cyl(.052, .052, .045, 6), gold, { p: [0, y, 0], shine: .7 });
    k.add('root', P.gem(.065), gold, { p: [0, .03, 0], shine: .7 });
    k.add('root', P.box(.28, .28, .28), steel, { p: [0, 1.01, 0], shine: .8 });
    for (const side of [-1, 1]) {
      k.add('root', P.cyl(.15, .18, .14, 6), steel, { p: [side * .2, 1.01, 0], r: [0, 0, side * Math.PI / 2], shine: .8 });
      k.add('root', P.cyl(.19, .19, .03, 6), gold, { p: [side * .285, 1.01, 0], r: [0, 0, Math.PI / 2], shine: .8 });
      k.add('root', P.box(.17, .18, .03), gold, { p: [0, 1.02, side * .145], shine: .8 });
      k.add('root', P.gem(.045), '#bfefff', { p: [0, 1.03, side * .165], glow: true });
      for (const tusk of [-1, 1]) k.add('root', P.taper([[tusk * .06, .95, side * .15], [tusk * .12, .85, side * .23], [tusk * .08, .75, side * .28]], .036, .008), ivory);
    }
    k.add('root', P.cone(.065, .15, 5), gold, { p: [0, 1.22, 0], shine: .7 });
    for (const x of [-.21,.21]) for(const z of [-.154,.154]) {
      lock(k,'root',gold,[x,1.139,z*.7],[x,.88,z*.7],.035,.071,{shine:.84});
    }
  },
  // A straight sword with a gold guard set with a red gem and a blue one:
  // flames lick along one edge and ice crystals grow along the other.
  'sword-of-fire-and-ice'(k, P) {
    const steel = '#e3e8ee', gold = '#e8c26a';
    k.add('root', P.capsule(.034, .18), '#3a2a30', { p: [0, .19, 0] });
    k.add('root', P.gem(.055), gold, { p: [0, .06, 0], s: [1, 1.2, 1], shine: .8 });
    k.add('root', P.box(.38, .055, .075), gold, { p: [0, .33, 0], shine: .8 });
    k.add('root', P.gem(.05), '#ff4a2a', { p: [-.21, .33, 0], glow: true });
    k.add('root', P.gem(.05), '#4ab4ff', { p: [.21, .33, 0], glow: true });
    for (const z of [-.04, .04]) {
      k.add('root', P.gem(.032), '#ff6a3a', { p: [-.05, .33, z], glow: true });
      k.add('root', P.gem(.032), '#7fd0ff', { p: [.05, .33, z], glow: true });
    }
    k.add('root', slab([[-.05, .36], [.05, .36], [.045, 1.02], [0, 1.14], [-.045, 1.02]], .028), steel, { shine: 1 });
    k.add('root', slab([[-.012, .38], [.012, .38], [.008, .9], [-.008, .9]], .034), '#aeb8c4', { thin: true });
    [.5, .7, .88].forEach((y, i) => {
      k.add('root', P.cone(.035 - i * .006, .16, 4), i % 2 ? '#ffb347' : '#ff6a2a', { p: [-.07, y, 0], r: [0, 0, .5], glow: true });
      k.add('root', P.gem(.04 - i * .006), '#d8f6ff', { p: [.07, y, 0], s: [.7, 1.8, .7], r: [0, 0, -.4], glow: true });
    });
    for(const s of [-1,1]) for(const z of [-.016,.016]) {
      lock(k,'root',s<0?'#e05220':'#257ede',[s*.035,.361,z],[s*.018,1.034,z],.015,.008,{shine:.83});
      lock(k,'root',gold,[s*.043,.412,z],[s*.211,.328,z],.034,.039,{shine:.98});
    }
  },
  // A skull held in an iron C-clamp, the screw bearing down on its crown.
  skullclamp(k, P) {
    const bone = '#e8dfca', iron = '#5d646e', brass = '#b08a4a';
    k.add('root', P.sphere(.17, 20), bone, { p: [0, .44, 0], s: [1, .95, 1.08] });
    k.add('root', P.box(.17, .08, .13), bone, { p: [0, .28, .05] });
    k.add('root', P.box(.13, .03, .02), '#fbf6ea', { p: [0, .315, .12], thin: true });
    for (const side of [-1, 1]) {
      k.add('root', P.box(.065, .055, .04), '#1a1214', { p: [side * .065, .45, .165], thin: true });
      k.add('root', P.gem(.02), '#a8ff8a', { p: [side * .065, .45, .19], glow: true });
    }
    k.add('root', P.cone(.028, .05, 3), '#1a1214', { p: [0, .38, .18], r: [0, 0, Math.PI], thin: true });
    k.add('root', P.box(.05, .64, .07), iron, { p: [-.25, .42, 0], shine: .6 });
    k.add('root', P.box(.3, .05, .07), iron, { p: [-.12, .73, 0], shine: .6 });
    k.add('root', P.box(.3, .05, .07), iron, { p: [-.12, .12, 0], shine: .6 });
    k.add('root', P.cyl(.022, .022, .2, 5), '#9aa2ac', { p: [0, .72, 0], shine: .8 });
    k.add('root', P.cyl(.055, .06, .025, 6), iron, { p: [0, .615, 0], shine: .6 });
    k.add('root', P.cyl(.06, .065, .03, 6), iron, { p: [0, .155, .03], shine: .6 });
    k.add('root', P.box(.22, .03, .03), iron, { p: [0, .83, 0], shine: .6 });
    for (const side of [-1, 1]) k.add('root', P.gem(.024), brass, { p: [side * .11, .83, 0], shine: .5 });
    for (const y of [.2, .42, .64]) k.add('root', P.gem(.018), brass, { p: [-.25, y, .04], thin: true, shine: .5 });
    for (const s of [-1,1]) {
      lock(k,'root','#71524a',[s*.109,.531,.119],[s*.013,.483,.167],.019,.022);
      lock(k,'root','#fff1da',[s*.052,.316,.127],[s*.052,.236,.122],.023,.021);
    }
  },
  // A thick gold ring with sun rays around it and a blazing sun at its heart.
  'sol-ring'(k, P) {
    const gold = '#f0c95a', cy = .47;
    k.add('root', band(.27, .065), gold, { p: [0, cy, 0], shine: 1 });
    k.add('root', band(.2, .02, 8, 3), '#b8863a', { p: [0, cy, 0], shine: .6, thin: true });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + Math.PI / 8, len = i % 2 ? .09 : .14, r = .31 + len / 2;
      k.add('root', P.cone(.04, len, 4), gold, { p: [Math.cos(a) * r, cy + Math.sin(a) * r, 0], r: [0, 0, a - Math.PI / 2], s: [1, 1, .6], shine: 1 });
    }
    k.add('root', P.sphere(.12, 20), '#ff9a2a', { p: [0, cy, 0], glow: true });
    k.add('root', P.gem(.07), '#fff2c8', { p: [0, cy, .07], glow: true });
    for (let i=0;i<8;i++){
      const x=Math.sin(i*Math.PI/4), y=Math.cos(i*Math.PI/4);
      lock(k,'root','#fffada',[x*.2,cy+y*.2,.018],[x*.328,cy+y*.328,.022],.027,.062,{shine:.93});
    }
  },
  // A gold signet ring: a star sigil on its dark seal, ringed by five colored gems.
  'arcane-signet'(k, P) {
    const gold = '#f0c95a';
    k.add('root', band(.2, .05), gold, { p: [0, .27, 0], shine: 1 });
    k.add('root', P.cyl(.15, .12, .07, 8), gold, { p: [0, .5, 0], shine: 1 });
    k.add('root', P.cyl(.12, .12, .012, 8), '#3a2a5a', { p: [0, .54, 0] });
    k.add('root', slab(star(5, .1, .045), .012), '#c9a6ff', { p: [0, .552, 0], r: [-Math.PI / 2, 0, 0], glow: true });
    MANA.forEach((color, i) => {
      const a = i / 5 * Math.PI * 2 + Math.PI / 2;
      k.add('root', P.gem(.03), color, { p: [Math.cos(a) * .155, .5, Math.sin(a) * .155], glow: i !== 2, shine: .8 });
    });
    for (const s of [-1,1]) {
      lock(k,'root','#b07c35',[s*.082,.493,.061],[s*.226,.233,.032],.044,.055,{shine:1});
      lock(k,'root','#8b68c0',[s*.126,.461,.119],[s*.199,.291,.08],.021,.032,{shine:.73});
    }
  },
  // A smooth grey stone with a glowing rune, three chips of it circling.
  'mind-stone'(k, P) {
    k.add('root', P.sphere(.26, 20), '#8b95a8', { p: [0, .3, 0], s: [1.15, .88, .7], grade: .35 });
    k.add('root', band(.1, .012, 8, 3), '#6fc4ff', { p: [0, .31, .17], glow: true });
    k.add('root', slab([[-.13, 0], [0, .06], [.13, 0], [0, -.06]], .08), '#8fd8ff', { p: [0, .31, .155], glow: true });
    k.add('root', slab([[-.022, 0], [0, .12], [.022, 0], [0, -.12]], .08), '#e8f8ff', { p: [0, .31, .16], glow: true });
    [[0, .52, .34], [2.1, .36, .36], [4.2, .2, .33]].forEach(([a, y, r]) => k.add('root', P.rock(.04), '#a8b2c4', { p: [Math.cos(a) * r, y, Math.sin(a) * r] }));
    for (const s of [-1,1]) for(const v of [-1,1]) {
      lock(k,'root','#414878',[s*.27,.31,.067],[s*.026,.31+v*.2,.073],.024,.087);
      lock(k,'root','#b8eaff',[s*.21,.31,.116],[s*.022,.31+v*.16,.132],.012,.047,{glow:true});
    }
  },
  // A lotus of gold petals tipped with jewels, jewel petals inside, light at its heart.
  'jeweled-lotus'(k, P) {
    const gold = '#f0c95a', petal = [[0, 0], [.07, .07], [.075, .2], [0, .32], [-.075, .2], [-.07, .07]];
    k.add('root', P.cyl(.13, .18, .06, 6), '#b8863a', { p: [0, .03, 0], shine: .7 });
    k.add('root', P.cyl(.05, .07, .1, 6), gold, { p: [0, .1, 0], shine: .8 });
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2, base = [Math.sin(a) * .05, .14, Math.cos(a) * .05];
      k.add('root', slab(petal, .025), gold, { p: base, r: yawTilt(a, 1.05), shine: 1 });
      k.add('root', P.gem(.032), JEWELS[i % 5], { p: tipOf(a, 1.05, .3, base), glow: true });
    }
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2 + .3;
      k.add('root', slab(petal, .03), JEWELS[i], { p: [Math.sin(a) * .03, .15, Math.cos(a) * .03], r: yawTilt(a, .5), s: [.8, .85, 1], shine: .9 });
    }
    k.add('root', P.sphere(.06), '#fff3c8', { p: [0, .2, 0], glow: true });
    for (let i=0;i<6;i++) {
      const a = i*Math.PI/3, base = [Math.sin(a)*.05,.14,Math.cos(a)*.05];
      lock(k,'root','#fff4b2',base,tipOf(a,1.05,.296,base),.021,.043,{shine:1});
    }
  },
};

// How each artifact glows when it is used: its halo color and spark colors.
export const ARTIFACT_LOOK = {
  bonesplitter: { glow: '#ffd9a8', sparks: ['#fff1d6', '#ffb27a'] },
  'lightning-greaves': { glow: '#8fdcff', sparks: ['#dff6ff', '#fff27a'] },
  'loxodon-warhammer': { glow: '#fff0b8', sparks: ['#ffffff', '#ffe08a'] },
  'sword-of-fire-and-ice': { glow: '#ffa070', sparks: ['#ff7a2a', '#9fe8ff'] },
  skullclamp: { glow: '#b6ff9a', sparks: ['#d8ffc8', '#9dff7a'] },
  'sol-ring': { glow: '#ffb347', sparks: ['#ffe08a', '#ff9a2a'] },
  'arcane-signet': { glow: '#c9a6ff', sparks: ['#e6d8ff', '#9a7aff'] },
  'mind-stone': { glow: '#8fd0ff', sparks: ['#dff4ff', '#7fc4ff'] },
  'jeweled-lotus': { glow: '#ffe08a', sparks: ['#ff6a8a', '#6aa8ff', '#6aff9a', '#ffe08a'] },
};
export const ARTIFACT_MODEL_IDS = Object.keys(MODELS);

// The cached blueprint for an artifact (instantiate() it like a figure), or null.
export function artifactBlueprint(id) {
  const build = MODELS[id];
  return build ? propBlueprint('artifact:' + id, build) : null;
}
