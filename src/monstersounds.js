// The night's creatures heard (ROADMAP FASE 2 «Sonidos que faltan»: skeletons; zombies and bats). A skeleton walking clacks
// and rattles its bones; a zombie drags its feet and moans; a bat flutters its wings and squeaks now and then.
// Struck, each answers (a dry crack of bone, a wet thud and a grunt, a shrill squeal) and killed, it falls (the bones in a heap, a pop and
// a splat, a squeal falling away). Played by audio.js (Audio.monster: synthesized, panned, as loud as near), only for the
// creatures of the scene you are in (the world's of mobs.js, a cave's of combat.js), within R of you.
// Cheap: a pass over that short list every SCAN s; each creature its own interval; at most MAX sounds at once (the walk and
// the wings wait for a free one; a blow or a death takes the oldest). Struck is read from the creature's hurt (it jumps back
// to 0.4 with any blow: yours, a peer's, or the host's word on a guest), so it sounds for every player alike; a death is told
// here by combat.js reward and mobs.js (a peer's kill, on the host; on a guest, one gone from the host's list while hurt).
// Only sound, only here: nothing is saved or sent, so its chance is the local Math.random. Off with ?sonidosmonstruos=0
import { Audio } from './audio.js';
import { Profile } from './accounts.js';
import { apagada } from './opciones.js';
import { dxOf, distOf } from './world/planet.js';

export const MSOUNDS = { SCAN: 0.05, MAX: 4, HIT_R: 30, MOVING: 0.3, INDOORS: 0.35, DEAD_S: 5 };
// Per creature: how far its walk or wings are heard (m), how loud at its loudest, the seconds between steps (wing
// beats) while it moves, what that sound is; fly: always moving (its wings); call: the seconds between its squeaks or moans (callAs)
export const MVOICE = {
  esqueleto: { R: 20, v: 0.8, every: [0.38, 0.5], move: 'step' },
  zombie: { R: 24, v: 0.8, every: [0.75, 1.05], move: 'step', call: [3.5, 9], callAs: 'moan' },
  murcielago: { R: 18, v: 0.7, every: [0.32, 0.42], move: 'flutter', fly: true, call: [1.2, 3.5], callAs: 'squeak' },
};
const rnd = (a, b) => a + Math.random() * (b - a);

export class MonsterSounds {
  constructor(game) {
    this.game = game;
    this.ends = new Float64Array(MSOUNDS.MAX);   // (when each of the sounds playing ends, on this clock)
    this.reset();
  }
  reset() { this.st = new WeakMap(); this.acc = 0; this.now = 0; this.ends.fill(0); this.dead = new Map(); }
  off() { return Profile.server || apagada('sonidosmonstruos'); }
  // How many are sounding now (for the console: pueblo.monsterSounds.busy())
  busy() { let n = 0; for (let i = 0; i < this.ends.length; i++) if (this.ends[i] > this.now) n++; return n; }
  // One sound of m's at distance d out of R: k by how far (and through the walls, indoors), panned; prio (a blow, a death)
  // takes the slot that ends first when all are taken
  play(m, what, d, R, prio = false) {
    const g = this.game, p = g.player, V = MVOICE[m.type];
    if (!p || !V || d >= R) return;
    let slot = 0;   // (a free one, or the one that ends first)
    for (let i = 1; i < this.ends.length; i++) if (this.ends[i] < this.ends[slot]) slot = i;
    if (this.ends[slot] > this.now && !prio) return;
    const inside = g.scene === g.world && !!(g.indoors || p.inside || g.underRoof || p.pose?.shelter?.shut);
    const k = (prio ? 1 : V.v) * Math.pow(1 - d / R, 1.3) * (inside ? MSOUNDS.INDOORS : 1);
    const pan = g.wildlife?.panOf ? g.wildlife.panOf(p, m.x, m.y) : 0;
    const len = Audio.monster?.(m.type, what, pan, k) || 0;
    if (len > 0) this.ends[slot] = this.now + len;
  }
  update(dt) {
    const g = this.game, p = g.player;
    if (this.off()) return;
    if ((this.acc += dt) < MSOUNDS.SCAN) return;
    const el = this.acc;
    this.acc = 0; this.now += el;
    if (!p || g.mode !== 'play' || !g.scene) return;
    const list = g.scene === g.world ? g.mobs?.list : g.scene.monsters;
    if (!list?.length) return;
    const now = this.now;
    for (let i = 0; i < list.length; i++) {
      const m = list[i], V = MVOICE[m.type];
      if (!V) continue;
      let s = this.st.get(m);
      // (first seen: its first step somewhere in its interval, so a group does not all clack at once)
      if (!s) { this.st.set(m, { x: m.x, y: m.y, hurt: m.hurt || 0, next: now + Math.random() * V.every[1], call: V.call ? now + rnd(V.call[0], V.call[1]) : 0 }); continue; }
      const moved = Math.hypot(dxOf(m.x, s.x), m.y - s.y) / el, hurt = m.hurt || 0, struck = hurt > s.hurt + 0.1;
      s.x = m.x; s.y = m.y; s.hurt = hurt;
      const d = distOf(m.x, m.y, p.x, p.y);
      if (struck) this.play(m, 'hit', d, MSOUNDS.HIT_R, true);
      if (d >= V.R || m.sleep) continue;   // (a job's guard asleep: still)
      if ((V.fly || moved > MSOUNDS.MOVING) && now >= s.next) { s.next = now + rnd(V.every[0], V.every[1]); this.play(m, V.move, d, V.R); }
      if (V.call && now >= s.call) { s.call = now + rnd(V.call[0], V.call[1]); this.play(m, V.callAs, d, V.R); }
    }
  }
  // A creature killed (combat.js reward; mobs.js damage and netList): its fall, once, if it was here and near
  died(m) {
    const g = this.game, p = g.player;
    if (!m || !MVOICE[m.type] || this.off() || !p || g.mode !== 'play' || m.deadHeard) return;
    m.deadHeard = true;
    if (m.world) {   // (a world creature's id: a guest may hear of the same death twice, as a new object: mobs.js killed)
      if (g.scene !== g.world) return;
      const at = this.dead.get(m.id);
      if (at !== undefined && this.now - at < MSOUNDS.DEAD_S) return;
      if (this.dead.size > 32) this.dead.clear();
      this.dead.set(m.id, this.now);
    }
    this.play(m, 'death', distOf(m.x, m.y, p.x, p.y), MSOUNDS.HIT_R, true);
  }
}
