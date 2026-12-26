// The food and the drink in 3D, at their real size (or almost: a little bigger, so it reads in the hand): fruit
// and vegetables, jars, jugs and glasses, bowls, breads, cakes, raw and roast meats, cheeses, eggs and fish. They are seen
// in the hand of whoever carries them (actors.js), dropped on the ground (icons.js, dropModel) and in their icon
// (icons.js, modelIcon, with their family's framing: foodView). Each one, a group with the centre of what is gripped at
// the origin; it is made once per item and cloned.
import * as THREE from 'three';
import { mat } from './geo.js';
import { ITEMS, FISH } from '../items.js';
import { apagado } from '../arte.js';
import { FISH_MODELS, TACKLE_MODELS, KEPT_MODELS } from './fish3d.js';
import { creelModel } from './traps3d.js';

const MATS = new Map();
const M = (c, o = {}) => { const k = c + JSON.stringify(o); if (!MATS.has(k)) MATS.set(k, mat({ color: apagado(c), roughness: 0.7, ...o })); return MATS.get(k); };
const GLASS = () => M('#d8e4e8', { transparent: true, opacity: 0.45, roughness: 0.08, metalness: 0.1 });
const BALL = new THREE.SphereGeometry(1, 16, 12), CYL = new THREE.CylinderGeometry(1, 1, 1, 18), CONE = new THREE.ConeGeometry(1, 1, 14);
const TORUS = new THREE.TorusGeometry(1, 0.22, 8, 16);
function add(g, geo, m, p = [0, 0, 0], s = 1, r = [0, 0, 0]) {
  const o = new THREE.Mesh(geo, m); o.position.set(...p); o.scale.set(...(typeof s === 'number' ? [s, s, s] : s)); o.rotation.set(...r);
  o.castShadow = true; g.add(o); return o;
}
// A deformed sphere (apple, tomato, ribbed pumpkin, egg…)
function blob(f, seg = 20) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.75)), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); f(v); p.setXYZ(i, v.x, v.y, v.z); }
  g.computeVertexNormals(); return g;
}
const APPLE = blob(v => { const k = 1 - 0.25 * Math.exp(-((1 - Math.abs(v.y)) ** 2) * 30) * (v.y > 0 ? 1 : 0.6); v.x *= k; v.z *= k; v.y *= 0.9; });
// (a pear: wide below, its neck up; a cherry: a ball dimpled where its stalk goes in)
const PEAR = blob(v => { const u = Math.min(1, Math.max(0, v.y / 0.65)), k = 1 - 0.42 * u * u * (3 - 2 * u); v.x *= k; v.z *= k; v.y = v.y > 0 ? v.y * 1.5 : v.y * 0.85; }, 24);
const CHERRY = blob(v => { if (v.y > 0.7) v.y -= (v.y - 0.7) * 0.9; v.x *= 1.04; }, 14);
const RIBBED = blob(v => { const a = Math.atan2(v.z, v.x), k = 1 + 0.06 * Math.cos(a * 10); v.x *= k; v.z *= k; v.y *= 0.72 - 0.1 * Math.max(0, v.y); }, 28);
const EGG = blob(v => { v.y *= 1.28; if (v.y > 0) { v.x *= 1 - 0.18 * v.y / 1.28; v.z *= 1 - 0.18 * v.y / 1.28; } });
const LUMP = blob(v => { const k = 1 + 0.12 * Math.sin(v.x * 7) * Math.sin(v.y * 6 + 1) * Math.sin(v.z * 5 + 2); v.multiplyScalar(k); });
const SLAB = blob(v => { v.y *= 0.32; v.x *= 1.35; const k = 1 + 0.08 * Math.sin(Math.atan2(v.z, v.x) * 3); v.x *= k; v.z *= k; });
const LOAF = blob(v => { v.x *= 1.6; v.y = v.y > 0 ? v.y * 0.75 : v.y * 0.3; });
const FISHG = blob(v => { v.x *= 0.35; v.y *= 0.55 * (1 - 0.6 * Math.max(0, -v.z) ** 2); v.z *= 1.9; });
// (the eel: long, thin and S-shaped; the octopus's head, a soft sack)
const EEL_S = z => 0.35 * Math.sin(z * 1.5);
const EEL = blob(v => { v.x *= 0.22; v.y *= 0.3 * (1 - 0.5 * Math.max(0, -v.z)); v.z *= 2.6; v.x += EEL_S(v.z); }, 24);
const MANTLE = blob(v => { v.y = v.y > 0 ? v.y * 1.25 : v.y * 0.7; const k = 1 + 0.06 * Math.sin(v.x * 9) * Math.sin(v.z * 7); v.x *= k; v.z *= k; });
// An apothecary's flask (the potions): a round belly, a neck and a cork stopper
const FLASK = new THREE.LatheGeometry([[0, -0.07], [0.045, -0.066], [0.068, -0.035], [0.07, 0], [0.058, 0.032], [0.026, 0.056], [0.019, 0.07], [0.019, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)), 20);
// (each family with its icon framing: see foodView)
const viewOf = (f, v) => Object.assign(f, { view: v });

