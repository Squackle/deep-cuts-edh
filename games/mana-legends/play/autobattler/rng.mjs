// Small deterministic generator. A Pages Function can import this with the combat module.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function mixSeed(seed, salt) {
  return (Math.imul(seed >>> 0, 0x9E3779B1) ^ Math.imul((salt >>> 0) || 1, 0x85EBCA6B)) >>> 0;
}
