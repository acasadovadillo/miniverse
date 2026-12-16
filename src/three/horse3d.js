// The horse's body, near (ROADMAP FASE 5 «Mejor modelo»; ?caballoreal=0: the horse of before, animals.js). One skin: trunk and neck
// are a single loft over real sections (croup, loin, withers, breast, crest), the four legs are lofts that melt into it (shoulder,
// forearm, knee, cannon, fetlock, pastern and hoof; thigh, gaskin and hock behind), and mane and tail are locks. It bends on the
// processor (bend): so no shader variant of its own, only the horse's program of always ('horse-dirt', animals.js), one draw call for what
// was nine, and the shadow follows. The pivots of before (u.legs hip and knee, u.neck, u.head, u.tail) stay and drive it: whatever poses
// them, or hangs from them, works as it did.
//
//   skinOf(u, P, K, tack)  the mesh, in u.body (K: the coat, coatOfHorse; tack: the pieces merged with it, [geometry, colour, gloss])
//   headOf(...)            the head's pieces (rigid, in u.head)
//   stepHorse(u, …)        each frame, after the pivots: where each hoof is (planted while its leg bears weight, so it never slides),
//                          each leg solved to reach it (the knee folds forward; stifle and hock fold together, as a horse's do)
//   HORSE_Q                rich: the lie of the hair up close (High and Ultra: actors.js); near: how far the full detail goes, m
//
// Far away (or on Low nearer) the same vertices with a quarter of the triangles (the geometry's draw range) and bent less often; out
// of view, not at all. The space is the body's: y up from the ground, +z the head; the sizes, an Español's (animals.js HORSE_BASE)
import * as THREE from 'three';

export const HORSE_Q = { rich: 0, near: 15 };
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k;
const sm = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
const gs = (x, s) => Math.exp(-x * x / (2 * s * s));
const hash = (x, y, z) => { const h = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return h - Math.floor(h); };
function noise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), s = t => t * t * (3 - 2 * t), u = s(x - xi), v = s(y - yi), w = s(z - zi);
  const c = (a, b, d) => hash(xi + a, yi + b, zi + d);
  return lerp(lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v), lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

// ---------- the shape ----------
// The trunk and the neck, section by section: the top [y, z], the bottom [y, z], half its width, how far up it is widest (0..1), and
// how round it is above and below (1 an ellipse; more, pinched: the withers, the crest)
const SECT = [
  [[0.99, -0.612], [0.9, -0.606], 0.03, 0.5, 1, 1],
  [[1.045, -0.59], [0.79, -0.585], 0.105, 0.5, 1, 1],
  [[1.095, -0.53], [0.71, -0.53], 0.165, 0.52, 1, 1],
  [[1.135, -0.42], [0.665, -0.42], 0.205, 0.55, 0.92, 1],
  [[1.143, -0.29], [0.652, -0.29], 0.208, 0.56, 0.9, 0.95],
  [[1.122, -0.14], [0.612, -0.14], 0.214, 0.53, 0.94, 0.92],
  [[1.116, 0.02], [0.588, 0.02], 0.22, 0.5, 1, 0.92],
  [[1.142, 0.15], [0.588, 0.14], 0.212, 0.46, 1.12, 0.95],
  [[1.172, 0.25], [0.6, 0.24], 0.194, 0.44, 1.3, 1],
  [[1.178, 0.335], [0.615, 0.36], 0.184, 0.44, 1.3, 0.95],
  [[1.194, 0.405], [0.655, 0.485], 0.17, 0.44, 1.2, 0.85],
  [[1.226, 0.465], [0.8, 0.568], 0.138, 0.42, 1.15, 0.85],
  [[1.283, 0.52], [0.945, 0.588], 0.104, 0.42, 1.15, 0.95],
  [[1.35, 0.565], [1.06, 0.618], 0.084, 0.44, 1.12, 1],
  [[1.42, 0.618], [1.16, 0.655], 0.072, 0.46, 1.1, 1],
  [[1.474, 0.682], [1.238, 0.704], 0.064, 0.48, 1.05, 1],
  [[1.482, 0.76], [1.3, 0.755], 0.05, 0.5, 1, 1],
];
const TRUNK = 8, NECK = SECT.length - 1 - TRUNK;   // (sections 0..8 are the trunk's; from there each has its own frame)
// The muscles that swell or hollow the sides: z, y, how long, how tall, how much (m)
const MUSCLE = [
  [0.33, 0.9, 0.05, 0.12, 0.012], [0.225, 0.86, 0.022, 0.12, -0.009], [0.44, 0.84, 0.045, 0.07, 0.012],   // shoulder blade, behind it, point of the shoulder
  [-0.2, 0.9, 0.05, 0.07, -0.014], [-0.3, 1.05, 0.032, 0.03, 0.014], [-0.44, 0.93, 0.08, 0.09, 0.012],   // flank, point of the hip, haunch
  [-0.54, 0.86, 0.02, 0.1, -0.008], [0.06, 0.76, 0.14, 0.08, 0.008],                                  // the groove of the buttock, the ribs
  [0.285, 1.0, 0.018, 0.07, 0.006], [0.27, 0.73, 0.045, 0.03, 0.009], [0.41, 0.97, 0.022, 0.07, -0.007],   // the spine of the blade, the triceps, the groove before the shoulder
  [-0.25, 0.79, 0.04, 0.06, -0.008], [-0.37, 0.99, 0.03, 0.06, -0.005], [-0.02, 1.06, 0.16, 0.03, 0.004],   // before the stifle, under the hip, the long muscle of the back
];
const FLESH = 1.3;   // (how much of it shows)
// The legs, slice by slice from the top: y, z of its middle, half its depth, half its width, x of its middle
const FORE = [
  [0.96, 0.345, 0.07, 0.03, 0.12], [0.88, 0.36, 0.105, 0.052, 0.122], [0.8, 0.376, 0.115, 0.06, 0.125], [0.73, 0.376, 0.1, 0.06, 0.127], [0.67, 0.37, 0.084, 0.056, 0.126], [0.6, 0.366, 0.066, 0.049, 0.125],
  [0.52, 0.368, 0.05, 0.041, 0.123], [0.45, 0.372, 0.04, 0.034, 0.122], [0.405, 0.377, 0.039, 0.036, 0.121], [0.37, 0.379, 0.039, 0.037, 0.121], [0.335, 0.374, 0.033, 0.031, 0.121], [0.29, 0.371, 0.0275, 0.0235, 0.121],
  [0.22, 0.37, 0.0265, 0.022, 0.121], [0.15, 0.369, 0.029, 0.0235, 0.121], [0.115, 0.369, 0.034, 0.028, 0.121], [0.092, 0.376, 0.0315, 0.026, 0.121], [0.068, 0.39, 0.032, 0.028, 0.121], [0.059, 0.394, 0.037, 0.034, 0.121],
  [0.052, 0.397, 0.041, 0.037, 0.121], [0.002, 0.411, 0.051, 0.045, 0.121], [0, 0.411, 0.002, 0.002, 0.121],
];
const HIND = [
  [1.03, -0.4, 0.09, 0.03, 0.1], [0.95, -0.41, 0.12, 0.05, 0.105], [0.86, -0.404, 0.146, 0.064, 0.115], [0.78, -0.4, 0.15, 0.08, 0.122], [0.71, -0.396, 0.132, 0.074, 0.126], [0.64, -0.405, 0.108, 0.063, 0.127], [0.58, -0.427, 0.083, 0.052, 0.125],
  [0.525, -0.452, 0.063, 0.042, 0.122], [0.475, -0.477, 0.051, 0.035, 0.12], [0.43, -0.492, 0.05, 0.034, 0.119], [0.39, -0.488, 0.041, 0.031, 0.118], [0.34, -0.476, 0.033, 0.0265, 0.118], [0.26, -0.466, 0.029, 0.0235, 0.118], [0.17, -0.457, 0.03, 0.0245, 0.118],
  [0.125, -0.452, 0.035, 0.0285, 0.118], [0.1, -0.443, 0.032, 0.0265, 0.118], [0.072, -0.428, 0.0325, 0.0285, 0.118], [0.061, -0.423, 0.037, 0.034, 0.118], [0.054, -0.42, 0.041, 0.037, 0.118], [0.002, -0.406, 0.05, 0.044, 0.118], [0, -0.406, 0.002, 0.002, 0.118],
];
const COR = 0.0605;   // (where the hoof begins: the coronet)
// The joints, [y, z]: the top of the shoulder blade, elbow, knee, fetlock, the sole's middle and the toe; hip, stifle, hock, fetlock, sole, toe
const JF = { top: [1.04, 0.32], a: [0.71, 0.36], k: [0.372, 0.378], f: [0.112, 0.369], s: [0, 0.411], t: [0, 0.4615], mid: -0.085 };
const JH = { a: [0.93, -0.4], st: [0.66, -0.3], k: [0.43, -0.497], f: [0.122, -0.452], s: [0, -0.406], t: [0, -0.3565], mid: 0.025 };
// The leg's frames: 0 the blade (or the thigh), 1 forearm (gaskin), 2 half the knee's bend (the hock's), 3 cannon, 4 half the fetlock's,
// 5 pastern and hoof; 6 half the stifle's. Which one moves each height (-1: the trunk)
const KEYF = [[0.9, -1], [0.8, 0], [0.7, 1], [0.43, 1], [0.375, 2], [0.325, 3], [0.14, 3], [0.112, 4], [0.085, 5]];
const KEYH = [[1.02, -1], [0.86, 0], [0.72, 0], [0.645, 6], [0.57, 1], [0.49, 1], [0.435, 2], [0.38, 3], [0.15, 3], [0.122, 4], [0.092, 5]];
const MANE_IN = 0.62;   // (rad from the crest: how far down the skin is as dark as the mane on it)
const PER = 7, B_NECK = 1, B_HAIR = B_NECK + NECK, B_TAIL = B_HAIR + NECK, TAILS = 7, B_LEG = B_TAIL + TAILS, BONES = B_LEG + PER * 4;

