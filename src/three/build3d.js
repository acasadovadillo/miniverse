// Building pieces in 3D, tile by tile, as in the game: floors, walls (of wood, of
// stone, half-timbered, with a window, with shutters or with a picture) that join those beside them, doors
// that open and close, fences and low walls, and the roofs by regions (all the roof surface joined),
// hipped with the shape that comes from the distance to the eave, with eave, edge and a chimney over the hearth.
//
// The walls run through the centre of their tile, 24 cm thick. For each stretch it is known which side faces the house
// (the one with a floor, or if not, a roof): there it is plaster with a skirting board; outside, of the wall's
// material, with a stone plinth and, in the half-timbered ones, posts, beams and braces. Each stretch goes in the group
// of its outer side (n, s, e, or w), so the walls blocking the view can be removed when the player is inside.
import * as THREE from 'three';
import { Builder, mat, sameClamp, grainShift } from './geo.js';
import { plaster, planks, roofTiles, stone, wood, siding, flagstone, gravel, thatch, artwork } from './textures.js';
import { PIECES, parsePlaced, fenceReach, fenceJoins, fenceRailJoins, gatePair, POST_HALF, pipeSides, PIPE, PIPE_SIDES, isWindow } from '../pieces.js';
import { front } from '../art/stations.js';
import { PAL } from '../arte.js';
import { roofShape, roofPitch, SLAB, ROOF_CAP, ROOF_LOOK, WALL_TOP } from '../world/roof.js';
import { injectContact, contactKey } from './contact3d.js';
import { LOOK, INSIDE } from './wear3d.js';
import { placeMat, weathered } from './places3d.js';
import { barsTile, cellDoorTile, cellDoorLeaf } from './law3d.js';   // (a cycle, read only inside functions)
import { cityOpening, archTop, balconyTile, panelLeaf, tilesMaterial, TILE_M } from './citypieces3d.js';   // (another)
import { paneMaterial, ironMaterial, glassWall, glassDoorway, glassLeaf, GlassRoof, isGlass } from './glass3d.js';
import { UP_H, UP_SLAB, RAIL_H } from '../world/storey.js';
import { puddleFloor } from './terrain.js';
import { apagada } from '../opciones.js';
import { SURF_ON } from './surface3d.js';

// The puddles (src/puddles.js, switch ?charcos=0): a gravel path out in the open ('camino' with no roof over it: the villages'
// streets and plots) shows them as the open ground does, with its own material, floor_camino_wet; with the switch off, none
const PUDDLES = !apagada('charcos');

// Plank doors and shutters painted with one of five mineral colours per house, lintel and sill on the
// windows, cornice, ashlar or plank corners and cover strips on the walls, and gabled roofs (see roof.js)
const PAINTS = Object.values(PAL.pintura);
// A house's paint (by its region: always the same), as a material key: paint0 … paint4
export function paintKey(region) { let h = 7; for (const ch of String(region || '')) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0; return 'paint' + ((h >>> 0) % PAINTS.length); }

export const WALL_H = WALL_TOP;
export const T = 0.12;
export const PLINTH = 0.42;
const ARCH = 0.42;   // (half the width of an arch one walks through)
const WIN = { half: 0.3, y0: 1.0, y1: 1.95 };
export const DOOR = { half: 0.42, y1: 2.05 };
// The door frame: 7 cm wide, and standing 8 cm out of a face with a stone plinth, 3 cm beyond it (5 cm). Flush with it, the
// stones and the jamb shared a face and flickered over each other, so the frame looked cut; the plinth and the skirting stop
// at it. On a face with no plinth (inside, where the skirting is 2 cm) it keeps 5 cm (bare): the leaf opens to that side
// and, at 1.95 rad, its hinge edge swings back over the jamb, which a deeper one would cut into
export const JAMB = { w: 0.07, out: 0.08, bare: 0.05 };
const BEAM = { post: 0.04, rail: 0.034, brace: 0.028 };
export const ROOF = ROOF_LOOK;   // (world/roof.js: what is climbed goes by it too)
// Colours from the sober palette: lime, worn stone and wood, clay tile, slate and dark glass (those over
// a light texture tint it: the material's colour). The roofs, by their id (red is the clay tile)
export const ROOF_COLORS = { tejado_rojo: '#7a5544', tejado_azul: '#44505c', tejado_gris: '#525558', tejado_verde: '#4c6250' };
const C = { thatch: '#c9bea8', slab: '#b9b3a6', plaster: '#d4d1c8', stone: '#8a857a', wallStone: '#948e82', siding: '#c9c2b6', timber: '#5f4e3e', frame: '#4f4438', shutter: '#3f7f5a', door: '#7d5e46',
  glass: '#5a6870', box: '#76604a', soil: '#4f4538', leaves: '#55663f', planks: '#d2c6b6', flag: '#d6d2c8', fence: '#857058', fenceStone: '#857f75', soffit: '#b8ab98' };

// Base materials (a house's walls clone them so they can fade)
let BASE;
export function baseMaterials() {
  if (BASE) return BASE;
  const roofs = {};
  for (const [id, c] of Object.entries(ROOF_COLORS)) roofs[id] = mat({ map: roofTiles(c, id === 'tejado_azul' || id === 'tejado_gris' ? 'pizarra' : 'teja'), roughness: 0.88 });
  roofs.tejado_paja = weathered(mat({ map: thatch(), roughness: 1, color: C.thatch }));
  roofs[SLAB] = mat({ map: flagstone(), roughness: 0.92, color: C.slab });
  BASE = {
    plaster: mat({ map: plaster(), color: C.plaster }), stone: mat({ map: stone(C.stone) }), wallStone: mat({ map: stone(C.wallStone) }), siding: mat({ map: siding(), color: C.siding }),
    timber: mat({ map: wood(C.timber), roughness: 0.8 }), frame: mat({ map: wood(C.frame), roughness: 0.7 }), shutter: mat({ map: wood(C.shutter) }), door: mat({ map: wood(C.door) }),
    glass: new THREE.MeshStandardMaterial({ color: PAL.detalle.cristal, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.4, depthWrite: false, emissive: '#ffb050', emissiveIntensity: 0 }),
    pane: paneMaterial(), paneIron: ironMaterial(),   // (the greenhouse's and the cloches': glass3d.js)
    box: mat({ color: C.box }), soil: mat({ color: C.soil }), leaves: mat({ color: C.leaves, flatShading: true }), bloom: mat({ roughness: 0.6 }),
    painting: mat({ map: artwork('valle') }), floor_madera: mat({ map: planks(), roughness: 0.6, color: C.planks }), floor_piedra: mat({ map: flagstone(), roughness: 0.85, color: C.flag }), floor_camino: mat({ map: gravel(), roughness: 1, color: C.flag }),
    fence: mat({ map: wood(C.fence) }), fenceStone: mat({ map: stone(C.fenceStone) }), roofs, roofEdge: mat({ map: wood(C.frame) }), soffit: mat({ map: planks(), color: C.soffit }),
    iron: mat({ color: PAL.detalle.hierro, metalness: 0.5, roughness: 0.55 }),
  };
  PAINTS.forEach((c, i) => { BASE['paint' + i] = mat({ map: wood(c), roughness: 0.85 }); });
  // The house floors, with the world's contact shadow (contact3d.js): the foot of the walls, the corners and what is
  // under the furniture settle, without one triangle more. Only in the game's renderer (the icons and the preview
  // have their own, and there is nothing to read there). All three with the same key: the code added is the same, so
  // they share a program (one to compile, not three); each material keeps its uniforms, because Three calls
  // onBeforeCompile for each one. And with a key of its own, so as not to share it with the materials without it. (if any
  // clips its photo, all three with the clipping: otherwise, the one that clips would have another program; see geo.js,
  // sameClamp)
  BASE.floor_tiles = tilesMaterial();
  sameClamp([BASE.floor_madera, BASE.floor_piedra, BASE.floor_camino, BASE.floor_tiles]);
  for (const key of ['floor_madera', 'floor_piedra', 'floor_camino', 'floor_tiles']) {
    const m = BASE[key];
    m.onBeforeCompile = (sh, r) => injectContact(sh, r, 'frag');
    m.customProgramCacheKey = () => contactKey('suelo-casa');
  }
  // (the gravel out in the open, with the puddles too: a twin of floor_camino, with its own program; see PUDDLES)
  if (PUDDLES) {
    const m = BASE.floor_camino_wet = BASE.floor_camino.clone();
    m.onBeforeCompile = (sh, r) => { injectContact(sh, r, 'frag'); puddleFloor(sh); };
    m.customProgramCacheKey = () => contactKey('suelo-casa-charcos');
  }
  return BASE;
}
const FLOWER = new THREE.IcosahedronGeometry(1, 0), BLOOMS = ['#ff6a8a', '#ffe04a', '#ffffff', '#ff9ab8', '#b48aff'];

// ---------- muros ----------
const isWall = p => p?.kind === 'wall' || p?.kind === 'door';
// Going out from a wall this way, does the roof end in the open within a few tiles, with no wall on the way?
const PORCH = 4;
function porch(scene, tx, ty, dx, dy) {
  for (let i = 1; i <= PORCH; i++) {
    const x = tx + dx * i, y = ty + dy * i;
    if (isWall(scene.pieceAt(x, y))) return false;
    if (!scene.roofAt(x, y)) return i > 1;
  }
  return false;
}
// The outer side of a wall stretch in tile (tx, ty) that runs along x (X) or along y: n, s, e, w; 'in'
// if there is house on both sides (partition) and 'free' if on neither (a loose wall)
export function outward(scene, tx, ty, X) {
  const inside = (x, y) => !!scene.at('floor', x, y) || (scene.roofAt(x, y) && !isWall(scene.pieceAt(x, y)));
  const a = X ? inside(tx, ty - 1) : inside(tx - 1, ty), b = X ? inside(tx, ty + 1) : inside(tx + 1, ty);
  if (a && b) {
    // (a porch against the house: both sides have a roof, but one of them is open. The wall is the house's, seen from the porch)
    const pa = X ? porch(scene, tx, ty, 0, -1) : porch(scene, tx, ty, -1, 0), pb = X ? porch(scene, tx, ty, 0, 1) : porch(scene, tx, ty, 1, 0);
    return pa === pb ? 'in' : X ? (pa ? 'n' : 's') : (pa ? 'w' : 'e');
  }
  if (!a && !b) return 'free';
  return X ? (a ? 's' : 'n') : (a ? 'e' : 'w');
}
// Joins with the neighbours: 1 +x, 2 -x, 4 +y, 8 -y
export const wallMask = (scene, tx, ty) => (isWall(scene.pieceAt(tx + 1, ty)) ? 1 : 0) | (isWall(scene.pieceAt(tx - 1, ty)) ? 2 : 0) | (isWall(scene.pieceAt(tx, ty + 1)) ? 4 : 0) | (isWall(scene.pieceAt(tx, ty - 1)) ? 8 : 0);
// (dressed stone, ashlar_wall, is stone inside too; a limewashed wall has neither timbers nor quoins)
const EXTERIOR = { muro_madera: 'siding', muro_piedra: 'wallStone', bell_gable: 'wallStone', ashlar_wall: 'ashlarW', limewash_wall: 'limewash', brick_wall: 'brickFace' };   // the others are plaster with timber framing
const TRIM = { muro_piedra: 'stone', ashlar_wall: 'ashlarV', limewash_wall: 'limewash', brick_wall: 'ashlarV' }, PLINTHS = { ashlar_wall: 'ashlarD' };   // (the cornice and the quoins; the plinth)
const INNER = { ashlar_wall: 'ashlarW' };   // (the others, plaster)
const framed = id => !EXTERIOR[id];
// A wall's outside, painted (extras.wall, a hex: world3d.js from the tile's paint, src/paint.js): plaster and limewash take
// the colour as 'wallp:<hex>', siding as 'sidep:<hex>', both over their own texture (tints.js); stone never. The inside stays
const paintedExt = (ext, extras) => !extras?.wall ? ext : ext === 'plaster' || ext === 'limewash' ? 'wallp:' + extras.wall : ext === 'siding' ? 'sidep:' + extras.wall : ext;

