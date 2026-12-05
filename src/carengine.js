// A vehicle's engine started and stopped at will (docs/planes/PLAN-coche-interior.md T8). Getting in at the wheel no longer
// starts it: the first W does (as GTA), or K tapped; K tapped with it running stops it (to listen to the radio, to wait). A
// battered one (the record's dm) or one in the cold (body.js airC) takes 1-3 tries of the starter (startTries) before it
// catches; between them the starter rests a moment. Its state is the record's en (world/vehiclerec.js), written by its driver
// through vehicles.ctl and with its record; getting out with E stops it (vehicles.js getOut), but the vehicle's menu (E held)
// can leave it running. One left running with nobody at the wheel:
//   - whoever runs the world burns its fuel at idle (idleBurn, from vehicles.js sweep), writing the record about every
//     IDLE_WRITE s while somebody is near it (and at once when the tank runs dry: then it dies, en 0);
//   - every game hears it idling where it stands within earshot (idleVoices: enginesound.js remote voices at idle, from the
//     record's en; no 'vh' needed);
//   - when the world loads, every engine is put out (vehicles.js parkOwn): none idles for ever unseen.
import { register } from './carkeys.js';
import { registerVehicleMenu } from './ui/vehiclewheel.js';
import { t } from './i18n.js';
import { create as engineVoice, engineOf, HEAR, CRANK } from './enginesound.js';
import { fuelBurn, specOf } from './drive.js';
import { dxOf } from './world/planet.js';

export const IDLE_WRITE = 60;     // s between two writes of an idling one's fuel (only while somebody is near it)
export const IDLE_NEAR = HEAR.far;   // m: "near" it, for that write
const REST = 0.45;                // s the starter rests between two tries
const COLD_C = 3, COLD_RANGE = 13;   // °C: colder than COLD_C makes starting harder, the most at COLD_C - COLD_RANGE
// How many tries of the starter it takes to catch (1..3): a battered engine (dm over 500 of 1000) or a cold one (airC, °C) is
// worse; rnd as Math.random (the tests give their own). And how long each try cranks (s)
export function startTries(dm = 0, airC = 15, rnd = Math.random) {
  const bad = badness(dm, airC);
  let n = 1;
  for (let i = 0; i < 2; i++) if (rnd() < bad * 0.45) n++;
  return n;
}
export const crankFor = (dm = 0, airC = 15) => +(CRANK.d + 0.5 * badness(dm, airC)).toFixed(2);
function badness(dm, airC) { return Math.max(0, Math.min(1, ((+dm || 0) - 500) / 500)) + (Number.isFinite(airC) ? Math.max(0, Math.min(1, (COLD_C - airC) / COLD_RANGE)) : 0); }

// The starter of the one this player drives: off → crank (d s) → rest → crank… → on. step() each frame says what happened:
// '' nothing, 'crank' another try begins, 'failed' a try did not catch, 'caught' it runs
export class Ignition {
  constructor() { this.state = 'off'; this.t = 0; this.tries = 0; this.need = 1; this.d = CRANK.d; }
  get busy() { return this.state === 'crank' || this.state === 'rest'; }
  get last() { return this.tries >= this.need; }   // (the try going on is the one that catches)
  begin(need, d) { this.state = 'crank'; this.t = 0; this.tries = 1; this.need = Math.max(1, need | 0); this.d = d; }
  stop() { this.state = 'off'; this.t = 0; }
  on() { this.state = 'on'; }
  step(dt) {
    if (this.state === 'crank') {
      if ((this.t += dt) < this.d) return '';
      this.t = 0;
      if (this.last) { this.state = 'on'; return 'caught'; }
      this.state = 'rest'; return 'failed';
    }
    if (this.state === 'rest') {
      if ((this.t += dt) < REST) return '';
      this.t = 0; this.tries++; this.state = 'crank';
      return 'crank';
    }
    return '';
  }
}

let ON = null;   // (the game's vehicles: K and the menu's entries, registered once, act on them)
function keysOnce() {
  if (keysOnce.done) return;
  keysOnce.done = true;
  register('KeyK', { tap: () => ON?.engineKey() });
  registerVehicleMenu({ id: 'engine', label: () => (ON?.engineRuns() ? t('vehicle.stop_engine') : t('vehicle.start')), show: c => c.seat === 0, run: () => ON?.engineKey() });
  registerVehicleMenu({ id: 'out_running', label: 'vehicle.out_running', show: c => c.seat === 0 && !!ON?.engineRuns(), run: () => ON?.getOut(false, { engine: true }) });
}
export function engineKeys(vehicles) { ON = vehicles; keysOnce(); }

// (whoever runs the world, every sweep) The ones left running with nobody at the wheel burn at idle: written every IDLE_WRITE s
// while somebody is near, or at once when the tank is dry (the engine dies). burnt: id → { t } (the last write's game time)
export function idleBurn(V, now) {
  const B = V.idleAt;
  for (const { id, rec } of V.list) {
    if (!rec.en || rec.by) { B.delete(id); continue; }
    if (!B.has(id)) { B.set(id, now); continue; }
    const since = now - B.get(id), f = Number.isFinite(rec.f) ? rec.f : null;
    if (f === null || since <= 0) continue;
    const S = specOf(rec.k), left = Math.max(0, Math.round(f - fuelBurn(engineOf(S.engine).engine.idle, 0, 0, S) * since));
    if (left > 0 && !(since >= IDLE_WRITE && someoneNear(V, rec))) continue;
    const r = V.raw(id);
    if (!r) continue;
    const next = { ...r, f: left };
    if (!left) delete next.en;
    V.write(id, next);
    B.set(id, now);
  }
}
function someoneNear(V, rec) {
  const g = V.game, p = g.player, near = (x, y) => Math.hypot(dxOf(rec.x, x), rec.y - y) < IDLE_NEAR;
  if (p && g.scene === g.world && near(p.x, p.y)) return true;
  if (g.live?.joined) for (const peer of g.live.peers.values()) { const at = peer.playing && peer.sc === 'world' && (Array.isArray(peer.at) ? peer.at : peer.entity ? [peer.entity.x, peer.entity.y] : null); if (at && near(at[0], at[1])) return true; }
  return false;
}

// (every game) The ones idling with nobody at the wheel, heard where they stand: a remote voice at idle each, within earshot
// (none for one driven, whose 'vh' says its engine). voices: id → voice
export function idleVoices(V) {
  const g = V.game, p = g.player, L = V.idleEng, here = !!p && g.scene === g.world && !V.off;
  // (a driver's voice still going when it is parked running is handed over here by vehicles.js sound, or by stopDrive: one voice)
  for (const { id, rec } of V.list) {
    const P = here && rec.en && !rec.by ? V.shown.get(id) || V.parkedPose(id, rec) : null;
    let v = L.get(id);
    if (!P || Math.hypot(dxOf(P.x, p.x), P.y - p.y) > HEAR.far + 10) { if (v) { v.stop(); L.delete(id); } continue; }
    const ek = specOf(rec.k).engine;
    if (!v) L.set(id, (v = engineVoice({ remote: true, kind: ek })));
    v.at(P.x, P.y, P.h + 0.6).set(engineOf(ek).engine.idle, 0, 0);
  }
  for (const [id, v] of L) if (!V.list.some(e => e.id === id)) { v.stop(); L.delete(id); }
}
