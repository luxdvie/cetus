/*
 * CETUS — genome -> pixels. The renderer is deliberately dumb: every aesthetic
 * decision was already made in genome.ts. Here we only rasterize.
 *
 * Order of operations (back to front):
 *   1. resolve a low-res integer pixel buffer (size px on the long axis)
 *   2. fins / tail / lure / tendrils — drawn BEHIND the body
 *   3. body silhouette by scanline-filling between the two profile curves,
 *      with a dorsal->ventral 2-tone gradient + 1px belly highlight
 *   4. pattern (stripes/spots/mottled/biolume...) clipped to the silhouette
 *   5. eye(s), teeth, glow halos, outline
 *
 * We rasterize into a flat Uint8 index buffer keyed to a small color table,
 * then blit once to ImageData. fillRect-per-pixel would also work; the buffer
 * keeps masking + outline cheap and exact, and is the source of the silhouette.
 */

import { Rng } from "@/lib/rng";
import type { Fin, Genome } from "@/lib/fish/genome";
import { sampleProfile } from "@/lib/fish/genome";
import { mixHex, shade } from "@/lib/fish/palette";

// pixel buffer cell = a hex color or null (transparent)
type Buf = (string | null)[];

interface Grid {
  w: number;
  h: number;
  px: Buf;
}

function idx(g: Grid, x: number, y: number): number {
  return y * g.w + x;
}

function inb(g: Grid, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < g.w && y < g.h;
}

function set(g: Grid, x: number, y: number, c: string | null): void {
  if (inb(g, x, y)) g.px[idx(g, x, y)] = c;
}

function get(g: Grid, x: number, y: number): string | null {
  return inb(g, x, y) ? g.px[idx(g, x, y)] : null;
}

/** Body-only mask, written during silhouette fill, used to clip patterns. */
interface Mask {
  set: Set<number>;
}

// ───────────────────────────────────────────────────────── main entry

export interface DrawResult {
  width: number;
  height: number;
  /** RGBA8 buffer ready for ImageData. */
  rgba: Uint8ClampedArray;
}

export function rasterize(genome: Genome, size: number): DrawResult {
  const rng = new Rng(genome.seed ^ 0x51ed270b ^ (genome.aberrant ? 1 : 0));
  const pal = genome.palette;

  // Long axis = size. Height from genome aspect, plus headroom for fins/tail.
  const scale = size / genome.length;
  const bodyH = Math.max(6, Math.round(genome.height * scale));
  // headroom: tallest dorsal/ventral fin + tail spread
  const finPad = Math.ceil(bodyH * 0.55) + 3;
  const w = size + Math.ceil(genome.tailLength * scale) + 4;
  const h = bodyH + finPad * 2;

  const g: Grid = { w, h, px: new Array<string | null>(w * h).fill(null) };
  const mask: Mask = { set: new Set<number>() };

  // body geometry in pixel space
  const bodyLeft = 2;
  const bodyRight = bodyLeft + size - 1;
  const midY = Math.round(h / 2);
  const halfH = bodyH / 2;

  // warp (aberrant) — vertical sine bend along the axis
  const warp = genome.mutations.warp;
  const warpAt = (t: number): number =>
    warp > 0 ? Math.round(Math.sin(t * Math.PI * 1.5) * warp * bodyH * 0.6) : 0;

  // ── 1. behind-body layers: fins, tail, lure, tendrils
  drawTail(g, genome, bodyRight, midY, halfH, scale, pal);
  for (const fin of genome.dorsal) {
    drawFin(g, fin, bodyLeft, size, midY, halfH, scale, -1, genome, pal, rng);
  }
  if (genome.ventral)
    drawFin(g, genome.ventral, bodyLeft, size, midY, halfH, scale, 1, genome, pal, rng);
  if (genome.pectoral)
    drawFin(g, genome.pectoral, bodyLeft, size, midY, halfH, scale, 1, genome, pal, rng);

  drawLureAndBarbels(g, genome, bodyLeft, size, midY, halfH, scale, pal);
  drawTendrils(g, genome, bodyRight, midY, halfH, scale, pal, rng);

  // ── 2. body silhouette + gradient shading + belly highlight
  for (let i = 0; i < size; i++) {
    const t = i / (size - 1);
    const x = bodyLeft + i;
    const top = sampleProfile(genome.topProfile, t) * halfH;
    const bot = sampleProfile(genome.bottomProfile, t) * halfH;
    const wy = warpAt(t);
    const y0 = Math.round(midY + wy - top);
    const y1 = Math.round(midY + wy + bot);
    const colH = Math.max(1, y1 - y0);
    for (let y = y0; y <= y1; y++) {
      // dorsal(0)->ventral(1) gradient across this column
      const v = colH <= 1 ? 0.5 : (y - y0) / colH;
      let c: string;
      if (v < 0.42) c = mixHex(pal.dark, pal.mid, v / 0.42);
      else if (v < 0.82) c = mixHex(pal.mid, pal.light, (v - 0.42) / 0.4);
      else c = pal.light;
      // 1px belly highlight just above ventral edge
      if (y === y1 - 1 && colH > 3) c = shade(pal.light, 0.18);
      set(g, x, y, c);
      mask.set.add(idx(g, x, y));
    }
  }

  // ── 3. pattern, clipped to mask
  drawPattern(g, genome, mask, bodyLeft, size, midY, halfH, scale, warpAt, pal, rng);

  // infection blotches (aberrant)
  if (genome.mutations.infection > 0)
    drawInfection(g, genome, mask, bodyLeft, size, midY, halfH, warpAt, pal, rng);

  // bones (aberrant) — dorsal protrusions, on top of body
  if (genome.mutations.bones)
    drawBones(g, genome, bodyLeft, size, midY, halfH, scale, warpAt, pal, rng);

  // ── 4. eye(s) + teeth
  drawEye(g, genome, bodyLeft, size, midY, halfH, scale, warpAt, pal, genome.eye);
  for (let e = 0; e < genome.mutations.extraEyes; e++) {
    const ea = {
      at: rng.range(0.12, 0.5),
      rise: rng.range(-0.6, 0.6),
      radius: genome.eye.radius * rng.range(0.5, 0.9),
      glows: genome.glows,
    };
    drawEye(g, genome, bodyLeft, size, midY, halfH, scale, warpAt, pal, ea);
  }
  if (genome.mutations.teeth)
    drawTeeth(g, genome, bodyLeft, size, midY, halfH, scale, warpAt);

  // ── 5. outline (1px around every opaque pixel) + glow halos last
  outline(g, pal.outline);
  if (genome.glows) glowPass(g, pal);

  return blit(g);
}

