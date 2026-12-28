// The scene of the outside world: the planet (see planet.js), in chunks. It offers objects, entities and collisions. Everything in the world goes on the grid of tiles: what the
// player builds (deltas) and what is fixed in the village and the hamlets (the "base layer", which cannot be removed). The chunks are
// stored by their number within the planet; the ones beyond the seam (to see them and collide with them from the
// other side) are the same ones, shifted by one turn. Nothing is built off the planet.
import { INN } from './inn.js';
import { STAIRS, UPPER, UP_H, UP_NEAR, UNDER, stairOf, stairCovers, stairColliders, stairAt, railMask, railColliders, LADDER, SCAFFOLD, ladderColliders, scaffoldColliders, STOREYS, upField as storeyField, upKey, splitUp, liftCollider } from './storey.js';
import { clamp, ihash } from '../util.js';
import { apagada } from '../opciones.js';
const DOOR_RAIL = !apagada('planta2');   // (a doorway up on an upper floor with nothing outside: a railing across it, world/storey.js)
import { groundSmooth, grassKeep, groundOf } from './ground.js';
import { WorldGen, CHUNK, GRASS_REGROW, flowerShows } from './gen.js';
import { HOME_H } from './homeat.js';
import { TAVERN, inYard, buildVillage, NILO, inBounds, isGrass, inOwnHouse, inVillageHouse, townDigWhy, villageLand, pondDist, HOUSES, houseWho } from './village.js';
// Why the village says no there, said: «Es terreno del pueblo: …» (townDigWhy's key, with '|name' when it has one)
export const villageWhy = why => { const [k, name] = why.split('|'), h = k === 'why.dig.house' && Object.values(HOUSES).find(q => q.name === name); return tr('why.village_land', { why: tr(k, { name: h ? houseWho(h, tr) : name }) }); };
// (the village's land, but your house and the inside of the village's: tile tx, ty)
const townLand = (tx, ty) => villageLand(tx, ty) && !inOwnHouse(tx + 0.5, ty + 0.5) && !inVillageHouse(tx + 0.5, ty + 0.5);
import { B, BIOMES, WATER_Y, stoneOf, lookSeason } from './biomes.js';
import { ITEMS, CHESTS, FIRE_MS, modernSlots } from '../items.js';
import '../buildables.js';   // (LEGACY_ITEMS with the furniture: on the server too)
import { extraTiles, LONG, BED_BACK, HEARTH_BACK, GLOW, LIGHT, front, SIDE, rugRect, RUG_SIZES, TABLE_SIZES, TABLES, TUCK } from '../art/stations.js';
import { feedModel, compostModel } from '../soil.js';
import { scarecrowModel } from '../pests.js';
import { troughModel, tubModel } from '../troughs.js';
import { FELL_TREES, CUT_H } from '../felling.js';
import { solidsOf, hull, placeBoxes, bounds, aabb, sat, hitsCircle, distTo, obb, dirOf, sideOf, SOLIDS, CANOPY } from './fit.js';
import { SHELTER } from '../coachstop.js';
import { BARROW, BULKY, barrowKey, randomId, CART, cartKey } from '../carry-items.js';
import { Gore } from '../quality.js';
import { wallRuns, WINDOW_Z, T } from '../art/build.js';
import { GLASS_ROOF } from '../greenhouse.js';
import { PIECES, layerOf, parsePlaced, fenceReach, fenceJoins, fenceRailJoins, gatePair, pipeSides, pipeMask, isDeck } from '../pieces.js';
import { supportOn, roofWhy, frameOk } from '../structure.js';
import { Person } from '../entities.js';
import { Profile } from '../accounts.js';
import { wrapIndex, inPlanet, dxOf, wrapX, HALF, H as PLANET_H, NORTH } from './planet.js';
import { roofShape, roofPitch } from './roof.js';
import { watchtower, halfOf, towerColliders, lighthouseColliders, bellColliders, HALF_SIDE, MOST_HALF, TOWER } from './tower.js';
import { deckHeight, deckBox, deckColliders, JETTY_Y, TIMBER_L } from './hamlets.js';
import { t as tr } from '../i18n.js';   // (as tr: t is a common local name here)
import { tavernBlueprint, bathhouseBlueprint } from './blueprints.js';
import { BUILDABLE } from '../buildables.js';
import { paintable, trimmable } from '../paint.js';
import { WRECK_ON, WOOD_FENCES } from '../wreckrules.js';
import { boatKind } from '../boats.js';
import { waterY, waterLift } from './rivers.js';

const WADE_MAX = 0.5;   // (see blocked)
const GROUND_RECTS = 8;   // (the ground rectangles kept: groundChanged, groundMoved)

// A chunk's things seen from the other side of the seam: the same, shifted off tiles in x
const X_KEYS = new Set(['x', 'x0', 'x1', 'cx']);
const padCurve = d => (d >= PAD_R ? 1 : d <= 1.2 ? 0 : ((d - 1.2) / (PAD_R - 1.2)) ** 2 * (3 - 2 * (d - 1.2) / (PAD_R - 1.2)));
const PAD_R = 7, NO_TILES = [];   // (the levelling around what was built before: see padK)
// The height of what is built (see levelFor): in steps of LV_STEP; a tile joins the height of its neighbours if
// they are no more than LV_JOIN above it (so a house on a slope stays at one height, on its foundation)
const LV_STEP = 0.25, LV_JOIN = 1.5;
// What is dug with the shovel (see digH): each block is DIG_H (two steps of what is built, so what is put in a hole
// lands right on its floor); one digs down to DIG_DOWN blocks and piles up to DIG_UP above the ground there
export const DIG_H = 0.5, DIG_DOWN = 16, DIG_UP = 3;
// The well goes on a tile dug at least WELL_DOWN blocks (see fitWell). Its model, 'pozo:n', goes down n steps of
// LV_STEP from its rim to the bottom of what is dug (wellModel)
export const WELL_DOWN = 5;
// The wells: the small one (pozo, one tile) and the big one (big_well: 2 × 2 tiles, all dug WELL_DOWN blocks or more; its
// model is the small one twice as wide, see three/models.js, wellStretch). It is kept in its anchor tile, the one with the
// lowest x and y (see wellOf). n: tiles a side; low: its boxes under this height are what you bump into (the roof flies
// over the tiles around); mouth: half the side of its open mouth, from its centre; water: how far its water is under the slab
export const WELLS = { pozo: { n: 1, low: 1, mouth: 0.34, water: 1.1 }, big_well: { n: 2, low: 1.2, mouth: 0.68, water: 1.32 } };
export const wellSpec = id => (id && Object.hasOwn(WELLS, id) ? WELLS[id] : null);
// (the other tiles of an n × n well, from its anchor)
const wellTiles = n => { const out = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (i || j) out.push([i, j]); return out; };
// The other tiles of what takes a square: a big well's (its anchor has the lowest x and y) or a watchtower's (its anchor is the
// middle one). They have its height and nothing else; the rest, none
const squareTiles = h => { const out = []; for (let j = -h; j <= h; j++) for (let i = -h; i <= h; i++) if (i || j) out.push([i, j]); return out; };
const TOWER_TILES = { [HALF_SIDE]: squareTiles(HALF_SIDE), 1: squareTiles(1), [MOST_HALF]: squareTiles(MOST_HALF) };
const wideTiles = id => (watchtower(id) ? TOWER_TILES[halfOf(watchtower(id))] : wellTiles(wellSpec(id)?.n || 1));
// ---------- the jetty and the stone bridge one builds ----------
// What one walks on over the water (hamlets.js, deckHeight): how many tiles long; its anchor is the jetty's near end or the bridge's middle.
// Its tiles have its height (d.lvl), like a big well's
// The timber bridge, as long as it has to be (TIMBER_L): which one, with its turn (the number after the @: a quarter turn and, from 4 on,
// the next length)
const DECKS = { jetty: { L: 8 }, stone_bridge: { L: 9 }, timber_bridge: { L: 5, all: TIMBER_L } };
export const deckSpec = id => (id && Object.hasOwn(DECKS, id) ? DECKS[id] : null);
export const deckOfId = (id, tx, ty, rot) => ({ kind: id, x: tx + 0.5, y: ty + 0.5, yaw: ((rot || 0) % 4) * Math.PI / 2, L: DECKS[id].all ? DECKS[id].all[Math.min(3, (rot || 0) >> 2)] : DECKS[id].L });
// (its tiles: those whose middle is on it, and the jetty's own)
function deckTiles(d) {
  const [x0, y0, x1, y1] = deckBox(d), out = [];
  for (let y = Math.floor(y0); y <= y1; y++) for (let x = Math.floor(x0); x <= x1; x++) { const h = deckHeight(d, x + 0.5, y + 0.5); if (h !== null) out.push([x, y, h]); }
  return out;
}
// A watchtower stands on ground that rises TOWER_SLOPE at most from side to side; its base goes down this far under the lowest
const TOWER_SLOPE = 1.25, TOWER_ROOT = 3;
const wellModel = (lvl, dig, id = 'pozo') => (typeof lvl === 'number' && typeof dig === 'number' && lvl > dig ? `${id}:${Math.min(80, Math.round((lvl - dig) / LV_STEP))}` : id);
// Where one can dig: in earth and grass (not in sand, rock, snow or water), and not on rock slopes
// (how much the tile rises from one corner to another: the ground paints rock from a slope of 0.62)
const DIG_BIOMES = new Set([B.MEADOW, B.FOREST, B.PINES, B.SWAMP]), DIG_STEEP = 0.6;
// The animal houses with a door, and from their centre to where one goes in (as FRONT and DOORS in ranch.js): in front, in
// the village, nobody digs (see animalDoorOn)
const ANIMAL_DOOR = { gallinero: 2.15, establo: 2.25, conejera: 1 };
// The signature of a chunk's digging (to know whether it changed, here or from the network). With the wells (a p): the
// water of what is dug does not go into them (see reflood) and, when one is put or removed, it is looked at again
const wellIn = (d, k) => { const v = d.placed?.[k]; return !!v && !!wellSpec(v.split('@')[0]); };   // (a big well, in its anchor tile: the other three, see reflood)
// The fires of a chunk (d.fire, d.up_fire; a cave's state.fire) burnt out more than a day ago: forgotten, so the saves do not
// keep every one ever lit. Whether anything went (to be saved so), when a chunk is loaded or saved: game.js flush
const FIRE_KEEP = 864e5;
export function pruneFires(d, now = Date.now()) {
  let gone = false;
  for (const f of Object.keys(d || {})) {
    const [n, base] = splitUp(f), F = d[f];
    if (base !== 'fire') continue;
    if (!F || typeof F !== 'object') continue;
    const P = d[storeyField(n, 'placed')];   // (not an old lamp's: nothing noted there means full, src/lampoil.js)
    for (const k in F) if (typeof F[k] === 'number' && F[k] < now - FIRE_KEEP && !(typeof P?.[k] === 'string' && P[k].startsWith('lampara'))) { delete F[k]; gone = true; }
  }
  return gone;
}
// A fire lit one floor up by a game of before 2026-12-13.40 was kept with the ground's (d.fire): put with its storey's, d.up_fire,
// so it is alight there. Only one still burning, with no fire of the ground's on its tile. Whether anything was moved
const burns = v => typeof v === 'string' && !!FIRE_MS[v.split('@')[0]];
export function liftFires(d, now = Date.now()) {
  let moved = false;
  if (!d?.fire || !d.up_placed) return false;
  for (const k in d.fire) {
    if (!(d.fire[k] > now) || !burns(d.up_placed[k]) || burns(d.placed?.[k]) || d.up_fire?.[k] !== undefined) continue;
    (d.up_fire ||= {})[k] = d.fire[k]; delete d.fire[k]; moved = true;
  }
  return moved;
}
const digSigOf = d => (d?.dig ? Object.entries(d.dig).map(([k, h]) => k + ':' + h + (wellIn(d, k) ? 'p' : '')).join(';') : '');
// Water in what is dug (see reflood): a hole fills if its bottom is more than FLOOD_MIN under the water (WATER_Y) and
// it touches real water, or dug ground that already has water; at most FLOOD_REACH tiles from it following the digging,
// and at most FLOOD_MAX tiles with water in the whole world (a huge pond
// stays half full, the same in every game: see reflood)
const FLOOD_MIN = 0.01, FLOOD_REACH = 256, FLOOD_MAX = 4096;
// How far the boat's hull reaches from its centre (actors.js, boatModel: 1.15 at the bow; see boatFits)
const BOAT_HULL = 1.15, STILL_BOAT = 0.3;   // (STILL_BOAT: m of a dell's pond's water it needs to float: boatWater)
// The wheelbarrow's boxes (barrow.js): always the empty one's, whatever it carries (three/models.js gives them; until it does,
// its footprint as one box)
const BARROW_BOX = [[-BARROW.WIDTH / 2, 0, -BARROW.LEN / 2, BARROW.WIDTH / 2, 0.7, BARROW.LEN / 2]];
export const barrowSolids = () => SOLIDS.of?.(BARROW.ID) || BARROW_BOX;
// The horse cart's (cart.js), the same way: its bed and its wheels, never its shafts (one walks over them, and its horse
// stands between them)
const CART_BOX = [[-CART.HUB, 0, CART.BED_Z0, CART.HUB, CART.BED_Y + CART.BED_H, CART.BED_Z1]];
export const cartSolids = () => SOLIDS.of?.(CART.ID) || CART_BOX;
export const vehicleSolids = id => (id === CART.ID ? cartSolids() : id === BARROW.ID ? barrowSolids() : null);
// The key of a tile of the planet (a number: the water map is looked up on every step of everyone)
const fkey = (tx, ty) => (wrapX(tx) + HALF) * PLANET_H + (ty - NORTH);
function shifted(v, off) {
  if (Array.isArray(v)) return v.map(e => (e && typeof e === 'object' ? shifted(e, off) : e));
  const o = {};
  for (const [k, e] of Object.entries(v)) {
    if (typeof e === 'number' && X_KEYS.has(k)) o[k] = e + off;
    else if (k === 'tile' && Array.isArray(e)) o[k] = [e[0] + off, e[1]];
    else if (k === 'fx' && Array.isArray(e)) o[k] = e.map(v => v + off);
    else if (e && typeof e === 'object' && Object.getPrototypeOf(e) === Object.prototype || Array.isArray(e)) o[k] = shifted(e, off);
    else o[k] = e;
  }
  return o;
}

export const NILO_LOOK = { sex: 'chico', skin: '#8a5234', hair: '#c8c4cc', eyes: '#6a3a1e', cloth: '#4a9a4a', pants: '#3a4a6a', hairStyle: 'corto', outfit: 'tunica', beard: true };

// ---------- the storey over an upper floor (world/storey.js) ----------
// The world one floor up: the same chunks, with their own layers in them (up_placed, up_roof, up_closed…; a free thing's place, in
// pos under 'up_placed:x,y'). Through it, the code of the ground floor builds, draws and collides what is up there: its delta()
// gives each chunk's data seen from up there (UP_FIELD), and its contentFor what is built up there only: one's own and the
// village's storeys (village.upBuilt: the inn's), no nature
const UP_FIELD = { placed: 'up_placed', roof: 'up_roof', chest: 'up_chest', closed: 'up_closed', off: 'up_off', hang: 'up_hang', rug: 'up_rug', barrow: 'up_barrow', fire: 'up_fire', signs: 'up_signs' };
const UP_SHARED = new Set(['v', 'lvl']), UP_NONE = Object.freeze({}), UP_EMPTY = new Set(['tilled', 'removed', 'floor', 'dig']);   // (gone is its own: up_gone, what of the village's storey one took down)
const upField = k => UP_FIELD[k] || 'up_' + k;
function upPos(d) {
  d.pos ||= {};
  return new Proxy(d.pos, { get: (t, k) => (typeof k === 'string' ? t['up_' + k] : t[k]), set: (t, k, v) => { t['up_' + k] = v; return true; }, has: (t, k) => ('up_' + k) in t, deleteProperty: (t, k) => delete t['up_' + k] });
}
function upView(d) {
  return new Proxy(d, {
    get: (t, k) => {
      if (typeof k !== 'string' || UP_SHARED.has(k)) return t[k];
      if (k === 'pos') return upPos(t);
      const v = t[upField(k)];
      return v === undefined && UP_EMPTY.has(k) ? UP_NONE : v;
    },
    set: (t, k, v) => { if (typeof k !== 'string' || UP_SHARED.has(k)) t[k] = v; else if (k !== 'pos') t[upField(k)] = v; return true; },
    has: (t, k) => (typeof k !== 'string' || UP_SHARED.has(k) ? k in t : upField(k) in t),
    deleteProperty: (t, k) => (typeof k !== 'string' || UP_SHARED.has(k) ? delete t[k] : delete t[upField(k)]),
  });
}
const NO_VILLAGE = { built: {}, colliders: [] };
// What can be put up on an upper floor: furniture and stations, not what needs the ground (wells, watchtowers, decks, the
// waterwheel) nor what rolls (the wheelbarrow, the cart)
const upFits = id => !!ITEMS[id] && !wellSpec(id) && !watchtower(id) && !deckSpec(id) && !vehicleSolids(id) && id !== 'noria' && id !== 'windmill' && id !== 'plaza_fountain' && id !== 'street_lamp' && id !== 'traffic_light' && id !== SHELTER && id !== BARROW.ID && id !== CART.ID;
// W: the world, or a storey of it (one goes on top of another: storey.js STOREYS). G: the ground's; isUp: how many floors up
// Is there anything in that chunk on a storey over this one? (in the flats of the city there may be nothing on those between)
function builtOver(W, key) {
  const d = (W._ground || W).deltas.get(key), up = 'up_'.repeat((W.isUp || 0) + 1);
  for (const f in d) if (f.startsWith(up)) return true;
  return false;
}
function makeUpper(W) {
  const up = Object.create(W), views = new WeakMap(), G = W._ground || W;
  Object.assign(up, { _upper: null, _ground: G, _below: W, isUp: (W.isUp || 0) + 1, stairCache: new WeakMap(), lvlUp: false, merged: new Map(), wrapped: new Map(), layers: [], buildAnywhere: false, reserved: null });
  let upV = null, upFrom = null;   // (the village up there: its storeys, made again when the village is)
  Object.defineProperty(up, 'village', { get: () => { if (upFrom !== W.village) { upFrom = W.village; upV = { ...NO_VILLAGE, built: W.village?.upBuilt || {} }; } return upV; }, set: () => {} });
  up.setLevel = up.dropLevel = up.endBeds = () => {};   // (the levels are the ground's)
  up.delta = (cx, cy, create = false) => { const d = W.delta(cx, cy, create); if (!d) return d; let v = views.get(d); if (!v) views.set(d, (v = upView(d))); return v; };
  up.contentFor = function (cx, cy) {
    const own = wrapIndex(cx, CHUNK);
    if (own !== cx) return shifted(this.contentFor(own, cy), (cx - own) * CHUNK);
    const key = `${own},${cy}`, real = G.deltas.get(key), m = this.merged.get(key);
    if (m && m.v === (real?.v ?? -1)) return m.data;
    const V = real && this.delta(own, cy), data = (V && (V.placed || V.roof)) || this.village.built[key] || (real && (this.layers.length || builtOver(this, key))) ? this.mergeContent(own, cy, this.delta(own, cy), [], false) : EMPTY_CONTENT;
    this.merged.set(key, { v: real?.v ?? -1, data });
    if (this.merged.size > 300) this.merged.delete(this.merged.keys().next().value);
    return data;
  };
  up.colliderShapes = function (cx, cy) { return this.contentFor(cx, cy); };
  up.collidersNear = function (x, y) { const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), out = []; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const c of this.contentFor(cx + i, cy + j).colliders) out.push(c); return out; };
  // (a change up there is the chunk's: the ground's content is made again with it)
  up.touch = (cx, cy) => W.touch(cx, cy);
  up.touchAround = (tx, ty) => { W.touchAround(tx, ty); up.merged.clear(); };   // (a wall up there joins its neighbours': all made again)
  up.dropWell = up.dropDeck = up.setDeck = () => {};
  // (one floor up: on the upper floor's tiles only, where one walks; nothing on the ground's water, wells or towers matters)
  up.canPlace = function (tx, ty, id, player, rot = 0) {
    // (a roof, or another upper floor, also over the opening of a stairs)
    if (layerOf(id) === 'roof' ? !W.upperAt(tx, ty) : !W.upperWalk(tx, ty) || extraTiles(id, tx, ty, rot).some(t => !W.upperWalk(...t))) return false;
    if (layerOf(id) === 'floor' || (isDeck(id) && this.isUp >= STOREYS - 1)) return false;
    return G.canPlace.call(this, tx, ty, id, player, rot);
  };
  // (furniture up there: as below, standing on the upper floor's tiles only; what cannot go up a storey, never)
  up.fitFree = function (id, px, py, a, k, player) {
    if (!upFits(id)) return { ok: false, why: tr('build.why.upstairs'), ox: px, oy: py, a, k, model: id, cx: px, cy: py, anchor: null };
    const f = G.fitFree.call(this, id, px, py, a, k, player);
    if (f.ok) {
      const w = f.box, b = bounds(w), e = 0.03;
      if (![[w.x, w.y], [b.x0 + e, b.y0 + e], [b.x1 - e, b.y0 + e], [b.x0 + e, b.y1 - e], [b.x1 - e, b.y1 - e]].every(([x, y]) => W.upperWalk(Math.floor(x), Math.floor(y)))) Object.assign(f, { ok: false, why: tr('build.why.upper_edge') });
    }
    return f;
  };
  up.water = () => null;
  up.wellAt = () => false;
  up.towerOf = () => null;
  up.deckAt = () => null;
  return up;
}
const EMPTY_CONTENT = Object.freeze({ objects: [], colliders: [], tilled: [], flats: [], floors: [], lights: [], solids: [] });

// The stump of a tree felled (felling.js): what its chunk keeps of it, as an object of the world (the same one while it stands)
const STUMPS = new Map();
export const stumpKey = o => `${+o.x.toFixed(2)},${+o.y.toFixed(2)},${o.kind}${o.age !== undefined ? ',' + o.age.toFixed(2) : ''}`;
function stumpOf(k, a) {
  let o = STUMPS.get(k);
  if (o === undefined) {
    const [x, y, kind, age] = k.split(','), of = { kind, x: +x, y: +y };
    if (age !== undefined) of.age = +age;
    o = Number.isFinite(of.x) && Number.isFinite(of.y) && FELL_TREES.has(kind) && (age === undefined || of.age > 0) ? { kind: 'stump', of, x: of.x, y: of.y, a: Number.isFinite(a) ? a : 0, key: 'stump:' + k, col: { x: of.x, y: of.y, r: 0.24, top: CUT_H } } : null;
    if (STUMPS.size > 2000) STUMPS.clear();
    STUMPS.set(k, o);
  }
  return o;
}

// Is this collider in the way of what is put at the centre of tile (x, y), with this margin? The low part of a fence or of a
// gate goes in its tile, and reaches the edge at most (the gate's posts go right there): it is only checked up close
const LOW_MARGIN = 0.3;
function clashes(c, x, y, margin) {
  if (c.dig || c.up) return false;   // (in dug ground anything can be put: it goes at its height. Up: an upper floor's railing, up there)
  const m = c.low ? LOW_MARGIN : margin;
  return c.r !== undefined ? Math.hypot(c.x - x, c.y - y) < c.r + m : !c.rx && x > c.x0 - m && x < c.x1 + m && y > c.y0 - m && y < c.y1 + m;
}
// How the chunk notes that something that came placed is no longer there
export const goneKey = (layer, k) => (layer === 'placed' ? k : `${layer}:${k}`);
const ROOF_MAX_TILES = 900;   // most tiles in a roof region (to work out its shape)
const ROOF_MAX_LEVEL = 4;     // the highest a roof goes, in levels

// From its centre to its back, in what has a back: if there is a wall behind, it moves up against it
// (from the tile to the back of each piece of furniture, measured on its model: with a wall behind, it sticks to it)
const BACK = {
  awning: 0.55, elevator: 0.72, altar: 0.38, candle_stand: 0.28, theatre_seat: 0.28, stage_curtain: 0.09, iron_bench: 0.3,
  legend_stag_mount: 0.06, legend_boar_mount: 0.06,   // (the legends' heads on their shields: three/models.js MOUNT_BACK)
  cama: BED_BACK, cama_doble: BED_BACK, sofa: 0.42, pew: 0.36, display_shelf: 0.24, shop_counter: 0.34, desk: 0.36, cama_nino: 0.42, banera: 0.43, estanteria: 0.2, alacena: 0.28, ice_box: 0.28, encimera: 0.28, fregadero: 0.32, lavabo: 0.42, inodoro: 0.34, chimenea: HEARTH_BACK, lampara: 0.18,
  cocina: 0.38, horno: 0.44, bread_oven: 0.44, bread_shelf: 0.22, jar_shelf: 0.22, meat_counter: 0.37, drinks_fridge: 0.33, mirror_station: 0.2, cash_machine: 0.28, banco: 0.32, cantero: 0.36, yunque: 0.3, telar: 0.3, quesera: 0.24, cofre: 0.28, armario: 0.33, mueble_bano: 0.24, mesita: 0.22, comoda: 0.26, sillon: 0.42, cuadro_valle: 0.05, hunting_horn: 0.1, cuadro_mar: 0.05, cuadro_flores: 0.05, cuadro_noche: 0.05, vitrina: 0.32, cuna: 0.3, mesa: 0.42, incubadora: 0.26, maceta: 0.28, silla: 0.22,
};

