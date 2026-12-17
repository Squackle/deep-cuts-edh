// v1.9 Turn Coach: a read-only "what happens if I end my turn now, and what is my best next step" projection.
// DOM-free and pure: every answer comes from running the real engine on a structuredClone of the battle, so the
// coach can never disagree with the rules. It never mutates the live battle, its RNG, saves or ranked replays.
import { endTurn, attack, movePlayer, castOptions, cast, attackTargets, player, enemies, intents, canAttack, stanceBlockReason, guardValue } from '../engine/combat.js';
import { reachable, tileAt, T } from '../core/grid.js';
import { hasComboChoices } from '../engine/combo-triggers.js';
import { getLegalPlayerActions } from '../engine/legal.js';
import { resolveCard } from '../cards/catalog.js';

// Health only: shields absorb first, and Guard shield expiring at your next turn is not damage taken.
const health = u => (u ? Math.max(0, u.hp) : 0);

/** Exact result of pressing End Turn now: damage the hero takes before your next turn, and whether it is lethal. */
export function forecastEndTurn(s) {
  if (!s || s.phase !== 'player' || hasComboChoices(s)) return null;
  const p0 = player(s); if (!p0) return null;
  let c;
  try { c = structuredClone(s); endTurn(c); } catch { return null; }
  const p1 = player(c);
  const before = health(p0), after = p1 && c.phase !== 'lost' ? health(p1) : 0;
  return { taken: Math.max(0, before - after), hpAfter: p1 && c.phase !== 'lost' ? Math.max(0, p1.hp) : 0, lethal: c.phase === 'lost' || !p1 || p1.hp <= 0, won: c.phase === 'won' };
}

/** Sum of the telegraphed damage aimed at the hero (what the numbers over foes add up to). */
export function telegraphedDamage(s) {
  if (!s || s.phase !== 'player') return 0;
  const p = player(s); let total = 0;
  for (const i of intents(s)) {
    const onTile = (i.tiles || []).some(t => t.x === p.x && t.y === p.y);
    if ((i.kind === 'fire' || i.kind === 'slam') && onTile) total += i.damage || 0;
    else if (i.target === p.uid && i.kind !== 'fire' && i.kind !== 'slam') total += i.damage || 0;
    if (i.kind === 'slam' && i.extra && i.target === p.uid) total += i.extra;
    if (i.quick && i.quick.target === p.uid) total += i.quick.damage || 0;
  }
  return total;
}

function tryOn(s, fn) { try { const c = structuredClone(s); fn(c); return c; } catch { return null; } }

/** Every foe the hero can defeat with one strike this turn (walking first if needed), safest path first. */
export function killableByStrike(s) {
  if (!s || s.phase !== 'player' || s.p.attacksLeft <= 0) return [];
  const p = player(s); const out = [];
  const spots = [{ x: p.x, y: p.y, move: false }];
  for (const v of reachable(s, p, s.p.moveLeft).values()) if (v.stop && v.cost > 0 && tileAt(s, v.x, v.y) !== T.LAVA) spots.push({ x: v.x, y: v.y, move: true, cost: v.cost });
  for (const e of enemies(s)) {
    const spot = spots.find(sp => canAttack(s, { ...p, x: sp.x, y: sp.y }, e));
    if (!spot) continue;
    const c = tryOn(s, c => { if (spot.move) movePlayer(c, spot.x, spot.y); attack(c, e.uid); });
    if (!c) continue;
    const e1 = c.units.find(u => u.uid === e.uid);
    if (!e1 || e1.hp <= 0) out.push({ uid: e.uid, name: e.name, move: spot.move, boss: !!e.boss, heroAfter: player(c)?.hp ?? 0 });
  }
  return out.sort((a, b) => (b.boss - a.boss) || (b.heroAfter - a.heroAfter));
}

