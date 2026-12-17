import {CHAPTERS,MISSIONS} from "./missions.mjs";
import { sanitize as sanitizeFeats, sanitizeOmens } from "./feats.mjs";
import { PERKS, PERK_COSTS } from "./engine.mjs";
// Commander collection: pick one starter, unlock the rest through play in Gauntlet or Endless.
// Saved only in this browser. Proving Grounds shows every commander and never unlocks anything.
export const STARTERS = ["krenko", "talrand", "omnath"];
// Battle stats (fallen, returns, sacrifices) count within a single run.
export const UNLOCKS = [
 { id: "edgar", wave: 10, text: "Reach wave 10 in Gauntlet or Endless" },
 { id: "lightpaws", wave: 15, text: "Reach wave 15 in Gauntlet or Endless" },
 { starter: true, wave: 25, text: "Reach wave 25 in Gauntlet or Endless" },
 { id: "meren", stat: "returns", min: 10, text: "Return 10 fallen troops in one battle" },
 { id: "teysa", stat: "fallen", min: 200, text: "Lose 200 troops in one battle" },
 { id: "korvold", stat: "sacrifices", min: 50, text: "Sacrifice 50 troops in one battle" },
 { id: "atraxa", endless: 30, text: "Reach wave 30 in Endless" },
 { id: "urza", level: 3, text: "Reach player level 3" },
 { id: "torbran", win: true, text: "Win any 25-wave Gauntlet" },
 { id: "toxrill", hard: true, text: "Win a 25-wave Gauntlet on Hard" },
 { id: "heliod", stars: 6, text: "Earn 6 Gauntlet stars in total" },
 { id: "wilhelt", maps: 2, text: "Win a 25-wave Gauntlet on two different battlefields" },
 { id: "kaalia", level: 6, text: "Reach player level 6" },
 { id: "urdragon", rainbow: true, text: "Win the 25-wave Gauntlet with a tower of every color" }
];
const KEY = "archemancy.progress.v1";

export const LEVELS = ["easy", "normal", "hard"];
export function newProfile() { return { version: 1, feats: [], omens: [], frontier: {}, starter: null, unlocked: [], last: null, bestWave: 0, stars: {}, difficulty: "normal", season: "summer", map: "hollow", perks: {}, badges: {}, missionStars: {}, onslaught: false, xp: 0, levelPaid: LEGACY_MAX_LEVEL, seen: { e: [], t: [], c: [] }, ach: {}, achNew: [], title: null }; }

