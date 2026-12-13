// The upper floor one builds (2026-12-13.36). Two things:
// - the stairs (STAIRS), put like furniture (B › Furniture), 1 × 3 tiles, square to the grid: STAIR.n steps that rise UP_H
//   along its front (+z of its model, from the back edge of its anchor tile). One walks up them as up a slope (floorAt in
//   entities.js); below their ramp, their sides and their top end are a wall for whoever is on the ground;
// - the upper floor (UPPER), a piece of the roof layer: what is under it stays a covered room (rain, rooms, lights), and on
//   top of it, at UP_H, one walks. It is held as a roof is (structure.js roofWhy). Over a stairs it opens itself (a hole: the
//   stairs come up through it), and round its open edges it has a railing, but where a stairs arrives.
// Heights are above the tile's level, like the player's z (entities.js): a house raised on its plinth raises all of it.
import { dirOf, sideOf } from './fit.js';

export const STAIRS = 'stairs', UPPER = 'upper_floor';
export const UP_H = 3.0;                       // the top of the upper floor (the walls are 2.8 high; the floor, UP_SLAB thick)
export const UP_SLAB = 0.2;
export const STAIR = { L: 3, W: 1, n: 15 };    // its run (m), its width (m) and its steps
export const UP_NEAR = 1;                      // within this much under UP_H one is upstairs: the upper floor holds them
export const UNDER = UP_H - 0.6;               // what stands under an upper floor stops nobody above this; its railing, nobody below
export const RAIL_H = 0.95;
const ON_RAMP = 0.6;                           // the feet no lower than this under the ramp: on it (if not, beside it, under it)

// A stairs whose model is at (x, y) turned a (its origin: the middle of its bottom tile): the middle of its bottom edge and
// its axes (v up the stairs, u to its right)
export function stairOf(x, y, a) {
  const [vx, vy] = dirOf(a), [ux, uy] = sideOf(a);
  return { x, y, a, x0: x - vx * 0.5, y0: y - vy * 0.5, vx, vy, ux, uy };
}
// Where (x, y) is on it: s, from its bottom edge up; u, across, from its middle
const local = (S, x, y) => { const dx = x - S.x0, dy = y - S.y0; return [dx * S.vx + dy * S.vy, dx * S.ux + dy * S.uy]; };
export const stairAt = (S, s, u = 0) => [S.x0 + S.vx * s + S.ux * u, S.y0 + S.vy * s + S.uy * u];
// The height of its ramp at (x, y), or null off it
export function stairHeight(S, x, y) {
  const [s, u] = local(S, x, y);
  if (Math.abs(u) > STAIR.W / 2 + 0.02 || s < -0.05 || s > STAIR.L + 0.04) return null;
  return UP_H * Math.min(1, Math.max(0, s / STAIR.L));
}
// What one stands on at (x, y) with the feet at z: its ramp, or null (off it, or below it: beside it on the ground)
export function stairFloor(S, x, y, z) {
  const h = stairHeight(S, x, y);
  return h !== null && z >= h - ON_RAMP ? h : null;
}
// Does it take the middle of tile (tx, ty)? (an upper floor over it opens there)
export function stairCovers(S, tx, ty) {
  const [s, u] = local(S, tx + 0.5, ty + 0.5);
  return Math.abs(u) < STAIR.W / 2 - 0.05 && s > 0.05 && s < STAIR.L - 0.05;
}
// Its top end: one arrives there (no railing on that edge of an upper floor)
export const stairTop = S => stairAt(S, STAIR.L);
// A box (axis-aligned: the stairs go square) from s0 to s1 and u0 to u1
function box(S, s0, s1, u0, u1, more) {
  const ps = [stairAt(S, s0, u0), stairAt(S, s1, u0), stairAt(S, s0, u1), stairAt(S, s1, u1)], xs = ps.map(p => p[0]), ys = ps.map(p => p[1]);
  return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), ...more };
}
// What it puts in the way: its ramp (walked on, as a rock: top; floorAt asks stairFloor) and, for those on the ground,
// its two sides (past its first steps, which one climbs onto) and its top end
export function stairColliders(x, y, a) {
  const S = stairOf(x, y, a), { L, W } = STAIR, low = { zmax: 0.25, wall: true, free: true };
  return [
    box(S, 0, L, -W / 2, W / 2, { top: UP_H, stair: S, free: true }),
    box(S, 0.55, L, -W / 2, -W / 2 + 0.06, low),
    box(S, 0.55, L, W / 2 - 0.06, W / 2, low),
    box(S, L - 0.1, L, -W / 2, W / 2, low),
  ];
}
// The open edges of an upper floor's tile: which of its four sides (1: +x, 2: −x, 4: +y, 8: −y) have a railing. open(x, y):
// is there no upper floor to walk on there (none, or a hole); tops: the stairs' top ends near
export const EDGES = [[1, 1, 0], [2, -1, 0], [4, 0, 1], [8, 0, -1]];
export function railMask(tx, ty, open, stairs) {
  let m = 0;
  for (const [bit, dx, dy] of EDGES) {
    if (!open(tx + dx, ty + dy)) continue;
    const mx = tx + 0.5 + dx * 0.5, my = ty + 0.5 + dy * 0.5;
    // (a stairs that comes up across this edge, into this tile: its top end on it)
    const arrives = stairs.some(S => { const [x, y] = stairTop(S); return Math.hypot(x - mx, y - my) < 0.3 && S.vx * -dx + S.vy * -dy > 0.5; });
    if (!arrives) m |= bit;
  }
  return m;
}
// The railing's colliders on those edges (for whoever is upstairs only: zmin)
export function railColliders(tx, ty, mask) {
  const out = [], R = 0.05;
  if (mask & 1) out.push({ x0: tx + 1 - R * 2, y0: ty, x1: tx + 1, y1: ty + 1 });
  if (mask & 2) out.push({ x0: tx, y0: ty, x1: tx + R * 2, y1: ty + 1 });
  if (mask & 4) out.push({ x0: tx, y0: ty + 1 - R * 2, x1: tx + 1, y1: ty + 1 });
  if (mask & 8) out.push({ x0: tx, y0: ty, x1: tx + 1, y1: ty + R * 2 });
  for (const c of out) Object.assign(c, { zmin: UNDER, wall: true, up: true });
  return out;
}
