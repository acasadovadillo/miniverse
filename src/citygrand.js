// The city's great buildings one walks into (the market, the co-cathedral, the town hall, the Casino Antic, the post office and the
// theatre): their hall as one more of its shops (citylook.js shopsOf, cityshops.js), only larger, with a door of two leaves. Here, where
// each hall is behind the front of its house, what is in it, who attends and what one runs into; how it is drawn, three/citygrand3d.js.
// All of its furniture anyone can build. A hall's own metres, as a shop's: s from its left as it is seen from the street, and q in.
import { L, KINDS, within } from './citylook.js';
import { boxOf, at, yawOf } from './cityrooms.js';
import { placeBoxes, bounds, obb } from './world/fit.js';

const kind = k => KINDS.indexOf(k), LOW = 2.3;
// part, wall: the wall of its house its door is in; b0, bays: the bays of it that are drawn as the hall's own front (its lid); s0: where the
// hall begins along that wall; w, d: its size; hole: [from, to, its height], along the wall; T: how thick its front is; H: its ceiling
export const AXIS = [43.9, 60, 0.5849, 0.8111];   // (the co-cathedral's: its crossing, and which way its length goes)
const HALLS = {
  '-1,0/0': { kind: 'market', part: 0, wall: 2, b0: 8, bays: 2, s0: 1.5, w: 44.9, d: 30, hole: [31.99, 34.99, 2.5], T: 0.65, H: 2.9, layer: L.portal, front: '#efe6d2' },
  '-1,-1/8': { kind: 'town_hall', part: 2, wall: 1, b0: 3, bays: 2, s0: 0.3, w: 22, d: 11.4, hole: [10, 12.6, 2.9], T: 1.05, H: 4.5, layer: L.wall, front: '#eadfc6' },
  '-3,-1/1': { kind: 'casino', part: 0, wall: 7, b0: 1, bays: 2, s0: 0.3, w: 14, d: 10.8, hole: [4.57, 6.47, 2.2], T: 0.3, H: 4, layer: L.wall, front: '#efe2c4' },
  '0,-5/0': { kind: 'post', part: 0, wall: 4, b0: 2, bays: 2, s0: 0.3, w: 17.4, d: 7.1, hole: [9.75, 11.45, 2.35], T: 0.3, H: 4, layer: L.wall, front: '#d8c8a8' },
  '-5,1/0': { kind: 'theatre', part: 4, wall: 2, b0: 1, bays: 2, s0: -4.7, w: 17.4, d: 14.6, hole: [4.3, 6.5, 2.45], T: 0.3, H: 8.3, layer: L.wall, front: '#ead9b8' },
  // (the police station: police.js. In a house of offices of the centre; it is not the real one's place)
  '0,2/10': { kind: 'police', part: 1, wall: 0, b0: 3, bays: 2, s0: 5.7, w: 14, d: 10, hole: [11.9, 13.7, 2.35], T: 0.3, H: 3.4, layer: L.wall, front: '#dfe3e6' },
  // (the car dealer: cardealer.js. In a shop of two floors by the theatre; there is none there really)
  '-5,1/1': { kind: 'dealer', part: 2, wall: 2, b0: 0, bays: 4, s0: 0.2, w: 16, d: 12.4, hole: [7.2, 9.2, 2.45], T: 0.3, H: 3.5, layer: L.wall, front: '#f1f2f1' },
  // (the co-cathedral, on its own axis, which is not that of its walls: its middle, its length and across; NAVE: half the nave, its height)
  // (the parish church of Madrigal de la Vera: one nave of granite with its roof of wood, its tower at the right of its front. Its plan is the
  // real one; its inside, nobody's: what the churches of the Vera are like)
  '1185,1064/4': { kind: 'church', style: 'parish', title: 'city.place.parish', part: 2, wall: 0, b0: 0, bays: 4, s0: 0.35, w: 11.4, d: 19.6, hole: [3.8, 5.8, 2.5], T: 0.9, H: 5.4 },
  '0,1/7': { kind: 'church', axis: AXIS, w: 22.4, d: 56.2, hole: [9.8, 12.6, 4.2], T: 1.62, H: 16.4 },
};
export const WINDOWS = [[0.5, 3.5, 0.18, 2.45], [3.75, 6.75, 0.18, 2.45], [9.25, 12.25, 0.18, 2.45], [12.5, 15.5, 0.18, 2.45]];   // m: the car dealer's shop windows, along its hall and up from its floor
export const CHURCH = { front: 35.6, nave: 5.6, aisle: 10, spring: 12.4, top: 16.4, bays: [[-34, -5.6, 5], [5.6, 12, 1]], apse: 15, wall: 0.8 };   // m, along its axis from its crossing (u)
// The hall of a great house, as a shop: null, none. ground(x, y): the street's height
export function grandOf(h, ground, n) {
  const G = HALLS[h.id];
  if (!G) return null;
  const o = { n, grand: true, kind: kind(G.kind), at: 0, bays: 0, bay: 1, w: G.w, d: G.d, T: G.T, H: G.H, layer: G.layer, front: G.front, h, own: G };
  if (G.axis) {
    const [x, y, ux, uy] = G.axis; Object.assign(o, { part: -1, wall: -1, b0: -1, ux: -uy, uy: ux, vx: ux, vy: uy });
    // (its left as it is seen from the square, to the north)
    o.x = x - ux * CHURCH.front - o.ux * G.w / 2; o.y = y - uy * CHURCH.front - o.uy * G.w / 2; o.hole = G.hole; o.ls = o.hole[0]; o.lw = o.hole[1] - o.hole[0];
  } else {
    const [, , ax, ay, bx, by] = h.parts[G.part].walls[G.wall], l = Math.hypot(bx - ax, by - ay), bay = l / Math.max(1, Math.round(l / h.look.bay));
    Object.assign(o, { part: G.part, wall: G.wall, b0: G.b0, bays: G.bays, bay, ux: (ax - bx) / l, uy: (ay - by) / l, vx: -(by - ay) / l, vy: (bx - ax) / l, lw: G.bays * bay, ls: G.b0 * bay - G.s0 });
    o.x = bx + o.ux * G.s0; o.y = by + o.uy * G.s0; o.hole = [G.hole[0] - G.s0, G.hole[1] - G.s0, G.hole[2]];
  }
  // (its floor: over the ground at its door and inside)
  const m = (o.hole[0] + o.hole[1]) / 2, g = (s, q) => ground(o.x + o.ux * s + o.vx * q, o.y + o.uy * s + o.vy * q);
  o.f = g(m, -0.4); for (const s of [0.1, 0.35, 0.65, 0.9]) for (const q of [0.02, 0.3, 0.6, 0.95]) o.f = Math.max(o.f, Math.min(h.y + 0.12, g(s * o.w, q * o.d) + 0.03)); for (const q of [0.3, 1, 2]) o.f = Math.max(o.f, g(m, q) + 0.03);
  o.top = Math.max(o.f, h.y) + G.H; o.lid = [];
  const P = SHAPE[G.style || G.kind]?.(o, G);
  o.rects = P?.rects || [[0, o.w, 0, o.d]]; o.zones = P?.zones || [[0, o.w, 0, o.d, o.top - o.f]]; o.wells = P?.wells || [];
  return o;
}
// The shape of those that are not one plain room: rects, where its floor is ([s0, s1, q0, q1]…); zones, how high each piece of it is; and the
// market's wells, where its roof is higher
const SHAPE = {
  market(o) {
    const wells = [1, 2, 3].map(i => { const r = o.h.parts[i].rings[0], S = [], Q = []; for (let k = 0; k < r.length; k += 2) { const x = r[k] - o.x, y = r[k + 1] - o.y; S.push(x * o.ux + y * o.uy); Q.push(x * o.vx + y * o.vy); } S.sort((a, b) => a - b); Q.sort((a, b) => a - b); return [S[1] + 0.35, S[2] - 0.35, Math.max(3, Q[1] + 0.35), Math.min(o.d - 1.5, Q[2] - 0.35)]; }).sort((a, b) => a[0] - b[0]);
    // (its low ceiling, between the wells and before and behind each: no zone over another, for the camera)
    const zones = []; let s = 0;
    for (const [a, b, c, d] of wells) { zones.push([s, a, 0, o.d, o.H], [a, b, 0, c, o.H], [a, b, d, o.d, o.H], [a, b, c, d, 5.8]); s = b; }
    zones.push([s, o.w, 0, o.d, o.H]);
    return { wells, zones: zones.filter(([a, b, c, d]) => b - a > 0.05 && d - c > 0.05) };
  },
  // (the foyer behind its front, and across it the house, with the stage at its right)
  theatre: () => ({ rects: [[4.9, 15.1, 0, 7.5], [0, 17.4, 7.5, 14.6]], zones: [[4.9, 15.1, 0, 7.4, 3.5], [0, 17.4, 7.4, 14.6, 8.3]] }),
  // (under the choir, beside the foot of the tower, and the nave)
  parish: o => ({ rects: [[0, 7, 0, 5.3], [0, o.w, 5.3, o.d]], zones: [[0, 7, 0, 5.3, 3.6], [0, o.w, 5.3, o.d, 5.4]] }),
  church: o => ({ rects: [[0, o.w, 0, 47.6], [5.6, 16.8, 47.6, o.d]], zones: [] }),
};
export const inRects = (o, s, q, m = 0) => o.rects.some(([a, b, c, d]) => s >= a + m && s <= b - m && q >= c + m && q <= d - (d < o.d ? 0 : m));
// Is all of a hall within its house? (for the tests: how many of its corners are not)
export function outOf(o) { let n = 0; for (const [a, b, c, d] of o.rects) for (const s of [a + 0.1, (a + b) / 2, b - 0.1]) for (const q of [Math.max(c, 1.2), (c + d) / 2, d - 0.1]) { const x = o.x + o.ux * s + o.vx * q, y = o.y + o.uy * s + o.vy * q; if (!o.h.parts.some(p => within(p.rings, x, y))) n++; } return n; }

