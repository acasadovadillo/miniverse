// Biomes. Temperature, sea or land, and the height of the ground come from the real Earth (earth.js: ETOPO 2022 and Natural Earth,
// with the game's small hills); moisture, rock, ponds and the small detail, from noise with the seed. From them, the biome.
import { smoothstep, rgbOf } from '../util.js';
import { WATER_Y } from './planet.js';
import * as earth from './earth.js';
import { keptLand } from './keptland.js';
import { riverRaw, valley } from './rivers.js';
import { tonos, tonosSuelo, SUELO_V2 } from '../arte.js';

export { realHeight, lookSeason, bareSeason, snowRound, snowCover, snowLine, yearCode, SNOW_LINE } from './earth.js';
export { waterY, riverAt, COURSES } from './rivers.js';
// The land: the Earth's (earth.js); and, in a game brought from the world before, the land it keeps of then (keptland.js) and the mix
// of both at its rim. k: how much of the ground there is of then
export function climate(x, y, seed, out = {}) {
  const K = keptLand(), k = K ? K.weight(x, y) : 0;
  if (k === 1) return K.climate(x, y, out);
  earth.climate(x, y, seed, out);
  return k > 0 ? K.blend(x, y, k, out) : out;
}
export function reliefOf(c, u, x, y, seed) {
  const K = keptLand(), k = K ? K.weight(x, y) : 0;
  if (k === 1) return K.relief(c, u, x, y);
  const h = earth.reliefOf(c, u, x, y, seed);
  return k > 0 ? K.blendRelief(h, u, x, y, k, c.W || 0) : h;
}
export function deepOf(c, x, y, seed) {
  const K = keptLand(), k = K ? K.weight(x, y) : 0;
  if (k === 1) return K.deep(c, x, y);
  const e = earth.deepOf(c, x, y, seed);
  return k > 0 ? K.blendDeep(e, x, y, k, wetness(c)) : e;
}
export const treeAt = (tx, ty, b, seed) => (keptLand()?.own(tx, ty) ? undefined : earth.treeAt(tx, ty, b, seed));   // (undefined: the generator's own choice, as then)
export const shrubsAt = (x, y, seed) => (keptLand()?.own(x, y) ? 0.014 : earth.shrubsAt(x, y, seed));
export const landCode = [earth.climate, earth.reliefOf, earth.deepOf, riverRaw, valley];   // (for ground.js groundTag)
export { WATER_Y };   // (the water level: see planet.js)

export const B = { OCEAN: 0, SHALLOW: 1, BEACH: 2, MEADOW: 3, FOREST: 4, PINES: 5, SWAMP: 6, DESERT: 7, SNOW: 8, ROCKY: 9, ICE: 10, LAKE: 11 };

// Each biome with its colour from the sober palette (section 4.8 of docs/propuesta-arte.md), in four tones (see
// tonos())
export const BIOMES = [
  { name: 'Mar', base: '#2f4a4f', water: 'deep' },
  { name: 'Aguas poco profundas', base: '#47666a', water: 'shallow' },
  { name: 'Playa', base: '#c9b88e' },
  { name: 'Pradera', base: '#6e7a55' },
  { name: 'Bosque', base: '#4f5e42' },
  { name: 'Bosque de pinos', base: '#46553f' },
  { name: 'Pantano', base: '#4e5740' },
  { name: 'Desierto', base: '#b9a681' },
  { name: 'Tundra nevada', base: '#d9dddc' },
  { name: 'Montaña rocosa', base: '#7c786e' },
  { name: 'Hielo', base: '#b4cdd6' },
  { name: 'Lago', base: '#355a63', water: 'deep' },
];
// The ground palette (since 2026-11-10): a richer and somewhat darker olive, to match the grass tufts on top (the
// ground detail no longer lightens: see terrain.js), with its contrast between tones (see tonosSuelo). The water and the
// ice, and everything with ?suelo=0 (or =v2), as before
const SUELO = { [B.BEACH]: ['#c4ae81', 0.6], [B.MEADOW]: ['#6a7845', 1], [B.FOREST]: ['#4d5a33', 1], [B.PINES]: ['#4a5537', 1], [B.SWAMP]: ['#4b5535', 1], [B.DESERT]: ['#b9a275', 0.6], [B.SNOW]: ['#dde1e2', 0.3], [B.ROCKY]: ['#7a766b', 0.8] };
BIOMES.forEach((b, i) => { const s = !SUELO_V2 && SUELO[i]; b.pal = s ? tonosSuelo(s[0], s[1]) : tonos(b.base); b.rgb = b.pal.map(rgbOf); });

