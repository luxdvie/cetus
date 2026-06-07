/*
 * CETUS — the grid hold. Spatial Tetris: shaped catches, rotation, hull damage
 * that corrupts cells. Pure geometry. No DOM, no randomness.
 *
 * Shapes are arrays of Cell offsets, normalized so the minimum x and y are 0.
 * Rotation is clockwise quarter-turns.
 */

import type { Cell, Shape, Rot } from "@/lib/types";

// ───────────────────────────────────────────────────────── cell keys

/** Stable string key for a grid coordinate. */
export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

// ───────────────────────────────────────────────────────── normalization

/** Shift a shape so its minimum x,y sit at the origin. */
export function normalizeShape(shape: Shape): Shape {
  if (shape.length === 0) return [];
  let minX = Infinity;
  let minY = Infinity;
  for (const c of shape) {
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
  }
  return shape
    .map((c) => ({ x: c.x - minX, y: c.y - minY }))
    .sort((a, b) => (a.y - b.y) || (a.x - b.x));
}

/** Bounding-box dimensions of a (normalized or not) shape. */
export function shapeBounds(shape: Shape): { w: number; h: number } {
  if (shape.length === 0) return { w: 0, h: 0 };
  let maxX = -Infinity;
  let maxY = -Infinity;
  let minX = Infinity;
  let minY = Infinity;
  for (const c of shape) {
    if (c.x > maxX) maxX = c.x;
    if (c.y > maxY) maxY = c.y;
    if (c.x < minX) minX = c.x;
    if (c.y < minY) minY = c.y;
  }
  return { w: maxX - minX + 1, h: maxY - minY + 1 };
}

// ───────────────────────────────────────────────────────── rotation

/**
 * Rotate a shape by `rot` clockwise quarter-turns, re-normalized to origin.
 * Clockwise mapping: (x, y) -> (-y, x).
 */
export function rotateShape(shape: Shape, rot: Rot): Shape {
  const turns = ((rot % 4) + 4) % 4;
  let cur = shape.map((c) => ({ x: c.x, y: c.y }));
  for (let t = 0; t < turns; t++) {
    cur = cur.map((c) => ({ x: -c.y, y: c.x }));
  }
  return normalizeShape(cur);
}

// ───────────────────────────────────────────────────────── absolute cells

/** Absolute grid cells a shape occupies when placed at `at`. */
export function shapeCells(
  shape: Shape,
  at: { x: number; y: number; rot: Rot }
): Cell[] {
  const rotated = rotateShape(shape, at.rot);
  return rotated.map((c) => ({ x: c.x + at.x, y: c.y + at.y }));
}

// ───────────────────────────────────────────────────────── placement

/** The hold's occupancy state. Keys are `cellKey(x, y)`. */
export interface GridState {
  w: number;
  h: number;
  occupied: Set<string>;
  damaged: Set<string>;
}

/** Can this shape be placed at `at` without going out of bounds or overlapping? */
export function canPlace(
  grid: GridState,
  shape: Shape,
  at: { x: number; y: number; rot: Rot }
): boolean {
  const cells = shapeCells(shape, at);
  for (const c of cells) {
    if (c.x < 0 || c.y < 0 || c.x >= grid.w || c.y >= grid.h) return false;
    const k = cellKey(c.x, c.y);
    if (grid.occupied.has(k)) return false;
    if (grid.damaged.has(k)) return false;
  }
  return true;
}

// ───────────────────────────────────────────────────────── shape library

/**
 * Named polyomino library. Every entry is normalized to the origin at rot 0.
 * Naming: dot (1), domino (2), tri / tetromino families (3–4), pentominoes (5).
 */
export const SHAPES: Record<string, Shape> = {
  // 1 cell
  dot: normalizeShape([{ x: 0, y: 0 }]),

  // 2 cells
  "domino-h": normalizeShape([
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ]),
  "domino-v": normalizeShape([
    { x: 0, y: 0 },
    { x: 0, y: 1 },
  ]),

  // 3 cells
  "tri-i": normalizeShape([
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ]),
  "tri-l": normalizeShape([
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ]),

  // 4 cells
  square: normalizeShape([
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ]),
  i4: normalizeShape([
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 3, y: 0 },
  ]),
  l4: normalizeShape([
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 0, y: 2 },
    { x: 1, y: 2 },
  ]),
  j4: normalizeShape([
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 1, y: 2 },
    { x: 0, y: 2 },
  ]),
  s4: normalizeShape([
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
  ]),
  z4: normalizeShape([
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
  ]),
  t4: normalizeShape([
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
    { x: 1, y: 1 },
  ]),

  // 5 cells — bigger, uglier; for trophies + aberrants
  plus4: normalizeShape([
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 1, y: 2 },
  ]),
  "u5": normalizeShape([
    { x: 0, y: 0 },
    { x: 2, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
  ]),
  "w5": normalizeShape([
    { x: 0, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 1, y: 2 },
    { x: 2, y: 2 },
  ]),
  "y5": normalizeShape([
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: 1, y: 1 },
    { x: 1, y: 2 },
    { x: 1, y: 3 },
  ]),
};

/** Cell count of a named shape. */
function footprintOf(shape: Shape): number {
  return shape.length;
}

/** Names whose cell-count falls within [min, max], inclusive. Sorted, stable. */
export function shapesByFootprint(min: number, max: number): string[] {
  const out: string[] = [];
  for (const name of Object.keys(SHAPES)) {
    const n = footprintOf(SHAPES[name]);
    if (n >= min && n <= max) out.push(name);
  }
  return out.sort();
}
