// Damage by part and breakdowns of the motor vehicles (ROADMAP FASE 6 «Daños por partes y averías»; ?averias=0, opciones.js:
// only the one damage of before, dm, and its dents). Pure numbers and rules: the driver's physics (drive.js) wears and breaks
// the parts and feels them; the workshop (workshop.js) mends them. Three parts besides the bodywork (the record's dm and dn,
// mended with the hammer as before), each a whole number of the vehicle's record (world/vehiclerec.js PARTS: absent is 0, so a
// record from before is as new):
//   pe  the engine's wear, 0..ENGINE_MOST: a hard blow to the front and the hours of running (more at high revs and already
//       worn); past ENGINE_EASE it gives less force and power (engineK, down to ENGINE_MIN of it), past SMOKE_FROM it smokes
//       from the bonnet while it runs (three/fx.js), it is slower to start (carengine.js startTries, as a battered one) and at
//       ENGINE_MOST it is seized: it no longer starts
//   ty  the flat tyres (TYRE's bits, the wheel's index in drive.js: 0 front left, 1 front right, 2 rear left, 3 rear right): a
//       hard blow on that corner, a hard landing, or a puncture on stony or wooded ground at speed. A flat one grips less, rolls
//       heavier, sits lower on its rim (a smaller radius), caps the speed (FLAT_VMAX) and pulls the steering to its side
//   lb  the broken lamps (LAMPS' bits): the front ones (headlamps and front fog) by a blow to the front, the rear ones (tail,
//       brake, reversing) by one behind. Broken, they do not light (three/carlights3d.js)
// Only the driver's game simulates it (drive.js), so only it breaks and wears them; it writes them with the record (vehicles.js
// stamp) and the host takes from a guest's copy only more damage (vehicles.js arbitrateVehicles), as dm. Mending: workshop.js.
import { apagada } from './opciones.js';

export const PARTS_ON = !apagada('averias');
export const ENGINE_MOST = 1000;
export const TYRE = { FL: 1, FR: 2, RL: 4, RR: 8 }, TYRES_ALL = 15;
export const LAMPS = { FRONT: 1, REAR: 2 }, LAMPS_ALL = 3;
export const PART_FIELDS = { pe: ENGINE_MOST, ty: TYRES_ALL, lb: LAMPS_ALL };
// The engine: none lost under ENGINE_EASE, down to ENGINE_MIN of its force at ENGINE_MOST; smoke from SMOKE_FROM
const ENGINE_EASE = 300, ENGINE_MIN = 0.4;
export const SMOKE_FROM = 450;
// A blow (a change of speed dv over CRASH_DV in one step, drive.js) to the front wears the engine ENGINE_PER a m/s more; lamps
// break from LAMP_DV, a tyre from TYRE_DV on its corner, from LAND_DV landing hard on the wheels
const ENGINE_PER = 22, LAMP_DV = 6, TYRE_DV = 8, LAND_DV = 9;
// Wear while it runs: WEAR_K a second per 1000 rpm (some 30 an hour of ordinary driving), WORN_K more once past SMOKE_FROM, and
// REDLINE_K more over REDLINE rpm
const WEAR_K = 0.004, WORN_K = 2, REDLINE = 3800, REDLINE_K = 3;
// A puncture: on these grounds, faster than PUNCTURE_V m/s, PUNCTURE_P a second (some one in ten minutes of hard driving)
const PUNCTURE_ON = new Set(['rocky', 'forest']), PUNCTURE_V = 8, PUNCTURE_P = 0.0015;
// A flat tyre: its grip, the rolling resistance added, its rim lower (m off the radius), the most speed (m/s) and the pull
// (rad of steering to its side, a front one; a rear one half)
export const FLAT = { mu: 0.55, crr: 0.05, sink: 0.06, vmax: 11, pull: 0.05 };

