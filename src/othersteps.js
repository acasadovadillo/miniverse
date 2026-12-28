// The others' footsteps (ROADMAP FASE 2 «Pasos según el suelo … falta que suenen los de otros jugadores y NPC»): the
// neighbours, the players' children, the travellers of the roads, the people of the hamlets and of the roadside encounters,
// the crews' workers and the other players walking near you are heard, with the same sound by the ground as your own steps
// (Audio.step: grass, soil, mud, stone, wood, snow, sand; wading, a splash), panned to where they are and quieter and duller
// the farther (up to OSTEPS.NEAR m).
// The timing is the player's own (entities.js): one footstep every stepLen(speed) metres they really moved, so a stroll, a
// jog and a sprint each step at their pace; a run (their gait, or their speed when none is known) a little louder, crouched
// or a child softer. Silent standing, sitting or lying, asleep, down, riding, rowing or aboard, swimming, in a vehicle or a
// cart, carried, in the air (a jump, a vault) or a spectator.
// Cheap: the walkers within NEAR are listed every LIST s (a box test over a few short lists) and only the MAX nearest kept;
// those few are followed each frame (a hypot each, nothing allocated). At most one of their steps every GAP s in all.
// Only sound, only here: nothing is saved or sent, and where everybody is comes from what each game already has (the
// routines, the shared clock, the other players' messages), so its few random touches are the local Math.random (as
// Audio.step's own). Off with ?pasosajenos=0
import { Audio } from './audio.js';
import { stepLen } from './entities.js';
import { Profile } from './accounts.js';
import { apagada } from './opciones.js';
import { CAM } from './camera.js';
import { nearX } from './world/planet.js';

export const OSTEPS = {
  LIST: 0.5, NEAR: 20, MAX: 4, GAP: 0.035,
  VOL: 0.6,                    // how loud at their feet (your own: 1)
  RUN: 1.25, SPRINT: 1.45,     // a jog's and a sprint's steps, louder
  CROUCH: 0.45, KID: 0.7,      // creeping, a child
  WALLS: 0.3,                  // one of you inside and the other out
  STILL: 0.3,                  // s without moving before the stride starts again from the foot down
  TOO_FAST: 12,                // m/s: more is a jump in place (a snap, a teleport), not steps
  DEEP: 0.12,                  // m of water at the feet that splash (as the player's, entities.js)
};
const quiet = e => !!(e.hidden || e.mount || e.boat || e.aboard || e.swim || e.pose || e.vseat || e.driving || e.down || e.dead
  || e.buried || e.sleeping || e.asleep || e.lying || e.held || e.carried || e.baby || e.coachman || e.gm === 3
  || (e.z || 0) - (e.floor || 0) > 0.12);

