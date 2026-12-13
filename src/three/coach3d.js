// The stagecoach (PENDIENTES.md #20; its stops and its trips: ../coach.js). A closed body on four spoked wheels (the hind pair
// bigger), its doors and glass on both sides, the coachman's box in front with its footboard, a rear boot and a roped load
// on the roof, the pole and the bars the traces pull from, and two draft horses (animals.js horseModel, a Bretón's build) with
// the cart's collar (cart3d.js setCollar) and reins from the box to their bits. Its origin is on the ground between the axles,
// +z its front, as every model of the game. The body, the glass and the wheels are made once and shared (never released: a
// few small geometries); the horses and the reins are each coach's own (disposeCoach). About 3,500 triangles and the horses.
import * as THREE from 'three';
import { Builder, paint, mergeParts } from './geo.js';
import { horseModel, animateHorse, disposeAnimal } from './animals.js';
import { setCollar } from './cart3d.js';

// Sizes (m): the wheels (radius, the hind and the front pair, and how far out), the axles (z); the floor inside, where the hips
// of whoever rides inside go and those of the coachman on the box ([x, y, z]); where the horses stand; its footprint (from its
// back to the horses' noses, and half its width with the wheels) and how far out from its middle one steps down at a door
export const COACH = {
  REAR_R: 0.62, FRONT_R: 0.47, TRACK: 0.9, REAR_Z: -0.9, FRONT_Z: 1.0,
  FLOOR: 0.85, SEAT: [0, 1.3, -0.2], BOX: [0, 1.96, 1.47],
  HORSE_X: 0.52, HORSE_Z: 3.15,
  BACK: -1.7, FRONT: 4.4, HALF: 1.0, DOOR: 1.35,
};
const C = { paint: '#5a2b23', dark: '#2a231e', trim: '#94763e', wood: '#664a30', wheel: '#5e3a24', iron: '#2f2e2c', leather: '#3c2a1e', canvas: '#7a6c52', brass: '#a8863c', frame: '#1f1915', rope: '#968262' };
const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 });
const GLASS = new THREE.MeshStandardMaterial({ color: '#1e272b', roughness: 0.08, metalness: 0.55, transparent: true, opacity: 0.6, depthWrite: false });
const REIN = new THREE.MeshStandardMaterial({ color: '#2e2018', roughness: 0.85 });

// A cylinder from a to b (radius r0 at a, r1 at b), painted
function rod(parts, c, a, b, r0, r1 = r0, seg = 7) {
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), len = d.length(), g = new THREE.CylinderGeometry(r1, r0, len, seg);
  g.applyMatrix4(new THREE.Matrix4().compose(A.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1)));
  parts.push(paint(g, c));
}

