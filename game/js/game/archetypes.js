// ============================================================================
// Impact archetypes (TASKS T3.3) — per-family behavior parameters consumed by
// game.js. Every key matches ROUNDS[...].archetype. Behaviors transcribed from
// the 25 card videos; unfilmed families (hesh/he/hybrid) follow guide §5.6/§5.9
// and are tuned at the T3.3 acceptance passes.
//
//   dmgRadius / dmgScale — contact damage footprint & multiplier
//   selfConsume          — projectile eats itself on contact (soft/crumble)
//   canRicochet          — may enter the §6.3 ricochet regime
//   reflectMul           — velocity retained on ricochet (bankshot keeps more)
//   brakeOnContact       — one-time KE dump when the hit lands (soft family)
//   spreadOnContact      — perpendicular petaling shove (squash/mushroom/petal)
//   deflectRemnant       — slow remnant deflects up-slope on glancing hits
//   rebound              — heavy block bounces back off flat plates (ANVIL)
//   splitInFlight        — capsule separates into two halves (SPLITTER)
//   sabotDiscard         — rear sabot petals may detach at cutaway swap (APDS)
//   splitOnPerforation   — body snaps into 2 curved fragments past the exit
//   heatJet              — shaped charge: burn in place, then jet / surface slug
//   scab                 — HESH: squash head blows a back-face crescent off
//   detonate             — HE: radial blast on first contact
//   detonateInside       — APHE hybrid: penetrate, then burst inside/at exit
//   airburst             — RAINMAKER: burst just before the target, molten rain
//   fragments            — FRAGMENTATION: detonation throws hot fragment cells
// ============================================================================

