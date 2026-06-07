/*
 * HUD — the sailing overlay. Top: day/clock, region, gold, hull, the panic eye.
 * Bottom: context action (CAST / DOCK), the hold, the log, and a home bearing
 * compass so you never lose the harbor in the dark.
 */
"use client";

import { useGame, phaseLabel, isNight } from "@/lib/store/game";
import { regionAt, PORTS } from "@/lib/world";
import { deriveBoatStats } from "@/lib/econ";
import PanicEye from "./PanicEye";

const NODE_RANGE = 3.2;
const PORT_RANGE = 4.5;

export default function HUD() {
  const boat = useGame((s) => s.boat);
  const day = useGame((s) => s.day);
  const clock = useGame((s) => s.clock);
  const gold = useGame((s) => s.gold);
  const hull = useGame((s) => s.hull);
  const panic = useGame((s) => s.panic);
  const levels = useGame((s) => s.levels);
  const holdCount = useGame((s) => s.hold.length);

  const stats = deriveBoatStats(levels);
  const reg = regionAt(boat.x, boat.y);
  const night = isNight(clock);

  // context: nearest node / port (non-reactive reads; HUD re-renders each tick)
  const st = useGame.getState();
  const nn = st.nearestNode();
  const np = st.nearestPort();
  const canCast = nn && nn.dist <= NODE_RANGE && nn.node.stock > 0;
  const canDock = np && np.dist <= PORT_RANGE;

  // home bearing arrow (to Greymoor, PORTS[0])
  const home = PORTS[0];
  const bearing = Math.atan2(home.pos.y - boat.y, home.pos.x - boat.x);
  const homeDist = Math.hypot(home.pos.x - boat.x, home.pos.y - boat.y);

  const hullPct = Math.max(0, (hull / stats.maxHull) * 100);

  return (
    <>
      {/* top status */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex flex-col gap-1 border border-ash/25 bg-abyss/70 px-3 py-2 backdrop-blur-[1px]">
          <div className="flex items-center gap-2">
            <span className="label">day {day}</span>
            <span className={`text-sm ${night ? "glow-lumen" : "beam"}`}>
              {phaseLabel(clock)}
            </span>
          </div>
          <div className="text-lg leading-none text-bone">{reg.name}</div>
          {/* day arc */}
          <div className="mt-1 h-1 w-32 bg-deep">
            <div
              className="h-full bg-ash/60"
              style={{ width: `${clock * 100}%` }}
            />
          </div>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-1 border border-ash/25 bg-abyss/70 px-3 py-2 backdrop-blur-[1px]">
          <div className="text-xl beam" data-testid="gold">
            {gold}g
          </div>
          <PanicEye panic={panic} />
          {/* hull */}
          <div className="mt-1 flex items-center gap-1">
            <span className="label">hull</span>
            <div className="h-2 w-20 border border-ash/30 bg-deep">
              <div
                className="h-full"
                style={{
                  width: `${hullPct}%`,
                  background:
                    hullPct > 50
                      ? "#46c4b0"
                      : hullPct > 25
                        ? "#f0a838"
                        : "#7c2740",
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* home compass — subtle, top-center */}
      {homeDist > 6 && (
        <div className="pointer-events-none fixed left-1/2 top-3 z-20 -translate-x-1/2 flex flex-col items-center">
          <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
            <g transform={`rotate(${(bearing * 180) / Math.PI + 90} 11 11)`}>
              <polygon points="11,2 7,12 11,9 15,12" fill="#f0a838" />
            </g>
          </svg>
          <span className="label" style={{ fontSize: "0.55rem" }}>
            home
          </span>
        </div>
      )}

      {/* bottom action bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 flex items-end justify-between gap-2 p-3">
        <div className="flex gap-2">
          <button
            data-testid="hold-btn"
            onPointerDown={() => st.setPhase("hold")}
            className="relative h-14 border border-ash/40 bg-abyss/70 px-4 text-lg text-bone backdrop-blur-[1px] active:bg-bone/10"
          >
            HOLD
            {holdCount > 0 && (
              <span className="absolute -right-1 -top-1 bg-lantern px-1 text-xs text-abyss">
                {holdCount}
              </span>
            )}
          </button>
          <button
            data-testid="log-btn"
            onPointerDown={() => st.setPhase("bestiary")}
            className="h-14 border border-ash/40 bg-abyss/70 px-4 text-lg text-bone backdrop-blur-[1px] active:bg-bone/10"
          >
            LOG
          </button>
        </div>

        {/* primary context action */}
        <div className="flex-1" />
        {canCast ? (
          <button
            data-testid="cast-btn"
            onPointerDown={() => st.tryStartFishing()}
            className="h-16 border-2 border-lumen bg-lumen/15 px-6 text-2xl tracking-widest text-lumen active:bg-lumen/30 pulse-beam"
          >
            CAST
          </button>
        ) : canDock ? (
          <button
            data-testid="dock-btn"
            onPointerDown={() => st.tryDock()}
            className="h-16 border-2 border-lantern bg-lantern/15 px-6 text-2xl tracking-widest text-lantern active:bg-lantern/30"
          >
            DOCK
          </button>
        ) : (
          <div className="flex h-16 items-center px-4 text-sm text-ash">
            tap the water to sail
          </div>
        )}
      </div>
    </>
  );
}