// ───────────────────────────────────────────────────────── body parts

function drawTail(
  g: Grid,
  genome: Genome,
  bx: number,
  midY: number,
  halfH: number,
  scale: number,
  pal: Genome["palette"],
): void {
  const len = Math.max(2, Math.round(genome.tailLength * scale));
  const spread = genome.tailSpread;
  const baseH = Math.max(2, Math.round(halfH * 0.85));
  for (let i = 0; i <= len; i++) {
    const t = i / len;
    const x = bx + i;
    let up: number;
    let dn: number;
    switch (genome.tail) {
      case "forked":
        // two prongs splaying out, hollow center
        up = Math.round(baseH * (0.3 + t * spread));
        dn = up;
        // draw only the two prongs (top edge + bottom edge band)
        for (let s = -1; s <= 1; s += 2) {
          const edge = midY + s * up;
          const band = Math.max(1, Math.round(2 - t));
          for (let k = 0; k < band; k++)
            set(g, x, edge - s * k, mixHex(pal.dark, pal.mid, 0.5));
        }
        continue;
      case "lunate":
        // crescent: tall thin tips, pinched middle
        up = Math.round(baseH * (0.4 + t * spread * 1.3));
        for (let s = -1; s <= 1; s += 2) {
          const edge = midY + s * up;
          set(g, x, edge, mixHex(pal.dark, pal.mid, 0.4));
          set(g, x, edge - s, mixHex(pal.mid, pal.dark, 0.4));
        }
        // thin connecting web near base
        if (t < 0.4)
          for (let y = midY - up; y <= midY + up; y++)
            set(g, x, y, mixHex(pal.dark, pal.mid, 0.3));
        continue;
      case "pointed":
        up = Math.round(baseH * (1 - t) * 0.8);
        dn = up;
        break;
      case "fan":
        up = Math.round(baseH * (0.4 + t * spread));
        dn = up;
        break;
      case "rounded":
      default:
        up = Math.round(baseH * Math.sin((1 - t * 0.5) * (Math.PI / 2)) * 0.9);
        dn = up;
        break;
    }
    for (let y = midY - up; y <= midY + dn; y++) {
      const v = (y - (midY - up)) / Math.max(1, up + dn);
      set(g, x, y, mixHex(pal.dark, pal.mid, 0.3 + v * 0.4));
    }
  }
}

