// A tiny seeded random source (mulberry32) so a match can be replayed exactly from
// its seed: the same seed always gives the same bounces, the same crowd and the
// same screenshots.
export function createRandom(seed) {
  let state = seed >>> 0;
  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    range(min, max) { return min + (max - min) * next(); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
  };
}
