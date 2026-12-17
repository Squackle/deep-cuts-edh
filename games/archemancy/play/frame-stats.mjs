// 13.92: frame-time percentiles for the Balance Center. Fixed 1 ms buckets up to 250 ms, so a long battle costs 251 numbers.
export const MAX_MS = 250;
export function createFrameStats() {
 const buckets = new Uint32Array(MAX_MS + 1);
 let count = 0;
 return {
  sample(ms) { if (!(ms > 0) || ms >= MAX_MS) return; buckets[Math.round(ms)]++; count++; },
  get count() { return count; },
  summary() {
   if (!count) return null;
   const at = q => { const want = Math.ceil(q * count); let seen = 0; for (let i = 0; i <= MAX_MS; i++) { seen += buckets[i]; if (seen >= want) return i; } return MAX_MS; };
   return { frames: count, p50: at(.5), p95: at(.95), p99: at(.99) };
  }
 };
}
