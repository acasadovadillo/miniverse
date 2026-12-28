// The world's ground, in numbers: what the 3D view needs to make the terrain blocks (their heights) and
// paint their texture (the pixels of each chunk), and the tiles' biomes. They are all pure functions of the
// generator, with nothing of drawing or document: so they are computed alike in the main thread (if there is no other)
// and in the separate thread (genworker.js), which is where they normally go so the game does not stutter when breaking
// new ground.
import { CHUNK, RES } from './gen.js';
import { chunkInCity, streetsIn, cityPaint } from './city.js';
import { B, BIOMES, climate, classify, biomeAt, wetness, depthOfWet, heightOf, deepOf, reliefOf, riverAt, lookSeason, bareSeason, snowRound, landCode } from './biomes.js';
import { inCountry } from './city.js';
import { TOWNS_V } from './townindex.js';
import { HX, HY, HOME_H } from './homeat.js';
import * as village from './village.js';
import { seasonalPalette } from '../art/seasons.js';
import { ihash, vnoise, rgbOf } from '../util.js';
import { wrapNoise, wrapX } from './planet.js';
import { PAL, SUELO_V2 } from '../arte.js';
import { apagada } from '../opciones.js';

export const BLOCK = CHUNK * 4;         // side of a ground block, in tiles (metres)
export const PX = 4;                    // texture pixels per metre
// Dunes, path (light and dark), sand and mud (from the sober palette). The shore, by class (sand, mud, silt): the dry
// edge and the wet one by the water; and the water itself, painted on the ground (the water mesh on top fades at the
// edge, so the shoreline is given by this paint, which is finer than the mesh): from light at the shore, with a
// line of foam, to deep
const DUNE = rgbOf('#b3a27c'), DIRT = rgbOf(PAL.suelo.camino), DIRT_D = rgbOf(PAL.suelo.tierra), SAND = rgbOf(PAL.suelo.arena), MUD = rgbOf(PAL.suelo.barro);
const SHORE = [[SAND, rgbOf('#8f8164')], [rgbOf('#80745d'), rgbOf('#665b48')], [rgbOf('#5a5244'), rgbOf('#3f3a30')], [rgbOf('#a39b8b'), rgbOf('#6f695d')]];
const SHALLOW_W = rgbOf(PAL.agua.orilla), DEEP = rgbOf(PAL.agua.profunda), FOAM = rgbOf(PAL.agua.espuma);
// The deep bed (deepOf > 0: the open sea and the middle of the big lakes, for diving), seen from under the water: in the sea,
// rippled sand that gives way to rock further out; in a lake, its mud. Pre-darkened towards the deep water colour, so from
// above (through the water, 0.85-0.92 opaque) it still reads as deep water, darker the deeper. ?fondo=0: as before
const BED_SAND = rgbOf('#a39573'), BED_SAND_D = rgbOf('#8a7d60'), BED_ROCK = rgbOf('#6c6a62'), BED_ROCK_D = rgbOf('#55544e');
const DEEP_PAINT = !apagada('fondo');
const BR = wrapNoise(0.09), BR2 = wrapNoise(0.35);
// The ground's big patches (40 to 200 m): dry pasture and lush green that change with the season, and lighter or
// darker. They are shared by the ground (paintPixels) and the grass clumps on top (nature3d.js), so they match. Per season:
// how far it goes to dry, how far to lush and how much the value changes (in winter, under the snow, hardly at all)
export const MAC_K = [[0.35, 0.45, 1], [0.6, 0.35, 1], [0.5, 0.25, 0.9], [0, 0, 0.35]];
const MAC_DRY = ['#8b8562', '#94864c', '#8e7440'].map(rgbOf), MAC_LUSH = ['#566b35', '#4f6230', '#5f6233'].map(rgbOf), WARM = rgbOf('#a8865a'), MAC = {};
// The patches at (x, y): dry and lush from 0 to 1 and v, the value (from 0.88 to 1.12). u: the wetness there (wetness;
// -10 if not known): by the shore, a lush strip of about 5 m (the dry is not removed: otherwise, in a dry patch the shore
// and its clumps, which work it out coarser, would come out in opposite colours). They are written into out so as not to
// create objects in the big loops. (With the noise that wraps around the planet: otherwise, the patches would draw a line
// at the seam)
const MA = wrapNoise(0.021), MB = wrapNoise(0.0065), MC = wrapNoise(0.06);
export function macroOf(x, y, S, u, out) {
  const a = MA(x, y, S + 91), b = MB(x, y, S + 92), c = MC(x, y, S + 93);
  const m = a * 0.55 + b * 0.3 + c * 0.15, near = ss(-6, -0.6, u);
  out.dry = ss(0.5, 0.74, m);
  out.lush = Math.max(ss(0.46, 0.24, m), near * 0.85);
  out.v = 0.88 + 0.24 * (a * 0.6 + c * 0.4);
  return out;
}
// How much grass a slope holds (sl: how much the ground rises per metre), with the same rule as the ground shader
// (terrain.js): from ny 0.85 (sl 0.62) there is rock, and there are no clumps; from ny 0.97 to 0.86 (sl 0.25 to 0.59)
// the grass thins and a little over half is left. It is the probability that a tile with grass keeps it: it is used by
// the clumps (nature3d.js) and the scythe (scenes.js, grassAt), so what is not seen is not mown
export const grassKeep = sl => (1 - ss(0.5, 0.72, sl)) * (1 - 0.45 * ss(0.25, 0.55, sl));
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// A river's bed (rivers.js): pale limestone gravel, in bars of finer and coarser, with the silt of the last flood and some grass on it
const GRAVEL = ['#aca89e', '#8f8b81', '#67645d', '#9a917d'].map(rgbOf);
function gravelOf(x, y, S) {
  const a = vnoise(x * 0.16, y * 0.16, S + 8821), b = vnoise(x * 0.9, y * 0.9, S + 8822), c = vnoise(x * 3.7, y * 3.7, S + 8823);
  const col = mix3(mix3(GRAVEL[0], GRAVEL[1], ss(0.3, 0.75, a * 0.6 + b * 0.4)), GRAVEL[3], ss(0.6, 0.85, vnoise(x * 0.07, y * 0.07, S + 8824)) * 0.7);
  const cob = vnoise(x * 1.9, y * 1.9, S + 8826);   // (the pebbles, and the cobbles between them)
  return mix3(mix3(col, GRAVEL[2], ss(0.62, 0.9, c) * 0.75), GRAVEL[0], ss(0.66, 0.85, cob) * 0.6);
}

