// The room each person takes (the user, 2026-12-26: «some characters look as if they did not bump into each other»). The
// neighbours walk by their timetable (routines.js), the travellers by theirs (world/travel.js), the hamlets' folk by their own,
// and none of them knew of the others: two could stand in the very same spot. Here, after all of them have moved and before
// they are drawn, whoever is nearer than GAP to another gives way: both a half each if both can, or all of it the one who walks
// when the other is seated, at work or talking. Passing head on, each leans to their own right, so nobody is stuck. Nobody is
// pushed into a wall, a fence or the furniture (world/walkways.js solid), and the push is a pace at most (PUSH), never a jump.
// Only of what is drawn, in this game, near the player (NEAR). The player bumps into them all: neighbors.js gives the world its
// neighbours (extraColliders), and here the rest are added. Not of whoever is in a fight, on the ground, in bed or riding
// (brawl.js, law.js move those).
import { nearX, wrapX } from './world/planet.js';
import { solid } from './world/walkways.js';

const NEAR = 45, GAP = 0.62, PUSH = 1.6, LEAN = 0.55;   // m, m between two middles, m/s, how much of the push goes to the side
const BODY = 0.3;                                       // m: what the player bumps into (as neighbors.js)

export class FolkSpace {
  constructor(game) { this.game = game; this.list = []; this.memo = new Map(); this.memoT = 0; }
  // Those with a body here now: [entity, can they give way?]
  gather(p) {
    const g = this.game, L = this.list, B = g.brawl;
    L.length = 0;
    const add = (e, fixed) => {
      if (!e || e.hidden || e.down || e.dead || e.asleep || e.fight || e.mount || e.lying || !(Math.abs(e.y - p.y) < NEAR)) return;
      if (Math.abs(nearX(e.x, p.x) - p.x) > NEAR) return;
      L.push({ e, fixed: fixed || !!e.pose || e.hold > 0 || !!e.talkWith || g.talk?.cur?.e === e || (e.id !== undefined && !!B?.holds(e.id)) || (e.bid !== undefined && !!B?.holds(e.bid)) });
    };
    add(g.world.nilo, true);
    for (const n of g.neighbors?.people || []) add(n, false);
    this.own = L.length;   // (up to here the world already has them: neighbors.js)
    for (const e of g.travellers?.people || []) add(e, false);
    for (const e of g.works?.workers || []) add(e, false);
    for (const l of g.places?.folk?.values?.() || []) for (const e of l || []) if (e.here) add(e, false);
    for (const e of g.places?.traders?.values?.() || []) add(e, false);
    for (const e of g.clothes?.people || []) add(e, true);
    for (const e of g.passers?.people || []) add(e, false);
    return L;
  }
  // Can somebody stand at (x, y)? (looked up tile by tile, forgotten each second: something may be built)
  free(x, y) {
    const k = `${Math.floor(x)},${Math.floor(y)}`;
    let v = this.memo.get(k);
    if (v === undefined) this.memo.set(k, v = !solid(this.game.world, Math.floor(x), Math.floor(y)));
    return v;
  }
  // e moved (dx, dy), unless something is there (or they already stood in it: indoors, by a table)
  shift(e, dx, dy) {
    const x = e.x + dx, y = e.y + dy;
    if ((Math.floor(x) !== Math.floor(e.x) || Math.floor(y) !== Math.floor(e.y)) && !this.free(x, y)) return;
    e.x = wrapX(x); e.y = y;
  }
  update(dt) {
    const g = this.game, p = g.player, w = g.world;
    if (!p || !w || g.scene !== w || !(dt > 0)) return;
    if ((this.memoT -= dt) <= 0) { this.memoT = 1; this.memo.clear(); }
    const L = this.gather(p), most = PUSH * Math.min(0.1, dt);
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j];
      if (a.fixed && b.fixed) continue;
      let dx = nearX(b.e.x, a.e.x) - a.e.x, dy = b.e.y - a.e.y;
      if (Math.abs(dx) >= GAP || Math.abs(dy) >= GAP || Math.abs((a.e.z || 0) - (b.e.z || 0)) > 1.2) continue;
      let d = Math.hypot(dx, dy);
      if (d >= GAP) continue;
      // (in the very same spot: apart along any line, always the same one)
      if (d < 1e-3) { dx = 1; dy = 0; d = 1; }
      dx /= d; dy /= d;
      const over = GAP - (d === 1 && dx === 1 ? 0 : d), step = Math.min(over, most * 2);
      // (who is walking leans to their right as they give way: two face to face pass each other)
      const lean = q => (Math.hypot(q.vx || 0, q.vy || 0) > 0.2 ? LEAN : 0), ka = a.fixed ? 0 : b.fixed ? 1 : 0.5, kb = b.fixed ? 0 : 1 - ka;
      if (ka) { const s = lean(a.e); this.shift(a.e, (-dx - dy * s) * step * ka, (-dy + dx * s) * step * ka); }
      if (kb) { const s = lean(b.e); this.shift(b.e, (dx + dy * s) * step * kb, (dy - dx * s) * step * kb); }
    }
    // The player does not walk through the rest either
    const out = w.extraColliders;
    if (!Array.isArray(out)) return;
    if (this.last === out) out.length = this.base; else { this.last = out; this.base = out.length; }   // (the same list as before: without what was added)
    for (let i = this.own; i < L.length; i++) { const e = L[i].e; out.push({ x: nearX(e.x, p.x), y: e.y, r: BODY, npc: e.tid ?? e.wid ?? e.fid ?? 'folk', ...(e.z > 0.05 ? { zmin: e.z - 1, zmax: e.z + 1.6 } : { zmax: 1.9 }) }); }
  }
}
