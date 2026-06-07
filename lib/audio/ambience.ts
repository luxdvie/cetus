/*
 * CETUS audio — ambience bed engine.
 *
 * One looping, evolving bed per AmbienceMood. Each bed is a persistent graph of
 * oscillators/noise/LFOs that runs continuously while active and is crossfaded
 * against the others through a per-bed gain. `setAmbience` ramps the target bed
 * up and all others down; "none" fades everything out.
 *
 * Beds never stop their sources once started (they're drones); we only move
 * gains. This keeps crossfades click-free and avoids re-spawning voices.
 *
 * `setDread(v)` (0..1) continuously morphs the night and abyss beds: opens
 * their lowpass, raises a dissonant partial, and deepens a slow tremolo LFO —
 * the bed sours as panic climbs.
 */

import type { AmbienceMood } from "@/lib/types";

const FADE = 1.4; // crossfade seconds
const FADE_OUT = 1.8; // slower fade to silence

type BedMood = Exclude<AmbienceMood, "none">;

interface Bed {
  /** Per-bed output gain, child of the shared ambience bus. */
  gain: GainNode;
  /** Lazily built sources; null until first activation. */
  built: boolean;
  build(ctx: AudioContext, dest: GainNode): void;
  /** Push current dread (0..1) into dread-sensitive params. */
  dread?(ctx: AudioContext, v: number): void;
}

export class AmbienceEngine {
  private ctx: AudioContext;
  private bus: GainNode;
  private beds: Record<BedMood, Bed>;
  private current: AmbienceMood = "none";
  private dreadValue = 0;

  constructor(ctx: AudioContext, bus: GainNode) {
    this.ctx = ctx;
    this.bus = bus;
    this.beds = {
      port: this.makePort(),
      day: this.makeDay(),
      night: this.makeNight(),
      abyss: this.makeAbyss(),
    };
  }

  /** Crossfade to `mood`. "none" fades all beds to silence. */
  set(mood: AmbienceMood): void {
    if (mood === this.current) return;
    this.current = mood;
    const now = this.ctx.currentTime;

    (Object.keys(this.beds) as BedMood[]).forEach((key) => {
      const bed = this.beds[key];
      const active = key === mood;
      if (active && !bed.built) {
        bed.build(this.ctx, bed.gain);
        bed.built = true;
        bed.dread?.(this.ctx, this.dreadValue);
      }
      const target = active ? 1 : 0;
      const g = bed.gain.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(target, now + (active ? FADE : FADE_OUT));
    });
  }

  /** Morph the active dread-sensitive bed. Stored even when no bed is built. */
  setDread(v: number): void {
    this.dreadValue = Math.min(1, Math.max(0, v));
    (Object.keys(this.beds) as BedMood[]).forEach((key) => {
      const bed = this.beds[key];
      if (bed.built) bed.dread?.(this.ctx, this.dreadValue);
    });
  }

  // ───────────────────────────── shared builders

  private newBed(
    build: (ctx: AudioContext, out: GainNode) => Bed["dread"] | void,
  ): Bed {
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    gain.connect(this.bus);
    const bed: Bed = {
      gain,
      built: false,
      build: (ctx, out) => {
        const dread = build(ctx, out);
        if (dread) bed.dread = dread;
      },
    };
    return bed;
  }

  /** A continuously running drone oscillator. Never stopped. */
  private drone(
    ctx: AudioContext,
    type: OscillatorType,
    freq: number,
    detune: number,
    out: AudioNode,
  ): OscillatorNode {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    o.connect(out);
    o.start();
    return o;
  }

  /** A slow sine LFO modulating `param` around `center` by `depth`. */
  private lfo(
    ctx: AudioContext,
    rate: number,
    depth: number,
    center: number,
    param: AudioParam,
  ): { osc: OscillatorNode; depth: GainNode } {
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = rate;
    const d = ctx.createGain();
    d.gain.value = depth;
    param.value = center;
    o.connect(d);
    d.connect(param);
    o.start();
    return { osc: o, depth: d };
  }

  /** Looping filtered-noise source (wind/water wash). Never stopped. */
  private noiseLoop(ctx: AudioContext, filter: BiquadFilterNode, out: AudioNode): void {
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(filter);
    filter.connect(out);
    src.start();
  }

  // ───────────────────────────── port: warm + safe

  private makePort(): Bed {
    return this.newBed((ctx, out) => {
      const mix = ctx.createGain();
      mix.gain.value = 0.5;
      mix.connect(out);
      // slow low drone, faint movement
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 500;
      const a = this.drone(ctx, "sine", 98, -4, lp); // G2
      const b = this.drone(ctx, "sine", 147, 5, lp); // D3 (fifth)
      void a;
      void b;
      lp.connect(mix);
      this.lfo(ctx, 0.08, 0.06, 0.5, mix.gain); // gentle breath
      // faint high glints
      const gl = ctx.createGain();
      gl.gain.value = 0.04;
      gl.connect(out);
      const glLp = ctx.createBiquadFilter();
      glLp.type = "bandpass";
      glLp.frequency.value = 2400;
      glLp.Q.value = 2;
      this.noiseLoop(ctx, glLp, gl);
      this.lfo(ctx, 0.13, 0.035, 0.04, gl.gain);
    });
  }

  // ───────────────────────────── day: open sea calm

