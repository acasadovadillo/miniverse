// The police of the towns (city phase 4): how much they want you, one star to five, as any game of the kind does, and those who come
// after you. The village and its hamlets have Ramiro and his fines (law.js); this is for the streets of the real towns (traffic.js on),
// where nobody knows you: a car taken, somebody hit, run over or killed, shots.
//   crime(kind, x, y)   something done there by this player. It counts only if somebody sees it (a person near, WITNESS, who takes a
//                       moment to call; or the police themselves), and not in creative, as a spectator, in peaceful nor with
//                       /gamerule doLaw false. Each kind adds its heat, and has the stars it gives at least (CRIMES)
//   stars, seen         0 to 5; are they looking at you right now? While nobody is, the stars blink, and after LOSE seconds it is over
// Those who come: patrol cars (the traffic's own kind 'police', c.cop: this file drives them, by the streets with a route
// (world/streetroute.js) and straight at you when near) and the officers who get out of them (passers.js, P.cop). They go to where they
// last saw you and look round there. From three stars on they shoot. Caught (an officer by you for a moment, or your car boxed in): a
// fine by the stars, and out at the door of the police station.
// Each game runs its own player's chase; the others see the cars, their lights and the officers as they see the rest (townshare.js).
// Children are never touched. Nothing is saved: loaded again, it is over.
import { POLICE } from './carshapes.js';
import { COPS } from './passers.js';
import { newId } from './townshare.js';
import { routeTo } from './world/streetroute.js';
import { solid } from './world/walkways.js';
import { collide } from './physics.js';
import { Settings } from './settings.js';
import { Audio } from './audio.js';
import { siren as sirenVoice } from './enginesound.js';
import { hud } from './ui/hud.js';
import { blips } from './ui/blips.js';
import { t, tList } from './i18n.js';
import { apagada } from './opciones.js';

const OFF = apagada('police'), DOORS = [{ x: -22693.9, y: -6864.7, name: 'city.place.police' }, { x: 53101.4, y: 61535.2, name: 'city.place.guards' }];   // (the ways out of Castello's police station, citygrand.js HALLS '0,2/10', and of Madrigal's Civil Guard post, premises.js 'guards')
// [heat, the stars it gives at least, m a person sees or hears it from, the stars it gives at most, s before the same again counts]
export const CRIMES = {
  carjack: [1, 1, 26, 3, 3], break_in: [0.7, 1, 14, 2, 3], steal_patrol: [2.2, 2, 40, 4, 3], assault: [0.6, 1, 22, 2, 1.5], ko: [0.5, 1, 22, 3, 1.5], run_over: [1.2, 1, 32, 4, 0.8], kill: [2, 2, 34, 5, 0.5],
  shots: [0.6, 1, 60, 3, 2.5], ram: [0.7, 2, 40, 3, 7], hit_officer: [1.1, 2, 40, 4, 2.5], kill_officer: [3, 3, 60, 5, 0.5],
};
const AT = [0, 1, 2.4, 4.5, 8, 13], LOSE = [0, 16, 24, 34, 48, 62], CARS = [0, 1, 2, 3, 4, 5], CARS_LOW = [0, 1, 2, 2, 3, 3], MEN = 6, MEN_LOW = 4;
const CALL = 1.6, LOOK = 0.25, EYES = 62, EYES_NIGHT = 42, FOOT_EYES = 42;       // s for somebody to call; s between two looks; m seen from a car (by day, at night) and on foot
const RUN = 5.1, GRAB = 1.25, GRAB_S = 0.75, BOXED_S = 2.2, OUT_R = 15;           // m/s of an officer; m and s to be caught; s stopped with one at your door; m to you for them to get out
const FINE = [0, 20000, 45000, 90000, 160000, 300000], GUN_AT = 3, SHOT = [1.3, 2.4], REACH = 24, HURT = 2.1;
const FAST = [0, 15, 17, 19, 21, 23], TURN = 0.62;                               // m/s of their cars; how far they steer (rad)

