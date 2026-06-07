/*
 * CETUS audio — public singleton.
 *
 * All sound is synthesized at runtime via WebAudio; there are no asset files.
 * This module exports `audio`, an SSR-safe singleton implementing CetusAudio.
 * Nothing touches `window`/`AudioContext` until `unlock()` (or any play call)
 * is reached from a user gesture. If WebAudio is unavailable, every method is a
 * silent no-op.
 *
 * The store owns persistence (enabled flag, master volume, panic→dread). This
 * layer holds those values in memory and applies them to the live graph, so a
 * mood/volume/dread set before unlock is replayed once the context exists.
 */

import type { SfxName, AmbienceMood } from "@/lib/types";
import { ensureGraph, resume, MASTER_DEFAULT } from "./context";
import { playSfx, type SfxOpts } from "./sfx";
import { AmbienceEngine } from "./ambience";

export interface CetusAudio {
  /** Resume/create the context. Call on first user gesture. Safe to call repeatedly. */
  unlock(): void;
  play(name: SfxName, opts?: { gain?: number; rate?: number }): void;
  /** Crossfade the looping ambience bed to a mood. "none" fades out. */
  setAmbience(mood: AmbienceMood): void;
  /** Master enable/disable; persists nothing (store owns persistence). */
  setEnabled(enabled: boolean): void;
  isEnabled(): boolean;
  /** Master volume 0..1. */
  setMasterGain(v: number): void;
  /** Continuous dread parameter 0..1 driven by panic level — darkens the night bed. */
  setDread(v: number): void;
}

class CetusAudioImpl implements CetusAudio {
  // Desired state, authoritative even before the graph exists.
  private enabled = true;
  private masterGain = MASTER_DEFAULT;
  private dread = 0;
  private mood: AmbienceMood = "none";

  private ambienceEngine: AmbienceEngine | null = null;

  unlock(): void {
    const g = ensureGraph();
    if (!g) return;
    resume();
    if (!this.ambienceEngine) {
      this.ambienceEngine = new AmbienceEngine(g.ctx, g.ambience);
    }
    // Replay desired state onto the freshly built graph.
    this.applyMaster();
    this.ambienceEngine.setDread(this.dread);
    this.ambienceEngine.set(this.mood);
  }

  play(name: SfxName, opts?: SfxOpts): void {
    if (!this.enabled) return;
    const g = ensureGraph();
    if (!g) return;
    // A play call is itself a gesture opportunity; make sure we're running.
    resume();
    playSfx(g.ctx, g.master, name, opts);
  }

  setAmbience(mood: AmbienceMood): void {
    this.mood = mood;
    if (!this.ambienceEngine) {
      // Lazily stand up the engine if the graph already exists.
      const g = ensureGraph();
      if (g) this.ambienceEngine = new AmbienceEngine(g.ctx, g.ambience);
    }
    this.ambienceEngine?.set(this.enabled ? mood : "none");
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    this.applyMaster();
    // Mute/restore the bed without forgetting the desired mood.
    this.ambienceEngine?.set(enabled ? this.mood : "none");
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setMasterGain(v: number): void {
    this.masterGain = Math.min(1, Math.max(0, v));
    this.applyMaster();
  }

  setDread(v: number): void {
    this.dread = Math.min(1, Math.max(0, v));
    this.ambienceEngine?.setDread(this.dread);
  }

  /** Push enabled*volume to the master gain with a short click-free ramp. */
  private applyMaster(): void {
    const g = ensureGraph();
    if (!g) return;
    const target = this.enabled ? this.masterGain : 0;
    const now = g.ctx.currentTime;
    const param = g.master.gain;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(target, now + 0.05);
  }
}

/** The CETUS audio singleton. Import and drive from the store. */
export const audio: CetusAudio = new CetusAudioImpl();
