// Developer performance overlay (Mana Legends 2.12). Loaded only when the page
// address has ?perf=1, so players never download it. It reads the arena's own
// counters (stage.mjs stats()) a few times a second and prints them in a
// corner panel that ignores taps. Nothing here touches the simulation.

const round = (value, places = 1) => Number.isFinite(value) ? Number(value.toFixed(places)) : '–';
const mb = bytes => Number.isFinite(bytes) ? (bytes / 1048576).toFixed(1) + ' MB' : '–';

// One panel's text from a stats() snapshot and the page-level extras.
// Pure, so tests can check it without a DOM.
export function formatStats(s, extra = {}) {
  if (!s) return '3D arena off (flat board)';
  const lines = [
    `FPS ${round(s.fps, 0)}  frame p50 ${round(s.p50ms)} p95 ${round(s.p95ms)} p99 ${round(s.p99ms)} ms`,
    `simulate ${round(s.simulationMs, 2)} ms`,
    `update ${round(s.updateMs, 2)} ms (p95 ${round(s.updateP95, 2)})  render ${round(s.renderMs, 2)} ms (p95 ${round(s.renderP95, 2)})`,
    `draws ${s.calls}  triangles ${Math.round((s.triangles || 0) / 100) / 10}k  programs ${s.programs}`,
    `actors ${s.actors} (${s.visibleActors ?? s.actors} visible)  particles ${s.particles}  effects ${s.effects}  floaters ${s.floaters}  objects ${s.objects}`,
    `geometries ${s.geometries}  textures ${s.textures}  pixel ratio ${round(s.pixelRatio, 2)}`,
    `graphics ${s.quality}${s.lite ? ' (auto step ' + s.lite + ')' : ''}${s.fighting ? '  fighting' : ''}${extra.batch === false ? '  batching off' : ''}`,
  ];
  if (extra.heap != null) lines.push(`JS heap ${mb(extra.heap)}`);
  if (extra.longTasks != null) lines.push(`long tasks ${extra.longTasks} (worst ${round(extra.worstTask, 0)} ms)`);
  return lines.join('\n');
}

export function mountPerfOverlay({ stats, batch = true, parent = document.body, every = 250 } = {}) {
  const panel = document.createElement('pre');
  panel.className = 'perf-overlay';
  panel.setAttribute('aria-hidden', 'true');
  Object.assign(panel.style, {
    position: 'fixed', left: '4px', bottom: '4px', zIndex: 99999, margin: 0, padding: '6px 8px',
    font: '11px/1.35 ui-monospace, Menlo, Consolas, monospace', color: '#d8ffe8', background: 'rgba(8, 12, 16, .78)',
    borderRadius: '6px', pointerEvents: 'none', whiteSpace: 'pre', maxWidth: 'calc(100vw - 8px)', overflow: 'hidden',
  });
  parent.appendChild(panel);
  // Main-thread tasks over 50 ms, where the browser reports them (Chromium).
  let longTasks = null, worstTask = 0, observer = null;
  try {
    if (globalThis.PerformanceObserver?.supportedEntryTypes?.includes('longtask')) {
      longTasks = 0;
      observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) { longTasks += 1; worstTask = Math.max(worstTask, entry.duration); }
      });
      observer.observe({ type: 'longtask', buffered: true });
    }
  } catch { observer = null; longTasks = null; }
  const tick = () => {
    if (document.hidden) return;
    const heap = performance.memory?.usedJSHeapSize;
    panel.textContent = formatStats(stats(), { heap, longTasks, worstTask, batch });
  };
  tick();
  const timer = setInterval(tick, every);
  return {
    panel,
    dispose() { clearInterval(timer); observer?.disconnect(); panel.remove(); },
  };
}
