// The towns: every village, town and city of the land one can go to, as it is, at its real place and size (docs/planes/PLAN-localidades.md),
// and all the streets, roads and tracks there are. Here, what every thread has to know of them: the height of a town's ground, what each
// piece of it is (paved, a garden, with a house over it) and its streets. Worked out by tools/towns from official data: the buildings of
// the Direccion General del Catastro, and the heights and the ways of the Instituto Geografico Nacional (assets/LICENCIAS.md).
// Pure: no game and no DOM. The houses themselves are in src/city.js.
//
// It comes by squares: a block is 2,048 m by 2,048, counted from CITY (metres from there are «local»); a region, 4 by 4 blocks, is a file
// (assets/towns/land), asked for before anything of that ground is worked out (needLand, fetchLand). What is asked of a region not here yet
// is answered as if it were open country. A block is opened when it is first wanted, and only the last ones used are kept open.
import { REGIONS, TOWNS_V, URBAN0, URBAN } from './townindex.js';
import { ONEWAY } from './oneway.js';
import { vnoise as vn } from '../util.js';

export const CITY = { x: -22725, y: -7032, half: 1700, name: 'Castelló de la Plana' };   // (its Plaza Mayor)
export const TURN = 1.06096;                   // how far its true east is turned from the x of the game, towards y (rad): sheets.js
export const BLOCK = 2048, SIDE = 4;           // m of a block; blocks of a region, each way
const RS = BLOCK * SIDE, GN = BLOCK / 16 + 1, CELL = 4, M = BLOCK / CELL, OPEN = 28, KEEP = 48;   // (the points of its grid of heights; the cells of its land; the blocks kept open, and the regions kept)
const B90 = c => (c > 92 ? c - 36 : c - 35);
// What a piece of land is (landAt)
export const WILD = 0, PAVED = 1, GARDEN = 2, BUILT = 3;
// The kinds of way: for walking (stone from wall to wall), a street with its tarmac and pavements, a road out of the houses, a dirt track
export const FOOT = 0, STREET = 1, ROAD = 2, TRACK = 3;

