// Climbing, the drawing's side (src/climb.js plans it): how high every model is, and the climber's body.
//
// The heights: each model's own triangles seen from above, on a grid of CELL m, keeping the highest; then only what a square of
// WIDE cells a side fits on (an erosion and a dilation), so what is left is what a foot can stand on: the table's top but not the
// cup on it, the chair's seat but not its back, a car's bonnet but not its bumper or its aerial. Made the first time asked.
//
// The body: the root goes where the climb says (entities.js moves the player; another's, as drawn), and here the trunk bends, each
// sole is put on its place in the world by IK (the leg can then not go through what it steps over), and both hands on their fixed
// points of the real edge, flat on it, fingers on over it. Conventions of the bones: three/ik.js.
import * as THREE from 'three';
import { HEIGHTS, HIP, climbAt, climbPoint } from '../climb.js';
import { getModel } from './models.js';
import { vehicleModel } from './vehicle3d.js';
import { legIK, pelvisPoint, ankleIn } from './ik.js';

const CELL = 0.05, WIDE = 5, MOST = 12;   // (WIDE cells, 0.25 m; a model bigger than MOST m is not measured)
const DONE = new Map();
HEIGHTS.of = name => {
  if (DONE.has(name)) return DONE.get(name);
  const tris = name.startsWith('vehicle:') ? vehicleTris(name.slice(8)) : modelTris(name);
  if (tris === undefined) return null;   // (not loaded yet: asked again)
  const F = tris?.length ? field(tris) : null;
  DONE.set(name, F);
  return F;
};
function modelTris(name) {
  const m = getModel(name);
  return m ? [...m.parts].map(([, B]) => [B.geometry(), null]) : null;
}
function vehicleTris(kind) {
  const g = vehicleModel(kind);
  if (!g) return undefined;
  const out = [], skip = new Set([g.userData.far, ...Object.values(g.userData.wheels || {})].filter(Boolean));
  g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true);
  const walk = o => { if (skip.has(o)) return; if (o.isMesh) out.push([o.geometry, o.matrixWorld]); for (const c of o.children) walk(c); };
  walk(g);
  return out;
}
function field(list) {
  const box = new THREE.Box3(), one = new THREE.Box3(), v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const [g, M] of list) { g.computeBoundingBox(); one.copy(g.boundingBox); if (M) one.applyMatrix4(M); box.union(one); }
  if (!(box.max.x - box.min.x < MOST) || !(box.max.z - box.min.z < MOST)) return null;
  const x0 = box.min.x - CELL * 2, z0 = box.min.z - CELL * 2, nx = Math.ceil((box.max.x - x0) / CELL) + 2, nz = Math.ceil((box.max.z - z0) / CELL) + 2;
  const h = new Float32Array(nx * nz);
  for (const [g, M] of list) {
    const P = g.attributes.position, I = g.index, n = I ? I.count : P.count;
    for (let i = 0; i + 2 < n; i += 3) {
      for (let k = 0; k < 3; k++) { v[k].fromBufferAttribute(P, I ? I.getX(i + k) : i + k); if (M) v[k].applyMatrix4(M); }
      raster(h, nx, nz, x0, z0, v[0], v[1], v[2]);
    }
  }
  const r = (WIDE - 1) / 2, low = slide(slide(h, nx, nz, r, 1, 0, Math.min), nx, nz, r, 0, 1, Math.min), open = slide(slide(low, nx, nz, r, 1, 0, Math.max), nx, nz, r, 0, 1, Math.max);
  const all = [];
  for (const q of open) if (q > 0.15) all.push(q);
  if (!all.length) return null;
  all.sort((a, b) => a - b);
  // (what the opening took away over what is left: the small things on it)
  let clut = null;
  for (let i = 0; i < h.length; i++) if (open[i] > 0 && h[i] > open[i] + 0.04) (clut ||= new Uint8Array(h.length))[i] = 1;
  return { x0, z0, nx, nz, c: CELL, h: open, clut, lo: all[Math.floor(all.length * 0.05)], top: all[all.length - 1] };
}
// A triangle's height at the middle of each cell it covers from above
function raster(h, nx, nz, x0, z0, a, b, c) {
  const D = (b.z - c.z) * (a.x - c.x) + (c.x - b.x) * (a.z - c.z);
  if (Math.abs(D) < 1e-9) return;
  const i0 = Math.max(0, Math.ceil((Math.min(a.x, b.x, c.x) - x0) / CELL - 0.5)), i1 = Math.min(nx - 1, Math.floor((Math.max(a.x, b.x, c.x) - x0) / CELL - 0.5));
  const j0 = Math.max(0, Math.ceil((Math.min(a.z, b.z, c.z) - z0) / CELL - 0.5)), j1 = Math.min(nz - 1, Math.floor((Math.max(a.z, b.z, c.z) - z0) / CELL - 0.5));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const x = x0 + (i + 0.5) * CELL, z = z0 + (j + 0.5) * CELL, u = ((b.z - c.z) * (x - c.x) + (c.x - b.x) * (z - c.z)) / D, w = ((c.z - a.z) * (x - c.x) + (a.x - c.x) * (z - c.z)) / D;
    if (u < -1e-4 || w < -1e-4 || u + w > 1.0001) continue;
    const y = u * a.y + w * b.y + (1 - u - w) * c.y, k = j * nx + i;
    if (y > h[k]) h[k] = y;
  }
}
function slide(h, nx, nz, r, dx, dz, f) {
  const out = new Float32Array(h.length);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    let v = h[j * nx + i];
    for (let k = -r; k <= r; k++) { const a = i + k * dx, b = j + k * dz; v = f(v, a < 0 || b < 0 || a >= nx || b >= nz ? 0 : h[b * nx + a]); }
    out[j * nx + i] = v;
  }
  return out;
}

