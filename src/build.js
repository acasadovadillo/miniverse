// Build mode: a piece is chosen from the palette, a tile is aimed at (with the mouse, the finger
// or what is in front of the player) and it is placed paying its materials. Removing gives the materials back
// (or the furniture to the backpack). Anything can be removed, also from the village houses and the hamlets.
// What holds and what does not, structure.js: a roof needs a support, a door its frame, and a wall that holds a roof stays.
// A wall, a window, a door, a post or a fence goes in the place of another in one go (swapFor). What you put less than UNDO_MS
// ago comes back whole, at a tap; the rest of the pieces are taken down holding (needsHold), and give back part (salvage).
// In survival, the pieces are drawn first, for free, and the hammer builds them (plans.js): placing one here draws its plan, and
// pressing on one already drawn hammers it. Furniture and stations, and everything in creative, are placed at once.
import { STATIONS, aStation } from './recipes.js';
import { PIECES, parsePlaced, layerOf, isDeck, PIPES_ON } from './pieces.js';
import { ITEMS, CHESTS, itemNoun } from './items.js';
import { floorSprite, wallSprite, doorSprite, hearthSprite, roofSprite, fenceSprite, postSprite, bellSprite, barsSprite, pipeSprite, citySprite, CITY_ICONS } from './art/build.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { WALL_H, ROOF, outward, paintsAs } from './three/build3d.js';
import { CHUNK } from './world/gen.js';
import { aabb, hull, solidsOf, placeBoxes, rayHits } from './world/fit.js';
import { wallRuns } from './art/build.js';
import { yawOf, rugRect } from './art/stations.js';

const PICK_NEAR = 14;   // (it aims at whatever is up to here: what is beyond reach covers what is behind and says it is far)
export const REACH = 7;   // tiles away at which one can build
import { BUILDABLE, BUILD_CATS } from './buildables.js';
import { t as tr, has } from './i18n.js';   // (as tr: t is the target tile here)
import { planKey, PLAN_REACH, planned, planAt, UPSTAIRS } from './plans.js';
import { watchtower } from './world/tower.js';
import { UP_H, STOREYS } from './world/storey.js';
import { supportOn, roofWhy, holdsRoof, isSupport, frameKind, frameOk, swaps, swappable, roofSwap, SPAN } from './structure.js';
import { PAINT_ON, WALL_PAINTS, TRIM_IDS, paintable, trimmable, PAINT_COST } from './paint.js';
import { inTavern } from './world/village.js';
import { CAM } from './camera.js';
import { ROOM_ON, ROOM_MATS } from './houseplans.js';
export const BUILD_STATION_REACH = 16;   // how many tiles away the station a piece needs may be (the bench, for wooden things; the mason's table, for stone ones)
export const UNDO_MS = 10 * 60 * 1000;   // what you have just put comes back whole, this long
export const HOLD_S = 0.3;               // s: the rest is taken down holding (like X: input.js HOLD_X)
const FRAME_MS = 80;                     // ms a frame counts for it, at most
// What comes back of each material when a piece is taken down later (rounded down, but at least 1 of what can be used again)
export const SALVAGE = { tablas: 0.5, piedra: 0.75, fibra: 0, tela: 0 };
export const salvage = cost => cost.map(([m, n]) => { const k = SALVAGE[m] ?? 0.5; return [m, k ? Math.max(1, Math.floor(n * k)) : 0]; }).filter(([, n]) => n > 0);
// "2 planks · 1 stone" (build.mat.<material>; another material, its name)
export const matText = (list, sign = '') => list.map(([m, n]) => sign + (has('build.mat.' + m) ? tr('build.mat.' + m, { n }) : tr('build.mat.other', { n, item: ITEMS[m] }))).join(' · ');
export const PIECE_IDS = Object.keys(PIECES).filter(id => (!ITEMS[id] || PIECES[id].palette) && (PIPES_ON || PIECES[id].kind !== 'pipe'));   // (the hearth is crafted, like furniture; the fence, besides being crafted, is placed here. ?tuberias=0: no pipe)

// Drawing of a piece for its icon on the palette: the roof, as a lone tile (a pyramid with an eave on
// all four sides); the hearth, with its chimney
export function pieceSprite(id) {
  const p = PIECES[id];
  if (p.layer === 'floor') return floorSprite(id);
  if (CITY_ICONS.has(id)) return citySprite(id);
  if (p.layer === 'roof') return roofSprite(id, { nw: 0, ne: 0, se: 0, sw: 0, c: 0.5 }, { n: true, e: true, s: true, w: true }, false);
  if (p.bell) return bellSprite();
  if (p.bars) return barsSprite(p.kind === 'door');
  if (p.kind === 'door') return doorSprite(true);
  if (p.kind === 'fence') return fenceSprite(id, 3);
  if (p.kind === 'gate') return fenceSprite('valla', 3);
  if (p.kind === 'hearth') return hearthSprite();
  if (p.kind === 'post') return postSprite(id);
  if (p.kind === 'pipe') return pipeSprite();
  return wallSprite(id, 3);
}

// Everything that shows on the bar: the pieces and the furniture and stations (buildables.js). DEF: what each one costs
// and needs
export const BUILD_IDS = [...PIECE_IDS.filter(id => !BUILDABLE[id]), ...Object.keys(BUILDABLE)];
export const ALL_CATS = [...new Set([...Object.values(PIECES).map(p => p.cat), ...Object.keys(BUILD_CATS)])].filter(c => BUILD_IDS.some(id => DEF(id).cat === c));
export function DEF(id) { return BUILDABLE[id] || PIECES[id]; }

