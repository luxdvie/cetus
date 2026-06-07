/*
 * CETUS — fish generator public surface. SHOWPIECE entry point.
 *
 * createFishSprite(seed, opts) -> a fresh, LOW-RES pixel-art canvas (native
 * sprite pixels, NOT upscaled — the DOM consumer scales it with
 * `image-rendering: pixelated`). fishTraits(seed) -> cheap derived labels
 * without rasterizing.
 *
 * Pipeline: seed -> buildGenome (genome.ts) -> rasterize (draw.ts) -> canvas.
 * Same seed + same opts -> byte-identical canvas, cached in an LRU Map.
 *
 * All randomness flows through lib/rng. Zero stock assets — every pixel is math.
 */

import type { FishSpriteOpts } from "@/lib/types";
import { buildGenome, type Family, type Genome } from "@/lib/fish/genome";
import { rasterize } from "@/lib/fish/draw";

export type { Family } from "@/lib/fish/genome";

// ───────────────────────────────────────────────────────── public traits

export interface FishTraits {
  family: string;
  longAxis: number; // relative body length 0..1
  finCount: number;
  glows: boolean;
  palette: string[];
}

export function fishTraits(seed: number, aberrant = false): FishTraits {
  const g = buildGenome(seed, aberrant);
  return deriveTraits(g);
}

function deriveTraits(g: Genome): FishTraits {
  const finCount =
    g.dorsal.length +
    (g.pectoral ? 1 : 0) +
    (g.ventral ? 1 : 0) +
    g.mutations.tendrils;
  // longAxis: map family aspect onto 0..1 (eel/gar ~1, lumpfish ~0)
  const longAxis = longAxisFor(g.family);
  return {
    family: g.family,
    longAxis,
    finCount,
    glows: g.glows,
    palette: [
      g.palette.dark,
      g.palette.mid,
      g.palette.light,
      g.palette.accent,
      g.palette.lumen,
    ],
  };
}

function longAxisFor(f: Family): number {
  switch (f) {
    case "eel":
      return 1.0;
    case "gar":
      return 0.92;
    case "lantern":
      return 0.55;
    case "cod":
      return 0.5;
    case "angler":
      return 0.42;
    case "ray":
      return 0.35;
    case "lumpfish":
      return 0.18;
  }
}

// ───────────────────────────────────────────────────────── sprite + cache

const CACHE_LIMIT = 256;
const cache = new Map<string, HTMLCanvasElement>();

function cacheKey(seed: number, opts: Required<NormalizedOpts>): string {
  const tint = opts.tint ? `${opts.tint.base}/${opts.tint.accent}` : "_";
  return `${seed}:${opts.size}:${opts.facing}:${opts.aberrant ? 1 : 0}:${tint}`;
}

interface NormalizedOpts {
  size: number;
  facing: 1 | -1;
  aberrant: boolean;
  tint?: { base: string; accent: string };
}

function normalize(opts?: FishSpriteOpts): Required<NormalizedOpts> {
  return {
    size: Math.max(8, Math.round(opts?.size ?? 64)),
    facing: opts?.facing === -1 ? -1 : 1,
    aberrant: opts?.aberrant ?? false,
    tint: opts?.tint,
  } as Required<NormalizedOpts>;
}

/**
 * Render a creature to a fresh pixel-art canvas at native low-res dimensions.
 * Cached by (seed, size, facing, aberrant, tint). Browser-only (lazily creates
 * a canvas); throws a clear error if called with no document available.
 */
export function createFishSprite(
  seed: number,
  opts?: FishSpriteOpts,
): HTMLCanvasElement {
  const o = normalize(opts);
  const key = cacheKey(seed, o);
  const hit = cache.get(key);
  if (hit) {
    // LRU touch
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }

  if (typeof document === "undefined") {
    throw new Error(
      "createFishSprite is client-only (no document). Call it in the browser.",
    );
  }

  const genome = buildGenome(seed, o.aberrant, o.tint);
  const { width, height, rgba } = rasterize(genome, o.size);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("2D canvas context unavailable.");
  ctx.imageSmoothingEnabled = false;

  const img = ctx.createImageData(width, height);
  img.data.set(rgba);

  if (o.facing === -1) {
    // mirror: paint into a temp, then draw flipped
    const tmp = document.createElement("canvas");
    tmp.width = width;
    tmp.height = height;
    const tctx = tmp.getContext("2d");
    if (!tctx) throw new Error("2D canvas context unavailable.");
    tctx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(tmp, 0, 0);
  } else {
    ctx.putImageData(img, 0, 0);
  }

  if (cache.size >= CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, canvas);
  return canvas;
}

/** Clear the sprite cache (e.g. on palette/theme change). */
export function clearFishCache(): void {
  cache.clear();
}
