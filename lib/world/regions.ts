/*
 * CETUS — the four waters. The map is a 256×192 tile grid, tiled by four
 * rectangles. Home is the marrow shallows, top-left. Sailing outward reaches
 * harder water; the maw — the abyssal trench where Cetus sleeps — sits in the
 * far corner, as far from the dock light as the world goes.
 *
 *   ┌──────────────┬──────────────┐
 *   │  MARROW (0)  │   GALE (1)    │   y: 0..96
 *   ├──────────────┼──────────────┤
 *   │ STILLNESS(2) │    MAW (3)    │   y: 96..192
 *   └──────────────┴──────────────┘
 *     x: 0..128      x: 128..256
 *
 * Palettes are desaturated deep-sea variants drawn ONLY from the locked family
 * (abyss/deep/tide/bone/ash/lantern/ember/lumen/bruise/rot). Vary value + a
 * slight hue per region; never introduce a new color.
 */

import type { Region } from "@/lib/types";

/** The ocean grid. Origin top-left, +x right, +y down. All tiles. */
export const WORLD: { w: number; h: number } = { w: 256, h: 192 };

export const REGIONS: Region[] = [
  {
    id: "marrow",
    name: "The Marrow",
    tier: 0,
    bounds: { x: 0, y: 0, w: 128, h: 96 },
    palette: {
      deep: "#0a1c22", // tide, pulled darker
      mid: "#0e2128", // tide
      shallow: "#16323a", // tide lifted toward lumen
      fog: "#1d3138",
      fishBase: "#7d8a86", // ash
      fishAccent: "#d8d2bf", // bone
    },
    dangerMult: 1.0,
    speciesCount: 6,
    flavor: "The Marrow. Home water, bone-pale and shallow. It keeps almost nothing from you.",
  },
  {
    id: "gale",
    name: "The Gale",
    tier: 1,
    bounds: { x: 128, y: 0, w: 128, h: 96 },
    palette: {
      deep: "#071419", // deep, cooled
      mid: "#0b1d22", // between deep and tide
      shallow: "#143038",
      fog: "#23343a", // ash-grey wash
      fishBase: "#7d8a86", // ash
      fishAccent: "#46c4b0", // lumen
    },
    dangerMult: 1.35,
    speciesCount: 7,
    flavor: "The Gale. Wind-torn and choppy, the cliffs chew the water white.",
  },
  {
    id: "stillness",
    name: "The Stillness",
    tier: 2,
    bounds: { x: 0, y: 96, w: 128, h: 96 },
    palette: {
      deep: "#06121a", // deep, hint of bruise
      mid: "#0a1822",
      shallow: "#122832",
      fog: "#2a2730", // dead fog, faint bruise
      fishBase: "#5a6b3a", // rot
      fishAccent: "#7c2740", // bruise
    },
    dangerMult: 1.7,
    speciesCount: 7,
    flavor: "The Stillness. No wind has touched this water in a long time.",
  },
  {
    id: "maw",
    name: "The Maw",
    tier: 3,
    bounds: { x: 128, y: 96, w: 128, h: 96 },
    palette: {
      deep: "#04080b", // abyss
      mid: "#06101a", // abyss toward deep
      shallow: "#0a1822",
      fog: "#0c1014", // near-black
      fishBase: "#46c4b0", // lumen — the eldritch tell
      fishAccent: "#c8631f", // ember
    },
    dangerMult: 2.25,
    speciesCount: 8,
    flavor: "The Maw. The trench has no floor anyone has returned to name. Cetus sleeps here.",
  },
];
