// Living horses (ROADMAP FASE 5: «Caballos: respiración, orejas, que se asusten con ruidos y vehículos»). The breathing
// itself is drawn in three/animals.js animateHorse (slow at rest, faster after a gallop, settling over about a minute; the
// steam in the cold was already fx.js's); this file decides what the ears follow and the startles:
//   - The ears (every horse drawn, three/actors.js horseState → ears()): turned towards the last loud thing heard near
//     (presence.js noise, the same sounds the wild animals hear: a horn, a bark, a tool, a door...) or a vehicle going by,
//     flicking idly otherwise, and pinned back while it shies or rears, after a thunderbolt, or scared.
//   - A startle: a loud noise (LOUD or more: a bark, a horn) within STARTLE_M × its loudness, or a vehicle passing close and
//     fast (CAR_R at CAR_V or more, or CAR_NEAR at CAR_SLOW). Thunder and monsters, boars and wolves were already horse.js's
//     and horseacts.js's (they rear or shy, as before).
//       · A horse nobody rides: whoever runs the world plays horseacts.js's shy (seen by everybody through the herd).
//       · The ridden one (the rider's own game, survival and not peaceful, as horse.js's spooks): a quick sidestep away from
//         it and a snort; if the rider's horsemanship is low (the bond's level plus the farming skill, under SKILL_OK) it may
//         also refuse to go on for BALK_S, or bolt BOLT_M forward with no control. Never a throw, and a child only balks.
//   - Transient, never saved: a.fearUntil (an unridden horse, this game's art), p.horseFear (the local rider's).
//
//   game.horselife = game.addSystem(new HorseLife(game)), after horseacts.
//   horselife.heard(x, y, n)      presence.js noise: something loud (senses.js EVENT) at (x, y)
//   horselife.ears(S, e, h, dt)   (actors.js) S.earP, S.earN (yaw, rad: the ear on +x, on -x) and S.pin (0..1) for this frame
//   horselife.startle(src)        the ridden horse, now (the console: pueblo.horselife.startle())
// ?caballovivo=0: none of it (and horse.js throws a child rider as before).
import { apagada } from './opciones.js';
import { t } from './i18n.js';
import { Audio } from './audio.js';
import { levelOf, SPOOK, SPOOK_EVERY } from './horse.js';
import { statsOf } from './horsebreeds.js';
import { distOf, dxOf, wrapX } from './world/planet.js';
import { collide } from './physics.js';

export const LOUD = 1.5, STARTLE_M = 8, EAR_M = 30, EAR_S = 2.5;   // (n of a bark or a horn: 12 m)
export const CAR_V = 8, CAR_R = 9, CAR_SLOW = 4, CAR_NEAR = 4, CAR_EAR = 30, CAR_HEAR = 2;   // m/s and m
export const SKILL_OK = 3, BALK_K = 0.5, BALK_S = 1.4, BOLT_M = 5, BOLT_S = 1.1, SIDESTEP = 0.8, SHY_S = 0.6, FEAR_S = 3;
const TICK = 0.25, UNRIDDEN_EVERY = 20, CARS = 8, EAR_MAX = 2, BOLT_EARS = 1.4, R_BODY = 0.6;
const NOISE_W = 1, CAR_W = 1;   // (how much of the bond's spook chance each source has)
const child = p => !!(p && (p.kid || p.child || p.look?.child || p.look?.age === 'child'));

export class HorseLife {
  constructor(game) {
    this.game = game;
    this.off = apagada('caballovivo');
    this.sound = { x: 0, y: 0, at: -Infinity, reach: 0 };
    this.cars = Array.from({ length: CARS }, () => ({ x: 0, y: 0, v: 0 }));
    this.nCars = 0;
    this.q = { x: 0, y: 0 };
    this.reset();
  }
  reset() {
    this.t = 0; this.bolts = undefined; this.boltAt = -Infinity; this.carNear = false;
    this.move = null; this.next = null;
    this.sound.at = -Infinity; this.nCars = 0;
  }
  get decides() { return !this.game.live?.guest; }

  // ---------- what is heard ----------
  heard(x, y, n) {
    if (this.off || !Number.isFinite(x) || !Number.isFinite(y) || !(n > 0)) return;
    const g = this.game, S = this.sound;
    S.x = x; S.y = y; S.at = g.time; S.reach = EAR_M * Math.min(1.5, n);
    if (n < LOUD || g.scene !== g.world) return;
    const r = STARTLE_M * n, p = g.player;
    if (p?.mount && distOf(p.x, p.y, x, y) < r) this.startle(S, NOISE_W);
    if (this.decides) for (const a of g.ranch?.animals || []) if (distOf(a.x, a.y, x, y) < r) this.shyLoose(a, S, NOISE_W);
  }

