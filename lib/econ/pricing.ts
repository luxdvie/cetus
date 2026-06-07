/*
 * CETUS — pricing. Gold is the run's pulse. A catch is worth base value, scaled
 * by how big this particular fish rolled and how fresh it still is. The merchant
 * pays a premium for the warped ones — the deep's mistakes sell.
 */

import type { Species, CaughtFish } from "@/lib/types";
import { freshnessValueMult } from "./spoilage";

/**
 * Size multiplier from this catch's weight within the species range.
 * Min weight → ~0.8, mid → ~1.0, max weight → 1.25. Clamped.
 */
export function sizeMult(
  weight: number,
  w: { min: number; max: number }
): number {
  const span = w.max - w.min;
  const t = span <= 0 ? 0.5 : (weight - w.min) / span;
  const clamped = t < 0 ? 0 : t > 1 ? 1 : t;
  // 0.8 at min, 1.25 at max.
  return 0.8 + clamped * 0.45;
}

/**
 * Final gold value of a caught fish. Integer.
 *   base × size × freshness × (merchant aberrant bonus).
 * The merchant pays +35% for aberrant catches; nobody else wants them.
 */
export function fishValue(
  species: Species,
  fish: CaughtFish,
  atMerchant = false
): number {
  const size = sizeMult(fish.weight, species.weight);
  const fresh = freshnessValueMult(fish.freshness);
  let v = species.baseValue * size * fresh;
  if (atMerchant && species.aberrant) v *= 1.35;
  return Math.round(v);
}
