// The city's bullring as a place to walk in: in by its great gate, along the passage under no roof to the sand, and up the stairs
// between the stands to the top. No bulls: nobody fights any here. How it is seen, three/monuments3d.js bullring(). In metres from CITY.
import { CITY, TURN } from './city.js';
import { dxOf } from './planet.js';
import { obb, bounds } from './fit.js';

const TAU = Math.PI * 2;
// x, z: its middle; R: its outer wall; r0: where the stands begin; n: its sides; sand, first: the sand's height and that of the first row
// (m over the sea); rows, rise: how many rows and how much each goes up; gate: the side that is its way in; way: the passage's floor, by its
// distance from the middle; hole: the gate's width and height; fence: the wooden ring round the sand
export const BULL = { id: '-6,-10/6', x: -336.0, z: -577.6, R: 45.6, r0: 27.5, n: 48, a0: TAU / 96 - TURN, top: 46.5, sand: 36, first: 37.86, rows: 11, rise: 0.764, gate: 37, way: [[27.5, 36.02], [31, 36.3], [34, 36.3], [49.9, 35.07]], hole: [3.4, 4.4], fence: 25, parts: [3, 5, 6, 9] };
export const RUN = (BULL.R - 1 - BULL.r0) / BULL.rows;   // m: how deep a row is
export const isStair = i => i !== BULL.gate && (i - BULL.gate + 96) % 8 === 4;
const END = BULL.first + BULL.rise * (BULL.rows - 1), LAST = BULL.R - 1 - RUN;
export const rowAt = r => Math.max(0, Math.min(BULL.rows - 1, Math.floor((r - BULL.r0) / RUN)));
export const treadOf = k => BULL.first + BULL.rise * k;
export const stairAt = r => Math.min(END, BULL.sand + (END - BULL.sand) * Math.max(0, r - BULL.r0) / (LAST - BULL.r0));
export const wayAt = r => { const W = BULL.way; if (r <= W[0][0]) return W[0][1]; for (let i = 1; i < W.length; i++) if (r <= W[i][0]) { const [a, p] = W[i - 1], [b, q] = W[i]; return p + (q - p) * (r - a) / (b - a); } return W.at(-1)[1]; };
// The side of the ring (u, v) from its middle is on, and how far out, square to that side
function sideOf(u, v) { const s = ((Math.atan2(u, v) - BULL.a0) / TAU + 2) % 1 * BULL.n, i = Math.floor(s), m = BULL.a0 + (i + 0.5) / BULL.n * TAU; return [i, u * Math.sin(m) + v * Math.cos(m), u * Math.cos(m) - v * Math.sin(m)]; }
const GM = BULL.a0 + (BULL.gate + 0.5) / BULL.n * TAU, APO = BULL.R * Math.cos(Math.PI / BULL.n), IN = r => r / Math.cos(Math.PI / BULL.n);
export function inBull(x, y, m = 0) { return Math.hypot(dxOf(x, CITY.x) - BULL.x, y - CITY.y - BULL.z) < BULL.R + m; }
// How high its floor is at (x, y), m over the sea; null: not in it
export function bullLvl(x, y) {
  const u = dxOf(x, CITY.x) - BULL.x, v = y - CITY.y - BULL.z;
  if (u * u + v * v > 2900) return null;
  // (the ramp before the gate, out in the street)
  const f = u * Math.sin(GM) + v * Math.cos(GM), w = u * Math.cos(GM) - v * Math.sin(GM);
  if (f >= APO) return f < BULL.way.at(-1)[0] && Math.abs(w) < BULL.hole[0] / 2 + 0.3 ? wayAt(f) : null;
  const [i, d] = sideOf(u, v), r = IN(d);
  if (r > BULL.R) return null;
  if (r <= BULL.r0) return BULL.sand;
  if (i === BULL.gate) return wayAt(r);
  if (isStair(i)) return stairAt(r);
  // (a row, and the step up to it, not all at once)
  const k = rowAt(r), into = r - BULL.r0 - k * RUN;
  return treadOf(k) - (k && into < 0.45 ? BULL.rise * (1 - into / 0.45) : 0);
}
// What one runs into: its wall but for the gate, the front of its stands, the wooden ring, and the sides of its stairs and of its passage
export function bullColliders() {
  const { n, a0, R, r0, gate, hole, fence, sand } = BULL, out = [], P = (a, r) => [CITY.x + BULL.x + Math.sin(a) * r, CITY.y + BULL.z + Math.cos(a) * r];
  const put = ([x0, y0], [x1, y1], th, tall) => { const l = Math.hypot(x1 - x0, y1 - y0), c = obb((x0 + x1) / 2, (y0 + y1) / 2, l / 2 + 0.03, th, Math.atan2(-(y1 - y0), x1 - x0)); out.push({ ...bounds(c), obb: c, wall: true, city: true, tall }); };
  const along = (p, q, s, t) => [[p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s], [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]];
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU, b = a0 + (i + 1) / n * TAU, W = [P(a, R - 0.5), P(b, R - 0.5)], l = 2 * (R - 0.5) * Math.sin(Math.PI / n), e = (1 - hole[0] / l) / 2;
    if (i === gate) { put(...along(...W, 0, e), 0.5, BULL.top); put(...along(...W, 1 - e, 1), 0.5, BULL.top); for (const g of [a, b]) for (const [p, q] of [[r0, 36], [36, R - 1]]) put(P(g, p), P(g, q), 0.12, treadOf(rowAt(q)) + 0.9); continue; }
    put(...W, 0.5, BULL.top);
    if (isStair(i)) { for (const g of [a, b]) put(P(g, r0), P(g, 38.5), 0.1, treadOf(rowAt(33))); continue; }
    put(P(a, r0), P(b, r0), 0.12, BULL.first + 0.5); put(P(a, fence), P(b, fence), 0.1, sand + 1.35);
  }
  return out;
}