// Food families
const fruit = (geo, c, s, { stem = '#5a3a20', leaf = null, calyx = null } = {}) => g => {
  add(g, geo, M(c, { roughness: 0.45 }), [0, 0, 0], s);
  if (stem) add(g, CYL, M(stem), [0, s * 0.95, 0], [0.006, s * 0.4, 0.006], [0.2, 0, 0.1]);
  if (leaf) add(g, BALL, M(leaf, { side: THREE.DoubleSide }), [0.02, s * 1.0, 0], [s * 0.35, 0.004, s * 0.16], [0, 0.5, 0.4]);
  if (calyx) for (let i = 0; i < 5; i++) { const a = i * 1.257; add(g, BALL, M(calyx), [Math.cos(a) * s * 0.25, s * 0.86, Math.sin(a) * s * 0.25], [s * 0.22, 0.006, s * 0.07], [0, -a, 0.25]); }
};
const jar = (fill, lid = '#c8b8a0') => viewOf(g => {
  add(g, CYL, GLASS(), [0, 0, 0], [0.04, 0.09, 0.04]);
  add(g, CYL, M(fill, { roughness: 0.3 }), [0, -0.008, 0], [0.036, 0.07, 0.036]);
  add(g, CYL, M(lid, { roughness: 0.95 }), [0, 0.05, 0], [0.05, 0.014, 0.05]);
  add(g, TORUS, M('#8a5a34'), [0, 0.042, 0], [0.042, 0.042, 0.03], [Math.PI / 2, 0, 0]);   // (the string)
}, 'drink');
const mug = (drink, foam = null) => viewOf(g => {
  add(g, CYL, M('#8a5a34', { roughness: 0.6 }), [0, 0, 0], [0.045, 0.11, 0.045]);   // (wooden, with hoops)
  for (const y of [-0.035, 0.035]) add(g, CYL, M('#4a4440', { metalness: 0.5, roughness: 0.4 }), [0, y, 0], [0.047, 0.008, 0.047]);
  add(g, TORUS, M('#7a4e2c'), [0.055, 0, 0], [0.025, 0.035, 0.03], [0, 0, 0]);
  add(g, CYL, M(drink, { roughness: 0.2 }), [0, 0.05, 0], [0.04, 0.008, 0.04]);
  if (foam) add(g, BALL, M(foam, { roughness: 0.9 }), [0, 0.058, 0], [0.042, 0.014, 0.042]);
}, 'drink');
const glass = drink => viewOf(g => {
  add(g, CYL, GLASS(), [0, 0, 0], [0.033, 0.1, 0.033]);
  add(g, CYL, M(drink, { roughness: 0.15, transparent: true, opacity: 0.85 }), [0, -0.012, 0], [0.03, 0.07, 0.03]);
}, 'drink');
const bottle = (drink, glassy = true) => viewOf(g => {
  add(g, CYL, glassy ? GLASS() : M('#e8e2d6', { roughness: 0.4 }), [0, 0, 0], [0.035, 0.12, 0.035]);
  add(g, CONE, glassy ? GLASS() : M('#e8e2d6', { roughness: 0.4 }), [0, 0.085, 0], [0.035, 0.05, 0.035]);
  add(g, CYL, M('#8a6a4a'), [0, 0.12, 0], [0.012, 0.02, 0.012]);
  if (glassy) add(g, CYL, M(drink, { roughness: 0.2 }), [0, -0.01, 0], [0.032, 0.095, 0.032]);
}, 'drink');
// A potion: the glass flask with what is inside in its colour (which glows a little), the cork and its string
// (what is inside, in its full colour, not toned down: it is magic and must read; the flask, of thin glass, so it does not
// hide it)
const FLASK_GLASS = () => (MATS.get('flask') || MATS.set('flask', Object.assign(mat({ color: '#e8f0f2', transparent: true, opacity: 0.28, roughness: 0.05 }), { userData: { clear: true } })).get('flask'));
const potion = color => viewOf(g => {
  add(g, FLASK, FLASK_GLASS(), [0, 0, 0], 1);
  if (!MATS.has('potion' + color)) MATS.set('potion' + color, mat({ color, roughness: 0.15, emissive: color, emissiveIntensity: 0.35 }));
  add(g, BALL, MATS.get('potion' + color), [0, -0.022, 0], [0.06, 0.045, 0.06]);
  add(g, CYL, M('#b08a5a', { roughness: 0.95 }), [0, 0.104, 0], [0.017, 0.024, 0.017]);
  add(g, TORUS, M('#8a5a34'), [0, 0.072, 0], [0.021, 0.021, 0.03], [Math.PI / 2, 0, 0]);
}, 'drink');
const bowl = (soup, bits) => viewOf(g => {
  const b = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  add(g, b, M('#a87a50', { side: THREE.DoubleSide }), [0, 0.02, 0], [0.07, 0.05, 0.07]);
  add(g, CYL, M(soup, { roughness: 0.3 }), [0, 0.012, 0], [0.062, 0.004, 0.062]);
  for (let i = 0; i < 6; i++) { const a = i * 1.1; add(g, BALL, M(bits[i % bits.length]), [Math.cos(a) * 0.035, 0.016, Math.sin(a) * 0.03], 0.011); }
}, 'flat');
const loaf = (c, round = false) => g => {
  add(g, round ? blob(v => { v.y = v.y > 0 ? v.y * 0.6 : v.y * 0.25; }) : LOAF, M(c, { roughness: 0.9 }), [0, 0, 0], round ? 0.07 : 0.06);
  for (let i = -1; i <= 1; i++) add(g, CYL, M('#e8d0a0', { roughness: 1 }), [round ? 0 : i * 0.03, round ? 0.043 : 0.044, 0], [0.004, 0.003, round ? 0.04 : 0.03], [0, round ? i * 1.05 : 0, Math.PI / 2 * 0]);
};
const pie = (filling, crust = '#c8904a') => viewOf(g => {
  add(g, CYL, M(crust, { roughness: 0.9 }), [0, 0, 0], [0.09, 0.03, 0.09]);
  add(g, CYL, M(filling, { roughness: 0.6 }), [0, 0.016, 0], [0.08, 0.004, 0.08]);
  add(g, TORUS, M(crust, { roughness: 0.9 }), [0, 0.016, 0], [0.085, 0.085, 0.04], [Math.PI / 2, 0, 0]);
}, 'flat');
const raw = (c, fat = '#f0e0d0') => viewOf(g => {
  add(g, SLAB, M(c, { roughness: 0.55 }), [0, 0, 0], 0.06);
  add(g, BALL, M(fat, { roughness: 0.6 }), [0.04, 0.004, 0.035], [0.05, 0.016, 0.012], [0, 0.5, 0]);
}, 'flat');
const roast = (c, bone = true) => g => {
  add(g, LUMP, M(c, { roughness: 0.8 }), [0, 0, 0], [0.065, 0.045, 0.05]);
  if (bone) { add(g, CYL, M('#efe6d2'), [0.085, 0, 0], [0.01, 0.06, 0.01], [0, 0, Math.PI / 2]); add(g, BALL, M('#efe6d2'), [0.115, 0, 0], 0.016); }
};
// A fish (f: its FISH entry, if it is one of those caught fishing): the body with its tail and its eyes; the eel long
// and S-shaped, the catfish with its barbels, and the goldfish of shiny metal
const fishModel = (c, cooked = false, f = {}) => viewOf(g => {
  const body = M(cooked ? '#a8703a' : c, f.rare ? { roughness: 0.25, metalness: 0.6 } : { roughness: cooked ? 0.8 : 0.35, metalness: cooked ? 0 : 0.15 });
  if (f.thin) {
    add(g, EEL, body, [0, 0, 0], 0.06);
    const at = z => 0.06 * EEL_S(z / 0.06);   // (how far it shifts sideways at that spot, to follow the S)
    add(g, BALL, body, [at(-0.15), 0.004, -0.15], [0.005, 0.02, 0.03]);   // (the tail fin, thin)
    for (const s of [-1, 1]) add(g, BALL, M('#101010', { roughness: 0.2 }), [at(0.13) + s * 0.01, 0.006, 0.13], 0.005);
    return;
  }
  add(g, FISHG, body, [0, 0, 0], 0.06);
  add(g, CONE, body, [0, 0, -0.13], [0.04, 0.05, 0.008], [Math.PI / 2, 0, Math.PI / 2]);   // the tail
  for (const s of [-1, 1]) add(g, BALL, M('#101010', { roughness: 0.2 }), [s * 0.015, 0.008, 0.08], 0.006);
  if (f.whiskers) for (const s of [-1, 1]) for (const k of [0, 1]) add(g, CYL, M('#3a3428'), [s * (0.016 + k * 0.006), -0.006 - k * 0.01, 0.12], [0.0025, 0.07, 0.0025], [Math.PI / 2 - 0.5 - k * 0.5, 0, s * (0.6 + k * 0.3)]);
}, 'fish');
// The octopus: the soft head on top and eight curved arms around it, which taper
const octopus = c => viewOf(g => {
  const m = M(c, { roughness: 0.45 });
  add(g, MANTLE, m, [0, 0.035, -0.01], [0.042, 0.05, 0.045]);
  for (const s of [-1, 1]) add(g, BALL, M('#101010', { roughness: 0.2 }), [s * 0.024, 0.03, 0.03], 0.006);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    for (let k = 0; k < 3; k++) {
      const r = 0.03 + k * 0.026, y = -0.012 - k * 0.006 + (k === 2 ? 0.01 : 0);
      add(g, BALL, m, [Math.cos(a) * r, y, Math.sin(a) * r], [0.013 * (1 - k * 0.28), 0.009 * (1 - k * 0.25), 0.017], [0, -a + Math.PI / 2, 0]);
    }
  }
}, 'food');
// ---------- Thirst (docs/planes/gta/PLAN-D-barras-buceo.md §3.4) ----------
const lathe = (pts, seg = 22) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
const STITCH = new THREE.TorusGeometry(1, 0.06, 5, 40);
// The canteen: a flat leather flask (a lathe pressed to half its depth), its stitched seam round the edge, a metal neck
// with a cork, and the cord tied round the neck. Seen from the side, as the drinks
const FLASK_BODY = lathe([[0, -0.085], [0.042, -0.082], [0.068, -0.058], [0.08, -0.015], [0.077, 0.03], [0.058, 0.064], [0.03, 0.082], [0.016, 0.09], [0.015, 0.1]]);
const canteen = viewOf(g => {
  add(g, FLASK_BODY, M('#6e4426', { roughness: 0.85 }), [0, 0, 0], [1, 1, 0.5]);
  add(g, STITCH, M('#c8b08a', { roughness: 1 }), [0, -0.003, 0], [0.079, 0.08, 0.06]);   // (the seam: pale thread on the edge)
  add(g, CYL, M('#4a4440', { metalness: 0.5, roughness: 0.4 }), [0, 0.103, 0], [0.019, 0.012, 0.019]);
  add(g, CYL, M('#b08a5a', { roughness: 0.95 }), [0, 0.12, 0], [0.014, 0.024, 0.014]);
  add(g, TORUS, M('#8a5a34'), [0, 0.092, 0], [0.019, 0.019, 0.03], [Math.PI / 2, 0, 0]);   // (the cord)
  for (const s of [-1, 1]) add(g, CYL, M('#4e2e18', { roughness: 0.9 }), [s * 0.066, 0.05, 0], [0.007, 0.03, 0.012], [0, 0, s * 0.7]);   // (the strap's loops)
}, 'drink');
// The stoneware jug: a pale salt-glazed belly, its shoulder and neck dipped in brown glaze, a handle on the side and a cork
const JUG_BODY = lathe([[0, -0.13], [0.058, -0.128], [0.084, -0.1], [0.096, -0.045], [0.093, 0.005], [0.08, 0.045]]);
const JUG_TOP = lathe([[0.0812, 0.04], [0.068, 0.072], [0.046, 0.098], [0.036, 0.118], [0.036, 0.132], [0.043, 0.14], [0.036, 0.142], [0, 0.142]]);
const JUG_HANDLE = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.088, -0.03], [0.124, 0.0], [0.13, 0.05], [0.104, 0.086], [0.06, 0.088]].map(([x, y]) => new THREE.Vector3(x, y, 0))), 14, 0.0095, 6);   // (from the belly up to the shoulder)
const waterJug = viewOf(g => {
  add(g, JUG_BODY, M('#c9b898', { roughness: 0.55 }));
  add(g, JUG_TOP, M('#6a4428', { roughness: 0.35 }));
  add(g, JUG_HANDLE, M('#6a4428', { roughness: 0.35 }));
  add(g, CYL, M('#b08a5a', { roughness: 0.95 }), [0, 0.152, 0], [0.03, 0.03, 0.03]);
}, 'drink');