export class Police {
  constructor(game) { this.game = game; this.heat = 0; this.stars = 0; this.seen = false; this.calls = []; this.crumbs = []; this.last = null; this.stats = { ms: 0 }; this.zero(); }
  zero() { this.heat = this.stars = 0; this.seen = false; this.away = 0; this.calls.length = 0; this.crumbs.length = 0; this.last = null; this.lookT = this.unitT = 0; this.grab = 0; this.boxed = 0; this.busted = false; this.shotAt = -9; this.last_ = {}; }
  reset() { this.siren?.stop(); this.siren = null; this.zero(); }
  onEnd() { this.reset(); }
  onDeath() { if (this.stars) this.over(false); }
  get T() { return this.game.traffic; }
  get W() { return this.game.passers; }
  get on() { const g = this.game; return !OFF && !!this.T?.on && g.gamemode === 'survival' && g.rules?.doLaw !== false && g.difficulty !== 'peaceful' && g.scene === g.world; }
  get low() { return Settings.v.people === 'performance'; }
  cops() { return this.T.cars.filter(c => c.cop && c.far == null); }
  men() { return this.W.list.filter(P => P.cop && P.far == null); }

  // ---------- what one does ----------
  crime(kind, x, y) {
    const C = CRIMES[kind];
    if (!C || !this.on || this.busted || this.game.dying) return;
    if ((this.last_[kind] ?? -99) > this.game.time - C[4]) return;
    const by = this.witness(x, y, C[2]) || (kind === 'carjack' || kind === 'steal_patrol' ? 1 : 0);   // (whoever was at the wheel tells, at least)
    if (by) this.last_[kind] = this.game.time;
    if (by === 2) this.add(kind); else if (by === 1 && !this.calls.some(q => q.kind === kind)) this.calls.push({ kind, t: this.stars ? 0.4 : CALL });
  }
  // Who sees what is done at (x, y)? 2 the police, 1 somebody on foot or at the wheel, 0 nobody
  witness(x, y, r) {
    const h = Math.max(r, 48);
    if (this.stars && this.seen) return 2;
    for (const c of this.T.cars) if (c.k === POLICE && Math.hypot(c.x - x, c.y - y) < h && this.clear(c.x, c.y, x, y)) return 2;
    for (const P of this.W.list) if (P.k >= COPS && !P.down && Math.hypot(P.x - x, P.y - y) < h && this.clear(P.x, P.y, x, y)) return 2;
    for (const P of this.W.list) { const d = Math.hypot(P.x - x, P.y - y); if (!P.down && !P.seat && d > 0.6 && d < r && (r > 50 || this.clear(P.x, P.y, x, y))) return 1; }
    for (const c of this.T.cars) { const d = Math.hypot(c.x - x, c.y - y); if (d > 3 && d < r && this.clear(c.x, c.y, x, y)) return 1; }
    return 0;
  }
  add(kind) {
    const C = CRIMES[kind], had = this.stars;
    this.heat = Math.max(this.heat, Math.min(this.heat + C[0], (AT[C[3] + 1] ?? 16) - 0.01), AT[Math.max(C[1], had)]);
    this.stars = AT.findLastIndex(h => this.heat >= h - 1e-6);
    this.away = 0; this.here();
    if (this.stars > had) { this.unitT = 0; Audio.noiseHit?.(had ? 520 : 420, 0.18, 0.35); if (!had) hud.toast(t('police.wanted'), 'warn'); }
  }
  here() { const p = this.game.player; this.last = { x: p.x, y: p.y }; }
  // Nothing built between the two? (looked at every couple of metres)
  clear(x0, y0, x1, y1) {
    const C = this.game.city, d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 2.4);
    if (!C) return true;
    for (let i = 1; i < n; i++) if (C.inHouse(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }

  // ---------- each frame ----------
  update(dt) {
    const g = this.game, p = g.player;
    if (!(dt > 0)) return;
    if (!this.on || !p) { if (this.stars || this.calls.length) this.lost(); this.sound(null); return; }
    const t0 = performance.now(); dt = Math.min(dt, 0.1);
    for (let i = this.calls.length - 1; i >= 0; i--) if ((this.calls[i].t -= dt) <= 0) { const q = this.calls.splice(i, 1)[0]; this.add(q.kind); }
    if (this.stars && !this.busted) {
      const C = this.crumbs, e = C[C.length - 1];
      if (!e || Math.hypot(e[0] - p.x, e[1] - p.y) > 1.1) { C.push([p.x, p.y]); if (C.length > 70) C.shift(); }
      if ((this.lookT -= dt) <= 0) { this.lookT = LOOK; this.look(p); }
      if (this.seen) { this.away = 0; this.here(); } else if ((this.away += dt) > LOSE[this.stars]) this.lost();
      if ((this.unitT -= dt) <= 0) { this.unitT = 0.8; this.units(p); }
      this.boxIn(p, dt);
    }
    this.sound(p);
    this.stats.ms += (performance.now() - t0 - this.stats.ms) * 0.05;
  }
  // Do they see you? (each by turns the cheapest first: how far, then what there is between)
  look(p) {
    const g = this.game, S = g.vehicles?.seat, night = g.days?.isNight?.(), low = p.crouch ? 0.6 : 1, far = (night ? EYES_NIGHT : EYES) * (S ? 1.15 : low);
    let seen = false;
    for (const c of this.T.cars) { if (c.k !== POLICE || c.far != null || (c.cop && !c.cop.crew)) continue; const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < far && (d < 14 || (p.x - c.x) * c.ux + (p.y - c.y) * c.uy > -d * 0.55) && this.clear(c.x, c.y, p.x, p.y)) { seen = true; if (!c.cop) this.enlist(c); break; } }
    if (!seen) for (const P of this.W.list) if (P.k >= COPS && P.far == null && !P.down && !P.held) { const d = Math.hypot(P.x - p.x, P.y - p.y); if (d < FOOT_EYES * low && this.clear(P.x, P.y, p.x, p.y)) { seen = true; break; } }
    this.seen = seen;
  }
  // It is over: they lose you (lost) or have you
  lost() { const had = this.stars; this.over(true); if (had) { this.escaped = true; hud.toast(t('police.lost')); } }
  over(go) {
    this.zero(); if (!this.T) return;
    for (const c of this.T.cars) if (c.cop) { c.cop = null; c.siren = false; if (c.far == null) this.T.rejoin(c); }
    for (const P of this.W.list) if (P.cop) { P.cop = null; if (P.e) P.e.tool = null; if (P.far == null && !P.held) this.W.settle(P); }
  }

