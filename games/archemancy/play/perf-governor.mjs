// Frame-rate governor (quality batch 5). The battlefield canvas is fill-rate bound, so on a phone that cannot keep up
// during crowded late waves we lower its backing-store resolution a step at a time (2x -> 1.75x -> ... -> 1x).
// It only ever steps down within a session, so the picture never flickers between sharp and soft.
export const START_CAP = 2, MIN_CAP = 1, STEP = .25, SLOW_MS = 34, WINDOW = 90;

export function createGovernor({onChange = () => {}, start = START_CAP} = {}) {
 let cap = start, ema = 16.7, slow = 0;
 return {
  get cap() { return cap; },
  sample(elapsed) {
   // Ignore stalls (tab switches, dialogs, first frame) and frames that are already smooth.
   if (!(elapsed > 0) || elapsed >= 250) return cap;
   ema += (elapsed - ema) * .08;
   slow = ema > SLOW_MS ? slow + 1 : 0;
   if (slow >= WINDOW && cap > MIN_CAP) {
    cap = Math.max(MIN_CAP, +(cap - STEP).toFixed(2));
    slow = 0; ema = 16.7;
    onChange(cap);
   }
   return cap;
  }
 };
}
