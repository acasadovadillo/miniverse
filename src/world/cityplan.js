// The city: Castelló de la Plana, at its real place on the Earth (towns.js keeps that ground free), its centre at real size. What it is
// laid out like, pure and without Three: the same on every computer. Its main streets, squares and buildings are where they are, more or
// less, drawn by hand from what is publicly known of the city (no map copied) and squared to the grid of the world, so that everything
// in it can be made of the game's pieces; its small lanes and its houses are of our own making.
// In metres from the middle of Plaça Major (ORIGIN): x to the east, y to the south.
//   CITY.streets   [{ name, x0, y0, x1, y1, kind }]   kind: 'avenue' (cars both ways, trees), 'street' (cars one way), 'walk' (on foot)
//   CITY.squares   [{ name, x0, y0, x1, y1, kind }]   kind: 'square', 'park'
//   CITY.landmarks [{ id, name, x0, y0, x1, y1, h }]
//   CITY.blocks    [{ x0, y0, x1, y1, lots: [lot] }]
//     lot: { x0, y0, x1, y1, face: 0 south | 1 east | 2 north | 3 west (its front), floors, style, use, seed }
import { rng } from '../util.js';
import { fromLonLat } from './sheets.js';

export const ORIGIN = fromLonLat(-0.0376, 39.9860).map(Math.round);
export const EDGE = { x0: -330, y0: -424, x1: 334, y1: 384 };   // the old town with the avenues round it
const KIND_W = { avenue: 26, street: 9, walk: 8, lane: 6 };
const V = (name, x, y0, y1, kind, w = KIND_W[kind]) => ({ name, x0: x - w / 2, y0, x1: x + w / 2, y1, kind });
const H = (name, y, x0, x1, kind, w = KIND_W[kind]) => ({ name, x0, y0: y - w / 2, x1, y1: y + w / 2, kind });

const streets = [
  V('Avinguda del Rei En Jaume', -317, -424, 384, 'avenue'), V('Ronda Mijares', 321, -424, 384, 'avenue'),
  H('Ronda Magdalena', -411, -304, 308, 'avenue'), H('Ronda Millars', 371, -304, 308, 'avenue'),
  V("Carrer d'Enmig", -100, -398, 358, 'walk', 10), V('Carrer Major', 44, -398, 358, 'street', 10), V('Carrer dels Cavallers', 142, -398, 358, 'street'),
  V('Carrer del Governador', 232, -398, 358, 'street'), V("Carrer d'Alloza", -206, -398, 180, 'street'),
  H('Carrer de Colom', -48, -95, 39, 'walk', 10), H('Carrer de Ruiz Zorrilla', 214, -304, -105, 'street', 12), H('Carrer de Falcó', 214, -95, -40, 'walk'),
];
const squares = [
  { name: 'Plaça Major', x0: -32, y0: -30, x1: 39, y1: 34, kind: 'square' },
  { name: 'Plaça de Santa Clara', x0: -36, y0: 92, x1: 39, y1: 138, kind: 'square' },
  { name: 'Porta del Sol', x0: -150, y0: 180, x1: -105, y1: 250, kind: 'square' },
  { name: 'Plaça de la Pau', x0: -40, y0: 184, x1: 14, y1: 246, kind: 'square' },
  { name: 'Plaça de Maria Agustina', x0: 236, y0: -398, x1: 308, y1: -330, kind: 'square' },
  { name: 'Parc Ribalta', x0: -640, y0: 20, x1: -334, y1: 290, kind: 'park' },
];
const landmarks = [
  { id: 'town_hall', name: 'Ajuntament', x0: -70, y0: -22, x1: -36, y1: 24, h: 15 },
  { id: 'cathedral', name: 'Concatedral de Santa Maria', x0: 50, y0: -22, x1: 114, y1: 22, h: 21 },
  { id: 'fadri', name: 'El Fadrí', x0: 24, y0: -27, x1: 34, y1: -17, h: 58 },
  { id: 'market', name: 'Mercat Central', x0: -34, y0: 38, x1: 34, y1: 86, h: 10 },
  { id: 'theatre', name: 'Teatre Principal', x0: 18, y0: 192, x1: 39, y1: 238, h: 17 },
  { id: 'casino', name: 'Casino Antic', x0: -150, y0: 258, x1: -118, y1: 284, h: 16 },
  { id: 'police', name: 'Policia', x0: 240, y0: 120, x1: 270, y1: 150, h: 13 },
  { id: 'hospital', name: 'Hospital', x0: 240, y0: -200, x1: 300, y1: -150, h: 18 },
];

const hit = (a, b, m = 0) => a.x0 < b.x1 + m && a.x1 > b.x0 - m && a.y0 < b.y1 + m && a.y1 > b.y0 - m;
const DEPTH = [11, 17], WIDTH = [6, 13], MIN = 5;

