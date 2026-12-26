// Plans of houses made of building pieces (the same ones the player uses): the village house,
// the neighbours' and those of the far hamlets. A plan is what is placed on each tile, by layers:
// floor, object (walls, windows, door, hearth and furniture) and roof.
//
// Small house (12×10) with the origin at the back corner (x0, y0); the door, in the middle of the front
// row (the one facing the player). There are windows every three tiles on the four walls and a picture on the back one.
// Inside (10×8): bed (of two tiles), two shelves with a lamp beside them, hearth and plant pot against the back wall;
// table with two chairs; rug, another pot, a chandelier hanging in the middle and, in yours, a chest. The big house (16×12) has the same layout.

export const SMALL = { w: 12, h: 10 };
export const BIG = { w: 16, h: 12 };
export const FAMILY = { w: 18, h: 14 };
// size: false (small), true (big) or 'family' (the family house)
export const houseSize = size => (size === 'family' ? FAMILY : size ? BIG : SMALL);
// Door tile of a house with the origin at (x0, y0)
export const doorTile = (x0, y0, size = false) => { const { w, h } = houseSize(size); return [x0 + Math.floor(w / 2), y0 + h - 1]; };

// The family house (18×14): at the back, the bedroom (6×5), the children's (5×5) and the bathroom (3×5), each with its
// door; in front, the kitchen and the living room, in one room, with the hearth against the rooms' wall. Without
// furniture: the player crafts and places it.
export function familyBlueprint({ x0, y0, roof = 'tejado_rojo', wall = 'muro_entramado', inner = 'muro_madera', window = 'ventana_contraventanas' }) {
  const { w, h } = FAMILY, placed = {}, floor = {}, roofs = {}, k = (x, y) => `${x},${y}`;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { floor[k(x, y)] = 'suelo_madera'; roofs[k(x, y)] = roof; }
  const x1 = x0 + w - 1, y1 = y0 + h - 1, mid = y0 + 6, [dx, dy] = doorTile(x0, y0, 'family');
  for (let x = x0; x <= x1; x++) { placed[k(x, y0)] = wall; placed[k(x, y1)] = wall; placed[k(x, mid)] = inner; }
  for (let y = y0; y <= y1; y++) { placed[k(x0, y)] = wall; placed[k(x1, y)] = wall; }
  for (let y = y0 + 1; y < mid; y++) { placed[k(x0 + 7, y)] = inner; placed[k(x0 + 13, y)] = inner; }
  placed[k(x0, mid)] = placed[k(x1, mid)] = wall;
  for (const x of [x0 + 3, x0 + 11]) placed[k(x, y0)] = window;
  for (const y of [y0 + 3, y0 + 9]) { placed[k(x0, y)] = window; placed[k(x1, y)] = window; }
  for (const x of [x0 + 3, x0 + 6, x0 + 12, x0 + 15]) placed[k(x, y1)] = window;
  for (const x of [x0 + 4, x0 + 10, x0 + 15]) placed[k(x, mid)] = 'puerta';
  placed[k(dx, dy)] = 'puerta';
  placed[k(x0 + 11, mid + 1)] = 'chimenea';
  return { placed, floor, roof: roofs };
}

// furnish: 'full' (the player's house), 'npc' (neighbours and hamlets: without a chest) or 'none'
// beds: 2, a second bed along the west wall (Rosa and Lía's house)
export function houseBlueprint({ x0, y0, big = false, roof = 'tejado_rojo', wall = 'muro_entramado', window = 'ventana_contraventanas', furnish = 'full', beds = 1 }) {
  const { w, h } = houseSize(big), placed = {}, floor = {}, roofs = {};
  const k = (x, y) => `${x},${y}`;
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { floor[k(x, y)] = 'suelo_madera'; roofs[k(x, y)] = roof; }
  const x1 = x0 + w - 1, y1 = y0 + h - 1, [dx, dy] = doorTile(x0, y0, big), r = y0 + 1;
  // Ring of walls
  for (let x = x0; x <= x1; x++) { placed[k(x, y0)] = wall; placed[k(x, y1)] = wall; }
  for (let y = y0; y <= y1; y++) { placed[k(x0, y)] = wall; placed[k(x1, y)] = wall; }
  // Windows every three tiles: in front, on either side of the door; at the sides, from the back; at the back, except
  // where the hearth goes (its chimney passes there), and a picture
  for (let d = 3; dx - d > x0; d += 3) { placed[k(dx - d, y1)] = window; if (dx + d < x1) placed[k(dx + d, y1)] = window; }
  for (let y = y0 + 2; y < y1; y += 3) { placed[k(x0, y)] = window; placed[k(x1, y)] = window; }
  placed[k(dx, y0)] = window; placed[k(x0 + 3, y0)] = 'muro_cuadro'; placed[k(x1 - 1, y0)] = window;
  placed[k(dx, dy)] = 'puerta';
  // Inside
  if (furnish !== 'none') {
    placed[k(x0 + 1, r)] = 'cama';
    placed[k(x0 + 5, r)] = 'lampara';
    placed[k(x0 + 3, r)] = 'estanteria';
    placed[k(x0 + 4, r)] = 'estanteria';
    placed[k(dx + 2, r)] = 'chimenea';
    placed[k(x1 - 1, r)] = 'maceta';
    placed[k(dx + 1, r + 3)] = 'silla@1';
    placed[k(dx + 2, r + 3)] = 'mesa';
    placed[k(dx + 3, r + 3)] = 'silla@3';   // (the two chairs, facing the table: they go under it)
    placed[k(x0 + 3, r + 4)] = 'alfombra@2';   // (2×1)
    placed[k(x0 + 1, y1 - 1)] = 'maceta';
    if (beds > 1) placed[k(x0 + 1, y0 + 5)] = 'cama@1';
    if (furnish === 'full') placed[k(x0 + 1, r + 3)] = 'cofre';
    placed[k(x0 + Math.floor(w / 2) - 1, y0 + Math.floor(h / 2) - 1)] = 'candelabro';   // (hanging from the ceiling, in the middle)
  }
  return { placed, floor, roof: roofs };
}

