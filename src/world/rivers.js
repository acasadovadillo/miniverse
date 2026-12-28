// The rivers: their course, the level of their water and the ground round them (earth.js puts them in the land; riverdata.js has the data
// and says where they come from). Pure: the same on the main thread and in the workers.
//
// One height of water is not enough for a land that rises to 1,800 m: each stream carries its own level, baked so that it always falls
// towards the sea and never stands over its valley, and everybody asks for it here (waterY: the height of the water at a place, WATER_Y
// away from the rivers). Down a stream, calm pools with a short rapid between one and the next. The Mediterranean kind: a wide bed
// of gravel with little water in it; the small ones, only the gravel (the rain that fills them is not in the game yet).
// The course is the baked one bent a little with noise (invented: no data here knows a river's curves), never in the sea.
import { vnoise, smoothstep } from '../util.js';
import { STREAMS } from './riverdata.js';
import { AWAY_STREAMS } from './awayrivers.js';
import { WATER_Y } from './planet.js';
import { HX, HY, HOME_H } from './homeat.js';
import { bendBy, poolAt, POOL } from './gorge.js';

const PIECES = 6, REACH = 420, BEND = 70, CELL = 512;
const ax = [], ay = [], dx = [], dy = [], ll = [], la = [], drop = [], steps = [], part = [], sa = [], sd = [], of = [];
export const COURSES = [];   // (for the maps: { pts: [x, y, size…] } of each stream, from its spring down, without the bend)
STREAMS.concat(AWAY_STREAMS).forEach((q, r) => {
  const n = q.length / 4, X = [], Y = [], L = [], S = []; let x = 0, y = 0, l = 0;
  for (let i = 0; i < n; i++) { X.push((x += q[i * 4]) * 10); Y.push((y += q[i * 4 + 1]) * 10); L.push((l += q[i * 4 + 2]) / 10); S.push(q[i * 4 + 3]); }
  const pts = [X[0], Y[0], S[0]];
  for (let i = 0; i + 1 < n; i++) {   // (a smooth line through the points: Catmull-Rom, in straight pieces)
    const a = Math.max(0, i - 1), d = Math.min(n - 1, i + 2), len = Math.hypot(X[i + 1] - X[i], Y[i + 1] - Y[i]), fall = L[i] - L[i + 1];
    let px = X[i], py = Y[i];
    for (let k = 1; k <= PIECES; k++) {
      const t = k / PIECES, t2 = t * t, t3 = t2 * t, c = (A, B, C, D) => 0.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t2 + (3 * B - A - 3 * C + D) * t3);
      const x1 = k === PIECES ? X[i + 1] : c(X[a], X[i], X[i + 1], X[d]), y1 = k === PIECES ? Y[i + 1] : c(Y[a], Y[i], Y[i + 1], Y[d]), ex = x1 - px, ey = y1 - py, q2 = ex * ex + ey * ey;
      if (q2 < 1) continue;
      ax.push(px); ay.push(py); dx.push(ex); dy.push(ey); ll.push(q2); la.push(L[i]); drop.push(fall); steps.push(Math.max(1, Math.round(Math.max(len / 75, fall / 0.9)))); part.push(k - 1);
      sa.push(S[i] + (S[i + 1] - S[i]) * (k - 1) / PIECES); sd.push((S[i + 1] - S[i]) / PIECES); of.push(r); pts.push(x1, y1, S[i + 1]);
      px = x1; py = y1;
    }
  }
  COURSES.push({ pts });
});
// The pieces by squares (those that may count in each)
const cells = new Map(), FAR = REACH + BEND + CELL * 0.71, key = (i, j) => (i + 2048) * 4096 + j + 2048;
for (let s = 0; s < ax.length; s++) {
  const x0 = Math.min(ax[s], ax[s] + dx[s]) - FAR, x1 = Math.max(ax[s], ax[s] + dx[s]) + FAR, y0 = Math.min(ay[s], ay[s] + dy[s]) - FAR, y1 = Math.max(ay[s], ay[s] + dy[s]) + FAR;
  for (let j = Math.floor(y0 / CELL); j * CELL < y1; j++) for (let i = Math.floor(x0 / CELL); i * CELL < x1; i++) {
    const ex = (i + 0.5) * CELL - ax[s], ey = (j + 0.5) * CELL - ay[s], t = Math.max(0, Math.min(1, (ex * dx[s] + ey * dy[s]) / ll[s])), px = ex - t * dx[s], py = ey - t * dy[s];
    if (px * px + py * py > FAR * FAR) continue;
    const k = key(i, j), L = cells.get(k);
    if (L) L.push(s); else cells.set(k, [s]);
  }
}
// What the size of a stream (the root of the km² that drain into it) makes of it: half its water's width, in m (0: dry), and half its bed's
const waterOf = s => smoothstep(5.5, 8, s) * (0.7 + 0.1 * s), bedOf = s => 2 + 0.5 * s;

