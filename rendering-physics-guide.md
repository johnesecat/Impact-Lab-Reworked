# IMPACT LAB — RENDERING, VISUALS & PHYSICS GUIDE

Purpose: single reference for HOW the game looks, renders, and behaves physically, synthesized from the frame-by-frame evidence in `catalog.md` (same folder). The catalog holds per-video, per-frame observations; this file distills the cross-video rules an implementer must follow to replicate the game 1:1 on mobile Safari / GitHub Pages.

Status legend: [CONFIRMED] = seen at frame level in multiple videos · [OBSERVED] = seen clearly at least once · [PENDING] = not yet fully evidenced.

---

## 1. CAPTURE / OUTPUT GEOMETRY [CONFIRMED]

- Source footage: iPhone capture, 2554×1180 landscape game frame (1180×2554 portrait container rotated), 60 fps HEVC.
- Roblox overlay icons (top-left) and iOS gesture pill / Control Center are platform artifacts — NOT game UI. Do not replicate.
- The game's own render is a flat-shaded, low-poly / voxel-debris 3D scene presented inside UI panels. Target pixel ratio of the play viewport: the IMPACT PREVIEW viewport occupies frame rect x 195→1250, y 175→765 (1055×590 px of 2554×1180), i.e. ~41.3% width, 50% height, top-left anchored.

## 2. UI SYSTEM [CONFIRMED]

### 2.1 Design tokens
- Page background: dark warm grey `#3A3230`.
- Panel fills: `#42494F` / `#3D444C` (cool dark blue-grey), thin darker borders, subtle diagonal-sheen texture on large panels.
- Accent yellow: `#F0B42A` (buttons, category labels, PEN stat, hazard stripes, SLOW-active text, TEST PLATE tag).
- Owned/success green: `#7FE494` (✓ OWNED tags, OWNED buttons, best-material chip borders, OWNED card bars in ARMORY).
- Stat colors: PENETRATION `#D2A639` (yellow), DAMAGE/BLAST `#D55C47` (red), VELOCITY `#5B9CDE` (blue), WEIGHT `#ACADB1` (grey). Unfilled segments near-black.
- Steel plate render color: `#758FA6` (pale blue-grey).
- Typography: condensed bold uppercase; card names in large italic condensed caps; labels small caps with letter-spacing.

### 2.2 ROUND FILE (projectile card) layout [CONFIRMED — frame grid measured on p03 f440]
- Header row: hamburger, chat/notification, mic, bag icons left; `‹ BACK` pill; centered `ROUND FILE`; coin count right (e.g. `5,606` + coin icon).
- LEFT column: IMPACT PREVIEW panel (see §3), materials-effectiveness panel below it (2 columns × 3 rows), card carousel at bottom.
- RIGHT panel (x ~1290→2380): yellow category line (`SOLID CORE · SOLID`); big italic name; tag boxes: yellow family tag (e.g. `SOLID`) + dark `✓ OWNED` green-text tag; yellow/black hazard-stripe divider; 4 stat bars, each 10 segments + right-aligned rating label; green-bordered best-material chip(s); `CUTAWAY` panel; bottom buttons: green `OWNED ✓` + grey `TRY IN RANGE`.
- Stat bar ratings seen: PENETRATION GOOD (7/10); DAMAGE/BLAST LOW (2/10); VELOCITY STANDARD (5/10) or SLOW (2/10); WEIGHT LIGHT (3/10).
- Materials-effectiveness panel: 6 materials in 2 columns × 3 rows — left column: Steel, Spaced plates, Concrete; right column: Angled steel, Brick, Wood. Each = material name + colored swatch + 5-segment bar. Segment fill color encodes rating: GREEN = best (4/5 seen), YELLOW = mid (3/5 seen). Only best material(s) get the green-bordered chip on the right panel.
- Carousel: `‹` / `›` grey chevron boxes + up to 3 named slots; owned cards show green name + `OWNED`, current card shows green name + `THIS`. Seen variants: `APCR ROUND | AP SOLID SHOT | APC CAPPED (THIS)` and `APCR ROUND | AP SOLID SHOT | APBC CAP (THIS)` — carousel shows unlock-lineage neighborhood, not strict adjacency [OBSERVED].

