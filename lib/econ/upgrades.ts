/*
 * CETUS — the boat. Five systems, each a ladder. Engine outruns the dark, light
 * holds it back, the hold decides what you keep, the rod reaches deeper, the
 * hull is how many mistakes you survive. Costs climb so the run has an arc:
 * first rungs are pocket change, the last ones cost a season of the deep.
 */

import type {
  UpgradeDef,
  UpgradeId,
  BoatStats,
} from "@/lib/types";

/**
 * The five upgrade ladders.
 *   engine → speed (tiles/s):        6  8  10  12
 *   light  → lightRadius (tiles):    7  10 13  16   (also the panic counter)
 *   hold   → grid edge encoding:     see deriveBoatStats (5×5 → 8×7)
 *   rod    → rodTier (0..3):         gates depth bands
 *   hull   → maxHull:                100 140 180 220
 */
export const UPGRADES: UpgradeDef[] = [
  {
    id: "engine",
    name: "Engine",
    blurb: "Outrun the dark. More throttle, more distance per night.",
    levels: [
      { level: 0, cost: 0, label: "Sputtering", value: 6 },
      { level: 1, cost: 180, label: "Trued", value: 8 },
      { level: 2, cost: 520, label: "Forced", value: 10 },
      { level: 3, cost: 1400, label: "Screaming", value: 12 },
    ],
  },
  {
    id: "light",
    name: "Lantern",
    blurb: "The only thing holding the deep back. Wider beam, slower panic.",
    levels: [
      { level: 0, cost: 0, label: "Guttering", value: 7 },
      { level: 1, cost: 220, label: "Steady", value: 10 },
      { level: 2, cost: 640, label: "Brilliant", value: 13 },
      { level: 3, cost: 1800, label: "Lumen-fed", value: 16 },
    ],
  },
  {
    id: "hold",
    name: "Hold",
    blurb: "Square footage is everything. Pack tighter, carry more.",
    levels: [
      // value encodes the grid as w*100 + h.
      { level: 0, cost: 0, label: "Crate", value: 5 * 100 + 5 },
      { level: 1, cost: 260, label: "Bilge", value: 6 * 100 + 5 },
      { level: 2, cost: 700, label: "Hold", value: 7 * 100 + 6 },
      { level: 3, cost: 1600, label: "Deep Hold", value: 8 * 100 + 6 },
      { level: 4, cost: 3200, label: "Cathedral", value: 8 * 100 + 7 },
    ],
  },
  {
    id: "rod",
    name: "Rod",
    blurb: "Reach the lower bands. Each tier unlocks a darker depth.",
    levels: [
      { level: 0, cost: 0, label: "Handline", value: 0 },
      { level: 1, cost: 300, label: "Shallow Rig", value: 1 },
      { level: 2, cost: 900, label: "Deep Rig", value: 2 },
      { level: 3, cost: 2600, label: "Abyssal Rig", value: 3 },
    ],
  },
  {
    id: "hull",
    name: "Hull",
    blurb: "How many mistakes the rocks will forgive. Plate it.",
    levels: [
      { level: 0, cost: 0, label: "Rotted", value: 100 },
      { level: 1, cost: 200, label: "Patched", value: 140 },
      { level: 2, cost: 620, label: "Ironbound", value: 180 },
      { level: 3, cost: 1700, label: "Whalebone", value: 220 },
    ],
  },
];

/** Fresh run: everything at its base tier. */
export const START_LEVELS: Record<UpgradeId, number> = {
  engine: 0,
  light: 0,
  hold: 0,
  rod: 0,
  hull: 0,
};

/** Index for quick lookup. */
const BY_ID: Record<UpgradeId, UpgradeDef> = UPGRADES.reduce(
  (acc, def) => {
    acc[def.id] = def;
    return acc;
  },
  {} as Record<UpgradeId, UpgradeDef>
);

/** Clamp a requested level into a ladder's valid range, return its value. */
function valueAt(id: UpgradeId, level: number): number {
  const def = BY_ID[id];
  const max = def.levels.length - 1;
  const lvl = level < 0 ? 0 : level > max ? max : level;
  return def.levels[lvl].value;
}

/** Map current upgrade levels to concrete boat capabilities. */
export function deriveBoatStats(
  levels: Record<UpgradeId, number>
): BoatStats {
  const holdEnc = valueAt("hold", levels.hold);
  const holdW = Math.floor(holdEnc / 100);
  const holdH = holdEnc % 100;
  return {
    speed: valueAt("engine", levels.engine),
    lightRadius: valueAt("light", levels.light),
    hold: { w: holdW, h: holdH },
    rodTier: valueAt("rod", levels.rod),
    maxHull: valueAt("hull", levels.hull),
  };
}