// ---------- what is in each ----------
const OUT = 0, IN = Math.PI, RIGHT = Math.PI / 2, LEFT = -Math.PI / 2;
const FACE = a => [Math.round(Math.sin(a)), Math.round(-Math.cos(a))];   // (which way it looks, in s and q)
class Plan {
  constructor(o) { this.o = o; this.items = []; this.seats = []; this.posts = []; this.walls = []; this.cols = []; this.spots = []; this.lights = []; }
  // A thing with the middle of what it takes up at (s, q); y: up from the floor (what hangs); free: one walks through it
  put(id, s, q, a = OUT, x = {}) { const b = boxOf(id), cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, c = Math.cos(a), n = Math.sin(a), it = { id, s: s - cx * c - cz * n, q: q - (cx * n - cz * c), a, ...x }; this.items.push(it); return it; }
  seat(id, s, q, a) { const it = this.put(id, s, q, a); this.seats.push(it); return it; }
  row(id, s, q, a, n, gap = 0.02) { const b = boxOf(id), w = b[3] - b[0] + gap, [fs, fq] = FACE(a); for (let i = 0; i < n; i++) { const t = (i - (n - 1) / 2) * w; this.put(id, s + t * Math.abs(fq), q + t * Math.abs(fs), a); } return n * w / 2; }
  // Who attends behind the counter at (s, q), which looks to a and reaches hw to each side: they stand back from it
  post(s, q, a, hw, x) { const [fs, fq] = FACE(a), k = x.back || 0.85; this.posts.push({ s: s - fs * k, q: q - fq * k, fs, fq, c: [s, q, fq ? hw : 0.4, fq ? 0.4 : hw], ...x }); }
  table(s, q, along = false) { this.put('mesa', s, q); for (const k of [-1, 1]) if (along) this.seat('silla', s, q + k * 0.72, k < 0 ? IN : OUT); else this.seat('silla', s + k * 0.8, q, k < 0 ? RIGHT : LEFT); }
  hang(s, q, h) { this.put('candelabro', s, q, 0, { y: h - 2.8, free: true }); }
  picture(id, s, q, a, y = 0.35) { this.items.push({ id, s, q, a, y, free: true }); }
}
const STALLS = ['city_fruit', 'city_fish', 'city_meat', 'city_cheese', 'city_bakery', 'city_spices', 'city_fruit', 'city_fish', 'city_flowers', 'city_meat', 'city_cellar'];
const FILL = {
  market(P, o) {
    const door = (o.hole[0] + o.hole[1]) / 2;
    let k = 0;
    // (under each well, two rows of stalls back to back, and who sells between them)
    for (const [a, b, c, d] of o.wells) {
      const m = (a + b) / 2, n = 5, step = (d - c - 2.4) / n;
      for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const s = m + e * 2.2, q = c + 1.2 + (i + 0.5) * step, r = e > 0 ? RIGHT : LEFT; if (Math.abs(s - door) < 1.2 && q < 4) continue; P.put('market_stall', s, q, r); P.put(k % 3 ? 'goods_crate' : 'apple_basket', s, q + 1.45, r); P.post(s, q, r, 0.95, { shop: STALLS[k++ % STALLS.length] }); }
      for (const s of [a, b]) for (let i = 0; i <= 3; i++) P.cols.push([s, c + (d - c) * i / 3, 0.17]);
      for (let i = 0; i < 2; i++) P.lights.push([m, 5.2, c + (d - c) * (i + 0.5) / 2, 18, 11]);
    }
    // (against the back wall, what is kept; and a bar in a corner)
    P.row('display_shelf', o.w * 0.35, o.d - 0.4, OUT, 9); P.row('barril', o.w * 0.58, o.d - 0.55, OUT, 4, 0.1);
    { const s = o.w - 5, q = 4.4, n = 5, hw = P.row('barra', s, q, IN, n); P.put('display_shelf', s - 0.8, 1.15, IN); P.put('jar_shelf', s + 0.8, 1.15, IN); P.post(s, q, IN, hw, { shop: 'city_cafe' }); for (let i = 0; i < n; i += 2) P.seat('taburete', s + (i - 2) * 1.02, q + 0.7, OUT); }
    for (const s of [2.4, 5.6]) P.table(s, 3, false);
  },
  town_hall(P, o) {
    const m = (o.hole[0] + o.hole[1]) / 2, H = o.H;
    for (const s of [m - 7.2, m - 3, m + 3, m + 7.2]) P.cols.push([s, 4.6, 0.3]);
    for (const [s, x] of [[m - 4.4, { act: 'registry' }], [m + 4.4, { act: 'plan' }]]) { P.row('desk', s, 8.7, OUT, 1); P.post(s, 8.7, OUT, 1, x); P.put('estanteria', s - 0.6, 11.1, OUT); P.put('estanteria', s + 0.6, 11.1, OUT); }
    P.seat('pew', 1.1, 5, RIGHT); P.seat('pew', 1.1, 8, RIGHT); P.seat('pew', o.w - 1.1, 5, LEFT); P.seat('pew', o.w - 1.1, 8, LEFT);
    for (const s of [0.7, o.w - 0.7, m - 2.1, m + 2.1]) P.put('maceta', s, s === 0.7 || s === o.w - 0.7 ? 1.7 : 10.8);
    for (const [i, id] of ['cuadro_valle', 'cuadro_mar'].entries()) { P.picture(id, 0.12, 6.5 + i * 3, RIGHT, 0.6); P.picture(id, o.w - 0.12, 6.5 + i * 3, LEFT, 0.6); }
    for (const s of [m - 5.1, m, m + 5.1]) P.hang(s, 6.4, H);
    P.lights.push([m - 5.5, 3.8, 6, 12, 4.4], [m + 5.5, 3.8, 6, 12, 4.4]);
  },
  casino(P, o) {
    const W = o.w, D = o.d, n = 6, hw = P.row('barra', W - 1.5, 6.2, LEFT, n);
    P.row('display_shelf', W - 0.35, 6.2, LEFT, 5); P.post(W - 1.5, 6.2, LEFT, hw, { shop: 'city_cafe', back: 0.65 });
    for (let i = 0; i < n; i += 2) P.seat('taburete', W - 2.2, 6.2 + (i - (n - 1) / 2) * 1.02, RIGHT);
    for (const [s, q] of [[2, 3], [2, 6], [6.6, 3.6], [6.6, 6.6]]) P.table(s, q, s > 3);
    for (const [s, q] of [[3.2, D - 1.7], [7.6, D - 1.7]]) { P.put('game_table', s, q); P.seat('silla', s - 0.85, q, RIGHT); P.seat('silla', s + 0.85, q, LEFT); }
    P.seat('sillon', 1, D - 0.9, OUT); P.seat('sillon', 5.4, D - 0.7, OUT); P.put('maceta', 0.5, 0.8); P.put('maceta', W - 0.6, 0.8);
    for (const [i, id] of ['cuadro_noche', 'cuadro_flores', 'cuadro_valle'].entries()) P.picture(id, 0.12, 2.6 + i * 2.8, RIGHT, 0.5);
    for (const [s, q] of [[4.2, 4], [9.4, 4], [6.4, 8.2]]) P.hang(s, q, o.H);
    P.lights.push([W * 0.3, 3.4, D / 2, 10, 4], [W * 0.75, 3.4, D / 2, 10, 4]);
  },
  post(P, o) {
    const W = o.w, m = (o.hole[0] + o.hole[1]) / 2;
    for (const [s, x] of [[4.4, { shop: 'city_post' }], [m, { act: 'mail' }], [m + 5, { shop: 'city_books' }]]) { const hw = P.row('shop_counter', Math.min(W - 2.1, s), 4.6, OUT, 2); P.post(Math.min(W - 2.1, s), 4.6, OUT, hw, x); }
    P.row('display_shelf', W / 2, o.d - 0.4, OUT, 13);
    for (const s of [2, 3.4, 14.6]) P.put('goods_crate', s, 6.1);
    P.seat('pew', 1.1, 2.4, RIGHT); P.put('desk', W - 2.4, 0.85, IN); P.put('maceta', W - 0.6, 0.9); P.put('maceta', 0.6, 0.9);
    P.lights.push([W * 0.28, 3.4, 3, 10, 4], [W * 0.75, 3.4, 3, 10, 4]);
  },
  // (the counter, a desk behind it, and at the back at the right the cell behind its bars: iron_bars and cell_door, pieces.js)
  police(P, o) {
    const W = o.w, D = o.d, m = (o.hole[0] + o.hole[1]) / 2, hw = P.row('shop_counter', m, 4.4, OUT, 3);
    P.post(m, 4.4, OUT, hw, { act: 'police' }); P.put('desk', 2.6, 7.2, OUT); P.post(2.6, 7.2, OUT, 0.9, { act: 'police' });
    P.row('estanteria', 5.6, D - 0.4, OUT, 4); P.put('goods_crate', 1, D - 0.8);
    P.seat('pew', 1.1, 2.6, RIGHT); P.seat('pew', W - 1.1, 2.6, LEFT); P.put('maceta', 0.6, 0.8); P.put('maceta', W - 0.6, 0.8);
    P.put('pew', 11.6, D - 0.6, OUT); P.walls.push([9.2, 6.6, W, 6.6], [9.2, 6.6, 9.2, D]);
    P.lights.push([W * 0.3, 3, 3, 10, 4], [W * 0.72, 3, 5.4, 11, 4]);
  },
  // (four cars on show, each on its platform, two by the windows and two behind; and the desk between them)
  dealer(P, o) {
    const W = o.w, m = (o.hole[0] + o.hole[1]) / 2;
    P.cars = [['supercar', W - 2.75, 3.4, -0.42, 13], ['coupe', 2.75, 3.4, 0.42, 12], ['st_suv', W - 2.75, 9.05, -0.42, 5], ['hatch', 2.75, 9.05, 0.42, 15]].map(([kind, s, q, a, col]) => ({ kind, s, q, a, col }));
    for (const C of P.cars) { const c = Math.cos(C.a), n = Math.sin(C.a); for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { const x = i - 1, z = j - 2; P.put('show_platform', C.s + x * c + z * n, C.q + x * n - z * c, C.a, { free: true }); } P.spots.push({ act: 'car', car: C.kind, s: C.s, q: C.q, hs: 1.5, hq: 2.2, y1: 1.75 }); }
    P.put('desk', m, 8.8, OUT); P.post(m, 8.8, OUT, 0.9, { act: 'cars' }); P.seat('silla', m - 0.5, 7.9, IN); P.seat('silla', m + 0.5, 7.9, IN);
    P.seat('sofa', m, o.d - 0.6, OUT); P.put('maceta', m - 1.5, o.d - 0.5); P.put('maceta', m + 1.5, o.d - 0.5); P.put('maceta', m - 1.6, 0.75); P.put('maceta', m + 1.6, 0.75);
    P.lights.push([W * 0.24, 3.1, 4.5, 11, 5], [W * 0.76, 3.1, 4.5, 11, 5], [m, 3.1, 9.5, 9, 3.5]);
  },
  theatre(P, o) {
    // (the foyer: the ticket desk, sofas and what is on; and the way into the house at its left)
    P.put('desk', 12.9, 4.6, LEFT); P.post(12.9, 4.6, LEFT, 1, { act: 'tickets' }); P.seat('sofa', 11.2, 6.9, OUT); P.put('maceta', 5.5, 0.9); P.put('maceta', 14.5, 0.9); P.put('maceta', 8.9, 7);
    for (const [i, id] of ['cuadro_noche', 'cuadro_flores'].entries()) { P.picture(id, 5.02, 2.4 + i * 2, RIGHT, 0.4); P.picture(id, 14.98, 2 + i * 1.3, LEFT, 0.4); }
    P.walls.push([4.9, 0.3, 4.9, 7.5], [15.1, 0.3, 15.1, 7.5], [0, 7.5, 5.6, 7.5], [8, 7.5, 17.4, 7.5]);
    for (const s of [1, 2, 3, 4, 8.8, 9.7, 10.6, 11.5, 12.4]) for (const q of [8.35, 8.95, 9.55, 10.15, 11.95, 12.55, 13.15, 13.75]) P.seat('theatre_seat', s, q, RIGHT);
    // (the stage, with its curtain drawn to its sides)
    P.solid = [[14, 17.4, 7.5, 14.6, 0.9]];
    for (let i = 0; i < 2; i++) for (const q of [8 + i * 0.98, 14.1 - i * 0.98]) P.put('stage_curtain', 14.2, q, LEFT, { y: 0.9, free: true });
    P.hang(3, 11, 8.2); P.hang(9.4, 11, 8.2); P.lights.push([10, 2.9, 4, 8, 3.6], [5, 6.5, 11, 13, 4], [15.4, 5, 11, 10, 5]);
  },
  parish(P, o) {
    const m = o.w / 2, D = o.d;
    P.walls.push([0, 0.3, 0, 5.3], [7, 0.3, 7, 5.3], [7, 5.3, o.w, 5.3]);
    for (let q = 7; q < 14.2; q += 1.4) for (const s of [m - 3.75, m - 1.85, m + 1.85, m + 3.75]) P.seat('pew', s, q, IN);
    P.put('altar', m, D - 2.6, OUT); for (const e of [-1, 1]) { P.put('maceta', m + e * 1.9, D - 2.7); P.put('altar', m + e * 4.4, D - 0.7, OUT); } P.seat('sillon', m + 2.7, D - 1.3, OUT);
    { const it = P.put('candle_stand', 0.6, 15.4, RIGHT); P.spots.push({ act: 'candle', s: it.s, q: it.q, hs: 0.45, hq: 0.7, y1: 1.4 }); }
    for (const q of [8.4, 13]) P.hang(m, q, 5.9);
    P.lights.push([m, 4.4, 8.5, 15, 8], [m, 4.4, 15.5, 14, 9], [3.5, 2.6, 2.6, 9, 5]);
  },
  church(P, o) {
    const m = o.w / 2, F = CHURCH.front, N = CHURCH.nave;
    for (const [a, b, n] of CHURCH.bays) for (let i = 0; i <= n; i++) { const q = F + a + (b - a) * i / n; for (const e of [-1, 1]) if (q > 2.5) P.cols.push([m + e * N, q, 0.62]); }
    for (let q = 9.5; q < 28.4; q += 1.55) for (const s of [m - 3.55, m - 1.55, m + 1.55, m + 3.55]) P.seat('pew', s, q, IN);
    P.put('altar', m, F + 13.4, OUT); for (const e of [-1, 1]) { P.put('stone_column', m + e * 3.4, F + 15.6, OUT); P.put('maceta', m + e * 1.9, F + 13.2); P.seat('sillon', m + e * 2.6, F + 17, OUT); }
    for (const e of [-1, 1]) { const s = m + e * 10.4, it = P.put('candle_stand', s, 20, e < 0 ? RIGHT : LEFT); P.spots.push({ act: 'candle', s: it.s, q: it.q, hs: 0.45, hq: 0.7, y1: 1.4 }); P.put('altar', m + e * 10.4, F + 9, e < 0 ? RIGHT : LEFT); }
    for (const q of [8, 15, 22, 29]) P.hang(m, q, 7.5);
    P.walls.push([0, 47.6, 5.6, 47.6], [16.8, 47.6, 22.4, 47.6], [5.6, 47.6, 5.6, 51], [16.8, 47.6, 16.8, 51]);
    for (let i = 0; i < 5; i++) { const A = a => [m + Math.sin(a) * 5.6, F + CHURCH.apse + Math.cos(a) * 5.6], [a, b] = [-Math.PI / 2 + i * Math.PI / 5, -Math.PI / 2 + (i + 1) * Math.PI / 5]; P.walls.push([...A(a), ...A(b)]); }
    P.lights.push([m, 9, 12, 17, 6], [m, 9, 26, 17, 6], [m, 12, F, 18, 7], [m, 8, F + 14, 13, 6]);
  },
};
export function grandRoom(o) { const P = new Plan(o); FILL[o.own.style || KINDS[o.kind]](P, o); return P; }