export function sanitize(raw, all) {
 const p = newProfile();
 if (!raw || typeof raw !== "object") return p;
 if (LEVELS.includes(raw.difficulty)) p.difficulty = raw.difficulty;
 if (["summer", "autumn", "winter"].includes(raw.season)) p.season = raw.season;
 for (const [k, n] of Object.entries(raw.stars || {})) if (/^([a-z]+:)?(easy|normal|hard)$/.test(k) && !k.startsWith("hollow:") && Number.isInteger(n) && n >= 1 && n <= 3) p.stars[k] = n;
 if (raw.perks && typeof raw.perks === "object") for (const k of Object.keys(PERKS)) { const n = raw.perks[k]; if (Number.isInteger(n) && n >= 1 && n <= 3) p.perks[k] = n; }
 if (raw.badges && typeof raw.badges === "object") for (const k of Object.keys(raw.badges)) if (BADGE.test(k) && raw.badges[k] === true) p.badges[k] = true;
 for (const [id, stars] of Object.entries(raw.missionStars || {}))
  if (Object.hasOwn(MISSIONS,id) && Number.isInteger(stars) && stars >= 1 && stars <= 3) p.missionStars[id]=stars;
 p.onslaught = raw.onslaught === true;
 p.feats = sanitizeFeats(raw.feats);
 p.omens = sanitizeOmens(raw.omens);
 // Endless Frontier best wave per battlefield (frontier.mjs).
 if (raw.frontier && typeof raw.frontier === "object") for (const [k, v] of Object.entries(raw.frontier)) if (/^[a-z]+$/.test(k) && Number.isInteger(v) && v > 0) p.frontier[k] = Math.min(v, 1e4);
 // Campaign deck, Treasure and shop (campaign.mjs sanitizes it against the live card list).
 if (raw.camp && typeof raw.camp === "object") p.camp = raw.camp;
 // Achievements (achievements.mjs sanitizes these on load; kept as-is here so progress.mjs needs no import of it).
 for (const k of ["ach", "achNew", "title", "life"]) if (raw[k] != null) p[k] = raw[k];
 if (Number.isInteger(raw.xp) && raw.xp > 0) p.xp = Math.min(raw.xp, 1e7);
 // Highest level whose milestone rewards were paid. Saves from before level 50 start at the old cap, so levels they
 // already hold under the new curve pay out once (claimLevelRewards).
 if (Number.isInteger(raw.levelPaid) && raw.levelPaid >= LEGACY_MAX_LEVEL && raw.levelPaid <= MAX_LEVEL) p.levelPaid = raw.levelPaid;
 // Star Upgrades are checked once XP is known, since mastery stars come from level.
 if (spentStars(p) > totalStars(p) + levelStars(p)) p.perks = {};
 for (const k of ["e", "t", "c"]) if (Array.isArray(raw.seen?.[k])) p.seen[k] = [...new Set(raw.seen[k].filter(x => typeof x === "string" && /^[a-z]{2,20}$/.test(x)))].slice(0, 200);
 if (typeof raw.map === "string" && /^[a-z]+$/.test(raw.map)) p.map = raw.map;
 if (STARTERS.includes(raw.starter) && all.includes(raw.starter)) p.starter = raw.starter;
 if (!p.starter) return p;
 if (Array.isArray(raw.unlocked)) p.unlocked = [...new Set(raw.unlocked.filter(id => all.includes(id)))];
 if (!p.unlocked.includes(p.starter)) p.unlocked.unshift(p.starter);
 if (p.unlocked.includes(raw.last)) p.last = raw.last;
 if (Number.isInteger(raw.bestWave) && raw.bestWave > 0) p.bestWave = raw.bestWave;
 // Players from before levels keep what they had: earlier best waves count toward their level.
 if (!Number.isInteger(raw.xp) && p.bestWave > 0) p.xp = p.bestWave >= 25 || totalStars(p) > 0 ? xpToReach(LEGACY_MAX_LEVEL) : Math.max(xpForWaves(p.bestWave), p.bestWave >= 10 ? xpToReach(4) : 0);
 return p;
}

export function chooseStarter(p, id) {
 if (p.starter || !STARTERS.includes(id)) return false;
 p.starter = id; p.unlocked = [id]; p.last = id; return true;
}

function ruleFor(id) { return UNLOCKS.find(u => u.id === id) || (STARTERS.includes(id) ? UNLOCKS.find(u => u.starter) : null); }

// What a locked commander needs, for the dialog.
export function requirement(p, id) {
 if (p.unlocked.includes(id)) return null;
 return ruleFor(id)?.text || "Locked";
}

function met(rule, p, run) {
 if (rule.wave) return p.bestWave >= rule.wave;
 if (rule.stat) return (run[rule.stat] || 0) >= rule.min;
 if (rule.endless) return run.mode === "endless" && run.wave >= rule.endless;
 if (rule.level) return level(p) >= rule.level;
 if (rule.win) return totalStars(p) > 0 || (!!run.won && run.mode === "campaign");
 if (rule.hard) return Object.keys(p.stars).some(k => k.endsWith("hard")) || (!!run.won && run.mode === "campaign" && run.difficulty === "hard");
 if (rule.stars) return totalStars(p) >= rule.stars;
 if (rule.maps) return new Set(Object.keys(p.stars).map(k => k.includes(":") ? k.split(":")[0] : "hollow")).size >= rule.maps;
 if (rule.rainbow) return !!run.won && new Set(run.colors || []).size >= 5;
 return false;
}

// Call after each completed wave with a snapshot of the run.
// run = {wave, mode, difficulty, fallen, returns, sacrifices, won, colors}. Returns newly unlocked commander ids.
export function recordRun(p, run) {
 if (!run || run.mode === "sandbox" || !p.starter || !Number.isInteger(run.wave)) return [];
 p.bestWave = Math.max(p.bestWave, run.wave);
 const fresh = [];
 for (const rule of UNLOCKS) {
  if (!met(rule, p, run)) continue;
  for (const id of rule.starter ? STARTERS : [rule.id]) if (!p.unlocked.includes(id)) { p.unlocked.push(id); fresh.push(id); }
 }
 return fresh;
}

