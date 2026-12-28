// The inside of every house of the towns that has neither a shop nor a hall of flats: homes with their kitchen, their bath and their
// bedrooms, and their floors above up a stair; sheds and barns, workshops, and what is for the public. A house's plan is all that is known of
// it (src/city.js): here, where its door goes and the largest room that fits behind it (homeOf), how it is divided and what is in it, all of
// it things anyone can make (homeRoom, homeUp), and what one runs into there. No THREE: how they are drawn, three/homes3d.js; who is in,
// and the door, cityshops.js. A room's own metres: s along its front from the left as it is seen from the street, q in from it.
import { lookOf, GROUND, HOME, L, meet } from './citylook.js';
import { ihash } from './util.js';
import { solidsOf, hull } from './world/fit.js';

const DEEP = 10, WIDE = 12, LEAST = 1.5, BACK = 0.25, STRIP = 0.25, LOWER = 2.2, UPPER = 0.75;   // m: the largest a room is and the least; the wall behind it; how fine its front is looked at; how far its floor may be under the house's, and over it
const PI = Math.PI, OUT = 0, RIGHT = PI / 2, LEFT = -PI / 2, IN = PI;   // (which way a thing faces)
// The holes of the pictures of the fronts (city3d.js), in parts of the bay and of its height: windows, [from, to, foot, lintel]
export const WINDOW = { [L.grille]: [36 / 128, 92 / 128, 34 / 128, 88 / 128], [L.vwin]: [40 / 128, 88 / 128, 44 / 128, 92 / 128], [L.pwin]: [40 / 128, 88 / 128, 44 / 128, 92 / 128], [L.mwin]: [40 / 128, 88 / 128, 44 / 128, 92 / 128] };
// Doors: [their width in parts of the bay, their height in parts of the ground floor's]
export const DOOR = { [L.door]: [52 / 128, 110 / 128], [L.vdoor]: [52 / 128, 96 / 128], [L.barn]: [84 / 128, 104 / 128], [L.gate]: [84 / 128, 104 / 128], [L.mdoor]: [52 / 128, 96 / 128] };
for (let i = 0; i < 5; i++) DOOR[L.pdoor + i] = DOOR[L.mdoor];   // (the street doors of the real fronts, in their colours)

