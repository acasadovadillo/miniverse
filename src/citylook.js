// How the city's houses look and what is on their ground floors, worked out from their plan alone (src/city.js opens it; what is drawn,
// three/city3d.js; the rooms one walks into, cityrooms.js). No THREE here. Metres from CITY (x east, y south); heights over the sea.
import { ihash } from './util.js';
import { FRONTS } from './madrigal.js';
import { PREMISES } from './premises.js';

export const GROUND = 3, FLOOR = 3;   // m: how high the ground floor is, and each one over it (a storey's: world/storey.js UP_H)
export const heightOf = n => n * FLOOR;

// The pictures of the fronts, by their layer (city3d.js paints them)
export const L = { wall: 0, old: 1, modern: 3, plain: 5, brick: 7, long: 9, today: 11, glass: 13, court: 15, party: 17, shop: 18, door: 24, garage: 25, grille: 26, portal: 27, shut: 28, tile: 29, gravel: 30, teja: 31, sheet: 32, rail: 33, stone: 34, plant: 35, awning: 36, glassy: 37, dark: 38, door1: 39, french: 40, rose: 41, names: 42, none: 43, tattoo: 50, window: 51, paint: 64, planks: 65, slab: 66, vera: 67, vdoor: 69, vwin: 70, vbare: 71, masonry: 72, barn: 73, lattice: 74, gate: 75, bdoor: 76, gwin: 78, owin: 80, attic: 82, loggia: 83, pdoor: 84, pwin: 89, pgar: 90, mdoor: 93, mwin: 94, mgar: 95, arch: 96, wrail: 97, local: 98, blind: 125, works: 126, N: 127 };
// (from bdoor on, what the real fronts of Madrigal have, realLook: a balcony's door, a window framed in granite, one framed in colour, a low one
// under the roof, a terrace set in; on the ground, in plaster, the street door in five colours, a window, a garage's door in three; in stone, the
// same three; an arch of an arcade, and the turned balusters of a gallery of wood)
// (from vera on, those of the villages of the Vera and of the small towns: the timber frame of the floors above, two of them; the ground floor's
// door, window and bare wall; rough stone, a barn's door in it, the brick lattice of the sheds where tobacco dries, and a gate of sheet)
// (the shops' fronts, with their door: the first six at shop, the next six at MORE, the tattooist's at tattoo; from window on, the
// same shops' second bay, all window)
export const MORE = 44;
export const SIGNS = [['Moda Enmig', '#6d2430'], ['Forn de Pa', '#7a4a22'], ['Llibreria', '#23464f'], ['Farmàcia', '#1f6b45'], ['Celler', '#33333b'], ['Fruites', '#4b6a2c'], ['Sabateria', '#54402a'], ['Òptica', '#1f4d66'], ['Rellotgeria', '#3a3a3a'], ['Ferreteria', '#7a3b1d'], ['Cafeteria', '#5a3a28'], ['Floristeria', '#5c3d63'], ['Tatuatges', '#1d1d22']];

