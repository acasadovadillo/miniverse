// A vehicle's lamps, indicators, hazards and horn (docs/planes/PLAN-coche-interior.md T4), the driver's side: the keys, what
// the driver's input lights by itself, the sounds and the warning lamps of the dashboard. The bits are world/vehiclerec.js
// LAMP's, in Vehicles.lamps while this player drives (sent to the others in 'vh' l, at once when they change); the drawing is
// three/carlights3d.js. Keys at the wheel (carkeys.js, input.js's seated router; a passenger's do nothing):
//   L        a tap: the dipped headlamps on or off (with the side and tail lamps; off puts the full beam out too). Held: the
//            full beam on or off with the dipped ones on; with them off, a flash while it is held
//   , .      a tap: the left or right indicator (again: off). Held: the hazards on or off
//   H        the horn while held, at least HORN_MIN (a tap is a short toot): its bit sounds in every game that hears the car
//   the menu (E held): the fog lamps
// By themselves, from the driver's input: the brake lamps (S braking, Space), the reversing lamp (reverse); an indicator
// goes out after the turn (the car turned IND_TURN with the wheel that way, and the wheel back near the middle). Getting out,
// the hazards, the dipped headlamps and the fog lamps stay lit parked (the record's lt, by vehicles.ctl: LEFT_ON); getting
// in at the wheel takes them back. Whoever runs the world puts out every lt when the world loads (lightsOut).
// The horn scares the wild animals near (wildlife noise, as loud as a bark) and honking a lot in the village or at night
// costs a little reputation (HONK_*). Those inside hear the indicators' relay tick, in step with the blinking (the world's
// clock: vehiclerec.js blinkOn).
// Automatic headlamps (ROADMAP FASE 2 «Faros de noche», ?faros=0 off): at the wheel with the engine running, the dipped
// headlamps come on by themselves at dusk, at night, in fog and in a storm (the game's darkness, time.js darkness, and the
// weather here), and go out again when it gets light or the engine stops; L still rules them (put out by hand while it is
// dark, they stay out until it gets light). Set as the driver's own bits, so the others see them in its 'vh' l. Left parked
// with the engine off, the ones lit by themselves go out (only those lit by hand stay, LEFT_ON)
import { register } from './carkeys.js';
import { registerVehicleMenu } from './ui/vehiclewheel.js';
import { LAMP, DOOR, blinkOn } from './world/vehiclerec.js';
import { Audio } from './audio.js';
import { horn as hornVoice } from './enginesound.js';
import { EVENT } from './senses.js';
import { inBounds } from './world/village.js';
import { specOf } from './drive.js';
import { t } from './i18n.js';
import { DAY_LENGTH } from './time.js';
import { TELL } from './ui/dashboard.js';
import { hud } from './ui/hud.js';
import { apagada } from './opciones.js';

export const LEFT_ON = LAMP.HAZARD | LAMP.LOW | LAMP.FOG;   // (what stays lit parked: the record's lt)
export const LEFT_RUNNING = LEFT_ON | LAMP.WIPE_OFF | LAMP.HEATER;   // (and left with its engine running: the driver's wipers and heater switches, carcabin.js)
export const LIGHT_KEYS = ['KeyL', 'Comma', 'Period', 'KeyH'];
const HORN_MIN = 0.15;            // s: the shortest toot
const HORN_NOISE = 1;             // s between two noises of a held horn to the wild animals
const IND_TURN = 35 * Math.PI / 180, IND_STEER = 0.05, IND_BACK = 0.06;   // (an indicator out: turned 35° steering its way, the wheel back under 0.06 rad)
const HONK_LOT = 4, HONK_WINDOW = 30, HONK_COST = -2, HONK_CAP = -10;   // (4 toots in 30 s in the village or at night: -2 reputation, at most -10 a day)
const LOW_FUEL = 0.12, BAD_DM = 700;
const wrapA = a => Math.atan2(Math.sin(a), Math.cos(a));
const DOORS = DOOR.FL | DOOR.FR | DOOR.RL | DOOR.RR | DOOR.TAIL;
const AUTO = !apagada('faros');
const AUTO_ON = 0.2, AUTO_OFF = 0.12, AUTO_EVERY = 0.5;   // (the game's darkness, 0-0.85: on from 0.2, about 18:50 or a storm; out under 0.12; looked at every 0.5 s)

let current = null;   // (the game's: the keys and the menu, registered once, act on the last one made)