const pile = (c, n, r, spread) => g => { for (let i = 0; i < n; i++) { const a = i * 2.4, d = spread * Math.sqrt(i / n); add(g, BALL, M(c, { roughness: 0.4 }), [Math.cos(a) * d, (i % 3) * r * 0.6, Math.sin(a) * d], r); } };

const BUILD = {
  canteen, water_jug: waterJug,
  apple_juice: glass('#b8702a'),   // (the cider's glass, amber and cloudy)
  manzana: fruit(APPLE, '#b8382a', 0.045, { leaf: '#4a7a32' }),
  pear: g => {
    add(g, PEAR, M('#b0a648', { roughness: 0.5 }), [0, 0, 0], 0.042);
    add(g, CYL, M('#5a3a20'), [0, 0.073, 0], [0.005, 0.024, 0.005], [0.15, 0, 0.12]);
    add(g, BALL, M('#4a7a32', { side: THREE.DoubleSide }), [0.02, 0.074, 0], [0.018, 0.003, 0.009], [0, 0.5, 0.4]);
  },
  cherry: g => {
    for (const [x, c] of [[-0.024, '#8c1420'], [0.026, '#a01a26']]) {
      add(g, CHERRY, M(c, { roughness: 0.25 }), [x, -0.02, x * 0.3], 0.024);
      add(g, CYL, M('#5a7a34'), [x * 0.55, 0.03, x * 0.15], [0.0025, 0.066, 0.0025], [0, 0, x * 11]);
    }
    add(g, BALL, M('#4a7a32', { side: THREE.DoubleSide }), [0.016, 0.062, 0], [0.026, 0.003, 0.012], [0, 0.5, 0.4]);
  },
  manzana_asada: fruit(APPLE, '#7a3a22', 0.045, { stem: '#3a2414' }),
  tomate: fruit(APPLE, '#c83a24', 0.045, { stem: null, calyx: '#3f7a2e' }),
  coco: g => add(g, LUMP, M('#5a4228', { roughness: 1 }), [0, 0, 0], 0.075),
  coco_tostado: g => { const h = new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); add(g, h, M('#5a4228', { roughness: 1, side: THREE.DoubleSide }), [0, 0.03, 0], 0.075); add(g, CYL, M('#e8d4b0', { roughness: 0.8 }), [0, 0.028, 0], [0.068, 0.006, 0.068]); },
  calabaza: g => { add(g, RIBBED, M('#d8782a', { roughness: 0.55 }), [0, 0, 0], 0.11); add(g, CYL, M('#5a4a28'), [0, 0.085, 0], [0.012, 0.04, 0.012], [0.2, 0, 0]); },
  nabo: g => { add(g, EGG, M('#ece2e6', { roughness: 0.5 }), [0, 0, 0], [0.04, -0.04, 0.04]); add(g, BALL, M('#9a5a9a'), [0, 0.02, 0], [0.041, 0.022, 0.041]); for (let i = 0; i < 3; i++) add(g, BALL, M('#5a8a3a', { side: THREE.DoubleSide }), [Math.cos(i * 2) * 0.02, 0.09, Math.sin(i * 2) * 0.02], [0.012, 0.06, 0.004], [Math.cos(i * 2) * 0.4, i * 2, Math.sin(i * 2) * 0.4]); },
  zanahoria: g => { add(g, CONE, M('#d8742a', { roughness: 0.6 }), [0, -0.05, 0], [0.025, -0.16, 0.025]); for (let i = 0; i < 3; i++) add(g, BALL, M('#5a8a3a', { side: THREE.DoubleSide }), [0, 0.07, 0], [0.01, 0.06, 0.004], [0.3 * (i - 1), i, 0]); },
  maiz: g => { add(g, blob(v => { v.y *= 3; }), M('#e0c040', { roughness: 0.5 }), [0, 0, 0], 0.03); for (const s of [-1, 1]) add(g, BALL, M('#8aa058', { side: THREE.DoubleSide }), [s * 0.02, -0.02, 0], [0.012, 0.09, 0.03], [0, 0, s * 0.25]); },
  fresa: g => { add(g, blob(v => { if (v.y < 0) { v.x *= 1 + v.y * 0.55; v.z *= 1 + v.y * 0.55; } v.y *= 1.15; }), M('#c8343a', { roughness: 0.4 }), [0, 0, 0], 0.025); for (let i = 0; i < 5; i++) { const a = i * 1.257; add(g, BALL, M('#3f7a2e'), [Math.cos(a) * 0.01, 0.027, Math.sin(a) * 0.01], [0.012, 0.003, 0.005], [0, -a, 0]); } },
  bayas: pile('#3a3a7a', 12, 0.011, 0.035),
  pinones: pile('#d8b888', 14, 0.008, 0.03),
  trufa: g => add(g, LUMP, M('#4a3a2e', { roughness: 1 }), [0, 0, 0], 0.035),
  pulpa: g => { add(g, blob(v => { v.y *= 0.35; v.x *= 1.3; }), M('#7a9a5a', { roughness: 0.5 }), [0, 0, 0], 0.05); add(g, CYL, M('#c8d8a0'), [0, 0.018, 0], [0.05, 0.002, 0.035]); },
  huevo: g => add(g, EGG, M('#e8dcc8', { roughness: 0.5 }), [0, 0, 0], 0.025),
  huevo_pato: g => add(g, EGG, M('#d8e0d0', { roughness: 0.5 }), [0, 0, 0], 0.03),
  huevo_oro: g => add(g, EGG, M('#f0c040', { roughness: 0.3, metalness: 0.5 }), [0, 0, 0], 0.03),
  queso: g => { add(g, CYL, M('#e8c860', { roughness: 0.6 }), [0, 0, 0], [0.08, 0.06, 0.08]); add(g, CYL, M('#c8a040'), [0, 0.031, 0], [0.082, 0.004, 0.082]); },
  queso_cabra: g => add(g, CYL, M('#f0ead8', { roughness: 0.7 }), [0, 0, 0], [0.06, 0.05, 0.06]),
  mantequilla: g => { add(g, new THREE.BoxGeometry(1, 1, 1), M('#f0d870', { roughness: 0.5 }), [0, 0.012, 0], [0.08, 0.035, 0.05]); add(g, new THREE.BoxGeometry(1, 1, 1), M('#e8e0d0', { roughness: 1 }), [0, -0.008, 0], [0.1, 0.004, 0.07]); },
  tortilla: g => { add(g, CYL, M('#e8c050', { roughness: 0.7 }), [0, 0, 0], [0.09, 0.035, 0.09]); add(g, CYL, M('#c89a3a'), [0, 0.018, 0], [0.085, 0.003, 0.085]); },
  pan: loaf('#b8783a'), pan_bellota: loaf('#7a4e2c', true),
  tostada_miel: g => { add(g, new THREE.BoxGeometry(1, 1, 1), M('#c8904a', { roughness: 0.9 }), [0, 0, 0], [0.1, 0.018, 0.09]); add(g, new THREE.BoxGeometry(1, 1, 1), M('#e0a030', { roughness: 0.15 }), [0, 0.011, 0], [0.08, 0.004, 0.07]); },
  tarta_calabaza: pie('#d8782a'),
  // (the wedding's: three tiers of white icing on a plate, piped round the foot of each, strawberries on top; missions/wedding.js)
  wedding_cake: g => {
    add(g, CYL, M('#f0ece0', { roughness: 0.4 }), [0, -0.025, 0], [0.105, 0.006, 0.105]);
    [[0.085, 0.05, -0.0], [0.062, 0.042, 0.046], [0.042, 0.038, 0.086]].forEach(([r, h, y]) => {
      add(g, CYL, M('#f4ecdc', { roughness: 0.45 }), [0, y - 0.02 + h / 2, 0], [r, h, r]);
      add(g, TORUS, M('#fbf5ea', { roughness: 0.45 }), [0, y - 0.017, 0], [r, r, 0.03], [Math.PI / 2, 0, 0]);
    });
    add(g, CYL, M('#ecd2d0', { roughness: 0.6 }), [0, 0.0, 0], [0.086, 0.01, 0.086]);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; add(g, BALL, M('#b8243a', { roughness: 0.45 }), [Math.cos(a) * 0.022, 0.108, Math.sin(a) * 0.022], 0.008); }
  },
  estofado: bowl('#8a7a3a', ['#6a8a4a', '#c86a3a']), sopa_verduras: bowl('#b89a50', ['#d8742a', '#5a8a3a', '#e0c040']),
  palomitas: g => { add(g, CONE, M('#e8e0d0', { roughness: 1 }), [0, -0.03, 0], [0.045, -0.11, 0.045]); for (let i = 0; i < 9; i++) { const a = i * 2.3; add(g, LUMP, M('#f4ecd0', { roughness: 1 }), [Math.cos(a) * 0.025, 0.03 + (i % 3) * 0.01, Math.sin(a) * 0.025], 0.014); } },
  mermelada: jar('#5a2a4a'), mermelada_fresa: jar('#a8242a'), miel: jar('#d89a28', '#e8dcc0'),
  leche: bottle('#f4f0e8', false), leche_cabra: bottle('#f4f0e8', false), nata: bowl('#f4efe4', ['#f4efe4']),
  chamomile_tea: glass('#d8c070'), mint_tea: glass('#9ab060'), willow_tea: glass('#a8743c'),   // (the infusions: remedios)
  sidra: glass('#d8b048'), cerveza: mug('#c88a2a', '#f4eee0'), hidromiel: mug('#d8a030'),
  carne_ave: raw('#e8a898'), carne_conejo: raw('#d88a80'), carne_vaca: raw('#a8303a'), carne_cordero: raw('#b8484a'), carne_cabra: raw('#a83a3a'), carne_cerdo: raw('#e0909a'), carne_venado: raw('#8a2a30'), carne_jabali: raw('#9a3a38'), seal_meat: raw('#5a1a22'), seal_blubber: raw('#ece0c4'),
  pollo_asado: g => { add(g, EGG, M('#b8783a', { roughness: 0.7 }), [0, 0.02, 0], [0.035, 0.05, 0.035]); add(g, CYL, M('#efe6d2'), [0, -0.05, 0], [0.008, 0.05, 0.008]); add(g, BALL, M('#efe6d2'), [0, -0.078, 0], 0.013); },
  conejo_asado: roast('#a06a34'), cordero_asado: roast('#8a5a2a'), cabra_asada: roast('#7a4e2a'), venado_asado: roast('#6a3e22'), jabali_asado: roast('#6a4228'), seal_roast: roast('#4e2e1c'),
  filete: g => { add(g, SLAB, M('#6a3a22', { roughness: 0.8 }), [0, 0, 0], 0.065); for (let i = -1; i <= 1; i++) add(g, CYL, M('#2a1a10'), [i * 0.025, 0.021, 0], [0.004, 0.002, 0.05], [0, 0.6, 0]); },
  chuleta: roast('#9a6034'),
  pescado_asado: fishModel('#a8703a', true),
};
// (the fish and the angler's things of Plan R1-2: fish3d.js. The crayfish and the squid, seen more from above)
for (const [id, f] of Object.entries(FISH_MODELS)) BUILD[id] = viewOf(f, id === 'crayfish' ? 'flat' : 'fish');
for (const [id, f] of Object.entries(KEPT_MODELS)) BUILD[id] = viewOf(f, { rotten_fish: 'fish', salt: 'food' }[id] || 'flat');
for (const [id, f] of Object.entries(TACKLE_MODELS)) BUILD[id] = viewOf(f, { worm: 'flat', cut_bait: 'food' }[id] || 'fish');
BUILD.fish_trap = viewOf(g => creelModel(g), 'fish');   // (the fish trap: traps3d.js)
for (const [id, f] of Object.entries(FISH)) BUILD[id] ||= f.crab ? viewOf(g => { add(g, blob(v => { v.y *= 0.45; v.x *= 1.3; }), M(f.color, { roughness: 0.5 }), [0, 0, 0], 0.05); for (const s of [-1, 1]) add(g, BALL, M(f.color), [s * 0.075, 0, 0.03], [0.022, 0.016, 0.03]); }, 'flat')
  : f.octo ? octopus(f.color) : f.round ? g => add(g, LUMP, M(f.color, { roughness: 0.5 }), [0, 0, 0], 0.05) : fishModel(f.color, false, f);