function drawFin(
  g: Grid,
  fin: Fin,
  bodyLeft: number,
  size: number,
  midY: number,
  halfH: number,
  scale: number,
  dir: 1 | -1, // 1 = ventral (down), -1 = dorsal (up)
  genome: Genome,
  pal: Genome["palette"],
  rng: Rng,
): void {
  const cx = bodyLeft + Math.round(fin.at * size);
  const spanPx = Math.max(3, Math.round(fin.span * size));
  const maxH = Math.max(2, Math.round(fin.height * halfH));
  const half = Math.floor(spanPx / 2);
  for (let i = -half; i <= half; i++) {
    const x = cx + i;
    const f = 1 - Math.abs(i) / (half + 1); // tent profile
    let fh = Math.round(maxH * f);
    if (fin.spiky) {
      // saw the top edge into spikes
      const spike = (i + half) % 3 === 0 ? 1 : rng.range(0.45, 0.8);
      fh = Math.round(maxH * f * spike);
    }
    // attach to body edge
    const t = (x - bodyLeft) / Math.max(1, size - 1);
    const prof =
      dir === -1
        ? sampleProfile(genome.topProfile, t) * halfH
        : sampleProfile(genome.bottomProfile, t) * halfH;
    const edge = midY + dir * Math.round(prof);
    for (let k = 1; k <= fh; k++) {
      const y = edge + dir * k;
      const v = k / fh;
      set(g, x, y, mixHex(pal.mid, pal.dark, 0.35 + v * 0.35));
    }
  }
}

function drawLureAndBarbels(
  g: Grid,
  genome: Genome,
  bodyLeft: number,
  size: number,
  midY: number,
  halfH: number,
  scale: number,
  pal: Genome["palette"],
): void {
  // barbels: whiskers under the chin near the snout
  for (let b = 0; b < genome.barbels; b++) {
    const sx = bodyLeft + Math.round(size * (0.05 + b * 0.04));
    const sy = midY + Math.round(halfH * 0.5);
    const len = Math.round(halfH * (0.8 + b * 0.3));
    for (let k = 0; k < len; k++) {
      set(g, sx - Math.round(k * 0.3), sy + k, mixHex(pal.dark, pal.mid, 0.4));
    }
  }
  if (!genome.lure) return;
  // anglerfish lure: stalk rising from the forehead, glowing tip
  const baseX = bodyLeft + Math.round(size * 0.18);
  const top = sampleProfile(genome.topProfile, 0.18) * halfH;
  const baseY = midY - Math.round(top);
  const len = Math.round(size * genome.lure.length * 0.4) + halfH;
  let x = baseX;
  let y = baseY;
  for (let k = 0; k <= len; k++) {
    const f = k / len;
    // arc forward over the head, then dangle the tip down in front of the mouth
    x = baseX - Math.round(Math.sin(f * Math.PI) * size * 0.18 * (1 + genome.lure.curl));
    y = baseY - Math.round((1 - Math.cos(f * Math.PI)) * halfH * 1.4) + Math.round(f * f * halfH * 0.3);
    set(g, x, y, mixHex(pal.dark, pal.mid, 0.5));
  }
  // glowing bulb tip
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      set(g, x + dx, y + dy, pal.lumen);
  set(g, x, y, pal.glow);
}

function drawTendrils(
  g: Grid,
  genome: Genome,
  bodyRight: number,
  midY: number,
  halfH: number,
  scale: number,
  pal: Genome["palette"],
  rng: Rng,
): void {
  for (let n = 0; n < genome.mutations.tendrils; n++) {
    const sx = bodyRight - Math.round(rng.range(0, halfH * 2));
    const sy = midY + Math.round(rng.range(-halfH, halfH));
    const len = Math.round(halfH * rng.range(1.5, 3));
    const wob = rng.range(0.4, 1.0);
    const dir = rng.sign();
    for (let k = 0; k < len; k++) {
      const x = sx + k * dir * (rng.next() < 0.5 ? 1 : 0) + Math.round(k * 0.5) * dir;
      const y = sy + Math.round(Math.sin(k * 0.4) * wob * 2) + Math.round(k * 0.2);
      set(g, x, y, n % 2 === 0 ? mixHex(pal.dark, pal.lumen, 0.4) : pal.dark);
    }
  }
}

// ───────────────────────────────────────────────────────── pattern

