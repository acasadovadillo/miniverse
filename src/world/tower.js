// The tower inside: its measurements, its collisions and the height of its spiral staircase (used by the drawing, models.js,
// and the walking, entities.js). It is round, with the door facing +z, a pillar in the middle and the staircase rising
// around from the door, clockwise seen from above (the angle a = atan2(dx, dz) grows), up to the
// terrace on top, with battlements. The terrace's opening lets the staircase through in its last half turn.
// A tower may be 9 or 12 m tall (h; the ones of before, TOWER.H) and have its door to any of the four sides (yaw: how far it
// is turned, as the models are; 0, to +z). A tower: { x, y, h?, yaw?, stone? }: a place (explore.js) or a collider of these.
// Here too, the gallery of the lighthouses (GALLERY) and what each is called as a model (poiModel).

import { obb, bounds } from './fit.js';

export const TOWER = {
  R: 3.4, wall: 0.5, H: 12, pitch: 4.8, r0: 0.55, stepsPerTurn: 16, parapet: 1.15,
  door: [0.06, 0.62],                 // the door's angles (in the wall, from 0 to 2.2 m)
  hole: [0.3, Math.PI],               // the angles of the terrace's opening, where the staircase arrives
};
TOWER.inner = TOWER.R - TOWER.wall;
TOWER.turns = TOWER.H / TOWER.pitch;
export const TOWER_HEIGHTS = [9, 12];

const TAU = Math.PI * 2;
const angleOf = (dx, dz) => { let a = Math.atan2(dx, dz); if (a < 0) a += TAU; return a; };
// The hole of a terrace at h: the stairs' last half turn, up to where they end
const HOLE_W = TOWER.hole[1] - TOWER.hole[0];
export function holeOf(h = TOWER.H, T = TOWER) {
  if (T === TOWER && h === TOWER.H) return TOWER.hole;
  let e = ((h / T.pitch) % 1) * TAU;
  if (e < HOLE_W) e += TAU;
  return [e - HOLE_W, e];
}
export const inHole = (a, h = TOWER.H, T = TOWER) => { const [p, q] = holeOf(h, T); return a >= p && a <= q; };
// The watchtowers one builds (B › Exterior): their height, and the tiles they take, SIDE to a side
// (and the lighthouses: light, how they are painted; half, the tiles they take to each side of their own, 3 × 3 in all)
export const WATCHTOWERS = { watchtower: { h: 9 }, watchtower_tall: { h: 12 } };
// (and the bell tower, as the Fadrí of Castelló, three/monuments3d.js: half, 11 × 11 tiles; bell: it is climbed by its own measures, BELL)
export const BELLTOWERS = { bell_tower: { h: 40.85, half: 5, bell: true } };
export const LIGHTHOUSES = { lighthouse: { h: 11, half: 1, light: 'red' }, lighthouse_stone: { h: 11, half: 1, light: 'stone' }, lighthouse_black: { h: 11, half: 1, light: 'black' } };
const BIG = { ...WATCHTOWERS, ...LIGHTHOUSES, ...BELLTOWERS };
export const watchtower = id => (id && Object.hasOwn(BIG, id) ? BIG[id] : null);
export const SIDE = 7, HALF_SIDE = 3;
export const halfOf = W => W?.half ?? HALF_SIDE;
export const MOST_HALF = 5;   // (the widest of them, for looking for one round a tile)
// Where the watchman's chest is, on the terrace: against the wall, opposite the stairs' hole
const CHEST_R = 2.3;
export function chestSpot(t) {
  const h = t.h || TOWER.H, [p, q] = holeOf(h), a = (p + q) / 2 + Math.PI + (t.yaw || 0);
  return { x: t.x + Math.sin(a) * CHEST_R, y: t.y + Math.cos(a) * CHEST_R, yaw: a + Math.PI, z: h };
}

