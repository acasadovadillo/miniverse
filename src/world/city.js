// The city: Castelló de la Plana as it is, 26 km from the village, at its real place and size (docs/planes/PLAN-ciudad.md). Here, what every
// thread has to know of it, worked out by tools/city from official data and packed in citydata.js: the height of its ground, what each
// piece of it is (paved, a garden, with a house over it) and its streets. Pure: no game and no DOM. The houses themselves are in
// src/city.js, which asks for them on coming near.
// Metres from ORIGIN (x east, y south) are «local»; the world's tiles are what everybody else speaks.
import { HEIGHTS, LAND, STREETS, NAMES } from './citydata.js';
import { vnoise as vn } from '../util.js';

export const CITY = { x: -18595, y: 18544, half: 1700, name: 'Castelló de la Plana' };
const REACH = 1900, STEP = 20, GN = 191, MELT = 1690, CELL = 4, M = 850;
const B90 = c => (c > 92 ? c - 36 : c - 35);
// What a piece of land is (landAt)
export const WILD = 0, PAVED = 1, GARDEN = 2, BUILT = 3;
// The kinds of street: for walking (stone from wall to wall), with its tarmac and pavements, a road out of the houses
export const FOOT = 0, STREET = 1, ROAD = 2;

let heights = null, land = null, streets = null, cells = null, names = null;
function openHeights() {
  heights = new Float32Array(GN * GN);
  let k = 0;
  for (let j = 0; j < GN; j++) for (let i = 0, p = j ? heights[(j - 1) * GN] * 10 : 0; i < GN; i++) {
    let d = B90(HEIGHTS.charCodeAt(k++));
    if (d === 89) { p = B90(HEIGHTS.charCodeAt(k)) * 90 + B90(HEIGHTS.charCodeAt(k + 1)) - 4050; k += 2; } else p = Math.round(p) + d - 44;
    heights[j * GN + i] = p / 10;
  }
}
function openLand() {
  land = new Uint8Array(M * M);
  for (let k = 0, z = 0; k < LAND.length; k += 2) { const a = B90(LAND.charCodeAt(k)), n = (a % 22) * 90 + B90(LAND.charCodeAt(k + 1)); land.fill((a / 22) | 0, z, z + n); z += n; }
}
// The streets, link by link: { kind, half (m of tarmac to each side), name, e0, e1 (how many links meet at each end), wide (m from wall
// to wall), pts [x, y…] (tiles), len }, and which stretches pass by each chunk
function openStreets() {
  names = NAMES.split('|'); streets = []; cells = new Map();
  for (const s of STREETS.split(' ')) {
    const n = i => B90(s.charCodeAt(i)), big = i => n(i) * 8100 + n(i + 1) * 90 + n(i + 2) - 25000, two = i => n(i) * 90 + n(i + 1) - 4050;
    const e = n(4), S = { id: streets.length, kind: n(0), half: n(1) / 10, name: names[two(2)] || '', e0: (e / 9) | 0, e1: e % 9, wide: n(5) / 2, pts: null, len: 0 };
    let x = big(6), y = big(9);
    const p = [CITY.x + x / 10, CITY.y + y / 10];
    for (let i = 12; i < s.length; i += 4) { x += two(i); y += two(i + 2); p.push(CITY.x + x / 10, CITY.y + y / 10); }
    S.pts = Float64Array.from(p);
    const R = S.half + 4;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], ay = p[i + 1], bx = p[i + 2], by = p[i + 3], l = Math.hypot(bx - ax, by - ay), q = [S, ax, ay, bx, by, S.len, l];
      for (let cy = Math.floor((Math.min(ay, by) - R) / 16); cy <= Math.floor((Math.max(ay, by) + R) / 16); cy++) for (let cx = Math.floor((Math.min(ax, bx) - R) / 16); cx <= Math.floor((Math.max(ax, bx) + R) / 16); cx++) {
        const mx = cx * 16 + 8, my = cy * 16 + 8;
        if (off(mx, my, ax, ay, bx, by) > R + 11.4) continue;
        const k = cy * 65536 + cx, L = cells.get(k);
        if (L) L.push(q); else cells.set(k, [q]);
      }
      S.len += l;
    }
    streets.push(S);
  }
}
function off(x, y, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0; return Math.hypot(x - ax - t * dx, y - ay - t * dy); }

