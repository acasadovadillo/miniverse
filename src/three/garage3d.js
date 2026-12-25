// The mechanic's workshop (ROADMAP FASE 6 «Taller mecánico», ../workshop.js; ?averias=0: not built, though one already built is
// still drawn): a two-post lift a vehicle drives in between (along z, its posts either side and an overhead beam with its stop
// bar well over a car's roof; the lane painted on the floor), and a steel tool bench with a vice, a pegboard of tools and a red
// tool chest. Only boxes of the models' shared materials (models.js), merged with the rest of their chunk: nothing drawn each
// frame. What moves, the carriages up the posts with their four swing arms and pads, is three/lift3d.js's (at the height the
// lift is at, workshop.js), built from LIFT's numbers here.
// (the lift's and the chest's red paint is the pump's: pump3d.js PUMP_MATS pumpPaint, among the models' own; the lane's yellow
// paint is GARAGE_MATS liftLine)
import { mat } from './geo.js';
import { apagado } from '../arte.js';

// The lift's numbers (m, in its own frame: x across, z along the lane, y up), shared with workshop.js and three/lift3d.js:
//   x the posts' middles, post their half side, h their top, beam the overhead beam's underside (its stop bar under it);
//   pivotX / pivotZ where each arm turns on its carriage, fold the arm's length folded along its post, arm0 the arms'
//   underside with the lift down, armT their thickness, pad its height on top: the pads' top is PAD0 + the lift's height;
//   unit the power unit on the right post (+x) and its control box, the hand's spot, where it is worked from
export const LIFT = { x: 1.5, post: 0.13, h: 4.1, beam: 3.85, pivotX: 1.3, pivotZ: 0.13, fold: 0.92, arm0: 0.14, armT: 0.06, pad: 0.05, unit: [1.63, 1.89, 0.9, 1.35, -0.16, 0.16], control: [2.3, 1.2, 0.1] };
export const PAD0 = LIFT.arm0 + LIFT.armT + LIFT.pad;
export const GARAGE_MATS = { liftLine: () => mat({ color: apagado('#c9a227'), roughness: 0.85 }) };

// ---------- the two-post lift ----------
export function carLift(m) {
  const { x, post: p, h, beam } = LIFT, [u0, u1, y0, y1, z0, z1] = LIFT.unit;
  for (const s of [-1, 1]) {
    const cx = s * x;
    // the base plate and the post (a red steel column, the safety locks' rack up its inner face)
    m.box('iron', cx - 0.3, 0, -0.32, cx + 0.3, 0.03, 0.32);
    m.box('pumpPaint', cx - p, 0.03, -p, cx + p, h, p);
    m.box('steel', cx - s * p - s * 0.012, 0.3, -0.03, cx - s * p, h - 0.4, 0.03);
  }
  // the overhead beam joining the posts (the hoses and the cable to the other one run along it) and the stop bar under it,
  // which stops the lift if a roof touches it
  m.box('pumpPaint', -x - p, beam, -0.1, x + p, beam + 0.2, 0.1);
  m.box('dark', -x + 0.2, beam - 0.04, -0.03, x - 0.2, beam, 0.03);
  // the power unit on the right post: its motor and oil tank, and the control box with its two buttons (green up, red down)
  m.box('iron', u0, y0, z0, u1, y1, z1);
  m.cyl('steel', (u0 + u1) / 2, y1, 0, 0.09, 0.09, 0.3, 12);
  m.box('dark', u1, 1.08, -0.09, u1 + 0.05, 1.3, 0.09);
  m.box('leaf', u1 + 0.05, 1.21, -0.035, u1 + 0.07, 1.25, 0.005).box('red', u1 + 0.05, 1.13, -0.035, u1 + 0.07, 1.17, 0.005);
  // the lane painted on the floor: its two edges, where the wheels go between, and the marks level with the posts (the
  // middle of the car there)
  for (const s of [-1, 1]) {
    m.box('liftLine', s * 1.05 - 0.04, 0, -3.2, s * 1.05 + 0.04, 0.012, -0.36);
    m.box('liftLine', s * 1.05 - 0.04, 0, 0.36, s * 1.05 + 0.04, 0.012, 3.2);
    m.box('liftLine', s * 1.05 - (s > 0 ? 0.3 : 0), 0, -0.04, s * 1.05 + (s > 0 ? 0 : 0.3), 0.012, 0.04);
  }
  for (const s of [-1, 1]) m.solids.push([s * x - p - 0.05, 0, -p - 0.05, s * x + p + 0.05, h, p + 0.05]);
  m.solids.push([u0, y0, z0, u1 + 0.07, y1, z1]);
  m.solids.push([-x - p, beam, -0.1, x + p, beam + 0.2, 0.1]);
}

// ---------- the tool bench ----------
export function toolBench(m) {
  const w = 0.48, d = 0.3, top = 0.9;
  // the steel top on its frame and legs, a shelf below with a box of spare parts
  m.box('steel', -w, top - 0.04, -d, w, top, d);
  for (const [lx, lz] of [[-w + 0.03, -d + 0.03], [w - 0.03, -d + 0.03], [-w + 0.03, d - 0.03], [w - 0.03, d - 0.03]]) m.box('iron', lx - 0.025, 0, lz - 0.025, lx + 0.025, top - 0.04, lz + 0.025);
  m.box('iron', -w + 0.02, 0.18, -d + 0.02, w - 0.02, 0.21, d - 0.02);
  m.box('wood', -0.36, 0.21, -0.2, 0.0, 0.42, 0.18);
  // the vice at one end, the red tool chest at the other
  m.box('dark', 0.24, top, 0.08, 0.42, top + 0.06, 0.26).box('dark', 0.3, top + 0.06, 0.1, 0.36, top + 0.16, 0.3).box('dark', 0.26, top + 0.16, 0.24, 0.4, top + 0.2, 0.3);
  m.cyl('steel', 0.33, top + 0.12, 0.36, 0.01, 0.01, 0.18, 6, [Math.PI / 2, 0, 0]);
  m.box('pumpPaint', -0.44, top, -0.26, -0.08, top + 0.22, 0.02).box('steel', -0.3, top + 0.22, -0.13, -0.22, top + 0.25, -0.11);
  // the pegboard behind, with its spanners, a hammer and pliers hung on it
  m.box('wood', -w, top, -d - 0.02, w, top + 0.9, -d + 0.01);
  for (let i = 0; i < 6; i++) m.box('steel', -0.4 + i * 0.07, top + 0.4 - i * 0.03, -d + 0.01, -0.38 + i * 0.07, top + 0.7, -d + 0.025);
  m.box('dark', 0.1, top + 0.35, -d + 0.01, 0.13, top + 0.72, -d + 0.03).box('steel', 0.04, top + 0.66, -d + 0.01, 0.2, top + 0.72, -d + 0.04);
  m.box('dark', 0.28, top + 0.4, -d + 0.01, 0.3, top + 0.66, -d + 0.03).box('dark', 0.33, top + 0.4, -d + 0.01, 0.35, top + 0.66, -d + 0.03);
  m.solids.push([-w, 0, -d - 0.02, w, top + 0.9, d]);
}
