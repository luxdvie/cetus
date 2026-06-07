/*
 * CETUS — shared type contracts. SINGLE SOURCE OF TRUTH.
 * Every subsystem (fish generator, world data, economy, store, UI) imports from
 * here. Do not redefine these shapes elsewhere. Extend here, then consume.
 */

// ───────────────────────────────────────────────────────── geometry / grid

/** A single occupied cell, offset from an item's top-left anchor. */
export interface Cell {
  x: number;
  y: number;
}

/** A polyomino footprint: the set of cells an item occupies in the hold grid. */
export type Shape = Cell[];

/** Rotation in quarter-turns, clockwise. 0..3. */
export type Rot = 0 | 1 | 2 | 3;

// ───────────────────────────────────────────────────────── world / regions

export type RegionId =
  | "marrow" // home shallows — calm, tutorial waters
  | "gale" // wind-torn cliffs — choppier, deeper
  | "stillness" // becalmed flats — fog, low light, dread
  | "maw"; // the abyssal trench — endgame, where Cetus sleeps

export type DepthBand = "surface" | "shallow" | "deep" | "abyssal";

export type Rarity = "common" | "uncommon" | "rare" | "trophy" | "aberrant";

/** Locked-palette water + creature tints for a region. Hex strings. */
export interface RegionPalette {
  deep: string; // far water / vignette
  mid: string; // mid water
  shallow: string; // near water / wakes
  fog: string; // night fog wash
  fishBase: string; // dominant creature hue hint
  fishAccent: string; // creature accent hue hint
}

export interface Region {
  id: RegionId;
  name: string;
  /** Order of progression / danger. 0 = home. */
  tier: number;
  /** World-space rectangle this region covers, in tiles. */
  bounds: { x: number; y: number; w: number; h: number };
  palette: RegionPalette;
  /** Baseline panic gain multiplier at night here. */
  dangerMult: number;
  /** Species count generated for this region. */
  speciesCount: number;
  /** One-line region flavor, terse + poetic. */
  flavor: string;
}

// ───────────────────────────────────────────────────────── species / fish

/**
 * A SPECIES is a stable, deterministic creature definition. It is generated
 * procedurally from `seed` (see lib/world). Its appearance is rendered purely
 * from `seed` by lib/fish — the genome lives in the seed.
 */
export interface Species {
  id: string; // stable, e.g. "marrow-3"
  seed: number; // hash that drives appearance + stats
  name: string; // generated display name, e.g. "Pallid Drift-Cod"
  region: RegionId;
  rarity: Rarity;
  depth: DepthBand;
  /** Night-only or night-favored. */
  nocturnal: boolean;
  /** Grid footprint (normalized, rot 0). */
  shape: Shape;
  /** Gold value at full freshness, average weight. */
  baseValue: number;
  /** Weight range in kg, for trophy/size scaling. */
  weight: { min: number; max: number };
  /** One-line bestiary entry, terse poetic voice. */
  flavor: string;
  /** True for warped catches: ugly shape, eldritch glow, merchant pays bonus. */
  aberrant: boolean;
}

/**
 * A CAUGHT FISH is an instance in the hold: a species + this catch's roll.
 * Freshness decays over time; placement is its position in the grid.
 */
export interface CaughtFish {
  uid: string; // unique instance id
  speciesId: string;
  seed: number; // instance seed = species.seed ^ catch roll (varies sprite slightly)
  weight: number; // kg, this catch
  /** 1 = fresh, 0 = rot. Decays with in-game time. */
  freshness: number;
  /** Position in hold grid; null while held in the catch tray. */
  placement: { x: number; y: number; rot: Rot } | null;
}

export type FreshnessTier = "fresh" | "stale" | "spoiled" | "rot";

// ───────────────────────────────────────────────────────── upgrades / boat

export type UpgradeId = "engine" | "light" | "hold" | "rod" | "hull";

export interface UpgradeLevel {
  level: number;
  cost: number; // gold for THIS level
  label: string; // short name of the tier
  /** Effect value, meaning depends on upgrade (see UPGRADES doc). */
  value: number;
}

export interface UpgradeDef {
  id: UpgradeId;
  name: string;
  blurb: string; // what it does, terse
  levels: UpgradeLevel[];
}

/** The player's current boat capabilities, derived from upgrade levels. */
export interface BoatStats {
  /** Tiles per second at full throttle. */
  speed: number;
  /** Light radius in tiles — pushes back fog + panic. */
  lightRadius: number;
  /** Hold grid dimensions. */
  hold: { w: number; h: number };
  /** Max rod tier; gates which depth bands are catchable. */
  rodTier: number;
  /** Max hull integrity. */
  maxHull: number;
}

// ───────────────────────────────────────────────────────── time / panic

export type GamePhase =
  | "title"
  | "sailing"
  | "fishing"
  | "hold"
  | "port"
  | "bestiary"
  | "lost"; // sunk by panic — run summary

/** 0..1 across a full day. 0 = dawn, 0.5 = dusk, wraps. */
export type DayClock = number;

// ───────────────────────────────────────────────────────── geography (map)

export interface Port {
  id: string;
  name: string;
  region: RegionId;
  /** World position in tiles. */
  pos: { x: number; y: number };
  flavor: string;
}

/** A fishing node: disturbed water hiding a small school. */
export interface FishingNode {
  id: string;
  pos: { x: number; y: number };
  region: RegionId;
  depth: DepthBand;
  /** Remaining catches before the school is spent. */
  stock: number;
  nocturnal: boolean;
}

/** A hazard: rock / reef. Real ones always; phantom ones only under panic. */
export interface Hazard {
  pos: { x: number; y: number };
  radius: number;
  phantom: boolean; // only collides / renders under panic
}

// ───────────────────────────────────────────────────────── fish renderer contract

/** Region/instance tint hints handed to the renderer. Generator owns final colors. */
export interface FishTint {
  base: string;
  accent: string;
}

export interface FishSpriteOpts {
  /** Logical pixels along the fish's long axis (sprite is auto-aspect). Default 64. */
  size?: number;
  /** Face direction: 1 = right, -1 = left. Default 1. */
  facing?: 1 | -1;
  /** Eldritch variant — extra appendages, glow, asymmetry. */
  aberrant?: boolean;
  /** Optional region tint hint. */
  tint?: FishTint;
}

// ───────────────────────────────────────────────────────── audio contract

export type SfxName =
  | "cast"
  | "reel"
  | "strike-good"
  | "strike-miss"
  | "catch"
  | "trophy"
  | "spoil"
  | "sell"
  | "upgrade"
  | "ui"
  | "bump"
  | "dock"
  | "panic-rise"
  | "panic-snap";

export type AmbienceMood = "port" | "day" | "night" | "abyss" | "none";