// The collisions of a tower at (x, y): the ring wall (with the door open), the pillar, a stop next to the door
// so as not to get under the end of the staircase (only below: zmax) and the staircase itself (spiral: it does not
// stop, it gives the height; see floorAt in entities.js). The animals and the monsters do not go in: for them the
// staircase is a circle key: whose tower it is, for the look-around (lookout.js)
export function towerColliders(x, y, { h = TOWER.H, yaw = 0, key = null } = {}) {
  const T = TOWER, out = [], rw = T.R - 0.22;
  for (let a = 0; a < TAU; a += 0.13) {
    if (a > T.door[0] && a < T.door[1]) continue;
    out.push({ x: x + Math.sin(a + yaw) * rw, y: y + Math.cos(a + yaw) * rw, r: 0.26 });
  }
  out.push({ x, y, r: T.r0, zmax: h - 0.4 });   // (up on the terrace, one passes over it)
  for (let r = T.r0 + 0.2; r < T.inner; r += 0.3) out.push({ x: x + Math.sin(0.01 + yaw) * r, y: y + Math.cos(0.01 + yaw) * r, r: 0.16, zmax: 1.2 });
  out.push({ x, y, r: T.inner, top: h, spiral: true, h, yaw, key });
  return out;
}

// The height of what is stepped on inside the tower, coming from height z: of the staircase turns that pass through
// here (and of the terrace, outside its opening), the nearest one; null if (x, y) is not inside
export function towerFloor(c, x, y, z) {
  const T = c.T || TOWER, H = c.h || T.H, dx = x - c.x, dz = y - c.y, r = Math.hypot(dx, dz);
  if (r > T.inner + 0.05) {
    if (!c.T || r > T.out) return null;
    let b = 0; for (const f of T.floors) if (Math.abs(f - z) < Math.abs(b - z)) b = f;   // (out of the stairs: the way in, the bells, the terrace)
    return b;
  }
  const a = angleOf(dx, dz) - (c.yaw || 0), t = (a < 0 ? a + TAU : a) / TAU;
  let best = null, bd = Infinity;
  const take = h => { const d = Math.abs(h - z); if (d < bd) { bd = d; best = h; } };
  if (r > T.r0 - 0.05) for (let k = 0; ; k++) { const h = (t + k) * T.pitch; if (h > H + 0.01) break; take(h); }
  if (!inHole(t * TAU, H, T) || r < T.r0) take(H);
  return best ?? 0;
}

