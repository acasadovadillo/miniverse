// The village where the game starts: a new street at the north edge of Madrigal de la Vera, a real town of the Vera (Cáceres), whose own
// houses and streets (city.js) begin just south of it. The neighbours' houses, the inn, the shops and the square of the game stand in a row
// on what was a meadow, their doors on the street to the south. The same in all worlds. Its numbers are those of its plan, round a (0, 0) of
// its own: homeat.js says where that is in the world, and sited() takes them there. x goes along the street, y down to the town.
// Everything is on the grid: the houses and the tavern are made of building pieces (walls, windows, door,
// roof, hearth), the garden fence is fence pieces, and the trees, bushes, street lamp, mailbox,
// sign, board, display case and stalls take whole tiles.
import { HX, HY, HOME_H, sited } from './homeat.js';
import { INN } from './inn.js';
import { UNDER } from './storey.js';
import { clamp } from '../util.js';
import { apagada } from '../opciones.js';
import { villageRoom } from './rooms.js';
import { FLAT, FLAT_ON, flatGroundBlueprint, flatUpperBlueprint } from './flat.js';
import { CHUNK } from './gen.js';
import { houseBlueprint, tavernBlueprint, innUpperBlueprint, bathhouseBlueprint, chapelBlueprint, lawOfficeBlueprint, clinicBlueprint, bakeryBlueprint, pharmacyBlueprint, notaryBlueprint, byChunk } from './blueprints.js';

export { HX, HY, HOME_H, sited };
export const VILLAGE_NAME = 'Madrigal de la Vera';
export const HOUSE = sited({ x0: -70, y0: -12, x1: -58, y1: -2 });      // footprint of your house (12×10 tiles)
export const HOUSE_BIG = sited({ x0: -72, y0: -14, x1: -56, y1: -2 });   // the enlarged house (16×12), with the door in the same place
export const HOUSE_FAMILY = sited({ x0: -73, y0: -15, x1: -55, y1: -1 }); // the family house (18×14), with its rooms: it takes almost all the garden
export const DOOR = sited({ x: -63.5, y: -1.5 });                     // tile in front of the door of your house
export const POND = sited({ x: 40.5, y: -33, rx: 3.6, ry: 2.8 });     // (a pool of the marsh behind the village)
export const YARD = sited({ x0: -74, y0: -16, x1: -54, y1: 1 });
const GATE = [HX - 65, HX - 63];
export const SPAWN = sited({ x: 14.5, y: 2.4 });
export const CENTER = sited({ x: 16, y: -9 });
export const NILO = sited({ x: 17.4, y: -8.8 });
// The street the village's doors give on to: where people walk along it, in front of the houses, from the inn to the notary's
export const LANE = HY + 3.6, STREET = 3.6;   // (in the world, and on the plan)
// Where the village joins the real roads (roads.js)
export const HOME_NODE = sited([15, 4.6]);
// Neighbours' houses (12×10 tiles, like yours). Dani's is a sited building (SITES.dani): it stands where its site was
// chosen (its rectangle is set by setVillage), or not yet if none was free
export const HOUSES = sited({
  rosa: { x0: -47, y0: -10, x1: -35, y1: 0, roof: 'tejado_azul', name: 'Rosa', who: 'house.who.rosa', beds: 2 },   // (and Lía's: who, the key of «Rosa and Lía», houseWho)
  bruno: { x0: 32, y0: -10, x1: 44, y1: 0, roof: 'tejado_gris', name: 'Bruno' },
  dani: { x0: 49, y0: -10, x1: 61, y1: 0, roof: 'tejado_verde', name: 'Dani', site: 'dani' },
});
// Whose a house of the village is said to be, in the language of tr (i18n.js t: this file goes in the workers too): «Rosa and
// Lía» for theirs, the name for the rest
export const houseWho = (h, tr) => (h.who ? tr(h.who) : h.name);
// Tile in front of the door of a neighbour's house (the door is at x0+6, in the bottom row)
export const doorOf = h => ({ x: h.x0 + 6.5, y: h.y1 + 0.5 });
// The village tavern (10×8), at the west end: Anselmo's, with its bar, its tables and its customers
export const TAVERN = sited({ x0: -102, y0: -8, x1: -92, y1: 0 });
export const inTavern = (x, y, m = 0) => x > TAVERN.x0 - m && x < TAVERN.x1 + m && y > TAVERN.y0 - m && y < TAVERN.y1 + m;
// The inn's bath house behind it (world/inn.js INN.annex: its walls on tiles x0 to x1, rows y0 to y1 - 1), in tiles
const BATHS = { x0: INN.annex.x0, y0: INN.annex.y0, x1: INN.annex.x1 + 1, y1: INN.annex.y1 };
const inBaths = (x, y, m = 0) => x > BATHS.x0 - m && x < BATHS.x1 + m && y > BATHS.y0 - m && y < BATHS.y1 + m;
export const STALL = sited({ x0: 20, y0: -10, x1: 22, y1: -9 });     // Rosa's stall (2×1 tiles)
export const BOARD = sited({ x: 11.5, y: -10.5 });                     // commission board
export const FOUNTAIN = sited({ x: 16.5, y: -4.5 });                  // fountain (3×3 tiles)
// The mailbox and the lamp by your gate, the square's sign, and Bruno's anvil before him at his forge
export const MAILBOX = sited({ x: -62.5, y: 1.5 }), LAMP = sited({ x: -65.5, y: 1.5 }), SIGN = sited({ x: 12.5, y: -6.5 }), ANVIL = sited({ x: 42.5, y: 2.3 });
export const DOCK = sited({ x0: 35, y0: -30, x1: 39, y1: -29 });
// The fuel pump (fuelpump.js), a fixed piece from day one, at the west end of the street, its front (rot 1: +x) to the filler cap of the
// village's 4x4 parked in its bay (pumpBay: vehicles.js seed parks it there in a new world). A player's thing on its tile wins (scenes.js addBuilt)
export const PUMP = sited({ x: -111, y: -4, rot: 1, bay: { x: -107.46, y: -6.17, a: 1.55 }, on: true });
export const pumpBay = () => (PUMP.on ? { ...PUMP.bay } : null);