export class OtherSteps {
  constructor(game) { this.game = game; this.off = apagada('pasosajenos'); this.reset(); }
  reset() { this.near = []; this.listT = 0; this.listN = 0; this.t = 0; this.lastAt = -1e9; this.st = new WeakMap(); this.heard = 0; }
  // (every LIST s) The MAX nearest walkers within NEAR of the player, nearest first
  list(p) {
    const g = this.game, N = OSTEPS.NEAR, M = OSTEPS.MAX, near = this.near, dist = (this.dist ||= []);
    near.length = 0; dist.length = 0;
    const look = e => {
      if (!e || e === p || quiet(e) || !Number.isFinite(e.x) || !Number.isFinite(e.y)) return;
      const dx = nearX(e.x, p.x) - p.x, dy = e.y - p.y;
      if (Math.abs(dx) > N || Math.abs(dy) > N) return;
      const d = Math.hypot(dx, dy);
      if (d > N || (near.length >= M && d >= dist[M - 1])) return;
      let i = near.length < M ? near.length : M - 1;   // (a free place at the end, or the farthest one's)
      while (i > 0 && dist[i - 1] > d) { near[i] = near[i - 1]; dist[i] = dist[i - 1]; i--; }
      near[i] = e; dist[i] = d;
    };
    for (const n of g.neighbors?.people || []) look(n);
    for (const k of g.family?.ents?.values?.() || []) if (k.kid) look(k);
    for (const q of g.travellers?.people || []) look(q);
    for (const q of g.encounters?.people || []) look(q);
    for (const q of g.bounty?.people || []) look(q);
    for (const q of g.passers?.people || []) look(q);
    for (const q of g.works?.workers || []) look(q);
    for (const l of g.places?.folk?.values?.() || []) for (const q of l || []) if (q?.here) look(q);
    if (g.live?.joined) for (const peer of g.live.peers?.values?.() || []) if (peer.sc === 'world' && peer.entity) look(peer.entity);
    // (a newcomer to the list starts from where it is now: no step for the way it went while not followed)
    this.listN++;
    for (const e of near) {
      let s = this.st.get(e);
      if (!s) this.st.set(e, s = { x: e.x, y: e.y, step: 0, v: 0, still: 0, n: 0 });
      if (s.n !== this.listN - 1) { s.x = e.x; s.y = e.y; s.step = 0; s.v = 0; s.still = 0; }
      s.n = this.listN;
    }
  }
  update(dt) {
    const g = this.game, p = g.player;
    if (this.off || Profile.server || !(dt > 0)) return;
    if (!p || g.mode !== 'play' || !g.world || g.scene !== g.world) { this.near.length = 0; this.listT = 0; this.listN++; return; }
    this.t += dt;
    if ((this.listT -= dt) <= 0) { this.listT = OSTEPS.LIST; this.list(p); }
    for (const e of this.near) {
      const s = this.st.get(e);
      if (!s) continue;
      const moved = Math.hypot(nearX(e.x, s.x) - s.x, e.y - s.y);
      s.still += dt;
      if (quiet(e)) { s.x = e.x; s.y = e.y; s.step = 0; s.v = 0; s.still = 0; continue; }
      // (standing: after a moment still, the next stride starts again with a foot down. A body moved only once a frame, or
      // every other one, while this runs at every step of the game's 60 a second: its speed over the time since it last
      // moved, and its stride kept meanwhile)
      if (moved < 0.002) { if (s.still > OSTEPS.STILL) { s.step = 0; s.v = 0; } continue; }
      const took = s.still > OSTEPS.STILL ? dt : s.still;
      s.x = e.x; s.y = e.y; s.still = 0;
      if (moved > OSTEPS.TOO_FAST * took) { s.step = 0; s.v = 0; continue; }
      s.v += (moved / took - s.v) * Math.min(1, took * 8);
      const before = Math.floor(s.step);
      s.step += moved * 2 / stepLen(s.v);
      if (Math.floor(s.step) === before || Math.floor(s.step) % 2 !== 1) continue;
      this.play(e, s, p);
    }
  }
  // One of their footsteps: how loud by how far, how fast and what they are; what is under their feet; where it is
  play(e, s, p) {
    const g = this.game, O = OSTEPS;
    if (this.t - this.lastAt < O.GAP) return;
    const dx = nearX(e.x, p.x) - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy);
    if (d >= O.NEAR) return;
    const gait = e.gait ?? (s.v > 4.6 ? 2 : s.v > 2.4 ? 1 : 0);
    const walls = !!(p.inside || g.indoors) !== !!e.inside;
    const k = O.VOL * Math.pow(1 - d / O.NEAR, 1.5) * (gait >= 2 ? O.SPRINT : gait === 1 ? O.RUN : 1) * (e.crouch ? O.CROUCH : 1) * (e.kid ? O.KID : 1) * (walls ? O.WALLS : 1);
    if (!(k > 0.01)) return;
    const a = CAM.yaw || 0, pan = d > 0.5 ? Math.max(-1, Math.min(1, (dx * Math.cos(a) - dy * Math.sin(a)) / d)) : 0;
    Audio.step(e.depth > O.DEEP ? 'wade' : this.kindAt(e), Math.min(1, k), pan);
    this.lastAt = this.t; this.heard++;
  }
  // What their feet are on (as game.js stepKind for the player's): wood indoors or on a built floor; the village paths, rock
  // and stone foundations, stone; otherwise what the tracks read (tracks.js surfaceAt)
  kindAt(e) {
    const g = this.game, w = g.world;
    if (e.inside) return 'wood';
    if (w.at?.('floor', Math.floor(e.x), Math.floor(e.y))) return 'wood';
    const s = g.tracks?.surfaceAt?.(e.x, e.y);
    return s === 'none' || !s ? 'stone' : s;
  }
}
