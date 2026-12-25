// The costumes of the calendar's feasts on a MakeHuman body (src/costumes.js says which there are and who wears them):
// home-made things of cloth, papier-mâché, straw and paint, all made here by code. A costume is one worn piece (slot
// `costume`, over the clothes). It does three things to a look, only where it is drawn:
//   costumed(look)      the look with the clothes it changes (a striped shirt, a black tunic…): everything of the body
//                       (garments, hair, headwear) is built from that one
//   costumePieces(...)  what hangs from the body (a sheet, a cape, a shawl, a sash, a collar of leaves, a tail, straw at the
//                       cuffs), bound to its bones, and what goes on the head (hats, masks), measured on this person
//   paintOf / paintUV   a picture painted on the cloth (bones, stripes, patches) or on a mask, drawn once per kind on a
//                       canvas. The cloth's one program reads it (uniforms paint and paintK, cloth.js): no variant
// Children (look.mh.kid) wear the kind versions: their face shows (the mask pushed up, a pumpkin open at the front, a hare
// instead of a fox), and nothing sharp.
// Decimetres here, as person.js, on the body in its rest pose; the head does not move in it.
import * as THREE from 'three';
import { joint } from './shape.js';
import { baseSkin, BONES } from './rig.js';
import { Build, world } from './headwear.js';
import { noPaint } from './cloth.js';

export const DRAPE = /^drape_/;
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;
const bell = (x, s) => Math.exp(-(x * x) / (s * s));
// (a small random of its own: the same costume is the same on every screen)
const seeded = s => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const wave = (a, k, p) => Math.sin(a * k + p);

// ---- The look as it is drawn ----
const DARK = '#1d1b20';
const boots = W => W.pies || { id: 'botas', color: '#3a2a20' };
const KIT = {
  costume_ghost: () => ({ bare: true, wear: W => ({ piernas: { id: 'pantalon', color: '#4a4640' }, calcetines: W.calcetines, pies: boots(W) }) }),
  costume_scarecrow: c => ({ paint: 'patches', hat: 'sombrero', hatColour: '#c9a95c', wear: W => ({ torso: { id: 'camisa', color: c }, piernas: { id: 'pantalon', color: '#564632' }, calcetines: W.calcetines, pies: boots(W), manos: null }) }),
  costume_witch: c => ({ hat: 'witch', hatColour: '#221f27', wear: W => ({ torso: { id: 'tunica_larga', color: c }, calcetines: W.calcetines, pies: boots(W) }) }),
  costume_vampire: c => ({ wear: W => ({ torso: { id: 'camisa', color: '#e6e0d4' }, encima: { id: 'chaleco', color: c }, piernas: { id: 'jeans', color: DARK }, calcetines: W.calcetines, pies: { id: 'botas', color: '#1e1a1a' }, pelo: W.pelo }) }),
  costume_pirate: () => ({ paint: 'stripes', hat: 'bandana', hatColour: '#8c2c28', wear: W => ({ torso: { id: 'camisa', color: '#e2dac8' }, piernas: { id: 'pantalon', color: '#4a3c30' }, calcetines: W.calcetines, pies: boots(W) }) }),
  costume_skeleton: () => ({ paint: 'bones', wear: W => ({ torso: { id: 'camisa', color: DARK }, piernas: { id: 'pantalon', color: DARK }, calcetines: W.calcetines, pies: { id: 'botas', color: '#1e1a1a' }, pelo: null }) }),
  costume_animal: () => ({ wear: W => ({ ...W, cabeza: null, outer: null, encima: W.encima?.id === 'chaleco' ? W.encima : null }) }),
  costume_pumpkin: () => ({ bald: true, wear: W => ({ torso: { id: 'camisa', color: '#5a4a34' }, piernas: { id: 'pantalon', color: '#463a2c' }, calcetines: W.calcetines, pies: boots(W) }) }),
  // (the winter lights': the nativity's and the kings' parade's, sewn at home, and the snow's)
  costume_shepherd: c => ({ cropped: true, hat: 'headcloth', hatColour: '#d6cbb2', wear: W => ({ torso: { id: 'tunica_larga', color: c }, outer: { id: 'sheepskin_jacket', color: '#6a4a30' }, piernas: { id: 'pantalon', color: '#4a3c2e' }, calcetines: W.calcetines, pies: boots(W) }) }),
  costume_king: () => ({ hat: 'crown', hatColour: '#c9a23a', wear: W => ({ torso: { id: 'tunica_larga', color: '#e4d8bc' }, piernas: { id: 'pantalon', color: '#3a3036' }, calcetines: W.calcetines, pies: { id: 'botas', color: '#3a2a20' } }) }),
  costume_angel: c => ({ hat: 'halo', hatColour: '#d8b84a', wear: W => ({ torso: { id: 'tunica_larga', color: c }, piernas: { id: 'pantalon', color: '#d8d2c4' }, calcetines: W.calcetines, pies: boots(W) }) }),
  costume_snowman: c => ({ hat: 'tophat', hatColour: '#1e1c1e', wear: W => ({ torso: { id: 'wool_jumper', color: c }, piernas: { id: 'pantalon', color: '#e4e4de' }, cuello: { id: 'scarf', color: '#a8302a' }, calcetines: W.calcetines, pies: { id: 'botas', color: '#1e1a1a' } }) }),
  costume_reindeer: c => ({ hat: 'antlers', hatColour: '#6a4a2e', wear: W => ({ torso: { id: 'wool_jumper', color: c }, piernas: { id: 'pantalon', color: '#4e3828' }, calcetines: W.calcetines, pies: boots(W), manos: null }) }),
  // (the harvest's: of the fields and the vineyards)
  costume_farmer: c => ({ paint: 'checks', hat: 'sombrero', hatColour: '#c9a95c', wear: W => ({ torso: { id: 'camisa', color: c }, piernas: { id: 'dungarees', color: '#3a4a66' }, calcetines: W.calcetines, pies: boots(W) }) }),
  costume_grape_picker: c => ({ hat: 'bandana', hatColour: '#2a3550', wear: W => ({ torso: { id: 'rolled_shirt', color: '#e6dfd0' }, encima: { id: 'delantal', color: c }, piernas: { id: 'pantalon', color: '#4a3c30' }, calcetines: W.calcetines, pies: boots(W) }) }),
};
// The hats a costume brings that are made here (costumeHatFit), not by headwear.js
export const COSTUME_HATS = new Set(['witch', 'bandana', 'headcloth', 'crown', 'halo', 'tophat', 'antlers']);
export const COSTUME_DYE = {
  costume_ghost: '#e6e1d4', costume_scarecrow: '#8a5a3c', costume_witch: '#2c2636', costume_vampire: '#5e1c22',
  costume_pirate: '#8c2c28', costume_skeleton: '#e4dcc6', costume_animal: '#a8592c', costume_pumpkin: '#c8691e',
  costume_shepherd: '#7a6248', costume_king: '#7a2a3a', costume_angel: '#ece8e0', costume_snowman: '#eeeeea', costume_reindeer: '#7a5434',
  costume_farmer: '#a8402e', costume_grape_picker: '#5a3a52',
};
export const costumeId = look => { const id = look?.wear?.costume?.id; return KIT[id] ? id : null; };
const HEX = /^#[0-9a-f]{6}$/i;
const dyeOf = look => { const c = look.wear.costume; return HEX.test(c.color || '') ? c.color : COSTUME_DYE[c.id]; };
const kitOf = look => { const id = costumeId(look); return id ? KIT[id](dyeOf(look)) : null; };
const MADE = new WeakMap();
// The look with what its costume changes (the same one without a costume; the same object each time for the same look)
export function costumed(look) {
  if (!costumeId(look) || look.costumeOf) return look;
  let L = MADE.get(look);
  if (!L) {
    const K = kitOf(look), kid = !!look.mh?.kid, wear = {};
    for (const [k, v] of Object.entries(K.wear(look.wear))) if (v) wear[k] = v;
    if (look.wear.espalda) wear.espalda = look.wear.espalda;
    wear.costume = look.wear.costume;
    // (under a sheet or in a pumpkin there is no room for a head of hair, and it does not show)
    // (and under a shepherd's headcloth, the hair: the beard shows)
    const bald = K.bare || (K.bald && !kid);
    L = { ...look, wear, costumeOf: look.wear.costume.id, ...(bald ? { hairStyle: 'calvo', beard: 'no' } : K.cropped ? { hairStyle: 'calvo' } : null) };
    MADE.set(look, L);
  }
  return L;
}
// What the headwear is (headwear.js headwearOf), or null: the look's own
export function costumeHat(look) {
  const K = kitOf(look);
  return K ? { hat: K.hat || null, hatColour: K.hatColour || '#c9a95c', acc: null, accColour: '#e86aa0', scarf: false } : null;
}

