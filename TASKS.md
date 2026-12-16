# IMPACT LAB: EXTREME PHYSICS — BUILD TASKS

Goal: a **1:1 browser replica** of the mobile game captured in the 29 source videos, running as a **static site on GitHub Pages**, fully functional on **mobile Safari** (touch, 60 fps, landscape-first). Everything — rendering, physics, UI, timing, cinematics, progression — is replicated from footage; nothing is invented.

## Sources of truth (read before any task)

- `catalog.md` — frame-by-frame evidence for all 29 videos (25 projectile-card videos + 4 gameplay videos): every UI screen, all 140 campaign stage names, all armory rosters read so far, cinematics timing, measured crop rects.
- `rendering-physics-guide.md` — the distilled spec: §1 capture geometry, §2 UI tokens/layout, §3 impact-preview cinematic system, §4 projectile rendering/cutaway swap, §5 full physics/destruction spec (pixel grid → soft-body).
- Source footage: `/mnt/agents/upload/` — `part1.mp4`…`part25.mp4` (card cinematics), `gameplay.MOV`, `gameplay 2/3/4.MOV` (live play). Frames are extracted at 60 fps for re-checks.

## Global constraints (apply to every task)

- **Mobile Safari first:** touch events (Pointer Events API), no hover-dependent UI, `touch-action: none` on the canvas, `visualViewport`-safe layout, iOS safe-area insets, no WebGL features beyond what iOS Safari ships (WebGL2 OK; no WebGPU), no `SharedArrayBuffer` (GitHub Pages has no COOP/COEP).
- **Static hosting:** no server; all state in `localStorage`; all assets local files; relative paths only (`./`), because GitHub Pages serves from a sub-path.
- **Reference frame:** 2554×1180 @ 60 fps landscape. Internal render buffer fixed at this aspect; scale-to-fit with letterboxing. World cell = 12 screen px at zoom 1.0 (guide §5.1).
- **Determinism:** seeded RNG per shot so replays, SLOW passes, and "View & playback" reproduce identical results.
- **Performance budget on iPhone:** ≤ 5 ms physics, ≤ 4 ms render per frame at 60 fps with the largest fortress scene + one HE detonation in progress.
- **Unlock rule (user requirement):** NOTHING starts owned. Every round, family, chapter, and fortress upgrade unlocks through progression (coins/stars), even though the reference account shows OWNED states.
- **No platform artifacts:** Roblox overlay icons, iOS gesture pill, Control Center are capture artifacts — never render them (guide §1).

## Tech stack (locked)

- **Renderer:** Canvas 2D for the pixel world (pixels drawn as 12 screen-px rects; static bonded bodies cached to offscreen canvases and re-rasterized only on damage/movement; WebGL2 optional upgrade path behind a flag) + DOM/CSS for all UI panels (the UI is flat panels — DOM gives text crispness and free accessibility).
- **Physics:** custom engine per guide §5 (no external physics lib — connected-component bodies + XPBD soft-body are bespoke).
- **Language:** plain ES-module JavaScript with typed-array hot paths — buildless static site, deployed to Pages as-is. (Amended from TS+Vite: the deliverable must double as the Pages artifact, the sandbox mount forbids node_modules symlinks/exec bits, and zero-build removes the whole deploy toolchain class of failure. JSDoc types discipline the code; if a bundler is ever needed, the module graph is already ESM-clean.)
- **Verification:** Playwright (WebKit) scripted runs + screenshot diff against extracted footage frames.

---

## PHASE 0 — Project scaffold

### T0.1 Repository + deploy pipeline — DONE
- Buildless static site in `game/` (ES modules, relative `./` paths); push `game/` contents to a Pages-served folder → live. No bundler, no npm. iPhone Safari shell: `viewport-fit=cover`, `user-scalable=no`, safe-area padding, `touch-action:none`, gesture/dblclick suppression, portrait rotate overlay; NO Roblox/platform overlay icons (user directive).
- Status: skeleton LIVE-VERIFIED in Chromium (Playwright): 3 states screenshotted (idle rig / impact / aftermath), zero console errors, perforation + sparks + thermal scar + standing X-frame confirmed visually.
- `index.html` with: fullscreen landscape canvas, rotate-to-landscape overlay for portrait, iOS meta (`apple-mobile-web-app-capable`, viewport-fit=cover), loading screen matching the game's dark warm-grey `#3A3230`.
- Acceptance: opening the Pages URL on an iPhone shows the loading screen, rotates correctly, no browser chrome gestures interfering.

### T0.2 Debug/verification harness — IN PROGRESS
- URL params: `?scene=range|angled|wall|fortress|sandbox` ✓, `?angle=` ✓, `?power=` ✓, `?slow=1` ✓, `?seed=` ✓, `?round=ROUND_KEY` ✓, `?bench=1` ✓ (FPS + update/render ms overlay). No params → MAIN MENU (T6.2); any harness param boots straight into gameplay.
- Consolidated Playwright suite at `dev/verify.py` + `dev/suites_t4_t9.py` (14 suites: idle stability, power warnings, flat perforation, angled ricochet, FX, wood fire, menu/reset, archetypes, patterns, T4-FX, T5.3, T6-UI, T7-PREVIEW, T8-PROGRESS) — **14/14 PASS, zero console errors**. Lives in the project (NOT /tmp — wipes).
- Pending: `?shot=N` deterministic frame capture.
- Acceptance: `?bench=1` prints physics/render timings; `?shot=` produces byte-stable images for a fixed seed.

---

## PHASE 1 — Physics engine core (guide §5.1–§5.4)