// ---------- the village, built from day one (docs/planes/PLAN-pueblo-construido.md) ----------
// BASE_BOUNDS: the row of plots of the village and its side of the street. BOUNDS: the box round all its land (with the annexes: the pool
// and the mill behind it); inBounds: in the land itself (BASE_BOUNDS or an annex, not the whole box)
export const BASE_BOUNDS = Object.freeze(sited({ x0: -114, y0: -17, x1: 79, y1: 5 }));
export const BOUNDS = { ...BASE_BOUNDS };
const ANNEX = [];
// The player's plot: the free land between two houses their garden is on, that the village never takes
export const PLOT = Object.freeze(sited([{ x0: -78, y0: -17, x1: -49, y1: 1 }]).map(Object.freeze));
export const inPlot = (tx, ty) => { for (const r of PLOT) if (tx >= r.x0 && tx < r.x1 && ty >= r.y0 && ty < r.y1) return true; return false; };
// The chapel (7×11, its door in the middle of the south row) and the law office (8×9, its door in the south row): where their
// site was chosen (setVillage keeps these up to date; while one waits, its first site)
export const CHAPEL = sited({ x0: -88, y0: -11, x1: -81, y1: 0 });
export const LAW_OFFICE = sited({ x0: -34, y0: -9, x1: -26, y1: 0 });
// The surgeon's clinic (8×9, its door in the south row; blueprints.js clinicBlueprint): where its site was chosen, the same way
export const CLINIC = sited({ x0: 62, y0: -9, x1: 70, y1: 0 });
// The village bakery (8×9, its door in the south row; blueprints.js bakeryBlueprint; ?panaderia=0: none), the same way
export const BAKERY = sited({ x0: -16, y0: -9, x1: -8, y1: 0 });
// The pharmacy (pharmacy.js; ?medico=0: none) and the notary's office (notary.js; ?lots=0: none), 7×7 each, their door in the south row
export const PHARMACY = sited({ x0: -7, y0: -7, x1: 0, y1: 0 });
export const NOTARY = sited({ x0: 71, y0: -7, x1: 78, y1: 0 });
// The sited buildings, in the order their sites are chosen, and the ordered candidate sites of each (villagesites.js picks the
// first one with nothing of any player on it, once per world). A candidate: rect (what it stands on), ways (the paths it
// brings, as lines of points), nodes and edges (the neighbours' walk to it: the same node names on every candidate), annex
// (village land it adds outside BASE_BOUNDS) and front (the margin before its door, south). None touches PLOT
// (a building added later goes last: what the others chose stays the same in every world, old or new)
export const SITE_ORDER = ['chapel', 'law_office', 'dani', 'fountain', 'market_a', 'market_b', 'dock', 'clinic'];
// (the bakery, 2026-12-14: last, so the others choose as before; ?panaderia=0, never chosen)
if (!apagada('panaderia')) SITE_ORDER.push('bakery');
// (the pharmacy and the notary's office, 2026-12-15: after it, for the same reason. OFFICES: nothing of before moves for them, the
// fuel pump neither, and their lanes keep off the other buildings and the plots for sale: villagesites.js)
export const OFFICES = new Set(['pharmacy', 'notary']);
if (!apagada('medico')) SITE_ORDER.push('pharmacy');
if (!apagada('lots')) SITE_ORDER.push('notary');
// (the windmill, with the bakery's switch, and the coach stop's shelter, with the coach's: 2026-12-15, after the others)
if (!apagada('panaderia')) SITE_ORDER.push('mill');
if (!apagada('coachtrip')) SITE_ORDER.push('coach_stop');
const alone = (x, y, margin, annex = []) => ({ rect: sited({ x0: x, y0: y, x1: x + 3, y1: y + 3 }), ways: [], annex, nodes: {}, edges: [], margin, alone: true });
// (a building of the row: its rectangle, its door's column, and its door's node, joined to the street in front of it)
const inRow = (R, dx, id, more = {}) => ({ rect: { ...R }, ways: sited([[[dx, 0.5], [dx, STREET]]]), annex: [], nodes: sited({ [id]: [dx, 0.9], [`${id}_st`]: [dx, STREET], ...more.nodes }), edges: [[id, `${id}_st`], ...(more.edges || [])], margin: 0 });
export const SITES = {
  chapel: [inRow(CHAPEL, -84.5, 'chapel_door')],
  law_office: [inRow(LAW_OFFICE, -29.5, 'door_law')],
  dani: [inRow(HOUSES.dani, 55.5, 'door_dani')],
  fountain: [sited({ rect: { x0: 15, y0: -6, x1: 18, y1: -3 }, ways: [], annex: [], nodes: {}, edges: [], margin: 1 })],
  market_a: [sited({ rect: { x0: 21, y0: -6, x1: 23, y1: -5 }, ways: [], annex: [], nodes: { market_a: [22, -6.7], browse_a: [22, -4.1] }, edges: [['shop_front', 'market_a'], ['shop_front', 'browse_a']], margin: 1 })],
  market_b: [sited({ rect: { x0: 9, y0: -5, x1: 11, y1: -4 }, ways: [], annex: [], nodes: { market_b: [10, -5.7], browse_b: [10.2, -3.1] }, edges: [['board', 'market_b'], ['p29', 'browse_b']], margin: 1 })],
  dock: [sited({ rect: { x0: 35, y0: -30, x1: 39, y1: -29 }, ways: [], annex: [{ x0: 32, y0: -40, x1: 62, y1: -25 }], nodes: {}, edges: [], margin: 1 })],
  clinic: [inRow(CLINIC, 66.5, 'door_clinic')],
  // (inside, through the door, the place behind the counter: blueprints.js bakeryPlan counter; where Tomasa sells with ?rutinas=0, and
  // her shop's mark on the maps)
  bakery: [inRow(BAKERY, -11.5, 'door_bakery', { nodes: { bakery_in: [-11.4, -3.4], bakery: [-10.5, -3.55] }, edges: [['door_bakery', 'bakery_in'], ['bakery_in', 'bakery']] })],
  pharmacy: [inRow(PHARMACY, -3.5, 'door_pharmacy')],
  notary: [inRow(NOTARY, 74.5, 'door_notary')],
  // The windmill (three/mill3d.js, machines.js), behind the village by the pool; and the shelter of the coach stop (coachstop.js), on the
  // square's side of the street, its front to it (coach.js villageStop)
  mill: [alone(54, -36, 2)],
  coach_stop: [alone(25, -2, 1)],
};
// Each building's site in this world: the index of its candidate, or null while none is free (villagesites.js). Until
// the world says (the workers and the tools, a fresh world), every building on its first site
const FIRST = () => Object.fromEntries(SITE_ORDER.map(id => [id, 0]));
let sites = FIRST();
export const hasBuilding = id => Number.isInteger(sites[id]);
export const siteOf = id => (hasBuilding(id) ? SITES[id][sites[id]] : null);
export const getVillage = () => ({ sites: { ...sites } });
// Whoever wants to know that what is in the village changes (the sites or the family house): the 3D ground, which
// paints the path, computes it in another thread and has to be told
const listeners = new Set();
export function onVillageChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const changed = () => { for (const fn of listeners) fn(); };
// Is your house the family house yet? (then it takes more garden: the trees and bushes there are gone)
let family = false;
export function setFamilyHouse(on) { const was = family; family = !!on; if (was !== family) changed(); }
export const familyHouse = () => family;
const ownLot = () => (family ? HOUSE_FAMILY : HOUSE_BIG);
// The village's walk along the street, the lanes to the houses that never move, and those that come with the chosen sites (set by setVillage)
const PATH = sited([[-98, STREET], [78, STREET]]);
const BASE_SPURS = sited([
  [[-63.5, -2], [-63.5, STREET]],    // (your house)
  [[-40.5, 0.5], [-40.5, STREET]],   // (Rosa's)
  [[-96.5, 0.5], [-96.5, STREET]],   // (the tavern)
  [[38.5, 0.5], [38.5, STREET]],     // (Bruno's)
  [[15, STREET], [17, 37]],        // (the lane down to the town's own street)
]);
const SPURS = [], WAYS = [];
// The village's paths as lines of points, for the minimap
export const villagePaths = () => [PATH, ...BASE_SPURS, ...WAYS];
// Where the neighbours walk (neighbors.js): points of the village and how they join. They go in a straight line from
// one to another, almost always along the path; off it (to the stall, to the pond, to Dani's easel) they cross the
// grass, and there the shovel does not dig either (townDigWhy): so they do not walk into a hole nor over a heap. Those
// of a sited building are there only while it stands (setVillage)
const BASE_NODES = sited({
  plaza: [15.4, -9.2], board: [12.6, -9.6], stall: [20.6, -10.9], shop_front: [21.1, -7.7], pond_w: [35.8, -34.2], pond_s: [39.5, -29.4],
  // (along the street, from the inn to the notary's; road_s: where it leaves the village)
  p41: [-96.5, STREET], p37: [-55, STREET], p43: [-40.5, STREET], p34: [2, STREET], p29: [14, STREET], p46: [28, STREET], p52: [38.5, STREET], p55: [46.6, STREET], p57: [60, STREET], road_s: [78, STREET],
  back: [46.6, -21], yard_front: [-63.5, STREET],
  door_rosa: [-40.5, 0.9], door_bruno: [38.5, 1.1], forge: [42.5, 1.3], easel: [30.4, -28.6], tavern_door: [-96.5, 0.9],
});
// The street's nodes in their order from west to east, the doors' among them: each walks to the next (setVillage)
const BASE_EDGES = [['plaza', 'board'], ['plaza', 'stall'], ['plaza', 'shop_front'], ['shop_front', 'p46'], ['board', 'p29'], ['p55', 'back'], ['back', 'pond_s'], ['pond_s', 'easel'], ['back', 'easel'], ['easel', 'pond_w'],
  ['p41', 'tavern_door'], ['p43', 'door_rosa'], ['p52', 'door_bruno'], ['door_bruno', 'forge']];