let SHARED = null;
function shared() {
  if (SHARED) return SHARED;
  const B = new Builder(), parts = [];
  // (a rounded box, its corners in any order)
  const rb = (c, x0, y0, z0, x1, y1, z1, r = 0.03) => { B.tint(c); B.roundBox(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), r); };
  const W = 0.74, Y0 = COACH.FLOOR, Y1 = 2.3, Z = 1.25;
  // The body: the painted panels below, the dark band of the windows, the moulding between them and the roof
  rb(C.paint, -W, Y0, -Z, W, 1.6, Z, 0.08);
  rb(C.dark, -W + 0.01, 1.6, -Z + 0.01, W - 0.01, Y1, Z - 0.01, 0.05);
  rb(C.trim, -W - 0.012, 1.56, -Z - 0.012, W + 0.012, 1.62, Z + 0.012, 0.01);
  rb(C.dark, -W - 0.06, Y1, -Z - 0.07, W + 0.06, Y1 + 0.09, Z + 0.07, 0.03);
  rb(C.frame, -W - 0.008, Y0 - 0.02, -Z - 0.008, W + 0.008, Y0 + 0.05, Z + 0.008, 0.02);
  // The doors (their frame, the handle) and the iron step under each
  for (const s of [-1, 1]) {
    const x = s * (W + 0.006);
    for (const z of [-0.43, 0.43]) rb(C.frame, x - 0.012, 0.93, z - 0.022, x + 0.012, 2.2, z + 0.022, 0.006);
    rb(C.frame, x - 0.012, 0.93, -0.45, x + 0.012, 0.965, 0.45, 0.006);
    rb(C.brass, s * (W + 0.005), 1.41, 0.24, s * (W + 0.035), 1.46, 0.33, 0.008);
    rb(C.iron, s * (W + 0.04), 0.5, -0.2, s * (W + 0.3), 0.54, 0.2, 0.01);
    rod(parts, C.iron, [s * (W + 0.04), 0.52, -0.16], [s * (W - 0.05), Y0 + 0.02, -0.16], 0.014);
    rod(parts, C.iron, [s * (W + 0.04), 0.52, 0.16], [s * (W - 0.05), Y0 + 0.02, 0.16], 0.014);
    // (the sills under the windows)
    for (const [z0, z1] of [[-1.1, -0.55], [-0.33, 0.33], [0.55, 1.1]]) rb(C.trim, s * (W - 0.01), 1.66, z0, s * (W + 0.03), 1.69, z1, 0.008);
  }
  // On the roof: the rail round it, the load in canvas and its ropes
  for (const x of [-0.7, 0.7]) {
    rod(parts, C.iron, [x, 2.52, -1.18], [x, 2.52, 1.18], 0.014);
    for (const z of [-1.15, 0, 1.15]) rod(parts, C.iron, [x, Y1 + 0.09, z], [x, 2.53, z], 0.012);
  }
  rb(C.canvas, -0.56, Y1 + 0.09, -0.98, 0.56, 2.72, 0.55, 0.08);
  for (const z of [-0.55, 0.12]) rb(C.rope, -0.57, Y1 + 0.09, z - 0.02, 0.57, 2.73, z + 0.02, 0.01);
  // The rear boot, in leather, and the coachman's box in front: its seat, its back against the body and the footboard on irons
  rb(C.leather, -0.62, 1.0, -Z + 0.02, 0.62, 1.72, -1.62, 0.08);
  rb(C.paint, -0.66, 1.22, Z - 0.02, 0.66, 1.8, 1.72, 0.05);
  rb(C.leather, -0.62, 1.8, Z + 0.02, 0.62, 1.9, 1.7, 0.04);
  rb(C.leather, -0.62, 1.9, Z, 0.62, 2.24, Z + 0.07, 0.03);
  rb(C.wood, -0.66, 1.4, 1.72, 0.66, 1.45, 2.12, 0.012);
  for (const s of [-1, 1]) rod(parts, C.iron, [s * 0.6, 1.41, 2.08], [s * 0.45, 0.62, 1.4], 0.016);
  // The lamps, at the front corners
  for (const s of [-1, 1]) {
    rod(parts, C.iron, [s * (W + 0.02), 1.86, Z - 0.05], [s * (W + 0.1), 1.9, Z - 0.05], 0.012);
    rb(C.dark, s * (W + 0.05), 1.86, Z - 0.11, s * (W + 0.16), 2.06, Z + 0.01, 0.015);
    rb(C.brass, s * (W + 0.065), 1.9, Z + 0.005, s * (W + 0.145), 2.0, Z + 0.015, 0.004);
    rb(C.dark, s * (W + 0.04), 2.06, Z - 0.12, s * (W + 0.17), 2.09, Z + 0.02, 0.01);
  }
  // Under it: the two perches, the springs over each axle and the axles
  for (const s of [-1, 1]) {
    rb(C.wood, s * 0.28, 0.5, -1.5, s * 0.4, 0.62, 1.9, 0.02);
    for (const z of [COACH.REAR_Z, COACH.FRONT_Z]) {
      rb(C.iron, s * 0.52, 0.72, z - 0.42, s * 0.68, 0.76, z + 0.42, 0.01);
      rb(C.iron, s * 0.54, 0.76, z - 0.32, s * 0.66, 0.8, z + 0.32, 0.01);
      rod(parts, C.iron, [s * 0.6, 0.8, z], [s * 0.6, Y0, z], 0.02);
    }
  }
  rod(parts, C.iron, [-COACH.TRACK - 0.02, COACH.REAR_R, COACH.REAR_Z], [COACH.TRACK + 0.02, COACH.REAR_R, COACH.REAR_Z], 0.035);
  rod(parts, C.iron, [-COACH.TRACK - 0.02, COACH.FRONT_R, COACH.FRONT_Z], [COACH.TRACK + 0.02, COACH.FRONT_R, COACH.FRONT_Z], 0.035);
  for (const s of [-1, 1]) rod(parts, C.iron, [s * 0.6, COACH.REAR_R, COACH.REAR_Z], [s * 0.6, 0.72, COACH.REAR_Z], 0.025);
  for (const s of [-1, 1]) rod(parts, C.iron, [s * 0.6, COACH.FRONT_R, COACH.FRONT_Z], [s * 0.6, 0.72, COACH.FRONT_Z], 0.025);
  // The pole between the horses, the splinter bar across and a swingletree for each horse, and its traces to the collar
  const HX = COACH.HORSE_X, HZ = COACH.HORSE_Z;
  rod(parts, C.wood, [0, 0.52, COACH.FRONT_Z + 0.2], [0, 1.0, HZ + 0.85], 0.048, 0.036);
  rod(parts, C.wood, [-0.95, 0.68, 1.95], [0.95, 0.68, 1.95], 0.034);
  for (const s of [-1, 1]) {
    const hx = s * HX;
    rod(parts, C.wood, [hx - 0.41, 0.7, 2.03], [hx + 0.41, 0.7, 2.03], 0.024);
    rod(parts, C.iron, [hx, 0.68, 1.97], [hx, 0.7, 2.03], 0.018);
    for (const t of [-1, 1]) rod(parts, C.leather, [hx + t * 0.39, 0.7, 2.04], [hx + t * 0.29, 1.05, HZ + 0.44], 0.014);
  }
  rod(parts, C.iron, [0, 0.98, HZ + 0.82], [0, 1.0, HZ + 0.9], 0.03);
  parts.unshift(B.geometry());
  const body = mergeParts(parts);
  // The glass: three panes on each side (the door's in the middle), one in front and one behind
  const G = new Builder();
  for (const s of [-1, 1]) for (const [z0, z1] of [[-1.08, -0.57], [-0.31, 0.31], [0.57, 1.08]]) G.box(s * (W + 0.004) - 0.004, 1.7, z0, s * (W + 0.004) + 0.004, 2.16, z1);
  for (const s of [-1, 1]) G.box(-0.48, 1.72, s * (Z + 0.004) - 0.004, 0.48, 2.15, s * (Z + 0.004) + 0.004);
  SHARED = { body, glass: G.geometry(), rear: wheelGeo(COACH.REAR_R), front: wheelGeo(COACH.FRONT_R) };
  return SHARED;
}
// A spoked wheel of radius r, its axle along x: the iron tyre, the felloe, twelve spokes and the hub with its cap
function wheelGeo(r) {
  const parts = [], n = 12;
  const tyre = new THREE.TorusGeometry(r - 0.022, 0.028, 5, 30); tyre.rotateY(Math.PI / 2); parts.push(paint(tyre, C.iron));
  const felloe = new THREE.TorusGeometry(r - 0.075, 0.036, 5, 30); felloe.rotateY(Math.PI / 2); parts.push(paint(felloe, C.wheel));
  const hub = new THREE.CylinderGeometry(0.075, 0.09, 0.2, 10); hub.rotateZ(Math.PI / 2); parts.push(paint(hub, C.wheel));
  const cap = new THREE.CylinderGeometry(0.045, 0.045, 0.25, 8); cap.rotateZ(Math.PI / 2); parts.push(paint(cap, C.iron));
  for (let i = 0; i < n; i++) { const s = new THREE.BoxGeometry(0.028, r - 0.15, 0.04); s.translate(0, 0.08 + (r - 0.15) / 2, 0); s.rotateX((i * 2 * Math.PI) / n); parts.push(paint(s, C.wheel)); }
  return mergeParts(parts);
}

