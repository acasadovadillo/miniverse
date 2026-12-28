// The pixels of the maps' satellite picture (docs/planes/realismo/PLAN-R8-hud-mapa.md §3.4): pure numbers, no canvas and no
// document, so they are made in the ground worker (genworker.js jobs 'sat' and 'thumb') and, without a worker, here.
//   satPixels    a chunk from above at SAT_PX px per tile (64 × 64, RGBA): the same paint as the ground of the world
//                (ground.js paintPixels: biomes, blends, shores, the village paths), the water as water, the relief
//                shaded with the light from the north-west, and the trees as soft round crowns with a small shadow
//   thumbPixels  the same chunk at 1 px per tile (16 × 16, RGBA), from the biome field alone: for the widest zooms
// The winter's snow on all of them is earth.js snowCover: it thins out with the height of the ground and its slopes, where the
// ground's own paint has it as a hard edge (on the tile pictures it is laid over that paint); the 1 px pictures and the far ones
// (farPixels) paint the land the same way (landPx), so that where the explored chunks lie over the far land there is no seam.
//   satHeights   the land's heights on a grid (jobs 'satmesh'), and satTrees, a chunk's trees (job 'sattrees'): the 3D map's
// Both show the land as it was generated (what players changed goes on top: ui/mapoverlay.js), only what stands in sight:
// never what lies on the sea bed (gen.seabed is not read), nor caves, nor undiscovered places.
// opts: gone (the keys of what was felled or cut there: not drawn), clear ([[x0, y0, x1, y1]…]: no trees inside), paint (the
// chunk's paint, already made: it is drawn over)
import { onMap, NC, NS } from '../heading.js';
import { inCity, landAt, cityPx, BUILT } from './city.js';
import { CHUNK, RES, patchAt } from './gen.js';
import { B, BIOMES, lookSeason, bareSeason, snowRound, snowCover, snowLine } from './biomes.js';
import * as village from './village.js';
import { riverShows } from './rivers.js';
import { PX, paintPixels } from './ground.js';
import { canopyOf, pineLook } from './treedims.js';
import { seasonalPalette } from '../art/seasons.js';
import { ihash, rgbOf } from '../util.js';
import { PAL, HOJAS, SAUCE } from '../arte.js';
import { wrapIndex, wrapX, WATER_Y, NORTH, SOUTH } from './planet.js';

export const SAT_PX = PX;                 // px per tile of a tile picture
export const SAT_N = CHUNK * SAT_PX;      // its side
// The relief: the light from the north-west, 45° up; SLOPE makes the hills read (a slope is seen from straight above), and
// the result is kept within HILL (so no slope goes black or white)
const HILL = [0.74, 1.16], SLOPE = 1.5, L_XY = 0.5, L_Z = Math.SQRT1_2;
const REACH = 3;                          // (tiles beyond the chunk whose trees may reach into it)
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ROCK = [122, 116, 106], WATER_IN = rgbOf('#4f8f9c'), WATER_OUT = rgbOf('#274f66'), POND = rgbOf('#4a7f8c'), ROOF = rgbOf('#9c6a50'), PATH = rgbOf(PAL.suelo.camino);
// The crowns by kind, from spring to winter: [a colour, one of them by the tree's place…]; null: bare (in winter, twigs)
// (a little greyer and darker than each leaf is: a whole crown from above)
const soft = c => { const m = (c[0] + c[1] + c[2]) / 3; return c.map(v => (v + (m - v) * 0.2) * 0.92); };
const same = (...c) => Array(4).fill(c.map(rgbOf)), leaves = [0, 1, 2].map(i => HOJAS[i].c.map(c => soft(rgbOf(c))));
const CROWN = {
  oak: [...leaves, null], fruit: [...leaves, null], pear: [...leaves, null], cherry: [...leaves, null], bush: [...leaves, [rgbOf('#858c84')]], swampTree: [0, 1, 2].map(i => SAUCE[i].c.map(c => soft(rgbOf(c)))).concat([null]),
  pine: same(PAL.follaje.pino, '#475a45', '#3a4c3d'), aleppo: same('#66744a', '#5d6c45', '#6d794e'), stone: same('#4f6140', '#566846', '#49593c'), snowPine: [same('#5d6f5f')[0], same('#4f6250')[0], same('#5d6f5f')[0], same('#a9b5b4', '#97a5a3')[0]],
  palm: same('#6f7f49', '#78884f'), cactus: same('#5f7350'), boulder: same('#8d8a82', '#7f7c74'), snowBoulder: same('#c9cfd1'),
};
const TWIG = rgbOf('#6a5c4c'), SMALL = { bush: 0.5, cactus: 0.5, boulder: 0.75, snowBoulder: 0.65 };
// How much of each biome's tiles the crowns cover, and their colour, for the 1 px pictures (no object list there). As much as the
// trees the chunk pictures draw: some a fifth of the ground in a wood, and its shadows (it was 0.5, so the explored land, drawn
// tree by tree, showed lighter than the land around it, as a square of another paint: most of all under the snow)
const WOOD = { [B.FOREST]: 0.2, [B.PINES]: 0.2, [B.SWAMP]: 0.22, [B.SNOW]: 0.18, [B.MEADOW]: 0.06 };