const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
// The sections of this breed (P: animals.js horseShape), and the surface they make: at(s, th, out) [x, y, z], s along them, th round (90° the top)
function formOf(P) {
  const ky = P.H / 0.29, kx = P.W / 0.26, kz = P.L / 0.56, n0 = P.r0 / 0.15, n1 = P.r1 / 0.075, dy1 = P.n1y - 1.38, dz1 = P.n1z - 0.76;
  const S = SECT.map(([D, V, w, hf, et, eb], i) => {
    const f = clamp((i - TRUNK) / NECK, 0, 1), k = 1 - sm(0, 0.75, f), bel = i < 10 ? (P.belly - 0.03) * 0.62 * gs(V[1] - 0.02, 0.2) : 0, hip = (P.hips - 0.09) * 0.3 * gs(D[1] + 0.42, 0.12);
    const mp = q => [lerp(q[0] + dy1 * f, P.by + (q[0] - 0.88) * ky, k), lerp(q[1] + dz1 * f, q[1] * (q[1] < 0 ? kz : 1 + (kz - 1) * 0.5), k)];
    const d = mp(D), v = mp(V), nk = lerp(n0, n1, f), gr = i > TRUNK ? (nk - 1) * 0.5 * (1 - k) : 0, cy = (d[0] + v[0]) / 2, cz = (d[1] + v[1]) / 2;
    d[0] += hip; v[0] -= bel;
    return [d[0] + (d[0] - cy) * gr, d[1] + (d[1] - cz) * gr, v[0] + (v[0] - cy) * gr, v[1] + (v[1] - cz) * gr, w * lerp(nk, kx, k), hf, et, eb];
  });
  const q = new Float64Array(8);
  const sect = s => {
    const i = clamp(Math.floor(s), 0, S.length - 2), t = s - i, a = S[Math.max(0, i - 1)], b = S[i], c = S[i + 1], d = S[Math.min(S.length - 1, i + 2)];
    for (let k = 0; k < 8; k++) q[k] = cr(a[k], b[k], c[k], d[k], t);
    return q;
  };
  const flesh = (y, z) => { let m = 0; for (const M of MUSCLE) m += M[4] * gs(z - M[0] * kz, M[2]) * gs(y - (P.by + (M[1] - 0.88) * ky), M[3]); return m * FLESH * (P.foal ? 0.6 : 1); };
  const at = (s, th, out) => {
    const Q = sect(s), c = Math.cos(th), n = Math.sin(th), up = n > 0, e = up ? Q[6] : Q[7], my = lerp(Q[2], Q[0], Q[5]), mz = lerp(Q[3], Q[1], Q[5]), h = Math.abs(n);
    let x = Math.sign(c) * Math.abs(c) ** e * Q[4];
    const y = my + ((up ? Q[0] : Q[2]) - my) * h, z = mz + ((up ? Q[1] : Q[3]) - mz) * h;
    if (s < 12) {
      const m = out[3] = flesh(y, z);
      x += Math.sign(c) * m * Math.min(1, Math.abs(c) * 1.6) * (P.muscle || 1);
      // (the groove between the two muscles of the breast, and the one of the croup)
      if (z > 0.4 && y < 1) out[2] = z - 0.014 * gs(x, 0.022) * sm(0.42, 0.52, z); else out[2] = z;
      out[0] = x; out[1] = y - (z < -0.36 && up ? 0.012 * gs(x, 0.02) * sm(-0.36, -0.5, z) : 0);
    } else { out[0] = x; out[1] = y; out[2] = z; out[3] = 0; }
    // (the neck: the long muscle of its side, the groove of the vein under it and the swell below the crest)
    if (s > 9) { const k = sm(9, 10.5, s) * sm(16, 14.5, s), m = k * Q[4] * (0.05 * gs(n - 0.02, 0.16) - 0.085 * gs(n + 0.42, 0.13) + 0.035 * gs(n - 0.55, 0.16)); out[0] += Math.sign(c) * m; out[3] += m; }
    return out;
  };
  // (the section of the trunk whose top is at z, for what lies on its back)
  const sOf = z => { let a = 0, b = TRUNK + 1; for (let k = 0; k < 22; k++) { const m = (a + b) / 2; if (lerp(sect(m)[3], sect(m)[1], 0.5) < z) a = m; else b = m; } return (a + b) / 2; };
  // How far out of the trunk a point is (under 0, inside), and the trunk's normal there
  const out = (x, y, z, n) => {
    const Q = sect(sOf(z)), my = lerp(Q[2], Q[0], Q[5]), h = (y > my ? Q[0] : Q[2]) - my, w = Q[4], a = x / w, b = (y - my) / Math.abs(h), r = Math.hypot(a, b) || 1e-6;
    if (n) n.set(a / w, b / Math.abs(h), 0).normalize();
    return (r - 1) * Math.min(w, Math.abs(h));
  };
  return { S, sect, at, sOf, out, flesh, ky, kx, kz };
}

// ---------- the coat ----------
const C = new THREE.Color(), C2 = new THREE.Color();
const TONES = {
  castano: { points: '#231a15', pointY: 0.5, belly: '#a5754a', muzzle: '#2b211c', star: 1, socks: [0, 0, 1, 0] },
  negro: { points: '#1b1817', pointY: 0.4, belly: '#3a302a', muzzle: '#1d1a19', star: 1, socks: [0, 0, 0, 0] },
  blanco: { points: '#b9b3aa', pointY: 0.36, belly: '#efebe4', muzzle: '#8d8078', flea: 1, socks: [0, 0, 0, 0] },
  tordo: { points: '#4b4a4a', pointY: 0.52, belly: '#c4c3c0', muzzle: '#4a4644', dapple: 1, star: 0, socks: [0, 0, 0, 0] },
  pio: { points: null, belly: null, muzzle: '#b99c90', patch: 1, star: 2, socks: [1, 1, 1, 1] },
  palomino: { points: null, belly: '#e6c48c', muzzle: '#9a7a5c', star: 2, socks: [0, 0, 1, 1] },
};
export function coatOfHorse(breed, [cb, cd, cl], tone) {
  const T = TONES[breed] || TONES.castano, c = v => (v ? new THREE.Color(tone(v)) : null);
  return { ...T, base: c(cb), spot: c(cd), hair: c(cl || cd), points: c(T.points), belly: c(T.belly), muzzle: c(T.muzzle), white: c('#eee9e0'), hoof: c('#2c2621'), horn: c('#8d7a62') };
}
// The coat at a point at rest (ny: which way it faces), into C
function coatAt(K, x, y, z, ny, leg = -1) {
  C.copy(K.base);
  if (K.belly) C.lerp(K.belly, 0.55 * sm(0.1, -0.8, ny) * sm(0.45, 0.6, y) + 0.2 * gs(z + 0.22, 0.08) * gs(y - 0.8, 0.09));
  if (ny > 0) C.multiplyScalar(1 - 0.13 * ny);
  if (K.dapple) {
    // (rings of light hair in the grey, most on the croup and the belly; the shoulders and the neck darker)
    const d = noise(x * 23 + 4, y * 23, z * 23), k = sm(0.5, 0.68, d) * (0.45 + 0.55 * sm(0.3, -0.3, z));
    C.lerp(K.spot, 0.34 * sm(0.46, 0.34, d) + 0.12); C.lerp(C2.set('#d9d7d2'), 0.6 * k * sm(0.45, 0.65, y));
  }
  if (K.flea) C.multiplyScalar(noise(x * 46, y * 46, z * 46) > 0.79 ? 0.8 : 1);
  if (K.patch) { const v = noise(x * 2.2 + 5.5, y * 3 + 11, z * 2.9 + 16.5) + 0.06 * (noise(x * 22, y * 22, z * 22) - 0.5); C.lerp(K.spot, sm(0.5, 0.535, v) * sm(0.42, 0.5, y)); }
  if (K.points && leg >= 0) C.lerp(K.points, sm(K.pointY + 0.08, K.pointY - 0.12, y + 0.05 * noise(z * 20, y * 9, x * 20)) * 0.92);
  if (leg >= 0 && K.socks[leg]) C.lerp(K.white, sm(0.012, -0.012, y - (leg > 1 ? 0.21 : 0.17) - 0.035 * (noise(Math.atan2(x - 0.12, z) * 2, leg * 3, 1) - 0.5)));
  return C.multiplyScalar(0.9 + 0.13 * noise(x * 9 + 3, y * 9, z * 9) + 0.07 * noise(x * 38, y * 22, z * 38));
}