// Is (x, y) within the square the city is known in (m metres more)?
export const inCity = (x, y, m = 0) => Math.abs(x - CITY.x) < CITY.half + m && Math.abs(y - CITY.y) < CITY.half + m;
// The name of where one is in the city: the street's, or the last one by here; null out of its houses and streets
let last = '';
export function cityStreet(x, y) {
  if (!inCity(x, y) || landAt(x, y) === WILD) return null;
  const u = x - CITY.x, v = y - CITY.y;
  if (u > -16 && u < 38 && v > -17 && v < 13) return (last = 'Plaza Mayor');   // (a square, not the street nearest to its middle)
  const h = streetAt(x, y, 16);
  if (h && h.s.name) last = h.s.name;
  return last;
}
export const chunkInCity = (cx, cy) => inCity(cx * 16 + 8, cy * 16 + 8, 8);
// How much of the ground at (x, y) is the city's: 1 in it, 0 from REACH m on
export function cityWeight(x, y) {
  const e = Math.max(Math.abs(x - CITY.x), Math.abs(y - CITY.y));
  if (e >= REACH - 1) return 0;
  if (e <= MELT) return 1;
  const t = (REACH - 1 - e) / (REACH - 1 - MELT);
  return t * t * (3 - 2 * t);
}
// The real height of its ground (m over the sea), smooth between one known point and the next
export function cityHeight(x, y) {
  if (!heights) openHeights();
  const a = Math.max(0, Math.min(GN - 1.001, (x - CITY.x + REACH) / STEP)), b = Math.max(0, Math.min(GN - 1.001, (y - CITY.y + REACH) / STEP)), i = a | 0, j = b | 0, s = a - i, t = b - j, k = j * GN + i;
  return (heights[k] * (1 - s) + heights[k + 1] * s) * (1 - t) + (heights[k + GN] * (1 - s) + heights[k + GN + 1] * s) * t;
}
// The land h with the city's ground in it
export function cityGround(h, x, y) { const w = cityWeight(x, y); return w > 0 ? h + (cityHeight(x, y) - h) * w : h; }

const cellAt = (i, j) => (i < 0 || j < 0 || i >= M || j >= M ? WILD : land[j * M + i]);
export function landAt(x, y) {
  if (!inCity(x, y)) return WILD;
  if (!land) openLand();
  return cellAt(((x - CITY.x + CITY.half) / CELL) | 0, ((y - CITY.y + CITY.half) / CELL) | 0);
}
// How paved it is there, 0 to 1, smoothly from one piece of land to the next (for the paint)
export function pavedAt(x, y) {
  if (!inCity(x, y)) return 0;
  if (!land) openLand();
  const a = (x - CITY.x + CITY.half) / CELL - 0.5, b = (y - CITY.y + CITY.half) / CELL - 0.5, i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j, v = (p, q) => (cellAt(p, q) & 1);
  return (v(i, j) * (1 - s) + v(i + 1, j) * s) * (1 - t) + (v(i, j + 1) * (1 - s) + v(i + 1, j + 1) * s) * t;
}
export const allStreets = () => { if (!streets) openStreets(); return streets; };
// The stretches of street by a chunk: [[street, ax, ay, bx, by, metres along at a, length]…], or null
export function streetsIn(cx, cy) {
  if (!chunkInCity(cx, cy) && !inCity(cx * 16 + 8, cy * 16 + 8, 200)) return null;
  if (!cells) openStreets();
  return cells.get(cy * 65536 + cx) || null;
}
// The street nearest to (x, y) within reach m (its middle line), and how far off: HIT (reused), or null
const HIT = { s: null, d: 0, yaw: 0 };
export function streetAt(x, y, reach = 12) {
  const L = streetsIn(Math.floor(x / 16), Math.floor(y / 16));
  if (!L) return null;
  HIT.s = null; HIT.d = reach;
  for (const q of L) { const d = off(x, y, q[1], q[2], q[3], q[4]); if (d < HIT.d) { HIT.d = d; HIT.s = q[0]; HIT.yaw = Math.atan2(q[3] - q[1], q[4] - q[2]); } }
  return HIT.s ? HIT : null;
}
// Is tile (tx, ty) street, pavement or square (hard under the feet; nothing grows on it)? And on the tarmac or a road (for wheels)?
export function cityPaved(tx, ty) {
  if (!inCity(tx, ty, 200)) return false;
  return (landAt(tx + 0.5, ty + 0.5) & 1) === 1 || onTarmac(tx + 0.5, ty + 0.5, 0.6);
}
export function onTarmac(x, y, m = 0) {
  const L = streetsIn(Math.floor(x / 16), Math.floor(y / 16));
  if (!L) return false;
  for (const q of L) if (off(x, y, q[1], q[2], q[3], q[4]) < q[0].half + m) return true;
  return false;
}
// The city's own land: no orchards, bushes or wild grass on it (gen.js)
export const cityOwn = (tx, ty) => inCity(tx, ty, 200) && (landAt(tx + 0.5, ty + 0.5) !== WILD || cityPaved(tx, ty));

