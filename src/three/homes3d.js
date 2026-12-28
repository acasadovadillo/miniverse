// The inside of the homes, barns and workshops of the towns as it is drawn (homes.js says where each is and what is in it): the front of the
// house with its real door and windows, the walls between the rooms, the floor and the ceiling, in one mesh with the pictures of the houses
// (city3d.js); and the floors above, with the mouth of their stair. As cityrooms3d.js shell and flatShell, of whose view they are a part.
// In a room's own axes: x along the front from its left, y up from its floor, z out to the street (in: negative).
import { Builder } from './geo.js';
import { Build } from './city3d.js';
import { L, lookOf } from '../citylook.js';
import { homeWindows, flightOf, flightBox, holeFrom } from '../homes.js';

export const SKIN = 0.018, JAMB = 0.05;   // m: how far the picture of a door is before its boards; what of it stays by its hinge, for the leaf to turn in clear of the wall
const T = 0.2, WAY = 2.1;   // m: how thick the front is; how high the ways between rooms are
const geo = B => B.geometry();
// By what it is: its walls, its floor [picture, tint], its ceiling and whether it has beams
const LOOKS = {
  home: [{ wall: '#f3ede0', floor: ['tile', '#ffffff'], ceil: '#f6f2e8', beams: true }, { wall: '#efe4cd', floor: ['planks', '#c39a6e'], ceil: '#f4eee0', beams: true }, { wall: '#eef0ea', floor: ['slab', '#e2d8c6'], ceil: '#f6f5f0' }],
  shed: [{ wall: '#d9cfbd', floor: ['slab', '#b8ad9a'], ceil: '#b99a76', beams: true }], barn: [{ wall: '#cfc3ad', floor: ['slab', '#a59679'], ceil: '#a98a64', beams: true }],
  workshop: [{ wall: '#dcd9d0', floor: ['slab', '#aeaaa2'], ceil: '#d8d6cf' }], public: [{ wall: '#f1eee6', floor: ['slab', '#ece4d4'], ceil: '#f6f5f0' }],
};
const lookIn = o => { const l = LOOKS[o.home], K = lookOf(o.h), i = K.st === 'vera' || K.st === 'old' ? K.seed % 2 : 2; return l[Math.min(i, l.length - 1)]; };

