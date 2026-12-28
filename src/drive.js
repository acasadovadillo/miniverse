// Driving a motor vehicle with Rapier (ROADMAP Phase 1): the raycast vehicle controller (DynamicRayCastVehicleController) on a
// chassis body, simulated ONLY in the game of whoever drives it (vehicles.js says who; the others draw what its 'vh' messages
// say, interp.js). Nothing here loads Rapier by itself: start() asks physics3d.js for its world (a dynamic import, once).
//   - The body's origin is the model's (three/vehicle3d.js): on the ground halfway between the axles, facing local +Z, the
//     driver on +X (left-hand drive). Its mass and centre of mass are given apart (the colliders weigh nothing), low, as a
//     4x4's; four wheels with their suspension, all driven (4x4).
//   - The keys are smoothed (the game's keys object, input.js): the throttle and the brake ramp in and out, the steering eases
//     in and back and turns less the faster it goes, S brakes and, once stopped, reverses; W does the opposite; Space is the
//     handbrake (the rear wheels lock and slide).
//     With nobody at the wheel (vehicles.js releaseWheel: no keys, auto a soft brake) it rolls on, the steering back to the
//     middle, until it stops.
//   - The ground under it (asked per tile, cached): grip (the wheels' friction slip), rolling resistance and the top speed
//     each surface allows: about 25 m/s on roads and paths, less on grass, forest, sand, mud and snow; rain makes the soil
//     slipperier and heavier (puddles.js grip: by the soil's wetness, which lasts after the rain, soft ground turning to mud,
//     and the puddles; ?charcos=0, only while it rains). Deep water slows it hard (the bed is the ground: physics3d.js), and past DROWN the engine only
//     takes it towards shallower water, either gear.
//   - What moves round it (other players, neighbours, children, animals, other vehicles) goes in as kinematic bodies a few
//     metres round: it stops against them. A player hit faster than KNOCK_V is thrown (down.js 'thrown', in their own game:
//     vehicles.js sends it); never a child, who only stops it.
//   - A hard hit (a sudden change of speed) damages it (dm, 0..1000) and dents the body where it was hit: the side the blow
//     came from, on its box (dents: the record's dn, drawn by three/vehicle3d.js dentVehicle). Badly damaged, it is slower
//     (condK: its top speed, never under COND_MIN of it).
//   - Its engine turns through an automatic gearbox (enginesound.js Gearbox: rpm, load, gear, also with the sound off) and
//     burns fuel by its revs and the power it gives (cl, the record's f: about 0.8 l/h idling, 11 l/100 km at a steady 90 km/h
//     on the flat, flat out some 28 l/h); with the tank empty it dies (rpm 0, no force) until it is filled (vehicles.js refuel).
//     Its load (load: the force asked of it over what it could give) is what the gearbox shifts by, not the key: W held at a
//     steady top speed is a light load, and it goes up to fifth.
//   - Its parts (carparts.js; ?averias=0: none): the engine's wear (pe: less force and power), the flat tyres (ty: less grip, a
//     lower rim, a capped speed and a pull to their side) and the broken lamps (lb), from the hits and the wear here (parts:
//     how many times they changed, for vehicles.js to write the record)
import { cityPaved } from './world/city.js';
import { STREET_KINDS, driveSpec, kindOf } from './carshapes.js';
import { Physics3D } from './physics3d.js';
import { CHUNK } from './world/gen.js';
import { B } from './world/biomes.js';
import { inBounds, distToPath } from './world/village.js';
import { dxOf, wrapX } from './world/planet.js';
import { Gearbox } from './enginesound.js';
import { cleanDents, DENTS_MOST, DENT_DEEP } from './world/vehiclerec.js';
import { minuteMs, WET_SOIL } from './mud.js';
import { PARTS_ON, partsOf, engineK, pullOf, crashParts, wearParts, FLAT, pullK, tyreGround, springK } from './carparts.js';

// Each kind's numbers (its id is brands.js's; the shape is its model's, tools/blender/offroad.py): mass (kg), the centre of
// mass over the origin, the box of the body (half sizes, its centre), the wheels (half track, half wheelbase, radius, where the
// suspension hangs from and its length at rest), the engine (the most force, N, and its power, W), the top speeds (m/s) and
// the steering; the seats (model coordinates of the hips: 0 the driver, 1 beside, 2 rear left, 3 rear right, 4 rear middle;
// PLAN-coche-interior T1) and an eye for each (eyes; eye: the driver's, as before); the doors each seat gets in by (doorOf:
// 0 front left, 1 front right, 2 rear left, 3 rear right; vehicles.js doors); the tank (cl). foot: its footprint on the ground
// plane for the walkers' 2D collider (half width, half length, the middle's z). Optional, each kind its own (the 4x4 has none of
// them: its numbers are the defaults): drive ('front' or 'rear': only those wheels pull; else all four), comZ (the centre of mass
// ahead of the origin, m), damping (the body's linear damping), air (½ ρ Cd·A), fuelTurn and fuelKW (cl/s per 1000 rpm and per
// kW given), engine (enginesound.js ENGINES: its revs and voice), grounds (GROUNDS' fields changed for it: grip, rolling
// resistance and top speed on each), doorZ (where its front and rear doors are got in by, vehicles.js doors), fuel (what it burns,
// at the pump: 'diesel', the default, or 'petrol'; prices.js FUEL_LITRE)
const LOOK_V = 28, LOOK_S = 0.4;   // m/s, s: from this speed on, the ground this far ahead is made ready too
// (the sports cars' grounds: fast on tarmac, helpless off it)
const LOW = { road: { mu: 1.3, vmax: 90 }, grass: { mu: 0.72, vmax: 11 }, forest: { mu: 0.6, crr: 0.12, vmax: 6 }, rocky: { mu: 0.66, crr: 0.1, vmax: 6 },
  sand: { mu: 0.38, crr: 0.32, vmax: 4 }, mud: { mu: 0.3, crr: 0.26, vmax: 3 }, snow: { mu: 0.3, crr: 0.15, vmax: 6 }, ice: { vmax: 10 } };
