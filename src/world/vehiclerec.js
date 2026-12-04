// Where the world keeps its vehicles (Phase 0 of the expansion, ROADMAP.md: the saving has a place for them before the first
// one, the 4x4 of Phase 1, is driven). As the moored boats (d.boats) and the pushed wheelbarrows and carts (d.pushed, barrow.js):
// in the chunk the vehicle stands on, so it is saved with the world (live.js worldOf: the chunks' deltas), comes back after a
// restart, and goes to the other players as any change of a chunk (livesync.js diffChunk: one op per vehicle, never the whole
// layer, so two vehicles of one chunk changed at once by two players do not undo each other).
//
//   d.vehicles[id] = { k, x, y, a, f, dm, o, by, … }
//     k   its kind, the id of BRANDS (brands.js: 'offroad'); never a brand's name, which is only drawn
//     x y where it stands (m, the game's ground coordinates); a: where it faces (rad, as the cart's yaw)
//     f   fuel (integer centilitres: no decimals in what is counted, as the money)
//     dm  damage, 0..1000 (integer)
//     o   whose it is (a player's id; none: nobody's)
//     by  who drives it now (a player's id), while somebody does: as d.pushed's by, the host arbitrates it in Phase 1
//   Any other field is kept as it is (what a newer version adds: an older game moves the vehicle without losing it).
//
// A vehicle being driven keeps its record where it was, written again when it stops or every few seconds (Phase 1 decides how
// often): its live position goes with the driver's state ('st'), many times a second, as the horse's and the cart's do. A record
// changed here draws nothing of the chunk again (live.js applyChunk: 'vehicles' is one of the fields that do not rebuild it):
// its model is the vehicle's own (three/vehicle3d.js).
import { CHUNK } from './gen.js';
import { wrapIndex, wrapX } from './planet.js';

export const VEHICLES = 'vehicles';   // (the chunk's field)
const ID_RE = /^[A-Za-z0-9_-]{1,24}$/, KIND_RE = /^[a-z][a-z0-9_]{0,23}$/, WHO_MOST = 80;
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
  for (const k of ['o', 'by']) if (r[k] !== undefined && !(typeof r[k] === 'string' && r[k] && r[k].length <= WHO_MOST)) delete o[k];
  return o;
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
  if (from && from !== key) removeVehicle(world, id, from);
  const d = world.delta(cx, cy, true);
  (isMap(d[VEHICLES]) ? d[VEHICLES] : (d[VEHICLES] = {}))[id] = r;
  world.note(cx, cy);
  return key;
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