// ---------- the body ----------
const W = new THREE.Vector3(), A = new THREE.Vector3(), PT = [0, 0, 0];
const WRIST = [0.075, 0.05];   // (the wrist over the surface, pushing down on it and hanging from it)
// (the drawn root goes under the player's own z while the body crouches or hangs: how much, m)
export function climbDip(C) { const S = climbAt(C); return Math.min(0, S.root[1] + C.h); }
// w: how much of it is drawn (in and out). near(x): the world's x on this side of the seam. ask(i, x, y, z, w): a hand's request
export function climbBones(m, P, C, w, near, ask) {
  const B = P.r?.bones;
  if (!B?.footL || !P.shins || !P.body) return;
  const S = climbAt(C), p = S.pitch[0], size = (P.hipY || HIP) / HIP;
  // (the soles over the ankles: measured on the standing body once)
  if (m.climbAnk === undefined) m.climbAnk = 0.085 * size;
  P.body.rotation.x += p * 0.62 * w;
  if (B.spine) B.spine.rotation.x += p * 0.2 * w;
  P.torso.rotation.x += p * 0.18 * w;
  if (P.head) P.head.rotation.x -= (p * 0.6 + (C.kind > 1 ? 0.35 * (1 - S.hand[0]) * Math.max(0, 1 - 3 * C.t / C.T) : 0)) * w;
  P.root.updateWorldMatrix(true, false); P.body.updateMatrix();
  const lead = 0, feet = [S.lead, S.trail];
  for (let j = 0; j < 2; j++) {
    const i = j === 0 ? lead : 1 - lead, f = feet[j], side = i === 0 ? -1 : 1;   // (right −q, left +q)
    climbPoint(C, f[0], S.q + side * f[2] * size, f[1] + m.climbAnk, PT);
    W.set(near(PT[0]), PT[2], PT[1]);
    pelvisPoint(P, W, A);
    if (w < 1) { ankleIn(P, i, KEEP).applyMatrix4(INV.copy(P.body.matrix).invert()); A.lerp(KEEP, 1 - w); }
    const air = f[1] < -0.03 && f[1] > -C.h + 0.03 ? 0.5 : 0;   // (hanging, the toes down)
    const up = f[0] > 0 ? Math.atan(C.k) * Math.min(1, f[0] / 0.1) : 0;   // (up on it, the sole along its slope)
    legIK(P, i, A, P.body.rotation.x - air + up);
  }
  const hw = S.hand[0] * w;
  if (hw > 0.01) for (let i = 0; i < 2; i++) {
    // (hanging, the wrist at the edge itself, the fingers over it; pushing, in on it)
    const hang = C.kind > 1 ? Math.max(0, Math.min(1, (0.62 - C.t / C.T) * 8)) : 0;
    climbPoint(C, 0.05 - 0.07 * hang + S.hand[1], (i === 0 ? -1 : 1) * C.hw + S.q, (i === 0 ? C.hr : C.hl) - C.eh + WRIST[0] + (WRIST[1] - WRIST[0]) * hang + S.hand[2], PT);
    ask(i, near(PT[0]), PT[2], PT[1], hw);
  }
  m.climbHand = hw * Math.max(0, 1 - Math.hypot(S.hand[1], S.hand[2]) / 0.5);   // (flat as they get there: climbHands)
}
const KEEP = new THREE.Vector3(), INV = new THREE.Matrix4();
// After the arms' IK: the hands flat on the surface, fingers on along the way (yaw: the climb's), palm down
const F = new THREE.Vector3(), T = new THREE.Vector3(), N = new THREE.Vector3(), M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q0 = new THREE.Quaternion(), Q1 = new THREE.Quaternion(), Q2 = new THREE.Quaternion();
export function climbHands(P, C, w) {
  const B = P.r?.bones;
  if (!(w > 0.02) || !B) return;
  for (let i = 0; i < 2; i++) {
    const H = i === 0 ? B.handR : B.handL;
    if (!H?.parent) continue;
    // (at rest: the fingers along the forearm's end, the thumb forward (+z), the palm in towards the body)
    T.copy(H.position).normalize(); N.set(0, 0, 1).addScaledVector(T, -T.z).normalize();
    M1.makeBasis(T, N, F.crossVectors(T, N));
    // (on it: the fingers forward, a little down with the slope; the thumb inwards)
    T.set(C.fx, C.k * 0.9 - 0.05, C.fy).normalize(); N.set(C.fy, 0, -C.fx).multiplyScalar(i === 0 ? 1 : -1);
    M2.makeBasis(T, N, F.crossVectors(T, N));
    Q0.setFromRotationMatrix(M2).multiply(Q1.setFromRotationMatrix(M1).invert());   // (the hand's turn in the world)
    H.parent.updateWorldMatrix(true, false);
    H.parent.getWorldQuaternion(Q2);
    H.quaternion.slerp(Q0.premultiply(Q2.invert()), w);
    H.updateWorldMatrix(false, true);
  }
}
