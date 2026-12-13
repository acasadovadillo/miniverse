// The inn (docs: memory miniverse-posada; plan approved 2026-12-13): Anselmo's tavern made a two-storey inn. Downstairs, the
// tavern as it was (its pieces: world/village.js, blueprints.js) with a staircase by the east wall and, behind the bar, the
// bath house (pieces too: its tubs are the tubs of body.js). Upstairs, over the tavern, a storey built of the same pieces the
// player builds with (2026-12-13.40: upper floor, stairs, timber walls, thatch, furniture), the village's own like its houses.
// This file has where its rooms are, for src/inn.js. All in world metres; walls on the middle line of their tiles.
export const INN = {
  x0: 1.5, y0: 32.5, x1: 10.5, y1: 39.5,   // inside the walls
  H: 3.0, UP: 2.0,                          // the upper floor's height (storey.js UP_H); up: feet over UP
  // The storey is built of the game's pieces (blueprints.js innUpperBlueprint, village.js upBuilt): a hall on the north side
  // with its hearth and table, the stairs up the east wall (tiles 9,35..37, foot at y 38) and two rooms on the south side,
  // r1 (the lodger's, with the balcony door) and r2 (rented for a night). Each room: its walls' middle lines; the bed (its
  // middle, head: -1 its head to the north, 1 to the south), the chest and the basin by where one stands to use them
  rooms: [
    { id: 'r1', x0: 1.5, y0: 35.5, x1: 5.5, y1: 39.5, bed: { x: 2.5, y: 36.6, head: -1 }, chest: { x: 2.45, y: 38.5, at: [1.91, 38.5] }, basin: { x: 4.4, y: 38.5, at: [4.95, 38.5] } },
    { id: 'r2', x0: 5.5, y0: 35.5, x1: 8.5, y1: 39.5, bed: { x: 6.5, y: 38.4, head: 1 }, chest: { x: 7.5, y: 38.55, at: [7.5, 39.09] }, basin: null },
  ],
  annex: { x0: 4, y0: 28, x1: 10, y1: 32 },   // the bath house's tiles (walls on x0, x1 and y0; it shares the tavern's back wall, its door at (8, 32))
};
export const inInn = (x, y, m = 0) => x > INN.x0 - m && x < INN.x1 + m && y > INN.y0 - m && y < INN.y1 + m;
// Is somebody at (x, y, z) upstairs?
export const innUp = (x, y, z) => z > INN.UP && inInn(x, y, 0.3);
export const bedOf = r => r.bed;
export const chestOf = r => r.chest;
export const roomAt = (x, y) => INN.rooms.find(r => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) || null;
