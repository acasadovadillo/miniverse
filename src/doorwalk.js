// Doors and gates by hand. E on a door or a fence gate a little away walks you up to it, on your own side of it (straight, only
// where nothing is in the way: never through a wall), turns you to it and pushes or pulls it with the free hand; the leaf swings
// when the hand gets there. Within arm's reach, only the push or the pull. Any movement key, a dialogue, the pause or a
// change of scene stops the walk, and the door stays as it was. Riding: a lean and a push for a gate, no walk (a door, as
// before); swimming or rowing, as before: at once, with no gesture. Pushing the wheelbarrow, no walk and no gesture either (the
// hands stay on the handles), but a gate only once it or you are within the hand's reach + 0.5 m of it: until then E does nothing.
// Push or pull: the leaf opens to one side (three/build3d.js doorTile swing; a gate, always +): opening it from that side, or
// closing it from the other, the hand pulls; otherwise it pushes. The gesture goes to the others as every gesture does
// (social.js emote: 'push', 'pull'; three/actors.js EMOTES), and the door with the world, as before.
// A gate is waist high: the hand goes to its top rail, not to the middle of the tile at chest height (it went over the rail,
// and from 0.72 m away and within 1.05 m at once it looked opened from afar). So a gate has its own spot (gateSpot): the hand at
// the leaf's latch end (a double gate, at the seam; open, on the leaf itself), the feet half a metre from it, out of the
// leaf's sweep when it comes towards you, and the low gesture (emote low: a lean into the top rail; st.el for the others).
// Shutting an open gate from its leaf's side: from the pocket between the leaf and the fence on the hinge's side; where that is
// taken (a fence turning off at the hinge's post, a corral's corner, a wall), pulled shut by its free end from the gateway's side,
// out of its sweep (alt). The way to either goes round the leaf's free end when the straight one passes it (gateVia)
import { keys } from './input.js';
import { hud } from './ui/hud.js';
import { gatePair } from './pieces.js';

export const REACH = 1.05;   // m from the door's middle: within arm's reach
const STAND = 0.72;          // m from the door's line, where one stands to push it
const FAR = 3.4;             // m: farther than this (or with something in the way), it is used from where you are, as before
const GIVE_UP = 4.5;         // s walking at most (at the stroll, entities.js GAIT)
const ARRIVE = 0.12;         // m: there
export const CONTACT = { push: 0.34, pull: 0.4 };   // s into the gesture when the hand meets the leaf (actors.js EMOTES)
// A gate (gateSpot), in m: reach, the hand's from the feet down at the top rail (leaning in); stand, the feet from where the hand
// meets it; latch, how far from the middle along the line the hand takes a closed leaf (pair, a double gate's, by the seam);
// pullA/pullB, the feet for a pull (it opens towards you): past the latch end and out of the leaf's sweep (LEAF from its
// hinge); grip, how far along an open leaf from its hinge the hand takes it; SWING, the leaf open (three/build3d.js gateLeaf
// beta); GAP, never nearer to its middle than this to shut it (game.js doorBlocked: 0.55); altGrip, altOut, altBack: the other
// spot to shut it from (alt), the hand this far along the leaf, the feet this far out of its sweep and this much (rad) short of
// its open angle; CLEAR, never nearer to the open leaf than this on the way (the body's 0.25 and a little); OUT, ASIDE, the way
// round it: past its free end and to a side of it
const GATE = { reach: 0.62, stand: 0.52, latch: 0.3, pair: 0.45, pullA: 0.28, pullB: 0.42, pairB: 0.62, grip: 0.6, LEAF: 0.9, SWING: 1.75, GAP: 0.6,
  altGrip: 0.8, altOut: 0.3, altBack: 0.35, CLEAR: 0.35, OUT: 0.6, ASIDE: 0.45 };

