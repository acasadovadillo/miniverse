// The mechanic's workshop (ROADMAP FASE 6 «Taller mecánico»; ?averias=0, opciones.js: none, the hammer at the bonnet as before).
// The parts' faults are carparts.js's (the engine's wear, flat tyres, broken lamps); here they are mended:
//   - The two-post lift (car_lift; its model three/garage3d.js, what of it moves three/lift3d.js): a vehicle is driven in
//     between its posts, along the lane painted on the floor (while driving near one, the hint at the bottom says where to go:
//     driveHint). Its control box is on the right post's power unit: standing at it, E held raises it and X held lowers it, as
//     long as they are held (input.js keys.holdE / holdX), at UP_V and DOWN_V, stopping by itself at the top (H_MAX, or less
//     if the roof would touch the stop bar under the beam) and at the bottom. Raised from the bottom with a vehicle standing
//     centred between the posts (CENTRED; nobody in it), the arms swing in under its sills and, once the pads touch them
//     (its gap), it goes up with them; off-centre, it is not taken up and the player is told which way it is off. The lift's
//     height and the vehicle on its arms live in its chunk (d.lift["tx,ty"] = [cm, id]; absent: down, empty), written while
//     it moves (SEND_EVERY) and when it stops, so everybody sees it and it stays as it was left; each game draws it easing to
//     that height. A vehicle up on one is drawn there (vehicles.js parkedPose: raised), nobody gets into it (lockedUp), and
//     high enough (UNDER) one walks under it (no wall for whoever walks: overHead) and works there: E under it, the jobs
//     done by one's own hands with the spanners in the bag (an engine overhaul, a flat tyre, the upgrades of carparts.js
//     TUNE), for the parts and materials alone (the engine and the upgrades only with a tool bench near). It is never let
//     down onto somebody under it, nor taken down while it is up (game.js pickUp: liftUpWhy); taken down, its record goes
//     with it (forget). Nothing goes up with a vehicle in the arms' way that it cannot take (carOn: somebody in it, off-centre).
//   - By hand elsewhere: a spare part in hand (a spare tyre, a lamp unit, a set of engine parts: sold by Bruno at the smithy, or
//     made at an anvil) and E at the vehicle's bonnet, or the spare tyre at the flat wheel itself (nobody in it), with the
//     spanners (wrench) in the bag. A tyre and a lamp are changed anywhere (at the roadside, as anybody does); the engine only
//     overhauled at a workshop: the vehicle on a lift (onLane) with a tool bench (tool_bench) within BENCH_NEAR of the lift.
//   - By the mechanic: E at the tool bench with a vehicle on the lift beside it, Bruno's menu: he mends all of it, parts,
//     bodywork and dents, for his price (carparts.js mechanicPrice), fits the upgrades for their materials and his coins, or
//     paints it (PAINTS, PAINT_JOB), paid from the player's own money. Upgrades and paint only to one's own (or one's couple's).
//   - The bodywork (dm, dn) is still the hammer's at the bonnet (vehicles.js repair), as before.
// The lift and the bench are built with B › Outside at an anvil (buildables.js, recipes.js), as any furniture, so every workshop
// in the world is one a player built. Whoever runs the world mends the record (alone, the host, the world server); a guest asks
// with a claim (vehicle_part, vehicle_mechanic, vehicle_tune), checked there from the vehicle's place, and is paid back (the
// part) or pays (the mechanic) when the answer comes. Nothing of the player's save changes but the parts and coins.
// Each frame only the lifts near are looked at (their list looked for again every LOOK_EVERY s, or when the world changed),
// with no allocation; none near, nothing. Near: those round the player (NEAR_R), and farther, from the chunks' own records
// (looked through every FAR_EVERY s: lookFar), those within ARMS_R, and the raised ones within FAR_R, as far as parked
// vehicles are drawn (vehicles.js DRAW_NEAR), so a vehicle up on one is seen up there from as far as it is seen at all. Also, the smoke of a worn engine (carparts.js smokes) for three/fx.js.
import { t } from './i18n.js';
import { Audio } from './audio.js';
import { CLAIMS } from './claims.js';
import { garageBy } from './citytrades.js';
import { matText } from './build.js';
import { specOf } from './drive.js';
import { pointOf } from './vehicles.js';
import { keys } from './input.js';
import { VEHICLES, validVehicleId } from './world/vehiclerec.js';
import { nearX, dxOf, wrapIndex } from './world/planet.js';
import { sideOf, dirOf } from './world/fit.js';
import { CHUNK } from './world/gen.js';
import { LIFT, PAD0 } from './three/garage3d.js';
import { hud } from './ui/hud.js';
import { PARTS_ON, ITEM_PART, PART_ITEM, needsFix, flatAt, flats, fixPart, fixAll, mechanicPrice, smokes, partsOf, ENGINE_MOST, TUNE, TUNES, tuned, fitTune, PAINTS, PAINT_JOB } from './carparts.js';

