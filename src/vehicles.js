// Motor vehicles in the world (ROADMAP Phase 1): the 4x4 (kind 'offroad') and the supermini (kind 'hatch'; their names in
// brands.js, their numbers in drive.js SPEC; a record of a kind this game does not know is driven as a 4x4 but drawn as
// nothing (vehicle3d.js has no file for it), and one without a kind is no vehicle at all: world/vehiclerec.js cleanVehicle drops it; every record ever made has one).
//   - Each vehicle is a record of the world in the chunk where it was parked (world/vehiclerec.js: d.vehicles[id] = { k, x, y,
//     a, f, dm, o, by }), saved with the world and sent to everybody as any change of a chunk. It is never part of a player's
//     save. Two stand parked in the village from day one for everybody (VILLAGE_FLEET: the 4x4, id 'village', and the
//     supermini, id 'village_hatch', by the roads round the plaza: seed), and an op can make more (/summon offroad, /summon hatch).
//   - Who drives it is the record's by. As the wheelbarrow and the cart (barrow.js arbitrate), whoever runs the world decides
//     (decides(): alone, your game; together, the host's or the world server's): a guest writes by = itself and waits for the
//     word (its own change coming back, onHostOps); the host takes it only if nobody drives it, the guest is near it and it
//     is theirs to drive (o: nobody's, or the guest's or their couple's). Only whoever decides makes or takes away records,
//     and moves them from chunk to chunk: while driven, the record stays in its chunk with where it is written every few
//     seconds (x, y, a, fuel, damage); once parked again, whoever decides puts it in the chunk it stands in (sweep). A driver
//     gone (quit, cut off, out to the menu) leaves it parked where it was last seen.
//   - Driving: only the driver's game simulates it (drive.js, Rapier, loaded then); it sends where it is ('vh': position,
//     heading, pitch and roll, speed, steering, its lamps l) 20 times a second while it moves (and at once when l changes),
//     and the others draw it from a timed buffer (interp.js), never running the physics for it. The passengers (seat 1 beside, 2-4 behind: drive.js SPEC.seats) only
//     sit: their st says which seat (vs).
//   - Getting in and out: E (the use key) at a door: the driver's (front left, model +x), the passenger's, or a rear one, each
//     to its seat (drive.js SPEC.doorOf; a rear door to the middle seat when its own is taken); out on that side if there is
//     room, else the other, else behind or in front. The tailgate is a door too (doors), with no seat behind it. The way in and
//     out through the door (walking to its handle, pulling it, ducking in, the slam), the doors from outside and the lock are
//     cardoors.js's (this.carDoors); getIn and getOut(forced) still sit and stand at once. Seated, the
//     person is drawn sitting in the seat (the chair pose, p.pose with min: Infinity so walking keys never stand them up) and
//     nobody walks. (A game from before T1 knows only seats 0 and 1: it draws someone behind as merely sitting where their st
//     puts them.)
//   - Walkers collide with it (a turned box, scenes.js collidersNear: vehicleColliders), and it is aimed at by its doors.
//   - Fuel and damage live in the record (f, dm, dn: world/vehiclerec.js), written by whoever drives it (drive.js burns the fuel
//     and dents it). From outside, with nobody at the wheel: a can of diesel in hand and E at the filler cap (behind the
//     passenger's door) pours it in; the hammer in hand and E at the bonnet repairs a quarter of the damage and its worst dent
//     for an iron ingot, as new only with an anvil or a workbench near (else patched up to FIELD_FIX). Whoever decides does it
//     (alone, the host, the world server); a guest asks with a claim (claims.js: vehicle_fuel, vehicle_fix) and is paid back if
//     it is refused.
//   - Its parts and switches (doors open, windows, lock, lamps left on, engine, radio: world/vehiclerec.js CTL) are fields of the
//     record with their final values. The driver writes them with the record (arbitrateVehicles' whitelist); anybody else, and
//     the driver too, with ctl(id, field, v): whoever decides checks (ctlAllowed: seated in it or near, its owner for the lock)
//     and writes it, a guest asks with a claim (vehicle_ctl) and sees its change meanwhile (ctlOf).
//   - The engine is heard (enginesound.js): the driver's own voice follows the physics' revs; the others' are made from the revs
//     and throttle of their 'vh' (e, th), where they are drawn, out of earshot past HEAR.far. The dashboard (ui/dashboard.js)
//     shows the speed, the gear, the fuel and the condition to whoever sits in one. It is started and stopped at will (the
//     first W or K, carengine.js; the record's en) and may be left running parked; the radio is carradio.js (the record's rd).
//   - Refuelling pours the can for POUR s (the watering can's gesture) and leaves it empty (fuel_can_empty).
// ?vehiculos=0 (opciones.js): this game draws, seeds and drives none (whoever runs the world still keeps the records right).
// ?vehicles=0 also: no model is loaded (three/vehicle3d.js), so none is driven either.
import { keys } from './input.js';
import { forgetCarKeys } from './carkeys.js';
import { CarLights, LEFT_ON, LEFT_RUNNING } from './carlights.js';
import { Profile } from './accounts.js';
import { t } from './i18n.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { apagada } from './opciones.js';
import { reportFault } from './faults.js';
import { Track } from './interp.js';
import { Physics3D } from './physics3d.js';
import { Drive, specOf, KNOCK_V } from './drive.js';
import { VEHICLES, VEHICLE_BOX, vehicleChunk, cleanVehicle, validVehicleId, putVehicle, findVehicle, CTL_FIELDS, ctlValue, WINDOW_OF_SEAT, LAMP_MOST, lampsNow } from './world/vehiclerec.js';
import { wrapX, dxOf, nearX, inPlanet, HALF } from './world/planet.js';
import { obb, bounds } from './world/fit.js';
import { CHUNK } from './world/gen.js';
import { collide } from './physics.js';
import { townDigWhy, villagePaths, PLAZA, pumpBay } from './world/village.js';
import { areCouple } from './social.js';
import { brandName } from './brands.js';
import { create as engineVoice, listen as engineEar, Gearbox, HEAR } from './enginesound.js';
import { Dashboard } from './ui/dashboard.js';
import { ITEMS, FUEL_CAN_CL } from './items.js';
import { CLAIMS } from './claims.js';
import { BUILD_STATION_REACH, matText } from './build.js';
import { CAM } from './camera.js';
import { Settings } from './settings.js';
import { CarRadio } from './carradio.js';
import { CarBox } from './carbox.js';
import { CarCabin } from './carcabin.js';
import { Ignition, engineKeys, startTries, crankFor, idleBurn, idleVoices } from './carengine.js';
import { GESTURE_DUR } from './gestures.js';
import { CAN_MAX } from './farm.js';
import { wetMinute, minuteMs } from './mud.js';
import { KID_REF } from './posemotion.js';
import { CarDoors, REACH as DOOR_REACH, TAIL, BONNET } from './cardoors.js';
import { PARTS_ON, ITEM_PART, flatAt, seized } from './carparts.js';

export const VILLAGE_ID = 'village';
// The village's vehicles, made once per world each (seed): its id and kind, the first one's spot nearest the plaza and each
// next one's at least FLEET_GAP m from those before it and from every other vehicle there is
export const VILLAGE_FLEET = [{ id: VILLAGE_ID, k: 'offroad' }, { id: 'village_hatch', k: 'hatch' }];
const FLEET_GAP = 9;
const OFF = apagada('vehiculos') || apagada('vehicles');
const me = () => Profile.id || 'me';
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const LIST_EVERY = 2;            // s between two looks at every chunk's vehicles (and at once when one changes)
const SWEEP_EVERY = 1;           // s (whoever decides): drivers gone, records to their chunk
const GRACE = 6;                 // s a record whose driver is not driving it any more waits before it is parked
const CONFIRM_WAIT = 8;          // s (a guest) to wait for the word on taking the wheel
const REC_EVERY = 3, REC_MOVED = 2;   // the record of the one driven: every 3 s at most, if it moved 2 m (or its fuel or damage changed)
const SEND_EVERY = 0.05, SEND_STILL = 0.5;   // 'vh': 20 Hz moving, 2 Hz still
const LIVE_FOR = 2.5;            // s a remote driver's last 'vh' is drawn after it stopped coming (then the record)
const PEER_NEAR = 14;            // (the host) m between a guest and the vehicle it takes or moves
const OUT_V = 3;                 // m/s: faster than this, getting out waits
const DRAW_NEAR = 170;           // m: vehicles farther are not drawn nor looked at each frame
const COLLIDE_NEAR = 40;         // m: those this near are walls for whoever walks
const SEAT_HIP = 0.36;           // m: the seat's mark is the hips; the chair pose puts them SEAT_HIP over its h (three/actors.js)
const PRELOAD_NEAR = 4;          // m from its middle (at a door): the physics engine is loaded ahead. Never farther: the village's
                                 // one stands ~25 m from where a new game starts, and Rapier must not load before someone drives
const HIT_EVERY = 1.5;           // s between two knocks of the same player
// m/s: the most another's 'vh' is believed to go (above every SPEC vmax, the supercar's 74, with room for a slope down; its
// track's teleport speed too): the passenger's dashboard, the wheels' spin, the guessed revs and the 'vhit' check read it
const REMOTE_VMAX = 90;
const HIT_FRESH = 1, HIT_NEAR = 7, HIT_SLACK = 3;   // a 'vhit' counts from a driver heard within 1 s, 7 m away, going that fast (± 3 m/s)
const DASH_OFF = apagada('dashboard');
// Repairs: a quarter of the damage (and the worst dent) a stroke of the hammer, for FIX_COST; without an anvil or a workbench
// within BUILD_STATION_REACH, never better than FIELD_FIX of damage (60 %: a patch-up on the road)
const FIX_DM = 250, FIELD_FIX = 400, FIX_COST = [['lingote_hierro', 1]], FIX_AT = new Set(['yunque', 'banco']);
const FIX_SLACK = 5;   // tiles: whoever decides looks for the station round the vehicle, the player being at its bonnet
const FULL_SLACK = 100;          // cl: a tank this near full takes no can
const RACE_EVERY = 0.5;          // s between two looks for another player in this player's seat (not the driver's: by decides it)
export const CHASE_ZOOMS = 3;    // the chase camera's distances: near, mid, far (Settings.v.carZoom; three/vehicles3d.js)
const CTL_NEAR = 6;              // m from it: a player not seated in it may change its parts and switches (vehicle_ctl)
const CTL_FRESH = 2;             // s (whoever decides): a field a claim changed is not undone by the driver's older copy
const POUR = [2, 4];             // s pouring a can: a few litres, the shortest; a whole can, the longest
const POUR_MOVE = 0.35;          // m: moving farther from where the pouring began stops it (nothing poured, the can kept)
const WASH_CAN = 4, WASH_MU = 40;  // the watering can's water a wash takes (farm.js CAN_MAX: 20), and the mud (of 100) it takes off
// Seats (PLAN-coche-interior T2): changing seat only slower than SWITCH_V m/s, taking the wheel slower than WHEEL_V; a vehicle let
// go of rolls on with its brake at LOOSE_BRAKE (drive.js auto) and is parked once slower than LOOSE_V. A seat given by the
// vehicle_seat claim stays held for SEAT_HOLD s (whoever decides, in memory), the time the player's st takes to say it
const SWITCH_V = 2, WHEEL_V = 1, LOOSE_V = 0.3, LOOSE_BRAKE = 0.15, SEAT_HOLD = 4;
// The seats a door gets in to, nearest first, on its side (0 front left, 1 front right, 2 rear left, 3 rear right; drive.js
// SPEC.doorOf): the driver's door with a driver in, the one behind; the passenger's taken, the rear one of that side
const SIDE_SEATS = [[0, 2, 4], [1, 3, 4], [2, 4, 0], [3, 4, 1]];
// Shift's tap, seated: the seats next to this one (over the console in front, along the bench behind: 2 ↔ 4 ↔ 3 with a middle
// seat, n its seats), the first free one
const nextSeats = (s, n) => (s === 0 ? [1] : s === 1 ? [0] : s === 4 ? [2, 3] : n > 4 ? [4] : [s === 2 ? 3 : 2]).filter(x => x < n);

