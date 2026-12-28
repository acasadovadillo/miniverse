// A vehicle's lamps drawn (docs/planes/PLAN-coche-interior.md T4), each frame for every vehicle near (vehicles3d.js calls it
// after posing each one), from its LAMP bits (vehicles.js lampsLit: its driver's 'vh' l, the record's lt parked, the blinking
// from the world's clock). Cheap by design (the plan's five rules):
//   1. every lamp is the emissive of its model's one lights mesh: a mask per copy (vehicle3d.js setLights: a uniform, written
//      only when it changes), never a program of its own. The dials' faces are backlit at night with someone at the wheel,
//      the dome light is on with a door open; the needles follow the speed and the fuel (only within INNER_NEAR)
//   2. halos (glow.js, the same instanced mesh as the street lamps') round the headlamps, the tail and brake lamps, the
//      indicators, the reversing and the fog lamps: dimmer as the lamp turns away from the camera, only at night
//   3. a pool of light on the ground ahead (glow.js pool, an ellipse: its axis and its two radii): short with the dipped beam,
//      long and stronger with the full one; a red one behind when braking, a white one reversing. Everybody sees them
//   4. ONE of the engine's six PointLights borrowed (world3d.js vehicleLights) by the own vehicle, or the nearest lit one to
//      the camera, at night with its headlamps on: some metres ahead, low; noRoom (engine.js lightBoxes: no rooms worked
//      out for a light moving at 25 m/s), borrow (engine.js updateLights: it gets its slot first)
//   5. never a SpotLight (a new kind of light: every program made again, and lit in every pixel)
// With no vehicle near nothing runs (vehicles3d.js does not call it); by day nothing of 2-4 is worked out.
// Night headlamps (ROADMAP FASE 2 «Faros de noche», ?faros=0: as before): a second of the six lights may be borrowed, by the
// nearest other lit vehicle (the own one still first: it only takes the slot a farther street lamp had, so no new light and
// no new program), and a driving stagecoach's two lamps glow at night (halos only). The headlamps coming on by themselves
// at the wheel are ../carlights.js's (the driver's bits, seen by everybody)
import * as THREE from 'three';
import { setLights, setOpen, LIGHT, FN, LAMP_NIGHT } from './vehicle3d.js';
import { LAMP, DOOR } from '../world/vehiclerec.js';
import { specOf } from '../drive.js';
import { apagada } from '../opciones.js';
import { PARTS_ON } from '../carparts.js';