// ---------- putting it together ----------
class Skin {
  constructor() { this.p = []; this.n = []; this.c = []; this.b = []; this.w = []; this.g = []; this.hi = []; this.lo = []; }
  get count() { return this.p.length / 3; }
  add(x, y, z, a = 0, b = 0, w = 0, gloss = 0.5) { this.p.push(x, y, z); this.n.push(0, 0, 0); this.c.push(1, 1, 1); this.b.push(a, b); this.w.push(w); this.g.push(gloss); }
  // The triangles of a grid ni x nj whose rows go round (round) or not, from vertex v0; far, every second one
  grid(v0, ni, nj, flip = false, round = true, lo = true) {
    const J = round ? nj : nj + 1, at = (i, j) => v0 + i * J + (round ? j % nj : j);
    for (const [st, out] of [[1, this.hi], [2, lo ? this.lo : null]]) {
      if (!out) continue;
      for (let i = 0; i < ni; i += st) for (let j = 0; j < nj; j += st) { const a = at(i, j), b = at(i, j + st), c = at(Math.min(ni, i + st), j), d = at(Math.min(ni, i + st), j + st); if (flip) out.push(a, b, c, b, d, c); else out.push(a, c, b, b, c, d); }
    }
  }
  // A lock of hair: fn(t, e, v) its edges (e -1, 1) and its ridge (0) at t along it; bones(t) [a, b, w]
  lock(fn, bones, col, seg, lo) {
    const v0 = this.count, v = [0, 0, 0];
    for (let i = 0; i <= seg; i++) for (const e of [-1, 0, 1]) {
      const t = i / seg, B = bones(t); fn(t, e, v); this.add(v[0], v[1], v[2], B[0], B[1], B[2], 0.6);
      C.copy(col).multiplyScalar((e ? 0.72 : 1.06) * (0.85 + 0.3 * hash(v0, 3, 1)) * (1 + 0.12 * t)); this.c.splice(-3, 3, C.r, C.g, C.b);
    }
    for (const [st, out] of [[1, this.hi], [seg, lo ? this.lo : null]]) if (out) for (let i = 0; i < seg; i += st) for (let j = 0; j < 2; j++) { const a = v0 + i * 3 + j, b = a + 1, c = a + st * 3, d = c + 1; out.push(a, b, c, b, d, c); }
  }
  normals(from = 0) {
    const { p, n, hi } = this;
    for (let i = 0; i < hi.length; i += 3) {
      const a = hi[i] * 3, b = hi[i + 1] * 3, c = hi[i + 2] * 3;
      if (a < from * 3) continue;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      for (const q of [a, b, c]) { n[q] += x; n[q + 1] += y; n[q + 2] += z; }
    }
    for (let i = from * 3; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  }
  // A shoe or a fetlock's hair, under leg L (M: in the sole's own space)
  shoe(L, geo, color, M, P, gloss = 0.35, root = null) {
    const hind = L > 1, v0 = this.count, h = (hind ? JH : JF).s[1], sd = L % 2 ? 1 : -1, x = sd * (hind ? 0.118 : 0.121) * (1 + (P.legX / 0.16 - 1) * 0.8), off = B_LEG + PER * L;
    this.piece(geo, color, new THREE.Matrix4().makeTranslation(x, 0.003, h).multiply(M), gloss, false);
    for (let i = v0; i < this.count; i++) {
      // (root: the coat it grows from, at its top; and it is in strands)
      if (root) { const y = this.p[i * 3 + 1], k = 0.85 * sm(0.07, 0.14, y), st = 0.72 + 0.4 * noise(Math.atan2(this.p[i * 3] - x, this.p[i * 3 + 2] - h) * 5 + 20, y * 6, L); for (let q = 0; q < 3; q++) this.c[i * 3 + q] = lerp(this.c[i * 3 + q], root[q ? (q > 1 ? 'b' : 'g') : 'r'], k) * st; }
      const B = keyOf(hind ? KEYH : KEYF, this.p[i * 3 + 1], off); this.b[i * 2] = B[0]; this.b[i * 2 + 1] = B[1]; this.w[i] = B[2]; }
  }
  // A finished piece that rides with the trunk (or bone a), with one colour
  piece(geo, color, M, gloss = 0, lo = true) {
    const v0 = this.count, p = geo.attributes.position, n = geo.attributes.normal, vc = geo.attributes.color, N3 = new THREE.Matrix3().getNormalMatrix(M), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M); this.add(v.x, v.y, v.z, 0, 0, 0, gloss);
      v.fromBufferAttribute(n, i).applyMatrix3(N3).normalize(); this.n.splice(-3, 3, v.x, v.y, v.z);
      const k = 0.8 + 0.2 * (0.5 + 0.5 * v.y);
      this.c.splice(-3, 3, color.r * k * (vc ? vc.getX(i) : 1), color.g * k * (vc ? vc.getY(i) : 1), color.b * k * (vc ? vc.getZ(i) : 1));
    }
    const m = geo.index ? geo.index.count : p.count;
    for (let i = 0; i < m; i++) { const q = v0 + (geo.index ? geo.index.getX(i) : i); this.hi.push(q); if (lo) this.lo.push(q); }
  }
}

// Which frames move a height of a leg, from its keys: [a, b, w] (off: where the leg's frames start)
function keyOf(KEY, y, off) {
  const b = k => (k < 0 ? 0 : off + k);
  if (y >= KEY[0][0]) return [0, 0, 0];
  for (let i = 1; i < KEY.length; i++) if (y >= KEY[i][0]) return [b(KEY[i - 1][1]), b(KEY[i][1]), (KEY[i - 1][0] - y) / (KEY[i - 1][0] - KEY[i][0])];
  return [b(5), b(5), 0];
}

