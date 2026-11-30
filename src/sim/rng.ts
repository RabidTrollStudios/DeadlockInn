// Seeded mulberry32. Each stream is one integer kept in the world, so the same seed and the
// same history always give the same run.

export function nextRandom(state: number): { state: number; value: number } {
  const s = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return { state: s, value: (t ^ (t >>> 14)) >>> 0 };
}

/** Mixes a seed with a salt so two streams from one seed don't move in step. */
export function streamSeed(seed: number, salt: number): number {
  return nextRandom((seed * 7919 + salt * 104729) | 0).value | 0;
}

/** A whole number in [0, n), drawn from the named stream on `holder`. */
export function roll<K extends string>(holder: Record<K, number>, key: K, n: number): number {
  const r = nextRandom(holder[key]);
  holder[key] = r.state;
  return r.value % n;
}

/** A shuffled copy (Fisher-Yates), drawn from the named stream. */
export function shuffled<T, K extends string>(items: T[], holder: Record<K, number>, key: K): T[] {
  const out = items.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = roll(holder, key, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