export class CarLights {
  constructor(V) {
    this.V = V;
    this.flash = false;        // L held with the dipped headlamps off: the full beam only while held
    this.hornAt = -1e9; this.hornLet = false; this.noiseT = 0;
    this.turn = 0; this.yaw0 = null;   // (an indicator on: how far it has turned its way)
    this.tickWas = null;       // (seated: the blink's last phase, for the relay's tick)
    this.horns = new Map();    // vehicle id → its horn's voice while it sounds (enginesound.js horn)
    this.honks = [];           // (game times of the last toots that counted for the reputation)
    this.autoLit = false;      // the dipped headlamps were put on by themselves (AUTO), not by L
    this.autoHeld = false;     // put out by hand while it is dark: left out until it gets light
    this.darkWas = false; this.autoTold = false; this.autoT = 0;   // (dark at the last look; the toast said for this spell)
    current = this;
    install();
  }
  get game() { return this.V.game; }
  driving() { return this.V.seat?.seat === 0; }
  has(b) { return !!(this.V.lamps & b); }
  set(b, on) { this.V.setLamps(b, on); }
  reset() { for (const v of this.horns.values()) v.stop(); this.horns.clear(); this.flash = false; this.turn = 0; this.yaw0 = null; this.tickWas = null; this.honks.length = 0; this.autoLit = this.autoHeld = this.darkWas = false; this.autoT = 0; }

  // ---------- the keys ----------
  lowTap() {
    if (!this.driving()) return;
    const on = !this.has(LAMP.LOW);
    this.set(on ? LAMP.LOW : LAMP.LOW | LAMP.HIGH, on); this.flash = false; Audio.blip?.();
    this.autoLit = false; this.autoHeld = !on && this.darkWas;   // (by hand now: the automatic ones leave them be)
  }
  highHold() {
    if (!this.driving()) return;
    if (this.has(LAMP.LOW)) { this.set(LAMP.HIGH, !this.has(LAMP.HIGH)); Audio.blip?.(); } else { this.flash = true; this.set(LAMP.HIGH, true); }
  }
  highEnd() { if (!this.flash) return; this.flash = false; if (!this.has(LAMP.LOW)) this.set(LAMP.HIGH, false); }
  indicator(side) {
    if (!this.driving()) return;
    const b = side < 0 ? LAMP.IND_L : LAMP.IND_R, on = !this.has(b);
    this.set(LAMP.IND_L | LAMP.IND_R, false);
    if (on) this.set(b, true);
    this.turn = 0; this.yaw0 = null;
  }
  hazards() { if (this.driving()) this.set(LAMP.HAZARD, !this.has(LAMP.HAZARD)); }
  fog() { if (this.driving()) { this.set(LAMP.FOG, !this.has(LAMP.FOG)); Audio.blip?.(); } }
  hornDown() { if (!this.driving()) return; this.hornAt = this.game.time; this.hornLet = false; this.noiseT = 0; this.set(LAMP.HORN, true); this.honked(); }
  hornUp() { this.hornLet = true; if (this.has(LAMP.HORN) && this.game.time - this.hornAt >= HORN_MIN) this.set(LAMP.HORN, false); }

