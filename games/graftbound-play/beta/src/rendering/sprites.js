import { installRealCreatureModels } from './real-creature-models.js';
import { installPremiumModels } from './premium-creatures.js';
import { installLegendaryBosses } from './legendary-boss-art.js';
import { installHd2dArtPack } from './hd2d-art-pack.js';
import { installRasterBenchmarks, installCreatureArt } from './raster-benchmarks.js';
import { installSpriteBounds } from './creature-scale.js';
// Asset loading: sprite sheets + manifest, evolution layers, terrain atlas (+ pre-filtered blur atlas), foliage, card art.
// Source modules live in src/rendering/. The browser bundle lives in client/ and must still reach graftbound/assets/.
const BASE = (new URL(import.meta.url).pathname.includes('/client/') ? new URL('../assets/', import.meta.url) : new URL('../../assets/', import.meta.url)).href;
function img(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Failed to load ' + src)); i.src = BASE + src; }); }
async function json(src) { const r = await fetch(BASE + src); if (!r.ok) throw new Error('Failed to load ' + src); return r.json(); }

async function loadImageJobs(jobs, onProgress) {
  let done = 0;
  jobs.forEach(j => j.then(() => onProgress(++done / jobs.length), () => onProgress(++done / jobs.length)));
  await Promise.all(jobs);
}

/** Sprites, parts, terrain and the Blank benchmarks the title hero is drawn from. Creature sheets stay deferred. */
export async function loadCoreAssets(onProgress = () => {}) {
  const manifest = await json('sprites/manifest.json');
  const jobs = []; const images = {}, parts = {};
  for (const [k, s] of Object.entries(manifest.sprites)) {
    jobs.push(img('sprites/' + s.file).then(i => (images[k] = i)));
    if (s.mask) jobs.push(img('sprites/' + s.mask).then(i => (images[k + ':mask'] = i)));
  }
  for (const [name, tiers] of Object.entries(manifest.parts)) for (const [tier, layers] of Object.entries(tiers)) for (const [layer, file] of Object.entries(layers))
    jobs.push(img('sprites/' + file).then(i => { parts[`${name}:${tier}:${layer}`] = i; }));
  jobs.push(img('textures/terrain.png').then(i => (images.terrain = i)));
  jobs.push(img('textures/terrain_blur.png').then(i => (images.terrainBlur = i)));
  jobs.push(img('sprites/foliage.png').then(i => (images.foliage = i)));
  // Original 48px two-frame bone drop derived from the current Skeleton pose sheet.
  jobs.push(img('hd2d/creatures/skeleton-bone-pile.png').then(i => (images.skeletonBones = i)));
  await loadImageJobs(jobs, onProgress);
  installRealCreatureModels(images,manifest);
  installPremiumModels(images,manifest);
  installLegendaryBosses(images,manifest);
  await installRasterBenchmarks(images,manifest,img);
  return { manifest, images, parts, base: BASE, artReady: false };
}

/** Painted creature sheets and the HD-2D pack. Not needed to draw the title Blank. */
export async function installExtendedArt(assets) {
  const { images, manifest } = assets;
  await installCreatureArt(images, manifest, img, () => json('hd2d/creatures/index.json'));
  await installHd2dArtPack(images, manifest, () => json('hd2d/manifest.json'), img);
  installSpriteBounds(images, manifest);
  assets.artReady = true;
  return assets;
}

/** Start the heavy art download without blocking the title button. Safe to call once. */
export function beginExtendedArt(assets) {
  if (!assets.extended) assets.extended = installExtendedArt(assets);
  return assets.extended;
}

export async function loadAssets(onProgress = () => {}) {
  const assets = await loadCoreAssets(onProgress);
  await beginExtendedArt(assets);
  return assets;
}