// ---------- the paint of the ground (ground.js paintPixels) ----------
const TAR = [74, 75, 78], TAR2 = [92, 92, 93], LINE = [214, 214, 208], KERB = [168, 164, 156], SLAB = [158, 152, 142], SLAB2 = [176, 168, 154], STONE = [170, 158, 138], DIRT = [138, 120, 92];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// The colour of the ground at (x, y), where the land's own is col; L: streetsIn of its chunk
export function cityPaint(x, y, col, L) {
  let d = 99, S = null, q0 = null, along = 0, over = 0;
  if (L) for (const q of L) {
    const dx = q[3] - q[1], dy = q[4] - q[2], l = q[6] || 1, t = Math.max(0, Math.min(1, ((x - q[1]) * dx + (y - q[2]) * dy) / (l * l))), D = Math.hypot(x - q[1] - t * dx, y - q[2] - t * dy), e = D - (q[0].kind === FOOT ? -0.3 : q[0].half);
    if (e < 0 && q[0].kind !== FOOT && S && S !== q[0] && d < 0) over++;
    if (e < d) { d = e; S = q[0]; q0 = q; along = q[5] + t * l; }
  }
  const p = pavedAt(x, y), n = vn(x * 0.35, y * 0.35, 5101), g = vn(x * 3.1, y * 3.1, 5102);
  if (S && S.kind !== FOOT && d < 0) {
    // (the tarmac: worn lighter where the wheels go, patched here and there; its lines; the crossings where streets meet)
    const D = d + S.half, off0 = Math.abs(D);
    let c = mix(TAR, TAR2, 0.25 + n * 0.45 + (g - 0.5) * 0.25);
    if (vn(x * 0.09 + 40, y * 0.09, 5103) > 0.78) c = mix(c, TAR, 0.6);
    if (!over) {
      const a = along, b = S.len - along, near = S.e0 > 2 ? a : 99, far = S.e1 > 2 ? b : 99, z = Math.min(near, far), wear = 0.55 + 0.35 * g;
      if (S.kind === ROAD) { if (off0 > S.half - 0.45 && off0 < S.half - 0.2) c = mix(c, LINE, wear * 0.8); if (off0 < 0.1 && along % 9 < 4) c = mix(c, LINE, wear); }
      else if (S.len > 26 && z > S.half + 3.4 && z < S.half + 6.6 && S.half >= 1.7) {   // (a zebra crossing, its bars along the street)
        const dx = q0[3] - q0[1], dy = q0[4] - q0[2], l = q0[6] || 1, side = ((x - q0[1]) * dy - (y - q0[2]) * dx) / l;
        if ((((side + 40) % 1) + 1) % 1 < 0.5 && off0 < S.half - 0.25) c = mix(c, LINE, wear);
      } else if (S.half >= 3 && z > S.half + 7.4 && off0 < 0.1 && along % 6 < 2.6) c = mix(c, LINE, wear * 0.9);
      else if (S.half >= 2.6 && z > S.half + 7 && z < S.half + 7.4 && off0 < S.half - 0.2) c = mix(c, LINE, wear * 0.8);   // (where one stops)
    }
    c.tar = true;
    return c;
  }
  if (S && S.kind === ROAD) return d < 1.6 && p < 0.5 ? mix(mix(DIRT, SLAB, n * 0.4), col, ss(0.3, 1.6, d + (g - 0.5) * 0.8)) : p >= 0.5 ? slab(x, y, n, g) : col;
  if (S && S.kind === STREET && d < 0.3) return mix(KERB, SLAB, (g - 0.5) * 0.5 + 0.2);
  if (p < 0.5 && !(S && S.kind === STREET && d < 2.4)) return p > 0.36 ? mix(col, KERB, 0.7) : col;   // (a garden or a field, with its kerb)
  if (S && S.kind === FOOT && d < 4) {   // (a street for walking: warm stone, in rows across, with its gutter in the middle)
    const row = Math.floor(along / 0.5), j = vn(row * 7.3, Math.floor(d * 1.6 + (row & 1) * 0.5) * 5.1, 5104);
    let c = mix(STONE, SLAB2, 0.2 + j * 0.8);
    if (d < 0.45) c = mix(c, KERB, 0.45);
    return mix(c, TAR2, (1 - n) * 0.12);
  }
  return slab(x, y, n, g);
}
// (slabs of half a metre, each its own shade, a darker row every four)
function slab(x, y, n, g) {
  const i = Math.floor(x * 2), j = Math.floor(y * 2), k = vn(i * 7.1 + 0.3, j * 7.7 + 0.2, 5105);
  let c = mix(SLAB, SLAB2, 0.15 + k * 0.7);
  if ((((i % 8) + 8) % 8) === 0 || (((j % 8) + 8) % 8) === 0) c = mix(c, KERB, 0.4);
  return mix(c, TAR2, (1 - n) * 0.2 + (g > 0.86 ? 0.12 : 0));
}
// ---------- on the maps (satpixels.js) ----------
const ROOFS = [[178, 122, 92], [190, 150, 118], [172, 160, 146], [186, 134, 100]], TREE = [96, 122, 74];
// The colour of a spot seen from above on a map whose px is s m wide, or null: the land's own
export function cityPx(x, y, s = 1) {
  if (!inCity(x, y, 150)) return null;
  const v = landAt(x, y);
  if (v === BUILT) return ROOFS[(vn(Math.floor(x / 14) * 3.3, Math.floor(y / 14) * 3.7, 5106) * 4) & 3];
  const L = streetsIn(Math.floor(x / 16), Math.floor(y / 16));
  if (L) for (const q of L) if (off(x, y, q[1], q[2], q[3], q[4]) < Math.max(q[0].half, s * 0.5)) return q[0].kind === FOOT ? STONE : [128, 128, 130];
  return v === PAVED ? [176, 170, 160] : v === GARDEN ? TREE : null;
}