// ---- Pictures ----
const P_ = new Map();
// (a picture's colour at a point: the middle distance paints its vertices with it; null where there is none)
const C_ = new THREE.Color();
export function paintAt(mat, puv, i, base) {
  const U = mat.userData.U, k = U?.paintK?.value || 0, px = k && U.paint.value.userData.px;
  if (!px || !puv) return base;
  let u = puv.getX(i);
  if (k < 1.5) u = clamp(u, 0, 1) * 0.5 + (puv.getZ(i) > 0 ? 0 : 0.5);
  const S = px.S, x = (((Math.floor(u * S) % S) + S) % S), y = clamp(Math.floor((1 - puv.getY(i)) * S), 0, S - 1), o = (y * S + x) * 4;
  const a = px.d[o + 3] / 255, w = k < 1.5 ? a : clamp(a * 2 - 1, 0, 1);
  if (w <= 0.02) return a < 0.25 && k > 1.5 ? base.clone().multiplyScalar(0.12) : base;
  return base.clone().lerp(C_.setRGB(px.d[o] / 255, px.d[o + 1] / 255, px.d[o + 2] / 255, THREE.SRGBColorSpace), w);
}
const SMALL = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 0.5 : 1;   // (phones: half the side)
export function paintOf(kind) {
  let t = P_.get(kind);
  if (t) return t;
  const [w, h, draw, repeat] = PICS[kind], c = document.createElement('canvas');
  c.width = Math.round(w * SMALL); c.height = Math.round(h * SMALL);
  const g = c.getContext('2d'); g.scale(c.width, c.height);   // (drawn in 0..1, y down)
  draw(g, w, h);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  // (a little copy of it, for paintAt)
  const s = document.createElement('canvas'); s.width = s.height = 96;
  const q = s.getContext('2d', { willReadFrequently: true }); q.drawImage(c, 0, 0, 96, 96);
  t.userData.px = { S: 96, d: q.getImageData(0, 0, 96, 96).data };
  P_.set(kind, t);
  return t;
}
// A brush: an uneven stroke along points (0..1), r its half width, as by hand with a wide brush and chalky paint. Drawn a
// little ragged: many short dabs
function brush(g, pts, r, colour, rnd, { dry = 0.25, sx = 1 } = {}) {
  let L = 0;
  for (let k = 1; k < pts.length; k++) L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
  const n = Math.max(3, Math.ceil(L / (r * 0.35)));
  g.fillStyle = colour;
  const at = t => { const x = t * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(x)), f = x - k; return [lerp(pts[k][0], pts[k + 1][0], f), lerp(pts[k][1], pts[k + 1][1], f)]; };
  for (let k = 0; k <= n; k++) {
    const [x, y] = at(k / n), q = r * (0.86 + 0.26 * rnd());
    g.globalAlpha = 1 - dry * rnd();
    g.beginPath(); g.ellipse(x + (rnd() - 0.5) * r * 0.2, y + (rnd() - 0.5) * r * 0.2, q * sx, q, rnd() * 3, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
}
// Grain rubbed out of what is painted (cloth shows through thin paint)
function rubOut(g, n, rnd, r = 0.0035, a = 0.35) {
  g.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < n; k++) { g.globalAlpha = a * rnd(); g.beginPath(); g.ellipse(rnd(), rnd(), r * (0.4 + rnd()), r * (0.4 + 2 * rnd()), rnd() * 3, 0, TAU); g.fill(); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
const hole = (g, f) => { g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.beginPath(); f(g); g.fill(); g.globalCompositeOperation = 'source-over'; };
// The clothes' picture: the front of a person on its left half, the back on its right one, each a person standing with the
// arms down, 0..1 both ways (paintUV puts the body on it): neck at 0.14 from the top, hips at 0.52, knees 0.74, ankles 0.95;
// shoulders at 0.5 ± 0.13, the arms two straight lines from (0.19, 0.2) to (0.3, 0.6) off the middle
const ARM_P = t => [lerp(0.19, 0.3, t), lerp(0.2, 0.6, t)];
function both(g, f) { for (const b of [0, 1]) { g.save(); g.translate(b * 0.5, 0); g.scale(0.5, 1); f(g, b); g.restore(); } }
function bones(g) {
  const rnd = seeded(77), W = '#e2dac6', o = { sx: 1.6, dry: 0.35 };   // (a half is narrow: its strokes look round on the body with sx)
  both(g, (q, back) => {
    const S = (pts, r) => { for (const s of [1, -1]) brush(q, pts.map(([x, y]) => [0.5 + s * x, y]), r, W, rnd, o); };
    if (!back) {
      S([[0.012, 0.185], [0.06, 0.172], [0.125, 0.168]], 0.0075);   // the collar bones
      brush(q, [[0.5, 0.185], [0.5, 0.29]], 0.012, W, rnd, o);      // the breastbone
      for (let k = 0; k < 6; k++) { const y = 0.2 + k * 0.026, w = 0.075 + 0.028 * Math.sin((k + 1) / 7 * Math.PI); S([[0.022, y + 0.006], [w * 0.6, y - 0.004], [w, y + 0.012], [w + 0.006, y + 0.026]], 0.0062); }
      for (let k = 0; k < 5; k++) brush(q, [[0.485, 0.365 + k * 0.026], [0.515, 0.365 + k * 0.026]], 0.0085, W, rnd, o);   // the spine below
    } else {
      for (let k = 0; k < 13; k++) brush(q, [[0.486, 0.17 + k * 0.0255], [0.514, 0.17 + k * 0.0255]], 0.0078, W, rnd, o);
      S([[0.05, 0.2], [0.1, 0.19], [0.085, 0.25], [0.052, 0.21]], 0.009);   // the shoulder blades
      for (let k = 0; k < 5; k++) { const y = 0.255 + k * 0.026; S([[0.026, y], [0.085, y + 0.004], [0.105, y + 0.02]], 0.0058); }
    }
    S([[0.02, 0.515], [0.06, 0.495], [0.092, 0.505], [0.075, 0.545], [0.03, 0.56], [0.01, 0.55]], 0.0105);   // the hips
    const A = (a, b, off, r) => S([a, (a + b) / 2, b].map(t => { const [x, y] = ARM_P(t); return [x + off, y]; }), r);
    A(0.05, 0.46, 0, 0.0085); A(0.055, 0.07, 0, 0.0135); A(0.45, 0.47, 0, 0.013);
    A(0.55, 0.93, 0.014, 0.0062); A(0.55, 0.93, -0.014, 0.0062);
    S([[0.088, 0.565], [0.074, 0.7]], 0.0105); S([[0.094, 0.562], [0.096, 0.566]], 0.014); S([[0.064, 0.712], [0.086, 0.712]], 0.0115);
    if (!back) S([[0.074, 0.742], [0.076, 0.744]], 0.012);
    S([[0.064, 0.775], [0.086, 0.775]], 0.0105); S([[0.07, 0.785], [0.062, 0.93]], 0.0085); S([[0.094, 0.79], [0.088, 0.925]], 0.0045);
  });
  rubOut(g, 2600, rnd, 0.003, 0.5);
}
function stripes(g) {
  const rnd = seeded(5);
  g.fillStyle = '#2a3348';
  // (across the body, and across each arm: the arm's line runs down the picture too)
  for (let y = 0.16; y < 0.66; y += 0.031) for (let x = 0; x < 1; x += 0.02) { g.globalAlpha = 0.97 + 0.03 * rnd(); g.fillRect(x, y + 0.0012 * Math.sin(x * 40 + y * 90), 0.0215, 0.0145); }
  g.globalAlpha = 1;
}
// (a farmer's checked shirt: dark bands both ways over its own colour, darker where they cross, and a thin pale thread)
function checks(g) {
  const B = 0.052, W = 0.022;
  g.fillStyle = '#1c1a20';
  for (let k = 0; k < 1; k += B) { g.globalAlpha = 0.42; g.fillRect(0, k, 1, W); g.fillRect(k * 0.5, 0, W * 0.5, 1); g.fillRect(0.5 + k * 0.5, 0, W * 0.5, 1); }
  g.fillStyle = '#e8dcc0'; g.globalAlpha = 0.5;
  for (let k = B * 0.72; k < 1; k += B) { g.fillRect(0, k, 1, 0.0025); g.fillRect(k * 0.5, 0, 0.00125, 1); g.fillRect(0.5 + k * 0.5, 0, 0.00125, 1); }
  g.globalAlpha = 1;
}
function patches(g) {
  const rnd = seeded(31);
  const patch = (x, y, w, h, a, c, c2) => {
    g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.fillRect(-w / 2, -h / 2, w, h);
    if (c2) { g.globalAlpha = 0.6; g.fillStyle = c2; for (let k = -2; k <= 2; k++) { g.fillRect(-w / 2, k * h / 5 - h / 26, w, h / 13); g.fillRect(k * w / 5 - w / 26, -h / 2, w / 13, h); } g.globalAlpha = 1; }
    // (sewn on with big stitches of twine)
    g.strokeStyle = '#d8c69a'; g.lineWidth = 0.0024; g.beginPath();
    const n = 6;
    for (let k = 0; k <= n; k++) for (const s of [-1, 1]) {
      const u = -0.5 + k / n, j = () => (rnd() - 0.5) * 0.002;
      g.moveTo(u * w + j(), s * h / 2 - s * 0.007); g.lineTo(u * w + j(), s * h / 2 + s * 0.005);
      g.moveTo(s * w / 2 - s * 0.004, u * h + j()); g.lineTo(s * w / 2 + s * 0.003, u * h + j());
    }
    g.stroke(); g.restore();
  };
  // (front: x 0..0.5; back: 0.5..1)
  patch(0.278, 0.27, 0.052, 0.075, 0.12, '#5a6a72', '#39464e'); patch(0.215, 0.42, 0.045, 0.06, -0.15, '#8e7a4a', null);
  patch(0.283, 0.735, 0.04, 0.085, 0.06, '#7a3f34', '#5a2c26'); patch(0.212, 0.66, 0.036, 0.06, -0.1, '#6a6a52', null);
  patch(0.372, 0.4, 0.034, 0.06, -0.12, '#8e7a4a', '#6a5a34'); patch(0.122, 0.31, 0.034, 0.055, 0.2, '#4e5a48', null);
  patch(0.79, 0.32, 0.06, 0.08, -0.08, '#7a3f34', '#5a2c26'); patch(0.72, 0.56, 0.045, 0.06, 0.1, '#5a6a72', null); patch(0.79, 0.8, 0.036, 0.06, 0, '#8e7a4a', null);
}
// (a mask's or a sheet's: what is at half alpha is its own colour, over it paint, under a quarter a hole cut in it)
const base = (g, shade = null, rnd = null) => {
  g.fillStyle = 'rgba(128,128,128,0.5)'; g.fillRect(0, 0, 1, 1);
  if (shade) for (let k = 0; k < shade[0]; k++) { g.globalAlpha = shade[2] * rnd(); g.fillStyle = shade[1][Math.floor(rnd() * shade[1].length)]; g.beginPath(); const r = shade[3]; g.ellipse(rnd(), rnd(), r * (0.3 + rnd()), r * (0.6 + rnd()), rnd() * 3, 0, TAU); g.fill(); }
  g.globalAlpha = 1;
};
const EYE_U = 0.17, EYE_V = 0.4;   // (a mask's eyes: how far from the middle, how far from the top; maskUV puts every face's there)
// A hole cut with scissors: an ellipse with a few flat sides
const cut = (x, y, rx, ry, rnd, tilt = 0) => q => { const n = 11, p0 = rnd() * TAU; for (let k = 0; k <= n; k++) { const a = p0 + TAU * (k % n) / n, j = 1 + 0.08 * Math.sin(k * 5.3 + x * 40), cx = Math.cos(a) * rx * j, cy = Math.sin(a) * ry * j; q[k ? 'lineTo' : 'moveTo'](x + cx * Math.cos(tilt) - cy * Math.sin(tilt), y + cx * Math.sin(tilt) + cy * Math.cos(tilt)); } };
function ghostPic(kid) {
  return g => {
    const rnd = seeded(kid ? 9 : 3);
    base(g);
    // (the sheet's own hem: two faded blue lines woven near it)
    g.globalAlpha = 0.5; g.fillStyle = '#8a9ab0'; g.fillRect(0, 0.955, 1, 0.006); g.fillRect(0, 0.97, 1, 0.003);
    g.globalAlpha = 1;
    const Y = SHEET_EYE;
    // (a thin line of charcoal round the holes, to cut them by)
    for (const s of [-1, 1]) {
      g.globalAlpha = 0.45; brush(g, Array.from({ length: 13 }, (_, k) => [0.5 + s * 0.05 + Math.cos(k / 12 * TAU) * 0.036, Y + Math.sin(k / 12 * TAU) * 0.05]), 0.0035, '#4a463e', rnd, { dry: 0.8 });
      hole(g, cut(0.5 + s * 0.05, Y, 0.028, 0.038, rnd, 0));
    }
    if (kid) {   // (a smile and two cheeks, with charcoal and beetroot)
      brush(g, Array.from({ length: 9 }, (_, k) => { const t = k / 8 * 2 - 1; return [0.5 + t * 0.05, Y + 0.145 - 0.035 * t * t]; }), 0.005, '#3a3631', rnd, { dry: 0.6 });
      for (const s of [-1, 1]) { g.globalAlpha = 0.3; g.fillStyle = '#c0605a'; g.beginPath(); g.ellipse(0.5 + s * 0.088, Y + 0.085, 0.02, 0.026, 0, 0, TAU); g.fill(); }
    }
    g.globalAlpha = 1;
  };
}
const SHEET_EYE = 0.3;   // (from the top of the sheet's picture)
function skullPic(g) {
  const rnd = seeded(19), X = s => 0.5 + s * EYE_U, Y = EYE_V;
  base(g, [260, ['#c8b998', '#f2ecdc', '#a89a7c'], 0.16, 0.05], rnd);
  // (papier-mâché: the edges of the strips, under the paint)
  g.strokeStyle = '#8f8264'; g.lineWidth = 0.002;
  for (let k = 0; k < 46; k++) { g.globalAlpha = 0.1 + 0.16 * rnd(); const x = rnd(), y = rnd(), a = rnd() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 0.14, y + Math.sin(a) * 0.14); g.stroke(); }
  g.globalAlpha = 1;
  for (const s of [-1, 1]) {
    // (the sockets, painted black with a soft edge, wider than the holes)
    for (let k = 6; k >= 0; k--) { g.globalAlpha = k ? 0.22 : 1; g.fillStyle = k > 2 ? '#5a4a38' : '#1a1512'; g.beginPath(); g.ellipse(X(s), Y + 0.016, 0.108 + k * 0.005, 0.1 + k * 0.005, s * -0.25, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    g.fillStyle = '#1a1512'; g.beginPath(); g.moveTo(0.5 + s * 0.007, Y + 0.12); g.quadraticCurveTo(0.5 + s * 0.078, Y + 0.2, 0.5 + s * 0.056, Y + 0.25); g.quadraticCurveTo(0.5 + s * 0.026, Y + 0.262, 0.5 + s * 0.007, Y + 0.222); g.fill();
    // (the hollow of the cheeks, a wash)
    g.globalAlpha = 0.1; g.fillStyle = '#4a3a2a'; for (let k = 0; k < 7; k++) { g.beginPath(); g.ellipse(0.5 + s * 0.27, Y + 0.3, 0.05 + k * 0.01, 0.09 + k * 0.012, s * 0.3, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
  }
  // (the teeth: a long line and short ones across)
  brush(g, Array.from({ length: 15 }, (_, k) => { const t = k / 14 * 2 - 1; return [0.5 + t * 0.19, Y + 0.385 - 0.028 * t * t]; }), 0.0055, '#241c16', rnd, { dry: 0.3 });
  for (let k = -5; k <= 5; k++) { const x = 0.5 + k * 0.033, y = Y + 0.385 - 0.028 * (k / 5.7) ** 2; brush(g, [[x, y - 0.038 + Math.abs(k) * 0.002], [x + 0.001, y + 0.036 - Math.abs(k) * 0.002]], 0.0034, '#3a2e24', rnd, { dry: 0.5 }); }
  brush(g, [[0.36, 0.05], [0.4, 0.1], [0.385, 0.15], [0.42, 0.19]], 0.0022, '#6a5a44', rnd, { dry: 0.5 });
  for (const s of [-1, 1]) hole(g, cut(X(s), Y + 0.006, 0.046, 0.034, rnd));
}
function beastPic(hare) {
  return g => {
    const rnd = seeded(hare ? 23 : 41), X = s => 0.5 + s * EYE_U, Y = EYE_V;
    base(g);
    // (the fur, stroke by stroke from the nose out)
    for (let k = 0; k < 1500; k++) {
      const x = rnd(), y = rnd(), a = Math.atan2(y - (Y + 0.2), x - 0.5) + (rnd() - 0.5) * 0.5, l = 0.02 + 0.025 * rnd();
      g.globalAlpha = 0.28 * rnd(); g.strokeStyle = rnd() < 0.5 ? '#3a2416' : '#e8c79a'; g.lineWidth = 0.003;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    g.globalAlpha = 1;
    // (cream cheeks and muzzle's sides)
    for (const s of [-1, 1]) for (let k = 0; k < 420; k++) { const t = rnd(), x = 0.5 + s * (0.03 + 0.47 * t), y = lerp(Y + 0.33 - 0.1 * Math.sin(t * 2.6), 1, rnd()); brush(g, [[x, y], [x + s * 0.025, y + 0.03]], 0.011, hare ? '#d8c6a8' : '#e6d8bc', rnd, { dry: 0.6 }); }
    // (round the eyes, and up to the ears on the fox)
    for (const s of [-1, 1]) {
      brush(g, Array.from({ length: 13 }, (_, k) => [X(s) + Math.cos(k / 12 * TAU) * 0.062, Y + Math.sin(k / 12 * TAU) * 0.044 - Math.cos(k / 12 * TAU) * s * 0.012]), 0.0085, hare ? '#5a4632' : '#2a1c14', rnd, { dry: 0.4 });
      if (!hare) brush(g, [[0.5 + s * 0.1, Y + 0.05], [0.5 + s * 0.055, Y + 0.17], [0.5 + s * 0.045, Y + 0.28]], 0.009, '#4a2c1a', rnd, { dry: 0.7 });
    }
    // (the nose)
    g.fillStyle = hare ? '#a8645a' : '#1c1614'; g.beginPath(); g.ellipse(0.5, Y + 0.265, 0.045, 0.034, 0, 0, TAU); g.fill();
    brush(g, [[0.5, Y + 0.3], [0.5, Y + 0.4]], 0.004, '#2a1c14', rnd);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { g.fillStyle = '#2a1c14'; g.beginPath(); g.arc(0.5 + s * (0.08 + 0.024 * k), Y + 0.33 + 0.018 * (k % 2), 0.0048, 0, TAU); g.fill(); }
    for (const s of [-1, 1]) hole(g, cut(X(s), Y, 0.05, 0.034, rnd, s * -0.2));
  };
}
function sackPic(g) {
  const rnd = seeded(51), X = s => 0.5 + s * EYE_U, Y = EYE_V;
  base(g, [160, ['#6a5230', '#d0b27c'], 0.16, 0.06], rnd);
  // (coarse threads)
  for (let k = 0; k < 170; k++) { g.globalAlpha = 0.1 + 0.16 * rnd(); g.fillStyle = k % 2 ? '#5e4828' : '#dcc292'; const p = k / 170; g.fillRect(p, 0, 0.0016, 1); g.fillRect(0, p + 0.003, 1, 0.0016); }
  g.globalAlpha = 1;
  const twine = (pts, n, l) => {   // (sewn: a line of twine and stitches across it)
    brush(g, pts, 0.0048, '#2e2218', rnd, { dry: 0.2 });
    for (let k = 0; k <= n; k++) { const t = k / n * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(t)), f = t - i, x = lerp(pts[i][0], pts[i + 1][0], f), y = lerp(pts[i][1], pts[i + 1][1], f), j = (rnd() - 0.5) * 0.012; brush(g, [[x - j, y - l], [x + j, y + l]], 0.0036, '#2e2218', rnd, { dry: 0.2 }); }
  };
  twine(Array.from({ length: 11 }, (_, k) => { const t = k / 10 * 2 - 1; return [0.5 + t * 0.2, Y + 0.375 - 0.06 * t * t]; }), 9, 0.026);
  // (a nose of brown cloth, sewn on)
  g.fillStyle = '#7a4a2c'; g.beginPath(); g.moveTo(0.5, Y + 0.085); g.lineTo(0.553, Y + 0.225); g.lineTo(0.446, Y + 0.22); g.closePath(); g.fill();
  for (const [a, b] of [[[0.5, Y + 0.085], [0.553, Y + 0.225]], [[0.5, Y + 0.085], [0.446, Y + 0.22]]]) for (let k = 0; k < 4; k++) { const t = (k + 0.5) / 4, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t); brush(g, [[x - 0.012, y], [x + 0.012, y + 0.004]], 0.003, '#2e2218', rnd); }
  for (const s of [-1, 1]) { brush(g, Array.from({ length: 11 }, (_, k) => [X(s) + Math.cos(k / 10 * TAU) * 0.062, Y + Math.sin(k / 10 * TAU) * 0.05]), 0.005, '#4a3622', rnd, { dry: 0.5 }); hole(g, cut(X(s), Y, 0.052, 0.04, rnd)); }
}
function pumpkinPic(kid) {
  return g => {
    const rnd = seeded(61);
    base(g, [340, ['#8a3e10', '#e8963a', '#6a5a20'], 0.15, 0.035], rnd);
    for (let k = 0; k < 130; k++) { g.globalAlpha = 0.16 * rnd(); g.fillStyle = rnd() < 0.6 ? '#f0c070' : '#4a3014'; g.beginPath(); g.ellipse(rnd(), rnd(), 0.002 + 0.004 * rnd(), 0.004 + 0.012 * rnd(), 0, 0, TAU); g.fill(); }
    g.globalAlpha = 1;
    // (a cut with a knife: the pale flesh shows at its edge)
    const carve = (f, w = 0.013) => { g.strokeStyle = '#dca858'; g.lineWidth = w * 2; g.lineJoin = 'round'; g.beginPath(); f(g); g.stroke(); hole(g, f); };
    const Y = 0.5;
    if (kid) { carve(cut(0.5, Y + 0.01, 0.235, 0.335, rnd)); return; }   // (open for the whole face)
    g.translate(0.5, Y + 0.06); g.scale(1.28, 1.22); g.translate(-0.5, -Y - 0.06);
    for (const s of [-1, 1]) carve(q => { q.moveTo(0.5 + s * 0.062, Y + 0.035); q.lineTo(0.5 + s * 0.172, Y + 0.02); q.lineTo(0.5 + s * 0.128, Y - 0.115); q.closePath(); });
    carve(q => { q.moveTo(0.5, Y + 0.07); q.lineTo(0.53, Y + 0.145); q.lineTo(0.472, Y + 0.14); q.closePath(); });
    carve(q => { q.moveTo(0.315, Y + 0.185); q.lineTo(0.4, Y + 0.232); q.lineTo(0.418, Y + 0.202); q.lineTo(0.452, Y + 0.25); q.lineTo(0.548, Y + 0.25); q.lineTo(0.566, Y + 0.205); q.lineTo(0.604, Y + 0.232); q.lineTo(0.69, Y + 0.18); q.lineTo(0.64, Y + 0.3); q.lineTo(0.575, Y + 0.335); q.lineTo(0.552, Y + 0.298); q.lineTo(0.508, Y + 0.302); q.lineTo(0.49, Y + 0.345); q.lineTo(0.41, Y + 0.33); q.lineTo(0.355, Y + 0.285); q.closePath(); });
  };
}
function dotsPic(g) { base(g); g.fillStyle = '#e8dcc4'; for (const [x, y] of [[0.25, 0.25], [0.75, 0.75]]) { g.beginPath(); g.arc(x, y, 0.105, 0, TAU); g.fill(); } }
const PICS = {
  bones: [1024, 1024, bones], stripes: [512, 512, stripes], patches: [1024, 1024, patches], checks: [512, 512, checks],
  ghost: [512, 512, ghostPic(false)], ghost_kid: [512, 512, ghostPic(true)], skull: [512, 512, skullPic], fox: [512, 512, beastPic(false)], hare: [512, 512, beastPic(true)],
  sack: [512, 512, sackPic], pumpkin: [512, 512, pumpkinPic(false)], pumpkin_kid: [512, 512, pumpkinPic(true)], dots: [64, 64, dotsPic, true],
};

// ---- Building ----
// (Build with the picture's place of each vertex, and its own bones: BONES numbers, none: the head)
class Piece extends Build {
  constructor() { super(); this.pu = []; this.sk = null; }
  vert(p, u, w, part = 0, edge = 255, ao = 1, pu = 0.004, pv = 0.004) { this.pu.push(pu, pv, 1); return super.vert(p, u, w, part, edge, ao); }
  piece(name, kind, o = {}) { return { ...this.done(name, kind), puv: Float32Array.from(this.pu), skin: this.sk, ...o }; }
}
// How far out the body goes round a line up its middle (0, cz): rows of 0.2 dm, NA directions (a 0: its front); who: the
// skin's vertex farthest out there. arms: the arms too
const NA = 48, DY = 0.2;
function hull(D, v, fitted, cz, arms) {
  const nb = D.head.nbody, idx = new Uint8Array(4), w = new Float32Array(4), ARM = new Set(['handL', 'handR', 'foreL', 'foreR', 'armL', 'armR'].map(b => BONES.indexOf(b)));
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < nb; i++) { const y = v[i * 3 + 1]; if (y < lo) lo = y; if (y > hi) hi = y; }
  const NR = Math.ceil((hi - lo) / DY) + 2, R = new Float32Array(NR * NA), who = new Int32Array(NR * NA).fill(-1);
  const add = (x, y, z, i, most) => {
    const r = Math.hypot(x, z - cz), row = Math.round((y - lo) / DY), c = ((Math.round(Math.atan2(x, z - cz) / TAU * NA) % NA) + NA) % NA, o = row * NA + c;
    if (row < 0 || row >= NR || r <= R[o] || (i < 0 && r > R[o] + most)) return;
    R[o] = r; if (i >= 0) who[o] = i;
  };
  for (let i = 0; i < nb; i++) {
    if (!arms) { baseSkin(D, i, idx, w, 0); let a = 0; for (let k = 0; k < 4; k++) if (ARM.has(idx[k])) a += w[k]; if (a > 0.3) continue; }
    add(v[i * 3], v[i * 3 + 1], v[i * 3 + 2], i, 0);
  }
  // (holes: the nearest round the ring, then the row below)
  const fill = () => {
    for (let r = 0; r < NR; r++) for (let c = 0; c < NA; c++) if (who[r * NA + c] < 0) for (let s = 1; s <= NA / 2; s++) {
      const a = r * NA + (c + s) % NA, b = r * NA + (c + NA - s) % NA, q = who[a] >= 0 ? a : who[b] >= 0 ? b : -1;
      if (q >= 0) { R[r * NA + c] = R[q]; who[r * NA + c] = -2 - who[q]; break; }
    }
    for (let o = 0; o < who.length; o++) if (who[o] < -1) who[o] = -2 - who[o];
    for (let r = 1; r < NR; r++) for (let c = 0; c < NA; c++) if (who[r * NA + c] < 0) { R[r * NA + c] = R[(r - 1) * NA + c]; who[r * NA + c] = who[(r - 1) * NA + c]; }
  };
  fill();
  // (the clothes over it: out to 0.5 dm over the skin there, not a sleeve beside the waist)
  for (const f of fitted) if (f.kind === 'garment') for (let i = 0; i < f.v.length; i += 3) add(f.v[i], f.v[i + 1], f.v[i + 2], -1, arms ? 1.2 : 0.5);
  const rowsAt = (a, y) => {
    const q = clamp((y - lo) / DY, 0, NR - 1.001), r = Math.floor(q), f = q - r, c = ((a / TAU * NA) % NA + NA) % NA, c0 = Math.floor(c), k = c - c0, g = (i, j) => R[i * NA + (j % NA)];
    return lerp(lerp(g(r, c0), g(r, c0 + 1), k), lerp(g(r + 1, c0), g(r + 1, c0 + 1), k), f);
  };
  return { lo, hi, cz, at: rowsAt, who: (a, y) => who[clamp(Math.round((y - lo) / DY), 0, NR - 1) * NA + ((Math.round(a / TAU * NA) % NA) + NA) % NA] };
}
// Cloth hung round the body: columns (angles A), each a line from its top to its hem along the hull and never back in under
// what it hangs from, cut into rows alike long, with folds that grow as it hangs. Its bones: the body's there, softened
//   top(a), hem(a): heights; ease: how far over the body; flare: how much wider at the hem; fold: how deep; rise: rows added
//   on top (a standing collar: [dr, dy] from the top's); closed: all round; part, ao
function drape(D, H, A, { top, hem, ease = 0.1, flare = 0, fold = 0.1, foldK = 7, rows = 24, closed = false, part = 0, inset = 0, rise = [], neckY, headY = Infinity, puv = null, seed = 0, taut = 0, crown = false }) {
  const B = new Piece(), nc = A.length, ST = 0.06, cols = [];
  for (const a of A) {
    const t = top(a), h = hem(a), pts = [];
    let r = crown ? 0.02 : 0;
    for (let y = t; y > h; y -= ST) {
      // (a fold's mouth, a little above: the widest of what is near under it)
      // (and a centimetre lower: on a shoulder or the crown, which lie almost flat, the measure of one height falls short)
      const body = y - 0.1 > H.hi ? 0 : Math.max(H.at(a, Math.min(y, H.hi)), H.at(a, y - 0.1)) + ease;
      const drop = clamp((t - y) / (t - h), 0, 1);
      r = Math.max(body, Math.min(r, body + 2.6)) + ST * flare * drop;
      if (crown) { const d = t - y; if (d < 0.55) r = Math.min(r, Math.max(body, 0.02 + 1.3 * Math.sqrt(1.8 * d))); if (!d) r = 0.02; }   // (round over the crown)
      pts.push([r, y]);
    }
    pts.push([r, h]);
    cols.push(pts);
  }
  // (taut between one column and the next, and along each: cloth does not follow every hollow)
  const at = (c, y) => { const p = cols[c], k = clamp(Math.round((p[0][1] - y) / ST), 0, p.length - 1); return p[k][0]; };
  for (let pass = 0; pass < 3; pass++) {
    const next = cols.map((p, c) => p.map(([r, y], k) => {
      const l = closed ? (c + nc - 1) % nc : Math.max(0, c - 1), q = closed ? (c + 1) % nc : Math.min(nc - 1, c + 1);
      const m = (at(l, y) + at(q, y)) / 2, up = p[Math.max(0, k - 3)][0], dn = p[Math.min(p.length - 1, k + 3)][0];
      if (crown && !k) return r;   // (its middle, on the crown: no hole)
      return Math.max(crown && k < 3 ? r : r * 0.995, lerp(r, m, 0.6), lerp(r, (up + dn) / 2, taut));
    }));
    cols.forEach((p, c) => p.forEach((q, k) => { q[0] = next[c][k]; }));
  }
  const nb = BONES.length, W = [], rings = [], idx = new Uint8Array(4), w4 = new Float32Array(4), hand = { [BONES.indexOf('handL')]: BONES.indexOf('foreL'), [BONES.indexOf('handR')]: BONES.indexOf('foreR') }, toe = { [BONES.indexOf('toeL')]: BONES.indexOf('shinL'), [BONES.indexOf('toeR')]: BONES.indexOf('shinR'), [BONES.indexOf('footL')]: BONES.indexOf('shinL'), [BONES.indexOf('footR')]: BONES.indexOf('shinR') };
  const N = rows + 1 + rise.length;
  for (let k = 0; k < N; k++) rings.push([]);
  A.forEach((a, c) => {
    const p = cols[c], len = [0];
    for (let k = 1; k < p.length; k++) len.push(len[k - 1] + Math.hypot(p[k][0] - p[k - 1][0], p[k][1] - p[k - 1][1]));
    const L = len[len.length - 1], lines = [];
    for (let j = rise.length - 1; j >= 0; j--) lines.push([p[0][0] + rise[j][0], p[0][1] + rise[j][1] * (rise[j][2]?.(a) ?? 1), 0, 0]);
    let k = 0;
    for (let r = 0; r <= rows; r++) {
      const s = L * r / rows;
      while (k < p.length - 2 && len[k + 1] < s) k++;
      const f = clamp((s - len[k]) / (len[k + 1] - len[k] || 1), 0, 1);
      // (where it lies on the shoulders, ease is height: up by how flat it lies there)
      const i0 = Math.max(0, k - 3), i1 = Math.min(p.length - 1, k + 4), dr = p[i1][0] - p[i0][0], flat = dr > 0 ? dr / Math.hypot(dr, p[i1][1] - p[i0][1]) : 0;
      lines.push([lerp(p[k][0], p[k + 1][0], f), lerp(p[k][1], p[k + 1][1], f) + (crown ? 0 : (ease + 0.1) * flat), s, r / rows, flat]);
    }
    lines.forEach(([r0, y, s, t, flat = 0], ring) => {
      // (the folds: from where it leaves the shoulders)
      const g = fold * ss(0.12, 1, t), n = 0.5 + 0.5 * Math.sin(a * foldK + seed + 0.7 * wave(a, 2, seed)) * 0.7 + 0.3 * 0.5 * wave(a, Math.round(foldK * 1.7), 2.1 + seed + t), r = Math.max(0.02, r0 + g * n - inset * (1 - flat * 0.6));
      const edge = ring < rise.length ? 255 : Math.min((L - s) * 100, closed ? 255 : Math.min(Math.abs(a - A[0]), Math.abs(A[nc - 1] - a)) * r * 100);
      const P = [Math.sin(a) * r, y - inset * flat, H.cz + Math.cos(a) * r], pu = puv ? puv(a, y) : null;
      rings[ring].push(B.vert(P, a * Math.max(1.2, r0) * 0.1, (s + 1) * 0.1, part, edge, lerp(1, 0.68 + 0.32 * n, ss(0.1, 0.8, t)), pu ? pu[0] : undefined, pu ? pu[1] : undefined));
      const o = new Float32Array(nb), hk = ss(neckY + 0.1, neckY + 0.6, Math.min(y, headY));
      if (hk > 0) o[BONES.indexOf('head')] += hk;
      const i = H.who(a, Math.min(y, p[0][1]));
      if (hk < 1 && i >= 0) { baseSkin(D, i, idx, w4, 0); for (let q = 0; q < 4; q++) o[hand[idx[q]] ?? toe[idx[q]] ?? idx[q]] += w4[q] * (1 - hk); } else if (hk < 1) o[BONES.indexOf('torso')] += 1 - hk;
      W.push(o);   // (in the order of the vertices: column by column)
    });
  });
  const id = (c, r) => c * N + r;
  for (let pass = 0; pass < 6; pass++) {
    const next = W.map(o => o.slice());
    for (let c = 0; c < nc; c++) for (let r = 0; r < N; r++) {
      const o = next[id(c, r)], near = [id(c, Math.max(0, r - 1)), id(c, Math.min(N - 1, r + 1)), closed ? id((c + nc - 1) % nc, r) : id(Math.max(0, c - 1), r), closed ? id((c + 1) % nc, r) : id(Math.min(nc - 1, c + 1), r)];
      for (let b = 0; b < nb; b++) { let s = 0; for (const q of near) s += W[q][b]; o[b] = 0.4 * W[id(c, r)][b] + 0.15 * s; }
    }
    for (let k = 0; k < W.length; k++) W[k] = next[k];
  }
  B.sk = top4(W);
  for (let r = 0; r + 1 < N; r++) for (let c = 0; c < (closed ? nc : nc - 1); c++) {
    const c2 = (c + 1) % nc, a = rings[r][c], b = rings[r][c2], d = rings[r + 1][c], e = rings[r + 1][c2];
    if (inset) B.ix.push(a, b, d, b, e, d); else B.ix.push(a, d, b, b, d, e);
  }
  return { B, rings, cols, at };
}
// (two lots of bones, one after the other)
function joinSkin(a, W) {
  const b = top4(W), j = (p, q, T) => { const r = new T(p.length + q.length); r.set(p); r.set(q, p.length); return r; };
  return { idx: j(a.idx, b.idx, Uint8Array), w: j(a.w, b.w, Float32Array) };
}
function top4(W) {
  const idx = new Uint8Array(W.length * 4), w = new Float32Array(W.length * 4);
  W.forEach((o, i) => {
    let sum = 0;
    for (let j = 0; j < 4; j++) { let b = 0; for (let q = 1; q < o.length; q++) if (o[q] > o[b]) b = q; idx[i * 4 + j] = b; w[i * 4 + j] = Math.max(0, o[b]); sum += w[i * 4 + j]; o[b] = -1; }
    if (!(sum > 0)) { idx[i * 4] = BONES.indexOf('torso'); w[i * 4] = sum = 1; }
    for (let j = 0; j < 4; j++) w[i * 4 + j] /= sum;
  });
  return { idx, w };
}
// The clothes under a drape, where they stand through it (a seam on a shoulder): in under it. A: its columns; room: dm
function under(S, H, A, fitted, room) {
  const a0 = A[0], a1 = A[A.length - 1], st = (a1 - a0) / (A.length - 1);
  for (const f of fitted) if (f.kind === 'garment') for (let i = 0; i < f.v.length; i += 3) {
    const x = f.v[i], y = f.v[i + 1], z = f.v[i + 2] - H.cz, r = Math.hypot(x, z);
    let a = Math.atan2(x, z); if (a < a0) a += TAU;
    if (a < a0 || a > a1) continue;
    const c = Math.round((a - a0) / st), p = S.cols[c];
    if (y > p[0][1] + 0.1 || y < p[p.length - 1][1] + 0.1) continue;
    const most = S.at(c, y) - room;
    if (r > most && r - most < 0.7 && most > 0.3) { f.v[i] = x * most / r; f.v[i + 2] = H.cz + z * most / r; }
  }
}
const round = (n, a0 = -Math.PI, a1 = Math.PI) => Array.from({ length: n }, (_, k) => a0 + (a1 - a0) * k / n);
const arc = (n, a0, a1) => Array.from({ length: n + 1 }, (_, k) => a0 + (a1 - a0) * k / n);

// ---- The head: its surface round a line through its middle, for what is worn close over the face ----
function headOf(D, v) {
  const le = joint(D, v, 'joint-l-eye'), re = joint(D, v, 'joint-r-eye'), eyeY = (le[1] + re[1]) / 2, neckY = joint(D, v, 'joint-neck')[1], nb = D.head.nbody;
  let zf = -Infinity, zb = Infinity, top = -Infinity, rx = 0;
  for (let i = 0; i < nb; i++) {
    const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
    if (y > top) top = y;
    if (Math.abs(y - eyeY - 0.35) < 0.15) { zf = Math.max(zf, z); zb = Math.min(zb, z); rx = Math.max(rx, Math.abs(x)); }
  }
  const cz = lerp(zb, zf, 0.45), n = 64, dy = 0.12, y0 = eyeY - 1.5, NR = Math.ceil((top - y0) / dy) + 2, R = new Float32Array(NR * n);
  for (let i = 0; i < nb; i++) {
    const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2] - cz, r = Math.round((y - y0) / dy);
    if (r < 0 || r >= NR) continue;
    const o = r * n + ((Math.round(Math.atan2(x, z) / TAU * n) % n) + n) % n, d = Math.hypot(x, z);
    if (d < 2 && d > R[o]) R[o] = d;
  }
  for (let r = 0; r < NR; r++) for (let c = 0; c < n; c++) if (!R[r * n + c]) for (let s = 1; s < 8; s++) { const q = R[r * n + (c + s) % n] || R[r * n + (c + n - s) % n]; if (q) { R[r * n + c] = q; break; } }
  const at = (a, y) => { const q = clamp((y - y0) / dy, 0, NR - 1.001), r = Math.floor(q), f = q - r, c = ((a / TAU * n) % n + n) % n, c0 = Math.floor(c), k = c - c0, g = (i, j) => R[i * n + j % n]; return lerp(lerp(g(r, c0), g(r, c0 + 1), k), lerp(g(r + 1, c0), g(r + 1, c0 + 1), k), f); };
  return { eyeY, neckY, top, cz, zf, zb, rx, at, eyeA: Math.atan2(Math.abs(le[0] - re[0]) / 2, (le[2] + re[2]) / 2 - cz), s: (top - eyeY) / 1.15 };   // (s: the head's size against a grown one's)
}
// A mask of papier-mâché or sacking over the face: columns from -A to A, rows from y1 down to y0 (from the eyes, in heads),
// clear of the face, stiff (its own gentle curve, not the face's), shaped by form(a in eye widths, y from the eyes) out
function mask(F, name, { A = 1.2, y0, y1, gap = 0.1, form = null, soft = 4, rim = null, strap = 0.35, tilt = 0, nc = 34, nr = 26, over = null }) {
  const B = new Piece(), s = F.s, rows = [], P = [];
  for (let r = 0; r <= nr; r++) {
    const row = [];
    for (let c = 0; c <= nc; c++) { const a = lerp(-A, A, c / nc), y = F.eyeY + lerp(y1, y0, r / nr) * s; let m = 0; for (const [da, dy] of [[0, 0], [0.09, 0], [-0.09, 0], [0, 0.1], [0, -0.1]]) m = Math.max(m, F.at(a + da, y + dy * s)); row.push(m); }
    P.push(row);
  }
  for (let pass = 0; pass < soft; pass++) { const q = P.map(r => r.slice()); for (let r = 0; r <= nr; r++) for (let c = 0; c <= nc; c++) { const g = (i, j) => q[clamp(i, 0, nr)][clamp(j, 0, nc)]; P[r][c] = Math.max(q[r][c] * 0.985, (g(r - 1, c) + g(r + 1, c) + g(r, c - 1) + g(r, c + 1)) / 4); } }
  const U = a => { const k = Math.abs(a), e = F.eyeA, u = k <= e ? k / e * EYE_U : EYE_U + (k - e) / (A - e) * (0.5 - EYE_U); return 0.5 + Math.sign(a) * u; };
  const turn = p => {   // (pushed up onto the forehead: turned round a line through the ears)
    if (!tilt) return p;
    const oy = F.eyeY + 0.12 * s, y = (p[1] - oy) * 1.1, z = (p[2] - F.cz) * 1.1, c = Math.cos(tilt), q = Math.sin(tilt);
    return [p[0] * 1.12, oy + y * c + z * q, F.cz + z * c - y * q];
  };
  const layer = (inset, part) => {
    const out = [];
    for (let r = 0; r <= nr; r++) {
      const ring = [], t = r / nr, yr = lerp(y1, y0, t);
      for (let c = 0; c <= nc; c++) {
        const a = lerp(-A, A, c / nc);
        // (its edge: rim(a, t) up or down by a hand's cut)
        const y = F.eyeY + (yr + (rim ? rim(a, t) : 0)) * s, R = P[r][c] + gap + (form ? form(a / F.eyeA, yr) * s : 0) - inset;
        const edge = Math.min(Math.min(t, 1 - t) * (y1 - y0) * 100, (A - Math.abs(a)) * R * 100);
        ring.push(B.vert(turn([Math.sin(a) * R, y, F.cz + Math.cos(a) * R]), a * 0.1, yr * 0.1, part, 60 + edge, 1, U(a), 1 - (yr > 0 ? lerp(EYE_V, 0, yr / y1) : lerp(EYE_V, 1, yr / y0))));
      }
      out.push(ring);
    }
    for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++) { const a = out[r][c], b = out[r][c + 1], d = out[r + 1][c], e = out[r + 1][c + 1]; if (inset) B.ix.push(a, b, d, b, e, d); else B.ix.push(a, d, b, b, d, e); }
    return out;
  };
  const skin = layer(0, 0), back = layer(0.05, 1);
  // (the thickness at its edges)
  const seam = (a, b) => { for (let k = 0; k + 1 < a.length; k++) B.ix.push(a[k], a[k + 1], b[k], a[k + 1], b[k + 1], b[k]); };
  seam(skin[0], back[0]); seam(back[nr], skin[nr]); seam(skin.map(r => r[nc]), back.map(r => r[nc])); seam(back.map(r => r[0]), skin.map(r => r[0]));
  // (the tape that ties it behind)
  if (strap !== null) {
    const y = F.eyeY + strap * s, ring = [];
    for (let k = 0; k <= 22; k++) {
      const a = A * 0.97 + (TAU - 1.94 * A) * k / 22, R = F.at(a, y) + 0.07 + (over ? over(a, y) : 0);
      ring.push([0.07, -0.07].map(d => B.vert(turn([Math.sin(a) * R, y + d, F.cz + Math.cos(a) * R]), a * 0.1, d * 0.1, 1, 255, 1)));
    }
    for (let k = 0; k < 22; k++) B.ix.push(ring[k][0], ring[k][1], ring[k + 1][0], ring[k + 1][0], ring[k][1], ring[k + 1][1]);
  }
  return { B, U, P, turn };
}
// The hair under a mask (and nobody's fringe through it): pulled in to the face where the mask is
function tuck(F, fitted, A, y0, y1, room) {
  for (const f of fitted) if (f.kind === 'ownhair') for (let i = 0; i < f.v.length; i += 3) {
    const x = f.v[i], y = f.v[i + 1], z = f.v[i + 2] - F.cz, a = Math.atan2(x, z), w = ss(A + 0.25, A, Math.abs(a)) * ss(y0 - 0.2, y0, (y - F.eyeY) / F.s) * ss(y1 + 0.25, y1, (y - F.eyeY) / F.s);
    if (w <= 0) continue;
    const r = Math.hypot(x, z), most = F.at(a, y) + room;
    if (r > most) { const k = lerp(1, most / r, w); f.v[i] = x * k; f.v[i + 2] = F.cz + z * k; }
  }
}
// Blades of straw stuck out of a place: from p along d, bending down; flat strips of two bits each
function straws(B, list, rnd, r = 0.022) {
  for (const { p, d, l, sag = 0.3 } of list) {
    const s = new THREE.Vector3(...d).cross(new THREE.Vector3(rnd() - 0.5, 1, rnd() - 0.5)).normalize().multiplyScalar(r), pts = [0, 0.55, 1].map(t => [p[0] + d[0] * l * t, p[1] + d[1] * l * t - sag * l * t * t, p[2] + d[2] * l * t]);
    const part = rnd() < 0.35 ? 1 : 0, q = pts.map((o, k) => [B.vert([o[0] - s.x, o[1] - s.y, o[2] - s.z], 0.01, k * 0.02, part), B.vert([o[0] + s.x, o[1] + s.y, o[2] + s.z], 0.013, k * 0.02, part)]);
    for (let k = 0; k < 2; k++) B.ix.push(q[k][0], q[k + 1][0], q[k][1], q[k][1], q[k + 1][0], q[k + 1][1]);
  }
}

// ---- The hats of headwear.js's frame: a witch's of felt, a pirate's headscarf (F: hatFrame) ----
const ell = (rx, rz, a) => 1 / Math.sqrt((Math.sin(a) / rx) ** 2 + (Math.cos(a) / rz) ** 2);
export function costumeHatFit(F) {
  if (FEAST_HATS[F.kind]) return FEAST_HATS[F.kind](F);
  const B = new Piece(), more = F.kind === 'bandana' ? 0.08 : 0.04, rx = F.rx + F.room + more, rz = F.rz + F.room + more, mr = (rx + rz) / 2, SEG = 36;
  const at = (a, r, h, ox = 0, oz = 0) => world(F, [Math.sin(a) * r + ox, h, F.cz + Math.cos(a) * r + oz]);
  const quads = rings => { for (let k = 0; k + 1 < rings.length; k++) for (let j = 0; j < rings[k].length; j++) { const j2 = (j + 1) % rings[k].length, a = rings[k][j], b = rings[k][j2], d = rings[k + 1][j], e = rings[k + 1][j2]; B.ix.push(a, d, b, b, d, e); } };
  if (F.kind === 'witch') {
    // (the crown, from its tip down: creased where it once folded, its tip fallen back and to a side)
    const H = F.ry + 2.7, rings = [], N = 15;
    for (let k = 0; k <= N; k++) {
      const t = 1 - k / N, h = H * t, bend = Math.max(0, t - 0.45) ** 1.7, ring = [], f = Math.max(0.012, (1 - t) ** 0.95 * (1 + 0.05 * Math.sin(t * 17)) * 0.94 + 0.06 * (1 - t));
      const keep = h < F.ry + F.room ? Math.sqrt(Math.max(0, 1 - (h / (F.ry + F.room + 0.06)) ** 2)) : 0;   // (never inside the skull)
      for (let j = 0; j < SEG; j++) {
        const a = -TAU * 0.5 + TAU * j / SEG, r = ell(rx, rz, a) * Math.max(f, keep) * (1 + 0.022 * Math.sin(a * 3 + t * 9));
        ring.push(B.vert(at(a, r, h - 0.02 - 1.7 * bend, 2.0 * bend, -1.7 * bend), a * mr * 0.1, (H - h) * 0.1, h < 0.42 ? 1 : 0, 255, 0.85 + 0.15 * Math.sin(t * 17 + 1.6)));
      }
      rings.push(ring);
    }
    quads(rings);
    const brim = [];
    for (const [s, d] of [[0, -0.02], [0.3, -0.03], [0.65, -0.07], [0.9, -0.13], [1, -0.17]]) brim.push(Array.from({ length: SEG }, (_, j) => {
      const a = -TAU * 0.5 + TAU * j / SEG, r = ell(rx, rz, a) + 1.02 * s, wob = (0.11 * Math.sin(2 * a + 0.8) + 0.05 * Math.sin(5 * a)) * s * s;
      return B.vert(at(a, r, d + wob), a * (mr + s) * 0.1, (3 + s) * 0.1, 0, (1 - s) * 100, s === 0 ? 0.72 : 1);
    }));
    quads(brim);
    return B.piece('witch', 'hat');
  }
  // (the headscarf: close on the skull, wrinkled towards the knot behind; two ends hanging)
  const ry = F.ry + F.room + 0.08, rings = [], N = 11;
  for (let k = 0; k <= N; k++) {
    const ph = (Math.PI / 2) * (1 - k / N), ring = [];
    for (let j = 0; j < SEG * 2; j++) {
      const a = -TAU * 0.5 + TAU * j / (SEG * 2), back = ss(-0.2, 1, -Math.cos(a)), r = ell(rx, rz, a) * Math.cos(ph) * (1 + 0.012 * Math.sin(a * 21 + ph * 5) * back) + (k === N ? 0.0 : 0.01), h = ry * Math.sin(ph) - 0.14 * back * (k / N) ** 6;
      ring.push(B.vert(at(a, Math.max(0.01, r), h), a * mr * 0.1, ph * mr * 0.1, 0, k === N ? 0 : 255, 1, a * mr * 2.2, ph * mr * 2.2));
    }
    rings.push(ring);
  }
  quads(rings);
  const X = [0, 1, 2].map(d => world(F, [d === 0 ? 1 : 0, d === 1 ? 1 : 0, d === 2 ? 1 : 0]).map((x, k) => x - F.o[k])), mul = (v, k) => v.map(x => x * k), knot = world(F, [0.12, -0.12, F.cz - rz - 0.06]);
  B.blob(knot, mul(X[0], 0.17), mul(X[1], 0.12), mul(X[2], 0.12), 0, 6, 10);
  for (const [sx, l, o] of [[-0.35, 1.05, 0], [0.3, 0.85, 0.05]]) {
    const ends = [];
    for (let k = 0; k <= 7; k++) { const t = k / 7, w = 0.07 + 0.22 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)), x = knot[0] + sx * t + 0.06 * Math.sin(t * 6), y = knot[1] - l * t, z = knot[2] - 0.1 - o - 0.1 * Math.sin(t * 4); ends.push([-1, 0, 1].map(q => B.vert([x + q * w, y, z - (q ? 0 : 0.05)], q * 0.02, t * 0.1, 0, Math.min(1 - Math.abs(q), 1 - t) * 60, 1, q * 0.5, t * 2))); }
    for (let k = 0; k < 7; k++) for (let q = 0; q < 2; q++) B.ix.push(ends[k][q + 1], ends[k + 1][q + 1], ends[k][q], ends[k][q], ends[k + 1][q + 1], ends[k + 1][q]);
  }
  return B.piece('bandana', 'hat', { paint: 'dots', mode: 2 });
}

