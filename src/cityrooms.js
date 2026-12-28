// What is in the city's shops one walks into: their furniture, all of it things anyone can make, and what one runs into there. Where each
// shop is, citylook.js shopsOf (its place on the front of its house, its floor, its kind); which are open, who serves and what they
// sell, cityshops.js; how they are drawn, three/cityrooms3d.js. No more than the plan here, so that both can take it. A shop's own
// metres: s along its front, from its left as it is seen from the street, and q in from it.
import { CITY } from './world/city.js';
import { solidsOf, hull, placeBoxes, bounds, obb } from './world/fit.js';
import { KINDS, FRONT, PORTAL } from './citylook.js';
import { grandRoom, grandWalls } from './citygrand.js';
import { homeRoom, upperRoom, upperOf, flightOf, flightBox, riseOf, holeFrom } from './homes.js';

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
  portal: { side: [], back: [], counter: null, window: [], wall: '#e9e3d6', floor: ['slab', '#e6ddcc'] },
  // (the premises of a real town: citylook.js LOCAL. aisles: rows of it down the middle, and the till by the door; tables, as a café; salon: its mirrors
  // each with its chair; wait: chairs against the wall by the door)
  grocery: { side: ['display_shelf', 'drinks_fridge', 'goods_crate'], back: ['display_shelf', 'jar_shelf'], counter: 'shop_counter', window: ['goods_crate', 'apple_basket'], mid: 'goods_crate', wall: '#eef0dc', floor: ['tile', '#ffffff'] },
  supermarket: { side: ['drinks_fridge', 'display_shelf', 'drinks_fridge', 'gondola'], back: ['drinks_fridge'], counter: 'shop_counter', window: [], aisles: 'gondola', wall: '#f4f4ee', floor: ['slab', '#eceae4'] },
  sweets: { side: ['jar_shelf', 'display_shelf', 'bread_shelf'], back: ['jar_shelf', 'estanteria'], counter: 'shop_counter', window: ['goods_crate'], wall: '#f6e3ea', floor: ['tile', '#ffffff'] },
  butcher: { side: ['jar_shelf', 'ice_box'], back: ['drinks_fridge', 'jar_shelf'], counter: 'meat_counter', n: 4, window: ['maceta'], wall: '#f3f3f0', floor: ['tile', '#ffffff'] },
  bank: { side: ['cash_machine', 'maceta', 'estanteria'], back: ['estanteria'], counter: 'desk', n: 2, window: ['maceta'], mid: 'sofa', wall: '#e8ecef', floor: ['slab', '#dcdcd8'] },
  hairdresser: { side: [], back: ['jar_shelf', 'mueble_bano'], counter: 'desk', window: ['maceta'], salon: true, wall: '#efe8f2', floor: ['slab', '#d8d4da'] },
  restaurant: { side: [], back: ['alacena', 'display_shelf'], counter: 'barra', n: 5, window: [], tables: true, wall: '#ecdcc0', floor: ['tile', '#ffffff'] },
  hostel: { side: ['estanteria', 'maceta', 'comoda'], back: ['armario', 'estanteria'], counter: 'desk', window: ['maceta'], mid: 'sofa', wall: '#efe4cf', floor: ['planks', '#b98d62'] },
  clinic: { side: ['jar_shelf', 'maceta'], back: ['jar_shelf', 'armario'], counter: 'desk', window: ['maceta'], mid: 'exam_couch', wait: 3, wall: '#eef5f2', floor: ['slab', '#eef0ee'] },
  dentist: { side: ['jar_shelf', 'mueble_bano'], back: ['jar_shelf'], counter: 'desk', window: ['maceta'], mid: 'dentist_chair', wait: 2, wall: '#e9f3f7', floor: ['slab', '#eef0f0'] },
  physio: { side: ['maceta', 'estanteria'], back: ['armario'], counter: 'desk', window: ['maceta'], mid: 'exam_couch', wait: 2, wall: '#eaf2ee', floor: ['planks', '#d0b48e'] },
  garage: { side: ['tool_bench', 'display_shelf'], back: ['tool_bench', 'display_shelf'], counter: 'desk', window: [], mid: 'car_lift', wall: '#cfcdc6', floor: ['slab', '#8f8d88'] },
  metalwork: { side: ['tool_bench', 'yunque', 'display_shelf'], back: ['tool_bench'], counter: 'desk', window: [], mid: 'site_pile', wall: '#cbc8c0', floor: ['slab', '#8f8d88'] },
  builders: { side: ['site_pile', 'goods_crate', 'display_shelf'], back: ['display_shelf'], counter: 'shop_counter', window: [], mid: 'site_pile', wall: '#d8d2c4', floor: ['slab', '#a5a29a'] },
  timber: { side: ['banco', 'site_pile'], back: ['display_shelf', 'banco'], counter: 'shop_counter', window: [], mid: 'site_pile', wall: '#d9cdb8', floor: ['slab', '#a89f90'] },
  feed: { side: ['sack', 'goods_crate', 'sack', 'barril'], back: ['display_shelf', 'sack'], counter: 'shop_counter', window: [], mid: 'sack', wall: '#d9d2bd', floor: ['slab', '#a8a294'] },
  pottery: { side: ['jar_shelf', 'maceta', 'display_shelf'], back: ['jar_shelf'], counter: 'shop_counter', window: ['maceta'], mid: 'maceta', wall: '#f0e2cf', floor: ['slab', '#c9a88a'] },
  frames: { side: ['cuadro_noche', 'cuadro_flores', 'cuadro_mar', 'cuadro_valle'], back: ['estanteria'], counter: 'desk', window: ['mesita'], mid: 'mesa', wall: '#eee9df', floor: ['planks', '#b98d62'] },
  sewing: { side: ['armario', 'telar'], back: ['armario', 'estanteria'], counter: 'shop_counter', window: ['maceta'], mid: 'clothes_counter', wall: '#f1e4e6', floor: ['planks', '#c9a47c'] },
  tobacconist: { side: ['display_shelf', 'jar_shelf'], back: ['jar_shelf'], counter: 'shop_counter', window: ['goods_crate'], wall: '#eadfca', floor: ['slab', '#cbbfa8'] },
  stationer: { side: ['estanteria', 'display_shelf'], back: ['estanteria'], counter: 'shop_counter', window: ['mesita'], wall: '#e3e8ee', floor: ['planks', '#c2a27e'] },
  appliances: { side: ['ice_box', 'drinks_fridge', 'lavabo', 'comoda'], back: ['display_shelf'], counter: 'desk', window: ['ice_box'], mid: 'sofa', wall: '#edf0f2', floor: ['slab', '#e2e2de'] },
  bazaar: { side: ['display_shelf', 'gondola', 'goods_crate'], back: ['display_shelf'], counter: 'shop_counter', window: [], aisles: 'gondola', wall: '#f5efe2', floor: ['slab', '#dedad0'] },
  lottery: { side: ['maceta'], back: ['estanteria'], counter: 'desk', window: ['maceta'], wait: 2, wall: '#e4eef4', floor: ['slab', '#dfe2e2'] },
  mill: { side: ['sack', 'barril', 'jar_shelf'], back: ['jar_shelf'], counter: 'shop_counter', window: ['sack'], mid: 'sack', wall: '#ecdcc4', floor: ['slab', '#b98f70'] },
  council: { side: ['estanteria', 'maceta', 'cuadro_valle', 'estanteria'], back: ['estanteria', 'armario'], counter: 'desk', n: 2, window: ['maceta'], wait: 3, wall: '#efe6d0', floor: ['slab', '#d9c7a4'] },
  guards: { side: ['estanteria', 'maceta', 'armario'], back: ['armario', 'estanteria'], counter: 'desk', n: 2, window: ['maceta'], wait: 3, wall: '#e6ebe2', floor: ['slab', '#c9ccc4'] },
  tattoo: { side: ['cuadro_noche', 'cuadro_flores', 'cuadro_mar', 'cuadro_valle'], back: ['estanteria'], counter: 'desk', window: ['sillon'], mid: 'tattoo_chair', wall: '#3b3d45', floor: ['slab', '#6d6d72'] },
};
export const fitOf = o => FIT[KINDS[o.kind]];
const LOW = 2.3;   // m: what is on a floor stops nobody of the one over it
const DIR = { out: 0, right: Math.PI / 2, left: -Math.PI / 2 }, PIER = 0.2;   // (which way it faces, in the shop's own turn: to the street, or across it)
export const boxOf = id => { const h = hull(solidsOf(id)); return isFinite(h[0]) ? h : [-0.45, 0, -0.45, 0.45, 0.5, 0.45]; };
const HUNG = id => id.startsWith('cuadro_');
export const doorSpan = o => { if (o.hole) return o.hole; const g = o.gate || FRONT; return [(o.at + g.C) * o.bay, (o.at + g.D) * o.bay]; };
export const windowSpans = o => { if (o.gate || o.grand) return []; const l = [[(o.at + FRONT.A) * o.bay, (o.at + FRONT.B) * o.bay]]; for (let e = 0; e < o.bays; e++) if (e !== o.at) l.push([(e + 8 / 128) * o.bay, (e + 120 / 128) * o.bay]); return l; };
export const yawOf = o => Math.atan2(-o.vx, -o.vy);   // (as furniture is turned: its front to the street)
export const at = (o, s, q) => [CITY.x + o.x + o.ux * s + o.vx * q, CITY.y + o.y + o.uy * s + o.vy * q];
// Its things: { items: [{ id, s, q (its own origin), a (its turn in the shop's) }], seats, post: [s, q] (who serves), counter: [s, q, half width] }
export function roomOf(o) {
  if (o.room) return o.room;
  if (o.grand) return (o.room = grandRoom(o));
  if (o.home) return (o.room = homeRoom(o));
  if (o.kind === PORTAL) return (o.room = hallRoom(o));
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
  const back = Math.max(0, ...F.back.map(deep)), cd = deep(F.counter), cw = wide(F.counter) + 0.01, n0 = Math.max(1, Math.min(F.n || 1, Math.floor((W - 1) / cw)));
  const single = id => id === 'tattoo_chair' || id === 'dentist_chair' || id === 'exam_couch' || id === 'car_lift' || id === 'mesa';
  // (where it is wide but goes in little: who serves by one side, and against the back wall by the other what is done there. half: that side's)
  const own = F.salon ? 'mirror_station' : single(F.mid) && F.mid !== 'car_lift' && F.mid !== 'mesa' ? F.mid : '', half = own && W > 4.6 && D - back - cd - 1.45 <= 2 ? (doorRight ? [0.15, W * 0.55] : [W * 0.45, W - 0.15]) : null, n = half ? 1 : n0, [k0, k1] = half ? (doorRight ? [W * 0.55, W - 0.15] : [0.15, W * 0.45]) : [0.15, W - 0.15];
  const qb = D - 0.1, qc = qb - back - 0.8 - cd / 2, sc = Math.min(W - 0.15 - n * cw / 2, Math.max(0.15 + n * cw / 2, (k0 + k1) / 2));
  row(F.back, k0, k1, (id, s) => put(id, s, qb - 0.02 - deep(id) / 2));
  for (let i = 0; i < n; i++) put(F.counter, sc + (i - (n - 1) / 2) * cw, qc);
  const q1 = qc - cd / 2 - 0.55, roomy = q1 > 2;
  if (roomy) {
    const hung = HUNG(F.side[0] || '');
    row(F.side, F.wait && doorRight ? 0.9 + F.wait * 0.62 : doorRight ? 0.9 : 1.6, q1, (id, q) => (hung ? items.push({ id, s: 0.1, q, a: DIR.right }) : put(id, 0.12 + deep(id) / 2, q, DIR.right)));
    row(F.side, F.wait && !doorRight ? 0.9 + F.wait * 0.62 : doorRight ? 1.6 : 0.9, q1, (id, q) => (hung ? items.push({ id, s: W - 0.1, q, a: DIR.left }) : put(id, W - 0.12 - deep(id) / 2, q, DIR.left)));
  }
  for (const [a, b] of windowSpans(o)) if (F.window.length) row(F.window, Math.max(0.14, a), Math.min(W - 0.14, b), (id, s) => put(id, s, 0.3 + deep(id) / 2));
  if (half) {
    const l = half[1] - half[0];
    if (F.salon) for (let i = 0, k = Math.max(1, Math.floor(l / 1.2)); i < k; i++) { const s = half[0] + (i + 0.5) * l / k; put('mirror_station', s, qb - deep('mirror_station') / 2, 0); if (D > 2.4) seats.push({ id: 'barber_chair', s, q: qb - deep('mirror_station') - 0.72, a: Math.PI }); }
    else if (l > 2.2) put(own, (half[0] + half[1]) / 2, qb - 0.05 - wide(own) / 2, DIR.right);
  }
  if (F.salon && roomy) {
    // (a mirror against each wall and its chair looking into it, one after another)
    const far = 0.15 + deep('mirror_station') + 0.62;
    for (const [side, from] of [[1, doorRight ? 1.1 : 1.9], [-1, doorRight ? 1.9 : 1.1]]) if (side > 0 ? !doorRight || W > 4.2 : doorRight || W > 4.2) for (let q = from; q < q1 - 0.35; q += 1.5) {
      put('mirror_station', side > 0 ? 0.12 + deep('mirror_station') / 2 : W - 0.12 - deep('mirror_station') / 2, q, side > 0 ? DIR.right : DIR.left);
      seats.push({ id: 'barber_chair', s: side > 0 ? far + 0.1 : W - far - 0.1, q, a: side > 0 ? DIR.left : DIR.right });
    }
  }
  if (F.wait && roomy) for (let i = 0; i < F.wait; i++) { const q = 0.75 + i * 0.62; if (q < (doorRight ? 1.2 : q1) + 1.4 && q < q1) seats.push({ id: 'silla', s: doorRight ? 0.42 : W - 0.42, q, a: doorRight ? DIR.right : DIR.left }); }
  if (F.aisles && q1 > 3) {
    // (its shelves down the middle, lengthwise, leaving a way of over a metre between them)
    const w = deep(F.aisles), l = wide(F.aisles), gap = 1.45, k = Math.floor((W - 1.8 - gap) / (w + gap)), most = Math.floor((q1 - 2.1) / l), mid = most > 6 ? Math.floor(most / 2) : -1;   // (and a way across, halfway)
    for (let i = 0; i < k; i++) for (let j = 0; j < most; j++) if (j !== mid && j !== mid + 1 || mid < 0) put(F.aisles, W / 2 + (i - (k - 1) / 2) * (w + gap), 2.1 + (j + 0.5) * l, DIR.right);
  }
  if (KINDS[o.kind] === 'cafe' || F.tables) {
    // (tables for two against the walls and by the window, and stools at the bar)
    const table = (s, q, a) => { put('mesa', s, q); for (const [k, r] of [[-1, 0], [1, Math.PI]]) { const [ds, dq, y] = a ? [0, k * 0.72, k < 0 ? Math.PI : 0] : [k * 0.72, 0, k < 0 ? DIR.right : DIR.left]; void r; seats.push({ id: 'silla', s: s + ds, q: q + dq, a: y }); } };
    for (let q = 1.45; q < q1 - 0.5; q += 2.3) { if (doorRight || q > 2) table(0.68, q, true); if (W > 5.4 && (!doorRight || q > 2)) table(W - 0.68, q, true); if (W > 6.4 && q > 2) table(W / 2, q, true); }
    if (qc - cd / 2 > 1.7) for (let i = 0; i < n; i++) if (i % 2 === 0) seats.push({ id: 'taburete', s: sc + (i - (n - 1) / 2) * cw, q: qc - cd / 2 - 0.32, a: Math.PI });
  } else if (F.mid && q1 > (single(F.mid) && F.mid !== 'car_lift' ? 2.6 : 3.2) && W > (F.mid === 'car_lift' ? 5.4 : single(F.mid) ? 2.8 : 4.6)) {
    const it = F.mid === 'tattoo_chair' || F.mid === 'sillon' || F.mid === 'sofa', q = Math.min(3.2, q1 - 0.9);
    if (!it && single(F.mid)) put(F.mid, W / 2, F.mid === 'car_lift' ? Math.min(3.4, q1 - 1) : Math.max(1.5, Math.min(2.9, q1 - 1.1))); else if (it) { const m = put(F.mid, W / 2, q); items.pop(); seats.push({ id: F.mid, s: m.s, q: m.q, a: 0 }); } else for (let s = W / 2 - 0.5; s <= W / 2 + 0.6; s += 1) put(F.mid, s, q);
  }
  return (o.room = { items: [...items, ...seats], seats, post: [sc, qc + cd / 2 + 0.38], counter: [sc, qc, n * cw / 2, cd / 2] });
}
// What one runs into there: its walls (the party ones, thin), what is on the floor and the front beside the window and the door
export function roomWalls(o) {
  if (o.cols) return o.cols;
  if (o.grand) return (o.cols = grandWalls(o, roomOf(o)));
  const high = o.home && flightOf(o) ? riseOf(o, 1) - 0.6 : LOW;   // (as far as those of the floor over it start)
  const L = [], yaw = yawOf(o), [d0, d1] = doorSpan(o), wall = (s0, s1, q0, q1) => { const [x, y] = at(o, (s0 + s1) / 2, (q0 + q1) / 2), b = obb(x, y, (s1 - s0) / 2, (q1 - q0) / 2, yaw); L.push({ ...bounds(b), obb: b, wall: true, city: true, tall: o.top, zmax: high }); };
  const a = o.i0 ?? 0, z = o.i1 ?? o.w;   // (a home's room may be narrower than the front that is drawn of it)
  wall(a - 0.1, a + 0.1, 0, o.d); wall(z - 0.1, z + 0.1, 0, o.d); wall(a - 0.1, z + 0.1, o.d - 0.05, o.d + 0.15);
  if (o.home) for (const w of roomOf(o).walls) wall(w[0] - 0.06, w[2] + 0.06, w[1] - 0.06, w[3] + 0.06);
  if (d0 > 0.02) wall(-0.05, d0, 0, PIER);
  if (o.w - d1 > 0.02) wall(d1, o.w + 0.05, 0, PIER);
  for (const it of roomOf(o).items) {
    if (HUNG(it.id) || it.id.startsWith('alfombra')) continue;
    const [x, y] = at(o, it.s, it.q);
    if (it.id === 'silla' || it.id === 'maceta' || it.id === 'taburete') { L.push({ x, y, r: it.id === 'maceta' ? 0.2 : 0.24, zmax: Math.min(LOW, high) }); continue; }
    const b = placeBoxes([boxOf(it.id)], x, y, yaw + it.a)[0]; L.push({ ...bounds(b), obb: b, free: true, zmax: Math.min(LOW, high) });
  }
  return (o.cols = L);
}