// The blocks: what is left between the named streets, cut into smaller ones by lanes; then their lots, all round each one
function layBlocks(R) {
  const xs = [-304, ...streets.filter(s => s.y1 - s.y0 > 400 && s.kind !== 'avenue').sort((a, b) => a.x0 - b.x0).flatMap(s => [s.x0, s.x1]), 308], out = [], lanes = [];
  for (let c = 0; c < xs.length; c += 2) {
    const x0 = xs[c], x1 = xs[c + 1];
    let y = -398;
    while (y < 358) {
      let y1 = y + 48 + Math.round(R() * 26);
      if (358 - y1 < 45) y1 = 358;
      split({ x0, y0: y, x1, y1 }, out, lanes, R);
      if (y1 < 358) lanes.push({ name: '', x0, y0: y1, x1, y1: y1 + 6, kind: 'lane' });
      y = y1 + 6;
    }
  }
  return { cells: out, lanes };
}
function split(b, out, lanes, R) {
  if (b.x1 - b.x0 > 84) {
    const m = Math.round((b.x0 + b.x1) / 2 + (R() - 0.5) * 16);
    lanes.push({ name: '', x0: m - 3, y0: b.y0, x1: m + 3, y1: b.y1, kind: 'lane' });
    out.push({ ...b, x1: m - 3 }, { ...b, x0: m + 3 });
  } else out.push(b);
}
// A block less what stands in it or crosses it (the squares, the landmarks with the ground round them, the streets): what is left, in rectangles
// big enough for a row of houses
function carve(b, busy) {
  let L = [b];
  for (const q of busy) L = L.flatMap(a => {
    if (!hit(a, q)) return [a];
    const out = [], y0 = Math.max(a.y0, q.y0), y1 = Math.min(a.y1, q.y1);
    if (q.y0 > a.y0) out.push({ ...a, y1: q.y0 });
    if (q.y1 < a.y1) out.push({ ...a, y0: q.y1 });
    if (q.x0 > a.x0) out.push({ ...a, y0, y1, x1: q.x0 });
    if (q.x1 < a.x1) out.push({ ...a, y0, y1, x0: q.x1 });
    return out;
  });
  return L.filter(a => a.x1 - a.x0 >= 9 && a.y1 - a.y0 >= 9);
}
const STYLES = ['old', 'old', 'modernist', 'plain', 'plain', 'seventies', 'brick'];
function lotsOf(b, R) {
  const lots = [], w = b.x1 - b.x0, h = b.y1 - b.y0, d = Math.min(Math.round(DEPTH[0] + R() * (DEPTH[1] - DEPTH[0])), Math.floor(Math.min(w, h) / 2));
  // (the rows to the south and the north take the corners; the ones to the east and west go between them)
  const row = (from, to, make) => { let a = from; while (a < to) { let n = Math.round(WIDTH[0] + R() * (WIDTH[1] - WIDTH[0])); if (to - a - n < WIDTH[0]) n = to - a; make(a, a + n); a += n; } };
  row(b.x0, b.x1, (a, e) => lots.push({ x0: a, y0: b.y1 - d, x1: e, y1: b.y1, face: 0 }));
  if (h - d >= 9) row(b.x0, b.x1, (a, e) => lots.push({ x0: a, y0: b.y0, x1: e, y1: b.y0 + d, face: 2 }));
  else for (const l of lots) l.y0 = b.y0;   // (only one row of houses deep)
  if (h - 2 * d > MIN) {
    row(b.y0 + d, b.y1 - d, (a, e) => lots.push({ x0: b.x1 - Math.min(d, w / 2 | 0), y0: a, x1: b.x1, y1: e, face: 1 }));
    row(b.y0 + d, b.y1 - d, (a, e) => lots.push({ x0: b.x0, y0: a, x1: b.x0 + Math.min(d, w / 2 | 0), y1: e, face: 3 }));
  }
  return lots;
}
function lay() {
  const R = rng(1252), busy = [...landmarks.map(l => ({ x0: l.x0 - 6, y0: l.y0 - 6, x1: l.x1 + 6, y1: l.y1 + 6 })), ...squares, ...streets];   // (1252: the year the town came down to the plain)
  const { cells, lanes } = layBlocks(R), blocks = [];
  for (const b of cells.flatMap(c => carve(c, busy))) {
    const lots = lotsOf(b, R);
    for (const l of lots) {
      const mx = (l.x0 + l.x1) / 2, my = (l.y0 + l.y1) / 2, rim = Math.min(mx + 304, 308 - mx, my + 398, 358 - my) < 34, area = (l.x1 - l.x0) * (l.y1 - l.y0);
      l.seed = Math.floor(R() * 1e6);
      l.style = rim ? (R() < 0.7 ? 'seventies' : 'brick') : STYLES[Math.floor(R() * STYLES.length)];
      l.floors = rim ? 6 + Math.floor(R() * 3) : l.style === 'old' ? 2 + Math.floor(R() * 2) : l.style === 'modernist' ? 3 + Math.floor(R() * 2) : 3 + Math.floor(R() * 3);
      const main = streets.some(s => s.kind !== 'lane' && hit(l, s, 2)) || squares.some(s => hit(l, s, 8));
      l.use = main ? (R() < 0.72 ? 'shop' : 'homes') : R() < 0.15 ? 'garage' : R() < 0.2 ? 'shop' : 'homes';
      l.area = area;
    }
    blocks.push({ ...b, lots });
  }
  return { streets: [...streets, ...lanes.filter(l => !landmarks.some(m => hit(l, m)))], squares, landmarks, blocks };
}
let made = null;
export const city = () => (made ||= lay());
