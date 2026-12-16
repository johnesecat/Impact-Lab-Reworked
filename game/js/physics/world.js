// Free-form pixel sandbox world (guide §5.1 — NO gameplay grid).
// Pixels are point particles with continuous positions, integrated with
// verlet/XPBD. A spatial hash is used ONLY as a broad-phase for contacts and
// bond/heat neighbor queries; it never snaps positions. Structures are
// authored on a unit lattice (1 unit = 1 pixel spacing = 12 screen px @ zoom 1)
// purely as initial packing — after frame 1, positions are pure simulation.

import { MATERIALS } from './materials.js';

const HASH_CELL = 1.2;           // broad-phase cell size (guide §5.1)
const GRAVITY = 98;              // px/s² (world px units; tuned to footage lobs)
const CONTACT_DIST = 0.95;       // pixel contact distance
const BOND_ITERS = 6;            // XPBD relaxation iterations per sub-step
const CONTACT_ITERS = 3;         // contact relaxation passes per sub-step
const COOL_RATE = 0.55;          // exponential cooling toward ambient (1/s)
const AMBIENT = 20;

export class World {
  constructor(cap = 32768, bondCap = 131072) {
    this.cap = cap;
    this.count = 0;
    // --- per-pixel state (SoA) ---
    this.x = new Float32Array(cap);   this.y = new Float32Array(cap);
    this.ox = new Float32Array(cap);  this.oy = new Float32Array(cap); // prev pos (verlet)
    this.invMass = new Float32Array(cap);
    this.mat = new Uint8Array(cap);
    this.integrity = new Float32Array(cap);
    this.temp = new Float32Array(cap);
    this.peakTemp = new Float32Array(cap); // hottest this pixel has ever been (smolder arming)
    this.smolder = new Float32Array(cap);  // seconds of smolder-flicker remaining (guide §5.7, gp2 f2050–3592)
    this.body = new Int32Array(cap).fill(-1);
    this.anchored = new Uint8Array(cap);
    this.alive = new Uint8Array(cap);
    this.contactN = new Uint8Array(cap); // contacts seen last sub-step (support test)
    this.colOvr = new Array(cap).fill(null); // optional render-color override (projectile parts)
    // --- bonds (soft-body links, guide §5.10) ---
    this.bCap = bondCap;
    this.bondCount = 0;
    this.bA = new Int32Array(bondCap); this.bB = new Int32Array(bondCap);
    this.bRest = new Float32Array(bondCap);
    this.bMat = new Uint8Array(bondCap);
    this.bAlive = new Uint8Array(bondCap);
    // --- broad-phase ---
    this.hash = new Map(); // int key -> int[] pixel ids (rebuilt per step)
    // --- bodies (connectivity components, guide §5.3) ---
    this.bodyCount = 0;
    this.bodyMass = [];
    this.bodiesDirty = true;
    // events for FX (filled during step, drained by game)
    this.events = [];
    this.floorY = Infinity; // world ground plane (disabled by default)
    this.sleeping = false;
    this.stillCount = 0;
    this.sleepTick = 0;
    this.dt = 1 / 240;     // last step dt — ejection velocities are px/s, verlet
                           // displacement is v·dt (set at the top of step())
  }

  // Any damage/weld wakes the world (guide §5.3 sleeping rules).
  wake() {
    this.sleeping = false;
    this.stillCount = 0;
  }

  addPixel(x, y, mat, { anchored = false, integrity = null, invMass = null } = {}) {
    const i = this.count++;
    const m = MATERIALS[mat];
    this.x[i] = x; this.y[i] = y; this.ox[i] = x; this.oy[i] = y;
    this.mat[i] = mat;
    this.integrity[i] = integrity ?? m.integrity;
    this.temp[i] = AMBIENT;
    this.invMass[i] = invMass ?? (anchored ? 0 : 1 / m.density);
    this.anchored[i] = anchored ? 1 : 0;
    this.alive[i] = 1;
    this.bodiesDirty = true;
    return i;
  }

  addBond(a, b, mat) {
    if (this.bondCount >= this.bCap) return -1;
    const i = this.bondCount++;
    this.bA[i] = a; this.bB[i] = b;
    const dx = this.x[b] - this.x[a], dy = this.y[b] - this.y[a];
    this.bRest[i] = Math.hypot(dx, dy);
    this.bMat[i] = mat;
    this.bAlive[i] = 1;
    return i;
  }