export const WALK_NODES = { ...BASE_NODES };
export const WALK_EDGES = [];
// What there is of the village now: the chosen sites' rectangles (LOTS: the chapel's, the law office's and the clinic's), the market stalls
export const LOTS = {};
const MARKET = [];
const rectOf = r => ({ x0: r.x0, y0: r.y0, x1: r.x1, y1: r.y1 });
// The sites of this world ({ sites: { id: index | null } }: villagesites.js, or the workers' message). Lays out what each
// chosen site brings and tells whoever listens (the ground, the routes, the routines)
export function setVillage(v) {
  const next = FIRST();
  if (v && typeof v === 'object' && v.sites && typeof v.sites === 'object') for (const id of SITE_ORDER) { const i = v.sites[id]; next[id] = Number.isInteger(i) && SITES[id][i] ? i : null; }
  sites = next;
  SPURS.length = 0; WAYS.length = 0; ANNEX.length = 0; MARKET.length = 0;
  for (const k of Object.keys(WALK_NODES)) delete WALK_NODES[k];
  Object.assign(WALK_NODES, BASE_NODES);
  WALK_EDGES.length = 0;
  WALK_EDGES.push(...BASE_EDGES);
  for (const k of Object.keys(LOTS)) delete LOTS[k];
  Object.assign(BOUNDS, BASE_BOUNDS);
  for (const id of SITE_ORDER) {
    const c = siteOf(id);
    if (id === 'chapel' || id === 'law_office') Object.assign(id === 'chapel' ? CHAPEL : LAW_OFFICE, rectOf((c || SITES[id][0]).rect));
    if (id === 'dani') Object.assign(HOUSES.dani, rectOf((c || SITES.dani[0]).rect));
    if (id === 'clinic') Object.assign(CLINIC, rectOf((c || SITES.clinic[0]).rect));
    if (id === 'bakery') Object.assign(BAKERY, rectOf((c || SITES.bakery[0]).rect));
    if (OFFICES.has(id)) Object.assign(id === 'pharmacy' ? PHARMACY : NOTARY, rectOf((c || SITES[id][0]).rect));
    // (its walk points are there even while it waits, at its first site, so that no plan of a day finds a point missing;
    // without its edges nobody walks to them)
    Object.assign(WALK_NODES, (c || SITES[id][0]).nodes);
    if (!c) continue;
    if (id === 'chapel' || id === 'law_office' || id === 'clinic' || id === 'bakery' || OFFICES.has(id) || c.alone) LOTS[id] = { ...rectOf(c.rect), name: id };
    if (id === 'market_a' || id === 'market_b') MARKET.push([c.rect.x0, c.rect.y0, id === 'market_a' ? 'stall2' : 'stall3']);
    for (const w of c.ways) { WAYS.push(w); for (let i = 0; i + 1 < w.length; i++) SPURS.push([w[i], w[i + 1]]); }
    for (const a of c.annex) { ANNEX.push(a); BOUNDS.x0 = Math.min(BOUNDS.x0, a.x0); BOUNDS.y0 = Math.min(BOUNDS.y0, a.y0); BOUNDS.x1 = Math.max(BOUNDS.x1, a.x1); BOUNDS.y1 = Math.max(BOUNDS.y1, a.y1); }
    for (const [a, b] of c.edges) WALK_EDGES.push([a, b, id]);
  }
  // (along the street: every node on it, in order)
  const st = Object.entries(WALK_NODES).filter(([, q]) => q[1] === LANE).sort((a, b) => a[1][0] - b[1][0]);
  for (let i = 1; i < st.length; i++) WALK_EDGES.push([st[i - 1][0], st[i][0]]);
  changed();
}
setVillage(null);
export const inChapel = (x, y, m = 0) => hasBuilding('chapel') && x > CHAPEL.x0 - m && x < CHAPEL.x1 + m && y > CHAPEL.y0 - m && y < CHAPEL.y1 + m;
export const inLawOffice = (x, y, m = 0) => hasBuilding('law_office') && x > LAW_OFFICE.x0 - m && x < LAW_OFFICE.x1 + m && y > LAW_OFFICE.y0 - m && y < LAW_OFFICE.y1 + m;
export const inClinic = (x, y, m = 0) => hasBuilding('clinic') && x > CLINIC.x0 - m && x < CLINIC.x1 + m && y > CLINIC.y0 - m && y < CLINIC.y1 + m;
export const inBakery = (x, y, m = 0) => hasBuilding('bakery') && x > BAKERY.x0 - m && x < BAKERY.x1 + m && y > BAKERY.y0 - m && y < BAKERY.y1 + m;
export const inPharmacy = (x, y, m = 0) => hasBuilding('pharmacy') && x > PHARMACY.x0 - m && x < PHARMACY.x1 + m && y > PHARMACY.y0 - m && y < PHARMACY.y1 + m;
export const inNotary = (x, y, m = 0) => hasBuilding('notary') && x > NOTARY.x0 - m && x < NOTARY.x1 + m && y > NOTARY.y0 - m && y < NOTARY.y1 + m;
// A neighbour's house stands (Dani's only where its site was chosen)
export const houseStands = h => !h.site || hasBuilding(h.site);
// The square: what is around Nilo, Rosa's stall, the board and the fountain
export const PLAZA = sited({ x: 16.5, y: -7.5, rx: 5.5, ry: 4.5 });