// ---------- the bell tower ----------
// Eight-sided, R to its corners; its stairs in a shaft in the middle (inner), a turn every pitch m, from the door in one of its sides up
// to the chamber of the bells and to the terrace, where they come out inside the little temple. Angles as the tower's, from where the
// stairs start: door, bellDoor and topDoor, the middle of each opening of the shaft
export const BELL = { R: 5, r0: 0.35, inner: 2.3, shaft: 2.55, pitch: 4.2, H: 40.85, bells: 29.85, out: 5.45, stepsPerTurn: 18, door: 0.36, top: 41.95 };
BELL.floors = [BELL.bells, BELL.H];
const turnAt = h => ((h / BELL.pitch) % 1) * TAU;
BELL.bellDoor = turnAt(BELL.bells); BELL.topDoor = turnAt(BELL.H) + 0.38;
export const BELL_WAYS = [[BELL.door, 0.29, -1, 2.45], [BELL.bellDoor, 0.24, BELL.bells, BELL.bells + 2.2], [BELL.topDoor, 0.24, BELL.H, BELL.H + 2.3]];   // [its middle, half its width, from, to (m)]
export const bellYaw = door => door - BELL.door;   // (so that its door looks to that angle)
// Its colliders, with its door to the angle door. tall: the height over the sea its foot is at (they are the city's walls to the camera
// and to the shots: turned, and as high as they are)
export function bellColliders(x, y, { door = 0, key = null, foot = 0 } = {}) {
  const T = BELL, yaw = bellYaw(door), out = [], S = TAU / 8, ap = Math.cos(S / 2), P = { wall: true, city: true };
  const box = (a, r, u, hu, hr, z) => { const X = x + Math.sin(a) * r + Math.cos(a) * u, Y = y + Math.cos(a) * r - Math.sin(a) * u, b = obb(X, Y, hu, hr, a); out.push({ ...bounds(b), obb: b, ...P, ...z, tall: foot + (z.zmax ?? T.top) }); };
  const half = T.R * Math.sin(S / 2);
  for (let i = 0; i < 8; i++) {
    const a = door + i * S, r = T.R * ap - 0.3, z = { zmax: T.H - 0.6 };
    if (i) box(a, r, 0, half, 0.3, z); else for (const s of [-1, 1]) { box(a, r, s * (half + 0.65) / 2, (half - 0.65) / 2, 0.3, z); box(a, 3.3, s * 0.8, 0.15, 0.95, { zmax: 2.8 }); }
    box(a, T.R * ap + 0.3, 0, half + 0.2, 0.15, { zmin: T.H - 0.6, zmax: T.top });   // (the parapet of the terrace)
  }
  // (the shaft, open where its ways are)
  const n = 56, rs = (T.inner + T.shaft) / 2 + 0.03;
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) / n * TAU, c = { x: x + Math.sin(a + yaw) * rs, y: y + Math.cos(a + yaw) * rs, r: 0.18, ...P };
    let from = -1;
    for (const [m, h, z0, z1] of BELL_WAYS) { const d = Math.abs(((a - m) % TAU + TAU * 1.5) % TAU - Math.PI); if (d > h) continue; if (z0 > 0) out.push({ ...c, ...(from > 0 && { zmin: from }), zmax: z0 - 0.7, tall: foot + z0 - 0.7 }); from = z1; }
    out.push({ ...c, ...(from > 0 && { zmin: from }), zmax: T.H + 3, tall: foot + T.H + 7 });
  }
  out.push({ x, y, r: T.r0, zmax: T.H - 0.4 });
  for (let r = T.r0 + 0.2; r < T.inner; r += 0.3) out.push({ x: x + Math.sin(0.01 + yaw) * r, y: y + Math.cos(0.01 + yaw) * r, r: 0.16, zmax: 1.2 });
  out.push({ x, y, r: T.out, top: T.H, spiral: true, h: T.H, yaw, key, T });
  return out;
}

// ---------- the lighthouse ----------
// Its measures (models.js draws it with these): the base and the shaft, and the gallery round the lantern at H, with its
// rail. One goes up and down by a fade (explore.js): the stairs inside are too narrow to walk
export const GALLERY = { H: 8.4, deck: 1.78, lantern: 0.62, rail: 1.68, base: 1.5 };
const RAIL_R = 0.16;
// Its colliders: the base below; on the gallery (zmin: only from that height up), the lantern and the rail. gallery: the
// floor, see galleryFloor
export function lighthouseColliders(x, y, key = null) {
  const G = GALLERY, up = G.H - 2, out = [{ x, y, r: G.base - 0.1, zmax: up }, { x, y, r: G.lantern, zmin: up }];
  for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, r = G.rail + RAIL_R; out.push({ x: x + Math.sin(a) * r, y: y + Math.cos(a) * r, r: RAIL_R, zmin: up }); }
  out.push({ x, y, r: G.deck, top: G.H, gallery: true, h: G.H, key });
  return out;
}
// The gallery's floor, for who comes from height z: only from up there (below, the base stops you)
export const galleryFloor = (c, x, y, z) => (z > c.h - 2 && Math.hypot(x - c.x, y - c.y) < c.r + 0.1 ? c.h : null);

// The name of a place's model ('poi:torre:9:slate', 'poi:faro:dark', 'poi:cueva:snow'…)
export function poiModel(p) {
  if (p.kind === 'torre' && p.h) return `poi:torre:${p.h}:${p.stone}`;
  if (p.kind === 'faro') return p.form ? `lighthouse:${p.livery}:${p.lit === false ? 'dark' : 'lit'}:0.6` : p.lit === false ? 'poi:faro:dark' : 'poi:faro';
  return `poi:${p.kind}${p.snow ? ':snow' : ''}`;
}