// The village's own ground: the dirt path (with its irregular edge), your house's entrance and the pond's
// sand shore, with the mud bottom
function villageGround(x, y, col, S) {
  const n1 = vnoise(x * 0.6, y * 0.6, S + 14), n2 = vnoise(x * 2.1, y * 2.1, S + 15);
  const p = village.distToPath(x, y) + (n1 - 0.5) * 0.35, door = Math.hypot((x - village.DOOR.x) / 1.6, (y - village.DOOR.y - 0.1) / 0.8);
  const t = Math.max(1 - ss(0.62, 0.95, p), 1 - ss(0.85, 1.1, door));
  if (t > 0) col = mix3(col, mix3(DIRT, DIRT_D, n2 * 0.9), t);
  const pd = village.pondDist(x, y) + (n1 - 0.5) * 0.14;
  if (pd < 1.3) col = mix3(col, pd < 1 ? mix3(MUD, SAND, ss(0.6, 1, pd)) : SAND, 1 - ss(1.12, 1.3, pd));
  return col;
}

// The roads (roads.js): dirt worn down to the soil, with the two ruts of the carts and what the ground has left between them; a track, one
// worn line. In the sand and the rock, packed ground; under snow, trodden snow with the mud showing in the ruts. q: where it is of the
// nearest road (Roads.nearIn); wet: not under the water
const RUT = rgbOf('#5d4c3a'), STONE = rgbOf('#8b8478'), PACKED = rgbOf('#a3895f'), SLUSH = rgbOf('#9c968c');
function roadGround(x, y, col, S, q, biome) {
  const n1 = vnoise(x * 0.7, y * 0.7, S + 8811), n2 = vnoise(x * 2.4, y * 2.4, S + 8812), n3 = vnoise(x * 5.3, y * 5.3, S + 8813), n4 = vnoise(x * 0.16, y * 0.16, S + 8814);
  const half = q.half;
  const d = q.d + (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.18, lum = (col[0] * 0.3 + col[1] * 0.59 + col[2] * 0.11) / 255, ch = (Math.max(col[0], col[1], col[2]) - Math.min(col[0], col[1], col[2])) / 255, snow = ss(0.62, 0.78, lum) * (1 - ss(0.06, 0.14, ch));
  if (d > half + 0.75) return col;
  let dirt = mix3(DIRT, DIRT_D, 0.15 + n2 * 0.6);
  if (biome === B.ROCKY) dirt = mix3(dirt, STONE, 0.55);
  else if (biome === B.DESERT || biome === B.BEACH) dirt = mix3(mix3(col, PACKED, 0.6), DIRT_D, n2 * 0.18);
  if (n3 > 0.8) dirt = mix3(dirt, STONE, (n3 - 0.8) * 2.2);   // (pebbles)
  if (snow > 0) dirt = mix3(dirt, mix3(SLUSH, col, 0.35 + n2 * 0.35), snow * 0.8);
  if (!q.cart) {
    const t = (1 - ss(half - 0.42, half + 0.22, d)) * (0.62 + 0.38 * ss(0.25, 0.6, n4 * 0.6 + n1 * 0.4));
    return mix3(col, mix3(dirt, RUT, 0.22 * (1 - ss(0, 0.3, d))), t * 0.9);
  }
  // (its verge, half trodden; the ruts; and the strip between them, where the grass holds here and there)
  const t = 1 - ss(half - 0.28, half + 0.16, d), verge = (1 - ss(half, half + 0.75, d)) * 0.3 * n1, a = Math.abs(q.side) + (n1 - 0.5) * 0.12, w = a - 0.63, rut = Math.exp(-w * w / 0.045);
  let road = mix3(dirt, snow > 0 ? mix3(RUT, SLUSH, 0.25) : RUT, rut * (0.5 + 0.3 * n2));
  const strip = (1 - ss(0.16, 0.42, a)) * ss(0.3, 0.6, n4 * 0.5 + n1 * 0.5) * 0.75;
  if (strip > 0) road = mix3(road, col, strip);
  const f = 1 + (n3 - 0.5) * 0.1;
  return mix3(col, [road[0] * f, road[1] * f, road[2] * f], Math.max(t, verge));
}

// The ground's depth at a point, continuous (0 on land; in the village, its height: HOME_H): the village pond by its distance; the rest, by
// the climate (gen.depthAt)
export function depthOf(gen, x, z) {
  if (village.inBounds(x, z)) {
    const pd = village.pondDist(x, z);
    return HOME_H + (pd < 1 ? -0.7 * (1 - pd * pd) - 0.1 : pd < 1.3 ? -0.1 * (1 - (pd - 1) / 0.3) : 0);
  }
  return gen.depthAt(x, z);
}
// The same, as the ground mesh gives it (one vertex per tile and, in between, the two triangles of each tile,
// like terrain.heightAt): to put something on the ground before its block is made so that later it neither floats nor
// sinks. w: the game's world (scenes.js), to level each vertex next to what is built (padK), as the mesh does; if there
// is nothing to level near this tile (padNear), it is not even looked at
export function groundSmooth(gen, x, z, w = null) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fu = x - x0, fv = z - z0;
  const k = w?.padK && (!w.padNear || w.padNear(x0, z0, x0 + 1, z0 + 1)) ? w : null;
  const at = (i, j) => { const h = groundOf(gen, i, j); return k && h > 0.01 ? k.padH(i, j, h) : h; };
  const b = at(x0 + 1, z0), c = at(x0, z0 + 1);
  // (each tile is two triangles: a-c-b and b-c-d)
  if (fu + fv <= 1) { const a = at(x0, z0); return a + (b - a) * fu + (c - a) * fv; }
  const d = at(x0 + 1, z0 + 1); return d + (c - d) * (1 - fu) + (b - d) * (1 - fv);
}
// The ground's height (without what is built): in the village, the pond's; outside, the water or the relief
// (gen.groundAt)
export function groundOf(gen, x, z) {
  if (village.inBounds(x, z)) return depthOf(gen, x, z);
  return gen.groundAt(x, z);
}
// The same with that point's climate already computed (c, from climate): it gives exactly the same as groundOf, bit by
// bit (the same sums as gen.groundAt), and so blockHeights gets the biome and the height of each vertex in one go
function groundWith(gen, x, z, c) {
  if (village.inBounds(x, z)) return depthOf(gen, x, z);
  const u = wetness(c);
  return heightOf(c, u, x, z, gen.seed);
}

