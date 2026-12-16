// UI screens + modals (TASKS T5.3 / T6 / T7 / T8): MAIN MENU, MORE, STORE,
// ARMORY (8 pages, unlock states + prices + needs), ROUND FILE (stats, cutaway,
// materials-effectiveness, impact-preview player hook), CAMPAIGN map (28×5),
// PRACTICE RANGE hub + vista transition, in-run ARMORY modal, VIEW & PLAYBACK,
// SETTINGS (save export/import), rating flow (stars + coins).

import { ROUNDS, ARMORY_PAGES, FAMILIES } from '../game/rounds.js';
import { Progress, FORTRESS_UPGRADES } from '../game/progress.js';
import { CHAPTERS, CHAPTER_COUNT, getStage, getChapter, starsForRun } from '../game/campaign.js';
import { PreviewPlayer } from '../game/preview.js';
import { MAT } from '../physics/materials.js';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Number(n || 0).toLocaleString('en-US');
const lockSvg = (h = 12) => `<svg viewBox="0 0 12 14" width="${Math.round(h * 0.86)}" height="${h}" style="vertical-align:-2px" aria-hidden="true"><path d="M3.5 6V4.2a2.5 2.5 0 0 1 5 0V6" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="1.5" y="6" width="9" height="7" rx="1.5" fill="currentColor"/></svg>`;

const STAT_DEFS = [
  ['PENETRATION', 'pen', '#D2A639'],
  ['DAMAGE / BLAST', 'dmg', '#D55C47'],
  ['VELOCITY', 'vel', '#5B9CDE'],
  ['WEIGHT', 'wgt', '#ACADB1'],
];
const MAT_KEYS = [
  ['Steel', 'steel', '#758FA6'], ['Angled steel', 'angled', '#8FA3B0'],
  ['Spaced plates', 'spaced', '#9FB2C2'], ['Brick', 'brick', '#A65A40'],
  ['Concrete', 'concrete', '#B8B0A4'], ['Wood', 'wood', '#C89A6B'],
];
const FLAT_ROUNDS = ARMORY_PAGES.flat();
const familyRounds = (fam) => FLAT_ROUNDS.filter((k) => ROUNDS[k].family === fam);

function starsHtml(n, total = 3) {
  let h = '';
  for (let i = 0; i < total; i++) h += i < n ? '★' : '<span class="off">★</span>';
  return h;
}

// Mini projectile art from the card's own colours (armory grid / modal thumb)
function segArt(r, scale = 1) {
  const parts = [r.cutaway.nose, r.inFlight.body, r.inFlight.rear];
  const w = [22, 16, 9];
  return parts.map((c, i) => `<span class="seg" style="display:inline-block;height:10px;width:${Math.round(w[i] * scale)}px;background:${c}"></span>`).join('');
}

// Mini 2D structure thumbnail for campaign stage cards (T6.5 — genuine
// pixel-art mini-render of the stage's rig: steel frame + red core blocks).
function stageThumb(rig, num) {
  const P = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  let s = '';
  const steel = '#758FA6', wood = '#C89A6B', core = '#E03232', conc = '#B8B0A4', brick = '#A65A40', accent = '#C24AA8';
  const v = num % 3;
  if (rig === 'range') {
    s += P(30, 2 + v, 5, 36 - v, steel);
    for (let y = 9; y < 38; y += 8) s += P(30, y, 5, 1, '#E08A3C');
    s += P(44, 32, 3, 3, wood) + P(47, 29, 3, 3, wood) + P(50, 26, 3, 3, wood) + P(46, 27, 3, 3, wood) + P(49, 30, 3, 3, wood);
    s += P(56, 32, 4, 4, core);
  } else if (rig === 'fortress') {
    s += P(4, 18 + v, 3, 20 - v, accent);
    s += P(12, 16, 4, 22, steel) + P(48, 16, 4, 22, steel);
    s += P(8, 12 + v, 48, 4, steel); // roof
    s += P(12, 26, 40, 2, conc);
    s += P(28, 30, 5, 4, core);
    s += P(38, 31, 3, 3, wood) + P(42, 34, 3, 3, wood);
  } else if (rig === 'wall') {
    s += P(8, 8, 4, 30, conc) + P(18, 8, 4, 30, steel) + P(27, 8, 2, 30, steel) + P(31, 8, 2, 30, steel)
      + P(40, 8, 4, 30, brick) + P(50, 8, 3, 30, wood);
    s += P(37, 30, 6, 3, steel) + P(37, 25, 6, 3, steel) + P(34, 33, 5, 3, steel); // angled ramp
  } else {
    s += P(20, 6, 5, 34, steel) + P(34, 22, 14, 4, steel) + P(42, 28, 4, 4, core);
  }
  return `<svg viewBox="0 0 64 40">${s}</svg>`;
}

// Main-menu card art: dark navy impact scene with red trajectory arc + tower
function menuArt() {
  return `<svg viewBox="0 0 320 190" preserveAspectRatio="xMidYMid slice">
    <rect width="320" height="190" fill="#101728"/>
    <g stroke="rgba(120,140,170,0.08)" stroke-width="8">
      <line x1="-40" y1="190" x2="150" y2="-20"/><line x1="40" y1="200" x2="230" y2="-10"/><line x1="120" y1="200" x2="310" y2="-10"/>
    </g>
    <path d="M 24 172 Q 120 30 230 96" fill="none" stroke="#E03232" stroke-width="3" stroke-dasharray="7 6"/>
    <rect x="228" y="54" width="18" height="100" fill="#758FA6"/>
    <rect x="228" y="72" width="18" height="4" fill="#E08A3C"/><rect x="228" y="106" width="18" height="4" fill="#E08A3C"/>
    <rect x="246" y="72" width="10" height="82" fill="#C89A6B"/><rect x="246" y="92" width="4" height="4" fill="#101728"/>
    <rect x="258" y="136" width="18" height="18" fill="#E03232"/>
    <rect x="12" y="158" width="24" height="18" fill="#758FA6"/>
    <circle cx="230" cy="96" r="10" fill="#F0B42A" opacity="0.85"/>
  </svg>`;
}

function hubArt(kind) {
  if (kind === 'range') {
    return `<svg viewBox="0 0 200 110"><rect x="86" y="6" width="14" height="98" fill="#758FA6"/>
      <g fill="#E08A3C"><rect x="86" y="22" width="14" height="3"/><rect x="86" y="46" width="14" height="3"/><rect x="86" y="70" width="14" height="3"/><rect x="86" y="92" width="14" height="3"/></g>
      <g fill="#C89A6B"><rect x="128" y="84" width="6" height="6"/><rect x="136" y="76" width="6" height="6"/><rect x="144" y="68" width="6" height="6"/><rect x="144" y="82" width="6" height="6"/><rect x="134" y="90" width="6" height="6"/></g>
      <rect x="162" y="86" width="14" height="14" fill="#E03232"/></svg>`;
  }
  if (kind === 'fortress') {
    return `<svg viewBox="0 0 200 110"><rect x="26" y="42" width="8" height="62" fill="#C24AA8"/>
      <rect x="58" y="34" width="9" height="70" fill="#9FB2C2"/><rect x="132" y="34" width="9" height="70" fill="#9FB2C2"/>
      <rect x="46" y="24" width="106" height="10" fill="#758FA6"/><rect x="58" y="62" width="74" height="4" fill="#B8B0A4"/>
      <rect x="86" y="76" width="18" height="18" fill="#E03232"/></svg>`;
  }
  return `<svg viewBox="0 0 200 110">
      <g fill="#758FA6" opacity="0.9"><rect x="30" y="80" width="16" height="16"/><rect x="54" y="64" width="16" height="16"/><rect x="78" y="48" width="16" height="16"/><rect x="102" y="64" width="16" height="16"/><rect x="126" y="80" width="16" height="16"/></g>
      <rect x="150" y="30" width="18" height="18" fill="#F0B42A"/><rect x="146" y="58" width="18" height="18" fill="#E03232"/></svg>`;
}

