# Impact Lab: Extreme Physics — browser replica

A 1:1 browser replica of the mobile game **Impact Lab: Extreme Physics**, built as a
static, buildless ES-module site for iPhone Safari (landscape-first, touch controls,
60 fps target). No dependencies, no build step: open `game/index.html`.

## Play

- **GitHub Pages**: https://johnesecat.github.io/Impact-Lab-Reworked/ (root `index.html`
  redirects to `./game/`).
- **Local**: serve the repo root or `game/` with any static server and open `game/index.html`.
  A plain `file://` open does not work because ES modules need HTTP.

## Modes

- **Campaign** — 28 chapters × 5 stages; aim, fire, smash the core, earn stars and coins.
- **Practice Range** — all 60 rounds, fortress upgrades (roof / brace / core), free practice.
- **Sandbox** — build structures from steel, concrete, brick and wood, then fire any owned round.
- **Armory** — ROUNDS / LAUNCHER / FORTRESS / STYLES tabs, 8 pages of rounds, ROUND FILE with
  impact preview (FLAT / ANGLED, REPLAY, SLOW 0.25×, CUTAWAY VIEW) and TRY IN RANGE.
- **Store** — featured offers, collections, coin bundles.

Fresh profiles own only **AP SOLID SHOT**; every other round, star and fortress upgrade is
earned. Progress is saved in `localStorage` under `impactlab_save_v1` (export/import in SETTINGS).

## Controls

- Drag on the play field to aim; drag the POWER slider to set power.
- **FIRE** launches; **SKIP** ends the shot; **PAUSE** opens the menu.
- In the preview: **REPLAY**, **SLOW 0.25×**, **CUTAWAY VIEW**.
- Sandbox: pick a material, drag to paint, **BUILD ON/OFF**, speed slider 0.25–1.00×.

## Dev harness

- `?scene=range|wall|angled|fortress|sandbox`, `?round=KEY`, `?angle=`, `?power=`, `?seed=`, `?slow=1`
  boot straight into gameplay; no parameters boots the main menu.
- `?bench=1` shows an FPS / update / render timing overlay.
- `?shot=N` fires at t=0, steps N 60 fps frames deterministically, renders once and sets
  `window.__shotReady` (used for repeatable captures).
- `python3 dev/verify.py` runs the Playwright verification suites (16 suites).

## Layout

- `game/` — the static site (`index.html`, `css/main.css`, `js/...`).
- `dev/` — verification scripts (`verify.py`, `suites_t4_t9.py`) and debug helpers.
- `catalog.md`, `rendering-physics-guide.md` — source-of-truth notes used for the build.
- `TASKS.md`, `HANDOFF.md` — build ledger and engineering handoff.