// (the side of a wall that gives on to the house, worn, shows it less: wear3d.js)
const inside = (B, yes) => { if (yes && B.wearNow) B.wearNow *= INSIDE; return B; };
// emit(materialKey, side) → Builder to add that part to
// The openings of a city's walls (citypieces3d.js cityOpening). joins: another shop window to that side, one long pane of both
const CITY_HOLES = { shop: { half: 0.5, y0: 0.45, y1: 2.35 }, french: { half: 0.36, y0: 0, y1: 2.2 }, rose: { half: 0.44, y0: 1.02, y1: 1.9 } };
function cityHole(scene, tx, ty, city, X) {
  const same = s => city === 'shop' && scene.pieceAt(X ? tx + s : tx, X ? ty : ty + s)?.window === 'shop';
  return { ...CITY_HOLES[city], city, joins: [same(-1), same(1)] };
}
export function wallTile(scene, tx, ty, id, emit, extras) {
  if (PIECES[id]?.bars) return barsTile(scene, tx, ty, emit);   // (law3d.js)
  if (isGlass(id)) return glassWall(emit, tx, ty, wallMask(scene, tx, ty), WALL_H);
  const mask = wallMask(scene, tx, ty), cx = tx + 0.5, cz = ty + 0.5;
  const xArms = [mask & 1 ? 1 : 0, mask & 2 ? -1 : 0].filter(Boolean), zArms = [mask & 4 ? 1 : 0, mask & 8 ? -1 : 0].filter(Boolean);
  // No neighbours: a whole stretch along x. Straight: a whole stretch, with its opening if it is a window
  const straightX = !zArms.length, straightZ = !xArms.length && zArms.length;
  const window = id.startsWith('ventana') && (straightX || straightZ) ? { half: WIN.half, y0: WIN.y0, y1: WIN.y1, shutters: id === 'ventana_contraventanas', closed: !!scene.doorClosed?.(tx, ty) } : (straightX || straightZ) && PIECES[id]?.window ? cityHole(scene, tx, ty, PIECES[id].window, !!straightX) : null;
  if (straightX || straightZ) {
    const X = !!straightX, side = outward(scene, tx, ty, X), c = X ? cz : cx, u0 = X ? tx : ty;
    const ends = X ? [!(mask & 2), !(mask & 1)] : [!(mask & 8), !(mask & 4)];
    // (a window in a plank or stone wall belongs to that wall, not to plaster: the first that is not a window on the
    // sides)
    const fam = window ? familyOf(scene, tx, ty, X) || (window.city ? 'limewash_wall' : id) : id;
    run(emit, extras, { id: fam, X, c, side, a: u0, b: u0 + 1, holes: window ? [{ u: u0 + 0.5, ...window }] : [], ends, painting: id === 'muro_cuadro' ? u0 + 0.5 : null, tile: [tx, ty] });
    return;
  }
  const sideX = outward(scene, tx, ty, true), sideZ = outward(scene, tx, ty, false);
  // T junction (a partition that reaches a wall): the wall goes on whole, with its beams, its braces and its plinth, and the
  // partition leaves it
  if (xArms.length + zArms.length === 3) {
    const X = xArms.length === 2, s = X ? zArms[0] : xArms[0], mid = X ? cz : cx, u0 = X ? ty : tx;
    // (the wall's side: the partition's tile belongs to the house if it has a roof or a floor, even if it is a wall itself; and the
    // partition, inside)
    const room = (x, y) => !!scene.roofAt(x, y) || !!scene.at('floor', x, y), arm = X ? room(tx, ty + s) : room(tx + s, ty), far = X ? room(tx, ty - s) : room(tx - s, ty);
    const out = X ? (s > 0 ? 'n' : 's') : (s > 0 ? 'w' : 'e'), side = arm && far ? 'in' : arm ? out : far ? (X ? (s > 0 ? 's' : 'n') : (s > 0 ? 'e' : 'w')) : 'free';
    run(emit, extras, { id, X, c: X ? cz : cx, side, a: X ? tx : ty, b: (X ? tx : ty) + 1, holes: [], ends: [false, false], tile: [tx, ty] });
    run(emit, extras, { id, X: !X, c: X ? cx : cz, side: arm ? 'in' : X ? sideZ : sideX, a: s > 0 ? mid + T : u0, b: s > 0 ? u0 + 1 : mid - T, holes: [], ends: [s > 0, s < 0], tile: [tx, ty], half: true });
    return;
  }
  // Corner or crossing: a post in the centre and an arm toward each neighbour
  for (const s of xArms) run(emit, extras, { id, X: true, c: cz, side: sideX, a: s > 0 ? cx + T : tx, b: s > 0 ? tx + 1 : cx - T, holes: [], ends: [false, false], tile: [tx, ty], half: true });
  for (const s of zArms) run(emit, extras, { id, X: false, c: cx, side: sideZ, a: s > 0 ? cz + T : ty, b: s > 0 ? ty + 1 : cz - T, holes: [], ends: [false, false], tile: [tx, ty], half: true });
  // The centre, with what goes on each side depending on whether it faces outside or inside
  const side = sideZ !== 'in' && sideZ !== 'free' ? sideZ : sideX;
  const ext = EXTERIOR[id] || 'plaster', ins = INNER[id] || 'plaster', faceIn = dir => {
    const outX = sideX === 'n' ? -1 : sideX === 's' ? 1 : 0, outZ = sideZ === 'w' ? -1 : sideZ === 'e' ? 1 : 0;
    if (dir === 'pz' || dir === 'nz') return !((dir === 'pz' ? 1 : -1) === outX || sideX === 'free');
    return !((dir === 'px' ? 1 : -1) === outZ || sideZ === 'free');
  };
  const extP = paintedExt(ext, extras);   // (only the faces: the skirting below asks for the bare material)
  for (const f of ['px', 'nx', 'pz', 'nz']) inside(emit(faceIn(f) ? ins : extP, side), faceIn(f)).box(cx - T, 0, cz - T, cx + T, WALL_H, cz + T, { skip: ['px', 'nx', 'py', 'ny', 'pz', 'nz'].filter(k => k !== f).join(' ') });
  emit('frame', side).box(cx - T, WALL_H - 0.02, cz - T, cx + T, WALL_H, cz + T, { skip: 'ny px nx pz nz' });
  // A skirting board on the post's faces that face the house with no arm in front: the smooth side of a T wall
  // (otherwise it is cut off) and, in a projecting corner, both (the one along x covers the corner)
  const open = { px: !(mask & 1), nx: !(mask & 2), pz: !(mask & 4), nz: !(mask & 8) }, R = 0.02;
  const skirt = f => open[f] && (faceIn(f) ? ins : ext) === 'plaster', sk = emit('frame', side);
  for (const [f, z0, z1] of [['pz', cz + T, cz + T + R], ['nz', cz - T - R, cz - T]]) if (skirt(f)) sk.box(cx - T - (skirt('nx') ? R : 0), 0, z0, cx + T + (skirt('px') ? R : 0), 0.12, z1);
  for (const [f, x0, x1] of [['px', cx + T, cx + T + R], ['nx', cx - T - R, cx - T]]) if (skirt(f)) sk.box(x0, 0, cz - T, x1, 0.12, cz + T);
  // Corner post and plinth outside, at the outer corner of an L wall
  if (xArms.length === 1 && zArms.length === 1 && sideX !== 'in' && sideZ !== 'in') {
    const ox = -xArms[0], oz = -zArms[0];   // the outer corner lies where the arms do not go
    const xr = ox > 0 ? [cx - T, cx + T + 0.05] : [cx - T - 0.05, cx + T], zr = oz > 0 ? [cz - T, cz + T + 0.05] : [cz - T - 0.05, cz + T];
    if (!extras?.upper) emit(PLINTHS[id] || 'stone', side).box(xr[0], 0, zr[0], xr[1], PLINTH, zr[1]);   // (up on an upper floor, no plinth: world3d.js upperObject)
    if (!framed(id) && id !== 'limewash_wall') {
      // Ashlar quoins (blocks that alternate the long side, one on each face) or, in the plank ones, corner boards
      const masonry = !!TRIM[id], B = emit(TRIM[id] || 'timber', side), P2 = masonry ? 0.025 : 0.02;
      const xo = cx + ox * T, zo = cz + oz * T, span = (a0, a1) => [Math.min(a0, a1), Math.max(a0, a1)];
      const faces = (y0, y1, lx, lz) => {
        const [x0, x1] = span(xo + ox * P2, xo - ox * lx), [z0, z1] = span(zo, zo + oz * P2);   // the face along x
        B.box(x0, y0, z0, x1, y1, z1);
        const [u0, u1] = span(xo, xo + ox * P2), [w0, w1] = span(zo + oz * P2, zo - oz * lz);   // the one along z
        B.box(u0, y0, w0, u1, y1, w1);
      };
      if (masonry) for (let y = PLINTH, i = 0; y < WALL_H - 0.05; y += 0.3, i++) faces(y + 0.01, Math.min(WALL_H - 0.16, y + 0.29), i % 2 ? 0.36 : 0.2, i % 2 ? 0.2 : 0.36);
      else faces(PLINTH, WALL_H - 0.16, 0.12, 0.12);
    }
    if (framed(id)) emit('timber', side).box(ox > 0 ? cx - T : cx - T - BEAM.post, PLINTH, oz > 0 ? cz - T : cz - T - BEAM.post, ox > 0 ? cx + T + BEAM.post : cx + T, WALL_H, oz > 0 ? cz + T + BEAM.post : cz + T);
  }
}

// The plank or stone wall that goes on from a window on any of its sides (up to 4 tiles, skipping windows), or null
// What a wall tile shows outside, for the Paint tool (build.js paintCheck): 'stone' a window in a stone or ashlar wall (drawn as it),
// 'glass' a door beside glass (a glass doorway), 'corner' a window at a corner or a T (no shutters); null, as it is
export function paintsAs(scene, tx, ty) {
  const id = parsePlaced(scene.at('placed', tx, ty) || '')[0], m = wallMask(scene, tx, ty);
  if (PIECES[id]?.kind === 'door') return [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => isGlass(parsePlaced(scene.at('placed', tx + a, ty + b) || '')[0])) ? 'glass' : null;
  if (!id?.startsWith('ventana')) return null;
  if ((m & 3) && (m & 12)) return 'corner';
  const f = familyOf(scene, tx, ty, !(m & 12));
  return f && !['muro_madera', 'limewash_wall'].includes(f) && EXTERIOR[f] ? 'stone' : null;
}
function familyOf(scene, tx, ty, X) {
  for (const s of [-1, 1]) for (let i = 1; i <= 4; i++) {
    const v = X ? scene.at('placed', tx + s * i, ty) : scene.at('placed', tx, ty + s * i), k = v && parsePlaced(v)[0];
    if (EXTERIOR[k]) return k;
    if (!k || !isWindow(k)) break;
  }
  return null;
}

