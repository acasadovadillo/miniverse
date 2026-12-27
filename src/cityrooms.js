// What is in the city's shops one walks into: their furniture, all of it things anyone can make, and what one runs into there. Where each
// shop is, citylook.js shopsOf (its place on the front of its house, its floor, its kind); which are open, who serves and what they
// sell, cityshops.js; how they are drawn, three/cityrooms3d.js. No more than the plan here, so that both can take it. A shop's own
// metres: s along its front, from its left as it is seen from the street, and q in from it.
import { CITY } from './world/city.js';
import { solidsOf, hull, placeBoxes, bounds, obb } from './world/fit.js';
import { KINDS, FRONT } from './citylook.js';

// By kind: along the side walls, at the back, the counter (as many as fit, up to n), in the window, and in the middle where there is room
const FIT = {
  clothes: { side: ['armario', 'comoda'], back: ['armario'], counter: 'shop_counter', window: ['maceta'], mid: 'clothes_counter', wall: '#efe6d8', floor: ['planks', '#c9a47c'] },
  bakery: { side: ['bread_shelf'], back: ['bread_shelf'], counter: 'shop_counter', window: ['goods_crate', 'bread_shelf'], wall: '#f3e6c9', floor: ['tile', '#ffffff'] },
  books: { side: ['estanteria'], back: ['estanteria'], counter: 'desk', window: ['mesita'], mid: 'sillon', wall: '#dfe3d6', floor: ['planks', '#b98d62'] },
  chemist: { side: ['jar_shelf', 'display_shelf'], back: ['jar_shelf'], counter: 'shop_counter', window: ['maceta'], wall: '#f1f4ef', floor: ['slab', '#f4f4f0'] },
  cellar: { side: ['barril', 'display_shelf'], back: ['jar_shelf'], counter: 'barra', n: 2, window: ['barril'], wall: '#e2d2b8', floor: ['slab', '#c9b79c'] },
  fruit: { side: ['goods_crate', 'apple_basket'], back: ['display_shelf'], counter: 'shop_counter', window: ['apple_basket', 'goods_crate'], mid: 'goods_crate', wall: '#eef0dc', floor: ['tile', '#ffffff'] },
  shoes: { side: ['display_shelf'], back: ['estanteria'], counter: 'shop_counter', window: ['mesita'], mid: 'sofa', wall: '#ece7e0', floor: ['planks', '#c2a27e'] },
  optician: { side: ['vitrina'], back: ['display_shelf'], counter: 'desk', window: ['vitrina'], wall: '#eef2f4', floor: ['slab', '#f2f2f2'] },
  watches: { side: ['vitrina'], back: ['estanteria'], counter: 'vitrina', n: 2, window: ['vitrina'], wall: '#d9d2c4', floor: ['planks', '#8f6848'] },
  hardware: { side: ['display_shelf', 'tool_bench'], back: ['display_shelf'], counter: 'shop_counter', window: ['goods_crate'], mid: 'goods_crate', wall: '#ddd8cc', floor: ['slab', '#b9b4aa'] },
  cafe: { side: [], back: ['display_shelf', 'alacena'], counter: 'barra', n: 5, window: [], wall: '#ead9bd', floor: ['tile', '#ffffff'] },
  flowers: { side: ['maceta'], back: ['display_shelf'], counter: 'shop_counter', window: ['maceta'], mid: 'maceta', wall: '#e6ecdf', floor: ['slab', '#d9d4c8'] },
  tattoo: { side: ['cuadro_noche', 'cuadro_flores', 'cuadro_mar', 'cuadro_valle'], back: ['estanteria'], counter: 'desk', window: ['sillon'], mid: 'tattoo_chair', wall: '#3b3d45', floor: ['slab', '#6d6d72'] },
};
export const fitOf = o => FIT[KINDS[o.kind]];
const DIR = { out: 0, right: Math.PI / 2, left: -Math.PI / 2 }, PIER = 0.2;   // (which way it faces, in the shop's own turn: to the street, or across it)
const boxOf = id => { const h = hull(solidsOf(id)); return isFinite(h[0]) ? h : [-0.45, 0, -0.45, 0.45, 0.5, 0.45]; };
const HUNG = id => id.startsWith('cuadro_');
export const doorSpan = o => [(o.at + FRONT.C) * o.bay, (o.at + FRONT.D) * o.bay];
export const windowSpans = o => { const l = [[(o.at + FRONT.A) * o.bay, (o.at + FRONT.B) * o.bay]]; if (o.bays > 1) l.push([(1 - o.at + 8 / 128) * o.bay, (1 - o.at + 120 / 128) * o.bay]); return l; };
export const yawOf = o => Math.atan2(-o.vx, -o.vy);   // (as furniture is turned: its front to the street)
export const at = (o, s, q) => [CITY.x + o.x + o.ux * s + o.vx * q, CITY.y + o.y + o.uy * s + o.vy * q];
// Its things: { items: [{ id, s, q (its own origin), a (its turn in the shop's) }], seats, post: [s, q] (who serves), counter: [s, q, half width] }
export function roomOf(o) {
  if (o.room) return o.room;
  const F = fitOf(o), W = o.w, D = o.d, items = [], seats = [], [d0, d1] = doorSpan(o), doorRight = d0 > W / 2;
  // (put by the middle of what it takes up, from s, q)
  const put = (id, s, q, a = 0) => { const b = boxOf(id), cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, c = Math.cos(a), n = Math.sin(a), it = { id, s: s - cx * c - cz * n, q: q - (cx * n - cz * c), a }; items.push(it); return it; };
  const wide = id => { const b = boxOf(id); return b[3] - b[0]; }, deep = id => { const b = boxOf(id); return b[5] - b[2]; };
  // A row of them along a wall, from t0 to t1, as many as fit, each its back to it
  const row = (list, t0, t1, place) => {
    if (!list.length) return;
    const L = []; let sum = 0;
    for (let i = 0; i < 24; i++) { const id = list[(i + o.n) % list.length], w = wide(id) + 0.05; if (sum + w > t1 - t0) break; L.push([id, w]); sum += w; }
    let u = t0 + (t1 - t0 - sum) / 2;
    for (const [id, w] of L) { place(id, u + w / 2); u += w; }
  };
  const back = Math.max(0, ...F.back.map(deep)), cd = deep(F.counter), cw = wide(F.counter) + 0.01, n = Math.max(1, Math.min(F.n || 1, Math.floor((W - 1) / cw)));
  const qb = D - 0.1, qc = qb - back - 0.8 - cd / 2, sc = Math.min(W - 0.15 - n * cw / 2, Math.max(0.15 + n * cw / 2, W / 2));
  row(F.back, 0.15, W - 0.15, (id, s) => put(id, s, qb - 0.02 - deep(id) / 2));
  for (let i = 0; i < n; i++) put(F.counter, sc + (i - (n - 1) / 2) * cw, qc);
  const q1 = qc - cd / 2 - 0.55, roomy = q1 > 2;
  if (roomy) {
    const hung = HUNG(F.side[0] || '');
    row(F.side, doorRight ? 0.9 : 1.6, q1, (id, q) => (hung ? items.push({ id, s: 0.1, q, a: DIR.right }) : put(id, 0.12 + deep(id) / 2, q, DIR.right)));
    row(F.side, doorRight ? 1.6 : 0.9, q1, (id, q) => (hung ? items.push({ id, s: W - 0.1, q, a: DIR.left }) : put(id, W - 0.12 - deep(id) / 2, q, DIR.left)));
  }
  for (const [a, b] of windowSpans(o)) if (F.window.length) row(F.window, Math.max(0.14, a), Math.min(W - 0.14, b), (id, s) => put(id, s, 0.3 + deep(id) / 2));
  if (KINDS[o.kind] === 'cafe') {
    // (tables for two against the walls and by the window, and stools at the bar)
    const table = (s, q, a) => { put('mesa', s, q); for (const [k, r] of [[-1, 0], [1, Math.PI]]) { const [ds, dq, y] = a ? [0, k * 0.72, k < 0 ? Math.PI : 0] : [k * 0.72, 0, k < 0 ? DIR.right : DIR.left]; void r; seats.push({ id: 'silla', s: s + ds, q: q + dq, a: y }); } };
    for (let q = 1.45; q < q1 - 0.5; q += 2.3) { if (doorRight || q > 2) table(0.68, q, true); if (W > 5.4 && (!doorRight || q > 2)) table(W - 0.68, q, true); if (W > 6.4 && q > 2) table(W / 2, q, true); }
    if (qc - cd / 2 > 1.7) for (let i = 0; i < n; i++) if (i % 2 === 0) seats.push({ id: 'taburete', s: sc + (i - (n - 1) / 2) * cw, q: qc - cd / 2 - 0.32, a: Math.PI });
  } else if (F.mid && q1 > 3.2 && W > (F.mid === 'tattoo_chair' ? 2.8 : 4.6)) {
    const it = F.mid === 'tattoo_chair' || F.mid === 'sillon' || F.mid === 'sofa', q = Math.min(3.2, q1 - 0.9);
    if (it) { const m = put(F.mid, W / 2, q); items.pop(); seats.push({ id: F.mid, s: m.s, q: m.q, a: 0 }); } else for (let s = W / 2 - 0.5; s <= W / 2 + 0.6; s += 1) put(F.mid, s, q);
  }
  return (o.room = { items: [...items, ...seats], seats, post: [sc, qc + cd / 2 + 0.38], counter: [sc, qc, n * cw / 2, cd / 2] });
}
// What one runs into there: its walls (the party ones, thin), what is on the floor and the front beside the window and the door
export function roomWalls(o) {
  if (o.cols) return o.cols;
  const L = [], yaw = yawOf(o), [d0, d1] = doorSpan(o), wall = (s0, s1, q0, q1) => { const [x, y] = at(o, (s0 + s1) / 2, (q0 + q1) / 2), b = obb(x, y, (s1 - s0) / 2, (q1 - q0) / 2, yaw); L.push({ ...bounds(b), obb: b, wall: true, city: true, tall: o.top }); };
  wall(-0.1, 0.1, 0, o.d); wall(o.w - 0.1, o.w + 0.1, 0, o.d); wall(-0.1, o.w + 0.1, o.d - 0.05, o.d + 0.15);
  if (d0 > 0.02) wall(-0.05, d0, 0, PIER);
  if (o.w - d1 > 0.02) wall(d1, o.w + 0.05, 0, PIER);
  for (const it of roomOf(o).items) {
    if (HUNG(it.id)) continue;
    const [x, y] = at(o, it.s, it.q);
    if (it.id === 'silla' || it.id === 'maceta' || it.id === 'taburete') { L.push({ x, y, r: it.id === 'maceta' ? 0.2 : 0.24 }); continue; }
    const b = placeBoxes([boxOf(it.id)], x, y, yaw + it.a)[0]; L.push({ ...bounds(b), obb: b, free: true });
  }
  return (o.cols = L);
}
