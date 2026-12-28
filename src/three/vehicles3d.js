// The vehicles of the world, drawn (ROADMAP Phase 1), and the cameras of whoever sits in one.
//   - Each frame vehicles.js frame() says where each one near is drawn (the one driven here by its physics, between two
//     steps; another's from its 'vh' messages; a parked one on its ground) and puts the seated people in their seats; here
//     their models (vehicle3d.js, loaded the first time one is near) go there, with the wheels turning and steering and, for
//     the one driven here, each wheel at its suspension's height, and their dents (the record's dn; the one driven here, its
//     physics' own) pushed into the body when they change; past vehicle3d.js FAR_LOD from the camera each is its merged far
//     shape, and the little things inside show only near (detailVehicle). Nothing is made while no vehicle is near.
//   - Seated, the camera is the vehicle's: from behind (a chase camera: the arrows still turn it round, and it comes back
//     behind by itself a moment after they are let go while it moves, unless Settings › Display says no: carBack; + and −
//     put it near, mid or far: carZoom), or, with Z, from the seat (each seat's eye: drive.js SPEC.eyes), turned with the
//     vehicle. C held looks back, in both (vehicles.js lookingBack).
//   - Its doors, tailgate and bonnet as cardoors.js shows them (the record's dr, and the swings of whoever gets in or out):
//     each eased open or shut (DOOR_OPEN_S, DOOR_SHUT_S), a slam where one shuts; one open, or dents, keep the near model at
//     any distance. Its mud and dust (the record's mu and mw; the one driven here, its physics' own) as two uniforms each frame.
//     And who sits in it, posed by it (hands on the wheel, the pedal, looking back: three/carpose3d.js)
import * as THREE from 'three';
import { vehicleNear, poseVehicle, dentVehicle, undentVehicle, dentSig, paintVehicle, setVehicleView, detailVehicle, disposeVehicle, setOpen, setVehicleMud } from './vehicle3d.js';
import { mudWet } from '../mud.js';
import { loadModel } from './carry3d.js';
import { nearX } from '../world/planet.js';
import { CAM, LOOK } from '../camera.js';
import { setViewAngle } from '../iso.js';
import { specOf } from '../drive.js';
import { pointOf } from '../vehicles.js';
import { Settings } from '../settings.js';
import { CarLamps } from './carlights3d.js';
import { CarCabin3D } from './carcabin3d.js';
import { CarPose } from './carpose3d.js';
import { PARTS } from '../cardoors.js';
import { PARTS_ON, paintOf } from '../carparts.js';
import { COLOURS } from '../carshapes.js';
import { Audio } from '../audio.js';

const WHEELS = ['fl', 'fr', 'rl', 'rr'];   // (drive.js's order of the wheels)
// The chase camera: how far behind (m, more the faster), the pivot over the vehicle's origin, when it comes back behind after
// the arrows (s) and how fast, its field of view (more the faster)
const CH = { dist: 6.8, distV: 0.1, distMax: 2.5, up: 1.7, back: 1.2, ease: 2.2, fov: 58, fovV: 0.3, fovMax: 8, lookMin: -0.9, lookMax: 0.8 };
// Over a rim right behind the car: rather than the arm coming in over its roof, the camera rises (RISE): while the ground leaves
// the arm under arm m, the pitch goes up, the faster the less is left (up rad/s at most, ease /s), to max rad; and back down,
// down rad/s, while a pitch look rad lower would leave it clear m
const RISE = { arm: 3, clear: 3.5, up: 2.6, down: 0.6, look: 0.1, ease: 9, max: 1.32 }, RISE_RAY = new THREE.Vector3();
const CH_ZOOM = [0.72, 1, 1.45], CH_UP = [0.85, 1, 1.25];   // (near, mid, far: × its distance and its pivot's height; vehicles.js chaseZoom)
const DOOR_OPEN_S = 0.45, DOOR_SHUT_S = 0.28;   // s: a door (the tailgate, the bonnet) opening, shutting
const SLAM_HEAR = 30;                          // m: a door's slam heard within this, fainter with the distance
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const E = new THREE.Euler(), Q = new THREE.Quaternion(), QV = new THREE.Quaternion(), EYE_A = new THREE.Vector3(), EYE_B = new THREE.Vector3();
const SEAT_LOOK = -1.25;   // (seated, how far down the eyes look: to the lap)
const dirOf = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
const bayModel = id => { if (id) return loadModel(id); const g = new THREE.Group(); g.userData.noDent = true; return g; };   // (the big things in a bay, and their group, never dented: ../carbox.js draw)

