// The world before the Earth, frozen: its generator as it was published until 2026-12-16.5 (biomes.js and planet.js of then), only for
// the land that a game of then keeps when it comes to the Earth (keptland.js, toearth.js). Never change a number here: what players built
// stands on this ground. New games do not load this file. All of it is invented (noise): it has no data of anybody.
import { vnoise, lerp, smoothstep } from '../util.js';
import { CENTER } from './village.js';

export const OLD_SEED = 20261030;

// ---------- the planet of then (planet.js): 65 × 32 km, closed on itself ----------
export const PLANET = { id: 'miniverse', name: 'Miniverse', W: 65536, H: 32768, homeLat: 40 };
export const W = PLANET.W, H = PLANET.H, HALF = W / 2;
const HOME_Y = 30;   // (la y del pueblo)
export const NORTH = Math.round(HOME_Y - ((90 - PLANET.homeLat) / 180) * H), SOUTH = NORTH + H;
export const TILES_PER_DEGREE = H / 180;
// La altura del agua (ríos, lagos y el mar: toda a la misma), en metros. Aquí, en un módulo que no importa nada del mundo:
// entities.js no puede importar biomes.js (lo cargaría antes que gen.js, con el que se importa en ciclo, y no arranca)

// Una x del planeta (entre -W/2 y W/2), y la diferencia más corta entre dos (de b hasta a)
export const wrapX = x => x - W * Math.floor((x + HALF) / W);
export const dxOf = (a, b) => wrapX(a - b);
export const distOf = (ax, ay, bx, by) => Math.hypot(dxOf(ax, bx), ay - by);
// x vista desde ref: en el mismo lado de la costura (para dibujar o comparar lo que está cerca)
export const nearX = (x, ref) => ref + wrapX(x - ref);
// Lo mismo con los trozos (de CHUNK casillas) y los bloques del suelo (de n casillas)
export const wrapIndex = (i, size) => { const n = W / size; return i - n * Math.floor((i + n / 2) / n); };
export const inPlanet = (x, y) => x >= -HALF && x < HALF && y >= NORTH && y < SOUTH;
// Latitud (90 en el polo norte, -90 en el sur) y longitud (-180 a 180, 0 en el pueblo)
export const latOf = y => 90 - ((y - NORTH) / H) * 180;
export const lonOf = x => (wrapX(x) / W) * 360;

// Ruido que da la vuelta al planeta sin costura: el de siempre (con su frecuencia f, por casilla) en casi todo el
// planeta y, en los últimos BLEND de cada lado de la costura, mezclado poco a poco con el del otro lado, hasta mitad
// y mitad en la costura misma (así, a los dos lados de ella sale lo mismo). Lejos de la costura, como siempre.
const BLEND = 8000;
export function wrapNoise(f) {
  return (x, y, s) => {
    x = wrapX(x);
    const a = vnoise(x * f, y * f, s), ax = Math.abs(x);
    if (ax < HALF - BLEND) return a;
    const t = smoothstep(HALF - BLEND, HALF, ax) * 0.5, b = vnoise((x - Math.sign(x) * W) * f, y * f, s);
    return a + (b - a) * t;
  };
}

// ---------- its climate, biomes and relief (biomes.js) ----------
export const B = { OCEAN: 0, SHALLOW: 1, BEACH: 2, MEADOW: 3, FOREST: 4, PINES: 5, SWAMP: 6, DESERT: 7, SNOW: 8, ROCKY: 9, ICE: 10, LAKE: 11 };
// Los ruidos del clima, uno por frecuencia
const N = Object.fromEntries([0.02, 0.07, 0.006, 0.03, 0.008, 0.035, 0.0035, 0.012, 0.011, 0.04, 0.01, 0.3].map(f => [f, wrapNoise(f)]));
const LAT_KEEP = [2000, 4000];   // a cuántas casillas al norte o al sur del pueblo empieza a notarse la latitud (y del todo)
const warmth = lat => 0.15 + 0.75 * Math.cos((lat * Math.PI) / 180);
const HOME_WARMTH = warmth(PLANET.homeLat);   // (la del pueblo)