// The finished vertices, colours and triangles of a breed and coat, made once (the models copy them); tack: what is merged with it
const CACHE = new Map();
function build(key, P, K, tack) {
  if (CACHE.has(key)) return CACHE.get(key);
  if (CACHE.size > 24) CACHE.clear();
  const F = formOf(P), G = new Skin(), v = [0, 0, 0];
  // The trunk and the neck
  const NS = 60, NJ = 32, top = SECT.length - 1, shade = [];
  for (let i = 0; i <= NS; i++) {
    const s = i / NS * top, r = s - TRUNK, k = Math.floor(r);
    for (let j = 0; j < NJ; j++) {
      F.at(s, j / NJ * TAU, v); shade.push(v[3]);
      let a = 0, b = 0, w = 0;
      if (r > 0) { a = k < 1 ? 0 : B_NECK + k - 1; b = B_NECK + Math.min(NECK - 1, k); w = r - k; if (k >= NECK) { a = b; w = 0; } }
      else {
        // (the skin over the shoulder blade and the haunch goes a little with the leg)
        const side = sm(0.06, 0.15, Math.abs(v[0])), f = side * gs(v[2] - 0.36, 0.07) * gs(v[1] - 0.85, 0.13) * 0.6, h = side * gs(v[2] + 0.4, 0.085) * gs(v[1] - 0.82, 0.11) * 0.5, right = v[0] > 0 ? 1 : 0;
        if (f > 0.03) { b = B_LEG + PER * right; w = f; } else if (h > 0.03) { b = B_LEG + PER * (2 + right); w = h; }
      }
      G.add(v[0], v[1], v[2], a, b, w, 0.55);
    }
  }
  G.grid(0, NS, NJ, true);
  // The legs: model order, front -x, front +x, back -x, back +x
  const nTrunk = G.count, NL = 14, legAt = [], flesh = shade;
  for (let L = 0; L < 4; L++) {
    const hind = L > 1, T = hind ? HIND : FORE, KEY = hind ? KEYH : KEYF, sd = L % 2 ? 1 : -1, off = B_LEG + PER * L, v0 = G.count, R = [];
    for (let i = 0; i < T.length; i++) { R.push(T[i]); const n = T[i + 1]; if (n && i < 8 && T[i][0] - n[0] > 0.045) R.push([0, 1, 2, 3, 4].map(q => cr((T[i - 1] || T[i])[q], T[i][q], n[q], (T[i + 2] || n)[q], 0.5))); }
    if (R.length % 2 === 0) R.splice(1, 0, R[0].map((q, i) => (q + R[1][i]) / 2));
    legAt.push(v0);
    for (const [y, z, hz, hx, xc] of R) {
      const th = sm(0.55, 0.75, y), k = lerp(P.bone, P.muscle, th), up = sm(0.62, 0.8, y), kk = y < COR + 0.001 ? 1 + (P.bone - 1) * 0.75 : k;
      for (let j = 0; j < NL; j++) {
        const a = j / NL * TAU, c = Math.cos(a), s = Math.sin(a);
        // (the point of the hock and the tendons behind; the hoof's wall flat at the heel; the gaskin and the forearm fuller outside)
        let dz = s * hz * kk, dx = c * hx * kk * (1 + 0.12 * up * (c > 0 ? 1 : 0));
        if (hind && s < 0) dz *= 1 + 0.3 * gs(y - 0.445, 0.022);
        if (s < 0 && y > 0.12 && y < 0.35) dx *= 1 - 0.25 * s * s;
        if (y <= COR && s < 0) dz *= 0.82;
        const x = xc * (1 + (P.legX / 0.16 - 1) * 0.8) + dx, z2 = z + dz, B = keyOf(KEY, y, off);
        G.add(sd * x, y, z2, B[0], B[1], B[2], y < COR ? 0.36 : 0.55);
      }
    }
    // (the far side is a mirror: its triangles turned round)
    G.grid(v0, R.length - 1, NL, sd > 0);
  }
  const nLegs = G.count;
  // The tail: the dock and its hair, in strands, down to the hocks
  const hiD = Math.max(0, P.dock), tl = P.tlen, T0 = [P.by + 0.172 * F.ky, -0.588 * F.kz];
  const TP = [[0, 0.03], [0.012 + 0.05 * hiD, -0.035], [-0.035 + 0.09 * hiD, -0.078 - 0.04 * hiD], [-0.15 * tl + 0.1 * hiD, -0.103 - 0.08 * hiD], [-0.32 * tl + 0.06 * hiD, -0.1 - 0.09 * hiD], [-0.5 * tl, -0.092 - 0.08 * hiD], [-0.68 * tl, -0.08 - 0.07 * hiD]].map(([y, z]) => [T0[0] + y, T0[1] + z]);
  const TR = [0.03, 0.033, 0.036, 0.047, 0.054, 0.045, 0.014].map((r, i) => r * (i < 2 ? 1 : 0.5 + 0.5 * P.tail)), NT = 18, NK = 12, t0 = G.count;
  const tailAt = t => { const i = Math.min(TAILS - 2, Math.floor(t)), u = t - i, q = k => TP[clamp(k, 0, TAILS - 1)]; return [cr(q(i - 1)[0], q(i)[0], q(i + 1)[0], q(i + 2)[0], u), cr(q(i - 1)[1], q(i)[1], q(i + 1)[1], q(i + 2)[1], u), lerp(TR[i], TR[i + 1], u)]; };
  const tailB = t => { const i = Math.min(TAILS - 2, Math.floor(t)); return [B_TAIL + i, B_TAIL + i + 1, t - i]; };
  for (let i = 0; i <= NT; i++) {
    const t = i / NT * (TAILS - 1), [y, z, r] = tailAt(t), q = tailAt(Math.min(TAILS - 1, t + 0.1)), p = tailAt(Math.max(0, t - 0.1)), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, ny = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l, B = tailB(t);
    for (let j = 0; j < NK; j++) {
      const a = j / NK * TAU, st = noise(Math.cos(a) * 3 + 2, Math.sin(a) * 3, t * 0.4 + 6), k = r * (0.75 + 0.5 * st) * (i === NT ? 0.4 : 1), drop = 0.09 * st * sm(4, 6, t);
      G.add(Math.cos(a) * k * 0.9, y + Math.sin(a) * k * ny - drop, z + Math.sin(a) * k * nz, B[0], B[1], B[2], 0.6);
      C.copy(K.hair).multiplyScalar(0.66 + 0.5 * st); if (t < 0.7) C.lerp(K.base, 1 - t / 0.7); G.c.splice(-3, 3, C.r, C.g, C.b);
    }
  }
  G.grid(t0, NT, NK);
  for (let i = 0; i < 14; i++) {
    const a = i / 14 * TAU + 0.3, s0 = 1 + 2.2 * hash(i, 1, 2), s1 = Math.min(TAILS - 1.02, s0 + 2.6 + 1.4 * hash(i, 2, 2)), wd = 0.016 + 0.008 * hash(i, 5, 1), ex = 0.1 * hash(i, 7, 7) * tl;
    G.lock((t, e, o) => { const s = lerp(s0, s1, t), [y, z, r] = tailAt(s), R = r * (0.95 + 0.25 * Math.sin(t * 2.6)) + (e ? 0 : 0.007), b = a + e * wd / Math.max(0.02, r) * (1 - 0.8 * t * t); o[0] = Math.cos(b) * R; o[1] = y - ex * t * t; o[2] = z + Math.sin(b) * R; }, t => tailB(lerp(s0, s1, t)), K.hair, 4, false);
  }
  // The mane: locks over the crest, to one side (a pony's and a draft horse's, to both), each hanging from its piece of neck
  const NM = P.foal ? 20 : 27, HL = (P.foal ? 0.3 : 1) * (0.74 + 0.26 * P.lock), from = TRUNK + 1.3, to = top - 0.75, two = P.mane, roots = [];
  for (const [sd, every, len] of [[1, 1, 1.2], [-1, 1, P.foal ? 1 : 0.72 + 0.4 * two]]) for (let i = 0; i < NM; i += every) {
    const s = lerp(from, to, (i + 0.5) / NM), h = hash(i, sd + 2, 4), thick = (P.foal ? 0.7 : 1) * (1 + 0.35 * two), L = (0.95 + 0.45 * h) * len * HL * (1 - 0.12 * sm(0.75, 1, i / NM)), wd = 0.36, v0 = G.count;
    G.lock((t, e, o) => {
      const r = t * L, th = Math.PI / 2 - r * 1.5 + 0.12, ss = clamp(s + e * wd * (1 - 0.75 * t * t) - 0.95 * r, TRUNK - 0.5, top); F.at(ss, th, o);
      const lift = t ? (0.001 + ((e ? 0.0055 : 0.0135) + 0.006 * Math.sin(Math.PI * Math.min(1, t * 1.1)) * (0.5 + h)) * sm(0, 0.5, t)) * thick : e ? -0.008 : 0.004; o[0] = o[0] * sd + sd * lift * Math.sin(Math.min(1.4, r * 1.6 + 0.25)); o[1] += 0.35 * lift * Math.cos(Math.min(1.4, r * 1.6));
    }, t => {
      // (it follows the piece of neck it lies on, not its root's: a nod never pulls it off the skin)
      const q = s - 0.95 * t * L - TRUNK - 1, at = clamp(q, 0, NECK - 1.001), bone = Math.floor(at), B = t < 0.3 ? B_NECK : B_HAIR;
      return q < 0 && t < 0.3 ? [0, B_NECK, clamp(q + 1, 0, 1)] : [B + bone, B + bone + 1, at - bone];
    }, K.hair, 4, true);
    roots.push([v0, sd]);
    if (sd < 0) for (const I of [G.hi, G.lo]) { const n = (I === G.hi ? 4 : 1) * 12; for (let q = I.length - n; q < I.length; q += 3) { const x = I[q + 1]; I[q + 1] = I[q + 2]; I[q + 2] = x; } }
  }
  G.normals();
  // (the inside of the mane by its roots: seen over the crest, hair and not the sky behind)
  for (const [v0, sd] of roots) for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { const a = v0 + i * 3 + j, b = a + 1, c = a + 3, d = c + 1; if (sd > 0) G.hi.push(a, c, b, b, c, d); else G.hi.push(a, b, c, b, d, c); }
  // (where a leg comes out of the trunk its light is the trunk's, so no seam is seen)
  const N = new THREE.Vector3();
  for (let i = nTrunk; i < nLegs; i++) {
    const x = G.p[i * 3], y = G.p[i * 3 + 1], z = G.p[i * 3 + 2];
    if (y < 0.55) continue;
    const k = 1 - sm(0.006, 0.06, F.out(x, y, z, N));
    if (k > 0) { N.set(lerp(G.n[i * 3], N.x, k), lerp(G.n[i * 3 + 1], N.y, k), lerp(G.n[i * 3 + 2], N.z, k)).normalize(); G.n[i * 3] = N.x; G.n[i * 3 + 1] = N.y; G.n[i * 3 + 2] = N.z; }
  }
  for (let i = 0; i < nLegs; i++) {
    const x = G.p[i * 3], y = G.p[i * 3 + 1], z = G.p[i * 3 + 2], ny = G.n[i * 3 + 1];
    let leg = -1;
    if (i >= nTrunk) { leg = 3; while (legAt[leg] > i) leg--; }
    if (leg >= 0 && y < COR) { C.copy(K.socks[leg] ? K.horn : K.hoof).multiplyScalar(0.8 + 0.35 * noise(y * 130, 1, leg)); }
    else {
      coatAt(K, Math.abs(x) * (K.patch ? Math.sign(x) || 1 : 1), y, z, ny, leg);
      // (the dark creases: between the legs, the elbow, the groin)
      if (y < 0.78 && y > 0.55 && Math.abs(x) < 0.1) C.multiplyScalar(0.8 + 0.2 * sm(0.03, 0.1, Math.abs(x)));
      if (leg >= 0 && y < 0.075) C.multiplyScalar(0.8);
      if (leg >= 0 && y > 0.58) C.multiplyScalar(1 + clamp(F.flesh(y, z) * 13, -0.2, 0.1) * sm(0.58, 0.72, y));
      if (leg < 0) {
        // (the hollows between the muscles a little darker than their swell; and the roots of the mane, dark under its locks)
        C.multiplyScalar(1 + clamp(flesh[i] * 13, -0.2, 0.1));
        const sc = Math.floor(i / NJ) / NS * top, th = Math.abs(i % NJ / NJ * TAU - Math.PI / 2), k = sm(TRUNK + 1, TRUNK + 1.6, sc) * sm(MANE_IN + 0.3, MANE_IN - 0.15, th + 0.25 * (noise(sc * 6, x < 0 ? 3 : 8, 2) - 0.5));
        if (k > 0) { C.lerp(C2.copy(K.hair).multiplyScalar(0.8), k); if (k > 0.5) G.g[i] = 0.62; }
      }
    }
    const k = 0.8 + 0.2 * (0.5 + 0.5 * ny);
    G.c[i * 3] = C.r * k; G.c[i * 3 + 1] = C.g * k; G.c[i * 3 + 2] = C.b * k;
  }
  tack(G, F);
  const n = G.count, list = [];
  for (let i = 0; i < n; i++) if (G.b[i * 2] || (G.b[i * 2 + 1] && G.w[i])) list.push(i);
  const moving = list.length ? list[list.length - 1] + 1 : 0;
  const out = { F, moving, pos: new Float32Array(G.p), nor: new Float32Array(G.n), col: new Float32Array(G.c), gloss: new Float32Array(G.g), idx: new Uint16Array([...G.hi, ...G.lo]), hi: G.hi.length, lo: G.lo.length, list: new Uint16Array(list), ba: new Uint8Array(n), bb: new Uint8Array(n), w: new Float32Array(G.w), tail: TP, P };
  for (let i = 0; i < n; i++) { out.ba[i] = G.b[i * 2]; out.bb[i] = G.b[i * 2 + 1]; }
  CACHE.set(key, out);
  return out;
}

// Hind leg: the stifle and the hock fold together; how long the leg is and where its fetlock points for each fold, once
const HF = { n: 26, from: -0.5, step: 0.1, len: [], ang: [] };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], rot = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a)], HOCK = 0.95;
for (let i = 0; i < HF.n; i++) { const f = HF.from + i * HF.step, a = sub(JH.st, JH.a), b = rot(sub(JH.k, JH.st), f), c = rot(sub(JH.f, JH.k), f * (1 - HOCK)), p = [a[0] + b[0] + c[0], a[1] + b[1] + c[1]]; HF.len.push(Math.hypot(...p)); HF.ang.push((Math.atan2(p[1], p[0]) + TAU) % TAU); }   // (all about π: never across the jump of atan2)
const L1 = Math.hypot(...sub(JF.k, JF.a)), L2 = Math.hypot(...sub(JF.f, JF.k)), A1 = Math.atan2(...sub(JF.k, JF.a).reverse()), A2 = Math.atan2(...sub(JF.f, JF.k).reverse());
const SLIP = 0.022;   // (m: how far the shoulder blade slides to reach)
const wrap = a => a - TAU * Math.round(a / TAU);

