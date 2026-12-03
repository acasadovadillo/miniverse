// A person's limbs put where they must reach, and the trunk bent as a body bends (plan F2, F3). For any body of
// realperson.js (a ring person or a MakeHuman one on its bones): its lengths are read from its bones, never constants, so
// a child, a tall or a wide body all reach their own way.
//   legIK(P, i, ankle, pitch)   a leg's thigh, knee and foot so that its ankle is at a point of the pelvis's frame
//   pelvisPoint(P, world, out)  a point of the world in the pelvis's frame (bone units: a child's scale counted)
//   armIK(P, i, W, pole, w)     an arm's shoulder and elbow so that its wrist is at a point of the world, the elbow towards pole
//   bendTrunk(P, x, hinge)      bending forward (or back) x rad: shared by the spine and the chest, and from 0.3 rad by the hip
// Conventions (plan §0): P.legs, P.shins, P.arms, P.fore are [right, left]; a person faces +z, its left is +x; Euler XYZ.
import * as THREE from 'three';

const V = { t: new THREE.Vector3(), l: new THREE.Vector3(), a: new THREE.Vector3(), sh: new THREE.Vector3(), pole: new THREE.Vector3(), p: new THREE.Vector3(), u: new THREE.Vector3(), v: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), f: new THREE.Vector3(), w: new THREE.Vector3(), hand: new THREE.Vector3(), s: new THREE.Vector3() };
const Q = { par: new THREE.Quaternion(), inv: new THREE.Quaternion(), rest: new THREE.Quaternion(), sol: new THREE.Quaternion(), q0: new THREE.Quaternion() };
const M = new THREE.Matrix4(), EZ = new THREE.Vector3(0, 0, 1);
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
const FOOT_MIN = -0.9, FOOT_MAX = 0.7, KNEE_SOFT = 0.03;   // (how far the foot bends from the shin: toe up, toe down; the least knee; rad)

// A point of the world in the pelvis's frame (P.body's: where P.legs[i].position is), in bone units
export function pelvisPoint(P, world, out = new THREE.Vector3()) {
  P.body.updateWorldMatrix(true, false);
  return P.body.worldToLocal(out.copy(world));
}

// Leg i (0 right, 1 left) with its ankle (the foot bone) at `ankle`, a point of the pelvis's frame. Exact for the bones'
// own offsets (a MakeHuman knee is not straight under the hip): the knee bends to the length hip-ankle (a point out of
// reach, at the nearest the leg gets, along the same line); the thigh turns aside (z) and forward (x) to it, the knee
// always ahead. Near straight, two knees give the length (a MakeHuman leg's straight line is not at a knee of 0): the one
// nearer the knee as it is, so a pose fed back gives itself and nothing flips from frame to frame. pitch: how much the
// pelvis is pitched forward against the ground (rad), for the sole to stay level in the world; null leaves the foot as it
// is. Returns false without the bones
export function legIK(P, i, ankle, pitch = 0) {
  const L = P.legs?.[i], S = P.shins?.[i], B = P.r?.bones, F = i === 0 ? B?.footR : B?.footL;
  if (!L || !S || !F) return false;
  const K = S.position, A = F.position, t = V.t.copy(ankle).sub(L.position);
  // (the knee: |K + Rx(φ)·A| = d. K·Rx(φ)A = kx·ax + R·cos(φ - δ))
  const p1 = K.y * A.y + K.z * A.z, p2 = K.z * A.y - K.y * A.z, R = Math.hypot(p1, p2) || 1e-9, dl = Math.atan2(p2, p1);
  // (never quite straight: KNEE_SOFT from the bones' straight line, where the knee would snap; the walk's tables go to 5°)
  const c0 = K.lengthSq() + A.lengthSq() + 2 * K.x * A.x, dMax = Math.sqrt(Math.max(0, c0 + 2 * R * Math.cos(KNEE_SOFT))), dMin = Math.sqrt(Math.max(0, c0 - 2 * R));
  const tl = t.length();
  if (tl < 1e-6) return false;
  const d = cl(tl, dMin + 0.01, dMax);
  if (d !== tl) t.multiplyScalar(d / tl);
  const ac = Math.acos(cl((d * d - c0) / (2 * R), -1, 1)), cur = S.rotation.x;
  const phi = dl - ac >= 0 && Math.abs(dl - ac - cur) < Math.abs(dl + ac - cur) ? dl - ac : dl + ac;
  // (the ankle in the thigh's frame with that knee; then Rx(θ)·Rz(γ) of it onto t: γ for its x, θ for the rest)
  const ca = Math.cos(phi), sa = Math.sin(phi), l = V.l.set(K.x + A.x, K.y + ca * A.y - sa * A.z, K.z + sa * A.y + ca * A.z);
  const r2 = Math.hypot(l.x, l.y) || 1e-9, eps = Math.atan2(l.y, l.x);
  const gam = wrap(-Math.acos(cl(t.x / r2, -1, 1)) - eps);
  const yy = Math.sin(gam) * l.x + Math.cos(gam) * l.y, th = wrap(Math.atan2(t.z, t.y) - Math.atan2(l.z, yy));
  L.rotation.set(th, 0, gam); S.rotation.x = phi;
  if (pitch !== null) F.rotation.x = cl(-(pitch + th + phi), FOOT_MIN, FOOT_MAX);
  return true;
}