// The land's height for the shading: flat on water and in the village (the world levels both)
const heightOf = (gen, x, y) => (village.inBounds(x, y) ? village.HOME_H : Math.max(0, gen.groundAt(x, y)));
// How lit the 17 × 17 corners of a chunk are (1: flat; out: steep), from the heights of the 19 × 19 around them; with year, how
// much snow covers each (snow: earth.js snowCover, null with no snow line)
function shadeGrid(gen, cx, cy, year = null) {
  const n = CHUNK + 1, m = n + 2, h = new Float32Array(m * m), x0 = cx * CHUNK - 1, y0 = cy * CHUNK - 1;
  let any = false;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) if ((h[j * m + i] = heightOf(gen, x0 + i, y0 + j)) > 0) any = true;
  if (!any) return null;
  const lit = new Float32Array(n * n), steep = new Float32Array(n * n), line = year !== null && snowLine(year) > 0;
  const snow = line ? new Float32Array(n * n) : null;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = (j + 1) * m + i + 1, dx = (h[q + 1] - h[q - 1]) / 2, dy = (h[q + m] - h[q - m]) / 2, k = j * n + i;
    lit[k] = landLight(dx, dy); steep[k] = Math.hypot(dx, dy);
    if (snow && h[q] > 0) snow[k] = snowCover(year, x0 + 1 + i, y0 + 1 + j, h[q], dy * NC - dx * NS, steep[k]);
  }
  return { lit, steep, snow, n };
}
// The colours a biome has in a season, and its crowns', remembered: the means of its palette (to lay the snow over a finished paint)
const MEAN = new Map();
const meanOf = (b, season) => { const key = b * 4 + season; let c = MEAN.get(key); if (!c) { const p = seasonalPalette(b, BIOMES[b], season); MEAN.set(key, c = [0, 1, 2].map(i => (p[0][i] + p[1][i] + p[2][i] + p[3][i]) / 4)); } return c; };
const crownOf = (b, season) => CROWN[b === B.PINES ? 'pine' : b === B.SNOW ? 'snowPine' : 'oak'][season]?.[0] || TWIG;
// A px of land of biome b for the 1 px pictures and the far ones, into o: its tone k (0 to 1) between the palette's first two, a of
// its crowns over it, in the season low; and over it, as much as snow (0 to 1) says, the same under the snow (the crowns whiter, the
// more of it: so that a snowed-on wood and the open rock beside it are no white blot on a dark one, but as white as the height says)
function landPx(o, b, low, k, a, snow) {
  const p = seasonalPalette(b, BIOMES[b], low), cr = crownOf(b, low);
  for (let c = 0; c < 3; c++) { const g = p[0][c] * (1 - k) + p[1][c] * k; o[c] = g + (cr[c] - g) * a; }
  if (snow > 0.002) {
    const q = seasonalPalette(b, BIOMES[b], 3), cs = crownOf(b, 3), as = a * (1 - 0.5 * snow);   // (deep, the snow lies on the crowns too)
    for (let c = 0; c < 3; c++) { const g = q[0][c] * (1 - k) + q[1][c] * k; o[c] += (g + (cs[c] - g) * as - o[c]) * snow; }
  }
  return o;
}
const PX3 = [0, 0, 0];
// (a tile's tone between the palette's first two from its patch: half way, so that one px a tile is no grain of salt and pepper)
const toneOf = patch => 0.25 + 0.5 * ss(0.3, 0.75, patch);
// (a grid of the corners, n × n, at (x, y) in tiles of the chunk, kept inside it: what lies just over its edge, as on the edge)
const bilIn = (a, n, x, y) => bil(a, n, Math.max(0, Math.min(n - 1, x)), Math.max(0, Math.min(n - 1, y)));
// The light on a slope that goes up dx metres per metre to the east and dy to the south (1: flat ground)
export function hillshade(dx, dy) {
  dx *= SLOPE; dy *= SLOPE;
  const v = (dx * L_XY + dy * L_XY + L_Z) / Math.sqrt(1 + dx * dx + dy * dy) / L_Z;
  return Math.max(HILL[0], Math.min(HILL[1], v));
}
// (of the land's pictures, which the maps lay turned, with the north up: the light from the map's north-west)
export function landLight(dx, dy) { const [u, v] = onMap(dx, dy); return hillshade(u, v); }
const bil = (a, n, x, y) => { const i = Math.min(n - 2, x | 0), j = Math.min(n - 2, y | 0), u = x - i, v = y - j, q = j * n + i; return (a[q] * (1 - u) + a[q + 1] * u) * (1 - v) + (a[q + n] * (1 - u) + a[q + n + 1] * u) * v; };
// The relief layers the worker does not know (the dells and the mesas: dells.js, mesas.js), put on a finished picture d of the
// chunk (cx, cy) on the main thread (ui/sattiles.js): n × n RGBA, ppt px per tile. lift(x, y, h): the ground there over the
// relief's h. Its shading is undone and done again from the layered heights, and with rock (the big pictures) the bare rock of
// the steep sides too, as satPixels paints them. Only the land changes (not the water: the layers never lower land under 0).
// pond(x, y): how deep a dell's still pond stands over that layered ground there, in m (0: none; dells.js), or null when no pond
// reaches the chunk: its water is painted as the village pond's. False if nothing changes in this chunk
export function relayer(d, n, ppt, gen, cx, cy, lift, rock, pond = null) {
  const N = CHUNK + 1, m = N + 2, x0 = cx * CHUNK - 1, y0 = cy * CHUNK - 1, a = new Float32Array(m * m), b = new Float32Array(m * m);
  let any = false;
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const q = j * m + i, h = heightOf(gen, x0 + i, y0 + j);
    a[q] = h; b[q] = h > 0 ? lift(x0 + i, y0 + j, h) : h;
    if (b[q] !== h) any = true;
  }
  if (!any) return false;
  const lit0 = new Float32Array(N * N), lit1 = new Float32Array(N * N), st0 = new Float32Array(N * N), st1 = new Float32Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const q = (j + 1) * m + i + 1, k = j * N + i;
    let dx = (a[q + 1] - a[q - 1]) / 2, dy = (a[q + m] - a[q - m]) / 2;
    lit0[k] = landLight(dx, dy); st0[k] = Math.hypot(dx, dy);
    dx = (b[q + 1] - b[q - 1]) / 2; dy = (b[q + m] - b[q - m]) / 2;
    lit1[k] = landLight(dx, dy); st1[k] = Math.hypot(dx, dy);
  }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / ppt, y = (j + 0.5) / ppt, c = (Math.round(y) + 1) * m + Math.round(x) + 1;
    if (!(a[c] > 0)) continue;   // (water, or the village: as it was)
    const v0 = bil(lit0, N, x, y), v1 = bil(lit1, N, x, y), o = (j * n + i) * 4;
    const r0 = rock ? 0.55 * ss(0.5, 0.95, bil(st0, N, x, y)) : 0, r1 = rock ? 0.55 * ss(0.5, 0.95, bil(st1, N, x, y)) : 0;
    if (Math.abs(v1 - v0) >= 1e-3 || Math.abs(r1 - r0) >= 1e-3) {
      const t = (r1 - r0) / (1 - r0);
      for (let k = 0; k < 3; k++) d[o + k] = (d[o + k] / v0 * (1 - t) + ROCK[k] * t) * v1;
    }
    // (a pond: still water over the floor, clearer on its banks, as the village pond is painted)
    const w = pond ? pond(x0 + 1 + x, y0 + 1 + y) : 0;
    if (w > 0) { const al = 0.45 + 0.4 * ss(0, 0.8, w); for (let k = 0; k < 3; k++) d[o + k] = d[o + k] * (1 - al) + POND[k] * al; }
  }
  return true;
}