// ---- The winter lights' hats, on the same frame: a shepherd's headcloth, a king's crown, an angel's halo, a snowman's top
// hat, a reindeer's antlers on a hairband. Home-made: card painted gold, tinsel on a wire, felt stuffed with wool ----
// A tube along points (a cord, a wire, a tine): rings of n round it, rad(t) its radius along it (0 at a tip). Its rings
// carried along the line (no twist); flip: the faces the other way round
function tube(B, pts, rad, { n = 8, part = 0, flip = false, ao = 1 } = {}) {
  const T = new THREE.Vector3(), N = new THREE.Vector3(), S = new THREE.Vector3(), len = [0], rings = [];
  for (let k = 1; k < pts.length; k++) len.push(len[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2]));
  const L = len[len.length - 1] || 1;
  for (let k = 0; k < pts.length; k++) {
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
    T.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    if (!k) N.set(0, 1, 0).cross(T).lengthSq() < 0.01 ? N.set(1, 0, 0) : N.set(0, 1, 0);
    N.addScaledVector(T, -N.dot(T)).normalize(); S.crossVectors(T, N);
    const r = rad(len[k] / L), ring = [];
    for (let j = 0; j < n; j++) { const th = TAU * j / n, c = Math.cos(th) * r, q = Math.sin(th) * r; ring.push(B.vert([pts[k][0] + N.x * c + S.x * q, pts[k][1] + N.y * c + S.y * q, pts[k][2] + N.z * c + S.z * q], th * 0.02, len[k] * 0.1, part, 255, ao)); }
    rings.push(ring);
  }
  for (let k = 0; k + 1 < rings.length; k++) for (let j = 0; j < n; j++) { const j2 = (j + 1) % n, A = rings[k][j], Bq = rings[k][j2], C = rings[k + 1][j], D = rings[k + 1][j2]; if (flip) B.ix.push(A, Bq, C, Bq, D, C); else B.ix.push(A, C, Bq, Bq, C, D); }
  return rings;
}
const FEAST_HATS = {
  // (a length of undyed linen over the head, falling behind and beside the face to the shoulders, held by a cord)
  headcloth(F) {
    const B = new Piece(), rx = F.rx + F.room + 0.05, rz = F.rz + F.room + 0.05, s = F.ry / 1.05, at = (a, r, h) => world(F, [Math.sin(a) * r, h, F.cz + Math.cos(a) * r]);
    const SEG = 40, cap = [], N = 9;
    for (let k = 0; k <= N; k++) {
      const ph = (Math.PI / 2) * (1 - k / N), ring = [];
      for (let j = 0; j < SEG; j++) { const a = -Math.PI + TAU * j / SEG, r = Math.max(0.01, ell(rx, rz, a) * Math.cos(ph) * (1 + 0.015 * Math.sin(a * 13 + ph * 4))); ring.push(B.vert(at(a, r, (F.ry + F.room + 0.06) * Math.sin(ph)), a * 0.1, ph * 0.1, 0, 255, 1)); }
      cap.push(ring);
    }
    for (let k = 0; k < N; k++) for (let j = 0; j < SEG; j++) { const j2 = (j + 1) % SEG; B.ix.push(cap[k][j], cap[k + 1][j], cap[k][j2], cap[k][j2], cap[k + 1][j], cap[k + 1][j2]); }
    // (what hangs: from beside one eye round the back to the other, longer behind; a little out from the jaw and the neck)
    const A0 = 1.0, cols = 36, rows = 9, hang = [];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows, row = [];
      for (let c = 0; c <= cols; c++) {
        const a = A0 + (TAU - 2 * A0) * c / cols, back = ss(A0, Math.PI, Math.min(a, TAU - a)), drop = (1.55 + 0.75 * back) * s, R = ell(rx, rz, a) + 0.02 + (0.12 + 0.22 * back) * t + 0.05 * t * Math.sin(a * 9 + 1.3);
        row.push(B.vert(at(a, R, -drop * t + 0.04 * Math.sin(a * 5) * t), a * R * 0.1, drop * t * 0.1, 0, Math.min((1 - t) * drop * 100, Math.min(c, cols - c) / cols * 900), lerp(1, 0.8, t)));
      }
      hang.push(row);
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) B.ix.push(hang[r][c], hang[r + 1][c], hang[r][c + 1], hang[r][c + 1], hang[r + 1][c], hang[r + 1][c + 1]);
    // (the cord round the head, over the cloth)
    const cord = Array.from({ length: 41 }, (_, i) => { const a = -Math.PI + TAU * i / 40; return at(a, ell(rx, rz, a) + 0.06, 0.22 * s - 0.08 * Math.cos(a)); });
    tube(B, cord, () => 0.055, { n: 6, part: 1 });
    return B.piece('headcloth', 'hat', { c1: '#d6cbb2', c2: '#4a3626' });
  },
  // (a crown of card painted gold, with seven points and a glass bead at the foot of each)
  crown(F) {
    const B = new Piece(), rx = F.rx + F.room + 0.05, rz = F.rz + F.room + 0.05, at = (a, r, h) => world(F, [Math.sin(a) * r, h, F.cz + Math.cos(a) * r]);
    const NP = 7, SEG = NP * 8, H0 = 0.45, H1 = 1.0, top = a => { const x = ((a / TAU * NP + 0.5) % 1 + 1) % 1; return H0 + (H1 - H0) * (1 - Math.abs(2 * x - 1)) ** 1.3; };
    const R = (a, h) => ell(rx, rz, a) * (1 + 0.07 * h), layers = [];
    for (const [d, part] of [[0, 0], [-0.04, 0]]) {
      const rings = [];
      for (const h of [-0.06, 0.04, 0.16, 0.3, 'top']) rings.push(Array.from({ length: SEG }, (_, j) => { const a = -Math.PI + TAU * j / SEG, y = h === 'top' ? top(a) : h; return B.vert(at(a, R(a, y) + d, y), a * 0.12, y * 0.1, part, 255, h === -0.06 ? 0.75 : 1); }));
      for (let k = 0; k + 1 < rings.length; k++) for (let j = 0; j < SEG; j++) { const j2 = (j + 1) % SEG, a = rings[k][j], b = rings[k][j2], c = rings[k + 1][j], e = rings[k + 1][j2]; if (d) B.ix.push(a, b, c, b, e, c); else B.ix.push(a, c, b, b, c, e); }
      layers.push(rings);
    }
    for (const k of [0, 4]) for (let j = 0; j < SEG; j++) { const j2 = (j + 1) % SEG, a = layers[0][k][j], b = layers[0][k][j2], c = layers[1][k][j], e = layers[1][k][j2]; B.ix.push(a, c, b, b, c, e); }
    // (the beads, and a raised band round its foot)
    const band = Array.from({ length: 57 }, (_, i) => { const a = -Math.PI + TAU * i / 56; return at(a, R(a, 0.05) + 0.03, 0.05); });
    tube(B, band, () => 0.045, { n: 6 });
    for (let i = 0; i < NP; i++) { const a = -Math.PI + TAU * (i + 0.5) / NP, p = at(a, R(a, 0.3) + 0.06, 0.3), o = [Math.sin(a), 0, Math.cos(a)], u = [Math.cos(a), 0, -Math.sin(a)]; B.blob(p, u.map(x => x * 0.085), [0, 0.1, 0], o.map(x => x * 0.05), 1, 4, 8); }
    return B.piece('crown', 'hat', { c1: '#c9a23a', c2: '#8a1e2a', leather: true });
  },
  // (a hairband with a wire up from behind, and a ring of gold tinsel on it over the head)
  halo(F) {
    const B = new Piece(), rx = F.rx + F.room + 0.03, rz = F.rz + F.room + 0.03, s = F.ry / 1.05, at = (a, r, h) => world(F, [Math.sin(a) * r, h, F.cz + Math.cos(a) * r]);
    const band = Array.from({ length: 33 }, (_, i) => { const a = 1.2 + (TAU - 2.4) * i / 32; return at(a, ell(rx, rz, a) + 0.03, 0.12); });
    tube(B, band, () => 0.05, { n: 6, part: 1 });
    const c = [0, F.ry + F.room + 0.55 * s, F.cz - 0.3 * s], back = [0, 0.12, F.cz - rz - 0.03];
    tube(B, [back, [0, 0.12 + 0.6 * s, F.cz - rz - 0.18 * s], [0, c[1] - 0.05, c[2] - 0.62 * s]].map(q => world(F, q)), () => 0.022, { n: 5, part: 1 });
    const ring = Array.from({ length: 49 }, (_, i) => { const a = TAU * i / 48, r = 0.72 * s, tilt = -0.28; const x = Math.sin(a) * r, z = Math.cos(a) * r; return world(F, [x, c[1] - z * Math.sin(tilt), c[2] + z * Math.cos(tilt)]); });
    tube(B, ring, t => 0.09 * s * (1 + 0.3 * Math.sin(t * 48 * 7.3) * Math.sin(t * 48 * 3.1)), { n: 7, ao: 1 });
    return B.piece('halo', 'hat', { c1: '#d8b84a', c2: '#e8e2d0', fleece: true });
  },
  // (a felt top hat: a stiff crown a little wider at the top, a ribbon, a brim turned up at the sides)
  tophat(F) {
    const B = new Piece(), rx = F.rx + F.room + 0.04, rz = F.rz + F.room + 0.04, s = F.ry / 1.05, at = (a, r, h) => world(F, [Math.sin(a) * r, h, F.cz + Math.cos(a) * r]), SEG = 36, H = 1.45 * s, rings = [];
    for (const [h, w, part] of [[-0.02, 0, 0], [0.06, 0.01, 1], [0.3 * s, 0.025, 1], [0.32 * s, 0.03, 0], [H * 0.7, 0.07, 0], [H, 0.1, 0]]) rings.push(Array.from({ length: SEG }, (_, j) => { const a = -Math.PI + TAU * j / SEG; return B.vert(at(a, ell(rx, rz, a) + w + (part ? 0.012 : 0), h), a * 0.12, h * 0.1, part); }));
    rings.push(Array.from({ length: SEG }, (_, j) => B.vert(world(F, [0, H, F.cz]), 0, 0, 0)));
    for (let k = 0; k + 1 < rings.length; k++) for (let j = 0; j < SEG; j++) { const j2 = (j + 1) % SEG; B.ix.push(rings[k][j], rings[k + 1][j], rings[k][j2], rings[k][j2], rings[k + 1][j], rings[k + 1][j2]); }
    const brim = [];
    for (const [q, d] of [[0, -0.02], [0.2, -0.035], [0.4, -0.04], [0.5, -0.02]]) brim.push(Array.from({ length: SEG }, (_, j) => { const a = -Math.PI + TAU * j / SEG; return B.vert(at(a, ell(rx, rz, a) + q * s, d + 0.16 * (q / 0.5) ** 2 * Math.sin(a) ** 2), a * 0.12, q * 0.1, 0, (0.5 - q) * 200); }));
    for (let k = 0; k + 1 < brim.length; k++) for (let j = 0; j < SEG; j++) { const j2 = (j + 1) % SEG; B.ix.push(brim[k][j], brim[k][j2], brim[k + 1][j], brim[k][j2], brim[k + 1][j2], brim[k + 1][j]); }
    return B.piece('tophat', 'hat', { c1: '#1e1c1e', c2: '#6a1e22' });
  },
  // (a hairband over the head, two antlers of felt stuffed with wool, each with two tines, and two small ears)
  antlers(F) {
    const B = new Piece(), rx = F.rx + F.room + 0.04, ry = F.ry + F.room + 0.04, s = F.ry / 1.05, cz = F.cz + 0.05;
    const arcP = f => world(F, [Math.sin(f) * rx, Math.cos(f) * ry, cz]);
    tube(B, Array.from({ length: 25 }, (_, i) => arcP(-1.75 + 3.5 * i / 24)), () => 0.06, { n: 6, part: 1 });
    for (const sg of [-1, 1]) {
      const f = sg * 0.62, root = [Math.sin(f) * rx, Math.cos(f) * ry - 0.04, cz], L = (q, d) => world(F, [root[0] + sg * q[0] * s, root[1] + q[1] * s, root[2] + q[2] * s + (d || 0)]);
      const beam = [[0, 0, 0], [0.12, 0.45, -0.04], [0.32, 0.95, -0.12], [0.62, 1.35, -0.2], [0.98, 1.6, -0.24]].map(q => L(q));
      tube(B, beam, t => (0.13 - 0.07 * t) * s, { n: 7 });
      tube(B, [[0.22, 0.72, -0.08], [0.02, 1.08, 0.05], [-0.1, 1.3, 0.1]].map(q => L(q)), t => (0.085 - 0.05 * t) * s, { n: 6 });
      tube(B, [[0.55, 1.28, -0.18], [0.5, 1.68, -0.1], [0.42, 1.9, -0.06]].map(q => L(q)), t => (0.075 - 0.045 * t) * s, { n: 6 });
      const e = sg * 1.12, ear = world(F, [Math.sin(e) * (rx + 0.08), Math.cos(e) * ry * 0.92, cz - 0.05]);
      B.blob(ear, [sg * 0.12 * s, 0.1 * s, 0], [-sg * 0.06 * s, 0.22 * s, 0], [0, 0, 0.05 * s], 1, 5, 8);
    }
    return B.piece('antlers', 'hat', { c1: '#b8996a', c2: '#6a4a2e', fleece: true });
  },
};