// ---------- the files ----------
const there = new Set(REGIONS), regions = new Map(), asked = new Map(), blocks = new Map(), num = (i, j) => (i + 512) * 1024 + j + 512;
let tick = 0, version = 0, lastK = -1, lastB = null;
export const landVersion = () => version;      // (goes up with each region that comes)
const at = new URL('../../assets/towns/', import.meta.url);
export const townUrl = f => new URL(`${f}?v=${TOWNS_V}`, at);
// The regions with something in them that a square of the world (tiles) needs and are not here: [their numbers…], or null
export function needLand(x0, y0, x1, y1) {
  let out = null;
  for (let j = Math.floor((y0 - CITY.y) / RS); j <= Math.floor((y1 - CITY.y) / RS); j++) for (let i = Math.floor((x0 - CITY.x) / RS); i <= Math.floor((x1 - CITY.x) / RS); i++) { const k = num(i, j); if (there.has(k) && !regions.has(k)) (out ||= []).push(k); }
  return out;
}
// They come: a promise. What cannot be had after some tries is taken for open country (told once, by who asks)
export function fetchLand(keys) { return Promise.all(keys.map(k => { let p = asked.get(k); if (!p) { p = one(k).finally(() => asked.delete(k)); asked.set(k, p); } return p; })); }
async function one(k) {
  const name = `land/${Math.floor(k / 1024) - 512}_${k % 1024 - 512}.bin`;
  for (let t = 0; ; t++) {
    try { const r = await fetch(townUrl(name)); if (!r.ok) throw new Error(`${name}: ${r.status}`); return putLand(k, await r.arrayBuffer()); }
    catch (e) { if (t >= 4) { console.warn('Towns:', e); putLand(k, null); return; } await new Promise(r => setTimeout(r, 400 * 2 ** t)); }
  }
}
// Who keeps something worked out from the land is told of the square [x0, y0, x1, y1] (tiles) where some has just come: what it had of it is old
const told = new Set();
export function onLand(fn) { told.add(fn); return () => told.delete(fn); }
// (the same for a map by chunk, whose keys begin "cx,cy": is there any in it? They go)
export function forget(M, [x0, y0, x1, y1]) {
  let n = 0;
  if (M) for (const k of M.keys()) { const c = k.indexOf(','), x = +k.slice(0, c) * 16, y = parseInt(k.slice(c + 1), 10) * 16; if (x > x0 - 48 && x < x1 + 32 && y > y0 - 48 && y < y1 + 32) { M.delete(k); n++; } }
  return n;
}
// (also for who has the file by other means: the tests)
export function putLand(k, buf) {
  regions.set(k, buf && new Uint8Array(buf)); version++;
  const i = (Math.floor(k / 1024) - 512) * SIDE, j = (k % 1024 - 512) * SIDE;
  for (let b = 0; b < SIDE; b++) for (let a = 0; a < SIDE; a++) blocks.delete(num(i + a, j + b));
  if (regions.size > KEEP) for (const q of regions.keys()) { if (q !== k) { regions.delete(q); break; } }
  lastK = -1; masks.clear();
  const x = i * BLOCK + CITY.x, y = j * BLOCK + CITY.y;
  for (const fn of told) fn([x, y, x + RS, y + RS]);
}
// The block (i, j), opened: null, nothing in it (or not here yet)
function block(i, j) {
  const k = num(i, j);
  if (k === lastK) return lastB;
  let b = blocks.get(k);
  if (b === undefined) {
    const I = Math.floor(i / SIDE), J = Math.floor(j / SIDE), R = regions.get(num(I, J));
    if (!R) return null;
    const n = (j - J * SIDE) * SIDE + i - I * SIDE, D = new DataView(R.buffer), from = D.getUint32(n * 4, true), to = D.getUint32(n * 4 + 4, true);
    b = to > from ? open(R, from, i, j) : null;
    blocks.set(k, b);
    if (blocks.size > OPEN * 3) shut();
  }
  if (b) b.used = ++tick;
  lastK = k; lastB = b;
  return b;
}
function shut() {
  const L = [...blocks].filter(q => q[1]).sort((a, b) => b[1].used - a[1].used);
  blocks.clear();
  for (const [k, b] of L.slice(0, OPEN)) blocks.set(k, b);
}
// How a block is written: tools/towns/bake.py
function open(S, k, i, j) {
  const T = new TextDecoder(), uv = () => { let v = 0, s = 0, c; do { c = S[k++]; v += (c & 127) * 2 ** s; s += 7; } while (c & 128); return v; }, vi = () => { const v = uv(); return v & 1 ? -(v + 1) / 2 : v / 2; };
  const b = { i, j, x: CITY.x + i * BLOCK, y: CITY.y + j * BLOCK, houses: S[k++] === 1, w: null, h: null, land: null, streets: [], cells: new Map(), edge: null, used: 0 };
  if (S[k++]) {
    const w = (b.w = new Uint8Array(GN * GN)), h = (b.h = new Float32Array(GN * GN));
    for (let z = 0; z < w.length;) { const v = uv(), n = Math.floor(v / 9); w.fill(v % 9, z, z + n); z += n; }
    for (let z = 0, p = 0; z < w.length; z++) if (w[z]) h[z] = (p += vi()) / 10;
  }
  const runs = uv();
  if (runs > 1) { b.land = new Uint8Array(M * M); for (let r = 0, z = 0; r < runs; r++) { const v = uv(), n = v >> 2; if (v & 3) b.land.fill(v & 3, z, z + n); z += n; } } else uv();
  const names = []; for (let n = uv(); n > 0; n--) { const l = uv(); names.push(l ? T.decode(S.subarray(k, k + l)) : ''); k += l; }
  // (the ways, link by link: { kind, half (m of tarmac to each side), name, e0, e1 (how many links meet at each end), wide (m from wall to
  // wall), pts [x, y…] (tiles), len }, and which stretches pass by each chunk)
  for (let n = uv(), id = 0; id < n; id++) {
    const kind = uv(), half = uv() / 10, name = names[uv()] || '', e = uv(), wide = uv() / 2, c = uv(), p = new Float64Array(c * 2), s = { id, kind, half, name, e0: (e / 9) | 0, e1: e % 9, wide, pts: p, len: 0 };
    for (let q = 0, x = 0, y = 0; q < c; q++) { p[q * 2] = b.x + (x += vi()) / 10; p[q * 2 + 1] = b.y + (y += vi()) / 10; }
    const R = half + 4;
    for (let q = 0; q + 3 < p.length; q += 2) {
      const ax = p[q], ay = p[q + 1], bx = p[q + 2], by = p[q + 3], l = Math.hypot(bx - ax, by - ay), g = [s, ax, ay, bx, by, s.len, l];
      for (let cy = Math.floor((Math.min(ay, by) - R) / 16); cy <= Math.floor((Math.max(ay, by) + R) / 16); cy++) for (let cx = Math.floor((Math.min(ax, bx) - R) / 16); cx <= Math.floor((Math.max(ax, bx) + R) / 16); cx++) {
        if (off(cx * 16 + 8, cy * 16 + 8, ax, ay, bx, by) > R + 11.4) continue;
        const z = cy * 65536 + cx, L = b.cells.get(z);
        if (L) L.push(g); else b.cells.set(z, [g]);
      }
      s.len += l;
    }
    b.streets.push(s);
  }
  return b;
}
// What fn says of the land as if there were no town on it: the same at any time, whatever has come of the files (the sites, sites.js)
let bare = 0;
export function inCountry(fn) { bare++; try { return fn(); } finally { bare--; } }
const blockAt = (x, y) => bare ? null : block(Math.floor((x - CITY.x) / BLOCK), Math.floor((y - CITY.y) / BLOCK));
function off(x, y, ax, ay, bx, by) { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l)) : 0; return Math.hypot(x - ax - t * dx, y - ay - t * dy); }
// Has the block (i, j) houses (a file of its own)? false too while its region is not here
export const blockHouses = (i, j) => !!block(i, j)?.houses;

