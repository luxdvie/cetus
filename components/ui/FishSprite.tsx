/*
 * FishSprite — DOM bridge to the procedural creature generator. Renders the
 * low-res pixel-art canvas from lib/fish, integer-upscaled and crisp.
 * Client-only (the generator needs `document`).
 */
"use client";

import { useEffect, useRef } from "react";
import { createFishSprite } from "@/lib/fish";
import type { FishTint } from "@/lib/types";

export default function FishSprite({
  seed,
  px = 64,
  aberrant = false,
  facing = 1,
  tint,
  className,
}: {
  seed: number;
  /** Target size on the long axis, in css px. */
  px?: number;
  aberrant?: boolean;
  facing?: 1 | -1;
  tint?: FishTint;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let sprite: HTMLCanvasElement;
    try {
      sprite = createFishSprite(seed, { size: 64, aberrant, facing, tint });
    } catch {
      return;
    }
    const scale = Math.max(1, Math.floor(px / sprite.width));
    canvas.width = sprite.width * scale;
    canvas.height = sprite.height * scale;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
  }, [seed, px, aberrant, facing, tint]);

  return (
    <canvas
      ref={ref}
      className={className}
      style={{ imageRendering: "pixelated", maxWidth: "100%" }}
      aria-hidden
    />
  );
}