// ---------- the houses ----------
export const PAINT = {
  old: ['#efdfbf', '#e8c79c', '#dfb48c', '#f0ead9', '#d9c6a4', '#e2b59b', '#e9e2d0'], modern: ['#e9d3a6', '#c9d2c0', '#e6bfae', '#b9c7cf', '#f1e6cf'], plain: ['#f1ede3', '#e7dcc6', '#dcd3c4', '#efd9b9', '#e4d2b4'],
  long: ['#e9e4d8', '#d8cfbf', '#cfc4b2', '#e4dac8', '#d9c3a8'], brick: ['#ffffff'], today: ['#f2f1ed', '#dcdad4', '#c9c3b8', '#e9e2d6'], glass: ['#ffffff'], plant: ['#dcd9cf', '#cfd3d2', '#d8cdb8'], vera: ['#f4efe2', '#efe6d2', '#e9d9bb', '#f6f3ea', '#dcc7a4'],
};
export const BAY = { old: 3, modern: 3, plain: 3.2, long: 4.2, brick: 3.4, today: 3.8, glass: 3.4, plant: 6, vera: 3.1 };
export const AWN = ['#8f2f36', '#2f5b45', '#2e4c6b', '#c79a43', '#d9d2c2'];
// How a house looks, by its year, its use and its height: { st (its style), tint, bay, seed, shop (shops below), roof }. h.rural: 'town' in a small
// town, whose ground floors are homes and not shops; 'vera' in the Vera of Cáceres (world/away.js), with its own way of building
export function lookOf(h) {
  if (h.look) return h.look;
  const s = h.seed, r = ihash(s, 1, 9), top = h.parts.reduce((m, p) => Math.max(m, p.up), 0), y = h.year;
  if (h.rural === 'vera' && !h.own) return (h.look = realLook(h, s, top) || veraLook(h, s, r, top, y));
  const st = h.use === 1 || h.use === 2 ? 'plant' : h.use >= 4 && y > 1985 ? 'glass' : y < 1900 ? 'old' : y < 1942 ? (top > 2 && r < 0.45 ? 'modern' : 'old') : y < 1960 ? 'plain' : y < 1984 ? (top < 3 ? 'plain' : r < 0.42 ? 'long' : r < 0.72 ? 'brick' : 'plain') : y < 2002 ? (r < 0.5 ? 'brick' : r < 0.75 ? 'long' : 'today') : 'today';
  const P = PAINT[st];
  if (h.own?.look) { const o = h.own.look; return (h.look = { top, bay: BAY[o.st], seed: s % 977, roof: o.st === 'glass' ? L.gravel : L.teja, ...o }); }
  return (h.look = { st, top, tint: P[Math.floor(ihash(s, 2, 9) * P.length)], bay: BAY[st], seed: s % 977, shop: st !== 'plant' && (h.use === 3 || (top > 2 && ihash(s, 3, 9) < (h.rural ? 0.06 : 0.72))), roof: st === 'plant' ? L.sheet : (st === 'old' || (st === 'plain' && top < 3)) && top < 5 ? L.teja : ihash(s, 4, 9) < 0.55 ? L.tile : L.gravel });
}

// The old houses of the Vera, of a timber frame and adobe over a ground floor of stone, whitewashed; the plain ones of the last century; and,
// for the fields, barns of stone, the sheds of brick lattice where tobacco dries, and those of sheet. All of them under tiles
function veraLook(h, s, r, top, y) {
  const o = (st, k = {}) => { const P = PAINT[st]; return { st, top, tint: P[Math.floor(ihash(s, 2, 9) * P.length)], bay: BAY[st], seed: s % 977, shop: false, roof: L.teja, ...k }; };   // (its shops are the real ones: premises.js)
  if ((h.use === 1 || h.use === 2) && premisesOf(h)) return o('plain', { roof: L.sheet });   // (a workshop open to the street: its gates are in its front)
  if (h.use === 1 || h.use === 2) return y < 1945 ? o('plant', { low: L.masonry, hi: L.masonry, step: 4, tint: '#ffffff' }) : y < 1995 && r < (h.use === 2 ? 0.6 : 0.2) ? o('plant', { low: L.lattice, hi: L.lattice, step: 3, tint: '#ffffff' }) : y < 1975 ? o('plant', { low: L.masonry, hi: L.masonry, step: 4, tint: '#ffffff' }) : o('plant', { roof: L.sheet });
  if (h.use >= 4) return y < 1950 ? o('vera') : o('plain');
  if (top > 3) return o(y < 1950 ? 'vera' : r < 0.5 ? 'brick' : 'long');
  return y < 1955 ? o('vera') : r < 0.2 ? o('brick') : o('plain');
}