export class UI {
  constructor({ game, renderer, progress = null }) {
    this.game = game;
    this.renderer = renderer;
    this.progress = progress || new Progress();
    this.loop = null;
    this.el = document.getElementById('screens');
    this.toastEl = document.getElementById('toast');
    this.mode = 'menu';        // 'menu' (a screen is open) | 'gameplay'
    this.screen = 'menu';      // current screen name or null while in gameplay
    this.currentMode = 'range'; // 'range' | 'fortress' | 'sandbox' | 'campaign'
    this.stage = null;         // active campaign stage
    this.modalKind = null;
    this._modal = '';
    this.preview = null;
    this.chapter = Math.min(CHAPTER_COUNT, Math.floor((this.progress.nextStage() - 1) / 5) + 1);
    this.armory = { page: 0, family: 'ALL', tab: 'ROUNDS' };
    this.roundFileKey = 'AP_SOLID_SHOT';
    this.armoryModalFamily = 'ALL';
    this.storeTab = 'FEATURED';
    this.sandbox = { build: true, mat: MAT.STEEL };
    this.campDraw = false;
    this._toastTimer = null;
    this._vistaTimer = null;
    this.el.addEventListener('click', (e) => this._onClick(e));
    this.el.addEventListener('change', (e) => this._onChange(e));
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (this.modalKind) { this.closeModal(); }
        else if (this.screen) { this._back(); }
      }
    });
  }

  attachLoop(loop) { this.loop = loop; }

  // ---------- state helpers ----------
  inGameplay() { return this.mode === 'gameplay' && this.screen === null; }
  gameRunning() { return this.inGameplay(); }
  modalOpen() { return !!this.modalKind; }
  sandboxPaint() { return this.currentMode === 'sandbox' && this.sandbox.build && this.inGameplay() && !this.modalKind; }
  sceneTitle() {
    if (this.currentMode === 'campaign' && this.stage) return `STAGE ${this.stage.num} · ${this.stage.name}`;
    if (this.currentMode === 'fortress') return 'TEST YOUR FORTRESS';
    if (this.currentMode === 'sandbox') return 'SANDBOX';
    return 'MATERIAL RANGE';
  }

  toast(msg) {
    if (!this.toastEl) return;
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => this.toastEl.classList.add('hidden'), 1900);
  }

  // ---------- rendering ----------
  render() {
    if (this.screen !== 'roundfile' && this.preview) {
      this.preview.destroy();
      this.preview = null;
    }
    let html = '';
    switch (this.screen) {
      case 'menu': html = this.tplMenu(); break;
      case 'more': html = this.tplMore(); break;
      case 'store': html = this.tplStore(); break;
      case 'armory': html = this.tplArmory(); break;
      case 'roundfile': html = this.tplRoundFile(); break;
      case 'campaign': html = this.tplCampaign(); break;
      case 'hub': html = this.tplHub(); break;
      default: html = '';
    }
    if (this._modal) {
      // keep the underlying screen visible behind modals opened from menus
      html += this._modal;
    }
    this.el.innerHTML = html;
    this._afterRender();
  }

  _afterRender() {
    // attach the preview player (T7.1) once the ROUND FILE canvas is in the DOM
    if (this.screen === 'roundfile') {
      const canvas = this.el.querySelector('#pv-canvas');
      if (canvas && (!this.preview || this.preview.canvas !== canvas)) {
        if (this.preview) this.preview.destroy();
        this.preview = new PreviewPlayer(canvas, {
          roundKey: this.roundFileKey,
          overlay: this.el.querySelector('#pv-wipe'),
          onTag: (kind) => {
            const tag = this.el.querySelector('#pv-corner');
            if (tag) tag.textContent = kind === 'flat' ? 'FLAT' : 'ANGLED 65°';
          },
          onSlow: (slow) => {
            const b = this.el.querySelector('#pv-slow');
            if (b) b.classList.toggle('slow-on', slow);
          },
        });
        this.preview.start();
      }
    }
  }

  // ---------- navigation ----------
  showScreen(name) {
    this.screen = name;
    this.mode = name === null ? 'gameplay' : 'menu';
    this._modal = '';
    this.modalKind = null;
    if (name === 'campaign') {
      const ns = this.progress.nextStage();
      if (!this._keepChapter) this.chapter = Math.min(CHAPTER_COUNT, Math.floor((ns - 1) / 5) + 1);
      this._keepChapter = false;
    }
    if (this.loop) this.loop.timeScale = this.game.timeScale || 1;
    this.render();
  }

  _back() {
    switch (this.screen) {
      case 'more': case 'store': case 'armory': case 'campaign': case 'hub':
        this.showScreen('menu'); break;
      case 'roundfile':
        this.showScreen('armory'); break;
      default:
        if (this.mode === 'gameplay') this.showScreen(null);
    }
  }

  // Enter a gameplay mode from the UI.
  startGameplay(scene, opts = {}) {
    if (this.preview) { this.preview.destroy(); this.preview = null; }
    this._modal = ''; this.modalKind = null;
    this.screen = null;
    this.mode = 'gameplay';
    this.currentMode = opts.mode || 'range';
    this.stage = opts.stage || null;
    const g = this.game;
    g.onShotSettled = null;
    g.stage = opts.stage || null;
    g.fortressUpgrades = this.progress.data.fortress || null;
    g.setScene(scene, { stage: opts.stage || null, shotLimit: opts.shotLimit ?? null, fortress: this.progress.data.fortress || null });
    g.preview = false;
    g.previewCutaway = false;
    // round: explicit key, else current round if owned, else first owned
    let key = opts.round || g.roundKey;
    if (!opts.round && !this.progress.ownsRound(key)) key = this.progress.data.owned[0] || 'AP_SOLID_SHOT';
    if (!ROUNDS[key]) key = 'AP_SOLID_SHOT';
    g.selectRound(key);
    g.sandbox = this.currentMode === 'sandbox';
    if (this.loop) this.loop.timeScale = g.timeScale || 1;
    if (this.currentMode === 'campaign' && this.stage) {
      g.onShotSettled = (p) => this._onCampaignShotSettled(p);
    }
    this.render();
    return g;
  }

  // Hub → mode transition: city-skyline vista (gp2 f1062 / gp3, ~42 frames)
  playVista(cb) {
    if (this.preview) { this.preview.destroy(); this.preview = null; }
    this.screen = null;
    this.mode = 'menu';
    clearTimeout(this._vistaTimer);
    const blds = [];
    let x = 0, seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    while (x < 110) {
      const w = 3 + Math.floor(rnd() * 6);
      const h = 14 + Math.floor(rnd() * 32);
      blds.push(`<div class="bld" style="width:${w}%;height:${h}%"></div>`);
      x += w;
    }
    this.el.innerHTML = `<div class="vista" id="vista">
      <div class="sunset"></div>
      <div class="beam" style="left:24%"></div><div class="beam" style="left:58%;animation-delay:-0.5s"></div><div class="beam" style="left:80%;animation-delay:-0.9s"></div>
      <div class="skyline">${blds.join('')}</div>
    </div>`;
    const v = document.getElementById('vista');
    requestAnimationFrame(() => v && v.classList.add('show'));
    this._vistaTimer = setTimeout(() => {
      if (v) v.remove();
      cb();
    }, 720);
  }

  // ---------- modals ----------
  _openModal(kind, html) {
    this.modalKind = kind;
    this._modal = html;
    if (this.loop && this.inGameplay()) this.loop.timeScale = 0;
    this.render();
  }

  closeModal() {
    this.modalKind = null;
    this._modal = '';
    if (this.loop && this.inGameplay()) this.loop.timeScale = this.game.timeScale || 1;
    this.render();
  }

  // in-run ARMORY modal (gp3 f3194, gp4 f0–f105)
  openArmoryModal() {
    this.armoryModalFamily = 'ALL';
    this._openModal('armory', this.tplArmoryModal());
  }

  // VIEW & PLAYBACK (T5.3): logged shots + deterministic seeded replay
  openPlayback() {
    this._openModal('playback', this.tplPlayback());
  }

  openSettings() {
    this._openModal('settings', this.tplSettings());
  }

  openRating(result) {
    this._openModal('rating', this.tplRating(result));
    this._ratingResult = result;
  }

  // Pause modal → EXIT TO MENU: practice modes return to the PRACTICE RANGE
  // hub (gp2 f961), other modes return to the main menu.
  exitPauseToMenu() {
    const m = this.currentMode;
    if (this.mode === 'gameplay') {
      this.game.onShotSettled = null;
      this.game.stage = null;
      this.game.shotLimit = null;
    }
    this.currentMode = 'range';
    if (m === 'range' || m === 'fortress' || m === 'sandbox') this.showScreen('hub');
    else this.showScreen('menu');
  }

  // ---------- campaign flow (T8.2) ----------
  startStage(num) {
    const st = getStage(num);
    if (!st) return;
    if (this.preview) { this.preview.destroy(); this.preview = null; }
    this._modal = ''; this.modalKind = null;
    this.startGameplay(st.rig, { mode: 'campaign', stage: st, shotLimit: st.shots });
  }

  _onCampaignShotSettled() {
    const st = this.stage;
    const g = this.game;
    if (!st || this.currentMode !== 'campaign') return;
    const destroyed = Math.max(0, g.initialStructureCount - g.structureCount());
    const cleared = st.goal === 'core' ? g.coreHit : destroyed >= st.goalNeed;
    const shotsUsed = Math.max(1, g.shotsUsed);
    if (!cleared && shotsUsed < st.shots) {
      // more shots left — aim UI returns, loop continues
      return;
    }
    g.onShotSettled = null;
    const stars = starsForRun(st, shotsUsed, cleared);
    let coins = 0;
    if (cleared) {
      coins = st.coins + (stars - 1) * 15;
      const improved = this.progress.recordStage(st.num, stars);
      this.progress.addCoins(coins);
      if (improved >= 0) { /* stars recorded */ }
    }
    this._ratingResult = { stage: st, cleared, stars, coins, shotsUsed, destroyed };
    this.openRating(this._ratingResult);
  }

  // ---------- event handling ----------
  _onClick(e) {
    const t = e.target.closest('[data-act]');
    if (!t || t.disabled) return;
    const act = t.dataset.act;
    const g = this.game;
    switch (act) {
      case 'nav': {
        const to = t.dataset.to;
        if (to === 'campaign') { this._keepChapter = false; this.showScreen('campaign'); }
        else this.showScreen(to);
        break;
      }
      case 'fortress-battle': this.toast('FORTRESS BATTLE IS ONLINE MULTIPLAYER — NOT IN THIS BUILD'); break;
      case 'open-range': this.playVista(() => this.startGameplay('range', { mode: 'range' })); break;
      case 'test-fortress': this.playVista(() => this.startGameplay('fortress', { mode: 'fortress' })); break;
      case 'open-sandbox': this.playVista(() => this.startGameplay('sandbox', { mode: 'sandbox' })); break;
      case 'fortress-change': this.modalKind = 'fortress-up'; this._modal = this.tplFortressUp(); this.render(); break;
      case 'fort-buy': {
        const k = t.dataset.key;
        const u = FORTRESS_UPGRADES[k];
        if (!u) break;
        if (this.progress.buyFortUpgrade(k)) this.toast(`${u.name} UPGRADED TO LV ${this.progress.fortLevel(k)}`);
        else this.toast(`NOT ENOUGH COINS · NEEDS ${fmt(this.progress.fortNextCost(k) || 0)}`);
        this._modal = this.tplFortressUp();
        this.render();
        break;
      }
      case 'fort-test':
        this.modalKind = null; this._modal = '';
        this.playVista(() => this.startGameplay('fortress', { mode: 'fortress' }));
        break;
      case 'soon': this.toast('NOT AVAILABLE IN THIS BUILD'); break;
      case 'open-settings': this.openSettings(); break;
      case 'store-tab': this.storeTab = t.dataset.tab; this.render(); break;
      case 'store-buy': this.toast('STORE PURCHASES ARE NOT AVAILABLE IN THIS BUILD'); break;
      case 'store-view-family': this.armory.family = t.dataset.fam; this.armory.page = 0; this.armory.tab = 'ROUNDS'; this.showScreen('armory'); break;

      // ---- ARMORY ----
      case 'arm-tab': this.armory.tab = t.dataset.tab; this.render(); break;
      case 'arm-prev': this.armory.page = Math.max(0, this.armory.page - 1); this.render(); break;
      case 'arm-next': this.armory.page = Math.min(this._armoryPages() - 1, this.armory.page + 1); this.render(); break;
      case 'open-round': this.roundFileKey = t.dataset.key; this.showScreen('roundfile'); break;
      case 'car-prev': case 'car-next': {
        const i = FLAT_ROUNDS.indexOf(this.roundFileKey);
        const j = act === 'car-prev' ? Math.max(0, i - 1) : Math.min(FLAT_ROUNDS.length - 1, i + 1);
        this.roundFileKey = FLAT_ROUNDS[j];
        this.render();
        break;
      }
      case 'buy-round': {
        const k = t.dataset.key;
        if (this.progress.ownsRound(k)) break;
        if (!this.progress.needsMet(k)) {
          this.toast(`LOCKED · NEEDS ${(ROUNDS[k].unlock.needs || '').replace(/_/g, ' ')}`);
        } else if (!this.progress.buyRound(k)) {
          this.toast('NOT ENOUGH COINS');
        } else {
          this.toast(`${ROUNDS[k].name} UNLOCKED`);
        }
        this.render();
        break;
      }
      case 'try-round': {
        const k = t.dataset.key;
        if (!ROUNDS[k]) break;
        this.startGameplay('range', { mode: 'range', round: k });
        break;
      }
      case 'pv-replay': if (this.preview) this.preview.replay(); break;
      case 'pv-slow':
        if (this.preview) {
          // brief cyan focus border before the text flips yellow (catalog)
          t.classList.add('slow-focus');
          setTimeout(() => t.classList.remove('slow-focus'), 90);
          this.preview.setSlow(!this.preview.slow);
        }
        break;
      case 'pv-cut': {
        if (this.preview) {
          const on = this.preview.toggleCutaway();
          t.classList.toggle('cut-on', on);
        }
        break;
      }

      // ---- CAMPAIGN ----
      case 'camp-prev': this.chapter = Math.max(1, this.chapter - 1); this.render(); break;
      case 'camp-next': this.chapter = Math.min(CHAPTER_COUNT, this.chapter + 1); this.render(); break;
      case 'camp-help': this.toast('CLEAR EACH STAGE TO UNLOCK THE NEXT — CLEAR ALL 5 TO OPEN THE NEXT CHAPTER'); break;
      case 'play-stage': {
        const n = Number(t.dataset.stage);
        if (this.progress.stageUnlocked(n)) this.startStage(n);
        break;
      }

      // ---- modals ----
      case 'close-modal': this.closeModal(); break;
      case 'am-fam': this.armoryModalFamily = t.dataset.fam; this._reopenArmoryModal(); break;
      case 'am-select': {
        const k = t.dataset.key;
        const r = ROUNDS[k];
        if (this.progress.ownsRound(k)) {
          g.selectRound(k);
          this.closeModal();
        } else if (!this.progress.needsMet(k)) {
          this.toast(`LOCKED · NEEDS ${(r.unlock.needs || '').replace(/_/g, ' ')}`);
        } else if (this.progress.buyRound(k)) {
          g.selectRound(k);
          this.toast(`${r.name} UNLOCKED + LOADED`);
          this.closeModal();
        } else {
          this.toast(`NOT ENOUGH COINS · NEEDS ${fmt(r.unlock.cost)}`);
        }
        break;
      }
      case 'pb-replay': {
        const idx = Number(t.dataset.idx);
        const log = g.shotLog[idx];
        if (!log) break;
        this.modalKind = null; this._modal = '';
        if (this.loop) this.loop.timeScale = g.timeScale || 1;
        this.render();
        if (this.mode === 'gameplay') {
          g.replayShot(log);
          if (this.loop) this.loop.timeScale = g.timeScale || 1;
        }
        break;
      }
      case 'copy-save': {
        const ta = this.el.querySelector('#save-area');
        if (ta) {
          ta.select();
          let ok = false;
          try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
          this.toast(ok ? 'SAVE DATA COPIED' : 'SAVE DATA SELECTED — COPY MANUALLY');
        }
        break;
      }
      case 'import-save': {
        const ta = this.el.querySelector('#save-area');
        if (!ta) break;
        if (this.progress.importSave(ta.value)) {
          this.toast('SAVE DATA IMPORTED');
          this.chapter = Math.min(CHAPTER_COUNT, Math.floor((this.progress.nextStage() - 1) / 5) + 1);
          this._modal = this.tplSettings();
          this.render();
        } else this.toast('INVALID SAVE DATA');
        break;
      }
      case 'reset-progress': {
        if (t.dataset.armed === '1') {
          this.progress.reset();
          this.toast('PROGRESS RESET');
          this._modal = this.tplSettings();
          this.render();
        } else {
          t.dataset.armed = '1';
          t.textContent = 'TAP AGAIN TO RESET';
        }
        break;
      }

      // ---- rating modal ----
      case 'rating-retry': {
        const r = this._ratingResult;
        this.closeModal();
        if (r) this.startStage(r.stage.num);
        break;
      }
      case 'rating-next': {
        const r = this._ratingResult;
        this.closeModal();
        if (r) this.startStage(Math.min(140, r.stage.num + 1));
        break;
      }
      case 'rating-map': {
        const r = this._ratingResult;
        this.closeModal();
        this._keepChapter = true;
        this.chapter = r ? r.stage.ch : this.chapter;
        this.mode = 'menu';
        this.screen = 'campaign';
        this.render();
        this._keepChapter = false;
        break;
      }
      default: break;
    }
  }

  _reopenArmoryModal() {
    this._modal = this.tplArmoryModal();
    this.render();
  }

  _onChange(e) {
    const t = e.target;
    if (t.id === 'arm-family') {
      this.armory.family = t.value;
      this.armory.page = 0;
      this.render();
    } else if (t.id === 'set-haptics') {
      this.progress.data.settings.haptics = !!t.checked;
      this.progress.save();
      if (t.checked && navigator.vibrate) { try { navigator.vibrate(15); } catch (err) { /* ignore */ } }
    }
  }

  _armoryPages() {
    const fam = this.armory.family;
    if (fam === 'ALL') return ARMORY_PAGES.length;
    return Math.max(1, Math.ceil(familyRounds(fam).length / 8));
  }

  // ---------- templates: MAIN MENU / MORE / STORE ----------
  _topbar({ left = '', center = '', right = '' }) {
    return `<div class="ui-topbar">
      <div class="tb-left">${left}</div>
      <div class="tb-center">${center}</div>
      <div class="tb-right">${right}</div>
    </div>`;
  }

  _coins() { return `<span class="coin-chip"><i class="coin"></i>${fmt(this.progress.coins)}</span>`; }

  tplMenu() {
    const nextStage = this.progress.nextStage();
    const totalStars = Object.values(this.progress.data.stars).reduce((a, b) => a + b, 0);
    const lv = 1 + Math.floor(totalStars / 9);
    const xp = totalStars * 100;
    const xpNext = Math.max(900, lv * 900);
    return `<div class="screen menu-screen">
      <div class="hazard-bar"></div>
      ${this._topbar({
        left: `<span class="tb-icon">☰</span><span class="tb-icon">✉</span><span class="tb-icon">◔</span><span class="tb-icon">★</span>`,
        center: `<div class="menu-center"><div class="logo-badge">IMPACT LAB</div><div class="xp-strip">${fmt(xp)}/${fmt(xpNext)} XP • LV ${lv}: Silver finish</div></div>`,
        right: `<span class="lv-chip">LV ${lv}</span>${this._coins()}<button class="coin-plus" data-act="nav" data-to="store" type="button" aria-label="Store">+</button>`,
      })}
      <div class="menu-body">
        <div class="menu-main panel">
          <div class="menu-main-art">${menuArt()}<span class="menu-newbest">NEW BEST</span></div>
          <div class="menu-main-info">
            <div class="menu-kicker">CAMPAIGN</div>
            <div class="menu-title">PLAY CAMPAIGN</div>
            <div class="menu-sub">CAMPAIGN: STAGE ${nextStage}</div>
            <div class="menu-sub dim">Battle bonus 0/3 today</div>
            <div class="menu-actions">
              <button class="btn-yellow" data-act="nav" data-to="campaign" type="button">PLAY ▶</button>
              <button class="panel btn" data-act="nav" data-to="campaign" type="button">STAGES</button>
            </div>
          </div>
        </div>
        <div class="menu-side">
          <button class="menu-card panel" data-act="fortress-battle" type="button">
            <div class="mc-top"><span class="mc-title">FORTRESS BATTLE</span><span class="vs-chip">VS</span></div>
            <div class="mc-sub">PVP ONLINE</div>
            <div class="mc-sub yellow">19 PLAYING NOW</div>
          </button>
          <button class="menu-card panel" data-act="nav" data-to="hub" type="button">
            <div class="mc-top"><span class="mc-title">PRACTICE RANGE</span></div>
            <div class="mc-sub">ALL 60 ROUNDS</div>
          </button>
          <button class="menu-card panel" data-act="open-sandbox" type="button">
            <div class="mc-top"><span class="mc-title">SANDBOX</span><span class="new-chip">NEW</span><span class="open-chip">OPEN</span></div>
            <div class="mc-sub">BUILD MODE</div>
          </button>
        </div>
      </div>
      <div class="bottom-nav">
        <button data-act="nav" data-to="armory" type="button">◉ ARMORY</button>
        <button data-act="nav" data-to="store" type="button">◆ STORE</button>
        <button data-act="nav" data-to="more" type="button">▦ MORE +</button>
      </div>
      <div class="hazard-bar"></div>
    </div>`;
  }

  tplMore() {
    const rowsL = [
      ['HOLD THE CORE', 'soon'], ['SIEGE TRIALS', ''], ['DAILY DROP', ''], ['DAILY GOALS', ''], ['SEASON', ''], ['LEADERBOARD', ''],
    ];
    const rowsR = [
      ['INVITE FRIENDS', ''], ['SETTINGS', 'settings'], ['GIVE FEEDBACK', ''], ['CHANGELOG', ''], ['SUPPORT', ''],
    ];
    const row = ([label, kind]) => {
      return `<button class="more-row" type="button" ${kind === 'settings' ? 'data-act="open-settings"' : 'data-act="soon"'}>
        <span class="mini">▦</span><span>${label}</span>${kind === 'soon' ? '<span class="soon-chip">SOON</span>' : ''}</button>`;
    };
    return `<div class="screen more-screen">
      <div class="hazard-bar"></div>
      ${this._topbar({
        left: `<button class="tb-pill" data-act="nav" data-to="menu" type="button">‹ BACK</button>`,
        center: `<div class="tb-title">MORE</div>`,
        right: this._coins(),
      })}
      <div class="more-grid" style="grid-template-columns:1fr 1fr">
        <div style="display:flex;flex-direction:column;gap:8px">${rowsL.map(row).join('')}</div>
        <div style="display:flex;flex-direction:column;gap:8px">${rowsR.map(row).join('')}</div>
      </div>
      <div class="hazard-bar"></div>
    </div>`;
  }

  tplStore() {
    const tab = this.storeTab;
    let body = '';
    if (tab === 'FEATURED') {
      body = `<div class="store-grid wide">
        <div class="store-card"><div class="sc-title">COMMANDER PASS</div><div class="sc-line">PERMANENT</div><div class="sc-line">2X COINS · GOLD FINISH</div><div class="sc-line">GOLD TRACKS</div><div class="sc-price">R$ 249</div><button class="btn-yellow" data-act="store-buy" type="button" style="min-height:36px;font-size:12px">OPEN</button></div>
        <div class="store-card"><div class="sc-title">SEASON PASS</div><div class="sc-line">SEASON 1 ENDS NOV 3</div><div class="sc-line">WORTH 24,000+ COINS</div><div class="sc-price">R$ 499</div><button class="btn-yellow" data-act="store-buy" type="button" style="min-height:36px;font-size:12px">SEASON</button></div>
        <div class="store-card"><div class="sc-title">PATRON PACKS</div><div class="sc-line">SUPPORT THE GAME</div><div class="sc-line">COINS + PATRON FINISH</div><div class="sc-price">OPEN</div><button class="btn-yellow" data-act="store-buy" type="button" style="min-height:36px;font-size:12px">VIEW</button></div>
      </div>`;
    } else if (tab === 'COLLECTIONS') {
      const owned = (fam) => familyRounds(fam).filter((k) => this.progress.ownsRound(k)).length;
      const total = (fam) => familyRounds(fam).length;
      body = `<div class="store-grid">
        <div class="store-card"><div class="sc-title">SOFT SHOT COLLECTION</div><div class="sc-line">4 ROUNDS</div><div class="sc-line">${owned('SOFT SHOT')} OWNED</div><div class="sc-price">COINS ${fmt(24000)}</div><button class="panel btn" data-act="store-view-family" data-fam="SOFT SHOT" type="button">VIEW</button></div>
        <div class="store-card"><div class="sc-title">HESH COLLECTION</div><div class="sc-line">7 ROUNDS</div><div class="sc-line">${owned('HESH')} OWNED</div><div class="sc-price">COINS ${fmt(26000)}</div><button class="panel btn" data-act="store-view-family" data-fam="HESH" type="button">VIEW</button></div>
        <div class="store-card"><div class="sc-title">SOLID CORE COLLECTION</div><div class="sc-line">8 ROUNDS</div><div class="sc-line">${owned('SOLID CORE')} / 8 OWNED</div><div class="sc-price">COINS ${fmt(26350)}</div><button class="panel btn" data-act="store-view-family" data-fam="SOLID CORE" type="button">VIEW</button></div>
        <div class="store-card"><div class="sc-title">HEAT COLLECTION</div><div class="sc-line">4 ROUNDS</div><div class="sc-line">${owned('HEAT')} / 4 OWNED</div><div class="sc-price">COINS ${fmt(15500)}</div><button class="panel btn" data-act="store-view-family" data-fam="HEAT" type="button">VIEW</button></div>
      </div>`;
    } else {
      body = `<div class="store-grid">
        <div class="store-card"><div class="sc-title">1,400 COINS</div><div class="sc-line">+1,400 BONUS</div><div class="sc-price">R$ 69</div><button class="btn-yellow" data-act="store-buy" type="button" style="min-height:36px;font-size:12px">BUY</button></div>
        <div class="store-card"><div class="sc-title">3,000 COINS</div><div class="sc-line">+9% COINS</div><div class="sc-price">R$ 139</div><button class="btn-yellow" data-act="store-buy" type="button" style="min-height:36px;font-size:12px">BUY</button></div>
        <div class="store-card"><div class="sc-title">8,000 COINS</div><div class="sc-line">+12% COINS</div><div class="sc-price">R$ 349</div><button class="btn-yellow" data-act="store-buy" type="button" style="min-height:36px;font-size:12px">BUY</button></div>
        <div class="store-card"><div class="sc-title">17,500 COINS</div><div class="sc-line">BEST VALUE!</div><div class="sc-price">R$ 699</div><button class="btn-yellow" data-act="store-buy" type="button" style="min-height:36px;font-size:12px">BUY</button></div>
      </div>`;
    }
    const tabBtn = (id, label) => `<button class="store-tab ${tab === id ? 'active' : ''}" data-act="store-tab" data-tab="${id}" type="button">${label}</button>`;
    return `<div class="screen store-screen">
      <div class="hazard-bar"></div>
      ${this._topbar({
        left: `<button class="tb-pill" data-act="nav" data-to="menu" type="button">‹ BACK</button>`,
        center: `<div class="tb-title">STORE</div>`,
        right: this._coins(),
      })}
      <div class="screen-body">
        <div class="store-chips"><span class="store-chip">FIRST COIN PACK</span><span class="store-chip yellow">DOUBLE COINS UP TO 72 HOURS</span><span class="store-chip">PREMIUM PASS</span><span class="store-chip">ONCE - NO TIME LIMIT</span></div>
        <div class="store-tabs">${tabBtn('FEATURED', 'FEATURED')}${tabBtn('COLLECTIONS', 'COLLECTIONS')}${tabBtn('COINS', 'COINS')}</div>
        ${body}
      </div>
      <div class="hazard-bar"></div>
    </div>`;
  }

  // ---------- ARMORY (full screen, T6.3) ----------
  tplArmory() {
    const { family, tab } = this.armory;
    this.armory.page = Math.min(this.armory.page, this._armoryPages() - 1);
    const pages = this._armoryPages();
    let keys;
    if (family === 'ALL') keys = ARMORY_PAGES[this.armory.page] || [];
    else {
      const list = familyRounds(family);
      keys = list.slice(this.armory.page * 8, this.armory.page * 8 + 8);
    }
    let grid = '';
    if (tab === 'LAUNCHER') {
      grid = `<div class="panel" style="grid-column:1/-1;padding:22px;font-weight:700;letter-spacing:0.06em;text-align:center">LAUNCHER · DEFAULT CANNON<br><span class="dim">LAUNCHER UPGRADES ARE NOT AVAILABLE IN THIS BUILD</span></div>`;
    } else if (tab === 'FORTRESS') {
      grid = `<div class="panel" style="grid-column:1/-1;padding:18px;font-weight:700;letter-spacing:0.06em;text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px">FORTRESS UPGRADES · ROOF PLATING / SIDE BUTTRESS / CORE ARMOR<br><span class="dim">BUY UPGRADES WITH COINS FROM THE PRACTICE RANGE HUB</span><button class="btn-yellow" data-act="nav" data-to="hub" type="button" style="min-height:38px">OPEN PRACTICE RANGE</button></div>`;
    } else if (tab === 'STYLES') {
      grid = `<div class="panel" style="grid-column:1/-1;padding:22px;font-weight:700;letter-spacing:0.06em;text-align:center">STYLES<br><span class="dim">STYLES ARE NOT AVAILABLE IN THIS BUILD</span></div>`;
    } else {
      grid = keys.map((k) => {
        const r = ROUNDS[k];
        const st = this.progress.roundStatus(k);
        const status = st === 'owned'
          ? `<div class="arm-status owned">✓ OWNED</div>`
          : `<div class="arm-status ${st === 'affordable' ? 'price' : 'locked'}">${st === 'needs' ? lockSvg(11) + ' ' : ''}◉ ${fmt(r.unlock.cost)}${st === 'needs' ? ' · LOCKED' : ''}</div>`;
        return `<button class="arm-card ${st === 'owned' ? 'owned' : ''}" data-act="open-round" data-key="${k}" type="button">
          <div class="arm-art">${segArt(r)}</div>
          <div class="arm-name">${esc(r.name)}</div>
          ${status}
        </button>`;
      }).join('');
    }
    const famOpts = ['ALL', ...Object.keys(FAMILIES)].map((f) => `<option value="${f}" ${f === family ? 'selected' : ''}>${f}</option>`).join('');
    return `<div class="screen armory-screen">
      <div class="hazard-bar"></div>
      ${this._topbar({
        left: `<button class="tb-pill" data-act="nav" data-to="menu" type="button">‹ BACK TO GAME</button>`,
        center: `<div class="tb-title">ARMORY</div>`,
        right: this._coins(),
      })}
      <div class="screen-body">
        <div class="arm-controls">
          <div class="arm-tabs">
            <button class="arm-tab ${tab === 'ROUNDS' ? 'active' : ''}" data-act="arm-tab" data-tab="ROUNDS" type="button">ROUNDS</button>
            <button class="arm-tab ${tab === 'LAUNCHER' ? 'active' : ''}" data-act="arm-tab" data-tab="LAUNCHER" type="button">LAUNCHER</button>
            <button class="arm-tab ${tab === 'FORTRESS' ? 'active' : ''}" data-act="arm-tab" data-tab="FORTRESS" type="button">FORTRESS</button>
            <button class="arm-tab ${tab === 'STYLES' ? 'active' : ''}" data-act="arm-tab" data-tab="STYLES" type="button">STYLES</button>
          </div>
          ${tab === 'ROUNDS' ? `<div class="arm-family">
            <span>FAMILY:</span>
            <select id="arm-family" aria-label="Family filter">${famOpts}</select>
          </div>` : ''}
        </div>
        <div class="arm-grid">${grid}</div>
        ${tab === 'ROUNDS' ? `<div class="arm-pager">
          <button class="pager-arrow" data-act="arm-prev" type="button" ${this.armory.page <= 0 ? 'disabled' : ''}>‹</button>
          <div class="pager-label">${this.armory.page + 1}/${pages}</div>
          <button class="pager-arrow" data-act="arm-next" type="button" ${this.armory.page >= pages - 1 ? 'disabled' : ''}>›</button>
        </div>` : ''}
      </div>
      <div class="hazard-bar"></div>
    </div>`;
  }

  // ---------- ROUND FILE (T6.4 + T7.1 preview) ----------
  tplRoundFile() {
    const key = this.roundFileKey;
    const r = ROUNDS[key] || ROUNDS.AP_SOLID_SHOT;
    const idx = Math.max(0, FLAT_ROUNDS.indexOf(key));
    const prevKey = FLAT_ROUNDS[idx - 1], nextKey = FLAT_ROUNDS[idx + 1];
    const st = this.progress.roundStatus(key);
    // materials effectiveness: left col Steel/Spaced/Concrete, right col Angled/Brick/Wood
    const cols = [
      [MAT_KEYS[0], MAT_KEYS[2], MAT_KEYS[4]], // Steel, Spaced plates, Concrete
      [MAT_KEYS[1], MAT_KEYS[3], MAT_KEYS[5]], // Angled steel, Brick, Wood
    ];
    const matRow = ([label, mk, sw]) => {
      const v = r.materials[mk] ?? 3;
      // catalog: green = best (4–5/5), yellow = mid (3/5), red = weak (1–2/5)
      const tone = v >= 4 ? 'green' : v === 3 ? 'yellow' : 'red';
      let segs = '';
      for (let i = 0; i < 5; i++) segs += `<i class="${i < v ? 'on ' + tone : ''}"></i>`;
      return `<div class="mat-row"><span class="mname">${label}</span><span class="mat-swatch" style="background:${sw}"></span><span class="mat-bar">${segs}</span></div>`;
    };
    let matHtml = '';
    for (let i = 0; i < 3; i++) matHtml += matRow(cols[0][i]) + matRow(cols[1][i]);

    const stats = STAT_DEFS.map(([label, sk, color]) => {
      const v = r.stats[sk]?.[0] ?? 5, word = r.stats[sk]?.[1] ?? '';
      let segs = '';
      for (let i = 0; i < 10; i++) segs += `<i class="${i < v ? 'on' : ''}" style="${i < v ? 'background:' + color : ''}"></i>`;
      return `<div class="stat-row"><div class="stat-label">${label}</div><div class="stat-bars">${segs}</div><div class="stat-rating">${esc(word)}</div></div>`;
    }).join('');

    const bestChips = (r.chips?.best || []).map((m) => `<span class="best-chip">◆ ${esc(m.toUpperCase())}</span>`).join('');
    const cutColors = (r.cutaway?.parts || []).map((p) => `<i style="background:${p[1]}" title="${esc(p[0])}"></i>`).join('');

    let action;
    if (st === 'owned') {
      action = `<button class="btn-green" type="button" disabled>OWNED ✓</button>`;
    } else if (st === 'needs') {
      const needName = ROUNDS[r.unlock.needs]?.name || r.unlock.needs;
      action = `<button class="btn-grey" type="button" disabled>LOCKED · NEEDS ${esc(needName)}</button>`;
    } else {
      action = `<button class="${st === 'affordable' ? 'btn-yellow' : 'btn-grey'}" data-act="buy-round" data-key="${key}" type="button">BUY ◉ ${fmt(r.unlock.cost)}</button>`;
    }
    // catalog p7 finding #1: LOCKED cards still open ROUND FILE + preview and
    // TRY IN RANGE stays available (practice trial; ownership does not change).
    const tryBtn = `<button class="btn-grey" data-act="try-round" data-key="${key}" type="button">TRY IN RANGE</button>`;

    const slot = (k, isCur) => {
      if (!k) return `<div class="car-slot">—</div>`;
      const rr = ROUNDS[k];
      const owned = this.progress.ownsRound(k);
      const cls = isCur ? 'this' : (owned ? 'owned' : '');
      let tag;
      if (isCur) tag = 'THIS';
      else if (owned) tag = 'OWNED';
      else if (r.unlock && r.unlock.needs === k) tag = 'NEXT'; // progression chain (APCR → APDS → FINNED DART)
      else tag = `◉ ${fmt(rr.unlock.cost)}`;
      return `<div class="car-slot ${cls}">${esc(rr.short || rr.name)} · ${tag}</div>`;
    };

    return `<div class="screen roundfile-screen">
      <div class="hazard-bar"></div>
      ${this._topbar({
        left: `<button class="tb-pill" data-act="nav" data-to="armory" type="button">‹ BACK</button>`,
        center: `<div class="tb-title">ROUND FILE</div>`,
        right: this._coins(),
      })}
      <div class="screen-body">
        <div class="rf-layout">
          <div class="rf-left">
            <div class="preview-panel panel" style="padding:6px">
              <div class="pv-viewport">
                <canvas id="pv-canvas"></canvas>
                <div id="pv-wipe" class="pv-wipe"></div>
                <div class="pv-title"><i></i>IMPACT PREVIEW</div>
                <div class="pv-plate">TEST PLATE: STEEL</div>
                <div id="pv-corner" class="pv-corner">FLAT</div>
                <div class="pv-buttons">
                  <button class="pv-btn replay" data-act="pv-replay" type="button">▶ REPLAY</button>
                  <button class="pv-btn" id="pv-slow" data-act="pv-slow" type="button">SLOW 0.25x</button>
                  <button class="pv-btn" id="pv-cut" data-act="pv-cut" type="button">CUTAWAY VIEW</button>
                </div>
              </div>
            </div>
            <div class="mats-panel panel">${matHtml}</div>
            <div class="rf-carousel">
              <button class="car-chev" data-act="car-prev" type="button" ${prevKey ? '' : 'disabled'}>‹</button>
              ${slot(prevKey, false)}${slot(key, true)}${slot(nextKey, false)}
              <button class="car-chev" data-act="car-next" type="button" ${nextKey ? '' : 'disabled'}>›</button>
            </div>
          </div>
          <div class="rf-right panel">
            <div class="cat-line">${esc(r.family)} · ${esc(r.sub)}</div>
            <div class="rf-name">${esc(r.name)}</div>
            <div class="rf-tags">
              <span class="tag-yellow">${esc(r.classTag)}</span>
              ${st === 'owned' ? '<span class="tag-green">✓ OWNED</span>' : `<span class="tag-lock">${lockSvg(10)} ◉ ${fmt(r.unlock.cost)} · LOCKED${st === 'needs' ? ' · NEEDS ' + esc((ROUNDS[r.unlock.needs]?.name || r.unlock.needs || '').toUpperCase()) : ''}</span>`}
            </div>
            <div class="hazard-divider"></div>
            <div style="display:flex;flex-direction:column;gap:4px">${stats}</div>
            <div class="best-chips">${bestChips}</div>
            <div class="cutaway-panel">
              <div class="cut-title">CUTAWAY</div>
              <div class="cut-swatches">${cutColors}</div>
              <div class="cut-desc">${esc(r.cutaway?.desc || '')}</div>
            </div>
            <div class="rf-actions">${action}${tryBtn}</div>
          </div>
        </div>
      </div>
      <div class="hazard-bar"></div>
    </div>`;
  }

  // ---------- CAMPAIGN (T6.5) ----------
  tplCampaign() {
    const ch = getChapter(this.chapter) || CHAPTERS[0];
    const stars = this.progress.chapterStars(ch.n);
    const cards = ch.stages.map((st) => {
      const unlocked = this.progress.stageUnlocked(st.num);
      const s = this.progress.starsFor(st.num);
      const isNext = unlocked && s === 0;
      const numStr = String(st.num).padStart(2, '0');
      const lockText = st.num > 1 ? `Clear stage ${st.num - 1}` : 'LOCKED';
      const lock = !unlocked ? `<div class="stage-lock"><span class="lock-ico">${lockSvg(22)}</span><span>${esc(lockText)}</span></div>` : '';
      const newTag = isNext ? `<div class="stage-new"><span class="new-chip">NEW</span><span class="play">PLAY ▶</span></div>` : '';
      return `<button class="stage-card ${unlocked ? '' : 'locked'} ${isNext ? 'next' : ''}" ${unlocked ? `data-act="play-stage" data-stage="${st.num}"` : ''} type="button">
        <div class="stage-corner">CH ${ch.n}</div>
        ${newTag}
        <div class="stage-thumb">${stageThumb(st.rig, st.num)}</div>
        <div class="stage-num">${numStr}</div>
        <div class="stage-name">${esc(st.name)}</div>
        <div class="stage-stars">${starsHtml(s)}</div>
        ${lock}
      </button>`;
    }).join('');
    return `<div class="screen campaign-screen chapter-cut">
      <div class="hazard-bar"></div>
      <div class="camp-head">
        <div style="display:flex;align-items:center;gap:8px">
          <button class="tb-pill" data-act="nav" data-to="menu" type="button">‹ BACK</button>
          <div class="camp-nav">
            <span>CH ${ch.n}/${CHAPTER_COUNT}</span><span class="camp-count">• ${stars}/15</span>
            <span>${esc(ch.name)}</span>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <button class="tb-pill" data-act="camp-help" type="button" aria-label="Help">?</button>
          ${this._coins()}
        </div>
      </div>
      <button class="ch-arrow left" data-act="camp-prev" type="button" ${ch.n <= 1 ? 'disabled' : ''}>‹</button>
      <button class="ch-arrow right" data-act="camp-next" type="button" ${ch.n >= CHAPTER_COUNT ? 'disabled' : ''}>›</button>
      <div class="camp-body">
        <div class="stage-grid draw-in">${cards}</div>
        <div class="camp-side panel">
          ${ch.n < CHAPTER_COUNT
            ? `<div class="k">NEXT CHAPTER</div>
               <div class="next-name">${ch.n + 1} - ${esc(CHAPTERS[ch.n].name)}</div>
               <div class="stars-line">★ ${this.progress.chapterStars(ch.n + 1)}/15</div>
               <div class="big-stars">${starsHtml(Math.round(this.progress.chapterStars(ch.n + 1) / 5))}</div>
               <div class="unlock-line">Unlock: Clear stage ${ch.n * 5} (${esc(ch.stages[4].name)})</div>`
            : `<div class="k">CAMPAIGN</div><div class="next-name">ALL CHAPTERS</div>
               <div class="stars-line">★ ${stars}/15</div>
               <div class="unlock-line">Final chapter — THE GRAND BASTION.</div>`}
        </div>
      </div>
      <div class="hazard-bar"></div>
    </div>`;
  }

  // ---------- PRACTICE RANGE hub (T6.6) ----------
  tplHub() {
    const ownedCount = this.progress.data.owned.length;
    return `<div class="screen hub-screen">
      <div class="hazard-bar"></div>
      ${this._topbar({
        left: `<button class="tb-pill" data-act="nav" data-to="menu" type="button">‹ BACK</button>`,
        center: `<div class="tb-title">PRACTICE RANGE</div>`,
        right: `<button class="tb-pill" data-act="camp-help" type="button">?</button>${this._coins()}`,
      })}
      <div class="hub-cards">
        <button class="hub-card" data-act="open-range" type="button">
          <div class="hub-art">${hubArt('range')}</div>
          <div class="hub-text">
            <div class="hub-title">MATERIAL RANGE</div>
            <div class="hub-sub">ALL 60 ROUNDS · ${this.progress.data.owned.length}/60 UNLOCKED</div>
            <div class="hub-btns"><span class="tag-yellow">OPEN RANGE</span></div>
          </div>
        </button>
        <button class="hub-card" data-act="test-fortress" type="button">
          <div class="hub-art">${hubArt('fortress')}</div>
          <div class="hub-text">
            <div class="hub-title">TEST YOUR FORTRESS</div>
            <div class="hub-sub">YOUR FORTRESS / YOUR UPGRADES ON</div>
            <div class="hub-btns"><span class="tag-yellow">TEST</span><span class="tb-pill" data-act="fortress-change">CHANGE</span></div>
          </div>
        </button>
        <button class="hub-card" data-act="open-sandbox" type="button">
          <div class="hub-art">${hubArt('sandbox')}</div>
          <div class="hub-text">
            <div class="hub-title">SANDBOX</div>
            <div class="hub-sub">BUILD MODE / PRIVATE SERVER</div>
            <div class="hub-btns"><span class="tag-yellow">OPEN SANDBOX</span></div>
          </div>
        </button>
      </div>
      <div class="hazard-bar"></div>
    </div>`;
  }

  // ---------- modals ----------
  tplArmoryModal() {
    const fams = this.armoryModalFamily === 'ALL' ? Object.keys(FAMILIES) : [this.armoryModalFamily];
    const cur = this.game.roundKey;
    let body = '';
    for (const fam of fams) {
      const keys = familyRounds(fam);
      const ready = keys.filter((k) => this.progress.ownsRound(k)).length;
      const cards = keys.map((k) => {
        const r = ROUNDS[k];
        const owned = this.progress.ownsRound(k);
        const loaded = k === cur;
        const tag = loaded ? `<span class="am-tag loaded">LOADED</span>`
          : owned ? `<span class="am-tag owned">${esc(r.classTag)}</span>`
          : `<span class="am-tag locked">${lockSvg(10)} ◉ ${fmt(r.unlock.cost)}</span>`;
        return `<button class="am-card ${loaded ? 'loaded' : ''}" data-act="am-select" data-key="${k}" type="button">
          <span class="am-thumb">${segArt(r, 0.75)}</span>
          <span class="am-info"><span class="am-name">${esc(r.name)}</span>${tag}</span>
        </button>`;
      }).join('');
      body += `<div class="am-section-head"><span class="am-section-title">${esc(fam)}</span><span class="am-ready">${ready} / ${keys.length} READY</span></div><div class="am-grid">${cards}</div>`;
    }
    const chips = ['ALL', ...Object.keys(FAMILIES)].map((f) => `<button class="chip ${this.armoryModalFamily === f ? 'active' : ''}" data-act="am-fam" data-fam="${f}" type="button">${f}</button>`).join('');
    return `<div class="modal-ov">
      <div class="modal-card armory-modal">
        <div class="modal-head"><div class="modal-title">ARMORY</div><button class="modal-x" data-act="close-modal" type="button">✕</button></div>
        <div class="fam-chips">${chips}</div>
        <div class="am-scroll">${body}</div>
      </div>
    </div>`;
  }

  tplPlayback() {
    const log = this.game.shotLog || [];
    let rows = '';
    for (let i = log.length - 1; i >= 0; i--) {
      const s = log[i];
      rows += `<div class="shot-row">
        <div class="shot-main">
          <div class="shot-name">#${i + 1} · ${esc(s.roundName)} · ${s.phase}</div>
          <div class="shot-meta">POWER ${s.power} · ${s.mode} · ${s.destroyed} px struck${s.coreHit ? ' · CORE HIT' : ''} · SEED ${s.seed}</div>
        </div>
        <button class="shot-replay" data-act="pb-replay" data-idx="${i}" type="button">▶ REPLAY</button>
      </div>`;
    }
    return `<div class="modal-ov">
      <div class="modal-card playback-card">
        <div class="modal-head"><div class="modal-title">VIEW &amp; PLAYBACK</div><button class="modal-x" data-act="close-modal" type="button">✕</button></div>
        ${log.length ? `<div class="shot-list">${rows}</div><div class="dim">REPLAY RE-RUNS THE SHOT FROM A FRESH SCENE WITH ITS SEEDED RNG — SAME RESULT.</div>`
          : `<div class="empty-note">NO SHOTS YET — FIRE A ROUND FIRST.</div>`}
      </div>
    </div>`;
  }

  tplSettings() {
    const h = !!this.progress.data.settings.haptics;
    return `<div class="modal-ov">
      <div class="modal-card settings-card">
        <div class="modal-head"><div class="modal-title">SETTINGS</div><button class="modal-x" data-act="close-modal" type="button">✕</button></div>
        <label class="set-row">HAPTICS (OPTIONAL)<input type="checkbox" id="set-haptics" ${h ? 'checked' : ''}></label>
        <div class="set-row" style="display:block">
          <div style="margin-bottom:4px">SAVE DATA · EXPORT / IMPORT (localStorage)</div>
          <textarea class="save-area" id="save-area" spellcheck="false">${esc(this.progress.exportSave())}</textarea>
        </div>
        <div class="settings-actions">
          <button class="panel btn" data-act="copy-save" type="button">EXPORT (COPY)</button>
          <button class="panel btn" data-act="import-save" type="button">IMPORT FROM BOX</button>
          <button class="panel btn" data-act="reset-progress" type="button">RESET PROGRESS</button>
        </div>
      </div>
    </div>`;
  }

  // T8.3 TEST YOUR FORTRESS upgrade modal (hub → CHANGE): spend campaign coins.
  tplFortressUp() {
    let rows = '';
    const keys = Object.keys(FORTRESS_UPGRADES);
    for (const k of keys) {
      const u = FORTRESS_UPGRADES[k];
      const lv = this.progress.fortLevel(k);
      const max = this.progress.fortMax(k);
      const cost = this.progress.fortNextCost(k);
      const afford = cost != null && this.progress.coins >= cost;
      let pips = '';
      for (let i = 0; i < max; i++) pips += `<i class="fu-pip ${i < lv ? 'on' : ''}"></i>`;
      const btn = cost == null
        ? `<span class="fu-max">MAX</span>`
        : `<button class="btn-yellow fu-buy ${afford ? '' : 'off'}" data-act="fort-buy" data-key="${k}" type="button">${lockSvg(0)}◉ ${fmt(cost)}</button>`;
      rows += `<div class="fu-row">
        <div class="fu-main"><div class="fu-name">${esc(u.name)}</div><div class="fu-desc">${esc(u.desc)}</div></div>
        <div class="fu-pips">${pips}</div>
        ${btn}
      </div>`;
    }
    return `<div class="modal-ov">
      <div class="modal-card fortress-card">
        <div class="modal-head"><div class="modal-title">TEST YOUR FORTRESS</div><button class="modal-x" data-act="close-modal" type="button">✕</button></div>
        <div class="rating-sub">YOUR FORTRESS / YOUR UPGRADES ON</div>
        ${rows}
        <div class="settings-actions">
          <button class="btn-yellow" data-act="fort-test" type="button" style="min-height:44px">TEST YOUR FORTRESS ▶</button>
          <span class="fu-coins"><i class="coin"></i>${fmt(this.progress.coins)} COINS</span>
        </div>
      </div>
    </div>`;
  }

  tplRating(res) {
    const st = res.stage;
    const title = res.cleared ? `STAGE ${st.num} COMPLETE` : 'STAGE FAILED';
    return `<div class="modal-ov">
      <div class="modal-card rating-card">
        <div class="modal-title ${res.cleared ? '' : 'cyan'}">${title}</div>
        <div class="rating-sub">CH ${st.ch} · ${esc(st.name)}</div>
        <div class="rating-stars">${starsHtml(res.stars)}</div>
        <div class="rating-sub">SHOTS USED ${res.shotsUsed} / ${st.shots} · ${res.destroyed} PX DESTROYED</div>
        ${res.cleared ? `<div class="rating-coins">+ ${fmt(res.coins)} COINS</div>` : `<div class="rating-sub">CORE INTACT — TRY AGAIN</div>`}
        <div class="rating-actions">
          <button class="btn-grey" data-act="rating-retry" type="button">RETRY</button>
          ${res.cleared && st.num < 140 ? `<button class="btn-yellow" data-act="rating-next" type="button" style="min-height:44px">NEXT STAGE ▶</button>` : ''}
          <button class="panel btn" data-act="rating-map" type="button">BACK TO MAP</button>
        </div>
      </div>
    </div>`;
  }
}
