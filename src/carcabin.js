// A motor vehicle's cabin (docs/planes/PLAN-coche-interior.md T5, as Project Zomboid's): its windows, its wipers, its heater,
// sleeping in it, how it sounds and shelters from inside, and jumping out of it moving (decision 2 A). Seated, any seat:
//   V tapped     this seat's window down or up (the rear middle seat has none): a slow crank of CRANK_S s, the 'crank'
//                gesture; held, the driver winds all four (anybody else, as a tap)
//   X held       moving faster than JUMP_MIN (the prompt's X row, a ring like any X held, ui/prompts.js): out of it rolling
//   the menu     (E held) «Cabin»: a page with the windows, the wipers, the heater and sleeping
// Where each thing lives (§2's table): the windows are the record's wn (world/vehiclerec.js WINDOW's bits) set with their final
// value through vehicles.ctl (each seat its own, the driver all), so they are saved with the world and every game sees them
// wound (three/carcabin3d.js eases each pane over CRANK_S); the wipers switched off and the heater are the driver's switches,
// two bits of its 'vh' l (vehiclerec.js LAMP.WIPE_OFF, LAMP.HEATER: sent at once when they change, put out when the driver
// lets go). The wipers sweep by themselves in the rain with the engine running (wipersOn), at WIPE_HZ.
// Inside it, with this player in it (update, each step):
//   - windows up: under a roof for body.js (p.pose.shelter: no getting wet, the air pulled to a room's, no snow on you); its own
//     window down, wet at a quarter of the rain's rate (as under a worn roof); the ambience (ambience.js) and the rain
//     (time.js) as indoors, the rain a patter on the roof, with every window up
//   - the engine heard through the cabin (enginesound.js cabin): lower and quieter with the windows up, more so from the seat
//     (the cabin view) than from the chase camera
//   - the heater, with the engine running: as a fire HEATER_C °C away (body.js fireD), half of it with a window down; it burns
//     HEATER_CL more cl a second (the driver's game, which simulates the fuel)
//   - asleep (Sleep, the vehicle stopped): needs.js sleep, the night not skipped; p.sleeping (st.zz) draws them reclined
//     (three/actors.js), until a key, the vehicle moving or another seat wakes them
// Jumping out (jumpOut): out where getting out would step (vehicles.js exitSpot), the body thrown loose (down.js 'thrown', three/ragdoll.js) along the way it
// went; hurt by the speed past JUMP_SAFE (survival), never to death under JUMP_KILL km/h. The vehicle rolls on with nobody at the
// wheel (vehicles.js releaseWheel: this game keeps simulating it, its engine, lamps and radio as they were) until it stops.
// Cost: with nobody seated, nothing; seated, a few numbers a step.
import { register } from './carkeys.js';
import { registerVehicleMenu } from './ui/vehiclewheel.js';
import { LAMP, WINDOW, WINDOW_OF_SEAT } from './world/vehiclerec.js';
import { keys } from './input.js';
import { CAM } from './camera.js';
import { TEMP } from './clothing.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';

export const CRANK_S = 1.2;           // s a window takes to wind down or up (an 80s car: by hand)
export const WIPE_HZ = 0.8;           // the wipers' sweeps a second
export const ALL_WINDOWS = WINDOW.FL | WINDOW.FR | WINDOW.RL | WINDOW.RR;
export const HEATER_C = 9, HEATER_CL = 0.006;   // °C it warms with every window up; cl a second it burns (some 0.2 l an hour)
export const CAB_PULL = 0.5;          // with every window up, the air inside pulled this much to a room's (clothing.js TEMP.indoorC)
export const STILL_V = 0.3;           // m/s: slower, it is stopped (sleeping)
export const JUMP_MIN = 3;            // m/s: faster, X held jumps out (vehicles.js OUT_V: slower, E gets out)
export const JUMP_HOLD = 0.6;         // s X is held
export const JUMP_SAFE = 4, JUMP_DMG = 0.8, JUMP_KILL = 40;   // m/s with no harm; health (of 20) per m/s over it; under JUMP_KILL km/h it never kills
const BODY_FWD = 0.6, BODY_FWD_MOST = 12, BODY_OUT = 2.2;   // the body thrown: this share of the speed ahead (at most so much), m/s out of the door
const windowsUp = wn => !(wn & ALL_WINDOWS);