  // ---------- how many, and from where ----------
  enlist(c) { c.cop = { crew: 2, path: null, i: 0, t: 0, stuck: 0, back: 0, off: 0 }; c.siren = true; this.T.leave(c); c.l = c.next = c.curve = c.path = null; c.robbed = 0; }
  units(p) {
    const T = this.T, L = this.cops(), want = (this.low ? CARS_LOW : CARS)[this.stars], to = this.last || p;
    let n = 0;
    for (const c of L) { const d = Math.hypot(c.x - p.x, c.y - p.y); if ((d > 170 || c.cop.stuck > (d > 70 ? 3 : 7) && d > 28 || (!c.cop.crew && d > 60)) && T.hid(c.x, c.y)) c.lost = true; else if (c.cop.crew) n++; }
    // (first the patrols that happen to be near)
    if (n < want) for (const c of T.cars) if (n < want && c.k === POLICE && !c.cop && c.far == null && !c.lost && Math.hypot(c.x - to.x, c.y - to.y) < 130) { this.enlist(c); n++; }
    for (let i = 0; i < 10 && n < want; i++) { const c = T.call(p, POLICE); if (c) { this.enlist(c); n++; break; } }
    for (const P of this.men()) if (P.d > 75 && this.W.hid(P.x, P.y)) P.lost = true;
  }

