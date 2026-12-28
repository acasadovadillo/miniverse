// Who sits in a motor vehicle, posed by it (docs/planes/PLAN-coche-interior.md T3): each frame, after the vehicles are placed
// (three/vehicles3d.js) and before the people are posed (three/actors.js armPass resolves what is left here in m.ik):
//   - the driver: both hands on the steering wheel's grips (its grip_l and grip_r empties, turned with it up to TURN_MOST: past
//     that the hands stay where they are, as hand over hand), the right one to the gear knob for GEAR_S on a change of gear,
//     the right foot down by the throttle; reversing, the head and the chest over the right shoulder and that arm over the
//     back of the seat beside. Anyone's driver: this game's by its own physics, another player's by their 'vh' (steer, th, g, v)
//   - the others: the hands on the thighs; by a window wound down and going slower than SLOW, the elbow out on its sill
//   - a gesture of its own (FREE: winding the window, carcabin.js; reaching into the glovebox, carbox.js) lets go of its arm,
//     and asleep (carcabin.js) of both, the hands in the lap: actors.js draws those, eased out and back in at FREE_EASE
// Near only (NEAR m from the camera), not while one gets in or out (the transition's own arms) nor lying or down. Nothing with
// no vehicle near; a few vector sums and two armIK per person seated near.
import * as THREE from 'three';
import { WINDOW_OF_SEAT } from '../world/vehiclerec.js';

const NEAR = 16;              // m from the camera
const TURN_MOST = 1.3;        // rad: how far the hands follow the steering wheel round
const SPIN = 8;               // (vehicle3d.js poseVehicle: the steering wheel turns SPIN × the road wheels)
const GEAR_S = 0.45;          // s: the right hand to the gear knob and back
const REVERSE_V = -0.4;       // m/s: slower than this backwards (or in reverse), looking back
const LOOK_BACK = -1.25;      // rad: the head and chest turned (ik.look: over the right shoulder)
const PEDAL = 0.38;           // rad: the right foot down at full throttle
const GRIP = 0.85;            // how closed the hands are on the steering wheel (a fist: 1)
const SLOW = 5;               // m/s: slower than this with the window down, the elbow on the sill
const EASE = 5;               // 1/s: how fast each weight eases
const FREE = new Set(['crank', 'reach']);   // (seated gestures drawn by actors.js emote, its arm let go of here)
const FREE_EASE = 12;         // 1/s: how fast an arm is let go of and taken back
export const SILL = [0.46, 0.3, 0.3];   // m from a passenger's hips to the outer hand on the sill: out, up, forwards
const V = { a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), pole: new THREE.Vector3(), side: new THREE.Vector3(), up: new THREE.Vector3() };
const ZA = new THREE.Vector3(0, 0, 1), QS = new THREE.Quaternion();

