// Building pieces: they are not backpack items, they are paid with materials on placing them
// and return those materials on removing them. needs: the station one must have nearby to place them (the wooden
// things, the carpenter's bench; the stone things, the mason's table; the tile and slate roofs, the furnace, where they
// are fired: see build.js, stationFor). Each tile has three layers: floor, object and roof (and the pictures,
// hanging, their own).
import { ITEMS } from './items.js';
import { defineNames } from './i18n.js';
import { apagada } from './opciones.js';

export const PIECES = {
  suelo_madera: { name: 'Suelo de madera', cat: 'Suelos', layer: 'floor', cost: [['tablas', 1]], needs: 'banco' },
  suelo_piedra: { name: 'Suelo de piedra', cat: 'Suelos', layer: 'floor', cost: [['piedra', 2]], needs: 'cantero' },
  camino: { name: 'Camino de grava', cat: 'Suelos', layer: 'floor', cost: [['piedra', 1]], needs: 'cantero' },
  muro_madera: { name: 'Muro de madera', cat: 'Muros', layer: 'placed', kind: 'wall', cost: [['tablas', 2]], needs: 'banco' },
  muro_piedra: { name: 'Muro de piedra', cat: 'Muros', layer: 'placed', kind: 'wall', cost: [['piedra', 3]], needs: 'cantero' },
  muro_entramado: { name: 'Muro de entramado', cat: 'Muros', layer: 'placed', kind: 'wall', cost: [['tablas', 2], ['piedra', 1]], needs: 'banco' },
  ventana: { name: 'Ventana', cat: 'Muros', layer: 'placed', kind: 'wall', cost: [['tablas', 3]], needs: 'banco' },
  ventana_contraventanas: { name: 'Ventana con contraventanas', cat: 'Muros', layer: 'placed', kind: 'wall', cost: [['tablas', 3], ['piedra', 1]], needs: 'banco' },
  muro_cuadro: { name: 'Muro con cuadro', cat: 'Muros', layer: 'placed', kind: 'wall', cost: [['tablas', 2], ['tela', 1]], needs: 'banco' },
  puerta: { name: 'Puerta', cat: 'Muros', layer: 'placed', kind: 'door', cost: [['tablas', 3]], needs: 'banco' },
  // (what holds a roof where there is no wall: structure.js. r: what one bumps into; no name here: 'piece.<id>')
  post: { cat: 'Muros', layer: 'placed', kind: 'post', r: 0.14, cost: [['tablas', 2]], needs: 'banco' },
  stone_pillar: { cat: 'Muros', layer: 'placed', kind: 'post', r: 0.22, cost: [['piedra', 3]], needs: 'cantero' },
  tejado_rojo: { name: 'Tejado rojo', cat: 'Tejados', layer: 'roof', cost: [['tablas', 1], ['piedra', 1]], needs: 'horno' },
  tejado_azul: { name: 'Tejado azul', cat: 'Tejados', layer: 'roof', cost: [['tablas', 1], ['piedra', 1]], needs: 'horno' },
  tejado_paja: { name: 'Tejado de paja', cat: 'Tejados', layer: 'roof', cost: [['fibra', 3]] },
  tejado_gris: { name: 'Tejado de pizarra', cat: 'Tejados', layer: 'roof', cost: [['tablas', 1], ['piedra', 1]], needs: 'horno' },
  tejado_verde: { name: 'Tejado verde', cat: 'Tejados', layer: 'roof', cost: [['tablas', 1], ['piedra', 1]], needs: 'horno' },
  // (the fences and their gates were also backpack items; now they are only built here)
  valla: { name: 'Valla de madera', cat: 'Vallas', layer: 'placed', kind: 'fence', cost: [['tablas', 1]], needs: 'banco' },
  puerta_valla: { name: 'Puerta de valla', cat: 'Vallas', layer: 'placed', kind: 'gate', cost: [['tablas', 3]], needs: 'banco' },
  valla_piedra: { name: 'Murete de piedra', cat: 'Vallas', layer: 'placed', kind: 'fence', cost: [['piedra', 2]], needs: 'cantero' },
  // The hearth gives light and heat; if there is a roof above, the roof draws its chimney. It is also an item (it is
  // crafted at the bench, placed by turning it and picked up with X), so it does not show on the build palette
  chimenea: { name: 'Hogar con chimenea', cat: 'Casa', layer: 'placed', kind: 'hearth', cost: [['piedra', 8]] },
};
// (a stone doorway with a bell gable on top: a door like the others; three/chapel3d.js)
Object.assign(PIECES, { bell_gable: { cat: 'Muros', layer: 'placed', kind: 'door', bell: true, cost: [['piedra', 14], ['tablas', 3], ['lingote_cobre', 2]], needs: 'cantero' } });
// (a cell's: a wall of iron bars, and its door; three/law3d.js. Their names, 'piece.<id>')
const LAW_PIECES = {
  iron_bars: { cat: 'Muros', layer: 'placed', kind: 'wall', bars: true, cost: [['lingote_hierro', 1], ['tablas', 1]], needs: 'yunque' },
  cell_door: { cat: 'Muros', layer: 'placed', kind: 'door', bars: true, cost: [['lingote_hierro', 2], ['tablas', 1]], needs: 'yunque' },
};
Object.assign(PIECES, LAW_PIECES);
// (of the temples and of the hamlets of the south: dressed stone, a round column and limewash; and the temples' roof of slabs, laid
// low: world/roof.js. Their names, 'piece.<id>')
const PLACE_PIECES = {
  ashlar_wall: { cat: 'Muros', layer: 'placed', kind: 'wall', cost: [['piedra', 4]], needs: 'cantero' },
  limewash_wall: { cat: 'Muros', layer: 'placed', kind: 'wall', cost: [['piedra', 2], ['tablas', 1]], needs: 'cantero' },
  stone_column: { cat: 'Muros', layer: 'placed', kind: 'post', r: 0.25, cost: [['piedra', 5]], needs: 'cantero' },
  slab_roof: { cat: 'Tejados', layer: 'roof', cost: [['piedra', 2]], needs: 'cantero' },
};
// (of glass, with thin iron bars: the greenhouse's, greenhouse.js. They never wear: wearrules.js)
const GLASS_PIECES = {
  glass_wall: { cat: 'Muros', layer: 'placed', kind: 'wall', cost: [['glass', 2], ['tablas', 1]], needs: 'cantero' },
  glass_roof: { cat: 'Tejados', layer: 'roof', cost: [['glass', 2], ['tablas', 1]], needs: 'cantero' },
};
// (the upper floor: laid on the walls as a roof is, and walked on, up the stairs; world/storey.js)
const STOREY_PIECES = { upper_floor: { cat: 'Tejados', layer: 'roof', deck: true, cost: [['tablas', 2]], needs: 'banco' } };
// (a city's, three/citypieces3d.js: brick, a shop window, a French window with its railing, a rose window, an arch one walks
// through, a glazed door, a street door, a balcony of stone and iron and a floor of hydraulic tiles. window: what fills the
// opening, which is not opened or shut; open: a doorway with no leaf; leaf: which it has; deck: walked on, as the upper floor)
const CITY_PIECES = {
  tile_floor: { cat: 'Suelos', layer: 'floor', cost: [['clay', 1], ['piedra', 1]], needs: 'horno' },
  brick_wall: { cat: 'Muros', layer: 'placed', kind: 'wall', cost: [['brick', 4]], needs: 'cantero' },
  shop_window: { cat: 'Muros', layer: 'placed', kind: 'wall', window: 'shop', cost: [['glass', 3], ['lingote_hierro', 1]], needs: 'cantero' },
  french_window: { cat: 'Muros', layer: 'placed', kind: 'wall', window: 'french', cost: [['tablas', 2], ['glass', 1], ['lingote_hierro', 1]], needs: 'banco' },
  rose_window: { cat: 'Muros', layer: 'placed', kind: 'wall', window: 'rose', cost: [['piedra', 4], ['glass', 2]], needs: 'cantero' },
  stone_arch: { cat: 'Muros', layer: 'placed', kind: 'door', open: true, cost: [['piedra', 4]], needs: 'cantero' },
  glass_door: { cat: 'Muros', layer: 'placed', kind: 'door', leaf: 'glass', cost: [['glass', 2], ['lingote_hierro', 1]], needs: 'cantero' },
  street_door: { cat: 'Muros', layer: 'placed', kind: 'door', leaf: 'panel', cost: [['tablas', 4], ['lingote_hierro', 1]], needs: 'banco' },
  iron_balcony: { cat: 'Tejados', layer: 'roof', deck: true, cost: [['piedra', 2], ['lingote_hierro', 1]], needs: 'cantero' },
  wood_balcony: { cat: 'Tejados', layer: 'roof', deck: true, cost: [['tablas', 4], ['madera', 1]], needs: 'banco' },   // (those of the houses of the Vera, with turned balusters)
};
// (a water pipe, PLAN-construccion-realista §3.2: drawn with B and dragged like a fence, laid low along the floor or half buried
// outside, walked over. A chain of them from beside a well to beside a sink, a basin or a tub gives it running water: pipes.js.
// It is always known, so what is laid loads; ?tuberias=0 only leaves it out of the palette and keeps every fixture dry)
const PIPE_PIECES = { pipe: { cat: 'Cocina y baño', layer: 'placed', kind: 'pipe', cost: [['lingote_hierro', 1], ['piedra', 1]] } };
Object.assign(PIECES, PLACE_PIECES, GLASS_PIECES, STOREY_PIECES, CITY_PIECES, PIPE_PIECES);
defineNames({ post: PIECES.post, stone_pillar: PIECES.stone_pillar, bell_gable: PIECES.bell_gable, ...LAW_PIECES, ...PLACE_PIECES, ...GLASS_PIECES, ...STOREY_PIECES, ...CITY_PIECES, ...PIPE_PIECES }, 'piece');
defineNames(PIECES, 'piece', ['name']);   // (and the older ones')
// Is this a floor of the roof layer, walked on (the upper floor, a balcony)? (id: as kept, or undefined)
export const isDeck = id => !!PIECES[id]?.deck;
// Is it a wall with an opening of glass: a window, a shop window, a French window, a rose window?
export const isWindow = id => id.startsWith('ventana') || !!PIECES[id]?.window;
export const CATS = ['Suelos', 'Muros', 'Tejados', 'Vallas'];   // (the hearth, of the house, is crafted at the bench)

