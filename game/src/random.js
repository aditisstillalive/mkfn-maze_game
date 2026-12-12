// Seeded randomness: the same seed always carves the same mazes, so a floor can be replayed and a
// screenshot scene staged exactly. mulberry32, a small 32-bit generator.

/** A generator of floats in [0, 1) from a 32-bit seed, with integer and pick helpers. */
export function createRandom(seed) {
  let a = seed >>> 0;
  function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  return {
    next,
    int: (n) => Math.floor(next() * n),
    range: (lo, hi) => lo + next() * (hi - lo),
    pick: (list) => list[Math.floor(next() * list.length)],
    shuffle(list) {
      for (let i = list.length - 1; i > 0; i -= 1) {
        const j = Math.floor(next() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
      return list;
    },
  };
}

/** A per-floor seed derived from the run seed, so each floor is its own maze. */
export function floorSeed(runSeed, floorIndex) {
  return (Math.imul(runSeed ^ 0x9e3779b9, 2654435761) + floorIndex * 0x85ebca6b) >>> 0;
}