// The trees and big bushes of a chunk as [x, y (in the chunk), r, kind, key, a number of its own], remembered (a chunk's picture needs those of its neighbours)
const TREES_MAX = 260;
function treesOf(gen, cx, cy) {
  cx = wrapIndex(cx, CHUNK);
  const T = (gen.satTrees ||= new Map()), k = `${cx},${cy}`, hit = T.get(k);
  if (hit) return hit;
  const out = [];
  for (const o of gen.content(cx, cy, false).objects) { const r = canopyOf(o) || SMALL[o.kind]; const kind = o.kind === 'pine' && pineLook(o) !== 'fir' ? o.pine : o.kind; if (r && CROWN[kind]) out.push([o.x - cx * CHUNK, o.y - cy * CHUNK, r, kind, o.key, ihash(Math.floor(o.x), Math.floor(o.y), 41)]); }
  T.set(k, out);
  if (T.size > TREES_MAX) T.delete(T.keys().next().value);
  return out;
}

export function satPixels(gen, cx, cy, year, { gone = null, clear = null, paint = null } = {}) {
  const N = SAT_N, f = gen.field(cx, cy), season = lookSeason(year, (cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK), d = paint || paintPixels(gen, cx, cy, year, f), hill = shadeGrid(gen, cx, cy, year), near = gen.nearVillage(cx, cy), step = RES / SAT_PX;
  const town = inCity((cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK, 8);
  const x0 = cx * CHUNK, y0 = cy * CHUNK, low = bareSeason(year), cover = hill?.snow, round = cover ? snowRound(year, x0 + CHUNK / 2, y0 + CHUNK / 2) : -1;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = (j * N + i) * 4, s = Math.min(f.n - 1, Math.round(j * step)) * f.n + Math.min(f.n - 1, Math.round(i * step)), w = f.wet[s];
    if (cover && w <= 0) {   // (the snow: from the hard edge of the ground's paint, as the ground there is, to as much as covers it)
      const x = (i + 0.5) / SAT_PX, y = (j + 0.5) / SAT_PX, c = bil(cover, hill.n, x, y), was = round < 0 ? 0 : round > 0 ? 1 : lookSeason(year, x0 + x, y0 + y) === 3 ? 1 : 0;
      if (Math.abs(c - was) > 0.004) { const b = f.biome[s], A = meanOf(b, 3), Z = meanOf(b, low); for (let k = 0; k < 3; k++) d[o + k] += (A[k] - Z[k]) * (c - was); }
    }
    if (w > 0) {   // (the paint is the bed as seen through the water; from this high, the water itself: clearer by the shore)
      const a = 0.35 + 0.5 * ss(0, 1.2, w), k = ss(0.2, 3.5, w), e = f.deep ? Math.min(1, f.deep[s] / 9) : 0;
      for (let c = 0; c < 3; c++) d[o + c] = d[o + c] * (1 - a) + (WATER_IN[c] + (WATER_OUT[c] - WATER_IN[c]) * Math.max(k * 0.7, e)) * a;
    } else if (hill) {
      const x = (i + 0.5) / SAT_PX, y = (j + 0.5) / SAT_PX, v = bil(hill.lit, hill.n, x, y), rock = 0.55 * ss(0.5, 0.95, bil(hill.steep, hill.n, x, y));
      for (let c = 0; c < 3; c++) d[o + c] = (d[o + c] * (1 - rock) + ROCK[c] * rock) * v;
    }
    if (town) { d[o + 3] = 255; const x = x0 + (i + 0.5) / SAT_PX, y = y0 + (j + 0.5) / SAT_PX; if (landAt(x, y) === BUILT) { const c = cityPx(x, y); for (let k = 0; k < 3; k++) d[o + k] = c[k]; } }
    if (near) {
      const gx = x0 + (i + 0.5) / SAT_PX, gy = y0 + (j + 0.5) / SAT_PX;
      if (village.inBounds(gx, gy) && village.pondDist(gx, gy) < 1) { const a = 0.45 + 0.4 * ss(1, 0.4, village.pondDist(gx, gy)); for (let c = 0; c < 3; c++) d[o + c] = d[o + c] * (1 - a) + POND[c] * a; }
    }
  }
  // The crowns: every shadow first (down and to the right: the light comes from the north-west), then the crowns
  const trees = [];
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of treesOf(gen, cx + dx, cy + dy)) {
    if (gone?.has(q[4])) continue;
    const tx = q[0] + dx * CHUNK, ty = q[1] + dy * CHUNK;
    if (tx < -REACH || ty < -REACH || tx > CHUNK + REACH || ty > CHUNK + REACH) continue;
    if (clear?.some(b => tx + x0 > b[0] && tx + x0 < b[2] && ty + y0 > b[1] && ty + y0 < b[3])) continue;
    trees.push([tx * SAT_PX, ty * SAT_PX, q[2] * SAT_PX, q[3], q[5], cover ? (bilIn(cover, hill.n, tx, ty) >= 0.5 ? 3 : low) : season]);   // (its season: snowed on, or bare)
  }
  trees.sort((a, b) => a[1] - b[1]);
  for (const [x, y, r, kind, , ts] of trees) disc(d, N, x + 1.6, y + 1.8, r, (o, q) => { const a = (CROWN[kind][ts] ? 0.34 : 0.14) * (1 - q * q); d[o] *= 1 - a; d[o + 1] *= 1 - a; d[o + 2] *= 1 - a; });
  for (const [x, y, r, kind, h, ts] of trees) {
    const set = CROWN[kind][ts], bare = !set, col = bare ? TWIG : set[Math.floor(h * 997) % set.length], tone = 0.9 + h * 0.2;
    disc(d, N, x, y, r, (o, q, ux, uy, px, py) => {
      // (bare in winter: a brown ring of twigs, the ground showing through)
      const edge = 1 - ss(0.72, 1, q), a = bare ? 0.45 * ss(0.15, 0.7, q) * edge : 0.94 * edge;
      const v = tone * (1 - 0.26 * (ux + uy)) * (0.9 + 0.2 * ihash(px, py, 43 + (h * 97 | 0)));
      for (let c = 0; c < 3; c++) d[o + c] = d[o + c] * (1 - a) + col[c] * v * a;
    });
  }
  return d;
}
// Each pixel of a disc of the picture: fn(its offset, its distance to the centre 0-1, the direction, its pixel)
function disc(d, N, x, y, r, fn) {
  const i0 = Math.max(0, Math.floor(x - r)), i1 = Math.min(N - 1, Math.ceil(x + r)), j0 = Math.max(0, Math.floor(y - r)), j1 = Math.min(N - 1, Math.ceil(y + r));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const ux = (i + 0.5 - x) / r, uy = (j + 0.5 - y) / r, q = Math.sqrt(ux * ux + uy * uy);
    if (q < 1) fn((j * N + i) * 4, q, ux, uy, i, j);
  }
}

