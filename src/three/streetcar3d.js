// A car of the streets as a vehicle one drives (carshapes.js 'st_…'): the supermini's model as its file comes, every part of it bent to
// the outline of that kind before it is baked (vehicle3d.js), its doors, lamps and cabin where they belong on it; and what only some
// have: the taxi's sign, the police's bands and blue lamps. The whole body goes by warpOf's out; what is in the cabin (seats, dash,
// steering wheel) by its inn, moved but not bent.
import * as THREE from 'three';
import { warpOf, KINDS } from '../carshapes.js';

const FURNITURE = /^(steering_wheel|glovebox|glovebox_lid|needle_.*|seat_.*|eye_driver|gear_knob|grip_.*)$/;
const A = new THREE.Vector3(), N = new THREE.Vector3(), T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), P0 = new THREE.Vector3();
// Is that point of the body part of what is in the cabin? (its lining goes with the skin)
function inside(mat, x, y, z) {
  if (mat === 'seat' || mat === 'dial') return z > -1.12;
  const ax = Math.abs(x);
  if (mat === 'cabin') return z > -1.12 && z < 0.87 && y < 1.02 && (ax < 0.74 || (z > 0.45 && y < 0.985 && y > 0.57 && ax < 0.77));
  return (mat === 'trim' && ax < 0.65 && y > 0.6 && z > 0.45 && z < 0.62) || (mat === 'chrome' && ax < 0.06 && z > 0.1 && z < 0.4);
}
export function bendStreet(root, i, id) {
  const W = warpOf(i), base = root.getObjectByName('hatch') || root, K = KINDS[i];
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(base.matrixWorld).invert(), at = new Map(), M = new Map(), done = new Map();
  base.traverse(o => { const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); M.set(o, m); at.set(o, new THREE.Vector3().setFromMatrixPosition(m)); });
  // (its new pivots first, each by its own kind; a mesh inside a node goes with it)
  const wheel = o => { for (let a = o; a && a !== base; a = a.parent) if (/^wheel_/.test(a.name)) return a; return null; }, furn = o => { for (let a = o; a && a !== base; a = a.parent) if (FURNITURE.test(a.name)) return true; return false; };
  const to = new Map([[base, new THREE.Vector3()]]);
  base.traverse(o => {
    if (o === base) return;
    const p = at.get(o), w = wheel(o);
    to.set(o, w ? new THREE.Vector3(Math.sign(p.x) * W.track, W.r, Math.sign(p.z) * W.base) : o.name === 'body' || o.name === 'lights' || p.lengthSq() < 1e-8 ? p.clone() : new THREE.Vector3(...(furn(o) ? W.inn : W.out)(p.x, p.y, p.z)));
  });
  const bend = (f, v) => v.set(...f(v.x, v.y, v.z)), E = 0.004;
  base.traverse(o => {
    if (!o.isMesh) return;
    if (wheel(o)) { const key = o.geometry.uuid; if (!done.has(key)) { const g = o.geometry.clone(); g.scale(W.s, W.s, W.s); done.set(key, g); } o.geometry = done.get(key); return; }
    if (furn(o)) return;
    const g = o.geometry = o.geometry.clone(), P = g.attributes.position, Q = g.attributes.normal, m = M.get(o), nw = to.get(o), mat = o.material?.name, body = o.parent === base || o.name === 'body' || o.parent?.name === 'body';
    const pos = new Float32Array(P.count * 3), nor = new Float32Array(P.count * 3);
    for (let k = 0; k < P.count; k++) {
      A.fromBufferAttribute(P, k).applyMatrix4(m); N.fromBufferAttribute(Q, k);
      // (the tail lamps, that climb the supermini's corners: low, on either side of the plate)
      if (o.parent?.name === 'lights' || o.name === 'lights') if (A.z < -1.5 && A.y > 0.58 && (mat === 'red' || mat === 'amber')) {
        const u = Math.abs(A.x) < 0.7 ? 0 : 1, v = mat === 'red' ? (A.z + 1.79) / 0.22 : (A.z + 1.87) / 0.08, y0 = K.id === 'van' ? 0.86 : 0.67, y = mat === 'red' ? y0 + 0.13 * v : y0 - 0.045 * (1 - v), tail = W.out(0.6, 0.5, -1.95)[2];
        pos[k * 3] = Math.sign(A.x) * (0.5 + 0.26 * u) * W.kx - nw.x; pos[k * 3 + 1] = y - nw.y; pos[k * 3 + 2] = tail + 0.035 * u + 0.015 * v - 0.03 - nw.z; nor[k * 3] = Math.sign(A.x) * 0.3 * u; nor[k * 3 + 1] = 0.1; nor[k * 3 + 2] = -0.95; continue;
      }
      const f = body && inside(mat, A.x, A.y, A.z) ? W.inn : W.out;
      // (its normal: that of the skin there once bent)
      T1.set(Math.abs(N.y) < 0.9 ? 0 : 1, Math.abs(N.y) < 0.9 ? 1 : 0, 0).cross(N).normalize(); T2.copy(N).cross(T1);
      T1.multiplyScalar(E).add(A); T2.multiplyScalar(E).add(A); bend(f, T1); bend(f, T2); P0.copy(A); bend(f, P0);
      if (mat === 'cabin' && f === W.out) { const e = Math.max(0, Math.min(1, (-1.2 - A.z) / 0.3)); P0.x *= 1 - 0.05 * e; P0.z += 0.05 * e; P0.y -= 0.02 * e; }   // (the lining of the tail, kept under its skin: it is flatter there than the supermini's)
      T1.sub(P0); T2.sub(P0); T1.cross(T2); if (T1.lengthSq() > 1e-16) { T1.normalize(); N.copy(T1.dot(N) < 0 ? T1.negate() : T1); }
      pos[k * 3] = P0.x - nw.x; pos[k * 3 + 1] = P0.y - nw.y; pos[k * 3 + 2] = P0.z - nw.z; nor[k * 3] = N.x; nor[k * 3 + 1] = N.y; nor[k * 3 + 2] = N.z;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  });
  base.traverse(o => { if (o !== base && o.parent) { const q = to.get(o), p = to.get(o.parent) || to.get(base); if (/^(grip_|needle_)/.test(o.name) && o.parent !== base) return; o.position.copy(q).sub(p); } });
  extras(base, W, K, to);
  base.name = id; root.updateMatrixWorld(true);
  return root;
}
const MAT = {};
const matOf = n => (MAT[n] ||= Object.assign(new THREE.MeshStandardMaterial(), { name: n }));
function extras(base, W, K, to) {
  const box = (node, mat, x0, x1, y0, y1, z0, z1) => { const n = base.getObjectByName(node), p = to.get(n) || new THREE.Vector3(), g = new THREE.BoxGeometry(Math.abs(x1 - x0), y1 - y0, z1 - z0); g.translate((x0 + x1) / 2 - p.x, (y0 + y1) / 2 - p.y, (z0 + z1) / 2 - p.z); (n || base).add(new THREE.Mesh(g, matOf(mat))); };
  const L = K.l, mid = W.mid;
  if (K.id === 'taxi') box('body', 'plate', -0.3, 0.3, 1.43, 1.6, -0.22 - mid, -0.06 - mid);
  if (K.id !== 'police') return;
  // (its band along both sides, a piece on each door; the bar of blue lamps on its roof)
  const x = K.w, doors = [['door_f', W.out(0.87, 0.62, -0.42)[2] + 0.012, W.out(0.87, 0.62, 0.86)[2] - 0.012], ['door_r', W.out(0.87, 0.62, -0.88)[2] + 0.02, W.out(0.87, 0.62, -0.48)[2] - 0.012]];
  for (const s of [1, -1]) for (const [d, z0, z1] of doors) box(d + (s > 0 ? 'l' : 'r'), 'livery', s * (x - 0.03), s * (x + 0.006), 0.56, 0.74, z0, z1);
  box('body', 'trim', -0.56, 0.56, 1.43, 1.46, -0.3 - mid, -0.02 - mid);
  for (const s of [1, -1]) box('body', 'beacon', s * 0.14, s * 0.55, 1.46, 1.56, -0.28 - mid, -0.04 - mid);
  box('body', 'plate', -0.13, 0.13, 1.46, 1.54, -0.27 - mid, -0.05 - mid);
}