export const SPEC = {
  offroad: {
    mass: 2050, com: 0.72, half: [0.86, 0.66, 2.18], boxY: 1.22, boxZ: -0.12,
    track: 0.745, base: 1.397, r: 0.4, conn: 0.62, rest: 0.3, travel: 0.25, stiff: 30, comp: 2.2, relax: 3.2, maxF: 40000,
    force: 7800, power: 88000, vmax: 25, back: 6, steer: 0.6, tank: 7500,
    seats: [[0.43, 1.0, 0.0], [-0.43, 1.0, 0.0], [0.45, 0.96, -0.86], [-0.45, 0.96, -0.86], [0, 0.96, -0.86]], eye: [0.43, 1.74, 0.02], door: 1.3,
    doorOf: [[0], [1], [2], [3], [2, 3]],
    foot: [0.9, 2.32, -0.13], height: 2,
  },
  // A modern five-door supermini (brands.js 'hatch', tools/blender/hatch.py): light, front-wheel drive, a small petrol three
  // with a turbo; fast on a road, low (0.14 m under it, its box's floor at 0.20): steep slopes, rough ground and sand beat it
  hatch: {
    mass: 1150, com: 0.5, comZ: 0.2, half: [0.86, 0.58, 2.0], boxY: 0.78, boxZ: 0.08,
    track: 0.755, base: 1.27, r: 0.31, conn: 0.43, rest: 0.2, travel: 0.14, stiff: 32, comp: 2.4, relax: 3.4, maxF: 22000,
    force: 3600, power: 75000, vmax: 45, back: 6, steer: 0.62, tank: 4400,
    seats: [[0.37, 0.48, -0.15], [-0.37, 0.48, -0.15], [0.4, 0.5, -0.86], [-0.4, 0.5, -0.86], [0, 0.5, -0.86]], eye: [0.37, 1.22, -0.13], door: 1,
    doorOf: [[0], [1], [2], [3], [2, 3]], doorZ: [0.2, -0.72],
    foot: [0.88, 2.04, 0.08], height: 1.45,
    fuel: 'petrol',
    drive: 'front', damping: 0.008, air: 0.42, fuelTurn: 0.0185, fuelKW: 0.0093, engine: 'hatch',
    grounds: { road: { vmax: 45 }, grass: { mu: 0.78, vmax: 15 }, forest: { mu: 0.66, crr: 0.1, vmax: 9 }, rocky: { mu: 0.7, crr: 0.09, vmax: 8 },
      sand: { mu: 0.42, crr: 0.3, vmax: 5 }, mud: { mu: 0.32, crr: 0.24, vmax: 4 }, snow: { mu: 0.34, crr: 0.14, vmax: 8 }, ice: { vmax: 12 } },
  },
  // The two sports cars (tools/blender/sports.py; two seats, two doors), rear-wheel drive on wide tyres. The coupé: a six ahead, 0 to
  // 100 km/h in some five seconds, 230 km/h; 13 cm off the ground: anything but tarmac beats them
  coupe: {
    mass: 1480, com: 0.42, comZ: -0.04, half: [0.92, 0.5, 2.18], boxY: 0.69, boxZ: 0.03,
    track: 0.795, base: 1.31, r: 0.345, conn: 0.465, rest: 0.18, travel: 0.11, stiff: 42, comp: 3, relax: 4.2, maxF: 32000,
    force: 8000, power: 270000, vmax: 64, back: 8, steer: 0.58, tank: 6400,
    seats: [[0.38, 0.31, -0.46], [-0.38, 0.31, -0.46]], eye: [0.38, 1.05, -0.44], door: 1,
    doorOf: [[0], [1]], doorZ: [-0.3, -1.1],
    foot: [0.945, 2.25, 0.03], height: 1.28,
    fuel: 'petrol',
    drive: 'rear', damping: 0.006, air: 0.4, fuelTurn: 0.036, fuelKW: 0.0088, engine: 'coupe', grounds: LOW,
  },
  // The supercar: a V8 behind the seats, some four seconds, 266 km/h. mid: its engine is behind and its luggage ahead, so the lid of
  // each is at the other end (vehicles.js doors, spot)
  supercar: {
    mass: 1430, com: 0.36, comZ: -0.12, half: [0.96, 0.46, 2.2], boxY: 0.62, boxZ: 0.06,
    track: 0.825, base: 1.33, r: 0.345, conn: 0.46, rest: 0.17, travel: 0.1, stiff: 46, comp: 3.2, relax: 4.4, maxF: 34000,
    force: 9600, power: 420000, vmax: 74, back: 8, steer: 0.55, tank: 7800,
    seats: [[0.38, 0.255, -0.13], [-0.38, 0.255, -0.13]], eye: [0.38, 0.995, -0.11], door: 1,
    doorOf: [[0], [1]], doorZ: [0.05, -0.8],
    foot: [0.985, 2.26, 0.06], height: 1.165, mid: true,
    fuel: 'petrol',
    drive: 'rear', damping: 0.005, air: 0.44, fuelTurn: 0.046, fuelKW: 0.0088, engine: 'supercar', grounds: LOW,
  },
};
// (the cars of the streets, 'st_small'…: the supermini bent to each of their outlines, carshapes.js)
for (const k of STREET_KINDS) SPEC[k] = driveSpec(kindOf(k), SPEC.hatch);
// (each seat's eye: its hips + EYE_UP)
const EYE_UP = [0, 0.74, 0.02];
for (const S of Object.values(SPEC)) S.eyes = S.seats.map(s => s.map((v, i) => +(v + EYE_UP[i]).toFixed(3)));
export const specOf = k => SPEC[k] || SPEC.offroad;
export const fuelOf = k => specOf(k).fuel || 'diesel';

