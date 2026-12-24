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
export { WATER_Y };   // (la altura del agua: ver planet.js)

export const B = { OCEAN: 0, SHALLOW: 1, BEACH: 2, MEADOW: 3, FOREST: 4, PINES: 5, SWAMP: 6, DESERT: 7, SNOW: 8, ROCKY: 9, ICE: 10, LAKE: 11 };

// Cada bioma con su color de la paleta sobria (sección 4.8 de docs/propuesta-arte.md), en cuatro tonos (ver tonos())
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
// La paleta del suelo (desde 2026-11-10): oliva más rico y algo más oscuro, que case con las matas de hierba de encima (el
// detalle del suelo ya no aclara: ver terrain.js), con su contraste entre tonos (ver tonosSuelo). El agua y el hielo, y
// todo con ?suelo=0 (o =v2), como antes
const SUELO = { [B.BEACH]: ['#c4ae81', 0.6], [B.MEADOW]: ['#6a7845', 1], [B.FOREST]: ['#4d5a33', 1], [B.PINES]: ['#4a5537', 1], [B.SWAMP]: ['#4b5535', 1], [B.DESERT]: ['#b9a275', 0.6], [B.SNOW]: ['#dde1e2', 0.3], [B.ROCKY]: ['#7a766b', 0.8] };
BIOMES.forEach((b, i) => { const s = !SUELO_V2 && SUELO[i]; b.pal = s ? tonosSuelo(s[0], s[1]) : tonos(b.base); b.rgb = b.pal.map(rgbOf); });

// Bioma a partir del clima. j: pequeño desplazamiento aleatorio para que los bordes queden tramados. Q: lo que se
// está dentro de un casquete polar (todo hielo, también el mar)
export function classify(T, M, C, R, L, K, P, f, j = 0, Q = 0, Tl = T, Ml = M) {
  if (Q + j * 2 > 0.5) return B.ICE;
  const c = C + j * 0.3, t = T + j, m = M + j;   // la costa cambia despacio: poco azar, o la orilla sale muy ancha
  if (c < 0.34) return B.OCEAN;
  if (c < 0.36) return B.SHALLOW;
  const cold = t < 0.32;   // (el agua: con T, igual que wetness)
  if (Math.abs(R - 0.5) + j * 0.3 < 0.008 * f && c >= 0.36) return cold ? B.ICE : B.SHALLOW;      // ríos
  if (L + j > 0.82) return cold ? B.ICE : L > 0.85 ? B.LAKE : B.SHALLOW;                        // lagos
  if (m > 0.64 && !cold && P + j > 0.73) return B.SHALLOW;                                        // charcas del pantano (agua: con M)
  // La tierra, con el clima de gran escala (Tl, Ml)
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

// Cuánta agua hay en un punto según el clima: lo mismo que decide classify (sin el tramado), pero seguido, para
// que la orilla no salga a escalones. > 0 bajo el agua (1: lo hondo de un río; más, mar adentro o en un lago),
// < 0 en tierra (cuanto más lejos de la orilla, más negativo). En el hielo y el frío solo queda el mar.
export function wetness(c) {
  if (c.Q > 0.5) return -1;
  let u = (0.36 - c.C) / 0.02;                                                                 // el mar
  if (c.T >= 0.32) {
    if (c.C > 0.35 && c.f > 0.01) u = Math.max(u, 1 - Math.abs(c.R - 0.5) / (0.008 * c.f));   // los ríos
    u = Math.max(u, (c.L - 0.82) / 0.03);                                                     // los lagos
    if (c.M > 0.64) u = Math.max(u, (c.P - 0.73) / 0.02);                                     // las charcas del pantano
  }
  return u;
}
// Lo que se hunde el suelo con esa agua (metros, negativo): en la orilla hay un escalón de 27 cm (el agua está a
// WATER_Y, -0,12: así el borde es nítido, con 15 cm de agua, y no una lámina); luego baja suave (se entra andando) y,
// hacia el centro de un río, cubre más que la cintura (1,2 m: ahí se nada, ver entities.js); el mar y los lagos, mar
// adentro, pasan de 2 m
// (c, x, y, seed: the climate and the point, for deepOf; without c, the depth of before, down to 2.2 m)
export const depthOfWet = (u, c, x, y, seed) => (u <= 0 ? 0 : -0.27 - (0.3 * smoothstep(0, 0.6, u) + 0.75 * smoothstep(0.35, 0.8, u)) * (c?.z ?? 1) - 0.9 * smoothstep(1, 2.5, u) - (c ? deepOf(c, x, y, seed) : 0));
// The ground's height at a point from its climate: under the water, the bed, from that water's own level (c.W); on land, the relief
export const heightOf = (c, u, x, y, seed) => (u > 0 ? (c.W || 0) + depthOfWet(u, c, x, y, seed) : reliefOf(c, u, x, y, seed));
// Qué orilla tiene: arena (costa y desierto), barro (lo normal), lodo oscuro (pantano) o grava (los ríos: G)
export const shoreOf = (T, M, C, G = 0) => (G > 0.3 && C >= 0.36 ? 3 : C < 0.41 || (T > 0.62 && M < 0.46) ? 0 : M > 0.64 ? 2 : 1);

const tmp = {};
export function biomeAt(x, y, seed) {
  const c = climate(x, y, seed, tmp);
  return classify(c.T, c.M, c.C, c.R, c.L, c.K, c.P, c.f, 0, c.Q, c.Tl, c.Ml);
}
// The stone of each land's towers (tower.js, three/models.js): granite, slate or limestone
export const stoneOf = b => (b === B.ROCKY || b === B.SNOW || b === B.ICE ? 'granite' : b === B.FOREST || b === B.PINES || b === B.SWAMP ? 'slate' : 'limestone');
