// The icebox and the wash tub (src/freshness.js, src/washtub.js), drawn in a model of models.js (m) with the materials shared
// by tints.js: simple joinery, as the rest of the house's furniture.
import * as THREE from 'three';

const GEO = new Map();
const made = (k, make) => { if (!GEO.has(k)) GEO.set(k, make()); return GEO.get(k); };
const boxG = (a, b, c) => made(`b${a},${b},${c}`, () => new THREE.BoxGeometry(a, b, c));
// What is drawn inside, or too small to bump: the model's boxes stay as they were
const inside = (m, draw) => { const n = m.solids.length; draw(); m.solids.length = n; };

// ---------- the icebox ----------
// A cabinet of thick boards on short feet: the ice behind the small door at the top, the food behind the big one, both with iron
// strap hinges and a latch; a zinc tray below catches the melt. Its back at z = -0.27
export function iceBox(m) {
  const x = 0.43, z0 = -0.27, z1 = 0.25, H = 1.22;
  m.box('wood', -x, 0.1, z0, x, H, z1).box('light', -x - 0.025, H, z0 - 0.005, x + 0.025, H + 0.045, z1 + 0.03);
  inside(m, () => {
    for (const u of [-x, x - 0.07]) for (const v of [z0, z1 - 0.07]) m.box('dark', u, 0, v, u + 0.07, 0.1, v + 0.07);
    for (const s of [-1, 1]) m.box('dark', s * x - 0.012, 0.1, z0 + 0.02, s * x + 0.012, 0.17, z1 - 0.02);
    // the doors, each with its sunk panel
    for (const [y0, y1] of [[0.18, 0.74], [0.79, 1.17]]) {
      m.box('dark', -0.375, y0, z1, 0.375, y1, z1 + 0.035);
      m.box('wood', -0.29, y0 + 0.075, z1 + 0.035, 0.29, y1 - 0.075, z1 + 0.045);
      for (const y of [y0 + 0.07, y1 - 0.07]) {
        m.box('iron', -0.385, y - 0.018, z1 + 0.036, -0.2, y + 0.018, z1 + 0.046);
        m.geo('iron', made('pin', () => new THREE.CylinderGeometry(0.013, 0.013, 0.06, 8)), -0.388, y, z1 + 0.035);
      }
      const y = (y0 + y1) / 2;
      m.box('iron', 0.31, y - 0.035, z1 + 0.036, 0.36, y + 0.035, z1 + 0.046).box('brass', 0.25, y - 0.011, z1 + 0.05, 0.35, y + 0.011, z1 + 0.066);
    }
    m.box('steel', -0.2, 0.02, z1 - 0.2, 0.2, 0.065, z1 + 0.06);   // (the drip tray)
  });
}

// ---------- the wash tub ----------
// A round tub of staves with two iron hoops and two rope-worn handles, and a ribbed washing board leaning on its rim. level 0 dry,
// 1 to 3 more water (none given: the icon and the preview, full)
const R = 0.4, RI = 0.365, H = 0.4, STAVES = 18;
// (the wall seen from within: the same cylinder turned inside out)
const inner = () => made('inner', () => {
  const g = new THREE.CylinderGeometry(RI, RI, H - 0.05, 28, 1, true), I = g.index.array, N = g.attributes.normal;
  for (let i = 0; i < I.length; i += 3) { const k = I[i]; I[i] = I[i + 2]; I[i + 2] = k; }
  for (let i = 0; i < N.count; i++) N.setXYZ(i, -N.getX(i), -N.getY(i), -N.getZ(i));
  return g;
});
const disc = () => made('disc', () => new THREE.CircleGeometry(RI, 28).rotateX(-Math.PI / 2));
export function washTub(m, level) {
  const L = level === undefined ? 3 : +level || 0;
  inside(m, () => {
    m.geo('wood', made('outer', () => new THREE.CylinderGeometry(R, R, H, 28, 1, true)), 0, H / 2, 0);
    m.geo('dark', inner(), 0, 0.05 + (H - 0.05) / 2, 0);
    m.geo('light', made('rim', () => new THREE.RingGeometry(RI, R, 28).rotateX(-Math.PI / 2)), 0, H, 0);
    for (let i = 0; i < STAVES; i++) { const a = i / STAVES * Math.PI * 2; m.geo('dark', boxG(0.006, H - 0.01, 0.005), Math.sin(a) * R, H / 2, Math.cos(a) * R, [0, a, 0]); }
    for (const y of [0.09, 0.3]) m.geo('iron', made('hoop', () => new THREE.CylinderGeometry(R + 0.007, R + 0.007, 0.03, 28, 1, true)), 0, y, 0);
    // the handles: a stave on each side taller than the rest, with a bar across
    for (const s of [-1, 1]) {
      for (const v of [-0.07, 0.07]) m.box('wood', s * (R - 0.017) - 0.017, H - 0.02, v - 0.017, s * (R - 0.017) + 0.017, H + 0.075, v + 0.017);
      m.box('light', s * (R - 0.017) - 0.018, H + 0.07, -0.1, s * (R - 0.017) + 0.018, H + 0.1, 0.1);
    }
    m.geo(L ? 'wellWater' : 'dirtWet', disc(), 0, L ? 0.05 + (H - 0.05) * [0, 0.32, 0.58, 0.82][L] : 0.052, 0);
    // the washing board, its ribs of zinc
    const lean = -0.6, at = (u, d) => [Math.cos(lean) * u - Math.sin(lean) * d, Math.sin(lean) * u + Math.cos(lean) * d], foot = [0.06, -0.13];
    const put = (k, w, h, dz, x, u, d) => { const [y, z] = at(u, d); m.geo(k, boxG(w, h, dz), x, foot[0] + y, foot[1] + z, [lean, 0, 0]); };
    put('light', 0.3, 0.6, 0.014, 0, 0.3, 0);
    for (const s of [-1, 1]) put('wood', 0.03, 0.62, 0.028, s * 0.15, 0.31, 0);
    for (let i = 0; i < 9; i++) put('steel', 0.27, 0.014, 0.012, 0, 0.14 + i * 0.037, 0.012);
  });
  m.solids.push([-R, 0, -R, R, H, R]);
}
