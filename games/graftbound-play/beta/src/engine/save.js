// Versioned, validated local saves with migration and a last-good backup. Storage is injectable for tests.
// KEYS DELIBERATELY UNCHANGED by the GRAFTBOUND rename: localStorage is per-origin, so /graftbound/ reads the
// same saves /living-card/ wrote. No path migration is needed (see docs/MIGRATION-v0.5.md).
import { resolveCard } from '../cards/catalog.js';
import { KEYWORDS } from '../data/keywords.js';
import { RUN_VERSION } from './run.js';
import { RULES_VERSION } from './ranked.js';
import { META_VERSION, newMeta, DEFAULT_SETTINGS, newHeroBook, normHeroBook } from './progression.js';
import { STARTING_NAME, deriveStats } from './evolution.js';
import { rollShrine } from './shrines.js';
import { newScoring } from './scoring.js';
import { reconstructJournal } from './journal.js';
import { newClock } from './clock.js';
import { ACTS } from '../data/encounters.js';
import { BASE_HAND_CAPACITY, MAX_HAND_CAPACITY } from './loadout.js';
import { newWorldThreat, normalizedWorldThreat } from './world-threat.js';

export const KEYS = { run: 'deepcutsedh.livingcard.run', meta: 'deepcutsedh.livingcard.meta' };
const BAK = '.bak', BAD = '.corrupt', PRE = '.pre-v';

function checksum(str) { let h = 5381; for (let i = 0; i < str.length; i++) h = (Math.imul(h, 33) ^ str.charCodeAt(i)) >>> 0; return h.toString(36); }
function wrap(v, data) { const json = JSON.stringify(data); return JSON.stringify({ v, sum: checksum(json), data: json }); }
function unwrap(raw) {
  const env = JSON.parse(raw);
  if (!env || typeof env.data !== 'string' || typeof env.v !== 'number') throw new Error('malformed save');
  if (checksum(env.data) !== env.sum) throw new Error('checksum mismatch');
  return { v: env.v, data: JSON.parse(env.data) };
}
const isNum = n => typeof n === 'number' && Number.isFinite(n);