const NIGHT_MIN = 0.04;                 // the view's night under this: no halos, pools nor borrowed light
const BORROW_NIGHT = 0.25, BORROW_NEAR = 45;   // (the borrowed light: from this much night, a vehicle this near the camera)
const FAST = { coupe: 280, supercar: 320 };   // (a sports car's speedometer goes further)
const SPEED_FULL = 120, DASH_NIGHT = 0.25;     // (the speedometer's needle at its end at SPEED_FULL km/h; the dials lit from DASH_NIGHT)
const LOW_FUEL = 0.12, BAD_DM = 700;
const LIT_LAMPS = LIGHT.low | LIGHT.high | LIGHT.fog | LIGHT.tail | LIGHT.brake | LIGHT.reverse;
const DOORS = DOOR.FL | DOOR.FR | DOOR.RL | DOOR.RR | DOOR.TAIL;
const FAROS = !apagada('faros');
const BEAMS = FAROS ? 2 : 1;            // (borrowed lights at most: the own one and the nearest other)
// The stagecoach's lamps (coachgeo.js: at the box's front corners, model space) and their halo
const COACH_LAMPS = [[-0.845, 1.95, 1.3], [0.845, 1.95, 1.3]], COACH_HALO = { c: new THREE.Color(1, 0.72, 0.38), r: 0.32, i: 2.2 };
// Each lamp's halo: its bit(s) in the mask, its colour (linear), radius (m) and strength (glow.js intensity) lit, and m: its
// colour scaled down (the coloured ones: a halo is added on top of the lamp after the tone mapping, and a strong one turns
// amber yellow and red pink); the headlamps full beam and the tail lamps braking are bigger and stronger
const C = (r, g, b) => new THREE.Color(r, g, b);
const HALO = {
  [FN.head]: { c: C(1, 0.9, 0.74), r: 0.42, i: 3, rHi: 0.75, iHi: 5 },
  [FN.ind_l]: { bit: LIGHT.indL, c: C(1, 0.2, 0), r: 0.3, i: 1.4, m: 0.45 },
  [FN.ind_r]: { bit: LIGHT.indR, c: C(1, 0.2, 0), r: 0.3, i: 1.4, m: 0.45 },
  [FN.tail]: { c: C(1, 0.02, 0.01), r: 0.2, i: 0.6, rHi: 0.36, iHi: 2, m: 0.8 },
  [FN.reverse]: { bit: LIGHT.reverse, c: C(1, 0.97, 0.9), r: 0.3, i: 2 },
  [FN.fog_front]: { bit: LIGHT.fog, c: C(1, 0.9, 0.7), r: 0.3, i: 2 },
  [FN.fog_rear]: { bit: LIGHT.fog, c: C(1, 0.02, 0.01), r: 0.3, i: 2, m: 0.8 },
};
// The pools on the ground: where (m ahead of its middle; minus: behind), its radii across and along, and its colour (with
// its strength: glow.js multiplies by 0.22). Ahead, well past the bonnet: from the chase camera the body hides the ground
// up to some 15 m in front of it
const POOL = {
  low: { z: 10, w: 3.4, l: 8.5, c: C(3.2, 2.9, 2.4) },
  high: { z: 16, w: 4.4, l: 14, c: C(4, 3.7, 3.1) },
  brake: { z: -3.1, w: 1.4, l: 1.1, c: C(1.6, 0.03, 0.02) },
  reverse: { z: -3.4, w: 1.5, l: 1.3, c: C(1.4, 1.35, 1.25) },
};
// The borrowed light: m ahead, over the ground, its reach and strength (dipped / full): far enough ahead to light the road
// in front, not the vehicle's sides nor behind it
const BEAM = { z: 8.5, zHi: 11, up: 0.8, range: 10, rangeHi: 14, i: 3.4, iHi: 4.8, color: '#ffe6c4' };
const V = new THREE.Vector3(), N = new THREE.Vector3(), CAMV = new THREE.Vector3();

// The mask of LIGHT's bits for LAMP's lit now (l), the doors open (dr) and what only the drawing knows: dash (the dials
// backlit), warn (the warning lamp of the own one)
export function maskOf(l, dr = 0, dash = false, warn = false) {
  let m = 0;
  if (l & LAMP.LOW) m |= LIGHT.low | LIGHT.tail;
  if (l & LAMP.HIGH) m |= LIGHT.high;
  if (l & LAMP.FOG) m |= LIGHT.fog | LIGHT.tail;
  if (l & LAMP.IND_L) m |= LIGHT.indL;
  if (l & LAMP.IND_R) m |= LIGHT.indR;
  if (l & LAMP.BRAKE) m |= LIGHT.brake;
  if (l & LAMP.REVERSE) m |= LIGHT.reverse;
  if (l & LAMP.INTERIOR || dr & DOORS) m |= LIGHT.dome;
  if (dash) m |= LIGHT.dash;
  if (warn) m |= LIGHT.warn;
  return m;
}

