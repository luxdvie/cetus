/*
 * PanicEye — the sanity tell. Calm and near-closed when the deck is green;
 * wide, red, and twitching as the dark gets into your head. (DREDGE's eye.)
 */
"use client";

export default function PanicEye({ panic }: { panic: number }) {
  const open = 0.18 + panic * 0.82; // lid aperture
  const pupil = panic > 0.42; // turns to dread
  const twitch = panic > 0.62;
  const w = 34;
  const h = 22;
  const lid = (h / 2) * open;

  return (
    <div className="flex items-center gap-2">
      <svg
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        className={twitch ? "flicker" : ""}
        aria-hidden
      >
        {/* eye white / socket */}
        <ellipse
          cx={w / 2}
          cy={h / 2}
          rx={w / 2 - 2}
          ry={lid}
          fill={pupil ? "#1a0c10" : "#0e2128"}
          stroke={pupil ? "#7c2740" : "#7d8a86"}
          strokeWidth={1}
        />
        {/* iris/pupil */}
        {open > 0.3 && (
          <circle
            cx={w / 2}
            cy={h / 2}
            r={Math.min(lid - 1, 4 + panic * 2)}
            fill={pupil ? "#7c2740" : "#46c4b0"}
          />
        )}
        {open > 0.3 && (
          <circle cx={w / 2} cy={h / 2} r={1.5} fill="#04080b" />
        )}
      </svg>
      <span
        className={`label ${pupil ? "text-bruise" : ""}`}
        data-testid="panic-label"
      >
        {panic < 0.2
          ? "CALM"
          : panic < 0.42
            ? "UNEASY"
            : panic < 0.7
              ? "DREAD"
              : "PANIC"}
      </span>
    </div>
  );
}