// A seat in one (PLAN-coche-interior T2), asked by a guest getting in or moving over: whoever decides gives it if nobody else is
// there (Vehicles.seatGrant). sv: the answer of a game that knows this claim (an older host refuses any it does not know: no sv)
CLAIMS.vehicle_seat = (g, c, d, k, extra) => {
  extra.sv = 1;
  const r = recIn(d, c.id), V = g.vehicles;
  if (!r || !V || !Number.isInteger(c.seat)) return false;
  const who = V.seatGrant(c.id, c.seat, c.by);
  if (who) { if (who !== '-') extra.who = who; return false; }
  extra.seat = c.seat;
  return true;
};
// The record's fuel and repairs (the world's object, changed in place; pure, for whoever decides and the claims). false: nothing
// to do, or somebody drives it. most: the most cl at once (a can's; a pump's, fuelpump.js: the tank)
export function fuelUp(r, cl, most = FUEL_CAN_CL) {
  if (!isMap(r) || r.by) return false;
  const tank = specOf(r.k).tank, f = Number.isFinite(r.f) ? r.f : tank, add = Math.max(0, Math.min(most, Math.round(+cl || 0)));
  if (!add || f >= tank - FULL_SLACK) return false;
  r.f = Math.min(tank, f + add);
  return true;
}
export function fixUp(r, floor = 0) {
  if (!isMap(r) || r.by) return false;
  const dm = Number.isFinite(r.dm) ? r.dm : 0, lo = Math.max(0, Math.min(1000, Math.round(+floor || 0)));
  if (dm <= lo) return false;
  r.dm = Math.max(lo, dm - FIX_DM);
  const dn = Array.isArray(r.dn) ? r.dn.filter(Array.isArray) : [];
  if (!r.dm || !dn.length) delete r.dn;
  else { let hi = 0; dn.forEach((q, i) => { if (q[3] > dn[hi][3]) hi = i; }); dn.splice(hi, 1); if (dn.length) r.dn = dn; else delete r.dn; }
  return true;
}
// A guest's claims (barrow.js resolve, in whoever decides): the record in the chunk the claim is about
const recIn = (d, id) => (validVehicleId(id) && isMap(d?.[VEHICLES]) && Object.prototype.hasOwnProperty.call(d[VEHICLES], id) ? d[VEHICLES][id] : null);
CLAIMS.vehicle_fuel = (g, c, d, k, extra) => { const r = recIn(d, c.id), ok = fuelUp(r, c.cl); if (ok) { extra.f = r.f; g.vehicles?.touched(); } return ok; };
// (the repair's floor checked here, from the vehicle's place, not taken from the guest's word: never lower than it asked)
CLAIMS.vehicle_fix = (g, c, d, k, extra) => { const r = recIn(d, c.id), ok = !!r && fixUp(r, Math.max(+c.floor || 0, stationAt(g.world, r.x, r.y, BUILD_STATION_REACH + FIX_SLACK) ? 0 : FIELD_FIX)); if (ok) { extra.dm = r.dm; g.vehicles?.touched(); } return ok; };
// An anvil or a workbench within reach of a point. placedNear looks only at the 3×3 chunks round its point (16 m sure, CHUNK);
// past that reach it is asked from four points half a chunk off, whose 3×3 together cover 1.5 chunks every way, and what it
// finds is measured again from the point itself
function stationAt(w, x, y, reach) {
  if (!Number.isFinite(x) || !Number.isFinite(y) || !w?.placedNear) return false;
  const H = CHUNK / 2, from = reach <= CHUNK ? [[0, 0]] : [[-H, -H], [H, -H], [-H, H], [H, H]];
  for (const [ox, oy] of from) for (const o of w.placedNear(wrapX(x + ox), y + oy, reach + Math.SQRT2 * H)) if (FIX_AT.has(o.placed) && w.placedDist(o, x, y) < reach) return true;
  return false;
}
// Whether a player (by, seated in it at seat, or -1; near: standing within CTL_NEAR) may set a part or switch of a record r (f
// one of CTL's but ab, which only its driver writes) to v. ours(owner, by) as Vehicles.ours. Pure: whoever decides asks it
// for a claim, and the player asking before sending it. Locked, only its owners change anything from outside; who sits
// inside still may. Windows: each seat its own, the driver all. Lamps left on (lt): only with nobody at the wheel, or its
// driver. The engine: its driver; with nobody at the wheel, whoever may drive it. The radio: anybody inside
export function ctlAllowed(r, f, v, { by, seat = -1, near = false, ours = () => true } = {}) {
  if (!isMap(r) || !by || !CTL_FIELDS.includes(f) || f === 'ab' || !(seat >= 0 || near)) return false;
  const mine = !!r.o && ours(r.o, by), cur = r[f] || 0;
  if (r.lk && !mine && seat < 0) return false;
  switch (f) {
    case 'lk': return mine || (!r.o && !v);
    case 'dr': return true;
    case 'wn': return seat >= 0 && (seat === 0 || !((v ^ cur) & ~(WINDOW_OF_SEAT[seat] || 0)));
    case 'lt': return !r.by || r.by === by;
    case 'en': return r.by ? r.by === by : ours(r.o, by);
    case 'rd': return seat >= 0;
    case 'mu': return v < cur;   // (washed: only less; the driver's mud comes with the record)
    case 'mw': return true;
  }
  return false;
}
// A passenger's windows (seat > 0) sent as the whole wn from their own copy: only their own window's bit taken, the others'
// as the record has them now (two passengers winding at once both get theirs). Anything else as it came
export function ctlMerge(r, f, v, seat) { const mine = f === 'wn' && seat > 0 ? WINDOW_OF_SEAT[seat] || 0 : -1; return mine < 0 ? v : ((r?.wn || 0) & ~mine) | (v & mine); }
// (a guest's claim, in whoever decides: the rules above, with where the guest is here; the final value written)
CLAIMS.vehicle_ctl = (g, c, d, k, extra) => {
  const r = recIn(d, c.id), V = g.vehicles, f = String(c.what), v0 = ctlValue(f, c.v);
  if (!r || !V || (c.v && !v0)) return false;
  const v = ctlMerge(r, f, v0, V.seatOf(c.id, c.by));
  if (!V.ctlMay(c.id, r, f, v, c.by)) return false;
  if (v) r[f] = v; else delete r[f];
  V.ctlAt.set(c.id + '|' + f, g.time); V.touched();
  extra.what = f; extra.v = v;
  return true;
};
// The record as the one driven here is now (where, its fuel, damage and dents, its engine running), on top of r
function stamp(r, D, more = {}) {
  const o = { ...r, x: r2(D.x), y: r2(D.y), a: r2(wrapA(D.a)), f: Math.round(D.fuel), dm: D.dm, ...more };
  if (D.dents.length) o.dn = D.dents.map(q => q.slice()); else delete o.dn;
  if (D.running !== false && D.fuel > 0) o.en = 1; else delete o.en;
  if (PARTS_ON) for (const f of ['pe', 'ty', 'lb']) if (D[f]) o[f] = D[f]; else delete o[f];   // (its parts' faults: carparts.js)
  const mu = Math.round(D.mud * 100);   // (its mud: drive.js mudStep)
  if (mu > 0) { o.mu = mu; if (D.mudAt > 0) o.mw = wetMinute(D.mudAt); else delete o.mw; } else { delete o.mu; delete o.mw; }
  return o;
}

// The host, with the changes of a guest's chunk (k), before applying them (live.js 'w'): only the field 'vehicles'. Pure.
// op: the guest is an op (anything goes: /summon); ours(owner, by): may by drive a vehicle of owner's; kept(id, f): a field
// another just changed by a claim (vehicle_ctl), which the driver's copy, written before it knew, does not undo; engine: the
// guest's game writes the record's en (live.js hello ve): an older one's copy keeps whatever en it found, so its letting go
// puts the engine out (or a car it drove and parked would idle on)
// → { ok: ops to apply, rest: the other fields' ops, back: ops to send back to the guest (as it is here) }
export function arbitrateVehicles(world, peer, k, ops, { op = false, ours = () => true, near = PEER_NEAR, kept = () => false, engine = true } = {}) {
  const out = { ok: [], rest: [], back: [] }, d = world.deltas.get(k) || {}, by = peer?.id, at = Array.isArray(peer?.at) ? peer.at : null;
  const far = (x, y) => !!at && !(Math.hypot(dxOf(x, at[0]), y - at[1]) <= near);
  for (const o of ops) {
    const [f, c, v] = o;
    if (f !== VEHICLES) { out.rest.push(o); continue; }
    if (op && (c === null || c === undefined || validVehicleId(c))) { out.ok.push(o); continue; }
    if (typeof c !== 'string' || !validVehicleId(c)) { out.back.push(isMap(d[VEHICLES]) ? [VEHICLES, null, copy(d[VEHICLES])] : [VEHICLES, null, {}]); continue; }
    const cur = isMap(d[VEHICLES]) ? d[VEHICLES][c] : undefined, back = () => out.back.push(cur === undefined ? [VEHICLES, c] : [VEHICLES, c, copy(cur)]);
    const nv = v === undefined ? null : cleanVehicle(v);
    // (only whoever decides makes records, takes them away and moves them between chunks)
    if (!cur || !nv || !by) { back(); continue; }
    if (cur.by && cur.by !== by) { back(); continue; }   // (somebody else drives it)
    if (!cur.by) {
      // Taking the wheel: by is the guest, near it, and it is theirs to drive. Nothing else of the record changes
      if (nv.by !== by || !ours(cur.o, by) || far(cur.x, cur.y)) { back(); continue; }
      out.ok.push([VEHICLES, c, { ...copy(cur), by }]);
      continue;
    }
    // Their own: where it is (near them), its fuel (only less) and its damage (only more), and letting go of the wheel
    const next = { ...copy(cur), x: nv.x, y: nv.y, a: nv.a };
    if (far(next.x, next.y)) { next.x = r2(at[0]); next.y = r2(at[1]); }
    if (Number.isFinite(nv.f)) next.f = Number.isFinite(cur.f) ? Math.min(cur.f, nv.f) : nv.f;
    if (Number.isFinite(nv.dm)) next.dm = Math.max(cur.dm || 0, nv.dm);
    if (nv.dn && Number.isFinite(nv.dm) && nv.dm >= (cur.dm || 0)) next.dn = nv.dn;   // (its dents, made with its damage)
    // (its parts' faults, carparts.js: only more of them)
    if (nv.pe > (cur.pe || 0)) next.pe = nv.pe;
    if (nv.ty) next.ty = (cur.ty || 0) | nv.ty;
    if (nv.lb) next.lb = (cur.lb || 0) | nv.lb;
    if (nv.by === by) next.by = by; else delete next.by;
    // (its parts and switches, the driver's final values (absent: 0); the lock only if it is theirs and somebody's)
    for (const f of CTL_FIELDS) {
      if (kept(c, f) || (f === 'lk' && !(cur.o && ours(cur.o, by)))) continue;
      if (nv[f]) next[f] = nv[f]; else delete next[f];
    }
    if (!next.by) { delete next.ab; if (!engine) delete next.en; }
    out.ok.push([VEHICLES, c, next]);
  }
  return out;
}

// A point of a vehicle (lx left, ly up, lz forwards: the model's frame) in the world, for a pose { x, y, h, yaw, pitch, roll }
// → [x, y, h]
export function pointOf(P, lx, ly, lz) {
  const q = P.q || quatOf(P.yaw, P.pitch || 0, P.roll || 0);
  // (v' = q v q*)
  const ix = q.w * lx + q.y * lz - q.z * ly, iy = q.w * ly + q.z * lx - q.x * lz, iz = q.w * lz + q.x * ly - q.y * lx, iw = -q.x * lx - q.y * ly - q.z * lz;
  const x = ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y, y = iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z, z = iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x;
  return [P.x + x, P.y + z, P.h + y];
}
// (the quaternion of Euler angles in the order YXZ, as three.js)
export function quatOf(yaw, pitch, roll) {
  const c1 = Math.cos(pitch / 2), c2 = Math.cos(yaw / 2), c3 = Math.cos(roll / 2), s1 = Math.sin(pitch / 2), s2 = Math.sin(yaw / 2), s3 = Math.sin(roll / 2);
  return { x: s1 * c2 * c3 + c1 * s2 * s3, y: c1 * s2 * c3 - s1 * c2 * s3, z: c1 * c2 * s3 - s1 * s2 * c3, w: c1 * c2 * c3 + s1 * s2 * s3 };
}

export class Vehicles {
  constructor(game) {
    this.game = game;
    this.off = OFF;
    this.list = [];            // [{ id, key, rec }]: every vehicle of the world (looked at every LIST_EVERY s, or at once when dirty)
    this.listT = Infinity; this.dirty = true;
    this.seat = null;          // this player in one: { id, seat (0 driver, 1 beside, 2-4 behind), pose, since, confirmed }
    this.drive = null;         // driving it: the physics (drive.js)
    this.remote = new Map();   // id → what another's game says of the one it drives ('vh'): { by, conn, track, rot, v, s, at, yawU }
    this.lastLive = new Map(); // (whoever decides) id → the last place a guest drove it: { x, y, a, by, at }
    this.shown = new Map();    // id → where it is drawn this frame: { k, x, y, h, yaw, pitch, roll, v, steer, wl, roll0 }
    this.parked = new Map();   // id → a parked one's pose on its ground (its heights looked up once): { sig, h, pitch, roll }
    this.idle = new Map();     // (whoever decides) record id → when it was first seen with a driver who does not drive it
    this.hitAt = new Map();    // player id → when it was last knocked by this game's vehicle
    this.sweepT = 0; this.sendT = 0; this.sentStill = 0; this.started = false; this.seeded = false; this.rec = null; this.saidAt = -1e9;
    this.colliders = [];
    this.eng = null;           // this player's engine voice, driving (enginesound.js)
    this.stations = { t: -1e9, x: NaN, y: NaN, near: false };
    this.waits = null;         // (a guest) the vehicle a fuel or repair claim of this player's is out for
    this.lookingBack = false;  // C held, seated: the camera looks back (input.js seatedKey, three/vehicles3d.js)
    this.footView = null;      // the view on foot when this player got in ({ first, look }): back to it on getting out
    this.carFirst = null;      // the view last used in a vehicle (chase or cabin): the next getting in starts with it
    this.raceT = 0;
    this.ctlWait = new Map();  // (a guest) 'id|field' → a change of a part or switch asked for (vehicle_ctl): { v, n, at }, shown meanwhile
    this.ctlAt = new Map();    // (whoever decides) 'id|field' → when a claim (or this game) last changed it (arbitrateVehicles kept)
    this.lamps = 0; this.sentL = 0;   // (driving) its lamps, indicators and horn now (LAMP's bits), and the ones last sent in 'vh'
    this.lights = new CarLights(this);   // (their keys, what the driving lights by itself, the horn, the warning lamps: carlights.js)
    this.ign = new Ignition();  // (driving) its starter (carengine.js)
    this.idleEng = new Map();  // id → the voice of one idling with nobody at the wheel (carengine.js idleVoices; sound hands a driver's over)
    this.idleAt = new Map();   // (whoever decides) id → when one idling parked last had its fuel written (carengine.js idleBurn)
    this.anyIdle = false;      // (scan) one of the world's is idling with nobody at the wheel
    this.pour = null;          // a can being poured into one: { id, add, until, x, y, gest }
    this.radio = new CarRadio(this);
    this.box = new CarBox(this);   // (the glovebox, the boot and the big things in its bay: carbox.js)
    this.cabin = new CarCabin(this);   // (the windows, wipers, heater, sleeping, the cabin's shelter and sound, jumping out: carcabin.js)
    engineKeys(this);
    this.driveId = null;       // the vehicle this game simulates (drive): the one at whose wheel this player sits, or one let go of rolling on
    this.keepEngine = false;   // (one let go of) its engine left running once it stops (r.en)
    this.seatHeld = new Map(); // (whoever decides) vehicle id → [seat] → { by, at }: the seats given by vehicle_seat, held SEAT_HOLD s
    this.carDoors = new CarDoors(this);   // (the way in and out through the door, the doors from outside, the lock: cardoors.js)
  }
  // Is this player at the wheel of the one this game simulates (else it rolls on let go of, or there is none)
  atWheel() { const S = this.seat; return !!S && S.seat === 0 && !!this.drive && S.id === this.driveId; }
  ownDrive(id) { return this.drive && this.driveId === id ? this.drive : null; }
  decides() { const L = this.game.live; return !L?.joined || L.role === 'host'; }
  guest() { const L = this.game.live; return !!L?.joined && L.role === 'guest'; }
  say(text, warn = true) { const g = this.game; if (g.time - this.saidAt < 0.6) return; this.saidAt = g.time; hud.toast(text, warn ? 'warn' : undefined); if (warn) Audio.error(); }
  ours(owner, pid = me()) { return !owner || owner === pid || areCouple(this.game.family?.v || {}, owner, pid); }
  name(k) { return brandName(k) || t('vehicle.generic'); }
  reset() {
    if (this.drive) { try { this.drive.stop(); } catch (e) { console.warn(e); } }
    this.eng?.stop({ now: true }); this.eng = null;
    for (const R of this.remote.values()) R.eng?.stop({ now: true });
    this.lights.reset();
    Dashboard.hide();
    if (this.seat) this.footBack();
    this.drive = null; this.driveId = null; this.keepEngine = false; this.seat = null; this.seatHeld.clear(); this.seatArb = false; this.rec = null; this.started = false; this.seeded = false; this.waits = null; this.lamps = this.sentL = 0; this.pour = null; this.ign.stop();
    for (const v of this.idleEng.values()) v.stop({ now: true });
    this.idleEng.clear(); this.idleAt.clear(); this.radio.reset(); this.box.reset(); this.cabin.reset();
    this.list = []; this.dirty = true; this.listT = Infinity; this.carDoors.reset();
    this.remote.clear(); this.lastLive.clear(); this.shown.clear(); this.parked.clear(); this.idle.clear(); this.hitAt.clear(); this.ctlWait.clear(); this.ctlAt.clear();
    if (this.game.world) this.game.world.vehicleColliders = [];
  }
  touched() { this.dirty = true; }

