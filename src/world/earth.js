// The land of the trial walk on the real Earth (?tierra=1 or ?earth=1; src/earthtrial.js): some 9 km round the village, which is on
// the coast of Castellón, 40.1535 N 0.1815 E. It takes the place of the generator's own land (biomes.js setLand, planet.js setCoords):
// whoever asks for the climate, the biome, the height or the water gets this one, on the main thread and in the workers
// (earthworker.js). The normal game never loads this file. Pure: the seed and the data, no game and no DOM.
//
// What is real (earthdata.js): the height and the sea bed of every square of 1 arc minute (1.4 × 1.85 km: ETOPO 2022, NOAA, CC0),
// joined by a smooth surface that goes through every one of them; and the coast line (Natural Earth 10 m, public domain: here a
// point every 1.3 to 12 km, so straight stretches in between).
// What is invented, as there is no finer data: all that is smaller than that. The spurs and ravines of the hills (from 170 m to
// 1 km apart), the small undulation of the ground, the beach's width and its small curves, the rock, the woods, the scrub and the orchards.
// Their strength follows the real relief: next to nothing on the coastal plain, a lot where the real land is high.
import { vnoise, smoothstep, ihash, lerp } from '../util.js';
import { CENTER } from './village.js';
import { B } from './biomes.js';
import { HOME, GRID, COAST } from './earthdata.js';

export const REACH = 8800;   // metres from the village the walk goes to (the planet of today ends 9.1 km to the north: planet.js)
export const latAt = y => HOME.lat - (y - HOME.y) / HOME.ky;
export const lonAt = x => HOME.lon + (x - HOME.x) / HOME.kx;

// The real height at (x, y), metres (below 0: the sea bed): the cubic B-spline of earthdata.js
const { w: GW, h: GH, c: GC } = GRID, WX = new Float64Array(4), WY = new Float64Array(4);
const weights = (o, t) => { const u = 1 - t; o[0] = u * u * u / 6; o[1] = (3 * t * t * t - 6 * t * t + 4) / 6; o[2] = (3 * u * u * u - 6 * u * u + 4) / 6; o[3] = t * t * t / 6; };
export function realHeight(x, y) {
  const fx = Math.max(1, Math.min(GW - 2.001, (x - GRID.x0) / GRID.dx)), fy = Math.max(1, Math.min(GH - 2.001, (y - GRID.y0) / GRID.dy)), i = Math.floor(fx), j = Math.floor(fy);
  weights(WX, fx - i); weights(WY, fy - j);
  let s = 0;
  for (let b = 0; b < 4; b++) { const q = (j + b - 1) * GW + i - 1; s += WY[b] * (WX[0] * GC[q] + WX[1] * GC[q + 1] + WX[2] * GC[q + 2] + WX[3] * GC[q + 3]); }
  return s / 10;
}

// Metres to the coast line (more than 0 on land, less in the sea), up to FAR. The stretches near each square of CELL m are put
// together the first time one asks of it: far from the coast there are none
const FAR = 1600, CELL = 512, near = new Map();
function stretches(ci, cj) {
  const k = ci * 4096 + cj, had = near.get(k);
  if (had) return had;
  const out = [], mx = (ci + 0.5) * CELL, my = (cj + 0.5) * CELL, reach = FAR + CELL;
  let best = null, bd = Infinity;
  for (let i = 0; i < COAST.length - 2; i += 2) {
    const s = [COAST[i], COAST[i + 1], COAST[i + 2], COAST[i + 3]], d = Math.abs(toStretch(s, mx, my));
    if (d < bd) { bd = d; best = s; }
    if (d < reach) out.push(s);
  }
  if (!out.length) out.push(best);   // (only for its side)
  near.set(k, out);
  return out;
}
// (the coast goes from north to south: the west, on its right hand, is land)
function toStretch([ax, ay, bx, by], x, y) {
  const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(x - ax - t * dx, y - ay - t * dy) * (dx * (y - ay) - dy * (x - ax) >= 0 ? 1 : -1);
}
export function toCoast(x, y, seed) {
  // (invented: the shore's small curves, a few metres, for it not to be drawn with a ruler)
  const bend = (vnoise(x * 0.0021, y * 0.0021, seed + 1501) - 0.5) * 60 + (vnoise(x * 0.011, y * 0.011, seed + 1502) - 0.5) * 13 + (vnoise(x * 0.05, y * 0.05, seed + 1503) - 0.5) * 2.6;
  let d = Infinity;
  for (const s of stretches(Math.floor(x / CELL), Math.floor(y / CELL))) { const q = toStretch(s, x, y); if (Math.abs(q) < Math.abs(d)) d = q; }
  return Math.max(-FAR, Math.min(FAR, d + bend));
}