/** A castable spell that defeats at least one foe right now. */
export function killingSpell(s) {
  if (!s || s.phase !== 'player') return null;
  for (const e of s.spellbook || []) {
    let opts; try { opts = castOptions(s, e.id); } catch { continue; }
    for (const o of opts.slice(0, 24)) {
      const c = tryOn(s, c => cast(c, e.id, o.x, o.y, 1));
      if (!c) continue;
      const killed = enemies(s).filter(f => { const f1 = c.units.find(u => u.uid === f.uid); return !f1 || f1.hp <= 0; });
      if (killed.length) return { id: e.id, name: resolveCard(e.id)?.name || 'a spell', kills: killed.map(k => k.name), count: killed.length };
    }
  }
  return null;
}

/**
 * The one plain-words line the HUD shows. Priority: forced choices, survival, finishing blows, then pacing.
 * Returns { tone: 'choice'|'danger'|'warn'|'tip'|'done'|'idle', head, text, incoming, forecast }.
 */
export function coachAdvice(s, { busy = false, targeting = false } = {}) {
  if (!s) return null;
  if (s.phase !== 'player') return { tone: 'idle', head: 'Foes are acting', text: 'Watch the numbers over each foe: that is what they just planned.' };
  if (busy) return { tone: 'idle', head: 'Resolving…', text: '' };
  if (hasComboChoices(s)) return { tone: 'choice', head: 'Choose first', text: 'A graft ability is waiting for your decision.' };
  if (targeting) return { tone: 'tip', head: 'Pick a target', text: 'Glowing tiles are legal targets. Press Esc or tap the card again to cancel.' };
  const fc = forecastEndTurn(s), legal = getLegalPlayerActions(s);
  const incoming = fc ? fc.taken : telegraphedDamage(s);
  const kills = killableByStrike(s), p = player(s);
  if (fc?.lethal) {
    if (kills.length) return { tone: 'danger', head: 'Lethal next turn', text: `Ending now would defeat you. Strike ${kills[0].name}: it dies before it can hit you.`, incoming, forecast: fc, focus: kills[0].uid };
    if (legal.stances?.includes('guard')) return { tone: 'danger', head: 'Lethal next turn', text: `Ending now would defeat you. Guard first (+${guardValue(p)} shield), or move off the red tiles.`, incoming, forecast: fc };
    return { tone: 'danger', head: 'Lethal next turn', text: 'Ending now would defeat you. Move out of reach, heal, or remove the biggest threat.', incoming, forecast: fc };
  }
  if (kills.length) return { tone: 'tip', head: 'Finishing blow', text: `${kills[0].move ? 'Walk up to' : 'Strike'} ${kills[0].name}${kills[0].move ? ' and strike' : ''}: it will be defeated${kills[0].boss ? '' : ' and cannot hit back'}.`, incoming, forecast: fc, focus: kills[0].uid };
  const spell = s.spellbook?.length ? killingSpell(s) : null;
  if (spell) return { tone: 'tip', head: 'Spell can finish', text: `${spell.name} defeats ${spell.kills.slice(0, 2).join(' and ')}${spell.count > 2 ? ' and more' : ''}.`, incoming, forecast: fc };
  if (incoming > 0 && legal.stances?.includes('guard') && !stanceBlockReason(s, 'guard')) return { tone: 'warn', head: `Incoming ${incoming}`, text: `Foes will hit you for ${incoming}. Guard now for +${guardValue(p)} shield, or step out of reach.`, incoming, forecast: fc };
  if (!legal.any) return { tone: 'done', head: 'Turn complete', text: incoming ? `Nothing left to do. You will take ${incoming}.` : 'Nothing left to do. Press End Turn.', incoming, forecast: fc };
  if (s.p.attacksLeft > 0 && attackTargets(s).length === 0 && legal.move.length) return { tone: 'tip', head: 'Close in', text: incoming ? `No foe in reach yet. Foes will hit you for ${incoming} if you stay.` : 'No foe in reach. Move toward one, or wait for them to come to you.', incoming, forecast: fc };
  return { tone: incoming ? 'warn' : 'tip', head: incoming ? `Incoming ${incoming}` : 'Safe for now', text: incoming ? `If you end your turn now you take ${incoming}.` : 'No foe can hurt you next turn from here.', incoming, forecast: fc };
}
