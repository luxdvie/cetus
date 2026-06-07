/*
 * CETUS — spoilage. Freshness is a 1..0 scalar that decays with in-game time.
 * The hold is a clock you can't stop; the deep takes its cut either way.
 */

import type { FreshnessTier } from "@/lib/types";

/**
 * Freshness thresholds. A catch at or above a threshold sits in that tier.
 * Below `spoiled` it is rot (worthless).
 *   fresh:   f >= 0.66
 *   stale:   0.33 <= f < 0.66
 *   spoiled: 0.10 <= f < 0.33
 *   rot:     f <  0.10
 */
export const SPOIL: { fresh: number; stale: number; spoiled: number } = {
  fresh: 0.66,
  stale: 0.33,
  spoiled: 0.1,
};

/** Map a freshness scalar to its tier. */
export function freshnessTier(f: number): FreshnessTier {
  if (f >= SPOIL.fresh) return "fresh";
  if (f >= SPOIL.stale) return "stale";
  if (f >= SPOIL.spoiled) return "spoiled";
  return "rot";
}

/** Value multiplier by tier: 1.0 / 0.6 / 0.3 / 0. */
export function freshnessValueMult(f: number): number {
  switch (freshnessTier(f)) {
    case "fresh":
      return 1.0;
    case "stale":
      return 0.6;
    case "spoiled":
      return 0.3;
    case "rot":
      return 0;
  }
}

/**
 * Decay freshness over `dtDays` in-game days. `rate` is freshness lost per day
 * (default 0.5 → a fresh catch reaches rot in ~2 days). Clamped to [0, 1].
 */
export function decayFreshness(f: number, dtDays: number, rate = 0.5): number {
  const next = f - dtDays * rate;
  if (next < 0) return 0;
  if (next > 1) return 1;
  return next;
}