### 2.3 ARMORY [CONFIRMED]
- Header: `‹ BACK TO GAME` | `ARMORY` | coin count. Tabs `ROUNDS` / `LAUNCHER`; `FAMILY: ALL` dropdown; 2×4 card grid per page; left grey chevron + right yellow paging rail (`1/8` etc.).
- Page 1/8: AP SOLID SHOT, APC CAPPED, APBC BALLISTIC CAP, APCBC COMBINED CAPS / APCR ROUND, APDS SABOT, FINNED DART, AP BREAKER. Page 3/8: CRUSHER, HEAVY SOFT SHOT, CUFF, SPLITTER / ANVIL, HEAT ROUND, STRONG JET, DOUBLE JET.
- Owned cards: green border + green OWNED bar. USER REQUIREMENT: in our build NOTHING starts owned — everything unlocks through progression.

## 3. IMPACT PREVIEW VIEWPORT [CONFIRMED]
- Panel chrome: `IMPACT PREVIEW` + red vertical bar top-left; yellow `TEST PLATE: STEEL` tag top-right; bottom-left corner tag = plate orientation: `FLAT` (vertical plate, pale strip facing the shot) or `ANGLED 65°` (slope band rising to the right at 65°); bottom button row: yellow `▶ REPLAY`, dark `SLOW 0.25x`, dark `CUTAWAY VIEW`.
- Scene: dark navy/purple void with faint diagonal stripe texture; pale blue-grey steel plate; projectile enters from the left.
- SLOW button semantics: text YELLOW when slow-mo (0.25× global timescale) is active, WHITE in real time; brief cyan focus border on press ~1–2 frames before text flips.
- SLOW ON switch = INSTANT cut to the FLAT slow pass — NO dark wipe (9 confirmations, latest p02 f693). Projectile is already airborne mid-viewport at the cut.
- SLOW state persists across intra-card dark wipes (FLAT→ANGLED) but RESETS to off when the card changes (confirmed p02 f260, p03 ~f360).
- Pass sequence per card: RT FLAT → dark wipe → RT ANGLED → SLOW press → instant SLOW FLAT → dark wipe → SLOW ANGLED → instant cut to ARMORY (or next card).
- Dark wipe structure [CONFIRMED]: fade-out (1–5 frames) → dark hold (variable ~12–42 frames) → scene fade-in → corner tag flips mid-fade → scene lit → projectile enters later. ARMORY return = instant cut. Never assume fixed wipe durations.

## 4. PROJECTILE RENDERING [CONFIRMED]
- Projectile in flight = small orange/jacket-colored slug; camera follows it (projectile focus/follow).
- CUTAWAY SWAP: at a fixed distance before the plate (NOT frame-locked — ~15–20 real-time frames pre-contact across 4 measured cases at both 1× and 0.25×), the sprite swaps to the card's cutaway configuration (the internal structure shown in the CUTAWAY panel becomes the rendered projectile).
- Cutaway structures pinned so far: AP SOLID SHOT = bare grey-blue blunt-arrow core. APC CAPPED = orange jacket + blunt rounded orange cap nose + grey-blue blunt-arrow core. APBC BALLISTIC CAP = orange jacket + pale blue-grey pointed-ogive core + dark hollow sharp conical ballistic-cap tip ahead of the core.

## 5. PHYSICS / DESTRUCTION BEHAVIOR — FULL SPEC [CONFIRMED against all 29 videos]

Compiled after frame-review of all 25 card videos + 4 gameplay MOVs. Every rule below cites the catalog entries it was distilled from. Two coordinate domains exist and MUST be kept separate: (A) the **gameplay world** — a 2D side-view pixel-physics world rendered full-screen under the HUD; (B) the **IMPACT PREVIEW world** — the same pixel-physics simulation run inside the ROUND FILE viewport rect (1055×590 screen px, §1) against standardized test plates. Same solver, same materials, same particle systems; only the camera, scene bounds, and UI chrome differ.

### 5.1 The pixel sandbox (world atom) [CONFIRMED — user directive: NO gameplay grid]