export const LIFT_ID = 'car_lift', BENCH_ID = 'tool_bench', WRENCH = 'wrench';
export const LIFT_FIELD = 'lift';   // (the chunk's field: the lift's tile → [cm its carriages are up, the vehicle on its arms])
const BENCH_NEAR = 8;      // m from the bench to the lift: one workshop
const FIT_S = 1.2;         // s a part takes to fit (the use key does nothing else meanwhile); under the car, the jobs UNDER_S
const UNDER_S = 2.5;
// Where a vehicle stands on the lift, in the lift's frame (m across, m along, and its heading off the lane): ON, on it (the
// bench and the engine count it as at the workshop); CENTRED, the arms can take it up (they reach out and in that much)
const ON = { u: 0.7, v: 1.5, s: Math.sin(25 * Math.PI / 180) }, CENTRED = { u: 0.35, v: 0.75, s: Math.sin(12 * Math.PI / 180) };
const H_MAX = 1.85;        // m the carriages go up: the pads' top at PAD0 + this (some 2.1 m: a car's underside over one's head)
const UP_V = 0.18, DOWN_V = 0.24;   // m/s (some 10 s from the floor to the top)
const UNDER = 1.45;        // m a vehicle is up from which one walks under it and works there
const ROOF_GAP = 0.06;     // m left between a roof and the stop bar under the beam
const CONTROL_REACH = 1.3; // m from the control box
const NEAR_R = 30, LOOK_EVERY = 2, LOOK_MOVED = 6;   // the lifts looked at each frame: this near, looked for again every 2 s or 6 m
const ARMS_R = 90, FAR_R = 170, FAR_EVERY = 3, FAR_MOVED = 24, MAX_LIFTS = 10;   // … and farther (lookFar): down ones this near (their arms drawn), raised ones this
const HINT_V = 4;          // m/s: driving slower than this near a lift, the hint says where to go
const HINT_S = Math.sin(35 * Math.PI / 180);   // … heading along its lane within this
const SEND_EVERY = 0.5;    // s: the height written while it moves
const HINT_R = 7;          // m: driving this near a lift's middle, the hint says where to go
const CLICK = 0.25;        // m between two clacks of the safety locks going up
const HUM = 0.35;          // s between two hums of the pump
const SWING_V = 1.25;      // the arms swung in (or folded back) a second: E held at the bottom swings them in first, then it goes up
const ARM_REACH = LIFT.pivotZ + LIFT.fold + 0.3;   // m along the lane the arms reach, swung in: a vehicle's body within it is in their way
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const recIn = (d, id) => (validVehicleId(id) && isMap(d?.[VEHICLES]) && Object.prototype.hasOwnProperty.call(d[VEHICLES], id) ? d[VEHICLES][id] : null);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
// (x, y) and a heading a in a lift o's frame: out[0] across (+ to the power unit's side), out[1] along, out[2] sin and out[3]
// cos of the heading off the lane
function local(o, x, y, a, out) {
  // (sideOf, dirOf of its yaw, worked out here: no arrays, each frame)
  const A = o.yaw ?? 0, c = Math.cos(A), s = Math.sin(A), dx = dxOf(x, o.x), dy = y - o.y;
  out[0] = dx * c - dy * s; out[1] = dx * s + dy * c; out[2] = Math.sin(a - A); out[3] = Math.cos(a - A);
  return out;
}
const fits = (q, T) => Math.abs(q[0]) < T.u && Math.abs(q[1]) < T.v && Math.abs(q[2]) < T.s;
const Q = [0, 0, 0, 0];
// Is (x, y) in a lift's lane, where a vehicle standing is on it?
function onLane(o, x, y) { local(o, x, y, o.yaw ?? 0, Q); return Math.abs(Q[0]) < ON.u && Math.abs(Q[1]) < ON.v; }
// A vehicle's sills: the pads' top reaches them gap m up (its underside some r of a wheel over the floor); then it goes up
const sillOf = S => S.r * 0.9 + 0.02;
const gapOf = S => Math.max(0, sillOf(S) - PAD0);
// The most it goes up on the lift before its roof touches the stop bar
const roofOf = S => Math.max(0, LIFT.beam - 0.04 - ROOF_GAP - (S.height || 1.6));
// Too wide to go in between its posts, or too tall to go up far enough to walk under it
const tooBig = S => S.foot[0] > LIFT.x - LIFT.post - 0.08 || roofOf(S) < UNDER;
// Does a chunk's placed things have a lift among them? (lookFar, no allocation)
function hasLift(pl) {
  for (const k in pl) { const v = pl[k]; if (typeof v === 'string' && v.startsWith(LIFT_ID) && (v.length === LIFT_ID.length || v[LIFT_ID.length] === '@')) return true; }
  return false;
}

// A lift with a tool bench near it, under a vehicle standing at (x, y): the lift (null: none)
export function workshopAt(w, x, y) {
  if (!w?.placedNear || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const L of w.placedNear(x, y, ON.v + LIFT.x + 1)) {
    if (L.placed !== LIFT_ID || L.upper || !onLane(L, x, y)) continue;
    if (w.placedNear(L.x, L.y, BENCH_NEAR).some(o => o.placed === BENCH_ID)) return L;
  }
  return null;
}

// (whoever decides: a guest's part fitted, the engine only at a workshop; the mechanic's job, only at one)
CLAIMS.vehicle_part = (g, c, d, k, extra) => {
  const r = recIn(d, c.id), part = String(c.part);
  if (!r || !PART_ITEM[part] || (part === 'engine' && !workshopAt(g.world, r.x, r.y))) return false;
  const ok = fixPart(r, part, c.wheel);   // (wheel: the tyre's, 0-3; none from an older game: the first flat one)
  if (ok) g.vehicles?.touched();
  return ok;
};
CLAIMS.vehicle_mechanic = (g, c, d, k, extra) => {
  const r = recIn(d, c.id);
  if (!r || !(workshopAt(g.world, r.x, r.y) || garageBy(r.x, r.y))) return false;
  extra.n = mechanicPrice(r);
  const ok = fixAll(r);
  if (ok) g.vehicles?.touched();
  return ok;
};

CLAIMS.vehicle_tune = (g, c, d, k, extra) => {
  const r = recIn(d, c.id);
  if (!r || !workshopAt(g.world, r.x, r.y) || (g.vehicles && !g.vehicles.ours(r.o, c.by))) return false;
  const ok = fitTune(r, String(c.what), c.v | 0);
  if (ok) g.vehicles?.touched();
  return ok;
};

export class Workshop {
  constructor(game) {
    this.game = game;
    this.off = !PARTS_ON;
    this.puffs = [];   // (smoke(): the bonnets smoking this frame, scene coordinates; reused)
    this.pool = [];
    this.lifts = new Map();   // the lifts seen: 'tx,ty' → { o, k, ck, h, dh, car, gap, top, floor, arms[8], ver, seen }
    this.near = [];           // those within NEAR_R now (three/lift3d.js draws them)
    this.byCar = new Map();   // vehicle id → the lift it is up on (dh > 0)
    this.look = { t: Infinity, x: NaN, y: NaN, touches: -1, w: null };
    this.far = [];            // the lifts in the chunks round, farther (lookFar), looked for again every FAR_EVERY s
    this.farLook = { t: Infinity, x: NaN, y: NaN, touches: -1 };
    this.leftId = null; this.leftK = '';   // the vehicle last taken up on a lift, and that lift: no hint for it until it has left
    this.motor = null;        // this player working a lift: { L, dir, send, click, hum }
    this.q = [0, 0, 0, 0]; this.c = [0, 0];
  }
  reset() { this.lifts.clear(); this.near.length = 0; this.far.length = 0; this.byCar.clear(); this.motor = null; this.look.t = Infinity; this.look.w = null; this.farLook.t = Infinity; this.leftId = null; }
  pays() { return !this.game.admin; }

