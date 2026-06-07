/*
 * HoldView — the spatial Tetris hold. Catches are shaped; you pack them, rotate
 * them, dump them. Freshness rots them; hull damage corrupts cells. The constant
 * question: is this catch worth the square footage?
 *
 * Touch model: tap a stowed fish to LIFT it (it becomes the carried piece), or
 * tap a tray fish to carry it. ROTATE turns the carried piece. Tap an empty cell
 * to drop its anchor there. DUMP throws the carried fish overboard.
 */
"use client";

import { useMemo, useState } from "react";
import { useGame } from "@/lib/store/game";
import {
  rotateShape,
  normalizeShape,
  shapeBounds,
  cellKey,
  freshnessTier,
  deriveBoatStats,
} from "@/lib/econ";
import type { Rot, Species } from "@/lib/types";
import FishSprite from "./FishSprite";

const RARITY_TILE: Record<string, string> = {
  common: "#16323a",
  uncommon: "#1c3d3a",
  rare: "#15403c",
  trophy: "#3a2c10",
  aberrant: "#33141f",
};
const FRESH_BORDER: Record<string, string> = {
  fresh: "#46c4b0",
  stale: "#7d8a86",
  spoiled: "#5a6b3a",
  rot: "#7c2740",
};

export default function HoldView() {
  const hold = useGame((s) => s.hold);
  const levels = useGame((s) => s.levels);
  const damaged = useGame((s) => s.damaged);
  const speciesById = useGame((s) => s.speciesById);
  const setPhase = useGame((s) => s.setPhase);
  const placeFish = useGame((s) => s.placeFish);
  const liftFish = useGame((s) => s.liftFish);
  const dumpFish = useGame((s) => s.dumpFish);
  const autoStow = useGame((s) => s.autoStow);
  const dockedPortId = useGame((s) => s.dockedPortId);

  const { w: gw, h: gh } = useMemo(
    () => deriveBoatStats(levels).hold,
    [levels],
  );

  const [carry, setCarry] = useState<string | null>(null);
  const [carryRot, setCarryRot] = useState<Rot>(0);
  const [shake, setShake] = useState(false);

  const stowed = hold.filter((f) => f.placement);
  const tray = hold.filter((f) => !f.placement);

  // occupancy: cell -> uid
  const occ = useMemo(() => {
    const m = new Map<string, string>();
    for (const f of stowed) {
      const sp = speciesById.get(f.speciesId);
      if (!sp || !f.placement) continue;
      const cells = rotateShape(sp.shape, f.placement.rot);
      for (const c of cells) {
        m.set(cellKey(c.x + f.placement.x, c.y + f.placement.y), f.uid);
      }
    }
    return m;
  }, [stowed, speciesById]);

  const damagedSet = useMemo(() => new Set(damaged), [damaged]);

  const carryFish = carry ? hold.find((f) => f.uid === carry) : null;
  const carrySpecies = carryFish ? speciesById.get(carryFish.speciesId) : null;

  const onCell = (x: number, y: number) => {
    const here = occ.get(cellKey(x, y));
    if (here && !carry) {
      // lift it
      const f = hold.find((h) => h.uid === here);
      liftFish(here);
      setCarry(here);
      setCarryRot(f?.placement?.rot ?? 0);
      return;
    }
    if (carry) {
      // try to drop anchored at this cell
      const ok = placeFish(carry, x, y, carryRot);
      if (ok) {
        setCarry(null);
        setCarryRot(0);
      } else {
        setShake(true);
        setTimeout(() => setShake(false), 220);
      }
    }
  };

  const carryFromTray = (uid: string) => {
    const f = hold.find((h) => h.uid === uid);
    setCarry(uid);
    setCarryRot(f?.placement?.rot ?? 0);
  };

  const cellPx = "min(11vw, 46px)";

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-abyss/95 crt no-select">
      <div className="flex items-center justify-between border-b border-ash/25 px-4 py-3">
        <div>
          <div className="label">the hold</div>
          <div className="text-xl text-bone">
            {stowed.length} stowed · {tray.length} loose
          </div>
        </div>
        <button
          data-testid="hold-close"
          onPointerDown={() =>
            setPhase(dockedPortId ? "port" : "sailing")
          }
          className="border border-ash/40 px-4 py-2 text-lg active:bg-bone/10"
        >
          CLOSE
        </button>
      </div>

      <div className="flex flex-1 flex-col items-center justify-center gap-4 overflow-auto py-4">
        {/* the grid */}
        <div
          data-testid="hold-grid"
          className={shake ? "seize" : ""}
          style={{
            display: "grid",
            gridTemplateColumns: `repeat(${gw}, ${cellPx})`,
            gridTemplateRows: `repeat(${gh}, ${cellPx})`,
            position: "relative",
          }}
        >
          {Array.from({ length: gw * gh }).map((_, i) => {
            const x = i % gw;
            const y = Math.floor(i / gw);
            const dmg = damagedSet.has(cellKey(x, y));
            const uid = occ.get(cellKey(x, y));
            const f = uid ? hold.find((h) => h.uid === uid) : null;
            const sp = f ? speciesById.get(f.speciesId) : null;
            const tier = f ? freshnessTier(f.freshness) : null;
            return (
              <button
                key={i}
                onPointerDown={() => !dmg && onCell(x, y)}
                style={{
                  width: cellPx,
                  height: cellPx,
                  background: dmg
                    ? "#1a0c10"
                    : sp
                      ? RARITY_TILE[sp.rarity] ?? "#16323a"
                      : "#081218",
                  outline: "1px solid rgba(125,138,134,0.18)",
                  outlineOffset: "-1px",
                  position: "relative",
                  opacity: f ? Math.max(0.45, f.freshness) : 1,
                }}
                className="active:brightness-125"
              >
                {dmg && (
                  <span className="absolute inset-0 flex items-center justify-center text-bruise">
                    ✕
                  </span>
                )}
                {sp && tier && (
                  <span
                    className="absolute inset-0"
                    style={{
                      boxShadow: `inset 0 0 0 1px ${FRESH_BORDER[tier]}`,
                    }}
                  />
                )}
              </button>
            );
          })}

          {/* fish sprites overlaid on their footprints */}
          {stowed.map((f) => {
            const sp = speciesById.get(f.speciesId);
            if (!sp || !f.placement) return null;
            const rotated = normalizeShape(
              rotateShape(sp.shape, f.placement.rot),
            );
            const b = shapeBounds(rotated);
            return (
              <div
                key={f.uid}
                style={{
                  position: "absolute",
                  left: `calc(${f.placement.x} * ${cellPx})`,
                  top: `calc(${f.placement.y} * ${cellPx})`,
                  width: `calc(${b.w} * ${cellPx})`,
                  height: `calc(${b.h} * ${cellPx})`,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  pointerEvents: "none",
                }}
              >
                <FishSprite
                  seed={f.seed}
                  px={Math.max(b.w, b.h) * 40}
                  aberrant={sp.aberrant}
                  facing={-1}
                />
              </div>
            );
          })}
        </div>

        <div className="h-4 text-center text-sm text-ash">
          {carry
            ? "tap a cell to drop · ROTATE to turn · DUMP overboard"
            : tray.length > 0
              ? "loose catch below — stow it before it rots"
              : "tap a fish to move it"}
        </div>

        {/* carry controls */}
        {carry && carrySpecies && (
          <CarryBar
            species={carrySpecies}
            seed={carryFish!.seed}
            onRotate={() => setCarryRot(((carryRot + 1) % 4) as Rot)}
            onDump={() => {
              dumpFish(carry);
              setCarry(null);
            }}
          />
        )}

        {/* tray */}
        {tray.length > 0 && (
          <div className="flex max-w-full flex-wrap items-center justify-center gap-2 px-3">
            {tray.map((f) => {
              const sp = speciesById.get(f.speciesId);
              if (!sp) return null;
              return (
                <button
                  key={f.uid}
                  data-testid="tray-fish"
                  onPointerDown={() => carryFromTray(f.uid)}
                  className={`flex flex-col items-center border px-2 py-1 ${
                    carry === f.uid
                      ? "border-lantern bg-lantern/10"
                      : "border-ash/40 bg-tide"
                  }`}
                >
                  <FishSprite
                    seed={f.seed}
                    px={56}
                    aberrant={sp.aberrant}
                    facing={-1}
                  />
                  <span className="max-w-[80px] truncate text-xs text-ash">
                    {sp.name}
                  </span>
                </button>
              );
            })}
            <button
              onPointerDown={() => {
                const n = autoStow();
                if (n === 0) {
                  setShake(true);
                  setTimeout(() => setShake(false), 220);
                }
              }}
              className="h-14 border border-lumen/50 px-3 text-lumen active:bg-lumen/10"
            >
              AUTO-STOW
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function CarryBar({
  species,
  seed,
  onRotate,
  onDump,
}: {
  species: Species;
  seed: number;
  onRotate: () => void;
  onDump: () => void;
}) {
  return (
    <div className="flex items-center gap-3 border border-lantern/50 bg-deep px-3 py-2">
      <FishSprite seed={seed} px={52} aberrant={species.aberrant} facing={-1} />
      <div className="min-w-[90px]">
        <div className="text-sm text-bone">{species.name}</div>
        <div className="label">{species.rarity}</div>
      </div>
      <button
        onPointerDown={onRotate}
        className="h-12 border border-bone/40 px-3 text-bone active:bg-bone/10"
      >
        ROTATE
      </button>
      <button
        onPointerDown={onDump}
        className="h-12 border border-bruise/60 px-3 text-bruise active:bg-bruise/15"
      >
        DUMP
      </button>
    </div>
  );
}

