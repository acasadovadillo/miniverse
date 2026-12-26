// The wild flowers that are picked (the daisy and the dandelion): their shapes, used by the field (nature3d.js,
// in instances) and the model of what is carried and dropped on the ground (models.js). They are somewhat bigger than
// real (about twice), so they can be seen from the game's camera.
import * as THREE from 'three';

const geo = (pos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };

// A flat strip that comes out of the centre in direction a, rising up (radians over the plane), with the width wAt(t)
// gives along it (t from 0 to 1) and with the tip drooping droop: the base of the petals and the leaves
function strip(pos, a, r0, r1, up, wAt, steps = 4, droop = 0) {
  const ca = Math.cos(a), sa = Math.sin(a), px = -sa, pz = ca;
  const at = (t, side) => {
    const r = r0 + (r1 - r0) * t, w = wAt(t) * side, y = Math.sin(up) * (r - r0) - droop * t * t;
    const h = Math.cos(up) * r;
    return [ca * h + px * w, y, sa * h + pz * w];
  };
  for (let k = 0; k < steps; k++) {
    const t0 = k / steps, t1 = (k + 1) / steps, a0 = at(t0, -1), b0 = at(t0, 1), a1 = at(t1, -1), b1 = at(t1, 1);
    pos.push(...a0, ...b0, ...b1, ...a0, ...b1, ...a1);
  }
}

// Daisy: 21 white ray florets, narrow and long, opened flat with the tip drooping a little (the head faces +y)
export function daisyPetals() {
  const pos = [];
  for (let i = 0; i < 21; i++) {
    const a = (i / 21) * Math.PI * 2 + (i % 2) * 0.05;
    // (narrow at the start, wide along it and with a round tip)
    strip(pos, a, 0.006, 0.034 + (i % 3) * 0.002, 0.08, t => 0.0046 * (t < 0.15 ? 0.45 + t / 0.15 * 0.55 : t < 0.78 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.78) / 0.22) ** 2))), 6, 0.004);
  }
  return geo(pos);
}
// The yellow button in the centre: a low dome
export const daisyDisc = () => new THREE.SphereGeometry(0.0095, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1);

// Dandelion: a tuft of yellow florets in four crowns, the outer ones almost flat and the inner ones upright
export function dandelionHead() {
  const pos = [];
  // (each crown, a little higher than the outer one: the tuft ends up domed and full)
  for (const [r, n, up, y0] of [[0.032, 34, 0.12, 0], [0.028, 30, 0.42, 0.002], [0.023, 26, 0.7, 0.003]]) {
    const ring = [];
    for (let i = 0; i < n; i++) strip(ring, (i / n) * Math.PI * 2 + up * 3, 0.001, r, up, t => 0.0027 * (t < 0.85 ? 1 : (1 - t) / 0.15 * 0.7 + 0.3), 2, 0.0015);
    for (let k = 1; k < ring.length; k += 3) ring[k] += y0;
    pos.push(...ring);
  }
  return geo(pos);
}
// The tuft's centre, domed and full (the inner florets, packed tight)
export const dandelionDome = () => new THREE.SphereGeometry(0.02, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.72, 1);
// The green calyx underneath, with the bracts turned downward
export const dandelionCup = () => new THREE.ConeGeometry(0.0105, 0.016, 8, 1, false).rotateX(Math.PI).translate(0, -0.0085, 0);
// The clock: the ball of seeds it turns into when ripe. Each seed, a fine hair coming out of the centre with its
// parachute (a little star) at the tip, spread over the sphere (except at the bottom, where the stalk is)
export function dandelionPuff() {
  const pos = [], N = 90, R = 0.026, w = 0.00045, golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 1.7, r = Math.sqrt(Math.max(0, 1 - y * y)), f = i * golden;
    const d = [Math.cos(f) * r, y, Math.sin(f) * r], p = Math.abs(d[1]) < 0.9 ? [-d[2], 0, d[0]] : [1, 0, 0];
    const pl = Math.hypot(...p), px = p.map(v => (v / pl) * w), tip = d.map(v => v * R);
    pos.push(-px[0], -px[1], -px[2], px[0], px[1], px[2], ...tip);
    // (the parachute: three fine tips around that of the hair)
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2, q = [px[0] * Math.cos(a) * 9, px[1] * 9 + Math.sin(a) * 0.004, px[2] * Math.cos(a) * 9];
      pos.push(...tip, tip[0] + q[0] + d[0] * 0.002, tip[1] + q[1] + d[1] * 0.002, tip[2] + q[2] + d[2] * 0.002, tip[0] + d[0] * 0.003, tip[1] + d[1] * 0.003, tip[2] + d[2] * 0.003);
    }
  }
  const g = geo(pos);
  g.translate(0, 0, 0);
  return g;
}

// Leaves of the rosette, lying along +x from the base. The daisy's, spoon-shaped (a stalk and a round blade)
export function daisyLeaf() {
  const pos = [];
  strip(pos, 0, 0, 0.075, 0.18, t => (t < 0.35 ? 0.0035 : 0.011 * Math.sin(((t - 0.35) / 0.65) * Math.PI * 0.95 + 0.15)), 6, 0.012);
  return geo(pos);
}
// The dandelion's, long and with teeth pointing toward the base
export function dandelionLeaf() {
  const pos = [];
  strip(pos, 0, 0, 0.13, 0.12, t => { const tooth = (t * 5) % 1; return (0.006 + 0.012 * Math.sin(t * Math.PI)) * (0.55 + 0.45 * tooth); }, 14, 0.02);
  return geo(pos);
}
// The stalk: a thin cylinder of length 1, centred (it is scaled to whatever length is needed)
export const stemGeo = () => new THREE.CylinderGeometry(0.5, 0.65, 1, 5);

