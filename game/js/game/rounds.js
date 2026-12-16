// ============================================================================
// Round database — all 60 rounds (TASKS T3.2).
//
// Sources:
//   - catalog.md "CARD GROUND TRUTH" sections (25 card videos, read at 60fps)
//   - catalog.md ARMORY pages 1/8–8/8 (full 60-round roster + grid order)
//   - rendering-physics-guide.md §6 (part1/part2 close study)
//
// filmed: true  → stats, material bars, chips, cutaway transcribed from footage.
// filmed: false → name/family/armory slot are footage; stats, materials, prices
//                 and visuals are DERIVED from the family archetype (tuned at T3.3).
// REPLICA RULE (user): footage "OWNED" states belong to the reference account —
// this build ships nothing pre-owned; every round is unlockable via `unlock`.
// ============================================================================

// Rating words — label sets transcribed from filmed cards:
//   PEN: 5 MEDIUM · 6/7 GOOD · 8 HIGH · 10 TOP
//   DMG: 1–3 LOW · 4/5 MEDIUM · 6/7 GOOD · 8 HIGH   (filmed cards vary 7 GOOD vs HIGH;
//                                                   per-card labels below are verbatim)
//   VEL: 1/2 SLOW · 4/5/6 STANDARD · 8 FAST · 10 FASTEST
//   WGT: 1–3 LIGHT · 4–6 MEDIUM · 10 HEAVIEST
const PEN_L = v => v >= 9 ? 'TOP' : v >= 8 ? 'HIGH' : v >= 6 ? 'GOOD' : v >= 5 ? 'MEDIUM' : 'LOW';
const DMG_L = v => v >= 8 ? 'HIGH' : v >= 6 ? 'GOOD' : v >= 4 ? 'MEDIUM' : 'LOW';
const VEL_L = v => v >= 10 ? 'FASTEST' : v >= 8 ? 'FAST' : v >= 3 ? 'STANDARD' : 'SLOW';
const WGT_L = v => v >= 10 ? 'HEAVIEST' : v >= 7 ? 'HEAVY' : v >= 4 ? 'MEDIUM' : 'LIGHT';

// Stat-bar → gameplay-param derivation (10-seg bars):
//   speedMul = vel/5 · dmgMul = dmg/5 · basePen = pen/6 · massMul = wgt/3
const S = (pen, dmg, vel, wgt, labels) => ({
  pen: [pen, labels?.[0] ?? PEN_L(pen)],
  dmg: [dmg, labels?.[1] ?? DMG_L(dmg)],
  vel: [vel, labels?.[2] ?? VEL_L(vel)],
  wgt: [wgt, labels?.[3] ?? WGT_L(wgt)],
});
const GP = (st, over = {}) => ({
  basePen: over.basePen ?? st.pen[0] / 6,
  dmgMul:  over.dmgMul  ?? st.dmg[0] / 5,
  speedMul: over.speedMul ?? st.vel[0] / 5,
  massMul: over.massMul ?? st.wgt[0] / 3,
});
// Material bars shorthand (order fixed by the card UI): steel, spaced, concrete, angled, brick, wood
const M = (steel, spaced, concrete, angled, brick, wood) => ({ steel, spaced, concrete, angled, brick, wood });

// Palette (footage-measured hues; see materials.js + catalog color notes)
const C = {
  orange: '#E08A3C', darkOrange: '#C06A28', copper: '#C98A5A', gold: '#C9A05A',
  pale: '#8FA3B0', paleSteel: '#C9D4DC', cream: '#EDE6D6', lead: '#D8D8D0',
  grey: '#9AA0A6', darkTip: '#2A2E36', black: '#1C1E24',
};

// One helper per entry keeps the table readable. `d` = display/footage block.
const R = (d) => ({
  name: d.name, short: d.short ?? d.name,
  family: d.family, sub: d.sub, classTag: d.classTag,
  bg: d.bg, archetype: d.archetype,
  cols: d.cols ?? 4, rows: d.rows ?? 2,
  stats: d.stats, materials: d.materials, chips: d.chips ?? { best: [], worst: [] },
  unlock: d.unlock,
  inFlight: d.inFlight, cutaway: d.cutaway,
  filmed: !!d.filmed, notes: d.notes ?? '',
  jetDelay: d.jetDelay, // HEAT family: contact→jet seconds (film-locked where noted)
  ...GP(d.stats, d.gp),
});

const SOLID = { family: 'SOLID CORE', sub: 'SOLID', classTag: 'SOLID', bg: 'navy' };
const SOFT  = { family: 'SOFT SHOT', sub: 'SQUASH + CRUSH', classTag: 'SOFT', bg: 'teal' };
const HEAT  = { family: 'HEAT', sub: 'SHAPED CHARGE', classTag: 'HEAT', bg: 'purple' };
const HESH  = { family: 'HESH', sub: 'SQUASH HEAD', classTag: 'HESH', bg: 'navy' };   // sub-tag DERIVED (unfilmed family)
const HE    = { family: 'HIGH EXPLOSIVE', sub: 'BLAST', classTag: 'HE', bg: 'navy' }; // sub-tag DERIVED
const HYB   = { family: 'HYBRID', sub: 'APHE', classTag: 'HYBRID', bg: 'navy' };      // sub-tag DERIVED