- **The world is NOT grid-based.** It is a free-form 2D sandbox of individual **material pixels** — point particles with continuous floating-point positions and velocities. Pixels are never snapped to cells; they move, rotate with their body, and come to rest wherever physics puts them. (User directive 2026-12: "fully sandbox game made of pixels with soft body physics, no grids used (unless your unable to do it in a more advanced ways)".)
- **Pixel render size** measured on gameplay 4 f1350/f1520/f1680 at default gameplay zoom in the 2554×1180 frame: **1 world pixel ≈ 11–13 screen px** (thermal-band blocks at the lodged Bonded Mushroom measure 22–26 px in a 2× crop; the X-frame diagonal beam stair-steps at the same pitch). Design constant: **`PX = 12` screen px at reference zoom**, i.e. the 2554×1180 frame shows ~213×98 world pixels at zoom 1.0. Structures are *authored* on a unit lattice (1 unit = 1 pixel spacing) so they look like clean pixel art, but the lattice is only the initial packing — after the first frame every pixel's position is pure simulation state, free to move continuously.
- Measured world objects in pixels: segmented test column = **5 px wide** (61 screen px), built from pale-blue STEEL segments separated by single-row orange bands; red-core target box ≈ 9 px wide; wooden X-frame beams = 1–2 px thick, laid diagonally so they render stair-stepped; Bonded Mushroom in flight = **62×25 screen px ≈ 5×2 px** (rear disc 21 px tall, 4 px-thick fore-stem).
- Each pixel carries **per-pixel state** (the "every pixel has physics" requirement):
  ```
  pixel = {
    pos:       vec2 (continuous, world units)   // NOT integer cell coords
    prevPos:   vec2                             // XPBD / verlet integration
    vel:       vec2
    material:  enum (STEEL, STEEL_SPACED, CONCRETE, BRICK, WOOD, CORE_RED),
    integrity: float 0..1   // damage; 0 = destroyed → pixel becomes debris or is removed
    temp:      float °C     // drives the thermal color ramp (§5.7)
    bodyId:    int          // connected-component body membership (§5.3)
    links:     [linkIds]    // soft-body bonds to neighbor pixels (§5.10)
    anchored:  bool         // scene pin (ground / mounts)
  }
  ```
- **Neighbor lookups use a spatial hash** (uniform hash grid with cell size ≈ 1.2× pixel spacing, rebuilt for moved pixels each sub-step). This is an internal broad-phase only — it accelerates contact/bond queries and has no effect on positions, gameplay, or rendering.
- Structures are authored as pixel bitmaps (column segments, plate stacks, X-frame, house walls, fortress parts) — each set bit spawns one pixel at that lattice point bonded to its neighbors. Nothing is a "sprite with a health bar" — all damage is per-pixel.

### 5.2 Materials [CONFIRMED — names from the ROUND FILE effectiveness panel, colors from gameplay/card footage]

| Material | Render color | Behavior class | Notes |
|---|---|---|---|
| Steel | pale blue-grey `#758FA6` | ductile, hard | standard TEST PLATE: STEEL; gouges, petals, perforates |
| Spaced plates | pale blue-grey + dark gap rows | layered | penetrator defeats layers one at a time; gap = AIR |
| Concrete | light warm grey | brittle, granular | crumbles to small rubble pixels, cone craters |
| Angled steel | pale blue-grey at 65° | ductile + deflection | ricochet regime (§5.6) |
| Brick | red-brown | brittle, chunky | blocky debris, mortar seams break first |
| Wood | warm tan `#C89A6B`, visible grain rows | fibrous, soft | splinters, topples as connected frames, low spark |
| Core (red) | saturated red `#E03232` | objective pixels | "Core OK" until a projectile/debris pixel touches it |

- ROUND FILE materials-effectiveness panel rates every round against exactly these 6 (2 col × 3 rows: Steel / Spaced plates / Concrete / Angled steel / Brick / Wood), 5-segment bar, GREEN fill = strong, YELLOW = mid (§2.2). These ratings are gameplay-relevant damage multipliers per material per round and must be data-driven.

### 5.3 Bodies, connectivity, mass [CONFIRMED — user spec + footage]