export class BuildMode {
  constructor(game) {
    this.game = game;
    this.on = false;
    this.piece = PIECE_IDS[0];
    this.erase = false;          // the removing "piece" (for mobile)
    this.move = false;           // the move tool: it picks up a piece of furniture or a station and leaves it elsewhere, at no cost
    this.carry = null;           // what is carried while moving: { id }
    this.tool = null;            // 'copy' (save what you built as a plan) or 'stamp' (lay out the plan stampRef): houseplans.js. Or 'paint'
    this.stampRef = null;
    this.brush = null;           // the Paint tool's: { kind: 'wall' | 'trim' | 'none', id (a WALL_PAINTS id or a trim index), ref }; src/paint.js
    this.cursor = null;          // tile aimed at with the mouse or the finger, [x, y]
    this.cursorAt = 0;
    this.painted = null;         // when dragging, do not repeat the same tile
    this.onChange = null;
    this.dragLayer = null;       // when dragging while removing, the layer of the first thing removed
    this.recent = new Map();     // `layer:tile` → { id, t }: what you put here, for UNDO_MS (this session only)
    this.held = null;            // what is being taken down, holding: { key, tile, layer, ms, last, at } (tick)
    this.stroke = undefined;     // dragging: the id being swapped for another, or null (a stroke that puts new pieces)
    this.holdsMemo = { k: '', v: false };
    this.pickV = 0;              // (it changes on removing something: what is aimed at must be checked again)
    this.mats = { ...ROOM_MATS }; // the Room tool's floor, walls and roof (houseplans.js): the last of each chosen
  }
  // The architect's view (U; choosing Room too): from above, over the plot; only in build mode, in the world, downstairs.
  // on: true, false or (nothing) the other way. → whether it changed
  archCam(on = !CAM.arch) {
    const g = this.game;
    if (on && (!ROOM_ON || !this.on || g.scene !== g.world || this.up || g.vehicles?.seat)) return false;
    if (on === CAM.arch) return false;
    if (on) { CAM.archFirst = CAM.first; CAM.first = false; } else if (CAM.archFirst) { CAM.first = true; CAM.archFirst = false; }
    CAM.arch = on;
    Audio.blip?.();
    return true;
  }
  toggle(v = !this.on) {
    const g = this.game;
    if (v && (g.mode !== 'play' || !g.player || g.vehicles?.seat)) return false;   // (seated in a vehicle: no building, input.js seatedKey)
    if (v && g.law?.cell) { hud.toast(tr('law.why.cell'), 'warn'); Audio.error(); return false; }
    if (!v) { this.game.houseplans?.roomCancel?.(); this.dropCarry(); this.release(); this.archCam(false); }   // (a room half dragged is dropped, not laid out)
    this.on = v;
    this.cursor = null;
    document.body.classList.toggle('building', v);
    this.onChange?.();
    return true;
  }
  select(id) {
    if (id !== 'room') this.game.houseplans?.roomCancel?.();   // (before release: a room half dragged is dropped, not laid out)
    this.dropCarry(); this.release(); this.erase = id === 'quitar'; this.move = id === 'mover';
    const plan = typeof id === 'string' && id.startsWith('plano:');
    // (the Paint tool: 'paint' takes up the last brush again; 'paint:wall:<id>', 'paint:trim:<i>', 'paint:none' choose one)
    const brush = id === 'paint' && PAINT_ON ? this.brush || brushOf('paint:wall:white') : brushOf(id);
    if (!brush && typeof id === 'string' && (id === 'paint' || id.startsWith('paint:'))) return this.select(this.piece);   // (?pintura=0, or one not known)
    if (brush) this.brush = brush;
    this.tool = id === 'copiar' ? 'copy' : plan ? 'stamp' : id === 'room' && ROOM_ON ? 'room' : brush ? 'paint' : null; this.stampRef = plan ? id : null;
    if (!this.erase && !this.move && !this.tool) this.piece = id;
    // (a floor, a plain wall or a roof chosen: the Room tool's from now on)
    const P = PIECES[id];
    if (P && planned(id) && (P.layer === 'floor' || (P.layer === 'roof' && !isDeck(id)) || (P.layer === 'placed' && P.kind === 'wall' && !frameKind(id)))) this.mats[P.layer] = id;
    if (this.tool === 'room') this.archCam(true);
    this.onChange?.();
  }
  cycle(d) {
    const list = ['quitar', 'mover', ...BUILD_IDS.filter(id => this.available(id))], cur = this.erase ? 0 : this.move ? 1 : this.tool ? -1 : list.indexOf(this.piece);
    this.select(list[(cur + d + list.length) % list.length]);
  }
  // Does it show on the bar? The pieces, always; the furniture and the stations, when their recipe is known (as when
  // crafting)
  available(id) { const b = BUILDABLE[id]; return !b || this.game.admin || !!this.game.craft?.known.has(b.recipe); }
  // What build mode carries "in hand" to place it like furniture (see gather.js, pickTarget): the furniture or
  // the station chosen, or what is being moved; null with a tile piece, while removing or with nothing picked up
  // The scene the hammer works on: up on an upper floor, the storey's over it (world/scenes.js makeUpper), but for laying
  // more of the upper floor itself; downstairs, the game's. inWorld: the world, or its storey
  get scene() {
    const g = this.game, p = g.player, W = g.world;
    if (g.scene !== W || !p || !W.storeyAt) return g.scene;
    const S = W.storeyAt(p.x, p.y, p.z), c = this.cursor;
    // (an upper floor: over a tile of the floor one is on, the ceiling of this storey, held by its walls; beside it, more of this floor)
    return S !== W && isDeck(this.piece) && !this.erase && !this.move && !(c && S._below.upperAt(c[0], c[1]) && S.isUp < STOREYS - 1) ? S._below : S;
  }
  // How many floors up that is (0: the ground)
  get up() { return this.scene?.isUp || 0; }
  inWorld(sc) { const W = this.game.world; return !!W && (sc === W || sc?._ground === W); }
  // (what an aimed thing is in: the upper floor, taken up from up there, is the world's)
  sceneOf(hit) { return hit?.ground ? this.scene._below || this.game.world : this.scene; }
  heldItem() {
    if (!this.on) return null;
    if (this.carry) return { id: this.carry.id };
    return !this.erase && !this.move && !this.tool && BUILDABLE[this.piece] ? { id: this.piece } : null;
  }
  // Letting go of what was being moved without placing it: its materials come back
  dropCarry() {
    const c = this.carry, g = this.game;
    if (!c) return;
    this.carry = null;
    for (const [m, n] of DEF(c.id).cost) { const left = g.inv.add(m, n); if (left) g.gather.throwOut(m, left); }
    g.gather.float(tr('build.carry_back', { item: DEF(c.id) }), '#fff3c0');
  }
  // What is charged on placing (gather.place calls it): nothing if it was being moved or in creative
  paid(id) {
    const g = this.game;
    if (this.carry) { this.carry = null; this.onChange?.(); return; }
    if (!g.admin) this.spend(DEF(id).cost);
    g.skills?.gain('construccion', 1);
    g.stats?.add('piezas', 1);
  }
  // (with the weight inventory, what is missing comes from the chests nearby: carry.js have and spend; with the slot one
  // (?inventario=casillas), the backpack as before)
  have(id, fresh = false) { return this.game.carry ? this.game.carry.have(id, fresh) : this.game.inv.count(id); }
  spend(cost) { if (this.game.carry) return this.game.carry.spend(cost); for (const [m, n] of cost) this.game.inv.remove(m, n); return true; }
  // (just before placing a piece of furniture or a station: counted now, so it is never placed without being paid)
  canPay(id) { const g = this.game; return g.admin || !!this.carry || DEF(id).cost.every(([m, n]) => this.have(m, true) >= n); }

  // Target tile: the mouse's if it moved recently; if not, the one in front of the player
  target() {
    const p = this.game.player;
    if (!p) return null;
    if (this.erase || this.move) { const hit = this.pick(); if (hit) { this.pointTo(hit.tile); return hit.tile; } }
    if (this.tool === 'paint') { const o = this.paintUnder(); if (o) { this.pointTo(o.tile); return o.tile; } }
    // With a mouse, the tile underneath (and, if it is over the build bar, the last one); with the finger, the one
    // touched recently; if not, the one in front
    const sw = this.swapTile();
    if (sw) { this.pointTo(sw); return sw; }
    const mt = this.game.mouseTile();
    if (mt) { this.pointTo(mt); return mt; }
    if (this.cursor && (this.game.mouse || performance.now() - this.cursorAt < 4000)) return this.cursor;
    return [Math.floor(p.x + p.face.x), Math.floor(p.y + p.face.y)];
  }
  pointTo(tile) { this.cursor = tile; this.cursorAt = performance.now(); }
  // (a plan is erased from as far as it is drawn)
  reaches(hit) { const p = this.game.player; return hit.plan ? Math.hypot(hit.plan.x + 0.5 - p.x, hit.plan.ty + 0.5 - p.y) <= PLAN_REACH : this.inReach(hit.tile); }
  inReach(t) { const p = this.game.player; return Math.hypot(t[0] + 0.5 - p.x, t[1] + 0.5 - p.y) <= REACH; }
  // Is the station the piece needs nearby? (wooden things, the carpenter's bench; in creative, nothing). It is checked
  // twice a second: this is asked every frame
  stationFor(id) {
    const need = DEF(id)?.needs, g = this.game, p = g.player;
    if (!need || g.admin || !p || this.carry) return true;
    const now = performance.now();
    if (!this.near || this.near.t < now - 500 || Math.hypot(this.near.x - p.x, this.near.y - p.y) > 1) {
      const found = new Set();
      for (const o of g.scene?.placedNear?.(p.x, p.y, BUILD_STATION_REACH) || []) if (STATIONS[o.placed]) found.add(o.placed);
      this.near = { t: now, x: p.x, y: p.y, found };
    }
    return this.near.found.has(need);
  }
  affordable(id) { return this.game.admin || !!this.carry || DEF(id).cost.every(([m, n]) => this.have(m) >= n); }

