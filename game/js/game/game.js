// Game module — MATERIAL RANGE vertical slice (gp4 rig proportions):
// launcher, segmented steel column (orange band rows), wooden X-frame,
// red-core box. Projectile = pixel-cluster body with the §5.5 phase machine:
// IN_FLIGHT → CUTAWAY_SWAP → CONTACT/PENETRATING → PERFORATED | LODGED |
// RICOCHET → SPENT.

import { World } from '../physics/world.js';
import { MAT, MATERIALS } from '../physics/materials.js';
import { mulberry32 } from '../core/prng.js';
import { ROUNDS, SWAP_DIST } from './rounds.js';
import { ARCHETYPES, JET, BLAST, SCAB, getRoundFx } from './archetypes.js';

const SUB_DT = 1 / 240;
const G = 98; // px/s² (matches world.js)

export class Game {
  constructor(renderer, opts = {}) {
    this.renderer = renderer;
    this.baseSeed = opts.seed || 1337;
    this.rng = mulberry32(this.baseSeed);
    this.world = new World();
    this.particles = [];
    this.projectile = null;
    this.jets = [];      // HEAT shaped-charge jets (secondary pixel clusters, T3.3)
    this.slugs = [];     // HEAT surface slugs crawling up-slope (T3.3)
    this.crumblers = []; // HESH scab crumble zones — shed crumbs for ~1.6 s (T2.3)
    this.rain = [];      // RAINMAKER molten-rain zones (T4 leftovers)
    this._dbg = {};      // verification flags (dev/verify.py)
    this.timeScale = 1;
    this.power = opts.power != null ? opts.power : 300; // 0–420 (MAX 420, guide §5.12)
    this.shotsFired = 0;
    this.shotsTotal = 0;
    this.shotsUsed = 0;
    this.initialStructureCount = 0;
    this.roundKey = ROUNDS[opts.round] ? opts.round : 'AP_SOLID_SHOT';
    this.round = ROUNDS[this.roundKey]; // T3.2: any of 60 rounds via ?round=KEY
    this.fx = getRoundFx(this.roundKey, this.round);
    this.aim = { angle: opts.angle != null ? opts.angle : -0.24, mode: 'STRAIGHT', valid: true, warn: null, needPower: 0 };
    this.arcPoints = [];
    this.banner = { text: 'Unlimited shots - Core OK', kind: 'ok', visible: false };
    this.coreHit = false;
    this.camHold = 0;
    this.muzzle = { x: 9, y: 79 };
    this.scene = opts.scene || 'range';
    this.preview = !!opts.preview;               // T7 preview player: no follow-cam, no HUD
    this.previewCutaway = !!opts.previewCutaway; // SLOW preview passes fly in cutaway colors (§6.4)
    this.shotLog = [];   // View & playback history (T5.3)
    this.shotLimit = opts.shotLimit ?? null;     // campaign stage shot limit (rating flow)
    this.stage = opts.stage ?? null;             // campaign stage context
    this.onShotSettled = opts.onShotSettled || null;
    this.fortressUpgrades = opts.fortress || null; // T8.3 { roof, brace, core } levels 0..3
    this.buildScene(this.scene);
    this.initialStructureCount = this.structureCount();
    if (opts.angle == null) {
      if (this.scene === 'fortress') this.aim.angle = -0.07;
      else if (this.scene === 'angled') this.aim.angle = -0.12;
    }
    this.recomputeArc();
  }

  buildScene(scene) {
    const w = this.world;
    w.floorY = 84; // rig sits above the bottom HUD bar

    // T7 IMPACT PREVIEW scenes (ROUND FILE player, guide §3/§6.1): flat steel
    // column / 65° band floating in the void, fixed camera, no ground.
    if (scene === 'preview_flat') {
      w.floorY = 99;
      w.addBitmap(Array(86).fill('#####'), 128, 6, MAT.STEEL, { anchored: true });
      w.computeBodies();
      return;
    }
    if (scene === 'preview_angled') {
      w.floorY = 99;
      this.buildAngledPlate(w, 104, 77, 56, 5);
      w.computeBodies();
      return;
    }

    if (scene === 'angled') {
      // ANGLED 65° plate (guide §2.2/§6.3): armor convention — plate normal
      // 65° off the shot axis → surface runs 25° above horizontal, rising
      // right; "wide diagonal band, pale top surface, darker body beneath".
      this.buildAngledPlate(w, 104, 77, 56, 5);
      w.addBitmap(['###', '###', '###'], 4, 81, MAT.STEEL, { anchored: true });
      w.computeBodies();
      return;
    }

    if (scene === 'fortress') {
      // TEST YOUR FORTRESS (gp2 f1113, TASKS T8.3): pale grey/blue house, red
      // core block ground-floor centre, magenta accent column left, launcher
      // far left. Roof slab + 4-px walls + floor divider are anchored.
      const acc = w.addBitmap(Array(32).fill('###'), 142, 52, MAT.STEEL, { anchored: true });
      for (let j = 0; j < 32; j++) for (let i = 0; i < 3; i++) {
        const id = acc[j * 3 + i]; if (id >= 0) w.colOvr[id] = '#C24AA8'; // magenta accent column
      }
      w.addBitmap(Array(36).fill('####'), 150, 48, MAT.STEEL, { anchored: true });  // left wall (150..153, y 48..83)
      w.addBitmap(Array(36).fill('####'), 188, 48, MAT.STEEL, { anchored: true });  // right wall
      w.addBitmap(Array(2).fill('#'.repeat(42)), 150, 66, MAT.CONCRETE, { anchored: true }); // floor divider
      w.addBitmap(Array(4).fill('#'.repeat(52)), 145, 44, MAT.STEEL, { anchored: true });    // roof slab
      w.addBitmap(['####', '####', '####', '####'], 167, 74, MAT.CORE_RED, { anchored: true }); // red core block
      // T8.3 upgrades (bought with campaign coins, see Progress.buyFortUpgrade)
      const fu = this.fortressUpgrades || {};
      const roofL = Math.max(0, Math.min(3, fu.roof | 0));
      const braceL = Math.max(0, Math.min(3, fu.brace | 0));
      const coreL = Math.max(0, Math.min(3, fu.core | 0));
      if (roofL > 0) w.addBitmap(Array(roofL).fill('#'.repeat(52)), 145, 44 - roofL, MAT.STEEL, { anchored: true }); // roof plating
      if (braceL > 0) {
        const bh = 14 + braceL * 5;
        w.addBitmap(Array(bh).fill('##'), 146, 84 - bh, MAT.STEEL, { anchored: true }); // left buttress
        w.addBitmap(Array(bh).fill('##'), 194, 84 - bh, MAT.STEEL, { anchored: true }); // right buttress
      }
      if (coreL > 0) {
        const span = 6 + coreL * 2; // x 166-coreL .. 171+coreL
        w.addBitmap(Array(6).fill('#'.repeat(coreL)), 166 - coreL, 73, MAT.STEEL, { anchored: true }); // left plates
        w.addBitmap(Array(6).fill('#'.repeat(coreL)), 171 + 1, 73, MAT.STEEL, { anchored: true }); // right plates
        for (let l = 0; l < coreL; l++) {
          w.addBitmap(['#'.repeat(span)], 166 - coreL, 73 - l, MAT.STEEL, { anchored: true }); // top
          w.addBitmap(['#'.repeat(span)], 166 - coreL, 78 + l, MAT.STEEL, { anchored: true }); // bottom
        }
      }
      w.addBitmap(['###', '###', '###'], 4, 81, MAT.STEEL, { anchored: true }); // launcher
      w.computeBodies();
      return;
    }

    if (scene === 'sandbox') {
      // SANDBOX (T8.4): empty lot + launcher; the player places materials.
      w.floorY = 84;
      w.addBitmap(['###', '###', '###'], 4, 81, MAT.STEEL, { anchored: true });
      w.computeBodies();
      return;
    }

    if (scene === 'wall') {
      // SIX-MATERIAL TEST WALL (T2.1 acceptance): the same round fired at six
      // targets — concrete, solid steel, spaced steel, angled steel, brick
      // (with mortar courses), wood. All anchored (guide §6.6). 48 px tall
      // columns with 4–6 px gaps; concrete leads the row so flat shots can
      // reach it without hitting cover first (brittle-fracture test rig).
      const col = (n) => Array(48).fill('#'.repeat(n));
      w.addBitmap(col(6), 100, 22, MAT.CONCRETE, { anchored: true });       // concrete
      w.addBitmap(col(5), 112, 22, MAT.STEEL, { anchored: true });          // solid steel
      w.addBitmap(col(2), 124, 22, MAT.STEEL, { anchored: true });          // spaced: front plate
      w.addBitmap(col(2), 129, 22, MAT.STEEL, { anchored: true });          // spaced: rear plate (3 px gap)
      this.buildAngledPlate(w, 139, 66, 30, 5);                             // angled steel ramp
      w.addBitmap(col(6), 172, 22, (j) => (j % 4 === 3 ? MAT.CONCRETE : MAT.BRICK), { anchored: true }); // brick + mortar
      w.addBitmap(col(5), 184, 22, MAT.WOOD, { anchored: true });           // wood
      w.addBitmap(['###', '###', '###'], 4, 81, MAT.STEEL, { anchored: true });
      w.computeBodies();
      return;
    }

    // Segmented steel test plate — 5 px thick, 8 segments of 9 STEEL rows
    // separated by single orange BAND rows (guide §5.12, gp4 f1350).
    // ANCHORed in the test rig (guide §6.6: "anchored plates never
    // translate") — the slug perforates it and it stays standing.
    const colRows = [];
    for (let s = 0; s < 8; s++) {
      for (let j = 0; j < 9; j++) colRows.push('#####');
      if (s < 7) colRows.push('#####'); // band row (material via matFn)
    }
    w.addBitmap(colRows, 128, 5, (j) => (j % 10 === 9 ? MAT.BAND : MAT.STEEL), { anchored: true });

    // Wooden X-frame (dynamic, soft-body) on the ground
    const xf = [
      '#...#',
      '.#.#.',
      '..#..',
      '.#.#.',
      '#...#',
      '#...#',
      '.#.#.',
      '..#..',
      '.#.#.',
      '#...#',
    ];
    w.addBitmap(xf, 160, 74, MAT.WOOD);

    // Red-core target box
    w.addBitmap(['####', '####', '####', '####'], 178, 80, MAT.CORE_RED);

    // Launcher block
    w.addBitmap(['###', '###', '###'], 4, 81, MAT.STEEL, { anchored: true });

    w.computeBodies();
  }

  // Rotated-lattice thick plate for the ANGLED 65° test (guide §5.12).
  // Surface at 25° above horizontal (= 65° armor slope from the shot
  // normal), thick body, pale top surface row, anchored to the rig.
  buildAngledPlate(w, bx, by, len, thick) {
    const SLOPE = 25 * Math.PI / 180;
    const dx = Math.cos(SLOPE), dy = -Math.sin(SLOPE); // along surface, rising right
    const nx = Math.sin(SLOPE), ny = Math.cos(SLOPE);  // down into the plate body
    const ids = [];
    for (let i = 0; i < len; i++) {
      ids.push([]);
      for (let j = 0; j < thick; j++) {
        const id = w.addPixel(bx + dx * i + nx * j, by + dy * i + ny * j, MAT.STEEL, { anchored: true });
        if (j === 0) w.colOvr[id] = '#9FB2C2'; // pale top surface
        ids[i].push(id);
      }
    }
    for (let i = 0; i < len; i++) for (let j = 0; j < thick; j++) {
      if (i + 1 < len) w.addBond(ids[i][j], ids[i + 1][j], MAT.STEEL);
      if (j + 1 < thick) w.addBond(ids[i][j], ids[i][j + 1], MAT.STEEL);
      if (i + 1 < len && j + 1 < thick) {
        w.addBond(ids[i][j], ids[i + 1][j + 1], MAT.STEEL);
        w.addBond(ids[i + 1][j], ids[i][j + 1], MAT.STEEL);
      }
      if (i + 2 < len) w.addBond(ids[i][j], ids[i + 2][j], MAT.STEEL); // bending stiffness
    }
  }

