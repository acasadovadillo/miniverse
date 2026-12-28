// The land: the real Earth, as far as 107 km from the village (42 more than one can go: planet.js LIMIT). biomes.js gives it to everybody
// who asks for the climate, the biome, the height or the water, on the main thread and in the workers alike. Pure: the seed and the data,
// no game and no DOM, and only sums, products and roots, so that every machine has the same ground.
//
// What is real (earthdata.js): the height of the land up to 66 km from home, a point every 128 m (worked out from the MDT25 of the Instituto
// Geografico Nacional, CC BY 4.0 scne.es), and its coast line, from the same; past that and under the sea, the squares of 1 arc minute of
// ETOPO 2022 (NOAA, CC0). Both joined by a smooth surface. The towns bring a finer ground of their own (towns.js).
// The rivers (rivers.js): where that relief drains, each with its water at its own level.
// What is invented, as there is no finer data: all that is smaller than that. The small ravines of the hills (some 170 m apart) and the small
// undulation of the ground, the beach's width, the rock, the woods, the scrub and the orchards.
import { vnoise, smoothstep, ihash, lerp } from '../util.js';
import { CENTER, homeDist } from './village.js';
import { HOME_H } from './homeat.js';
import { B } from './biomes.js';
import { GRID, LAND, COAST } from './earthdata.js';
import { riverRaw, valley, hillsBy } from './rivers.js';
import { isAway, awayHeight } from './away.js';
import { gorgeBy, gorgeGround } from './gorge.js';
import { cityGround, inCity, landAt, inCountry, wayAt } from './city.js';

// The height at (x, y) by the squares of ETOPO, metres (below 0: the sea bed): the cubic B-spline of earthdata.js
const { w: GW, h: GH } = GRID, GC = Float64Array.from(GRID.c), WX = new Float64Array(4), WY = new Float64Array(4);
const weights = (o, t) => { const u = 1 - t; o[0] = u * u * u / 6; o[1] = (3 * t * t * t - 6 * t * t + 4) / 6; o[2] = (3 * u * u * u - 6 * u * u + 4) / 6; o[3] = t * t * t / 6; };
// (a polynomial in two: a row of terms for each power of x)
// (by index, not destructured: the pattern walks the array's iterator, an object made at each of the thousands of calls a chunk asks)
const poly = (P, x, y) => P[0] + y * (P[1] + y * (P[2] + y * (P[3] + y * P[4]))) + x * (P[5] + y * (P[6] + y * (P[7] + y * P[8])) + x * (P[9] + y * (P[10] + y * P[11]) + x * (P[12] + y * P[13] + x * P[14])));
export function farHeight(x, y) {
  const X = x / 1e5, Y = y / 1e5, fx = Math.max(1, Math.min(GW - 2.001, poly(GRID.col, X, Y))), fy = Math.max(1, Math.min(GH - 2.001, poly(GRID.row, X, Y))), i = Math.floor(fx), j = Math.floor(fy);
  weights(WX, fx - i); weights(WY, fy - j);
  let s = 0;
  for (let b = 0; b < 4; b++) { const q = (j + b - 1) * GW + i - 1; s += WY[b] * (WX[0] * GC[q] + WX[1] * GC[q + 1] + WX[2] * GC[q + 2] + WX[3] * GC[q + 3]); }
  return s;
}