// The mesh, in u.body, and its rig in u.skin
export function skinOf(u, key, P, K, material, tack) {
  const D = build(key, P, K, tack), g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(D.pos.slice(), 3), nor = new THREE.BufferAttribute(D.nor.slice(), 3);
  pos.setUsage(THREE.DynamicDrawUsage); nor.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('color', new THREE.BufferAttribute(D.col, 3));
  g.setIndex(new THREE.BufferAttribute(D.idx, 1)); g.setDrawRange(0, D.hi);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0.08), 1.35); g.boundingBox = new THREE.Box3(new THREE.Vector3(-0.35, -0.1, -1), new THREE.Vector3(0.35, 1.7, 1.2));
  const o = new THREE.Mesh(g, material);
  o.castShadow = true; o.receiveShadow = false;
  u.body.add(o);
  u.skin = { D, o, pos, nor, M: new Float32Array(BONES * 12), n: 0, seen: -1, dist: 0, far: false, ph: 0, go: 0, lp: [0, 0.5, 0.75, 0.25].map(q => q * TAU), tx: new Float32Array(TAILS), tz: new Float32Array(TAILS), legs: Array.from({ length: 4 }, () => ({ z: 0, y: 0, pitch: 0 })), inv: new THREE.Matrix4() };
  o.onBeforeRender = see; if ('onBeforeShadow' in o) o.onBeforeShadow = seeShadow;
  o.userData.horseSkin = u;
  return o;
}
const V = new THREE.Vector3(), MV = new THREE.Matrix4();
function see(r, s, cam) { const S = this.userData.horseSkin.skin; S.seen = S.n; const e = this.matrixWorld.elements, c = cam.matrixWorld.elements; S.dist = Math.hypot(e[12] - c[12], e[13] - c[13], e[14] - c[14]); }
function seeShadow() { const S = this.userData.horseSkin.skin; S.shade = S.n; }

// ---------- bending ----------
let M = null;   // (the frames being filled)
// Frame i: a turn a about x of what was at rest about (ry, rz), that point now at (y, z); dx aside
function frame(i, a, ry, rz, y, z, dx = 0) {
  const c = Math.cos(a), s = Math.sin(a), k = i * 12;
  M[k] = 1; M[k + 1] = 0; M[k + 2] = 0; M[k + 3] = dx;
  M[k + 4] = 0; M[k + 5] = c; M[k + 6] = -s; M[k + 7] = y - c * ry + s * rz;
  M[k + 8] = 0; M[k + 9] = s; M[k + 10] = c; M[k + 11] = z - s * ry - c * rz;
}
// (a lock of the mane: turned a about the crest, wide times as far out, long times as long)
function hair(i, a, wide, long, ry, rz, y, z) {
  const c = Math.cos(a), s = Math.sin(a), k = i * 12;
  M[k] = wide; M[k + 1] = 0; M[k + 2] = 0; M[k + 3] = 0;
  M[k + 4] = 0; M[k + 5] = c * long; M[k + 6] = -s; M[k + 7] = y - M[k + 5] * ry + s * rz;
  M[k + 8] = 0; M[k + 9] = s * long; M[k + 10] = c; M[k + 11] = z - M[k + 9] * ry - c * rz;
}
// (and a turn az about z after it: the tail swung)
function frameZ(i, a, az, ry, rz, x, y, z) {
  const c = Math.cos(a), s = Math.sin(a), d = Math.cos(az), e = Math.sin(az), k = i * 12;
  M[k] = d; M[k + 1] = -e * c; M[k + 2] = e * s; M[k + 4] = e; M[k + 5] = d * c; M[k + 6] = -d * s; M[k + 8] = 0; M[k + 9] = s; M[k + 10] = c;
  M[k + 3] = x - M[k + 1] * ry - M[k + 2] * rz; M[k + 7] = y - M[k + 5] * ry - M[k + 6] * rz; M[k + 11] = z - s * ry - c * rz;
}
function bend(S) {
  const { D } = S, p0 = D.pos, n0 = D.nor, P = S.pos.array, N = S.nor.array, { list, ba, bb, w } = D;
  for (let q = 0; q < list.length; q++) {
    const i = list[q], j = i * 3, x = p0[j], y = p0[j + 1], z = p0[j + 2], a = n0[j], b = n0[j + 1], c = n0[j + 2], k1 = bb[i] * 12, w1 = w[i], w0 = 1 - w1, k0 = ba[i] * 12;
    if (!w1) {   // (half of them follow one frame alone)
      P[j] = M[k0] * x + M[k0 + 1] * y + M[k0 + 2] * z + M[k0 + 3]; P[j + 1] = M[k0 + 4] * x + M[k0 + 5] * y + M[k0 + 6] * z + M[k0 + 7]; P[j + 2] = M[k0 + 8] * x + M[k0 + 9] * y + M[k0 + 10] * z + M[k0 + 11];
      N[j] = M[k0] * a + M[k0 + 1] * b + M[k0 + 2] * c; N[j + 1] = M[k0 + 4] * a + M[k0 + 5] * b + M[k0 + 6] * c; N[j + 2] = M[k0 + 8] * a + M[k0 + 9] * b + M[k0 + 10] * c;
      continue;
    }
    const m0 = M[k0] * w0 + M[k1] * w1, m1 = M[k0 + 1] * w0 + M[k1 + 1] * w1, m2 = M[k0 + 2] * w0 + M[k1 + 2] * w1, m4 = M[k0 + 4] * w0 + M[k1 + 4] * w1, m5 = M[k0 + 5] * w0 + M[k1 + 5] * w1, m6 = M[k0 + 6] * w0 + M[k1 + 6] * w1, m8 = M[k0 + 8] * w0 + M[k1 + 8] * w1, m9 = M[k0 + 9] * w0 + M[k1 + 9] * w1, m10 = M[k0 + 10] * w0 + M[k1 + 10] * w1;
    P[j] = m0 * x + m1 * y + m2 * z + M[k0 + 3] * w0 + M[k1 + 3] * w1;
    P[j + 1] = m4 * x + m5 * y + m6 * z + M[k0 + 7] * w0 + M[k1 + 7] * w1;
    P[j + 2] = m8 * x + m9 * y + m10 * z + M[k0 + 11] * w0 + M[k1 + 11] * w1;
    N[j] = m0 * a + m1 * b + m2 * c; N[j + 1] = m4 * a + m5 * b + m6 * c; N[j + 2] = m8 * a + m9 * b + m10 * c;   // (the shader makes them unit)
  }
  for (const A of [S.pos, S.nor]) { A.clearUpdateRanges(); A.addUpdateRange(0, D.moving * 3); A.needsUpdate = true; }
}
// How each gait goes: its legs' order (in turns, the model's order), how long a stride is at its own speed and how slow it gets shorter,
// how far a planted hoof goes under the body each way, how high it lifts, how much the body rises and how much lower it goes
const T4 = a => a.map(f => f * TAU);
const GAIT = [
  { legs: T4([0, 0.5, 0.75, 0.25]), stride: 2.4, ref: 3.4, short: 1.1, reach: 0.3, lift: 0.075, bob: 0, low: 0.012 },
  { legs: T4([0, 0.5, 0.5, 0]), stride: 2.8, ref: 5.6, short: 1.7, reach: 0.28, lift: 0.14, bob: 0.03, low: 0.018 },
  { legs: T4([0.6, 0.5, 0.09, 0]), stride: 4.2, ref: 10.4, short: 2.8, reach: 0.31, lift: 0.2, bob: 0.05, low: 0.04 },
  { legs: T4([0.35, 0, 0.7, 0.35]), stride: 3.3, ref: 7.6, short: 2.4, reach: 0.3, lift: 0.17, bob: 0.045, low: 0.034 },
];
export const strideOf = (gait, speed) => { const G = GAIT[gait]; return lerp(G.short, G.stride, clamp((speed - 0.9) / (G.ref - 0.9), 0, 1)); };
export const gaitOf = (speed, was) => (speed < (was === 0 ? 2.5 : 2.1) ? 0 : speed < (was === 1 ? 5.2 : 4.7) ? 1 : speed < (was === 3 ? 8.8 : 8.2) ? 3 : 2);

