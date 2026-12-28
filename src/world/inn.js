// The inn (docs: memory miniverse-posada; plan approved 2026-12-13): Anselmo's tavern made a two-storey inn. Downstairs, the
// tavern as it was (its pieces: world/village.js, blueprints.js) with a staircase by the east wall and, behind the bar, the
// bath house (pieces too: its tubs are the tubs of body.js). Upstairs, over the tavern, a storey built of the same pieces the
// player builds with (2026-12-13.40: upper floor, stairs, timber walls, thatch, furniture), the village's own like its houses.
// This file has where its rooms are, for src/inn.js. All in world metres; walls on the middle line of their tiles.
import { sited } from './homeat.js';

export const INN = sited({
  x0: -101.5, y0: -7.5, x1: -92.5, y1: -0.5,   // inside the walls
  H: 3.0, UP: 2.0,                          // the upper floor's height (storey.js UP_H); up: feet over UP
  // The storey is built of the game's pieces (blueprints.js innUpperBlueprint, village.js upBuilt): a hall on the north side
  // with its hearth and table, the stairs up the east wall (its foot by the south wall) and two rooms on the south side,
  // r1 (the lodger's, with the balcony door) and r2 (rented for a night). Each room: its walls' middle lines; the bed (its
  // middle, head: -1 its head to the north, 1 to the south), the chest and the basin by where one stands to use them
  rooms: [
    { id: 'r1', x0: -101.5, y0: -4.5, x1: -97.5, y1: -0.5, bed: { x: -100.5, y: -3.4, head: -1 }, chest: { x: -100.55, y: -1.5, at: [-101.09, -1.5] }, basin: { x: -98.6, y: -1.5, at: [-98.05, -1.5] } },
    { id: 'r2', x0: -97.5, y0: -4.5, x1: -94.5, y1: -0.5, bed: { x: -96.5, y: -1.6, head: 1 }, chest: { x: -95.5, y: -1.45, at: [-95.5, -0.91] }, basin: null },
  ],
  annex: { x0: -99, y0: -12, x1: -93, y1: -8 },   // the bath house's tiles (walls on x0, x1 and y0; it shares the tavern's back wall, its door between them)
});
export const inInn = (x, y, m = 0) => x > INN.x0 - m && x < INN.x1 + m && y > INN.y0 - m && y < INN.y1 + m;
// Is somebody at (x, y, z) upstairs?
export const innUp = (x, y, z) => z > INN.UP && inInn(x, y, 0.3);
export const bedOf = r => r.bed;
export const chestOf = r => r.chest;
export const roomAt = (x, y) => INN.rooms.find(r => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) || null;
