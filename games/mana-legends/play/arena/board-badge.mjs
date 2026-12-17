// Hides the floating "2/3" badge on board cells while the 3D arena is up.
// The rule is injected here so the HUD stylesheet and app stay untouched.
// Bench badges are outside #cells, and the flat fallback adds .flat to the wrap,
// so both keep the badge. The span stays in the DOM for the screen reader.

export const BOARD_MERGE_BADGE_CSS = `
#arena-wrap:not(.flat) #cells > .cell .merge-badge {
  position: absolute !important;
  width: 1px !important;
  height: 1px !important;
  padding: 0 !important;
  margin: -1px !important;
  overflow: hidden !important;
  clip: rect(0, 0, 0, 0) !important;
  white-space: nowrap !important;
  border: 0 !important;
}
`;

export function installBoardMergeBadgeHider(doc = globalThis.document) {
  if (!doc?.getElementById || doc.getElementById('arena-board-merge-badge')) return;
  const style = doc.createElement('style');
  style.id = 'arena-board-merge-badge';
  style.textContent = BOARD_MERGE_BADGE_CSS;
  (doc.head || doc.documentElement).appendChild(style);
}

// instance ids whose board cell currently carries a merge badge. The HUD
// already counts the bench, so a pair split between board and bench is included.
export function pairedUnitIds(root = globalThis.document) {
  const ids = [];
  if (!root?.querySelectorAll) return ids;
  for (const badge of root.querySelectorAll('#cells > .cell .merge-badge')) {
    const cell = badge.closest?.('[data-unit]');
    if (cell?.dataset?.unit) ids.push(cell.dataset.unit);
  }
  return ids;
}