// The heights of the land every STEP m, metres. As they are kept: 90 signs, each a step from the one before (-43 to 44), or 88 and so many
// zeros (the sea) in two signs, or 89 and a height in two
const { n: LN, step: STEP, x: LX, y: LY } = LAND, LH = new Int16Array(LN * LN), B90 = c => (c > 92 ? c - 36 : c - 35);
for (let k = 0, z = 0, p = 0, S = LAND.z; k < S.length;) {
  const v = B90(S.charCodeAt(k++));
  if (v < 88) LH[z++] = p += v - 43; else { const q = B90(S.charCodeAt(k)) * 90 + B90(S.charCodeAt(k + 1)); k += 2; if (v === 88) { z += q; p = 0; } else LH[z++] = p = q; }
}
const cubic = (o, t) => { const u = t * t, v = u * t; o[0] = (2 * u - t - v) / 2; o[1] = (3 * v - 5 * u + 2) / 2; o[2] = (4 * u + t - 3 * v) / 2; o[3] = (v - u) / 2; };   // (Catmull-Rom: it goes through every point)
const RIM = 65200, RIM2 = 66200;   // (m from home, from where the land goes over to ETOPO's)
export function landHeight(x, y) {
  if (isAway(x, y)) return awayHeight(x, y);
  const a = (x - LX) / STEP, b = (y - LY) / STEP, i = Math.floor(a), j = Math.floor(b);
  if (i < 1 || j < 1 || i > LN - 3 || j > LN - 3) return 0;
  cubic(WX, a - i); cubic(WY, b - j);
  let s = 0;
  for (let r = 0; r < 4; r++) { const q = (j + r - 1) * LN + i - 1; s += WY[r] * (WX[0] * LH[q] + WX[1] * LH[q + 1] + WX[2] * LH[q + 2] + WX[3] * LH[q + 3]); }
  return s > 0 ? s : 0;
}
// The real height at (x, y), metres: of the land, or below 0, the sea bed
export function realHeight(x, y) {
  if (isAway(x, y)) return awayHeight(x, y);
  const r = Math.sqrt(x * x + y * y);
  if (r >= RIM2) return farHeight(x, y);
  const h = landHeight(x, y);
  if (r > RIM) { const t = (r - RIM) / (RIM2 - RIM); return h + (farHeight(x, y) - h) * t; }
  return h > 0.3 ? h : Math.min(h, farHeight(x, y));
}

// Metres to the coast line (more than 0 on land, less in the sea), up to FAR. Its stretches are looked for by squares, big ones first
// and then small ones, put together the first time one asks of it: far from the coast there is only the side
const FAR = 1600, CELL = 512, BIG = 16, N = COAST.length / 2 - 1, AX = new Float64Array(N), AY = new Float64Array(N), DX = new Float64Array(N), DY = new Float64Array(N), LL = new Float64Array(N);
let CX = COAST[0] / 2, CY = COAST[1] / 2;
for (let i = 0; i < N; i++) { AX[i] = CX; AY[i] = CY; CX += DX[i] = COAST[i * 2 + 2] / 2; CY += DY[i] = COAST[i * 2 + 3] / 2; LL[i] = DX[i] * DX[i] + DY[i] * DY[i]; }
const ALL = Array.from({ length: N }, (_, i) => i), big = new Map(), near = new Map(), LAND_ = Object.freeze([]), SEA_ = Object.freeze([]);
// How far stretch i is (squared), and which side of the line: the land on the right hand going from north to south. At a corner, the side
// of the two stretches that meet there together (that of one alone would be wrong in a wedge of the other's)
const far2 = (i, x, y) => { const ex = x - AX[i], ey = y - AY[i], t = Math.max(0, Math.min(1, (ex * DX[i] + ey * DY[i]) / LL[i])), px = ex - t * DX[i], py = ey - t * DY[i]; return px * px + py * py; };
function sideOf(i, x, y) {
  const ex = x - AX[i], ey = y - AY[i], t = (ex * DX[i] + ey * DY[i]) / LL[i], o = t <= 0 ? i - 1 : t >= 1 ? i + 1 : -1;
  if (o < 0 || o >= N) return DX[i] * ey - DY[i] * ex >= 0 ? 1 : -1;
  const a = 1 / Math.sqrt(LL[i]), b = 1 / Math.sqrt(LL[o]), vx = t <= 0 ? ex : ex - DX[i], vy = t <= 0 ? ey : ey - DY[i];
  return (DX[i] * a + DX[o] * b) * vy - (DY[i] * a + DY[o] * b) * vx >= 0 ? 1 : -1;
}
function around(list, cx, cy, size, reach) {
  let best = -1, bd = Infinity; const out = [], x = (cx + 0.5) * size, y = (cy + 0.5) * size, r = reach + size * 0.71;
  for (const i of list) { const d = far2(i, x, y); if (d < bd) { bd = d; best = i; } if (d < r * r) out.push(i); }
  return out.length ? out : sideOf(best, x, y) > 0 ? LAND_ : SEA_;
}
function stretches(ci, cj) {
  const k = ci * 65536 + cj, had = near.get(k);
  if (had) return had;
  const bi = Math.floor(ci / BIG), bj = Math.floor(cj / BIG), bk = bi * 65536 + bj;
  let L = big.get(bk);
  if (!L) big.set(bk, L = around(ALL, bi, bj, CELL * BIG, FAR + CELL));
  if (L.length) L = around(L, ci, cj, CELL, FAR);
  if (near.size > 40000) near.clear();
  near.set(k, L);
  return L;
}
export function toCoast(x, y, seed) {
  if (isAway(x, y)) return FAR;
  const L = stretches(Math.floor(x / CELL), Math.floor(y / CELL));
  if (!L.length) return L === LAND_ ? FAR : -FAR;
  let d = Infinity, b = 0;
  for (const i of L) { const q = far2(i, x, y); if (q < d) { d = q; b = i; } }
  d = Math.sqrt(d) * sideOf(b, x, y);
  if (d > FAR + 60) return FAR;
  if (d < -FAR - 60) return -FAR;
  // (invented: the shore's small curves, a few metres, for it not to be drawn with a ruler)
  const bend = (vnoise(x * 0.011, y * 0.011, seed + 1502) - 0.5) * 7 + (vnoise(x * 0.05, y * 0.05, seed + 1503) - 0.5) * 2.6;
  return Math.max(-FAR, Math.min(FAR, d + bend));
}