// ---------- the halls and the flats ----------
// (a hall: its lift at the back, the stairs beside it where there is room, and a plant. way: where one stands to go up)
function hallRoom(o) {
  const items = [], W = o.w, D = o.d, lift = boxOf('elevator'), lw = lift[3] - lift[0], ld = lift[5] - lift[2], tall = o.up > 3 || D < 3.6;
  const put = (id, s, q, a = 0) => { const b = boxOf(id), cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, c = Math.cos(a), n = Math.sin(a); items.push({ id, s: s - cx * c - cz * n, q: q - (cx * n - cz * c), a }); };
  let way;
  if (tall) { put('elevator', W / 2, D - 0.14 - ld / 2); way = [W / 2, D - 0.14 - ld, lw / 2, 0.12]; } else { put('stairs', W / 2, D - 0.12 - 1.5, Math.PI); way = [W / 2, D - 3.1, 0.5, 0.2]; }
  if (W > 2.9) put('maceta', 0.4, 0.55);
  return { items, seats: [], way };
}
// A flat's rooms, from its plan (citylook.js flatPlan): walls: [[s0, q0, s1, q1]…] between them, each with its openings cut; the bath
// and the kitchen, along the back; exit: [s, q], its door, in its left wall. Its windows, one a bay: wins: [[s0, s1, y0, y1]…]
export function flatRoom(P) {
  if (P.room) return P.room;
  if (P.home) return (P.room = upperRoom(P));
  const W = P.w, D = P.d, walls = [], items = [], big = W >= 6.4 && D >= 6.4, sm = big ? Math.max(W * 0.52, W - 4.4) : Math.max(2.2, W - 2.3), qm = D - (big ? 2.5 : 2.1), low = P.st === 'old' || P.st === 'modern' || P.st === 'long' || P.st === 'today';
  // (a wall between rooms from a to b, along s or along q, with a way through from o0 to o1)
  const cut = (x0, y0, x1, y1, o0, o1) => { const alongQ = x0 === x1; if (alongQ) { if (o0 - y0 > 0.05) walls.push([x0, y0, x0, o0]); if (y1 - o1 > 0.05) walls.push([x0, o1, x0, y1]); } else { if (o0 - x0 > 0.05) walls.push([x0, y0, o0, y0]); if (x1 - o1 > 0.05) walls.push([o1, y0, x1, y0]); } };
  const ways = [];
  if (big) { cut(sm, 0, sm, qm, qm - 1.5, qm - 0.5); ways.push([sm, qm - 1.5, sm, qm - 0.5]); }
  cut(sm, qm, sm, D, qm + 0.35, qm + 1.3); ways.push([sm, qm + 0.35, sm, qm + 1.3]);
  walls.push([sm, qm, W, qm]);
  const put = (id, s, q, a = 0) => { const b = boxOf(id), cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, c = Math.cos(a), n = Math.sin(a); items.push({ id, s: s - cx * c - cz * n, q: q - (cx * n - cz * c), a }); };
  const wide = id => { const b = boxOf(id); return b[3] - b[0] + 0.03; }, deep = id => { const b = boxOf(id); return b[5] - b[2]; };
  // (the kitchen on the back wall, up to the bath; the bath's things on its own)
  let s = sm - 0.1; for (const id of ['encimera', 'fregadero', 'cocina']) { if (s - wide(id) < 0.9) break; put(id, s - wide(id) / 2, D - 0.12 - deep(id) / 2); s -= wide(id); }
  s = W - 0.12; for (const id of ['inodoro', 'lavabo']) { if (s - wide(id) < sm + 0.1) break; put(id, s - wide(id) / 2, D - 0.12 - deep(id) / 2); s -= wide(id); }
  if (W - sm > 2.9) put('banera', W - 0.12 - wide('banera') / 2, qm + 0.1 + deep('banera') / 2, Math.PI);
  const wins = []; for (let b = 0; b < P.bays; b++) { const c = (b + 0.5) * P.bay, w = low ? 0.55 : 0.72; if (big && Math.abs(c - sm) < w + 0.1) { const m = c < sm ? sm - w - 0.12 : sm + w + 0.12; if (m - w > b * P.bay && m + w < (b + 1) * P.bay) wins.push([m - w, m + w, low ? 0.06 : 0.95, 2.25]); continue; } wins.push([c - w, c + w, low ? 0.06 : 0.95, 2.25]); }
  return (P.room = { walls, ways, items, wins, exit: [0.1, Math.max(1, D - 1.5)] });
}
// What one runs into in it, on its floor n: its walls, for whoever is up there
// (z0: the height of its floor over the ground's there; a home's may start from its door's step; high: how far up its walls go)
export function flatWalls(P, n, z0 = n * 3, high = LOW) {
  const y0 = P.h.y + n * 3, L = [], yaw = yawOf(P), z = { zmin: z0 - 0.6, zmax: z0 + high, wall: true, city: true, tall: y0 + 3, up: n };
  const wall = (s0, s1, q0, q1) => { const [x, y] = at(P, (s0 + s1) / 2, (q0 + q1) / 2), b = obb(x, y, (s1 - s0) / 2, (q1 - q0) / 2, yaw); L.push({ ...bounds(b), obb: b, ...z }); };
  wall(-0.3, 0.1, -0.1, P.d); wall(P.w - 0.1, P.w + 0.3, -0.1, P.d); wall(-0.1, P.w + 0.1, P.d - 0.1, P.d + 0.4); wall(-0.1, P.w + 0.1, -0.3, 0.2);
  for (const [a, b, c, d] of flatRoom(P).walls) wall(Math.min(a, c) - 0.06, Math.max(a, c) + 0.06, Math.min(b, d) - (a === c ? 0 : 0.06), Math.max(b, d) + (a === c ? 0 : 0.06));
  if (P.home) {   // (a home's floor is furnished)
    for (const it of flatRoom(P).items) { if (HUNG(it.id) || it.id.startsWith('alfombra')) continue; const [x, y] = at(P, it.s, it.q), B = boxOf(it.id), b = placeBoxes([B], x, y, yaw + it.a)[0]; L.push({ ...bounds(b), obb: b, ...z, tall: y0 + B[4] }); }
  }
  return L;
}