  // ---------- a car of theirs (traffic.js update, in place of its own driving) ----------
  // Where it goes: to you while they see you, else to where they did, and round about
  goalOf(c, p) {
    const S = this.game.vehicles?.seat, K = c.cop;
    if (this.seen) { const v = S ? this.game.vehicles.speedOf(S.id) || 0 : 0, y = p.yaw ?? 0, V = S && this.game.vehicles.shown.get(S.id); K.roam = null; return V ? [V.x + Math.sin(V.yaw ?? y) * v * 0.5, V.y + Math.cos(V.yaw ?? y) * v * 0.5] : [p.x, p.y]; }
    const L = this.last || p;
    if (!K.roam || Math.hypot(K.roam[0] - c.x, K.roam[1] - c.y) < 9 || K.roamT < 0) { const near = Math.hypot(L.x - c.x, L.y - c.y) < 14 || K.roam, a = Math.random() * 6.283, r = near ? 20 + Math.random() * 45 : 0; K.roam = [L.x + Math.sin(a) * r, L.y + Math.cos(a) * r]; K.roamT = 14; K.t = 0; }
    return K.roam;
  }
  car(c, dt, p) {
    const g = this.game, T = this.T, K = c.cop, S = g.vehicles?.seat, x = c.x, y = c.y, D = Math.hypot(p.x - x, p.y - y), pv = S ? Math.abs(g.vehicles.speedOf(S.id) || 0) : 0;
    if (K.roamT !== undefined) K.roamT -= dt;
    c.brake = false; c.stuck = c.wait = 0;
    if (!K.crew) { c.v = Math.max(0, c.v - 9 * dt); c.brake = true; this.roll(c, dt); this.board(c, D, pv); return; }
    // (near you, on foot or stopped: they get out)
    const by = this.seen && D < OUT_R + (S ? -4 : 0) && pv < 2.5;
    if (by) { c.v = Math.max(0, c.v - 11 * dt); c.brake = true; this.roll(c, dt); if (c.v < 0.4) this.getOut(c, p); return; }
    const [tx, ty] = this.goalOf(c, p), d = Math.hypot(tx - x, ty - y), straight = d < 34 && (K.sight = (K.sightT = (K.sightT || 0) - dt) > 0 ? K.sight : (K.sightT = 0.4, this.clear(x, y, tx, ty)));
    if (!straight && (K.t -= dt) <= 0) { K.t = 1.4 + Math.random() * 0.5; K.path = routeTo(x, y, tx, ty); K.i = 0; }
    // (the point ahead it steers to)
    let ax = tx, ay = ty, run = d;
    if (!straight && K.path) {
      const Q = K.path, look = Math.max(5.5, c.v * 0.75);
      while (K.i < Q.length - 1 && (Math.hypot(Q[K.i][0] - x, Q[K.i][1] - y) < look || (K.i + 1 < Q.length && Math.hypot(Q[K.i + 1][0] - x, Q[K.i + 1][1] - y) < Math.hypot(Q[K.i][0] - x, Q[K.i][1] - y)))) K.i++;
      [ax, ay] = Q[K.i]; run = (Q.length - K.i) * 6 + Math.hypot(ax - x, ay - y);
    }
    // (which side it goes by: the clearest of a few ways, the nearest to where it wants to go)
    const a0 = Math.atan2(ax - x, ay - y), L = Math.min(8 + c.v * 0.9, Math.max(7, run)); let best = null, bs = 1e9;
    this.around(c);
    for (const o of [0, 0.16, -0.16, 0.34, -0.34, 0.6, -0.6, 0.95, -0.95]) {
      const a = a0 + o, f = this.free(c, a, L, S?.id), s = Math.abs(o) * 1.5 + Math.abs(o - K.off) * 0.5 + (L - f) / L * 4;
      if (s < bs) { bs = s; best = [a, f, o]; }
    }
    K.off += (best[2] - K.off) * Math.min(1, dt * 5);
    const turn = (a => Math.atan2(Math.sin(a), Math.cos(a)))(best[0] - c.yaw), ram = this.seen && S && D < 16 && straight;
    let want = FAST[this.stars] || 15; want *= Math.max(0.24, 1 - Math.abs(turn) * 0.85); if (!ram) want = Math.min(want, Math.sqrt(2 * 7 * Math.max(0, best[1] - c.K.l - 0.9))); if (this.seen && !S) want = Math.min(want, 5 + D * 0.45);
    // (wedged in: back a little, the wheels the other way)
    if (K.back > 0) { K.back -= dt; c.v += (-3.2 - c.v) * Math.min(1, dt * 4); } else {
      c.v += Math.max(-11 * dt, Math.min(5.2 * dt, want - c.v)); c.brake = want < c.v - 0.5;
      if (Math.abs(c.v) < 0.7) { if ((K.jam = (K.jam || 0) + dt) > 1.3) { K.jam = 0; K.back = 1.1; K.stuck += 2.4; K.t = 0; } } else { K.jam = 0; if (c.v > 4) K.stuck = Math.max(0, K.stuck - dt); }
    }
    const w = Math.abs(c.v) * Math.tan(TURN) / (c.K.l * 1.15), st = Math.max(-w, Math.min(w, turn * 3.4)) * (c.v < 0 ? -1 : 1);
    c.yaw += st * dt; c.turn += (Math.max(-0.6, Math.min(0.6, turn * 1.4)) - c.turn) * Math.min(1, dt * 7);
    this.roll(c, dt);
    this.shove(c, p);
  }
  roll(c, dt) {
    c.ux = Math.sin(c.yaw); c.uy = Math.cos(c.yaw); const x = c.x, y = c.y, d = c.v * dt, nx = x + c.ux * d, ny = y + c.uy * d, s = Math.sign(c.v) || 1, C = this.game.city;
    // (never into a house)
    if (d && C?.inHouse(nx + c.ux * c.K.l * s, ny + c.uy * c.K.l * s)) { c.v *= -0.15; return; }
    c.x = nx; c.y = ny; c.spin += d; this.T.ride(c, x, y, dt);
  }
  // What there is near a car of theirs, in circles: other cars, vehicles, people
  around(c) {
    const N = (this.near ||= []); N.length = 0; const R = 26, T = this.T, add = (x, y, r) => { if (Math.abs(x - c.x) < R && Math.abs(y - c.y) < R) N.push(x, y, r); };
    for (const L of [T.cars, T.parked]) for (const o of L) if (o !== c && Math.abs(o.x - c.x) < R && Math.abs(o.y - c.y) < R) { const s = Math.sin(o.yaw), k = Math.cos(o.yaw), l = o.K.l * 0.6; add(o.x + s * l, o.y + k * l, o.K.w); add(o.x, o.y, o.K.w); add(o.x - s * l, o.y - k * l, o.K.w); }
    for (const P of this.W.list) if (!P.cop) add(P.x, P.y, 0.3);
    for (const q of T.near) if (q[3] === 3) add(q[0], q[1], q[2]);
  }
  // How far it could go along a in L metres (its own: the vehicle you are in, that it may run into)
  free(c, a, L) {
    const s = Math.sin(a), k = Math.cos(a), N = this.near, C = this.game.city, w = c.K.w + 0.2; let f = L;
    const S = this.game.vehicles?.seat, V = S && this.seen && this.game.vehicles.shown.get(S.id);
    for (let i = 0; i < N.length; i += 3) { const dx = N[i] - c.x, dy = N[i + 1] - c.y, u = dx * s + dy * k; if (u < 0.5 || u > f + N[i + 2]) continue; if (Math.abs(dy * s - dx * k) < w + N[i + 2] && !(V && Math.hypot(N[i] - V.x, N[i + 1] - V.y) < 2.4)) f = Math.max(0, u - N[i + 2]); }
    for (let m = 3.5; m < f; m += 3) { const x = c.x + s * m, y = c.y + k * m; if (C?.inHouse(x - k * w, y + s * w) || C?.inHouse(x + k * w, y - s * w) || solid(this.game.world, Math.floor(x), Math.floor(y), true)) { f = m - 1.5; break; } }
    return f;
  }
  // The others get out of its way a little; and running into you on foot knocks you down (traffic.js hits)
  shove(c, p) {
    for (const o of this.T.cars) if (o !== c && !o.cop && o.far == null && o.l && !o.curve) { const dx = o.x - c.x, dy = o.y - c.y, f = dx * c.ux + dy * c.uy; if (f > 0 && f < 32 && Math.abs(dy * c.ux - dx * c.uy) < 4 && o.ux * c.ux + o.uy * c.uy > 0.6 && !o.latTo) { const room = o.l.half - (o.l.way.park ? 2 : 0) - o.K.w; o.latTo = Math.max(0, Math.min(1.1, room - Math.abs(o.lat) - 1.2)); o.latM = o.m + 14; o.v *= 0.97; } }
  }

