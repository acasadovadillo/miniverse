// The tools you carry, drawn on the body (which ones and where: ../kit.js). Each tool is the same model as in the hand
// (toolModel in actors.js, which hands it over: this file does not import actors.js, which imports it), baked once into a
// single geometry with its colour per vertex and a 'metal' attribute per vertex (1 iron, 0 wood and leather). One shared
// material for everybody reads it, so the iron shines as the tool in the hand does without a second material: the back
// is one mesh (on the chest bone) and the hip another (on the hip bone), two draw calls per person at most. Each place
// has its matrix, fitted to each body with what RealPerson measures of it (bagFit for the back, beltFit for the waist).
import * as THREE from 'three';
import { reflective } from './reflect3d.js';
import { Builder, paint, mergeParts } from './geo.js';
import { G } from './shapes.js';
import { BACK_SPOTS, SCABBARD, NO_ARROWS } from '../kit.js';

// One material for all: iron with metalness 0.7 and roughness 0.3, wood and leather with 0 and 0.8, as in the hand
export const KIT_MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
KIT_MAT.onBeforeCompile = sh => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float metal;\nvarying float vMetal;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMetal = metal;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vMetal;')
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.7, vMetal);')
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.3, vMetal);');
};
KIT_MAT.customProgramCacheKey = () => 'kit-metal';
reflective(KIT_MAT, 0.3);   // (the iron and the cars' chrome show what is near: reflect3d.js)
// Its programs (as it is and see-through, for a spectator: actors.js ghost), compiled without stopping the game when the
// world first shows (engine.js): otherwise the first tool picked up, or the first player coming in with tools, would
// compile them in the middle of the game. A one-triangle mesh, released after; the see-through material is kept for good
// (Three destroys a program when the last material using it goes, and the first spectator would compile it again)
let KIT_GHOST = null;
export function prewarmKit(renderer, camera, scene) {
  if (!renderer?.compileAsync) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
  g.setAttribute('metal', new THREE.Float32BufferAttribute([0, 1, 0], 1));
  if (!KIT_GHOST) {
    KIT_GHOST = KIT_MAT.clone();
    Object.assign(KIT_GHOST, { transparent: true, opacity: 0.35, depthWrite: false });
    KIT_GHOST.onBeforeCompile = KIT_MAT.onBeforeCompile; KIT_GHOST.customProgramCacheKey = KIT_MAT.customProgramCacheKey;
  }
  const tmp = new THREE.Group();
  for (const mat of [KIT_MAT, KIT_GHOST]) { const o = new THREE.Mesh(g, mat); o.frustumCulled = false; tmp.add(o); }
  renderer.compileAsync(tmp, camera, scene).catch(() => {}).finally(() => g.dispose());
}

const LOW_BALL = new THREE.SphereGeometry(1, 8, 6);
const LEATHER = '#6a4428', LEATHER_DARK = '#4a2e1c', BRASS = '#a8843a';
const withMetal = (geo, v) => { geo.setAttribute('metal', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count).fill(v), 1)); return geo; };
// A piece made with the Builder (rounded boxes), in one colour
function box(c, x0, y0, z0, x1, y1, z1, r = 0.006, metal = 0) { const B = new Builder(); B.tint(c); B.roundBox(x0, y0, z0, x1, y1, z1, r, { s: 1 }); return withMetal(B.geometry(), metal); }
// A cylinder along y (THREE's), painted, with its matrix
function cyl(c, r0, r1, h, seg, m4, metal = 0) { const g = new THREE.CylinderGeometry(r1, r0, h, seg); g.deleteAttribute('uv'); g.applyMatrix4(m4); return withMetal(paint(g, c), metal); }
const M4 = (p = [0, 0, 0], r = [0, 0, 0]) => new THREE.Matrix4().compose(new THREE.Vector3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), new THREE.Vector3(1, 1, 1));

