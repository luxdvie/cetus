/*
 * FishingWheel — the catch minigame. A sweeping indicator races a ring; strike
 * when it crosses a green band to fill the catch meter. A rare gold band lands a
 * trophy. Miss and the line unwinds. Touch: big STRIKE button. Key: Space.
 */
"use client";

import { useEffect, useRef, useState } from "react";
import { useGame } from "@/lib/store/game";
import { audio } from "@/lib/audio";

interface Band {
  a0: number; // radians
  a1: number;
  gold: boolean;
}

const TAU = Math.PI * 2;

function makeBands(seed: number, hard: number): Band[] {
  // deterministic-ish band layout per catch; hard in [0,1] shrinks bands
  const rng = (n: number) => {
    const x = Math.sin(seed * 99.7 + n * 12.9) * 43758.5453;
    return x - Math.floor(x);
  };
  const bands: Band[] = [];
  const count = 2 + Math.floor(rng(0) * 2);
  const span = (0.5 - hard * 0.28) * (TAU / 8); // each green band width
  for (let i = 0; i < count; i++) {
    const a0 = rng(i + 1) * TAU;
    bands.push({ a0, a1: a0 + span, gold: false });
  }
  // ~40% chance of a gold (trophy) band, smaller
  if (rng(7) < 0.42) {
    const a0 = rng(9) * TAU;
    bands.push({ a0, a1: a0 + span * 0.5, gold: true });
  }
  return bands;
}

function inBand(angle: number, b: Band): boolean {
  const a = ((angle % TAU) + TAU) % TAU;
  const lo = ((b.a0 % TAU) + TAU) % TAU;
  const hi = lo + (b.a1 - b.a0);
  return (a >= lo && a <= hi) || (a + TAU >= lo && a + TAU <= hi);
}

