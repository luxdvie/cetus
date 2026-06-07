/*
 * CETUS — economy subsystem barrel. Spoilage, pricing, the grid hold, and the
 * upgrade ladders. Pure data + rules; the store consumes these. Must NOT import
 * from lib/world (one-way dependency: world → econ).
 */

export {
  SPOIL,
  freshnessTier,
  freshnessValueMult,
  decayFreshness,
} from "./spoilage";

export { sizeMult, fishValue } from "./pricing";

export {
  SHAPES,
  shapesByFootprint,
  rotateShape,
  normalizeShape,
  shapeBounds,
  shapeCells,
  canPlace,
  cellKey,
} from "./grid";
export type { GridState } from "./grid";

export {
  UPGRADES,
  deriveBoatStats,
  START_LEVELS,
} from "./upgrades";
