/*
 * Deterministic RNG. CETUS hashes, it does not randomize at render time.
 * Same seed -> same creature, same layout, every reload. (see AGENTS.md)
 *
 * xfnv1a: string -> 32-bit seed.  mulberry32: seed -> stream of [0,1).
 */

/** Hash an arbitrary string into a 32-bit unsigned seed. */
export function hashStr(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  // final avalanche
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Raw mulberry32 generator: returns a function yielding floats in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small, ergonomic seeded RNG. Construct from a number or a string. */
export class Rng {
  private gen: () => number;

  constructor(seed: number | string) {
    const s = typeof seed === "string" ? hashStr(seed) : seed >>> 0;
    this.gen = mulberry32(s || 1);
  }

  /** Float in [0, 1). */
  next(): number {
    return this.gen();
  }

  /** Float in [min, max). */
  range(min: number, max: number): number {
    return min + this.gen() * (max - min);
  }

  /** Integer in [min, max] inclusive. */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** True with probability p (default 0.5). */
  chance(p = 0.5): boolean {
    return this.gen() < p;
  }

  /** Pick one element. */
  pick<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.gen() * arr.length)];
  }

  /** Weighted pick. weights need not sum to 1. */
  weighted<T>(items: readonly { item: T; weight: number }[]): T {
    const total = items.reduce((s, i) => s + i.weight, 0);
    let r = this.gen() * total;
    for (const it of items) {
      r -= it.weight;
      if (r <= 0) return it.item;
    }
    return items[items.length - 1].item;
  }

  /** Approx standard normal via sum-of-uniforms (mean 0, ~sd 1). */
  gauss(): number {
    return (this.gen() + this.gen() + this.gen() + this.gen() - 2) * 1.4142;
  }

  /** Sign: -1 or 1. */
  sign(): 1 | -1 {
    return this.gen() < 0.5 ? -1 : 1;
  }
}

/** Convenience: seeded RNG from a string. */
export function rngFrom(seed: number | string): Rng {
  return new Rng(seed);
}
