// The fuel pump (fuelpump.js; the village's one by the road, world/village.js PUMP, and the ones players build): an old
// roadside pump of enamelled sheet metal on a concrete island. Front (+z): the price panel, one row per fuel with its price a
// litre (prices.js FUEL_LITRE, drawn once in a canvas: PUMP_MATS pumpSign); on top, its milk-glass globe with a red band; on
// its right side (+x), the nozzle in its holster and the black hose looping down from the body to it. Sizes in metres, the
// ground at y = 0. Everything goes into the meshes of what is built like any other model (models.js getModel caches it):
// its paint, its cream enamel, the rubber of the hose and the panel are four materials of its own; the stone and the iron
// are the shared ones.
import * as THREE from 'three';
import { mat } from './geo.js';
import { apagado } from '../arte.js';
import { t, fmt, onLangChange } from '../i18n.js';
import { FUEL_LITRE } from '../prices.js';
import { CANOPY } from '../world/fit.js';

const B = { w: 0.22, d: 0.16, y0: 0.3, y1: 1.42 };   // (the body: half width, half depth, its foot and its shoulders)
const SIGN = { w: 0.185, y0: 0.94, y1: 1.36, W: 384, H: 448 };
const GEO = new Map();
const made = (k, make) => { if (!GEO.has(k)) GEO.set(k, make()); return GEO.get(k); };

