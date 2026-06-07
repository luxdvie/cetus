/*
 * LostScreen — the run summary when the hull goes to nothing and panic wins.
 * Not death, a setback: HAUL BACK washes you home with an empty hold. Bleak,
 * bruise-lit, the headline flickering like a failing lamp.
 */
"use client";

import { useGame } from "@/lib/store/game";

export default function LostScreen() {
  const day = useGame((s) => s.day);
  const gold = useGame((s) => s.gold);
  const discovered = useGame((s) => s.discovered);
  const species = useGame((s) => s.species);

  return (
    <div className="crt no-select flex min-h-[100dvh] w-full items-center justify-center bg-abyss px-6 text-bone">
      <div className="surface flex w-full max-w-sm flex-col items-center border border-bruise/60 bg-deep/80 p-7 text-center">
        <p className="label mb-3 text-bruise/80">the line went under</p>

        <h1
          className="flicker font-pixel leading-none"
          style={{ color: "var(--bruise)", fontSize: "clamp(2rem, 9vw, 3rem)", letterSpacing: "0.1em", textShadow: "0 0 12px rgba(124,39,64,0.5)" }}
        >
          THE HOLD WENT DARK
        </h1>

        <div className="hr my-6 w-full" />

        <dl className="grid w-full grid-cols-2 gap-y-3 text-left">
          <dt className="label self-center">day reached</dt>
          <dd className="text-right text-2xl text-bone">{day}</dd>

          <dt className="label self-center">gold held</dt>
          <dd className="beam text-right text-2xl">{gold}</dd>

          <dt className="label self-center">species logged</dt>
          <dd className="text-right text-2xl text-bone">
            {discovered.length}
            <span className="text-base text-ash"> / {species.length}</span>
          </dd>
        </dl>

        <div className="hr my-6 w-full" />

        <p className="text-xl text-ash">The deep kept what it was owed.</p>

        <button
          type="button"
          onClick={() => useGame.getState().recover()}
          className="mt-8 flex min-h-[52px] w-full items-center justify-center border border-bruise bg-tide text-2xl tracking-widest text-bone transition-colors active:bg-deep"
        >
          HAUL BACK
        </button>

        <p className="mt-4 text-sm text-ash/50">you wake at Greymoor. the hold is empty.</p>
      </div>
    </div>
  );
}
