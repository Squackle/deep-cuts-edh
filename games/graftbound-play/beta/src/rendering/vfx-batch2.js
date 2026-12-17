// r34 expansion batch 2: one original impact cue per new curated spell. Presentation only;
// gameplay is already resolved. Each cue has its own palette, ring geometry and motion.
const sleep = (sc, ms) => new Promise(r => setTimeout(r, ms / Math.max(0.01, sc.speed)));
function bolt({ col, core, spokes, spin, rings = 1, speed = .2, sparks = 14, shake = 0 }) {
  return async function (sc, { from, to, target }) {
    const at = to || from;
    await sc.projectile(from, at, col, speed);
    for (let i = 0; i < rings; i++) sc.addRing({ pos: at, r0: .12 + i * .1, r1: .7 + i * .35, life: .38 + i * .08, col: i ? core : col, width: .06, spokes, spin });
    sc.fx.burst(at, core, sc.reduced ? 5 : sparks, { speed: 1, up: .9, size: 11 });
    if (target != null && sc.hit) sc.hit(target, col, false, true);
    if (shake && !sc.reduced && sc.shake) sc.shake(shake);
    await sleep(sc, 140);
  };
}
function aura({ col, core, spokes, spin, layers = 2, rise = .25, sparks = 12 }) {
  return async function (sc, { from, to, target }) {
    const at = target != null && to ? to : from;
    for (let i = 0; i < layers; i++) sc.addRing({ pos: [at[0], .15 + i * rise, at[2]], r0: .2, r1: .6 + i * .15, life: .45, col: i % 2 ? core : col, width: .055, spokes, spin });
    sc.fx.burst([at[0], .45, at[2]], core, sc.reduced ? 5 : sparks, { speed: .7, up: 1.2, size: 11 });
    await sleep(sc, 160);
  };
}
export const BATCH2_VFX = {
  b2SearingSpear: bolt({ col: [1, .55, .2], core: [1, .85, .5], spokes: 3, spin: 0, speed: .14 }),
  b2VolcanicHammer: bolt({ col: [.95, .32, .1], core: [.55, .2, .12], spokes: 8, spin: .3, rings: 2, speed: .24, shake: .03 }),
  b2Incinerate: bolt({ col: [1, .4, .08], core: [1, .95, .7], spokes: 6, spin: 2.2, sparks: 18 }),
  b2ChandrasOutrage: bolt({ col: [1, .28, .14], core: [1, .7, .2], spokes: 10, spin: 1.4, rings: 2, speed: .22, shake: .04 }),
  b2StokeTheFlames: bolt({ col: [1, .62, .12], core: [1, .36, .1], spokes: 12, spin: -1.6, rings: 3, sparks: 20, shake: .03 }),
  b2HerosDownfall: bolt({ col: [.35, .1, .4], core: [.85, .75, .95], spokes: 4, spin: -.6, rings: 2, speed: .26 }),
  b2Eviscerate: bolt({ col: [.5, .05, .12], core: [.2, .02, .06], spokes: 7, spin: -2, speed: .3, sparks: 10 }),
  b2Terminate: bolt({ col: [.7, .12, .2], core: [.25, .05, .08], spokes: 2, spin: 0, rings: 2, speed: .12, shake: .02 }),
  b2Dreadbore: bolt({ col: [.55, .18, .1], core: [.9, .45, .2], spokes: 9, spin: 3, speed: .2 }),
  b2Putrefy: bolt({ col: [.42, .55, .15], core: [.25, .12, .2], spokes: 6, spin: -1, rings: 2, speed: .28, sparks: 16 }),
  b2Mortify: bolt({ col: [.9, .88, .75], core: [.3, .1, .3], spokes: 5, spin: 1, rings: 2, speed: .2 }),
  b2LastGasp: bolt({ col: [.3, .22, .42], core: [.6, .55, .7], spokes: 3, spin: -2.6, speed: .18, sparks: 8 }),
  b2BruteForce: aura({ col: [1, .45, .18], core: [1, .8, .5], spokes: 4, spin: 1.8, layers: 3, rise: .2 }),
  b2Inspiration: aura({ col: [.35, .6, 1], core: [.85, .95, 1], spokes: 7, spin: .8, layers: 3, rise: .3 }),
  b2Counsel: aura({ col: [.3, .5, .9], core: [.6, .8, 1], spokes: 2, spin: -.6, layers: 2, rise: .35 }),
  b2RevivingDose: aura({ col: [.95, .95, .7], core: [.6, 1, .75], spokes: 6, spin: .4, layers: 2, sparks: 16 }),
};
export const BATCH2_SPELL_VFX = {
  'Searing Spear': 'b2SearingSpear', 'Volcanic Hammer': 'b2VolcanicHammer', 'Incinerate': 'b2Incinerate', "Chandra's Outrage": 'b2ChandrasOutrage',
  'Stoke the Flames': 'b2StokeTheFlames', "Hero's Downfall": 'b2HerosDownfall', 'Eviscerate': 'b2Eviscerate', 'Terminate': 'b2Terminate',
  'Dreadbore': 'b2Dreadbore', 'Putrefy': 'b2Putrefy', 'Mortify': 'b2Mortify', 'Last Gasp': 'b2LastGasp',
  'Brute Force': 'b2BruteForce', 'Inspiration': 'b2Inspiration', 'Counsel of the Soratami': 'b2Counsel', 'Reviving Dose': 'b2RevivingDose',
};
export const BATCH2_SELF = ['b2BruteForce', 'b2Inspiration', 'b2Counsel', 'b2RevivingDose'];
