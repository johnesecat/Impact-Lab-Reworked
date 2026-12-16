// Campaign data (TASKS T6.5 / T8.2): 28 chapters × 5 stages = 140 stages.
// Stage names are transcribed from catalog.md (gameplay.MOV CH1–CH12 list and
// the gp3 full campaign sweep CH4→CH28). Where the two sweeps disagree, the
// later full-watch gp3 transcription is used (FOGHORN HOUSE, EAST/LAST CITADEL
// noted below). CH18 stage names + the CH19 chapter/stage names were never
// shown in footage → explicitly marked DERIVED (see comments).

// Per-stage config derived from chapter/stage position (geometry/objectives/
// shot limits/star thresholds/coin rewards — none of this is filmed in the
// campaign map itself, so it is DERIVED on the same components as the modes).
const RIG_BY_SLOT = ['range', 'fortress', 'wall', 'fortress', 'range']; // 5-slot cycle
export const STAGE_SHOTS = 4;

const CHAPTERS_RAW = [
  [1,  'FIRST BREACHES',        ['YOUR FIRST IMPACT', 'BRICK COURTYARD', 'RIVETED WORKSHOP', 'LAYERED STOREHOUSE', 'GLASSHOUSE']],
  [2,  'WORKSHOP ROW',          ['FOUNDRY HALL', 'SLOPED PILLARS', 'FORWARD OBSERVATION POST', 'SALVAGE GANTRY', 'SPICED DOOR HANGAR']],
  [3,  'HIGH GROUND',           ['REINFORCED TOWNHOUSE', 'RAISED TANK STATION', 'ARMOURED VEHICLE', 'EXPLOSIVE DEPOT', 'COMMAND COMPLEX']],
  [4,  'MOVING GOODS',          ['FOUNDRY GATE', 'ARMORED RAILCAR', 'SPILLWAY CONTROL', 'ASSEMBLY LINE', 'ANGLED RELAY']],
  [5,  'WATER & FIRE',          ['RESERVOIR PUMP', 'DOUBLE CHECKPOINT', 'FURNACE VAULT', 'BRIDGE COMMAND', 'SECURE LOADING BAY']],
  [6,  'CITADEL DISTRICT',      ['STEPPED CITADEL', 'RECESSED COMMAND', 'SUPPLY FORTRESS', 'DEEP BASTION', 'EAST CITADEL']], // gp3 reads LAST CITADEL (later sweep) — catalog lists both
  [7,  'HARBOR HEIGHTS',        ['DOCKSIDE CRANE', 'LIGHTHOUSE RELAY', 'DRY DOCK', 'CANAL LOCK', 'HARBOR BATTERY']],
  [8,  'SKYLINE FINALE',        ['CLOCKTOWER', 'TWIN BRIDGES', 'CABLE STATION', 'SKY VAULT', 'CROWN CITADEL']],
  [9,  'RAIL YARD',             ['SIGNAL GANTRY', 'COAL HOPPER', 'ENGINE SHED', 'WATER TOWER', 'STRONGBOX CAR']],
  [10, 'CANAL LOCKS',           ['LOCK GATE', 'LIFT BRIDGE', 'PUMP HOUSE', 'STOP-LOG WEIR', 'FLIGHT OF LOCKS']],
  [11, 'MINE WORKS',            ['PITHEAD', 'ORE CRUSHER', 'CHARGE STORE', 'ADIT MOUTH', 'DEEP LIFT']],
  [12, 'LIGHTHOUSE POINT',      ["KEEPER'S COTTAGE", 'FOGHORN HOUSE', 'LENS ROOM', 'BREAKWATER BEACON', 'LANTERN GALLERY']], // catalog CH-list reads FIGUREIN HOUSE
  [13, 'MARKET QUARTER',        ['COVERED MARKET', 'CLOCK ARCADE', 'BANK VAULT', 'GUILD HALL', 'EXCHANGE TOWER']],
  [14, 'DAM AND TURBINE HALL',  ['INTAKE SCREEN', 'PENSTOCK VALVE HOUSE', 'RADIAL GATE HOIST', 'HOLLOW DAM GALLERY', 'TURBINE HALL']],
  [15, 'OBSERVATORY RIDGE',     ['RIDGE FUNICULAR', 'DOME SHUTTER', 'RADIO DISH', 'LENS WORKSHOP', 'SUMMIT BEACON']],
  [16, 'SHIPYARD SLIPWAYS',     ['PLATE SHOP', 'DOCK CAISSON', 'LAUNCH WAYS', 'HAMMERHEAD CRANE', 'KEEL BLOCKS']],
  [17, 'CASTLE KEEP',           ['CURTAIN WALL', 'TREASURY VAULT', 'PORTCULLIS GATE', 'DRAWBRIDGE', 'GREAT KEEP']],
  [18, 'REFINERY ROW',          ['REFINERY GATE', 'CRACKING TOWER', 'STORAGE TANKS', 'LOADING GANTRY', 'REFINERY CORE']], // chapter name FILMED (NEXT 18 • REFINERY ROW); stage names DERIVED
  [19, 'PIPELINE WORKS',        ['PUMP STATION', 'VALVE MANIFOLD', 'PIPE BRIDGE', 'CATALYTIC STACK', 'MAIN CONTROL']],      // DERIVED — never shown in footage
  [20, 'MOUNTAIN PASS',         ['TOLL GATE', 'SNOW SHED', 'LOOKOUT HUT', 'TUNNEL PORTAL', 'PASS GATEHOUSE']],
  [21, 'AIRFIELD HANGARS',      ['CONTROL TOWER', 'HANGAR DOORS', 'BLAST FENCE', 'RADAR DOME', 'FUEL PUMP HOUSE']],
  [22, 'CLOCKWORK WORKS',       ['GEAR TRAIN', 'PENDULUM HALL', 'SPRING PRESS', 'ESCAPEMENT TOWER', 'MASTER CLOCK']],
  [23, 'POWER STATION',         ['TRANSFORMER YARD', 'TURBINE HALL', 'COOLING TOWER', 'SWITCHGEAR ROOM', 'GENERATOR CORE']],
  [24, 'UNDERCITY METRO',       ['TICKET HALL', 'PLATFORM TRAIN', 'SIGNAL CABIN', 'VENT SHAFT', 'FLOOD GATE']],
  [25, 'DEEP FOUNDRY',          ['CRUCIBLE GANTRY', 'ROLLING MILL', 'SAND MOULDS', 'BLAST FURNACE', 'FORGE PRESS']],
  [26, 'SKY BRIDGES',           ['GLASS WALKWAY', 'RAISED DRAWBRIDGE', 'WATER TOWER LINK', 'SUSPENSION DECK', 'SKY LOBBY']],
  [27, 'STAR FORT',             ['RAVELIN', 'FIELDWORK STORE', 'GATEHOUSE', 'BASTION FRONT', 'STAR KEEP']],
  [28, 'THE GRAND BASTION',     ['OUTER CURTAIN', 'COUNTERWEIGHT GATE', 'VAULT OF BOLTS', 'LANTERN TOWER', 'GRAND BASTION']],
];

