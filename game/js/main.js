// Boot — iPhone Safari / GitHub Pages entry point.
import { Renderer } from './render/renderer.js';
import { Loop } from './core/loop.js';
import { Game } from './game/game.js';
import { Progress } from './game/progress.js';
import { UI } from './ui/screens.js';

// Debug/verification harness (T0.2): ?scene=range|angled|wall|fortress|sandbox
// &angle=rad&power=0-420&slow=1&seed=n&round=ROUND_KEY — boots straight into
// gameplay. Without harness params the game lands on the MAIN MENU (catalog
// gameplay.MOV default landing).
const q = new URLSearchParams(location.search);
const harness = ['scene', 'round', 'angle', 'power', 'seed', 'slow', 'shot'].some((k) => q.has(k));
const opts = {};
if (q.has('scene')) opts.scene = q.get('scene');
if (q.has('round')) opts.round = q.get('round');
if (q.has('angle')) opts.angle = Number(q.get('angle'));
if (q.has('power')) opts.power = Number(q.get('power'));
if (q.has('seed')) opts.seed = Number(q.get('seed'));

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const progress = new Progress();
const game = new Game(renderer, opts);
const ui = new UI({ game, renderer, progress });

// --- iPhone Safari viewport sync (visualViewport-safe layout) ---
// iOS toolbars, the home indicator and the keyboard change the VISIBLE
// viewport, not the layout viewport (100vh overflows behind the toolbar).
// #app is sized from visualViewport in CSS px via --vvw / --vvh so the canvas
// and all UI layers always match what the player can see.
let vpRaf = 0;
function syncViewport() {
  const vv = window.visualViewport;
  const w = Math.round(vv ? vv.width : window.innerWidth);
  const h = Math.round(vv ? vv.height : window.innerHeight);
  document.documentElement.style.setProperty('--vvw', `${w}px`);
  document.documentElement.style.setProperty('--vvh', `${h}px`);
}
function onViewportChange() {
  syncViewport();
  if (vpRaf) return;
  vpRaf = requestAnimationFrame(() => { vpRaf = 0; renderer.resize(); });
}
syncViewport();
renderer.resize();
window.addEventListener('resize', onViewportChange);
window.addEventListener('orientationchange', () => { onViewportChange(); setTimeout(onViewportChange, 250); });
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', onViewportChange);
  window.visualViewport.addEventListener('scroll', onViewportChange);
}
// T9.1 bench: ?bench=1 overlays FPS + update/render ms (also read by verify)
const bench = { on: q.get('bench') === '1', u: 0, r: 0, frames: 0, steps: 0, el: null };
const loop = new Loop(
  (dt) => {
    if (!ui.gameRunning()) return;
    const t0 = bench.on ? performance.now() : 0;
    game.update(dt);
    if (bench.on) { bench.u += performance.now() - t0; bench.steps++; }
  },
  () => {
    const t0 = bench.on ? performance.now() : 0;
    renderer.render(game.world, game.particles, game);
    if (bench.on) { bench.r += performance.now() - t0; bench.frames++; }
  },
);
ui.attachLoop(loop);
if (bench.on) {
  bench.el = document.createElement('div');
  bench.el.id = 'bench';
  bench.el.style.cssText = 'position:fixed;left:50%;top:4px;transform:translateX(-50%);z-index:99;background:rgba(0,0,0,.72);color:#7FE494;font:700 11px monospace;padding:3px 8px;border-radius:4px;pointer-events:none;white-space:nowrap';
  bench.el.textContent = 'BENCH';
  document.body.appendChild(bench.el);
  setInterval(() => {
    const f = bench.frames || 1, s = Math.max(1, bench.steps);
    bench.el.textContent = `FPS ${Math.round(f / 0.5)} · U ${(bench.u / s).toFixed(2)}ms/step · R ${(bench.r / f).toFixed(2)}ms/frame`;
    bench.u = 0; bench.r = 0; bench.frames = 0; bench.steps = 0;
  }, 500);
}