// A straight stretch of wall within a tile, from a to b along its axis, with its openings
function run(emit, extras, { id, X, c, side, a, b, holes, ends, painting, half, tile }) {
  // Point and box in the stretch's coordinates: u along it, k toward the "plus" side (+z if X, +x if not)
  const P = (u, y, k = 0) => (X ? [u, y, c + k] : [c + k, y, u]);
  let house = false;   // (what is being added is on the side of the house: worn, less; wear3d.js)
  const box = (key, u0, u1, y0, y1, k0, k1, skip = '') => { const B = inside(emit(key, side), house), a0 = Math.min(u0, u1), a1 = Math.max(u0, u1), c0 = c + Math.min(k0, k1), c1 = c + Math.max(k0, k1); if (X) B.box(a0, y0, c0, a1, y1, c1, { skip }); else B.box(c0, y0, a0, c1, y1, a1, { skip: swapSkip(skip) }); };
  const outSign = side === 's' || side === 'e' ? 1 : side === 'n' || side === 'w' ? -1 : 0;
  const ext = paintedExt(EXTERIOR[id] || 'plaster', extras), ins = INNER[id] || 'plaster';
  const matPlus = side === 'in' ? ins : side === 'free' ? ext : outSign > 0 ? ext : ins;
  const matMinus = side === 'in' ? ins : side === 'free' ? ext : outSign < 0 ? ext : ins;
  // The wall: whole stretches between openings and above and below each opening. Each face of its material
  const isIn = s => side === 'in' || (side !== 'free' && s !== outSign);
  const slab = (u0, u1, y0, y1, endA, endB) => {
    house = isIn(1); box(matPlus, u0, u1, y0, y1, -T, T, 'px nx py ny nz');
    house = isIn(-1); box(matMinus, u0, u1, y0, y1, -T, T, 'px nx py ny pz');
    house = false;
    box('frame', u0, u1, y0, y1, -T, T, 'px nx ny pz nz');                      // top edge
    if (endA) box(ext, u0, u1, y0, y1, -T, T, 'px py ny pz nz');
    if (endB) box(ext, u0, u1, y0, y1, -T, T, 'nx py ny pz nz');
  };
  let u = a;
  for (const h of holes) {
    const h0 = h.u - h.half, h1 = h.u + h.half;
    if (h0 > u) slab(u, h0, 0, WALL_H, u === a && ends[0], false);
    if (h.y0 > 0) slab(h0, h1, 0, h.y0);
    slab(h0, h1, h.y1, WALL_H);
    // The opening's reveal (the plaster inside the wall)
    if (!h.joins?.[0]) box('plaster', h0 - 0.001, h0, h.y0, h.y1, -T, T, 'nx py ny pz nz');
    if (!h.joins?.[1]) box('plaster', h1, h1 + 0.001, h.y0, h.y1, -T, T, 'px py ny pz nz');
    box('plaster', h0, h1, h.y1 - 0.001, h.y1, -T, T, 'px nx py pz nz');
    if (h.y0 > 0) box('plaster', h0, h1, h.y0, h.y0 + 0.001, -T, T, 'px nx ny pz nz');
    u = h1;
  }
  if (u < b) slab(u, b, 0, WALL_H, u === a && ends[0], ends[1]);
  // Inside: skirting board. Outside: stone plinth and, in the half-timbered ones, posts, beams and braces
  const doors = holes.filter(h => h.door || h.y0 <= 0).map(h => ({ ...h, half: h.half + JAMB.w }));   // (both end at the door frame, not under it)
  for (const s of [1, -1]) {
    const inner = isIn(s);
    const k0 = s * T, dir = s;
    if (inner && ins !== 'plaster') continue;
    if (inner) { house = true; cutRun(a, b, doors, (u0, u1) => box('frame', u0, u1, 0, 0.12, k0, k0 + dir * 0.02)); house = false; continue; }
    if (side === 'in') continue;
    if (!extras?.upper) cutRun(a, b, doors, (u0, u1) => box(PLINTHS[id] || 'stone', u0, u1, 0, PLINTH, k0, k0 + dir * 0.05));
    if (!framed(id)) {
      // Cornice on top (of stone or of wood) and, in the plank ones, cover strips every 25 cm, except over the openings
      box(TRIM[id] || 'timber', a, b, WALL_H - 0.16, WALL_H, k0, k0 + dir * 0.045);
      if (id === 'muro_madera') for (let u = Math.ceil(a * 4 - 0.01) / 4 + 0.125; u < b - 0.02; u += 0.25)
        if (!holes.some(h => u > h.u - h.half - 0.05 && u < h.u + h.half + 0.05)) box('timber', u - 0.018, u + 0.018, PLINTH, WALL_H - 0.16, k0, k0 + dir * 0.022);
    }
    if (!framed(id)) continue;
    const beam = (p0, p1, along, w, d) => beamGeo(emit('timber', side), P(p0[0], p0[1], k0), P(p1[0], p1[1], k0), along, X ? [0, 0, dir] : [dir, 0, 0], w, d);
    const ALONG = X ? [1, 0, 0] : [0, 0, 1], UP = [0, 1, 0];
    const blocked = (u0, u1, y) => holes.some(h => u1 > h.u - h.half - 0.07 && u0 < h.u + h.half + 0.07 && y > h.y0 - 0.07 && y < h.y1 + 0.07);
    // Posts at the tile edges (the start one always; the end one if the wall ends there)
    if (!half) {
      if (!blocked(a - 0.07, a + 0.07, 1.2)) beam([a, PLINTH], [a, WALL_H], ALONG, 0.14, BEAM.post);
      if (ends[1]) beam([b - 0.07, PLINTH], [b - 0.07, WALL_H], ALONG, 0.14, BEAM.post);
    }
    for (const y of [PLINTH + 0.06, 1.46, WALL_H - 0.07]) cutRun(a, b, holes.filter(h => y > h.y0 - 0.07 && y < h.y1 + 0.07).map(h => ({ ...h, half: h.half + 0.07 })), (u0, u1) => { if (u1 - u0 > 0.08) beam([u0, y], [u1, y], UP, 0.12, BEAM.rail); });
    // Diagonal braces in the plain tiles (alternating direction)
    if (!half && !holes.length) {
      const flip = Math.floor(a) % 2 === 0, u0 = a + 0.12, u1 = b - 0.12;
      beam([flip ? u1 : u0, PLINTH + 0.12], [flip ? u0 : u1, 1.40], UP, 0.1, BEAM.brace);
      beam([flip ? u0 : u1, 1.52], [flip ? u1 : u0, WALL_H - 0.13], UP, 0.1, BEAM.brace);
    }
  }
  // Windows: frame outside and inside, glass with a cross bar, sill and, if due, shutters and a flower box
  for (const h of holes) {
    if (h.door) continue;
    const h0 = h.u - h.half, h1 = h.u + h.half;
    if (h.city) {   // (a city's: citypieces3d.js)
      cityOpening(h, { box, P, emit, side, out: outSign || 1, X });
      if (outSign && h.city !== 'shop' && extras.windows && tile) extras.windows.push({ p: P(h.u, (h.y0 + h.y1) / 2 + 0.1 + (extras.lift || 0), outSign * (T + 0.02)), n: X ? [0, outSign] : [outSign, 0], tile, side, gy: 0, up: extras.upper || 0 });
      continue;
    }
    for (const k of [T, -T]) {
      const o = Math.sign(k);
      house = isIn(o);
      box('frame', h0 - 0.07, h0, h.y0, h.y1 + 0.07, k, k + o * 0.05);
      box('frame', h1, h1 + 0.07, h.y0, h.y1 + 0.07, k, k + o * 0.05);
      box('frame', h0, h1, h.y1, h.y1 + 0.07, k, k + o * 0.05);
    }
    house = false;
    box('glass', h0, h1, h.y0, h.y1, -0.008, 0.008);
    // (open and in a wall that faces outside: its light at night, flush with the façade; see glow.js. The closed ones redo
    // their chunk.
    // One centimetre in front of the sill and the open shutters, what sticks out most: in the frame's plane or behind
    // something on the façade, it would flicker with it when moving the camera)
    if (outSign && !h.closed && extras.windows && tile) {
      const k = outSign * (T + 0.1), y = (h.y0 + h.y1) / 2 + (extras.lift || 0), p = P(h.u, y, k);
      extras.windows.push({ p, n: X ? [0, outSign] : [outSign, 0], tile, side, gy: 0, up: extras.upper || 0 });   // (gy: the ground in front, set by world3d.js)
    }
    box('frame', h.u - 0.022, h.u + 0.022, h.y0, h.y1, -0.03, 0.03);
    box('frame', h0, h1, (h.y0 + h.y1) / 2 - 0.022, (h.y0 + h.y1) / 2 + 0.022, -0.03, 0.03);
    box('frame', h0 - 0.1, h1 + 0.1, h.y0 - 0.06, h.y0, -T - 0.08, T + 0.08);
    if (outSign) {   // lintel above and sill below, outside (of stone; in the wooden ones, of wood)
      const k = outSign * T, m = framed(id) || id === 'muro_madera' || id === 'limewash_wall' ? 'timber' : TRIM[id] || 'stone';
      box(m, h0 - 0.14, h1 + 0.14, h.y1 + 0.07, h.y1 + 0.21, k, k + outSign * 0.04);
      box(id === 'muro_madera' ? 'timber' : 'stone', h0 - 0.12, h1 + 0.12, h.y0 - 0.12, h.y0 - 0.05, k, k + outSign * 0.09);
    }
    // The inner shutters and, if it has outer shutters, those outside too: closed, together in front of the glass; open, each
    // leaf turned on its hinge against the wall (the user, 2026-12-26: «the shutters open and close as the door does»).
    // A window that was opened or closed in this session (extras.liveWin) has them apart, to swing: extras.swings, shutterLeaves
    if (outSign) {
      const leaves = windowLeaves(h, outSign, h0, h1, extras.paint || 'paint0');
      if (extras.liveWin && extras.swings && tile) extras.swings.push({ X, c, lift: extras.lift || 0, tile, side, leaves, up: extras.upper || 0 });
      else for (const L of leaves) {
        const A = h.closed ? L.dir : -L.dir, F = h.closed ? L.o : -L.o, U = x => L.hu + A * x, K = z => L.kh + F * z;
        leafParts(L, (key, x0, x1, y0, y1, z0, z1) => box(key, U(x0), U(x1), y0, y1, K(z0), K(z1)),
          (key, a, b) => beamGeo(emit(key, side), P(U(a[0]), a[1], K(0)), P(U(b[0]), b[1], K(0)), [0, 1, 0], X ? [0, 0, F] : [F, 0, 0], 0.07, 0.02));
      }
    } else if (h.closed) for (const o of [1, -1]) {   // (a wall with no side to the house: the inner ones on both, as they were)
      const k = o * T;
      for (const [a0, a1] of [[h0, h.u - 0.004], [h.u + 0.004, h1]]) {
        box('door', a0, a1, h.y0, h.y1, k + o * 0.005, k + o * 0.04);
        for (const y of [h.y0 + 0.08, h.y1 - 0.11]) box('frame', a0 + 0.02, a1 - 0.02, y, y + 0.03, k + o * 0.04, k + o * 0.055);
      }
    }
    if (h.shutters && outSign) {
      const k = outSign * T;
      box('box', h0 - 0.12, h1 + 0.12, h.y0 - 0.3, h.y0 - 0.08, k + outSign * 0.1, k + outSign * 0.3);
      box('soil', h0 - 0.09, h1 + 0.09, h.y0 - 0.1, h.y0 - 0.075, k + outSign * 0.125, k + outSign * 0.275);
      const seed = Math.abs(Math.sin(h.u * 12.9898 + c * 78.233) * 43758.5453);
      for (let i = 0; i < 7; i++) {
        const fu = h0 - 0.05 + (i / 6) * (h1 - h0 + 0.1);
        extras.blooms.push({ side, p: P(fu, h.y0 - 0.02 + (i % 2) * 0.05, k + outSign * 0.2), s: 0.055, c: BLOOMS[Math.floor(seed + i * 3) % 5] });
        extras.leaves.push({ side, p: P(fu + 0.04, h.y0 - 0.06, k + outSign * 0.18), s: [0.075, 0.05, 0.075] });
      }
    }
  }
  // A picture hung inside
  if (painting != null && side !== 'free') {
    const s = side === 'in' ? 1 : -outSign, k = s * (T + 0.001);
    box('frame', painting - 0.4, painting + 0.4, 1.12, 1.78, k, k + s * 0.035);
    // (the right of whoever looks at it, so the landscape does not come out reversed)
    const nIn = X ? [0, 0, s] : [s, 0, 0], right = X ? [s > 0 ? 1 : -1, 0, 0] : [0, 0, s > 0 ? -1 : 1];
    const q = P(painting, 1.45, k + s * 0.037), at = (a2, b2) => [q[0] + right[0] * a2 * 0.33, q[1] + b2 * 0.26, q[2] + right[2] * a2 * 0.33];
    emit('painting', side).quadN(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), nIn, [[0, 0], [1, 0], [1, 1], [0, 1]]);
  }
}
const swapSkip = skip => skip.replace(/px/g, '#A').replace(/pz/g, 'px').replace(/#A/g, 'pz').replace(/nx/g, '#B').replace(/nz/g, 'nx').replace(/#B/g, 'nz');
// Goes through [a, b] skipping the openings (for the plinth, the skirting board and the beams)
function cutRun(a, b, holes, f) {
  let u = a;
  for (const h of [...holes].sort((p, q) => p.u - q.u)) { const h0 = h.u - h.half, h1 = h.u + h.half; if (h0 > u) f(u, Math.min(h0, b)); u = Math.max(u, h1); }
  if (u < b) f(u, b);
}
// Flat wood on a wall, from p0 to p1: w wide along b, sticking out d toward n
export function beamGeo(B, p0, p1, b, n, w, d) {
  const V = (p, k1, k2) => [p[0] + b[0] * k1 + n[0] * k2, p[1] + b[1] * k1 + n[1] * k2, p[2] + b[2] * k1 + n[2] * k2];
  const a = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], L = Math.hypot(...a), h = w / 2;
  if (L < 1e-4) return;
  const an = a.map(v => v / L);
  const o = B.grain ? grainShift(p0[0] + n[0], p0[1], p0[2] + n[2], an[0], an[1], an[2]) : [0, 0], at = B.uv.length;   // (each beam its own part of the wood)
  const A0 = V(p0, -h, d), A1 = V(p0, h, d), B0 = V(p1, -h, d), B1 = V(p1, h, d), C0 = V(p0, -h, 0), C1 = V(p0, h, 0), D0 = V(p1, -h, 0), D1 = V(p1, h, 0);
  B.quadN(A0, B0, B1, A1, n, [[0, 0], [L, 0], [L, w], [0, w]]);
  B.quadN(C1, A1, B1, D1, b, [[0, 0], [0, d], [L, d], [L, 0]]);
  B.quadN(D0, B0, A0, C0, b.map(v => -v), [[L, 0], [L, d], [0, d], [0, 0]]);
  B.quadN(D1, B1, B0, D0, an, [[0, 0], [0, d], [w, d], [w, 0]]);
  B.quadN(C0, A0, A1, C1, an.map(v => -v), [[0, 0], [0, d], [w, d], [w, 0]]);
  if (B.grain) for (let i = at; i < B.uv.length; i += 2) { B.uv[i] += o[0]; B.uv[i + 1] += o[1]; }
}

