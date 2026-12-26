// Everything that moves: the player, Nilo, the neighbours and the merchants (people with their "look"), the
// ranch animals (hens, cows and sheep), the cave monsters (slimes, bats and
// skeletons), the horse and the boat. Each game entity has its model, which is made when it is first
// seen and removed when it is gone. They face where they go, walk and breathe; the player holds
// the chosen tool in the hand and swings it when hitting. The other players (live) are like them,
// with their name above.
import { foodModel } from './food3d.js';
import * as THREE from 'three';
import { reflective } from './reflect3d.js';
import { poseDur, LYING, lowLie, LIE_LEN, KID_REF } from '../posemotion.js';
import { Ragdoll } from './ragdoll.js';
import { armIK, bendTrunk, legIK, ankleIn, pelvisPoint } from './ik.js';
import { twoHanded, toolHands } from './toolpose3d.js';
import { RISE_S } from '../down.js';
import { mesh, mergeInto, G, M } from './shapes.js';
import { mat } from './geo.js';
import { ANIMALS } from '../art/farm.js';
import { MONSTERS } from '../combat.js';
import { CAM, screenToWorld, screenDirOf } from '../camera.js';
import { ITEMS, TIERS } from '../items.js';
import { WATER_Y } from './terrain.js';
import { pondLevel } from '../dells.js';
import { mudWet } from '../mud.js';
import { animalModel, animalKey, lookOf, animateAnimal, horseModel, animateHorse, SEAT, setHorseDirt, setHorseCare, disposeAnimal, prewarmHorse, HORSE_ACTS } from './animals.js';
import { nearX } from '../world/planet.js';
import { scaleOf } from '../herds.js';
import { raceKey } from '../horsebreeds.js';
import { RealPerson, realBaby, mhBaby, babyMh, prebuildReal, prebuildBody, prebuildStandIn, wearsMh, realReady, realStats } from './realperson.js';
import { LEVEL_M, NEAR_MAX, buildNext, requestShape, setUploader } from './mh/ingame.js';
import { heroOn, qualityOf, levelScale, isNear, isMiddle, isClose, faces, rankPeople, backPeople, FIRST_K } from './mh/tiers.js';
import { mhOfLook } from './mh/folk.js';
import { Settings, GFX } from '../settings.js';
import { armband } from './law3d.js';
import { IDLE, PLAIN, idleBones, idleFace } from './idle.js';
import { apagada } from '../opciones.js';
import { smoothstep } from '../util.js';
import { STRIKES } from '../strikes.js';
import { vaultU, vaultW, vaultZ, vaultHandW, VAULT } from '../speedvault.js';
import { vaultBones, plantedArm } from './vault3d.js';
import { climbBones, climbHands, climbDip } from './climb3d.js';
import { standAt } from '../climb.js';
import { Audio } from '../audio.js';
import { wearStage } from '../worntool.js';
import { boatRig, sailTrim } from './boats3d.js';
import { HORSE_Q } from './horse3d.js';
import { reportFault } from '../faults.js';
import { kindOf, placeKit, shownOf, splitKit, poseClass } from '../kit.js';
import { bakeStowed, buildKit, brushModel, sawModel, trowelModel, paperMapModel, phoneModel, compassModel, turnNeedle, lightModel, handLightModel, roundDrop } from './kit3d.js';
import { carriedModel, placeCarried, holdPose, pushedModel, placePushed, pushPose, pushedReach, loadModel, placeLoad } from './carry3d.js';
import { barrowName, barrowSize, TUB, bathFoam, cartSize, cartName } from './models.js';
import { cartDriven, rollCart, setCollar } from './cart3d.js';
import { rowBoatGeo } from './places3d.js';
import { unpackBd } from '../body.js';
import { GESTURE_DUR, HIT_K, gestureOf, gestureDur } from '../gestures.js';
import { BULKY, holdOf } from '../carry-items.js';
import { handLight, handLit, HAND_LIGHT } from '../handlamp.js';
import { inBounds, distToPath } from '../world/village.js';
import { waterY } from '../world/rivers.js';
const HAND_AT = new THREE.Vector3();   // (where the hand's light is: handLight)
// (saddlebags.js fillOf, read lazily as needs.js reads the gestures: a static import would pull the game's modules,
// barrow.js and entities.js, into the drawing's)
let fillOfKg = null;
import('../saddlebags.js').then(m => { fillOfKg = m.fillOf || null; }, () => {});

// Crouched: how far the thighs come forward and the knees bend (rad), how much the body drops (m: how much the
// feet rise when the legs bend, so they stay on the ground) and leans forward (rad; the head makes up for it
// to keep looking ahead)
const HERD_SHADOW = 26;   // m: a wild animal of a herd further than this casts only its trunk's shadow
const CROUCH = { hip: 1.5, knee: 2.5, drop: 0.11, lean: 0.4 };
// (seats, beds and the boat were calibrated with the old figures: the realistic person is fitted to those measurements.
// The hip of that seated figure, its length lying down and the scale of its children; do not change them without moving
// furniture)
const VAULT_WRIST = 0.07;   // (m: the wrist over the top rail, the palm on it: a vault's hand, vaultPose)
const CROUP_UP = 0.085;   // (how much fuller the croup of the horse of one skin is, under what it carries: horse3d.js)
const SIT_IN = 0.24;   // (how far under the saddle's seat the rider's feet are, with the hips at SEAT_HIP)
const SEAT_HIP = 0.36;
const HELM_AFT = 0.35;   // m: how far aft of the boat's middle the helm of a dinghy or a motorboat sits (boats3d.js)   // (LIE_LEN, KID_REF: posemotion.js)
// Sitting on a bed's side on the way in or out of it (trFrame bedWay): the hip this far from the middle of the bed, and this
// high over the floor (a chair's seat), m; and sitting on the floor, the hip this much higher than SEAT_HIP puts it (it went
// 7 cm into the ground)
const BED_EDGE = 0.38, BED_SEAT = 0.5, BED_FEET = 0.34, FLOOR_SIT_UP = 0.065;   // (BED_FEET: the feet that far out of the hip there)
// (out of a bed by its edge only with the standing spot this far to a side of the lying hip, m: else no side is known, bedWay)
const BED_ALONG = 0.2;
// Getting up off the floor (trFrame tr.rise): the hip's height over it in the squat, m. The feet planted for it and for a
// bed's edge (plantFeet): each this far out from the middle, this far ahead and its ankle this high; over a mattress's edge
// lifted this much
const RISE_SQUAT = 0.4, PLANT = { side: 0.1, fwd: 0.03, ankle: 0.08, arc: 0.12 };
// (the way into a pose: its scratch, and the bones it blends)
const TR = { s2: new THREE.Vector3(), t: new THREE.Vector3(), live: new THREE.Matrix4(), f: new THREE.Matrix4(), m: new THREE.Matrix4(), inv: new THREE.Matrix4(), p0: new THREE.Vector3(), p1: new THREE.Vector3(), v: new THREE.Vector3(), s: new THREE.Vector3(), q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), r0: new THREE.Quaternion(), r1: new THREE.Quaternion(), e: new THREE.Euler(), a: { th: 0, ps: 0 }, b: { th: 0, ps: 0 } };
const ease = k => k * k * (3 - 2 * k);
const up = (k, a, b) => ease(Math.max(0, Math.min(1, (k - a) / (b - a))));   // (eased from 0 at a to 1 at b)
// (besides the limbs, the trunk's and the extremities' bones: every one a pose writes, so none jumps at the way's start)
const TR_MORE = ['body', 'spine', 'neck', 'clavR', 'clavL', 'handR', 'handL', 'footR', 'footL'];
function* trBonesOf(P) {
  for (const list of [P.legs, P.shins, P.arms, P.fore]) if (list) for (const o of list) if (o) yield o;
  if (P.torso) yield P.torso; if (P.head) yield P.head;
  const B = P.r?.bones; if (B) for (const n of TR_MORE) if (B[n] && B[n] !== P.torso && B[n] !== P.head) yield B[n];
}
// A body's frame as a heading and a pitch (plan T2.1): th 0 standing, -π/2 face up, +π/2 face down; ps where it faces, as
// a yaw (Ry(ps)·Rx(th), Euler 'YXZ'). On its side, where both go to nothing, face up with the head where its top points
const UPV = new THREE.Vector3(), FWD = new THREE.Vector3();
function yawPitch(q, out) {
  UPV.set(0, 1, 0).applyQuaternion(q); FWD.set(0, 0, 1).applyQuaternion(q);
  if (Math.hypot(FWD.y, UPV.y) < 0.35) { out.th = -Math.PI / 2; out.ps = Math.atan2(-UPV.x, -UPV.z); return out; }
  const th = Math.atan2(-FWD.y, UPV.y), c = Math.cos(th), s = Math.sin(th);
  out.th = th; out.ps = Math.atan2(FWD.x * c + UPV.x * s, FWD.z * c + UPV.z * s);
  return out;
}
const wrapPi = a => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));
// In the tub (pose kind 'bath', body.js bathe; another player's: 'sit' with st.ba): the hip this high over the tub's
// ground plus the pose's h, on the tub's floor (models.js TUB) with the legs straight forward
const BATH_HIP = 0.26;
// Shivering (body.js cold ≥ 0.6: surface().shiver, or another player's bd bit) while standing still: how fast it comes in
// and goes (1/s) and the tremble (Hz)
export const SHIVER = { in: 3, out: 2, hz: 8, ax: -0.3, az: 0.5, ay: 0, fx: -1.9 };   // (and the hug: shoulder forward, shoulder in, elbow; see shiverBones)
// Hands tied behind the back (bounty.js, e.tied: the outlaw on your rope): the upper arms back and in, the forearms near straight,
// the wrists together behind the hips; eased in and out at 4/s (tiedArms)
const TIED = { ax: 0.5, az: 0.24, fx: -0.15, k: 4 };
const LOOK_R = 2.6;      // how close someone beside you must be to be looked at
// Breaststroke: keys of a stroke (moment from 0 to 1, value; see keys). It pulls with the arms spread and the head
// up to breathe (0-0.44; the elbows drop and the hands sweep underneath, never past the horizontal, or they come out
// of the water and it looks like waving), the hands meet under the chin and go forward while the legs draw up
// (0.44-0.56), a frog kick, opening and closing (0.52-0.74), and it glides stretched out. pitch: how far the body lies
// forward from the hip (π/2, fully); rise: how much the hip rises to breathe (m); arm and fore, the shoulder and
// the elbow (x: forward, negative; z: outward); leg, shin and foot, the hip, the knee and the ankle (z: open)
const BRAZA = {
  pitch: [[0, 1.42], [0.25, 1.3], [0.4, 1.17], [0.55, 1.3], [0.72, 1.46], [1, 1.42]],
  rise: [[0, 0], [0.3, 0.03], [0.42, 0.06], [0.6, -0.01], [0.8, 0], [1, 0]],
  spine: [[0, 0], [0.4, -0.14], [0.6, 0], [1, 0]],
  neck: [[0, -0.42], [0.35, -0.6], [0.45, -0.64], [0.62, -0.38], [1, -0.42]],
  head: [[0, -0.32], [0.35, -0.5], [0.62, -0.28], [1, -0.32]],
  armX: [[0, -3.0], [0.18, -2.78], [0.34, -2.1], [0.44, -1.55], [0.56, -3.0], [1, -3.0]],
  armZ: [[0, 0.18], [0.18, 0.78], [0.34, 0.95], [0.44, 0.3], [0.56, 0.18], [1, 0.18]],
  foreX: [[0, -0.05], [0.18, -0.2], [0.34, -0.5], [0.44, -1.15], [0.56, -0.1], [1, -0.05]],
  legX: [[0, 0.1], [0.38, 0.1], [0.52, -0.95], [0.6, -0.5], [0.72, 0.12], [1, 0.1]],
  legZ: [[0, 0.03], [0.4, 0.06], [0.52, 0.3], [0.6, 0.55], [0.72, 0.04], [1, 0.03]],
  shinX: [[0, 0.05], [0.38, 0.1], [0.52, 2.0], [0.6, 1.1], [0.72, 0.04], [1, 0.05]],
  footX: [[0, 0.9], [0.4, 0.6], [0.52, -0.25], [0.62, -0.2], [0.74, 0.9], [1, 0.9]],
};
// Swimming, the hip under water (m): gliding, nearly at the surface; still, floating upright (with the shoulders
// in and the head out); and what is left, at least, above the bottom (lying or standing)
const SWIM_HIP = { stroke: 0.14, tread: 0.46 }, SWIM_BED = { stroke: 0.38, tread: 0.75 };
// Diving (entities.js dive, st.dv for the others): from DIVE_POSE[0] m of dive the body goes horizontal (all of it at
// DIVE_POSE[1]), arms stretched forward and the legs kicking; stroking forwards it is the breaststroke, under water too.
// Going down tilts the body and the head down; coming up, the body up. Past QUIET m under (sink + dive) no splashes, no
// rings on the water and no stroke sound
const DIVE_POSE = [0.3, 1.2], QUIET = 0.35;
const DIVE = { pitch: 1.35, down: 0.3, up: 0.6, head: 0.44, neck: -0.55, headX: -0.3, armX: -2.9, armZ: 0.25, foreX: -0.15, legX: -0.1, kick: 0.35, shinX: 0.35, footX: 0.9 };
const BUILD_MS = 6;      // how long may go into making new models in one frame
const WAIT_NEAR = 30;    // m: people still to be made closer than this are waited for in the dark on entering or in a jump
// People, by how big they are on screen (px tall, in CSS pixels: the automatic resolution does not affect it). With the
// usual camera (fov 30, 22 m) a person is about 2,260/d px: full up to about 25 m, at 30 Hz up to about 56 m and at
// 15 Hz beyond; far (LOD1, no fingers or eyes) from about 38 m, and back to near below about 31 m. The
// figures for going up are 10 % more than those for going down, so it does not switch all the time at the edge
const TIER_PX = [[90, 81], [40, 36]];      // [to go up, to stay]: full; at 30 Hz; otherwise, at 15 Hz
// The rider (Plan F §5.3). At the gallop: the trunk forward (rad; the head up by most of it, to look ahead) and a small
// rise out of the saddle (m) with the stride, late on the horse's own bob (bouncePh, rad). While the horse rears: the
// rider turns back with it, but only rearTilt of its pitch, and leans in at the waist (rearLean), both hands on its neck
// (the grip: the arm forward and in, the elbow bent)
// Turning at speed the horse and its rider lean into the turn (bank: by how hard they turn, at most so many rad). On the
// sliding stop the rider sits back (back), and is thrown forward onto the neck when it stumbles (fall)
const RIDE = { astride: 1.15, bank: 0.012, bankMax: 0.2, back: 0.42, fall: 0.6, lean: 0.25, bounce: 0.025, bouncePh: 2.2, rearTilt: 0.55, rearLean: 0.5, gripArm: -0.75, gripIn: -0.12, gripFore: -0.85 };
// The seat on a horse (seatBones): the ankle over the iron's tread (up, and back of it: the ball of the foot on the tread), the
// heel down (rad, legIK's pitch), the knee turned out round the barrel (rad, more on a broader back: wide per unit of breadth
// over the plain horse's) and the toes back in by toeIn (rad); the hands over the withers in the horse's frame (x apart from the middle, oneX with one hand; y
// over its back; z ahead of the seat), the elbows towards back, down and out. SEAT_LEGS: the fixed seat under it (rad)
const SEAT_IK = { ankleUp: 0.075, ankleBack: 0.1, heel: 0.3, knee: 0.42, wide: 1.4, toeIn: 0.25, handX: 0.085, oneX: 0.03, handY: 1.34, handZ: 0.3, elbowOut: 0.7, elbowBack: 0.6,
  v: new THREE.Vector3(), a: new THREE.Vector3(), ax: new THREE.Vector3(), pole: new THREE.Vector3(), q: new THREE.Quaternion() };
const SEAT_LEGS = { x: -0.8, out: 0.42, knee: 1.15 };
// (leading one: the arm with the rope, and how much of the walk's swing it keeps, a quarter)
const LEAD_ARM = { x: 0.3, out: 0.2, fore: -0.5 };
// Holding the reins in the saddle: the arms down by the ribs, the forearms forward, the hands over the withers (seatBones puts them on the reins)
const REIN_ARM = { x: -0.3, in: 0.06, fore: -1.15 };
// Horses heard (m): the hooves, the snort and the neigh of another player's horse, or of your own nobody rides, fade out
// to nothing at this distance; yours under you, always at full
const HEAR_M = 20;
// A start another game names otherwise: a spook is a rear here
const ACT_ALIAS = { spook: 'rear', scared: 'rear' };
const DUST_SPEED = 4.5, DUST_GAP = 0.11, DUST_R = 40;   // (m/s from which hooves kick up dust: the gallop; s between two strikes that do; m)
// When an act with no start time was first seen (a game that sends none): kept by the act, never on it
const ACT_T = new WeakMap();
const SHAKE_SNORT = 0.45;   // (s into a shake: it blows out through its nose)
// Hard ground under hooves (louder, a clop with a ring): a cave, inside, anything built, the village's path and plaza
function hardGround(scene, e) {
  if (!scene || scene.kind !== 'world' || e.inside) return true;
  if (scene.levelAt && scene.levelAt(e.x, e.y) !== null) return true;
  return (inBounds(e.x, e.y) && distToPath(e.x, e.y) < 1.1) || !!scene.gen?.roads?.onRoad(Math.floor(e.x), Math.floor(e.y));
}
// What a brushing hand holds (no item: hold() shows brushModel while the 'brush' gesture lasts)
const BRUSH = '\u0001brush';
// (on a building site, what the hand shows by the gesture: a saw, a trowel, or nothing, the hands tying straw or setting a
// pane or a tile; plans.js siteGesture. Not items: the hammer is what is held)
const SAW = '\u0001saw', TROWEL = '\u0001trowel', BARE = '\u0001bare';
const SITE_HAND = { saw: SAW, trowel: TROWEL, tie: BARE, fit: BARE };
const NO_TOOL = { held: null, swing: 0 };   // (a trade's tool put down: trades3d.js)
const SITE_MODEL = { [SAW]: sawModel, [TROWEL]: trowelModel, [BARE]: () => null };
// (a paper map, papermap.js: folded in the hand, or unfolded and held up in both while it is read, g.readMap)
const PAPER_MAP = 'paper_map', PAPER_OPEN = '\u0001paper_open';
// (the mobile phone, phone.js: a dark slab in the hand, its screen lit and held up before the face while it is open, g.phoneOn;
// with ?telefono=0 nothing, as before)
const PHONE = 'phone', PHONE_OPEN = '\u0001phone_open', PHONE_ON = !apagada('telefono');
// (the pocket compass, gather.js bearing: held level before the body, its needle to the north; ?mapapapel=0: nothing, as before)
const COMPASS = 'compass_north', COMPASS_ON = !apagada('mapapapel');
const BONE_DT = [0, 1 / 30, 1 / 15, Infinity];   // how often the bones are posed at each level (3: out of view)
const LOD_PX = [60, 72];                   // far below 60 px; near again above 72
const LOD_GAP = 0.6;                       // seconds, at least, between two changes of detail of the same person
// ?personas=0 (or =todas): all at full (no sleeping ones, no LOD1, animated every frame), to compare (opciones.js)
const ALL = apagada('personas');
// A material's copy, with its shader patch (clone() does not copy it: the realistic people carry one for the skin and hair)
// and its defines (three leaves a standard material's copy with none of its own: the player's clothes, hair and eyes were
// drawn the old way, without CLOTH2, HAIR2 nor EYE_GAME)
function cloneMat(base) {
  const c = base.clone();
  if (base.defines) c.defines = { ...base.defines };
  if (base.onBeforeCompile) { c.onBeforeCompile = base.onBeforeCompile; c.customProgramCacheKey = base.customProgramCacheKey; }
  return c;
}
const FR = new THREE.Frustum(), PV = new THREE.Matrix4(), SPH = new THREE.Sphere(), V3 = new THREE.Vector3(), V2 = new THREE.Vector2(), CAMDIR = new THREE.Vector3(), Q4 = new THREE.Quaternion();

// A mesh of the player: with its own material (to draw their silhouette) and on layer 2. In the drawing's first
// pass it writes neither colour nor depth (it only leaves its shadow): that time it is skipped, still casting shadow
// (the shadow map is painted apart), and one call per piece is saved every frame
function ownMesh(o, m, body = false) {
  if (o.userData.standIn) return;   // (a near body's stand-in for the shadow pass, never drawn: mh/tiers.js)
  // (a MakeHuman garment has two materials, upper and lower part: each its copy)
  const one = base => {
    const c = cloneMat(base);
    m.mats.push(c);
    if (body) m.body.push(c);
    return c;
  };
  o.material = Array.isArray(o.material) ? o.material.map(one) : one(o.material);
  o.layers.set(2);
  let count = null, swap = null;
  o.onBeforeRender = (r, s, c, geo, mat) => {
    if ((!mat.colorWrite && !mat.depthWrite) || (c === FP.cam && (fpOff(o) || (o.isSkinnedMesh && fpHead(o))))) { count = geo.drawRange.count; geo.drawRange.count = -1; }
    else if (c === FP.cam && o.isSkinnedMesh) swap = fpBones(o.skeleton);
  };
  o.onAfterRender = (r, s, c, geo) => {
    if (count !== null) { geo.drawRange.count = count; count = null; }
    if (swap) { o.skeleton.boneTexture = swap.keep; swap = null; }
  };
}

// From your own eyes (31a): the body is drawn from the neck down, as you would see it looking down (chest, legs and feet).
// In the canvas's passes with the game's camera (engine.js draw, fpBody), the neck, the head and all that hangs from them
// (the eyes, the hair, a hat, the beard) are squashed to the neck's foot: in a copy of the skeleton's bone texture, those
// bones' matrices put every point at that joint, so the collar closes there with no hole and nothing cuts into the view,
// not even with the eyes a frame behind the body at a sprint (the camera follows the head of the frame before); a part wholly on
// those bones (the eyes, the brows, the hair) is not drawn at all (fpHead). What
// the right hand holds and what the arms carry or push, which the engine draws in front of the eyes (its viewmodel), is left
// out. The sun's shadow and the water's mirror use other cameras: they see the whole body. Nothing is made a frame: one copy
// of a few hundred numbers per skeleton (its texture made once per body)
const FP = { cam: null, top: null, off: [], frame: 0, recs: [] };
function fpOff(o) {
  const off = FP.off;
  for (let p = o; p; p = p.parent) if (p === FP.top || (off.length && off.includes(p))) return true;
  return false;
}
// (a part wholly on the neck's and the head's bones, the eyes, the brows, the hair: squashed to a point, so not drawn at all;
// looked for once per part and neck)
function fpHead(o) {
  const u = o.userData, top = FP.top;
  if (u.fpTop !== top.id) {
    u.fpTop = top.id; u.fpHead = false;
    const sk = o.skeleton, si = o.geometry.attributes.skinIndex, sw = o.geometry.attributes.skinWeight;
    if (sk && si && sw) {
      const on = sk.bones.map(b => { for (let p = b; p; p = p.parent) if (p === top) return true; return false; });
      let all = true;
      for (let i = 0; i < si.count && all; i++) { let w = 0; for (let k = 0; k < 4; k++) if (on[si.getComponent(i, k)]) w += sw.getComponent(i, k); all = w > 0.999; }
      u.fpHead = all;
    }
  }
  return u.fpHead;
}
// (a skeleton's texture with the neck's and the head's bones squashed, this frame; null if it has none or no texture yet)
function fpBones(sk) {
  const tex = sk?.boneTexture;
  if (!tex || !FP.top) return null;
  let f = null;
  for (const x of FP.recs) if (x.sk === sk) { f = x; break; }   // (a plain loop: nothing made a frame)
  if (!f) {
    const idx = [];
    sk.bones.forEach((b, i) => { for (let p = b; p; p = p.parent) if (p === FP.top) { idx.push(i); break; } });
    const arr = idx.length ? new Float32Array(tex.image.data.length) : null;
    f = { sk, idx, arr, tex: arr ? new THREE.DataTexture(arr, tex.image.width, tex.image.height, THREE.RGBAFormat, THREE.FloatType) : null, keep: null, at: -1 };
    if (FP.recs.push(f) > 4) FP.recs.shift().tex?.dispose();   // (a body made again keeps its bones: its old skeleton's copy goes)
  }
  if (!f.tex || tex === f.tex) return null;
  if (f.at !== FP.frame) {
    f.at = FP.frame;
    const a = f.arr, e = FP.top.matrixWorld.elements;
    a.set(tex.image.data);
    for (const i of f.idx) { const o = i * 16; a.fill(0, o, o + 12); a[o + 12] = e[12]; a[o + 13] = e[13]; a[o + 14] = e[14]; a[o + 15] = 1; }
    f.tex.needsUpdate = true;
  }
  f.keep = tex; sk.boneTexture = f.tex;
  return f;
}

export class Actors {
  constructor(view) {
    this.view = view;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    this.models = new Map();      // entity → { obj, kind, prev, … }
    this.lights = [];
    this.player = null;
    this.time = 0; this.stats = null;
    this.mhAway = []; this.mhBack = new Set();   // (those out of view, and who of them would be near: mhGrade)
    this.mhSeen = []; this.mhNear = new Set(); this.mhWait = [];   // (the MakeHuman bodies seen last frame, the nearest, and those to make: mhRank)
    this.warm = []; this.warmKey = null;   // the people to make ahead of time (see prewarm)
    this.built = new WeakSet();   // (the looks made that way: later)
    this.rushing = 0;
  }
  // The player's materials (for their silhouette); body: only those of their body and what they hold
  // A spectator player is seen as a ghost (only the other spectators see them, and they themselves)
  ghost(m, on) {
    if (!!m.ghosted === on) return;
    m.ghosted = on;
    if (m.mats) { for (const mat of m.mats) Object.assign(mat, { transparent: on, opacity: on ? 0.35 : 1, needsUpdate: true }); return; }   // (yours are already only yours)
    m.root.traverse(o => {
      if (!o.isMesh) return;
      if (on && !o.userData.solid) {
        const base = o.material, see = b => Object.assign(cloneMat(b), { transparent: true, opacity: 0.35, depthWrite: false });
        o.userData.solid = base; o.material = Array.isArray(base) ? base.map(see) : see(base);
      }
      else if (!on && o.userData.solid) { for (const x of [].concat(o.material)) x.dispose(); o.material = o.userData.solid; delete o.userData.solid; }
    });
  }
  own(o, m) { ownMesh(o, m); }   // (something drawn with the player that is not theirs to make: reins3d.js)
  // The canvas's passes from your own eyes (engine.js draw): cam, the game's camera, or null when they are over or in third
  // person; held, the engine shows what the hands hold in front of the eyes (its viewmodel). See FP above
  fpBody(cam, held = false) {
    const m = this.player, P = m?.person, top = P?.r?.bones?.neck || P?.head || null;   // (a body with no neck bone: from the head)
    if (FP.top !== top) { for (const f of FP.recs) f.tex?.dispose(); FP.recs.length = 0; FP.top = top; }
    FP.cam = cam && top ? cam : null; FP.frame++;
    FP.off.length = 0;
    if (FP.cam && held) { if (m.hand) FP.off.push(m.hand); if (m.carriedObj && (m.carriedWhere === 'arms' || m.carriedWhere === 'push')) FP.off.push(m.carriedObj); }
  }
  // From your own eyes with a long gun shown in front of them (engine.js gunView draws its own, aimed on the sights): the body
  // does not hold the gun that is not drawn in its hands (no two-hand hold, gunPlan; no arm up to the shoulder, hold), or its
  // hands would show gripping nothing under and beside the gun in view
  fpGun(m) { return m === this.player && !!this.view.first && !!this.view.viewmodel?.visible; }
  playerMaterials(body = false) { return (body ? this.player?.body : this.player?.mats) || []; }

  update(game, scene, dt, t) {
    const seen = new Set(), p = game.player && game.scene ? game.player : null;
    this.time += dt;
    // (the time the bodies really moved in this frame: dt is the draw's, capped at 0.05 s, but the game steps by real time,
    // up to 0.25 s a frame; at 12 fps a sprint moves 0.48 m in a frame of "0.05 s". For the legs' distance, pose)
    { const now = performance.now(); this.liveDt = Math.max(dt, this.nowWas ? Math.min(0.25, (now - this.nowWas) / 1000) * (game.simScale ?? 1) : dt); this.nowWas = now; }
    this.prepView(scene);
    this.mhRank();
    this.prewarm(game);
    HORSE_Q.rich = GFX.mirror ? 1 : 0; HORSE_Q.near = GFX.mirror ? 22 : GFX.shadowK < 1 ? 9 : 15;   // (how fine a horse is drawn, and how far: horse3d.js)
    if (!this.horseWarm && this.view.drawn) { this.horseWarm = true; prewarmHorse(this.view.renderer, this.view.camera, this.view.scene); }   // (the horse's mud program: animals.js)
    const list = [...(scene.entities || [])];
    if (game.player && game.scene === scene) for (const s of game.systems) { let more; try { more = s.entities?.(scene); } catch (e) { reportFault(e, `${s.constructor.name}.entities`); } if (more) list.push(...more); }   // (isolated: see game.js, hook)
    if (p) list.unshift(p);
    this.around = list; this.me = p; this.game = game;   // (to look at whoever is beside you)
    const wait = [];   // people and babies still to make, if they do not fit in this frame (see BUILD_MS)
    for (const e of list) {
      if (!e || seen.has(e)) continue;
      seen.add(e);
      let m = this.models.get(e);
      // (the player and the other players, with the clothes they wear: if they put something on or take it off, their person
      // is rebuilt; if only the backpack changes, no: it is put on or taken off the one there is, see pose)
      // (and a neighbour or a child dressed up for a feast: e.feast, costumes.js)
      const look = e === p ? game.appearance() : e.look;
      if (m && (e === p || e.remote || e.feast !== undefined) && m.look !== look) { if (m.kind === 'person' && look && m.look && bodyKey(m.look) === bodyKey(look)) { m.look = look; m.nextLook = null; } else if (this.mhKeep(m, e, look, e === p)) { /* (its new MakeHuman shape is being made: the one there is stays) */ } else if (this.later(m, e, look)) { /* (the one there is stays meanwhile) */ } else { this.drop(e, m); m = null; } }
      else if (m?.nextLook) m.nextLook = null;
      if (m?.kind === 'animal' && !this.sameAnimal(m, e)) { this.drop(e, m); m = null; }
      if (!m) {
        // (making a person costs a lot, 100-250 ms: the neighbours go later, by nearness. The player and the other
        // players, at once, so they do not vanish on changing clothes; animals and monsters are cheap)
        if ((e.baby || look) && e !== p && !e.remote) { wait.push(e); continue; }
        m = this.add(e, e === p, look);
        if (!m) continue;
      }
      this.place(m, e, scene, dt, t, p, game);
    }
    // The people still missing: from near to far, without going over BUILD_MS per frame (at least one each time). So, on
    // reaching a place with many people, everything does not stop at once and the one next to you comes out first
    // (waitNear: those still to make near the player; on entering or in a jump, whenReady waits until they are made, so as
    // not to uncover with a stutter per person right after: see engine.js)
    this.waitNear = 0;
    if (wait.length) {
      const d = p ? e => Math.hypot((scene.kind === 'world' ? nearX(e.x, p.x) : e.x) - p.x, e.y - p.y) : () => 0;
      if (p) wait.sort((a, b) => d(a) - d(b));
      const t0 = performance.now();
      for (const e of wait) {
        if (e !== wait[0] && performance.now() - t0 > BUILD_MS) { if (d(e) < WAIT_NEAR) this.waitNear++; continue; }
        const m = this.add(e, false, e.look);
        if (m) this.place(m, e, scene, dt, t, p, game);
      }
    }
    for (const [e, m] of this.models) if (!seen.has(e)) this.drop(e, m);
    setUploader(this.view.renderer);
    buildNext(this.mhWait, covered()); this.mhWait = [];   // (also the shapes asked for beforehand or for a new look: ingame.js runJobs)
    if (this.rushing > 0) this.rushing--;
    this.count();
    // In caves and dungeons the player carries a lantern
    this.lights.length = 0;
    if (p && scene.kind === 'grid') this.lights.push({ x: p.x, y: 1.8, z: p.y, intensity: 8, range: 14, color: '#ffc880', always: true, flicker: true });
    // (elsewhere, a torch or a lit lamp in the hand at night: one source, reused, at the hand; handlamp.js burns its oil)
    else if (p && this.player?.hand) {
      const L = handLight(game, (this.view.night || 0) > 0.3);
      if (L) {
        const H = this.handL ||= { x: 0, y: 0, z: 0, intensity: 0, range: 0, color: '', always: true, flicker: true, room: null, tile: -1 };
        this.player.hand.getWorldPosition(HAND_AT);
        const tile = Math.floor(HAND_AT.x) * 100003 + Math.floor(HAND_AT.z);
        if (tile !== H.tile) { H.tile = tile; H.room = null; }   // (a new tile: its room again, engine.js lightBoxes)
        H.x = HAND_AT.x; H.y = HAND_AT.y + 0.15; H.z = HAND_AT.z; H.intensity = L.intensity; H.range = L.range; H.color = L.color;
        this.lights.push(H);
      }
    }
    if (p && scene.kind !== 'grid' && game.live?.joined && (this.view.night || 0) > 0.3) this.peerLights(game, p);   // (by day their flame is seen, and gives no light: as yours)
  }
  // The torch or lamp in another player's hand (handlamp.js, live.js hl): the two nearest, each a source of its own, reused
  peerLights(game, p) {
    const P = this.peerL ||= [0, 1].map(() => ({ x: 0, y: 0, z: 0, intensity: 0, range: 0, color: '', always: true, flicker: true, room: null, tile: -1 }));
    let a = null, b = null, da = 900, db = 900;   // (30 m, squared: engine.js updateLights)
    for (const q of game.live.peers.values()) {
      const e = q.entity;
      if (!e?.handLit || q.sc !== 'world' || e.gm === 3 || !Object.hasOwn(HAND_LIGHT, e.held || '') || !this.models.get(e)?.hand) continue;
      const d = (e.x - p.x) ** 2 + (e.y - p.y) ** 2;
      if (d < da) { b = a; db = da; a = e; da = d; } else if (d < db) { b = e; db = d; }
    }
    if (a) this.peerLight(P[0], a);
    if (b) this.peerLight(P[1], b);
  }
  peerLight(H, e) {
    const L = HAND_LIGHT[e.held];
    this.models.get(e).hand.getWorldPosition(HAND_AT);
    const tile = Math.floor(HAND_AT.x) * 100003 + Math.floor(HAND_AT.z);
    if (tile !== H.tile) { H.tile = tile; H.room = null; }
    H.x = HAND_AT.x; H.y = HAND_AT.y + 0.15; H.z = HAND_AT.z; H.intensity = L.intensity; H.range = L.range; H.color = L.color;
    this.lights.push(H);
  }

  // Removing a model: out of the scene, and it lets go of what is its own. A person's mesh and canvas belong to all
  // of its look (release, in persona.js); its own materials (the player's, the spectator's, the name) and the
  // boat are freed. Tools are not: their geometries are shared (SHAPES)
  drop(e, m) {
    this.group.remove(m.root); this.models.delete(e);
    if (m === this.player) this.player = null;
    try {
      m.person?.dispose?.(); m.release?.();
      for (const x of m.mats || []) x.dispose();
      if (m.kind === 'animal') disposeAnimal(m.root);   // (its merged geometries and a horse's mud material)
      if (m.horse) disposeAnimal(m.horse);
      m.root.traverse(o => {
        if (o.userData.solid) for (const x of [].concat(o.material)) x.dispose();
        if (o.isSprite) { o.material.map?.dispose(); o.material.dispose(); }
      });
      // (as a spectator the boat carries clones, already let go above: its real ones are in userData.solid)
      m.boat?.traverse(o => { if (o.isMesh && !o.userData.shared) { o.geometry.dispose(); if (o.userData.solid) o.userData.solid.dispose(); else if (!m.mats) o.material.dispose(); } });   // (a big thing in its bow: shared, carry3d.js)
    } catch (err) { console.warn('Miniverse: no se pudo soltar un modelo', err); }
  }

  // What is needed to know how each person looks in this frame: the camera's cone, how many px a metre measures on
  // screen a metre away from it, which way and how far a shadow stretches per metre of height (with the sun low,
  // someone out of view can cast a shadow into it), how far the fog reaches, and which house the player is in
  prepView(scene) {
    const v = this.view, cam = v.camera;
    cam.updateMatrixWorld();
    FR.setFromProjectionMatrix(PV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    cam.getWorldDirection(CAMDIR);
    // (the CSS px height Three keeps on resizing: reading the canvas's could force a layout)
    const tall = v.renderer.getSize(V2).y || innerHeight;
    this.pxK = tall / (2 * Math.tan(cam.fov * Math.PI / 360));
    this.mhK = levelScale(this.pxK, tall) * (v.first ? FIRST_K : 1);   // (the MakeHuman bodies' levels: mh/tiers.js)
    // (the sun's direction the shadow map is painted with: if the shadows keep it, that one. The lowest sun has
    // y = 0.12: a person then casts about 14 m of shadow)
    const s = v.shadows?.dir || v.sunDir, up = scene.kind !== 'grid' && s && s.y > 0.05;
    this.shK = up ? Math.hypot(s.x, s.z) / Math.max(0.1, s.y) : 0;
    const h = up ? Math.hypot(s.x, s.z) || 1 : 1;
    this.shDir = up ? [-s.x / h, -s.z / h] : [0, 0];
    this.fogFar = v.scene.fog?.far ?? 1e9;
    this.regionOf = scene.kind === 'world' ? v.world?.regionOf : null;
    this.inRegion = v.world?.insideRegion ?? null;
  }
  // How this person (who is not the player) is seen: 3 out of view (not drawn, no shadow, not animated), 0 at
  // full, 1 at 30 Hz and 2 at 15 Hz; and their detail (P.lod). y: the height of their feet, with how much they rose
  // (jumping, on a tower, on horseback or in a boat). The sphere grows toward where their shadow falls, so a long shadow
  // at sunset does not appear suddenly at the screen's edge; lying down, it covers the body lengthwise; on horseback or
  // in a boat, that too
  grade(m, e, x, y, z, lying) {
    if (m.person?.mhWant && (ALL || m === this.player)) {   // (the player's MakeHuman body, by its distance to the camera too)
      const d = this.view.camera.position.distanceTo(V3.set(x, y + 0.9, z));
      if (m.person.mhb) this.mhGrade(m, m.person, d); else this.mhWait.push([m.person, 0]);   // (from your own eyes too: the body shows from the neck down, fpBody)
    }
    if (ALL || m === this.player || !m.person) return (m.tier = 0);
    const P = m.person, h = P.height, cy = lying ? y + 0.3 : y + h * 0.5, cam = this.view.camera, me = this.me;
    const shLen = Math.min(16, h * this.shK);
    SPH.center.set(x + this.shDir[0] * shLen * 0.5, cy, z + this.shDir[1] * shLen * 0.5);
    // (lying down, from the root to the head and to the feet there is less than their length: see LIE_LEN)
    SPH.radius = (lying ? h : h * 0.75) + shLen * 0.5 + (m.horse?.visible || m.boat?.visible ? 1.3 : 0) + (m.carriedWhere === 'push' ? 1.2 : 0) + (m.cart?.visible ? 2.6 : 0);   // (a cart behind its horse: 3 m more)   // (pushing a wheelbarrow, it reaches 1.7 m ahead)
    const d = cam.position.distanceTo(V3.set(x, cy, z));
    const near = me ? Math.hypot(x - me.x, z - me.y) : Infinity, cerca = near < 4 || (e.remote && near < 12);
    // (beyond the fog they are already its colour; the other players no, as they carry their name above. Three's fog goes
    // by depth in the view, not by distance: at the sides of the screen, someone further is still seen)
    const fogged = !e.remote && V3.sub(cam.position).dot(CAMDIR) > this.fogFar + 4;
    const out = fogged || !FR.intersectsSphere(SPH);
    if (!cerca && out) {
      if (P.mhb && heroOn()) { m.mhHid = true; this.away(m, this.mhK / Math.max(0.3, d)); }   // (not drawn; whether it is near when it comes back: mhGrade)
      return (m.tier = 3);
    }
    const px = h * this.pxK / Math.max(0.1, d);
    const reg = this.regionOf?.get(`${Math.floor(e.x)},${Math.floor(e.y)}`);
    const tapada = !!reg && reg !== this.inRegion && !this.view.world?.regions.get(reg)?.glass;   // under a roof that is not yours: seen through windows and doors
    const was = m.tier ?? 0, up = (i, k) => px >= TIER_PX[i][was <= k ? 1 : 0];
    let t = up(0, 0) ? 0 : up(1, 1) ? 1 : 2;
    // (covered, at 15 Hz; if seen big, from the door or a window, at 30: at 15 the head's jumps would show)
    if (tapada) t = t === 0 ? 1 : 2;
    // (walking, the planted feet would move with the body between poses: at 30 Hz at most, and only when already small)
    if (m.speed > 0.3) t = up(1, 1) ? 0 : 1;
    if (cerca) t = 0;
    m.tier = t;
    const now = P.lod | 0, want = cerca ? 0 : px < LOD_PX[0] ? 1 : px > LOD_PX[1] ? 0 : now;
    if (want !== now && this.time - (m.lodAt ?? -9) > LOD_GAP) { P.lod = want; m.lodAt = this.time; }
    if (P.mhb) this.mhGrade(m, P, d, !out);
    else if (P.mhWant) this.mhWait.push([P, d]);   // (its MakeHuman body still to make: buildNext, nearest first)
    return t;
  }
  // A MakeHuman body's level (plan CR P5, three/mh/ingame.js): near under LEVEL_M[0] if it is one of the NEAR_MAX nearest
  // (chosen from last frame's distances: mhRank), middle under LEVEL_M[1], far beyond; a metre of slack each way
  // (batch 6, mh/tiers.js: by their size on the screen, and only those in view (seen) count for the near places;
  // mhTier, last frame's, says who is near and how well drawn)
  mhGrade(m, P, d, seen = true) {
    if (heroOn() && !ALL) {
      const now = P.mhLevel, px = this.mhK / Math.max(0.3, d), back = seen && !!m.mhHid, T = seen ? this.mhTier?.get(m) ?? (back && this.mhBack.has(m) ? 1 : undefined) : undefined;   // (back: just come into view, with no place of last frame's yet)
      if (seen) this.mhSeen.push([m, px, now === 0]); else this.away(m, px);
      const want = now >= 0 && T !== undefined && isNear(px, now) ? 0 : isMiddle(px, now) ? 1 : 2;
      // (just come into view, at once: nobody saw them change)
      if (want !== now && (now < 0 || back || this.time - (m.mhAt ?? -9) > LOD_GAP / 2)) { P.mhLevel = want; m.mhAt = this.time; }
      m.mhHid = !seen;
      if (P.mhLevel === 0 && T !== undefined && !m.ghosted) {   // (a ghost keeps the materials ghost gave it)
        const q = this.mhQ, hero = T === 0, close = hero && isClose(px, P.mhb.close);
        P.mhb.setTier(hero ? q.stand : q.light, hero ? 1 : q.fur, close);
      }
      return;
    }
    if (P.mhb?.tier) P.mhb.setTier(false, 1, false);   // (the tests' switch, off at run time)
    this.mhSeen.push([m, d]);
    const now = P.mhLevel, slack = now < 0 ? 0 : 1;
    let want = d < LEVEL_M[0] + (now === 0 ? slack : -slack) && this.mhNear.has(m) ? 0 : d < LEVEL_M[1] + (now <= 1 ? slack : -slack) ? 1 : 2;
    if (now < 0) want = Math.max(1, want);
    if (want !== now && (now < 0 || this.time - (m.mhAt ?? -9) > LOD_GAP / 2)) { P.mhLevel = want; m.mhAt = this.time; }
  }
  away(m, px) { if (m !== this.player && isNear(px, 1)) this.mhAway.push([m, px]); }   // (out of view but close: mhRank)
  mhRank() {
    const s = this.mhSeen || [];
    if (heroOn() && !ALL) {
      const me = this.player, e = this.game?.talk?.cur?.e;
      this.mhQ = qualityOf(Settings.v.people);
      // (from your own eyes your face is never seen: your body near, as from behind, never a close-up, and apart: it takes no
      // neighbour's place among the near ones)
      const first = this.view.first;
      this.mhTier = rankPeople(s, this.mhQ, { partner: (e && this.models.get(e)) || null, me, face: !first && this.faceSeen(me), apart: first });
      this.mhBack = backPeople(this.mhAway, this.mhQ, this.mhBack);
      this.mhSeen = []; this.mhAway = [];
      return;
    }
    s.sort((a, b) => a[1] - b[1]);
    this.mhNear = new Set();
    for (const [m, d] of s) { if (this.mhNear.size >= NEAR_MAX || d > LEVEL_M[0] + 1) break; this.mhNear.add(m); }
    this.mhSeen = [];
  }
  // Whether the player's face looks at the camera (a little slack each way)
  faceSeen(m) {
    const P = m?.person;
    if (!P?.root) return (this.facing = false);
    const c = this.view.camera.position, x = c.x - m.root.position.x, z = c.z - m.root.position.z, a = P.root.rotation.y + m.root.rotation.y;
    return (this.facing = faces((Math.sin(a) * x + Math.cos(a) * z) / (Math.hypot(x, z) || 1), this.facing));
  }
  // The figures for F3 and the bench
  count() {
    const s = { modelos: 0, vistas: 0, dormidas: 0, t0: 0, t1: 0, t2: 0, lod1: 0, tris: 0 };
    for (const m of this.models.values()) {
      if (m.kind !== 'person' && m.kind !== 'baby') continue;
      s.modelos++;
      if (!m.root.visible) { s.dormidas++; continue; }
      s.vistas++;
      if (m.kind === 'baby' && m.person?.mhb) { s.tris += m.person.tris; s['mh' + m.person.mhLevel] = (s['mh' + m.person.mhLevel] || 0) + 1; }   // (a MakeHuman baby)
      if (m.kind === 'person') { s['t' + Math.min(2, m.tier ?? 0)]++; if (m.person.lod) s.lod1++; s.tris += m.person.tris; if (m.person.mhb) s['mh' + m.person.mhLevel] = (s['mh' + m.person.mhLevel] || 0) + 1; }
    }
    const r = realStats();
    if (r) { s.protos = r.protos; s.protosLibres = r.libres; s.lienzos = r.lienzos; }
    this.stats = s;
  }
  // Making ahead of time the people who are going to show up (the neighbours, also those at home, Nilo and the children): a
  // neighbour who comes out of their door appears without the stutter of making them whole (100-250 ms, CPU only). They are made
  // while the screen is dark (on entering the game or changing scene), one per frame, and otherwise only
  // in truly free time (over 40 ms with nothing to do: in the pause, in a menu). Never forced in the middle of play,
  // which would be the same stutter. The list is rebuilt if the world changes or how many neighbours or children there are
  // (children arrive little by little)
  prewarm(game) {
    const world = game.world, people = game.neighbors?.people;
    if (!world || !people) return;
    const kids = game.family?.ents, key = [world, people, people.length, kids?.size ?? 0, world.nilo?.look ? 1 : 0];
    if (!this.warmKey || key.some((v, i) => v !== this.warmKey[i])) {
      this.warmKey = key;
      const list = [];
      for (const n of people) if (n.look) list.push([n.look, false]);
      if (world.nilo?.look) list.push([world.nilo.look, false]);
      for (const k of kids?.values?.() || []) if (k.look && !k.baby) list.push([k.look, !!k.kid]);
      this.warm = list;
    }
    if (!this.warm.length) return;
    // (one that really needs making: those already made cost nothing)
    // (a MakeHuman body, ?creador=nuevo: the stand-ins first; its shape is queued and made a few ms a frame, never its ring person.
    // it[2]: a player's look)
    const one = () => {
      try { if (prebuildStandIn()) return; } catch (err) { /* (made when needed) */ }
      for (let it; (it = this.warm.shift());) {
        this.built.add(it[0]);
        try { if (wearsMh(it[0], it[1], !it[2])) { prebuildBody(it[0], it[1], !it[2]); continue; } if (prebuildReal(it[0], it[1])) return; } catch (err) { /* (it will make it on seeing it) */ }
      }
    };   // (a neighbour's MakeHuman body after its ring one, the next time: one each time)
    // (in the dark, only in free time: while waiting for something that is not this thread; see engine.js, coverSpare.
    // Otherwise each person stretched the time in the dark on entering by 0.3-0.4 s)
    if (covered()) { if (this.view.coverSpare?.() ?? true) one(); return; }
    if (this.warmIdle || typeof requestIdleCallback !== 'function') return;
    this.warmIdle = true;
    requestIdleCallback(dl => { this.warmIdle = false; if (dl.timeRemaining() > 40) one(); });
  }

  // A player's (or another player's) new look while they wear a MakeHuman body (a haircut, other clothes, the hair grown):
  // the body there is stays until the new shape is made, a few ms a frame (runJobs), with no stumble
  mhKeep(m, e, look, mine) {
    if (m.kind !== 'person' || !m.person?.mhb || !look) return false;
    const mh = mhOfLook(look, false, !!e.kid);
    if (!mh || requestShape(look, mh, 0)) return false;
    if (mine && this.rushing > 0) return false;   // (a hidden moment: at once)
    return true;
  }
  // A look to make in idle time, first in line (the player's grown hair: body.js growthTick; a swap that waits: later)
  warmUp(look) {
    for (const w of this.warm) if (w[0] === look) return;
    this.warm.unshift([look, false, true]);
    if (this.warm.length > 40) this.warm.length = 40;
  }
  // The player's next change shows at once (a hidden moment, a haircut, /body): for a couple of frames, later() does not wait
  rush() { this.rushing = 3; }
  // Can the change from this model's look to `look` wait? Only when the hair or beard growth or the wear of the clothes is
  // all that changed (calmKey): the model there is stays while the new one is made in idle time (prewarm), so the change
  // costs no hitch, neither yours nor another player's. At once when it is made already, when the screen is dark and,
  // for a game that never rests, after a while (out of sight or standing still; or anyway, later)
  later(m, e, look) {
    if (m.kind !== 'person' || !look || !m.look || calmKey(m.look) !== calmKey(look)) return false;
    if (m.person?.mhb && wearsMh(look, false, false)) return false;   // (a MakeHuman body waits in mhKeep, for its shape only)
    if (this.rushing > 0 && m === this.player) return false;
    if (m.nextLook !== look) {
      m.nextLook = look; m.nextAt = this.time;
      if (realReady(look) || covered()) return false;
      this.warmUp(look);
      return true;
    }
    if (this.built.has(look) || covered()) return false;
    const t = this.time - m.nextAt;
    if (t > LATER_MAX || (t > LATER_STILL && (m.tier === 3 || (m.speed || 0) < 0.1))) return false;
    this.warmUp(look);   // (the list is made again when the village changes)
    return true;
  }

  add(e, isPlayer, look) {
    const m = this.make(e, isPlayer, look);
    // (to the scene when its shader programs are ready: an animal or a monster not seen before does not stop the
    // game when it appears; see engine.js, gate. Meanwhile it moves all the same, unpainted. The player and the other
    // players do not: they would vanish on changing clothes, and what is read from their bones, the hand or the tool, would
    // be left behind.
    // Nor what appears near: see gateNear)
    if (m) {
      m.look = look; this.models.set(e, m);
      const v = this.view, x = this.me ? nearX(e.x, this.me.x) : e.x;
      if (v.gate && !isPlayer && !e.remote) v.gate(m.root, () => { if (this.models.get(e) === m) this.group.add(m.root); }, [x - 1, e.y - 1, x + 1, e.y + 1]);
      else this.group.add(m.root);
    }
    return m;
  }
  place(m, e, scene, dt, t, p, game) {
    if (m.kind === 'none') return;   // (no model: see make)
    this.pose(m, e, scene, dt, t, e === p ? game : null);
    if (m === this.player || e.remote) this.ghost(m, e === p ? game.gamemode === 'spectator' : e.gm === 3);   // (as a spectator, half transparent)
    if (m.tag) tagOverHead(m);
    if (e.fightHp !== undefined || m.fbar) fightBar(m, e);
  }

  // Looking at whoever is beside you: still, seated or lying, the head (and the shoulders a little) turns toward the
  // nearest person, up to about 66° to each side; lying down, toward the side where they are. Walking, ahead
  lookAt(m, e, dt, lying) {
    const P = m.person;
    let want = 0;
    m.lookBest = null;
    if (m.speed < 0.6 && !e.mount && !e.boat && !e.aboard && !e.pushing) {   // (pushing, the hands stay on the grips)
      let best = e.lookTarget || null, bd = best ? Math.max(0.05, Math.hypot(best.x - e.x, best.y - e.y)) : LOOK_R;   // (in a talk, whoever they talk with: talk.js)
      if (!best) for (const o of this.around || []) {
        if (o === e || !(o === this.me || o.look)) continue;
        const d = Math.hypot(o.x - e.x, o.y - e.y);
        if (d > 0.05 && d < bd) { bd = d; best = o; }
      }
      m.lookBest = best;
      if (best) {
        const dx = best.x - e.x, dy = best.y - e.y;
        if (lying) { const yaw = m.lieYaw ?? m.root.rotation.y, s = (dx * Math.cos(yaw) - dy * Math.sin(yaw)) / bd; if (Math.abs(s) > 0.3) want = Math.sign(s) * 1.0; }
        else {
          const body = P.root.rotation.y + m.root.rotation.y, a = Math.atan2(dx, dy) - body, rel = Math.atan2(Math.sin(a), Math.cos(a));
          if (Math.abs(rel) < 2.1) want = Math.max(-1.15, Math.min(1.15, rel));
        }
      }
    }
    P.lookYaw = (P.lookYaw || 0) + (want - (P.lookYaw || 0)) * Math.min(1, dt * 4);
    P.head.rotation.y = P.lookYaw * 0.8;
    P.torso.rotation.y += P.lookYaw * 0.2;
    if (P.mhb?.gaze) P.mhb.gazeAt = P.mhLevel === 0 ? this.gazeOf(m, e, P, m.lookBest) : null;
  }
  // Where a near MakeHuman body's eyes look (batch 4 of the people plan, three/mh/eyes.js), from the talk that is on and
  // who is around, nothing sent: whom they talk with; or the player within 4 m in front of them; or whom the head turns
  // to. A point of the world (their eyes; the camera when the player looks from their own), or null: the eyes wander
  gazeOf(m, e, P, near) {
    if (m === this.player) return null;
    const me = this.me;
    let o = e.lookTarget || null;
    if (!o && me && me !== e) {
      const dx = me.x - e.x, dy = me.y - e.y, d = Math.hypot(dx, dy), a = Math.atan2(dx, dy) - P.root.rotation.y - m.root.rotation.y;
      if (d > 0.05 && d < 4 && Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 1.2) o = me;
    }
    o ||= near;
    if (!o) return null;
    const at = (P.mhb.gazeV ||= new THREE.Vector3());
    if (o === me && CAM.first) return at.copy(this.view.camera.position);
    const hb = this.models.get(o)?.person?.head;
    if (!hb) return null;
    hb.getWorldPosition(at); at.y += 0.09;
    return at;
  }

  make(e, isPlayer, look = e.look) {
    if (!e.baby && !look) return this.makeThing(e);
    // (if the person cannot be made, the entity is left without a model and the game goes on: it is reported once)
    try { return this.makePerson(e, isPlayer, look); }
    catch (err) {
      if (!this.warned) { this.warned = true; console.warn('Miniverse: no se pudo hacer una persona', err); }
      return { kind: 'none', root: new THREE.Group(), prev: null, speed: 0 };
    }
  }
  makePerson(e, isPlayer, look) {
    if (e.baby && babyMh(look)) { const root = new THREE.Group(), b = mhBaby(look); root.add(b.root); return { kind: 'baby', root, person: b.person, prev: null, speed: 0 }; }   // (a MakeHuman baby: its body made as anyone's, pose)
    if (e.baby) { const root = new THREE.Group(), b = realBaby(look); root.add(b); return { kind: 'baby', root, prev: null, speed: 0, release: b.userData.release }; }
    {
      const person = new RealPerson(look, { kid: !!e.kid, folk: !isPlayer && !e.remote, now: isPlayer, world: true }), root = new THREE.Group();
      root.add(person.root);
      const m = { kind: 'person', root, person, prev: null, speed: 0 };
      if (look?.armband) armband(person);   // (the constable's: law3d.js)
      if (typeof e.gear === 'function') e.gear(person, m);   // (what a traveller of the roads carries: three/travellers3d.js)
      if (e.kid) root.rotation.order = 'YXZ';   // (the person is already a child's: see realperson.js)
      if (isPlayer || e.remote) {
        // With something in the hand, the horse and the boat (the player, besides, with their own materials to draw
        // their silhouette, and on layer 2; the other players, with their name above)
        m.hand = new THREE.Group();
        m.hand.position.set(0, -0.07, 0.03); person.hand.add(m.hand);   // (on the right hand's bone)
        // (the tools were made for the left hand: in the right, mirrored, so they point outward)
        m.hand.scale.x = -1;
        // (the left hand: what is eaten with a tool in the right one, plan U3; the tools' own side, not mirrored)
        if (person.r.bones.handL) { m.hand2 = new THREE.Group(); m.hand2.position.set(0, -0.07, 0.03); person.r.bones.handL.add(m.hand2); }
        m.horse = horseModel(); m.horse.visible = false; root.add(m.horse);
        person.root.rotation.order = 'YXZ';   // (the rider tilts with a rearing horse about their own side axis: rideHorse)
        m.boat = boatModel(); m.boat.visible = false; root.add(m.boat);
        if (e.remote) root.add(m.tag = nameTag(e.name));   // (m.tag: fx.js keeps the speech bubbles clear of it)
      }
      if (e.tool && !m.hand) { m.hand = new THREE.Group(); m.hand.position.set(0, -0.07, 0.03); m.hand.scale.x = -1; person.hand.add(m.hand); }   // (a hired hand's hammer: works.js)
      if (isPlayer) {
        m.mats = []; m.body = [];
        person.root.traverse(o => { if (o.isMesh) ownMesh(o, m, true); });
        for (const o of [m.horse, m.boat]) o.traverse(q => { if (q.isMesh) ownMesh(q, m); });
        this.player = m;
      }
      return m;
    }
  }
  makeThing(e) {
    if (ANIMALS[e.type]) {
      const fill = this.bagFill(null, e);
      const look = lookOf(e);   // (a legend's coat: animals.js)
      return { kind: 'animal', root: animalModel(e.type, e.breed, e.bags, fill, e.type === 'caballo' && !!e.shod, e.type === 'caballo' ? raceKey(e) : '', look), key: animalKey(e, fill), aShod: e.type === 'caballo' && !!e.shod, aRace: e.type === 'caballo' ? raceKey(e) : '', aType: e.type, aBreed: e.breed || '', aBags: e.bags ? 1 + fill : 0, aLook: look, prev: null, speed: 0, phase: Math.random() * 6 };
    }
    if (MONSTERS[e.type]) return { kind: 'monster', root: monsterModel(e.type), prev: null, speed: 0, phase: Math.random() * 6 };
    return null;
  }

  pose(m, e, scene, dt, t, game) {
    const view = this.view, x = (this.me && scene.kind === 'world' ? nearX(e.x, this.me.x) : e.x) + (e.vox || 0), z = e.y + (e.voy || 0);   // (what is on the other side of the planet's seam, to this side; vox, voy: a step aside from a vehicle, drawn only: carreact.js)
    // Speed (to animate) from how far it moved
    const d = m.prev ? Math.hypot(x - m.prev[0], z - m.prev[1]) : 0;
    m.prev = [x, z];
    // (shoved back by a blow, brawl.js kb: no walk, the guard's planted feet draw the step back, plan B12)
    const shoved = e.kbUntil > performance.now();
    const v = dt > 0 && !shoved ? Math.min(e.mount ? 12 : 8, d / dt) : 0;   // (a cap against jumps; on a horse higher: its gallop, 9.5, is not drawn at its trot)
    m.speed += (v - m.speed) * Math.min(1, dt * 10);
    // (the metres walked till the bones are posed, and in how long: the legs' cycle goes by them, poseBones; a jump is no
    // walk. By the frame's real time, not the capped dt: at 12 fps a sprint is no jump)
    if (m.person && m.kind !== 'baby' && dt > 0) { const live = Math.max(dt, this.liveDt || 0); m.walkT = (m.walkT || 0) + live; if (d <= 8 * live && !shoved) m.walk = (m.walk || 0) + d; }
    const yaw = e.yaw ?? facing(e);
    let y = view.groundY(scene, x, z);
    if (m.kind === 'baby') {
      m.root.position.set(x, y + (e.h || 0), z); m.root.rotation.y = e.yaw || 0;
      SPH.center.set(x, y + 0.3, z); SPH.radius = 0.6;
      m.root.visible = ALL || FR.intersectsSphere(SPH);
      // (a MakeHuman baby: its level of detail and its body to make, as anyone's; seen or not, it is small)
      const P = m.person;
      if (P && m.root.visible) { const d = this.view.camera.position.distanceTo(V3.set(x, y, z)); if (P.mhb) this.mhGrade(m, P, d); else if (P.mhWant) this.mhWait.push([P, d]); }
      return;
    }
    if (m.kind === 'person' && m.person) this.downStart(m, e, scene, x, z);
    let pz = e.pose;
    m.seatSwap = false;
    // (another player in a tub: their state says 'sit' with ba, so an older game sees them sitting; here, the bath pose.
    // The pose object is new with each message: the bath one is made again only then)
    if (pz?.kind === 'sit' && e.remote && e.bathing) pz = m.bathPz?.src === pz ? m.bathPz : (m.bathPz = { kind: 'bath', yaw: pz.yaw, h: pz.h, src: pz });
    // (seated on a chair that is not here: another player who sees it where there is none here; better on the floor than in
    // the air. The seat is looked up by what it covers, not by its tile: on the sofa the other place is a tile from its own,
    // and with the distance to the centre the other player came out seated on the floor, sunk into the sofa. It looks where
    // their messages say they are, not where they are arriving, and every half second in case the seat is removed)
    if (pz?.kind === 'sit' && e.remote && !e.vseat && scene.placedNear) {   // (not in a motor vehicle's seat: vehicles.js)
      const sx = e.to ? (this.me && scene.kind === 'world' ? nearX(e.to[0], this.me.x) : e.to[0]) : x, sz = e.to ? e.to[1] : z;
      if (!m.seatAt || m.seatAt.t < t - 0.5 || m.seatAt.x !== sx || m.seatAt.z !== sz) m.seatAt = { t, x: sx, z: sz, ok: scene.placedNear(sx, sz, 1.5).some(o => SEATS.has(o.placed) && (scene.placedDist ? scene.placedDist(o, sx, sz) : Math.hypot(o.x - sx, o.y - sz)) < 0.7) || (scene.deckAt?.(sx, sz) ?? null) !== null || !!this.game?.places?.seatAt?.(sx, sz) };   // (on a jetty's edge, or on a place's bench or log: rest.js edge, explore.js)
      if (!m.seatAt.ok) { pz = { kind: 'floorSit', yaw: pz.yaw, h: -0.28 }; m.seatSwap = true; }
    }
    const lying = pz ? pz.kind === 'lie' || pz.kind === 'floorLie' : e.lying;
    if (pz) m.speed = 0;   // (seated or lying, still)
    if (e.kid || m.kind === 'person') {   // (lying, face up, with the head toward the pillow; seated, lower)
      m.root.rotation.order = 'YXZ';
      m.root.rotation.x = lying ? -Math.PI / 2 : 0;
      m.root.rotation.z = 0;   // (a way in or out of a pose leaves its own turn: trFrame)
      m.root.rotation.y = m.lieYaw = lying ? (pz ? pz.yaw : e.yaw || 0) : 0;   // (kept apart: a roll across a slope rewrites the euler, y + PI, lookAt)
      y += pz ? pz.h : lying ? e.h || 0 : 0;
      if (pz && !lying && m.person) y += (pz.kind === 'bath' ? BATH_HIP : SEAT_HIP + (pz.kind === 'floorSit' ? FLOOR_SIT_UP : 0)) * (m.person.kid ? KID_REF : 1) - m.person.hipY;   // (with the hip on the seat; in the tub, on its floor)
      // (on the floor on a slope: along the ground under the body, not level at one point's height: sitting, the heels went
      // 11 cm into a slope; lying, the body floated 7 cm over it. Sitting, turned about the hip, not about the feet's origin)
      m.slopeOff = null;
      if ((pz?.kind === 'floorSit' || pz?.kind === 'floorLie') && m.person && scene.kind === 'world' && !(e.z > 0.02)) {
        const S = this.floorSlope(m, scene, x, z, pz);
        if (S) {
          y += S.dy;
          // (across the slope too: rolled about the body's line (fx, 0, fz), r + the side (fz, 0, -fx) higher; the hip and
          // one heel stayed level over the low side and sank 4 cm into the high one, the QA of 2026-12-04)
          if (lying) { m.root.rotation.x -= S.d; if (S.r) m.root.quaternion.premultiply(Q4.setFromAxisAngle(V3.set(S.fx, 0, S.fz), S.r)); }
          // (sitting, the root is not turned (the heading is P.root's): pitched about the person's own side, (cos yaw, 0, -sin yaw),
          // not the world's X, or facing east the body rolled and the hip went off sideways; rolled about the hip as well)
          else {
            const h = m.person.hipY, sn = Math.sin(S.d), sr = Math.sin(S.r);
            m.root.quaternion.setFromAxisAngle(V3.set(S.fz, 0, -S.fx), -S.d);
            if (S.r) m.root.quaternion.premultiply(Q4.setFromAxisAngle(V3.set(S.fx, 0, S.fz), S.r));
            m.slopeOff = [S.fx * h * sn + S.fz * h * sr, S.fz * h * sn - S.fx * h * sr]; y += h * (2 - Math.cos(S.d) - Math.cos(S.r));
          }
        }
      }
    }
    if (m.kind === 'person') {
      const P = m.person;
      // (what the world has left on the body, drawn by the shader: three/grime.js. Kept on the model for the bones and fx.js.
      // The player's changes all the time: written every frame. Anyone else's only when their packed bd (or their fixed
      // surface) or the material changes: §6, no uniform writes per frame for unchanged values)
      m.surf = this.surfaceOf(m, e);
      if (P.setGrime) {
        const gk = e.bdk !== undefined ? e.bdk : e.bd !== undefined ? e.bd : e.grime, mat = P.r?.mesh?.material;   // (bdk: bd and the clothes' cs together, live.js)
        if (m === this.player || gk !== m.grimeKey || mat !== m.grimeMat || P !== m.grimeP) {
          P.setGrime(m.surf);
          m.grimeKey = gk; m.grimeMat = P.r?.mesh?.material; m.grimeP = P;
        }
      }
      if ((e.kid && e.lying) || (pz && lying)) { P.facing = 0; P.root.rotation.y = 0; }
      // (lying, it moves toward the feet by how much longer they are than the bed was meant for: the head, on the
      // pillow)
      P.r.root.position.y = lying ? -(P.height - LIE_LEN * (P.kid ? KID_REF : 1)) : 0;
      if ((e.kid && e.lying) || (pz && lying)) {}
      else if (pz) { P.facing = pz.yaw; P.root.rotation.y = pz.yaw; }
      // (just up from lying: the heading at once, not swept round from 0 while the way runs; m.poseKind is still last frame's)
      else if (yaw !== null) { P.facing = yaw; if (LYING.has(m.poseKind) && !lying) P.root.rotation.y = yaw; }
      if (e.mount && e.driving && e.cartPose) P.facing = e.cartPose.yaw;   // (on a cart's bench: facing as the cart; the horse turns apart, driveHorse)
      if (m.horse) {   // (the rider's horse, with the coat of theirs; and its saddlebags, as full as they look: horseFill 0..2)
        const coat = e.horseCoat || 'castano', f = e.horseFill, bagK = e.horseBags ? 1 + (f === 0 || f === 1 || f === 2 ? f : 1) : 0;
        // (its shoes and its breed travel with the Animal; not found, as it was)
        const under = e.mount ? this.riddenBy(m, e) : null, shod = e.mount ? !!under?.shod : m.horseShod, race = under ? raceKey(under) : m.horseRace || '';
        if (m.horseCoat !== coat || m.horseBagK !== bagK || !!m.horseShod !== !!shod || (m.horseRace || '') !== race) this.newHorse(m, coat, bagK, shod, race);
      }
      if (m.boat) {
        // Boat and horse
        m.boat.visible = !!e.boat; m.horse.visible = !!e.mount;
        if (e.boat || m.boat.userData.rigKind) boatRig(m.boat, e.boat ? e.boatKind : undefined);   // (a sailing dinghy or a motorboat: boats3d.js)
        const seat = SEAT_HIP * (P.kid ? KID_REF : 1) - P.hipY;   // (with the hip on the seat)
        if (e.aboard && e.cartSeat) P.root.position.y = cartSize().SEAT_Y + 0.02 - SEAT_HIP * (P.kid ? KID_REF : 1) + seat;   // (beside a cart's driver: on its bench, cart.js)
        else if (e.aboard) { y = (scene?.boatLv?.(e.x, e.y) ?? waterY(e.x, e.y)) - 0.12 + Math.sin(t * 2.5) * 0.04; P.root.position.y = 0.3 + seat; }   // (as a passenger: the boat is the rower's)
        else if (e.boat) {
          y = (scene?.boatLv?.(e.x, e.y) ?? waterY(e.x, e.y)) - 0.12 + Math.sin(t * 2.5) * 0.04; m.boat.rotation.y = P.root.rotation.y; m.boat.rotation.z = Math.sin(t * 1.7) * 0.03; P.root.position.y = 0.3 + seat;
          const row = Math.min(1, m.speed / 1.5);
          for (const o of m.boat.userData.oars) { const a = t * 5, sd = o.userData.side; o.rotation.y = sd * Math.sin(a) * 0.5 * row; o.rotation.z = sd * (Math.PI / 2 - OAR_DIP + Math.cos(a) * 0.15 * row); }   // (both at once; coming back, the blade leaves the water)
          // (a dinghy or a motorboat, boats3d.js: steered from the stern, so the hull goes forward and the helm sits aft by the
          // tiller; the dinghy's sail trimmed to the wind, the same for everybody)
          const aft = m.boat.userData.rigKind ? HELM_AFT : 0, by = m.boat.rotation.y;
          m.boat.position.x = Math.sin(by) * aft; m.boat.position.z = Math.cos(by) * aft;
          const W = this.game?.wind;
          if (W && m.boat.userData.rigKind === 'sail') sailTrim(m.boat, W.x, W.y, dt, t);
        }
        else if (e.mount && e.driving && e.cartPose) this.driveHorse(m, e, P, scene, x, z, dt, t);
        else if (e.mount) this.rideHorse(m, e, P, seat, x, z, scene, dt, t);
        else P.root.position.y = 0;
        if (!e.mount && (m.reared || m.bankYaw !== undefined)) { this.unrear(m, P); P.root.rotation.z = 0; m.bankYaw = undefined; m.bankK = 0; m.banked = false; }
      }
      // The bones are posed every frame when near, and far every 1/30 or 1/15 s with the time that has passed (see
      // grade; out of phase, so they do not all get it in the same frame). Turning, always: crew.js reads which way it
      // faces. Everything that writes to the bones goes inside this block: what adds (+= and -=) starts from the pose of
      // animate(), and outside it would pile up in the frames with no pose (the trunk would spin without end or the body
      // would sink) (into a pose, out of it or from one to another: the way between, drawn over a moment; trFrame, trBones)
      // (a remote sitter put on the floor for want of the seat here is no new way: signed by what their messages say; a child
      // lying with no pose object, family.js, is lying all the same)
      const sp = m.seatSwap ? e.pose : pz, kind = pz?.kind || (lying ? 'lie' : '');
      // (in a motor vehicle's seat, the player's (pose.vehicle) or another's (vseat): signed by the vehicle and the seat, never by
      // the heading and height, which go with the vehicle every frame: another seat is a way between, the vehicle turning is not)
      const car = pz ? (pz.vehicle ? [pz.vehicle, pz.seat ?? 0] : e.vseat || null) : null;
      // (in the stagecoach, coach.js: its seat goes with it, turning and up and down the road, the whole trip: no new way each time)
      const sig = car ? `car|${car[0]}|${car[1]}` : sp?.coach ? 'coach' : sp ? `${sp.kind}|${Math.round((sp.yaw || 0) * 20)}|${Math.round((sp.h || 0) * 50)}` : lying ? `lie|${Math.round((e.yaw || 0) * 20)}|${Math.round((e.h || 0) * 50)}` : '';
      const low = lowLie(pz);   // (in a tent: in and out through its mouth, ducking)
      // (on a jetty's edge the legs hang below the planks: no feet kept over the floor on the way, rest.js edge)
      const hang = pz?.kind === 'sit' && (pz.edge || (pz.h ?? 0) < -0.1);
      // (into a vehicle's seat from standing, or out of it onto the feet: through its door, ducking under its frame, VEH_S.car)
      const door = (car && !m.poseCar && !m.poseKind) || (!car && m.poseCar && !kind) ? 'car' : null;
      if (m.poseSig !== undefined && sig !== m.poseSig && m.bodyF) { this.trStart(m, P, m.poseKind || '', kind, low || m.poseLow, door, hang || m.poseHang); this.trCar(m, car, m.poseCar); }
      m.poseSig = sig; m.poseKind = kind; m.poseLow = low; m.poseHang = hang; m.poseCar = car;
      // (getting on a horse, into a boat or onto a cart, and off: the same way between, with the leg over the saddle or a step up)
      const veh = e.mount ? (e.driving ? 'cart' : 'horse') : e.boat ? 'boat' : e.aboard ? (e.cartSeat ? 'cart' : 'boat') : '';
      if (m.vehSig !== undefined && veh !== m.vehSig && m.bodyF && !pz && !e.down) this.trStart(m, P, m.vehSig ? 'veh' : '', veh ? 'veh' : '', false, veh || m.vehSig);
      m.vehSig = veh;
      // (into or out of a bed, another player's: how far from where they are drawn their messages say they go, bedWay)
      if (m.tr?.bed) { const g = (m.tr.goal ||= [0, 0]); if (e.remote && e.to) { g[0] = nearX(e.to[0], e.x) - e.x; g[1] = e.to[1] - e.y; } else g[0] = g[1] = 0; }
      // (throwing a blow, the body turns to whom it hits at 30/s, not 12: at 12 the arm left 12° off at contact, plan C8)
      P.turn(dt, STRIKES[e.emote?.k] ? 30 : 12);
      // (another player's speed vault keeps its own clock here, from its message: live.js, speedvault.js)
      // (cut short in their game (cutAt, their clock): faded from the same point of it, CUT_S)
      if (e.remote && e.vault) {
        const W = e.vault;
        W.t += dt;
        if (W.cutAt !== undefined && W.cut === undefined && W.t >= W.cutAt) W.cut = W.cutAt;
        if (W.t > W.D + 0.6 || (W.cut !== undefined && W.t > W.cut + VAULT.CUT_S) || e.mount || e.swim || e.boat || e.aboard || pz || e.down) e.vault = null;
      }
      // (over a fence, the body is drawn as the vault goes, not as high as the jump: speedvault.js vaultZ)
      const V = e.vault && !e.mount && !e.swim && !pz ? e.vault : null;
      const zDraw = V ? vaultZ(V, e.z || 0, e.floor || 0, this.vaultPeak(m, V, P)) : e.z || 0;
      // (another player's climb keeps its own clock here too: live.js, climb.js. The body is drawn crouched or hanging under its z)
      if (e.remote && e.climb && ((e.climb.t += dt) > e.climb.T || e.mount || e.swim || e.boat || e.aboard || pz || e.down)) e.climb = null;
      if (e.climb && e.climb.t >= 0 && !pz) y += climbDip(e.climb);
      if (zDraw) y += zDraw;   // (jumping or on a rock; below 0, climbing a step of dug ground: see entities.js)
      // In the water, on foot (see entities.js): wading, with the feet on the bottom (groundY does not go lower than 30 cm
      // under the water, which is what holds for the rest); swimming, it floats (swimY). From walking to swimming and back
      // it changes little by little (swimK)
      if (!pz && !e.mount && !e.boat && !e.aboard) {
        // (swimming in a dell's pond, dells.js: its own level and bed, m.wl; just out of its oval, another player's, the last one)
        const pl = e.swim && !(e.depth > 0) ? pondLevel(this.game?.dells, e.x, e.y) : NaN;
        if (e.depth > 0) m.wl = waterY(e.x, e.y); else if (pl === pl) m.wl = pl;
        const bed = e.depth > 0 ? waterY(e.x, e.y) - e.depth : pl === pl ? pl - this.game.dells.pondDepth(e.x, e.y) : null;
        if (bed !== null) y = bed + zDraw;
        m.swimK = (m.swimK || 0) + ((e.swim ? 1 : 0) - (m.swimK || 0)) * Math.min(1, dt * 5);
        if (m.swimK < 0.003 && !e.swim) m.swimK = 0;
        // (coming out, it is not pulled down: walking or jumping onto the shore, the real height rules if it is higher)
        if (m.swimK) { const sy = this.swimY(m, e, P, dt, bed); y += ((e.swim ? sy : Math.max(sy, y)) - y) * m.swimK; }
        // (wading, the legs make ripples when walking)
        else if (e.depth > 0.08 && m.speed > 0.4 && !(e.z > 0.05) && (m.wadeT = (m.wadeT || 0) + dt) > 0.42) { m.wadeT = 0; view.fx.rippleAt(x, z, 0.75, 0.32); }
        // (in a dell's pond, the feet on its bed: the rings on its own water, e.pond over them; entities.js inWater)
        else if (e.pond > 0.08 && m.speed > 0.4 && !(e.z > 0.05) && (m.wadeT = (m.wadeT || 0) + dt) > 0.42) { m.wadeT = 0; view.fx.rippleAt(x, z, 0.75, 0.32, y + e.pond + 0.012); }
      } else {
        m.swimK = 0;
        // (on horseback, in the water: the horse treads the bottom; in the deepest part of a river, with the water up
        // to its neck)
        if (e.mount && !pz && e.depth > 0) y = waterY(e.x, e.y) - e.depth + (e.z || 0);
      }
      const bath = pz?.kind === 'bath';
      // (what shows in the hand and on the body goes by the pose; on the way into it or out of it, by the end the body is
      // nearer, switched at the gesture's peak (k 0.5) while it moves, not on the key press nor on a body already still)
      const trw = m.tr, showK = m.showK = !trw?.on || trw.veh ? kind : trw.k < 0.5 ? trw.fromK : trw.toK;
      if (m.hand) m.hand.visible = !m.rag && !e.climb && m.swimK < 0.5 && !LYING.has(showK) && (showK !== 'floorSit' || ITEMS[m.holding]?.tool === 'cana') && showK !== 'bath' && !m.fishHeld;   // (nadando, lo de la mano se guarda; lying in bed or on the floor, too: no axe by the pillow; sitting on the floor, no shovel through the legs; nor in the tub)
      if (m.hand2) m.hand2.visible = !!m.hand?.visible;   // (the left hand's food, the same)
      if (bath || m.foam) this.foam(m, P, bath ? pz : null);
      // (how they are seen, with the height already set: someone at the top of a tower, looked at up there, has their feet 12 m
      // above the ground)
      const tier = this.grade(m, e, x, y + P.root.position.y, z, lying);
      m.root.visible = tier !== 3;
      m.acc = (m.acc ?? Math.random() / 15) + dt;
      // (a blow's hit-stop, m.freeze s (C6): the bones held as drawn, nothing to catch up after it)
      const frozen = m.freeze > 0;
      if (frozen) { m.freeze -= dt; m.acc = 0; }
      const bones = !frozen && m.acc >= BONE_DT[tier], bdt = bones ? Math.min(0.5, m.acc) : 0;
      // (out of sight, nothing is walked; coming back into sight (after any time out of it, m.hid) or after long unposed, what
      // it walked is taken from its speed, not the metres since it left: no lunge of a step, and someone walking shows up
      // mid-stride, not with the legs together starting a step while the body already goes: a frame's metres over the whole
      // gap read as a stop, persona.js update)
      if (tier === 3) { m.walk = m.walkT = 0; m.hid = true; }
      else if (bones && (m.hid || m.acc > 0.5)) { m.walk = m.speed * bdt; m.walkT = bdt; m.hid = false; }
      if (bones) m.acc = 0;
      if (bones) {
        // (the root where it goes this frame, for what is planted in the world while posing: the guard's feet, stanceLegs)
        m.root.position.set(x, y + (m.ikDrop || 0), z); m.scene = scene;
        this.poseBones(m, e, P, pz, lying, bdt, game); if (m.tr) this.trBones(m, P);
        if (tier === 0) this.footIK(m, e, P, scene, x, z, pz, lying, bdt); else if (m.ikDrop) { m.ikDrop = m.ikL = m.ikR = 0; }
        if (m.ik) m.ik.due = tier === 0 && !m.rag && !e.down;   // (the arms' requests: resolved below, with the root placed)
      }
      if (P.mhFresh) this.mhFresh(m, P);
      if (m.hand) {   // (the players: the belly, if expecting a baby, and the backpack, if they carry it; they are not bones)
        const made = P.setBelly(this.game.family.bellyOf(e));
        if (made && m === this.player) ownMesh(made, m, true);
        const old = P.bag, bag = P.setBag((m.nextLook || m.look)?.wear?.espalda || null);
        // (the one removed takes its own materials with it: the player's, for their silhouette, and a spectator's)
        if (old && old !== P.bag) old.traverse(o => {
          if (!o.isMesh) return;
          if (o.userData.solid) o.material.dispose();
          else if (m.mats?.includes(o.material)) { o.material.dispose(); for (const list of [m.mats, m.body]) { const i = list.indexOf(o.material); if (i >= 0) list.splice(i, 1); } }
        });
        if (bag && m === this.player) bag.traverse(o => { if (o.isMesh) ownMesh(o, m, true); });
        if (bag && m.ghosted) { m.ghosted = false; this.ghost(m, true); }   // (as a spectator, half transparent too)
        // (in the tub, the backpack and the tools on the body are left aside: hidden while the bath lasts)
        if (P.bag) P.bag.visible = !bath;
        if (bath !== !!m.kitBath) { m.kitBath = bath; m.kitNear = undefined; }
        this.kit(m, e, P, pz, lying);
        this.carried(m, e, P, scene);
      }
      this.placeCart(m, e, P, scene, x, y, z);
    } else if (m.kind === 'animal') {
      if (yaw !== null) turnTo(m.root, yaw, dt);
      m.root.scale.setScalar(scaleOf(e));
      // (one of a herd, far off: only its trunk's shadow; a herd is many meshes)
      if (e.traits && this.me) {
        const far = Math.hypot(x - this.me.x, z - this.me.y) > HERD_SHADOW + (m.farShade ? -2 : 2);
        if (far !== !!m.farShade) { m.farShade = far; const u = m.root.userData; m.root.traverse(o => { if (o.isMesh) o.castShadow = !far || o.parent === u.body; }); }
      }
      if (ANIMALS[e.type].swims) y = waterY(e.x, e.y) - 0.06 + Math.sin(t * 1.5 + x) * 0.015;
      // (the horse wades deeper than groundY gives: it treads the bottom, as when ridden)
      else if (e.drove && scene.waterDepth) { const dd = scene.waterDepth(e.x, e.y); if (dd > 0.2) y = waterY(e.x, e.y) - Math.min(dd, COW_SWIM); }   // (a job's cow crossing a river: its back out of the water)
      else if (e.type === 'caballo' && scene.waterDepth) { const dd = scene.waterDepth(e.x, e.y); if (dd > 0.3) y = waterY(e.x, e.y) - dd; }
      if (m.root.userData.horse) {
        // (a horse: its mud, the shake after a brushing (a.act, local) and, if it is yours or your partner's and comes at a
        // trot or a gallop, its hooves)
        const vol = this.hearing(m, x, z);
        // (the mud comes off over the strokes of the brush, not at once)
        const dirt = e.dirt || 0;
        m.dirtK = m.dirtK > dirt ? Math.max(dirt, m.dirtK - dt * 0.55) : dirt;
        setHorseDirt(m.root, m.dirtK, this.horseWet(e.mudAt > 0 ? mudWet(e.mudAt) : 0));
        this.careLook(m, m.root, e, dirt);
        if (e.cart || m.root.userData.collar) setCollar(m.root, !!e.cart);   // (standing in a parked cart's shafts: cart.js)
        animateAnimal(m, dt, t, e, this.horseState(m, e, e.act, false, dt, vol, m.root));
        if (m.root.userData.hits && m.speed > 1.5 && this.game?.horse?.ours?.(e)) this.hooves(m, e, m.speed > 4.5 ? 2 : 1, scene, vol);
        if (m.root.userData.hits && m.speed > DUST_SPEED) this.dust(m, m.root, e, scene, x, z);
      } else animateAnimal(m, dt, t, e);
      m.root.visible = !(e.hurt > 0 && Math.floor(e.hurt * 20) % 2);   // (hurt: it blinks)
    } else if (m.kind === 'monster') {
      if (yaw !== null && (e.dir?.[0] || e.dir?.[1])) turnTo(m.root, yaw, dt);
      animateMonster(m, e, dt, t);
      if (MONSTERS[e.type].fly) y += 1.1 + Math.sin(t * 6 + x) * 0.15;
      // Hurt: it blinks
      m.root.visible = !(e.hurt > 0 && Math.floor(e.hurt * 20) % 2);
    }
    if (m.kind === 'person' && m.ikDrop) y += m.ikDrop;   // (the hips down to the lower foot: footIK)
    m.root.position.set(x, y, z);
    if (m.slopeOff) { m.root.position.x += m.slopeOff[0]; m.root.position.z += m.slopeOff[1]; }
    if (m.kind === 'person' && m.person) { if (!this.downFrame(m, m.person, scene, dt)) this.trFrame(m, m.person, dt); if (m.ik?.due !== undefined) this.armPass(m, e, m.person); }
  }
  // The arms' IK requests (plan F2): a wrist to a point of the world, left by whoever posed the body this frame in
  // m.ik.arm[i] = { at: world Vector3, pole: world direction or null, w: 0..1 } (i: 0 right, 1 left; ik.js armIK). Resolved
  // after everything else that moves the trunk (crouching, sitting, the gestures, the head, the way, the feet) and with the
  // root where it is drawn this frame: worked out in poseBones the hand would trail by as much as the body moved since.
  // Near only (further, the keyed gesture stays); not down or loose; riding, only the tool's arm (reinArms has the other).
  // A request lives one pose: whoever wants it again leaves it again
  // Before the arms, what a seat in a motor vehicle asks too (three/carpose3d.js): the head and the chest turned (ik.look, rad:
  // reversing, over the shoulder) and the right foot down on the pedal (ik.pedal, rad), added to this pose's bones
  armPass(m, e, P) {
    const ik = m.ik, q = ik.arm;
    // (a long gun in both hands: its place by the body, and both wrists to it; gunPlan)
    const gun = !!(m.gunQ && ik.due && this.gunPlan(m, e, P, q));
    if (!gun && m.gunPlaced && (ik.due || !m.gunQ)) gunLetGo(m);
    // (a hand on a wound, woundBones: the middle of the hurt bone as it is drawn now, a little to the front)
    const R = m.woundReq;
    if (R && R.w > 0 && ik.due && !q[R.i]) {
      R.a.getWorldPosition(R.at); R.b.getWorldPosition(WOUND_V);
      R.at.lerp(WOUND_V, 0.5);
      const yaw = m.root.rotation.y; R.at.x += Math.sin(yaw) * 0.05; R.at.z += Math.cos(yaw) * 0.05;
      q[R.i] = R;
    }
    if (ik.due && HUGS.has(e.emote?.k) && e.emote.to) this.embrace(m, e, P, q);
    if (ik.due && (ik.look || ik.pedal)) { if (P.head) P.head.rotation.y += ik.look * 0.65; if (P.torso) P.torso.rotation.y += ik.look * 0.35; const F = P.r?.bones?.footR; if (F) F.rotation.x += ik.pedal; }
    ik.look = ik.pedal = 0;
    if (ik.due && q) for (let i = 0; i < 2; i++) { const r = q[i]; if (r?.at && !(e.mount && i !== P.toolArm)) armIK(P, i, r.at, r.pole || null, r.w ?? 1); }
    if (ik.due && e.climb && m.climbHand > 0) climbHands(P, e.climb, m.climbHand);
    if (gun) { this.gunHands(m, P); this.gunPlace(m); }
    else if (ik.due && m.twoW > 0 && m.two && this.bothFree(m, e)) m.twoPlaced = toolHands(m, P, m.two);
    if (q) q[0] = q[1] = null;
    if (R) R.w = 0;   // (asked again by the next pose)
    ik.due = undefined;
  }

  // Round somebody (the kiss and the hug, couple.js): both palms on the other's back as it is drawn, whatever the height of each. A hug, or
  // a kiss between two as tall: the left arm over their shoulder, the right one round the waist, so the two of them interlock. In a kiss the
  // shorter one's two hands go up behind the shoulders and the taller one's to the waist
  embrace(m, e, P, q) {
    const o = this.models.get(e.emote.to)?.person, w = m.emLast?.a === e.emote ? m.emLast.w : 0;
    if (!o?.torso || !(w > 0)) return;
    const yaw = m.root.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), c = o.torso.getWorldPosition(WOUND_V), n = (o.r?.bones?.neck || o.head).getWorldPosition(STEP_V).y, hip = o.root ? o.root.getWorldPosition(STEP_W).y + (n - o.root.getWorldPosition(STEP_W).y) * 0.77 : c.y, dh = e.emote.aim || 0, kiss = e.emote.k === 'kiss' && Math.abs(dh) > 0.05;
    for (let i = 0; i < 2; i++) {
      if (q[i]) continue;
      const R = (m.hugReq ||= [0, 1].map(() => ({ at: new THREE.Vector3(), pole: new THREE.Vector3(), w: 0 })))[i], s = i === 0 ? -1 : 1, up = kiss ? dh > 0 : i === 1;   // (s: which side of this body, + its left)
      const side = s * (kiss ? 0.09 : up ? 0.03 : 0.05), back = up ? 0.15 : 0.16;
      R.at.set(c.x + fx * back + fz * side, up ? n - 0.15 : hip, c.z + fz * back - fx * side);
      R.pole.set(fz * s, up ? 0.15 : -0.5, -fx * s);
      R.w = w; q[i] = R;
    }
  }

  // Are both hands free for a big tool's stroke (three/toolpose3d.js)? Not riding, afloat, seated, on the ground or with the arms full,
  // nor from one's own eyes (engine.js draws the tool then)
  bothFree(m, e) { return !((m === this.player && this.view.first) || e.mount || e.boat || e.aboard || e.swim || m.swimK > 0.5 || e.pose || e.down || e.climbing || e.pushing || e.carrying || e.armsBusy || e.vault || e.climb || m.rag || m.guardK > 0.3); }

  // A long gun in both hands (firearms.js pose; plan of the user's play test, 2026-12-24: «no sujeta bien el arma»): the gun
  // is placed by the body and both wrists go to it (armIK), never the other way round. Low (aim 0): the butt under the
  // shoulder, the muzzle down and across, ahead of the left foot, both hands on it. At the shoulder (aim 1): the butt in the
  // pocket inside the right shoulder, the barrel along the aim (pitch), the trunk turned a little (bladed, the left shoulder
  // forward), the head back to the line and its cheek down on the stock; a shot kicks it back and up, and the trunk with it.
  // The rifle's bolt worked after a shot: the right hand goes up to its knob and back. Loading (rk): the gun before the
  // chest, turned so its port faces the right hand, held by the left one, and the right one going to the pouch at the right
  // hip and back to the port each round (phase); the shotgun broken open. Not riding, in a boat, swimming, sitting, on the
  // ground, climbing, vaulting, with the arms full or a gesture on. q: the arms' requests (armPass). False: not now
  gunPlan(m, e, P, q) {
    const Q = m.gunQ, gun = m.hand?.children[0];
    if (!gun?.userData.grip || this.fpGun(m) || e.mount || e.boat || e.aboard || e.swim || m.swimK > 0.5 || e.pose || e.down || e.climbing || e.pushing || e.carrying || e.armsBusy || e.vault || e.climb || m.rag || (e.emote?.k && e.emote.k !== 'bite') || m.guardK > 0.3 || !P.r?.bones?.handL) return false;
    const W = GW, k = Q.aim * (1 - Q.rk), rk = Q.rk, kick = Q.kick, pitch = Q.pitch * k;
    P.root.updateWorldMatrix(true, false);
    const E = P.root.matrixWorld.elements, f = W.f.set(E[8], 0, E[10]).normalize(), l = W.l.set(E[0], 0, E[2]).normalize(), up = W.u.set(0, 1, 0);
    // (the stance: bladed and the head to the line at the shoulder; the trunk back with the kick, and with the aim up or down)
    // (the turn shared by the spine and the chest, as bendTrunk shares a bend; the neck and the head turn back to the line)
    const sp = P.r.bones.spine, nk = P.r.bones.neck, bl = GUN_POSE.bladeLow + (GUN_POSE.blade - GUN_POSE.bladeLow) * k;
    if (sp) { sp.rotation.y += bl * 0.5; P.torso.rotation.y += bl * 0.5; } else P.torso.rotation.y += bl;
    P.torso.rotation.x -= GUN_POSE.lean * pitch + GUN_POSE.kickLean * kick;
    if (nk) nk.rotation.y -= bl * 0.5;
    if (P.head) { P.head.rotation.y -= bl * (nk ? 0.5 : 1); P.head.rotation.z += GUN_POSE.cheek * k; P.head.rotation.x += GUN_POSE.nod * k - pitch * 0.55; }
    const S = P.arms[0].getWorldPosition(W.s);
    // (the gun's line: low, down and across; at the shoulder, along the aim, kicked up; loading, a little up and across)
    const aim = W.a.copy(f).multiplyScalar(Math.cos(pitch + GUN_POSE.kickUp * kick)).addScaledVector(up, Math.sin(pitch + GUN_POSE.kickUp * kick));
    const low = W.b.copy(f).multiplyScalar(Math.cos(GUN_POSE.lowYaw)).addScaledVector(l, Math.sin(GUN_POSE.lowYaw)).multiplyScalar(Math.cos(GUN_POSE.lowDown)).addScaledVector(up, -Math.sin(GUN_POSE.lowDown));
    const load = W.c.copy(f).multiplyScalar(Math.cos(GUN_POSE.loadYaw)).addScaledVector(l, Math.sin(GUN_POSE.loadYaw)).multiplyScalar(Math.cos(GUN_POSE.loadUp)).addScaledVector(up, Math.sin(GUN_POSE.loadUp));
    const kl = Q.aim, ax = W.y.copy(low).multiplyScalar(1 - kl).addScaledVector(aim, kl).multiplyScalar(1 - rk).addScaledVector(load, rk).normalize();
    // (its top: up, square to the line; loading, rolled to the left so the port is up to the right hand)
    const top = W.z.copy(up).addScaledVector(ax, -up.dot(ax)).normalize(), side = W.x.crossVectors(ax, top);
    const roll = GUN_POSE.loadRoll * rk;
    if (roll) top.multiplyScalar(Math.cos(roll)).addScaledVector(side, Math.sin(roll)).normalize();
    // (the butt: in the shoulder's pocket at the shoulder, kicked back; low, under the shoulder; loading, before the chest)
    const bA = W.o.copy(S).addScaledVector(l, GUN_POSE.pocket[0]).addScaledVector(f, GUN_POSE.pocket[1]).addScaledVector(up, GUN_POSE.pocket[2]).addScaledVector(ax, -GUN_POSE.kickBack * kick);
    const bL = W.w.copy(S).addScaledVector(l, GUN_POSE.under[0]).addScaledVector(f, GUN_POSE.under[1]).addScaledVector(up, GUN_POSE.under[2]);
    const bR = W.t.copy(S).addScaledVector(l, GUN_POSE.chest[0]).addScaledVector(f, GUN_POSE.chest[1]).addScaledVector(up, GUN_POSE.chest[2]);
    const butt = bL.multiplyScalar(1 - kl).addScaledVector(bA, kl).multiplyScalar(1 - rk).addScaledVector(bR, rk);
    // (the gun's frame: +y the line, -z the top, mirrored in x as the tools are, so the bolt is on the right; its origin the
    // grip, -BUTT up the line from the butt's end)
    const X = W.v.crossVectors(top, ax), Z = W.n.copy(top).negate(), o = butt.addScaledVector(ax, -BUTT).addScaledVector(top, PAD_Z);
    const Mg = (m.gunM ||= new THREE.Matrix4()).makeBasis(X, ax, Z);
    Mg.scale(GUN_MIRROR).setPosition(o);
    gunParts(gun, Q.bolt, Q.open);
    // (the hands: the right palm on the wrist of the stock, or at the bolt's knob while it is worked, or loading from the
    // pouch to the port; the left under the fore-end. The wrists a hand's length back along each forearm)
    const G = gun.userData.grip, R = (m.gunIK ||= [{ at: new THREE.Vector3(), pole: new THREE.Vector3(), palm: new THREE.Vector3(), w: 1 }, { at: new THREE.Vector3(), pole: new THREE.Vector3(), palm: new THREE.Vector3(), w: 1 }]);
    const rp = gunPoint(gun, G.r, 0, R[0].at).applyMatrix4(Mg);
    if (Q.bolt > 0 && rk < 1) rp.lerp(gunPoint(gun, G.bolt, 0, W.p).applyMatrix4(Mg), Q.bolt * (1 - rk));
    if (rk > 0) {
      const port = gunPoint(gun, G.port, Q.open, W.p).applyMatrix4(Mg), ph = Q.phase < 0 ? 0 : Q.phase, go = ph < 0.4 ? smoothstep(0, 0.4, ph) : ph < 0.55 ? 1 : 1 - smoothstep(0.55, 1, ph);
      const pouch = W.q.copy(S).addScaledVector(l, GUN_POSE.pouch[0]).addScaledVector(f, GUN_POSE.pouch[1]).addScaledVector(up, GUN_POSE.pouch[2]);
      port.lerp(pouch, go);
      rp.lerp(port, rk);
    }
    R[0].palm.copy(rp);
    const fr = W.p.copy(f).multiplyScalar(GUN_POSE.foreR[0]).addScaledVector(up, GUN_POSE.foreR[1]).addScaledVector(l, GUN_POSE.foreR[2]).normalize();
    rp.addScaledVector(fr, -GUN_POSE.palm);
    R[0].pole.copy(l).multiplyScalar(-1).addScaledVector(up, -0.7).addScaledVector(f, -0.3);
    const lp = gunPoint(gun, G.l, Q.open, R[1].at).applyMatrix4(Mg);
    R[1].palm.copy(lp);
    const fl = W.p.copy(ax).multiplyScalar(GUN_POSE.foreL[0]).addScaledVector(up, GUN_POSE.foreL[1]).addScaledVector(l, GUN_POSE.foreL[2]).normalize();
    lp.addScaledVector(fl, -GUN_POSE.palm);
    R[1].pole.copy(l).multiplyScalar(0.25).addScaledVector(up, -1);
    q[0] = R[0]; q[1] = R[1];
    m.toolIdle = false;
    return true;
  }
  // The hands closed on the gun (gunPlan's palms): the left one turned palm up under the fore-end, then each wrist moved by
  // as much as its palm (where a tool sits in the hand, the hand's group) missed, and the arm solved again
  gunHands(m, P) {
    const B = P.r.bones, R = m.gunIK;
    if (B.handL) B.handL.rotation.y += GUN_POSE.twistL;
    for (let i = 0; i < 2; i++) {
      const H = i ? B.handL : B.handR;
      if (!H) continue;
      H.updateWorldMatrix(true, false);
      const miss = H.localToWorld(GW.p.copy(PALM)).sub(R[i].palm);
      if (miss.lengthSq() < 1e-4) continue;
      armIK(P, i, GW.q.copy(R[i].at).sub(miss), R[i].pole, 1);
    }
  }
  // The gun where gunPlan put it, whatever the hand reached: the hand's group turned against the hand (m.gunM)
  gunPlace(m) {
    const h = m.hand, par = h.parent;
    if (!par || !m.gunM) return;
    par.updateWorldMatrix(true, false);
    GW.m.copy(par.matrixWorld).invert().multiply(m.gunM).decompose(h.position, h.quaternion, h.scale);
    m.gunPlaced = true;
  }

  // ---------- on the ground, the body loose (src/down.js, three/ragdoll.js) ----------
  // Before this frame's pose (the bones are still as last drawn): a new fall starts from them; the end of one, getting up
  downStart(m, e, scene, x, z) {
    const D = e.down, R = m.rag;
    if (D && D.seq !== m.downSeq) {
      m.downSeq = D.seq;
      const ground = (gx, gz) => this.view.groundY(scene, gx, gz);
      const v = D.v || [0, 0, 0], r = new Ragdoll(m.person, ground, [v[0], v[1], v[2]], D.hit ? { node: D.hit, v: D.hv ? [D.hv[0], D.hv[1], D.hv[2]] : [v[0] * 1.5, v[1], v[2] * 1.5] } : null, (gx, gz) => scene.collidersNear?.(gx, gz));
      if (r.ok && R?.ok) { r.q0 = R.q0; r.p0 = R.p0; }   // (down again while down: the game's own pose is still the one of before)
      m.rag = r.ok ? r : null;
      if (m.tr) m.tr.on = false;
      m.bodyF = null;
      return;
    }
    R?.restore();
    if (!D && R && !R.up) {
      if (Math.hypot(R.hip.x - x, R.hip.z - z) > 8) { m.rag = null; return; }   // (somewhere else now: come back, or a teleport)
      R.rise(RISE_S);
    }
  }
  // After this frame's pose: the fall (the hips' place is where the root goes) or getting up; true while it draws
  downFrame(m, P, scene, dt) {
    const R = m.rag;
    if (!R) return false;
    if (R.up) {
      if (R.rising(dt)) { m.bodyF = null; return true; }
      m.rag = null;
      return false;
    }
    const h = R.hip;
    m.root.position.set(h.x, this.view.groundY(scene, h.x, h.z), h.z);
    R.step(dt);
    R.apply();
    m.bodyF = null;
    return true;
  }

  // ---------- into a pose and out of it (posemotion.js) ----------
  // From the body as it was last drawn (m.bodyF: its frame, the feet's origin, in the world) to the body as the new pose (or
  // standing) puts it, over poseDur: the hip goes from one place to the other and the body turns about it, so sitting down
  // lowers it onto the seat and lying down tips it back. Lying down, first down onto the hip, then back; getting up, first up
  // onto the hip, then to the feet. The bones go from how they were to how they are, with a gesture of the way on top
  trStart(m, P, from, to, duck = false, veh = null, hang = false) {
    const tr = (m.tr ||= { from: new THREE.Matrix4(), bones: [] });
    // (a way started while another still runs goes on moving: not from a standstill, plan T2.2)
    const k0 = tr.on ? 0.12 : 0;
    tr.last ||= new THREE.Vector3();
    tr.from.copy(m.bodyF); tr.car = null; tr.k = k0; tr.dur = veh ? VEH_S[veh] ?? 0.7 : poseDur(from, to, duck); tr.fromK = from; tr.toK = to; tr.duck = duck; tr.veh = veh; tr.kb = k0;
    tr.lieTo = LYING.has(to) && !LYING.has(from); tr.lieFrom = LYING.has(from) && !LYING.has(to);
    // (down from standing: the hip falls onto the seat and settles; up to standing: a moment's lean before the hip rises)
    tr.down = !veh && !from && !!to; tr.up = !veh && !!from && !to;
    // (to or from lying: the feet kept over the floor while the trunk comes up or goes back, trFrame; on the floor and in a
    // tent the legs would go into it, by a bed's foot under it. Onto a seat and up off it too: the legs bend and straighten
    // faster than the hip moves, and a foot went 12 cm into the floor halfway up from a chair. Not a seat with the legs
    // hanging below the standing floor, hang: a jetty's edge; kept over the deck they lifted the body 0.4 m)
    tr.guard = tr.lieTo || tr.lieFrom || ((!veh || veh === 'car') && !hang && (!from || !to));
    // (up off the floor, lying or sitting: sit up, the knees drawn in, the weight forward over the feet into a squat, then
    // up; the hip forward onto the feet, rest.js stand. And into a bed and out of it: by its edge, sitting there facing
    // out with the feet on the floor, then lying back or standing up as off a chair. trFrame, trBones)
    tr.rise = !veh && !duck && !to && (from === 'floorLie' || from === 'floorSit');
    tr.bed = !veh && !duck && (tr.lieTo ? to === 'lie' : tr.lieFrom ? from === 'lie' : false) && !(tr.lieTo ? from : to);
    tr.first = true; tr.dPrev = undefined; tr.side = 1; tr.sounded = false; tr.bedSure = false;
    // (sitting on the floor to lying and back: the hip stays, rest.js floor; the trunk hinges, the legs stay flat)
    tr.floorPair = (from === 'floorSit' || from === 'floorLie') && (to === 'floorSit' || to === 'floorLie');
    tr.on = true;
    // (the bones as they were drawn: what they come from)
    const b = tr.bones; b.length = 0;
    for (const o of trBonesOf(P)) b.push(o.rotation.x, o.rotation.y, o.rotation.z);
    tr.bodyY = P.body?.position.y ?? 0; tr.bodyX = P.body?.position.x ?? 0; tr.bodyZ = P.body?.position.z ?? 0;
    // (where the ankles were drawn: the feet go from there to the floor by the standing end, plantFeet)
    const B = P.r?.bones;
    tr.ank = (tr.rise || tr.bed) && B?.footR && B.footL ? [B.footR.getWorldPosition(tr.ank?.[0] || new THREE.Vector3()), B.footL.getWorldPosition(tr.ank?.[1] || new THREE.Vector3())] : null;
  }
  // The feet on the floor by the standing end (tr.rise, tr.bed), the knees as they come by the hip (ik.js legIK): up off the
  // floor, drawn in from where they lay along it and planted; out of a bed, swung down off it onto the floor beside it and
  // planted there for sitting on its edge and standing up; into one, planted till sitting on the edge, then let go up onto
  // it. By a weight over the bones as posed, w; the standing ankles a hip's width apart, an ankle's height up
  plantFeet(m, P, tr, k, th, live) {
    const e = live.elements, sc = TR.s.y * (P.kid ? KID_REF : 1);
    let w, a;
    if (tr.rise) { w = up(k, 0, 0.1) * (1 - up(k, 0.85, 1)); a = up(k, 0.05, 0.4); }
    else if (tr.lieFrom) { w = up(k, 0.08, 0.28) * (1 - up(k, 0.88, 1)); a = up(k, 0.12, 0.48); }
    else { w = up(k, 0.2, 0.38) * (1 - up(k, 0.5, 0.72)); a = 1; }   // (into a bed from where one stood, the feet come with the body till it sits)
    if (!(w > 0.001) || (tr.bed && !tr.edge)) return;
    // (the standing end's feet; by a bed, those of sitting on its edge facing out: bedWay)
    let ox, oy, oz, fx, fz;
    if (tr.bed) { ox = tr.edge.x; oy = tr.edge.y; oz = tr.edge.z; fx = Math.sin(tr.out); fz = Math.cos(tr.out); }
    else { ox = e[12]; oy = e[13]; oz = e[14]; const f = Math.hypot(e[8], e[10]) || 1; fx = e[8] / f; fz = e[10] / f; }
    const lx = fz, lz = -fx, B = P.r.bones;   // (the person's left)
    for (let i = 0; i < 2; i++) {
      const s = (i ? 1 : -1) * PLANT.side * sc, F = TR.s2.set(ox + lx * s + fx * PLANT.fwd * sc, oy + PLANT.ankle * sc, oz + lz * s + fz * PLANT.fwd * sc);
      const T = TR.t.copy(tr.ank[i]).lerp(F, a);
      if (tr.bed && tr.lieFrom) T.y += PLANT.arc * sc * Math.sin(Math.PI * a);   // (over the mattress's edge)
      const L = P.legs[i], Sh = P.shins[i], Ft = i ? B.footL : B.footR, was = [L.rotation.x, L.rotation.y, L.rotation.z, Sh.rotation.x, Ft.rotation.x];
      if (!legIK(P, i, pelvisPoint(P, T, TR.t), th)) continue;
      if (w < 1) { L.rotation.set(was[0] + (L.rotation.x - was[0]) * w, was[1] + (L.rotation.y - was[1]) * w, was[2] + (L.rotation.z - was[2]) * w); Sh.rotation.x = was[3] + (Sh.rotation.x - was[3]) * w; Ft.rotation.x = was[4] + (Ft.rotation.x - was[4]) * w; }
    }
  }
  trBones(m, P) {
    const tr = m.tr;
    if (!tr?.on) return;
    const k = Math.min(1, tr.k), w = ease(k), bump = Math.sin(Math.PI * k), b = tr.bones;
    tr.kb = k;   // (where the bones were put: the floor's pair pitches by it, trFrame, so legs and pitch never part by a frame)
    let i = 0;
    for (const o of trBonesOf(P)) { if (i >= b.length) break; o.rotation.x = b[i] + (o.rotation.x - b[i]) * w; o.rotation.y = b[i + 1] + (o.rotation.y - b[i + 1]) * w; o.rotation.z = b[i + 2] + (o.rotation.z - b[i + 2]) * w; i += 3; }
    if (P.body) { const q = P.body.position; q.set(tr.bodyX + (q.x - tr.bodyX) * w, tr.bodyY + (q.y - tr.bodyY) * w, tr.bodyZ + (q.z - tr.bodyZ) * w); }
    // (sat down: the trunk gives a little as the hip lands, plan T2.4; trFrame drops the hip with it)
    if (tr.down && !tr.lieTo) { const u = Math.min(1, Math.max(0, (k - 0.85) / 0.15)); if (P.torso) P.torso.rotation.x -= 0.10 * Math.sin(Math.PI * u); }
    // (the gesture of the way: lying down or getting up from lying, through sitting, the knees up; to or from a seat, leaning
    // forward over the feet with the hands out; to or from the floor, deep down on the knees)
    const lie = tr.lieTo || tr.lieFrom, floor = tr.fromK === 'floorSit' || tr.toK === 'floorSit', A = P.arms || [];
    // (the floor's sit ⇄ lie: the thighs' blend and the pitch share one weight, so they always add up to flat on the ground;
    // on top, the back rounds, the chin to the chest, down onto the elbows and up off them)
    if (tr.floorPair) { if (P.torso) P.torso.rotation.x += 0.3 * bump; if (P.head) P.head.rotation.x += 0.3 * bump; for (const a of A) a.rotation.x += 0.45 * bump; for (const f of P.fore || []) f.rotation.x -= 1.0 * bump; }
    else if (tr.rise) {
      // (up off the floor: the knees drawn in to a squat (set, not added: from sitting they were bent already), the trunk
      // sitting up off the floor, then well forward over the feet with the hands out to the knees, then up)
      const knee = up(k, 0.05, 0.35) * (1 - up(k, 0.62, 1)), lean = 0.85 * up(k, 0.25, 0.5) * (1 - up(k, 0.62, 0.98)), sitUp = tr.fromK === 'floorLie' ? 0.3 * Math.sin(Math.PI * up(k, 0, 0.35)) : 0;
      for (const l of P.legs) l.rotation.x += (-1.9 - l.rotation.x) * knee;
      for (const sh of P.shins || []) sh.rotation.x += (2.1 - sh.rotation.x) * knee;
      bendTrunk(P, lean + sitUp, false);
      if (P.head) P.head.rotation.x -= 0.45 * lean;
      for (const a of A) a.rotation.x -= 0.8 * lean; for (const f of P.fore || []) f.rotation.x -= 0.4 * lean;
    }
    else if (tr.bed) {
      // (by the bed's edge: sitting on it, the thighs out level and the shins down, between lying and standing (trFrame);
      // standing up off it leaning forward as off a chair, lying back with a hand behind)
      // (into it: from the edge the legs swing up onto it straight, the thighs still forward, and only then lie back)
      const seat = tr.lieFrom ? up(k, 0.12, 0.45) * (1 - up(k, 0.66, 0.95)) : up(k, 0.05, 0.34) * (1 - up(k, 0.66, 1)), knee = tr.lieFrom ? seat : seat * (1 - 0.9 * up(k, 0.5, 0.66));
      for (const l of P.legs) l.rotation.x += (-1.45 - l.rotation.x) * seat;
      for (const sh of P.shins || []) sh.rotation.x += (1.45 - sh.rotation.x) * knee;
      const stand = tr.lieFrom ? Math.sin(Math.PI * up(k, 0.62, 1)) : Math.sin(Math.PI * up(k, 0, 0.38));
      if (P.torso) P.torso.rotation.x += 0.42 * stand; if (P.head) P.head.rotation.x -= 0.2 * stand; for (const a of A) a.rotation.x -= 0.45 * stand;
    }
    else if (lie) { for (const l of P.legs) l.rotation.x -= 1.25 * bump; for (const s of P.shins || []) s.rotation.x += 1.5 * bump; if (P.torso) P.torso.rotation.x += 0.25 * bump; for (const a of A) a.rotation.x -= 0.35 * bump; }
    else if (floor) { for (const l of P.legs) l.rotation.x -= 0.5 * bump; for (const s of P.shins || []) s.rotation.x += 0.9 * bump; if (P.torso) P.torso.rotation.x += 0.45 * bump; if (A[1]) A[1].rotation.x += 0.4 * bump; }
    else if (!tr.veh) { if (P.torso) P.torso.rotation.x += 0.42 * bump; if (P.head) P.head.rotation.x -= 0.2 * bump; for (const a of A) a.rotation.x -= 0.45 * bump; }
    // (a motor vehicle's door: ducking under its frame, the inner leg in first and the other after it, a hand up to the roof;
    // out, the same backwards. u: how far in)
    if (tr.veh === 'car') {
      const u = tr.toK ? k : 1 - k, i = tr.leg ?? 0, j = 1 - i, duck = Math.sin(Math.PI * Math.min(1, u / 0.8)), a = Math.sin(Math.PI * Math.min(1, u / 0.6)), b = Math.sin(Math.PI * Math.min(1, Math.max(0, (u - 0.3) / 0.7)));
      if (P.legs[i]) P.legs[i].rotation.x -= 0.9 * a; if (P.shins?.[i]) P.shins[i].rotation.x += 0.9 * a;
      if (P.legs[j]) P.legs[j].rotation.x -= 0.6 * b; if (P.shins?.[j]) P.shins[j].rotation.x += 0.7 * b;
      if (P.torso) P.torso.rotation.x += 0.45 * duck; if (P.head) P.head.rotation.x += 0.15 * duck;
      if (A[j]) A[j].rotation.x -= 1.1 * duck;
    }
    // (a horse: the far leg swung up over the saddle, the hands on it, leaning in; a boat or a cart: a step up or down)
    else if (tr.veh === 'horse') { if (P.legs[0]) { P.legs[0].rotation.x -= 1.25 * bump; P.legs[0].rotation.z += 0.75 * bump; } if (P.shins?.[0]) P.shins[0].rotation.x += 0.9 * bump; for (const a of A) a.rotation.x -= 0.9 * bump; if (P.torso) P.torso.rotation.x += 0.35 * bump; }
    else if (tr.veh) { if (P.legs[1]) P.legs[1].rotation.x -= 0.95 * bump; if (P.shins?.[1]) P.shins[1].rotation.x += 1.3 * bump; if (P.torso) P.torso.rotation.x += 0.3 * bump; for (const a of A) a.rotation.x -= 0.4 * bump; }
    // (through a tent's mouth: bent low while the hip goes in or out under its canvas, trFrame's wh)
    if (tr.duck && lie) {
      const d = Math.sin(Math.PI * Math.min(1, Math.max(0, tr.lieTo ? k / 0.6 : (k - 0.3) / 0.7)));
      if (P.torso) P.torso.rotation.x += 0.75 * d; if (P.head) P.head.rotation.x -= 0.3 * d;
      for (const l of P.legs) l.rotation.x -= 0.35 * d; for (const sh of P.shins || []) sh.rotation.x += 0.5 * d;
    }
  }
  // A way into a vehicle's seat, out of it or from one seat to another (car, was: [vehicle id, seat] of the new pose and the one
  // before): the body it comes from kept in the vehicle's frame (tr.fromL), so trFrame puts it back with the vehicle as it is drawn
  // each frame: at 25 m/s a body kept where it was in the world would be left 15 m behind in 0.6 s. Another seat of the same one
  // takes SHUFFLE_S. Without the vehicle's model here (the world server, one not drawn yet), as before
  trCar(m, car, was) {
    const tr = m.tr, id = car?.[0] || was?.[0], c = id && this.view.vehicles3d?.models.get(id);
    tr.car = null; tr.leg = undefined;
    if (!c) return;
    c.updateMatrix();
    tr.car = id; (tr.fromL ||= new THREE.Matrix4()).copy(c.matrix).invert().multiply(tr.from);
    if (car && was && car[0] === was[0]) tr.dur = SHUFFLE_S;
    // (through its door: the leg nearer the middle goes in first and comes out last; a seat on its left (+x), the right leg)
    tr.leg = (c.userData.seats?.[(car || was)[1]]?.x ?? 1) > 0 ? 0 : 1;
  }
  // On the floor on a slope (pose): the ground under the two ends of the body (lying: the head and the heels; sitting: the
  // hip and the heels), as a pitch d (rad, + the heels higher) and how much higher than the ground at the root (x, z) that
  // line is there, dy. Kept till the pose or the place changes; null on a step (a terrace's edge, a dug hole)
  floorSlope(m, scene, x, z, pz) {
    const key = x + ',' + z + ',' + pz.kind + ',' + pz.yaw;
    if (m.slopeKey === key) return m.slope;
    const P = m.person, kid = P.kid ? KID_REF : 1, lie = pz.kind === 'floorLie', a = lie ? LIE_LEN * kid : 0.1 * kid, b = lie ? P.height - LIE_LEN * kid : 0.75 * kid;
    const fx = Math.sin(pz.yaw || 0), fz = Math.cos(pz.yaw || 0), G = this.view;
    const g0 = G.groundY(scene, x, z), ga = G.groundY(scene, x - fx * a, z - fz * a), gb = G.groundY(scene, x + fx * b, z + fz * b), dg = gb - ga;
    // (and across it, its side (fz, -fx) at w each way at the middle of the body: roll r, + that side higher)
    const w = 0.22 * kid, c = (b - a) / 2, gs = G.groundY(scene, x + fx * c + fz * w, z + fz * c - fx * w), gn = G.groundY(scene, x + fx * c - fz * w, z + fz * c + fx * w), dr = gs - gn;
    m.slopeKey = key;
    return (m.slope = Math.abs(dg) > 0.35 ? null : { d: Math.max(-0.3, Math.min(0.3, Math.atan2(dg, a + b))), r: Math.abs(dr) > 0.25 ? 0 : Math.max(-0.3, Math.min(0.3, Math.atan2(dr, 2 * w))), dy: ga + dg * a / (a + b) - g0, fx, fz });
  }
  // Into a bed or out of it by its edge (tr.bed): between lying (L) and standing (S), sitting on the bed's side facing out,
  // the hip at a seat's height over the floor (no higher than lying) with the feet on it. Out: up and round onto the edge by
  // half the way, a moment there, then up as off a chair; in, the other way. The hip in TR.p0 (the ends' hips in TR.p0 and
  // TR.p1); returns the pitch and the heading
  bedWay(tr, k, A, B, P, live) {
    const cl = v => Math.min(1, Math.max(0, v)), L = tr.lieFrom ? A : B, Lp = tr.lieFrom ? TR.p0 : TR.p1, Sp = tr.lieFrom ? TR.p1 : TR.p0;
    const ground = (tr.lieFrom ? live : tr.from).elements[13], sc = TR.s.y * (P.kid ? KID_REF : 1);
    // (another player's live end where their messages say it goes, not where it is drawn on its way there: at 60 fps their
    // first frame out of bed was still on it, no side was known and they got up without sitting on its edge. tr.goal, pose)
    const gx = tr.goal?.[0] || 0, gz = tr.goal?.[1] || 0, sx = tr.lieFrom ? gx : 0, sz = tr.lieFrom ? gz : 0, lx = tr.lieFrom ? 0 : gx, lz = tr.lieFrom ? 0 : gz;
    // (out of the bed towards the standing end, across it: its length along L's heading)
    const fx = Math.sin(L.ps), fz = Math.cos(L.ps);
    let vx = Sp.x + sx - Lp.x - lx, vz = Sp.z + sz - Lp.z - lz;
    const va = vx * fx + vz * fz; vx -= va * fx; vz -= va * fz;
    const n = Math.hypot(vx, vz);
    // (standing along the bed's own line (a neighbour up where the bed's spot is, the player back at its foot or head): no
    // side known, and one guessed may be a wall's. Decided once, on the way's first frame: the plain way, in place)
    if (!tr.bedSure) { if (n < BED_ALONG) { tr.bed = false; return null; } tr.bedSure = true; }
    const ox = vx / Math.max(n, 1e-6), oz = vz / Math.max(n, 1e-6), out = Math.min(n, BED_EDGE * sc), al = Math.max(-0.15, Math.min(0.15, va));
    const E = TR.v.set(Lp.x + lx + ox * out + fx * al, Math.min(Lp.y, ground + BED_SEAT * sc), Lp.z + lz + oz * out + fz * al), eps = Math.atan2(ox, oz);
    // (where the feet go down beside it, facing out: plantFeet)
    (tr.edge ||= new THREE.Vector3()).set(E.x + ox * BED_FEET * sc, ground, E.z + oz * BED_FEET * sc); tr.out = eps;
    const S = tr.lieFrom ? B : A, k1 = tr.lieFrom ? 0.5 : 0.38, k2 = tr.lieFrom ? 0.62 : 0.5;
    let th, ps, from, to, w, wv;
    if (k < k1) {
      const u = k / k1;
      if (tr.lieFrom) { const wp = ease(cl(u / 0.7)), wy = ease(cl((u - 0.2) / 0.8)); th = L.th * (1 - wp); ps = L.ps + wrapPi(eps - L.ps) * wy; from = Lp; to = E; w = wv = ease(u); }
      else { const wy = ease(u); th = S.th * (1 - wy); ps = S.ps + wrapPi(eps - S.ps) * wy; from = Sp; to = E; w = wy; wv = Math.pow(Math.min(1, u / 0.85), 1.6); }
    } else if (k < k2) { th = 0; ps = eps; from = to = E; w = wv = 0; }
    else {
      const u = (k - k2) / (1 - k2);
      if (tr.lieFrom) { const wy = ease(u); th = S.th * wy; ps = eps + wrapPi(S.ps - eps) * wy; from = E; to = Sp; w = wv = ease(cl((u - 0.15) / 0.85)); }
      else { const wy = ease(cl(u / 0.6)), wp = ease(cl((u - 0.35) / 0.65)); th = L.th * wp; ps = eps + wrapPi(L.ps - eps) * wy; from = E; to = Lp; w = wv = ease(u); }
    }
    const x = from.x + (to.x - from.x) * w, y = from.y + (to.y - from.y) * wv, z = from.z + (to.z - from.z) * w;
    TR.p0.set(x, y, z);
    return { th, ps };
  }
  trFrame(m, P, dt) {
    m.root.updateMatrix(); P.root.updateMatrix(); P.r.root.updateMatrix();
    const live = TR.live.multiplyMatrices(m.root.matrix, P.root.matrix).multiply(P.r.root.matrix);
    const tr = m.tr;
    if (tr?.on) {
      // (in a vehicle's frame, trCar: where the body came from, with the vehicle as drawn now)
      if (tr.car) { const c = this.view.vehicles3d?.models.get(tr.car); if (c) { c.updateMatrix(); tr.from.multiplyMatrices(c.matrix, tr.fromL); } else tr.car = null; }
      tr.k += dt / tr.dur;
      // (the thud as the body touches the seat, the bed or the floor: the player's only, rest.js thud)
      if (!tr.sounded && tr.toK && !tr.veh && tr.k >= 0.85) { tr.sounded = true; if (m === this.player) this.game?.rest?.thud?.(); }
      const hy = P.hipY || 0.9;
      TR.p0.set(0, hy, 0).applyMatrix4(tr.from); TR.p1.set(0, hy, 0).applyMatrix4(live);
      // (far apart at the start, it was not a pose: a teleport, a death, coming into sight; nothing in between. Later, only a
      // target that jumps between two frames (a /tp, a door into another scene): one that moves off (a remote player
      // arriving, the player walking away) is followed, not snapped to)
      const far = (tr.first ? TR.p0 : tr.last).distanceTo(TR.p1) > 3; tr.first = false; tr.last.copy(TR.p1);
      if (tr.k >= 1 || far) tr.on = false;
      else {
        const k = tr.k, cl = v => Math.min(1, Math.max(0, v));
        // (the weights of the heading wy, the pitch wp and the hip wh, plan T2.1: lying down, first turn on the feet, down
        // onto the hip, then back; getting up, up off the back onto the hip, then up, the turn last. The floor's pair: one,
        // with the bones (tr.kb). Getting up from a seat: the hip waits a moment, the trunk leaning first)
        let wy, wp, wh;
        if (tr.floorPair) wy = wp = wh = ease(tr.kb);
        // (up off the floor: sat up by 0.3 of the way; the hip forward over the feet from 0.35, its height below, riseY)
        else if (tr.rise) { wp = tr.fromK === 'floorLie' ? ease(cl(k / 0.3)) : ease(k); wy = ease(k); wh = ease(cl((k - 0.35) / 0.6)); }
        else if (tr.lieTo) { wy = ease(cl(k / 0.4)); wh = ease(cl(k / 0.6)); wp = ease(cl((k - 0.35) / 0.65)); }
        else if (tr.lieFrom) { wp = ease(cl(k / 0.6)); wh = ease(cl((k - 0.3) / 0.7)); wy = ease(cl((k - 0.5) / 0.5)); }
        else { wy = wp = ease(k); wh = tr.up ? ease(cl((k - 0.15) / 0.85)) : wy; }
        // (going down, the hip's height falls as weight does, faster till it lands (k^1.6, landing at 0.85 of its part of
        // the way), then sinks 2 cm and comes back: plan T2.4)
        const kh = tr.lieTo ? cl(k / 0.6) : k, wv = tr.down ? Math.pow(Math.min(1, kh / 0.85), 1.6) : wh;
        tr.from.decompose(TR.v, TR.q0, TR.s); live.decompose(TR.v, TR.q1, TR.s);   // (position, turn, scale: the scale is the live one)
        // (heading and pitch apart, never one slerp: a slerp between standing and lying with another heading is a roll about
        // a tilted axis. Half a turn apart, always the same side; a target that turns meanwhile is followed without a jump)
        const A = yawPitch(TR.q0, TR.a), B = yawPitch(TR.q1, TR.b);
        let d = wrapPi(B.ps - A.ps);
        if (tr.dPrev === undefined) { if (Math.abs(Math.abs(d) - Math.PI) < 0.05) d = Math.PI * tr.side; }
        else d += 2 * Math.PI * Math.round((tr.dPrev - d) / (2 * Math.PI));
        tr.dPrev = d;
        // (what is left of each end once its heading and pitch are undone: a horse's or a bank's roll; nothing, mostly)
        TR.r0.setFromEuler(TR.e.set(A.th, A.ps, 0, 'YXZ')).invert().multiply(TR.q0);
        TR.r1.setFromEuler(TR.e.set(B.th, B.ps, 0, 'YXZ')).invert().multiply(TR.q1);
        TR.r0.slerp(TR.r1, wy);
        let th = A.th + (B.th - A.th) * wp, ps = A.ps + d * wy;
        const bw = tr.bed && this.bedWay(tr, k, A, B, P, live);
        if (bw) { th = bw.th; ps = bw.ps; }
        else {
          const y0 = TR.p0.y, y1 = TR.p1.y;
          TR.p0.lerp(TR.p1, wh); TR.p0.y = y0 + (y1 - y0) * wv;
          // (up off the floor: the hip on it till the knees are in, up to a squat over the feet (RISE_SQUAT over the floor)
          // by 0.62, then up)
          if (tr.rise) { const sq = live.elements[13] + RISE_SQUAT * TR.s.y * (P.kid ? KID_REF : 1); TR.p0.y = y0 + (Math.max(y0, sq) - y0) * up(k, 0.35, 0.62) + (y1 - Math.max(y0, sq)) * up(k, 0.62, 1); }
        }
        TR.q0.setFromEuler(TR.e.set(th, ps, 0, 'YXZ')).multiply(TR.r0);
        if (tr.down) { const u = cl((k - 0.85) / 0.15); TR.p0.y -= 0.02 * TR.s.y * Math.sin(Math.PI * u) * (1 - u); }
        TR.v.set(0, hy, 0).multiply(TR.s).applyQuaternion(TR.q0); TR.p0.sub(TR.v);
        // (the body's frame wanted; the root's, that with what is inside it undone)
        TR.f.compose(TR.p0, TR.q0, TR.s);
        TR.inv.multiplyMatrices(P.root.matrix, P.r.root.matrix).invert();
        TR.m.multiplyMatrices(TR.f, TR.inv).decompose(m.root.position, m.root.quaternion, m.root.scale);
        if ((tr.rise || tr.bed) && tr.ank) this.plantFeet(m, P, tr, k, th, live);
        // (to or from lying, on the floor, in a tent or by a bed: the trunk comes up before the hip, and the legs would go into the floor. The
        // ankles kept over the floor of the standing end (a tower's, a rock's: not the terrain), lifting the body as much as
        // they need: plan T2.3's guard. Measured on the bones as posed, so it holds for any body, a child's too. Over the
        // floor by an ankle's height upright, by nothing lying flat (a lying ankle is a hand's breadth lower than a standing
        // one): the ends are never lifted)
        if (tr.guard) {
          const B2 = P.r?.bones, floorY = (!tr.toK || (tr.fromK && tr.lieFrom) ? live : tr.from).elements[13] + 0.075 * TR.s.y * (P.kid ? KID_REF : 1) * Math.max(0, Math.cos(th));   // (the standing end's floor; a child is built small, not scaled)
          let low = Infinity;
          for (const ft of [B2?.footR, B2?.footL]) if (ft) low = Math.min(low, ft.getWorldPosition(TR.v).y);
          if (low < floorY) { m.root.position.y += floorY - low; TR.f.elements[13] += floorY - low; }
        }
        (m.bodyF ||= new THREE.Matrix4()).copy(TR.f);
        return;
      }
    }
    (m.bodyF ||= new THREE.Matrix4()).copy(live);
  }

  // A MakeHuman body just put on (realperson.js wearMh): the tools on the body placed again on its fits, and the player's
  // parts with their own materials (the outline), as made with the person
  mhFresh(m, P) {
    P.mhFresh = false;
    // (its programs compiled in parallel before it shows, as a new animal: engine.js gate. The player's, at once)
    if (m !== this.player) this.view.gate?.(P.mhb.inner);
    m.kitShown = undefined; m.kitIds = undefined;
    if (m.carriedObj) { m.carriedKey = undefined; }
    if (m === this.player) { P.mhb.near.traverse(o => { if (o.isMesh) ownMesh(o, m, true); }); if (P.mhb.low) ownMesh(P.mhb.low, m, true); if (P.bag) P.bag.traverse(o => { if (o.isMesh) ownMesh(o, m, true); }); }
    if (m.ghosted) { m.ghosted = false; this.ghost(m, true); }
  }
  // The tools they carry and do not hold, on their body (kit.js says which and where; kit3d.js draws them): the player's
  // from their inventory, another player's from what their messages say (kt). Rebuilt only when what shows changes
  // (picking up, dropping or moving a tool, the backpack, sitting, lying, riding or crouching, swimming, or the hand going
  // from one kind of tool to another: its gap moves); the two meshes stay the same, so their own materials (the player's, for the
  // outline; a spectator's) are made once. Far away (15 Hz or the far detail) they are hidden, and at 30 Hz with no shadow
  kit(m, e, P, pz, lying) {
    const ids = m === this.player ? this.game.kitIds() : splitKit(e.kitKey), bag = !!P.bag;
    if (ids !== m.kitIds || bag !== m.kitBag) { m.kitIds = ids; m.kitBag = bag; m.kitPlaced = placeKit(ids, { bag }); }
    // (arms busy with something big: carry.js, the weight inventory; see kit.js shownOf)
    const hk = kindOf(m.holding), swim = m.swimK > 0.5, ride = !!(e.mount || e.boat || e.aboard), arms = e.armsBusy || null, S = (m.kitSig ||= {});
    const cls = k => poseClass(k === 'bath' ? 'sit' : k, { ride, crouch: !!e.crouch && !pz && !swim });   // (in the tub, as sitting)
    // (the pose, or on the way into it or out of it the end the body is nearer: pose(), m.showK)
    let pc = cls(m.showK ?? (pz?.kind || (lying ? 'lie' : '')));
    if (m.rag && !(m.rag.up?.k >= 0.6)) pc = cls('lie');   // (on the ground, the body loose, and most of the way up: as lying)
    if (pz && (pz.vehicle || e.vseat) && (m.showK ?? pz.kind) === pz.kind) pc = cls('lie');   // (in a motor vehicle's seat: nothing on the body, a pick's head went through the door)
    if (S.p !== m.kitPlaced || S.h !== hk || S.s !== swim || S.c !== pc || S.a !== arms) {
      Object.assign(S, { p: m.kitPlaced, h: hk, s: swim, c: pc, a: arms });
      // (the backpack and the pose go in the key too: the same places, but somewhere else on the body)
      const shown = shownOf(m.kitPlaced, m.holding, { swimming: swim, pose: pc, arms }), key = (bag ? 'B|' : '|') + pc + '|' + shown.map(o => o.spot + ':' + o.id).join();
      if (key !== m.kitShown) {
        m.kitShown = key;
        const made = P.setKit(shown.length ? buildKit(shown, P.bagFit(), P.beltFit(), stowedGeo, { bag, pose: pc }) : {});
        for (const o of made) if (m === this.player) ownMesh(o, m, true);
        if (made.length && m.ghosted) { m.ghosted = false; this.ghost(m, true); }   // (as a spectator, half transparent too)
        m.kitNear = undefined;
      }
    }
    if (!P.kit) return;
    const near = !(m.tier >= 2 || P.lod === 1), shadow = m.tier === 0;
    if (near !== m.kitNear || shadow !== m.kitShadow) {
      m.kitNear = near; m.kitShadow = shadow;
      for (const [k, o] of Object.entries(P.kit)) { o.visible = near && o.userData.has && !m.kitBath; if (k === 'back') o.castShadow = shadow; }
    }
  }

  // What the arms carry (the weight inventory: carry.js; e.carrying, the player's or what another player's messages say),
  // hung from the chest bone; or, riding or rowing, that big thing on the horse (in its body) or in the bow of the boat;
  // or the wheelbarrow being pushed (e.pushing, its model key), from the root of the person, which faces as it does.
  // Made again only when it changes (or the horse is made again, with another coat); the geometry is shared
  // (carry3d.js), the player's copy takes its own materials (for the outline), and they go with it. In first person what
  // the arms carry and the wheelbarrow are left out (fpBody: engine.js draws its own); on the horse and in the boat it shows, as they do
  carried(m, e, P, scene) {
    const id = e.carrying && holdOf(e.carrying) ? e.carrying : null, big = !!(id && BULKY[id]);   // (or a thing in the hands: carry-items.js holdOf)
    const where = e.pushing ? 'push' : id ? (e.mount ? (big ? 'horse' : null) : e.boat ? (big ? 'bow' : null) : 'arms') : null;
    const host = where === 'horse' ? m.horse : where === 'bow' ? m.boat : P;
    const key = where && where + '|' + (where === 'push' ? barrowName(e.pushing) : id);
    if (key === m.carriedKey && host === m.carriedHost && m.carriedId !== undefined) { if (where === 'push') this.pushTilt(m, e, scene); return; }
    const old = m.carriedObj;
    if (old) {
      old.parent?.remove(old);
      old.traverse(o => {
        if (!o.isMesh) return;
        if (m.mats?.includes(o.material)) { o.material.dispose(); for (const list of [m.mats, m.body]) { const i = list.indexOf(o.material); if (i >= 0) list.splice(i, 1); } }
        else if (o.userData.solid) o.material.dispose();   // (a spectator's see-through copy)
      });
    }
    m.carriedId = id; m.carriedKey = key; m.carriedHost = host; m.carriedWhere = where; m.carriedObj = null; m.pushAt = null;
    if (!where || (where === 'arms' && !P.bagFit)) return;
    let o;
    if (where === 'push') { o = pushedModel(e.pushing); P.root.add(o); }
    else if (where === 'arms') { o = carriedModel(id); placeCarried(o, id, P.bagFit()); P.torso.add(o); }
    else {
      o = loadModel(id, where); placeLoad(o, id, where);
      if (where === 'horse') { const U = m.horse.userData; o.position.y += (U.dy || 0) + (U.skin ? CROUP_UP : 0); o.scale.divideScalar(U.size || 1); }   // (on its breed's back, and its own size)
      (where === 'horse' ? m.horse.userData.body || m.horse : m.boat).add(o);
    }
    if (m === this.player) o.traverse(q => { if (q.isMesh) ownMesh(q, m, where === 'arms' || where === 'push'); });
    m.carriedObj = o;
    if (where === 'push') this.pushTilt(m, e, scene);
    if (m.ghosted) { m.ghosted = false; this.ghost(m, true); }   // (as a spectator, half transparent too)
  }
  // The pushed wheelbarrow follows the ground: its wheel as high as the ground under it (from where the feet are). Again
  // only when it has moved 10 cm or turned, or after a quarter of a second
  pushTilt(m, e, scene) {
    const o = m.carriedObj, yaw = e.yaw ?? facing(e), A = m.pushAt, now = this.time;
    if (!o || !scene || (A && Math.abs(A[0] - e.x) + Math.abs(A[1] - e.y) < 0.1 && Math.abs(A[2] - yaw) < 0.05 && now - A[3] < 0.25)) return;
    m.pushAt = [e.x, e.y, yaw, now];
    const ahead = pushedReach(), grip = barrowSize().GRIP_AHEAD, v = this.view;
    const dh = v.groundY(scene, e.x + Math.sin(yaw) * ahead, e.y + Math.cos(yaw) * ahead) - v.groundY(scene, e.x, e.y);
    placePushed(o, Math.max(-0.3, Math.min(0.3, Math.atan2(dh, ahead - grip))));
  }

  // ---------- the horse (Plan F phase 1: docs/planes/gta/PLAN-F-caballo.md §5) ----------
  // Does an animal's model still fit it (type, breed, and a horse's saddlebags with how full they look)? Compared field by
  // field: no key string made for every animal in every frame
  sameAnimal(m, e) {
    return m.aType === e.type && m.aBreed === (e.breed || '') && m.aBags === (e.bags ? 1 + this.bagFill(m, e) : 0) && (e.type !== 'caballo' || (m.aShod === !!e.shod && m.aRace === raceKey(e))) && (m.aLook || '') === (e.legend || e.young ? lookOf(e) : '');
  }
  // The Animal a player rides, looked for at most twice a second (its shoes and how it is looked after: those travel with it)
  riddenBy(m, e) {
    const g = this.game;
    if (m === this.player && g?.horse?.ridden) return g.horse.ridden;
    if (this.time - (m.rideT ?? -1) < 0.5) return m.rideA || null;
    m.rideT = this.time; m.rideA = null;
    for (const a of g?.ranch?.animals || []) if (a.rider && a.rider === e.id) { m.rideA = a; break; }
    return m.rideA;
  }
  // Thin or shiny (horsecare.js looks): asked twice a second, eased in the uniforms
  careLook(m, root, a, dirt) {
    const C = this.game?.horsecare, L = (m.look2 ||= { thin: 0, shine: 0, t: -1 });
    if (!C) return;
    if (this.time - L.t > 0.5) { L.t = this.time; C.looks(a, dirt, L); }
    setHorseCare(root, L.thin, L.shine);
  }
  // How full a horse's saddlebags look, 0..2 (saddlebags.js: by what they weigh), asked at most twice a second per horse.
  // Until that module is read, or with no saddlebags system, half full: the look closest to the bags of before
  bagFill(m, e) {
    if (e.type !== 'caballo' || !e.bags) return 0;
    if (m && this.time - (m.fillT ?? -1) < 0.5) return m.fill;
    const sb = this.game?.saddlebags, f = fillOfKg && typeof sb?.kg === 'function' ? fillOfKg(sb.kg(e) || 0) : 1;
    if (m) { m.fillT = this.time; m.fill = f; }
    return f;
  }
  // The rider's horse made again (another coat or breed, or bags that look fuller or emptier: bagK 0 none, else 1 + fill). The old
  // one takes its own materials with it: the player's copies (for the outline), a spectator's see-through ones and its mud
  // material; the big thing on its back is moved by carried(), which sees another host
  newHorse(m, coat, bagK, shod = false, race = '') {
    const old = m.horse, h = horseModel(coat, bagK > 0, false, Math.max(0, bagK - 1), !!shod, race);
    h.scale.setScalar(h.userData.size);
    if (m === this.player) h.traverse(q => { if (q.isMesh) ownMesh(q, m); });
    h.visible = old.visible;
    m.root.remove(old); m.root.add(h);
    m.horse = h; m.horseCoat = coat; m.horseBagK = bagK; m.horseShod = !!shod; m.horseRace = race;
    old.traverse(o => {
      if (!o.isMesh || o.userData.shared) return;
      if (o.userData.solid) o.material.dispose();
      else if (m.mats?.includes(o.material)) { o.material.dispose(); for (const list of [m.mats, m.body]) { const i = list.indexOf(o.material); if (i >= 0) list.splice(i, 1); } }
    });
    disposeAnimal(old);
    if (m.ghosted) { m.ghosted = false; this.ghost(m, true); }   // (as a spectator, half transparent too)
  }
  // How wet a horse's mud looks (mud.js): its own (w: an unridden one's from its mudAt, the rider's p.horseMudWet), but all
  // wet out in the rain; another player's from their st.mw (live.js), half dry from a game from before that sends none
  horseWet(w) {
    const T = this.game?.days;
    return T?.info?.rain && !this.game.indoors ? 1 : w >= 0 ? w : 0.5;
  }
  // The ridden horse under a player (pose, every frame): its mud, its gait with the trick or start it plays and how winded
  // it is (from horse.js for yours, from their messages for another player's: e.horseDirt, horseAct, horseWinded), the
  // rider on its seat (rising a little at the gallop, carried up and back while it rears) and its sounds
  rideHorse(m, e, P, seat, x, z, scene, dt, t) {
    const H = m.horse.userData, vol = this.hearing(m, x, z);
    const yaw = (m.horse.rotation.y = P.root.rotation.y);
    this.bank(m, yaw, dt);
    setHorseDirt(m.horse, e.horseDirt || 0, this.horseWet(e.horseMudWet));
    this.careLook(m, m.horse, this.riddenBy(m, e), e.horseDirt || 0);
    animateHorse(m.horse, m.speed, t, null, dt, e.gait, this.horseState(m, e, e.horseAct, !!e.horseWinded, dt, vol, m.horse));
    m.gallopK = (m.gallopK || 0) + ((m.speed > 3 ? (e.gait === 2 ? 1 : e.gait === 3 ? 0.35 : 0) : 0) - (m.gallopK || 0)) * Math.min(1, dt * 4);
    if (m.gallopK < 1e-3) m.gallopK = 0;
    // (where the seat is: 0.92 on an Español)
    const size = H.size || 1, sits = (SEAT[0] + (H.dy || 0)) * size - SIT_IN + seat;
    let y = sits + (H.bob || 0) * size + RIDE.bounce * m.gallopK * (0.5 + 0.5 * Math.sin((H.phase || 0) + RIDE.bouncePh));
    const rk = Math.max(H.rear || 0, H.slide || 0, H.stumble || 0);
    if (rk > 0.001) {
      // (the hips go where the seat goes; the body turns back about them by part of the horse's pitch: the root turns
      // about its feet, so it is moved back by what that turn moves the hips)
      const phi = (H.seatPitch || 0) * RIDE.rearTilt, hip = P.hipY, dz = (H.seatDz || 0) * size - hip * Math.sin(phi);
      P.root.rotation.x = phi;
      y = sits + (H.seatDy || 0) * size - hip * (Math.cos(phi) - 1);
      P.root.position.x = Math.sin(yaw) * dz; P.root.position.z = Math.cos(yaw) * dz;
      m.reared = true;
    } else if (m.reared) this.unrear(m, P);
    // (leaning into the turn: the horse about its feet, the rider with it about the same point on the ground)
    const bk = m.bankK || 0;
    m.horse.rotation.z = bk;
    if (bk || m.banked) {
      const s = -Math.sin(bk) * y;   // (to the horse's left)
      if (!m.reared) P.root.position.x = P.root.position.z = 0;
      P.root.rotation.z = bk;
      P.root.position.x += Math.cos(yaw) * s; P.root.position.z -= Math.sin(yaw) * s;
      m.banked = !!bk;
    }
    P.root.position.y = y;
    if (H.hits) { this.hooves(m, e, e.gait, scene, vol); if (m.speed > DUST_SPEED) this.dust(m, m.horse, e, scene, x, z); }
  }
  // Driving a cart (cart.js): the horse turns and goes on its own (its gait, its mud, its looks), with its collar; the
  // driver sits on the bench (placeCart)
  driveHorse(m, e, P, scene, x, z, dt, t) {
    const vol = this.hearing(m, x, z);
    m.horse.rotation.y = e.remote ? (e.yaw ?? 0) : Math.atan2(e.face.x, e.face.y);
    m.horse.rotation.z = 0; m.bankK = 0; m.bankYaw = undefined;
    if (m.reared) this.unrear(m, P);
    P.root.rotation.z = 0;
    setHorseDirt(m.horse, e.horseDirt || 0, this.horseWet(e.horseMudWet));
    this.careLook(m, m.horse, this.riddenBy(m, e), e.horseDirt || 0);
    animateHorse(m.horse, m.speed, t, null, dt, e.gait, this.horseState(m, e, e.horseAct, !!e.horseWinded, dt, vol, m.horse));
    m.gallopK = 0;
    setCollar(m.horse, true);
    if (m.horse.userData.hits) this.hooves(m, e, e.gait, scene, vol);
  }
  // The cart behind a driver's horse, hanging from the root (at the horse's feet: x, y, z): where its axle is, pitched by
  // the ground between the axle and the horse, rolled by the ground under its wheels, the wheels turned; and the driver on
  // the left of its bench. Hidden when nobody drives one
  placeCart(m, e, P, scene, x, y, z) {
    const C = e.mount && e.driving ? e.cartPose : null;
    if (!C) { if (m.cart) m.cart.visible = false; if (m.horse?.userData.collar?.visible) setCollar(m.horse, false); return; }
    const S = cartSize(), key = cartName(e.driving, 'd'), view = this.view, cx = nearX(C.x, x), cz = C.y, sx = Math.cos(C.yaw), sz = -Math.sin(C.yaw);
    if (!m.cart || m.cart.userData.key !== key) {
      if (m.cart) m.root.remove(m.cart);
      m.cart = cartDriven(key);
      m.root.add(m.cart);
    }
    const gA = view.groundY(scene, cx, cz), gl = view.groundY(scene, cx + sx * S.TRACK, cz + sz * S.TRACK), gr = view.groundY(scene, cx - sx * S.TRACK, cz - sz * S.TRACK);
    const pitch = Math.atan2(y - gA, S.HITCH), roll = Math.atan2(gl - gr, 2 * S.TRACK);
    m.cart.visible = true;
    m.cart.position.set(cx - x, gA - y, cz - z);
    m.cart.rotation.set(-pitch, C.yaw, roll);
    rollCart(m.cart, C.roll || 0);
    if (!m.person) return;
    // (the driver: the hips on the bench, on its left; the bench rises and falls with the pitch)
    const fx = Math.sin(C.yaw), fz = Math.cos(C.yaw), bx = cx + fx * S.SEAT_Z + sx * S.SEAT_X, bz = cz + fz * S.SEAT_Z + sz * S.SEAT_X;
    const seat = SEAT_HIP * (P.kid ? KID_REF : 1) - P.hipY;
    P.root.position.set(bx - x, gA - y + S.SEAT_Y + S.SEAT_Z * Math.sin(pitch) + 0.02 - SEAT_HIP * (P.kid ? KID_REF : 1) + seat, bz - z);
  }
  unrear(m, P) { m.reared = false; P.root.rotation.x = 0; P.root.position.x = P.root.position.z = 0; }
  // How much a ridden horse leans now (rad, + to its right), eased: by its turning rate and its speed
  bank(m, yaw, dt) {
    if (m.bankYaw === undefined || !(dt > 0)) { m.bankYaw = yaw; return; }
    let d = yaw - m.bankYaw;
    m.bankYaw = yaw;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    const want = Math.max(-RIDE.bankMax, Math.min(RIDE.bankMax, -(d / dt) * m.speed * RIDE.bank));
    m.bankK = (m.bankK || 0) + (want - (m.bankK || 0)) * Math.min(1, dt * 5);
    if (Math.abs(m.bankK) < 1e-3) m.bankK = 0;
  }
  // On a horse (poseBones, after the gestures): leaning into the gallop with the head up to look ahead; and while it rears,
  // forward against its neck with both hands on it, whatever the gesture was
  riderBones(m, P) {
    const U = m.horse?.userData, rk = Math.max(U?.rear || 0, U?.stumble || 0);
    if (!m.leant) this.seatLean(m, P);
    m.leant = false;
    if (rk < 0.01) return;
    const lean = U.stumble > 0.01 ? RIDE.fall : RIDE.rearLean;
    P.torso.rotation.x += lean * rk; P.head.rotation.x -= lean * 0.6 * rk;
    // (the body turns back by only part of the horse's pitch: the legs make up the rest, astride as at rest, not inside it;
    // with the feet in the irons, seatBones has them there already)
    if (!m.seated) { const legK = (m.horse.userData.seatPitch || 0) * (1 - RIDE.rearTilt); P.legs[0].rotation.x += legK; P.legs[1].rotation.x += legK; }
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1, A = P.arms[i], F = P.fore?.[i];
      A.rotation.x += (RIDE.gripArm - A.rotation.x) * rk;
      A.rotation.z += (s * RIDE.gripIn - A.rotation.z) * rk;
      if (F) F.rotation.x += (RIDE.gripFore - F.rotation.x) * rk;
    }
  }
  // (riderBones) Leaning into the gallop with the head up to look ahead; sitting back on the sliding stop
  seatLean(m, P) {
    const g = m.gallopK || 0, sl = m.horse?.userData?.slide || 0;
    if (g > 0.01) { P.torso.rotation.x += RIDE.lean * g; P.head.rotation.x -= RIDE.lean * 0.7 * g; }
    if (sl > 0.01) { P.torso.rotation.x -= RIDE.back * sl; P.head.rotation.x += RIDE.back * 0.6 * sl; }
  }
  // The seat (the user, 2026-12-24: the rider sat cross-legged with the hands together): each foot in its iron, the ball of the
  // foot on the tread and the heel down (legIK to the ankle over it), the knee turned out round the barrel against the saddle
  // (the thigh swung about the line hip-ankle: the ankle stays put); the hands a fist's width apart over the withers, on the
  // reins, the elbows bent by the ribs (armIK), the one with a tool in it left as it holds it. All of it in the horse's own
  // frame: the trot's and the gallop's bounce of the rider is taken by the knees and the elbows, the feet and the hands stay
  // with the horse. After the gestures and the trunk's lean (seatLean); while the horse rears or stumbles, riderBones' grip
  // takes the arms. false without the irons (an older horse model): the fixed seat of poseBones stays
  seatBones(m, e, P, busy) {
    const H = m.horse, U = H?.userData, I = U?.irons, B = P.r?.bones;
    m.seated = false;
    if (!I || !U.body || !B?.footR || !P.body || P.kid) return false;
    this.seatLean(m, P); m.leant = true;
    const body = U.body, S = SEAT_IK, v = S.v, a = S.a;
    body.updateWorldMatrix(true, false);
    for (let i = 0; i < 2; i++) {
      const it = I[i], side = i === 0 ? -1 : 1;
      v.set(it[0], it[1] + S.ankleUp, it[2] - S.ankleBack);
      body.localToWorld(v);
      pelvisPoint(P, v, a);
      // (short legs: never locked straight; the foot as near the iron as the knee lets it, straight above it)
      if (!legIK(P, i, a, S.heel)) return false;
      const L = P.legs[i], ax = S.ax.copy(a).sub(L.position);
      if (ax.lengthSq() < 1e-8) continue;
      S.q.setFromAxisAngle(ax.normalize(), -side * (S.knee + S.wide * Math.max(0, (U.wk || 1) * (U.size || 1) - 1)));
      L.quaternion.premultiply(S.q);
      // (the swing turned the toes out with the knee: most of it back, the toes a little out, as a rider's are)
      const F = i === 0 ? B.footR : B.footL;
      F.rotation.y = -side * S.toeIn;
    }
    m.toed = true;
    m.seated = true;
    // (the hands: not in a gesture, a cast, the bow drawn, a fish on the line or a blow; the tool's arm keeps the tool)
    if (!U.bits || busy || e.emote || m.fishOn || m.anim || e.bowPull > 0 || m.swimK > 0.3) return true;
    const one = !!(m.holding || m.anim), yaw = P.root.rotation.y, cy = Math.cos(yaw), sy = Math.sin(yaw);
    for (let i = 0; i < 2; i++) {
      if (i === P.toolArm && one) continue;
      const side = i === 0 ? -1 : 1;
      v.set(one ? side * S.oneX : side * S.handX, S.handY + (U.dy || 0), S.handZ);
      body.localToWorld(v);
      // (the elbow back, down and a little out: the horse's back is -z, its sides ±x, turned by its heading)
      const px = side * S.elbowOut, pz = -S.elbowBack;
      S.pole.set(px * cy + pz * sy, -1, -px * sy + pz * cy);
      armIK(P, i, v, S.pole);
    }
    return true;
  }
  // Riding, before the gestures: the hands on the reins, the free one; the other too with nothing in it
  reinArms(m, P) {
    if (!m.horse?.userData.bits || m.fishOn) return;
    for (let i = 0; i < 2; i++) {
      if (i === P.toolArm && (m.holding || m.anim)) continue;
      const s = i === 0 ? -1 : 1, A = P.arms[i], F = P.fore?.[i];
      A.rotation.x = REIN_ARM.x; A.rotation.z = -s * REIN_ARM.in;
      if (F) F.rotation.x = REIN_ARM.fore;
    }
  }
  // Leading a horse (horselead.js): the free arm a little back and bent, with the rope in its hand, whatever the walk does with it
  leadBones(m, e, P, dt, pz) {
    const on = e.leads && !pz && !e.mount && !(m.swimK > 0.3) && !(e.bowPull > 0) && !m.fishOn;
    m.leadK = (m.leadK || 0) + ((on ? 1 : 0) - (m.leadK || 0)) * Math.min(1, dt * 6);
    if (m.leadK < 0.01) { m.leadK = 0; return; }
    const i = 1 - P.toolArm, s = i === 0 ? -1 : 1, A = P.arms[i], F = P.fore?.[i], k = m.leadK;
    A.rotation.x += (LEAD_ARM.x - A.rotation.x * 0.75) * k;
    A.rotation.z += (s * LEAD_ARM.out - A.rotation.z) * k;
    if (F) F.rotation.x += (LEAD_ARM.fore - F.rotation.x) * k;
  }
  // What a horse plays, for animateHorse ({ act, at, winded }, kept on its model m). act: { kind, t } from horse.js (yours:
  // p.horseAct; a brushed horse's shake: a.act) or from another player's messages (live.js RemotePlayer.horseAct), t the
  // game's clock when it starts (the shake after a brushing starts when the strokes end: in the future). So it plays from
  // the clock, never twice, and a model made again in the middle of it goes on where it was. Its sounds: horse.js plays
  // yours when they happen (the neigh of a rear, the snort of getting winded); here, another player's, the snort that
  // ends a shake, and the snorts of a winded horse now and then
  horseState(m, e, act, winded, dt, vol, h = null) {   // (h: the model, for its ears: horselife.js)
    const S = (m.hs ||= { act: null, at: 0, winded: 0, on: false, nextSnort: 0 }), now = this.game?.time ?? 0, mine = m === this.player;
    const was = S.act, wasAt = S.at;
    S.act = null; S.deep = e.depth || 0; S.fp = mine && CAM.first;   // (from its rider's own eyes: the rear's head and neck stay out of the view)
    if (act?.kind) {
      const A = ACT_ALIAS[act.kind] || act.kind, D = HORSE_ACTS[A];
      // (no start time from a game that sends none: from when it was first seen)
      let t0 = act.t;
      if (typeof t0 !== 'number') { t0 = ACT_T.get(act); if (t0 === undefined) ACT_T.set(act, (t0 = now)); }
      const at = now - t0;
      if (D && at >= 0 && at < D) { S.act = A; S.at = at; S.side = act.side || 1; }
    }
    if (S.act && vol > 0.3) {
      if (S.act !== was && !mine) { if (S.act === 'rear') Audio.neigh(vol); else if (S.act === 'shy') Audio.whinnyScared(vol); else if (S.act === 'bow') Audio.snort(vol * 0.5); else if (S.act === 'toss' || S.act === 'stumble') Audio.snort(vol * 0.7); else if (S.act === 'slide') Audio.skid(vol); }
      if (S.act === 'shake' && (was !== 'shake' || wasAt < SHAKE_SNORT) && S.at >= SHAKE_SNORT) Audio.snort(vol);   // (shaking off the dust)
    }
    const on = S.on;
    S.on = winded;
    S.winded += ((winded ? 1 : 0) - S.winded) * Math.min(1, dt * (winded ? 2.5 : 0.7));
    if (!winded && S.winded < 0.01) S.winded = 0;
    if (winded && !on) S.nextSnort = this.time + (mine ? 2.8 : 0);   // (yours: horse.js snorted as it happened)
    if (winded && vol > 0.3 && this.time >= S.nextSnort) { Audio.snort(vol); S.nextSnort = this.time + 2.6 + Math.random() * 1.2; }
    if (h?.userData?.ears) this.game?.horselife?.ears(S, e, h, dt);   // (where its ears turn, and pinned back when scared)
    return S;
  }
  // How loud this one's horse sounds here (0..1): yours under you, all of it; another's fades out at HEAR_M
  hearing(m, x, z) {
    if (m === this.player) return 1;
    const me = this.me;
    if (!me) return 0;
    const d = Math.hypot(x - me.x, z - me.y);
    return d < HEAR_M ? 1 - d / HEAR_M : 0;
  }
  // At the gallop, each strike kicks up a puff (Plan F phase 2, fx.js kick): dust on dry soil and grass, sand on the beach
  // and in the desert, powder on snow; none in the rain, in mud, water or on what is built (tracks.js surfaceAt). Within
  // DUST_R of the player only, and at most one puff each DUST_GAP s per horse. ?vinculo=0: none
  dust(m, h, e, scene, x, z) {
    const g = this.game, me = this.me, T = g?.tracks;
    if (!T || !me || g.horse?.off || scene !== g.world || e.inside || e.depth > 0.1 || this.time - (m.dustT || 0) < DUST_GAP) return;
    if (Math.hypot(x - me.x, z - me.y) > DUST_R) return;
    m.dustT = this.time;
    const surf = T.surfaceAt(e.x, e.y), wet = !!g.days?.info?.rain;
    const kind = surf === 'snow' ? 'snow' : surf === 'sand' && !wet ? 'sand' : (surf === 'soil' || (surf === 'grass' && Math.random() < 0.55)) && !wet ? 'dust' : null;
    if (!kind) return;
    // (the pair that lands: two puffs, one each side, front or back)
    const yaw = h.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw), back = Math.random() < 0.5 ? -0.42 : 0.38, size = h.userData.size || 1;
    for (const side of [-0.13, 0.13]) {
      const b = back + (Math.random() - 0.5) * 0.15, px = x + (fx * b + fz * side) * size, pz = z + (fz * b - fx * side) * size;
      this.view.fx?.kick(px, this.view.groundY(scene, px, pz), pz, fx, fz, kind);
    }
  }
  // The hooves that landed this frame (animateHorse counts them: u.hits), as one strike (the trot's pair lands at once; the
  // gallop's strike sounds its pair: Audio.hooves); on hard ground a ringing clop, on grass a thud, in water a splash
  hooves(m, e, gait, scene, vol) {
    if (vol <= 0.02 || this.time - (m.hoofT || 0) < 0.045) return;
    m.hoofT = this.time;
    if (this.time - (m.hardT ?? -9) > 0.3) {
      m.hardT = this.time; m.hard = hardGround(scene, e);
      m.wet = e.remote || e === this.me ? e.depth > 0.15 : !!(scene?.waterDepth && scene.waterDepth(e.x, e.y) > 0.15);
    }
    if (m.wet) { if (vol > 0.4 && this.time - (m.wadeT2 || 0) > 0.3) { m.wadeT2 = this.time; Audio.wade(); } return; }
    Audio.hooves(gait, m.hard, vol);
  }

  // The pose of a person's bones: walking (animate), in the air, what is held in the hand, crouched, sitting, on
  // horseback or in a boat, and looking at whoever is beside them. dt: the time since the last pose (see pose)
  // The order of what poses the bones, plan F4: each package adds its calls at its point, never reordering another's.
  //  1 animate (L)  2 hold, the tool's gesture (U)  3 the air and the crouch (L)  4 lean (L)  5 seated, lying, bath,
  //  vehicles (T2; the vehicle seat lines U's)  6 the guard, arms only (C)  7 emote, then the reel (C)  8 the stance's legs
  //  by planted feet (C: after emote, which moves the hip)  9 shivering, the face's mood (H)  10 lookAt, last (H)
  // Then, in pose: trBones, footIK, and the arms' IK requests (armPass) once the root is placed
  poseBones(m, e, P, pz, lying, dt, game) {
    m.emTy = 0; m.emHy = 0;   // (a gesture's trunk and head turns, this pose: emote)
    P.say = e.emote?.k === 'talk' || (e.emote?.k === 'bite' && Math.sin(e.emote.t / EMOTES.bite.dur * Math.PI * 2.2) > 0.6);   // (a MakeHuman body moves its mouth: three/mh/ingame.js; biting, at the mouth)
    P.fist = m.guardK > 0.3 || FIST.has(e.emote?.k) || m.gunPlaced || m.twoW > 0.3 ? 1 : 0;   // (the hands closed in the guard and its blows, and round a gun held in both: three/mh/ingame.js fistMorph)
    // (on foot, with weight: the user, 2026-12-01. How fast the body turns, to step round turning on the spot and to lean into
    // a turn; how fast the speed changes, to lean forward starting off and back stopping)
    const afoot = !pz && !lying && !e.mount && !e.boat && !e.aboard && !(m.swimK > 0.5) && !e.down && !e.pushing && !m.rag;
    const yawNow = P.root.rotation.y, wr = afoot && dt > 0 ? Math.atan2(Math.sin(yawNow - (m.yawWas ?? yawNow)), Math.cos(yawNow - (m.yawWas ?? yawNow))) / dt : 0;
    m.yawWas = yawNow;
    m.turnW = (m.turnW || 0) + (wr - (m.turnW || 0)) * Math.min(1, dt * 10);
    const shuffle = afoot && m.speed < 0.3 && Math.abs(m.turnW) > WEIGHT.shuffle;   // (turning on the spot: small steps)
    // (crouched, the legs swing half as far: its steps are half as long, so the cycle goes twice as fast for the feet to stay put)
    // (the cycle by the metres walked since the last pose, plan L2: the legs stop and start with the body. Pushing the
    // wheelbarrow walks too; on a horse, in a boat or a cart, swimming or sitting, no step)
    // (another player getting up does not step: their place eases back to where they stood up to, and that is no walk,
    // plan T2.2; the player is held still meanwhile, rest.js, and a neighbour walks off for real)
    const still = e.mount || e.boat || e.aboard || m.swimK > 0.5 || (e.remote && m.tr?.on && (!m.tr.veh || m.tr.veh === 'car')), ck = 1 / (1 - 0.5 * Math.min(1, P.crouch || 0));
    const dist = still || pz || lying ? 0 : Math.min(m.walk || 0, 8 * Math.max(dt, m.walkT || 0)); m.walk = m.walkT = 0;
    // 1: the walk
    P.animate(dt, still ? 0 : shuffle ? WEIGHT.shuffleSpeed : m.speed * ck, shuffle ? 0 : e.gait, shuffle ? WEIGHT.shuffleStep : 1, still ? 0 : shuffle ? WEIGHT.shuffleSpeed * dt : dist * ck);   // (gait: the player's three speeds, entities.js)
    // (running with a tool in the hand, its arm swings less: how much, easing with the gait; see hold)
    m.runArm = (m.runArm || 0) + ((e.mount || e.boat || e.aboard || m.swimK > 0.5 ? 0 : e.gait === 2 ? 1 : e.gait === 1 ? 0.5 : 0) - (m.runArm || 0)) * Math.min(1, dt * 6);
    // 2: (after walking: the blow rules over the arm's swing)
    // (seated in a vehicle, nothing in the hand: the hands are for the wheel; another player's, by their seat)
    m.twoFree = !!e && this.bothFree(m, e);
    if (game) this.hold(m, { held: e.pose?.vehicle ? null : (game.plans?.handId() ?? game.inv.held?.id) || null, swing: game.gather.swing, swingItem: game.gather.swingItem, swingKind: game.gather.swingKind, swingReach: game.gather.swingReach, swingDur: game.gather.swingDur, cooldown: game.gather.cooldown, wear: wearStage(game.inv.held), wearId: game.inv.held?.id, fishPose: game.fishing?.pose() || null, bowPull: game.archery?.k || 0, gunAim: game.firearms?.aimK || 0, gun: game.firearms?.pose || null, readMap: !!game.papermap?.isOpen, phoneOn: !!game.phone?.isOpen, brush: e.emote?.k === 'brush', emote: e.emote, lit: handLit() }, dt);   // (emote: the food in the hand to the mouth, plan U3; lit: the torch or the lamp burns, handlamp.js)
    else if (e.remote) this.hold(m, e, dt, !!e.vseat);
    else if (e.tool) {   // (a hired hand's hammer: works.js; a neighbour's at their trade, given after the body was made: trades3d.js)
      if (!m.hand && P.hand) { m.hand = new THREE.Group(); m.hand.position.set(0, -0.07, 0.03); m.hand.scale.x = -1; P.hand.add(m.hand); }
      if (m.hand) this.hold(m, e.tool, dt);
    } else if (m.hand && (m.holding || m.anim)) this.hold(m, NO_TOOL, dt);   // (the tool put down: the hand let go, the stroke ended)
    // (climbing a builder's ladder: hand over hand, entities.js climbing)
    if (e.climbing && !m.anim) { const t = performance.now() / 1000 * 6; for (let i = 0; i < 2; i++) { const s = Math.sin(t + i * Math.PI); P.arms[i].rotation.x = -2.35 + 0.4 * s; P.arms[i].rotation.z = 0; if (P.fore) P.fore[i].rotation.x = -0.55 - 0.35 * s; } }
    const casting = m.anim?.kind === 'lanzar' ? P.arms[P.toolArm].rotation.x : null;
    // (the arms busy: something big in them, or the wheelbarrow's grips; riding or rowing with a big thing, the hands are free. carry3d.js)
    const busy = e.pushing ? 'push' : e.mount || e.boat || e.aboard ? null : e.armsBusy || (e.carrying ? holdOf(e.carrying) : null);
    if (busy === 'push') pushPose(P); else if (busy) holdPose(P, busy);
    // 3: in the air, the legs drawn up; crouched
    if (e.z - (e.floor || 0) > 0.03 && !e.vault) {   // in the air: with the legs drawn up (vaulting, the vault's own: vaultPose)
      if (!e.mount) { const k = Math.min(1, (e.z - (e.floor || 0)) / 0.25); P.legs[0].rotation.x = -0.7 * k; P.legs[1].rotation.x = 0.35 * k; }
    }
    // Crouched (Shift): the knees bent, the body lower and leaning a little forward; walking, in small steps
    const C = CROUCH;
    P.crouch = (P.crouch || 0) + ((e.crouch && !pz && !e.mount && !e.boat && !e.aboard && !(m.swimK > 0.5) ? 1 : 0) - (P.crouch || 0)) * Math.min(1, dt * 12);
    if (P.crouch > 0.01) {
      const c = P.crouch;
      for (const l of P.legs) l.rotation.x = l.rotation.x * (1 - c * 0.5) - C.hip * c;
      for (const k of P.shins || []) k.rotation.x = k.rotation.x * (1 - c) + C.knee * c;
      // (how much the bent legs really shorten, with their measurements; the foot left lowest is the planted one)
      const k = P.kid ? KID_REF : 1, Lt = P.shins[0].position.length(), Ls = P.hipY / k - Lt;
      let reach = 0;
      for (let i = 0; i < 2; i++) { const a = P.legs[i].rotation.x, b = a + P.shins[i].rotation.x; reach = Math.max(reach, Lt * Math.cos(a) + Ls * Math.cos(b)); }
      P.body.position.y -= Math.max(0, Lt + Ls - reach);
      bendTrunk(P, C.lean * c, !pz);   // (after the legs: the hip takes a little of it, the feet stay; easing out onto a seat, no hinge under the seated legs)
      P.head.rotation.x = -C.lean * 0.8 * c;
      if (m.holdTool && m.toolIdle && !busy && m.hand) { P.arms[P.toolArm].rotation.x += 0.2 * c; m.hand.rotation.x = -1.1 * c; }   // (a tool held crouching: upright beside the knee, not across the legs)
    } else P.head.rotation.x = busy === 'push' ? -(P.pushFit?.lean ?? 0.22) * 0.7 : 0;   // (leaning on the wheelbarrow, the head up: it looks ahead)
    // 4: (the weight's lean after the tool and the crouch, which write the trunk and the head: before them it never showed on a player)
    this.lean(m, e, P, afoot, dt);
    // 5: seated, lying, in the tub, on a vehicle
    if (pz?.kind === 'bath') bathBones(P);
    else if (pz && !lying) {   // seated: the thighs forward; on a chair, the legs hanging; on the floor, stretched out
      for (const l of P.legs) l.rotation.x = -Math.PI / 2;
      for (const k of P.shins || []) k.rotation.x = pz.kind === 'sit' ? Math.PI / 2 : 0.1;
      if (pz.kind === 'floorSit') { for (const a of P.arms) a.rotation.x = 0.45; P.torso.rotation.x = -0.12; }
      else for (const a of P.arms) a.rotation.x = -0.35;
      // (asleep in a vehicle's seat, carcabin.js: leant back, the head fallen to one side, the hands in the lap)
      if (pz.kind === 'sit' && e.sleeping && (pz.vehicle || e.vseat)) { P.torso.rotation.x = -0.3; P.head.rotation.x = 0.2; P.head.rotation.z = 0.3; for (const a of P.arms) a.rotation.x = -0.6; }
      // (at a table game, the forearms resting on its edge: tablegames.js)
      if (pz.kind === 'sit' && e.tableHands > (this.game?.time ?? 0)) { for (let i = 0; i < 2; i++) { P.arms[i].rotation.x = -0.62; P.arms[i].rotation.z = (i === 0 ? 1 : -1) * 0.12; if (P.fore?.[i]) P.fore[i].rotation.x = -0.72; } P.torso.rotation.x = 0.07; }
    }
    // (on a cart's bench, the driver and the passenger alike: seated, the knees together, the feet on the footboard)
    if ((e.mount && e.driving) || e.cartSeat) { P.legs[0].rotation.x = P.legs[1].rotation.x = -1.42; P.legs[0].rotation.z = 0.1; P.legs[1].rotation.z = -0.1; for (const k of P.shins || []) k.rotation.x = 1.25; }
    else if (e.boat && !e.mount && m.boat?.userData.rigKind) {   // (at the helm, boats3d.js: knees together, the right hand back on the tiller)
      P.legs[0].rotation.x = P.legs[1].rotation.x = -1.4; P.legs[0].rotation.z = 0.08; P.legs[1].rotation.z = -0.08; for (const k of P.shins || []) k.rotation.x = 1.3;
      if (casting === null && !m.fishOn) { P.arms[0].rotation.x = 0.35; if (P.fore?.[0]) P.fore[0].rotation.x = -0.25; P.arms[1].rotation.x = -0.35; }
    }
    // (astride, before seatBones puts the feet in the irons: the thighs forward and out round the barrel, the shins down. On
    // these bones +z of the right thigh (legs[0], at -x) is inwards: out is -z on the right, +z on the left)
    else if (e.mount) { P.legs[0].rotation.x = P.legs[1].rotation.x = SEAT_LEGS.x; P.legs[0].rotation.z = -SEAT_LEGS.out; P.legs[1].rotation.z = SEAT_LEGS.out; for (const k of P.shins || []) k.rotation.x = SEAT_LEGS.knee; }
    else if (e.boat || e.aboard) { P.legs[0].rotation.x = P.legs[1].rotation.x = -1.4; P.legs[0].rotation.z = 0.5; P.legs[1].rotation.z = -0.5; for (const k of P.shins || []) k.rotation.x = 1.3; }
    else P.legs[0].rotation.z = P.legs[1].rotation.z = 0;
    // (seated or in a boat, the arm with the rod is the rod's: its cast, the line out, the fish held)
    if (casting !== null && pz && !lying) P.arms[P.toolArm].rotation.x = casting;
    else if (m.fishOn && (pz || e.boat || e.aboard) && !lying) fishArms(P, m.fishOn, pz?.kind === 'floorSit');   // (its lean is in already from hold, but for floorSit's, assigned since)
    if (m.swimK) this.swimBones(m, P);
    if (e.mount) this.reinArms(m, P);
    if (!busy && (m.leadK > 0 || e.leads)) this.leadBones(m, e, P, dt, pz);   // (the reins of the horse it leads)
    // 6: (in a fist fight: the guard, brawl.js; out of it, it fades. Sitting, riding, swimming or on the ground: gone at once)
    const guard = e.fight && !busy && !pz && !lying && !e.mount && !e.boat && !e.aboard && !m.swimK && !e.down && !m.rag;
    if (guard || (m.guardK > 0 && !busy && !pz && !lying && !e.mount && !e.boat && !e.aboard && !m.swimK && !e.down && !m.rag)) this.guardBones(m, e, P, dt, guard);
    else if (m.guardK) { m.guardK = 0; m.guardAy = m.ft = m.ftStep = null; m.stW = m.stYaw = m.stK = 0; }
    // 6b: wounds (wounds.js posture, e.woundPose): a hurt arm held and covered by the other hand, a limp; not in a fight
    this.woundBones(m, e, P, dt, !busy && !pz && !lying && !e.mount && !e.boat && !e.aboard && !(m.swimK > 0.3) && !e.down && !m.rag && !e.fight && !(e.bowPull > 0) && !m.fishOn && !e.vault);
    // 7: a gesture (with the arms busy, none); then the reel of a blow taken (C4). In a fight a 'stagger' (another game's word
    // of a blow, or an older game's) is no gesture: the reel, from where the blow came
    if (e.emote?.k === 'stagger' && (e.fight || e.hit?.at > performance.now() - 600)) { if (!(e.hit?.at > performance.now() - 600)) e.hit = this.hitFrom(e); delete e.emote; }
    if (e.emote && !busy) this.emote(m, e, P, dt, !!(game || e.remote));
    this.reel(m, e, P, dt, afoot && !busy);
    // (over a fence: the speed vault, over whatever the walk and the gestures left. In first person only the view: engine.js)
    if (e.vault && afoot && !busy && !(CAM.first && m === this.player)) this.vaultPose(m, e, P);
    // (up onto something: the climb's body, climb3d.js, the hands and the feet on their places in the world)
    if (e.climb && e.climb.t >= 0 && afoot && !(CAM.first && m === this.player)) this.climbPose(m, e, P); else if (m.climbHand) { m.climbHand = 0; for (const H of [P.r?.bones?.handR, P.r?.bones?.handL]) H?.rotation.set(0, 0, 0); }
    // (riding: after the gestures, the rearing horse's grip wins over whatever the gesture did)
    if (e.mount && !e.driving) {
      // (the feet in the irons and the hands on the reins, seatBones; without irons, astride a broader back as before)
      const U = m.horse?.userData;
      if (!this.seatBones(m, e, P, busy)) { const w = ((U?.wk || 1) * (U?.size || 1) - 1) * RIDE.astride; if (w > 0.01) { P.legs[0].rotation.z -= w; P.legs[1].rotation.z += w; } }
      this.riderBones(m, P);
    }
    // (off the horse: the thighs' and the feet's turn about their length, which the walk never writes, back to none)
    if (m.toed && !(e.mount && !e.driving && m.seated)) { const B = P.r?.bones; for (const l of P.legs) l.rotation.y = 0; if (B?.footR) B.footR.rotation.y = B.footL.rotation.y = 0; m.toed = false; }
    // 8: the stance's legs by planted feet
    if (m.stW > 0) this.stanceLegs(m, e, P, dt, m.scene);
    // 9: shivering with cold, standing still and with nothing else to do: shoulders up, arms hugging the chest, a small
    // tremble (an idle layer over the pose, eased in and out). Not in a fight: its hug wiped the guard. The face's mood (H)
    // goes after it
    const shiver = !!m.surf?.shiver && !e.tied && !e.fight && !pz && !lying && !busy && !m.anim && !e.emote && m.speed < 0.3 && !(m.swimK > 0.05) && !e.mount && !e.boat && !e.aboard && !(P.crouch > 0.1);
    m.shivK = (m.shivK || 0) + ((shiver ? 1 : 0) - (m.shivK || 0)) * Math.min(1, dt * (shiver ? SHIVER.in : SHIVER.out));
    if (m.shivK > 0.01) { shiverBones(m, P, m.shivK, this.time, !!(game || e.remote)); m.shivTw = true; }
    else if (m.shivTw) { m.shivTw = false; for (const A of P.arms) A.rotation.y = 0; }
    else m.shivK = 0;
    // 9b: (batch 8 of the people plan, idle.js) the rest pose and the slow sway of whoever is not a player, standing still
    // with nothing else to do; the face's smile and brows
    if (IDLE) {
      const hands = !m.holding && !e.tool && !busy && !m.anim && !e.emote;
      const calm = !e.fight && !(m.guardK > 0) && !m.rag && !e.down && !lying && !(m.shivK > 0.01) && (P.kid || m.speed < 2.8);   // (an adult running: after somebody or away)
      const free = !game && !e.remote && afoot && hands && !e.fight && !(m.guardK > 0) && !(m.shivK > 0.01) && !(P.crouch > 0.05) && !m.reel?.on && !(m.leadK > 0) && !e.leads && !m.fishOn && !m.tr?.on && m.speed < 0.3;
      if (!game && !e.remote) idleBones(m, e, P, free, dt, this.time);
      if (P.mhb) P.mood = game || e.remote ? PLAIN : idleFace((P.moodF ||= {}), m, e, P.kid, dt, calm, m.lookBest === this.me || e.lookTarget === this.me, this.game?.rep?.index);
    }
    // 9c: hands tied behind the back (bounty.js), over whatever the walk and the rest pose left
    if (e.tied || m.tieK) { m.tieK = (m.tieK || 0) + ((e.tied && afoot ? 1 : 0) - (m.tieK || 0)) * Math.min(1, dt * TIED.k); if (m.tieK > 0.01) tiedArms(P, m.tieK); else m.tieK = 0; }
    // 10: the head last: it reads what the gestures left (C)
    this.lookAt(m, e, dt, lying);
    // (the guard's turned hips and a blow's turned trunk do not take the face away from whom they fight)
    if (m.stYaw || m.emTy) P.head.rotation.y -= (m.stYaw || 0) + m.emTy;
    if (m.emHy) P.head.rotation.y += m.emHy;   // (a blow from the side turns the face with it: reel)
  }
  // The speed vault over a fence (speedvault.js, three/vault3d.js): the body, and near the hand on the rail by IK (armPass), the
  // rail where the vault said it is, at its height over the ground there. Another player's too, from their message
  vaultPose(m, e, P) {
    const V = e.vault, w = vaultW(V);
    if (!(w > 0.001)) return;
    vaultBones(P, vaultU(V), V.s, w);
    const hw = vaultHandW(V) * w, sc = m.scene;
    if (!(hw > 0.01) || !sc || !Number.isFinite(V.hx)) return;
    const R = (m.vaultIk ||= { at: new THREE.Vector3(), pole: null, w: 0, V: null, gy: 0 });
    const hx = this.me && sc.kind === 'world' ? nearX(V.hx, this.me.x) : V.hx;
    if (R.V !== V) { R.V = V; R.gy = this.view.groundY(sc, hx, V.hy); }   // (the ground under the hand: once a vault)
    R.at.set(hx, R.gy + V.rail + VAULT_WRIST, V.hy); R.w = hw;
    (m.ik ||= { arm: [null, null] }).arm[plantedArm(V.s)] = R;
  }
  // A climb (climb.js, three/climb3d.js): the trunk and the feet now, the hands asked to armPass. Fading out over its last moment
  climbPose(m, e, P) {
    const C = e.climb, sc = m.scene, world = this.me && sc?.kind === 'world';
    const w = Math.max(0, Math.min(1, Math.min(C.t / 0.08, (C.T - C.t) / 0.12)));
    climbBones(m, P, C, w, x => (world ? nearX(x, this.me.x) : x), (i, x, y, z, k) => {
      const R = ((m.climbIk ||= [0, 1].map(j => ({ at: new THREE.Vector3(), pole: new THREE.Vector3(), w: 0, j })))[i]), s = i === 0 ? -1 : 1;
      R.at.set(x, y, z); R.w = k;
      // (the elbows out to the sides and a little back, never into what is climbed)
      R.pole.set(C.fy * s * 0.9 - C.fx * 0.5, -0.25, -C.fx * s * 0.9 - C.fy * 0.5);
      (m.ik ||= { arm: [null, null] }).arm[i] = R;
    });
  }
  // How high the hips go over the ground at the top of a vault (speedvault.js vaultZ): at hipOver over the rail; at least a little
  // up. In first person, a small dip of the view instead (the eyes are the head's: engine.js firstPerson)
  vaultPeak(m, V, P) {
    if (CAM.first && m === this.player) return -VAULT.fpDip;
    return Math.max(0.04, V.rail + VAULT.hipOver - (P?.hipY || 0.95));
  }
  // A blow somebody takes (plan C4): e.hit = { seq, dx, dy, pow, at } (brawl.js; dx, dy the way the blow goes, pow how hard)
  // pushes two springs, the trunk back or forward (a) and over to a side (s), by where it came from: from the front back, from
  // behind forward, from their right over to their left. A new blow adds to what the springs carry (never a jump back to
  // upright), and they settle by themselves. Laid over the pose: the trunk, the head through the neck, the face turned, the
  // guard giving a little (never off the face), the knees giving; in the guard the hips only go down and the planted feet's
  // legs take it (stanceLegs, after this). m.reel.on while it shows (lean leaves the speed's lean out meanwhile)
  reel(m, e, P, dt, afoot) {
    const R = m.reel || (m.reel = { a: 0, va: 0, s: 0, vs: 0, hp: 0, vhp: 0, hs: 0, vhs: 0, on: false, seq: undefined }), H = e.hit;
    if (!afoot || e.down || m.rag) { R.a = R.va = R.s = R.vs = R.hp = R.vhp = R.hs = R.vhs = 0; R.on = false; R.seq = H?.seq; return; }
    if (H && H.seq !== R.seq) {
      R.seq = H.seq;
      if (performance.now() - (H.at || 0) < 1500) {
        const yaw = P.root.rotation.y + m.root.rotation.y, sy = Math.sin(yaw), cy = Math.cos(yaw), pow = H.pow ?? 1, f = H.dx * sy + H.dy * cy, sd = H.dx * cy - H.dy * sy;
        R.va += f * REEL.kick * pow; R.vs += sd * REEL.side * pow;
        R.vhp += f * REEL.headKick * pow; R.vhs += sd * REEL.headSide * pow;
      }
    }
    if (!R.on && !R.va && !R.vs && !R.a && !R.s && !R.vhs && !R.vhp && !R.hs && !R.hp) return;
    // (in small steps: the bones of somebody far are posed with dt up to half a second, and one step that long blows up)
    const n = Math.min(80, Math.ceil(dt / 0.008)), h = dt / Math.max(1, n), w2 = REEL.w * REEL.w, c = 2 * REEL.z * REEL.w, W2 = REEL.hw * REEL.hw, C = 2 * REEL.hz * REEL.hw;
    for (let i = 0; i < n; i++) {
      R.va += (-w2 * R.a - c * R.va) * h; R.a += R.va * h; R.vs += (-w2 * R.s - c * R.vs) * h; R.s += R.vs * h;
      R.vhp += (-W2 * R.hp - C * R.vhp) * h; R.hp += R.vhp * h; R.vhs += (-W2 * R.hs - C * R.vhs) * h; R.hs += R.vhs * h;
    }
    const cap = (v, k) => Math.max(-k, Math.min(k, v));
    R.a = cap(R.a, REEL.max); R.s = cap(R.s, REEL.max); R.hp = cap(R.hp, REEL.hmax); R.hs = cap(R.hs, REEL.hmax);
    if (Math.abs(R.a) + Math.abs(R.s) + Math.abs(R.hp) + Math.abs(R.hs) < 1e-3 && Math.abs(R.va) + Math.abs(R.vs) + Math.abs(R.vhp) + Math.abs(R.vhs) < 1e-2) { R.a = R.va = R.s = R.vs = R.hp = R.vhp = R.hs = R.vhs = 0; R.on = false; return; }
    const a = R.a, s = R.s, g = Math.min(1, Math.hypot(a, s) / 0.3), B = P.r?.bones;
    R.on = g > 0.05 || Math.abs(R.hs) + Math.abs(R.hp) > 0.03;
    P.torso.rotation.x += 0.75 * a;
    if (B?.neck) { B.neck.rotation.x += 0.4 * 0.5 * a; P.head.rotation.x += 0.6 * 0.5 * a; } else P.head.rotation.x += 0.5 * a;
    // (from a side the trunk bends through the waist and the chest both, and the hips give the other way a little: one bone
    // bent alone read as a shrug, review 2026-12-04)
    P.torso.rotation.z -= 0.6 * s; P.head.rotation.z -= 0.4 * s;
    if (B?.spine) B.spine.rotation.z -= 0.35 * s;
    m.emHy += s;
    // (the head, a stiffer spring of its own: it snaps first and further, the face turned away with the blow, plan C4's next step)
    P.head.rotation.x += 0.5 * R.hp; P.head.rotation.z -= 0.7 * R.hs; m.emHy += 1.1 * R.hs;
    for (let i = 0; i < 2; i++) {
      if (i === P.toolArm && m.holdTool) continue;
      const A = P.arms[i], F = P.fore?.[i];
      A.rotation.x += 0.25 * g; A.rotation.z += (i === 0 ? -1 : 1) * 0.15 * g;
      if (F) F.rotation.x = Math.min(-0.05, F.rotation.x + 0.35 * g);
    }
    // (the side it came from: that arm knocked down and out of the guard a little, s > 0 from their right)
    const hit = s > 0 ? 0 : 1, hk = Math.min(1, Math.abs(s) / 0.3);
    if (!(hit === P.toolArm && m.holdTool) && P.arms[hit]) { P.arms[hit].rotation.x += 0.35 * hk; P.arms[hit].rotation.z += (hit === 0 ? -1 : 1) * 0.2 * hk; }
    // (the knees: in the guard the hips go down and the planted feet's legs bend for it; out of it, bent here)
    const kk = P.kid ? KID_REF : 1;
    P.body.position.x -= 0.04 * s / kk;
    if (m.stW > 0.01) P.body.position.y -= 0.03 * g / kk;
    else { for (const l of P.legs) l.rotation.x -= 0.10 * g; for (const k of P.shins || []) k.rotation.x += 0.20 * g; P.body.position.y -= 0.004 * g / kk; }
  }
  // Where a blow came from for a body told only that it took one (a 'stagger' of another game): from whoever stands nearest
  // within reach, else from the front
  hitFrom(e) {
    let best = null, bd = 2.5;
    for (const o of this.around || []) {
      if (o === e || !(o === this.me || o.look)) continue;
      const d = Math.hypot(nearX(o.x, e.x) - e.x, o.y - e.y);
      if (d > 0.05 && d < bd) { bd = d; best = o; }
    }
    const f = facing(e) ?? 0, dx = best ? e.x - nearX(best.x, e.x) : -Math.sin(f), dy = best ? e.y - best.y : -Math.cos(f), l = Math.hypot(dx, dy) || 1;
    return { seq: (e.hit?.seq || 0) + 1, dx: dx / l, dy: dy / l, pow: 1, at: performance.now() };
  }
  // What the world has left on this person's body (body.surface()'s shape, 0..1), or null: the player's from their Body;
  // another player's from their messages (RemotePlayer.grime: the unpacked st.bd, or the packed int); a neighbour's, a
  // fixed one by trade if they have it (PEOPLE grime)
  surfaceOf(m, e) {
    if (m === this.player) return this.game?.body?.surface?.() || null;
    const g = e.grime;
    if (typeof g === 'number') { if (g !== m.grimeN) { m.grimeN = g; if (g > 0) unpackBd(g, (m.grimeS ||= {})); } return g > 0 ? m.grimeS : null; }
    return g && typeof g === 'object' ? g : null;
  }
  // The foam over the tub's water while this person bathes (pz: the bath pose, or null to hide it): made the first time,
  // on the person's root, so it turns with them and goes where their bath goes (models.js bathFoam, shared)
  foam(m, P, pz) {
    if (pz && !m.foam) P.root.add((m.foam = bathFoam()));
    if (!m.foam) return;
    m.foam.visible = !!pz;
    // (at the water: the root is BATH_HIP + h over the tub's ground, minus the hip; the water is TUB.water over it)
    if (pz) m.foam.position.set(0, TUB.water - (pz.h || 0) - BATH_HIP * (P.kid ? KID_REF : 1) + P.hipY, 0);
  }

  // A gesture to say something with the body (social.js: greeting, nodding, a shrug, provoking…), on top of the pose: it
  // eases in and out, and ends by itself (then animate() puts the arms back). e.emote = { k, t }. A player (player: true)
  // uses the free arm, the left one (the right holds the tool, or the reins on a horse), and the two-arm ones only with an
  // empty hand; the neighbors, the right one; a row with its arm (the strikes), that one. Swimming, none. Its channels: see
  // EMOTES (plan C1)
  emote(m, e, P, dt, player) {
    const a = e.emote;
    let E = EMOTES[a.k];
    if (!E || m.swimK > 0.5) { delete e.emote; m.emLast = null; if (m.emTw) { m.emTw = false; this.armsY(m, P); } return; }
    // (a blow of the right hand is refused to whoever holds a tool in it, a hired hand's hammer too: the left's jab instead.
    // brawl.js never asks for it; another player's game might. A row with swap (the blow on the ground) goes to the other hand)
    let swap;
    if (E.arm === P.toolArm && (m.holding || e.tool)) { if (E.swap) swap = 1 - E.arm; else E = EMOTES.punch; }
    a.t += dt;
    // (a blow at somebody drawn here, a.to (brawl.js, never sent): how much higher their head is than this one's, from the
    // bones as last drawn, so it meets the chin of a tall one or a short one, guard or not)
    if (HUGS.has(a.k)) m.ik ||= { arm: [null, null] };   // (the palms on the other's back: armPass embrace)
    if (a.to && (STRIKES[a.k] || HUGS.has(a.k))) { const o = this.models.get(a.to)?.person?.r?.bones?.head, h = P.r?.bones?.head; if (o && h) a.aim = Math.max(-0.8, Math.min(0.5, o.getWorldPosition(STEP_V).y - h.getWorldPosition(STEP_W).y)); }
    const k = Math.min(1, a.t / E.dur), tin = E.in ?? 0.18 * E.dur, tout = E.out ?? 0.22 * E.dur;
    const w = Math.max(0, Math.min(1, a.t / tin, (E.dur - a.t) / tout)), sm = w * w * (3 - 2 * w);
    // (tool: the hand with the tool in it, the right one, as the brush is held there: see hold. Eating with a tool in the right
    // hand, the food is in the left: hold, m.food2)
    // (a.arm: the hand a gesture of the fight is drawn with, its own blow's: brawl.js windup. a.one: which one it went to, for
    // the rows whose trunk turns by it)
    const off = 1 - P.toolArm, one = a.one = swap ?? a.arm ?? E.arm ?? (E.tool ? (m.food2 ? off : P.toolArm) : player ? off : P.toolArm);
    const arms = E.both && !(player && m.holding) ? [0, 1] : [one], ride = !!e.mount, gy = m.guardAy;
    // (begun over another gesture still drawn, a blow cut short: the arms from how that one left them, over EM_FADE, not from
    // the walk's or the guard's pose: no drop of a frame)
    const L = m.emLast;
    if (L && L.a !== a && L.w > 0.05 && this.time - L.at < 0.2) m.emFade = { a, t: 0, r: L.r.map(v => v.slice()) };
    const Fd = m.emFade?.a === a ? m.emFade : null;
    if (Fd) {
      Fd.t += dt;
      const f = 1 - ease(Math.min(1, Fd.t / EM_FADE));
      if (f > 0) for (let i = 0; i < 2; i++) { const A = P.arms[i], F = P.fore?.[i], r = Fd.r[i]; A.rotation.x += (r[0] - A.rotation.x) * f; A.rotation.y += (r[1] - A.rotation.y) * f; A.rotation.z += (r[2] - A.rotation.z) * f; if (F) F.rotation.x += (r[3] - F.rotation.x) * f; }
      else m.emFade = null;
    }
    for (const i of arms) {
      const q = E.pose(k, i === 0 ? -1 : 1, ride, a.amp, a), A = P.arms[i], F = P.fore?.[i];
      if (q.ax !== undefined) A.rotation.x += (q.ax - A.rotation.x) * sm;
      if (q.az !== undefined) A.rotation.z += (q.az - A.rotation.z) * sm;
      // (from the guard's twist of that arm, if there is one: or the fist jumps at the start and the end of a blow)
      if (q.ay !== undefined) { const g0 = gy?.[i] || 0; A.rotation.y = g0 + (q.ay - g0) * sm; m.emTw = true; }
      if (F && q.fx !== undefined) F.rotation.x += (q.fx - F.rotation.x) * sm;
      // (added on top of what the arm does: a blow taken)
      if (q.dax) A.rotation.x += q.dax * sm;
      if (q.daz) A.rotation.z += (i === 0 ? -1 : 1) * q.daz * sm;
      if (F && q.dfx) F.rotation.x = Math.min(-0.05, F.rotation.x + q.dfx * sm);
    }
    const q = E.pose(k, 1, ride, a.amp, a);   // (the body's channels as they always were: with the left's side)
    if (m.emTw && (q.ay === undefined || k >= 1)) { m.emTw = false; this.armsY(m, P); }
    // (the legs and the hips too, for those that go down: picking up, a chest; per leg, [right, left], for a knee that gives)
    const pair = v => Array.isArray(v) ? v : [v, v], B = P.r?.bones;
    if (!ride) {
      if (q.lx) { const v = pair(q.lx); P.legs.forEach((l, i) => { l.rotation.x += v[i] * sm; }); }
      if (q.kx && P.shins) { const v = pair(q.kx); P.shins.forEach((sh, i) => { sh.rotation.x += v[i] * sm; }); }
      // (the absolute legs by legW of the envelope too: going down on a knee and back up in its own time, plan C7)
      const lw = sm * (q.legW ?? 1);
      if (q.lxAbs) { const v = pair(q.lxAbs); P.legs.forEach((l, i) => { l.rotation.x += (v[i] - l.rotation.x) * lw; }); }
      if (q.kxAbs && P.shins) { const v = pair(q.kxAbs); P.shins.forEach((sh, i) => { sh.rotation.x += (v[i] - sh.rotation.x) * lw; }); }
      if (q.footAbs && B) { const v = pair(q.footAbs); [B.footR, B.footL].forEach((f, i) => { if (f && v[i] !== null) f.rotation.x += (v[i] - f.rotation.x) * lw; }); }
      // (kneel: the hips down to a knee on the ground, KNEEL, the thigh at its angle: worked from this body's own thigh)
      if (q.kneel && P.body && P.shins) { const kk = P.kid ? KID_REF : 1, Lt = P.shins[0].position.length(); P.body.position.y -= Math.max(0, P.hipY / kk - (Lt * Math.cos(KNEEL.thigh) + KNEEL.knee / kk)) * q.kneel * sm; }
      if (q.drop && P.body) P.body.position.y -= q.drop * sm * (P.kid ? 0.6 : 1);
      // (the hip forward: in the guard its planted feet keep the soles where they are (stanceLegs, after this); out of it, both
      // thighs turned back as far, the feet staying)
      if (q.sz && P.body) { const d = q.sz * sm; P.body.position.z += d / (P.kid ? KID_REF : 1); if (!(m.stW > 0.01)) { const t = Math.asin(Math.max(-0.5, Math.min(0.5, d / 0.80))); for (const l of P.legs) l.rotation.x += t; } }
    }
    if (q.hx) { if (E.neck && B?.neck) { B.neck.rotation.x += 0.4 * q.hx * sm; P.head.rotation.x += 0.6 * q.hx * sm; } else P.head.rotation.x += q.hx * sm; }
    // (the trunk bends along the back and, deep enough, from the hip with the feet kept put: plan F3. Riding, seated or in a
    // boat the hip stays on its seat: spine and chest only)
    if (q.tx) bendTrunk(P, q.tx * sm, !ride && !e.pose && !e.boat && !e.aboard);
    // (the trunk's turn, shared by the spine and the chest (+ brings the right shoulder forward); the fist that is not
    // throwing turned back as far, so it stays before the face; the head keeps to the front, poseBones)
    if (q.ty) {
      const y = q.ty * sm;
      if (B?.spine) { B.spine.rotation.y += 0.4 * y; P.torso.rotation.y += 0.6 * y; } else P.torso.rotation.y += y;
      m.emTy = y;
      if (!E.both && !(1 - one === P.toolArm && m.holdTool)) P.arms[1 - one].rotation.y -= 0.8 * y;
    }
    if (q.tz) P.torso.rotation.z += q.tz * sm;
    if (q.hy) m.emHy = q.hy * sm;
    P.head.rotation.z = (q.hz || 0) * sm;
    // (what is in that hand tipped up: drinking from the canteen. hold puts the right one back each pose; the left only holds a
    // food, untipped)
    if (q.tilt !== undefined) { const h = one === P.toolArm ? m.hand : m.hand2; if (h) h.rotation.x = k >= 1 ? 0 : q.tilt * sm; }
    // (how this left the arms, for a gesture begun over it)
    const Ls = (m.emLast ||= { r: [[0, 0, 0, 0], [0, 0, 0, 0]] });
    Ls.a = a; Ls.w = sm; Ls.at = this.time;
    for (let i = 0; i < 2; i++) { const A = P.arms[i], r = Ls.r[i]; r[0] = A.rotation.x; r[1] = A.rotation.y; r[2] = A.rotation.z; r[3] = P.fore?.[i]?.rotation.x ?? 0; }
    if (k >= 1) { delete e.emote; P.head.rotation.z = 0; }
  }
  // The arms' turn about their length back to the guard's (0 out of it), at a gesture's end
  armsY(m, P) { P.arms.forEach((A, i) => { A.rotation.y = m.guardAy?.[i] || 0; }); }

  // Leaning with the weight (on foot): forward as the speed grows, a little back as it falls, more forward running; to the side
  // into a turn, by how fast it turns and how fast it goes
  // The forward lean is shared by the hip (the legs turned back against it: the feet stay put), the spine and the chest; the
  // head takes back half of it. The gaits' own pitch is persona.js's (WEIGHT.jog/run 0). Staggering from a blow (or reeling), or throwing one (its step in),
  // no lean: the speed has no sign, and a shove backwards would read as a start and pitch the chest forward
  lean(m, e, P, afoot, dt) {
    if (!afoot) { m.leanF = m.leanR = 0; m.spWas = m.speed; return; }
    const acc = dt > 0 && e.emote?.k !== 'stagger' && !STRIKES[e.emote?.k] && !m.reel?.on ? (m.speed - (m.spWas ?? m.speed)) / dt : 0;
    m.spWas = m.speed;
    m.accS = (m.accS || 0) + (acc - (m.accS || 0)) * Math.min(1, dt * 6);
    const cl = (v, a) => Math.max(-a, Math.min(a, v)), k = Math.min(1, dt * 8);
    const fw = cl(m.accS * WEIGHT.accLean + (m.speed > WEIGHT.runV ? WEIGHT.run : m.speed > WEIGHT.jogV ? WEIGHT.jog : 0), WEIGHT.leanMax), r = cl(-m.turnW * m.speed * WEIGHT.roll, WEIGHT.rollMax);
    m.leanF = (m.leanF || 0) + (fw - (m.leanF || 0)) * k;
    m.leanR = (m.leanR || 0) + (r - (m.leanR || 0)) * k;
    const f = m.leanF, sp = P.r?.bones?.spine;
    P.body.rotation.x += 0.3 * f; for (const l of P.legs) l.rotation.x -= 0.3 * f;
    if (sp) sp.rotation.x += 0.35 * f;
    if (P.torso) { P.torso.rotation.x += (sp ? 0.35 : 0.7) * f; P.torso.rotation.z += m.leanR; }
    if (P.head) P.head.rotation.x -= f * 0.5;
  }
  // The feet on the ground where it slopes (standing and walking, near): the hips down as far as the lower foot, the other
  // leg bent as much as its ground is higher. Read from where the feet were drawn last (a frame before: it does not show)
  footIK(m, e, P, scene, x, z, pz, lying, dt) {
    const B = P.r?.bones;
    // (up on something, climb.js: what is under the feet is that, a roof's slope or a bonnet's, the soles along it)
    const up = !!e.perch && !e.remote && e.z - e.floor < 0.03 && !!e.topsNear;
    // (not on the way into a pose or out of it, trFrame: the feet are not planted yet, and its bones start from how they were)
    const on = !!B?.footL && !pz && !lying && !(m.tr?.on && (!m.tr.veh || m.tr.veh === 'car')) && !e.mount && !e.boat && !e.aboard && !(m.swimK > 0.1) && !e.down && !m.rag && !e.climb && (up || (!(e.z > 0.03) && !(e.floor > 0))) && !e.tower && m.speed < WEIGHT.ikSpeed && !(m.stW > 0.01);   // (in the guard its own planted feet: stanceLegs)
    let drop = 0, hl = 0, hr = 0, tilt = 0;
    if (on) {
      const gy = this.view.groundY(scene, x, z), g0 = up ? gy + e.z : gy, list = up ? e.topsNear(scene) : null, ground = up ? (a, b) => standAt(list, a, b, g0 + 0.4)?.h ?? g0 : (a, b) => this.view.groundY(scene, a, b), cl = v => Math.max(-WEIGHT.ikMax, Math.min(WEIGHT.ikMax, v));
      B.footL.getWorldPosition(IK.a); B.footR.getWorldPosition(IK.b);
      const dl = cl(ground(IK.a.x, IK.a.z) - g0), dr = cl(ground(IK.b.x, IK.b.z) - g0);
      if (up) { const yaw = P.root.rotation.y + m.root.rotation.y, a = Math.sin(yaw) * 0.12, b = Math.cos(yaw) * 0.12; tilt = Math.atan(cl(ground(x + a, z + b) - ground(x - a, z - b)) / 0.24); }
      drop = Math.min(0, dl, dr); hl = dl - drop; hr = dr - drop;
    }
    const k = Math.min(1, dt * 12);
    m.ikDrop = (m.ikDrop || 0) + (drop - (m.ikDrop || 0)) * k; m.ikL = (m.ikL || 0) + (hl - (m.ikL || 0)) * k; m.ikR = (m.ikR || 0) + (hr - (m.ikR || 0)) * k; m.ikTilt = (m.ikTilt || 0) + (tilt - (m.ikTilt || 0)) * k;
    if (Math.abs(m.ikTilt) > 0.01) for (const F of [B?.footL, B?.footR]) if (F) F.rotation.x -= m.ikTilt;
    // (P.legs, P.shins: [right, left]. Not on a way, whose bones start from the drawn ones, IK and all)
    if (!(m.tr?.on && (!m.tr.veh || m.tr.veh === 'car'))) for (const [i, h, foot] of [[1, m.ikL, B?.footL], [0, m.ikR, B?.footR]]) {
      if (!(h > 0.004)) continue;
      const a = Math.min(0.8, h / WEIGHT.legLen);
      P.legs[i].rotation.x -= a * 0.9; if (P.shins?.[i]) P.shins[i].rotation.x += a * 1.8; if (foot) foot.rotation.x -= a * 0.9;
    }
  }
  // Wounds (plan S1, wounds.js posture): the hurt arm a little bent and in, the other hand on the wound (an IK request,
  // resolved in armPass with the body where it is drawn) unless it holds a tool; and a limp: the hurt leg's step shorter and
  // the body sinking over it while it bears the weight. Eased in and out at 4/s
  woundBones(m, e, P, dt, ok) {
    const W = e.woundPose;
    if (W) m.woundLast = W;
    m.woundK = (m.woundK || 0) + ((ok && W ? 1 : 0) - (m.woundK || 0)) * Math.min(1, dt * 4);
    const L = m.woundLast, k = m.woundK;
    if (!(k > 0.01) || !L) { m.woundK = 0; return; }
    if (L.leg >= 0 && L.lk > 0 && P.legs?.[L.leg]) {
      const h = L.leg, lk = L.lk * k, s = h === 0 ? -1 : 1, moving = Math.min(1, Math.abs(m.speed || 0) / 1.2);
      P.legs[h].rotation.x *= 1 - 0.45 * lk;
      // (the hurt leg bears the weight while the other swings forward: negative x is forward)
      const bear = Math.max(0, Math.min(1, -P.legs[1 - h].rotation.x / 0.45)) * moving;
      P.body.rotation.z += s * 0.07 * lk * bear;
      P.torso.rotation.x += 0.06 * lk * bear;
    }
    if (L.arm >= 0 && P.arms?.[L.arm]) {
      const i = L.arm, j = 1 - i, s = i === 0 ? -1 : 1, A = P.arms[i], F = P.fore?.[i];
      A.rotation.x += (-0.35 - A.rotation.x) * k; A.rotation.z += (-s * 0.12 - A.rotation.z) * k;
      if (F) F.rotation.x += (-1.05 - F.rotation.x) * k;
      const B = P.r?.bones, free = !(j === P.toolArm && (m.holdTool || m.holding || m.anim));
      const a = L.fore ? (i === 0 ? B?.foreR : B?.foreL) : (i === 0 ? B?.armR : B?.armL);
      const b = L.fore ? (i === 0 ? B?.handR : B?.handL) : (i === 0 ? B?.foreR : B?.foreL);
      if (free && a && b) { const R = (m.woundReq ||= { at: new THREE.Vector3(), pole: null, w: 0 }); R.i = j; R.a = a; R.b = b; R.w = k; m.ik ||= { arm: [null, null] }; }
    }
  }
  // The guard of a fist fight (brawl.js, e.fight; plan C3): orthodox, the left side ahead (GUARD, STANCE), eased in at 5/s and
  // out at 4/s (on: in a fight; out of it, k fading). Walking it holds, sprinting the fists come down. The hips turn and the
  // feet are planted (stanceLegs, after the gestures) while standing, stepping slowly or throwing a blow: m.stW, how much.
  // The tool's arm is left to hold
  guardBones(m, e, P, dt, on) {
    const k = (m.guardK = on ? Math.min(1, (m.guardK || 0) + dt * 5) : Math.max(0, (m.guardK || 0) - dt * 4));
    if (!(k > 0)) { m.guardK = 0; m.guardAy = m.ft = m.ftStep = null; m.stW = m.stYaw = m.stK = 0; return; }
    const w = k * k * (3 - 2 * k) * (1 - smoothstep(2.6, 4.2, m.speed)), gy = (m.guardAy ||= [0, 0]);
    for (let i = 0; i < 2; i++) {
      gy[i] = 0;
      if (i === P.toolArm && m.holdTool) continue;
      const A = P.arms[i], G = GUARD[i], F = P.fore?.[i];
      A.rotation.x += (G.ax - A.rotation.x) * w; A.rotation.z += (G.az - A.rotation.z) * w; A.rotation.y = gy[i] = G.ay * w;
      if (F) F.rotation.x += (G.fx - F.rotation.x) * w;
    }
    // (the stance: with a blow, or under a stroll; crouched, or a gesture with legs of its own, none)
    const ek = e.emote?.k, want = P.crouch > 0.01 || EMOTES[ek]?.nostance ? 0 : STRIKES[ek] || Math.abs(m.speed) < 1.2 ? 1 : 0;
    m.stK = (m.stK || 0) + (want - (m.stK || 0)) * Math.min(1, dt * 8);
    // (the hips turn with the planted feet; what the legs do not take, the spine does: the shoulders always turned, or a blow
    // would go 13-20 cm aside whenever the stance lets go)
    const wl = (m.stW = w * m.stK), sp = P.r?.bones?.spine;
    P.body.rotation.y += STANCE.yaw * wl;
    if (sp) sp.rotation.y += STANCE.yaw * (w - wl); else P.torso.rotation.y += STANCE.yaw * (w - wl);
    m.stYaw = STANCE.yaw * w;
    bendTrunk(P, STANCE.lean * w, false);
    P.head.rotation.x += STANCE.chin * w;
  }
  // The guard's legs (plan C3): each foot planted in the world (m.ft, [right, left], x and z of the ankle) until it is too far
  // from its home (STANCE.home, turned with the body), then a short step there and a little past; the hips a little lower,
  // bobbing; the legs to the planted feet by legIK, the rear heel up. By m.stW over the walk's legs. Called after the gestures
  // (a blow's hip forward, sz, is taken by the knees and the feet stay) with the root where it is drawn this frame
  stanceLegs(m, e, P, dt, scene) {
    const B = P.r?.bones, wl = m.stW, par = P.body?.parent;
    if (!(wl > 0.002) || !B?.footL || !B.footR || !par || !P.shins || e.z - (e.floor || 0) > 0.03) { m.ft = m.ftStep = null; return; }
    // (the ankle's height over the sole in the hips' parent's frame: the lower one of the walk's pose, measured standing)
    const lo = Math.min(ankleIn(P, 0, STEP_V).y, ankleIn(P, 1, STEP_W).y);
    if (m.ankH === undefined || Math.abs(m.speed) < 0.3) m.ankH = m.ankH === undefined ? lo : m.ankH + (lo - m.ankH) * Math.min(1, dt * 5);
    P.root.updateWorldMatrix(true, false);
    const R = P.root.matrixWorld, hs = (P.height || 1.75) / 1.75, home = STANCE.home.map(([x, z]) => { const v = STEP_V.set(x * hs, 0, z * hs).applyMatrix4(R); return [v.x, v.z]; });
    const ft = m.ft || (m.ft = home.map(h => h.slice())), S = m.ftStep || (m.ftStep = [null, null]), dist = i => Math.hypot(home[i][0] - ft[i][0], home[i][1] - ft[i][1]);
    for (let i = 0; i < 2; i++) if (dist(i) > STANCE.lost) { ft[i] = home[i].slice(); S[i] = null; }
    // (a step: from where the foot was to its home and a little past along the way, eased, lifted midway)
    for (let i = 0; i < 2; i++) if (S[i] && (S[i].u += dt / STANCE.stepT) >= 1) { ft[i] = S[i].to; S[i] = null; }
    if (!S[0] || !S[1]) {
      const busy = S[0] || S[1], free = busy ? (S[0] ? 1 : 0) : dist(0) > dist(1) ? 0 : 1;
      if ((!busy || busy.u > 0.6) && !S[free] && dist(free) > STANCE.far * hs) {
        const d = dist(free), ux = (home[free][0] - ft[free][0]) / d, uz = (home[free][1] - ft[free][1]) / d, o = Math.min(STANCE.over * hs, 0.5 * d);
        S[free] = { u: 0, from: ft[free].slice(), to: [home[free][0] + ux * o, home[free][1] + uz * o] };
      }
    }
    // (the hips lower, before the legs: the knees take it and the bob, the feet stay)
    par.updateWorldMatrix(true, false);
    const s0 = par.matrixWorld.getMaxScaleOnAxis() || 1;
    P.body.position.y -= (STANCE.sink * hs + STANCE.bob * hs * wl * (0.5 + 0.5 * Math.sin(2 * Math.PI * STANCE.bobHz * this.time))) * wl / s0;
    P.body.updateMatrix();
    STEP_M.copy(P.body.matrix).invert();
    const inv = STEP_I.copy(par.matrixWorld).invert(), g0 = scene && this.view?.groundY ? this.view.groundY(scene, R.elements[12], R.elements[14]) : null;
    for (let i = 0; i < 2; i++) {
      const st = S[i], u = st ? ease(Math.min(1, st.u)) : 0, x = st ? st.from[0] + (st.to[0] - st.from[0]) * u : ft[i][0], z = st ? st.from[1] + (st.to[1] - st.from[1]) * u : ft[i][1];
      // (the ground under that foot, near the root's: a step on a slope)
      const gy = g0 === null ? R.elements[13] : R.elements[13] + Math.max(-0.15, Math.min(0.15, this.view.groundY(scene, x, z) - g0));
      const t = STEP_W.set(x, gy + (st ? STANCE.lift * hs * Math.sin(Math.PI * Math.min(1, st.u)) : 0), z).applyMatrix4(inv);
      t.y += m.ankH;
      t.applyMatrix4(STEP_M);
      const Lg = P.legs[i], Sh = P.shins[i], Ft = i === 0 ? B.footR : B.footL, Tw = i === 0 ? B.toeR : B.toeL;
      const lx = Lg.rotation.x, ly = Lg.rotation.y, lz = Lg.rotation.z, kx = Sh.rotation.x, fx = Ft.rotation.x;
      if (!legIK(P, i, t, P.body.rotation.x)) continue;
      // (the rear heel up, its toes flat)
      if (i === 0) { Ft.rotation.x += STANCE.heel; if (Tw) Tw.rotation.x += (-STANCE.heel - Tw.rotation.x) * wl; }
      if (wl < 1) { Lg.rotation.set(lx + (Lg.rotation.x - lx) * wl, ly + (Lg.rotation.y - ly) * wl, lz + (Lg.rotation.z - lz) * wl); Sh.rotation.x = kx + (Sh.rotation.x - kx) * wl; Ft.rotation.x = fx + (Ft.rotation.x - fx) * wl; }
    }
  }
  // Swimming: where the person's root goes (the height of their feet when standing), with the stroke they are in
  // (m.swimS: its moment p, from 0 to 1, and s, how much they swim from 0, still, to 1). The stroke follows how far they
  // advance (one every 1.6 m) and, still, goes slowly. bed: the bottom, which it does not go below. On the way, the drops
  // and the sound of each stroke
  swimY(m, e, P, dt, bed) {
    const S = (m.swimS ||= { p: Math.random(), s: 0 }), was = S.p, wl = m.wl ?? waterY(e.x, e.y), up = wl + 0.012;   // (wl: the level of the water it is in)
    S.s += (Math.min(1, m.speed / 1.0) - S.s) * Math.min(1, dt * 3);
    S.p = (S.p + dt * Math.max(0.45, m.speed / 1.6)) % 1;
    // (diving: how much of the dive pose (k), the vertical speed eased (v, + down) and the kick's phase (ph))
    const under = (e.sink || 0) + (e.dive || 0), D = (m.diveS ||= { k: 0, v: 0, ph: 0, last: under });
    if (m.swimK < 0.05) D.v = 0;   // (just in the water: what it was diving before is not a speed)
    else if (dt > 0) { const v = Math.max(-2, Math.min(2, (under - D.last) / dt)); D.v += (v - D.v) * Math.min(1, dt * 4); }
    D.last = under; D.k = smoothstep(DIVE_POSE[0], DIVE_POSE[1], e.dive || 0);
    D.ph = (D.ph + dt * (0.9 + 1.6 * Math.min(1, Math.abs(D.v)))) % 1;
    const loud = under <= QUIET;   // (under water: no drops, no rings and no sound of strokes)
    if (loud && m.swimK > 0.9 && S.s > 0.3 && this.game?.gather) {
      const yaw = P.root.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
      // (on bringing the hands out in front and on closing the legs, behind; the player, besides, hears it)
      if (passed(was, S.p, 0.5)) { this.game.gather.splash(e.x + fx * 0.75, e.y + fz * 0.75, 3, 0.6, wl); this.view.fx.rippleAt(m.root.position.x + fx * 0.55, m.root.position.z + fz * 0.55, 1.3, 0.5, up); }
      if (passed(was, S.p, 0.66)) { this.game.gather.splash(e.x - fx * 0.95, e.y - fz * 0.95, 4, 0.7, wl); if (m === this.player) Audio.swim(); }
    } else if (loud && m.swimK > 0.9 && passed(was, S.p, 0.25)) this.view.fx.rippleAt(m.root.position.x, m.root.position.z, 1.0, 0.35, up);   // (floating: a soft ripple at each sway)
    // (diving, the hip goes from where it floats to where it strokes, so stopping or stroking does not lift it or drop it)
    const s = S.s, float = SWIM_HIP.tread + 0.025 * Math.sin(S.p * Math.PI * 2) + (SWIM_HIP.stroke - keys(BRAZA.rise, S.p) - SWIM_HIP.tread) * s;
    const hip = float + (SWIM_HIP.stroke - float) * D.k + under, flat = Math.max(s, D.k);
    let y = wl - hip - P.hipY;
    if (bed !== null) y = Math.max(y, bed + SWIM_BED.tread + (SWIM_BED.stroke - SWIM_BED.tread) * flat - P.hipY);
    return y;
  }
  // The swimming pose, over the current one by how much they swim (m.swimK): still, floating upright (the legs out of
  // step, like an eggbeater, and the hands open, sculling); swimming, breaststroke (BRAZA). What is written is the whole
  // value, it is not added: animate() sets it all again at each pose
  swimBones(m, P) {
    const b = P.r.bones, S = m.swimS || { p: 0, s: 0 }, K = m.swimK, s = S.s, p = S.p, TAU = Math.PI * 2, w = Math.sin(p * TAU);
    const L = (v0, tread, stroke) => v0 + (tread + (stroke - tread) * s - v0) * K;
    b.body.rotation.set(L(b.body.rotation.x, 0.32 + 0.03 * w, keys(BRAZA.pitch, p)), L(b.body.rotation.y, 0, 0), L(b.body.rotation.z, 0, 0));
    b.spine.rotation.x = L(b.spine.rotation.x, 0.04, keys(BRAZA.spine, p));
    b.torso.rotation.x = L(b.torso.rotation.x, 0, 0);
    b.neck.rotation.x = L(b.neck.rotation.x, -0.2, keys(BRAZA.neck, p));
    b.head.rotation.x = L(b.head.rotation.x, -0.12, keys(BRAZA.head, p));
    for (const [side, sg, off] of [['L', 1, 0], ['R', -1, 0.5]]) {
      const A = b['arm' + side], F = b['fore' + side], G = b['leg' + side], K2 = b['shin' + side], Ft = b['foot' + side], q = (p + off) * TAU;
      A.rotation.set(L(A.rotation.x, -0.7 + 0.12 * w, keys(BRAZA.armX, p)), L(A.rotation.y, 0, 0), L(A.rotation.z, sg * (0.95 + 0.3 * w), sg * keys(BRAZA.armZ, p)));
      F.rotation.x = L(F.rotation.x, -0.7 + 0.25 * Math.sin(p * TAU + 1), keys(BRAZA.foreX, p));
      G.rotation.x = L(G.rotation.x, -0.75 + 0.3 * Math.sin(q), keys(BRAZA.legX, p));
      G.rotation.z = L(G.rotation.z, sg * (0.35 + 0.1 * Math.sin(q)), sg * keys(BRAZA.legZ, p));
      K2.rotation.x = L(K2.rotation.x, 1.3 + 0.5 * Math.sin(q + 1.2), keys(BRAZA.shinX, p));
      if (Ft) Ft.rotation.x = L(Ft.rotation.x, 0.1, keys(BRAZA.footX, p));
    }
    this.diveBones(m, P);
  }
  // Diving, over the swimming pose: still or going up and down, horizontal with the arms forward and the legs kicking (a
  // flutter kick, faster while it moves up or down); stroking forwards, the breaststroke stays. Going down, the body and
  // the head tilt down; coming up, the body tilts up (m.diveS, from swimY)
  diveBones(m, P) {
    const D = m.diveS, K = m.swimK;
    if (!D || !(D.k > 0.001)) return;
    const b = P.r.bones, s = (m.swimS || { s: 0 }).s, k = D.k * (1 - s) * K, tk = D.k * K, TAU = Math.PI * 2;
    const down = Math.max(0, Math.min(1, D.v / 1.5)), up = Math.max(0, Math.min(1, -D.v / 1.8));
    const amp = DIVE.kick * (0.45 + 0.55 * Math.min(1, Math.abs(D.v) + 0.2 * (1 - s)));
    const mix = (o, v) => o + (v - o) * k;
    if (k > 0.001) {
      b.body.rotation.x = mix(b.body.rotation.x, DIVE.pitch);
      b.body.rotation.y = mix(b.body.rotation.y, 0); b.body.rotation.z = mix(b.body.rotation.z, 0);
      b.spine.rotation.x = mix(b.spine.rotation.x, 0.05);
      b.neck.rotation.x = mix(b.neck.rotation.x, DIVE.neck);
      b.head.rotation.x = mix(b.head.rotation.x, DIVE.headX);
      for (const [side, sg, off] of [['L', 1, 0], ['R', -1, 0.5]]) {
        const A = b['arm' + side], F = b['fore' + side], G = b['leg' + side], S2 = b['shin' + side], Ft = b['foot' + side], q = (D.ph + off) * TAU;
        A.rotation.x = mix(A.rotation.x, DIVE.armX + 0.06 * Math.sin(q));
        A.rotation.y = mix(A.rotation.y, 0);
        A.rotation.z = mix(A.rotation.z, sg * (DIVE.armZ + 0.08 * Math.sin(D.ph * TAU)));
        F.rotation.x = mix(F.rotation.x, DIVE.foreX);
        G.rotation.x = mix(G.rotation.x, DIVE.legX + amp * Math.sin(q));
        G.rotation.z = mix(G.rotation.z, sg * 0.06);
        S2.rotation.x = mix(S2.rotation.x, DIVE.shinX + amp * 0.7 * (0.5 + 0.5 * Math.sin(q + 1.1)));
        if (Ft) Ft.rotation.x = mix(Ft.rotation.x, DIVE.footX);
      }
    }
    b.body.rotation.x += tk * (DIVE.down * down - DIVE.up * up);
    b.head.rotation.x += tk * DIVE.head * down;
  }

  // What one hand shows (grp: m.hand or m.hand2): a tool, the brush or a food; what was in it takes its own materials with
  // it (the player's, for the outline, and a spectator's: they piled up in m.mats with each switch). True if it is a tool
  inHand(m, grp, show) {
    for (const c of grp.children) c.traverse(o => {
      if (!o.isMesh) return;
      if (o.userData.solid) o.material.dispose();
      else if (m.mats?.includes(o.material)) { o.material.dispose(); for (const list of [m.mats, m.body]) { const i = list.indexOf(o.material); if (i >= 0) list.splice(i, 1); } }
    });
    grp.clear();
    const site = !!show && Object.hasOwn(SITE_MODEL, show), paper = show === PAPER_MAP || show === PAPER_OPEN, phone = PHONE_ON && (show === PHONE || show === PHONE_OPEN), compass = COMPASS_ON && show === COMPASS;
    const tm = !site && !paper && !phone && !compass && show && show !== BRUSH && toolModel(show);
    // (a torch or a lamp, its flame shown while it burns: hold; the ball: kit3d.js)
    const light = !site && !tm && handLightModel(show);
    const tool = site ? SITE_MODEL[show]() : paper ? paperMapModel(show === PAPER_OPEN) : phone ? phoneModel(show === PHONE_OPEN) : compass ? compassModel() : show === BRUSH ? brushModel() : tm || (light ? lightModel(show) : show === BALL ? ballInHand() : show && foodInHand(show));
    m.flame = light ? tool.userData.flame : null; m.lightHeld = !!light;
    if (tool && m.mats) tool.traverse(o => { if (o.isMesh && !o.userData.glow) ownMesh(o, m, true); });   // (the flame, its own glowing material: no outline)
    if (tool) grp.add(tool);
    if (tool && m.ghosted) { m.ghosted = false; this.ghost(m, true); }   // (as a spectator, what is in the hand too)
    return site ? !!tool : !!tm;   // (a tool or a weapon: long, it would swing up into the face running)
  }
  // The tool (or the weapon) in the hand, and the gesture when using it. Each new blow (the gathering's swing timer
  // goes up again; in the other players, their count of blows) starts an animation of its
  // tool, which lasts at most as long as it takes before it can hit again (so, with the click held, the
  // blows chain). g: { held, swing, swingItem, swingDur, cooldown }
  hold(m, g, dt, empty = false) {
    const id = empty ? null : g.held, P = m.person;
    if (m.twoPlaced) { gunLetGo(m); m.gunPlaced = m.twoPlaced = false; }   // (last frame's stroke had moved the hand's group)
    if (g.swing > (m.lastSwing || 0) + 1e-4) {
      // (swingKind: a blow that plays another gesture than its item's, the axe on a log; swingReach: how far ahead what it hits
      // is, the player's own: gather.js strikeAt)
      const kind = g.swingKind && Object.hasOwn(GESTURES, g.swingKind) ? g.swingKind : gestureOf(g.swingItem), ge = GESTURES[kind];
      m.anim = { t: 0, item: g.swingItem, kind, ge: typeof ge === 'function' ? ge(g.swingReach > 0 ? g.swingReach : null) : ge, reach: g.swingReach > 0 ? g.swingReach : null, dur: g.swingDur > 0 ? g.swingDur : gestureDur(kind, g.cooldown) };   // (swingDur: the length gather.js timed the blow on, to land at its HIT_K: gestures.js)
    }
    m.lastSwing = g.swing;
    // (brushing a horse, the brush in the hand while the gesture lasts: g.brush for yours, another player's from their gesture)
    // (eating with a tool in the hand: it stays in the right one and the food goes to the left, which takes it to the mouth,
    // emote() bite; with anything else, the food in the right hand while the gesture lasts. Plan U3)
    const a = m.anim, bite = g.emote?.k === 'bite' && g.emote.item, left = !!(bite && !a && id && m.hand2 && (ITEMS[id]?.tool || ITEMS[id]?.weapon || ITEMS[id]?.bow));
    const reading = !a && !left && !bite && !!g.readMap && id === PAPER_MAP && !g.fishPose;   // (a paper map unfolded: papermap.js)
    const calling = PHONE_ON && !a && !left && !bite && !!g.phoneOn && id === PHONE && !g.fishPose;   // (the phone's screen open: phone.js)
    const show = HUGS.has(g.emote?.k) ? null : reading ? PAPER_OPEN : calling ? PHONE_OPEN : a ? (SITE_HAND[a.kind] ?? (a.kind === 'palear' && a.t > a.dur * HIT_K.palear && ITEMS[id]?.tool === 'pala' ? id : a.item)) : left ? id : bite || ((g.brush ?? g.emote?.k === 'brush') ? BRUSH : id);
    m.food2 = left;
    if (m.holding !== show) { m.holdTool = this.inHand(m, m.hand, show); m.holding = show; m.wornAs = 0; m.needle = m.hand.children[0]?.userData.needle || null; }
    if (m.needle) turnNeedle(m.needle, dt);
    // (a torch or a lamp: its flame while it burns, yours from handlamp.js, another's from what they send, live.js hl; a flicker)
    if (m.flame) {
      const on = show === id && (g.lit ?? !!g.handLit);
      m.flame.visible = on;
      if (on) { m.flameT = (m.flameT || 0) + dt; const k = m.flameT; m.flame.scale.set(1 + 0.08 * Math.sin(k * 23), 1 + 0.06 * Math.sin(k * 31 + 1), 1 + 0.14 * Math.sin(k * 17) * Math.sin(k * 9)); }
    }
    // (the player's own tool, worn: drawn so, changed only when its stage does; worntool.js. Others' tools, as new)
    const wt = m.holdTool && show === g.wearId && g.wear > 0 ? g.wear : 0;
    if (wt !== (m.wornAs || 0)) { m.wornAs = wt; wearLook(m.hand.children[0], wt, m.mats ? o => ownMesh(o, m, true) : null); }
    if (m.hand2 && m.holding2 !== (left ? bite : null)) { this.inHand(m, m.hand2, left ? bite : null); m.holding2 = left ? bite : null; }
    // (the arm of the hand holding the tool, the right one; the gestures were designed for the left: sideways and
    // the trunk's twist, reversed)
    const T = P.toolArm, arm = P.arms[T], mir = T === 0 ? -1 : 1;
    // (the trunk is not zeroed: the walk's and the weight's lean stay; the tool's arm keeps the walk's opening unless a gesture commands it)
    m.hand.rotation.x = 0; if (a || g.fishPose || g.bowPull > 0) arm.rotation.z = 0;
    m.fishOn = !a && g.fishPose ? g.fishPose : null; m.fishHeld = !!m.fishOn?.both;   // (fishing.js pose; another's, live.js st.fb)
    m.toolIdle = !a && !g.fishPose && !(g.bowPull > 0);   // (held, not in use: poseBones may carry it otherwise, crouching)
    pullBow(m.hand, g.bowPull || 0);
    // (a long gun in both hands, as a body holds one: placed with the arms' IK once the trunk is posed, armPass gunPlan; this
    // pose's keyed arm, below, is what is seen where the IK does not run, far off. g.gun: firearms.js pose; another
    // player's, held low)
    m.gunQ = !a && !g.fishPose && ITEMS[id]?.gun && P.r?.bones?.handL ? g.gun || LOW_GUN : null;
    if (m.gunQ) m.ik ||= { arm: [null, null] };
    // (drawing the bow: the arm stretched and the bow upright)
    if (g.bowPull > 0 && !a) { arm.rotation.x = -1.5; m.hand.rotation.x = 1.5; if (P.fore) P.fore[T].rotation.x = -0.1; return; }
    // (a gun raised to the shoulder, aiming or just fired: firearms.js aimK. The arm forward, the elbow bent, the barrel level
    // ahead and the butt back against the shoulder; eased from the arm's own swing)
    if (g.gunAim > 0 && !a && ITEMS[id]?.gun && !this.fpGun(m)) {
      const k = g.gunAim, ax = arm.rotation.x + (GUN_AIM.arm - arm.rotation.x) * k;
      arm.rotation.x = ax; arm.rotation.z *= 1 - k;
      const fx = P.fore ? (P.fore[T].rotation.x += (GUN_AIM.fore - P.fore[T].rotation.x) * k) : 0;
      m.hand.rotation.x = (Math.PI / 2 - ax - fx) * k;
      m.toolIdle = false;
      return;
    }
    // (reading a paper map: both forearms up before the chest, the sheet between the hands)
    if (reading && P.fore) { for (let i = 0; i < 2; i++) { const A = P.arms[i]; A.rotation.x = -0.62; A.rotation.z = (i ? 1 : -1) * 0.12; P.fore[i].rotation.x = -0.9; } m.toolIdle = false; return; }
    // (the phone open: its arm up, the forearm bent, the screen before the chest)
    if (calling && P.fore) { arm.rotation.x = -0.62; arm.rotation.z = mir * 0.12; P.fore[T].rotation.x = -0.9; m.toolIdle = false; return; }
    // (a torch or a lamp: held up before the chest, the forearm level and the light ahead of the face, as the compass; lower
    // running. kit3d.js: it stands along +z of the hand)
    if (m.lightHeld && !a && !g.fishPose && P.fore && show === id) {
      const k = 1 - 0.6 * (m.runArm || 0);
      arm.rotation.x += (-0.42 - arm.rotation.x) * k; arm.rotation.z += (mir * 0.1 - arm.rotation.z) * k;
      P.fore[T].rotation.x += (-1.05 - P.fore[T].rotation.x) * k;
      m.toolIdle = false;
      return;
    }
    // (the compass: the forearm level before the body, the dial up; less so running)
    if (m.needle && !a && !g.fishPose && P.fore) {
      const k = 1 - 0.8 * (m.runArm || 0);
      arm.rotation.x += (-0.35 - arm.rotation.x) * k; arm.rotation.z += (mir * 0.06 - arm.rotation.z) * k;
      P.fore[T].rotation.x += (-1.2 - P.fore[T].rotation.x) * k;
      m.toolIdle = false;
      return;
    }
    // (a big tool's stroke: both hands on it, armPass; eased in from the carry and back out once it ends, so chained blows run on)
    const two = a && P.r?.bones?.handL && twoHanded(a.kind, a.item);
    if (two) { const Q = (m.two ||= { pose: null, item: null, k: 0, w: 0, reach: null }); Q.pose = two; Q.item = a.item; Q.k = Math.min(1, (a.t + dt) / a.dur); Q.reach = a.reach; m.twoW = Math.min(1, (m.twoW || 0) + dt / 0.12); m.ik ||= { arm: [null, null] }; }
    else if (m.twoW > 0) m.twoW = m.two.item === m.holding && !a ? Math.max(0, m.twoW - dt / 0.2) : 0;
    if (m.two) m.two.w = m.twoW * m.twoW * (3 - 2 * m.twoW);
    if ((a || g.fishPose) && P.fore) P.fore[T].rotation.x = -0.1;   // (using something, the arm nearly straight)
    // (a fixed posture: fishing. fishPose, not pose: pose is sitting or lying, and the other players bring it)
    if (!a) {
      if (m.holdTool && ITEMS[m.holding]?.tool === 'guadana') m.hand.rotation.x = -0.6;   // (the scythe, long: carried upright, its blade over the head, not across the face)
      if (g.fishPose) fishArms(P, g.fishPose);
      else if (m.holdTool && m.runArm > 0.01) {   // (jogging or sprinting with a tool: its arm swings less forward, a little lower, the elbow straighter)
        const k = m.runArm, x = arm.rotation.x;
        arm.rotation.x = (x < 0 ? x * (1 - 0.65 * k) : x * (1 - 0.3 * k)) + 0.1 * k;
        if (P.fore) P.fore[T].rotation.x *= 1 - 0.45 * k;
      }
      return;
    }
    a.t += dt;
    const k = Math.min(1, a.t / a.dur), ge = a.ge;
    if (two && m === this.player && this.view.first) { if (k >= 1) m.anim = null; return; }   // (your own eyes: engine.js draws the tool's stroke, and no arm of the body goes across it)
    arm.rotation.x = keys(ge.arm, k);
    if (ge.fore && P.fore) P.fore[T].rotation.x = keys(ge.fore, k);   // (the elbow: bent coming down, the blade straightened out at the blow)
    if (ge.side) arm.rotation.z = keys(ge.side, k) * mir;
    // (both hands on a big tool: that stroke's own turn and lean, twoPose)
    const tk = two && m.twoFree ? two : ge;
    if (tk.twist) P.torso.rotation.y += keys(tk.twist, k) * mir;
    if (tk.lean) bendTrunk(P, keys(tk.lean, k), false);   // (0.32 at most: spine and chest; the hip stays, here before the crouch and the seat write the legs)
    if (ge.tilt) m.hand.rotation.x = keys(ge.tilt, k);
    if (k >= 1) m.anim = null;
  }
}

// The arms fishing (fishing.js pose): the rod's arm out, or both forearms up with the catch across them
// (lean: add the rod's lean to the trunk; false when it was added already this pose, hold then poseBones seated)
function fishArms(P, fp, lean = true) {
  if (lean) P.torso.rotation.x += fp.lean;
  if (!fp.both) { P.arms[P.toolArm].rotation.x = fp.arm; if (P.fore) P.fore[P.toolArm].rotation.x = -0.1; return; }
  for (let i = 0; i < 2; i++) { const A = P.arms[i]; A.rotation.x = -0.62; A.rotation.z = (i ? 1 : -1) * 0.12; if (P.fore) P.fore[i].rotation.x = -0.75; }
}

// Gestures when using what is held: keys [moment (0 to 1), value] of the arm's turn forward
// (arm, negative = raising it), to the side (side), of the trunk (twist, lean) and of the hand (tilt), and how long it
// lasts in seconds (gestures.js: also when each lands). Blows take momentum over the head and come down fast.
// A row may be a function of how far ahead what it hits is (m, the player's own; null: anyone else's, CHOP_S), and may say
// fore: the elbow (negative bends it), as the arm's keys
const GESTURES = {
  golpe: { dur: GESTURE_DUR.golpe, arm: [[0, 0], [0.38, -2.7], [0.62, 0.5], [1, 0]], twist: [[0, 0], [0.38, -0.25], [0.62, 0.15], [1, 0]], lean: [[0, 0], [0.38, -0.08], [0.62, 0.18], [1, 0]], side: [[0, 0], [0.38, 0.12], [1, 0]] },
  cavar: s => hoeKeys(s),
  chop: s => chopKeys(s),
  palear: { dur: GESTURE_DUR.palear, arm: [[0, 0], [0.3, -1.1], [0.55, 0.45], [0.8, -0.7], [1, 0]], twist: [[0, 0], [0.3, -0.12], [0.8, 0.2], [1, 0]], lean: [[0, 0], [0.3, 0.05], [0.55, 0.32], [0.8, 0.05], [1, 0]], tilt: [[0, 0], [0.55, 0.35], [0.8, -0.25], [1, 0]] },
  mow: { dur: GESTURE_DUR.mow, arm: [[0, 0], [0.26, -0.8], [0.74, -0.75], [1, 0]], twist: [[0, 0.05], [0.26, 0.6], [0.74, -0.6], [1, 0.05]], lean: [[0, 0.1], [0.26, 0.2], [0.5, 0.26], [0.74, 0.2], [1, 0.1]], side: [[0, 0], [0.26, -0.25], [0.74, 0.2], [1, 0]] },
  barrer: { dur: GESTURE_DUR.barrer, arm: [[0, 0], [0.25, -1.2], [0.75, -1.15], [1, 0]], twist: [[0, 0], [0.25, 0.9], [0.72, -0.9], [1, 0]], side: [[0, 0], [0.25, -0.25], [0.72, 0.2], [1, 0]] },
  tajo: { dur: GESTURE_DUR.tajo, arm: [[0, 0], [0.32, -2.4], [0.62, 0.3], [1, 0]], side: [[0, 0], [0.32, 0.5], [0.62, -0.5], [1, 0]], twist: [[0, 0], [0.32, -0.4], [0.62, 0.4], [1, 0]] },
  regar: { dur: GESTURE_DUR.regar, arm: [[0, 0], [0.25, -0.9], [0.75, -0.9], [1, 0]], tilt: [[0, 0], [0.25, 1.5], [0.75, 1.5], [1, 0]] },
  lanzar: { dur: GESTURE_DUR.lanzar, arm: [[0, 0], [0.3, -2.6], [0.55, -0.6], [1, 0]], twist: [[0, 0], [0.3, -0.2], [0.55, 0.1], [1, 0]] },
  // (the hammer: up beside the head and down in front of the chest, from the elbow)
  nail: { dur: GESTURE_DUR.nail, arm: [[0, 0], [0.34, -2.05], [0.55, -0.62], [0.68, -0.75], [1, 0]], twist: [[0, 0], [0.34, -0.14], [0.55, 0.08], [1, 0]], lean: [[0, 0], [0.34, -0.04], [0.55, 0.1], [1, 0]], side: [[0, 0], [0.34, 0.1], [0.55, -0.06], [1, 0]], tilt: [[0, 0], [0.34, -0.45], [0.55, 0.12], [1, 0]] },
  mano: { dur: GESTURE_DUR.mano, arm: [[0, 0], [0.4, -1.5], [1, 0]], twist: [[0, 0], [0.4, -0.25], [1, 0]] },
  // (a building site's, plans.js siteGesture: the saw, three strokes from the elbow, leaning over the board; the trowel, a
  // scoop of mortar low and then spread on the course, the wrist turning; tying straw, reaching up and pulling the cord
  // tight; setting a pane or a tile, the hand forward and pressing it home)
  saw: { dur: GESTURE_DUR.saw, arm: [[0, 0], [0.14, -1.05], [0.28, -0.62], [0.42, -1.05], [0.56, -0.62], [0.7, -1.05], [0.84, -0.7], [1, 0]], fore: [[0, -0.1], [0.14, -1.05], [0.28, -0.2], [0.42, -1.05], [0.56, -0.2], [0.7, -1.05], [0.84, -0.3], [1, -0.1]], lean: [[0, 0], [0.14, 0.2], [0.84, 0.2], [1, 0]], tilt: [[0, 0], [0.14, 1.25], [0.84, 1.25], [1, 0]] },
  trowel: { dur: GESTURE_DUR.trowel, arm: [[0, 0], [0.25, -0.45], [0.45, -0.55], [0.62, -1.05], [0.8, -0.95], [1, 0]], twist: [[0, 0], [0.25, 0.3], [0.62, -0.2], [0.8, 0.22], [1, 0]], lean: [[0, 0], [0.25, 0.3], [0.62, 0.2], [1, 0]], tilt: [[0, 0], [0.25, 0.9], [0.45, 0.3], [0.62, 1.2], [0.8, 1.0], [1, 0]], fore: [[0, -0.1], [0.25, -0.9], [0.62, -0.3], [1, -0.1]] },
  tie: { dur: GESTURE_DUR.tie, arm: [[0, 0], [0.3, -2.25], [0.5, -1.85], [0.62, -2.15], [0.8, -1.7], [1, 0]], side: [[0, 0], [0.3, -0.2], [0.5, 0.25], [0.8, -0.1], [1, 0]], twist: [[0, 0], [0.3, -0.15], [0.62, 0.2], [1, 0]], fore: [[0, -0.1], [0.3, -0.5], [0.5, -1.1], [0.8, -0.4], [1, -0.1]] },
  fit: { dur: GESTURE_DUR.fit, arm: [[0, 0], [0.35, -1.35], [0.55, -1.5], [0.7, -1.4], [1, 0]], fore: [[0, -0.1], [0.35, -0.85], [0.55, -0.12], [0.7, -0.2], [1, -0.1]], lean: [[0, 0], [0.55, 0.12], [1, 0]], tilt: [[0, 0], [0.35, -0.3], [0.55, 0.2], [1, 0]] },
  // (the trades at their posts, three/trades3d.js: the hammer up by the head and down on the anvil before the belt, leaning
  // over it; a thing reached down and set on the counter; the forearm up before the chest, the hand turning round the mug it
  // rubs; a line pulled up from the hands low before the body, twice; small dabs at a canvas at shoulder height)
  anvil: { dur: GESTURE_DUR.anvil, arm: [[0, 0], [0.34, -1.95], [0.55, -0.42], [0.66, -0.55], [1, 0]], fore: [[0, -0.1], [0.34, -1.25], [0.55, -0.35], [1, -0.1]], twist: [[0, 0], [0.34, -0.12], [0.55, 0.06], [1, 0]], lean: [[0, 0], [0.34, 0.02], [0.55, 0.18], [1, 0]], tilt: [[0, 0], [0.34, -0.4], [0.55, 0.3], [1, 0]] },
  arrange: { dur: GESTURE_DUR.arrange, arm: [[0, 0], [0.3, -1.0], [0.55, -0.82], [0.75, -0.95], [1, 0]], fore: [[0, -0.1], [0.3, -0.65], [0.55, -0.2], [1, -0.1]], lean: [[0, 0], [0.4, 0.22], [0.75, 0.16], [1, 0]], side: [[0, 0], [0.3, 0.14], [0.75, -0.1], [1, 0]], tilt: [[0, 0], [0.55, 0.35], [1, 0]] },
  polish: { dur: GESTURE_DUR.polish, arm: [[0, 0], [0.15, -0.7], [0.35, -0.85], [0.55, -0.7], [0.75, -0.85], [0.9, -0.72], [1, 0]], fore: [[0, -0.1], [0.15, -1.45], [0.9, -1.45], [1, -0.1]], side: [[0, 0], [0.35, 0.1], [0.55, -0.06], [0.75, 0.1], [1, 0]], tilt: [[0, 0], [0.2, 0.45], [0.45, 0.1], [0.7, 0.45], [1, 0]] },
  mend: { dur: GESTURE_DUR.mend, arm: [[0, 0], [0.22, -0.6], [0.45, -1.0], [0.6, -0.65], [0.8, -0.95], [1, 0]], fore: [[0, -0.1], [0.22, -1.35], [0.45, -0.75], [0.6, -1.3], [0.8, -0.8], [1, -0.1]], lean: [[0, 0], [0.25, 0.14], [0.8, 0.12], [1, 0]], side: [[0, 0], [0.45, 0.22], [0.8, 0.18], [1, 0]] },
  paint: { dur: GESTURE_DUR.paint, arm: [[0, 0], [0.3, -1.2], [0.48, -1.36], [0.62, -1.22], [0.78, -1.34], [1, 0]], fore: [[0, -0.1], [0.3, -0.55], [0.48, -0.22], [0.62, -0.5], [0.78, -0.24], [1, -0.1]], side: [[0, 0], [0.48, -0.08], [0.78, 0.07], [1, 0]], tilt: [[0, 0], [0.48, 0.25], [1, 0]] },
};
// The axe into a trunk (plan U review): up over the head with the elbow bent, down close to the body, and the arm and the
// wrist straightened out at the blow (HIT_K 0.6) so the blade bites the trunk's face at the waist or the chest, s m ahead
// of the body's centre (from 0.4 to 1.05: nearer, the arm lower and the haft up; further, the arm out and the haft level);
// held in it a moment, then back. Not knowing (another player's), CHOP_S. Measured on the sheet a-reach.js
const CHOP_S = 0.75, HOE_S = 0.75;
function chopKeys(s) {
  const u = Math.max(0, Math.min(1, ((s ?? CHOP_S) - 0.4) / 0.65)), arm = 0.25 - 1.25 * u, tilt = -0.6 + 1.5 * u;
  return { dur: GESTURE_DUR.chop, arm: [[0, 0], [0.36, -2.5], [0.5, -1.6], [0.6, arm], [0.7, arm + 0.05], [1, 0]], fore: [[0, -0.1], [0.36, -1.2], [0.5, -1.0], [0.6, -0.12], [0.7, -0.15], [1, -0.1]], tilt: [[0, 0], [0.36, 0.6], [0.5, 0.45], [0.6, tilt], [0.7, tilt], [1, 0]], lean: [[0, 0], [0.36, -0.08], [0.6, 0.2], [0.7, 0.18], [1, 0]], twist: [[0, 0], [0.36, -0.25], [0.6, 0], [1, 0]], side: [[0, 0], [0.36, 0.12], [0.6, 0], [1, 0]] };
}
// The hoe (its haft as the scythe's): up over the shoulder, down with the back bent till the blade bites the ground s m ahead
// (0.55 to 0.9: further, the arm out and the back lower; HIT_K 0.6), then drawn back along it towards the feet. Measured on
// the sheet a-reach.js
function hoeKeys(s) {
  const u = Math.max(0, Math.min(1, ((s ?? HOE_S) - 0.55) / 0.35)), arm = -0.3 - 0.7 * u, tilt = 0.95 + 0.55 * u, lean = 0.7 + 0.15 * u;
  return { dur: GESTURE_DUR.cavar, arm: [[0, 0], [0.38, -2.5], [0.6, arm], [0.75, arm + 0.35], [1, 0]], tilt: [[0, 0], [0.38, -0.3], [0.6, tilt], [0.75, Math.min(1.5, tilt + 0.3)], [1, 0]], twist: [[0, 0], [0.38, -0.15], [0.6, 0], [1, 0]], lean: [[0, 0], [0.38, -0.05], [0.6, lean], [0.75, lean - 0.1], [1, 0]] };
}
// The gestures of social.js: what each one does, at its moment k (0 to 1), with s the side of the arm (-1 the right, 1 the
// left: + raises it outwards). ax: the arm forward (negative raises it), az: sideways, fx: the elbow (negative bends it),
// ay: the arm's turn about its length (- turns the forearm in), hx: the head (positive, down), hz: its tilt, tx: the trunk (positive, forward). How long it lasts, in seconds
// More, all optional (emote, plan C1): ty the trunk's turn (+ brings the right shoulder forward; spine and chest share it),
// tz its tilt, sz the hip forward (m), hy the head's turn (for the head's own driver); lx, kx a number or [right, left];
// lxAbs, kxAbs the thighs and knees set (by the weight) whatever they were; dax, daz, dfx added to the arm (a blow taken);
// tilt what is in the hand. A row may say arm (0 right, 1 left: always that hand), in and out (s of easing in and out,
// else 0.18 and 0.22 of dur), neck (the head's hx through the neck too), nostance (the guard's planted feet let go)
// The guard of a fist fight (plan C3), orthodox: [right = rear, left = lead], raw rotations (az not times the side). The
// lead fist some 23 cm before the chin, the rear one by the jaw, the elbows by the ribs
const WOUND_V = new THREE.Vector3();   // (woundBones' scratch)
const GUARD = [{ ax: -0.60, ay: 0.75, az: 0.10, fx: -2.35 }, { ax: -0.85, ay: -0.30, az: 0.10, fx: -2.00 }];
// Its stance: the hips turned yaw (rad: the left shoulder ahead), the trunk lean and the chin down (rad); the feet planted
// in the world at home (the root's frame: x to the left, z ahead, m, for a body of 1.75), each stepping in stepT s when it is
// far from home (lost: put there at once), over m past it, lifted lift m; the rear heel up heel rad; the hips sink m lower
// and bob m at bobHz
const STANCE = { yaw: -0.30, lean: 0.12, chin: 0.05, home: [[-0.10, -0.26], [0.11, 0.23]], stepT: 0.14, far: 0.12, lost: 0.5, over: 0.08, lift: 0.05, heel: 0.08, sink: 0.047, bob: 0.012, bobHz: 1.7 };
// (the strikes' helpers: a part of k from a to b, 0..1; an arm between two of GUARD's shape by x (the elbow never past -2.5);
// how far up to turn the arm for a chin a.aim m higher than one's own (brawl.js aimOf, or the heads drawn: emote). At aim 0
// the guard's lean leaves the fist some AIM_BASE under the other's jaw, and the shoulder turns the fist about AIM_LEVER m
// up per rad (AIM_DOWN down: the arm nearer level, a longer lever; at 0.4 a 1.86 m one's jab went into a 1.63 m one's
// chest): measured on the sheet (a-golpes.js) on MakeHuman bodies of 1.63, 1.75 and 1.86 m)
// (AIM_UP: a taller one's chin is reached a little more than the lever says, the arm rising nearer level: at 1 a 1.63 m
// one's jab met a 1.86 m one's throat, ~8 cm under the chin; review 2026-12-04)
const AIM_BASE = 0.07, AIM_LEVER = 0.4, AIM_DOWN = 0.6, AIM_UP = 1.3;
const seg = (k, a, b) => Math.max(0, Math.min(1, (k - a) / (b - a)));
const arm4 = (a, b, x) => ({ ax: a.ax + (b.ax - a.ax) * x, ay: a.ay + (b.ay - a.ay) * x, az: a.az + (b.az - a.az) * x, fx: Math.max(-2.5, a.fx + (b.fx - a.fx) * x) });
const aimUp = a => { const t = a?.aim || 0, y = (t > 0 ? t * AIM_UP : t) + AIM_BASE; return Math.max(-0.7, Math.min(0.7, Math.atan2(y, y < 0 ? AIM_DOWN : AIM_LEVER))); };
// The gun at the shoulder (hold, gunAim): the arm's swing forward and the elbow's bend, rad (the hand turns the rest)
const GUN_AIM = { arm: -1.3, fore: -0.4 };
// The two-hand hold (gunPlan), in m of the body's frame from the right shoulder's joint ([left, forward, up]) and rad: the
// trunk's turn at the shoulder and low or loading (blade, bladeLow: the left shoulder forward), its lean with the aim's pitch
// and back with the kick; the head's tilt to the stock (cheek) and down to it (nod); the kick's lift (rad) and push back (m);
// the low line's turn across (to the left) and down; the loading line's turn and lift and its roll; where the butt is at the
// shoulder (pocket), low (under) and loading (chest); the pouch at the right hip; the forearms' ways into the hands ([forward
// or along the gun, up, left]) and the palm's length (the wrist that far back from where the palm holds); the left hand's
// turn palm up under the fore-end (twistL, about its own length)
const GUN_POSE = { blade: -0.6, bladeLow: -0.3, lean: 0.3, kickLean: 0.09, cheek: -0.18, nod: 0.2, kickUp: 0.2, kickBack: 0.045, lowYaw: 0.45, lowDown: 0.6, loadYaw: 0.35, loadUp: 0.45, loadRoll: -0.7, pocket: [0.07, 0.07, 0.07], under: [0.08, 0.08, -0.04], chest: [0, -0.02, -0.33], pouch: [-0.03, 0.12, -0.38], foreR: [0.45, 0.35, 0.6], foreL: [0.5, 0.6, -0.35], palm: 0.07, twistL: 1.2 };
const LOW_GUN = { aim: 0, zoom: 0, kick: 0, rk: 0, phase: -1, bolt: 0, open: 0, pitch: 0, k: null };   // (another player's gun: held low)
const GUN_MIRROR = new THREE.Vector3(-1, 1, 1), PALM = new THREE.Vector3(0, -0.07, 0.03);   // (PALM: where a tool sits in the hand, actors.js make)
const GW = { f: new THREE.Vector3(), l: new THREE.Vector3(), u: new THREE.Vector3(), s: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), c: new THREE.Vector3(), x: new THREE.Vector3(), y: new THREE.Vector3(), z: new THREE.Vector3(), o: new THREE.Vector3(), w: new THREE.Vector3(), t: new THREE.Vector3(), v: new THREE.Vector3(), n: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Vector3(), m: new THREE.Matrix4() };
// (the gun back in the hand as a tool: its group where the body was made with it, actors.js make)
function gunLetGo(m) { m.hand.position.set(0, -0.07, 0.03); m.hand.quaternion.identity(); m.hand.scale.set(-1, 1, 1); m.gunPlaced = false; }
const HUGS = new Set(['kiss', 'hug']);   // (gestures round somebody else: both hands empty, couple.js)
const EM_FADE = 0.12;   // s: a gesture begun over another still drawn starts from how that one left the arms
// A blow taken (reel, plan C4): the springs' stiffness (rad/s) and damping, how much a blow from the front or the back (kick)
// and from a side (side) pushes them per unit of the strike's amp, and how far they go (rad)
const FIST = new Set(['punch', 'hook', 'cross', 'windup', 'pound', 'kick', 'fist', 'cheer']);   // (gestures made with the fists closed)
const REEL = { w: 13, z: 0.45, kick: 7, side: 10, max: 0.6, hw: 22, hz: 0.35, headKick: 9, headSide: 15, hmax: 0.55 };   // (side over kick: the trunk leans less per radian sideways than back, so a blow from a side shows as much; hw..hmax: the head's own spring)
// On one knee (the blow on the ground, plan C7): the rear thigh's angle (rad, back) and the knee's height over the ground (m)
const KNEEL = { thigh: 0.15, knee: 0.05 };
const STEP_V = new THREE.Vector3(), STEP_W = new THREE.Vector3(), STEP_M = new THREE.Matrix4(), STEP_I = new THREE.Matrix4();
const COW_SWIM = 0.92;
// Moving with weight (lean, footIK): turning faster than shuffle (rad/s) on the spot steps at shuffleSpeed, the steps shuffleStep
// of a stroll's (small steps: the walk table swings 27° forward and 16° back); how much the trunk
// leans per m/s² and jogging (over jogV: between the stroll, 1.4, and the jog, 3.4, of entities.js GAIT) or running (over
// runV: past the jog, as the sprint and Ramiro's chase: both 0 now, persona.js pitches each gait), and to the side per rad/s × m/s, at most; the feet on slopes below ikSpeed, at most
// ikMax (m) each way, the leg's length for the bend
// Getting on and off (trStart veh): how long, s
const VEH_S = { horse: 1.0, boat: 0.7, cart: 0.8, car: 0.9 };
const SHUFFLE_S = 0.6;   // (moving over to another seat of a motor vehicle: trCar)
const WEIGHT = { shuffle: 2.2, shuffleSpeed: 0.9, shuffleStep: 0.6, accLean: 0.035, jog: 0, run: 0, jogV: 2.4, runV: 4.3, leanMax: 0.14, roll: 0.02, rollMax: 0.22, ikSpeed: 2.5, ikMax: 0.3, legLen: 0.45 };
const IK = { a: new THREE.Vector3(), b: new THREE.Vector3() };

export const EMOTES = {
  wave: { dur: 1.1, pose: (k, s) => ({ ax: -2.55, az: s * (0.3 + 0.3 * Math.sin(k * Math.PI * 6)), fx: -0.5 }) },
  nod: { dur: 0.8, pose: k => ({ hx: 0.34 * Math.sin(k * Math.PI * 2) ** 2 }) },
  shrug: { dur: 1.0, both: true, pose: (k, s) => ({ ax: -0.25, az: s * 0.35, fx: -1.5, hz: 0.16 }) },
  hips: { dur: 1.4, both: true, pose: (k, s) => ({ ax: 0.35, az: s * 0.55, fx: -1.3, hx: -0.06 }) },
  // (a fist shaken at shoulder height, the elbow bent and pumping, the trunk and the head leaning in: never the arm
  // straight up of wave)
  fist: { dur: 0.9, pose: (k, s) => { const p = Math.sin(k * Math.PI * 6) ** 2; return { ax: -1.35 + 0.15 * p, az: s * 0.3, fx: -1.15 - 0.4 * p, tx: 0.12, hx: -0.1 }; } },
  flinch: { dur: 0.8, both: true, pose: (k, s) => ({ ax: -1.05, az: s * 0.18, fx: -1.75, tx: -0.16, hx: -0.18 }) },
  point: { dur: 1.0, pose: (k, s) => ({ ax: -1.5, az: s * 0.06, fx: -0.05 }) },
  dismiss: { dur: 0.75, pose: (k, s) => ({ ax: -0.95 + 0.65 * k, az: s * (0.12 + 1.05 * k), fx: -0.65 }) },
  // (drinking from a river or a lake, crouched: needs.js sets the crouch and plays it again for each sip. The cupped hands
  // go down to the water, up to the mouth with the head tipped back, and down again)
  drink: { dur: 1.5, both: true, pose: (k, s) => ({ ax: keys(DRINK.ax, k), az: s * keys(DRINK.az, k), fx: keys(DRINK.fx, k), hx: keys(DRINK.hx, k), tx: keys(DRINK.tx, k) }) },
  // (scrubbing at a river or a lake, crouched in the shallows or at the bank: body.js sets the crouch and plays it again
  // while the scrub lasts, as needs.js does with drink. Both forearms rub low over the water, out of step, the head down)
  scrub: { dur: 2.4, both: true, pose: (k, s) => { const r = Math.sin(k * Math.PI * 12 + (s > 0 ? 0 : Math.PI)); return { ax: -0.95 + 0.08 * r, az: -s * 0.18, fx: -0.75 + 0.3 * r, hx: 0.25, tx: 0.22 }; } },
  // At table, a neighbour (routine3d.js): the spoon to the mouth and back, twice
  eat: { dur: 2.2, pose: (k, s) => { const p = Math.max(0, Math.sin(k * Math.PI * 4)); return { ax: -0.5 - 0.62 * p, az: -s * (0.05 + 0.2 * p), fx: -0.9 - 0.95 * p, hx: 0.16 - 0.1 * p, tx: 0.05 }; } },
  // (shivering on purpose, as a gesture: the same as the idle layer of the cold, see shiverBones)
  shiver: { dur: 2.0, both: true, pose: (k, s) => ({ ax: SHIVER.ax, az: -s * SHIVER.az + 0.02 * Math.sin(k * Math.PI * 2 * 16), fx: SHIVER.fx, hx: 0.08, tx: 0.07 }) },
  // The horse (Plan F §5.3; the third argument: riding). brush: with the tool hand (tool: the brush is in it, see hold),
  // three strokes along the flank at the height of its ribs, out and back with the lay of the coat, the trunk leaning in
  brush: { dur: 2.0, tool: true, pose: (k, s) => { const r = Math.sin(k * Math.PI * 6); return { ax: -0.98 + 0.12 * r, az: s * (0.06 + 0.22 * r), fx: -0.45 - 0.25 * r, tx: 0.14, hx: 0.12 }; } },
  // pat: on foot, the hand on its neck at shoulder height, three light pats; riding, a lean forward and the hand down on
  // its neck in front of the saddle
  pat: { dur: 1.3, pose: (k, s, ride) => { const p = Math.max(0, Math.sin(k * Math.PI * 6)); return ride ? { ax: -0.74 + 0.08 * p, az: -s * 0.12, fx: -0.36 - 0.2 * p, tx: 0.46, hx: 0.06 } : { ax: -1.38 + 0.1 * p, az: s * 0.04, fx: -0.35 - 0.25 * p, tx: 0.04 }; } },
  // A talk's (talk.js), drawn by each game and never sent. talk: both forearms up in front, opening and closing softly as one
  // speaks, the head going along; amp, how big (by their character; the shy, with the head down). think: the hand to the chin
  talk: { dur: 2.0, both: true, pose: (k, s, ride, amp = 1) => { const p = Math.sin(k * Math.PI * 2 - 0.6 * (s > 0 ? 1 : 0)), o = Math.sin(k * Math.PI * 4); return { ax: -0.28 - 0.3 * amp - 0.14 * amp * p, az: s * (0.02 + (0.12 + 0.14 * p) * amp), fx: -0.75 - 0.35 * amp + 0.2 * amp * o, hx: amp < 0.35 ? 0.2 : 0.05 * amp * o, hz: 0.04 * amp * p }; } },
  think: { dur: 0.95, pose: (k, s) => ({ ax: -0.84, az: -s * 0.15, ay: -s * 0.6, fx: -2.02, hx: 0.12, hz: 0.07 }) },
  // A customer at a player's counter (business.js), drawn by each game: inspect, leaning over the goods, the hand going from one
  // to another; pay, the hand out with the coins and back
  inspect: { dur: 3.4, pose: (k, s) => { const e = Math.min(1, k * 6, (1 - k) * 6), p = Math.sin(k * Math.PI * 4); return { ax: e * (-0.72 + 0.1 * p), az: e * s * (0.05 + 0.22 * p), fx: e * -0.62, hx: e * 0.36, hz: e * 0.06 * p, tx: e * 0.24 }; } },
  arrest: { dur: 2.2, pose: (k, s) => { const e = Math.min(1, k * 5, (1 - k) * 4), q = e * e * (3 - 2 * e); return { ax: -1.28 * q, az: s * 0.1 * q, ay: -s * 0.25 * q, fx: -0.18 * q, tx: 0.16 * q, hx: 0.04 * q }; } },
  stagger: { dur: 1.1, both: true, pose: (k, s) => { const e = Math.min(1, k * 8) * (1 - k); return { ax: -0.7 * e * 1.6, az: s * 0.9 * e, fx: -0.9 * e, tx: -0.5 * e, hx: -0.35 * e }; } },
  pay: { dur: 1.7, pose: (k, s) => { const e = Math.min(1, k * 4, (1 - k) * 4), q = e * e * (3 - 2 * e); return { ax: -1.02 * q, az: -s * 0.06 * q, ay: s * 0.7 * q, fx: -0.5 * q, hx: 0.12 * q, tx: 0.08 * q }; } },
  // The table games (tablegames.js), drawn by each game and never sent. roll: a short throw of the forearm over the table; place:
  // leaning in, the arm out to the table and back; cheer: both fists up
  roll: { dur: 0.75, pose: (k, s) => { const a = Math.min(1, k * 5, (1 - k) * 3.2), f = k < 0.45 ? Math.sin(k / 0.45 * Math.PI) : -0.5 * Math.sin((k - 0.45) / 0.55 * Math.PI); return { ax: -0.95 * a - 0.3 * f * a, az: -s * 0.08 * a, fx: -0.75 * a - 0.5 * f * a, tx: 0.16 * a, hx: 0.14 * a }; } },
  place: { dur: 0.95, pose: (k, s) => { const a = Math.min(1, k * 3.4, (1 - k) * 2.8), q = a * a * (3 - 2 * a); return { ax: -1.12 * q, az: -s * 0.1 * q, fx: -0.22 * q, tx: 0.3 * q, hx: 0.2 * q }; } },
  cheer: { dur: 1.1, both: true, pose: (k, s) => { const a = Math.min(1, k * 5, (1 - k) * 4), p = Math.sin(k * Math.PI * 6) ** 2; return { ax: (-2.3 - 0.2 * p) * a, az: s * 0.3 * a, fx: -0.6 * a, hx: -0.14 * a }; } },
  // A door or a gate by hand (doorwalk.js; the leaf swings at CONTACT): push, the forearm up bent and then out straight at chest
  // height, the trunk leaning in, held while it swings and back; riding, lower, leaning down to a gate. pull: the arm out to
  // the handle, then drawn back with the elbow bent, the trunk leaning back a touch. a.low (on foot at a gate, doorwalk.js): the
  // same down at its top rail, a metre up: leaning in from the hip, the arm lower (LOW_PUSH, LOW_PULL), the head down to it
  push: { dur: 0.9, pose: (k, s, ride, amp, a) => ride ? { ax: keys(PUSH.ax, k) + 0.3, az: s * 0.1, fx: keys(PUSH.fx, k), tx: keys(PUSH.tx, k) + 0.28, hx: 0.12 }
    : a?.low ? { ax: keys(LOW_PUSH.ax, k), az: s * 0.06, fx: keys(LOW_PUSH.fx, k), tx: keys(LOW_PUSH.tx, k), hx: 0.16 } : { ax: keys(PUSH.ax, k), az: s * 0.08, fx: keys(PUSH.fx, k), tx: keys(PUSH.tx, k), hx: 0.06 } },
  pull: { dur: 1.0, pose: (k, s, ride, amp, a) => a?.low && !ride ? { ax: keys(LOW_PULL.ax, k), az: s * 0.08, fx: keys(LOW_PULL.fx, k), tx: keys(LOW_PULL.tx, k), hx: 0.14 } : { ax: keys(PULL.ax, k), az: s * 0.1, fx: keys(PULL.fx, k), tx: keys(PULL.tx, k), hx: 0.05 } },
  // kiss (the wedding, missions/wedding.js; the couple's, couple.js): facing the other, both arms round them at the waist, the trunk leaning in and the head
  // tilted, held a moment and back
  // The strikes of a fist fight (brawl.js, strikes.js: their times, reach and when they land; plan C2), from the guard (GUARD)
  // and back to it. punch, the jab: the lead (left) fist straight at the chin, a tiny feint back, an exit that whips at the
  // end, held a moment at the contact (k 0.36), a slower return; the left shoulder ahead, the hip a little in
  punch: { dur: STRIKES.punch.dur, arm: 1, in: 0.04, out: 0.08, pose: (k, s, r, amp, a) => {
    const x = k < 0.10 ? -0.10 * Math.sin(Math.PI * k / 0.10) : k < 0.36 ? seg(k, 0.10, 0.36) ** 1.7 : k < 0.44 ? 1 : 1 - ease(seg(k, 0.44, 0.90)), p = Math.max(0, x);
    return { ...arm4(GUARD[1], { ax: -1.80 - aimUp(a), ay: 0, az: 0.20, fx: -0.20 }, x), ty: -0.20 * x, sz: 0.06 * p, tx: 0.05 * p, hx: 0.04 * p }; } },
  // The hook (left): the arm locked in an L, level and out, and the TRUNK sweeps it across: loaded, the strike to -0.40 (the
  // contact, k 0.42), followed through to -0.80. The straight ones and the hook aim at the other's chin (aimUp)
  hook: { dur: STRIKES.hook.dur, arm: 1, in: 0.04, out: 0.08, pose: (k, s, r, amp, a) => {
    // (aimed up or down by the elbow and the forearm alike: the arm out level turns about its length with ax)
    const u = 0.5 * aimUp(a), H = { ax: -0.35 - u, ay: -0.45, az: 1.60 + u, fx: -1.35 }, up = k < 0.22 ? ease(seg(k, 0, 0.22)) : k < 0.55 ? 1 : 1 - ease(seg(k, 0.55, 0.95));
    const ty = k < 0.22 ? 0.25 * up : k < 0.42 ? 0.25 - 0.65 * seg(k, 0.22, 0.42) ** 1.5 : k < 0.55 ? -0.40 - 0.40 * seg(k, 0.42, 0.55) : -0.80 * (1 - ease(seg(k, 0.55, 0.95)));
    return { ...arm4(GUARD[1], H, up), ty, sz: 0.08 * up, tx: 0.04 * up, tz: 0.06 * up }; } },
  // The cross (right, the rear hand): x < 0 the wind-up (the right shoulder back, the weight on the rear foot), then the trunk
  // turns 0.62 rad, the hip 10 cm forward and the rear knee gives; the contact at k 0.40
  cross: { dur: STRIKES.cross.dur, arm: 0, in: 0.04, out: 0.08, pose: (k, s, r, amp, a) => {
    const x = k < 0.16 ? -0.15 * Math.sin(Math.PI / 2 * k / 0.16) : k < 0.40 ? -0.15 + 1.15 * seg(k, 0.16, 0.40) ** 1.6 : k < 0.47 ? 1 : 1 - ease(seg(k, 0.47, 0.92)), p = Math.max(0, x);
    return { ...arm4(GUARD[0], { ax: -1.85 - aimUp(a), ay: 0, az: 0, fx: -0.15 }, x), ty: 0.62 * x, sz: 0.10 * x, tx: 0.08 * p, hx: 0.05 * p, kx: [0.15 * p, 0] }; } },
  // The neighbour's warning before a blow (brawl.js, plan B10): the arm that will throw it (a.arm, a.one) drawn back by the ear,
  // the elbow out, the trunk turned away from the blow and a touch back; held to the end, when the blow takes over from it
  windup: { dur: 0.45, in: 0.12, out: 0.02, pose: (k, s, r, amp, a) => {
    const one = a?.one ?? 0, G = GUARD[one], x = ease(Math.min(1, k / 0.6));
    return { ...arm4(G, { ax: G.ax + 0.35, ay: G.ay * 0.5, az: G.az + s * 0.2, fx: -2.30 }, x), ty: (one === 0 ? -0.35 : 0.30) * x, tx: -0.04 * x, hx: -0.03 * x }; } },
  // A blow at somebody knocked out on the ground (plan C7): down on the rear knee (absolute legs: the right knee on the ground,
  // the left foot flat ahead), the fist by the ear, then down onto them and back; the trunk leaning over and turning into it.
  // With a tool in the right hand, the left one (swap; the trunk turns the other way)
  pound: { dur: STRIKES.pound.dur, arm: 0, swap: true, in: 0.10, out: 0.15, nostance: true, pose: (k, s, r, amp, a) => {
    const c = ease(seg(k, 0, 0.30)) * (1 - ease(seg(k, 0.68, 1))), u = k < 0.38 ? 0 : k < 0.50 ? seg(k, 0.38, 0.50) ** 2 : k < 0.58 ? 1 : 1 - ease(seg(k, 0.58, 0.80));
    const side = (a?.one ?? 0) === 0 ? 1 : -1;
    return { ...arm4({ ax: -0.90, ay: 0, az: s * 0.90, fx: -2.30 }, { ax: -1.00, ay: 0, az: -s * 0.05, fx: -0.15 }, u), tx: (0.45 + 0.35 * u) * c, ty: side * (-0.30 + 0.60 * u) * c, sz: 0.10 * c * u,
      lxAbs: [KNEEL.thigh, -1.57], kxAbs: [1.75, 1.66], footAbs: [null, -0.09], legW: c, kneel: c }; } },
  // The kick (K, strikes.js): the right knee up, the sole driven straight ahead (the contact at k 0.42) and back, on the left
  // leg, the trunk leaning away; the arms as they are (the guard's, or a hurt one held). a.low: down at somebody on the ground
  kick: { dur: STRIKES.kick.dur, in: 0.08, out: 0.14, nostance: true, pose: (k, s, r, amp, a) => {
    const c = ease(seg(k, 0, 0.26)) * (1 - ease(seg(k, 0.70, 1))), x = k < 0.26 ? 0 : k < 0.42 ? seg(k, 0.26, 0.42) ** 1.6 : k < 0.50 ? 1 : 1 - ease(seg(k, 0.50, 0.74));
    const th = a?.low ? -1.10 + 0.55 * x : -1.45 + 0.10 * x, kn = a?.low ? 1.60 - 1.40 * x : 1.75 - 1.63 * x;
    return { lxAbs: [th, 0.06], kxAbs: [kn, 0.12], footAbs: [a?.low ? 0.10 : -0.34 * x, -0.18], legW: c, tx: (a?.low ? 0.06 : -0.20) * c, hx: (a?.low ? 0.12 : 0.10) * c }; } },
  // (the hand with the food in it, to the mouth twice: gather.js eat; the food stays in the hand meanwhile, e.emote.item.
  // Chewing in between, a small nod; the mouth moves at each bite, poseBones P.say. With a tool in the right hand, the left
  // one eats: hold, m.food2)
  bite: { dur: 2.2, tool: true, pose: (k, s) => { const p = Math.max(0, Math.sin(k * Math.PI * 2.2)); return { ax: -0.95 - 0.75 * p, az: -s * 0.25, fx: -1.5 - 0.65 * p, hx: 0.06 + 0.03 * Math.sin(k * Math.PI * 10) * (1 - p) }; } },
  // (down to the ground, crouching, both hands to it, and up: picking something up)
  pickup: { dur: 0.95, both: true, pose: (k, s) => { const x = Math.sin(Math.PI * k); return { ax: -0.8 * x, az: s * 0.12 * x, fx: -0.25 * x, tx: 0.7 * x, hx: -0.28 * x, lx: -0.85 * x, kx: 1.55 * x, drop: 0.3 * x }; } },
  // (bending over a chest, lifting its lid with both hands)
  chest: { dur: 1.2, both: true, pose: (k, s) => { const x = Math.sin(Math.PI * Math.min(1, k * 1.15)), u = Math.min(1, Math.max(0, (k - 0.25) / 0.4)); return { ax: -1.05 * x - 0.55 * u * x, az: s * 0.15 * x, fx: -0.6 * x, tx: 0.75 * x, hx: -0.2 * x, lx: -0.5 * x, kx: 1.0 * x, drop: 0.18 * x }; } },
  kiss: { dur: 2.8, both: true, in: 0.5, out: 0.5, pose: (k, s, r, amp, a) => {
    // (dh: how much higher their head is than this one's, m: the short one looks up and the tall one bends to them; the arms round
    // the waist of a tall one, round the shoulders of a short one)
    const dh = a?.aim || 0, up = Math.max(0, dh), dn = Math.max(0, -dh), c = ease(seg(k, 0.12, 0.34)) * (1 - ease(seg(k, 0.74, 0.92)));
    // (a short one goes up on tiptoe and a tall one gives at the knees, half the difference each, as far as that goes)
    const lift = Math.min(0.07, up * 0.5) * c, give = Math.min(0.16, dn * 0.5) * c, kn = Math.acos(1 - give / 0.85);
    return { ax: -0.95 - 0.5 * dn, ay: s * -0.75, az: s * 0.2, fx: -1.1, tx: 0.03 + 0.09 * c + 0.5 * dn * c, hx: (0.02 - 1.1 * up + 0.7 * dn) * c, hz: 0.26 * c, drop: give - lift, ...(give > 0.004 ? { lx: -kn, kx: 2 * kn, footAbs: -kn } : lift > 0.004 ? { footAbs: Math.asin(Math.min(0.9, lift / 0.13)) } : null) }; } },
  // hug (couple.js): the arms round their back, one over their shoulder and the other under their arm, the head past theirs, by the
  // same side for both, and a slow sway
  hug: { dur: 3.4, both: true, in: 0.55, out: 0.6, pose: (k, s, r, amp, a) => {
    const dh = a?.aim || 0, up = Math.max(0, dh), dn = Math.max(0, -dh), w = Math.sin(k * Math.PI * 4) * 0.035, over = s > 0 ? 1 : 0;
    return { ax: (over ? -1.45 : -0.85) - 0.4 * up * over, ay: s * -0.8, az: s * 0.16, fx: -1.15, tx: 0.08 + 0.55 * dn, hx: 0.12 - 0.5 * up, hz: 0.16, tz: 0.05 + w }; } },
  // whistle: the fingers to the mouth, the head up a touch, held for about half a second
  whistle: { dur: 0.9, pose: (k, s) => ({ ax: -1.2, az: -s * 0.1, ay: -s * 0.85, fx: -2.25, hx: -0.06 }) },
  // (moving over to another seat of a motor vehicle, vehicles.js switchSeat: both hands down on the seat, leaning over, and back)
  shuffle: { dur: 0.6, both: true, pose: (k, s) => { const x = Math.sin(Math.PI * k); return { ax: -0.45 * x, az: s * 0.35 * x, fx: -0.35 * x, tx: 0.3 * x, hx: -0.1 * x }; } },
  // (seated, into the glovebox or over the rear seat into the boot, carbox.js: the arm out ahead and across, the trunk leaning to it, and back)
  reach: { dur: 0.9, pose: (k, s) => { const e = Math.min(1, k * 4, (1 - k) * 4), q = e * e * (3 - 2 * e); return { ax: -1.2 * q, ay: s * 0.45 * q, az: -s * 0.05 * q, fx: -0.3 * q, tx: 0.25 * q, ty: -s * 0.25 * q, hx: 0.08 * q }; } },
  // (winding a vehicle's window by hand, carcabin.js: the hand on the crank down by the door, going round three times)
  crank: { dur: 1.2, pose: (k, s) => { const r = 2 * Math.PI * 3 * k; return { ax: -0.55 + 0.22 * Math.sin(r), az: s * 0.25, fx: -1.25 + 0.3 * Math.cos(r), hx: 0.12 }; } },
  // A sip from the canteen or the jug in the hand (gather.js sip): up to the mouth, tipped up, the head back, and down
  sip: { dur: 1.4, tool: true, pose: k => ({ ax: keys(SIP.ax, k), fx: keys(SIP.fx, k), hx: keys(SIP.hx, k), tilt: keys(SIP.tilt, k) }) },
};
// In the tub: sitting on its floor with the legs straight forward under the water, the back leaning on its end, the head
// up to look ahead and the arms resting on the rims (after animate() and the crouch: written whole, not added)
function bathBones(P) {
  for (const l of P.legs) { l.rotation.x = -1.42; l.rotation.z = 0; }
  for (const k of P.shins || []) k.rotation.x = 0.18;
  P.torso.rotation.x = -0.3;
  P.head.rotation.x = 0.24;
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;   // (arms[0], the right one, goes out to -x: see EMOTES)
    P.arms[i].rotation.x = 0.2; P.arms[i].rotation.z = s * 0.62;
    if (P.fore?.[i]) P.fore[i].rotation.x = -0.35;
  }
}
// Hands tied behind the back (k 0..1): both upper arms back and in towards the spine, the elbows nearly straight, so the wrists meet
// behind the hips (see TIED)
function tiedArms(P, k) {
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1, A = P.arms[i], F = P.fore?.[i];   // (arms[0], the right one: in is -s, as shiverBones)
    if (!A) continue;
    A.rotation.x += (TIED.ax - A.rotation.x) * k; A.rotation.z += (-s * TIED.az - A.rotation.z) * k;
    if (F) F.rotation.x += (TIED.fx - F.rotation.x) * k;
  }
}
// Shivering (k 0..1 eases it in and out; t the time, for the tremble): the shoulders up, the arms hugging the chest (only
// the free one when the hand holds something: a player's tool hand is P.toolArm), and the trunk trembling
function shiverBones(m, P, k, t, player) {
  const b = P.r.bones, tr = Math.sin(t * Math.PI * 2 * SHIVER.hz) * 0.02 * k;
  if (b.clavL && b.clavR) { b.clavL.rotation.z += 0.13 * k; b.clavR.rotation.z -= 0.13 * k; }
  const arms = player && m.holding ? [1 - P.toolArm] : [0, 1];
  for (const i of arms) {
    const s = i === 0 ? -1 : 1, A = P.arms[i], F = P.fore?.[i];
    // (the upper arm close to the side and in towards the chest, the forearm folded across it: a hug, the hand on the
    // other side's ribs. Raised higher, the hand came up by the face, palm out, and read as a wave)
    A.rotation.x += (SHIVER.ax - A.rotation.x) * k;
    A.rotation.z += (-s * SHIVER.az - A.rotation.z) * k + s * tr;
    A.rotation.y = s * SHIVER.ay * k;   // (nothing else turns the arm about its length: put back to 0 when it ends)
    if (F) F.rotation.x += (SHIVER.fx - F.rotation.x) * k;
  }
  P.torso.rotation.x += 0.07 * k; P.torso.rotation.z += tr * 0.5;
  P.head.rotation.x += 0.08 * k;
}
const PUSH = {
  ax: [[0, -0.3], [0.22, -1.1], [0.38, -1.32], [0.75, -1.3], [1, -0.3]],
  fx: [[0, -0.4], [0.22, -1.45], [0.38, -0.12], [0.75, -0.2], [1, -0.4]],
  tx: [[0, 0], [0.22, 0.04], [0.38, 0.16], [0.75, 0.12], [1, 0]],
};
const PULL = {
  ax: [[0, -0.3], [0.3, -1.35], [0.42, -1.35], [0.78, -0.8], [1, -0.3]],
  fx: [[0, -0.4], [0.3, -0.12], [0.42, -0.15], [0.78, -1.45], [1, -0.4]],
  tx: [[0, 0], [0.3, 0.14], [0.42, 0.12], [0.78, -0.08], [1, 0]],
};
// (low: a gate's top rail, ~0.85 m up and ~0.5 m ahead. The arm hangs from the trunk, so leaning in 0.42 the arm at -1.0 is
// ~0.6 rad below level ahead of the shoulder, as the table games' place; the hand meets the rail at the same moments as the
// chest-high ones, doorwalk.js CONTACT: 0.38 of the push, 0.4 of the pull)
const LOW_PUSH = {
  ax: [[0, -0.3], [0.22, -0.72], [0.38, -1.0], [0.75, -0.98], [1, -0.3]],
  fx: [[0, -0.4], [0.22, -1.25], [0.38, -0.12], [0.75, -0.18], [1, -0.4]],
  tx: [[0, 0], [0.22, 0.2], [0.38, 0.42], [0.75, 0.36], [1, 0]],
};
const LOW_PULL = {
  ax: [[0, -0.3], [0.3, -1.0], [0.42, -1.0], [0.78, -0.62], [1, -0.3]],
  fx: [[0, -0.4], [0.3, -0.12], [0.42, -0.15], [0.78, -1.2], [1, -0.4]],
  tx: [[0, 0], [0.3, 0.42], [0.42, 0.4], [0.78, 0.08], [1, 0]],
};
const SIP = {
  ax: [[0, -0.3], [0.3, -1.15], [0.75, -1.15], [1, -0.3]],
  fx: [[0, -0.6], [0.3, -2.0], [0.75, -2.0], [1, -0.6]],
  hx: [[0, 0], [0.3, -0.25], [0.75, -0.3], [1, 0]],
  tilt: [[0, 0], [0.3, 0.9], [0.75, 0.9], [1, 0]],
};
const DRINK = {
  ax: [[0, -0.2], [0.25, -0.55], [0.5, -1.05], [0.7, -1.05], [1, -0.2]],
  az: [[0, 0.1], [0.25, -0.12], [0.5, -0.22], [0.7, -0.22], [1, 0.1]],
  fx: [[0, -0.3], [0.25, -0.25], [0.5, -2.15], [0.7, -2.15], [1, -0.3]],
  hx: [[0, 0.2], [0.25, 0.32], [0.5, -0.12], [0.7, -0.2], [1, 0.2]],
  tx: [[0, 0.2], [0.25, 0.38], [0.5, 0.06], [0.7, 0.04], [1, 0.2]],
};
// How far the player's gesture raises the arm now (0 if they are not using anything)
export function swingArm(m) { const a = m?.anim; return a ? keys(a.ge.arm, Math.min(1, a.t / a.dur)) : 0; }
// Has a cycle (from 0 to 1, starting over) passed at, going from a to b?
const passed = (a, b, at) => (a <= b ? a < at && b >= at : a < at || b >= at);
// The value at moment k, smoothed between keys
function keys(list, k) {
  for (let i = 1; i < list.length; i++) {
    const [k1, v1] = list[i];
    if (k <= k1) { const [k0, v0] = list[i - 1], t = (k - k0) / (k1 - k0 || 1); return v0 + (v1 - v0) * t * t * (3 - 2 * t); }
  }
  return list[list.length - 1][1];
}

// The name over the head at the head's own height, whoever's it is (a tall body, a child, riding, sitting, lying: the user's
// list, 2026-11-29); a little over the top of the head, softly (its pose moves the head each frame)
const TAG_V = new THREE.Vector3();
function tagOverHead(m) {
  const H = m.person?.head;
  if (!H) return;
  m.root.updateMatrixWorld(true);
  H.getWorldPosition(TAG_V); m.root.worldToLocal(TAG_V);
  const want = TAG_V.y + 0.34;
  m.tag.position.y += (want - m.tag.position.y) * (Math.abs(want - m.tag.position.y) > 0.5 ? 1 : 0.25);
}
// The name over the head (of the other players): it is always seen, through the walls too.
// The label is painted once into a texture: if the game's font is not in yet, it is painted again (with its own width)
// as soon as it arrives, so it never stays in the fallback font
const TAG_FONT = '600 30px Barlow, system-ui, sans-serif';
function nameTag(name) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false }));
  const paint = () => {
    const c = document.createElement('canvas'), x = c.getContext('2d');
    x.font = TAG_FONT;
    const w = Math.ceil(x.measureText(name).width) + 26;
    c.width = w; c.height = 46;
    x.fillStyle = 'rgba(30, 20, 14, 0.72)';
    x.beginPath(); x.roundRect(0, 0, w, 46, 12); x.fill();
    x.font = TAG_FONT; x.fillStyle = '#ffe7b0'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(name, w / 2, 24);
    const t = new THREE.CanvasTexture(c), old = s.material.map;
    t.colorSpace = THREE.SRGBColorSpace;
    s.material.map = t; s.material.needsUpdate = true;
    old?.dispose();
    s.scale.set(0.3 * w / 46, 0.3, 1);
  };
  paint();
  if (document.fonts && !document.fonts.check(TAG_FONT, name)) document.fonts.load(TAG_FONT, name).then(paint, () => {});
  s.position.y = 1.8;
  s.renderOrder = 10;
  return s;
}

// The health of somebody in a fist fight with you (brawl.js e.fightHp, 0..1, while the fight lasts; plan C6): a thin bar over
// the head (under the name of another player), seen through walls as a name is. Painted again only when it changes by 2 %
function fightBar(m, e) {
  const v = e.fightHp;
  if (v === undefined || !m.person?.head) { if (m.fbar) { m.root.remove(m.fbar); m.fbar.material.map?.dispose(); m.fbar.material.dispose(); m.fbar = null; } return; }
  if (!m.fbar) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 8;
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    m.fbar = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false }));
    m.fbar.scale.set(0.42, 0.055, 1); m.fbar.renderOrder = 10; m.fbarQ = -1; m.fbar.userData.c = c;
    m.root.add(m.fbar);
  }
  const q = Math.round(Math.max(0, Math.min(1, v)) * 50);
  if (q !== m.fbarQ) {
    m.fbarQ = q;
    const c = m.fbar.userData.c, x = c.getContext('2d');
    x.clearRect(0, 0, 64, 8); x.fillStyle = 'rgba(8, 8, 10, 0.72)'; x.fillRect(0, 0, 64, 8);
    x.fillStyle = q > 20 ? '#e0a050' : '#d9503f'; x.fillRect(1, 1, Math.round(62 * q / 50), 6);
    m.fbar.material.map.needsUpdate = true;
  }
  m.fbar.visible = !e.down && !e.hidden;
  if (!m.fbar.visible) return;
  m.root.updateMatrixWorld(true);
  m.person.head.getWorldPosition(TAG_V); m.root.worldToLocal(TAG_V);
  m.fbar.position.y = TAG_V.y + (m.tag ? 0.15 : 0.3);
}

// Which way an entity faces (angle in the plane), or null if unknown
function facing(e) {
  if (e.dir && (e.dir[0] || e.dir[1])) return Math.atan2(e.dir[0], e.dir[1]);
  if (e.view) { const [sx, sy] = screenDirOf(e.view, e.flip); const [wx, wy] = screenToWorld(sx, sy); return Math.atan2(wx, wy); }
  if (e.vx || e.vy) return Math.atan2(e.vx, e.vy);
  return null;
}
function turnTo(o, yaw, dt) {
  let d = yaw - o.rotation.y;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  o.rotation.y += d * Math.min(1, dt * 10);
}

// ---------- monstruos ----------
function monsterModel(type) {
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  if (type === 'limo') {
    const goo = new THREE.MeshStandardMaterial({ color: '#6ad04a', roughness: 0.2, metalness: 0, transparent: true, opacity: 0.85, emissive: '#1a5010', emissiveIntensity: 0.4 });
    mesh(G.ball, goo, { p: [0, 0.25, 0], s: [0.36, 0.28, 0.36] }, body);
    mesh(G.ball, M('#3a8a2a'), { p: [0, 0.18, 0], s: [0.2, 0.15, 0.2] }, body);
    for (const s of [-1, 1]) { mesh(G.ball, M('#ffffff'), { p: [s * 0.11, 0.33, 0.27], s: 0.06 }, body); mesh(G.ball, M('#141414'), { p: [s * 0.11, 0.33, 0.32], s: 0.03 }, body); }
  } else if (type === 'murcielago') {
    const fur = M('#4a3a5a'), wing = new THREE.MeshStandardMaterial({ color: '#2e2438', roughness: 0.8, side: THREE.DoubleSide });
    mesh(G.ball, fur, { p: [0, 0, 0], s: [0.13, 0.15, 0.13] }, body);
    for (const s of [-1, 1]) { mesh(G.cone, fur, { p: [s * 0.07, 0.16, 0.02], s: [0.04, 0.1, 0.04] }, body); mesh(G.ball, M('#ff4a3a', { emissive: '#ff2010', emissiveIntensity: 0.8 }), { p: [s * 0.05, 0.04, 0.11], s: 0.025 }, body); }
    const wings = [-1, 1].map(s => {
      const g = new THREE.Group(); g.position.set(s * 0.1, 0.02, 0); body.add(g);
      const shape = new THREE.Shape(); shape.moveTo(0, 0); shape.lineTo(0.45, 0.12); shape.lineTo(0.38, -0.05); shape.lineTo(0.28, 0.02); shape.lineTo(0.2, -0.1); shape.lineTo(0.1, 0); shape.lineTo(0, -0.08);
      const w = new THREE.Mesh(new THREE.ShapeGeometry(shape), wing); w.scale.x = s; w.rotation.x = -Math.PI / 2; w.castShadow = true; g.add(w);
      return g;
    });
    root.userData.wings = wings;
  } else {   // skeleton
    const bone = M('#e8e2d0'), dark = M('#2a2420');
    mesh(G.ball, bone, { p: [0, 1.0, 0], s: [0.2, 0.22, 0.2] }, body);
    for (const s of [-1, 1]) mesh(G.ball, dark, { p: [s * 0.07, 1.02, 0.16], s: 0.045 }, body);
    mesh(G.cyl, bone, { p: [0, 0.68, 0], s: [0.03, 0.4, 0.03] }, body);
    for (let i = 0; i < 4; i++) mesh(G.cyl, bone, { p: [0, 0.8 - i * 0.08, 0.02], s: [0.13 - i * 0.012, 0.025, 0.08], r: [0, 0, 0] }, body);
    mesh(G.ball, bone, { p: [0, 0.46, 0], s: [0.13, 0.06, 0.09] }, body);
    const legs = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 0.08, 0.46, 0); mesh(G.cyl, bone, { p: [0, -0.22, 0], s: [0.025, 0.44, 0.025] }, g); body.add(g); return g; });
    const arms = [-1, 1].map(s => { const g = new THREE.Group(); g.position.set(s * 0.17, 0.86, 0); mesh(G.cyl, bone, { p: [0, -0.2, 0], s: [0.02, 0.4, 0.02] }, g); body.add(g); return g; });
    root.userData.limbs = { legs, arms };
  }
  root.traverse(o => { if (o.isMesh) o.castShadow = true; });
  root.userData.body = body;
  return root;
}
function animateMonster(m, e, dt, t) {
  const u = m.root.userData;
  m.phase += dt * (4 + m.speed * 5);
  // (a job's guard asleep, missions/strongbox.js: the slime flattened and breathing slowly, the skeleton sitting slumped on
  // the ground; k eases into it and out of it)
  const k = u.sleepK = (u.sleepK || 0) + ((e.sleep ? 1 : 0) - (u.sleepK || 0)) * Math.min(1, dt * 2.5);
  if (k > 0.02 && e.type !== 'murcielago') {
    const b = Math.sin(t * 1.3 + m.phase * 0.01) * 0.025;
    if (e.type === 'limo') { u.body.scale.set(1 + 0.2 * k, 1 - 0.36 * k + b, 1 + 0.2 * k); u.body.position.y = 0; }
    else {
      u.body.position.y = -0.43 * k; u.body.rotation.x = 0.32 * k + b;
      for (const L of u.limbs.legs) L.rotation.x = -1.45 * k;
      u.limbs.arms[0].rotation.x = u.limbs.arms[1].rotation.x = -0.35 * k; u.limbs.arms[0].rotation.z = 0.15 * k; u.limbs.arms[1].rotation.z = -0.15 * k;
    }
    if (k > 0.5) return;
  } else if (u.sleepK !== undefined && e.type === 'esqueleto') { u.body.position.y = 0; u.body.rotation.x = 0; u.limbs.arms[0].rotation.z = u.limbs.arms[1].rotation.z = 0; }
  if (e.type === 'limo') { const s = Math.sin(m.phase * 1.5); u.body.scale.set(1 + s * 0.08, 1 - s * 0.12, 1 + s * 0.08); u.body.position.y = Math.max(0, s) * 0.12 * Math.min(1, m.speed); }
  else if (e.type === 'murcielago') { const f = Math.sin(t * 22 + m.phase) * 0.9; u.wings[0].rotation.z = f; u.wings[1].rotation.z = -f; }
  else { const k = Math.min(1, m.speed), s = Math.sin(m.phase) * 0.7 * k; u.limbs.legs[0].rotation.x = s; u.limbs.legs[1].rotation.x = -s; u.limbs.arms[0].rotation.x = -s - 0.3; u.limbs.arms[1].rotation.x = s - 0.3; }
}

// ---------- horse and boat ----------
const OAR_DIP = 0.4;   // how far the oars dip toward the water from the horizontal (rad): the blade stays in
export function boatModel() {
  // The rowing boat: the clinker hull of places3d.js (rowBoatGeo), its bow to +z, and its two oars, that the rower moves. Its
  // geometry and material are its own (they go with it)
  const root = new THREE.Group(), G = rowBoatGeo(), M = mat({ vertexColors: true, roughness: 0.85 });
  root.add(new THREE.Mesh(G.hull, M));
  for (const s of [-1, 1]) {
    const oar = new THREE.Group();
    oar.add(new THREE.Mesh(s < 0 ? G.oar : G.oar.clone(), M));
    oar.position.set(s * 0.5, 0.5, 0); oar.rotation.z = s * (Math.PI / 2 - OAR_DIP); oar.userData.side = s;
    root.add(oar); (root.userData.oars ||= []).push(oar);
  }
  root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return root;
}

// ---------- tools ----------
// The tools in the hand: the handle runs along +y from the fist and the heads are extruded
// profiles (the axe's blade, the pick's crescent, the scythe's blade, the hoe's blade, the sword's blade),
// with the edge a lighter shade (a little thicker than the head, so it shows on both faces). The metal ones shine.
const SHAPES = new Map();
// A profile (list of THREE.Shape orders) extruded with its thickness, centred in z
function profile(key, draw, depth, bevel = 0.004) {
  if (!SHAPES.has(key)) {
    const sh = new THREE.Shape();
    draw(sh);
    const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 10 });
    geo.translate(0, 0, -depth / 2);
    geo.computeVertexNormals();
    SHAPES.set(key, geo);
  }
  return SHAPES.get(key);
}
const AXE = sh => { sh.moveTo(-0.04, -0.045); sh.lineTo(0.03, -0.035); sh.quadraticCurveTo(0.08, -0.06, 0.125, -0.115); sh.quadraticCurveTo(0.175, 0, 0.125, 0.115); sh.quadraticCurveTo(0.08, 0.06, 0.03, 0.035); sh.lineTo(-0.04, 0.045); sh.lineTo(-0.04, -0.045); };
const AXE_EDGE = sh => { sh.moveTo(0.125, -0.115); sh.quadraticCurveTo(0.175, 0, 0.125, 0.115); sh.quadraticCurveTo(0.152, 0, 0.11, -0.1); };
const PICK = sh => { sh.moveTo(-0.27, -0.07); sh.quadraticCurveTo(-0.13, 0.06, 0, 0.05); sh.quadraticCurveTo(0.13, 0.06, 0.27, -0.07); sh.quadraticCurveTo(0.12, -0.005, 0, -0.025); sh.quadraticCurveTo(-0.12, -0.005, -0.27, -0.07); };
const SCYTHE = sh => { sh.moveTo(-0.01, 0.025); sh.quadraticCurveTo(0.24, 0.07, 0.5, -0.09); sh.quadraticCurveTo(0.27, -0.005, -0.01, -0.03); sh.lineTo(-0.01, 0.025); };
const SCYTHE_EDGE = sh => { sh.moveTo(0.5, -0.09); sh.quadraticCurveTo(0.27, -0.005, -0.01, -0.03); sh.lineTo(-0.01, -0.018); sh.quadraticCurveTo(0.27, 0.01, 0.5, -0.09); };
// The claw hammer, seen from its side (its face to x+, as an axe's edge): the cheek with the neck of its face, and one prong
// of the claw (two, side by side, with a gap between)
const HAMMER_CHEEK = sh => { sh.moveTo(-0.03, -0.021); sh.lineTo(0.026, -0.021); sh.quadraticCurveTo(0.04, -0.014, 0.058, -0.014); sh.lineTo(0.058, 0.014); sh.quadraticCurveTo(0.04, 0.014, 0.026, 0.023); sh.lineTo(-0.03, 0.025); sh.lineTo(-0.03, -0.021); };
const HAMMER_CLAW = sh => { sh.moveTo(-0.026, 0.025); sh.quadraticCurveTo(-0.08, 0.03, -0.122, -0.026); sh.lineTo(-0.114, -0.031); sh.quadraticCurveTo(-0.076, 0.004, -0.026, -0.016); sh.lineTo(-0.026, 0.025); };
const HOE = sh => { sh.moveTo(-0.075, 0); sh.lineTo(0.075, 0); sh.lineTo(0.06, 0.13); sh.lineTo(-0.06, 0.13); sh.lineTo(-0.075, 0); };
const BLADE = sh => { sh.moveTo(-0.028, 0); sh.lineTo(0.028, 0); sh.lineTo(0.028, 0.47); sh.lineTo(0, 0.56); sh.lineTo(-0.028, 0.47); sh.lineTo(-0.028, 0); };
// The knives (knives.js), their edge to x+ as an axe's: the hunting knife's clip point with its curved belly, and the kitchen
// knife's broad chef's blade, straight along the edge until it sweeps up to the point. KNIFE_BLADE: [x0, x1, length] of each
const HUNT_BLADE = sh => { sh.moveTo(-0.011, 0); sh.lineTo(0.015, 0); sh.lineTo(0.016, 0.075); sh.quadraticCurveTo(0.017, 0.125, -0.004, 0.145); sh.lineTo(-0.009, 0.118); sh.lineTo(-0.011, 0.1); sh.lineTo(-0.011, 0); };
const CHEF_BLADE = sh => { sh.moveTo(-0.008, 0); sh.lineTo(0.03, 0); sh.lineTo(0.03, 0.095); sh.quadraticCurveTo(0.029, 0.165, -0.006, 0.19); sh.lineTo(-0.008, 0.18); sh.lineTo(-0.008, 0); };
const KNIFE_BLADE = { hunting_knife: [-0.011, 0.016, 0.145], kitchen_knife: [-0.008, 0.03, 0.19] };
// The shovel: the blade with square shoulders (where one treads) and a rounded tip, and its edge, a strip along the tip
const SPADE = sh => { sh.moveTo(-0.03, -0.035); sh.lineTo(0.03, -0.035); sh.lineTo(0.105, 0.012); sh.lineTo(0.115, 0.19); sh.quadraticCurveTo(0.105, 0.285, 0, 0.31); sh.quadraticCurveTo(-0.105, 0.285, -0.115, 0.19); sh.lineTo(-0.105, 0.012); sh.lineTo(-0.03, -0.035); };
const SPADE_EDGE = sh => { sh.moveTo(0.115, 0.19); sh.quadraticCurveTo(0.105, 0.285, 0, 0.31); sh.quadraticCurveTo(-0.105, 0.285, -0.115, 0.19); sh.lineTo(-0.1, 0.19); sh.quadraticCurveTo(-0.09, 0.27, 0, 0.292); sh.quadraticCurveTo(0.09, 0.27, 0.1, 0.19); sh.lineTo(0.115, 0.19); };
// The heap of earth on the full shovel: a deformed faceted ball (clods), squashed on the blade. Once
let DIRT_GEO = null;
function dirtGeo() {
  if (DIRT_GEO) return DIRT_GEO;
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + 0.18 * Math.sin(v.x * 7.1 + v.y * 3.3) * Math.sin(v.z * 5.7 - v.y * 2.1);
    p.setXYZ(i, v.x * k, v.y * k, Math.max(-0.35, v.z) * k);
  }
  g.computeVertexNormals();
  return (DIRT_GEO = g);
}

// The bow: two curved limbs, with the grip in the hand, and the string in two stretches, which pull back when drawn
// (pullBow). The arrow, only when drawing it. It faces z+
const BOW_END = [0.46, -0.13];   // (the top tip: y, z)
function bowModel() {
  const g = new THREE.Group(), wood = M('#7a4e2c'), grip = M('#3a2416'), line = M('#efe6d4');
  const curve = new THREE.CatmullRomCurve3([[0, -0.46, -0.13], [0, -0.3, 0.02], [0, 0, 0.08], [0, 0.3, 0.02], [0, 0.46, -0.13]].map(v => new THREE.Vector3(...v)));
  g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 18, 0.018, 6), wood));
  mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.13, 8), grip, { p: [0, 0, 0.08] }, g);
  const seg = () => mesh(new THREE.CylinderGeometry(0.005, 0.005, 1, 4), line, { p: [0, 0, 0] }, g), arrow = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.62, 6), M('#b08a58'), { p: [0, 0, 0.31], r: [Math.PI / 2, 0, 0] }, arrow);
  mesh(new THREE.ConeGeometry(0.022, 0.07, 6), M('#8a9098'), { p: [0, 0, 0.65], r: [Math.PI / 2, 0, 0] }, arrow);
  g.add(arrow);
  g.userData.bow = { up: seg(), down: seg(), arrow };
  pullBow(g, 0);
  return g;
}
// A long gun (firearms.js), held as a tool is, along y: the walnut stock below the hand (its butt at y BUTT), the dark action
// at it with the trigger's guard under it, the barrel (or the shotgun's two, side by side) up from there. The top of the gun
// is -z. The rifle: a notch at the back and a post at the muzzle for the iron sights, and its bolt (userData.bolt: lifted
// and drawn back by gunParts); the shotgun: a bead at the muzzle, and its barrels and fore-end on the hinge (userData.brk:
// broken open by gunParts). userData.stock: its meshes behind the hand (from your own eyes, aimed, under the cheek: unseen,
// engine.js gunView). userData.grip: where the hands go, in the gun's own frame (r the shooting hand's palm on the
// wrist of the stock, l the other's under the fore-end, bolt the bolt's knob, port where a round goes in); the fore-end's
// point is the hinge's for the shotgun (gunPoint)
const BUTT = -0.38, PAD_Z = 0.023, SIGHT = 0.037;   // (SIGHT: how far over the bores the rifle's sights stand)   // (the butt's end, along the gun; the middle of its pad, under the bores' line: +z)
function gunModel(kind) {
  const g = new THREE.Group(), wood = M('#5a3820'), dark = M('#26262a'), steel = mat({ color: '#3c4046', metalness: 0.75, roughness: 0.35 });
  const shot = kind === 'shotgun', len = shot ? 0.66 : 0.74, top = 0.14 + len;
  // (the stock drops from the line of the bores, its comb at the top of the barrel: the eye looks over it along the sights)
  g.userData.stock = [
    mesh(new THREE.BoxGeometry(0.04, 0.3, 0.07), wood, { p: [0, -0.23, PAD_Z] }, g),                    // the stock, the butt down
    mesh(new THREE.BoxGeometry(0.032, 0.09, 0.045), wood, { p: [0, -0.04, 0.012] }, g),                // its wrist, slimmer, in the hand
    mesh(new THREE.BoxGeometry(0.044, 0.018, 0.074), M('#2a1a10'), { p: [0, BUTT + 0.009, PAD_Z] }, g)];   // the butt pad
  mesh(new THREE.BoxGeometry(0.036, 0.16, 0.05), dark, { p: [0, 0.06, 0] }, g);                     // the action
  mesh(new THREE.BoxGeometry(0.006, 0.05, 0.018), dark, { p: [0, 0.03, 0.034] }, g);                 // the trigger's guard
  // (the shotgun's barrels, fore-end and bead turn on the hinge at the front of the action, under the bores)
  const brk = shot ? new THREE.Group() : null, B = brk || g, hy = shot ? 0.13 : 0, hz = shot ? 0.02 : 0;
  if (brk) { brk.position.set(0, hy, hz); g.add(brk); }
  mesh(new THREE.BoxGeometry(0.034, 0.24, 0.04), wood, { p: [0, 0.25 - hy, 0.012 - hz] }, B);        // the fore-end
  for (const x of shot ? [-0.011, 0.011] : [0]) mesh(new THREE.CylinderGeometry(0.01, 0.01, len, 8), steel, { p: [x, 0.14 + len / 2 - hy, -0.008 - hz] }, B);
  if (shot) {
    mesh(new THREE.BoxGeometry(0.008, len - 0.04, 0.006), steel, { p: [0, 0.14 + len / 2 - hy, -0.019 - hz] }, B);   // the rib between the barrels
    mesh(new THREE.SphereGeometry(0.0045, 6, 4), M('#d8d2c0'), { p: [0, top - 0.012 - hy, -0.025 - hz] }, B);        // the bead
  } else {
    // (the sights stand over the action's top, so the eye on the stock sees the post in the notch: SIGHT over the bore)
    mesh(new THREE.BoxGeometry(0.005, 0.014, SIGHT - 0.008), steel, { p: [0, top - 0.012, -0.008 - (SIGHT + 0.008) / 2] }, g);   // the front post, on its ramp
    for (const x of [-0.006, 0.006]) mesh(new THREE.BoxGeometry(0.004, 0.01, SIGHT - 0.006), steel, { p: [x, 0.44, -0.008 - (SIGHT + 0.006) / 2] }, g);   // the rear notch
    const bolt = new THREE.Group(); bolt.position.set(0, 0.08, -0.008); g.add(bolt);
    mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.09, 8), steel, { p: [0, -0.01, 0] }, bolt);                    // the bolt's body
    mesh(new THREE.BoxGeometry(0.03, 0.008, 0.008), steel, { p: [0.022, -0.04, 0.004] }, bolt);                   // its handle, out to the side
    mesh(new THREE.SphereGeometry(0.009, 8, 6), dark, { p: [0.038, -0.04, 0.008] }, bolt);                        // and the knob
    g.userData.bolt = bolt;
  }
  const tip = new THREE.Object3D(); tip.position.set(0, top + 0.02 - hy, -0.008 - hz); B.add(tip);
  g.userData.muzzle = tip;   // (where the flash and the smoke come out: three/fx.js)
  g.userData.brk = brk;
  g.userData.grip = { r: new THREE.Vector3(0, -0.035, 0.03), l: new THREE.Vector3(0, 0.15, 0.05), bolt: new THREE.Vector3(0.038, 0.04, 0.02), port: new THREE.Vector3(0.026, shot ? 0.13 : 0.07, -0.02), hinge: [hy, hz] };
  return g;
}
// The gun's moving parts (gunModel): the rifle's bolt worked (bolt 0 closed, 1 lifted and drawn back), the shotgun broken
// open (open 0..1, the barrels down on the hinge)
const BOLT_LIFT = 1.35, BOLT_BACK = 0.065, BREAK = 0.6;
export function gunParts(gun, bolt, open) {
  const u = gun?.userData;
  if (!u) return;
  if (u.bolt) { const lift = Math.min(1, bolt * 2), back = Math.max(0, bolt * 2 - 1); u.bolt.rotation.y = BOLT_LIFT * lift; u.bolt.position.y = 0.08 - BOLT_BACK * back; }
  if (u.brk) u.brk.rotation.x = BREAK * open;
}
// A point of the gun's frame (gunModel grip) as it is with the shotgun broken by open, into out
function gunPoint(gun, p, open, out) {
  out.copy(p);
  const h = gun.userData.grip.hinge;
  if (gun.userData.brk && open > 0 && p.y > h[0]) { out.y -= h[0]; out.z -= h[1]; out.applyAxisAngle(X_AXIS, BREAK * open); out.y += h[0]; out.z += h[1]; }
  return out;
}
const X_AXIS = new THREE.Vector3(1, 0, 0);
// Drawing whatever bow is in this group: k from 0 (slack) to 1
export function pullBow(root, k) {
  let bow = null;
  root.traverse(o => { if (o.userData.bow) bow = o.userData.bow; });
  if (!bow || bow.k === k) return;
  bow.k = k;
  const [y, z] = BOW_END, back = z - 0.3 * k, len = Math.hypot(y, back - z), ang = Math.atan2(back - z, y);
  // (each stretch, from the end to the point it is pulled from)
  bow.up.position.set(0, y / 2, (z + back) / 2); bow.up.rotation.x = ang; bow.up.scale.y = len;
  bow.down.position.set(0, -y / 2, (z + back) / 2); bow.down.rotation.x = -ang; bow.down.scale.y = len;
  bow.arrow.visible = k > 0.01; bow.arrow.position.set(0, 0, back);
}

// The food or drink held in the hand: food3d.js's model, in the palm and a little bigger than in reality
const BALL = 'pelota';
function ballInHand() { const g = roundDrop(BALL); g.position.set(0, -0.02, 0.09); return g; }   // (in the palm, as the food)
function foodInHand(id) {
  const f = foodModel(id);
  if (!f) return null;
  const g = new THREE.Group(); f.scale.setScalar(1.25); f.position.set(0, -0.03, 0.03); g.add(f);
  return g;
}
const SEATS = new Set(['silla', 'taburete', 'sofa', 'sillon', 'barber_chair', 'tattoo_chair', 'pew']);
// Is the screen dark (a door, a jump, sleeping)?
let FADE = null;
const covered = () => typeof document !== 'undefined' && !!(FADE ||= document.getElementById('fade'))?.classList.contains('on');
// The swap that waits for an idle moment (Actors.later): s before it is done anyway, standing still or out of sight, and at most
const LATER_STILL = 45, LATER_MAX = 600;
// The look without what may wait: the backpack (as bodyKey), the growth steps and the wear of the clothes; once per look
const CALM_KEYS = new WeakMap();
function calmKey(look) {
  let k = CALM_KEYS.get(look);
  if (k === undefined) {
    const { hairGrow, beardGrow, wear, ...rest } = look, w = wear && {};
    if (wear) for (const s in wear) if (s !== 'espalda') { const it = wear[s]; w[s] = it && it.r !== undefined ? { ...it, r: undefined } : it; }
    CALM_KEYS.set(look, (k = JSON.stringify([rest, w])));
  }
  return k;
}
// The look without the backpack (so as not to rebuild the person if only that changes), once per look
const BODY_KEYS = new WeakMap();
function bodyKey(look) {
  let k = BODY_KEYS.get(look);
  if (k === undefined) BODY_KEYS.set(look, (k = JSON.stringify(look.wear?.espalda ? { ...look, wear: { ...look.wear, espalda: undefined } } : look)));
  return k;
}
// The tools as they go on the body (kit3d.js bakeStowed), one geometry per id, made the first time: never released
// (about a dozen small ones), so whoever places them clones them first (buildKit)
const STOWED = new Map();
export function stowedGeo(id) {
  if (!STOWED.has(id)) { const model = toolModel(ITEMS[id]?.empty || id); STOWED.set(id, model ? bakeStowed(model, kindOf(id)) : null); }
  return STOWED.get(id);
}
// The same on any person (the inventory's preview, which has no hand: everything shows)
export function kitOn(P, ids) {
  const shown = shownOf(placeKit(ids, { bag: !!P.bag }), null);
  P.setKit(shown.length ? buildKit(shown, P.bagFit(), P.beltFit(), stowedGeo, { bag: !!P.bag }) : {});
}
// Where a worn blade is chipped, in the model's own frame (top: where its haft ends, toolModel's top): [position, rotation, size]
const NOTCH = {
  hacha: y => [[0.15, y + 0.035, 0], [0, 0, 0.3], [0.02, 0.022, 0.05]],
  pico: y => [[0.215, y - 0.041, 0], [0, 0, 0.35], [0.02, 0.012, 0.045]],
  guadana: y => [[0.26, y - 0.02 - 0.029, 0], [0, 0, 0.05], [0.03, 0.014, 0.024]],
  azada: y => [[0.03, y - 0.0275, 0.0927], [Math.PI - 0.35, 0, 0], [0.024, 0.02, 0.03]],
  pala: y => [[0.077, y + 0.07 + 0.259, 0.031], [0.12, 0, 0], [0.024, 0.022, 0.026]],
};
// A worn tool (worntool.js wearStage: 0 new, 1 used, 2 worn, 3 about to break): its iron darker and rusting, its edge dulled
// and, from worn on, a chip out of the blade (a dark bite, toolModel's userData.notch). Run only when the stage changes, on
// this one model's materials (each tool in a hand has its own); stage 0 puts it back as new (mended at the anvil).
// own: what to do with a mesh added to the player's hand (actors.js ownMesh, for its outline)
const GRIME = new THREE.Color('#34302c'), RUST = new THREE.Color('#7a3c1c');
const WEAR_LOOK = [[0, 0, 0], [0.12, 0.06, 0.08], [0.26, 0.18, 0.2], [0.4, 0.3, 0.32]];   // [grime, rust, rougher] by stage
let NOTCH_GEO = null;
export function wearLook(tool, stage, own = null) {
  if (!tool) return;
  const [dk, rk, rough] = WEAR_LOOK[stage] || WEAR_LOOK[0];
  tool.traverse(o => {
    const part = o.isMesh && !Array.isArray(o.material) && o.userData.wearPart;
    if (!part) return;
    const mt = o.material, u = o.userData, edge = part === 'edge';
    if (!u.wearBase) u.wearBase = [mt.color.clone(), mt.roughness, mt.metalness];
    const [c, r, me] = u.wearBase;
    mt.color.copy(c).lerp(GRIME, edge ? dk * 1.3 : dk).lerp(RUST, edge ? rk * 0.4 : rk);
    mt.roughness = Math.min(1, r + rough * (edge ? 1.5 : 1));
    mt.metalness = me * (1 - rough);
  });
  const spot = tool.userData.notch;
  if (!spot) return;
  let n = tool.userData.notchMesh;
  if (!n && stage >= 2) {
    const [p, r, s] = spot;
    n = tool.userData.notchMesh = mesh(NOTCH_GEO ||= new THREE.BoxGeometry(1, 1, 1), M('#221e1b', { roughness: 1 }), { p, r, s }, tool);
    if (own) own(n);
  }
  if (n) n.visible = stage >= 2;
}
export function toolModel(id) {
  const def = ITEMS[id];
  if (!def || !(def.tool || def.weapon || def.bow || def.gun)) return null;
  if (def.bow) return bowModel();
  if (def.gun) return gunModel(def.gun);
  const tier = def.tier || 4, base = def.weapon ? (def.weapon > 3 ? '#f0c840' : '#c8d0d8') : TIERS[tier]?.head || '#b8c2ce';
  const metal = def.weapon || tier >= 3, flat = !metal;
  const head = mat({ color: base, metalness: metal ? 0.65 : 0, roughness: metal ? 0.32 : 0.85, flatShading: flat, surf: metal ? 'metal' : 'plain' });
  const edge = mat({ color: '#' + new THREE.Color(base).lerp(new THREE.Color('#ffffff'), metal ? 0.45 : 0.25).getHexString(), metalness: metal ? 0.8 : 0, roughness: metal ? 0.2 : 0.7, flatShading: flat });
  if (metal) { reflective(head, 0.5); reflective(edge, 0.6); }   // (what is near, shining in the iron: reflect3d.js)
  const wood = M('#7a4e2c', { surf: 'plain' }), grip = M('#4a2e1c', { surf: 'plain' }), g = new THREE.Group();
  const at = (geo, m, p, r = [0, 0, 0], s = [1, 1, 1]) => mesh(geo, m, { p, r, s }, g);
  // Handle: a little thicker at the bottom, with a wrapped grip and an end cap
  // (tail: how much of it runs on behind the hand that carries it, for the other one to hold: three/toolpose3d.js)
  const haft = (len, r = 0.022, tail = 0) => {
    at(new THREE.CylinderGeometry(r * 0.9, r * 1.1, len + tail, 8), wood, [0, (len - tail) / 2 - 0.1, 0]);
    at(new THREE.CylinderGeometry(r * 1.25, r * 1.25, 0.13, 8), grip, [0, -0.03 - tail, 0]);
    at(G.ball, grip, [0, -0.1 - tail, 0], [0, 0, 0], [r * 1.4, r * 1.1, r * 1.4]);
    return len - 0.1;   // where it ends
  };
  const kind = def.knife ? 'knife' : def.weapon ? 'espada' : def.tool;
  if (kind === 'hacha') {
    const top = haft(0.62, 0.022, 0.13), y = top - 0.07;
    at(profile('axe', AXE, 0.034), head, [0.012, y, 0]);
    at(profile('axeEdge', AXE_EDGE, 0.04, 0.003), edge, [0.012, y, 0]);
  } else if (kind === 'pico') {
    const top = haft(0.62, 0.022, 0.13), y = top - 0.04;
    at(profile('pick', PICK, 0.036), head, [0, y, 0]);
    at(new THREE.CylinderGeometry(0.034, 0.034, 0.09, 8), head, [0, y, 0]);
    for (const sx of [-1, 1]) at(G.cone, edge, [sx * 0.262, y - 0.068, 0], [0, 0, sx * 2.25], [0.018, 0.05, 0.018]);
  } else if (kind === 'hammer') {
    // A carpenter's hammer: the ash handle, swelling at the grip, through the eye of the head; the round face and the claw
    const top = haft(0.4, 0.02), y = top - 0.03;
    at(new THREE.CylinderGeometry(0.0135, 0.018, 0.1, 8), wood, [0, top - 0.08, 0]);
    at(profile('hammerCheek', HAMMER_CHEEK, 0.034), head, [0, y, 0], [0, 0, 0], [1.2, 1.2, 1.1]);
    at(new THREE.CylinderGeometry(0.024, 0.019, 0.032, 14), head, [0.084, y, 0], [0, 0, -Math.PI / 2]);
    at(new THREE.CylinderGeometry(0.0255, 0.025, 0.013, 14), edge, [0.105, y, 0], [0, 0, -Math.PI / 2]);
    for (const sz of [-1, 1]) at(profile('hammerClaw', HAMMER_CLAW, 0.011, 0.003), head, [0, y, sz * 0.0125], [0, sz * -0.07, 0], [1.2, 1.2, 1.1]);
    at(new THREE.BoxGeometry(0.026, 0.012, 0.02), wood, [0, top + 0.004, 0]);   // (the end of the handle, showing through the eye)
  } else if (kind === 'sledgehammer') {
    // A sledgehammer (wreck.js): a long ash handle through a heavy block of iron, its two faces a little chamfered
    const top = haft(0.82, 0.024), y = top - 0.05;
    at(new THREE.BoxGeometry(0.2, 0.085, 0.085), head, [0, y, 0]);
    for (const sx of [-1, 1]) at(new THREE.BoxGeometry(0.014, 0.07, 0.07), edge, [sx * 0.105, y, 0]);
    at(new THREE.BoxGeometry(0.03, 0.012, 0.03), wood, [0, y + 0.048, 0]);   // (the end of the handle, through the eye)
  } else if (kind === 'guadana') {
    const top = haft(1.27, 0.02, 0.3);
    at(new THREE.CylinderGeometry(0.016, 0.016, 0.12, 6), wood, [0, 0.16, 0.06], [Math.PI / 2, 0, 0]);   // handgrip
    at(G.ball, grip, [0, 0.16, 0.125], [0, 0, 0], 0.022);
    at(profile('scythe', SCYTHE, 0.012, 0.003), head, [0, top - 0.02, 0]);
    at(profile('scytheEdge', SCYTHE_EDGE, 0.016, 0.002), edge, [0, top - 0.02, 0]);
    at(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8), head, [0, top - 0.02, 0]);
  } else if (kind === 'azada') {
    // (a field hoe's long haft, as the scythe's: at 0.66 its blade never got down to the ground ahead, plan U review)
    const top = haft(0.9, 0.022, 0.25);
    at(new THREE.CylinderGeometry(0.03, 0.03, 0.07, 8), head, [0, top - 0.02, 0]);
    at(new THREE.CylinderGeometry(0.012, 0.012, 0.09, 6), head, [0, top - 0.01, 0.04], [Math.PI / 2, 0, 0]);
    const plate = at(profile('hoe', HOE, 0.016), head, [0, top - 0.02, 0.09], [Math.PI - 0.35, 0, 0]);
    at(profile('hoeEdge', sh => { sh.moveTo(-0.075, 0); sh.lineTo(0.075, 0); sh.lineTo(0.073, 0.018); sh.lineTo(-0.073, 0.018); sh.lineTo(-0.075, 0); }, 0.022, 0.002), edge, plate.position.toArray(), [Math.PI - 0.35, 0, 0]);
  } else if (kind === 'pala') {
    // A long handle with a T grip, the iron neck and the blade, slightly concave; full, with its heap of earth on it (on the
    // +z face, the one that stays up in the hand: see the turn below)
    const top = haft(0.8, 0.02);
    at(new THREE.CylinderGeometry(0.018, 0.018, 0.13, 8), grip, [0, -0.1, 0], [0, 0, Math.PI / 2]);   // (the grip's crossbar)
    at(new THREE.CylinderGeometry(0.024, 0.03, 0.12, 8), head, [0, top - 0.02, 0]);
    at(profile('spade', SPADE, 0.01, 0.003), head, [0, top + 0.07, 0], [0.12, 0, 0]);
    at(profile('spadeEdge', SPADE_EDGE, 0.014, 0.002), edge, [0, top + 0.07, 0], [0.12, 0, 0]);
    if (def.empty) {
      const soilM = mat({ color: '#5a4532', roughness: 1, flatShading: true }), crumb = mat({ color: '#6e5740', roughness: 1, flatShading: true });
      at(dirtGeo(), soilM, [0, top + 0.2, 0.06], [0.25, 0.4, 0], [0.125, 0.14, 0.1]);
      at(dirtGeo(), soilM, [0.02, top + 0.27, 0.1], [1.1, 0.3, 0.5], [0.07, 0.065, 0.06]);
      for (const [x, y, s] of [[0.08, 0.12, 0.032], [-0.085, 0.16, 0.028], [0.035, 0.31, 0.024], [-0.04, 0.09, 0.022]]) at(dirtGeo(), crumb, [x, top + y, (y - 0.07) * 0.12 + 0.012 + s * 0.4], [x * 9, y * 7, 0], s);
    }
  } else if (kind === 'espada') {
    const gold = def.weapon > 3, brass = M(gold ? '#c8962a' : '#8a6a3a', { metalness: 0.6, roughness: 0.35 });
    at(new THREE.CylinderGeometry(0.02, 0.022, 0.13, 8), grip, [0, 0.0, 0]);
    at(G.ball, brass, [0, -0.08, 0], [0, 0, 0], 0.03);
    at(G.cyl, brass, [0, 0.075, 0], [0, 0, 0], [0.1, 0.022, 0.028]);
    for (const sx of [-1, 1]) at(G.ball, brass, [sx * 0.1, 0.075, 0], [0, 0, 0], 0.02);
    at(profile('blade', BLADE, 0.008, 0.006), head, [0, 0.085, 0]);
  } else if (kind === 'knife') {
    // A knife (knives.js): the hand on its handle, the blade drawn from a guard (the hunting knife's, of brass, on a handle of
    // stained wood) or a steel bolster (the kitchen knife's, a flat black handle with two rivets). userData.blade: where the
    // blade is, for its sheath at the hip (kit3d.js bakeStowed)
    const chef = id === 'kitchen_knife', [x0, x1, len] = KNIFE_BLADE[chef ? 'kitchen_knife' : 'hunting_knife'], y0 = 0.064;
    if (chef) {
      const black = M('#241a14'), steel = M('#c8ccd2', { metalness: 0.7, roughness: 0.3 });
      at(new THREE.BoxGeometry(0.026, 0.115, 0.016), black, [0.009, -0.002, 0]);
      at(new THREE.BoxGeometry(0.036, 0.012, 0.014), steel, [0.011, 0.058, 0]);
      for (const y of [-0.03, 0.025]) at(new THREE.CylinderGeometry(0.0035, 0.0035, 0.018, 6), steel, [0.009, y, 0], [Math.PI / 2, 0, 0]);
      at(profile('chefBlade', CHEF_BLADE, 0.002, 0.001), head, [0, y0, 0]);
    } else {
      const brass = M('#8a6a3a', { metalness: 0.6, roughness: 0.35 });
      at(new THREE.CylinderGeometry(0.0125, 0.0145, 0.11, 8), M('#5a3a22'), [0, 0, 0]);
      at(G.ball, brass, [0, -0.06, 0], [0, 0, 0], 0.016);
      at(new THREE.BoxGeometry(0.05, 0.01, 0.018), brass, [0.002, 0.059, 0]);
      at(profile('huntBlade', HUNT_BLADE, 0.003, 0.0015), head, [0, y0, 0]);
    }
    g.userData.blade = [x0 - 0.006, x1 + 0.006, y0 - 0.004, y0 + len + 0.01];
  } else if (kind === 'regadera') {
    // Carried hanging from the handle: the body, the spout with its rose, and the handle
    const tin = M('#7a9ab0', { metalness: 0.55, roughness: 0.35 }), dark = M('#5a7a8e', { metalness: 0.5, roughness: 0.4 });
    at(new THREE.CylinderGeometry(0.085, 0.095, 0.17, 14), tin, [0, -0.17, 0.02]);
    at(new THREE.TorusGeometry(0.085, 0.008, 4, 16), dark, [0, -0.085, 0.02], [Math.PI / 2, 0, 0]);
    at(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, -0.21, 0.1), new THREE.Vector3(0, -0.16, 0.22), new THREE.Vector3(0, -0.07, 0.29)), 8, 0.012, 6), tin, [0, 0, 0]);
    at(new THREE.CylinderGeometry(0.03, 0.012, 0.04, 10), dark, [0, -0.06, 0.305], [0.7, 0, 0]);
    at(new THREE.TorusGeometry(0.07, 0.01, 4, 12, Math.PI), dark, [0, -0.085, 0.02], [0, Math.PI / 2, 0]);
    g.rotation.x = -0.15;
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  } else if (kind === 'cana') {
    // Rod: a cork grip, a reel and a rod that tapers to the tip (the line comes out of there)
    at(new THREE.CylinderGeometry(0.02, 0.022, 0.16, 8), M('#c8a070'), [0, 0, 0]);
    at(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12), M('#3a3a40', { metalness: 0.5, roughness: 0.4 }), [0.035, 0.1, 0], [0, 0, Math.PI / 2]);
    const fiber = (def.tier || 1) > 1;   // the fibre one: a dark blue rod with golden rings
    // (the shaft in ten rings of its own, so that it bends: fishing3d.js moves them, the guides and the tip)
    const shaft = at(new THREE.CylinderGeometry(0.004, 0.014, 1.3, 6, 10), M(fiber ? '#22344e' : '#5a3a24', fiber ? { roughness: 0.35 } : undefined), [0, 0.73, 0]), tip = new THREE.Object3D();
    const guides = [0.4, 0.75, 1.1].map(y => at(new THREE.TorusGeometry(0.012, 0.003, 4, 8), M(fiber ? '#e8c050' : '#d8d8d8', { metalness: 0.6 }), [0, y, 0.012], [0, Math.PI / 2, 0]));
    shaft.name = 'rodShaft'; tip.name = 'tip'; tip.position.set(0, 1.38, 0); g.add(tip);
    guides.forEach((o, i) => { o.name = 'guide' + i; });
    g.rotation.x = 0.5;
    g.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return g;
  } else if (kind === 'red') {
    const top = haft(0.72, 0.018), ring = M('#b8a888', { metalness: 0.3 });
    at(new THREE.TorusGeometry(0.13, 0.009, 4, 18), ring, [0, top + 0.13, 0]);
    const net = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 14, 1, true), mat({ color: '#f4f0e4', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }));
    net.position.set(0, top + 0.13, -0.12); net.rotation.x = -Math.PI / 2; g.add(net);
  } else haft(0.5);
  // (what wears, for wearLook: the iron and its edge, and where a chip would come out of the edge, if it has one)
  g.traverse(o => { if (o.isMesh && (o.material === head || o.material === edge)) o.userData.wearPart = o.material === edge ? 'edge' : 'head'; });
  if (NOTCH[kind]) g.userData.notch = NOTCH[kind](kind === 'hacha' ? 0.45 : kind === 'pico' ? 0.48 : kind === 'pala' ? 0.7 : kind === 'guadana' ? 1.17 : 0.8);
  g.rotation.x = Math.PI / 2 - 0.3;   // in the hand, forward
  if (kind === 'pala') g.rotation.y = Math.PI;   // (the shovel, with the earth face up)
  g.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
