/*
 * CETUS audio — context & master graph.
 *
 * Lazy, SSR-safe AudioContext. We never touch `window`/`AudioContext` at module
 * top level; the context is built on the first user-gesture-driven call. If the
 * platform has no WebAudio, every accessor returns null and callers no-op.
 *
 * Graph:
 *   sfx voices ─┐
 *               ├─▶ masterGain ─▶ destination
 *   ambienceGain┘
 *
 * `masterGain` carries the user master volume AND the enable/disable mute.
 * `ambienceGain` is the crossfade bus the ambience engine fades against.
 */

export interface AudioGraph {
  ctx: AudioContext;
  /** Everything routes through here. Carries master volume * mute. */
  master: GainNode;
  /** Ambience bed bus. SFX connect to `master` directly, not through this. */
  ambience: GainNode;
}

type WindowWithWebkit = typeof globalThis & {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
};

let graph: AudioGraph | null = null;
let unavailable = false;

/** True only in a browser with a usable AudioContext constructor. */
function audioCtor(): typeof AudioContext | null {
  if (typeof window === "undefined") return null;
  const w = window as WindowWithWebkit;
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

/**
 * Build (once) and return the audio graph, or null if WebAudio is unavailable.
 * Safe to call repeatedly. Must be reached from a user gesture for the context
 * to actually start producing sound on locked-down browsers.
 */
export function ensureGraph(): AudioGraph | null {
  if (graph) return graph;
  if (unavailable) return null;

  const Ctor = audioCtor();
  if (!Ctor) {
    unavailable = true;
    return null;
  }

  let ctx: AudioContext;
  try {
    ctx = new Ctor();
  } catch {
    unavailable = true;
    return null;
  }

  const master = ctx.createGain();
  master.gain.value = MASTER_DEFAULT;
  master.connect(ctx.destination);

  const ambience = ctx.createGain();
  ambience.gain.value = 1;
  ambience.connect(master);

  graph = { ctx, master, ambience };
  return graph;
}

/** Returns the live graph if it has already been created, else null. */
export function peekGraph(): AudioGraph | null {
  return graph;
}

/** Best-effort resume; some browsers create the context suspended. */
export function resume(): void {
  const g = ensureGraph();
  if (!g) return;
  if (g.ctx.state === "suspended") {
    void g.ctx.resume();
  }
}

/** Default master gain — leaves headroom; everything is short and layered. */
export const MASTER_DEFAULT = 0.7;
