// The big tools worked with both hands (the user's play test, 2026-12-26: mowing looked done by hand: one arm swung for a
// quarter of a second, the other one hanging). As with a long gun (actors.js gunPlan), the tool is placed by the body, along its
// own stroke, and both palms go to its haft (ik.js armIK). Each kind of stroke is a row of POSES; the trunk's turn and lean go
// with it; whoever is far off, riding or in a boat keeps the one-armed gesture of actors.js GESTURES
import * as THREE from 'three';
import { ITEMS } from '../items.js';
import { TWO_HANDS } from '../bodyzones.js';
import { armIK } from './ik.js';

// A row: hand, the one nearer the butt (0 right, 1 left), which the points are of; y, where along the haft it holds (m, the tool's
// own height: actors.js toolModel; by tool where they differ); edge, which side of the model (x or z) faces e; keys, by moment
// (0 to 1): p, that hand from the ground between the feet [left, up, ahead], m, for a body of 1.75; a, the haft's way from it to
// the head; e, where the edge (the scythe's point, the hoe's blade, the inside of the shovel) looks; o, where along the haft the
// other hand holds; hit: it stops there (the blade in the wood or the ground). lean, twist: the trunk's
// (rad; + forward, + the right shoulder back), both hands within an arm of their shoulders with them
const POSES = {
  // The scythe: from the right, round ahead of the feet just over the ground, to the left, the whole trunk turning with it
  mow: { hand: 1, y: -0.33, edge: 'x', lean: [[0, 0.12], [0.26, 0.3], [0.5, 0.36], [0.74, 0.3], [1, 0.12]], twist: [[0, 0.05], [0.26, 0.55], [0.74, -0.6], [1, 0.05]], keys: [
    [0, { p: [0.07, 1.11, 0.20], a: [-0.50, -0.67, 0.54], e: [0.80, 0, 0.60], o: -0.09 }],
    [0.26, { p: [-0.01, 1.08, 0.25], a: [-0.76, -0.65, 0.08], e: [0.15, 0, 0.98], o: -0.08 }],
    [0.5, { p: [0.10, 1.12, 0.25], a: [-0.27, -0.70, 0.66], e: [0.95, 0, 0.30], o: -0.10 }],
    [0.74, { p: [0.14, 1.16, 0.20], a: [0.50, -0.70, 0.51], e: [0.72, 0, -0.70], o: -0.13 }],
    [1, { p: [0.07, 1.11, 0.20], a: [-0.50, -0.67, 0.54], e: [0.80, 0, 0.60], o: -0.09 }]] },
  // The axe into a trunk: back over the right shoulder, the right hand up by the head; round and down across, that hand sliding
  // to the other one, and the blade bites the trunk at the waist, held in it a moment
  chop: { hand: 1, y: -0.17, edge: 'x', reach: 0.8, lean: [[0, 0], [0.36, -0.08], [0.6, 0.2], [0.72, 0.18], [1, 0]], twist: [[0, 0], [0.36, 0.45], [0.6, -0.2], [0.72, -0.2], [1, 0]], keys: [
    [0, { p: [0.08, 0.98, 0.27], a: [-0.66, 0.66, 0.37], e: [0.20, -0.30, 0.90], o: 0.16 }],
    [0.36, { p: [0.00, 1.22, 0.32], a: [-0.58, 0.69, -0.42], e: [-0.45, -0.10, 0.75], o: 0.15 }],
    [0.49, { p: [0.02, 1.20, 0.40], a: [-0.86, 0.41, 0.30], e: [0.25, -0.25, 0.92], o: 0.06 }],
    [0.6, { p: [0.09, 1.07, 0.27], a: [-0.23, -0.10, 0.97], e: [0.95, -0.30, 0.12], o: 0.03, hit: 1 }],
    [0.72, { p: [0.09, 1.07, 0.27], a: [-0.23, -0.10, 0.97], e: [0.95, -0.30, 0.12], o: 0.03 }],
    [1, { p: [0.08, 0.98, 0.27], a: [-0.66, 0.66, 0.37], e: [0.20, -0.30, 0.90], o: 0.16 }]] },
  // The pick (and the sledgehammer, and the axe on a log lying): up over the head and straight down ahead, the back bent
  golpe: { hand: 1, y: -0.17, edge: 'x', at: { sledgehammer: -0.07 }, lean: [[0, 0.05], [0.38, -0.1], [0.62, 0.55], [0.72, 0.55], [1, 0.05]], twist: [[0, 0], [1, 0]], keys: [
    [0, { p: [0.08, 0.95, 0.28], a: [-0.49, 0.72, 0.49], e: [0.20, -0.60, 0.75], o: 0.14 }],
    [0.38, { p: [0.03, 1.50, 0.36], a: [-0.15, 0.65, -0.75], e: [0, 0.72, 0.62], o: 0.12 }],
    [0.51, { p: [0.01, 1.42, 0.47], a: [-0.06, 0.80, 0.60], e: [0, -0.60, 0.80], o: 0.04 }],
    [0.62, { p: [-0.02, 1.03, 0.37], a: [-0.03, -0.74, 0.67], e: [0, -0.67, -0.74], o: 0.03, hit: 1 }],
    [0.72, { p: [-0.02, 1.03, 0.37], a: [-0.03, -0.74, 0.67], e: [0, -0.67, -0.74], o: 0.03 }],
    [1, { p: [0.08, 0.95, 0.28], a: [-0.49, 0.72, 0.49], e: [0.20, -0.60, 0.75], o: 0.14 }]] },
  // The hoe: up to the shoulder's height, down into the earth ahead and drawn back towards the feet
  cavar: { hand: 1, y: -0.28, edge: 'z', reach: 0.85, lean: [[0, 0.1], [0.36, -0.05], [0.6, 0.65], [0.82, 0.55], [1, 0.1]], twist: [[0, 0], [1, 0]], keys: [
    [0, { p: [0.08, 1.06, 0.20], a: [-0.29, -0.07, 0.95], e: [0, -0.95, -0.10], o: -0.04 }],
    [0.36, { p: [0.05, 1.12, 0.38], a: [-0.21, 0.88, 0.43], e: [0, -0.42, 0.85], o: 0.06 }],
    [0.6, { p: [-0.02, 1.02, 0.37], a: [-0.05, -0.87, 0.50], e: [0, -0.50, -0.87], o: -0.08, hit: 1 }],
    [0.82, { p: [0.00, 1.02, 0.22], a: [-0.08, -0.88, 0.46], e: [0, -0.46, -0.88], o: -0.08 }],
    [1, { p: [0.08, 1.06, 0.20], a: [-0.29, -0.07, 0.95], e: [0, -0.95, -0.10], o: -0.04 }]] },
  // The shovel: the right hand on its grip, the left down the haft; driven into the earth, levered back and lifted with its load
  palear: { hand: 0, y: -0.1, edge: 'z', lean: [[0, 0.08], [0.28, 0.15], [0.54, 0.65], [0.7, 0.55], [0.85, 0.15], [1, 0.08]], twist: [[0, 0], [0.3, 0.15], [0.54, 0.3], [0.85, -0.1], [1, 0]], keys: [
    [0, { p: [-0.17, 1.12, 0.12], a: [0.38, -0.44, 0.81], e: [0, 0.80, 0.50], o: 0.16 }],
    [0.28, { p: [-0.10, 1.19, 0.20], a: [0.24, -0.80, 0.55], e: [0, 0.55, 0.80], o: 0.18 }],
    [0.54, { p: [-0.02, 1.00, 0.27], a: [0.09, -0.92, 0.38], e: [0, 0.38, 0.92], o: 0.10, hit: 1 }],
    [0.7, { p: [-0.08, 1.02, 0.19], a: [0.16, -0.68, 0.72], e: [0, 0.72, 0.68], o: 0.11 }],
    [0.85, { p: [-0.17, 1.09, 0.12], a: [0.34, -0.12, 0.93], e: [0, 0.94, 0.16], o: 0.23 }],
    [1, { p: [-0.17, 1.12, 0.12], a: [0.38, -0.44, 0.81], e: [0, 0.80, 0.50], o: 0.16 }]] },
};
// The row of a stroke with that thing in the hand, or null (one-handed: the hammer, a net, a sword)
export const twoHanded = (kind, item) => (Object.hasOwn(POSES, kind) && TWO_HANDS.has(ITEMS[item]?.tool) ? POSES[kind] : null);

