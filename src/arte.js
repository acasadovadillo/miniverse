// The game's art («Pueblo vivido», a lived-in village, see docs/propuesta-arte.md): a village of whitewash, wood, stone
// and clay with sober light and colour. Here is what does not need Three (it also works in the ground's thread,
// genworker.js): the palette and sobrio(), tonos() and apagado(). (Until 2026-11-10 there was another art, the old one,
// which could be asked for with ?arte=1: it is no longer there. If the two keys each browser remembered it with are
// still there, they are deleted: only those, which belong to the game.)
import { apagada } from './opciones.js';
if (typeof localStorage !== 'undefined') try { localStorage.removeItem('pueblo-brotes:arte-v2'); localStorage.removeItem('pueblo-brotes:arte'); } catch {}

// The palette (section 3 of the proposal). Ground and walls, saturation of 30 or less; the note of colour is given by
// the paints of the doors and shutters.
export const PAL = {
  suelo: { hierba: '#6e7a55', seca: '#8b8562', tierra: '#6b5e4b', camino: '#8d7d65', barro: '#4f4538', roca: '#77746b', arena: '#b1a27f', nieve: '#d9dcd8' },
  muro: { cal: '#cdc4b1', calSucia: '#a99f8b', piedra: '#7f7b71', piedraOscura: '#5e5b54', entramado: '#4f4438', tablaVieja: '#6d5c4c', tablaClara: '#907c64' },
  cubierta: { teja: '#8e6650', tejaOscura: '#6e5040', pizarra: '#4c5053', paja: '#9d8d6e' },
  pintura: { verdin: '#3f7f5a', ocre: '#b08a4e', almagre: '#8f4a38', anil: '#3a5f8f', ciruela: '#7a3a68' },
  detalle: { hierro: '#4f5254', laton: '#8a7440', cristal: '#39444a' },
  follaje: { primavera: '#6f8050', verano: '#59683f', otono: '#94703a', otono2: '#7f4e2e', pino: '#3f5240', tronco: '#4d4236' },
  // (bajo and bajoLago: the water seen from inside it, diving, in the sea and in a lake: the muted deep and middle water,
  // not a saturated teal; engine.js lights and darkens them with the depth and the hour)
  agua: { profunda: '#2f4a4f', media: '#47666a', orilla: '#7f8f83', espuma: '#c7ccc2', bajo: '#2b4e56', bajoLago: '#3b5048' },
};