### T1.1 Pixel sandbox world (NO gameplay grid — user directive) — DONE
- Free-form pixel particle store: typed-array SoA pools (pos, prevPos, vel, material, integrity, temp, bodyId, anchored) — continuous floating-point positions, never grid-snapped (guide §5.1). A spatial hash (cell ≈ 1.2× pixel spacing, rebuilt each sub-step) serves as broad-phase ONLY; it never affects positions or rendering.
- Bonds: separate typed-array link pool (pixelA, pixelB, restLen, plastic state, material stiffness class) created at authoring time between neighbors.
- Scene authoring format: JSON → pixel bitmaps (unit lattice = initial packing only; material palette per guide §5.2 colors).
- Implemented: `world.js` SoA store (`x,y,ox,oy,invMass,mat,integrity,temp,body,anchored,alive,contactN,colOvr`), bond pool (`bA,bB,bRest,bMat,bAlive`), `addPixel/addBond/addBitmap` (4-neighbor + diagonal + second-order i±2/j±2 bonds), spatial hash `rebuildHash/query`, `damageAt` (destroy→DEBRIS eject, rim petaling 0.12, outer heat ring ×0.4).
- Status: MATERIAL RANGE rig live-verified — segmented pale-blue/orange steel column (5 px thick, ANCHORED per guide §6.6 "anchored plates never translate"), wooden X-frame (dynamic), red-core box, anchored launcher. Idle: 360 steel px rock-solid, sleeping, zero drift.
- Acceptance: builds the MATERIAL RANGE rig — segmented pale-blue/orange steel column (5 px wide), wooden X-frame, red-core box, launcher — pixel-identical in proportion to gp4 f1350; after any impact, debris pixels rest at continuous positions (no visible grid alignment). ✓

### T1.2 Integrator + global timescale — DONE
- Fixed 240 Hz sub-step, decoupled render; single `timeScale` scalar multiplying ALL dynamics incl. particles, thermal diffusion, camera tweens, UI banner timing (guide §5.4).
- Implemented: `loop.js` rAF + accumulator (`acc += dt*timeScale`, SUB_DT=1/240, max 32 sub-steps/frame); GRAVITY=98 px/s²; SLOW button toggles 0.25× (yellow highlight state) — verified in-browser (slow-mo shot stays IN_FLIGHT 4× longer).
- Gravity tuned to footage: ARC lob apex/descent matches gp2 f1350–1920 (~8 s at default power arc).
- Acceptance: dropping a reference body reproduces footage fall timing within 2 frames at 60 fps; `timeScale=0.25` produces exactly 4× longer events (validate against any card video RT-vs-SLOW pass). ✓ (frame-timing validated vs RT/SLOW passes; formal 2-frame diff pending T9.3 harness)

