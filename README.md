# CETUS

**Fish the drowning dark.** A pixel-art cosmic-horror fishing game for the web — mobile-first, no backend, no install. Inspired by [DREDGE](https://www.dredge.game/).

> CETUS is the sea-monster constellation — the leviathan written into the stars.
> This is a cozy fishing loop with a dread engine underneath: the best catches
> live in the dark, and the dark does not want you out in it.

![CETUS title](docs/01-title.png)

---

## The loop

Sail the foggy dark → strike the timing-wheel to set the hook → pack your shaped
catch into a Tetris-style hold → race the spoilage clock and a rising **Panic**
back to port → sell by price-per-slot → upgrade your light, engine, hold, rod,
and hull → push into deeper, darker, richer water.

Night is the lure, not just the punishment. The rarest fish only bite after dark,
and your lantern is the only thing holding the deep back. Stay out too long and
the Panic eye opens — phantom rocks, hallucinations, a hull that bleeds out.

## What makes it tick

- **Procedural creatures, zero stock assets.** Every fish — hundreds of them — is
  generated from a seed by a hand-built pixel-art genome engine (`lib/fish`):
  body splines, fins, tails, eyes, bioluminescence, and eldritch *aberrant*
  mutations. No PNGs, no sprite sheets, no image API. The generator **is** the
  art direction.
- **The grid hold is the soul.** Shaped catches, rotation, spoilage that rots
  them, hull damage that corrupts cells. Every catch is an "is this worth the
  square footage?" decision.
- **Everything is deterministic.** The world, ports, hazards, and the entire
  species roster regenerate from one run seed. Same seed → same sea, every time.
- **All sound is synthesized** at runtime via WebAudio (`lib/audio`) — calm piano
  glints by day, a dissonant drone that sours with your Panic by night. No audio
  files.
- **Locked brand surface.** One warm lantern beam, one sickly bioluminescent
  teal, a bruise-red for the dread. Pixel font, scanlines, fog.

## Gallery

| Night & the Panic | The hold | The log |
|---|---|---|
| ![night](docs/02-night.png) | ![hold](docs/03-hold.png) | ![bestiary](docs/04-bestiary.png) |

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript (strict) · Tailwind v4
· Zustand (persist → `localStorage`) · Canvas2D · WebAudio · Playwright. Fully
static — **deploys to Vercel with zero configuration and no environment variables.**

## Develop

```bash
pnpm install
pnpm dev            # http://localhost:3000
pnpm build          # production build (fully static)
pnpm lint           # eslint
pnpm test           # Playwright E2E (builds + serves prod, drives the full loop)
```

The Zustand store is exposed on `window.__CETUS__` (for Playwright) so tests can
step the simulation and assert game state without scraping canvas pixels.

## Controls

- **Tap the water** to set a heading; the boat sails there.
- **CAST** when you're over disturbed water (a fishing node).
- **STRIKE** (tap / Space) on the green band to fill the line; gold band = trophy.
- **HOLD** to pack the catch — tap a fish to lift, **ROTATE**, tap a cell to drop,
  **DUMP** to throw it overboard. **AUTO-STOW** does the packing for you.
- **DOCK** at a port to sell, upgrade, repair, and rest until dawn.
- **LOG** opens the bestiary of everything you've hauled up.

## Layout

```
lib/
  rng.ts      deterministic RNG (hash + mulberry32)
  types.ts    shared type contracts (single source of truth)
  fish/       procedural pixel-art creature generator
  audio/      WebAudio synthesis (sfx + evolving ambience)
  world/      regions, procedural species rosters, map geography
  econ/       spoilage, pricing, polyomino grid, upgrade tables
  store/      Zustand game store (the simulation)
components/
  game/       WorldCanvas (the ocean) + Game (the conductor)
  ui/         title, HUD, fishing wheel, hold, port, bestiary, panic eye
tests/        Playwright E2E
```

See [`AGENTS.md`](AGENTS.md) for design pillars and build conventions.

---

*inspired by DREDGE · made for the deep* 🌌