// ---------- the land ----------
// Is (x, y) in a block with a town in it, or within m metres of one?
export function inCity(x, y, m = 0) {
  if (blockAt(x, y)?.land) return true;
  return m > 0 && !!(blockAt(x - m, y)?.land || blockAt(x + m, y)?.land || blockAt(x, y - m)?.land || blockAt(x, y + m)?.land);
}
export const chunkInCity = (cx, cy) => !!blockAt(cx * 16 + 8, cy * 16 + 8)?.land;
// The land h with a town's own ground in it, where there is one. base: the height the real land has there by the coarse data (earth.js)
export function cityGround(h, x, y, base) {
  const b = blockAt(x, y);
  if (!b?.w) return h;
  const u = (x - b.x) / 16, v = (y - b.y) / 16, i = u | 0, j = v | 0, k = j * GN + i, W = b.w, a = W[k], c = W[k + 1], d = W[k + GN], e = W[k + GN + 1];
  if (!(a | c | d | e)) return h;
  const s = u - i, t = v - j, w = ((a * (1 - s) + c * s) * (1 - t) + (d * (1 - s) + e * s) * t) / 8, H = b.h;
  return h + (base() + (H[k] * (1 - s) + H[k + 1] * s) * (1 - t) + (H[k + GN] * (1 - s) + H[k + GN + 1] * s) * t - h) * w;
}
const cellOf = (x, y) => { const b = blockAt(x, y); return b?.land ? b.land[((y - b.y) / CELL | 0) * M + ((x - b.x) / CELL | 0)] : WILD; };
export const landAt = cellOf;
// How paved it is there, 0 to 1, smoothly from one piece of land to the next (for the paint)
export function pavedAt(x, y) {
  const a = (x - CITY.x) / CELL - 0.5, b = (y - CITY.y) / CELL - 0.5, i = Math.floor(a), j = Math.floor(b), s = a - i, t = b - j, v = (p, q) => cellOf(CITY.x + (p + 0.5) * CELL, CITY.y + (q + 0.5) * CELL) & 1;
  return (v(i, j) * (1 - s) + v(i + 1, j) * s) * (1 - t) + (v(i, j + 1) * (1 - s) + v(i + 1, j + 1) * s) * t;
}
// Is there a town at (x, y)? (of all the land, at any time: squares of 64 m with ten houses or more round them; for the maps from afar)
let urban = null;
export function townAt(x, y) {
  if (!urban) { urban = new Set(); for (let k = 0, p = URBAN0; k < URBAN.length;) { let v = B90(URBAN.charCodeAt(k++)); if (v === 89) { v = B90(URBAN.charCodeAt(k)) * 8100 + B90(URBAN.charCodeAt(k + 1)) * 90 + B90(URBAN.charCodeAt(k + 2)); k += 3; } urban.add(p += v); } }
  return urban.has((Math.floor((y - CITY.y) / 64) + 2048) * 4096 + Math.floor((x - CITY.x) / 64) + 2048);
}