  // Structural pixel count (excludes projectile + free debris) — campaign
  // destruction-quota goal tracking (T8.2).
  structureCount() {
    const w = this.world;
    let n = 0;
    for (let i = 0; i < w.count; i++) {
      if (!w.alive[i]) continue;
      const m = w.mat[i];
      if (m === MAT.STEEL || m === MAT.WOOD || m === MAT.CONCRETE || m === MAT.BRICK || m === MAT.CORE_RED) n++;
    }
    return n;
  }

  // Free-form placement for the SANDBOX mode (T8.4): drop a pixel on the 1-px
  // authoring lattice and auto-bond it to close neighbors (soft-body building).
  sandboxPlace(wx, wy, mat = MAT.STEEL) {
    const w = this.world;
    if (w.count >= w.cap - 8) return -1;
    const gx = Math.round(wx), gy = Math.round(wy);
    if (gy > w.floorY) return -1;
    const id = w.addPixel(gx, gy, mat, { anchored: false });
    const neighbors = [];
    for (let j = 0; j < w.count - 1; j++) {
      if (!w.alive[j] || w.mat[j] === MAT.PROJ) continue;
      const d = Math.hypot(w.x[j] - gx, w.y[j] - gy);
      if (d > 0.01 && d <= 1.15) neighbors.push(j);
    }
    for (const j of neighbors) w.addBond(id, j, mat);
    w.bodiesDirty = true;
    w.wake();
    w.computeBodies();
    return id;
  }

  // Switch scene/mode from the UI (campaign stage, practice modes, sandbox).
  setScene(scene, opts = {}) {
    this.scene = scene;
    this.stage = opts.stage ?? null;
    this.shotLimit = opts.shotLimit ?? null;
    if (opts.fortress !== undefined) this.fortressUpgrades = opts.fortress;
    this.world = new World();
    this.particles.length = 0;
    this.holeFire = null; this.fxRng = null;
    this.jets.length = 0;
    this.slugs.length = 0;
    this.crumblers.length = 0;
    this.rain.length = 0;
    this._dbg = {};
    this.projectile = null;
    this.coreHit = false;
    this.camHold = 0;
    this.shotsFired = 0;
    this.shotsTotal = 0;
    this.shotsUsed = 0;
    this.rng = mulberry32(this.baseSeed);
    this.banner = {
      text: this.shotLimit != null ? `Shots left ${this.shotLimit}/${this.shotLimit} - Core OK` : 'Unlimited shots - Core OK',
      kind: 'ok', visible: false,
    };
    this.renderer.cam.x = 106.5;
    this.renderer.cam.y = 49;
    this.renderer.cam.zoom = 1;
    this.aim.mode = opts.mode || (scene === 'range' ? 'STRAIGHT' : this.aim.mode);
    if (scene === 'fortress') this.aim.mode = 'STRAIGHT';
    this.buildScene(scene);
    this.initialStructureCount = this.structureCount();
    this.aim.angle = scene === 'fortress' ? -0.07 : (scene === 'angled' ? -0.12 : -0.24);
    this.setPower(300);
  }

  // ---------- aim phase (guide §5.12, gp4 aim HUD) ----------

  aimSpeed(power = this.power) {
    return this.aim.mode === 'STRAIGHT' ? 140 + power * 0.9 : 70 + power * 0.55;
  }

  setAimAngle(a) {
    const lim = this.aim.mode === 'STRAIGHT' ? [-0.35, 0.15] : [-1.35, 0.35];
    this.aim.angle = Math.max(lim[0], Math.min(lim[1], a));
    this.recomputeArc();
  }

  toggleMode() {
    this.aim.mode = this.aim.mode === 'STRAIGHT' ? 'ARC' : 'STRAIGHT';
    this.aim.angle = this.aim.mode === 'ARC' ? -0.7 : -0.10;
    this.recomputeArc();
  }

  setPower(p) {
    this.power = Math.max(0, Math.min(420, p));
    this.recomputeArc();
  }

  // Sample the ballistic arc; classify validity (green) or the red warning
  // chips NEEDS MORE POWER <n> / HITS COVER FIRST (gp4 rule: red = invalid).
  recomputeArc() {
    const w = this.world;
    w.rebuildHash();
    this.arcPoints = [];
    const res = this.sampleArc(this.power, this.aim.angle, true);
    this.arcPoints = res.points;
    if (res.hitPixel >= 0) {
      // contact beyond the column's far face = you cleared the target into cover
      if (res.hitX > 136 && w.mat[res.hitPixel] !== MAT.CORE_RED) {
        this.aim.valid = false; this.aim.warn = 'HITS COVER FIRST';
      } else {
        this.aim.valid = true; this.aim.warn = null;
      }
    } else {
      // landed short — find the minimum power that reaches anything
      this.aim.valid = false;
      let need = 0;
      for (let p = Math.min(420, this.power + 5); p <= 420; p += 5) {
        if (this.sampleArc(p, this.aim.angle, false).hitPixel) { need = p; break; }
      }
      this.aim.needPower = need || 420;
      this.aim.warn = `NEEDS MORE POWER ${this.aim.needPower}`;
    }
  }

  sampleArc(power, angle, collect) {
    const w = this.world;
    let x = this.muzzle.x, y = this.muzzle.y;
    let vx = Math.cos(angle) * this.aimSpeed(power);
    let vy = Math.sin(angle) * this.aimSpeed(power);
    const dt = 1 / 60;
    const points = [];
    for (let s = 0; s < 260; s++) {
      x += vx * dt; y += vy * dt; vy += G * dt;
      if (collect && s % 2 === 0) points.push([x, y]);
      let hit = -1;
      w.query(x, y, 0.9, (j) => { hit = j; return true; });
      if (hit >= 0) return { points, hitPixel: hit, hitX: x };
      if (y >= w.floorY) return { points, hitPixel: -1, hitX: x }; // ground = short
      if (x > 220) return { points, hitPixel: -1, hitX: x };
    }
    return { points, hitPixel: -1, hitX: x };
  }

  // A shot is resolved when there is no projectile, or the projectile reached
  // a terminal phase AND its aftermath hold (in-flight bar / Finish active,
  // banner SMASHING) has expired (T5.3).
  shotResolved() {
    if (!this.projectile) return true;
    const ph = this.projectile.phase;
    const term = ph === 'LODGED' || ph === 'SPENT' || ph === 'DETONATED';
    return term && (this.projectile.aftermath || 0) <= 0;
  }

  canFire() {
    if (!this.aim.valid) return false;
    return this.shotResolved();
  }

  // Arc/chip stay visible while aiming (incl. invalid states) — hidden only in flight.
  canFireOrWarn() {
    return this.shotResolved();
  }

  // In-flight bar visibility (T5.3): shown while the shot is live or in its
  // aftermath hold; hidden once the aim UI returns.
  inFlightActive() {
    return !!this.projectile && !this.shotResolved();
  }

  // ---------- projectile (guide §5.5) ----------

  fire(useReplaySeed = false) {
    if (!this.canFire()) return false;
    const w = this.world;
    w.wake(); // firing always wakes the sim
    // Determinism: every shot gets its own seeded PRNG stream (replays
    // reproduce the same shot from a fresh scene).
    const shotSeed = (useReplaySeed && this._replaySeed != null)
      ? this._replaySeed
      : ((this.baseSeed + this.shotsTotal * 7919) >>> 0);
    this._replaySeed = null;
    this.shotSeed = shotSeed;
    this.rng = mulberry32(shotSeed);
    this.shotsTotal++;
    const r = this.round;
    const v = this.aimSpeed() * r.speedMul;
    const a = this.aim.angle;
    const arch = ARCHETYPES[r.archetype] || ARCHETYPES.ap;
    const projInvMass = 1 / (15 * (r.massMul || 1)); // WEIGHT bar scales the slug's mass (T3.3)
    // 3-row rounds (ANVIL, QUAKE, FOUNDATION_BREAKER) sit one pixel higher so
    // their bottom row clears the launcher floor at the muzzle.
    const yOff = r.rows >= 3 ? -1 : 0;
    const ids = [];
    for (let c = 0; c < r.cols; c++) for (let rr = 0; rr < r.rows; rr++) {
      const id = w.addPixel(this.muzzle.x - c, this.muzzle.y + rr + yOff, MAT.PROJ, { invMass: projInvMass });
      w.colOvr[id] = c === r.cols - 1 ? r.inFlight.rear : r.inFlight.body; // rear = leftmost
      ids.push(id);
    }
    for (let c = 0; c < r.cols; c++) for (let rr = 0; rr < r.rows; rr++) {
      const p0 = ids[c * r.rows + rr];
      if (c + 1 < r.cols) w.addBond(p0, ids[(c + 1) * r.rows + rr], MAT.PROJ);
      if (rr + 1 < r.rows) w.addBond(p0, ids[c * r.rows + rr + 1], MAT.PROJ);
      if (c + 1 < r.cols && rr + 1 < r.rows) w.addBond(p0, ids[(c + 1) * r.rows + rr + 1], MAT.PROJ);
    }
    for (const id of ids) {
      w.ox[id] = w.x[id] - Math.cos(a) * v * SUB_DT;
      w.oy[id] = w.y[id] - Math.sin(a) * v * SUB_DT;
    }
    // SLOW preview passes fly in the card's cutaway configuration from launch
    // (guide §6.4/§6.6 rule 8) — RT passes fly the compact in-flight sprite.
    if (this.previewCutaway) {
      const parts = r.cutaway?.parts || [];
      for (let c = 0; c < r.cols; c++) for (let rr = 0; rr < r.rows; rr++) {
        const id = ids[c * r.rows + rr];
        const part = parts.length ? parts[(c + rr) % parts.length] : null;
        if (part) w.colOvr[id] = part[1];
      }
    }
    this.projectile = {
      pixels: ids, phase: 'IN_FLIGHT', swapped: this.previewCutaway, ricCd: 0, contactX: 0, contactY: 0,
      arch, splitDone: false, sabotDone: false, burnT: 0, jetFired: false,
      scabDone: false, consumeAcc: 0, entryCos: 1, fireX: this.muzzle.x,
      artAngle: a, // shell-art orientation (renderer follows the flight line)
      destroyedTotal: 0, aftermath: 0, _finished: false, _settled: false,
    };
    // Muzzle flash (video: warm gold burst + flash at the barrel mouth). Uses a
    // separate PRNG stream so the shot's simulation rolls stay unchanged.
    {
      const simRng = this.rng;
      this.rng = mulberry32((shotSeed ^ 0x9e3779b9) >>> 0);
      this.particles.push({ type: 'fireball', x: this.muzzle.x + 2.2, y: this.muzzle.y, life: 0.12, maxLife: 0.12, r: 1.2 });
      this.spawnStarburst(this.muzzle.x + 2.2, this.muzzle.y, 9, '#FFD24A', 130);
      this.spawnSparks(this.muzzle.x + 2.2, this.muzzle.y, 9, Math.cos(a), Math.sin(a), 150, '#FFD24A');
      this.rng = simRng;
    }
    this.shotsFired++;
    this.shotsUsed++;
    this.banner = { text: '', kind: 'ok', visible: false };
    this._dbg.sparkScale = this.fx.sparkScale;
    return true;
  }

