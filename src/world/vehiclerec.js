// Where the world keeps its vehicles (Phase 0 of the expansion, ROADMAP.md: the saving has a place for them before the first
// one, the 4x4 of Phase 1, is driven). As the moored boats (d.boats) and the pushed wheelbarrows and carts (d.pushed, barrow.js):
// in the chunk the vehicle stands on, so it is saved with the world (live.js worldOf: the chunks' deltas), comes back after a
// restart, and goes to the other players as any change of a chunk (livesync.js diffChunk: one op per vehicle, never the whole
// layer, so two vehicles of one chunk changed at once by two players do not undo each other).
//
//   d.vehicles[id] = { k, x, y, a, f, dm, o, by, … }
//     k   its kind, the id of BRANDS (brands.js: 'offroad', 'hatch'); never a brand's name, which is only drawn. A game that does
//         not know a kind keeps the record and drives it as a 4x4 (drive.js specOf), drawing nothing for it
//     x y where it stands (m, the game's ground coordinates); a: where it faces (rad, as the cart's yaw)
//     f   fuel (integer centilitres: no decimals in what is counted, as the money)
//     dm  damage, 0..1000 (integer)
//     dn  its dents, where it was hit (drive.js): [[x, y, z, d], …] at most DENTS_MOST, each its place on the body in the model's
//         frame (cm: x left, y up, z forwards; three/vehicle3d.js) and how deep (cm, 1..DENT_DEEP). None: as new
//     o   whose it is (a player's id; none: nobody's)
//     by  who drives it now (a player's id), while somebody does: as d.pushed's by, the host arbitrates it in Phase 1
//   Its parts and switches (PLAN-coche-interior §2, «Dónde viaja cada estado»): whole numbers, each up to CTL's; a field at 0 is
//   not written (absent is 0), so a record without them is as before. The driver writes them with the record (vehicles.js
//   arbitrateVehicles' whitelist); anybody else asks whoever runs the world with the claim vehicle_ctl, always with the final
//   value (never "the next one"): the last one wins
//     dr  open: the doors, the tailgate, the bonnet, the glovebox (DOOR's bits; a door's bit is 1 << its index in doors())
//     wn  windows down (WINDOW's bits, one per front and rear seat; the high four kept for broken ones, later)
//     lk  1: locked. Only by its owner or their couple; one of nobody's (the village's) never
//     lt  lamps left on while parked (LAMP's bits: the hazards, the dipped headlamps…; put out when the world loads)
//     en  1: its engine runs (put to 0 when the world loads)
//     rd  the radio's station (1..RADIO_MOST); absent: off
//     ab  1: nobody at the wheel, though by still simulates it (let go of while moving: it rolls on to a stop)
//     mu  how muddy or dusty it is (1..100; drive.js, by the ground it is driven on; less in the rain or a ford, and washed with
//         a watering can: vehicles.js wash, only ever less from outside); mw the minute (Date.now() / 60000) its mud was last
//         wet (mud.js: fresh, dark and glossy; drying, pale dust). Only looks: three/vehicle3d.js setVehicleMud
//   Its parts' faults (carparts.js, ROADMAP FASE 6; whole numbers, absent is 0: as new): pe the engine's wear (0..1000), ty its
//   flat tyres (bits by wheel), lb its broken lamps (1 front, 2 rear). The driver writes them with the record (only more, from a
//   guest: vehicles.js arbitrateVehicles); mended by whoever decides (workshop.js)
//   What was fitted at a workshop (carparts.js TUNE, workshop.js; absent: as it left the factory): tu the upgrades (bits: 1 the tuned
//   engine, 2 all-terrain tyres, 4 stiffer springs), pc its paint (1.. PAINTS' colours, 0 its own). Written only by whoever decides
//   (the claim vehicle_tune); an older game keeps them and does nothing with them
//   Any other field is kept as it is (what a newer version adds: an older game moves the vehicle without losing it).
//
// What is kept in it (the glovebox, the boot, the big things, and their locks: PLAN-coche-interior T6) lives OUT of the record, in
// another field of the same chunk:
//   d.vehicleBox[id] = { gb, bt, bl, gbBy, btBy, … }   (nothing in it yet: T6 fills it)
// so the driver's record, written again every few seconds (vehicles.js stamp) and sent to everybody, never carries nor undoes
// it, and it is written only when what is in it changes. It is saved with the chunk as any field and goes to the others as any
// change of a chunk (one op per vehicle: livesync.js diffChunk). When the vehicle is put in another chunk (putVehicle with
// from: parked, swept), its entry goes with it; one with nothing in it is never written (an empty map is taken away).
//
// A vehicle being driven keeps its record where it was, written again when it stops or every few seconds (Phase 1 decides how
// often): its live position goes with the driver's state ('st'), many times a second, as the horse's and the cart's do. A record
// changed here draws nothing of the chunk again (live.js applyChunk: 'vehicles' is one of the fields that do not rebuild it):
// its model is the vehicle's own (three/vehicle3d.js).
import { CHUNK } from './gen.js';
import { wrapIndex, wrapX } from './planet.js';

