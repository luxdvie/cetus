/*
 * CETUS — the game store. The integration heart: it owns the simulation
 * (sailing, day/night, panic, hull), the catch flow, the spatial hold, and the
 * port economy. Subsystems (world, econ, fish, audio) are pure; this wires them.
 *
 * Determinism: everything derives from `runSeed`. The roster, geography, and
 * hazards are regenerated from the seed on load — only meta-progress persists.
 */
"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { Rng } from "@/lib/rng";
import type {
  Species,
  CaughtFish,
  FishingNode,
  Hazard,
  Port,
  GamePhase,
  UpgradeId,
  Rot,
  DayClock,
} from "@/lib/types";
import {
  generateSpecies,
  speciesIndex,
  pickBite,
  depthRodTier,
  generateHazards,
  generateNodes,
  spawnNode,
  regionAt,
  PORTS,
  WORLD,
} from "@/lib/world";
import {
  deriveBoatStats,
  START_LEVELS,
  UPGRADES,
  fishValue,
  decayFreshness,
  freshnessTier,
  canPlace,
  shapeCells,
  cellKey,
  type GridState,
} from "@/lib/econ";
import { audio } from "@/lib/audio";

// ───────────────────────────────────────────────────────── tuning constants

export const DAY_LENGTH_SEC = 160; // real seconds for one in-game day
const DUSK = 0.46; // clock fraction where light starts to fail
const NIGHT = 0.52; // full night
const DAWN = 0.96; // night relents
const PANIC_RISE = 0.055; // base panic/sec at deep night, region tier 1, no light
const PANIC_FALL_DAY = 0.09; // panic/sec recovered in daylight
const PHANTOM_THRESHOLD = 0.42; // panic above which phantom hazards bite
const BUMP_DAMAGE = 14; // hull lost per hazard strike
const NODE_RANGE = 3.2; // tiles — how close to start fishing
const PORT_RANGE = 4.5; // tiles — how close to dock

// ───────────────────────────────────────────────────────── helpers

export function isNight(clock: DayClock): boolean {
  return clock >= NIGHT || clock < 0.04;
}

/** 0 = full day, 1 = full night. Smooth across dusk/dawn for lighting. */
export function darkness(clock: DayClock): number {
  if (clock < DUSK) return 0;
  if (clock < NIGHT) return (clock - DUSK) / (NIGHT - DUSK);
  if (clock < DAWN) return 1;
  return 1 - (clock - DAWN) / (1 - DAWN);
}

export function phaseLabel(clock: DayClock): string {
  if (clock < 0.06) return "DAWN";
  if (clock < DUSK) return "DAY";
  if (clock < NIGHT) return "DUSK";
  if (clock < DAWN) return "NIGHT";
  return "PREDAWN";
}

let uidCounter = 0;
function makeUid(): string {
  uidCounter += 1;
  return `f${uidCounter.toString(36)}_${(uidCounter * 2654435761) % 1000}`;
}

// ───────────────────────────────────────────────────────── state shape

interface RunState {
  // identity
  runSeed: number;
  schema: number;

  // meta-progress (persisted)
  gold: number;
  levels: Record<UpgradeId, number>;
  day: number;
  discovered: string[]; // species ids ever caught (bestiary)
  hold: CaughtFish[]; // stowed + tray (placement===null means tray)
  damaged: string[]; // damaged hold cell keys
  boat: { x: number; y: number };
  hull: number;
  clock: DayClock;
  panic: number;
  nodesSpawned: number; // for deterministic respawns
  audioOn: boolean;
  master: number;

  // runtime (regenerated from seed, not persisted)
  phase: GamePhase;
  species: Species[];
  speciesById: Map<string, Species>;
  nodes: FishingNode[];
  hazards: Hazard[];
  target: { x: number; y: number } | null;
  heading: number; // radians, for sprite/render
  moving: boolean;
  activeNodeId: string | null;
  dockedPortId: string | null;
  lastCatchUid: string | null; // for the "new catch" flash
  toast: { text: string; kind: "good" | "bad" | "info" } | null;
  hydrated: boolean;
}