// A block's heights, one vertex per tile and all exact (the relief tile by tile, sunk where there is water
// by the continuous depth: the same as gen.groundAt, which is what what is built uses to rest on), plus the ring
// of vertices around (edge: those of the tile before and after on each side, so the edge normals
// come out equal to those of the next block), the normals (blockNormals), and the biomes of its corners (n+2 per side,
// from one tile before the block) and of the centres of its tiles (BLOCK per side), so the game does not have
// to work them out again. water: whether there is anything under water in the block (for its mesh)
// (the biome corners and the vertices with their ring are the same points: the climate is computed once for both)
// If there is water, also the wetness of each point (wet, n+2 per side, like the corners: wetOf) and, from there, the shore
// of each vertex (shore: blockShore), for the foam, the transparency and the reflected bank. It comes almost free: the
// climate is already computed
export function blockHeights(gen, bx, bz) {
  const x0 = bx * BLOCK, z0 = bz * BLOCK, n = BLOCK + 1, m = n + 2, S = gen.seed, c = {};
  const corners = new Uint8Array(m * m), centers = new Uint8Array(BLOCK * BLOCK), heights = new Float32Array(n * n), edge = new Float32Array(4 * n), wet = new Float32Array(m * m);
  let water = false;
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) {
    const x = x0 + i, z = z0 + j;
    climate(x, z, S, c);
    corners[(j + 1) * m + i + 1] = classify(c.T, c.M, c.C, c.R, c.L, c.K, c.P, c.f, 0, c.Q, c.Tl, c.Ml);   // (= biomeAt)
    wet[(j + 1) * m + i + 1] = wetOf(x, z, c);
    const ii = i < 0 || i === n, jj = j < 0 || j === n;
    if (ii && jj) continue;   // (the ring's corners are not needed)
    const h = groundWith(gen, x, z, c);
    if (!ii && !jj) { heights[j * n + i] = h; if (h < 0 || wet[(j + 1) * m + i + 1] > 0) water = true; }
    else edge[ii ? (i < 0 ? 0 : n) + j : (j < 0 ? 2 * n : 3 * n) + i] = h;
  }
  for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) centers[j * BLOCK + i] = biomeAt(x0 + i + 0.5, z0 + j + 0.5, S);
  return { heights, edge, normals: blockNormals(heights, edge, n), water, corners, centers, n, m, wet: water ? wet : null, shore: water ? blockShore(wet, n, corners, shoreBiome(x0, z0, S)) : null };
}
// A point's wetness, continuous and with the shore at 0 (> 0 in the water): wetness's with the climate there (c) and, in
// the village, the pond's by its distance (its mesh's shore, where the bottom drops below WATER_Y, at pondDist 0.986; ×3.2:
// roughly metres, though only its sign and its continuity matter)
const wetOf = (x, z, c) => village.inBounds(x, z) ? (0.986 - village.pondDist(x, z)) * 3.2 : wetness(c);
// The shore of each vertex of a block, from the wetness (wet: n+2 per side, with one point of margin): four numbers per
// vertex, the signed distance to the shore in metres (> 0 in the water, from -4 to 12), the direction toward the deep (x,
// z) and how tall what is on that shore is (BANK_H, by the biome of the land behind: corners, as in blockHeights): what
// the water reflects at water level. The distance is u / |∇u|, exact by the shoreline, which is where it matters (the
// foam, the transparency and the reflected bank); far away it stays at 12. With the gradient by central differences, a
// block's edge gives the same from the two blocks that share it: the foam is not cut every 64 m
// (biome(i, j): the biome of a vertex outside the corners, in block coordinates: shoreBiome. With it, the bank's height
// also matches at the edge: the two blocks look at the same world point, without each one clipping it to its ring)
export function blockShore(wet, n, corners, biome = null, out = new Float32Array(n * n * 4)) {
  const m = n + 2;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const c = (j + 1) * m + i + 1, gx = (wet[c + 1] - wet[c - 1]) * 0.5, gz = (wet[c + m] - wet[c - m]) * 0.5, g = Math.hypot(gx, gz), o = (j * n + i) * 4;
    const sd = Math.max(-4, Math.min(12, wet[c] / Math.max(g, 0.02))), dx = g > 1e-4 ? gx / g : 0, dz = g > 1e-4 ? gz / g : 0;
    out[o] = sd; out[o + 1] = dx; out[o + 2] = dz;
    // (the shore's: the first point of land going toward it, a metre and a half past the line; if it falls outside the block
    // and its ring, it is computed there, which is few points and only by the edge; without biome, the edge's)
    let h = 0;
    if (corners && (dx || dz) && sd < 9) for (let k = 0; k < 3; k++) {
      const back = Math.max(sd, 0) + 1.5 + k * 2, ri = Math.round(i - dx * back), rj = Math.round(j - dz * back);
      const b = ri >= -1 && ri <= n && rj >= -1 && rj <= n ? corners[(rj + 1) * m + ri + 1]
        : biome ? biome(ri, rj) : corners[(Math.max(-1, Math.min(n, rj)) + 1) * m + Math.max(-1, Math.min(n, ri)) + 1];
      if (!BIOMES[b]?.water) { h = BANK_H[b] ?? 1; break; }
    }
    out[o + 3] = h;
  }
  return out;
}
// The biome of a vertex of a block (i, j from its corner x0, z0), even if it falls outside it: the same as its corners
export const shoreBiome = (x0, z0, seed) => (i, j) => biomeAt(x0 + i, z0 + j, seed);
// The shore's height by biome (metres): the sand of the beach and the desert, almost nothing; the meadow's grass and reeds,
// a little over a metre; the forest and the pines, the trees; the swamp, reeds and bushes; the rock, its crags
const BANK_H = { [B.BEACH]: 0.3, [B.DESERT]: 0.3, [B.MEADOW]: 1.2, [B.FOREST]: 5, [B.PINES]: 6, [B.SWAMP]: 2.5, [B.SNOW]: 0.8, [B.ROCKY]: 1.6, [B.ICE]: 0.4 };
// A block's ring: edge[0..n) the column before (x0 - 1, z0 + j), [n..2n) the one after (x0 + n), [2n..3n) the
// row before (x0 + i, z0 - 1) and [3n..4n) the one after (z0 + n)
export const edgeAt = (n, i, j) => i < 0 ? j : i >= n ? n + j : j < 0 ? 2 * n + i : 3 * n + i;
// The normals of a block's vertices, by central differences (with the ring at the edge): ∝ (-dh/dx, 1, -dh/dz).
// Each vertex gives the same normal whichever block it is computed from, and so there is no line of light every 64 m on
// the ranges (with the normals of each block's triangles separately, the edge only saw its own side)
export function blockNormals(H, edge, n, out = new Float32Array(n * n * 3)) {
  const at = (i, j) => (i < 0 || i >= n || j < 0 || j >= n ? edge[edgeAt(n, i, j)] : H[j * n + i]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (at(i - 1, j) - at(i + 1, j)) * 0.5, z = (at(i, j - 1) - at(i, j + 1)) * 0.5, l = 1 / Math.sqrt(x * x + 1 + z * z), o = (j * n + i) * 3;
    out[o] = x * l; out[o + 1] = l; out[o + 2] = z * l;
  }
  return out;
}