// ---------- doors ----------
// The opening with its frame and the piece of wall above (from the wall beside it), and the leaf, which is returned
// apart to animate it: { tile, hinge (position), X, outSign (outward), swing (which way it opens), side }
export function doorTile(scene, tx, ty, emit, extras) {
  if (scene.pieceAt(tx, ty)?.bars) return cellDoorTile(scene, tx, ty, emit);   // (law3d.js)
  const solid = (x, y) => { const p = scene.pieceAt(x, y); return p && p.kind !== 'fence' && p.kind !== 'gate' && p.kind !== 'pipe'; };
  const X = solid(tx - 1, ty) || solid(tx + 1, ty) || !(solid(tx, ty - 1) || solid(tx, ty + 1));
  const sideTiles = X ? [[tx - 1, ty], [tx + 1, ty]] : [[tx, ty - 1], [tx, ty + 1]], sideIds = sideTiles.map(([x, y]) => scene.at('placed', x, y));
  const ni = sideIds.map(v => v && parsePlaced(v)[0]).findIndex(n => PIECES[n]?.kind === 'wall' && !PIECES[n].bars), next = ni >= 0 ? parsePlaced(sideIds[ni])[0] : 'muro_madera';
  // (the wall round the doorway, painted as the wall it goes on from: extras.paintOf, world3d.js)
  const wall = ni >= 0 && extras?.paintOf ? extras.paintOf(...sideTiles[ni]) : null;
  if (wall) extras = { ...extras, wall };
  const me = scene.pieceAt(tx, ty), wide = me?.leaf || me?.open;   // (a city's door or arch: citypieces3d.js)
  // (between shop or French windows, the wall they are in; a plastered one if they are in none)
  const id = next.startsWith('ventana') || next === 'muro_cuadro' ? 'muro_entramado' : PIECES[next]?.window || (wide && ni < 0) ? familyOf(scene, tx, ty, X) || 'limewash_wall' : next;
  const side = outward(scene, tx, ty, X), cx = tx + 0.5, cz = ty + 0.5, u0 = X ? tx : ty, c = X ? cz : cx;
  if (isGlass(id) && !me?.open) {
    // (in a glass wall: an iron frame, a glazed leaf and a stone step; it opens as it would in any other)
    glassDoorway(emit, X, c, u0, DOOR.half, DOOR.y1, WALL_H);
    const out = side === 's' || side === 'e' ? 1 : side === 'n' || side === 'w' ? -1 : 1, swing = side === 'in' || side === 'free' ? out : -out, B = emit('stone', 'free'), m = u0 + 0.5, k0 = side === 'in' ? -0.14 : Math.min(out * 0.5, -out * 0.14), k1 = side === 'in' ? 0.14 : Math.max(out * 0.5, -out * 0.14);
    if (X) B.box(m - DOOR.half, 0, c + k0, m + DOOR.half, FLOOR_H + 0.015, c + k1); else B.box(c + k0, 0, m - DOOR.half, c + k1, FLOOR_H + 0.015, m + DOOR.half);
    return { tile: [tx, ty], X, outSign: out, swing, side: 'free', glass: true, hinge: X ? [m - DOOR.half + 0.02, 0, c + swing * 0.05] : [c + swing * 0.05, 0, m - DOOR.half + 0.02], width: DOOR.half * 2 - 0.03 };
  }
  const mask = wallMask(scene, tx, ty), ends = X ? [!(mask & 2), !(mask & 1)] : [!(mask & 8), !(mask & 4)];
  if (me?.open) {   // (an arch: round at the top, no frame and no leaf)
    const y1 = 2.5;
    run(emit, extras, { id, X, c, side, a: u0, b: u0 + 1, holes: [{ u: u0 + 0.5, half: ARCH, y0: 0, y1, door: true }], ends, tile: [tx, ty] });
    archTop({ emit, side, X, c, u: u0 + 0.5, half: ARCH, y1 });
    return { open: true };
  }
  run(emit, extras, { id, X, c, side, a: u0, b: u0 + 1, holes: [{ u: u0 + 0.5, half: DOOR.half, y0: 0, y1: DOOR.y1, door: true }], ends, tile: [tx, ty] });
  // Frame on both sides (sticking out more than the plinth where there is one: JAMB) and a stone step outside
  const outSign = side === 's' || side === 'e' ? 1 : side === 'n' || side === 'w' ? -1 : 1;
  const jamb = o => (side === 'free' || (side !== 'in' && o === outSign) ? JAMB.out : JAMB.bare);   // (how far it stands out on the face o: run() puts the plinth outside, and on both faces of a free wall)
  const box = (key, a0, a1, y0, y1, k0, k1) => { const B = emit(key, side), lo = Math.min(k0, k1), hi = Math.max(k0, k1); if (X) B.box(a0, y0, c + lo, a1, y1, c + hi); else B.box(c + lo, y0, a0, c + hi, y1, a1); };
  const h0 = u0 + 0.5 - DOOR.half, h1 = u0 + 0.5 + DOOR.half, FR = me?.leaf === 'glass' ? 'shopDark' : me?.leaf === 'panel' ? 'ashlarV' : 'frame';
  for (const k of [T, -T]) {
    const o = Math.sign(k);
    box(FR, h0 - JAMB.w, h0, 0, DOOR.y1 + JAMB.w, k, k + o * jamb(o));
    box(FR, h1, h1 + JAMB.w, 0, DOOR.y1 + JAMB.w, k, k + o * jamb(o));
    box(FR, h0, h1, DOOR.y1, DOOR.y1 + JAMB.w, k, k + o * jamb(o));
  }
  box('frame', h0, h1, 0, FLOOR_H + 0.015, -T, T);   // threshold (a little higher than the floor: at the same height, the two flickered)
  // (the stone step: outside; a free-standing wall's door opens to +, so its step goes on the other face, or the open leaf
  // went through it)
  const stepS = side === 'free' ? -outSign : outSign;
  if (side !== 'in') box('stone', h0 - 0.1, h1 + 0.1, 0, 0.1, stepS * (T + 0.05), stepS * (T + 0.5));
  // The leaf opens into the house (those between two rooms, and the loose ones, toward +x or +y): the hinge goes
  // on that side's face, 1 cm inside the frame's edge (T + 0.04 with the 5 cm one; in a loose wall, with a plinth
  // on both sides, it comes out with the 8 cm frame, and the open leaf clears the jamb the same)
  const swing = side === 'in' || side === 'free' ? outSign : -outSign, hk = T + jamb(swing) - 0.01;
  const hinge = X ? [h0 + 0.02, 0, c + swing * hk] : [c + swing * hk, 0, h0 + 0.02];
  if (me?.leaf === 'glass') return { tile: [tx, ty], X, outSign, swing, side: 'free', glass: true, hinge, width: DOOR.half * 2 - 0.03 };
  return { tile: [tx, ty], X, outSign, swing, side, hinge, width: DOOR.half * 2 - 0.03, panel: me?.leaf === 'panel' };
}
// A door's leaf: planks with their braces and the handle. It turns on the hinge: a = 0 closed, 1 open
// A window's leaves (run, above): its two inner ones and, with shutters, its two outer ones. Each turns on its hinge (hu along
// the wall, kh out of it, as run's u and k), dir the way across the window from the hinge, o the way its face looks, closed
const WIN_OUT = 0.06;   // (the outer ones hang just outside the frame, and cover it closed)
function windowLeaves(h, outSign, h0, h1, paint) {
  const L = [], oi = -outSign, ki = oi * T, k = outSign * T;
  for (const [hu, dir] of [[h0, 1], [h1, -1]]) L.push({ kind: 'in', hu, dir, o: oi, kh: ki + oi * 0.065, w: h.half - 0.004, y0: h.y0, y1: h.y1 });
  if (h.shutters) for (const [hu, dir] of [[h0 - WIN_OUT, 1], [h1 + WIN_OUT, -1]]) L.push({ kind: 'out', hu, dir, o: outSign, kh: k + outSign * 0.08, w: h.half + WIN_OUT - 0.003, y0: h.y0, y1: h.y1, paint });
  return L;
}
// One leaf in its own frame: x from the hinge across it (0..w), y up, z out of its face (its back at -0.03, its face at 0).
// box(key, x0, x1, y0, y1, z0, z1); brace(key, [x, y], [x, y]) at z 0
function leafParts(L, box, brace) {
  const { w, y0, y1 } = L;
  if (L.kind === 'in') {   // (planks of the door's wood with two ledges on the room's side)
    box('door', 0, w, y0, y1, -0.035, 0);
    for (const y of [y0 + 0.08, y1 - 0.11]) box('frame', 0.02, w - 0.02, y, y + 0.03, 0, 0.015);
    return;
  }
  // Three boards with their joint, two ledges and the Z brace, in the house's colour
  const b = w / 3;
  for (let i = 0; i < 3; i++) box(L.paint, i * b + 0.004, (i + 1) * b - 0.004, y0 - 0.02, y1 + 0.04, -0.03, 0);
  for (const y of [y0 + 0.08, y1 - 0.08]) box(L.paint, 0.03, w - 0.03, y, y + 0.08, 0, 0.02);
  brace(L.paint, [0.06, y0 + 0.16], [w - 0.06, y1 - 0.08]);
}
// The leaves of a window that swings (world3d.js): a group with setAngle(a), a 0 closed to 1 open, each leaf half a turn
// round its hinge, out from the wall, to lie flat against it. M(key) its materials
export function shutterLeaves(s, M) {
  const g = new THREE.Group(), pivots = [], P = (u, y, k) => (s.X ? [u, y, s.c + k] : [s.c + k, y, u]);
  for (const L of s.leaves) {
    const A = s.X ? [L.dir, 0] : [0, L.dir], O = s.X ? [0, L.o] : [L.o, 0];
    const f0 = Math.atan2(-A[1], A[0]), zs = Math.sign(Math.sin(f0) * O[0] + Math.cos(f0) * O[1]) || 1;   // (local +z out of its face)
    const bs = new Map(), B = key => { let b = bs.get(key); if (!b) bs.set(key, (b = new Builder())); return b; };
    leafParts(L, (key, x0, x1, y0, y1, z0, z1) => B(key).box(x0, y0, Math.min(z0 * zs, z1 * zs), x1, y1, Math.max(z0 * zs, z1 * zs)),
      (key, a, b) => beamGeo(B(key), [a[0], a[1], 0], [b[0], b[1], 0], [0, 1, 0], [0, 0, zs], 0.07, 0.02));
    const pv = new THREE.Group();
    pv.position.set(...P(L.hu, s.lift, L.kh));
    for (const [key, b] of bs) { const m = b.mesh(M(key)); m.receiveShadow = true; pv.add(m); }
    g.add(pv); pivots.push({ pv, A, O });
  }
  g.userData.setAngle = a => {
    const t = Math.PI * Math.min(1, Math.max(0, a));
    for (const { pv, A, O } of pivots) pv.rotation.y = Math.atan2(-(A[1] * Math.cos(t) + O[1] * Math.sin(t)), A[0] * Math.cos(t) + O[0] * Math.sin(t));
  };
  return g;
}
export function doorLeaf(d, mats) {
  if (d.bars) return cellDoorLeaf(d, mats);
  const lw = d.width, leaf = new Builder().wear(d.wear || 0), bars = new Builder().wear(d.wear || 0);
  leaf.grain = bars.grain = SURF_ON;
  if (d.glass) {
    const g = glassLeaf(d, mats, DOOR.y1 - 0.04), along = d.X ? [1, 0] : [0, 1], out = d.X ? [0, d.swing] : [d.swing, 0], beta = 1.95;
    g.position.set(...d.hinge);
    g.userData.setAngle = a => { const b = beta * a, dx = along[0] * Math.cos(b) + out[0] * Math.sin(b), dz = along[1] * Math.cos(b) + out[1] * Math.sin(b); g.rotation.y = Math.atan2(-dz, dx); };
    return g;
  }
  if (d.panel && mats.paint) {   // (a street door: citypieces3d.js)
    const { B, P, I, K } = panelLeaf(lw), g = new THREE.Group(), along = d.X ? [1, 0] : [0, 1], out = d.X ? [0, d.swing] : [d.swing, 0], beta = 1.95;
    g.position.set(...d.hinge); g.add(B.mesh(mats.paint), P.mesh(mats.paint), I.mesh(mats.iron), K.mesh(mats.brass || mats.iron));
    g.userData.setAngle = a => { const b = beta * a, dx = along[0] * Math.cos(b) + out[0] * Math.sin(b), dz = along[1] * Math.cos(b) + out[1] * Math.sin(b); g.rotation.y = Math.atan2(-dz, dx); };
    return g;
  }
  if (mats.paint) {
    // Five boards with their joint, three ledges and two Z braces, in the house's colour; iron strap hinges that
    // cross the leaf from the hinge, and a ring pull
    const iron = new Builder(), w = lw / 5, H = DOOR.y1 - 0.04;
    for (let i = 0; i < 5; i++) leaf.box(i * w + 0.004, 0.03, -0.03, (i + 1) * w - 0.004, H, 0.03);
    // (the ledges on the +z face, like the usual braces; the ironwork and the pull, on the other)
    for (const y of [0.22, 1.0, 1.78]) bars.box(0.05, y, 0.03, lw - 0.05, y + 0.11, 0.05);
    beamGeo(bars, [lw - 0.08, 0.33, 0.03], [0.08, 1.0, 0.03], [0, 1, 0], [0, 0, 1], 0.1, 0.018);
    beamGeo(bars, [lw - 0.08, 1.11, 0.03], [0.08, 1.78, 0.03], [0, 1, 0], [0, 0, 1], 0.1, 0.018);
    for (const y of [0.4, 1.6]) { iron.box(0, y, -0.038, lw * 0.62, y + 0.045, -0.03); iron.box(lw * 0.62 - 0.03, y - 0.015, -0.04, lw * 0.62 + 0.01, y + 0.06, -0.03); }
    iron.box(lw - 0.15, 1.02, -0.045, lw - 0.11, 1.08, -0.03); iron.box(lw - 0.16, 0.93, -0.052, lw - 0.1, 1.02, -0.045);
    const g = new THREE.Group();
    g.position.set(...d.hinge);
    g.add(leaf.mesh(mats.paint), bars.mesh(mats.paint), iron.mesh(mats.iron));
    const along = d.X ? [1, 0] : [0, 1], out = d.X ? [0, d.swing] : [d.swing, 0], beta = 1.95;
    g.userData.setAngle = a => { const b = beta * a, dx = along[0] * Math.cos(b) + out[0] * Math.sin(b), dz = along[1] * Math.cos(b) + out[1] * Math.sin(b); g.rotation.y = Math.atan2(-dz, dx); };
    return g;
  }
  leaf.box(0, 0.03, -0.03, lw, DOOR.y1 - 0.04, 0.03);
  for (const y of [0.3, 1.0, 1.7]) bars.box(0.05, y, 0.03, lw - 0.05, y + 0.1, 0.05);
  bars.box(lw - 0.14, 1.0, -0.06, lw - 0.1, 1.1, -0.03);
  const g = new THREE.Group();
  g.position.set(...d.hinge);
  g.add(leaf.mesh(mats.door), bars.mesh(mats.frame));
  const along = d.X ? [1, 0] : [0, 1], out = d.X ? [0, d.swing] : [d.swing, 0], beta = 1.95;
  g.userData.setAngle = a => { const b = beta * a, dx = along[0] * Math.cos(b) + out[0] * Math.sin(b), dz = along[1] * Math.cos(b) + out[1] * Math.sin(b); g.rotation.y = Math.atan2(-dz, dx); };
  return g;
}