// A tool of toolModel, without the turn it has in the hand (along +y from the grip, its flat side facing z), as one
// geometry with its colours and its 'metal'. Left out: what is see-through (the net's mesh) and hidden (the bow's arrow).
// kind: the sword gets its leather scabbard (it covers the blade); the long ones go smaller (LONG: in the hand's size
// they stood over the head and reached the knees). userData: lo and hi, where it starts and ends in y
const LONG = new Set(['pala', 'azada', 'cana', 'red', 'arco', 'guadana']), LONG_SCALE = 0.8;
// The sword's scabbard (on its own: what stays at the hip with the sword drawn)
function scabbardParts() {
  return [
    box(LEATHER, -0.036, 0.09, -0.017, 0.036, 0.6, 0.017, 0.012),        // the scabbard, over the blade
    box(BRASS, -0.03, 0.6, -0.014, 0.03, 0.66, 0.014, 0.01, 1),           // its tip
    box(BRASS, -0.04, 0.09, -0.02, 0.04, 0.115, 0.02, 0.005, 1),          // its mouth
  ];
}
let SCABBARD_GEO = null;
function scabbardGeo() {
  if (SCABBARD_GEO) return SCABBARD_GEO;
  const geo = SCABBARD_GEO = mergeParts(scabbardParts());
  geo.computeBoundingBox();
  geo.userData.lo = geo.boundingBox.min.y; geo.userData.hi = geo.boundingBox.max.y;
  return geo;
}
export function bakeStowed(model, kind) {
  const parts = [];
  model.rotation.set(0, 0, 0);
  model.updateMatrixWorld(true);
  model.traverse(o => {
    if (!o.isMesh || !o.visible || o.material.transparent) return;
    let hidden = false;
    for (let q = o.parent; q && q !== model; q = q.parent) if (!q.visible) hidden = true;
    if (hidden) return;
    // (the round knobs, in fewer faces: on the back nobody sees them up close, and the kit is rebuilt often)
    const g = (o.geometry === G.ball ? LOW_BALL : o.geometry).clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(o.matrixWorld);
    paint(g, o.material.color);
    parts.push(withMetal(g, o.material.metalness > 0.3 ? 1 : 0));
  });
  if (kind === 'espada') parts.push(...scabbardParts());
  // (a knife's leather sheath, over its blade: where toolModel says the blade is)
  const kb = kind === 'knife' && model.userData.blade;
  if (kb) parts.push(box(LEATHER, kb[0], kb[2], -0.011, kb[1], kb[3], 0.011, 0.006), box(LEATHER_DARK, kb[0] - 0.002, kb[2] + 0.025, -0.013, kb[1] + 0.002, kb[2] + 0.04, 0.013, 0.004));
  const geo = mergeParts(parts);
  if (LONG.has(kind)) geo.scale(LONG_SCALE, LONG_SCALE, LONG_SCALE);
  geo.computeBoundingBox();
  geo.userData.lo = geo.boundingBox.min.y; geo.userData.hi = geo.boundingBox.max.y;
  return geo;
}

// The grooming brush in the hand while brushing a horse (actors.js hold, the 'brush' gesture; Plan F §5.1.4): a wooden back
// with a leather strap over it for the hand, and the stiff bristles under it on the side a tool's edge faces (+x: what
// faces the work as the arm strokes, as an axe's edge does). Along +y from the grip, as the tools; about 15 cm long. One
// geometry, made once and never released (shared by every hand: hold() releases only materials), with KIT_MAT
let BRUSH_GEO = null;
export function brushModel() {
  if (!BRUSH_GEO) BRUSH_GEO = mergeParts([
    box('#8a5a32', -0.012, -0.05, -0.032, 0.012, 0.1, 0.032, 0.01),           // the wooden back
    box('#2e2620', 0.012, -0.044, -0.028, 0.036, 0.094, 0.028, 0.004),       // the bristles
    box(LEATHER_DARK, -0.017, -0.008, -0.036, 0.004, 0.032, 0.036, 0.004),    // the strap over the back
  ]);
  const g = new THREE.Group(), o = new THREE.Mesh(BRUSH_GEO, KIT_MAT);
  o.castShadow = true; o.userData.shared = true;
  g.add(o);
  return g;
}

