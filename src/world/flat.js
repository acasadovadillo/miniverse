// The flat to let over Bruno's house (ROADMAP «Mercado inmobiliario › Pisos», src/rent.js; ?alquiler=0: none, the house as it
// was). His house (village.js HOUSES.bruno, 12×10 from (2, 44)) gets an upper floor over all of it, built of the game's own
// pieces as the inn's (storey.js: the upper floor, the stairs): the stairs up the east wall inside (tiles 12, 49..51, their foot
// at y 52, up northwards), and upstairs one open room under a slate roof with a bed, a chest, a lamp, a table and a chair.
// Bruno lives downstairs as before. All in world metres; walls on the middle line of their tiles.
import { apagada } from '../opciones.js';

export const FLAT_ON = !apagada('alquiler');
export const FLAT = {
  house: 'bruno', owner: 'bruno',
  x0: 2.5, y0: 44.5, x1: 13.5, y1: 53.5,   // inside the walls
  UP: 2.0,                                  // feet over this: upstairs
  stairs: [12, 51], foot: [12.5, 52.5],     // the stairs' bottom tile; where one comes down to
  bed: { x: 3.5, y: 45.6 }, chest: { x: 3.45, y: 48.5, at: [2.91, 48.5] },
};
export const inFlat = (x, y, m = 0) => x > FLAT.x0 - m && x < FLAT.x1 + m && y > FLAT.y0 - m && y < FLAT.y1 + m;
export const flatUp = (x, y, z) => z > FLAT.UP && inFlat(x, y, 0.3);

// What changes downstairs: the roof over the house becomes an upper floor, and the stairs go up by the east wall
export function flatGroundBlueprint(bp) {
  const k = (x, y) => `${x},${y}`;
  for (const key of Object.keys(bp.roof)) bp.roof[key] = 'upper_floor';
  bp.placed[k(...FLAT.stairs)] = 'stairs@2';
  bp.pos = { ...(bp.pos || {}), [`placed:${k(...FLAT.stairs)}`]: [FLAT.stairs[0] + 0.5, FLAT.stairs[1] + 0.5, Math.PI] };
  return bp;
}
// Upstairs: the walls round it with their windows, the roof, and the flat's furniture (its layers are the storey's)
export function flatUpperBlueprint({ x0, y0, roof = 'tejado_gris' }) {
  const placed = {}, roofs = {}, k = (x, y) => `${x},${y}`, x1 = x0 + 11, y1 = y0 + 9;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) roofs[k(x, y)] = roof;
  for (let x = x0; x <= x1; x++) { placed[k(x, y0)] = 'muro_entramado'; placed[k(x, y1)] = 'muro_entramado'; }
  for (let y = y0 + 1; y < y1; y++) { placed[k(x0, y)] = 'muro_entramado'; placed[k(x1, y)] = 'muro_entramado'; }
  for (const [x, y] of [[x0 + 3, y0], [x0 + 8, y0], [x0, y0 + 3], [x0, y0 + 6], [x1, y0 + 2], [x1, y0 + 6], [x0 + 3, y1], [x0 + 6, y1], [x0 + 9, y1]]) placed[k(x, y)] = 'ventana_contraventanas';
  placed[k(x0 + 1, y0 + 1)] = 'cama'; placed[k(x0 + 1, y0 + 4)] = 'cofre@1'; placed[k(x0 + 3, y0 + 1)] = 'lampara';
  placed[k(x0 + 5, y0 + 5)] = 'mesa'; placed[k(x0 + 4, y0 + 5)] = 'silla@1';
  return { placed, roof: roofs };
}
