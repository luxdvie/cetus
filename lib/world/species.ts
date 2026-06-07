/*
 * CETUS — the roster. Every species is generated deterministically from the run
 * seed: same seed, same bestiary, every reload. Deeper regions skew rarer,
 * deeper, darker, and stranger. Names + flavor are seeded so they read written,
 * not templated; we dedupe names within a run.
 *
 * Per-species id is stable: `${region}-${i}`. Its seed is
 * hashStr(`${runSeed}:${id}`) so appearance (lib/fish) ties to the run.
 */

import type {
  Species,
  RegionId,
  Rarity,
  DepthBand,
  Shape,
} from "@/lib/types";
import { Rng, hashStr } from "@/lib/rng";
import { SHAPES, shapesByFootprint } from "@/lib/econ";
import { REGIONS } from "./regions";
import { makeName } from "./names";
import { makeFlavor } from "./flavor";

// ───────────────────────────────────────────────────────── tuning tables

/** Rarity weight by region tier. Deeper water → more rares, the odd trophy. */
const RARITY_WEIGHTS: { item: Rarity; weight: number }[][] = [
  // tier 0 — marrow
  [
    { item: "common", weight: 62 },
    { item: "uncommon", weight: 28 },
    { item: "rare", weight: 9 },
    { item: "trophy", weight: 1 },
  ],
  // tier 1 — gale
  [
    { item: "common", weight: 48 },
    { item: "uncommon", weight: 33 },
    { item: "rare", weight: 16 },
    { item: "trophy", weight: 3 },
  ],
  // tier 2 — stillness
  [
    { item: "common", weight: 34 },
    { item: "uncommon", weight: 34 },
    { item: "rare", weight: 26 },
    { item: "trophy", weight: 6 },
  ],
  // tier 3 — maw
  [
    { item: "common", weight: 22 },
    { item: "uncommon", weight: 30 },
    { item: "rare", weight: 36 },
    { item: "trophy", weight: 12 },
  ],
];

/** Depth-band weights by region tier. Deeper regions skew toward lower bands. */
const DEPTH_WEIGHTS: { item: DepthBand; weight: number }[][] = [
  // marrow — mostly surface/shallow
  [
    { item: "surface", weight: 55 },
    { item: "shallow", weight: 38 },
    { item: "deep", weight: 7 },
    { item: "abyssal", weight: 0 },
  ],
  // gale
  [
    { item: "surface", weight: 28 },
    { item: "shallow", weight: 46 },
    { item: "deep", weight: 24 },
    { item: "abyssal", weight: 2 },
  ],
  // stillness
  [
    { item: "surface", weight: 10 },
    { item: "shallow", weight: 30 },
    { item: "deep", weight: 44 },
    { item: "abyssal", weight: 16 },
  ],
  // maw
  [
    { item: "surface", weight: 3 },
    { item: "shallow", weight: 14 },
    { item: "deep", weight: 38 },
    { item: "abyssal", weight: 45 },
  ],
];

/** Base value coefficient per rarity (before shape + tier + aberrant scaling). */
const RARITY_VALUE: Record<Rarity, number> = {
  common: 8,
  uncommon: 16,
  rare: 34,
  trophy: 90,
  aberrant: 30, // baseline; the real premium is multiplicative below
};

/** Weight (kg) range hint per depth band — deeper things run heavier/stranger. */
const DEPTH_WEIGHT_KG: Record<DepthBand, { min: number; max: number }> = {
  surface: { min: 0.2, max: 2.5 },
  shallow: { min: 0.5, max: 6 },
  deep: { min: 1.5, max: 18 },
  abyssal: { min: 4, max: 60 },
};

// ───────────────────────────────────────────────────────── shape selection

/** Shape footprint window appropriate to a rarity / aberrant flag. */
function pickShape(rng: Rng, rarity: Rarity, aberrant: boolean): Shape {
  if (aberrant) {
    // Awkward L/S/T/cross/pentomino shapes — the hold-packing tax.
    const awkward = ["tri-l", "l4", "j4", "s4", "z4", "t4", "plus4", "u5", "w5", "y5"];
    return SHAPES[rng.pick(awkward)];
  }
  let min: number;
  let max: number;
  switch (rarity) {
    case "common":
      min = 1;
      max = 2;
      break;
    case "uncommon":
      min = 2;
      max = 3;
      break;
    case "rare":
      min = 3;
      max = 4;
      break;
    case "trophy":
      min = 4;
      max = 5;
      break;
    default:
      min = 2;
      max = 3;
  }
  const names = shapesByFootprint(min, max);
  return SHAPES[rng.pick(names)];
}

// ───────────────────────────────────────────────────────── value model

/**
 * Base value: rarity coefficient × footprint scaling × region-tier scaling,
 * with an aberrant premium. Tuned so dense commons still reward price-per-slot
 * sometimes (the DREDGE tension): bigger pays more total but not always per-cell.
 */
function computeBaseValue(
  rarity: Rarity,
  footprint: number,
  tier: number,
  aberrant: boolean,
  rng: Rng
): number {
  const tierMult = 1 + tier * 0.4; // 1.0 / 1.4 / 1.8 / 2.2
  // Sub-linear footprint scaling: 1 cell ~1.0, 4 cells ~2.1, 5 cells ~2.4.
  const footMult = 0.7 + Math.pow(footprint, 0.7) * 0.45;
  const jitter = rng.range(0.85, 1.15);
  let v = RARITY_VALUE[rarity] * footMult * tierMult * jitter;
  if (aberrant) v *= 1.6;
  return Math.max(1, Math.round(v));
}