function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
export function distToPath(x, y) {
  let d = Infinity;
  for (let i = 0; i + 1 < PATH.length; i++) d = Math.min(d, distSeg(x, y, PATH[i][0], PATH[i][1], PATH[i + 1][0], PATH[i + 1][1]));
  for (const [a, b] of BASE_SPURS) d = Math.min(d, distSeg(x, y, a[0], a[1], b[0], b[1]));
  for (const [a, b] of SPURS) d = Math.min(d, distSeg(x, y, a[0], a[1], b[0], b[1]));
  return d;
}
// Distance from a segment to a tile (0 if it crosses it): from the ends to the tile and from its corners to the segment
function segTile(ax, ay, bx, by, tx, ty) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  const clip = (p, q) => { if (Math.abs(p) < 1e-12) return q >= 0; const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } return true; };
  if (clip(-dx, ax - tx) && clip(dx, tx + 1 - ax) && clip(-dy, ay - ty) && clip(dy, ty + 1 - ay)) return 0;
  const box = (px, py) => Math.hypot(Math.max(tx - px, 0, px - tx - 1), Math.max(ty - py, 0, py - ty - 1));
  return Math.min(box(ax, ay), box(bx, by), distSeg(tx, ty, ax, ay, bx, by), distSeg(tx + 1, ty, ax, ay, bx, by), distSeg(tx, ty + 1, ax, ay, bx, by), distSeg(tx + 1, ty + 1, ax, ay, bx, by));
}
// The closest the path (with its little paths) and the neighbours' walks pass to a tile (exported: the plots for
// sale, lots.js, stand by a path but never on it)
export const pathToTile = (tx, ty) => {
  let d = Infinity;
  for (let i = 0; i + 1 < PATH.length; i++) d = Math.min(d, segTile(PATH[i][0], PATH[i][1], PATH[i + 1][0], PATH[i + 1][1], tx, ty));
  for (const [a, b] of BASE_SPURS) d = Math.min(d, segTile(a[0], a[1], b[0], b[1], tx, ty));
  for (const [a, b] of SPURS) d = Math.min(d, segTile(a[0], a[1], b[0], b[1], tx, ty));
  return d;
};
export const walkToTile = (tx, ty) => { let d = Infinity; for (const [a, b] of WALK_EDGES) if (WALK_NODES[a] && WALK_NODES[b]) d = Math.min(d, segTile(...WALK_NODES[a], ...WALK_NODES[b], tx, ty)); return d; };
// Does the tile touch an ellipse (the pond's or the square's) enlarged k times? By its centre, corners and sides
const tileInEllipse = (tx, ty, E, k) => { for (let j = 0; j <= 2; j++) for (let i = 0; i <= 2; i++) if (Math.hypot((tx + i / 2 - E.x) / E.rx, (ty + j / 2 - E.y) / E.ry) < k) return true; return false; };
const inRect = (tx, ty, r, m = 0, front = m) => tx >= r.x0 - m && tx < r.x1 + m && ty >= r.y0 - m && ty < r.y1 + front;
// Where the shovel does not dig in the village and why ('' if it can: scenes.js, digWhy). The answer is a key of the
// language files (this file goes in the workers too), with '|name' when it needs one. What is the neighbours' is respected:
// their houses and their garden (two tiles around and three in front, where one comes in), the path and the square (if the
// path brushes it, the tile is theirs), the neighbours' walks, the pond and the pier, the hermitage, the guard post and the
// market. Your house and what you have built are checked apart (they need the world); your garden, your plot and the free
// grass, yes
export function townDigWhy(tx, ty) {
  for (const h of Object.values(HOUSES)) if (houseStands(h) && inRect(tx, ty, h)) return `why.dig.house|${h.name}`;
  if (inRect(tx, ty, TAVERN) || inRect(tx, ty, BATHS)) return 'why.dig.tavern';
  for (const id in LOTS) if (inRect(tx, ty, LOTS[id], 0, 1)) return `why.dig.${id}`;
  if (tileInEllipse(tx, ty, POND, 1.3)) return 'why.dig.pond';
  if (hasBuilding('dock') && inRect(tx, ty, DOCK, 1)) return 'why.dig.dock';
  if (pathToTile(tx, ty) < 1.05) return 'why.dig.path';
  if (tileInEllipse(tx, ty, PLAZA, 1)) return 'why.dig.plaza';
  if (MARKET.some(([x, y]) => inRect(tx, ty, { x0: x, y0: y, x1: x + 2, y1: y + 1 }, 1))) return 'why.dig.market';
  if (walkToTile(tx, ty) < 0.75) return 'why.dig.walk';
  for (const h of Object.values(HOUSES)) if (houseStands(h) && inRect(tx, ty, h, 2, 3)) return `why.dig.garden|${h.name}`;
  if (inRect(tx, ty, TAVERN, 2, 3) || inRect(tx, ty, BATHS, 2, 0)) return 'why.dig.tavern_yard';
  return '';
}
// Is this tile village land (what the maps tint and build mode shows: where the village says no)? Tiles of the player's plot
// and of their own lot never are
export const villageLand = (tx, ty) => inBounds(tx + 0.5, ty + 0.5) && !inPlot(tx, ty) && !!townDigWhy(tx, ty);
const inHouse = (x, y, m = 0) => inTavern(x, y, m) || inBaths(x, y, m) || inChapel(x, y, m) || inLawOffice(x, y, m) || inClinic(x, y, m) || inBakery(x, y, m) || inPharmacy(x, y, m) || inNotary(x, y, m) || Object.values(HOUSES).some(h => houseStands(h) && x > h.x0 - m && x < h.x1 + m && y > h.y0 - m && y < h.y1 + m);
// Is it inside the lot of your house (that of the enlarged house)? One can build there even though it is village land
// The tile is of the lot of the player's house in the village, or of its eaves (the village keeps it: wear.js)
export const onOwnLot = (tx, ty) => { const H = ownLot(); return tx >= H.x0 - 1 && tx <= H.x1 && ty >= H.y0 - 1 && ty <= H.y1; };
export const inOwnHouse = (x, y) => { const H = ownLot(); return x > H.x0 && x < H.x1 && y > H.y0 && y < H.y1; };
export const pondDist = (x, y) => Math.hypot((x - POND.x) / POND.rx, (y - POND.y) / POND.ry);
export const inYard = (x, y, m = 0) => x > YARD.x0 - m && x < YARD.x1 + m && y > YARD.y0 - m && y < YARD.y1 + m;
// Metres from (x, y) to the village's flat land (the row of plots with its street, the pool behind it, and the lane down to the town): 0 in it
const POOL = sited({ x0: 32, y0: -40, x1: 62, y1: -25 }), DOWN = sited({ x0: 12, y0: 5, x1: 21, y1: 33 }), toBox = (x, y, R) => Math.hypot(Math.max(R.x0 - x, 0, x - R.x1), Math.max(R.y0 - y, 0, y - R.y1));
export const homeDist = (x, y) => Math.min(toBox(x, y, BASE_BOUNDS), toBox(x, y, POOL), toBox(x, y, DOWN));
export const inBounds = (x, y) => {
  if (x > BASE_BOUNDS.x0 && x < BASE_BOUNDS.x1 && y > BASE_BOUNDS.y0 && y < BASE_BOUNDS.y1) return true;
  if (x > DOWN.x0 && x < DOWN.x1 && y >= DOWN.y0 && y < DOWN.y1) return true;
  for (let i = 0; i < ANNEX.length; i++) { const r = ANNEX[i]; if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) return true; }
  return false;
};
// Inside a village house or the tavern? (there anything can be removed and placed)
export const inVillageHouse = (x, y) => inHouse(x, y);
export const isGrass = (x, y) => !inBounds(x, y) || (pondDist(x, y) > 1.25 && distToPath(x, y) > 1.05 && !(x > ownLot().x0 - 0.5 && x < ownLot().x1 + 0.5 && y > ownLot().y0 - 0.5 && y < ownLot().y1 + 0.5) && !inHouse(x, y, 0.5));

