// T7.1 — Impact-preview cinematic player (ROUND FILE viewport, guide §3/§6).
// Scripted pass sequencer: RT FLAT → dark wipe → RT ANGLED → SLOW toggle →
// INSTANT SLOW FLAT (no wipe, projectile already airborne) → dark wipe →
// SLOW ANGLED → loop. SLOW passes fly the cutaway configuration for the whole
// flight (guide §6.4/§6.6 rule 8). Same Game solver, fixed camera, 1055×590-ish
// canvas viewport.

import { Renderer } from '../render/renderer.js';
import { Game } from './game.js';

const STEP = 1 / 240;
const FLAT_ANGLE = Math.atan2(48 - 79, 128 - 9); // aim at flat plate mid-height
const ANGLED_ANGLE = -0.12;

export class PreviewPlayer {
  constructor(canvas, { roundKey = 'AP_SOLID_SHOT', overlay = null, onTag = null, onSlow = null } = {}) {
    this.canvas = canvas;
    this.overlay = overlay;
    this.onTag = onTag;
    this.onSlow = onSlow;
    this.roundKey = roundKey;
    this.renderer = new Renderer(canvas);
    this.game = null;
    this.slow = false;
    this.cutawayView = false;
    this.passIdx = 0; // 0 = flat, 1 = angled
    this.active = false;
    this.last = 0;
    this.acc = 0;
    this.passT = 0;
    this.endT = -1;
    this.ended = false;
    // Wipe = fast dark plunge + dark hold + stripe ramp (catalog). RT wipes
    // run ~38–45 f, SLOW wipes ~67–89 f; durations vary per transition.
    this.wipe = { active: false, phase: 'out', t: 0, fade: 0.04, hold: 0.26, fadeIn: 0.34 };
    this.intro = 0; // card-open dark hold (~8–9 f) then instant full brightness
    this._raf = null;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.active) return;
    this.active = true;
    this.last = performance.now();
    this.passIdx = 0;
    this._startPass(false);
    this._beginIntro(0.14);
    this._raf = requestAnimationFrame(this._tick);
  }

  stop() {
    this.active = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = null;
  }

  destroy() { this.stop(); this.renderer.dispose(); this.game = null; }

  setRound(key) {
    this.roundKey = key;
    this.slow = false;
    this.onSlow && this.onSlow(false);
    this._hideOverlay();
    this.wipe.active = false;
    if (this.active) { this._startPass(false); this._beginIntro(0.14); }
  }

  // SLOW 0.25x button semantics (§3): instant cut to SLOW FLAT — no wipe,
  // projectile already mid-viewport; SLOW text yellow while active.
  setSlow(on) {
    this.slow = !!on;
    this.onSlow && this.onSlow(this.slow);
    if (!this.active) return;
    this.wipe.active = false;
    this._hideOverlay();
    this.passIdx = 0;
    this._startPass(this.slow); // pre-roll when slow: airborne at the cut
  }

  replay() {
    this.wipe.active = false;
    this._hideOverlay();
    this.passIdx = 0;
    if (this.active) { this._startPass(this.slow); this._beginIntro(0.04); }
  }

  // CUTAWAY VIEW: force the card's cutaway colors for the whole flight on RT passes too.
  toggleCutaway() {
    this.cutawayView = !this.cutawayView;
    if (this.game && this.game.projectile) {
      const g = this.game;
      const r = g.round;
      if (this.cutawayView || this.slow) {
        const parts = r.cutaway?.parts || [];
        for (let i = 0; i < g.projectile.pixels.length; i++) {
          const id = g.projectile.pixels[i];
          const part = parts.length ? parts[i % parts.length] : null;
          if (part) g.world.colOvr[id] = part[1];
        }
        g.projectile.swapped = true;
      }
    }
    return this.cutawayView;
  }

  _hideOverlay() {
    if (!this.overlay) return;
    this.overlay.style.opacity = '0';
    this.overlay.classList.add('hidden');
  }

  _beginIntro(t) {
    this.intro = t;
    if (this.overlay) {
      this.overlay.classList.remove('hidden');
      this.overlay.style.opacity = '1';
    }
  }

  _startPass(preRoll) {
    const kind = this.passIdx === 0 ? 'flat' : 'angled';
    this.onTag && this.onTag(kind, this.slow);
    // subtle zoom-in during SLOW preview passes (guide §5.11)
    this.renderer.cam.zoom = this.slow ? 1.08 : 1;
    this.renderer.cam.x = 106.5;
    this.renderer.cam.y = 49;
    const flat = kind === 'flat';
    const g = new Game(this.renderer, {
      scene: flat ? 'preview_flat' : 'preview_angled',
      round: this.roundKey,
      angle: flat ? FLAT_ANGLE : ANGLED_ANGLE,
      power: 300,
      seed: 4242,
      preview: true,
      previewCutaway: this.slow || this.cutawayView,
    });
    this.game = g;
    this.game.acc = 0;
    g.setPower(300);
    g.fire();
    // instant SLOW FLAT cut: advance the sim so the round is already mid-air
    if (preRoll) {
      for (let k = 0; k < 30; k++) g.update(STEP);
    }
    this.acc = 0;
    this.passT = 0;
    this.endT = -1;
    this.ended = false;
  }

  _nextPass() {
    this.passIdx = (this.passIdx + 1) % 2;
    this._startPass(false);
  }

  _beginWipe() {
    const w = this.wipe;
    w.active = true;
    w.phase = 'out';
    w.t = 0;
    // SLOW wipes are long (67–89 f); RT wipes are short (33–54 f).
    w.fade = 0.04;
    w.hold = this.slow ? 0.55 : 0.26;
    w.fadeIn = this.slow ? 0.65 : 0.34;
    if (this.overlay) {
      this.overlay.classList.remove('hidden');
      this.overlay.style.opacity = '0';
    }
  }

  _updateWipe(dt) {
    const w = this.wipe;
    w.t += dt;
    if (w.phase === 'out') {
      const a = Math.min(1, w.t / w.fade);
      if (this.overlay) this.overlay.style.opacity = String(a);
      if (w.t >= w.fade) { w.phase = 'hold'; w.t = 0; if (this.overlay) this.overlay.style.opacity = '1'; }
    } else if (w.phase === 'hold') {
      if (w.t >= w.hold) {
        // scene fade-in with corner tag flip mid-fade
        this._nextPass();
        w.phase = 'in'; w.t = 0;
      }
    } else if (w.phase === 'in') {
      const a = 1 - Math.min(1, w.t / w.fadeIn);
      if (this.overlay) this.overlay.style.opacity = String(a);
      if (w.t >= w.fadeIn) {
        w.active = false;
        this._hideOverlay();
      }
    }
  }

  _tick(now) {
    if (!this.active) return;
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    // card-open dark hold: scene is already built, screen stays dark for ~8 f
    if (this.intro > 0) {
      this.intro -= dt;
      if (this.intro <= 0) { this.intro = 0; this._hideOverlay(); }
      if (this.game) this.renderer.render(this.game.world, this.game.particles, this.game);
      this._raf = requestAnimationFrame(this._tick);
      return;
    }
    if (this.wipe.active) {
      this._updateWipe(dt);
      if (this.game && this.wipe.phase === 'in') {
        this.renderer.render(this.game.world, this.game.particles, this.game);
      }
      this._raf = requestAnimationFrame(this._tick);
      return;
    }
    const g = this.game;
    if (g) {
      const ts = this.slow ? 0.25 : 1;
      this.acc += dt * ts;
      let n = 0;
      while (this.acc >= STEP && n < 32) { g.update(STEP); this.acc -= STEP; n++; }
      if (n === 32) this.acc = 0;
      this.passT += dt * ts;
      if (!this.ended && g.shotResolved()) {
        this.ended = true;
        this.endT = this.slow ? 1.5 : 0.85; // real seconds to show the aftermath
      }
      if (this.ended) {
        this.endT -= dt;
        if (this.endT <= 0) { this._beginWipe(); this._raf = requestAnimationFrame(this._tick); return; }
      }
      this.renderer.render(g.world, g.particles, g);
    }
    this._raf = requestAnimationFrame(this._tick);
  }
}
