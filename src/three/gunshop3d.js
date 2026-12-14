// The gun counter (ROADMAP FASE 4 «Armería», ../firearms.js; ?armas=0: not built, though one already built is still drawn): an oak
// counter with a glass case on top (a box of cartridges and a pistol-grip cleaning rod inside, on green felt) and, behind it, an
// iron rack standing with two long guns upright in it. Only boxes of the models' shared materials (models.js), merged with the
// rest of their chunk: nothing drawn each frame. Its customers at +z, as the business counter's (shop3d.js)
const W = 0.48, D = 0.26, H = 0.9;

export function gunCounter(m) {
  // the counter: plinth, the planked front between two stiles, the top with its moulding
  m.box('dark', -W + 0.03, 0, -D + 0.04, W - 0.03, 0.1, D - 0.03);
  m.box('plank', -W, 0.1, -D, W, H, D - 0.02);
  m.box('wood', -W, 0.1, D - 0.03, -W + 0.07, H, D).box('wood', W - 0.07, 0.1, D - 0.03, W, H, D);
  m.box('light', -W + 0.12, 0.25, D - 0.025, W - 0.12, H - 0.12, D - 0.005);
  m.box('dark', -W - 0.03, H, -D - 0.03, W + 0.03, H + 0.04, D + 0.04);
  // the glass case on top: a dark frame, green felt, a box of cartridges and the cleaning rod
  const T = H + 0.04;
  m.box('leafD', -W + 0.04, T, -D + 0.04, W - 0.04, T + 0.012, D - 0.04);
  m.box('red', -0.3, T + 0.012, -0.08, -0.12, T + 0.06, 0.06).box('brass', -0.28, T + 0.06, -0.06, -0.14, T + 0.065, 0.04);
  m.box('steel', 0.0, T + 0.015, -0.01, 0.34, T + 0.03, 0.01).box('dark', 0.3, T + 0.012, -0.03, 0.4, T + 0.04, 0.03);
  for (const [x0, x1] of [[-W, -W + 0.03], [W - 0.03, W]]) m.box('dark', x0, T, -D, x1, T + 0.2, D);
  m.box('dark', -W, T + 0.2, -D, W, T + 0.22, D);
  m.box('glass', -W + 0.03, T, D - 0.01, W - 0.03, T + 0.2, D).box('glass', -W + 0.03, T + 0.012, -D + 0.01, W - 0.03, T + 0.2, D - 0.01);
  // the rack behind: two iron uprights joined by a top and a foot bar, each gun upright in its notch
  const z = -D - 0.22;
  for (const x of [-0.4, 0.4]) m.box('iron', x - 0.02, 0, z - 0.06, x + 0.02, 1.45, z + 0.06);
  m.box('iron', -0.42, 0.12, z - 0.07, 0.42, 0.16, z + 0.07).box('iron', -0.42, 1.38, z - 0.03, 0.42, 1.42, z + 0.03);
  for (const x of [-0.18, 0.12]) {
    m.box('wood', x - 0.03, 0.16, z - 0.05, x + 0.03, 0.62, z + 0.03);   // the stock
    m.box('dark', x - 0.022, 0.62, z - 0.03, x + 0.022, 0.86, z + 0.02);   // the action
    m.box('iron', x - 0.012, 0.86, z - 0.014, x + 0.012, 1.4, z + 0.01);   // the barrel
  }
}