// Each frame, once the pivots are posed. speed by its size (m/s of an Español), gait 0..3 or undefined (a horse nobody rides: by its
// speed); free: that it goes by itself (its own phase, and its trunk's rise); act: how much the pivots' legs rule (0..1, the rear, the bow…)
export function stepHorse(u, speed, t, dt, gait, act) {
  const S = u.skin, free = gait === undefined, far = S.dist, moving = speed > 0.12;
  S.n++;
  // (the same detail again as it was until it is clearly nearer or further)
  if (S.o.onBeforeRender === see) {
    const lo = far > HORSE_Q.near * (S.far ? 0.92 : 1.08);
    if (lo !== S.far) { S.far = lo; S.o.geometry.setDrawRange(lo ? S.D.hi : 0, lo ? S.D.lo : S.D.hi); const H = u.headMesh; if (H && u.headLo) H.geometry.setDrawRange(0, lo ? u.headLo : Infinity); }
  }
  const g = free ? (S.gait = gaitOf(speed, S.gait)) : gait, G = GAIT[g], ease = Math.min(1, dt * 5), stride = strideOf(g, speed);
  S.stride = S.stride ? S.stride + (stride - S.stride) * ease : stride;
  for (let i = 0; i < 4; i++) S.lp[i] += Math.atan2(Math.sin(G.legs[i] - S.lp[i]), Math.cos(G.legs[i] - S.lp[i])) * ease;
  const prev = S.ph;
  S.ph = free || u.gaitPhase === undefined ? (S.ph + dt * TAU * speed / S.stride) % TAU : u.gaitPhase;
  S.go += ((moving ? 1 : 0) - S.go) * Math.min(1, dt * (moving ? 8 : 5));
  if (S.go < 1e-3) S.go = 0;
  S.low = (S.low || 0) + (G.low - (S.low || 0)) * ease;
  if (free) {
    // (the hooves that landed, and the trunk's rise: the trot twice a stride, the canter once)
    u.hits = 0; u.phase = S.ph;
    if (speed > 0.9) for (let i = 0; i < 4; i++) if (phaseOf(S.ph + S.lp[i]) < 0.5 && phaseOf(prev + S.lp[i]) > 0.5) u.hits++;
    S.bob = (S.bob || 0) + (G.bob - (S.bob || 0)) * ease;
    if (!act) u.body.position.y = S.go * (S.bob * (g === 1 ? Math.abs(Math.sin(S.ph)) : 0.5 + 0.5 * Math.sin(S.ph)) - S.low);
  } else if (S.go && act < 1) {
    // (the pivots' hips stay where they were)
    const d = S.low * S.go * (1 - act), B = u.body; B.position.y -= d; u.bob = (u.bob || 0) - d;
    for (const l of u.legs) l.hip.position.y += d;
  }
  // (out of view, nothing is bent; far, every second or fourth time)
  const since = S.n - Math.max(S.seen, S.shade ?? -1);
  if (S.o.onBeforeRender === see && S.seen >= 0 && since > 2 && S.n > 4) return;
  const every = far > 45 ? 4 : far > HORSE_Q.near ? 2 : 1;
  if (every > 1 && S.n % every && !act && S.o.onBeforeRender === see) return;
  pose(u, S, G, t, dt * every, act);
}
const phaseOf = a => { const c = (a - TAU * 0.75) / TAU; return c - Math.floor(c); };
function pose(u, S, G, t, dt, act) {
  M = S.M;
  if (!M[0]) { M[0] = M[5] = M[10] = 1; }   // (frame 0, the trunk's: still)
  neck(u, S, t);
  tail(u, S, t, dt);
  u.body.updateMatrix(); S.inv.copy(u.body.matrix).invert();
  for (let i = 0; i < 4; i++) leg(u, S, G, i, act);
  bend(S);
}
// The neck: each section turns about its base, more the further up (so it bends at the withers when it grazes); the last ones go with the head
function neck(u, S, t) {
  const r = u.rig, da = u.neck.rotation.x - r.a0, st = u.neck.scale.y, Q = S.D.F.S, hy = u.head.position.y, hz = u.head.position.z, hx = u.head.rotation.x, run = (u.gk || 0) * S.go, sp = Math.min(1, S.go);
  for (let i = 0; i < NECK; i++) {
    const f = (i + 1) / NECK, e = f * (2 - f), q = Q[TRUNK + 1 + i], cy = (q[0] + q[2]) / 2, cz = (q[1] + q[3]) / 2, a = da * e, c = Math.cos(a), s = Math.sin(a), k = 1 + (st - 1) * f;
    const y0 = (cy - r.by) * k, z0 = (cz - r.bz) * k;
    let y = r.by + c * y0 - s * z0, z = r.bz + s * y0 + c * z0, b = a;
    const turn = f > 0.7 ? (f - 0.7) / 0.3 : 0;
    if (turn) { const w = (hx - a) * 0.6 * turn, dy = y - hy, dz = z - hz, cc = Math.cos(w), ss = Math.sin(w); y = hy + cc * dy - ss * dz; z = hz + ss * dy + cc * dz; b += w; }
    frame(B_NECK + i, b, cy, cz, y, z);
    // (its hair: from the crest, hanging towards the ground more than the neck does, and flying at speed)
    const cb = Math.cos(b), sb = Math.sin(b), ty = y + cb * (q[0] - cy) - sb * (q[1] - cz), tz = z + sb * (q[0] - cy) + cb * (q[1] - cz);
    // (the same both sides: opened, it stands off the neck and its tips rise)
    const wind = 0.02 * Math.sin(t * 1.3 + u.seed + i * 0.7) + sp * 0.05 * Math.sin(S.ph * (G2(u) ? 1 : 2) - i * 0.5) + run * (0.1 + 0.06 * Math.sin(S.ph - i * 0.6));
    hair(B_HAIR + i, b * 0.78 + run * (0.42 + 0.1 * Math.sin(S.ph - i * 0.6)), 1.02 + Math.max(0, wind) + 0.1 * Math.min(1, Math.abs(b)), 1 - 0.8 * Math.max(0, wind), q[0], q[1], ty, tz);
  }
}
const G2 = u => (u.gk || 0) > 0.2;
// The tail: each piece follows the one above it a little later
function tail(u, S, t, dt) {
  const T = S.D.tail, R = u.tail.rotation, k = Math.min(1, dt * 9);
  let y = T[0][0], z = T[0][1], x = 0;
  for (let i = 0; i < TAILS; i++) {
    const f = i / (TAILS - 1);
    S.tx[i] += ((i ? S.tx[i - 1] : R.x) - S.tx[i]) * (i ? k : 1); S.tz[i] += ((i ? S.tz[i - 1] : R.z) - S.tz[i]) * (i ? k : 1);
    const a = S.tx[i] * (1.25 - 0.5 * f), az = S.tz[i] * (0.35 + 0.9 * f) + 0.03 * Math.sin(t * 2.3 + u.seed - f * 3);
    if (i) { const dy = T[i][0] - T[i - 1][0], dz = T[i][1] - T[i - 1][1], c = Math.cos(a), s = Math.sin(a), l = c * dy - s * dz; y += l * Math.cos(az); x -= l * Math.sin(az); z += s * dy + c * dz; }
    frameZ(B_TAIL + i, a, az, T[i][0], T[i][1], x, y, z);
  }
}
// A leg: where its hoof is (planted, going back at the ground's speed, or in the air going forward) and how it reaches it
function leg(u, S, G, i, act) {
  const hind = i > 1, J = hind ? JH : JF, L = S.legs[i], l = u.legs[i], reach = G.reach, duty = Math.min(0.66, 2 * reach / S.stride), c = phaseOf(S.ph + S.lp[i]), go = S.go;
  let z, y = 0, pitch = 0;
  if (c < duty) { const q = c / duty; z = reach - 2 * reach * q; pitch = 0.5 * sm(0.72, 1, q); }
  else {
    const q = (c - duty) / (1 - duty), v = -Math.min(2.2, 2 * reach * (1 - duty) / duty) * 0.55, q2 = q * q, q3 = q2 * q;
    z = (2 * q3 - 3 * q2 + 1) * -reach + (q3 - 2 * q2 + q) * v + (3 * q2 - 2 * q3) * reach + (q3 - q2) * v;
    y = G.lift * (hind ? 0.85 : 1) * Math.sin(Math.PI * Math.min(1, q ** 0.85)); pitch = 0.5 + 0.75 * sm(0, 0.25, q) - 1.33 * sm(0.4, 0.95, q) + 0.08 * sm(0.95, 1, q);
  }
  z = J.s[1] + (z + J.mid) * go; y *= go; pitch *= go;
  let x = 0;
  if (act > 0) {
    // (a trick, a slide, a stumble: the pivots say where the hoof is)
    l.hip.updateMatrix(); l.knee.updateMatrix();
    V.set(0, -l.knee.position.y - u.hipRest[i], hind ? -l.knee.position.y * 0.24 : l.knee.position.y * 0.03).applyMatrix4(MV.multiplyMatrices(l.hip.matrix, l.knee.matrix)).applyMatrix4(u.body.matrix);
    const fy = Math.max(0, V.y); z = lerp(z, V.z + (J.s[1] - (hind ? -0.38 : 0.387)), act); y = lerp(y, fy, act); pitch = lerp(pitch, 0.9 * sm(0.03, 0.2, fy), act);
  }
  // From the toe, the fetlock; in the trunk's space (which rises, rolls and leans over planted hooves)
  const side = i % 2 ? 1 : -1, xr = side * 0.12 * (1 + (S.D.P.legX / 0.16 - 1) * 0.8), E = S.inv.elements;
  let fy, fz, dx, hoofA;
  const toe = J.t[1] - J.s[1], B = u.body.rotation.x;
  for (let pass = 0; ; pass++) {
    const cp = Math.cos(pitch), sp = Math.sin(pitch), ry = J.f[0], rz = J.f[1] - J.t[1], wy = y + cp * ry - sp * rz, wz = z + toe + sp * ry + cp * rz;
    fy = E[1] * xr + E[5] * wy + E[9] * wz + E[13]; fz = E[2] * xr + E[6] * wy + E[10] * wz + E[14];
    dx = E[0] * xr + E[4] * 0 + E[8] * wz + E[12] - xr;
    const D = Math.hypot(fy - J.a[0], fz - J.a[1]), max = hind ? HF.len[0] : L1 + L2 + SLIP, over = D - max;
    if (pass || over < 0 || act > 0.5) break;
    pitch = Math.min(0.75, pitch + over * 6);   // (it would not reach: the heel comes up over the toe)
  }
  hoofA = pitch - B;
  const off = B_LEG + PER * i, kx = h => dx * (1 - h / 1.1);
  if (hind) {
    const ay = J.a[0], az = J.a[1];
    let vy = fy - ay, vz = fz - az, D = Math.hypot(vy, vz);
    const D2 = clamp(D, HF.len[HF.n - 1], HF.len[0]);
    fy = ay + vy * D2 / D; fz = az + vz * D2 / D;
    let n = 0; while (n < HF.n - 2 && HF.len[n + 1] > D2) n++;
    const q = clamp((HF.len[n] - D2) / (HF.len[n] - HF.len[n + 1]), 0, 1), f = HF.from + (n + q) * HF.step, b = wrap(Math.atan2(vz, vy) - lerp(HF.ang[n], HF.ang[n + 1], q)), a2 = b + f, a3 = b + f * (1 - HOCK);
    const sy = ay + Math.cos(b) * (J.st[0] - ay) - Math.sin(b) * (J.st[1] - az), sz = az + Math.sin(b) * (J.st[0] - ay) + Math.cos(b) * (J.st[1] - az);
    const c3 = Math.cos(a3), s3 = Math.sin(a3), ky = fy + c3 * (J.k[0] - J.f[0]) - s3 * (J.k[1] - J.f[1]), kz = fz + s3 * (J.k[0] - J.f[0]) + c3 * (J.k[1] - J.f[1]);
    frame(off, b, ay, az, ay, az, 0); frame(off + 6, (b + a2) / 2, J.st[0], J.st[1], sy, sz, kx(0.66)); frame(off + 1, a2, J.st[0], J.st[1], sy, sz, kx(0.6));
    frame(off + 2, (a2 + a3) / 2, J.k[0], J.k[1], ky, kz, kx(0.43)); frame(off + 3, a3, J.k[0], J.k[1], ky, kz, kx(0.3));
    frame(off + 4, (a3 + hoofA) / 2, J.f[0], J.f[1], fy, fz, kx(0.12)); frame(off + 5, hoofA, J.f[0], J.f[1], fy, fz, dx);
  } else {
    // (the shoulder blade swings half of the way, and carries the elbow)
    const ty = J.top[0], tz = J.top[1], b = clamp(-0.5 * Math.atan2(fz - J.a[1], J.a[0] - fy), -0.32, 0.32), cb = Math.cos(b), sb = Math.sin(b);
    let ay = ty + cb * (J.a[0] - ty) - sb * (J.a[1] - tz), az = tz + sb * (J.a[0] - ty) + cb * (J.a[1] - tz), vy = fy - ay, vz = fz - az, D = Math.hypot(vy, vz);
    const slip = clamp(D - L1 - L2 + 0.0005, 0, SLIP) / D;   // (a little further: the blade slides down over the ribs)
    ay += vy * slip; az += vz * slip; vy = fy - ay; vz = fz - az; D = Math.hypot(vy, vz);
    const D2 = clamp(D, 0.16, L1 + L2 - 0.0004);
    fy = ay + vy * D2 / D; fz = az + vz * D2 / D;
    const p1 = Math.atan2(vz, vy) - Math.acos(clamp((L1 * L1 + D2 * D2 - L2 * L2) / (2 * L1 * D2), -1, 1)), ky = ay + Math.cos(p1) * L1, kz = az + Math.sin(p1) * L1, a1 = wrap(p1 - A1), a2 = wrap(Math.atan2(fz - kz, fy - ky) - A2);
    frame(off, b, ty, tz, ty, tz, 0); frame(off + 6, b, ty, tz, ty, tz, 0); frame(off + 1, a1, J.a[0], J.a[1], ay, az, kx(0.6));
    frame(off + 2, (a1 + a2) / 2, J.k[0], J.k[1], ky, kz, kx(0.37)); frame(off + 3, a2, J.k[0], J.k[1], ky, kz, kx(0.25));
    frame(off + 4, (a2 + hoofA) / 2, J.f[0], J.f[1], fy, fz, kx(0.11)); frame(off + 5, hoofA, J.f[0], J.f[1], fy, fz, dx);
  }
  L.y = y; L.z = z; L.pitch = pitch; L.down = c < duty;
}