// Biome from the climate. j: a small random offset so the borders end up dithered. Q: how far one
// is inside a polar cap (all ice, also the sea)
export function classify(T, M, C, R, L, K, P, f, j = 0, Q = 0, Tl = T, Ml = M) {
  if (Q + j * 2 > 0.5) return B.ICE;
  const c = C + j * 0.3, t = T + j, m = M + j;   // the coast changes slowly: little randomness, or the shore comes out very wide
  if (c < 0.34) return B.OCEAN;
  if (c < 0.36) return B.SHALLOW;
  const cold = t < 0.32;   // (the water: with T, the same as wetness)
  if (Math.abs(R - 0.5) + j * 0.3 < 0.008 * f && c >= 0.36) return cold ? B.ICE : B.SHALLOW;      // rivers
  if (L + j > 0.82) return cold ? B.ICE : L > 0.85 ? B.LAKE : B.SHALLOW;                        // lagos
  if (m > 0.64 && !cold && P + j > 0.73) return B.SHALLOW;                                        // swamp pools (water: with M)
  // The land, with the large-scale climate (Tl, Ml)
  const tl = Tl + j, ml = Ml + j, coldL = tl < 0.32;
  if (c < 0.41) return coldL ? B.SNOW : B.BEACH;
  if (coldL) return B.SNOW;
  if (K + j > 0.7) return B.ROCKY;
  if (tl > 0.62 && ml < 0.46) return B.DESERT;
  if (ml > 0.64) return B.SWAMP;
  if (tl < 0.47 && ml > 0.4) return B.PINES;
  if (ml > 0.48) return B.FOREST;
  return B.MEADOW;
}

// How much water there is at a point according to the climate: the same that classify decides (without the dithering),
// but continuous, so that the shore does not come out in steps. > 0 under the water (1: the deep part of a river; more,
// out at sea or in a lake), < 0 on land (the further from the shore, the more negative). In the ice and the cold only
// the sea is left.
export function wetness(c) {
  if (c.Q > 0.5) return -1;
  let u = (0.36 - c.C) / 0.02;                                                                 // the sea
  if (c.T >= 0.32) {
    if (c.C > 0.35 && c.f > 0.01) u = Math.max(u, 1 - Math.abs(c.R - 0.5) / (0.008 * c.f));   // the rivers
    u = Math.max(u, (c.L - 0.82) / 0.03);                                                     // the lakes
    if (c.M > 0.64) u = Math.max(u, (c.P - 0.73) / 0.02);                                     // the swamp pools
  }
  return u;
}
// How far the ground sinks with that water (metres, negative): at the shore there is a 27 cm step (the water is at
// WATER_Y, -0.12: so the edge is sharp, with 15 cm of water, and not a sheet); then it drops gently (one walks in) and,
// toward the centre of a river, it is deeper than the waist (1.2 m: there one swims, see entities.js); the sea and the
// lakes, out from the shore, go beyond 2 m
// (c, x, y, seed: the climate and the point, for deepOf; without c, the depth of before, down to 2.2 m)
export const depthOfWet = (u, c, x, y, seed) => (u <= 0 ? 0 : -0.27 - (0.3 * smoothstep(0, 0.6, u) + 0.75 * smoothstep(0.35, 0.8, u)) * (c?.z ?? 1) - 0.9 * smoothstep(1, 2.5, u) - (c ? deepOf(c, x, y, seed) : 0));
// The ground's height at a point from its climate: under the water, the bed, from that water's own level (c.W); on land, the relief
export const heightOf = (c, u, x, y, seed) => (u > 0 ? (c.W || 0) + depthOfWet(u, c, x, y, seed) : reliefOf(c, u, x, y, seed));
// What shore it has: sand (coast and desert), mud (the usual), dark silt (swamp) or gravel (the rivers: G)
export const shoreOf = (T, M, C, G = 0) => (G > 0.3 && C >= 0.36 ? 3 : C < 0.41 || (T > 0.62 && M < 0.46) ? 0 : M > 0.64 ? 2 : 1);

const tmp = {};
export function biomeAt(x, y, seed) {
  const c = climate(x, y, seed, tmp);
  return classify(c.T, c.M, c.C, c.R, c.L, c.K, c.P, c.f, 0, c.Q, c.Tl, c.Ml);
}
// The stone of each land's towers (tower.js, three/models.js): granite, slate or limestone
export const stoneOf = b => (b === B.ROCKY || b === B.SNOW || b === B.ICE ? 'granite' : b === B.FOREST || b === B.PINES || b === B.SWAMP ? 'slate' : 'limestone');
