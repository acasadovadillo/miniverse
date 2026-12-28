// Taking a car of the street (city phase 4): one that is stopped with its driver in, who is pulled out by the arm and runs away, or
// one parked and locked, whose door is forced first (it takes a moment, it is heard, and it may set the alarm off). It stops being
// traffic (traffic.js) and is from then on a vehicle of the world like any other (vehicles.js, a record with its doors, its cabin, its
// fuel and its dents), in the same place and with the same looks: kind 'st_…', or a sports car's own (carshapes.js vehicleOf), cc its colour. Whoever runs the world makes
// the record (the claim 'street_car'), so everybody sees it and only one gets it.
//   Its record's own fields: cc (its colour, an index of COLOURS + 1), sc: 1 (of the street: nobody's; the last KEEP of them are kept
//   when left somewhere with nobody by), sp (parked: which place it stood in, so that place is empty for everybody while it exists)
// A bus is not taken. In creative too; the police (police.js) only counts what counts.
import { KINDS, vehicleOf, POLICE } from './carshapes.js';
import { specOf } from './drive.js';
import { removeVehicle } from './world/vehiclerec.js';
import { CLAIMS } from './claims.js';
import { dxOf, nearX } from './world/planet.js';
import { obb } from './world/fit.js';
import { Profile } from './accounts.js';
import { horn as hornVoice } from './enginesound.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';

const SLOW = 1.4, REACH = 2.1, FORCE_S = 2.4, MOVE = 0.55, ALARM = 0.55, ALARM_S = 14;   // m/s: one going slower can be opened; m to its door; s forcing a lock, and how far one may move meanwhile; how often the alarm goes off, and for how long
const KEEP = 10, FAR = 240, WAIT = 6;   // how many left about are kept; m from every player to take one away; s for the word of whoever runs the world
const me = () => Profile.id || 'me';
export const spotKey = c => `${Math.round(c.x * 2)},${Math.round(c.y * 2)}`;

// (whoever runs the world) A car of the street made into a vehicle: once, the first who asks
CLAIMS.street_car = (g, c, d, k, extra) => {
  const V = g.vehicles, kind = vehicleOf(c.kind);
  if (!V || V.off || !kind || ![c.x, c.y, c.a].every(Number.isFinite) || !Number.isInteger(c.col) || c.col < 0 || c.col > 31) return false;
  const peer = c.by !== me() && g.live?.joined ? [...g.live.peers.values()].find(q => q.id === c.by) : null;
  if (peer?.at && Math.hypot(dxOf(c.x, peer.at[0]), c.y - peer.at[1]) > 16) return false;
  const T = g.streetTheft, key = String(c.car || c.sp || '').slice(0, 40);
  if (!key || T?.had.has(key) || (c.sp && V.list.some(v => v.rec.sp === c.sp))) return false;
  T?.had.add(key);
  const id = V.spawn(kind, c.x, c.y, c.a);
  if (!id) return false;
  const r = V.raw(id), tank = specOf(kind).tank;
  const n = { ...r, f: Math.round(tank * (0.3 + Math.random() * 0.6)), cc: c.col + 1, sc: 1 };
  if (c.sp) n.sp = String(c.sp).slice(0, 24); else n.en = 1;
  V.write(id, n); extra.id = id;
  return true;
};

export class StreetTheft {
  constructor(game) { this.game = game; this.had = new Set(); this.job = null; this.alarms = []; this.sweepT = 5; }
  get T() { return this.game.traffic; }
  get V() { return this.game.vehicles; }
  reset() { this.job = null; this.had.clear(); this.quiet(); }
  onEnd() { this.quiet(); }
  quiet() { for (const a of this.alarms) a.horn?.stop(); this.alarms.length = 0; }