// Best Gauntlet stars per battlefield and difficulty. The Hollow Road keeps the original keys ("normal"); other maps use "map:normal".
export const starKey = (level, map = "hollow") => map === "hollow" ? level : map + ":" + level;
export function bestStars(p, level, map = "hollow") { return p.stars[starKey(level, map)] || 0; }
// Returns true when this beats the saved best.
export function recordStars(p, level, stars, map = "hollow") { const k = starKey(level, map); if (!LEVELS.includes(level) || !/^[a-z]+$/.test(map) || !Number.isInteger(stars) || stars < 1 || stars > 3 || (p.stars[k] || 0) >= stars) return false; p.stars[k] = stars; return true; }

export function available(p, mode, all) { return mode === "sandbox" ? all.slice() : all.filter(id => p.unlocked.includes(id)); }

export function load(storage, all) {
 try { return sanitize(JSON.parse(storage?.getItem(KEY) || "null"), all); } catch { return newProfile(); }
}
export function save(storage, p) {
 try { storage?.setItem(KEY, JSON.stringify(p)); return true; } catch { return false; }
}

// Star upgrades. Every best-star result on every map and difficulty adds to the pool; perks spend from it and can be refunded any time.
export const totalStars = p => Object.values(p.stars || {}).reduce((a, b) => a + b, 0);
export const perkCost = n => PERK_COSTS.slice(0, n).reduce((a, b) => a + b, 0);
export const spentStars = p => Object.values(p.perks || {}).reduce((a, n) => a + perkCost(n), 0);
export const freeStars = p => totalStars(p) + levelStars(p) - spentStars(p);
export function buyPerk(p, k) { if (!Object.hasOwn(PERKS, k)) return false; const n = p.perks[k] || 0; if (n >= PERK_COSTS.length || freeStars(p) < PERK_COSTS[n]) return false; p.perks[k] = n + 1; return true; }
export function resetPerks(p) { const had = spentStars(p) > 0; p.perks = {}; return had; }

// Trial badges: "mono:R" for a Gauntlet won with towers of one color, "onslaught:hollow" for an Onslaught Gauntlet won on that map.
const BADGE = /^(mono:[WUBRG]|onslaught:[a-z]+)$/;
export function awardBadge(p, key) { if (!BADGE.test(key) || p.badges[key]) return false; p.badges[key] = true; return true; }
// Which badges a won Gauntlet earns. run = {won, mode, onslaught, map, colors: color of every tower built}.
export function trialBadges(run) { if (!run?.won || run.mode !== "campaign") return []; const out = []; const set = new Set(run.colors || []); if (set.size === 1) out.push("mono:" + [...set][0]); if (run.onslaught) out.push("onslaught:" + (run.map || "hollow")); return out; }