// The frame (as a turn of the arm's parent's frame) whose -y is `down` and whose +z is as near `fwd` as it can be
function basis(down, fwd, out) {
  V.y.copy(down).negate();
  V.z.copy(fwd).addScaledVector(down, -fwd.dot(down));
  if (V.z.lengthSq() < 1e-10) V.z.set(0, 0, 1).addScaledVector(down, -down.z);
  V.z.normalize(); V.x.crossVectors(V.y, V.z);
  return out.setFromRotationMatrix(M.makeBasis(V.x, V.y, V.z));
}
// The shoulder and the elbow of arm i for its wrist at a world point W (in the arm's parent's frame t, its length d): the
// upper arm along u, the forearm bending in the plane of u and the pole. Writes the arm's turn in Q.sol, returns the elbow
function solveArm(A, F, H, t, pole) {
  const La = F.position.length(), Lf = H.position.length(), tl = t.length();
  if (tl < 1e-6) return null;
  const d = cl(tl, Math.abs(La - Lf) + 0.01, (La + Lf) * 0.999), th = V.t.copy(t).divideScalar(tl);
  const flex = Math.PI - Math.acos(cl((La * La + Lf * Lf - d * d) / (2 * La * Lf), -1, 1));
  const al = Math.acos(cl((La * La + d * d - Lf * Lf) / (2 * La * d), -1, 1));
  // (the pole's part across the line shoulder-wrist: where the elbow goes; along it, any side)
  const pp = V.p.copy(pole).addScaledVector(th, -pole.dot(th));
  if (pp.lengthSq() < 1e-10) pp.set(0, 0, -1).addScaledVector(th, th.z);
  pp.normalize();
  const u = V.u.copy(th).multiplyScalar(Math.cos(al)).addScaledVector(pp, Math.sin(al));
  const v = V.v.copy(th).multiplyScalar(d).addScaledVector(u, -La).divideScalar(Lf);
  // (the forearm bends towards the arm's +z: that axis goes where the forearm leaves the upper arm's line)
  const z = V.w.copy(v).addScaledVector(u, -v.dot(u));
  if (z.lengthSq() < 1e-10) z.copy(pp).negate();
  basis(u, z.normalize(), Q.sol);
  // (the arm's own rest is not straight down on a MakeHuman body: the turn takes its rest line to u, not -y)
  const f = V.f.copy(F.position).normalize();
  basis(f, EZ, Q.rest);
  Q.sol.multiply(Q.rest.invert());
  return flex;
}
// Arm i (0 right, 1 left) with its wrist at the world point W and the elbow towards the world direction pole (null: back,
// a little out and down, as an arm bends), by w (0..1) from how it is posed now. Two passes: the second aims as far off as
// the first missed (the forearm's own rest line, the hand's), under 2 cm. The matrices are brought up to date here: call it
// once the root and the trunk are where they will be drawn this frame. Returns the miss left (m), or -1 without the bones
export function armIK(P, i, W, pole = null, w = 1) {
  const A = P.arms?.[i], F = P.fore?.[i], B = P.r?.bones, H = i === 0 ? B?.handR : B?.handL;
  if (!A || !F || !H || !A.parent || !(w > 0)) return -1;
  const fx0 = F.rotation.x, fy0 = F.rotation.y, fz0 = F.rotation.z;
  Q.q0.copy(A.quaternion);
  const pa = A.parent;
  pa.updateWorldMatrix(true, false);
  pa.matrixWorld.decompose(V.sh, Q.par, V.s);
  Q.inv.copy(Q.par).invert();
  const sc = V.s.x || 1;
  V.sh.copy(A.position).applyMatrix4(pa.matrixWorld);
  const pl = V.pole;
  if (pole) pl.copy(pole).applyQuaternion(Q.inv); else pl.set(i === 0 ? -0.3 : 0.3, -0.25, -1);
  pl.normalize();
  const aim = V.a.copy(W);
  let miss = 0;
  for (let pass = 0; pass < 2; pass++) {
    const t = V.l.copy(aim).sub(V.sh).applyQuaternion(Q.inv).divideScalar(sc);
    const flex = solveArm(A, F, H, t, V.z.copy(pl));
    if (flex === null) break;
    A.quaternion.copy(Q.sol); F.rotation.set(-flex, 0, 0);
    A.updateWorldMatrix(false, true);
    H.getWorldPosition(V.hand);
    miss = V.hand.distanceTo(W);
    if (pass === 0) aim.add(V.x.copy(W).sub(V.hand));
  }
  // (by w from the pose it had: the first pass's turn is not slerped twice)
  if (w < 1) {
    Q.sol.copy(A.quaternion); A.quaternion.copy(Q.q0).slerp(Q.sol, w);
    const fx = F.rotation.x; F.rotation.set(fx0 + (fx - fx0) * w, fy0 * (1 - w), fz0 * (1 - w));
    A.updateWorldMatrix(false, true);
  }
  return miss;
}