  // Author a structure from a bitmap string array on the unit lattice.
  // mat may be a MAT id or matFn(rowIdx) → MAT id (per-row materials, e.g. the
  // segmented column's orange band rows). Bonds 4-neighbors + diagonals.
  addBitmap(rows, ox, oy, mat, opts = {}) {
    const w = rows[0].length, h = rows.length;
    const matFn = typeof mat === 'function' ? mat : () => mat;
    const ids = new Int32Array(w * h).fill(-1);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      if (rows[j][i] !== '.') ids[j * w + i] = this.addPixel(ox + i, oy + j, matFn(j), opts);
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const a = ids[j * w + i]; if (a < 0) continue;
      const m = matFn(j);
      if (i + 1 < w && ids[j * w + i + 1] >= 0) this.addBond(a, ids[j * w + i + 1], m);
      if (j + 1 < h && ids[(j + 1) * w + i] >= 0) this.addBond(a, ids[(j + 1) * w + i], m);
      if (i + 1 < w && j + 1 < h && ids[(j + 1) * w + i + 1] >= 0) this.addBond(a, ids[(j + 1) * w + i + 1], m);
      if (i > 0 && j + 1 < h && ids[(j + 1) * w + i - 1] >= 0) this.addBond(a, ids[(j + 1) * w + i - 1], m);
      // second-order bonds: cheap beam bending stiffness (guide §5.10 angular stiffness)
      if (i + 2 < w && ids[j * w + i + 2] >= 0) this.addBond(a, ids[j * w + i + 2], m);
      if (j + 2 < h && ids[(j + 2) * w + i] >= 0) this.addBond(a, ids[(j + 2) * w + i], m);
    }
    return ids;
  }

  key(cx, cy) { return ((cx * 73856093) ^ (cy * 19349663)) | 0; }

  colorOf(i) { return this.colOvr[i] || MATERIALS[this.mat[i]].color; }

  rebuildHash() {
    this.hash.clear();
    for (let i = 0; i < this.count; i++) {
      if (!this.alive[i]) continue;
      const k = this.key(Math.floor(this.x[i] / HASH_CELL), Math.floor(this.y[i] / HASH_CELL));
      let arr = this.hash.get(k);
      if (!arr) { arr = []; this.hash.set(k, arr); }
      arr.push(i);
    }
  }

  // Visit alive pixels near (x,y) within radius r. cb(id, distSq) → return true to stop.
  query(x, y, r, cb) {
    const c = Math.ceil(r / HASH_CELL);
    const cx = Math.floor(x / HASH_CELL), cy = Math.floor(y / HASH_CELL);
    for (let j = cy - c; j <= cy + c; j++) for (let i = cx - c; i <= cx + c; i++) {
      const arr = this.hash.get(this.key(i, j));
      if (!arr) continue;
      for (let n = 0; n < arr.length; n++) {
        const id = arr[n];
        if (!this.alive[id]) continue; // vaporized mid-frame (T3.3) — hash lags a sub-step
        const dx = this.x[id] - x, dy = this.y[id] - y;
        const d2 = dx * dx + dy * dy;
        if (d2 <= r * r && cb(id, d2)) return;
      }
    }
  }

  // Damage pixels in a radius; destroyed pixels become free debris (guide §5.5).
  // Returns number destroyed.
  // dirX/dirY === null → radial ejection from (x,y) — explosions (T3.3 HE).
  damageAt(x, y, r, dmg, heat, dirX, dirY, eject = 0) {
    this.wake();
    let destroyed = 0;
    let brittleX = 0, brittleY = 0, brittleN = 0;
    const hit = [];
    this.query(x, y, r, (id) => {
      if (this.mat[id] === 4) return false; // projectile pixels don't damage themselves
      hit.push(id);
      return false;
    });
    for (const id of hit) {
      this.integrity[id] -= dmg;
      this.temp[id] += heat;
      if (this.integrity[id] <= 0) {
        destroyed++;
        const m = this.mat[id];
        if (m === 2 || m === 7) { // CONCRETE / BRICK — brittle fracture (guide §5.9)
          brittleX += this.x[id]; brittleY += this.y[id]; brittleN++;
          this.events.push({ type: 'rubble', x: this.x[id], y: this.y[id], mat: m });
        }
        // convert to free debris pixel: unbond, un-anchor, eject
        this.mat[id] = 5; // DEBRIS
        this.anchored[id] = 0;
        this.invMass[id] = 1 / MATERIALS[5].density;
        this.integrity[id] = MATERIALS[5].integrity;
        this.temp[id] += heat * 0.5;
        // sp is a SPEED in px/s — verlet stores displacement, so × this.dt.
        // (Missing dt here once teleported debris out of the world at ~240×.)
        const sp = eject * (0.6 + 0.8 * Math.abs(Math.sin(id * 12.9898)));
        let ex = dirX, ey = dirY;
        if (ex === null || ex === undefined) { // radial blast
          const dx = this.x[id] - x, dy = this.y[id] - y;
          const d = Math.hypot(dx, dy) || 1;
          ex = dx / d; ey = dy / d;
        }
        this.ox[id] = this.x[id] - (ex * sp + (Math.sin(id * 78.233) * 0.5) * sp * 0.3) * this.dt;
        this.oy[id] = this.y[id] - (ey * sp - sp * 0.25) * this.dt;
        this.breakBondsOf(id);
        this.events.push({ type: 'destroyed', id, x: this.x[id], y: this.y[id] });
        this.bodiesDirty = true;
      }
    }
    // Brittle cone (guide §5.9 "cone + rubble"): concrete and brick don't
    // petal — the shockwave opens a widening fracture cone BEHIND the breach.
    // One level deep only (_inCone guards recursion); each shell carries a
    // fraction of the blow, so the cone dies out after ~3 px of depth.
    if (brittleN > 0 && !this._inCone && dirX !== null && dirX !== undefined) {
      this._inCone = true;
      const bx = brittleX / brittleN, by = brittleY / brittleN;
      for (let d = 1; d <= 3; d++) {
        this.damageAt(
          bx + dirX * d * 1.1, by + dirY * d * 1.1,
          r * 0.8 + d * 0.75,              // cone widens with depth
          (dmg * 0.35) / d,                // fracture energy falls off fast
          heat * 0.15,
          dirX, dirY, eject * 0.6,
        );
      }
      this._inCone = false;
    }
    // Ductile rim petaling: pixels just outside the kill radius are shoved
    // outward along the radial direction (guide §5.9 crater regime).
    this.query(x, y, r * 1.8, (id) => {
      if (this.mat[id] === 4 || this.mat[id] === 5) return false;
      const dx = this.x[id] - x, dy = this.y[id] - y;
      const d = Math.hypot(dx, dy) || 1;
      const nudge = 0.12 * (1 - d / (r * 1.8));
      this.x[id] += (dx / d) * nudge; this.y[id] += (dy / d) * nudge;
      this.temp[id] += heat * 0.4; // outer heat ring → visible banded halo
      return false;
    });
    return destroyed;
  }

  // HESH scab crumble (guide §5.9): the shocked back face keeps shedding
  // pixels for 1–2 s after the crescent blows. Frees ONE intact pixel in
  // the radius as slow DEBRIS — the crumble is a rain of crumbs, not a burst.
  crumbleAt(x, y, r) {
    this.wake();
    const cand = [];
    this.query(x, y, r, (id) => {
      const m = this.mat[id];
      if (m === 4 || m === 5 || !this.alive[id]) return false;
      cand.push(id);
      return false;
    });
    if (!cand.length) return false;
    const pick = (Math.abs(Math.sin(x * 12.9898 + y * 78.233 + this.sleepTick * 0.37)) * cand.length) | 0;
    const id = cand[Math.min(pick, cand.length - 1)];
    this.mat[id] = 5;
    this.anchored[id] = 0;
    this.invMass[id] = 1 / MATERIALS[5].density;
    this.integrity[id] = MATERIALS[5].integrity;
    const a = (id * 2.399963) % (Math.PI * 2); // golden-angle scatter
    const sp = 6 + (id % 5); // px/s — a crumb, not a burst
    this.ox[id] = this.x[id] - Math.cos(a) * sp * this.dt;
    this.oy[id] = this.y[id] - (Math.sin(a) * sp - 4) * this.dt; // slight upward pop, then falls
    this.breakBondsOf(id);
    this.events.push({ type: 'crumble', x: this.x[id], y: this.y[id] });
    this.bodiesDirty = true;
    return true;
  }

  // Chevron gouge scoring (guide §5.9, graze regime): a ricochet's grind
  // leaves V-shaped score marks along the slide path, point facing the
  // approach direction. Permanent dark scarring on metal — no structural
  // damage (the gouge itself is carved by the contact damage loop).
  scoreChevron(x, y, dirX, dirY) {
    const bx = -dirX, by = -dirY; // chevron opens backward along the wake
    for (const s of [-1, 1]) {
      const ang = Math.atan2(by, bx) + s * 0.61; // ±35° arms
      const ax = Math.cos(ang), ay = Math.sin(ang);
      for (let d = 0.5; d <= 2.4; d += 0.6) {
        this.query(x + ax * d, y + ay * d, 0.75, (id) => {
          const m = this.mat[id];
          if ((m === 0 || m === 6) && this.alive[id]) {
            this.colOvr[id] = '#2E3A55'; // dark blue-grey score mark
            this.integrity[id] -= 0.5;   // surface scratch, structurally negligible
          }
          return false;
        });
      }
    }
  }

  breakBondsOf(id) {
    for (let b = 0; b < this.bondCount; b++) {
      if (this.bAlive[b] && (this.bA[b] === id || this.bB[b] === id)) {
        this.bAlive[b] = 0;
      }
    }
  }

  // Heat-only injection with radial falloff — shaped-charge burns (T3.3 HEAT).
  heatAt(x, y, r, dT) {
    this.wake();
    this.query(x, y, r, (id) => {
      if (this.mat[id] === 4) return false;
      const d = Math.hypot(this.x[id] - x, this.y[id] - y);
      this.temp[id] += dT * Math.max(0.25, 1 - d / r);
      return false;
    });
  }

  // Vaporize: outright removal inside a blast core (HE/HEAT, guide §5.5).
  vaporizeAt(x, y, r, includeProj = false) {
    this.wake();
    let n = 0;
    this.query(x, y, r, (id) => {
      if (this.mat[id] === 4 && !includeProj) return false;
      if (!this.alive[id]) return false;
      this.alive[id] = 0;
      this.breakBondsOf(id);
      this.events.push({ type: 'destroyed', id, x: this.x[id], y: this.y[id] });
      this.bodiesDirty = true;
      n++;
      return false;
    });
    return n;
  }

  step(dt) {
    const g = GRAVITY * dt * dt;
    this.dt = dt;
    this.sleepTick++;
    // 1) verlet integrate (skipped wholesale while the world sleeps)
    if (!this.sleeping) {
      // per-body mean velocity — deviation damping kills the PBD breathing
      // oscillation while leaving rigid-body fall untouched (guide §5.3)
      const nb = this.bodyCount;
      if (nb > 0) {
        if (!this._bvx || this._bvx.length < nb) {
          this._bvx = new Float32Array(nb); this._bvy = new Float32Array(nb); this._bn = new Float32Array(nb);
        }
        this._bvx.fill(0, 0, nb); this._bvy.fill(0, 0, nb); this._bn.fill(0, 0, nb);
        for (let i = 0; i < this.count; i++) {
          if (!this.alive[i] || this.invMass[i] === 0 || this.body[i] < 0) continue;
          this._bvx[this.body[i]] += this.x[i] - this.ox[i];
          this._bvy[this.body[i]] += this.y[i] - this.oy[i];
          this._bn[this.body[i]]++;
        }
        for (let b = 0; b < nb; b++) {
          if (this._bn[b] > 0) { this._bvx[b] /= this._bn[b]; this._bvy[b] /= this._bn[b]; }
        }
      }
      for (let i = 0; i < this.count; i++) {
        if (!this.alive[i] || this.invMass[i] === 0) continue;
        const x = this.x[i], y = this.y[i];
        let vx = (x - this.ox[i]) * 0.999; // tiny air damping
        let vy = (y - this.oy[i]) * 0.999;
        // pull slow structural pixels toward their body's mean motion
        if (this.mat[i] !== 5 && this.mat[i] !== 4 && this.body[i] >= 0) {
          const b = this.body[i];
          vx += (this._bvx[b] - vx) * 0.15;
          vy += (this._bvy[b] - vy) * 0.15;
        }
        // debris pixels get floaty gravity ×0.6 (guide §5.4)
        const gg = this.mat[i] === 5 ? g * 0.6 : g;
        this.ox[i] = x; this.oy[i] = y;
        this.x[i] = x + vx;
        this.y[i] = y + vy + gg;
      }
    }

    this.rebuildHash();

    // 2) XPBD-style bond relaxation with plasticity + breaking (guide §5.10)
    if (!this.sleeping) {
      for (let it = 0; it < BOND_ITERS; it++) {
        for (let b = 0; b < this.bondCount; b++) {
          if (!this.bAlive[b]) continue;
          const a = this.bA[b], c = this.bB[b];
          const wa = this.invMass[a], wc = this.invMass[c];
          const w = wa + wc;
          if (w === 0) continue;
          const dx = this.x[c] - this.x[a], dy = this.y[c] - this.y[a];
          const d = Math.hypot(dx, dy);
          if (d < 1e-6) continue;
          const m = MATERIALS[this.bMat[b]];
          let rest = this.bRest[b];
          const strain = (d - rest) / rest;
          if (strain > m.epsB) {
            this.bAlive[b] = 0;
            this.events.push({ type: 'bondBreak', x: (this.x[a] + this.x[c]) / 2, y: (this.y[a] + this.y[c]) / 2, mat: this.bMat[b] });
            this.bodiesDirty = true;
            continue;
          }
          if (it === 0 && strain > m.epsP) {
            rest += (d - rest) * 0.25; // plastic creep on TENSION only (bending);
          }                            // compression creep would make stacks crumple
          if (it === 0) this.bRest[b] = rest;
          const heatSoft = 1 - 0.5 * Math.min(1, Math.max(0, (this.temp[a] - 300) / 700)); // heat softening
          const corr = ((d - rest) / d) * m.k * heatSoft * 0.5;
          const ca = corr * (wa / w), cc = corr * (wc / w);
          this.x[a] += dx * ca; this.y[a] += dy * ca;
          this.x[c] -= dx * cc; this.y[c] -= dy * cc;
        }
      }

      // 3) pixel-pixel contacts, iterated so tall stacks don't compress
      this.contactN.fill(0);
      for (let it = 0; it < CONTACT_ITERS; it++) {
        this.rebuildHash();
        for (let i = 0; i < this.count; i++) {
          if (!this.alive[i] || this.invMass[i] === 0) continue;
          if (this.mat[i] === 4) continue; // projectile pixels: damage model handles interaction (no whip)
          this.query(this.x[i], this.y[i], CONTACT_DIST, (j) => {
            if (j <= i) return false;
            if (this.mat[j] === 4) return false; // skip projectile pixels on both sides
            const wi = this.invMass[i], wj = this.invMass[j];
            const w = wi + wj;
            if (w === 0) return false;
            let dx = this.x[j] - this.x[i], dy = this.y[j] - this.y[i];
            let d = Math.hypot(dx, dy);
            if (d >= CONTACT_DIST || d < 1e-6) return false;
            if (this.contactN[i] < 255) this.contactN[i]++;
            if (this.contactN[j] < 255) this.contactN[j]++;
            dx /= d; dy /= d;
            const push = (CONTACT_DIST - d) * 0.5;
            this.x[i] -= dx * push * (wi / w); this.y[i] -= dy * push * (wi / w);
            this.x[j] += dx * push * (wj / w); this.y[j] += dy * push * (wj / w);
            // inelastic: share approach velocity so stacks settle instead of jitter
            const vix = this.x[i] - this.ox[i], viy = this.y[i] - this.oy[i];
            const vjx = this.x[j] - this.ox[j], vjy = this.y[j] - this.oy[j];
            const rvn = (vjx - vix) * dx + (vjy - viy) * dy;
            if (rvn < 0) {
              const imp = -rvn * 0.5;
              this.ox[i] += dx * imp * (wi / w); this.oy[i] += dy * imp * (wi / w);
              this.ox[j] -= dx * imp * (wj / w); this.oy[j] -= dy * imp * (wj / w);
            }
            return false;
          });
        }
      }

      // 4) ground plane
      if (this.floorY !== Infinity) {
        for (let i = 0; i < this.count; i++) {
          if (!this.alive[i] || this.invMass[i] === 0) continue;
          if (this.y[i] > this.floorY) {
            this.y[i] = this.floorY;
            this.oy[i] = this.floorY; // rest: kill downward velocity
            this.ox[i] += (this.x[i] - this.ox[i]) * 0.4; // ground friction
          }
        }
      }

      // 5) sleep detection (guide §5.3: damaged scenes sit static between shots)
      if (this.sleepTick % 60 === 0) {
        let maxV2 = 0;
        for (let i = 0; i < this.count; i++) {
          if (!this.alive[i] || this.invMass[i] === 0) continue;
          if (this.mat[i] === 4 && this.y[i] > 120) continue; // fallen-away spent slug doesn't block sleep
          const vx = this.x[i] - this.ox[i], vy = this.y[i] - this.oy[i];
          const v2 = vx * vx + vy * vy;
          if (v2 > maxV2) maxV2 = v2;
        }
        if (maxV2 < 2.5e-5) this.stillCount++; else this.stillCount = 0;
        if (this.stillCount >= 2) this.sleeping = true;
      }
    }

    // 5) thermal: diffuse along bonds, cool toward ambient (guide §5.7)
    const cool = Math.exp(-COOL_RATE * dt);
    for (let b = 0; b < this.bondCount; b++) {
      if (!this.bAlive[b]) continue;
      const a = this.bA[b], c = this.bB[b];
      const k = MATERIALS[this.bMat[b]].conduct * 0.5 * dt;
      const d = (this.temp[a] - this.temp[c]) * k;
      this.temp[a] -= d; this.temp[c] += d;
    }
    for (let i = 0; i < this.count; i++) {
      if (!this.alive[i]) continue;
      if (this.temp[i] > this.peakTemp[i]) this.peakTemp[i] = this.temp[i];
      this.temp[i] = AMBIENT + (this.temp[i] - AMBIENT) * cool;
      // Smolder (guide §5.7, gp2 f2050–3592): a pixel that once ran hot and
      // has cooled under the visible bands keeps flickering purple/red for
      // ~25 s before settling into the cold blue-fringed scar. Runs while
      // the world sleeps (thermal decay never stops) — time-based, cheap.
      if (this.smolder[i] > 0) {
        this.smolder[i] -= dt;
        if (this.smolder[i] < 0) this.smolder[i] = 0;
      } else if (this.peakTemp[i] > 300 && this.temp[i] < 140) {
        this.smolder[i] = 25;
        this.peakTemp[i] = this.temp[i]; // re-arming needs a fresh heat event
      }
    }

    if (this.bodiesDirty) this.computeBodies();
  }

  // Connected components over intact bonds → bodies with mass (guide §5.3).
  // Severed components of DYNAMIC bodies become free bodies inheriting pixel
  // velocities; anchored pixels stay bolted forever (guide §6.6) and are only
  // ever freed by damageAt() ejection.
  computeBodies() {
    if (!this.bodiesDirty) return;
    this.body.fill(-1);
    this.bodyMass.length = 0;
    let nb = 0;
    const stack = [];
    const members = [];
    for (let s = 0; s < this.count; s++) {
      if (!this.alive[s] || this.body[s] !== -1) continue;
      this.body[s] = nb; stack.push(s);
      members.length = 0;
      let mass = 0, anchoredN = 0;
      while (stack.length) {
        const i = stack.pop();
        members.push(i);
        if (this.invMass[i] > 0) mass += 1 / this.invMass[i];
        if (this.anchored[i]) anchoredN++;
        for (let b = 0; b < this.bondCount; b++) {
          if (!this.bAlive[b]) continue;
          let o = -1;
          if (this.bA[b] === i) o = this.bB[b];
          else if (this.bB[b] === i) o = this.bA[b];
          if (o >= 0 && this.alive[o] && this.body[o] === -1) {
            this.body[o] = nb; stack.push(o);
          }
        }
      }
      // Anchored pixels are bolted to the rig FOREVER (guide §6.6:
      // "anchored plates never translate") — a severed anchored
      // component stays in place; only damageAt() ejection frees pixels.
      this.bodyMass.push(mass);
      nb++;
    }
    this.bodyCount = nb;
    this.bodiesDirty = false;
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }
}