// What a builder's hand holds for a moment by the piece (no item: actors.js hold shows them while the gesture lasts; the
// hammer is still all one needs, PLAN-construccion-realista §1.2): a handsaw and a mason's trowel, along +y from the grip
let SAW_GEO = null, TROWEL_GEO = null;
export function sawModel() {
  if (!SAW_GEO) SAW_GEO = mergeParts([
    box('#7a4e2c', -0.016, -0.06, -0.034, 0.016, 0.07, 0.034, 0.01),         // the handle
    box('#b9bfc5', -0.0025, 0.06, -0.055, 0.0025, 0.5, 0.018, 0.001),         // the blade
    box('#868c92', -0.003, 0.06, 0.018, 0.003, 0.5, 0.026, 0),                // its teeth
  ]);
  return shared(SAW_GEO);
}
export function trowelModel() {
  if (!TROWEL_GEO) TROWEL_GEO = mergeParts([
    box('#7a4e2c', -0.014, -0.05, -0.014, 0.014, 0.065, 0.014, 0.008),        // the handle
    box('#5e6266', -0.005, 0.065, -0.005, 0.005, 0.1, 0.03, 0.002),            // the neck
    box('#a9afb5', -0.055, 0.095, 0.024, 0.055, 0.235, 0.03, 0.002),          // the blade, flat
  ]);
  return shared(TROWEL_GEO);
}
// A paper map in the hand (papermap.js): folded in three, a thin sheet along +y from the grip; unfolded while it is read, a
// wider sheet across the hand (z), its two folds darker on both faces. Made once, never released, with KIT_MAT
let PAPER_GEO = null, PAPER_OPEN_GEO = null;
export function paperMapModel(open) {
  if (open) {
    if (!PAPER_OPEN_GEO) PAPER_OPEN_GEO = mergeParts([
      box('#e2cc98', -0.0015, -0.03, -0.14, 0.0015, 0.21, 0.14, 0.001),        // the sheet, open
      box('#a8854c', -0.0025, -0.03, -0.05, 0.0025, 0.21, -0.044, 0),          // its folds
      box('#a8854c', -0.0025, -0.03, 0.044, 0.0025, 0.21, 0.05, 0),
      box('#8a6a42', 0.0016, 0.04, -0.1, 0.0026, 0.05, 0.03, 0),               // a road in ink on the face that is read
    ]);
    return shared(PAPER_OPEN_GEO);
  }
  if (!PAPER_GEO) PAPER_GEO = mergeParts([
    box('#e2cc98', -0.005, -0.03, -0.045, 0.005, 0.13, 0.045, 0.002),          // the folded sheet
    box('#a8854c', -0.006, -0.03, -0.015, 0.006, 0.13, -0.011, 0),             // the fold's edge
  ]);
  return shared(PAPER_GEO);
}
// The mobile phone in the hand (phone.js): a thin dark slab along +y from the grip, its glass on the face that is read (+x, as
// the paper map's); its screen open, a lit pane over the glass (a basic material: it glows at night). Made once, never released
let PHONE_GEO = null, PHONE_LIT = null;
const PHONE_SCREEN = new THREE.MeshBasicMaterial({ color: '#a9d6f7' });
export function phoneModel(on) {
  if (!PHONE_GEO) PHONE_GEO = mergeParts([
    box('#1c1e22', -0.0045, -0.02, -0.036, 0.0045, 0.13, 0.036, 0.004),      // the body
    box('#0a0c0f', 0.0035, -0.008, -0.032, 0.0052, 0.12, 0.032, 0.001),      // its glass
    box('#3a3d42', -0.0058, 0.09, -0.012, -0.004, 0.115, 0.012, 0.001),      // the camera on the back
  ]);
  const g = shared(PHONE_GEO);
  if (on) {
    PHONE_LIT ||= new THREE.BoxGeometry(0.0008, 0.122, 0.06);
    const o = new THREE.Mesh(PHONE_LIT, PHONE_SCREEN);
    o.position.set(0.0056, 0.056, 0); o.userData.shared = true;
    g.add(o);
  }
  return g;
}
// The delivery's parcel (carry-items.js PARCEL_BOX): a box wrapped in brown paper, tied with string both ways, the knot on top and
// its label. Its foot at y = 0, its front to +z. Made once, never released
let PARCEL_GEO = null;
export function parcelModel() {
  const W = 0.2, H = 0.25, D = 0.14, S = 0.005, T = '#e2d6b0';
  PARCEL_GEO ||= mergeParts([
    box('#b08a5c', -W, 0, -D, W, H, D, 0.008),
    box('#a07a4e', -W + 0.004, H * 0.46, D, W - 0.004, H * 0.54, D + 0.0015, 0.0005),      // (the fold of the paper)
    box(T, -S, -S / 2, -D - S / 2, S, H + S / 2, D + S / 2 + 0.002, 0.002),                 // the string, over and under
    box(T, -W - S / 2, -S / 2, -S, W + S / 2, H + S / 2, S, 0.002),                         // and across
    box(T, -0.022, H, -0.012, 0.022, H + 0.014, 0.012, 0.005),                              // the knot
    box('#f1ece0', 0.045, H, 0.035, 0.145, H + 0.0015, 0.105, 0.0005),                      // the label
  ]);
  return shared(PARCEL_GEO);
}
// The pocket compass in the hand (items.js compass_north): a round brass case with its ring at the top, the pale dial with its
// four marks (north's, dark) and the needle, its red half to the north. Lying flat on the fingers with the forearm level
// (actors.js hold): the dial faces +z of the hand. userData.needle: what hold turns. Made once, never released, with KIT_MAT
let COMPASS_GEO = null, NEEDLE_GEO = null;
export function compassModel() {
  if (!COMPASS_GEO) {
    const tick = (c, a, w) => box(c, -w, 0.0082, -0.0285, w, 0.0092, -0.021, 0).applyMatrix4(M4([0, 0, 0], [0, a, 0]));
    COMPASS_GEO = mergeParts([
      cyl(BRASS, 0.035, 0.038, 0.014, 24, M4([0, 0, 0]), 1),                    // the case
      cyl('#8a6a2c', 0.0385, 0.0385, 0.004, 24, M4([0, 0.006, 0]), 1),          // its rim
      cyl('#efe8d6', 0.032, 0.032, 0.0006, 24, M4([0, 0.0083, 0])),             // the dial
      cyl(BRASS, 0.006, 0.006, 0.012, 10, M4([0, 0, -0.043], [Math.PI / 2, 0, 0]), 1),   // the stem of the ring
      tick('#1c1e22', 0, 0.0018), tick('#6a6458', Math.PI / 2, 0.001), tick('#6a6458', Math.PI, 0.001), tick('#6a6458', -Math.PI / 2, 0.001),
    ]);
    const half = (c, z) => cyl(c, 0.0042, 0, 0.024, 4, new THREE.Matrix4().makeScale(1, 0.25, 1).multiply(M4([0, 0, z], [z < 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0])), 0);
    NEEDLE_GEO = mergeParts([half('#c8281e', -0.012), half('#3c4248', 0.012), cyl(BRASS, 0.0025, 0.0025, 0.003, 8, M4([0, 0, 0]), 1)]);
  }
  const g = new THREE.Group(), flat = shared(COMPASS_GEO), o = new THREE.Mesh(NEEDLE_GEO, KIT_MAT);
  flat.position.set(0, -0.05, 0.035); flat.rotation.set(Math.PI / 2, Math.PI, 0);   // (its ring away from the body)
  o.position.y = 0.0115; o.userData.shared = true;
  flat.add(o); g.add(flat);
  g.userData.needle = o;
  return g;
}
// Its needle turned to the world's north (-z) as the hand holds it, swinging to it as it settles (dt s). dir: another way to
// point, on the ground, [x, y] of length 1 (the home compass: maps.js homeDir)
const NORTH = new THREE.Vector3(), INV = new THREE.Matrix4();
export function turnNeedle(o, dt, dir = null) {
  NORTH.set(dir ? dir[0] : 0, 0, dir ? dir[1] : -1).transformDirection(INV.copy(o.parent.matrixWorld).invert());
  if (!(NORTH.x * NORTH.x + NORTH.z * NORTH.z > 0.01)) return;   // (held on its edge to the north: it stays)
  let d = Math.atan2(-NORTH.x, -NORTH.z) - o.rotation.y;
  d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
  o.rotation.y += d * Math.min(1, dt * 6);
}
function shared(geo) { const g = new THREE.Group(), o = new THREE.Mesh(geo, KIT_MAT); o.castShadow = true; o.userData.shared = true; g.add(o); return g; }