export function thumbPixels(gen, cx, cy, year) {
  const N = CHUNK, f = gen.field(cx, cy), hill = shadeGrid(gen, cx, cy, year), near = gen.nearVillage(cx, cy), road = gen.roads?.mask(cx, cy) || null, town = inCity(cx * CHUNK + 8, cy * CHUNK + 8, 160), d = new Uint8ClampedArray(N * N * 4), low = bareSeason(year);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const s = (j * RES + RES / 2) * f.n + i * RES + RES / 2, b = f.biome[s], k = toneOf(f.patch[s]), wood = WOOD[b] || 0;
    const w = f.wet[s], o = (j * N + i) * 4, x = cx * CHUNK + i + 0.5, y = cy * CHUNK + j + 0.5;
    let c0, c1, c2;
    if (w > 0) {
      const t = Math.max(ss(0.1, 3.2, w) * 0.75, f.deep ? Math.min(1, f.deep[s] / 9) : 0);
      c0 = WATER_IN[0] + (WATER_OUT[0] - WATER_IN[0]) * t; c1 = WATER_IN[1] + (WATER_OUT[1] - WATER_IN[1]) * t; c2 = WATER_IN[2] + (WATER_OUT[2] - WATER_IN[2]) * t;
    } else {
      [c0, c1, c2] = landPx(PX3, b, low, k, wood && ihash(x | 0, y | 0, 44) < wood * 1.4 ? 0.75 : wood * 0.4, hill?.snow ? bil(hill.snow, hill.n, i + 0.5, j + 0.5) : 0);
      if (hill) { const v = bil(hill.lit, hill.n, i + 0.5, j + 0.5); c0 *= v; c1 *= v; c2 *= v; }
    }
    if (near && village.inBounds(x, y)) {
      let col = null;
      if (village.inOwnHouse(x, y) || village.inTavern(x, y) || village.inVillageHouse(x, y)) col = ROOF;
      else if (village.pondDist(x, y) < 1) col = POND;
      else if (village.distToPath(x, y) < 0.8) col = PATH;
      if (col) [c0, c1, c2] = col;
    }
    if (town) { const col = cityPx(x, y); if (col) [c0, c1, c2] = col; }
    if (road && road[j * N + i] & 1) { c0 += (PATH[0] - c0) * 0.8; c1 += (PATH[1] - c1) * 0.8; c2 += (PATH[2] - c2) * 0.8; }
    d[o] = c0; d[o + 1] = c1; d[o + 2] = c2; d[o + 3] = 255;
  }
  return d;
}

