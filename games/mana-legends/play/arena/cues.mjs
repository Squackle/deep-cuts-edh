// Readability cues for fight playback. Pure: it only names an event from
// simulate()'s log. It does not change a result, a tick, or a rule.
export const STAR_METAL = { 1: '#e07028', 2: '#6e86a8', 3: '#ffcf3a' };

// A cast name is about 1.2 world units wide (sprite scale 0.5, times 2.4) and
// half a unit tall. Floating numbers are a similar size and rise 0.55 while
// they live. Placement works in screen space so those sizes, the rise, and
// the HUD band are all the same kind of obstacle.
export const CAST_LABEL = { max: 12, life: 0.85, pad: 3 };

// Screen box of a floater, including the vertical sweep of a rising number.
// project() returns pixels with y growing downward.
export function screenBox(item, project) {
  const rise = item.rise || 0;
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const dy of rise > 0 ? [0, rise] : [0]) {
    const y = item.y + dy;
    const center = project({ x: item.x, y, z: item.z || 0 });
    // px is the on-screen size of one world unit for a camera-facing sprite.
    // Tests omit it and the box is taken from projected corners instead.
    if (center.px) {
      const halfW = item.w * center.px / 2;
      const halfH = item.h * center.px / 2;
      left = Math.min(left, center.x - halfW); right = Math.max(right, center.x + halfW);
      top = Math.min(top, center.y - halfH); bottom = Math.max(bottom, center.y + halfH);
      continue;
    }
    const samples = [
      project({ x: item.x - item.w / 2, y, z: item.z || 0 }),
      project({ x: item.x + item.w / 2, y, z: item.z || 0 }),
      project({ x: item.x, y: y + item.h / 2, z: item.z || 0 }),
      project({ x: item.x, y: y - item.h / 2, z: item.z || 0 }),
    ];
    for (const point of samples) {
      left = Math.min(left, point.x); right = Math.max(right, point.x);
      top = Math.min(top, point.y); bottom = Math.max(bottom, point.y);
    }
  }
  return { left, right, top, bottom };
}

export function screenBoxesOverlap(a, b, pad = 0) {
  return a.left < b.right + pad && a.right + pad > b.left && a.top < b.bottom + pad && a.bottom + pad > b.top;
}

// Find a spot for a cast name or a floating number. Candidates step sideways
// and downward before they step up, so a back-row name moves out from under
// the HUD instead of climbing into it. A spot that still overlaps is skipped.
// The label is dropped only when every candidate is blocked.
export function placeCastLabel(existing, at, now, options = {}) {
  const project = options.project || (point => ({ x: point.x, y: -point.y }));
  const hudBottom = options.hudBottom ?? -Infinity;
  const view = options.view || null;
  const max = options.max ?? CAST_LABEL.max;
  const life = options.life ?? CAST_LABEL.life;
  const pad = options.pad ?? CAST_LABEL.pad;
  const w = at.w ?? 1.2;
  const h = at.h ?? 0.5;
  const rise = at.rise || 0;
  const kind = at.kind || 'label';
  const live = existing.filter(item => now < item.until);
  const labels = live.filter(item => item.kind !== 'number' && item.kind !== 'bar');
  if (kind !== 'number' && labels.length >= max) return null;
  if (kind !== 'number' && at.key && labels.some(item => item.key === at.key && item.text === at.text)) return null;
  // Drop the anchor until the whole label sits under the HUD, then search
  // sideways from there. A blocked lane moves sideways before it moves down.
  let baseY = at.y;
  if (Number.isFinite(hudBottom)) {
    for (let i = 0; i < 6; i++) {
      const box = screenBox({ x: at.x, y: baseY, z: at.z || 0, w, h, rise }, project);
      if (box.top >= hudBottom) break;
      const probe = screenBox({ x: at.x, y: baseY - .2, z: at.z || 0, w, h, rise }, project);
      const perUnit = (probe.top - box.top) / .2;
      if (perUnit < .5) break;
      baseY -= Math.min(1.4, (hudBottom - box.top) / perUnit + .05);
    }
  }
  // Step by a full label plus a neighbor's half-width, so two names of the
  // drawn size cannot sit in adjacent lanes and still overlap.
  const gapX = w + .8;
  const gapY = h + .35;
    const offsets = [
    [0, 0],
    [gapX * .55, 0], [-gapX * .55, 0],
    [gapX, 0], [-gapX, 0],
    [0, -gapY * .65],
    [gapX * .55, -gapY * .5], [-gapX * .55, -gapY * .5],
    [gapX, -gapY], [-gapX, -gapY],
    [0, -gapY * 1.3],
    [gapX * 1.5, 0], [-gapX * 1.5, 0],
    [0, gapY * .45],
  ];
  const obstacles = live.map(item => screenBox(item, project));
  for (const [dx, dy] of offsets) {
    const spot = { x: at.x + dx, y: baseY + dy, z: at.z || 0, w, h, rise };
    const box = screenBox(spot, project);
    if (box.top < hudBottom) continue;
    if (view && (box.left < view.left || box.right > view.right || box.bottom > view.bottom)) continue;
    if (obstacles.some(other => screenBoxesOverlap(box, other, pad))) continue;
    return {
      x: spot.x, y: spot.y, z: spot.z, w, h, rise, until: now + life, life,
      key: at.key || '', text: at.text || '', kind,
    };
  }
  return null;
}

