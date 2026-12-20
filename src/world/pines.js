// Which pine grows at a place: every «pine» of the game is one kind (it is felled, gives its wood and its cones and is planted the
// same), and this says how it looks: 'aleppo' (Pinus halepensis: a bent trunk and a loose round light green crown), 'stone' (Pinus
// pinea: a bare trunk and an umbrella on top) or 'fir' (the one of always: high or cold land, and far from the Mediterranean).
// By the place alone, so it is the same from near, from far, on the map and in the threads. No data from outside: the ranges
// are round figures of where these trees live (the Mediterranean's shores; the Aleppo pine up to some 600-900 m, the stone pine
// low down, on sand and gentle ground by the sea).
import { ihash } from '../util.js';
import { climate, reliefOf, wetness } from './biomes.js';
import { latOf, lonOf, wrapNoise } from './planet.js';
import { WORLD_SEED } from './gen.js';

const LAT = [29, 46], LON = [-10, 42];   // (degrees: the lands round the Mediterranean)
const COLD = 0.405, WET = 0.66, HIGH = 700;   // (biomes.js' warmth and damp of the large scale, 0 to 1; metres over the sea)
const grove = wrapNoise(0.017), tmp = {};

// The rule itself. lat, lon: degrees; T, M: the warmth and the damp there (climate's Tl, Ml); h: metres over the sea; shore: near
// the sea; g: the grove it is in and r: the tree's own luck (0 to 1). Stone pines stand together, in groves; the rest, Aleppo pines.
// Where one kind gives way to the other they are mixed (r)
export function pineFor({ lat, lon, T, M, h, shore, g = 0, r = 0.5 }) {
  const j = r - 0.5;
  if (lat + j * 2 < LAT[0] || lat + j * 2 > LAT[1] || lon + j * 2 < LON[0] || lon + j * 2 > LON[1]) return 'fir';
  if (T + j * 0.03 < COLD || M > WET || h + j * 300 > HIGH) return 'fir';
  return g > (shore || h < 40 ? 0.52 : h < 250 ? 0.74 : 2) ? 'stone' : 'aleppo';
}
export function pineAt(x, y) {
  const c = climate(x, y, WORLD_SEED, tmp), u = wetness(c), h = u > 0 ? Math.max(0, c.W) : reliefOf(c, u, x, y, WORLD_SEED);
  return pineFor({ lat: latOf(x, y), lon: lonOf(x, y), T: c.Tl, M: c.Ml, h, shore: c.C < 0.6, g: grove(x, y, WORLD_SEED + 1601), r: ihash(Math.floor(x * 3), Math.floor(y * 3), 1602) });
}