// The picture of a big square of land from its corner (x0, y0), n × n px of stride tiles each, RGBA, for the widest zooms of the whole
// map (ui/mapall.js): from the generator's biomes and heights alone, a point per px, with no chunk worked out. Beyond the poles it is
// see-through. A generator: it stops every few rows (the worker has other things to do), and gives the pixels at the end
const FAR_ROWS = 4, FAR_STEEP = 2.5, FAR_BLUR = 2;        // (rows between two stops; how much steeper the land looks where a px is wide: else it would look flat; px either side the crowns are averaged over)
export function* farPixels(gen, x0, y0, stride, n, year) {
  // (a little off the middle of the tiles: points on them, gen.biomeAt would remember one by one)
  const at = k => (k + 0.5) * stride + 0.3, m = n + 2, h = new Float32Array(m * m), d = new Uint8ClampedArray(n * n * 4), V = village.BOUNDS;
  const town = x0 < V.x1 && x0 + n * stride > V.x0 && y0 < V.y1 && y0 + n * stride > V.y0, steep = stride > 4 ? FAR_STEEP : 1, SEA = -2.6;
  const low = bareSeason(year), line = snowLine(year) > 0, one = stride <= 1;
  for (let j = 0; j < m; j++) {
    const y = Math.max(NORTH, Math.min(SOUTH - 0.01, y0 + at(j - 1)));
    for (let i = 0; i < m; i++) h[j * m + i] = gen.groundAt(wrapX(x0 + at(i - 1)), y);
    if (j % FAR_ROWS === FAR_ROWS - 1) yield;
  }
  const up = q => Math.max(0, h[q]);
  // (wider than a tile a px, the crowns there on average, and that over the FAR_BLUR px around: a wood that ends on bare rock fades
  // into it over a few px, as it does seen from that far, and is no hard-edged blot on it, the more so under the snow, where the
  // rock is white and the dark crowns are not. Biomes for the edges too, so that two pictures side by side meet)
  const R = one ? 0 : stride >= 8 ? FAR_BLUR : FAR_BLUR * 2, mb = n + 2 * R, bio = new Uint8Array(mb * mb), crowns = one ? null : new Float32Array(mb * mb), rows = one ? null : new Float32Array(mb * mb);
  for (let j = 0; j < mb; j++) {
    const y = Math.max(NORTH, Math.min(SOUTH - 0.01, y0 + at(j - R)));
    for (let i = 0; i < mb; i++) {
      const b = bio[j * mb + i] = gen.biomeAt(wrapX(x0 + at(i - R)), y);
      if (crowns) { const wood = WOOD[b] || 0, p = Math.min(1, wood * 1.4); crowns[j * mb + i] = p * 0.75 + (1 - p) * wood * 0.4; }
    }
    if (j % FAR_ROWS === FAR_ROWS - 1) yield;
  }
  if (crowns) {   // (a box, first along the rows, then down them)
    for (let j = 0; j < mb; j++) for (let i = R; i < mb - R; i++) { let t = 0; for (let k = -R; k <= R; k++) t += crowns[j * mb + i + k]; rows[j * mb + i] = t; }
    const div = (2 * R + 1) * (2 * R + 1);
    for (let j = R; j < mb - R; j++) for (let i = R; i < mb - R; i++) { let t = 0; for (let k = -R; k <= R; k++) t += rows[(j + k) * mb + i]; crowns[j * mb + i] = t / div; }
  }
  for (let j = 0; j < n; j++) {
    const y = y0 + at(j);
    if (y >= NORTH && y < SOUTH) for (let i = 0; i < n; i++) {
      const x = wrapX(x0 + at(i)), q = (j + 1) * m + i + 1, o = (j * n + i) * 4, inside = town && village.inBounds(x, y);
      let c0, c1, c2;
      if ((h[q] < 0 || riverShows(x, y, at(1) - at(0))) && !inside) {
        const t = ss(-0.2, SEA, h[q]) * 0.75 + ss(SEA, SEA - 9, h[q]) * 0.25;
        c0 = WATER_IN[0] + (WATER_OUT[0] - WATER_IN[0]) * t; c1 = WATER_IN[1] + (WATER_OUT[1] - WATER_IN[1]) * t; c2 = WATER_IN[2] + (WATER_OUT[2] - WATER_IN[2]) * t;
      } else {
        // (as thumbPixels paints a tile, a px of one tile; of more, their mean: the tones' patches and the crowns, which would only be grain)
        const g = (j + R) * mb + i + R, b = bio[g], wood = WOOD[b] || 0, tx = Math.floor(x) + 0.5, ty = Math.floor(y) + 0.5;
        const k = one ? toneOf(patchAt(tx, ty, gen.seed)) : 0.5, a = one ? (wood && ihash(tx | 0, ty | 0, 44) < wood * 1.4 ? 0.75 : wood * 0.4) : crowns[g];
        const ny = (up(q + m) - up(q - m)) / (2 * stride), nx = (up(q + 1) - up(q - 1)) / (2 * stride);
        [c0, c1, c2] = landPx(PX3, b, low, k, a, line ? snowCover(year, x, y, up(q), ny * NC - nx * NS, Math.hypot(nx, ny)) : 0);
        if (inside) {
          const col = village.inOwnHouse(x, y) || village.inTavern(x, y) || village.inVillageHouse(x, y) ? ROOF : village.pondDist(x, y) < 1 ? POND : village.distToPath(x, y) < 0.8 ? PATH : null;
          if (col) [c0, c1, c2] = col;
        } else { const col = cityPx(x, y, stride); if (col) [c0, c1, c2] = col; const v = landLight((up(q + 1) - up(q - 1)) / (2 * stride) * steep, (up(q + m) - up(q - m)) / (2 * stride) * steep); c0 *= v; c1 *= v; c2 *= v; }
      }
      d[o] = c0; d[o + 1] = c1; d[o + 2] = c2; d[o + 3] = 255;
    }
    if (j % FAR_ROWS === FAR_ROWS - 1) yield;
  }
  return d;
}