// A new coach (a Group: userData.wheels, horses, reins)
export function coachModel() {
  const S = shared(), g = new THREE.Group();
  g.rotation.order = 'YXZ';
  const body = new THREE.Mesh(S.body, MAT); body.castShadow = true; body.receiveShadow = true; g.add(body);
  const glass = new THREE.Mesh(S.glass, GLASS); g.add(glass);
  const wheels = [];
  for (const [z, r, geo] of [[COACH.REAR_Z, COACH.REAR_R, S.rear], [COACH.FRONT_Z, COACH.FRONT_R, S.front]]) for (const s of [-1, 1]) {
    const w = new THREE.Mesh(geo, MAT); w.position.set(s * COACH.TRACK, r, z); w.castShadow = true; w.receiveShadow = true; w.userData.r = r; g.add(w); wheels.push(w);
  }
  for (const m of [body, glass, ...wheels]) m.userData.shared = true;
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
  // (the reins: from the coachman's hands to each bit, where the bridle has them; without the bridle, none)
  g.updateMatrixWorld(true);
  const hands = [[-0.1, 2.12, 1.76], [0.1, 2.12, 1.76]], R = [], P = new THREE.Vector3();
  for (const h of horses) {
    const u = h.userData;
    if (!u.bits || !u.head) continue;
    u.bits.forEach((b, i) => { P.copy(b).applyMatrix4(u.head.matrixWorld); rod(R, '#2e2018', hands[i], [P.x, P.y, P.z], 0.007, 0.007, 4); });
  }
  let reins = null;
  if (R.length) { reins = new THREE.Mesh(mergeParts(R), REIN); reins.castShadow = false; g.add(reins); }
  g.userData = { wheels, horses, reins };
  return g;
}
// Move what moves: the wheels by the metres gone (ds), the horses at speed (m/s) and at their gait (0 walk, 1 trot; undefined
// standing, as a horse nobody rides), t the game's time
export function poseCoach(g, ds, speed, t, dt) {
  const U = g.userData;
  if (ds) for (const w of U.wheels) w.rotation.x = (w.rotation.x + ds / w.userData.r) % (Math.PI * 2);
  const gait = speed > 0.05 ? (speed > 1.8 ? 1 : 0) : undefined;
  for (const h of U.horses) animateHorse(h, speed, t, null, dt, gait);
}
export function disposeCoach(g) {
  if (!g) return;
  g.removeFromParent();
  for (const h of g.userData.horses || []) disposeAnimal(h);
  g.userData.reins?.geometry.dispose();
  g.userData = {};
}