// ---------- fences ----------
// A fence's gate: two posts in line with the neighbouring ones and what the leaf needs to animate it (drawn by gateLeaf)
export function gateTile(scene, tx, ty, emit) {
  const f = (x, y) => fenceJoins(scene, x, y);
  const X = f(tx - 1, ty) || f(tx + 1, ty) || !(f(tx, ty - 1) || f(tx, ty + 1)), cx = tx + 0.5, cz = ty + 0.5, B = emit('fence', 'free');
  // (two side by side are a double gate: no post between them, each leaf from its outer post, and a little wider)
  const pair = gatePair(scene, tx, ty, X);
  for (const s of [-0.5, 0.5]) {
    if (pair && Math.sign(s) === pair) continue;
    const px = X ? cx + s : cx, pz = X ? cz : cz + s;
    B.box(px - 0.07, 0, pz - 0.07, px + 0.07, 1.02, pz + 0.07, { s: 0.5 });
    B.box(px - 0.09, 1.02, pz - 0.09, px + 0.09, 1.07, pz + 0.09, { s: 0.5 });
  }
  if (pair < 0) return { tile: [tx, ty], X, gate: true, swing: 1, hinge: X ? [tx + 0.95, 0, cz] : [cx, 0, ty + 0.95], width: 0.94, along: -1 };
  return { tile: [tx, ty], X, gate: true, swing: 1, hinge: X ? [tx + 0.05, 0, cz] : [cx, 0, ty + 0.05], width: pair ? 0.94 : 0.9 };
}
// The leaf: three bars between two rails, from side to side. It turns on the hinge: a = 0 closed, 1 open
export function gateLeaf(d, mats) {
  const w = d.width, B = new Builder().wear(d.wear || 0), g = new THREE.Group();
  for (const y of [0.26, 0.5, 0.74]) B.box(0, y, -0.035, w, y + 0.09, 0.035, { s: 0.5 });
  for (const x of [0.02, w - 0.09]) B.box(x, 0.18, -0.045, x + 0.07, 0.92, 0.045, { s: 0.5 });
  g.position.set(...d.hinge);
  g.add(B.mesh(mats.fence));
  const s = d.along || 1, along = d.X ? [s, 0] : [0, s], out = d.X ? [0, d.swing] : [d.swing, 0], beta = 1.75;
  g.userData.setAngle = a => { const b = beta * a, dx = along[0] * Math.cos(b) + out[0] * Math.sin(b), dz = along[1] * Math.cos(b) + out[1] * Math.sin(b); g.rotation.y = Math.atan2(-dz, dx); };
  return g;
}
export function fenceTile(scene, tx, ty, id, emit) {
  const f = (x, y) => fenceRailJoins(scene, x, y);   // (no rails towards a broken one: a gap, src/wreck.js)
  const cx = tx + 0.5, cz = ty + 0.5, arms = [[f(tx + 1, ty), 1, 0], [f(tx - 1, ty), -1, 0], [f(tx, ty + 1), 0, 1], [f(tx, ty - 1), 0, -1]].filter(a => a[0]);
  // (towards a wall the rails go on to its face: walls run through the middle of their tile, not along its edge)
  const seg = (dx, dz, fn) => { const r = fenceReach(scene, tx + dx, ty + dz), x0 = Math.min(cx, cx + dx * r), x1 = Math.max(cx, cx + dx * r), z0 = Math.min(cz, cz + dz * r), z1 = Math.max(cz, cz + dz * r); fn(x0, x1, z0, z1); };
  if (id === 'valla_piedra') {
    const B = emit('fenceStone', 'free'), w = 0.17;
    B.box(cx - w, 0, cz - w, cx + w, 0.72, cz + w);
    for (const [, dx, dz] of arms) seg(dx, dz, (x0, x1, z0, z1) => B.box(dx ? x0 : cx - w + 0.02, 0, dz ? z0 : cz - w + 0.02, dx ? x1 : cx + w - 0.02, 0.62, dz ? z1 : cz + w - 0.02));
    emit('fenceStone', 'free').box(cx - w - 0.03, 0.72, cz - w - 0.03, cx + w + 0.03, 0.8, cz + w + 0.03);
    return;
  }
  if (scene.brokeAt?.(tx, ty)) return brokenFence(scene, tx, ty, emit);
  const B = emit('fence', 'free'), s = (ihash2(tx, ty) - 0.5) * 0.06;
  B.box(cx - 0.055, 0, cz - 0.055, cx + 0.055, 0.92 + s, cz + 0.055, { s: 0.5 });
  B.box(cx - 0.07, 0.92 + s, cz - 0.07, cx + 0.07, 0.96 + s, cz + 0.07, { s: 0.5 });
  for (const [, dx, dz] of arms) for (const y of [0.36, 0.72]) seg(dx, dz, (x0, x1, z0, z1) => {
    if (dx) { B.box(x0, y, cz + 0.055, x1, y + 0.1, cz + 0.09, { s: 0.5 }); B.box(x0, y, cz - 0.09, x1, y + 0.1, cz - 0.055, { s: 0.5 }); }
    else { B.box(cx + 0.055, y, z0, cx + 0.09, y + 0.1, z1, { s: 0.5 }); B.box(cx - 0.09, y, z0, cx - 0.055, y + 0.1, z1, { s: 0.5 }); }
  });
}
// A wooden fence a vehicle went through (src/wreck.js): its post snapped low, the top of it leaning over across the line, and its
// rails down on the ground on the side it was pushed to. Nothing of it is bumped into (world/scenes.js)
let LEAN_GEO = null;
const LEAN_M = new THREE.Matrix4(), LEAN_R = new THREE.Matrix4(), LEAN_T = new THREE.Matrix4();
function brokenFence(scene, tx, ty, emit) {
  const k = kind => ['fence', 'gate', 'wall', 'post'].includes(kind), cx = tx + 0.5, cz = ty + 0.5, h = ihash2(tx, ty), h2 = ihash2(ty * 7 + 3, tx * 5 - 1);
  const X = k(scene.pieceAt(tx - 1, ty)?.kind) || k(scene.pieceAt(tx + 1, ty)?.kind) || !(k(scene.pieceAt(tx, ty - 1)?.kind) || k(scene.pieceAt(tx, ty + 1)?.kind));
  const side = h < 0.5 ? 1 : -1, stump = 0.26 + h2 * 0.08, B = emit('fence', 'free');
  B.box(cx - 0.055, 0, cz - 0.055, cx + 0.055, stump, cz + 0.055, { s: 0.5 });
  // (the top of the post, hanging from the stump by its splinters: turned about the line, over to one side)
  LEAN_GEO ||= new THREE.BoxGeometry(0.1, 0.62, 0.1);
  const a = side * (0.95 + h2 * 0.5);
  LEAN_T.makeTranslation(cx, stump, cz); LEAN_R.makeRotationAxis(X ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1), X ? a : -a);
  LEAN_M.multiplyMatrices(LEAN_T, LEAN_R).multiply(new THREE.Matrix4().makeTranslation(0, 0.31, 0));
  B.addGeometry(LEAN_GEO, LEAN_M);
  // (the rails, on the ground beyond it: two to each side of the post, skewed)
  const yaw0 = X ? 0 : Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const r = ihash2(tx * 13 + i * 31, ty * 17 - i * 7), along = (i < 2 ? -1 : 1) * (0.12 + r * 0.22), out = side * (0.22 + ((i * 0.37 + r) % 1) * 0.42);
    const px = cx + (X ? along : out), pz = cz + (X ? out : along), y0 = i % 2 ? 0.035 : 0;
    B.orientedBox(px, pz, 0.62 + r * 0.3, 0.1, y0, y0 + 0.034, yaw0 + (r - 0.5) * 1.1, { s: 0.5 });
  }
}

