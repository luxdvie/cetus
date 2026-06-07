/*
 * Toast — terse, transient status lines in the brand voice. Auto-dismiss.
 */
"use client";

import { useEffect } from "react";
import { useGame } from "@/lib/store/game";

export default function Toast() {
  const toast = useGame((s) => s.toast);
  const clearToast = useGame((s) => s.clearToast);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clearToast, 2600);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  if (!toast) return null;

  const color =
    toast.kind === "good"
      ? "border-lumen/60 text-bone"
      : toast.kind === "bad"
        ? "border-bruise/60 text-bone"
        : "border-ash/40 text-ash";

  return (
    <div
      data-testid="toast"
      className={`surface pointer-events-none fixed left-1/2 top-24 z-40 -translate-x-1/2 border bg-abyss/90 px-4 py-2 text-center text-sm backdrop-blur-[1px] ${color}`}
    >
      {toast.text}
    </div>
  );
}
