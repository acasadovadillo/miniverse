// The inn (docs: memory miniverse-posada; plan approved 2026-12-13): Anselmo's tavern made a two-storey inn. Downstairs, the
// tavern as it was (its pieces: world/village.js, blueprints.js) with a staircase by the east wall and, behind the bar, the
// bath house (pieces too: its tubs are the tubs of body.js). Upstairs, over the tavern, a corridor and five rooms: their
// floor, walls and furniture are this file's, for the player only (Player: innFloor, innWalls) and drawn by three/inn3d.js;
// the animals and the people below never meet them. Going up and down the stairs is a fade (inn.js), as the lighthouse's.
// All in world metres; the tavern's walls stand on the middle line of their tiles (x 1.5 to 10.5, y 32.5 to 39.5).
export const INN = {
  x0: 1.5, y0: 32.5, x1: 10.5, y1: 39.5,   // inside the walls
  H: 3.0, WALL: 2.6, CAP: 2.5, UP: 2.0,     // the upper floor's height; its walls; what is downstairs blocks only under CAP; up: feet over UP
  hole: [9.3, 36.6, 10.5, 39.5],           // the stairwell (the stairs below it, from y 39.3 at the floor to 36.6 at the top)
  stair: { x: 9.9, y0: 39.3, y1: 36.6, w: 1.1 },
  corridor: [1.5, 35.2, 10.5, 36.6],
  // (the rooms: r1 is the lodger's, inn.js)
  rooms: [
    { id: 'r1', x0: 1.5, y0: 32.5, x1: 4.5, y1: 35.2, door: 3.0, north: true },
    { id: 'r2', x0: 4.5, y0: 32.5, x1: 7.5, y1: 35.2, door: 6.0, north: true },
    { id: 'r3', x0: 7.5, y0: 32.5, x1: 10.5, y1: 35.2, door: 9.0, north: true },
    { id: 'r4', x0: 1.5, y0: 36.6, x1: 5.4, y1: 39.5, door: 3.6, north: false },
    { id: 'r5', x0: 5.4, y0: 36.6, x1: 9.3, y1: 39.5, door: 7.4, north: false },
  ],
  DOOR_W: 0.95, T: 0.12,
  annex: { x0: 4, y0: 28, x1: 10, y1: 32 },   // the bath house's tiles (walls on x0, x1 and y0; it shares the tavern's back wall, its door at (8, 32))
};
export const inInn = (x, y, m = 0) => x > INN.x0 - m && x < INN.x1 + m && y > INN.y0 - m && y < INN.y1 + m;
const inHole = (x, y) => { const h = INN.hole; return x > h[0] && x < h[2] && y > h[1] && y < h[3]; };
// Is somebody at (x, y, z) upstairs?
export const innUp = (x, y, z) => z > INN.UP && inInn(x, y, 0.3);
// The floor under the feet at the inn (or null): on the stairs, their slope (up northwards, from the tavern's floor at
// stair.y0 to the corridor at stair.y1); upstairs, the upper floor
export function innFloor(x, y, z) {
  if (!inInn(x, y)) return null;
  if (inHole(x, y)) { const S = INN.stair; return INN.H * Math.min(1, Math.max(0, (S.y0 - y) / (S.y0 - S.y1))); }
  return z > INN.H - 1 ? INN.H : null;
}

// What each room has: [model, x, y, yaw] (beds' heads against the outer wall; yaw 0: the model's +z to world +y)
export function furnitureOf(r) {
  const n = r.north, hy = n ? r.y0 + 0.5 : r.y1 - 0.5, yaw = n ? 0 : Math.PI, ox = r.x0;
  return [
    ['cama', ox + 0.6, hy, yaw],
    ['cofre', ox + 1.55, n ? r.y0 + 0.4 : r.y1 - 0.4, yaw],
    ['lampara', r.x1 - 0.35, n ? r.y0 + 0.35 : r.y1 - 0.35, 0],
    ['silla', r.x1 - 0.6, n ? r.y1 - 0.6 : r.y0 + 0.6, n ? Math.PI : 0],
    ['lavabo', r.x1 - 0.5, (r.y0 + r.y1) / 2, -Math.PI / 2],   // (its mirror, the model's -z, against the east wall)
  ];
}
export const bedOf = r => ({ x: r.x0 + 0.6, y: r.north ? r.y0 + 1.0 : r.y1 - 1.0 });
export const chestOf = r => ({ x: r.x0 + 1.55, y: r.north ? r.y0 + 0.4 : r.y1 - 0.4 });
export const roomAt = (x, y) => INN.rooms.find(r => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) || null;

// The upper walls as segments [x0, y0, x1, y1] (with the doorways left out); rail: the stairwell's rail
export function wallSegments() {
  const out = [], half = INN.DOOR_W / 2, C = INN.corridor;
  const cut = (a, b, fixed, along, doors) => {   // a line from a to b (along x if along === 'x'), less the doorways
    let s = a;
    for (const d of [...doors].sort((p, q) => p - q)) { if (d - half > s) out.push(along === 'x' ? [s, fixed, d - half, fixed] : [fixed, s, fixed, d - half]); s = d + half; }
    if (b > s) out.push(along === 'x' ? [s, fixed, b, fixed] : [fixed, s, fixed, b]);
  };
  // (the outer walls, up there)
  out.push([INN.x0, INN.y0, INN.x1, INN.y0], [INN.x0, INN.y1, INN.x1, INN.y1], [INN.x0, INN.y0, INN.x0, INN.y1], [INN.x1, INN.y0, INN.x1, INN.y1]);
  cut(INN.x0, INN.x1, C[1], 'x', INN.rooms.filter(r => r.north).map(r => r.door));
  cut(INN.x0, INN.hole[0], C[3], 'x', INN.rooms.filter(r => !r.north).map(r => r.door));
  for (const r of INN.rooms) if (r.x1 < INN.x1 - 0.01 && r.x1 < INN.hole[0] - 0.01) out.push([r.x1, r.y0, r.x1, r.y1]);
  return out;
}
export const railSegment = () => [INN.hole[0], INN.hole[1], INN.hole[0], INN.hole[3]];
// The stairs' open side, downstairs: one goes up them from their foot, not over their side (all heights: on them, it keeps
// you on them)
export const STRINGER = { x0: INN.hole[0] - 0.05, y0: INN.hole[1], x1: INN.hole[0] + 0.05, y1: INN.stair.y0 - 0.7, wall: true };
// The player's colliders up there (zmin: up there only; the player's collide skips them below)
let CACHE = null;
export function innWalls() {
  if (CACHE) return CACHE;
  const T = INN.T, zmin = INN.UP, out = [];
  for (const [x0, y0, x1, y1] of [...wallSegments(), railSegment()]) out.push({ x0: Math.min(x0, x1) - T / 2, y0: Math.min(y0, y1) - T / 2, x1: Math.max(x0, x1) + T / 2, y1: Math.max(y0, y1) + T / 2, wall: true, zmin });
  for (const r of INN.rooms) for (const [m, x, y] of furnitureOf(r)) {
    if (m === 'cama') out.push(r.north ? { x0: x - 0.5, y0: y - 0.46, x1: x + 0.5, y1: y + 1.44, zmin } : { x0: x - 0.5, y0: y - 1.44, x1: x + 0.5, y1: y + 0.46, zmin });
    else if (m === 'cofre') out.push({ x0: x - 0.4, y0: y - 0.3, x1: x + 0.4, y1: y + 0.3, zmin });
    else out.push({ x, y, r: 0.25, zmin });
  }
  return (CACHE = out);
}