// What the land is at a point, worked out once: climate asks first, and reliefOf or deepOf right after for the same one
const at = { x: NaN, y: NaN, seed: 0, d: 0, H: 0, r: null, isle: false };
function look(x, y, seed) {
  at.r = riverRaw(x, y);   // (one object for everybody: asked again each time, which costs nothing for the same point)
  if (at.x === x && at.y === y && at.seed === seed) return at;
  at.x = x; at.y = y; at.seed = seed; at.d = toCoast(x, y, seed); at.H = realHeight(x, y);
  const i = isAway(x, y) ? -FAR : isleAt(x, y); at.isle = i > -FAR;
  if (at.isle) at.d = Math.max(at.d, i);
  return at;
}
// The Columbretes: volcanic islets 51 km off the village, too small for the coast line and for the squares of the sea bed, which only shows
// the shoal they stand on. By hand, from their known place (39.90° N, 0.68° E; here in tiles by sheets.js) and their known size: Illa
// Grossa, what is left of a crater's rim, a ring 600 m across open to the north-east, 67 m high in the north and 44 in the south; and three
// rocks to the south. (x, y, radius, half the rim's width: 0 for a plain rock; height)
const ISLES = [[-1228, 51298, 290, 85, 67], [-2879, 51646, 85, 0, 44], [-4165, 51397, 75, 0, 34], [-6368, 52448, 45, 0, 32]];
let peak = 0;   // (the height of the one isleAt found)
// Metres to their shore (more than 0 on them), or -FAR away from them
function isleAt(x, y) {
  let best = -FAR;
  for (const [ix, iy, R, rim, h] of ISLES) {
    const ex = x - ix, ey = y - iy;
    if (Math.abs(ex) > R + 1500 || Math.abs(ey) > R + 1500) continue;
    const l = Math.hypot(ex, ey), wob = (vnoise(x * 0.012, y * 0.012, 1551) - 0.5) * 50 + (vnoise(x * 0.04, y * 0.04, 1552) - 0.5) * 14;
    let d = R - l + wob, top = h;
    if (rim) {   // (the rim: an arc, its two ends where the crater is open to the sea, 80° of it)
      const open = (ex * 0.90 + ey * 0.44) / (l || 1), px = open > 0.77 ? Math.hypot(l - R * open, R * 0.64 - l * Math.sqrt(Math.max(0, 1 - open * open))) : Math.abs(l - R);
      d = rim - px + wob * 0.8; top = h * (0.66 + 0.34 * smoothstep(0.5, -0.9, (ey * 0.49 - ex * 0.87) / R) - 0.3 * smoothstep(0.3, 0.8, open));
    }
    if (d > best) { best = d; peak = top; }
  }
  return best;
}
// (noise of two sizes, each on axes of its own: the squares of vnoise would show from a hilltop and on the map)
const blur = (x, y, f, s) => 0.64 * vnoise((x * 0.829 - y * 0.559) * f, (x * 0.559 + y * 0.829) * f, s) + 0.36 * vnoise((x * 0.391 + y * 0.92) * f * 2.3, (y * 0.391 - x * 0.92) * f * 2.3, s + 7000);
// (a crest line, 1, with the land falling away to both sides)
const crest = (x, y, f, s, c, n) => 1 - Math.abs(vnoise((x * c - y * n) * f, (x * n + y * c) * f, s) * 2 - 1);
const hilly = H => smoothstep(14, 120, H);   // (0: the coastal plain; 1: the hills inland)
const BEACH_W = 34;                           // (metres of sand, more or less)

