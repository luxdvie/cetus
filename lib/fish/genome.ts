/*
 * CETUS — fish genome. seed -> typed knobs. Pure. No canvas, no DOM.
 *
 * The pipeline: a seed hashes into an `Rng` stream, which first elects a
 * FAMILY ARCHETYPE (eel, cod, ray, gar, lumpfish, angler, lantern). The family
 * sets *biases* — base proportions, likely tail/fin/pattern — then the stream
 * perturbs WITHIN those bounds so two cods are siblings, not clones. Nothing
 * about appearance lives outside this Genome; draw.ts is a dumb renderer of it.
 *
 * Body shape is not a bitmap — it's two profile curves (top + bottom), each a
 * stack of control nodes the renderer samples per-column to scanline-fill a
 * solid silhouette. That's where silhouette variety comes from: a needle gar
 * and a round lumpfish are the SAME code with different control envelopes.
 *
 * `aberrant` is not a separate path. It's a set of mutation flags layered onto
 * the same genome, so an aberration of seed N clearly descends from N.
 */

import { Rng } from "@/lib/rng";
import type { PaletteRamp } from "@/lib/fish/palette";
import { resolvePalette } from "@/lib/fish/palette";

// ───────────────────────────────────────────────────────── enums

export type Family =
  | "eel" // long, thin, ribbon
  | "cod" // honest oval workhorse fish
  | "ray" // wide flat diamond
  | "gar" // needle, beaked
  | "lumpfish" // fat round ball
  | "angler" // bulbous head, thin tail, lure
  | "lantern"; // deep-sea, big eye, dot-runs of light

export const FAMILIES: readonly Family[] = [
  "eel",
  "cod",
  "ray",
  "gar",
  "lumpfish",
  "angler",
  "lantern",
];

export type TailKind = "forked" | "rounded" | "lunate" | "pointed" | "fan";

export type Pattern =
  | "none"
  | "stripes"
  | "spots"
  | "mottled"
  | "countershaded"
  | "biolume"; // runs of bright dots along the flank

// ───────────────────────────────────────────────────────── shape model

/**
 * One control node on a body profile. `t` is normalized position along the
 * long axis (0 = snout, 1 = tail base); `r` is half-height offset from the
 * midline at that point (0..1, scaled by body height later). Top profile uses
 * these above the midline, bottom below — they need not be symmetric.
 */
export interface ProfileNode {
  t: number;
  r: number;
}

export interface Fin {
  /** Where along the body the fin attaches (0..1). */
  at: number;
  /** Fin reach as a fraction of body half-height. */
  height: number;
  /** Run length along the body axis (0..1). */
  span: number;
  /** Jagged spikes vs smooth sail. */
  spiky: boolean;
}

export interface Eye {
  /** Position along axis 0..1. */
  at: number;
  /** Vertical offset from midline, -1..1 (negative = up/dorsal). */
  rise: number;
  /** Radius in pixels at size 64; scaled with sprite. */
  radius: number;
  /** Bioluminescent eye (gets a lumen halo). */
  glows: boolean;
}

export interface Lure {
  /** Stalk length as fraction of body length. */
  length: number;
  /** Curl of the stalk: -1..1. */
  curl: number;
  /** Tip glows (anglers always do). */
  glows: boolean;
}

export interface Mutations {
  extraEyes: number; // 0..2 misplaced eyes
  teeth: boolean; // exposed jagged maw
  tendrils: number; // 0..3 trailing tendrils off the belly/tail
  warp: number; // 0..1 asymmetric body bend
  infection: number; // 0..1 creeping lumen blotch density
  bones: boolean; // bonelike dorsal protrusions
}

export interface Genome {
  seed: number;
  family: Family;
  aberrant: boolean;

  /** Pixel length along the long axis (logical). */
  length: number;
  /** Max body height in pixels (silhouette aspect). */
  height: number;

  /** Profile curves, snout->tail. */
  topProfile: ProfileNode[];
  bottomProfile: ProfileNode[];

  tail: TailKind;
  /** Tail reach beyond body in px, and vertical spread. */
  tailLength: number;
  tailSpread: number;

  dorsal: Fin[];
  pectoral: Fin | null;
  ventral: Fin | null;
  /** Whisker/barbel count under the chin. */
  barbels: number;