// Bending the trunk forward (x > 0) or back: a back bends along its length, not at the ribs. Up to 0.3 rad the spine
// takes 0.6 and the chest 0.4; from there the hip takes a growing share (0.35 from 0.6 rad, eased: no step), the pelvis
// going back as it does (as a body bending keeps its weight over the feet), and the legs put back with legIK so the ankles
// and the soles stay exactly where they were (the plan's counter-turn of the thighs assumed straight legs hung on the
// pelvis's axis: with a gesture's bent knees and a MakeHuman hip joint below it, the feet slid 2 cm). Call it after the legs are written (a gesture's lx/kx, the crouch), never in the
// wheelbarrow's pose (carry3d.js lean assigns its own). Inside poseBones only: it adds (+=) to the pose of animate().
// hinge false: the hip stays on its seat (riding, sitting, in a boat): spine and chest only, in the same shares
export function bendTrunk(P, x, hinge = true) {
  const s = P.r?.bones?.spine;
  if (!s || !P.body) { P.torso.rotation.x += x; return; }
  const u = hinge ? cl((Math.abs(x) - 0.3) / 0.3, 0, 1) : 0, hip = 0.35 * u * u * (3 - 2 * u);
  s.rotation.x += x * (0.6 - hip * 0.5); P.torso.rotation.x += x * (0.4 - hip * 0.5);
  if (hip > 0) {
    const h = x * hip, L = P.body.position.y, back = L * Math.sin(h) * 0.5, B = P.r.bones;   // (the hip's height, in bone units)
    const feet = [B.footR, B.footL];
    // (the ankles where they are, in the body's parent's frame, which this does not move: local matrices only, the world
    // ones are a frame old inside poseBones)
    for (let i = 0; i < 2; i++) if (feet[i]) ankleIn(P, i, KEEP[i]);
    P.body.rotation.x += h; P.body.position.z -= back;
    if (!feet[0] || !feet[1]) { for (const l of P.legs) l.rotation.x -= h + Math.asin(cl(back / (L || 1), -0.5, 0.5)); return; }
    P.body.updateMatrix(); M.copy(P.body.matrix).invert();
    for (let i = 0; i < 2; i++) {
      const Lg = P.legs[i], S = P.shins[i], s0 = Lg.rotation.x + S.rotation.x;
      legIK(P, i, KEEP[i].applyMatrix4(M), null);
      feet[i].rotation.x += s0 - (Lg.rotation.x + S.rotation.x) - h;   // (the sole as it was against the ground)
    }
  }
}
const KEEP = [new THREE.Vector3(), new THREE.Vector3()], MB = [new THREE.Matrix4(), new THREE.Matrix4()];
// Ankle i in the frame the body bone hangs in, from the bones' local transforms (also the guard's planted feet, actors.js)
export function ankleIn(P, i, out) {
  const B = P.r.bones, F = i === 0 ? B.footR : B.footL;
  P.body.updateMatrix(); P.legs[i].updateMatrix(); P.shins[i].updateMatrix();
  MB[0].multiplyMatrices(P.body.matrix, P.legs[i].matrix); MB[1].multiplyMatrices(MB[0], P.shins[i].matrix);
  return out.copy(F.position).applyMatrix4(MB[1]);
}
