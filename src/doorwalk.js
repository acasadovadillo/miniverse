// Doors and gates by hand. E on a door or a fence gate a little away walks you up to it, on your own side of it (straight, only
// where nothing is in the way: never through a wall), turns you to it and pushes or pulls it with the free hand; the leaf swings
// when the hand gets there. Within arm's reach, only the push or the pull. Any movement key, a dialogue, the pause or a
// change of scene stops the walk, and the door stays as it was. Riding: a lean and a push for a gate, no walk (a door, as
// before); swimming, rowing or pushing the wheelbarrow, as before: at once, with no gesture.
// Push or pull: the leaf opens to one side (three/build3d.js doorTile swing; a gate, always +): opening it from that side, or
// closing it from the other, the hand pulls; otherwise it pushes. The gesture goes to the others as every gesture does
// (social.js emote: 'push', 'pull'; three/actors.js EMOTES), and the door with the world, as before.
// A gate is waist high: the hand goes to its top rail, not to the middle of the tile at chest height (it went over the rail,
// and from 0.72 m away and within 1.05 m at once it looked opened from afar). So a gate has its own spot (gateSpot): the hand at
// the leaf's latch end (a double gate, at the seam; open, on the leaf itself), the feet half a metre from it, out of the
// leaf's sweep when it comes towards you, and the low gesture (emote low: a lean into the top rail; st.el for the others)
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
// beta); GAP, never nearer to its middle than this to shut it (game.js doorBlocked: 0.55)
const GATE = { reach: 0.62, stand: 0.52, latch: 0.3, pair: 0.45, pullA: 0.28, pullB: 0.42, pairB: 0.62, grip: 0.6, LEAF: 0.9, SWING: 1.75, GAP: 0.6 };

