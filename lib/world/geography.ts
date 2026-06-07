/*
 * CETUS — the map. Ports, scattered rock/reef hazards, and fishing nodes, all
 * derived deterministically from the run seed. Deeper regions are denser with
 * rock and stranger schools. Mostly open water; the hazards are the punctuation.
 */

import type {
  Port,
  Hazard,
  FishingNode,
  Region,
  RegionId,
  DepthBand,
} from "@/lib/types";
import { Rng, hashStr } from "@/lib/rng";
import { WORLD, REGIONS } from "./regions";

// ───────────────────────────────────────────────────────── region lookup

/** Which region contains tile (x, y)? Clamps to the nearest region if outside. */
export function regionAt(x: number, y: number): Region {
  const cx = clamp(x, 0, WORLD.w - 1);
  const cy = clamp(y, 0, WORLD.h - 1);
  for (const r of REGIONS) {
    const b = r.bounds;
    if (cx >= b.x && cx < b.x + b.w && cy >= b.y && cy < b.y + b.h) return r;
  }
  // Fallback: nearest region center (should not trigger given full tiling).
  let best = REGIONS[0];
  let bestD = Infinity;
  for (const r of REGIONS) {
    const ccx = r.bounds.x + r.bounds.w / 2;
    const ccy = r.bounds.y + r.bounds.h / 2;
    const d = (ccx - cx) ** 2 + (ccy - cy) ** 2;
    if (d < bestD) {
      bestD = d;
      best = r;
    }
  }
  return best;
}

/** Look up a region definition by id. */
export function regionById(id: RegionId): Region {
  const r = REGIONS.find((x) => x.id === id);
  if (!r) throw new Error(`unknown region: ${id}`);
  return r;
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

// ───────────────────────────────────────────────────────── ports

/**
 * Ports. One home dock in the marrow (Greymoor), plus deeper outposts so the
 * player can sell without the full run home. Positions in tiles. Deterministic.
 */
export const PORTS: Port[] = [
  {
    id: "greymoor",
    name: "Greymoor",
    region: "marrow",
    pos: { x: 22, y: 30 },
    flavor: "Greymoor. The last warm window before the water takes over.",
  },
  {
    id: "windward-stand",
    name: "Windward Stand",
    region: "gale",
    pos: { x: 200, y: 24 },
    flavor: "Windward Stand. Lashed to the cliff, and barely.",
  },
  {
    id: "the-becalmed",
    name: "The Becalmed",
    region: "stillness",
    pos: { x: 40, y: 150 },
    flavor: "The Becalmed. A dock for boats that stopped meaning to leave.",
  },
  {
    id: "gullet",
    name: "Gullet",
    region: "maw",
    pos: { x: 196, y: 168 },
    flavor: "Gullet. The lamps here face outward. No one says why.",
  },
];

// ───────────────────────────────────────────────────────── hazards

/** Rock/reef density (count) per region, by tier. Deeper = denser. */
const HAZARD_COUNT_BY_TIER = [18, 26, 34, 44];

/**
 * Scatter real rocks/reefs across each region, denser in deeper water. Phantom
 * hazards (panic-only) are NOT generated here — the store conjures those live.
 */
export function generateHazards(runSeed: number): Hazard[] {
  const out: Hazard[] = [];
  for (const region of REGIONS) {
    const rng = new Rng(hashStr(`${runSeed}:hazards:${region.id}`));
    const count = HAZARD_COUNT_BY_TIER[region.tier];
    const b = region.bounds;
    for (let i = 0; i < count; i++) {
      // Keep a margin off the seams so rocks don't wall off region borders.
      const margin = 4;
      const x = rng.range(b.x + margin, b.x + b.w - margin);
      const y = rng.range(b.y + margin, b.y + b.h - margin);
      const radius = rng.range(1.2, 3.4 + region.tier * 0.4);
      out.push({ pos: { x, y }, radius, phantom: false });
    }
  }
  return out;
}

// ───────────────────────────────────────────────────────── fishing nodes

/** Depth band for a node, weighted by region tier (mirrors species depth). */
function nodeDepth(rng: Rng, tier: number): DepthBand {
  const tables: { item: DepthBand; weight: number }[][] = [
    [
      { item: "surface", weight: 55 },
      { item: "shallow", weight: 38 },
      { item: "deep", weight: 7 },
      { item: "abyssal", weight: 0 },
    ],
    [
      { item: "surface", weight: 28 },
      { item: "shallow", weight: 46 },
      { item: "deep", weight: 24 },
      { item: "abyssal", weight: 2 },
    ],
    [
      { item: "surface", weight: 10 },
      { item: "shallow", weight: 30 },
      { item: "deep", weight: 44 },
      { item: "abyssal", weight: 16 },
    ],
    [
      { item: "surface", weight: 3 },
      { item: "shallow", weight: 14 },
      { item: "deep", weight: 38 },
      { item: "abyssal", weight: 45 },
    ],
  ];
  return rng.weighted(tables[tier]);
}

/**
 * Build the nth fresh fishing node, deterministically. Used both for the
 * initial spread and for respawns: the store keeps a running counter and asks
 * for `spawnNode(seed, n)` to replace a spent school.
 *
 * The region is chosen so nodes spread across all four waters as n grows; the
 * position is scattered within that region away from the seams.
 */
export function spawnNode(runSeed: number, n: number): FishingNode {
  const rng = new Rng(hashStr(`${runSeed}:node:${n}`));
  // Round-robin-ish region assignment biased to keep home water populated.
  const region = REGIONS[n % REGIONS.length];
  const b = region.bounds;
  const margin = 6;
  const x = rng.range(b.x + margin, b.x + b.w - margin);
  const y = rng.range(b.y + margin, b.y + b.h - margin);
  const depth = nodeDepth(rng, region.tier);
  const stock = rng.int(3, 7);
  // Nocturnal nodes hold the night-favored schools; commoner in deep water.
  const nocturnal = rng.chance(0.2 + region.tier * 0.12);
  return {
    id: `node-${n}`,
    pos: { x, y },
    region: region.id,
    depth,
    stock,
    nocturnal,
  };
}

/**
 * Initial fishing nodes spread across the map. Default ~40 nodes; the store may
 * request more or fewer. Deterministic from the run seed.
 */
export function generateNodes(runSeed: number, count = 40): FishingNode[] {
  const out: FishingNode[] = [];
  for (let n = 0; n < count; n++) {
    out.push(spawnNode(runSeed, n));
  }
  return out;
}