export const VEHICLES = 'vehicles';   // (the chunk's field)
export const VEHICLE_BOX = 'vehicleBox';   // (the chunk's field of what is kept in them, above)
const ID_RE = /^[A-Za-z0-9_-]{1,24}$/, KIND_RE = /^[a-z][a-z0-9_]{0,23}$/, WHO_MOST = 80;
export const DENTS_MOST = 6, DENT_DEEP = 16;
// The record's parts and switches (above): each one's highest value. Their bits, in one place
export const DOOR = { FL: 1, FR: 2, RL: 4, RR: 8, TAIL: 16, BONNET: 32, GLOVEBOX: 64 };
export const WINDOW = { FL: 1, FR: 2, RL: 4, RR: 8 };
export const WINDOW_OF_SEAT = [WINDOW.FL, WINDOW.FR, WINDOW.RL, WINDOW.RR, 0];   // (the rear middle seat has none)
export const RADIO_MOST = 15;
export const CTL = { dr: 127, wn: 255, lk: 1, lt: 0xffff, en: 1, rd: RADIO_MOST, ab: 1, mu: 100, mw: 0x7fffffff };
export const CTL_FIELDS = Object.keys(CTL);
// The parts' faults (above; carparts.js PART_FIELDS): each one's highest value
export const PARTS = { pe: 1000, ty: 15, lb: 3 };
const FITTED = ['tu', 'pc'], FITTED_MOST = 0xffff;
// The lamps, the indicators and the horn: the bits of the driver's 'vh' l (vehicles.js; sent at once when it changes) and of the
// record's lt. The horn sounds from when its bit goes to 1 until it is 0 again. Two more switches of the driver's ride in it
// (carcabin.js, never left on parked): WIPE_OFF, the wipers switched off (else they sweep by themselves in the rain with the
// engine running), and HEATER, the heater on
export const LAMP = { BRAKE: 1, REVERSE: 2, IND_L: 4, IND_R: 8, HAZARD: 16, LOW: 32, HIGH: 64, FOG: 128, HORN: 256, INTERIOR: 512, WIPE_OFF: 1024, HEATER: 2048 };
export const LAMP_MOST = 0xffff;
// The indicators and hazards blink at BLINK_HZ, their phase from the world's clock (world.clock: the same in every game of a
// world), so everybody sees them lit together and hears the same tick
export const BLINK_HZ = 1.5;
export const blinkOn = clock => Number.isFinite(clock) && Math.floor(clock * BLINK_HZ * 2) % 2 === 0;
// The lamps lit now of a field of LAMP's bits at the world's clock: the indicators only in the lit half (the hazards: both)
export function lampsNow(l, clock) {
  const n = Number.isInteger(l) ? l & LAMP_MOST : 0, ind = (n & LAMP.HAZARD ? LAMP.IND_L | LAMP.IND_R : n & (LAMP.IND_L | LAMP.IND_R));
  return (n & ~(LAMP.IND_L | LAMP.IND_R | LAMP.HAZARD)) | (blinkOn(clock) ? ind : 0);
}
// One of the fields above from outside: its whole number within its range, else 0 (absent)
export const ctlValue = (f, v) => (Object.prototype.hasOwnProperty.call(CTL, f) && Number.isInteger(v) && v > 0 && v <= CTL[f] ? v : 0);
// The most seats any kind has (drive.js SPEC.seats: a player's st.vs seat is an index under it; live.js)
export const SEATS_MOST = 5;
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(v)));
export const validVehicleId = id => typeof id === 'string' && ID_RE.test(id) && id !== '__proto__';
// The chunk's key of a point (the same as the world's deltas: x wrapped round the planet)
export const vehicleChunk = (x, y) => `${wrapIndex(Math.floor(x / CHUNK), CHUNK)},${Math.floor(y / CHUNK)}`;