export class CarPose {
  constructor() { this.st = new WeakMap(); this.ms = 0; this.n = 0; }   // (st: person model → its eased weights and gear)
  // Each frame: the vehicles' models by id (vehicles3d.js), the people seated in them, their seats
  frame(game, view, models, dt) {
    const V0 = game.vehicles, A = view.actors, cam = view.camera.position;
    this.t = (this.t || 0) + 1;
    if (!V0 || !A || !models.size) return;
    const t0 = performance.now();
    let n = 0;
    const one = (e, vs) => {
      const m = vs && models.get(vs[0]), am = m && A.models.get(e), st = am && this.st.get(am);
      // (seated all along, through its transitions and far away too, its weights kept; a frame or more not seated: out of it, so
      // seated again they start anew, eased in from the transition's arms, and no stale gear)
      if (st) { if (st.f < this.t - 1) this.st.delete(am); else st.f = this.t; }
      if (!am || am.kind !== 'person' || !am.person || !m.visible || m.userData.lod === 'far') return;
      if (am.root.position.distanceTo(cam) > NEAR) return;
      if (am.tr?.on || e.down || am.rag) return;
      this.pose(game, V0, m, am, vs[0], vs[1], e, dt); n++;
    };
    const p = game.player, S = V0.seat;
    if (p && S) one(p, [S.id, S.seat]);
    const L = game.live;
    if (L?.joined) for (const peer of L.peers.values()) { const e = peer.entity, vs = peer.playing && peer.sc === 'world' && e?.vseat; if (vs) one(e, vs); }
    if (game.family?.ents?.size) for (const e of game.family.ents.values()) if (e.vseat) one(e, e.vseat);
    if (game.passers) for (const e of game.passers.people) if (e.vseat) one(e, e.vseat);   // (a driver about to be pulled out: streettheft.js)
    this.n = n;
    this.ms = performance.now() - t0;
  }
  pose(game, V0, m, am, id, seat, e, dt) {
    const u = m.userData, s = u.seats?.[seat];
    if (!s) return;
    const ik = am.ik ||= { arm: [null, null] }, k = Math.min(1, dt * EASE);
    let st = this.st.get(am);
    if (!st) this.st.set(am, st = { back: 0, sill: 0, gear: -99, gt: 9, w: 0, free: [0, 0], r: [0, 1].map(() => ({ at: new THREE.Vector3(), pole: new THREE.Vector3(), w: 0 })) });
    st.f = this.t;
    // (an arm in a gesture of its own, or both asleep: let go of, eased; actors.js emote's a.one, else the free arm it picks)
    const em = e.emote && FREE.has(e.emote.k) ? e.emote.one ?? 1 - (am.person.toolArm ?? 0) : -1, kf = Math.min(1, dt * FREE_EASE);
    for (const i of [0, 1]) st.free[i] += ((e.sleeping || i === em ? 1 : 0) - st.free[i]) * kf;
    const arm = (i, at, pole, w, grip = 0) => { const r = st.r[i]; r.grip = grip; r.at.copy(at); r.pole.copy(pole); r.w = w * (1 - st.free[i]); ik.arm[i] = r; };
    st.w += (1 - st.w) * k;   // (just seated: eased in, from the transition's arms)
    if (m.userData.poseT !== this.t) { m.userData.poseT = this.t; m.updateMatrixWorld(true); }   // (once a frame per vehicle)
    const W = m.matrixWorld;
    V.side.set(1, 0, 0).transformDirection(W);   // (its left, in the world)
    V.up.set(0, 1, 0).transformDirection(W);
    const sideOf = s.x >= 0 ? 1 : -1;   // (the seat's side: +1 its left)
    if (seat === 0 && u.steer) {
      // (the driver: this game's physics, or another's 'vh')
      const own = V0.driveId === id && V0.drive?.ok, D = V0.drive, R = V0.remote.get(id), P = V0.shown.get(id);
      const steer = P?.steer || 0, v = P?.v ?? 0, gear = own ? (D.rpm ? D.box.gear : 0) : Number.isInteger(R?.g) ? R.g : 0, th = own ? D.throttle || 0 : R?.th ?? 0;
      if (gear !== st.gear) { if (st.gear !== -99 && gear && st.gear) st.gt = 0; st.gear = gear; }
      st.gt += dt;
      const back = gear < 0 || v < REVERSE_V ? 1 : 0;
      st.back += (back - st.back) * k;
      const turn = Math.max(-TURN_MOST, Math.min(TURN_MOST, -steer * SPIN));
      // (the grips: left hand to the one on its left, +x)
      const gl = u.empties.grip_l, gr = u.empties.grip_r, left = gl && gr && gl.position.x > gr.position.x ? gl : gr, right = left === gl ? gr : gl;
      const hand = (o, out) => {
        if (!o) return null;
        const w = u.steer.o;
        if (o.parent === w) return out.copy(o.position).multiply(w.scale).applyAxisAngle(ZA, turn).applyQuaternion(u.steer.q0).add(w.position).applyMatrix4(w.parent.matrixWorld);
        return o.getWorldPosition(out);
      };
      // (left hand: the wheel; elbow down and out)
      if (hand(left, V.a)) arm(1, V.a, V.pole.copy(V.side).multiplyScalar(0.5).addScaledVector(V.up, -1), st.w, 1);
      // (right hand: the wheel, the gear knob for a moment, or over the seat beside reversing)
      if (hand(right, V.b)) {
        const g = st.gt < GEAR_S ? Math.sin(Math.PI * st.gt / GEAR_S) : 0, knob = g > 0 && u.empties.gear_knob?.getWorldPosition(V.c);
        if (knob) { V.c.y += 0.05; V.b.lerp(V.c, g); }
        if (st.back > 0.01 && u.seats[1]) { const sb = u.seats[1]; V.c.set(sb.x * 0.6, sb.y + 0.62, sb.z - 0.18).applyMatrix4(W); V.b.lerp(V.c, st.back); }
        arm(0, V.b, V.pole.copy(V.side).multiplyScalar(-0.5).addScaledVector(V.up, -1), st.w, 1 - st.back);
      }
      const awake = e.sleeping ? 0 : 1;
      ik.look = LOOK_BACK * st.back * st.w * awake;
      ik.pedal = PEDAL * Math.max(0, Math.min(1, th)) * st.w * awake;
      ik.grip = GRIP * st.w * awake * (1 - st.back);   // (the fingers closed round the rim)
      return;
    }
    // (a passenger: the hands on the thighs; by a window down and slow, the elbow on its sill)
    const R = V0.remote.get(id), P = V0.shown.get(id), v = Math.abs(P?.v ?? R?.v ?? 0);
    const sill = (V0.ctlOf(id, 'wn') & (WINDOW_OF_SEAT[seat] || 0)) && v < SLOW ? 1 : 0;
    st.sill += (sill - st.sill) * k;
    const kid = e.kid ? 0.7 : 1;
    for (const i of [0, 1]) {
      const sx = i === 1 ? 1 : -1;   // (left hand at +x of the hips)
      V.a.set(s.x + sx * 0.11 * kid, s.y + 0.1 * kid, s.z + 0.3 * kid);
      // (the outer hand: up on the door's sill)
      if (st.sill > 0.01 && sx === sideOf) { V.c.set(s.x + sideOf * SILL[0], s.y + SILL[1], s.z + SILL[2]); V.a.lerp(V.c, st.sill); }
      V.a.applyMatrix4(W);
      arm(i, V.a, V.pole.copy(V.side).multiplyScalar(sx * 0.6).addScaledVector(V.up, -0.6), st.w * 0.9);
    }
    ik.look = ik.pedal = ik.grip = 0;
  }
}