// ---------- the ways ----------
// The stretches of way by a chunk: [[street, ax, ay, bx, by, metres along at a, length]…], or null
export function streetsIn(cx, cy) {
  const b = blockAt(cx * 16 + 8, cy * 16 + 8), z = cy * 65536 + cx;
  // (by the side of its block, those of the next one too)
  const u = cx * 16 - CITY.x, v = cy * 16 - CITY.y, m = 24, ex = u - Math.floor(u / BLOCK) * BLOCK, ey = v - Math.floor(v / BLOCK) * BLOCK;
  if (ex > m && ey > m && ex < BLOCK - 16 - m && ey < BLOCK - 16 - m) return b?.cells.get(z) || null;
  const had = b?.edge?.get(z);
  if (had !== undefined) return had;
  let L = null; const i = Math.floor((cx * 16 + 8 - CITY.x) / BLOCK), j = Math.floor((cy * 16 + 8 - CITY.y) / BLOCK);
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const o = block(i + p, j + q)?.cells.get(z); if (o) L = L ? L.concat(o) : o; }
  if (b) { if (b.edgeV !== version) { b.edge = new Map(); b.edgeV = version; } b.edge.set(z, L); }
  return L;
}
// The street (a road, a track) nearest to (x, y) within reach m (its middle line), and how far off: HIT (reused), or null
const HIT = { s: null, d: 0, yaw: 0, side: 0 };
export function streetAt(x, y, reach = 12, track = false) {
  const L = streetsIn(Math.floor(x / 16), Math.floor(y / 16));
  if (!L) return null;
  HIT.s = null; HIT.d = reach;
  for (const q of L) { if (q[0].kind === TRACK && !track) continue; const d = off(x, y, q[1], q[2], q[3], q[4]); if (d < HIT.d) { HIT.d = d; HIT.s = q[0]; HIT.yaw = Math.atan2(q[3] - q[1], q[4] - q[2]); HIT.side = ((x - q[1]) * (q[4] - q[2]) - (y - q[2]) * (q[3] - q[1])) / (q[6] || 1); } }
  return HIT.s ? HIT : null;
}
// The streets of the block (x, y) is in
export const streetsBy = (x, y) => blockAt(x, y)?.streets || [];
// Is tile (tx, ty) street, pavement or square (hard under the feet; nothing grows on it)? And on the tarmac or a road (for wheels)?
export const cityPaved = (tx, ty) => (cellOf(tx + 0.5, ty + 0.5) & 1) === 1 || onTarmac(tx + 0.5, ty + 0.5, 0.6);
export function onTarmac(x, y, m = 0) {
  const L = streetsIn(Math.floor(x / 16), Math.floor(y / 16));
  if (!L) return false;
  for (const q of L) if (q[0].kind !== TRACK && off(x, y, q[1], q[2], q[3], q[4]) < q[0].half + m) return true;
  return false;
}
// Metres from (x, y) to the edge of the nearest way, less than 0 on it (99: none by). For the ground: where one crosses a river it goes over
// it on a bank of its own (earth.js)
export function wayAt(x, y) {
  const L = streetsIn(Math.floor(x / 16), Math.floor(y / 16));
  let d = 99;
  if (L) for (const q of L) { const e = off(x, y, q[1], q[2], q[3], q[4]) - Math.max(1.4, q[0].half); if (e < d) d = e; }
  return d;
}
// A town's own land: no orchards, bushes or wild grass on it (gen.js)
export const cityOwn = (tx, ty) => cellOf(tx + 0.5, ty + 0.5) !== WILD || onTarmac(tx + 0.5, ty + 0.5, 0.6);
// The bits of each tile of a chunk (ON: the way itself; CLEAR: its sides, where nothing big grows), or null: none
export const ON = 1, CLEAR = 2;
const masks = new Map();
export function wayMask(cx, cy) {
  const L = streetsIn(cx, cy);
  if (!L) return null;
  const k = cy * 65536 + cx, had = masks.get(k);
  if (had?.L === L) return had.m;
  const m = new Uint8Array(256); let any = false;
  for (const [s, ax, ay, bx, by] of L) for (let t = 0; t < 256; t++) { const d = off(cx * 16 + (t & 15) + 0.5, cy * 16 + (t >> 4) + 0.5, ax, ay, bx, by) - Math.max(1, s.half); if (d < 1.7) { any = true; m[t] |= d < 0.35 ? ON | CLEAR : CLEAR; } }
  if (masks.size > 1200) masks.clear();
  masks.set(k, { L, m: any ? m : null });
  return any ? m : null;
}
export const wayBits = (tx, ty) => { const m = wayMask(Math.floor(tx / 16), Math.floor(ty / 16)); return m ? m[((ty % 16 + 16) % 16) * 16 + (tx % 16 + 16) % 16] : 0; };