// ---- What a costume hangs on the body and the head ----
// Pushed to the fitted list by person.js, once the body stands in its rest pose: { kind: 'hat' (on the head) or 'drape', name,
// v, nv, idx, rmap, uv, att, puv, skin, paint, mode, c1, c2 }. Returns covers(x, y, z) for a sheet (decimetres): the skin in
// it is not drawn
export function costumePieces(D, v, fitted, look, joints) {
  const id = look.costumeOf, kid = !!look.mh?.kid;
  if (!id) return null;
  const F = headOf(D, v), dye = dyeOf(look), k = F.s, out = [], J = joints ? b => { const i = BONES.indexOf(b) * 3; return [joints[i], joints[i + 1], joints[i + 2]]; } : null;
  const hips = J ? J('body') : joint(D, v, 'joint-l-upper-leg'), ankle = (J ? J('footL') : joint(D, v, 'joint-l-ankle'))[1], knee = (J ? J('shinL') : joint(D, v, 'joint-l-knee'))[1], cz = joint(D, v, 'joint-neck')[2] * 0.5 + hips[2] * 0.5;
  const put = (B, name, kind, o) => out.push(B.piece(name, kind, o));
  let covers = null;
  if (id === 'costume_ghost') {
    // (a bed sheet over the head, down to the shins; its middle is a little back so that it falls by the face)
    const H = hull(D, v, fitted, cz, true), hem0 = lerp(ankle, knee, 0.42), eyeA = Math.atan2(0.31 * k, F.zf - cz), topY = F.top + 0.14 * k;
    const U = a => { const q = Math.abs(a), u = q < 2 * eyeA ? q / eyeA * 0.05 : 0.1 + (q - 2 * eyeA) / (Math.PI - 2 * eyeA) * 0.4; return 0.5 + Math.sign(a) * u; };
    const V = y => { const e = (y - F.eyeY) / k; return 1 - (e > 0 ? SHEET_EYE * (1 - Math.min(1, e / 1.2)) : e > -1.6 ? SHEET_EYE + -e / 1.6 * 0.4 : 0.7 + 0.3 * clamp((F.eyeY - 1.6 * k - y) / Math.max(0.1, F.eyeY - 1.6 * k - hem0), 0, 1)); };
    const S = drape(D, H, round(52), { top: () => topY, hem: a => hem0 + 0.22 * wave(a, 2, 0.4) + 0.1 * wave(a, 5, 1), ease: 0.09 * k, flare: 0.05, fold: 0.3 * k, foldK: 8, rows: 38, closed: true, neckY: F.neckY, puv: (a, y) => [U(a), V(y)], taut: 0.5, crown: true });
    // (over the skull, round: the hull's rows there, seen from the neck's line, made steps and corners)
    { const p = S.B.p, cy = F.eyeY + 0.2 * k, ex = F.rx + 0.16 * k, ey = topY + 0.06 * k - cy, zc = (F.zf + F.zb) / 2, ez = (F.zf - F.zb) / 2 + 0.16 * k;
      for (let i = 0; i < p.length; i += 3) { const w = ss(0, 0.45 * k, p[i + 1] - cy); if (w <= 0) continue; const x = p[i], y = p[i + 1] - cy, z = p[i + 2] - zc, q = 1 / Math.hypot(x / ex, y / ey, z / ez); p[i] = lerp(x, x * q, w); p[i + 1] = cy + lerp(y, y * q, w); p[i + 2] = zc + lerp(z, z * q, w); } }
    put(S.B, 'drape_sheet', 'drape', { paint: kid ? 'ghost_kid' : 'ghost', mode: 2, c1: dye, c2: dye });
    under(S, H, round(52), fitted, 0.08);
    const col = a => ((Math.round((a + Math.PI) / TAU * 52) % 52) + 52) % 52;
    covers = (x, y, z) => {
      if (y < hem0 + 0.5) return false;
      // (the face by the holes stays, with its eyes)
      if (Math.abs(y - F.eyeY) < 0.5 * k && z > F.zf - 0.75 * k) return false;
      return Math.hypot(x, z - cz) < S.at(col(Math.atan2(x, z - cz)), y) + 0.25;
    };
  } else if (id === 'costume_scarecrow') {
    const rnd = seeded(12), straw = { c1: '#c8a858', c2: '#9c7c3c' };
    if (!kid) {
      const M = mask(F, 'sack', { A: 1.45, y0: -1.22, y1: 0.78, gap: 0.09, soft: 7, strap: null, rim: (a, t) => (t > 0.95 ? 0.05 * Math.sin(a * 9) : 0) });
      tuck(F, fitted, 1.45, -1.2, 0.8, 0.05);
      put(M.B, 'sack', 'hat', { paint: 'sack', mode: 2, c1: '#c4a878', c2: '#8c7450' });
    }
    // (straw under the hat's brim, round the sides and behind, a little on the forehead)
    const B = new Piece(), list = [];
    for (let i = 0; i < 64; i++) { const a = 0.75 + (TAU - 1.5) * ((i + rnd() * 0.8) / 64), y = F.eyeY + (0.45 - 0.3 * ss(0.5, 3, Math.min(a, TAU - a)) + 0.12 * rnd()) * k, R = F.at(a, y) + 0.16; list.push({ p: [Math.sin(a) * R, y, F.cz + Math.cos(a) * R], d: [Math.sin(a) * 0.35, -0.8, Math.cos(a) * 0.35], l: (0.65 + 0.6 * rnd()) * k, sag: 0.15 }); }
    straws(B, list, rnd);
    put(B, 'straw', 'hat', straw);
    // (and out of the collar and the cuffs)
    const C = new Piece(), W = [], bone = (b, n) => { for (let i = 0; i < n; i++) { const o = new Float32Array(BONES.length); o[BONES.indexOf(b)] = 1; W.push(o); } }, N0 = () => C.p.length / 3;
    let n0 = 0;
    const H = hull(D, v, fitted, cz, false), nl = [];
    for (let i = 0; i < 40; i++) { const a = -Math.PI + TAU * ((i + rnd()) / 40), y = F.neckY + (0.12 - 0.2 * Math.cos(a)) * k, R = H.at(a, y) + 0.02; nl.push({ p: [Math.sin(a) * R, y, cz + Math.cos(a) * R], d: [Math.sin(a) * 0.9, 0.1, Math.cos(a) * 0.9], l: (0.45 + 0.4 * rnd()) * k, sag: 0.8 }); }
    straws(C, nl, rnd); bone('torso', N0() - n0); n0 = N0();
    if (J) for (const S of ['L', 'R']) {
      const a = J('fore' + S), b = J('hand' + S), d = [0, 1, 2].map(c => b[c] - a[c]), l = Math.hypot(...d), u = d.map(x => x / l), wl = [];
      for (let i = 0; i < 26; i++) { const t = rnd() * TAU, o = [Math.cos(t), 0, Math.sin(t)], p = [0, 1, 2].map(c => b[c] - u[c] * 0.42 * k + o[c] * 0.36 * k); wl.push({ p, d: [0, 1, 2].map(c => u[c] * 0.9 + o[c] * 0.35), l: (0.5 + 0.35 * rnd()) * k, sag: 0 }); }
      straws(C, wl, rnd); bone('fore' + S, N0() - n0); n0 = N0();
    }
    C.sk = top4(W);
    put(C, 'drape_straw', 'drape', straw);
  } else if (id === 'costume_witch') {
    // (an old shawl over the shoulders, its ends crossed in front, ragged at its edge)
    const H = hull(D, v, fitted, cz, true), elbow = J ? J('foreL')[1] : lerp(hips[1], F.neckY, 0.35);
    const A = arc(44, -2.98, 2.98).map(a => a + Math.PI), S = drape(D, H, A, { top: a => F.neckY + (-0.05 - 0.25 * Math.cos(a)) * k, hem: a => elbow + (0.9 - 0.55 * Math.cos(a + Math.PI) ** 2 * (Math.cos(a) < 0 ? 1 : -0.4) + 0.14 * wave(a, 17, 0) + 0.1 * wave(a, 29, 2)) * k, ease: 0.1 * k, fold: 0.14 * k, foldK: 9, rows: 13, neckY: F.neckY, headY: F.neckY, flare: 0.05, taut: 0.2 });
    put(S.B, 'drape_shawl', 'drape', { c1: '#4b3a5c', c2: '#2e2438' });
    under(S, H, A, fitted, 0.06);
    // (a cord for a belt, tied in front: the tunic's leather one is left out, looks.js)
    const T = hull(D, v, fitted, cz, false), y0 = hips[1] + 1.1 * k, C = drape(D, T, round(40), { top: () => y0 + 0.09 * k, hem: a => y0 - 0.09 * k - 0.05 * Math.cos(a) * k, ease: 0.19 * k, fold: 0, rows: 4, closed: true, neckY: 99, taut: 0.3 });
    const R = T.at(0, y0) + 0.2 * k, n0 = C.B.p.length / 3;
    for (const [x, l] of [[-0.12, 2.3], [0.1, 1.9]]) {
      const e = [];
      for (let q = 0; q <= 8; q++) { const t = q / 8, w = (q === 7 ? 0.085 : 0.045) * k, y = y0 - l * k * t, z = cz + Math.max(R, T.at(0, y) + 0.12 * k); e.push([[-w, 0], [0, w], [w, 0]].map(([dx, dz]) => C.B.vert([x * k * (0.3 + t) + dx, y, z + dz], dx * 0.1, t * 0.2, 0))); }
      for (let q = 0; q < 8; q++) for (let j = 0; j < 2; j++) C.B.ix.push(e[q][j], e[q + 1][j], e[q][j + 1], e[q][j + 1], e[q + 1][j], e[q + 1][j + 1]);
    }
    C.B.blob([0, y0, cz + R + 0.04 * k], [0.13 * k, 0, 0], [0, 0.1 * k, 0], [0, 0, 0.1 * k], 0, 6, 10);
    C.B.sk = joinSkin(C.B.sk, Array.from({ length: C.B.p.length / 3 - n0 }, () => { const o = new Float32Array(BONES.length); o[0] = 1; return o; }));
    put(C.B, 'drape_cord', 'drape', { c1: '#8a7450', c2: '#8a7450' });
  } else if (id === 'costume_vampire') {
    // (a cape to the calves, with a stiff collar up by the ears, black outside and lined in the waistcoat's red)
    const H = hull(D, v, fitted, cz, true), hem0 = lerp(ankle, knee, 0.5), A = arc(40, 1.75, TAU - 1.75), up = a => 0.5 + 0.5 * ss(3.0, 1.9, Math.abs(Math.PI - a) < 0.5 ? 2.5 : Math.min(a, TAU - a));   // (behind the arms: from beside them its edge cut the sleeves in teeth)
    const o = { top: a => F.neckY + (0.08 - 0.28 * Math.cos(a)) * k, hem: a => hem0 + 0.08 * wave(a, 3, 0), ease: 0.14 * k, flare: 0.06, fold: 0.34 * k, foldK: 8, rows: 26, neckY: F.neckY, headY: F.neckY, taut: 0.25, seed: 1.2, rise: [[0.1 * k, 0.28 * k, up], [0.24 * k, 0.62 * k, up], [0.46 * k, 0.95 * k, up]] };
    const S = drape(D, H, A, o);
    put(S.B, 'drape_cape', 'drape', { c1: '#17151a', c2: dye });
    put(drape(D, H, A, { ...o, inset: 0.07, part: 1 }).B, 'drape_lining', 'drape', { c1: dye, c2: dye });
    under(S, H, A, fitted, 0.14);
  } else if (id === 'costume_pirate') {
    const H = hull(D, v, fitted, cz, false), y0 = hips[1] + 0.95 * k, rnd = seeded(4);
    // (a sash wound twice round the waist, its ends on the left hip)
    const S = drape(D, H, round(40), { top: a => y0 + 0.36 * k + 0.05 * wave(a, 1, 1), hem: a => y0 - 0.34 * k + 0.07 * wave(a, 2, 0.5), ease: 0.16 * k, fold: 0, rows: 7, closed: true, neckY: 99, taut: 0.3 });
    for (let i = 0; i < S.B.p.length; i += 3) { const y = S.B.p[i + 1], f = 1 + 0.02 * Math.sin((y - y0) * 26 / k) + 0.006 * rnd(); S.B.p[i] *= f; S.B.p[i + 2] = cz + (S.B.p[i + 2] - cz) * f; }
    const W = [], old = S.B.sk;
    for (const [a, l, w] of [[1.12, 2.5, 0.34], [1.34, 1.9, 0.3]]) {
      const e = [];
      for (let q = 0; q <= 8; q++) { const t = q / 8, y = y0 - 0.1 * k - l * k * t, R = Math.max(H.at(a, y), H.at(a, y0)) + 0.26 * k + 0.05 * Math.sin(t * 5); e.push([-1, 0, 1].map(s => { const b = a + s * w * (0.35 + 0.65 * Math.min(1, t * 2.5)) / 2.2; return S.B.vert([Math.sin(b) * (R + (s ? 0 : 0.06)), y + 0.05 * s * t, cz + Math.cos(b) * (R + (s ? 0 : 0.06))], s * 0.015, t * 0.2, 0, Math.min((1 - Math.abs(s)) * 30, (1 - t) * 100)); })); for (let s = 0; s < 3; s++) { const o = new Float32Array(BONES.length), m = 0.45 * t; o[0] = 1 - m; o[BONES.indexOf('legL')] = m; W.push(o); } }
      for (let q = 0; q < 8; q++) for (let s = 0; s < 2; s++) S.B.ix.push(e[q][s], e[q + 1][s], e[q][s + 1], e[q][s + 1], e[q + 1][s], e[q + 1][s + 1]);
    }
    S.B.sk = joinSkin(old, W);
    put(S.B, 'drape_sash', 'drape', { c1: dye, c2: dye });
    // (the patch over the left eye, of black cloth, and its cord)
    const B = new Piece(), a0 = F.eyeA * 1.06, R0 = Math.max(F.at(a0, F.eyeY), F.at(a0, F.eyeY + 0.25 * k) - 0.02) + 0.06, rings = [];
    for (let q = 0; q <= 4; q++) rings.push(Array.from({ length: 18 }, (_, i) => { const t = TAU * i / 18, f = q / 4, x = Math.cos(t) * 0.3 * k * f, y = (Math.sin(t) * 0.25 - (Math.sin(t) < 0 ? 0 : 0.04)) * k * f, a = a0 - x / R0; return B.vert([Math.sin(a) * (R0 + 0.08 * (1 - f * f)), F.eyeY + 0.04 * k + y, F.cz + Math.cos(a) * (R0 + 0.08 * (1 - f * f) - 0.015 * f)], x * 0.1, y * 0.1, 0, (1 - f) * 25); }));
    for (let q = 0; q < 4; q++) for (let i = 0; i < 18; i++) { const i2 = (i + 1) % 18; B.ix.push(rings[q][i], rings[q][i2], rings[q + 1][i], rings[q][i2], rings[q + 1][i2], rings[q + 1][i]); }
    const cord = Array.from({ length: 41 }, (_, i) => { const a = a0 + TAU * i / 40, y = F.eyeY + (0.28 + 0.3 * Math.sin(a - a0 - 0.6)) * k, R = F.at(a, y) + 0.05; return [-0.028, 0.028].map(d => B.vert([Math.sin(a) * R, y + d, F.cz + Math.cos(a) * R], a * 0.1, d, 0)); });
    for (let i = 0; i < 40; i++) B.ix.push(cord[i][0], cord[i + 1][0], cord[i][1], cord[i][1], cord[i + 1][0], cord[i + 1][1]);
    put(B, 'eyepatch', 'hat', { c1: '#1c191a', c2: '#1c191a', soft: true });
  } else if (id === 'costume_skeleton') {
    // (a skull of papier-mâché: hollow temples, cheekbones and a jaw; a child wears it pushed up, its face in sight)
    const form = (e, y) => { const q = Math.abs(e); return 0.07 * bell(q - 1.75, 0.5) * bell(y + 0.32, 0.22) + 0.06 * bell(y - 0.2, 0.13) * bell(q - 0.8, 0.9) - 0.07 * bell(q - 1, 0.5) * bell(y, 0.17) - 0.05 * bell(q - 2.2, 0.6) * bell(y + 0.75, 0.3) + 0.05 * bell(q, 1) * bell(y + 0.8, 0.22) - 0.12 * bell(q, 0.4) * bell(y + 0.4, 0.16); };
    const M = mask(F, 'skull', { A: 1.22, y0: -1.2, y1: 0.95, gap: 0.12, form, soft: 5, tilt: kid ? 1.02 : 0, rim: (a, t) => (t > 0.8 ? 0.22 * (t - 0.8) / 0.2 * (a / 1.22) ** 2 : t < 0.45 ? -0.62 * ((0.45 - t) / 0.45) ** 1.5 * (a / 1.22) ** 2 : 0), strap: kid ? 0.1 : 0.35, over: () => 0.12 });
    if (!kid) tuck(F, fitted, 1.22, -1.2, 0.95, 0.05);
    put(M.B, 'skull', 'hat', { paint: 'skull', mode: 2, c1: dye, c2: '#b8a880' });
  } else if (id === 'costume_animal') {
    // (a half mask over the eyes and the nose, its muzzle out; ears; the collar of fur is a garment, looks.js; a tail)
    const hare = kid, form = (e, y) => { const q = Math.abs(e); return (hare ? 0.3 : 0.62) * bell(e, 0.75) * bell(y + 0.42, 0.26) + (hare ? 0.1 : 0.06) * bell(q - 0.9, 0.5) * bell(y + 0.42, 0.2) + 0.05 * bell(y - 0.24, 0.14) * bell(q - 1, 0.8); };
    const A = 1.18, M = mask(F, 'beast', { A, y0: -0.72, y1: 0.82, gap: 0.1, form, soft: 5, rim: (a, t) => (t > 0.6 ? 0.5 * ((t - 0.6) / 0.4) * ss(0.35, 1.1, Math.abs(a)) : 0), strap: 0.3, over: () => 0.1 });
    tuck(F, fitted, A, -0.3, 0.8, 0.05);
    const B = M.B;
    for (const s of [-1, 1]) {
      const h = (hare ? 1.75 : 0.95) * k, w = (hare ? 0.24 : 0.36) * k, a = s * (hare ? 0.36 : 0.62), y = F.eyeY + 0.68 * k, R = F.at(a, y) + 0.1, c = [Math.sin(a) * R, y, F.cz + Math.cos(a) * R], lean = hare ? 0.16 : 0.3;
      for (const [part, f, dz] of [[0, 1, 0], [1, 0.66, 0.055]]) {
        const rings = [];
        for (let q = 0; q <= 8; q++) {
          const t = q / 8, g = (hare ? Math.sin(Math.PI * (0.22 + 0.78 * t)) ** 0.7 : 1 - t) * w * f + 0.006, up = h * (part ? 0.06 + 0.84 * t : t);
          rings.push(Array.from({ length: 10 }, (_, i) => { const th = TAU * i / 10, x = Math.cos(th) * g, z = Math.sin(th) * g * (part ? 0.12 : 0.34) - (part ? 0 : 0.35 * g * Math.cos(th) ** 2); return B.vert([c[0] + x + s * lean * up, c[1] + up - 0.12 * k, c[2] + z + dz - (hare ? 0.25 * up * t : 0.08 * up)], x * 0.1, t * h * 0.1, part, 255, part ? 0.75 : 1); }));
        }
        for (let q = 0; q < 8; q++) for (let i = 0; i < 10; i++) { const i2 = (i + 1) % 10; B.ix.push(rings[q][i], rings[q + 1][i], rings[q][i2], rings[q][i2], rings[q + 1][i], rings[q + 1][i2]); }
      }
    }
    put(B, 'beast', 'hat', { paint: hare ? 'hare' : 'fox', mode: 2, c1: hare && look.wear.costume.color === COSTUME_DYE[id] ? '#97805f' : dye, c2: hare ? '#b98f80' : '#cbb89a' });
    if (!hare) {
      const T = new Piece(), H = hull(D, v, fitted, cz, false), y0 = hips[1] + 0.35 * k, z0 = cz - H.at(Math.PI, y0) - 0.04, rings = [], W = [];
      for (let q = 0; q <= 14; q++) {
        const t = q / 14, r = (0.12 + 0.46 * Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.06)) ** 1.2) * k * (t > 0.97 ? 0.15 : 1), c = [0.35 * k * Math.sin(t * 2.2), y0 - 4.3 * k * t, z0 - 0.55 * k * Math.sin(t * 2.6) - r * 0.6];
        rings.push(Array.from({ length: 14 }, (_, i) => { const a = TAU * i / 14, j = r * (1 + 0.14 * Math.sin(i * 5.1 + q * 2.7)); const o = new Float32Array(BONES.length); o[0] = 1; W.push(o); return T.vert([c[0] + Math.sin(a) * j, c[1] - 0.05 * Math.sin(i * 3 + q), c[2] + Math.cos(a) * j], a * r * 0.1, t * 0.43, t > 0.74 ? 1 : 0); }));
      }
      for (let q = 0; q < 14; q++) for (let i = 0; i < 14; i++) { const i2 = (i + 1) % 14; T.ix.push(rings[q][i], rings[q + 1][i], rings[q][i2], rings[q][i2], rings[q + 1][i], rings[q + 1][i2]); }
      T.sk = top4(W);
      put(T, 'drape_tail', 'drape', { c1: dye, c2: '#d8cbb0', fleece: true });
    }
  } else if (id === 'costume_pumpkin') {
    // (a big pumpkin, hollowed: worn over the head, its floor cut for the neck; a child's is open for the face)
    const B = new Piece(), C = [0, F.eyeY + 0.02 * k, F.cz + 0.06 * k], rx = (kid ? 1.42 : 1.52) * Math.max(k, F.rx / 0.78), ry = 1.42 * k, N = 22, SEG = 64, low = kid ? -0.95 : -1.12;
    const U = a => { const q = Math.abs(a); return 0.5 + Math.sign(a) * (q < 1.1 ? q / 1.1 * 0.36 : 0.36 + (q - 1.1) / (Math.PI - 1.1) * 0.14); };
    for (const [inset, part] of [[0, 0], [0.17 * k, 1]]) {
      const rings = [];
      for (let q = 0; q <= N; q++) {
        const ph = lerp(1.55, low, q / N), ring = [];
        for (let i = 0; i < SEG; i++) {
          const a = -Math.PI + TAU * i / SEG, rib = 1 - 0.085 * Math.abs(Math.cos(a * 5 + 0.3 * Math.sin(a * 2))) ** 7 * Math.cos(ph) ** 0.5, dim = 1 - 0.15 * bell(Math.cos(ph), 0.32) * (ph > 0 ? 1 : 0.3);
          const r = (rx - inset) * Math.cos(ph) ** 0.82 * rib, y = (ry - inset) * Math.sin(ph) * dim;
          ring.push(B.vert([C[0] + Math.sin(a) * r, C[1] + y, C[2] + Math.cos(a) * r * 1.02], a * 0.15, ph * 0.15, part, 255, lerp(0.72, 1, (rib - 0.915) / 0.085), U(a), 0.5 + ph / 3.1));
        }
        rings.push(ring);
      }
      for (let q = 0; q < N; q++) for (let i = 0; i < SEG; i++) { const i2 = (i + 1) % SEG, a = rings[q][i], b = rings[q][i2], d = rings[q + 1][i], e = rings[q + 1][i2]; if (part) B.ix.push(a, b, d, b, e, d); else B.ix.push(a, d, b, b, d, e); }
    }
    tuck(F, fitted, Math.PI, -1.1, 1.3, 0.12);
    put(B, 'pumpkin', 'hat', { paint: kid ? 'pumpkin_kid' : 'pumpkin', mode: 2, c1: dye, c2: '#c99a4c' });
    const T = new Piece(), st = [];   // (its stalk)
    for (let q = 0; q <= 6; q++) { const t = q / 6, r = lerp(0.12, 0.26, t ** 2) * k; st.push(Array.from({ length: 10 }, (_, i) => { const a = TAU * i / 10, j = r * (1 + 0.16 * Math.cos(a * 5)); return T.vert([C[0] + Math.sin(a) * j + 0.3 * k * (1 - t) ** 2, C[1] + ry * 0.83 + 0.62 * k * (1 - t), C[2] + Math.cos(a) * j - 0.12 * k * (1 - t)], a * 0.02, t * 0.06, q ? 0 : 1); })); }
    for (let q = 0; q < 6; q++) for (let i = 0; i < 10; i++) { const i2 = (i + 1) % 10; T.ix.push(st[q][i], st[q + 1][i], st[q][i2], st[q][i2], st[q + 1][i], st[q + 1][i2]); }
    const tip = T.vert([C[0] + 0.3 * k, C[1] + ry * 0.83 + 0.63 * k, C[2] - 0.12 * k], 0, 0, 1);
    for (let i = 0; i < 10; i++) T.ix.push(tip, st[0][i], st[0][(i + 1) % 10]);
    put(T, 'stalk', 'hat', { c1: '#6f6b3c', c2: '#a89a62', leather: true });
    // (a collar of cloth leaves, two rows)
    const H = hull(D, v, fitted, cz, true);
    const leaf = (n, l, p) => a => { const x = ((a / TAU * n + p) % 1 + 1) % 1; return l * (1 - Math.abs(2 * x - 1)) ** 0.75; };
    for (const [q, l, p, c] of [[0, 1.35, 0, '#55652f'], [1, 0.85, 0.5, '#6c7a38']]) {
      const f = leaf(11, l * k, p), S = drape(D, H, round(88), { top: a => F.neckY + (0.1 - 0.28 * Math.cos(a)) * k, hem: a => F.neckY - (0.35 + 0.1 * Math.cos(a)) * k - f(a), ease: (0.13 + 0.07 * q) * k, fold: 0.05, foldK: 11, rows: 8, closed: true, neckY: F.neckY, headY: F.neckY, taut: 0.2 });
      put(S.B, 'drape_leaves' + q, 'drape', { c1: c, c2: c });
    }
  } else if (id === 'costume_king') {
    // (a long cape of velvet from the shoulders to the ankles, lined in a gold-coloured satin: no collar)
    const H = hull(D, v, fitted, cz, true), hem0 = lerp(ankle, knee, 0.25), A = arc(40, 1.75, TAU - 1.75);
    const o = { top: a => F.neckY + (0.02 - 0.26 * Math.cos(a)) * k, hem: a => hem0 + 0.06 * wave(a, 3, 0.5), ease: 0.14 * k, flare: 0.07, fold: 0.32 * k, foldK: 8, rows: 26, neckY: F.neckY, headY: F.neckY, taut: 0.25, seed: 0.4 };
    const S = drape(D, H, A, o);
    put(S.B, 'drape_cape', 'drape', { c1: dye, c2: dye });
    put(drape(D, H, A, { ...o, inset: 0.07, part: 1 }).B, 'drape_lining', 'drape', { c1: '#c4a046', c2: '#c4a046', leather: true });
    under(S, H, A, fitted, 0.14);
  } else if (id === 'costume_angel') {
    // (two wings of white cloth with feathers sewn on, on a wire frame tied on the back)
    const H = hull(D, v, fitted, cz, false), y0 = F.neckY - 0.95 * k, z0 = cz - H.at(Math.PI, y0) - 0.12 * k, B = new Piece(), W = [], U = 10, V = 6, torso = BONES.indexOf('torso');
    for (const sg of [-1, 1]) for (const [dz, part] of [[0, 0], [0.05 * k, 1]]) {
      const grid = [];
      for (let i = 0; i <= U; i++) {
        const u = i / U, row = [];
        for (let j = 0; j <= V; j++) {
          const t = j / V, lead = 1.45 * Math.sin(u * 1.9) - 0.1, trail = -1.55 + 2.65 * u ** 1.25 - 0.14 * Math.abs(Math.sin(u * Math.PI * 4.5)) * t, Y = lerp(lead, trail, t) * k, X = (0.25 + 2.35 * u * (1 - 0.06 * t)) * k;
          row.push(B.vert([sg * X, y0 + Y, z0 - (0.55 * u * u + 0.1 * t) * k - dz], u * 0.3, t * 0.2, part, 255, lerp(0.82, 1, u)));
          const o = new Float32Array(BONES.length); o[torso] = 1; W.push(o);
        }
        grid.push(row);
      }
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) { const a = grid[i][j], b = grid[i + 1][j], c = grid[i][j + 1], e = grid[i + 1][j + 1]; if ((sg > 0) !== !!dz) B.ix.push(a, b, c, b, e, c); else B.ix.push(a, c, b, b, c, e); }
    }
    B.sk = top4(W);
    put(B, 'drape_wings', 'drape', { c1: '#efece6', c2: '#d8d2c6', fleece: true });
  } else if (id === 'costume_snowman') {
    // (a padded belly of white fleece over the jumper, round in front, with three buttons of coal)
    const H = hull(D, v, fitted, cz, false), yT = F.neckY - 1.05 * k, yB = hips[1] - 0.55 * k;
    const S = drape(D, H, round(48), { top: () => yT, hem: a => yB + 0.05 * wave(a, 3, 0.2) * k, ease: 0.1 * k, fold: 0.03 * k, foldK: 7, rows: 16, closed: true, neckY: 99, taut: 0.35 });
    const bulge = (a, y) => { const f = clamp((y - yB) / (yT - yB), 0, 1), c = Math.cos(a); return 0.95 * k * Math.sin(Math.PI * (0.12 + 0.82 * f)) ** 0.9 * (Math.max(0, c) ** 1.3 + 0.3 * Math.max(0, -c) ** 1.3); };
    const P = S.B.p;
    for (let i = 0; i < P.length; i += 3) { const x = P[i], z = P[i + 2] - cz, r = Math.hypot(x, z), q = (r + bulge(Math.atan2(x, z), P[i + 1])) / (r || 1); P[i] = x * q; P[i + 2] = cz + z * q; }
    const n0 = P.length / 3;
    for (const f of [0.3, 0.55, 0.8]) { const y = lerp(yB, yT, f), r = S.at(24, y) + bulge(0, y); S.B.blob([0, y, cz + r + 0.03 * k], [0.12 * k, 0, 0], [0, 0.11 * k, 0], [0, 0, 0.05 * k], 1, 4, 8); }
    S.B.sk = joinSkin(S.B.sk, Array.from({ length: S.B.p.length / 3 - n0 }, () => { const o = new Float32Array(BONES.length); o[BONES.indexOf('spine')] = 1; return o; }));
    put(S.B, 'drape_belly', 'drape', { c1: dye, c2: '#1c1a1a', fleece: true });
  } else if (id === 'costume_farmer') {
    // (a red neckerchief knotted round the neck, its point in front)
    const H = hull(D, v, fitted, cz, true), S = drape(D, H, round(56), { top: a => F.neckY + (0.12 - 0.26 * Math.cos(a)) * k, hem: a => F.neckY - (0.26 + 0.05 * Math.cos(a) + 0.75 * Math.max(0, Math.cos(a)) ** 6) * k, ease: 0.09 * k, fold: 0.05 * k, foldK: 9, rows: 8, closed: true, neckY: F.neckY, headY: F.neckY, taut: 0.3 });
    put(S.B, 'drape_kerchief', 'drape', { c1: '#a8302a', c2: '#a8302a' });
  } else if (id === 'costume_grape_picker' && J) {
    // (a wicker basket of grapes, its handle in the left hand, held off the leg)
    const h = J('handL'), side = Math.sign(h[0]) || 1, B = new Piece(), rnd = seeded(8), R0 = 0.95 * k, Hb = 1.25 * k, c = [h[0] + side * 0.8 * k, h[1] - 0.8 * k, h[2] + 0.1 * k], yF = c[1] - Hb, SEG = 20, rings = [];
    for (let q = 0; q <= 6; q++) { const t = q / 6, y = lerp(c[1], yF, t), r = R0 * (1 - 0.16 * t); rings.push(Array.from({ length: SEG }, (_, j) => { const a = TAU * j / SEG, w = 1 + 0.025 * Math.sin(j * 3 + q * 2); return B.vert([c[0] + Math.sin(a) * r * w, y, c[2] + Math.cos(a) * r * w * 0.8], a * 0.2, t * 0.25, 0, 255, lerp(1, 0.72, t)); })); }
    rings.push(Array.from({ length: SEG }, () => B.vert([c[0], yF, c[2]], 0, 0.3, 0, 255, 0.7)));
    for (let q = 0; q + 1 < rings.length; q++) for (let j = 0; j < SEG; j++) { const j2 = (j + 1) % SEG; B.ix.push(rings[q][j], rings[q][j2], rings[q + 1][j], rings[q][j2], rings[q + 1][j2], rings[q + 1][j]); }
    tube(B, Array.from({ length: SEG + 1 }, (_, j) => { const a = TAU * j / SEG; return [c[0] + Math.sin(a) * (R0 + 0.02), c[1], c[2] + Math.cos(a) * (R0 + 0.02) * 0.8]; }), () => 0.07 * k, { n: 6 });
    const e0 = [c[0] - R0, c[1], c[2]], e1 = [c[0] + R0, c[1], c[2]], top = [h[0], h[1] - 0.1 * k, h[2]];
    tube(B, Array.from({ length: 13 }, (_, i) => { const t = i / 12, m = [(e0[0] + e1[0]) / 2, top[1] + 0.25 * k, top[2]]; return [0, 1, 2].map(d => (1 - t) ** 2 * e0[d] + 2 * t * (1 - t) * (d === 0 ? lerp(m[0], top[0], 0.8) : m[d]) + t * t * e1[d]); }), () => 0.06 * k, { n: 6 });
    // (the bunches over the rim)
    for (let i = 0; i < 26; i++) { const a = rnd() * TAU, r = R0 * 0.75 * Math.sqrt(rnd()), y = c[1] + (0.05 + 0.2 * rnd()) * k - 0.12 * (r / R0) * k; const q = 0.1 * k * (0.85 + 0.3 * rnd()); B.blob([c[0] + Math.sin(a) * r, y, c[2] + Math.cos(a) * r * 0.8], [q, 0, 0], [0, q, 0], [0, 0, q], 1, 3, 6); }
    const hand = BONES.indexOf('handL');
    B.sk = top4(Array.from({ length: B.p.length / 3 }, () => { const o = new Float32Array(BONES.length); o[hand] = 1; return o; }));
    put(B, 'drape_basket', 'drape', { c1: '#a8844c', c2: '#3a1e36', straw: true });
  }
  fitted.push(...out);
  return covers;
}