// ---------- the winter crops (phase R2-D): what they give, their dishes and what is sown of them ----------
const TUBER = blob(v => { const k = 1 + 0.07 * Math.sin(v.x * 4 + 1) * Math.sin(v.y * 3) + 0.05 * Math.sin(v.z * 5); v.multiplyScalar(k); v.x *= 1.35; v.y *= 0.92; });
const EYES = [[0.9, 0.5, 0.45], [-0.2, 0.75, 0.62], [-1.0, 0.35, 0.5], [0.35, 0.2, 0.95], [-0.5, -0.2, 0.92], [0.5, 0.7, -0.5]];
function tuber(g, at, s, c, eyes = true, rot = [0, 0, 0]) {
  const o = new THREE.Group(); o.position.set(...at); o.rotation.set(...rot); g.add(o);
  add(o, TUBER, M(c, { roughness: 0.9 }), [0, 0, 0], s);
  if (eyes) for (const [x, y, z] of EYES) { const d = new THREE.Vector3(x / 1.35, y / 0.92, z).normalize(); add(o, BALL, M('#7a5a34', { roughness: 1 }), [d.x * s * 1.37, d.y * s * 0.94, d.z * s * 1.01], [s * 0.14, s * 0.045, s * 0.08]); }
  return o;
}
// (a clove: a drop with one flat side; the bulb: eight of them under its paper, drawn up into a dry neck)
const CLOVE = blob(v => { const t = (v.y + 1) / 2; v.x *= 0.62 * (1 - 0.55 * t * t); v.z *= 0.75 * (1 - 0.5 * t * t) * (v.z < 0 ? 0.5 : 1); v.z += 0.28 * t * t; v.y *= 1.15; });
const GARLIC = blob(v => { const a = Math.atan2(v.z, v.x), up = Math.max(0, v.y), k = (1 + 0.055 * Math.cos(a * 8) * (1 - v.y * v.y)) * (1 - 0.72 * up ** 2.2); v.x *= k; v.z *= k; v.y = v.y > 0 ? v.y * 1.05 : v.y * 0.6; }, 32);
// (a pod, its beans showing through, a little curved; towards +x)
const PODG = blob(v => { const x = v.x, k = 1 + 0.16 * Math.cos(x * 13); v.y *= 0.2 * k; v.z *= 0.15 * k; v.x *= 1; v.y += 0.12 * x * x; }, 30);
const HALF = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), WEDGED = new THREE.CylinderGeometry(1, 1, 1, 28, 1, false, 0.25, Math.PI * 2 - 0.85), FACE = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
// (a leaf of the cabbage round its head, towards +z: u across, t from its foot up over the top, its edge standing off; its veins, over it)
const onHead = (u, t, k = 0) => { const el = -1.05 + t * 2.45, half = 0.35 + 0.75 * Math.sin(Math.PI * (0.15 + 0.75 * t)), az = u * half, r = 1 + 0.075 * Math.abs(u) ** 3 + 0.09 * t ** 5 + 0.012 * Math.sin(t * 9 + u * 7) * Math.abs(u) + k; return [Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, Math.cos(az) * Math.cos(el) * r]; };
function grid(nu, nt, f) {
  const p = [], idx = [];
  for (let j = 0; j <= nt; j++) for (let i = 0; i <= nu; i++) p.push(...f(i / nu, j / nt));
  for (let j = 0; j < nt; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1; idx.push(a, b, c + 1, a, c + 1, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const SHELL = grid(10, 10, (a, b) => onHead(a * 2 - 1, b));
const vein = (u0, t0, u1, t1, w) => grid(1, 5, (a, b) => onHead(u0 + (u1 - u0) * b + (a - 0.5) * w * (1 - 0.75 * b), t0 + (t1 - t0) * b - (a - 0.5) * (u1 ? Math.sign(u1) * w * 0.6 : 0), 0.022));
const VEINS = [vein(0, 0, 0, 0.95, 0.09), ...[[0.14, 0.46], [0.36, 0.7]].flatMap(([a, b]) => [-1, 1].map(s => vein(0, a, s * 0.7, b, 0.034)))];
const bean = (g, at, s, c, r = [0, 0, 0]) => add(g, BALL, M(c, { roughness: 0.6 }), at, [s, s * 0.45, s * 0.72], r);
Object.assign(BUILD, {
  potato: g => { tuber(g, [0, 0, 0], 0.042, '#c4a060'); },
  cabbage: g => {
    add(g, BALL, M('#a6c07c', { roughness: 0.6 }), [0, 0, 0], [0.088, 0.082, 0.088]);
    for (let i = 0; i < 5; i++) {
      const o = new THREE.Group(), s = 0.089 + i * 0.0022; o.rotation.set(-0.1, i * 2.513, 0, 'YXZ'); g.add(o);
      add(o, SHELL, M(['#86a866', '#98b674', '#7d9f62'][i % 3], { roughness: 0.65, side: THREE.DoubleSide }), [0, 0, 0], s);
      for (const v of VEINS) add(o, v, M('#cdd8a8', { roughness: 0.6, side: THREE.DoubleSide }), [0, 0, 0], s);
    }
    add(g, CYL, M('#c8cfa0'), [0, -0.085, 0], [0.018, 0.02, 0.018]);
  },
  garlic: g => {
    add(g, GARLIC, M('#ebe4d8', { roughness: 0.6 }), [0, 0, 0], 0.036);
    for (let i = 0; i < 8; i++) { const a = (i + 0.5) * Math.PI / 4; add(g, BALL, M('#b79ab0', { roughness: 0.6 }), [Math.cos(a) * 0.0332, 0.002, Math.sin(a) * 0.0332], [0.0013, 0.011, 0.0013]); }
    add(g, CONE, M('#ddd2b8', { roughness: 0.9 }), [0.003, 0.05, 0], [0.011, 0.05, 0.011], [0, 0, -0.15]);
    for (let i = 0; i < 6; i++) add(g, CYL, M('#b8a888'), [Math.cos(i) * 0.006, -0.026, Math.sin(i) * 0.006], [0.0012, 0.014, 0.0012], [Math.sin(i) * 0.7, 0, -Math.cos(i) * 0.7]);
  },
  broad_bean: g => {
    add(g, PODG, M('#7c9c44', { roughness: 0.65 }), [0, 0.012, -0.022], 0.1, [0, 0.15, 0.1]);
    add(g, CONE, M('#8aa45a'), [0.107, 0.032, -0.038], [0.006, 0.03, 0.006], [0, 0, -1.2]);
    add(g, HALF, M('#93b05a', { roughness: 0.6, side: THREE.DoubleSide }), [0, 0.002, 0.03], [0.095, 0.016, 0.02], [0, -0.1, 0]);
    for (let i = -1.5; i <= 1.5; i++) bean(g, [i * 0.038, 0.004, 0.03 + i * 0.004], 0.017, '#b6cc82', [0, 0.2, 0]);
  },
  baked_potato: viewOf(g => {
    tuber(g, [0, 0, 0], 0.046, '#8a5c30', false);
    for (const r of [0.2, 1.77]) add(g, BALL, M('#f0e2b4', { roughness: 0.8 }), [0, 0.032, 0], [r < 1 ? 0.045 : 0.03, 0.013, 0.009], [0, r, 0]);
    add(g, new THREE.BoxGeometry(1, 1, 1), M('#f4d860', { roughness: 0.3 }), [0.002, 0.047, 0], [0.018, 0.01, 0.016], [0, 0.5, 0.08]);
    for (let i = 0; i < 5; i++) add(g, BALL, M('#4f8a3a'), [Math.cos(i * 2.4) * 0.016, 0.043, Math.sin(i * 2.4) * 0.014], 0.0028);
  }, 'flat'),
  potato_omelette: viewOf(g => {
    add(g, WEDGED, M('#e2b84c', { roughness: 0.7 }), [0, 0, 0], [0.092, 0.05, 0.092]);
    for (const y of [-0.0255, 0.0255]) add(g, WEDGED, M('#b8822e', { roughness: 0.8 }), [0, y, 0], [0.09, 0.004, 0.09]);
    for (const a of [0.25, Math.PI * 2 - 0.6]) { const q = a - Math.PI / 2; add(g, FACE, M('#f2dc8c', { roughness: 0.7, side: THREE.DoubleSide }), [0, 0, 0], [0.0915, 0.047, 1], [0, q, 0]); for (let k = 0; k < 4; k++) add(g, BALL, M('#f6ecc0', { roughness: 0.8, side: THREE.DoubleSide }), [Math.cos(q) * (0.02 + k * 0.018), (k % 2 ? 0.009 : -0.009), -Math.sin(q) * (0.02 + k * 0.018)], [0.009, 0.006, 0.002], [0, q, 0]); }
    for (let i = 1; i < 9; i++) { const a = 0.55 + i * 0.6, d = 0.03 + 0.035 * ((i * 0.618) % 1); add(g, CYL, M('#946022', { roughness: 0.9 }), [Math.sin(a) * d, 0.0278, Math.cos(a) * d], [0.011, 0.001, 0.008], [0, i, 0]); }
  }, 'flat'),
  garlic_soup: viewOf(g => { bowl('#a2522c', ['#d8b070', '#ece2cc'])(g); for (let i = 0; i < 3; i++) add(g, SLAB, M('#c89858', { roughness: 0.95 }), [Math.cos(i * 2.1 + 0.4) * 0.03, 0.018, Math.sin(i * 2.1 + 0.4) * 0.028], 0.016, [0.1, i, 0]); add(g, BALL, M('#f6f2e6', { roughness: 0.4 }), [0.004, 0.015, 0.004], [0.022, 0.005, 0.02]); add(g, BALL, M('#eeb030', { roughness: 0.3 }), [0.004, 0.02, 0.004], [0.01, 0.006, 0.01]); }, 'flat'),
  bean_stew: viewOf(g => { bowl('#8e7238', ['#d8b870', '#c06a3a'])(g); for (let i = 0; i < 6; i++) bean(g, [Math.cos(i * 2.4) * 0.042 * Math.sqrt((i + 1) / 6), 0.018, Math.sin(i * 2.4) * 0.042 * Math.sqrt((i + 1) / 6)], 0.011, i % 2 ? '#9aa85a' : '#b4a866', [0, i, 0]); for (let i = 0; i < 3; i++) add(g, SLAB, M('#8fae62', { roughness: 0.6 }), [Math.cos(i * 2.1) * 0.026, 0.018, Math.sin(i * 2.1) * 0.026], 0.012, [0.15, i * 2, 0.1]); }, 'flat'),
  seed_potato: g => { tuber(g, [-0.018, 0, 0.008], 0.026, '#b8945a', true, [0, 0.3, 0]); tuber(g, [0.032, -0.004, -0.014], 0.022, '#c4a060', true, [0.4, -0.5, 0]); for (const [x, y, z, r] of [[-0.03, 0.026, 0.01, 0.3], [-0.01, 0.028, 0.016, -0.25], [0.03, 0.02, -0.012, -0.1], [0.045, 0.016, -0.016, -0.6]]) add(g, CONE, M('#e0c8d0', { roughness: 0.6 }), [x, y + 0.006, z], [0.005, 0.022, 0.005], [0, 0, r]); },
  seed_garlic: g => { for (let i = 0; i < 4; i++) { const o = add(g, CLOVE, M(i % 2 ? '#e2d0d2' : '#eee6da', { roughness: 0.5 }), [Math.cos(i * 1.7) * 0.026, (i === 3 ? 0.016 : 0), Math.sin(i * 1.7) * 0.022], 0.019); o.rotation.set(0.9 + i * 0.2, i * 1.9, 0.5); } },
  seed_broad_bean: g => { for (let i = 0; i < 6; i++) { const a = i * 2.4, d = 0.034 * Math.sqrt(i / 6); bean(g, [Math.cos(a) * d, (i % 3) * 0.008, Math.sin(a) * d], 0.017, i % 2 ? '#a0784a' : '#b08a58', [0.2 * i, a, 0.15]); add(g, BALL, M('#2a1c14'), [Math.cos(a) * d + Math.cos(a) * 0.0155, (i % 3) * 0.008, Math.sin(a) * d - Math.sin(a) * 0.0155 * 0.7], [0.002, 0.003, 0.004]); } },
});
// The potions (their colour, from the entry)
for (const [id, def] of Object.entries(ITEMS)) if (def.potion) BUILD[id] ||= potion(def.potion);
// Flat things look better more from above: the cheeses, the butter, the omelette, the toast and the steak
for (const id of ['queso', 'queso_cabra', 'mantequilla', 'tortilla', 'tostada_miel', 'filete', 'pulpa', 'coco_tostado']) viewOf(BUILD[id], 'flat');

const CACHE = new Map();
// The model of a food or drink (or null if it has none): a new group each time (it shares geometries and materials)
export function foodModel(id) {
  const f = BUILD[id];
  if (!f || !ITEMS[id]) return null;
  if (!CACHE.has(id)) { const g = new THREE.Group(); f(g); CACHE.set(id, g); }
  return CACHE.get(id).clone();
}
export const hasFood = id => !!BUILD[id] && !!ITEMS[id];
// Where its icon is viewed from: 'food' (three-quarter view), 'flat' (more from above: plates, bowls, meats), 'drink'
// (more from the side: jugs, glasses, bottles, jars, flasks) or 'fish' (the fish lying diagonally, from the side)
export const foodView = id => BUILD[id]?.view || 'food';

// ---------- What is found on the sea bed (for three/seabed3d.js: one small geometry each, to instance) ----------
// Real size in metres, the origin at the middle of where it rests on the bed, +y up. color: its colour (already muted
// like the world's: apagado), for a plain material or an instance colour. The seashell is a scallop (a ribbed fan, its
// hinge towards −z), the oyster a rough flat lump with a ruffled lip, the mussel a dark blue-black teardrop on its side
const FIND_GEO = {
  seashell: () => {
    const geo = blob(v => {
      const a = Math.atan2(v.x, v.z + 1.05), rib = 1 + 0.16 * Math.cos(a * 18) ** 2;
      v.x *= 1 - 0.5 * Math.max(0, -v.z);                         // (narrow towards the hinge)
      v.y = v.y > 0 ? v.y * 0.3 * rib : v.y * 0.05;              // (a low dome with ribs, flat underneath)
    }, 28);
    return geo.translate(0, 0.05, 0).scale(0.065, 0.065, 0.065);   // (its flat underside on the bed)
  },
  oyster: () => {
    const geo = blob(v => {
      const a = Math.atan2(v.z, v.x), k = 1 + 0.1 * Math.sin(a * 7) + 0.06 * Math.sin(a * 13 + 1);
      v.x *= 1.2 * k; v.z *= 0.95 * k; v.y = v.y > 0 ? v.y * (0.34 + 0.06 * Math.sin(v.x * 9)) : v.y * 0.12;
    }, 22);
    return geo.translate(0, 0.12, 0).scale(0.06, 0.06, 0.06);
  },
  mussel: () => {
    const geo = blob(v => {
      v.z *= 1.9; v.x *= 0.82 * (1 - 0.32 * Math.max(0, -v.z / 1.9)); v.y = v.y > 0 ? v.y * 0.52 : v.y * 0.4;
    }, 18);
    return geo.translate(0, 0.4, 0).scale(0.035, 0.035, 0.035).rotateY(0.6);
  },
};
const FIND_COLOR = { seashell: '#e8cdb8', oyster: '#8a8174', mussel: '#252c3a' };
const FINDS = new Map();
// → { geometry, color } for 'seashell' | 'oyster' | 'mussel' (made once and kept: never dispose it), or null
export function seabedFind(kind) {
  if (!FIND_GEO[kind]) return null;
  if (!FINDS.has(kind)) { const geometry = FIND_GEO[kind](); geometry.computeVertexNormals(); geometry.computeBoundingSphere(); FINDS.set(kind, { geometry, color: apagado(FIND_COLOR[kind]) }); }
  return FINDS.get(kind);
}