// The moment k of a row into S: a smooth curve through its keys, but arriving at full speed at a blow (hit) and stopping there
const CH = ['p', 'a', 'e'];
function sample(keys, k, S) {
  let i = 1; while (i < keys.length - 1 && k > keys[i][0]) i++;
  const [t0, A] = keys[i - 1], [t1, B] = keys[i], h = t1 - t0, t = Math.max(0, Math.min(1, (k - t0) / h)), P = keys[i - 2], N = keys[i + 1];
  const t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = 3 * t2 - 2 * t3, h3 = t3 - t2;
  const still = same(A, B), one = (a, b, p, n) => {
    if (still) return a;
    const m0 = A.hit || !P ? 0 : (b - p) / (t1 - P[0]), m1 = B.hit ? (b - a) / h * 1.6 : !N || N[1].hit === undefined && same(B, N[1]) ? 0 : (n - a) / (N[0] - t0);
    return h0 * a + h1 * h * m0 + h2 * b + h3 * h * m1;
  };
  for (const c of CH) for (let j = 0; j < 3; j++) S[c].setComponent(j, one(A[c][j], B[c][j], P?.[1][c][j], N?.[1][c][j]));
  S.o = A.o + (B.o - A.o) * t2 * (3 - 2 * t);
  return S;
}
const same = (a, b) => CH.every(c => a[c].every((v, i) => v === b[c][i]));

