import {DIFFICULTY, VENT_EVERY} from './engine.mjs';

export const difficultyNames = {easy:'Easy', normal:'Normal', hard:'Hard'};

export function difficultyImpact(level) {
 const change = Math.round(100 * (DIFFICULTY[level] / DIFFICULTY.normal - 1));
 return change ? `${Math.abs(change)}% ${change < 0 ? 'less' : 'more'} enemy health than Normal.` : 'Standard enemy health.';
}

export function missionIntel(mission, map, enemies) {
 const intel = [];
 if (map.vents?.length) intel.push(['Lava vents', `Every ${VENT_EVERY / 10}s`]);
 if (map.ice?.length) intel.push(['Frozen crossing', 'Slows ground enemies']);
 if (map.tunnel?.length) intel.push(['Tunnel', 'Hides ground enemies']);
 if (map.entrances.length > 1) intel.push(['Two entrances', 'Guard both lanes']);
 const waves = mission.waves?.map(wave => wave.split(/\s+/).map(group => enemies[group.split(':')[0]])) ?? [];
 for (const [label, hasTrait] of [['Flying enemies', enemy => enemy.flying], ['Armored enemies', enemy => enemy.armor > 0], ['Regenerating enemies', enemy => enemy.regen > 0]]) {
  const firstWave = waves.findIndex(lineup => lineup.some(enemy => enemy && hasTrait(enemy)));
  if (firstWave >= 0) intel.push([label, `From wave ${firstWave + 1}`]);
 }
 if (mission.finale && enemies[map.finalBoss]) intel.push(['Final boss', enemies[map.finalBoss].name]);
 return intel.slice(0, 3);
}