  // ---------- which one ----------
  // The driver's door of one of the street's (its left): where one stands to open it
  door(c) { const z = specOf(vehicleOf(c.k)).seats[0][2] - 0.1; return [c.x + Math.sin(c.yaw) * z + Math.cos(c.yaw) * (c.K.w + 0.35), c.y + Math.cos(c.yaw) * z - Math.sin(c.yaw) * (c.K.w + 0.35)]; }
  can(p) {
    const g = this.game;
    return !this.V?.off && !this.V.seat && !this.job && g.gamemode !== 'spectator' && g.scene === g.world && !p.mount && !p.boat && !p.aboard && !p.swim && !p.down && !g.barrow?.pushing && !g.cart?.rec && !g.dying;
  }
  each(p, f) {
    const T = this.T; if (!T?.on) return;
    for (const c of T.cars) if (vehicleOf(c.k) && c.v < SLOW && !c.lost && Math.abs(c.x - p.x) < 7 && Math.abs(c.y - p.y) < 7) f(c, true);
    for (const c of T.parked) if (vehicleOf(c.k) && Math.abs(c.x - p.x) < 7 && Math.abs(c.y - p.y) < 7) f(c, false);
  }
  action(c, driven) { return { text: t(driven ? (c.k === POLICE ? 'street.steal.police' : 'street.steal') : 'street.force'), run: () => this.take(c, driven), ride: true }; }
  aimables(p, sc, box) {
    if (sc !== this.game.world || !p || !this.can(p)) return null;
    let out = null;
    this.each(p, (c, driven) => {
      const [dx, dy] = this.door(c), act = () => this.action(c, driven);
      (out ||= []).push({ kind: 'sys', e: null, box: box(nearX(dx, p.x), dy, 0.5, 0.5, 0.3, 1.8), act });
      if (Math.hypot(dx - p.x, dy - p.y) < 2.6) out.push({ kind: 'sys', e: null, box: { ...obb(c.x, c.y, c.K.w, c.K.l, c.yaw), y0: 0.2, y1: c.K.h }, act });
    });
    return out;
  }
  interact(p, sc) {
    if (sc !== this.game.world || !p || !this.can(p)) return null;
    let b = null, bd = REACH;
    this.each(p, (c, driven) => { const [x, y] = this.door(c), d = Math.hypot(x - p.x, y - p.y); if (d < bd) { bd = d; b = [c, driven]; } });
    return b ? this.action(...b) : null;
  }

