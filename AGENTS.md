# CETUS — build notes & conventions

> Fish the drowning dark. A pixel-art cosmic-horror fishing game.
> Inspired by DREDGE. Built for the web, made for the deep.

CETUS is the sea-monster constellation — the leviathan written into the stars.
This is a cozy fishing loop with a dread engine underneath: the best catches
live in the dark, and the dark does not want you out in it.

---

## The pillars (what makes it CETUS, not slop)

1. **Procedural creatures, zero stock assets.** Every fish is generated from a
   seed by `lib/fish`. Hundreds of distinct, deterministic creatures from pure
   math. No PNGs, no sprite sheets, no AI-image API. The generator IS the art
   direction. This is the anti-slop core.
2. **The grid hold is the soul.** A spatial Tetris inventory: shaped catches,
   rotation, spoilage, hull damage that corrupts cells. Every catch is a
   "is this worth the square footage?" decision. (DREDGE's best idea.)
3. **Night is the lure, not just the punishment.** Panic rises in the dark;
   the rarest fish only bite there. Your light is the only thing holding the
   deep back. Upgrade it or drown.
4. **Restraint horror.** Silhouettes in the fog, things that vanish on a second
   look, phantom rocks. Atmosphere over jump-scares. The score does the work.

## Hard rules

- **Hash, don't randomize at render time.** No `Math.random()` in any render or
  generation path. Everything seeds through `lib/rng`. Same seed → same result.
- **Procedural assets only.** Canvas2D for creatures + world; WebAudio for all
  sound. No binary asset files commit to the repo.
- **Locked brand surface.** The palette in `app/globals.css` is fixed: abyss /
  deep / tide / bone / ash / lantern / ember / lumen / bruise / rot. Vary value,
  not hue. One warm beam (lantern). One eldritch tell (lumen). Don't add colors.
- **Terse poetic voice.** Bestiary lines, region flavor, death cards — written,
  never generic. Cyber-military-poet cadence. No marketing copy, no emoji in UI.
- **Mobile-first, touch-native.** Everything works with a thumb. `touch-action:
  none`, no hover-only affordances, big tap targets.
- **No backend.** Fully client-side, save to localStorage. Zero env vars. This
  must deploy to Vercel with no configuration.

## Stack

Next.js 16 (App Router, Turbopack) · React 19 · TypeScript strict · Tailwind v4
· Zustand (persist → localStorage) · Canvas2D · WebAudio · Playwright. pnpm.

## Architecture / file ownership

```
lib/
  types.ts        ← SINGLE SOURCE OF TRUTH for all shared types. Extend here.
  rng.ts          ← deterministic RNG (hashStr, mulberry32, Rng class)
  fish/           ← procedural creature generator → pixel-art canvas
  audio/          ← WebAudio synthesis (sfx + ambience), toggleable singleton
  world/          ← region defs, procedural species rosters, map/geography
  econ/           ← spoilage, upgrade tables, grid/polyomino + rotation, pricing
  store/          ← Zustand game store (the integration heart)
components/
  game/           ← Canvas world renderer (ocean, fog, day/night, panic, boat)
  ui/             ← React overlays: title, HUD, fishing wheel, hold, port, bestiary
app/
  page.tsx        ← mounts the game (client)
  layout.tsx      ← fonts, metadata, viewport
tests/            ← Playwright E2E
```

## Determinism & save

- World geography, ports, species rosters all derive from a single run seed.
- Game state persists to `localStorage` under `cetus.save.v1` via Zustand
  `persist`. Bumping the schema → bump the key.
- For tests, the store is exposed on `window.__CETUS__` (dev/test only) so
  Playwright can drive and assert game state without scraping canvas pixels.

## The core loop

sail the dark → strike the timing-wheel → pack the catch in the grid hold →
race spoilage + rising panic back to port → sell by price-per-slot →
upgrade light / engine / hold / rod / hull → deeper, darker waters.

## Voice samples (match this)

- Region: *"The Stillness. No wind has touched this water in a long time."*
- Bestiary: *"Lantern-Eel. It learned the light was bait before you did."*
- Lost run: *"The hold went dark. The deep kept what it was owed."*