export default function FishingWheel() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const activeNodeId = useGame((s) => s.activeNodeId);
  const nodes = useGame((s) => s.nodes);
  const node = nodes.find((n) => n.id === activeNodeId);
  const nocturnal = node?.nocturnal ?? false;
  const depthHard =
    node?.depth === "abyssal"
      ? 1
      : node?.depth === "deep"
        ? 0.66
        : node?.depth === "shallow"
          ? 0.33
          : 0;

  // mutable game state held in refs (animated, not React state)
  const stateRef = useRef({
    angle: 0,
    speed: 2.1 + depthHard * 1.1,
    progress: 0.16,
    trophy: false,
    bands: makeBands((activeNodeId ?? "x").length + (node?.stock ?? 1) * 7, depthHard),
    done: false,
    flash: 0, // ms of feedback flash; >0 good, <0 bad
  });
  const [progressView, setProgressView] = useState(0.16);
  const [trophyView, setTrophyView] = useState(false);
  const [feedback, setFeedback] = useState<"" | "good" | "miss" | "gold">("");

  const strike = () => {
    const s = stateRef.current;
    if (s.done) return;
    audio.unlock();
    const hit = s.bands.find((b) => inBand(s.angle, b));
    if (hit) {
      if (hit.gold) {
        s.progress += 0.34;
        s.trophy = true;
        setTrophyView(true);
        setFeedback("gold");
        audio.play("trophy", { gain: 0.5 });
      } else {
        s.progress += 0.27;
        setFeedback("good");
        audio.play("strike-good");
      }
      s.flash = 1;
      // reshuffle bands and nudge speed for escalation
      s.bands = makeBands(Math.floor(s.angle * 1000) + s.bands.length, depthHard);
      s.speed += 0.18;
    } else {
      s.progress -= 0.19;
      s.flash = -1;
      setFeedback("miss");
      audio.play("strike-miss");
    }
    s.progress = Math.min(1.2, s.progress);
    setProgressView(Math.max(0, s.progress));

    if (s.progress >= 1) {
      s.done = true;
      audio.play("reel");
      setTimeout(() => {
        useGame.getState().resolveCatch({ success: true, trophy: s.trophy });
      }, 280);
    } else if (s.progress <= -0.16) {
      s.done = true;
      setTimeout(() => {
        useGame.getState().resolveCatch({ success: false, trophy: false });
      }, 220);
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Space" || e.code === "Enter") {
        e.preventDefault();
        strike();
      }
      if (e.code === "Escape") useGame.getState().cancelFishing();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const SZ = 132;
    canvas.width = SZ;
    canvas.height = SZ;
    ctx.imageSmoothingEnabled = false;
    let raf = 0;
    let last = performance.now();
    const accent = nocturnal ? "#46c4b0" : "#f0a838";

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      if (!s.done) s.angle = (s.angle + s.speed * dt) % TAU;
      if (s.flash > 0) s.flash -= dt * 4;
      if (s.flash < 0) s.flash += dt * 4;

      const cx = SZ / 2;
      const cy = SZ / 2;
      const R = 54;
      ctx.clearRect(0, 0, SZ, SZ);

      // base ring
      ctx.strokeStyle = "#0e2128";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = "#1a2c33";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R + 7, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, R - 7, 0, TAU);
      ctx.stroke();

      // bands
      for (const b of s.bands) {
        ctx.strokeStyle = b.gold ? "#f0a838" : "#46c4b0";
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.arc(cx, cy, R, b.a0, b.a1);
        ctx.stroke();
        if (b.gold) {
          ctx.strokeStyle = "#ffd98a";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, R, b.a0, b.a1);
          ctx.stroke();
        }
      }

      // indicator
      const ix = cx + Math.cos(s.angle) * R;
      const iy = cy + Math.sin(s.angle) * R;
      ctx.strokeStyle = "#d8d2bf";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(s.angle) * (R - 9), cy + Math.sin(s.angle) * (R - 9));
      ctx.lineTo(cx + Math.cos(s.angle) * (R + 9), cy + Math.sin(s.angle) * (R + 9));
      ctx.stroke();
      ctx.fillStyle = "#d8d2bf";
      ctx.fillRect(ix - 2, iy - 2, 4, 4);

      // hub flash
      if (s.flash > 0.02) {
        ctx.fillStyle = accent;
        ctx.globalAlpha = s.flash;
        ctx.beginPath();
        ctx.arc(cx, cy, 16, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else if (s.flash < -0.02) {
        ctx.fillStyle = "#7c2740";
        ctx.globalAlpha = -s.flash;
        ctx.beginPath();
        ctx.arc(cx, cy, 16, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [nocturnal]);

  const fbText =
    feedback === "gold"
      ? "TROPHY STRIKE"
      : feedback === "good"
        ? "HOOKED"
        : feedback === "miss"
          ? "SLIPPING"
          : "";

  return (
    <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-abyss/70 backdrop-blur-[1px] crt">
      <div className="surface flex flex-col items-center gap-5 px-6">
        <div className="text-center">
          <div className="label">{nocturnal ? "something in the dark" : "a bite"}</div>
          <div className="mt-1 text-2xl beam tracking-widest">SET THE HOOK</div>
        </div>

        <canvas
          ref={canvasRef}
          data-testid="fishing-wheel"
          className="h-[264px] w-[264px]"
          style={{ imageRendering: "pixelated" }}
        />

        {/* catch meter */}
        <div className="w-56">
          <div className="label mb-1 flex justify-between">
            <span>line</span>
            <span className={trophyView ? "beam" : ""}>
              {trophyView ? "TROPHY" : `${Math.round(progressView * 100)}%`}
            </span>
          </div>
          <div className="h-3 w-full border border-ash/40 bg-deep">
            <div
              className="h-full transition-[width] duration-150"
              style={{
                width: `${Math.min(100, progressView * 100)}%`,
                background: trophyView ? "#f0a838" : "#46c4b0",
              }}
            />
          </div>
          <div className="mt-1 h-4 text-center text-sm">
            <span
              className={
                feedback === "miss"
                  ? "text-bruise"
                  : feedback === "gold"
                    ? "beam"
                    : "glow-lumen"
              }
            >
              {fbText}
            </span>
          </div>
        </div>

        <button
          data-testid="strike-btn"
          onPointerDown={(e) => {
            e.preventDefault();
            strike();
          }}
          className="no-select h-20 w-56 border-2 border-lantern bg-lantern/10 text-3xl tracking-[0.3em] text-lantern active:bg-lantern/25"
        >
          STRIKE
        </button>
        <button
          onPointerDown={() => useGame.getState().cancelFishing()}
          className="label active:text-bone"
        >
          cut the line
        </button>
      </div>
    </div>
  );
}