export class DoorWalk {
  constructor(game) { this.game = game; this.go = null; this.touching = null; }
  // The door at tile [tx, ty] (a door or a gate of the scene), and what opens or closes it
  use(door, done) {
    const g = this.game, p = g.player, sc = g.scene;
    this.cancel();
    if (!p || !sc) { done(); return; }
    const o = sc.placedObjectAt?.(door[0], door[1]), axis = o?.door;
    if (!axis || p.swim || p.boat || p.aboard || p.pushing || p.pose) { done(); return; }
    const cx = door[0] + 0.5, cy = door[1] + 0.5, along = axis === 'x';
    const off = along ? p.y - cy : p.x - cx, side = off < 0 ? -1 : 1, open = !sc.doorClosed(...door);
    const kind = this.kindFor(door, side, open, o.gate);
    if (p.mount) { if (o.gate && Math.hypot(p.x - cx, p.y - cy) < REACH + 0.6) this.touch(door, kind, done); else done(); return; }
    // (a gate: its own spot, see the top; within the hand's reach of the rail on one's own side, only the hand)
    if (o.gate) {
      const G = this.gateSpot(sc, door, along, side, kind, open), [sx, sy] = G.s, toStand = Math.hypot(p.x - sx, p.y - sy);
      // (and on the spot's side of the hand, out of the gap and, for a pull, out of the leaf's sweep)
      const [hx, hy] = G.h, near = Math.hypot(p.x - hx, p.y - hy) <= GATE.reach && Math.abs(off) >= 0.3 && (p.x - hx) * (sx - hx) + (p.y - hy) * (sy - hy) > 0
        && (!open || Math.hypot(p.x - cx, p.y - cy) >= GATE.GAP) && (!G.sweep || Math.hypot(p.x - G.sweep[0], p.y - G.sweep[1]) >= GATE.LEAF + 0.15);
      const via = !near && toStand > ARRIVE ? this.gateVia(G, p.x, p.y) : null, first = via || G.s;
      if (near || toStand <= ARRIVE || toStand > FAR || !this.clear(sc, p.x, p.y, ...first) || (via && !this.clear(sc, ...via, sx, sy))) { this.touch(door, kind, done, G.h, true); return; }
      this.go = { door, sx, sy, via, at: G.h, low: true, kind, done, scene: sc, t: 0, best: Math.hypot(p.x - first[0], p.y - first[1]), stuck: 0 };
      return;
    }
    const sx = along ? cx : cx + side * STAND, sy = along ? cy + side * STAND : cy;
    const d = Math.hypot(p.x - cx, p.y - cy), toStand = Math.hypot(p.x - sx, p.y - sy);
    // (close enough, on its own side: only the hand; and so where there is no straight way to the spot)
    if (d <= REACH || toStand <= ARRIVE || toStand > FAR || !this.clear(sc, p.x, p.y, sx, sy)) { this.touch(door, kind, done); return; }
    this.go = { door, sx, sy, kind, done, scene: sc, t: 0, best: toStand, stuck: 0 };
  }
  // A gate's spot: h, where the hand meets the leaf; s, where one stands for it; leaf, the open leaf's [hinge, free end] when it
  // lies on this side (to walk round it); sweep, the hinge of a leaf that comes towards you. In (a, b): along the line towards
  // the latch end, and out of it to the + side (the side it opens to). The leaf hangs from the post at -latch (build3d.js
  // gateTile: a double gate's second leaf, from the other end), so any turn of the fence and both leaves of a double gate fit
  gateSpot(sc, door, along, side, kind, open) {
    const cx = door[0] + 0.5, cy = door[1] + 0.5, pair = gatePair(sc, door[0], door[1], along), L = pair < 0 ? -1 : 1;
    const at = (a, b) => along ? [cx + a * L, cy + b] : [cx + b, cy + a * L];
    const c = Math.cos(GATE.SWING), n = Math.sin(GATE.SWING), hinge = -0.45;
    // (open, on this side: by its free end on the hinge's side of it, pushing it back to the line, away from you)
    if (open && side > 0) {
      const ha = hinge + c * GATE.grip, hb = n * GATE.grip;
      // (round: past its free end and a little to the spot's side of it, for gateVia)
      const r = GATE.LEAF + 0.4;
      return { h: at(ha, hb), s: at(ha - n * GATE.stand, hb + c * GATE.stand), leaf: [at(hinge, 0), at(hinge + c * GATE.LEAF, n * GATE.LEAF)], round: at(hinge + c * r - n * 0.3, n * r + c * 0.3) };
    }
    // (open, on the other side: the hand into the gateway, where the leaf comes to; the feet out of the gap, game.js doorBlocked)
    if (open) return { h: at(0, 0), s: at(0, -GATE.GAP) };
    const a = pair ? GATE.pair : GATE.latch;
    // (shut: towards you (a pull), past the latch end and out of its sweep; a double gate's, straight out from the seam)
    if (kind === 'pull') return { h: at(a, 0), s: pair ? at(a, side * GATE.pairB) : at(a + GATE.pullA, side * GATE.pullB), sweep: pair ? null : at(hinge, 0) };
    return { h: at(a, 0), s: at(a, side * GATE.stand) };
  }
  // Round an open leaf on one's own side: the way past its free end when the straight one crosses it (or null)
  gateVia(G, x, y) {
    if (!G.leaf) return null;
    const [[hx, hy], [ex, ey]] = G.leaf, [sx, sy] = G.s, n = Math.ceil(Math.hypot(sx - x, sy - y) / 0.1);
    let hit = false;
    for (let i = 1; i <= n && !hit; i++) hit = segDist(x + (sx - x) * i / n, y + (sy - y) * i / n, hx, hy, ex, ey) < 0.3;
    return hit ? G.round : null;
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
    for (let i = 1; i <= n; i++) {
      const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n;
      if ((sc.waterDepth?.(x, y) || 0) > 0.4 || sc.collidersNear?.(x, y).some(c => !c.dig && !c.pond && c.top === undefined && (c.r !== undefined ? Math.hypot(c.x - x, c.y - y) < c.r + 0.2 : c.x0 !== undefined && x > c.x0 - 0.2 && x < c.x1 + 0.2 && y > c.y0 - 0.2 && y < c.y1 + 0.2))) return false;
    }
    return true;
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
    // (round an open gate's leaf first: past its free end, then to the spot)
    if (G.via && Math.hypot(G.via[0] - p.x, G.via[1] - p.y) <= 0.25) { G.via = null; G.best = Math.hypot(G.sx - p.x, G.sy - p.y); G.stuck = 0; }
    const tx = G.via ? G.via[0] : G.sx, ty = G.via ? G.via[1] : G.sy, dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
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
