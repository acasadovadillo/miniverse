// A vehicle's radio (docs/planes/PLAN-coche-interior.md T7a: one station). Its state is the record's rd (world/vehiclerec.js:
// the station, 1..RADIO_MOST; absent, off), set with its final value through vehicles.ctl, so it is saved with the world and
// every game hears it without anything new on the network. Seated in one, any seat:
//   R tapped    on; on already, the next station (there is one: it says its name again)
//   R held      off
// and the same from the vehicle's menu (E held). What plays is the village's folk band (music.js Band, the tavern's tunes,
// at the music's volume, no AudioContext of its own): every game that draws a vehicle with its radio on gives Music a venue
// that follows it (musicstate.js bandOf): whoever sits in it hears it whole through the radio's band and hiss (more of it
// the farther from the village); from outside, quieter and muffled with the windows up (the record's wn; none: up), more
// with them down. One band plays at a time (the tavern or a radio): the loudest wins (musicstate.js hearVenues).
// The station's name shows a moment when it comes on (the feed) and stays on the dashboard while seated.
// Cost: nothing with no vehicle near or every radio off (a look at the few records each step); a venue moved per step.
// ROADMAP FASE 6 «Radio en vehículos» (?radio=0: as before): a fifth station, Valley Talk, two hosts talking over a quiet bed
// with its chime, the time signal, the weather and the village's news (radiotalk.js); the radio goes off when the last one
// gets out (unless they leave the engine running); and on a phone a radio button while seated (mobile.js, the R key).
import { register } from './carkeys.js';
import { registerVehicleMenu } from './ui/vehiclewheel.js';
import { Music } from './music.js';
import { Dashboard } from './ui/dashboard.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';
import { Audio } from './audio.js';
import { dxOf } from './world/planet.js';
import { PLAZA } from './world/village.js';
import { WINDOW } from './world/vehiclerec.js';
import { specOf } from './drive.js';
import { apagada } from './opciones.js';
import { TalkShow } from './radiotalk.js';
import { Profile } from './accounts.js';

const TALK_ON = !apagada('radio');
const me = () => Profile.id || 'me';

export const STATIONS = ['vehicle.radio.station1', 'vehicle.radio.station2', 'vehicle.radio.station3', 'vehicle.radio.station4'];   // (each station's name, an i18n key; rd is its index + 1)
// What each plays (musicscore.js SCORES: the tavern's tunes or a piece of its own) and how full its band is (0-4: musicscore composeBar)
export const STATION_SCORE = ['tavern', 'radio_serena', 'radio_faro', 'radio_noche'], STATION_BAND = [0, 2, 3, 1];
// The talk station (radiotalk.js): its rd, with ?radio=0 none (a 5 from another game plays the first, as any unknown one)
export const TALK_RD = TALK_ON ? STATIONS.push('vehicle.radio.station5') : 0;
if (TALK_ON) { STATION_SCORE.push('radio_talk'); STATION_BAND.push(1); }
// From outside: how much is heard at the body (as musicstate's BAND_OUT), how far (m) and the glass's lowpass (Hz), with every
// window up and with them down (two or more down: all of it)
export const RADIO_OUT = { up: { out: 0.12, reach: 12, lp: 480 }, down: { out: 0.35, reach: 25, lp: 1500 } };
// The hiss: none within NOISE_NEAR m of the plaza, all of it NOISE_FAR m away
export const NOISE_NEAR = 120, NOISE_FAR = 1000;
export const stationName = rd => (rd >= 1 && rd <= STATIONS.length ? t(STATIONS[rd - 1]) : rd ? t(STATIONS[0]) : '');
const windowsDown = wn => { let n = 0; for (const b of [WINDOW.FL, WINDOW.FR, WINDOW.RL, WINDOW.RR]) if (wn & b) n++; return Math.min(1, n / 2); };
// How a radio is heard from outside, with these windows: { out, reach, lp }
export function outsideOf(wn) { const k = windowsDown(wn | 0), U = RADIO_OUT.up, D = RADIO_OUT.down; return { out: U.out + (D.out - U.out) * k, reach: U.reach + (D.reach - U.reach) * k, lp: U.lp + (D.lp - U.lp) * k }; }
// Its hiss (0..1) at a point: by the distance to the village's plaza
export const noiseAt = (x, y) => Math.max(0, Math.min(1, (Math.hypot(dxOf(x, PLAZA.x), y - PLAZA.y) - NOISE_NEAR) / (NOISE_FAR - NOISE_NEAR)));

let ON = null;   // (the game's radio: the keys and the menu, registered once with the first one, act on it)
function keysOnce() {
  if (keysOnce.done) return;
  keysOnce.done = true;
  register('KeyR', { tap: () => ON?.tap(), hold: () => ON?.off() });
  registerVehicleMenu({ id: 'radio', label: () => (ON?.rd() ? t('vehicle.radio_off') : t('vehicle.radio_on')), show: c => c.seat >= 0, run: () => (ON?.rd() ? ON.off() : ON?.tap()) });
}