// The land of the 3D map (three/map3d.js): n × n heights, s tiles apart from (x0, y0), row by row; the water level where there is
// water, and NONE (no height is looked at there) outside the chunks of seen (mw × mh of them from chunk (mx, my), not wrapped, 1: explored)
export const NONE = -1;
export function satHeights(gen, { x0, y0, s, n, mx, my, mw, mh, seen }) {
  const out = new Float32Array(n * n).fill(NONE);
  for (let j = 0; j < n; j++) {
    const y = y0 + j * s, kj = Math.floor(y / CHUNK) - my;
    if (kj < 0 || kj >= mh || y < NORTH || y >= SOUTH) continue;
    for (let i = 0; i < n; i++) {
      const x = x0 + i * s, ki = Math.floor(x / CHUNK) - mx;
      if (ki < 0 || ki >= mw || !seen[kj * mw + ki]) continue;
      const wx = wrapX(x), h = village.inBounds(wx, y) ? village.HOME_H : gen.groundAt(wx, y);
      out[j * n + i] = h < 0 ? WATER_Y : h;
    }
  }
  return out;
}
// The trees of a chunk for the 3D map, TREE numbers each: x, y (in the chunk), the radius of the crown, how tall, its colour (0xrrggbb)
// and its shape (0: round, 1: a cone, 2: low). gone and clear: as in satPixels
export const TREE = 6;
const CONE = new Set(['pine', 'snowPine']), LOW = new Set(['bush', 'boulder', 'snowBoulder']);
export function satTrees(gen, cx, cy, year, { gone = null, clear = null } = {}) {
  const season = lookSeason(year, (cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK);
  const out = [], x0 = cx * CHUNK, y0 = cy * CHUNK;
  for (const [x, y, r, kind, key, h] of treesOf(gen, cx, cy)) {
    if (gone?.has(key) || clear?.some(b => x + x0 > b[0] && x + x0 < b[2] && y + y0 > b[1] && y + y0 < b[3])) continue;
    const set = CROWN[kind][season], col = set ? set[Math.floor(h * 997) % set.length] : TWIG, v = 0.94 + h * 0.16;
    const [a, b, c] = col.map(k => Math.max(0, Math.min(255, Math.round(k * v)))), shape = CONE.has(kind) ? 1 : LOW.has(kind) ? 2 : 0;
    out.push(x, y, set ? r : r * 0.7, shape === 1 ? r * 3.4 : shape === 2 ? r * 1.1 : kind === 'palm' || kind === 'cactus' ? r * 2.2 + 1.2 : r * 2.1, a * 65536 + b * 256 + c, shape);
  }
  return new Float32Array(out);
}

// The same land from so far away that a pixel is many tiles (world/globepixels.js, the planet as a globe): what thumbPixels
// paints, on average. farLand: the colour of a biome, its ground and its crowns, as [r, g, b]; farWater: that of the water
// over a bed h metres under 0 (h: negative), into out
const FAR = new Map();
export function farLand(b, season) {
  const k = b * 4 + season;
  let c = FAR.get(k);
  if (c) return c;
  const pal = seasonalPalette(b, BIOMES[b], season), wood = WOOD[b] || 0, p = Math.min(1, wood * 1.4), a = wood && p * 0.75 + (1 - p) * wood * 0.4;
  const crown = CROWN[b === B.PINES ? 'pine' : b === B.SNOW ? 'snowPine' : 'oak'][season]?.[0] || TWIG;
  FAR.set(k, c = [0, 1, 2].map(i => { const g = (pal[0][i] + pal[1][i]) / 2; return g + (crown[i] - g) * a; }));
  return c;
}
export function farWater(h, out) {
  const t = Math.max(ss(0.3, 2.3, -h) * 0.75, Math.min(1, (-h - 2.2) / 9));
  for (let i = 0; i < 3; i++) out[i] = WATER_IN[i] + (WATER_OUT[i] - WATER_IN[i]) * t;
  return out;
}