// ---------- the head ----------
// Along the face from the poll (0) to the lips (1): how high over its axis, how deep under it, half as wide (m)
const FACE = [[0, 0.035, 0.04, 0.034], [0.07, 0.062, 0.075, 0.054], [0.17, 0.076, 0.112, 0.071], [0.29, 0.08, 0.122, 0.077], [0.4, 0.074, 0.112, 0.069], [0.52, 0.063, 0.083, 0.055], [0.66, 0.052, 0.06, 0.046], [0.78, 0.046, 0.051, 0.043], [0.87, 0.044, 0.05, 0.047], [0.94, 0.036, 0.046, 0.046], [0.985, 0.02, 0.032, 0.034], [1, 0.004, 0.012, 0.01]];
const ZA = -0.215, ZB = 0.295, TILT = 0.74;
export const HEAD_POSE = { p: [0, -0.06, 0.12], r: [TILT, 0, 0] };
// shape(v, n): a point n of the unit sphere to where it is on the head (z along the face): the bridle (tack3d.js) lies on it too
export function faceOf(P) {
  const dish = P.dish, mz = P.muzzle, foal = P.foal ? 1 : 0;
  return (v, n) => {
    const t = clamp((n.z + 1) / 2, 0, 1), th = Math.atan2(n.y, n.x), c = Math.cos(th), s = Math.sin(th);
    let i = 0; while (i < FACE.length - 2 && FACE[i + 1][0] < t) i++;
    const a = FACE[Math.max(0, i - 1)], b = FACE[i], d = FACE[i + 1], e = FACE[Math.min(FACE.length - 1, i + 2)], u = (t - b[0]) / (d[0] - b[0]), g = k => Math.max(0.002, lerp(lerp(b[k], d[k], u), cr(a[k], b[k], d[k], e[k], u), 0.6));
    const nose = sm(0.6, 0.85, t), wide = (1 + (mz - 1) * nose * 0.9), ac = Math.abs(c), as = Math.abs(s);
    let x = Math.sign(c) * ac ** 0.86 * g(3) * wide, y = s > 0 ? as ** 0.94 * g(1) : -(as ** 0.9) * g(2);
    y *= 1 + (mz - 1) * nose * 0.7;
    if (s > 0) y += s * (dish * (0.009 * gs(t - 0.27, 0.1) - 0.016 * gs(t - 0.6, 0.12)) + foal * 0.012 * gs(t - 0.2, 0.12));
    else y *= 1 - 0.14 * foal * gs(t - 0.28, 0.14);
    // (the bone over the eye and the hollow above it, the ridge of the cheek, the round jaw and its edge, the hollow before it, the nostril's wing)
    const q = Math.sign(c), thf = Math.atan2(s, ac);
    x += q * (0.011 * gs(t - 0.3, 0.05) * gs(thf - 0.72, 0.17) - 0.008 * gs(t - 0.2, 0.04) * gs(thf - 0.85, 0.2) + 0.0075 * gs(thf - 0.12, 0.08) * sm(0.28, 0.4, t) * (1 - sm(0.52, 0.62, t)) + 0.009 * gs(t - 0.25, 0.085) * gs(thf + 0.5, 0.32) - 0.009 * gs(t - 0.46, 0.05) * gs(thf + 0.4, 0.34) + 0.007 * gs(t - 0.9, 0.04) * gs(thf - 0.4, 0.22) - 0.004 * gs(t - 0.72, 0.07) * gs(thf - 0.15, 0.3));
    if (s < 0) y += 0.006 * gs(t - 0.83, 0.03) * as - 0.005 * gs(t - 0.93, 0.03) * as;   // (the chin's groove and the lower lip)
    v.set(x, y, lerp(ZA, ZB, t));
  };
}
const ball = (w, h, ...a) => new THREE.SphereGeometry(1, w, h, ...a);
// The pieces of the head, in u.head's children order (far away, only the first ones are drawn): [geometry, colour, gloss, far, pose]
export function headOf(P, K, shape) {
  const NI = 30, NJ = 26, pos = [], col = [], idx = [], n = new THREE.Vector3(), v = new THREE.Vector3(), out = [];
  for (let i = 0; i <= NI; i++) {
    const t = i / NI, z = clamp(t * 2 - 1, -0.9999, 0.9999), r = Math.sqrt(1 - z * z);
    for (let j = 0; j < NJ; j++) {
      const th = j / NJ * TAU; n.set(Math.cos(th) * r, Math.sin(th) * r, z); shape(v, n);
      pos.push(v.x, v.y, v.z);
      const s = Math.sin(th), a = Math.atan2(s, Math.abs(Math.cos(th)));
      coatAt(K, Math.abs(v.x) * (K.patch ? Math.sign(v.x) || 1 : 1), 1.3 - v.z, v.y + 1, s * 0.7);
      if (K.patch) C.copy(K.spot).multiplyScalar(0.94 + 0.1 * noise(v.x * 30, v.y * 30, v.z * 30));
      C.lerp(K.muzzle, 0.9 * sm(0.72, 0.9, t + 0.04 * noise(v.x * 40, v.y * 40, 2)));
      const white = K.star === 2 ? gs(v.x, 0.02 + 0.008 * Math.sin(t * 9)) * sm(0.12, 0.2, t) * (1 - sm(0.82, 0.92, t)) : K.star ? gs(Math.hypot(v.x, (t - 0.27) * 0.4), 0.017) : 0;
      if (s > 0.3 && white) C.lerp(K.white, sm(0.45, 0.6, white + 0.12 * (noise(v.x * 60, t * 50, 1) - 0.5)));
      C.multiplyScalar(1 - 0.42 * gs(t - 0.3, 0.045) * gs(a - 0.5, 0.2) - 0.12 * gs(t - 0.2, 0.04) * gs(a - 0.85, 0.2));   // (the dark skin round the eye)
      C.multiplyScalar(1 - 0.2 * gs(t - 0.455, 0.035) * gs(a + 0.35, 0.35) - 0.14 * gs(a + 0.14, 0.08) * sm(0.36, 0.44, t) * sm(0.66, 0.56, t) - 0.12 * gs(t - 0.71, 0.06) * gs(a - 0.1, 0.3));   // (behind the jaw, under the ridge of the cheek, before the nostril)
      if (t > 0.8) C.multiplyScalar(1 - 0.5 * gs(a + 0.42 + (1 - t) * 0.8, 0.07) * sm(0.8, 0.86, t));   // (the mouth)
      col.push(C.r, C.g, C.b);
    }
  }
  for (let i = 0; i < NI; i++) for (let j = 0; j < NJ; j++) { const a = i * NJ + j, b = i * NJ + (j + 1) % NJ; idx.push(a, b, a + NJ, b, b + NJ, a + NJ); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  out.push([g, '#ffffff', 0.55, true]);
  const on = (t, th, d, o = new THREE.Vector3()) => { const z = t * 2 - 1, r = Math.sqrt(Math.max(0, 1 - z * z)), f = (a, b) => { n.set(Math.cos(a) * r, Math.sin(a) * r, b); const w = new THREE.Vector3(); shape(w, n); return w; }; const p = f(th, z), u1 = f(th + 0.05, z).sub(p), z2 = Math.min(0.999, z + 0.03), r2 = Math.sqrt(1 - z2 * z2); n.set(Math.cos(th) * r2, Math.sin(th) * r2, z2); const u2 = new THREE.Vector3(); shape(u2, n); o.n = u1.cross(u2.sub(p)).normalize(); return o.copy(p).addScaledVector(o.n, d); };
  const hex = c => '#' + c.getHexString(), skin = K.base.clone().multiplyScalar(0.64), lid = hex(skin), rim = hex(K.base.clone().multiplyScalar(0.3)), k = P.eye;
  for (const s of [1, -1]) {
    // (the eye: dark and wet, long more than tall, in its lids; it looks aside and a little forward)
    const e = on(0.3, 0.5, -0.0095), x = e.x * s, R = 0.0198 * (0.8 + 0.2 * k), yaw = s * 1.2;
    const put = (q, sx, sy, sz, dx = 0, dy = 0, rx = 0) => ({ p: [x + s * dx, e.y + dy, e.z], s: [R * sx, R * sy, R * sz], r: [rx, yaw, 0] });
    out.push([ball(12, 9), '#140b08', 0.06, true, put(0, 1.15, 0.9, 0.8)]);
    out.push([ball(14, 5, 0, TAU, 0, 0.92), lid, 0.55, false, { ...put(0, 1.3, 1.02, 0.865), r: [0.04, yaw, s * -0.08] }]);
    out.push([ball(14, 2, 0, TAU, 0.9, 0.14), rim, 0.4, false, { ...put(0, 1.3, 1.02, 0.865), r: [0.04, yaw, s * -0.08] }]);   // (the dark edge of the lid, with its lashes)
    out.push([ball(14, 4, 0, TAU, Math.PI - 0.8, 0.8), lid, 0.55, false, put(0, 1.28, 1.0, 0.86)]);
    out.push([ball(8, 6), '#ffffff', 0.04, false, { p: [x + s * R * 0.72, e.y + R * 0.26, e.z + R * 0.34], s: R * 0.11, r: [0, 0, 0] }]);   // (the gleam of the sky in it)
    // (the nostril: a comma, dark inside, its wing standing out)
    const o = on(0.9, 0.52, -0.0035), nm = o.n;
    const face = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(nm.x * s, nm.y, nm.z)), eu = new THREE.Euler().setFromQuaternion(face);
    out.push([ball(10, 6), '#120c0b', 0.5, true, { p: [o.x * s, o.y, o.z], s: [0.0102, 0.0168, 0.0042], r: [eu.x, eu.y, eu.z + s * 0.5] }]);
    out.push([new THREE.TorusGeometry(1, 0.26, 5, 12, Math.PI * 1.5).rotateZ(-0.5), hex(K.muzzle), 0.5, false, { p: [o.x * s, o.y, o.z], s: [0.0124, 0.0188, 0.0058], r: [eu.x, eu.y, eu.z + s * 0.5] }]);
  }
  // The forelock: between the ears and down the forehead
  const G = new Skin(), w = new THREE.Vector3();
  for (let i = 0; i < 9; i++) {
    const a = (i / 8 - 0.5), h = hash(i, 8, 3), L = (0.26 + 0.12 * h) * (0.7 + 0.3 * P.brow) * (P.foal ? 0.45 : 1);
    G.lock((t, e, o) => {
      const tt = 0.015 + t * L, th = Math.PI / 2 - a * (0.6 + 0.9 * t) * 0.9 - e * 0.23 * (1 - 0.75 * t), z = tt * 2 - 1, r = Math.sqrt(1 - z * z); n.set(Math.cos(th) * r, Math.sin(th) * r, z); shape(w, n);
      const up = 0.002 + (e ? 0 : 0.006) * sm(0, 0.2, t) + 0.005 * Math.sin(Math.min(Math.PI, t * 3.4)) * (1 - t) * (0.6 + h) - (t ? 0 : 0.012); o[0] = w.x * (1 + up * 4); o[1] = w.y + up; o[2] = w.z;
    }, () => [0, 0, 0], K.hair, 5, false);
  }
  for (let i = 0; i < G.hi.length; i += 3) { const q = G.hi[i + 1]; G.hi[i + 1] = G.hi[i + 2]; G.hi[i + 2] = q; }
  G.normals();
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3)); f.setAttribute('color', new THREE.Float32BufferAttribute(G.c, 3)); f.setIndex(G.hi);
  out.push([f, '#ffffff', 0.6, true]);
  return out;
}
// An ear: a leaf rolled into a cup, its opening forward (+z), its point turned a little in; from its base at 0, h tall
export function earGeo(K, s, h) {
  const NI = 8, NJ = 9, G = new Skin();
  for (const side of [0, 1]) {
    const v0 = G.count;
    for (let i = 0; i <= NI; i++) for (let j = 0; j <= NJ; j++) {
      const t = i / NI, a = (j / NJ - 0.5) * 2 * lerp(2.5, 2.0, t), w = 0.0235 * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.2 + 0.8 * t ** 0.85)))) * (1 - 0.15 * t) + 0.0015, R = w - side * 0.003;
      G.add(Math.sin(a) * R * 0.95 - s * 0.012 * t * t, t * h, -Math.cos(a) * R + 0.008 * Math.sin(t * 2.6), 0, 0, 0);
      C.copy(K.base).multiplyScalar(side ? 0.5 : 0.95); C.lerp(K.points || K.base, 0.8 * sm(0.75, 1, t)); if (!side && Math.abs(j / NJ - 0.5) > 0.42) C.multiplyScalar(0.72); G.c.splice(-3, 3, C.r, C.g, C.b);
    }
    G.grid(v0, NI, NJ, side === 0, false);
  }
  G.normals();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(G.c, 3)); g.setIndex(G.hi);
  return g;
}