// Must this tile stay free of trees and rocks?
export function keepClear(x, y) {
  if (!inBounds(x, y)) return false;
  return distToPath(x, y) < 2.4 || inYard(x, y, 1.5) || pondDist(x, y) < 1.6 || Math.hypot(x - SPAWN.x, y - SPAWN.y) < 3 ||
    [...Object.values(HOUSES).filter(houseStands), TAVERN].some(h => x > h.x0 - 2 && x < h.x1 + 2 && y > h.y0 - 2 && y < h.y1 + 3) || inBaths(x, y, 2) ||
    // (the chosen sites)
    Object.values(LOTS).some(h => x > h.x0 - 1.5 && x < h.x1 + 1.5 && y > h.y0 - 1.5 && y < h.y1 + 2.5) ||
    Math.hypot(x - FOUNTAIN.x, y - FOUNTAIN.y) < 2.5 || (x > PLAZA.x - 9 && x < PLAZA.x + 9 && y > HY - 16 && y < HY);
}
// Nor trees, bushes or loose rocks of the land's own anywhere on the village's flat land, and a little round it: it is a street, not a wood
// (its garden's are its own: gardenBushes, buildVillage)
export const keepWild = (x, y) => homeDist(x, y) < 3 || keepClear(x, y);
// Clearing around the village: 0 at the centre, 1 far away
// The bushes of the village garden (except those that fall where your house goes)
const GARDEN_BUSHES = sited([[-68, -1], [-60, -1], [-73, -3], [-56, -6], [4, -14], [28, -13], [3, -3]]);
export function gardenBushes() { const lot = ownLot(); return GARDEN_BUSHES.filter(([tx, ty]) => !(tx >= lot.x0 && tx < lot.x1 && ty >= lot.y0 && ty < lot.y1)); }
export const clearing = (x, y) => clamp((Math.hypot(x - CENTER.x, y - CENTER.y) - 10) / 6, 0, 1);

