// The wild rabbits and the gulls of fauna2.js, shared between the players: each game still brings and moves its own, and
// twice a second tells the others where they are ({ t: 'fz', a: [[id, kind, x, y, z, yaw, bits]…] }), only while another
// player is near enough to see them and only when something changed (or every RESEND s, for who has just come). The others
// keep them as ghosts: drawn and heard, moved from one message to the next, never decided here. They are taken into account
// when bringing new ones, so that two players together do not see twice as many.
// Shooting another's rabbit takes it over: it becomes this game's own and its owner is told to let it go ({ t: 'fzhit', id }),
// so the hit, what it leaves and what is learnt are the shooter's, as with one's own.
// A game from before ignores both messages (it sees only its own, as ever). The world server keeps the ghosts too, without
// drawing them: the dogs it moves run after them (ranch.js chase). ?fauna2=0: none of this.
import { wrapX, dxOf, distOf } from './world/planet.js';

const KINDS = ['rabbit', 'gull'];
const EVERY = 0.5, RESEND = 3, STALE = 8;   // s: between two messages, between two equal ones, and without any before they go
const NEAR = 200, MOST = 60;   // m: how near another player has to be to send anything; the most taken from one player
const EASE = 0.6;   // s a ghost takes to get where the last message says (a little over EVERY, so that it never stops between two)
const SIT = 1, RUN = 2, OVERW = 4, GLIDE = 8, SCARED = 16;
const r2 = v => Math.round(v * 100) / 100;

export class FaunaShare {
  constructor(F) { this.F = F; this.peers = new Map(); this.t = 0; this.last = '[]'; this.since = 0; this.n = 0; }
  get live() { return this.F.game.live; }