  eye: Eye;
  lure: Lure | null;

  pattern: Pattern;
  /** Pattern density / scale knob, 0..1. */
  patternAmt: number;

  glows: boolean;
  palette: PaletteRamp;

  mutations: Mutations;
}

// ───────────────────────────────────────────────────────── family biases

interface FamilyBias {
  /** length/height ratio target (long axis : tall axis). */
  aspect: [number, number];
  /** body fatness 0..1 (how plump the mid-section bulges). */
  fat: [number, number];
  /** where the body's widest point sits along the axis (0..1). */
  belly: [number, number];
  tails: readonly { item: TailKind; weight: number }[];
  patterns: readonly { item: Pattern; weight: number }[];
  /** base eye radius scale. */
  eye: [number, number];
  glowChance: number;
  lureChance: number;
  /** dorsal fin count range. */
  dorsals: [number, number];
}

const BIAS: Record<Family, FamilyBias> = {
  eel: {
    aspect: [4.6, 6.4],
    fat: [0.12, 0.26],
    belly: [0.32, 0.5],
    tails: [
      { item: "pointed", weight: 5 },
      { item: "rounded", weight: 2 },
      { item: "lunate", weight: 1 },
    ],
    patterns: [
      { item: "stripes", weight: 3 },
      { item: "mottled", weight: 3 },
      { item: "countershaded", weight: 2 },
      { item: "biolume", weight: 1 },
    ],
    eye: [0.5, 0.8],
    glowChance: 0.3,
    lureChance: 0.0,
    dorsals: [1, 1],
  },
  cod: {
    aspect: [2.0, 2.8],
    fat: [0.42, 0.62],
    belly: [0.4, 0.55],
    tails: [
      { item: "forked", weight: 3 },
      { item: "fan", weight: 3 },
      { item: "rounded", weight: 2 },
    ],
    patterns: [
      { item: "spots", weight: 3 },
      { item: "mottled", weight: 3 },
      { item: "countershaded", weight: 3 },
      { item: "none", weight: 1 },
    ],
    eye: [0.7, 1.0],
    glowChance: 0.12,
    lureChance: 0.0,
    dorsals: [1, 2],
  },
  ray: {
    aspect: [1.5, 2.1],
    fat: [0.78, 1.0],
    belly: [0.42, 0.55],
    tails: [
      { item: "pointed", weight: 6 },
      { item: "lunate", weight: 1 },
    ],
    patterns: [
      { item: "spots", weight: 3 },
      { item: "mottled", weight: 4 },
      { item: "countershaded", weight: 2 },
      { item: "none", weight: 1 },
    ],
    eye: [0.5, 0.8],
    glowChance: 0.18,
    lureChance: 0.0,
    dorsals: [0, 0],
  },
  gar: {
    aspect: [4.0, 5.6],
    fat: [0.16, 0.3],
    belly: [0.5, 0.68],
    tails: [
      { item: "forked", weight: 3 },
      { item: "pointed", weight: 3 },
      { item: "lunate", weight: 2 },
    ],
    patterns: [
      { item: "stripes", weight: 3 },
      { item: "spots", weight: 2 },
      { item: "countershaded", weight: 3 },
    ],
    eye: [0.5, 0.75],
    glowChance: 0.1,
    lureChance: 0.0,
    dorsals: [1, 1],
  },
  lumpfish: {
    aspect: [1.15, 1.5],
    fat: [0.85, 1.0],
    belly: [0.44, 0.56],
    tails: [
      { item: "rounded", weight: 5 },
      { item: "fan", weight: 2 },
    ],
    patterns: [
      { item: "spots", weight: 4 },
      { item: "mottled", weight: 3 },
      { item: "none", weight: 2 },
      { item: "biolume", weight: 1 },
    ],
    eye: [0.8, 1.15],
    glowChance: 0.2,
    lureChance: 0.0,
    dorsals: [1, 2],
  },
  angler: {
    aspect: [1.7, 2.4],
    fat: [0.7, 0.95],
    belly: [0.28, 0.4], // weight forward — bulbous head
    tails: [
      { item: "rounded", weight: 3 },
      { item: "fan", weight: 2 },
      { item: "pointed", weight: 2 },
    ],
    patterns: [
      { item: "mottled", weight: 4 },
      { item: "none", weight: 2 },
      { item: "biolume", weight: 2 },
    ],
    eye: [0.8, 1.1],
    glowChance: 0.85,
    lureChance: 1.0,
    dorsals: [1, 1],
  },
  lantern: {
    aspect: [2.2, 3.0],
    fat: [0.5, 0.72],
    belly: [0.36, 0.5],
    tails: [
      { item: "forked", weight: 3 },
      { item: "lunate", weight: 3 },
      { item: "pointed", weight: 2 },
    ],
    patterns: [
      { item: "biolume", weight: 6 },
      { item: "spots", weight: 2 },
      { item: "countershaded", weight: 1 },
    ],
    eye: [1.0, 1.5], // big unsettling eye
    glowChance: 1.0,
    lureChance: 0.15,
    dorsals: [1, 1],
  },
};