  // Round swap from the ARMORY modal (gp4 round-swap loop): new round loads →
  // FIRE again, arc refreshed.
  selectRound(key) {
    if (!ROUNDS[key]) return false;
    this.roundKey = key;
    this.round = ROUNDS[key];
    this.fx = getRoundFx(key, this.round);
    this.shotsFired = 0;
    if (!this.projectile || this.shotResolved()) { this.projectile = null; this.camHold = 0; }
    this.recomputeArc();
    return true;
  }

  // ---------- T5.3 in-flight bar actions ----------

  // Terminal bookkeeping: called once when a shot reaches SPENT / LODGED /
  // DETONATED. Starts the aftermath hold, logs the shot for View & playback.
  finishShot(p, immediate = false) {
    if (p._finished) return;
    p._finished = true;
    p.aftermath = immediate || this.preview ? 0 : 1.4;
    this.camHold = Math.max(this.camHold, 1.4);
    this._dbg.lastDestroyed = p.destroyedTotal || 0;
    const log = {
      round: this.roundKey, roundName: this.round.name, power: this.power,
      angle: this.aim.angle, mode: this.aim.mode, seed: this.shotSeed,
      phase: p.phase, destroyed: p.destroyedTotal || 0, coreHit: this.coreHit,
      destroyedAny: (p.destroyedTotal || 0) > 0,
    };
    this.shotLog.push(log);
    if (this.shotLog.length > 16) this.shotLog.shift();
    this.lastShot = log;
    if (!this.coreHit) this.banner = { text: 'SMASHING! - Next shot soon', kind: 'ok', visible: true };
    if (p.aftermath <= 0) this.settleShot(p);
  }

  // End of aftermath: aim UI returns, banner reverts to the idle text.
  settleShot(p) {
    if (p._settled) return;
    p._settled = true;
    if (!this.coreHit) {
      const text = this.shotLimit != null
        ? `Shots left ${Math.max(0, this.shotLimit - this.shotsUsed)}/${this.shotLimit} - Core OK`
        : 'Unlimited shots - Core OK';
      this.banner = { text, kind: 'ok', visible: true };
    }
    if (this.onShotSettled) this.onShotSettled(p, this.lastShot);
  }

  updateAftermath(dt) {
    const p = this.projectile;
    if (!p || !p._finished || p._settled) return;
    if (p.aftermath > 0) {
      p.aftermath -= dt;
      if (p.aftermath <= 0) { p.aftermath = 0; this.settleShot(p); }
    }
  }

  // Skip: fast-forward the live shot to its terminal phase (T5.3 in-flight bar).
  skipShot() {
    const p = this.projectile;
    if (!p || p._settled) return;
    if (p._finished) { p.aftermath = 0; this.settleShot(p); return; }
    for (let k = 0; k < 240 * 8; k++) {
      this.update(SUB_DT);
      if (p._finished) break;
    }
    if (!p._finished) {
      if (p.phase !== 'DETONATED') p.phase = 'SPENT';
      this.finishShot(p, true);
    }
    p.aftermath = 0;
    this.settleShot(p);
  }

  // Finish (yellow): active during aftermath — ends the current shot now,
  // skips the remaining hold and returns to the aim UI.
  finishNow() {
    const p = this.projectile;
    if (!p) return;
    if (!p._finished) {
      if (p.phase === 'IN_FLIGHT' || p.phase === 'PENETRATING' || p.phase === 'PERFORATED' || p.phase === 'RICOCHET' || p.phase === 'DEFLECTED') {
        p.phase = p.phase === 'PENETRATING' ? 'LODGED' : 'SPENT';
      }
      this.finishShot(p, true);
    }
    p.aftermath = 0;
    this.settleShot(p);
  }

  // View & playback replay: deterministic re-run of a logged shot from a clean
  // scene with the stored seed/round/aim/power.
  replayShot(log) {
    if (!log || !ROUNDS[log.round]) return false;
    this.resetScene();
    this.selectRound(log.round);
    this.aim.mode = log.mode || 'STRAIGHT';
    this.aim.angle = log.angle;
    this.setPower(log.power);
    this._replaySeed = log.seed;
    const ok = this.fire(true);
    this._dbg.replayed = ok ? 1 : 0;
    return ok;
  }

  update(dt) {
    this.world.step(dt);
    this.updateProjectile(dt);
    this.updateJets(dt);
    this.updateSlugs(dt);
    this.updateCrumblers(dt);
    this.updateRain(dt);
    this.updateParticles(dt);
    this.updateAftermath(dt);
    this.updateCamera(dt);
    this.consumeEvents();
    if ((this._ignTick = (this._ignTick || 0) + 1) % 20 === 0) this.updateWoodFire(dt * 20);
    if (this._ignTick % 10 === 0) this.updateSmolderEmbers();
  }

  // Smolder phase FX (guide §5.7, gp2 f2050–3592): while the scar flickers,
  // an occasional ember lifts off the still-warm pixels and drifts up.
  updateSmolderEmbers() {
    const w = this.world;
    for (let i = 0; i < w.count; i += 7) { // strided scan — cheap, full coverage over time
      if (!w.alive[i] || w.smolder[i] <= 0) continue;
      if (this.rng() < 0.012) this.spawnEmber(w.x[i], w.y[i]);
    }
  }

  // World events → FX (guide §5.8). Destroyed pixels seed embers, smoke,
  // and molten drips; wood bond-breaks shed chips later (T4.1).
  consumeEvents() {
    for (const ev of this.world.drainEvents()) {
      if (ev.type === 'rubble') { // brittle cone shed (T2.3): tumbling chips + dust
        this._dbg.rubble = (this._dbg.rubble || 0) + 1;
        this.spawnChips(ev.x, ev.y, ev.mat);
        this.spawnDust(ev.x, ev.y);
        if (this.rng() < 0.4) this.spawnSmoke(ev.x, ev.y);
        continue;
      }
      if (ev.type === 'crumble') { // HESH scab crumb — small dust puff only
        if (this.rng() < 0.5) this.spawnDust(ev.x, ev.y);
        continue;
      }
      // T4 leftovers: wood splits into splinters/chips; steel/concrete bond
      // breaks shed light dust. Throttled to respect the 900-particle budget.
      if (ev.type === 'bondBreak') {
        if (ev.mat === MAT.WOOD) {
          if (this.rng() < 0.5 && this.particles.length < 480) {
            this.spawnChips(ev.x, ev.y, MAT.WOOD, 1);
            if (this.rng() < 0.35) this.spawnDust(ev.x, ev.y);
          }
        } else if (this.rng() < 0.2 && this.particles.length < 600) {
          this.spawnDust(ev.x, ev.y);
        }
        continue;
      }
      if (ev.type !== 'destroyed') continue;
      const roll = this.rng();
      if (roll < 0.35) this.spawnEmber(ev.x, ev.y);
      else if (roll < 0.55) this.spawnSmoke(ev.x, ev.y);
      if (this.rng() < 0.2) this.spawnMolten(ev.x, ev.y);
    }
  }

  // Wood ignition + charring (guide §5.7): sustained heat chars the pixel
  // (progressively darker override) and sheds small flame licks.
  updateWoodFire(dt) {
    const w = this.world;
    for (let i = 0; i < w.count; i++) {
      if (!w.alive[i] || w.mat[i] !== MAT.WOOD) continue;
      const t = w.temp[i];
      if (t > 420) {
        w.colOvr[i] = '#3C2214'; // fully charred
        if (this.rng() < 0.5) this.spawnFlame(w.x[i], w.y[i]);
        w.temp[i] -= 30; // burning consumes heat
      } else if (t > 280) {
        w.colOvr[i] = '#7A4A28'; // scorching
        if (this.rng() < 0.15) this.spawnFlame(w.x[i], w.y[i]);
      }
    }
  }

  resetScene() {
    this.world = new World();
    this.particles.length = 0;
    this.holeFire = null; this.fxRng = null;
    this.jets.length = 0;
    this.slugs.length = 0;
    this.crumblers.length = 0;
    this.rain.length = 0;
    this._dbg = {};
    this.projectile = null;
    this.coreHit = false;
    this.camHold = 0;
    this.shotsFired = 0;
    this.shotsTotal = 0;
    this.shotsUsed = 0;
    this.rng = mulberry32(this.baseSeed);
    this.banner = {
      text: this.shotLimit != null ? `Shots left ${this.shotLimit}/${this.shotLimit} - Core OK` : 'Unlimited shots - Core OK',
      kind: 'ok', visible: false,
    };
    this.renderer.cam.x = 106.5;
    this.renderer.cam.y = 49;
    this.renderer.cam.zoom = 1;
    this.buildScene(this.scene);
    this.initialStructureCount = this.structureCount();
    this.recomputeArc();
  }

  projStats() {
    const w = this.world, p = this.projectile;
    let cx = 0, cy = 0, cvx = 0, cvy = 0;
    for (const id of p.pixels) {
      cx += w.x[id]; cy += w.y[id];
      cvx += w.x[id] - w.ox[id]; cvy += w.y[id] - w.oy[id];
    }
    const n = p.pixels.length;
    if (!n) { // shell consumed (HE detonation) — hold the blast site, never NaN
      return { x: p.blastX ?? p.contactX ?? 106, y: p.blastY ?? p.contactY ?? 40, vx: 0, vy: 0 };
    }
    return { x: cx / n, y: cy / n, vx: cvx / n / SUB_DT, vy: cvy / n / SUB_DT };
  }