// The quiver: a leather tube with its rim, and the arrows showing at the top (three feathers, or six with ten or more; many null: none).
// Along +y from its bottom
const QUIVER = new Map();
export function quiverGeo(many) {
  if (QUIVER.has(many)) return QUIVER.get(many);
  const parts = [], L = 0.44;
  parts.push(cyl(LEATHER, 0.042, 0.052, L, 12, M4([0, L / 2, 0])));
  parts.push(cyl(LEATHER_DARK, 0.055, 0.055, 0.03, 12, M4([0, L - 0.012, 0])));
  parts.push(cyl(LEATHER_DARK, 0.045, 0.045, 0.025, 12, M4([0, 0.012, 0])));
  const n = many === null ? 0 : many ? 6 : 3;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.4, r = n > 3 ? 0.026 : 0.018, x = Math.cos(a) * r, z = Math.sin(a) * r, tip = L + 0.1 + (i % 2) * 0.025;
    parts.push(cyl('#b08a58', 0.0045, 0.0045, tip - L + 0.06, 5, M4([x, L - 0.03 + (tip - L + 0.06) / 2, z])));
    // (the feathers: two crossed fins)
    for (const turn of [0, Math.PI / 2]) parts.push(box(i % 3 === 1 ? '#a83a2a' : '#efe6d4', -0.0015, tip - 0.075, -0.012, 0.0015, tip, 0.012, 0.001).applyMatrix4(M4([x, 0, z], [0, turn + a, 0])));
  }
  const geo = mergeParts(parts);
  geo.userData.lo = 0; geo.userData.hi = L + 0.15;   // (the same without arrows: it does not move when the last one is shot)
  QUIVER.set(many, geo);
  return geo;
}

