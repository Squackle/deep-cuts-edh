// v1.9 Color Affinities: pure, DOM-free, deterministic. Derived only from the run's grafted cards, so saves need no
// migration and severing a graft (Graftsmith) automatically updates affinities.
import { AFFINITIES, AFFINITY_ORDER } from '../data/affinities.js';
import { resolveCard } from '../cards/catalog.js';

/** Colors in a printed mana cost, e.g. "{1}{W}{U/B}" → ['W','U','B'] (each color once). */
export function costColors(manaCost) {
  const out = new Set();
  for (const sym of String(manaCost || '').match(/\{[^}]+\}/g) || []) for (const c of AFFINITY_ORDER) if (sym.includes(c)) out.add(c);
  return AFFINITY_ORDER.filter(c => out.has(c));
}
export function cardColors(cardId) {
  let card; try { card = resolveCard(cardId); } catch { return []; }
  return costColors(card?.sourceInfo?.manaCost);
}
/** Count of active grafts per color. */
export function affinityCounts(evo) {
  const counts = Object.fromEntries(AFFINITY_ORDER.map(c => [c, 0]));
  for (const a of evo?.absorbed || []) for (const c of cardColors(a.cardId)) counts[c] += 1;
  return counts;
}
/** Per color: count, current tier (0 = dormant), current bonus text and what the next tier needs. */
export function affinityState(evo) {
  const counts = affinityCounts(evo);
  return AFFINITY_ORDER.map(c => {
    const def = AFFINITIES[c], n = counts[c];
    const reached = def.tiers.filter(t => n >= t.at);
    const cur = reached.at(-1) || null, nxt = def.tiers.find(t => n < t.at) || null;
    return { id: c, name: def.name, color: def.color, glyph: def.glyph, game: def.game, count: n, tier: reached.length,
      active: cur ? cur.text : '', bonus: cur ? cur.bonus : {}, next: nxt ? { at: nxt.at, need: nxt.at - n, text: nxt.text } : null };
  });
}
/** Sum of every active affinity bonus. Keys: shield, maxMana, manaRegen, spines, power, maxHealth, move. */
export function affinityBonus(evo) {
  const total = { shield: 0, maxMana: 0, manaRegen: 0, spines: 0, power: 0, maxHealth: 0, move: 0 };
  for (const a of affinityState(evo)) for (const [k, v] of Object.entries(a.bonus)) total[k] += v;
  return total;
}
/** How taking this creature would change affinities: [{ id, name, from, to, tierUp, text }]. */
export function affinityPreview(evo, cardId) {
  const colors = cardColors(cardId); if (!colors.length) return [];
  const now = affinityState(evo);
  return colors.map(c => {
    const a = now.find(x => x.id === c), to = a.count + 1;
    const tierUp = AFFINITIES[c].tiers.find(t => t.at === to) || null;
    return { id: c, name: a.name, glyph: a.glyph, from: a.count, to, tierUp: !!tierUp, text: tierUp ? tierUp.text : (a.next ? `${a.next.at - to} more for: ${a.next.text}` : 'Fully empowered') };
  });
}