// The name of where one is in a town: the street's, or the last one by here; null out of its houses and streets
let last = '', lastT = 0;
export function cityStreet(x, y) {
  if (landAt(x, y) === WILD) { if (++lastT > 60) last = ''; return null; }
  lastT = 0;
  const u = x - CITY.x, v = y - CITY.y, a = u * 0.488 + v * 0.8728, b = v * 0.488 - u * 0.8728;
  if (a > -16 && a < 38 && b > -17 && b < 13) return (last = 'Plaza Mayor');   // (a square, not the street nearest to its middle)
  const h = streetAt(x, y, 16);
  if (h && h.s.name) last = h.s.name;
  return last;
}

// ---------- which way one drives, and where cars are parked ----------
// Of a street: { one: 0 both ways, 1 only along its points, -1 only against them; park: 1 cars parked on its right, 2 on its left, 3 both }.
// The narrow ones are one way, and part of the wide; the same all along a street, by its name. For the lines painted on it, the traffic
// and the parked cars (streetnet.js)
export const PARK_W = 2.05, SLOT = 5.7;   // m wide, and long, a place to park
export function wayOf(s) {
  if (s.way) return s.way;
  let w = wayWanted(s);
  // (only where one still gets everywhere, and out again: at random they shut off half the centre. tools/towns/oneway.mjs works out which)
  if (w.one) { const o = oneWay(s); w = o ? { one: w.one * o, park: o > 0 || w.park === 3 || !w.park ? w.park : 3 - w.park } : { one: 0, park: 0 }; }
  return (s.way = w);
}
// Its number among the one way ones: by its two ends
export const wayKey = s => { const p = s.pts, n = p.length, r = v => Math.round(v * 10); return ((Math.imul(r(p[0]), 73856093) ^ Math.imul(r(p[1]), 19349663) ^ Math.imul(r(p[n - 2]), 83492791) ^ Math.imul(r(p[n - 1]), 50331653)) >>> 0) % 531441000; };
let ones = null;
// (1: the way it would like; -1: the other; 0: both)
function oneWay(s) {
  if (!ones) { ones = new Set(); for (let k = 0, v = 0; k < ONEWAY.length;) { let d = 0, c; do { c = B90(ONEWAY.charCodeAt(k++)); d = d * 45 + c % 45; } while (c >= 45); ones.add(v += d); } }
  const k = wayKey(s) * 2;
  return ones.has(k) ? 1 : ones.has(k + 1) ? -1 : 0;
}
export function wayWanted(s) {
  if (s.kind !== STREET) return { one: 0, park: 0 };
  let h = 11; if (s.name) for (let i = 0; i < s.name.length; i++) h = (Math.imul(h, 33) ^ s.name.charCodeAt(i)) >>> 0; else h = (Math.imul(Math.round(s.pts[0]), 73856093) ^ Math.imul(Math.round(s.pts[1]), 19349663)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 2246822519) >>> 0; const r = (h % 1000) / 1000, p = s.pts, n = p.length;
  if (s.half >= 3 && r > 0.42) return { one: 0, park: 0 };
  // (its direction: by the axis of the plan it goes nearest to, so that all its links agree)
  const dx = p[n - 2] - p[0], dy = p[n - 1] - p[1], a = dx * 0.88 + dy * 0.47, b = dy * 0.88 - dx * 0.47, along = Math.abs(a) > Math.abs(b) ? a : b * (h & 4096 ? 1 : -1);
  const one = (along >= 0) === !!(h & 8192) ? 1 : -1, side = (h & 16384 ? 1 : 2);
  const park = s.half < 2.3 || s.len < 24 ? 0 : s.half >= 3.5 ? 3 : one > 0 ? side : 3 - side;
  return { one, park };
}
// Its places to park, along it: { m0 (where the first begins), n } (of each side that has them), or null
export function parkOf(s) {
  if (s.places !== undefined) return s.places;
  if (!wayOf(s).park) return (s.places = null);
  const a = s.e0 > 2 ? s.half + 9 : 3, b = s.len - (s.e1 > 2 ? s.half + 9 : 3), n = Math.floor((b - a) / SLOT);
  return (s.places = n > 0 ? { m0: (a + b - n * SLOT) / 2, n } : null);
}