// The leather strap across the body (no backpack and something on the back): from the right shoulder, over the back, to
// the left hip, and back up across the chest. On the chest bone, fitted to this body (fit: bagFit)
function slingGeo(fit) {
  const { back, front, top } = fit, parts = [], W = 0.04, T = 0.008;
  const strap = (a, b) => {
    const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length(), g = new THREE.BoxGeometry(W, len + 0.006, T);
    g.deleteAttribute('uv');
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    g.applyMatrix4(new THREE.Matrix4().compose(A.clone().addScaledVector(d, 0.5), q, new THREE.Vector3(1, 1, 1)));
    parts.push(withMetal(paint(g, LEATHER_DARK), 0));
  };
  const sh = [-0.1, top + 0.06], low = [0.15, top - 0.5];
  const B = [[sh[0], sh[1], back * 0.4], [sh[0] + 0.01, top - 0.04, back - 0.006], [0.02, top - 0.27, back - 0.01], [low[0], low[1], back * 0.7]];
  const F = [[sh[0], sh[1] - 0.004, front * 0.35], [sh[0] + 0.02, top - 0.06, front + 0.008], [0.05, top - 0.3, front + 0.004], [low[0] + 0.01, low[1], front * 0.75]];
  for (const L of [B, F]) for (let i = 1; i < L.length; i++) strap(L[i - 1], L[i]);
  strap(B[0], F[0]);
  strap([low[0], low[1], back * 0.7], [low[0] + 0.03, low[1] + 0.0, 0]);
  strap([low[0] + 0.03, low[1], 0], [low[0] + 0.01, low[1], front * 0.75]);
  return mergeParts(parts);
}