// The relief's footprint: it changes if anything that the heights and biomes of blockHeights come from changes (its
// code, the climate's and the relief's, or their constants, which show in what a few test points give). It is the key
// of what is saved (groundcache.js): with another seed or other code, what is saved is not valid. It is computed with
// the code that really runs in the thread (an old genworker.js from the browser's cache gives another footprint). Raise
// RELIEF_V by hand if something changes that this does not see
// (2: the deep sea and the big lakes for diving, deepOf; its noise is a constant outside any function text)
// (4: the rivers, each with the level of its water: rivers.js)
// (3: the village built from day one, its land with the annexes of its sites: village.js inBounds)
export const RELIEF_V = 8;
export function groundTag(gen) {
  let h = 2166136261;
  const f = new Float32Array(1), u = new Uint32Array(f.buffer), mix = v => { h = Math.imul(h ^ v, 16777619); };
  const text = fn => { const t = String(fn); for (let i = 0; i < t.length; i++) mix(t.charCodeAt(i)); };
  for (const fn of [blockHeights, groundWith, groundOf, depthOf, climate, classify, biomeAt, wetness, depthOfWet, heightOf, deepOf, reliefOf, riverAt, gen.groundAt, gen.depthAt, village.pondDist, village.inBounds, wetOf, ...landCode]) text(fn);
  // (test points: all over the planet, around the village and its pond, and a few random ones nearby)
  const P = [];
  for (let j = 0; j < 12; j++) for (let i = 0; i < 12; i++) P.push([-32768 + i * 5461.3 + j * 97, -6000 + j * 1000 + i * 31]);
  for (const [x, z] of [[village.POND.x, village.POND.y], [HX + 16, HY - 9], [HX - 63, HY - 5], [HX + 39.5, HY + 21.5], [HX + 60, HY - 24], [HX + 150, HY + 24], [HX - 120, HY + 40], [16, -9], [150, 24], [400, -300], [-900, 1200], [2000, -1500]]) P.push([x, z]);
  for (let k = 0; k < 64; k++) P.push([((k * 2654435761) % 4001) - 2000 + 0.25, ((k * 40503) % 3001) - 1500 + 0.75]);
  inCountry(() => { for (const [x, z] of P) { f[0] = groundOf(gen, x, z); mix(u[0]); mix(biomeAt(x, z, gen.seed)); } });   // (the same whatever has come of the towns)
  mix(BLOCK);
  return `s${gen.seed}.v${RELIEF_V}.${(h >>> 0).toString(36)}.t${TOWNS_V}`;
}