  // ---------- each step of the one driven here (vehicles.js driving, before its 'vh') ----------
  step(dt, D) {
    const g = this.game, l = this.V.lamps;
    this.set(LAMP.BRAKE, D.brake > 0.05 || !!D.hand);
    this.set(LAMP.REVERSE, D.gear === -1 && D.fuel > 0);
    if (AUTO && (this.autoT -= dt) <= 0) { this.autoT = AUTO_EVERY; this.autoLamps(D); }
    // (an indicator goes out after its turn: the car turned its way, the wheel back near the middle)
    const ind = l & (LAMP.IND_L | LAMP.IND_R), yaw = Number.isFinite(D.a) ? D.a : D.cur?.yaw;
    if (ind && Number.isFinite(yaw)) {
      const way = ind & LAMP.IND_L ? 1 : -1;
      if (this.yaw0 !== null && Math.sign(D.steer) === way && Math.abs(D.steer) > IND_STEER) this.turn += Math.abs(wrapA(yaw - this.yaw0));
      this.yaw0 = yaw;
      if (this.turn > IND_TURN && Math.abs(D.steer) < IND_BACK) { this.set(LAMP.IND_L | LAMP.IND_R, false); this.turn = 0; this.yaw0 = null; }
    } else { this.turn = 0; this.yaw0 = null; }
    // (the horn: a tap still sounds HORN_MIN; held, the wild animals near hear it every HORN_NOISE s)
    if (this.has(LAMP.HORN)) {
      if (this.hornLet && g.time - this.hornAt >= HORN_MIN) this.set(LAMP.HORN, false);
      else if ((this.noiseT -= dt) <= 0) { this.noiseT = HORN_NOISE; const P = D.cur; if (P && g.scene === g.world) g.wildlife?.noise?.(P.x, P.y, EVENT.horn ?? EVENT.bark); }
    }
  }
  // The automatic headlamps (AUTO): on when it gets dark with the engine running, out when it gets light or the engine stops
  autoLamps(D) {
    const run = !!D.running && D.fuel > 0, dark = this.murky(this.darkWas);
    if (dark !== this.darkWas) { this.darkWas = dark; this.autoHeld = this.autoTold = false; }
    if (run && dark && !this.autoHeld && !this.has(LAMP.LOW)) {
      this.set(LAMP.LOW, true); this.autoLit = true;
      if (!this.autoTold) { this.autoTold = true; hud.toast(t('vehicle.autoLightsOn')); }   // (said once each time it gets dark)
    }
    else if (this.autoLit && (!dark || !run)) { this.set(LAMP.LOW | LAMP.HIGH, false); this.autoLit = false; }
    else if (this.autoLit && !this.has(LAMP.LOW)) this.autoLit = false;
  }
  // Dark enough for the headlamps: dusk, night or a storm (time.js darkness, with a gap between on and out), or fog here
  murky(was) {
    const d = this.game.days;
    if (!d?.darkness) return false;
    if (d.weatherHere === 'niebla' || d.info?.fog || d.info?.hail) return true;   // (and a burst of hail: more weather)
    return d.darkness() >= (was ? AUTO_OFF : AUTO_ON);
  }
  // A toot that counts: in the village or at night, too many cost a little reputation (at most HONK_CAP a day)
  honked() {
    const g = this.game, p = g.player, h = g.days?.hour;
    if (!p || !(inBounds(p.x, p.y) || (Number.isFinite(h) && (h < 7 || h >= 21)))) return;
    const now = g.time;
    this.honks.push(now);
    while (this.honks.length && now - this.honks[0] > HONK_WINDOW) this.honks.shift();
    if (this.honks.length < HONK_LOT || !g.rep?.change) return;
    this.honks.length = 0;
    const cap = g.rep.dayCap?.() || {};
    if ((cap.honk || 0) <= HONK_CAP) return;
    cap.honk = (cap.honk || 0) + g.rep.change(Math.max(HONK_COST, HONK_CAP - (cap.honk || 0)), 'honk');
  }

  // ---------- getting in and out (vehicles.js) ----------
  // At the wheel: the lamps left lit parked are this driver's now (and out of the record)
  entering(id) { const lt = this.V.ctlOf(id, 'lt'); if (!lt) return; this.V.lamps = lt & LEFT_RUNNING; this.V.ctl(id, 'lt', 0); }
  // Out of the wheel: the hazards, the dipped headlamps and the fog lamps stay lit (the record's lt); the horn stops. running:
  // its engine left running, so the wipers switched off and the heater stay as they were too (LEFT_RUNNING)
  leaving(S, running = false) {
    this.flash = false; this.turn = 0; this.yaw0 = null; this.tickWas = null;
    if (S?.seat !== 0) return;
    // (the ones lit by themselves go out with the engine; with it left running they stay as they are)
    if (this.autoLit && !running) this.V.lamps &= ~(LAMP.LOW | LAMP.HIGH);
    this.autoLit = this.autoHeld = this.darkWas = false; this.autoT = 0;
    const keep = this.V.lamps & (running ? LEFT_RUNNING : LEFT_ON);
    if (keep !== this.V.ctlOf(S.id, 'lt')) this.V.ctl(S.id, 'lt', keep);
  }
  // (whoever runs the world, when it loads: every lamp left lit is out)
  lightsOut() {
    const V = this.V;
    for (const { id, rec } of V.scan()) if (rec.lt) { const r = V.raw(id); if (r) { const next = { ...r }; delete next.lt; V.write(id, next); } }
  }

