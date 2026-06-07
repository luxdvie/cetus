/*
 * CETUS audio — low-level voice helpers.
 *
 * Small, allocation-light primitives the SFX and ambience engines build from:
 * scheduled oscillators with ADSR gain envelopes, shaped noise buffers, and
 * self-cleaning teardown so nothing leaks. Every voice stops its sources after
 * the envelope tail and disconnects on `ended`.
 */

/** Shaped-noise cache, keyed by integer sample length. */
const noiseCache = new Map<number, AudioBuffer>();

/**
 * A mono white-noise buffer of `seconds` length. Cached per-context by length.
 * `shape` applies an amplitude curve across the buffer (0..1 progress → gain).
 */
export function noiseBuffer(
  ctx: AudioContext,
  seconds: number,
  shape?: (t: number) => number,
): AudioBuffer {
  const len = Math.max(1, Math.floor(seconds * ctx.sampleRate));
  if (!shape) {
    const cached = noiseCache.get(len);
    if (cached) return cached;
  }
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    data[i] = shape ? w * shape(i / len) : w;
  }
  if (!shape) noiseCache.set(len, buf);
  return buf;
}

export interface OscOpts {
  type?: OscillatorType;
  /** Start frequency. */
  freq: number;
  /** Optional glide target reached at `glideTime` (exponential). */
  glideTo?: number;
  glideTime?: number;
  detune?: number;
  /** Peak gain of the ADSR. */
  peak: number;
  attack?: number;
  decay?: number;
  /** Sustain as fraction of peak (0..1). */
  sustain?: number;
  hold?: number;
  release?: number;
  /** When to start, ctx-time. Defaults to now. */
  when?: number;
  /** Destination node. */
  out: AudioNode;
  /** Optional insert (e.g. a filter) between osc and `out`. */
  through?: AudioNode;
}

/**
 * One scheduled oscillator voice with an ADSR envelope. Returns the total
 * voice duration; the oscillator stops and disconnects itself after the tail.
 */
export function osc(ctx: AudioContext, o: OscOpts): number {
  const t0 = o.when ?? ctx.currentTime;
  const attack = o.attack ?? 0.005;
  const decay = o.decay ?? 0.06;
  const sustain = o.sustain ?? 0.0;
  const hold = o.hold ?? 0.0;
  const release = o.release ?? 0.08;
  const susLevel = Math.max(0.0001, o.peak * sustain);

  const node = ctx.createOscillator();
  node.type = o.type ?? "sine";
  node.frequency.setValueAtTime(o.freq, t0);
  if (o.glideTo !== undefined) {
    node.frequency.exponentialRampToValueAtTime(
      Math.max(1, o.glideTo),
      t0 + (o.glideTime ?? decay),
    );
  }
  if (o.detune) node.detune.setValueAtTime(o.detune, t0);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(o.peak, t0 + attack);
  env.gain.exponentialRampToValueAtTime(susLevel, t0 + attack + decay);
  const relStart = t0 + attack + decay + hold;
  env.gain.setValueAtTime(susLevel, relStart);
  env.gain.exponentialRampToValueAtTime(0.0001, relStart + release);

  node.connect(env);
  if (o.through) {
    env.connect(o.through);
    o.through.connect(o.out);
  } else {
    env.connect(o.out);
  }

  const end = relStart + release + 0.02;
  node.start(t0);
  node.stop(end);
  node.onended = () => {
    node.disconnect();
    env.disconnect();
    if (o.through) {
      try {
        o.through.disconnect();
      } catch {
        /* may be shared; ignore */
      }
    }
  };
  return end - t0;
}

export interface NoiseOpts {
  seconds: number;
  peak: number;
  attack?: number;
  decay?: number;
  when?: number;
  out: AudioNode;
  filter?: BiquadFilterNode;
  shape?: (t: number) => number;
}

/**
 * A one-shot shaped-noise burst with a percussive AD envelope. Self-cleaning.
 */
export function noise(ctx: AudioContext, n: NoiseOpts): number {
  const t0 = n.when ?? ctx.currentTime;
  const attack = n.attack ?? 0.003;
  const decay = n.decay ?? n.seconds;

  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(ctx, n.seconds, n.shape);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(n.peak, t0 + attack);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);

  src.connect(env);
  if (n.filter) {
    env.connect(n.filter);
    n.filter.connect(n.out);
  } else {
    env.connect(n.out);
  }

  const end = t0 + attack + decay + 0.02;
  src.start(t0);
  src.stop(end);
  src.onended = () => {
    src.disconnect();
    env.disconnect();
    if (n.filter) {
      try {
        n.filter.disconnect();
      } catch {
        /* ignore */
      }
    }
  };
  return end - t0;
}

/** Convenience: a fresh lowpass filter. */
export function lowpass(ctx: AudioContext, freq: number, q = 0.7): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = "lowpass";
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

/** Convenience: a fresh bandpass filter. */
export function bandpass(ctx: AudioContext, freq: number, q = 4): BiquadFilterNode {
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}
