// v1.9 plain-words glossary: keyword tooltips inside any rules text, and the "How to play" primer.
// DOM-free string builders (escaped), so they are unit-testable and cannot change any rule.
import { KEYWORDS } from '../data/keywords.js';
import { TACTICS } from '../data/tactics.js';
import { esc } from './cards.js';

// Longest names first so "Double Strike" wins over "Strike"-like overlaps and "First Strike" over "First".
const TERMS = Object.values(KEYWORDS).map(k => ({ name: k.name, text: k.text })).concat([
  { name: 'Resonance', text: 'Grafting an ability you already have (or going past a cap) turns the copy into Resonance: +2 Spark, which raises your health.' },
  { name: 'Spark', text: 'Your inner fire. Health = Spark + toughness. Resonance adds Spark.' },
  { name: 'Shield', text: 'Shield points absorb damage before your health. Once used up they are gone.' },
  { name: 'Wound', text: 'Missing health carries between battles. A victory heals half of what you are missing; Wayshrines and bosses heal more.' },
  { name: 'Mana', text: 'Spells cost mana (the gems on your plate). You regain mana each turn; Channel banks extra.' },
  { name: 'Graft', text: 'Absorb a real creature card: its power, toughness and abilities add to yours, and your body changes.' },
  { name: 'Inscribe', text: 'Add a real spell card to your spellbook. Spells reach anywhere on the battlefield.' },
]).sort((a, b) => b.name.length - a.name.length);
const PATTERN = new RegExp(`\\b(${TERMS.map(t => t.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'gi');
const BY_NAME = new Map(TERMS.map(t => [t.name.toLowerCase(), t]));

/** Escape plain rules text, then underline each known keyword with a hover/focus tooltip. */
export function linkKeywords(text) {
  const safe = esc(String(text ?? ''));
  const seen = new Set();
  return safe.replace(PATTERN, m => {
    const t = BY_NAME.get(m.toLowerCase()); if (!t) return m;
    // Only the first mention of each term gets a tooltip, so long text stays calm.
    if (seen.has(t.name)) return m; seen.add(t.name);
    return `<abbr class="gb-kw" tabindex="0" data-tip="${esc(t.name + ': ' + t.text)}">${m}</abbr>`;
  });
}

/** Sections of the in-game "How to play" primer. Kept short: one idea per line. */
export function primerSections() {
  return [
    { title: 'Your turn', icon: '⚔', lines: [
      'Move up to your movement, and strike once. Tap a foe to walk up and strike it.',
      'A foe that survives your strike hits back. Defeat it in one blow and it cannot.',
      'Cast spells from your hand with mana. Each spell once per turn.',
      'The coach bar at the top always says what ending your turn now would cost you.' ] },
    { title: 'Reading foes', icon: '◎', lines: [
      'The number over a foe is the damage it will deal on its turn. ×2 means two hits.',
      'Red tiles will be hit next turn. Step off them before you end your turn.',
      'Tap or hover any foe or tile for its full rules and a damage preview.' ] },
    { title: 'Stances', icon: '⛉', lines: [
      `Guard: skip moving and attacking to gain ${TACTICS.guard.base} + toughness ÷ ${TACTICS.guard.perToughness} shield (max ${TACTICS.guard.max}) until your next turn.`,
      `Channel: spend ${TACTICS.channel.moveCost} movement and your attack to bank ${TACTICS.channel.mana} mana and +${TACTICS.channel.spellBonus} spell power for later.` ] },
    { title: 'Growing stronger', icon: '✦', lines: [
      'After each win, open a booster of three real Magic cards and keep one.',
      'Graft a creature: its power, toughness and abilities stack onto yours.',
      'Inscribe a spell: it joins your library and you draw it in battle.',
      'Wounds carry over. Wayshrines on the map let you heal, empower and reshape.' ] },
    { title: 'Color Affinities', icon: '◐', lines: [
      'Each graft counts for every color in its real mana cost.',
      '2 of one color wakes a bonus; 4 empowers it.',
      'White Sanctuary: shield. Blue Insight: mana. Black Spite: spines.',
      'Red Fury: power. Green Growth: health, then movement.' ] },
  ];
}

export function primerHTML() {
  const kw = Object.values(KEYWORDS).filter(k => k.mtg).map(k => `<li><b><em aria-hidden="true">${esc(k.glyph)}</em> ${esc(k.name)}</b><span>${esc(k.text)}</span></li>`).join('');
  return `<header class="gb-primer-head"><small>How to play</small><h2>GRAFTBOUND in one minute</h2></header>
    <div class="gb-primer-grid">${primerSections().map(sec => `<section class="gb-primer-card"><h3><span aria-hidden="true">${esc(sec.icon)}</span>${esc(sec.title)}</h3><ul>${sec.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul></section>`).join('')}</div>
    <details class="gb-primer-kw" open><summary>Keywords from your grafts</summary><ul>${kw}</ul></details>
    <div class="modal-actions"><button type="button" class="btn primary" data-close>Got it</button></div>`;
}
