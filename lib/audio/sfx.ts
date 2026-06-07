/*
 * CETUS audio — SFX synthesis.
 *
 * One synth function per SfxName. Each is short, musical (not beepy), and
 * self-cleaning via the voice helpers. All voices route into a single `out`
 * node (the master gain) supplied by the caller. A per-call `gain` scales the
 * whole event; `rate` shifts pitch (multiplies frequencies / playback rate),
 * letting the store vary repeated ticks like `reel`.
 */

import type { SfxName } from "@/lib/types";
import { osc, noise, lowpass, bandpass } from "./voice";

export interface SfxOpts {
  gain?: number;
  rate?: number;
}

type Synth = (ctx: AudioContext, out: AudioNode, g: number, rate: number) => void;

/** Equal-tempered note → Hz, A4 = 440. */
function hz(semisFromA4: number): number {
  return 440 * Math.pow(2, semisFromA4 / 12);
}

const SYNTHS: Record<SfxName, Synth> = {
  // soft whoosh + plink: line hitting water
  cast(ctx, out, g, rate) {
    const t = ctx.currentTime;
    const f = lowpass(ctx, 900, 0.7);
    // a swelling/closing band of noise = the cast arc
    f.frequency.setValueAtTime(400, t);
    f.frequency.linearRampToValueAtTime(1400, t + 0.12);
    f.frequency.linearRampToValueAtTime(500, t + 0.32);
    noise(ctx, {
      seconds: 0.34,
      peak: 0.18 * g,
      attack: 0.06,
      decay: 0.26,
      filter: f,
      out,
      shape: (x) => Math.sin(Math.PI * x), // arc swell
    });
    // the plink — a short sine droplet a beat after launch
    osc(ctx, {
      type: "sine",
      freq: 880 * rate,
      glideTo: 660 * rate,
      glideTime: 0.08,
      peak: 0.12 * g,
      attack: 0.002,
      decay: 0.12,
      release: 0.08,
      when: t + 0.18,
      out,
    });
  },

  // tight tick/click during reeling
  reel(ctx, out, g, rate) {
    const bp = bandpass(ctx, 2600 * rate, 6);
    noise(ctx, {
      seconds: 0.03,
      peak: 0.16 * g,
      attack: 0.001,
      decay: 0.022,
      filter: bp,
      out,
    });
  },

  // bright rising two-note blip — success
  "strike-good"(ctx, out, g, rate) {
    const t = ctx.currentTime;
    osc(ctx, {
      type: "triangle",
      freq: hz(4) * rate, // C#5-ish
      peak: 0.16 * g,
      attack: 0.003,
      decay: 0.09,
      release: 0.06,
      when: t,
      out,
    });
    osc(ctx, {
      type: "triangle",
      freq: hz(11) * rate, // up a fifth+
      peak: 0.18 * g,
      attack: 0.003,
      decay: 0.12,
      release: 0.08,
      when: t + 0.07,
      out,
    });
  },

  // dull descending thunk — miss
  "strike-miss"(ctx, out, g, rate) {
    const f = lowpass(ctx, 600, 1);
    osc(ctx, {
      type: "sine",
      freq: 300 * rate,
      glideTo: 150 * rate,
      glideTime: 0.16,
      peak: 0.22 * g,
      attack: 0.004,
      decay: 0.18,
      release: 0.1,
      through: f,
      out,
    });
    noise(ctx, {
      seconds: 0.1,
      peak: 0.06 * g,
      attack: 0.002,
      decay: 0.09,
      filter: lowpass(ctx, 400, 0.7),
      out,
    });
  },

  // warm 2–3 note arpeggio resolving up — satisfying catch
  catch(ctx, out, g, rate) {
    const t = ctx.currentTime;
    const notes = [0, 4, 7]; // major triad
    notes.forEach((n, i) => {
      osc(ctx, {
        type: "triangle",
        freq: hz(n) * rate,
        peak: 0.15 * g,
        attack: 0.004,
        decay: 0.16,
        sustain: 0.2,
        hold: 0.04,
        release: 0.12,
        when: t + i * 0.07,
        out,
      });
    });
  },

  // richer, brighter flourish with shimmer — trophy
  trophy(ctx, out, g, rate) {
    const t = ctx.currentTime;
    const notes = [0, 4, 7, 12];
    notes.forEach((n, i) => {
      const when = t + i * 0.08;
      // detuned layers = shimmer
      for (const d of [-6, 6]) {
        osc(ctx, {
          type: "triangle",
          freq: hz(n) * rate,
          detune: d,
          peak: 0.1 * g,
          attack: 0.004,
          decay: 0.2,
          sustain: 0.25,
          hold: 0.05,
          release: 0.18,
          when,
          out,
        });
      }
      // a sine sparkle an octave up
      osc(ctx, {
        type: "sine",
        freq: hz(n + 12) * rate,
        peak: 0.05 * g,
        attack: 0.002,
        decay: 0.14,
        release: 0.1,
        when: when + 0.01,
        out,
      });
    });
  },

  // wet descending squelch — spoil
  spoil(ctx, out, g, rate) {
    const t = ctx.currentTime;
    const f = lowpass(ctx, 700, 3);
    f.frequency.setValueAtTime(700, t);
    f.frequency.exponentialRampToValueAtTime(120, t + 0.3);
    osc(ctx, {
      type: "sawtooth",
      freq: 220 * rate,
      glideTo: 70 * rate,
      glideTime: 0.3,
      peak: 0.14 * g,
      attack: 0.01,
      decay: 0.3,
      release: 0.1,
      through: f,
      out,
    });
    noise(ctx, {
      seconds: 0.3,
      peak: 0.1 * g,
      attack: 0.02,
      decay: 0.26,
      filter: lowpass(ctx, 500, 2),
      out,
      shape: (x) => 1 - x, // wet fade
    });
  },

  // coins: quick metallic bandpassed blips — sell
  sell(ctx, out, g, rate) {
    const t = ctx.currentTime;
    const tones = [0, 0.04, 0.07, 0.13];
    tones.forEach((dt, i) => {
      const base = (1800 + i * 220) * rate;
      const bp = bandpass(ctx, base, 8);
      noise(ctx, {
        seconds: 0.05,
        peak: 0.11 * g,
        attack: 0.001,
        decay: 0.04,
        filter: bp,
        when: t + dt,
        out,
      });
      osc(ctx, {
        type: "sine",
        freq: base,
        peak: 0.05 * g,
        attack: 0.001,
        decay: 0.05,
        release: 0.03,
        when: t + dt,
        out,
      });
    });
  },

  // confident ascending chord/sweep — upgrade
  upgrade(ctx, out, g, rate) {
    const t = ctx.currentTime;
    const f = lowpass(ctx, 600, 1);
    f.frequency.setValueAtTime(600, t);
    f.frequency.exponentialRampToValueAtTime(4000, t + 0.35);
    // a sweep up under a triad
    osc(ctx, {
      type: "sawtooth",
      freq: 160 * rate,
      glideTo: 480 * rate,
      glideTime: 0.35,
      peak: 0.1 * g,
      attack: 0.01,
      decay: 0.3,
      sustain: 0.3,
      hold: 0.05,
      release: 0.18,
      through: f,
      out,
    });
    [0, 4, 7].forEach((n) => {
      osc(ctx, {
        type: "triangle",
        freq: hz(n) * rate,
        peak: 0.1 * g,
        attack: 0.02,
        decay: 0.25,
        sustain: 0.3,
        hold: 0.08,
        release: 0.22,
        when: t + 0.16,
        out,
      });
    });
  },

  // quiet neutral tick — menu tap
  ui(ctx, out, g, rate) {
    osc(ctx, {
      type: "sine",
      freq: 1320 * rate,
      peak: 0.07 * g,
      attack: 0.001,
      decay: 0.04,
      release: 0.03,
      out,
    });
  },

  // low wooden hull-knock — bump
  bump(ctx, out, g, rate) {
    const t = ctx.currentTime;
    const f = lowpass(ctx, 360, 1.2);
    osc(ctx, {
      type: "sine",
      freq: 150 * rate,
      glideTo: 80 * rate,
      glideTime: 0.1,
      peak: 0.26 * g,
      attack: 0.002,
      decay: 0.14,
      release: 0.08,
      through: f,
      out,
    });
    // wood click transient
    noise(ctx, {
      seconds: 0.02,
      peak: 0.1 * g,
      attack: 0.001,
      decay: 0.018,
      filter: bandpass(ctx, 1200, 3),
      when: t,
      out,
    });
  },

  // gentle rope/wood settle, warm + final — dock
  dock(ctx, out, g, rate) {
    const t = ctx.currentTime;
    const f = lowpass(ctx, 500, 0.8);
    osc(ctx, {
      type: "sine",
      freq: 130 * rate,
      glideTo: 98 * rate,
      glideTime: 0.4,
      peak: 0.2 * g,
      attack: 0.02,
      decay: 0.3,
      sustain: 0.3,
      hold: 0.1,
      release: 0.3,
      through: f,
      out,
    });
    // a soft rope creak (filtered noise sweep down)
    const nf = lowpass(ctx, 800, 1.5);
    nf.frequency.setValueAtTime(900, t);
    nf.frequency.linearRampToValueAtTime(300, t + 0.4);
    noise(ctx, {
      seconds: 0.4,
      peak: 0.06 * g,
      attack: 0.05,
      decay: 0.34,
      filter: nf,
      when: t,
      out,
    });
  },

  // low dissonant rising swell — unsettling
  "panic-rise"(ctx, out, g, rate) {
    const t = ctx.currentTime;
    const f = lowpass(ctx, 200, 2);
    f.frequency.setValueAtTime(180, t);
    f.frequency.exponentialRampToValueAtTime(1100, t + 0.9);
    // two detuned saws a tritone apart = dissonance
    const base = 70 * rate;
    for (const [mult, det] of [
      [1, -8],
      [Math.pow(2, 6 / 12), 8], // tritone
    ] as const) {
      osc(ctx, {
        type: "sawtooth",
        freq: base * mult,
        glideTo: base * mult * 1.7,
        glideTime: 0.9,
        detune: det,
        peak: 0.12 * g,
        attack: 0.4,
        decay: 0.3,
        sustain: 0.7,
        hold: 0.2,
        release: 0.3,
        through: f,
        out,
      });
    }
  },

  // sharp inhale-like reverse hit + sub thud — phantom scare
  "panic-snap"(ctx, out, g, rate) {
    const t = ctx.currentTime;
    // reverse-swell noise (rises into the hit) via inverted shape
    const f = bandpass(ctx, 2000, 1.2);
    f.frequency.setValueAtTime(600, t);
    f.frequency.exponentialRampToValueAtTime(3000, t + 0.16);
    noise(ctx, {
      seconds: 0.18,
      peak: 0.22 * g,
      attack: 0.16, // long rise = the inhale
      decay: 0.02, // snaps off
      filter: f,
      when: t,
      out,
      shape: (x) => x * x, // backloaded energy
    });
    // sub thud lands as the inhale snaps
    const lf = lowpass(ctx, 200, 1);
    osc(ctx, {
      type: "sine",
      freq: 110 * rate,
      glideTo: 44 * rate,
      glideTime: 0.18,
      peak: 0.3 * g,
      attack: 0.002,
      decay: 0.22,
      release: 0.1,
      when: t + 0.15,
      through: lf,
      out,
    });
  },
};

/** Render one SFX event into `out`. No-op if the name is unknown. */
export function playSfx(
  ctx: AudioContext,
  out: AudioNode,
  name: SfxName,
  opts?: SfxOpts,
): void {
  const synth = SYNTHS[name];
  if (!synth) return;
  const g = Math.max(0, opts?.gain ?? 1);
  const rate = Math.max(0.01, opts?.rate ?? 1);
  synth(ctx, out, g, rate);
}
