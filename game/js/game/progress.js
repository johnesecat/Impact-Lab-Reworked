// Progression + economy store (TASKS T8.5). Static-site safe: everything in
// localStorage; nothing starts owned except the free starter round
// (AP_SOLID_SHOT, cost 0 — still goes through the unlock/own flow).
// Fresh profile: 0 coins, 1 starter round, 0 stars.

import { ROUNDS } from './rounds.js';

const SAVE_KEY = 'impactlab_save_v1';

// T8.3 fortress upgrades (spend campaign coins; change the TEST YOUR FORTRESS rig)
export const FORTRESS_UPGRADES = {
  roof: { name: 'ROOF PLATING', desc: 'Adds steel rows on the roof', costs: [300, 700, 1500] },
  brace: { name: 'SIDE BUTTRESS', desc: 'Adds steel buttress columns', costs: [250, 600, 1200] },
  core: { name: 'CORE ARMOR', desc: 'Adds a steel shell around the core', costs: [400, 900, 1800] },
};

function freshFortress() { return { roof: 0, brace: 0, core: 0 }; }

function freshSave() {
  return {
    v: 1,
    coins: 0,
    owned: ['AP_SOLID_SHOT'],   // starter round (unlock cost 0) — nothing else pre-owned
    stars: {},                  // { [stageNumber]: 0..3 }
    settings: { haptics: false },
    fortress: freshFortress(),  // { roof, brace, core } upgrade levels 0..3
    seedBase: 1337,
  };
}

export class Progress {
  constructor() {
    this.data = freshSave();
    this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      if (d && typeof d === 'object') {
        this.data = { ...freshSave(), ...d };
        if (!Array.isArray(this.data.owned)) this.data.owned = ['AP_SOLID_SHOT'];
        if (!this.data.owned.includes('AP_SOLID_SHOT')) this.data.owned.unshift('AP_SOLID_SHOT');
        if (typeof this.data.coins !== 'number' || !isFinite(this.data.coins)) this.data.coins = 0;
        if (!this.data.stars || typeof this.data.stars !== 'object') this.data.stars = {};
        if (!this.data.settings) this.data.settings = { haptics: false };
        if (!this.data.fortress || typeof this.data.fortress !== 'object') this.data.fortress = freshFortress();
        for (const k of Object.keys(FORTRESS_UPGRADES)) {
          const v = Number(this.data.fortress[k]);
          this.data.fortress[k] = Math.max(0, Math.min(FORTRESS_UPGRADES[k].costs.length, isFinite(v) ? Math.floor(v) : 0));
        }
      }
    } catch (e) { /* corrupted storage → fresh profile */ }
  }

  save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(this.data)); } catch (e) { /* private mode */ }
  }

  reset() {
    this.data = freshSave();
    this.save();
  }

  exportSave() { return JSON.stringify(this.data, null, 2); }

  importSave(text) {
    try {
      const d = JSON.parse(text);
      if (!d || typeof d !== 'object' || typeof d.coins !== 'number' || !Array.isArray(d.owned)) return false;
      this.data = { ...freshSave(), ...d };
      this.data.fortress = { ...freshFortress(), ...(d.fortress && typeof d.fortress === 'object' ? d.fortress : {}) };
      this.save();
      return true;
    } catch (e) { return false; }
  }

  // ---------- coins ----------
  addCoins(n) { this.data.coins = Math.max(0, (this.data.coins || 0) + n); this.save(); }
  get coins() { return this.data.coins || 0; }

  // ---------- rounds ----------
  ownsRound(key) { return !!ROUNDS[key] && this.data.owned.includes(key); }

  // Dependency met = the `needs` round is owned (filmed rule: FINNED DART
  // "LOCKED · needs APDS Sabot").
  needsMet(key) {
    const r = ROUNDS[key];
    if (!r) return false;
    return !r.unlock.needs || this.ownsRound(r.unlock.needs);
  }

  roundStatus(key) {
    if (!ROUNDS[key]) return 'locked';
    if (this.ownsRound(key)) return 'owned';
    if (!this.needsMet(key)) return 'needs';
    return this.coins >= (ROUNDS[key].unlock.cost || 0) ? 'affordable' : 'locked';
  }

  buyRound(key) {
    const r = ROUNDS[key];
    if (!r || this.ownsRound(key)) return true;
    if (!this.needsMet(key)) return false;
    const cost = r.unlock.cost || 0;
    if (this.coins < cost) return false;
    this.data.coins -= cost;
    this.data.owned.push(key);
    this.save();
    return true;
  }

  // ---------- fortress upgrades (T8.3) ----------
  fortLevel(k) { return (this.data.fortress && this.data.fortress[k]) || 0; }
  fortMax(k) { return FORTRESS_UPGRADES[k] ? FORTRESS_UPGRADES[k].costs.length : 0; }
  fortNextCost(k) {
    const u = FORTRESS_UPGRADES[k];
    if (!u) return null;
    const lv = this.fortLevel(k);
    return lv >= u.costs.length ? null : u.costs[lv];
  }
  buyFortUpgrade(k) {
    const cost = this.fortNextCost(k);
    if (cost == null || this.coins < cost) return false;
    if (!this.data.fortress) this.data.fortress = freshFortress();
    this.data.coins -= cost;
    this.data.fortress[k] = this.fortLevel(k) + 1;
    this.save();
    return true;
  }

  // ---------- campaign ----------
  starsFor(n) { return this.data.stars[n] || 0; }

  highestCleared() {
    let h = 0;
    for (const k of Object.keys(this.data.stars)) {
      const n = Number(k), s = this.data.stars[k];
      if (s > 0 && n > h) h = n;
    }
    return h;
  }

  recordStage(n, stars) {
    const prev = this.data.stars[n] || 0;
    if (stars > prev) this.data.stars[n] = stars;
    this.save();
    return stars - prev;
  }

  // Stage n unlocked if it is the next stage after the highest cleared one.
  stageUnlocked(n) { return n <= this.highestCleared() + 1; }

  // Each chapter gated by "Clear stage <prev chapter last>" (TASKS T6.5).
  chapterUnlocked(ch) { return ch === 1 || this.highestCleared() >= (ch - 1) * 5; }

  chapterStars(ch) {
    let x = 0;
    for (let i = 0; i < 5; i++) x += this.starsFor((ch - 1) * 5 + i + 1);
    return x;
  }

  // Next stage the player should play (PLAY CAMPAIGN button on main menu).
  nextStage() {
    const h = this.highestCleared();
    return Math.min(140, h + 1);
  }

  // Next stage inside the current chapter that is unlocked but unplayed.
  chapterNextUnplayed(ch) {
    for (let i = 1; i <= 5; i++) {
      const n = (ch - 1) * 5 + i;
      if (this.stageUnlocked(n) && this.starsFor(n) === 0) return n;
    }
    return null;
  }
}
