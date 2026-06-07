/*
 * TitleScreen — the first breath above the water. A dark harbor at night, one
 * lantern wordmark, a few creatures drifting in the deep behind the glass.
 * Reads the save off the store to decide between CONTINUE and SET SAIL.
 */
"use client";

import { useGame } from "@/lib/store/game";
import FishSprite from "@/components/ui/FishSprite";

// A few fixed seeds for the background drift — deterministic, never random.
const DRIFTERS: { seed: number; px: number; top: string; dur: string; delay: string; ab: boolean; face: 1 | -1 }[] = [
  { seed: 0x1a2b3c4d, px: 120, top: "18%", dur: "46s", delay: "0s", ab: false, face: 1 },
  { seed: 0x9f8e7d6c, px: 76, top: "58%", dur: "62s", delay: "-22s", ab: true, face: -1 },
  { seed: 0x4c5d6e7f, px: 96, top: "78%", dur: "54s", delay: "-38s", ab: false, face: 1 },
];

export default function TitleScreen() {
  const discovered = useGame((s) => s.discovered);
  const day = useGame((s) => s.day);
  const gold = useGame((s) => s.gold);
  const audioOn = useGame((s) => s.audioOn);

  const hasSave = discovered.length > 0 || day > 1 || gold > 0;

  return (
    <div className="crt no-select relative flex min-h-[100dvh] w-full flex-col items-center justify-center overflow-hidden bg-abyss px-6 text-bone">
      {/* drifting creatures, far down in the dark */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <style>{`
          @keyframes cetus-drift {
            from { transform: translateX(-30vw); }
            to   { transform: translateX(130vw); }
          }
        `}</style>
        {DRIFTERS.map((d, i) => (
          <div
            key={i}
            className="absolute left-0 opacity-[0.12]"
            style={{
              top: d.top,
              animation: `cetus-drift ${d.dur} linear ${d.delay} infinite`,
            }}
          >
            <FishSprite seed={d.seed} px={d.px} aberrant={d.ab} facing={d.face} />
          </div>
        ))}
      </div>

      {/* wordmark + content column */}
      <div className="surface relative z-10 flex w-full max-w-sm flex-col items-center text-center">
        <p className="label mb-3">the sea-monster constellation</p>

        <h1
          className="beam pulse-beam font-pixel leading-none"
          style={{ fontSize: "clamp(4rem, 22vw, 8rem)", letterSpacing: "0.18em", marginRight: "-0.18em" }}
        >
          CETUS
        </h1>

        <div className="hr my-5 w-40" />

        <p className="glow-lumen text-2xl tracking-wide">fish the drowning dark</p>
        <p className="mt-1 text-lg text-ash">the deep remembers what it is owed</p>

        <div className="mt-9 flex w-full flex-col gap-3">
          {hasSave ? (
            <>
              <button
                type="button"
                onClick={() => useGame.getState().setPhase("sailing")}
                className="flex min-h-[52px] w-full items-center justify-center border border-lantern bg-tide text-2xl tracking-widest text-lantern transition-colors active:bg-deep"
              >
                CONTINUE
              </button>
              <button
                type="button"
                onClick={() => {
                  useGame.getState().hardReset();
                  useGame.getState().newRun();
                }}
                className="flex min-h-[44px] w-full items-center justify-center border border-ash/40 bg-deep text-lg tracking-widest text-ash transition-colors active:bg-tide active:text-bone"
              >
                NEW RUN
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => useGame.getState().newRun()}
              className="flex min-h-[56px] w-full items-center justify-center border border-lantern bg-tide text-3xl tracking-widest text-lantern transition-colors active:bg-deep"
            >
              SET SAIL
            </button>
          )}

          {/* sound toggle */}
          <button
            type="button"
            onClick={() => useGame.getState().setAudio(!audioOn)}
            className="mt-1 flex min-h-[40px] w-full items-center justify-between border border-ash/25 bg-deep/60 px-4 text-base text-ash transition-colors active:bg-tide"
            aria-pressed={audioOn}
          >
            <span className="label">sound</span>
            <span className={audioOn ? "beam" : "text-ash/60"}>{audioOn ? "ON" : "OFF"}</span>
          </button>
        </div>

        <p className="mt-10 text-sm text-ash/50">inspired by DREDGE · made for the deep</p>
      </div>
    </div>
  );
}
