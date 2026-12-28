// The Alardos gorge by Madrigal de la Vera: its true ground (gorgedata.js), the pool people bathe in, held by a low dam, and the old bridge of one
// arch over it, which one walks over and swims under. Pure: the same on the main thread and in the workers; only `under` is the player's own.
// Metres from the city's middle (city.js CITY, written here again so as not to go round in circles), heights over the sea.
import { GORGE as G } from './gorgedata.js';
import { smoothstep } from '../util.js';

const CX = -22725, CY = -7032, B90 = c => (c > 92 ? c - 36 : c - 35);
let Z = null;
function heights() {
  Z = new Float32Array(G.w * G.h);
  for (let k = 0, n = 0, p = 0; k < G.z.length;) { const v = B90(G.z.charCodeAt(k++)); if (v < 88) p += v - 43; else { p = B90(G.z.charCodeAt(k)) * 90 + B90(G.z.charCodeAt(k + 1)); k += 2; } Z[n++] = G.from + p / 10; }
  return Z;
}
const X1 = G.x + (G.w - 1) * G.step, Y1 = G.y + (G.h - 1) * G.step, EDGE = 45;
// How much of its own ground (x, y) has: 1 in it, 0 out of it
export function gorgeBy(x, y) {
  const u = x - CX, v = y - CY, d = Math.min(u - G.x, X1 - u, v - G.y, Y1 - v);
  return d <= 0 ? 0 : smoothstep(0, EDGE, d);
}
const trueAt = (x, y) => { const H = Z || heights(), a = (x - CX - G.x) / G.step, b = (y - CY - G.y) / G.step, i = Math.min(G.w - 2, a | 0), j = Math.min(G.h - 2, b | 0), s = a - i, t = b - j, k = j * G.w + i; return (H[k] * (1 - s) + H[k + 1] * s) * (1 - t) + (H[k + G.w] * (1 - s) + H[k + G.w + 1] * s) * t; };
// The ground h with the gorge's in it. r: the river there (rivers.js riverRaw), bed: what its bed is there
export function gorgeGround(h, x, y, r, bed) {
  const w = gorgeBy(x, y);
  if (!w) return h;
  let g = trueAt(x, y);
  if (r) { const e = r.d - r.bed; g = e <= 0 ? bed() : Math.max(r.lv + 0.35, r.lv + 0.35 + (g - r.lv - 0.35) * smoothstep(0, 7, e)); }
  return h + (g - h) * w;
}
// How much a river bends of its own near (x, y): here, nothing; it goes where it truly goes
export function bendBy(x, y) { const u = Math.abs(x - CX - 76690), v = Math.abs(y - CY - 68720); return u > 900 || v > 900 ? 1 : smoothstep(420, 900, Math.hypot(u, v)); }

// The pool: along its middle, from its dam up, [x, y, half its width]
export const POOL = { lv: 363, way: [[76588.6, 68920.4, 8.5], [76599, 68916.4, 8.4], [76612, 68905, 10], [76630, 68891, 13.5], [76655, 68873, 12.5], [76672, 68856, 8.5], [76682, 68842, 4]] };
const pool = { d: 0, hw: 0 };
// Is (x, y) by it? { d: metres to its middle, hw: half its width there }, or null (the same object every time)
export function poolAt(x, y) {
  const u = x - CX, v = y - CY, W = POOL.way;
  if (u < 76570 || u > 76702 || v < 68822 || v > 68945) return null;
  if ((u - DAM.x) * DAM.fx + (v - DAM.y) * DAM.fy > 0.8) return null;   // (past the dam, the river goes on far below)
  let best = 1e9;
  for (let i = 0; i + 1 < W.length; i++) {
    const [ax, ay, a] = W[i], [bx, by, b] = W[i + 1], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, k = ((u - ax) * dx + (v - ay) * dy) / l;
    if (!i && k < 0 || i + 2 === W.length && k > 1) continue;
    const t = Math.max(0, Math.min(1, k)), d = Math.hypot(u - ax - dx * t, v - ay - dy * t);
    if (d < best) { best = d; pool.d = d; pool.hw = a + (b - a) * t; }
  }
  return best < pool.hw + 16 ? pool : null;
}