// ───────────────────────────────────────────────────────── profile builders

/**
 * Build a profile curve as a node stack. `peak` is half-height at the widest
 * point, `belly` where that peak sits, `snout`/`tail` are the end radii.
 * `jitter` perturbs intermediate nodes so no two bodies share an outline.
 */
function buildProfile(
  rng: Rng,
  peak: number,
  belly: number,
  snout: number,
  tailEnd: number,
  jitter: number,
): ProfileNode[] {
  const nodes: ProfileNode[] = [];
  const steps = 7;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    // Skewed bell: rises to `peak` at `belly`, falls to snout/tail ends.
    const side = t < belly ? t / belly : (1 - t) / (1 - belly);
    // ease so the bulge is rounded, not triangular
    const eased = Math.sin(Math.min(1, side) * (Math.PI / 2));
    const end = t < belly ? snout : tailEnd;
    let r = end + (peak - end) * eased;
    r += rng.range(-jitter, jitter);
    nodes.push({ t, r: Math.max(0.02, r) });
  }
  return nodes;
}

// ───────────────────────────────────────────────────────── main

export function buildGenome(
  seed: number,
  aberrant = false,
  tint?: { base: string; accent: string },
): Genome {
  // Aberrant shares the base stream then diverges — sibling, not stranger.
  const rng = new Rng(seed ^ (aberrant ? 0x9e3779b9 : 0));
  const family = rng.weighted(
    FAMILIES.map((f) => ({ item: f, weight: familyWeight(f) })),
  );
  const b = BIAS[family];

  const aspect = rng.range(b.aspect[0], b.aspect[1]);
  const fat = rng.range(b.fat[0], b.fat[1]);
  const belly = rng.range(b.belly[0], b.belly[1]);

  // Logical pixel envelope. Long axis normalized to `length`; the body-height
  // envelope is length/aspect (full-body L:H), then `fat` fills within it.
  // The round families (ray/lumpfish) carry fat~1 so they actually reach it;
  // the thin families carry a large aspect so the envelope is already short.
  const length = 64;
  const height = Math.max(8, Math.round(length / aspect));

  // half-height fractions for profile peaks
  const topPeak = fat;
  const botPeak = fat * rng.range(0.82, 1.05);
  const snout = family === "gar" ? 0.04 : rng.range(0.06, 0.16);
  const tailEnd = rng.range(0.05, 0.14);
  const jitter = 0.05;

  const topProfile = buildProfile(rng, topPeak, belly, snout, tailEnd, jitter);
  const bottomProfile = buildProfile(
    rng,
    botPeak,
    belly + rng.range(-0.04, 0.04),
    snout * rng.range(0.7, 1.1),
    tailEnd,
    jitter,
  );

  const tail = rng.weighted(b.tails);
  const tailLength = Math.round(
    length * rng.range(family === "eel" ? 0.06 : 0.12, 0.22),
  );
  const tailSpread = rng.range(0.5, 1.3);

  // dorsal fin(s)
  const dorsalCount = rng.int(b.dorsals[0], b.dorsals[1]);
  const dorsal: Fin[] = [];
  for (let i = 0; i < dorsalCount; i++) {
    const slot = dorsalCount === 1 ? rng.range(0.3, 0.6) : 0.32 + i * 0.28;
    dorsal.push({
      at: slot,
      height: rng.range(0.4, family === "eel" ? 0.7 : 1.1),
      span: rng.range(0.12, family === "eel" ? 0.5 : 0.3),
      spiky: rng.chance(0.5),
    });
  }

  const pectoral: Fin | null =
    family === "ray"
      ? null // ray's "wings" are its body
      : rng.chance(0.85)
        ? {
            at: belly * rng.range(0.7, 1.0),
            height: rng.range(0.5, 1.2),
            span: rng.range(0.08, 0.18),
            spiky: family === "gar" || rng.chance(0.3),
          }
        : null;

  const ventral: Fin | null = rng.chance(family === "lumpfish" ? 0.8 : 0.45)
    ? {
        at: rng.range(0.55, 0.8),
        height: rng.range(0.3, 0.7),
        span: rng.range(0.08, 0.18),
        spiky: rng.chance(0.25),
      }
    : null;

  const barbels =
    family === "cod" || family === "angler"
      ? rng.int(0, 2)
      : rng.chance(0.15)
        ? 1
        : 0;

  // eye
  const eyeAt =
    family === "angler" || family === "lantern"
      ? rng.range(0.16, 0.26)
      : rng.range(0.1, 0.22);
  const eye: Eye = {
    at: eyeAt,
    rise: rng.range(-0.5, -0.05),
    radius: rng.range(b.eye[0], b.eye[1]),
    glows: false, // set after glow resolves
  };

  const lure: Lure | null =
    rng.chance(b.lureChance) || (family === "angler" && true)
      ? {
          length: rng.range(0.3, 0.6),
          curl: rng.range(-0.6, 0.6),
          glows: true,
        }
      : null;

  const pattern = rng.weighted(b.patterns);
  const patternAmt = rng.range(0.35, 0.9);

  const glows =
    pattern === "biolume" ||
    lure !== null ||
    rng.chance(b.glowChance) ||
    aberrant;
  eye.glows = glows && (family === "lantern" || rng.chance(0.4));

  const palette = resolvePalette(rng, { glows, aberrant, tint });

  // ── mutations (aberrant only; non-aberrant gets the null set)
  const mutations: Mutations = aberrant
    ? {
        extraEyes: rng.weighted([
          { item: 0, weight: 1 },
          { item: 1, weight: 3 },
          { item: 2, weight: 2 },
        ]),
        teeth: rng.chance(0.6),
        tendrils: rng.int(0, 3),
        warp: rng.chance(0.6) ? rng.range(0.15, 0.55) : 0,
        infection: rng.chance(0.7) ? rng.range(0.25, 0.8) : 0,
        bones: rng.chance(0.45),
      }
    : {
        extraEyes: 0,
        teeth: false,
        tendrils: 0,
        warp: 0,
        infection: 0,
        bones: false,
      };

  return {
    seed,
    family,
    aberrant,
    length,
    height,
    topProfile,
    bottomProfile,
    tail,
    tailLength,
    tailSpread,
    dorsal,
    pectoral,
    ventral,
    barbels,
    eye,
    lure,
    pattern,
    patternAmt,
    glows,
    palette,
    mutations,
  };
}

/** Family rarity weights — keep cods common, lanterns/anglers rarer. */
function familyWeight(f: Family): number {
  switch (f) {
    case "cod":
      return 5;
    case "eel":
      return 4;
    case "gar":
      return 3;
    case "lumpfish":
      return 3;
    case "ray":
      return 3;
    case "lantern":
      return 2;
    case "angler":
      return 2;
  }
}

/**
 * Sample a profile curve at axis position t (0..1) -> half-height fraction.
 * Linear interpolation between control nodes. Used by the renderer's scanline.
 */
export function sampleProfile(nodes: ProfileNode[], t: number): number {
  if (t <= nodes[0].t) return nodes[0].r;
  const last = nodes[nodes.length - 1];
  if (t >= last.t) return last.r;
  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const c = nodes[i + 1];
    if (t >= a.t && t <= c.t) {
      const f = (t - a.t) / (c.t - a.t);
      return a.r + (c.r - a.r) * f;
    }
  }
  return last.r;
}