// The grounds: mu (grip, the wheels' friction slip), crr (rolling resistance), vmax (the most m/s it lets), and how rain
// changes the first two (wet: ×mu, ×crr)
export const GROUNDS = {
  road: { mu: 1.15, crr: 0.015, vmax: 25, wet: [0.82, 1] },
  grass: { mu: 0.95, crr: 0.05, vmax: 17, wet: [0.78, 1.3] },
  forest: { mu: 0.85, crr: 0.07, vmax: 13, wet: [0.8, 1.25] },
  rocky: { mu: 0.85, crr: 0.06, vmax: 13, wet: [0.85, 1] },
  sand: { mu: 0.6, crr: 0.2, vmax: 11, wet: [1, 0.9] },
  mud: { mu: 0.5, crr: 0.17, vmax: 8, wet: [0.85, 1.25] },
  snow: { mu: 0.45, crr: 0.1, vmax: 12, wet: [1, 1] },
  ice: { mu: 0.18, crr: 0.02, vmax: 14, wet: [1, 1] },
};
// (each kind's own grounds: GROUNDS with its changes laid over them, once)
for (const S of Object.values(SPEC)) S.ground = Object.fromEntries(Object.entries(GROUNDS).map(([k, g]) => [k, { ...g, ...S.grounds?.[k] }]));
// Its mud (mudStep): per km driven in mud, on soft ground as wet as can be, on a wet road (the spray), on dry unpaved ground
// (dust) and on a dry road; taken off per second in a ford deeper than MUD_FORD m and in the rain
const MUD_KM = { mud: 3, soft: 1, spray: 0.1, dust: 0.1, road: 0.03 }, MUD_FORD = 0.25, MUD_FORD_WASH = 0.15, MUD_RAIN_WASH = 0.0015;
const G = 9.81, AIR = 0.5 * 1.2 * 2.1;   // (air: ½ ρ Cd·A of a brick of a 4x4; a kind may have its own, SPEC air)
// The keys: how fast the throttle and the brake ramp in and out (1/s), the steering in and back (rad/s), the S held at a stop
// that turns into reverse (s), the speed under which it counts as stopped (m/s)
// The engine eases off over the last TOP_EASE m/s under the ground's top speed (flat road, m-cochefix: with 2 it settled at
// 23.9 m/s, the body's damping and the air taking half its force there; with 1, about 24.5)
const TOP_EASE = 1;
const FOOT_G = 0.6;   // (the foot brake's own push on the body, in g, on top of the wheels')
const RAMP = { throttleIn: 2.2, throttleOut: 4, brakeIn: 4, brakeOut: 6, steerIn: 1.5, steerOut: 2.6, reverseHold: 0.25, still: 0.6 };
export const KNOCK_V = 5;          // m/s: a player hit faster is thrown (down.js)
const CRASH_DV = 4, DENT_PER = 30; // a change of speed over CRASH_DV m/s in one step is a hit: DENT_PER damage per m/s more
const WADE = 0.6, DROWN = 0.95;    // m of water: from WADE it slows, from DROWN it goes no deeper (only out, forwards or back)
const DEEP_LOOK = 2.5;             // m ahead (or behind, in reverse) where the water is looked at past DROWN
const CRAWL_TO = 0.3, CRAWL_K = 0.35, CRAWL_V = 1.2;  // past DROWN, up to DROWN + CRAWL_TO m and on a flat bed: a crawl (CRAWL_K of the full force, to CRAWL_V m/s)
const MOVER_R = 16, MOVER_EVERY = 6;   // m round it where what moves is a body; every so many steps they are looked at again
// Fuel (cl/s): turning, per 1000 rpm (idle, 800 rpm: 0.022 cl/s, 0.8 l/h), and per kW it gives (0.28 l/kWh, a diesel's; the
// power: its force times the speed, not under FUEL_V m/s, as the converter slips at a start): a steady 90 km/h, ~27 kW at
// ~2000 rpm in fifth, 0.27 cl/s, 11 l/100 km; all of its 88 kW, 28 l/h
const FUEL_TURN = 0.0275, FUEL_KW = 0.0078, FUEL_V = 2;
// What it burns (cl/s) at some revs, giving a force F (N) at a speed av (m/s), by its kind's SPEC S (fuelTurn, fuelKW; none:
// the 4x4's); idling: fuelBurn(its engine's idle, 0, 0, S) (a parked one left running, carengine.js idleBurn)
export const fuelBurn = (rpm, F = 0, av = 0, S = null) => (S?.fuelTurn ?? FUEL_TURN) * rpm / 1000 + (S?.fuelKW ?? FUEL_KW) * F * Math.max(av, FUEL_V) / 1000;
// Damage: under COND_EASE of its condition (1 - dm/1000) the top speed falls, down to COND_MIN of it with none left
const COND_EASE = 0.5, COND_MIN = 0.8;
export const condK = dm => { const c = 1 - Math.max(0, Math.min(1000, dm || 0)) / 1000; return c >= COND_EASE ? 1 : COND_MIN + (1 - COND_MIN) * c / COND_EASE; };
// A dent: how deep (m) by how much harder than CRASH_DV it was hit (DENT_K m per m/s, DENT_MIN..DENT_DEEP cm), and the
// dents closer than DENT_JOIN m are one, deeper
const DENT_K = 0.012, DENT_MIN = 2, DENT_JOIN = 0.4;
// The wheels' rays hit only the world (fixed bodies): never the people or the other vehicles
const WHEEL_FILTER = 2 | 4;   // (QueryFilterFlags: EXCLUDE_KINEMATIC | EXCLUDE_DYNAMIC)

