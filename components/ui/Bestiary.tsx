/*
 * Bestiary — THE LOG. The run's whole roster, grouped by water. What you've
 * hauled up shows its face, its rarity, where it bites; what you haven't is a
 * silhouette and a question. The deep keeps its secrets until you take them.
 */
"use client";

import { useGame } from "@/lib/store/game";
import FishSprite from "@/components/ui/FishSprite";
import { REGIONS, regionById } from "@/lib/world";
import type { Rarity, Species } from "@/lib/types";

const RARITY_COLOR: Record<Rarity, string> = {
  common: "text-ash",
  uncommon: "text-bone",
  rare: "text-lumen",
  trophy: "text-lantern",
  aberrant: "text-bruise",
};

export default function Bestiary() {
  const species = useGame((s) => s.species);
  const discovered = useGame((s) => s.discovered);
  const dockedPortId = useGame((s) => s.dockedPortId);

  const found = new Set(discovered);
  const back = () =>
    useGame.getState().setPhase(dockedPortId ? "port" : "sailing");

  return (
    <div className="crt no-select flex min-h-[100dvh] w-full flex-col bg-abyss text-bone">
      {/* header */}
      <header className="z-20 flex items-center justify-between gap-3 border-b border-bone/15 bg-deep/90 px-4 py-4 backdrop-blur">
        <div>
          <p className="label">the log</p>
          <h1 className="beam text-3xl tracking-wide">
            {found.size}
            <span className="text-ash"> / {species.length}</span>
            <span className="ml-2 text-xl text-ash">LOGGED</span>
          </h1>
        </div>
        <button
          type="button"
          onClick={back}
          className="flex min-h-[44px] min-w-[88px] items-center justify-center border border-ash/40 bg-tide px-4 text-lg tracking-widest text-bone transition-colors active:bg-deep"
        >
          BACK
        </button>
      </header>

      {/* roster, grouped by region progression order */}
      <main className="flex-1 overflow-y-auto px-4 py-4">
        {REGIONS.map((region) => {
          const roster = species.filter((s) => s.region === region.id);
          if (roster.length === 0) return null;
          const seen = roster.filter((s) => found.has(s.id)).length;
          return (
            <section key={region.id} className="surface mb-6">
              <div className="mb-2 flex items-baseline justify-between">
                <h2 className="text-xl tracking-wide text-bone">{region.name}</h2>
                <span className="label">{seen}/{roster.length}</span>
              </div>
              <div className="hr mb-3" />
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
                {roster.map((sp) => (
                  <Card key={sp.id} sp={sp} known={found.has(sp.id)} />
                ))}
              </div>
            </section>
          );
        })}
      </main>
    </div>
  );
}

function Card({ sp, known }: { sp: Species; known: boolean }) {
  if (!known) {
    return (
      <div className="flex flex-col items-center border border-bone/10 bg-deep/40 p-3 text-center">
        <div className="flex h-16 w-full items-center justify-center opacity-[0.06]">
          <FishSprite seed={sp.seed} px={64} aberrant={sp.aberrant} facing={-1} />
        </div>
        <p className="mt-2 text-lg tracking-wide text-ash/50">UNKNOWN</p>
        <p className="text-sm text-ash/40">???</p>
      </div>
    );
  }

  const region = regionById(sp.region);
  return (
    <div className="flex flex-col border border-bone/20 bg-tide/60 p-3">
      <div className="flex h-16 items-center justify-center bg-abyss/50">
        <FishSprite seed={sp.seed} px={60} aberrant={sp.aberrant} facing={-1} />
      </div>
      <p className={"mt-2 truncate text-lg leading-tight " + (sp.aberrant ? "glow-lumen" : "text-bone")}>
        {sp.name}
      </p>
      <div className="mt-1 flex items-center justify-between text-sm">
        <span className={RARITY_COLOR[sp.rarity]}>{sp.rarity}</span>
        {sp.nocturnal && <span className="text-lumen" title="night-favored">☾</span>}
      </div>
      <p className="text-sm text-ash">
        {region.name} · {sp.depth}
      </p>
      <p className="beam text-sm">{sp.baseValue}g</p>
      <div className="hr my-2" />
      <p className="text-sm leading-snug text-ash">{sp.flavor}</p>
    </div>
  );
}