// The river near (x, y), or null: d (m to the middle of it), lv (its water's level over WATER_Y, m), hw and bed (half the width of the water
// and of the gravel there), fast (0 a pool … the m it falls in a rapid), of (which stream). The same object every time: it is not to be kept
const out = { x: NaN, y: NaN, hit: false, d: 0, lv: 0, hw: 0, bed: 0, fast: 0, of: 0 };
export function riverRaw(x, y) {
  if (out.x === x && out.y === y) return out.hit ? out : null;
  out.x = x; out.y = y; out.hit = false;
  const list = cells.get(key(Math.floor(x / CELL), Math.floor(y / CELL)));
  if (!list) return null;
  const own = bendBy(x, y);   // (0 where its true course is known: gorge.js)
  const qx = x + own * ((vnoise(x * 0.0043, y * 0.0043, 1601) - 0.5) * 100 + (vnoise(x * 0.019, y * 0.019, 1602) - 0.5) * 18), qy = y + own * ((vnoise(x * 0.0043, y * 0.0043, 1603) - 0.5) * 100 + (vnoise(x * 0.019, y * 0.019, 1604) - 0.5) * 18);
  let best = REACH * REACH, W = 0, lv = 0, sz = 0, fast = 0, who = -1;
  // (all the pieces near weigh in, the nearest by far the most: so the level has no step anywhere, nor where two streams meet)
  for (const s of list) {
    const ex = qx - ax[s], ey = qy - ay[s], t = Math.max(0, Math.min(1, (ex * dx[s] + ey * dy[s]) / ll[s])), px = ex - t * dx[s], py = ey - t * dy[s], d2 = px * px + py * py;
    if (d2 >= REACH * REACH) continue;
    if (d2 < best) { best = d2; who = of[s]; }
    const k = (1 - d2 / (REACH * REACH)) / (d2 + 3), w = k * k, v = (part[s] + t) / PIECES * steps[s], f = Math.floor(v), r = smoothstep(0.74, 1, v - f);
    W += w; lv += w * (la[s] - drop[s] * (f + r) / steps[s]); sz += w * (sa[s] + sd[s] * t); fast += w * (v - f > 0.74 ? drop[s] / steps[s] : 0);
  }
  if (who < 0) return null;
  const s = sz / W;
  out.hit = true; out.d = Math.sqrt(best); out.lv = lv / W; out.hw = waterOf(s); out.bed = bedOf(s); out.fast = fast / W; out.of = who;
  if (own < 1) { const p = poolAt(x, y); if (p) { out.d = p.d; out.hw = p.hw; out.bed = p.hw + 2; out.lv = POOL.lv; out.fast = 0; } }
  return out;
}

export const riverAt = (x, y) => riverRaw(x, y);

// The ground h that is there without the river, with its bed and its valley in it: the gravel, a low bank at its edges, and from there
// on as high, or as low, as the land is, but no steeper than a valley side
export function valley(r, h, x, y) {
  const g = r.d - r.hw, e = r.d - r.bed;
  if (e <= 0) { const w = Math.max(1, r.bed - r.hw), t = Math.max(0, g); return r.lv + 0.3 * smoothstep(0, w, t) + 0.3 * smoothstep(0, 3, t) * smoothstep(0.45, 0.8, vnoise(x * 0.11, y * 0.11, 1605)); }
  const bank = 0.3 + 0.7 * smoothstep(0, 5, e), up = bank + 0.04 * e + e * e / 560, low = bank - 0.015 * e - e * e / 2500;
  const v = Math.max(r.lv + low, Math.min(r.lv + up, h));
  return v + (h - v) * smoothstep(REACH * 0.7, REACH, r.d);
}
// (how much of the small invented hills is left near it)
export const hillsBy = r => smoothstep(0, 360, r.d - r.bed);

// Is (x, y) on the village's land (or some metres round it), where the water, its pool's, stands at its level?
const atHome = (x, y) => y > HY - 48 && y < HY + 34 && x > HX - 118 && x < HX + 83;
// The height of the water at (x, y): the sea's, the village pool's, or the river's that is near
export const waterY = (x, y) => { if (atHome(x, y)) return HOME_H + WATER_Y; const r = riverAt(x, y); return r && r.d < r.bed + 25 ? WATER_Y + r.lv : WATER_Y; };
// Where a ray (o, d: the camera's) meets the water, as { x, y, lv }, or null: the plane of the water near (x0, y0) first, and then that of
// where it falls, as a river's level is not the same all along
export function rayWater(ray, x0, y0) {
  let x = x0, y = y0, lv = 0;
  for (let i = 0; i < 4; i++) {
    const was = lv; lv = waterY(x, y);
    if (i && Math.abs(lv - was) < 0.01) break;
    if (!(ray.d[1] < -1e-3) || !(ray.o[1] > lv)) return null;
    const s = (lv - ray.o[1]) / ray.d[1]; x = ray.o[0] + ray.d[0] * s; y = ray.o[2] + ray.d[2] * s;
  }
  return { x, y, lv };
}
// Is there a river's water to be shown at (x, y) on a picture of px m a point? (the maps from far off: drawn at least as wide as a point, and
// the smaller ones only from closer)
export function riverShows(x, y, px) { if (px > REACH) return false; const r = riverAt(x, y); return !!r && r.hw > (px > 120 ? 3.8 : px > 40 ? 2.5 : 0.5) && r.d < Math.max(r.hw, px * 0.75); }
// The language key of the river (x, y) is in, its water or its gravel, or null: the Mijares by its name (the only one the data names), the rest as a riverbed
export const riverKey = (x, y) => { const r = riverAt(x, y); return r && r.d < r.bed ? (r.of === 0 ? 'place.mijares' : 'place.riverbed') : null; };
// How far the water near (x, y) stands over the sea's level (0 away from the rivers): what stands by its height over the water, a bridge or a jetty, is lifted by this
export const waterLift = (x, y) => waterY(x, y) - WATER_Y;
// Is (x, y), and r m round it, off every river's bed and banks?
export const offRivers = (x, y, r) => { const q = riverAt(x, y); return !q || q.d - r > q.bed + 12; };
