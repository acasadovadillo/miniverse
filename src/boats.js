// More boats (ROADMAP FASE 6 «Más barcos»; ?masbarcos=0, opciones.js: only the rowing boat, as before). Two more kinds on the
// rowing boat's own system (crew.js, world/scenes.js moorBoat): built the same way (B › Outside, in the water by the shore, at
// the workbench, with their plan from Lía or the fishing hamlets), moored the same way, shared by a couple the same way (the
// owner in the record, ui/blips.js and carry.js boatGuard), and two aboard the same way.
//   - sail: a sailing dinghy. It goes where the wind lets it (wind.js, the same wind for everybody): fastest across it, a
//     little slower running before it, and nearly nothing pointing into it (in irons, closer than ~35°): to go upwind, tack
//     (zig-zag across it). The stronger the wind, the faster; the walk key eases the sheet (slower), jog and sprint are alike.
//   - motor: a fishing motorboat with an outboard. Faster than rowing, louder (a put-put others hear too), and it burns fuel:
//     its tank (TANK l) is filled from a can of diesel (the cans of vehicles.js and fuelpump.js), poured aboard (E's other
//     action). Run dry, it is paddled slowly. A new one is built with an empty tank. The fuel stays with the moored boat.
// The kind goes in the moored boat's record (scenes.js moorBoat: sixth, the fuel seventh), in the player's save (bk, bf:
// entities.js) and in their state on the network (live.js bk): an old save, or this switch off, has only rowing boats.
// Each frame only numbers change: the gait (p.boatGait, entities.js) is one array reused.
import { apagada } from './opciones.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';
import { dxOf, nearX } from './world/planet.js';

export const MORE_BOATS = !apagada('masbarcos');
// kind → its item and buildable (items.js, buildables.js); the rowing boat has no kind (undefined): 'barca'
export const BOAT_ITEM = { sail: 'sailboat', motor: 'motorboat' };
export const boatKind = v => (MORE_BOATS && typeof v === 'string' && BOAT_ITEM[v] ? v : undefined);
export const boatItem = k => BOAT_ITEM[k] || 'barca';
export const TANK = 12;   // the outboard's tank, litres
const CAN_L = 10;   // a can of diesel (items.js FUEL_CAN_CL, in cl)
const BURN = 1 / 300;   // litres a metre at full throttle (a tank: ~3.6 km); walking pace, half
// The gaits ([walk, jog, sprint], before entities.js BOAT_MUL 1.4): the outboard's, and paddling one run dry
const MOTOR = [4, 7, 8.5], PADDLE = [1.2, 1.8, 1.8];
const SAIL = { top: 7, calm: 0.25, irons: 0.6, eased: 0.6 };
// How much of its best speed a dinghy makes, by how far off the wind it points (rad: 0 = straight into it, PI = running
// before it). Pure
export function sailPolar(off) {
  const H = Math.PI / 2;
  if (off < SAIL.irons) return 0.12;
  if (off < H) return 0.55 + 0.45 * (off - SAIL.irons) / (H - SAIL.irons);
  return 1 - 0.25 * (off - H) / H;
}
// The angle off the wind of a heading (fx, fy, unit) with the wind blowing TO (wx, wy, unit)
export const offWind = (fx, fy, wx, wy) => Math.acos(Math.max(-1, Math.min(1, -(fx * wx + fy * wy))));

const HEAR = 45;   // m: how far another's outboard is heard