// Euler angles (the order YXZ, as three.js reads them back) of a quaternion: [yaw, pitch, roll]
export function eulerYXZ(q) {
  const { x, y, z, w } = q, m13 = 2 * (x * z + w * y), m23 = 2 * (y * z - w * x), m33 = 1 - 2 * (x * x + y * y);
  const m21 = 2 * (x * y + w * z), m22 = 1 - 2 * (x * x + z * z), m31 = 2 * (x * z - w * y), m11 = 1 - 2 * (y * y + z * z);
  const s = Math.max(-1, Math.min(1, m23));
  return Math.abs(s) < 0.9999999 ? [Math.atan2(m13, m33), Math.asin(-s), Math.atan2(m21, m22)] : [Math.atan2(-m31, m11), Math.asin(-s), 0];
}
const quatYaw = a => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

// What the ground under (x, y) is, for a vehicle (as body.js groundKind and horse.js groundAt read it)
export function groundOf(w, x, y) {
  const tx = Math.floor(x), ty = Math.floor(y), d = w.delta?.(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), k = `${tx},${ty}`;
  if (d?.tilled?.[k] !== undefined || (w.digH?.(tx, ty) ?? null) !== null) return 'mud';
  if (w.levelAt && w.levelAt(x, y) !== null) return 'road';
  if ((inBounds(tx + 0.5, ty + 0.5) && distToPath(tx + 0.5, ty + 0.5) < 1.05) || w.gen?.roads?.onRoad(tx, ty) || cityPaved(tx, ty)) return 'road';
  switch (w.gen?.biomeAt?.(tx + 0.5, ty + 0.5)) {
    case B.BEACH: case B.DESERT: case B.OCEAN: case B.SHALLOW: case B.LAKE: return 'sand';
    case B.FOREST: case B.PINES: return 'forest';
    case B.SWAMP: return 'mud';
    case B.SNOW: return 'snow';
    case B.ICE: return 'ice';
    case B.ROCKY: return 'rocky';
  }
  return 'grass';
}