  // ---------- the records ----------
  // Every vehicle of the world: [{ id, key, rec }] (caves have none)
  scan() {
    const w = this.game.world, out = [];
    if (w) for (const [key, d] of w.deltas) {
      const V = d?.[VEHICLES];
      if (!isMap(V) || key.startsWith('u:')) continue;
      for (const [id, r] of Object.entries(V)) { const rec = validVehicleId(id) && cleanVehicle(r); if (rec) out.push({ id, key, rec }); }
    }
    this.list = out; this.listT = 0; this.dirty = false; this.anyIdle = out.some(v => v.rec.en && !v.rec.by);
    return out;
  }
  find(id) { if (this.dirty) this.scan(); return this.list.find(v => v.id === id) || null; }
  // The live record of one (the world's object: written in place, then world.note)
  raw(id) { const e = this.find(id); return e ? this.game.world.deltas.get(e.key)?.[VEHICLES]?.[id] || null : null; }
  write(id, rec) { const e = this.find(id), w = this.game.world; if (!e) return; const d = w.deltas.get(e.key); if (!isMap(d?.[VEHICLES])) return; d[VEHICLES][id] = rec; e.rec = cleanVehicle(rec) || e.rec; const [cx, cy] = e.key.split(',').map(Number); w.note(cx, cy); }
  // (whoever decides) A new one: where it stands, facing a; its fuel full
  spawn(kind, x, y, a = 0, id = null) {
    const g = this.game, w = g.world, S = specOf(kind);
    id ||= 'v' + Math.random().toString(36).slice(2, 10);
    const key = putVehicle(w, id, { k: kind, x: wrapX(x), y, a: r2(wrapA(a)), f: S.tank, dm: 0 });
    this.dirty = true;
    return key ? id : null;
  }

  // ---------- each step ----------
  update(dt) {
    const g = this.game, w = g.world, p = g.player, L = g.live;
    if (!w) return;
    this.listT += dt;
    if (this.dirty || this.listT >= LIST_EVERY) this.scan();
    // (at a door: the physics engine is loaded and compiled ahead, once, so getting in waits less. Looked at each step, the
    // list being a handful. Never in the world server's game nor a spectator's: they never drive, and the server Chrome
    // would carry Rapier's 2 MB for nothing)
    if (!this.preloaded && !this.off && p && g.scene === w && !Profile.server && g.gamemode !== 'spectator' && this.list.some(v => Math.abs(v.rec.y - p.y) < PRELOAD_NEAR && Math.hypot(dxOf(v.rec.x, p.x), v.rec.y - p.y) < PRELOAD_NEAR)) { this.preloaded = true; Physics3D.preload(); }
    if (this.decides()) {
      if (!this.started) { this.started = true; this.parkOwn(); this.lights.lightsOut(); }
      if (!this.seeded && !this.off && g.scene === w) { this.seeded = true; try { this.seed(); } catch (e) { reportFault(e, 'Vehicles.seed'); } }
      if ((this.sweepT += dt) >= SWEEP_EVERY) { this.sweepT = 0; this.sweep(); }
    }
    for (const [id, R] of this.remote) if (g.time - R.at > 30) { R.eng?.stop(); this.remote.delete(id); }
    const S = this.seat;
    if (S) {
      // (anything that stood this player up or moved them away: out, where they are now)
      if (!p || p.pose !== S.pose || g.scene !== w || g.gamemode === 'spectator' || p.down) { this.getOut(true); }
      else if (S.seat !== 0 && !this.find(S.id)) this.getOut(true);
      if (this.seat && this.seat.seat !== 0 && L?.joined && (this.raceT += dt) >= RACE_EVERY) { this.raceT = 0; this.race(); }
    }
    // (the one this game simulates: at its wheel, or let go of and rolling on to a stop)
    if (this.drive) this.driving(dt);
    this.carDoors.update(dt);
    if (this.seat) { this.placeSeated(); if ((this.exploreT = (this.exploreT || 0) + dt) > 0.5) { this.exploreT = 0; g.explore?.(); } }
    if (this.game.carMenu?.open) this.game.carMenu.frame();   // (its menu: closed when it can no longer be)
    this.walls();
    if (this.remote.size || this.eng?.remote || this.idleEng.size) this.sound(dt);
    if (this.seat || this.remote.size || this.lights.horns.size) this.lights.frame();
    if (this.anyIdle || this.idleEng.size) idleVoices(this);
    if (this.pour) this.pouring();
    this.radio.update();
    this.box.update(dt);
    this.cabin.update(dt);
    if (this.seat || Dashboard.shown) this.gauges();
  }
  // The engines of the others' vehicles near, heard (enginesound.js remote voices): from their 'vh' revs and throttle (an
  // older game's has only its speed: a gearbox here guesses its revs), where each is drawn; none past earshot or once its
  // driver stopped it (e 0) or stopped sending
  sound(dt) {
    const g = this.game, p = g.player, here = !!p && g.scene === g.world && !this.off;
    if (here) engineEar(p.x, p.y, g.world.surfaceAt(p.x, p.y) + 1.5, CAM.yaw);
    for (const [id, R] of this.remote) {
      // (parked by now with its engine left running, r.en: its voice goes on as the idling one, carengine.js idleVoices, not a
      // second beside it)
      const rec = this.find(id)?.rec;
      if (rec?.en && !rec.by) { if (R.eng) { if (this.idleEng.has(id)) R.eng.stop({ now: true }); else this.idleEng.set(id, R.eng); R.eng = null; } continue; }
      const P = here && g.time - R.at < LIVE_FOR && R.rpm !== 0 ? this.shown.get(id) || R.last : null;
      if (!P || Math.hypot(dxOf(P.x, p.x), P.y - p.y) > HEAR.far + 10) { if (R.eng) { R.eng.stop(); R.eng = null; } continue; }
      const th = R.th ?? 0.4, ek = specOf(this.find(id)?.rec.k).engine, rpm = Number.isFinite(R.rpm) ? R.rpm : (R.box ||= new Gearbox(ek)).step(R.v, th, dt, R.v < -0.3).rpm;
      // (a voice made as its engine has just started: the starter heard too; its kind's engine)
      if (!R.eng) { R.eng = engineVoice({ remote: true, kind: ek }).at(P.x, P.y, P.h); if (g.time - R.born < 1.5) R.eng.start(); }
      R.eng.at(P.x, P.y, P.h).set(rpm, th, th);
    }
  }
  // The dashboard of whoever sits in one: the driver's from the physics, the passenger's from the driver's 'vh' and the record
  gauges() {
    const S = this.seat, e = S && this.find(S.id);
    if (!e || DASH_OFF) { Dashboard.hide(); return; }
    const D = this.ownDrive(S.id), T = specOf(e.rec.k).tank;
    let v = 0, fuel = e.rec.f ?? T, dm = e.rec.dm || 0, gear = 0;
    if (D?.ok) { v = D.v; fuel = D.fuel; dm = D.dm; gear = D.rpm ? D.box.gear : 0; }
    else { const R = this.remote.get(S.id); if (R && this.game.time - R.at < LIVE_FOR) { v = R.v || 0; gear = Number.isInteger(R.g) ? R.g : 0; } }
    if (!Dashboard.shown) Dashboard.show();
    Dashboard.update({ kmh: v * 3.6, fuel: fuel / T, cond: 1 - dm / 1000, gear, tells: this.lights.tells(S.id), name: this.name(e.rec.k) });
  }
  // The one this game simulates, each step (this player at its wheel, or let go of and rolling on): is it still theirs; the
  // record every few seconds; what it hit; 'vh'; let go of, parked once it stops
  driving(dt) {
    const g = this.game, S = this.seat, D = this.drive, id = this.driveId, r = this.raw(id), at = this.atWheel();
    if (!at && (!r || r.by !== me())) { this.dropDrive(); return; }   // (let go of, and gone or somebody else's now)
    if (!r) { this.getOut(true); return; }
    if (r.by !== me()) { if (S.confirmed || this.decides() || r.by) { this.lostWheel(r.by ? t('vehicle.taken', { name: g.live?.nameOf?.(r.by) || t('horse.someone') }) : t('vehicle.lost')); } return; }
    if (at && !S.confirmed && this.decides()) S.confirmed = true;
    if (at && !S.confirmed && g.time - S.since > CONFIRM_WAIT) { this.lostWheel(t('vehicle.lost')); return; }
    if (!D?.ok) return;
    if (!at && Math.abs(D.v) < LOOSE_V) { this.stopDrive(); return; }   // (let go of: stopped, parked)
    if (at) this.engineStep(dt);
    // The record: where it is, its fuel and damage (whole numbers), every REC_EVERY s if it moved or changed
    const R = this.rec ||= { t: g.time, x: D.x, y: D.y, f: Math.round(D.fuel), dm: D.dm, pt: D.parts };
    const f = Math.round(D.fuel);
    if (g.time - R.t >= REC_EVERY && (Math.hypot(dxOf(D.x, R.x), D.y - R.y) >= REC_MOVED || f !== R.f || D.dm !== R.dm || D.parts !== R.pt)) {
      Object.assign(R, { t: g.time, x: D.x, y: D.y, f, dm: D.dm, pt: D.parts });
      this.write(id, stamp(r, D, { by: me() }));
    }
    // A wooden fence ahead, fast enough: broken, and it goes through (wreck.js; ?romper=0, never)
    if (g.wreck?.on) try { g.wreck.ram(D); } catch (e) { reportFault(e, 'Wreck.ram'); }
    if (g.loosebig) try { g.loosebig.ram(D); } catch (e) { reportFault(e, 'LooseBig.ram'); }   // (a log or a sack in its way: knocked ahead, loosebig.js)
    // What it hit: a player hit hard is thrown, in their own game ('vhit'); a crash sounds
    for (const h of D.hits.splice(0)) {
      if (h.kind === 'traffic') { g.traffic?.bumped(h.id, h.v); continue; }
      if (h.kind === 'player' && h.v > KNOCK_V && h.conn !== undefined && !(g.time - (this.hitAt.get(h.id) ?? -99) < HIT_EVERY)) {
        this.hitAt.set(h.id, g.time);
        g.live?.net?.send({ t: 'vhit', id, vx: r2(h.dir.x * h.v * h.sign), vy: r2(h.dir.z * h.v * h.sign), v: r2(h.v) }, h.conn);
      }
    }
    if (D.events.crash) { const c = D.events.crash; D.events.crash = 0; if (c > 5) Audio.noiseHit?.(90, 0.3, Math.min(1, c / 15)); }
    if (D.events.empty) { D.events.empty = false; this.say(t('vehicle.no_fuel')); this.stopEngine(); }
    if (PARTS_ON && D.running && seized(D.pe)) { this.say(t('parts.seized')); this.stopEngine(); }   // (worn out or smashed: it dies, carparts.js)
    // Its engine heard: the physics' revs and load; with the tank empty it dies (drive.js rpm 0)
    // (before its first physics step rpm is still 0 with fuel in: left alone, or the starter's catch and flare would be cut)
    // (the cabin's voice with this player in it; let go of and left running, one placed where it rolls, heard from outside)
    const inCar = this.seat?.id === id, ek = specOf(r.k).engine;
    if (this.eng && D.running && this.eng.remote === inCar) { const was = this.eng; this.eng = engineVoice(inCar ? { kind: ek } : { remote: true, kind: ek }); was.stop({ now: true }); }
    if (this.eng?.remote && D.cur) this.eng.at(D.cur.x, D.cur.y, D.cur.h);
    if (this.eng) { if (D.fuel <= 0) { if (this.eng.on) this.eng.stop(); } else if (D.rpm > 0 && D.running) this.eng.set(D.rpm, D.box.load, D.throttle); }
    if (at) this.lights.step(dt, D);   // (the brake and reversing lamps, the indicators out after a turn, the horn: carlights.js)
    // Where it is, to the others: 20 Hz moving, 2 Hz still, and at once when its lamps (l) change
    this.sendT += dt;
    const P = D.cur, moving = Math.abs(D.v) > 0.15 || Math.abs(D.steer) > 0.01;
    const every = moving ? SEND_EVERY : SEND_STILL, lit = this.lamps !== this.sentL;
    if (P && g.live?.joined && g.live.net?.ready && (lit || this.sendT >= every - 1e-4)) {
      this.sendT = lit ? 0 : Math.min(every, this.sendT - every);   // (the rest carried: 20 a second on average at any frame rate)
      this.sentL = this.lamps;
      g.live.net.send(this.vh(id, r.k, P, D));
    }
  }
  // The 'vh' of the one driven here: where, its speed and steering, and its engine (e: rpm, 0 dead; th: the throttle; g: the gear;
  // before its first step, the gearbox's idle); l: its lamps, indicators and horn (LAMP's bits; none: 0, as an older game's)
  vh(id, k, P, D, e = D.fuel > 0 && D.running !== false ? Math.round((D.rpm || D.box.rpm) / 10) * 10 : 0) {
    return { t: 'vh', id, k, x: r2(P.x), y: r2(P.y), h: r2(P.h), a: r3(P.yaw), p: r3(P.pitch), r: r3(P.roll), v: r2(D.v), s: r3(D.steer), e, th: r2(D.throttle), g: e ? D.box.gear : 0, l: this.lamps || undefined, ts: Math.round(performance.now()) };
  }
  // ---------- the engine at will (carengine.js; the record's en) ----------
  // Each step at the wheel: the first W (pressed now) starts a stopped engine; the starter's tries; it caught
  engineStep(dt) {
    const D = this.drive, I = this.ign, up = !!D.keys.up;
    if (up && !this.upWas && !D.running && !I.busy) this.startEngine();
    this.upWas = up;
    const ev = I.busy ? I.step(dt) : '';
    if (ev === 'crank') this.crankSound();
    else if (ev === 'caught') { D.running = true; this.ctl(this.driveId, 'en', 1); }
  }
  // The starter, at the wheel (K, the first W, the menu): as many tries as it needs. false: running already, or no fuel
  startEngine() {
    const D = this.drive;
    if (!this.atWheel() || !D?.ok || D.running || this.ign.busy) return false;
    if (D.fuel <= 0) { this.say(t('vehicle.no_fuel')); return false; }
    if (PARTS_ON && seized(D.pe)) { this.say(t('parts.seized')); return false; }   // (a seized engine: carparts.js)
    const p = this.game.player, air0 = this.game.body?.airC, bad = PARTS_ON ? Math.max(D.dm, D.pe) : D.dm;
    const air = p && this.game.garage ? this.game.garage.airFor(p.x, p.y, air0) : air0;   // (in a garage, as in a room: garage.js)
    this.ign.begin(startTries(bad, air), crankFor(bad, air));
    this.crankSound();
    return true;
  }
  // (each try of the starter heard: the last one catches)
  crankSound() { const I = this.ign; this.eng ||= engineVoice({ kind: specOf(this.find(this.driveId)?.rec.k).engine }); if (I.last) this.eng.start(I.d); else this.eng.crank(I.d); }
  // Off (K, the tank dry, the menu): it dies down, and the record says so
  stopEngine() {
    const D = this.drive, was = !!D?.running;
    this.ign.stop();
    if (D) D.running = false;
    if (this.eng?.on) this.eng.stop(); else this.eng?.stop({ now: true });
    if (was && this.atWheel()) this.ctl(this.driveId, 'en', 0);
  }
  // K tapped (or the menu's Engine): at the wheel, started or stopped
  engineKey() { const D = this.drive; if (!this.atWheel() || !D?.ok) return false; if (D.running || this.ign.busy) { this.stopEngine(); return true; } return this.startEngine(); }
  engineRuns() { return this.atWheel() && !!this.drive?.running; }

