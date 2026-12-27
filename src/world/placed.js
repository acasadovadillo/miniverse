// What was put on the Earth once and for all, as the planet is one and the same for every game: the hamlets, each with the height of its
// ground, and the roads between them (placesdata.js, made by tools/places.sh from the land itself). Pure, and it reads nothing of the
// land: earth.js asks it for the level ground of the hamlets.
import { HAMLETS, ROADS } from './placesdata.js';
import { CITY_ROADS } from './cityroads.js';

export const HOME_WORLD = 20261216;    // gen.js WORLD_SEED, the seed they are made for (written out: gen.js would close a cycle)
export const HAMLET_CELL = 40;         // the side of a cell of hamlets, in chunks (sites.js): one a cell at most
const SIDE = HAMLET_CELL * 16, HALF = 128, FLAT = 27, SKIRT = 35;
// (a cell → its hamlet: { i: its number, cx, cy: its chunk, z: how high its ground is, m })
const cells = new Map(), list = [];
for (const q of HAMLETS ? HAMLETS.split(';') : []) {
  const [cx, cy, z] = q.split(',').map(Number), h = { i: list.length, cx, cy, z: z / 4, x: cx * 16 + 8.5, y: cy * 16 + 8.5 };
  list.push(h);
  cells.set((Math.floor(cx / HAMLET_CELL) + HALF) * 1024 + Math.floor(cy / HAMLET_CELL) + HALF, h);
}
export const HAMLET_LIST = list;
export const hamletIn = (ix, iy) => cells.get((ix + HALF) * 1024 + iy + HALF);
// The ground h with the level ground of the hamlet near (x, y) in it: flat under its houses, and gently back to the land round them
export function terrace(h, x, y) {
  const q = cells.get((Math.floor(x / SIDE) + HALF) * 1024 + Math.floor(y / SIDE) + HALF);
  if (!q) return h;
  const ex = Math.max(0, Math.abs(x - q.x) - FLAT), ey = Math.max(0, Math.abs(y - q.y) - FLAT);
  if (ex >= SKIRT || ey >= SKIRT) return h;
  const t = Math.sqrt(ex * ex + ey * ey) / SKIRT;
  return t >= 1 ? h : q.z + (h - q.z) * t * t * (3 - 2 * t);
}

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
// Each as it is kept: [end, end, the points, the bridges, the stretches that are not there]. An end: the number of a hamlet, or the id
// of another node (roads.js: 'home', a landmark's). Points: two letters a number (base 90, from '#' on, without the backslash), half metres from the
// one before, x and y, the first from the end's own middle (of 'home' or a landmark, from HOME_AT or its own)
export const PACKED = ROADS.concat(CITY_ROADS);   // (and those that come into the city: cityroads.js)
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