function drawPattern(
  g: Grid,
  genome: Genome,
  mask: Mask,
  bodyLeft: number,
  size: number,
  midY: number,
  halfH: number,
  scale: number,
  warpAt: (t: number) => number,
  pal: Genome["palette"],
  rng: Rng,
): void {
  const inMask = (x: number, y: number) => mask.set.has(idx(g, x, y));
  const amt = genome.patternAmt;

  switch (genome.pattern) {
    case "stripes": {
      const gap = Math.max(2, Math.round(size * (0.12 - amt * 0.06)));
      const lean = rng.chance(0.5) ? 1 : 0;
      for (let x = bodyLeft; x < bodyLeft + size; x++) {
        if ((x - bodyLeft) % gap !== 0) continue;
        for (let y = 0; y < g.h; y++) {
          const sx = x + (lean ? Math.round((y - midY) * 0.3) : 0);
          if (inMask(sx, y)) set(g, sx, y, shade(get(g, sx, y) ?? pal.mid, -0.22));
        }
      }
      break;
    }
    case "spots": {
      const count = Math.round(6 + amt * 14);
      for (let s = 0; s < count; s++) {
        const cx = bodyLeft + Math.round(rng.range(0.15, 0.85) * size);
        const cy = midY + Math.round(rng.range(-0.7, 0.7) * halfH);
        const r = rng.int(1, Math.max(1, Math.round(halfH * 0.22)));
        const col = rng.chance(0.5) ? shade(pal.accent, -0.1) : shade(pal.dark, 0.12);
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++)
            if (dx * dx + dy * dy <= r * r && inMask(cx + dx, cy + dy))
              set(g, cx + dx, cy + dy, col);
      }
      break;
    }
    case "mottled": {
      const count = Math.round(size * halfH * 0.18 * amt);
      for (let s = 0; s < count; s++) {
        const x = bodyLeft + Math.round(rng.range(0, 1) * size);
        const y = midY + Math.round(rng.range(-1, 1) * halfH);
        if (inMask(x, y))
          set(g, x, y, shade(get(g, x, y) ?? pal.mid, rng.range(-0.25, 0.08)));
      }
      break;
    }
    case "countershaded": {
      // already have a gradient; deepen the dorsal third for a hard counter-line
      for (let x = bodyLeft; x < bodyLeft + size; x++) {
        const t = (x - bodyLeft) / (size - 1);
        const top = sampleProfile(genome.topProfile, t) * halfH;
        const wy = warpAt(t);
        const y0 = Math.round(midY + wy - top);
        const band = Math.max(1, Math.round(top * 0.5));
        for (let y = y0; y < y0 + band; y++)
          if (inMask(x, y)) set(g, x, y, shade(get(g, x, y) ?? pal.dark, -0.2));
      }
      break;
    }
    case "biolume": {
      // runs of bright lumen dots along the flank (1–2 lines)
      const lines = rng.int(1, 2);
      for (let l = 0; l < lines; l++) {
        const rise = rng.range(-0.35, 0.35);
        const step = Math.max(2, Math.round(size * 0.07));
        for (let x = bodyLeft + step; x < bodyLeft + size - step; x += step) {
          const t = (x - bodyLeft) / (size - 1);
          const wy = warpAt(t);
          const y = midY + wy + Math.round(rise * halfH);
          if (inMask(x, y)) {
            set(g, x, y, pal.glow);
            // soft halo
            for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
              if (inMask(x + dx, y + dy)) set(g, x + dx, y + dy, pal.lumen);
          }
        }
      }
      break;
    }
    case "none":
    default:
      break;
  }
}

function drawInfection(
  g: Grid,
  genome: Genome,
  mask: Mask,
  bodyLeft: number,
  size: number,
  midY: number,
  halfH: number,
  warpAt: (t: number) => number,
  pal: Genome["palette"],
  rng: Rng,
): void {
  const inMask = (x: number, y: number) => mask.set.has(idx(g, x, y));
  const blotches = Math.round(2 + genome.mutations.infection * 5);
  for (let b = 0; b < blotches; b++) {
    const cx = bodyLeft + Math.round(rng.range(0.15, 0.85) * size);
    const cy = midY + Math.round(rng.range(-0.6, 0.6) * halfH);
    const r = rng.int(1, Math.max(1, Math.round(halfH * 0.4)));
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > r * r) continue;
        if (!inMask(cx + dx, cy + dy)) continue;
        const edge = dx * dx + dy * dy > (r - 1) * (r - 1);
        set(g, cx + dx, cy + dy, edge ? pal.glow : mixHex(pal.dark, pal.lumen, 0.55));
      }
  }
}

function drawBones(
  g: Grid,
  genome: Genome,
  bodyLeft: number,
  size: number,
  midY: number,
  halfH: number,
  scale: number,
  warpAt: (t: number) => number,
  pal: Genome["palette"],
  rng: Rng,
): void {
  const count = rng.int(3, 6);
  const bone = "#cfc6ac"; // bone-ward, kept inside mood
  for (let i = 0; i < count; i++) {
    const t = 0.25 + (i / count) * 0.55;
    const x = bodyLeft + Math.round(t * size);
    const top = sampleProfile(genome.topProfile, t) * halfH;
    const edge = midY + warpAt(t) - Math.round(top);
    const len = rng.int(2, Math.max(2, Math.round(halfH * 0.6)));
    for (let k = 1; k <= len; k++)
      set(g, x, edge - k, k === len ? bone : shade(bone, -0.2));
  }
}