// What the land is at a point, worked out once: climate asks first, and reliefOf or deepOf right after for the same one
const at = { x: NaN, y: NaN, seed: 0, d: 0, H: 0 };
function look(x, y, seed) {
  if (at.x === x && at.y === y && at.seed === seed) return at;
  at.x = x; at.y = y; at.seed = seed; at.d = toCoast(x, y, seed); at.H = realHeight(x, y);
  return at;
}
// (noise of two sizes, each on axes of its own: the squares of vnoise would show from a hilltop and on the map)
const blur = (x, y, f, s) => 0.64 * vnoise((x * 0.829 - y * 0.559) * f, (x * 0.559 + y * 0.829) * f, s) + 0.36 * vnoise((x * 0.391 + y * 0.92) * f * 2.3, (y * 0.391 - x * 0.92) * f * 2.3, s + 7000);
// (a crest line, 1, with the land falling away to both sides)
const crest = (x, y, f, s, c, n) => 1 - Math.abs(vnoise((x * c - y * n) * f, (x * n + y * c) * f, s) * 2 - 1);
const hilly = H => smoothstep(14, 120, H);   // (0: the coastal plain; 1: the hills inland)
const BEACH_W = 34;                           // (metres of sand, more or less)

// biomes.js climate, with the same values, so that all that reads them (the biome, the water, the shore, the paint, the sites) works
// as ever. A mild dry coast: no frost, no desert, no river or lake (there is none of any size in the data here)
export function climate(x, y, seed, out = {}) {
  const { d, H } = look(x, y, seed), f = smoothstep(45, 100, Math.hypot(x - CENTER.x, y - CENTER.y)), g = hilly(H), top = Math.max(0, H);
  // (the coast: C is 0.36 at the water's edge, the sand ends at 0.41, and the sea goes down from there)
  const sand = BEACH_W * (0.75 + 0.5 * vnoise(x * 0.006, y * 0.006, seed + 1510));
  out.C = d >= 0 ? 0.36 + Math.min(0.4, d < sand ? 0.05 * d / sand : 0.05 + (d - sand) * 0.0016) : 0.36 + Math.max(-0.34, d * 0.02 / 12);
  const warm = 0.57 - Math.min(0.15, top * 0.0007), damp = Math.min(0.58, 0.27 + (0.24 + 0.2 * g) * blur(x, y, 0.0034, seed + 1511) + 0.09 * g);   // (never a marsh)
  out.T = lerp(0.52, warm + (vnoise(x * 0.03, y * 0.03, seed + 101) - 0.5) * 0.05, f);
  out.M = lerp(0.42, damp + (vnoise(x * 0.035, y * 0.035, seed + 201) - 0.5) * 0.06, f);
  out.Tl = lerp(0.52, warm, f); out.Ml = lerp(0.42, damp, f);
  out.R = 1; out.L = 0; out.Q = 0;
  // (rock: the limestone that shows on the high ground, in patches)
  out.K = (blur(x, y, 0.0062, seed + 600) * (0.55 + 0.35 * g) + 0.13 * smoothstep(90, 300, H)) * f;
  out.P = 0.5;
  out.f = f;
  return out;
}
// The ground's height over the water (biomes.js reliefOf): the real one, with the invented small shapes in step with it
export function reliefOf(c, u, x, y, seed) {
  if (c.f <= 0 || u > 0) return 0;
  const { d, H } = look(x, y, seed), g = hilly(H), top = Math.max(0, H);
  let h = top;
  if (g > 0) {   // (ridges and the ravines between them; on the whole they add nothing: the square keeps its real height)
    const wx = x + (vnoise(x * 0.0031, y * 0.0031, seed + 1523) - 0.5) * 220, wy = y + (vnoise(x * 0.0031, y * 0.0031, seed + 1524) - 0.5) * 220;
    const a = crest(wx, wy, 0.00095, seed + 1521, 0.743, 0.669), b = crest(wx, wy, 0.0023, seed + 1522, 0.946, -0.324), e = crest(wx, wy, 0.0058, seed + 1525, 0.5, 0.866);
    h += g * ((a - 0.68) * Math.min(80, top * 0.36) + (b - 0.68) * Math.min(44, top * 0.2) * (0.4 + a * 0.8) + (e - 0.68) * Math.min(15, top * 0.07) * (0.3 + b * 0.9));
  }
  h += Math.max(0, vnoise(x * 0.028, y * 0.028, seed + 830) * 0.75 + vnoise(x * 0.075, y * 0.075, seed + 831) * 0.25 - 0.32) * (0.9 + 3.1 * g);
  // (the land comes out of the sea slowly, with the beach's low bank; and it is level at the village, whose streets stand at 0)
  h = Math.max(0, h) * smoothstep(0, 320, d) + 1.1 * smoothstep(0, 30, d) * (1 - 0.6 * smoothstep(45, 150, d));
  return h * smoothstep(0, 0.6, c.f) * smoothstep(40, 420, Math.hypot(x - CENTER.x, y - CENTER.y));
}
// What the sea goes down past its first 2.2 m (biomes.js deepOf): to the real bed, at no more than 2 in 100 from the shore
export function deepOf(c, x, y, seed) {
  const { d, H } = look(x, y, seed), off = -d - 30;
  if (off <= 0) return 0;
  const e = Math.min(off * 0.02, Math.max(off * 0.004, -H - 2.2));
  return Math.max(0, e + (vnoise(x * 0.06, y * 0.06, seed + 850) - 0.5) * 1.6 * smoothstep(1, 4, e));
}