export class VehiclesView {
  constructor(view) {
    this.view = view;
    this.group = new THREE.Group(); this.group.name = 'vehicles';
    view.scene.add(this.group);
    this.models = new Map();   // vehicle id → its model
    this.handT = 0;
    this.rise = this.riseV = 0;   // (the chase camera raised over a rim: rad, rad/s)
    setVehicleView(view);      // (a kind's new programs compiled while its file loads: vehicle3d.js warmVehicle)
    this.lamps = new CarLamps(view);   // (their lamps, halos, pools and the borrowed light: carlights3d.js)
    this.cabin = new CarCabin3D(view);   // (their windows, wipers and the raindrops seen from the seat: carcabin3d.js)
    this.seated = new CarPose();       // (who sits in them: three/carpose3d.js)
  }
  update(game, scene, dt) {
    const V = game.vehicles, p = game.player, list = V && p && scene === game.world ? V.frame(dt) : [];
    const seen = new Set(), own = V?.drive?.ok ? V.driveId : null;   // (the one this game simulates: at its wheel, or let go of)
    this.lamps.begin(); this.cabin.begin(dt, game.time);
    const rain = !!game.days?.info?.rain && !game.indoors, now = Date.now();   // (its mud wet in the rain: mud.js)
    for (const { id, k, P, dist, dn, pc, cc, mud, mudAt } of list) {
      let m = this.models.get(id);
      if (m && m.userData.id !== k) { this.drop(id, m); m = null; }
      if (!m) {
        m = vehicleNear(k, dist);
        if (!m) continue;
        for (const w of WHEELS) { const o = m.userData.wheels[w]; if (o) o.userData.y0 = o.position.y; }
        this.group.add(m); this.models.set(id, m);
      }
      seen.add(id);
      m.visible = true;
      const sig = dentSig(dn), open = this.doors(m, V, id, dt, dist);
      { const c = this.view.camera.position; detailVehicle(m, id === V.seat?.id ? 0 : Math.hypot(nearX(P.x, p.x) - c.x, P.h - c.y, P.y - c.z), open || !!sig); }
      { const c = (PARTS_ON ? paintOf(pc) : null) || (cc ? COLOURS[cc - 1] : null); if ((m.userData.paint || null) !== c) { m.userData.paint = c; undentVehicle(m); m.userData.dents = ''; paintVehicle(m, c); } }   // (painted at a workshop)
      if (m.userData.dents !== sig) { m.userData.dents = sig; if (sig) dentVehicle(m, dn); else undentVehicle(m); }
      setVehicleMud(m, mud, mud > 0 ? (rain ? 1 : mudWet(mudAt, now)) : 0);   // (its mud and dust: vehicle3d.js)
      m.position.set(nearX(P.x, p.x), P.h, P.y);
      if (P.q) m.quaternion.set(P.q.x, P.q.y, P.q.z, P.q.w); else m.rotation.set(P.pitch || 0, P.yaw, P.roll || 0, 'YXZ');
      poseVehicle(m, P.spin || 0, P.steer || 0);
      // (the one driven here: each wheel where its suspension has it; the others, at rest)
      const W = m.userData.wheels;
      WHEELS.forEach((w, i) => { const o = W[w]; if (o) o.position.y = id === own && P.wl ? P.wl[i][0] : o.userData.y0; });
      this.lamps.car(game, m, id, P, id === V.seat?.id);
      V.box?.draw(m, id, dt, bayModel, setOpen);   // (its glovebox's lid and the big things in its bay: carbox.js)
      this.cabin.car(game, m, id, id === V.seat?.id);
    }
    this.lamps.end(game); this.cabin.end(game);
    if (seen.size) this.seated.frame(game, this.view, this.models, dt);
    if (this.view.world) this.view.world.vehicleLights = this.lamps.beams;   // (the borrowed light: world3d.js lights)
    for (const [id, m] of this.models) if (!seen.has(id)) this.drop(id, m);
    this.group.visible = this.models.size > 0;
  }
  // Its parts eased to what cardoors.js shows: open k (0 shut … 1), eased out opening and in shutting; a slam where one gets
  // shut. true while any is open at all. (By the game's clock, not the drawing's capped dt: at a few frames a second the
  // door still opens wide within the moment cardoors.js keeps it open)
  doors(m, V, id, dt, dist) {
    const u = m.userData, want = V.carDoors?.shown(id) || 0, K = u.dk ||= new Float32Array(PARTS.length), now = V.game.time;
    dt = u.doorT === undefined ? dt : Math.min(0.25, Math.max(0, now - u.doorT)); u.doorT = now;
    let any = false;
    for (let i = 0; i < PARTS.length; i++) {
      const to = want >> i & 1, k0 = K[i];
      if (k0 === to) { if (to) any = true; continue; }
      const k = K[i] = to ? Math.min(1, k0 + dt / DOOR_OPEN_S) : Math.max(0, k0 - dt / DOOR_SHUT_S);
      setOpen(m, PARTS[i], to ? 1 - (1 - k) * (1 - k) : k * k);
      if (k > 0) any = true;
      else if (k0 > 0.15 && dist < SLAM_HEAR) Audio.carDoor?.(1 - dist / SLAM_HEAR, i >= 4);
    }
    return any;
  }
  drop(id, m) { undentVehicle(m); disposeVehicle(m); this.group.remove(m); this.models.delete(id); }
  // The pose of the vehicle this player sits in, drawn this frame, or null
  seatedPose(game) {
    const S = game.vehicles?.seat;
    return S && game.vehicles.shown.get(S.id) || null;
  }