export const ROUNDS = {
  // ============================ PAGE 1/8 — SOLID CORE ============================
  AP_SOLID_SHOT: R({
    ...SOLID, name: 'AP SOLID SHOT', archetype: 'ap', filmed: true,
    stats: S(6, 3, 5, 3),                       // stats DERIVED (card bars not transcribed; visuals filmed p1)
    materials: M(4, 3, 3, 3, 3, 3),             // DERIVED
    chips: { best: ['Steel'], worst: [] },
    unlock: { cost: 0, needs: null },           // starter round — still an unlock action, nothing pre-owned
    gp: { basePen: 1.0, dmgMul: 1.0, speedMul: 1.0 },  // hand-tuned (verify.py green)
    inFlight: { body: '#77806E', rear: '#E8791E', desc: 'olive-grey pixel shell, bright orange nose band, copper/brass rear ring, dark base (video 16:14)' },
    cutaway: { body: C.orange, nose: C.paleSteel,
      parts: [['nose', C.paleSteel], ['body', C.orange], ['band', C.darkOrange]],
      desc: 'pale grey pointed ogive nose, orange body, darker orange base band (guide §6.4)' },
    notes: 'FLAT perforates; ANGLED 65° ricochets (guide §6.3). Starter round.',
  }),
  APC_CAPPED: R({
    ...SOLID, name: 'APC CAPPED', archetype: 'apc', filmed: true, cols: 5,
    stats: S(6, 3, 5, 4),                       // stats DERIVED (visuals filmed p2)
    materials: M(4, 3, 3, 3, 3, 3),             // DERIVED
    unlock: { cost: 250, needs: null },         // price DERIVED
    gp: { basePen: 0.95, dmgMul: 1.15, speedMul: 0.92 },  // hand-tuned (existing slice values)
    inFlight: { body: C.pale, rear: C.orange, desc: 'grey-blue slug, thicker orange rear band' },
    cutaway: { body: C.orange, nose: C.orange,
      parts: [['cap', C.orange], ['jacket', C.orange], ['core', C.pale], ['band', C.darkOrange]],
      desc: 'orange jacket + blunt rounded orange cap nose + grey-blue blunt-arrow core (guide §5.1)' },
    notes: 'Two-stage impact: soft cap crushes first, then hard core (guide §5.5). Bigger gouge on 65° than AP SOLID SHOT (§6.5).',
  }),
  APBC_BALLISTIC_CAP: R({
    ...SOLID, name: 'APBC BALLISTIC CAP', short: 'APBC CAP', archetype: 'apc', cols: 5,
    stats: S(7, 3, 5, 4),                       // DERIVED
    materials: M(4, 3, 3, 4, 3, 3),             // DERIVED (ballistic cap improves angled performance)
    unlock: { cost: 400, needs: null },         // DERIVED
    inFlight: { body: C.pale, rear: C.orange, desc: 'grey-blue slug, orange rear band, pointed cap' },
    cutaway: { body: C.orange, nose: C.darkTip,
      parts: [['tip', C.darkTip], ['core', C.pale], ['jacket', C.orange], ['band', C.darkOrange]],
      desc: 'orange jacket + pale blue-grey pointed-ogive core + dark hollow sharp conical ballistic-cap tip ahead of the core (guide §5.1)' },
    notes: 'Cutaway pinned in guide §5.1; card bars unfilmed.',
  }),
  APCBC_COMBINED_CAPS: R({
    ...SOLID, name: 'APCBC COMBINED CAPS', short: 'APCBC', archetype: 'apc', cols: 6,
    stats: S(7, 4, 5, 5),                       // DERIVED
    materials: M(4, 3, 3, 4, 3, 3),             // DERIVED
    unlock: { cost: 600, needs: null },         // DERIVED
    inFlight: { body: C.pale, rear: C.orange, desc: 'grey-blue slug, orange rear band, capped nose' },
    cutaway: { body: C.orange, nose: C.darkTip,
      parts: [['tip', C.darkTip], ['cap', C.orange], ['core', C.pale], ['jacket', C.orange], ['band', C.darkOrange]],
      desc: 'combined caps: dark ballistic tip + soft orange cap + pale core (DERIVED from APC + APBC cutaways)' },
    notes: 'Armory page 1 name only; visuals derived from the cap family.',
  }),
  APCR_ROUND: R({
    ...SOLID, name: 'APCR ROUND', archetype: 'ap', filmed: true, cols: 5,
    stats: S(7, 1, 6, 3),                       // FILMED (p6 f100)
    materials: M(4, 3, 2, 3, 3, 3),             // FILMED
    chips: { best: ['Steel'], worst: ['Concrete'] },
    unlock: { cost: 1200, needs: null },        // price DERIVED
    inFlight: { body: C.pale, rear: C.orange, desc: 'orange rectangular rear block + pale shaft + pointed head' },
    cutaway: { body: C.pale, nose: C.pale,
      parts: [['rear', C.orange], ['neck', C.orange], ['body', C.pale]],
      desc: 'orange blunt rectangular rear block + short orange neck + pale blue-grey wide arrowhead/pointed body (p6)' },
    notes: 'FLAT perforates (exit-side hot cluster); ANGLED long nose-first grind into spark mound.',
  }),
  APDS_SABOT: R({
    ...SOLID, name: 'APDS SABOT', archetype: 'sabot', filmed: true, cols: 6,
    stats: S(10, 2, 8, 3),                      // FILMED (p6 f1130)
    materials: M(5, 4, 3, 5, 3, 3),             // FILMED
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 8000, needs: null },        // FILMED card price BUY 8,000 (armory grid shows 6,000)
    inFlight: { body: C.paleSteel, rear: C.orange, desc: 'long pale needle + orange rear sabot blocks; sabot petals may detach pre-contact' },
    cutaway: { body: C.paleSteel, nose: C.paleSteel,
      parts: [['sabot', C.orange], ['body', C.paleSteel], ['tip', C.paleSteel]],
      desc: 'orange rear sabot block + LONG pale blue-grey needle body with pointed tip (p6)' },
    notes: 'Sabot-discard variability filmed both ways (attached/detached at contact). Perforates FLAT.',
  }),
  FINNED_DART: R({
    ...SOLID, name: 'FINNED DART', archetype: 'sabot', filmed: true, cols: 6, rows: 1,
    stats: S(10, 2, 10, 1),                     // FILMED (p7 f1160)
    materials: M(5, 4, 3, 5, 3, 3),             // FILMED
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 12000, needs: 'APDS_SABOT' },  // FILMED "LOCKED · needs APDS Sabot" + 12,000 (armory grid 12,500)
    inFlight: { body: C.paleSteel, rear: C.orange, desc: 'thin needle + tail fins (fins visible late approach)' },
    cutaway: { body: C.paleSteel, nose: C.paleSteel,
      parts: [['tip', C.paleSteel], ['body', C.paleSteel], ['fins', C.pale], ['rear', C.orange]],
      desc: 'cutaway panel dark/empty at f1160 (distance-locked); DERIVED from flight form: finned needle' },
    notes: 'SLOW FLAT: tip exits right face, shaft feeds through, long horizontal white-hot perforation jet + cyan dendrites.',
  }),
  AP_BREAKER: R({
    ...SOLID, name: 'AP BREAKER', archetype: 'breaker', filmed: true, cols: 4,
    stats: S(6, 3, 5, 3),                       // FILMED (p8 f1182)
    materials: M(3, 3, 3, 3, 4, 3),             // FILMED
    chips: { best: ['Brick'], worst: [] },
    unlock: { cost: 1500, needs: null },        // price DERIVED
    inFlight: { body: C.grey, rear: C.orange, desc: 'short blunt light-grey cylinder + orange band near nose' },
    cutaway: { body: C.grey, nose: C.orange,
      parts: [['noseband', C.orange], ['body', C.grey]],
      desc: 'cutaway panel dark/empty at f1182; DERIVED from flight form: blunt grey cylinder, orange nose band' },
    notes: 'FLAT: halt + multi-color petal shatter bloom, debris chunk punched through; ANGLED: intact gouge-slide along plate.',
  }),

  // ================== PAGE 2/8 — SOLID CORE tail + SOFT SHOT ==================
  PELE_SIDEWINDER: R({
    ...SOLID, name: 'PELE SIDEWINDER', short: 'SIDEWINDER', archetype: 'sidewinder', filmed: true,
    stats: S(6, 1, 5, 4),                       // FILMED (p9 f1400)
    materials: M(3, 3, 2, 3, 3, 3),             // FILMED (first RED bar: Concrete 2/5)
    chips: { best: ['Steel'], worst: ['Concrete'] },
    unlock: { cost: 2000, needs: null },        // price DERIVED
    inFlight: { body: C.paleSteel, rear: C.orange, desc: 'stubby pale grey blunt round + orange rear band' },
    cutaway: { body: C.paleSteel, nose: C.paleSteel,
      parts: [['body', C.paleSteel]],
      desc: 'stubby pale blue-grey blunt solid round, no visible core, NO rear band in cutaway (p9)' },
    notes: 'FLAT: perforates, body bends then SNAPS into 2 curved (banana) fragments; ANGLED: nose-first grind/consume, no perforation. (Catalog name = PELE, not PYLE.)',
  }),
  WEDGE: R({
    ...SOLID, name: 'WEDGE', archetype: 'wedge', filmed: true,
    stats: S(6, 3, 5, 4),                       // FILMED (p10 f1555)
    materials: M(3, 3, 3, 3, 4, 3),             // FILMED
    chips: { best: ['Brick'], worst: [] },
    unlock: { cost: 2200, needs: null },        // price DERIVED
    inFlight: { body: C.grey, rear: C.orange, desc: 'grey round, pointed wedge nose, orange rear band, thin white nose streak' },
    cutaway: { body: C.orange, nose: C.paleSteel,
      parts: [['tip', C.paleSteel], ['core', C.paleSteel], ['jacket', C.orange], ['notch', C.darkTip], ['band', C.darkOrange]],
      desc: 'orange/copper jacket + pointed wedge nose; pale blue-grey core reaches into the tip; rectangular notch mid-rear of core (p10 f1700)' },
    notes: 'FLAT: AP BREAKER-style shatter bloom, NO perforation; nose pre-heats orange ~15f before contact.',
  }),
  BANKSHOT: R({
    ...SOLID, name: 'BANKSHOT', archetype: 'bankshot', filmed: true,
    stats: S(6, 2, 2, 2),                       // FILMED (p12 f0)
    materials: M(3, 3, 2, 3, 3, 3),             // FILMED
    chips: { best: ['Steel'], worst: ['Concrete'] },
    unlock: { cost: 2400, needs: null },        // price DERIVED
    inFlight: { body: C.paleSteel, rear: C.orange, desc: 'pale grey body + orange rear band + orange nose/outline' },
    cutaway: { body: C.orange, nose: C.paleSteel,
      parts: [['nose', C.paleSteel], ['core', C.paleSteel], ['jacket', C.orange]],
      desc: 'squat orange/copper jacket + pale steel-blue solid core + pointed conical nose; no rod/petals/fins/charge (p12)' },
    notes: 'FLAT: halt-and-crumble, no penetration; ANGLED: nose crumple → colored gouge → surviving body BANKS/ricochets up-right.',
  }),
  DRILLHEAD: R({
    ...SOLID, name: 'DRILLHEAD', archetype: 'drill', filmed: true, cols: 5,
    stats: S(7, 2, 5, 4),                       // FILMED (p13 f77–90)
    materials: M(4, 3, 2, 3, 3, 3),             // FILMED
    chips: { best: ['Steel'], worst: ['Concrete'] },
    unlock: { cost: 2600, needs: null },        // price DERIVED
    inFlight: { body: C.copper, rear: C.orange, desc: 'ribbed/threaded screw-like cone + orange rear band (threads on flight form only)' },
    cutaway: { body: C.orange, nose: C.orange,
      parts: [['nose', C.orange], ['core', C.paleSteel], ['rear', C.orange]],
      desc: 'orange/copper pointed conical ogive + pale steel-blue inner triangular core + blunt flat rear; NO threads (p13)' },
    notes: 'FLAT: drills in and bores THROUGH (two-sided petal bloom); ANGLED: gouge-milling, scalloped tan gouge, white spark fountain up-left.',
  }),
  SOFT_NOSE: R({
    ...SOFT, name: 'SOFT NOSE', archetype: 'squash', filmed: true,
    stats: S(6, 6, 5, 3),                       // FILMED (p14 f250)
    materials: M(3, 2, 3, 2, 4, 3),             // FILMED
    chips: { best: ['Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 3000, needs: null },        // price DERIVED
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'tan/copper round-nose bullet' },
    cutaway: { body: C.lead, nose: C.lead,
      parts: [['nose', C.lead], ['body', C.lead], ['band', C.copper]],
      desc: 'white/pale lead-grey bullet, rounded ogive nose, thin orange/copper rear jacket band; NO internal core (p14)' },
    notes: 'FLAT: nose pancakes, consumed into bloom (magenta ring, tan debris left); ANGLED: squash then white comet remnant streaks up-right.',
  }),
  PANCAKE: R({
    ...SOFT, name: 'PANCAKE', archetype: 'squash', filmed: true,
    stats: S(5, 6, 5, 3),                       // FILMED (p15 f108)
    materials: M(3, 1, 3, 2, 4, 3),             // FILMED (first 1/5 bar: Spaced plates)
    chips: { best: ['Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 3200, needs: null },        // price DERIVED
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'tan/copper round-nose bullet (same class as SOFT NOSE)' },
    cutaway: { body: C.lead, nose: C.lead,
      parts: [['nose', C.lead], ['body', C.lead], ['band', C.copper]],
      desc: 'pale lead-grey rounded-ogive bullet + thin orange/copper rear band; NO core (p15)' },
    notes: 'ANGLED: larger, broader white-hot comet remnant cloud than SOFT NOSE. RT FLAT perforation status unresolved in footage.',
  }),
  PETAL: R({
    ...SOFT, name: 'PETAL', archetype: 'petal', filmed: true,
    stats: S(5, 5, 5, 4),                       // FILMED (p16 f56)
    materials: M(3, 1, 3, 2, 3, 3),             // FILMED
    chips: { best: ['Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 3400, needs: null },        // price DERIVED
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'tan/copper blunt cylinder with jagged notched/fluted nose' },
    cutaway: { body: C.copper, nose: C.copper,
      parts: [['nose', C.copper], ['body', C.copper]],
      desc: 'cutaway panel dark at f56 (distance-locked); flight form = blunt notched-nose cylinder; SLOW swap shows flared notched nose' },
    notes: 'FLAT passes enter from the RIGHT (unique). SLOW FLAT: nose petals flare and PEEL BACKWARD on contact.',
  }),
  BONDED_MUSHROOM: R({
    ...SOFT, name: 'BONDED MUSHROOM', short: 'BONDED', archetype: 'mushroom', filmed: true, cols: 5,
    stats: S(6, 6, 5, 3),                       // FILMED (p17 f140)
    materials: M(3, 4, 3, 3, 4, 3),             // FILMED
    chips: { best: ['Brick', 'Spaced plates'], worst: [] },
    unlock: { cost: 3600, needs: null },        // price DERIVED
    inFlight: { body: C.cream, rear: C.grey, desc: 'cream/white blunt ogive nose + copper/tan mid-body + grey tail block' },
    cutaway: { body: C.cream, nose: C.cream,
      parts: [['nose', C.cream], ['ring', C.copper], ['tail', C.grey]],
      desc: 'grey blunt block tail + thin copper ring + cream/white ogive nose (p17)' },
    notes: 'Mushroom press on FLAT; ANGLED: plate-parallel smear, pale cap/core separates and drifts up-right; gameplay slug measured 62×25 px (gp4).',
  }),

  // ================== PAGE 3/8 — SOFT SHOT tail + HEAT ==================
  CRUSHER: R({
    ...SOFT, name: 'CRUSHER', archetype: 'squash', filmed: true,
    stats: S(5, 6, 5, 3),                       // FILMED (p18 f216)
    materials: M(3, 2, 3, 2, 5, 3),             // FILMED (first 5/5 bar: Brick)
    chips: { best: ['Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 3800, needs: null },        // price DERIVED
    inFlight: { body: C.copper, rear: C.darkTip, desc: 'copper/tan blunt body + small dark tail line' },
    cutaway: { body: C.copper, nose: C.copper,
      parts: [['nose', C.copper], ['body', C.copper]],
      desc: 'cutaway panel dark/empty at f216; flight form = copper/tan blunt body' },
    notes: 'FLAT: squash + pancake, purple/orange fringe, right-side spall; ANGLED: smear, pale cap detaches up-left.',
  }),
  HEAVY_SOFT_SHOT: R({
    ...SOFT, name: 'HEAVY SOFT SHOT', short: 'HEAVY SOFT', archetype: 'mushroom', filmed: true, cols: 5,
    stats: S(6, 7, 5, 6),                       // FILMED (p19 f183/190)
    materials: M(3, 2, 3, 2, 4, 3),             // FILMED
    chips: { best: ['Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 4000, needs: null },        // price DERIVED
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'blunt copper slug, flat/rounded copper nose (pre-swap)' },
    cutaway: { body: C.cream, nose: C.cream,
      parts: [['nose', C.cream], ['body', C.cream], ['band', C.copper]],
      desc: 'large white/cream ogive-nose slug + thin copper base band (p19)' },
    notes: 'Cutaway swap = nose paling over several frames (directly observed). FLAT: squash + spall burst; ANGLED: mound oozes down-slope.',
  }),
  CUFF: R({
    ...SOFT, name: 'CUFF', archetype: 'squash',
    stats: S(5, 6, 5, 4),                       // DERIVED (armory name only)
    materials: M(3, 2, 3, 2, 4, 3),             // DERIVED
    chips: { best: ['Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 4200, needs: null },        // DERIVED
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'DERIVED — copper soft slug' },
    cutaway: { body: C.lead, nose: C.lead,
      parts: [['nose', C.lead], ['body', C.lead], ['band', C.copper]],
      desc: 'DERIVED — soft-family ogive slug + copper rear band' },
    notes: 'Armory page 3 name only; never filmed. Stats/visuals derived from SOFT SHOT family.',
  }),
  SPLITTER: R({
    ...SOFT, name: 'SPLITTER', archetype: 'splitter', filmed: true, cols: 5,
    stats: S(5, 4, 5, 5),                       // FILMED (p20 f1696)
    materials: M(3, 2, 3, 2, 3, 3),             // FILMED
    chips: { best: ['Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 4400, needs: null },        // price DERIVED
    inFlight: { body: C.cream, rear: C.copper, desc: 'white/cream capsule + copper cross-bands; splits into 2 halves mid-flight at fixed world position' },
    cutaway: { body: C.cream, nose: C.cream,
      parts: [['nose', C.cream], ['vband', C.copper], ['hband', C.copper], ['body', C.cream]],
      desc: 'white/cream blunt-nose capsule divided 2×2 by copper cross-bands (p20 f1702)' },
    notes: 'Splits into front+rear halves along mid copper band (ragged faces, brief tether rod); TWO squash blooms at two contact points.',
  }),
  ANVIL: R({
    ...SOFT, name: 'ANVIL', archetype: 'anvil', filmed: true, cols: 5, rows: 3,
    stats: S(7, 7, 1, 10),                      // FILMED (p21 f1570) — first HEAVIEST label
    materials: M(4, 2, 3, 3, 4, 3),             // FILMED
    chips: { best: ['Brick', 'Steel'], worst: ['Spaced plates'] },
    unlock: { cost: 4600, needs: null },        // price DERIVED
    inFlight: { body: C.copper, rear: C.grey, desc: 'copper/rose-gold blunt capsule + grey rear band' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['block', C.grey], ['band', C.copper]],
      desc: 'light grey/silver blunt stepped block + copper/orange rear base band (p21)' },
    notes: 'FLAT: squash then block REBOUNDS backward drifting left; ANGLED: corner plow-grind UP the band, rotating slightly.',
  }),
  HEAT_ROUND: R({
    ...HEAT, name: 'HEAT ROUND', archetype: 'heat', filmed: true, cols: 6, rows: 1,
    jetDelay: 0.72,                             // FILMED: jet ~43f post-contact (p22)
    stats: S(8, 8, 6, 5),                       // FILMED (p22 f1320) — first HIGH labels
    materials: M(4, 3, 3, 4, 3, 4),             // FILMED
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 5000, needs: null },        // price DERIVED
    inFlight: { body: C.paleSteel, rear: C.grey, desc: 'silver-grey dart, long thin needle nose, flared/finned tail, faint orange tail-motor glow' },
    cutaway: { body: C.gold, nose: C.grey,
      parts: [['spike', C.grey], ['lattice', C.black], ['body', C.gold], ['tail', C.grey]],
      desc: 'grey flared tail + tan body + BLACK ZIGZAG LATTICE band mid-body + grey nose spike (p22)' },
    notes: 'FLAT: sustained burn → white-hot shaped-charge JET punches through (+~43f RT); ANGLED: burn + down-slope dribble + zigzag gouge, NO jet.',
  }),
  STRONG_JET: R({
    ...HEAT, name: 'STRONG JET', archetype: 'heat', filmed: true, cols: 6, rows: 1,
    jetDelay: 0.33,                             // FILMED: jet ~20f post-contact (p23)
    stats: S(8, 7, 4, 4, ['HIGH', 'GOOD', 'STANDARD', 'MEDIUM']),  // FILMED (p23 f1270/1280)
    materials: M(4, 3, 3, 4, 3, 4),             // DERIVED (scale unread; chips filmed)
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 5500, needs: null },        // price DERIVED
    inFlight: { body: C.paleSteel, rear: C.grey, desc: 'grey dart + orange tail-motor glow' },
    cutaway: { body: C.gold, nose: C.paleSteel,
      parts: [['spike', C.paleSteel], ['band', C.gold], ['tail', C.grey]],
      desc: 'slim — grey flared tail + tan/gold body band + long thin needle spike (p23)' },
    notes: 'Jet emerges only ~20f post-contact (vs 43f HEAT ROUND) — earlier, longer, thinner, small bright head.',
  }),
  DOUBLE_JET: R({
    ...HEAT, name: 'DOUBLE JET', archetype: 'heat', filmed: true, cols: 6, rows: 1,
    jetDelay: 0.72,                             // FILMED: jet ~43f post-contact (p24)
    stats: S(8, 7, 4, 4, ['HIGH', 'HIGH', 'STANDARD', 'MEDIUM']),  // FILMED (p24 f1150)
    materials: M(4, 3, 3, 4, 3, 4),             // DERIVED (scale unread; chips filmed)
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 6000, needs: null },        // price DERIVED
    inFlight: { body: C.paleSteel, rear: C.grey, desc: 'grey dart + orange tail-motor glow' },
    cutaway: { body: C.gold, nose: C.grey,
      parts: [['spike', C.grey], ['cavity', C.black], ['lattice', C.black], ['body', C.gold], ['tail', C.grey]],
      desc: 'grey flared tail + tan/gold band with JAGGED ZIGZAG leading edge + dark hollow cavity + short grey nose spike (p24)' },
    notes: 'Secondary orange glow spot above-left of main burn (signature). Jet +~43f RT; angled slug forms +~37f RT.',
  }),

  // ============ PAGE 4/8 — HEAT (unfilmed; names/prices from armory grid) ============
  WIDE_JET: R({
    ...HEAT, name: 'WIDE JET', archetype: 'heat', cols: 6, rows: 1,
    stats: S(8, 8, 4, 5),                       // DERIVED
    materials: M(4, 3, 3, 4, 3, 4),             // DERIVED
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 6500, needs: null },        // DERIVED
    inFlight: { body: C.paleSteel, rear: C.grey, desc: 'DERIVED — HEAT dart' },
    cutaway: { body: C.gold, nose: C.grey,
      parts: [['spike', C.grey], ['lattice', C.black], ['body', C.gold], ['tail', C.grey]],
      desc: 'DERIVED — HEAT-family flared tail + lattice band + nose spike; wider cone' },
    notes: 'Unfilmed. Name implies a wider shaped-charge jet channel.',
  }),
  CROSSFIRE: R({
    ...HEAT, name: 'CROSSFIRE', archetype: 'heat', cols: 6, rows: 1,
    stats: S(7, 7, 5, 4),                       // DERIVED
    materials: M(4, 3, 3, 4, 3, 4),             // DERIVED
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 7000, needs: null },        // DERIVED
    inFlight: { body: C.paleSteel, rear: C.grey, desc: 'DERIVED — HEAT dart' },
    cutaway: { body: C.gold, nose: C.grey,
      parts: [['spike', C.grey], ['cavity', C.black], ['body', C.gold], ['tail', C.grey]],
      desc: 'DERIVED — twin-cavity HEAT body (crossed jets)' },
    notes: 'Unfilmed.',
  }),
  SABOT_HEAT: R({
    ...HEAT, name: 'SABOT HEAT', archetype: 'heat', cols: 6, rows: 1,
    stats: S(8, 6, 7, 3),                       // DERIVED
    materials: M(4, 3, 3, 4, 3, 4),             // DERIVED
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 8000, needs: null },        // DERIVED
    inFlight: { body: C.paleSteel, rear: C.orange, desc: 'DERIVED — HEAT dart with sabot rear' },
    cutaway: { body: C.gold, nose: C.grey,
      parts: [['spike', C.grey], ['lattice', C.black], ['body', C.gold], ['sabot', C.orange]],
      desc: 'DERIVED — sabot-discarding HEAT carrier' },
    notes: 'gp4 f2258–2310: glow ball then GIANT golden spark starburst (dozens of long radiating streaks), jagged glowing gouge. ROUND_FX sparkScale 2.8.',
  }),
  DOUBLE_STRIKE: R({
    ...HEAT, name: 'DOUBLE STRIKE', archetype: 'heat', cols: 6, rows: 1, filmed: true,
    stats: S(8, 8, 4, 5),                       // DERIVED (price filmed)
    materials: M(4, 3, 3, 4, 3, 4),             // DERIVED
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 12500, needs: null },       // FILMED armory price 12,500
    inFlight: { body: C.paleSteel, rear: C.grey, desc: 'DERIVED — HEAT dart' },
    cutaway: { body: C.gold, nose: C.grey,
      parts: [['spike', C.grey], ['cavity', C.black], ['body', C.gold], ['tail', C.grey]],
      desc: 'DERIVED — tandem-charge body' },
    notes: 'Only the armory price is filmed; card never opened.',
  }),
  CORONET: R({
    ...HEAT, name: 'CORONET', archetype: 'heat', cols: 6, rows: 1,
    stats: S(8, 7, 5, 4),                       // DERIVED
    materials: M(4, 3, 3, 4, 3, 4),             // DERIVED
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 9000, needs: null },        // DERIVED
    inFlight: { body: C.paleSteel, rear: C.grey, desc: 'DERIVED — HEAT dart' },
    cutaway: { body: C.gold, nose: C.grey,
      parts: [['spike', C.grey], ['lattice', C.black], ['body', C.gold], ['tail', C.grey]],
      desc: 'DERIVED — ringed (crown) lattice body' },
    notes: 'Unfilmed. Armory grid name = CORONET (supersedes draft "CORNERJET").',
  }),
  FORKET: R({
    ...HEAT, name: 'FORKET', archetype: 'heat', cols: 6, rows: 1,
    stats: S(8, 7, 5, 5),                       // DERIVED
    materials: M(4, 3, 3, 4, 3, 4),             // DERIVED
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 10000, needs: null },       // DERIVED
    inFlight: { body: C.paleSteel, rear: C.grey, desc: 'DERIVED — HEAT dart' },
    cutaway: { body: C.gold, nose: C.grey,
      parts: [['spike', C.grey], ['cavity', C.black], ['body', C.gold], ['tail', C.grey]],
      desc: 'DERIVED — forked twin-spike body' },
    notes: 'Unfilmed. Armory grid name = FORKET (supersedes draft "FORGEJET").',
  }),
  ROOFBREAKER: R({
    ...HEAT, name: 'ROOFBREAKER', archetype: 'heat', cols: 6, rows: 1, filmed: true,
    stats: S(9, 8, 4, 6),                       // DERIVED (price filmed)
    materials: M(4, 3, 3, 4, 4, 4),             // DERIVED
    chips: { best: ['Steel', 'Angled steel'], worst: [] },
    unlock: { cost: 14500, needs: null },       // FILMED armory price 14,500 — most expensive filmed round
    inFlight: { body: C.paleSteel, rear: C.grey, desc: 'DERIVED — heavy HEAT dart' },
    cutaway: { body: C.gold, nose: C.grey,
      parts: [['spike', C.grey], ['lattice', C.black], ['body', C.gold], ['tail', C.grey]],
      desc: 'DERIVED — heavy lattice body' },
    notes: 'Only the armory price is filmed; card never opened. Supersedes draft "BOOSTBREAKER".',
  }),
  NEEDLE_JET: R({
    ...HEAT, name: 'NEEDLE JET', archetype: 'heat', cols: 7, rows: 1,
    stats: S(9, 6, 6, 4),                       // DERIVED
    materials: M(5, 3, 3, 4, 3, 4),             // DERIVED
    chips: { best: ['Steel'], worst: [] },
    unlock: { cost: 11000, needs: null },       // DERIVED
    inFlight: { body: C.paleSteel, rear: C.grey, desc: 'DERIVED — ultra-slim HEAT dart' },
    cutaway: { body: C.gold, nose: C.paleSteel,
      parts: [['spike', C.paleSteel], ['lattice', C.black], ['body', C.gold], ['tail', C.grey]],
      desc: 'DERIVED — long needle spike' },
    notes: 'Unfilmed.',
  }),

  // ============ PAGE 5/8 — HESH (unfilmed family; archetype from guide §5.9) ============
  // HESH: squash-head plastic explosive — scabs the BACK face off without front
  // penetration (guide §5.9 "Scab (HESH)"). Strong vs concrete/brick, weak vs
  // spaced/angled (derived from real-world behavior; no card filmed).
  HESH_ROUND: R({
    ...HESH, name: 'HESH ROUND', archetype: 'hesh', cols: 5,
    stats: S(5, 8, 4, 6),                       // DERIVED
    materials: M(3, 1, 5, 2, 5, 4),             // DERIVED
    chips: { best: ['Concrete', 'Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 3000, needs: null },        // DERIVED
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'DERIVED — blunt squash-head shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey], ['band', C.copper]],
      desc: 'DERIVED — thin shell + plastic-explosive filler' },
    notes: 'Unfilmed. Back-face crescent scab archetype (guide §5.9).',
  }),
  BROADHEAD: R({
    ...HESH, name: 'BROADHEAD', archetype: 'hesh', cols: 5,
    stats: S(5, 8, 4, 6), materials: M(3, 1, 5, 2, 5, 4),
    chips: { best: ['Concrete', 'Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 3400, needs: null },
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'DERIVED — wide blunt shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey], ['band', C.copper]],
      desc: 'DERIVED — broad squash head' },
    notes: 'Unfilmed.',
  }),
  SCAB_LIFTER: R({
    ...HESH, name: 'SCAB LIFTER', archetype: 'hesh', cols: 5,
    stats: S(6, 8, 4, 6), materials: M(3, 1, 5, 2, 5, 4),
    chips: { best: ['Concrete'], worst: ['Spaced plates'] },
    unlock: { cost: 3800, needs: null },
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'DERIVED' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey], ['band', C.copper]],
      desc: 'DERIVED' },
    notes: 'Unfilmed. Name implies a larger detached scab.',
  }),
  SHOCK: R({
    ...HESH, name: 'SHOCK', archetype: 'hesh', cols: 5,
    stats: S(4, 9, 4, 6), materials: M(3, 2, 4, 2, 4, 4),
    chips: { best: ['Concrete'], worst: ['Spaced plates'] },
    unlock: { cost: 4200, needs: null },
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'DERIVED' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey], ['band', C.copper]],
      desc: 'DERIVED' },
    notes: 'Unfilmed.',
  }),
  HESH_DEMOLITION: R({
    ...HESH, name: 'HESH DEMOLITION', short: 'HESH DEMO', archetype: 'hesh', cols: 5,
    stats: S(5, 9, 3, 7), materials: M(3, 1, 5, 2, 5, 4),
    chips: { best: ['Concrete', 'Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 4600, needs: null },
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'DERIVED — heavy shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey], ['band', C.copper]],
      desc: 'DERIVED' },
    notes: 'Unfilmed.',
  }),
  RIBBON_HESH: R({
    ...HESH, name: 'RIBBON HESH', archetype: 'hesh', cols: 5,
    stats: S(5, 8, 5, 5), materials: M(3, 1, 5, 2, 5, 4),
    chips: { best: ['Concrete'], worst: ['Spaced plates'] },
    unlock: { cost: 5000, needs: null },
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'DERIVED' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey], ['band', C.copper]],
      desc: 'DERIVED' },
    notes: 'Unfilmed.',
  }),
  ECHO_HESH: R({
    ...HESH, name: 'ECHO HESH', archetype: 'hesh', cols: 5,
    stats: S(5, 8, 4, 6), materials: M(3, 1, 5, 2, 5, 4),
    chips: { best: ['Concrete'], worst: ['Spaced plates'] },
    unlock: { cost: 5400, needs: null },
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'DERIVED' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey], ['band', C.copper]],
      desc: 'DERIVED — double filler (echo pulse)' },  // ECHO_HESH
    notes: 'Unfilmed.',
  }),
  QUAKE: R({
    ...HESH, name: 'QUAKE', archetype: 'hesh', cols: 6, rows: 3,
    stats: S(4, 10, 3, 8), materials: M(3, 1, 5, 2, 5, 5),
    chips: { best: ['Concrete', 'Brick'], worst: ['Spaced plates'] },
    unlock: { cost: 5800, needs: null },
    inFlight: { body: C.copper, rear: C.darkOrange, desc: 'DERIVED — heaviest HESH shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey], ['band', C.copper]],
      desc: 'DERIVED' },
    notes: 'Unfilmed.',
  }),

  // ============ PAGE 6/8 + 7/8 top — HIGH EXPLOSIVE (unfilmed family) ============
  // HE: blast + fragmentation archetype — fireball, pixel removal sphere, rubble
  // (guide §5.6/§5.9). Low PEN, high DMG; strong vs wood/brick, weak vs steel.
  HE_BLAST: R({
    ...HE, name: 'HE BLAST', archetype: 'he', cols: 5,
    stats: S(3, 8, 4, 6), materials: M(2, 2, 4, 2, 4, 5),
    chips: { best: ['Wood'], worst: ['Steel'] },
    unlock: { cost: 4000, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — grey shell + orange band' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED — explosive filler body' },
    notes: 'Unfilmed.',
  }),
  HE_DEMOLITION: R({
    ...HE, name: 'HE DEMOLITION', short: 'HE DEMO', archetype: 'he', cols: 5,
    stats: S(3, 9, 3, 7), materials: M(2, 2, 4, 2, 5, 5),
    chips: { best: ['Wood', 'Brick'], worst: ['Steel'] },
    unlock: { cost: 4500, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED' },
    notes: 'Unfilmed.',
  }),
  FRAGMENTATION: R({
    ...HE, name: 'FRAGMENTATION', short: 'FRAG', archetype: 'frag', cols: 5,
    stats: S(3, 8, 5, 6), materials: M(3, 2, 3, 2, 4, 5),
    chips: { best: ['Wood'], worst: ['Angled steel'] },
    unlock: { cost: 5000, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — scored shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['frag', C.darkTip], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED — pre-scored fragmentation sleeve' },
    notes: 'Unfilmed. HE blast + high-velocity hot fragment cells thrown radially (guide §5.6, T4 leftovers).',
  }),
  THERMAL: R({
    ...HE, name: 'THERMAL', archetype: 'he', cols: 5,
    stats: S(3, 8, 4, 6), materials: M(3, 2, 3, 2, 4, 5),
    chips: { best: ['Wood'], worst: ['Steel'] },
    unlock: { cost: 5500, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey]],
      desc: 'DERIVED — incendiary filler (long burn)' },
    notes: 'Unfilmed.',
  }),
  RAINMAKER: R({
    ...HE, name: 'RAINMAKER', archetype: 'airburst', cols: 5,
    stats: S(2, 8, 5, 5), materials: M(2, 2, 3, 2, 4, 5),
    chips: { best: ['Wood'], worst: ['Steel'] },
    unlock: { cost: 6000, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — airburst shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED — airburst charge + molten rain payload' },
    notes: 'Unfilmed. Airburst just before the target + wide molten-rain shower on the surface (guide §5.6, gp2 f1920+, T4 leftovers).',
  }),
  CROWDBURST: R({
    ...HE, name: 'CROWDBURST', archetype: 'he', cols: 5,
    stats: S(2, 9, 5, 6), materials: M(2, 2, 3, 2, 4, 5),
    chips: { best: ['Wood'], worst: ['Steel'] },
    unlock: { cost: 6500, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['frag', C.darkTip], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED — wide frag spread' },
    notes: 'Unfilmed.',
  }),
  OBSTACLE_REDUCER: R({
    ...HE, name: 'OBSTACLE REDUCER', short: 'OBSTACLE', archetype: 'he', cols: 6,
    stats: S(4, 9, 3, 8), materials: M(3, 2, 4, 2, 5, 5),
    chips: { best: ['Brick', 'Wood'], worst: ['Steel'] },
    unlock: { cost: 7000, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — heavy demo shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED' },
    notes: 'Unfilmed.',
  }),
  FOUNDATION_BREAKER: R({
    ...HE, name: 'FOUNDATION BREAKER', short: 'FOUNDATION', archetype: 'he', cols: 6, rows: 3,
    stats: S(4, 10, 3, 9), materials: M(3, 2, 5, 2, 5, 5),
    chips: { best: ['Concrete', 'Brick'], worst: ['Steel'] },
    unlock: { cost: 7500, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — max charge shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED' },
    notes: 'Unfilmed.',
  }),

  // ============ PAGE 7/8 — HE tail + HYBRID (unfilmed families) ============
  PRESSURE_HAMMER: R({
    ...HE, name: 'PRESSURE HAMMER', short: 'PRESSURE', archetype: 'he', cols: 6,
    stats: S(5, 9, 3, 9), materials: M(3, 2, 5, 2, 5, 4),
    chips: { best: ['Concrete'], worst: ['Angled steel'] },
    unlock: { cost: 8000, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED — blast-overpressure charge' },
    notes: 'Unfilmed.',
  }),
  POPCORN_BURST: R({
    ...HE, name: 'POPCORN BURST', short: 'POPCORN', archetype: 'he', cols: 5,
    stats: S(2, 8, 5, 5), materials: M(2, 2, 3, 2, 4, 5),
    chips: { best: ['Wood'], worst: ['Steel'] },
    unlock: { cost: 8500, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — cluster shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey]],
      desc: 'DERIVED — bursting sub-charges' },
    notes: 'Unfilmed.',
  }),
  MELTDOWN: R({
    ...HE, name: 'MELTDOWN', archetype: 'he', cols: 5,
    stats: S(3, 9, 4, 6), materials: M(3, 2, 4, 2, 4, 5),
    chips: { best: ['Wood'], worst: ['Steel'] },
    unlock: { cost: 9000, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — thermobaric shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.gold], ['body', C.grey]],
      desc: 'DERIVED — extreme thermal load' },
    notes: 'Unfilmed.',
  }),
  APHE_HYBRID: R({
    ...HYB, name: 'APHE HYBRID', archetype: 'hybrid', cols: 5,
    stats: S(6, 7, 5, 5), materials: M(4, 3, 4, 3, 4, 4),
    chips: { best: ['Steel'], worst: [] },
    unlock: { cost: 9500, needs: null },
    inFlight: { body: C.pale, rear: C.orange, desc: 'DERIVED — AP body with HE core' },
    cutaway: { body: C.orange, nose: C.paleSteel,
      parts: [['nose', C.paleSteel], ['core', C.pale], ['filler', C.darkOrange], ['jacket', C.orange]],
      desc: 'DERIVED — penetrator core + explosive filler' },
    notes: 'Unfilmed. Penetrate first, detonate inside (hybrid archetype).',
  }),
  CAPPED_APHE: R({
    ...HYB, name: 'CAPPED APHE', archetype: 'hybrid', cols: 6,
    stats: S(7, 7, 5, 5), materials: M(4, 3, 4, 4, 4, 4),
    chips: { best: ['Steel'], worst: [] },
    unlock: { cost: 10000, needs: null },
    inFlight: { body: C.pale, rear: C.orange, desc: 'DERIVED — capped APHE' },
    cutaway: { body: C.orange, nose: C.darkTip,
      parts: [['tip', C.darkTip], ['cap', C.orange], ['core', C.pale], ['filler', C.darkOrange], ['jacket', C.orange]],
      desc: 'DERIVED' },
    notes: 'Unfilmed.',
  }),
  BUNKERBREAKER: R({
    ...HYB, name: 'BUNKERBREAKER', short: 'BUNKER', archetype: 'hybrid', cols: 6,
    stats: S(7, 8, 4, 7), materials: M(4, 2, 5, 3, 5, 4),
    chips: { best: ['Concrete'], worst: ['Spaced plates'] },
    unlock: { cost: 10500, needs: null },
    inFlight: { body: C.pale, rear: C.orange, desc: 'DERIVED — heavy APHE' },
    cutaway: { body: C.orange, nose: C.paleSteel,
      parts: [['nose', C.paleSteel], ['core', C.pale], ['filler', C.darkOrange], ['jacket', C.orange]],
      desc: 'DERIVED' },
    notes: 'Unfilmed.',
  }),
  EMBERPIERCER: R({
    ...HYB, name: 'EMBERPIERCER', short: 'EMBER', archetype: 'hybrid', cols: 6,
    stats: S(7, 7, 6, 5), materials: M(4, 3, 4, 3, 4, 5),
    chips: { best: ['Wood'], worst: [] },
    unlock: { cost: 11000, needs: null },
    inFlight: { body: C.pale, rear: C.orange, desc: 'DERIVED — incendiary AP' },
    cutaway: { body: C.orange, nose: C.paleSteel,
      parts: [['nose', C.paleSteel], ['core', C.pale], ['filler', C.gold], ['jacket', C.orange]],
      desc: 'DERIVED — incendiary core' },
    notes: 'Unfilmed.',
  }),
  SWITCHFOG: R({
    ...HYB, name: 'SWITCHFOG', archetype: 'hybrid', cols: 5,
    stats: S(5, 7, 5, 5), materials: M(3, 3, 4, 3, 4, 4),
    chips: { best: [], worst: [] },
    unlock: { cost: 11500, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — smoke/explosive hybrid' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED' },
    notes: 'Unfilmed.',
  }),

  // ==================== PAGE 8/8 — HYBRID tail (4 cards) ====================
  SIDEBURST: R({
    ...HYB, name: 'SIDEBURST', archetype: 'hybrid', cols: 5,
    stats: S(5, 8, 4, 6), materials: M(3, 3, 4, 3, 4, 4),
    chips: { best: [], worst: [] },
    unlock: { cost: 12000, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — lateral-burst shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED — side-ejecting charge' },
    notes: 'Unfilmed.',
  }),
  LATCHBURST: R({
    ...HYB, name: 'LATCHBURST', archetype: 'hybrid', cols: 5,
    stats: S(5, 8, 4, 6), materials: M(3, 3, 4, 3, 4, 4),
    chips: { best: [], worst: [] },
    unlock: { cost: 12500, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — delayed-detonation shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.darkOrange], ['body', C.grey]],
      desc: 'DERIVED — latches then detonates' },
    notes: 'Unfilmed.',
  }),
  ADAPTIVE_SHELL: R({
    ...HYB, name: 'ADAPTIVE SHELL', short: 'ADAPTIVE', archetype: 'hybrid', filmed: true, cols: 5,
    stats: S(6, 7, 5, 5),                       // DERIVED (price filmed)
    materials: M(4, 3, 4, 3, 4, 4),             // DERIVED
    chips: { best: [], worst: [] },
    unlock: { cost: 5500, needs: null },        // FILMED armory price 5,500
    inFlight: { body: C.pale, rear: C.orange, desc: 'DERIVED' },
    cutaway: { body: C.orange, nose: C.paleSteel,
      parts: [['nose', C.paleSteel], ['core', C.pale], ['jacket', C.orange]],
      desc: 'DERIVED' },
    notes: 'Only the armory price is filmed; card never opened.',
  }),
  CHAIN_BLAST: R({
    ...HYB, name: 'CHAIN BLAST', short: 'CHAIN', archetype: 'hybrid', cols: 5,
    stats: S(5, 9, 4, 6), materials: M(3, 3, 4, 3, 4, 5),
    chips: { best: ['Wood'], worst: [] },
    unlock: { cost: 13000, needs: null },
    inFlight: { body: C.grey, rear: C.orange, desc: 'DERIVED — multi-charge shell' },
    cutaway: { body: C.grey, nose: C.grey,
      parts: [['nose', C.grey], ['filler', C.darkOrange], ['filler2', C.gold], ['body', C.grey]],
      desc: 'DERIVED — staged charges' },
    notes: 'Unfilmed.',
  }),
};

