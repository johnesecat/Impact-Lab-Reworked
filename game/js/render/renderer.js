// Canvas 2D renderer — reference frame 2554×1180 @ zoom 1.0, world pixel = 12
// logical px (guide §1, §5.1). Letterboxed scale-to-fit, DPR aware.

import { MAT, MATERIALS, heatColor } from '../physics/materials.js';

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

  // Colour helper for the projectile shell art: lighten (f>0) / darken (f<0).
  _shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
    if (f >= 0) { r += (255 - r) * f; g += (255 - g) * f; b += (255 - b) * f; }
    else { const k = 1 + f; r *= k; g *= k; b *= k; }
    const h = (v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0');
    return '#' + h(r) + h(g) + h(b);
  }

  // Soft FX sprite cache: radial-gradient 64×64 canvases (smoke puffs, additive
  // fire blobs/flashes) keyed by colour + alpha profile.
  _rgba(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
  }
  _radial(key, hex, aIn, aMid, coreHex) {
    if (!this._sprites) this._sprites = new Map();
    let c = this._sprites.get(key);
    if (!c) {
      c = document.createElement('canvas'); c.width = c.height = 64;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gr.addColorStop(0, this._rgba(coreHex || hex, aIn));
      gr.addColorStop(0.45, this._rgba(hex, aMid));
      gr.addColorStop(1, this._rgba(hex, 0));
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      this._sprites.set(key, c);
    }
    return c;
  }
  // Additive fire sprite by particle age: white-gold → orange → red
  _fireSprite(a) {
    return a > 0.6 ? this._radial('fbHot', '#FFC24A', 1.0, 0.68, '#FFFFFF')
      : a > 0.3 ? this._radial('fbMid', '#FF7A1A', 0.88, 0.52, '#FFD24A')
      : this._radial('fbLow', '#C8382E', 0.72, 0.42, '#FF8A2E');
  }

  // In-flight projectile art, one silhouette per round family:
  //  - AP SOLID SHOT: video reference 8×4 shell (olive hull, bright orange nose
  //    band, copper/brass rear ring, dark base, rounded ogive tip)
  //  - other chunky shells (SOLID / HESH / HE / HYBRID / ANVIL): same recipe in
  //    the round's own hull + accent colours (thicker rear band on APCs, blunt
  //    nose on HESH/HE)
  //  - SOFT SHOT bullets: thick copper-tan round-nose slug with banded rear
  //  - HEAT darts: long thin pale needle, flared tail block, tail-motor glow
  //  - APDS / FINNED DART: long needle + orange rear sabot blocks (+ tail fins)
  // Drawn aligned with the flight angle, sized in world pixels (scales with zoom).
  _drawShell(ctx, game, pr) {
    const r = game.round;
    const s = game.projStats();
    const u = PX * this.cam.zoom * this.scale;
    const ang = pr.artAngle ?? (game.aim.angle || 0);
    const hull = (r.inFlight && r.inFlight.body) || '#77806E';
    const accent = (r.inFlight && r.inFlight.rear) || '#E8791E';
    const fam = r.family || 'SOLID CORE';
    const arch = r.archetype || 'ap';
    const rows4 = 4, cols8 = 8;
    // column palettes: [top highlight, upper, lower, shadow] (video AP shell)
    const hullRow = [this._shade(hull, 0.34), hull, this._shade(hull, -0.14), this._shade(hull, -0.40)];
    ctx.save();
    ctx.translate(this.sx(s.x), this.sy(s.y));
    ctx.rotate(ang);
    const paint = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w + 0.5, h + 0.5); };
    // vertical shade ramp across n rows: top highlight → bottom shadow
    const ramp = (hex, n) => {
      const out = [];
      for (let i = 0; i < n; i++) out.push(this._shade(hex, 0.32 - (n === 1 ? 0.2 : (i / (n - 1)) * 0.74)));
      return out;
    };

    if (arch === 'heat') {
      // HEAT shaped-charge dart: long pale needle + orange/grey tail block + fins
      const cols = 11, rows = 2;
      const shaft = ramp(hull, rows), rear = ramp(accent, rows);
      paint((-cols / 2 - 0.15) * u, (-rows / 2 - 0.9) * u, 1.0 * u, 0.9 * u, rear[1]);
      paint((-cols / 2 - 0.15) * u, (rows / 2) * u, 1.0 * u, 0.9 * u, rear[0]);
      for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) {
        if (c === cols - 1 && rr === 0) continue; // needle point
        paint((c - cols / 2) * u, (rr - rows / 2) * u, u, u, c <= 1 ? rear[rr] : shaft[rr]);
      }
      // faint orange tail-motor glow behind the dart
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.7;
      const gs = 2.6 * u;
      ctx.drawImage(this._radial('tailGlow', '#FF7A1A', 0.95, 0.5, '#FFD24A'),
        (-cols / 2 - 0.4) * u - gs / 2, -gs / 2, gs, gs);
      ctx.globalCompositeOperation = 'source-over';
      ctx.restore(); return;
    }
    if (arch === 'sabot') {
      // APDS sabot / FINNED DART: long needle + orange rear sabot blocks
      const cols = 10, rows = 2;
      const shaft = ramp(hull, rows), rear = ramp(accent, rows);
      if (/FINNED/i.test(r.name || '')) { // tail fins (visible late approach)
        paint((-cols / 2 - 1.3) * u, (-rows / 2 - 1.0) * u, 1.6 * u, 1.0 * u, shaft[0]);
        paint((-cols / 2 - 1.3) * u, (rows / 2) * u, 1.6 * u, 1.0 * u, shaft[1]);
      }
      for (let c = 0; c < 2; c++) for (let rr = -1; rr < 2; rr++) { // proud sabot blocks (3 rows, symmetric)
        paint((c - cols / 2) * u, (rr - 0.5) * u, u, u, rear[rr < 0 ? 0 : 1]);
      }
      for (let c = 2; c < cols; c++) for (let rr = 0; rr < rows; rr++) {
        if (c === cols - 1 && rr === 0) continue; // needle point
        paint((c - cols / 2) * u, (rr - rows / 2) * u, u, u, shaft[rr]);
      }
      ctx.restore(); return;
    }
    if (fam === 'SOFT SHOT' && arch !== 'anvil') {
      // Soft round-nose slug: thick copper-tan bullet, dome nose, banded rear
      const cols = 7, rows = rows4;
      const hullR = ramp(hull, rows), accR = ramp(accent, rows);
      const base = [-0.30, -0.44, -0.54, -0.64].map((f) => this._shade(hull, f));
      for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) {
        if (c === cols - 1 && (rr === 0 || rr === rows - 1)) continue; // dome corners
        let col;
        if (c === 0) col = base[rr];
        else if (c === 1 || c === cols - 3) col = accR[rr]; // banded rear + cross band
        else if (c === cols - 1) col = this._shade(hull, rr === 1 ? 0.5 : 0.38); // lit dome face
        else col = hullR[rr];
        paint((c - cols / 2) * u, (rr - rows / 2) * u, u, u, col);
      }
      paint((cols / 2 - 2.2) * u, (-rows / 2 + 0.9) * u, u * 0.5, u * 0.3, this._shade(hull, 0.65));
      ctx.restore(); return;
    }
    if (arch === 'ap' && r.name === 'AP SOLID SHOT') {
      const colPal = [
        [this._shade(hull, -0.24), this._shade(hull, -0.40), this._shade(hull, -0.50), this._shade(hull, -0.62)], // base
        hullRow,
        ['#D8B46A', '#B57B3E', '#8A5A2C', '#5A3B1C'], // copper / brass rear ring
        hullRow,
        hullRow,
        [this._shade(accent, 0.26), accent, this._shade(accent, -0.12), this._shade(accent, -0.34)], // orange band
        [this._shade(hull, 0.44), this._shade(hull, 0.14), this._shade(hull, -0.10), this._shade(hull, -0.34)], // nose
        [this._shade(hull, 0.60), this._shade(hull, 0.56), this._shade(hull, 0.06), this._shade(hull, -0.22)], // tip
      ];
      for (let c = 0; c < cols8; c++) {
        const x = (c - cols8 / 2) * u;
        for (let rr = 0; rr < rows4; rr++) {
          if (c === cols8 - 1 && (rr === 0 || rr === rows4 - 1)) continue; // rounded ogive tip
          ctx.fillStyle = colPal[c][rr];
          ctx.fillRect(x, (rr - rows4 / 2) * u, u + 0.5, u + 0.5);
        }
      }
      ctx.fillStyle = this._shade(hull, 0.6);
      ctx.fillRect((cols8 / 2 - 1.6) * u, (-rows4 / 2 + 0.9) * u, u * 0.42, u * 0.28);
      ctx.restore(); return;
    }
    // Chunky shells in the round's own colours (SOLID / HESH / HE / HYBRID / ANVIL)
    const cols = Math.max(8, Math.min(10, r.cols + 4));
    const rows = r.rows >= 3 ? 5 : rows4;
    const hullR = ramp(hull, rows), accR = ramp(accent, rows);
    const baseR = ramp(this._shade(hull, -0.25), rows);
    const noseR = ramp(this._shade(hull, 0.14), rows);
    const isHE = fam === 'HIGH EXPLOSIVE' || fam === 'HYBRID';
    const isBlunt = fam === 'HESH' || arch === 'hesh' || arch === 'he' || arch === 'anvil';
    for (let c = 0; c < cols; c++) for (let rr = 0; rr < rows; rr++) {
      if (c === cols - 1 && (rr === 0 || rr === rows - 1)) continue; // rounded tip
      if (isBlunt && c === cols - 2 && (rr === 0 || rr === rows - 1)) continue; // blunt nose
      if (arch === 'wedge' && c === cols - 2 && (rr === 0 || rr === rows - 1)) continue; // pointed wedge nose
      let pal = hullR;
      if (c === 0) pal = baseR;
      else if (fam === 'SOLID CORE') {
        if (c === 1 || (r.name.startsWith('APC') && c === 2)) pal = accR; // rear band (thicker on APC)
        else if (c === cols - 3) pal = accR; // bright nose band
        else if (c >= cols - 2) pal = noseR;
      } else if (isHE) {
        if (c === cols - 2) pal = accR; // orange band near nose
      } else { // HESH / ANVIL: copper body, dark rear band, cross band
        if (c === 1 || c === cols - 3) pal = accR;
        else if (c >= cols - 2) pal = noseR;
      }
      if (arch === 'drill' && c >= 2 && c <= cols - 3 && c % 2 === 0) pal = ramp(this._shade(hull, -0.28), rows); // screw threads
      paint((c - cols / 2) * u, (rr - rows / 2) * u, u, u, pal[rr]);
    }
    paint((cols / 2 - 2.6) * u, (-rows / 2 + 0.9) * u, u * 0.42, u * 0.28, this._shade(hull, 0.6));
    ctx.restore();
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
    // In-flight projectile → shaded shell art (below); skip its raw sim pixels.
    // SLOW preview cutaway passes keep the per-part pixel rendering (guide §6.4).
    const prArt = game && game.projectile;
    const shell = prArt && prArt.phase === 'IN_FLIGHT' && !game.previewCutaway ? prArt : null;
    for (let i = 0; i < world.count; i++) {
      if (!world.alive[i]) continue;
      if (shell && world.mat[i] === MAT.PROJ) continue;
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

    // flight trail (video reference): thin cream-white wavy line at the shell
    // base fading to warm orange, with bead-like embers along it (not a wide
    // blue streak).
    const pr = game && game.projectile;
    if (pr && pr.trail && pr.trail.length > 1 && pr.phase !== 'SPENT' && pr.phase !== 'LODGED') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const n = pr.trail.length;
      const zs = Math.min(1.8, this.cam.zoom);
      for (let i = 1; i < n; i++) {
        const t = i / n;
        const cr = 255, cg = Math.round(150 + 95 * t), cb = Math.round(70 + 140 * t);
        ctx.strokeStyle = `rgba(${cr},${cg},${cb},${(0.22 + 0.72 * t).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, (0.9 + 1.6 * t) * this.scale * zs);
        ctx.beginPath();
        ctx.moveTo(this.sx(pr.trail[i - 1][0]), this.sy(pr.trail[i - 1][1]));
        ctx.lineTo(this.sx(pr.trail[i][0]), this.sy(pr.trail[i][1]));
        ctx.stroke();
      }
      for (let i = 2; i < n; i += 2) {
        const t = i / n;
        ctx.fillStyle = `rgba(255,${Math.round(165 + 80 * t)},${Math.round(85 + 60 * t)},${(0.28 + 0.62 * t).toFixed(3)})`;
        const r = Math.max(1, (0.55 + 1.0 * t) * this.scale * zs);
        ctx.beginPath();
        ctx.arc(this.sx(pr.trail[i][0]), this.sy(pr.trail[i][1]), r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    }

    // shaded in-flight shell art over the projectile centroid, nose forward
    if (shell) this._drawShell(ctx, game, shell);

    // particles (guide §5.8): spark streaks, fireball, dendritic filaments,
    // embers, smoke blooms, molten rain, wood flames
    for (const p of particles) {
      const a = p.life / p.maxLife;
      if (a <= 0 || p.delay > 0) continue; // staged FX waits its turn
      if (p.type === 'ember') {
        ctx.fillStyle = heatColor(p.temp) || '#3E4C8F';
        ctx.globalAlpha = Math.min(1, a * 1.6);
        const r = Math.max(1.2, 2.2 * a) * this.scale;
        ctx.fillRect(this.sx(p.x) - r / 2, this.sy(p.y) - r / 2, r, r);
      } else if (p.type === 'smoke') {
        // soft radial puff: dark/grey blooms, pale dust, warm fire-lit smoke
        const col = p.color || '#14161C';
        const spr = this._radial('sm' + col, col, 0.9, 0.5);
        const r = p.r * PX * this.cam.zoom * this.scale * 1.35;
        ctx.globalAlpha = Math.min(1, a * 2.2) * (p.lit ? 0.34 : 0.46);
        ctx.drawImage(spr, this.sx(p.x) - r, this.sy(p.y) - r, r * 2, r * 2);
      } else if (p.type === 'fireblob') {
        // soft additive fire cloud: white-gold when young → orange → red
        const spr = this._fireSprite(a);
        const r = p.r * PX * this.cam.zoom * this.scale * 1.55;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, a * 1.9);
        ctx.drawImage(spr, this.sx(p.x) - r, this.sy(p.y) - r, r * 2, r * 2);
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.type === 'mote') {
        // chunky square ember chunk (video aftermath: orange/gold pixel chunks)
        ctx.globalAlpha = Math.min(1, a * 2.5);
        ctx.fillStyle = a > 0.6 ? '#FFE268' : a > 0.35 ? '#FFB020' : a > 0.18 ? '#F26A1E' : '#B23A22';
        const r = Math.max(1.5, p.size * (0.65 + 0.35 * a)) * this.scale;
        ctx.fillRect(this.sx(p.x) - r / 2, this.sy(p.y) - r / 2, r, r);
      } else if (p.type === 'blastflash') {
        // additive backward light cone (impact flash wedge)
        const x0 = this.sx(p.x), y0 = this.sy(p.y);
        const L = p.len * PX * this.cam.zoom * this.scale;
        const g = ctx.createLinearGradient(x0, y0, x0 + Math.cos(p.ang) * L, y0 + Math.sin(p.ang) * L);
        g.addColorStop(0, 'rgba(255,250,225,0.95)');
        g.addColorStop(0.45, 'rgba(255,214,110,0.55)');
        g.addColorStop(1, 'rgba(255,170,60,0)');
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 + Math.cos(p.ang - p.half) * L, y0 + Math.sin(p.ang - p.half) * L);
        ctx.lineTo(x0 + Math.cos(p.ang + p.half) * L, y0 + Math.sin(p.ang + p.half) * L);
        ctx.closePath(); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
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
        // additive soft white→gold→orange→red expanding flash ball
        const spr = this._fireSprite(a);
        const r = p.r * PX * this.cam.zoom * this.scale * 1.9;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, a * 1.5);
        ctx.drawImage(spr, this.sx(p.x) - r, this.sy(p.y) - r, r * 2, r * 2);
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
        // spark streak: length follows world velocity (scales with zoom)
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = Math.min(1, a * 1.8);
        ctx.lineWidth = Math.max(1, p.size * (p.star ? 1.15 : 1) * a * this.scale);
        const x0 = this.sx(p.x), y0 = this.sy(p.y);
        const tl = (p.star ? 0.038 : 0.042) * PX * this.scale * this.cam.zoom;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x0 - p.vx * tl, y0 - p.vy * tl);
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