  // How much the chase camera is raised over its own pitch (rise, rad) for the next frame (RISE). Only for the ground, now or
  // where the car will be in a moment (armThen): a wall or a roof behind brings the arm in, as always
  rising(from, yaw, pitch0, pitch, dist, reach, ahead, dt) {
    const v = this.view;
    let want = 0;
    const left = Math.min(reach < RISE.arm ? v.armOver(from, dirOf(yaw, pitch, RISE_RAY), dist, 0.18, 0.6) : dist, ahead < RISE.arm ? v.armThen(from, yaw, pitch, dist) : dist);
    if (left < RISE.arm) want = RISE.up * Math.min(1, 0.35 + (RISE.arm - left) / RISE.arm);
    else if (this.rise > 0) {
      const q = Math.max(pitch0, pitch - RISE.look);
      if (v.armOver(from, dirOf(yaw, q, RISE_RAY), dist, 0.18, 0.6) >= RISE.clear && v.armThen(from, yaw, q, dist) >= RISE.clear) want = -RISE.down;
    }
    this.riseV += (want - this.riseV) * Math.min(1, dt * RISE.ease);
    this.rise = Math.max(0, Math.min(RISE.max - pitch0, this.rise + this.riseV * dt));
    if (!this.rise && this.riseV < 0) this.riseV = 0;
  }

  // Where the eyes of whoever is seated are, over (dy) and ahead (dz) of the seat's own (e), in the vehicle's frame: at the height of
  // this body's head, in front of its face, and going forward and a little down as it looks down (bend, rad), as a head does on
  // its neck: so the view falls on the chest, the lap and the hands on the wheel from outside the body, never from inside its neck.
  // The head is taken from the hips, both as drawn in the last frame: how fast the vehicle goes does not matter
  eyesOf(S, seat, e, bend, dt) {
    const B = this.view.actors.player?.person?.r?.bones, D = (this.eyeD ||= { y: 0, z: 0, on: null });
    let y = 0, z = 0;
    if (B?.head && B.body && S.seats?.[seat]) {
      B.body.getWorldPosition(EYE_A); B.head.getWorldPosition(EYE_B).sub(EYE_A).applyQuaternion(QV.copy(this.eyeQ || QV.identity()).invert());
      y = Math.max(-0.14, Math.min(0.10, S.seats[seat][1] + EYE_B.y + 0.055 - e[1])); z = Math.max(-0.05, Math.min(0.14, S.seats[seat][2] + EYE_B.z + 0.115 - e[2]));
    }
    const k = D.on === this.seatOf ? 1 - Math.exp(-dt * 4) : 1;
    D.on = this.seatOf; D.y += (y - D.y) * k; D.z += (z - D.z) * k;
    return [D.y - 0.05 * (1 - Math.cos(bend)), D.z + 0.17 * Math.sin(bend)];
  }