const int = (v, hi) => (Number.isInteger(v) && v > 0 ? Math.min(hi, v) : 0);
// The parts of a record (or of anything with pe, ty, lb), as whole numbers within their ranges
export const partsOf = r => ({ pe: int(Math.round(+r?.pe || 0), ENGINE_MOST), ty: int(r?.ty, TYRES_ALL), lb: int(r?.lb, LAMPS_ALL) });
export const anyFault = r => !!(r && (r.pe || r.ty || r.lb));
// How much of its force and power the engine gives with that wear
export const engineK = pe => (pe <= ENGINE_EASE ? 1 : 1 - (1 - ENGINE_MIN) * Math.min(1, (pe - ENGINE_EASE) / (ENGINE_MOST - ENGINE_EASE)));
export const seized = pe => pe >= ENGINE_MOST;
export const smokes = pe => pe >= SMOKE_FROM;
// The steering's pull of the flat tyres (positive: to the left, as drive.js steers)
export function pullOf(ty) {
  if (!ty) return 0;
  return ((ty & TYRE.FL ? 1 : 0) - (ty & TYRE.FR ? 1 : 0)) * FLAT.pull + ((ty & TYRE.RL ? 1 : 0) - (ty & TYRE.RR ? 1 : 0)) * FLAT.pull * 0.5;
}
const bitCount = n => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1) + ((n >> 3) & 1);
export const flats = ty => bitCount(ty || 0);

// A blow to P (the Drive: its pe, ty, lb changed in place): u the way to what it hit in the body's frame (x left, y up, z
// forwards; drive.js dent), dv its change of speed (m/s), crash its threshold. rnd as Math.random. true: a part changed
export function crashParts(P, u, dv, crash, rnd = Math.random) {
  const was = P.pe + P.ty * 7 + P.lb * 131, more = dv - crash;
  if (u[1] < -0.7) {   // (a hard landing: a tyre may burst)
    if (dv > LAND_DV && rnd() < 0.5) P.ty |= 1 << Math.floor(rnd() * 4);
  } else {
    if (u[2] > 0.45) { P.pe = Math.min(ENGINE_MOST, P.pe + Math.round(more * ENGINE_PER)); if (dv > LAMP_DV) P.lb |= LAMPS.FRONT; }
    else if (u[2] < -0.45 && dv > LAMP_DV) P.lb |= LAMPS.REAR;
    // (on a corner, or a side near a wheel: that tyre)
    if (dv > TYRE_DV && Math.abs(u[0]) > 0.3) P.ty |= 1 << ((u[2] >= 0 ? 0 : 2) + (u[0] > 0 ? 0 : 1));
  }
  return was !== P.pe + P.ty * 7 + P.lb * 131;
}
// Wear of a step of h s running at rpm on ground g at av m/s (P as above; P.wear: the fraction carried). true: a part changed
export function wearParts(P, h, rpm, g, av, rnd = Math.random) {
  let changed = false;
  if (rpm > 0 && P.pe < ENGINE_MOST) {
    P.wear = (P.wear || 0) + WEAR_K * rpm / 1000 * h * (P.pe >= SMOKE_FROM ? WORN_K : 1) * (rpm > REDLINE ? REDLINE_K : 1);
    if (P.wear >= 1) { const n = Math.floor(P.wear); P.wear -= n; P.pe = Math.min(ENGINE_MOST, P.pe + n); changed = true; }
  }
  if (av > PUNCTURE_V && PUNCTURE_ON.has(g) && P.ty !== TYRES_ALL && rnd() < PUNCTURE_P * h) {
    const i = Math.floor(rnd() * 4);
    if (!(P.ty & (1 << i))) { P.ty |= 1 << i; changed = true; }
  }
  return changed;
}

// ---------- mending (whoever runs the world; pure: the record r changed in place) ----------
// The spare part each part takes, and the engine wear one set of engine parts takes away (a whole overhaul: all of it)
export const PART_ITEM = { engine: 'engine_parts', tyre: 'spare_tyre', lamp: 'lamp_unit' };
export const ITEM_PART = { engine_parts: 'engine', spare_tyre: 'tyre', lamp_unit: 'lamp' };
export const needsFix = (r, part) => (part === 'engine' ? (r?.pe || 0) > 0 : part === 'tyre' ? !!(r?.ty) : part === 'lamp' ? !!(r?.lb) : false);
// Is that wheel's tyre (0-3, TYRE's order) flat?
export const flatAt = (r, wheel) => !!((r?.ty || 0) & (1 << wheel));
// One part mended: the engine overhauled (as new), one flat tyre changed (that wheel's, 0-3; none given: the first), one set
// of lamps (front first). false: nothing to do, or somebody drives it
export function fixPart(r, part, wheel = null) {
  if (!r || typeof r !== 'object' || r.by || !needsFix(r, part)) return false;
  if (part === 'engine') delete r.pe;
  else if (part === 'tyre') {
    const one = wheel === 0 || wheel === 1 || wheel === 2 || wheel === 3;
    if (one && !flatAt(r, wheel)) return false;
    const ty = one ? r.ty & ~(1 << wheel) : r.ty & (r.ty - 1);
    if (ty) r.ty = ty; else delete r.ty;
  }
  else { const lb = r.lb & (r.lb - 1); if (lb) r.lb = lb; else delete r.lb; }
  return true;
}
// The mechanic's whole job: every part and the bodywork (its damage and dents). false: nothing to do, or somebody drives it
export function fixAll(r) {
  if (!r || typeof r !== 'object' || r.by || !(anyFault(r) || r.dm || r.dn)) return false;
  for (const f of ['pe', 'ty', 'lb', 'dm', 'dn']) delete r[f];
  return true;
}
// What the mechanic asks for it, in coins: the parts and his hours
export const MECHANIC = { engine: 45000, enginePer: 60, tyre: 11500, lamp: 20000, bodyPer: 90, call: 3500 };
export function mechanicPrice(r) {
  const P = partsOf(r), dm = Math.max(0, Math.min(1000, Math.round(+r?.dm || 0)));
  if (!(P.pe || P.ty || P.lb || dm || r?.dn)) return 0;
  return Math.round(MECHANIC.call + (P.pe ? MECHANIC.engine + P.pe * MECHANIC.enginePer : 0) + flats(P.ty) * MECHANIC.tyre + flats(P.lb) * MECHANIC.lamp + dm * MECHANIC.bodyPer);
}