// The colour of the deep bed at (x, y), e metres below the shelf (deepOf); lake: a lake's (its mud, mud). The sea: sand
// with ripples across it (two noises bend them), rock patches growing with the depth, and all pre-darkened towards DEEP
function deepBed(x, y, S, e, lake, mud) {
  let bed;
  if (lake) bed = mix3(mud, DIRT_D, 0.25 + 0.3 * BR(x, y, S + 870));
  else {
    const n = BR(x, y, S + 871), ripple = 0.5 + 0.5 * Math.sin((x * 0.83 + y * 0.56) * 2.6 + n * 9 + BR2(x, y, S + 872) * 3);
    bed = mix3(BED_SAND, BED_SAND_D, ss(0.35, 0.95, ripple) * 0.8);
    const rock = ss(0.55, 0.75, BR(x, y, S + 873) + e * 0.025);
    if (rock > 0) bed = mix3(bed, mix3(BED_ROCK, BED_ROCK_D, BR2(x, y, S + 874)), rock);
  }
  return mix3(bed, DEEP, 0.45);
}

// The mean colour of each chunk of a block (16 chunks: the centre's biome with its palette for the season), to
// paint the texture to begin with while it is painted for real
export function blockColors(gen, bx, bz, year) {
  const out = new Uint8Array(16 * 3);
  for (let cj = 0; cj < 4; cj++) for (let ci = 0; ci < 4; ci++) {
    const x = (bx * 4 + ci + 0.5) * CHUNK, y = (bz * 4 + cj + 0.5) * CHUNK, season = lookSeason(year, x, y), b = gen.biomeAt(x, y), pal = seasonalPalette(b, BIOMES[b], season);
    out.set(pal[0], (cj * 4 + ci) * 3);
  }
  return out;
}

