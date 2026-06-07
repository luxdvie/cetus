/*
 * PortView — the harbor hub. The one warm window before the water takes over.
 * Three berths: the fishmonger (sell the hold), the shipwright (the five
 * upgrade ladders), and the harbor itself (repair, rest, cast off). Tabbed so
 * it lives on a phone; everything scrolls under a fixed header.
 */
"use client";

import { useState } from "react";
import { useGame } from "@/lib/store/game";
import FishSprite from "@/components/ui/FishSprite";
import {
  UPGRADES,
  deriveBoatStats,
  fishValue,
  freshnessTier,
} from "@/lib/econ";
import { PORTS, regionById } from "@/lib/world";
import type { FreshnessTier, UpgradeId } from "@/lib/types";

type Tab = "monger" | "wright" | "harbor";

const FRESH_COLOR: Record<FreshnessTier, string> = {
  fresh: "text-bone",
  stale: "text-ash",
  spoiled: "text-rot",
  rot: "text-bruise",
};

export default function PortView() {
  const [tab, setTab] = useState<Tab>("monger");

  const gold = useGame((s) => s.gold);
  const day = useGame((s) => s.day);
  const hull = useGame((s) => s.hull);
  const hold = useGame((s) => s.hold);
  const levels = useGame((s) => s.levels);
  const damaged = useGame((s) => s.damaged);
  const speciesById = useGame((s) => s.speciesById);
  const dockedPortId = useGame((s) => s.dockedPortId);

  const port = PORTS.find((p) => p.id === dockedPortId) ?? PORTS[0];
  const region = regionById(port.region);
  const stats = deriveBoatStats(levels);

  return (
    <div className="crt no-select flex min-h-[100dvh] w-full flex-col bg-abyss text-bone">
      {/* ── header */}
      <header className="z-20 border-b border-bone/15 bg-deep/90 px-4 pb-3 pt-4 backdrop-blur">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="label">{region.name}</p>
            <h1 className="beam truncate text-3xl tracking-wide">{port.name}</h1>
          </div>
          <div className="shrink-0 text-right">
            <p className="beam text-2xl leading-none">{gold}g</p>
            <p className="label mt-1">day {day}</p>
          </div>
        </div>
        <p className="mt-1 text-base text-ash">{port.flavor}</p>

        {/* tabs */}
        <nav className="mt-3 grid grid-cols-3 gap-1">
          {([
            ["monger", "FISHMONGER"],
            ["wright", "SHIPWRIGHT"],
            ["harbor", "HARBOR"],
          ] as [Tab, string][]).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={
                "min-h-[40px] border text-sm tracking-widest transition-colors " +
                (tab === id
                  ? "border-lantern bg-tide text-lantern"
                  : "border-ash/25 bg-deep text-ash active:bg-tide")
              }
            >
              {lbl}
            </button>
          ))}
        </nav>
      </header>

      {/* ── body */}
      <main className="flex-1 overflow-y-auto px-4 py-4">
        {tab === "monger" && <Monger />}
        {tab === "wright" && <Shipwright levels={levels} gold={gold} stats={stats} />}
        {tab === "harbor" && (
          <Harbor hull={hull} maxHull={stats.maxHull} damaged={damaged.length} />
        )}
      </main>
    </div>
  );

  // ─────────────────────────────────────────────────────────── fishmonger
  function Monger() {
    let total = 0;
    for (const f of hold) {
      const sp = speciesById.get(f.speciesId);
      if (!sp) continue;
      if (freshnessTier(f.freshness) === "rot") continue;
      total += fishValue(sp, f);
    }

    return (
      <section className="surface flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="label">the hold</p>
          <p className="text-base text-ash">
            potential <span className="beam">{total}g</span>
          </p>
        </div>

        {hold.length === 0 ? (
          <p className="border border-bone/10 bg-deep/50 p-6 text-center text-lg text-ash">
            The hold is empty. The water keeps its own.
          </p>
        ) : (
          <>
            {hold.map((f) => {
              const sp = speciesById.get(f.speciesId);
              if (!sp) return null;
              const tier = freshnessTier(f.freshness);
              const value = fishValue(sp, f);
              const merchantValue = fishValue(sp, f, true);
              return (
                <div
                  key={f.uid}
                  className="flex items-center gap-3 border border-bone/15 bg-tide/60 p-2"
                >
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center bg-abyss/60">
                    <FishSprite seed={f.seed} px={40} aberrant={sp.aberrant} facing={-1} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={"truncate text-lg leading-tight " + (sp.aberrant ? "glow-lumen" : "text-bone")}>
                      {sp.name}
                    </p>
                    <p className="text-sm leading-tight">
                      <span className="text-ash">{f.weight.toFixed(1)}kg · </span>
                      <span className={FRESH_COLOR[tier]}>{tier}</span>
                    </p>
                    {sp.aberrant && (
                      <p className="text-xs text-ash/70">the merchant prizes the warped ones</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <button
                      type="button"
                      onClick={() => useGame.getState().sellFish(f.uid)}
                      disabled={tier === "rot"}
                      className="flex min-h-[36px] min-w-[88px] items-center justify-center gap-1 border border-lantern/60 bg-deep px-2 text-base text-lantern transition-colors active:bg-tide disabled:border-ash/20 disabled:text-ash/40"
                    >
                      SELL {value}g
                    </button>
                    {sp.aberrant && tier !== "rot" && (
                      <button
                        type="button"
                        onClick={() => useGame.getState().sellFish(f.uid, true)}
                        className="flex min-h-[36px] min-w-[88px] items-center justify-center border border-lumen/60 bg-deep px-2 text-sm text-lumen transition-colors active:bg-tide"
                      >
                        MERCHANT {merchantValue}g
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() => useGame.getState().sellAll()}
              className="mt-1 flex min-h-[48px] w-full items-center justify-center border border-lantern bg-tide text-xl tracking-widest text-lantern transition-colors active:bg-deep"
            >
              SELL ALL · {total}g
            </button>
            <p className="text-center text-xs text-ash/60">rotten catches stay in the hold</p>
          </>
        )}
      </section>
    );
  }
}

// ─────────────────────────────────────────────────────────────── shipwright
function Shipwright({
  levels,
  gold,
  stats,
}: {
  levels: Record<UpgradeId, number>;
  gold: number;
  stats: ReturnType<typeof deriveBoatStats>;
}) {
  return (
    <section className="surface flex flex-col gap-3">
      <p className="label">the boat</p>
      <div className="grid grid-cols-3 gap-1 border border-bone/15 bg-deep/60 p-2 text-center text-sm">
        <Stat label="speed" value={`${stats.speed}`} />
        <Stat label="light" value={`${stats.lightRadius}`} />
        <Stat label="hold" value={`${stats.hold.w}×${stats.hold.h}`} />
        <Stat label="rod" value={`T${stats.rodTier}`} />
        <Stat label="hull" value={`${stats.maxHull}`} />
        <Stat label="gold" value={`${gold}`} beam />
      </div>

      {UPGRADES.map((def) => {
        const cur = levels[def.id];
        const curLvl = def.levels[cur];
        const nextLvl = def.levels[cur + 1];
        const maxed = !nextLvl;
        const afford = !maxed && gold >= nextLvl.cost;

        return (
          <div key={def.id} className="border border-bone/15 bg-tide/60 p-3">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-xl tracking-wide text-bone">{def.name}</h3>
              <span className="text-sm text-ash">{curLvl.label}</span>
            </div>
            <p className="mt-1 text-sm leading-snug text-ash">{def.blurb}</p>

            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="text-base text-ash">
                <span className="text-bone">{fmtValue(def.id, curLvl.value)}</span>
                {!maxed && (
                  <>
                    {" → "}
                    <span className={afford ? "beam" : "text-ash/60"}>
                      {fmtValue(def.id, nextLvl.value)}
                    </span>
                  </>
                )}
              </p>
              {maxed ? (
                <span className="flex min-h-[40px] min-w-[110px] items-center justify-center border border-ember/50 bg-deep px-3 text-base text-ember">
                  MAX
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => useGame.getState().buyUpgrade(def.id)}
                  disabled={!afford}
                  className="flex min-h-[40px] min-w-[110px] items-center justify-center border border-lantern/60 bg-deep px-3 text-base text-lantern transition-colors active:bg-tide disabled:border-ash/20 disabled:text-ash/40"
                >
                  BUY {nextLvl.cost}g
                </button>
              )}
            </div>
          </div>
        );
      })}
    </section>
  );
}

function Stat({ label, value, beam }: { label: string; value: string; beam?: boolean }) {
  return (
    <div>
      <p className="label">{label}</p>
      <p className={"text-lg " + (beam ? "beam" : "text-bone")}>{value}</p>
    </div>
  );
}

/** Hold value is grid-encoded; render it as WxH. Everything else is a number. */
function fmtValue(id: UpgradeId, value: number): string {
  if (id === "hold") return `${Math.floor(value / 100)}×${value % 100}`;
  if (id === "rod") return `T${value}`;
  return `${value}`;
}

// ─────────────────────────────────────────────────────────────────── harbor
function Harbor({
  hull,
  maxHull,
  damaged,
}: {
  hull: number;
  maxHull: number;
  damaged: number;
}) {
  const hullPct = Math.max(0, Math.min(1, hull / maxHull));
  const hurt = hullPct < 0.5 || damaged > 0;

  return (
    <section className="surface flex flex-col gap-4">
      <div className="border border-bone/15 bg-tide/60 p-3">
        <div className="flex items-center justify-between">
          <p className="label">hull integrity</p>
          <p className={"text-lg " + (hurt ? "text-bruise" : "text-bone")}>
            {Math.round(hull)} / {maxHull}
          </p>
        </div>
        <div className="mt-2 h-3 w-full border border-bone/20 bg-abyss">
          <div
            className="h-full transition-all"
            style={{
              width: `${hullPct * 100}%`,
              background: hurt ? "var(--bruise)" : "var(--lantern)",
            }}
          />
        </div>
        {damaged > 0 && (
          <p className="mt-1 text-sm text-bruise">{damaged} hold cell{damaged > 1 ? "s" : ""} corrupted</p>
        )}
        <button
          type="button"
          onClick={() => useGame.getState().repairHull()}
          className="mt-3 flex min-h-[48px] w-full items-center justify-center border border-lantern/60 bg-deep text-xl tracking-widest text-lantern transition-colors active:bg-tide"
        >
          REPAIR HULL
        </button>
      </div>

      <button
        type="button"
        onClick={() => useGame.getState().sleep()}
        className="flex min-h-[52px] w-full items-center justify-center border border-ash/40 bg-tide text-xl tracking-widest text-bone transition-colors active:bg-deep"
      >
        REST UNTIL DAWN
      </button>

      <button
        type="button"
        onClick={() => useGame.getState().leavePort()}
        className="flex min-h-[56px] w-full items-center justify-center border border-lantern bg-tide text-2xl tracking-widest text-lantern transition-colors active:bg-deep"
      >
        CAST OFF
      </button>

      <p className="text-center text-sm text-ash/60">the lamps face outward. no one says why.</p>
    </section>
  );
}
