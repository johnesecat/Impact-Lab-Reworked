// Material table — colors + physics params (guide §5.2, §5.10).
export const MAT = {
  STEEL:    0,
  WOOD:     1,
  CONCRETE: 2,
  CORE_RED: 3,
  PROJ:     4, // projectile core/jacket pixels
  DEBRIS:   5, // generic hot debris (overrides mat color via temp)
  BAND:     6, // orange connector bands between column segments (gp4 rig)
  BRICK:    7, // red-brown, brittle chunky (guide §5.2)
};

export const MATERIALS = [
  { name: 'STEEL',    color: '#758FA6', density: 7.8, k: 0.9,  epsP: 0.06,  epsB: 0.25,  conduct: 1.0,  integrity: 26, resist: 1.0 },
  { name: 'WOOD',     color: '#C89A6B', density: 0.6, k: 0.55, epsP: 0.10,  epsB: 0.18,  conduct: 0.15, integrity: 10, resist: 0.35 },
  { name: 'CONCRETE', color: '#B8B0A4', density: 2.4, k: 0.9,  epsP: 0.005, epsB: 0.03,  conduct: 0.3,  integrity: 16, resist: 0.6 },
  { name: 'CORE_RED', color: '#E03232', density: 3.0, k: 0.8,  epsP: 0.02,  epsB: 0.08,  conduct: 0.5,  integrity: 30, resist: 0.8 },
  { name: 'PROJ',     color: '#E08A3C', density: 8.5, k: 1.0,  epsP: 0.005, epsB: 0.60,  conduct: 1.0,  integrity: 1e9, resist: 0 },
  { name: 'DEBRIS',   color: '#9AA4AE', density: 4.0, k: 0,    epsP: 1,     epsB: 1,     conduct: 0.6,  integrity: 6,  resist: 0.2 },
  { name: 'BAND',     color: '#E08A3C', density: 2.0, k: 0.5,  epsP: 0.08,  epsB: 0.15,  conduct: 0.7,  integrity: 8,  resist: 0.4 },
  { name: 'BRICK',    color: '#A65A40', density: 1.9, k: 0.9,  epsP: 0.005, epsB: 0.03,  conduct: 0.25, integrity: 12, resist: 0.5 },
];

// Quantized thermal ramp (guide §5.7, §6.6): hard-edged bands, no gradient.
// base → blue-purple → magenta → red-orange → orange → yellow → white-hot
const RAMP = [
  [60,   '#3E4C8F'],
  [160,  '#7C3E9E'],
  [300,  '#C23A4E'],
  [480,  '#E05E24'],
  [700,  '#F2A41C'],
  [950,  '#FFE268'],
  [1300, '#FFFFFF'],
];
export function heatColor(temp) {
  for (let i = RAMP.length - 1; i >= 0; i--) {
    if (temp >= RAMP[i][0]) return RAMP[i][1];
  }
  return null; // below band 1 → base material color
}