// --- HUD wiring ---
const hud = document.getElementById('hud');
const fireBtn = document.getElementById('fire-btn');
const slowBtn = document.getElementById('slow-btn');
const modeBtn = document.getElementById('mode-btn');
const powerInput = document.getElementById('power');
const powerVal = document.getElementById('power-val');
const banner = document.getElementById('banner');
const warnChip = document.getElementById('warn-chip');
const roundChip = document.getElementById('round-chip');
const bottomBar = document.getElementById('bottom-bar');
const inflightBar = document.getElementById('inflight-bar');
const ifProgressFill = document.getElementById('if-progress-fill');
const ifFinish = document.getElementById('if-finish');
const sandboxBar = document.getElementById('sandbox-bar');
const sbBuild = document.getElementById('sb-build');
const sbTime = document.getElementById('sb-time');
const sbTimeVal = document.getElementById('sb-time-val');
const resetBtn = document.getElementById('reset-btn');

function syncHud() {
  const inGame = ui.inGameplay() && !ui.modalOpen();
  hud.classList.toggle('hidden', !inGame);
  if (!inGame) return;
  roundChip.textContent = game.round.name; // selected round (T3.2 ?round=)
  // banner text/kind straight from game state
  banner.textContent = game.banner.text;
  banner.classList.toggle('hidden', !game.banner.visible || !game.banner.text);
  banner.classList.toggle('bad', game.banner.kind === 'bad');
  // warning chip (red) mirrors arc validity while aiming
  const canAim = game.canFireOrWarn();
  warnChip.textContent = game.aim.warn || '';
  warnChip.classList.toggle('hidden', !game.aim.warn || !canAim || ui.currentMode === 'sandbox');
  // aim bar vs in-flight bar (T5.3)
  bottomBar.classList.toggle('hidden', !canAim);
  inflightBar.classList.toggle('hidden', !game.inFlightActive());
  sandboxBar.classList.toggle('hidden', ui.currentMode !== 'sandbox');
  resetBtn.classList.toggle('hidden', ui.currentMode === 'fortress'); // fortress: Menu only (gp2)
  // FIRE first shot after round select, Ready thereafter; disabled when invalid/in flight
  fireBtn.textContent = game.shotsFired === 0 ? 'FIRE' : 'Ready';
  fireBtn.disabled = !game.canFire();
  modeBtn.textContent = `MODE: ${game.aim.mode}`;
  slowBtn.classList.toggle('active', game.timeScale === 0.25);
  powerVal.textContent = String(game.power);
  if (Number(powerInput.value) !== game.power) powerInput.value = String(game.power);
  // in-flight progress tick (small red segment under Skip)
  const p = game.projectile;
  let prog = 0;
  if (p) {
    if (p._finished) prog = 1;
    else if (p.phase === 'IN_FLIGHT') {
      const s = game.projStats();
      prog = Math.max(0, Math.min(1, (s.x - game.muzzle.x) / 119));
    } else prog = 0.85;
  }
  ifProgressFill.style.width = `${Math.round(prog * 100)}%`;
  ifFinish.classList.toggle('active', !!(p && p._finished));
  if (ui.currentMode === 'sandbox') {
    sbBuild.textContent = `BUILD: ${ui.sandbox.build ? 'ON' : 'OFF'}`;
    sbBuild.classList.toggle('on', ui.sandbox.build);
    const tv = game.timeScale;
    sbTimeVal.textContent = `${tv.toFixed(2)}x`;
    if (Math.abs(Number(sbTime.value) - tv) > 0.001) sbTime.value = String(tv);
    for (const b of sandboxBar.querySelectorAll('.sb-mat')) {
      b.classList.toggle('active', Number(b.dataset.mat) === ui.sandbox.mat);
    }
  }
}

powerInput.addEventListener('input', () => game.setPower(Number(powerInput.value)));

function haptic(ms) {
  if (progress.data.settings && progress.data.settings.haptics && navigator.vibrate) {
    try { navigator.vibrate(ms); } catch (err) { /* ignore */ }
  }
}

fireBtn.addEventListener('click', () => {
  if (ui.inGameplay() && !ui.modalOpen()) {
    if (game.fire()) haptic(12);
  }
});

modeBtn.addEventListener('click', () => {
  game.toggleMode();
  modeBtn.textContent = `MODE: ${game.aim.mode}`;
});