// Layer of a placeable thing: the pieces say theirs; the backpack items go in the objects one
// (the pictures go in their own layer, hanging from the wall: underneath there may be a piece of furniture)
// (and the rugs, in theirs, on the floor: on top there may be a piece of furniture)
export const layerOf = id => PIECES[id]?.layer || ({ wall: 'hang', rug: 'rug' })[ITEMS[id]?.place] || 'placed';
// "silla@1" → ['silla', 1] (the number is the turn)
export const parsePlaced = raw => { const i = raw.indexOf('@'); return i < 0 ? [raw, 0] : [raw.slice(0, i), +raw.slice(i + 1)]; };

// How far a fence arm reaches from its tile's centre towards a neighbour: to the tile edge, or into a wall's tile up to
// its face, a little further so the rails sink into it (walls run through the middle of their tile, 0.12 to each side:
// T in three/build3d.js). The same for the drawing (build3d.js, fenceTile), bumping into it (world/scenes.js) and arrows
// (world/shots.js)
export const FENCE_WALL_REACH = 1 - 0.12 + 0.03;
// (towards a post, up to it: a square timber of 0.1 to each side, or a pillar of 0.2; see postTile in three/build3d.js)
export const POST_HALF = { post: 0.1, stone_pillar: 0.2, stone_column: 0.235 };
const postHalf = p => (p === PIECES.stone_pillar ? POST_HALF.stone_pillar : p === PIECES.stone_column ? POST_HALF.stone_column : POST_HALF.post);
export const fenceReach = (scene, x, y) => { const p = scene.pieceAt?.(x, y); return p?.kind === 'wall' ? FENCE_WALL_REACH : p?.kind === 'post' ? 1.03 - postHalf(p) : 0.5; };
// What a fence (or the line of a gate) joins to. fenceRailJoins: what a fence's rails run to (not a fence a vehicle broke: a
// gap, src/wreck.js); the line of a gate stays as it was, broken fences beside it or not
const JOINS_FENCE = new Set(['fence', 'gate', 'wall', 'post']);
export const fenceJoins = (scene, x, y) => JOINS_FENCE.has(scene.pieceAt(x, y)?.kind);
export const fenceRailJoins = (scene, x, y) => fenceJoins(scene, x, y) && !scene.brokeAt?.(x, y);
// Two fence gates side by side in the line of the fence are one double gate (wide enough for a cart, cart.js): no post
// between them, each leaf hung from its outer post, and they open and close together. A run of gates pairs off from its
// start. → -1: this one is the second of a pair (its partner on the minus side, x - 1 or y - 1), +1: the first (its partner
// on the plus side), 0: a gate alone. X: whether it runs along x (as gateTile and the colliders tell it)
export function gatePair(scene, tx, ty, X) {
  const gate = (x, y) => scene.pieceAt(x, y)?.kind === 'gate', [ax, ay] = X ? [1, 0] : [0, 1];
  let k = 0;
  while (k < 64 && gate(tx - ax * (k + 1), ty - ay * (k + 1))) k++;
  if (k % 2) return -1;
  return gate(tx + ax, ty + ay) ? 1 : 0;
}