// Valores del clima en (x, y). Se escriben en `out` para no crear objetos en los bucles grandes.
export function climate(x, y, seed, out = {}) {
  // Distorsión: los bordes entre biomas no son líneas rectas
  const wx = x + (N[0.02](x, y, seed + 11) - 0.5) * 26;
  const wy = y + (N[0.02](x, y, seed + 12) - 0.5) * 26;
  // Cerca del pueblo el clima es templado y no hay ríos, mar ni lagos (f = 0 en el pueblo, 1 lejos)
  const d = Math.hypot(dxOf(x, CENTER.x), y - CENTER.y), f = smoothstep(45, 100, d);
  const local = 0.3 + N[0.07](x, y, seed + 1) * 0.3;   // junto al pueblo: pradera o bosque, nunca pantano
  const lat = latOf(y), band = smoothstep(LAT_KEEP[0], LAT_KEEP[1], Math.abs(y - CENTER.y));
  const t0 = N[0.006](wx, wy, seed + 100), m0 = N[0.008](wx, wy, seed + 200), lw = (warmth(lat) - HOME_WARMTH) * band;
  out.T = lerp(0.52, t0 * 0.75 + N[0.03](wx, wy, seed + 101) * 0.25, f) + lw;
  out.M = lerp(local, m0 * 0.75 + N[0.035](wx, wy, seed + 201) * 0.25, f);
  // (lo mismo sin el ruido fino, de unos 30 m: el tipo de tierra sale de esto, para que no haya islotes de nieve en el
  // desierto ni de desierto en el bosque; el agua sigue saliendo de T y M, como siempre)
  out.Tl = lerp(0.52, t0 * 0.75 + 0.125, f) + lw;
  out.Ml = lerp(local, m0 * 0.75 + 0.125, f);
  out.C = lerp(0.75, N[0.0035](wx, wy, seed + 300) * 0.7 + N[0.012](wx, wy, seed + 301) * 0.3, f);
  out.R = N[0.011](wx, wy, seed + 400);
  out.L = N[0.04](x, y, seed + 500) * f;
  out.K = N[0.01](wx, wy, seed + 600) * f;
  out.P = N[0.3](x, y, seed + 700);
  out.f = f;
  out.Q = smoothstep(78, 84, Math.abs(lat));   // el casquete polar
  return out;
}