let G;
export const FLOWER_GEO = () => (G ||= {
  petals: daisyPetals(), disc: daisyDisc(), dandelion: dandelionHead(), dome: dandelionDome(), cup: dandelionCup(), puff: dandelionPuff(),
  leafD: daisyLeaf(), leafT: dandelionLeaf(), stem: stemGeo(),
});
// The same parts for the flowers some way off (a head is some 6 cm wide: from 9 m, a few pixels): a fraction of the triangles, as wide
// and as full as the others. The puff, its hairs fewer and thicker. The same spots on the field, half of its triangles before
function farPuff() {
  const pos = [], N = 34, golden = Math.PI * (3 - Math.sqrt(5)), w = 0.0014;
  for (let i = 0; i < N; i++) {
    const y = 1 - (i / (N - 1)) * 1.7, r = Math.sqrt(Math.max(0, 1 - y * y)), f = i * golden, d = [Math.cos(f) * r, y, Math.sin(f) * r], p = Math.abs(d[1]) < 0.9 ? [-d[2], 0, d[0]] : [1, 0, 0];
    const l = Math.hypot(...p), q = p.map(v => v / l), tip = d.map(v => v * 0.026);
    pos.push(-q[0] * w, -q[1] * w, -q[2] * w, q[0] * w, q[1] * w, q[2] * w, ...tip);
    pos.push(tip[0] - q[0] * 0.0062, tip[1] - q[1] * 0.0062, tip[2] - q[2] * 0.0062, tip[0] + q[0] * 0.0062, tip[1] + q[1] * 0.0062, tip[2] + q[2] * 0.0062, d[0] * 0.0295, d[1] * 0.0295, d[2] * 0.0295);
  }
  return geo(pos);
}
function farHead() {
  const pos = [];
  for (const [r, n, up, y0] of [[0.032, 14, 0.12, 0], [0.026, 12, 0.55, 0.002]]) { const ring = []; for (let i = 0; i < n; i++) strip(ring, (i / n) * Math.PI * 2 + up * 3, 0.001, r, up, () => 0.0062, 1); for (let k = 1; k < ring.length; k += 3) ring[k] += y0; pos.push(...ring); }
  return geo(pos);
}
function farPetals() { const pos = []; for (let i = 0; i < 11; i++) strip(pos, (i / 11) * Math.PI * 2, 0.006, 0.0345, 0.08, () => 0.0078, 1, 0.003); return geo(pos); }
function farLeaf(len, w, up, droop) { const pos = []; strip(pos, 0, 0, len, up, t => w * (0.35 + 0.65 * Math.sin(Math.min(1, t * 1.15) * Math.PI)), 2, droop); return geo(pos); }
let GF;
export const FLOWER_FAR = () => (GF ||= {
  petals: farPetals(), dandelion: farHead(), puff: farPuff(), disc: new THREE.SphereGeometry(0.0095, 6, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.6, 1), dome: new THREE.SphereGeometry(0.02, 7, 2, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.72, 1),
  cup: new THREE.ConeGeometry(0.0105, 0.016, 4, 1, true).rotateX(Math.PI).translate(0, -0.0085, 0), leafD: farLeaf(0.075, 0.0095, 0.18, 0.012), leafT: farLeaf(0.13, 0.0125, 0.12, 0.02), stem: new THREE.CylinderGeometry(0.5, 0.65, 1, 3, 1, true),
});
export const FLOWER_COLORS = { petals: '#f2efe6', disc: '#e0ad22', dandelion: '#efbd1c', dome: '#e8b41a', cup: '#4f6a2c', puff: '#f4f2ee', leafD: '#4c6a32', leafT: '#557030', stem: '#5f7c3a' };

// A posy of three, upright, for the model (what is carried and dropped): the pieces in a Builder from models.js
export function flowerBunch(m, kind) {
  const F = FLOWER_GEO(), C = FLOWER_COLORS, key = k => 'leafc:' + C[k], daisy = kind === 'margarita';
  [[-0.012, 0.0, 0.2, 0.14], [0.014, 0.008, -0.15, 0.17], [0.0, -0.014, 0.05, 0.12]].forEach(([x, z, lean, h]) => {
    const tx = x + Math.sin(lean) * h, ty = Math.cos(lean) * h;
    m.geo(key('stem'), F.stem, x + Math.sin(lean) * h / 2, ty / 2, z, [0, 0, -lean], [0.006, h, 0.006]);
    if (daisy) { m.geo(key('petals'), F.petals, tx, ty, z, [0.5, 0, -lean]); m.geo(key('disc'), F.disc, tx, ty + 0.001, z, [0.5, 0, -lean]); }
    else { m.geo(key('cup'), F.cup, tx, ty, z, [0.4, 0, -lean]); m.geo(key('dandelion'), F.dandelion, tx, ty, z, [0.4, 0, -lean]); m.geo(key('dome'), F.dome, tx, ty, z, [0.4, 0, -lean]); }
  });
  m.geo(key(daisy ? 'leafD' : 'leafT'), daisy ? F.leafD : F.leafT, 0, 0.03, 0, [0, 0.6, 1.0]);
}