// The walls between rooms, their two faces, their ends and what goes over the ways; H: how high they are
function partitions(B, R, H, tint, x0 = 0) {
  const ps = L.paint, q = (a, b, c, d, n, uv) => B.quad(a, b, c, d, n, uv, [ps, 1, 7, 0]);
  const face = (ax, az, bx, bz, y0, y1) => {
    const l = Math.hypot(bx - ax, bz - az); if (l < 0.01) return; const n = [-(bz - az) / l, 0, (bx - ax) / l];
    B.tint(tint); q([ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az], n, [0, y0 / 4, l / 4, y1 / 4]);
    if (!y0) { const e = 0.012, u = n[0] * e, v = n[2] * e; B.tint('#a8977f'); q([ax + u, 0, az + v], [bx + u, 0, bz + v], [bx + u, 0.1, bz + v], [ax + u, 0.1, az + v], n, [0, 0, l / 4, 0.03]); }
  };
  const slab = (a, b, c, d, y0, y1) => { face(a, d, c, d, y0, y1); face(c, b, a, b, y0, y1); face(c, d, c, b, y0, y1); face(a, b, a, d, y0, y1); };   // (x a to c, z b to d)
  for (const [a, b, c, d] of R.walls) { const v = a === c; slab(a - x0 - (v ? 0.06 : 0), -d - (v ? 0 : 0.06), c - x0 + (v ? 0.06 : 0), -b + (v ? 0 : 0.06), 0, H); }
  for (const [a, b, c, d] of R.ways) {
    const v = a === c, x1 = a - x0 - (v ? 0.06 : 0), x2 = c - x0 + (v ? 0.06 : 0), z1 = -d - (v ? 0 : 0.06), z2 = -b + (v ? 0 : 0.06);
    slab(x1, z1, x2, z2, WAY, H); B.tint(tint); q([x1, WAY, z1], [x2, WAY, z1], [x2, WAY, z2], [x1, WAY, z2], [0, -1, 0], [0, 0, 0.1, 0.3]);
  }
  return face;
}
// (the frames round the ways)
function jambs(W, R, x0 = 0) {
  for (const [a, b, c, d] of R.ways) {
    if (a === c) for (const z of [-b, -d]) W.box(a - x0 - 0.08, 0, z - 0.04, a - x0 + 0.08, WAY + 0.05, z + 0.04); else for (const x of [a, c]) W.box(x - x0 - 0.04, 0, -b - 0.08, x - x0 + 0.04, WAY + 0.05, -b + 0.08);
    if (a === c) W.box(a - x0 - 0.08, WAY, -d, a - x0 + 0.08, WAY + 0.06, -b); else W.box(a - x0, WAY, -b - 0.08, c - x0, WAY + 0.06, -b + 0.08);
  }
}
const lampsOf = (R, W, D, i0) => {   // (one to each room there is: at the middle of the largest gaps between its walls)
  const vs = R.walls.filter(w => w[0] === w[2]).map(w => w[0]), sm = vs.length ? vs[0] : null, hs = R.walls.filter(w => w[1] === w[3]).map(w => w[1]);
  if (sm === null) return hs.length ? [[i0 + W / 2, hs[0] / 2], [i0 + W / 2, (hs[0] + D) / 2]] : D > 5.5 ? [[i0 + W / 2, D * 0.3], [i0 + W / 2, D * 0.72]] : [[i0 + W / 2, D * 0.48]];
  const left = (i0 + sm) / 2, right = (sm + i0 + W) / 2, wide = sm - i0 > W / 2 ? left : right, thin = wide === left ? right : left, h = hs.length ? hs[0] : D * 0.6;
  return [[wide, D * 0.42], [thin, (h + D) / 2], ...(h > 2.4 ? [[thin, h / 2]] : [])];
};
function bulbs(Z, W, pts, H) { for (const [x, q] of pts) { W.box(x - 0.012, H - 0.42, -q - 0.012, x + 0.012, H, -q + 0.012); Z.box(x - 0.075, H - 0.56, -q - 0.075, x + 0.075, H - 0.42, -q + 0.075); } }