  // ---------- each step ----------
  update(dt) {
    if (this.off) return;
    const g = this.game, p = g.player;
    if (this.move && p?.mount) this.moving(dt, p);
    else this.move = null;
    if ((this.t += dt) < TICK) return;
    this.t = 0;
    const bolts = g.days?.bolts || 0;
    if (bolts > (this.bolts ?? bolts)) this.boltAt = g.time;
    this.bolts = bolts;
    this.carsNow();
    if (g.scene !== g.world) { this.carNear = false; return; }
    // (the ridden horse: a car's rising edge)
    if (p?.mount) {
      const c = this.carAt(p.x, p.y);
      if (c && !this.carNear) this.startle(c, CAR_W);
      this.carNear = !!c;
    } else this.carNear = false;
    if (!this.decides || !this.nCars) return;
    for (const a of g.ranch?.animals || []) {
      if (!a.def?.ride || a.rider) continue;
      const c = this.carAt(a.x, a.y);
      if (c && !a.carNear) this.shyLoose(a, c, CAR_W);
      a.carNear = !!c;
    }
  }
  // The vehicles moving now, in a pool (no allocation): the one driven here and the others' from their 'vh'
  carsNow() {
    const V = this.game.vehicles, now = this.game.time;
    let n = 0;
    if (V && !V.off) {
      const D = V.drive;
      if (D?.cur && Number.isFinite(D.v) && Math.abs(D.v) > CAR_HEAR) { const c = this.cars[n++]; c.x = D.cur.x; c.y = D.cur.y; c.v = Math.abs(D.v); }
      for (const [id, R] of V.remote || []) {
        if (n >= CARS) break;
        if (now - R.at > 1 || !(Math.abs(R.v) > CAR_HEAR)) continue;
        const P = V.shown?.get(id) || R.last;
        if (!P || !Number.isFinite(P.x)) continue;
        const c = this.cars[n++]; c.x = P.x; c.y = P.y; c.v = Math.abs(R.v);
      }
    }
    this.nCars = n;
  }
  // A vehicle close and fast enough to scare a horse at (x, y), or null
  carAt(x, y) {
    for (let i = 0; i < this.nCars; i++) {
      const c = this.cars[i], d = distOf(c.x, c.y, x, y);
      if ((d < CAR_R && c.v >= CAR_V) || (d < CAR_NEAR && c.v >= CAR_SLOW)) return c;
    }
    return null;
  }