// Objects and collisions of the village, plus what is built and fixed (built: pieces per chunk)
export function buildVillage() {
  const objects = [], colliders = [];
  const add = (x, y, extra) => objects.push({ x, y, ...extra });
  // Fixed pieces of the village, per tile (the neighbours' houses and the garden fence)
  const fixed = { placed: {}, floor: {}, roof: {}, pos: {} };

  // Trees and bushes of the garden, each on its tile
  const lot = ownLot(), onLot = (tx, ty) => tx >= lot.x0 && tx < lot.x1 && ty >= lot.y0 && ty < lot.y1;
  for (const [tx, ty, kind] of sited([[-73, -7, 'fruit'], [-56, -11, 'oak'], [4, -10, 'oak'], [27, -14, 'oak']])) {
    if (onLot(tx, ty)) continue;
    const x = tx + 0.5, y = ty + 0.5;
    add(x, y, { nature: kind });
    colliders.push({ x, y, r: 0.35 });
  }
  // (the garden bushes are placed by the world, like the others, so they can be mown: gen.js, gardenBushes)

  // Garden fence: fence pieces in the ring of garden tiles, with a gap for the path
  for (let x = YARD.x0; x < YARD.x1; x++) for (let y = YARD.y0; y < YARD.y1; y++) {
    const edge = x === YARD.x0 || x === YARD.x1 - 1 || y === YARD.y0 || y === YARD.y1 - 1;
    if (!edge || (y === YARD.y1 - 1 && x >= GATE[0] && x < GATE[1])) continue;
    fixed.placed[`${x},${y}`] = 'valla';
  }

  // Houses of the neighbours: plans of pieces (half-timbered walls, windows, door, roof and furniture)
  for (const [id, h] of Object.entries(HOUSES)) {
    if (!houseStands(h)) continue;
    const bp = houseBlueprint({ x0: h.x0, y0: h.y0, roof: h.roof, furnish: 'npc', beds: h.beds });
    { const R = villageRoom(id, h.x0, h.y0); for (const k in R) bp.placed[k] ||= R[k]; }   // (their stove, their wardrobe and what is theirs: world/rooms.js)
    if (FLAT_ON && id === FLAT.house) { flatGroundBlueprint(bp); Object.assign(fixed.pos ||= {}, bp.pos); }   // (the flat upstairs: world/flat.js)
    for (const layer of ['placed', 'floor', 'roof']) Object.assign(fixed[layer], bp[layer]);
  }

  // The tavern
  const ws = tavernBlueprint({ x0: TAVERN.x0, y0: TAVERN.y0 });
  for (const layer of ['placed', 'floor', 'roof', 'pos']) Object.assign(fixed[layer], ws[layer]);
  const bh = bathhouseBlueprint(INN.annex);   // (the inn's bath house, behind it: world/inn.js)
  for (const layer of ['placed', 'floor', 'roof']) Object.assign(fixed[layer], bh[layer]);

  if (hasBuilding('law_office')) { const lo = lawOfficeBlueprint(LAW_OFFICE); for (const layer of ['placed', 'floor', 'roof']) Object.assign(fixed[layer], lo[layer]); }
  if (hasBuilding('chapel')) { const ch = chapelBlueprint(CHAPEL); for (const layer of ['placed', 'floor', 'roof']) Object.assign(fixed[layer], ch[layer]); }
  if (hasBuilding('clinic')) { const cl = clinicBlueprint(CLINIC); for (const layer of ['placed', 'floor', 'roof']) Object.assign(fixed[layer], cl[layer]); }
  if (hasBuilding('bakery')) { const bk = bakeryBlueprint(BAKERY); for (const layer of ['placed', 'floor', 'roof']) Object.assign(fixed[layer], bk[layer]); }

  if (hasBuilding('pharmacy')) { const ph = pharmacyBlueprint(PHARMACY); for (const layer of ['placed', 'floor', 'roof']) Object.assign(fixed[layer], ph[layer]); }
  if (hasBuilding('notary')) { const no = notaryBlueprint(NOTARY); for (const layer of ['placed', 'floor', 'roof']) Object.assign(fixed[layer], no[layer]); }
  // The windmill, its sails to the village (north), and the coach stop's shelter, its front to the street (south)
  for (const [id, raw] of [['mill', 'windmill@2'], ['coach_stop', 'coach_shelter@0']]) { const R = siteOf(id)?.rect; if (R) fixed.placed[`${R.x0 + 1},${R.y0 + 1}`] = raw; }

  // Rosa's stall, commission board, the fountain, the market and the pier (all on whole tiles; fx, fy: the footprint of
  // what takes more than one)
  add(STALL.x0, STALL.y0, { fx: [STALL.x0, STALL.x1], fy: [STALL.y0, STALL.y1], model: 'stall' });
  colliders.push({ x0: STALL.x0, y0: STALL.y0, x1: STALL.x1, y1: STALL.y1 });
  add(BOARD.x, BOARD.y, { model: 'board' }); colliders.push({ x: BOARD.x, y: BOARD.y, r: 0.3 });
  if (hasBuilding('fountain')) {
    add(FOUNTAIN.x, FOUNTAIN.y, { fx: [FOUNTAIN.x - 1.5, FOUNTAIN.x + 1.5], fy: [FOUNTAIN.y - 1.5, FOUNTAIN.y + 1.5], model: 'fountain' });
    colliders.push({ x: FOUNTAIN.x, y: FOUNTAIN.y, r: 1.05 });
  }
  {
    for (const [x, y, k] of MARKET) {
      add(x, y, { fx: [x, x + 2], fy: [y, y + 1], model: k });
      colliders.push({ x0: x, y0: y, x1: x + 2, y1: y + 1 });
    }
  }
  if (hasBuilding('dock')) add(DOCK.x0, DOCK.y0, { fx: [DOCK.x0, DOCK.x1], fy: [DOCK.y0, DOCK.y1], model: 'dock' });

  // Mailbox, street lamp and sign, each on its tile
  for (const [x, y, model, r] of [[MAILBOX.x, MAILBOX.y, 'mailbox', 0.25], [LAMP.x, LAMP.y, 'lamp', 0.2], [SIGN.x, SIGN.y, 'sign', 0.25]]) { add(x, y, { model }); colliders.push({ x, y, r }); }
  add(TAVERN.x0 + 3.5, TAVERN.y1 + 0.6, { model: 'sign' }); colliders.push({ x: TAVERN.x0 + 3.5, y: TAVERN.y1 + 0.6, r: 0.25, zmax: UNDER });   // (the tavern's sign: under the inn's balcony)
  if (hasBuilding('law_office')) { const sx = LAW_OFFICE.x0 + 6.6, sy = LAW_OFFICE.y1 + 0.7; add(sx, sy, { model: 'sign' }); colliders.push({ x: sx, y: sy, r: 0.25 }); }   // (and the law office's, by its door)
  if (hasBuilding('clinic')) { const sx = CLINIC.x0 + 6.6, sy = CLINIC.y1 + 0.7; add(sx, sy, { model: 'sign' }); colliders.push({ x: sx, y: sy, r: 0.25 }); }   // (and the surgeon's plate, by his)
  if (hasBuilding('bakery')) { const sx = BAKERY.x0 + 6.6, sy = BAKERY.y1 + 0.7; add(sx, sy, { model: 'sign' }); colliders.push({ x: sx, y: sy, r: 0.25 }); }   // (and the bakery's sign, by its door)
  for (const [id, R] of [['pharmacy', PHARMACY], ['notary', NOTARY]]) if (hasBuilding(id)) { const sx = R.x0 + 5.6, sy = R.y1 + 0.7; add(sx, sy, { model: 'sign' }); colliders.push({ x: sx, y: sy, r: 0.25 }); }   // (the pharmacy's and the notary's)
  // (the petrol station's pump, fuelpump.js; with ?gasolinera on, under its canopy: the petrol station anyone can build too)
  if (PUMP.on && !fixed.placed[`${PUMP.x},${PUMP.y}`]) fixed.placed[`${PUMP.x},${PUMP.y}`] = `${apagada('gasolinera') ? 'fuel_pump' : 'fuel_station'}@${PUMP.rot}`;
  add(ANVIL.x, ANVIL.y, { model: 'anvil' }); colliders.push({ x: ANVIL.x, y: ANVIL.y, r: 0.32 });   // (Bruno's anvil, beside his forge: the strongbox's lock is broken on it, missions/strongbox.js ANVIL)

  // Pond (the view puts the shore and the water lilies). pond: only animals, mobs and children go round it; the player
  // wades or swims through it (entities.js), as in any other water
  colliders.push({ x: POND.x, y: POND.y, rx: POND.rx * 0.98, ry: POND.ry * 0.98, pond: true });
  // (the storeys: what stands up on the upper floors, the inn's; scenes.js makeUpper)
  const up = innUpperBlueprint({ x0: TAVERN.x0, y0: TAVERN.y0 });
  if (FLAT_ON && houseStands(HOUSES[FLAT.house])) { const h = HOUSES[FLAT.house], f = flatUpperBlueprint({ x0: h.x0, y0: h.y0, roof: h.roof }); Object.assign(up.placed, f.placed); Object.assign(up.roof, f.roof); }
  const upBuilt = byChunk({ floor: {}, ...up }, CHUNK);
  return { objects, colliders, built: byChunk(fixed, CHUNK), upBuilt };
}