  updateProjectile(dt) {
    const p = this.projectile;
    if (!p || p.phase === 'SPENT' || p.phase === 'LODGED' || p.phase === 'DETONATED') return;
    const w = this.world;
    if (p.ricCd > 0) p.ricCd -= dt;

    const s = this.projStats();
    const speed = Math.hypot(s.vx, s.vy);
    const dirX = s.vx / (speed || 1), dirY = s.vy / (speed || 1);
    if (p.phase === 'IN_FLIGHT') p.artAngle = Math.atan2(dirY, dirX); // shell art aligns with flight

    // flight trail — continuous blue-white streak behind the slug,
    // ~500 screen px (≈42 world px) of fade (guide §5.8, gp4 f1520)
    if (!p.trail) p.trail = [];
    const tl = p.trail, last = tl[tl.length - 1];
    if (!last || Math.hypot(s.x - last[0], s.y - last[1]) > 1.2) {
      tl.push([s.x, s.y]);
      let len = 0;
      for (let i = tl.length - 1; i > 0; i--) {
        len += Math.hypot(tl[i][0] - tl[i - 1][0], tl[i][1] - tl[i - 1][1]);
        if (len > 26) { tl.splice(0, i); break; } // video: spark chain ~2–3 shell lengths
      }
    }

    // SPLITTER — capsule separates into two halves at a fixed world position
    // (p20 f1714: same spot in RT and SLOW). Mid bonds break; halves drift apart.
    if (p.arch.splitInFlight && !p.splitDone && p.phase === 'IN_FLIGHT'
        && s.x - p.fireX > 30) {
      p.splitDone = true;
      const r = this.round, cMid = Math.floor(r.cols / 2);
      for (let b = 0; b < w.bondCount; b++) {
        if (!w.bAlive[b]) continue;
        const ia = p.pixels.indexOf(w.bA[b]), ib = p.pixels.indexOf(w.bB[b]);
        if (ia < 0 || ib < 0) continue;
        const ca = Math.floor(ia / r.rows), cb = Math.floor(ib / r.rows);
        if ((ca < cMid) !== (cb < cMid)) w.bAlive[b] = 0; // sever across the mid copper band
      }
      for (let i = 0; i < p.pixels.length; i++) {
        const id = p.pixels[i], c = Math.floor(i / r.rows);
        const k = c < cMid ? 1.06 : 0.94; // front half pulls ahead, rear lags (p20)
        w.ox[id] = w.x[id] - (w.x[id] - w.ox[id]) * k;
        w.oy[id] += (c < cMid ? -0.008 : 0.008); // slight vertical divergence
      }
      this._dbg.split = true;
    }

    // RAINMAKER airburst (T4 leftovers): burst in the air a short distance
    // before the target surface — fireball + radial blast, then a wide
    // molten-rain shower pours down onto the structure below.
    if (p.arch.airburst && !p.airburstDone && p.phase === 'IN_FLIGHT') {
      let near = false;
      for (let d = 1; d < BLAST.airDist && !near; d += 1.5) {
        w.query(s.x + dirX * d, s.y + dirY * d, 1.0, (j) => {
          if (w.mat[j] !== MAT.PROJ) { near = true; return true; }
          return false;
        });
      }
      if (near) {
        this.airburstDetonate(p, s.x + dirX * 2, s.y + dirY * 2, dirX, dirY);
        return;
      }
    }

    // CUTAWAY_SWAP — distance-locked raycast ahead (§4, ~15–20 RT frames)
    if (!p.swapped && p.phase === 'IN_FLIGHT') {
      let near = false;
      for (let d = 2; d < SWAP_DIST && !near; d += 2) {
        w.query(s.x + dirX * d, s.y + dirY * d, 1.0, (j) => {
          if (w.mat[j] !== MAT.PROJ) { near = true; return true; }
          return false;
        });
      }
      if (near) {
        p.swapped = true;
        const r = this.round;
        for (let c = 0; c < r.cols; c++) for (let rr = 0; rr < r.rows; rr++) {
          const id = p.pixels[c * r.rows + rr];
          w.colOvr[id] = c === 0 ? r.cutaway.nose : r.cutaway.body; // nose = leading edge
        }
        // APDS sabot discard — filmed BOTH ways (attached vs detached pre-contact,
        // p6/p7), so it's a coin flip at the swap (§T3.3).
        if (p.arch.sabotDiscard && !p.sabotDone && this.rng() < 0.5) {
          p.sabotDone = true;
          const rr = r.rows, rearCols = [r.cols - 1];
          for (const c of rearCols) for (let k = 0; k < rr; k++) {
            const idx = c * rr + k, id = p.pixels[idx];
            if (id == null || !w.alive[id]) continue;
            w.mat[id] = MAT.DEBRIS;
            w.invMass[id] = 1;
            w.ox[id] = w.x[id] - (w.x[id] - w.ox[id]) * 0.7;   // petals fall behind
            w.oy[id] = w.y[id] - (w.y[id] - w.oy[id]) * 0.7 - 0.06; // drift up-left
            w.breakBondsOf(id);
            p.pixels.splice(p.pixels.indexOf(id), 1);
          }
          this._dbg.sabotDiscarded = true;
        }
      }
    }

    // contact + penetration — pass 1: find contacts, accumulate the
    // surface normal; pass 2: apply damage scaled by the NORMAL component
    // of the impact (glancing hits gouge shallow, head-on hits dig deep).
    let contacting = false, hitCore = false, normalX = 0, normalY = 0, contactN = 0, destroyedThisTick = 0;
    const contacts = this._contacts || (this._contacts = []);
    contacts.length = 0;
    for (const id of p.pixels) {
      let hitId = -1;
      w.query(w.x[id], w.y[id], 1.1, (j) => {
        if (w.mat[j] === MAT.PROJ) return false;
        hitId = j; return true;
      });
      if (hitId < 0) continue;
      contacts.push(id, hitId);
      contacting = true;
      if (w.mat[hitId] === MAT.CORE_RED) hitCore = true;
      normalX += w.x[id] - w.x[hitId]; normalY += w.y[id] - w.y[hitId]; contactN++;
    }
    const nlPre = Math.hypot(normalX, normalY);
    const cosImpact = (contactN > 0 && nlPre > contactN * 0.3)
      ? Math.abs(dirX * (normalX / nlPre) + dirY * (normalY / nlPre)) : 1;
    const graze = Math.max(0.3, cosImpact); // §5.9: gouge vs crater regime

    // First-contact KE dump runs BEFORE the first damage tick — a soft slug
    // must never get a full-speed tick against the face (p14–p21: it squashes
    // on the spot, it does not burst through at flight speed).
    if (contacting && p.phase === 'IN_FLIGHT' && p.arch.brakeOnContact) {
      const k = 1 - p.arch.brakeOnContact;
      for (const pid of p.pixels) {
        w.ox[pid] = w.x[pid] - (w.x[pid] - w.ox[pid]) * k;
        w.oy[pid] = w.y[pid] - (w.y[pid] - w.oy[pid]) * k;
      }
    }
    const speedD = contacting && p.phase === 'IN_FLIGHT' && p.arch.brakeOnContact
      ? speed * (1 - p.arch.brakeOnContact) : speed;

    for (let c = 0; c < contacts.length; c += 2) {
      const id = contacts[c], hitId = contacts[c + 1];
      // Damage runs while contacting in ANY phase — a ricochet's grind
      // keeps gouging the slope (guide §6.3 gouge scar); ricCd only gates
      // re-triggering the ricochet check itself.
      {
        // T2.2 + T3.2: the card's 6-material effectiveness bars scale damage.
        // A glancing hit reads the ANGLED STEEL bar, square hits the STEEL bar.
        const mats = this.round.materials;
        const m = w.mat[hitId];
        let bar = 1;
        if (m === MAT.STEEL || m === MAT.BAND) bar = (cosImpact < 0.6 ? mats.angled : mats.steel) / 5;
        else if (m === MAT.WOOD) bar = mats.wood / 5;
        else if (m === MAT.CONCRETE) bar = mats.concrete / 5;
        else if (m === MAT.BRICK) bar = mats.brick / 5;
        else if (m === MAT.CORE_RED) bar = mats.steel / 5;
        const dmg = speedD * 0.042 * this.round.dmgMul * graze * p.arch.dmgScale * bar;
        const heat = speedD * 2.2 * (p.arch.heatJet ? 3 : 1); // HEAT burns far hotter (p22)
        const destroyed = w.damageAt(w.x[id], w.y[id], p.arch.dmgRadius, dmg, heat, dirX, dirY, speedD * 0.3);
        destroyedThisTick += destroyed;
        // T4 leftovers: per-round spark-burst scale (compact soft bloom vs
        // massive golden HEAT starburst — gp4 f1650–1709 vs f2258–2310).
        const fx = this.fx;
        const sparkN = Math.max(1, Math.round((destroyed > 0 ? destroyed * 3 : 1) * fx.sparkScale));
        const sparkCol = fx.gold ? (this.rng() < 0.55 ? '#FFD24A' : '#FFE268') : null;
        this.spawnSparks(w.x[id], w.y[id], sparkN, dirX, dirY, speed * (0.7 + 0.25 * fx.sparkScale), sparkCol);
        if (destroyed > 0) {
          for (const pid of p.pixels) { // KE loss per destroyed pixel
            w.ox[pid] += (w.x[pid] - w.ox[pid]) * 0.012 * destroyed;
            w.oy[pid] += (w.y[pid] - w.oy[pid]) * 0.012 * destroyed;
          }
        } else if (this.rng() < 0.3) {
          this.spawnFilament(w.x[hitId], w.y[hitId], -dirX, -dirY); // dendritic entry sparks
        }
      }
    }

    if (hitCore && !this.coreHit) {
      this.coreHit = true;
      this.banner = { text: 'CORE DESTROYED', kind: 'bad', visible: true };
    }

    if (contacting) {
      if (p.phase === 'IN_FLIGHT') {
        p.phase = 'PENETRATING';
        p.contactX = s.x; p.contactY = s.y;
        p.contactT = 0;      // age of contact — ricochet is an entry-face phenomenon
        p.destroyedTotal = 0; // material carved — a perforator can never ricochet
        p.entryCos = cosImpact; // 1 = square hit, ~0.4 = 65° slope (drives HEAT jet vs slug)
        p.entryDirX = dirX; p.entryDirY = dirY; // shot line at impact — the HEAT
        // jet must fire along THIS, not the velocity after 0.7s of braking
        // (brake kills vx while gravity keeps adding vy → jet would fire down).
        p.nAccX = 0; p.nAccY = 0;
        // Cap/jacket crush stage (guide §5.5, p02): capped rounds flash twice —
        // a small spark puff as the soft cap flattens, then the hard core engages.
        if (!p.capCrushed && (this.round.cutaway?.parts || []).some((q) => q[0] === 'cap' || q[0] === 'tip')) {
          p.capCrushed = true;
          p.capT = 0.03;
          this.spawnSparks(p.contactX, p.contactY, 5, dirX, dirY, speed * 0.35, '#FFD9A0');
          this._dbg.capCrush = (this._dbg.capCrush || 0) + 1;
        }
        this.onContactEntry(p, s, speed, dirX, dirY);
        if (p.phase === 'DETONATED') return; // HE consumed itself in the blast
        if (!this.coreHit) this.banner = { text: 'SMASHING! - Next shot soon', kind: 'ok', visible: true };
      }
      p.contactT = (p.contactT || 0) + dt;
      if (p.capT > 0) {
        p.capT -= dt;
        if (p.capT <= 0) { // second flash: hard core engages
          this.spawnSparks(p.contactX, p.contactY, 8, p.entryDirX, p.entryDirY, speed * 0.5, null);
          this.spawnFilament(p.contactX, p.contactY, -p.entryDirX, -p.entryDirY);
          this._dbg.capCrush = (this._dbg.capCrush || 0) + 1;
        }
      }
      p.destroyedTotal = (p.destroyedTotal || 0) + destroyedThisTick;
      // Entry-angle estimate converges over the first ~0.12 s of contact: a
      // 1-row dart's first tick only touches one quantized pixel (noisy
      // normal), but as the face embeds several contacts average out to the
      // true surface normal. Flat plate → ~1 (jet); 65° band → ~cos65 (slug).
      if (p.phase === 'PENETRATING' && p.contactT < 0.12 && contactN > 0) {
        p.nAccX = (p.nAccX || 0) + normalX;
        p.nAccY = (p.nAccY || 0) + normalY;
        const nla = Math.hypot(p.nAccX, p.nAccY);
        if (nla > 0.01) {
          const accCos = Math.abs(p.entryDirX * (p.nAccX / nla) + p.entryDirY * (p.nAccY / nla));
          p.entryCos = Math.max(p.entryCos, accCos);
        }
      }

      // Soft families + HEAT keep braking while the material RESISTS them —
      // the squash / burn-in-place deceleration filmed across p14–p25. The
      // brake is strong (a filmed splat stops 300+ px/s within ~2 px) but only
      // applies when the round failed to destroy anything this tick: a heavy
      // soft shot plowing brick keeps going, a soft nose on steel stalls.
      if (p.arch.brakeOnContact && contactN > 0 && destroyedThisTick === 0) {
        const k = Math.max(0.08, 1 - p.arch.brakeOnContact * dt * 38);
        for (const pid of p.pixels) {
          w.ox[pid] = w.x[pid] - (w.x[pid] - w.ox[pid]) * k;
          w.oy[pid] = w.y[pid] - (w.y[pid] - w.oy[pid]) * k;
        }
      }

      // HEAT shaped charge (p22–p25): dart brakes to a stop and BURNS in
      // place; after jetDelay the jet fires on square hits, else an up-slope
      // surface slug forms on the 65° band.
      if (p.arch.heatJet && p.phase === 'PENETRATING') {
        p.burnT += dt;
        w.heatAt(p.contactX, p.contactY, 2.2, 2600 * dt); // sustained white-hot burn
        if (this.rng() < 0.35) this.spawnMolten(p.contactX, p.contactY + 0.5);
        if (!p.jetFired && p.burnT >= (this.round.jetDelay ?? 0.55)) {
          p.jetFired = true;
          if (p.entryCos > 0.45) { this.fireJet(p, p.entryDirX, p.entryDirY); this._dbg.jet = 'jet'; }
          else { this.spawnSlug(p, normalX, normalY); this._dbg.jet = 'slug'; }
        }
      }
      // APHE hybrid — burst inside the material once it slows (or at exit, below)
      if (p.arch.detonateInside && p.phase === 'PENETRATING' && speed < 55) {
        this.detonate(p, s.x, s.y, BLAST.hybridRadius, BLAST.hybridDmg, BLAST.hybridVaporR);
        return;
      }
      // Soft family self-consume — nose pixels burn off into hot debris
      // (squash/mushroom/petal consumption filmed p14–p21).
      if (p.arch.selfConsume > 0 && p.phase === 'PENETRATING') {
        p.consumeAcc += dt * p.arch.selfConsume;
        if (p.consumeAcc > 0.06 && p.pixels.length > 1) {
          p.consumeAcc = 0;
          let best = -1, bestDot = -Infinity;
          for (const pid of p.pixels) {
            const d = (w.x[pid] - s.x) * dirX + (w.y[pid] - s.y) * dirY;
            if (d > bestDot) { bestDot = d; best = pid; }
          }
          if (best >= 0) {
            w.mat[best] = MAT.DEBRIS; w.invMass[best] = 1; w.temp[best] = 1300;
            w.breakBondsOf(best);
            p.pixels.splice(p.pixels.indexOf(best), 1);
          }
        }
      }
      // ricochet check: truly glancing ENTRY impact only (guide §6.3 — 65°
      // regime); head-on perforation must never trigger it. Guards:
      // normals must be coherent (nl/contactN high — inside the plate they
      // cancel into noise) and the plate must actually be resisting (a
      // projectile that has already carved >2 px is perforating, and at
      // the exit face rim contact fakes a "glancing" vertical normal).
      if (p.arch.canRicochet && p.phase === 'PENETRATING' && p.ricCd <= 0 && contactN > 0 && speed > 80
          && p.destroyedTotal <= 2) {
        const nl = Math.hypot(normalX, normalY) || 1;
        if (nl > contactN * 0.6) {
          const nx = normalX / nl, ny = normalY / nl;
          const cosImpact = Math.abs(dirX * nx + dirY * ny);
          if (cosImpact < Math.cos(65 * Math.PI / 180)) {
            p.phase = 'RICOCHET';
            p.ricCd = 0.3;
            const dot = dirX * nx + dirY * ny;
            const k = p.arch.reflectMul ?? 0.55; // BANKSHOT keeps 0.78 (p12)
            const rvx = (dirX - 2 * dot * nx) * speed * k;
            const rvy = (dirY - 2 * dot * ny) * speed * k;
            for (const pid of p.pixels) {
              w.ox[pid] = w.x[pid] - rvx * SUB_DT;
              w.oy[pid] = w.y[pid] - rvy * SUB_DT;
            }
            this.spawnFireball(s.x, s.y);
            for (let i = 0; i < 3; i++) this.spawnFilament(s.x, s.y, -ny, nx);
            this.spawnSparks(s.x, s.y, 24, rvx / (speed || 1), rvy / (speed || 1), speed);
          }
        }
      }

      // SOFT family on the 65° slope: once the squash has dumped the speed,
      // the remnant deflects UP-SLOPE as a white-hot comet (p14–p21 filmed).
      if (p.arch.deflectRemnant && p.phase === 'PENETRATING' && speed < 45
          && p.entryCos < 0.6 && p.contactT > 0.08) {
        p.phase = 'DEFLECTED';
        const nl = Math.hypot(normalX, normalY) || 1;
        let tx = -(normalY / nl), ty = normalX / nl;  // plate tangent
        if (ty > 0) { tx = -tx; ty = -ty; }            // choose UP-slope
        const v = Math.max(speed * 0.7, 55);
        for (const pid of p.pixels) {
          w.ox[pid] = w.x[pid] - tx * v * SUB_DT;
          w.oy[pid] = w.y[pid] - ty * v * SUB_DT;
          w.temp[pid] = 1400; // white-hot comet remnant
        }
        this.spawnSparks(s.x, s.y, 18, tx, ty, v);
        this._dbg.deflected = true;
      }

      // Chevron scoring (T2.3, guide §5.9): a grinding ricochet carves
      // V-shaped score marks into the slope every ~2.5 px of slide — the
      // filmed "chevron gouge" texture along the ricochet path.
      if ((p.phase === 'RICOCHET' || p.phase === 'DEFLECTED') && contactN > 0) {
        p.scoreAcc = (p.scoreAcc || 0) + speed * dt;
        if (p.scoreAcc > 2.5) {
          p.scoreAcc = 0;
          // Score at the mean CONTACT point (on the plate skin), not the
          // projectile center — the slug rides ~1 px above the surface.
          const hx = s.x - normalX / contactN, hy = s.y - normalY / contactN;
          w.scoreChevron(hx, hy, dirX, dirY);
          this._dbg.chevrons = (this._dbg.chevrons || 0) + 1;
        }
      }

      // ANVIL flat: the heavy block compresses, then REBOUNDS backward (p21 f1620+).
      if (p.arch.rebound && p.phase === 'PENETRATING' && speed < 40
          && p.entryCos > 0.8 && p.contactT > 0.10) {
        p.phase = 'DEFLECTED';
        for (const pid of p.pixels) {
          w.ox[pid] = w.x[pid] + Math.abs(w.x[pid] - w.ox[pid]) * 0.35; // backward drift
          w.oy[pid] = w.y[pid] - (w.y[pid] - w.oy[pid]) * 0.2;
        }
        this.spawnSparks(s.x, s.y, 14, -dirX, -dirY, speed);
        this._dbg.rebounded = true;
      }
    }

    // perforation: punched through and clear of the far face — generic:
    // contact lost for >0.02 s after having been embedded past the entry
    if (contacting) p.sinceContact = 0; else p.sinceContact = (p.sinceContact || 0) + dt;
    if (p.phase === 'PENETRATING' && p.sinceContact > 0.02 && s.x > p.contactX + 4) {
      p.phase = 'PERFORATED';
      this.spawnExitSlab(s, dirX, dirY); // tumbling grey slab off the exit face (p01/p02)
      // SIDEWINDER: body bends then SNAPS into two curved fragments past the
      // exit face (p9 f1464+). Break mid bonds, curve halves apart.
      if (p.arch.splitOnPerforation && p.pixels.length > 1) {
        const r = this.round, cMid = Math.floor(r.cols / 2);
        for (let b = 0; b < w.bondCount; b++) {
          if (!w.bAlive[b]) continue;
          const ia = p.pixels.indexOf(w.bA[b]), ib = p.pixels.indexOf(w.bB[b]);
          if (ia < 0 || ib < 0) continue;
          if ((Math.floor(ia / r.rows) < cMid) !== (Math.floor(ib / r.rows) < cMid)) w.bAlive[b] = 0;
        }
        for (let i = 0; i < p.pixels.length; i++) {
          const id = p.pixels[i];
          w.oy[id] += (Math.floor(i / r.rows) < cMid ? -0.05 : 0.05); // banana split
        }
        this._dbg.sidewinderSplit = true;
      }
      // APHE hybrid: burst right at the exit face (T3.3)
      if (p.arch.detonateInside) {
        this.detonate(p, s.x, s.y, BLAST.hybridRadius, BLAST.hybridDmg, BLAST.hybridVaporR);
        return;
      }
    }

    // lodged: dumped energy inside the target, glowing white-hot (§5.6 SOFT SHOT behavior).
    // A HEAT dart never lodges before its jet fires — it sits and burns (p22–p25).
    if ((p.phase === 'PENETRATING') && speed < 30 && !(p.arch.heatJet && !p.jetFired)) {
      p.phase = 'LODGED';
      for (const pid of p.pixels) w.temp[pid] = 1500;
    }

    // spent
    if ((p.phase === 'RICOCHET' || p.phase === 'DEFLECTED') && speed < 26) p.phase = 'SPENT';
    // A perforated round that comes to rest (floor / wreckage / core block)
    // is spent too — otherwise a shot that hits the ground behind the plate
    // would hang in PERFORATED forever and never settle the aftermath.
    if (p.phase === 'PERFORATED' && speed < 26) p.phase = 'SPENT';
    if (s.x > 225 || s.y > 100) {
      p.phase = 'SPENT';
    }
    if (p.phase === 'SPENT' || p.phase === 'LODGED' || p.phase === 'DETONATED') {
      this.finishShot(p); // aftermath hold + shot log + banner (T5.3)
    }
  }