  update(dt, p) {
    const L = this.live;
    this.n = 0;
    if (!L?.joined) { if (this.peers.size) this.peers.clear(); this.last = '[]'; return; }
    this.since += dt;
    if ((this.t -= dt) <= 0) { this.t = EVERY; this.send(L, p); }
    for (const [conn, P] of this.peers) {
      if (!this.fresh(P)) { this.peers.delete(conn); continue; }
      for (const a of P.list) { this.ease(a, dt, p); this.n++; }
    }
  }
  send(L, p) {
    let near = false;
    for (const q of L.peers.values()) if (q.playing && !q.server && q.sc === 'world' && q.entity && distOf(q.entity.x, q.entity.y, p.x, p.y) < NEAR) { near = true; break; }
    if (!near && (this.F.list.length || this.last.length < 3)) { this.last = ''; return; }   // (all gone, into a cave or a house: that is said once, whoever is near)
    const out = [];
    for (const a of this.F.list) {
      const k = KINDS.indexOf(a.kind);
      if (k < 0) continue;
      const rabbit = k === 0, s = (a.st === 'sit' ? SIT : 0) | (a.st === 'run' ? RUN : 0) | (a.overW ? OVERW : 0) | (!rabbit && a.glide ? GLIDE : 0) | (!rabbit && a.scared > 0 ? SCARED : 0);
      out.push([a.id, k, r2(a.x), r2(a.y), rabbit ? 0 : r2(a.z), r2(a.yaw), s]);
    }
    const m = JSON.stringify(out);
    if (m === this.last && this.since < RESEND) return;
    if (m === '[]' && this.last === '[]') return;   // (none, and they know)
    this.last = m; this.since = 0;
    L.net?.send({ t: 'fz', a: out });
  }
  // (live.js) Another player's, as they are now. Whatever does not look like one is left out
  heard(conn, peer, m) {
    if (!Array.isArray(m.a) || peer.sc !== 'world') return;
    const F = this.F, server = !F.game.player || F.headless;
    let P = this.peers.get(conn);
    if (!P) this.peers.set(conn, P = { at: 0, list: [], gone: new Set() });
    P.at = F.game.time;
    const old = new Map(P.list.map(a => [a.id, a]));
    P.list = [];
    for (const e of m.a.slice(0, MOST)) {
      if (!Array.isArray(e)) continue;
      const [id, k, x, y, z, yaw, s] = e, kind = KINDS[k];
      if (!kind || !Number.isInteger(id) || ![x, y, z, yaw].every(Number.isFinite) || z < 0 || z > 60 || P.gone.has(id)) continue;
      let a = old.get(id);
      if (!a || a.kind !== kind) a = F.ghost(kind, id, conn, wrapX(x), y, z, yaw);
      const far = distOf(a.x, a.y, x, y) > 25, snap = server || far;   // (snap: too far behind to run there)
      a.bits = Number.isInteger(s) ? s : 0;
      if (snap) { a.x = wrapX(x); a.y = y; a.z = z; a.yaw = yaw; }
      a.fx = a.x; a.fy = a.y; a.fz = a.kind === 'rabbit' ? 0 : a.z; a.fyaw = a.yaw;
      a.gx = wrapX(x); a.gy = y; a.gz = z; a.gyaw = yaw; a.k = snap ? 1 : 0;
      a.overW = !!(a.bits & OVERW); a.glide = a.bits & GLIDE ? 1 : 0; a.scared = a.bits & SCARED ? 25 : 0;
      P.list.push(a);
    }
  }
  // A ghost on its way to where its owner said it is
  ease(a, dt, p) {
    const k = a.k = Math.min(1, a.k + dt / EASE), dx = dxOf(a.gx, a.fx), dy = a.gy - a.fy;
    a.x = wrapX(a.fx + dx * k); a.y = a.fy + dy * k;
    const d = a.gyaw - a.fyaw, turn = Math.atan2(Math.sin(d), Math.cos(d)), going = k < 1 && Math.abs(dx) + Math.abs(dy) > 0.05, sit = a.bits & SIT;
    a.yaw = a.fyaw + turn * Math.min(1, k * 2);
    if (a.kind === 'rabbit') {
      a.st = going ? (a.bits & RUN ? 'run' : 'hop') : 'sit';
      if (going) { a.ph += dt * (a.st === 'run' ? 7 : 4.5); a.z = Math.abs(Math.sin(a.ph * Math.PI)) * (a.st === 'run' ? 0.2 : 0.11); } else a.z = 0;
      return;
    }
    a.z = a.fz + (a.gz - a.fz) * k;
    a.st = sit && a.k > 0.8 ? 'sit' : 'fly';   // (its wings folded once it is down)
    a.pitch = a.st === 'sit' ? 0 : Math.max(-0.3, Math.min(0.5, (a.gz - a.fz) / EASE * 0.15));
    a.wing += dt * 9;
    this.F.cries(a, dt, p);
  }
  // How many of that kind within r of (x, y)
  count(kind, x, y, r) {
    let n = 0;
    for (const P of this.peers.values()) for (const a of P.list) if (a.kind === kind && distOf(a.x, a.y, x, y) < r) n++;
    return n;
  }
  into(out) { for (const P of this.peers.values()) for (const a of P.list) out.push(a); }
  fresh(P) { return this.F.game.time - P.at < STALE; }   // (the world server never clears them: update does not run there)
  has(a) { const P = this.peers.get(a.ghost); return !!P && this.fresh(P) && P.list.includes(a); }
  // It is this game's from now on (its owner lets it go); false if it was gone already
  take(a) {
    const P = this.peers.get(a.ghost), i = P ? P.list.indexOf(a) : -1;
    if (i < 0) return false;
    P.list.splice(i, 1); P.gone.add(a.id);
    this.live?.net?.send({ t: 'fzhit', id: a.id }, a.ghost);
    return true;
  }
  // (live.js) Another player shot that one of mine: it is theirs now
  taken(m) {
    const F = this.F, i = F.list.findIndex(a => a.id === m.id && a.kind === 'rabbit');
    if (i >= 0) F.drop(i);
  }
}