// Counters join whatever is next to them (another counter, the cupboard, the sink or the stove): they stretch
// until they touch it (between two counters in a row, each takes half the gap). What is placed crouched does not join. In an L corner with the
// nook empty, one runs through it to the back of the other (it becomes a corner piece) and the other reaches its front.
// list: [{ key, id, x, y, a }]; returns, for each counter, how much it stretches on the left and on the right
const COUNTER = [-0.48, -0.28, 0.48, 0.22];   // the counter's top, in plan: x0, z0, x1, z1 (side to side; back to front)
const JOINS = new Set(['encimera', 'alacena', 'fregadero', 'cocina']);
const JOIN = 0.4, JOIN_TOL = 0.08, JOIN_ANG = 0.07;   // (the widest gap that is filled, the margin and the turn that is forgiven: 4°)
function counterJoins(list) {
  const rect = c => (c.id === 'encimera' ? COUNTER : (h => [h[0], h[2], h[3], h[5]])(hull(solidsOf(c.id))));
  // N seen from A (x: across A, toward its right; z: where A faces), if they are square to each other (if not,
  // null): N's box (stretched by ext), whether they are parallel, and which way N faces across A (±1)
  const rel = (A, N, ext) => {
    const d = N.a - A.a, q = Math.round(d / (Math.PI / 2));
    if (Math.abs(d - q * Math.PI / 2) > JOIN_ANG) return null;
    const [ux, uy] = sideOf(A.a), [vx, vy] = dirOf(A.a), [nux, nuy] = sideOf(N.a), [nvx, nvy] = dirOf(N.a);
    const [x0, z0, x1, z1] = rect(N), [l, r] = ext.get(N) || [0, 0], xs = [], zs = [];
    for (const p of [x0 - l, x1 + r]) for (const k of [z0, z1]) {
      const wx = N.x + nux * p + nvx * k - A.x, wy = N.y + nuy * p + nvy * k - A.y;
      xs.push(wx * ux + wy * uy); zs.push(wx * vx + wy * vy);
    }
    return { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), par: q % 2 === 0, face: Math.round(nvx * ux + nvy * uy) };
  };
  const tops = list.filter(c => c.id === 'encimera').sort((a, b) => (a.key < b.key ? -1 : 1)), [, Z0, X1, Z1] = COUNTER;
  // 1. Corners with the nook empty: the other faces this one and starts at its front; this one runs to the back
  // of the other (or, if the other sticks in a little, to its front). Only one of the two takes the nook
  const corner = new Map(), claimed = new Set(), none = new Map();
  for (const A of tops) for (const s of [-1, 1]) for (const N of tops) {
    if (N === A || claimed.has(`${N.key}|${A.key}`)) continue;
    const n = rel(A, N, none);
    if (!n || n.par || n.face !== -s) continue;
    const w0 = s > 0 ? n.x0 : -n.x1, w1 = s > 0 ? n.x1 : -n.x0;
    if (w0 - X1 < -JOIN_TOL || w0 - X1 > JOIN || n.z0 - Z1 < -JOIN_TOL || n.z0 - Z1 > JOIN) continue;
    const e = corner.get(A) || [0, 0];
    e[s > 0 ? 1 : 0] = Math.max(0, (n.z0 >= Z1 - 0.01 ? w1 : w0) - X1);
    corner.set(A, e); claimed.add(`${A.key}|${N.key}`);
  }
  // 2. Up to whatever is next to it, if it covers it from back to front (the shortest gap)
  const out = new Map();
  for (const A of tops) {
    const e = [...(corner.get(A) || [0, 0])];
    for (const s of [-1, 1]) {
      const i = s > 0 ? 1 : 0;
      if (e[i]) continue;
      let best = Infinity;
      for (const N of list) {
        const n = N !== A && rel(A, N, corner);
        if (!n || n.z0 > Z0 + JOIN_TOL || n.z1 < Z1 - JOIN_TOL) continue;
        const gap = (s > 0 ? n.x0 : -n.x1) - X1;
        if (gap < -JOIN_TOL || gap > JOIN || gap >= best) continue;
        best = gap; e[i] = Math.max(0, gap) / (n.par && N.id === 'encimera' ? 2 : 1);
      }
    }
    out.set(A, e.map(v => +v.toFixed(3)));
  }
  return out;
}

// Walls, in stretches: each tile's pieces that continue in line, together (otherwise, pushing something against a wall
// caught on the joints between tiles and slid toward them)
function joinedWalls(list) {
  const rs = list.map(w => [w.x - w.hx, w.y - w.hy, w.x + w.hx, w.y + w.hy]), same = (a, b) => Math.abs(a - b) < 1e-3;
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < rs.length && !merged; i++) for (let j = i + 1; j < rs.length; j++) {
      const a = rs[i], b = rs[j];
      const alongX = same(a[1], b[1]) && same(a[3], b[3]) && a[0] <= b[2] + 1e-3 && b[0] <= a[2] + 1e-3;
      const alongY = same(a[0], b[0]) && same(a[2], b[2]) && a[1] <= b[3] + 1e-3 && b[1] <= a[3] + 1e-3;
      if (!alongX && !alongY) continue;
      rs[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
      rs.splice(j, 1); merged = true; break;
    }
  }
  return rs.map(([x0, y0, x1, y1]) => aabb(x0, y0, x1, y1));
}

// Completes a backpack object placed in the world (a station or furniture): collision and light.
// [sx, sy]: how far it moves to sit against a wall. Returns true if it is flat (a rug) and goes on the floor.
// Does the segment (x0, y0)-(x1, y1) cross box b?
function crosses(x0, y0, x1, y1, b) {
  if (b.city && b.obb) {   // (the city's walls, which stand turned any way: in their own axes)
    const o = b.obb, a0 = (x0 - o.x) * o.ux + (y0 - o.y) * o.uy, a1 = (x1 - o.x) * o.ux + (y1 - o.y) * o.uy, c0 = (x0 - o.x) * o.vx + (y0 - o.y) * o.vy, c1 = (x1 - o.x) * o.vx + (y1 - o.y) * o.vy;
    return crosses(a0, c0, a1, c1, { x0: -o.hx, x1: o.hx, y0: -o.hy, y1: o.hy });
  }
  let t0 = 0, t1 = 1;
  for (const [p, d, lo, hi] of [[x0, x1 - x0, b.x0, b.x1], [y0, y1 - y0, b.y0, b.y1]]) {
    if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; }
    let a = (lo - p) / d, c = (hi - p) / d;
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, c);
    if (t0 > t1) return false;
  }
  return true;
}
// What is placed freely: where it was put and with its turn. It collides with the box around its model (people) and, to
// place something else next to it, with each of its boxes, at their height (solids). Returns true if it is flat
const SNAP = 0.35, MAX_PUSH = 0.45, NUDGE = 0.12;   // (closer than SNAP to a wall, it sticks; if it cuts into it less than MAX_PUSH, it is pushed out; from furniture, only if it grazes it: NUDGE)
// What shows what it has inside: the trough and the compost bin (soil.js)
const STORES = { comedero: (d, t) => feedModel(d.feed?.[t], d.fodder?.[t]), compost_bin: (d, t) => compostModel(d.compost?.[t]), trough: (d, t) => troughModel(d.trough?.[t]), wash_tub: (d, t) => tubModel(d.trough?.[t]), scarecrow: (d, t) => scarecrowModel(d.garb?.[t]) };
// (what a fire one builds looks like, lit or not)
const FIRE_MODEL = { campfire: lit => `campfire:${lit ? 'lit' : 'laid'}`, brazier: lit => `brazier:${lit ? 'lit' : 'cold'}`, charcoal_clamp: lit => `charcoal_clamp:${lit ? 'lit' : 'cold'}` };
const HORSE_THINGS = new Set(['trough', 'hitching_post', 'windmill', SHELTER, 'market_stall', 'plaza_fountain', 'notice_board']);   // (longer than a tile: where their boxes are, with /setblock and in the village too; the windmill and the coach stop's shelter as well)
// (a hunted carcass, gutted: quality.js, the record's second; with Settings › blood off, as the others)
for (const id of ['carcass_deer', 'carcass_hind', 'carcass_boar']) STORES[id] = (d, t) => (d.cq?.[t]?.[1] > 0 && Gore.on ? id + ':gutted' : undefined);
const BIG_HOUSE = new Set(['gallinero', 'establo']);   // (with the door open or shut)
// The home garage (garage.js): its door shut unless the chunk's gdoor says 1 for its tile; open, one walks and drives in
export const CARPORT_ID = 'carport', GARAGE_DOOR = 'gdoor';
// (the wedding arch: only its two posts are solid, one walks under it; three/wedding3d.js ARCH_POSTS)
function archPosts(x, y, a, colliders) { const [ux, uy] = sideOf(a); for (const u of [-0.3, 1.3]) colliders.push({ x: x + ux * u, y: y + uy * u, r: 0.13 }); }
// Beds and the crib: jumped onto and stood on (entities.js floorAt; walking, a wall as before). h: where the feet go, the
// quilt's top in the model less FLOOR_H (the boards one stands on, which it stands on too); over: what the feet must clear to
// get on (the crib's rails; a bed, its own h); at: [x0, z0, x1, z1], the footprint in the model (it is also the collider:
// the tile's box was longer than the child's bed and wider than the crib, and one stood on air)
const MATTRESS = { cama: { h: 0.5, at: [-0.49, -0.46, 0.49, 1.44] }, cama_doble: { h: 0.5, at: [-0.47, -0.46, 1.47, 1.44] }, cama_nino: { h: 0.42, at: [-0.43, -0.42, 0.43, 1.2] }, cuna: { h: 0.35, over: 0.75, at: [-0.4, -0.3, 0.4, 0.3] } };
function mattressOf(id, x, y, a) {
  const M = MATTRESS[id];
  if (!M) return null;
  const [x0, z0, x1, z1] = M.at;
  return { h: M.h, over: M.over ?? M.h, foot: placeBoxes([[x0, 0, z0, x1, 1, z1]], x, y, a)[0] };
}
const MILL_R = 1.46;   // (three/mill3d.js windmill, its foot)
const FOUNT_R = 1.05;   // (a built fountain's basin, as the plaza's: world/village.js)
function freeObject(o, id, rot, [x, y, a], { colliders, lights, solids }) {
  Object.assign(o, { x, y, yaw: a, rot, free: true, glow: GLOW[id] });
  const [ux, uy] = sideOf(a), [vx, vy] = dirOf(a);
  if (LIGHT[id] && !o.off) { const [lx, ly, lz, lr] = LIGHT[id]; lights.push({ x: x + ux * lx + vx * ly, y: y + uy * lx + vy * ly, z: lz, r: lr }); }
  if (LONG[id] === 'table') o.model = `mesa_grande:${TABLE_SIZES[(rot || 0) % TABLE_SIZES.length].join('x')}`;
  if (ITEMS[id].place === 'flat') return true;
  const local = vehicleSolids(id) || solidsOf(o.model || id), box = placeBoxes([hull(local)], x, y, a)[0];
  o.obb = box;
  // (one goes into the stable with its door open: its walls collide, not all of it; what is high does not get in the way)
  // (the big wreck, too: its sides but the breach, its stern and its cargo, three/places3d.js wreckHull)
  // (the car lift: its two posts and its power unit, so a vehicle drives in between them; its beam is far over the roofs)
  if ((id === 'establo' && o.model !== 'establo:shut') || id === 'mine_front' || id === 'beached_hull' || id === CARPORT_ID || id === SHELTER || id === 'car_lift') for (const s of placeBoxes(local.filter(l => l[1] < 1), x, y, a)) colliders.push({ ...bounds(s), obb: s, free: true });
  // (the well: the low part, the slab and the rim; the little roof hangs over one's head and takes no room from the
  // tile next to it, which can be fenced or tilled right against it)
  else if (wellSpec(id)) { const s = placeBoxes([hull(local.filter(l => l[1] < wellSpec(id).low))], x, y, a)[0]; colliders.push({ ...bounds(s), obb: s, free: true }); }
  else if (id === 'wedding_arch') archPosts(x, y, a, colliders);
  else if (id === 'awning') { /* (over one's head: nothing to bump into) */ }
  else if (id === 'parasol') colliders.push({ x, y, r: 0.22, free: true });   // (its foot)
  else if (id === 'stage_curtain') { /* (cloth: one goes through it) */ }
  else if (id === 'traffic_light') colliders.push({ x, y, r: 0.13, free: true });   // (its post)
  else if (id === 'bollard') colliders.push({ x, y, r: 0.12, free: true, rail: 0.85 });
  else if (id === 'plaza_fountain') colliders.push({ x, y, r: FOUNT_R, free: true });
  else if (id === 'windmill') colliders.push({ x, y, r: MILL_R, free: true });   // (its round tower: the sails go over one's head)
  // (the stairs: walked up, world/storey.js)
  else if (id === STAIRS) for (const c of stairColliders(x, y, a)) colliders.push(c);
  // (a builder's ladder, climbed; a scaffold, stood on: storey.js)
  else if (id === LADDER) for (const c of ladderColliders(x, y, a)) colliders.push(c);
  else if (id === SCAFFOLD) for (const c of scaffoldColliders(x, y, a)) colliders.push(c);
  // (a hitching post is low: on horseback it is jumped, as a fence)
  else colliders.push({ ...bounds(box), obb: box, free: true, ...(id === 'hitching_post' && { low: true }), ...(MATTRESS[id] && { mattress: mattressOf(id, x, y, a) }) });
  for (const s of placeBoxes(local, x, y, a)) solids.push(s);
  return false;
}
// The height of a thing placed by tiles (its model's highest box, m): what a dropped thing rests at on it (dropphysics.js).
// undefined with no model at hand
function heightOf(name) {
  const L = SOLIDS.of?.(name);
  if (!L) return undefined;
  let h = 0;
  for (const b of L) h = Math.max(h, b[4]);
  return h > 0 ? h : undefined;
}
// Something from a newer version of the game (an id this one does not know): a box with «?» where it was put, which
// collides and lets nothing be put on it, but cannot be used or picked up (in the chunk's data it stays as it is: see
// knownItem in items.js)
function unknownObject(o, id, pos, { colliders, solids }) {
  const [x, y, a] = pos || [o.x, o.y, ((parsePlaced(o.raw)[1] || 0) % 4) * Math.PI / 2];
  Object.assign(o, { x, y, yaw: a, placed: undefined, unknown: id, model: 'unknown' });
  const box = placeBoxes([hull(solidsOf('unknown'))], x, y, a)[0];
  o.obb = box;
  colliders.push({ ...bounds(box), obb: box, free: true });
  solids.push(box);
}
function itemObject(o, id, rot, colliders, lights, [sx, sy] = [0, 0]) {
  const [tx, ty] = o.tile;
  o.x += sx; o.y += sy;
  o.rot = rot; o.yaw = (rot % 4) * Math.PI / 2; o.glow = GLOW[id];
  if (LIGHT[id] && !o.off) { const [lx, ly, lz, lr] = LIGHT[id]; lights.push({ x: o.x + lx, y: o.y + ly, z: lz, r: lr }); }
  if (ITEMS[id].place === 'flat' || ITEMS[id].place === 'rug') return true;   // (the old one-tile rug)
  if (LONG[id]) {   // several tiles: its own and those at its foot (and, the double bed, those beside them)
    const ts = [[tx, ty], ...extraTiles(id, tx, ty, rot)], xs = ts.map(t => t[0]), ys = ts.map(t => t[1]);
    const x0 = Math.min(...xs), x1 = Math.max(...xs) + 1, y0 = Math.min(...ys), y1 = Math.max(...ys) + 1;
    o.fx = [x0 + sx, x1 + sx]; o.fy = [y0 + sy, y1 + sy];
    if (id === 'wedding_arch') { archPosts(o.x, o.y, o.yaw, colliders); return false; }
    const M = mattressOf(id, o.x, o.y, o.yaw);   // (a bed: its own footprint, which by tiles is never turned, so a plain box)
    colliders.push(M ? { ...bounds(M.foot), mattress: M } : { x0: x0 + 0.06 + sx, y0: y0 + 0.06 + sy, x1: x1 - 0.06 + sx, y1: y1 - 0.06 + sy, tall: heightOf(LONG[id] === 'table' ? `mesa_grande:${x1 - x0}x${y1 - y0}` : id) });
    // (the big table is drawn at its size, centred on what it takes up and not turned)
    if (LONG[id] === 'table') Object.assign(o, { x: (x0 + x1) / 2, y: (y0 + y1) / 2, yaw: 0, model: `mesa_grande:${x1 - x0}x${y1 - y0}` });
    return false;
  }
  if (id === 'silla' || id === 'antorcha' || id === 'maceta' || id === 'lampara' || id === 'cojin' || id === 'palomar' || id === 'rod_rest') colliders.push({ x: o.x, y: o.y, r: id === 'silla' || id === 'cojin' ? 0.3 : 0.2 });
  else if (MATTRESS[id]) { const M = mattressOf(id, o.x, o.y, o.yaw); colliders.push({ ...bounds(M.foot), mattress: M }); }   // (the crib)
  // (a builder's ladder, climbed; a scaffold, stood on and walked under: storey.js)
  else if (id === LADDER) for (const c of ladderColliders(o.x, o.y, o.yaw)) colliders.push(c);
  else if (id === SCAFFOLD) for (const c of scaffoldColliders(o.x, o.y, o.yaw)) colliders.push(c);
  else colliders.push({ x0: tx + 0.06 + sx, y0: ty + 0.06 + sy, x1: tx + 0.94 + sx, y1: ty + 0.94 + sy, tall: heightOf(o.model || id) });
  return false;
}

// Distance (in tiles, max metric) from a point to the edge of a roof region: so the
// roof rises as a hip roof from the eaves, with the hips at 45° and the ridge in the middle
function roofDistance(px, py, edges) {
  let best = Infinity;
  for (const e of edges) {
    const dx = Math.max(e[0] - px, 0, px - e[2]), dy = Math.max(e[1] - py, 0, py - e[3]), d = Math.max(dx, dy);
    if (d < best) best = d;
  }
  return Math.min(best, ROOF_MAX_LEVEL);
}

export class Overworld {
  constructor(seed, deltas = new Map()) {
    this.kind = 'world';
    this.seed = seed;
    this.clock = 0;               // seconds of game time
    this.deltas = deltas;         // the player's changes per chunk: { removed: {key: time}, tilled: {tile: time}, placed: {tile: id}, v }; what is removed does not come back
    this.dirty = new Set();       // chunks with unsaved changes
    this.merged = new Map(); this.mergedN = 0;
    this.wrapped = new Map();     // (the chunks beyond the seam, already shifted)
    this.village = buildVillage();
    this.gen = new WorldGen(seed);
    this.nilo = new Person({ ...NILO, look: NILO_LOOK, flip: true });
    this.entities = [this.nilo];
    this.bounds = null;
    this.layers = [];             // other layers of content per chunk (crops, places…): { add(cx, cy, delta, out), baseAt?(layer, tx, ty) }
    this.onTouch = null;          // tells of each chunk that changes (for playing together live)
    this.touches = 0;             // goes up with each change of any chunk (what is far away is only looked at again then)
    this.groundV = 0;             // goes up when a ground layer (dells.js, mesas.js) decides or drops a cell: groundChanged
    this.groundRects = new Float64Array(GROUND_RECTS * 5);   // the last GROUND_RECTS rectangles groundChanged was told of: x0, y0, x1, y1, groundV
    this.planV = 0;               // goes up with each plan drawn, begun or gone (plans.js)
    this.wear = null;             // how what is built has worn (wear.js), in the world being played
    this.onPlanTaken = null;      // told of a plan (its key) whose tile and layer something real takes
    // (houses had a candelabrum of their own, which was put out separately: "c:x,y" in d.off. It is gone now; whatever
    // is left from then is forgotten and saved that way)
    for (const [k, d] of deltas) if (d?.off) for (const o of Object.keys(d.off)) if (o.startsWith('c:')) { delete d.off[o]; this.dirty.add(k); }
    // (a bed left under a piece by a game of before 2026-12-08: ended now, once, as endBeds would have; see healBeds)
    for (const [k, d] of deltas) if (d?.tilled && !k.startsWith('u:') && this.healBeds(d)) this.dirty.add(k);
    { const now = Date.now(); for (const [k, d] of deltas) { const up = liftFires(d, now); if (pruneFires(d, now) || up) this.dirty.add(k); } }   // (fires long out: pruneFires)
    // Digging: the chunks that have some (key → its signature; see digNote) and a count that goes up with each change (the
    // view rebuilds the holes in the ground with it). The corner heights, kept while nothing changes (see cornerH)
    this.digChunks = new Map(); this.digV = 0; this.corners = new Map(); this.cornersT = -1;
    for (const [k, d] of deltas) { const sg = !k.startsWith('u:') && digSigOf(d); if (sg) this.digChunks.set(k, sg); }
    // (the water of what is dug: tile → the real-water tile it comes from, and what has already been checked per chunk; see
    // reflood)
    this.flood = new Map(); this.floodV = -1; this.floodCand = new Map();
  }

