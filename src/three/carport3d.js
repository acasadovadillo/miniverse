// The home garage (ROADMAP «Mercado inmobiliario › Garaje», ../garage.js; ?garaje=0: not built, though one already built is still
// drawn): a single-car garage some 3.5 × 6 m, limewashed stone walls on a stone plinth, a clay-tiled gable roof along its length,
// a concrete floor and a wide steel up-and-over door at the front (z+). arg: 'shut' or 'open' (the door down, or tipped up and
// lying under the roof), and 'in' after it: the walls cut low and no roof, to see inside while one is in it (three/world3d.js
// showInside). Only boxes of the models' shared materials (models.js), merged with the rest of their chunk: nothing drawn each
// frame. Its solids (what bumps: world/scenes.js freeObject takes those under 1 m as walls) are the walls, the door when shut
// and one box for the roof; the details are drawn without solids.
export const CARPORT = { W: 1.75, D: 3, H: 2.4, T: 0.15, DW: 1.3, DH: 2.15 };

export function carport(m, arg, cut) {
  const { W, D, T, DW } = CARPORT, open = arg === 'open', inside = cut === 'in', H = inside ? 0.9 : CARPORT.H, DH = inside ? 0.9 : CARPORT.DH;
  const soft = (key, ...b) => m.B(key).box(...b, { s: 0.5 });
  // the walls (back, sides, the two piers either side of the door) and the lintel over the doorway
  m.box('limewash', -W, 0, -D, W, H, -D + T).box('limewash', -W, 0, -D, -W + T, H, D).box('limewash', W - T, 0, -D, W, H, D);
  m.box('limewash', -W, 0, D - T, -DW, H, D).box('limewash', DW, 0, D - T, W, H, D);
  if (!inside) soft('limewash', -DW, DH, D - T, DW, H, D);
  // the stone plinth round the foot of the walls, the concrete floor, and a step of stone at the door
  for (const [x0, z0, x1, z1] of [[-W - 0.03, -D - 0.03, W + 0.03, -D + T], [-W - 0.03, -D, -W + T, D + 0.03], [W - T, -D, W + 0.03, D + 0.03], [-W - 0.03, D - T, -DW, D + 0.03], [DW, D - T, W + 0.03, D + 0.03]]) soft('stone', x0, 0, z0, x1, 0.32, z1);
  soft('stone', -W + T, -0.08, -D + T, W - T, 0.025, D - T);
  soft('stone', -DW, -0.08, D - T, DW, 0.03, D + 0.12);
  // the steel frame of the doorway
  soft('iron', -DW - 0.06, 0, D, -DW, DH + 0.06, D + 0.03); soft('iron', DW, 0, D, DW + 0.06, DH + 0.06, D + 0.03); soft('iron', -DW - 0.06, DH, D, DW + 0.06, DH + 0.06, D + 0.03);
  // the up-and-over door: down, a ribbed steel leaf in the doorway with its handle; up, the leaf lying flat under the roof on
  // its two runners along the walls
  if (!open) {
    m.box('steel', -DW + 0.02, 0.03, D - 0.07, DW - 0.02, DH - 0.01, D - 0.03);
    for (let y = 0.3; y < DH - 0.1; y += 0.32) soft('iron', -DW + 0.04, y, D - 0.03, DW - 0.04, y + 0.04, D - 0.015);
    if (!inside) soft('dark', -0.12, 0.98, D - 0.02, 0.12, 1.04, D + 0.02);
  } else if (!inside) soft('steel', -DW + 0.02, DH + 0.02, D - 0.1 - DH, DW - 0.02, DH + 0.06, D - 0.1);
  if (!inside) for (const x of [-DW - 0.02, DW - 0.02]) soft('iron', x, DH + 0.06, D - 0.2 - DH, x + 0.04, DH + 0.1, D - T);
  // a small window high in each side wall
  if (!inside) for (const s of [-1, 1]) { const x = s * (W + 0.005); soft('dark', x - 0.02, 1.5, -1.0, x + 0.02, 1.95, 0.2); soft('glass', x - 0.025, 1.56, -0.94, x + 0.025, 1.89, 0.14); }
  if (inside) return;
  // the ceiling, then the clay-tiled gable roof along the length and its solid box
  soft('dark', -W + T, H - 0.05, -D + T, W - T, H, D - T);
  soft('dark', -W - 0.25, H - 0.02, -D - 0.3, W + 0.25, H + 0.04, D + 0.3);
  m.B('brick').box(-W - 0.25, H + 0.04, -D - 0.3, W + 0.25, H + 0.08, D + 0.3, { s: 0.5 });
  roof(m, 'brick', -W - 0.25, W + 0.25, -D - 0.3, D + 0.3, H + 0.08, 0.62);
  soft('dark', -0.06, H + 0.62, -D - 0.32, 0.06, H + 0.72, D + 0.32);
  m.solids.push([-W - 0.25, H - 0.05, -D - 0.3, W + 0.25, H + 0.72, D + 0.3]);
}

// A gable roof with its ridge along z (as models.js roofPrismZ: its two slopes and the gable ends)
function roof(m, key, x0, x1, z0, z1, y0, h) {
  const B = m.B(key), xm = (x0 + x1) / 2, A = [x0, y0, z1], Bp = [x1, y0, z1], C = [x1, y0, z0], D = [x0, y0, z0], E = [xm, y0 + h, z1], F = [xm, y0 + h, z0];
  B.quadN(D, A, E, F, [-0.6, 0.8, 0], [[z0, 0], [z1, 0], [z1, 1], [z0, 1]]);
  B.quadN(Bp, C, F, E, [0.6, 0.8, 0], [[z1, 0], [z0, 0], [z0, 1], [z1, 1]]);
  B.tri(A, Bp, E, [0, 0, 1], [[x0, 0], [x1, 0], [xm, h]]);
  B.tri(C, D, F, [0, 0, -1], [[x1, 0], [x0, 0], [xm, h]]);
}