  // What would happen on the tile: { ok, why, code, swap }
  check(t) {
    const g = this.game, sc = this.scene, no = (code, args) => ({ ok: false, code, why: tr('build.why.' + code, args) });
    // (up on an upper floor: what is built up there, through its storey; furniture, not yet. world/storey.js)
    const up = !!g.player && g.scene === g.world && !!g.world.upstairs?.(g.player.x, g.player.y, g.player.z);
    if (this.tool === 'paint') return this.inWorld(sc) ? this.paintCheck(this.paintUnder()) : no('indoors');
    if (this.tool) return sc === g.world ? { ok: true } : no('indoors');   // (a house plan or Copy: houseplans.js says the rest)
    if (this.erase) {
      const hit = this.eraseTarget(t);
      if (!hit) return no('nothing');
      if (!this.reaches(hit)) return no('far');
      if (!hit.plan && this.lotOf(hit.tile)) return no('lot_owned');   // (on somebody else's plot: lots.js)
      return this.holds(hit) ? no('holds_roof') : { ok: true };
    }
    // A piece of furniture or a station (or what is being moved): that it can be paid, with its station nearby and
    // where it fits (as gather.pickTarget says, which is what places it, freely and with its turn)
    const held = this.heldItem();
    if (held) {
      if (!this.affordable(held.id)) return no('materials');
      if (!this.stationFor(held.id)) return no('station', { station: aStation(DEF(held.id).needs) });
      const tg = g.gather.target?.place === held.id ? g.gather.target : g.gather.pickTarget();
      return tg?.ok ? { ok: true } : tg?.far ? no('far') : tg?.why ? { ok: false, why: tg.why } : no('no_fit');
    }
    if (this.move) {
      const hit = this.eraseTarget(t), raw = hit && this.sceneOf(hit).at(hit.layer, hit.tile[0], hit.tile[1]), id = raw && parsePlaced(raw)[0];
      if (!hit || !BUILDABLE[id]) return no('move_what');
      if (watchtower(id)) return { ok: false, why: tr(watchtower(id).bell ? 'why.bell_tower.move' : 'why.watchtower.move') };
      if (sc.ownAt && !this.sceneOf(hit).ownAt(hit.layer, hit.tile[0], hit.tile[1])) return no('move_fixed');
      if (!this.inReach(hit.tile)) return no('far');
      if (this.lotOf(hit.tile)) return no('lot_owned');
      return this.holds(hit) ? no('holds_roof') : { ok: true };
    }
    if (!t) return { ok: false };
    if (!this.inWorld(sc)) return no('indoors');
    if (up && (layerOf(this.piece) === 'floor' || PIECES[this.piece]?.kind === 'pipe')) return no('upstairs');   // (pipes, downstairs: pipes.js)
    const id = this.piece, sw = this.swapFor(t);
    // (drawing it: from farther away, with nothing in hand nor near. A wall that stands is still swapped at once. Up on an upper
    // floor, in its storey (plans.js up_plan); more of the upper floor itself, below, as from the ground: ?planta2=0, at once)
    if (!sw && g.plans?.active && (!up || UPSTAIRS)) { const c = g.plans.check(t, id, sc.isUp || 0); return c.ok ? c : no(c.code, { n: SPAN }); }
    if (!this.inReach(t)) return no('far');
    if (!(sw ? this.canPayNet(sw) : this.affordable(id))) return no('materials');
    if (!this.stationFor(id)) return no('station', { station: aStation(PIECES[id].needs) });
    if (sw && this.lotOf(sw.tile)) return no('lot_owned');
    if (sw) return sw.why ? no(sw.why) : { ok: true, swap: sw };
    if (!sc.canPlace(t[0], t[1], id, g.player)) return no(this.whyNot(t, id), { n: SPAN });
    return { ok: true };
  }
  // Why a piece does not go in a tile (the code of build.why.<code>)
  whyNot(t, id, sc = this.scene) {
    const kind = PIECES[id].kind, [x, y] = t;
    if (!sc.buildAnywhere && sc.lotGate?.(x, y) === 'no') return 'lot_owned';   // (somebody else's plot: lots.js)
    if ((kind === 'door' || kind === 'gate') && sc.holeBeside?.(x, y)) return 'hole';
    if (!supportOn()) return PIECES[id].layer === 'roof' ? 'roof' : 'no_fit';
    if (sc.at(layerOf(id), x, y) || inWater(sc, x, y)) return 'no_fit';
    if (PIECES[id].layer === 'roof') return sc.underCanopy?.(x, y) ? 'under_canopy' : roofWhy(sc, x, y) || 'no_fit';
    return frameOk(sc, x, y, id) ? 'no_fit' : frameKind(id) === 'gate' ? 'gate_frame' : frameKind(id) === 'window' ? 'window_frame' : 'frame';
  }
  // Does what is aimed at hold a roof that would be left with nothing under it? (Creative, never: nothing is checked there.)
  // Asked in every frame while aiming at it: kept until something around changes
  holds(hit) {
    const g = this.game, sc = this.sceneOf(hit), [x, y] = hit.tile;
    // (an upper floor with something built on it: that goes first. world/storey.js)
    // (… or drawn on it up there: plans.js up_plan)
    if (!hit.plan && hit.layer === 'roof' && this.inWorld(sc) && isDeck(sc.at('roof', x, y)) && sc._upper && (sc._upper.ownAt('placed', x, y) || sc._upper.ownAt('roof', x, y) || (UPSTAIRS && (planAt(sc._upper, 'placed', x, y) || planAt(sc._upper, 'roof', x, y))))) return true;
    if (hit.plan || hit.layer !== 'placed' || g.admin || !this.inWorld(sc) || !supportOn()) return false;
    const raw = sc.at('placed', x, y);
    if (!raw || !isSupport(parsePlaced(raw)[0])) return false;
    const k = `${x},${y},${sc.touches}`, M = this.holdsMemo;
    if (M.k !== k) { M.k = k; M.v = holdsRoof(sc, x, y); }
    return M.v;
  }