  // ---------- T3.3 archetype behaviors ----------

  // One-time dispatch as IN_FLIGHT → PENETRATING: KE dump, petal spread,
  // HE detonation, HESH scab.
  onContactEntry(p, s, speed, dirX, dirY) {
    const w = this.world;
    // Rigid-round contact burst (video): white-gold starburst + flash at the
    // face on first contact. Cosmetic PRNG stream — simulation rolls unchanged.
    if (!p.impactBurst && speed > 90 && !p.arch.brakeOnContact && !p.arch.heatJet && !p.arch.scab && !p.arch.detonate) {
      p.impactBurst = true;
      const simRng = this.rng;
      this.rng = mulberry32((this.shotSeed ^ 0x2545f491) >>> 0);
      this.impactFx(s, dirX, dirY, speed);
      this.fxRng = this.rng; // hole emitter continues the cosmetic stream
      this.rng = simRng;
    }
    if (p.arch.detonate) { // HIGH EXPLOSIVE — radial blast on first contact (§5.6)
      this.detonate(p, s.x + dirX * 1.5, s.y + dirY * 1.5, BLAST.radius, BLAST.dmg, BLAST.vaporR);
      return;
    }
    // NOTE: the soft-family KE dump now happens pre-damage in updateProjectile
    // (speedD) so the FIRST contact tick already uses braked speed — running it
    // here too would double-brake the slug.
    if (p.arch.spreadOnContact) { // nose petals flare/peel back perpendicular
      const px = -dirY, py = dirX, k = p.arch.spreadOnContact * speed;
      for (const pid of p.pixels) {
        const side = Math.sign((w.y[pid] - s.y) * py + (w.x[pid] - s.x) * px) || 1;
        w.ox[pid] -= px * side * k * SUB_DT;
        w.oy[pid] -= py * side * k * SUB_DT;
      }
    }
    if (p.arch.scab && !p.scabDone) { // HESH — back-face crescent scab (§5.9)
      p.scabDone = true;
      this.scabBackFace(s, dirX, dirY);
    }
  }