// ───────────────────────────────────────────────────────── generation

/** Generate every species across all regions, flat. Deterministic from seed. */
export function generateSpecies(runSeed: number): Species[] {
  const all: Species[] = [];
  const usedNames = new Set<string>();

  for (const region of REGIONS) {
    const tier = region.tier;
    for (let i = 0; i < region.speciesCount; i++) {
      const id = `${region.id}-${i}`;
      const seed = hashStr(`${runSeed}:${id}`);
      const rng = new Rng(seed);

      // Rarity.
      let rarity: Rarity = rng.weighted(RARITY_WEIGHTS[tier]);

      // Aberrant flag: ~10–18% overall, skewed up in deeper regions. Aberrants
      // adopt the "aberrant" rarity tag per the Rarity union.
      const aberrantChance = 0.08 + tier * 0.035; // 0.08 → 0.185
      const aberrant = rng.chance(aberrantChance);
      if (aberrant) rarity = "aberrant";

      // Depth band.
      const depth: DepthBand = rng.weighted(DEPTH_WEIGHTS[tier]);

      // Nocturnal: rares/aberrants skew nocturnal; ~30–40% overall.
      const isRareish =
        rarity === "rare" || rarity === "trophy" || aberrant;
      const nocturnal = rng.chance(isRareish ? 0.7 : 0.22);

      // Shape.
      const shape = pickShape(rng, rarity, aberrant);
      const footprint = shape.length;

      // Name — weirder for deeper/rarer; dedupe within the run.
      const weird = Math.min(0.9, 0.2 + tier * 0.18 + (isRareish ? 0.25 : 0));
      const allowMythic = rarity === "trophy" || aberrant;
      let name = makeName(rng, weird, allowMythic);
      let guard = 0;
      while (usedNames.has(name) && guard < 24) {
        name = makeName(rng, weird, allowMythic);
        guard++;
      }
      if (usedNames.has(name)) name = `${name} ${["Greater", "Lesser", "Pale", "Black"][guard % 4]}`;
      usedNames.add(name);

      // Weight range from depth, nudged by rarity/size.
      const wk = DEPTH_WEIGHT_KG[depth];
      const sizeNudge = 1 + (footprint - 1) * 0.12;
      const weight = {
        min: Math.round(wk.min * 10) / 10,
        max: Math.round(wk.max * sizeNudge * 10) / 10,
      };

      const baseValue = computeBaseValue(rarity, footprint, tier, aberrant, rng);
      const flavor = makeFlavor(rng, aberrant);

      all.push({
        id,
        seed,
        name,
        region: region.id,
        rarity,
        depth,
        nocturnal,
        shape,
        baseValue,
        weight,
        flavor,
        aberrant,
      });
    }
  }

  return all;
}

// ───────────────────────────────────────────────────────── queries

/** All species native to a region. */
export function speciesByRegion(all: Species[], region: RegionId): Species[] {
  return all.filter((s) => s.region === region);
}

/** Index species by id for O(1) lookup. */
export function speciesIndex(all: Species[]): Map<string, Species> {
  const m = new Map<string, Species>();
  for (const s of all) m.set(s.id, s);
  return m;
}

// ───────────────────────────────────────────────────────── bite selection

/** Depth band → rod tier gate (surface=0 … abyssal=3). */
const DEPTH_ROD_TIER: Record<DepthBand, number> = {
  surface: 0,
  shallow: 1,
  deep: 2,
  abyssal: 3,
};

/** Export the depth→tier gate for the store/econ to reuse. */
export function depthRodTier(depth: DepthBand): number {
  return DEPTH_ROD_TIER[depth];
}

/**
 * Choose which species bites given context. Filters the regional roster by the
 * fishing depth band and time of day, weights by rarity (commons bite far more
 * often), then rolls. Returns null if nothing in this region matches.
 */
export function pickBite(
  all: Species[],
  region: RegionId,
  depth: DepthBand,
  isNight: boolean,
  rng: Rng
): Species | null {
  const pool = all.filter((s) => s.region === region && s.depth === depth);
  if (pool.length === 0) return null;

  // Day filters out strictly nocturnal fish. Night allows everything, and
  // nocturnal fish bite harder at night — the lure of the dark.
  const candidates: { item: Species; weight: number }[] = [];
  for (const s of pool) {
    if (s.nocturnal && !isNight) continue;
    let w = biteWeight(s.rarity);
    if (s.nocturnal && isNight) w *= 2.0;
    if (s.aberrant && isNight) w *= 1.5;
    candidates.push({ item: s, weight: w });
  }
  if (candidates.length === 0) return null;
  return rng.weighted(candidates);
}

/** Inverse-rarity bite frequency: commons bite often, trophies rarely. */
function biteWeight(rarity: Rarity): number {
  switch (rarity) {
    case "common":
      return 100;
    case "uncommon":
      return 45;
    case "rare":
      return 14;
    case "aberrant":
      return 8;
    case "trophy":
      return 3;
  }
}
