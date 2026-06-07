/*
 * CETUS — world subsystem barrel. Region defs, the procedural species roster,
 * map geography (ports, hazards, fishing nodes). All deterministic from a single
 * run seed. Depends one-way on lib/econ (shapes); never the reverse.
 */

export { WORLD, REGIONS } from "./regions";

export {
  generateSpecies,
  speciesByRegion,
  speciesIndex,
  pickBite,
  depthRodTier,
} from "./species";

export {
  regionAt,
  regionById,
  PORTS,
  generateHazards,
  generateNodes,
  spawnNode,
} from "./geography";