export class CarLamps {
  constructor(view) {
    this.view = view;
    this.glows = [];      // the halos and pools of this frame (glow.js update's extra sources)
    this.beams = [];      // the borrowed light (0 or 1: world3d.js vehicleLights)
    this.beam = { x: 0, y: 0, z: 0, color: BEAM.color, range: BEAM.range, intensity: 0, always: true, noRoom: true, borrow: true, halo: 0 };
    this.beam2 = { ...this.beam, borrow: false };   // (FAROS: the second one, by its distance as a street lamp)
    this.best = null; this.best2 = null; this.night = 0;
  }
  // Before the vehicles of this frame
  begin() {
    const v = this.view;
    this.night = v.cave ? 1 : v.night || 0;
    LAMP_NIGHT.value = this.night;
    this.glows.length = 0; this.best = null; this.best2 = null;
  }
  // One vehicle, posed this frame (m its model, P its pose, own: this player sits in it)
  car(game, m, id, P, own) {
    const V0 = game.vehicles, u = m.userData, l = V0.lampsLit(id), all = V0.lampsOf(id), night = this.night;
    const driven = own ? V0.seat.seat === 0 || !!V0.remote.get(id) : Math.abs(P.v || 0) > 0.05 || !!(V0.remote.get(id) && game.time - V0.remote.get(id).at < 2.5);
    const D = own && V0.seat.seat === 0 && V0.drive?.ok ? V0.drive : null, rec = D || u.innerOn ? V0.find(id)?.rec : null;
    let warn = false;
    if (D) { const T = specOf(rec?.k).tank; warn = !!D.hand || D.fuel / T < LOW_FUEL || D.dm > BAD_DM || (PARTS_ON && (D.pe > BAD_DM || !!D.ty)); }
    let mask = maskOf(l, V0.ctlOf(id, 'dr'), driven && night > DASH_NIGHT, warn);
    // (its broken lamps do not light: the front ones, the headlamps and fogs; the rear ones, tail, brake and reversing. carparts.js)
    if (PARTS_ON && mask & LIT_LAMPS) { const lb = D ? D.lb : V0.find(id)?.rec.lb; if (lb) mask &= ~((lb & 1 ? LIGHT.low | LIGHT.high | LIGHT.fog : 0) | (lb & 2 ? LIGHT.tail | LIGHT.brake | LIGHT.reverse : 0)); }
    if (u.mask !== mask) { u.mask = mask; setLights(m, mask); }
    // (the needles: only seen near)
    if (u.innerOn && u.pieces?.needle_speed) {
      const T = specOf(rec?.k).tank, fuel = D ? D.fuel : game.fuelPump?.shown(id) ?? rec?.f ?? T;   // (being filled at a pump: what has gone in so far)
      setOpen(m, 'needle_speed', Math.min(1, Math.abs(P.v || 0) * 3.6 / (FAST[u.id] || SPEED_FULL))); setOpen(m, 'needle_fuel', Math.max(0, Math.min(1, fuel / T)));
    }
    if (night < NIGHT_MIN || !(mask & (LIGHT.low | LIGHT.high | LIGHT.tail | LIGHT.indL | LIGHT.indR | LIGHT.brake | LIGHT.reverse | LIGHT.fog))) return;
    // Halos and pools (scene coordinates: the model's matrix, its parent being the world's)
    m.updateMatrix();
    const M = m.matrix, cam = this.view.camera.position, G = this.glows, S = u.glow ||= { halos: u.lampSpots.map(() => ({ x: 0, y: 0, z: 0, color: new THREE.Color(), halo: 0.3, intensity: 3 })), pools: {} };
    u.lampSpots.forEach((L, i) => {
      const H = HALO[L.fn];
      if (!H || !(L.fn === FN.head ? mask & (LIGHT.low | LIGHT.high) : L.fn === FN.tail ? mask & (LIGHT.tail | LIGHT.brake) : mask & H.bit)) return;
      const hi = L.fn === FN.head ? mask & LIGHT.high : L.fn === FN.tail ? mask & LIGHT.brake : 0;
      V.set(L.p[0], L.p[1], L.p[2]).applyMatrix4(M);
      N.set(L.d[0], L.d[1], L.d[2]).transformDirection(M);
      const k = Math.max(0, Math.min(1, (N.dot(CAMV.subVectors(cam, V).normalize()) + 0.2) / 0.6));
      if (k <= 0) return;
      const s = S.halos[i];
      s.x = V.x; s.y = V.y; s.z = V.z; s.halo = hi ? H.rHi : H.r; s.intensity = hi ? H.iHi : H.i; s.color.copy(H.c).multiplyScalar(k * (H.m ?? 1));
      G.push(s);
    });
    const pool = (key, Q) => {
      const s = S.pools[key] ||= { x: 0, y: 0, z: 0, color: new THREE.Color(), pool: 1, halo: 0, noRoom: true, ax: [0, 1], pr: [1, 1], sl: [0, 0] };
      V.set(0, 0, Q.z).applyMatrix4(M); N.set(0, 0, Math.sign(Q.z)).transformDirection(M);
      const f = Math.hypot(N.x, N.z) || 1;
      s.x = V.x; s.y = V.y; s.z = V.z; s.ax[0] = N.x / f; s.ax[1] = N.z / f; s.pr[0] = Q.w; s.pr[1] = Q.l; s.pool = Q.l; s.color.copy(Q.c);
      // (the ground's slope from the vehicle's tilt: its up axis)
      N.set(0, 1, 0).transformDirection(M);
      const cl = q => Math.max(-0.5, Math.min(0.5, q));
      s.sl[0] = cl(-N.x / Math.max(0.5, N.y)); s.sl[1] = cl(-N.z / Math.max(0.5, N.y));
      G.push(s);
    };
    if (mask & LIGHT.high) pool('high', POOL.high); else if (mask & LIGHT.low) pool('low', POOL.low);
    if (mask & LIGHT.brake) pool('brake', POOL.brake);
    if (mask & LIGHT.reverse) pool('reverse', POOL.reverse);
    // (the one that borrows the light: the own one first, else the nearest to the camera)
    if (mask & (LIGHT.low | LIGHT.high) && night >= BORROW_NIGHT) {
      const d = own ? -1 : m.position.distanceTo(cam);
      if (d < BORROW_NEAR) {
        const hi = !!(mask & LIGHT.high);
        if (!this.best || d < this.best.d) { if (BEAMS > 1) this.best2 = this.best; this.best = { m, d, hi }; }
        else if (BEAMS > 1 && (!this.best2 || d < this.best2.d)) this.best2 = { m, d, hi };
      }
    }
  }
  // After them: the borrowed light(s) where they go (or none); game: the stagecoaches' lamps (FAROS)
  end(game) {
    this.beams.length = 0;
    if (FAROS && game) this.coaches(game);
    if (!this.best) return;
    this.aim(this.best, this.beam);
    if (this.best2) this.aim(this.best2, this.beam2);
  }
  aim(b, s) {
    V.set(0, BEAM.up, b.hi ? BEAM.zHi : BEAM.z).applyMatrix4(b.m.matrix);
    s.x = V.x; s.y = V.y; s.z = V.z; s.range = b.hi ? BEAM.rangeHi : BEAM.range; s.borrow = b.d < 0;   // (first slot only for the own one: another's by its distance, as a street lamp)
    s.intensity = (b.hi ? BEAM.iHi : BEAM.i) * Math.min(1, this.night / 0.6);
    this.beams.push(s);
  }
  // A driving stagecoach's two lamps lit at night: their halos, dimmer turned from the camera (no light borrowed)
  coaches(game) {
    const night = this.night, list = game.coach?.coaches;
    if (night < BORROW_NIGHT || !list?.size || this.view.cave) return;
    const cam = this.view.camera.position;
    for (const c of list.values()) {
      const M = c.model;
      if (!M?.visible || !c.driving || !M.parent) continue;
      if (M.position.distanceToSquared(cam) > 90 * 90) continue;
      M.updateMatrix();
      const G = M.userData.lampGlow ||= COACH_LAMPS.map(() => ({ x: 0, y: 0, z: 0, color: new THREE.Color(), halo: COACH_HALO.r, intensity: COACH_HALO.i }));
      N.set(0, 0, 1).transformDirection(M.matrix);
      COACH_LAMPS.forEach((p, i) => {
        V.set(p[0], p[1], p[2]).applyMatrix4(M.matrix);
        const k = 0.35 + 0.65 * Math.max(0, Math.min(1, (N.dot(CAMV.subVectors(cam, V).normalize()) + 0.3) / 0.8));   // (a lantern shows from the side too)
        const s = G[i];
        s.x = V.x; s.y = V.y; s.z = V.z; s.color.copy(COACH_HALO.c).multiplyScalar(k * Math.min(1, night / 0.5));
        this.glows.push(s);
      });
    }
  }
  clear() { this.glows.length = 0; this.beams.length = 0; this.best = null; this.best2 = null; }
}
