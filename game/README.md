# Impact Lab: Extreme Physics — Browser Build

A free-form pixel-sandbox physics game (soft-body, per-pixel destruction) built
for **mobile Safari (iPhone)** and deployable to **GitHub Pages** as-is.

## Run

It is a fully static, buildless site (plain ES modules — no bundler, no npm):

```bash
cd game
python3 -m http.server 8000     # any static server works
# open http://localhost:8000 — landscape
```

## Deploy to GitHub Pages

1. Copy the contents of this `game/` folder into your repo (root or `/docs`).
2. Repo Settings → Pages → serve from that folder.
3. All paths are relative (`./`) — works under `user.github.io/repo/` subpaths.

iOS notes: `viewport-fit=cover`, `user-scalable=no`, safe-area-inset padding,
`touch-action: none`, gesture/dblclick zoom suppression, portrait rotate overlay,
no platform overlay icons (per project directive).

## Controls & modes

- **MAIN MENU** (default landing): PLAY CAMPAIGN, FORTRESS BATTLE (online — not
  in this build), PRACTICE RANGE hub, SANDBOX, ARMORY, STORE, MORE.
- **Aim**: drag on the scene to set the angle; POWER slider 0–420; MODE toggles
  STRAIGHT / ARC; FIRE (disabled when the arc is invalid, warning chip shows why).
- **In flight**: Pause / Finish (yellow) / Skip + red progress tick; 1.4 s
  aftermath hold, then the aim UI returns.
- **Round chip** (top-left) opens the in-run ARMORY modal; **MENU** opens the
  pause modal (Resume, View & playback, Armory, Settings, Retry, Exit).
- **PRACTICE RANGE hub**: MATERIAL RANGE (unlimited shots, RESET), TEST YOUR
  FORTRESS (CHANGE opens the coin upgrade modal; Menu only, no Reset), SANDBOX
  (STEEL/CONCRETE/BRICK/WOOD paint, BUILD ON/OFF, SPEED 0.25–1.00×).
- **ARMORY / ROUND FILE**: 60 rounds in 8 pages, family filter, unlock with
  coins (some need another round first); ROUND FILE has the impact-preview
  player (RT FLAT → ANGLED 65° → SLOW 0.25× instant cut, CUTAWAY VIEW, REPLAY).
- **CAMPAIGN**: 28 chapters × 5 stages; clear a stage to unlock the next;
  stars + coins; chapter unlocks after all 5 stages.
- **Progression**: `localStorage` key `impactlab_save_v1`; fresh profile has
  0 coins, only AP SOLID SHOT, 0 stars. Settings modal: export/import/reset.

## URL params (debug/verification harness)

No params → MAIN MENU. Any harness param boots straight into gameplay:
`?scene=range|angled|wall|fortress|sandbox` · `?round=ROUND_KEY`
`?angle=-0.12` (radians) · `?power=0..420` · `?slow=1` · `?seed=n`
`?bench=1` — FPS + update/render ms overlay

## Verify

```bash
cd game && python3 -m http.server 8317 &
python3 ../dev/verify.py        # 14 Playwright suites; screenshots to dev/shots
```

## Architecture (see ../rendering-physics-guide.md §5 for the full spec)

- `js/core/loop.js` — fixed 240 Hz sub-step loop; one global `timeScale`
  multiplies ALL dynamics (SLOW = 0.25×).
- `js/core/prng.js` — mulberry32 seeded PRNG (no bare Math.random in sim).
- `js/physics/world.js` — the free-form pixel sandbox: SoA typed-array pixel
  store (continuous positions, never grid-snapped), spatial-hash broad-phase
  (lookup only), XPBD bond network with per-material stiffness / plasticity /
  breaking, pixel contacts, thermal diffusion along bonds, destruction →
  free debris pixels, connected-component bodies with mass accumulation,
  sleeping, anchored-rig pixels (bolted forever, per footage §6.6).