  // ---------- the cameras (engine.js updateCamera, seated) ----------
  camera(game, scene, c, dt, ease, P) {
    const v = this.view, cam = v.camera, p = game.player, k = game.vehicles.find(game.vehicles.seat.id)?.rec.k;
    // (the mouse and the arrows turn it round the vehicle; let go, it comes back behind while it moves: the offset, eased to 0)
    // (just in: it turns round to behind by itself, unless the arrows take it first)
    const S = game.vehicles.seat;
    if (this.seatOf !== S) { this.seatOf = S; this.recenter = true; this.rise = this.riseV = 0; }
    this.handT = CAM.turn || CAM.tilt || performance.now() - CAM.movedAt < 150 ? 0 : this.handT + dt;   // (the mouse too)
    if (!this.handT) this.recenter = false;
    let off = wrapA(CAM.yaw - (P.yaw + Math.PI));
    if (this.recenter) { off *= Math.exp(-dt * 5); if (Math.abs(off) < 0.01) this.recenter = false; }
    else if (!CAM.first && this.handT > CH.back && Math.abs(P.v || 0) > 2 && Settings.v.carBack !== false) off *= Math.exp(-dt * CH.ease);
    CAM.yaw = P.yaw + Math.PI + off;
    const back = game.vehicles.lookingBack ? Math.PI : 0, yaw = CAM.yaw + back;   // (C held: looking back; CAM.yaw, the way it comes back to, untouched)
    c.low = 1; c.shOn = false;
    const x = nearX(P.x, p.x);
    if (CAM.first) {
      this.rise = this.riseV = 0;
      CAM.look = Math.max(SEAT_LOOK, Math.min(LOOK.max, CAM.look + c.pvel * dt * 1.6));
      // (looking back, the head leans to the middle, between the two front seats: from the seat itself its own back fills the view)
      const S = specOf(k), e = S.eyes?.[game.vehicles.seat.seat] || S.eye, [dy, dz] = this.eyesOf(S, game.vehicles.seat.seat, e, back ? 0 : Math.max(0, -CAM.look), dt), [ex, ey, eh] = pointOf(P, e[0] * (back ? 0.1 : 1), e[1] + dy, e[2] + (back ? 0.12 : dz));
      cam.position.set(nearX(ex, p.x), eh, ey);
      QV.set(P.q?.x ?? 0, P.q?.y ?? 0, P.q?.z ?? 0, P.q?.w ?? 1);
      if (!P.q) QV.setFromEuler(E.set(P.pitch || 0, P.yaw, P.roll || 0, 'YXZ'));
      (this.eyeQ ||= new THREE.Quaternion()).copy(QV);   // (how the vehicle was turned in the frame about to be drawn: eyesOf)
      cam.quaternion.copy(QV).multiply(Q.setFromEuler(E.set(CAM.look, Math.PI + off + back, 0, 'YXZ')));
      c.target.set(x, P.h + 0.9, P.y);
      if (cam.fov !== 70 || cam.near !== 0.05) { cam.fov = 70; cam.near = 0.05; cam.updateProjectionMatrix(); }
      setViewAngle(yaw - Math.PI / 4);
      return;
    }
    CAM.look = Math.max(CH.lookMin, Math.min(CH.lookMax, CAM.look + c.pvel * dt * 1.6));
    if (CAM.look === CH.lookMin || CAM.look === CH.lookMax) c.pvel = 0;
    const z = game.vehicles.chaseZoom(), av = Math.abs(P.v || 0), dist = CH.dist * CH_ZOOM[z] + Math.min(CH.distMax, av * CH.distV);
    c.target.set(x, P.h + CH.up * CH_UP[z], P.y);
    const pitch0 = Math.max(-0.3, Math.min(1.1, 0.2 - CAM.look * 0.85)), pitch = Math.min(RISE.max, pitch0 + this.rise), ray = dirOf(yaw, pitch, v.ray);
    // (off the walls of the dells and mesas as on foot, and coming in a little before they get there: engine.js armReach, armAhead)
    v.camScene = scene;
    const reach = v.armReach(c.target, ray, Math.min(dist, v.shoulderReach(scene, c.target, ray, dist, false, false)), 0.18, 0.6);
    const ahead = v.armAhead(c.target, yaw, pitch, dist, dt);
    // (what is coming is kept off by rising, so it brings the arm in only to RISE.arm)
    c.vD = v.armEase(c.vD ?? reach, reach, Math.max(ahead, RISE.arm), ease);
    this.rising(c.target, yaw, pitch0, pitch, dist, reach, ahead, dt);
    const cp = cam.position.copy(c.target).addScaledVector(ray, c.vD);
    cp.y = Math.max(cp.y, v.camFloor(cp.x, cp.z, c.vD) + 0.3);
    cam.lookAt(c.target);
    const fov = CH.fov + Math.min(CH.fovMax, av * CH.fovV);
    if (Math.abs(cam.fov - fov) > 0.01 || cam.near !== 0.1) { cam.fov = fov; cam.near = 0.1; cam.updateProjectionMatrix(); }
    setViewAngle(yaw - Math.PI / 4);
  }
}
