// The fingers of a MakeHuman body, for the shapes its hands take (ingame.js fistMorph: the closed fist, the relaxed hand):
// which finger each vertex belongs to and where that body's own knuckles are. The rig stops at the hand's bone, so the
// knuckles come from MakeHuman's base (where its own joint cubes are, hm08): each finger's are carried to a body by the
// affine map that best takes that finger of the base to the body's.
import * as THREE from 'three';

// (the left hand's, decimetres, on the base; the right hand's are its mirror: thumb, index, middle, ring and little finger,
// each from its root knuckle to its tip)
const JOINTS = [[[4.195, 2.306, 2.134], [4.095, 2.256, 2.373], [3.984, 2.11, 2.682], [3.917, 2, 2.876]],
  [[4.496, 2.03, 2.644], [4.532, 1.895, 2.854], [4.534, 1.745, 3.024], [4.53, 1.589, 3.194]],
  [[4.608, 1.886, 2.479], [4.712, 1.672, 2.691], [4.747, 1.488, 2.856], [4.784, 1.303, 3.015]],
  [[4.696, 1.825, 2.309], [4.811, 1.617, 2.461], [4.859, 1.426, 2.592], [4.915, 1.223, 2.717]],
  [[4.745, 1.764, 2.124], [4.807, 1.582, 2.221], [4.83, 1.455, 2.281], [4.857, 1.289, 2.353]]];
const NEAR = 0.25;   // dm from a finger's line: the points its map is fitted on
const BLEND = 0.12, FREE = [0.04, 0.22];   // dm: over how much nearer one finger is than the next the palm goes from both to one; and past its root knuckle a vertex goes from the palm's blend to its own finger's alone

// Per hand, of the base's vertices: the finger nearest (0 thumb, 1-4; -1 not of this hand's end), the next one, how much
// of the next's bend it takes (none past the web), and whether the map is fitted on it. Once for all bodies
function assign(D, S) {
  const nb = D.head.nbody, sg = S === 'L' ? 1 : -1, of = new Int8Array(nb).fill(-1), next = new Int8Array(nb).fill(-1), w = new Float32Array(nb), fit = new Uint8Array(nb);
  const P = JOINTS.map(f => f.map(j => new THREE.Vector3(j[0] * sg, j[1], j[2]))), v = new THREE.Vector3(), a = new THREE.Vector3(), ds = [0, 0, 0, 0, 0];
  const mid = P[2][0];
  for (let i = 0; i < nb; i++) {
    v.fromArray(D.pos, i * 3);
    if (v.distanceToSquared(mid) > 1.7) continue;
    for (let f = 0; f < 5; f++) {
      let best = Infinity;
      for (let k = 0; k < 3; k++) {
        a.subVectors(P[f][k + 1], P[f][k]);
        const t = Math.min(1, Math.max(0, ((v.x - P[f][k].x) * a.x + (v.y - P[f][k].y) * a.y + (v.z - P[f][k].z) * a.z) / a.lengthSq()));
        best = Math.min(best, a.multiplyScalar(t).add(P[f][k]).distanceTo(v));
      }
      ds[f] = best;
    }
    let f1 = 0, f2 = -1;
    for (let f = 1; f < 5; f++) if (ds[f] < ds[f1]) f1 = f;
    for (let f = 1; f < 5; f++) if (f !== f1 && (f2 < 0 || ds[f] < ds[f2])) f2 = f;
    of[i] = f1; fit[i] = ds[f1] < NEAR ? 1 : 0;
    if (f1 === 0 || Math.abs(f1 - f2) !== 1) continue;
    a.subVectors(P[f1][1], P[f1][0]).normalize();
    const s = (v.x - P[f1][0].x) * a.x + (v.y - P[f1][0].y) * a.y + (v.z - P[f1][0].z) * a.z;
    const own = Math.min(1, (ds[f2] - ds[f1]) / BLEND), free = Math.min(1, Math.max(0, (s - FREE[0]) / (FREE[1] - FREE[0])));
    next[i] = f2; w[i] = 0.5 * (1 - sm(own)) * (1 - sm(free));
  }
  return { P, of, next, w, fit, base: (b, o) => [D.pos[b * 3] - o.x, D.pos[b * 3 + 1] - o.y, D.pos[b * 3 + 2] - o.z, 1] };
}
const sm = t => t * t * (3 - 2 * t);
export const fingersOf = (D, S) => ((D.fingers ||= {})[S] ||= assign(D, S));

// This body's fingers (index to little) in its hand's own frame (t along the hand, x towards the thumb, h out of the palm,
// from the wrist): j, the four joints; d along the finger and n square to it, out of the palm: the plane it bends in; s, the
// way through each knuckle; len. at(j): a hand's vertex's base vertex; T, X, H: where each is. Null if one cannot be found
export function chains(F, n, at, T, X, H) {
  const out = [null], p = new THREE.Vector3(), q = new THREE.Vector3();
  for (let f = 1; f < 5; f++) {
    const o = F.P[f][0], pp = new Float64Array(16), qp = new Float64Array(16);
    let c = 0;
    for (let j = 0; j < n; j++) {
      const b = at(j);
      if (!(b < F.of.length) || F.of[b] !== f || !F.fit[b]) continue;
      const a = F.base(b, o), z = [T[j], X[j], H[j], 1];
      for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) { pp[r * 4 + k] += a[r] * a[k]; qp[r * 4 + k] += z[r] * a[k]; }
      c++;
    }
    if (c < 30) return null;
    const A = new THREE.Matrix4().set(...qp).multiply(new THREE.Matrix4().set(...pp).invert());
    const j = F.P[f].map(k => { p.subVectors(k, o); return p.clone().applyMatrix4(A); });
    const d = j[3].clone().sub(j[0]), len = d.length();
    if (!(len > 0.02 && len < 0.2)) return null;
    d.divideScalar(len);
    const nn = new THREE.Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize();
    const s = [0, 1, 2].map(k => q.subVectors(j[k + 1], j[Math.max(0, k - 1)]).normalize().clone());
    out.push({ j, d, n: nn, s, len });
  }
  return out;
}

// A finger's point r (t, x, h) with its three knuckles bent by the angles ang (root first, times k), each over 2*half m,
// and the whole finger brought in to the middle (in: that part of how far across its tip is); written to r. Returns how
// far it has turned
export function bend(C, r, ang, k, half, inn) {
  let turned = 0;
  const t0 = r.x, x0 = r.y, h0 = r.z, d = C.d, n = C.n;
  for (let i = 2; i >= 0; i--) {   // (the last knuckle first; by where the point is at rest: the knuckles nearer the hand have not moved it yet)
    const c = C.j[i], s = C.s[i], w = Math.min(1, Math.max(0, ((t0 - c.x) * s.x + (x0 - c.y) * s.y + (h0 - c.z) * s.z + half) / (2 * half)));
    if (!(w > 0)) continue;
    const a = ang[i] * k * sm(w), ca = Math.cos(a) - 1, sa = Math.sin(a), rd = (r.x - c.x) * d.x + (r.y - c.y) * d.y + (r.z - c.z) * d.z, rn = (r.x - c.x) * n.x + (r.y - c.y) * n.y + (r.z - c.z) * n.z;
    r.addScaledVector(d, rd * ca - rn * sa).addScaledVector(n, rd * sa + rn * ca);
    turned += a;
  }
  const c = C.j[0], along = Math.min(1, Math.max(0, ((t0 - c.x) * d.x + (x0 - c.y) * d.y + (h0 - c.z) * d.z) / C.len));
  r.y -= C.j[3].y * inn * along;
  return turned;
}
