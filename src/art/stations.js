// Data of what is placed in the world (workstations and furniture): light, fire, what takes two
// tiles and how close it goes to the wall. And the drawing of the hearth for its icon on the build palette
// (40×70 canvas, anchor at 20,58).
import { ramp } from '../util.js';
import { boxCol } from '../iso.js';

export const PLACE_W = 40, PLACE_H = 70, PLACE_AX = 20, PLACE_AY = 58;

const woodD = boxCol('#7a5030');

// Stone hearth: a body almost as wide as the tile with the big mouth facing forward, a wooden mantel
// and, on top, the stone flue up to z = top, set at the back (against the wall). In a house, the flue rises
// up to the eave (art/build.js draws it on a taller canvas) and the roof puts the cap on top.
export const HEARTH_BACK = 0.34;   // from its centre to its back (to set it against the wall)
export function drawHearth(I, g, top) {
  const st = ramp('#a59e92'), X0 = -0.46, X1 = 0.46, Y0 = -HEARTH_BACK, Y1 = 0.26, H = 40;
  const SX0 = -0.3, SX1 = 0.3, SY1 = 0.02;   // the flue
  I.box(X0, Y0, X1, Y1, 0, H, { top: st.l, left: st.b, right: st.d });
  // Stones: courses on the two faces that are seen
  for (const z of [8, 16, 24, 32]) { I.edge([0, 1], [X0, Y1, z], [X1, Y1, z], st.d); I.edge([1, 0], [X1, Y0, z], [X1, Y1, z], st.d2); }
  for (const [u, z] of [[-0.4, 0], [0.38, 0], [-0.4, 16], [0.38, 16], [-0.3, 24], [0.3, 24], [-0.1, 32], [0.2, 32]]) I.faceL(Y1, u, u + 0.02, z, z + 8, st.d);
  for (const [u, z] of [[-0.1, 0], [0.1, 8], [-0.2, 16], [0.05, 24], [-0.12, 32]]) I.faceR(X1, u, u + 0.02, z, z + 8, st.d2);
  // The mouth: an arch of dark stone, a black hollow and the grate
  I.faceL(Y1, -0.34, 0.34, 0, 27, '#4a4038');
  I.faceL(Y1, -0.29, 0.29, 0, 24, '#1c1412');
  I.faceL(Y1, -0.22, 0.22, 2, 4, '#3a3036');
  I.faceL(Y1, -0.16, 0.16, 4, 6, '#3a2418');                // brasas apagadas
  I.box(X0 - 0.05, Y0, X1 + 0.05, Y1 + 0.08, H, H + 4, woodD);   // mantel
  // The flue, against the wall, with its courses
  I.box(SX0, Y0, SX1, SY1, H + 4, top, { top: st.l, left: st.b, right: st.d });
  for (let z = H + 10; z < top - 2; z += 8) { I.edge([0, 1], [SX0, SY1, z], [SX1, SY1, z], st.d); I.edge([1, 0], [SX1, Y0, z], [SX1, SY1, z], st.d2); }
  for (let z = H + 4, i = 0; z < top - 6; z += 8, i++) I.faceL(SY1, i % 2 ? -0.05 : 0.12, (i % 2 ? -0.05 : 0.12) + 0.02, z, z + 8, st.d);
}

// Where the fire's mouth is (for the flicker), relative to the anchor
export const GLOW = { horno: [0, 0.42, 4], cocina: [0, 0.4, 4], chimenea: [0, 0.27, 6] };
// What gives light at night: [dx, dy, z, radius]
export const LIGHT = { post_lantern: [0, 0.4, 28, 60], street_lamp: [0, 0, 45, 80], horno: [0, 0.42, 6, 42], cocina: [0, 0.4, 6, 34], lampara: [0, 0, 35, 70], antorcha: [0, 0, 28, 52], chimenea: [0, 0.3, 12, 70], vela: [0, 0, 8, 26], oil_lamp: [0, 0, 10, 34], candelabro: [0, 0, 44, 80] };

// What takes more than one tile: 'long', its own and the one in front (+y; turned, the one at +x); 'wide' (the double
// bed), also the two beside it (+x; turned, -y); 'pair' (the sofa), its own and the one beside it; 'table' (the big
// table), those of its size around its own
export const LONG = { cama: 'long', cama_nino: 'long', banera: 'long', cama_doble: 'wide', sofa: 'pair', pew: 'pair', mesa_grande: 'table', shop_counter: 'pair', desk: 'pair', wedding_arch: 'pair', harvest_cart: 'long' };
export const BED_BACK = 0.46;   // from the headboard's tile to the back of the bed
// The four turns (R): where the front of the furniture (the model's z+) faces on the grid, where its
// right side (x+) ends up and its angle. 0: +y; 1: +x; 2: -y; 3: -x
export const FRONT = [[0, 1], [1, 0], [0, -1], [-1, 0]], SIDE = [[1, 0], [0, -1], [-1, 0], [0, 1]];
export const front = rot => FRONT[(rot || 0) % 4], yawOf = rot => ((rot || 0) % 4) * Math.PI / 2;
// Rugs: five sizes (1×1, 1×2, 2×2, 2×3 and 3×4), lengthwise or crosswise; they are chosen with R and saved
// as their turn. The chosen tile ends up in the middle
export const RUG_SIZES = [[1, 1], [1, 2], [2, 1], [2, 2], [2, 3], [3, 2], [3, 4], [4, 3]];
export const rugRect = (tx, ty, k = 0) => { const [w, h] = RUG_SIZES[(k || 0) % RUG_SIZES.length]; return { x0: tx - Math.floor((w - 1) / 2), y0: ty - Math.floor((h - 1) / 2), w, h }; };
// Big table: four sizes (2×1, 2×2, 3×1 and 3×2), lengthwise or crosswise, chosen with R and saved
// as their turn. The chosen tile ends up in the middle (the rest, at most one tile away)
export const TABLE_SIZES = [[2, 1], [1, 2], [2, 2], [3, 1], [1, 3], [3, 2], [2, 3]];
export const tableRect = (tx, ty, k = 0) => { const [w, h] = TABLE_SIZES[(k || 0) % TABLE_SIZES.length]; return { x0: tx - Math.floor((w - 1) / 2), y0: ty - Math.floor((h - 1) / 2), w, h }; };
// The chairs that face a table go under it: the seat under the top and the backrest outside
export const TABLES = new Set(['mesa', 'mesa_grande', 'game_table']), TUCK = 0.42;
export const footTile = (tx, ty, rot) => { const [dx, dy] = front(rot); return [tx + dx, ty + dy]; };
// The tiles it takes besides its own
export function extraTiles(id, tx, ty, rot) {
  if (!LONG[id]) return [];
  if (LONG[id] === 'table') { const r = tableRect(tx, ty, rot), out = []; for (let y = r.y0; y < r.y0 + r.h; y++) for (let x = r.x0; x < r.x0 + r.w; x++) if (x !== tx || y !== ty) out.push([x, y]); return out; }
  const foot = footTile(tx, ty, rot);
  if (LONG[id] === 'pair') { const [sx, sy] = SIDE[(rot || 0) % 4]; return [[tx + sx, ty + sy]]; }   // (the sofa: the one beside it, not the one in front)
  if (LONG[id] !== 'wide') return [foot];
  const side = SIDE[(rot || 0) % 4];
  return [foot, [tx + side[0], ty + side[1]], [foot[0] + side[0], foot[1] + side[1]]];
}