  // ---------- the lamps, indicators and horn (vh.l: world/vehiclerec.js LAMP) ----------
  // The driver's: bits on or off (only seated at the wheel; they go out on getting out)
  setLamps(bits, on) { if (this.seat?.seat !== 0) return this.lamps; const l = on ? this.lamps | bits : this.lamps & ~bits; this.lamps = l & LAMP_MOST; return this.lamps; }
  // One's now: this player's at its wheel, another's from their fresh 'vh', else those left on parked (the record's lt)
  lampsOf(id) {
    if (this.seat?.id === id && this.seat.seat === 0) return this.lamps;
    const R = this.remote.get(id);
    return R && this.game.time - R.at < LIVE_FOR ? R.l || 0 : this.ctlOf(id, 'lt');
  }
  // And lit at this moment: the indicators blinking with the world's clock
  lampsLit(id) { return lampsNow(this.lampsOf(id), this.game.world?.clock || 0) | this.carDoors.flashBits(id); }   // (and the lock's flash: cardoors.js)
  // Whoever decides, at the start: what this player drove when the game was left is parked where it was, and every engine left
  // running is put out (none idles for ever in a world nobody plays)
  parkOwn() {
    for (const { id, rec } of this.scan()) {
      if (this.driveId === id) continue;
      if (rec.by === me()) this.park(id, rec.x, rec.y, rec.a, { en: 0 });
      const r = rec.en && this.raw(id);
      if (r) { const next = { ...r }; delete next.en; this.write(id, next); }
    }
    this.dirty = true;
  }
  // (whoever decides) Parked where it is (x, y, a), with nobody at the wheel, in the chunk it stands in
  park(id, x, y, a, more = {}) {
    const e = this.find(id), w = this.game.world;
    if (!e) return;
    const r = { ...copy(this.raw(id) || e.rec), x: r2(wrapX(x)), y: r2(y), a: r2(wrapA(a)), ...more };
    delete r.by; delete r.ab; if (!r.en) delete r.en;   // (ab, let go of, only ever goes with by; more.en 0: its engine put out)
    putVehicle(w, id, r, e.key);
    this.dirty = true;
  }
  // Every SWEEP_EVERY s, in the game that decides: the drivers gone or not driving any more leave it parked where it was last
  // seen (after GRACE s), its engine out (only the menu's getting out leaves one running); a parked one that stands in another
  // chunk goes to that chunk
  sweep() {
    const g = this.game, L = g.live, now = g.time, drivers = new Set();
    if (L?.joined) for (const peer of L.peers.values()) if (peer.playing && peer.sc === 'world' && peer.id && peer.entity?.vseat?.[1] === 0) drivers.add(peer.id + '|' + peer.entity.vseat[0]);
    const seen = new Set();
    for (const { id, key, rec } of this.list) {
      seen.add(id);
      if (rec.by) {
        // (alive: at its wheel; or let go of and rolling on, ab, its 'vh' still coming)
        const R = this.remote.get(id), alive = rec.by === me() ? this.driveId === id && !!this.drive : drivers.has(rec.by + '|' + id) || (!!rec.ab && R?.by === rec.by && now - R.at < LIVE_FOR);
        if (alive) { this.idle.delete(id); continue; }
        if (!this.idle.has(id)) this.idle.set(id, now);
        if (now - this.idle.get(id) < GRACE && rec.by !== me()) continue;
        const Lv = this.lastLive.get(id), fresh = Lv && Lv.by === rec.by && now - Lv.at < 60;
        this.park(id, fresh ? Lv.x : rec.x, fresh ? Lv.y : rec.y, fresh ? Lv.a : rec.a, { en: 0 });   // (a driver lost, not one who left it running)
        this.idle.delete(id); this.lastLive.delete(id);
        continue;
      }
      if (vehicleChunk(rec.x, rec.y) !== key) this.park(id, rec.x, rec.y, rec.a);
    }
    for (const id of this.idle.keys()) if (!seen.has(id)) this.idle.delete(id);
    if (this.anyIdle || this.idleAt.size) idleBurn(this, now);
    this.box.sweep();   // (stale locks of what they keep: carbox.js)
    // (the seats given and long since said by the players' st, or never taken)
    for (const [id, held] of this.seatHeld) { held.forEach((h, s) => { if (h && now - h.at >= SEAT_HOLD) held[s] = null; }); if (!held.some(Boolean)) this.seatHeld.delete(id); }
  }
  // A player went away (live.js gone): what they drove is parked where it was last seen, its engine out
  peerGone(pid) {
    if (!pid || !this.decides()) return;
    for (const { id, rec } of this.scan()) if (rec.by === pid) { const Lv = this.lastLive.get(id), ok = Lv && Lv.by === pid; this.park(id, ok ? Lv.x : rec.x, ok ? Lv.y : rec.y, ok ? Lv.a : rec.a, { en: 0 }); this.lastLive.delete(id); }
    for (const [id, R] of this.remote) if (R.by === pid) { R.eng?.stop(); this.remote.delete(id); }
  }