// ---------- the panel ----------
// Cream enamel with a red head, and a row for each fuel: its name and its price a litre, big. Drawn again once the interface's
// font is there (as the signposts' writing, roads3d.js) and when the language changes
let SIGN_TEX = null;
function drawSign(c) {
  const g = c.getContext('2d'), { W, H } = SIGN, F = (s, w = 600) => `${w} ${s}px Oswald, Barlow, "Helvetica Neue", sans-serif`;
  g.fillStyle = '#ece2c8'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#a3382e'; g.fillRect(0, 0, W, 92);
  g.strokeStyle = '#3a2a22'; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f6eedc'; g.font = F(50); g.fillText(t('pump.sign.title').toUpperCase(), W / 2, 50, W - 30);
  const price = c => fmt.num(c / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  ['diesel', 'petrol'].forEach((f, i) => {
    const y = 120 + i * 160;
    g.fillStyle = '#3a2a22'; g.font = F(40, 500); g.fillText(t(`pump.fuel.${f}`).toUpperCase(), W / 2, y + 22, W - 40);
    g.fillStyle = '#1e1a18'; g.fillRect(40, y + 50, W - 80, 92);
    g.fillStyle = '#f2b640'; g.font = F(78); g.fillText(price(FUEL_LITRE[f]), W / 2 - 26, y + 98, W - 150);
    g.fillStyle = '#d8cdb4'; g.font = F(34, 500); g.fillText(t('pump.sign.litre'), W - 82, y + 104);
  });
}
function signTex() {
  if (SIGN_TEX) return SIGN_TEX;
  const c = document.createElement('canvas'); c.width = SIGN.W; c.height = SIGN.H;
  drawSign(c);
  const tex = SIGN_TEX = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  document.fonts?.load?.('600 40px Oswald').then(() => { drawSign(c); tex.needsUpdate = true; }).catch(() => {});
  onLangChange(() => { drawSign(c); tex.needsUpdate = true; });   // (its words in the language now)
  return tex;
}
// (made the first time a pump is drawn: models.js modelMat)
export const PUMP_MATS = {
  pumpPaint: () => mat({ color: apagado('#b8392e'), metalness: 0.2, roughness: 0.38 }),
  pumpCream: () => mat({ color: apagado('#ece4d0'), metalness: 0.1, roughness: 0.3 }),
  pumpHose: () => mat({ color: '#161514', roughness: 0.6 }),
  pumpSign: () => mat({ map: signTex(), roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
};

// ---------- the pump ----------
export function fuelPump(m) {
  // the island and the pump's dark foot
  m.box('stone', -0.45, 0, -0.45, 0.45, 0.14, 0.45);
  m.box('iron', -B.w - 0.02, 0.14, -B.d - 0.02, B.w + 0.02, B.y0, B.d + 0.02);
  // the body, its round shoulders, and the cream bands
  m.box('pumpPaint', -B.w, B.y0, -B.d, B.w, B.y1, B.d);
  m.geo('pumpPaint', made('top', () => new THREE.CylinderGeometry(B.d, B.d, 2 * B.w, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2)), 0, B.y1, 0);
  for (const y of [0.52, 0.86]) m.box('pumpCream', -B.w - 0.005, y, -B.d - 0.005, B.w + 0.005, y + 0.035, B.d + 0.005);
  // the panel in its cream frame (front), and a plain plate behind
  m.box('pumpCream', -SIGN.w - 0.015, SIGN.y0 - 0.015, B.d - 0.004, SIGN.w + 0.015, SIGN.y1 + 0.015, B.d + 0.01);
  m.B('pumpSign').quad([-SIGN.w, SIGN.y0, B.d + 0.011], [SIGN.w, SIGN.y0, B.d + 0.011], [SIGN.w, SIGN.y1, B.d + 0.011], [-SIGN.w, SIGN.y1, B.d + 0.011], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  m.box('pumpCream', -0.15, 1.0, -B.d - 0.01, 0.15, 1.3, -B.d + 0.004);
  // the little door below, with its lock
  m.box('iron', -0.13, 0.6, B.d, 0.13, 0.605, B.d + 0.006).box('iron', -0.13, 0.8, B.d, 0.13, 0.805, B.d + 0.006);
  m.box('iron', -0.13, 0.6, B.d, -0.125, 0.805, B.d + 0.006).box('iron', 0.125, 0.6, B.d, 0.13, 0.805, B.d + 0.006);
  m.cyl('brass', 0.1, 0.7, B.d, 0.012, 0.012, 0.012, 8, [Math.PI / 2, 0, 0]);
  // the globe: a cream neck, the milk glass, its red band
  m.cyl('pumpCream', 0, B.y1 + B.d - 0.02, 0, 0.07, 0.055, 0.07, 14);
  m.ball('pumpCream', 0, B.y1 + B.d + 0.17, 0, 0.15, 0.13, 0.15, 16);
  m.cyl('pumpPaint', 0, B.y1 + B.d + 0.15, 0, 0.152, 0.152, 0.045, 18);
  // the holster on the right side, the nozzle in it (its handle down, the spout up into it) and the hose looping to it
  const hx = B.w + 0.01;
  m.box('iron', hx, 0.98, -0.05, hx + 0.05, 1.16, 0.05);
  m.box('iron', hx + 0.05, 0.9, -0.03, hx + 0.075, 1.06, 0.03);   // (the handle)
  m.cyl('brass', hx + 0.04, 1.06, 0, 0.012, 0.01, 0.16, 8);       // (the spout, into the holster)
  const hose = made('hose', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[B.w, 0.62, 0.06], [B.w + 0.1, 0.42, 0.1], [B.w + 0.2, 0.2, 0.08], [B.w + 0.2, 0.34, -0.02], [hx + 0.07, 0.72, -0.02], [hx + 0.065, 0.9, 0]].map(p => new THREE.Vector3(...p))), 40, 0.018, 8));
  m.B('pumpHose').addGeometry(hose, new THREE.Matrix4());
  m.solids.push([-0.45, 0, -0.45, 0.45, B.y1 + B.d + 0.3, 0.45]);
}

// ---------- the petrol station: the pump under its canopy ----------
// (fuelpump.js STATION_ID; the village's one when ?gasolinera is on, world/village.js PUMP, and the ones players build) The same
// pump on its island, and behind it one steel column carrying a flat canopy that reaches out over the bay in front (+z), where a
// vehicle stops with its filler cap by the hose: two steel beams under a deck of sheet metal, its edge a deep fascia painted as
// the pump, with a cream band. The roof goes into the drawing only (B(...).box, not m.box): it flies over the tiles round it and
// over the vehicles, so what is bumped into, and what keeps other things off, is the island and the column (m.solids)
const CAN = { ...CANOPY, y: 4.1, deck: 0.08, fascia: 0.42, col: 0.11, cz: -0.34 };
export function fuelStation(m) {
  fuelPump(m);
  const { x, z0, z1, y, deck, fascia, col, cz } = CAN, s = { s: 0.5 };
  // the column, its foot plate, and the two beams it carries (a short knee bracing each)
  m.box('iron', -col - 0.03, 0.14, cz - col - 0.03, col + 0.03, 0.18, Math.min(cz + col + 0.03, -B.d - 0.03));
  m.box('iron', -col, 0.18, cz - col, col, y, cz + col);
  for (const bx of [-0.9, 0.9]) m.B('iron').box(bx - 0.06, y - 0.22, z0 + 0.1, bx + 0.06, y, z1 - 0.1, s);
  m.B('iron').box(-x + 0.2, y - 0.22, cz - 0.06, x - 0.2, y, cz + 0.06, s);
  for (const k of [-1, 1]) m.B('iron').box(-0.04, y - 1.0, cz + k * col, 0.04, y, cz + k * (col + 0.55), s);
  // the deck (its underside cream enamel), and the fascia round its edge (the pump's paint) with a cream band
  const P = m.B('pumpPaint'), C = m.B('pumpCream');
  C.box(-x, y, z0, x, y + deck, z1, s);
  const f0 = y - 0.06, f1 = y + fascia - 0.06, t = 0.05, b0 = f0 + 0.1, b1 = b0 + 0.07, o = t + 0.004;
  for (const [B0, y0, y1, w] of [[P, f0, f1, t], [C, b0, b1, o]]) {
    B0.box(-x - w, y0, z1, x + w, y1, z1 + w, s); B0.box(-x - w, y0, z0 - w, x + w, y1, z0, s);
    B0.box(-x - w, y0, z0, -x, y1, z1, s); B0.box(x, y0, z0, x + w, y1, z1, s);
  }
  // (the roof over the deck, a shade darker: the paint's)
  P.box(-x, f1 - 0.02, z0, x, f1, z1, s);
  // its lamp: two long tubes in a tray under the deck, between the beams, over the bay. Lit at night with the street lamps (the
  // shared 'lamp' material, world3d.js), one source among those that share the engine's six lights, and its puddle (glow.js)
  const L0 = 0.35, L1 = 3.45;
  C.box(-0.2, y - 0.05, L0 - 0.06, 0.2, y, L1 + 0.06, s);
  for (const k of [-1, 1]) m.B('lamp').box(k * 0.1 - 0.035, y - 0.11, L0, k * 0.1 + 0.035, y - 0.05, L1, s);
  m.light(0, y - 0.3, (L0 + L1) / 2, { color: '#ffd9a0', intensity: 5, range: 10, pool: 3 });
}
