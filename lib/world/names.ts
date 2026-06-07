/*
 * CETUS — naming the catch. Names are built from seeded fragment tables in a
 * deep-sea, eldritch, melancholy register. The grammar mixes:
 *   - adjective + body-noun        "Pallid Drift-Cod"
 *   - prefix-compound + body-noun  "Bonemaw Lumpfish"
 *   - a single mythic word         "Wretch", "Gravelight"
 *
 * Tables are tuned so commons lean plain and deeper/rarer fish lean stranger.
 * The generator (species.ts) dedupes within a run.
 */

import type { Rng } from "@/lib/rng";

// ───────────────────────────────────────────────────────── fragment tables

/** Plainer adjectives — common / shallow fish. */
const ADJ_PLAIN = [
  "Pallid",
  "Grey",
  "Drift",
  "Silt",
  "Brine",
  "Cold",
  "Hollow",
  "Slack",
  "Mute",
  "Wan",
  "Sodden",
  "Grim",
  "Ashen",
  "Dim",
];

/** Stranger, heavier adjectives — rare / deep / aberrant. */
const ADJ_STRANGE = [
  "Gulch",
  "Bone",
  "Wraith",
  "Lantern",
  "Bruise",
  "Sorrow",
  "Gallow",
  "Cinder",
  "Vellum",
  "Marrow",
  "Glass",
  "Tallow",
  "Rust",
  "Widow",
  "Gravel",
  "Lumen",
  "Verge",
  "Sallow",
];

/** Compound prefixes that fuse onto a body-noun: "Bonemaw", "Gravelight". */
const PREFIX = [
  "Bone",
  "Grave",
  "Salt",
  "Fog",
  "Deep",
  "Null",
  "Dusk",
  "Hush",
  "Ghost",
  "Iron",
  "Pale",
  "Drown",
  " Debt".trim(),
  "Coffin",
];

/** Compound suffixes for prefix fusion: "Bonemaw", "Salthusk". */
const SUFFIX = [
  "maw",
  "husk",
  "light",
  "gill",
  "throat",
  "spine",
  "shroud",
  "wretch",
  "veil",
  "tooth",
  "vein",
  "wake",
];

/** Body-nouns — the creature family the name hangs on. */
const BODY_PLAIN = [
  "Cod",
  "Eel",
  "Lumpfish",
  "Sole",
  "Sprat",
  "Goby",
  "Roach",
  "Dace",
  "Char",
  "Smelt",
  "Bream",
  "Pout",
];

const BODY_STRANGE = [
  "Wraithfish",
  "Anglerling",
  "Gloomray",
  "Lurefish",
  "Hagmouth",
  "Drift-Cod",
  "Veilfin",
  "Lanternfish",
  "Maw-Eel",
  "Hollowfish",
  "Pale-Ray",
  "Gulper",
  "Lumpfish",
  "Lampfish",
];

/** Single mythic words — used sparingly for trophy / aberrant. */
const MYTHIC = [
  "Wretch",
  "Gravelight",
  "Tidemourn",
  "Drownjewel",
  "Cetling",
  "Husk-of-Names",
  "Lantern-Bearer",
  "The Forgotten Catch",
  "Sorrowmaw",
  "Nullfish",
  "Vellum-Saint",
  "Gravewake",
];

// ───────────────────────────────────────────────────────── grammar

function adjBody(rng: Rng, strange: boolean): string {
  const adj = strange
    ? rng.chance(0.7)
      ? rng.pick(ADJ_STRANGE)
      : rng.pick(ADJ_PLAIN)
    : rng.chance(0.8)
      ? rng.pick(ADJ_PLAIN)
      : rng.pick(ADJ_STRANGE);
  const body = strange
    ? rng.chance(0.65)
      ? rng.pick(BODY_STRANGE)
      : rng.pick(BODY_PLAIN)
    : rng.chance(0.75)
      ? rng.pick(BODY_PLAIN)
      : rng.pick(BODY_STRANGE);
  return `${adj} ${body}`;
}

function compound(rng: Rng, strange: boolean): string {
  const fused = rng.pick(PREFIX) + rng.pick(SUFFIX);
  const body = strange ? rng.pick(BODY_STRANGE) : rng.pick(BODY_PLAIN);
  return `${fused} ${body}`;
}

function mythic(rng: Rng): string {
  return rng.pick(MYTHIC);
}

/**
 * Generate one creature name. `weird` (0..1) skews toward stranger fragments;
 * `allowMythic` lets the rarest fish resolve to a single mythic word.
 */
export function makeName(rng: Rng, weird: number, allowMythic: boolean): string {
  if (allowMythic && rng.chance(0.22)) return mythic(rng);
  const strange = rng.chance(weird);
  // ~30% of names use a fused compound prefix; the rest are adjective + body.
  if (rng.chance(0.3)) return compound(rng, strange);
  return adjBody(rng, strange);
}
