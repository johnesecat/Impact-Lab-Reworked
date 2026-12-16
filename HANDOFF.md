# IMPACT LAB: EXTREME PHYSICS — Agent Handoff

Read this first. It is the complete map of the project: what exists, what does
what, how the pieces fit, what must never be regressed, and what to build next.
Pair it with `TASKS.md` (task ledger + build order), `catalog.md` (footage
ground truth), and `rendering-physics-guide.md` (physics conclusions).

---

## 1. What this project is

A 1:1 browser replica of a mobile physics game ("Impact Lab: Extreme Physics"),
reconstructed from 29 gameplay videos. It must:

- run as a **static site on GitHub Pages** (plain ES modules, no build step);
- be **fully functional on mobile Safari (iPhone)** — Pointer Events, no hover
  dependence, `gesturestart`/`dblclick`/`touchmove` prevented, 60 fps budget;
- **look identical to the footage** — pixel-quantized rendering, exact HUD,
  exact card data, filmed behaviors per round;
- be a **free-form pixel sandbox**: pixels are point particles with continuous
  positions; **NO gameplay grid**. Spatial hashing is broad-phase ONLY.
- gate everything behind progression: **nothing is pre-owned** — rounds unlock
  via campaign currency/dependencies exactly like the footage.

## 2. Standing user rules (in force, verbatim-derived)

1. Fully watch every video before claiming a detail; conclusions about physics
   go ONLY in `rendering-physics-guide.md`; catalog of cards/frames in
   `catalog.md`.
2. Look at generated images yourself — never trust code-extracted summaries.
   When extracting frames from video, extract only a couple per part, not all.
3. After **every major checkpoint**: deliver all files, the code, and the
   file/folder structure in the reply.
4. Mark tasks complete in `TASKS.md` as they finish — immediately, with detail.
5. Never write outside the project directory (`/mnt/agents/output/impact-lab/`).
   `/mnt/agents` is the only persistent storage; `/tmp` is wiped between turns.
6. Verification scripts live in `dev/`, not `/tmp`. Screenshots persist in
   `dev/shots/`.
7. Nothing simplified or placeholder: every mechanic must be the real,
   footage-faithful system.
8. Roblox-default UI chrome (chat icon, tilted cube, three dots) is NOT part
   of the game — never replicate it.

## 3. Ground-truth discipline

- `catalog.md` (~1235 lines) — every card, stat bar, price, cutaway, and
  impact frame transcribed from the videos. **This is the only source of
  "what is filmed."**
- Data fields are either **FILMED** (frame-referenced, e.g. `// FILMED (p22
  f1320)`) or **DERIVED** (explicitly marked). Never present DERIVED as filmed.
  Never invent a third state.
- 19 cards fully transcribed; 3 more price-only (DOUBLE STRIKE 12,500,
  ROOFBREAKER 14,500, ADAPTIVE SHELL 5,500). Roster is locked: 60 rounds,
  families 12/9/11/8/11/9 (SOLID/SOFT/HEAT/HESH/HE/HYBRID). Naming ground
  truths: PELE SIDEWINDER (not "PYLE"); CORONET/FORKET/ROOFBREAKER are the
  armory grid names; FINNED DART is "LOCKED · needs APDS Sabot" (12,000).
- When footage and code disagree, footage wins. When unsure, mark DERIVED and
  note the assumption.

## 4. Repository layout