  // ---------- digging with the shovel ----------
  // As in Minecraft: the shovel takes a block of earth out of one tile (the ground goes down DIG_H) and drops it on another
  // (it goes up). It goes in the chunk (d.dig: tile → the height of its ground, in metres and in steps of what is built),
  // so everyone sees it and it is saved, and it does not move even if the levelling around it changes. A touched tile is
  // flat, with earth walls down to its neighbours: the view draws them (three/dig3d.js). The natural height (digBase) is
  // the start the first time it is touched; blocks are counted from it (digDepth)
  // The height of a touched tile, or null if it is as it was. Fast: with nothing touched in the world it does not even
  // look; otherwise only the chunks that have something (also the ones beyond the seam, shifted by one turn)
  digH(tx, ty) {
    if (!this.digChunks.size) return null;
    const cx = Math.floor(tx / CHUNK), own = wrapIndex(cx, CHUNK), k = `${own},${Math.floor(ty / CHUNK)}`;
    if (!this.digChunks.has(k)) return null;
    return this.deltas.get(k)?.dig?.[`${tx - (cx - own) * CHUNK},${ty}`] ?? null;
  }
  // The height of the natural ground at a corner (as the ground mesh: the relief levelled next to old buildings), kept
  // until some chunk changes (the levelling depends on what is built)
  cornerH(x, y) {
    if (this.cornersT !== this.touches) { this.corners.clear(); this.cornersT = this.touches; }
    const k = `${x},${y}`;
    let h = this.corners.get(k);
    if (h === undefined) { h = this.groundRaw(x, y); if (this.corners.size > 4000) this.corners.clear(); this.corners.set(k, h); }
    return h;
  }
  // A ground layer (dells.js, mesas.js) decided or dropped a cell, its ground within this rectangle: only the corners kept there
  // are forgotten, and groundV goes up (the physics look again, physics3d.js); not touches, which empties every cache of what
  // is built, and came several times a second when travelling fast. A few thousand keys at most, only then
  groundChanged(x0, y0, x1, y1) {
    this.groundV++;
    { const R = this.groundRects, i = (this.groundV % GROUND_RECTS) * 5; R[i] = x0; R[i + 1] = y0; R[i + 2] = x1; R[i + 3] = y1; R[i + 4] = this.groundV; }
    if (this.cornersT !== this.touches || !this.corners.size) return;
    const mx = (x0 + x1) / 2, hx = (x1 - x0) / 2 + 1;
    for (const k of this.corners.keys()) {
      const i = k.indexOf(','), y = +k.slice(i + 1);
      if (y >= y0 - 1 && y <= y1 + 1 && Math.abs(dxOf(+k.slice(0, i), mx)) <= hx) this.corners.delete(k);
    }
  }
  // Has the ground at (x, y) (pad m round it) changed since groundV was v? From the last GROUND_RECTS rectangles; older than
  // those, it may have: true. For what sits on the ground and looks again only then (dropphysics.js, wreck3d.js, landmarks3d.js)
  groundMoved(v, x, y, pad = 0) {
    if (v === this.groundV) return false;
    if (!(v >= this.groundV - GROUND_RECTS)) return true;
    const R = this.groundRects;
    for (let w = v + 1; w <= this.groundV; w++) {
      const i = (w % GROUND_RECTS) * 5;
      if (R[i + 4] !== w) return true;
      const mx = (R[i] + R[i + 2]) / 2, hx = (R[i + 2] - R[i]) / 2 + 1 + pad;
      if (y >= R[i + 1] - 1 - pad && y <= R[i + 3] + 1 + pad && Math.abs(dxOf(x, mx)) <= hx) return true;
    }
    return false;
  }
  // The height of the natural ground at a point, without the digging: the mesh's (each tile, two triangles between its
  // corners), and under water, its bottom (meshH). So feet next to dug ground are at the same height as in the water (see
  // entities.js: one walks from a river into a dug canal and back)
  naturalAt(x, y) {
    const x0 = Math.floor(x), y0 = Math.floor(y), fu = x - x0, fv = y - y0, b = this.meshH(x0 + 1, y0), c = this.meshH(x0, y0 + 1);
    if (fu + fv <= 1) { const a = this.meshH(x0, y0); return a + (b - a) * fu + (c - a) * fv; }
    const d = this.meshH(x0 + 1, y0 + 1); return d + (c - d) * (1 - fu) + (b - d) * (1 - fv);
  }
  // A corner of the ground mesh: cornerH's on land and the bottom under water (bedH; cornerH leaves it at 0)
  meshH(x, y) { const b = this.bedH(x, y); return b < 0 || inBounds(x, y) ? b : this.cornerH(x, y); }
  // A tile's natural height for the shovel: the mean of its corners, in steps of LV_STEP
  digBase(tx, ty) { return Math.round((this.cornerH(tx, ty) + this.cornerH(tx + 1, ty) + this.cornerH(tx, ty + 1) + this.cornerH(tx + 1, ty + 1)) / 4 / LV_STEP) * LV_STEP; }
  // How many blocks a tile is below its natural height (above it, negative; 0 if it is as it was)
  digDepth(tx, ty) { const h = this.digH(tx, ty); return h === null ? 0 : (this.digBase(tx, ty) - h) / DIG_H; }
  // The ground one steps on at (x, y): what is built, what is dug, or the natural one (to walk next to holes:
  // entities.js)
  surfaceAt(x, y) {
    const L = this.levelAt(x, y);
    if (L !== null) return L;
    return this.digH(Math.floor(x), Math.floor(y)) ?? this.naturalAt(x, y);
  }
  // Is anything dug within r tiles of (x, y)?
  digNear(x, y, r = 2) {
    if (!this.digChunks.size) return false;
    const tx = Math.floor(x), ty = Math.floor(y);
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (this.digH(tx + i, ty + j) !== null) return true;
    return false;
  }
  // What stops one walking next to dug ground: the tiles around (x, y) whose ground is more than step above
  // the feet (feet). Natural ones only count from a dug tile (the hole's walls); between two natural ones nothing
  // changes. Of each, the height of its nearest point (on a slope, the edge's)
  digWalls(x, y, feet, step) {
    const tx = Math.floor(x), ty = Math.floor(y), out = [], inPit = this.digH(tx, ty) !== null;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if (!i && !j) continue;
      const ax = tx + i, ay = ty + j, D = this.digH(ax, ay);
      if (D === null && !inPit) continue;
      // (what is built, at its height: a floor or a fence next to the hole are walls too)
      const h = this.levelAt(ax + 0.5, ay + 0.5) ?? D ?? this.naturalAt(Math.min(ax + 1, Math.max(ax, x)), Math.min(ay + 1, Math.max(ay, y)));
      if (h > feet + step) out.push({ x0: ax, y0: ay, x1: ax + 1, y1: ay + 1 });
    }
    return out;
  }
  // What is touched in a rectangle of tiles [x0, x1) × [y0, y1): [[tx, ty, height]] (for the view)
  digList(x0, y0, x1, y1) {
    const list = [];
    if (!this.digChunks.size) return list;
    // (if the rectangle falls beyond the seam, the chunks are shifted by one turn: off)
    const mid = Math.floor((x0 + x1) / 2 / CHUNK), off = (mid - wrapIndex(mid, CHUNK)) * CHUNK;
    for (const k of this.digChunks.keys()) {
      const [cx, cy] = k.split(',').map(Number);
      if ((cy + 1) * CHUNK <= y0 || cy * CHUNK >= y1) continue;
      const sx = cx * CHUNK + off;
      if (sx + CHUNK <= x0 || sx >= x1) continue;
      for (const [t, h] of Object.entries(this.deltas.get(k)?.dig || {})) {
        if (typeof h !== 'number') continue;
        const c = t.indexOf(','), tx = +t.slice(0, c) + off, ty = +t.slice(c + 1);
        if (tx >= x0 && tx < x1 && ty >= y0 && ty < y1) list.push([tx, ty, h]);
      }
    }
    return list;
  }
  // When a chunk changes (here or from the network): if its digging changed, it is noted
  digNote(k) {
    if (k.startsWith('u:')) return;
    const sg = digSigOf(this.deltas.get(k)), was = this.digChunks.get(k) || '';
    if (sg === was) return;
    if (sg) this.digChunks.set(k, sg); else this.digChunks.delete(k);
    this.digV++;
  }
  // The height a tile would have after digging (dn -1) or dropping earth (dn 1), or null if it is back as it was. One block
  // lower or higher than it is; if a touched neighbour is within a step of what is built (LV_STEP) or less, at its
  // height: so a hole of several tiles on a slope has a flat bottom (and a mound, a flat top). Filling a hole or
  // removing a mound, on reaching a step from its natural height it is back as it was
  digNext(tx, ty, dn) {
    const base = this.digBase(tx, ty), cur = this.digH(tx, ty), from = cur ?? base;
    let h = from + dn * DIG_H;
    if (cur !== null && (cur < base ? h >= base - LV_STEP - 1e-6 && dn > 0 : h <= base + LV_STEP + 1e-6 && dn < 0)) return null;
    let best = Infinity;
    for (const [nx, ny] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) {
      const o = this.digH(nx, ny);
      if (o !== null && Math.abs(o - h) <= LV_STEP + 1e-6 && Math.abs(o - h) < Math.abs(best - h)) best = o;
    }
    if (best !== Infinity) h = best;
    return Math.round(h / LV_STEP) * LV_STEP;
  }
  // Can one dig (up: false) or drop earth (up: true) on this tile? '' if so; if not, why
  digWhy(tx, ty, up) {
    const x = tx + 0.5, y = ty + 0.5, k = `${tx},${ty}`;
    if (!inPlanet(x, y)) return tr('why.place.not_there');
    const lot = this.buildAnywhere ? null : this.lotGate?.(tx, ty);   // (a plot bought: lots.js. Somebody else's, never; yours, as your garden)
    if (lot === 'no') return tr('build.why.lot_owned');
    // In the village: in your garden and on free grass yes; not on the neighbours' land, the road or the square
    // (townDigWhy), nor in houses (yours, floor to roof) nor in front of a door, which would block the way in. Its ground
    // is flat, at 0 (without the outside relief or water: townDigWhy checks the pond); flat: the whole tile inside, with
    // its four corners (those on the edge use the outside relief: cornerH), and the outside rules follow.
    // Whatever leaves the tile closer to how it was (filling a hole, lowering a mound) is always allowed: if a door was
    // later put next to it or the spot became someone else's (a new path), the hole does not stay there forever
    const town = inBounds(x, y), flat = town && inBounds(tx, ty) && inBounds(tx + 1, ty) && inBounds(tx, ty + 1) && inBounds(tx + 1, ty + 1);
    const cur = this.digH(tx, ty), undo = cur !== null && (up ? cur < this.digBase(tx, ty) : cur > this.digBase(tx, ty));
    if (town && !undo) {
      const why = townDigWhy(tx, ty);
      if (why && lot !== 'own') return villageWhy(why);
      if (this.at('floor', tx, ty) || this.at('roof', tx, ty) || ['wall', 'door'].includes(this.pieceAt(tx, ty)?.kind)) return inOwnHouse(x, y) ? tr('why.place.your_house') : tr('why.place.on_top');
      for (const [nx, ny] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) if (['door', 'gate'].includes(this.pieceAt(nx, ny)?.kind)) return tr('why.place.door');
      if (this.animalDoorOn(tx, ty)) return tr('why.place.door');
    }
    // (the shore: an undug tile almost all under water, 3 or 4 corners, already looks like water; and on one with any
    // corner under water nothing is piled: the mound would go into the river, and dams would be built in rivers and
    // lakes. The canals are closed by dropping earth into the dug ground, which is allowed)
    const wet = cur === null ? [[tx, ty], [tx + 1, ty], [tx, ty + 1], [tx + 1, ty + 1]].filter(([i, j]) => this.bedH(i, j) < waterY(i, j)).length : 0;
    // (water with 2 corners or fewer under it, next to earth or grass: half an earth bank, it looks dry where
    // the earth touches. There one can dig: often the earth tile next to it shares no corner with the water, and
    // without digging this one the canal never reached the river)
    const bank = cur === null && wet < 3 && !up && this.natWater(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => DIG_BIOMES.has(this.gen.biomeAt(x + i, y + j)));
    if (!flat && cur === null && !bank && !DIG_BIOMES.has(this.gen.biomeAt(x, y))) return this.natWater(x, y) ? tr('why.place.water') : tr('why.place.only_soil');
    // (in real water, no; next to it, yes: the hole fills with water, see reflood. In the water of dug ground too:
    // one digs deeper, or throws earth in and, if the bottom comes out of the water, it dries)
    if (cur === null && !bank && this.natWater(x, y)) return tr('why.place.water');
    if (wet >= 3 || (up && wet)) return tr('why.place.water');
    // (dropping earth next to a moored boat: it would be left high and dry or buried in the mound)
    if (up && this.boatsNear(x, y, 1.6).length) return tr('why.place.boat');
    const c = [this.cornerH(tx, ty), this.cornerH(tx + 1, ty), this.cornerH(tx, ty + 1), this.cornerH(tx + 1, ty + 1)];
    if (cur === null && Math.max(...c) - Math.min(...c) > DIG_STEEP) return tr('why.place.rock');
    const d = this.deltas.get(`${wrapIndex(Math.floor(tx / CHUNK), CHUNK)},${Math.floor(ty / CHUNK)}`);
    if (this.wellAt(x, y)) return tr('why.place.well');
    if (this.towerOf(tx, ty)) return tr('why.watchtower.here');
    // (tilled earth with nothing planted, yes: the shovel undoes it, as jumping on it does; see digTile)
    const bare = d?.tilled?.[k] !== undefined && !d.crops?.[k] && !d.cover?.[k] && !d.floor?.[k] && !d.placed?.[k] && !d.roof?.[k];
    if ((!bare && (this.builtAt(d, k) || d?.lvl?.[k] !== undefined)) || d?.crops?.[k] || d?.trees?.[k]) return tr('why.place.on_top');
    for (const layer of ['floor', 'placed', 'roof']) if (this.at(layer, tx, ty)) return tr('why.place.on_top');
    if (this.layers.some(l => l.blocks?.(tx, ty))) return tr('why.place.not_there');
    if (this.collidersNear(x, y).some(c => !c.dig && clashes(c, x, y, 0.42))) return tr('why.place.on_top');
    if (this.harvestablesNear(x, y).some(o => !o.flower && Math.floor(o.x) === tx && Math.floor(o.y) === ty)) return tr('why.place.on_top');
    const h = this.digNext(tx, ty, up ? 1 : -1), base = this.digBase(tx, ty);
    if (h !== null && (up ? h > base + DIG_UP * DIG_H + 1e-6 : h < base - DIG_DOWN * DIG_H - 1e-6)) return up ? tr('why.place.no_higher') : tr('why.place.no_deeper');
    // Right next to the well: dug ground is filled to come down to build it (and climb out), but not above its slab, which
    // would bury the rim; and one digs, but not below its bottom, as far as its stone lining goes (it shows from the hole
    // next to it)
    if (h !== null) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if (!(i || j) || !this.wellAt(x + i, y + j)) continue;
      const wk = `${tx + i},${ty + j}`, wd = this.deltas.get(`${wrapIndex(Math.floor((tx + i) / CHUNK), CHUNK)},${Math.floor((ty + j) / CHUNK)}`);
      const top = wd?.lvl?.[wk], bottom = wd?.dig?.[wk];
      if (up && typeof top === 'number' && h > top + 1e-6) return tr('why.place.cover_well');
      if (!up && typeof bottom === 'number' && h < bottom - 1e-6) return tr('why.place.below_well');
    }
    return '';
  }
  // Dig (dn -1) or drop earth (dn 1) on a tile. It is left without grass or flowers (bare earth): the grass comes back
  // on its own, as mown grass does, when the tile is back at its height (today: the game's day). Returns its new
  // height (null: as it was)
  digTile(tx, ty, dn, today) {
    const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK), h = this.digNext(tx, ty, dn), d = this.delta(cx, cy, true), k = `${tx},${ty}`;
    if (d.tilled?.[k] !== undefined) { delete d.tilled[k]; for (const f of [d.wet, d.moist, d.mulch, d.weeds, d.soil, d.cover]) if (f) delete f[k]; this.dropLevel(tx, ty); }   // (tilled ground: undone)
    if (h !== null) (d.dig ||= {})[k] = h; else if (d.dig) { delete d.dig[k]; if (!Object.keys(d.dig).length) delete d.dig; }
    const m = (d.mown ||= {});
    for (const [q, v] of Object.entries(m)) if (today - v >= GRASS_REGROW) delete m[q];
    m[k] = today;
    for (const o of this.gen.content(cx, cy).objects) if (o.flower && Math.floor(o.x) === tx && Math.floor(o.y) === ty) d.removed[o.key] = this.clock;
    this.touchAround(tx, ty);
    return h;
  }
  // Is this the way into an animal house (hen house, stable, rabbit hutch)? Its entrance is in front of the door, at
  // ANIMAL_DOOR from its centre and facing where it faces (as Animal.spot in ranch.js); the big ones are placed freely,
  // so those around are checked
  animalDoorOn(tx, ty) {
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const hx = tx + i, hy = ty + j, d = this.deltas.get(`${wrapIndex(Math.floor(hx / CHUNK), CHUNK)},${Math.floor(hy / CHUNK)}`), v = d?.placed?.[`${hx},${hy}`];
      if (!v) continue;
      const [kind, rot] = v.split('@'), f = ANIMAL_DOOR[kind];
      if (!f) continue;
      const p = d.pos?.[`placed:${hx},${hy}`];
      const [ex, ey] = p ? [p[0] + Math.sin(p[2]) * f, p[1] + Math.cos(p[2]) * f] : kind === 'conejera' ? [hx + 0.5, hy + 1.5] : [hx + 0.5 + front(+rot || 0)[0] * f, hy + 0.5 + front(+rot || 0)[1] * f];
      if (Math.floor(ex) === tx && Math.floor(ey) === ty) return true;
    }
    return false;
  }
  // Leaves a tile as it was, without digging or piling (when your house goes up in the garden: game.js, layHouse)
  digReset(tx, ty) {
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), k = `${tx},${ty}`;
    if (d?.dig?.[k] === undefined) return false;
    delete d.dig[k];
    if (!Object.keys(d.dig).length) delete d.dig;
    if (d.lvl) delete d.lvl[k];
    this.touchAround(tx, ty);
    return true;
  }

  // ---------- moored boats ----------
  // The boat is built (B) in the water, next to the shore, and stays moored wherever it is left on going ashore: boats go
  // in the chunk (d.boats: id → [x, y, turn, mark, owner]), so everybody sees them. Boarding, it is taken from here and goes with
  // whoever rows n: the mark of a big thing left in it (d.boatLoad, barrow.js and carry.js): only that one is this boat's. Its id,
  // back owner: whose it is (who moored it last; none in old saves): the maps show a boat to them and their partner (ui/blips.js).
  // It goes fifth, after the mark (0: no mark), so a game from before reads the rest as always
  // kind (boats.js: 'sail', 'motor'; none, the rowing boat) goes sixth and, a motorboat's, its fuel (litres) seventh
  moorBoat(x, y, yaw = 0, n, owner = Profile.id, kind, fuel) {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), d = this.delta(cx, cy, true), id = `${Math.round(x * 10)}_${Math.round(y * 10)}`;
    const k = boatKind(kind), more = k ? [k, ...(k === 'motor' ? [+(Math.max(0, +fuel || 0)).toFixed(2)] : [])] : [];
    (d.boats ||= {})[id] = [+x.toFixed(2), +y.toFixed(2), +(+yaw || 0).toFixed(2), ...(owner || k ? [n || 0, owner || 0] : n ? [n] : []), ...more];
    this.touch(cx, cy);
    return id;
  }
  unmoorBoat(b) {
    const cx = Math.floor(b.x / CHUNK), cy = Math.floor(b.y / CHUNK), d = this.delta(cx, cy);
    if (!d?.boats?.[b.id]) return false;
    delete d.boats[b.id];
    this.touch(cx, cy);
    return true;
  }
  boatsNear(x, y, r) {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const o of this.contentFor(cx + dx, cy + dy).objects) if (o.boat && Math.hypot(dxOf(o.x, x), o.y - y) <= r) out.push(o);
    return out.sort((a, b) => Math.hypot(dxOf(a.x, x), a.y - y) - Math.hypot(dxOf(b.x, x), b.y - y));
  }

  // ---------- the height of what is built ----------
  // As with Minecraft's blocks: each built tile has its height (d.lvl, metres), that of the ground there when the
  // first thing was put, and everything on that tile is drawn there. Building pieces (floors, walls, doors, fences,
  // roofs) go at the highest of the tile's corners, in steps, with a stone foundation under them down to
  // the ground; the rest (furniture with no floor, tilled ground), at the ground's height in the centre. What was built
  // before this has no height: it goes at 0, and the ground is levelled around it (padK). In the village everything is
  // flat, at HOME_H: no height of its own, except in dug ground (what is put in a hole in your garden goes to its bottom, and the well notes its
  // slab to go down to it).
  structAt(d, k) { const v = d?.placed?.[k]; return !!(d && (d.floor?.[k] || d.roof?.[k] || (v && PIECES[parsePlaced(v)[0]]))); }
  builtAt(d, k) { return !!(d && (d.floor?.[k] || d.placed?.[k] || d.roof?.[k] || d.hang?.[k] || d.rug?.[k] || d.tilled?.[k] !== undefined)); }
  // The height of what is built at (x, y), or null if nothing is built there
  // (drawn: also that of a porch's tile, for what draws it; else null there, one walks on the ground: openTile)
  levelAt(x, y, drawn = false) {
    const tx = Math.floor(x), ty = Math.floor(y), d = this.deltas.get(`${wrapIndex(Math.floor(tx / CHUNK), CHUNK)},${Math.floor(ty / CHUNK)}`);
    const k = d && `${tx},${ty}`, L = d?.lvl?.[k], built = !!d && this.builtAt(d, k);
    // (nothing of the players here: what the places have, a deck or a podium; explore.js)
    if (L === undefined && !built) { for (const l of this.layers) { const v = l.lvlAt?.(x, y, tx, ty); if (v !== null && v !== undefined) return v; } return drawn && inBounds(x, y) ? HOME_H : null; }   // (drawn: the village's own houses, which are no one's things, stand on its ground)
    // (the tiles of a deck of theirs: the bridge's height goes on from one to the next)
    if (L !== undefined && (!built || deckSpec(parsePlaced(d.placed?.[k] || '')[0]))) { const q = this.deckOf(tx, ty); if (q) return deckHeight(q, x, y) ?? L; }
    return !drawn && this.openTile(d, k) ? null : L !== undefined ? L : inBounds(x, y) ? HOME_H : 0;
  }
  // A tile with only a roof over it, or a post (a porch, a shelter): nothing to stand on. It neither lifts a house nor is lifted
  // by it: its post goes from its own ground up to the roof, which is at the height of the house (world3d.js regionLevel).
  // id: as it would be with that put there too
  openTile(d, k, id) {
    if (!d || d.floor?.[k] || d.tilled?.[k] !== undefined) return false;
    // (a pipe too: on the ground outside, it is not lifted with a house beside it; pipes.js)
    const p = id && PIECES[id], v = d.placed?.[k], post = v && (PIECES[v]?.kind === 'post' || PIECES[v]?.kind === 'pipe');
    if (p) return p.kind === 'post' || p.kind === 'pipe' || (p.layer === 'roof' && (!v || post));
    return v ? post : !!d.roof?.[k] && !d.hang?.[k] && !d.rug?.[k];
  }
  // A bed under a glass roof: its soil stays at the height of its ground, whatever the house round it does
  bedTile(d, k) { return d?.tilled?.[k] !== undefined && d.roof?.[k] === GLASS_ROOF; }
  groundRaw(x, y) { if (inBounds(x, y)) return HOME_H; const h = Math.max(0, this.gen.topAt(x, y)); return h > 0 ? this.padH(x, y, h) : 0; }   // (the ground as it is seen: levelled next to old buildings)
  // The height id would have if put on the tile (to place it and for the preview)
  levelFor(tx, ty, id) {
    const W = wellSpec(id);
    if (watchtower(id)) return this.towerGround(tx, ty, halfOf(watchtower(id)))[0];
    // (a big well across the village's edge: its slab above the ground outside too, from its corners below)
    if (inBounds(tx + 0.5, ty + 0.5) && !(W?.n > 1)) return W ? HOME_H : this.digH(tx, ty) ?? HOME_H;
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), k = `${tx},${ty}`, have = d?.lvl?.[k];
    if (have === undefined && this.builtAt(d, k)) return 0;   // (the old buildings)
    // (the well: its slab, above the tile's four corners, like what is built; the hole stays underneath. The big
    // one, above the nine corners of its 2 × 2)
    if (W) { let top = -Infinity; for (let j = 0; j <= W.n; j++) for (let i = 0; i <= W.n; i++) top = Math.max(top, this.cornerH(tx + i, ty + j)); return Math.ceil(top / LV_STEP - 0.05) * LV_STEP; }
    const layer = layerOf(id), struct = layer === 'floor' || layer === 'roof' || !!PIECES[id];
    const D = this.digH(tx, ty);   // (in dug ground or on piled earth, at its height: it is flat)
    if (!struct) return (this.openTile(d, k) ? undefined : have) ?? D ?? this.groundRaw(tx + 0.5, ty + 0.5);
    let L = D ?? Math.ceil(Math.max(this.groundRaw(tx, ty), this.groundRaw(tx + 1, ty), this.groundRaw(tx, ty + 1), this.groundRaw(tx + 1, ty + 1)) / LV_STEP - 0.05) * LV_STEP;
    if (this.openTile(d, k, id) || (layer === 'roof' && d?.tilled?.[k] !== undefined)) {   // (a post, on its own ground; a roof alone, like the roof beside it)
      if (layer !== 'roof') return have ?? L;
      let top = null;
      for (const [nx, ny] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) { const nd = this.delta(Math.floor(nx / CHUNK), Math.floor(ny / CHUNK)), nk = `${nx},${ny}`, Ln = nd?.roof?.[nk] ? nd.lvl?.[nk] : undefined; if (Ln !== undefined) top = Math.max(top ?? Ln, Ln); }
      return (d?.tilled?.[k] !== undefined ? top : have ?? top) ?? L;
    }
    if (have !== undefined) L = Math.max(L, this.openTile(d, k) ? L : have);
    // (in dug ground it does not join its neighbours, nor they the dug ground: a hole's floor stays at its bottom)
    if (D !== null) return L;
    let join = L;
    for (const [nx, ny] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) {
      if (this.digH(nx, ny) !== null) continue;
      const nd = this.delta(Math.floor(nx / CHUNK), Math.floor(ny / CHUNK)), nk = `${nx},${ny}`, Ln = nd?.lvl?.[nk];
      if (Ln !== undefined && this.structAt(nd, nk) && !this.openTile(nd, nk) && !this.bedTile(nd, nk) && Ln >= L && Ln - L <= LV_JOIN) join = Math.max(join, Ln);
    }
    return join;
  }
  // Notes a tile's height when something is put on it; if it is a building piece, the tiles of its house that are
  // a little lower go up to that height (and are rebuilt)
  setLevel(tx, ty, id) {
    if (inBounds(tx + 0.5, ty + 0.5) && this.digH(tx, ty) === null) return;
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true), k = `${tx},${ty}`;
    if (d.lvl?.[k] === undefined && this.builtAt(d, k)) return;   // (old buildings stay at 0)
    if (layerOf(id) === 'roof' && d.tilled?.[k] !== undefined) return;   // (a glass roof over a bed: its soil stays where it is)
    const L = this.levelFor(tx, ty, id);
    (d.lvl ||= {})[k] = L;
    // (the big well: its other tiles at the same height, all of them its slab, like the small one's tile)
    for (const [i, j] of wideTiles(id)) { const x = tx + i, y = ty + j; (this.delta(Math.floor(x / CHUNK), Math.floor(y / CHUNK), true).lvl ||= {})[`${x},${y}`] = L; this.touchAround(x, y); }
    const layer = layerOf(id);
    if (!(layer === 'floor' || layer === 'roof' || PIECES[id]) || this.digH(tx, ty) !== null || this.openTile(d, k, id)) return;
    const todo = [[tx, ty]], seen = new Set([k]);
    while (todo.length) {
      const [x, y] = todo.pop();
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const nk = `${nx},${ny}`;
        if (seen.has(nk)) continue;
        seen.add(nk);
        if (this.digH(nx, ny) !== null) continue;   // (what is inside a hole or on top of a mound stays at its height)
        const nd = this.delta(Math.floor(nx / CHUNK), Math.floor(ny / CHUNK)), Ln = nd?.lvl?.[nk];
        if (Ln === undefined || !this.structAt(nd, nk) || this.openTile(nd, nk) || this.bedTile(nd, nk) || Ln >= L || L - Ln > LV_JOIN) continue;
        nd.lvl[nk] = L; this.touchAround(nx, ny); todo.push([nx, ny]);
      }
    }
  }
  // If the tile was left empty, no height
  dropLevel(tx, ty) {
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), k = `${tx},${ty}`;
    if (d?.lvl?.[k] !== undefined && !this.builtAt(d, k)) delete d.lvl[k];
  }
  // When a big well or a watchtower goes (id: what was in its anchor tile), its other tiles lose its height
  // (the tiles of a deck: its own anchor's too, whatever its ground is)
  setDeck(id, tx, ty, rot) {
    for (const [x, y, h] of deckTiles(deckOfId(id, tx, ty, rot))) { (this.delta(Math.floor(x / CHUNK), Math.floor(y / CHUNK), true).lvl ||= {})[`${x},${y}`] = Math.round(h * 100) / 100; this.touchAround(x, y); }
    (this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true).lvl ||= {})[`${tx},${ty}`] = id === 'jetty' ? JETTY_Y + waterLift(tx + 0.5, ty + 0.5) : Math.round(deckHeight(deckOfId(id, tx, ty, rot), tx + 0.5, ty + 0.5) * 100) / 100;
  }
  dropDeck(tx, ty, raw) {
    const [id, rot] = parsePlaced(raw);
    if (!deckSpec(id)) return;
    for (const [x, y] of deckTiles(deckOfId(id, tx, ty, rot))) { this.dropLevel(x, y); this.touchAround(x, y); }
  }
  dropWell(tx, ty, id) { for (const [i, j] of wideTiles(id)) { this.dropLevel(tx + i, ty + j); this.touchAround(tx + i, ty + j); } }

  // ---------- the ground, flat next to old buildings ----------
  // The relief (biomes.js: reliefOf) is levelled where something was made: what is placed, the floors and what the
  // players tilled, the places and the hamlets (the layers with pad). What is built is drawn flush at 0, so the ground
  // comes down to 0 around it and goes back to its height in PAD_R tiles. padK: from 0 (flat) to 1 (the whole relief)
  builtTiles(cx, cy) {
    const d = this.deltas.get(`${wrapIndex(cx, CHUNK)},${cy}`);
    if (!d) return NO_TILES;
    const cache = (this.builtCache ||= new Map()), k = `${wrapIndex(cx, CHUNK)},${cy}`, hit = cache.get(k);
    if (hit && hit.v === d.v) return hit.tiles;
    const tiles = [];
    for (const src of [d.placed, d.floor, d.tilled]) for (const t of Object.keys(src || {})) { const [a, b] = t.split(','); const tx = parseInt(a, 10), ty = parseInt(b, 10); if (Number.isFinite(tx) && Number.isFinite(ty) && d.lvl?.[`${tx},${ty}`] === undefined && !inBounds(tx + 0.5, ty + 0.5)) tiles.push(tx, ty); }   // (only what came before heights: the new goes at its own)
    cache.set(k, { v: d.v, tiles });
    return tiles;
  }
  padDist(x, y) {
    let best = PAD_R;
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const t = this.builtTiles(cx + dx, cy + dy);
      for (let i = 0; i < t.length; i += 2) {
        const ex = Math.max(0, Math.abs(dxOf(x, t[i] + 0.5)) - 0.5), ey = Math.max(0, Math.abs(y - t[i + 1] - 0.5) - 0.5);
        if (ex < best && ey < best) best = Math.min(best, Math.hypot(ex, ey));
      }
    }
    for (const l of this.layers) if (l.pad) best = Math.min(best, l.pad(x, y));
    return best;
  }
  padK(x, y) { return inBounds(x, y) ? 0 : padCurve(this.padDist(x, y)); }
  // The ground at (x, y) as it is seen, from its own height h (over 0): level round the places that stand at theirs (the
  // layers' padTo), and down to 0 round what stands at 0 (padK)
  padH(x, y, h) { if (inBounds(x, y)) return h; for (const l of this.layers) if (l.padTo) h = l.padTo(x, y, h, padCurve); return h * this.padK(x, y); }
  // Is there anything to level near this rectangle? (so as not to look tile by tile where there is nothing)
  padNear(x0, y0, x1, y1) {
    for (let cy = Math.floor((y0 - PAD_R) / CHUNK); cy <= Math.floor((y1 + PAD_R) / CHUNK); cy++) for (let cx = Math.floor((x0 - PAD_R) / CHUNK); cx <= Math.floor((x1 + PAD_R) / CHUNK); cx++) if (this.builtTiles(cx, cy).length) return true;
    return this.layers.some(l => l.padNear?.(x0 - PAD_R, y0 - PAD_R, x1 + PAD_R, y1 + PAD_R));
  }
  // What changes the levelling in a rectangle (to rebuild the ground and what goes on it): the versions of its chunks
  padSig(x0, y0, x1, y1) {
    let s = '';
    for (let cy = Math.floor((y0 - PAD_R) / CHUNK); cy <= Math.floor((y1 + PAD_R) / CHUNK); cy++) for (let cx = Math.floor((x0 - PAD_R) / CHUNK); cx <= Math.floor((x1 + PAD_R) / CHUNK); cx++) s += (this.builtTiles(cx, cy).length || '') + ',';
    for (const l of this.layers) if (l.padSig) s += `${l.padSig(x0, y0, x1, y1)};`;   // (the places: their list may change, explore.js; the dells and mesas, of this rectangle)
    return s;
  }

  delta(cx, cy, create = false) {
    cx = wrapIndex(cx, CHUNK);
    const k = `${cx},${cy}`;
    let d = this.deltas.get(k);
    if (!d && create) { d = { removed: {}, tilled: {}, v: 0 }; this.deltas.set(k, d); }
    if (d && !d.placed) Object.assign(d, { placed: {}, floor: {}, roof: {}, chest: {} });   // partidas anteriores
    if (d && !d.floor) Object.assign(d, { floor: {}, roof: {}, chest: {} });
    return d;
  }
  touch(cx, cy) { cx = wrapIndex(cx, CHUNK); const d = this.delta(cx, cy), k = `${cx},${cy}`; d.v++; this.touches++; this.dirty.add(k); this.digNote(k); this.onTouch?.(k); }
  // What the player put on one layer of a tile (or undefined)
  ownAt(layer, tx, ty) { return this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.[layer]?.[`${tx},${ty}`]; }
  // What is fixed in the village and the hamlets on a tile
  baseAt(layer, tx, ty) {
    if (this.fixedGone(tx, ty, layer)) return undefined;
    const v = this.village.built?.[`${Math.floor(tx / CHUNK)},${Math.floor(ty / CHUNK)}`]?.[layer]?.[`${tx},${ty}`];
    if (v) return v;
    for (const l of this.layers) { const b = l.baseAt?.(layer, tx, ty); if (b) return b; }
    return undefined;
  }
  // The houses of the village and the hamlets come placed, but they can be taken apart: what was removed is noted in the
  // chunk (gone). The objects layer, with the bare tile (the garden fences were already kept that way); the others, with
  // their layer
  fixedGone(tx, ty, layer = 'placed') { return !!this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.gone?.[goneKey(layer, `${tx},${ty}`)]; }
  yardFenceAt(tx, ty) { return !this.ownAt('placed', tx, ty) && inYard(tx + 0.5, ty + 0.5, 0.6) && parsePlaced(this.baseAt('placed', tx, ty) || '')[0] === 'valla'; }
  // What there is on one layer of a tile, the player's or fixed (or undefined)
  at(layer, tx, ty) { return this.ownAt(layer, tx, ty) ?? this.baseAt(layer, tx, ty); }
  pieceAt(tx, ty) { const v = this.at('placed', tx, ty); return v && PIECES[parsePlaced(v)[0]]; }

  // How worn what a player built in a tile is: 0 as new, 1 weathered, 2 worn (wear.js; what came with the world, always 0)
  // (the storey over an upper floor: its own pieces' wear, 'up:<layer>'; not the ground's under them)
  wearAt(layer, tx, ty) { return this.wear ? this.wear.at(upKey(this.isUp, layer), tx, ty) : 0; }
  // A chunk's content with the player's changes applied
  contentFor(cx, cy) {
    const own = wrapIndex(cx, CHUNK);
    if (own !== cx) {   // (beyond the seam: the same chunk, one turn further)
      const src = this.contentFor(own, cy), k = `${cx},${cy}`, w = this.wrapped.get(k);
      if (w?.src === src) return w.data;
      const data = shifted(src, (cx - own) * CHUNK);
      this.wrapped.set(k, { src, data });
      if (this.wrapped.size > 80) this.wrapped.delete(this.wrapped.keys().next().value);
      return data;
    }
    // (what changes with time, a fire that goes out, a lamp's oil, a cold oven, is looked at again every 5 s of game time; each
    // chunk at its own moment of those 5 s: all at once, the hundred or so chunks the game asks for were merged again in the
    // same frame, a jolt of some 70 ms every 5 s on the Air)
    const key = `${cx},${cy}`, d = this.delta(cx, cy), bucket = Math.floor(this.clock / 5 + (cx * 0.6180339 + cy * 0.4142136) % 1);
    const m = this.merged.get(key);
    // (on a hit, the key moves to the end, if some have come in since: the cache drops the least used, not the first that came in)
    if (m && m.v === (d?.v ?? -1) && m.bucket === bucket) { if (this.mergedN - m.n > 60) { m.n = this.mergedN; this.merged.delete(key); this.merged.set(key, m); } return m.data; }
    const data = this.mergeContent(cx, cy, d, this.gen.content(cx, cy).objects, true);
    this.merged.set(key, { v: d?.v ?? -1, bucket, data, n: ++this.mergedN });
    if (this.merged.size > 300) this.merged.delete(this.merged.keys().next().value);
    return data;
  }
  // What a chunk has for the contact shadow (three/contact3d.js): the same as contentFor, without the flowers and without
  // putting it in any cache. It asks for the 400 chunks around: in contentFor's they would push out the near ones (and
  // world3d rebuilds a chunk's signatures when its object changes), and in the generator's, those the rest of the game
  // uses.
  // Nor does it use delta(), which adds empty fields to the chunks of old games and bloats the save
  colliderShapes(cx, cy) {
    const own = wrapIndex(cx, CHUNK);
    if (own !== cx) return shifted(this.colliderShapes(own, cy), (cx - own) * CHUNK);
    const key = `${cx},${cy}`, d = this.deltas.get(key), m = this.merged.get(key);
    if (m && m.v === (d?.v ?? -1)) return m.data;   // (if contentFor already has it, that: flowers do not count)
    return this.mergeContent(cx, cy, d, this.gen.content(cx, cy, false).objects, false);
  }
  // The generator's nature, minus what was removed, with what is built, what is fixed in the village and the layers'
  // things
  mergeContent(cx, cy, d, base, flowers) {
    const key = `${cx},${cy}`, objects = [], colliders = [], tilled = [], flats = [], floors = [], lights = [];
    for (const o of base) {
      if (o.flower && !flowers) continue;
      if (this.layers.some(l => l.hides?.(o))) continue;   // no trees grow where there is a special place
      if (d?.removed?.[o.key] !== undefined) continue;   // what was felled, mined or mown does not come back: the tile is left free
      if (o.flower && !this.flowerHere(o, d)) continue;
      objects.push(o);
      if (o.col) colliders.push(o.col);
    }
    // (what is left of the trees felled: felling.js. 'x,y,kind[,age]' → the way it was cut from)
    if (d?.stumps) for (const k of Object.keys(d.stumps)) { const o = stumpOf(k, d.stumps[k]); if (o) { objects.push(o); colliders.push(o.col); } }
    if (d?.tilled) for (const t of Object.keys(d.tilled)) tilled.push(t.split(',').map(Number));
    const out = { objects, colliders, flats, floors, lights, solids: [], roofMemo: new Map() };
    const n0 = colliders.length;
    if (d) this.addBuilt(d, out);
    // (dug ground and piled earth: animals and creatures do not go in; players are handled apart, by heights: see
    // digWalls. dig: it is not in the way of placing anything)
    if (d?.dig) for (const t of Object.keys(d.dig)) { const c = t.indexOf(','), tx = +t.slice(0, c), ty = +t.slice(c + 1); colliders.push({ x0: tx, y0: ty, x1: tx + 1, y1: ty + 1, dig: true }); }
    // (las barcas amarradas; load: the big thing left in its bow, if its mark is this boat's: d.boatLoad, carry.js)
    if (d?.boats) for (const [id, b] of Object.entries(d.boats)) if (Array.isArray(b)) { const L = d.boatLoad?.[id], load = Array.isArray(L) && b[3] && L[5] === b[3] && BULKY[L[0]] ? L[0] : undefined; const kind = boatKind(b[5]); objects.push({ boat: true, id, x: b[0], y: b[1], yaw: b[2] || 0, load, kind, fuel: kind === 'motor' ? Math.max(0, +b[6] || 0) : 0, key: `boat:${id}:${b[2] || 0}:${load || ''}${kind ? ':' + kind : ''}` }); }
    const vb = this.village.built?.[key];
    if (vb) this.addBuilt(vb, out, true);
    // (what stands under an upper floor, one's own or the village's (the inn), stops nobody up on it: world/storey.js)
    if (((d?.roof && Object.values(d.roof).includes(UPPER)) || (vb?.roof && Object.values(vb.roof).includes(UPPER)))) for (let i = n0; i < colliders.length; i++) {
      const c = colliders[i];
      if (c.zmax !== undefined || c.zmin !== undefined || c.stair || c.dig) continue;
      const x = c.x ?? (c.x0 + c.x1) / 2, y = c.y ?? (c.y0 + c.y1) / 2;
      if (isDeck(this.at('roof', Math.floor(x), Math.floor(y)))) c.zmax = UNDER;
    }
    for (const layer of this.layers) layer.add(cx, cy, d, out);
    // (the storey over an upper floor: its things, marked upper and keyed apart, drawn by world3d.js one floor up; its colliders
    // stop only whoever is up there (zmin, as the railings; up: nothing put below minds them)
    if ((d && (d.up_placed || d.up_roof)) || this.village.upBuilt?.[key] || (d && builtOver(this, key))) {
      const U = this.upper.contentFor(cx, cy);
      for (const c of U.colliders) colliders.push(liftCollider(c));
      for (const o of U.objects) objects.push({ ...o, upper: (o.upper || 0) + 1, key: 'up:' + o.key });
      for (const o of U.flats) flats.push({ ...o, upper: (o.upper || 0) + 1, key: 'up:' + o.key });
    }
    return { objects, colliders, tilled, flats, floors, lights, solids: out.solids };
  }

  // A rug fits where there is no water, walls, doors, fences, tilled earth or another rug (and, in the
  // village, inside your house)
  rugFits({ x0, y0, w, h }) {
    for (let ty = y0; ty < y0 + h; ty++) for (let tx = x0; tx < x0 + w; tx++) {
      const x = tx + 0.5, y = ty + 0.5;
      if (this.water(x, y) || this.pieceAt(tx, ty) || this.rugAt(tx, ty)) return false;
      if (this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.tilled[`${tx},${ty}`] !== undefined) return false;
      if (inBounds(x, y) && ((!isGrass(x, y) && !inOwnHouse(x, y)) || this.townNo(tx, ty)) && !this.buildAnywhere) return false;
      if (!this.buildAnywhere && this.lotGate?.(tx, ty) === 'no') return false;
    }
    return true;
  }
  // The village says no to building on this tile (townLand), but on a plot of yours (lots.js: lotGate, set by the plots for
  // sale on the world, 'own' | 'no' | null; seen through the upper storey and the plans' overlay too, which inherit it)
  townNo(tx, ty) { return townLand(tx, ty) && this.lotGate?.(tx, ty) !== 'own'; }
  // Is any rug on this tile? (the biggest are 4 long: those around are checked)
  rugAt(tx, ty) { return !!this.rugAnchor(tx, ty); }
  // The tile where the rug covering this tile is stored (or null)
  rugAnchor(tx, ty) {
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const v = this.at('rug', tx + dx, ty + dy);
      if (!v) continue;
      const r = rugRect(tx + dx, ty + dy, parsePlaced(v)[1]);
      if (tx >= r.x0 && tx < r.x0 + r.w && ty >= r.y0 && ty < r.y0 + r.h) return [tx + dx, ty + dy];
    }
    return null;
  }
  // Is there behind it (the side opposite its front) a plain wall to set the hearth against or hang a painting? (not on
  // windows, the glass wall or one that already has a painting)
  wallBehind(tx, ty, rot) {
    const [fx, fy] = front(rot), v = this.at('placed', tx - fx, ty - fy);
    return !!v && PIECES[parsePlaced(v)[0]]?.kind === 'wall' && !/^(ventana|muro_cuadro|glass_wall)/.test(v) && !PIECES[parsePlaced(v)[0]].window;
  }
  // A chair facing a table (or a tile of a big table) is tucked under it
  tuckShift(id, tx, ty, rot) {
    if (id !== 'silla') return null;
    const [fx, fy] = front(rot), x = tx + fx, y = ty + fy, v = this.at('placed', x, y), a = v ? null : this.anchorOf(x, y);
    const table = v ? parsePlaced(v)[0] : a && parsePlaced(this.at('placed', ...a))[0];
    return TABLES.has(table) ? [fx * TUCK, fy * TUCK] : null;
  }
  // How far what is placed moves: under the table or against the wall behind
  shiftFor(id, tx, ty, rot) { return this.tuckShift(id, tx, ty, rot) || this.wallShift(id, tx, ty, rot); }
  // What has a back (bed, shelf, hearth) moves against the wall it has behind it (the side opposite its front):
  // walls are thin and run down the middle of their tile, so without this there would be a gap
  wallShift(id, tx, ty, rot) {
    const back = BACK[id];
    const [fx, fy] = front(rot);
    if (!back || this.pieceAt(tx - fx, ty - fy)?.kind !== 'wall') return [0, 0];
    const d = back - (1 - T - 0.01);
    return [fx * d, fy * d];
  }

  // Under a wall or a door, the floor only covers the side that has floor next to it (the inside of the house),
  // so the house ends at the wall. Returns [x0, x1, y0, y1] relative to the centre, or nothing if it goes whole.
  floorClip(tx, ty) {
    const p = this.pieceAt(tx, ty);
    if (p?.kind !== 'wall' && p?.kind !== 'door') return;
    let alongX, alongY;
    if (p.kind === 'door') {
      const solid = (x, y) => { const q = this.pieceAt(x, y); return q && q.kind !== 'fence' && q.kind !== 'gate' && q.kind !== 'pipe'; };
      alongX = solid(tx - 1, ty) || solid(tx + 1, ty) || !(solid(tx, ty - 1) || solid(tx, ty + 1)); alongY = !alongX;
    } else {
      const joins = (x, y) => ['wall', 'door'].includes(this.pieceAt(x, y)?.kind);
      alongX = joins(tx - 1, ty) || joins(tx + 1, ty); alongY = joins(tx, ty - 1) || joins(tx, ty + 1);
      if (!alongX && !alongY) alongX = true;
    }
    const fl = (x, y) => !!this.at('floor', x, y) || (this.glassRoofAt(x, y) && !['wall', 'door'].includes(this.pieceAt(x, y)?.kind));   // (a greenhouse has the bare soil for a floor)
    const span = (lo, hi) => lo === hi ? [-0.5, 0.5] : lo ? [-0.5, 0] : [0, 0.5];
    const [y0, y1] = alongX ? span(fl(tx, ty - 1), fl(tx, ty + 1)) : [-0.5, 0.5];
    const [x0, x1] = alongY ? span(fl(tx - 1, ty), fl(tx + 1, ty)) : [-0.5, 0.5];
    if (x1 - x0 < 1 || y1 - y0 < 1) return [x0, x1, y0, y1];
  }

  // What is built in a chunk: floors, walls, doors, fences, hearths, roofs, stations and furniture.
  // src: { placed, floor, roof } per tile. fixed: it belongs to the village or a hamlet (it comes placed: what is removed is
  // noted in gone).
  addBuilt(src, out, fixed = false) {
    const { objects, colliders, flats, floors, lights } = out;
    const base = (t, layer, id) => {
      const [tx, ty] = t.split(',').map(Number);
      const o = { x: tx + 0.5, y: ty + 0.5, key: `${layer}:${t}`, placed: id, layer, tile: [tx, ty] };
      if (fixed) { o.fixed = true; if (layer === 'placed' && id === 'valla' && inYard(tx + 0.5, ty + 0.5, 0.6)) o.yard = true; }   // (yard: your garden's fence, which can be picked up)
      return o;
    };
    // What is fixed does not overwrite what the player put on the same tile and layer
    const taken = (layer, t) => { if (!fixed) return false; const [tx, ty] = t.split(',').map(Number); return this.ownAt(layer, tx, ty) || this.fixedGone(tx, ty, layer); };
    // (things from a newer version that are not known: objects, as a box with «?» (see unknownObject); paintings and
    // rugs, as a plank with «?»; floors and roofs, as the wooden and the red ones: see build3d.js)
    const known = id => fixed || !!PIECES[id] || !!ITEMS[id];
    for (const [t, id] of Object.entries(src.floor || {})) {
      if (taken('floor', t)) continue;
      floors.push(base(t, 'floor', id));
    }
    for (const [t, raw] of Object.entries(src.placed || {})) {
      if (taken('placed', t)) continue;
      const [id, rot] = parsePlaced(raw), piece = PIECES[id], o = base(t, 'placed', id), [tx, ty] = o.tile;
      if (!known(id)) { o.raw = raw; unknownObject(o, id, src.pos?.[o.key], out); objects.push(o); continue; }
      if (piece?.kind === 'wall') {
        // A thin wall that joins the walls and doors next to it; it only collides with its thickness
        const joins = (x, y) => ['wall', 'door'].includes(this.pieceAt(x, y)?.kind);
        const mask = (joins(tx + 1, ty) ? 1 : 0) | (joins(tx - 1, ty) ? 2 : 0) | (joins(tx, ty + 1) ? 4 : 0) | (joins(tx, ty - 1) ? 8 : 0);
        o.wallId = id; o.mask = mask;
        o.wall = true; o.window = id.startsWith('ventana') && !((mask & 3) && (mask & 12));   // (in a corner or a T there is no opening: it is a wall)
        for (const [x0, x1, y0, y1] of wallRuns(mask)) colliders.push({ x0: o.x + x0, y0: o.y + y0, x1: o.x + x1, y1: o.y + y1, wall: true });
        if (o.window && !this.doorClosed(tx, ty)) lights.push({ x: o.x, y: o.y, z: WINDOW_Z, r: 34, window: true });   // (shut, no light comes out)
        else if (piece.window) lights.push({ x: o.x, y: o.y, z: WINDOW_Z, r: 34, window: true });
      } else if (piece?.kind === 'door') {
        const solid = (x, y) => { const p = this.pieceAt(x, y); return p && p.kind !== 'fence' && p.kind !== 'gate' && p.kind !== 'pipe'; };   // (a pipe through the doorway does not turn it: pipes.js)
        const alongX = solid(tx - 1, ty) || solid(tx + 1, ty) || !(solid(tx, ty - 1) || solid(tx, ty + 1));
        const closed = !piece.open && this.doorClosed(tx, ty);
        o.wall = true; if (piece.open) o.arch = alongX ? 'x' : 'y'; else o.door = alongX ? 'x' : 'y';   // (an arch: nothing to open)
        // (shut: the leaf closed. The contact shadow always sees it as its two jambs: see world/contact.js)
        if (closed) colliders.push(alongX ? { x0: tx, y0: ty + 0.38, x1: tx + 1, y1: ty + 0.62, wall: true, shut: true } : { x0: tx + 0.38, y0: ty, x1: tx + 0.62, y1: ty + 1, wall: true, shut: true });
        else if (alongX) colliders.push({ x0: tx, y0: ty + 0.38, x1: tx + 0.14, y1: ty + 0.62, wall: true }, { x0: tx + 0.86, y0: ty + 0.38, x1: tx + 1, y1: ty + 0.62, wall: true });
        else colliders.push({ x0: tx + 0.38, y0: ty, x1: tx + 0.62, y1: ty + 0.14, wall: true }, { x0: tx + 0.38, y0: ty + 0.86, x1: tx + 0.62, y1: ty + 1, wall: true });
      } else if (piece?.kind === 'gate') {
        // Gate: it goes in line with the fences at its sides. Shut, it collides like a fence (on horseback it is
        // jumped); open, only its posts collide
        const f = (x, y) => fenceJoins(this, x, y);
        const alongX = f(tx - 1, ty) || f(tx + 1, ty) || !(f(tx, ty - 1) || f(tx, ty + 1));
        o.door = alongX ? 'x' : 'y'; o.gate = true;
        // (two side by side are a double gate: no post between them, so a cart goes through; pieces.js gatePair)
        const pair = gatePair(this, tx, ty, alongX);
        // (rail: the top of what a vault puts its hand on, m, build3d.js gateTile and gateLeaf: speedvault.js. gatePost: alone,
        // the gate open, never vaulted: one goes through between them)
        for (const s of [-0.5, 0.5]) if (!(pair && Math.sign(s) === pair)) colliders.push(alongX ? { x: o.x + s, y: o.y, r: 0.12, low: true, rail: 1.07, gatePost: true } : { x: o.x, y: o.y + s, r: 0.12, low: true, rail: 1.07, gatePost: true });
        if (this.doorClosed(tx, ty)) colliders.push(alongX ? { x0: tx, y0: o.y - 0.08, x1: tx + 1, y1: o.y + 0.08, low: true, shut: true, rail: 0.83 } : { x0: o.x - 0.08, y0: ty, x1: o.x + 0.08, y1: ty + 1, low: true, shut: true, rail: 0.83 });
      } else if (piece?.kind === 'fence') {
        o.fence = true;
        // (broken by a vehicle: a gap, nothing to bump into, src/wreck.js; still a fence to take down or mend)
        if (this.brokeAt(tx, ty)) { o.broken = true; o.mask = 0; o.reach = [0.5, 0.5, 0.5, 0.5]; objects.push(o); continue; }
        const f = (x, y) => fenceRailJoins(this, x, y);   // (not towards a broken one: a gap)
        const mask = (f(tx + 1, ty) ? 1 : 0) | (f(tx - 1, ty) ? 2 : 0) | (f(tx, ty + 1) ? 4 : 0) | (f(tx, ty - 1) ? 8 : 0);
        o.mask = mask;
        // (low: es baja; a caballo, saltando, se pasa por encima. rail, post: the tops of the rails and of the post, m,
        // build3d.js fenceTile: where a vault's hand goes, speedvault.js)
        const stone = id === 'valla_piedra', rail = stone ? 0.62 : 0.82;
        colliders.push({ x: o.x, y: o.y, r: 0.12, low: true, rail: stone ? 0.8 : 0.96 });
        // (towards a wall, up to its face: fenceReach in pieces.js, so nothing slips through between the two)
        const reach = (x, y) => fenceReach(this, x, y);
        o.reach = [reach(tx + 1, ty), reach(tx - 1, ty), reach(tx, ty + 1), reach(tx, ty - 1)];
        if (mask & 1) colliders.push({ x0: o.x, y0: o.y - 0.08, x1: o.x + o.reach[0], y1: o.y + 0.08, low: true, rail });
        if (mask & 2) colliders.push({ x0: o.x - o.reach[1], y0: o.y - 0.08, x1: o.x, y1: o.y + 0.08, low: true, rail });
        if (mask & 4) colliders.push({ x0: o.x - 0.08, y0: o.y, x1: o.x + 0.08, y1: o.y + o.reach[2], low: true, rail });
        if (mask & 8) colliders.push({ x0: o.x - 0.08, y0: o.y - o.reach[3], x1: o.x + 0.08, y1: o.y, low: true, rail });
      } else if (piece?.kind === 'post') {
        o.post = true;
        colliders.push({ x: o.x, y: o.y, r: piece.r });
      } else if (piece?.kind === 'pipe') {
        // A water pipe (pipes.js): low on the floor or half buried, walked over, so nothing to bump into. mask: the sides it
        // runs to (pieces.js pipeSides), for aiming at it (build.js pieceBoxes)
        o.pipe = true; o.mask = pipeMask(pipeSides(this, tx, ty));
      } else if (piece?.kind === 'hearth') {
        // A hearth with a chimney, its back to the wall behind it: it gives light and heat; the game draws the fire in
        // the hearth's mouth
        const [sx, sy] = this.wallShift(id, tx, ty, rot), [fx, fy] = front(rot), [ux, uy] = SIDE[(rot || 0) % 4];
        o.x += sx; o.y += sy; o.rot = rot;
        const at = (a, b) => [o.x + ux * a + fx * b, o.y + uy * a + fy * b];   // (a: across; b: forward)
        o.off = this.lightOff(tx, ty);   // (put out: no fire or light)
        o.glow = o.off ? null : GLOW[id]; o.fire = o.off ? null : [...at(0, 0.2), 3, 5]; o.hearth = true;
        if (LIGHT[id] && !o.off) { const [lx, ly, lz, lr] = LIGHT[id], [x, y] = at(lx, ly); lights.push({ x, y, z: lz, r: lr }); }
        const [[ax, ay], [bx, by]] = [at(-0.46, -0.44), at(0.46, 0.32)];
        colliders.push({ x0: Math.min(ax, bx), y0: Math.min(ay, by), x1: Math.max(ax, bx), y1: Math.max(ay, by), piece: true });
      } else if (watchtower(id)) {
        // A watchtower one builds: one climbs it as the others (tower.js); for what is put by it, its box
        const W = watchtower(id), S = halfOf(W) + 0.5, [x, y] = src.pos?.[o.key] || [tx + 0.5, ty + 0.5], a = (rot % 4) * Math.PI / 2, h = W.h, L = src.lvl?.[t] || 0;
        const lit = !!W.light && this.litFire(tx, ty);
        Object.assign(o, { x, y, yaw: a, rot, free: true, tower: { x, y, h, yaw: a, light: W.light, lit, bell: W.bell }, model: this.towerModel(id, x, y, L, this.towerGround(tx, ty, halfOf(W))[1], lit), obb: aabb(x - S, y - S, x + S, y + S) });
        if (W.light) { for (const c of lighthouseColliders(x, y, `w:${t}`, a)) colliders.push(Object.assign(c, { free: true })); if (lit) lights.push({ x, y, z: 160, r: 120 }); }
        else if (W.bell) for (const c of bellColliders(x, y, { door: a, key: `w:${t}`, foot: L })) colliders.push(Object.assign(c, { free: true }));
        else for (const c of towerColliders(x, y, { h, yaw: a, key: `w:${t}` })) colliders.push(Object.assign(c, { free: true }));
        out.solids.push({ ...o.obb, y0: 0, y1: h + TOWER.parapet });
      } else if (deckSpec(id)) {
        const D = deckOfId(id, tx, ty, rot), R = deckBox(D);
        Object.assign(o, { x: D.x, y: D.y, yaw: D.yaw, rot, free: true, deck: D, model: `${id}:${D.L}`, flatY: true, fx: [R[0], R[2]], fy: [R[1], R[3]] });
        for (const c of deckColliders(D)) colliders.push(Object.assign(c, { free: true }));
      } else if (src.pos?.[o.key] || BIG_HOUSE.has(id) || id === CARPORT_ID || wellSpec(id) || id === BARROW.ID || id === CART.ID || HORSE_THINGS.has(id) || FIRE_MODEL[id]) {   // (the big houses, even if placed by tiles before they grew, take up their own room; a well put with /setblock, with no spot, goes in the centre; the wheelbarrow is always free)
        o.off = this.lightOff(tx, ty) || (id === 'bread_oven' && !!this.ovenCold?.(tx, ty)) || (id === 'oil_lamp' && !this.litFire(tx, ty)) || (id === 'lampara' && !fixed && this.lampDark(tx, ty));   // (an oil lamp: alight only while its oil lasts, items.js)   // (a bread oven, hot only while baking: bakery.js)
        // (the wheelbarrow draws what it carries: its big things and, with stacks in it, a heap. Its boxes stay the empty one's)
        if (id === BARROW.ID) { const ids = (src.barrow?.[t]?.l || []).map(e => e?.[0]).filter(i => BULKY[i]), full = !!src.chest?.[t]?.some(Boolean); if (ids.length || full) o.model = barrowKey(ids, full); }
        // (the cart too, and with its horse in the shafts it stands level: cart.js)
        if (id === CART.ID) { const B = src.barrow?.[t], ids = (B?.l || []).map(e => e?.[0]).filter(i => BULKY[i]), full = !!src.chest?.[t]?.some(Boolean); o.model = cartKey(ids, full, B?.h ? 'h' : ''); }
        if (BIG_HOUSE.has(id) && src.door?.[`${tx},${ty}`] === 0) o.model = `${id}:shut`;
        if (id === CARPORT_ID) o.model = `${id}:${src[GARAGE_DOOR]?.[t] === 1 ? 'open' : 'shut'}`;   // (its walls bump, and its door shut)
        if (STORES[id]) o.model = STORES[id](src, t);
        if (id === 'encimera' && !fixed) o.model = this.counterModel(tx, ty);
        const W = wellSpec(id), half = (W?.n || 1) / 2;
        if (id === 'pozo') o.model = wellModel(src.lvl?.[t], src.dig?.[t]);   // (down to the bottom of the hole)
        else if (W) o.model = wellModel(src.lvl?.[t], this.wellBottom(tx, ty, W.n), id);   // (the big one: down to its deepest tile)
        const fire = FIRE_MODEL[id], lit = !!fire && this.litFire(tx, ty), own = src.models?.[o.key];   // (own: how the one of a place is; explore.js)
        if (fire) o.model = own ? (lit ? own.replace(/:(laid|cold)/, ':lit') : own) : fire(lit); else if (own) o.model = own;
        // (a signpost somebody has written on: roadside.js)
        if (id === 'signpost' && !fixed) { const m = src.signs?.[t] && this.signModel?.(t, src.signs[t], ...src.pos[o.key]); if (m) o.model = m; }
        if (freeObject(o, id, rot, src.pos?.[o.key] || [tx + half, ty + half, (rot % 4) * Math.PI / 2], out)) { flats.push(o); continue; }
        if (fire) { o.lit = lit; o.glow = lit ? GLOW.horno : null; }
      } else {
        o.off = this.lightOff(tx, ty) || (id === 'bread_oven' && !!this.ovenCold?.(tx, ty)) || (id === 'oil_lamp' && !this.litFire(tx, ty)) || (id === 'lampara' && !fixed && this.lampDark(tx, ty));
        const tuck = this.tuckShift(id, tx, ty, rot);
        if (tuck) o.tuck = true;
        if (STORES[id]) o.model = STORES[id](src, t);
        if (id === 'encimera' && !fixed) o.model = this.counterModel(tx, ty);
        if (itemObject(o, id, rot, colliders, lights, tuck || this.wallShift(id, tx, ty, rot))) { flats.push(o); continue; }
      }
      objects.push(o);
    }
    // Paintings: hung on the wall behind; they do not collide (there may be furniture underneath)
    // (things from a newer version: a plank with «?» hung like a painting, noted so it can say what it is)
    for (const [t, raw] of Object.entries(src.hang || {})) {
      if (taken('hang', t)) continue;
      const [id, rot] = parsePlaced(raw), o = base(t, 'hang', id), [sx, sy] = this.wallShift(known(id) ? id : 'cuadro_valle', ...o.tile, rot);
      o.x += sx; o.y += sy; o.rot = rot;
      if (!known(id)) Object.assign(o, { placed: undefined, unknown: id, model: 'unknown_hang' });
      flats.push(o);
    }
    // Rugs, at the chosen size (their "turn") around their tile; they do not collide either (furniture goes on them)
    for (const [t, raw] of Object.entries(src.rug || {})) {
      if (taken('rug', t)) continue;
      const [id, k] = parsePlaced(raw), o = base(t, 'rug', id), r = rugRect(...o.tile, k), fp = src.pos?.[o.key];
      // (things from a newer version: a flat plank with «?» in the middle of what it covers, noted so it can say what it
      // is)
      if (!known(id)) { const [x, y, yaw] = fp || [r.x0 + r.w / 2, r.y0 + r.h / 2, 0]; Object.assign(o, { x, y, yaw, placed: undefined, unknown: id, model: 'unknown_rug', fx: [r.x0, r.x0 + r.w], fy: [r.y0, r.y0 + r.h] }); flats.push(o); continue; }
      Object.assign(o, { x: r.x0 + r.w / 2, y: r.y0 + r.h / 2, rug: r, model: `rug:${id}:${r.w}x${r.h}`, fx: [r.x0, r.x0 + r.w], fy: [r.y0, r.y0 + r.h] });
      if (fp) { Object.assign(o, { x: fp[0], y: fp[1], yaw: fp[2], free: true, fx: null, fy: null }); o.obb = obb(fp[0], fp[1], r.w / 2 - 0.06, r.h / 2 - 0.06, fp[2]); }   // (free: where it was put, turned)
      flats.push(o);
    }
    for (const [t, id] of Object.entries(src.roof || {})) {
      if (taken('roof', t)) continue;
      const o = base(t, 'roof', known(id) ? id : undefined), [tx, ty] = o.tile;   // (without placed, the unknown: it is not noted)
      const under = this.at('placed', tx, ty), chimney = !!under && parsePlaced(under)[0] === 'chimenea';
      o.roof = true;
      if (chimney) o.chimneyTop = [o.x, o.y];
      // (an upper floor: open over a stairs; if not, a railing on its open edges. mask: which, for the drawing: world3d.js)
      if (isDeck(id)) {
        const S = this.stairsNear(o.x, o.y);
        if (S.some(q => stairCovers(q, tx, ty))) o.mask = 'h';
        else {
          const k = this.upper.pieceAt(tx, ty)?.kind;
          // (a door up there leads out onto a balcony, an upper floor's tile beyond the wall; with none, a railing across its
          // open side, as a French window's: one does not step out into the air)
          o.mask = k === 'wall' || (k === 'door' && !DOOR_RAIL) ? 0 : railMask(tx, ty, (x, y) => !this.upperWalk(x, y, S), S);
          for (const c of railColliders(tx, ty, o.mask)) colliders.push(c);
        }
      }
      objects.push(o);
    }
  }

  // A roof's shape on a tile: the heights of its corners and its centre (in levels) and on which sides
  // it ends (eaves). It is worked out for the whole roof region joined to the tile (also if it goes on into
  // another chunk) and remembered in memo so as not to repeat it tile by tile.
  roofGeometry(tx, ty, memo) {
    const key = `${tx},${ty}`;
    if (memo.has(key)) return memo.get(key);
    // A 4-connected region of roofed tiles
    const region = new Set([key]), todo = [[tx, ty]], tiles = [];
    while (todo.length && region.size <= ROOF_MAX_TILES) {
      const [x, y] = todo.pop();
      tiles.push([x, y]);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const k = `${nx},${ny}`;
        if (!region.has(k) && this.roofAt(nx, ny)) { region.add(k); todo.push([nx, ny]); }
      }
    }
    // The region's edges (tile sides with no roof on the other side), as segments [x0, y0, x1, y1]
    const edges = [];
    const has = (x, y) => region.has(`${x},${y}`);
    for (const [x, y] of tiles) {
      if (!has(x, y - 1)) edges.push([x, y, x + 1, y]);
      if (!has(x, y + 1)) edges.push([x, y + 1, x + 1, y + 1]);
      if (!has(x - 1, y)) edges.push([x, y, x, y + 1]);
      if (!has(x + 1, y)) edges.push([x + 1, y, x + 1, y + 1]);
    }
    const pitch = roofPitch(this, tiles), gable = roofShape(tiles, has, pitch);   // (rectangular ones get a gable roof: see roof.js)
    for (const [x, y] of tiles) {
      const D = gable.gable ? gable.H : (px, py) => roofDistance(px, py, edges) * pitch;
      const h = { nw: D(x, y), ne: D(x + 1, y), se: D(x + 1, y + 1), sw: D(x, y + 1), c: D(x + 0.5, y + 0.5) };
      const eaves = { n: !has(x, y - 1), e: !has(x + 1, y), s: !has(x, y + 1), w: !has(x - 1, y) };
      memo.set(`${x},${y}`, { h, eaves });
    }
    return memo.get(key);
  }

  // Removes a gathered object
  remove(o) {
    if (o.kind === 'stump') { const cx = Math.floor(o.x / CHUNK), cy = Math.floor(o.y / CHUNK), d = this.delta(cx, cy, true); if (d.stumps) delete d.stumps[o.key.slice(6)]; this.touch(cx, cy); return; }
    if (o.planted) return o.planted.remove(o);   // trees planted by the player
    const cx = Math.floor(o.x / CHUNK), cy = Math.floor(o.y / CHUNK);
    this.delta(cx, cy, true).removed[o.key] = this.clock;
    this.touch(cx, cy);
  }

  // Wild flowers come out by season (gen.js, flowerShows) and not where something was built, tilled or sown
  flowerHere(o, d) {
    if (!flowerShows(o, lookSeason(this.gen.season, o.x, o.y))) return false;
    const tx = Math.floor(o.x), ty = Math.floor(o.y), k = `${tx},${ty}`;
    if (d && (d.tilled[k] !== undefined || d.crops?.[k] || d.dig?.[k] !== undefined)) return false;
    return !this.at('floor', tx, ty) && !this.at('placed', tx, ty) && !this.towerOf(tx, ty);
  }

  // ---------- the grass of the tiles (gen.grassAt) ----------
  // Is there grass on the tile? The world's, if nothing is built, tilled or sown there and it was not mown
  // less than GRASS_REGROW days ago (today: the game's day)
  mownAt(tx, ty, today) { const v = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.mown?.[`${tx},${ty}`]; return v !== undefined && today - v < GRASS_REGROW; }
  grassAt(tx, ty, today) {
    const x = tx + 0.5, y = ty + 0.5;
    if (!inPlanet(x, y) || !this.gen.grassAt(tx, ty) || !isGrass(x, y)) return false;
    if (this.at('floor', tx, ty) || this.at('placed', tx, ty)) return false;
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), k = `${tx},${ty}`;
    if (d && (d.tilled[k] !== undefined || d.crops?.[k])) return false;
    if (this.mownAt(tx, ty, today) || this.digH(tx, ty) !== null || this.towerOf(tx, ty) || this.layers.some(l => l.blocks?.(tx, ty))) return false;
    // (nor on slopes where the ground is rock, nor on those not painted: the same sum as the tufts, nature3d.js)
    const g = this.gen, sx = groundSmooth(g, x + 0.5, y, this) - groundSmooth(g, x - 0.5, y, this), sz = groundSmooth(g, x, y + 0.5, this) - groundSmooth(g, x, y - 0.5, this);
    return ihash(tx, ty, g.seed + 24) <= grassKeep(Math.hypot(sx, sz));
  }
  // Can animals graze here? All the grass (the village's too: the roads, the square, the pond and the houses
  // no longer have it) except your garden's, save for those who live in it (yard: their house is in the garden). What they
  // eat is left as mown (mow), for everyone
  pasture(tx, ty, today, yard = false) { return (yard || !inYard(tx + 0.5, ty + 0.5, 0.5)) && this.grassAt(tx, ty, today); }
  // Mowing it (with the scythe: see gather.js) or an animal eating it: it stays mown until it grows back (and what was
  // mown long ago is forgotten)
  mow(tx, ty, today) {
    const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK), m = (this.delta(cx, cy, true).mown ||= {});
    for (const [k, v] of Object.entries(m)) if (today - v >= GRASS_REGROW) delete m[k];
    m[`${tx},${ty}`] = today;
    this.touch(cx, cy);
  }

  // Can this tile be tilled? Earth with grass, with nothing on it and off the village road.
  canTill(tx, ty) {
    const x = tx + 0.5, y = ty + 0.5, b = this.gen.biomeAt(x, y);
    if (!inPlanet(x, y)) return false;
    if (![B.MEADOW, B.FOREST, B.PINES, B.SWAMP].includes(b) || this.water(x, y)) return false;   // (nor in dug ground that has water)
    const lot = this.buildAnywhere ? null : this.lotGate?.(tx, ty);   // (a plot bought: lots.js)
    if (lot === 'no' || (inBounds(x, y) && (!isGrass(x, y) || (villageLand(tx, ty) && lot !== 'own')))) return false;
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK));
    if (d && d.tilled[`${tx},${ty}`] !== undefined) return false;
    if (this.at('placed', tx, ty) || this.at('floor', tx, ty) || this.towerOf(tx, ty)) return false;
    // (nor under a rug or the foot of a bed, nor where a piece is drawn: it would end the bed once built, endBeds. A roof
    // alone keeps its bed, as it always did: a porch on posts)
    const plan = d?.plan, k = `${tx},${ty}`;
    if (plan && (plan['placed:' + k] || plan['floor:' + k])) return false;
    if (this.anchorOf(tx, ty) || this.rugAt(tx, ty)) return false;
    return !this.collidersNear(x, y).some(c => clashes(c, x, y, 0.45));
  }
  till(tx, ty) {
    const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK);
    this.setLevel(tx, ty, 'tierra');   // (tilled ground, at the ground's height)
    const d = this.delta(cx, cy, true);
    d.tilled[`${tx},${ty}`] = this.clock;
    if (d.weeds) delete d.weeds[`${tx},${ty}`];   // (turned over: no weeds left from before)
    this.touchAround(tx, ty);   // (a tilled neighbour in the next chunk joins it: three/world3d.js, tilledMask)
  }

  // Can something be placed on this tile? Firm ground, free and not on the village road.
  // Each layer has its rules: the floor goes under everything and the roof needs a wall or a floor under it.
  // Inside your house one can build even if it is village land.
  canPlace(tx, ty, id, player, rot = 0) {
    if (extraTiles(id, tx, ty, rot).some(t => !this.canPlace(...t, 'silla', player))) return false;   // the other tiles have to fit too
    const x = tx + 0.5, y = ty + 0.5, layer = layerOf(id), k = `${tx},${ty}`;
    if (!inPlanet(x, y)) return false;   // (on the planet's seam, from the other side, or beyond a pole)
    if (!this.buildAnywhere && this.lotGate?.(tx, ty) === 'no') return false;   // (somebody else's plot: lots.js)
    if (layer === 'rug') return this.rugFits(rugRect(tx, ty, rot));
    if (this.wellAt(x, y)) return false;   // (nothing on a well: not even a floor, which would cover its mouth and float when it goes)
    if (this.towerOf(tx, ty) || this.deckAt(x, y) !== null) return false;   // (nor on a watchtower's base, nor on a jetty or a bridge)
    if (this.water(x, y)) return false;
    // (in the village, on grass and in houses; fences and their gates, also anywhere in your garden, the gap in the path too; in admin mode, anywhere)
    if (inBounds(x, y) && ((!isGrass(x, y) && !inOwnHouse(x, y) && !inVillageHouse(x, y)) || this.townNo(tx, ty)) && !this.buildAnywhere && !(['fence', 'gate', 'pipe'].includes(PIECES[id]?.kind) && inYard(x, y, 0.6))) return false;
    // (in the village, a door or a gate is not put next to a hole or a mound: nobody digs in front of a door,
    // see digWhy, and the way in would be blocked)
    if (['door', 'gate'].includes(PIECES[id]?.kind) && this.holeBeside(tx, ty)) return false;
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK));
    if (this.at(layer, tx, ty) || (d?.tilled[k] !== undefined && id !== GLASS_ROOF)) return false;   // (a glass roof goes over a bed)
    if (layer === 'placed' && WRECK_ON && d?.rubble?.[k]) return false;   // (rubble there: picked up first, src/wreck.js)
    if (layer === 'placed' && this.reserved?.has(k) && id !== 'silla' && id !== 'taburete') return false;   // (the seat of someone from the tavern, even if they are not there now)
    if (layer === 'floor') return true;
    // (a roof goes where something holds it, floors do not: structure.js. Creative, anywhere)
    if (layer === 'roof' && this.underCanopy(tx, ty)) return false;
    if (layer === 'roof') return supportOn() ? this.buildAnywhere || !roofWhy(this, tx, ty) : !!(this.at('floor', tx, ty) || ['wall', 'door'].includes(this.pieceAt(tx, ty)?.kind));
    if (supportOn() && !this.buildAnywhere && !frameOk(this, tx, ty, id)) return false;   // (a door, a window or a gate, in its frame)
    if (this.layers.some(l => l.blocks?.(tx, ty))) return false;
    // (a pipe is walked over and bumps into nothing: on any free tile, the player's own too, but not under the foot of a tub or
    // a bed laid by tiles; pipes.js)
    if (PIECES[id]?.kind === 'pipe') return !this.anchorOf(tx, ty);
    if ((id === 'candelabro' || id === 'chimenea' || layer === 'hang') && !this.roofAt(tx, ty)) return false;   // (indoors: the candelabrum hangs from the ceiling)
    if ((id === 'chimenea' || layer === 'hang') && !this.wallBehind(tx, ty, rot)) return false;
    if (layer === 'hang' || ITEMS[id]?.place === 'flat') return true;
    if (player && Math.abs(player.x - x) < 0.8 && Math.abs(player.y - y) < 0.8) return false;   // no encerrarse
    return !this.collidersNear(x, y).some(c => clashes(c, x, y, 0.4));
  }
  // Is there dug or piled ground next to this village tile? (no door goes there: canPlace)
  holeBeside(tx, ty) { return inBounds(tx + 0.5, ty + 0.5) && this.digChunks.size > 0 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([i, j]) => this.digH(tx + i, ty + j) !== null); }
  place(tx, ty, id, rot = 0) {
    const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK), layer = layerOf(id), d = this.delta(cx, cy, true);
    this.endBeds(tx, ty, id, rot);
    this.setLevel(tx, ty, id);   // (before putting it: what was on the tile before, with no height, is told apart this way)
    (d[layer] ||= {})[`${tx},${ty}`] = rot ? `${id}@${rot}` : id;
    this.wear?.put(d, layer, `${tx},${ty}`, id);   // (as new: wear.js)
    if (layer === 'roof') this.roofNote(d, `${tx},${ty}`);
    if (layer === 'placed') this.wallNote(d, `${tx},${ty}`, id);
    if (layer === 'placed') this.unpaint(d, `${tx},${ty}`, id);   // (what another piece left there, if this one does not take it)
    if (layer === 'placed' && d.broke) delete d.broke[`${tx},${ty}`];   // (a mark another game left: src/wreck.js)
    this.planGone(d, layer, tx, ty);
    if (deckSpec(id)) this.setDeck(id, tx, ty, rot);
    if (PIECES[id]?.kind === 'gate') (d.closed ||= {})[`${tx},${ty}`] = true;   // (the gate starts shut: the pen already keeps animals in)
    if (CHESTS[id]) (d.chest ||= {})[`${tx},${ty}`] = Array(CHESTS[id][0]).fill(null);   // (the backpack on the ground is like a chest; the wardrobe, for clothes)
    // (a wheelbarrow gets its id once, here: it keeps it while pushed and parked again, and the host arbitrates by it; barrow.js)
    if (id === BARROW.ID || id === CART.ID) (d.barrow ||= {})[`${tx},${ty}`] = { id: randomId(), l: [] };
    this.touchAround(tx, ty);
    if (id === STAIRS) this.touchStair(d.pos?.[`placed:${tx},${ty}`]);
  }
  // A piece that stands on a bed ends it (the owner's rule, 2026-12-08): whatever path put it there (Nilo's enlargement
  // of the house, layHouse, never asked canPlace), its soil goes back to plain ground as untill leaves it, and what grew
  // in it falls on the tile (onBedEnd: farm.js bedBuilt). A roof keeps its bed (a glass one is a greenhouse, greenhouse.js;
  // another, a porch on posts: tilling under it was always allowed); what hangs stands on nothing. Every placing goes
  // through here, so the hammer, the crew, creative and a guest's claims all share it
  endBeds(tx, ty, id, rot = 0) {
    const layer = layerOf(id);
    if (layer === 'roof' || layer === 'hang') return;
    if (layer === 'rug') { const r = rugRect(tx, ty, rot); for (let y = r.y0; y < r.y0 + r.h; y++) for (let x = r.x0; x < r.x0 + r.w; x++) this.endBed(x, y, true); return; }
    this.endBed(tx, ty, true);
    for (const [x, y] of extraTiles(id, tx, ty, rot)) this.endBed(x, y, true);
  }
  endBed(tx, ty, drop = false) {
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), k = `${tx},${ty}`;
    if (d?.tilled?.[k] === undefined) return false;
    if (drop) try { this.onBedEnd?.(tx, ty, d, k); } catch (e) { console.warn(e); }
    delete d.tilled[k];
    for (const f of [d.crops, d.wet, d.moist, d.mulch, d.weeds, d.cover]) if (f) delete f[k];   // (its soil is remembered and rests: farm.js restSoil)
    this.dropLevel(tx, ty);
    this.touchAround(tx, ty);
    return true;
  }
  // Is there a piece on this bed? A wall, a floor, the foot of a bed or a rug that covers it (a roof alone: no, endBeds)
  bedBuilt(d, k) {
    if (d.placed?.[k] || d.floor?.[k]) return true;
    const [tx, ty] = k.split(',').map(Number);
    return !!(this.anchorOf(tx, ty) || this.rugAt(tx, ty));
  }
  // Beds of a chunk with a piece on them (an old game, from before endBeds; a guest's older game): ended (its level stays:
  // the piece has it). Loading, with nothing dropped; drop (the world holder, for a guest's older game), what grew falls as
  // endBed lets it. Only what the chunk has tilled is looked at. → how many
  healBeds(d, drop = false) {
    let n = 0;
    if (d?.tilled) for (const k in d.tilled) if (this.bedBuilt(d, k)) {
      if (drop) { const [tx, ty] = k.split(',').map(Number); try { this.onBedEnd?.(tx, ty, d, k); } catch (e) { console.warn(e); } }
      delete d.tilled[k];
      for (const f of [d.crops, d.wet, d.moist, d.mulch, d.weeds, d.cover]) if (f) delete f[k];
      n++;
    }
    return n;
  }
  // Plans (plans.js): drawn, begun or gone, nothing the chunk is made of changes
  planNote(cx, cy) { this.planV++; this.note(cx, cy); }
  planGone(d, layer, tx, ty) { const key = `${layer}:${tx},${ty}`; if (d.plan?.[key]) this.onPlanTaken?.(upKey(this.isUp, key)); }   // (up: the storey's, d its view: up_plan)
  // One piece of the placed layer for another in its place (a window in a wall: build.js, swapFor), in one go: its tile keeps
  // its level and what was shut is open again. What came with the village or an aldea is noted as gone
  swapPiece(tx, ty, id) {
    const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK), d = this.delta(cx, cy, true), k = `${tx},${ty}`;
    if (!this.ownAt('placed', tx, ty)) {
      if (!this.baseAt('placed', tx, ty)) return false;
      this.setLevel(tx, ty, id);
      (d.gone ||= {})[k] = true;
    }
    (d.placed ||= {})[k] = id;
    this.wear?.put(d, 'placed', k, id);
    if (d.closed) delete d.closed[k];
    if (d.broke) delete d.broke[k];   // (a new piece in a broken fence's place: whole, src/wreck.js)
    if (PIECES[id]?.kind === 'gate') (d.closed ||= {})[k] = true;
    this.unpaint(d, k, id);   // (its paint and its trim stay if the new piece takes them: src/paint.js)
    this.wallNote(d, k, id);
    this.touchAround(tx, ty);
    return true;
  }
  // Whose each roof is, playing together: d.roofBy[tile], whoever put it (roofWho: for whom it is put, a plan's or a crew's
  // builder: plans.js, works.js; roofer(), set by rentout.js, which asks it: this player, or null alone). Nothing noted: from
  // before, or alone
  roofNote(d, k) { this.noteBy(d, 'roofBy', k, true); }
  // And each wall, window and door the same way: d.wallBy[tile] (rentout.js: most of a house's walls somebody else's, not let)
  wallNote(d, k, id) { const kind = PIECES[id]?.kind; this.noteBy(d, 'wallBy', k, kind === 'wall' || kind === 'door'); }
  noteBy(d, f, k, on) {
    if (this.isUp) return;
    const mine = (on && this.roofer?.()) || null, who = mine && (this.roofWho || mine);
    if (who) (d[f] ||= {})[k] = who; else if (d[f]) delete d[f][k];
  }
  // One roof for another in its place (build.js, swapFor with a roof chosen), in one go: as swapPiece, what came with the
  // village or an aldea is noted as gone. false: there is no roof there
  swapRoof(tx, ty, id) {
    const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK), d = this.delta(cx, cy, true), k = `${tx},${ty}`;
    if (!this.ownAt('roof', tx, ty)) {
      if (!this.baseAt('roof', tx, ty)) return false;
      this.setLevel(tx, ty, id);
      (d.gone ||= {})[goneKey('roof', k)] = true;
    }
    (d.roof ||= {})[k] = id;
    this.wear?.put(d, 'roof', k, id);
    this.roofNote(d, k);
    this.planGone(d, 'roof', tx, ty);
    this.touchAround(tx, ty);
    return true;
  }
  // ---------- paint (src/paint.js) ----------
  // The wall paint id of a tile (or undefined), and its trim colour, 0..4 (or undefined). While Nilo's catalogue is open
  // (src/refit.js), this.look is its preview: { w: this world, paint: Map('x,y' → id), trim: Map('x,y' → i), roof, rect },
  // drawn but never saved nor synced (it is not in any delta); the storey's and the plans' views (made from this world with
  // Object.create) do not take it: look.w is this world only
  paintAt(tx, ty) { const L = this.look; if (L && L.w === this) { const v = L.paint.get(`${tx},${ty}`); if (v !== undefined) return v; } return this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.paint?.[`${tx},${ty}`]; }
  trimAt(tx, ty) { const L = this.look; if (L && L.w === this) { const v = L.trim.get(`${tx},${ty}`); if (v !== undefined) return v; } return this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.trim?.[`${tx},${ty}`]; }
  // Paint a tile's wall (c, a WALL_PAINTS id) or take it off (null). Its wear stays as it was. → whether anything changed
  setPaint(tx, ty, c) { return this.setTileField('paint', tx, ty, c ?? null); }
  // A door's leaf or a window's shutters: i, an index of TRIMS (0..4), or null for the house's own again
  setTrim(tx, ty, i) { return this.setTileField('trim', tx, ty, i ?? null); }
  setTileField(f, tx, ty, v) {
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), v !== null), k = `${tx},${ty}`;
    if (!d || (v === null ? d[f]?.[k] === undefined : d[f]?.[k] === v)) return false;
    if (v === null) delete d[f][k]; else (d[f] ||= {})[k] = v;   // (the map stays, emptied: whole, it would go to the others as one, live.js)
    this.touchAround(tx, ty);
    return true;
  }
  // (a tile's paint and trim, gone with what held them: id, what stands there now, or nothing. Nothing is touched here)
  unpaint(d, k, id = null) {
    if (!d) return;
    if (d.paint?.[k] !== undefined && !(id && paintable(id))) delete d.paint[k];
    if (d.trim?.[k] !== undefined && !(id && trimmable(id))) delete d.trim[k];
  }
  // Removes something from a tile: what someone put or, with o.fixed, what came placed (it is noted that it is gone)
  unplace(o) {
    const [tx, ty] = o.tile, layer = o.layer || 'placed', k = `${tx},${ty}`;
    if (o.fixed) {
      if (this.ownAt(layer, tx, ty) || !this.baseAt(layer, tx, ty)) return false;
      const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true);
      (d.gone ||= {})[goneKey(layer, k)] = true;
      if (layer === 'placed') { for (const l of ['chest', 'closed', 'off', 'broke']) if (d[l]) delete d[l][k]; this.unpaint(d, k); }
      this.touchAround(tx, ty);
      return true;
    }
    if (!this.ownAt(layer, tx, ty)) return false;
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK)), was = d[layer][k];
    if (layer === 'placed' && parsePlaced(was)[0] === STAIRS) this.touchStair(d.pos?.[`placed:${k}`]);
    delete d[layer][k];
    this.wear?.gone(d, layer, k);
    if (layer === 'roof' && d.roofBy) delete d.roofBy[k];
    if (layer === 'placed' && d.wallBy) delete d.wallBy[k];
    if (d.pos) delete d.pos[`${layer}:${k}`];
    if (layer === 'placed' && CHESTS[o.placed]) delete d.chest[k];
    if (layer === 'placed' && d.barrow) delete d.barrow[k];   // (a wheelbarrow's id and big things: who takes it has read them first, barrow.js)
    if (layer === 'placed' && d.closed) delete d.closed[k];
    if (layer === 'placed' && d.off) delete d.off[k];
    if (layer === 'placed' && d.incub && ITEMS[d.incub[k]?.id]) delete d.incub[k];   // (an incubator's egg, that has fallen out: ranch.js spillOf; of a newer version, left)
    if (layer === 'placed' && d.broke) delete d.broke[k];   // (a broken fence taken away: src/wreck.js)
    if (layer === 'placed') this.unpaint(d, k);   // (its paint and trim: src/paint.js)
    if (layer === 'placed') for (const f of [d.manure, d.compost, d.trough, d.garb, d.fire, d.signs, d.pumpOwn]) if (f) delete f[k];   // (what was in it: who takes it has read it first, game.js pickUp)
    this.dropLevel(tx, ty);
    if (layer === 'placed') { this.dropWell(tx, ty, parsePlaced(was)[0]); this.dropDeck(tx, ty, was); }
    this.touchAround(tx, ty);
    return true;
  }
  // What /setblock and /fill do: put a piece on its layer (without checking it fits, as in Minecraft) or, with 'air',
  // remove everything on the tile, what came placed too
  setTile(tx, ty, id) {
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true), k = `${tx},${ty}`, was = d.placed?.[k];
    if (id === 'air') {
      const w = this.wellOf(tx, ty) || this.towerOf(tx, ty);   // (a tile of a big well or a watchtower that is not its anchor: it goes whole, from its anchor)
      if (w && (w.tx !== tx || w.ty !== ty) && this.ownAt('placed', w.tx, w.ty)) this.setTile(w.tx, w.ty, 'air');
      for (const layer of ['floor', 'placed', 'roof', 'hang', 'rug']) { if (d[layer]) delete d[layer][k]; if (d.pos) delete d.pos[`${layer}:${k}`]; this.wear?.gone(d, layer, k); }
      for (const l of ['chest', 'closed', 'off', 'machine', 'incub', 'tilled', 'barrow', 'manure', 'compost', 'trough', 'garb', 'fire', 'weeds', 'signs', 'pumpOwn', 'cover', 'paint', 'trim', 'broke', 'rubble', 'roofBy', 'wallBy']) if (d[l]) delete d[l][k];
      for (const layer of ['floor', 'placed', 'roof']) this.planGone(d, layer, tx, ty);
      for (const layer of ['floor', 'placed', 'roof', 'hang', 'rug']) if (this.baseAt(layer, tx, ty)) (d.gone ||= {})[goneKey(layer, k)] = true;
      this.dropLevel(tx, ty);
      if (was) { this.dropWell(tx, ty, parsePlaced(was)[0]); this.dropDeck(tx, ty, was); }
    } else {
      const layer = layerOf(id);
      if (was && layer === 'placed') { this.dropWell(tx, ty, parsePlaced(was)[0]); this.dropDeck(tx, ty, was); }   // (a big well replaced: before the new one sets its own heights)
      this.endBeds(tx, ty, id);
      this.setLevel(tx, ty, id);
      if (this.baseAt(layer, tx, ty)) (d.gone ||= {})[goneKey(layer, k)] = true;   // (what came placed is gone: removing this does not bring it back)
      (d[layer] ||= {})[k] = id;
      this.wear?.put(d, layer, k, id);
      if (layer === 'roof') this.roofNote(d, k);
      if (layer === 'placed') this.wallNote(d, k, id);
      if (layer === 'placed') this.unpaint(d, k, id);
      if (layer === 'placed' && deckSpec(id)) this.setDeck(id, tx, ty, 0);
      this.planGone(d, layer, tx, ty);
    }
    this.touchAround(tx, ty);
  }
  // ---------- broken fences and rubble (src/wreck.js; the records: wreckrules.js) ----------
  // Is the wooden fence of this tile broken? (a mark left on another piece, by a game that does not know them: no)
  brokeAt(tx, ty) {
    if (!WRECK_ON) return false;
    const v = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.broke?.[`${tx},${ty}`];
    return !!v && WOOD_FENCES.has(parsePlaced(this.at('placed', tx, ty) || '')[0]);
  }
  // Broken (rec: { t, by }) or mended (null). → whether anything changed
  setBroke(tx, ty, rec) {
    if (rec && !WOOD_FENCES.has(parsePlaced(this.at('placed', tx, ty) || '')[0])) return false;
    return this.setTileField('broke', tx, ty, rec || null);
  }
  // The rubble of a tile (its record) or undefined
  rubbleAt(tx, ty) { return WRECK_ON ? this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.rubble?.[`${tx},${ty}`] : undefined; }
  setRubble(tx, ty, rec) { return this.setTileField('rubble', tx, ty, rec || null); }
  // Doors: open unless they were shut (kept in the chunk, the village's and the hamlets' too)
  doorClosed(tx, ty) { return !!this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.closed?.[`${tx},${ty}`]; }
  toggleDoor(tx, ty) {
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true), k = `${tx},${ty}`;
    d.closed ||= {};
    if (d.closed[k]) delete d.closed[k]; else d.closed[k] = true;
    this.touchAround(tx, ty);
    // (a double gate: its other leaf goes with it, pieces.js gatePair)
    if (this.pieceAt(tx, ty)?.kind === 'gate') {
      const f = (x, y) => fenceJoins(this, x, y), X = f(tx - 1, ty) || f(tx + 1, ty) || !(f(tx, ty - 1) || f(tx, ty + 1)), pair = gatePair(this, tx, ty, X);
      if (pair) {
        const ox = tx + (X ? pair : 0), oy = ty + (X ? 0 : pair), d2 = this.delta(Math.floor(ox / CHUNK), Math.floor(oy / CHUNK), true), k2 = `${ox},${oy}`;
        d2.closed ||= {};
        if (d.closed[k]) d2.closed[k2] = true; else delete d2.closed[k2];
        this.touchAround(ox, oy);
      }
    }
    return !!d.closed[k];
  }
  // Lights put out (lamps, torches, candles, hearths and candelabra): kept in the chunk, by their tile ("x,y"),
  // like the doors
  lightOff(tx, ty) { return !!this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.off?.[`${tx},${ty}`]; }
  toggleLight(tx, ty) {
    const d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true), k = `${tx},${ty}`;
    d.off ||= {};
    if (d.off[k]) delete d.off[k]; else d.off[k] = 1;
    this.touchAround(tx, ty);
    return !d.off[k];
  }
  // The nearest hearth (a building piece), or null
  // (ok: a test of a tile, a phone's «only what is in front», game.js ahead)
  hearthNear(x, y, r = 1.5, ok = null) {
    for (let ty = Math.floor(y) - 1; ty <= Math.floor(y) + 1; ty++) for (let tx = Math.floor(x) - 1; tx <= Math.floor(x) + 1; tx++) if (Math.hypot(tx + 0.5 - x, ty + 0.5 - y) < r && this.pieceAt(tx, ty)?.kind === 'hearth' && (!ok || ok(tx, ty))) return [tx, ty];
    return null;
  }
  // The window nearest a point (it opens and shuts like a door: kept the same way), or null
  windowNear(x, y, r = 1.3, ok = null) {
    let best = null, bd = r;
    for (let ty = Math.floor(y) - 1; ty <= Math.floor(y) + 1; ty++) for (let tx = Math.floor(x) - 1; tx <= Math.floor(x) + 1; tx++) {
      const dist = Math.hypot(tx + 0.5 - x, ty + 0.5 - y), v = this.at('placed', tx, ty);
      if (dist < bd && v && parsePlaced(v)[0].startsWith('ventana') && (!ok || ok(tx, ty))) { best = [tx, ty]; bd = dist; }
    }
    return best;
  }
  // The door nearest a point (closer than r to its centre), or null
  doorNear(x, y, r = 1.5, ok = null) {
    let best = null, bd = r;
    for (let ty = Math.floor(y) - 1; ty <= Math.floor(y) + 1; ty++) for (let tx = Math.floor(x) - 1; tx <= Math.floor(x) + 1; tx++) {
      const dist = Math.hypot(tx + 0.5 - x, ty + 0.5 - y);
      if (dist < bd && ['door', 'gate'].includes(this.pieceAt(tx, ty)?.kind) && !this.pieceAt(tx, ty).open && (!ok || ok(tx, ty))) { best = [tx, ty]; bd = dist; }
    }
    return best;
  }
  // The model of a tile's counter, joined to what is next to it ('encimera:left:right'), or null
  counterModel(tx, ty) {
    const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK), me = `placed:${tx},${ty}`, list = [];
    let self = null;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const d = this.delta(cx + dx, cy + dy);
      for (const [t, raw] of Object.entries(d?.placed || {})) {
        const [id, rot] = parsePlaced(raw), key = `placed:${t}`, p = d.pos?.[key];
        if (!JOINS.has(id) || p?.[3]) continue;   // (what is placed crouched stays loose)
        const [x, y] = t.split(',').map(Number), [sx, sy] = p ? [0, 0] : this.wallShift(id, x, y, rot);
        const c = p ? { key, id, x: p[0], y: p[1], a: p[2] } : { key, id, x: x + 0.5 + sx, y: y + 0.5 + sy, a: (rot % 4) * Math.PI / 2 };
        list.push(c);
        if (key === me) self = c;
      }
    }
    if (!self) return null;
    const [l, r] = counterJoins(list.filter(c => Math.hypot(c.x - self.x, c.y - self.y) < 4)).get(self);
    return l || r ? `encimera:${l}:${r}` : null;
  }
  // Fences, doors and roofs look at their neighbours: if they are in another chunk, it has to be rebuilt too
  touchAround(tx, ty) {
    const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK);
    this.touch(cx, cy);
    for (const [x, y] of [[tx + 1, ty], [tx - 1, ty], [tx, ty + 1], [tx, ty - 1]]) {
      const nx = Math.floor(x / CHUNK), ny = Math.floor(y / CHUNK);
      if ((nx !== cx || ny !== cy) && this.delta(nx, ny)) this.touch(nx, ny);
    }
    // A roof changes the shape of its whole region: the chunks around are rebuilt
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dx || dy) this.merged.delete(`${cx + dx},${cy + dy}`);
  }
  // Is the foot of a bed (or of another two-tile thing) here?
  footAt(tx, ty) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const v = this.at('placed', tx + dx, ty + dy), [id, rot] = v ? parsePlaced(v) : [];
      if (LONG[id] && extraTiles(id, tx + dx, ty + dy, rot).some(([x, y]) => x === tx && y === ty)) return true;
    }
    return false;
  }
  // The tile of the multi-tile thing that also takes up this one (or null)
  anchorOf(tx, ty) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const v = this.at('placed', tx + dx, ty + dy), [id, rot] = v ? parsePlaced(v) : [];
      if (LONG[id] && extraTiles(id, tx + dx, ty + dy, rot).some(([x, y]) => x === tx && y === ty)) return [tx + dx, ty + dy];
    }
    return null;
  }
  chestAt(tx, ty) { const c = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.chest?.[`${tx},${ty}`]; if (c && !c.modern) { for (const [id, n] of modernSlots(c)) c.push({ id, n }); Object.defineProperty(c, 'modern', { value: true, enumerable: false }); } return c; }   // (what is no longer an object, by its materials)
  chestTouched(tx, ty) { const k = `${Math.floor(tx / CHUNK)},${Math.floor(ty / CHUNK)}`; this.dirty.add(k); this.onTouch?.(k); }
  // A change of a chunk that draws nothing new (a pushed wheelbarrow's record, a request: barrow.js): saved and sent, as
  // chestTouched, without making the chunk again
  note(cx, cy) { cx = wrapIndex(cx, CHUNK); const k = `${cx},${cy}`; this.dirty.add(k); this.onTouch?.(k); }
  // Is this tile under a roof? (to hide the roof when the player goes indoors)
  roofAt(tx, ty) { return !!this.at('roof', tx, ty); }
  // Is that roof only the inside of a house of the city (nothing drawn for it here: city.js)?
  innerAt(tx, ty) { for (const l of this.layers) if (l.inner?.(tx, ty)) return true; return false; }
  // … of glass? (only what players build is: greenhouse.js)
  glassRoofAt(tx, ty) { return this.ownAt('roof', tx, ty) === GLASS_ROOF; }
  // What is placed near a point (to use stations and pick up furniture), nearest first
  placedNear(x, y, r) {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), out = [];
    const dist = o => this.placedDist(o, x, y);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const c = this.contentFor(cx + dx, cy + dy);
      for (const o of c.objects) if (((o.placed && !PIECES[o.placed]) || o.unknown) && !o.tower) if (dist(o) < r) out.push(o);   // (unknown: things from a newer version, to say what they are; a watchtower is climbed, not used: B takes it down)
      for (const o of c.flats) if (dist(o) < r) out.push(o);
    }
    return out.sort((a, b) => dist(a) - dist(b));
  }
  // Distance to what is placed; to multi-tile things (the bed), to the nearest tile; to free things, to their edge
  // (plus what there is from the edge to the centre of something small)
  placedDist(o, x, y) {
    if (o.obb) return distTo(o.obb, x, y) + 0.4;
    if (o.fx) return Math.hypot(x - clamp(x, o.fx[0] + 0.5, o.fx[1] - 0.5), y - clamp(y, o.fy[0] + 0.5, o.fy[1] - 0.5));
    return Math.hypot(o.x - x, o.y - y);
  }

  // ---------- free placing ----------
  // What can what is placed near (x, y) collide with: boxes with their height. wall: a wall or a door (open ones
  // too: they are not covered). Rugs, only with walls, fences, the hearth and other rugs
  obstaclesNear(x, y, rug, r = 5) {
    const out = [], cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), near = b => Math.abs(b.x - x) < r && Math.abs(b.y - y) < r;
    for (const c of this.collidersNear(x, y)) {
      // (dug ground is not an obstacle: it is ground at its height, and what is put there goes at it: levelFor)
      if (c.free || c.dig || c.up || (rug && !c.wall && !c.low && !c.piece)) continue;
      const b = c.r !== undefined ? aabb(c.x - c.r * 0.85, c.y - c.r * 0.85, c.x + c.r * 0.85, c.y + c.r * 0.85) : c.rx ? aabb(c.x - c.rx * 0.8, c.y - c.ry * 0.8, c.x + c.rx * 0.8, c.y + c.ry * 0.8) : aabb(c.x0, c.y0, c.x1, c.y1);
      if (near(b)) out.push({ ...b, y0: 0, y1: c.low ? 1 : 3, wall: !!c.wall });
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const c = this.contentFor(cx + dx, cy + dy);
      for (const o of c.objects) if (o.door && !o.gate) { const [tx, ty] = o.tile; out.push({ ...(o.door === 'x' ? aabb(tx, ty + 0.38, tx + 1, ty + 0.62) : aabb(tx + 0.38, ty, tx + 0.62, ty + 1)), y0: 0, y1: 3, wall: true }); }
      if (rug) { for (const o of c.flats) if (o.layer === 'rug') out.push({ ...(o.obb || aabb(o.fx[0], o.fy[0], o.fx[1], o.fy[1])), y0: 0, y1: 0.1 }); }
      else for (const s of c.solids) if (near(s)) out.push(s);
    }
    return out;
  }
  // How a freely placed thing would sit with the centre of what it covers at (px, py) and turned to (k: its size, the
  // rug and the big table): if it grazes a wall (or nearly, being straight) it moves against it; if it barely grazes furniture,
  // it moves away; if it cuts into it, it does not fit (a chair does go under a table, as long as its back does not touch the top).
  // Returns where (ox, oy: the model's origin), whether it fits (ok) and, if not, why (why); anchor: the tile where it is noted
  fitFree(id, px, py, a, k = 0, player = null) {
    if (wellSpec(id)) return this.fitWell(px, py, a, player, id);
    if (watchtower(id)) return this.fitTower(px, py, a, player, id);
    if (deckSpec(id)) return this.fitDeck(px, py, a, player, id);
    const def = ITEMS[id], rug = def.place === 'rug', flat = def.place === 'flat', grid = id === STAIRS;
    if (grid) a = Math.round(a / (Math.PI / 2)) * (Math.PI / 2);   // (the stairs go square to the tiles, as the upper floor they reach: storey.js)
    let local, model = id, anchor = null;
    if (rug) { const [w, h] = RUG_SIZES[k % RUG_SIZES.length]; local = [[-w / 2 + 0.06, 0, -h / 2 + 0.06, w / 2 - 0.06, 0.05, h / 2 - 0.06]]; model = `rug:${id}:${w}x${h}`; }
    else { if (id === 'mesa_grande') model = `mesa_grande:${TABLE_SIZES[k % TABLE_SIZES.length].join('x')}`; local = vehicleSolids(id) || solidsOf(model); }
    const H = hull(local), lx = (H[0] + H[3]) / 2, lz = (H[2] + H[5]) / 2, [ux, uy] = sideOf(a), [vx, vy] = dirOf(a);
    let ox = px - (ux * lx + vx * lz), oy = py - (uy * lx + vy * lz);
    if (grid) { ox = Math.floor(ox) + 0.5; oy = Math.floor(oy) + 0.5; }
    const obstacles = this.obstaclesNear(px, py, rug), whole = () => placeBoxes([H], ox, oy, a)[0];
    const res = (ok, why) => { const w = whole(); return { ok, why, ox, oy, a, k, model, cx: w.x, cy: w.y, box: w, anchor }; };
    if (!inPlanet(px - 1, py) || !inPlanet(px + 1, py)) return res(false, tr('why.place.seam'));
    // Moving against walls (and into corners): it only sticks if it is nearly straight (within 8°)
    const q = ((a / (Math.PI / 2)) % 1 + 1) % 1, aligned = q < 0.09 || q > 0.91, walls = joinedWalls(obstacles.filter(w => w.wall));
    for (let pass = 0; pass < 3 && !grid; pass++) for (const w of walls) {
      const m = aligned ? SNAP : 0, b = whole(), hit = sat({ ...b, hx: b.hx + m, hy: b.hy + m }, w);
      if (!hit || hit.depth - m > MAX_PUSH) continue;
      ox += hit.nx * (hit.depth - m); oy += hit.ny * (hit.depth - m);
    }
    // Moving it off what it barely grazes at the same height
    const cuts = (s, o) => o.y1 > s.y0 + 0.01 && o.y0 < s.y1 - 0.01 && sat(s, o);
    if (!flat && !grid) for (let pass = 0; pass < 4; pass++) {
      let worst = null;
      for (const s of placeBoxes(local, ox, oy, a)) for (const o of obstacles) { if (o.wall) continue; const hit = cuts(s, o); if (hit && (!worst || hit.depth > worst.depth)) worst = hit; }
      if (!worst || worst.depth > NUDGE) break;
      ox += worst.nx * (worst.depth + 0.004); oy += worst.ny * (worst.depth + 0.004);
    }
    // Does it fit?
    for (const s of placeBoxes(local, ox, oy, a)) for (const o of obstacles) { const hit = cuts(s, o); if (hit && hit.depth > 0.012) return res(false, o.wall ? tr('why.place.hits_wall') : tr('why.place.hits_thing')); }
    const w = whole(), b = bounds(w);
    if (!rug && !flat && player && hitsCircle(w, player.x, player.y, 0.2)) return res(false, tr('why.place.you'));
    if (!rug && !flat && this.reserved) for (const t of this.reserved) { const [rx, ry] = t.split(',').map(Number); if (hitsCircle(w, rx + 0.5, ry + 0.5, 0.2) && id !== 'silla' && id !== 'taburete') return res(false, tr('why.place.someones')); }
    // The water wheel, unlike the rest: the wheel (its axle, the model's origin) in a river's water, with the bank near
    if (id === 'noria') {
      if (!this.riverAt(ox, oy)) return res(false, tr('why.place.river'));
      if (![...Array(8)].some((_, i) => !this.water(ox + Math.cos(i * Math.PI / 4) * 2.4, oy + Math.sin(i * Math.PI / 4) * 2.4))) return res(false, tr('why.place.bank'));
    }
    for (const [x, y] of [[w.x, w.y], [b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]]) {
      if (this.water(x, y) && id !== 'noria' && !(id === 'rod_rest' && this.levelAt(x, y) !== null)) return res(false, tr('why.place.cant_put'));
      if (inBounds(x, y) && ((!isGrass(x, y) && !inOwnHouse(x, y) && !inVillageHouse(x, y)) || this.townNo(Math.floor(x), Math.floor(y))) && !this.buildAnywhere) return res(false, villageWhy(townDigWhy(Math.floor(x), Math.floor(y)) || 'why.dig.path'));
      if (!this.buildAnywhere && this.lotGate?.(Math.floor(x), Math.floor(y)) === 'no') return res(false, tr('build.why.lot_owned'));
    }
    // (nor inside a well's mouth, where its boxes leave room: it would float over the water, and over the hole once it goes)
    if ([[w.x, w.y], [b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].some(([x, y]) => this.wellAt(x, y))) return res(false, tr('why.place.well'));
    if ([[w.x, w.y], [b.x0, b.y0], [b.x1, b.y0], [b.x0, b.y1], [b.x1, b.y1]].some(([x, y]) => this.towerOf(Math.floor(x), Math.floor(y)))) return res(false, tr('why.watchtower.here'));
    if (id === 'fuel_station' && this.canopyCuts(ox, oy, a)) return res(false, tr('build.why.canopy_roof'));
    if (id === 'candelabro' && !this.roofAt(Math.floor(w.x), Math.floor(w.y))) return res(false, tr('why.place.ceiling'));
    const t0 = [Math.floor(w.x), Math.floor(w.y)], tilled = (x, y) => this.delta(Math.floor(x / CHUNK), Math.floor(y / CHUNK))?.tilled[`${x},${y}`] !== undefined;
    if (tilled(...t0)) return res(false, tr('why.place.tilled'));
    // The tile where it is noted: its own or a free one next to it (each tile keeps one thing per layer)
    const layer = rug ? 'rug' : 'placed', tiles = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([dx, dy]) => [t0[0] + dx, t0[1] + dy]);
    tiles.sort((p, r) => Math.hypot(p[0] + 0.5 - w.x, p[1] + 0.5 - w.y) - Math.hypot(r[0] + 0.5 - w.x, r[1] + 0.5 - w.y));
    anchor = tiles.find(([x, y]) => !this.at(layer, x, y) && (rug || !this.pieceAt(x, y)) && !tilled(x, y)) || null;
    return anchor ? res(true, null) : res(false, tr('why.place.no_room'));
  }
  // The other way round: would a roof on this tile cut into the canopy of a petrol station that stands there?
  underCanopy(tx, ty) {
    if (this.isUp) return false;
    const x = tx + 0.5, y = ty + 0.5, far = CANOPY.z1 + 2, cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), EAVE = 0.5;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of this.contentFor(cx + i, cy + j).objects) {
      if (o.placed !== 'fuel_station' || Math.abs(dxOf(o.x, x)) > far || Math.abs(o.y - y) > far) continue;
      const a = o.yaw || 0, [ux, uy] = sideOf(a), [vx, vy] = dirOf(a), dx = dxOf(x, o.x), dy = y - o.y, u = dx * ux + dy * uy, v = dx * vx + dy * vy;
      const r = 0.5 * (Math.abs(ux) + Math.abs(uy));   // (half the tile, seen along the canopy's sides)
      if (Math.abs(u) < CANOPY.x + EAVE + r && v > CANOPY.z0 - EAVE - r && v < CANOPY.z1 + EAVE + r) return true;
    }
    return false;
  }
  // Would a petrol station's canopy (its pump at (ox, oy), turned a) cut into a roof? Any roofed tile under it, or within EAVE of
  // its edge (a roof hangs out over its walls)
  canopyCuts(ox, oy, a) {
    const EAVE = 0.5, [ux, uy] = sideOf(a), [vx, vy] = dirOf(a), x1 = CANOPY.x + EAVE, z0 = CANOPY.z0 - EAVE, z1 = CANOPY.z1 + EAVE, nx = Math.ceil(2 * x1 / 0.7), nz = Math.ceil((z1 - z0) / 0.7);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const lx = -x1 + 2 * x1 * i / nx, lz = z0 + (z1 - z0) * j / nz;
      if (this.roofAt(Math.floor(ox + ux * lx + vx * lz), Math.floor(oy + uy * lx + vy * lz))) return true;
    }
    return false;
  }
  // The well is not free: it takes exactly the tile pointed at, which must be dug with the shovel WELL_DOWN blocks or more
  // (the hole is the well: its stone lining goes down to the bottom and its slab covers it on top). It turns a quarter at a
  // time (the little roof and the crank), does not move against anything and cannot cut into what is next to it. The same as fitFree
  // The big well (id big_well) takes, around the pointer, the 2 × 2 with most tiles dug deep enough (all four, to fit;
  // if not, it is the one marked, saying why), the nearest of them; each tile must be free like the small one's. The result also says
  // the height of its slab (lvl) and, for the big one, its 2 × 2 (square: the mark, see three/fx.js)
  fitWell(px, py, a, player, id = 'pozo') {
    const deepAt = (i, j) => this.digH(i, j) !== null && this.digDepth(i, j) >= WELL_DOWN - 1e-6, Q = Math.PI / 2, N = wellSpec(id).n;
    let tx = Math.floor(px), ty = Math.floor(py);
    if (N > 1) {
      // (the most dug first, so a hole that is not deep enough yet is the one marked in red)
      // (then the most dug, so a hole on its way, with no tile deep enough yet, is marked whole and not by the nearest corner)
      const sq = [[0, 0], ...wellTiles(N)], near = [];
      const deeps = (ax, ay) => sq.filter(([i, j]) => deepAt(ax + i, ay + j)).length;
      const dug = (ax, ay) => sq.reduce((s, [i, j]) => s + clamp(this.digDepth(ax + i, ay + j), 0, WELL_DOWN), 0);
      for (let ay = ty - N; ay <= ty + 1; ay++) for (let ax = tx - N; ax <= tx + 1; ax++) {
        const ex = Math.abs(px - ax - N / 2), ey = Math.abs(py - ay - N / 2);
        if (ex <= N / 2 + 0.15 && ey <= N / 2 + 0.15) near.push([ax, ay, Math.hypot(ex, ey), deeps(ax, ay), dug(ax, ay)]);
      }
      near.sort((p, q) => q[3] - p[3] || q[4] - p[4] || p[2] - q[2]);
      [tx, ty] = near[0];
    // (the mouse over the wall or the edge of a deep narrow hole lands right on the line: the hole next to it counts)
    } else if (!deepAt(tx, ty)) {
      const fx = px - tx, fy = py - ty;
      for (const [e, dx, dy] of [[fx < 0.15, -1, 0], [fx > 0.85, 1, 0], [fy < 0.15, 0, -1], [fy > 0.85, 0, 1]]) if (e && deepAt(tx + dx, ty + dy)) { tx += dx; ty += dy; break; }
    }
    const tiles = [[0, 0], ...wellTiles(N)].map(([i, j]) => [tx + i, ty + j]);
    const x = tx + N / 2, y = ty + N / 2, deep = tiles.every(([i, j]) => deepAt(i, j)), lvl = this.levelFor(tx, ty, id);
    a = ((Math.round(a / Q) % 4) + 4) % 4 * Q;
    const model = !deep ? id : N > 1 ? wellModel(lvl, this.wellBottom(tx, ty, N), id) : wellModel(this.levelFor(tx, ty, 'pozo'), this.digH(tx, ty));
    const local = solidsOf(model), box = placeBoxes([hull(local)], x, y, a)[0];
    const res = (ok, why) => ({ ok, why, ox: x, oy: y, a, k: 0, model, cx: box.x, cy: box.y, box, anchor: ok ? [tx, ty] : null, lvl, square: N > 1 ? [tx, ty, N] : null });
    if (!inPlanet(x - N, y) || !inPlanet(x + N, y)) return res(false, tr('why.place.seam'));
    if (!deep) return res(false, N > 1 ? tr('why.big_well.dig', { n: WELL_DOWN }) : tr('why.place.hole', { n: WELL_DOWN }));
    for (const [i, j] of tiles) {
      if (this.water(i + 0.5, j + 0.5)) return res(false, tr('why.place.dry_hole'));
      if (this.at('placed', i, j) || this.at('floor', i, j) || this.at('roof', i, j)) return res(false, tr('why.place.no_room'));
      if (this.delta(Math.floor(i / CHUNK), Math.floor(j / CHUNK))?.lvl?.[`${i},${j}`] !== undefined) return res(false, tr('why.place.no_room'));
    }
    const cuts = (s, o) => o.y1 > s.y0 + 0.01 && o.y0 < s.y1 - 0.01 && sat(s, o), obstacles = this.obstaclesNear(x, y, false);
    for (const s of placeBoxes(local, x, y, a)) for (const o of obstacles) { const hit = cuts(s, o); if (hit && hit.depth > 0.012) return res(false, o.wall ? tr('why.place.hits_wall') : tr('why.place.hits_thing')); }
    if (player && hitsCircle(box, player.x, player.y, 0.2)) return res(false, tr('why.place.you'));
    return res(true, null);
  }
  // ---------- the watchtowers one builds ----------
  // (id watchtower, or watchtower_tall: tower.js). One takes a square of 7 × 7 tiles round its anchor, on a stone base that is
  // level: as high as the ground's highest corner there, and down into the ground (the model's skirt). Those of a chunk:
  // [{ id, tx, ty, x, y, yaw, h, key }], worked out once for each version of the chunk
  towersIn(cx, cy) {
    const d = this.deltas.get(`${wrapIndex(cx, CHUNK)},${cy}`);
    if (!d?.placed) return NO_TILES;
    const C = (this.towerCache ||= new WeakMap()), hit = C.get(d);
    if (hit && hit.v === d.v && hit.placed === d.placed) return hit.list;
    let list = NO_TILES;
    for (const [t, raw] of Object.entries(d.placed)) {
      if (typeof raw !== 'string' || (raw[0] !== 'w' && raw[0] !== 'l' && !raw.startsWith('bell_tower'))) continue;
      const [id, rot] = parsePlaced(raw), W = watchtower(id);
      if (!W) continue;
      const [tx, ty] = t.split(',').map(Number), [x, y] = d.pos?.[`placed:${t}`] || [tx + 0.5, ty + 0.5], yaw = ((rot || 0) % 4) * Math.PI / 2;
      if (list === NO_TILES) list = [];
      list.push({ id, tx, ty, x, y, yaw, h: W.h, half: halfOf(W), light: W.light || null, key: `w:${t}` });
    }
    C.set(d, { v: d.v, placed: d.placed, list });
    return list;
  }
  // The one that takes tile (tx, ty), or null
  towerOf(tx, ty) {
    for (let cy = Math.floor((ty - MOST_HALF) / CHUNK); cy <= Math.floor((ty + MOST_HALF) / CHUNK); cy++) for (let cx = Math.floor((tx - MOST_HALF) / CHUNK); cx <= Math.floor((tx + MOST_HALF) / CHUNK); cx++) {
      const list = this.towersIn(cx, cy);
      for (let i = 0; i < list.length; i++) if (Math.abs(list[i].tx - tx) <= list[i].half && Math.abs(list[i].ty - ty) <= list[i].half) return list[i];
    }
    return null;
  }
  // [the height of its base, the lowest of the ground under it, how far it rises], with its anchor in (tx, ty)
  towerGround(tx, ty, H = HALF_SIDE) {
    let top = -Infinity, low = Infinity;
    for (let j = -H; j <= H + 1; j++) for (let i = -H; i <= H + 1; i++) { const h = this.cornerH(tx + i, ty + j); if (h > top) top = h; if (h < low) low = h; }
    return [Math.ceil(top / LV_STEP - 0.05) * LV_STEP, low, top - low];
  }
  towerModel(id, x, y, L, low, lit = false) { const W = watchtower(id), foot = Math.ceil((Math.max(0, L - low) + TOWER_ROOT) * 2) / 2; return W.light ? `${id}:${W.light}:${lit ? 'lit' : 'dark'}:${foot}` : `${id}:${W.bell ? 'stone' : stoneOf(this.gen.biomeAt(x, y))}:${foot}`; }
  // Where it would go: the same as fitFree, as the well's (its tile in the middle, its door to one of the four sides)
  fitTower(px, py, a, player, id) {
    const Q = Math.PI / 2, tx = Math.floor(px), ty = Math.floor(py), x = tx + 0.5, y = ty + 0.5, H = halfOf(watchtower(id)), TS = H * 2 + 1, why1 = watchtower(id).light ? 'lighthouse' : watchtower(id).bell ? 'bell_tower' : 'watchtower';
    a = ((Math.round(a / Q) % 4) + 4) % 4 * Q;
    const k = `${id},${tx},${ty},${this.touches},${this.groundV}`;
    if (this.towerTry?.k !== k) this.towerTry = { k, ...this.towerFits(id, tx, ty) };   // (only when the tile, or the world, changes: it looks at 49)
    const { lvl, low, why } = this.towerTry, box = { ...aabb(x - TS / 2, y - TS / 2, x + TS / 2, y + TS / 2), y0: 0, y1: watchtower(id).h };
    const res = w => ({ ok: !w, why: w, ox: x, oy: y, a, k: 0, model: this.towerModel(id, x, y, lvl, low), cx: x, cy: y, box, anchor: w ? null : [tx, ty], lvl, square: [tx - H, ty - H, TS], reach: TS + (H > 1 ? 2 : 4) });
    if (why) return res(why);
    if (player && Math.abs(player.x - x) < TS / 2 + 0.25 && Math.abs(player.y - y) < TS / 2 + 0.25) return res(tr(`why.${why1}.you`));
    return res(null);
  }
  towerFits(id, tx, ty) {
    const W = watchtower(id), H = halfOf(W), TS = H * 2 + 1, kind = W.light ? 'lighthouse' : W.bell ? 'bell_tower' : 'watchtower', x = tx + 0.5, y = ty + 0.5, [lvl, low, rise] = this.towerGround(tx, ty, H), no = why => ({ lvl, low, why }), WHY = { water: () => tr(`why.${kind}.water`), room: () => tr(`why.${kind}.room`), dug: () => tr(`why.${kind}.dug`), slope: () => tr(`why.${kind}.slope`) };
    if (!inPlanet(x - H - 1, y - H - 1) || !inPlanet(x + H + 1, y + H + 1)) return no(tr('why.place.seam'));
    const town = inBounds(x, y);
    for (let j = -H; j <= H; j++) for (let i = -H; i <= H; i++) {
      const qx = tx + i, qy = ty + j, cx = qx + 0.5, cy = qy + 0.5, d = this.delta(Math.floor(qx / CHUNK), Math.floor(qy / CHUNK)), t = `${qx},${qy}`;
      if (this.water(cx, cy)) return no(WHY.water());
      if (inBounds(cx, cy) !== town) return no(WHY.room());
      if (town && !isGrass(cx, cy) && !this.buildAnywhere) return no(tr('why.place.road'));
      if (!this.buildAnywhere && this.lotGate?.(qx, qy) === 'no') return no(tr('build.why.lot_owned'));   // (somebody else's plot: lots.js)
      if (this.digH(qx, qy) !== null) return no(WHY.dug());
      if (this.at('placed', qx, qy) || this.at('floor', qx, qy) || this.at('roof', qx, qy) || d?.tilled?.[t] !== undefined || d?.crops?.[t] || d?.trees?.[t]) return no(WHY.room());
      if (d?.lvl?.[t] !== undefined && (this.towerOf(qx, qy) || this.wellOf(qx, qy) || this.deckOf(qx, qy))) return no(WHY.room());
      if (this.layers.some(l => l.blocks?.(qx, qy)) || this.reserved?.has(t)) return no(WHY.room());
    }
    if (rise > TOWER_SLOPE) return no(WHY.slope());
    // (a lighthouse, by the sea or a lake)
    if (W.light) { let sea = false; for (let k = 0; k < 24 && !sea; k++) for (const r of [8, 14, 19, 24]) if (this.natWater(x + Math.cos(k * 0.2618) * r, y + Math.sin(k * 0.2618) * r) === 'deep') { sea = true; break; } if (!sea) return no(tr('why.lighthouse.sea')); }
    const box = { ...aabb(x - TS / 2, y - TS / 2, x + TS / 2, y + TS / 2), y0: 0, y1: 3 };
    for (const o of this.obstaclesNear(x, y, false, 9)) { const hit = sat(box, o); if (hit && hit.depth > 0.012) return no(WHY.room()); }
    return { lvl, low, why: null };
  }
  // ---------- the upper floor and its stairs (world/storey.js) ----------
  // The stairs built in a chunk (from their positions), worked out once for each version of it; and the village's (the inn's,
  // with their places in its pos: village.js), unless one took them down or put something else there
  stairsIn(cx, cy) {
    const own = wrapIndex(cx, CHUNK), d = this.isUp ? this.delta(own, cy) : this.deltas.get(`${own},${cy}`), vb = this.village.built?.[`${own},${cy}`];
    if (vb?.pos) {
      const mine = this.ownStairsIn(cx, cy, d), fixed = [];
      for (const [t, raw] of Object.entries(vb.placed || {})) {
        if (parsePlaced(raw)[0] !== STAIRS) continue;
        const [tx, ty] = t.split(',').map(Number), p = vb.pos[`placed:${t}`];
        if (Array.isArray(p) && !this.ownAt('placed', tx, ty) && !this.fixedGone(tx, ty)) fixed.push(stairOf(p[0] + (cx - own) * CHUNK, p[1], p[2]));
      }
      return fixed.length ? [...mine, ...fixed] : mine;
    }
    return this.ownStairsIn(cx, cy, d);
  }
  ownStairsIn(cx, cy, d) {
    const own = wrapIndex(cx, CHUNK);
    if (!d?.placed) return NO_TILES;
    const C = (this.stairCache ||= new WeakMap()), hit = C.get(d);
    let list;
    if (hit && hit.v === d.v && hit.placed === d.placed) list = hit.list;
    else {
      list = NO_TILES;
      for (const [t, raw] of Object.entries(d.placed)) {
        if (typeof raw !== 'string' || raw[0] !== 's' || parsePlaced(raw)[0] !== STAIRS) continue;
        const p = d.pos?.[`placed:${t}`];
        if (!Array.isArray(p)) continue;
        if (list === NO_TILES) list = [];
        list.push(stairOf(p[0], p[1], p[2]));
      }
      C.set(d, { v: d.v, placed: d.placed, list });
    }
    const dx = (cx - own) * CHUNK;   // (beyond the planet's seam: the same, one lap over)
    return dx ? list.map(S => stairOf(S.x + dx, S.y, S.a)) : list;
  }
  stairsNear(x, y) {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), out = [];
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const S of this.stairsIn(cx + i, cy + j)) out.push(S);
    return out;
  }
  // (its tiles' chunks, and those round them: an upper floor over it opens, and its railing changes)
  touchStair(p) {
    if (!Array.isArray(p)) return;
    const S = stairOf(p[0], p[1], p[2]);
    for (const s of [0.5, 1.5, 2.5, 3.5]) { const [x, y] = stairAt(S, s); this.touchAround(Math.floor(x), Math.floor(y)); }
  }
  upperAt(tx, ty) { return isDeck(this.at('roof', tx, ty)); }
  // Can one walk on the upper floor of this tile? (there is one, and no stairs come up through it). S: the stairs near
  upperWalk(tx, ty, S = this.stairsNear(tx + 0.5, ty + 0.5)) { return this.upperAt(tx, ty) && !S.some(q => stairCovers(q, tx, ty)); }
  // The upper floor under the feet at (x, y, z): its height (above the tile's level, as z), or null (none, or one is below it)
  upperFloor(x, y, z) {
    if (this.homeUp?.(x, y, z)) return null;   // (in a home of the towns: its own floors hold one, cityrooms.js homeFloors)
    let f = null;
    const tx = Math.floor(x), ty = Math.floor(y);
    for (let S = this, n = 1; n < STOREYS && z > n * UP_H - UP_NEAR; n++, S = S.upper) if (S.upperWalk(tx, ty)) f = n * UP_H;
    return f;
  }
  // Is one up there, on an upper floor or coming up through its hole? (what is under it no longer serves nor is aimed at)
  // How many floors up: 0, on the ground
  upstairs(x, y, z) {
    const H = z > 1 && this.homeUp?.(x, y, z); if (H) return H[0];   // (a home of the towns: city.js)
    let up = 0;
    for (let S = this, n = 1; n < STOREYS && z > n * UP_H - UP_NEAR; n++, S = S.upper) if (S.upperAt(Math.floor(x), Math.floor(y))) up = n;
    return up;
  }

  // ---------- the decks ----------
  // Those one has built in a chunk (by their anchors), worked out once for each version of it
  decksIn(cx, cy) {
    const d = this.deltas.get(`${wrapIndex(cx, CHUNK)},${cy}`);
    if (!d?.placed) return NO_TILES;
    const C = (this.deckCache ||= new WeakMap()), hit = C.get(d);
    if (hit && hit.v === d.v && hit.placed === d.placed) return hit.list;
    let list = NO_TILES;
    for (const [t, raw] of Object.entries(d.placed)) {
      if (typeof raw !== 'string' || (raw[0] !== 'j' && raw[0] !== 's' && raw[0] !== 't')) continue;
      const [id, rot] = parsePlaced(raw);
      if (!deckSpec(id)) continue;
      const [tx, ty] = t.split(',').map(Number);
      if (list === NO_TILES) list = [];
      list.push({ ...deckOfId(id, tx, ty, rot), tx, ty });
    }
    C.set(d, { v: d.v, placed: d.placed, list });
    return list;
  }
  // The one (of the players) on tile (tx, ty), or null
  deckOf(tx, ty) {
    for (let cy = Math.floor(ty / CHUNK) - 1; cy <= Math.floor(ty / CHUNK) + 1; cy++) for (let cx = Math.floor(tx / CHUNK) - 1; cx <= Math.floor(tx / CHUNK) + 1; cx++) {
      const list = this.decksIn(cx, cy);
      for (let i = 0; i < list.length; i++) if (deckHeight(list[i], tx + 0.5, ty + 0.5) !== null || (list[i].tx === tx && list[i].ty === ty)) return list[i];
    }
    return null;
  }
  // The height of the deck at (x, y), of the players' or of a place, or null
  deckAt(x, y) {
    const tx = Math.floor(x), ty = Math.floor(y), q = this.deltas.get(`${wrapIndex(Math.floor(tx / CHUNK), CHUNK)},${Math.floor(ty / CHUNK)}`)?.lvl?.[`${tx},${ty}`] !== undefined ? this.deckOf(tx, ty) : null;
    if (q) return deckHeight(q, x, y);
    for (const l of this.layers) { const v = l.deckAt?.(x, y); if (v !== null && v !== undefined) return v; }
    return null;
  }
  // Where a jetty or a bridge would go: the jetty from the shore straight out (its last half over the water); the bridge, from one
  // bank to the other, its middle on the water
  fitDeck(px, py, a, player, id) {
    const Q = Math.PI / 2, tx = Math.floor(px), ty = Math.floor(py), r = ((Math.round(a / Q) % 4) + 4) % 4, k = `${id},${tx},${ty},${r},${this.touches},${this.groundV}`;
    // (the timber bridge: the shortest one that reaches both banks; with none, what is wrong with the one in the middle)
    if (this.deckTry?.k !== k) {
      const all = DECKS[id].all, list = (all || [0]).map((_, i) => { const q = r + 4 * i, D = deckOfId(id, tx, ty, q); return { q, D, why: null }; });
      let pick = null;
      for (const c of list) { c.why = this.deckFits(id, c.D); if (!c.why) { pick = c; break; } }
      pick ||= list[all ? 1 : 0];
      this.deckTry = { k, why: pick.why, D: pick.D, q: pick.q };
    }
    const D = this.deckTry.D;
    const s = Math.sin(D.yaw), c = Math.cos(D.yaw), mid = id === 'jetty' ? (D.L - 1) / 2 : 0, cx = D.x + s * mid, cy = D.y + c * mid, hx = id === 'jetty' ? 0.97 : 1.7, hz = D.L / 2, up = waterLift(D.x, D.y), box = { ...obb(cx, cy, hx, hz, D.yaw), y0: up, y1: up + 1.2 };
    const why = this.deckTry.why || (player && hitsCircle(box, player.x, player.y, 0.2) && id !== 'jetty' ? tr('why.place.you') : null);
    return { ok: !why, why, ox: D.x, oy: D.y, a: r * Q, k: 0, rot: this.deckTry.q, model: `${id}:${D.L}`, cx, cy, box, anchor: why ? null : [tx, ty], reach: D.L + 2, lvl: up };
  }
  deckFits(id, D) {
    const s = Math.sin(D.yaw), c = Math.cos(D.yaw), at = (z, u = 0) => [D.x + s * z + c * u, D.y + c * z - s * u], wet = (z, u) => !!this.natWater(...at(z, u)), jetty = id === 'jetty';
    for (const [x, y] of deckTiles(D)) {
      if (!inPlanet(x - 1, y) || !inPlanet(x + 2, y)) return tr('why.place.seam');
      const d = this.delta(Math.floor(x / CHUNK), Math.floor(y / CHUNK)), t = `${x},${y}`;
      if (inBounds(x + 0.5, y + 0.5) || this.digH(x, y) !== null || d?.lvl?.[t] !== undefined || this.at('placed', x, y) || this.at('floor', x, y) || this.at('roof', x, y) || d?.tilled?.[t] !== undefined || this.deckAt(x + 0.5, y + 0.5) !== null || this.layers.some(l => l.blocks?.(x, y))) return tr('why.deck.room');
    }
    if (jetty) {
      if (wet(-0.6, 0)) return tr('why.jetty.shore');
      for (let z = D.L / 2; z < D.L; z++) if (!wet(z, -0.7) || !wet(z, 0.7)) return tr('why.jetty.shore');
      if (this.groundRaw(...at(-0.4)) - waterLift(D.x, D.y) > 0.7) return tr('why.jetty.shore');
      return null;
    }
    const e = D.L / 2 + 0.3;
    if (!wet(0, 0) || wet(e, 0) || wet(-e, 0)) return tr('why.bridge.banks');
    for (const z of [e, -e]) { const g = this.groundRaw(...at(z)) - waterLift(D.x, D.y); if (g > (id === 'timber_bridge' ? 0.5 : 0.9)) return tr('why.bridge.banks'); }
    return null;
  }
  // Is the fire at this tile burning? (a campfire, a brazier, a lighthouse's lamp: lit for a while, d.fire; game.js fireAction)
  // (one floor up, its own: up_fire, so an oil lamp up there does not share the ground's tile under it; makeUpper)
  fireAt(tx, ty) { return this.fireEnd(tx, ty) > Date.now(); }
  fireEnd(tx, ty) { const v = this.deltas.get(`${wrapIndex(Math.floor(tx / CHUNK), CHUNK)},${Math.floor(ty / CHUNK)}`)?.[storeyField(this.isUp, 'fire')]?.[`${tx},${ty}`]; return typeof v === 'number' ? v : 0; }
  // An old lamp somebody put, out of oil (src/lampoil.js: nothing noted, or less than 0, it has some)
  lampDark(tx, ty) {
    const v = this.deltas.get(`${wrapIndex(Math.floor(tx / CHUNK), CHUNK)},${Math.floor(ty / CHUNK)}`)?.[storeyField(this.isUp, 'fire')]?.[`${tx},${ty}`];
    return typeof v === 'number' && v >= 0 && !this.litFire(tx, ty);
  }
  // …and, drawing it (mergeContent), whether it burns: lit, its tile is drawn again when it burns out (fireWake)
  litFire(tx, ty) { const v = this.fireEnd(tx, ty); if (v <= Date.now()) return false; this.fireWake(tx, ty, v); return true; }
  // A fire drawn alight until end (Date.now ms): one timer per scene, for the earliest; when it rings, the tiles whose fire has
  // burnt out are touched, so their chunks are drawn again, out (before, only when something else redrew them)
  fireWake(tx, ty, end) {
    const w = Object.hasOwn(this, '_wake') ? this._wake : (this._wake = { tiles: new Map(), at: Infinity, timer: 0 });
    w.tiles.set(`${tx},${ty}`, end);
    if (end >= w.at) return;
    clearTimeout(w.timer); w.at = end;
    w.timer = setTimeout(() => this.fireWoke(), Math.max(0, end - Date.now()) + 50);
  }
  fireWoke() {
    const w = this._wake, now = Date.now(); let next = Infinity;
    w.at = Infinity;
    for (const [k, end] of w.tiles) {
      if (end > now) { if (end < next) next = end; continue; }
      w.tiles.delete(k);
      const i = k.indexOf(','), tx = +k.slice(0, i), ty = +k.slice(i + 1);
      if (this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))) this.touchAround(tx, ty);   // (its chunk's changes gone meanwhile: nothing to draw again)
    }
    if (next < Infinity) { w.at = next; w.timer = setTimeout(() => this.fireWoke(), next - now + 50); }
  }
  // (game.js end, start) Leaving this world: its fires' timers stop (and its storey's), so none rings on a world no longer played
  stopWakes() {
    for (let s = this; s; s = s._upper) {
      const w = s && Object.hasOwn(s, '_wake') ? s._wake : null;
      if (w) { clearTimeout(w.timer); w.tiles.clear(); w.at = Infinity; w.timer = 0; }
    }
  }
  // The well that takes tile (tx, ty), or null: { id, tx, ty, n } with its anchor tile (the small one, in its own; the big
  // one, in the one with the lowest x and y of its 2 × 2)
  wellOf(tx, ty) {
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
      const v = this.at('placed', tx - i, ty - j), id = v && parsePlaced(v)[0], W = wellSpec(id);
      if (W && i < W.n && j < W.n) return { id, tx: tx - i, ty: ty - j, n: W.n };
    }
    return null;
  }
  // The bottom of a well's hole: its deepest tile (the big one's lining goes down to it; under the others it is in the earth)
  wellBottom(tx, ty, n) {
    let low = null;
    for (const [i, j] of [[0, 0], ...wellTiles(n)]) { const h = this.digH(tx + i, ty + j); if (h !== null && (low === null || h < low)) low = h; }
    return low;
  }
  // Is there a well on the tile of (x, y)? (to fill the watering can: farm.js)
  wellAt(x, y) { return !!this.wellOf(Math.floor(x), Math.floor(y)); }
  // Is (x, y) in a well's mouth, where things fall into the water? (arrows: archery.js, ground; the gap in its boxes in
  // three/models.js, pozo). How far down its water is, or 0
  wellMouth(x, y) {
    const w = this.wellOf(Math.floor(x), Math.floor(y)), W = w && WELLS[w.id];
    return W && Math.abs(x - w.tx - w.n / 2) < W.mouth && Math.abs(y - w.ty - w.n / 2) < W.mouth ? W.water : 0;
  }
  // Puts it where fitFree said (on its tile, with its real spot and turn)
  // loose: placed crouched (it does not join what is next to it)
  placeFree(id, f, loose = false) {
    const [tx, ty] = f.anchor, layer = layerOf(id), d = this.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK), true), r3 = v => Math.round(v * 1000) / 1000;
    const a = ((f.a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2), sized = layer === 'rug' || id === 'mesa_grande';
    (d.pos ||= {})[`${layer}:${tx},${ty}`] = loose ? [r3(f.ox), r3(f.oy), r3(a), 1] : [r3(f.ox), r3(f.oy), r3(a)];
    this.place(tx, ty, id, f.rot ?? (sized ? f.k : Math.round(a / (Math.PI / 2)) % 4));
  }
  // A placed object (furniture, station or piece) on a tile, with its data, or null
  placedObjectAt(tx, ty) {
    const c = this.contentFor(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK));
    return c.objects.concat(c.flats).find(o => o.tile && o.tile[0] === tx && o.tile[1] === ty && o.layer === 'placed') || null;
  }

  // Gatherable objects near a point
  harvestablesNear(x, y) {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), out = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const o of this.contentFor(cx + dx, cy + dy).objects) if (o.kind) out.push(o);
    return out;
  }
  // Collisions near a position (the village, Nilo and what is in the current chunk and its neighbours)
  // The storey over the upper floors (makeUpper): what is built up there is placed, taken, opened and closed through it
  get upper() { return (this._upper ||= makeUpper(this)); }
  // The storey n floors up (0: the world itself), and the one under the feet at (x, y, z)
  storey(n) { let s = this; for (let i = 0; i < n; i++) s = s.upper; return s; }
  storeyAt(x, y, z) { return this.storey(this.upstairs(x, y, z || 0)); }
  collidersNear(x, y) {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), out = [...this.village.colliders, ...(this.nilo.hidden || this.nilo.down ? [] : [{ x: this.nilo.x, y: this.nilo.y, r: 0.35 }]), ...(this.extraColliders || []), ...(this.trafficColliders || []), ...(this.homeColliders || []), ...(this.vehicleColliders || []), ...(this.coachColliders || []), ...(this.fairColliders || [])];   // (Nilo on the ground or dead, brawl.js, deaths.js: nobody stands there; the motor vehicles near, vehicles.js walls; the stagecoaches standing, coach.js walls; the travelling fair's booths while it is on, fair.js)
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const c of this.contentFor(cx + dx, cy + dy).colliders) out.push(c);
    return out;
  }
  // Can one get from one point to another without a wall or a shut door in between? (so as not to pet, talk to or
  // pick up anything through them). low: nor a fence or a shut gate (on foot, for animals;
  // its posts, which go in a circle, do not cut: the fence next to it does. One with something under it does not count)
  reaches(x0, y0, x1, y1, low = false) {
    for (const c of this.collidersNear((x0 + x1) / 2, (y0 + y1) / 2)) {
      if (c.up) continue;   // (what is up on an upper floor: world/storey.js)
      if (!c.wall && !(low && c.low && c.x0 !== undefined && !(x0 > c.x0 && x0 < c.x1 && y0 > c.y0 && y0 < c.y1))) continue;
      if (crosses(x0, y0, x1, y1, c)) return false;
    }
    return true;
  }
  // The inn grew (its bath house, 2026-12-13): in a game from before, what one had built where it now stands hides its walls
  // (what one puts wins over what came with the village, addBuilt). Once per game (game.js start, save.innFix): one's fences
  // and gates on the inn's ground go; on the bath house's tiles everything of one's goes (furniture, a trough, a chest with
  // what it held, the soil of a bed and its crop); on the tavern's, one's pieces where its walls, floors and roofs are, and
  // anything on its walls and doors. What was marked gone there comes back. → what goes back to whoever plays:
  // [{ id, n, from }] (a piece, its materials; a thing, itself; a chest's contents too)
  reopenInn() {
    const back = [], parts = [[tavernBlueprint({ x0: TAVERN.x0, y0: TAVERN.y0 }), false], [bathhouseBlueprint(INN.annex), true]];
    const A = INN.annex, inAnnex = (x, y) => x >= A.x0 && x <= A.x1 && y >= A.y0 && y < A.y1;
    const inSite = (x, y) => (x >= TAVERN.x0 && x < TAVERN.x1 && y >= TAVERN.y0 && y < TAVERN.y1) || inAnnex(x, y);
    const touched = new Set();
    const drop = (d, layer, k, all) => {
      const raw = d[layer]?.[k];
      if (!raw) return;
      const id = parsePlaced(raw)[0], piece = PIECES[id] && !ITEMS[id];
      if (!piece && !(all && layer === 'placed' && ITEMS[id])) return;   // (of a newer version, unknown: left as it is)
      for (const s of (CHESTS[id] && Array.isArray(d.chest?.[k]) ? d.chest[k] : [])) if (s?.id) back.push({ id: s.id, n: s.n || 1, from: s });
      delete d[layer][k];
      if (d.pos) delete d.pos[`${layer}:${k}`];
      if (layer === 'placed') for (const l of ['closed', 'off', 'chest', 'machine', 'incub', 'barrow', 'hang']) if (d[l]) delete d[l][k];
      const B = piece ? PIECES[id] : BUILDABLE[id];
      if (B?.cost) for (const [m, n] of B.cost) back.push({ id: m, n });
      else back.push({ id, n: 1 });
    };
    const chunkOf = (x, y) => `${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`;
    // (one's fences and gates anywhere on the inn's ground; anything of one's on the bath house's)
    for (const [key, d] of this.deltas) {
      if (key.startsWith('u:') || !d) continue;
      for (const k of Object.keys(d.placed || {})) {
        const [x, y] = k.split(',').map(Number), kind = PIECES[parsePlaced(d.placed[k])[0]]?.kind;
        if (inAnnex(x, y)) drop(d, 'placed', k, true);
        else if ((kind === 'fence' || kind === 'gate') && inSite(x, y)) drop(d, 'placed', k, false);
        else continue;
        touched.add(key);
      }
      for (const k of Object.keys(d.tilled || {})) {
        const [x, y] = k.split(',').map(Number);
        if (!inAnnex(x, y)) continue;
        delete d.tilled[k];
        for (const f of [d.crops, d.wet, d.moist, d.mulch, d.weeds, d.soil, d.cover]) if (f) delete f[k];
        touched.add(key);
      }
    }
    // (the inn's stairs, 2026-12-13.40: their three tiles, clear of anything of one's)
    for (const [k, raw] of Object.entries(parts[0][0].placed)) if (parsePlaced(raw)[0] === STAIRS) {
      const [x, y] = k.split(',').map(Number);
      for (let j = -2; j <= 0; j++) { const t = `${x},${y + j}`, key = chunkOf(x, y + j), d = this.deltas.get(key); if (d?.placed?.[t]) { drop(d, 'placed', t, true); touched.add(key); } if (d?.gone?.[t]) { delete d.gone[t]; touched.add(key); } }
    }
    for (const [bp, all] of parts) for (const layer of ['placed', 'floor', 'roof']) for (const [k, raw] of Object.entries(bp[layer])) {
      const [x, y] = k.split(',').map(Number), kind = PIECES[parsePlaced(raw)[0]]?.kind, shell = kind === 'wall' || kind === 'door';
      if (!all && layer === 'placed' && !shell) continue;
      const key = chunkOf(x, y), d = this.deltas.get(key);
      if (!d) continue;
      drop(d, layer, k, all || shell);
      if (d.gone) delete d.gone[goneKey(layer, k)];
      touched.add(key);
    }
    for (const key of touched) { const [cx, cy] = key.split(',').map(Number); this.touch(cx, cy); }
    this.merged.clear();
    return back;
  }
  // Rebuild the village (a project is finished)
  rebuildVillage() {
    this.village = buildVillage();
    this.gen.cache.clear();   // (the garden's bushes, which the world places, depend on where your house goes)
    this.merged.clear();
    for (let s = this._upper; s; s = s._upper) s.merged.clear();
  }
  // Water: 'deep' (the sea and lakes) or 'shallow' (rivers, ponds and the coast, and dug ground that has filled: see
  // reflood); how deep it really is, in waterDepth. In dug ground the digging rules: wet or dry, even if the tile touches
  // real water
  water(x, y) {
    if (this.digChunks.size) { const f = this.digWater(Math.floor(x), Math.floor(y)); if (f !== null) return f ? 'shallow' : null; }
    return this.natWater(x, y);
  }
  // The real water, the world's (without the digging): for what comes from the world (the places) and so as not to dig
  // in it
  natWater(x, y) { return inBounds(x, y) ? null : BIOMES[this.gen.biomeAt(x, y)].water || null; }

  // ---------- the water of dug ground ----------
  // A hole next to water fills: dug ground with its bottom below the water (WATER_Y, the same everywhere) that touches
  // real water (an undug tile next to it with its mesh's water on the edge they share) or dug ground that
  // already has water. So a canal of several tiles fills whole, a pond dug next to a lake too, and dropping
  // earth on a tile (its bottom comes out of the water, or it is back as it was) closes it. Dug ground that does not reach
  // the water stays dry, and the well has its own (water does not go into it). It is not saved: it comes from the chunks'
  // digging (d.dig, which goes over the network), the same in every game and on the server, and is looked at again when it
  // changes (digV). Only dug ground that is below the water counts (per chunk, kept while it does not change: floodCand), and
  // the water reaches at most FLOOD_REACH tiles through dug ground
  // Does this dug tile have water? null if it is not dug; otherwise true or false
  digWater(tx, ty) {
    if (this.digH(tx, ty) === null) return null;
    return this.floodAt(tx, ty) !== undefined;
  }
  // The real-water tile a dug one gets its water from (its key: floodSrc), or undefined if it is dry
  floodAt(tx, ty) {
    if (!this.digChunks.size) return undefined;
    if (this.floodV !== this.digV) this.reflood();
    return this.flood.size ? this.flood.get(fkey(tx, ty)) : undefined;
  }
  // The real-water tile (x, y) gets its water from, in dug ground: [x, y] of its centre (fishing catches what
  // that water has), or null
  floodSrc(x, y) {
    const k = this.floodAt(Math.floor(x), Math.floor(y));
    return k === undefined ? null : [Math.floor(k / PLANET_H) - HALF + 0.5, (k % PLANET_H) + NORTH + 0.5];
  }
  // What is flooded in a rectangle of tiles [x0, x1) × [y0, y1), as [[tx, ty]] (the map)
  floodList(x0, y0, x1, y1) {
    const out = [];
    if (!this.digChunks.size) return out;
    if (this.floodV !== this.digV) this.reflood();
    for (const k of this.flood.keys()) {
      const tx = Math.floor(k / PLANET_H) - HALF, ty = (k % PLANET_H) + NORTH, nx = x0 + wrapX(tx - x0);
      if (nx >= x0 && nx < x1 && ty >= y0 && ty < y1) out.push([nx, ty]);
    }
    return out;
  }
  // Does real water touch the edge of tile (tx, ty) toward (i, j), with the neighbour undug? Its mesh has water on that
  // edge if either of its two corners is below the water (under water the bottom drops 27 cm at once: see biomes.js,
  // depthOfWet; so that is enough). The village pond does not count: it is not the world's water (nobody swims in it)
  wetEdge(tx, ty, i, j) {
    const nx = tx + i, ny = ty + j;
    if (inBounds(nx + 0.5, ny + 0.5) || this.digH(nx, ny) !== null) return false;
    const ax = i > 0 ? tx + 1 : tx, ay = j > 0 ? ty + 1 : ty, bx = i ? ax : tx + 1, by = j ? ay : ty + 1;
    return Math.min(this.bedH(ax, ay), this.bedH(bx, by)) < waterY(tx + 0.5, ty + 0.5);
  }
  reflood() {
    this.floodV = this.digV;
    const fl = this.flood, cache = this.floodCand;
    fl.clear();
    // Dug ground below the water, per chunk (without the wells): only the chunk whose signature changed is redone
    for (const k of cache.keys()) if (!this.digChunks.has(k)) cache.delete(k);
    const cand = new Map();
    for (const [k, sg] of this.digChunks) {
      let c = cache.get(k);
      if (c?.sg !== sg) {
        const d = this.deltas.get(k), list = [], cover = [];
        for (const [t, h] of Object.entries(d?.dig || {})) {
          const i = t.indexOf(',');
          if (typeof h !== 'number' || h >= waterY(+t.slice(0, i) + 0.5, +t.slice(i + 1) + 0.5) - FLOOD_MIN || wellIn(d, t)) continue;
          list.push(+t.slice(0, i), +t.slice(i + 1));
        }
        // (a big well, kept in its anchor tile, also takes the three next to it, maybe in another chunk: left out below)
        for (const [t, h] of Object.entries(d?.dig || {})) {
          const n = typeof h === 'number' && wellIn(d, t) ? wellSpec(parsePlaced(d.placed[t])[0]).n : 1;
          if (n > 1) { const i = t.indexOf(','), x = +t.slice(0, i), y = +t.slice(i + 1); for (const [a, b] of wellTiles(n)) cover.push(x + a, y + b); }
        }
        cache.set(k, c = { sg, list, cover });
      }
      for (let i = 0; i < c.list.length; i += 2) cand.set(fkey(c.list[i], c.list[i + 1]), true);
    }
    for (const c of cache.values()) for (let i = 0; i < c.cover.length; i += 2) cand.delete(fkey(c.cover[i], c.cover[i + 1]));
    if (!cand.size) return;
    // Those that touch real water and, from them, through dug ground, tile by tile (nearest first: each one knows which
    // water it comes from): what is FLOOD_REACH steps away or less, and up to FLOOD_MAX tiles. The starting ones in the order
    // of their key (not the order the chunks came in): so, with the cap, the same ones fill in every game
    const seeds = [];
    for (const c of cache.values()) for (let i = 0; i < c.list.length; i += 2) {
      const tx = c.list[i], ty = c.list[i + 1];
      if (!cand.has(fkey(tx, ty))) continue;   // (under a big well)
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (this.wetEdge(tx, ty, di, dj)) { seeds.push([fkey(tx, ty), tx, ty, fkey(tx + di, ty + dj)]); break; }
    }
    seeds.sort((a, b) => a[0] - b[0]);
    let front = [];
    for (const [k, tx, ty, src] of seeds) { if (fl.size >= FLOOD_MAX) break; fl.set(k, src); front.push(tx, ty); }
    for (let step = 0; step < FLOOD_REACH && front.length && fl.size < FLOOD_MAX; step++) {
      const next = [];
      for (let i = 0; i < front.length && fl.size < FLOOD_MAX; i += 2) {
        const tx = front[i], ty = front[i + 1], src = fl.get(fkey(tx, ty));
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = fkey(tx + di, ty + dj);
          if (cand.has(k) && !fl.has(k) && fl.size < FLOOD_MAX) { fl.set(k, src); next.push(tx + di, ty + dj); }
        }
      }
      front = next;
    }
  }
  // Is there water for the rowing boat at (x, y)? The world's, or a dell's still pond's (dells.js) STILL_BOAT m deep or more and not
  // frozen over. And the level it floats at there
  boatWater(x, y) { return this.water(x, y) || (this.stillDepth?.(x, y) >= STILL_BOAT ? 'shallow' : null); }
  boatLv(x, y) { const v = this.stillLv?.(x, y); return Number.isFinite(v) ? v : waterY(x, y); }
  // Does the boat fit here? In the water of dug ground the whole hull (BOAT_HULL on each side, in 8 directions) must fall in
  // the water: a canal 3 tiles wide or more (in a narrow one it went into the earth walls). In real water
  // water is enough (its shore goes down little by little), except dry dug ground next to it (a mound by the river)
  boatFits(x, y) {
    if (!this.boatWater(x, y) || this.deckAt(x, y) !== null) return false;   // (nor under a jetty or a bridge)
    // (in a dell's still pond, all of the hull over water deep enough for it, as in a canal: the pond is small)
    if (!this.water(x, y)) {
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (!(this.stillDepth(x + Math.cos(a) * BOAT_HULL, y + Math.sin(a) * BOAT_HULL) >= STILL_BOAT)) return false; }
      return true;
    }
    if (!this.digChunks.size || !this.digNear(x, y, 2)) return true;
    const inDug = this.digH(Math.floor(x), Math.floor(y)) !== null;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4, sx = x + Math.cos(a) * BOAT_HULL, sy = y + Math.sin(a) * BOAT_HULL;
      if (!this.water(sx, sy) && (inDug || this.digH(Math.floor(sx), Math.floor(sy)) !== null)) return false;
    }
    return true;
  }
  // Is it river water (shallow and far from the sea)? (the shore of a lake or a pond counts too)
  riverAt(x, y) {
    if (inBounds(x, y) || this.gen.biomeAt(x, y) !== B.SHALLOW) return false;
    for (let r = 2; r <= 8; r += 3) for (let a = 0; a < 6; a++) if (this.gen.biomeAt(x + Math.cos(a) * r, y + Math.sin(a) * r) === B.OCEAN) return false;
    return true;
  }
  // How deep the water is at (x, y), in metres: from the water (WATER_Y) to the bottom, the ground mesh's (0 on land
  // and on what is built). By how much it covers, one walks, swims (see entities.js) or cannot pass
  // In dug ground with water, from the water to its (flat) bottom
  waterDepth(x, y) {
    if (this.digChunks.size) {
      const tx = Math.floor(x), ty = Math.floor(y), D = this.digH(tx, ty);
      if (D !== null) return this.floodAt(tx, ty) !== undefined ? waterY(tx + 0.5, ty + 0.5) - D : 0;
    }
    // (the village pond too: it is not natWater, so it is never mooring or digging water, but you wade through it)
    if (!(this.natWater(x, y) || (inBounds(x, y) && pondDist(x, y) < 1)) || this.levelAt(x, y) !== null) return 0;
    const x0 = Math.floor(x), y0 = Math.floor(y), fu = x - x0, fv = y - y0, b = this.bedH(x0 + 1, y0), c = this.bedH(x0, y0 + 1);
    const h = fu + fv <= 1 ? (a => a + (b - a) * fu + (c - a) * fv)(this.bedH(x0, y0)) : (d => d + (c - d) * (1 - fu) + (b - d) * (1 - fv))(this.bedH(x0 + 1, y0 + 1));
    return Math.max(0, waterY(x, y) - h);
  }
  // …and a dell's still pond's (dells.js stillDepth, put here by it: its own level; frozen over, 0: one is on its ice), for what
  // is ridden, pulled or pushed
  wetDepth(x, y) { return this.waterDepth(x, y) || this.stillDepth?.(x, y) || 0; }
  // The bottom of the water at a corner, as the ground mesh (groundOf, bit for bit: under water it is negative; groundRaw
  // leaves it at 0). The shore's land corners, at their real height, so that on the bank feet do not sink into
  // it (waterDepth already clips to 0 where the bottom comes out of the water). Kept: it does not change with what is
  // built
  bedH(x, y) {
    const k = `${x},${y}`, m = (this.beds ||= new Map());
    let h = m.get(k);
    if (h === undefined) { h = groundOf(this.gen, x, y); if (m.size > 4000) m.clear(); m.set(k, h); }
    return h;
  }
  // Where animals and monsters do not go (they do not swim): water that already covers their legs, WADE_MAX (what
  // rivers had before one could swim: up to there they are drawn well, see engine.js groundY). Players do
  // swim (see entities.js). Nor dug ground (holes and mounds: they already collide with it walking, and so they do not
  // appear inside on arriving, getting off the horse or leaving their house; and a blow does not knock the player in there)
  blocked(x, y) { return this.waterDepth(x, y) >= WADE_MAX || (this.digChunks.size > 0 && this.digH(Math.floor(x), Math.floor(y)) !== null); }
}