  // ---------- taking it ----------
  take(c, driven) {
    const g = this.game, p = g.player;
    if (!this.can(p)) return;
    if (g.carry?.held) { hud.toast(t('carry.hands_full'), 'warn'); return; }
    if (driven) { this.T.take(c); c.v = 0; c.robbed = 4; this.ask(c, true); return; }
    // (locked: the lock forced first, standing there)
    const [x, y] = this.door(c);
    p.faceTo?.(c.x - p.x, c.y - p.y); g.social?.emote?.(p, 'pull');
    this.job = { c, x: p.x, y: p.y, t: 0, n: 0, door: [x, y] };
    hud.toast(t('street.forcing'));
  }
  update(dt) {
    const g = this.game, J = this.job, p = g.player;
    if (J && p) {
      if (J.asked) { if ((J.wait -= dt) <= 0) this.job = null; }
      else if (g.busy || p.down || g.scene !== g.world || Math.hypot(p.x - J.x, p.y - J.y) > MOVE || !this.T.parked.includes(J.c) && !this.T.parked.some(q => spotKey(q) === spotKey(J.c))) { this.job = null; hud.toast(t('street.gave_up')); }
      else {
        J.t += dt;
        if (J.t > (J.n + 1) * 0.55) { J.n++; Audio.noiseHit?.(900 + Math.random() * 500, 0.05, 0.35); if (J.n % 2) g.social?.emote?.(p, 'pull'); }
        if (J.t >= FORCE_S) {
          Audio.noiseHit?.(300, 0.12, 0.7);
          if (Math.random() < ALARM) this.alarm(J.c);
          g.police?.crime('break_in', J.c.x, J.c.y);
          this.ask(J.c, false);
        }
      }
    }
    for (let i = this.alarms.length - 1; i >= 0; i--) { const a = this.alarms[i]; a.t -= dt; const on = a.t > 0 && (a.t * 2.2) % 1 < 0.5; if (on !== a.on) { a.on = on; if (on && Audio.on) (a.horn ||= hornVoice({ remote: true })).at(a.x, a.y, a.h).on(); else a.horn?.stop(); } if (a.t <= 0) this.alarms.splice(i, 1); }
    if ((this.sweepT -= dt) <= 0) { this.sweepT = 9; this.sweep(); }
  }
  alarm(c) { this.alarms.push({ x: c.x, y: c.y, h: c.h, t: ALARM_S, on: false }); this.game.passers?.alarm(c.x, c.y, 24, null, 1); }
  // The record asked for, and in one gets
  ask(c, driven) {
    const g = this.game, V = this.V, p = g.player, data = { kind: c.k, col: c.col, x: Math.round(c.x * 100) / 100, y: Math.round(c.y * 100) / 100, a: Math.round(c.yaw * 1000) / 1000, ...(driven ? { car: 'c' + c.id } : { sp: spotKey(c) }) };
    this.job = { asked: true, wait: WAIT, c };
    const done = v => {
      if (this.job?.c !== c) return;
      if (!v?.ok || !v.id) { this.job = null; c.robbed = 0; hud.toast(t('street.lost'), 'warn'); return; }
      this.arrive(c, driven, v.id, g.time);
    };
    if (V.decides()) { const extra = {}; let ok = false; try { ok = CLAIMS.street_car(g, { by: me(), ...data }, null, null, extra); } catch (e) { console.warn(e); } done({ ok, ...extra }); return; }
    const k = `${Math.floor(p.x / 16)},${Math.floor(p.y / 16)}`;
    g.barrow.claim('street_car', k, data, done);
  }
  // (the record here: a guest's comes a moment after the word)
  arrive(c, driven, id, t0) {
    const g = this.game, V = this.V;
    if (this.job?.c !== c) return;
    V.touched();
    const e = V.find(id);
    if (!e) { if (g.time - t0 < 4) g.social?.later ? g.social.later(() => this.arrive(c, driven, id, t0), 0.1) : (this.job = null); else this.job = null; return; }
    this.job = null; this.got = true;
    // (no longer the traffic's; its driver still in till the door opens)
    const T = this.T, i = T.cars.indexOf(c);
    if (driven) { if (i >= 0) { T.drop(c); T.cars.splice(i, 1); this.game.townshare?.hurry(); } g.passers?.driver(id, c); g.police?.crime(c.k === POLICE ? 'steal_patrol' : 'carjack', c.x, c.y); }
    else { T.parkT = 0; const q = T.parked.findIndex(o => spotKey(o) === spotKey(c)); if (q >= 0) { T.parked.splice(q, 1); T.v++; } }
    V.carDoors.enter(id, 0, 0);
    g.stats?.add?.('cars_taken', 1);
  }

  // ---------- those left about ----------
  // (whoever runs the world) Those of the street nobody drives and nobody is by: the last KEEP of them stay, the rest are gone
  sweep() {
    const g = this.game, V = this.V, w = g.world;
    if (!V || V.off || !V.decides() || !w) return;
    const L = V.list.filter(v => v.rec.sc && !v.rec.by && !v.rec.o);
    if (L.length <= KEEP) return;
    const who = [g.player, ...(g.live?.joined ? [...g.live.peers.values()].filter(q => q.playing).map(q => q.entity || (Array.isArray(q.at) ? { x: q.at[0], y: q.at[1] } : null)) : [])].filter(Boolean);
    let n = L.length - KEEP;
    for (const v of L) { if (n <= 0) break; if (who.some(e => Math.hypot(dxOf(v.rec.x, e.x), v.rec.y - e.y) < FAR) || V.occupants(v.id).some(Boolean)) continue; removeVehicle(w, v.id, v.key); V.touched(); n--; }
  }
}