export const ARCHETYPES = {
  // ---- SOLID CORE (filmed) ----
  ap:         { dmgRadius: 1.1, dmgScale: 1.00, selfConsume: 0.00, canRicochet: true,  reflectMul: 0.55 },
  apc:        { dmgRadius: 1.2, dmgScale: 1.05, selfConsume: 0.10, canRicochet: true,  reflectMul: 0.55 },
  sabot:      { dmgRadius: 0.9, dmgScale: 0.90, selfConsume: 0.00, canRicochet: false, sabotDiscard: true },
  breaker:    { dmgRadius: 1.5, dmgScale: 1.25, selfConsume: 0.35, canRicochet: false, brakeOnContact: 0.25 },
  wedge:      { dmgRadius: 1.3, dmgScale: 1.15, selfConsume: 0.15, canRicochet: true,  reflectMul: 0.50 },
  bankshot:   { dmgRadius: 1.0, dmgScale: 0.90, selfConsume: 0.50, canRicochet: true,  reflectMul: 0.78, brakeOnContact: 0.45 },
  drill:      { dmgRadius: 0.9, dmgScale: 1.30, selfConsume: 0.10, canRicochet: false },
  sidewinder: { dmgRadius: 1.1, dmgScale: 1.00, selfConsume: 0.10, canRicochet: false, splitOnPerforation: true },
  // ---- SOFT SHOT (filmed) — never ricochet; squash, lodge, or deflect ----
  // Hard continuous brake: the filmed squash kills the slug's speed against
  // the face in a few tenths of a second (p14–p21) — no steel perforation.
  squash:     { dmgRadius: 1.6, dmgScale: 0.90, selfConsume: 0.60, canRicochet: false, brakeOnContact: 0.80, spreadOnContact: 0.18, deflectRemnant: true },
  mushroom:   { dmgRadius: 1.7, dmgScale: 1.00, selfConsume: 0.55, canRicochet: false, brakeOnContact: 0.80, spreadOnContact: 0.22, deflectRemnant: true },
  petal:      { dmgRadius: 1.6, dmgScale: 0.90, selfConsume: 0.60, canRicochet: false, brakeOnContact: 0.80, spreadOnContact: 0.26, deflectRemnant: true },
  anvil:      { dmgRadius: 1.8, dmgScale: 1.40, selfConsume: 0.30, canRicochet: false, brakeOnContact: 0.50, spreadOnContact: 0.10, rebound: true },
  splitter:   { dmgRadius: 1.6, dmgScale: 0.85, selfConsume: 0.60, canRicochet: false, brakeOnContact: 0.80, spreadOnContact: 0.18, splitInFlight: true },
  // ---- HEAT (filmed) — burn in place; jet on square hits, slug on slopes ----
  // The dart does NOT burrow (p22–p25: it stops at the face and burns; only
  // the jet penetrates) — near-zero kinetic damage + full brake.
  heat:       { dmgRadius: 1.2, dmgScale: 0.15, selfConsume: 0.00, canRicochet: false, brakeOnContact: 0.92, heatJet: true },
  // ---- HESH (unfilmed family; guide §5.9 scab regime) ----
  hesh:       { dmgRadius: 1.4, dmgScale: 0.45, selfConsume: 0.50, canRicochet: false, brakeOnContact: 0.80, spreadOnContact: 0.20, scab: true },
  // ---- HIGH EXPLOSIVE (unfilmed family; guide §5.6/§5.9) ----
  he:         { dmgRadius: 1.2, dmgScale: 0.50, selfConsume: 0.00, canRicochet: false, detonate: true },
  // FRAGMENTATION — HE detonation that also throws high-velocity fragment
  // cells outward (guide §5.6 "adds high-velocity fragment pixels", T4 leftovers)
  frag:       { dmgRadius: 1.2, dmgScale: 0.50, selfConsume: 0.00, canRicochet: false, detonate: true, fragments: 10 },
  // RAINMAKER — airburst just before the target; the burst seeds a wide
  // molten-rain shower that pours down and soaks the surface below (guide §5.6,
  // gp2 f1920+: "impact from above onto roof: fireball + sparks on roofline;
  // molten rain pours down both sides").
  airburst:   { dmgRadius: 1.2, dmgScale: 0.50, selfConsume: 0.00, canRicochet: false, airburst: true },
  // ---- HYBRID (unfilmed family) ----
  hybrid:     { dmgRadius: 1.2, dmgScale: 0.90, selfConsume: 0.20, canRicochet: false, detonateInside: true },
};

// Shaped-charge jet tuning. jetDelay = contact→jet-emergence in SECONDS (RT).
// Filmed: STRONG JET ~20f ≈ 0.33 s; HEAT ROUND & DOUBLE JET ~43f ≈ 0.72 s.
export const JET = {
  speed: 500,          // long thin white needle (p22–p25)
  cols: 3, rows: 1,
  dmgScale: 2.2,
  radius: 1.7,         // wide enough to catch face pixels petaled ~1.5 px off
                       // the burn line by the dart's entry damage (p22–p25)
  heatMul: 3.0,
  maxTravel: 60,       // world px before the trace fades
};

// HE blast tuning (guide §5.6 fireball + radial starburst + vaporization).
export const BLAST = {
  radius: 7.0, dmg: 42, heat: 900, eject: 60,
  vaporR: 2.5,         // inner core removed outright
  hybridRadius: 4.0, hybridDmg: 26, hybridVaporR: 1.4,
  airburstRadius: 5.6, airburstDmg: 34, airburstVaporR: 1.7,
  airDist: 7,          // world px before the surface where RAINMAKER bursts
  rainRadius: 13, rainLife: 1.5, rainDrops: 28,
};

// HESH back-face scab (guide §5.9: crescent chunk off the far face, no front
// hole). dmg must one-shot a STEEL pixel (integrity 26) — the burst is instant.
export const SCAB = { maxThick: 9, radius: 2.2, dmg: 30, heat: 300, eject: 25 };