// How warm the land is by its height: T and Tl are 1 / 60 of a °C (clothing.js TEMP.tlScale), and the air is 6.5 °C colder each
// kilometre up (the standard atmosphere). On the coast, a couple of degrees over the village's 0.52
const COAST_T = 0.56, LAPSE = 6.5 / 60 / 1000;
// The climate at a point: what the biome, the water, the shore, the paint and the sites are worked out from (biomes.js classify,
// wetness): T warmth, M damp, C coast, R rivers, L lakes, K rock, P ponds, f 0 in the village and 1 out of it, Q the ice of the poles; Tl, Ml:
// T and M on a large scale. W: how high the
// water there stands over the sea's (a river's own level), z: how deep that river is, from 0 to 1, G: the gravel of its bed, from 0 to 1.
// A dry mild coast: no frost, no desert, and no lake yet
export function climate(x, y, seed, out = {}) {
  const { d, H } = look(x, y, seed), f = smoothstep(4, 60, homeDist(x, y)), g = hilly(H), top = Math.max(0, H);
  // (the coast: C is 0.36 at the water's edge, the sand ends at 0.41, and the sea goes down from there)
  const r = at.r, isle = at.isle;
  const sand = isle ? 0.5 : BEACH_W * (0.75 + 0.5 * vnoise(x * 0.006, y * 0.006, seed + 1510));
  out.C = d >= 0 ? 0.36 + Math.min(0.4, d < sand ? 0.05 * d / sand : 0.05 + (d - sand) * 0.0016) : 0.36 + Math.max(-0.34, d * 0.02 / 12);
  const warm = COAST_T - top * LAPSE, away = isAway(x, y), damp = Math.min(0.58, 0.27 + (0.24 + 0.2 * g) * blur(x, y, 0.0034, seed + 1511) + 0.09 * g + (away ? 0.11 * smoothstep(1700, 1100, H) : 0));   // (never a marsh; the Vera, at the foot of Gredos, is green: oaks, chestnuts and pines up to the broom of the heights)
  out.T = lerp(0.52, warm + (vnoise(x * 0.03, y * 0.03, seed + 101) - 0.5) * 0.03, f);
  const lush = r && r.hw > 0.5 ? 0.16 * (1 - smoothstep(r.bed, r.bed + 22, r.d)) : 0;   // (the trees along a river with water)
  out.M = lerp(0.42, Math.min(0.6, damp + lush) + (vnoise(x * 0.035, y * 0.035, seed + 201) - 0.5) * 0.06, f);
  out.Tl = lerp(0.52, warm, f); out.Ml = lerp(0.42, Math.min(0.6, damp + lush), f);
  out.R = 1; out.L = 0; out.Q = 0; out.W = 0; out.z = 1; out.G = 0;
  if (r) {   // (R: 0.5 in the middle of the water, 0.508 at its edge: biomes.js wetness)
    out.W = r.lv * smoothstep(0, 60, d); out.G = 1 - smoothstep(r.bed - 1.5, r.bed + 1.5, r.d);
    // (where a road, a street or a track goes over it there is no water: it crosses on its own bank, reliefOf)
    if (r.hw > 0.5) { out.R = r.d < r.hw + 2 && wayAt(x, y) < 0.8 && !gorgeBy(x, y) ? 1 : Math.min(1, 0.5 + 0.008 * r.d / r.hw); out.z = Math.max(Math.min(1, Math.max(0.1, (r.hw - 1) / 4)), smoothstep(0, -15, d)); }
  }
  // (rock: the limestone that shows on the high ground, in patches)
  out.K = (blur(x, y, 0.0062, seed + 600) * (0.55 + 0.35 * g) + 0.13 * smoothstep(90, 300, H) - (away ? 0.24 * smoothstep(1500, 800, H) : 0)) * f;   // (away: little rock below, the granite of the heights)
  if (out.G > 0) out.K = Math.max(out.K, out.G * 0.95);
  if (isle) out.K = Math.max(out.K, 0.66 + 0.1 * vnoise(x * 0.02, y * 0.02, seed + 1553));
  out.P = 0.5;
  out.f = f;
  if (inCity(x, y) && landAt(x, y)) { out.K = 0; out.M = out.Ml = 0.42; }   // (the city's land: no rock and no wood of the country)
  return out;
}
// The ground's height over the sea: the real one, with the invented small shapes in step with it. HOME_H in the village
export function reliefOf(c, u, x, y, seed) {
  if (c.f <= 0) return u > 0 ? 0 : HOME_H;
  if (u > 0) return 0;
  const { d, H, r, isle } = look(x, y, seed), top = Math.max(0, H);
  if (isle) return isleH(x, y, d, seed);
  const g = hilly(H) * (r ? hillsBy(r) : 1);
  let h = top;
  if (g > 0) {   // (small ravines and their ridges, smaller than the real heights can show; on the whole they add nothing)
    const wx = x + (vnoise(x * 0.0031, y * 0.0031, seed + 1523) - 0.5) * 220, wy = y + (vnoise(x * 0.0031, y * 0.0031, seed + 1524) - 0.5) * 220;
    h += g * (crest(wx, wy, 0.0058, seed + 1525, 0.5, 0.866) - 0.68) * Math.min(13, top * 0.06) * (0.35 + vnoise(x * 0.0023, y * 0.0023, seed + 1522));
  }
  h += Math.max(0, vnoise(x * 0.028, y * 0.028, seed + 830) * 0.75 + vnoise(x * 0.075, y * 0.075, seed + 831) * 0.25 - 0.32) * (0.9 + 3.1 * g);
  // (the land comes out of the sea with the beach's low bank)
  h = Math.max(0, h) * smoothstep(0, 60, d) + 1.1 * smoothstep(0, 30, d) * (1 - 0.6 * smoothstep(45, 150, d));
  // (the towns bring the ground's true shape: city.js; and the village of the start is level)
  h = cityGround((r ? lerp(h, valley(r, h, x, y), smoothstep(0, 40, d)) : h), x, y, () => landHeight(x, y));
  // (a way over a river's bed: half a metre and a bit over its water, sloping down at its sides)
  const own = isAway(x, y) && gorgeBy(x, y) > 0;
  if (own) h = gorgeGround(h, x, y, r, () => valley(r, h, x, y));   // (the gorge by the old bridge of Madrigal: gorge.js)
  else if (r && r.hw > 0.5 && r.d < r.bed + 4 && h < r.lv + 0.6) h += (r.lv + 0.6 - h) * (1 - smoothstep(0.8, 3, wayAt(x, y))) * (1 - smoothstep(r.bed, r.bed + 4, r.d));
  return HOME_H + (h - HOME_H) * smoothstep(3, 60, homeDist(x, y));
}
// (a rim of lava: steep from the water, its back uneven)
const isleH = (x, y, d, seed) => (isleAt(x, y), d <= 0 ? 0 : peak * smoothstep(-8, 75, d) * (0.8 + 0.4 * vnoise(x * 0.018, y * 0.018, seed + 1554)) + 1.5 * vnoise(x * 0.2, y * 0.2, seed + 1555) * smoothstep(0, 6, d));
// What the sea goes down past its first 2.2 m (biomes.js depthOfWet): to the real bed, at no more than 2 in 100 from the shore
export function deepOf(c, x, y, seed) {
  const { d } = look(x, y, seed), off = -d - 30;
  if (off <= 0) return 0;
  const e = Math.min(off * 0.02, Math.max(off * 0.004, -farHeight(x, y) - 2.2));
  return Math.max(0, e + (vnoise(x * 0.06, y * 0.06, seed + 850) - 0.5) * 1.6 * smoothstep(1, 4, e));
}

