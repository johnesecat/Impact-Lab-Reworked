// Canvas 2D renderer — reference frame 2554×1180 @ zoom 1.0, world pixel = 12
// logical px (guide §1, §5.1). Letterboxed scale-to-fit, DPR aware.

import { MATERIALS, heatColor } from '../physics/materials.js';

const REF_W = 2554, REF_H = 1180;
export const PX = 12; // screen px per world pixel at zoom 1.0 (locked constant)

// Viewport background variants (catalog): dark navy default, green-teal for the
// SOFT family, purple/violet for the HEAT family. Gameplay scenes stay navy.
const BG = {
  navy:   { base: '#0E1420', stripe: 'rgba(120,140,170,0.045)' },
  teal:   { base: '#0C1A1B', stripe: 'rgba(110,200,180,0.055)' },
  purple: { base: '#150F24', stripe: 'rgba(165,125,225,0.055)' },
};

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.cam = { x: 106.5, y: 49, zoom: 1 }; // world px; default centers a 213×98 view
    this.dpr = 1;
    this.scale = 1;   // logical→device
    this.offX = 0;    // letterbox offsets (device px)
    this.offY = 0;
    this._cw = 0; this._ch = 0; this._dpr = 0; // last sized CSS box + DPR
    this.resize();
    // Size changes: window resize / orientation (iOS fires late, hence 60 ms
    // re-check), visualViewport (toolbar collapse, keyboard), and a
    // ResizeObserver on the canvas' CSS box (covers the preview sub-canvas
    // and iOS layout changes). resize() is a no-op when nothing changed.
    this._onResize = () => this.resize();
    this._onOrient = () => { this.resize(); setTimeout(this._onResize, 60); setTimeout(this._onResize, 300); };
    window.addEventListener('resize', this._onResize);
    window.addEventListener('orientationchange', this._onOrient);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', this._onResize);
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(() => this.resize());
      this._ro.observe(this.canvas);
    }
  }

  // Stop watching the DOM (preview players are created/destroyed per card).
  dispose() {
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('orientationchange', this._onOrient);
    if (window.visualViewport) window.visualViewport.removeEventListener('resize', this._onResize);
    if (this._ro) { this._ro.disconnect(); this._ro = null; }
    this._bg = null;
  }

  resize() {
    // Use the canvas' own CSS box when it is a sub-viewport (ROUND FILE
    // impact preview, T7.1); full-window canvas falls back to window size.
    const cw = this.canvas.clientWidth || window.innerWidth || 1;
    const ch = this.canvas.clientHeight || window.innerHeight || 1;
    // Cap the device-pixel ratio so the backing store stays inside iOS
    // Safari's canvas memory / area budget (4.2 M px); phones at DPR 3 stay
    // below it, very large tablets get a slightly lower DPR instead of a
    // failed or slow canvas allocation.
    let dpr = Math.min(window.devicePixelRatio || 1, 3);
    const MAX_PX = 4200000;
    if (cw * ch * dpr * dpr > MAX_PX) dpr = Math.max(1, Math.sqrt(MAX_PX / (cw * ch)));
    if (cw === this._cw && ch === this._ch && dpr === this._dpr) return; // unchanged
    this._cw = cw; this._ch = ch; this._dpr = dpr;
    this.dpr = dpr;
    this.canvas.width = Math.round(cw * dpr);
    this.canvas.height = Math.round(ch * dpr);
    this.scale = Math.min(this.canvas.width / REF_W, this.canvas.height / REF_H);
    this.offX = (this.canvas.width - REF_W * this.scale) / 2;
    this.offY = (this.canvas.height - REF_H * this.scale) / 2;
  }

  // world px → device px
  sx(wx) { return this.offX + (wx * PX * this.cam.zoom) * this.scale - this.viewX(); }
  sy(wy) { return this.offY + (wy * PX * this.cam.zoom) * this.scale - this.viewY(); }
  viewX() { return (this.cam.x * PX * this.cam.zoom - REF_W / 2) * this.scale; }
  viewY() { return (this.cam.y * PX * this.cam.zoom - REF_H / 2) * this.scale; }

  // client (CSS px) → world px — inverse of the above, for touch aiming.
  // Reads the live canvas rect so it stays correct if the visual viewport is
  // offset (iOS toolbar / keyboard) or the CSS box is letterboxed.
  toWorld(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const rw = r.width || this.canvas.clientWidth || 1;
    const rh = r.height || this.canvas.clientHeight || 1;
    const dx = (clientX - r.left) * (this.canvas.width / rw);
    const dy = (clientY - r.top) * (this.canvas.height / rh);
    return {
      x: this.cam.x + ((dx - this.offX) / this.scale - REF_W / 2) / (PX * this.cam.zoom),
      y: this.cam.y + ((dy - this.offY) / this.scale - REF_H / 2) / (PX * this.cam.zoom),
    };
  }

  // Cached static background layer (base fill + diagonal stripes).
  _drawBackground(W, H, key) {
    if (!this._bg || this._bg.width !== W || this._bg.height !== H || this._bgKey !== key) {
      if (!this._bg) this._bg = document.createElement('canvas');
      this._bg.width = W;
      this._bg.height = H;
      const b = this._bg.getContext('2d');
      const pal = BG[key] || BG.navy;
      b.setTransform(1, 0, 0, 1, 0, 0);
      b.fillStyle = pal.base;
      b.fillRect(0, 0, W, H);
      b.strokeStyle = pal.stripe;
      b.lineWidth = 26 * this.scale;
      const sp = 190 * this.scale;
      for (let i = -H; i < W + H; i += sp) {
        b.beginPath(); b.moveTo(i, 0); b.lineTo(i + H, H); b.stroke();
      }
      this._bgKey = key;
    }
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this._bg, 0, 0);
  }

  // Small wheeled cannon drawn over the launcher block; the barrel follows the
  // aim angle so the player sees the shot direction on the gun itself.
  _drawCannon(ctx, game) {
    const u = PX * this.cam.zoom * this.scale;
    const px = this.sx(5), py = this.sy(82.4);
    const ang = game.aim.angle || 0;
    ctx.save();
    ctx.translate(px, py);
    // carriage
    ctx.fillStyle = '#2B3038';
    ctx.fillRect(-1.9 * u, -0.1 * u, 3.8 * u, 1.7 * u);
    // barrel
    ctx.save();
    ctx.rotate(ang);
    ctx.fillStyle = '#4A525C';
    ctx.fillRect(0.1 * u, -0.5 * u, 4.4 * u, 1.0 * u);
    ctx.fillStyle = '#758FA6';
    ctx.fillRect(4.0 * u, -0.68 * u, 0.9 * u, 1.36 * u);
    ctx.restore();
    // wheel
    ctx.beginPath();
    ctx.arc(0, 0.85 * u, 1.4 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#1A1E24';
    ctx.fill();
    ctx.lineWidth = Math.max(1, 0.32 * u);
    ctx.strokeStyle = '#758FA6';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0.85 * u, 0.42 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#F0B42A';
    ctx.fill();
    ctx.restore();
  }

  render(world, particles, game) {
    const { ctx } = this;
    const W = this.canvas.width, H = this.canvas.height;

    // void background + faint diagonal stripes (guide §6.1) — cached offscreen
    // (T9.1): redrawn only when the canvas size or background variant changes.
    const bgKey = (game && game.preview && game.round && game.round.bg) || 'navy';
    this._drawBackground(W, H, bgKey);

    // pixels
    this.frame = (this.frame || 0) + 1;
    const flick = (this.frame / 5) | 0; // ~12 fps smolder flicker clock (gp2 f2050–3592)
    const s = PX * this.cam.zoom * this.scale;
    for (let i = 0; i < world.count; i++) {
      if (!world.alive[i]) continue;
      let hot = heatColor(world.temp[i]);
      if (!hot && world.smolder && world.smolder[i] > 0) {
        // Long smolder: the cooled scar flickers back up into the purple/red
        // bands, less and less often as the 25 s phase burns out. Deterministic
        // per-pixel hash — no allocation, stable across frames within a beat.
        const frac = world.smolder[i] / 25;
        const h = Math.sin(i * 127.1 + flick * 311.7) * 43758.5453;
        const r = h - Math.floor(h);
        if (r < 0.42 * frac) hot = heatColor(r < 0.18 * frac ? 340 : 200);
      }
      ctx.fillStyle = hot || world.colorOf(i);
      const dx = this.sx(world.x[i]) - s / 2;
      const dy = this.sy(world.y[i]) - s / 2;
      ctx.fillRect(dx, dy, s + 0.5, s + 0.5);
    }

    // wheeled cannon at the launcher block (T5.2 art pass, gp4 f1520)
    if (game && !game.preview && game.muzzle && game.aim) this._drawCannon(ctx, game);

    // flight trail — blue-white streak, head-bright, tail-fading (guide §5.8)
    const pr = game && game.projectile;
    if (pr && pr.trail && pr.trail.length > 1 && pr.phase !== 'SPENT' && pr.phase !== 'LODGED') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const n = pr.trail.length;
      for (let i = 1; i < n; i++) {
        const t = i / n;
        ctx.strokeStyle = `rgba(191,216,255,${(t * 0.55).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, t * 3.5 * this.scale);
        ctx.beginPath();
        ctx.moveTo(this.sx(pr.trail[i - 1][0]), this.sy(pr.trail[i - 1][1]));
        ctx.lineTo(this.sx(pr.trail[i][0]), this.sy(pr.trail[i][1]));
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // particles (guide §5.8): spark streaks, fireball, dendritic filaments,
    // embers, smoke blooms, molten rain, wood flames
    for (const p of particles) {
      const a = p.life / p.maxLife;
      if (a <= 0) continue;
      if (p.type === 'ember') {
        ctx.fillStyle = heatColor(p.temp) || '#3E4C8F';
        ctx.globalAlpha = Math.min(1, a * 1.6);
        const r = Math.max(1.2, 2.2 * a) * this.scale;
        ctx.fillRect(this.sx(p.x) - r / 2, this.sy(p.y) - r / 2, r, r);
      } else if (p.type === 'smoke') {
        // dark HE smoke vs pale rubble/wood dust (p.color set for dust)
        ctx.globalAlpha = a * (p.color ? 0.4 : 0.32);
        ctx.fillStyle = p.color || '#14161C';
        const r = p.r * PX * 0.5 * this.cam.zoom * this.scale;
        ctx.beginPath(); ctx.arc(this.sx(p.x), this.sy(p.y), r, 0, Math.PI * 2); ctx.fill();
      } else if (p.type === 'molten') {
        ctx.strokeStyle = a > 0.5 ? '#F2A41C' : '#E05E24';
        ctx.globalAlpha = Math.min(1, a * 1.5);
        ctx.lineWidth = Math.max(1, 1.6 * this.scale);
        const x0 = this.sx(p.x), y0 = this.sy(p.y);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 - p.vx * 0.02 * PX * this.scale, y0 - p.vy * 0.02 * PX * this.scale);
        ctx.stroke();
      } else if (p.type === 'flame') {
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = a > 0.5 ? '#FFE268' : '#F2A41C';
        const r = (1 + (1 - a) * 1.6) * this.scale * 2;
        ctx.beginPath(); ctx.arc(this.sx(p.x), this.sy(p.y), r, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.type === 'chip') {
        // rubble chips (brittle cone): solid material-colored fragments that
        // tumble with gravity, darkening as they cool/settle (guide §5.9)
        ctx.globalAlpha = Math.min(1, a * 1.8);
        ctx.fillStyle = a > 0.35 ? p.color : '#4A4640';
        const r = Math.max(1, p.size * this.scale);
        ctx.save();
        ctx.translate(this.sx(p.x), this.sy(p.y));
        ctx.rotate(p.spin * (1 - a));
        ctx.fillRect(-r / 2, -r / 2, r, r * 0.7);
        ctx.restore();
      } else if (p.type === 'fireball') {
        // additive white→yellow→orange expanding sphere (~0.3 s)
        const r = p.r * PX * this.cam.zoom * this.scale;
        const x0 = this.sx(p.x), y0 = this.sy(p.y);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a;
        ctx.fillStyle = a > 0.6 ? '#FFFFFF' : a > 0.3 ? '#F2A41C' : '#C23A4E';
        ctx.beginPath(); ctx.arc(x0, y0, r, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.type === 'filament') {
        ctx.strokeStyle = '#FFFFFF';
        ctx.globalAlpha = a;
        ctx.lineWidth = Math.max(1, 1.5 * this.scale);
        ctx.beginPath();
        ctx.moveTo(this.sx(p.pts[0][0]), this.sy(p.pts[0][1]));
        for (let i = 1; i < p.pts.length; i++) ctx.lineTo(this.sx(p.pts[i][0]), this.sy(p.pts[i][1]));
        ctx.stroke();
      } else {
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = Math.min(1, a * 1.5);
        ctx.lineWidth = Math.max(1, p.size * a * this.scale);
        const x0 = this.sx(p.x), y0 = this.sy(p.y);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 - p.vx * 0.03 * PX * this.scale, y0 - p.vy * 0.03 * PX * this.scale);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;

    // HEAT surface slugs (p22–p25): bright white-yellow slab sliding up the
    // 65° band, elongated along its velocity, fading as it fragments
    if (game && game.slugs) {
      for (const sl of game.slugs) {
        if (sl.dead) continue;
        const a = 1 - sl.t / sl.life;
        const x0 = this.sx(sl.x), y0 = this.sy(sl.y);
        const vl = Math.hypot(sl.vx, sl.vy) || 1;
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = a > 0.5 ? '#FFFFFF' : '#FFE268';
        ctx.globalAlpha = a;
        ctx.lineWidth = Math.max(2, 3.5 * this.scale * a);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 - (sl.vx / vl) * 5 * PX * 0.5 * this.scale, y0 - (sl.vy / vl) * 5 * PX * 0.5 * this.scale);
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    }

    // HEAT penetrator jets (p22–p25): long thin white needle with a bright
    // head, drawn for non-physical swept-damage jet heads
    if (game && game.jets) {
      for (const j of game.jets) {
        if (j.dead) continue;
        const x0 = this.sx(j.x), y0 = this.sy(j.y);
        ctx.globalCompositeOperation = 'lighter';
        // tail: ~4 px of glowing trace behind the head (p23 f1363 trace)
        ctx.strokeStyle = '#FFE268';
        ctx.globalAlpha = 0.75;
        ctx.lineWidth = Math.max(1.5, 2.2 * this.scale);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 - j.dirX * 4 * PX * 0.5 * this.scale, y0 - j.dirY * 4 * PX * 0.5 * this.scale);
        ctx.stroke();
        // head: hot white point
        ctx.globalAlpha = 1;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(x0, y0, Math.max(1.5, 2.5 * this.scale), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      ctx.globalAlpha = 1;
    }

    // aim arc — dotted; GREEN/TEAL = valid, RED = invalid (gp4 rule)
    if (game && !game.preview && game.arcPoints.length && game.canFireOrWarn()) {
      ctx.fillStyle = game.aim.valid ? '#7FE494' : '#E05555';
      const dotR = Math.max(2, 3.2 * this.scale);
      for (const [ax, ay] of game.arcPoints) {
        ctx.beginPath();
        ctx.arc(this.sx(ax), this.sy(ay), dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}