// Per-round spark-burst scale (T4 leftovers, gp4 f1650–1709 vs f2258–2310):
//   Bonded Mushroom = COMPACT bloom (few, short sparks) + lodged white-hot glow
//   Sabot Heat      = MASSIVE GOLDEN STARBURST (dozens of long radiating streaks)
// sparkScale multiplies spark counts + streak speed; `gold` tints the burst;
// `starburst` adds a full-circle long-streak burst on jet/HE events.
export const ROUND_FX = {
  AP_SOLID_SHOT:     { sparkScale: 1.0 },
  APC_CAPPED:        { sparkScale: 1.0 },
  SOFT_NOSE:         { sparkScale: 0.6, compact: true },
  PANCAKE:           { sparkScale: 0.6, compact: true },
  PETAL:             { sparkScale: 0.6, compact: true },
  BONDED_MUSHROOM:   { sparkScale: 0.45, compact: true },   // gp4 f1650: compact bloom
  CRUSHER:           { sparkScale: 0.6, compact: true },
  HEAVY_SOFT_SHOT:   { sparkScale: 0.7, compact: true },
  CUFF:              { sparkScale: 0.6, compact: true },
  SPLITTER:          { sparkScale: 0.55, compact: true },
  ANVIL:             { sparkScale: 0.65, compact: true },
  HEAT_ROUND:        { sparkScale: 1.3, gold: true },
  STRONG_JET:        { sparkScale: 1.6, gold: true, starburst: true },
  DOUBLE_JET:        { sparkScale: 1.8, gold: true, starburst: true },
  WIDE_JET:          { sparkScale: 1.7, gold: true, starburst: true },
  CROSSFIRE:         { sparkScale: 1.7, gold: true, starburst: true },
  SABOT_HEAT:        { sparkScale: 2.8, gold: true, starburst: true }, // gp4 f2280: giant starburst
  DOUBLE_STRIKE:     { sparkScale: 1.9, gold: true, starburst: true },
  CORONET:           { sparkScale: 1.6, gold: true, starburst: true },
  FORKET:            { sparkScale: 1.6, gold: true, starburst: true },
  ROOFBREAKER:       { sparkScale: 1.8, gold: true, starburst: true },
  NEEDLE_JET:        { sparkScale: 1.4, gold: true },
  HESH_ROUND:        { sparkScale: 0.8 },
  HE_BLAST:          { sparkScale: 1.5, gold: true, starburst: true },
  HE_DEMOLITION:     { sparkScale: 1.6, gold: true, starburst: true },
  FRAGMENTATION:     { sparkScale: 1.2, gold: true, fragments: 10 },
  THERMAL:           { sparkScale: 1.5, gold: true, starburst: true },
  RAINMAKER:         { sparkScale: 0.9, gold: true },
  CROWDBURST:        { sparkScale: 1.5, gold: true, starburst: true },
  OBSTACLE_REDUCER:  { sparkScale: 1.6, gold: true, starburst: true },
  FOUNDATION_BREAKER:{ sparkScale: 1.9, gold: true, starburst: true },
  PRESSURE_HAMMER:   { sparkScale: 1.7, gold: true, starburst: true },
  POPCORN_BURST:     { sparkScale: 1.4, gold: true, starburst: true },
  MELTDOWN:          { sparkScale: 1.8, gold: true, starburst: true },
};

// Family fallback when a round has no explicit ROUND_FX entry.
const FAMILY_FX = {
  'SOLID CORE':     { sparkScale: 1.0 },
  'SOFT SHOT':      { sparkScale: 0.6, compact: true },
  'HEAT':           { sparkScale: 1.3, gold: true },
  'HESH':           { sparkScale: 0.8 },
  'HIGH EXPLOSIVE': { sparkScale: 1.5, gold: true, starburst: true },
  'HYBRID':         { sparkScale: 1.2 },
};

export function getRoundFx(roundKey, round) {
  return ROUND_FX[roundKey] || FAMILY_FX[round?.family] || { sparkScale: 1.0 };
}