  // ---------- the officers ----------
  getOut(c, p) {
    const W = this.W, most = this.low ? MEN_LOW : MEN, have = this.men().length, n = Math.min(c.cop.crew, most - have);
    if (n <= 0) return;
    const lx = Math.cos(c.yaw), ly = -Math.sin(c.yaw);
    for (let i = 0; i < n; i++) {
      const s = i ? -1 : 1, x = c.x + lx * s * (c.K.w + 0.5), y = c.y + ly * s * (c.K.w + 0.5); if (this.game.city?.inHouse(x, y)) continue;
      const P = W.make(newId(), COPS + ((c.id + i) % 2), x, y); P.cop = { car: c.id, grab: 0, shot: 1 + Math.random(), i: -1 }; P.set = true; P.ux = p.x - x; P.uy = p.y - y; const l = Math.hypot(P.ux, P.uy) || 1; P.ux /= l; P.uy /= l; P.d = Math.hypot(x - p.x, y - p.y);
      W.list.push(P); c.cop.crew--; if (i === 0 && P.d < 30) { W.wake(P); this.say(P, 'police.halt'); }
    }
    c.siren = true; Audio.noiseHit?.(160, 0.12, 0.3);
  }
  // You are off in a car: those by theirs get back in
  board(c, D, pv) {
    if (this.seen && D < 26 && pv < 3) return;
    const L = this.men().filter(P => P.cop.car === c.id && !P.down && !P.held); if (!L.length) { if (!c.cop.crew && !this.men().some(P => P.cop.car === c.id) && (c.cop.idle = (c.cop.idle || 0) + 1) > 240) c.lost = this.T.hid(c.x, c.y); return; }
    let all = true; for (const P of L) { P.cop.home = true; if (Math.hypot(P.x - c.x, P.y - c.y) > 2.6) all = false; }
    if (all) { for (const P of L) P.lost = true; c.cop.crew = L.length; c.cop.t = 0; }
  }
  say(P, key) { this.W.say(P, key); }
  // One of them on foot, this frame (passers.js update)
  officer(P, dt) {
    const g = this.game, p = g.player, K = P.cop, S = g.vehicles?.seat, V = S && g.vehicles.shown.get(S.id), pv = S ? Math.abs(g.vehicles.speedOf(S.id) || 0) : Math.hypot(p.vx || 0, p.vy || 0), D = Math.hypot(p.x - P.x, p.y - P.y), e = P.e;
    if (K.home) { const c = this.T.cars.find(o => o.id === K.car); if (!c || (this.seen && pv < 3 && D < 18)) K.home = false; else { this.go(P, c.x, c.y, RUN, dt); return; } }
    if ((K.eyeT = (K.eyeT ?? Math.random() * 0.3) - dt) <= 0) { K.eyeT = 0.3; K.eye = D < 2.5 || D < FOOT_EYES && this.clear(P.x, P.y, p.x, p.y); }
    const armed = this.stars >= GUN_AT && !this.busted;
    if (e) { if (armed) (e.tool ||= { held: 'shotgun', swing: 0, gun: { aim: 0, zoom: 0, kick: 0, rk: 0, phase: -1, bolt: 0, open: 0, pitch: 0, k: 'shotgun' } }); else if (e.tool) e.tool = null; const G = e.tool?.gun; if (G) { G.aim += ((K.aim ? 1 : 0) - G.aim) * Math.min(1, dt * 8); G.kick *= Math.exp(-dt * 9); } }
    K.aim = false;
    if (this.busted) { this.stand(P, p, dt); return; }
    if (K.eye) {
      K.i = -1;
      // (armed: from a few steps away, unless you are down or your hands are empty and you stand still)
      if (armed && D < REACH && D > 2.4 && !(pv < 0.4 && !S && this.game.time - this.shotAt > 6)) {
        K.aim = true; this.stand(P, p, dt);
        if ((K.shot -= dt) <= 0) { K.shot = SHOT[0] + Math.random() * (SHOT[1] - SHOT[0]); this.shoot(P, p, D, pv, S); }
        if (D < 12) return;
      }
      const reach = S ? GRAB + 0.9 : GRAB;
      if (D < reach) { this.stand(P, p, dt); if (pv < (S ? 1.2 : 99)) K.grab += dt; if (K.grab > (S ? BOXED_S : GRAB_S) && !(p.down?.kind === 'dead')) this.caught(P); return; }
      K.grab = Math.max(0, K.grab - dt * 1.5);
      this.go(P, V ? V.x : p.x, V ? V.y : p.y, D > 4 || pv > 1 ? RUN : 2.6, dt); return;
    }
    // (out of sight: by where you went)
    K.grab = 0; const C = this.crumbs;
    if (this.seen || this.away < 6) { if (K.i < 0 || K.i >= C.length) { let b = 1e9; C.forEach((q, i) => { const d = Math.hypot(q[0] - P.x, q[1] - P.y); if (d < b) { b = d; K.i = i; } }); } while (K.i < C.length - 1 && C[K.i] && Math.hypot(C[K.i][0] - P.x, C[K.i][1] - P.y) < 1.2) K.i++; const q = C[K.i]; if (q) { this.go(P, q[0], q[1], RUN * 0.95, dt); return; } }
    if (!K.roam || Math.hypot(K.roam[0] - P.x, K.roam[1] - P.y) < 1.5 || (K.roamT -= dt) < 0) { const L = this.last || p, a = Math.random() * 6.283, r = 4 + Math.random() * 16; K.roam = [L.x + Math.sin(a) * r, L.y + Math.cos(a) * r]; K.roamT = 5; }
    this.go(P, K.roam[0], K.roam[1], 2.6, dt);
  }
  stand(P, p, dt) { P.v = 0; P.gx = P.x; P.gy = P.y; this.W.face(P, p.x - P.x, p.y - P.y, dt); this.body(P, 0, dt); }
  go(P, x, y, v, dt) {
    const w = this.game.world, dx = x - P.x, dy = y - P.y, d = Math.hypot(dx, dy) || 1, s = Math.min(d, v * dt);
    let ux = dx / d, uy = dy / d; const K = P.cop;
    // (kept from going on by something: round it, by one side for a while)
    if (K.side > 0) { K.side -= dt; const a = K.way * 1.15, c = Math.cos(a), n = Math.sin(a), q = ux * c - uy * n; uy = ux * n + uy * c; ux = q; }
    const q = { x: P.x + ux * s, y: P.y + uy * s }; collide(q, w.collidersNear(q.x, q.y), 0.25);
    for (const o of this.W.list) if (o !== P && o.cop && Math.abs(o.x - q.x) < 0.6 && Math.abs(o.y - q.y) < 0.6) { const a = q.x - o.x || 0.01, b = q.y - o.y, l = Math.hypot(a, b) || 1; if (l < 0.6) { q.x += a / l * (0.6 - l) * 0.5; q.y += b / l * (0.6 - l) * 0.5; } }
    if (this.game.city?.inHouse(q.x, q.y) && !this.game.city.inHouse(P.x, P.y)) { q.x = P.x; q.y = P.y; }
    const m = Math.hypot(q.x - P.x, q.y - P.y); if (m < s * 0.35 && d > 1) { if ((K.held = (K.held || 0) + dt) > 0.25) { K.held = 0; K.side = 0.9; K.way = Math.random() < 0.5 ? 1 : -1; } } else K.held = 0;
    P.x = P.gx = q.x; P.y = P.gy = q.y; P.v = dt > 0 ? m / dt : 0; P.s += m; this.W.face(P, ux, uy, dt); this.body(P, P.v, dt);
  }
  body(P, v, dt) { const e = P.e; P.dx = P.dy = 0; P.road = true; P.flee = v > 3 ? 0.1 : 0; if (!e) return; e.x = P.ex = P.x; e.y = P.ey = P.y; e.vx = P.ux * v; e.vy = P.uy * v; e.step += v * dt * 3.2; e.gait = v > 3 ? 1 : 0; e.faceTo(P.ux, P.uy); }
  // A shot of theirs: heard, and it hits the less the farther and the faster you go
  shoot(P, p, D, pv, S) {
    const g = this.game, near = Math.max(0.2, 1 - D / 60); g.firearms?.bang(near * 0.8, D > 30); if (P.e?.tool?.gun) P.e.tool.gun.kick = 1; this.shotAt = g.time;
    if (p.down || g.dying) return;
    const hit = 0.62 * (1 - D / (REACH * 1.5)) * (pv > 6 ? 0.35 : pv > 3 ? 0.6 : 1) * (S ? 0.35 : 1);
    if (Math.random() < hit) { g.combat?.hurt(HURT * (0.7 + Math.random() * 0.6) * (this.stars > 3 ? 1.25 : 1), 'shot', 0); g.body?.hit?.(); }
  }
  // Knocked out with one of them by: caught there
  boxIn(p, dt) { if (p.down?.kind === 'ko' && this.seen && this.men().some(P => P.d < 4)) { if ((this.boxed += dt) > 1.2) this.caught(null); } else this.boxed = 0; }