// What the biome blend spans when painting the ground, in quarter-tile samples: BLEND on each side (a strip
// of two tiles) plus SWAY, how far it moves with the noise so the strip does not follow the grid
const BLEND = 4, SWAY = 2, MARGIN = BLEND + SWAY;
// The biomes around a chunk (with MARGIN extra samples on each side, from the neighbouring chunks) and, if there is
// more than one land biome, how many samples of each there are in each rectangle (summed-area tables): so one knows in
// a moment how much of each biome there is around a point. Water does not count: its shore is already painted apart.
// With no border in the chunk (the usual case), returns null
function biomeBlend(gen, cx, cy, f) {
  const N = CHUNK * RES, P = N + 1 + 2 * MARGIN, grid = new Uint8Array(P * P), near = new Array(9), seen = new Uint8Array(BIOMES.length);
  near[4] = f;
  for (let j = -MARGIN; j <= N + MARGIN; j++) {
    const fy = j < 0 ? -1 : j > N ? 1 : 0, sj = j - fy * N, row = (j + MARGIN) * P + MARGIN;
    for (let i = -MARGIN; i <= N + MARGIN; i++) {
      const fx = i < 0 ? -1 : i > N ? 1 : 0, q = (fy + 1) * 3 + fx + 1, g = near[q] || (near[q] = gen.field(cx + fx, cy + fy));
      seen[grid[row + i] = g.biome[sj * g.n + i - fx * N]] = 1;
    }
  }
  const list = [];
  for (let b = 0; b < seen.length; b++) if (seen[b] && !BIOMES[b].water) list.push(b);
  if (list.length < 2) return null;
  const W = P + 1, sums = list.map(b => {
    const t = new Int32Array(W * W);
    for (let j = 0; j < P; j++) for (let i = 0; i < P; i++) t[(j + 1) * W + i + 1] = t[j * W + i + 1] + t[(j + 1) * W + i] - t[j * W + i] + (grid[j * P + i] === b ? 1 : 0);
    return t;
  });
  return { list, sums, W, P };
}