// The village tavern (10×8): of wood, with a thatched roof and a stone floor, windows at the sides and in front, and the
// door in the middle of the front row. At the back, the barrels and the shelf, and Anselmo behind the bar; in front of the
// bar, the stools; and two tables with their chairs, on either side of the way in from the door.
// The inn's bath house (world/inn.js INN.annex), behind the tavern: it shares the tavern's back wall, where its door is. Two
// tubs (body.js baths), a basin, a lamp and a stool; stone floor, a thatched roof like the tavern's
export function bathhouseBlueprint({ x0, y0, x1, y1 }) {
  const placed = {}, floor = {}, roofs = {}, k = (x, y) => `${x},${y}`;
  for (let y = y0; y < y1; y++) for (let x = x0; x <= x1; x++) { floor[k(x, y)] = 'suelo_piedra'; roofs[k(x, y)] = 'tejado_paja'; }
  for (let x = x0; x <= x1; x++) placed[k(x, y0)] = 'muro_madera';
  for (let y = y0; y < y1; y++) { placed[k(x0, y)] = 'muro_madera'; placed[k(x1, y)] = 'muro_madera'; }
  placed[k(x0 + 2, y0)] = 'ventana'; placed[k(x1, y0 + 2)] = 'ventana';
  placed[k(x0 + 1, y0 + 1)] = 'banera'; placed[k(x0 + 3, y0 + 1)] = 'banera';
  placed[k(x1 - 1, y0 + 1)] = 'lampara'; placed[k(x0 + 1, y1 - 1)] = 'lavabo@1'; placed[k(x0 + 3, y1 - 1)] = 'taburete';   // (the basin with its back to the west wall)
  return { placed, floor, roof: roofs };
}
export function tavernBlueprint({ x0, y0 }) {
  const w = 10, h = 8, placed = {}, floor = {}, roofs = {}, pos = {}, k = (x, y) => `${x},${y}`;
  // (over it, the inn's upper floor, and its balcony in front: innUpperBlueprint has what stands up there)
  for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) { floor[k(x, y)] = 'suelo_piedra'; roofs[k(x, y)] = 'upper_floor'; }
  for (let x = x0 + 1; x < x0 + w - 1; x++) roofs[k(x, y0 + h)] = 'upper_floor';
  const x1 = x0 + w - 1, y1 = y0 + h - 1, dx = x0 + Math.floor(w / 2);
  for (let x = x0; x <= x1; x++) { placed[k(x, y0)] = 'muro_madera'; placed[k(x, y1)] = 'muro_madera'; }
  for (let y = y0; y <= y1; y++) { placed[k(x0, y)] = 'muro_madera'; placed[k(x1, y)] = 'muro_madera'; }
  for (const x of [x0 + 2, x1 - 2]) placed[k(x, y1)] = 'ventana';
  for (const y of [y0 + 2, y0 + 5]) { placed[k(x0, y)] = 'ventana'; placed[k(x1, y)] = 'ventana'; }
  placed[k(dx, y1)] = 'puerta';
  placed[k(x0 + 1, y0 + 1)] = 'barril'; placed[k(x0 + 2, y0 + 1)] = 'barril'; placed[k(x0 + 3, y0 + 1)] = 'estanteria';
  // (the inn, world/inn.js: the stairs go up by the east wall, from their foot by the door, so the lamp there is one tile
  // over, the one by the door further along, and that table has one chair)
  placed[k(x1 - 1, y0 + 1)] = 'lampara'; placed[k(x0 + 4, y1 - 1)] = 'lampara'; placed[k(x0 + 1, y1 - 1)] = 'maceta';
  placed[k(x1 - 1, y0 + 5)] = 'stairs@2'; pos[`placed:${k(x1 - 1, y0 + 5)}`] = [x1 - 0.5, y0 + 5.5, Math.PI];   // (up northwards: storey.js)
  for (let x = x0 + 1; x <= x0 + 6; x++) placed[k(x, y0 + 2)] = 'barra';
  for (const x of [x0 + 2, x0 + 4, x0 + 6]) placed[k(x, y0 + 3)] = 'taburete@2';
  for (const x of [x0 + 2, x1 - 2]) { placed[k(x, y0 + 5)] = 'mesa'; placed[k(x - 1, y0 + 5)] = 'silla@1'; if (x + 1 < x1 - 1) placed[k(x + 1, y0 + 5)] = 'silla@3'; }
  placed[k(x0 + 7, y0)] = 'puerta';   // (behind the bar, to the bath house: bathhouseBlueprint)
  placed[k(x1 - 1, y0 + 2)] = 'barber_chair@3';   // (Eusebio's barber chair, by the window at the end of the bar, facing the room)
  placed[k(dx, y0 + 4)] = 'candelabro';   // (in the middle, over the way through)
  return { placed, floor, roof: roofs, pos };
}
// The inn's upper storey (world/inn.js), over the tavern at (x0, y0): timber walls round it with their windows; a hall on the
// north side, where the stairs come up by the east wall (tiles x0+8, y0+3..5), with its hearth, a table and two chairs; two
// rooms on the south side, the lodger's (bed, chest, lamp, chair, basin, the balcony door) and the one rented for a night
// (bed, chest, lamp); the stairwell walled off. A thatched roof over all of it. Its layers are the storey's (placed, roof)
export function innUpperBlueprint({ x0, y0 }) {
  const placed = {}, roofs = {}, k = (x, y) => `${x},${y}`, x1 = x0 + 9, y1 = y0 + 7;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) roofs[k(x, y)] = 'tejado_paja';
  const wall = (x, y) => { placed[k(x, y)] = 'muro_madera'; };
  for (let x = x0; x <= x1; x++) { wall(x, y0); wall(x, y1); }
  for (let y = y0 + 1; y < y1; y++) { wall(x0, y); wall(x1, y); }
  for (let x = x0 + 1; x <= x0 + 7; x++) wall(x, y0 + 3);   // (the hall's south side)
  for (let y = y0 + 4; y < y1; y++) { wall(x0 + 4, y); wall(x0 + 7, y); }   // (between the rooms; the stairwell's side)
  for (const [x, y] of [[x0 + 2, y0], [x0 + 6, y0], [x0, y0 + 2], [x0, y0 + 5], [x1, y0 + 2], [x1, y0 + 5], [x0 + 3, y1], [x0 + 6, y1]]) placed[k(x, y)] = 'ventana';
  for (const [x, y] of [[x0 + 2, y0 + 3], [x0 + 6, y0 + 3], [x0 + 2, y1]]) placed[k(x, y)] = 'puerta';
  // (the hall)
  placed[k(x0 + 5, y0 + 1)] = 'chimenea'; placed[k(x0 + 2, y0 + 1)] = 'mesa'; placed[k(x0 + 1, y0 + 1)] = 'silla@1'; placed[k(x0 + 3, y0 + 1)] = 'silla@3';
  placed[k(x0 + 8, y0 + 1)] = 'lampara';
  // (r1, the lodger's: the bed's head to the hall, the chest by the west wall, the basin against the next room)
  placed[k(x0 + 1, y0 + 4)] = 'cama'; placed[k(x0 + 1, y0 + 6)] = 'cofre@1'; placed[k(x0 + 3, y0 + 4)] = 'lampara'; placed[k(x0 + 3, y0 + 5)] = 'silla@3'; placed[k(x0 + 3, y0 + 6)] = 'lavabo@3';
  // (r2: the bed's head to the front)
  placed[k(x0 + 5, y0 + 6)] = 'cama@2'; placed[k(x0 + 6, y0 + 6)] = 'cofre@2'; placed[k(x0 + 5, y0 + 4)] = 'lampara';
  return { placed, roof: roofs };
}