const V = () => new THREE.Vector3();
const S0 = { p: V(), a: V(), e: V(), o: 0 }, W = { f: V(), l: V(), x: V(), z: V(), s: V(), o: V(), h: V(), g: V(), pa: V(), pb: V(), sa: V(), sb: V() };
const MN = new THREE.Matrix4(), MI = new THREE.Matrix4(), Q0 = [0, 1, 2, 3].map(() => new THREE.Quaternion()), QA = new THREE.Quaternion(), QB = new THREE.Quaternion();
const MIRROR = new THREE.Vector3(-1, 1, 1), PALM = new THREE.Vector3(0, -0.07, 0.03), HAND_M = 0.085;   // (PALM: where a tool sits in the hand, actors.js make; HAND_M: from the wrist to it)
const UP = new THREE.Vector3(0, 1, 0);

// Place m's tool along its stroke and both hands on it. q: { pose, item, k (0 to 1), w (0 to 1: eased in and out), reach (m, how
// far ahead what it hits is, or null) }. The trunk is posed already, the root where it is drawn. Writes the arms and the hand's group
export function toolHands(m, P, q) {
  const B = P.r?.bones, hand = m.hand, par = hand?.parent;
  if (!par || !B?.handL || !B.handR || !hand.children[0]) return false;
  const R = q.pose, S = sample(R.keys, q.k, S0), y = R.at?.[ITEMS[q.item]?.tool] ?? R.y;
  P.root.updateWorldMatrix(true, false);
  const E = P.root.matrixWorld.elements, f = W.f.set(E[8], 0, E[10]).normalize(), l = W.l.set(E[0], 0, E[2]).normalize();
  // (a taller or a shorter body: the points at its own height; the shoulders of 1.75 are at 1.43. The ground: the feet's)
  const s = Math.max(0.6, Math.min(1.25, (m.shoulderH ||= P.arms[0].getWorldPosition(W.s).y - E[13]) / 1.43));
  // (further or nearer than the row was made for: the hands go out or back with it, as far as the arms go)
  const more = R.reach && q.reach > 0 ? Math.max(-0.14, Math.min(0.2, q.reach - R.reach)) * bump(q.k) : 0;
  const to = (v, out) => out.copy(l).multiplyScalar(v.x).addScaledVector(UP, v.y).addScaledVector(f, v.z);
  const at = to(S.p, W.o).multiplyScalar(s).addScaledVector(f, more); at.x += E[12]; at.y += E[13]; at.z += E[14];
  const ax = to(S.a, W.h).normalize(), e = to(S.e, W.g); e.addScaledVector(ax, -e.dot(ax)).normalize();
  // (the tool's frame: +y the haft, x or z the edge; mirrored in x, as every tool in the hand)
  const X = W.x, Z = W.z;
  if (R.edge === 'x') { X.copy(e).negate(); Z.crossVectors(X, ax); } else { Z.copy(e); X.crossVectors(ax, Z); }
  const M = (m.toolM ||= new THREE.Matrix4()).makeBasis(X, ax, Z).scale(MIRROR), o = W.s.copy(at).addScaledVector(ax, -y);
  M.setPosition(o);
  // (the model lies turned in the hand's group: undone, so that what is placed is the tool's own frame)
  M.multiply(MI.makeRotationFromQuaternion(QA.copy(hand.children[0].quaternion).invert()));
  // (the palms on the haft; the wrists back from them towards the shoulders, and set right by what the palm missed)
  const pal = [W.pa, W.pb], b = R.hand; pal[b].copy(at); pal[1 - b].copy(o).addScaledVector(ax, S.o);
  const keep = [P.arms[0], P.fore[0], P.arms[1], P.fore[1]];
  if (q.w < 1) for (let i = 0; i < 4; i++) Q0[i].copy(keep[i].quaternion);
  for (let i = 0; i < 2; i++) {
    const H = i ? B.handL : B.handR, side = i ? 1 : -1;
    const back = P.arms[i].getWorldPosition(W.sa).addScaledVector(l, side * 0.12).addScaledVector(UP, -0.1).sub(pal[i]).normalize();
    const pole = W.sb.copy(l).multiplyScalar(side * 0.8).addScaledVector(UP, -1).addScaledVector(f, -0.35);
    const wrist = back.multiplyScalar(HAND_M).add(pal[i]);
    for (let n = 0; n < 2; n++) {
      armIK(P, i, wrist, pole, 1);
      H.updateWorldMatrix(true, false);
      const miss = H.localToWorld(QV.copy(PALM)).sub(pal[i]);
      if (miss.lengthSq() < 4e-5) break;
      if (n === 0) wrist.sub(miss);
    }
    if (n2(m)) m.toolMiss[i] = H.localToWorld(QV.copy(PALM)).distanceTo(pal[i]);
  }
  if (q.w < 1) for (let i = 0; i < 4; i++) { QA.copy(keep[i].quaternion); keep[i].quaternion.copy(Q0[i]).slerp(QA, q.w); }
  // (the tool: where the stroke has it; easing in or out, on its way from where the hand alone holds it)
  par.updateWorldMatrix(true, false);
  if (q.w < 1) {
    hand.updateMatrix(); MN.multiplyMatrices(par.matrixWorld, hand.matrix);
    MN.decompose(W.pa, QA, W.sa); M.decompose(W.pb, QB, W.sb);
    MN.compose(W.pa.lerp(W.pb, q.w), QA.slerp(QB, q.w), W.sa.lerp(W.sb, q.w));
  } else MN.copy(M);
  MI.copy(par.matrixWorld).invert().multiply(MN).decompose(hand.position, hand.quaternion, hand.scale);
  return true;
}
const QV = V();
const n2 = m => (m.toolMiss ||= [0, 0]);   // (how far each palm is left from the haft, m: read by the tests)
const bump = k => (k < 0.3 ? 0 : k < 0.6 ? (k - 0.3) / 0.3 : k < 0.75 ? 1 : (1 - k) / 0.25);