// The real fronts of the main streets of Madrigal (madrigal.js, noted down one by one): their look, or null for any other house. In real: floors
// (what each has, from the first up), door, foot, dado [its picture, its tint, its height] and the pictures of the windows
const COLOUR = { w: '#f4f1e8', c: '#ecdfc4', y: '#ecd08a', o: '#dda878', r: '#d79a86', b: '#cf8748', g: '#c2bdb2', e: '#c9a878', n: '#a9b592', s: '#e6cdb8', d: '#93313a' };
const FOOT = { G: '#8f897d', R: '#8e3b34', O: '#c39347', V: '#77754f', y: '#dcae4e', b: '#c97b3e', k: '#a85f42' }, DOORS = 'wrbRm', GARAGE = { W: 0, G: 1, B: 2 };
let fronts = null;
function realLook(h, s, top) {
  if (!fronts) { fronts = new Map(); for (const c in FRONTS) { const a = FRONTS[c].split(' '); for (let i = 0; i < a.length; i += 2) fronts.set(`${c}/${a[i]}`, a[i + 1]); } }
  const code = fronts.get(h.id);
  if (!code) return null;
  const [body, more = ''] = code.split('/'), [w, c, f, d] = body, F = [...body.slice(4)], st = w === 't' || w === 'a' ? 'vera' : w === 'k' ? 'brick' : 'plain', stone = f === 'm' || f === 'c' || (w === 's' && f === '-');
  while (F.length < top - 1) F.splice(F.length - (F.at(-1) === 'w' ? 1 : 0), 0, '-');   // (a gallery is under the roof, however many floors the plan says)
  if (F.length > top - 1) F.splice(Math.max(0, top - 2), F.length - top + 1);
  const G = GARAGE[d], tint = COLOUR[c];
  return { st, top, tint, tint0: FOOT[f] || (w === 'k' ? '#e9e2d4' : tint), bay: st === 'vera' ? BAY.vera : BAY.plain, seed: s % 977, shop: more.includes('S'), roof: L.teja, real: {
    wall: w, floors: F, stone, door: stone ? L.mdoor : L.pdoor + Math.max(0, DOORS.indexOf(d)), garage: G === undefined ? 0 : stone ? L.mgar : L.pgar + G, arcade: more.includes('A'),
    dado: f === 'M' ? [L.masonry, '#ffffff', 0.95] : f === 'g' ? [L.wall, '#98938a', 0.9] : f === 'a' ? [L.wall, '#7f95ad', 1] : null, win: more.includes('G') ? L.gwin : more.includes('O') ? L.owin : L.plain } };
}
// What a real front has at bay b (of nb) of its floor f (1: the first over the street): 'i', 'l', 'w', 't' or '-'; and its picture
export function realBay(K, f, b, nb) { const k = K.real.floors[f - 1] || '-'; return k === 'i' && nb > 2 && b !== K.seed % nb && ihash(K.seed + f, b, 41) > 0.55 ? '-' : k; }
export function realLayer(K, f, b, nb) {
  const R = K.real, k = realBay(K, f, b, nb);
  if (k === 't') return [L.loggia, 1];
  if (K.st === 'vera') return [L.vera, 2];
  if (R.wall === 'k') return [L.brick, 2];
  if (k !== '-') return [L.bdoor, 2];
  if (R.wall === 's') return [L.mwin, 1];
  return f > 1 && f === K.top - 1 ? [L.attic, 1] : [R.win, 2];
}

// ---------- the ground floors ----------
// The kinds of shop, as SIGNS: 0 clothes, 1 bakery, 2 books, 3 pharmacy, 4 wine, 5 fruit, 6 shoes, 7 optician, 8 watches, 9 hardware,
// 10 café, 11 flowers, 12 tattooist. Its front (with the door), and the bay beside it (a window)
// (the same signs in Spanish, for the shops of the Vera)
export const SIGNS_ES = ['Modas', 'Panadería', 'Librería', 'Farmacia', 'Bodega', 'Frutería', 'Zapatería', 'Óptica', 'Relojería', 'Ferretería', 'Bar', 'Floristería', 'Tatuajes'];
export const KINDS = ['clothes', 'bakery', 'books', 'chemist', 'cellar', 'fruit', 'shoes', 'optician', 'watches', 'hardware', 'cafe', 'flowers', 'tattoo', 'portal', 'market', 'church', 'town_hall', 'casino', 'post', 'theatre', 'police', 'dealer', 'home',
  'grocery', 'supermarket', 'sweets', 'butcher', 'bank', 'hairdresser', 'restaurant', 'hostel', 'clinic', 'dentist', 'physio', 'garage', 'metalwork', 'builders', 'timber', 'feed', 'pottery', 'frames', 'sewing', 'tobacconist', 'stationer', 'appliances', 'bazaar', 'lottery', 'mill', 'council', 'guards'];   // (from market on, the great buildings: citygrand.js; from grocery on, the rest of the premises of a real town: LOCAL)
