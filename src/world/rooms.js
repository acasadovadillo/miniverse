// What the people of the world's houses have at home besides the bed, the table and the hearth (ROADMAP «Entrar en todos los
// edificios»; ?puertas=0: the houses as before): a stove with its worktop, a wardrobe, a bedside table, a second bed, and one
// thing of their own trade. And the way in: by the door, to the bed and to the chair (hamletfolk.js: the folk of the hamlets,
// the keeper and the shepherd are seen at home). All of it is pieces anybody can make, fixed as the rest of the house.
// These tables are kept apart from blueprints.js because a hamlet is laid by the tiles of its houses (hamlets.js tilesOf): more
// tiles there would turn some of the hamlets of the worlds there are. They go in once the hamlet is laid.
// A world of before gets them once, only in the houses where nobody put or took anything (roomsettle.js).
import { apagada } from '../opciones.js';

export const ROOMS_ON = !apagada('puertas');
const K = (x, y) => `${x},${y}`;
// (every piece with its turn written, '@0' too, so that it turns with its house: blueprints.js turnBlueprint. @1: its back to the
// west wall, @2: to the front (south) one, @3: to the east one)

// ---------- the neighbours' houses (blueprints.js houseBlueprint, 12 × 10; their ways in, routines.js) ----------
const VILLAGE_ALL = [[2, 1, 'mesita@0'], [1, 4, 'armario@1'], [10, 2, 'alacena@3'], [10, 3, 'cocina@3'], [10, 4, 'encimera@3']];
const VILLAGE = {
  rosa: [[1, 6, 'mesita@1'], [9, 8, 'desk@2'], [8, 7, 'silla@0'], [10, 8, 'barril@0']],      // (Lía's bedside table, and the stall's accounts)
  bruno: [[3, 8, 'banco@2'], [2, 8, 'barril@0']],                                           // (the way to the flat's stairs, by the east wall, is left free: flat.js)
  dani: [[1, 6, 'estanteria@1'], [1, 7, 'estanteria@1'], [3, 8, 'comoda@2'], [9, 8, 'desk@2'], [8, 7, 'silla@0']],
};
// { 'x,y': piece } of a neighbour's house whose corner is (x0, y0)
export function villageRoom(id, x0, y0) {
  const out = {};
  if (ROOMS_ON && VILLAGE[id]) for (const [x, y, p] of [...VILLAGE_ALL, ...VILLAGE[id]]) out[K(x0 + x, y0 + y)] = p;
  return out;
}

// ---------- the houses of the hamlets (blueprints.js homeBlueprint; also the keeper's cottage) and the fold's hut ----------
// put: their pieces; trade: where the thing of their trade goes. In the house's own tiles, its front to the south:
// hall: just inside the door; bed, bed2, chair: [tile x, tile y, turn, [the way there from the hall]]
const HOME = {
  cottage: { door: [4.5, 7.5], hall: [4.5, 6.3], trade: [3, 6], put: [[2, 1, 'mesita@0'], [1, 4, 'cama@1'], [6, 6, 'cocina@3']],
    bed: [1, 1, 0, [[3.5, 5.4], [3.5, 3.4], [2.6, 2.6]]], bed2: [1, 4, 1, [[3.5, 5.5], [2.6, 5.5]]], chair: [4, 4, 1, [[4.3, 5.5]]] },
  porched: { door: [5.5, 7.5], hall: [5.5, 6.3], trade: [3, 6], put: [[2, 1, 'mesita@0'], [1, 4, 'cama@1'], [8, 3, 'cocina@3'], [8, 4, 'encimera@3']],
    bed: [1, 1, 0, [[4.4, 5.5], [3.5, 3.4], [2.6, 2.6]]], bed2: [1, 4, 1, [[3.5, 5.5], [2.6, 5.5]]], chair: [5, 4, 1, [[5.3, 5.5]]] },
  small: { door: [6.5, 9.5], hall: [6.5, 8.2], trade: [4, 8], put: [[2, 1, 'mesita@0'], [1, 4, 'armario@1'], [1, 6, 'cama@1'], [10, 3, 'encimera@3'], [10, 4, 'cocina@3'], [10, 5, 'alacena@3']],
    bed: [1, 1, 0, [[4.5, 6.9], [3.5, 5.2], [3.4, 3.4], [2.6, 2.6]]], bed2: [1, 6, 1, [[4.5, 7.4], [2.6, 7.5]]], chair: [6, 4, 1, [[6.3, 5.5]]] },
  long: { door: [7.5, 7.5], hall: [7.5, 6.3], trade: [3, 6], put: [[2, 1, 'mesita@0'], [1, 4, 'cama@1'], [5, 6, 'armario@2'], [12, 3, 'cocina@3'], [12, 4, 'encimera@3']],
    bed: [1, 1, 0, [[4.6, 5.4], [3.5, 3.4], [2.6, 2.6]]], bed2: [1, 4, 1, [[4.6, 5.5], [2.6, 5.5]]], chair: [7, 4, 1, [[7.3, 5.5]]] },
  hut: { door: [3.5, 5.5], hall: [3.5, 4.3], put: [[2, 1, 'lampara@0'], [4, 1, 'mesa@0'], [4, 2, 'silla@2'], [1, 4, 'alacena@1']],
    bed: [1, 1, 0, [[2.6, 2.6]]], bed2: null, chair: [4, 2, 2, [[3.7, 3.4], [4.4, 3.3]]] },
};
// (one house of each hamlet, the first thing; the next, the second…)
const TRADE = { fishing: ['barril', 'comoda'], shepherds: ['telar', 'quesera'], woodcutters: ['banco', 'comoda'], miners: ['banco', 'comoda'], farmers: ['quesera', 'telar'], keeper: ['estanteria'] };

// The pieces of the n-th home of a hamlet of that trade, as a plan to turn with it
export function homeRoom(kind, trade, n = 0) {
  const R = HOME[kind], placed = {}, T = TRADE[trade] || TRADE.fishing;
  if (!ROOMS_ON || !R) return null;
  for (const [x, y, p] of R.put) placed[K(x, y)] = p;
  if (R.trade) placed[K(...R.trade)] = `${T[n % T.length]}@2`;
  return { placed, floor: {}, roof: {} };
}
// The ways inside it, by point (P) and by tile's middle: what hamlets.js turns with the house. { door, hall, bed, bed2, chair },
// the last three { x, y (the middle of its tile), r (its turn), way: [[x, y]…] }
export function homeWays(kind) {
  const R = HOME[kind];
  if (!ROOMS_ON || !R) return null;
  const at = f => (f ? { x: f[0] + 0.5, y: f[1] + 0.5, r: f[2], way: f[3] } : null);
  return { door: R.door, hall: R.hall, bed: at(R.bed), bed2: at(R.bed2), chair: at(R.chair) };
}
// Those ways turned q quarters, each point by P
export function turnWays(W, P, q) {
  if (!W) return null;
  const at = f => { if (!f) return null; const [x, y] = P(f.x, f.y); return { x, y, r: (f.r + q) % 4, way: f.way.map(p => P(...p)) }; };
  return { door: P(...W.door), hall: P(...W.hall), bed: at(W.bed), bed2: at(W.bed2), chair: at(W.chair) };
}