// ---------- where it goes ----------
// How far in from a wall of a part it is clear, strip by strip of its length
function skyline(rings, x, y, ux, uy, vx, vy, l, n) {
  const D = new Float32Array(n).fill(DEEP + BACK), w = l / n;
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    let as = (r[j] - x) * ux + (r[j + 1] - y) * uy, aq = (r[j] - x) * vx + (r[j + 1] - y) * vy, bs = (r[i] - x) * ux + (r[i + 1] - y) * uy, bq = (r[i] - x) * vx + (r[i + 1] - y) * vy;
    if (Math.max(aq, bq) < 0.3 || Math.min(aq, bq) > DEEP + BACK) continue;
    if (as > bs) { [as, bs] = [bs, as]; [aq, bq] = [bq, aq]; }
    for (let k = Math.max(0, Math.floor(as / w - 0.1)); k < n && k * w < bs; k++) {
      const s0 = Math.max(as, k * w + 0.03), s1 = Math.min(bs, (k + 1) * w - 0.03);
      if (s1 < s0) continue;
      const q = s => (bs - as < 1e-6 ? Math.min(aq, bq) : aq + (bq - aq) * (s - as) / (bs - as)), a = q(s0), b = q(s1);
      if (Math.max(a, b) > 0.3) D[k] = Math.min(D[k], Math.max(0, Math.min(a, b)));
    }
  }
  return D;
}
// What a house is for, by its use and the room there is
function typeOf(h, w, d) {
  if (h.use === 1) return 'workshop';
  if (h.use === 2) return 'barn';
  if (h.use >= 4) return 'public';
  const top = h.parts.reduce((m, p) => Math.max(m, p.up), 0);
  return top < 2 && (w < 2.7 || d < 3 || w * d < 15) ? 'shed' : 'home';
}
// The home of a house, as one more of its shops (citylook.js shopsOf): { …, home: what it is, i0, i1 (its room, along the front drawn, 0 to w),
// hole: [from, to, its height], layers (the picture of each bay) }, or null if there is no room for a door
export function homeOf(h, ground, n, hard = false) {
  const K = lookOf(h), bay = K.st === 'plant' ? 4.2 : K.bay, lay = doorLayer(h, K);
  let best = null, street = false; const least = hard ? 1 : LEAST;
  for (let kind = 0; kind < 2 && !(kind && street); kind++) h.parts.forEach((p, pi) => p.walls.forEach(([from, k, ax, ay, bx, by], wi) => {
    if (from || k !== kind) return;
    const l = Math.hypot(bx - ax, by - ay);
    if (l < 1.3) return;
    const ux = (ax - bx) / l, uy = (ay - by) / l, vx = -(by - ay) / l, vy = (bx - ax) / l, nb = Math.max(1, Math.round(l / bay)), s = l / nb, N = Math.max(4, Math.round(l / STRIP)), w = l / N;
    const D = skyline(p.rings, bx, by, ux, uy, vx, vy, l, N), dw = Math.min(DOOR[lay][0] * s, lay === L.barn || lay === L.gate ? 2.9 : 1.25, l - 0.3), every = Math.max(1, Math.floor(nb / 8));
    for (let b = 0; b < nb; b += every) {
      if (h.shops.some(o => o.part === pi && o.wall === wi && b >= o.b0 && b < o.b0 + o.bays)) continue;
      const c = (b + 0.5) * s, k0 = Math.max(0, Math.floor((c - dw / 2 - 0.1) / w)), k1 = Math.min(N - 1, Math.floor((c + dw / 2 + 0.1) / w - 1e-6));
      let d = Infinity; for (let i = k0; i <= k1; i++) d = Math.min(d, D[i]);
      if (d < least + BACK) continue;
      const g = ground(bx + ux * c - vx * 0.4, by + uy * c - vy * 0.4);
      if (g < h.y - (hard ? 5 : LOWER) || g > h.y + (hard ? 2 : UPPER)) continue;
      // (wider and wider, to the side it is deeper; the best of all of them)
      let i = k0, j = k1, v = 0, B = null;
      for (;;) {
        const a = (Math.min((j - i + 1) * w, WIDE)) * (d - BACK);
        if (a > v + 0.3) { v = a; B = [i * w, (j + 1) * w, d - BACK]; }
        const dl = i > 0 ? D[i - 1] : 0, dr = j < N - 1 ? D[j + 1] : 0;
        if (Math.max(dl, dr) < least + BACK || (j - i + 1) * w > WIDE) break;
        if (dl >= dr) { d = Math.min(d, dl); i--; } else { d = Math.min(d, dr); j++; }
      }
      const score = Math.min(v, 90) * (1 - Math.abs(g - h.y) * 0.15);
      if (best && score <= best.score) continue;
      const [e0, e1, d1] = B, f0 = Math.min(b, Math.floor(e0 / s + 0.02)), f1 = Math.max(b, Math.ceil(e1 / s - 0.02) - 1);
      // (the bays of its front that are drawn anew: those with some of the room behind, and no shop's)
      let b0 = b, b1 = b; const free = q => !h.shops.some(o => o.part === pi && o.wall === wi && q >= o.b0 && q < o.b0 + o.bays);
      while (b0 > f0 && free(b0 - 1)) b0--; while (b1 < f1 && free(b1 + 1)) b1++;
      const x0 = b0 * s, o = { n, kind: HOME, part: pi, wall: wi, b0, bays: b1 - b0 + 1, at: b - b0, bay: s, x: bx + ux * x0, y: by + uy * x0, ux, uy, vx, vy, w: (b1 - b0 + 1) * s, d: d1, f: 0, top: h.y + GROUND, h, up: p.up, i0: Math.max(0, e0 - x0), i1: Math.min((b1 - b0 + 1) * s, e1 - x0), score, g, c: c - x0, dw };
      if (h.shops.some(z => meet(o, z))) continue;
      best = o; if (!kind && o.i1 - o.i0 > 2) street = true;
    }
  }));
  if (!best) return hard || h.shops.length ? null : homeOf(h, ground, n, true);   // (once more, taking whatever there is: a tiny one, or one on a steep slope)
  const o = best, W = o.i1 - o.i0;
  o.home = typeOf(h, W, o.d); o.street = street;
  for (const e of [-0.5, -0.25, 0, 0.25, 0.5]) for (const q of [-0.45, -0.05]) o.f = Math.max(o.f, ground(o.x + ux2(o, o.c + e * o.dw, q), o.y + uy2(o, o.c + e * o.dw, q)) + 0.04);
  o.f = Math.min(o.f, h.y + UPPER + 0.2);
  const top = Math.min(o.top - o.f - 0.25, Math.max(1.95, DOOR[lay][1] * (o.top - o.f)));
  o.hole = [o.c - o.dw / 2, o.c + o.dw / 2, top];
  o.layers = Array.from({ length: o.bays }, (_, e) => (e === o.at ? lay : besideLayer(h, K, o.wall, o.b0 + e)));
  o.zones = [[o.i0, o.i1, 0, o.d, o.top - o.f]];
  return o;
}
const ux2 = (o, s, q) => o.ux * s + o.vx * q, uy2 = (o, s, q) => o.uy * s + o.vy * q;
function doorLayer(h, K) { return K.real ? K.real.door : K.st === 'plant' ? (K.low === L.sheet || K.low === undefined ? L.gate : L.barn) : K.st === 'vera' ? L.vdoor : L.door; }
// What there is on the ground floor of a house beside its door: a window, a garage's door or bare wall
export function besideLayer(h, K, wall, b) {
  if (K.st === 'plant') return K.low ?? L.sheet;
  const r = ihash(K.seed, wall * 64 + b, 12), R = K.real;
  if (R) return R.arcade ? L.arch : R.garage && r < 0.4 ? R.garage : r < 0.78 ? (R.stone ? L.mwin : L.pwin) : R.stone ? L.masonry : L.wall;
  if (K.st === 'vera') return r < 0.62 ? L.vwin : L.vbare;
  return r < 0.2 && h.year > 1960 ? L.garage : r < 0.85 ? L.grille : L.wall;
}
// The windows of its front that open onto the room: [[from, to, foot, lintel]…], m
export function homeWindows(o) {
  if (o.wins) return o.wins;
  const H = o.top - o.f, L2 = [];
  o.layers.forEach((l, e) => { const W = WINDOW[l]; if (!W) return; const a = (e + W[0]) * o.bay, b = (e + W[1]) * o.bay; if (a > o.i0 + 0.15 && b < o.i1 - 0.15) L2.push([a, b, W[2] * H, W[3] * H]); });
  return (o.wins = L2);
}