// ---------- the paint of the ground (ground.js paintPixels) ----------
const TAR = [74, 75, 78], TAR2 = [92, 92, 93], LINE = [214, 214, 208], KERB = [168, 164, 156], SLAB = [158, 152, 142], SLAB2 = [176, 168, 154], STONE = [170, 158, 138], DIRT = [138, 120, 92];
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t], ss = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
// The colour of the ground at (x, y), where the land's own is col; L: streetsIn of its chunk
export function cityPaint(x, y, col, L) {
  let d = 99, S = null, q0 = null, along = 0, over = 0;
  if (L) for (const q of L) {
    if (q[0].kind === TRACK) continue;   // (ground.js paints those)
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
      } else {
        const w = wayOf(S), P = parkOf(S), D1 = ((y - q0[2]) * (q0[3] - q0[1]) - (x - q0[1]) * (q0[4] - q0[2])) / (q0[6] || 1);   // (m to its right)
        if (S.half >= 3 && !w.one && z > S.half + 7.4 && off0 < 0.1 && a % 6 < 2.6) c = mix(c, LINE, wear * 0.9);
        // (where one stops: only across the lane of those who arrive)
        else if (S.half >= 2.6 && z > S.half + 7 && z < S.half + 7.4 && off0 < S.half - 0.2 && (w.one ? (w.one > 0) === (far < near) : (D1 > 0) === (far < near))) c = mix(c, LINE, wear * 0.8);
        else if (P && (D1 > 0 ? w.park & 1 : w.park & 2) && a > P.m0 - 0.05 && a < P.m0 + P.n * SLOT + 0.05) {   // (the places to park)
          const e1 = S.half - off0, m = (a - P.m0) % SLOT;
          if (e1 < PARK_W && (e1 > PARK_W - 0.1 || m < 0.06 || m > SLOT - 0.06)) c = mix(c, LINE, wear * 0.75);
        }
      }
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
  const v = landAt(x, y);
  if (v === BUILT) return ROOFS[(vn(Math.floor(x / 14) * 3.3, Math.floor(y / 14) * 3.7, 5106) * 4) & 3];
  const L = streetsIn(Math.floor(x / 16), Math.floor(y / 16));
  let c = null;
  if (L) for (const q of L) if (off(x, y, q[1], q[2], q[3], q[4]) < Math.max(q[0].half, s * 0.5)) { if (q[0].kind !== TRACK) return q[0].kind === FOOT ? STONE : [128, 128, 130]; c = DIRT; }
  return c || (v === PAVED ? [176, 170, 160] : v === GARDEN ? TREE : null);
}