// ---------- tuning (workshop.js: fitted at the bench with the vehicle on the lift; the record's tu and pc) ----------
// Each upgrade once, and for good: its bit, what it takes (materials) and what Bruno asks for the work (coins)
//   engine  a head skimmed, the timing and the jets: PULL more force and power (and the fuel that goes with it)
//   tyres   four all-terrain ones: off the road more grip, less sinking in and a little faster; on it, a little less grip and noisier
//   springs stiffer and better damped: it leans and wallows less, and takes a heavy load better
export const TUNE = {
  engine: { bit: 1, cost: [['engine_parts', 1], ['lingote_cobre', 2]], coins: 90000 },
  tyres: { bit: 2, cost: [['spare_tyre', 4]], coins: 8000 },
  springs: { bit: 4, cost: [['lingote_hierro', 6]], coins: 24000 },
};
export const TUNES = Object.keys(TUNE);
export const tuned = (r, what) => !!((r?.tu || 0) & TUNE[what].bit);
const PULL = 1.1, AT = { road: { mu: 0.95, crr: 1.15, vmax: 1 }, ice: { mu: 1, crr: 1, vmax: 1 }, off: { mu: 1.15, crr: 0.85, vmax: 1.15 } }, SPRING = 1.3, DAMP = 1.15;
export const pullK = tu => (tu & TUNE.engine.bit ? PULL : 1);
// (the ground g's numbers as those tyres feel it: the same object with the factory ones; else one made here, for each ground
// once: drive.js asks for it when the ground changes)
export function tyreGround(tu, g, kind) { if (!(tu & TUNE.tyres.bit)) return g; const k = AT[kind] || AT.off; return { ...g, mu: g.mu * k.mu, crr: g.crr * k.crr, vmax: g.vmax * k.vmax }; }
export const springK = tu => (tu & TUNE.springs.bit ? { stiff: SPRING, damp: DAMP } : { stiff: 1, damp: 1 });
// The paints: their names (parts.paint.<id>) and colours; the record's pc is the place in the list, 0 its own colour
export const PAINTS = [['own', null], ['white', '#e2dfd6'], ['black', '#1a1b1d'], ['silver', '#8d9193'], ['red', '#8e231d'], ['navy', '#24436b'], ['green', '#2f5638'], ['ochre', '#b5852f']];
export const PAINT_JOB = { cost: [['piedra', 2]], coins: 120000 };
export const paintOf = pc => PAINTS[pc]?.[1] || null;
// One upgrade fitted (the record changed in place), or painted (v: the colour). false: it has it already, or somebody drives it
export function fitTune(r, what, v = 0) {
  if (!r || typeof r !== 'object' || r.by) return false;
  if (what === 'paint') {
    if (!Number.isInteger(v) || v < 0 || v >= PAINTS.length || v === (r.pc || 0)) return false;
    if (v) r.pc = v; else delete r.pc;
    return true;
  }
  if (!Object.prototype.hasOwnProperty.call(TUNE, what) || tuned(r, what)) return false;
  r.tu = (r.tu || 0) | TUNE[what].bit;
  return true;
}