export class DoorWalk {
  constructor(game) { this.game = game; this.go = null; this.touching = null; }
  // The door at tile [tx, ty] (a door or a gate of the scene), and what opens or closes it
  use(door, done) {
    const g = this.game, p = g.player, sc = g.scene;
    this.cancel();
    if (!p || !sc) { done(); return; }
    const o = sc.placedObjectAt?.(door[0], door[1]), axis = o?.door;
    if (!axis || p.swim || p.boat || p.aboard || p.pose) { done(); return; }
    const cx = door[0] + 0.5, cy = door[1] + 0.5, along = axis === 'x';
    const off = along ? p.y - cy : p.x - cx, side = off < 0 ? -1 : 1, open = !sc.doorClosed(...door);
    const kind = this.kindFor(door, side, open, o.gate);
    // (pushing the wheelbarrow: no walk, no gesture, the hands on the handles; a gate, only with you or the wheelbarrow within
    // the hand's reach + 0.5 m of where a hand would take it (barrow.js boxDist), or it opened from afar. Farther: nothing yet)
    if (p.pushing) {
      if (!o.gate) { done(); return; }
      const G = this.gateSpot(sc, door, along, side, kind, open), B = g.barrow;
      const d = Math.min(...[G.h, G.alt?.h].filter(Boolean).map(([hx, hy]) => Math.min(Math.hypot(p.x - hx, p.y - hy), B?.boxDist?.(hx, hy) ?? Infinity)));
      if (d <= GATE.reach + 0.5) done();
      return;
    }
    if (p.mount) { if (o.gate && Math.hypot(p.x - cx, p.y - cy) < REACH + 0.6) this.touch(door, kind, done); else done(); return; }
    // (a gate: its own spot, see the top; within the hand's reach of the rail on one's own side, only the hand)
    if (o.gate) {
      let G = this.gateSpot(sc, door, along, side, kind, open), k = kind;
      // (the pocket by an open leaf taken by something: the other spot, a pull by its free end; both taken, the hand from here)
      if (G.alt && this.blocked(sc, ...G.s)) {
        if (this.blocked(sc, ...G.alt.s)) { this.touch(door, kind, done, G.h, true); return; }
        G = { ...G, ...G.alt }; k = G.kind;
      }
      // (the spot taken by something else, a bush or a sapling beside the gate: the nearest free one round the hand, on the same
      // side and as far, rather than opening it from where you are)
      if (this.blocked(sc, ...G.s)) { const s2 = this.freeSpot(sc, G); if (s2) G = { ...G, s: s2 }; }
      const [sx, sy] = G.s, toStand = Math.hypot(p.x - sx, p.y - sy);
      // (and on the spot's side of the hand, out of the gap and, for a pull, out of the leaf's sweep)
      const [hx, hy] = G.h, near = Math.hypot(p.x - hx, p.y - hy) <= GATE.reach && Math.abs(off) >= 0.3 && (p.x - hx) * (sx - hx) + (p.y - hy) * (sy - hy) > 0
        && (!open || Math.hypot(p.x - cx, p.y - cy) >= GATE.GAP) && (!G.sweep || Math.hypot(p.x - G.sweep[0], p.y - G.sweep[1]) >= GATE.LEAF + 0.15);
      // (the way: round the open leaf if need be, every leg of it clear)
      const via = !near && toStand > ARRIVE ? this.gateVia(G, p.x, p.y) : null, legs = [[p.x, p.y], ...(via || []), G.s], first = legs[1];
      if (near || toStand <= ARRIVE) { this.touch(door, k, done, G.h, true); return; }
      // (too far, or no clear way: used from where you are, with the gesture of where you are, as when both spots are taken)
      if (toStand > FAR || legs.some((a, i) => i && !this.clear(sc, ...legs[i - 1], ...a))) { this.touch(door, kind, done, G.h, true); return; }
      this.go = { door, sx, sy, via, at: G.h, low: true, kind: k, done, scene: sc, t: 0, best: Math.hypot(p.x - first[0], p.y - first[1]), stuck: 0 };
      return;
    }
    const sx = along ? cx : cx + side * STAND, sy = along ? cy + side * STAND : cy;
    const d = Math.hypot(p.x - cx, p.y - cy), toStand = Math.hypot(p.x - sx, p.y - sy);
    // (close enough, on its own side: only the hand; and so where there is no straight way to the spot)
    if (d <= REACH || toStand <= ARRIVE || toStand > FAR || !this.clear(sc, p.x, p.y, sx, sy)) { this.touch(door, kind, done); return; }
    this.go = { door, sx, sy, kind, done, scene: sc, t: 0, best: toStand, stuck: 0 };
  }
  // A gate's spot: h, where the hand meets the leaf; s, where one stands for it; leaf, the open leaf's [hinge, free end] when it
  // lies on this side (to walk round it); sweep, the hinge of a leaf that comes towards you; alt, the other spot to shut an open
  // leaf from when s is taken (its own h, s, sweep and kind: a pull, the leaf comes towards you). In (a, b): along the line towards
  // the latch end, and out of it to the + side (the side it opens to). The leaf hangs from the post at -latch (build3d.js
  // gateTile: a double gate's second leaf, from the other end), so any turn of the fence and both leaves of a double gate fit
  gateSpot(sc, door, along, side, kind, open) {
    const cx = door[0] + 0.5, cy = door[1] + 0.5, pair = gatePair(sc, door[0], door[1], along), L = pair < 0 ? -1 : 1;
    const at = (a, b) => along ? [cx + a * L, cy + b] : [cx + b, cy + a * L];
    const c = Math.cos(GATE.SWING), n = Math.sin(GATE.SWING), hinge = -0.45;
    // (open, on this side: by its free end on the hinge's side of it, pushing it back to the line, away from you)
    if (open && side > 0) {
      const ha = hinge + c * GATE.grip, hb = n * GATE.grip, e = GATE.altGrip, r = GATE.LEAF + GATE.altOut, q = GATE.SWING - GATE.altBack;
      // (alt: from the gateway's side, the hand near its free end, the feet beyond the arc it sweeps shutting, a little short of
      // where it stands open: 0.52 m from the hand, 0.47 m from the free end)
      return { h: at(ha, hb), s: at(ha - n * GATE.stand, hb + c * GATE.stand), leaf: [at(hinge, 0), at(hinge + c * GATE.LEAF, n * GATE.LEAF)],
        alt: { h: at(hinge + c * e, n * e), s: at(hinge + Math.cos(q) * r, Math.sin(q) * r), sweep: at(hinge, 0), kind: 'pull' } };
    }
    // (open, on the other side: the hand into the gateway, where the leaf comes to; the feet out of the gap, game.js doorBlocked)
    if (open) return { h: at(0, 0), s: at(0, -GATE.GAP) };
    const a = pair ? GATE.pair : GATE.latch;
    // (shut: towards you (a pull), past the latch end and out of its sweep; a double gate's, straight out from the seam)
    if (kind === 'pull') return { h: at(a, 0), s: pair ? at(a, side * GATE.pairB) : at(a + GATE.pullA, side * GATE.pullB), sweep: pair ? null : at(hinge, 0) };
    return { h: at(a, 0), s: at(a, side * GATE.stand) };
  }
  // A free spot near the gate spot G.s: round the hand point G.h, turned up to ~45° either way and a little nearer or farther,
  // never into the leaf's sweep (a pull). Null: none
  freeSpot(sc, G) {
    const [hx, hy] = G.h, [sx, sy] = G.s, a0 = Math.atan2(sy - hy, sx - hx), d0 = Math.hypot(sx - hx, sy - hy);
    for (const da of [0.25, -0.25, 0.5, -0.5, 0.8, -0.8]) for (const d of [d0, d0 + 0.1, d0 - 0.08]) {
      const x = hx + Math.cos(a0 + da) * d, y = hy + Math.sin(a0 + da) * d;
      if (this.blocked(sc, x, y) || (G.sweep && Math.hypot(x - G.sweep[0], y - G.sweep[1]) < GATE.LEAF + 0.15)) continue;
      return [x, y];
    }
    return null;
  }
  // Round an open leaf on one's own side: the waypoints past its free end when the straight way goes from one side of it to the
  // other within CLEAR of it (or null). The point OUT past the end and ASIDE on the spot's side; and first the one on one's own
  // side when the way to that one would still pass by the end (the body brushed through the latch stile)
  gateVia(G, x, y) {
    if (!G.leaf) return null;
    const [[hx, hy], [ex, ey]] = G.leaf, [sx, sy] = G.s, l = Math.hypot(ex - hx, ey - hy), ux = (ex - hx) / l, uy = (ey - hy) / l;
    const sideOf = (px, py) => ((px - hx) * -uy + (py - hy) * ux < 0 ? -1 : 1);
    const brush = (x0, y0, x1, y1) => { const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.1)); for (let i = 1; i <= n; i++) if (segDist(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, hx, hy, ex, ey) < GATE.CLEAR) return true; return false; };
    const tip = k => [ex + ux * GATE.OUT - uy * k * GATE.ASIDE, ey + uy * GATE.OUT + ux * k * GATE.ASIDE];
    const mine = sideOf(x, y), theirs = sideOf(sx, sy);
    if (mine === theirs || !brush(x, y, sx, sy)) return null;
    const to = tip(theirs);
    return brush(x, y, ...to) ? [tip(mine), to] : [to];
  }
  // Push or pull (see the top)
  kindFor(door, side, open, gate) {
    const swing = gate ? 1 : this.game.view3d?.world?.doorSwing?.(door) ?? -side;
    return (side === swing) !== open ? 'pull' : 'push';
  }
  // Nothing in the way: no wall or shut door (scenes.js reaches), nor anything that is bumped into on the way
  clear(sc, x0, y0, x1, y1) {
    if (sc.reaches && !sc.reaches(x0, y0, x1, y1, true)) return false;
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.25);
    for (let i = 1; i <= n; i++) if (this.blocked(sc, x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n)) return false;
    return true;
  }
  // Something at (x, y) one would bump into standing there (deep water, or a collider within 0.2 m), as on the way (clear)
  blocked(sc, x, y) {
    return (sc.waterDepth?.(x, y) || 0) > 0.4 || !!sc.collidersNear?.(x, y).some(c => !c.dig && !c.pond && c.top === undefined && (c.r !== undefined ? Math.hypot(c.x - x, c.y - y) < c.r + 0.2 : c.x0 !== undefined && x > c.x0 - 0.2 && x < c.x1 + 0.2 && y > c.y0 - 0.2 && y < c.y1 + 0.2));
  }
  // Turn to it, the gesture, and the door when the hand gets there
  // (at: where the hand goes, the door's middle if not said; low: a gate's top rail, on foot)
  touch(door, kind, done, at = null, low = false) {
    const g = this.game, p = g.player;
    const dx = (at ? at[0] : door[0] + 0.5) - p.x, dy = (at ? at[1] : door[1] + 0.5) - p.y, l = Math.hypot(dx, dy);
    if (l > 0.05 && !p.mount) { p.face = { x: dx / l, y: dy / l }; p.dir = [dx, dy]; }
    g.social?.emote(p, kind, { low: low && !p.mount });
    this.touching = { t: CONTACT[kind], done, scene: g.scene };
  }
  cancel() { if (this.go && this.game.player) this.game.player.steer = null; this.go = null; }
  get walking() { return !!this.go; }
  update(dt) {
    const g = this.game, p = g.player;
    const T = this.touching;
    if (T) { T.t -= dt; if (T.t <= 0) { this.touching = null; if (g.scene === T.scene) T.done(); } }
    const G = this.go;
    if (!G) return;
    const moved = keys.up || keys.down || keys.left || keys.right || keys.space;
    if (!p || moved || g.scene !== G.scene || g.busy || hud.asking || g.mode !== 'play' || p.pose || p.mount || p.swim || g.windowsOpen) { this.cancel(); return; }
    G.t += dt;
    // (round an open gate's leaf first: past its free end, waypoint by waypoint, then to the spot)
    if (G.via && Math.hypot(G.via[0][0] - p.x, G.via[0][1] - p.y) <= 0.25) {
      G.via.shift(); if (!G.via.length) G.via = null;
      const [nx, ny] = G.via ? G.via[0] : [G.sx, G.sy]; G.best = Math.hypot(nx - p.x, ny - p.y); G.stuck = 0;
    }
    const [tx, ty] = G.via ? G.via[0] : [G.sx, G.sy], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d < G.best - 0.02) { G.best = d; G.stuck = 0; } else G.stuck += dt;
    // (there; or stopped by something on the way, or too long: the hand from where it is)
    if ((d <= ARRIVE && !G.via) || G.stuck > 0.5 || G.t > GIVE_UP) { this.cancel(); p.vx = p.vy = 0; this.touch(G.door, G.kind, G.done, G.at, G.low); return; }
    p.steer = { x: dx / d, y: dy / d };
  }
  reset() { this.cancel(); this.touching = null; }
}
// The distance from (x, y) to the segment from (ax, ay) to (bx, by)
function segDist(x, y, ax, ay, bx, by) {
  const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy, k = l2 ? Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / l2)) : 0;
  return Math.hypot(x - ax - vx * k, y - ay - vy * k);
}
