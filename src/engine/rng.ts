export interface Rng {
  next(): number;
  int(min: number, max: number): number;
  pick<T>(items: readonly T[]): T;
  weightedPick<T>(items: readonly T[], getWeight: (item: T) => number): T;
}

/**
 * Deterministic mulberry32 PRNG. Pure, no Math.random().
 */
export function createRng(seed: number): Rng {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const int = (min: number, max: number): number => {
    if (max <= min) return min;
    return min + Math.floor(next() * (max - min + 1));
  };

  const pick = <T>(items: readonly T[]): T => {
    if (items.length === 0) {
      throw new Error('Cannot pick from empty array');
    }
    return items[Math.floor(next() * items.length)];
  };

  const weightedPick = <T>(
    items: readonly T[],
    getWeight: (item: T) => number,
  ): T => {
    if (items.length === 0) {
      throw new Error('Cannot weightedPick from empty array');
    }
    const weights = items.map((item) => Math.max(0, getWeight(item)));
    const total = weights.reduce((sum, w) => sum + w, 0);
    if (total <= 0) {
      return items[0];
    }
    let roll = next() * total;
    for (let i = 0; i < items.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) {
        return items[i];
      }
    }
    return items[items.length - 1];
  };

  return { next, int, pick, weightedPick };
}

export function deriveSeed(baseSeed: number, salt: number): number {
  let h = (baseSeed ^ Math.imul(salt, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  return (h ^ (h >>> 16)) >>> 0;
}