```
/mnt/agents/output/impact-lab/
├── HANDOFF.md                    ← this file
├── TASKS.md                      task ledger: status + build order (T0→T9)
├── catalog.md                    footage ground truth (cards, frames, prices)
├── rendering-physics-guide.md    physics conclusions (guide § refs)
├── dev/
│   ├── verify.py                 9-suite Playwright verification (see §8)
│   ├── dbg_heat*.py              HEAT jet telemetry probes (kept for tuning)
│   └── shots/                    ilv_*.png screenshots (persistent, inspect!)
└── game/                         ← GitHub Pages root (static, no build)
    ├── index.html                canvas + HUD DOM
    ├── css/main.css              HUD styling (Roblox-like dark panels)
    ├── README.md                 run instructions + status
    └── js/
        ├── main.js               boot, HUD wiring, input, iOS guards
        ├── core/loop.js          fixed 240 Hz loop × global timeScale
        ├── core/prng.js          seeded PRNG (determinism)
        ├── physics/materials.js  MAT enum, MATERIALS table, heatColor ramp
        ├── physics/world.js      the pixel sandbox (see §5)
        ├── render/renderer.js    canvas renderer (see §6)
        └── game/
            ├── rounds.js         60-round database (see §7)
            ├── archetypes.js     17 impact archetypes + JET/BLAST/SCAB
            └── game.js           orchestrator: scenes, projectile, FX, camera
```

## 5. The engine: world.js (free-form pixel sandbox)