// ---------- what is in it ----------
const boxes = new Map();
const boxOf = id => { let b = boxes.get(id); if (!b) { b = hull(solidsOf(id)); if (!isFinite(b[0])) b = [-0.45, 0, -0.45, 0.45, 0.5, 0.45]; if (boxes.size < 400) boxes.set(id, b); } return b; };
const FLAT = id => id.startsWith('alfombra'), HUNG = id => id.startsWith('cuadro_');
// A floor being furnished: what is put takes its place, and nothing goes on top of another, across a wall, or in the way of a door
class Plan {
  constructor(W, D, seed) { this.W = W; this.D = D; this.seed = seed; this.k = 0; this.items = []; this.seats = []; this.walls = []; this.ways = []; this.full = []; }
  r(n = 1) { return ihash(this.seed, ++this.k, 77) * n; }
  keep(s0, q0, s1, q1) { this.full.push([s0, q0, s1, q1]); }
  // A wall from a to b, along s or along q, with a way through from o0 to o1
  wall(s0, q0, s1, q1, o0, o1) {
    const along = s0 === s1, seg = (a, b) => { if (b - a > 0.05) { const w = along ? [s0, a, s0, b] : [a, q0, b, q0]; this.walls.push(w); this.keep(w[0] - 0.07, w[1] - 0.07, w[2] + 0.07, w[3] + 0.07); } };
    if (o0 === undefined) { along ? seg(q0, q1) : seg(s0, s1); return; }
    if (along) { seg(q0, o0); seg(o1, q1); this.ways.push([s0, o0, s0, o1]); this.keep(s0 - 0.75, o0, s0 + 0.75, o1); } else { seg(s0, o0); seg(o1, s1); this.ways.push([o0, q0, o1, q0]); this.keep(o0, q0 - 0.75, o1, q0 + 0.75); }
  }
  // A thing with the middle of what it takes up at (s, q), turned a; false if there is no room for it
  put(id, s, q, a = OUT, { free = false, seat = false, gap = 0 } = {}) {
    const b = boxOf(id), cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, c = Math.round(Math.cos(a)), n = Math.round(Math.sin(a)), hs = ((b[3] - b[0]) * Math.abs(c) + (b[5] - b[2]) * Math.abs(n)) / 2, hq = ((b[5] - b[2]) * Math.abs(c) + (b[3] - b[0]) * Math.abs(n)) / 2;
    if (!free) {
      if (s - hs < 0.1 || s + hs > this.W - 0.1 || q - hq < 0.22 || q + hq > this.D - 0.06) return false;
      for (const [x0, y0, x1, y1] of this.full) if (s + hs + gap > x0 && s - hs - gap < x1 && q + hq + gap > y0 && q - hq - gap < y1) return false;
      this.keep(s - hs, q - hq, s + hs, q + hq);
    }
    const it = { id, s: s - cx * c - cz * n, q: q - (cx * n - cz * c), a, m: s, k: [cx, cz, q], box: [s - hs, q - hq, s + hs, q + hq] }; this.items.push(it); if (seat) this.seats.push(it);
    return it;
  }
  // With its back to a wall of the room R (b: the back one, l, r, f: the front), the first place there is for it from one end
  lean(R, side, id, o = {}) {
    const [s0, q0, s1, q1] = R, b = boxOf(id), w = b[3] - b[0], d = b[5] - b[2], a = side === 'b' ? OUT : side === 'l' ? RIGHT : side === 'r' ? LEFT : IN, along = side === 'b' || side === 'f', from = (along ? s0 : q0) + (along ? 0.13 : q0 ? 0.13 : 0.25) + w / 2, to = (along ? s1 : q1) - 0.13 - w / 2, step = 0.12;
    const place = t => side === 'b' ? [t, q1 - 0.13 - d / 2] : side === 'f' ? [t, q0 + (q0 ? 0.13 : 0.24) + d / 2] : side === 'l' ? [s0 + 0.13 + d / 2, t] : [s1 - 0.13 - d / 2, t];
    for (let t = o.end ? to : from; o.end ? t >= from - 1e-6 : t <= to + 1e-6; t += o.end ? -step : step) { const [s, q] = place(t), it = this.put(id, s, q, a, o); if (it) return it; }
    return false;
  }
  any(R, sides, id, o) { for (const s of sides) { const it = this.lean(R, s, id, o); if (it) return it; } return false; }
  hang(R, id) {
    for (const side of ['l', 'r']) for (let q = R[1] + 1; q < R[3] - 0.5; q += 0.7) {
      const s = side === 'l' ? R[0] : R[2];
      if (this.full.some(([x0, y0, x1, y1]) => s + 0.12 > x0 && s - 0.12 < x1 && q + 0.45 > y0 && q - 0.45 < y1 && x1 - x0 > 0.3)) continue;
      this.items.push({ id, s: side === 'l' ? s + 0.1 : s - 0.1, q, a: side === 'l' ? RIGHT : LEFT }); this.keep(s - 0.1, q - 0.45, s + 0.1, q + 0.45); return true;
    }
    return false;
  }
  // A table with its chairs round it, as near the middle of the room as there is room for it
  table(R, id, chairs = 4) {
    const b = boxOf(id), w = (b[3] - b[0]) / 2, d = (b[5] - b[2]) / 2, L2 = [];
    for (let s = R[0] + w + 0.75; s <= R[2] - w - 0.6; s += 0.3) for (let q = R[1] + d + 0.85; q <= R[3] - d - 0.75; q += 0.3) L2.push([Math.hypot(s - (R[0] + R[2]) / 2, q - (R[1] + R[3]) / 2), s, q]);
    L2.sort((x, y) => x[0] - y[0]);
    for (const [, s, q] of L2) {
      const it = this.put(id, s, q, OUT, { gap: 0.55 });
      if (!it) continue;
      const X = w > 0.7 ? [-w / 2, w / 2] : [0], at = [...X.map(x => [x, d + 0.18, OUT]), ...X.map(x => [x, -d - 0.18, IN])];
      for (const [x, y, a] of at.slice(0, chairs)) this.put('silla', s + x, q + y, a, { free: true, seat: true });
      this.keep(s - w, q - d - 0.4, s + w, q + d + 0.4);
      return it;
    }
    return false;
  }
  // Every place one has to get to can be got to from (s, q): what stands in the way, by the shortest way there is, is taken out. By squares
  // of a hand; goals: [[s, q]…]
  clear(s, q, goals, times = 8) {
    const S = 0.1, w = Math.ceil(this.W / S), d = Math.ceil(this.D / S), R = 0.34, B = new Int16Array(w * d);   // (0 free, -1 a wall, n the thing n - 1)
    const fill = ([a, b, c, e], v) => { for (let j = Math.max(0, Math.ceil((b - R) / S)); j <= Math.min(d - 1, Math.floor((e + R) / S)); j++) for (let i = Math.max(0, Math.ceil((a - R) / S)); i <= Math.min(w - 1, Math.floor((c + R) / S)); i++) if (B[j * w + i] !== -1) B[j * w + i] = v; };
    this.items.forEach((it, i) => { if (it.box && !FLAT(it.id)) fill(it.box, it.fixed ? -1 : i + 1); });
    for (const x of [[-1, 0, 0.1, this.D], [this.W - 0.1, 0, this.W + 1, this.D], [0, this.D - 0.05, this.W, this.D + 1], ...(this.solid || [])]) fill(x, -1);
    for (const [a, b, c, e] of this.walls) fill([a - 0.06, b - 0.06, c + 0.06, e + 0.06], -1);
    const cell = (x, y) => Math.max(0, Math.min(d - 1, Math.round(y / S))) * w + Math.max(0, Math.min(w - 1, Math.round(x / S))), from = new Int32Array(w * d), cost = new Float32Array(w * d), out = new Set();
    // (the ways between rooms are narrow: whatever the squares say, one goes through their middle)
    for (const [a, b, c, e] of this.ways) { const x = (a + c) / 2, y = (b + e) / 2, v = a === c; for (let t = -0.42; t <= 0.42; t += S / 2) { const k = cell(x + (v ? t : 0), y + (v ? 0 : t)); if (B[k] === -1) B[k] = 0; } }
    for (const g of goals) {
      from.fill(-1); cost.fill(1e9); const z = cell(...g), a = cell(s, q); cost[a] = 0; from[a] = a; if (B[z] === -1) B[z] = 0;
      let L = [a], next = [];
      while ((L.length || next.length) && cost[z] > 1e8) {   // (first all that is free, then through one thing, through two…)
        if (!L.length) { L = next; next = []; }
        const now = []; for (const k of L) { const i = k % w, j = (k - i) / w; for (const [x, y] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) { if (x < 0 || y < 0 || x >= w || y >= d) continue; const e = y * w + x, v = B[e]; if (v === -1 || from[e] >= 0) continue; const free = v === 0 || out.has(v) || v === B[k]; from[e] = k; cost[e] = cost[k] + (free ? 0 : 1); (free ? now : next).push(e); } }
        L = now;
      }
      for (let k = z; from[k] >= 0 && k !== a; k = from[k]) if (B[k] > 0) out.add(B[k]);
      if (B[a] > 0) out.add(B[a]);
    }
    if (out.size) { const gone = new Set([...out].map(i => this.items[i - 1])); this.items = this.items.filter(i => !gone.has(i)); this.seats = this.seats.filter(i => !gone.has(i)); if (times) this.clear(s, q, goals, times - 1); }   // (again: behind one there may be another)
  }
  // (its picture in the glass: all of it from right to left)
  mirror() {
    const W = this.W, m = q => { q.a = -q.a; if (!q.k) { q.s = W - q.s; return; } const c = Math.round(Math.cos(q.a)), n = Math.round(Math.sin(q.a)); q.m = W - q.m; q.s = q.m - q.k[0] * c - q.k[1] * n; q.q = q.k[2] - q.k[0] * n + q.k[1] * c; };
    for (const it of new Set([...this.items, ...this.seats])) m(it);
    for (const k of ['walls', 'ways', 'full']) this[k] = this[k].map(([a, b, c, d]) => [W - c, b, W - a, d]);
    for (const k of ['foot', 'land', 'stand']) if (this[k]) { const v = this[k]; this[k] = [W - v[0], ...v.slice(1)]; }
  }
}
// The stair, a real one: a flight that one walks up, along the left wall to the back or along the back one, its top a landing's length (T) from
// the wall it goes to; those of the floors over it, one on top of another. { s, q (the middle of its foot), ds, dq (which way it goes), L (how long),
// w (how wide), T }; null: no room for one
function flightIn(W, D) {
  const along = (n, T) => Math.min(3, n - T - 0.85);
  if (D >= 5 && W >= 2.7) { const L = along(D, 1); return { s: 0.6, q: D - 1 - L, ds: 0, dq: 1, L, w: 1, T: 1 }; }
  if (W >= 4.3 && D >= 2.7) { const L = along(W, 1); return { s: 1 + L, q: D - 0.6, ds: -1, dq: 0, L, w: 1, T: 1 }; }
  // (a steep one, of a small house)
  const deep = D >= W, n = deep ? D : W, T = 0.78, L = Math.min(2.4, n - T - 0.92), w = 0.72;
  if (L < 1.2 || (deep ? W : D) < 1.5) return null;
  return deep ? { s: 0.1 + w / 2, q: D - T - L, ds: 0, dq: 1, L, w, T } : { s: T + L, q: D - 0.05 - w / 2, ds: -1, dq: 0, L, w, T };
}
// What it takes up from a to b m of its length: [s0, q0, s1, q1]
export const flightBox = (F, a = 0, b = F.L) => { const u = F.s + F.ds * a, v = F.q + F.dq * a, x = F.s + F.ds * b, y = F.q + F.dq * b, m = F.w / 2; return F.dq ? [F.s - m, Math.min(v, y), F.s + m, Math.max(v, y)] : [Math.min(u, x), F.q - m, Math.max(u, x), F.q + m]; };
// Where one gets off it (and where one gets on)
const topOf = F => [F.s + F.ds * (F.L + F.T / 2), F.q + F.dq * (F.L + F.T / 2)], footOf = F => [F.s - F.ds * 0.42, F.q - F.dq * 0.42];
const HEAD = 2.05;   // m of room over one's head on a flight: from there on the floor over it is open
// The height of floor n of a home over its ground floor (that is at its street's: o.f), and how much of the flight that comes up to it is open there
export const riseOf = (o, n) => (n ? o.h.y - o.f + n * 3 : 0);
export const holeFrom = (o, n) => { const H = riseOf(o, n) - riseOf(o, n - 1); return Math.max(0, Math.min(0.6, (H - HEAD) / H)) * o.flight.L; };
// Its flight, as its room is (turned round if it is, and from the left of its front), or null: it is all on the ground
export function flightOf(o) {
  if (o.flight !== undefined) return o.flight;
  const W = o.i1 - o.i0, F = o.up > 1 ? flightIn(W, o.d) : null;
  if (F) { if (o.c - o.i0 > W / 2) { F.s = W - F.s; F.ds = -F.ds; } F.s += o.i0; }
  return (o.flight = F);
}
function kitchen(P, R, side) { for (const id of ['encimera', 'fregadero', 'cocina', 'encimera']) P.any(R, side, id); P.any(R, side, 'alacena'); }
function bath(P, R) { P.any(R, ['b', 'r'], 'inodoro'); P.any(R, ['b', 'r', 'f', 'l'], 'lavabo'); P.any(R, ['r', 'f', 'b'], 'banera'); }
function bedroom(P, R, big) {
  const w = R[2] - R[0], it = (big && w > 2.4 && P.any(R, ['r', 'b', 'l'], 'cama_doble', { gap: 0.05 })) || P.any(R, ['b', 'r', 'l'], 'cama');
  if (it) P.any(R, ['r', 'b', 'l', 'f'], 'mesita');
  P.any(R, ['l', 'f', 'r', 'b'], 'armario'); if (P.r() < 0.6) P.any(R, ['f', 'l', 'r', 'b'], 'comoda');
  P.hang(R, ['cuadro_valle', 'cuadro_flores', 'cuadro_noche', 'cuadro_mar'][Math.floor(P.r(4))]);
}
const RUGS = ['alfombra', 'alfombra_rayas', 'alfombra_trenzada', 'alfombra_rombos'];
function parlour(P, R) {
  P.any(R, ['l', 'r', 'b'], 'sofa', { seat: true }); if (P.r() < 0.7) P.any(R, ['r', 'l', 'f'], 'sillon', { seat: true });
  P.any(R, ['r', 'b', 'l', 'f'], 'estanteria'); if (P.r() < 0.5) P.any(R, ['f', 'r', 'l', 'b'], 'maceta');
  P.hang(R, ['cuadro_valle', 'cuadro_flores', 'cuadro_mar', 'cuadro_noche'][Math.floor(P.r(4))]);
}
// (a flight's foot on a floor: nothing on it, nor where one gets on it)
function climbs(P, F) { const [a, b, c, d] = flightBox(F, -0.75); P.keep(a - 0.06, b - 0.06, c + 0.06, d + 0.06); (P.solid ||= []).push(flightBox(F)); P.foot = footOf(F); }
// The ground floor of a home. (All as if its door were on the left half: turned round after if it is not)
function dwelling(P, c, up) {
  const { W, D } = P, st = up > 1 ? flightIn(W, D) : null;
  P.keep(c - 0.7, 0, c + 0.7, 1.25);
  if (st) climbs(P, st);
  const sm = Math.max(W * 0.54, c + 0.85, W - 4.6), big = W >= 5.8 && D >= 5 && W - sm > 2.1;
  if (big) {
    const qm = D - (D > 8 ? 2.4 : 2);
    P.wall(sm, 0, sm, qm, qm - 1.25, qm - 0.4); P.wall(sm, qm, sm, D, qm + 0.4, qm + 1.25); P.wall(sm, qm, W, qm);
    bath(P, [sm, qm, W, D]);
    if (st && P.r() < 0.75) { parlour(P, [sm, 0, W, qm]); if (P.r() < 0.6) P.table([sm, 0, W, qm], 'mesa', 2); } else bedroom(P, [sm, 0, W, qm], true);
    kitchen(P, [0, 0, sm, D], ['b', 'r', 'l']);
    P.table([0, 0, sm, D], sm > 4 ? 'mesa_grande' : 'mesa'); P.any([0, 0, sm, D], ['l', 'f'], P.r() < 0.5 ? 'comoda' : 'estanteria');
  } else {
    const br = W >= (st ? 3.9 : 3.3) && D >= 4.6 && !st?.ds;
    if (br) { const s0 = W - 1.75, q0 = D - 2.05; P.wall(s0, q0, s0, D, D - 1.5, D - 0.65); P.wall(s0, q0, W, q0); bath(P, [s0, q0, W, D]); }
    const R = [0, 0, W, br ? D - 2.05 : D];
    kitchen(P, R, st ? ['r', 'b', 'l'] : ['b', 'r', 'l']);
    if (!st) P.any([0, 0, W, D], ['l', 'b', 'r'], 'cama');
    P.table(R, W > 4.4 && D > 5.5 ? 'mesa_grande' : 'mesa', W > 3.6 ? 4 : 2); if (P.r() < 0.6) P.any(R, ['l', 'r'], 'sillon', { seat: true });
    P.any(R, ['l', 'r', 'f'], st ? 'alacena' : 'armario');
  }
  if (!P.items.some(i => HUNG(i.id))) P.hang([0, 0, W, D], P.r() < 0.5 ? 'cuadro_valle' : 'cuadro_flores');
}
// Along its walls, one thing after another of those of a list, till there is no more room or there are enough
function stock(P, R, list, n, sides = ['b', 'l', 'r', 'f']) { for (let i = 0, k = Math.floor(P.r(list.length)); i < n; i++) P.any(R, [sides[i % sides.length], ...sides], list[(k + i) % list.length], { end: i % 2 === 1 }); }
function middle(P, id, a = OUT) { for (const [x, y] of [[0.5, 0.5], [0.5, 0.62], [0.4, 0.55], [0.6, 0.55]]) if (P.put(id, P.W * x, P.D * y, a, { gap: 0.7 })) return true; return false; }
function others(P, c, up, home) {
  const { W, D } = P, R = [0, 0, W, D], a = W * D, st = up > 1 ? flightIn(W, D) : null;
  P.keep(c - 0.8, 0, c + 0.8, 1.4);
  if (st) climbs(P, st);
  if (home === 'barn') {
    if (a > 26) middle(P, P.r() < 0.5 ? 'cart' : 'hay_pile', P.r() < 0.5 ? IN : OUT);
    P.any(R, ['b', 'l', 'r'], 'hay_pile'); if (a > 45) P.any(R, ['l', 'r', 'b'], 'hay_pile');
    stock(P, R, ['sack', 'barril', 'goods_crate', 'sack', 'stone_trough', 'wheelbarrow', 'sack', 'goods_crate', 'tool_bench', 'apple_basket'], Math.min(16, 3 + Math.floor(a / 6)));
  } else if (home === 'workshop') {
    P.any(R, ['b', 'l'], 'tool_bench'); P.any(R, ['b', 'l', 'r'], 'tool_bench'); if (a > 30) { P.any(R, ['l', 'r'], 'desk'); middle(P, 'site_pile'); }
    stock(P, R, ['display_shelf', 'goods_crate', 'barril', 'estanteria', 'goods_crate', 'sack', 'yunque', 'wheelbarrow'], Math.min(16, 3 + Math.floor(a / 7)));
  } else if (home === 'public') {
    if (a > 40) { for (let q = 2.4; q < D - 2.6; q += 1.25) for (let s = 1.6; s < W - 1.4; s += 2.4) P.put('pew', s, q, IN, { seat: true, gap: 0.05 }); P.put('desk', W / 2, D - 1.1, OUT); } else { P.any(R, ['b'], 'desk'); P.table(R, 'mesa', 4); }
    stock(P, R, ['estanteria', 'maceta', 'estanteria', 'armario'], 4, ['l', 'r']); P.hang(R, 'cuadro_valle'); P.hang(R, 'cuadro_noche');
  } else stock(P, R, ['tool_bench', 'sack', 'goods_crate', 'barril', 'wheelbarrow', 'estanteria', 'sack', 'apple_basket'], Math.min(9, 2 + Math.floor(a / 2.5)));
}
// (from the room's own metres to those of its front, which starts further to the left)
function shift(P, i0) { if (i0) { for (const it of new Set([...P.items, ...P.seats])) it.s += i0; for (const k of ['walls', 'ways']) P[k] = P[k].map(([a, b, c, d]) => [a + i0, b, c + i0, d]); for (const k of ['foot', 'stand']) if (P[k]) P[k] = [P[k][0] + i0, ...P[k].slice(1)]; } return P; }
// The ground floor, as cityrooms.js roomOf: { items, seats, walls, ways, foot (of its stair), posts: who is at home }
export function homeRoom(o) {
  const W = o.i1 - o.i0, D = o.d, seed = lookOf(o.h).seed + o.part, c = o.c - o.i0, turn = c > W / 2, P = new Plan(W, D, seed), k = turn ? W - c : c;
  if (o.home === 'home') dwelling(P, k, o.up); else others(P, k, o.up, o.home);
  // (who lives there: in the middle of what is left free)
  if ((o.home === 'home' && ihash(seed, 5, 78) < 0.45) || (o.home === 'public' && W * D > 24)) for (const [x, y] of [[0.45, 0.45], [0.35, 0.35], [0.5, 0.6], [0.3, 0.55], [0.62, 0.4]]) { const s = W * x, q = Math.max(1.5, D * y); if (!P.full.some(([a, b, e, d]) => s > a - 0.3 && s < e + 0.3 && q > b - 0.3 && q < d + 0.3)) { P.stand = [s, q]; break; } }
  const mid = w => [(w[0] + w[2]) / 2, (w[1] + w[3]) / 2]; P.clear(k, 0.75, [...P.ways.map(mid), ...(P.foot ? [P.foot] : []), ...(P.stand ? [P.stand] : [])]);
  if (turn) P.mirror();
  shift(P, o.i0);
  const posts = P.stand ? [{ s: P.stand[0], q: P.stand[1], fs: 0, fq: -1, act: 'home', c: [P.stand[0], P.stand[1], 0.2, 0.2] }] : [];
  // (the seats are drawn with the rest)
  return { items: P.items, seats: P.seats, walls: P.walls, ways: P.ways, foot: P.foot || null, posts, post: null };
}
// The floors above: floor n of a home as one of the city's flats (cityflats.js): { x, y… (its left corner), w, d, h, floors, home, n }
export function upperOf(o, n) {
  const top = o.up - 1; if (n < 1 || n > top || !flightOf(o)) return null;
  o.plans ||= []; return (o.plans[n] ||= { x: o.x + o.ux * o.i0, y: o.y + o.uy * o.i0, ux: o.ux, uy: o.uy, vx: o.vx, vy: o.vy, w: o.i1 - o.i0, d: o.d, b0: o.b0, bays: o.bays, bay: o.bay, st: lookOf(o.h).st, h: o.h, floors: top, home: o, n });
}
export function upperRoom(U) {
  const o = U.home, { w: W, d: D, n } = U, seed = lookOf(o.h).seed + o.part + n * 31, c = o.c - o.i0, turn = c > W / 2, P = new Plan(W, D, seed), st = flightIn(W, D), more = n < U.floors, farm = o.home !== 'home';
  flightOf(o); const from = holeFrom(o, n), [h0, h1, h2, h3] = flightBox(st, from, st.L + st.T), [x, y] = topOf(st);
  if (more) climbs(P, st); else (P.solid ||= []).push(flightBox(st, from));
  // (its landing, and the way off it: along the wall it comes to)
  P.keep(h0 - 0.06, h1 - 0.06, h2 + 0.06, h3 + 0.06); P.land = [x, y]; if (st.dq) P.keep(0.1, D - st.T, st.s + st.w / 2 + 0.75, D); else P.keep(0, D - st.w - 0.8, st.T, D);
  const sm = Math.max(W * 0.5, 2.4), big = W >= 5.6 && D >= 5 && W - sm > 2.1, qm = D - (D > 7 ? D * 0.42 : 2.1), ql = Math.min(st.dq ? (more ? st.q - 0.85 : h1 - 0.12) : D - st.w - 0.95, big ? qm - 1.15 : D);
  if (farm) stock(P, [0, 0, W, D], ['sack', 'goods_crate', 'hay_pile', 'barril', 'estanteria', 'apple_basket'], Math.min(12, 3 + Math.floor(W * D / 7)));
  else if (big) {
    P.wall(sm, 0, sm, qm, qm - 1, qm - 0.15); P.wall(sm, qm, sm, D, qm + 0.35, qm + 1.2); P.wall(sm, qm, W, qm);
    if (n % 2) bath(P, [sm, qm, W, D]); else bedroom(P, [sm, qm, W, D], false);
    bedroom(P, [sm, 0, W, qm], true);
    if (ql > 2.5) { P.wall(0, ql, sm, ql, sm - 1.15, sm - 0.3); bedroom(P, [0, 0, sm, ql], P.r() < 0.4); } else P.any([0, 0, sm, D], ['l', 'f'], 'comoda');
  } else if (ql > 2.2) { P.wall(0, ql, W, ql, W - 1.15, W - 0.3); bedroom(P, [0, 0, W, ql], W > 2.9); P.any([1.2, ql, W, D], ['r', 'b'], 'armario'); P.any([1.2, ql, W, D], ['b', 'r'], n % 2 ? 'lavabo' : 'estanteria'); }
  else bedroom(P, [0, 0, W, D], false);
  P.clear(P.land[0], P.land[1], [...P.ways.map(w => [(w[0] + w[2]) / 2, (w[1] + w[3]) / 2]), ...(more ? [P.foot] : [])]);
  if (turn) P.mirror();
  const wins = [], low = U.st === 'old' || U.st === 'modern' || U.st === 'long' || U.st === 'today', hw = low ? 0.55 : U.st === 'vera' ? 0.5 : 0.72;
  for (let b = 0; b < U.bays; b++) { const m = (b + 0.5) * U.bay - o.i0, r = Math.min(hw, U.bay * 0.3); if (m - r > 0.2 && m + r < W - 0.2 && !P.walls.some(([a, q]) => q < 0.1 && Math.abs(a - m) < r + 0.1)) wins.push([m - r, m + r, low ? 0.06 : 0.95, 2.2]); }
  return { items: P.items, seats: P.seats, walls: P.walls, ways: P.ways, wins, land: P.land, more };
}