export class Drive {
  // game; id: the vehicle's; kind: its SPEC; rec: its record (x, y, a; f the fuel, dm the damage); input: the keys (input.js
  // keys: up, down, left, right, space; the tests give their own)
  constructor(game, id, kind, rec, input) {
    this.game = game; this.id = id; this.kind = kind; this.S = specOf(kind); this.input = input;
    this.x = rec.x; this.y = rec.y; this.a = rec.a || 0;
    this.fuel = Number.isFinite(rec.f) ? rec.f : this.S.tank; this.dm = Number.isFinite(rec.dm) ? rec.dm : 0; this.dents = cleanDents(rec.dn);
    this.mud = Number.isInteger(rec.mu) ? Math.max(0, Math.min(100, rec.mu)) / 100 : 0; this.mudAt = minuteMs(rec.mw);   // (its mud: mudStep)
    const Pt = partsOf(rec); this.pe = Pt.pe; this.ty = Pt.ty; this.lb = Pt.lb; this.tu = PARTS_ON && Number.isInteger(rec.tu) ? rec.tu : 0; this.grounds = {}; this.wear = 0; this.parts = 0; this.tyAt = -1;
    this.box = new Gearbox(this.S.engine); this.rpm = 0; this.load = 0; this.F = 0;   // (the engine: its revs, 0 when it is dead; its load, its force)
    // (what it carries, kg: its boot, glovebox and big things, carbox.js; the chassis' mass is its kind's plus that: m)
    this.cargo = Math.max(0, +game.vehicles?.box?.kgOf?.(id) || 0); this.m = this.S.mass + this.cargo;
    this.running = true;       // (false: its engine is off, as with the tank empty: no force, no revs, no fuel burnt; vehicles.js starts it)
    this.P = null; this.body = null; this.ctrl = null; this.ok = false; this.gone = false;
    this.steer = 0; this.throttle = 0; this.brake = 0; this.gear = 1; this.sHeld = 0; this.hand = false;
    this.auto = 0;             // (nobody at the wheel: a soft brake, 0..1, on top of the keys, none then; vehicles.js releaseWheel)
    this.v = 0; this.vPrev = null; this.ground = 'grass'; this.groundAt = ''; this.cache = new Map();
    this.prev = null; this.cur = null; this.n = 0;
    this.movers = new Map();   // key → { body, collider, kind, id, off }
    this.hits = [];            // what it hit this step, for vehicles.js: { kind, id, v }
    this.events = { crash: 0, empty: false };
    this.stats = { steps: 0, ms: 0, max: 0 };
  }
  get keys() { return this.input || {}; }
  // Loads the physics (once a session, ~0.3 s) and makes the bodies where its record is. false: no physics (?rapier=0, a
  // failed load) or let go meanwhile
  async start() {
    const g = this.game, w = g.world;
    const P = await Physics3D.need(this, w, this.x, this.y);
    if (!P || this.gone) { if (P) Physics3D.release(this); return false; }
    this.P = P;
    P.prime(this.x, this.y);
    const R = P.R, S = this.S, h = P.heightAt(this.x, this.y) ?? w.surfaceAt(this.x, this.y);
    const L = P.toLocal(this.x, this.y, h + 0.12);
    const [ix, iy, iz] = inertia(S, this.m);
    this.body = P.body(R.RigidBodyDesc.dynamic().setTranslation(L.x, L.y, L.z).setRotation(quatYaw(this.a))
      .setAdditionalMassProperties(this.m, { x: 0, y: S.com, z: S.comZ || 0 }, { x: ix, y: iy, z: iz }, { x: 0, y: 0, z: 0, w: 1 })
      .setCcdEnabled(true).setCanSleep(false).setLinearDamping(S.damping ?? 0.02).setAngularDamping(0.4));
    this.col = P.collider(R.ColliderDesc.cuboid(...S.half).setTranslation(0, S.boxY, S.boxZ).setDensity(0).setFriction(0.3).setRestitution(0.05), this.body);
    P.onContact(this.col, e => this.contact(e));
    const c = this.ctrl = P.vehicle(this.body);
    c.indexUpAxis = 1;
    const sp = springK(this.tu);   // (stiffer springs, fitted at a workshop: carparts.js TUNE)
    c.setIndexForwardAxis = 2;   // (Rapier's setter has this name: forward is the model's +Z)
    for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      c.addWheel({ x: sx * S.track, y: S.conn, z: sz * S.base }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, S.rest, S.r);
      const i = c.numWheels() - 1;
      c.setWheelSuspensionStiffness(i, S.stiff * sp.stiff); c.setWheelSuspensionCompression(i, S.comp * sp.damp); c.setWheelSuspensionRelaxation(i, S.relax * sp.damp);
      c.setWheelMaxSuspensionTravel(i, S.travel); c.setWheelMaxSuspensionForce(i, S.maxF); c.setWheelFrictionSlip(i, GROUNDS.grass.mu); c.setWheelSideFrictionStiffness(i, 1);
    }
    this.snap();
    this.prev = this.cur;
    this.ok = true;
    return true;
  }
  // What it carries changed (kg, carbox.js): the chassis heavier or lighter, so it speeds up, brakes and rolls on by its whole mass
  setCargo(kg) {
    const S = this.S;
    this.cargo = Math.max(0, +kg || 0); this.m = S.mass + this.cargo;
    if (!this.body) return;
    const [ix, iy, iz] = inertia(S, this.m);
    this.body.setAdditionalMassProperties(this.m, { x: 0, y: S.com, z: S.comZ || 0 }, { x: ix, y: iy, z: iz }, { x: 0, y: 0, z: 0, w: 1 }, true);
  }
  // The wheels' radii by the flat tyres (a flat one sits FLAT.sink lower on its rim), when they change
  rims() {
    this.tyAt = this.ty;
    const c = this.ctrl;
    if (c?.setWheelRadius) for (let i = 0; i < 4; i++) c.setWheelRadius(i, this.S.r - (this.ty & (1 << i) ? FLAT.sink : 0));
  }
  // Physics3D's owner: where the world is built round
  focus() { return { x: this.x, y: this.y }; }
  // (going fast, the ground it will be on in LOOK_S too: at 70 m/s a chunk goes by in a quarter of a second)
  ahead() { const v = this.v; if (Math.abs(v) < LOOK_V || !this.body) return null; const f = this.forward(); return { x: this.x + f.x * v * LOOK_S, y: this.y + f.z * v * LOOK_S }; }

  // Its mud and dust (the record's mu, mw: vehicles.js stamp; only looks, three/vehicle3d.js): by the metres driven on each
  // ground (MUD_KM: per km; dust on dry dirt, wet mud on soft ground still wet after the rain, puddles.js, and in mud), washed
  // little by little by the rain and quickly in a ford; wet mud dries to dust by the clock (mud.js)
  mudStep(h, av, depth, Pz) {
    const g = this.game, out = !g.indoors, rain = out && (g.days?.info?.rain || 0) > 0, W = out ? Math.max(rain ? 1 : 0, Pz && !Pz.off ? Pz.W || 0 : 0) : 0;
    const gr = this.ground, soft = gr === 'grass' || gr === 'forest', km = av * h / 1000;
    let add = 0, wet = false;
    if (gr === 'mud') { add = MUD_KM.mud; wet = true; }
    else if (soft && W >= WET_SOIL) { add = MUD_KM.soft * W; wet = true; }
    else if (gr === 'road') { if (W >= WET_SOIL) { add = MUD_KM.spray * W; wet = true; } else add = MUD_KM.road; }   // (the dirt roads: a little dust)
    else if (gr !== 'snow' && gr !== 'ice') add = MUD_KM.dust;
    if (add && km > 0) this.mud = Math.min(1, this.mud + add * km);
    if (depth > MUD_FORD && av > 0.5) { this.mud = Math.max(0, this.mud - MUD_FORD_WASH * h); wet = true; }
    else if (rain) { this.mud = Math.max(0, this.mud - MUD_RAIN_WASH * h); wet = true; }
    if (wet && this.mud > 0 && (add || rain || depth > MUD_FORD)) this.mudAt = Date.now();
  }
  // The water's depth at (x, y): the world's, or a dell's still pond's (dells.js), over the bed the wheels are on (frozen over too:
  // its thin ice does not hold a car)
  deepAt(x, y) { const g = this.game; return g.world.waterDepth?.(x, y) || g.dells?.pondDepth?.(x, y) || 0; }

  // ---------- each step (Physics3D: before, the world's step, after) ----------
  before(h) {
    if (!this.ok) return;
    const t0 = performance.now(), S = this.S, K = this.keys, c = this.ctrl, b = this.body, M = this.m;
    if (++this.n % MOVER_EVERY === 1) this.syncMovers();
    if (PARTS_ON && this.tyAt !== this.ty) this.rims();
    const fwd = this.forward(), lv = b.linvel(), v = this.v = lv.x * fwd.x + lv.z * fwd.z, av = Math.abs(v);
    // The ground under its middle (once a tile), and water
    const gk = `${Math.floor(this.x)},${Math.floor(this.y)}`;
    if (gk !== this.groundAt) { this.groundAt = gk; this.ground = this.groundKind(this.x, this.y); }
    const Gd = this.grounds[this.ground] ||= tyreGround(this.tu, S.ground[this.ground] || S.ground.grass, this.ground), Pz = this.game.puddles, depth = this.deepAt(this.x, this.y);
    let mu, crr;
    // (puddles.js: the soil's wetness after the rain, mud on soft ground and the puddles; ?charcos=0, only while it rains, as before)
    if (Pz && !Pz.off && !this.game.indoors) { mu = Gd.mu * Pz.grip(this.ground, Gd, this.x, this.y); crr = Gd.crr * Pz.crrK; }
    else { const wet = (this.game.days?.info?.rain || 0) > 0 && !this.game.indoors; mu = Gd.mu * (wet ? Gd.wet[0] : 1); crr = Gd.crr * (wet ? Gd.wet[1] : 1); }
    this.mudStep(h, av, depth, Pz);
    // The keys, smoothed: forwards (gear 1) W pushes and S brakes; stopped, S held turns into reverse (gear -1), where it is the other way
    const up = !!K.up, down = !!K.down, empty = this.fuel <= 0 || !this.running;
    let wantT = 0, wantB = 0;
    if (this.gear > 0) {
      if (up) wantT = 1;
      if (down) { if (v > RAMP.still) wantB = 1; else { this.sHeld += h; if (this.sHeld >= RAMP.reverseHold) this.gear = -1; else wantB = 1; } }
      else this.sHeld = 0;
    } else {
      if (down) wantT = 1;
      if (up) { if (v < -RAMP.still) wantB = 1; else this.gear = 1; }
      if (!down && !up && av < 0.2) this.gear = 1;
    }
    if (this.gear < 0 && up && v >= -RAMP.still) { this.gear = 1; wantT = 1; wantB = 0; }
    if (this.auto) { wantT = 0; wantB = Math.max(wantB, this.auto); }   // (let go of: it rolls on to a stop, braking softly)
    this.throttle = ramp(this.throttle, wantT, RAMP.throttleIn * h, RAMP.throttleOut * h);
    this.brake = ramp(this.brake, wantB, RAMP.brakeIn * h, RAMP.brakeOut * h);
    this.hand = !!K.space;
    const maxSteer = S.steer / (1 + av / 9), want = ((K.left ? 1 : 0) - (K.right ? 1 : 0)) * maxSteer;
    const sIn = RAMP.steerIn / (1 + av / 15) * h;
    this.steer = Math.sign(want) === Math.sign(this.steer) || !this.steer ? ramp(this.steer, want, sIn, RAMP.steerOut * h, true) : ramp(this.steer, want, RAMP.steerOut * h, RAMP.steerOut * h, true);
    // The engine: its force (all four wheels, or the two of one end: S.drive), up to what its power gives at this speed and none past the ground's top speed
    // (its parts: a worn engine gives less, a flat tyre caps the speed, rolls heavier and pulls to its side)
    const ek = PARTS_ON ? engineK(this.pe) * pullK(this.tu) : 1, ty = PARTS_ON ? this.ty : 0, pull = ty ? pullOf(ty) : 0;
    if (ty) crr += FLAT.crr * ((ty & 1) + ((ty >> 1) & 1) + ((ty >> 2) & 1) + ((ty >> 3) & 1));
    const vmax = (this.gear > 0 ? Math.min(S.vmax, Gd.vmax, ty ? FLAT.vmax : Infinity) : S.back) * condK(this.dm);
    let F = empty ? 0 : S.force * ek * this.throttle * Math.min(1, S.power / (S.force * Math.max(av, 1))) * clamp01((vmax - av) / TOP_EASE);
    if (depth > WADE) F *= 0.3;
    // (past DROWN, either gear: the engine only takes it towards shallower water, by the depth DEEP_LOOK m the way it would go;
    // a flat bed (a lake's, a flooded pond's) still lets it crawl while it is not much past DROWN, or a car turned along the
    // depth's contour could neither go nor be left (exitSpot wants shallow water); else, or with no throttle, it is stalled
    // and holds, in gear: it does not roll on down the bed either)
    let stall = false;
    if (depth > DROWN) {
      const s = this.gear * DEEP_LOOK, ahead = F ? this.deepAt(wrapX(this.x + fwd.x * s), this.y + fwd.z * s) : Infinity;
      if (ahead > depth - 0.02) { if (ahead <= depth + 0.03 && depth < DROWN + CRAWL_TO) F = av < CRAWL_V ? S.force * this.throttle * CRAWL_K : 0; else { F = 0; stall = true; } }
    }
    // (its load: the force asked over what it could give at this speed)
    const Fav = empty ? 0 : S.force * ek * Math.min(1, S.power / (S.force * Math.max(av, 1)));
    this.load = Fav ? Math.min(1, F / Fav) : 0; this.F = F;
    F *= this.gear;
    // Brakes: the wheels' own (an impulse a step, a wheel) only stop it in proportion to its speed (from 20 m/s, 0.35 g on
    // average, m-coche), so the foot brake also pushes the body back itself (FOOT_G at most, the ground's grip allowing, with
    // a wheel on the ground); the handbrake locks the rear ones
    const per = M * G / 4 * h, footB = this.brake * per * 0.85, coast = stall ? per * 0.85 : !this.throttle && !this.brake ? (av < 0.3 ? per * 0.4 : per * 0.03) : 0;
    const two = S.drive === 'front' ? 0 : S.drive === 'rear' ? 1 : -1;   // (the end that pulls; -1: both)
    for (let i = 0; i < 4; i++) {
      const rear = i >= 2, handOn = this.hand && rear;
      const brk = handOn ? per * 1.4 : footB || coast;
      c.setWheelEngineForce(i, brk || (two >= 0 && rear !== !!two) ? 0 : two >= 0 ? F / 2 : F / 4);
      c.setWheelBrake(i, brk);
      c.setWheelSteering(i, rear ? 0 : this.steer + pull);   // (positive: to the left, round the up axis; measured on sand, m-coche)
      c.setWheelFrictionSlip(i, mu * (handOn ? 0.5 : 1) * (ty & (1 << i) ? FLAT.mu : 1));
    }
    c.updateVehicle(h, WHEEL_FILTER);
    // Rolling resistance and the air (and the water), against the way it goes
    const roll = crr * M * G * Math.min(1, av / 0.5), air = (S.air ?? AIR) * v * v, water = depth > 0.3 ? M * Math.min(4, depth * 3) * av * 0.25 : 0;
    const bk = stall ? 1 : this.brake, foot = bk && c.wheelIsInContact(0) + c.wheelIsInContact(1) + c.wheelIsInContact(2) + c.wheelIsInContact(3) ? Math.min(av, bk * FOOT_G * G * Math.min(1, mu) * h) * M : 0;
    const drag = (roll + air + water) * Math.sign(v) * h + foot * Math.sign(v);
    if (drag) b.applyImpulse({ x: -fwd.x * drag, y: 0, z: -fwd.z * drag }, true);
    // The engine through its gearbox (the revs and the load, for the fuel, the sound and the dashboard); the fuel by them
    if (!empty) {
      const B = this.box.step(av, this.load, h, this.gear < 0);
      this.rpm = B.rpm;
      this.fuel = Math.max(0, this.fuel - fuelBurn(B.rpm, this.F, av, S) * h);
      if (PARTS_ON && wearParts(this, h, B.rpm, this.ground, av)) this.parts++;
      if (this.fuel <= 0) { this.events.empty = true; this.rpm = 0; }
    } else this.rpm = 0;
    const ms = performance.now() - t0, T = this.stats;
    T.steps++; T.ms += ms; T.max = Math.max(T.max, ms);
  }
  after() {
    if (!this.ok) return;
    this.prev = this.cur;
    this.snap();
    // A hit: the speed changed more in one step than brakes or the engine ever do
    const lv = this.body.linvel(), V = [lv.x, lv.y, lv.z];
    if (this.vPrev) {
      const dv = Math.hypot(V[0] - this.vPrev[0], V[1] - this.vPrev[1], V[2] - this.vPrev[2]);
      if (dv > CRASH_DV) {
        this.dm = Math.min(1000, this.dm + Math.round((dv - CRASH_DV) * DENT_PER)); this.events.crash = Math.max(this.events.crash, dv); this.dent(V, dv);
        if (PARTS_ON) { const P = this.vPrev, u = toLocal(this.body.rotation(), -(V[0] - P[0]) / dv, -(V[1] - P[1]) / dv, -(V[2] - P[2]) / dv); if (crashParts(this, u, dv, CRASH_DV)) this.parts++; }
      }
    }
    this.vPrev = V;
  }
  // A dent where it was hit: the blow pushed it along the change of speed, so what it hit is on the other side; the point of its
  // box that way from the box's middle (the underside, a hard landing, dents nothing that shows)
  dent(V, dv) {
    const P = this.vPrev, q = this.body.rotation(), S = this.S;
    const u = toLocal(q, -(V[0] - P[0]) / dv, -(V[1] - P[1]) / dv, -(V[2] - P[2]) / dv);
    if (u[1] < -0.7) return;
    const k = Math.min(...[0, 1, 2].map(i => (Math.abs(u[i]) > 1e-6 ? S.half[i] / Math.abs(u[i]) : Infinity)));
    const at = [u[0] * k, S.boxY + u[1] * k, S.boxZ + u[2] * k].map(v => Math.round(v * 100)), d = Math.round(Math.min(DENT_DEEP, Math.max(DENT_MIN, (dv - CRASH_DV) * DENT_K * 100)));
    this.dents = addDent(this.dents, [...at, d]);
  }
  // The pose after this step, in the game's terms
  snap() {
    const P = this.P, b = this.body, t = b.translation(), q = b.rotation(), G2 = P.toGame(t), [yaw, pitch, roll] = eulerYXZ(q);
    this.x = G2.x; this.y = G2.y; this.a = yaw;
    const c = this.ctrl, wl = [];
    for (let i = 0; i < 4; i++) wl.push([this.S.conn - (c.wheelSuspensionLength(i) ?? this.S.rest), c.wheelRotation(i) || 0, c.wheelSteering(i) || 0]);
    this.cur = { x: G2.x, y: G2.y, h: G2.h, q: { x: q.x, y: q.y, z: q.z, w: q.w }, yaw, pitch, roll, wl, ox: P.ox, oy: P.oy };
  }
  // Where it is drawn now (between the last two steps, by Physics3D's alpha): { x, y, h, yaw, pitch, roll, q, wl, v }
  pose() {
    const A = this.prev, Bc = this.cur;
    if (!Bc) return null;
    const k = this.P?.alpha ?? 1;
    if (!A || k >= 1 || Math.abs(dxOf(Bc.x, A.x)) > 4) return { ...Bc, v: this.v, steer: this.steer };
    const q = nlerp(A.q, Bc.q, k), [yaw, pitch, roll] = eulerYXZ(q);
    return { x: A.x + dxOf(Bc.x, A.x) * k, y: A.y + (Bc.y - A.y) * k, h: A.h + (Bc.h - A.h) * k, q, yaw, pitch, roll, wl: Bc.wl.map((w, i) => [A.wl[i][0] + (w[0] - A.wl[i][0]) * k, A.wl[i][1] + (w[1] - A.wl[i][1]) * k, w[2]]), v: this.v, steer: this.steer };
  }
  forward() { const q = this.body.rotation(), x = 2 * (q.x * q.z + q.w * q.y), z = 1 - 2 * (q.x * q.x + q.y * q.y), l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; }
  speed() { return this.v; }
  // The tile's ground, cached (a few hundred tiles)
  groundKind(x, y) {
    const k = `${Math.floor(x)},${Math.floor(y)}`, C = this.cache;
    let v = C.get(k);
    if (v === undefined) { if (C.size > 512) C.clear(); v = groundOf(this.game.world, x, y); C.set(k, v); }
    return v;
  }

  // ---------- what moves round it ----------
  // vehicles.js gives what moves near (movers(x, y, r): [{ key, x, y, r, h, kind, id, box? }]); each one a kinematic body,
  // moved where it is now; the ones gone are taken out
  syncMovers() {
    const P = this.P, R = P.R, list = this.game.vehicles?.movers?.(this.id, this.x, this.y, MOVER_R) || [], seen = new Set();
    for (const m of list) {
      seen.add(m.key);
      const L = P.toLocal(m.x, m.y, m.h ?? 0);
      let M = this.movers.get(m.key);
      if (!M) {
        const body = P.body(R.RigidBodyDesc.kinematicPositionBased().setTranslation(L.x, L.y, L.z).setRotation(quatYaw(m.a || 0)));
        const d = m.box ? R.ColliderDesc.cuboid(m.box[0], m.box[1], m.box[2]).setTranslation(0, m.box[1] + 0.1, m.box[3] || 0) : R.ColliderDesc.cylinder(0.9, m.r).setTranslation(0, 0.9, 0);
        const collider = P.collider(d.setFriction(0.5), body);
        M = { body, collider, kind: m.kind, id: m.id, off: 0 };
        this.movers.set(m.key, M);
        this.byHandle ||= new Map(); this.byHandle.set(collider.handle, m.key);
      } else {
        M.body.setNextKinematicTranslation(L);
        if (m.box) M.body.setNextKinematicRotation(quatYaw(m.a || 0));
      }
      M.kind = m.kind; M.id = m.id; M.conn = m.conn;
      if (M.off && this.game.time > M.off) { M.off = 0; M.collider.setEnabled(true); }
    }
    for (const [k, M] of this.movers) if (!seen.has(k)) { this.byHandle?.delete(M.collider.handle); P.remove(M.body); this.movers.delete(k); }
  }
  // A contact of the body with something (physics3d.js onContact): a player hit hard is thrown and let through
  contact(e) {
    if (!e.started) return;
    const key = this.byHandle?.get(e.other), M = key && this.movers.get(key);
    if (!M) return;
    const av = Math.abs(this.v);
    this.hits.push({ kind: M.kind, id: M.id, conn: M.conn, v: av, dir: this.forward(), sign: Math.sign(this.v) || 1 });
    if (M.kind === 'player' && av > KNOCK_V) {
      M.collider.setEnabled(false); M.off = this.game.time + 2;
      const lv = this.body.linvel(); this.body.setLinvel({ x: lv.x * 0.85, y: lv.y, z: lv.z * 0.85 }, true);
    }
  }

  // Lets go of its bodies and of the physics (the world goes when nobody holds it)
  stop() {
    this.gone = true;
    const P = this.P;
    if (P && this.ok) {
      for (const M of this.movers.values()) P.remove(M.body);
      P.remove(this.ctrl); P.remove(this.body);
    }
    this.movers.clear(); this.ok = false; this.P = null;
    Physics3D.release(this);
  }
}