// ───────────────────────────────────────────────────────── eye / teeth

function drawEye(
  g: Grid,
  genome: Genome,
  bodyLeft: number,
  size: number,
  midY: number,
  halfH: number,
  scale: number,
  warpAt: (t: number) => number,
  pal: Genome["palette"],
  eye: Genome["eye"],
): void {
  const t = eye.at;
  const cx = bodyLeft + Math.round(t * size);
  const cy = midY + warpAt(t) + Math.round(eye.rise * halfH);
  const r = Math.max(1, Math.round(eye.radius * scale * 0.9));
  // sclera (pale ring) for big eyes
  const ring = eye.glows ? pal.lumen : shade(pal.light, 0.15);
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++)
      if (dx * dx + dy * dy <= r * r) set(g, cx + dx, cy + dy, ring);
  // pupil
  const pr = Math.max(0, r - 1);
  for (let dy = -pr; dy <= pr; dy++)
    for (let dx = -pr; dx <= pr; dx++)
      if (dx * dx + dy * dy <= pr * pr) set(g, cx + dx, cy + dy, "#0a0d0f");
  // catchlight
  set(g, cx - Math.max(0, Math.round(r * 0.4)), cy - Math.max(0, Math.round(r * 0.4)), pal.light);
  if (eye.glows) {
    // lumen halo ring
    for (let a = 0; a < 8; a++) {
      const ang = (a / 8) * Math.PI * 2;
      set(g, cx + Math.round(Math.cos(ang) * (r + 1)), cy + Math.round(Math.sin(ang) * (r + 1)), pal.glow);
    }
  }
}

function drawTeeth(
  g: Grid,
  genome: Genome,
  bodyLeft: number,
  size: number,
  midY: number,
  halfH: number,
  scale: number,
  warpAt: (t: number) => number,
): void {
  // jagged maw near the snout, lower edge
  const tooth = "#cfc6ac";
  const x0 = bodyLeft + Math.round(size * 0.04);
  const x1 = bodyLeft + Math.round(size * 0.16);
  for (let x = x0; x <= x1; x++) {
    const t = (x - bodyLeft) / (size - 1);
    const bot = sampleProfile(genome.bottomProfile, t) * halfH;
    const edge = midY + warpAt(t) + Math.round(bot);
    if ((x - x0) % 2 === 0) {
      set(g, x, edge - 1, tooth);
      set(g, x, edge - 2, shade(tooth, -0.15));
    }
  }
}

// ───────────────────────────────────────────────────────── post passes

/** 1px outline: any transparent cell adjacent to an opaque cell -> outline. */
function outline(g: Grid, color: string): void {
  const add: number[] = [];
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      if (get(g, x, y) !== null) continue;
      if (
        get(g, x - 1, y) ||
        get(g, x + 1, y) ||
        get(g, x, y - 1) ||
        get(g, x, y + 1)
      )
        add.push(idx(g, x, y));
    }
  for (const i of add) g.px[i] = color;
}

/** Bright halo behind glowing pixels so bioluminescence reads as light. */
function glowPass(g: Grid, pal: Genome["palette"]): void {
  // collect current glow/lumen pixels, paint a faint teal aura into empty cells
  const glowCells: [number, number][] = [];
  for (let y = 0; y < g.h; y++)
    for (let x = 0; x < g.w; x++) {
      const c = get(g, x, y);
      if (c === pal.glow || c === pal.lumen) glowCells.push([x, y]);
    }
  const aura = mixHex(pal.lumen, "#04080b", 0.45);
  for (const [x, y] of glowCells)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (get(g, nx, ny) === null) set(g, nx, ny, aura);
    }
}

/** Flatten the color grid into RGBA8 for ImageData. */
function blit(g: Grid): DrawResult {
  const rgba = new Uint8ClampedArray(g.w * g.h * 4);
  for (let i = 0; i < g.px.length; i++) {
    const c = g.px[i];
    const o = i * 4;
    if (c === null) {
      rgba[o + 3] = 0;
      continue;
    }
    const int = parseInt(c.slice(1), 16);
    rgba[o] = (int >> 16) & 255;
    rgba[o + 1] = (int >> 8) & 255;
    rgba[o + 2] = int & 255;
    rgba[o + 3] = 255;
  }
  return { width: g.w, height: g.h, rgba };
}