export class Boats {
  constructor(game) { this.game = game; this.gait = [0, 0, 0]; this.reset(); }
  reset() { this.kind = undefined; this.px = this.py = 0; this.beat = 0; this.irons = 0; this.told = false; this.hintKey = ''; this.hintText = ''; this.flap = 0; }
  update(dt) {
    const g = this.game, p = g.player;
    if (!MORE_BOATS || !p) return;
    this.others(dt);
    const k = p.boat && !p.aboard ? boatKind(p.boatKind) : undefined;
    if (k !== this.kind) {
      this.kind = k; this.irons = 0; this.told = false; this.px = p.x; this.py = p.y;
      if (k === 'motor' && !(p.boatFuel > 0)) hud.toast(t('boat.motor.tank_empty'), 'warn');
    }
    if (!k) { p.boatGait = null; return; }
    p.boatGait = this.gait;
    const G = this.gait;
    if (k === 'sail') {
      const W = g.wind, off = offWind(p.face.x, p.face.y, W.x, W.y), v = SAIL.top * sailPolar(off) * (SAIL.calm + (1 - SAIL.calm) * (W.s || 0));
      G[0] = v * SAIL.eased; G[1] = G[2] = v;
      // (in irons with the keys down: the sail flaps; a while like that, a word on how to tack, once a trip)
      const going = p.moving;
      this.irons = going && off < SAIL.irons ? this.irons + dt : 0;
      if (this.irons > 0 && (this.flap -= dt) <= 0) { this.flap = 0.35 + Math.random() * 0.3; Audio.noiseHit(1800 + Math.random() * 600, 0.07, 0.06, 'highpass'); }
      if (this.irons > 2.5 && !this.told) { this.told = true; hud.toast(t('boat.sail.irons')); }
      return;
    }
    // (the outboard: what was run burns fuel; dry, the paddle)
    const moved = Math.hypot(dxOf(p.x, this.px), p.y - this.py);
    this.px = p.x; this.py = p.y;
    const fuel = p.boatFuel > 0, full = (Math.abs(p.vx) + Math.abs(p.vy)) > MOTOR[0] * 1.5;
    if (fuel && moved < 5) {
      p.boatFuel = Math.max(0, p.boatFuel - moved * BURN * (full ? 1 : 0.5));
      if (!(p.boatFuel > 0)) { hud.toast(t('boat.motor.ran_dry'), 'warn'); Audio.error?.(); }
    }
    const S = p.boatFuel > 0 ? MOTOR : PADDLE;
    G[0] = S[0]; G[1] = S[1]; G[2] = S[2];
    if (p.boatFuel > 0) this.putt(dt, Math.min(1, Math.hypot(p.vx, p.vy) / 8), 1);
  }
  // The outboard's put-put: one short low knock at a time, faster and louder with the throttle (k 0..1); vol: by distance
  putt(dt, k, vol) {
    if ((this.beat -= dt) > 0) return;
    this.beat = 0.11 - 0.06 * k;
    Audio.noiseHit(110 + 90 * k, 0.06, (0.1 + 0.14 * k) * vol, 'lowpass');
  }
  // Others' outboards, heard (their kind comes in their state: live.js bk). The nearest one only
  others(dt) {
    const g = this.game, p = g.player, L = g.live;
    if (!L?.joined || (p.boat && boatKind(p.boatKind) === 'motor' && p.boatFuel > 0)) return;
    let best = HEAR;
    for (const peer of L.others) { const e = peer.entity; if (e?.boat && e.boatKind === 'motor' && peer.sc === 'world') { const d = Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y); if (d < best) best = d; } }
    if (best < HEAR) this.putt(dt, 0.6, 1 - best / HEAR);
  }
  // Aboard a motorboat with a can of diesel, its tank not full: pouring it in (crew.js ownAction, E's other action)
  refuelAlt() {
    const g = this.game, p = g.player;
    if (!MORE_BOATS || !p?.boat || p.aboard || boatKind(p.boatKind) !== 'motor' || !(TANK - (p.boatFuel || 0) > 0.5) || !(g.inv?.count('fuel_can') > 0)) return undefined;
    return { text: t('boat.motor.refuel'), run: () => this.refuel() };
  }
  refuel() {
    const g = this.game, p = g.player;
    if (!p?.boat || !(g.inv.count('fuel_can') > 0)) return;
    g.inv.remove('fuel_can', 1);
    const left = g.inv.add('fuel_can_empty', 1);
    if (left) g.gather?.throwOut?.('fuel_can_empty', left);
    p.boatFuel = Math.min(TANK, (p.boatFuel || 0) + CAN_L);
    Audio.noiseHit(700, 0.4, 0.12, 'lowpass');
    hud.toast(t('boat.motor.refuelled', { l: Math.round(p.boatFuel) }));
    g.onSave?.();
  }
  // What the line under the screen says aboard: the tank, or the point of sail (only built again when it changes)
  hint() {
    const p = this.game.player, k = this.kind;
    if (!k || !p?.boat) return '';
    let key;
    if (k === 'motor') key = 'm' + Math.round(p.boatFuel || 0);
    else { const W = this.game.wind, off = offWind(p.face.x, p.face.y, W.x, W.y); key = off < SAIL.irons ? 's0' : off < 1.2 ? 's1' : off < 2.2 ? 's2' : 's3'; }
    if (key !== this.hintKey) {
      this.hintKey = key;
      this.hintText = k === 'motor' ? t('boat.motor.hint', { l: Math.round(p.boatFuel || 0), tank: TANK }) : t(`boat.sail.hint.${key[1]}`);
    }
    return this.hintText;
  }
}