  // ---------- startles ----------
  // (whoever runs the world) A horse nobody rides: horseacts.js's shy, for everybody
  shyLoose(a, src, w) {
    const g = this.game, H = g.horseacts;
    if (!a.def?.ride || a.rider || a.inside || a.drove || !H || H.off) return;
    if (g.gamemode === 'creative' || g.gamemode === 'spectator' || g.difficulty === 'peaceful') return;
    if (g.time - (a.shyAt ?? -Infinity) < UNRIDDEN_EVERY || a.actHold > g.time) return;
    if (Math.random() >= SPOOK[levelOf(a.love) - 1] * statsOf(a).courage * w) return;
    a.fearUntil = g.time + FEAR_S;
    H.shy(a, src);
  }
  // The ridden horse (the rider's game): a sidestep away and a snort; with little horsemanship a refusal or a short bolt
  startle(src = null, w = 1) {
    const g = this.game, H = g.horse, p = g.player, a = H?.ridden;
    if (this.off || !a || !p?.mount || p.driving || H.off || !H.survival || g.difficulty === 'peaceful' || g.scene !== g.world) return false;   // (pulling a cart: not here)
    if (g.time - H.lastSpook < SPOOK_EVERY || H.held()) return false;
    const L = levelOf(a.love);
    if (src && Math.random() >= SPOOK[L - 1] * statsOf(a).courage * w * (g.time < H.calmUntil ? 0.5 : 1)) return false;
    H.lastSpook = H.spookAt = g.time;
    H.spooks++;
    // (away from it: to the side it is not on; a thunderbolt or nothing, either)
    const fx = p.face?.x || 0, fy = p.face?.y || 1, lx = -fy, ly = fx;
    const side = src ? (lx * dxOf(src.x, p.x) + ly * (src.y - p.y) > 0 ? -1 : 1) : (Math.random() < 0.5 ? -1 : 1);
    H.act('shy', SHY_S);
    if (p.horseAct) p.horseAct.side = side;
    p.horseFear = g.time + FEAR_S;
    (Audio.snort || Audio.neigh)?.call(Audio);
    this.go(lx * side, ly * side, SIDESTEP / SHY_S, SHY_S);
    const skill = L + (g.skills?.level?.('granja') || 0) / 5;
    let say = 'horse.shies';
    if (skill < SKILL_OK && Math.random() < BALK_K) {
      if (child(p) || Math.random() < 0.5) { H.balkUntil = g.time + BALK_S; say = 'horse.balks'; }
      else { H.balkUntil = g.time + BOLT_S; this.go(fx, fy, BOLT_M / BOLT_S, BOLT_S, SHY_S); say = 'horse.bolts'; }
    }
    g.gather?.float?.(t(say, { name: a.name }), '#ffb0a0');
    return true;
  }
  // (a sidestep, then maybe a bolt after it: wait s first)
  go(dx, dy, v, s, wait = 0) {
    if (wait && this.move) { this.next = { dx, dy, v, s }; return; }
    this.move = { dx, dy, v, until: this.game.time + s }; this.next = null;
  }
  moving(dt, p) {
    const g = this.game, M = this.move, w = g.world;
    if (g.time >= M.until) {
      const N = this.next;
      this.move = N ? { dx: N.dx, dy: N.dy, v: N.v, until: g.time + N.s } : null; this.next = null;
      return;
    }
    if (!w || g.scene !== w) { this.move = null; return; }
    const x = wrapX(p.x + M.dx * M.v * dt), y = p.y + M.dy * M.v * dt, q = this.q;
    if (w.blocked(x, y) || (w.waterDepth?.(x, y) || 0) > 0.6) { this.move = this.next = null; return; }
    q.x = x; q.y = y;
    collide(q, w.collidersNear(x, y), R_BODY);
    if (Math.abs(q.x - x) + Math.abs(q.y - y) > 0.02) { this.move = this.next = null; return; }   // (a wall, a fence, a tree: it stops)
    p.x = x; p.y = y;
  }

  // ---------- the ears (every horse drawn) ----------
  // S: actors.js's state of its model (S.act: what it plays); e: the Animal or its rider; h: the model (its yaw)
  ears(S, e, h, dt) {
    const g = this.game, now = g.time, so = this.sound;
    let tx = NaN, ty = NaN;
    if (now - so.at < EAR_S && distOf(e.x, e.y, so.x, so.y) < so.reach) { tx = so.x; ty = so.y; }
    else for (let i = 0; i < this.nCars; i++) { const c = this.cars[i]; if (distOf(e.x, e.y, c.x, c.y) < CAR_EAR) { tx = c.x; ty = c.y; break; } }
    let want = NaN;
    if (tx === tx) {
      const a = Math.atan2(dxOf(tx, e.x), ty - e.y) - (h?.rotation?.y || 0), r = Math.atan2(Math.sin(a), Math.cos(a));
      want = r > EAR_MAX ? EAR_MAX : r < -EAR_MAX ? -EAR_MAX : r;
    }
    const scared = S.act === 'shy' || S.act === 'rear' || S.act === 'stumble' || e.fearUntil > now || e.horseFear > now || now - this.boltAt < BOLT_EARS;
    const k = Math.min(1, dt * 8), seed = (S.seed ??= Math.random() * 10);
    // (idle: each ear on its own, a slow wander and now and then a flick back, towards the rider or what is behind. A sound:
    // both turn to it, the ear on its side all the way)
    const P = want === want ? want * (want > 0 ? 1 : 0.6) : 0.2 * Math.sin(now * 0.6 + seed) + (Math.sin(now * 0.23 + seed * 2) > 0.85 ? 1.5 : 0);
    const N = want === want ? want * (want < 0 ? 1 : 0.6) : -0.2 * Math.sin(now * 0.55 + seed * 1.7) - (Math.sin(now * 0.19 + seed * 3) > 0.85 ? 1.5 : 0);
    S.earP = (S.earP || 0) + (P - (S.earP || 0)) * k;
    S.earN = (S.earN || 0) + (N - (S.earN || 0)) * k;
    S.pin = (S.pin || 0) + ((scared ? 1 : 0) - (S.pin || 0)) * Math.min(1, dt * (scared ? 12 : 2));
    if (S.pin < 1e-3) S.pin = 0;
  }
}