// A record from outside (a save, the network), whole and within its limits, or null. Unknown fields stay as they are
export function cleanVehicle(r) {
  if (!isMap(r) || typeof r.k !== 'string' || !KIND_RE.test(r.k) || !Number.isFinite(r.x) || !Number.isFinite(r.y)) return null;
  const o = { ...r, x: Math.round(r.x * 100) / 100, y: Math.round(r.y * 100) / 100, a: Number.isFinite(r.a) ? Math.round(r.a * 100) / 100 : 0 };
  if (r.f !== undefined) { if (Number.isFinite(r.f)) o.f = int(r.f, 0, 1e7); else delete o.f; }
  if (r.dm !== undefined) { if (Number.isFinite(r.dm)) o.dm = int(r.dm, 0, 1000); else delete o.dm; }
  if (r.dn !== undefined) { const dn = cleanDents(r.dn); if (dn.length) o.dn = dn; else delete o.dn; }
  for (const k of ['o', 'by']) if (r[k] !== undefined && !(typeof r[k] === 'string' && r[k] && r[k].length <= WHO_MOST)) delete o[k];
  for (const f of CTL_FIELDS) if (r[f] !== undefined) { const v = ctlValue(f, r[f]); if (v) o[f] = v; else delete o[f]; }
  for (const f in PARTS) if (r[f] !== undefined) { const v = Number.isFinite(r[f]) ? int(r[f], 0, PARTS[f]) : 0; if (v) o[f] = v; else delete o[f]; }
  for (const f of FITTED) if (r[f] !== undefined && !(Number.isInteger(r[f]) && r[f] > 0 && r[f] <= FITTED_MOST)) delete o[f];
  if (!o.o) delete o.lk;   // (nobody's: never locked)
  if (!o.by) delete o.ab;
  return o;
}

// Dents from outside: whole numbers within the body (a few metres), at most DENTS_MOST, the bad ones left out
export function cleanDents(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const q of v) {
    if (out.length >= DENTS_MOST) break;
    if (Array.isArray(q) && q.length >= 4 && q.slice(0, 4).every(Number.isFinite)) out.push([int(q[0], -300, 300), int(q[1], -50, 400), int(q[2], -400, 400), int(q[3], 1, DENT_DEEP)]);
  }
  return out;
}

// The vehicles of one chunk: [[id, record]] (only the ones that look whole)
export function vehiclesIn(world, cx, cy) {
  const V = world.delta(cx, cy)?.[VEHICLES];
  if (!isMap(V)) return [];
  const out = [];
  for (const [id, r] of Object.entries(V)) { const c = validVehicleId(id) && cleanVehicle(r); if (c) out.push([id, c]); }
  return out;
}
// Where a vehicle is: { key, rec } or null. Looks at every chunk with changes: for loading and tests, not for every frame
export function findVehicle(world, id) {
  for (const [key, d] of world.deltas) { const r = isMap(d?.[VEHICLES]) ? d[VEHICLES][id] : undefined; if (r && !key.startsWith('u:')) { const rec = cleanVehicle(r); if (rec) return { key, rec }; } }
  return null;
}
// Writes a vehicle where its record says it stands (and takes it from the chunk it was in, from: that chunk's key, if it moved).
// Saved and sent as a change of the chunk without making it again (world.note). Returns the chunk's key, or null if not valid
export function putVehicle(world, id, rec, from = null) {
  const r = validVehicleId(id) && cleanVehicle({ ...rec, x: wrapX(rec?.x) });
  if (!r) return null;
  const key = vehicleChunk(r.x, r.y), [cx, cy] = key.split(',').map(Number);
  if (from && from !== key) { removeVehicle(world, id, from); moveVehicleBox(world, id, from, key); }
  const d = world.delta(cx, cy, true);
  (isMap(d[VEHICLES]) ? d[VEHICLES] : (d[VEHICLES] = {}))[id] = r;
  world.note(cx, cy);
  return key;
}
// What is kept in one (its d.vehicleBox entry in the chunk key, the world's object) or null
export function vehicleBoxOf(world, id, key) { const B = key && world.deltas.get(key)?.[VEHICLE_BOX]; return isMap(B) && isMap(B[id]) ? B[id] : null; }
// Its entry from chunk from to chunk to (the vehicle moved there). true if there was one
export function moveVehicleBox(world, id, from, to) {
  const B = world.deltas.get(from)?.[VEHICLE_BOX];
  if (!isMap(B) || !Object.prototype.hasOwnProperty.call(B, id) || from === to) return false;
  const v = B[id];
  delete B[id];
  if (!Object.keys(B).length) delete world.deltas.get(from)[VEHICLE_BOX];
  const [fx, fy] = from.split(',').map(Number);
  world.note(fx, fy);
  if (isMap(v) && Object.keys(v).length) {
    const [tx, ty] = to.split(',').map(Number), d = world.delta(tx, ty, true);
    (isMap(d[VEHICLE_BOX]) ? d[VEHICLE_BOX] : (d[VEHICLE_BOX] = {}))[id] = v;
    world.note(tx, ty);
  }
  return true;
}
// Takes it off the world (key: its chunk's, if known). true if it was there
export function removeVehicle(world, id, key = findVehicle(world, id)?.key) {
  if (!key) return false;
  const [cx, cy] = key.split(',').map(Number), d = world.delta(cx, cy), V = d?.[VEHICLES];
  if (!isMap(V) || !Object.prototype.hasOwnProperty.call(V, id)) return false;
  delete V[id];
  world.note(cx, cy);
  return true;
}
