// What is on the Earth once and for all, as the planet is one and the same for every game: its towns and hamlets, the real ones of the land
// (localities.js, made by tools/towns/places.py), as the places the game has people in. Pure, and it reads nothing of the land.
import { LOCALITIES } from './localities.js';
import { AWAY_LOCALITIES } from './awayplaces.js';

export const HOME_WORLD = 20261216;    // gen.js WORLD_SEED, the seed they are made for (written out: gen.js would close a cycle)
export const HAMLET_CELL = 40;         // the side of a cell of hamlets, in chunks (sites.js): one a cell at most
const HALF = 128;
// A town: { i: its number, key: its chunk's, cx, cy, x, y (its middle, in a street), rank (0 a municipality's main town, 1 a town, 2 a hamlet, 3 a
// quarter), n (houses round it), name, yaw (which way its street goes), spots: [[x, y, yaw]…] open places by the street, doors: [[x, y (before
// it), x, y (the middle of its wall)]…] }
const cells = new Map(), byKey = new Map();
export const HAMLET_LIST = LOCALITIES.concat(AWAY_LOCALITIES).map((q, i) => {
  const [at, off, rank, n, name, deg, spots, doors] = q.split('|'), [cx, cy] = at.split(',').map(Number), [ox, oy] = off.split(',').map(Number), x = cx * 16 + ox, y = cy * 16 + oy;
  const list = s => s.split(';').map(o => o.split(',').map(Number));
  const h = { i, key: at, cx, cy, x, y, rank: +rank, n: +n, name, yaw: deg * Math.PI / 180, spots: list(spots).map(([a, b, r]) => [x + a / 2, y + b / 2, r / 10]), doors: list(doors).map(([a, b, c, d]) => [x + a / 2, y + b / 2, x + c / 2, y + d / 2]) };
  cells.set((Math.floor(cx / HAMLET_CELL) + HALF) * 1024 + Math.floor(cy / HAMLET_CELL) + HALF, h); byKey.set(at, h);
  return h;
});
export const hamletIn = (ix, iy) => cells.get((ix + HALF) * 1024 + iy + HALF);
export const townOf = key => byKey.get(key) || null;

// The outcrop of the cave nearest the village, put by hand: the plain is wide and the rock of the real hills starts some 6 km off. A hump
// of limestone with a steep side to the south, where the mouth is (sites.js). How much of it there is at (x, y), from 0 to 1 (rock: the
// bare rock round it too), and how high it is
export const CRAG = { x: -1495.5, y: -359.5, h: 6.5 };
export function cragAt(x, y, rock = false) {
  const ex = Math.abs(x - CRAG.x), n = CRAG.y - y;
  if (ex > 46 || n > 66 || n < -14) return 0;
  const wob = 1.6 * Math.sin(x * 0.31 + 1) + 1.1 * Math.sin(x * 0.83), s = (a, b, v) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  if (rock) return s(-12, -5, n) * (1 - s(24, 40, Math.hypot(ex, Math.max(0, n - 16) * 0.9) + wob));
  return s(0.2, 6.6, n + (ex > 2.5 ? wob * Math.min(1, (ex - 2.5) / 4) : 0) - ex * ex * 0.008) * (1 - s(8, 42, Math.hypot(ex, Math.max(0, n - 12) * 0.85) + wob));
}

// ---------- the roads ----------
// Their points as they are kept (roadnet.js): two letters a number (base 90, from '#' on, without the backslash), half metres from the one
// before, x and y, the first from (x, y)
const B90 = c => (c > 92 ? c - 36 : c - 35);
export function unpackPoints(s, x, y) {
  const n = s.length / 4, out = new Float64Array(n * 2);
  let a = Math.round(x * 2), b = Math.round(y * 2);
  for (let i = 0; i < n; i++) {
    a += B90(s.charCodeAt(i * 4)) * 90 + B90(s.charCodeAt(i * 4 + 1)) - 4050;
    b += B90(s.charCodeAt(i * 4 + 2)) * 90 + B90(s.charCodeAt(i * 4 + 3)) - 4050;
    out[i * 2] = a / 2; out[i * 2 + 1] = b / 2;
  }
  return out;
}
export function packPoints(p, x, y) {
  let s = '', a = Math.round(x * 2), b = Math.round(y * 2);
  const ch = v => { const c = v + 35; return String.fromCharCode(c >= 92 ? c + 1 : c); }, put = v => { const u = v + 4050; if (u < 0 || u >= 8100) throw new Error(`a step of ${v / 2} m`); s += ch(Math.floor(u / 90)) + ch(u % 90); };
  for (const [px, py] of p) { const u = Math.round(px * 2), v = Math.round(py * 2); put(u - a); put(v - b); a = u; b = v; }
  return s;
}
