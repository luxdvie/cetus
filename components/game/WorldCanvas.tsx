/*
 * WorldCanvas — the 2D ocean. Pixel-art, chunky, atmospheric. Owns the rAF
 * sim loop (calls store.tick) and renders camera-on-boat each frame WITHOUT
 * triggering React re-renders: it reads useGame.getState() directly.
 *
 * Rendered at low internal resolution and upscaled via image-rendering:pixelated
 * for the crisp deep-sea pixel look. Light is the only thing holding the dark.
 */
"use client";

import { useEffect, useRef } from "react";
import { useGame, darkness } from "@/lib/store/game";
import { regionAt, PORTS } from "@/lib/world";
import { deriveBoatStats } from "@/lib/econ";

const PIXEL = 3; // css px per render px (chunkiness)
const TILE = 11; // render px per world tile

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}
function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  const r = Math.round(ar + (br - ar) * t);
  const g = Math.round(ag + (bg - ag) * t);
  const bl = Math.round(ab + (bb - ab) * t);
  return `rgb(${r},${g},${bl})`;
}

export default function WorldCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;

    let rw = 0;
    let rh = 0;
    const resize = () => {
      const cw = canvas.clientWidth || window.innerWidth;
      const ch = canvas.clientHeight || window.innerHeight;
      rw = Math.max(80, Math.round(cw / PIXEL));
      rh = Math.max(80, Math.round(ch / PIXEL));
      canvas.width = rw;
      canvas.height = rh;
      ctx.imageSmoothingEnabled = false;
    };
    resize();
    window.addEventListener("resize", resize);

    // ── pointer: tap to set sail target ──────────────────────────
    let downX = 0;
    let downY = 0;
    let downT = 0;
    const toWorld = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const px = ((clientX - rect.left) / rect.width) * rw;
      const py = ((clientY - rect.top) / rect.height) * rh;
      const st = useGame.getState();
      return {
        x: st.boat.x + (px - rw / 2) / TILE,
        y: st.boat.y + (py - rh / 2) / TILE,
      };
    };
    const onDown = (e: PointerEvent) => {
      downX = e.clientX;
      downY = e.clientY;
      downT = performance.now();
    };
    const onUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      const st = useGame.getState();
      if (st.phase !== "sailing") return;
      if (moved < 14 && performance.now() - downT < 600) {
        const w = toWorld(e.clientX, e.clientY);
        st.setTarget(w.x, w.y);
        if (st.audioOn) {
          // first-gesture unlock for audio
          import("@/lib/audio").then((m) => m.audio.unlock());
        }
      }
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointerup", onUp);

    // ── render helpers ───────────────────────────────────────────
    let last = performance.now();
    let raf = 0;
    let tAccum = 0;

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      tAccum += dt;
      const st = useGame.getState();

      // advance sim
      if (st.phase === "sailing") st.tick(dt);

      const cam = st.boat;
      const reg = regionAt(cam.x, cam.y);
      const pal = reg.palette;
      const dark = darkness(st.clock);
      const stats = deriveBoatStats(st.levels);

      // ── water base ──
      ctx.fillStyle = pal.mid;
      ctx.fillRect(0, 0, rw, rh);

      // depth banding + wave shimmer (cheap procedural)
      const waveT = tAccum * 0.6;
      for (let sy = 0; sy < rh; sy += 2) {
        const wy = cam.y + (sy - rh / 2) / TILE;
        // large slow swell
        const swell = Math.sin(wy * 0.25 + waveT) * 0.5 + 0.5;
        const band = mix(pal.deep, pal.shallow, swell * 0.5 + 0.15);
        ctx.fillStyle = band;
        ctx.globalAlpha = 0.18;
        ctx.fillRect(0, sy, rw, 2);
      }
      ctx.globalAlpha = 1;

      // glints (sparse, only by day)
      if (dark < 0.7) {
        ctx.fillStyle = mix(pal.shallow, "#d8d2bf", 0.3);
        for (let i = 0; i < 24; i++) {
          const gx =
            ((Math.sin(i * 12.9 + waveT * 0.7) * 0.5 + 0.5) * rw) | 0;
          const gy =
            ((Math.cos(i * 4.3 + waveT * 1.1) * 0.5 + 0.5) * rh) | 0;
          ctx.globalAlpha = (1 - dark) * 0.22 * (0.5 + 0.5 * Math.sin(waveT * 3 + i));
          ctx.fillRect(gx, gy, 1, 1);
        }
        ctx.globalAlpha = 1;
      }

      // world->screen
      const sx = (wx: number) => rw / 2 + (wx - cam.x) * TILE;
      const sy = (wy: number) => rh / 2 + (wy - cam.y) * TILE;
      const onScreen = (wx: number, wy: number, pad = 4) =>
        wx > cam.x - rw / 2 / TILE - pad &&
        wx < cam.x + rw / 2 / TILE + pad &&
        wy > cam.y - rh / 2 / TILE - pad &&
        wy < cam.y + rh / 2 / TILE + pad;

      // ── hazards (rocks / reefs) ──
      for (const h of st.hazards) {
        if (h.phantom && st.panic < 0.42) continue;
        if (!onScreen(h.pos.x, h.pos.y)) continue;
        const hx = sx(h.pos.x);
        const hy = sy(h.pos.y);
        const r = h.radius * TILE;
        if (h.phantom) {
          const fl = Math.sin(tAccum * 9 + h.pos.x) > 0 ? 1 : 0.35;
          drawRock(ctx, hx, hy, r, h.pos.x * 7 + h.pos.y * 13, {
            body: "#0a0f12",
            facet: "#46c4b0",
            alpha: fl * st.panic,
            foam: null,
          });
        } else {
          drawRock(ctx, hx, hy, r, h.pos.x * 7 + h.pos.y * 13, {
            body: "#0b131a",
            facet: mix("#0b131a", pal.shallow, 0.55),
            alpha: 1,
            foam: mix(pal.shallow, "#d8d2bf", 0.3),
          });
        }
      }

      // ── fishing nodes (disturbed water) ──
      for (const n of st.nodes) {
        if (n.stock <= 0) continue;
        if (!onScreen(n.pos.x, n.pos.y)) continue;
        const nx = sx(n.pos.x);
        const ny = sy(n.pos.y);
        const glow = n.nocturnal;
        const pulse = (Math.sin(tAccum * 2 + n.pos.x) * 0.5 + 0.5);
        // expanding ripple rings
        for (let ring = 0; ring < 3; ring++) {
          const rr = ((tAccum * 0.8 + ring * 0.5 + n.pos.y) % 1.5);
          ctx.strokeStyle = glow ? "#46c4b0" : mix(pal.shallow, "#d8d2bf", 0.4);
          ctx.globalAlpha = Math.max(0, 0.5 - rr * 0.33) * (glow ? 1 : 0.7);
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(nx, ny, rr * TILE * 2.4, 0, Math.PI * 2);
          ctx.stroke();
        }
        // circling silhouettes
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = glow ? "#46c4b0" : "#05090b";
        for (let f = 0; f < 3; f++) {
          const a = tAccum * 1.3 + (f * Math.PI * 2) / 3 + n.pos.x;
          const fx = nx + Math.cos(a) * TILE * (1.1 + pulse * 0.3);
          const fy = ny + Math.sin(a) * TILE * 0.7;
          ctx.fillRect(fx - 1, fy, 3, 1);
        }
        ctx.globalAlpha = 1;
      }

      // ── ports ──
      for (const p of PORTS) {
        if (!onScreen(p.pos.x, p.pos.y, 8)) continue;
        const px = sx(p.pos.x);
        const py = sy(p.pos.y);
        // dock
        ctx.fillStyle = "#1a1208";
        ctx.fillRect(px - 6, py - 2, 12, 6);
        ctx.fillStyle = mix("#1a1208", "#f0a838", 0.2);
        ctx.fillRect(px - 6, py - 2, 12, 1);
        // lighthouse
        ctx.fillStyle = "#0e1518";
        ctx.fillRect(px - 2, py - 12, 4, 11);
        // pulsing lantern
        const lp = 0.6 + 0.4 * Math.sin(tAccum * 2.5 + p.pos.x);
        ctx.fillStyle = "#f0a838";
        ctx.globalAlpha = lp;
        ctx.fillRect(px - 2, py - 14, 4, 3);
        ctx.globalAlpha = lp * 0.25;
        ctx.fillRect(px - 5, py - 15, 10, 5);
        ctx.globalAlpha = 1;
      }

      // ── the boat ──
      drawBoat(ctx, rw / 2, rh / 2, st.heading, st.moving, tAccum);

      // ── darkness / fog overlay with lantern cutout ──
      if (dark > 0.01) {
        const lr = stats.lightRadius * TILE;
        // fog fill
        const fog = ctx.createRadialGradient(
          rw / 2,
          rh / 2,
          lr * 0.35,
          rw / 2,
          rh / 2,
          Math.max(rw, rh) * 0.75,
        );
        const [fr, fg, fb] = hexToRgb(pal.fog);
        fog.addColorStop(0, `rgba(${fr},${fg},${fb},0)`);
        fog.addColorStop(0.5, `rgba(${fr},${fg},${fb},${0.55 * dark})`);
        fog.addColorStop(1, `rgba(4,8,11,${0.92 * dark})`);
        ctx.fillStyle = fog;
        ctx.fillRect(0, 0, rw, rh);
        // warm lantern wash near boat
        const lamp = ctx.createRadialGradient(
          rw / 2,
          rh / 2,
          0,
          rw / 2,
          rh / 2,
          lr,
        );
        lamp.addColorStop(0, `rgba(240,168,56,${0.16 * dark})`);
        lamp.addColorStop(1, "rgba(240,168,56,0)");
        ctx.fillStyle = lamp;
        ctx.fillRect(0, 0, rw, rh);
      }

      // ── panic distortion ──
      if (st.panic > 0.42) {
        const p = (st.panic - 0.42) / 0.58;
        // chromatic phantom shapes drifting in the fog
        ctx.globalAlpha = p * 0.5;
        ctx.fillStyle = "#7c2740";
        for (let i = 0; i < 5; i++) {
          const a = tAccum * 0.3 + i * 1.7;
          const dx = rw / 2 + Math.cos(a) * rw * 0.4;
          const dy = rh / 2 + Math.sin(a * 0.7) * rh * 0.4;
          const flick = Math.sin(tAccum * 7 + i) > 0.3 ? 1 : 0;
          ctx.globalAlpha = p * 0.35 * flick;
          ctx.fillRect(dx - 2, dy - 8, 4, 16);
          ctx.fillRect(dx - 1, dy - 11, 2, 3);
        }
        ctx.globalAlpha = 1;
        // red vignette pulse
        const vig = ctx.createRadialGradient(
          rw / 2,
          rh / 2,
          rh * 0.2,
          rw / 2,
          rh / 2,
          rh * 0.7,
        );
        vig.addColorStop(0, "rgba(124,39,64,0)");
        vig.addColorStop(1, `rgba(124,39,64,${p * 0.4 * (0.7 + 0.3 * Math.sin(tAccum * 4))})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, rw, rh);
      }

      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      data-testid="world-canvas"
      className="fixed inset-0 h-full w-full"
      style={{ touchAction: "none" }}
    />
  );
}

/**
 * Draw a reef as a deterministic cluster of chunky pixel rocks (not a black
 * rectangle). Seeded by world position so each reef is stable across frames.
 */
function drawRock(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  seed: number,
  style: { body: string; facet: string; alpha: number; foam: string | null },
) {
  // tiny deterministic prng
  let s = (Math.floor(seed * 100) ^ 0x9e3779b9) >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  ctx.globalAlpha = style.alpha;
  const chunks = Math.max(3, Math.round(r * 0.7));
  const blocks: { x: number; y: number; w: number; h: number }[] = [];
  for (let i = 0; i < chunks; i++) {
    const a = rnd() * Math.PI * 2;
    const dist = rnd() * r * 0.7;
    const bw = Math.max(2, Math.round(r * (0.3 + rnd() * 0.5)));
    const bh = Math.max(2, Math.round(r * (0.25 + rnd() * 0.45)));
    const bx = Math.round(cx + Math.cos(a) * dist - bw / 2);
    const by = Math.round(cy + Math.sin(a) * dist * 0.7 - bh / 2);
    blocks.push({ x: bx, y: by, w: bw, h: bh });
  }
  // bodies — vary each block's value so the mass reads as stone, not void
  for (const b of blocks) {
    ctx.fillStyle = mix(style.body, style.facet, rnd() * 0.22);
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
  // moonlit top facets
  ctx.fillStyle = style.facet;
  ctx.globalAlpha = style.alpha * 0.85;
  for (const b of blocks) ctx.fillRect(b.x, b.y, b.w, 1);
  // foam at the waterline base
  if (style.foam) {
    ctx.fillStyle = style.foam;
    ctx.globalAlpha = style.alpha * 0.4 * (0.7 + 0.3 * Math.sin(seed));
    let minX = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const b of blocks) {
      minX = Math.min(minX, b.x);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    ctx.fillRect(minX - 1, maxY, maxX - minX + 2, 1);
  }
  ctx.globalAlpha = 1;
}

function drawBoat(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  heading: number,
  moving: boolean,
  t: number,
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(heading);
  // wake
  if (moving) {
    ctx.fillStyle = "rgba(216,210,191,0.25)";
    const wob = Math.sin(t * 8) * 0.5;
    ctx.fillRect(-10, -1 + wob, 5, 1);
    ctx.fillRect(-13, 1 + wob, 4, 1);
  }
  // hull (pointing +x)
  ctx.fillStyle = "#2a1d10";
  ctx.fillRect(-5, -3, 11, 6);
  ctx.fillStyle = "#3d2a17";
  ctx.fillRect(-5, -3, 11, 2);
  // prow
  ctx.fillStyle = "#2a1d10";
  ctx.fillRect(6, -2, 3, 4);
  // cabin
  ctx.fillStyle = "#15100a";
  ctx.fillRect(-3, -2, 4, 4);
  // lantern at the bow — the one warm light
  const lp = 0.7 + 0.3 * Math.sin(t * 4);
  ctx.fillStyle = "#f0a838";
  ctx.globalAlpha = lp;
  ctx.fillRect(8, -1, 2, 2);
  ctx.globalAlpha = lp * 0.4;
  ctx.fillRect(7, -2, 4, 4);
  ctx.globalAlpha = 1;
  ctx.restore();
}
