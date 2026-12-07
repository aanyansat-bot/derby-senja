// Derby Senja — seeded random numbers (mulberry32).
// One job: the only source of chance in the game, so the same seed replays
// the same match frame for frame. The world, the crowd and the screenshots
// all draw from the world's rng, never from Math.random.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small gaussian-ish wobble in [-1, 1] for shot spread, from one rng draw pair.
export function bell(rng) {
  return (rng() + rng() + rng() - 1.5) / 1.5;
}

export function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

export function range(rng, min, max) {
  return min + rng() * (max - min);
}