// From your own eyes (engine.js updateViewmodel), where no arms are drawn: the tool's way at the bottom right of the view by the
// same moments: [k, x, y, z (m), pitch, yaw, roll (rad)] added to how it is held
const EYES = {
  mow: [[0, 0, 0, 0, 0, 0, 0], [0.26, 0.12, 0, -0.1, -0.95, -0.42, -0.15], [0.5, -0.18, -0.02, -0.18, -1.1, 0.12, 0], [0.74, -0.42, 0, -0.1, -0.95, 0.62, 0.15], [1, 0, 0, 0, 0, 0, 0]],
  chop: [[0, 0, 0, 0, 0, 0, 0], [0.36, 0.06, 0.12, 0.02, 0.35, -0.3, -0.4], [0.6, -0.3, 0.06, -0.16, -0.85, 0.35, 0.75], [0.72, -0.3, 0.06, -0.16, -0.85, 0.35, 0.75], [1, 0, 0, 0, 0, 0, 0]],
  golpe: [[0, 0, 0, 0, 0, 0, 0], [0.38, -0.2, 0.34, 0.1, 0.85, 0, 0], [0.62, -0.3, -0.02, -0.2, -1.15, 0, 0.1], [0.72, -0.3, -0.02, -0.2, -1.15, 0, 0.1], [1, 0, 0, 0, 0, 0, 0]],
  cavar: [[0, 0, 0, 0, 0, 0, 0], [0.36, -0.16, 0.26, 0.08, 0.6, 0, 0], [0.6, -0.28, -0.06, -0.24, -1.2, 0, 0.1], [0.82, -0.28, -0.1, 0, -1.25, 0, 0.1], [1, 0, 0, 0, 0, 0, 0]],
  palear: [[0, 0, 0, 0, 0, 0, 0], [0.28, -0.05, 0.12, 0.14, -0.25, 0.1, 0], [0.54, -0.18, -0.12, -0.26, -0.55, 0.15, 0], [0.7, -0.18, -0.14, -0.12, 0.1, 0.15, 0], [0.85, -0.1, 0.06, -0.06, 0.3, 0.05, 0], [1, 0, 0, 0, 0, 0, 0]],
};
const EYE = [0, 0, 0, 0, 0, 0];
export function eyeStroke(anim) {
  if (!anim || !twoHanded(anim.kind, anim.item)) return null;
  const L = EYES[anim.kind], k = Math.min(1, anim.t / anim.dur);
  let i = 1; while (i < L.length - 1 && k > L[i][0]) i++;
  const a = L[i - 1], b = L[i], t = (k - a[0]) / (b[0] - a[0]), u = t * t * (3 - 2 * t);
  for (let j = 0; j < 6; j++) EYE[j] = a[j + 1] + (b[j + 1] - a[j + 1]) * u;
  return EYE;
}