export const CHAPTER_COUNT = CHAPTERS_RAW.length; // 28
export const STAGES_PER_CHAPTER = 5;
export const STAGE_COUNT = CHAPTER_COUNT * STAGES_PER_CHAPTER; // 140

export const CHAPTERS = CHAPTERS_RAW.map(([n, name, names]) => ({
  n,
  name,
  stages: names.map((stageName, i) => {
    const num = (n - 1) * 5 + i + 1;
    const rig = RIG_BY_SLOT[i];
    const coreGoal = rig !== 'wall';
    return {
      num, ch: n, slot: i, name: stageName, rig,
      // objective: core target for range/fortress; destruction quota for wall
      goal: coreGoal ? 'core' : 'destroy',
      goalNeed: coreGoal ? 1 : 16 + (n % 4) * 3,
      shots: STAGE_SHOTS,
      // star thresholds (shots used): 3★ ≤ ceil(shots/2), 2★ ≤ shots-1, 1★ = cleared
      star3: Math.ceil(STAGE_SHOTS / 2),
      star2: STAGE_SHOTS - 1,
      coins: 60 + n * 4 + i * 6,
      unlockText: num > 1 ? `Clear stage ${num - 1}` : null,
    };
  }),
}));

export function getStage(num) {
  const ch = Math.floor((num - 1) / 5) + 1;
  const idx = (num - 1) % 5;
  return CHAPTERS[ch - 1]?.stages[idx] || null;
}

export function getChapter(n) { return CHAPTERS[n - 1] || null; }

// Star rating from a cleared run.
export function starsForRun(stage, shotsUsed, cleared) {
  if (!cleared) return 0;
  if (shotsUsed <= stage.star3) return 3;
  if (shotsUsed <= stage.star2) return 2;
  return 1;
}
