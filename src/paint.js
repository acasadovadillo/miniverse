// Wall paint and trim colour (docs/planes/PLAN-construccion-realista.md §2.2), as world data in each chunk's delta:
//   d.paint['x,y'] = '<wall paint id>'   the outside face of a plain plaster, siding or limewash wall or window there
//   d.trim['x,y']  = 0..4                 the leaf of a door, or the shutters of a window: an index into PAL.pintura's order
//                                         (three/build3d.js PAINTS: 'paint0' … 'paint4')
// Up on an upper floor, the storey's own (up_paint, up_trim: world/scenes.js upView). Old games ignore both fields, and
// nothing is ever written into the placed strings ('@' there is the rotation). An id this game does not know (a newer
// game's colour) is drawn bare and kept. ?pintura=0: no Paint tool, no roof swapping, nothing drawn painted; the data stays
import { PAL } from './arte.js';
import { apagada } from './opciones.js';

export const PAINT_ON = !apagada('pintura');
// The wall colours: soft and sober, as they look multiplied over the plaster and siding textures (three/tints.js plasterT,
// sidingT). White is lime; the rest, the washes of a village
export const WALL_PAINTS = { white: '#ece8de', cream: '#e4d7b6', ochre: '#ccb07e', rose: '#d0ada1', sky: '#a9bdc8', sage: '#b2ba9b', oxblood: '#9a6a5c', grey: '#aaa69d' };
// The trim colours: PAL.pintura in its own order, with English ids (index i is three/build3d.js 'paint' + i)
const P = PAL.pintura;
export const TRIMS = { green: P.verdin, ochre: P.ocre, oxblood: P.almagre, indigo: P.anil, plum: P.ciruela };
export const TRIM_IDS = Object.keys(TRIMS);
// The pieces whose outside face takes paint: plaster (with its timber frame), siding, limewash, and the windows in them.
// Not stone, ashlar, glass nor bars (a window in a stone wall is drawn as stone: build3d.js familyOf, so it stays bare)
const PAINTABLE = new Set(['muro_entramado', 'muro_madera', 'limewash_wall', 'ventana', 'ventana_contraventanas', 'muro_cuadro', 'shop_window', 'french_window']);
export const paintable = id => PAINTABLE.has(id);
// The pieces with a painted leaf: the door and the window with shutters
const TRIMMABLE = new Set(['puerta', 'street_door', 'ventana_contraventanas']);
export const trimmable = id => TRIMMABLE.has(id);
// What painting one tile costs (lime: stone), shown with build.js matText. Taking the paint off is free, and gives nothing back
export const PAINT_COST = [['piedra', 1]];
// The hex of a wall paint id (null: none, or one this game does not know)
export const wallHex = id => (typeof id === 'string' && Object.hasOwn(WALL_PAINTS, id) ? WALL_PAINTS[id] : null);
// A trim value as an index 0..4 (null: none, or not one of them)
export const trimIndex = v => (Number.isInteger(v) && v >= 0 && v < TRIM_IDS.length ? v : null);