export class CarRadio {
  constructor(vehicles) {
    this.V = vehicles; ON = this;
    keysOnce();
    this.venues = new Map();   // vehicle id → its Music.venue: { spec, drop }
    this.said = { id: null, rd: 0 };   // (the station last shown to this player, and in which vehicle)
    this.talk = TALK_ON ? new TalkShow(vehicles.game, () => stationName(TALK_RD)) : null;
    this.inId = null;   // (the vehicle this player sat in last step)
  }
  get game() { return this.V.game; }
  // The station of the one this player sits in (0: off, or not seated)
  rd() { const S = this.V.seat; return S ? this.V.ctlOf(S.id, 'rd') : 0; }
  tap() {
    const S = this.V.seat;
    if (!S) return false;
    const cur = this.rd(), next = cur ? (cur % STATIONS.length) + 1 : 1;
    if (next === cur) { this.announce(next); Audio.tick?.(); return true; }
    const ok = this.V.ctl(S.id, 'rd', next, yes => { if (!yes) this.V.say(t('vehicle.cant')); });
    if (ok) { this.announce(next); Audio.tick?.(); }
    return ok;
  }
  off() {
    const S = this.V.seat;
    if (!S || !this.rd()) return false;
    const ok = this.V.ctl(S.id, 'rd', 0);
    if (ok) { hud.toast(t('vehicle.radio_was_off')); Audio.tick?.(); this.said.rd = 0; }
    return ok;
  }
  // (rd outside 1..STATIONS.length, from an older or newer game: the first)
// The station's name a moment (the feed), and on the dashboard
  announce(rd) { const S = this.V.seat; this.said = { id: S?.id ?? null, rd }; if (rd) hud.toast(t('vehicle.radio_now', { name: stationName(rd) })); }
  // Each step: a venue for every vehicle drawn here with its radio on, where it is drawn; the others' gone. Seated, the name on
  // the dashboard (and said once when another turned it on)
  update() {
    const V = this.V, have = this.venues;
    if (!V.list.length && !have.size) return;
    let seen = null, talk = null, talkB = 0;
    for (const { id, rec } of V.list) {
      const rd = V.ctlOf(id, 'rd'), P = rd && V.shown.get(id);
      if (!P) continue;
      (seen ||= new Set()).add(id);
      let v = have.get(id);
      if (!v) { const spec = { x: P.x, y: P.y, rect: { x0: 0, y0: 0, x1: 0, y1: 0 }, score: 'tavern', radio: true, inside: () => V.seat?.id === id }; v = { spec, drop: Music.venue(spec) }; have.set(id, v); }
      v.spec.score = STATION_SCORE[rd - 1] || 'tavern'; v.spec.patrons = STATION_BAND[rd - 1] | 0;
      this.place(v.spec, P, rec, V.ctlOf(id, 'wn'));
      if (rd === TALK_RD && this.talk) { const b = V.seat?.id === id ? 2 : 1 / (1 + Math.hypot(dxOf(P.x, V.game.player?.x || 0), P.y - (V.game.player?.y || 0))); if (b > talkB) { talkB = b; talk = v.spec; } }
    }
    if (this.talk) this.talk.update(talk, talkB === 2);
    for (const [id, v] of have) if (!seen?.has(id)) { v.drop(); have.delete(id); }
    const S = V.seat;
    if (S) {
      const rd = V.ctlOf(S.id, 'rd');
      if (rd && (this.said.id !== S.id || this.said.rd !== rd)) this.announce(rd);
      else if (!rd && this.said.rd) this.said.rd = 0;
      if (Dashboard.shown) Dashboard.update({ radio: rd ? stationName(rd) : '' });
    } else this.said.id = null;
    if (TALK_ON) this.leaving(S);
  }
  // (?radio) Out of the one this player sat in: its radio off if nobody else is in it and its engine was not left running.
  // And on a phone the radio button shows only while seated (mobile.js)
  leaving(S) {
    const id = S?.id ?? null;
    if (id === this.inId) return;
    const was = this.inId;
    this.inId = id;
    if (typeof document !== 'undefined') document.body.classList.toggle('car-radio', !!id);
    const V = this.V;
    if (!was || id || !V.ctlOf(was, 'rd') || V.ctlOf(was, 'en')) return;
    if (!V.occupants(was, false).every(o => !o || o === me())) return;
    V.ctl(was, 'rd', 0);
  }
  // The venue where the vehicle is drawn: its turned footprint's box, how it is heard from outside and its hiss
  place(spec, P, rec, wn) {
    const S = specOf(rec.k), a = P.yaw || 0, c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a)), hx = c * S.foot[0] + s * S.foot[1], hy = s * S.foot[0] + c * S.foot[1], o = outsideOf(wn);
    spec.x = P.x; spec.y = P.y;
    spec.rect.x0 = P.x - hx; spec.rect.x1 = P.x + hx; spec.rect.y0 = P.y - hy; spec.rect.y1 = P.y + hy;
    spec.out = o.out; spec.reach = o.reach; spec.lp = o.lp; spec.noise = noiseAt(P.x, P.y);
  }
  // Every venue let go (the world left, the game reset)
  reset() { for (const v of this.venues.values()) v.drop(); this.venues.clear(); this.said = { id: null, rd: 0 }; this.talk?.reset(); if (this.inId && typeof document !== 'undefined') document.body.classList.remove('car-radio'); this.inId = null; }
}
