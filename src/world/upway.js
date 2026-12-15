// The way up to an upper floor inside a house (world/storey.js): from a point of its ground floor to the foot of a stairs that
// is in it, up its steps and on to somebody's place up there (a neighbour at home: neighbors.js, routines.js; the tenant of a
// house one let: rentout.js). Only a way they can really walk: every tile of it inside the house, with nothing in it on that
// floor, the stairs coming up through the upper floor and no railing or wall across. The same world, the same way in every game.
import { STAIR, UP_H, UPPER, stairAt } from './storey.js';
import { hitsCircle } from './fit.js';
import { parsePlaced } from '../pieces.js';

const ROOM = 0.22;   // m: half of the space somebody takes
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const key = (x, y) => `${x},${y}`;
// What stops somebody on that floor (z), of the house's colliders: not who is in it, nor the steps
const stops = (list, z) => list.filter(c => !c.npc && !c.dig && !c.pond && !c.stair && c.deck === undefined && !(c.zmax !== undefined && z > c.zmax) && !(c.zmin !== undefined && z < c.zmin));
const hit = (list, x, y) => list.some(c => (c.obb ? hitsCircle(c.obb, x, y, ROOM) : c.r !== undefined ? Math.hypot(c.x - x, c.y - y) < c.r + ROOM : x > c.x0 - ROOM && x < c.x1 + ROOM && y > c.y0 - ROOM && y < c.y1 + ROOM));
// The tiles one gets to from a tile, in order, each with the one before: Map(key → [x, y, before])
function flood(list, r, sx, sy, ok) {
  const out = new Map(), todo = [];
  if (!ok(sx, sy)) return out;
  out.set(key(sx, sy), [sx, sy, null]); todo.push([sx, sy]);
  for (let i = 0; i < todo.length; i++) {
    const [x, y] = todo[i];
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (nx < r.x0 || nx >= r.x1 || ny < r.y0 || ny >= r.y1 || out.has(k) || !ok(nx, ny)) continue;
      if (hit(list, x + 0.5 + dx * 0.25, y + 0.5 + dy * 0.25) || hit(list, x + 0.5 + dx * 0.5, y + 0.5 + dy * 0.5) || hit(list, x + 0.5 + dx * 0.75, y + 0.5 + dy * 0.75)) continue;
      out.set(k, [nx, ny, key(x, y)]); todo.push([nx, ny]);
    }
  }
  return out;
}
// The way of a flood to a tile as points at height z, without those in the middle of a straight stretch
function trace(F, k, z) {
  const pts = [];
  for (let q = F.get(k); q; q = q[2] && F.get(q[2])) pts.unshift([q[0] + 0.5, q[1] + 0.5, z]);
  return pts.filter((p, i) => !i || i === pts.length - 1 || (pts[i + 1][0] - p[0]) * (p[1] - pts[i - 1][1]) !== (pts[i + 1][1] - p[1]) * (p[0] - pts[i - 1][0]));
}
// r: the house { x0, y0, x1, y1 }; from: a point of its ground floor; n: how many places up there. → [{ x, y, yaw (towards what
// it is by, or null), bed (by a bed), pts ([x, y, height] from the first tile to the place) }…], or null if there is no way
export function upstairsOf(w, r, from, n = 1) {
  if (!w?.stairsNear || !w.upper) return null;
  const mx = (r.x0 + r.x1) / 2, my = (r.y0 + r.y1) / 2, S = w.stairsNear(mx, my).filter(s => s.x > r.x0 && s.x < r.x1 && s.y > r.y0 && s.y < r.y1);
  if (!S.length) return null;
  const all = w.collidersNear(mx, my), low = stops(all, 0), up = stops(all, UP_H);
  const down = flood(low, r, Math.floor(from[0]), Math.floor(from[1]), (x, y) => !hit(low, x + 0.5, y + 0.5));
  for (const s of S) {
    const foot = stairAt(s, -0.5), land = stairAt(s, STAIR.L + 0.5), fk = key(Math.floor(foot[0]), Math.floor(foot[1]));
    const holed = [1.5, 2.5].every(q => { const [x, y] = stairAt(s, q); return w.at('roof', Math.floor(x), Math.floor(y)) === UPPER; });
    if (!holed || !down.has(fk)) continue;
    const F = flood(up, r, Math.floor(land[0]), Math.floor(land[1]), (x, y) => w.upperWalk(x, y) && !hit(up, x + 0.5, y + 0.5));
    if (!F.size || hit(up, ...stairAt(s, STAIR.L + 0.1))) continue;
    // (by a bed first, then by a table or a chair; with none, the farthest tile from the stairs)
    const got = [], used = new Set([key(Math.floor(land[0]), Math.floor(land[1]))]);
    for (const what of ['cama', 'mesa', 'silla', null]) for (const [k, [x, y]] of what ? F : [...F].reverse()) {
      if (got.length >= n) break;
      if (used.has(k)) continue;
      let by = null;
      if (what) { for (const d of DIRS) { const v = w.upper.at('placed', x + d[0], y + d[1]); if (v && parsePlaced(v)[0].startsWith(what)) { by = d; break; } } if (!by) continue; }
      used.add(k);
      got.push({ x: x + 0.5, y: y + 0.5, yaw: by ? Math.atan2(by[0], by[1]) : null, bed: what === 'cama', pts: [...trace(down, fk, 0), [...stairAt(s, 0), 0], [...stairAt(s, STAIR.L), UP_H], ...trace(F, k, UP_H)] });
    }
    if (got.length) return got;
  }
  return null;
}