// ---------- the bridge ----------
// Along its axis, t from its middle (x, y), towards the far bank; u across it. W: half its width with its parapets; its arch from a to b,
// springing at y0 and r high; from t0 to t1 it stands over the ground
export const BRIDGE = { x: 76591.05, y: 68905.33, ux: 0.5062, uy: 0.8624, W: 1.95, IN: 1.55, t0: -17, t1: 32, a: 4.2, b: 21.4, y0: 363.2, r: 6.7 };
const DECK = [[-19, 366.2], [-13, 367.4], [-4, 369], [5, 370.5], [13, 371.2], [20, 371.1], [28, 370.6], [36, 370.9]];
const line = t => { let i = 0; while (i + 2 < DECK.length && t > DECK[i + 1][0]) i++; const [a, p] = DECK[i], [b, q] = DECK[i + 1]; return p + (q - p) * Math.max(0, Math.min(1, (t - a) / (b - a))); };
export const deckY = t => (line(t - 2) + 2 * line(t) + line(t + 2)) / 4;
export const archY = t => { const { a, b, y0, r } = BRIDGE, k = (2 * t - a - b) / (b - a); return Math.abs(k) >= 1 ? null : y0 + r * Math.sqrt(1 - k * k); };
export const onBridge = (x, y) => { const B = BRIDGE, u = x - CX - B.x, v = y - CY - B.y; if (Math.abs(u) > 40 || Math.abs(v) > 40) return null; const t = u * B.ux + v * B.uy, s = v * B.ux - u * B.uy; return t > B.t0 && t < B.t1 && Math.abs(s) < B.W ? t : null; };
// (nothing grows by it)
export const byBridge = (x, y) => { const B = BRIDGE, u = x - CX - B.x, v = y - CY - B.y; if (Math.abs(u) > 40 || Math.abs(v) > 40) return false; const t = u * B.ux + v * B.uy, s = v * B.ux - u * B.uy; return t > B.t0 - 4 && t < B.t1 + 4 && Math.abs(s) < 7; };
// under: the player is below it, at (x, y): it is not a floor for who stands there
export const STATE = { under: false, x: 0, y: 0 };
// The dam: its top, from f0 to f1 downstream of the pool's end, half as long as l; a low wall along its far edge
export const DAM = { top: POOL.lv + 0.42, f0: -0.6, f1: 2.7, l: 11, wall: 0.35, ...(([p, q]) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { x: p[0], y: p[1], fx: (p[0] - q[0]) / l, fy: (p[1] - q[1]) / l }; })(POOL.way) };
const onDam = (x, y) => { const u = x - CX - DAM.x, v = y - CY - DAM.y; if (Math.abs(u) > 12 || Math.abs(v) > 12) return false; const f = u * DAM.fx + v * DAM.fy; return f > DAM.f0 && f < DAM.f1 && Math.abs(v * DAM.fx - u * DAM.fy) < DAM.l; };
// How high one walks at (x, y) on them; null: not on them, or one is below
export function bridgeLvl(x, y) {
  const t = onBridge(x, y);
  if (t !== null && !(STATE.under && Math.abs(x - STATE.x) < 1.8 && Math.abs(y - STATE.y) < 1.8)) return deckY(t);
  return onDam(x, y) ? DAM.top : null;
}
// What one runs into: its parapets, for who is on it; its two feet and, always, the dam, for who is below. box: (x, y, half along, half across, ux, uy) → a collider
export function bridgeWalls(box) {
  const B = BRIDGE, up = [], down = [], P = (t, s) => [CX + B.x + B.ux * t - B.uy * s, CY + B.y + B.uy * t + B.ux * s], put = (L, a, b, s, h) => { for (let t = a, n = Math.ceil((b - a) / 3), d = (b - a) / n, i = 0; i < n; i++, t += d) L.push(box(...P(t + d / 2, s), d / 2 + 0.03, h, B.ux, B.uy)); };
  for (const e of [-1, 1]) put(up, -12, 29.5, e * (B.W + B.IN) / 2, (B.W - B.IN) / 2);
  put(down, B.t0 + 5, B.a, 0, B.W); put(down, B.b, B.t1 - 1, 0, B.W);
  return { up, down, dam: [-3, -1, 1, 3].map(k => { const h = DAM.l / 4, f = DAM.f1 - DAM.wall / 2; return box(CX + DAM.x + DAM.fx * f - DAM.fy * k * h, CY + DAM.y + DAM.fy * f + DAM.fx * k * h, h + 0.03, DAM.wall / 2, -DAM.fy, DAM.fx); }) };
}