interface Actions {
  init: () => void;
  newRun: (seed?: number) => void;
  hardReset: () => void;
  recover: () => void;
  setPhase: (p: GamePhase) => void;
  tick: (dt: number) => void;
  setTarget: (x: number, y: number) => void;
  tryStartFishing: () => void;
  resolveCatch: (r: { success: boolean; trophy: boolean }) => void;
  cancelFishing: () => void;
  placeFish: (uid: string, x: number, y: number, rot: Rot) => boolean;
  liftFish: (uid: string) => void; // move stowed fish back to tray for rearranging
  dumpFish: (uid: string) => void;
  autoStow: () => number; // auto-place tray fish; returns count placed
  tryDock: () => void;
  leavePort: () => void;
  sellFish: (uid: string, atMerchant?: boolean) => void;
  sellAll: (atMerchant?: boolean) => void;
  buyUpgrade: (id: UpgradeId) => void;
  repairHull: () => void;
  sleep: () => void;
  setAudio: (on: boolean) => void;
  setMaster: (v: number) => void;
  clearToast: () => void;
  gridState: () => GridState;
  nearestPort: () => { port: Port; dist: number } | null;
  nearestNode: () => { node: FishingNode; dist: number } | null;
}

export type GameStore = RunState & Actions;

const SCHEMA = 1;

function freshRuntime(runSeed: number) {
  const species = generateSpecies(runSeed);
  return {
    phase: "title" as GamePhase,
    species,
    speciesById: speciesIndex(species),
    nodes: generateNodes(runSeed),
    hazards: generateHazards(runSeed),
    target: null,
    heading: 0,
    moving: false,
    activeNodeId: null,
    dockedPortId: null,
    lastCatchUid: null,
    toast: null,
    hydrated: true,
  };
}

function defaultRun(seed: number): RunState {
  const home = PORTS[0];
  return {
    runSeed: seed,
    schema: SCHEMA,
    gold: 0,
    levels: { ...START_LEVELS },
    day: 1,
    discovered: [],
    hold: [],
    damaged: [],
    boat: { x: home.pos.x, y: home.pos.y },
    hull: deriveBoatStats(START_LEVELS).maxHull,
    clock: 0.06,
    panic: 0,
    nodesSpawned: 40,
    audioOn: true,
    master: 0.7,
    ...freshRuntime(seed),
  };
}

// ───────────────────────────────────────────────────────── store

