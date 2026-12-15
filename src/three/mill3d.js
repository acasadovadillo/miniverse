// What the village got with its mill (world/village.js SITES.mill and SITES.coach_stop), and anyone can build: the windmill (B ›
// Stations), the coach stop's shelter (B › Outside) and the bread oven, in brick. Sizes in metres, the ground at y = 0. All of it
// goes into the meshes of what is built, like any other model (models.js getModel caches it), but the windmill's sails, two
// small meshes that turn (userData.spin: world3d.js spins them, as the waterwheel)
import * as THREE from 'three';
import { Builder, mat } from './geo.js';
import { bricks } from './textures.js';
import { t, onLangChange } from '../i18n.js';
import { signHours, BENCH } from '../coachstop.js';

const S = { s: 1 };
// A unit shape with its texture in metres (u, v: how long it goes round, how high), made once
const GEO = new Map();
const sized = (k, make, u, v) => {
  let g = GEO.get(k);
  if (!g) { GEO.set(k, g = make()); const q = g.attributes.uv; for (let i = 0; i < q.count; i++) q.setXY(i, q.getX(i) * u, q.getY(i) * v); }
  return g;
};

// ---------- the board of the coach stop ----------
const SIGN = { w: 0.3, y0: 1.05, y1: 1.75, W: 256, H: 300 };
let SIGN_TEX = null;
function drawSign(c) {
  const g = c.getContext('2d'), { W, H } = SIGN, F = (s, w = 600) => `${w} ${s}px Oswald, Barlow, "Helvetica Neue", sans-serif`;
  g.fillStyle = '#d9cfb4'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#3f4f43'; g.fillRect(0, 0, W, 66);
  g.strokeStyle = '#3a2a22'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#f0e8d2'; g.font = F(34); g.fillText(t('coach.sign.board').toUpperCase(), W / 2, 36, W - 24);
  g.fillStyle = '#33281f';
  const L = signHours(), y = L.length > 1 ? 112 : 180;
  L.forEach((h, i) => { g.font = F(48); g.fillText(h, W / 2, y + i * 66, W - 30); });
}
function signTex() {
  if (SIGN_TEX) return SIGN_TEX;
  const c = document.createElement('canvas'); c.width = SIGN.W; c.height = SIGN.H;
  drawSign(c);
  const tex = SIGN_TEX = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  document.fonts?.load?.('600 40px Oswald').then(() => { drawSign(c); tex.needsUpdate = true; }).catch(() => {});
  onLangChange(() => { drawSign(c); tex.needsUpdate = true; });
  return tex;
}
// (made the first time one is drawn: models.js modelMat)
export const MILL_MATS = {
  brickwork: () => mat({ map: bricks(), roughness: 0.92 }),
  coachSign: () => mat({ map: signTex(), roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
};

// ---------- the windmill ----------
// A limewashed tower on a stone foot, a little narrower towards the top, its shingled cap, and at the front (z+) the axle with its
// four sails: a spar, its lattice and the cloth over it. They clear the ground by more than 2 m (one walks under them). The
// door, on its right side (x+)
const M = { r0: 1.4, r1: 1.14, foot: 0.45, H: 4.1, cap: 1.35, axle: 4.6, at: 1.62, sail: 2.4 };
export function windmill(m, mats) {   // (mats: models.js modelMats, for the sails)
  const { r0, r1, foot, H, cap, axle, at } = M, B = (k, x0, y0, z0, x1, y1, z1) => m.B(k).box(x0, y0, Math.min(z0, z1), x1, y1, Math.max(z0, z1), S);
  m.cyl('stone', 0, 0, 0, r0 + 0.07, r0 + 0.04, foot, 24);
  m.cyl('white', 0, foot, 0, r0, r1, H - foot, 24);
  m.cyl('dark', 0, H, 0, r1 + 0.14, r1 + 0.14, 0.12, 24);                                      // the ring the cap turns on
  m.geo('dark', sized('cap', () => new THREE.ConeGeometry(1, 1, 20), 4, 1.5), 0, H + 0.12 + cap / 2, 0, [0, 0, 0], [r1 + 0.2, cap, r1 + 0.2]);
  // the door, its frame, its step and the loading hatch over it
  B('dark', r0 - 0.2, foot - 0.1, -0.5, r0 + 0.04, 2.15, 0.5); B('light', r0 - 0.2, foot - 0.05, -0.4, r0 + 0.07, 2.05, 0.4);
  B('iron', r0 + 0.07, 1.2, 0.26, r0 + 0.1, 1.3, 0.3); B('stone', r0 - 0.1, 0, -0.5, r0 + 0.35, foot * 0.5, 0.5); B('stone', r0 - 0.1, 0, -0.5, r0 + 0.1, foot, 0.5);
  B('dark', r1, 2.7, -0.3, r1 + 0.11, 3.35, 0.3); B('light', r1, 2.76, -0.24, r1 + 0.14, 3.29, 0.24);
  for (const s of [-1, 1]) { B('dark', -0.22, s > 0 ? 2.55 : 1.5, s * (s > 0 ? 1.1 : 1.18), 0.22, s > 0 ? 3.0 : 1.95, s * (s > 0 ? 1.28 : 1.37)); B('soot', -0.15, s > 0 ? 2.61 : 1.56, s * (s > 0 ? 1.1 : 1.18), 0.15, s > 0 ? 2.94 : 1.89, s * (s > 0 ? 1.3 : 1.39)); }   // (the little windows, front and back)
  B('dark', -0.22, axle - 0.22, 0.3, 0.22, axle + 0.22, 1.0);                                   // the axle's box, out of the cap
  m.cyl('iron', 0, axle, 0.9, 0.07, 0.07, at - 0.9, 10, [Math.PI / 2, 0, 0]);
  // the sails: built turning about x (what world3d.js turns), the wheel facing the front (z+)
  const wood = new Builder(), cloth = new Builder(), box = new THREE.BoxGeometry(1, 1, 1), hub = new THREE.CylinderGeometry(0.17, 0.17, 0.24, 12).rotateZ(Math.PI / 2), m4 = new THREE.Matrix4(), T = new THREE.Matrix4();
  const put = (b, rot, x, y, z, w, h, d) => b.addGeometry(box, m4.copy(rot).multiply(T.makeTranslation(x, y, z)).multiply(new THREE.Matrix4().makeScale(w, h, d)));
  wood.addGeometry(hub, T.identity());
  for (let i = 0; i < 4; i++) {
    const R = new THREE.Matrix4().makeRotationX(i * Math.PI / 2 + 0.35), L = M.sail;
    put(wood, R, 0, L / 2, 0, 0.08, L, 0.09);
    put(wood, R, 0, (L + 0.55) / 2, 0.56, 0.03, L - 0.55, 0.04);
    for (let k = 0; k < 6; k++) put(wood, R, 0, 0.57 + k * (L - 0.6) / 5, 0.28, 0.03, 0.04, 0.56);
    put(cloth, R, 0.022, (L + 0.55) / 2, 0.3, 0.01, L - 0.65, 0.48);
  }
  const wheel = new THREE.Group();
  wheel.add(wood.mesh(mats.dark), cloth.mesh(mats.sheet));
  wheel.position.set(0, axle, at); wheel.rotation.order = 'YXZ'; wheel.rotation.y = -Math.PI / 2; wheel.userData.spin = -0.6;
  m.extra(wheel);
  // (what is bumped into, the tower, scenes.js freeObject; the rest keeps roofs, trees and walls off the sails)
  m.solids = [[-r0, 0, -r0, r0, H, r0], [-r1 - 0.2, H, -r1 - 0.2, r1 + 0.2, H + cap, r1 + 0.2], [-M.sail, axle - M.sail, at - 0.12, M.sail, axle + M.sail, at + 0.12]];
}

// ---------- the coach stop's shelter ----------
// Four posts, boards behind and half way round the sides, a lean-to roof of boards, a bench (coachstop.js BENCH) and, beside it,
// the board with the hours
export function coachShelter(m) {
  const W = 1.3, D = 0.62, P = 0.05, B = (k, ...b) => m.B(k).box(...b, S);
  for (const x of [-W, W]) { m.box('dark', x - P, 0, -D - P, x + P, 2.12, -D + P); m.box('dark', x - P, 0, D - P, x + P, 2.36, D + P); }
  m.box('wood', -W, 0.12, -D - 0.02, W, 2.05, -D + 0.02, 1);
  for (const x of [-W, W]) { m.box('wood', x - 0.02, 0.12, -D, x + 0.02, 1.15, 0.15, 1); m.box('dark', x - 0.035, 1.15, -D, x + 0.035, 1.21, D); }
  B('dark', -W - P, 2.28, D - 0.04, W + P, 2.38, D + 0.04); B('dark', -W - P, 2.05, -D - 0.04, W + P, 2.13, -D + 0.04);
  // the roof, falling to the back, with its battens (walked under: one solid box over the head)
  const z0 = -D - 0.25, z1 = D + 0.35, y0 = 2.1, y1 = 2.46, x = W + 0.2, R = m.B('dark'), len = Math.hypot(z1 - z0, y1 - y0), n = [0, (z1 - z0) / len, -(y1 - y0) / len], e = 0.05;
  R.quadN([-x, y1 + e, z1], [x, y1 + e, z1], [x, y0 + e, z0], [-x, y0 + e, z0], n, [[-x, 0], [x, 0], [x, len], [-x, len]]);
  R.quadN([-x, y0, z0], [x, y0, z0], [x, y1, z1], [-x, y1, z1], n.map(v => -v), [[-x, 0], [x, 0], [x, len], [-x, len]]);
  R.quadN([-x, y1, z1], [x, y1, z1], [x, y1 + e, z1], [-x, y1 + e, z1], [0, 0, 1], [[-x, 0], [x, 0], [x, e], [-x, e]]);
  R.quadN([x, y0, z0], [-x, y0, z0], [-x, y0 + e, z0], [x, y0 + e, z0], [0, 0, -1], [[-x, 0], [x, 0], [x, e], [-x, e]]);
  R.quadN([x, y1, z1], [x, y0, z0], [x, y0 + e, z0], [x, y1 + e, z1], [1, 0, 0], [[0, 0], [len, 0], [len, e], [0, e]]);
  R.quadN([-x, y0, z0], [-x, y1, z1], [-x, y1 + e, z1], [-x, y0 + e, z0], [-1, 0, 0], [[0, 0], [len, 0], [len, e], [0, e]]);
  m.solids.push([-x, y0, z0, x, y1 + e, z1]);
  // the bench
  const { x0, x1, z, d, top } = BENCH;
  m.box('light', x0, top - 0.06, z - d, x1, top, z + d, 1);
  for (const q of [x0 + 0.08, x1 - 0.14]) m.box('dark', q, 0, z - d + 0.03, q + 0.06, top - 0.06, z + d - 0.03);
  // the board, on the back wall at eye height, in its frame
  const sx = 0.86, sz = -D + 0.02, { w, y0: a, y1: b } = SIGN;
  B('dark', sx - w - 0.04, a - 0.04, sz, sx + w + 0.04, b + 0.04, sz + 0.03);
  m.B('coachSign').quad([sx - w, a, sz + 0.032], [sx + w, a, sz + 0.032], [sx + w, b, sz + 0.032], [sx - w, b, sz + 0.032], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
}

// ---------- the bread oven ----------
// (the village bakery's and the ones built, bakery.js) On a stone base, a brick dome with its arched mouth, the iron door down on
// its hearthstone, embers inside and a brick flue
export function breadOven(m) {
  const dome = sized('dome', () => new THREE.SphereGeometry(1, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2), 3, 0.75), flue = sized('flue', () => new THREE.CylinderGeometry(0.08, 0.1, 0.62, 12), 0.5, 0.62);
  m.box('stone', -0.48, 0, -0.44, 0.48, 0.5, 0.4, 0.6).box('brickwork', -0.48, 0.5, -0.44, 0.48, 0.62, 0.4, 1);
  m.geo('brickwork', dome, 0, 0.62, -0.04, [0, 0, 0], [0.46, 0.46, 0.4]);
  m.box('brickwork', -0.25, 0.62, 0.26, -0.15, 0.9, 0.44, 1).box('brickwork', 0.15, 0.62, 0.26, 0.25, 0.9, 0.44, 1).box('brickwork', -0.25, 0.9, 0.26, 0.25, 1.0, 0.44, 1);
  m.box('soot', -0.15, 0.62, 0.3, 0.15, 0.9, 0.4);
  m.box('iron', -0.2, 0.62, 0.44, 0.2, 0.66, 0.5).box('wood', -0.5, 0.6, 0.4, 0.5, 0.64, 0.5);
  m.geo('brickwork', flue, 0.1, 1.3, -0.2);
  m.box('brickwork', -0.02, 1.58, -0.32, 0.22, 1.64, -0.08, 1);
  m.geo('ember', sized('ember', () => new THREE.IcosahedronGeometry(1, 0), 1, 1), 0, 0.7, 0.38, [0, 0, 0], [0.12, 0.04, 0.04]);
  m.light(0, 0.8, 0.6, { color: '#ff8a3a', intensity: 1.2, range: 4, flicker: true });
  m.smoke.push([0.1, 1.68, -0.2]);
}