// ---------- the stairs ----------
const SLAB = 0.18;   // m: how thick a floor is
// What is left of a floor round a hole in it: f(x0, z0, x1, z1) for each piece
function around([a, b, c, d], x0, z0, x1, z1, f) { for (const [p, r, s, t] of [[x0, z0, x1, b], [x0, d, x1, z1], [x0, b, a, d], [c, b, x1, d]]) if (s - p > 0.01 && t - r > 0.01) f(p, r, s, t); }
// The ceiling under a floor with the hole of a stair, its edge, and its beams (H: how high the floor over it is)
function opening(B, q, W, F, S, cut, x0, x1, D, H) {
  const h = flightBox(S, cut, S.L), [a, b, c, d] = h, y = H - SLAB;
  B.tint(F.ceil); around(h, x0, 0, x1, D, (p, r, s, t) => q([p, y, -t], [s, y, -t], [s, y, -r], [p, y, -r], [0, -1, 0], [p / 4, r / 4, s / 4, t / 4], L.paint));
  B.tint('#a98660'); for (const [p, r, s, t, n] of [[a, d, a, b, [1, 0, 0]], [c, b, c, d, [-1, 0, 0]], [a, b, c, b, [0, 0, -1]], [c, d, a, d, [0, 0, 1]]]) q([s, y, -t], [p, y, -r], [p, H, -r], [s, H, -t], n, [0, 0, 0.5, 0.08], L.planks);
  if (F.beams) for (let z = 0.75; z < D - 0.2; z += 0.95) for (const [p, s] of z + 0.06 > b && z - 0.06 < d ? [[x0 + 0.05, a], [c, x1 - 0.05]] : [[x0 + 0.05, x1 - 0.05]]) if (s - p > 0.1) W.box(p, y - 0.13, -z - 0.06, s, y - 0.002, -z + 0.06);
}
// A box of a flight: from a to b along it, from u0 to u1 across (its open side: 1), from y0 to y1
const open = (S, mid) => (S.dq ? (S.s < mid ? 1 : -1) : -1);
function bit(W, S, mid, a, b, u0, u1, y0, y1) {
  const k = open(S, mid), lo = Math.min(u0 * k, u1 * k), hi = Math.max(u0 * k, u1 * k);
  if (S.dq) W.box(S.s + lo, y0, -(S.q + b), S.s + hi, y1, -(S.q + a)); else { const p = S.s + S.ds * a, r = S.s + S.ds * b; W.box(Math.min(p, r), y0, -(S.q + hi), Math.max(p, r), y1, -(S.q + lo)); }
}
// Its steps, up to H, and the rail on its open side; full: closed down to the floor
function flight(W, S, H, mid, full = false) {
  const n = Math.max(6, Math.round(H / 0.19)), w = S.w / 2, l = S.L / n, r = H / n;
  for (let i = 0; i < n; i++) {
    const a = i * l, y = (i + 1) * r;
    bit(W, S, mid, a - 0.02, a + l, -w, w, y - 0.035, y); bit(W, S, mid, a, a + l, -w, w - 0.03, full ? 0 : Math.max(0, y - r - 0.12), y - 0.035);
    // (a baluster a step, and a stretch of handrail over it)
    bit(W, S, mid, a + l / 2 - 0.012, a + l / 2 + 0.012, w - 0.045, w - 0.02, y, y + 0.86); bit(W, S, mid, a, a + l, w - 0.06, w - 0.005, y + 0.86 - r / 2, y + 0.9 + r / 2);
  }
  bit(W, S, mid, -0.04, 0.04, w - 0.07, w + 0.01, 0, 1.05);
}
// The rail of a hole on the floor it comes up to: along its open side, and across where it starts if no other flight goes up there
function rails(W, S, a, b, mid, across) {
  const w = S.w / 2, n = Math.max(2, Math.round((b - a) / 0.14));
  bit(W, S, mid, a, b, w, w + 0.055, 0.88, 0.94); for (let i = 0; i <= n; i++) { const x = a + (b - a) * i / n, r = i % n ? 0.012 : 0.03; bit(W, S, mid, x - r, x + r, w + 0.028 - r, w + 0.028 + r, 0, 0.88); }
  if (across) { bit(W, S, mid, a - 0.055, a, -w, w + 0.055, 0.88, 0.94); for (let u = -w + 0.08; u < w; u += 0.14) bit(W, S, mid, a - 0.04, a - 0.016, u - 0.012, u + 0.012, 0, 0.88); }
}