// What one runs into: its walls, its columns, what stands on its floor, and its front beside the door
const THIN = new Set(['silla', 'maceta', 'taburete', 'theatre_seat', 'stone_column']);
export function grandWalls(o, R) {
  const out = [], yaw = yawOf(o), H = o.top, add = (s, q, hs, hq, a, x) => { const [px, py] = at(o, s, q), b = obb(px, py, hs, hq, yaw + a); out.push({ ...bounds(b), obb: b, wall: true, city: true, tall: H, ...x }); };
  const line = (s0, q0, s1, q1) => { const l = Math.hypot(s1 - s0, q1 - q0), n = Math.ceil(l / 12), a = Math.atan2(q1 - q0, s1 - s0); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; add(s0 + (s1 - s0) * t, q0 + (q1 - q0) * t, l / n / 2 + 0.05, 0.12, a, {}); } };
  if (o.rects.length < 2 || o.own.axis) { const e = o.own.axis ? 47.6 : o.d; line(0, 0, 0, e); line(o.w, 0, o.w, e); if (e === o.d) line(0, e, o.w, e); } else for (const [a, , c, d] of o.rects.slice(1)) { line(a, c, a, d); line(o.w, c, o.w, d); line(a, d, o.w, d); }
  // (its front, inside, up to where its door is)
  const [d0, d1] = o.hole, a0 = o.rects[0][0], a1 = o.rects[0][1], pier = (s0, s1) => { const n = Math.ceil((s1 - s0) / 12); for (let i = 0; i < n; i++) add(s0 + (s1 - s0) * (i + 0.5) / n, o.T / 2, (s1 - s0) / n / 2, o.T / 2, 0, {}); };
  pier(a0, d0); pier(d1, a1);
  for (const w of R.walls) line(...w);
  for (const [s, q, r] of R.cols) { const [x, y] = at(o, s, q); out.push({ x, y, r, wall: true, city: true, tall: H }); }
  for (const [a, b, c, d, h] of R.solid || []) { add((a + b) / 2, (c + d) / 2, (b - a) / 2, (d - c) / 2, 0, { tall: o.f + h }); }
  for (const C of R.cars || []) add(C.s, C.q, 1.5, 2.5, C.a, { wall: false, free: true, tall: undefined, zmax: LOW });   // (a car on show, with its platform)
  for (const it of R.items) {
    if (it.free) continue;
    const [x, y] = at(o, it.s, it.q);
    if (THIN.has(it.id)) { out.push({ x, y, r: it.id === 'maceta' ? 0.2 : 0.23, zmax: LOW }); continue; }
    const b = placeBoxes([boxOf(it.id)], x, y, yaw + it.a)[0]; out.push({ ...bounds(b), obb: b, free: true, zmax: LOW });
  }
  return out;
}
