/*
 * Game — the conductor. Mounts the world canvas and switches the overlay by
 * phase. Gates first paint on store hydration to avoid SSR/localStorage
 * mismatch, and exposes the store on window.__CETUS__ for Playwright.
 */
"use client";

import { useEffect, useState } from "react";
import { useGame } from "@/lib/store/game";
import WorldCanvas from "./WorldCanvas";
import HUD from "@/components/ui/HUD";
import Toast from "@/components/ui/Toast";
import FishingWheel from "@/components/ui/FishingWheel";
import HoldView from "@/components/ui/HoldView";
import PortView from "@/components/ui/PortView";
import Bestiary from "@/components/ui/Bestiary";
import TitleScreen from "@/components/ui/TitleScreen";
import LostScreen from "@/components/ui/LostScreen";

declare global {
  interface Window {
    __CETUS__?: typeof useGame;
  }
}

export default function Game() {
  const [ready, setReady] = useState(false);
  const phase = useGame((s) => s.phase);
  const init = useGame((s) => s.init);

  useEffect(() => {
    // hydrate runtime from the persisted seed, then reveal on the next frame
    // (deferring the setState out of the effect body avoids cascading renders)
    init();
    if (typeof window !== "undefined") window.__CETUS__ = useGame;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [init]);

  if (!ready) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-abyss">
        <span className="label flicker">sounding the deep…</span>
      </div>
    );
  }

  const worldVisible =
    phase === "sailing" || phase === "fishing" || phase === "lost";

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-abyss">
      {worldVisible && <WorldCanvas />}

      {phase === "sailing" && (
        <>
          <HUD />
          <Toast />
        </>
      )}
      {phase === "fishing" && <FishingWheel />}
      {phase === "hold" && <HoldView />}
      {phase === "port" && (
        <>
          <PortView />
          <Toast />
        </>
      )}
      {phase === "bestiary" && <Bestiary />}
      {phase === "title" && <TitleScreen />}
      {phase === "lost" && <LostScreen />}
    </main>
  );
}