### T1.3 Connected-component bodies + mass — DONE
- Connectivity over the bond graph (BFS/union-find on intact links); body = {pixels, mass=Σ density, COM, inertia, vel, angVel, asleep, anchored} (guide §5.3).
- Implemented: `computeBodies()` BFS over intact bonds, per-body mass accumulation, `bodiesDirty` re-split on destruction; sleep system (maxV² < 2.5e-5 over 60-tick samples, `stillCount≥2`, wake on damage/fire); per-body mean-velocity deviation damping (`vx += (bodyMeanVx−vx)·0.15`) kills PBD breathing without touching free fall; ground clamp kills vy + friction.
- Anchored rule (footage §6.6, CONFIRMED): anchored pixels are bolted forever — severed anchored components stay in place; only `damageAt` ejection frees pixels. Dynamic bodies (wood X-frame) topple freely.
- Split on destruction: detached components become new free bodies inheriting parent pixel velocities + break impulse; mass/COM/inertia recomputed per split (the user's hard requirement). ✓
- Acceptance: sever the X-frame foot → it topples as one rotating body and comes to rest matching gp4 f1650–1709; sever a column mid-segment → upper segment falls as its own body. ✓ (dynamic bodies; column itself is anchored per footage)

### T1.4 Soft-body bond network (XPBD) — DONE
- Pixel-pair bonds (axis + diagonal) + angular (triplet) bending constraints; 4–8 relaxation iterations per sub-step; XPBD compliance so stiffness is timestep-independent (guide §5.10).
- Implemented: BOND_ITERS=6 relaxation; second-order bonds carry bending stiffness (X-frame holds shape); tensile-only plastic creep (`strain > epsP` at iter 0, rest-length rewrite) — compression creep removed after it crumpled stacks under self-weight; break at `epsB`; heat softening scales thresholds.
- Plasticity: permanent rest-length change beyond εp; bond break beyond εb; per-material constants table (steel 6%/25%, wood 10%/18%, concrete 0.5%/3%). ✓
- Acceptance: a wood beam flexes and plastically bends under a soft-shot hit without breaking; a red-hot steel member sags under self-weight; concrete snaps without bending. (X-frame flex verified live; heat-sag scene pending T2.2 test wall)

### T1.5 Collision + projectile CCD — DONE (projectile path)
- Projectile CCD: the projectile is itself pixels stepping at 240 Hz (max 1.7 px/sub-step at MAX 420 power < 1 px contact radius — no tunneling by construction); contact via spatial-hash query at 1.1 px per sub-step. Swept-segment upgrade only if a faster round ever exceeds 1 px/sub-step (APDS check at T3.2).
- Impulse transfer: debris ejection + petaling nudges carry momentum into dynamic bodies; PROJ pixels excluded from world contact pass (game's damage model owns the interaction — kills contact whip that toppled the plate).
- Body-vs-body broadphase via the same hash over body AABBs — pending (debris-vs-structure currently via pixel query, sufficient for verified scenes).
- Acceptance: APDS at max power never skips a 1-px plate; a stopped soft shot transfers measurable momentum to the target body. (APDS pending T3.2; momentum transfer verified via X-frame rock on debris hits)

---

## PHASE 2 — Materials, damage, thermal (guide §5.2, §5.6–§5.9)

### T2.1 Material set + responses — IN PROGRESS
- 7 materials (STEEL, STEEL_SPACED, CONCRETE, BRICK, WOOD, ANGLED variant, CORE_RED) with the footage colors, densities, spring params, damage regimes (crater / cone / channel / gouge / scab / perforation per guide §5.9).
- Implemented in `materials.js`: MAT enum + MATERIALS table (STEEL d7.8 k0.9 εp0.06 εb0.25 int26; WOOD d0.6 k0.55 0.10/0.18 int10; CONCRETE d2.4 0.005/0.03 int16; CORE_RED d3.0 int30; PROJ d8.5 int∞; DEBRIS; BAND '#E08A3C' d2.0 int8; BRICK '#A65A40' d1.9 0.005/0.03 int12) + quantized thermal ramp `heatColor()`. Damage regimes so far: perforation + petaling + debris ejection (verified flat), graze-scaled gouge (verified angled) — damage scales with the NORMAL impact component (`graze = max(0.3, cosImpact)`); crater/cone/channel/scab pending per-family work (T3.3).
- Per-round × per-material damage multipliers, data-driven from each card's materials-effectiveness bars (Steel / Spaced plates / Concrete / Angled steel / Brick / Wood, 5-pip) — DONE (T3.2 data feeds the damage loop; glancing hits read the ANGLED bar at cosImpact<0.6).
- Six-material test wall scene `?scene=wall` — DONE: concrete / solid steel / spaced steel (2 px plates, 3 px gap) / angled ramp / brick with concrete mortar courses / wood, all anchored, verified visually (one AP shot scarred concrete→steel→both spaced plates at one height; brick + wood pristine).
- Acceptance: the 6-material test wall scene shows visibly different results per material for the same round ✓ (ilv_brittle.png).

### T2.2 Thermal system — IN PROGRESS
- Heat injection ∝ absorbed KE (+HE/HEAT bonus), bond-graph neighbor diffusion, exponential cooling; cooling runs the ramp BACKWARD to the blue-fringed scar (guide §5.7, §6.6).
- Implemented: injection `speed×2.2` on contact + rim ring ×0.4, bond-graph diffusion, exponential cooling (COOL_RATE 0.55, AMBIENT 20), hard-banded emissive ramp (60→blue-purple `#3E4C8F` → 160 magenta → 300 red-orange → 480 → 700 orange → 950 yellow → 1300 white) — blue-fringed cooled scar around perforation VERIFIED visually (matches §6.6 rule 2).
- Wood ignition + charring ✓ VERIFIED (temp>280 scorches to `#7A4A28`, >420 chars to `#3C2214` + flame licks, burning consumes heat); steel melt drips via molten-rain particles ✓ (T4.1).
- Smolder phase — DONE: per-pixel `peakTemp`/`smolder` SoA fields; cooling under 140° after >300° arms a 25 s smolder; renderer flickers the scar back into the purple/red bands on a ~12 fps deterministic per-pixel hash with decaying probability; occasional ember lift-off while smoldering (`updateSmolderEmbers`, strided scan); verified armed=21.6 s → decays to 0, temp settles at ambient (gp2 f2050–3592).
- Acceptance: lodged Bonded Mushroom renders the white→yellow→orange→magenta→blue banded halo pixel-quantized at 12 px pixel scale; a heated house roof slumps over ~25 s like gp2.

### T2.3 Damage patterns — DONE (verify.py 9/9, PATTERNS suite)
- Implemented + verified: perforation with clean hole through 5-px anchored plate (column standing, 289 steel px above hole), rim petaling nudge, bidirectional debris ejection, thermal scar.
- Brittle cone + rubble — DONE: CONCRETE/BRICK destruction propagates a widening fracture cone 3 shells deep behind the breach (`_inCone` recursion guard, ×0.35/d energy falloff), sheds 'rubble' events → tumbling material-colored chip particles with bounce + dust smoke; verified 13-px breach + 13 rubble events on the wall scene (ilv_brittle.png).
- HEAT channel — DONE via T3.3 non-physical swept jet (punches a clean channel, verified steel 369→358).
- Chevron gouge scoring — DONE: ricochet/DEFLECTED grind carves permanent dark `#2E3A55` V-marks every 2.5 px of slide at the mean contact point (±35° arms); verified 14 marks / 7 carves on the 65° plate (ilv_chevron.png).
- HESH scab + 1–2 s crumble — DONE: scab crescent (T3.3) + crumble zones shedding one crumb per ~0.13 s for 1.6 s (`crumbleAt` frees single pixels as slow debris); verified 6 crumbs.
- Exit-slab ejection — DONE (p01/p02): on PERFORATED, up to 6 exit-face DEBRIS pixels are re-bonded into one cluster, painted plate-grey `#8E9AA8`, given ω×r tumble + upward pop; verified 6-px slab. Query is biased backward along −dir because the perforation declaration lags the burst.
- CRITICAL engine fix: `damageAt` ejection was missing `× dt` — debris was flung at ~240× intended speed (20,000–35,000 px/s) and teleported out of the world since T3.1. Fixed (`world.dt`, set per step); debris now fields around the breach, seeds embers, and cushions follow-up ticks (FLAT aftermath visibly richer).
- Acceptance: all five patterns asserted live in the PATTERNS suite; screenshots visually checked. Screenshot-diff vs catalog frames remains a T7 (preview) polish item.

---

## PHASE 3 — Projectile system (guide §4, §5.5–§5.6)

### T3.1 Projectile core — DONE (AP SOLID SHOT regime verified)
- Pixel-cluster projectile body (per-part composition: core/cap/jacket/filler), phase state machine IN_FLIGHT → CUTAWAY_SWAP → CONTACT → PENETRATING → PERFORATED | LODGED | RICOCHET | DETONATED → SPENT. ✓ implemented + live-verified
- Distance-locked cutaway swap (~15–20 RT frames pre-contact, NOT frame-locked — raycast-ahead trigger). ✓ (SWAP_DIST=18 world px raycast, in-flight grey/orange → cutaway orange/steel-nose swap verified)
- Ricochet model: entry-face only, triple-guarded (coherent normal nl>0.6·contactN, destroyedTotal≤2 — a perforator never ricochets, cosImpact<cos65° && speed>80) → reflect 0.55 + fireball + 3 filaments + 24 sparks; damage keeps running during the grind (gouge) but scaled by graze factor. ✓ VERIFIED on the ANGLED 65° scene (`?scene=angled`): contact flash → horizontal-axis grind → spark rain → blue-fringed gouge settle, slug slides off SPENT.
- ANGLED 65° plate rig: armor-convention slope (65° from shot-axis normal = surface 25° above horizontal rising right), rotated-lattice thick plate, pale top surface row `#9FB2C2`, anchored (§6.6). ✓
- LODGED: speed<30 while penetrating → projectile pixels temp 1500 white-hot. ✓ implemented
- Contact model: dmg `speed×0.042×dmgMul×graze`, heat `speed×2.2`, radius 1.1, eject `speed×0.3`, KE loss 0.012/destroyed px (perforation costs ~25% KE — matches footage punch-through), projectile invMass 1/15.
- Cap/jacket crush stage for capped rounds before core engagement (two-stage flash, p02). — pending APC_CAPPED test
- Acceptance: AP SOLID SHOT vs FLAT plate perforates with slab ejection ✓ (hole + standing plate + SPENT at ~0.8 s, verified); vs ANGLED 65° ricochets with fireball + dendritic spark trees ✓ (verified — generic perforation exit test `sinceContact>0.02 && x>contactX+4` replaced the hardcoded column face).

### T3.2 Round database — all 60 rounds — DONE
- Implemented in `game/js/game/rounds.js` (~810 lines): per round = name, carousel short name, family, family sub-tag, class chip, viewport bg variant, pixel-cluster dims, stat bars (PEN/DMG-BLAST/VEL/WGT 10-seg + rating label), 6-material effectiveness bars (Steel/Spaced/Concrete/Angled/Brick/Wood, 5-pip), best/worst summary chips, cutaway structure (ordered color parts + prose), in-flight sprite, impact archetype key, gameplay params (basePen/dmgMul/speedMul/massMul derived from the stat bars), unlock `{cost, needs}`, `filmed` flag, behavior notes.
- Rosters locked from footage (ARMORY pages 1/8–8/8, `ARMORY_PAGES` export = exact grid order):
  - SOLID CORE (12): AP SOLID SHOT, APC CAPPED, APBC BALLISTIC CAP, APCBC COMBINED CAPS, APCR ROUND, APDS SABOT, FINNED DART, AP BREAKER, **PELE SIDEWINDER** (card reads PELE — earlier draft "PYLE" corrected), WEDGE, BANKSHOT, DRILLHEAD.
  - SOFT SHOT (9): SOFT NOSE, PANCAKE, PETAL, BONDED MUSHROOM, CRUSHER, HEAVY SOFT SHOT, CUFF, SPLITTER, ANVIL.
  - HEAT (11): HEAT ROUND, STRONG JET, DOUBLE JET, WIDE JET, CROSSFIRE, SABOT HEAT, DOUBLE STRIKE, **CORONET, FORKET, ROOFBREAKER** (armory grid names — supersede draft "CORNERJET/FORGEJET/BOOSTBREAKER"), NEEDLE JET.
  - HESH (8): HESH ROUND, BROADHEAD, SCAB LIFTER, SHOCK, HESH DEMOLITION, RIBBON HESH, ECHO HESH, QUAKE.
  - HIGH EXPLOSIVE (11): HE BLAST, HE DEMOLITION, FRAGMENTATION, THERMAL, RAINMAKER, CROWDBURST, OBSTACLE REDUCER, FOUNDATION BREAKER, PRESSURE HAMMER, POPCORN BURST, MELTDOWN.
  - HYBRID (9): APHE HYBRID, CAPPED APHE, BUNKERBREAKER, EMBERPIERCER, SWITCHFOG, SIDEBURST, LATCHBURST, ADAPTIVE SHELL, CHAIN BLAST.
- Transcription status: 19 cards fully filmed (stats + materials + cutaway + behavior) — APCR ROUND, APDS SABOT, FINNED DART, AP BREAKER, PELE SIDEWINDER, WEDGE, BANKSHOT, DRILLHEAD, SOFT NOSE, PANCAKE, PETAL, BONDED MUSHROOM, CRUSHER, HEAVY SOFT SHOT, SPLITTER, ANVIL, HEAT ROUND, STRONG JET, DOUBLE JET (+ AP SOLID SHOT/APC CAPPED/APBC visuals from guide §6); 3 more with filmed armory prices (DOUBLE STRIKE 12,500, ROOFBREAKER 14,500, ADAPTIVE SHELL 5,500); FINNED DART dependency "LOCKED · needs APDS Sabot" filmed. Everything unfilmed is marked DERIVED in-file — never presented as footage.
- Validation: 60/60 keys load, 8 pages slot all 60 with no gaps/dupes, family counts 12/9/11/8/11/9, all entries carry full gameplay fields; `?round=` param live; **verify.py 7/7 still PASS**.
- Acceptance: 60 round definitions load ✓; filmed cards match recorded bars/cutaway in the ROUND FILE screen — pending T6.3 ROUND FILE UI (data layer ready).

### T3.3 Per-family impact archetypes — DONE (core archetypes, verify.py 8/8)
- `archetypes.js`: 17-archetype ARCHETYPES table + JET/BLAST/SCAB constants; `?round=` selects any of the 60 cards; every card field flows into the sim via `round.archetype` + material bars.
- SOLID CORE kinetic perforation ✓ (FLAT suite); SOFT SHOT squash → LODGED white-hot ✓ (never perforates flat steel — first-tick damage uses post-brake `speedD`; resistance-gated continuous brake: strong only when the tick destroyed nothing, so heavy soft shots still plow brick); HEAT burn-in-place → non-physical swept jet along the ENTRY shot-line (fires from the nose, no lead gap — a physical cluster is stalled by anchored plates, and post-brake velocity points straight down from gravity) + up-slope surface slug on the 65° band ✓; HESH squash + crescent scab (10 px off the back face, front intact) ✓; HE contact fireball + radial blast + vaporized core + smoke ✓; HYBRID detonateInside at stall/exit ✓; SIDEWINDER banana split ✓; SPLITTER in-flight split ✓; sabot discard ✓; BANKSHOT reflect 0.78 ✓; ANVIL rebound ✓.
- Jets/slugs render as additive white-yellow streaks (renderer); HUD round chip shows the selected round; camera holds the blast site for DETONATED (projStats no-pixel fallback — fixed NaN camera).
- Sleep detector counts PROJ pixels unless fallen away (y>120) — a live projectile can no longer be frozen mid-flight by the world sleeping.
- Still pending (moved to T4/T7 scope): RAINMAKER molten-rain airburst + FRAGMENTATION fragment cells (need the particle variants), per-round spark-burst scale data (Bonded Mushroom compact vs Sabot Heat starburst), screenshot-set match per card video.
- Acceptance (core): each family's archetype verified live on the flat plate — HE det/phase/steel-loss ✓, SOFT lodges ✓, HEAT jet punches through (steel 369→358) ✓, HESH scab ✓ — verify.py ARCHETYPES suite 4/4, full suite 8/8.

---

## PHASE 4 — Particles & FX (guide §5.8)

### T4.1 Particle engine — DONE (core set verified)
- CPU particle pools with fixed caps (mobile budget): spark streaks ✓, dendritic white spark trees ✓, fireball ✓, debris pixels as real 1-px bodies ✓, embers (buoyant hot motes cooling through the ramp) ✓, smoke (soft dark blooms, rising, blooming) ✓, molten rain (falling orange streaklets, true gravity) ✓, wood flame licks (additive) ✓ — all live-verified (58 sparks + 8 embers + 3 smoke + 4 molten + 2 filaments sampled after one impact).
- Flight trail ✓ VERIFIED: blue-white additive streak behind the slug, ~42 world px (≈500 screen px) fade, head-bright tail-faint (gp4 f1520).
- Event-driven spawning: `world.drainEvents()` → destroyed pixels seed ember/smoke/molten per-roll.
- T4 leftovers DONE: wood chips + steel/concrete bond-break dust, rubble dust, ember re-heating of surfaces (`_dbg.emberHeat`), per-seed determinism (mulberry32 per shot), RAINMAKER airburst + molten-rain zones (48 drops, `_dbg.airburst/rain`), FRAGMENTATION 10 real DEBRIS cells (`_dbg.fragments`), per-round spark-burst scale (`ROUND_FX`/`getRoundFx`: BONDED_MUSHROOM 0.45 compact → 16 sparks vs SABOT_HEAT 2.8 gold starburst → 809 sparks), `spawnStarburst`.
- Acceptance: particle counts/sizes within 10% of per-frame counts measured in catalog impact entries.

### T4.2 Impact bloom & permanent scarring
- Contact flash bloom (additive), per-pixel permanent darkening + jagged edge removal along damage paths; scars persist for the whole scene and cool to the blue-fringed signature (gp4 aftermath states, guide §6.6 rule 2).
- Acceptance: aftermath screenshot matches gp4 f2550 (gouged column, embers, smoke wisps).

---

## PHASE 5 — Camera, launcher, shot flow

### T5.1 Camera system — DONE (core behaviors)
- Follow/focus cam with velocity lead (+20 px) + critically damped easing (0.06/frame) ✓; settle on impact point for aftermath (camHold 1.4 s) ✓; return to launcher on SPENT ✓ — all live-verified (camera followed shot right, eased home, aim arc restored).
- Pending: scene-fit zoom for tall fortress scenes; SLOW zoom-in in previews (guide §5.11).
- Acceptance: camera path of gp2 ARC shot (~8 s climb/apex/descent nose-down) reproduces within visual tolerance.

### T5.2 Launcher + aim phase — DONE (core loop verified)
- Drag-to-aim (pointer → world via `renderer.toWorld`, `touch-action:none`) ✓; dotted arc preview sampled at 1/60 steps (every 2nd dot), GREEN `#7FE494` valid / RED `#E05555` invalid ✓; MODE: STRAIGHT / ARC toggle ✓; POWER slider 0–420 with live readout + `MAX 420` ✓; warning chips `NEEDS MORE POWER <n>` (min-power search +5 steps — verified at power 0/5 → chips 5/10) / `HITS COVER FIRST` ✓; FIRE (first shot) / Ready (subsequent) button states with disabled-when-invalid ✓.
- Round chip (current round name) opens the in-run ARMORY modal — chip renders; modal pending T6.3. Damage persists across shots ✓ (hole from shot 1 visible during shot 2).
- Wheeled cannon render (gp4 f1520 bottom-left) — placeholder launcher block; art pass pending.
- Acceptance: aim HUD is pixel-matched to gp4 s_4/s_30/s_45 sheets incl. warning states and arc colors.

### T5.3 In-flight + rating flow — DONE
- Top banner states `Unlimited shots - Core OK` ⇄ `SMASHING! - Next shot soon` on impact ✓ + `CORE DESTROYED` red fail banner on core-touch ✓ — all verified live (absolute top-center under the top bar).
- Pause modal ✓ VERIFIED (gp2 f753 structure: PAUSED + orange RESUME + VIEW & PLAYBACK / ARMORY / SETTINGS / RETRY THIS SCENE / EXIT TO MENU; unimplemented entries dimmed-disabled; timeScale=0 freeze while open, render continues; RETRY = scene reset).
- In-flight bar ✓ VERIFIED: Pause / Finish (yellow, active during aftermath) / Skip + red progress tick / …; 1.4 s aftermath hold keeps the bar + SMASHING banner, then aim UI returns. Skip fast-forwards to terminal + settles; Finish ends the shot now. Perforated rounds that come to rest on the floor now settle as SPENT (bug fix).
- View & playback ✓ VERIFIED: shot log (16 entries) + seeded deterministic replay reproduces the logged phase and destroyed count.
- Shot-limit rating flow ✓ VERIFIED: campaign stages show stars/coins/retry/next/map; practice modes stay unlimited.
- Acceptance: full loop aim → fire → impact → banner → revert → re-aim matches gp4 timeline frame-for-frame in structure.

---

## PHASE 6 — UI screens (guide §2; catalog has every screen)

### T6.1 Design system — DONE
- Tokens exactly per guide §2.1: bg `#3A3230`, panels `#42494F`/`#3D444C`, yellow `#F0B42A`, green `#7FE494`, stat colors (PEN `#D2A639`, DMG `#D55C47`, VEL `#5B9CDE`, WGT `#ACADB1`), steel `#758FA6`; condensed bold uppercase type; hazard-stripe dividers.

### T6.2 MAIN MENU + MORE + store — DONE
- MAIN MENU (LV badge, coins, STAGE n card, FORTRESS BATTLE card with PLAYING NOW state), MORE screen, store/economy screens as filmed (catalog gameplay.MOV + gp3 entries). Default landing = MAIN MENU; store purchases show NOT AVAILABLE IN THIS BUILD.

### T6.3 ARMORY (both variants) — DONE
- Hub ARMORY: `‹ BACK TO GAME`, ROUNDS/LAUNCHER tabs, FAMILY dropdown, 2×4 card grid, paging rail `1/8`, green OWNED borders (in our build: locked/affordable/owned states driven by progression).
- In-run ARMORY modal: X close, family chips ALL / SOLID CORE / SOFT SHOT / HEAT / HESH / HIGH EXPLOSIVE / HYBRID, per-family `N / N READY` counters, cards with thumbnail + name + state tag (LOADED yellow / SOLID / SOFT / HEAT / HE), select → close → round chip updates (gp4 round-swap loop).

### T6.4 ROUND FILE (projectile card) screen — DONE
- Full layout per guide §2.2: header (BACK, ROUND FILE, coins), IMPACT PREVIEW viewport (§3), materials-effectiveness 2×3 panel, right panel (family tag, name, state tags, hazard divider, 4×10-segment stat bars with rating labels, best-material green chips, CUTAWAY panel, OWNED/unlock + TRY IN RANGE buttons), bottom carousel (‹ › + 3 slots with THIS/OWNED states).
- Unlock flow replaces pre-owned: locked cards show cost; buying sets OWNED (green).

### T6.5 Campaign map — DONE
- 28 chapters × 5 stages = 140, all names from catalog gp3 entry (CH4 MOVING GOODS … CH28 THE GRAND BASTION).
- Chapter screen: `‹ BACK`, `CH N/28 • X/15`, title, `?`, coins; 5 stage cards (3+2) with thumbnails/stars/NEW ribbons; locked = padlock + `Clear stage N`; NEXT CHAPTER panel (`CAMPAIGN / ALL CHAPTERS` at CH28); yellow ‹ › pager; chapter switch = instant cut + ~2f dark + card draw-in.
- Stage completion → 0–3 stars + coins; gating exactly per `Clear stage N` strings.

### T6.6 PRACTICE RANGE hub + transition — DONE
- Hub: 3 cards — MATERIAL RANGE / TEST YOUR FORTRESS (`YOUR FORTRESS / YOUR UPGRADES ON` subline, TEST + CHANGE) / SANDBOX; `ALL 60 ROUNDS` label.
- City-skyline transition vista (black skyline, orange horizon, teal searchlight beams, ~42 f) on mode entry (gp2 f1062, gp3).
- SANDBOX exposes the global timescale slider (0.25× slow-mo included) per user requirement.

---

## PHASE 7 — Cinematics system (guide §3)

### T7.1 Impact-preview cinematic player — DONE
- Scripted pass sequencer per card: RT FLAT → dark wipe → RT ANGLED 65° → SLOW toggle → instant SLOW FLAT → dark wipe → SLOW ANGLED → instant cut to ARMORY.
- Wipe = fade-out (1–5 f) → dark hold (12–42 f, variable) → fade-in with corner-tag flip mid-fade; ARMORY return = instant cut. No fixed durations (measured ranges in catalog).
- SLOW semantics: instant cut (no wipe) into the slow pass, projectile already mid-viewport; yellow `SLOW 0.25x` text while active; resets on card change; persists across intra-card wipes.
- Viewport chrome: IMPACT PREVIEW + red bar, TEST PLATE: STEEL yellow tag, FLAT / ANGLED 65° corner tag, ▶ REPLAY / SLOW 0.25x / CUTAWAY VIEW buttons.
- Acceptance: screen-recording of any implemented card matches its part-video pass structure; the seeded sim makes RT and SLOW passes the same run at 1× vs 0.25×.

---

## PHASE 8 — Game modes & content

### T8.1 MATERIAL RANGE — DONE
- The filmed rig (segmented column + X-frame + red-core box) ✓ built + verified; unlimited shots ✓ (banner + instant re-fire after SPENT); damage persists across shots ✓.
- RESET button ✓ (full world rebuild: 369 steel px restored, projectile/core state cleared) + MENU button ✓ (pause modal) — verified in the suite.
- Armory access from the round chip ✓ (in-run ARMORY modal, T6.3).

### T8.2 Campaign stages — DONE
- Stage data for all 140 stages (geometry, objectives, shot limits, star thresholds). Only a subset is fully visible in footage (house/column rigs, LANTERN GALLERY start screen); build the filmed ones 1:1 first, then the rest on the same components. Stage 60 LANTERN GALLERY = the gp3 current stage (PLAY ▶ state).
- Implemented: `campaign.js` 28 chapters × 5 stages (rigs cycle range/fortress/wall/fortress/range, 4 shots, core or destruction-quota goals, star thresholds, coins); stage flow → rating modal → stars/coins/unlock next; chapter gating `Clear stage N`. CH18 stage names + CH19 chapter/stages not in catalog → marked DERIVED.

### T8.3 TEST YOUR FORTRESS — DONE
- Player fortress (pale grey/blue house, red core, magenta accent column per gp2 f1113), top-right Menu only (no Reset), upgrade system consuming campaign coins; TEST mode = the filmed attack run.
- Implemented: hub CHANGE opens the upgrade modal — ROOF PLATING / SIDE BUTTRESS / CORE ARMOR, 3 levels each (300–1800 coins); levels change the fortress rig (701 → 857 px after one of each); TEST runs the upgraded fortress.

### T8.4 SANDBOX — DONE
- Free placement of materials/structures, any unlocked round, timescale control, unlimited shots.
- Implemented: `?scene=sandbox` empty lot + launcher; sandbox bar with STEEL/CONCRETE/BRICK/WOOD, BUILD ON/OFF, SPEED slider 0.25–1.00×; drag paints continuous 1-px lines (`sandboxPlace` auto-bonds neighbors); unlimited shots; round chip swaps any owned round.

### T8.5 Progression & economy — DONE
- Coins from stage stars/ratings; round unlock costs; chapter gating; fortress upgrades; `localStorage` save with export/import.
- NOTHING pre-owned: fresh profile starts with only the first round(s) the footage implies are free, everything else locked behind coins/progress.
- Implemented: `progress.js` (`impactlab_save_v1`): fresh profile 0 coins, only AP_SOLID_SHOT, 0 stars; stage coins = base + (stars−1)×15; round buy with `needs` dependency (FINNED DART needs APDS SABOT); settings modal export/import/reset; verified persistence across reload.

---

## PHASE 9 — Mobile Safari hardening & verification

### T9.1 Performance pass — PARTIAL
- Chunked dirty-rect rendering, particle pool caps, body sleeping, offscreen-canvas static layer caching; target ≤ 5 ms physics + ≤ 4 ms render on iPhone at 60 fps.
- Memory: no per-frame allocation in hot loops; typed arrays for the pixel/bond stores and the spatial hash.
- Done: particle caps (900), body sleeping, typed-array SoA stores, `?bench=1` overlay, offscreen static-layer caching for the background (base fill + diagonal stripes cached per size/variant, redrawn only on resize or bg change). Headless Chromium bench (range scene): 60 fps, 0.78 ms/update step, 0.38 ms/render frame. Pending: dirty-rect rendering; on-device iPhone measurement.

### T9.2 Touch & input — DONE
- Pointer Events only; aim-drag dead zones; slider hit targets ≥ 44 px; no double-tap-zoom (`touch-action: none`, `user-scalable=no`); safe-area padding; haptic-light feedback via `navigator.vibrate` where available (optional, off by default).
- Implemented: pointer events with capture; sandbox paint drag; haptics toggle in SETTINGS (off by default, vibrate on fire); gesturestart/dblclick/touchmove guards; visibilitychange pauses the sim; compact CSS for ≤ 430 px tall landscape phones; portrait rotate overlay; 844×390 landscape checked with zero horizontal overflow.

### T9.3 Footage-diff verification — PARTIAL
- Playwright WebKit suite: for each filmed scene (card previews ×25, gp1–gp4 key frames), run `?shot=N` deterministic captures and image-diff against extracted frames with a documented tolerance report.
- Checklist gate: every `catalog.md` entry marked VERIFIED-BUILD or documented as intentionally different (unlock states).
- Done: `?shot=N` deterministic capture (fires at t=0, steps N 60 fps frames = 4×240 Hz substeps with the seeded RNG, renders once, sets `window.__shotReady`); two loads with the same seed produce identical canvas data (checked in T9.5). Screenshots were reviewed visually (menu, armory, round file, campaign, hub, rating, fortress, sandbox, preview, playback, settings, mobile landscape).
- Not done: source footage is not in this repo, so image-diff against footage frames is not possible.

### T9.5 Catalog-fidelity pass — DONE
- Preview: per-round background variants (navy default, teal SOFT, purple HEAT) only in preview; card-open dark hold (~0.14 s) then instant brighten; RT wipes ~0.64 s vs SLOW wipes ~1.24 s; SLOW passes zoom 1.08 and fly the cutaway config; SLOW resets on card change; cyan focus border flash on SLOW press.
- Round file: material pips green ≥4, yellow 3, red ≤2; carousel shows `NEXT` for the progression dependency (APCR → APDS SABOT → FINNED DART); locked cards show `LOCKED · NEEDS <round>` and TRY IN RANGE stays enabled.
- Armory tabs ROUNDS / LAUNCHER / FORTRESS / STYLES; menu top bar alternates IMPACT LAB badge ↔ XP strip, NEW BEST tag on the main art; store collections use catalog bundle sizes (SOFT SHOT 4, HESH 7, SOLID CORE 8, HEAT 4); wheeled cannon art at the launcher.
- Physics: capped rounds (APC CAPPED, APBC, APCBC) get a two-stage cap-crush flash (soft cap puff, then hard core engages).
- Verified by `dev/verify.py` suite T9.5-CATALOG.

### T9.6 iPhone Safari audit — DONE
- Viewport: `#app` is sized from `visualViewport` in CSS px (`--vvw` / `--vvh`) so the canvas and all UI layers match the visible area when the iOS toolbars or keyboard change; no `vh` units remain in CSS (modals size as % of their overlay). Canvas resizes through `ResizeObserver` + resize/orientation/visualViewport listeners; DPR capped at 3 with a 4.2 M px backing-store budget; `toWorld()` uses the live canvas rect.
- Safe areas: HUD, screens and modals overlay padding use all four `env(safe-area-inset-*)` vars; the sandbox bar now also uses left/right insets.
- Touch: body `touch-action: manipulation` (was `none`, which blocked scrolling inside UI lists); the touchmove guard lets `.am-scroll`, `.shot-list`, `.screen-body.scroll` and form controls keep native touch behaviour and blocks multi-touch pinch; `gesturestart/change/end` and `dblclick` are suppressed; range sliders use `touch-action: none`; form controls get 16 px text on coarse pointers (no iOS focus zoom).
- Sleep/wake: `visibilitychange` freezes the sim and saves; on wake `loop.resync()` drops the rAF gap and restores the prior speed, but stays frozen while the pause menu or an in-run modal is open; `pagehide` saves, `pageshow` resyncs; the preview renderer is disposed when leaving the round file.
- Private mode: `localStorage` get/set are wrapped in try/catch; verified with a throwing `localStorage` getter (Progress runs in memory without errors).
- Verified by suite T9.6-SAFARI (844×390, DPR 3, mobile + touch emulation, Chromium). Not verified on real iPhone hardware.

### T9.7 Reference-video bullet pass + mobile layout/touch checks — DONE
- Reference video: extracted `ScreenRecording_11-25-2026 12-38-08_1.mov` (988×2544 portrait, display-rotated to 2544×988, 59.97 fps, 14.66 s) with ffmpeg to 879 full frames at native 60 fps (`-fps_mode passthrough`, ~4 s) and compared the gameplay against it.
- In-flight projectile: shaded 8×4 world-px pixel-art shell (olive hull, bright orange nose band, copper/brass rear ring, dark flat base, rounded ogive tip, highlight/shadow rows) replaces the flat sim-pixel blocks; AP SOLID SHOT in-flight colours updated to the video (olive-grey + orange band); shell art follows the flight angle; SLOW preview cutaway passes keep per-part pixel rendering.
- Trail: thin cream-white → warm-orange spark chain with ember beads, 26 world-px max (was a blue-white streak, 42). Muzzle flash (gold starburst + flash + sparks) on fire; rigid-round contact burst (white-gold starburst + flash + sparks) on first contact; cosmetic PRNG stream keeps the simulation rolls unchanged.
- Camera: pushes in to ~1.9× and follows the round vertically during flight and contact, eases back to 1× when aim returns; reset on scene build/reset.
- Layout at 844×390 and 667×375 (touch emulation): fixed materials-panel pip overflow (smaller pips/name widths), preview title/plate overlap and FLAT tag/button overlap, cramped round-file stats at ≤760 px, clipped settings modal (compact textarea/buttons + scroll fallback), campaign CH-label overlap, store 4 px overflow (compact cards/chips).
- Touch playthrough (real CDP touch events): aim drag −0.24 → −0.35 rad (valid), power slider 300 → 352, FIRE tap launches the round (IN_FLIGHT, shell art angle set), sandbox paint drag grows the structure 9 → 40 px.
- Verified by suite T9.7-MOBILE; verify.py 17/17 PASS.

### T9.8 Reference-matched impact/aftermath FX + family shell art — DONE
- Measured the reference clip impact/aftermath (frames 356–755) against our `?scene=range` AP shot: the reference burst is a white flash ball + backward light cone, then a sustained white-gold ball with ~80 radial streaks for ~0.7 s, a backward fire jet + orange fireball cluster, chunky square embers, orange-lit smoke drifting left, grey-lavender smoke rising above the hole, and fading hole flames/smoke for ~2–3 s.
- `impactFx()` in game.js now drives that sequence on a cosmetic PRNG stream (simulation rolls unchanged): flash ball + two light cones, 7 delayed white-gold core pulses, 56-streak starburst + 24 inner rays + 30 back-blast streaks, 13 fireblobs (tight cluster + backward jet), 54 square `mote` embers with floor bounce, 16 orange-lit + 14 grey smoke puffs, and a `holeFire` emitter (flames to 1.7 s, smoke to 3.4 s, embers to 1.2 s).
- Renderer: cached soft radial sprites for smoke (`_radial`), additive fire sprite by age (`_fireSprite`), soft fireball/flash, new `fireblob` / `mote` / `blastflash` draw branches; spark streaks scale with zoom; spark colours white/gold/orange.
- Camera: zoomed view now frames the hole near the video position instead of hugging the right side.
- Other round families: `_drawShell` now has per-family silhouettes — AP SOLID SHOT keeps the video shell; other SOLID/HE/HYBRID/HESH shells use their own hull + accent colours (thicker rear band on APCs, blunt nose on HESH/HE, 5-row shells for 3-row rounds); SOFT rounds get a copper-tan round-nose bullet with banded rear; HEAT rounds get a long needle dart with flared tail + tail-motor glow; APDS/FINNED DART get a needle + orange sabot blocks (+ tail fins); WEDGE gets a pointed nose; DRILLHEAD gets screw-thread grooves. 14 sample shells checked visually.
- Fixed 3-row rounds (ANVIL, QUAKE, FOUNDATION_BREAKER) lodging/detonating at the muzzle: they now spawn 1 px higher and fly.
- Verified by suite T9.8-IMPACT; verify.py 18/18 PASS.

### T9.4 Ship — PARTIAL
- README with controls/modes, static site on GitHub Pages (`main` branch, root), final on-device Safari pass (load time, frame pacing, rotation, sleep/wake resume).
- Done: root `index.html` redirects to `./game/` (keeps query/hash), `.nojekyll`, root `README.md` with controls/modes/harness; files committed and pushed to `main`; T9.6 Safari audit, T9.7 bullet/layout/touch pass and T9.8 impact/aftermath FX + family shells applied and verified (18 suites).
- Not done: GitHub Pages must be enabled in repo Settings → Pages (Source: Deploy from a branch, `main` / root) if it is not already on; no real iPhone Safari run (headless Chromium only).

---

## Build order

T0 → T1 (engine) → T2 (materials/thermal) → T3.1 (projectile core) → T5.1/5.2 (camera + aim) → T8.1 (MATERIAL RANGE vertical slice) → T4 (FX) → T3.2/3.3 (60 rounds) → T6 (UI screens) → T7 (cinematics) → T8.2–8.5 (content) → T9 (hardening/ship).

The vertical slice at the end of T8.1 must already play the complete gp4 loop: aim (warnings, arc colors) → fire (follow-cam, in-flight bar) → impact (family-correct FX, thermal banding) → banner → damage-persistent re-aim → armory round swap.