// ---------- pipes (§3.2, pipes.js) ----------
// A lead-grey iron pipe: along the floor inside a house, half buried in the ground outside; a coupling in the middle of each
// tile. Towards each side it joins (pieces.js pipeSides): to the tile's edge for another pipe; on into a wall, to its middle
// (the one on the other side meets it there, hidden in the wall); to the edge and up for a well (into its stonework) or a
// sink, a basin or a tub (to its tap, behind it). Alone, a short length across the tile
const PIPE_R = 0.035, PIPE_SEEN = new Array(4);
export function pipeTile(scene, tx, ty, emit) {
  const B = emit('iron', 'free'), cx = tx + 0.5, cz = ty + 0.5, inside = !!scene.at?.('floor', tx, ty);
  // (outside, the tile's level is its highest corner, world/scenes.js levelFor: down to the ground as it is in its middle)
  const L = inside ? 0 : scene.levelAt?.(cx, cz, true) ?? 0, G = inside ? 0 : scene.digH?.(tx, ty) ?? scene.groundRaw?.(cx, cz) ?? L;
  const y0 = inside ? FLOOR_H : Math.max(-1.5, Math.min(0, G - L)) - 0.03, y1 = y0 + PIPE_R * 2, s = pipeSides(scene, tx, ty, PIPE_SEEN), r = PIPE_R;
  let n = 0;
  for (let i = 0; i < 4; i++) {
    if (!s[i]) continue;
    n++;
    const [dx, dz] = PIPE_SIDES[i], L = s[i] === PIPE.wall ? 1 : 0.5, e = s[i] === PIPE.well || s[i] === PIPE.tap ? 0.44 : L;
    B.box(dx ? Math.min(cx, cx + dx * e) : cx - r, y0, dz ? Math.min(cz, cz + dz * e) : cz - r, dx ? Math.max(cx, cx + dx * e) : cx + r, y1, dz ? Math.max(cz, cz + dz * e) : cz + r, { s: 0.6, skip: 'ny' });
    if (s[i] === PIPE.well || s[i] === PIPE.tap) {
      // (the elbow and the riser, up the side of the well or to the back of the fixture, with a flange where it goes in)
      const top = s[i] === PIPE.well ? 0.62 : 0.78, ex = cx + dx * e, ez = cz + dz * e;
      B.box(ex - r - 0.01, y0 - 0.005, ez - r - 0.01, ex + r + 0.01, y1 + 0.02, ez + r + 0.01, { s: 0.6, skip: 'ny' });
      B.box(ex - r, y1, ez - r, ex + r, top, ez + r, { s: 0.6, skip: 'ny' });
      B.box(ex - r - 0.02, top - 0.03, ez - r - 0.02, ex + r + 0.02, top + 0.01, ez + r + 0.02, { s: 0.6 });
    }
  }
  if (!n) B.box(cx - 0.4, y0, cz - r, cx + 0.4, y1, cz + r, { s: 0.6, skip: 'ny' });
  // (the coupling, a little fatter; where three or four meet, a cross)
  const c = r + 0.014;
  B.roundBox(cx - c, y0 - 0.01, cz - c, cx + c, y1 + 0.012, cz + c, 0.012, { s: 0.7 });
}
const ihash2 = (x, y) => { let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---------- posts ----------
// What holds a roof where there is no wall. Wood: a square timber on a stone foot, with a bolster under the roof and a knee
// brace towards each side the roof goes on to. Stone: a pillar of dressed blocks, base and capital. more: what its roof is
// above its own level (a house on a slope is level, the porch's post starts lower). Under a slope it goes up to the tiles
// (the row of the eave); further in, to the height of the walls, as they do
const POST_RISE = 0.5;
export function postTile(scene, tx, ty, id, emit, more = 0) {
  const cx = tx + 0.5, cz = ty + 0.5, roof = !!scene.roofAt(tx, ty), up = roof ? scene.roofGeometry?.(tx, ty, new Map())?.h.c ?? 0 : 0;
  const H = WALL_H + more + (id !== 'stone_column' && up <= POST_RISE ? Math.max(0, up * ROOF.level - 0.04) : 0), foot = -0.32;   // (foot: down into the ground, which may slope)
  const arms = roof ? [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([x, y]) => scene.roofAt(tx + x, ty + y)) : [];
  if (id === 'stone_column') {
    // A round column of dressed drums, with its base and its capital; and the entablature towards the next one (a column or
    // a wall, three tiles away at most), each half of it
    const A = emit('ashlarW', 'free'), V = emit('ashlarV', 'free'), N = 16, drum = (B, r0, y0, r1, y1, turn = 0) => {
      for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, P = (a, r, y) => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r], am = (a0 + a1) / 2; B.quadN(P(a0, r0, y0), P(a1, r0, y0), P(a1, r1, y1), P(a0, r1, y1), [Math.sin(am), 0, Math.cos(am)], [[a0 * r0 + turn, y0], [a1 * r0 + turn, y0], [a1 * r1 + turn, y1], [a0 * r1 + turn, y1]]); }
    };
    const ring = (B, r0, r1, y, up) => { for (let i = 0; i < N; i++) { const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2, P = (a, r) => [cx + Math.sin(a) * r, y, cz + Math.cos(a) * r]; B.quadN(P(a0, r0), P(a1, r0), P(a1, r1), P(a0, r1), [0, up, 0], [[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]]); } };
    const top = H - 0.52, n = 5, h0 = 0.34, dh = (top - 0.24 - h0) / n, rad = y => 0.235 - 0.035 * ((y - h0) / (top - h0));
    V.roundBox(cx - 0.36, foot, cz - 0.36, cx + 0.36, 0.14, cz + 0.36, 0.02, { s: 1 });
    drum(V, 0.33, 0.14, 0.33, 0.2); ring(V, 0.24, 0.33, 0.2, 1); drum(V, 0.28, 0.2, 0.27, 0.28); ring(V, 0.2, 0.28, 0.28, 1); drum(V, 0.255, 0.28, 0.24, h0);
    for (let i = 0; i < n; i++) { const y = h0 + i * dh; drum(A, rad(y), y + 0.008, rad(y + dh), y + dh - 0.008, ihash2(tx + i, ty) * 2); ring(A, rad(y) - 0.03, rad(y), y + 0.008, 1); drum(A, rad(y) - 0.022, y - 0.01, rad(y) - 0.022, y + 0.012); }
    drum(V, 0.215, top - 0.24, 0.22, top - 0.2); drum(V, 0.215, top - 0.2, 0.3, top - 0.1); drum(V, 0.3, top - 0.1, 0.31, top - 0.07);
    V.roundBox(cx - 0.36, top - 0.07, cz - 0.36, cx + 0.36, top, cz + 0.36, 0.012, { s: 1 });
    const holds = (x, y) => { const p = scene.at('placed', x, y); return p && (parsePlaced(p)[0] === 'stone_column' || PIECES[parsePlaced(p)[0]]?.kind === 'wall' || PIECES[parsePlaced(p)[0]]?.kind === 'door'); };
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      let k = 0; for (let i = 1; i <= 3 && !k; i++) if (holds(tx + dx * i, ty + dz * i)) k = i;
      if (!k || !roof) continue;
      const wall = parsePlaced(scene.at('placed', tx + dx * k, ty + dz * k))[0] !== 'stone_column', L = wall ? k - T : k / 2;
      for (const [w, y0, y1, B] of [[0.25, top, H - 0.22, A], [0.29, H - 0.22, H - 0.14, V], [0.27, H - 0.14, H, A]]) { const x0 = dx ? Math.min(cx, cx + dx * L) : cx - w, x1 = dx ? Math.max(cx, cx + dx * L) : cx + w, z0 = dz ? Math.min(cz, cz + dz * L) : cz - w, z1 = dz ? Math.max(cz, cz + dz * L) : cz + w; B.box(x0, y0, z0, x1, y1, z1, { s: 1 }); }
    }
    V.box(cx - 0.25, top, cz - 0.25, cx + 0.25, H, cz + 0.25, { s: 1 });
    return;
  }
  if (id === 'stone_pillar') {
    const B = emit('wallStone', 'free'), K = emit('stone', 'free'), r = POST_HALF.stone_pillar, n = Math.round((H - 0.62) / 0.36), h = (H - 0.62) / n;
    K.roundBox(cx - 0.29, foot, cz - 0.29, cx + 0.29, 0.2, cz + 0.29, 0.03, { s: 0.9 });
    K.roundBox(cx - 0.245, 0.2, cz - 0.245, cx + 0.245, 0.34, cz + 0.245, 0.035, { s: 0.9 });
    // (courses: each block a little different, by its place, with its worn edges)
    for (let i = 0; i < n; i++) { const w = r - 0.008 + (ihash2(tx * 31 + i, ty * 17 - i) - 0.5) * 0.012, y = 0.34 + i * h; B.roundBox(cx - w, y, cz - w, cx + w, y + h - 0.006, cz + w, 0.016, { s: 0.8 + ihash2(tx - i, ty + i) * 0.3 }); }
    K.roundBox(cx - 0.235, H - 0.28, cz - 0.235, cx + 0.235, H - 0.14, cz + 0.235, 0.03, { s: 0.9 });
    K.roundBox(cx - 0.29, H - 0.14, cz - 0.29, cx + 0.29, H, cz + 0.29, 0.022, { s: 0.9 });
    return;
  }
  const B = emit('timber', 'free'), S = emit('stone', 'free'), F = emit('frame', 'free'), r = POST_HALF.post, top = arms.length ? H - 0.16 : H;
  S.roundBox(cx - 0.19, foot, cz - 0.19, cx + 0.19, 0.14, cz + 0.19, 0.03, { s: 0.8 });
  B.roundBox(cx - r, 0.14, cz - r, cx + r, top, cz + r, 0.014, { s: 0.7 });
  // (the bolster: along x and along z they cross, half over half, so one is a little lower)
  const ax = arms.filter(a => a[0]), az = arms.filter(a => a[1]), L = 0.5;
  if (ax.length) B.roundBox(ax.some(a => a[0] < 0) ? cx - L : cx - r - 0.06, H - 0.16, cz - 0.085, ax.some(a => a[0] > 0) ? cx + L : cx + r + 0.06, H, cz + 0.085, 0.012, { s: 0.7 });
  if (az.length) B.roundBox(cx - 0.083, H - 0.164, az.some(a => a[1] < 0) ? cz - L : cz - r - 0.06, cx + 0.083, H - 0.004, az.some(a => a[1] > 0) ? cz + L : cz + r + 0.06, 0.012, { s: 0.7 });
  // (the knee braces, pegged, at 45 degrees)
  for (const [dx, dz] of arms) {
    const b = [dz ? 1 : 0, 0, dx ? 1 : 0], n = [dx * Math.SQRT1_2, -Math.SQRT1_2, dz * Math.SQRT1_2], P = (u, y) => [cx + dx * u, y, cz + dz * u];
    const half = 0.045, at = (p, k) => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];
    beamGeo(B, at(P(r - 0.02, H - 0.16 - 0.36), -half), at(P(0.44, H - 0.16 + 0.02), -half), b, n, 0.085, half * 2);
    const q = P(r + 0.001, H - 0.16 - 0.3), w = 0.016;
    F.box(q[0] - (dx ? 0.006 : w), q[1] - w, q[2] - (dz ? 0.006 : w), q[0] + (dx ? 0.006 : w), q[1] + w, q[2] + (dz ? 0.006 : w));
  }
  if (!arms.length) B.roundBox(cx - r - 0.025, H - 0.1, cz - r - 0.025, cx + r + 0.025, H, cz + r + 0.025, 0.02, { s: 0.7 });
}

// ---------- floors ----------
// Under a wall or a door, the floor only covers the inner side (clip: [x0, x1, y0, y1] from the centre)
export const FLOOR_H = 0.03;   // how much the plank or stone floor rises (the path, less)
export function floorTile(scene, tx, ty, id, emit) {
  const clip = scene.floorClip?.(tx, ty) || [-0.5, 0.5, -0.5, 0.5], cx = tx + 0.5, cz = ty + 0.5;
  const key = id === 'tile_floor' ? 'floor_tiles' : id === 'suelo_piedra' ? 'floor_piedra' : id === 'camino' ? (PUDDLES && !scene.roofAt?.(tx, ty) ? 'floor_camino_wet' : 'floor_camino') : 'floor_madera', h = id === 'camino' ? 0.02 : FLOOR_H;
  const B = emit(key, 'floor'), x0 = cx + clip[0], x1 = cx + clip[1], z0 = cz + clip[2], z1 = cz + clip[3];
  // (the plank floor is looked at with its texture at 2 m: twelve rows)
  const u = id === 'suelo_madera' ? 0.5 : id === 'tile_floor' ? 1 / TILE_M : 1;
  B.quad([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], [0, 1, 0], [[x0 * u, -z1 * u], [x1 * u, -z1 * u], [x1 * u, -z0 * u], [x0 * u, -z0 * u]]);
  // Edges (in case the border shows)
  const E = emit(key, 'floor');
  E.box(x0, 0, z0, x1, h, z1, { skip: 'py ny' });
}