- `js/physics/materials.js` — 8-material table + quantized thermal band ramp.
- `js/render/renderer.js` — Canvas 2D, 2554×1180 reference frame, 12 px world
  pixel at zoom 1.0, letterboxed, DPR-aware; thermal-ramp pixel coloring,
  flight trail, spark/filament/fireball/ember/smoke/molten/flame rendering,
  green/red aim arc.
- `js/game/game.js` — scenes (`range` rig: anchored segmented steel plate,
  wooden X-frame, red-core box, launcher; `angled` 65° plate), drag-to-aim
  with arc preview + NEEDS MORE POWER / HITS COVER FIRST chips, MODE STRAIGHT/
  ARC, projectile pixel-cluster with the IN_FLIGHT → CUTAWAY_SWAP →
  PENETRATING → PERFORATED | LODGED | RICOCHET → SPENT phase machine,
  graze-scaled damage, wood ignition, follow cam, banner flow.
- `js/game/rounds.js` — full 60-round database (T3.2): stat bars, 6-material
  effectiveness bars, cutaway parts, in-flight sprites, archetype keys,
  gameplay params, unlock costs/dependencies, ARMORY page order (8 pages),
  family metadata. 19 cards fully transcribed from footage; unfilmed fields
  are marked DERIVED in-file. Nothing ships pre-owned.
- `js/game/archetypes.js` — family archetypes, `BLAST` constants, `ROUND_FX`
  per-round spark-burst scale (`getRoundFx`).
- `js/game/progress.js` — `localStorage` save: coins, owned rounds, stars,
  fortress upgrades, export/import.
- `js/game/campaign.js` — 28 chapters × 5 stages (140), rigs/goals/stars/coins.
- `js/game/preview.js` — ROUND FILE impact-preview cinematic player.
- `js/ui/screens.js` — all UI screens + modals (menu, more, store, armory,
  round file, campaign, hub, in-run armory, playback, settings, rating,
  fortress upgrades, vista transition).
- `js/main.js` — boot, HUD sync, input, pause modal, sandbox bar, bench overlay.

## Status (see ../TASKS.md for the full build order)

DONE: engine core (T1.1–T1.5), projectile core incl. flat perforation +
angled ricochet + lodged (T3.1), particle set + flight trail (T4.1), aim
phase (T5.2), camera (T5.1), MATERIAL RANGE with RESET + MENU pause modal
(T8.1), wood ignition/charring, thermal scarring, debug harness params (T0.2),
60-round database + `?round=` selection (T3.2), per-family impact archetypes
(T3.3), damage patterns (T2.3), smolder phase (T2.2), six-material test wall
`?scene=wall` (T2.1), T4 leftovers (RAINMAKER airburst + molten rain,
FRAGMENTATION cells, per-round spark-burst scale, wood chips/dust, ember
re-heating), in-flight bar + aftermath hold + View & playback (T5.3), UI
screens (T6: menu, more, store, armory, round file, campaign map, hub),
impact-preview player (T7), campaign/fortress upgrades/sandbox/progression
(T8.2–8.5), `?bench=1` overlay, compact landscape CSS + visibility pause,
background layer cache, T9.5 catalog-fidelity pass (preview bg variants, SLOW
zoom, card-open hold, pip tones, carousel NEXT, locked TRY IN RANGE, armory
tabs, menu XP strip/NEW BEST, store bundle sizes, cap-crush flash, `?shot=N`),
T9.6 iPhone Safari audit (visualViewport-sized app + canvas, safe-area
padding, scroll-friendly touch guard, pinch/gesture suppression, sleep/wake
pause + resync, private-mode storage fallback), T9.7 reference-video bullet
pass (pixel-art shell, orange spark trail, muzzle flash, contact burst,
follow-cam zoom), 844×390 / 667×375 layout fixes, touch playthrough, T9.8
reference-matched impact/aftermath FX (flash cone, core pulses, starburst,
fire jet, embers, lit + grey smoke, lingering hole flames) and per-family
shell art (soft round-nose, HEAT dart, sabot/finned, wedge, drill) —
verify.py 18/18 PASS.

NEXT: enable GitHub Pages (main / root) + on-device iPhone Safari pass; T9.3
footage image-diff; T9.1 dirty-rect rendering.