// What grows (gen.js content): the tree of a 2 × 2 m square there ('' none; undefined: the generator's own choice). On the plain,
// orchards in fields of 80 × 60 m, in rows; scrub and loose pines on the slopes; no palms along the beach
const FIELD = [80, 60], GAP = 6;
export function treeAt(tx, ty, b, seed) {
  if (b === B.BEACH) return '';
  if (b === B.ROCKY) return ihash(tx, ty, seed + 1531) < 0.05 ? 'boulder' : '';
  const { d, H } = look(tx + 0.5, ty + 0.5, seed), r = ihash(tx, ty, seed + 1531);
  // (open woods, as dry ones are: round dark crowns above all, for the holm oak, the carob and the Aleppo pine; the game's own
  // pine is a tall fir, so only some)
  if (b === B.PINES || b === B.FOREST) { const k = (b === B.PINES ? 0.17 : 0.2) * (0.35 + 1.3 * vnoise(tx * 0.045, ty * 0.045, seed + 1532)); return r >= k ? '' : ihash(tx, ty, seed + 1533) < (b === B.PINES ? 0.35 : 0.08) ? 'pine' : 'oak'; }
  if (b !== B.MEADOW) return undefined;
  if (H > 70) return r < 0.004 ? 'pine' : r < 0.05 ? 'oak' : '';
  const i = Math.floor(tx / FIELD[0]), j = Math.floor(ty / FIELD[1]), ex = tx - i * FIELD[0], ey = ty - j * FIELD[1];
  if (d < 260 || Math.hypot(tx - CENTER.x, ty - CENTER.y) < 130 || ihash(i, j, seed + 1530) > 0.5) return r < 0.003 ? 'pine' : r < 0.014 ? 'oak' : '';
  return ex >= 6 && ey >= 6 && ex < FIELD[0] - 4 && ey < FIELD[1] - 4 && ex % GAP === 0 && ey % GAP === 0 && r > 0.06 ? 'fruit' : '';
}
// How many of the tiles left have a bush or a stone (0.014 in the generator's own land)
export const shrubsAt = (x, y, seed) => 0.012 + 0.034 * smoothstep(40, 140, look(x, y, seed).H);

export const LAND = { climate, reliefOf, deepOf, treeAt, shrubsAt };