// What there is over the ground floor of a home, for whoever is in it (world/scenes.js homeColliders): its flights, that one walks up as a slope
// (world/storey.js stairFloor), with a rail on their open side; its floors, each with its hole over the flight, a rail across where it starts
// if no other goes up over it; and their walls and furniture
export function homeFloors(o) {
  if (o.over2) return o.over2;
  const F = flightOf(o), L = [], yaw = yawOf(o), top = o.up - 1;
  if (!F) return (o.over2 = L);
  const box = (s0, q0, s1, q1, more) => { const [x, y] = at(o, (s0 + s1) / 2, (q0 + q1) / 2), b = obb(x, y, (s1 - s0) / 2, (q1 - q0) / 2, yaw); L.push({ ...bounds(b), obb: b, city: true, ...more }); };
  const [x0, y0] = at(o, F.s, F.q), vx = o.ux * F.ds + o.vx * F.dq, vy = o.uy * F.ds + o.vy * F.dq, W = (o.i0 + o.i1) / 2;
  // (its open side: the one towards the middle of the room; the other is against a wall)
  const side = (a, b, more) => { const [c, d, e, f] = flightBox(F, a, b); if (F.dq) { const s = F.s < W ? e : c; box(s - 0.03, d, s + 0.03, f, more); } else box(c, d - 0.03, e, d + 0.03, more); };
  const across = (a, more) => { const [c, d, e, f] = flightBox(F, a, a); box(c - 0.03 * Math.abs(F.ds), d - 0.03 * F.dq, e + 0.03 * Math.abs(F.ds), f + 0.03 * F.dq, more); };
  for (let n = 1; n <= top; n++) {
    const B = riseOf(o, n - 1), Z = riseOf(o, n), H = Z - B, a = holeFrom(o, n);
    box(...flightBox(F), { up: n, top: Z, free: true, stair: { x0, y0, vx, vy, ux: -vy, uy: vx, L: F.L, W: F.w, H, B, near: 1.2 } });
    box(o.i0, 0, o.i1, o.d, { up: n, top: Z, free: true, deck: Z, near: 1.2, hole: (([c, d, e, f]) => { const [x, y] = at(o, (c + e) / 2, (d + f) / 2); return obb(x, y, (e - c) / 2, (f - d) / 2, yaw); })(flightBox(F, a, F.L)) });
    side(0, a, { zmin: B - 0.6, zmax: B + H * a / F.L + 0.5, up: n }); side(a, F.L, { zmin: B - 0.6, zmax: Z + LOW, up: n });
    if (n === 1) across(F.L - 0.05, { zmax: Z - 1, up: 1 });
    if (n === top) across(a, { zmin: Z - 0.6, zmax: Z + LOW, up: n });
    for (const c of flatWalls(upperOf(o, n), n, Z, n < top ? riseOf(o, n + 1) - Z - 0.6 : LOW)) L.push(c);
  }
  return (o.over2 = L);
}