// The snow lies by the height of each place, whoever looks at it and from wherever: the winter's, from SNOW_LINE up, here a bit more and
// there a bit less; and what falls (time.js) brings the line down to where it fell, for some days.
// The year as the paint, the maps and the far land are given it (gen.season): the season, 0 to 3, and after the decimal point the line
// of the snow in ten thousandths of a metre (2.055: autumn, with snow from 550 m up). None: the winter's own line, and no snow the rest of the year
export const SNOW_LINE = 1050;
export const yearCode = (season, line) => (line ? season + Math.max(1, Math.min(9999, Math.round(line))) / 1e4 : season);
const lineOf = code => { const s = Math.floor(code + 1e-7); return Math.round((code - s) * 1e4) || (s === 3 ? SNOW_LINE : 0); };
export const snowLine = lineOf;   // (the line of a year code, m: 0 with no snow anywhere)
// (the height over which it lies there: the line, here a bit more and there a bit less. Little: it lies by the height, following
// the relief, and not in round patches of its own; it was ±80 m every few hundred metres, which on the high plateaus, as at
// Vilafranca, drew white blots that had nothing to do with the land under them. lookSeason uses it too: the snow on the ground
// of the world is the same as on the maps, and its edge moved with this change, Dec 2026)
const lineAt = (x, y, L, k) => Math.max(L - 130 * k, L + ((vnoise(x * 0.004, y * 0.004, 1540) - 0.5) * 60 + (vnoise(x * 0.03, y * 0.03, 1541) - 0.5) * 50) * k);
const lies = (x, y, L) => realHeight(x, y) > lineAt(x, y, L, Math.min(1, L / 300));
// How much of the ground at (x, y) the snow covers, 0 to 1, for the maps (satpixels.js), which paint it thinning out instead of
// as a hard edge: the same line as lies, against the height of the ground itself there (h: with its spurs and ravines, which the
// real height smooths over, so the snow follows the relief the maps shade), over a band of some 55 m of height either side, and
// thicker the higher it is over it (SNOW_DEEP m: just over the line the rock and the scrub still show through, and the woods keep
// their dark crowns); lower on the slopes that face north (ny: how much the ground rises to the south, m per m) and thinner on the
// steep ones (st: m per m), where it does not hold. 0 with no snow line (lookSeason gives no 3 anywhere)
const SNOW_BAND = [10, 45], SNOW_NORTH = 45, SNOW_DEEP = 400;
export function snowCover(code, x, y, h, ny = 0, st = 0) {
  const L = lineOf(code);
  if (!L) return 0;
  const k = Math.min(1, L / 300), b = SNOW_BAND[0] + SNOW_BAND[1] * k, d = h - lineAt(x, y, L, k) + Math.max(-1, Math.min(1, ny)) * SNOW_NORTH * k;
  return smoothstep(-b, b, d) * (0.5 + 0.5 * smoothstep(0, SNOW_DEEP * k + 1, d)) * (1 - 0.65 * smoothstep(0.7, 1.4, st));
}
// (the low land's winter, without snow, looks as the end of the autumn)
export const bareSeason = code => { const s = Math.floor(code + 1e-7); return s === 3 ? 2 : s; };
// The season the land at (x, y) is painted as: 3 where there is snow
export const lookSeason = (code, x, y) => { const L = lineOf(code); return L && lies(x, y, L) ? 3 : bareSeason(code); };
// (for the paint of a whole chunk: 1 all of it is over the line, -1 all under, 0 it is there)
export const snowRound = (code, x, y) => { const L = lineOf(code); if (!L) return -1; const d = realHeight(x, y) - L, k = 15 + 110 * Math.min(1, L / 300); return d > k ? 1 : d < -k ? -1 : 0; };

