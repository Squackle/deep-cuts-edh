// Notices a new deploy while the game is open. The first stamp read after the
// page loads is the baseline; a later stamp with a different build means the
// site changed under the player, so the game offers a reload. Network errors,
// offline play and a missing or malformed stamp are silent.
export function makeUpdateWatcher({ url = './build.json', fetcher = globalThis.fetch, onUpdate = () => {}, now = () => Date.now(), minGap = 60000 } = {}) {
  let base = null;
  let announced = null;
  let last = -Infinity;
  let pending = null;

  async function read() {
    try {
      const response = await fetcher(url + (url.includes('?') ? '&' : '?') + 't=' + now(), { cache: 'no-store' });
      if (!response?.ok) return null;
      const stamp = await response.json();
      return stamp && typeof stamp.build === 'string' && stamp.build ? { build: stamp.build, version: typeof stamp.version === 'string' ? stamp.version : '' } : null;
    } catch {
      return null;
    }
  }

  async function run() {
    last = now();
    const stamp = await read();
    if (!stamp) return null;
    if (!base) { base = stamp; return null; }
    if (stamp.build === base.build || stamp.build === announced) return null;
    announced = stamp.build;
    onUpdate(stamp);
    return stamp;
  }

  return {
    // Check now. Unless forced, checks closer together than minGap are skipped.
    check({ force = false } = {}) {
      if (pending) return pending;
      if (!force && now() - last < minGap) return Promise.resolve(null);
      pending = run().finally(() => { pending = null; });
      return pending;
    },
    get base() { return base; },
    get announced() { return announced; },
  };
}