// A vector of the world (Rapier's frame) in the body's: the conjugate of its rotation q applied to it
function toLocal(q, x, y, z) {
  const qx = -q.x, qy = -q.y, qz = -q.z, qw = q.w;
  const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z;
  return [ix * qw + iw * -qx + iy * -qz - iz * -qy, iy * qw + iw * -qy + iz * -qx - ix * -qz, iz * qw + iw * -qz + ix * -qy - iy * -qx];
}
// A dent into a list (cm, [x, y, z, d]): one closer than DENT_JOIN to it gets deeper instead; past DENTS_MOST the shallowest goes
export function addDent(list, n) {
  const out = list.map(q => q.slice()), j = out.findIndex(q => Math.hypot(q[0] - n[0], q[1] - n[1], q[2] - n[2]) < DENT_JOIN * 100);
  if (j >= 0) { out[j][3] = Math.min(DENT_DEEP, Math.max(out[j][3], n[3]) + Math.ceil(Math.min(out[j][3], n[3]) / 2)); return out; }
  out.push(n);
  if (out.length > DENTS_MOST) { let lo = 0; for (let i = 1; i < out.length; i++) if (out[i][3] < out[lo][3]) lo = i; out.splice(lo, 1); }
  return out;
}

function inertia(S, mass = S.mass) {
  const w = S.half[0] * 2, h = S.half[1] * 2 + 0.4, l = S.half[2] * 2, m = mass / 12;
  return [m * (h * h + l * l), m * (w * w + l * l), m * (w * w + h * h)];
}
const clamp01 = v => Math.max(0, Math.min(1, v));
// Towards want: up at most `inc`, down at most `dec` (signed: towards zero is down)
function ramp(cur, want, inc, dec, signed = false) {
  if (!signed) return want > cur ? Math.min(want, cur + inc) : Math.max(want, cur - dec);
  if (Math.abs(want) > Math.abs(cur) && Math.sign(want) === Math.sign(cur || want)) return want > cur ? Math.min(want, cur + inc) : Math.max(want, cur - inc);
  return want > cur ? Math.min(want, cur + dec) : Math.max(want, cur - dec);
}
function nlerp(a, b, k) {
  const d = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w, s = d < 0 ? -1 : 1;
  const x = a.x + (b.x * s - a.x) * k, y = a.y + (b.y * s - a.y) * k, z = a.z + (b.z * s - a.z) * k, w = a.w + (b.w * s - a.w) * k, l = Math.hypot(x, y, z, w) || 1;
  return { x: x / l, y: y / l, z: z / l, w: w / l };
}