let ON = null;   // (the game's cabin: the keys and the menu, registered once, act on the last one made)
let KEY_N = 0;   // keys pressed so far (any: asleep in a seat, a key wakes you)
function keysOnce() {
  if (keysOnce.done) return;
  keysOnce.done = true;
  if (typeof addEventListener === 'function') addEventListener('keydown', e => { if (!e.repeat) KEY_N++; }, true);
  register('KeyV', { tap: () => ON?.windowKey(false), hold: () => ON?.windowKey(true) });
  register('KeyX', { down: () => ON?.jumpPress(), up: () => ON?.jumpLet() });
  registerVehicleMenu({ id: 'cabin', label: 'vehicle.cabin', show: c => c.seat >= 0, run: () => ON?.menu() });
}

export class CarCabin {
  constructor(V) {
    this.V = V; ON = this;
    keysOnce();
    this.shelter = { shut: false, leak: false, fireD: Infinity, pull: CAB_PULL };   // (p.pose.shelter while seated: body.js)
    this.voice = null;          // (the engine voice last heard through the cabin: let go to 0 when out)
    this.crank = null;          // this player winding: { id, until }
    this.sleepIn = null;        // asleep in one: { id, seat }
    this.lastJump = null;       // (the tests) the last jump: { v, dmg, hp }
  }
  get game() { return this.V.game; }
  reset() { this.crank = null; this.sleepIn = null; if (this.voice) { this.voice.cabin?.(0); this.voice = null; } }

  // ---------- what every game reads (three/carcabin3d.js, carradio.js) ----------
  // Its engine runs now: the one simulated here, another's fresh 'vh', else the record (parked, left running)
  engineOn(id) {
    const V = this.V, D = V.ownDrive(id);
    if (D?.ok) return !!D.running && D.fuel > 0;
    const R = V.remote.get(id);
    if (R && this.game.time - R.at < 2.5) return R.rpm === undefined ? Math.abs(R.v || 0) > 0.1 : R.rpm > 0;
    return !!V.find(id)?.rec.en;
  }
  // Do its wipers sweep now: rain or snow falling, its engine running, not switched off by its driver
  wipersOn(id) { const i = this.game.days?.info; return !!(i?.rain || i?.snow) && !(this.V.lampsOf(id) & LAMP.WIPE_OFF) && this.engineOn(id); }
  heaterOn(id) { return !!(this.V.lampsOf(id) & LAMP.HEATER) && this.engineOn(id); }

  // ---------- the windows ----------
  // V: tapped, this seat's window; held at the wheel, all four (one down: all up; else all down)
  windowKey(all) {
    const V = this.V, S = V.seat;
    if (!S) return false;
    const wn = V.ctlOf(S.id, 'wn'), mine = WINDOW_OF_SEAT[S.seat] || 0;
    if (all && S.seat === 0) return this.wind(S.id, wn & ALL_WINDOWS ? wn & ~ALL_WINDOWS : wn | ALL_WINDOWS);
    if (!mine) { V.say(t('vehicle.no_window')); return false; }
    return this.wind(S.id, wn ^ mine);
  }
  // To the final value wn (vehicles.ctl: seen here at once, whoever runs the world writes it); the crank's gesture and ratchet
  wind(id, wn) {
    const V = this.V, g = this.game;
    if (wn === V.ctlOf(id, 'wn')) return true;
    if (!V.ctl(id, 'wn', wn, ok => { if (!ok) V.say(t('vehicle.window_stuck')); })) { V.say(t('vehicle.window_stuck')); return false; }
    this.crank = { id, until: g.time + CRANK_S };
    g.social?.emote?.(g.player, 'crank');
    for (let i = 0; i < 4; i++) setTimeout(() => { if (this.crank?.id === id) Audio.tick?.(); }, i * CRANK_S * 250);
    return true;
  }

