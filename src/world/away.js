// The other piece of land that is open: Madrigal de la Vera, in the Vera of Cáceres, at the foot of Gredos: its whole municipality, 468 km from the
// village. Too far for the numbers a tile is kept in (planet.js HALF), so it lies in an empty corner of the plane, out at sea past where one can
// sail, moved there as it is, tile by tile (sheets.js AWAY: where it truly is on the ball, its north, its sun). Here, its ground as every
// thread has it, and the line one can go as far as. Pure: the data (awaydata.js) and sums.
import { NEAR, BEYOND, LINE } from './awaydata.js';
import { isAway } from './sheets.js';

export { isAway };
export const AWAY_KM = 468;        // from the village, on the ball
export const AWAY_EDGE = 0;        // m one can go past the line of the municipality (there is a wall on it: boundary.js)
const B90 = c => (c > 92 ? c - 36 : c - 35);
function table(T) {
  const h = new Int16Array(T.w * T.h), S = T.z;
  for (let k = 0, z = 0, p = 0; k < S.length;) { const v = B90(S.charCodeAt(k++)); if (v < 88) h[z++] = p += v - 43; else { const q = B90(S.charCodeAt(k)) * 90 + B90(S.charCodeAt(k + 1)); k += 2; if (v === 88) { z += q; p = 0; } else h[z++] = p = q; } }
  return { x: T.x, y: T.y, w: T.w, h: T.h, step: T.step, z: h };
}
const near = table(NEAR), far = table(BEYOND), WX = new Float64Array(4), WY = new Float64Array(4);
const cubic = (o, t) => { const u = t * t, v = u * t; o[0] = (2 * u - t - v) / 2; o[1] = (3 * v - 5 * u + 2) / 2; o[2] = (4 * u + t - 3 * v) / 2; o[3] = (v - u) / 2; };   // (as earth.js landHeight)
function at(T, x, y) {
  const a = Math.max(1, Math.min(T.w - 2.001, (x - T.x) / T.step)), b = Math.max(1, Math.min(T.h - 2.001, (y - T.y) / T.step)), i = Math.floor(a), j = Math.floor(b);
  cubic(WX, a - i); cubic(WY, b - j);
  let s = 0;
  for (let r = 0; r < 4; r++) { const q = (j + r - 1) * T.w + i - 1; s += WY[r] * (WX[0] * T.z[q] + WX[1] * T.z[q + 1] + WX[2] * T.z[q + 2] + WX[3] * T.z[q + 3]); }
  return s > 0 ? s : 0;
}
// Is (x, y) where its ground is known point by point: where one goes, and some two km round it?
export const inNear = (x, y) => x > NEAR.x + 200 && y > NEAR.y + 200 && x < NEAR.x + (NEAR.w - 3) * NEAR.step && y < NEAR.y + (NEAR.h - 3) * NEAR.step;
// The height of its ground, m over the sea: there, and past it as far as one can see (some 40 km)
export const awayHeight = (x, y) => (inNear(x, y) ? at(near, x, y) : at(far, x, y));

// The line of the municipality: { d: metres to it, more than 0 inside, x, y: its nearest point } (the same object every time)
const N = LINE.length / 2, out = { d: 0, x: 0, y: 0 };
export function awayEdge(x, y) {
  let best = Infinity, odd = false;
  for (let i = 0, j = N - 1; i < N; j = i++) {
    const ax = LINE[j * 2], ay = LINE[j * 2 + 1], bx = LINE[i * 2], by = LINE[i * 2 + 1], ex = bx - ax, ey = by - ay;
    if ((ay > y) !== (by > y) && x < ax + ex * (y - ay) / ey) odd = !odd;
    const l = ex * ex + ey * ey, t = l ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l)) : 0, px = ax + ex * t, py = ay + ey * t, d = (x - px) * (x - px) + (y - py) * (y - py);
    if (d < best) { best = d; out.x = px; out.y = py; }
  }
  best = Math.sqrt(best); out.d = odd ? best : -best;
  return out;
}
export const AWAY_LINE = LINE;     // (for the maps: x, y…)
// Is (x, y) within what one can walk of it?
export const inAway = (x, y, m = AWAY_EDGE) => isAway(x, y) && awayEdge(x, y).d > -m;
// The nearest place to (x, y) that is: [x, y]
export function holdAway(x, y, m = AWAY_EDGE - 1) { const e = awayEdge(x, y); if (e.d > -m) return [x, y]; const k = m / -(e.d || 1e-6); return [e.x + (x - e.x) * k, e.y + (y - e.y) * k]; }