- Pixels are partitioned into **bodies by bond-graph connectivity**: two pixels are connected while an unbroken soft link (§5.10) joins them (neighbor distance ≤ ~1.35× pixel spacing at creation). A body = one connected component of the bond graph — a rigid/soft cluster.
- **Mass = Σ(pixel material density)** over the body's pixels; center of mass and inertia tensor are recomputed from pixel positions whenever membership changes. Density per material (relative): STEEL 7.8, CONCRETE 2.4, BRICK 1.9, WOOD 0.6, CORE 3.0.
- **Splitting rule (hard requirement):** after every destruction step, re-run connectivity over the surviving bonds. Any component detached from its parent becomes a **new free body** with its own mass, center of mass, and linear/angular velocity inherited from the parent pixel velocities at the split plane + impulse from the break. This is exactly what the footage shows: the X-frame topples as one piece when its foot link is destroyed (gp4 f1650–1709), roof sections fall as slabs (gp2 f1920+), single pixels become debris.
- Sleeping: bodies at rest sleep (no integration) until touched by a moving body/debris pixel or losing a supporting bond — this is why damaged scenes sit static until the next shot, with damage persisting between shots (gp4 f1725, f2568).
- Static anchoring: pixels flagged `anchored` (ground, column bases, plate mounts) do not integrate but take damage normally; when an anchored body's pixels are fully severed from anchored pixels, the freed component converts to dynamic.

### 5.4 Integration, timestep, slow motion [CONFIRMED]

- Fixed-timestep solver, **240 Hz sub-step** (4 sub-steps per 60 fps frame) — required so a 420-power STRAIGHT shot crosses less than one pixel spacing per sub-step without tunneling.
- Gravity: ~9.8 m/s² world-scaled; estimated from gp2 ARC apex/descent (~8 s lob) and gp4 PYLE Sidewinder lob. Pixels use per-body gravity; tiny debris uses gravity × ~0.6 + drag so embers float (observed ember drift in gp4 f1650–1709, f2550–2579).
- **Global timescale:** one scalar `timeScale` multiplies ALL dynamics — bodies, debris, particles, thermal diffusion, camera tweens, banner timing. Card preview SLOW = **0.25×** [CONFIRMED by RT/SLOW frame-count ratios across all 25 cards]; the SLOW button text turns yellow while active (§3). This is the "change the speed of the game as a whole" control; expose it in SANDBOX.
- Continuous collision for the projectile: each sub-step, ray-march the projectile's swept path against nearby pixels (broad-phase spatial hash, then exact segment-vs-pixel-circle tests); never point-sample — fast rounds (APDS, FINNED DART) must not skip thin plates. Pixel-vs-pixel body contacts use the same broad-phase with speculative contacts.

### 5.5 Projectile model & penetration pipeline [CONFIRMED]