  // ---------- the driver's switches (vh.l) ----------
  wipersKey() { const V = this.V; if (V.seat?.seat !== 0) return false; V.setLamps(LAMP.WIPE_OFF, !(V.lamps & LAMP.WIPE_OFF)); Audio.blip?.(); return true; }
  heaterKey() {
    const V = this.V, S = V.seat;
    if (S?.seat !== 0) return false;
    const on = !(V.lamps & LAMP.HEATER);
    V.setLamps(LAMP.HEATER, on); Audio.blip?.();
    if (on && !this.engineOn(S.id)) hud.toast(t('vehicle.heater_engine'));
    return true;
  }

  // ---------- sleeping ----------
  async sleep() {
    const V = this.V, S = V.seat, g = this.game;
    if (!S || !g.needs) return false;
    if (Math.abs(V.speedOf(S.id)) > STILL_V) { V.say(t('vehicle.sleep_moving')); return false; }
    this.sleepIn = { id: S.id, seat: S.seat, keys: KEY_N };
    let ok = false;
    try { ok = await g.needs.sleep(null); } finally { if (!ok && g.player) { g.player.sleeping = false; this.sleepIn = null; } }
    return ok;
  }

  // ---------- jumping out (X held) ----------
  // The X row of the prompt while it moves fast enough: { text, hold, run } (vehicles.js seatAction's alt), or null
  jumpAlt() {
    const V = this.V, S = V.seat, p = this.game.player;
    if (!S || !p || p.kid || Math.abs(V.speedOf(S.id)) <= JUMP_MIN) return null;
    return { text: t('vehicle.jump_out'), hold: JUMP_HOLD, run: () => this.jumpOut() };
  }
  jumpPress() { const a = this.jumpAlt(); if (a) this.game.prompts?.start(a); }
  jumpLet() { this.game.prompts?.stop(); }
  jumpOut() {
    const V = this.V, g = this.game, p = g.player, S = V.seat;
    if (!S || !p || p.kid) return false;
    const id = S.id, seat = S.seat, v = Math.abs(V.speedOf(id)), P0 = V.poseOf(id), rec = V.find(id)?.rec;
    if (!(v > JUMP_MIN) || !P0 || !rec) return false;
    // (out where getting out would step: the seat's side, the other, behind, in front; free of walls, fences, trees, vehicles,
    // water and steps, vehicles.js exitSpot; never the end it rolls towards. None: no jumping, as no getting out)
    const sv = Math.sign(V.speedOf(id)) || 1, P = { ...P0 }, spot = V.exitSpot(id, P, seat, undefined, sv);
    if (!spot) { V.say(t('vehicle.no_room')); return false; }
    const fx = Math.sin(P.yaw), fy = Math.cos(P.yaw);
    // (out: the wheel let go, the vehicle left rolling on with its engine as it was; the lamps and the radio stay as they are)
    if (!V.getOut(true, { engine: true })) return false;
    p.x = spot.x; p.y = spot.y;
    // (thrown along the way it went and out through that spot's side)
    const ahead = Math.min(BODY_FWD_MOST, v * BODY_FWD) * sv;
    const throwV = [fx * ahead + spot.fx * BODY_OUT, 1.4 + Math.min(1.5, v * 0.06), fy * ahead + spot.fy * BODY_OUT];
    // (hurt by the speed, in survival; under JUMP_KILL km/h never to death: its floor at one point at least; over it, to death
    // but on easy (its own floor, DIFF.starve over 1) or peaceful (never hurt). Killed (combat.js
    // die knocks the body 'dead' at once): that body thrown the same way, not knocked again as 'thrown' over it)
    const C = g.combat, dmg = Math.round(Math.max(0, v - JUMP_SAFE) * JUMP_DMG);
    if (g.gamemode === 'survival' && C && dmg > 0) { const fl = C.diff?.starve ?? 1; C.hurt(dmg, 'jumped', v * 3.6 < JUMP_KILL ? Math.max(1, fl) : fl > 1 ? fl : 0); }
    g.body?.hit?.();
    Audio.noiseHit?.(110, 0.3, Math.min(1, 0.3 + v / 20));
    if (g.dying) { if (p.down?.kind === 'dead') { p.down.v = throwV; p.down.hit = 'torso'; } }
    else g.down?.knock('thrown', { v: throwV, s: 1.6 + Math.min(3, v / 6), hit: 'torso' });
    this.lastJump = { v: +v.toFixed(2), dmg, hp: C?.hp ?? null, side: Math.sign(spot.fx * Math.cos(P.yaw) - spot.fy * Math.sin(P.yaw)) };
    return true;
  }