/** RUN_MIGRATIONS[n] upgrades a v(n) run to v(n+1). */
export const RUN_MIGRATIONS = {
  1: r => {
    r.v = 2; r.name = r.name || STARTING_NAME; r.contentMode = 'original';
    if (r.battle) { r.battle.v = 2; for (const u of r.battle.units) if (u.side === 'player' && u.hero === undefined) u.hero = u.defId === 'player'; const h = r.battle.units.find(u => u.hero); if (h) h.name = r.name; }
    if (r.evo) for (const a of r.evo.absorbed || []) if (!a.name) { const c = resolveCard(a.cardId); a.name = c ? c.name : a.cardId; }
    if (r.evo && r.evo.parts) { const p = r.evo.parts;
      for (const [from, to] of [['venomSacs', 'venom'], ['fangs', 'claws'], ['longNeck', 'beak']]) if (p[from]) { p[to] = (p[to] || 0) + p[from]; delete p[from]; }
      for (const gone of ['legs', 'wideMouth']) delete p[gone]; }
    return r;
  },
  /** v0.4 -> v0.5. Non-destructive: legacy (original-set) grafts and spells are KEPT exactly; they are never
   *  swapped for a different card. v0.4 Resonance was already baked into power/toughness as +1/+1, so it is
   *  moved to `legacyResonance` to avoid also granting the new +2 Spark. The act-I map is kept as-is. */
  2: r => {
    r.v = 3; delete r.contentMode;
    r.act = 0; r.actHistory = []; r.manaBonus = 0; r.sparkFonts = 0; r.wardNext = 0; r.migratedFrom = 'v0.4';
    if (r.evo) { r.evo.legacyResonance = r.evo.resonance || 0; r.evo.resonance = 0; }
    r.map.act = 0; r.map.region = r.map.region || 'The Forgotten Hollow'; r.map.boss = 'The Thornmother';
    if (r.stats) { r.stats.bossesDefeated = r.stats.bossesDefeated || 0; }
    const max = deriveStats(r.evo, { sparkBonus: r.sparkBonus || 0, baseSpark: (r.challenges || []).includes('paperThin') ? 2 : 6 }).maxHealth;
    r.hp = max;
    if (r.battle) { r.battle.v = 3; r.battle.act = 0; }
    if (r.phase === 'shrine') { const node = r.map.nodes.find(n => n.id === r.current); r.shrine = { options: rollShrine({ ...r, wounds: 0, maxHp: max }, node ? node.seed : 1), node: r.current }; }
    else r.shrine = null;
    return r;
  },
  /** v0.5 -> v0.6. Additive only: scoring ledger (empty — earlier battles were never scored and are NOT
   *  back-filled), a journal reconstructed from the existing graft list, event fields, battle counters. */
  3: r => {
    r.v = 4; r.scoring = r.scoring || newScoring(); r.journal = r.journal || reconstructJournal(r);
    r.event = null; r.eventsSeen = r.eventsSeen || []; r.migratedFromV05 = true;
    if (r.battle) {
      r.battle.v = 4; r.battle.crystals = r.battle.crystals || []; r.battle.cooled = r.battle.cooled || [];
      for (const k of ['actions', 'moves', 'tilesMoved', 'interactions']) r.battle.stats[k] = r.battle.stats[k] || 0;
      r.battle.unscored = true;   // a battle already in progress at upgrade time is not scored (partial counters)
    }
    return r;
  },
};
RUN_MIGRATIONS[4] = r => {
  /** v0.7 -> v0.8. Additive: a PARTIAL clock (time before this update is unknown and is never invented), and a
   *  string boss name on the map (older maps could hold the serialized encounter array). Rules state untouched. */
  r.v = 5; r.clock = r.clock || newClock(true); r.primerDone = true;   // adventures already under way never get a surprise primer
  if (r.map && typeof r.map.boss !== 'string') r.map.boss = (ACTS[r.map.act || r.act || 0] || ACTS[0]).bossName;
  if (r.battle) r.battle.v = 5;
  return r;
};
RUN_MIGRATIONS[5] = r => {
  // v1.0 -> v1.1: never throw away a learned spell or interrupt an in-progress fight.
  r.v = 6; r.handCapacity = BASE_HAND_CAPACITY;
  r.equippedSpellIds = (r.spellbook || []).slice(0, BASE_HAND_CAPACITY).map(e => e.id);
  if (r.battle) { r.battle.v = 6; r.battle.terrainTimers = r.battle.terrainTimers || []; }
  return r;
};
RUN_MIGRATIONS[6] = r => {
  r.v = 7; r.worldThreat = normalizedWorldThreat(r.worldThreat || newWorldThreat());
  r.equipmentInventory=r.equipmentInventory||[];r.equippedEquipment=r.equippedEquipment||[null,null];
  // In-progress v1.1.1 battles are preserved byte-for-byte: new encounters use the new rules.
  return r;
};
RUN_MIGRATIONS[7] = r => {
  // v1.2.5 -> v1.2.6: retire the simulated opponent hand while preserving the player's deck and game.
  r.v = 8;
  if (r.battle) {
    const b = r.battle; b.v = 9;
    delete b.opp; delete b.oppSeed; delete b.pendingChoices;
    b.p ||= {};
    b.p.storedMana = Math.max(0, Math.min(2, b.p.storedMana || 0));
    b.p.channel = Math.max(0, Math.min(2, b.p.channel || 0));
    b.p.channeledTurn = b.p.channel ? b.turn : -1;
    // Older provisional replay rules are archived, not silently submitted under the new engine.
    if(r.ranked && r.ranked.rulesVersion!=='graftbound-rules-1.2.6-beta') { r.archivedRanked={...r.ranked};delete r.ranked; }
    for (const u of b.units || []) if (u.defId === 'champion') {
      u.name = 'Wurmcoil Engine';
      u.keywords = { ...(u.keywords || {}), deathtouch: 1, lifelink: 1 };
      delete u.keywords.firstStrike;
    }
  }
  if(r.ranked && r.ranked.rulesVersion!=='graftbound-rules-1.2.6-beta') {r.archivedRanked={...r.ranked};delete r.ranked;}
  return r;
};
RUN_MIGRATIONS[8] = r => {
  // v1.2.8 changes reward eligibility and adds encounter-local, serializable combo state.
  // Keep the current battle, learned cards, original save keys, and completed achievements.
  r.v=9;
  if(r.battle){r.battle.v=10;r.battle.combo||={choices:[],counters:{},actions:{},treasure:0};}
  if(r.ranked && r.ranked.rulesVersion!=='graftbound-rules-1.2.8-beta'){r.archivedRanked={...r.ranked};delete r.ranked;}
  return r;
};
export const META_MIGRATIONS = {
  1: m => { m.v = 2; m.settings = { ...DEFAULT_SETTINGS, ...(m.settings || {}) }; return m; },
  2: m => { m.v = 3; return m; },
  3: m => { m.v = 4; if (m.settings) delete m.settings.contentMode; return m; },
  4: m => { m.v = 5; m.settings = { ...DEFAULT_SETTINGS, ...(m.settings || {}) }; m.records = m.records || {}; return m; },
  // v1.6.0: Cinematic becomes the default. Before v1.6 the game never recorded whether a speed was CHOSEN, so only the
  // old default ('normal', or missing) moves to Cinematic. Fast / Instant / Cinematic are clearly deliberate and kept.
  // From now on any change in Settings sets animSpeedChosen, and later migrations must respect it.
  5: m => { m.v = 6; m.settings = { ...DEFAULT_SETTINGS, ...(m.settings || {}) };
    if (!m.settings.animSpeedChosen && (m.settings.animSpeed === 'normal' || !m.settings.animSpeed)) m.settings.animSpeed = 'cinematic';
    return m; },
  // v1.15 starting heroes. Every earlier run was a Blank run, so a first victory there opened the Blank's Depth 1.
  6: m => { m.v = 7; const d = m.depth || {};
    m.depth = { unlocked: Math.min(10, Math.max(d.unlocked || 0, m.unlocks?.firstVictory ? 1 : 0)), best: d.best || 0 };
    m.heroes = newHeroBook(); return m; },
};
export function migrate(data, from, to, table) {
  let v = from;
  while (v < to) { if (!table[v]) throw new Error('no migration from v' + v); data = table[v](data); v++; }
  if (v > to) throw new Error('save is from a newer version (v' + v + ')');
  return data;
}
export function validateRun(r) {
  const errs = [];
  if (!r || r.v !== RUN_VERSION) errs.push('version');
  const e = r && r.evo;
  if (!e || !isNum(e.power) || !isNum(e.toughness) || e.toughness < 1 || e.power < 0) errs.push('evo stats');
  if (e) {
    for (const [k, v] of Object.entries(e.keywords || {})) if (!KEYWORDS[k] || !isNum(v)) errs.push('keyword ' + k);
    for (const a of e.absorbed || []) if (!resolveCard(a.cardId)) errs.push('card ' + a.cardId);
  }
  if (!Array.isArray(r && r.spellbook) || r.spellbook.some(s => !resolveCard(s.id) || !isNum(s.level))) errs.push('spellbook');
  if (!Array.isArray(r?.equipmentInventory)||!Array.isArray(r?.equippedEquipment)||r.equippedEquipment.length!==2||r.equippedEquipment.some(id=>id&&!r.equipmentInventory.includes(id))) errs.push('equipment inventory');
  if (!r?.worldThreat || !Number.isInteger(r.worldThreat.level) || r.worldThreat.level < 0 || r.worldThreat.level > 24) errs.push('world threat');
  if (!Number.isInteger(r?.handCapacity) || r.handCapacity < BASE_HAND_CAPACITY || r.handCapacity > MAX_HAND_CAPACITY) errs.push('hand capacity');
  if (!Array.isArray(r?.equippedSpellIds) || r.equippedSpellIds.length > (r.handCapacity || 0) || new Set(r.equippedSpellIds).size !== r.equippedSpellIds.length || r.equippedSpellIds.some(id => !r.spellbook?.some(e => e.id === id))) errs.push('equipped spells');
  if (!r || !r.map || !Array.isArray(r.map.nodes) || !r.map.nodes.length) errs.push('map');
  if (r && !(isNum(r.act) && r.act >= 0 && r.act <= 2)) errs.push('act');
  if (r && !['map', 'battle', 'reward', 'shrine', 'event', 'won', 'lost'].includes(r.phase)) errs.push('phase');
  if (r && r.phase === 'event' && (!r.event || typeof r.event.id !== 'string')) errs.push('event');
  if (r && (!r.scoring || !Array.isArray(r.scoring.encounters))) errs.push('scoring');
  if (r && r.phase === 'battle' && (!r.battle || !Array.isArray(r.battle.units) || !r.battle.units.some(u => u.hero))) errs.push('battle');
  if (r && r.phase === 'reward' && (!r.pending || !Array.isArray(r.pending.cards) || !r.pending.cards.every(resolveCard))) errs.push('reward');
  if (r && r.phase === 'shrine' && (!r.shrine || !Array.isArray(r.shrine.options))) errs.push('shrine');
  return errs;
}
export function createStore(storage) {
  const loadRunFrom = raw => {
    const { v, data } = unwrap(raw);
    const run = migrate(data, v, RUN_VERSION, RUN_MIGRATIONS);
    // A rules-only patch keeps the save schema but retires obsolete ranked replays.
    // Preserve the adventure and replay history rather than let old decisions enter new rules.
    const retired = !!(run.ranked && run.ranked.rulesVersion !== RULES_VERSION);
    if (retired) { run.archivedRanked ||= { ...run.ranked }; delete run.ranked; }
    const errs = validateRun(run); if (errs.length) throw new Error('invalid: ' + errs.join(', '));
    return { run, migrated: v !== RUN_VERSION || retired, fromVersion: v, raw };
  };
  return {
    saveRun(run) {
      const cur = storage.getItem(KEYS.run); if (cur) storage.setItem(KEYS.run + BAK, cur);
      if (!run) { storage.removeItem(KEYS.run); return; }
      storage.setItem(KEYS.run, wrap(RUN_VERSION, run));
    },
    loadRun() {
      const raw = storage.getItem(KEYS.run); if (!raw) return { run: null };
      try {
        const r = loadRunFrom(raw);
        if (r.migrated) { // keep the untouched pre-migration save until the player has saved again on the new version
          storage.setItem(KEYS.run + PRE + r.fromVersion, raw); storage.setItem(KEYS.run, wrap(RUN_VERSION, r.run));
        }
        return r;
      } catch (err) {
        storage.setItem(KEYS.run + BAD, raw); storage.removeItem(KEYS.run);
        const bak = storage.getItem(KEYS.run + BAK);
        if (bak) {
          try {
            const r = loadRunFrom(bak);
            // Restore the primary immediately: a second reload before the next
            // gameplay action must not lose the recovered adventure.
            storage.setItem(KEYS.run, wrap(RUN_VERSION, r.run));
            return { ...r, error: String(err.message || err), recovered: true };
          } catch { /* invalid backup or storage failure: do not claim recovery */ }
        }
        return { run: null, error: String(err.message || err) };
      }
    },
    saveMeta(meta) { storage.setItem(KEYS.meta, wrap(META_VERSION, meta)); },
    loadMeta() {
      const raw = storage.getItem(KEYS.meta); if (!raw) return newMeta();
      try {
        const { v, data } = unwrap(raw); const m = migrate(data, v, META_VERSION, META_MIGRATIONS); const d = newMeta();
        return { ...d, ...m, stats: { ...d.stats, ...m.stats }, settings: { ...d.settings, ...m.settings }, heroes: normHeroBook(m.heroes) };
      } catch { storage.setItem(KEYS.meta + BAD, raw); return newMeta(); }
    },
  };
}
export function memoryStorage() { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), _m: m }; }
export const _internal = { wrap, checksum };
