// The seasons change the world's colour: names of the seasons and colour of each biome's ground.
import { rgbOf, mixHex } from '../util.js';
import { SUELO_V2 } from '../arte.js';

export const SEASONS = ['Primavera', 'Verano', 'Otoño', 'Invierno'];
// Ground palette by season (only the grass and the earth change; the water and the snow stay the same)
const GREENISH = new Set([3, 4, 5, 6]);   // meadow, forest, pines and swamp
const palCache = new Map();
// Which colour the ground goes toward in summer, autumn (two tones, and how much) and winter (the snow and its shadow). (In
// autumn, 28 %: with the ground of before, which the detail lightened, more stayed beige; with the current one it comes out
// golden olive and matches the ochre tufts)
const T = { summer: '#a89a50', autumn: ['#a0813f', '#97773c'], snow: ['#dfe4e6', '#c3cacc'], fall: SUELO_V2 ? 0.22 : 0.28 };
export function seasonalPalette(biome, info, season) {
  if (season === 0 || season === 1 && !GREENISH.has(biome)) return info.rgb;
  const key = biome * 4 + season;
  if (palCache.has(key)) return palCache.get(key);
  let pal = info.pal;
  if (season === 1 && GREENISH.has(biome)) pal = pal.map(c => mixHex(c, T.summer, 0.12));
  else if (season === 2 && GREENISH.has(biome)) pal = pal.map((c, i) => mixHex(c, T.autumn[i % 2], T.fall));
  else if (season === 3 && (GREENISH.has(biome) || biome === 2 || biome === 9)) pal = pal.map((c, i) => mixHex(c, T.snow[i === 3 ? 1 : 0], 0.86));
  const rgb = pal.map(rgbOf);
  palCache.set(key, rgb);
  return rgb;
}