// The ground floor of a home: { main, wood, glass, lamps, leaves, lights }, as cityrooms3d.js make takes it
export function homeShell(o, R) {
  const B = new Build(), W = new Builder(), E = new Builder(), G = new Builder(), Z = new Builder(), H = o.top - o.f, s = o.bay, N = o.n % 977, id = lookOf(o.h).seed, F = lookIn(o), D = o.d, { i0, i1 } = o, tint = lookOf(o.h).tint0 ?? lookOf(o.h).tint, dado = lookOf(o.h).real?.dado, [d0, d1, dh] = o.hole, wins = homeWindows(o);
  const q = (a, b, c, d, n, uv, lay) => B.quad(a, b, c, d, n, uv, [lay, 1, id, 0]);
  // (a stretch of the front, with the picture the house has there, and its back, plastered, where there is room behind it)
  const front = (x0, x1, y0, y1, X, lay, face = 3) => {   // (face: 1 the side of the street, 2 the inside, 3 both)
    if (x1 - x0 < 0.005 || y1 - y0 < 0.005) return;
    if (face & 1) skin(x0, x1, y0, y1, X, lay);
    const a = Math.max(x0, i0), b = Math.min(x1, i1);
    if (face & 2 && b - a > 0.005) { B.tint(F.wall); q([b, y0, -T], [a, y0, -T], [a, y1, -T], [b, y1, -T], [0, 0, -1], [0, y0 / 4, (b - a) / 4, y1 / 4], L.paint); }
  };
  const skin = (x0, x1, y0, y1, X, lay) => {
    const u = lay === L.wall || lay === L.masonry ? 0.8 : 1;
    B.tint(tint); q([x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0], [0, 0, 1], [(x0 - X) / s * u, y0 / H * u, (x1 - X) / s * u, y1 / H * u], lay);
    if (dado && y0 < dado[2]) { const t = Math.min(y1, dado[2]), k = 2.6; B.tint(dado[1]); q([x0, y0, 0.014], [x1, y0, 0.014], [x1, t, 0.014], [x0, t, 0.014], [0, 0, 1], [x0 / k, y0 / k, x1 / k, t / k], dado[0]); }
  };
  const reveal = (x0, x1, y0, y1, sill) => {
    B.tint(F.wall); const l = L.paint;
    q([x0, y0, 0], [x0, y0, -T], [x0, y1, -T], [x0, y1, 0], [1, 0, 0], [0, 0, 0.1, 0.5], l); q([x1, y0, -T], [x1, y0, 0], [x1, y1, 0], [x1, y1, -T], [-1, 0, 0], [0, 0, 0.1, 0.5], l);
    q([x0, y1, 0], [x0, y1, -T], [x1, y1, -T], [x1, y1, 0], [0, -1, 0], [0, 0, 0.5, 0.1], l); if (sill) { B.tint('#b9ab95'); q([x0, y0, -T], [x0, y0, 0], [x1, y0, 0], [x1, y0, -T], [0, 1, 0], [0, 0, 0.5, 0.1], l); }
  };
  for (let e = 0; e < o.bays; e++) {
    const X = e * s, lay = o.layers[e], w = e === o.at ? [d0, d1, 0, dh] : wins.find(v => v[0] >= X && v[1] <= X + s);
    if (!w) { front(X, X + s, 0, H, X, lay); continue; }
    // (from the street a window is its picture, near and far: one sees out through it, and not in. So nothing changes as one comes up to a house)
    const out = e === o.at ? 3 : 2; if (out === 2) front(X, X + s, 0, H, X, lay, 1);
    if (e === o.at) { front(w[1] - JAMB, w[1], 0, w[3], X, lay); if (w[1] - w[0] > 1.35) front(w[0], w[0] + JAMB, 0, w[3], X, lay); }
    front(X, w[0], 0, H, X, lay, out); front(w[1], X + s, 0, H, X, lay, out); front(w[0], w[1], w[3], H, X, lay, out); front(w[0], w[1], 0, w[2], X, lay, out); reveal(w[0], w[1], w[2], w[3], e !== o.at);
    if (e === o.at) continue;
    // (the window: its frame, its glass and the bars before it)
    const m = (w[0] + w[1]) / 2; for (const [a, b, c, d] of [[w[0], w[0] + 0.05, w[2], w[3]], [w[1] - 0.05, w[1], w[2], w[3]], [m - 0.03, m + 0.03, w[2], w[3]], [w[0], w[1], w[2], w[2] + 0.05], [w[0], w[1], w[3] - 0.05, w[3]]]) W.box(a, c, -0.15, b, d, -0.1);
    G.quad([w[0], w[2], -0.12], [w[1], w[2], -0.12], [w[1], w[3], -0.12], [w[0], w[3], -0.12], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    for (let x = w[0] + 0.12; x < w[1] - 0.05; x += 0.14) W.box(x - 0.008, w[2], -0.03, x + 0.008, w[3], -0.014);
  }
  // (inside: the floor, the walls and the ceiling, with its beams)
  const wd = i1 - i0, [fl, ft] = F.floor, fk = fl === 'tile' ? 1.6 : 2.4;
  B.tint(ft); q([i0, 0, 0], [i1, 0, 0], [i1, 0, -D], [i0, 0, -D], [0, 1, 0], [0, 0, wd / fk, D / fk], L[fl]);
  const S = flightOf(o); if (S) { opening(B, q, W, F, S, holeFrom(o, 1), i0, i1, D, H); flight(E, S, H, (i0 + i1) / 2, true); }
  else { B.tint(F.ceil); q([i0, H - 0.01, -D], [i1, H - 0.01, -D], [i1, H - 0.01, 0], [i0, H - 0.01, 0], [0, -1, 0], [0, 0, wd / 4, D / 4], L.paint); }
  const face = partitions(B, R, H, F.wall);
  face(i0 + 0.1, 0, i0 + 0.1, -D, 0, H); face(i1 - 0.1, -D, i1 - 0.1, 0, 0, H); face(i0 + 0.1, -D + 0.05, i1 - 0.1, -D + 0.05, 0, H);
  if (F.beams && !S) for (let z = 0.75; z < D - 0.2; z += 0.95) W.box(i0 + 0.05, H - 0.15, -z - 0.06, i1 - 0.05, H - 0.012, -z + 0.06);
  jambs(W, R);
  const pts = lampsOf(R, wd, D, i0); bulbs(Z, W, pts, S ? H - SLAB : H);
  // (its door: a leaf of boards, or two if it is wide; from the street, the very picture the house has there)
  const two = d1 - d0 > 1.35, w = (d1 - d0) / (two ? 2 : 1) - JAMB - 0.005, leaf = sign => {
    const P = new Builder(), K = new Builder(), h = dh - 0.02, box = (a, b, y0, y1, z0, z1) => P.box(sign > 0 ? -b : a, y0, z0, sign > 0 ? -a : b, y1, z1);
    box(0, w, 0.015, h, -0.045, 0); for (let i = 0, n = Math.max(3, Math.round(w / 0.16)); i < n; i++) box(w * i / n + 0.008, w * (i + 1) / n - 0.008, 0.03, h - 0.02, 0, 0.012);
    for (const y of [0.28, h * 0.5, h - 0.3]) box(0.04, w - 0.04, y - 0.06, y + 0.06, -0.07, -0.045);
    const x = sign > 0 ? -w + 0.09 : w - 0.09; K.box(x - 0.02, 0.98, -0.12, x + 0.02, 1.08, -0.07);
    const hinge = sign > 0 ? d1 - JAMB : d0 + JAMB, mid = two ? (d0 + d1) / 2 : sign > 0 ? d0 : d1, S = new Build(), X = o.at * s, y = o.layers[o.at];
    return { sign, hinge, wood: geo(P), pane: null, knob: geo(K), skin: doorSkin(S, sign > 0 ? mid : hinge, sign > 0 ? hinge : mid, dh, hinge, X, s, H, y, tint, id) };
  };
  const leaves = two ? [leaf(1), leaf(-1)] : [leaf(1)];
  return { main: B.geometry(), frame: geo(W), steps: E.empty ? null : geo(E), glass: wins.length ? geo(G) : null, lamps: geo(Z), leaves, lights: pts.map(([x, d], i) => [x, H - 0.55, d, i ? 5.5 : 8, i ? 2.2 : 3.4]) };
}

// The picture of a front that a leaf of its door carries on its side of the street: from x0 to x1 of the front and up to h; X: where its bay
// starts, s: how wide it is, H: how high the picture is
export function doorSkin(B, x0, x1, h, hinge, X, s, H, lay, tint, id) {
  B.tint(tint); B.quad([x0 - hinge, 0, SKIN], [x1 - hinge, 0, SKIN], [x1 - hinge, h, SKIN], [x0 - hinge, h, SKIN], [0, 0, 1], [(x0 - X) / s, 0, (x1 - X) / s, h / H], [lay, 1, id, 0]);
  return B.geometry();
}

// A floor of a home over the ground one: its shell, with the hole of the stair in its floor, a rail round it and the flight that goes on up
export function upperShell(U, R) {
  const B = new Build(), W = new Builder(), E = new Builder(), G = new Builder(), Z = new Builder(), H = 2.98, wd = U.w, D = U.d, o = U.home, K = lookOf(o.h), F = lookIn(o), last = U.n >= U.floors, id = K.seed;
  const q = (a, b, c, d, n, uv, lay) => B.quad(a, b, c, d, n, uv, [lay, 1, id, 0]);
  const S = { ...flightOf(o) }, more = !last, cut = holeFrom(o, U.n); S.s -= o.i0;
  around(flightBox(S, cut, S.L), 0, 0, wd, D, (x0, z0, x1, z1) => { B.tint('#c9a072'); q([x0, 0, -z0], [x1, 0, -z0], [x1, 0, -z1], [x0, 0, -z1], [0, 1, 0], [x0 / 2.4, z0 / 2.4, x1 / 2.4, z1 / 2.4], L.planks); });
  rails(E, S, cut, S.L, wd / 2, !more); if (more) flight(E, S, 3, wd / 2);
  const C = last && F.beams ? '#c4a27c' : F.ceil;
  if (more) opening(B, q, W, F, S, holeFrom(o, U.n + 1), 0, wd, D, 3);
  else { B.tint(C); q([0, H, -D], [wd, H, -D], [wd, H, 0], [0, H, 0], [0, -1, 0], [0, 0, wd / 4, D / 4], L.paint); if (F.beams) for (let z = 0.5; z < D - 0.2; z += 0.7) W.box(0.05, H - 0.16, -z - 0.06, wd - 0.05, H - 0.004, -z + 0.06); }
  const face = partitions(B, R, H, F.wall);
  face(0.1, 0, 0.1, -D, 0, H); face(wd - 0.1, -D, wd - 0.1, 0, 0, H); face(0.1, -D + 0.05, wd - 0.1, -D + 0.05, 0, H);
  let x = wd; const z = -T;
  for (const [a, b, y0, y1] of [...R.wins].reverse()) {
    face(x, z, b, z, 0, H); face(b, z, a, z, 0, y0); face(b, z, a, z, y1, H); x = a; B.tint(F.wall);
    q([a, y0, 0.02], [a, y0, z], [a, y1, z], [a, y1, 0.02], [1, 0, 0], [0, 0, 0.1, 0.5], L.paint); q([b, y0, z], [b, y0, 0.02], [b, y1, 0.02], [b, y1, z], [-1, 0, 0], [0, 0, 0.1, 0.5], L.paint);
    q([a, y1, 0.02], [a, y1, z], [b, y1, z], [b, y1, 0.02], [0, -1, 0], [0, 0, 0.5, 0.1], L.paint); q([a, y0, z], [a, y0, 0.02], [b, y0, 0.02], [b, y0, z], [0, 1, 0], [0, 0, 0.5, 0.1], L.paint);
    const m = (a + b) / 2, bar = (p, r, c, d) => W.box(p, c, -0.13, r, d, -0.08); bar(a, a + 0.06, y0, y1); bar(b - 0.06, b, y0, y1); bar(m - 0.04, m + 0.04, y0, y1); bar(a, b, y0, y0 + 0.07); bar(a, b, y1 - 0.06, y1);
    G.quad([a, y0, -0.1], [b, y0, -0.1], [b, y1, -0.1], [a, y1, -0.1], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
  face(x, z, 0, z, 0, H);
  jambs(W, R);
  const pts = lampsOf(R, wd, D, 0); bulbs(Z, W, pts, more ? 3 - SLAB : H - 0.02);
  return { main: B.geometry(), frame: geo(W), steps: geo(E), glass: R.wins.length ? geo(G) : null, lamps: geo(Z), pts };
}