  private makeDay(): Bed {
    return this.newBed((ctx, out) => {
      // soft wind/water wash
      const wind = ctx.createGain();
      wind.gain.value = 0.12;
      wind.connect(out);
      const wlp = ctx.createBiquadFilter();
      wlp.type = "lowpass";
      wlp.frequency.value = 700;
      wlp.Q.value = 0.7;
      this.noiseLoop(ctx, wlp, wind);
      this.lfo(ctx, 0.06, 0.05, 0.12, wind.gain);
      this.lfo(ctx, 0.05, 250, 700, wlp.frequency); // wash opens/closes

      // occasional sparse sine swells — a calm horizon
      const swell = ctx.createGain();
      swell.gain.value = 0.0;
      swell.connect(out);
      const o = this.drone(ctx, "sine", 220, 3, swell); // A3
      void o;
      // very slow tremolo gates the swell in and out
      this.lfo(ctx, 0.035, 0.05, 0.05, swell.gain);
    });
  }

  // ───────────────────────────── night: ominous, dread-reactive

  private makeNight(): Bed {
    return this.newBed((ctx, out) => {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 320;
      lp.Q.value = 1;
      lp.connect(out);

      // low detuned drone — slow beating between near-unison voices
      this.drone(ctx, "sawtooth", 55, -7, lp); // A1
      this.drone(ctx, "sawtooth", 55, 9, lp); // beats against the first
      this.drone(ctx, "sine", 82.4, 0, lp); // E2 — perfect-ish fifth, stable

      // dissonant partial, raised by dread (a minor 2nd above the fifth)
      const dissGain = ctx.createGain();
      dissGain.gain.value = 0; // silent until dread
      dissGain.connect(lp);
      this.drone(ctx, "sawtooth", 87.3, 4, dissGain); // F2 — sours the chord

      // distant groans: very slow pitch-bent low sine, gated low
      const groan = ctx.createGain();
      groan.gain.value = 0.06;
      groan.connect(lp);
      const go = ctx.createOscillator();
      go.type = "sine";
      go.frequency.value = 70;
      go.connect(groan);
      go.start();
      // slow random-ish bend via a sub LFO on frequency
      this.lfo(ctx, 0.023, 18, 70, go.frequency);
      this.lfo(ctx, 0.017, 0.04, 0.06, groan.gain);

      // tremolo LFO on the whole bed, deepened by dread
      const trem = ctx.createGain();
      trem.gain.value = 1;
      lp.disconnect();
      lp.connect(trem);
      trem.connect(out);
      const tremLfo = this.lfo(ctx, 0.2, 0.0, 1.0, trem.gain);

      // dread morph: filter brightness, dissonant partial level, tremolo depth+rate
      return (c, v) => {
        const t = c.currentTime;
        lp.frequency.setTargetAtTime(320 + v * 1500, t, 0.4);
        dissGain.gain.setTargetAtTime(v * 0.09, t, 0.5);
        tremLfo.depth.gain.setTargetAtTime(v * 0.45, t, 0.4);
        tremLfo.osc.frequency.setTargetAtTime(0.2 + v * 1.6, t, 0.4);
      };
    });
  }

  // ───────────────────────────── abyss: deepest dread, dread-reactive

  private makeAbyss(): Bed {
    return this.newBed((ctx, out) => {
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 160;
      lp.Q.value = 1.2;

      const trem = ctx.createGain();
      trem.gain.value = 1;
      lp.connect(trem);
      trem.connect(out);

      // sub-bass pressure
      this.drone(ctx, "sine", 32.7, 0, lp); // C1
      this.drone(ctx, "sine", 34.6, 6, lp); // beats — pressure wobble

      // sparse metallic groans — detuned saw through a resonant bandpass
      const metal = ctx.createGain();
      metal.gain.value = 0.05;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 220;
      bp.Q.value = 9;
      bp.connect(metal);
      metal.connect(out);
      this.drone(ctx, "sawtooth", 110, -11, bp);
      this.lfo(ctx, 0.013, 60, 220, bp.frequency); // groan drifts
      this.lfo(ctx, 0.011, 0.045, 0.05, metal.gain);

      // dissonant sub partial, raised by dread
      const diss = ctx.createGain();
      diss.gain.value = 0;
      diss.connect(lp);
      this.drone(ctx, "sine", 49, 0, diss); // minor-third-ish against C1

      // near-subsonic pulse
      const pulse = ctx.createGain();
      pulse.gain.value = 0.0;
      pulse.connect(out);
      this.drone(ctx, "sine", 24, 0, pulse);
      const pulseLfo = this.lfo(ctx, 0.35, 0.06, 0.06, pulse.gain);

      const tremLfo = this.lfo(ctx, 0.18, 0.0, 1.0, trem.gain);

      return (c, v) => {
        const t = c.currentTime;
        lp.frequency.setTargetAtTime(160 + v * 700, t, 0.5);
        diss.gain.setTargetAtTime(v * 0.1, t, 0.6);
        tremLfo.depth.gain.setTargetAtTime(v * 0.4, t, 0.5);
        tremLfo.osc.frequency.setTargetAtTime(0.18 + v * 1.0, t, 0.5);
        pulseLfo.osc.frequency.setTargetAtTime(0.35 + v * 0.9, t, 0.5);
      };
    });
  }
}
