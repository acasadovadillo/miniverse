// The mechanic's workshop (ROADMAP FASE 6 «Taller mecánico», ../workshop.js; ?averias=0: not built, though one already built is
// still drawn): a two-post lift a vehicle drives in between (along z, its posts either side, its swing arms folded along them and
// an overhead beam well over a car's roof), and a steel tool bench with a vice, a pegboard of tools and a red tool chest. Only
// boxes of the models' shared materials (models.js), merged with the rest of their chunk: nothing drawn each frame.
// (the lift's and the chest's red paint is the pump's: pump3d.js PUMP_MATS pumpPaint, among the models' own)
const LIFT = { x: 1.5, post: 0.13, h: 3.7, beam: 3.45 };

// ---------- the two-post lift ----------
export function carLift(m) {
  const { x, post: p, h, beam } = LIFT;
  for (const s of [-1, 1]) {
    const cx = s * x;
    // the base plate, the post (a red steel column with its carriage), the two swing arms folded along it and their pads
    m.box('iron', cx - 0.3, 0, -0.32, cx + 0.3, 0.03, 0.32);
    m.box('pumpPaint', cx - p, 0.03, -p, cx + p, h, p);
    m.box('steel', cx - p - 0.02, 0.12, -p - 0.04, cx + p + 0.02, 0.62, p + 0.04);
    for (const z of [-1, 1]) {
      m.box('steel', cx - s * 0.2 - 0.05, 0.14, z * p, cx - s * 0.2 + 0.05, 0.2, z * 1.05);
      m.box('dark', cx - s * 0.2 - 0.07, 0.2, z * 1.0 - 0.07, cx - s * 0.2 + 0.07, 0.25, z * 1.0 + 0.07);
    }
  }
  // the overhead beam joining the posts (the hoses and the cable to the other one run along it), and the power unit
  m.box('pumpPaint', -x - p, beam, -0.1, x + p, beam + 0.2, 0.1);
  m.box('dark', -x, beam - 0.04, -0.03, x, beam, 0.03);
  m.box('iron', x + p, 0.9, -0.16, x + p + 0.26, 1.35, 0.16);
  m.cyl('steel', x + p + 0.13, 1.35, 0, 0.09, 0.09, 0.3, 12);
  for (const s of [-1, 1]) m.solids.push([s * x - p - 0.05, 0, -p - 0.05, s * x + p + 0.05, h, p + 0.05]);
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