// What grows (gen.js content): the tree of a 2 × 2 m square there ('' none; undefined: the generator's own choice; with a = before it,
// one of an orchard, which stands in its row). As that land is, by its height and its distance to the sea, from what is known of the
// Castellón of today in round figures (no data of any map): orange groves on the plain, olive, carob and almond fields on the gentle
// ground of the low hills, Aleppo and stone pines on their slopes with holm oaks in patches, black pines from some 800 m up, and the
// last heights bare. With the trees the game has: the orange is its round fruit tree, the olive, the carob and the holm oak its round
// dark crown, the almond (and the cherry of inland) its cherry tree; which pine each one is, pines.js says; willows along the water
const FIELD = [80, 60], fields = new Map(), FLAT = { f: 1 };
// The orchard of a field, worked out once: 0 none, 1 oranges, 2 olives, 3 carobs, 4 almonds
function orchardOf(i, j, seed) {
  const k = i * 65536 + j, had = fields.get(k);
  if (had !== undefined) return had;
  const x = (i + 0.5) * FIELD[0], y = (j + 0.5) * FIELD[1], d = toCoast(x, y, seed), H = realHeight(x, y), q = ihash(i, j, seed + 1530), w = ihash(i, j, seed + 1535);
  let o = 0;
  if (d > 300 && q < (H < 30 ? 0.74 : H < 80 ? 0.6 : H < 450 ? 0.44 : H < 750 ? 0.12 : 0) && Math.hypot(x - CENTER.x, y - CENTER.y) > 170) {
    // (no terraces are built: only where the ground is gentle)
    const h = (a, b) => reliefOf(FLAT, 0, x + a, y + b, seed), steep = H < 30 ? 0 : inCountry(() => Math.max(Math.abs(h(26, 0) - h(-26, 0)), Math.abs(h(0, 22) - h(0, -22)))) / 48;
    if (steep < 0.2) o = H < 45 ? (w < 0.84 ? 1 : w < 0.94 ? 2 : 3) : H < 130 ? (w < 0.3 ? 1 : w < 0.62 ? 2 : w < 0.82 ? 3 : 4) : w < 0.5 ? 2 : w < (H < 300 ? 0.66 : 0.5) ? 3 : 4;
  }
  if (fields.size > 6000) fields.clear();
  fields.set(k, o);
  return o;
}
const ROWS = [null, ['=fruit', 6, 4], ['=oak', 8, 8], ['=oak', 10, 10], ['=cherry', 6, 8]];   // (how far apart its trees are)
export function treeAt(tx, ty, b, seed) {
  if (b === B.BEACH) return '';
  const { d, H, r: river, isle } = look(tx + 0.5, ty + 0.5, seed), r = ihash(tx, ty, seed + 1531), r2 = ihash(tx, ty, seed + 1533);
  if (isle) return b === B.ROCKY && r < 0.05 ? 'boulder' : '';
  if (b === B.ROCKY) return r < 0.05 ? 'boulder' : r < 0.085 && (!river || river.d > river.bed) && H < 1600 ? 'pine' : '';
  if (river && river.hw > 0.5 && river.d < river.hw + 1.4) return '';   // (by the water, not in it)
  if (river && river.hw > 0.5 && river.d < river.bed + 16) return r < 0.15 ? (r2 < 0.6 ? 'swampTree' : 'oak') : '';
  // (the woods, open as dry ones are, with denser and barer patches)
  if (b === B.PINES || b === B.FOREST) {
    if (r >= 0.165 * (0.35 + 1.3 * vnoise(tx * 0.045, ty * 0.045, seed + 1532)) * (1 - 0.85 * smoothstep(1400, 1650, H))) return '';
    const holm = vnoise(tx * 0.0065, ty * 0.0065, seed + 1534) > 0.6;
    return r2 < (H > 1000 ? 0.94 : holm ? 0.16 : d < 2500 ? 0.86 : 0.74) ? 'pine' : 'oak';
  }
  if (b !== B.MEADOW) return undefined;
  const i = Math.floor(tx / FIELD[0]), j = Math.floor(ty / FIELD[1]), o = ROWS[orchardOf(i, j, seed)];
  if (!o) return H > 70 ? (r < 0.022 ? 'pine' : r < 0.045 ? 'oak' : '') : r < 0.006 ? 'pine' : r < 0.014 ? 'oak' : '';
  const ex = tx - i * FIELD[0], ey = ty - j * FIELD[1];
  return ex >= 6 && ey >= 4 && ex < FIELD[0] - 4 && ey < FIELD[1] - 4 && ex % o[1] === 0 && ey % o[2] === 0 && r > 0.05 ? o[0] : '';
}
// How many of the tiles left have a bush or a stone
export const shrubsAt = (x, y, seed) => 0.012 + 0.034 * smoothstep(40, 140, look(x, y, seed).H);