export const useGame = create<GameStore>()(
  persist(
    (set, get) => ({
      ...defaultRun(0x9e3779b9), // placeholder seed; init() reseeds a new save

      init: () => {
        const s = get();
        // regenerate runtime from the persisted seed (post-hydration)
        if (!s.species || s.species.length === 0) {
          set(freshRuntime(s.runSeed));
        }
        audio.setEnabled(s.audioOn);
        audio.setMasterGain(s.master);
        set({ hydrated: true });
      },

      newRun: (seed) => {
        const sd =
          seed ??
          ((typeof window !== "undefined" ? Date.now() : 1) ^ 0x5bd1e995) >>>
            0;
        const fresh = defaultRun(sd);
        fresh.phase = "sailing";
        set(fresh);
        audio.setEnabled(fresh.audioOn);
        audio.setMasterGain(fresh.master);
        audio.setAmbience("day");
      },

      hardReset: () => {
        get().newRun();
        set({ phase: "title" });
        audio.setAmbience("port");
      },

      // Sinking is a setback, not death. You wash back to the home port; the
      // deep keeps the cargo. Hull mended, panic stilled, a new day breaks.
      recover: () => {
        const s = get();
        const home = PORTS[0];
        const stats = deriveBoatStats(s.levels);
        set({
          phase: "sailing",
          boat: { x: home.pos.x, y: home.pos.y },
          hull: stats.maxHull,
          panic: 0,
          clock: 0.06,
          day: s.day + 1,
          hold: [],
          damaged: [],
          target: null,
          moving: false,
          activeNodeId: null,
          dockedPortId: null,
          toast: { text: "You wake at Greymoor. The hold is empty.", kind: "bad" },
        });
        audio.setAmbience("day");
      },

      setPhase: (p) => {
        const cur = get();
        set({ phase: p });
        // ambience follows context
        if (p === "port") audio.setAmbience("port");
        else if (p === "sailing") {
          const reg = regionAt(cur.boat.x, cur.boat.y);
          if (reg.tier >= 3) audio.setAmbience("abyss");
          else audio.setAmbience(isNight(cur.clock) ? "night" : "day");
        }
      },

      tick: (dt) => {
        const s = get();
        if (s.phase !== "sailing") return;
        const stats = deriveBoatStats(s.levels);

        // ── advance time
        let clock = s.clock + dt / DAY_LENGTH_SEC;
        let day = s.day;
        if (clock >= 1) {
          clock -= 1;
          day += 1;
        }

        // ── move toward target
        let { x, y } = s.boat;
        let heading = s.heading;
        let moving = false;
        const target = s.target;
        if (target) {
          const dx = target.x - x;
          const dy = target.y - y;
          const dist = Math.hypot(dx, dy);
          if (dist > 0.15) {
            heading = Math.atan2(dy, dx);
            const step = Math.min(dist, stats.speed * dt);
            x += Math.cos(heading) * step;
            y += Math.sin(heading) * step;
            x = Math.max(0.5, Math.min(WORLD.w - 0.5, x));
            y = Math.max(0.5, Math.min(WORLD.h - 0.5, y));
            moving = true;
          }
        }

        // ── panic: rises at night, light + speed of recovery by day
        const dark = darkness(clock);
        const reg = regionAt(x, y);
        let panic = s.panic;
        // light pushes back the dark — bigger light = slower rise
        const lightFactor = Math.max(0.15, 1 - stats.lightRadius / 22);
        if (dark > 0.05) {
          panic += dt * PANIC_RISE * dark * reg.dangerMult * lightFactor;
        } else {
          panic -= dt * PANIC_FALL_DAY;
        }
        panic = Math.max(0, Math.min(1, panic));

        // ── hazards: real always; phantom only at high panic
        let hull = s.hull;
        let bumped = false;
        for (const h of s.hazards) {
          if (h.phantom && panic < PHANTOM_THRESHOLD) continue;
          const d = Math.hypot(h.pos.x - x, h.pos.y - y);
          if (d < h.radius) {
            bumped = true;
            // knock back out of the hazard
            const nx = (x - h.pos.x) / (d || 1);
            const ny = (y - h.pos.y) / (d || 1);
            x = h.pos.x + nx * (h.radius + 0.2);
            y = h.pos.y + ny * (h.radius + 0.2);
            hull -= BUMP_DAMAGE * (h.phantom ? 1 : 0.8);
            break;
          }
        }
        if (bumped) {
          audio.play("bump");
          // hull damage can corrupt a hold cell — seeded, not random
          const dmg = [...s.damaged];
          const gw = stats.hold.w;
          const gh = stats.hold.h;
          const rng = new Rng(
            (s.runSeed ^
              Math.floor(x * 31) ^
              Math.floor(y * 131) ^
              Math.floor(clock * 100000)) >>>
              0,
          );
          if (rng.chance(0.5)) {
            const k = cellKey(rng.int(0, gw - 1), rng.int(0, gh - 1));
            if (!dmg.includes(k)) dmg.push(k);
          }
          set({ damaged: dmg, target: null });
        }

        // ── freshness decay over elapsed in-game days
        const dtDays = dt / DAY_LENGTH_SEC;
        let hold = s.hold;
        if (s.hold.length > 0) {
          hold = s.hold.map((f) => ({
            ...f,
            freshness: decayFreshness(f.freshness, dtDays),
          }));
        }

        // ── dread → audio + lost check
        audio.setDread(panic);
        if (hull <= 0) {
          set({ phase: "lost", hull: 0, moving: false, target: null });
          audio.play("panic-snap");
          audio.setAmbience("none");
          return;
        }

        // ambience day/night flip
        if (isNight(clock) !== isNight(s.clock)) {
          if (reg.tier >= 3) audio.setAmbience("abyss");
          else audio.setAmbience(isNight(clock) ? "night" : "day");
        }

        set({
          clock,
          day,
          boat: { x, y },
          heading,
          moving,
          panic,
          hull,
          hold,
        });
      },

      setTarget: (x, y) => {
        if (get().phase !== "sailing") return;
        set({
          target: {
            x: Math.max(0.5, Math.min(WORLD.w - 0.5, x)),
            y: Math.max(0.5, Math.min(WORLD.h - 0.5, y)),
          },
        });
      },

      tryStartFishing: () => {
        const near = get().nearestNode();
        if (!near || near.dist > NODE_RANGE) {
          set({ toast: { text: "No bite here. Find disturbed water.", kind: "info" } });
          return;
        }
        const stats = deriveBoatStats(get().levels);
        const needed = depthRodTier(near.node.depth);
        if (needed > stats.rodTier) {
          set({
            toast: {
              text: `Your rod can't reach the ${near.node.depth}. Upgrade it.`,
              kind: "bad",
            },
          });
          return;
        }
        if (near.node.stock <= 0) {
          set({ toast: { text: "This water is fished out.", kind: "info" } });
          return;
        }
        audio.play("cast");
        set({ phase: "fishing", activeNodeId: near.node.id, target: null, moving: false });
      },

      resolveCatch: ({ success, trophy }) => {
        const s = get();
        const node = s.nodes.find((n) => n.id === s.activeNodeId);
        if (!node) {
          set({ phase: "sailing", activeNodeId: null });
          return;
        }
        if (!success) {
          audio.play("strike-miss");
          set({
            phase: "sailing",
            activeNodeId: null,
            toast: { text: "The line went slack. It got away.", kind: "bad" },
          });
          return;
        }

        const rng = new Rng(
          (s.runSeed ^ (node.stock * 2654435761) ^ s.nodesSpawned) >>> 0,
        );
        const species = pickBite(
          s.species,
          node.region,
          node.depth,
          isNight(s.clock),
          rng,
        );
        if (!species) {
          set({
            phase: "sailing",
            activeNodeId: null,
            toast: { text: "Nothing rose to the line.", kind: "info" },
          });
          return;
        }

        // weight roll; trophy strikes bias to the top of the range
        const t = trophy ? rng.range(0.82, 1) : rng.range(0, 0.9);
        const weight =
          species.weight.min + t * (species.weight.max - species.weight.min);
        const fish: CaughtFish = {
          uid: makeUid(),
          speciesId: species.id,
          seed: (species.seed ^ Math.floor(weight * 1000)) >>> 0,
          weight,
          freshness: 1,
          placement: null,
        };

        // deplete node, respawn elsewhere if spent
        const nodes = s.nodes.map((n) =>
          n.id === node.id ? { ...n, stock: n.stock - 1 } : n,
        );
        let nodesSpawned = s.nodesSpawned;
        const spent = nodes.find((n) => n.id === node.id);
        if (spent && spent.stock <= 0) {
          nodesSpawned += 1;
          const replacement = spawnNode(s.runSeed, nodesSpawned);
          const idx = nodes.findIndex((n) => n.id === node.id);
          nodes[idx] = replacement;
        }

        const discovered = s.discovered.includes(species.id)
          ? s.discovered
          : [...s.discovered, species.id];

        audio.play(trophy ? "trophy" : "catch");
        set({
          hold: [...s.hold, fish],
          nodes,
          nodesSpawned,
          discovered,
          lastCatchUid: fish.uid,
          phase: "sailing",
          activeNodeId: null,
          toast: {
            text: `${trophy ? "TROPHY — " : ""}${species.name}, ${weight.toFixed(1)}kg`,
            kind: "good",
          },
        });
        // try to auto-stow it; if it doesn't fit, it waits in the tray
        get().autoStow();
      },

      cancelFishing: () =>
        set({ phase: "sailing", activeNodeId: null }),

      gridState: () => {
        const s = get();
        const stats = deriveBoatStats(s.levels);
        const occupied = new Set<string>();
        for (const f of s.hold) {
          if (!f.placement) continue;
          const sp = s.speciesById.get(f.speciesId);
          if (!sp) continue;
          for (const c of shapeCells(sp.shape, f.placement)) {
            occupied.add(cellKey(c.x, c.y));
          }
        }
        return {
          w: stats.hold.w,
          h: stats.hold.h,
          occupied,
          damaged: new Set(s.damaged.filter((k) => {
            const [cx, cy] = k.split(",").map(Number);
            return cx < stats.hold.w && cy < stats.hold.h;
          })),
        };
      },

      placeFish: (uid, x, y, rot) => {
        const s = get();
        const f = s.hold.find((h) => h.uid === uid);
        if (!f) return false;
        const sp = s.speciesById.get(f.speciesId);
        if (!sp) return false;
        // build grid excluding this fish
        const grid = get().gridState();
        if (f.placement) {
          for (const c of shapeCells(sp.shape, f.placement)) {
            grid.occupied.delete(cellKey(c.x, c.y));
          }
        }
        if (!canPlace(grid, sp.shape, { x, y, rot })) return false;
        set({
          hold: s.hold.map((h) =>
            h.uid === uid ? { ...h, placement: { x, y, rot } } : h,
          ),
        });
        audio.play("ui");
        return true;
      },

      liftFish: (uid) => {
        const s = get();
        set({
          hold: s.hold.map((h) =>
            h.uid === uid ? { ...h, placement: null } : h,
          ),
        });
      },

      dumpFish: (uid) => {
        const s = get();
        set({ hold: s.hold.filter((h) => h.uid !== uid) });
        audio.play("spoil");
      },

      autoStow: () => {
        const s = get();
        const grid = get().gridState();
        let placed = 0;
        const next = s.hold.map((f) => ({ ...f }));
        for (const f of next) {
          if (f.placement) continue;
          const sp = s.speciesById.get(f.speciesId);
          if (!sp) continue;
          let done = false;
          for (let yy = 0; yy < grid.h && !done; yy++) {
            for (let xx = 0; xx < grid.w && !done; xx++) {
              for (let r = 0 as Rot; r < 4; r = (r + 1) as Rot) {
                if (canPlace(grid, sp.shape, { x: xx, y: yy, rot: r })) {
                  f.placement = { x: xx, y: yy, rot: r };
                  for (const c of shapeCells(sp.shape, f.placement)) {
                    grid.occupied.add(cellKey(c.x, c.y));
                  }
                  placed += 1;
                  done = true;
                  break;
                }
              }
            }
          }
        }
        if (placed > 0) set({ hold: next });
        return placed;
      },

      tryDock: () => {
        const near = get().nearestPort();
        if (!near || near.dist > PORT_RANGE) {
          set({ toast: { text: "No port within reach.", kind: "info" } });
          return;
        }
        audio.play("dock");
        set({ phase: "port", dockedPortId: near.port.id, target: null, moving: false });
        audio.setAmbience("port");
      },

      leavePort: () => {
        const s = get();
        set({ phase: "sailing", dockedPortId: null });
        const reg = regionAt(s.boat.x, s.boat.y);
        if (reg.tier >= 3) audio.setAmbience("abyss");
        else audio.setAmbience(isNight(s.clock) ? "night" : "day");
      },

      sellFish: (uid, atMerchant = false) => {
        const s = get();
        const f = s.hold.find((h) => h.uid === uid);
        if (!f) return;
        const sp = s.speciesById.get(f.speciesId);
        if (!sp) return;
        const v = fishValue(sp, f, atMerchant);
        audio.play("sell");
        set({ gold: s.gold + v, hold: s.hold.filter((h) => h.uid !== uid) });
      },

      sellAll: (atMerchant = false) => {
        const s = get();
        let gold = s.gold;
        let count = 0;
        for (const f of s.hold) {
          const sp = s.speciesById.get(f.speciesId);
          if (!sp) continue;
          if (freshnessTier(f.freshness) === "rot") continue; // worthless
          gold += fishValue(sp, f, atMerchant);
          count += 1;
        }
        if (count === 0) {
          set({ toast: { text: "Nothing worth selling.", kind: "info" } });
          return;
        }
        audio.play("sell");
        set({
          gold,
          hold: s.hold.filter(
            (f) => freshnessTier(f.freshness) === "rot",
          ),
          toast: { text: `Sold ${count} — the hold is lighter.`, kind: "good" },
        });
      },

      buyUpgrade: (id) => {
        const s = get();
        const def = UPGRADES.find((u) => u.id === id);
        if (!def) return;
        const cur = s.levels[id];
        const nextLevel = def.levels[cur + 1];
        if (!nextLevel) {
          set({ toast: { text: "Already at the deepest tier.", kind: "info" } });
          return;
        }
        if (s.gold < nextLevel.cost) {
          set({ toast: { text: "Not enough gold.", kind: "bad" } });
          return;
        }
        const levels = { ...s.levels, [id]: cur + 1 };
        const stats = deriveBoatStats(levels);
        audio.play("upgrade");
        set({
          gold: s.gold - nextLevel.cost,
          levels,
          // hull upgrade tops you up
          hull: id === "hull" ? stats.maxHull : Math.min(s.hull, stats.maxHull),
          toast: { text: `${def.name} — ${nextLevel.label}.`, kind: "good" },
        });
      },

      repairHull: () => {
        const s = get();
        const stats = deriveBoatStats(s.levels);
        const missing = stats.maxHull - s.hull;
        if (missing <= 0 && s.damaged.length === 0) {
          set({ toast: { text: "The hull is sound.", kind: "info" } });
          return;
        }
        const cost = Math.ceil(missing * 1.5) + s.damaged.length * 12;
        if (s.gold < cost) {
          set({ toast: { text: `Repairs cost ${cost}g.`, kind: "bad" } });
          return;
        }
        audio.play("upgrade");
        set({
          gold: s.gold - cost,
          hull: stats.maxHull,
          damaged: [],
          toast: { text: "Hull mended. Cells cleared.", kind: "good" },
        });
      },

      sleep: () => {
        const s = get();
        // advance to next dawn, decay the night's freshness, reset panic
        const toDawn = s.clock < 0.06 ? 0 : 1 - s.clock + 0.06;
        const dtDays = toDawn;
        const hold = s.hold.map((f) => ({
          ...f,
          freshness: decayFreshness(f.freshness, dtDays * 0.6),
        }));
        audio.play("dock");
        set({
          clock: 0.06,
          day: s.day + 1,
          panic: 0,
          hold,
          toast: { text: `Day ${s.day + 1}. The water is calm again.`, kind: "info" },
        });
      },

      setAudio: (on) => {
        audio.setEnabled(on);
        set({ audioOn: on });
        if (on) audio.unlock();
      },

      setMaster: (v) => {
        audio.setMasterGain(v);
        set({ master: v });
      },

      clearToast: () => set({ toast: null }),

      nearestPort: () => {
        const s = get();
        let best: { port: Port; dist: number } | null = null;
        for (const p of PORTS) {
          const d = Math.hypot(p.pos.x - s.boat.x, p.pos.y - s.boat.y);
          if (!best || d < best.dist) best = { port: p, dist: d };
        }
        return best;
      },

      nearestNode: () => {
        const s = get();
        let best: { node: FishingNode; dist: number } | null = null;
        for (const n of s.nodes) {
          const d = Math.hypot(n.pos.x - s.boat.x, n.pos.y - s.boat.y);
          if (!best || d < best.dist) best = { node: n, dist: d };
        }
        return best;
      },
    }),
    {
      name: "cetus.save.v1",
      version: SCHEMA,
      storage: createJSONStorage(() =>
        typeof window !== "undefined" ? window.localStorage : memoryStorage(),
      ),
      // persist only meta-progress; runtime regenerates from runSeed
      partialize: (s) => ({
        runSeed: s.runSeed,
        schema: s.schema,
        gold: s.gold,
        levels: s.levels,
        day: s.day,
        discovered: s.discovered,
        hold: s.hold,
        damaged: s.damaged,
        boat: s.boat,
        hull: s.hull,
        clock: s.clock,
        panic: s.panic,
        nodesSpawned: s.nodesSpawned,
        audioOn: s.audioOn,
        master: s.master,
      }),
      onRehydrateStorage: () => (state) => {
        // after hydration, rebuild runtime from the seed
        if (state) {
          const rt = freshRuntime(state.runSeed);
          Object.assign(state, rt);
          // returning users land back on the water, not mid-fishing
          state.phase = "title";
        }
      },
    },
  ),
);

// SSR-safe no-op storage
function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
}

export type { GridState };