// ---------- the upper floor one builds (world/storey.js) ----------
// One tile of it: its boards at UP_H, their underside (the ceiling of the room below) on a joist, and a railing on its open
// edges (mask: 1 +x, 2 −x, 4 +y, 8 −y). Over a stairs (mask 'h') nothing: it is open. All of it fades as the roof does
export function upperTile(tx, ty, mask, emit, id) {
  if (mask === 'h') return;
  if (id === 'iron_balcony' || id === 'wood_balcony') return balconyTile(tx, ty, mask, emit, id === 'wood_balcony');   // (citypieces3d.js)
  const x0 = tx, x1 = tx + 1, z0 = ty, z1 = ty + 1, top = UP_H, bot = UP_H - UP_SLAB;
  emit('floor_madera', 'roof').quad([x0, top, z1], [x1, top, z1], [x1, top, z0], [x0, top, z0], [0, 1, 0], [[x0 * 0.5, -z1 * 0.5], [x1 * 0.5, -z1 * 0.5], [x1 * 0.5, -z0 * 0.5], [x0 * 0.5, -z0 * 0.5]]);
  emit('timber', 'roof').box(x0, bot, z0, x1, top - 0.002, z1, { skip: 'py' });
  emit('frame', 'roof').box(x0, bot - 0.14, z0 + 0.44, x1, bot, z0 + 0.56, { skip: 'py' });
  if (!mask) return;
  const R = emit('frame', 'roof'), P = 0.07, rh = top + RAIL_H;
  for (const [bit, alongZ, X0, X1, Z0, Z1] of [[1, true, x1 - 0.08, x1 - 0.02, z0, z1], [2, true, x0 + 0.02, x0 + 0.08, z0, z1], [4, false, x0, x1, z1 - 0.08, z1 - 0.02], [8, false, x0, x1, z0 + 0.02, z0 + 0.08]]) {
    if (!(mask & bit)) continue;
    R.box(X0, rh - 0.06, Z0, X1, rh, Z1); R.box(X0 + 0.01, top + 0.42, Z0, X1 - 0.01, top + 0.47, Z1);
    for (const f of [0, 0.5 - P / 2, 1 - P]) { if (alongZ) R.box(X0, top, z0 + f, X1, rh - 0.06, z0 + f + P); else R.box(x0 + f, top, Z0, x0 + f + P, rh - 0.06, Z1); }
  }
}

