// The end of the land that is open for now, in Madrigal de la Vera: a wall that nothing goes through, along the line of its municipality
// (world/away.js). It stops whoever comes to it, on foot, riding, driving or in a boat (a layer of the world, as the houses of the towns), and is seen from
// SEEN m on, red and clear as glass (three/boundary3d.js). For now: it goes the day the rest of the land is as finished as this. Elsewhere, from
// the map one travels to the other places that are started (ui/travel.js).
import { AWAY_LINE, awayEdge, isAway } from './world/away.js';
import { bounds } from './world/fit.js';
import { CHUNK } from './world/gen.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';

export const SEEN = 70;                                   // m from it one starts to see it
const PIECE = 8, THICK = 2, LOOK = 0.2, AGAIN = 12, STEP = 60;   // m of it that are one thing to run into; how thick; s between looks; s between one notice and the next; m a s nobody goes at
const N = AWAY_LINE.length / 2;

export class Boundary {
  constructor(game) { this.game = game; this.d = Infinity; this.wait = 0; this.told = -Infinity; this.pieces = null; this.layer = { add: (cx, cy, d, out) => this.add(cx, cy, out) }; }
  join(w) { if (!w.layers.includes(this.layer)) w.layers.push(this.layer); }
  // What one runs into, by chunks: its pieces, each a box that lies out of the line
  add(cx, cy, out) {
    if (!this.pieces) {
      this.pieces = new Map();
      this.stretches(0, 0, Infinity, (ax, ay, bx, by, ox, oy, l) => {
        const ux = (bx - ax) / l, uy = (by - ay) / l, n = Math.ceil(l / PIECE), h = l / n / 2;
        for (let i = 0; i < n; i++) {
          const s = (2 * i + 1) * h, o = { x: ax + ux * s + ox * THICK / 2, y: ay + uy * s + oy * THICK / 2, hx: h + 0.4, hy: THICK / 2, ux, uy, vx: ox, vy: oy }, k = `${Math.floor(o.x / CHUNK)},${Math.floor(o.y / CHUNK)}`;
          if (!this.pieces.has(k)) this.pieces.set(k, []);
          this.pieces.get(k).push({ ...bounds(o), obb: o, wall: true, edge: true });
        }
      });
    }
    const L = this.pieces.get(`${cx},${cy}`); if (L) for (const c of L) out.colliders.push(c);
  }
  // Is it to be drawn? (three/boundary3d.js)
  get near() { return this.d < SEEN; }
  // The stretches of the line within r m of (x, y): f(ax, ay, bx, by, ox, oy, l), (ox, oy) pointing out of the municipality
  stretches(x, y, r, f) {
    for (let i = 0, j = N - 1; i < N; j = i++) {
      const ax = AWAY_LINE[j * 2], ay = AWAY_LINE[j * 2 + 1], ex = AWAY_LINE[i * 2] - ax, ey = AWAY_LINE[i * 2 + 1] - ay, l = Math.hypot(ex, ey);
      if (l < 0.01) continue;
      const k = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (l * l)));
      if (Math.hypot(ax + ex * k - x, ay + ey * k - y) < r) f(ax, ay, ax + ex, ay + ey, ey / l, -ex / l, l);
    }
  }
  update(dt) {
    const g = this.game, p = g.player, w = g.world;
    if (!p || !w) return;
    const jump = !this.last || Math.abs(p.x - this.last[0]) + Math.abs(p.y - this.last[1]) > 40;   // (taken somewhere else at once)
    (this.last ||= [0, 0])[0] = p.x; this.last[1] = p.y;
    if ((this.wait -= dt) > 0 && !jump) return;
    if (g.scene !== w || !isAway(p.x, p.y)) { this.d = Infinity; this.wait = 1; return; }
    const d = Math.abs(awayEdge(p.x, p.y).d);
    this.d = d; this.wait = d > SEEN * 2 ? Math.min(5, (d - SEEN) / STEP) : LOOK;
    if (d < (g.vehicles?.seat || p.mount ? 4 : 1.6) && g.time - this.told > AGAIN) { this.told = g.time; hud.toast(t('edge.wall'), 'warn'); }
  }
}