// Bioma a partir del clima. j: pequeño desplazamiento aleatorio para que los bordes queden tramados. Q: lo que se
// está dentro de un casquete polar (todo hielo, también el mar)
export function classify(T, M, C, R, L, K, P, f, j = 0, Q = 0, Tl = T, Ml = M) {
  if (Q + j * 2 > 0.5) return B.ICE;
  const c = C + j * 0.3, t = T + j, m = M + j;   // la costa cambia despacio: poco azar, o la orilla sale muy ancha
  if (c < 0.34) return B.OCEAN;
  if (c < 0.36) return B.SHALLOW;
  const cold = t < 0.32;   // (el agua: con T, igual que wetness)
  if (Math.abs(R - 0.5) + j * 0.3 < 0.008 * f && c > 0.4) return cold ? B.ICE : B.SHALLOW;      // ríos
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

export function wetness(c) {
  if (c.Q > 0.5) return -1;
  let u = (0.36 - c.C) / 0.02;                                                                 // el mar
  if (c.T >= 0.32) {
    if (c.C > 0.4 && c.f > 0.01) u = Math.max(u, 1 - Math.abs(c.R - 0.5) / (0.008 * c.f));   // los ríos
    u = Math.max(u, (c.L - 0.82) / 0.03);                                                     // los lagos
    if (c.M > 0.64) u = Math.max(u, (c.P - 0.73) / 0.02);                                     // las charcas del pantano
  }
  return u;
}
// El relieve (metros sobre el agua, 0 o más) en tierra, con el clima de ese punto (c, de climate) y lo mojado (u, de
// wetness): colinas suaves en todas partes (algo más en los bosques y dunas en el desierto) y montañas donde hay roca (K)
// o hace frío, con crestas. Los ríos, los lagos, el mar y los pantanos van por el fondo de los valles: el relieve baja a
// 0 en sus orillas. Junto al pueblo (f = 0) todo es llano. Lo construido y los lugares, también: ver scenes.js (padK)
const NR = { hill: wrapNoise(0.028), hill2: wrapNoise(0.075), ridge: wrapNoise(0.013), peak: wrapNoise(0.045), mnt: wrapNoise(0.0045) };
export function reliefOf(c, u, x, y, seed) {
  if (c.f <= 0 || u > 0 || c.Q > 0.5) return 0;
  const valley = smoothstep(0.008, 0.2, Math.abs(c.R - 0.5)) * smoothstep(0.37, 0.56, c.C) * smoothstep(0.82, 0.56, c.L) * (1 - smoothstep(0.56, 0.66, c.M)) * smoothstep(0, 4, -u);   // (anchos: laderas, no paredes)
  if (valley <= 0) return 0;
  const desert = c.T > 0.62 && c.M < 0.46 ? 1 : 0, woods = smoothstep(0.42, 0.55, c.M);
  let h = Math.max(0, NR.hill(x, y, seed + 830) * 0.75 + NR.hill2(x, y, seed + 831) * 0.25 - 0.32) * (3.2 + 1.6 * woods) * (desert ? 0.7 : 1);
  // Las montañas: donde hay roca, donde hace frío y, de vez en cuando, una sierra suelta
  const mask = Math.max(smoothstep(0.52, 0.78, c.K), smoothstep(0.38, 0.27, c.T) * 0.8, smoothstep(0.62, 0.8, NR.mnt(x, y, seed + 840)) * 0.7);
  if (mask > 0) { const r = 1 - Math.abs(NR.ridge(x, y, seed + 841) * 2 - 1); h += mask * (5 + 17 * r * r * (0.65 + 0.35 * NR.peak(x, y, seed + 842))); }
  return h * valley * smoothstep(0, 0.6, c.f);
}
// Extra depth below the 2.2 m above, for diving (docs/planes/gta/PLAN-D-barras-buceo.md §4.1): only the open sea (its u
// past 2.5, some 8-16 m from the beach) goes down towards SEA_DEEP more, and the middle of the big lakes towards
// LAKE_DEEP; rivers (u <= 1) and swamp ponds never reach it, so shores, beaches, wading and fishing stay as they were.
// Smooth, with sand ridges and rock lumps (±0.8 m) where it is deep. c: the climate of that point (climate), x, y and the
// seed for the noise (wrapNoise: no seam at the planet's edge). 0 where nothing is added
export const SEA_DEEP = 10, LAKE_DEEP = 5;
const NB = wrapNoise(0.06);
export function deepOf(c, x, y, seed) {
  const uS = (0.36 - c.C) / 0.02;
  let e = uS > 2.5 ? SEA_DEEP * smoothstep(2.5, 9, uS) : 0;
  if (c.T >= 0.32) { const uL = (c.L - 0.82) / 0.03; if (uL > 2.5) e = Math.max(e, LAKE_DEEP * smoothstep(2.5, 6, uL)); }
  if (e > 0) e += (NB(x, y, seed + 850) - 0.5) * 1.6 * smoothstep(1, 4, e);
  return Math.max(0, e);
}
export const depthOfWet = (u, c, x, y, seed) => (u <= 0 ? 0 : -0.27 - 0.3 * smoothstep(0, 0.6, u) - 0.75 * smoothstep(0.35, 0.8, u) - 0.9 * smoothstep(1, 2.5, u) - (c ? deepOf(c, x, y, seed) : 0));
const tmp = {};
export function biomeAt(x, y, seed) { const c = climate(x, y, seed, tmp); return classify(c.T, c.M, c.C, c.R, c.L, c.K, c.P, c.f, 0, c.Q, c.Tl, c.Ml); }
export const stoneOf = b => (b === B.ROCKY || b === B.SNOW || b === B.ICE ? 'granite' : b === B.FOREST || b === B.PINES || b === B.SWAMP ? 'slate' : 'limestone');

// ---------- the land a game keeps ----------
export const WHOLE = 330, OUT = 1250;   // metres round the village: the land of then whole, and none of it left (docs/planes/mapa/tierra/TIERRA.md)
const NEAR = 0.9;
const CELL = 256, cellKey = (i, j) => (i + 4096) * 8192 + j + 4096;
export function makeKept(raw) {
  const list = raw.list, cells = new Map(), at = { x: NaN, y: NaN, k: 0 }, O = {}, oat = { x: NaN, y: NaN };
  list.forEach(([x0, y0, x1, y1, rim], n) => { for (let j = Math.floor((y0 - rim) / CELL); j <= Math.floor((y1 + rim) / CELL); j++) for (let i = Math.floor((x0 - rim) / CELL); i <= Math.floor((x1 + rim) / CELL); i++) { const k = cellKey(i, j); if (cells.has(k)) cells.get(k).push(n); else cells.set(k, [n]); } });
  // How much of the ground at (x, y) is the one of then: 1 all, 0 nothing
  function weight(x, y) {
    if (at.x === x && at.y === y) return at.k;
    const d = Math.hypot(x - CENTER.x, y - CENTER.y);
    let k = d >= OUT ? 0 : 1 - smoothstep(WHOLE, OUT, d);
    if (k < 1) { const L = cells.get(cellKey(Math.floor(x / CELL), Math.floor(y / CELL))); if (L) for (const n of L) {
      const q = list[n], e = Math.hypot(Math.max(0, q[0] - x, x - q[2]), Math.max(0, q[1] - y, y - q[3]));
      if (e < q[4]) { const w = 1 - smoothstep(0, q[4], e); if (w > k) { k = w; if (k === 1) break; } }
    } }
    at.x = x; at.y = y; at.k = k;
    return k;
  }
  // (its rivers had no water by the sea, where C is under 0.4: the Earth's do, biomes.js wetness. And its waters were all at the sea's level)
  const asThen = (x, y, o) => { climate(x, y, OLD_SEED, o); if (o.C <= 0.4 && Math.abs(o.R - 0.5) < 0.012 * o.f) o.R = 0.5 + 0.012 * o.f; o.W = 0; o.z = 1; o.G = 0; return o; };
  // How much is left of the height of a river of now over the sea, and whether it has ended, where there is k of the ground of then
  const falls = k => 1 - Math.min(1, k / NEAR), ends = k => smoothstep(NEAR, 0.93, k);
  const then = (x, y) => { if (oat.x !== x || oat.y !== y) { asThen(x, y, O); oat.x = x; oat.y = y; } return O; };
  const sites = new Map((raw.sites || []).map(s => [s.key, s]));
  return {
    raw, tag: raw.tag, seed: OLD_SEED, weight, sites, hitos: new Map(Object.entries(raw.hitos || {})),
    // Is what grows on this tile that of then?
    own: (x, y) => weight(x, y) >= 0.5,
    falls, ends,
    climate: asThen,
    relief: (c, u, x, y) => reliefOf(c, u, x, y, OLD_SEED),
    deep: (c, x, y) => deepOf(c, x, y, OLD_SEED),
    // The climate between the two: out has the one of now, and gets the mix. The water of then (rivers, lakes, ponds, its sea) closes right
    // at the edge of its land (by k = NEAR), before the ground starts to climb, or it would go on up the hillside as a gorge; but
    // where the sea of now is round it, the shore comes as slowly as the rest
    blend(x, y, k, out) {
      const o = then(x, y), near = smoothstep(NEAR, 1, k), kc = near + (k - near) * (1 - smoothstep(0.36, 0.42, out.C));
      for (const q of ['T', 'M', 'K', 'f', 'Tl', 'Ml']) out[q] += (o[q] - out[q]) * k;
      for (const q of ['L', 'P', 'Q']) out[q] += (o[q] - out[q]) * near;
      out.C += (o.C - out.C) * kc;
      out.R = 0.5 + Math.abs(out.R - 0.5) * (1 - near) + Math.abs(o.R - 0.5) * near;   // (a river is |R - 0.5| small: its width closes)
      out.W *= falls(k); out.z += (1 - out.z) * near; out.G *= 1 - ends(k);
      return out;
    },
    // The height between the two (h: the one of now; u: how wet it is there, wetness of the mix), down to the water at the mix's shores (lv: its level)
    blendRelief(h, u, x, y, k, lv) {
      if (u > 0) return 0;
      const o = then(x, y), v = reliefOf(o, wetness(o), x, y, OLD_SEED), s = Math.min(1, 8 * Math.min(k, 1 - k)), q = Math.min(1, k / NEAR);
      return lv + (h + (v - h) * q - lv) * (1 - s + s * smoothstep(0, 5, -u));
    },
    // (u: how wet it is in the mix: what was a deep sea goes down from the mix's own shore, not all at once)
    blendDeep(e, x, y, k, u) { return Math.min(Math.max(0, u * 2), e * (1 - k) ** 3 + deepOf(then(x, y), x, y, OLD_SEED) * k * k); },
  };
}