// Player level, 1 to 50. Every wave cleared outside the Proving Grounds gives 10 + wave XP. Levels 2-6 take 60 × n XP each
// and open the towers, maps and modes below; from level 7 on each level takes 250 XP plus 15 more per level past 6
// (about 26,000 XP for level 50) and pays a milestone reward (LEVEL_REWARDS).
// Basic towers (one per color) are open from the start; the rest open over the first levels.
export const LEVEL_UNLOCKS = {
 2: { towers: ["judgment", "storm"] },
 3: { towers: ["hex", "beast"], maps: ["confluence"] },
 4: { towers: ["chapel", "goblin"], modes: ["endless"] },
 5: { towers: ["library", "thorn"], modes: ["onslaught"] },
 6: { towers: ["foundry", "mirror"], maps: ["frostfen", "pass", "caldera"] }
};
export const MAX_LEVEL = 50, LEGACY_MAX_LEVEL = 6;
export const xpToReach = n => n <= LEGACY_MAX_LEVEL ? 30 * n * (n - 1) : 900 + 250 * (n - 6) + 15 * (n - 6) * (n - 7) / 2;
// Milestone rewards from level 7: campaign Treasure every level (3 on every 5th, 5 on every 10th), a mastery star for
// Star Upgrades on every 5th level from 10 (9 by level 50), and titles at 25 and 50 (achievements level25 / level50).
export const LEVEL_TITLES = { 25: "Battlemage", 50: "Archmancer" };
export function levelReward(n) { if (!Number.isInteger(n) || n <= LEGACY_MAX_LEVEL || n > MAX_LEVEL) return null; return { gold: n % 10 === 0 ? 5 : n % 5 === 0 ? 3 : 1, star: n >= 10 && n % 5 === 0 ? 1 : 0, title: LEVEL_TITLES[n] || null }; }
export function rewardText(r) { if (!r) return ""; return ["+" + r.gold + " ◆ Treasure", r.star ? "+1 mastery ★" : "", r.title ? "the “" + r.title + "” title" : ""].filter(Boolean).join(", "); }
// Mastery stars join the Gauntlet stars that pay for Star Upgrades.
export const levelStars = p => { let n = 0; for (let l = 10; l <= Math.min(level(p), MAX_LEVEL); l += 5) n++; return n; };
// Pays every milestone between the last paid level and the current one. Returns {gold, levels: [{level, gold, star, title}]}.
export function claimLevelRewards(p) { const top = level(p), levels = []; let gold = 0; for (let n = Math.max(LEGACY_MAX_LEVEL, p.levelPaid | 0) + 1; n <= top; n++) { const r = levelReward(n); if (r) { levels.push({ level: n, ...r }); gold += r.gold; } } if (top > (p.levelPaid | 0)) p.levelPaid = top; return { gold, levels }; }
export const xpForWaves = w => { let x = 0; for (let i = 1; i <= w; i++) x += 10 + i; return x; };
export function level(p) { let n = 1; while (n < MAX_LEVEL && p.xp >= xpToReach(n + 1)) n++; return n; }
export function unlockLevel(kind, id) { for (const [n, u] of Object.entries(LEVEL_UNLOCKS)) if (u[kind]?.includes(id)) return Number(n); return 1; }
export const isOpen = (p, kind, id) => level(p) >= unlockLevel(kind, id);
export function lockedTowers(p) { return Object.values(LEVEL_UNLOCKS).flatMap(u => u.towers || []).filter(id => !isOpen(p, "towers", id)); }
// Adds XP for cleared waves; returns the levels gained, each with what it opens.
export function gainXp(p, waves, mode) { if (mode === "sandbox" || !Array.isArray(waves)) return []; const before = level(p); for (const w of waves) if (Number.isInteger(w) && w > 0) p.xp += 10 + w; const after = level(p), out = []; for (let n = before + 1; n <= after; n++) out.push({ level: n, ...(LEVEL_UNLOCKS[n] || {}), reward: levelReward(n) }); return out; }
// Codex: first sightings of enemies (e), towers (t) and cards (c). Returns true when something new was added.
export function see(p, kind, ids) { const list = p.seen[kind]; if (!list) return false; let added = false; for (const id of ids) if (!list.includes(id) && list.length < 200) { list.push(id); added = true; } return added; }

// Campaign: five regions on the world map, each holding one battlefield. A region opens at its map's player level,
// or as soon as the region before it has been won (any stars, any difficulty).
export const REGIONS = [
 { id: "lowlands", name: "Verdant Lowlands", map: "hollow" },
 { id: "riverlands", name: "The Riverlands", map: "confluence" },
 { id: "marches", name: "Frostfen Marches", map: "frostfen" },
 { id: "greyhorn", name: "Greyhorn Mountains", map: "pass" },
 { id: "wastes", name: "The Ember Wastes", map: "caldera" }
];
export const mapStars = (p, map) => Math.max(0, ...LEVELS.map(l => bestStars(p, l, map)));
export function regionOf(map) { return REGIONS.findIndex(r => r.map === map); }
export function mapOpen(p, map) { if (isOpen(p, "maps", map)) return true; const i = regionOf(map); return i > 0 && mapStars(p, REGIONS[i - 1].map) > 0; }


export function missionStars(profile,mission){
 return mission.finale?mapStars(profile,mission.mapId):profile.missionStars?.[mission.id]||0;
}

export function missionOpen(profile,mission){
 if(!mapOpen(profile,mission.mapId))return false;
 if(missionStars(profile,mission))return true;
 if(mission.category==="challenge")return mapStars(profile,mission.mapId)>0;
 if(mission.category==="commander")return true;
 const chapter=CHAPTERS[mission.mapId];
 const index=chapter.indexOf(mission);
 return index===0||index>0&&missionStars(profile,chapter[index-1])>0;
}