// What a town's other premises are like, in the order of KINDS from grocery on: [its sign, its colour, what is seen in its window (three/city3d.js),
// the picture of its other bays, how many bays it may take, how deep it may go in m, whether one goes in by a wide gate]
export const LOCAL = [
  ['Alimentación', '#3f6b2f', 'packets', L.blind, 2, 8], ['Supermercado', '#a3262a', 'packets', L.blind, 4, 14], ['Chuches y prensa', '#b04a7a', 'sweets', L.blind, 2, 7], ['Carnicería', '#8f2a2a', 'meat', L.blind, 2, 8],
  ['Banco', '#1d4e7a', 'blind', L.blind, 2, 9], ['Peluquería', '#4a3a63', 'hair', L.blind, 2, 8], ['Restaurante', '#6b3a1f', 'tables', L.blind, 3, 12], ['Hostal', '#2f5a5f', 'blind', L.blind, 2, 9],
  ['Centro médico', '#2a7a5c', 'blind', L.blind, 2, 9], ['Clínica dental', '#2b7f97', 'blind', L.blind, 2, 8], ['Fisioterapia', '#3b7f76', 'blind', L.blind, 2, 8], ['Taller mecánico', '#33383f', 'gate', L.works, 3, 12, true],
  ['Cerrajería', '#4a4a4a', 'gate', L.works, 3, 11, true], ['Construcción', '#9a5a1c', 'gate', L.works, 3, 12, true], ['Maderas', '#6d4a25', 'gate', L.works, 3, 12, true], ['Piensos', '#5f6b2a', 'gate', L.works, 2, 10, true],
  ['Cerámica', '#a0562f', 'pots', L.blind, 2, 8], ['Cuadros', '#5a4632', 'frames', L.blind, 2, 8], ['Costura', '#7a3f5a', 'cloth', L.blind, 2, 7], ['Estanco', '#7a1f1f', 'sweets', L.blind, 2, 8],
  ['Papelería', '#2f4f7f', 'books', L.blind, 2, 8], ['Electro', '#24547f', 'machines', L.blind, 2, 9], ['Bazar', '#b5452a', 'packets', L.blind, 4, 14], ['Loterías', '#1f6f9a', 'blind', L.blind, 1, 6],
  ['Molino', '#8a2f1c', 'tins', L.blind, 2, 9], ['Ayuntamiento', '#5b4a32', 'blind', L.blind, 3, 9], ['Guardia Civil', '#2f5a35', 'blind', L.blind, 3, 9],
];
export const PORTAL = 13;   // (not a shop: the hall of a house, in by its street door)
export const HOME = 22;     // (nor this one: a home, a shed, a workshop: homes.js)
export const isCivic = k => k >= KINDS.length - 2;   // (the town hall and the Civil Guard post: no awning)
export const isShop = k => k < PORTAL || k > HOME;   // (one that sells or serves behind a window of its own)
export const frontLayer = k => (k > HOME ? L.local + k - HOME - 1 : k < 6 ? L.shop + k : k < 12 ? MORE + k - 6 : L.tattoo), windowLayer = k => (k > HOME ? LOCAL[k - HOME - 1][3] : L.window + k);
// Where a shop's front has its things, in parts of the bay with the door: its window from A to B, its door from C to D; and, in parts of
// its height, the foot of the window, the lintel and the sign (S0 to S1)
export const FRONT = { A: 8 / 128, B: 80 / 128, C: 84 / 128, D: 124 / 128, foot: 12 / 128, lintel: 92 / 128, S0: 96 / 128, S1: 114 / 128 };
const WALL = 0.2, DEEP = 8, LEAST = 3.4, STEP = 0.6;   // m: half a party wall; how deep a shop is at most and at least; the steps it is tried in
const DROP = 1.25, RISE = 0.3, STEP_IN = 0.32;                         // m its floor may be under the house's, and over it (the street goes up and down); and the step at its door, where the ground rises inside
// Is the rectangle o + u·[0, w] + v·[0, d] all within the outline (rings: the outer one and its courts)?
function fits(rings, ox, oy, ux, uy, vx, vy, w, d) {
  for (const [a, b] of [[0.05, d], [w - 0.05, d], [w / 2, d / 2]]) { const x = ox + ux * a + vx * b, y = oy + uy * a + vy * b; if (!within(rings, x, y)) return false; }
  // (no wall of the house comes into it: each of its edges, cut to the rectangle)
  for (const r of rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const ax = (r[j] - ox) * ux + (r[j + 1] - oy) * uy, ay = (r[j] - ox) * vx + (r[j + 1] - oy) * vy, bx = (r[i] - ox) * ux + (r[i + 1] - oy) * uy, by = (r[i] - ox) * vx + (r[i + 1] - oy) * vy;
    let t0 = 0, t1 = 1;
    for (const [p, q, lo, hi] of [[ax, bx - ax, 0.05, w - 0.05], [ay, by - ay, 0.25, d]]) {
      if (Math.abs(q) < 1e-6) { if (p <= lo || p >= hi) t1 = -1; continue; }
      const s = (lo - p) / q, e = (hi - p) / q; t0 = Math.max(t0, Math.min(s, e)); t1 = Math.min(t1, Math.max(s, e));
    }
    if (t1 - t0 > 1e-4) return false;
  }
  return true;
}
export function within(rings, x, y) { let odd = false; for (const r of rings) for (let a = 0, b = r.length - 2; a < r.length; b = a, a += 2) if ((r[a + 1] > y) !== (r[b + 1] > y) && x < (r[b] - r[a]) * (y - r[a + 1]) / (r[b + 1] - r[a + 1]) + r[a]) odd = !odd; return odd; }
// The hole of a street door in its picture (L.door, L.portal): from C to D of its bay, up to its top
export const GATE = { old: { C: 38 / 128, D: 90 / 128, top: 110 / 128 }, new: { C: 26 / 128, D: 102 / 128, top: 104 / 128 }, works: { C: 10 / 128, D: 118 / 128, top: 92 / 128 } };   // (works: a workshop's, rolled up while it is open)
const HALL = 5, HALL_LEAST = 2.4;   // m: how deep a hall is at most and at least
// The hall behind the street door of a part (as a shop: shopsOf), or null
function hallOf(h, p, pi, D, ground) {
  const K = lookOf(h), [i, b] = D, [, , ax, ay, bx, by] = p.walls[i], l = Math.hypot(bx - ax, by - ay), nb = Math.max(1, Math.round(l / K.bay)), s = l / nb;
  if (s < 2.4 || p.up < 2) return null;
  const ux = (ax - bx) / l, uy = (ay - by) / l, vx = -(by - ay) / l, vy = (bx - ax) / l, gate = K.st === 'old' || K.st === 'modern' || K.st === 'plain' ? GATE.old : GATE.new;
  const o = { n: 0, kind: PORTAL, part: pi, wall: i, b0: b, bays: 1, at: 0, x: bx + ux * b * s, y: by + uy * b * s, ux, uy, vx, vy, w: s, d: 0, bay: s, f: 0, top: h.y + GROUND, gate, layer: gate === GATE.old ? L.door : L.portal, h, up: p.up };
  return settle(o, p, ground, HALL, HALL_LEAST) ? o : null;
}
// How deep it goes, clear of the rest of the house's, and its floor. false: it does not fit
function settle(o, p, ground, deep, least, real = false) {
  const h = o.h, { ux, uy, vx, vy } = o, m = o.gate ? (o.gate.C + o.gate.D) / 2 : (FRONT.C + FRONT.D) / 2, q = (o.at + m) * o.bay, g = ground(o.x + ux * q - vx * 0.4, o.y + uy * q - vy * 0.4);
  if (g < h.y - DROP * (real ? 1.4 : 1) || g > h.y + RISE * (real ? 2 : 1)) return false;
  o.f = g;
  for (o.d = deep; o.d >= least; o.d -= STEP) if (fits(p.rings, o.x, o.y, ux, uy, vx, vy, o.w, o.d + WALL) && !h.shops.some(z => meet(o, z))) break;
  if (o.d < least) return false;
  if (real) {   // (one that is where it is: as deep as the slope behind it lets it)
    for (; o.d >= least; o.d -= STEP) { o.f = g; for (const e of [0.6, o.d / 2, o.d - 0.2]) for (const c of [0.3, o.w / 2, o.w - 0.3]) o.f = Math.max(o.f, ground(o.x + ux * c + vx * e, o.y + uy * c + vy * e) + 0.03); if (o.f - g <= STEP_IN + (real > 1 ? 0.34 : 0.08) && o.f <= h.y + 2.2 * RISE) return true; }
    return false;
  }
  for (const e of [0.6, o.d / 2, o.d - 0.2]) for (const c of [0.3, o.w / 2, o.w - 0.3]) o.f = Math.max(o.f, ground(o.x + ux * c + vx * e, o.y + uy * c + vy * e) + 0.03);
  return o.f - g <= STEP_IN && o.f <= h.y + RISE;
}
// A flat of a house: the one of floor n (1: over the ground floor), the widest that fits behind the front its street door is in, by
// whole bays. The same for all the floors of it: { x, y, ux… w, d, bay, bays, b0 } (as a shop)
export function flatPlan(h, o) {
  if (h.flat !== undefined) return h.flat;
  const p = h.parts[o.part], K = lookOf(h), [, , ax, ay, bx, by] = p.walls[o.wall], l = Math.hypot(bx - ax, by - ay), nb = Math.max(1, Math.round(l / K.bay)), s = l / nb;
  let best = null;
  for (let b = 0; b < nb; b++) for (let k = Math.min(nb - b, Math.max(1, Math.floor(11 / s))); k > 0; k--) for (let d = 11; d >= 4.5; d -= 0.5) {
    const w = s * k;
    if (w < 3.6 || (best && Math.min(w * d, 90) <= best.a + 0.5)) continue;
    const x = bx + o.ux * b * s, y = by + o.uy * b * s;
    if (fits(p.rings, x, y, o.ux, o.uy, o.vx, o.vy, w, d + WALL)) best = { x, y, w, d, b0: b, bays: k, a: Math.min(w * d, 90) };
  }
  return (h.flat = best && { ...best, ux: o.ux, uy: o.uy, vx: o.vx, vy: o.vy, bay: s, st: K.st, h, floors: p.up - 1 });
}
// Do two of them (corner, axes, width, depth) overlap?
export function meet(a, b) {
  for (const [p, q] of [[a, b], [b, a]]) for (const [ex, ey, n] of [[p.ux, p.uy, p.w], [p.vx, p.vy, p.d]]) {
    let lo = 1e9, hi = -1e9;
    for (const [s, t] of [[0, 0], [q.w, 0], [0, q.d], [q.w, q.d]]) { const k = (q.x + q.ux * s + q.vx * t - p.x) * ex + (q.y + q.uy * s + q.vy * t - p.y) * ey; lo = Math.min(lo, k); hi = Math.max(hi, k); }
    if (hi < 0.02 || lo > n - 0.02) return false;
  }
  return true;
}
// The street door of a part: [which of its walls, which bay of it], or null
export function doorOf(h, p) {
  if (p.door !== undefined) return p.door;
  const K = lookOf(h);
  let front = -1, best = 0;
  p.walls.forEach((w, i) => { if (w[0] === 0 && w[1] === 0) { const l = Math.hypot(w[4] - w[2], w[5] - w[3]); if (l > best) { best = l; front = i; } } });
  if (front < 0 || best < 1.7 || K.st === 'plant') return (p.door = null);
  return (p.door = [front, Math.floor(ihash(K.seed, front, 3) * Math.max(1, Math.round(best / K.bay)))]);
}
// The premises of the real houses (premises.js), by their number: [[kind, x, y (m from CITY: where its door is said to be)]…]
let premises = null;
export function premisesOf(h) {
  if (h.rural !== 'vera') return null;
  if (!premises) { premises = new Map(); for (const id in PREMISES) { const a = PREMISES[id].split(' '), L = []; for (let i = 0; i < a.length; i += 3) L.push([KINDS.indexOf(a[i]), +a[i + 1], +a[i + 2]]); premises.set(id, L); } }
  return premises.get(h.id) || null;
}
// Those of a house, each in the bay of its front that is nearest to where its door is, as wide and as deep as fits of what its trade takes; if it
// does not fit there, in the next one. (Those that share a front leave each other room)
function realShops(h, list, ground, n0) {
  const K = lookOf(h), bays = [];
  h.parts.forEach((p, pi) => p.walls.forEach(([from, kind, ax, ay, bx, by], i) => {
    const l = Math.hypot(bx - ax, by - ay); if (from || kind || l < 2) return;
    const nb = Math.max(1, Math.round(l / K.bay)), s = l / nb, ux = (ax - bx) / l, uy = (ay - by) / l;
    for (let b = 0; b < nb; b++) bays.push({ p, pi, i, b, nb, s, ux, uy, vx: -(by - ay) / l, vy: (bx - ax) / l, x: bx + ux * b * s, y: by + uy * b * s, mx: bx + ux * (b + 0.5) * s, my: by + uy * (b + 0.5) * s });
  }));
  const took = new Set(), key = q => `${q.pi},${q.i},${q.b}`, more = Math.max(1, Math.floor(bays.length / list.length));
  for (const [kind, x, y] of list) {
    const T = kind > HOME ? LOCAL[kind - HOME - 1] : null, most = Math.min(T ? T[4] : 2, more), deep = T ? T[5] : DEEP, near = bays.map(q => [Math.hypot(q.mx - x, q.my - y), q]).sort((a, b) => a[0] - b[0]);
    let got = null;
    // (real: 1; in a steep street, where it fits nowhere so, 2: with a taller step at its door)
    for (const real of [1, 2]) for (const [, q] of got ? [] : near) {
      if (took.has(key(q))) continue;
      for (let k = Math.min(most, q.nb); k > 0 && !got; k--) for (let b0 = Math.max(0, q.b - k + 1); b0 <= Math.min(q.b, q.nb - k) && !got; b0++) {
        if (Array.from({ length: k }, (_, e) => took.has(`${q.pi},${q.i},${b0 + e}`)).some(Boolean)) continue;
        const o = { n: 0, kind, part: q.pi, wall: q.i, b0, bays: k, at: q.b - b0, x: q.x + q.ux * (b0 - q.b) * q.s, y: q.y + q.uy * (b0 - q.b) * q.s, ux: q.ux, uy: q.uy, vx: q.vx, vy: q.vy, w: q.s * k, d: 0, bay: q.s, f: 0, top: h.y + GROUND, h };
        if (T?.[6]) o.gate = GATE.works;
        if (settle(o, q.p, ground, deep, 2.6, real)) got = o;
      }
      if (got) break;
    }
    if (!got) continue;
    got.n = ++n0; h.shops.push(got); for (let e = 0; e < got.bays; e++) took.add(`${got.part},${got.wall},${got.b0 + e}`);
  }
  return n0;
}
// The shops of a house: each { n (its number, from 1), kind, part, wall, b0, bays (1 or 2), at (which of them has the door: 0 or 1), x, y
// (its left corner on the front, as seen from the street), ux, uy (along the front, to the right), vx, vy (in), w, d, bay (m of each),
// f (its floor), top (its ceiling: the house's first floor) }. ground(x, y): the street's height. n0: the last number given
export function shopsOf(h, ground, n0, grand = null) {
  h.shops = [];
  const K = lookOf(h);
  if (h.own) { const o = grand?.(h, ground, n0 + 1); if (o) h.shops.push(o); return o ? n0 + 1 : n0; }
  if (!h.rural || K.top > 3) h.parts.forEach((p, pi) => { const D = doorOf(h, p), o = D && hallOf(h, p, pi, D, ground); if (o) { o.n = ++n0; h.shops.push(o); } });
  const real = premisesOf(h);
  if (real) return realShops(h, real, ground, n0);
  if (!K.shop || h.rural === 'vera') return n0;
  h.parts.forEach((p, pi) => {
    const D = doorOf(h, p); let made = 0;
    p.walls.forEach(([from, kind, ax, ay, bx, by], i) => {
      const l = Math.hypot(bx - ax, by - ay);
      if (from || kind || l < 1.7) return;
      const nb = Math.max(1, Math.round(l / K.bay)), s = l / nb, ux = (ax - bx) / l, uy = (ay - by) / l, vx = -(by - ay) / l, vy = (bx - ax) / l, door = D && D[0] === i ? D[1] : -1;
      if (s < 2.5 || (h.rural && made)) return;
      for (let b = 0; b < nb;) {
        if (b === door || (h.rural && made)) { b++; continue; }
        const r = ihash(K.seed, i * 64 + b, 7), two = b + 1 < nb && b + 1 !== door && s < 3.7 ? 2 : 1;
        if (r < 0.2 && !h.rural) { b += 1; continue; }   // (to let: its shutter down)
        const at = two === 2 && ihash(K.seed, i * 64 + b, 8) < 0.5 ? 1 : 0, o = { n: 0, kind: 0, part: pi, wall: i, b0: b, bays: two, at, x: bx + ux * b * s, y: by + uy * b * s, ux, uy, vx, vy, w: s * two, d: 0, bay: s, f: 0, top: h.y + GROUND, h };
        b += two;
        if (!settle(o, p, ground, DEEP, LEAST)) continue;
        o.n = ++n0; o.kind = ihash(K.seed, i * 64 + b, 9) < 0.025 ? 12 : Math.floor(ihash(K.seed, i * 64 + b, 10) * 12);
        h.shops.push(o); made++;
      }
    });
  });
  return n0;
}