  // ---------- the menu (E held): one entry, «Cabin», and its page ----------
  menu() {
    const g = this.game, V = this.V, S = V.seat;
    if (!S || !g.carMenu) return;
    const page = {
      title: 'vehicle.cabin',
      entries: [
        { id: 'cabin.back', label: 'vehicle.back', run: () => g.carMenu?.show() },
        { id: 'cabin.window', label: c => t(V.ctlOf(c.id, 'wn') & (WINDOW_OF_SEAT[c.seat] || 0) ? 'vehicle.window_up' : 'vehicle.window_down'), show: c => !!WINDOW_OF_SEAT[c.seat], run: () => this.windowKey(false) },
        { id: 'cabin.windows', label: c => t(V.ctlOf(c.id, 'wn') & ALL_WINDOWS ? 'vehicle.windows_up' : 'vehicle.windows_down'), show: c => c.driver, run: () => this.windowKey(true) },
        { id: 'cabin.wipers', label: () => t(V.lamps & LAMP.WIPE_OFF ? 'vehicle.wipers_on' : 'vehicle.wipers_off'), show: c => c.driver, run: () => this.wipersKey() },
        { id: 'cabin.heater', label: () => t(V.lamps & LAMP.HEATER ? 'vehicle.heater_off' : 'vehicle.heater_on'), show: c => c.driver, run: () => this.heaterKey() },
        { id: 'cabin.sleep', label: 'vehicle.sleep', show: c => Math.abs(V.speedOf(c.id)) <= STILL_V, run: () => this.sleep() },
      ],
    };
    g.carMenu.show(page);
  }

  // ---------- each step (vehicles.js update) ----------
  update(dt) {
    const V = this.V, g = this.game, p = g.player, S = V.seat;
    if (this.crank && g.time > this.crank.until) this.crank = null;
    if (!S || !p) {
      if (this.voice) { this.voice.cabin?.(0); this.voice = null; }
      if (this.sleepIn) { this.sleepIn = null; if (p?.sleeping && !p.pose) p.sleeping = false; }
      return;
    }
    const id = S.id, wn = V.ctlOf(id, 'wn'), shut = windowsUp(wn), mine = WINDOW_OF_SEAT[S.seat] || 0;
    // (the heater: the driver's game burns it; everybody inside is warmed)
    const D = V.atWheel() ? V.drive : null;
    if (D?.ok && D.running && D.fuel > 0 && V.lamps & LAMP.HEATER) D.fuel = Math.max(0, D.fuel - HEATER_CL * dt);
    const H = this.shelter, warm = this.heaterOn(id) ? HEATER_C * (shut ? 1 : 0.5) : 0;
    H.shut = shut; H.leak = !!(wn & mine); H.fireD = warm > 0 ? TEMP.fireR * (1 - warm / TEMP.fireC) : Infinity;
    if (p.pose === S.pose) p.pose.shelter = H;
    // (its engine through the cabin: the voice heard by this player now, the own one at the wheel or another's)
    const v = V.ownDrive(id) ? V.eng : V.remote.get(id)?.eng || V.idleEng.get(id) || null;
    if (v !== this.voice) { this.voice?.cabin?.(0); this.voice = v; }
    v?.cabin?.(shut ? (CAM.first ? 1 : 0.55) : CAM.first ? 0.3 : 0.15);
    // (asleep: up at any key pressed, the vehicle moving, another seat or another vehicle)
    const Z = this.sleepIn;
    if (Z && g.needs?.dozing) Z.keys = KEY_N;   // (in the fade: no key counts yet)
    else if (Z) {
      const awake = !p.sleeping || Z.id !== id || Z.seat !== S.seat || Math.abs(V.speedOf(id)) > 0.6 || KEY_N !== Z.keys || keys.up || keys.down || keys.left || keys.right || keys.space;
      if (awake) { p.sleeping = false; this.sleepIn = null; }
    }
  }
}