  // ---------- caught ----------
  get fine() { return FINE[this.stars] || 0; }
  caught(P) {
    const g = this.game; if (this.busted || g.dying) return;
    this.busted = true; const fine = this.fine; if (P) this.say(P, 'police.got_you');
    hud.toast(t('police.caught'), 'warn');
    const go = () => {
      const p = g.player; if (!p || g.dying) { this.over(true); return; }
      if (g.vehicles?.seat) g.vehicles.getOut(true, { now: true });
      const pay = Math.min(fine, Math.max(0, Math.floor(g.money || 0))); if (pay) g.addMoney(-pay);
      p.down = null; p.vx = p.vy = 0;
      const D = this.station(); this.over(true);
      if (D) g.teleport(D.x, D.y, true);
      hud.toast(t(pay ? 'police.fined' : 'police.let_go', { n: pay }), 'warn');
      g.stats?.add?.('arrests', 1); g.onSave?.();
    };
    setTimeout(() => { if (!this.busted) return; if (!g.law?.fade?.(go)) go(); }, 1500);
  }
  // At the counter of the police station: giving oneself up, for less than being caught costs
  async desk(w) {
    const g = this.game;
    if (!this.stars) { const L = tList('police.desk.hello'); await hud.say(w.name, [L[w.said++ % (L.length || 1)] || ''], { e: w }); return; }
    const n = Math.round(this.fine * 0.6), i = await hud.ask(w.name, t('police.desk.ask', { n }), [t('police.desk.yes'), t('npc.nilo.not_now')]);
    if (i !== 0 || !this.stars) return;
    const pay = Math.min(n, Math.max(0, Math.floor(g.money || 0))); if (pay) g.addMoney(-pay); this.gaveUp = true; this.over(true);
    hud.toast(t(pay ? 'police.desk.paid' : 'police.let_go', { n: pay }), 'warn'); g.onSave?.();
  }
  // Before the door of the police station: the town's (its place is known, loaded or not), if it is within reach; or null
  station(r = 3500) { const p = this.game.player; return DOORS.find(D => Math.hypot(D.x - p.x, D.y - p.y) < r) || null; }

  // ---------- heard, and seen on the maps ----------
  sound(p) {
    let b = null, bd = 260; if (p && Audio.on) for (const c of this.T?.cars || []) if (c.siren && !(c.cop && !c.cop.crew)) { const d = Math.hypot(c.x - p.x, c.y - p.y); if (d < bd) { bd = d; b = c; } }
    if (b) (this.siren ||= sirenVoice({ remote: true })).at(b.x, b.y, b.h).on(); else if (this.siren) { this.siren.stop(); this.siren = null; }
  }
}
blips.source('police', (out, { game }) => {
  const P = game.police; if (!P?.on) return;
  const D = P.station(1800);   // (Madrigal's post is among its premises: townblips.js)
  if (D === DOORS[0]) { const b = out.add('place', D.x, D.y); b.glyph = 'law'; b.color = '#8fb8ff'; b.name = t(D.name); b.to = { x: D.x, y: D.y, kind: 'place', id: 'police' }; }
  if (!P.stars) return;
  for (const c of game.traffic.cars) if (c.siren) { out.add('police', c.x, c.y); }
  for (const q of game.passers?.list || []) if (q.k >= COPS && (q.cop)) { const b = out.add('police', q.x, q.y); b.color = '#9cc0ff'; b.small = true; }
});