const rgb = hex => { const n = parseInt(String(hex).replace('#', ''), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const hex = (r, g, b) => '#' + [r, g, b].map(c => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('');
function hsv(r, g, b) {
  const M = Math.max(r, g, b), m = Math.min(r, g, b), d = M - m;
  let h = 0;
  if (d > 0) { if (M === r) h = ((g - b) / d + 6) % 6; else if (M === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; }
  return [h, M > 0 ? d / M : 0, M];
}
function fromHsv(h, s, v) {
  const m = v * (1 - s), x = m + (v - m) * (1 - Math.abs((h % 2) - 1));
  return [[v, x, m], [x, v, m], [m, v, x], [m, x, v], [x, m, v], [v, m, x]][Math.floor(h) % 6];
}
// A saved colour (of clothes, hair or skin), toned down to draw it: the saved games keep their own and it is seen like
// this. Fabrics and hair: saturation ×0.85 and value ×0.92; skin: saturation ×0.85 and value ×0.97.
const SOBRIO = new Map();
export function sobrio(c, tipo) {
  if (typeof c !== 'string' || c[0] !== '#' || c.length !== 7) return c;
  const k = c + (tipo || '');
  let o = SOBRIO.get(k);
  if (!o) {
    const [h, s, v] = hsv(...rgb(c));
    SOBRIO.set(k, (o = hex(...fromHsv(h, s * 0.85, v * (tipo === 'piel' ? 0.97 : 0.92)))));
  }
  return o;
}
// The four tones of a ground colour, as always: the base one, two lighter and one darker
export const tonos = c => { const [h, s, v] = hsv(...rgb(c)); return [1, 1.08, 1.16, 0.91].map((k, i) => hex(...fromHsv((h + [0, 0.02, 0.04, -0.02][i] + 6) % 6, s, Math.min(255, v * k)))); };
// The four tones of a biome's ground (the base one, two lighter and one darker), with more range than tonos(): the
// light ones come out drier (more yellow and less saturated) and the dark one, lusher. The hue goes in sixths of a turn
// (-0.14: about 8°). k: each biome's contrast (the snow and the sand, little). (tonos() stays as it was: it is used by
// the pines, the palms and the cacti)
export const tonosSuelo = (c, k = 1) => {
  const [h, s, v] = hsv(...rgb(c));
  return [[1, 1, 0], [1 + 0.1 * k, 1 - 0.08 * k, -0.08 * k], [1 + 0.2 * k, 1 - 0.15 * k, -0.14 * k], [1 - 0.16 * k, 1 + 0.08 * k, 0.06 * k]]
    .map(([kv, ks, kh]) => hex(...fromHsv((h + kh + 6) % 6, Math.min(1, s * ks), Math.min(255, v * kv))));
};
// ?suelo=0 (or ?suelo=v2, as before): the old ground (palette, detail and tufts up to 2026-11-10), to compare it with
// the current one in the same code. It is read in the main thread (from the page's address) and in the ground's (from its
// own: terrain.js passes it the option when creating it). See opciones.js
export const SUELO_V2 = apagada('suelo');
// The leaves of the broadleaf trees and the bushes by season (0 spring … 3 winter): the colours of the crown's
// clumps, each with how common it is (w). Each clump of a tree takes one (spread by how common
// each is, in the order that falls to that tree, so the far one matches: nature3d.js, broadleaf2) and its leaves almost
// all from it: so the crown has patches, not an even noise that from afar stays a single tone. In spring, tender
// light greens; in summer, deeper greens, some yellowish and others bluish; in autumn, the real mix: the
// greens that remain, gold, yellow, orange, reddish and brown (in `otono`, the two oaks of the far atlas: A, more
// green and golden; B, more orange and reddish). In winter the trees are left as branches; the colour, the bushes'.
// On top of this, each tree carries its tint (nature3d.js, leafTint), the same up close and from afar.
export const HOJAS = [
  { c: ['#7d9848', '#89a24f', '#6c8a42', '#99aa58', '#76924f'], w: [3, 2, 2, 1, 2] },
  { c: ['#4c672f', '#587136', '#63783a', '#475f35', '#6a7c3c'], w: [3, 3, 2, 2, 1] },
  // (the autumn of a dry mild coast: no tree turns red nor loses its leaves, only darker and drier greens)
  { c: ['#5f6f3c', '#54663a', '#6b7743', '#4b5d36', '#737a4a', '#586a3f'], w: [3, 2, 3, 3, 2, 2],
    otono: [[4, 3, 4, 2, 1, 1], [1, 1, 2, 4, 4, 2]] },
  { c: ['#858c84', '#8f968d', '#7a8279'], w: [2, 1, 1] },
];
// The willow: yellowish green (in spring, almost lemon); in autumn it yellows, but stays green until late (an even
// ochre, over the dome of twigs, looked like a thatched roof); and in winter its bare twigs, a dull golden
// brown (golden, they looked like dry grass)
export const SAUCE = [
  { c: ['#8aa04a', '#94a852', '#7d9446'], w: [2, 1, 1] },
  { c: ['#6f8542', '#7a8c47', '#64793e'], w: [2, 2, 1] },
  { c: ['#7d8c3e', '#6f8040', '#9a983f', '#b4a347', '#8c8a3a', '#a07f38'], w: [3, 2, 3, 2, 2, 1] },
  { c: ['#7e7353', '#8a7f5e', '#6f6649'], w: [2, 1, 1] },
];
// For everything else that has no colour of its own in the palette (furniture, fabrics, awnings…): saturation ×0.7 and
// value ×0.9, so that it does not clash with the sober world.
const APAGADO = new Map();
export function apagado(c) {
  if (typeof c !== 'string' || c[0] !== '#' || c.length !== 7) return c;
  let o = APAGADO.get(c);
  if (!o) { const [h, s, v] = hsv(...rgb(c)); APAGADO.set(c, (o = hex(...fromHsv(h, s * 0.7, v * 0.9)))); }
  return o;
}