  // Rigid-round impact FX, matched to the reference video (f358–f755):
  //   0–0.2 s  white flash ball + backward light cone
  //   0–0.6 s  big white-gold starburst (44 radial streaks) + back-blast sparks
  //   0.1–0.8 s backward fire jet, orange fireball cluster, chunky square embers
  //   0.2–1.2 s orange-lit smoke drifting back, grey-lavender smoke rising
  //   0–2.5 s  lingering flames, smoke wisps and trickling embers at the hole
  // Cosmetic only: runs on the impact FX PRNG stream, never the sim rng.
  impactFx(s, dirX, dirY, speed) {
    const P = this.particles;
    const rnd = () => this.rng();
    const ang = Math.atan2(dirY, dirX);
    const bx = s.x - dirX * 0.6, by = s.y - dirY * 0.6;
    // 1. white flash ball + light cones (flash back along the shot line)
    P.push({ type: 'fireball', x: bx, y: by, life: 0.26, maxLife: 0.26, r: 3.6 });
    P.push({ type: 'blastflash', x: bx, y: by, ang: ang + Math.PI, len: 26, half: 0.44, life: 0.14, maxLife: 0.14 });
    P.push({ type: 'blastflash', x: s.x, y: s.y, ang, len: 9, half: 0.7, life: 0.10, maxLife: 0.10 });
    // 1b. sustained white-yellow core pulses over the first 0.75 s (f368–f404)
    for (let i = 0; i < 7; i++) {
      const life = 0.14 + rnd() * 0.09;
      P.push({ type: 'fireball', x: bx - dirX * rnd() * 0.8 + (rnd() - 0.5) * 0.8, y: by - dirY * 0.4 + (rnd() - 0.5) * 1.4,
        r: 1.7 + rnd() * 1.1, life, maxLife: life, delay: 0.06 + i * 0.075 + rnd() * 0.03 });
    }
    // 2. big white-gold starburst + dense inner rays + directional back-blast
    this.spawnStarburst(s.x, s.y, 56, '#FFE268', 350);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
      const v = 80 + rnd() * 190;
      const life = 0.45 + rnd() * 0.4;
      const c = rnd();
      P.push({ type: 'spark', x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        life, maxLife: life, color: c < 0.4 ? '#FFE268' : c < 0.7 ? '#FFFFFF' : '#FFB020',
        size: 1.7 + rnd() * 1.6, star: true });
    }
    for (let i = 0; i < 30; i++) {
      const a = ang + Math.PI + (rnd() - 0.5) * 1.9;
      const v = speed * (0.35 + rnd() * 0.85);
      const life = 0.45 + rnd() * 0.6;
      const c = rnd();
      P.push({ type: 'spark', x: s.x, y: s.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - v * 0.10,
        life, maxLife: life, color: c < 0.42 ? '#FFD24A' : c < 0.68 ? '#FFFFFF' : '#FF9A2E',
        size: 2.2 + rnd() * 2.2, star: true });
    }
    // 3. backward fire jet + orange fireball cluster behind the face (f404–f455)
    for (let i = 0; i < 13; i++) {
      const near = i < 5; // tight cluster hugging the hole
      const back = near ? 0.2 + rnd() * 1.5 : 0.9 + rnd() * 4.2;
      const life = 0.42 + rnd() * 0.6;
      P.push({
        type: 'fireblob', x: bx - dirX * back + (rnd() - 0.5) * 1.6, y: by - dirY * back + (rnd() - 0.5) * 3.0,
        vx: -dirX * (near ? 2 + rnd() * 8 : 12 + rnd() * 26) + (rnd() - 0.5) * 6, vy: -4 - rnd() * 13,
        r: 1.0 + rnd() * 1.2, life, maxLife: life, delay: 0.03 + rnd() * 0.34,
      });
    }
    // 4. chunky square embers thrown out, mostly backward and upward
    for (let i = 0; i < 54; i++) {
      const a = ang + Math.PI + (rnd() - 0.5) * 3.4;
      const v = 30 + rnd() * 130;
      const life = 1.2 + rnd() * 1.8;
      P.push({
        type: 'mote', x: bx + (rnd() - 0.5) * 1.5, y: by + (rnd() - 0.5) * 2.5,
        vx: Math.cos(a) * v - dirX * 14, vy: Math.sin(a) * v - 18 - rnd() * 42,
        size: 2.8 + rnd() * 3.2, life, maxLife: life, delay: rnd() * 0.05,
      });
    }
    // 5. smoke: orange-lit puffs drifting back-left, cool lavender-grey puffs
    //    rising above the hole (f470–f750)
    for (let i = 0; i < 16; i++) {
      const life = 0.9 + rnd() * 1.1;
      const c = rnd();
      P.push({
        type: 'smoke', x: bx - dirX * (0.8 + rnd() * 3.2) + (rnd() - 0.5) * 2, y: by - dirY * 1.5 + (rnd() - 0.5) * 3,
        vx: -6 - rnd() * 14, vy: -5 - rnd() * 11, r: 1.1 + rnd() * 0.9,
        life, maxLife: life, delay: 0.05 + rnd() * 0.7,
        color: c < 0.5 ? '#D2553A' : c < 0.8 ? '#B8463C' : '#E0703A', lit: true,
      });
    }
    for (let i = 0; i < 14; i++) {
      const life = 1.8 + rnd() * 1.6;
      P.push({
        type: 'smoke', x: bx + (rnd() - 0.5) * 2.4, y: by - 1.2 - rnd() * 2.2,
        vx: -4 - rnd() * 4, vy: -7 - rnd() * 9, r: 1.1 + rnd() * 0.9,
        life, maxLife: life, delay: 0.06 + rnd() * 0.8, color: rnd() < 0.5 ? '#8E8AA0' : '#737187',
      });
    }
    // 6. lingering hole emitter: flames, smoke wisps, trickling embers
    this.holeFire = { x: bx, y: by, dirX, dirY, t: 0, next: 0.12, nextSmoke: 0.18, nextMote: 0.14,
      flameUntil: 1.7, smokeUntil: 3.4, moteUntil: 1.2 };
  }

  // Exit-slab ejection (T2.3, p01/p02): as the slug punches out, a coherent
  // chunk of plate tears off the exit face and tumbles downrange as ONE grey
  // slab — not loose pixels. Collect the freshest DEBRIS at the exit, re-bond
  // it into a cluster so it holds together as a body, paint it plate-grey,
  // and impart spin (ω × r about the cluster centroid) plus a slight pop.
  spawnExitSlab(s, dirX, dirY) {
    const w = this.world;
    // The perforation declaration lags the actual exit-face burst by ~0.02 s
    // (sinceContact) — at 300 px/s the slug is already ~6 px downrange, so
    // the slab hunt is biased BACK toward the exit face, not the slug.
    const cand = [];
    w.query(s.x - dirX * 4, s.y - dirY * 4, 5.5, (id) => {
      if (w.mat[id] === MAT.DEBRIS && w.alive[id]) { cand.push(id); return cand.length >= 6; }
      return false;
    });
    if (cand.length < 3) return; // pinhole exit — no slab (footage: small rounds)
    for (let i = 1; i < cand.length; i++) { // chain each pixel to its nearest predecessor
      let best = -1, bestD = Infinity;
      for (let k = 0; k < i; k++) {
        const d = Math.hypot(w.x[cand[k]] - w.x[cand[i]], w.y[cand[k]] - w.y[cand[i]]);
        if (d < bestD) { bestD = d; best = cand[k]; }
      }
      if (best >= 0 && bestD < 2.6) w.addBond(cand[i], best, 5);
    }
    let cx = 0, cy = 0;
    for (const id of cand) { cx += w.x[id]; cy += w.y[id]; }
    cx /= cand.length; cy /= cand.length;
    const OMEGA = 9 + this.rng() * 7; // rad/s tumble
    for (const id of cand) {
      w.colOvr[id] = '#8E9AA8'; // grey slab, not hot-orange debris
      const rx = w.x[id] - cx, ry = w.y[id] - cy;
      w.ox[id] += ry * OMEGA * SUB_DT;            // v += ω × r (verlet: ox -= Δv·dt)
      w.oy[id] += (18 - rx * OMEGA) * SUB_DT;     // + upward pop off the exit face
    }
    this._dbg.slab = cand.length;
  }

  // HESH: the squash head blows a crescent of pixels off the BACK face of a
  // plate without penetrating the front (guide §5.9 "Scab (HESH)"). Raymarch
  // the shot line through the solid, find the far face, burst it outward.
  scabBackFace(s, dirX, dirY) {
    const w = this.world;
    let runStart = -1, backFace = -1;
    for (let d = 1; d <= SCAB.maxThick; d++) {
      let solid = false;
      w.query(s.x + dirX * d, s.y + dirY * d, 0.9, (j) => {
        if (w.mat[j] !== MAT.PROJ && w.mat[j] !== MAT.DEBRIS) { solid = true; return true; }
        return false;
      });
      if (solid && runStart < 0) runStart = d;
      if (!solid && runStart >= 0) { backFace = d - 1; break; }
    }
    if (backFace < 0) return; // no far face within reach — behaves like a squash
    const bx = s.x + dirX * backFace, by = s.y + dirY * backFace;
    const n = w.damageAt(bx, by, SCAB.radius, SCAB.dmg, SCAB.heat, dirX, dirY, SCAB.eject);
    if (n > 0) {
      // The shocked back face keeps crumbling for 1–2 s after the crescent
      // blows (guide §5.9 "1–2 s crumble") — a rain of crumbs off the scar.
      this.crumblers.push({ x: bx, y: by, t: 0, next: 0.12 });
      this.spawnSparks(bx, by, 16, dirX, dirY, 90);
      this._dbg.scab = n;
    }
  }

  // HE / hybrid burst: radial damage + vaporized core + fireball + smoke (§5.6).
  detonate(p, x, y, radius, dmg, vaporR) {
    const w = this.world;
    const fx = this.fx;
    w.damageAt(x, y, radius, dmg, BLAST.heat, null, null, BLAST.eject); // null dir = radial
    w.vaporizeAt(x, y, vaporR);
    this.spawnFireball(x, y);
    this.spawnFireball(x + 1, y - 1);
    for (let i = 0; i < 8; i++) this.spawnSmoke(x + (this.rng() - 0.5) * 4, y + (this.rng() - 0.5) * 4);
    // radial spark starburst scaled per round (HE golden vs compact)
    this.spawnStarburst(x, y, Math.max(8, Math.round(22 * fx.sparkScale)), fx.gold ? '#FFD24A' : '#FFE268', 240 + 60 * fx.sparkScale);
    // FRAGMENTATION (T4 leftovers): high-velocity white-hot fragment cells
    // thrown radially out of the blast (real DEBRIS pixels + spark tracers)
    const nFrag = p.arch.fragments ?? fx.fragments ?? 0;
    if (nFrag > 0) this.spawnFragments(x, y, nFrag);
    // the shell is consumed by its own blast
    for (const pid of p.pixels) w.alive[pid] = 0;
    p.pixels.length = 0;
    p.blastX = x; p.blastY = y; // camera holds the blast site (projStats fallback)
    p.phase = 'DETONATED';
    this._dbg.detonated = true;
    this.camHold = 1.4;
    this.finishShot(p);
  }

  // RAINMAKER airburst (T4 leftovers, guide §5.6): burst above/before the
  // target, smaller bloom than a contact HE, then a wide molten-rain shower
  // drips for ~1.5 s, heating and pocking the surface below.
  airburstDetonate(p, x, y, dirX, dirY) {
    const w = this.world;
    const fx = this.fx;
    p.airburstDone = true;
    w.damageAt(x, y, BLAST.airburstRadius, BLAST.airburstDmg, BLAST.heat, null, null, BLAST.eject * 0.7);
    w.vaporizeAt(x, y, BLAST.airburstVaporR);
    this.spawnFireball(x, y);
    for (let i = 0; i < 6; i++) this.spawnSmoke(x + (this.rng() - 0.5) * 4, y + (this.rng() - 0.5) * 3);
    this.spawnStarburst(x, y, Math.max(8, Math.round(16 * fx.sparkScale)), '#FFD24A', 220);
    // seed the molten-rain zone + initial shower across the burst width
    this.rain.push({ x, y, r: BLAST.rainRadius, t: 0, life: BLAST.rainLife, next: 0, drops: 0 });
    for (let i = 0; i < 14; i++) this.spawnMolten(x + (this.rng() - 0.5) * 2 * BLAST.rainRadius, y - 2 + this.rng() * 4, 24 + this.rng() * 40);
    for (const pid of p.pixels) w.alive[pid] = 0;
    p.pixels.length = 0;
    p.blastX = x; p.blastY = y;
    p.phase = 'DETONATED';
    this._dbg.detonated = true;
    this._dbg.airburst = true;
    this._dbg.rain = 14;
    this.camHold = 1.4;
    this.finishShot(p);
  }

  // Molten-rain zones: continuous dripping shower + surface soak under the burst.
  updateRain(dt) {
    if (!this.rain.length) return;
    const w = this.world;
    for (let i = this.rain.length - 1; i >= 0; i--) {
      const z = this.rain[i];
      z.t += dt;
      if (z.t >= z.life) { this.rain.splice(i, 1); continue; }
      z.next -= dt;
      while (z.next <= 0 && z.t < z.life) {
        z.next += 0.045;
        const fall = 2.5 + z.t * 5; // the shower widens as it falls
        this.spawnMolten(z.x + (this.rng() - 0.5) * 2 * (z.r + fall), z.y - 1 + this.rng() * 5, 26 + this.rng() * 46);
        z.drops++;
        this._dbg.rain = (this._dbg.rain || 0) + 1;
      }
      // the rain soaks the surface below in molten heat (roof smolder, gp2 f1920+)
      const hx = z.x + (this.rng() - 0.5) * z.r * 1.6;
      w.heatAt(hx, z.y + 3.5, 2.6, 520 * dt);
    }
  }

  // HEAT jet (p22–p25): long thin white needle punching through the plate.
  // NON-physical streak (no pixels): a physical cluster is stopped dead by the
  // anchored plate's contact solver (infinite-mass anchors), so the jet is a
  // swept damage head instead — rendered as a white line by the renderer.
  fireJet(p, dirX, dirY) {
    const w = this.world;
    // Start at the round's NOSE (leading edge), not its center: the burn has
    // petaled the face pixels outward around the contact point, so a jet
    // spawned at the center-line flies through a void. The jet begins where
    // the dart physically touches steel.
    let nose = 0;
    for (const pid of p.pixels) {
      const pr = (w.x[pid] - p.contactX) * dirX + (w.y[pid] - p.contactY) * dirY;
      if (pr > nose) nose = pr;
    }
    this.jets.push({
      x: p.contactX + dirX * (nose + 0.5), y: p.contactY + dirY * (nose + 0.5),
      dirX, dirY, traveled: 0, dead: false,
    });
    this.spawnSparks(p.contactX + dirX * nose, p.contactY + dirY * nose, 20, dirX, dirY, JET.speed * 0.4, this.fx.gold ? '#FFD24A' : null);
    // Per-round starburst: SABOT HEAT / STRONG JET / DOUBLE JET throw a big
    // golden radial streak burst at the burn point (gp4 f2280+); HEAT ROUND
    // only gets the compact fan.
    if (this.fx.starburst) {
      this.spawnStarburst(p.contactX, p.contactY, Math.round(26 * this.fx.sparkScale), '#FFD24A', 260 + 40 * this.fx.sparkScale);
      this._dbg.starburst = (this._dbg.starburst || 0) + 1;
    }
  }

  // HEAT on the 65° band (p22–p25): NO penetration — a white-hot surface
  // slug forms, slides UP-SLOPE leaving a gouge, then fragments/dissipates.
  spawnSlug(p, normalX, normalY) {
    const nl = Math.hypot(normalX, normalY) || 1;
    let tx = -(normalY / nl), ty = normalX / nl;
    if (ty > 0) { tx = -tx; ty = -ty; } // up-slope
    this.slugs.push({
      x: p.contactX, y: p.contactY - 0.5, vx: tx * 90, vy: ty * 90,
      t: 0, life: 0.9, dead: false,
    });
  }

  updateJets(dt) {
    const w = this.world;
    for (const j of this.jets) {
      if (j.dead) continue;
      // Swept channel (§5.9): at 500 px/s the jet crosses ~8 px per game tick —
      // sample along the swept segment every 0.7 px so no plate pixel is
      // skipped. A pixel sits in the jet radius (1.2) for ~3–4 samples, so
      // 10·bar per sample one-shots a 26-integrity steel pixel as the head
      // crosses it; the plate is punched layer by layer.
      const seg = JET.speed * dt;
      const steps = Math.max(1, Math.ceil(seg / 0.7));
      this._dbg.jetSeg = +seg.toFixed(2); this._dbg.jetSteps = steps;
      const bar = (this.round.materials?.steel ?? 4) / 5; // card's steel bar scales the jet too
      let destroyed = 0;
      for (let k2 = 1; k2 <= steps; k2++) {
        const t = k2 / steps;
        // NO lead offset: samples must start AT the head — a lead leaves the
        // first ~2 px of every pass under-sampled and face pixels survive.
        const sx = j.x + j.dirX * seg * t;
        const sy = j.y + j.dirY * seg * t;
        destroyed += w.damageAt(sx, sy, JET.radius, 24 * bar, 400, j.dirX, j.dirY, 40);
      }
      j.x += j.dirX * seg; j.y += j.dirY * seg;
      j.traveled += seg;
      j.destroyed = (j.destroyed || 0) + destroyed;
      if (destroyed > 0) this.spawnSparks(j.x, j.y, Math.min(destroyed * 2, 6), j.dirX, j.dirY, 200);
      if (this.rng() < 0.4) this.spawnMolten(j.x - j.dirX * 2, j.y - j.dirY * 2);
      if (j.traveled > JET.maxTravel || j.x > 225 || j.y > 100) j.dead = true; // trace fades (p23 f1363)
    }
    if (this.jets.length > 8) this.jets.splice(0, this.jets.length - 8);
  }

  // HESH scab crumble zones (T2.3): each sheds one crumb every ~0.13 s for
  // 1.6 s, tapering off — the back face visibly rains grit after the scab.
  updateCrumblers(dt) {
    const w = this.world;
    for (let i = this.crumblers.length - 1; i >= 0; i--) {
      const c = this.crumblers[i];
      c.t += dt;
      if (c.t >= 1.6) { this.crumblers.splice(i, 1); continue; }
      c.next -= dt;
      if (c.next <= 0) {
        c.next = 0.13 + this.rng() * 0.08;
        if (w.crumbleAt(c.x, c.y, SCAB.radius + 0.6)) {
          this._dbg.crumbled = (this._dbg.crumbled || 0) + 1;
        }
      }
    }
  }

  updateSlugs(dt) {
    const w = this.world;
    for (const sl of this.slugs) {
      if (sl.dead) continue;
      sl.t += dt;
      sl.x += sl.vx * dt; sl.y += sl.vy * dt;
      w.heatAt(sl.x, sl.y, 1.4, 2200 * dt);                    // glowing slab on the band
      w.damageAt(sl.x, sl.y, 0.9, 2.4, 0, sl.vx, sl.vy, 12); // dark gouge scar behind it
      if (this.rng() < 0.25) this.spawnMolten(sl.x, sl.y);
      if (this.rng() < 0.3) this.spawnSparks(sl.x, sl.y, 2, sl.vx, sl.vy, 120);
      if (sl.t > sl.life) { // fragments and dissipates (p25 f756+)
        this.spawnSparks(sl.x, sl.y, 12, sl.vx, sl.vy, 140);
        sl.dead = true;
      }
    }
    if (this.slugs.length > 4) this.slugs.splice(0, this.slugs.length - 4);
  }

  // ---------- particles (guide §5.8, §6.6) ----------

  spawnSparks(x, y, count, dirX, dirY, speed, tint = null) {
    for (let i = 0; i < count; i++) {
      if (this.particles.length > 900) return;
      this._dbg.sparksSpawned = (this._dbg.sparksSpawned || 0) + 1;
      const spread = 1.2;
      const a = Math.atan2(dirY, dirX) + Math.PI + (this.rng() - 0.5) * spread;
      const back = this.rng() < 0.45; // bidirectional: back-blast out the entry (§6.6)
      const ang = back ? a : Math.atan2(dirY, dirX) + (this.rng() - 0.5) * spread;
      const v = speed * (0.25 + this.rng() * 0.6);
      const life = 0.5 + this.rng() * 0.5;
      this.particles.push({
        type: 'spark', x, y,
        vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - v * 0.15,
        life, maxLife: life,
        color: tint ? (this.rng() < 0.6 ? tint : '#FFB020') : (this.rng() < 0.6 ? '#FFFFFF' : '#FFE268'),
        size: 2 + this.rng() * 2,
      });
    }
  }

  // Radial long-streak starburst (HE blast / HEAT jet): full-circle golden
  // streaks, far larger than the compact soft-shot bloom (gp4 f2280+).
  spawnStarburst(x, y, count, tint = '#FFD24A', speed = 280) {
    const n = Math.min(count, 120);
    for (let i = 0; i < n; i++) {
      if (this.particles.length > 900) return;
      this._dbg.sparksSpawned = (this._dbg.sparksSpawned || 0) + 1;
      const ang = (i / n) * Math.PI * 2 + (this.rng() - 0.5) * 0.3;
      const v = speed * (0.45 + this.rng() * 0.75);
      const life = 0.75 + this.rng() * 0.65;
      const c = this.rng();
      this.particles.push({
        type: 'spark', x, y,
        vx: Math.cos(ang) * v, vy: Math.sin(ang) * v,
        life, maxLife: life,
        color: c < 0.45 ? tint : c < 0.68 ? '#FFFFFF' : c < 0.86 ? '#FFE268' : '#FF9A2E',
        size: 1.9 + this.rng() * 2.0,
        star: true,
      });
    }
  }

  // FRAGMENTATION (T4 leftovers, guide §5.6): high-velocity hot fragment
  // cells — real world DEBRIS pixels thrown radially, glowing white-hot and
  // cooling through the ramp as they fly, plus a bright tracer each.
  spawnFragments(x, y, n = 10) {
    const w = this.world;
    let made = 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (this.rng() - 0.5) * 0.4;
      const sp = 130 + this.rng() * 130;
      const id = w.addPixel(x + Math.cos(a) * 1.4, y + Math.sin(a) * 1.4, MAT.DEBRIS, { invMass: 1 / 4 });
      if (id < 0) break;
      w.temp[id] = 1250; // white-hot fragment cell
      w.ox[id] = w.x[id] - Math.cos(a) * sp * SUB_DT;
      w.oy[id] = w.y[id] - Math.sin(a) * sp * SUB_DT;
      w.breakBondsOf(id);
      made++;
      // short tracer streak behind the cell
      const life = 0.25 + this.rng() * 0.25;
      this.particles.push({
        type: 'spark', x, y, vx: Math.cos(a) * sp * 0.6, vy: Math.sin(a) * sp * 0.6,
        life, maxLife: life, color: '#FFE268', size: 2 + this.rng() * 1.5,
      });
    }
    w.bodiesDirty = true;
    this._dbg.fragments = (this._dbg.fragments || 0) + made;
  }

  spawnFireball(x, y) {
    this.particles.push({ type: 'fireball', x, y, life: 0.32, maxLife: 0.32, r: 2 });
  }

  spawnFilament(x, y, tanX, tanY) {
    // dendritic white spark tree: random-walk polyline anchored to the surface
    const pts = [[x, y]];
    let dx = tanX, dy = tanY;
    let px = x, py = y;
    const steps = 8 + Math.floor(this.rng() * 6);
    for (let i = 0; i < steps; i++) {
      const jitter = (this.rng() - 0.5) * 1.4;
      const ca = Math.cos(jitter), sa = Math.sin(jitter);
      const ndx = dx * ca - dy * sa, ndy = dx * sa + dy * ca;
      dx = ndx; dy = ndy;
      const len = 0.8 + this.rng() * 0.9;
      px += dx * len; py += dy * len;
      pts.push([px, py]);
    }
    this.particles.push({ type: 'filament', pts, life: 0.45, maxLife: 0.45 });
  }

  // Ember chunklet: hot pixel-size mote that floats up off the wound,
  // cooling through the thermal ramp (guide §5.8, §6.3 "embers floating").
  spawnEmber(x, y) {
    if (this.particles.length > 900) return;
    const life = 0.8 + this.rng() * 0.8;
    this.particles.push({
      type: 'ember', x, y,
      vx: (this.rng() - 0.5) * 14, vy: -6 - this.rng() * 10,
      temp: 950, life, maxLife: life,
    });
  }

  // Brittle rubble chips (T2.3, guide §5.9): material-colored fragments that
  // tumble with true gravity, bounce off the ground once or twice, and settle
  // dark. Concrete sheds pale chips, brick sheds red-brown ones.
  spawnChips(x, y, mat, nOverride = null) {
    // T4 leftovers: material-specific chip colors — wood splinters (tan),
    // concrete rubble (pale), brick chunks (red-brown), steel flakes.
    const color = mat === MAT.BRICK ? '#A65A40'
      : mat === MAT.WOOD ? '#C89A6B'
      : mat === MAT.STEEL ? '#758FA6'
      : mat === MAT.BAND ? '#E08A3C'
      : '#B8B0A4';
    const n = nOverride != null ? nOverride : 2 + ((this.rng() * 3) | 0);
    for (let i = 0; i < n; i++) {
      if (this.particles.length > 900) return;
      const life = 0.7 + this.rng() * 0.9;
      this.particles.push({
        type: 'chip', x, y,
        vx: (this.rng() - 0.5) * (mat === MAT.WOOD ? 34 : 46), vy: -14 - this.rng() * (mat === MAT.WOOD ? 22 : 30),
        spin: (this.rng() - 0.5) * 12,
        color, size: (mat === MAT.WOOD ? 1.3 : 1.6) + this.rng() * 1.4,
        life, maxLife: life,
      });
    }
  }

  // Rubble/wood dust puff — lighter, shorter-lived than the dark HE smoke.
  spawnDust(x, y) {
    if (this.particles.length > 900) return;
    const life = 0.45 + this.rng() * 0.4;
    this.particles.push({
      type: 'smoke', x, y,
      vx: (this.rng() - 0.5) * 8, vy: -3 - this.rng() * 5,
      r: 0.8 + this.rng() * 0.6, life, maxLife: life,
      color: this.rng() < 0.5 ? '#8A867E' : '#A9A294',
    });
  }

  // Soft dark smoke bloom, rising (guide §5.8).
  spawnSmoke(x, y) {
    if (this.particles.length > 900) return;
    const life = 1.3 + this.rng() * 1.1;
    const col = this.rng();
    this.particles.push({
      type: 'smoke', x, y,
      vx: (this.rng() - 0.5) * 4 - 2, vy: -5 - this.rng() * 6,
      r: 1.0 + this.rng() * 0.6, life, maxLife: life,
      color: col < 0.4 ? '#6E6C82' : col < 0.75 ? '#8A879E' : '#57566B',
    });
  }

  // Molten rain: falling orange streaklet off melted steel (guide §5.8).
  spawnMolten(x, y, vyOverride = null) {
    if (this.particles.length > 900) return;
    const life = 0.5 + this.rng() * 0.5;
    this.particles.push({
      type: 'molten', x, y,
      vx: (this.rng() - 0.5) * 10, vy: vyOverride != null ? vyOverride : 20 + this.rng() * 30,
      life, maxLife: life,
    });
  }

  // Wood flame lick (guide §5.7 ignition).
  spawnFlame(x, y) {
    if (this.particles.length > 900) return;
    const life = 0.3 + this.rng() * 0.25;
    this.particles.push({
      type: 'flame', x, y,
      vx: (this.rng() - 0.5) * 4, vy: -10 - this.rng() * 8,
      life, maxLife: life,
    });
  }

  updateParticles(dt) {
    const ps = this.particles;
    for (let i = ps.length - 1; i >= 0; i--) {
      const p = ps[i];
      p.life -= dt;
      if (p.delay > 0) { p.delay -= dt; continue; } // staged FX: wait, then live
      if (p.life <= 0) { ps.splice(i, 1); continue; }
      if (p.type === 'spark') {
        p.vy += G * 0.6 * dt; // floaty spark gravity (§5.4)
        p.x += p.vx * dt; p.y += p.vy * dt;
      } else if (p.type === 'fireball') {
        p.r += 26 * dt; // ~0.3 s expansion (§5.8)
      } else if (p.type === 'fireblob') {
        p.vx *= 1 - 1.2 * dt; p.vy -= 10 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.r += 1.6 * dt;
      } else if (p.type === 'mote') {
        p.vy += G * dt; // chunky ember falls and bounces on the floor
        p.x += p.vx * dt; p.y += p.vy * dt;
        const fl = this.world.floorY;
        if (fl !== Infinity && p.y > fl) {
          p.y = fl; p.vy = Math.abs(p.vy) > 20 ? -p.vy * 0.34 : 0; p.vx *= 0.6;
        }
      } else if (p.type === 'ember') {
        p.vy -= 18 * dt; // buoyant rise
        p.vx *= 1 - 1.5 * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
        p.temp = Math.max(60, p.temp - 900 * dt); // cools down the ramp
        // T4 leftovers (guide §5.8): a still-hot ember touching a surface
        // re-heats that pixel while it smolders out against it.
        if (p.temp > 180 && !this.preview) {
          let near = false;
          this.world.query(p.x, p.y, 1.0, (id) => {
            if (this.world.mat[id] !== MAT.PROJ) { near = true; return true; }
            return false;
          });
          if (near) {
            this.world.heatAt(p.x, p.y, 1.0, 220 * dt);
            p.temp = Math.max(60, p.temp - 520 * dt);
            this._dbg.emberHeat = (this._dbg.emberHeat || 0) + 1;
          }
        }
      } else if (p.type === 'smoke') {
        p.r += 2.8 * dt; // blooming
        p.x += p.vx * dt; p.y += p.vy * dt;
      } else if (p.type === 'molten') {
        p.vy += G * dt; // true fall
        p.x += p.vx * dt; p.y += p.vy * dt;
      } else if (p.type === 'flame') {
        p.x += p.vx * dt; p.y += p.vy * dt;
      } else if (p.type === 'chip') {
        p.vy += G * dt; // true gravity — rubble falls hard (§5.9)
        p.x += p.vx * dt; p.y += p.vy * dt;
        const fl = this.world.floorY;
        if (fl !== Infinity && p.y > fl) { // bounce, scrub energy, settle
          p.y = fl;
          p.vy = Math.abs(p.vy) > 22 ? -p.vy * 0.32 : 0;
          p.vx *= 0.55;
        }
      }
    }
    // Lingering hole emitter (rigid-round impact): flickering flames, smoke
    // wisps, trickling embers. Uses the cosmetic FX stream only.
    const hf = this.holeFire;
    if (hf) {
      hf.t += dt;
      const R = this.fxRng;
      if (hf.t <= hf.flameUntil && hf.t >= hf.next) {
        hf.next += 0.045 + (R ? R() : 0.5) * 0.05;
        if (ps.length < 900) {
          const off = (R ? R() - 0.5 : 0) * 2.6;
          const ox = hf.x - hf.dirY * off + hf.dirX * (R ? R() * 0.8 : 0.3);
          const oy = hf.y + hf.dirX * off + hf.dirY * 0.3 - (R ? R() * 1.4 : 0.6);
          const life = 0.22 + (R ? R() : 0.5) * 0.26;
          ps.push({ type: 'fireblob', x: ox, y: oy,
            vx: -hf.dirX * (2 + (R ? R() * 8 : 4)) + (R ? (R() - 0.5) * 4 : 0), vy: -5 - (R ? R() * 9 : 4),
            r: 0.45 + (R ? R() : 0.5) * 0.75, life, maxLife: life });
        }
      }
      if (hf.t <= hf.smokeUntil && hf.t >= hf.nextSmoke) {
        hf.nextSmoke += 0.15 + (R ? R() : 0.5) * 0.12;
        if (ps.length < 900) {
          const warm = hf.t < 1.9; // fire-lit smoke first, grey wisps after
          const life = (warm ? 1.3 : 1.6) + (R ? R() : 0.5) * (warm ? 1.0 : 0.9);
          const cc = R ? R() : 0.5;
          ps.push({ type: 'smoke', x: hf.x + (R ? (R() - 0.5) * 2.4 : 0), y: hf.y - 1 - (R ? R() * 2.2 : 1),
            vx: -3 - (R ? R() * 6 : 3) - (warm ? 3 : 2), vy: -6 - (R ? R() * 9 : 4),
            r: 0.95 + (R ? R() : 0.5) * 0.85, life, maxLife: life,
            color: warm ? (cc < 0.5 ? '#C25A40' : '#B84A3E') : (cc < 0.5 ? '#8E8AA0' : '#77758C'), lit: warm });
        }
      }
      if (hf.t <= hf.moteUntil && hf.t >= hf.nextMote) {
        hf.nextMote += 0.07 + (R ? R() : 0.5) * 0.08;
        if (ps.length < 900) {
          const life = 0.7 + (R ? R() : 0.5) * 0.9;
          ps.push({ type: 'mote', x: hf.x + (R ? (R() - 0.5) * 1.8 : 0), y: hf.y + (R ? (R() - 0.5) * 1.8 : 0),
            vx: -12 - (R ? R() * 46 : 20), vy: -8 - (R ? R() * 30 : 12),
            size: 1.8 + (R ? R() : 0.5) * 2.2, life, maxLife: life });
        }
      }
      if (hf.t > hf.smokeUntil && hf.t > hf.flameUntil && hf.t > hf.moteUntil) this.holeFire = null;
    }
  }

  // ---------- camera (guide §5.11) ----------

  updateCamera(dt) {
    if (this.preview) return; // preview camera is fixed (guide §6.1)
    const cam = this.renderer.cam;
    const p = this.projectile;
    let targetX = 106.5, targetZ = 1, targetY = 49;
    if (p && p.phase !== 'SPENT' && p.phase !== 'LODGED' && p.phase !== 'DETONATED') {
      const s = this.projStats();
      // zoomed view frames the hole slightly left of centre (video: wall ~57%)
      targetX = Math.max(106.5, Math.min(126, s.x - 8));
      if (p.phase === 'IN_FLIGHT') {
        // camera pushes in as the round closes on the target (video ~1.9×)
        const prog = Math.max(0, Math.min(1, (s.x - p.fireX) / 112));
        targetZ = 1 + 0.9 * prog;
      } else {
        targetZ = 1.9; // stay pushed in through contact
      }
      // follow the round vertically (bullet ~1/3 from the top, ground + rig in frame)
      targetY = targetZ > 1.02 ? Math.max(49, Math.min(80, s.y + 8)) : 49;
    } else if (this.camHold > 0) {
      this.camHold -= dt * this.timeScale;
      if (p) {
        const s = this.projStats();
        targetX = Math.max(106.5, Math.min(126, s.x - 8));
        targetZ = 1.9;
        targetY = Math.max(49, Math.min(80, s.y + 8));
      }
    }
    cam.x += (targetX - cam.x) * 0.06; // critically-damped-ish easing
    cam.y += (targetY - cam.y) * 0.06;
    cam.zoom += (targetZ - cam.zoom) * (targetZ < cam.zoom ? 0.12 : 0.07);
    if (Math.abs(targetZ - cam.zoom) < 0.002) cam.zoom = targetZ;
  }

  setSlow(on) { this.timeScale = on ? 0.25 : 1; }
}