const SPELL_NAME = {
  breath: 'Fire', thirst: 'Thirst', proliferate: 'Grow', spark: 'Spark',
  outburst: 'Blast', courage: 'Courage', fling: 'Fling',
};
const SPELL_COLOR = {
  breath: '#ff8a3a', thirst: '#ff3d5e', proliferate: '#7cf2c8', spark: '#7fd4ff',
  outburst: '#ff6a2a', courage: '#ffe08a', fling: '#e08a3a',
};

// A short name, a color, and an effect family for one cast. Names stay within
// a single word so the label above a figure stays readable in a crowd.
export function abilityCue(event) {
  if (event.kind === 'commander' || event.spellKind) {
    const effect = event.spellKind || 'arcane';
    return { name: SPELL_NAME[effect] || 'Spell', color: SPELL_COLOR[effect] || '#ffd98a', effect };
  }
  if (event.kind === 'shield') return { name: 'Ward', color: '#cfe8ff', effect: 'holy' };
  const text = event.text || '';
  const icon = event.icon || '';
  if (/indestructible/i.test(text)) return { name: 'Endure', color: '#ffe08a', effect: 'holy' };
  if (/strikes twice/i.test(text)) return { name: 'Double', color: '#ffe08a', effect: 'holy' };
  if (icon === '☠' || /deathtouch|execute/i.test(text)) return { name: 'Slay', color: '#c084fc', effect: 'shadow' };
  if (/damage spell/i.test(text) || icon === '☄') return { name: 'Spell', color: '#ff7a2a', effect: 'fire' };
  if (/flier/i.test(text) || icon === '✈') return { name: 'Ground', color: '#b8c8ff', effect: 'arcane' };
  if (/from combat/i.test(text) || icon === '⌛') return { name: 'Stun', color: '#9fe8ff', effect: 'frost' };
  if (/destroys a shield/i.test(text)) return { name: 'Break', color: '#d7e6ff', effect: 'holy' };
  if (/shield/i.test(text) || icon === '⛨') return { name: 'Ward', color: '#cfe8ff', effect: 'holy' };
  if (/drain/i.test(text) || (icon === '♥' && event.kind === 'ability')) return { name: 'Drain', color: '#ff5a8a', effect: 'shadow' };
  if (/mana|sooner/i.test(text) || icon === '⚡') return { name: 'Haste', color: '#fff27a', effect: 'lightning' };
  if (/power|exalted|cascade/i.test(text) || icon === '⚔') return { name: 'Rally', color: '#ff9a5a', effect: 'fire' };
  if (event.kind === 'heal') return { name: 'Heal', color: '#9dffb8', effect: 'nature' };
  return { name: 'Cast', color: '#ffe7a8', effect: 'arcane' };
}