// ---- The clothes' picture on this body: where each vertex of a garment is on a person standing with the arms down (both()
// above), by its joints: { the clothes' picture, u, v, 0 } per render vertex; the side it faces is put in by person.js
export function paintUV(D, v, f, look, joints, parts) {
  const K = kitOf({ wear: look.wear });
  if (!K?.paint || !/^(camisa|pantalon)$/.test(f.name)) return null;
  const J = b => { if (joints) { const i = BONES.indexOf(b) * 3; return [joints[i], joints[i + 1], joints[i + 2]]; } const s = b.endsWith('L') ? 'l' : 'r', n = { arm: 'shoulder', leg: 'upper-leg', shin: 'knee', foot: 'ankle' }[b.slice(0, -1)]; return joint(D, v, n ? `joint-${s}-${n}` : 'joint-neck'); };
  const neck = J('neck')[1], hip = J('legL'), knee = J('shinL')[1], ank = J('footL')[1], sh = J('armL'), hand = joints ? J('handL') : [sh[0] + 0.6, sh[1] - 5, 0], n = f.v.length / 3, at = new Float32Array(n * 2), sk = parts?.get(f.name);
  const ARMS = new Set(['armL', 'armR', 'foreL', 'foreR', 'handL', 'handR'].map(b => BONES.indexOf(b)));
  const kx = 0.13 / sh[0], wide = v => v * kx;
  for (let i = 0; i < n; i++) {
    const x = f.v[i * 3], y = f.v[i * 3 + 1], s = x < 0 ? -1 : 1, X = x * s;
    let wa = 0;
    if (sk) { for (let q = 0; q < 4; q++) if (ARMS.has(sk.idx[i * 4 + q])) wa += sk.w[i * 4 + q]; } else wa = X > sh[0] + 0.25 ? 1 : 0;
    wa = ss(0.35, 0.75, wa);
    // (the trunk and the legs)
    const yp = y > hip[1] ? lerp(0.52, 0.14, (y - hip[1]) / (neck - hip[1])) : y > knee ? lerp(0.74, 0.52, (y - knee) / (hip[1] - knee)) : lerp(0.95, 0.74, (y - ank) / (knee - ank));
    const leg = ss(hip[1] + 0.1, hip[1] - 1, y), xl = 0.079 + (X - hip[0]) * kx;
    let px = lerp(wide(X), xl, leg), py = yp;
    if (wa > 0) { const t = (sh[1] - y) / (sh[1] - hand[1]), [ax, ay] = ARM_P(t); px = lerp(px, ax + (X - lerp(sh[0], hand[0], t)) * kx, wa); py = lerp(py, ay, wa); }
    at[i * 2] = 0.5 + s * px; at[i * 2 + 1] = 1 - py;
  }
  const rm = f.d.rmap, o = new Float32Array(rm.length * 3);
  for (let r = 0; r < rm.length; r++) { o[r * 3] = at[rm[r] * 2]; o[r * 3 + 1] = at[rm[r] * 2 + 1]; }
  return o;
}
// The pictures and the colours onto the materials (person.js colour: no new geometry): mats by their key, pieces by name
export function costumeColour(mats, look, pieces) {
  const K = look.costumeOf ? kitOf({ wear: look.wear }) : null;
  for (const [key, m] of Object.entries(mats)) {
    const U = m.userData.U;
    if (!U?.paintK) continue;
    const name = key.slice(key.indexOf(':') + 1), own = pieces?.get(name);
    if (own) {
      if (own.c1) { U.c1.value.set(own.c1); U.c2.value.set(own.c2); }
      U.paintK.value = own.paint ? own.mode : 0; U.paint.value = own.paint ? paintOf(own.paint) : noPaint();
    } else if (K?.paint && /^garment:(camisa|pantalon)$/.test(key) && !((K.paint === 'stripes' || K.paint === 'checks') && name === 'pantalon')) { U.paintK.value = 1; U.paint.value = paintOf(K.paint); }
    else { U.paintK.value = 0; U.paint.value = noPaint(); }
  }
}
