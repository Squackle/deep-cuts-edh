// Some browsers block storage entirely. A full quota can also reject the
// backup while allowing the smaller primary save. Keep a per-key overlay so
// existing saves remain readable, and make temporary play visible to players.
export function resilientStorage(getStore, onFailure) {
  const memory = new Map();
  let warned = false;
  const warn = () => {
    if (warned) return;
    warned = true;
    onFailure();
  };
  return {
    getItem(key) {
      if (memory.has(key)) return memory.get(key);
      try { return getStore().getItem(key); }
      catch { warn(); return null; }
    },
    setItem(key, value) {
      try { getStore().setItem(key, value); memory.delete(key); }
      catch { memory.set(key, value); warn(); }
    },
  };
}
export const browserStorage = resilientStorage(() => globalThis.localStorage, () => {
  const notice = globalThis.document?.getElementById('save-warning');
  if (notice) notice.hidden = false;
});