// The village chapel (7×11, project 'chapel'): stone and slate, a doorway with its bell in the middle of the front, plain
// inside: pews on both sides of the aisle, all facing a table at the back with its candles and a plant on each side
export function chapelBlueprint({ x0, y0 }) {
  const w = 7, h = 11, placed = {}, floor = {}, roofs = {}, k = (x, y) => `${x},${y}`, x1 = x0 + w - 1, y1 = y0 + h - 1, mid = x0 + 3;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { floor[k(x, y)] = 'suelo_piedra'; roofs[k(x, y)] = 'tejado_gris'; }
  for (let x = x0; x <= x1; x++) { placed[k(x, y0)] = 'muro_piedra'; placed[k(x, y1)] = 'muro_piedra'; }
  for (let y = y0; y <= y1; y++) { placed[k(x0, y)] = 'muro_piedra'; placed[k(x1, y)] = 'muro_piedra'; }
  for (const y of [y0 + 3, y0 + 5, y0 + 7]) { placed[k(x0, y)] = 'ventana'; placed[k(x1, y)] = 'ventana'; }
  for (const x of [mid - 2, mid + 2]) placed[k(x, y0)] = 'ventana';
  placed[k(mid, y1)] = 'bell_gable';
  placed[k(mid, y0 + 1)] = 'mesa'; placed[k(mid - 1, y0 + 1)] = 'maceta'; placed[k(mid + 1, y0 + 1)] = 'maceta';
  placed[k(mid - 2, y0 + 1)] = 'lampara'; placed[k(mid + 2, y0 + 1)] = 'lampara';
  placed[k(mid, y0 + 5)] = 'candelabro';
  for (const q of chapelPews(x0, y0)) placed[k(...q.tile)] = 'pew@2';
  return { placed, floor, roof: roofs };
}
// Its seats, from the front row back: { seat: [x, y], tile: that of its pew }
export function chapelPews(x0, y0) {
  const out = [];
  for (const y of [y0 + 4, y0 + 6, y0 + 8]) for (const dx of [2, 4, 1, 5]) out.push({ seat: [x0 + dx, y], tile: [x0 + (dx < 3 ? 2 : 5), y] });
  return out;
}
// The law office (8×9, project 'law_office'): limewash and slate. In front, the office: the constable's desk, a bench and the
// hearth; at the back, behind the bars, the cell with its bunk, and the constable's room
export function lawOfficeBlueprint({ x0, y0 }) {
  const w = 8, h = 9, placed = {}, floor = {}, roofs = {}, k = (x, y) => `${x},${y}`, x1 = x0 + w - 1, y1 = y0 + h - 1, mid = y0 + 4, P = (dx, dy, id) => { placed[k(x0 + dx, y0 + dy)] = id; };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { floor[k(x, y)] = x <= x0 + 4 && y < mid ? 'suelo_piedra' : 'suelo_madera'; roofs[k(x, y)] = 'tejado_gris'; }
  for (let x = x0; x <= x1; x++) { placed[k(x, y0)] = 'limewash_wall'; placed[k(x, y1)] = 'limewash_wall'; placed[k(x, mid)] = 'limewash_wall'; }
  for (let y = y0; y <= y1; y++) { placed[k(x0, y)] = 'limewash_wall'; placed[k(x1, y)] = 'limewash_wall'; if (y < mid) placed[k(x0 + 4, y)] = 'limewash_wall'; }
  P(4, 8, 'puerta');
  for (const dx of [2, 6]) P(dx, 8, 'ventana');
  P(7, 6, 'ventana'); P(6, 0, 'ventana'); P(2, 0, 'ventana');
  P(1, 4, 'iron_bars'); P(2, 4, 'cell_door'); P(3, 4, 'iron_bars'); P(5, 4, 'puerta');
  P(1, 1, 'cama'); P(3, 3, 'taburete');                        // the cell
  P(6, 1, 'cama'); P(5, 1, 'comoda');                          // the constable's room
  P(1, 6, 'chimenea@1'); P(2, 7, 'pew@2'); P(5, 6, 'desk'); P(6, 5, 'taburete'); P(6, 7, 'maceta'); P(3, 6, 'candelabro');
  return { placed, floor, roof: roofs };
}
// Its places, from its corner: the cell inside (x0…y1) and where one stands in it, in front of the door, the desk, the bunk
export function lawOfficePlan({ x0, y0 }) {
  return { cell: { x0: x0 + 0.62, y0: y0 + 0.62, x1: x0 + 4.38, y1: y0 + 4.38 }, inCell: [x0 + 2.9, y0 + 2.6], cellDoor: [x0 + 2, y0 + 4], out: [x0 + 4.5, y0 + 10.4], desk: [x0 + 6, y0 + 6.5], deskTile: [x0 + 5, y0 + 6], chair: [x0 + 6, y0 + 5], bunk: [x0 + 1, y0 + 1], bed: [x0 + 6, y0 + 1] };
}
// The surgeon's clinic (8×9, the village's site 'clinic'): limewash and red tile, a town doctor's house. In front, the
// consulting room: the couch (a bed), his desk with his chair behind it and the patient's before it, a shelf, a lamp and his
// diploma on the wall; at the back, through its own door, his room. Only pieces and furniture a player can build
export function clinicBlueprint({ x0, y0 }) {
  const w = 8, h = 9, placed = {}, floor = {}, roofs = {}, k = (x, y) => `${x},${y}`, x1 = x0 + w - 1, y1 = y0 + h - 1, mid = y0 + 4, P = (dx, dy, id) => { placed[k(x0 + dx, y0 + dy)] = id; };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { floor[k(x, y)] = y > mid ? 'suelo_piedra' : 'suelo_madera'; roofs[k(x, y)] = 'tejado_rojo'; }
  for (let x = x0; x <= x1; x++) { placed[k(x, y0)] = 'limewash_wall'; placed[k(x, y1)] = 'limewash_wall'; placed[k(x, mid)] = 'limewash_wall'; }
  for (let y = y0; y <= y1; y++) { placed[k(x0, y)] = 'limewash_wall'; placed[k(x1, y)] = 'limewash_wall'; }
  P(4, 8, 'puerta'); P(5, 4, 'puerta');
  for (const dx of [2, 6]) P(dx, 8, 'ventana_contraventanas');
  P(0, 6, 'ventana'); P(7, 2, 'ventana'); P(2, 0, 'ventana'); P(7, 6, 'muro_cuadro');
  P(1, 5, 'cama'); P(2, 5, 'lampara'); P(3, 5, 'estanteria'); P(5, 6, 'desk'); P(6, 5, 'silla'); P(6, 7, 'silla@2'); P(1, 7, 'maceta'); P(3, 6, 'candelabro');   // the consulting room
  P(6, 1, 'cama'); P(5, 1, 'comoda'); P(1, 1, 'estanteria'); P(2, 1, 'estanteria'); P(1, 3, 'lampara');                                                         // his room
  return { placed, floor, roof: roofs };
}
// Its places, from its corner: his chair (behind the desk, facing the door), the patient's, the couch, his bed and the door
export function clinicPlan({ x0, y0 }) {
  return { chair: [x0 + 6, y0 + 5], patient: [x0 + 6, y0 + 7], couch: [x0 + 1, y0 + 5], bed: [x0 + 6, y0 + 1], door: [x0 + 4, y0 + 8], room: { x0: x0 + 1, y0: y0 + 5, x1: x0 + 7, y1: y0 + 8 } };
}
// The village bakery (bakery.js; ?panaderia=0: none): 8×9, limewash and red tile, its door in the middle of the south row. The
// shop in front (the brick bread oven, two shelves of loaves, the counter the baker stands behind and a lamp) and the baker's
// room behind (bed, chest of drawers, a table and a chair, a flour barrel)
export function bakeryBlueprint({ x0, y0 }) {
  const w = 8, h = 9, placed = {}, floor = {}, roofs = {}, k = (x, y) => `${x},${y}`, x1 = x0 + w - 1, y1 = y0 + h - 1, mid = y0 + 4, P = (dx, dy, id) => { placed[k(x0 + dx, y0 + dy)] = id; };
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { floor[k(x, y)] = y > mid ? 'suelo_piedra' : 'suelo_madera'; roofs[k(x, y)] = 'tejado_rojo'; }
  for (let x = x0; x <= x1; x++) { placed[k(x, y0)] = 'limewash_wall'; placed[k(x, y1)] = 'limewash_wall'; placed[k(x, mid)] = 'limewash_wall'; }
  for (let y = y0; y <= y1; y++) { placed[k(x0, y)] = 'limewash_wall'; placed[k(x1, y)] = 'limewash_wall'; }
  P(4, 8, 'puerta'); P(5, 4, 'puerta');
  for (const dx of [2, 6]) P(dx, 8, 'ventana_contraventanas');
  P(0, 6, 'ventana'); P(7, 2, 'ventana'); P(2, 0, 'ventana');
  P(1, 5, 'bread_oven'); P(2, 5, 'bread_shelf'); P(3, 5, 'bread_shelf'); P(6, 5, 'lampara'); P(5, 6, 'encimera'); P(6, 6, 'encimera');   // the shop
  P(6, 1, 'cama'); P(5, 1, 'comoda'); P(1, 1, 'estanteria'); P(2, 3, 'mesa'); P(2, 2, 'silla'); P(3, 1, 'barril'); P(1, 3, 'lampara');   // her room
  return { placed, floor, roof: roofs };
}
// Its places, from its corner: behind the counter, before the oven, her chair, her bed, the door and the shop's room
export function bakeryPlan({ x0, y0 }) {
  return { counter: [x0 + 5, y0 + 5], oven: [x0 + 1, y0 + 6], chair: [x0 + 2, y0 + 2], bed: [x0 + 6, y0 + 1], door: [x0 + 4, y0 + 8], room: { x0: x0 + 1, y0: y0 + 5, x1: x0 + 7, y1: y0 + 8 } };
}
// The pharmacy and the notary's office (7×7, one room each, the door in the middle of the south row; pharmacy.js, notary.js): only
// pieces and furniture a player can build too. shell: its floor, walls, windows, door and roof
function officeShell({ x0, y0 }, roof, floorId) {
  const placed = {}, floor = {}, roofs = {}, k = (x, y) => `${x},${y}`, P = (dx, dy, id) => { placed[k(x0 + dx, y0 + dy)] = id; };
  for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) { floor[k(x0 + x, y0 + y)] = floorId; roofs[k(x0 + x, y0 + y)] = roof; if (!x || !y || x === 6 || y === 6) P(x, y, 'limewash_wall'); }
  P(3, 6, 'puerta'); P(1, 6, 'ventana_contraventanas'); P(5, 6, 'ventana_contraventanas'); P(0, 4, 'ventana'); P(6, 4, 'ventana');
  return { placed, floor, roofs, P };
}
// The pharmacy: shelves of jars along the back wall, the counter before them (the way behind it by the east end), a chair to wait
export function pharmacyBlueprint({ x0, y0 }) {
  const { placed, floor, roofs, P } = officeShell({ x0, y0 }, 'tejado_rojo', 'suelo_piedra');
  P(1, 1, 'jar_shelf'); P(2, 1, 'jar_shelf'); P(3, 1, 'jar_shelf'); P(4, 1, 'jar_shelf'); P(5, 1, 'lampara');
  P(1, 3, 'encimera'); P(2, 3, 'encimera'); P(3, 3, 'encimera'); P(1, 5, 'silla@2'); P(5, 5, 'maceta');
  return { placed, floor, roof: roofs };
}
export const pharmacyPlan = ({ x0, y0 }) => ({ counter: [x0 + 2, y0 + 2], door: [x0 + 3, y0 + 6] });
// The notary's: the filing shelves along the back wall, the desk with its chair behind it and the client's before it
export function notaryBlueprint({ x0, y0 }) {
  const { placed, floor, roofs, P } = officeShell({ x0, y0 }, 'tejado_gris', 'suelo_madera');
  P(1, 1, 'estanteria'); P(2, 1, 'estanteria'); P(3, 1, 'estanteria'); P(4, 1, 'estanteria'); P(5, 1, 'lampara');
  P(2, 3, 'desk'); P(3, 2, 'silla'); P(3, 4, 'silla@2'); P(1, 5, 'maceta'); P(5, 5, 'comoda@2');
  return { placed, floor, roof: roofs };
}
// ---------- the houses of the hamlets (hamlets.js; PLAN-R7 §3.6.3) ----------
// Three sizes (and one with a porch, 10 × 10 with it); of what they are built, by the land: thatch and timber frame in the meadows, limewash and red tile in the warm
// south and by the sea, stone and slate in the north and the mountains, boards and thatch in the woods.
export const HOMES = { cottage: { w: 8, h: 8 }, porched: { w: 10, h: 8 }, small: { w: 12, h: 10 }, long: { w: 14, h: 8 } };
export const STYLES = {
  meadow: { wall: 'muro_entramado', window: 'ventana_contraventanas', roof: 'tejado_paja' },
  south: { wall: 'limewash_wall', window: 'ventana_contraventanas', roof: 'tejado_rojo' },
  north: { wall: 'muro_piedra', window: 'ventana', roof: 'tejado_gris' },
  woods: { wall: 'muro_madera', window: 'ventana', roof: 'tejado_paja' },
};
const K = (x, y) => `${x},${y}`;
// A home with its corner at (0, 0) and its door in its south wall (the porched one: under two rows more of roof, on posts)
export function homeBlueprint(kind, style, { furnish = true } = {}) {
  const porch = kind === 'porched', { w, h } = HOMES[kind], S = STYLES[style] || STYLES.meadow, placed = {}, floor = {}, roof = {}, x1 = w - 1, y1 = h - 1, dx = w >> 1, P = porch ? 2 : 0;
  for (let y = 0; y < h + P; y++) for (let x = 0; x < w; x++) { floor[K(x, y)] = y <= y1 ? 'suelo_madera' : 'suelo_piedra'; roof[K(x, y)] = S.roof; }
  for (let x = 0; x <= x1; x++) { placed[K(x, 0)] = S.wall; placed[K(x, y1)] = S.wall; }
  for (let y = 0; y <= y1; y++) { placed[K(0, y)] = S.wall; placed[K(x1, y)] = S.wall; }
  for (let d = 3; dx - d > 0; d += 3) { placed[K(dx - d, y1)] = S.window; if (dx + d < x1) placed[K(dx + d, y1)] = S.window; }
  if (w === 8) { placed[K(dx - 2, y1)] = S.window; delete placed[K(dx - 3, y1)]; placed[K(dx - 3, y1)] = S.wall; placed[K(dx + 2, y1)] = S.window; placed[K(dx + 3, y1)] = S.wall; }
  // (the shutters and the flower boxes, only in front: they are what a house costs most to draw; and no window in the middle of
  // an end wall: the gable is of what is under it)
  for (const y of [2, h - 3]) { placed[K(0, y)] = 'ventana'; placed[K(x1, y)] = 'ventana'; }
  placed[K(2, 0)] = 'ventana'; if (w > 8) placed[K(x1 - 2, 0)] = 'ventana';
  placed[K(dx, y1)] = 'puerta';
  if (porch) { for (let x = 0; x <= x1; x += x + 3 > x1 && x < x1 ? x1 - x : 3) placed[K(x, y1 + P)] = 'post'; placed[K(x1, y1 + P)] = 'post'; }
  if (furnish) {
    placed[K(1, 1)] = 'cama'; placed[K(dx + 1, 1)] = 'chimenea'; placed[K(x1 - 1, 1)] = 'estanteria';
    placed[K(dx + 1, 4)] = 'mesa'; placed[K(dx, 4)] = 'silla@1'; placed[K(dx + 2, 4)] = 'silla@3'; placed[K(1, y1 - 1)] = 'maceta'; placed[K(3, 1)] = 'lampara';
    if (w > 8) { placed[K(3, 4)] = 'alfombra@2'; placed[K(x1 - 1, y1 - 1)] = 'barril'; placed[K(x1 - 2, 1)] = 'estanteria'; }
    if (kind === 'long') placed[K(5, 1)] = 'comoda';
    placed[K(dx - 1, h >> 1)] = 'candelabro';
  }
  return { placed, floor, roof };
}
// A small cottage for sale on a plot (src/lothouses.js): w × h (6 × 6 in the village, 8 × 7 in the country) with its corner at
// (0, 0) and its door in the middle of its south wall; of what the land builds with (STYLES, or the village's own S), furnished
// for one: a bed, a lamp, the hearth against the back wall, a table and a chair, and an empty chest by the front wall
export function cottageBlueprint(w, h, S) {
  const placed = {}, floor = {}, roof = {}, x1 = w - 1, y1 = h - 1, dx = w >> 1, my = h >> 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { floor[K(x, y)] = 'suelo_madera'; roof[K(x, y)] = S.roof; }
  for (let x = 0; x <= x1; x++) { placed[K(x, 0)] = S.wall; placed[K(x, y1)] = S.wall; }
  for (let y = 0; y <= y1; y++) { placed[K(0, y)] = S.wall; placed[K(x1, y)] = S.wall; }
  for (const x of [dx - 2, dx + 2]) if (x > 0 && x < x1) placed[K(x, y1)] = S.window;
  placed[K(0, my)] = 'ventana'; placed[K(x1, my)] = 'ventana'; placed[K(2, 0)] = 'ventana';
  placed[K(dx, y1)] = 'puerta';
  placed[K(1, 1)] = 'cama'; placed[K(3, 1)] = 'lampara'; placed[K(dx + 1, 1)] = 'chimenea';
  placed[K(x1 - 1, my)] = 'mesa'; placed[K(x1 - 2, my)] = 'silla@1';
  placed[K(1, y1 - 1)] = 'cofre';
  if (w >= 8) { placed[K(x1 - 1, 1)] = 'estanteria'; placed[K(x1 - 1, y1 - 1)] = 'maceta'; }
  return { placed, floor, roof };
}
// An open shed (8 × 5): three walls of boards, its front on posts, under thatch
export function shedBlueprint(style = 'woods', w = 8, h = 5) {
  const S = STYLES[style] || STYLES.woods, wall = style === 'north' ? 'muro_piedra' : 'muro_madera', placed = {}, floor = {}, roof = {};
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) roof[K(x, y)] = S.roof;
  for (let x = 0; x < w; x++) placed[K(x, 0)] = wall;
  for (let y = 0; y < h - 1; y++) { placed[K(0, y)] = wall; placed[K(w - 1, y)] = wall; }
  for (const x of [0, Math.round((w - 1) / 3), Math.round((w - 1) * 2 / 3), w - 1]) placed[K(x, h - 1)] = 'post';
  return { placed, floor, roof };
}
// The same shed kept as a hamlet's shop (hamlets.js; ROADMAP «Entrar en todos los edificios»): its floor laid, and inside the
// counter, what is sold from and a lamp, all pieces and furniture a player can build. shop: { floor, placed: [[x, y, id]] }
export function shopShedBlueprint(style, w, h, shop) {
  const bp = shedBlueprint(style, w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) bp.floor[K(x, y)] = shop.floor;
  for (const [x, y, id] of shop.placed) bp.placed[K(x, y)] = id;
  return bp;
}
// A shepherds' stone hut (6 × 6)
export function hutBlueprint(roofId = 'tejado_gris') {
  const placed = {}, floor = {}, roof = {}, n = 6;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { floor[K(x, y)] = 'suelo_piedra'; roof[K(x, y)] = roofId; if (!x || !y || x === n - 1 || y === n - 1) placed[K(x, y)] = 'muro_piedra'; }
  Object.assign(placed, { [K(3, n - 1)]: 'puerta', [K(0, 3)]: 'ventana', [K(n - 1, 2)]: 'ventana', [K(1, 1)]: 'cama', [K(3, 1)]: 'chimenea', [K(4, 4)]: 'barril' });
  return { placed, floor, roof };
}
// A temple, of 4, 6 or 8 columns: the cella of dressed stone (its hatch to the vaults in the middle: hamlets.js) behind a portico,
// under slate, the gable to the front (south), on a pavement one tile wider
export const TEMPLES = { 4: { w: 7, h: 9, porch: 2 }, 6: { w: 7, h: 11, porch: 4 }, 8: { w: 11, h: 13, porch: 4 } };
export function templeBlueprint(columns = 4) {
  const { w, h, porch } = TEMPLES[columns], placed = {}, floor = {}, roof = {}, cy = h - 1 - porch, dx = w >> 1;
  for (let y = -1; y < h + 2; y++) for (let x = -1; x <= w; x++) floor[K(x, y)] = 'suelo_piedra';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { roof[K(x, y)] = 'slab_roof'; if (y <= cy && (!x || !y || x === w - 1 || y === cy)) placed[K(x, y)] = 'ashlar_wall'; }
  for (let x = 0; x < w; x += 2) placed[K(x, h - 1)] = 'stone_column';
  if (porch > 2) for (const x of [0, w - 1]) placed[K(x, h - 3)] = 'stone_column';
  delete placed[K(dx, cy)];   // (its doorway, open)
  return { placed, floor, roof };
}
// A small sanctuary (7 × 8): one nave of dressed stone, its gable to the front
export function sanctuaryBlueprint() {
  const w = 7, h = 8, placed = {}, floor = {}, roof = {};
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { floor[K(x, y)] = 'suelo_piedra'; roof[K(x, y)] = 'slab_roof'; if (!x || !y || x === w - 1 || y === h - 1) placed[K(x, y)] = 'ashlar_wall'; }
  Object.assign(placed, { [K(3, h - 1)]: 'puerta', [K(0, 3)]: 'ventana', [K(w - 1, 3)]: 'ventana', [K(0, 5)]: 'ventana', [K(w - 1, 5)]: 'ventana', [K(3, 1)]: 'mesa', [K(3, 0)]: 'ventana', [K(1, 1)]: 'lampara', [K(w - 2, 1)]: 'lampara' });
  for (const y of [4, 5]) for (const x of [1, 5]) placed[K(x, y)] = 'silla@2';
  return { placed, floor, roof };
}
// A plan turned q quarters (its south front to the east, the north, the west) about its corner, and moved to (dx, dy), as a new
// plan; `size` ([w, h]) so that the corner of what comes out is (dx, dy)
export function turnBlueprint(bp, q, dx = 0, dy = 0, [w, h] = [0, 0]) {
  const out = { placed: {}, floor: {}, roof: {} };
  q = ((q % 4) + 4) % 4;
  const T = [(x, y) => [x, y], (x, y) => [y, w - 1 - x], (x, y) => [w - 1 - x, h - 1 - y], (x, y) => [h - 1 - y, x]][q];
  for (const layer of ['placed', 'floor', 'roof']) for (const [t, id] of Object.entries(bp[layer])) {
    const [x, y] = t.split(',').map(Number), [a, b] = T(x, y), i = id.indexOf('@'), base = i < 0 ? id : id.slice(0, i), rot = i < 0 ? 0 : +id.slice(i + 1), turns = layer === 'placed' && (i >= 0 || TURNS.has(base));
    out[layer][K(a + dx, b + dy)] = turns && (rot + q) % 4 ? `${base}@${(rot + q) % 4}` : base;
  }
  return out;
}
const TURNS = new Set(['cama', 'chimenea', 'estanteria', 'mesa', 'comoda', 'maceta', 'lampara', 'barril', 'alfombra', 'silla']);

// Splits a plan by chunks: { "cx,cy": { placed, floor, roof } }, to merge it with what each chunk has
export function byChunk(bp, chunk, into = {}) {
  for (const layer of ['placed', 'floor', 'roof']) {
    for (const [t, id] of Object.entries(bp[layer])) {
      const [tx, ty] = t.split(',').map(Number), ck = `${Math.floor(tx / chunk)},${Math.floor(ty / chunk)}`;
      const c = (into[ck] ||= { placed: {}, floor: {}, roof: {} });
      c[layer][t] = id;
    }
  }
  // (a free thing's place, under 'placed:x,y': the inn's stairs)
  for (const [key, p] of Object.entries(bp.pos || {})) {
    const t = key.slice(key.indexOf(':') + 1), [tx, ty] = t.split(',').map(Number), ck = `${Math.floor(tx / chunk)},${Math.floor(ty / chunk)}`;
    ((into[ck] ||= { placed: {}, floor: {}, roof: {} }).pos ||= {})[key] = p;
  }
  return into;
}