slowBtn.addEventListener('click', () => {
  const on = !slowBtn.classList.contains('active');
  slowBtn.classList.toggle('active', on);
  game.setSlow(on);
  if (!ui.modalOpen()) loop.timeScale = game.timeScale;
});

// --- in-flight bar (T5.3): Pause / Finish (yellow) / Skip ---
document.getElementById('if-pause').addEventListener('click', () => setMenuOpen(true));
ifFinish.addEventListener('click', () => game.finishNow());
document.getElementById('if-skip').addEventListener('click', () => game.skipShot());

// --- sandbox bar (T8.4) ---
sbBuild.addEventListener('click', () => { ui.sandbox.build = !ui.sandbox.build; });
sandboxBar.querySelectorAll('.sb-mat').forEach((b) => {
  b.addEventListener('click', () => { ui.sandbox.mat = Number(b.dataset.mat); });
});
sbTime.addEventListener('input', () => {
  const v = Math.max(0.25, Math.min(1, Number(sbTime.value)));
  game.timeScale = v;
  if (!ui.modalOpen()) loop.timeScale = v;
  sbTimeVal.textContent = `${v.toFixed(2)}x`;
  slowBtn.classList.toggle('active', v === 0.25);
});

// round chip opens the in-run ARMORY modal (gp3 f3194, gp4 round-swap loop)
roundChip.addEventListener('click', () => { if (ui.inGameplay() && !ui.modalOpen()) ui.openArmoryModal(); });

// --- Reset + Menu (MATERIAL RANGE, gp3/gp4) ---
const menuBtn = document.getElementById('menu-btn');
const menuOverlay = document.getElementById('menu-overlay');
const menuResume = document.getElementById('menu-resume');
const menuClose = document.getElementById('menu-close');
const menuRetry = document.getElementById('menu-retry');

resetBtn.addEventListener('click', () => { if (ui.inGameplay()) game.resetScene(); });

function setMenuOpen(open) {
  if (open && !ui.inGameplay()) return;
  menuOverlay.classList.toggle('hidden', !open);
  if (open) {
    document.getElementById('menu-title').textContent = ui.sceneTitle();
    loop.timeScale = 0; // freeze sim, keep rendering
  } else {
    loop.timeScale = game.timeScale;
  }
}
menuBtn.addEventListener('click', () => setMenuOpen(true));
menuResume.addEventListener('click', () => setMenuOpen(false));
if (menuClose) menuClose.addEventListener('click', () => setMenuOpen(false));
menuRetry.addEventListener('click', () => {
  game.resetScene();
  setMenuOpen(false);
});
document.getElementById('menu-view').addEventListener('click', () => { setMenuOpen(false); ui.openPlayback(); });
document.getElementById('menu-armory').addEventListener('click', () => { setMenuOpen(false); ui.openArmoryModal(); });
document.getElementById('menu-settings').addEventListener('click', () => { setMenuOpen(false); ui.openSettings(); });
document.getElementById('menu-exit').addEventListener('click', () => {
  setMenuOpen(false);
  ui.exitPauseToMenu();
});

// --- canvas input: drag-to-aim OR sandbox build (Pointer Events; mouse + touch) ---
let aiming = false;
let painting = false;

canvas.addEventListener('pointerdown', (e) => {
  if (!ui.inGameplay() || ui.modalOpen()) return;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  if (ui.sandboxPaint()) {
    painting = true;
    lastPaint = null;
    paintAt(e, true);
    return;
  }
  if (!game.canFireOrWarn()) return; // do not re-aim mid-flight
  aiming = true;
  aimFromEvent(e);
});
canvas.addEventListener('pointermove', (e) => {
  if (painting) { paintAt(e); return; }
  if (aiming) aimFromEvent(e);
});
function endCanvasPointer() { aiming = false; painting = false; lastPaint = null; }
canvas.addEventListener('pointerup', endCanvasPointer);
canvas.addEventListener('pointercancel', endCanvasPointer);
canvas.addEventListener('lostpointercapture', endCanvasPointer);

function aimFromEvent(e) {
  const w = renderer.toWorld(e.clientX, e.clientY);
  const m = game.muzzle;
  game.setAimAngle(Math.atan2(w.y - m.y, w.x - m.x));
}

