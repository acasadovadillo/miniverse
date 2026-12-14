// The clothes counter (ROADMAP FASE 6 «Tiendas de ropa», ../clothesshop.js; ?tiendaropa=0: not built, though one already built
// is still drawn): an oak counter with stacks of folded shirts and a measuring tape on top, behind it an iron clothes rail on
// two feet with coats and shirts hanging from it, and a dress form on its stand at one end. Only boxes of the models' shared
// materials (models.js), merged with the rest of their chunk: nothing drawn each frame. Its customers at +z, as the gun
// counter's (gunshop3d.js)
const W = 0.48, D = 0.24, H = 0.9;
// the hanging garments on the rail: [x, half width, length, material]
const HANGING = [[-0.36, 0.08, 0.72, 'peltD'], [-0.19, 0.08, 0.62, 'quiltK'], [-0.03, 0.075, 0.5, 'cloth'], [0.12, 0.075, 0.52, 'sofa'], [0.27, 0.08, 0.7, 'leather']];
// the folded piles on the counter: [x0, x1, layers, material]
const PILES = [[-0.4, -0.2, 4, 'cloth'], [-0.14, 0.06, 3, 'quiltK'], [0.12, 0.32, 5, 'pelt']];

export function clothesCounter(m) {
  // the counter: plinth, the planked front between two stiles, the top with its moulding
  m.box('dark', -W + 0.03, 0, -D + 0.04, W - 0.03, 0.1, D - 0.03);
  m.box('plank', -W, 0.1, -D, W, H, D - 0.02);
  m.box('wood', -W, 0.1, D - 0.03, -W + 0.07, H, D).box('wood', W - 0.07, 0.1, D - 0.03, W, H, D);
  m.box('light', -W + 0.12, 0.25, D - 0.025, W - 0.12, H - 0.12, D - 0.005);
  m.box('dark', -W - 0.03, H, -D - 0.03, W + 0.03, H + 0.04, D + 0.04);
  // on top: the folded piles (each layer a hair narrower, as folded cloth sits) and a rolled measuring tape
  const T = H + 0.04;
  for (const [x0, x1, n, k] of PILES) for (let i = 0; i < n; i++) m.box(k, x0 + i * 0.004, T + i * 0.028, -0.14 + i * 0.003, x1 - i * 0.004, T + (i + 1) * 0.028 - 0.003, 0.04 - i * 0.003);
  m.box('quiltB', 0.37, T, 0.06, 0.43, T + 0.02, 0.12);
  // the rail behind: two iron uprights on flat feet, the bar across, the garments on their wooden hangers
  const z = -D - 0.2, top = 1.55;
  for (const x of [-0.46, 0.46]) {
    m.box('iron', x - 0.015, 0, z - 0.12, x + 0.015, 0.025, z + 0.12);
    m.box('iron', x - 0.012, 0.025, z - 0.012, x + 0.012, top, z + 0.012);
  }
  m.box('iron', -0.47, top - 0.025, z - 0.01, 0.47, top, z + 0.01);
  for (const [x, w, len, k] of HANGING) {
    m.box('wood', x - w, top - 0.07, z - 0.008, x + w, top - 0.05, z + 0.008);   // the hanger
    m.box(k, x - w, top - 0.07 - len, z - 0.03, x + w, top - 0.07, z + 0.03);   // the garment, its shoulders on the hanger
  }
  // the dress form at the counter's end: a stand on three feet, the padded torso, a neck knob
  const fx = W + 0.22, fz = -0.02;
  m.box('dark', fx - 0.14, 0, fz - 0.02, fx + 0.14, 0.03, fz + 0.02).box('dark', fx - 0.02, 0, fz - 0.14, fx + 0.02, 0.03, fz + 0.14);
  m.box('dark', fx - 0.015, 0.03, fz - 0.015, fx + 0.015, 0.95, fz + 0.015);
  m.box('peltL', fx - 0.13, 0.95, fz - 0.09, fx + 0.13, 1.18, fz + 0.09);   // the hips
  m.box('peltL', fx - 0.11, 1.18, fz - 0.08, fx + 0.11, 1.3, fz + 0.08);    // the waist
  m.box('peltL', fx - 0.15, 1.3, fz - 0.1, fx + 0.15, 1.5, fz + 0.1);       // the bust and shoulders
  m.box('dark', fx - 0.03, 1.5, fz - 0.03, fx + 0.03, 1.58, fz + 0.03);
}