// The matrix of each place, for a piece along +y between lo and hi (its middle goes to the place, or its anchor at the
// hip). fit: bagFit (chest bone: back, front, top); belt: beltFit (hip bone: w, half the width at the belt, back, front).
// bag: on the backpack's outer face instead of on the body. pose: 'ride' (the back ones higher, over the saddle) or
// 'crouch' (the back ones a little higher and the hip ones tilted further back: the lower ends went into the ground);
// see kit.js poseClass
const T = new THREE.Matrix4(), R = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), ONE = new THREE.Vector3(1, 1, 1), P3 = new THREE.Vector3();
export const SPOT = {   // (the numbers to fit with the captures: docs/pruebas-arte/t10/rueda.js)
  diag: 0.5, down: 0.24, rideUp: 0.22, crouchUp: 0.14, back: 0.035, crossGap: 0.04, quiverOut: 0.085, bagOut: 0.13, bagUp: 0.04,
};
function spotMatrix(s, geo, fit, belt, bag, pose) {
  const { lo, hi } = geo.userData, mid = (lo + hi) / 2, S = SPOT, crouch = pose === 'crouch';
  let pos, rot, anchor = mid, order = 'YXZ';
  const bz = fit.back - S.back - (bag ? S.bagOut : 0), by = fit.top - S.down + (bag ? S.bagUp : 0) + (pose === 'ride' ? S.rideUp : crouch ? S.crouchUp : 0);
  switch (s.spot) {
    case 'backA': pos = [0, by, bz]; rot = [0, Math.PI, S.diag]; break;   // (the head over the left shoulder, the edge outwards)
    case 'backB': pos = [0, by, bz - S.crossGap]; rot = [0, Math.PI, -S.diag]; break;
    case 'quiver': pos = [-0.07, fit.top - 0.36 + (bag ? S.bagUp : 0), bz - S.quiverOut]; rot = [0, 0, 0.32]; anchor = 0; break;
    case 'bagSide': pos = [-0.19, fit.top - 0.1, fit.back - 0.08]; rot = [0, Math.PI / 2, 0]; anchor = hi; break;   // (hanging from the backpack's side by its handle)
    // (the sword, hilt up, the tip well back: upright it crossed the leg behind when running)
    case 'hipL':
      order = 'XYZ';
      // (the hammer in its loop: the head on the belt, the handle hanging, a little back)
      if (s.kind === 'hammer') { pos = [belt.w + 0.045, 0.02, 0.0]; rot = [crouch ? 1.05 : 0.38, Math.PI / 2, 0]; anchor = hi - 0.035; break; }
      // (a knife in its sheath, the handle up, hung at its guard from the belt, a little back: as the sword, shorter)
      if (s.kind === 'knife') { pos = [belt.w + 0.04, 0.01, 0.02]; rot = [crouch ? 1.0 : 0.35, Math.PI / 2, Math.PI]; anchor = 0.062; break; }
      pos = [belt.w + 0.06, 0.03, 0.01]; rot = [crouch ? 1.25 : 0.75, Math.PI / 2, Math.PI]; anchor = 0.1; break;
    case 'hipR':
      order = 'XYZ';
      // (the watering can behind the right hip, the spout back: at the side it was where the right hand hangs)
      if (s.kind === 'regadera') { pos = [-(belt.w - 0.02), 0.04, belt.back - 0.09]; rot = [0, Math.PI / 2, 0]; anchor = hi; }
      // (the axe through the belt, the head just over it and the edge back, the handle tilted back: clear of the thigh)
      else if (s.kind === 'hammer') { pos = [-(belt.w + 0.045), 0.02, 0.0]; rot = [crouch ? 1.05 : 0.38, Math.PI / 2, 0]; anchor = hi - 0.035; }
      else if (s.kind === 'knife') { pos = [-(belt.w + 0.04), 0.01, 0.02]; rot = [crouch ? 1.0 : 0.35, Math.PI / 2, Math.PI]; anchor = 0.062; }
      else { pos = [-(belt.w + 0.05), 0.02, 0.0]; rot = [crouch ? 1.25 : 0.65, Math.PI / 2, 0]; anchor = hi - 0.02; }
      break;
    default: pos = [0, 0, 0]; rot = [0, 0, 0];
  }
  T.makeTranslation(0, -anchor, 0);
  R.compose(P3.set(...pos), Q.setFromEuler(E.set(rot[0], rot[1], rot[2], order)), ONE);
  return R.multiply(T).clone();
}