// The pixels of a chunk of the texture, seen from above: the biome colour of each quarter tile (from the chunk's
// biome field), blending the four tones of its palette smoothly and, at the borders, with the biomes around; by the water, the shore (sand, mud or silt,
// wet at the edge) and, below, the bottom, which darkens with depth; and the village's path and pond shore
// with the irregular edge. field: gen.field(cx, cy) (passed in so it can be cached apart)
export function paintPixels(gen, cx, cy, year, field = gen.field(cx, cy)) {
  const N = CHUNK * PX, step = RES / PX, S = gen.seed, f = field, near = gen.nearVillage(cx, cy), blend = biomeBlend(gen, cx, cy, f), way = gen.roads?.inChunk(cx, cy) || null, tiles = way && gen.roads.mask(cx, cy);
  const town = chunkInCity(cx, cy) || !!streetsIn(cx, cy), lanes = town ? streetsIn(cx, cy) : null;   // (the city: city.js)
  const d = new Uint8ClampedArray(N * N * 4), tone = (pal, k) => mix3(mix3(pal[3], pal[0], ss(0.18, 0.42, k)), mix3(pal[1], pal[2], ss(0.6, 0.85, k)), ss(0.45, 0.62, k));
  // (the winter's snow, tile by tile where its edge passes: earth.js)
  const low = bareSeason(year), snow = snowRound(year, (cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK), palsOf = season => blend && blend.list.map(b => seasonalPalette(b, BIOMES[b], season)), PA = {};
  if (snow >= 0) PA[3] = palsOf(3);
  if (snow <= 0) PA[low] = palsOf(low);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const si = Math.min(f.n - 1, Math.round(i * step)), sj = Math.min(f.n - 1, Math.round(j * step)), s = sj * f.n + si;
    const gx = cx * CHUNK + (i + 0.5) / PX, gy = cy * CHUNK + (j + 0.5) / PX, h = ihash(Math.floor(gx * PX), Math.floor(gy * PX), 77);
    const season = snow < 0 ? low : snow ? 3 : lookSeason(year, gx, gy), pals = PA[season];
    const biome = f.biome[s], info = BIOMES[biome], pal = seasonalPalette(biome, info, season);
    const k = f.patch[s] + (vnoise(gx * 0.9, gy * 0.9, S + 12) - 0.5) * 0.25;
    let col = tone(pal, k), own = 1;
    if (blend && !info.water) {
      // How much of each biome there is in a square around the point, moved with the noise (if in all it can
      // span there is only one biome, there is nothing to blend: the usual case, except in the border strip)
      const { list, sums, W, P } = blend, m = MARGIN, whole = sums[list.indexOf(biome)], all = (2 * m + 1) * (2 * m + 1);
      const inBox = (t, x0, y0, x1, y1) => t[y1 * W + x1] - t[y0 * W + x1] - t[y1 * W + x0] + t[y0 * W + x0];
      if (whole && inBox(whole, si, sj, si + 2 * m + 1, sj + 2 * m + 1) === all) { /* (only this biome) */ } else {
      const qx = si + m + Math.round((vnoise(gx * 0.8, gy * 0.8, S + 16) - 0.5) * 2 * SWAY), qy = sj + m + Math.round((vnoise(gx * 0.8, gy * 0.8, S + 17) - 0.5) * 2 * SWAY);
      const x0 = Math.max(0, qx - BLEND), x1 = Math.min(P, qx + BLEND + 1), y0 = Math.max(0, qy - BLEND), y1 = Math.min(P, qy + BLEND + 1);
      let total = 0, r = 0, g = 0, b = 0;
      for (let q = 0; q < list.length; q++) {
        const c = inBox(sums[q], x0, y0, x1, y1);
        if (!c) continue;
        const v = tone(pals[q], k);
        total += c; r += v[0] * c; g += v[1] * c; b += v[2] * c;
        if (list[q] === biome) own = c;
      }
      if (total) { col = [r / total, g / total, b / total]; own /= total; }
      }
    }
    if (biome === B.DESERT && Math.sin((gx + gy * 0.6) * 4 + f.patch[s] * 9) > 0.93) col = mix3(col, DUNE, 0.6 * own);
    if (!SUELO_V2 && !info.water) {
      // The big patches. How much green there is is measured by the colour and not by the biome: so it does not jump at
      // the already blended borders. The paths, the sand, the rock and the snow have no green and only change value (the
      // sand, a little warmer when dry). The shore and the village are painted afterwards and prevail
      macroOf(gx, gy, S, f.wet[s], MAC);
      const K = MAC_K[season], gr = ss(-0.06, 0.03, (col[1] - col[0]) / 255) * ss(0.04, 0.12, (col[1] - col[2]) / 255);
      if (gr > 0 && K[0]) { col = mix3(col, MAC_DRY[season], MAC.dry * K[0] * gr); col = mix3(col, MAC_LUSH[season], MAC.lush * K[1] * gr); }
      const sandy = ss(0.12, 0.24, (col[0] - col[2]) / 255) * ss(140, 175, col[0]);
      if (sandy > 0) col = mix3(col, WARM, MAC.dry * 0.3 * sandy);
      const vv = 1 + (MAC.v - 1) * K[2];
      col = [col[0] * vv, col[1] * vv, col[2] * vv];
    }
    if (f.gravel && f.gravel[s] > 0) { const g = ss(0.25, 0.7, f.gravel[s] + (vnoise(gx * 1.3, gy * 1.3, S + 8825) - 0.5) * 0.5); if (g > 0) col = mix3(col, gravelOf(gx, gy, S), g); }
    const u = info.water ? Math.max(f.wet[s], -0.2) : f.wet[s];   // (the dithering of the water biomes, as a wet edge)
    if (u > -0.45) {   // the shore, the wet edge and the bottom
      const [dry, wetc] = SHORE[f.shore[s]];
      col = u <= 0 ? mix3(col, mix3(dry, wetc, ss(-0.2, 0, u)), ss(-0.45, -0.15, u)) : mix3(mix3(SHALLOW_W, DEEP, ss(0, 1, u)), FOAM, 0.6 * (1 - ss(0, 0.08, u)));
      const e = DEEP_PAINT && f.deep ? f.deep[s] : 0;
      if (e > 0) col = mix3(col, deepBed(gx, gy, S, e, f.lake[s], SHORE[f.shore[s]][1]), ss(0, 3, e));
    }
    const sh = 1 + (h - 0.5) * 0.08;
    if (near && village.inBounds(gx, gy)) col = villageGround(gx, gy, col, S);
    if (tiles && u < -0.05 && tiles[(j >> 2) * CHUNK + (i >> 2)] && !(near && village.inBounds(gx, gy))) { const q = gen.roads.nearIn(way, wrapX(gx), gy); if (q) col = roadGround(gx, gy, col, S, q, biome); }
    let hard = 255;   // (what is laid, for the detail of terrain.js groundMaterial: 235 slabs, 215 tarmac)
    if (town) { const c = cityPaint(gx, gy, col, lanes); if (c !== col) { col = c; hard = c.tar ? 215 : 235; } }
    const o = (j * N + i) * 4;
    d[o] = col[0] * sh; d[o + 1] = col[1] * sh; d[o + 2] = col[2] * sh; d[o + 3] = hard;
  }
  return d;
}