export const SWAP_DIST = 18; // world px ahead of surface where the cutaway swap fires (§4/§5.5)

// ARMORY grid order — pages 1/8–8/8 exactly as filmed (catalog ARMORY section).
// 7 pages × 8 + 1 page × 4 = 60 rounds; PRACTICE RANGE reads "ALL 60 ROUNDS".
export const ARMORY_PAGES = [
  ['AP_SOLID_SHOT', 'APC_CAPPED', 'APBC_BALLISTIC_CAP', 'APCBC_COMBINED_CAPS', 'APCR_ROUND', 'APDS_SABOT', 'FINNED_DART', 'AP_BREAKER'],
  ['PELE_SIDEWINDER', 'WEDGE', 'BANKSHOT', 'DRILLHEAD', 'SOFT_NOSE', 'PANCAKE', 'PETAL', 'BONDED_MUSHROOM'],
  ['CRUSHER', 'HEAVY_SOFT_SHOT', 'CUFF', 'SPLITTER', 'ANVIL', 'HEAT_ROUND', 'STRONG_JET', 'DOUBLE_JET'],
  ['WIDE_JET', 'CROSSFIRE', 'SABOT_HEAT', 'DOUBLE_STRIKE', 'CORONET', 'FORKET', 'ROOFBREAKER', 'NEEDLE_JET'],
  ['HESH_ROUND', 'BROADHEAD', 'SCAB_LIFTER', 'SHOCK', 'HESH_DEMOLITION', 'RIBBON_HESH', 'ECHO_HESH', 'QUAKE'],
  ['HE_BLAST', 'HE_DEMOLITION', 'FRAGMENTATION', 'THERMAL', 'RAINMAKER', 'CROWDBURST', 'OBSTACLE_REDUCER', 'FOUNDATION_BREAKER'],
  ['PRESSURE_HAMMER', 'POPCORN_BURST', 'MELTDOWN', 'APHE_HYBRID', 'CAPPED_APHE', 'BUNKERBREAKER', 'EMBERPIERCER', 'SWITCHFOG'],
  ['SIDEBURST', 'LATCHBURST', 'ADAPTIVE_SHELL', 'CHAIN_BLAST'],
];

// Family metadata for the ARMORY FAMILY dropdown (sub-tag + viewport bg variant).
export const FAMILIES = {
  'SOLID CORE':      { sub: 'SOLID', classTag: 'SOLID', bg: 'navy', count: 12 },
  'SOFT SHOT':       { sub: 'SQUASH + CRUSH', classTag: 'SOFT', bg: 'teal', count: 9 },
  'HEAT':            { sub: 'SHAPED CHARGE', classTag: 'HEAT', bg: 'purple', count: 11 },
  'HESH':            { sub: 'SQUASH HEAD', classTag: 'HESH', bg: 'navy', count: 8 },
  'HIGH EXPLOSIVE':  { sub: 'BLAST', classTag: 'HE', bg: 'navy', count: 11 },
  'HYBRID':          { sub: 'APHE', classTag: 'HYBRID', bg: 'navy', count: 9 },
};

export const ROUND_COUNT = Object.keys(ROUNDS).length; // 60