**Model.** Pixels = point particles, SoA arrays (`x,y,ox,oy` verlet; `invMass`,
`mat`, `integrity`, `temp`, `peakTemp`, `smolder`, `anchored`, `alive`,
`colOvr`, `body`). Bonds = soft-body springs (axis + diagonal + second-order)
with XPBD relaxation (6 iters), plastic creep on tension, strain breaking.
Contacts = pairwise with positional push + inelastic impulse (3 iters).
`computeBodies()` = connected components over intact bonds → bodies with
recalculated mass; anchored pixels are bolted forever (guide §6.6: "anchored
plates never translate") and are freed ONLY by `damageAt` ejection.

**Conventions — get these exactly right:**
- Physics runs at **240 Hz** (`SUB_DT = 1/240`); `game.update(dt)` is called
  per sub-step by `core/loop.js`. One global `timeScale` (0.25 = SLOW).
- **Velocities are px/s; verlet stores displacement** (`ox = x − v·dt`).
  `world.dt` is set at the top of every `step(dt)` — any velocity you inject
  into `ox/oy` MUST be multiplied by `world.dt`. (The eject-units bug — debris
  at 20,000+ px/s — came from missing this. Never regress it.)
- Gravity 98 px/s²; debris falls at ×0.6; CONTACT_DIST 0.95; PX = 12 screen px
  per world px at zoom 1; base canvas 2554×1180.
- Sleep system: after 2 checks (~0.5 s) with max velocity < threshold the
  world sleeps (skips integrate/bonds/contacts; thermal keeps running).
  **PROJ pixels count as motion** unless `y > 120` (fallen-away) — without
  that, the world froze a live projectile mid-flight.
- `damageAt(x,y,r,dmg,heat,dirX,dirY,eject)` — the core destruction call:
  integrity→DEBRIS conversion (unbond, un-anchor, eject, `'destroyed'` event),
  ductile rim petaling nudge at r×1.8, and — for CONCRETE/BRICK — **brittle
  cone** propagation (3 shells, widening, ×0.35/d, `_inCone` recursion guard)
  plus `'rubble'` events. `dirX===null` → radial (explosions).
- `heatAt` (heat-only burn), `vaporizeAt` (outright removal), `crumbleAt`
  (free ONE pixel as slow debris — HESH crumble), `scoreChevron` (permanent
  `#2E3A55` V-marks on metal) are the specialist variants.
- Thermal: bond-graph diffusion + exponential cooling (0.55/s → ambient 20)
  run even while sleeping. Quantized 7-band ramp in `materials.js`
  (`heatColor`). **Smolder**: `peakTemp>300` then cooling `<140` arms 25 s of
  purple/red flicker (renderer-side hash flicker); re-arm needs fresh heat.

## 6. Renderer (renderer.js)

Canvas 2D. World→screen via `cam` (x center, zoom) and `sx/sy`. Draws:
pixels (heatColor overrides base color; smolder flicker when cool), flight
trail (additive blue-white), particles (spark/fireball/filament/ember/smoke/
molten/flame/**chip**), HEAT slugs and **jets** (non-physical — white needle +
hot head), aim arc dots (green valid / red invalid). `PX`-quantized rects keep
the pixel-art look. `this.frame` drives the ~12 fps smolder flicker clock.

## 7. Round data (rounds.js + archetypes.js)

- `rounds.js` (~816 lines): 60 rounds via `R({...})`. Helpers: `S(pen,dmg,vel,
  wgt,labels)` stat bars, `M(steel,spaced,concrete,angled,brick,wood)` 5-pip
  material bars, `GP()` derives gameplay multipliers (dmgMul=dmg/5, speedMul,
  massMul, basePen). Exports `ROUNDS`, `ARMORY_PAGES` (exact 8-page grid),
  `FAMILIES`, `ROUND_COUNT`. Fields include `archetype`, `jetDelay` (HEAT),
  `unlock{cost,needs}`, `inFlight`, `cutaway`, `filmed`, `chips`.
- `archetypes.js`: behavior parameter table keyed by `round.archetype`:
  `dmgRadius/dmgScale/selfConsume/canRicochet/reflectMul/brakeOnContact/
  spreadOnContact/deflectRemnant/rebound/splitInFlight/sabotDiscard/
  splitOnPerforation/heatJet/scab/detonate/detonateInside`.
  Constants: `JET{speed:500, radius:1.7, maxTravel:60}`,
  `BLAST{radius:7, dmg:42, heat:900, eject:60, vaporR:2.5, hybrid*}`,
  `SCAB{maxThick:9, radius:2.2, dmg:30, heat:300, eject:25}` (30 one-shots a
  26-integrity STEEL pixel).
- **Material bars multiply damage**: per hit pixel, bar = the card's pip value
  /5 for that material (steel bar for STEEL/BAND/CORE_RED, ANGLED bar when
  cosImpact<0.6, etc.). The same round genuinely behaves differently per
  material — this is how the card's "best/worst vs" chips become physics.

## 8. game.js — the orchestrator

Scenes: `range` (segmented steel plate + X-frame + core box), `angled` (65°
rig), `wall` (six-material test wall: concrete/steel/spaced/angled/brick/
wood). URL harness (T0.2): `?scene= &round= &angle= &power= &seed= &slow=1`.

**Shot flow:** drag-to-aim (`setAimAngle`) → arc preview + warnings
(`NEEDS MORE POWER <n>`, `HITS COVER FIRST`) → `fire()` spawns the round's
pixel cluster (cols×rows from the card) → phase machine:
IN_FLIGHT → (CUTAWAY_SWAP at SWAP_DIST=18 raycast) → PENETRATING →
PERFORATED | LODGED | RICOCHET | DEFLECTED | DETONATED → SPENT.

**Per-sub-step in updateProjectile:** contact query → graze factor
(`max(0.3, cosImpact)`) → **pre-damage first-contact brake** (soft families
dump KE BEFORE the first damage tick; damage uses `speedD`) → damage loop
(per-hit material bar × `arch.dmgScale` × 0.042 × speed) → contact entry
dispatch (`onContactEntry`: detonate / petal spread / scab) → **resistance-
gated continuous brake** (strong braking only when the tick destroyed nothing
— soft splats on steel, heavy soft still plows brick) → HEAT burn → hybrid
detonateInside → self-consume → ricochet (entry-face only, triple-guarded) →
deflect-remnant / anvil rebound → perforation (+ exit slab) → lodged/spent.

**Archetype behaviors (all footage-locked):**
- HEAT: dart brakes to a stop and BURNS (`heatAt` 2600·dt at contact); after
  the card's `jetDelay` (STRONG_JET 0.33 s, HEAT_ROUND/DOUBLE_JET 0.72 s —
  filmed) it fires the jet **along the entry shot-line** (stored at contact —
  NOT the current velocity, which braking+gravity bends downward). The jet is
  **non-physical**: a swept damage head from the round's NOSE, samples every
  0.7 px with NO lead offset (a lead leaves the face under-sampled), 24×bar
  per sample, radius 1.7 (burn petals face pixels ~1.5 px off the line).
  On the 65° band (entryCos≤0.5) an up-slope surface SLUG crawls and gouges.
- HESH: squash + `scabBackFace` raymarch → crescent off the BACK face + 1.6 s
  crumble zone (`updateCrumblers`, one crumb per ~0.13 s).
- HE: radial blast + vaporized core + fireballs + smoke on first contact.
- HYBRID: detonates inside when stalled (<55 px/s) or at the exit face.
- SIDEWINDER splits past perforation; SPLITTER splits in flight; APDS discards
  sabot at the cutaway swap; BANKSHOT reflects ×0.78; ANVIL rebounds on flat.

**FX flow:** world events → `consumeEvents` → particles
(ember/smoke/molten/chips); `'rubble'` → `spawnChips` + dust; `'crumble'` →
dust. Wood fire (`updateWoodFire`, every 20 ticks): scorch 280°+, char 420°+,
flame licks, burning consumes heat. Smolder embers every 10 ticks.

**Camera (§5.11):** follow + velocity lead while live; `camHold` 1.4 s settle
on terminal states; ease 0.06. `projStats()` has a no-pixel fallback
(`blastX/blastY`) — a DETONATED shell has zero pixels; dividing by zero once
NaN'd the camera into an empty frame. Terminal phases are excluded from the
follow branch.

## 9. Verification workflow (dev/verify.py — 9 suites, all must pass)

```
cd /mnt/agents/output/impact-lab/game && (python3 -m http.server 8317 &)
cd /mnt/agents/output/impact-lab/dev && python3 verify.py
```

Suites: IDLE (sleep/stability) · WARNINGS (min-power chips) · FLAT (AP
perforation) · ANGLED (65° ricochet) · FX (trail/particles/slow-mo) ·
WOODFIRE · MENU/RESET · ARCHETYPES (HE/SOFT/HEAT/HESH) · PATTERNS (brittle
cone, chevrons, smolder, crumble, exit slab).

Rules:
- **Look at every new screenshot batch** (`dev/shots/ilv_*.png`) — assertions
  prove state, only eyes prove look.
- Headless Chromium runs the rAF loop at ~0.29× real time — for slow
  phenomena (smolder, crumble) **fast-forward synchronously**:
  `for(let k=0;k<240*4;k++) __game.update(1/240)` inside `page.evaluate`.
- `window.__game` / `__game._dbg` are the test surface — add `_dbg` flags for
  new behaviors instead of guessing from pixels.
- Page errors fail suites via the `errs` collector — check JS console errors
  first when a suite ERRORs.

## 10. Hard-won bug lessons (do NOT regress)

1. **Eject units**: `damageAt` ejection must be `v × world.dt` (fixed — was
   teleporting debris 20,000+ px/s out of the world since T3.1).
2. **Sleep froze live projectiles** — PROJ pixels count as motion unless
   fallen away (y>120).
3. **First-tick burst**: soft rounds took a full-speed damage tick before the
   brake — brake is now applied pre-damage and damage uses `speedD`.
4. **HEAT jet direction**: fire along the ENTRY direction stored at contact,
   not the braked/gravity-bent velocity.
5. **Physical jets stall** on anchored plates — jets are swept-damage streaks.
6. **Jet sampling**: no lead offset; spawn at the nose; radius 1.7 (burn
   petals the face off the burn line).
7. **Perforation lag**: exit-slab queries biased backward (−dir·4, r 5.5)
   because the declaration lags the burst ~0.02 s.
8. **NaN camera**: `projStats` must never divide by zero (DETONATED).
9. Chevron scoring happens at the mean contact point, not the slug center
   (the slug rides ~1 px above the surface).
10. `fire-btn` stays disabled when the arc is invalid — tests must set a valid
    aim (`&angle=` on the angled scene; `setAimAngle` for the wall).

## 11. Build order & what is next (TASKS.md is the ledger)

`T0 → T1 → T2 → T3.1 → T5.1/5.2 → T8.1 → T4 → T3.2/3.3 → T6 → T7 → T8.2–8.5 → T9`

Done: T0 harness · T1 engine core · T2.1 materials + wall · T2.2 thermal +
smolder · T2.3 damage patterns · T3.1 projectile core · T3.2 60-round DB ·
T3.3 archetypes · T4.1 particles core + T4 leftovers (RAINMAKER airburst +
molten rain, FRAGMENTATION cells, per-round spark-burst scale, chips/dust,
ember re-heating) · T5.1 camera · T5.2 launcher/aim · T5.3 in-flight bar +
aftermath hold + View & playback + rating flow · T6 UI screens (menu, more,
store, armory, round file, campaign map, hub) · T7 preview player · T8.1 range
scene + pause modal · T8.2 campaign stages · T8.3 fortress upgrades · T8.4
sandbox · T8.5 progression/economy · T9.1 bench overlay + background cache ·
T9.2 touch/input · T9.5 catalog-fidelity pass (preview bg variants + SLOW
zoom + card-open hold, pip tones, carousel NEXT, locked TRY IN RANGE, armory
tabs, menu XP strip/NEW BEST, store bundle sizes, cap-crush flash, `?shot=N`) ·
T9.6 iPhone Safari audit (visualViewport-sized #app + canvas, safe-area
sandbox/modal padding, touchmove guard allows UI scroll lists, gesture/pinch
suppression, sleep/wake pause + resync + pagehide save, private-mode
localStorage fallback, preview renderer dispose, DPR backing-store cap) ·
T9.7 reference-video bullet pass (ffmpeg-extracted 879 frames; shaded 8×4
pixel-art shell, orange spark-chain trail, muzzle flash, contact starburst,
~1.9× follow-cam zoom) + 844×390 / 667×375 layout fixes + real touch
playthrough (aim, power slider, fire, sandbox paint).
T9.8 reference-matched impact/aftermath FX (flash cone, 7 white-gold core
pulses, 56-streak starburst, fire jet + fireblob cluster, 54 square embers,
lit + grey soft smoke, lingering hole flames/smoke) and per-family shell art
(AP, SOLID/HE/HYBRID/HESH, SOFT round-nose, HEAT dart, sabot/finned, wedge,
drill); 3-row rounds (ANVIL/QUAKE/FOUNDATION_BREAKER) now clear the muzzle.
verify.py 18/18 PASS (dev/verify.py + dev/suites_t4_t9.py).

Key files added: `game/js/game/progress.js`, `campaign.js`, `preview.js`,
`game/js/ui/screens.js`; `game/js/main.js`, `index.html`, `css/main.css`
rewritten for the full UI. No-param boot = MAIN MENU; harness params boot
directly into gameplay. Terminal shots hold 1.4 s aftermath (in-flight bar +
SMASHING banner) before the aim UI returns.

Next, in order:
1. **T9.4 ship**: enable GitHub Pages (Settings → Pages → Deploy from a branch,
   `main` / root) if not already on; on-device iPhone Safari pass (load time,
   frame pacing, rotation, sleep/wake resume, safe-area insets on a notch phone).
2. **T9.3 footage-diff verification**: `?shot=N` is built and deterministic;
   image-diff against extracted footage frames needs the footage (not in repo).
3. **T9.1**: dirty-rect rendering; measure on a real iPhone (headless bench:
   60 fps, 0.78 ms/update step, 0.38 ms/render).

## 12. Working style expected here

- Real systems, no placeholders; filmed vs derived discipline; look at every
  screenshot; verify 9/9 before claiming done; update TASKS.md the moment a
  task completes; deliver the checkpoint (files + code + structure) after
  every major checkpoint; keep `README.md` status current.
- Perf budget: iPhone Safari 60 fps. Particle cap 900. Strided scans for
  world-wide effects. No per-frame allocations in hot loops (SoA + pools).