// Sandbox paint: drag stamps a continuous 1-px line (Bresenham between pointer
// samples) so fast strokes do not leave gaps.
let lastPaint = null;
function paintAt(e, first = false) {
  const w = renderer.toWorld(e.clientX, e.clientY);
  const x = Math.round(w.x), y = Math.round(w.y);
  const mat = ui.sandbox.mat;
  if (first || !lastPaint) {
    game.sandboxPlace(x, y, mat);
    lastPaint = { x, y };
    return;
  }
  const x0 = lastPaint.x, y0 = lastPaint.y;
  const dx = x - x0, dy = y - y0;
  const n = Math.max(Math.abs(dx), Math.abs(dy));
  if (n === 0) return;
  for (let i = 1; i <= n; i++) {
    game.sandboxPlace(Math.round(x0 + (dx * i) / n), Math.round(y0 + (dy * i) / n), mat);
  }
  lastPaint = { x, y };
}

// --- iOS Safari guards ---
// Pause the sim while the tab/app is hidden (sleep/wake resume, T9.4).
// On wake: drop the rAF gap (no sim jump) and restore the exact prior speed,
// but stay frozen while the pause modal or an in-run modal is open. Save on
// hide/pagehide because iOS can kill a backgrounded tab without warning.
let hiddenBySystem = false;
function resumeClock() {
  loop.resync();
  const paused = ui.modalOpen() || !menuOverlay.classList.contains('hidden');
  loop.timeScale = paused ? 0 : (ui.inGameplay() ? (game.timeScale || 1) : 1);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenBySystem = true;
    loop.timeScale = 0;
    progress.save();
  } else if (hiddenBySystem) {
    hiddenBySystem = false;
    resumeClock();
    onViewportChange();
  }
});
window.addEventListener('pagehide', () => { progress.save(); });
window.addEventListener('pageshow', (e) => {
  loop.resync();
  onViewportChange();
  if (e.persisted) { hiddenBySystem = false; resumeClock(); }
});
// Pinch-zoom suppression (iOS Safari fires gesture* for pinch; touch-action
// alone does not stop it on older versions).
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
  document.addEventListener(ev, (e) => e.preventDefault());
}
document.addEventListener('dblclick', (e) => e.preventDefault());
// Block page pan/bounce, but let scrollable UI lists, textareas and form
// controls (sliders, selects) keep their native touch behaviour.
document.addEventListener('touchmove', (e) => {
  if (e.touches && e.touches.length > 1) { e.preventDefault(); return; }
  const t = e.target;
  if (t && t.closest && t.closest('.am-scroll, .shot-list, .screen-body.scroll, input, select, textarea')) return;
  e.preventDefault();
}, { passive: false });
window.addEventListener('load', () => setTimeout(() => window.scrollTo(0, 1), 100));

// HUD sync on the render cadence
(function hudLoop() { syncHud(); requestAnimationFrame(hudLoop); })();

// --- landing ---
if (harness) {
  ui.currentMode = game.scene === 'fortress' ? 'fortress' : game.scene === 'sandbox' ? 'sandbox' : 'range';
  ui.mode = 'gameplay';
  ui.screen = null;
  ui.render();
} else {
  ui.showScreen('menu');
}
if (q.get('slow') === '1') {
  slowBtn.classList.add('active');
  game.setSlow(true);
  loop.timeScale = 0.25;
}

// T9.3 deterministic frame capture: ?shot=N fires the shot at t=0, steps N
// 60 fps frames (4 × 240 Hz substeps) with the seeded RNG, renders once and
// stops the loop — byte-stable images for a fixed seed.
if (q.has('shot')) {
  const frames = Math.max(0, Math.min(3600, Number(q.get('shot')) || 0));
  if (game.canFire()) game.fire();
  for (let f = 0; f < frames; f++) for (let k = 0; k < 4; k++) game.update(1 / 240);
  renderer.render(game.world, game.particles, game);
  window.__shotReady = true;
  window.__shotFrames = frames;
} else {
  loop.start();
}

// Debug/screenshot hooks (verification drives these)
window.__game = game;
window.__loop = loop;
window.__ui = ui;
window.__progress = progress;