  // ---------- the lifts near, each frame ----------
  update(dt) {
    const g = this.game, w = g.world, p = g.player, near = this.near;
    if (this.off || !w || !p || g.scene !== w || !w.placedNear) { if (near.length) { near.length = 0; this.byCar.clear(); } this.motor = null; return; }
    const K = this.look;
    this.farLook.t += dt;
    if ((K.t += dt) >= LOOK_EVERY || K.w !== w || K.touches !== w.touches || !(Math.hypot(dxOf(p.x, K.x), p.y - K.y) < LOOK_MOVED)) this.lookAround(w, p);
    if (!near.length) { if (this.byCar.size) this.byCar.clear(); this.motor = null; return; }
    this.byCar.clear();
    if (this.motor) this.drive(dt);
    for (const L of near) this.step(L, dt);
  }
  lookAround(w, p) {
    const K = this.look, F = this.farLook, near = this.near;
    K.t = 0; K.x = p.x; K.y = p.y; K.touches = w.touches;
    if (K.w !== w) { this.lifts.clear(); K.w = w; F.t = Infinity; }
    if (F.t >= FAR_EVERY || F.touches !== w.touches || !(Math.hypot(dxOf(p.x, F.x), p.y - F.y) < FAR_MOVED)) this.lookFar(w, p);
    near.length = 0;
    for (const o of w.placedNear(p.x, p.y, NEAR_R)) this.track(w, o);
    for (const o of this.far) {
      if (near.length >= MAX_LIFTS) break;
      const d = Math.hypot(dxOf(o.x, p.x), o.y - p.y);
      if (d < ARMS_R || (d < FAR_R && this.storedAt(w, o.tile))) this.track(w, o);
    }
    if (this.motor && !near.includes(this.motor.L)) this.motor = null;
  }
  // (lookAround) A lift among those looked at each frame
  track(w, o) {
    const near = this.near;
    if (o.placed !== LIFT_ID || o.upper || !o.tile || near.length >= MAX_LIFTS) return;
    const k = `${o.tile[0]},${o.tile[1]}`;
    for (const N of near) if (N.k === k) return;
    let L = this.lifts.get(k);
    if (!L) { L = { o, k, ck: '', h: -1, dh: 0, car: null, gap: 0, top: H_MAX, floor: 0, swing: 0, arms: [0, 0, 0, 0, 0, 0, 0, 0], ver: 0 }; this.lifts.set(k, L); }
    L.o = o; L.ck = `${wrapIndex(Math.floor(o.tile[0] / CHUNK), CHUNK)},${Math.floor(o.tile[1] / CHUNK)}`; L.floor = w.surfaceAt(o.x, o.y);
    near.push(L);
  }
  // The lifts in the chunks round the player, farther than placedNear looks: from the chunks' records, those with a lift
  // placed within ARMS_R and those with a raised one (their 'lift' field) within FAR_R; only those chunks' contents made
  lookFar(w, p) {
    const F = this.farLook, out = this.far, cx0 = Math.floor(p.x / CHUNK), cy0 = Math.floor(p.y / CHUNK), n = Math.ceil(FAR_R / CHUNK), m = Math.ceil(ARMS_R / CHUNK);
    F.t = 0; F.x = p.x; F.y = p.y; F.touches = w.touches;
    out.length = 0;
    if (!w.deltas || !w.contentFor) return;
    for (let cy = cy0 - n; cy <= cy0 + n; cy++) for (let cx = cx0 - n; cx <= cx0 + n; cx++) {
      const own = wrapIndex(cx, CHUNK), d = w.deltas.get(`${own},${cy}`);
      if (!d?.placed) continue;
      const lifted = isMap(d[LIFT_FIELD]) && Object.keys(d[LIFT_FIELD]).length > 0;
      if (!lifted && (Math.abs(cx - cx0) > m || Math.abs(cy - cy0) > m)) continue;
      if (!hasLift(d.placed)) continue;
      for (const o of w.contentFor(own, cy).objects) if (o.placed === LIFT_ID && !o.upper && o.tile) out.push(o);
    }
  }
  // Is the lift on that tile up, by its chunk's record?
  storedAt(w, tile) {
    const v = w.deltas?.get(`${wrapIndex(Math.floor(tile[0] / CHUNK), CHUNK)},${Math.floor(tile[1] / CHUNK)}`)?.[LIFT_FIELD]?.[`${tile[0]},${tile[1]}`];
    return Array.isArray(v) && v[0] > 0;
  }
  // (game.js pickUp) Why that lift may not be taken down or moved now ('' if it may): not while it is up
  liftUpWhy(o) {
    const w = this.game.world;
    if (o?.placed !== LIFT_ID || !o.tile || !w) return '';
    const L = this.lifts.get(`${o.tile[0]},${o.tile[1]}`);
    return (L && L.h > 0.005) || this.storedAt(w, o.tile) ? t('workshop.lower_before_remove') : '';
  }
  // (game.js pickUp) A lift taken down: what its chunk kept of it goes with it, so another built there starts down and empty
  forget(tile) {
    const w = this.game.world;
    if (!w || !tile) return;
    const k = `${tile[0]},${tile[1]}`, cx = Math.floor(tile[0] / CHUNK), cy = Math.floor(tile[1] / CHUNK), d = w.deltas?.get(`${wrapIndex(cx, CHUNK)},${cy}`);
    if (this.motor?.L.k === k) this.motor = null;
    this.lifts.delete(k);
    if (!isMap(d?.[LIFT_FIELD]) || !(k in d[LIFT_FIELD])) return;
    delete d[LIFT_FIELD][k];
    if (!Object.keys(d[LIFT_FIELD]).length) delete d[LIFT_FIELD];
    w.note(cx, cy);
  }
  // Its state in the chunk: the height (m) and the vehicle on its arms ('' none)
  stored(L) {
    const v = this.game.world.deltas.get(L.ck)?.[LIFT_FIELD]?.[L.k];
    return Array.isArray(v) && Number.isFinite(v[0]) ? v : null;
  }
  write(L, final = false) {
    const g = this.game, w = g.world, [tx, ty] = L.o.tile, d = w.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true), cm = Math.round(L.h * 100);
    if (cm <= 0) { if (d[LIFT_FIELD]) { delete d[LIFT_FIELD][L.k]; if (!Object.keys(d[LIFT_FIELD]).length) delete d[LIFT_FIELD]; } }
    else (d[LIFT_FIELD] ||= {})[L.k] = L.car ? [cm, L.car] : [cm];
    w.note(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK));
    if (final) g.onSave?.();
  }
  step(L, dt) {
    const g = this.game, V = g.vehicles, st = this.stored(L), want = st ? clamp(st[0] / 100, 0, H_MAX) : 0;
    if (L.h < 0) L.h = want;   // (first seen: where it is)
    if (this.motor?.L !== L) {
      L.car = st && typeof st[1] === 'string' ? st[1] : null;
      if (L.h !== want) { const s = (want > L.h ? UP_V : DOWN_V) * dt; L.h = Math.abs(want - L.h) <= s ? want : L.h + Math.sign(want - L.h) * s; L.ver++; }
    }
    // (the arms: in under it while it is up, swung in by the motor at the bottom, else folded back along the posts)
    const up = this.motor?.L === L && this.motor.dir > 0, sw = L.h > 0.001 ? 1 : up ? L.swing : Math.max(0, L.swing - SWING_V * dt);
    if (sw !== L.swing) { L.swing = sw; L.ver++; }
    // (the vehicle on its arms: still there and standing on it; its gap and how far it may go up)
    const e = L.car && V && !V.off ? V.find(L.car) : null, r = e?.rec;
    if (!r || r.by || !onLane(L.o, r.x, r.y)) { if (L.dh) L.ver++; L.dh = 0; this.armsTo(L, null); return; }
    const S = specOf(r.k);
    L.gap = gapOf(S); L.top = Math.min(H_MAX, L.gap + roofOf(S));
    const dh = clamp(L.h - L.gap, 0, roofOf(S));
    if (dh !== L.dh) { L.dh = dh; L.ver++; }
    if (dh > 0) this.byCar.set(L.car, L);
    this.armsTo(L, r, S);
  }
  // The four arms (left post rear, left front, right rear, right front): where each points (rad, from +z towards +x) and
  // how far it reaches out, swung (L.swing) from folded along its post to under the vehicle's sills, before it goes up
  armsTo(L, r, S = null) {
    const A = L.arms, k = L.swing, q = this.q;
    if (r) local(L.o, r.x, r.y, r.a || 0, q);
    for (let i = 0; i < 4; i++) {
      const s = i < 2 ? -1 : 1, e = i % 2 ? 1 : -1, px = s * LIFT.pivotX, pz = e * LIFT.pivotZ;
      let jx = s * 0.62, jz = e * 1.0;   // (with nothing on it: a little in, as left by whoever used it last)
      if (r) {
        // (its jacking points under the sills, on the side and end of this arm, in the lift's frame)
        const lx = (S.foot[0] - 0.22) * (s * (q[3] >= 0 ? 1 : -1)), lz = S.base * 0.72 * e * (q[3] >= 0 ? 1 : -1);
        jx = q[0] + lx * q[3] + lz * q[2]; jz = q[1] - lx * q[2] + lz * q[3];
      }
      const ax = (jx - px) * k, az = e * LIFT.fold * (1 - k) + (jz - pz) * k;
      const ang = Math.atan2(ax, az), len = Math.max(0.5, Math.hypot(ax, az));
      if (Math.abs(A[i * 2] - ang) > 1e-4 || Math.abs(A[i * 2 + 1] - len) > 1e-4) { A[i * 2] = ang; A[i * 2 + 1] = len; L.ver++; }
    }
  }

  // ---------- working it ----------
  // The lift o's entry (null: not near)
  liftOf(o) { for (const L of this.near) if (L.o === o || (o.tile && L.o.tile[0] === o.tile[0] && L.o.tile[1] === o.tile[1])) return L; return null; }
  // The control box's spot, where the player stands to work it: [x, y]
  controlSpot(L, out = this.c) {
    const o = L.o, A = o.yaw ?? 0, c = Math.cos(A), s = Math.sin(A), cx = LIFT.control[0], cz = LIFT.control[2];
    out[0] = o.x + c * cx + s * cz; out[1] = o.y - s * cx + c * cz;
    return out;
  }
  atControl(L, p = this.game.player) { const c = this.controlSpot(L); return !!p && Math.hypot(dxOf(p.x, c[0]), p.y - c[1]) < CONTROL_REACH; }
  // The lift whose controls this player stands at (null)
  controlHere(p = this.game.player) { if (this.off || !p) return null; for (const L of this.near) if (this.atControl(L, p)) return L; return null; }
  // Why this player may not work it now ('' if they may): somebody else's plot, as a garage's door
  cantWork(L) {
    const g = this.game, p = g.player;
    if (!p || g.gamemode === 'spectator' || p.mount || p.boat || p.swim || p.down || g.vehicles?.seat) return t('vehicle.cant');
    return g.lots?.why?.(L.o.tile[0], L.o.tile[1]) || '';
  }
  // E at its control box: raise it, held; X held, lower it
  controlAction(L) {
    const at = Math.round((L.h + PAD0) * 100) / 100, top = L.car ? L.top : H_MAX;
    const up = L.h >= top - 0.005 ? t('workshop.lift_top') : `${t('workshop.raise')} ${t('prompt.hold')}`;
    const down = L.h <= 0.005 ? null : { text: `${t('workshop.lower')} ${t('prompt.hold')}`, run: () => this.press(L, -1) };
    return { text: L.h > 0.005 ? `${up} · ${t('workshop.lift_at', { m: at.toFixed(1) })}` : up, run: () => this.press(L, 1), alt: down };
  }
  // What a lift does at E where it is aimed at (game.js placedAction): its controls, standing at them; else what it is
  liftAction(o, pick) {
    const L = this.off ? null : this.liftOf(o);
    if (L && this.atControl(L)) { const a = this.controlAction(L); if (!a.alt && pick) a.alt = pick; return a; }
    return { text: t('workshop.lift_info'), run: () => Audio.blip?.(), alt: pick };
  }
  // Pressed: E (dir 1) or X (dir -1). Going up from the floor, it takes the vehicle standing centred on it
  press(L, dir) {
    const g = this.game, V = g.vehicles;
    const why = this.cantWork(L);
    if (why) { V?.say(why); return false; }
    if (dir > 0 && L.h < 0.005) {
      // (any vehicle in the arms' way: somebody in it, or off its middle, and it does not go up, with its arms through it)
      const e = this.carOn(L);
      L.car = null;
      if (e) {
        if (e.rec.by || V.occupants(e.id)[0]) { V.say(t('vehicle.in_use')); return false; }
        const q = local(L.o, e.rec.x, e.rec.y, e.rec.a || 0, this.q);
        if (!fits(q, CENTRED)) { V.say(this.offBy(q, e.rec.a || 0, L)); return false; }
        const S = specOf(e.rec.k);
        L.car = e.id; L.gap = gapOf(S); L.top = Math.min(H_MAX, L.gap + roofOf(S));
        this.leftId = e.id; this.leftK = L.k;
      }
    }
    const top = L.car ? L.top : H_MAX;
    if (dir > 0 && L.h >= top - 0.005) { V?.say(t(L.car && L.top < H_MAX ? 'workshop.roof' : 'workshop.lift_top'), false); return false; }
    if (dir < 0 && L.h <= 0.005) return false;
    this.motor = { L, dir, send: 0, click: L.h, hum: 0 };
    { const p = g.player, o = L.o, A = o.yaw ?? 0, [ux, uy] = sideOf(A), u = LIFT.unit[1], x = o.x + ux * u, y = o.y + uy * u, dx = dxOf(x, p.x), dy = y - p.y, d = Math.hypot(dx, dy); if (d > 0.2) p.face = { x: dx / d, y: dy / d }; }   // (facing the box)
    Audio.rumble?.(true, 0.7);
    return true;
  }
  // (each step, while E or X is held at its controls)
  drive(dt) {
    const g = this.game, M = this.motor, L = M.L, held = M.dir > 0 ? keys.holdE : keys.holdX;
    if (!held || g.busy || hud.dialogOpen || g.mode !== 'play' || !this.atControl(L) || this.cantWork(L)) return this.stop();
    const top = L.car ? L.top : H_MAX;
    if ((M.hum += dt) >= HUM) { M.hum = 0; Audio.rumble?.(false, 0.5); }
    if (M.dir > 0 && L.swing < 1) { L.swing = Math.min(1, L.swing + SWING_V * dt); L.ver++; return; }   // (first the arms in under it)
    let h = L.h + M.dir * (M.dir > 0 ? UP_V : DOWN_V) * dt, end = '';
    if (M.dir > 0 && h >= top) { h = top; end = L.car && L.top < H_MAX ? 'workshop.roof' : 'workshop.lift_top'; }
    if (M.dir < 0) {
      // (never down onto somebody under the vehicle)
      if (L.car && L.h - L.gap > UNDER - 0.3 && h - L.gap <= UNDER && this.someoneUnder(L.car)) { h = L.h; end = 'workshop.someone_under'; }
      else if (h <= 0) { h = 0; end = 'workshop.lift_down'; }
    }
    if (h !== L.h) { L.h = h; L.ver++; }
    if (M.dir > 0 && L.h - M.click >= CLICK) { M.click = L.h; Audio.clink?.(); }
    if ((M.send += dt) >= SEND_EVERY) { M.send = 0; this.write(L); }
    if (end) { this.stop(); g.vehicles?.say(t(end), end === 'workshop.someone_under'); }
  }
  stop() {
    const M = this.motor;
    if (!M) return;
    this.motor = null;
    if (M.L.h <= 0.005) { M.L.h = 0; M.L.car = null; }
    this.write(M.L, true);
    Audio.place?.();
  }
  // Somebody standing under that vehicle: this player, another, a child, a neighbour
  someoneUnder(id) {
    const g = this.game, V = g.vehicles, at = (x, y) => V.inHull(id, x, y, 0.15), p = g.player;
    if (p && at(p.x, p.y)) return true;
    if (g.live?.joined) for (const peer of g.live.peers.values()) { const e = peer.entity; if (e && peer.sc === 'world' && at(e.x, e.y)) return true; }
    for (const e of g.family?.ents?.values?.() || []) if (at(e.x, e.y)) return true;
    for (const n of g.neighbors?.people || []) if (!n.hidden && at(n.x, n.y)) return true;
    return false;
  }
  // Which way a vehicle on the lift is off its middle, in the driver's words (q: local's, a its heading)
  offBy(q, a, L) {
    if (Math.abs(q[2]) >= CENTRED.s) return t('workshop.off.straight');
    // (along: forwards for the car is the lane's way it faces; across: its left, sideOf its heading)
    const fwd = q[3] >= 0 ? -q[1] : q[1], o = L.o, A = o.yaw ?? 0, [lx, ly] = sideOf(a), [ux, uy] = sideOf(A), [vx, vy] = dirOf(A);
    const left = (q[0] * ux + q[1] * vx) * lx + (q[0] * uy + q[1] * vy) * ly;
    if (Math.abs(q[0]) >= CENTRED.u) return t(left > 0 ? 'workshop.off.left' : 'workshop.off.right');
    return t(fwd > 0 ? 'workshop.off.forward' : 'workshop.off.back', { m: Math.abs(fwd).toFixed(1) });
  }
  // The vehicle in the lift's way ({ id, key, rec }; null: none): any whose body is between its posts, within the arms'
  // reach along it (ARM_REACH), whether somebody is in it or not; one in use or off its middle before one standing centred,
  // so that the lift never goes up empty with its arms through a vehicle
  carOn(L) {
    const V = this.game.vehicles, q = this.q, inner = LIFT.x - LIFT.post;
    if (!V || V.off) return null;
    let ok = null;
    for (const e of V.list) {
      const r = e.rec;
      if (Math.abs(dxOf(r.x, L.o.x)) > 8 || Math.abs(r.y - L.o.y) > 8) continue;
      const P = r.by ? V.poseOf(e.id) : null, x = P ? P.x : r.x, y = P ? P.y : r.y, a = P ? (P.yaw ?? P.a ?? 0) : r.a || 0, S = specOf(r.k);
      local(L.o, x, y, a, q);
      // (its body's middle, foot[2] ahead of where it stands, and its half sizes across and along the lane)
      const cu = q[0] + S.foot[2] * q[2], cv = q[1] + S.foot[2] * q[3], ac = Math.abs(q[3]), as = Math.abs(q[2]);
      if (Math.abs(cu) >= inner + ac * S.foot[0] + as * S.foot[1] || Math.abs(cv) >= ARM_REACH + as * S.foot[0] + ac * S.foot[1]) continue;
      if (r.by || V.occupants(e.id)[0] || !fits(q, CENTRED)) return e;
      ok ||= e;
    }
    return ok;
  }
  // (vehicles.js) The lift a vehicle is up on (its dh, how far up, and floor, the floor's height), or null
  raised(id) { return this.byCar.size ? this.byCar.get(id) || null : null; }
  // … so high one walks under it
  overHead(id) { const L = this.raised(id); return !!L && L.dh >= UNDER; }
  // Why nobody gets into it now ('' if they may): up on a lift
  lockedUp(id) { return this.raised(id) ? t('workshop.lower_first') : ''; }
  // Standing under it, high enough: E works there
  underHere(id, p = this.game.player) { return !!p && this.overHead(id) && this.game.vehicles.inHull(id, p.x, p.y, -0.05); }
  // E aimed at a vehicle up on a lift (vehicles.js aimables): under it, its jobs; else what it is
  raisedAction(id) {
    const V = this.game.vehicles, e = V.find(id);
    if (!e) return null;
    if (this.underHere(id)) return this.underAction(id);
    return { text: t('workshop.up_on_lift', { name: V.name(e.rec.k) }), run: () => Audio.blip?.() };
  }
  underAction(id) {
    const V = this.game.vehicles, e = V.find(id);
    return e ? { text: t('workshop.under', { name: V.name(e.rec.k) }), run: () => this.askUnder(id) } : null;
  }
  // Without a mouse (game.js nearest, after vehicles.js interact): at a lift's controls, or under a vehicle up on one
  interact(p, sc) {
    if (this.off || sc !== this.game.world || !this.near.length || this.game.vehicles?.seat) return null;
    for (const L of this.near) if (L.car && this.underHere(L.car, p)) return this.underAction(L.car);
    const L = this.controlHere(p);
    return L ? this.controlAction(L) : null;
  }

  // ---------- under it: the jobs by one's own hands ----------
  // What it has, said in a few words: the engine's wear, the flat tyres, what was fitted
  stateText(r) {
    const P = partsOf(r), out = [t('workshop.state.engine', { n: Math.round(100 - P.pe / ENGINE_MOST * 100) })];
    out.push(P.ty ? t('workshop.state.flats', { n: flats(P.ty) }) : t('workshop.state.tyres_ok'));
    const has = TUNES.filter(w => tuned(r, w)).map(w => t('parts.tuned.' + w));
    if (has.length) out.push(t('workshop.state.fitted', { list: has.join(', ') }));
    return out.join(' · ');
  }
  async askUnder(id) {
    const g = this.game, V = g.vehicles, e = V.find(id);
    if (!e || g.busy) return false;
    const r = e.rec, name = V.name(r.k), jobs = [], labels = [], mine = V.ours(r.o), shop = !!workshopAt(g.world, r.x, r.y);
    // (the engine and the upgrades only with a tool bench near the lift: without one, said, and not offered)
    const benchless = !shop && (needsFix(r, 'engine') || (mine && TUNES.some(w => !tuned(r, w))));
    if (shop && needsFix(r, 'engine')) { jobs.push(['part', 'engine']); labels.push(t('workshop.job.engine', { what: matText([[PART_ITEM.engine, 1]]) })); }
    if (r.ty) { jobs.push(['part', 'tyre']); labels.push(t('workshop.job.tyre', { what: matText([[PART_ITEM.tyre, 1]]) })); }
    if (mine && shop) for (const w of TUNES) if (!tuned(r, w)) { jobs.push(['tune', w]); labels.push(`${t('parts.tune.' + w)} · ${matText(TUNE[w].cost)}`); }
    let i;
    g.busy = true;
    try { i = await hud.ask(t('item.car_lift'), t(jobs.length ? 'workshop.under_q' : 'workshop.under_none', { name, state: this.stateText(r) + (benchless ? ` · ${t('workshop.need_bench')}` : '') }), [...labels, t('common.cancel')]); }
    finally { g.busy = false; }
    const job = jobs[i];
    if (!job) return false;
    return job[0] === 'part' ? this.fitPart(id, job[1], null, true) : this.tune(id, job[1], 0, true);
  }

  // ---------- spare parts by hand ----------
  // Why this player cannot fit that part to the vehicle e ({ id, rec }; a tyre: to that wheel) now ('' if they can)
  cantFit(e, part, wheel = null) {
    const g = this.game, V = g.vehicles, p = g.player;
    if (V.off) return t('vehicle.off');
    if (!p || V.seat || g.gamemode === 'spectator' || g.scene !== g.world || p.mount || p.boat || p.aboard || p.swim || p.down) return t('vehicle.cant');
    if (e.rec.by || V.occupants(e.id)[0]) return t('vehicle.in_use');
    if (V.waits === e.id) return t('vehicle.cant');
    if (!needsFix(e.rec, part)) return t('parts.fine.' + part);
    if (wheel !== null && !flatAt(e.rec, wheel)) return t('parts.fine.wheel');
    if (this.pays() && !(g.inv?.count(WRENCH) > 0)) return t('parts.need_wrench');
    if (part === 'engine' && !workshopAt(g.world, e.rec.x, e.rec.y)) return t('parts.need_workshop');
    if (g.carry?.handsBusy?.()) return t('build.why.hands');
    return '';
  }
  // E at a vehicle's bonnet with a spare part in hand (vehicles.js frontAction; null with a tyre), or at one of its wheels with
  // a spare tyre (wheel 0-3: vehicles.js wheelAction)
  partAction(id, wheel = null) {
    const g = this.game, V = g.vehicles, e = V.find(id), part = ITEM_PART[g.inv?.held?.id];
    if (this.off || !e || !part || (part === 'tyre') !== (wheel !== null)) return null;
    const why = this.cantFit(e, part, wheel);
    return { text: why || t('parts.fit.' + part, { name: V.name(e.rec.k) }), run: () => this.fit(id, wheel) };
  }
  fit(id, wheel = null) {
    const part = ITEM_PART[this.game.inv?.held?.id];
    if (!part || (wheel !== null && part !== 'tyre')) return false;
    return this.fitPart(id, part, wheel);
  }
  // That part fitted (its spare one from the bag, or the chests and the boot near, as in B): at the bonnet or wheel, or under it
  fitPart(id, part, wheel = null, under = false) {
    const g = this.game, V = g.vehicles, G = g.gather, e = V.find(id), item = PART_ITEM[part];
    if (!e || !item) return false;
    const why = this.cantFit(e, part, wheel);
    if (why) { V.say(why); return false; }
    if (G && G.cooldown > 0) return false;
    const cost = [[item, 1]], pays = this.pays(), name = V.name(e.rec.k);
    if (pays && !g.build.spend(cost)) { V.say(t('build.why.lack', { what: matText(cost) })); return false; }
    if (G) G.cooldown = under ? UNDER_S : FIT_S;
    if (!under) {
      const p = g.player, P = V.shown.get(id) || V.parkedPose(id, e.rec), s = wheel === null ? V.spot(P, e.rec.k, 'fix') : V.wheelSpot(P, e.rec.k, wheel), dx = dxOf(s.x, p.x), dy = s.y - p.y, d = Math.hypot(dx, dy);
      if (d > 0.3) p.face = { x: dx / d, y: dy / d };
    }
    Audio.hammer?.();
    const done = () => g.gather?.float(t('parts.fitted.' + part, { name }), '#c8f0b0');
    return V.service(id, e, 'vehicle_part', wheel === null ? { part } : { part, wheel }, r => fixPart(r, part, wheel), done, () => pays && g.build.giveBack(cost));
  }

  // ---------- the bench: Bruno ----------
  // The vehicle on a lift of this bench's workshop ({ id, key, rec }; null: none)
  carOnLift(o) {
    const g = this.game, w = g.world, V = g.vehicles;
    if (!V || V.off || !w?.placedNear) return null;
    for (const L of w.placedNear(o.x, o.y, BENCH_NEAR)) {
      if (L.placed !== LIFT_ID || L.upper) continue;
      for (const e of V.list) if (Math.abs(dxOf(e.rec.x, L.x)) < 4 && Math.abs(e.rec.y - L.y) < 4 && onLane(L, e.rec.x, e.rec.y)) return e;
    }
    return null;
  }
  // E at a tool bench (game.js): Bruno's menu for the vehicle on the lift
  benchAction(o, pick) {
    const g = this.game, V = g.vehicles, car = this.off ? null : this.carOnLift(o);
    if (!car) return { text: t('parts.bench_idle'), run: () => Audio.blip?.(), alt: pick };
    const why = car.rec.by || V.occupants(car.id)[0] ? t('vehicle.in_use') : V.waits === car.id ? t('vehicle.cant') : '';
    return { text: why || t('parts.bench_menu', { name: V.name(car.rec.k) }), run: () => (why ? V.say(why) : this.askBench(car.id)), alt: pick };
  }
  // Why the vehicle on the lift cannot be tuned now ('' if it can)
  cantTune(e) {
    const V = this.game.vehicles;
    return e.rec.by || V.occupants(e.id)[0] ? t('vehicle.in_use') : V.waits === e.id ? t('vehicle.cant') : !V.ours(e.rec.o) ? t('parts.tune_not_yours') : '';
  }
  // The dialog: Bruno's mending (if it needs any), what can still be fitted, or another colour (then which)
  async askBench(id) {
    const g = this.game, V = g.vehicles, e = V.find(id);
    if (!e || g.busy) return false;
    const r = e.rec, name = V.name(r.k), pays = this.pays(), price = J => (pays ? ` · ${matText(J.cost)} · ${t('parts.tune_coins', { n: J.coins })}` : '');
    const fix = mechanicPrice(r), mine = !this.cantTune(e), jobs = [], labels = [];
    if (fix) { jobs.push('mend'); labels.push(t(pays ? 'parts.mechanic' : 'parts.mechanic_free', { name, n: fix })); }
    if (mine) {
      for (const w of TUNES) if (!tuned(r, w)) { jobs.push(w); labels.push(t('parts.tune.' + w) + price(TUNE[w])); }
      jobs.push('paint'); labels.push(t('parts.tune.paint') + price(PAINT_JOB));
    }
    if (!jobs.length) { V.say(this.cantTune(e) || t('parts.bench_fine', { name })); return false; }
    const has = TUNES.filter(w => tuned(r, w)).map(w => t('parts.tuned.' + w));
    let what = null, v = 0;
    g.busy = true;
    try {
      const i = await hud.ask(t('item.tool_bench'), has.length ? t('parts.tune_q_has', { name, list: has.join(', ') }) : t('parts.tune_q', { name }), [...labels, t('common.cancel')]);
      what = jobs[i] || null;
      if (what === 'paint') {
        const others = PAINTS.map((_, k) => k).filter(k => k !== (r.pc || 0)), j = await hud.ask(t('item.tool_bench'), t('parts.paint_q', { name }), [...others.map(k => t('parts.paint.' + PAINTS[k][0])), t('common.cancel')]);
        if (j >= 0 && j < others.length) v = others[j]; else what = null;
      }
    } finally { g.busy = false; }
    if (what === 'mend') return this.mechanic(id);
    return what ? this.tune(id, what, v) : false;
  }
  // (the old name, from before the menu had Bruno's mending in it)
  askTune(id) { return this.askBench(id); }
  // One of them fitted (what: TUNE's, or 'paint' with v, its place in PAINTS): the materials at once, given back if it is refused;
  // Bruno's coins when it is done. self: by one's own hands, under the vehicle up on the lift (the spanners in the bag, no coins)
  tune(id, what, v = 0, self = false) {
    const g = this.game, V = g.vehicles, G = g.gather, e = V.find(id), J = what === 'paint' ? PAINT_JOB : TUNE[what], pays = this.pays(), coins = self ? 0 : J?.coins || 0;
    if (this.off || !e || !J || (self && what === 'paint')) return false;
    const why = this.cantTune(e) || (!workshopAt(g.world, e.rec.x, e.rec.y) ? t('parts.need_lift') : !fitTune({ ...e.rec }, what, v) ? t('vehicle.cant')
      : self && pays && !(g.inv?.count(WRENCH) > 0) ? t('parts.need_wrench') : self && g.carry?.handsBusy?.() ? t('build.why.hands') : pays && (g.money || 0) < coins ? t('parts.mechanic_poor', { n: coins }) : '');
    if (why) { V.say(why); Audio.error?.(); return false; }
    if (self && G && G.cooldown > 0) return false;
    if (pays && !g.build.spend(J.cost)) { V.say(t('build.why.lack', { what: matText(J.cost) })); Audio.error?.(); return false; }
    if (self && G) G.cooldown = UNDER_S;
    const done = () => {
      const paid = pays ? Math.min(coins, g.money || 0) : 0;
      if (paid) g.addMoney(-paid);
      Audio.hammer?.(); g.gather?.float(what === 'paint' ? t('parts.painted', { name: V.name(e.rec.k) }) : t('parts.tuned_now', { name: V.name(e.rec.k), what: t('parts.tuned.' + what) }), '#c8f0b0');
      g.onSave?.();
    };
    return V.service(id, e, 'vehicle_tune', { what, v }, r => fitTune(r, what, v), done, () => pays && g.build.giveBack(J.cost));
  }
  // Bruno's whole job, paid when it is done (a guest: when the answer comes, at the price the host worked out)
  mechanic(id) {
    const g = this.game, V = g.vehicles, e = V.find(id);
    if (!e) return false;
    const price = mechanicPrice(e.rec), name = V.name(e.rec.k), pays = this.pays();
    if (pays && (g.money || 0) < price) { V.say(t('parts.mechanic_poor', { n: price })); return false; }
    const done = () => {
      const paid = pays ? Math.min(price, g.money || 0) : 0;
      if (paid) g.addMoney(-paid);
      Audio.hammer?.(); g.gather?.float(t('parts.mechanic_done', { name, n: paid }), '#c8f0b0');
      g.onSave?.();
    };
    return V.service(id, e, 'vehicle_mechanic', {}, r => fixAll(r), done, () => {});
  }

  // ---------- driving onto it ----------
  // The hint at the bottom while driving near a lift (vehicles.js hint, with the engine running): where to go, until it stands
  // centred ('' far from any). P the vehicle's pose, v its speed (m/s, - backwards), S its spec, id it. Only driving slowly
  // in front of its lane or in it, heading along it, and towards its middle (or stopped, or within its lane); not for one
  // too big for it, nor for the vehicle that was just taken up on it, until it has left it
  driveHint(P, v = 0, S = null, id = null) {
    if (this.off || !P || !this.near.length) return '';
    const q = this.q, a = P.yaw || 0;
    if (this.leftId !== null) {
      let L = null;
      for (const N of this.near) if (N.k === this.leftK) L = N;
      if (this.leftId !== id || !L) this.leftId = null;
      else { local(L.o, P.x, P.y, a, q); if (Math.abs(q[0]) > 3.5 || Math.abs(q[1]) > HINT_R) this.leftId = null; }
    }
    if (Math.abs(v) > HINT_V || (S && tooBig(S))) return '';
    for (const L of this.near) {
      if (L.h > 0.05 || (this.leftId !== null && L.k === this.leftK)) continue;
      local(L.o, P.x, P.y, a, q);
      if (Math.abs(q[0]) > 2.5 || Math.abs(q[1]) > HINT_R || Math.abs(q[2]) > HINT_S) continue;
      // (moving away from its middle along the lane, outside it: driving off, not onto it)
      if (Math.abs(v) > 0.3 && q[1] * v * q[3] > 0 && !fits(q, ON)) continue;
      if (fits(q, CENTRED)) return t('workshop.hint.centred');
      if (!fits(q, ON)) return t('workshop.hint.between');
      return this.offBy(q, a, L);
    }
    return '';
  }

  // The bonnets of the vehicles drawn near with a worn engine running: [[x, y, z], …] in the scene's coordinates (three/fx.js)
  smoke() {
    const out = this.puffs;
    out.length = 0;
    const g = this.game, V = g.vehicles, p = g.player;
    if (this.off || !V || V.off || !p || !V.list.length) return out;
    for (const e of V.list) {
      const P = V.shown.get(e.id);
      if (!P) continue;
      const D = V.ownDrive?.(e.id), R = V.remote.get(e.id);
      const pe = D?.ok ? D.pe : e.rec.pe || 0, on = D?.ok ? D.running && D.rpm > 0 : !!e.rec.en || !!(R && g.time - R.at < 2.5 && R.rpm !== 0);
      if (!on || !smokes(pe)) continue;
      const S = specOf(e.rec.k), [x, y, h] = pointOf(P, 0, (S.height || 1.6) * 0.72, S.foot[2] + S.foot[1] * (S.mid ? -0.55 : 0.7)), q = this.pool[out.length] ||= [0, 0, 0];
      q[0] = nearX(x, p.x); q[1] = h; q[2] = y;
      out.push(q);
    }
    return out;
  }
}