// ---------- roofs ----------
// A roof region: joined tiles with a roof. The height of each corner by its distance (maximum
// metric) to the region's edge, as in the game: so it rises hipped from the eave with the hips at 45°
export function roofRegion(scene, tiles, regionKey) {
  const pitch = roofPitch(scene, tiles), shape = roofShape(tiles, null, pitch), LV = ROOF.level * pitch, slab = pitch < 1;
  if (shape.gable) return gableRoof(scene, tiles, regionKey, shape);
  const M = baseMaterials(), set = new Set(tiles.map(([x, y]) => `${x},${y}`)), has = (x, y) => set.has(`${x},${y}`);
  const edges = [];
  for (const [x, y] of tiles) {
    if (!has(x, y - 1)) edges.push([x, y, x + 1, y]);
    if (!has(x, y + 1)) edges.push([x, y + 1, x + 1, y + 1]);
    if (!has(x - 1, y)) edges.push([x, y, x, y + 1]);
    if (!has(x + 1, y)) edges.push([x + 1, y, x + 1, y + 1]);
  }
  const dist = (px, py) => { let best = Infinity; for (const e of edges) { const d = Math.max(Math.max(e[0] - px, 0, px - e[2]), Math.max(e[1] - py, 0, py - e[3])); if (d < best) best = d; } return Math.min(best, ROOF.cap); };
  const memo = new Map(), H = (x, y) => { const k = `${x},${y}`; if (!memo.has(k)) memo.set(k, dist(x, y)); return memo.get(k); };
  // The edge corners stick outward (eave) and drop with the slope
  const off = (vx, vy) => {
    let sx = 0, sy = 0;
    for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) if (!has(vx + dx, vy + dy)) { sx += dx + 0.5; sy += dy + 0.5; }
    const m = Math.max(Math.abs(sx), Math.abs(sy));
    return m ? [(sx / m) * ROOF.over, (sy / m) * ROOF.over] : [0, 0];
  };
  const byMat = new Map(), soffit = new Builder(), fascia = new Builder(), GR = glassRoof(scene, shape);
  const top = (x, z, lvl) => WALL_H + ROOF.thick + lvl * LV;
  const V = (vx, vy, lvl) => { const [ox, oy] = lvl === 0 ? off(vx, vy) : [0, 0], drop = lvl === 0 && (ox || oy) ? ROOF.over * LV : 0; return [vx + ox, top(0, 0, lvl) - drop, vy + oy]; };
  const chimneys = [];
  for (const [x, y] of tiles) {
    const raw = scene.at('roof', x, y);
    GR.infill(x, y, false);
    if (GlassRoof.is(raw)) { hipGlass(GR, x, y, V, H, top, has); continue; }
    const id = M.roofs[raw] ? raw : 'tejado_rojo', B = byMat.get(id) || byMat.set(id, new Builder()).get(id);
    wornTile(scene, x, y, B, soffit, fascia);
    const nw = V(x, y, H(x, y)), ne = V(x + 1, y, H(x + 1, y)), se = V(x + 1, y + 1, H(x + 1, y + 1)), sw = V(x, y + 1, H(x, y + 1)), c = [x + 0.5, top(0, 0, H(x + 0.5, y + 0.5)), y + 0.5];
    for (const tri of [[nw, ne, c], [ne, se, c], [se, sw, c], [sw, nw, c]]) {
      addRoofTri(B, tri);
      addRoofTri(soffit, tri.map(p => [p[0], p[1] - ROOF.thick, p[2]]), true);
    }
    // The eave's edge on the sides with no neighbour
    for (const [a, b, open] of [[nw, ne, !has(x, y - 1)], [ne, se, !has(x + 1, y)], [se, sw, !has(x, y + 1)], [sw, nw, !has(x - 1, y)]]) {
      if (!open) continue;
      const a2 = [a[0], a[1] - ROOF.thick, a[2]], b2 = [b[0], b[1] - ROOF.thick, b[2]], mid = [(a[0] + b[0]) / 2 - (x + 0.5), 0, (a[2] + b[2]) / 2 - (y + 0.5)], l = Math.hypot(mid[0], mid[2]) || 1;
      fascia.quadN(a2, b2, b, a, [mid[0] / l, 0, mid[2] / l], [[0, 0], [1, 0], [1, 0.14], [0, 0.14]]);
    }
    const [under, rot] = parsePlaced(scene.at('placed', x, y) || '');
    if (under === 'chimenea') chimneys.push([x + 0.5, y + 0.5, top(0, 0, H(x + 0.5, y + 0.5)), rot]);
  }
  const g = new THREE.Group();
  for (const [id, B] of byMat) g.add(B.mesh(M.roofs[id]));
  if (!soffit.empty) g.add(soffit.mesh(slab ? placeMat('ashlarG') : M.soffit));
  if (!fascia.empty) g.add(fascia.mesh(slab ? placeMat('ashlarG') : M.roofEdge));
  GR.addTo(g, M.pane, M.paneIron);
  return addChimneys(g, chimneys, regionKey);
}
// The roof of a room of glass: its panes lie a little lower than tiles do
const GLASS_DROP = 0.1;
const glassRoof = (scene, shape, sink = 0) => new GlassRoof(scene, shape, ROOF.level, { wall: WALL_H, drop: ROOF.thick - GLASS_DROP + sink });
// A tile of it in a hipped roof: its four panes, a bar along each side and, where two slopes meet, along the hip
function hipGlass(GR, x, y, V, H, top, has) {
  const lo = p => [p[0], p[1] - GLASS_DROP, p[2]], c = lo([x + 0.5, top(0, 0, H(x + 0.5, y + 0.5)), y + 0.5]);
  const [nw, ne, se, sw] = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]].map(([i, j]) => lo(V(i, j, H(i, j))));
  const flat = Math.abs((nw[1] + se[1]) / 2 - c[1]) < 0.01 && Math.abs((ne[1] + sw[1]) / 2 - c[1]) < 0.01;
  if (flat) GR.face([nw, ne, se, sw]);
  else {
    for (const t of [[nw, ne, c], [ne, se, c], [se, sw, c], [sw, nw, c]]) GR.face(t);
    for (const [a, b] of [[nw, se], [ne, sw]]) if (Math.abs((a[1] + b[1]) / 2 - c[1]) < Math.abs((a === nw ? ne[1] + sw[1] : nw[1] + se[1]) / 2 - c[1]) || Math.abs(a[1] - b[1]) > 0.05) { GR.bar(a, c); GR.bar(c, b); }
  }
  GR.bar(nw, ne); GR.bar(nw, sw);
  if (!has(x + 1, y)) GR.bar(ne, se, 0.05, 0.06);
  if (!has(x, y + 1)) GR.bar(sw, se, 0.05, 0.06);
  if (!has(x - 1, y)) GR.bar(nw, sw, 0.05, 0.06);
  if (!has(x, y - 1)) GR.bar(nw, ne, 0.05, 0.06);
}
// How worn a tile of a roof is, in what is added of it from now on: its cover, its boards below and those of its edge
function wornTile(scene, x, y, B, soffit, fascia) {
  const w = LOOK[scene.wearAt ? scene.wearAt('roof', x, y) : 0];
  B.wear(w); soffit.wear(w); fascia.wear(w);
  return w;
}
// Stone chimneys with their cap, toward the back of the hearth (the wall behind it)
function addChimneys(g, chimneys, regionKey) {
  const M = baseMaterials();
  const stacks = chimneys.map(([x, z, y, rot]) => { const [fx, fz] = front(rot); return [x - fx * 0.26, z - fz * 0.26, y, fx !== 0]; });
  for (const [x, z, y, across] of stacks) {
    // (across the hearth w, backward d)
    const box = (B, w, d, y0, y1) => { const [hx, hz] = across ? [d, w] : [w, d]; B.box(x - hx, y0, z - hz, x + hx, y1, z + hz, { s: 0.6 }); };
    const B = new Builder(), S = new Builder();
    box(B, 0.36, 0.3, WALL_H, y + 1.0); box(B, 0.42, 0.36, y + 1.0, y + 1.12); box(S, 0.26, 0.22, y + 1.12, y + 1.13);
    g.add(B.mesh(M.stone), S.mesh(mat({ color: '#1e1a18' })));
  }
  g.userData = { regionKey, chimneys: stacks.map(([x, z, y]) => [x, y + 1.15, z]) };
  return g;
}
const G_EXT = { ashlarW: 'ashlarG' };   // (the gable is not tinted by vertex: the same stone, in its own material)
// (a painted wall's gable stays bare: its triangle is drawn with the roof, in untinted materials. A known gap of §2.2, paint.js)
// Gabled (rectangular regions: see world/roof.js). Everything is thought of in (u, v): u along the
// ridge and v from eave to eave. Roof slopes with the tiles in rows parallel to the eave; on the long sides, an eave that drops
// with the slope and its board; on the short ones, an overhang with its board; ridge tiles on the ridge; and the gables (the
// triangular wall above each short wall), of that wall's material and, in the half-timbered ones, with their tie beam and king
// post
export function gableRoof(scene, tiles, regionKey, S) {
  const M = baseMaterials(), byMat = new Map(), soffit = new Builder(), fascia = new Builder(), walls = new Map(), o = ROOF.over, pure = tiles.every(([x, y]) => GlassRoof.is(scene.at('roof', x, y))), GR = glassRoof(scene, S, pure ? -0.5 * ROOF.level * S.k : 0);
  const X = S.alongX, u0 = X ? S.x0 : S.y0, u1 = X ? S.x1 : S.y1, v0 = X ? S.y0 : S.x0, v1 = X ? S.y1 : S.x1;
  // (of stone slabs: low, thicker, and of stone under the eaves too, with its cornice)
  const slab = S.k < 1, LV = ROOF.level * S.k, TH = slab ? ROOF.slabThick : ROOF.thick, OV = slab ? ROOF.slabOver : o;
  const lvl = v => Math.max(0, Math.min(v - v0, v1 - v, ROOF_CAP)), top = v => WALL_H + TH + lvl(v) * LV;
  const P = (u, y, v) => (X ? [u, y, v] : [v, y, u]), N = (nu, nv) => (X ? [nu, 0, nv] : [nv, 0, nu]);
  const V = (u, v) => { const eu = u === u0 ? -OV : u === u1 ? OV : 0, ev = v === v0 ? -OV : v === v1 ? OV : 0; return P(u + eu, top(v) - (ev ? OV * LV : 0), v + ev); };
  const down = p => [p[0], p[1] - TH, p[2]];
  // (the glass: all of glass, from wall to wall, its eaves on them; else as the tiles, with their eaves)
  const GB = pure ? [u0 + 0.5, u1 - 0.5, v0 + 0.5, v1 - 0.5] : [u0, u1, v0, v1], sink = pure ? 0.5 * LV : 0;
  const GA = (u, v) => { if (!pure) { const p = V(u, v); p[1] -= GLASS_DROP; return p; } return P(u, top(v) - sink - GLASS_DROP, v); };
  const chimneys = [], count = new Map();
  const gables = [];   // (the wall each stands on, and how worn it is drawn)
  let all = 0;   // (how worn its tiles are, all together: the ridge, like most of them)
  for (const [x, y] of tiles) {
    const raw = scene.at('roof', x, y), tu = X ? x : y, tv = X ? y : x;
    if (GlassRoof.is(raw)) { count.set(raw, (count.get(raw) || 0) + 1); gableGlass(GR, GA, tu, tv, ...GB, (v0 + v1) / 2); GR.infill(x, y, false); continue; }
    const id = M.roofs[raw] ? raw : 'tejado_rojo', B = byMat.get(id) || byMat.set(id, new Builder()).get(id);
    GR.infill(x, y, false);
    all += wornTile(scene, x, y, B, soffit, fascia);
    count.set(id, (count.get(id) || 0) + 1);
    for (const va of [tv, tv + 0.5]) {
      const vb = va + 0.5, a = V(tu, va), b = V(tu + 1, va), c = V(tu + 1, vb), d = V(tu, vb);
      for (const tri of [[a, b, c], [a, c, d]]) { addRoofTri(B, tri); addRoofTri(soffit, tri.map(down), true); }
      // The overhang's board on the short sides
      for (const [u, s] of [[u0, -1], [u1, 1]]) if ((s < 0 ? tu : tu + 1) === u) { const p = V(u, va), q = V(u, vb); fascia.quadN(down(p), down(q), q, p, N(s, 0), [[0, 0], [0.5, 0], [0.5, 0.14], [0, 0.14]]); }
    }
    // The eave's board on the long sides
    for (const [v, s] of [[v0, -1], [v1, 1]]) if ((s < 0 ? tv : tv + 1) === v) { const p = V(tu, v), q = V(tu + 1, v); fascia.quadN(down(p), down(q), q, p, N(0, s), [[0, 0], [1, 0], [1, 0.14], [0, 0.14]]); }
    const [under, rot] = parsePlaced(scene.at('placed', x, y) || '');
    if (under === 'chimenea') chimneys.push([x + 0.5, y + 0.5, top(tv + 0.5), rot]);
  }
  // Ridge: a row of tiles along the ridge (unless the flat part of very wide houses cuts it)
  const mid = (v0 + v1) / 2, main = [...count].sort((p, q) => q[1] - p[1])[0][0];
  if (lvl(mid) < ROOF_CAP && GlassRoof.is(main)) GR.bar(GA(GB[0] - (pure ? 0 : OV), mid).map((q, i) => q + (i === 1 ? 0.05 : 0)), GA(GB[1] + (pure ? 0 : OV), mid).map((q, i) => q + (i === 1 ? 0.05 : 0)), 0.1, 0.06);
  else if (lvl(mid) < ROOF_CAP) { const ridge = byMat.get(main).wear(all / tiles.length), y = top(mid), [a, b] = [P(u0 - OV, y - 0.03, mid - 0.13), P(u1 + OV, y + (slab ? 0.06 : 0.09), mid + 0.13)]; ridge.box(Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2]), { skip: 'ny' }); }
  // Gables, over the short walls (half a tile from the edge, through its centre), from eave to eave
  const wall = key => walls.get(key) || walls.set(key, new Builder()).get(key);
  for (const [uc, s] of [[u0 + 0.5, -1], [u1 - 0.5, 1]]) {
    let at = X ? scene.at('placed', Math.floor(uc), Math.floor(mid)) : scene.at('placed', Math.floor(mid), Math.floor(uc)), wx = Math.floor(X ? uc : mid), wy = Math.floor(X ? mid : uc);
    if (!at) for (let k = 1; k < 4 && !at; k++) { const v = Math.floor(mid) - k, q = X ? scene.at('placed', Math.floor(uc), v) : scene.at('placed', v, Math.floor(uc)); if (q === 'stone_column') { at = q; if (X) wy = v; else wx = v; } }   // (a portico: over its columns)
    let id = at === 'stone_column' ? 'ashlar_wall' : at && parsePlaced(at)[0];
    if (at && !EXTERIOR[id]) for (const d of [1, -1, 2, -2]) { const v = Math.floor(mid) + d, q = X ? scene.at('placed', Math.floor(uc), v) : scene.at('placed', v, Math.floor(uc)); if (q === 'ashlar_wall' || q === 'limewash_wall') { id = q; break; } }   // (a door or a window in the middle of one of those walls)
    // (over a glass wall, panes: every piece of that end, its doors too; a glass roof that goes out past its walls has no gable)
    if (!at && GlassRoof.is(X ? scene.at('roof', Math.floor(uc), Math.floor(mid)) : scene.at('roof', Math.floor(mid), Math.floor(uc)))) continue;
    if (isGlass(id)) { for (let v = v0; v < v1; v++) { const gx = X ? Math.floor(uc) : v, gy = X ? v : Math.floor(uc); if (scene.at('placed', gx, gy) !== 'glass_wall') GR.infill(gx, gy, true); } continue; }
    const ext = G_EXT[EXTERIOR[id]] || EXTERIOR[id] || 'plaster', inner = G_EXT[INNER[id]] || 'plaster', a = v0 + 0.5, b = v1 - 0.5, stage = scene.wearAt ? scene.wearAt('placed', wx, wy) : 0, W = LOOK[stage];
    gables.push([wx, wy, stage]);
    const under = v => top(v) - TH, face = (key, uf, n) => { const B = wall(key); for (let v = a; v < b - 1e-6; v += 0.5) { const w = Math.min(b, v + 0.5); B.quadN(P(uf, WALL_H, v), P(uf, WALL_H, w), P(uf, under(w), w), P(uf, under(v), v), N(n, 0), [[v, WALL_H], [w, WALL_H], [w, under(w)], [v, under(v)]]); } };
    wall(ext).wear(W); face(ext, uc + s * T, s); wall(inner).wear(W * INSIDE); face(inner, uc - s * T, -s); wall(ext).wear(W);
    // (the end edges, by the eave)
    for (const [v, n] of [[a, -1], [b, 1]]) wall(ext).quadN(P(uc - T, WALL_H, v), P(uc + T, WALL_H, v), P(uc + T, under(v), v), P(uc - T, under(v), v), N(0, n), [[0, 0], [0.24, 0], [0.24, under(v) - WALL_H], [0, under(v) - WALL_H]]);
    if (framed(id || 'muro_entramado') && ext === 'plaster') {
      // Tie beam below and king post up to the ridge, outside
      const k = uc + s * (T + 0.04), B = wall('timber').wear(W), lo = Math.min(uc + s * T, k), hi = Math.max(uc + s * T, k);
      const box3 = (pa, pb) => B.box(Math.min(pa[0], pb[0]), Math.min(pa[1], pb[1]), Math.min(pa[2], pb[2]), Math.max(pa[0], pb[0]), Math.max(pa[1], pb[1]), Math.max(pa[2], pb[2]));
      box3(P(lo, WALL_H, a), P(hi, WALL_H + 0.14, b));
      box3(P(lo, WALL_H + 0.14, mid - 0.07), P(hi, under(mid) - 0.02, mid + 0.07));
    }
  }
  const g = new THREE.Group();
  for (const [id, B] of byMat) g.add(B.mesh(M.roofs[id]));
  if (slab) {
    // The cornice: a moulding under the eaves, all along the long sides, over the wall or the columns' entablature
    for (const [v, s] of [[v0, 1], [v1, -1]]) { const a = P(u0 - 0.06, WALL_H - 0.02, v - s * OV * 0.45), b = P(u1 + 0.06, WALL_H + 0.16, v + s * 0.62); fascia.box(Math.min(a[0], b[0]), a[1], Math.min(a[2], b[2]), Math.max(a[0], b[0]), b[1], Math.max(a[2], b[2])); }
  }
  if (!soffit.empty) g.add(soffit.mesh(slab ? placeMat('ashlarG') : M.soffit));
  if (!fascia.empty) g.add(fascia.mesh(slab ? placeMat('ashlarG') : M.roofEdge));
  GR.addTo(g, M.pane, M.paneIron);
  for (const [key, B] of walls) if (!B.empty) g.add(B.mesh(M[key] || placeMat(key)));
  addChimneys(g, chimneys, regionKey).userData.gables = gables;
  return g;
}

// A tile of a glass roof of two slopes: its panes (half a tile wide), the bars between them up the slope, a purlin across and,
// at its edges, the gutter and the last bar. Where the ridge runs through the middle of the tile, half and half. at(u, v): the
// point of the glass; [U0, U1] × [V0, V1]: how far it goes (a roof all of glass ends on its walls, half a tile in: no eaves)
function gableGlass(GR, at, tu, tv, U0, U1, V0, V1, ridge) {
  const ua = Math.max(tu, U0), ub = Math.min(tu + 1, U1), va = Math.max(tv, V0), vb = Math.min(tv + 1, V1);
  if (ua >= ub - 1e-6 || va >= vb - 1e-6) return;
  const vs = ridge > va + 1e-6 && ridge < vb - 1e-6 ? [va, ridge, vb] : [va, vb], um = (ua + ub) / 2;
  for (let i = 0; i + 1 < vs.length; i++) {
    const a = at(ua, vs[i]), b = at(ub, vs[i]), c = at(ub, vs[i + 1]), d = at(ua, vs[i + 1]), m0 = at(um, vs[i]), m1 = at(um, vs[i + 1]);
    GR.face([a, m0, m1, d]); GR.face([m0, b, c, m1]);
    GR.bar(a, d); GR.bar(m0, m1, 0.016, 0.03);
    if (ub === U1) GR.bar(b, c, 0.04, 0.05);
    if (ua === U0) GR.bar(a, d, 0.04, 0.05);
    if (vs[i] === V0) GR.bar(a, b, 0.07, 0.07); else if (vs[i] === tv) GR.bar(a, b, 0.016, 0.03);
    if (vs[i + 1] === V1) GR.bar(d, c, 0.07, 0.07);
  }
}

// A roof triangle, with the tiles in rows parallel to the eave (u along, v uphill). On
// top it faces up; the underside (under), down
export function addRoofTri(B, [a, b, c], under = false) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
  let n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
  const nl = Math.hypot(...n) || 1; n = n.map(v => v / nl);
  // With this order the face looks toward n: if it is not where it should, it is flipped
  if ((n[1] >= 0) === under) { [b, c] = [c, b]; n = n.map(v => -v); }
  // Uphill: the plan direction in which the top face rises
  const up = under ? n.map(v => -v) : n;
  let gx = -up[0], gz = -up[2];
  const gl = Math.hypot(gx, gz);
  if (gl < 1e-4) { gx = 0; gz = 1; } else { gx /= gl; gz /= gl; }
  const slope = Math.hypot(1, ROOF.level);
  const uv = p => [p[0] * -gz + p[2] * gx, (p[0] * gx + p[2] * gz) * slope];
  B.tri(a, b, c, n, [uv(a), uv(b), uv(c)]);
}

// Landscape for the pictures
export { FLOWER };
