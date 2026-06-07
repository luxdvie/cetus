/*
 * CETUS — bestiary voice. Each species gets one terse, unsettling line. Lines
 * are assembled from seeded fragment frames so they read written, not templated:
 * a frame is a sentence skeleton with slots filled from mood-matched word pools.
 * A handful of whole-line "set pieces" land verbatim for variety.
 *
 * Voice: deep-sea, melancholy, eldritch. No marketing. No winking. (AGENTS.md)
 */

import type { Rng } from "@/lib/rng";

// ───────────────────────────────────────────────────────── verbatim set pieces

/** Whole lines that drop in occasionally, unmodified. Hand-written. */
const SET_PIECES = [
  "It learned the light was bait before you did.",
  "Sells better than it deserves. Most things down here do.",
  "Caught with its eyes already open. They do not close.",
  "The net came up heavier than the fish. Best not to ask.",
  "It does not struggle. It waits.",
  "Older than the trench it hides in, and patient about it.",
  "Three of them watched you reel the first. They are still watching.",
  "Cold to the touch in a way that outlasts the ice.",
  "It was singing. The crew agreed not to mention this.",
  "What it ate is still visible through the skin.",
  "It tastes of salt and something that remembers being salt.",
  "Hooked through the jaw and grateful for it, or so it seemed.",
  "A thing the deep exhaled and forgot to take back.",
  "Its shadow reaches the deck before the rest of it does.",
];

// ───────────────────────────────────────────────────────── slot pools

/** Plural body parts — take "are". */
const PARTS_PLURAL = [
  "eyes",
  "teeth",
  "gills",
  "small hands",
  "trailing fins",
  "fused fins",
];

/** Singular body parts — take "is". */
const PARTS_SINGULAR = [
  "skin",
  "spine",
  "long jaw",
  "pale belly",
  "lantern",
  "single eye",
];

const ACTIONS = [
  "drifts where the light won't reach",
  "hangs motionless until the line goes taut",
  "follows the hull for miles and never bites",
  "rises only when the lantern guts low",
  "schools in the places the chart leaves blank",
  "swallows the hook and offers no fight",
  "turns its face away from every beam",
  "sings, faintly, on the worst nights",
];

const QUALITIES = [
  "older than it has any right to be",
  "warm where the water is not",
  "too heavy for its size",
  "patient as a debt",
  "wrong in a way the eye won't settle on",
  "pale as something kept from the sun",
  "quiet, and then suddenly not",
  "already dead, by every measure but one",
];

const SENSES = [
  "smells of brine and old rope",
  "leaves a chill that lingers past the ice",
  "stains the hands a faint, fading green",
  "tastes of copper and colder water",
  "hums against the deck after it stops moving",
];

// ───────────────────────────────────────────────────────── frames

type Frame = (rng: Rng) => string;

const FRAMES: Frame[] = [
  (r) => {
    const p = pluralPart(r);
    return `Its ${p.part} ${p.are} ${r.pick(QUALITIES)}.`;
  },
  (r) => `It ${r.pick(ACTIONS)}.`,
  (r) => `${cap(r.pick(QUALITIES))}, and it ${r.pick(ACTIONS)}.`,
  (r) => `It ${r.pick(SENSES)}.`,
  (r) => {
    const p = pluralPart(r);
    return `The ${p.part} ${p.are} ${r.pick(QUALITIES)}; it ${r.pick(ACTIONS)}.`;
  },
  (r) => `It ${r.pick(ACTIONS)}, and ${r.pick(SENSES)}.`,
];

/** Aberrant-only frames — a touch more wrong. */
const ABERRANT_FRAMES: Frame[] = [
  (r) => `Folded into a shape that shouldn't hold a fish, yet it ${r.pick(ACTIONS)}.`,
  (r) => `Its ${r.pick(PARTS_PLURAL)} number more than they should. It ${r.pick(SENSES)}.`,
  (r) => `The deep made a mistake here, and the mistake is ${r.pick(QUALITIES)}.`,
];

/** Pick a part with its matching copula, so subject-verb agreement holds. */
function pluralPart(r: Rng): { part: string; are: string } {
  if (r.chance(0.5)) return { part: r.pick(PARTS_PLURAL), are: "are" };
  return { part: r.pick(PARTS_SINGULAR), are: "is" };
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/**
 * Generate one bestiary line. `aberrant` pulls from stranger frames.
 * Occasionally returns a verbatim set piece for variety.
 */
export function makeFlavor(rng: Rng, aberrant: boolean): string {
  if (rng.chance(0.18)) return rng.pick(SET_PIECES);
  if (aberrant && rng.chance(0.5)) return rng.pick(ABERRANT_FRAMES)(rng);
  return rng.pick(FRAMES)(rng);
}