// ---------- the saddle ----------
// A piece of cloth or leather lying on the back: from z0 to z1, round to angle a each side of the top (rad), d off the coat; edge: the
// colour of its border
function drape(G, F, z0, z1, a, d, color, edge, gloss, NI = 12, NJ = 22, cut = 0) {
  const v0 = G.count, v = [0, 0, 0], N = new THREE.Vector3();
  for (let i = 0; i <= NI; i++) for (let j = 0; j <= NJ; j++) {
    const q = j / NJ * 2 - 1, t = i / NI, border = i === 0 || i === NI || j === 0 || j === NJ, s = F.sOf(lerp(z0, z1, t) * 1 + cut * q * q * (0.5 - t)), th = Math.PI / 2 - q * a;
    F.at(s, th, v); F.out(v[0], v[1], v[2], N);
    const h = border ? -0.004 : d + 0.003 * Math.sin(t * 9 + q * 5) * Math.abs(q);
    G.add(v[0] + N.x * h, v[1] + N.y * h, v[2], 0, 0, 0, gloss);
    const trim = i <= 1 || i >= NI - 1 || j <= 1 || j >= NJ - 1; C.copy(trim ? edge : color).multiplyScalar(0.86 + 0.2 * noise(v[0] * 60, v[1] * 60, v[2] * 60)); G.c.splice(-3, 3, C.r, C.g, C.b);
  }
  const h0 = G.hi.length; G.grid(v0, NI, NJ, false, false);
  return h0;
}
// Blanket, flaps, girth and stirrup leathers lying on this horse's own back, in place of the disc of before (the seat and the
// irons, animals.js): into G
export function tackOn(G, F, col, x) {
  const h0 = G.hi.length, v0 = G.count;
  drape(G, F, -0.245, 0.215, 1.18, 0.011, col('#33465e'), col('#b9ab8c'), 0.95);
  drape(G, F, -0.13, 0.13, 1.5, 0.02, col('#5a2c1c'), col('#3d1d12'), 0.5, 6, 18, 0.06);
  // (the girth: a strap round the belly)
  const a0 = G.count, v = [0, 0, 0], N = new THREE.Vector3(), leather = col('#3f2416'), s0 = F.sOf(0.075), n = 14;
  for (let i = 0; i <= n; i++) for (const e of [-1, -0.8, 0.8, 1]) {
    F.at(s0 + e * 0.17, -0.15 - i / n * (Math.PI - 0.3), v); F.out(v[0], v[1], v[2], N); const h = Math.abs(e) === 1 ? -0.004 : 0.008;
    G.add(v[0] + N.x * h, v[1] + N.y * h, v[2], 0, 0, 0, 0.55); G.c.splice(-3, 3, leather.r, leather.g, leather.b);
  }
  for (const I of [G.hi, G.lo]) for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const a = a0 + i * 4 + j; I.push(a, a + 4, a + 1, a + 1, a + 4, a + 5); }
  turnOut(G, h0, v0);
  return x;
}
// (each triangle facing away from the middle of the trunk, whatever way its grid ran; then their normals)
function turnOut(G, h0, v0) {
  const p = G.p, fix = (I, i0) => { for (let i = i0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; if (a < v0 * 3) continue;
    const nx = (p[b + 1] - p[a + 1]) * (p[c + 2] - p[a + 2]) - (p[b + 2] - p[a + 2]) * (p[c + 1] - p[a + 1]), ny = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
    if (nx * (p[a] + p[b] + p[c]) / 3 + ny * ((p[a + 1] + p[b + 1] + p[c + 1]) / 3 - 0.87) < 0) { I[i + 1] = c / 3; I[i + 2] = b / 3; }
  } };
  fix(G.hi, h0); fix(G.lo, 0); G.normals(v0);
}