  // ---------- swapping ----------
  // The piece chosen in the place of the one in this tile, or null: { tile, from, pay, back (lists of materials), why }. The
  // old one's materials come back whole and the new one's are paid: only the difference changes hands
  swapFor(t) {
    const g = this.game, sc = this.scene;
    if (!t || this.erase || this.move || this.tool === 'paint' || !swappable(this.piece) || !this.inWorld(sc) || this.stroke === null) return null;
    const layer = layerOf(this.piece), raw = sc.at(layer, t[0], t[1]), from = raw && parsePlaced(raw)[0];   // (a roof for a roof: layer 'roof', §2.2)
    if (!from || !swaps(from, this.piece) || (this.stroke && this.stroke !== from)) return null;
    const pay = [], back = [];
    for (const m of new Set([...PIECES[from].cost, ...PIECES[this.piece].cost].map(c => c[0]))) {
      const of = id => PIECES[id].cost.find(c => c[0] === m)?.[1] || 0, n = of(this.piece) - of(from);
      if (n > 0) pay.push([m, n]); else if (n < 0) back.push([m, -n]);
    }
    const kind = PIECES[this.piece].kind, k = frameKind(this.piece), p = g.player;
    // (a doorway one stands in is not walled up; a door does not open onto a hole)
    const why = (kind === 'door' || kind === 'gate') && sc.holeBeside?.(t[0], t[1]) ? 'hole'
      : supportOn() && !g.admin && !frameOk(sc, t[0], t[1], this.piece) ? (k === 'gate' ? 'gate_frame' : k === 'window' ? 'window_frame' : 'frame')
        : layer === 'placed' && kind !== 'door' && p && Math.abs(p.x - t[0] - 0.5) < 0.8 && Math.abs(p.y - t[1] - 0.5) < 0.8 ? 'no_fit' : null;
    return { tile: t, from, pay, back, why, layer };
  }
  canPayNet(sw) { return this.game.admin || sw.pay.every(([m, n]) => this.have(m) >= n); }
  // With the mouse, the tile of a wall (a door, a fence…) that is under the cursor and can be swapped for the piece chosen:
  // the wall itself is aimed at, not the ground behind it. null: the ground's tile, as always
  swapTile(at) {
    const g = this.game, sc = this.scene;
    if (this.erase || this.move || this.tool === 'paint' || !swappable(this.piece) || !this.inWorld(sc) || this.stroke === null || !(at || g.mouse?.in)) return null;
    if (roofSwap(this.piece)) { const o = this.roofUnder(at); return o && swaps(o.placed, this.piece) ? o.tile : null; }   // (a roof chosen: the roof aimed at)
    const o = this.wallUnder(at);
    return o && swaps(o.placed, this.piece) ? o.tile : null;
  }
  // With the mouse (or at, a point of the screen), the wall, door, post or fence under it within reach: its object of the
  // chunk's content (o.tile, o.placed), or null. The nearest one is the one, whatever it is: it hides what is behind, and so
  // does a roof in front of it. Kept for the frame
  wallUnder(at) {
    const g = this.game, sc = this.scene, L = this.up * UP_H;
    if (!this.inWorld(sc) || !g.player || !(at || g.mouse?.in)) return null;
    const m = g.mouse, x = at ? at[0] : m.x, y = at ? at[1] : m.y, M = (this.swapMemo ||= {});
    if (M.frame === g.frameNo && M.v === this.pickV && M.sc === sc && M.x === x && M.y === y) return M.o;
    Object.assign(M, { frame: g.frameNo, v: this.pickV, sc, x, y, o: null });
    const ray = g.view3d.rayAt?.(x, y), p = g.player, view = g.view3d.world;
    if (!ray) return null;
    const hidden = (tx, ty, side) => !!view?.faded?.(tx, ty, side, this.up), cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK), R = REACH + 1;
    let near = Infinity, best = null;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const o of sc.contentFor(cx + dx, cy + dy).objects) {
      if (o.layer !== 'placed' || !o.placed || o.upper || Math.abs(o.x - p.x) > R || Math.abs(o.y - p.y) > R || !PIECES[o.placed] || !this.inReach(o.tile)) continue;
      const y0 = g.view3d.groundY(sc, o.x, o.y) + L, whole = rayHits(ray.o, ray.d, { ...aabb(o.x - 0.6, o.y - 0.6, o.x + 0.6, o.y + 0.6), y0: y0 - 0.5, y1: y0 + WALL_H + 0.5 });
      if (whole === null || whole >= near) continue;
      this.pieceBoxes(o, hidden, b => {
        const gy = g.view3d.groundY(sc, b.x, b.y) + L, t = rayHits(ray.o, ray.d, { ...b, y0: b.y0 + gy, y1: b.y1 + gy });
        if (t !== null && t < near) { near = t; best = o; }
      });
    }
    // (the nearest one is looked at whether it can be swapped or not: the same one again hides what is behind. And so does a roof)
    if (!best) return null;
    if (ray.d[1] < 0) {
      const t = (g.view3d.groundY(sc, best.x, best.y) + L + WALL_H - ray.o[1]) / ray.d[1], rx = Math.floor(ray.o[0] + ray.d[0] * t), rz = Math.floor(ray.o[2] + ray.d[2] * t);
      if (t > 0 && t < near && sc.roofAt(rx, rz) && !hidden(rx, rz, 'roof')) return null;
    }
    return (M.o = best);
  }
  // With the mouse (or at), the roof tile under it within reach (§2.2: a roof for a roof): its object (o.tile, o.placed), or
  // null. A box per roof tile, from the top of the walls to its slope there; one hidden from inside the house, not
  roofUnder(at) {
    const g = this.game, sc = this.scene, L = this.up * UP_H;
    if (!this.inWorld(sc) || !g.player || !(at || g.mouse?.in)) return null;
    const m = g.mouse, x = at ? at[0] : m.x, y = at ? at[1] : m.y, M = (this.roofMemo ||= {});
    if (M.frame === g.frameNo && M.v === this.pickV && M.sc === sc && M.x === x && M.y === y) return M.o;
    Object.assign(M, { frame: g.frameNo, v: this.pickV, sc, x, y, o: null });
    const ray = g.view3d.rayAt?.(x, y), p = g.player, view = g.view3d.world, memo = new Map();
    if (!ray) return null;
    const cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK), R = REACH + 1;
    let near = Infinity, best = null;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const o of sc.contentFor(cx + dx, cy + dy).objects) {
      if (o.layer !== 'roof' || !o.placed || o.upper || !o.tile || Math.abs(o.x - p.x) > R || Math.abs(o.y - p.y) > R || !this.inReach(o.tile)) continue;
      const [tx, ty] = o.tile;
      if (view?.faded?.(tx, ty, 'roof', this.up)) continue;
      const gy = g.view3d.groundY(sc, tx + 0.5, ty + 0.5) + L, top = WALL_H + ROOF.thick + ROOF.level * ((sc.roofGeometry?.(tx, ty, memo)?.h.c ?? 0) + 0.5);
      const t = rayHits(ray.o, ray.d, { ...aabb(tx, ty, tx + 1, ty + 1), y0: gy + WALL_H - 0.1, y1: gy + top });
      if (t !== null && t < near) { near = t; best = o; }
    }
    return (M.o = best);
  }
  doSwap(sw) {
    const g = this.game, sc = this.scene, [x, y] = sw.tile, id = this.piece, layer = sw.layer || 'placed', own = !!sc.ownAt(layer, x, y), key = `${layer}:${x},${y}`;
    if (this.lotNo(sw.tile) || (!own && this.lived(sw.tile))) return false;
    if (!g.admin && sw.pay.length && !this.spend(sw.pay)) { g.gather.float(tr('build.why.materials'), '#ffb0a0'); Audio.error(); return false; }
    if (!(layer === 'roof' ? sc.swapRoof(x, y, id) : sc.swapPiece(x, y, id))) return false;
    if (!g.admin) this.giveBack(sw.back);
    // (an old piece does not become new, with all its materials, by changing it twice)
    if (this.isRecent(key, sw.from)) this.recent.set(key, { id, t: this.recent.get(key).t }); else this.recent.delete(key);
    if (sc === g.world) { g.rep?.taken(layer, x, y, own); g.rep?.placed(layer, x, y); }
    this.pickV++;
    return true;
  }

  // ---------- painting (src/paint.js) ----------
  // With the mouse (or at), the wall, window or door to paint: as wallUnder. With neither (a key, no mouse), the piece in the
  // tile in front. Its object ({ tile, placed }) or null
  paintUnder(at) {
    const g = this.game, sc = this.scene;
    if (!this.inWorld(sc) || !g.player) return null;
    if (at || g.mouse?.in) return this.wallUnder(at);
    const t = this.cursor && performance.now() - this.cursorAt < 4000 ? this.cursor : [Math.floor(g.player.x + g.player.face.x), Math.floor(g.player.y + g.player.face.y)];
    const raw = sc.at('placed', t[0], t[1]), id = raw && parsePlaced(raw)[0];
    return id && PIECES[id] && this.inReach(t) ? { tile: t, placed: id } : null;
  }
  // What the brush would do to it: { ok, why, code, tile, id, cost }
  paintCheck(o) {
    const g = this.game, sc = this.scene, B = this.brush, no = code => ({ ok: false, code, why: tr('build.why.' + code) });
    if (!o || !B) return no('paint_what');
    const [x, y] = o.tile, id = o.placed, wall = paintable(id), trim = trimmable(id);
    if (!wall && !trim) return no('paint_what');
    if (!this.inReach(o.tile)) return no('far');
    const cost = g.admin || B.kind === 'none' ? [] : PAINT_COST;
    const shows = paintsAs(sc, x, y);   // (what would never be seen: a window drawn as its stone wall, a corner's shutters, a glass doorway)
    if (B.kind === 'wall') { if (!wall || shows === 'stone') return no('paint_wall'); if (sc.paintAt(x, y) === B.id) return no('paint_same'); }
    else if (B.kind === 'trim') { if (!trim || shows) return no('paint_trim'); if (sc.trimAt(x, y) === B.id) return no('paint_same'); }
    else if (sc.paintAt(x, y) === undefined && sc.trimAt(x, y) === undefined) return no('paint_bare');
    if (cost.length && !cost.every(([m, n]) => this.have(m) >= n)) return no('materials');
    return { ok: true, tile: o.tile, id, cost };
  }
  // A click (or a tap; dragging, each piece once) with the Paint tool
  paintStroke(at, drag) {
    const g = this.game, o = this.paintUnder(at);
    if (!o) { if (!drag) { g.gather.float(tr('build.why.paint_what'), '#ffb0a0'); Audio.error(); } return; }
    if (drag && this.painted === `${o.tile}`) return;
    this.painted = `${o.tile}`;
    const c = this.paintCheck(o);
    if (!c.ok) { if (!drag) { if (c.why) g.gather.float(c.why, '#ffb0a0'); Audio.error(); } return; }
    this.doPaint(c);
  }
  doPaint(c) {
    const g = this.game, sc = this.scene, B = this.brush, [x, y] = c.tile;
    if (this.lotNo(c.tile) || (!sc.ownAt('placed', x, y) && this.lived(c.tile))) return false;   // (somebody's house, the inn, the office, somebody else's plot: as doSwap)
    if (c.cost.length && !this.spend(c.cost)) { g.gather.float(tr('build.why.materials'), '#ffb0a0'); Audio.error(); return false; }
    if (B.kind === 'wall') sc.setPaint(x, y, B.id);
    else if (B.kind === 'trim') sc.setTrim(x, y, B.id);
    else { sc.setPaint(x, y, null); sc.setTrim(x, y, null); }   // (bare: free, and nothing comes back)
    Audio.place();
    g.skills?.gain('construccion', 1);
    return true;
  }
  paintHint() {
    const c = this.check(), B = this.brush;
    if (!c.ok) return c.why || '';
    const cost = c.cost.length ? ' · ' + matText(c.cost) : '';
    if (B.kind === 'none') return tr('build.hint.paint_bare');
    if (B.kind === 'wall') return tr('build.hint.paint_wall', { colour: tr('paint.wall.' + B.id) }) + cost;
    return tr(c.id === 'puerta' ? 'build.hint.paint_door' : 'build.hint.paint_shutters', { colour: tr('paint.trim.' + TRIM_IDS[B.id]) }) + cost;
  }
  giveBack(list) { const g = this.game, given = []; for (const [m, n] of list) { const left = g.inv.add(m, n); if (left) g.gather.throwOut(m, left); if (n > left) given.push([m, n - left]); } return given; }   // (→ what went into the backpack: live.js tookPlaced)
  // Did you put this piece here less than UNDO_MS ago?
  isRecent(key, id) {
    const r = this.recent.get(key);
    if (r && Date.now() - r.t >= UNDO_MS) { this.recent.delete(key); return false; }
    return !!r && r.id === id;
  }
  // What comes back of the piece in that layer and tile
  backOf(hit, id) { return hit.plan || !supportOn() || this.game.admin || this.isRecent(`${hit.layer}:${hit.tile}`, id) ? DEF(id).cost : salvage(DEF(id).cost); }
  // Something just put, for UNDO_MS (a watchtower: gather.js, place)
  justPut(id, t) { this.recent.set(`${layerOf(id)}:${t}`, { id, t: Date.now() }); }
  // Is it taken down only by holding? (a piece of the palette you have not just put. Furniture and stations come apart cleanly)
  // (nor a plan, but one already begun: what was hammered is lost)
  needsHold(hit, id) { return hit.plan ? !this.game.admin && (hit.plan.rec.w > 0 || !!hit.plan.rec.p) : watchtower(id) ? !this.game.admin && !this.isRecent(`${hit.layer}:${hit.tile}`, id) : supportOn() && !this.game.admin && !!PIECES[id] && !ITEMS[id] && !this.isRecent(`${hit.layer}:${hit.tile}`, id); }

  place(t = this.target(), drag = false, at = null) {
    if (!this.on) return;
    if (this.tool === 'paint') return this.paintStroke(at, drag);
    if (this.tool) return this.game.scene === this.game.world ? this.game.houseplans?.press(t, drag) : undefined;
    if (this.erase) return this.removeAt(t, drag, at);
    const held = this.heldItem();
    if (held) {   // (a piece of furniture or a station: gather places it, charging with paid())
      if (drag) return;
      const g = this.game, c = this.check(t);
      if (!c.ok && (c.code === 'materials' || c.code === 'station' || c.code === 'upstairs')) { g.gather.float(c.why, '#ffb0a0'); Audio.error(); return; }
      g.gather.place(held.id);
      return;
    }
    if (this.move) return this.lift(t, drag, at);
    if (!drag) this.stroke = undefined;
    const g = this.game;
    if (drag && g.plans?.holding) return;   // (hammering: the cursor picks the next one, plans.js)
    t = this.swapTile(at) || t;
    if (!t) return;
    if (drag && this.painted === `${t}`) return;
    this.painted = `${t}`;
    const c = this.check(t);
    if (!drag) this.stroke = c.swap ? c.swap.from : null;   // (dragging on swaps only the same as the first one, and painting new ones swaps nothing)
    if (!drag) this.drawing = c.plan || null;
    if (c.plan) {
      if (c.plan === 'hammer') { if (!drag) g.plans.hold(c.key); }
      else if (c.plan === this.drawing) g.plans.draw(c.key, this.piece);   // (a stroke that draws new ones changes none of the old, nor the other way round)
      return;
    }
    if (c.swap) { if (!this.doSwap(c.swap)) return; return this.placedFx(t); }
    if (!c.ok) { if (!drag) { if (c.why) g.gather.float(c.why, '#ffb0a0'); Audio.error(); } return; }
    if (!g.admin && !this.spend(PIECES[this.piece].cost)) { if (!drag) { g.gather.float(tr('build.why.materials'), '#ffb0a0'); Audio.error(); } return; }   // (counted now: the chests nearby may have changed, carry.js)
    const sc = this.scene;
    sc.place(t[0], t[1], this.piece);
    this.recent.set(`${layerOf(this.piece)}:${t}`, { id: this.piece, t: Date.now() });
    if (sc === g.world) g.rep?.placed(layerOf(this.piece), t[0], t[1]);   // (put back where you took it from: reputation.js)
    this.placedFx(t);
  }
  placedFx(t) {
    const g = this.game;
    g.gather.chips(t[0] + 0.5, t[1] + 0.5, 'wood', 6);
    Audio.place();
    g.skills?.gain('construccion', 1);
    g.stats?.add('piezas', 1);
  }

  // Move: pick up the furniture or the station aimed at (empty: as when removing them) to leave them elsewhere without
  // paying
  lift(t, drag = false, at = null) {
    if (drag) return;
    const g = this.game, c = this.check(t), hit = c.ok && this.eraseTarget(t, at), sc = this.sceneOf(hit);
    if (!hit) { if (c.why) g.gather.float(c.why, '#ffb0a0'); Audio.error(); return; }
    const id = parsePlaced(sc.at(hit.layer, hit.tile[0], hit.tile[1]))[0];
    if (this.unknown(id, !sc.ownAt || sc.ownAt(hit.layer, hit.tile[0], hit.tile[1]))) return;
    const signs = id === 'signpost' && sc === g.world ? g.places.roadside.arms(hit) : null;   // (what it says goes with it: gather.js)
    const owner = sc === g.world && hit.layer === 'placed' && (id === 'fuel_pump' || id === 'fuel_station') ? g.fuelPump?.ownerOf(hit.tile) : null;   // (and whose it is: fuelpump.js)
    if (!g.pickUp({ tile: hit.tile, layer: hit.layer, placed: id }, true, sc)) return;
    this.carry = signs ? { id, signs } : owner ? { id, owner } : { id };
    this.pickV++;
    g.gather.chips(hit.tile[0] + 0.5, hit.tile[1] + 0.5, 'wood', 4);
    this.onChange?.();
  }

  // On a tile, what would be removed, from top to bottom (for when nothing is aimed at): { tile, layer }. The tile is
  // where it is stored (a big bed or rug takes more)
  removableAt(t) {
    const sc = this.scene;
    if (!t || !sc.at) return null;
    if (!this.move && (!this.up || UPSTAIRS)) for (const layer of this.up ? ['roof', 'placed'] : ['roof', 'placed', 'floor']) { const e = this.planHit(planKey(layer, t[0], t[1], this.up)); if (e) return e; }   // (up: those drawn up there, plans.js)
    for (const layer of ['roof', 'hang', 'placed']) if (sc.at(layer, t[0], t[1])) return { tile: t, layer };
    const long = sc.anchorOf?.(t[0], t[1]);
    if (long) return { tile: long, layer: 'placed' };
    const rug = sc.rugAnchor?.(t[0], t[1]) || (sc.at('rug', t[0], t[1]) ? t : null);
    if (rug) return { tile: rug, layer: 'rug' };
    return sc.at('floor', t[0], t[1]) ? { tile: t, layer: 'floor' } : null;
  }
  removable(t) { return this.removableAt(t)?.layer || null; }
  // A plan as something to remove: { tile, layer, plan: its entry, o, box }, or null
  planHit(key) {
    const P = this.game.plans, e = P && (this.scene === this.game.world || (UPSTAIRS && this.up)) && (P.refresh(), P.byKey.get(key));
    return e ? { tile: e.tile, layer: e.layer, plan: e, o: { tile: e.tile, layer: e.layer, placed: e.id, plan: true }, box: P.boxOf(e) } : null;
  }
  // The boxes of a wall, a door, a post or a fence, to aim at it (those hidden from inside the house, not): add(box). false:
  // it is none of these
  pieceBoxes(o, hidden, add) {
    const sc = this.scene, [tx, ty] = o.tile, box = (x, y, hx, hy, y0, y1) => ({ ...aabb(x - hx, y - hy, x + hx, y + hy), y0, y1 });
    if (o.broken) add(box(o.x, o.y, 0.42, 0.42, 0, 0.6));   // (a broken fence: its stump and the rails on the ground, src/wreck.js)
    else if (o.fence) {
      const m = o.mask || 0, x0 = m & 2 ? -0.5 : -0.1, x1 = m & 1 ? 0.5 : 0.1, y0 = m & 8 ? -0.5 : -0.1, y1 = m & 4 ? 0.5 : 0.1;
      add(box(o.x + (x0 + x1) / 2, o.y + (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, 0.9));
    } else if (o.pipe) {   // (a pipe, low on the floor: pipes.js; its runs to the neighbours it joins, or the tile's middle)
      const m = o.mask || 0, x0 = m & 2 ? -0.5 : -0.15, x1 = m & 1 ? 0.5 : 0.15, y0 = m & 8 ? -0.5 : -0.15, y1 = m & 4 ? 0.5 : 0.15;
      add(box(o.x + (x0 + x1) / 2, o.y + (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, -0.05, 0.2));
    } else if (o.door) {
      const alongX = o.door === 'x', high = o.gate ? 1 : WALL_H;
      if (!o.gate && hidden(tx, ty, outward(sc, tx, ty, alongX))) return true;
      add(alongX ? box(tx + 0.5, ty + 0.5, 0.5, 0.14, 0, high) : box(tx + 0.5, ty + 0.5, 0.14, 0.5, 0, high));
    } else if (PIECES[o.placed]?.kind === 'wall') {
      // (the wall facing the camera, from inside, is not seen: what is behind is aimed at)
      const m = o.mask ?? 0, sides = [m & 3 || !(m & 12) ? outward(sc, tx, ty, true) : null, m & 12 ? outward(sc, tx, ty, false) : null].filter(Boolean);
      if (sides.every(side => hidden(tx, ty, side))) return true;
      for (const [x0, x1, y0, y1] of wallRuns(m)) add({ ...aabb(o.x + x0, o.y + y0, o.x + x1, o.y + y1), y0: 0, y1: WALL_H });
    } else if (o.post) { const r = PIECES[o.placed].r; add(box(o.x, o.y, r, r, 0, WALL_H)); }
    else return false;
    return true;
  }
  // Everything nearby that can be removed, each thing with the box it really takes up: { tile, layer, o, box }
  pickables() {
    const g = this.game, sc = this.scene, up = this.up, L = up * UP_H, p = g.player, view = g.view3d.world, out = [], memo = new Map();
    const box = (x, y, hx, hy, y0, y1) => ({ ...aabb(x - hx, y - hy, x + hx, y + hy), y0, y1 });
    // (up on an upper floor: what is built up there, one floor higher (its storey, world/scenes.js makeUpper), and the upper
    // floor's own tiles, which are the world's)
    const add = (o, b) => out.push({ tile: o.tile, layer: o.layer, o, box: L ? { ...b, y0: b.y0 + L, y1: b.y1 + L } : b });
    const hidden = (tx, ty, side) => !!view?.faded?.(tx, ty, side, up);
    const cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
    if (up) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const o of sc._below.contentFor(cx + dx, cy + dy).objects) {
      if (o.layer !== 'roof' || !isDeck(o.placed) || o.upper || o.fixed || Math.abs(o.x - p.x) > PICK_NEAR || Math.abs(o.y - p.y) > PICK_NEAR) continue;
      const [tx, ty] = o.tile;
      out.push({ tile: o.tile, layer: 'roof', o, ground: true, box: { ...aabb(tx, ty, tx + 1, ty + 1), y0: L - 0.2, y1: L } });
    }
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const c = sc.contentFor(cx + dx, cy + dy);
      for (const o of c.floors) if (Math.abs(o.x - p.x) < PICK_NEAR && Math.abs(o.y - p.y) < PICK_NEAR) add(o, box(o.tile[0] + 0.5, o.tile[1] + 0.5, 0.5, 0.5, -0.05, 0.05));
      for (const o of [...c.objects, ...c.flats]) {
        if ((!o.placed && !o.unknown) || !o.tile || !o.layer || o.upper || Math.abs(o.x - p.x) > PICK_NEAR || Math.abs(o.y - p.y) > PICK_NEAR) continue;
        const [tx, ty] = o.tile;
        // (what is from a newer version, with «?»: it is aimed at, to say that it is not removed)
        if (o.unknown) add(o, o.layer === 'hang' ? box(o.x, o.y, 0.45, 0.45, 0.9, 2) : o.layer === 'rug' ? { ...aabb(o.fx[0], o.fy[0], o.fx[1], o.fy[1]), y0: 0, y1: 0.08 } : { ...o.obb, y0: 0, y1: 0.75 });
        else if (o.layer === 'roof') {
          if (hidden(tx, ty, 'roof')) continue;   // (from inside it is not seen)
          add(o, box(tx + 0.5, ty + 0.5, 0.5, 0.5, WALL_H, WALL_H + ROOF.thick + ROOF.level * ((sc.roofGeometry?.(tx, ty, memo)?.h.c ?? 0) + 0.5)));
        } else if (o.layer === 'rug') add(o, { ...(o.obb || aabb(o.fx[0], o.fy[0], o.fx[1], o.fy[1])), y0: 0, y1: 0.08 });
        else if (o.layer === 'hang') add(o, box(o.x, o.y, 0.45, 0.45, 0.9, 2));
        else if (!this.pieceBoxes(o, hidden, b => add(o, b))) {
          let h = hull(solidsOf(o.model || o.placed));
          if (!isFinite(h[0])) h = [-0.45, 0, -0.45, 0.45, 0.1, 0.45];
          add(o, placeBoxes([h], o.x, o.y, o.yaw ?? yawOf(o.rot))[0]);
        }
      }
    }
    return out;
  }
  // The first thing the ray coming out of a point on the screen cuts (at; if not, the mouse): { tile, layer, o, box }, or
  // null. So what is seen there is removed: the roof from outside, the wall even if it has a roof on top, and what is
  // inside the house
  pick(at) {
    const g = this.game, sc = this.scene, m = g.mouse;
    if (!this.inWorld(sc) || !g.player || (!at && !m?.in)) return null;
    if (!at && m.pickFrame === g.frameNo && m.pickV === this.pickV) return m.pick;
    const ray = g.view3d.rayAt?.(at ? at[0] : m.x, at ? at[1] : m.y);
    let best = null, near = Infinity;
    if (ray) for (const c of this.pickables()) {
      const gy = g.view3d.groundY(sc, c.box.x, c.box.y), t = rayHits(ray.o, ray.d, { ...c.box, y0: c.box.y0 + gy, y1: c.box.y1 + gy });
      if (t !== null && t < near) { near = t; best = c; }
    }
    if (ray && !this.move && (!this.up || UPSTAIRS) && g.plans?.list.length) {
      const e = g.plans.pickAt(at ? at[0] : m.x, at ? at[1] : m.y, PLAN_REACH, false, near);
      if (e) best = this.planHit(e.key);
    }
    if (!at) { m.pick = best; m.pickFrame = g.frameNo; m.pickV = this.pickV; }
    return best;
  }
  // With a mouse (or touching the screen), what is aimed at; if there is nothing, nothing. Without aiming, what is on
  // that tile
  eraseTarget(t, at) {
    const g = this.game;
    return this.inWorld(this.scene) && (at || g.mouse?.in) ? this.pick(at) : this.removableAt(t);
  }
  remove(t = this.target()) { return this.removeAt(t); }
  // Removing: if it is something that came placed (from a village house or a hamlet), the same; it is noted that it is
  // gone. drag: when dragging, once per piece and only from the same layer as the first, so that a tremor does not take
  // away what is underneath.
  // A piece that needs holding starts here and ends in tick; moving on to another one starts again
  removeAt(t, drag = false, at = null) {
    if (this.tool === 'room') { this.game.houseplans?.roomCancel(true); return; }   // (right click: the room dragged, dropped)
    const g = this.game, hit = this.eraseTarget(t, at), sc = this.sceneOf(hit);
    if (!hit) { this.held = null; if (!drag) Audio.error(); return; }
    const { tile, layer } = hit, key = keyOf(hit), dl = (hit.plan ? 'plan:' : '') + layer;
    if (drag && (this.painted === key || this.held?.key === key || (this.dragLayer && this.dragLayer !== dl))) return;
    this.held = null;
    if (!this.reaches(hit)) { if (!drag) Audio.error(); return; }
    const raw = hit.plan ? hit.plan.id : sc.at(layer, tile[0], tile[1]);
    if (!raw) return;
    if (this.holds(hit)) { if (!drag) { g.gather.float(tr('build.why.holds_roof'), '#ffb0a0'); Audio.error(); } return; }
    const id = parsePlaced(raw)[0];
    this.dragLayer = dl;
    if (this.needsHold(hit, id) && (hit.plan || !this.unknown(id, !sc.ownAt || sc.ownAt(layer, tile[0], tile[1])))) {
      this.held = { key, tile, layer, id, o: hit.o || null, box: hit.box || null, ms: 0, last: performance.now(), at, ground: !!hit.ground };
      return;
    }
    this.painted = key;
    this.takeDown(hit);
  }
  // Letting go of the mouse (or of X, or leaving the mode): the drag is over, and what was being held stays
  release() {
    const h = this.held;
    this.painted = null; this.dragLayer = null; this.held = null; this.stroke = undefined; this.drawing = null;
    this.game.plans?.release();
    this.game.houseplans?.release();
    if (h) this.game.gather?.float(tr('build.hold_on'), '#fff3c0');
  }
  // Each frame: what is being taken down, holding. Aiming at something else (or out of reach) stops it
  tick() {
    const h = this.held, g = this.game;
    // (the architect's view, only where it may be: out of build mode, indoors, upstairs, seated, it comes down)
    if (CAM.arch && (!this.on || g.scene !== g.world || this.up || g.vehicles?.seat || g.mode !== 'play')) { if (!this.archCam(false)) CAM.arch = false; }
    if (!h) return;
    const m = g.mouse, hit = g.mode === 'play' && !g.busy && this.on ? this.eraseTarget(h.tile, m?.in ? [m.x, m.y] : h.at) : null;
    if (!hit || keyOf(hit) !== h.key || !this.reaches(hit)) { this.held = null; return; }
    const now = performance.now();
    h.ms += Math.min(FRAME_MS, now - h.last); h.last = now;   // (a long frame, with the key let go of waiting behind it, does not end a tap)
    if (h.ms < HOLD_S * 1000) return;
    this.held = null;
    this.painted = h.key;
    this.takeDown(hit);
  }
  // How much of the hold is done (0 to 1; -1: none)
  holdK() { return this.held ? Math.min(1, this.held.ms / (HOLD_S * 1000)) : -1; }
  takeDown(hit) {
    if (hit.plan) { if (this.game.plans.cancel(hit.plan.key)) { this.pickV++; Audio.chalk(); } return; }
    const g = this.game, sc = this.sceneOf(hit), { tile, layer } = hit, raw = sc.at(layer, tile[0], tile[1]);
    if (!raw) return;
    const [id, k] = parsePlaced(raw), own = !sc.ownAt || sc.ownAt(layer, tile[0], tile[1]), o = { tile, layer, placed: id, ...(layer === 'rug' ? { rug: rugRect(tile[0], tile[1], k) } : {}), ...(own ? {} : { fixed: true, build: true }) };
    if (this.unknown(id, own)) return;
    if (this.lotNo(tile) || (!own && this.lived(tile))) return;
    if (id === 'wheelbarrow' && g.barrow?.loaded(tile)) { g.gather.float(tr('barrow.empty_first'), '#ffb0a0'); Audio.error(); return; }   // (its stacks or its big things: barrow.js)
    if (id === 'cart' && (g.barrow?.loaded(tile) || g.cart?.hitched(tile))) { g.gather.float(tr(g.cart?.hitched(tile) ? 'cart.unhitch_first' : 'cart.empty_first'), '#ffb0a0'); Audio.error(); return; }   // (and the cart: cart.js)
    if (CHESTS[id] && sc.chestAt(...tile)?.some(Boolean)) { g.gather.float(tr('build.empty_first', { what: itemNoun(id) }), '#ffb0a0'); Audio.error(); return; }
    if (PIECES[id] && !ITEMS[id]) {
      const back = this.backOf(hit, id);
      if (sc.unplace(o) === false) { Audio.error(); return; }
      this.recent.delete(`${layer}:${tile}`);
      const given = this.giveBack(back);
      if (own && sc === g.world) g.live?.tookPlaced?.(layer, tile, given);   // (taken twice at once, or not let go: whoever runs the world says so, live.js notYours)
      if (!back.length) g.gather.float(tr(PIECES[id].cost.every(([m]) => m === 'fibra') ? 'build.salvage.none' : 'build.salvage.nothing'), '#d8c3a0');
      if (sc === g.world) g.rep?.taken(layer, tile[0], tile[1], own, id);   // (from a neighbor's house: the village notices, reputation.js; pickUp does it for the rest)
    } else if (!g.pickUp(o, false, sc)) return;
    if (watchtower(id)) this.recent.delete(`${layer}:${tile}`);
    this.pickV++;
    g.gather.chips(tile[0] + 0.5, tile[1] + 0.5, 'wood', 6);
    Audio.chop();
  }
  // A piece of a place where somebody lives is not taken apart, moved nor changed (explore.js): true, and it says so
  // The plot bought by somebody else (not you nor your couple) that this tile is on: its deed, or null (lots.js; creative, the
  // ops and a scene that is not the world: null). A house for sale (lothouses.js): the village's, { village: true }
  lotOf(tile) {
    const g = this.game, sc = this.scene;
    if (!tile || g.scene !== g.world || sc?.buildAnywhere || sc?.lotGate?.(tile[0], tile[1]) !== 'no') return null;
    return g.lots?.holderAt(tile[0], tile[1]) || null;
  }
  // …and if so, it is said and nothing is done there: built, taken down, moved, swapped or painted (true)
  lotNo(tile) {
    if (this.game.rentout?.lockedAt(tile)) { this.game.gather.float(this.game.rentout.why(), '#ffb0a0'); Audio.error(); return true; }   // (a house of yours let to somebody: rentout.js)
    const d = this.lotOf(tile);
    if (!d) return false;
    this.game.gather.float(this.game.lots.whyOf(d), '#ffb0a0'); Audio.error();
    return true;
  }
  lived(tile) {
    const g = this.game;
    if (!g.admin && g.scene === g.world && inTavern(tile[0] + 0.5, tile[1] + 0.5)) { g.gather.float(tr('inn.why.anselmo'), '#ffb0a0'); Audio.error(); return true; }   // (the inn, both floors: Anselmo's; world/inn.js)
    if (!g.admin && g.scene === g.world && g.law?.protects(tile)) { g.gather.float(tr('law.why.occupied'), '#ffb0a0'); Audio.error(); return true; }   // (the office, while somebody is in the cell)
    const who = !g.admin && g.scene === g.world && g.places?.livedAt?.(...tile);
    if (!who) return false;
    g.gather.float(tr(`place.${who}_no`), '#ffb0a0'); Audio.error();
    return true;
  }
  // What is from a newer version of the game (an id this one does not know) is neither removed nor moved: it would be lost
  // (see knownItem). own: whether it is the player's (the village's fixed things are placed by the game: it always knows
  // them)
  unknown(id, own = true) {
    if (!own || PIECES[id] || ITEMS[id]) return false;
    this.game.gather.float(tr('build.newer'), '#ffb0a0'); Audio.error();
    return true;
  }
  // The yellow outline of what is about to be removed
  pickHighlight() {
    if (!this.on || !(this.erase || (this.move && !this.carry))) return null;
    const hit = this.pick();
    return hit && this.reaches(hit) ? { kind: 'placed', o: hit.o, yaw: hit.o.yaw, box: hit.box } : null;
  }

  // What is about to be removed (or moved), by its name: { item, id, hit } (null: nothing there; { newer } a thing of a newer
  // version)
  aimedThing() {
    const hit = this.eraseTarget(this.target()), sc = this.sceneOf(hit), raw = hit && (hit.plan ? hit.plan.id : sc.at(hit.layer, hit.tile[0], hit.tile[1])), id = raw && parsePlaced(raw)[0], def = id && (PIECES[id] || ITEMS[id]);
    return def?.name ? { item: def, id, hit } : id ? { newer: true } : null;
  }
  eraseHint() {
    const a = this.aimedThing();
    if (a?.hit?.plan) return this.needsHold(a.hit, a.id) ? tr('build.hint.erase_begun', { item: a.item, back: matText(PIECES[a.id].cost) }) : tr('build.hint.erase', { item: a.item });
    if (a?.item && this.needsHold(a.hit, a.id)) { const back = this.backOf(a.hit, a.id); return back.length ? tr('build.hint.remove_hold', { item: a.item, back: matText(back) }) : tr('build.hint.remove_hold_none', { item: a.item }); }
    return a?.item ? tr('build.hint.remove', { item: a.item }) : a?.newer ? tr('build.hint.newer') : tr('build.hint.remove_any');
  }
  // Drawing a piece, or hammering the one drawn there
  planHint(c) {
    const P = this.game.plans, item = PIECES[this.piece], e = c.plan === 'hammer' && P.byKey.get(c.key);
    return e ? (P.inReach(e) ? P.label(e) : tr('build.why.far')) : tr('build.hint.plan', { item });
  }
  swapHint(sw) {
    const cost = this.game.admin ? '' : [matText(sw.pay, '+'), sw.back.length ? tr('build.swap_back', { back: matText(sw.back) }) : ''].filter(Boolean).join(' · ');
    return cost ? tr('build.hint.swap', { item: PIECES[this.piece], cost }) : tr('build.hint.swap_free', { item: PIECES[this.piece] });
  }
  // The row at the thing that is taken down holding (ui/prompts.js): { text, target, k } or null
  holdRow() {
    if (!this.on) return null;
    const h = this.held, hit = h || (this.erase ? this.pick() : null), sc = this.sceneOf(hit);
    if (!hit || !this.reaches(hit)) return null;
    const raw = hit.plan ? hit.plan.id : sc.at(hit.layer, hit.tile[0], hit.tile[1]), id = raw && parsePlaced(raw)[0];
    if (!id || !PIECES[id]?.name || !this.needsHold(hit, id) || (!h && this.holds(hit))) return null;
    const R = (this.row ||= { text: '', target: null, k: -1 });
    R.text = tr(hit.plan ? 'build.prompt.erase' : 'build.prompt.take_down', { item: PIECES[id] });
    R.target = hit.o && hit.box ? { kind: 'placed', o: hit.o, box: hit.box } : null;
    R.k = this.holdK();
    return R;
  }
  hint() {
    if (!this.on) return '';
    if (this.tool === 'paint') return this.paintHint();
    if (this.tool) return this.game.houseplans?.hint(this.game.mouseTile() || this.target()) || '';
    const held = this.heldItem();
    if (held) { const c = this.check(), item = DEF(held.id); return c.ok ? tr(this.carry ? 'build.hint.drop' : 'build.hint.place', { item }) : tr('build.hint.why', { why: c.why || tr('build.hint.no_fit') }); }
    if (this.move) { const c = this.check(this.target()), a = c.ok && this.aimedThing(); return c.ok ? (a?.item ? tr('build.hint.move', { item: a.item }) : a?.newer ? tr('build.hint.newer') : tr('build.hint.move_any')) : c.why || ''; }
    const c = this.check(this.target());
    return this.erase ? (c.ok ? this.eraseHint() : c.why || '') : c.ok ? (c.swap ? this.swapHint(c.swap) : c.plan ? this.planHint(c) : tr('build.hint.piece', { item: PIECES[this.piece] })) : c.why || '';
  }

}
// The Paint tool's brush of an id of the bar ('paint:wall:<id>', 'paint:trim:<i>', 'paint:none'), or null (?pintura=0: none)
function brushOf(ref) {
  if (!PAINT_ON || typeof ref !== 'string') return null;
  const [p, kind, v] = ref.split(':');
  if (p !== 'paint') return null;
  if (kind === 'none') return { kind, id: null, ref };
  if (kind === 'wall' && Object.hasOwn(WALL_PAINTS, v)) return { kind, id: v, ref };
  if (kind === 'trim' && /^\d$/.test(v || '') && +v < TRIM_IDS.length) return { kind, id: +v, ref };
  return null;
}
// (what is being removed: a plan and the piece under it are two things)
const keyOf = hit => `${hit.plan ? 'plan:' : ''}${hit.layer}:${hit.tile}`;
// (a roof over the water, a wall in it: it does not fit, whatever holds it)
const inWater = (sc, x, y) => !!sc.water?.(x + 0.5, y + 0.5);