  // ---------- each frame (vehicles.js update): the sounds ----------
  frame() {
    const V = this.V, g = this.game, S = V.seat;
    // (the relay's tick, for those inside, in step with the blink)
    if (S) {
      const l = V.lampsOf(S.id);
      if (l & (LAMP.IND_L | LAMP.IND_R | LAMP.HAZARD)) {
        const on = blinkOn(g.world?.clock || 0);
        if (this.tickWas !== null && on !== this.tickWas) { if (on) Audio.tick?.(); else Audio.noiseHit?.(2200, 0.012, 0.05, 'highpass'); }
        this.tickWas = on;
      } else this.tickWas = null;
    }
    // (the horns sounding: this player's own, and the others' from their 'vh' l, where each is drawn)
    let any = this.horns.size > 0;
    const own = S?.seat === 0 && this.has(LAMP.HORN) ? S.id : null;
    if (!own && !V.remote.size && !any) return;
    for (const [id, R] of V.remote) if (R.l & LAMP.HORN && g.time - R.at < 2.5) any = true;
    if (!any && !own) return;
    const seen = new Set();
    if (own) { seen.add(own); let v = this.horns.get(own); if (!v) this.horns.set(own, (v = hornVoice())); v.on(); }
    for (const [id, R] of V.remote) {
      if (!(R.l & LAMP.HORN) || g.time - R.at >= 2.5 || seen.has(id)) continue;
      const P = V.shown.get(id) || R.last;
      if (!P) continue;
      seen.add(id);
      let v = this.horns.get(id);
      if (!v) this.horns.set(id, (v = hornVoice({ remote: true })));
      v.at(P.x, P.y, (P.h ?? 0) + 1).on();
    }
    for (const [id, v] of this.horns) if (!seen.has(id)) { v.stop(); this.horns.delete(id); }
  }

  // ---------- the dashboard's warning lamps (TELL's bits) for whoever sits in one ----------
  tells(id) {
    const V = this.V, l = V.lampsLit(id), all = V.lampsOf(id), D = V.seat?.id === id && V.seat.seat === 0 ? V.drive : null, rec = V.find(id)?.rec;
    let m = 0;
    if (l & LAMP.IND_L) m |= TELL.IND_L;
    if (l & LAMP.IND_R) m |= TELL.IND_R;
    if (all & LAMP.HAZARD && l & (LAMP.IND_L | LAMP.IND_R)) m |= TELL.HAZARD;
    if (all & LAMP.HIGH) m |= TELL.HIGH;
    if (all & LAMP.LOW) m |= TELL.LOW;
    if (all & LAMP.FOG) m |= TELL.FOG;
    if (D?.ok && D.hand) m |= TELL.HAND;
    const T = specOf(rec?.k).tank, fuel = D?.ok ? D.fuel : rec?.f ?? T, dm = D?.ok ? D.dm : rec?.dm || 0;
    if (fuel / T < LOW_FUEL || dm > BAD_DM) m |= TELL.ENGINE;
    if (V.ctlOf(id, 'dr') & DOORS) m |= TELL.DOOR;
    if (V.ctlOf(id, 'rd')) m |= TELL.RADIO;
    return m;
  }
  // The line the HUD adds at the wheel: L Lights, at night with them off
  hint() {
    // (from half an hour before sunset to 1.5 h after sunrise where you are: time.js sunTimes; with ?duraciondia=0 the old
    // 19:30 to 7:30 of the village hour)
    const g = this.game, d = g.days, S = DAY_LENGTH ? d?.sunTimes?.() : null, h = S ? d.localHour : d?.hour;
    const dark = S ? h < S.rise + 1.5 || h >= S.set - 0.5 : h < 7.5 || h >= 19.5;
    return this.driving() && !this.has(LAMP.LOW) && Number.isFinite(h) && dark ? { key2: 'L', text2: t('vehicle.lights') } : null;
  }
}

// The keys and the menu's entry, once (each acts on the game's CarLights)
let installed = false;
export function install() {
  if (installed) return;
  installed = true;
  register('KeyL', { tap: () => current?.lowTap(), hold: () => current?.highHold(), end: () => current?.highEnd() });
  register('Comma', { tap: () => current?.indicator(-1), hold: () => current?.hazards() });
  register('Period', { tap: () => current?.indicator(1), hold: () => current?.hazards() });
  register('KeyH', { down: () => current?.hornDown(), up: () => current?.hornUp() });
  registerVehicleMenu({ id: 'fog', label: c => t(c.vehicles.lamps & LAMP.FOG ? 'vehicle.fog_off' : 'vehicle.fog_on'), show: c => c.driver, run: () => current?.fog() });
}
// (the tests: after one took a key over, the lights' keys registered again)
export function reinstall() { installed = false; install(); }
