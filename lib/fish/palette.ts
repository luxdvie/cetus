/*
 * CETUS — fish palette resolution. seed/tint -> a 3..5 stop color ramp plus
 * glow + outline colors, all kept inside the game's locked mood: desaturated
 * deep-sea tones (slate blue, teal, rust, bone, sickly green). Never candy.
 *
 * The ramp is dark dorsal -> mid flank -> light belly, with one accent and a
 * bioluminescent `lumen` stop reserved for glow features. We work in HSL so we
 * can pin saturation/lightness into the brand's range and only let HUE roam.
 */

import { Rng } from "@/lib/rng";

export interface PaletteRamp {
  /** Darkest — dorsal / outline-adjacent shadow. */
  dark: string;
  /** Mid flank. */
  mid: string;
  /** Belly highlight. */
  light: string;
  /** Pattern / fin accent. */
  accent: string;
  /** Bioluminescent stop — teal/cyan, used on lure, dots, eye. */
  lumen: string;
  /** Outline color (near-abyss). */
  outline: string;
  /** Bright glow halo color (only meaningful when glows). */
  glow: string;
}

/** Brand-locked anchor hues (degrees). The deep's allowable palette. */
const HUE_SLATE = 205; // slate blue
const HUE_TEAL = 172; // lumen teal
const HUE_RUST = 24; // rust / ember
const HUE_SICK = 78; // sickly green / rot
const HUE_BONE = 44; // bone / sand

const BASE_HUES = [HUE_SLATE, HUE_TEAL, HUE_RUST, HUE_SICK, HUE_BONE] as const;

function hsl(h: number, s: number, l: number): string {
  // wrap + clamp
  h = ((h % 360) + 360) % 360;
  s = clamp01(s);
  l = clamp01(l);
  const a = s * Math.min(l, 1 - l);
  const f = (n: number): number => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * c);
  };
  return rgbHex(f(0), f(8), f(4));
}

function rgbHex(r: number, g: number, b: number): string {
  const h = (n: number) => n.toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/** Parse a #rrggbb hex into HSL. Used to seed the ramp from a tint hint. */
function hexToHsl(hex: string): { h: number; s: number; l: number } {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return { h: HUE_SLATE, s: 0.3, l: 0.4 };
  const int = parseInt(m[1], 16);
  const r = ((int >> 16) & 255) / 255;
  const g = ((int >> 8) & 255) / 255;
  const b = (int & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  const d = max - min;
  if (d > 0.0001) {
    s = d / (1 - Math.abs(2 * l - 1));
    switch (max) {
      case r:
        h = ((g - b) / d) % 6;
        break;
      case g:
        h = (b - r) / d + 2;
        break;
      default:
        h = (r - g) / d + 4;
    }
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s, l };
}

export interface PaletteOpts {
  glows: boolean;
  aberrant: boolean;
  tint?: { base: string; accent: string };
}

export function resolvePalette(rng: Rng, opts: PaletteOpts): PaletteRamp {
  // Base hue: from tint hint if given, else a brand anchor + small wander.
  let baseHue: number;
  let baseSat: number;
  if (opts.tint) {
    const t = hexToHsl(opts.tint.base);
    baseHue = t.h + rng.range(-12, 12);
    baseSat = clamp01(t.s * 0.7 + 0.1); // pull toward desaturated
  } else {
    baseHue = rng.pick(BASE_HUES) + rng.range(-14, 14);
    baseSat = rng.range(0.18, 0.4);
  }

  // Deep-sea: low saturation, dark dorsal climbing to a paler belly.
  const darkL = rng.range(0.12, 0.2);
  const midL = darkL + rng.range(0.1, 0.18);
  const lightL = midL + rng.range(0.16, 0.26);

  const dark = hsl(baseHue, baseSat * 1.05, darkL);
  const mid = hsl(baseHue + rng.range(-6, 6), baseSat, midL);
  // belly is desaturated, slightly warmer -> bone-ward
  const light = hsl(
    baseHue + rng.range(-4, 18),
    baseSat * 0.55,
    Math.min(0.7, lightL),
  );

  // Accent: either a contrasting brand hue, or the tint accent.
  let accentHue: number;
  let accentSat: number;
  let accentL: number;
  if (opts.tint) {
    const a = hexToHsl(opts.tint.accent);
    accentHue = a.h + rng.range(-10, 10);
    accentSat = clamp01(a.s * 0.7 + 0.12);
    accentL = rng.range(0.34, 0.5);
  } else {
    // jump to a different anchor for contrast (rust on a blue fish, etc.)
    const alt = rng.pick([HUE_RUST, HUE_TEAL, HUE_SICK, HUE_BONE]);
    accentHue = alt + rng.range(-12, 12);
    accentSat = rng.range(0.3, 0.55);
    accentL = rng.range(0.32, 0.5);
  }
  const accent = hsl(accentHue, accentSat, accentL);

  // Lumen: always the brand teal, bright. Brightness scales when it glows.
  const lumenL = opts.glows ? rng.range(0.55, 0.66) : rng.range(0.46, 0.54);
  const lumen = hsl(HUE_TEAL + rng.range(-6, 6), rng.range(0.5, 0.68), lumenL);
  const glow = hsl(HUE_TEAL + rng.range(-4, 4), 0.7, 0.78);

  // Outline: near-abyss, tinted by the base hue so it isn't dead black.
  const outline = hsl(baseHue, baseSat * 0.6, rng.range(0.06, 0.1));

  return { dark, mid, light, accent, lumen, outline, glow };
}

/** Mix two hex colors by t (0 = a, 1 = b). For shading ramps. */
export function mixHex(a: string, b: string, t: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const ar = (pa >> 16) & 255;
  const ag = (pa >> 8) & 255;
  const ab = pa & 255;
  const br = (pb >> 16) & 255;
  const bg = (pb >> 8) & 255;
  const bb = pb & 255;
  const f = clamp01(t);
  return rgbHex(
    Math.round(ar + (br - ar) * f),
    Math.round(ag + (bg - ag) * f),
    Math.round(ab + (bb - ab) * f),
  );
}

/** Darken/lighten a hex toward black/white by amount (-1..1). */
export function shade(hex: string, amt: number): string {
  return amt < 0 ? mixHex(hex, "#000000", -amt) : mixHex(hex, "#ffffff", amt);
}
