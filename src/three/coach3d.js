// The stagecoach that drives (PENDIENTES.md #20; its stops and its trips: ../coach.js). Its body, wheels, glass and pole are
// coachgeo.js's (shared with the one a player builds, models.js BUILD.stagecoach); here, its two draft horses (animals.js
// horseModel, a Bretón's build) with the cart's collar (cart3d.js setCollar), and the reins from the box to their bits, which
// follow the horses' heads as they move and as each horse stands on its own ground (poseCoach). The horses and the reins are
// each coach's own (disposeCoach). About 3,500 triangles and the horses.
import * as THREE from 'three';
import { horseModel, animateHorse, disposeAnimal } from './animals.js';
import { setCollar } from './cart3d.js';
import { COACH, COACH_C, coachGeos } from './coachgeo.js';

export { COACH };
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
const GLASS = new THREE.MeshStandardMaterial({ color: '#1e272b', roughness: 0.08, metalness: 0.55, transparent: true, opacity: 0.6, depthWrite: false });
const REIN = new THREE.MeshStandardMaterial({ color: COACH_C.rein, roughness: 0.85 });
// (a rein: a thin rod 1 m long from its origin up y, stretched and turned each frame from the coachman's hand to a bit)
const REIN_GEO = new THREE.CylinderGeometry(0.007, 0.007, 1, 4).translate(0, 0.5, 0);
const HANDS = [new THREE.Vector3(-0.1, 2.12, 1.76), new THREE.Vector3(0.1, 2.12, 1.76)];
const UP = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3(), INV = new THREE.Matrix4();
const FR = new THREE.Frustum(), PV = new THREE.Matrix4(), SPH = new THREE.Sphere(new THREE.Vector3(), 5);

// A new coach (a Group: userData.wheels, horses, reins)
export function coachModel() {
  const S = coachGeos(), g = new THREE.Group();
  g.rotation.order = 'YXZ';
  const body = new THREE.Mesh(S.body, MAT); body.castShadow = true; body.receiveShadow = true; g.add(body);
  const team = new THREE.Mesh(S.team, MAT); team.castShadow = true; g.add(team);
  const glass = new THREE.Mesh(S.glass, GLASS); g.add(glass);
  const wheels = [];
  for (const [z, r, geo] of [[COACH.REAR_Z, COACH.REAR_R, S.rear], [COACH.FRONT_Z, COACH.FRONT_R, S.front]]) for (const s of [-1, 1]) {
    const w = new THREE.Mesh(geo, MAT); w.position.set(s * COACH.TRACK, r, z); w.castShadow = true; w.receiveShadow = true; w.userData.r = r; g.add(w); wheels.push(w);
  }
  for (const m of [body, team, glass, ...wheels]) m.userData.shared = true;
  // (the horses: a pair of bays of a Bretón's build, shod, with the cart's collar)
  const horses = [];
  for (const s of [-1, 1]) {
    const h = horseModel('castano', false, true, 1, true, 'breton');
    h.scale.setScalar(h.userData.size || 1);
    h.position.set(s * COACH.HORSE_X, 0, COACH.HORSE_Z);
    h.rotation.order = 'YXZ';
    setCollar(h, true);
    g.add(h); horses.push(h);
  }
  // (the reins: one from a hand to each bit, where the bridle has them; without the bridle, none)
  const reins = [];
  for (const h of horses) {
    const u = h.userData;
    if (!u.bits || !u.head) continue;
    u.bits.forEach((b, i) => { const m = new THREE.Mesh(REIN_GEO, REIN); m.castShadow = false; m.userData = { h, b, hand: HANDS[i] }; g.add(m); reins.push(m); });
  }
  g.userData = { wheels, horses, reins };
  if (reins.length) { g.updateMatrixWorld(true); fitReins(g); }
  return g;
}
// Each rein from its hand to its bit, where the head is now (the group's matrices up to date)
function fitReins(g) {
  INV.copy(g.matrixWorld).invert();
  for (const m of g.userData.reins) {
    const { h, b, hand } = m.userData;
    P.copy(b).applyMatrix4(h.userData.head.matrixWorld).applyMatrix4(INV).sub(hand);
    const len = P.length();
    m.position.copy(hand);
    if (len > 1e-4) m.quaternion.setFromUnitVectors(UP, P.multiplyScalar(1 / len));
    m.scale.set(1, len, 1);
  }
}
// Move what moves: the wheels by the metres gone (ds), the horses at speed (m/s) and at their gait (0 walk, 1 trot; undefined
// standing, as a horse nobody rides), t the game's time; live: the horses animated and the reins kept on their bits (false,
// far or out of sight: as they were)
export function poseCoach(g, ds, speed, t, dt, live = true) {
  const U = g.userData;
  if (ds) for (const w of U.wheels) w.rotation.x = (w.rotation.x + ds / w.userData.r) % (Math.PI * 2);
  if (!live) return;
  const gait = speed > 0.05 ? (speed > 1.8 ? 1 : 0) : undefined;
  for (const h of U.horses) animateHorse(h, speed, t, null, dt, gait);
  if (U.reins.length) { g.updateMatrixWorld(true); fitReins(g); }
}
// Is a coach in the camera's view (the last frame's)?
export function coachSeen(g, camera) {
  if (!camera) return true;
  PV.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  FR.setFromProjectionMatrix(PV);
  SPH.center.copy(g.position);
  return FR.intersectsSphere(SPH);
}
export function disposeCoach(g) {
  if (!g) return;
  g.removeFromParent();
  for (const h of g.userData.horses || []) disposeAnimal(h);
  g.userData = {};
}