  // ---------- the ones of the village ----------
  // Once per world (whoever decides), each of VILLAGE_FLEET there is no vehicle of its id for: parked by a road round the
  // plaza, along it, on free grass (no path, garden, plaza or house under it, nothing built, no water), the nearest to the
  // plaza, and not within FLEET_GAP m of any vehicle of the world (the fleet's where they were left or made, an op's, a player's)
  seed() {
    const g = this.game, w = g.world, taken = this.list.map(v => v.rec);
    for (const { id, k } of VILLAGE_FLEET) {
      const there = this.list.find(v => v.id === id)?.rec || findVehicle(w, id)?.rec;
      if (there) { taken.push(there); continue; }
      const at = (id === VILLAGE_ID && this.baySpot(k, taken)) || this.villageSpot(null, k, taken);
      if (at && this.spawn(k, at.x, at.y, at.a, id)) { taken.push(at); console.log(`[vehicles] the village's ${this.name(k)} parked at ${at.x}, ${at.y}`); }
    }
  }
  // The 4x4's bay by the village's fuel pump (world/village.js pumpBay), if its ground is free and no vehicle is near: else null
  baySpot(k, away = []) {
    const b = pumpBay(), [hx, hy, cz] = specOf(k).foot;
    if (!b || away.some(o => Math.hypot(dxOf(o.x, b.x), o.y - b.y) < FLEET_GAP)) return null;
    const cx = b.x + Math.sin(b.a) * cz, cy = b.y + Math.cos(b.a) * cz;
    return this.free(this.game.world, obb(cx, cy, hx + 0.3, hy + 0.3, b.a), cx, cy) ? null : b;
  }
  // (diag: an array, for the tests: each candidate looked at and why it was not taken; k: the kind, its footprint; away: the
  // places it must keep FLEET_GAP m from, [{ x, y }])
  villageSpot(diag = null, k = 'offroad', away = []) {
    const w = this.game.world, S = specOf(k), [hx, hy, cz] = S.foot, out = [];
    for (const road of villagePaths()) for (let i = 0; i + 1 < road.length; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1], L = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / L, uy = (by - ay) / L;
      if (!(L > 0)) continue;
      for (let s = 0; s <= L; s += 1) for (const side of [1, -1]) for (const off of [2.4, 3, 3.6, 4.2]) {
        const px = ax + ux * s - uy * off * side, py = ay + uy * s + ux * off * side;
        if (Math.hypot((px - PLAZA.x) / (PLAZA.rx + 3), (py - PLAZA.y) / (PLAZA.ry + 3)) < 1) continue;   // (not on the plaza)
        out.push({ x: px, y: py, a: Math.atan2(ux, uy), d: Math.hypot(px - PLAZA.x, py - PLAZA.y) });
      }
    }
    out.sort((a, b) => a.d - b.d);
    for (const c of out) {
      const why = away.some(o => Math.hypot(dxOf(o.x, c.x), o.y - c.y) < FLEET_GAP) ? 'vehicle' : this.free(w, obb(c.x, c.y, hx + 0.3, hy + 0.3, c.a), c.x, c.y);
      if (diag) diag.push({ x: r2(c.x), y: r2(c.y), why });
      if (!why) return { x: r2(c.x - Math.sin(c.a) * cz), y: r2(c.y - Math.cos(c.a) * cz), a: r2(c.a) };
    }
    return null;
  }
  // Why a turned box is not on free, flat, dry ground in the village (nothing built, no path, plaza, garden or house): '' if it is
  free(w, B, cx, cy) {
    const hs = [];
    for (let j = -1; j <= 1; j += 0.25) for (let i = -1; i <= 1; i += 0.5) {
      const x = cx + B.ux * B.hx * i + B.vx * B.hy * j, y = cy + B.uy * B.hx * i + B.vy * B.hy * j, tx = Math.floor(x), ty = Math.floor(y);
      const dig = townDigWhy(tx, ty);
      if (dig) return dig.split('|')[0];
      if (w.water?.(x, y)) return 'water';
      if ((w.levelAt?.(x, y) ?? null) !== null) return 'built';
      if (w.ownAt?.('placed', tx, ty)) return 'placed';
      if (w.collidersNear(x, y).some(c => !c.vehicle && inside(c, x, y, 0.15))) return 'collider';
      hs.push(w.surfaceAt(x, y));
    }
    return Math.max(...hs) - Math.min(...hs) < 0.35 ? '' : 'slope';
  }

  // ---------- getting in and out ----------
  // The doors of a pose: [front left (the driver's), front right, rear left, rear right, tailgate (ahead in a mid-engined one)], each { x, y, h, door }
  doors(P, k) {
    const S = specOf(k), w = S.foot[0] + 0.25, back = S.foot[2] + (S.mid ? 1 : -1) * (S.foot[1] + 0.3), [zf, zr] = S.doorZ || [0.25, -0.5];
    return [[w, zf], [-w, zf], [w, zr], [-w, zr], [0, back]].map(([lx, lz], door) => { const [x, y, h] = pointOf(P, lx, 0, lz); return { x, y, h, door }; });
  }
  // The seats a door gets in to, its own first ([] for the tailgate, and for a kind without them)
  doorSeats(k, door) { const S = specOf(k); return (S.doorOf || [[0], [1]]).map((ds, seat) => (ds.includes(door) ? seat : -1)).filter(s => s >= 0 && s < S.seats.length).sort((a, b) => (a === door ? -1 : b === door ? 1 : a - b)); }
  // Who sits where now: [driver id or null, beside, rear left, rear right, rear middle]: remote players by their st, this one,
  // the driver by the record's by; in whoever decides, the seats it has just given (vehicle_seat) that nobody's st says yet; then
  // (kids) the children riding in it or called to it ('kid:' and their id: family.js)
  occupants(id, kids = true) {
    const g = this.game, r = this.find(id)?.rec, occ = specOf(r?.k).seats.map(() => null);
    if (this.seat?.id === id && this.seat.seat < occ.length) occ[this.seat.seat] = me();
    if (g.live?.joined) for (const peer of g.live.peers.values()) { const vs = peer.playing && peer.sc === 'world' && peer.entity?.vseat; if (vs && vs[0] === id && vs[1] < occ.length) occ[vs[1]] = peer.id; }
    if (r?.by && !occ[0]) occ[0] = r.by;
    const held = this.seatHeld.get(id);
    if (held) held.forEach((h, s) => { if (h && s < occ.length && !occ[s] && g.time - h.at < SEAT_HOLD) occ[s] = h.by; });
    if (kids) for (const k of g.family?.v?.kids || []) { const c = k?.car; if (Array.isArray(c) && c[0] === id && c[1] < occ.length && !occ[c[1]]) occ[c[1]] = 'kid:' + k.id; }
    return occ;
  }
  // The name of who sits there: a player's, or a child's ('kid:' and their id)
  whoName(who) {
    const g = this.game;
    if (typeof who === 'string' && who.startsWith('kid:')) return g.family?.v?.kids?.find(k => 'kid:' + k.id === who)?.name || t('horse.someone');
    return who === me() ? g.player?.name || '' : g.live?.nameOf?.(who) || t('horse.someone');
  }
  // Why this player cannot get in now ('' if they can)
  cantEnter(id, seat) {
    const g = this.game, p = g.player, e = this.find(id);
    if (this.off) return t('vehicle.off');
    if (!p || g.gamemode === 'spectator' || g.scene !== g.world || !e) return t('vehicle.cant');
    if (this.seat) return t('vehicle.cant');
    if (p.mount || p.boat || p.aboard || p.swim || p.down || g.barrow?.pushing || g.cart?.rec) return t('vehicle.cant');
    if (g.carry?.held) return t('carry.hands_full');
    { const why = g.garage?.lockedFor(e.rec); if (why) return why; }   // (shut in somebody else's garage: garage.js)
    { const why = g.workshop?.lockedUp(id); if (why) return why; }   // (up on a car lift: workshop.js)
    return this.cantSit(id, seat);
  }
  // Why this player may not sit in that seat of it, getting in or moving over ('' if they may): somebody else there, or the
  // wheel of one not theirs to drive
  cantSit(id, seat) {
    const L = this.game.live, e = this.find(id);
    if (!e || !(seat >= 0 && seat < specOf(e.rec.k).seats.length)) return t('vehicle.cant');
    if (L?.joined && L.guest && !L.host?.vehicles) return t('vehicle.server_old');
    if (e.rec.lk && !this.ours(e.rec.o) && this.seatOf(id, me()) < 0) return t('vehicle.locked');   // (locked: only its owners get in)
    const occ = this.occupants(id);
    if (occ[seat] && occ[seat] !== me()) return t('vehicle.seat_taken', { name: this.whoName(occ[seat]) });
    if (seat === 0 && !this.ours(e.rec.o)) return t('vehicle.not_yours', { name: L?.nameOf?.(e.rec.o) || t('horse.someone') });
    return '';
  }
  // E at a door: the nearest seat on its side that is free (and the wheel only if theirs to drive): the driver's door with a
  // driver in, the seat behind; the passenger's taken, the rear one of that side (null: a door with no seat, the tailgate)
  doorAction(id, door) {
    const e = this.find(id);
    if (!e || !this.doorSeats(e.rec.k, door).length) return null;
    const n = specOf(e.rec.k).seats.length, order = (SIDE_SEATS[door] || this.doorSeats(e.rec.k, door)).filter(s => s < n);
    const seat = order.find(s => !this.cantSit(id, s)) ?? order[0];
    const name = this.name(e.rec.k), why = this.cantEnter(id, seat);
    // (the way in through the door, and E held its menu: cardoors.js)
    return { text: why || t(seat === 0 ? 'vehicle.drive' : seat === 1 ? 'vehicle.ride' : 'vehicle.ride_back', { name }), run: () => this.carDoors.enter(id, door, seat), hold: this.carDoors.holdOf(id, door), ride: true };
  }
  // Two players who sat in the same seat at once (each game let its own in before the other's st came), with a host that does not
  // know vehicle_seat (an older game): the one with the lower id stays, the other gets out. The driver's seat is the record's by's
  race() {
    const g = this.game, S = this.seat, mine = me();
    if (S.asking || this.seatArb) return false;
    for (const peer of g.live.peers.values()) {
      const vs = peer.playing && peer.sc === 'world' && peer.entity?.vseat;
      if (!vs || vs[0] !== S.id || vs[1] !== S.seat || !peer.id || !(peer.id < mine)) continue;
      this.getOut(true);
      this.say(t('vehicle.seat_taken', { name: g.live.nameOf?.(peer.id) || t('horse.someone') }));
      return true;
    }
    return false;
  }
  // C held, seated: look back (false on letting go, or out)
  lookBack(on) { this.lookingBack = !!on && !!this.seat; }
  // + or −, seated: the chase camera nearer (d -1) or farther (d 1), of three; kept on this device without Settings.set (its
  // apply resizes the game)
  chaseStep(d) {
    const z = Math.max(0, Math.min(CHASE_ZOOMS - 1, this.chaseZoom() + Math.sign(d)));
    if (z !== Settings.v.carZoom) { Settings.v.carZoom = z; Settings.store(); }
    return z;
  }
  chaseZoom() { const z = Settings.v.carZoom; return Number.isInteger(z) && z >= 0 && z < CHASE_ZOOMS ? z : 1; }
  // The view on foot kept on getting in, and the vehicle's last one put (the first time, the one there was: as before)
  footAway() { this.game.build?.archCam?.(false); this.footView = { first: CAM.first, look: CAM.look }; if (this.carFirst !== null) CAM.first = this.carFirst; }
  footBack() { this.lookingBack = false; forgetCarKeys(); this.game.carMenu?.cancel(); if (!this.footView) return; this.carFirst = CAM.first; CAM.first = this.footView.first; CAM.look = this.footView.look; this.footView = null; }
  async getIn(id, seat) {
    const g = this.game, p = g.player, why = this.cantEnter(id, seat);
    if (why) { this.say(why); return false; }
    const e = this.find(id), P = this.poseOf(id) || this.parkedPose(id, e.rec);
    // (the person, sitting in the seat: the chair pose, never stood up by the walking keys: rest.js update, pose.min. seat: which,
    // for the drawing's way from one seat to another, three/actors.js)
    const pose = { kind: 'sit', yaw: P.yaw, h: 0, min: Infinity, vehicle: id, seat };
    g.doorWalk?.cancel?.(); g.rest?.cancelWalk?.();
    if (p.pose) g.rest?.stand?.(false);
    p.pose = pose; p.vx = p.vy = 0; p.crouch = false; p.sleeping = false;
    if (!this.seat) this.footAway();
    this.seat = { id, seat, pose, since: g.time, confirmed: seat !== 0 || this.decides() };
    this.raceT = 0;
    this.placeSeated();
    Audio.place?.();
    this.askSeat(id, seat);
    return seat !== 0 || this.takeWheel(id);
  }
  // The seat, asked of whoever runs the world (the claim vehicle_seat): this game gives it itself if it decides; a guest sits there
  // meanwhile and moves back to where it was (or out) if it is refused. An older host, which does not know the claim, never says
  // no to it (race() then), nor does an answer that never came
  askSeat(id, seat) {
    const g = this.game;
    if (this.decides()) { this.seatGrant(id, seat, me()); return; }
    const e = this.find(id);
    if (!e) return;
    if (this.seat) this.seat.asking = true;
    g.barrow.claim('vehicle_seat', e.key, { id, seat }, v => {
      const S = this.seat;
      if (v?.sv) this.seatArb = true;   // (whoever runs the world gives the seats: race() is not needed)
      if (S && S.id === id && S.seat === seat) S.asking = false;
      if (!v || v.ok || !v.sv || !S || S.id !== id || S.seat !== seat) return;
      const name = v.who ? this.whoName(v.who) : t('horse.someone');
      // (back to the seat it came from; to the wheel it had let go of, the wheel taken again: the physics resumed, or started)
      const back = S.from;
      if (back >= 0 && back !== seat && !this.cantSit(id, back)) { if (seat === 0) this.releaseWheel({ engine: true, now: true }); this.moveTo(back, seat); if (back === 0) this.takeWheel(id); }
      else this.getOut(true);
      this.say(t('vehicle.seat_taken', { name }));
    });
  }
  // (whoever decides) May player by sit in that seat now: nobody else there (a player by their st, a child, a seat just given),
  // they are in it or near it, and the wheel only theirs to drive. Given, it is held for them SEAT_HOLD s and their other seats in
  // it let go. → '' given, else who is there ('-': nobody, but not theirs)
  seatGrant(id, seat, by) {
    const r = this.find(id)?.rec;
    if (!r || !by || !(Number.isInteger(seat) && seat >= 0 && seat < specOf(r.k).seats.length)) return '-';
    if (this.seatOf(id, by) < 0 && (!this.nearIt(id, r, by) || (r.lk && !this.ours(r.o, by)))) return '-';   // (locked: only its owners get in)
    const who = this.occupants(id)[seat];
    if (who && who !== by) return who;
    if (seat === 0 && !this.ours(r.o, by)) return '-';
    let held = this.seatHeld.get(id);
    if (!held) this.seatHeld.set(id, held = []);
    held.forEach((h, s) => { if (h?.by === by) held[s] = null; });
    held[seat] = { by, at: this.game.time };
    return '';
  }
  // The wheel (getting in at the driver's door, or moving over to it): this player's in the record (a guest waits for the word:
  // driving, onHostOps) and the physics started; one this game already rolls on, let go of, just taken back
  async takeWheel(id) {
    const g = this.game, e = this.find(id), S = this.seat;
    if (!e || !S) return false;
    if (this.drive && this.driveId !== id) this.stopDrive();   // (another one let go of, still rolling: parked where it is)
    const iv = this.idleEng.get(id);
    if (iv) { iv.stop({ now: true }); this.idleEng.delete(id); }   // (one left idling: the cabin's voice takes over, no dying first)
    const r = this.raw(id);
    if (this.drive) {
      const D = this.drive;
      D.input = keys; D.auto = 0; this.keepEngine = false; S.confirmed = true;
      if (r?.ab) { const next = { ...r }; delete next.ab; this.write(id, next); if (this.guest()) g.live?.flush?.(); }
      this.lights.entering(id);   // (the lamps left lit: this driver's again)
      this.eng ||= engineVoice({ kind: specOf(e.rec.k).engine }); this.upWas = true;
      if (D.running) this.ign.on(); else this.ign.stop();
      return true;
    }
    if (r) { const next = { ...r, by: me() }; delete next.ab; this.write(id, next); }
    this.lights.entering(id);   // (the lamps left lit parked: this driver's now)
    if (this.guest()) g.live?.flush?.();
    this.rec = null;
    Physics3D.preload();
    const D = this.drive = new Drive(g, id, e.rec.k, { ...e.rec }, keys);
    this.driveId = id; this.keepEngine = false;
    let ok = false;
    try { ok = await D.start(); } catch (err) { reportFault(err, 'Drive.start'); }
    if (this.drive !== D) { D.stop(); return false; }
    if (!ok) { this.drive = null; this.driveId = null; D.stop(); this.say(t('vehicle.no_physics')); this.getOut(true); return false; }
    // (the engine stays as it was: left running, it runs on; else the first W or K starts it. An empty tank, silent)
    this.eng = engineVoice({ kind: specOf(e.rec.k).engine }); this.upWas = true;
    D.running = !!e.rec.en && D.fuel > 0;
    if (D.running) this.ign.on(); else this.ign.stop();
    if (D.fuel <= 0) this.say(t('vehicle.no_fuel'));
    return true;
  }
  // Letting go of the wheel (moving over, or out). Moving, it rolls on with nobody at it: this game keeps simulating it with no
  // keys and a soft brake (drive.js auto), its by kept with ab = 1 and its 'vh' sent, until it stops (driving, stopDrive).
  // Stopped, or now, parked at once. engine: its engine left running as it is (the menu's getting out, moving over); else it is
  // put out now (with a ctl, asked while still at the wheel: a guest's claim en 1 is kept CTL_FRESH s by whoever decides) and
  // it coasts. The lamps left lit (hazards, dipped, fog) stay lit, in the record's lt and in the 'vh' while it rolls
  releaseWheel({ engine = false, now = false } = {}) {
    const g = this.game, D = this.drive, id = this.driveId;
    const running = engine && !!D?.running && D.fuel > 0;
    if (id) this.lights.leaving({ id, seat: 0 }, running);
    this.lamps &= running ? LEFT_RUNNING : LEFT_ON; this.sentL = 0;
    if (!D) { this.lamps = 0; return; }
    const keep = engine && !!D.running && D.fuel > 0;
    if (!keep && (D.running || this.ign.busy || this.ctlOf(id, 'en'))) this.ctl(id, 'en', 0);
    this.keepEngine = keep;
    this.ign.stop();
    if (!keep) { if (this.eng) { if (this.eng.on && D.running) this.eng.stop(); else this.eng.stop({ now: true }); this.eng = null; } D.running = false; }
    if (!now && D.ok && Math.abs(D.v) >= LOOSE_V) {
      D.input = null; D.auto = LOOSE_BRAKE;
      const r = this.raw(id);
      if (r && r.by === me() && !r.ab) { this.write(id, stamp(r, D, { by: me(), ab: 1 })); if (this.guest()) g.live?.flush?.(); }
      return;
    }
    this.stopDrive();
  }
  // The one this game simulates, stopped and parked where it is (whoever decides; a guest writes it let go of and the host parks
  // it): its engine stopped, to the others at once, or left running (keepEngine: r.en, heard idling: carengine.js idleVoices)
  stopDrive() {
    const g = this.game, D = this.drive, id = this.driveId, keep = this.keepEngine && !!D?.ok && !!D.running && D.fuel > 0, keptL = this.lamps & (keep ? LEFT_RUNNING : LEFT_ON);
    this.drive = null; this.driveId = null; this.keepEngine = false; this.ign.stop();
    this.lamps = this.sentL = 0;
    // (its voice: stopping, heard; left running, the one heard outside goes on idling (idleVoices), the cabin's cut for that one)
    if (this.eng) { if (!keep) this.eng.stop(this.eng.on ? undefined : { now: true }); else if (this.eng.remote && id) this.idleEng.set(id, this.eng); else this.eng.stop({ now: true }); this.eng = null; }
    if (!D) return;
    if (D.ok && D.cur && g.live?.joined && g.live.net?.ready) g.live.net.send({ ...this.vh(id, this.find(id)?.rec.k, D.cur, D, keep ? undefined : 0), l: keptL || undefined });
    // (where it is now, read before its physics stop: stopped, D.ok is false and only the last few seconds' record is left)
    const r = this.raw(id), next = r && r.by === me() ? (D.ok ? stamp(r, D) : { ...r }) : null;
    try { D.stop(); } catch (e) { console.warn(e); }
    if (!next) return;
    delete next.by; delete next.ab;
    if (keep) next.en = 1; else delete next.en;
    if (this.decides()) this.park(id, next.x, next.y, next.a, next);
    else { this.write(id, next); g.live?.flush?.(); }
    if (keep) this.scan();   // (its idle heard from the record now, not a moment later: idleVoices reads the list)
  }
  // The one let go of is somebody else's now, or gone: its physics let go, nothing written
  dropDrive() {
    const D = this.drive;
    this.drive = null; this.driveId = null; this.keepEngine = false; this.ign.stop();
    if (this.eng) { this.eng.stop(); this.eng = null; }
    if (D) { try { D.stop(); } catch (e) { console.warn(e); } }
  }
  // The wheel refused or taken (driving): back to the seat this player moved over from, if it is still free; else out
  lostWheel(text) {
    const S = this.seat;
    this.dropDrive();
    this.lamps = this.sentL = 0;
    if (S && S.from > 0 && !this.cantSit(S.id, S.from)) this.moveTo(S.from, 0); else this.getOut(true);
    this.say(text);
  }
  // Moving to another seat of the one this player sits in (Shift's tap: the one next to it; the menu: any free one). Only slower
  // than SWITCH_V; the wheel, slower than WHEEL_V and theirs to drive (cantSit). Shown at once (the body moves over in the
  // vehicle's frame, three/actors.js, with the shuffle gesture) while whoever runs the world gives the seat (askSeat). Letting go
  // of the wheel, it rolls on with nobody at it (releaseWheel), its engine as it was (K at the wheel stops it; the last one out
  // with E puts it out: lastOut); taking it, as getting in at its door
  switchSeat(to) {
    const g = this.game, S = this.seat;
    if (!S || to === S.seat) return false;
    const v = Math.abs(this.speedOf(S.id));
    if (v > SWITCH_V) { this.say(t('vehicle.too_fast_switch')); return false; }
    if (to === 0 && v > WHEEL_V) { this.say(t('vehicle.wheel_slow')); return false; }
    const why = this.cantSit(S.id, to);
    if (why) { this.say(why); return false; }
    if (S.seat === 0) this.releaseWheel({ engine: true });
    this.moveTo(to);
    g.social?.emote?.(g.player, 'shuffle');
    this.askSeat(S.id, to);
    if (to === 0) this.takeWheel(S.id);
    return true;
  }
  moveTo(seat, from = this.seat?.seat) {
    const S = this.seat;
    if (!S) return;
    Object.assign(S, { from, seat, since: this.game.time, confirmed: seat !== 0 || this.decides() });
    S.pose.seat = seat;
    this.raceT = 0;
    this.placeSeated();
  }
  // Shift's tap, seated: the seat next to this one, the first free
  nextSeat() {
    const S = this.seat, e = S && this.find(S.id);
    if (!e) return false;
    const list = nextSeats(S.seat, specOf(e.rec.k).seats.length);
    if (S.seat === 4 && S.from === 2) list.reverse();   // (along the bench: on, not back to where they came from)
    const to = list.find(s => !this.cantSit(S.id, s));
    if (to === undefined) { this.say((list.length && this.cantSit(S.id, list[0])) || t('vehicle.no_seat_near')); return false; }
    return this.switchSeat(to);
  }
  // Plain E out of a seat that is not the wheel: the last one out of one running with nobody at the wheel (moved over from it)
  // puts its engine out, as getting out from the wheel does; only the menu's «Get out, engine running» leaves it running
  lastOut(S) {
    const id = S.id, r = this.find(id)?.rec, D = this.ownDrive(id), loose = !!D && this.keepEngine;
    if (!(loose || (r?.en && !r.by))) return;
    if (!this.occupants(id, false).every(o => !o || o === me())) return;
    if (loose) { this.keepEngine = false; this.ign.stop(); if (this.eng) { this.eng.stop(this.eng.on && D.running ? undefined : { now: true }); this.eng = null; } D.running = false; }
    this.ctl(id, 'en', 0);
  }
  // E seated: out (forced: by the game, where the player is now, at any speed). engine (or true, as the T8 tests call it): the
  // driver leaves its engine running (the vehicle's menu); now: what it was driving parked at once, even moving (the game ending)
  // (moving fast, X held jumps out instead: carcabin.js)
  seatAction() { return { text: t('vehicle.get_out'), run: () => this.getOut(false), alt: this.cabin.jumpAlt() || undefined, ride: true }; }
  getOut(forced = false, opt = {}) {
    const { engine = false, now = false } = opt === true ? { engine: true } : opt || {};
    const g = this.game, p = g.player, S = this.seat;
    if (!S) return false;
    if (!forced && Math.abs(this.speedOf(S.id)) > OUT_V) { this.say(t('vehicle.stop_first')); return false; }
    const D = this.ownDrive(S.id), P = (D?.cur && { ...D.cur }) || this.poseOf(S.id) || null;
    let spot = null;
    // (forced: beside it too if there is room, unless the player was already moved away from the seat: a teleport, a death)
    const there = P && p && Math.hypot(dxOf(p.x, P.x), p.y - P.y) < 4;
    if (P && (!forced || (there && p.pose === S.pose))) { spot = this.exitSpot(S.id, P, S.seat); if (!spot && !forced) { this.say(t('vehicle.no_room')); return false; } }
    const over = !forced && this.game.view3d && this.carDoors.across(S, spot, opt);   // (its side blocked: over to the seat across first, cardoors.js)
    if (over) return over === true;
    const wheel = S.seat === 0 && this.atWheel();
    // (the wheel let go while still seated, so its ctls are asked from the seat: the lamps left lit, the engine out or not)
    if (wheel) this.releaseWheel({ engine, now });
    else { this.lights.leaving(S, engine && !!this.ctlOf(S.id, 'en')); if (!engine) this.lastOut(S); }
    this.seat = null;
    this.footBack();
    Dashboard.hide();
    if (!wheel && S.seat === 0) {
      // (out before the physics came, or with it lost: the wheel let go)
      this.ign.stop();
      const r = this.raw(S.id);
      if (r && r.by === me() && !forced) { const next = { ...r }; delete next.by; delete next.ab; this.write(S.id, next); }
    }
    if (now && this.drive) this.stopDrive();
    this.rec = null;
    if (p && p.pose === S.pose) { p.pose = null; p.riseUntil = performance.now() + 300; }
    if (p && spot) { p.x = spot.x; p.y = spot.y; p.z = 0; p.vx = p.vy = 0; p.face = { x: spot.fx, y: spot.fy }; }
    if (!forced && spot && P) this.carDoors.out(S, spot, P, this.find(S.id)?.rec.k);   // (out through its door: it opens and shuts behind)
    if (this.driveId !== S.id) this.shown.delete(S.id);
    return true;
  }
  // How fast one goes now (m/s): this game's physics if it simulates it, else the driver's last 'vh' (fresh), else 0 (parked)
  speedOf(id) {
    const D = this.ownDrive(id);
    if (D?.ok) return D.v || 0;
    const R = this.remote.get(id);
    return R && this.game.time - R.at < LIVE_FOR ? R.v || 0 : 0;
  }
  // Where to step out: the seat's side, the other side, behind, in front; each free of walls, water and steps. null: none.
  // way (jumping out moving, carcabin.js): +1 going forwards, never in front, -1 backwards, never behind (in its path)
  exitSpot(id, P, seat, r = 0.28, way = 0) {
    // (the side of the seat: left for the driver and behind them, and the middle; beside its own door)
    const g = this.game, w = g.world, S = specOf(this.find(id)?.rec.k), side = seat === 1 || seat === 3 ? -1 : 1, W = S.foot[0] + 0.55, Lg = S.foot[1] + 0.6, z0 = (S.seats[seat] || S.seats[0])[2] + 0.3;
    const C = [[side * W, z0], [-side * W, z0], [side * W, z0 - 1.3], [0, -Lg], [0, Lg]];
    for (let i = 0; i < C.length; i++) {
      if ((i === 4 && way > 0) || (i === 3 && way < 0)) continue;
      const [lx, lz] = C[i];
      const [x, y] = pointOf(P, lx, 0, lz), q = { x, y };
      if (!inPlanet(x, y) || (w.waterDepth?.(x, y) || 0) > 0.5) continue;
      collide(q, w.collidersNear(x, y).filter(c => !c.vehicle || c.vehicle !== id), r);
      if (Math.hypot(q.x - x, q.y - y) > 0.05 || Math.abs(w.surfaceAt(x, y) - P.h) > 1.3) continue;
      const fx = x - P.x, fy = y - P.y, l = Math.hypot(fx, fy) || 1;
      return { x: wrapX(x), y, fx: fx / l, fy: fy / l, i };
    }
    return null;
  }
  // This player, where their seat is now (the logic's position; the drawing puts it again each frame: frame)
  placeSeated() {
    const g = this.game, p = g.player, S = this.seat;
    if (!S || !p) return;
    const P = this.ownDrive(S.id)?.cur || this.poseOf(S.id);
    if (P) this.sitAt(p, S.pose, P, this.find(S.id)?.rec.k, S.seat);
  }
  // Someone (the player, another player, a child) in a seat of a vehicle drawn at P. A child's hips are lower: their pose's
  // height lifts them onto the seat (three/actors.js puts a child's hips KID_REF of an adult's over the pose)
  sitAt(e, pose, P, k, seat) {
    const s = specOf(k).seats[seat] || specOf(k).seats[0], [x, y, h] = pointOf(P, s[0], s[1], s[2]), w = this.game.world, x0 = e.x;
    e.x = wrapX(x); e.y = y;
    if (e === this.game.player && Math.abs(e.x - x0) > HALF) this.game.view3d?.snap?.();   // (across the seam: drawn there at once, as walking: game.js aroundPlanet)
    if (pose) { pose.yaw = P.yaw; pose.h = h - SEAT_HIP * (e.kid ? KID_REF : 1) - (this.game.view3d?.groundY ? this.game.view3d.groundY(w, x, y) : w.surfaceAt(x, y)); }
  }
  // The player's seat for their st (live.js): [vehicle id, seat] or undefined
  netSeat() { const S = this.seat; return S ? [S.id, S.seat] : undefined; }

  // ---------- drawing (three/vehicles3d.js asks each frame) ----------
  // Where each vehicle near is drawn now: [{ id, k, P, dist }]; this player and the others seated in them are put in their seats
  frame(dt) {
    const g = this.game, p = g.player, w = g.world, out = [], shown = this.shown;
    if (this.off || !p || g.scene !== w) { shown.clear(); return out; }
    const now = performance.now();
    for (const { id, rec } of this.list) {
      const dist = Math.hypot(dxOf(rec.x, p.x), rec.y - p.y), R = this.remote.get(id), own = this.driveId === id && this.drive?.ok;
      let P = null;
      if (own) P = this.drive.pose();
      else if (R && g.time - R.at < LIVE_FOR && (rec.by === R.by || !rec.by)) {
        const a = R.track.sample(now, R.p3), b = R.rot.sample(now, R.r3);
        if (a && b) P = { x: wrapX(a[0]), y: a[1], h: a[2], yaw: b[0], pitch: b[1], roll: b[2], v: R.v, steer: R.s };
      }
      if (!P && dist > DRAW_NEAR) continue;
      P ||= this.parkedPose(id, rec);
      const d2 = Math.hypot(dxOf(P.x, p.x), P.y - p.y);
      if (d2 > DRAW_NEAR) continue;
      const was = shown.get(id);
      P.spin = ((was?.spin || 0) + (P.v || 0) / specOf(rec.k).r * Math.min(dt, 0.1)) % (Math.PI * 2);
      shown.set(id, P);
      out.push({ id, k: rec.k, P, dist: d2, dn: own ? this.drive.dents : rec.dn, pc: rec.pc || 0, cc: rec.cc || 0, mud: own ? this.drive.mud : (this.ctlWait.size ? this.ctlOf(id, 'mu') : rec.mu || 0) / 100, mudAt: own ? this.drive.mudAt : minuteMs(this.ctlWait.size ? this.ctlOf(id, 'mw') : rec.mw) });
    }
    for (const id of shown.keys()) if (!out.some(o => o.id === id)) shown.delete(id);
    // The seated: this player, and the others whose st says a seat (their place each frame from the vehicle drawn here)
    const S = this.seat;
    if (S && shown.has(S.id)) this.sitAt(p, S.pose, shown.get(S.id), this.find(S.id)?.rec.k, S.seat);
    if (g.live?.joined) for (const peer of g.live.peers.values()) {
      const e = peer.entity, vs = e?.vseat;
      if (!vs || !shown.has(vs[0]) || vs[1] >= specOf(this.find(vs[0])?.rec.k).seats.length) continue;
      if (!e.pose) e.pose = { kind: 'sit', yaw: 0, h: 0 };
      this.sitAt(e, e.pose, shown.get(vs[0]), this.find(vs[0])?.rec.k, vs[1]);
    }
    // (the children riding in one: family.js gives them their seat, vseat, and their pose)
    if (g.family?.riding) for (const e of g.family.ents.values()) { const vs = e.vseat; if (vs && e.pose && shown.has(vs[0])) this.sitAt(e, e.pose, shown.get(vs[0]), this.find(vs[0])?.rec.k, vs[1]); }
    return out;
  }
  // Where one is now in the logic (the one driven here, another's live one, else parked), or null
  poseOf(id) {
    const g = this.game;
    if (this.driveId === id && this.drive?.cur) return this.drive.cur;
    const sh = this.shown.get(id);
    if (sh) return sh;
    const R = this.remote.get(id);
    if (R && g.time - R.at < LIVE_FOR) { const L = R.last; return { x: L.x, y: L.y, h: L.h, yaw: L.a, pitch: L.p, roll: L.r }; }
    const e = this.find(id);
    return e ? this.parkedPose(id, e.rec) : null;
  }
  // A parked one on its ground: its height and tilt from the ground under its four wheels (looked up once per place)
  // (up on a car lift, workshop.js raised: level, its lift's floor and as far up as the lift has it)
  parkedPose(id, rec) {
    const sig = `${rec.x},${rec.y},${rec.a}`, c = this.parked.get(id), up = this.game.workshop?.raised(id);
    if (up) return { x: rec.x, y: rec.y, a: rec.a, h: up.floor + up.dh, yaw: rec.a, pitch: 0, roll: 0, v: 0, steer: 0 };
    if (c?.sig === sig) return { x: rec.x, y: rec.y, a: rec.a, h: c.h, yaw: rec.a, pitch: c.pitch, roll: c.roll, v: 0, steer: 0 };
    const w = this.game.world, S = specOf(rec.k), a = rec.a || 0, fx = Math.sin(a), fy = Math.cos(a), ux = Math.cos(a), uy = -Math.sin(a);
    const H = (lx, lz) => w.surfaceAt(rec.x + ux * lx + fx * lz, rec.y + uy * lx + fy * lz);
    const fl = H(S.track, S.base), fr = H(-S.track, S.base), rl = H(S.track, -S.base), rr = H(-S.track, -S.base);
    const front = (fl + fr) / 2, back = (rl + rr) / 2, left = (fl + rl) / 2, right = (fr + rr) / 2;
    const pitch = -Math.atan2(front - back, 2 * S.base), roll = Math.atan2(left - right, 2 * S.track), h = (fl + fr + rl + rr) / 4;
    this.parked.set(id, { sig, h, pitch, roll });
    return { x: rec.x, y: rec.y, a, h, yaw: a, pitch, roll, v: 0, steer: 0 };
  }
  // The walls they are for whoever walks (scenes.js collidersNear): a turned box each, the ones near this player
  walls() {
    const g = this.game, w = g.world, p = g.player, out = this.colliders, W = g.workshop;
    out.length = 0;
    if (!p || this.off) { w.vehicleColliders = out; return; }
    for (const { id, rec } of this.list) {
      const P = this.shown.get(id) || (Math.hypot(dxOf(rec.x, p.x), rec.y - p.y) < COLLIDE_NEAR ? this.parkedPose(id, rec) : null);
      if (!P || Math.hypot(dxOf(P.x, p.x), P.y - p.y) > COLLIDE_NEAR) continue;
      if (W?.overHead(id)) continue;   // (up on a car lift over one's head: walked under, workshop.js)
      const S = specOf(rec.k), [x, y] = pointOf({ ...P, pitch: 0, roll: 0, q: null }, 0, 0, S.foot[2]), B = obb(nearX(x, p.x), y, S.foot[0], S.foot[1], P.yaw);
      out.push({ ...bounds(B), obb: B, vehicle: id });
    }
    w.vehicleColliders = out;
    w.vehicleTops = (x, y) => this.tops(x, y);
  }
  // The ones near (x, y) that can be climbed onto (climb.js), as they stand: not one going, nor one up on a lift over one's head
  tops(x, y) {
    const out = [];
    for (const { id, rec } of this.list) {
      if (Math.hypot(dxOf(rec.x, x), rec.y - y) > 12 && !this.shown.has(id)) continue;
      const P = this.poseOf(id);
      if (!P || Math.hypot(dxOf(P.x, x), P.y - y) > 8 || Math.abs(P.v || 0) > 0.4 || this.game.workshop?.overHead(id)) continue;
      out.push({ id, k: rec.k, x: nearX(P.x, x), y: P.y, h: P.h, yaw: P.yaw, pitch: P.pitch || 0, roll: P.roll || 0 });
    }
    return out;
  }

  // Is (x, y) within the footprint of vehicle id where it is now (m metres in)
  inHull(id, x, y, m = 0) {
    const P = this.poseOf(id), r = this.find(id)?.rec;
    if (!P || !r) return false;
    const S = specOf(r.k), [cx, cy] = pointOf({ ...P, pitch: 0, roll: 0, q: null }, 0, 0, S.foot[2]);
    return inside({ obb: obb(cx, cy, S.foot[0], S.foot[1], P.yaw) }, nearX(x, cx), y, m);
  }
  // ---------- what moves round the one driven (drive.js asks) ----------
  movers(self, x, y, r) {
    const g = this.game, out = [], near = (ex, ey) => Math.hypot(dxOf(ex, x), ey - y) < r;
    // (vox, voy: a neighbour or child stepped aside from it, carreact.js: the obstacle where they are drawn; 0 for anybody else)
    const add = (key, e, rad, kind, id, extra) => { const ex = e.x + (e.vox || 0), ey = e.y + (e.voy || 0); if (near(ex, ey)) out.push({ key, x: nearX(ex, x), y: ey, h: g.world.surfaceAt(ex, ey), r: rad, kind, id, ...extra }); };
    if (g.live?.joined) for (const [conn, peer] of g.live.peers) { const e = peer.entity; if (peer.playing && peer.sc === 'world' && e && !e.vseat && !e.boat && !e.aboard && !e.down) add('p:' + peer.id, e, e.mount ? 0.6 : 0.32, 'player', peer.id, { conn }); }
    const W = g.world;
    if (W.nilo && !W.nilo.hidden && !W.nilo.down) add('n:nilo', W.nilo, 0.32, 'npc', 'nilo');
    for (const n of g.neighbors?.people || []) if (!n.hidden && !n.down) add('n:' + n.id, n, 0.32, 'npc', n.id);
    // (not a child riding in a seat; nor one called to this one already inside it: their place may come before their seat, family.js)
    for (const [id, e] of g.family?.ents || []) if (!e.vseat && !(g.family.v?.kids?.find(k => k.id === id)?.car?.[0] === self && this.inHull(self, e.x, e.y))) add('k:' + id, e, 0.28, 'kid', id);
    for (const a of g.ranch?.animals || []) if (!a.inside && !a.rider) add('a:' + a.id, a, 0.5, 'animal', a.id);
    for (const wl of g.wildlife?.list || []) if (wl.id !== undefined) add('w:' + wl.id, wl, 0.5, 'animal', wl.id);
    // (the stagecoaches standing near, coach.js walls: their bodies and their horses)
    (W.coachColliders || []).forEach((c, i) => { const b = c.obb; if (near(b.x, b.y)) out.push({ key: `s:${c.coach}:${i}`, x: nearX(b.x, x), y: b.y, h: W.surfaceAt(b.x, b.y), a: Math.atan2(b.vx, b.vy), box: [b.hx, 1, b.hy, 0], kind: 'coach', id: c.coach }); });
    g.traffic?.movers(x, y, r, out);   // (the cars of a town: traffic.js)
    for (const { id, rec } of this.list) {
      if (id === self) continue;
      const P = this.shown.get(id) || this.parkedPose(id, rec), S = specOf(rec.k);
      if (near(P.x, P.y)) out.push({ key: 'v:' + id, x: nearX(P.x, x), y: P.y, h: P.h, a: P.yaw, box: [S.foot[0], S.height / 2 - 0.2, S.foot[1], S.foot[2]], kind: 'vehicle', id });
    }
    return out;
  }

  // ---------- the network ----------
  // live.js 'w' (the host): the field 'vehicles' of a guest's changes
  arbitrate(peer, k, ops) {
    const g = this.game;
    if (!ops.some(o => o[0] === VEHICLES || o[0] === VEHICLE_BOX)) return null;
    const A = arbitrateVehicles(g.world, peer, k, ops, { op: !!g.live?.isOp?.(peer.id), ours: (o, by) => this.ours(o, by), kept: (id, f) => g.time - (this.ctlAt.get(id + '|' + f) ?? -1e9) < CTL_FRESH, engine: !!peer?.engine });
    this.box.arbitrate(peer, k, A);   // (and what they keep: carbox.js)
    this.dirty = true;
    return A;
  }
  // (a guest) What the host applied, also its own changes coming back: is the wheel still this player's?
  onHostOps(k, ops) {
    this.box.onHostOps(k, ops);
    if (!ops.some(o => o[0] === VEHICLES)) return;
    this.dirty = true;
    const S = this.seat;
    if (!S || S.seat !== 0) return;
    for (const [f, c, v] of ops) if (f === VEHICLES && c === S.id && isMap(v) && v.by === me()) S.confirmed = true;
  }
  // 'vh': where another's game drives one
  heard(conn, peer, m) {
    const g = this.game;
    if (!validVehicleId(m.id) || ![m.x, m.y, m.h, m.a].every(Number.isFinite) || !peer?.id || this.driveId === m.id) return;
    let R = this.remote.get(m.id);
    if (!R || R.by !== peer.id) { R?.eng?.stop({ now: true }); this.remote.set(m.id, R = { by: peer.id, conn, track: new Track({ VMAX: REMOTE_VMAX, SNAP: 8 }), rot: new Track({ VMAX: 1e6, SNAP: 1e6 }), yawU: m.a, x0: m.x, p3: [0, 0, 0], r3: [0, 0, 0] }); }   // (another driver now: the last one's engine voice let go)
    const x = nearX(m.x, R.x0), a = R.yawU + wrapA(m.a - R.yawU);
    R.x0 = x; R.yawU = a;
    R.track.push(x, m.y, m.h, performance.now(), m.ts);
    R.rot.push(a, Number.isFinite(m.p) ? m.p : 0, Number.isFinite(m.r) ? m.r : 0, performance.now(), m.ts);
    R.v = Number.isFinite(m.v) ? Math.max(-REMOTE_VMAX, Math.min(REMOTE_VMAX, m.v)) : 0; R.s = Number.isFinite(m.s) ? m.s : 0; R.at = g.time;
    // (its engine: revs, 0 if it is dead; the throttle; the gear. An older game sends none: guessed from its speed, sound)
    if (R.rpm === 0 && m.e > 0 || R.born === undefined) R.born = g.time;   // (its engine starting now)
    R.rpm = Number.isFinite(m.e) ? Math.max(0, Math.min(7000, m.e)) : undefined; R.th = Number.isFinite(m.th) ? Math.max(0, Math.min(1, m.th)) : undefined; R.g = Number.isInteger(m.g) && Math.abs(m.g) <= 9 ? m.g : undefined;
    R.l = Number.isInteger(m.l) && m.l > 0 ? m.l & LAMP_MOST : 0;   // (its lamps: none from an older game)
    R.last = { x: wrapX(m.x), y: m.y, h: m.h, a: m.a, p: m.p || 0, r: m.r || 0 };
    if (this.decides()) this.lastLive.set(m.id, { x: wrapX(m.x), y: m.y, a: m.a, by: peer.id, at: g.time });
  }
  // 'vhit': another's vehicle hit this player hard: thrown (down.js), along its way
  // Only from whoever this game sees driving that vehicle, fresh, near this player and about that fast: a 'vhit' from
  // anywhere else (a modified game, a late one) throws nobody
  hitBy(conn, peer, m) {
    const g = this.game, p = g.player;
    if (!p || this.seat || !Number.isFinite(m.vx) || !Number.isFinite(m.vy) || !Number.isFinite(m.v) || m.v < KNOCK_V) return;
    const R = validVehicleId(m.id) ? this.remote.get(m.id) : null;
    if (!R || R.by !== peer?.id || g.time - R.at > HIT_FRESH || Math.hypot(dxOf(R.last.x, p.x), R.last.y - p.y) > HIT_NEAR || m.v > Math.abs(R.v) + HIT_SLACK) return;
    const k = Math.min(1, m.v / 20);
    if (g.down?.knock('thrown', { v: [m.vx * 0.55, 2.5 + 3 * k, m.vy * 0.55], s: 2 + 2 * k })) Audio.noiseHit?.(110, 0.25, 0.6);
  }

  // ---------- fuel and repairs, from outside ----------
  // What is in hand for one: 'fuel' (a can of diesel), 'fix' (the hammer), or null
  // 'part': a spare part (carparts.js ITEM_PART: fitted at its bonnet, a tyre at its wheel, workshop.js)
  handTool() { const id = this.game.inv?.held?.id; return id === 'fuel_can' ? 'fuel' : id && ITEMS[id]?.tool === 'hammer' ? 'fix' : PARTS_ON && ITEM_PART[id] && this.game.workshop ? 'part' : id === 'regadera' && this.game.farm ? 'wash' : null; }
  // Where the filler cap is (behind the passenger's door, on the right) or the bonnet, for a pose: { x, y, h }
  spot(P, k, tool) {
    const S = specOf(k), [x, y, h] = tool === 'fuel' ? pointOf(P, -(S.foot[0] + 0.2), 0, S.foot[2] - S.foot[1] * 0.78) : pointOf(P, 0, 0, S.foot[2] + (S.mid ? -1 : 1) * (S.foot[1] + 0.35));
    return { x, y, h };
  }
  // Beside one of its wheels (0 front left, 1 front right, 2 rear left, 3 rear right: drive.js), outside the body
  wheelSpot(P, k, i) {
    const S = specOf(k), [x, y, h] = pointOf(P, (i % 2 ? -1 : 1) * (S.foot[0] + 0.2), 0, i < 2 ? S.base : -S.base);
    return { x, y, h };
  }
  // A spare tyre in hand: it goes at the wheels, not at the bonnet
  tyreInHand(tool) { return tool === 'part' && ITEM_PART[this.game.inv?.held?.id] === 'tyre'; }
  wheelAction(id, i) { return this.game.workshop?.partAction(id, i) || null; }
  // An anvil or a workbench near this player (looked at twice a second at most)
  stationNear() {
    const g = this.game, p = g.player, C = this.stations, now = performance.now();
    if (now - C.t > 500 || Math.hypot(C.x - p.x, C.y - p.y) > 1) {
      C.t = now; C.x = p.x; C.y = p.y; C.near = false;
      C.near = stationAt(g.world, p.x, p.y, BUILD_STATION_REACH);
    }
    return C.near;
  }
  // Why this player cannot fill or repair it now ('' if they can)
  cantService(id, tool) {
    const g = this.game, p = g.player, e = this.find(id);
    if (this.off) return t('vehicle.off');
    if (!p || !e || this.seat || g.gamemode === 'spectator' || g.scene !== g.world || p.mount || p.boat || p.aboard || p.swim || p.down) return t('vehicle.cant');
    if (e.rec.by || this.occupants(id)[0]) return t('vehicle.in_use');
    if (this.waits === id) return t('vehicle.cant');
    const r = e.rec, S = specOf(r.k);
    if (tool === 'fuel') return (r.f ?? S.tank) >= S.tank - FULL_SLACK ? t('vehicle.tank_full') : '';
    const dm = r.dm || 0, floor = this.stationNear() ? 0 : FIELD_FIX;
    if (!dm) return t('vehicle.as_new');
    if (dm <= floor) return t('vehicle.fix_station', { max: Math.round(100 - floor / 10) });
    if (g.carry?.handsBusy?.()) return t('build.why.hands');
    const lack = g.admin ? [] : g.plans?.lacking?.(FIX_COST) || [];
    return lack.length ? t('build.why.lack', { what: matText(lack) }) : '';
  }
  // E at its filler cap (a can in hand) or its bonnet (the hammer)
  serviceAction(id, tool) {
    if (tool === 'wash') return this.washAction(id);
    const e = this.find(id);
    if (!e) return null;
    const why = this.cantService(id, tool), name = this.name(e.rec.k), S = specOf(e.rec.k), l = cl => Math.round(cl / 100);
    const text = tool === 'fuel' ? t('vehicle.refuel', { name, fuel: l(e.rec.f ?? S.tank), tank: l(S.tank) })
      : t(this.game.admin ? 'vehicle.repair_free' : 'vehicle.repair', { name, cond: Math.round(100 - (e.rec.dm || 0) / 10), cost: matText(FIX_COST) });
    return { text: why || text, run: () => (tool === 'fuel' ? this.refuel(id) : this.repair(id)) };
  }
  // With the watering can in hand, at its body: washed, WASH_CAN of the can's water a go, each taking WASH_MU of its mud off and
  // leaving the rest wet (mud.js). As any of its switches (ctl: whoever decides writes it, a guest asks; locked, only its owners)
  washAction(id) {
    const e = this.find(id), F = this.game.farm;
    if (!e || !F) return null;
    const name = this.name(e.rec.k);
    if (!(this.ctlOf(id, 'mu') > 0)) return { text: t('vehicle.wash_clean', { name }), run: () => Audio.blip() };
    return { text: t('vehicle.wash', { name, n: Math.floor(F.can), max: CAN_MAX }), run: () => this.wash(id) };
  }
  wash(id) {
    const g = this.game, F = g.farm, e = this.find(id), p = g.player;
    if (!e || !F) return false;
    if (!(F.can >= WASH_CAN)) { g.gather.float(t('farm.can.empty'), '#ffb0a0'); Audio.error(); return false; }
    const mu = this.ctlOf(id, 'mu'), next = Math.max(0, mu - WASH_MU);
    if (!this.ctl(id, 'mu', next)) { this.say(e.rec.lk ? t('vehicle.locked') : t('vehicle.cant')); return false; }
    if (next) this.ctl(id, 'mw', wetMinute(Date.now()));
    F.can -= WASH_CAN;
    const G = g.gather, P = this.shown.get(id) || this.parkedPose(id, e.rec), dx = dxOf(P.x, p.x), dy = P.y - p.y, d = Math.hypot(dx, dy);
    if (d > 0.3) p.face = { x: dx / d, y: dy / d };
    G.cooldown = GESTURE_DUR.regar; G.swing = 0.25; G.swingItem = 'regadera'; G.swingKind = 'regar'; G.swingDur = GESTURE_DUR.regar;
    G.chips(p.x + dx * 0.5, p.y + dy * 0.5, 'water', 12);
    Audio.noiseHit(700, 0.35, 0.18);
    if (!next) G.float(t('vehicle.washed', { name: this.name(e.rec.k) }), '#a8f0ff');
    return true;
  }
  // A can poured in: all of it that fits (the rest of the can is spilt), for POUR s with the watering can's gesture; then the
  // can is left empty (fuel_can_empty: the smithy fills it again). Moving away, or the can out of the hand, stops it first and
  // nothing is poured. Whoever decides writes it; a guest asks
  refuel(id) {
    const g = this.game, p = g.player, why = this.pour ? t('vehicle.cant') : this.cantService(id, 'fuel');
    if (why) { this.say(why); return false; }
    const e = this.find(id), S = specOf(e.rec.k), add = Math.min(FUEL_CAN_CL, S.tank - (e.rec.f ?? S.tank));
    const s = this.spot(this.shown.get(id) || this.parkedPose(id, e.rec), e.rec.k, 'fuel'), dx = dxOf(s.x, p.x), dy = s.y - p.y, d = Math.hypot(dx, dy);
    if (d > 0.3) p.face = { x: dx / d, y: dy / d };
    this.pour = { id, add, until: g.time + POUR[0] + (POUR[1] - POUR[0]) * Math.max(0, Math.min(1, add / FUEL_CAN_CL)), x: p.x, y: p.y, gest: 0 };
    return true;
  }
  // Each step while pouring: the gesture again as each one ends; stopped if the player moved, let go of the can or it can no
  // longer be filled; poured when its time is up
  pouring() {
    const g = this.game, p = g.player, P = this.pour, G = g.gather;
    if (!p || Math.hypot(dxOf(p.x, P.x), p.y - P.y) > POUR_MOVE || g.inv?.held?.id !== 'fuel_can' || this.cantService(P.id, 'fuel')) { this.pour = null; return; }
    if (g.time >= P.gest) { G.cooldown = GESTURE_DUR.regar; G.swing = 0.25; G.swingItem = 'fuel_can'; G.swingKind = 'regar'; G.swingDur = GESTURE_DUR.regar; P.gest = g.time + GESTURE_DUR.regar; }
    if (g.time < P.until) return;
    this.pour = null;
    this.poured(P.id, P.add);
  }
  // The can's diesel in (paid: the can taken, an empty one given; undone if whoever decides says no)
  poured(id, add) {
    const g = this.game, e = this.find(id), S = specOf(e.rec.k), cost = [['fuel_can', 1]], pays = !g.admin;
    if (pays && !g.build.spend(cost)) { this.say(t('build.why.lack', { what: matText(cost) })); return false; }
    if (pays) g.build.giveBack([['fuel_can_empty', 1]]);
    const done = f => { Audio.plop?.(); g.gather?.float(t('vehicle.refuelled', { l: Math.round(add / 100), fuel: Math.round(f / 100), tank: Math.round(S.tank / 100) }), '#c8f0b0'); };
    return this.service(id, e, 'vehicle_fuel', { cl: add }, r => fuelUp(r, add), done, () => { if (pays) { g.inv.remove('fuel_can_empty', 1); g.build.giveBack(cost); } });
  }
  // A stroke of the hammer: a quarter of the damage and its worst dent (the hammer wears a use, as on a building)
  repair(id) {
    const g = this.game, G = g.gather, why = this.cantService(id, 'fix');
    if (why) { this.say(why); return false; }
    if (G.cooldown > 0) return false;
    const e = this.find(id), floor = this.stationNear() ? 0 : FIELD_FIX, pays = !g.admin, p = g.player;
    if (pays && !g.build.spend(FIX_COST)) { this.say(t('build.why.lack', { what: matText(FIX_COST) })); return false; }
    G.cooldown = 0.6; G.swing = 0.25; G.swingItem = 'hammer';
    const s = this.spot(this.shown.get(id) || this.parkedPose(id, e.rec), e.rec.k, 'fix'), dx = dxOf(s.x, p.x), dy = s.y - p.y, d = Math.hypot(dx, dy);
    if (d > 0.3) p.face = { x: dx / d, y: dy / d };
    G.spend('hammer', g.plans?.slot?.() ?? g.inv.selected);
    Audio.hammer?.();
    const done = dm => g.gather?.float(t('vehicle.repaired', { cond: Math.round(100 - dm / 10) }), '#c8f0b0');
    return this.service(id, e, 'vehicle_fix', { floor }, r => fixUp(r, floor), done, () => pays && g.build.giveBack(FIX_COST));
  }
  // The change, by whoever decides (its record here) or asked for (a guest: a claim in the record's chunk; undone if refused)
  service(id, e, kind, data, change, done, undo) {
    const g = this.game;
    if (this.decides()) {
      const next = copy(this.raw(id));
      if (!change(next)) { undo(); this.say(t('vehicle.missed')); return false; }
      this.write(id, next); this.dirty = true;
      done(kind === 'vehicle_fuel' ? next.f : next.dm);
      return true;
    }
    this.waits = id;
    g.barrow.claim(kind, e.key, { id, ...data }, v => {
      if (this.waits === id) this.waits = null;
      this.dirty = true;
      if (v?.ok) done(kind === 'vehicle_fuel' ? v.f : v.dm); else { undo(); this.say(t('vehicle.missed')); }
    });
    return true;
  }

  // ---------- its parts and switches (dr wn lk lt en rd: world/vehiclerec.js) ----------
  // The value of one now: this player's change while it waits for the word, else the record's (0: absent)
  ctlOf(id, f) { const w = this.ctlWait.get(id + '|' + f); return w && this.game.time - w.at < CONFIRM_WAIT + 4 ? w.v : this.find(id)?.rec[f] || 0; }
  // To its final value v, by this player: shown here at once; whoever runs the world checks and writes it (this game, if it
  // does; else a vehicle_ctl claim, and the record's value back if it is refused). done(ok) when it is known. false: not allowed
  ctl(id, f, v, done = null) {
    const g = this.game, e = this.find(id), val = ctlValue(f, v), key = id + '|' + f;
    if (!e || !CTL_FIELDS.includes(f) || f === 'ab' || (v && !val) || !this.ctlMay(id, e.rec, f, val, me())) { done?.(false); return false; }
    if (this.decides()) {
      const r = this.raw(id), v1 = ctlMerge(r, f, val, this.seat?.id === id ? this.seat.seat : -1);
      if (r && (r[f] || 0) !== v1) { const next = { ...r }; if (v1) next[f] = v1; else delete next[f]; this.ctlAt.set(key, g.time); this.write(id, next); }
      done?.(true);
      return true;
    }
    const n = g.barrow.claim('vehicle_ctl', e.key, { id, what: f, v: val }, ans => { if (this.ctlWait.get(key)?.n === n) this.ctlWait.delete(key); this.dirty = true; done?.(!!ans?.ok); });
    this.ctlWait.set(key, { v: val, n, at: g.time });
    return true;
  }
  // (whoever decides, and a guest before asking) May player pid set it: their seat in it, or standing near it
  ctlMay(id, r, f, v, pid) { const seat = this.seatOf(id, pid); return ctlAllowed(r, f, v, { by: pid, seat, near: seat >= 0 || this.nearIt(id, r, pid), ours: (o, b) => this.ours(o, b) }); }
  // A player's seat in one (this player's, or another's by their st), or -1
  seatOf(id, pid) {
    if (pid === me()) return this.seat?.id === id ? this.seat.seat : -1;
    const L = this.game.live;
    if (L?.joined) for (const peer of L.peers.values()) { const vs = peer.id === pid && peer.playing && peer.sc === 'world' && peer.entity?.vseat; if (vs && vs[0] === id) return vs[1]; }
    return -1;
  }
  // Is a player standing within CTL_NEAR of it (where it is drawn or driven, else its record)
  nearIt(id, r, pid) {
    const g = this.game, P = this.poseOf(id) || r;
    let at = null;
    if (pid === me()) at = g.player && g.scene === g.world ? [g.player.x, g.player.y] : null;
    else if (g.live?.joined) for (const peer of g.live.peers.values()) if (peer.id === pid && peer.sc === 'world') at = Array.isArray(peer.at) ? peer.at : peer.entity ? [peer.entity.x, peer.entity.y] : null;   // (their last st, not where they are drawn)
    return !!at && !!P && Math.hypot(dxOf(P.x, at[0]), P.y - at[1]) < CTL_NEAR;
  }

  // ---------- the game's hooks ----------
  aimables(p, sc, box) {
    if (this.off || this.seat || sc !== this.game.world || !p) return null;
    const out = [], tool = this.handTool(), tyre = this.tyreInHand(tool);
    for (const { id, rec } of this.list) {
      if (Math.hypot(dxOf(rec.x, p.x), rec.y - p.y) > 8) continue;
      const P = this.shown.get(id) || this.parkedPose(id, rec);
      const ds = this.doors(P, rec.k), S = specOf(rec.k), up = this.game.workshop?.raised(id);
      // (up on a car lift: its body where it is, and E at it the work under it, workshop.js; no door, bonnet nor boot reached)
      if (up) { const [cx, cy] = pointOf({ ...P, pitch: 0, roll: 0, q: null }, 0, 0, S.foot[2]); out.push({ kind: 'sys', e: null, box: { ...obb(nearX(cx, p.x), cy, S.foot[0], S.foot[1], P.yaw), y0: up.dh + 0.15, y1: up.dh + (S.height || 1.6) }, act: () => this.game.workshop.raisedAction(id) }); continue; }
      for (const d of ds) if (this.doorSeats(rec.k, d.door).length) out.push({ kind: 'sys', e: null, box: box(nearX(d.x, p.x), d.y, 0.45, 0.45, 0.3, 1.9), act: () => this.doorAction(id, this.doorAimed(P, rec.k, d.door)) });
      // (its tailgate: the boot's lid; its bonnet: opened, or with the hammer in hand the repair; a can of diesel: its filler cap)
      const tl = ds[TAIL];
      if (tl && !this.doorSeats(rec.k, TAIL).length) out.push({ kind: 'sys', e: null, box: box(nearX(tl.x, p.x), tl.y, 0.5, 0.5, 0.4, 1.6), act: () => this.tailAction(id) });   // (tap: the boot, carbox.js; held: the doors' menu)
      const bn = this.spot(P, rec.k, 'fix');
      out.push({ kind: 'sys', e: null, box: box(nearX(bn.x, p.x), bn.y, 0.6, 0.6, 0.4, 1.45), act: () => this.frontAction(id, tool) });
      if (tyre) for (let i = 0; i < 4; i++) { const s = this.wheelSpot(P, rec.k, i); out.push({ kind: 'sys', e: null, box: box(nearX(s.x, p.x), s.y, 0.42, 0.42, 0.02, S.r * 2 + 0.1), act: () => this.wheelAction(id, i) }); }
      if (tool === 'fuel') { const s = this.spot(P, rec.k, tool); out.push({ kind: 'sys', e: null, box: box(nearX(s.x, p.x), s.y, 0.35, 0.35, 0.7, 1.4), act: () => this.serviceAction(id, tool) }); }
      // (the watering can: its whole body, to wash it)
      if (tool === 'wash') { const [cx, cy] = pointOf({ ...P, pitch: 0, roll: 0, q: null }, 0, 0, S.foot[2]); out.push({ kind: 'sys', e: null, box: { ...obb(nearX(cx, p.x), cy, S.foot[0] + 0.05, S.foot[1] + 0.05, P.yaw), y0: 0, y1: S.height || 1.6 }, act: () => this.washAction(id) }); }
      // (the rest of its body: its nearest door, within DOOR_REACH of the player; none so near, the aim goes through to what is beyond)
      const [cx, cy] = pointOf({ ...P, pitch: 0, roll: 0, q: null }, 0, 0, S.foot[2]);
      if (ds.some(d => this.doorSeats(rec.k, d.door).length && Math.hypot(dxOf(d.x, p.x), d.y - p.y) < DOOR_REACH)) out.push({ kind: 'sys', e: null, box: { ...obb(nearX(cx, p.x), cy, S.foot[0], S.foot[1], P.yaw), y0: 0.2, y1: S.height || 1.6 }, act: () => this.nearestDoor(id, p) });
    }
    return out;
  }
  // The door of that side the cursor is on: where the aim's ray meets the car's side (seen at a slant from behind, the rear
  // door's box lies in front of the front one's: the cursor on the front door must not get in behind). No ray: that door
  doorAimed(P, k, door) {
    const ray = this.game.pointer ? this.game.rayNow?.() : null, S = specOf(k);   // (in third person, the door one stands at)
    if (!ray || !P) return door;
    const side = door % 2 ? -1 : 1, c = Math.cos(P.yaw), s = Math.sin(P.yaw);
    const ox = dxOf(ray.o[0], P.x), oz = ray.o[2] - P.y, dlx = ray.d[0] * c - ray.d[2] * s;
    if (Math.abs(dlx) < 1e-4) return door;
    const t = (side * S.foot[0] - (ox * c - oz * s)) / dlx;
    if (!(t > 0)) return door;
    const lz = ox * s + oz * c + (ray.d[0] * s + ray.d[2] * c) * t, [zf, zr] = S.doorZ || [0.25, -0.5];
    const to = lz > (zf + zr) / 2 ? (side > 0 ? 0 : 1) : (side > 0 ? 2 : 3);
    return this.doorSeats(k, to).length ? to : door;
  }
  // E at its tailgate: tapped, the boot (or the big thing in the arms loaded, carbox.js); held, the doors' menu (cardoors.js)
  tailAction(id) { const a = this.box.tailAction(id); return a && { ...a, hold: this.carDoors.holdOf(id, TAIL) }; }
  // E at its bonnet: the repair with the hammer in hand (and its menu held), else open or shut it
  frontAction(id, tool) { const a = tool === 'fix' ? this.serviceAction(id, 'fix') : tool === 'part' ? this.game.workshop?.partAction(id) : null; return a ? { ...a, hold: this.carDoors.holdOf(id, BONNET) } : this.carDoors.partAction(id, BONNET); }
  // Its door nearest to p within DOOR_REACH that gets in somewhere, as E at it (null: none)
  nearestDoor(id, p) {
    const e = this.find(id);
    if (!e) return null;
    let best = null, bd = DOOR_REACH;
    for (const d of this.doors(this.shown.get(id) || this.parkedPose(id, e.rec), e.rec.k)) { const dd = Math.hypot(dxOf(d.x, p.x), d.y - p.y); if (dd < bd && this.doorSeats(e.rec.k, d.door).length) { bd = dd; best = d.door; } }
    return best === null ? null : this.doorAction(id, best);
  }
  // Without a mouse: the nearest door within reach
  // (at a car lift's controls, or by one up on it, not its doors: workshop.js interact, after this)
  interact(p, sc) {
    if (this.off || this.seat || sc !== this.game.world || !p) return null;
    let best = null, bd = DOOR_REACH;
    const tool = this.handTool(), tyre = this.tyreInHand(tool), W = this.game.workshop;
    if (W?.controlHere(p)) return null;
    for (const { id, rec } of this.list) {
      if (Math.hypot(dxOf(rec.x, p.x), rec.y - p.y) > 8 || W?.raised(id)) continue;
      const P = this.shown.get(id) || this.parkedPose(id, rec);
      for (const d of this.doors(P, rec.k)) { const dd = Math.hypot(dxOf(d.x, p.x), d.y - p.y); if (dd < bd && (this.doorSeats(rec.k, d.door).length || d.door === TAIL)) { bd = dd; best = [id, d.door]; } }
      if (tyre) for (let i = 0; i < 4; i++) { if (!flatAt(rec, i)) continue; const s = this.wheelSpot(P, rec.k, i), dd = Math.hypot(dxOf(s.x, p.x), s.y - p.y); if (dd < bd) { bd = dd; best = [id, 'wheel', i]; } }
      else if (tool) { const s = this.spot(P, rec.k, tool), dd = Math.hypot(dxOf(s.x, p.x), s.y - p.y); if (dd < bd) { bd = dd; best = [id, tool]; } }
    }
    if (best?.[1] === 'wheel') return this.wheelAction(best[0], best[2]);
    return best ? (typeof best[1] === 'string' ? (best[1] === 'fix' || best[1] === 'part' ? this.frontAction(...best) : this.serviceAction(...best)) : best[1] === TAIL ? this.tailAction(best[0]) : this.doorAction(...best)) : null;
  }
  hint() {
    const S = this.seat, D = S && this.ownDrive(S.id);
    if (!S) return '';
    if (S.seat !== 0) return { text: t('vehicle.get_out'), key: 'F', key2: 'Shift', text2: t('vehicle.switch_seat'), key3: 'G', text3: t(S.seat <= 1 ? 'vehicle.glovebox' : 'vehicle.boot') };   // (G: what is in reach of this seat, carbox.js)
    if (!D?.ok) return { text: t('vehicle.starting'), key: '' };
    { const L = D.running ? this.game.workshop?.driveHint(D.cur, D.v, D.S, S.id) : ''; if (L) return { text: L, key: '', key2: 'F', text2: t('vehicle.get_out') }; }   // (driving onto a car lift: where to go, workshop.js; stopped, K to start it as ever)
    const off = !D.running && !this.ign.busy && D.fuel > 0;   // (stopped: K starts it, as the first W does)
    if (!DASH_OFF) return off ? { text: t('vehicle.get_out'), key: 'F', key2: 'K', text2: t('vehicle.start') } : { text: t('vehicle.get_out'), key: 'F', ...this.lights.hint() };   // (the speed and the fuel: on the dashboard; at night, L)
    const kmh = Math.round(Math.abs(D.v) * 3.6), l = Math.round(D.fuel / 100);
    return { text: t('vehicle.gauges', { kmh, l }), key: '', key2: 'F', text2: t('vehicle.get_out') };
  }
  // Saving while driving: where it is goes in its record (whoever decides)
  save() {
    const D = this.drive, id = this.driveId;
    if (!D?.ok || !this.decides()) return;
    const r = this.raw(id);
    if (r && r.by === me()) this.write(id, stamp(r, D));
  }
  onMode(gm) { if (this.seat && gm === 'spectator') this.getOut(true); }
  onDeath() { if (this.seat) this.getOut(true); }
  onEnd() { if (this.seat) this.getOut(true, { now: true }); if (this.drive) this.stopDrive(); }
}

// Is (x, y) inside a 2D collider (physics.js shapes), m metres in?
function inside(c, x, y, m = 0) {
  if (c.obb) { const B = c.obb, dx = x - B.x, dy = y - B.y; return Math.abs(dx * B.ux + dy * B.uy) < B.hx + m && Math.abs(dx * B.vx + dy * B.vy) < B.hy + m; }
  if (c.rx) return Math.hypot((x - c.x) / (c.rx + m), (y - c.y) / (c.ry + m)) < 1;
  if (c.r !== undefined) return Math.hypot(x - c.x, y - c.y) < c.r + m;
  return c.x0 !== undefined && x > c.x0 - m && x < c.x1 + m && y > c.y0 - m && y < c.y1 + m;
}