// ---------- pipes (§3.2; the network and the running water, pipes.js) ----------
export const PIPES_ON = !apagada('tuberias');
// What a pipe can give water to (the sink, the basin and the tub: the ones with a tap in their model)
export const PIPE_FIXTURES = new Set(['fregadero', 'lavabo', 'banera']);
export const PIPE_SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];   // (the bits of a mask: 1 +x, 2 -x, 4 +y, 8 -y, as a fence's)
export const PIPE = { none: 0, pipe: 1, wall: 2, well: 3, tap: 4 };
const kindOf = (scene, x, y) => scene.pieceAt?.(x, y)?.kind;
const thru = k => k === 'wall' || k === 'door';
// A sink, a basin or a tub in this tile (its own, or the foot of a tub laid by tiles)?
export function fixtureIn(scene, x, y) {
  const v = scene.at?.('placed', x, y);
  if (v) return PIPE_FIXTURES.has(parsePlaced(v)[0]);
  const a = scene.anchorOf?.(x, y), w = a && scene.at?.('placed', a[0], a[1]);
  return !!w && PIPE_FIXTURES.has(parsePlaced(w)[0]);
}
// What a pipe at (tx, ty) meets on each side, PIPE_SIDES' order: another pipe; a wall or a door with a pipe on its other
// side (it goes through: drawn into the wall, and the water goes on); a well; a fixture. The drawing (three/build3d.js
// pipeTile), the aim (o.mask, world/scenes.js) and the network (pipes.js) read the same. taps: false, the fixtures are not
// looked for (the network only follows the pipes and finds the wells)
export function pipeSides(scene, tx, ty, out = [0, 0, 0, 0], taps = true) {
  for (let i = 0; i < 4; i++) {
    const [dx, dy] = PIPE_SIDES[i], x = tx + dx, y = ty + dy, k = kindOf(scene, x, y);
    out[i] = k === 'pipe' ? PIPE.pipe : thru(k) && kindOf(scene, x + dx, y + dy) === 'pipe' ? PIPE.wall : k ? PIPE.none : scene.wellOf?.(x, y) ? PIPE.well : taps && fixtureIn(scene, x, y) ? PIPE.tap : PIPE.none;
  }
  return out;
}
export const pipeMask = sides => sides.reduce((m, s, i) => (s ? m | (1 << i) : m), 0);