// What is shown ([{ id, kind, spot }]: kit.js shownOf), in one geometry per bone: { back, hip } (null where nothing goes).
// geoOf(id): the baked tool (cached by the caller, never released: here it is only read). Rebuilt when the hand goes from
// one kind of tool to another, so it is written straight into typed arrays, each piece moved by its matrix on the way
// (no clones, no arrays that grow): well under a millisecond
const SLINGS = new WeakMap();
const KIT_SPHERE = new THREE.Sphere(new THREE.Vector3(0, 0, -0.1), 1.1);   // (the strap of each body, by its fit: made once)
export function buildKit(shown, fit, belt, geoOf, { bag = false, pose = '' } = {}) {
  const back = [], hip = [];
  let onBack = false;
  for (const s of shown) {
    const src = s.kind === 'flecha' ? quiverGeo(s.id === NO_ARROWS ? null : s.id !== 'flecha') : s.id === SCABBARD ? scabbardGeo() : geoOf(s.id);
    if (!src) continue;
    (BACK_SPOTS.has(s.spot) ? back : hip).push([src, spotMatrix(s, src, fit, belt, bag, pose)]);
    if (s.spot === 'backA' || s.spot === 'backB' || s.spot === 'quiver') onBack = true;
  }
  if (onBack && !bag) {
    if (!SLINGS.has(fit)) SLINGS.set(fit, slingGeo(fit));
    back.push([SLINGS.get(fit), null]);
  }
  return { back: back.length ? packKit(back) : null, hip: hip.length ? packKit(hip) : null };
}
// Pieces ([geometry, matrix or null]: indexed, with position, normal, color and metal) into one new geometry
function packKit(pieces) {
  let nv = 0, ni = 0;
  for (const [g] of pieces) { nv += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), met = new Float32Array(nv), idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let v = 0, k = 0;
  for (const [g, m4] of pieces) {
    const P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, n = g.attributes.position.count, e = m4?.elements;
    if (e) {
      for (let i = 0, j = v * 3; i < n * 3; i += 3, j += 3) {
        const x = P[i], y = P[i + 1], z = P[i + 2], a = N[i], b = N[i + 1], c = N[i + 2];
        pos[j] = e[0] * x + e[4] * y + e[8] * z + e[12]; pos[j + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; pos[j + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
        nor[j] = e[0] * a + e[4] * b + e[8] * c; nor[j + 1] = e[1] * a + e[5] * b + e[9] * c; nor[j + 2] = e[2] * a + e[6] * b + e[10] * c;   // (the matrices only turn and move)
      }
    } else { pos.set(P, v * 3); nor.set(N, v * 3); }
    col.set(g.attributes.color.array, v * 3);
    if (g.attributes.metal) met.set(g.attributes.metal.array, v);
    for (let i = 0; i < I.length; i++) idx[k++] = I[i] + v;
    v += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('metal', new THREE.BufferAttribute(met, 1));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  out.boundingSphere = KIT_SPHERE.clone();   // (what any kit can reach from its bone, without going through all of it)
  return out;
}

// ---------- The lights carried in the hand (handlamp.js): the torch, the clay oil lamp and the old lamp ----------
// (the owner's play test, 2026-12-24: in the hand there was nothing to see.) Held up before the chest with the forearm level
// (actors.js hold, as the compass): +z of the hand is then up, so each stands along +z from the grip. Its flame is a mesh of
// its own (userData.flame), shown only while it burns and flickered by hold; two shared basic materials, which glow at night
// as the world's flames do. Made once, never released, with KIT_MAT
const FLAME_OUT = new THREE.MeshBasicMaterial({ color: '#ff6a10', transparent: true, opacity: 0.8, depthWrite: false });
const FLAME_IN = new THREE.MeshBasicMaterial({ color: '#ffc040' });
let FLAME_GEO = null;
function flameOf(size) {
  // (a tongue of flame: round at its foot and drawn out to a point, along +z from 0)
  FLAME_GEO ||= new THREE.LatheGeometry([[0, 0], [0.5, 0.18], [0.62, 0.5], [0.5, 0.95], [0.3, 1.45], [0.1, 1.9], [0, 2.1]].map(([x, y]) => new THREE.Vector2(x, y)), 8).rotateX(Math.PI / 2);
  const f = new THREE.Group(), o = new THREE.Mesh(FLAME_GEO, FLAME_OUT), i = new THREE.Mesh(FLAME_GEO, FLAME_IN);
  o.scale.setScalar(size); i.scale.setScalar(size * 0.5); i.position.z = size * 0.15;
  for (const q of [o, i]) { q.userData.shared = true; q.userData.glow = true; }
  f.add(o, i);
  f.userData.size = size;
  return f;
}
const zUp = (p = [0, 0, 0]) => M4(p, [Math.PI / 2, 0, 0]);   // (a cylinder of THREE, along y, stood along +z)
const HAND_GEO = {};
const HAND_LIGHTS = {
  // A torch: a stick of pine, the hand round its lower third, and at the top a head of tow bound with cord and soaked in
  // pitch, blackened where it burns. About 60 cm
  antorcha: () => mergeParts([
    cyl('#6a4a2c', 0.017, 0.014, 0.6, 8, zUp([0, 0, 0.16])),                 // the stick, from 14 cm below the hand
    cyl('#3a2c20', 0.034, 0.038, 0.13, 10, zUp([0, 0, 0.47])),               // the head of tow
    cyl('#8a7350', 0.039, 0.039, 0.012, 10, zUp([0, 0, 0.43])),              // its cord, twice round
    cyl('#8a7350', 0.039, 0.039, 0.012, 10, zUp([0, 0, 0.5])),
    cyl('#1c1712', 0.03, 0.022, 0.03, 10, zUp([0, 0, 0.545])),               // the charred top
  ]),
  // The clay oil lamp (a candil): a squat bowl of fired clay, its pinched spout with the wick to the front (+y, away from the
  // body) and the loop at the back the finger goes through; on the palm
  oil_lamp: () => mergeParts([
    cyl('#a85a36', 0.05, 0.065, 0.035, 14, zUp([0, 0.03, 0.035])),            // the bowl
    cyl('#c87848', 0.065, 0.045, 0.02, 14, zUp([0, 0.03, 0.062])),            // its shoulder, round the filling hole
    cyl('#3a2a1a', 0.018, 0.018, 0.004, 10, zUp([0, 0.03, 0.073])),           // the oil in the hole
    box('#a85a36', -0.016, 0.07, 0.03, 0.016, 0.125, 0.058, 0.008),           // the spout
    cyl('#2a2018', 0.005, 0.005, 0.014, 5, zUp([0, 0.118, 0.064])),           // the wick
    box('#7a3c22', -0.006, -0.05, 0.035, 0.006, -0.025, 0.07, 0.005),         // the loop at the back
  ]),
  // The old copper lamp: a short lantern on a ring, its glass round the flame and a copper cap; held by the ring
  lampara: () => mergeParts([
    cyl('#b8733a', 0.04, 0.045, 0.025, 14, zUp([0, 0, -0.12]), 1),            // the base, the oil in it
    cyl('#e8e4d8', 0.032, 0.032, 0.12, 14, zUp([0, 0, -0.05])),               // the glass (pale: it is not see-through here)
    cyl('#b8733a', 0.042, 0.02, 0.04, 14, zUp([0, 0, 0.03]), 1),              // the cap
    cyl('#8a5428', 0.004, 0.004, 0.06, 5, zUp([0.03, 0, -0.05]), 1),          // two of its wires
    cyl('#8a5428', 0.004, 0.004, 0.06, 5, zUp([-0.03, 0, -0.05]), 1),
    cyl('#8a5428', 0.006, 0.006, 0.04, 6, zUp([0, 0, 0.065]), 1),             // the ring's stem, in the hand
  ]),
};
const FLAME_AT = { antorcha: [[0, 0, 0.55], 0.06], oil_lamp: [[0, 0.118, 0.068], 0.014], lampara: [[0, 0, -0.085], 0.016] };
export const handLightModel = id => !!HAND_LIGHTS[id];
export function lightModel(id) {
  if (!HAND_LIGHTS[id]) return null;
  HAND_GEO[id] ||= HAND_LIGHTS[id]();
  const g = shared(HAND_GEO[id]), [p, size] = FLAME_AT[id], f = flameOf(size);
  f.position.set(...p); f.visible = false;
  g.add(f);
  g.userData.flame = f;
  return g;
}

// ---------- What lies round on the ground (three/icons.js dropModel): the ball, the pearl, a stone ----------
// (the owner's play test, 2026-12-24: the ball lay as a flat disc, drawn from its icon.) A little bigger than life, as what
// lies about is (a ball of 22 cm, a pearl of 3 cm, a stone of 14). Centred on the origin, as dropModel's are (fx.js dropLay). One geometry each, made once and
// shared by every drop of it (fx.js clones the group), with KIT_MAT
const ROUND_GEO = {};
const ROUND = {
  // The ball: red, with its white band round the middle (as its icon)
  pelota: () => {
    const ball = withMetal(paint(new THREE.SphereGeometry(0.11, 18, 12), '#d8402f'), 0);
    const band = withMetal(paint(new THREE.CylinderGeometry(0.1112, 0.1112, 0.03, 18, 1, true), '#f4e6d4'), 0);
    for (const g of [ball, band]) g.deleteAttribute('uv');
    return mergeParts([ball, band]);
  },
  pearl: () => { const g = withMetal(paint(new THREE.SphereGeometry(0.016, 12, 8), '#f2ede4'), 0); g.deleteAttribute('uv'); return mergeParts([g]); },
  // A stone: a lump, its faces pushed in and out a little (always the same, from where each corner is), flatter than high
  piedra: () => {
    const g = new THREE.IcosahedronGeometry(0.06, 1), P = g.attributes.position;
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i), k = 1 + 0.16 * Math.sin(x * 61 + z * 37) * Math.cos(y * 53 - x * 17);
      P.setXYZ(i, x * k * 1.15, y * k * 0.7, z * k);
    }
    g.computeVertexNormals(); g.deleteAttribute('uv');
    return mergeParts([withMetal(paint(g, '#8a867e'), 0)]);
  },
};
export function roundDrop(id) {
  if (!ROUND[id]) return null;
  ROUND_GEO[id] ||= ROUND[id]();
  return shared(ROUND_GEO[id]);
}
