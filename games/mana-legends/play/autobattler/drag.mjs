// Drag and drop for the shop, the bench and your half of the field.
// Built for fingers: a drag starts after a small move with no hold delay, the
// creature floats above the finger so you can see where it lands, and a drop
// anywhere near a tile snaps to that tile.

export function dropAction(source, zone) {
  if (!source || !zone) return null;
  // Equipment goes onto a creature, on the field or the bench.
  if (source.kind === 'gear') return zone.unitId && zone.kind !== 'shop' ? 'equip' : null;
  if (source.kind === 'shop') {
    if (zone.kind === 'cell') return 'buy-place';
    if (zone.kind === 'bench') return 'buy';
    return null;
  }
  if (source.kind !== 'unit') return null;
  if (zone.kind === 'shop') return 'sell';
  if (zone.kind === 'cell') return 'place';
  if (zone.kind === 'bench' && source.onBoard) return 'recall';
  return null;
}

// How far above a touch point the dragged creature floats, in CSS pixels.
export const TOUCH_LIFT = 46;

export function installDrag(root, api) {
  root.addEventListener('pointerdown', start);

  function start(event) {
    const handle = event.target.closest?.('[data-drag]');
    if (!handle || event.button > 0) return;
    const state = api.state();
    if (state.phase !== 'shop') return;
    const source = readSource(handle, state);
    if (!source) return;
    const pointerId = event.pointerId;
    const touch = event.pointerType === 'touch' || event.pointerType === 'pen';
    const lift = touch ? TOUCH_LIFT : 0;
    const originX = event.clientX;
    const originY = event.clientY;
    let moved = false;
    let ghost = null;
    let zone = null;
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', finish);
    window.addEventListener('pointercancel', finish);

    function finish(event) {
      if (event.pointerId !== pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', finish);
      window.removeEventListener('pointercancel', finish);
      clear();
      document.body.classList.remove('dragging');
      if (ghost) ghost.remove();
      api.hover?.(null);
      if (!moved) return;
      event.preventDefault();
      const blockClick = click => {
        click.preventDefault();
        click.stopPropagation();
        handle.removeEventListener('click', blockClick, true);
      };
      handle.addEventListener('click', blockClick, true);
      setTimeout(() => handle.removeEventListener('click', blockClick, true), 400);
      if (event.type === 'pointercancel') return;
      const action = dropAction(source, zone);
      if (action) {
        api.sound('drop');
        api.drop({ action, source, zone });
      }
    }

    function move(event) {
      if (event.pointerId !== pointerId) return;
      const dx = event.clientX - originX;
      const dy = event.clientY - originY;
      if (!moved && dx * dx + dy * dy < 64) return;
      if (!moved) {
        moved = true;
        try { handle.releasePointerCapture?.(pointerId); } catch { /* window listeners still follow the pointer */ }
        ghost = api.ghostFor?.(source) || handle.cloneNode(true);
        ghost.classList.add('drag-ghost');
        ghost.removeAttribute('id');
        ghost.removeAttribute('aria-label');
        ghost.setAttribute('aria-hidden', 'true');
        document.body.append(ghost);
        document.body.classList.add('dragging');
        api.sound('pickup');
        api.picked?.(source);
      }
      event.preventDefault();
      const x = event.clientX;
      const y = event.clientY - lift;
      zone = zoneAt(x, y, source);
      const action = dropAction(source, zone);
      clear();
      if (zone?.node) zone.node.classList.add(action ? 'drop-yes' : 'drop-no');
      api.hover?.(action && zone.kind === 'cell' ? zone : null);
      const width = ghost.offsetWidth || 64;
      const height = ghost.offsetHeight || 64;
      ghost.style.transform = 'translate3d(' + Math.round(x - width / 2) + 'px,' + Math.round(y - height / 2) + 'px,0) scale(1.05)';
    }
  }

  function clear() {
    root.querySelectorAll('.drop-yes, .drop-no').forEach(node => node.classList.remove('drop-yes', 'drop-no'));
  }

  function readSource(handle, state) {
    const [kind, id] = (handle.dataset.drag || '').split(':');
    if (kind === 'shop') {
      const index = Number(id);
      const offer = state.shop[index];
      if (!offer?.cardId || offer.sold) return null;
      return { kind, index, cardId: offer.cardId };
    }
    if (kind === 'gear') return (state.artifacts || []).includes(id) ? { kind, id } : null;
    if (kind !== 'unit') return null;
    const unit = state.board.find(entry => entry.instanceId === id) || state.bench.find(entry => entry.instanceId === id);
    if (!unit) return null;
    return { kind, id, cardId: unit.cardId, onBoard: state.board.some(entry => entry.instanceId === id) };
  }

  // Cells and bench slots that hold a creature carry data-unit, so equipment
  // can name the creature it lands on.
  function zoneAt(x, y, source) {
    const ghost = document.querySelector('.drag-ghost');
    if (ghost) ghost.hidden = true;
    const node = document.elementFromPoint(x, y);
    if (ghost) ghost.hidden = false;
    const cell = node?.closest?.('[data-cell]');
    if (cell) {
      const [col, row] = cell.dataset.cell.split(':').map(Number);
      return { kind: 'cell', col, row, node: cell, unitId: cell.dataset.unit || null };
    }
    const shop = node?.closest?.('[data-drop="shop"]');
    if (shop) return { kind: 'shop', node: shop };
    const bench = node?.closest?.('[data-drop="bench"]');
    if (bench) {
      const slot = source?.kind === 'gear' ? node.closest('[data-unit]') : null;
      return { kind: 'bench', node: slot || bench, unitId: slot?.dataset.unit || null };
    }
    // Near your half of the field but between tiles: snap to the closest tile.
    const near = api.nearestCell?.(x, y);
    if (near) return { kind: 'cell', col: near.col, row: near.row, node: near.node, unitId: near.node?.dataset?.unit || null };
    return null;
  }
}