- A projectile is itself a small pixel-cluster body (1–6 pixels thick, 2–6 pixels long — measured 62×25 screen px for Bonded Mushroom) with: mass, velocity, spin, per-part composition (core / cap / jacket / filler), and a `phase` state machine.
- **Phase machine:** `IN_FLIGHT` → `CUTAWAY_SWAP` → `CONTACT` → `PENETRATING` → (`PERFORATED` | `LODGED` | `RICOCHET` | `DETONATED`) → `SPENT`.
- **CUTAWAY_SWAP** [CONFIRMED, §4]: at a fixed world distance before the target surface (~15–20 RT frames of flight, NOT frame-locked), the rendered shape swaps to the card's CUTAWAY configuration. Implement as: ray-cast ahead along velocity each frame; when distance-to-first-solid < `swapDistance`, replace the pixel-cluster with the cutaway layout. This is the airborne near-object transition the user described.
- **CONTACT / PENETRATING** per sub-step:
  1. Compute contact normal from the local pixel surface (surface-normal estimate from the contacted pixels' bond directions).
  2. Apply the round's material multipliers (§5.2 ratings) → effective penetration power `P = basePen × materialMult × velocityFactor`.
  3. If `P > pixel resistance`: pixel integrity -= damage; on 0 → pixel converts to debris (ejected along impact cone) or is removed (vaporized by HE/HEAT).
  4. Projectile loses velocity/energy per destroyed pixel; if velocity < material-specific threshold → `LODGED` (Bonded Mushroom in column, gp4 f1650) or `SPENT`.
  5. If impact angle vs. plate normal > critical ricochet angle (material-dependent; ANGLED 65° plate exists precisely to force this) and round is not a ricochet-specialist (BANKSHOT, PYLE SIDEWINDER) → `RICOCHET`: reflect velocity with energy loss + fireball (§5.6).
- **Cap/jacket crush phase** [CONFIRMED p02]: capped rounds (APC, APBC, APCBC) spend their first contact sub-steps crushing the soft cap (cap pixels deform/flatten, small spark puffs) before the hard core engages — visible as a two-stage impact flash. Model as a sacrificial pixel layer on the projectile with its own integrity.
- **Perforation**: on exit, eject a **tumbling plate slab** (a cluster of displaced target pixels with the projectile's residual momentum, rotating) [CONFIRMED p01/p02 RT FLAT — grey slab tumbles out the back face].

### 5.6 Per-family impact archetypes [CONFIRMED — one archetype per family, names per armory rosters]

- **SOLID CORE (12 rounds): AP SOLID SHOT … DRILLHEAD** — kinetic perforation. Clean entry crater, spark cone at entry, slab ejection at exit, minimal fireball. Variants: APCR/APDS/FINNED DART = faster, narrower, deeper; AP BREAKER/DRILLHEAD = wider crater; BANKSHOT/PYLE SIDEWINDER = ricochet-capable (reduced critical angle, retains energy on bounce); WEDGE = plough effect pushing a pixel wedge ahead.
- **SOFT SHOT (9 rounds): SOFT NOSE … ANVIL** — deforming dump-energy rounds. On contact the nose pixels flatten (mushroom/pancake/petal per card), huge integrity damage over a shallow depth, projectile ends **LODGED glowing white-hot** with compact spark bloom [CONFIRMED gp4 f1650–1709: Bonded Mushroom lodged, thermal banding halo, X-frame toppled by transferred impulse].
- **HEAT (11 rounds): HEAT ROUND … NEEDLE JET** — shaped-charge jet. On contact: bright white-orange glow ball (~0.3 s), then a directed jet burns a deep narrow channel and produces a **massive golden spark starburst** (dozens of long radiating streaks, far larger than soft-shot blooms) with jagged glowing orange gouge edges [CONFIRMED gp4 f2258–2310: Sabot Heat]. Variants by jet count/shape: DOUBLE JET, WIDE JET, CROSSFIRE (X pattern), CORNERJET, NEEDLE JET (ultra-narrow deep), DOUBLE STRIKE (two-stage).
- **HESH (family tab confirmed, roster partial)** — squash-head: round pancakes on the surface, then shockwave spalls a **crescent scab** off the back face [CONFIRMED p01–p03 ANGLED: crescent scab + dendritic white spark trees]; scab pixels decay/crumble over ~1–2 s.
- **HIGH EXPLOSIVE (11 rounds): HE BLAST … MELTDOWN** — contact fuze fireball: white-yellow fireball sphere, radial spark starburst, dark smoke plume rising, pixel vaporization in blast radius + impulse ring [CONFIRMED gp2 f360–419 MELTDOWN; gp4 f590–620 PYLE Sidewinder ARC column-top explosion = HE filler]. Variants: RAINMAKER (airburst over target, molten rain [CONFIRMED gp2 f1920+]), FRAGMENTATION (adds high-velocity fragment pixels), THERMAL (max heat injection), PRESSURE HAMMER / FOUNDATION BREAKER / OBSTACLE REDUCER / CROWDBURST / POPCORN BURST / HE DEMOLITION / HE BLAST.
- **HYBRID (family tab confirmed)** — combined behaviors (e.g. penetrator + HE filler).

### 5.7 Thermal system [CONFIRMED — banding measured at gp4 f1680, gp2 f2050–3592]

- Impacts inject heat into pixels: `ΔT ∝ kinetic energy absorbed` (plus HE/HEAT bonus). Heat diffuses along the bond graph to bonded neighbors each tick (steel fastest, wood slowest).
- **Emissive color ramp (pixel-quantized bands, hard edges between bands — NO smooth gradient):**
  `base color → blue-purple (warm) → magenta/purple → red-orange → orange → yellow → white-hot`. Measured on the lodged Bonded Mushroom: white core (~70 px) → yellow → orange → magenta blocks → blue blocks at the fringe [CONFIRMED gp4 f1680]. Same ramp on gp2 house smolder (f2050–3592).
- Cells above ignition temp on WOOD spawn small flame sprites + darken to charred; above melt temp on STEEL spawn dripping **molten rain** particles (falling orange streaklets) [CONFIRMED gp2 aftermath].
- Cooling: exponential decay to ambient; smolder phase = low purple/red flicker bands that slowly shrink [CONFIRMED gp2 f2050–3592, ~25 s].
- Heat contributes damage: pixels lose integrity while above softening temp, so heated structures sag/collapse under their own weight (soft-body, §5.10).

### 5.8 Particles & transient FX [CONFIRMED — sizes measured at gp4 f1520/f1680]

- **Spark streaks:** thin 2–4 px wide, 10–40 px long bright yellow-white line segments with velocity-aligned orientation, gravity-curved, fade by shrink; emitted in cones at every hard contact. Flight trail of a fired round = continuous spark/ember stream behind the slug (blue-white streak ~500 px, fading) [CONFIRMED gp4 f1520].
- **Dendritic white spark trees:** branching white spark filaments crawling over plate surfaces after HESH/ricochet events [CONFIRMED p01–p03 ANGLED]; implement as short-lived random-walk polylines anchored to surface pixels.
- **Ember chunks:** rounded 25–30 px glowing debris blobs (bright orange core, darker rim), ballistic with floaty drag [CONFIRMED gp4 f1680, ~20 visible per soft-shot impact].
- **Fireball:** additive-blended white→yellow→orange sphere, expands ~0.3 s, then yields to smoke.
- **Smoke:** soft dark grey radial blooms rising and dissipating [CONFIRMED gp4 f600, f2550+]; big HE shots produce a persistent column-top plume.
- **Scars/gouges:** permanent per-pixel darkening + jagged edge pixel removal along penetration paths [CONFIRMED gp4 f90 sheet: chevron-scored orange band; f2550 gouged column].
- All particles respect `timeScale` and are pure FX (no collision), except ember chunks which are real 1-pixel debris bodies that can heat what they land on.

### 5.9 Damage patterns by regime [CONFIRMED]

- **Crater (ductile):** hemispherical pixel removal around entry, rim pixels pushed outward (petaling on thin plates).
- **Channel (HEAT/penetrator):** narrow 1–3 pixel-wide tunnel along the shot line; walls get thermal banding.
- **Cone (brittle):** concrete/brick lose pixels in a widening cone behind the entry face (spall cone), producing rubble.
- **Gouge/chevron scoring:** grazing/angled contacts carve jagged diagonal scores (observed as black chevron stripes in the column's orange band, gp4 f1520).
- **Scab (HESH):** back-face crescent chunk detached without front penetration; crescent crumbles to debris over 1–2 s.
- **Perforation hole:** clean through-hole + exit slab (§5.5).

### 5.10 Soft-body system (advanced) [CONFIRMED as behavior — wood flex, heat sag, structure sway]

The footage shows structures that flex before they break (X-frame rocking, house walls leaning, heated members sagging). Implement as a **mass-spring bond network between pixels** (no grid — bonds are created at authoring time between neighboring pixels and live in world space):

- Every pair of neighboring same-body pixels carries a **bond (spring constraint)**: rest length = pixel spacing for axis neighbors, √2 for diagonals (diagonals get lower stiffness). Constraint solve: 4–8 relaxation iterations per sub-step (XPBD, compliant-constraint formulation so stiffness is timestep-independent).
- Per-material bond params: stiffness `k` and plasticity threshold `εp`:
  - STEEL: k high, εp 0.06 — beyond 6% stretch the bond takes **plastic deformation** (rest length permanently changes = bending); beyond εb 0.25 the bond **breaks** (pixels stay in body but can shear apart; if all bonds between two regions break → connectivity split, §5.3).
  - WOOD: k medium, εp 0.10, εb 0.18, splinters (breaks emit wood-chip debris).
  - CONCRETE/BRICK: k high, εp 0.005 (almost no flex), εb 0.03 — they snap, never bend.
- Heat softening: k and εb scale down as `temp` rises (steel bonds lose ~50% stiffness at red heat) → heated structures sag and collapse without any pixel being destroyed [CONFIRMED gp2 long smolder → progressive slump].
- Angular stiffness: second-order bonds (pixel A–B–C triplets, bending constraint on the angle at B) keep beams straight until plastic yield; this produces realistic bend-then-crumple instead of jelly.
- The projectile applies impulse through the contact pixels into the bond network, so a non-penetrating hit still rocks/topples the structure (Bonded Mushroom toppled the X-frame via impulse transfer, gp4 f1650–1709).

### 5.11 Camera & presentation of physics [CONFIRMED]

- **Follow/focus cam:** once fired, the camera tracks the projectile (slight lead in the velocity direction), easing with critically-damped spring; on LODGED/DETONATED it eases to the impact point, holds through the aftermath, then returns to the launcher when the aim UI comes back (banner revert, gp4 f1725/f2568).
- Zoom: subtle zoom-in during SLOW preview passes; gameplay zoom fixed at the 12 px pixel scale unless the scene is taller than the viewport (fortress scenes zoom out to fit).
- Everything in §5.x runs identically inside the ROUND FILE IMPACT PREVIEW viewport; the preview is a scripted re-run: FLAT plate pass → wipe → ANGLED 65° pass → optional SLOW 0.25× replays of the same two passes (§3).

### 5.12 Constants locked from footage

| Constant | Value | Evidence |
|---|---|---|
| Frame | 2554×1180, 60 fps | all footage |
| World pixel | 12 screen px @ zoom 1.0 | gp4 f1350/f1680 measured |
| Test column | 5 px wide, pale-blue segments + orange band rows | gp4 f1350 |
| Bonded Mushroom slug | 62×25 px (disc 21 px + 4 px stem) | gp4 f1520 measured |
| Ember chunk | 25–30 px rounded, hot core + dark rim | gp4 f1680 measured |
| Spark streak | 2–4 px wide | gp4 f1680 measured |
| Slow-mo | 0.25× global | 25/25 card videos |
| Cutaway swap | distance-locked, ~15–20 RT frames pre-contact | 4 measured cases |
| Power slider | 0–420 (`MAX 420`), live numeric readout; warnings: `NEEDS MORE POWER <n>`, `HITS COVER FIRST` | gp2/gp3/gp4 |
| Preview arc | dotted; RED = invalid (warning chip), GREEN/TEAL = valid | gp4 resolved |
| Rating banners | `SMASHING! - Next shot soon` ⇄ `Unlimited shots - Core OK` | gp2/gp4 |
| Fire button | `FIRE` first shot after round select, `Ready` thereafter; damage persists | gp4 f1479/f1725/f1914 |

## 6. IMPACT PREVIEW CLOSE STUDY — part1 (AP SOLID SHOT) + part2 (APC CAPPED) [EYEWITNESSED at 60fps]

Frame-by-frame viewing of the viewport crop (1055×590) for two full cards. These are direct visual observations, ordered as the simulation plays them. They extend §§3–5 with micro-detail; where they refine an earlier rule, this section wins.

### 6.1 Scene dressing
- Background: near-black navy void with very faint diagonal stripe bands (low-contrast texture, not flat black). No ground, no horizon — plate floats in the void.
- FLAT plate: vertical column ≈61 screen px wide (5 px) at ~60% viewport width, pale blue-grey steel, spans the full viewport height, subtle brighter left face (the impact face).
- ANGLED 65° plate: wide diagonal band rising to the right; pale top surface with darker body beneath — the slope reads as a thick plate viewed edge-on, not a line.
- Preview camera is FIXED (no follow) — the projectile crosses the frame. (Gameplay follow-cam, §5.11, is separate.)

### 6.2 RT FLAT pass, AP SOLID SHOT (p1 f40–f179)
- Entry: small grey-blue blunt slug with an orange rear band crosses left→right with a needle-thin pale contrail. ~15–20 RT frames before contact the nose develops a small orange teardrop glow (pre-contact heat shimmer), THEN contact.
- CONTACT (f64): white spark star exactly at the nose/plate point — a compact radial burst, 1–2 px arms.
- PENETRATION (f65–f99): a traveling banded thermal halo grows inside the plate around the tunnel — white/yellow core → orange/red → purple/magenta fringe, hard-edged pixel-block bands. Dendritic white spark filaments crawl on the entry face around the hole.
- EXIT (f100–f115): the grey slug emerges from the right face wrapped in white-hot pixels. Debris is BIDIRECTIONAL: white spark streaks blow backward out of the entry side while hot orange/yellow blocky debris + the ejected grey plug fly forward with the slug.
- AFTERMATH (f120–f179): debris field expands; jagged through-hole with banded halo; halo decays white→yellow→orange→magenta→purple→BLUE at the outer fringe, ending as a jagged blue-grey scar. The grey plug tumbles away, cooling orange→grey. The plate never translates — it is anchored; ALL impact energy goes into pixel removal, heat, and debris.

### 6.3 RT ANGLED 65° pass, AP SOLID SHOT (p1 f280–f499) — the ricochet micro-sequence
- Contact flash at the slope (f289–291), then the projectile GRINDS along the 65° face: projectile axis stays HORIZONTAL while it slides up-slope — it does not align to the slope.
- The grind carves a lengthening gouge channel with white-hot edges and banded thermal fringe (purple→red→orange). A continuous yellow-white spark stream pours from the contact point; hot chips skip upward off the face.
- Mid-grind (f340+) a FIREBALL blossoms around the nose (white core, yellow→orange shell) and rides the gouge uphill with the slug inside/ahead of it; dense dendritic white spark filaments spray up-left; hot pixel debris scatters down-slope.
- Departure (f372–f499): fireball detaches at the gouge top with the projectile, then dissipates; sparks RAIN DOWN ballistically and die over ~1 s. Settle state: grey slug (white-tipped) resting at the top of the gouge; gouge = dark channel edged with a BLUE pixel-dithered fringe along its lower edge (final cool band); red/orange embers float above, drifting slowly.

### 6.4 SLOW FLAT pass, AP SOLID SHOT (p1 f640–f659 observed)
- SLOW 0.25x button text is YELLOW for the whole pass. Projectile motion ≈1–2 px/frame at 60 fps capture (0.25× timescale confirmed yet again).
- **The SLOW pass renders the projectile in its CUTAWAY CONFIGURATION FOR THE ENTIRE FLIGHT** (not just near the plate): AP SOLID SHOT flies as an elongated bullet — pale grey pointed ogive nose, orange body, darker orange base band — with the needle trail behind. The RT pass uses the compact in-flight slug sprite; the SLOW pass shows the full detail version from launch.
- Slow contact (f647+): the same white spark star, but persistent — it burns continuously at the entry point as the nose creeps in, with dendritic filaments holding above/below the entry.

### 6.5 part2 (APC CAPPED) observations
- ANGLED 65° settle (f60–f119): a MUCH larger elongated crater/gouge than AP SOLID SHOT's — compact white blob (projectile + white-hot pixels) at the gouge top; dense dendritic white filaments radiating up-left; red/orange hot pixels scattered down-slope and inside the gouge; blue dithered fringe along the lower/left edge; orange embers floating above; white spark rain persists ~1 s and dies slowly; gouge darkens progressively into the cooled scar. APC CAPPED tears a bigger wound on the slope than AP SOLID SHOT (cap smash + core).
- Later ANGLED aftermath (f660–f679): blue band on the UPPER-RIGHT edge of the channel, dark channel below-left; a white dendritic spark burst sits at the ricochet departure point with long filaments trailing up-left; yellow/white spark dots drift down the channel.
- SLOW FLAT (f740–f759): APC CAPPED in full cutaway colors from launch — GREY-BLUE pointed ogive CAP nose + ORANGE cylindrical body + darker orange base band; needle trail; SLOW text yellow. Per-round cutaway silhouettes are visually distinct in flight during SLOW passes.

### 6.6 Cross-cutting rules locked by this study
1. Two spark species, always together on steel: (a) FREE SPARKS — individual white/yellow pixels and short streaks with ballistic arcs, bounce off the surface, rain down, live ~0.5–1 s; (b) DENDRITIC FILAMENTS — branching white spark trees crawling on the plate face around entry/exit/gouge, shorter-lived, surface-anchored.
2. Cooling runs the band ramp BACKWARD: white→yellow→orange→red→magenta/purple→BLUE→dark scar. The settled scar's signature is a jagged dark hole/channel with a blue pixel-dithered fringe. Blue is the last visible band before ambient.
3. Ricochet regime = contact flash → horizontal-axis grind up-slope → nose fireball while grinding → departure with fireball → spark rain → settle with blue-fringed gouge. The gouge is carved progressively (a channel that lengthens frame by frame), not stamped.
4. Thermal bands follow the wound contour as concentric hard-edged outlines — the banding is a function of per-pixel temperature, so jagged wounds get jagged bands.
5. Embers (small red/orange dots, floaty low-gravity drift) outlive white sparks in every settle phase.
6. Perforation debris is bidirectional (back-blast sparks out the entry, forward plug + hot chunks out the exit).
7. Anchored plates never translate; only pixels are removed/heated/ejected.
8. SLOW preview passes show the cutaway configuration in flight for the entire pass; RT passes show the compact slug.
