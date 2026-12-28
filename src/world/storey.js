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
// One on top of another (2026-12-27): over an upper floor one may put walls, and on them another upper floor. Storey n is the
// world n floors up: n · UP_H over the tile's level, its things in the chunk's fields with 'up_' n times before their name
// (up_placed, up_up_placed…) and in keys with 'up:' n times. The ground is storey 0
export const STOREYS = 12;                     // the storeys there may be, the ground's among them
export const upField = (n, f) => 'up_'.repeat(n || 0) + f;
export const upKey = (n, k = '') => 'up:'.repeat(n || 0) + k;
// 'up_up_placed' → [2, 'placed']
export function splitUp(f) { let n = 0; while (f.startsWith('up_', n * 3)) n++; return [n, n ? f.slice(n * 3) : f]; }
// How many upper floors a house has: r, its tiles { x0, y0, x1, y1 } (the last not included)
export function storeysOf(w, r) {
  let n = 0;
  for (let S = w; n < STOREYS - 1 && S?.upperAt; S = S.upper, n++) {
    let any = false;
    for (let y = r.y0; y < r.y1 && !any; y++) for (let x = r.x0; x < r.x1; x++) if (S.upperAt(x, y)) { any = true; break; }
    if (!any) break;
  }
  return n;
}
// A collider of a storey, as seen from the one under it: one floor higher, and there for whoever is up there only
export function liftCollider(c) {
  const o = { ...c, zmin: c.zmin === undefined ? UNDER : c.zmin + UP_H, zmax: c.zmax === undefined ? undefined : c.zmax + UP_H, up: (c.up || 0) + 1 };
  if (c.stair) o.stair = { ...c.stair, B: (c.stair.B || 0) + UP_H };
  if (c.deck !== undefined) o.deck = c.deck + UP_H;
  if (c.top !== undefined) o.top = c.top + UP_H;
  if (c.tall !== undefined) o.tall = c.tall + UP_H;
  if (c.obb?.y1 !== undefined) o.obb = { ...c.obb, y1: c.obb.y1 + UP_H };
  if (c.mattress) o.mattress = { ...c.mattress, h: c.mattress.h + UP_H, over: c.mattress.over + UP_H };
  return o;
}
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
  const [s, u] = local(S, x, y), L = S.L ?? STAIR.L, W = S.W ?? STAIR.W;   // (a ladder has its own: LADDER)
  if (Math.abs(u) > W / 2 + 0.02 || s < -0.05 || s > L + 0.04) return null;
  return (S.B || 0) + (S.H ?? UP_H) * Math.min(1, Math.max(0, s / L));   // (B: the height it starts from, on a storey)
}
// What one stands on at (x, y) with the feet at z: its ramp, or null (off it, or below it: beside it on the ground)
export function stairFloor(S, x, y, z) {
  const h = stairHeight(S, x, y);
  return h !== null && z >= h - (S.near ?? ON_RAMP) ? h : null;   // (near: a home's of the towns, steeper: cityrooms.js homeFloors)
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
  for (const c of out) Object.assign(c, { zmin: UNDER, zmax: UP_H + UNDER, wall: true, up: 1 });   // (nor whoever is a storey higher)
  return out;
}

// A builder's scaffold and ladder (PLAN-construccion-realista §1.4: a roof is done from up there). The scaffold, 1 × 1, put
// like furniture: a deck of planks at SCAFF_H on four poles, with a rail along its back (−z of its model); one walks on its
// deck (floorAt, deck) and under it between the poles. The ladder, 1 × 1: climbed up as a steep ramp from the back edge of its
// tile to SCAFF_H at its front (+z of its model), where a scaffold's deck goes on
export const SCAFFOLD = 'scaffold', LADDER = 'ladder';
export const SCAFF_H = 1.9;
export const LADDER_RUN = { L: 1, W: 0.62 };
export function ladderColliders(x, y, a) {
  const S = { ...stairOf(x, y, a), L: LADDER_RUN.L, W: LADDER_RUN.W, H: SCAFF_H, ladder: true };
  return [box(S, 0, LADDER_RUN.L, -LADDER_RUN.W / 2, LADDER_RUN.W / 2, { top: SCAFF_H, stair: S, free: true })];
}
// Its deck (stood on from SCAFF_H − ON_RAMP up: from below one walks under it), its poles (for whoever is under the deck)
// and its rail along the back (for whoever is on it)
export function scaffoldColliders(x, y, a) {
  const S = stairOf(x, y, a), P = 0.46;
  const at = (s, u) => [S.x + S.vx * s + S.ux * u, S.y + S.vy * s + S.uy * u];
  const xs = [at(-P, -P), at(-P, P), at(P, -P), at(P, P)];
  // (the deck to the tile's edges: two side by side are one walk)
  const out = [{ x0: Math.min(...xs.map(q => q[0])) - 0.04, y0: Math.min(...xs.map(q => q[1])) - 0.04, x1: Math.max(...xs.map(q => q[0])) + 0.04, y1: Math.max(...xs.map(q => q[1])) + 0.04, deck: SCAFF_H, top: SCAFF_H, free: true }];
  for (const [px, py] of xs) out.push({ x: px, y: py, r: 0.05, zmax: SCAFF_H - ON_RAMP, free: true });
  const [ax, ay] = at(-P, -P), [bx, by] = at(-P, P);
  out.push({ x0: Math.min(ax, bx) - 0.03, y0: Math.min(ay, by) - 0.03, x1: Math.max(ax, bx) + 0.03, y1: Math.max(ay, by) + 0.03, zmin: SCAFF_H - 0.3, wall: true, free: true });
  return out;
}
// Standing on a deck at (x, y) with the feet at z: its height, or null
// (one of a home of the towns, turned as its house is and with a hole over its stair: cityrooms.js homeFloors)
const inBox = (b, x, y) => { const u = x - b.x, v = y - b.y; return Math.abs(u * b.ux + v * b.uy) <= b.hx && Math.abs(u * b.vx + v * b.vy) <= b.hy; };
export const deckFloor = (c, x, y, z) => (c.hole ? (z >= c.deck - c.near && inBox(c.obb, x, y) && !inBox(c.hole, x, y) ? c.deck : null) : x >= c.x0 && x <= c.x1 && y >= c.y0 && y <= c.y1 && z >= c.deck - ON_RAMP ? c.deck : null);
