// The speed vault's body (src/speedvault.js plans it; three/actors.js poseBones lays this over the walk, after the gestures):
// the take-off with the knees up, the hand to the rail, the hips turned on their side towards the hand with the legs
// together and level going over on the other side, the trunk leant back and less on its side than the hips, the free arm
// up and out for the balance, the head kept level; then the far leg reaching down first and the body upright, running on.
// By u (speedvault.js vaultU: 0 the jump, 0.5 the hips over the rail, 1 the feet down) and w (vaultW: how much is drawn). On any
// body of realperson.js (a ring person or a MakeHuman one on its bones): P.legs, P.shins, P.arms, P.fore are [right, left]; a
// person faces +z, its left is +x; Euler XYZ (three/ik.js). The hand itself goes onto the rail by IK near (actors.js).
// Channels (rad): ROLL the hips over towards the hand's side; PITCH added to the hips' tilt (back is -); YAW the hips turned,
// the legs towards the free side; the thighs (x, - forward) and the knees (+ bent) of the leg on the hand's side (NEAR, the
// lower one) and of the other (FAR, the one that lands); the planted arm (P*: x - forward, z out, the forearm - bent) and
// the free one (F*)
const ROLL = [[0, 0], [0.12, 0.1], [0.32, 0.7], [0.5, 0.9], [0.7, 0.55], [0.88, 0.1], [1, 0]];
const PITCH = [[0, 0], [0.12, 0.08], [0.32, -0.2], [0.5, -0.32], [0.72, -0.12], [0.9, 0.08], [1, 0]];
const YAW = [[0, 0], [0.2, 0.15], [0.5, 0.35], [0.8, 0.15], [1, 0]];
const HIP_NEAR = [[0, -0.3], [0.12, -0.8], [0.3, -1.35], [0.5, -1.5], [0.7, -1.2], [0.86, -0.5], [1, -0.2]];
const HIP_FAR = [[0, -0.3], [0.12, -1.1], [0.3, -1.5], [0.5, -1.55], [0.7, -0.9], [0.86, -0.15], [1, 0]];
const KNEE_NEAR = [[0, 0.4], [0.12, 1.4], [0.3, 1.0], [0.5, 0.5], [0.7, 0.9], [0.86, 0.8], [1, 0.4]];
const KNEE_FAR = [[0, 0.4], [0.12, 1.0], [0.3, 0.55], [0.5, 0.25], [0.7, 0.4], [0.86, 0.3], [1, 0.3]];
const PX = [[0, 0], [0.12, -0.9], [0.3, -0.45], [0.5, -0.15], [0.68, 0.15], [0.85, -0.2], [1, 0]];
const PZ = [[0, 0.05], [0.12, 0.25], [0.3, 0.7], [0.5, 0.85], [0.7, 0.6], [0.85, 0.25], [1, 0.05]];
const PF = [[0, -0.4], [0.12, -0.35], [0.3, -0.12], [0.55, -0.08], [0.75, -0.4], [1, -0.4]];
const FX = [[0, 0], [0.15, -0.7], [0.4, -0.9], [0.6, -0.8], [0.85, -0.3], [1, 0]];
const FZ = [[0, 0.05], [0.15, 0.6], [0.4, 1.25], [0.6, 1.2], [0.85, 0.5], [1, 0.05]];
const FF = [[0, -0.4], [0.3, -0.7], [0.6, -0.6], [1, -0.4]];
// (how much of the hips' roll the spine, the chest, the neck and the head take back; of the hips' turn, the chest)
const BACK = { spine: 0.2, torso: 0.1, neck: 0.2, head: 0.35, chest: 0.7, nod: 0.1 };

function keys(list, k) {
  for (let i = 1; i < list.length; i++) {
    const [k1, v1] = list[i];
    if (k <= k1) { const [k0, v0] = list[i - 1], t = (k - k0) / (k1 - k0 || 1); return v0 + (v1 - v0) * t * t * (3 - 2 * t); }
  }
  return list[list.length - 1][1];
}
const toward = (o, axis, v, w) => { o.rotation[axis] += (v - o.rotation[axis]) * w; };

// s: +1 the left hand on the rail, -1 the right (speedvault.js). The arm on the rail: its index (0 right, 1 left)
export const plantedArm = s => (s > 0 ? 1 : 0);
export function vaultBones(P, u, s, w) {
  if (!P?.body || !P.legs?.[1] || !(w > 0.001)) return;
  const B = P.r?.bones, a = plantedArm(s), f = 1 - a, out = i => (i === 0 ? -1 : 1);
  const roll = keys(ROLL, u), yaw = keys(YAW, u), bump = Math.sin(Math.PI * u);
  // (the hips: on their side towards the hand, a little back, turned; the legs together from them)
  P.body.rotation.z -= s * roll * w;
  P.body.rotation.x += keys(PITCH, u) * w;
  P.body.rotation.y -= s * yaw * w;
  for (let i = 0; i < 2; i++) {
    const near = i === a, L = P.legs[i], S = P.shins?.[i];
    toward(L, 'x', keys(near ? HIP_NEAR : HIP_FAR, u), w);
    toward(L, 'z', 0, w);
    if (S) toward(S, 'x', keys(near ? KNEE_NEAR : KNEE_FAR, u), w);
  }
  // (the trunk less on its side than the hips, and facing on; the head level)
  if (B?.spine) B.spine.rotation.z += s * roll * BACK.spine * w;
  if (P.torso) { P.torso.rotation.z += s * roll * BACK.torso * w; P.torso.rotation.y += s * yaw * BACK.chest * w; }
  if (B?.neck) B.neck.rotation.z += s * roll * BACK.neck * w;
  if (P.head) { P.head.rotation.z += s * roll * BACK.head * w; P.head.rotation.x += BACK.nod * bump * w; }
  // (the arms: the one to the rail, the other up and out)
  const A = P.arms?.[a], F = P.fore?.[a], A2 = P.arms?.[f], F2 = P.fore?.[f];
  if (A) { toward(A, 'x', keys(PX, u), w); toward(A, 'y', 0, w); toward(A, 'z', out(a) * keys(PZ, u), w); }
  if (F) toward(F, 'x', keys(PF, u), w);
  if (A2) { toward(A2, 'x', keys(FX, u), w); toward(A2, 'y', 0, w); toward(A2, 'z', out(f) * keys(FZ, u), w); }
  if (F2) toward(F2, 'x', keys(FF, u), w);
}
