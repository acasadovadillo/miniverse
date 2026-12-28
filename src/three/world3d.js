// The outside world in 3D, in chunks of 16 tiles: what the game says is in each one
// (`Overworld.contentFor`) becomes meshes. Near the camera goes everything (nature, grass, what is
// built, furniture, stations, crops, places); further away, only the trees (impostors: impostor.js) and the
// rocks, without shadow, in big blocks, as far as the fog reaches. Between the near and the far there is no jump: a
// mask per chunk says where the near tree already is, and the two blend with complementary dithering. Each chunk
// is rebuilt only when what it holds changes. The roofs go by regions (the whole surface joined, even if it crosses chunks) and, with the player
// inside a house, the roof and the walls facing the camera are hidden (they still cast shadow).
import { poiModel } from '../world/tower.js';
import { WATER_Y } from './terrain.js';
import { boatModel } from './actors.js';
import { boatRig } from './boats3d.js';
import { loadModel, placeLoad } from './carry3d.js';
import { BULKY } from '../carry-items.js';
import * as THREE from 'three';
import { CHUNK, GRASS_REGROW } from '../world/gen.js';
import { UNDER, underCut } from '../world/undergrowth.js';
import { bellGable, bellMesh } from './chapel3d.js';
import * as village from '../world/village.js';
import { PIECES, isDeck } from '../pieces.js';
import { CAM, aimCenter, closeView } from '../camera.js';
import { GFX, viewRings, viewReach2 } from '../settings.js';
import { Builder } from './geo.js';
import { buildNatureChunk, buildNatureSteps, buildGround, buildFarNature, shake, WIND, setLean, GRASS, TUFT_LOD, TUFT_STEP, tuftLods, tuftBlades, DITHER, nearFadeSet, releaseFadeSet, fadeMeshes } from './nature3d.js';
import { ImpostorAtlas, buildFarImpostors, IMPOSTORS_ON, MASK, MASK_GLSL } from './impostor.js';
import { wrapIndex } from '../world/planet.js';
import { roofShape, roofPitch } from '../world/roof.js';
import { baseMaterials, wallTile, doorTile, doorLeaf, shutterLeaves, gateTile, gateLeaf, fenceTile, postTile, floorTile, roofRegion, paintKey, WALL_H, ROOF, FLOWER, upperTile, pipeTile } from './build3d.js';
import { UP_H, RAIL_H } from '../world/storey.js';
import { getModel, modelMat } from './models.js';
import { poolGround } from './glow.js';
import { yawOf } from '../art/stations.js';
// What glows in the models and, switched off, what it is drawn with
const TWINS = new Map();   // (key → the material that draws it worn: wear3d.js)
let BOAT = null;   // (the boat's model, for the moored ones)
// (the other kinds', boats.js: the same hull rigged, three/boats3d.js; their rigs left out of userData, so a clone does not
// copy them through JSON)
const BOATS = {}, boatOf = k => (!k ? (BOAT ||= boatModel()) : (BOATS[k] ||= (() => { const b = boatRig(boatModel(), k); delete b.userData.rigs; return b; })()));
const UNLIT = { shade: 'cloth', lamp: 'white', ember: 'soot', glow: 'soot', crystal: 'crystal' };
import { tintMats, tintOf, grainOf } from './tints.js';
import { wearKind, wearTwin, LOOK, WORN } from './wear3d.js';
import { AO_ON, bakeFoot, bakeCover } from './ao3d.js';
import { SURF_ON } from './surface3d.js';
import { Seabed } from './seabed3d.js';
import { TrapsView } from './traps3d.js';
import { Site3D } from './site3d.js';
import { Works3D } from './works3d.js';
import { FRUIT } from '../orchard.js';
import { weedYaw } from '../pests.js';
import { PAINT_ON, wallHex, trimIndex } from '../paint.js';
import { waterY, waterLift } from '../world/rivers.js';
// A tile's own paint (src/paint.js; ?pintura=0, none): its wall's outside as a hex, and the key of its leaf's or shutters'
// paint (with none of its own, the house's, by its region)
const wallPaint = (S, tx, ty) => (PAINT_ON ? wallHex(S.paintAt?.(tx, ty)) : null);
const trimKey = (S, tx, ty, region) => { const i = PAINT_ON ? trimIndex(S.trimAt?.(tx, ty)) : null; return i === null ? paintKey(region) : 'paint' + i; };
const paintOf = S => (x, y) => wallPaint(S, x, y);

const NEAR = 3;          // chunks around the camera's one with everything
const FLOWER_NEAR = 9;   // (m, as seen with a 30° view: the flowers' heads whole up to here)
const CALM_MS = 700;      // from the last thing built to the houses' shared materials (World3D.calm)
const NB = 2;            // nature and the ground cover go in blocks of NB × NB chunks (fewer meshes)
const GROUND_R = 3;      // chunks around with grass tufts (each chunk, its own mesh)
const COVER_R = 2;       // … with the ground cover (reeds, pebbles, mushrooms), per block
// Where the grass ends: gradually, in a circle around the camera's target. It always fits within the chunks
// with tufts (those of ring ≤ GROUND_R reach at least GROUND_R × CHUNK tiles on each axis), so, on crossing
// chunks, those coming in or going out are outside the circle: a chunk of grass is never seen appearing or leaving
const FADE = [GROUND_R * CHUNK - 10, GROUND_R * CHUNK - 1];
const VIEW = new THREE.Frustum(), VIEW_M = new THREE.Matrix4();   // (what the camera sees, to cull the tufts)
const SHADOW_R = 2;      // … whose nature casts shadow
const FAR_BLOCK = 4;     // chunks per side of a far block
const FAR_KINDS = new Set(['oak', 'fruit', 'pear', 'cherry', 'pine', 'snowPine', 'swampTree', 'cactus', 'palm', 'boulder', 'snowBoulder']);   // what is seen from afar
const FADE_MS = 600;     // how long a block of nature takes to blend with the far things, on arriving and on leaving
const NATURE = new Set(['oak', 'fruit', 'pear', 'cherry', 'pine', 'snowPine', 'swampTree', 'cactus', 'palm', 'boulder', 'rock', 'bush', 'deadBush', 'snowBoulder', 'margarita', 'diente_leon',
  'greatOak', 'greatChestnut', 'greatPine', 'tor', 'snowTor', 'stump']);   // (the great trees and the tors: nature3d.js)

// Which neighbours of a tilled tile are tilled too (1 +x, 2 -x, 4 +z, 8 -z), to join them into one field
// (models.js, tilled). With lv (the height of each tile), only those at the same height: a step between them stays
const tilledAt = (scene, x, y) => scene.delta(Math.floor(x / CHUNK), Math.floor(y / CHUNK))?.tilled?.[`${x},${y}`] !== undefined;
// What else a tilled tile shows besides its water (models.js tilled): m straw over it, r rich soil, p poor soil
const tilledMore = (d, k, farm) => { const s = (d?.mulch?.[k] !== undefined ? 'm' : '') + ['', 'r', 'p'][farm ? farm.soilTone(d, k) : 0]; return s && ':' + s; };
function tilledMask(scene, tx, ty, lift, lv) {
  let m = 0;
  for (const [bit, x, y] of [[1, tx + 1, ty], [2, tx - 1, ty], [4, tx, ty + 1], [8, tx, ty - 1]]) if (tilledAt(scene, x, y) && (!lv || lv(x, y) === lift)) m |= bit;
  return m;
}

// An object that stays where it is: its matrix, worked out now and never again (move it later, and it must be called again)
const still = o => { o.updateMatrix(); o.matrixAutoUpdate = false; };
export class World3D {
  constructor(view) {
    this.view = view;
    this.group = new THREE.Group();
    view.scene.add(this.group);
    // What moves inside the models (the waterwheel's wheel, a door leaf while it turns), apart: it is not
    // fixed for the shadow map (see sunshadow.js). Anything else animated in a model goes here or warns with stale()
    this.spin = new THREE.Group();
    view.scene.add(this.spin);
    this.chunks = new Map();       // "cx,cy" → the chunk's view
    this.nature = new Map();       // "bx,by" → block of nature (trees, rocks…) and grass
    this.far = new Map();          // "bx,by" → bloque lejano
    this.farPend = new Map();      // "bx,by" → a block being gathered: { sig, mode, j: the next row, objs } (updateFar)
    this.regions = new Map();      // key → roof region { key, tiles, box, roof, top }
    this.regionOf = new Map();     // "tx,ty" → key of its region
    this.regionsV = 0;             // (one more each time the regions change: the people's roof mask, peoplelight.js)
    this.doors = new Map();        // "tx,ty" → { leaf, amount }
    // (windows opened or closed in this session: their leaves apart, to swing, build3d.js shutterLeaves; "tx,ty" or "utx,ty")
    this.liveWin = new Set(); this.wins = new Map(); this.winStart = new Map();
    this.fadeMats = new Map();     // "region|side" → Map(material key → own material)
    this.fade = new Map();         // "region|side" or "region|roof" → current opacity
    this.villageGroup = null; this.villageRef = null;
    this.scene = null; this.season = -1;
    this.insideHouse = null;
    // The mask of what is near: per chunk, how much the near tree is already seen (0, nothing: the far one is seen; 255,
    // fully). It is read by the impostors and the simple far trees, which only step aside where the near one is already
    // built: no double trees nor gaps while the blocks are built. It is centred on the camera, MASK × MASK chunks: it
    // covers the far things with room to spare (settings.js viewRings blocks of FAR_BLOCK). impFar: how far the far things
    // are painted (the fog)
    this.maskData = new Uint8Array(MASK * MASK); this.maskNext = new Uint8Array(MASK * MASK); this.maskAt = [NaN, NaN];
    this.mask = new THREE.DataTexture(this.maskData, MASK, MASK, THREE.RedFormat);
    this.mask.minFilter = this.mask.magFilter = THREE.NearestFilter; this.mask.needsUpdate = true;
    this.maskU = { impMask: { value: this.mask }, impOrigin: { value: new THREE.Vector2() }, impFar: { value: 150 } };
    this.useImpostors = IMPOSTORS_ON;
    this.impostors = null;         // the atlas of the far trees (it is baked on the first frame: in the menu)
    this.farSigs = new Map();      // "bx,by" → signature of what was removed in the far block (it is checked again if any chunk changes)
    this.removedN = new WeakMap(); // a chunk's changes → [its version, how many things have been removed from it]
    this.behind = false;           // whether on the last frame something was left to do because of the time cap (see engine.js, whenReady)
    // (the far blocks go in their own group, so that under the water, where the murk hides them, they are hidden at once and
    // not updated; the seabed decor near the player, its own layer: seabed3d.js)
    this.farRoot = new THREE.Group(); this.farRoot.name = 'far';
    this.group.add(this.farRoot);
    // (what is built and what grows does not move: its place is worked out once, not every frame for over a thousand objects; see still.
    // Three passes on «work it all out again» from the scene down: not from here down)
    still(this.group); still(this.farRoot);
    this.group.updateMatrixWorld = function () { THREE.Object3D.prototype.updateMatrixWorld.call(this, false); };
    this.seabed = new Seabed(this);
    this.traps = new TrapsView(this);   // (the fish traps: traps3d.js)
    this.site = new Site3D(this);   // (what is drawn to be built, and its scaffolding: site3d.js)
    this.works = new Works3D(this);   // (the crew's sites, and the footprint of a house plan: works3d.js)
  }

  // ---------- every frame ----------
  // snap: a jump (everything at once, no blending). fill: covered (on entering or in a jump), ms per frame to do what is
  // missing, as in a jump but in batches (see engine.js, render); behind says whether anything is still left
  update(game, scene, target, dt, snap = false, fill = 0) {
    if (scene !== this.scene || scene.gen.here !== this.season) this.reset(scene);
    this.game = game;
    WIND.value = game.time; setLean(game);
    const ccx = Math.floor(target.x / CHUNK), ccy = Math.floor(target.z / CHUNK);
    this.at = [ccx, ccy];
    this.updateVillage(scene);
    // Near chunks: the new or changed ones, from nearest to furthest, with a time cap
    const want = [];
    for (let dy = -NEAR; dy <= NEAR; dy++) for (let dx = -NEAR; dx <= NEAR; dx++) want.push([ccx + dx, ccy + dy, Math.max(Math.abs(dx), Math.abs(dy))]);
    want.sort((a, b) => a[2] - b[2]);
    const keep = new Set(want.map(([x, y]) => `${x},${y}`));
    for (const [k, c] of this.chunks) if (!keep.has(k)) this.dropChunk(k, c);
    const t0 = performance.now(), budget = fill || (snap ? 1e9 : 7), instant = snap || fill > 0;
    this.behind = false;
    for (const [cx, cy, ring] of want) {
      const k = `${cx},${cy}`, cur = this.chunks.get(k), data = scene.contentFor(cx, cy);
      if (cur && !cur.force && cur.data !== data) { if (this.signature(scene, cx, cy, data) === cur.sig) { cur.data = data; this.roofsWorn(scene, cur, cx, cy); } }
      if (cur && !cur.force && cur.data === data) { this.setRing(scene, cur, ring); continue; }
      if (performance.now() - t0 > budget && cur) { this.behind = true; continue; }
      if (performance.now() - t0 > budget * 2) { this.behind = true; break; }
      // If its walls or roofs change, the houses it touched are worked out again
      const struct = structure(data);
      if (cur && cur.struct !== struct) for (const r of cur.regions) { const reg = this.regions.get(r); if (reg) this.invalidateRegion(reg); }
      if (cur) this.dropChunk(k, cur, true);
      const c = this.buildChunk(scene, cx, cy, data, ring);
      c.struct = struct;
      this.chunks.set(k, c);
      if (cur) { const now = c.wearRoof; c.wearRoof = cur.wearRoof; this.roofsWorn(scene, c, cx, cy, now, true); }
      // (a new one, at the edge of what is seen, waits for its shader programs if it brings any the graphics card does
      // not have yet; one that is rebuilt, does not: it would leave a gap where it was)
      if (!cur) this.view.gate?.(c.group, null, chunkBox(cx, cy));
    }
    // The houses left far away are forgotten (they are worked out again on coming back)
    const lo = (ccx - NEAR - 1) * CHUNK, hi = (ccx + NEAR + 2) * CHUNK, lz = (ccy - NEAR - 1) * CHUNK, hz = (ccy + NEAR + 2) * CHUNK;
    for (const r of [...this.regions.values()]) {
      const b = r.box;
      if (b.x1 >= lo && b.x0 <= hi && b.y1 >= lz && b.y0 <= hz) continue;
      this.dropRegion(r); this.regions.delete(r.key); this.regionsV++;
      for (const [x, y] of r.tiles) { const tk = uKey(r.up, x, y); if (this.regionOf.get(tk) === r.key) this.regionOf.delete(tk); }
      for (const k of [...this.fadeMats.keys()]) if (k.startsWith(r.key + '|')) { for (const m of this.fadeMats.get(k).values()) m.dispose(); this.fadeMats.delete(k); this.fade.delete(k); }
    }
    this.updateNature(scene, ccx, ccy, t0, budget, instant);
    this.updateFades(instant);
    this.updateMask(ccx, ccy);
    // (with the camera under the water, engine.js view.under: the fog ends some 20 m away, so the grass tufts, the far trees
    // and the impostors are hidden and not updated; the frame costs less under the water than above it)
    if (this.view.under) this.hideAbove();
    else {
      if (!this.farRoot.visible) this.farRoot.visible = true;
      this.updateGrass(target);
      this.updateFar(scene, ccx, ccy, t0, budget, instant);
      this.updateImpostors(scene, game, snap);
    }
    this.updateRegions(scene);
    // What is hit shakes
    for (const b of this.nature.values()) if (b.nat) for (const [key, o] of b.shakers) {
      const on = o.shakeUntil > game.time;
      // (the shadow does not shake: the shake is a few centimetres and repainting the fixed things every second frame
      // while it lasts, at each blow of the axe, would be costly. At the end it does, in case the fixed things were
      // repainted mid-shake)
      if (on || b.shaking?.has(key)) { shake(b.nat, key, on ? Math.sin(game.time * 90) * 0.04 : 0); if (on) (b.shaking ||= new Set()).add(key); else { b.shaking.delete(key); this.stale(false, [o.x - 4, o.y - 4, o.x + 4, o.y + 4]); } }
    }
    this.updateDoors(scene, dt);
    for (const c of this.chunks.values()) if (c.spin) for (const o of c.spin) o.rotation.x += o.userData.spin * dt;
    this.updateFade(game, scene, dt);
    // The windows light up at night; the lanterns and the lighthouse's lens, too (by day, off: before they glowed the same at
    // noon). They are materials of the whole world: inside the house, by day, only the lamp shades go up, which are only
    // put inside (the street lanterns would be seen lit around the house)
    const night = this.view.night, glow = night * 1.2, k = night, ks = Math.max(night, this.game?.indoors && !this.game.underGlass ? 0.6 : 0);
    for (const m of this.glassMats()) m.emissiveIntensity = glow;
    // (where everybody sleeps or nobody is, the windows are dark: routine3d.js)
    if (this.darkRegions?.size) for (const [fk, mats] of this.fadeMats) if (mats.has('glass') && this.darkRegions.has(fk.slice(0, fk.indexOf('|')))) mats.get('glass').emissiveIntensity = glow * 0.04;
    if (k !== this.lampK) { this.lampK = k; modelMat('lamp').emissiveIntensity = 0.25 + 1.5 * k; modelMat('lens').emissiveIntensity = 0.5 + 1.5 * k; }
    if (ks !== this.shadeK) { this.shadeK = ks; modelMat('shade').emissiveIntensity = 0.15 + 0.6 * ks; }
    this.seabed.frame(game, game.time);
    this.traps.frame(game, game.time);
    this.site.frame(game, scene);
    this.works.frame(game, scene);
  }
  // Under the water: what is above it and far away, hidden (updateGrass shows the tufts again when the camera comes up)
  hideAbove() {
    this.farRoot.visible = false;
    for (const b of this.nature.values()) for (const pc of b.tufts.values()) for (const q of pc.parts) q.im.visible = false;
  }
  // Something that casts shadow and does not move has changed: the shadow map repaints the fixed things (now: on this
  // frame; if not, when its turn comes, no more than one in two)
  // (box: [x0, z0, x1, z1] of what changed, if known)
  stale(now = false, box = null) { this.view.shadows?.stale(now, box); }
  // The roofs of a chunk have worn, or been repaired (wear.js), or (walls) the walls their gables stand on: only they are made again
  roofsWorn(scene, c, cx, cy, now = scene.wear?.sig(cx, cy).roof || '', walls = false) {
    const all = c.wearRoof !== now;
    if (!scene.wear || (!all && !walls)) return;
    c.wearRoof = now;
    for (const key of c.regions) {
      const r = this.regions.get(key);
      if (r && !r.dirty && (all || r.roof?.userData.gables?.some(([x, y, stage]) => scene.storey(r.up).wearAt('placed', x, y) !== stage))) { this.dropRegion(r); r.dirty = true; }   // (up: a roof up on an upper floor, on the walls up there)
    }
  }
  reset(scene) {
    this.stale(true);
    for (const [k, c] of this.chunks) this.dropChunk(k, c);
    for (const b of this.nature.values()) this.dropNature(b);
    this.nature.clear();
    for (const g of this.far.values()) this.dropFar(g);
    this.far.clear(); this.farPend.clear();
    for (const r of this.regions.values()) this.dropRegion(r);
    this.regions.clear(); this.regionOf.clear(); this.regionsV++;
    this.scene = scene; this.season = scene.gen.here;
    if (this.villageGroup) this.group.remove(this.villageGroup);
    for (const o of this.villageLights?.spin || []) this.spin.remove(o);
    this.villageGroup = null; this.villageRef = null; this.villageLights = null;
    // (the first thing assembled afterwards, on changing season or world, appears at once: behind there is nothing to
    // blend with, since the far things are being rebuilt too, and its shadow would come out whole while it is still
    // dithered)
    this.freshNature = true;
    this.seabed.clear(); this.traps.clear(); this.site.clear();
  }

  // Make the chunk of a tile again (a log has stopped there: loosebig3d.js)
  redo([tx, ty]) { const cx = wrapIndex(Math.floor(tx / CHUNK), CHUNK), cy = Math.floor(ty / CHUNK); for (const c of this.chunks.values()) if (c.cy === cy && wrapIndex(c.cx, CHUNK) === cx) c.force = true; }
  // The house one is in (the stable), without a roof; its chunk is rebuilt on entering and on leaving
  showInside(o) {
    const key = o?.key || null;
    if (key === (this.insideKey ?? null)) return;
    for (const t of [this.insideTile, o?.tile]) { const c = t && this.chunks.get(`${Math.floor(t[0] / CHUNK)},${Math.floor(t[1] / CHUNK)}`); if (c) c.force = true; }
    this.insideKey = key; this.insideTile = o?.tile || null;
  }
  // Is what is on this side of the house hidden now? (the walls facing the camera and the roof, from inside)
  faded(tx, ty, side, up = 0) { const r = this.regionOf.get(uKey(up, tx, ty)); return !!r && (this.fade.get(`${r}|${side}`) ?? 1) < 0.5; }
  // A chunk's signature: if it does not change, there is no need to rebuild it (the game rebuilds its data every few
  // seconds)
  signature(scene, cx, cy, data) {
    const farm = this.farm(scene), d = scene.delta(cx, cy);
    let s = '';
    for (const o of data.objects) s += o.key + (o.decor || '') + (o.poi ? `${o.poi.kind}${o.x},${o.y},${o.poi.z || 0}` : '') + (o.crop && farm ? ':' + farm.model(o.crop) : '') + (o.open ? '!' : '') + (o.placed ? o.placed + (o.rot || 0) : '') + (o.model ? ':' + o.model : '') + (o.off ? '~' : '') + (o.tuck ? '^' : '') + (o.mask !== undefined ? `m${o.mask}` : '') + (o.door ? `d${o.door}` : '') + (o.free ? `@${o.x.toFixed(2)},${o.y.toFixed(2)},${o.yaw.toFixed(2)}` : '') + (o.window && scene.doorClosed(...o.tile) ? '#' : '') + ',';   // (~: off; #: window closed)
    for (const o of data.flats) s += o.key + (o.model || o.placed || '') + (o.rot || 0) + (o.free ? `@${o.x.toFixed(2)},${o.y.toFixed(2)},${o.yaw.toFixed(2)}` : '') + ',';
    for (const o of data.floors) s += o.key + ',';
    for (const t of data.tilled) { const k = `${t[0]},${t[1]}`; s += k + (farm ? farm.soilLook(d, k) : 0) + (d?.mulch?.[k] !== undefined ? 'm' : '') + (farm ? farm.soilTone(d, k) : 0) + (farm?.weedy(d, k) ? farm.weedModel(d, k) : '') + (farm && d?.cover?.[k] ? farm.bellModel(d, k) : '') + tilledMask(scene, t[0], t[1]) + ';'; }   // (with its neighbours: one tilled next door, in another chunk too, joins it)
    // (its walls' paint and its doors' and shutters' trim, also up on an upper floor: src/paint.js)
    if (d) for (const f in d) if ((f.endsWith('paint') || f.endsWith('trim')) && d[f]) s += f + JSON.stringify(d[f]);
    // (a door on the chunk's edge frames its doorway in the paint of the wall beside it, which may be the next chunk's)
    if (scene.paintAt) for (const o of data.objects) if (o.placed && o.layer === 'placed' && PIECES[o.placed]?.kind === 'door') { const [x, y] = o.tile; s += `d${scene.paintAt(x + 1, y) || ''}${scene.paintAt(x - 1, y) || ''}${scene.paintAt(x, y + 1) || ''}${scene.paintAt(x, y - 1) || ''}`; }
    const W = scene.wear?.sig(cx, cy);   // (how worn what is built in it is: wear.js)
    return W?.all ? `${s}w${W.all}` : s;
  }

  // The vegetable garden (only in the game: the menu's world has none)
  farm(scene) { return this.game?.world === scene ? this.game.farm : null; }

  // ---------- one chunk ----------
  buildChunk(scene, cx, cy, data, ring) {
    const group = new THREE.Group(), view = this.view, gy = (x, y) => view.groundY(scene, x, y);
    const c = { group, data, ring, sig: this.signature(scene, cx, cy, data), lights: [], flames: [], smoke: [], doors: [], wearRoof: scene.wear?.sig(cx, cy).roof || '', regions: new Set(), windows: [], swings: [], cx, cy };
    // What is built and placed, gathered by material (and what belongs to each wall of each house, apart)
    const sinks = new Map(), extras = { blooms: [], leaves: [] };
    // The height of each tile (what is built goes to its own: see scenes.js, levelAt): what is painted while LIFT has a
    // value is raised by that (each builder notes from which vertex each height goes, and it is applied at the end)
    let LIFT = 0, WEAR = 0;   // (WEAR: how worn what is being added is, wear3d.js)
    const lv = (tx, ty) => scene.levelAt?.(tx + 0.5, ty + 0.5, true) || 0;
    // (what can be painted per vertex goes to a shared material, with its colour)
    const emitFor = region => (key, side) => {
      const tint = tintOf(key), bucket = tint ? tint[0] : key, k = `${region && side && side !== 'free' && side !== 'floor' ? region + '|' + side : ''}#${bucket}`;
      let b = sinks.get(k);
      if (!b) { sinks.set(k, (b = new Builder())); b.grain = grainOf(bucket); }
      if (b.liftNow !== LIFT) { (b.marks ||= []).push([b.pos.length, LIFT]); b.liftNow = LIFT; }
      return b.tint(tint ? tint[1] : null).wear(WEAR && wearKind(bucket) !== undefined ? WEAR : 0);
    };
    const worn = (layer, tx, ty) => (scene.wearAt ? LOOK[scene.wearAt(layer, tx, ty)] : 0);
    const plain = emitFor('');
    const struct = new Map();   // (the tiles with building pieces, for their foundation: 'full' or 'post')
    for (const o of data.floors) { LIFT = lv(...o.tile); WEAR = worn('floor', ...o.tile) * (scene.roofAt?.(...o.tile) ? 0.5 : 1); struct.set(`${o.tile[0]},${o.tile[1]}`, 'full'); floorTile(scene, o.tile[0], o.tile[1], o.placed, plain); }
    WEAR = 0;
    for (const t of data.tilled) {
      const k = `${t[0]},${t[1]}`, dl = scene.delta(cx, cy), fm = this.farm(scene);
      LIFT = lv(t[0], t[1]);
      if (fm?.weedy(dl, k)) this.placeModel(fm.weedModel(dl, k), t[0] + 0.5, t[1] + 0.5, weedYaw(t[0], t[1]), plain, c, group, false, LIFT);
      if (fm && dl?.cover?.[k]) this.placeModel(fm.bellModel(dl, k), t[0] + 0.5, t[1] + 0.5, 0, plain, c, group, false, LIFT);
      this.placeModel(`tilled:${fm ? fm.soilLook(dl, k) : 0}:${tilledMask(scene, t[0], t[1], LIFT, lv)}${tilledMore(dl, k, fm)}`, t[0] + 0.5, t[1] + 0.5, 0, plain, c, group, false, LIFT);
    }
    // (what is built up on an upper floor: the same, through the storey's scene (world/scenes.js, makeUpper), one floor higher,
    // in its own roof's region or, with none over it, fading with the upper floor under it ('top') when one is inside below)
    const upEmit = E => (key, side) => E(key, side && side !== 'free' && side !== 'floor' ? side : 'up');
    for (const o of data.objects.concat(data.flats)) {
      if (o.upper) { this.upperObject(scene, o, c, group, lv(...o.tile) + o.upper * UP_H, emitFor, upEmit, l => (LIFT = l), v => (WEAR = v)); continue; }
      LIFT = o.decor ? o.z || 0 : o.flatY ? (o.deck ? waterLift(o.deck.x, o.deck.y) : 0) : o.poi ? o.poi.z || 0 : o.treasure ? (o.treasure.z || 0) + (o.up || 0) : o.tile ? lv(...o.tile) : lv(Math.floor(o.x), Math.floor(o.y));
      if (o.layer === 'placed' && this.game?.loosebig?.hides(o.key)) continue;   // (still on its way there: three/loosebig3d.js draws it)
      if (o.placed && (o.layer === 'placed' || o.layer === 'hang' || o.layer === 'rug')) {
        const [tx, ty] = o.tile, piece = PIECES[o.placed], region = this.regionAt(scene, tx, ty);
        if (region) c.regions.add(region);
        WEAR = piece ? worn('placed', tx, ty) : 0;
        if (piece && piece.kind !== 'pipe') { const tk = `${tx},${ty}`; if (struct.get(tk) !== 'full') struct.set(tk, piece.kind === 'fence' || piece.kind === 'gate' || piece.kind === 'post' ? 'post' : 'full'); }
        if (piece?.kind === 'wall') { const ex = { blooms: [], leaves: [], paint: trimKey(scene, tx, ty, region), wall: wallPaint(scene, tx, ty), lift: LIFT, windows: c.windows, liveWin: this.liveWin.has(`${tx},${ty}`), swings: [] }; wallTile(scene, tx, ty, o.placed, emitFor(region), ex); this.flowers(ex, region, group); for (const w of ex.swings) { w.region = region; c.swings.push(w); } }
        else if (piece?.kind === 'door') { const ex = { blooms: [], leaves: [], paintOf: paintOf(scene) }; const d = doorTile(scene, tx, ty, emitFor(region), ex); if (d.open) { WEAR = 0; continue; } d.region = region; d.lift = LIFT; d.wear = WEAR; c.doors.push(d); if (piece.bell) (c.bells ||= []).push({ ...bellGable(scene, tx, ty, d, emitFor(region)), lift: LIFT, key: `${tx},${ty}` }); }
        else if (piece?.kind === 'gate') { const d = gateTile(scene, tx, ty, plain); d.lift = LIFT; d.wear = WEAR; c.doors.push(d); }
        else if (piece?.kind === 'post') postTile(scene, tx, ty, o.placed, plain, region ? Math.max(-1.6, this.regionLift(scene, region) - LIFT) : 0);
        else if (piece?.kind === 'fence') fenceTile(scene, tx, ty, o.placed, plain);
        else if (piece?.kind === 'pipe') pipeTile(scene, tx, ty, plain);   // (a water pipe: pipes.js)
        else { WEAR = 0; this.placeModel(o.key === this.insideKey ? `${o.placed === 'carport' ? o.model : o.placed}:in` : o.model || o.placed, o.x, o.y, o.yaw ?? yawOf(o.rot), plain, c, group, o.off, LIFT); }
        WEAR = 0;
      } else if (o.unknown) this.placeModel(o.model || 'unknown', o.x, o.y, o.yaw ?? yawOf(o.rot), plain, c, group, false, LIFT);   // (from a newer version: the box, or the plank of the pictures and the rugs, with «?»)
      else if (o.heap) this.placeModel(o.model, o.x, o.y, o.yaw || 0, plain, c, group, false, LIFT);
      else if (o.crop && this.farm(scene)) this.placeModel(this.farm(scene).model(o.crop), o.x, o.y, 0, plain, c, group, false, LIFT);
      else if (o.boat) {   // (una barca amarrada; with a big thing in its bow, inside its clone: the outline takes it too)
        const b = boatOf(o.kind).clone(true); b.position.set(o.x, (scene.boatLv?.(o.x, o.y) ?? waterY(o.x, o.y)) - 0.12, o.y); b.rotation.y = o.yaw;   // (on a dell's pond, at its level: ponds3d.js keeps it there)
        if (o.load && BULKY[o.load]) { const l = loadModel(o.load, 'bow'); placeLoad(l, o.load, 'bow'); b.add(l); }
        b.traverse(q => { if (q.isMesh) { q.castShadow = true; q.receiveShadow = true; } }); group.add(b); (c.boats ||= new Map()).set(o.key, b);
      }
      else if (o.decor) this.placeModel(o.decor, o.x, o.y, o.yaw || 0, plain, c, group, false, LIFT);   // (what a place has: explore.js)
      else if (o.poi) this.placeModel(poiModel(o.poi), o.poi.x, o.poi.y, o.poi.yaw || 0, plain, c, group, false, LIFT);
      else if (o.treasure) this.placeModel(`treasure:${o.open ? 1 : 0}`, o.x, o.y, o.yaw || 0, plain, c, group, false, LIFT);
      else if (o.roof && o.layer === 'roof') { const r = this.regionAt(scene, o.tile[0], o.tile[1]); if (r) c.regions.add(r); if (isDeck(o.placed)) upperTile(o.tile[0], o.tile[1], o.mask, emitFor(r), o.placed); }   // (an upper floor: drawn by tiles, world/storey.js)
    }
    // (the ground under each pool of light, with its slope, when assembling the chunk: if the ground changes, it is rebuilt with
    // it. See glow.js)
    for (const w of c.windows) poolGround(w, w.p[0] + w.n[0] * 1.0, w.p[2] + w.n[1] * 1.0, gy);
    for (const l of c.lights) if (l.pool) poolGround(l, l.x, l.z, gy);
    // The foundations: under each raised building piece, stone down to the ground (the floors and the walls, the whole
    // tile; the fences, a footing under each post)
    LIFT = 0;
    if (scene.levelAt) for (const [tk, kind] of struct) {
      const [tx, ty] = tk.split(',').map(Number), L = lv(tx, ty);
      if (L <= 0.02) continue;
      const g0 = Math.min(...[[tx, ty], [tx + 1, ty], [tx, ty + 1], [tx + 1, ty + 1]].map(([x, y]) => view.terrain.heightAt(x, y))) - 0.25;   // (the real ground, without what is built)
      if (L - g0 < 0.28) continue;
      const B = plain('stone');
      if (kind === 'post') B.box(tx + 0.36, g0, ty + 0.36, tx + 0.64, L, ty + 0.64, { s: 0.6 }); else B.box(tx, g0, ty, tx + 1, L, ty + 1, { s: 0.6 });
    }
    this.flowers(extras, '', group);
    const roofed = SURF_ON && scene.roofAt ? (x, y) => !!scene.roofAt(x, y) : null;   // (what the rain does not reach: surface3d.js)
    for (const [k, B] of sinks) {
      if (B.empty) continue;
      if (AO_ON) bakeFoot(k.slice(k.indexOf('#') + 1), B, roofed);   // (baked occlusion, its height over its own floor first: ao3d.js)
      if (B.marks) for (let m = 0; m < B.marks.length; m++) {   // (each tile, at its height)
        const [from, lift] = B.marks[m], to = m + 1 < B.marks.length ? B.marks[m + 1][0] : B.pos.length;
        if (lift) for (let i = from + 1; i < to; i += 3) B.pos[i] += lift;
      }
    }
    if (AO_ON) bakeCover(sinks.values());
    for (const [k, B] of sinks) {
      if (B.empty) continue;
      const [fadeKey, key] = k.split('#'), mk = B.wr ? key + WORN : key, m = fadeKey ? this.fadeMat(fadeKey, mk) : this.mat(mk), mesh = B.mesh(m);
      mesh.castShadow = key !== 'glass' && key !== 'pane'; mesh.receiveShadow = key !== 'pane';
      if (fadeKey) mesh.userData.fade = fadeKey;
      mesh.userData.own = true;
      group.add(mesh);
    }
    // (the bells, apart: they swing, see routine3d.js)
    for (const b of c.bells || []) { b.mesh = bellMesh(b.X); b.mesh.position.set(b.x, b.y + b.lift, b.z); group.add(b.mesh); }
    // Doors: the leaf is animated apart (and fades with its wall)
    for (const d of c.doors) {
      const k = uKey(d.up, ...d.tile), fk = d.region && d.side !== 'free' ? `${d.region}|${d.up && upsOf(d.region) < d.up ? 'top' : d.side}` : '';
      const M = k0 => { const key = d.wear && wearKind(k0) !== undefined ? k0 + WORN : k0; return fk ? this.fadeMat(fk, key) : this.mat(key); }, paint = trimKey(d.up ? scene.storey(d.up) : scene, d.tile[0], d.tile[1], d.region);
      const leaf = d.gate ? gateLeaf(d, { fence: this.mat(d.wear ? 'fence' + WORN : 'fence') }) : d.glass ? doorLeaf(d, { pane: this.mat('pane'), iron: this.mat('paneIron'), kerb: baseMaterials().timber }) : doorLeaf(d, { door: M('door'), frame: M('frame'), paint: M(paint), iron: M('iron'), brass: this.mat('brass') });
      if (d.lift) leaf.position.y += d.lift;   // (at its tile's height)
      leaf.traverse(o => { if (o.isMesh && !o.userData.glass) { o.castShadow = true; o.receiveShadow = true; } });
      const prev = this.doors.get(k);
      const amount = prev ? prev.amount : (d.up ? scene.storey(d.up) : scene).doorClosed(...d.tile) ? 0 : 1;
      leaf.userData.setAngle(amount);
      group.add(leaf);
      this.doors.set(k, { leaf, amount, tile: d.tile, group, swing: d.swing || 1, up: d.up || 0 });
    }
    // Windows that turn: their leaves apart, from where they were (winStart: just before the click that toggled it)
    for (const w of c.swings) {
      const k = uKey(w.up, ...w.tile), fk = w.region && w.side !== 'free' ? `${w.region}|${w.up && upsOf(w.region) < w.up ? 'top' : w.side}` : '';
      const g = shutterLeaves(w, key => (fk ? this.fadeMat(fk, key) : this.mat(key)));
      const amount = this.wins.get(k)?.amount ?? this.winStart.get(k) ?? ((w.up ? scene.storey(w.up) : scene).doorClosed(...w.tile) ? 0 : 1);
      this.winStart.delete(k);
      g.userData.setAngle(amount);
      group.add(g);
      this.wins.set(k, { g, amount, tile: w.tile, up: w.up });
    }
    still(group);
    for (const o of group.children) if (o.userData.own || (o.isInstancedMesh && !o.children.length)) still(o);   // (the rest may move: doors, shutters, bells, models)
    this.group.add(group);
    this.calmDue = performance.now() + CALM_MS;
    this.stale(false, chunkBox(cx, cy));
    return c;
  }
  dropChunk(k, c, rebuilding = false) {
    this.group.remove(c.group);
    for (const o of c.spin || []) this.spin.remove(o);
    this.stale(false, chunkBox(c.cx, c.cy));
    c.group.traverse(o => { if (o.userData.own) o.geometry.dispose(); });
    for (const d of c.doors) {
      const dk = uKey(d.up, ...d.tile), e = this.doors.get(dk);
      if (e?.leaf.parent === this.spin) this.spin.remove(e.leaf);   // (half open: it was apart, see updateDoors)
      if (!rebuilding) this.doors.delete(dk);
    }
    if (!rebuilding) for (const w of c.swings) { const wk = uKey(w.up, ...w.tile); this.wins.delete(wk); this.liveWin.delete(wk); }
    if (!rebuilding) this.chunks.delete(k);
  }
  setRing(scene, c, ring) { c.ring = ring; }

  // ---------- nature and grass, in blocks of NB × NB chunks ----------
  updateNature(scene, ccx, ccy, t0, budget, instant = false) {   // (instant: at once, in a jump or covered)
    const keep = new Set(), gy = (x, y) => this.view.groundY(scene, x, y), now = performance.now();
    for (let by = Math.floor((ccy - NEAR) / NB); by <= Math.floor((ccy + NEAR) / NB); by++) for (let bx = Math.floor((ccx - NEAR) / NB); bx <= Math.floor((ccx + NEAR) / NB); bx++) {
      const k = `${bx},${by}`, datas = [];
      keep.add(k);
      let ring = Infinity;
      const rings = [];   // (the ring of each chunk: the tufts go per chunk)
      for (let j = 0; j < NB; j++) for (let i = 0; i < NB; i++) { const cx = bx * NB + i, cy = by * NB + j, r = Math.max(Math.abs(cx - ccx), Math.abs(cy - ccy)); datas.push([cx, cy, scene.contentFor(cx, cy)]); rings.push(r); ring = Math.min(ring, r); }
      let b = this.nature.get(k);
      // (if it was leaving, it comes back: it blends back from where it was)
      if (b && b.leaving != null) { b.born = now - b.fadeNow * FADE_MS; b.leaving = null; }
      // (it is also checked again when the ground has changed shape: see padStamp)
      const T = this.view.terrain, padV = T?.padV ?? 0, same = b && b.padV === padV && b.datas.every((d, i) => d[2] === datas[i][2]);
      if (!same || !b) {
        if (b && performance.now() - t0 > budget) { this.behind = true; this.natureRing(scene, b, ring, rings); continue; }
        if (!b && performance.now() - t0 > budget * 2) { this.behind = true; continue; }
        // What there is: the nature (what the world generates and what is planted) and, for the grass, everything else
        const nat = [], shakers = new Map();
        for (const [, , d] of datas) for (const o of d.objects) {
          if (NATURE.has(o.kind) && !o.poi) { nat.push(o); shakers.set(o.key, o); }
          else if (o.wild) nat.push(o.nat ||= { kind: o.wild, x: o.x, y: o.y, k: o.k, key: o.key, snow: o.snow });   // (a great tree, a tor: explore.js; nobody cuts them)
          else if (o.sapling) nat.push({ kind: 'sapling', tree: o.sapling, x: o.x, y: o.y, key: o.key });
        }
        // (the levelling, the one the ground has now: if something from before is removed, the ground rises again when its
        // mesh is rebuilt, which may be half a second later, and what is on top is rebuilt then; see padStamp)
        const pad = (x0, y0, n) => (T?.padStamp && scene.padSig ? T.padStamp(x0 * CHUNK, y0 * CHUNK, (x0 + n) * CHUNK, (y0 + n) * CHUNK) : '');
        const natSig = nat.map(o => o.key + (o.bare ? '-' : '') + (o.look || '') + (o.age !== undefined ? o.age.toFixed(2) : '')).join(',') + '|' + pad(bx * NB, by * NB, NB);
        // (the grass signatures, per chunk: what is in it, the levelling of its ground and its occupied tiles, mown ones
        // included, even if what occupies them is from another chunk; the cover's, without what is mown)
        const occ = occupied(scene, datas, this.today()), sigs = datas.map(([cx, cy, d]) => this.signature(scene, cx, cy, d) + '|p' + pad(cx, cy, 1)), coverSig = sigs.join('|') + (UNDER ? '|u' + datas.map(([cx, cy]) => underCut(scene.gen, cx, cy, occ.stub)).join('') : '');   // (and the plants of the undergrowth that are mown)
        const oh = occHashes(occ, datas);
        for (let i = 0; i < sigs.length; i++) sigs[i] += '|o' + oh[i];
        const fresh = !b;
        if (!b) {
          b = { group: new THREE.Group(), nat: null, ground: new THREE.Group(), tufts: new Map(), cover: null, coverSig: null, bx, by };
          b.group.add(b.ground); still(b.group); still(b.ground); this.group.add(b.group); this.nature.set(k, b);
        }
        // (made by steps, natureSteps: what there was stays until the new one is whole; a job for what changed again is dropped)
        if (natSig !== b.natSig && natSig !== b.natJob?.sig) b.natJob = { sig: natSig, gen: buildNatureSteps(nat, scene.gen.here, gy, true), fresh: fresh || !!b.natJob?.fresh };
        else if (natSig === b.natSig) b.natJob = null;
        b.shakers = shakers;
        // (if something changes, the half-done work is dropped and requested again; what is done stays until the new arrives: no
        // gaps)
        if (b.sigs && (coverSig !== b.coverSig0 || sigs.some((g, i) => g !== b.sigs[i]))) b.groundJob = null;
        b.sigs = sigs; b.coverSig0 = coverSig; b.datas = datas; b.occ = occ; b.padV = padV;
      }
      this.natureRing(scene, b, ring, rings);
    }
    this.natureSteps(instant, t0, budget, now);
    // (as soon as all those around are there, what arrives now blends in)
    if (this.freshNature && [...keep].every(k => this.nature.get(k)?.nat)) this.freshNature = false;
    // What is left far away goes blending with the far things (updateFades lets it go at the end); its grass and its
    // cover, at once (they were already outside the grass circle). On jumping, at once
    for (const [k, b] of this.nature) if (!keep.has(k)) {
      if (instant || !b.nat || !(b.fadeNow > 0)) { this.dropNature(b); this.nature.delete(k); continue; }
      if (b.leaving != null) continue;
      b.leaving = now - (1 - b.fadeNow) * FADE_MS; b.natJob = null;
      for (const i of [...b.tufts.keys()]) this.dropTufts(b, i);
      this.dropCover(b); b.groundJob = null;
    }
    // The grass, gradually (one chunk at a time, while there is time left; all at once at the start), from the nearest
    // blocks to the furthest: what is mown next to the player shows straight away. Each chunk done swaps its mesh at once
    const jobs = [...this.nature.values()].filter(b => b.groundJob).sort((a, b) => a.ring - b.ring);
    for (const b of jobs) {
      while (b.groundJob) {
        const job = b.groundJob, r = job.gen.next();
        if (r.done) {
          b.groundJob = null;
          if (job.cover) { this.dropCover(b); b.cover = r.value; b.coverSig = job.coverSig; if (b.cover) { still(b.cover); b.ground.add(b.cover); } }
        } else if (r.value && job.want.has(r.value.i) && b.rings[r.value.i] <= GROUND_R) this.setTufts(b, r.value, job.sigs[r.value.i]);
        if (performance.now() - t0 > budget) break;
      }
      if (performance.now() - t0 > budget) break;
    }
    if (jobs.some(b => b.groundJob)) this.behind = true;
  }
  // The trees and rocks of the blocks that wait for theirs (b.natJob), the nearest first, within the frame's time (all of them
  // at once in a jump or covered): a block of trees was one piece of 20-40 ms on the Air, riding. Each step is one object's
  // pieces or one kind's mesh (nature3d.js buildNatureSteps); when it is done it takes the place of what was there
  natureSteps(instant, t0, budget, now) {
    let jobs = null;
    for (const b of this.nature.values()) if (b.natJob) (jobs ||= []).push(b);
    if (!jobs) return;
    if (jobs.length > 1) jobs.sort((a, b) => a.ring - b.ring);
    for (const b of jobs) {
      const job = b.natJob;
      let r = job.gen.next();
      while (!r.done && (instant || performance.now() - t0 <= budget)) r = job.gen.next();
      if (!r.done) { this.behind = true; break; }
      b.natJob = null;
      if (b.nat) { b.group.remove(b.nat.group); b.nat.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); }); if (b.fadeOn) b.fadeOn = null; }
      else b.born = instant || this.freshNature ? -Infinity : now;   // (the first time, it appears blending with the far things; at once, if one jumps or right after reset)
      b.nat = r.value;
      still(b.nat.group); b.nat.group.children.forEach(still);
      b.group.add(b.nat.group);
      b.natSig = job.sig; b.shadow = null;
      this.stale(false, blockBox(b));
      if (job.fresh) this.view.gate?.(b.group, null, blockBox(b));   // (a new block, with a tree that has no program yet: see engine.js, gate)
      this.natureRing(this.scene, b, b.ring, b.rings);   // (its shadows by its ring, now that it has trees)
    }
  }
  // The tufts of a chunk (i, from 0 to 3 in its block): the new mesh replaces the old one (or none)
  setTufts(b, piece, sig) {
    this.dropTufts(b, piece.i);
    const pc = { sig, parts: piece.parts };   // (parts: its quarters, { im, box, bounds }, nature3d.js buildGround)
    b.tufts.set(piece.i, pc);
    for (const q of pc.parts) { still(q.im); b.ground.add(q.im); }   // (its level of detail is set by updateGrass, on this same frame)
  }
  dropTufts(b, i) {
    const pc = b.tufts.get(i);
    for (const q of pc?.parts || []) { b.ground.remove(q.im); q.im.dispose(); }   // (InstancedMesh.dispose does not free the tuft: it belongs to all)
    b.tufts.delete(i);
  }
  dropCover(b) { if (b.cover) { b.ground.remove(b.cover); b.cover.geometry.dispose(); b.cover = null; } b.coverSig = null; }
  // Every frame (after updateNature, with the camera already set): the circle where the grass ends, how much smaller
  // everything looks with the current FOV and, per quarter chunk, whether it is drawn (outside the circle or the view, it is not
  // even sent: a chunk's box culls better than its sphere, which with 16 × 16 tiles and almost no height sticks out a lot) and
  // which mesh it draws (the first blades of each tuft, as many as the shader keeps at its nearest one: tuftBlades). The mesh
  // changes are not seen: the shader has already sunk the blades that stop being drawn
  updateGrass(target) {
    const kf = Math.max(0.8, Math.min(1, GFX.viewK));   // (the view distance on Near: the circle of grass, a little smaller; its edge thins out as always)
    const cam = this.view.camera, k = Math.tan(cam.fov * Math.PI / 360) / Math.tan(Math.PI / 12) * GFX.grassLod;   // (grassLod: the grass setting, settings.js; 1 as made)
    GRASS.lodK.value = k; GRASS.center.value.set(target.x, target.z); GRASS.fade.value.set(FADE[0] * kf, FADE[1] * kf);
    if (UNDER) { const e = GFX.grass > 1 ? FADE[1] : COVER_R * CHUNK - 1; GRASS.under.value.set(e - 12, e); }   // (the undergrowth is gone before the cover's blocks end: none of them is seen to come or go)
    cam.updateMatrixWorld();
    VIEW.setFromProjectionMatrix(VIEW_M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const p = cam.position, steps = tuftLods().steps, R2 = (FADE[1] * kf) ** 2, fx = FADE[0] * kf, fy = FADE[1] * kf;
    // (the wild flowers, by blocks: whole near the camera, in few triangles from FLOWER_NEAR on; a little of slack, not to go to and fro)
    for (const b of this.nature.values()) if (b.nat?.flowers.length) {
      const w = NB * CHUNK, dx = Math.max(b.bx * w - p.x, 0, p.x - (b.bx + 1) * w), dz = Math.max(b.by * w - p.z, 0, p.z - (b.by + 1) * w), far = Math.hypot(dx, dz) * k > FLOWER_NEAR + (b.nat.far ? -1 : 1);
      if (far !== !!b.nat.far) { b.nat.far = far; for (const [im, g, g2] of b.nat.flowers) im.geometry = far ? g2 : g; }
    }
    for (const b of this.nature.values()) for (const pc of b.tufts.values()) for (const q of pc.parts) {
      const B = q.box, im = q.im;
      const hx = Math.max(B.x0 - target.x, 0, target.x - B.x1), hz = Math.max(B.z0 - target.z, 0, target.z - B.z1);
      if (!(im.visible = hx * hx + hz * hz < R2 && VIEW.intersectsBox(q.bounds))) continue;
      const dx = Math.max(B.x0 - p.x, 0, p.x - B.x1), dy = Math.max(B.y0 - p.y, 0, p.y - B.y1), dz = Math.max(B.z0 - p.z, 0, p.z - B.z1);
      // (as many blades as the shader leaves standing at the quarter's nearest tuft, by TUFT_STEP: the others would be drawn sunk in their root)
      const de = Math.hypot(dx, dy, dz) * k * TUFT_LOD.JMIN, u = Math.min(1, Math.max(0, (Math.sqrt(hx * hx + hz * hz) - fx) / (fy - fx))) || 0;
      const n = tuftBlades(de, 1 - u * u * (3 - 2 * u)), s = Math.min(steps.length - 1, Math.max(0, Math.ceil((n + 1) / TUFT_STEP) - 1));
      if (q.step !== s) { q.step = s; im.geometry = steps[s]; const m = (s + 1) * TUFT_STEP; q.lod = m > TUFT_LOD.N[1] ? 0 : m > TUFT_LOD.N[2] ? 1 : 2; }
    }
  }
  // What depends on how near it is: the tufts (per chunk, those of ring ≤ GROUND_R), the cover (per block, ≤
  // COVER_R) and whether it casts shadow. What is missing or has changed is requested in a job (buildGround); what is
  // left far is let go
  natureRing(scene, b, ring, rings) {
    const shadow = ring <= SHADOW_R, wantCover = ring <= COVER_R + (UNDER && GFX.grass > 1 ? 1 : 0);   // (a chunk further with lots of grass, High and Ultra)
    b.ring = ring; b.rings = rings;
    for (let i = 0; i < rings.length; i++) if (rings[i] > GROUND_R && b.tufts.has(i)) this.dropTufts(b, i);
    if (!wantCover && b.cover) this.dropCover(b);
    if (!b.groundJob) {
      const want = new Set();
      for (let i = 0; i < rings.length; i++) if (rings[i] <= GROUND_R && b.tufts.get(i)?.sig !== b.sigs[i]) want.add(i);
      const cover = wantCover && b.coverSig !== b.coverSig0;
      if (want.size || cover) {
        const T = this.view.terrain, occ = b.occ, list = [];
        // (with the cover the four chunks are walked; if not, only those that change)
        b.datas.forEach(([cx, cy], i) => { if (cover || want.has(i)) list.push([cx, cy, i, want.has(i)]); });
        b.groundJob = {
          gen: buildGround(list, CHUNK, scene.gen, scene.gen.here, (x, y) => !occ.has(`${Math.floor(x)},${Math.floor(y)}`) && village.isGrass(x, y), (x, y) => T.heightAt(x, y), cover,
            (x, y) => occ.stub.has(`${Math.floor(x)},${Math.floor(y)}`) && village.isGrass(x, y)),
          want, cover, sigs: b.sigs.slice(), coverSig: b.coverSig0,
        };
      }
    }
    if (b.nat && b.shadow !== shadow) { b.shadow = shadow; b.nat.group.traverse(o => { if (o.isMesh && o.userData.base) o.castShadow = shadow && o.userData.cast !== false; }); this.stale(false, blockBox(b)); }
  }
  dropNature(b) {
    this.group.remove(b.group);
    if (b.nat && b.shadow) this.stale(false, blockBox(b));
    b.nat?.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    if (b.fadeSet) { releaseFadeSet(b.fadeSet); b.fadeSet = null; b.fadeOn = null; }
    for (const i of [...b.tufts.keys()]) this.dropTufts(b, i);
    this.dropCover(b);
    b.groundJob = null; b.natJob = null;
  }
  // Every frame: how much each block of nature is seen (fadeNow, from 0 to 1 in FADE_MS on arriving; back to 0 on leaving)
  // and, while it is not fully there, its meshes with the blend set of materials (nature3d.js, nearFadeSet). Those that
  // have just left are let go here
  updateFades(snap) {
    const now = performance.now();
    for (const [k, b] of this.nature) {
      if (!b.nat) { b.fadeNow = 0; continue; }
      // (while it waits hidden for its programs, it does not count: the impostors stay in place, in the mask, and the
      // blend starts when it is shown)
      if (!b.group.visible && b.leaving == null) { b.born = now; b.fadeNow = 0; continue; }
      // (on jumping, what was blending is fully done, also on the following frames)
      if (snap && b.leaving == null) b.born = -Infinity;
      let f = b.leaving != null ? 1 - (now - b.leaving) / FADE_MS : snap ? 1 : (now - b.born) / FADE_MS;
      f = b.fadeNow = Math.max(0, Math.min(1, f));
      if (b.leaving != null && f <= 0) { this.dropNature(b); this.nature.delete(k); continue; }
      if (f < 1) {
        b.fadeSet ||= nearFadeSet();
        if (b.fadeOn !== b.nat) { fadeMeshes(b.nat.group, b.fadeSet, true); b.fadeOn = b.nat; }   // (also if it was rebuilt halfway)
        b.fadeSet.u.value = f;
      } else if (b.fadeSet) {
        if (b.fadeOn === b.nat) fadeMeshes(b.nat.group, b.fadeSet, false);
        releaseFadeSet(b.fadeSet); b.fadeSet = null; b.fadeOn = null;
      }
    }
  }
  // The mask of what is near (see the constructor), centred on the camera's chunk; it is only uploaded if it changes (1
  // KB)
  updateMask(ccx, ccy) {
    const N = this.maskNext, ox = ccx - MASK / 2, oy = ccy - MASK / 2;
    N.fill(0);
    for (const b of this.nature.values()) {
      if (!b.nat) continue;
      const v = Math.round(b.fadeNow * 255);
      for (let j = 0; j < NB; j++) for (let i = 0; i < NB; i++) {
        const x = b.bx * NB + i - ox, y = b.by * NB + j - oy;
        if (x >= 0 && y >= 0 && x < MASK && y < MASK) N[y * MASK + x] = v;
      }
    }
    const D = this.maskData;
    let same = this.maskAt[0] === ox && this.maskAt[1] === oy;
    if (same) for (let i = 0; i < D.length; i++) if (D[i] !== N[i]) { same = false; break; }
    if (!same) { D.set(N); this.mask.needsUpdate = true; this.maskAt = [ox, oy]; this.maskU.impOrigin.value.set(ox, oy); }
    this.maskU.impFar.value = this.view.scene.fog?.far ?? 150;
  }
  // The game day (for the mown grass, which grows back)
  today() { return this.game?.days?.dayIndex ?? 0; }
  // Places a model (by its name) at (x, z) turned yaw: its pieces to the chunk's meshes; the rest, apart
  // off: switched off (a lamp, a torch, a candle, a hearth): no light, flame or smoke, and what glows, off
  placeModel(name, x, z, yaw, emit, c, group, off = false, lift = 0) {
    const m = getModel(name);
    if (!m) return;
    for (const [key, B] of m.parts) emit(off ? UNLIT[key] || key : key, '').add(B.transformed(x, 0, z, yaw));   // (the height is set by LIFT, in buildChunk)
    const cs = Math.cos(yaw), sn = Math.sin(yaw), at = (p) => [x + p[0] * cs + p[2] * sn, p[1] + lift, z - p[0] * sn + p[2] * cs];
    for (const e of m.extras) {
      const o = e.clone();
      o.position.set(...at([e.position.x, e.position.y, e.position.z])); o.rotation.y += yaw;
      o.traverse(q => { if (q.isMesh) { q.castShadow = !q.userData.fx; q.receiveShadow = true; } });
      // (the water of a model, such as the fountain's: the game's own water, with its waves, its sky and its night)
      if (o.userData.water && this.view.terrain?.water) o.material = this.view.terrain.water.pool;
      if (o.userData.spin) { o.userData.at = [x, z]; (c.spin ||= []).push(o); this.spin.add(o); }   // (what turns: the waterwheel's wheel; already in its place in the world. at: whose it is, for the outline)
      else group.add(o);
    }
    if (!off) for (const l of m.lights) c.lights.push({ ...l, ...Object.fromEntries(['x', 'y', 'z'].map((k, i) => [k, at([l.x, l.y, l.z])[i]])) });
    if (!off) for (const f of m.fires) c.flames.push([...at(f), f[3]]);
    if (!off) for (const s of m.smoke) c.smoke.push(at(s));
    if (m.beacon) c.beacon = at(m.beacon);
  }
  // Flowers and leaves of the flower boxes (instances, in the group of their wall)
  flowers(ex, region, group) {
    for (const [list, key] of [[ex.blooms, 'bloom'], [ex.leaves, 'leaves']]) {
      if (!list.length) continue;
      const bySide = new Map();
      for (const it of list) { if (!bySide.has(it.side)) bySide.set(it.side, []); bySide.get(it.side).push(it); }
      for (const [side, l] of bySide) {
        const fk = region && side !== 'free' ? `${region}|${side}` : '';
        const im = new THREE.InstancedMesh(FLOWER, fk ? this.fadeMat(fk, key) : this.mat(key), l.length), o = new THREE.Object3D();
        l.forEach((it, i) => { o.position.set(it.p[0], it.p[1] + (ex.lift || 0), it.p[2]); o.scale.set(...(typeof it.s === 'number' ? [it.s, it.s, it.s] : it.s)); o.rotation.set(i, i * 2, 0); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (it.c) im.setColorAt(i, new THREE.Color(it.c)); });
        im.castShadow = true;
        im.computeBoundingSphere();
        group.add(im);
      }
    }
  }
  // Can there be grass at (x, y)? Not path nor built nor tilled nor planted
  free(scene, x, y) {
    const tx = Math.floor(x), ty = Math.floor(y);
    if (!village.isGrass(x, y)) return false;
    if (scene.at('floor', tx, ty) || scene.at('placed', tx, ty)) return false;
    if (scene.delta(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))?.tilled?.[`${tx},${ty}`] !== undefined) return false;
    return !scene.layers.some(l => l.blocks?.(tx, ty));
  }

  // Materials: those of the models and those of the pieces (the roofs, 'roof:<id>'); those of the walls of each
  // house, their own (to fade them)
  mat(key) { if (key.endsWith(WORN)) return this.twin(key); const B = baseMaterials(), T = tintMats(); if (key.startsWith('roof:')) return B.roofs[key.slice(5)]; return T[key] || B[key] || modelMat(key); }
  fadeMat(fadeKey, key) {
    let m = this.fadeMats.get(fadeKey);
    if (!m) this.fadeMats.set(fadeKey, (m = new Map()));
    if (!m.has(key)) { const own = key.endsWith(WORN) ? key.slice(0, -1) : key, base = this.mat(own), c = own === key ? base.clone() : wearTwin(base, own); if (!c.transparent) { c.alphaHash = true; c.userData.fk = fadeKey; const all = this.mat(key); if (String(all.customProgramCacheKey()) === String(c.customProgramCacheKey())) c.userData.calm = all; } c.userData.base = c.opacity; m.set(key, c); this.faint(c, this.fade.get(fadeKey) ?? 1); }   // (made with the house already faded: a roof that wears or is mended from inside)
    return m.get(key);
  }
  // A house that is not fading needs none of its own materials: its walls and its roof take the ones everybody shares, with the same
  // look. In the village there were some 150 of their own in view: each one is a change of state to send, and their alphaHash
  // (a discard) takes away the graphics card's early rejection of what is covered. Looked at a while after something is built
  // (calmDue), and swapped once the shared ones have their programs (engine.js gate); wake gives them back as a fade begins
  calm() {
    const now = performance.now(), list = [], asked = new Map(), P = new THREE.Group();
    if (!this.calmDue || now < this.calmDue) return;
    this.calmDue = 0;
    this.eachHouseMesh(o => {
      const m = o.material, c = m.userData?.calm;
      if (!c || o.isInstancedMesh || (this.fade.get(m.userData.fk) ?? 1) < 1) return;
      list.push([o, m, c]);
      const k = c.uuid + Object.keys(o.geometry.attributes).join() + o.receiveShadow;
      if (asked.has(k)) return;
      const q = new THREE.Mesh(o.geometry, c);
      q.castShadow = o.castShadow; q.receiveShadow = o.receiveShadow; asked.set(k, q); P.add(q);
    });
    if (!list.length) return;
    const swap = () => { for (const [o, m, c] of list) if (o.material === m && (this.fade.get(m.userData.fk) ?? 1) === 1) { c.envMapIntensity = m.envMapIntensity; o.userData.fadeOwn = m; o.material = c; } };   // (the sky's reflection: engine.js setEnv only reaches the materials in use)
    if (this.view.gate) this.view.gate(P, swap); else swap();
  }
  wake(fk) { this.eachHouseMesh(o => { const m = o.userData.fadeOwn; if (m && m.userData.fk === fk) { m.envMapIntensity = o.material.envMapIntensity; o.material = m; o.userData.fadeOwn = null; } }); }
  eachHouseMesh(f) {
    const look = o => { if (o.isMesh) f(o); };
    for (const c of this.chunks.values()) c.group.traverse(look);
    for (const r of this.regions.values()) r.roof?.traverse(look);
    this.spin.traverse(look);   // (a door half open: updateDoors)
  }
  // The twin of a material that draws the wear (key: the material's and '~')
  twin(key) {
    const own = key.slice(0, -1);
    let m = TWINS.get(own);
    if (!m) TWINS.set(own, (m = wearTwin(this.mat(own), own)));
    return m;
  }
  *glassMats() { yield baseMaterials().glass; for (const m of this.fadeMats.values()) if (m.has('glass')) yield m.get('glass'); }

  // ---------- the far things ----------
  // Blocks of FAR_BLOCK × FAR_BLOCK chunks around: the trees as impostors (if the atlas is ready; if not, or with
  // ?impostores=0, the old simple ones) and the boulders in 3D (a rock impostor, at ground level, looks bad). A
  // block made with the other kind, or in which something has changed (a tree was felled, here or in someone else's game),
  // is rebuilt; when baking ends, they are swapped one by one, without leaving a gap
  // (what a block holds is gathered a row of FAR_BLOCK chunks a frame, farPend, and built once it is all there: the
  // generator's content of its 16 chunks at once was the longest frame driving at speed, m-cochecalle; in a jump, at once)
  updateFar(scene, ccx, ccy, t0, budget, instant = false) {
    const bx = Math.floor(ccx / FAR_BLOCK), by = Math.floor(ccy / FAR_BLOCK), keep = new Set(), all = instant || budget >= 1e9;
    let rows = 0;
    const A = this.useImpostors && this.impostors?.ready && this.impostors.season === scene.gen.here ? this.impostors : null, mode = A ? 'imp' + A.gen : 'old';
    const gy = (x, y) => this.view.groundY(scene, x, y);
    // (the signatures, only when some chunk of the world has changed since last time: if not, the previous ones)
    if (scene !== this.farSigScene || scene.touches === undefined || scene.touches !== this.farTouches || this.farDay !== this.today() || this.farSigs.size > 128) {
      this.farSigs.clear(); this.farSigScene = scene; this.farTouches = scene.touches; this.farDay = this.today();
    }
    // (how many blocks round: by the view distance, as the ground's: terrain.js update, settings.js viewRings)
    const R = viewRings(), reach2 = viewReach2(false), keep2 = viewReach2(true);
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const k = `${bx + dx},${by + dy}`, old = this.far.get(k);
      if (reach2 < Infinity) {
        const x0 = (bx + dx) * FAR_BLOCK, y0 = (by + dy) * FAR_BLOCK, ex = Math.max(x0 - ccx - 1, 0, ccx - x0 - FAR_BLOCK) * CHUNK, ey = Math.max(y0 - ccy - 1, 0, ccy - y0 - FAR_BLOCK) * CHUNK, e = ex * ex + ey * ey;
        if (e > keep2 || (e > reach2 && !old)) continue;
      }
      let sig = this.farSigs.get(k);
      if (sig === undefined) this.farSigs.set(k, (sig = this.farSig(scene, bx + dx, by + dy)));
      keep.add(k);
      if (old?.userData.mode === mode && old.userData.sig === sig) continue;
      if (performance.now() - t0 > (old ? budget : budget * 2)) { this.behind = true; continue; }
      if (rows && !all) { this.behind = true; continue; }   // (one row a frame)
      let P = this.farPend.get(k);
      if (!P || P.sig !== sig || P.mode !== mode) this.farPend.set(k, (P = { sig, mode, j: 0, objs: [] }));
      do { this.farObjects(scene, bx + dx, by + dy, P.j++, P.objs); rows++; } while (P.j < FAR_BLOCK && all);
      if (P.j < FAR_BLOCK) { this.behind = true; continue; }
      this.farPend.delete(k);
      const objs = P.objs, g = new THREE.Group();
      if (A) {
        const trees = buildFarImpostors(objs, gy, A);
        if (trees) g.add(trees);
        const rocks = objs.filter(o => o.kind === 'boulder' || o.kind === 'snowBoulder');
        if (rocks.length) g.add(buildFarNature(rocks, scene.gen.here, gy));
      } else g.add(buildFarNature(objs, scene.gen.here, gy));
      g.traverse(o => { if (o.material && o.material !== A?.material) this.hideNear(o.material); });
      g.userData.mode = mode; g.userData.sig = sig;
      if (old) this.dropFar(old);
      this.far.set(k, g);
      still(g); g.children.forEach(still);
      this.farRoot.add(g);
      if (!old) this.view.gate?.(g, null, farBox(bx + dx, by + dy));   // (the new ones, on the horizon; those that are rebuilt, at once: they leave no gap)
    }
    for (const [k, g] of this.far) if (!keep.has(k)) { this.dropFar(g); this.far.delete(k); }
    for (const k of this.farPend.keys()) if (!keep.has(k)) this.farPend.delete(k);
  }
  // What is seen from afar in a block: the trees and boulders the world places, without what is felled or mined (their
  // changes per chunk, without creating them: delta() would add empty fields to them) nor what the places and the hamlets
  // cover, and beyond the planet's seam, in its place on this lap. It does not go through contentFor: with 400 chunks it
  // would push the near ones out of its cache
  // (row: only that row of its chunks; out: added to)
  farObjects(scene, fbx, fby, row = null, out = []) {
    const fm = this.farm(scene);
    for (let j = row ?? 0; j < (row === null ? FAR_BLOCK : row + 1); j++) for (let i = 0; i < FAR_BLOCK; i++) {
      const cx = fbx * FAR_BLOCK + i, cy = fby * FAR_BLOCK + j, own = wrapIndex(cx, CHUNK), off = (cx - own) * CHUNK;
      const removed = scene.deltas?.get(`${own},${cy}`)?.removed;
      for (const o of scene.gen.content(cx, cy).objects) {
        if (!FAR_KINDS.has(o.kind) || o.poi) continue;
        if (removed && removed[o.key] !== undefined) continue;
        if (scene.layers?.some(l => l.hides?.(o))) continue;
        out.push(fm && FRUIT[o.kind]?.bloom ? fm.farLook({ ...o, x: o.x + off }) : off ? { ...o, x: o.x + off } : o);
      }
      // (and the trees planted there)
      const planted = fm && scene.deltas?.get(`${own},${cy}`);
      if (planted?.trees) for (const o of fm.farTrees(planted, [], off)) if (FAR_KINDS.has(o.kind)) out.push(o);
      for (const l of scene.layers || []) { const o = l.far?.(own, cy); if (o) for (const q of Array.isArray(o) ? o : [o]) if (removed?.[q.key] === undefined) out.push(off ? { ...q, x: q.x + off } : q); }   // (a great tree: explore.js)
    }
    return out;
  }
  // The signature of a far block: how much has been removed from each of its chunks (what is felled, here or in someone
  // else's game), the planted trees and whether the fruit trees are in bloom. Only that changes the far things: mowing, tilling, placing pieces, opening doors or crops growing
  // also bump the chunk's version, but there is no need to rebuild the whole block for it
  farSig(scene, fbx, fby) {
    const fm = this.farm(scene);
    let h = fm ? fm.bloomStamp((fby + 0.5) * FAR_BLOCK * CHUNK) : 0;
    for (const l of scene.layers || []) if (l.farV) h = (Math.imul(h, 31) + l.farV()) | 0;   // (its places are other ones)
    if (scene.deltas) for (let j = 0; j < FAR_BLOCK; j++) for (let i = 0; i < FAR_BLOCK; i++) {
      const cx = fbx * FAR_BLOCK + i, cy = fby * FAR_BLOCK + j, d = scene.deltas.get(`${wrapIndex(cx, CHUNK)},${cy}`);
      h = (Math.imul(h, 31) + (d ? this.removedCount(d) : 0) + (fm && d?.trees ? fm.farStamp(d) : 0)) | 0;
    }
    return h;
  }
  // (counted once per chunk version: what is removed does not come back, so if it changes, the count changes)
  removedCount(d) {
    const c = this.removedN.get(d);
    if (c && c[0] === d.v) return c[1];
    const n = d.removed ? Object.keys(d.removed).length : 0;
    this.removedN.set(d, [d.v, n]);
    return n;
  }
  // A far block out: its instances and its own geometries, also from the graphics card
  dropFar(g) {
    g.parent?.remove(g);
    g.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) o.geometry.dispose(); });
  }
  // The simple far trees and boulders: where the near one already is they are not painted, and while they blend, they are
  // dithered the opposite way to it (like the impostors; see nearFadeSet)
  hideNear(m) {
    if (m.userData.hideNear) return;
    m.userData.hideNear = true;
    const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey(), U = this.maskU;
    m.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.uniforms.impMask = U.impMask; sh.uniforms.impOrigin = U.impOrigin;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D impMask;\nuniform vec2 impOrigin;\nvarying float vNear;').replace('#include <project_vertex>', `#include <project_vertex>
        vec4 ip = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        ${MASK_GLSL('ip.xz')}
        if (vNear > 0.999) gl_Position = vec4(0.0, 0.0, 2.0, 1.0);`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n  if (${DITHER} < vNear) discard;`);
    };
    m.customProgramCacheKey = () => 'farMask:' + prevKey;
    m.needsUpdate = true;
  }
  // The impostors' atlas: the season of the world in view is baked, in steps (never on a jump frame),
  // faster in the menu. With it ready, what will be used when playing is precompiled (the impostor and the blend)
  updateImpostors(scene, game, snap) { this.prebake(scene.gen.here, game, snap); }
  prebake(season, game, snap = false) {
    if (!this.useImpostors || !this.view.renderer) return;
    const A = (this.impostors ||= new ImpostorAtlas(this.view.renderer, this.maskU));
    if (A.season === -2) return;   // (it failed: the far things stay simple)
    if (A.season !== season) A.start(season);
    const menu = !game?.player || !game.scene;
    if (!snap && !A.ready) A.step(menu ? 6 : 3, menu);
    A.material.visible = A.ready;   // (while it is baked again, its blocks are not painted: they are being swapped for the simple ones)
    if (A.ready && this.warmed !== A.gen) { this.warmed = A.gen; this.warm(A); }
    this.warmStep();
  }
  // The programs of the impostor and of the blend materials, compiled in parallel with the light and the fog of the
  // game's scene: so the first block that blends does not cause a stutter (on an Iris Plus, tens of ms per program)
  // (one by one, one material per frame: compiling costs some processor even if it is in parallel; and with and without
  // colour per piece separately, because compileAsync only waits for the last program of each material)
  warm(A) {
    const set = nearFadeSet(), q = [[A.material, true]];
    for (const m of set.mats.values()) q.push([m, true], [m, false]);
    this.warming = { q, set, geo: new THREE.PlaneGeometry(1, 1) };
  }
  // (if the WebGL context is lost: what was being compiled no longer exists; it is let go and requested again when
  // baking the atlas again)
  stopWarm() {
    const W = this.warming;
    if (W) { releaseFadeSet(W.set); W.geo.dispose(); }
    this.warming = null;
  }
  warmStep() {
    const W = this.warming;
    if (!W || W.busy) return;
    const next = W.q.shift();
    if (!next) { releaseFadeSet(W.set); W.geo.dispose(); this.warming = null; return; }
    const [m, color] = next, s = new THREE.Scene(), im = new THREE.InstancedMesh(W.geo, m, 1);
    if (color) im.setColorAt(0, new THREE.Color(1, 1, 1));
    s.add(im);
    W.busy = true;
    this.view.renderer.compileAsync(s, this.view.camera, this.view.scene).catch(() => {}).finally(() => { im.dispose(); W.busy = false; });
  }
  // For F3: how the impostors are doing and how many blocks are blending
  impostorStats() {
    let fading = 0;
    for (const b of this.nature.values()) if (b.fadeSet) fading++;
    const head = !this.useImpostors ? 'impostores: apagados (?impostores=0)' : this.impostors ? this.impostors.stats() : 'impostores: aún no';
    return `${head} · ${fading} bloques fundiéndose`;
  }
  // The WebGL context was lost and came back: the atlas is empty. It is baked again and, meanwhile, all the far things
  // go to the simple trees at once (if they changed block by block, the impostor ones would leave gaps)
  impostorsLost() {
    if (!this.impostors) return;
    this.impostors.invalidate();
    this.setImpostors(this.useImpostors);
  }
  // Switch to impostors or to the simple ones and rebuild all the far things now (the bench, to measure both in the
  // same pass)
  setImpostors(on) {
    this.useImpostors = on;
    if (this.scene && this.at) this.updateFar(this.scene, this.at[0], this.at[1], performance.now(), 1e9);
  }

  // ---------- the village ----------
  updateVillage(scene) {
    // (and again when the village's apple tree comes into blossom, into fruit or out of them: looked at once a day)
    const fm = this.farm(scene), day = fm ? fm.today : null;
    let fruit = this.villageFruit;
    if (day !== this.villageDay) { this.villageDay = day; fruit = fm ? fm.lookNow('fruit', 0) : ''; }
    if (scene.village === this.villageRef && fruit === this.villageFruit) return;
    this.villageFruit = fruit;
    if (this.villageGroup) this.group.remove(this.villageGroup);
    for (const o of this.villageLights?.spin || []) this.spin.remove(o);
    this.villageRef = scene.village;
    const g = new THREE.Group(), sinks = new Map(), emit = key => { const tint = tintOf(key), bucket = tint ? tint[0] : key; let b = sinks.get(bucket); if (!b) sinks.set(bucket, (b = new Builder())); return b.tint(tint ? tint[1] : null); };
    const c = { lights: [], flames: [], smoke: [] }, nat = [];
    for (const o of scene.village.objects) {
      if (o.nature) { nat.push({ kind: o.nature, x: o.x, y: o.y, key: 'v:' + o.x + ',' + o.y, ...(FRUIT[o.nature] && fm ? { look: fm.lookNow(o.nature, 0) } : null) }); continue; }
      if (!o.model) continue;
      // What rests on a corner of its footprint (stalls, pier) is centred on it
      const x = o.fx ? (o.fx[0] + o.fx[1]) / 2 : o.x, z = o.fy ? (o.fy[0] + o.fy[1]) / 2 : o.y;
      const name = 'village:' + o.model;
      this.placeModel(name, x, z, 0, emit, c, g, false, village.HOME_H);
    }
    this.villageNat = buildNatureChunk(nat, scene.gen.here, () => village.HOME_H, true);
    g.add(this.villageNat.group);
    for (const [k, B] of sinks) { const m = B.mesh(this.mat(k)); m.position.y = village.HOME_H; m.castShadow = m.receiveShadow = true; still(m); g.add(m); }
    still(g); still(this.villageNat.group); this.villageNat.group.children.forEach(still);
    g.add(pondDecor());
    for (const l of c.lights) if (l.pool) poolGround(l, l.x, l.z, (x, z) => this.view.groundY(scene, x, z));
    this.villageLights = c;
    this.villageGroup = g;
    this.group.add(g);
    this.stale();
  }

  // ---------- roof regions ----------
  // Roof region of a tile (or '' if it has no roof). It is worked out the first time it is asked
  regionAt(scene, tx, ty) {
    const P = 'u'.repeat(scene.isUp || 0), k = P + `${tx},${ty}`;   // (u: a roof up on an upper floor, world/scenes.js makeUpper)
    if (this.regionOf.has(k)) {   // (if the house has risen in height, its roof is rebuilt)
      const key = this.regionOf.get(k), r = this.regions.get(key);
      if (r && scene.levelAt && r.level !== undefined && r.level !== this.regionLevel(scene, r.tiles)) { this.dropRegion(r); r.dirty = true; }
      return key;
    }
    if (!scene.roofAt(tx, ty) || scene.innerAt?.(tx, ty)) return '';   // (in a house of the city, its ceiling is its own: three/cityrooms3d.js)
    const tiles = [], seen = new Set([`${tx},${ty}`]), todo = [[tx, ty]];
    while (todo.length && seen.size <= 900) {
      const [x, y] = todo.pop();
      tiles.push([x, y]);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) { const nk = `${nx},${ny}`; if (!seen.has(nk) && scene.roofAt(nx, ny) && isUpper(scene, x, y) === isUpper(scene, nx, ny)) { seen.add(nk); todo.push([nx, ny]); } }   // (the inn's tavern: a roof of its own, three/inn3d.js)
    }
    let key = null, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const [x, y] of tiles) { if (key === null || y < +key.split(',')[1] || (y === +key.split(',')[1] && x < +key.split(',')[0])) key = `${x},${y}`; x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
    key = `${P}${key}:${tiles.length}`;
    // If any of its tiles belonged to another region (the house has grown or been split), that one is no longer valid
    const old = new Set(tiles.map(([x, y]) => this.regionOf.get(P + `${x},${y}`)).filter(Boolean));
    for (const o of old) { const r = this.regions.get(o); if (r && o !== key) this.invalidateRegion(r); }
    for (const [x, y] of tiles) this.regionOf.set(P + `${x},${y}`, key);
    this.regionsV++;
    if (!this.regions.has(key)) this.regions.set(key, { key, tiles, box: { x0, x1, y0, y1 }, roof: null, dirty: true, up: P.length });
    return key;
  }
  // Something built up on an upper floor (buildChunk): S, the storey's scene; L, the height of its floor. In its roof's region
  // (u…, one u for each floor up) its walls fade as a house's and its things not ('up'); with no roof over it, all of it ('top')
  // with the upper floor under it, from inside below
  // setWear: how worn what it adds is drawn (its own wear up there, wear.js 'up:' keys through the storey's wearAt)
  upperObject(scene, o, c, group, L, emitFor, upEmit, setLift, setWear = () => {}) {
    const n = o.upper, S = scene.storey(n), [tx, ty] = o.tile, piece = PIECES[o.placed], own = this.regionAt(S, tx, ty), region = own || this.regionAt(S._below, tx, ty);
    if (region) c.regions.add(region);
    const E = own ? upEmit(emitFor(region)) : (key => emitFor(region)(key, 'top'));
    setLift(L);
    if (o.layer === 'roof') { if (isDeck(o.placed) && own) upperTile(tx, ty, o.mask, emitFor(own), o.placed); return; }   // (its roof: the region's, upperRoof; another upper floor on top, by tiles)
    const W = piece && S.wearAt ? LOOK[S.wearAt('placed', tx, ty)] || 0 : 0;
    setWear(W);
    if (piece?.kind === 'wall') { const ex = { blooms: [], leaves: [], paint: trimKey(S, tx, ty, region), wall: wallPaint(S, tx, ty), lift: L, windows: c.windows, upper: n, liveWin: this.liveWin.has(uKey(n, tx, ty)), swings: [] }; wallTile(S, tx, ty, o.placed, E, ex); for (const w of ex.swings) { w.region = region; c.swings.push(w); } }
    else if (piece?.kind === 'door') { const d = doorTile(S, tx, ty, E, { blooms: [], leaves: [], paintOf: paintOf(S) }); Object.assign(d, { region, lift: L, up: n, wear: W }); if (!d.open) c.doors.push(d); }
    else if (piece?.kind === 'post') postTile(S, tx, ty, o.placed, E, 0);
    else if (piece?.kind === 'fence' || piece?.kind === 'gate') fenceTile(S, tx, ty, o.placed, E);
    else if (piece?.kind === 'pipe') pipeTile(S, tx, ty, E);
    else if (o.unknown) this.placeModel(o.model || 'unknown', o.x, o.y, o.yaw ?? yawOf(o.rot), key => E(key), c, group, false, L);
    else if (o.placed) { setWear(0); this.placeModel(o.model || o.placed, o.x, o.y, o.yaw ?? yawOf(o.rot), key => E(key), c, group, o.off, L); }
    setWear(0);
  }
  // The roof up on an upper floor: as a house's (updateRegions), through the storey's scene, one floor higher
  upperRoof(scene, r, L) {
    const S = scene.storey(r.up), H = L + r.up * UP_H;
    if (isUpper(S, ...r.tiles[0])) { this.deckRoof(r, H); return; }
    r.roof = roofRegion(S, r.tiles, r.key);
    r.roof.position.y = H;
    r.roof.userData.chimneys = r.roof.userData.chimneys.map(([x, y, z]) => [x, y + H, z]);
    r.roof.traverse(o => { if (o.isMesh && !o.userData.glass) { o.castShadow = true; o.receiveShadow = true; o.material = this.fadeMat(r.key + '|roof', matKeyOf(o.material) + (o.geometry.attributes.aWear ? WORN : '')); } });
    this.group.add(r.roof);
    this.view.gate?.(r.roof, null, regionBox(r));
    this.stale(false, regionBox(r));
    if (roofPitch(S, r.tiles) === 1) { r.ceil = this.ceiling(r.tiles, r.box, S); r.ceil.position.y = H; this.group.add(r.ceil); }
    const shape = roofShape(r.tiles, (x, y) => this.regionOf.get(uKey(r.up, x, y)) === r.key, roofPitch(S, r.tiles));
    r.top = (px, py) => H + WALL_H + ROOF.thick + shape.H(px, py) * ROOF.level;
    this.regionsV++;
  }
  // An upper floor has no roof of its own: its tiles are drawn with their chunks, upperTile; the camera goes over its railing.
  // H: the floor it is laid over
  deckRoof(r, H) { r.roof = new THREE.Group(); r.roof.userData.chimneys = []; this.group.add(r.roof); r.top = () => H + UP_H + RAIL_H; this.regionsV++; }
  // The height of a house: the highest of its tiles (without the ones of its porch, each on its ground; a shelter, only of
  // posts, the highest of them: scenes.js openTile)
  regionLevel(scene, tiles) {
    if (!scene.levelAt) return 0;
    let L = null, porch = 0;
    for (const [x, y] of tiles) {
      const h = scene.levelAt(x + 0.5, y + 0.5);
      if (h !== null) L = Math.max(L ?? h, h); else porch = Math.max(porch, scene.levelAt(x + 0.5, y + 0.5, true) || 0);
    }
    return Math.max(0, L ?? porch);
  }
  // (of the region with that key: a post reaches up to its roof, wherever the house is)
  regionLift(scene, key) { const r = this.regions.get(key); return r ? this.regionLevel(scene, r.tiles) : 0; }
  // The refit catalogue's preview (src/refit.js, scene.look) has changed over the tiles of R ([x0, y0, x1, y1], inclusive):
  // the chunks there (and a tile round, for the doors framed by the wall beside them) are made again, and the roofs over it.
  // Local only: nothing is noted in the world, so nothing goes to the others
  relook(R) {
    if (!R) return;
    const x0 = Math.floor((R[0] - 1) / CHUNK), x1 = Math.floor((R[2] + 1) / CHUNK), y0 = Math.floor((R[1] - 1) / CHUNK), y1 = Math.floor((R[3] + 1) / CHUNK);
    for (const c of this.chunks.values()) { const cx = wrapIndex(c.cx, CHUNK); if (cx >= x0 && cx <= x1 && c.cy >= y0 && c.cy <= y1) c.force = true; }
    for (const r of this.regions.values()) {
      const b = r.box;
      if (r.up || r.dirty || b.x0 > R[2] || b.x1 <= R[0] || b.y0 > R[3] || b.y1 <= R[1]) continue;
      this.dropRegion(r); r.dirty = true;
    }
  }
  invalidateRegion(r) {
    this.dropRegion(r);
    this.regions.delete(r.key); this.regionsV++;
    for (const [x, y] of r.tiles) this.regionOf.delete(uKey(r.up, x, y));
    // The chunks that touch it are rebuilt (their walls have it noted)
    for (const c of this.chunks.values()) if (c.regions.has(r.key)) c.force = true;
  }
  dropRegion(r) {
    if (r.roof) this.stale(false, regionBox(r));
    for (const k of ['roof', 'ceil']) if (r[k]) { this.group.remove(r[k]); r[k].traverse(o => { if (o.isMesh) o.geometry.dispose(); }); }
    r.roof = r.ceil = null;
  }
  updateRegions(scene) {
    for (const r of this.regions.values()) {
      if (!r.dirty) continue;
      r.dirty = false; this.calmDue = performance.now() + CALM_MS;
      const L = (r.level = this.regionLevel(scene, r.tiles));
      if (r.up) { this.upperRoof(scene, r, L); continue; }
      if (isUpper(scene, ...r.tiles[0])) { this.deckRoof(r, L); continue; }
      r.roof = roofRegion(lookScene(scene, r.tiles), r.tiles, r.key);   // (the refit catalogue's roof, while it is open: lookScene)
      r.roof.position.y = L;
      r.roof.userData.chimneys = r.roof.userData.chimneys.map(([x, y, z]) => [x, y + L, z]);
      r.roof.traverse(still);
      const mats = [];
      r.glass = r.tiles.some(([x, y]) => scene.glassRoofAt?.(x, y)); this.regionsV++;   // (one sees in, and the rain does not fall through it)
      r.roof.traverse(o => { if (o.isMesh && !o.userData.glass) { o.castShadow = true; o.receiveShadow = true; o.material = this.fadeMat(r.key + '|roof', matKeyOf(o.material) + (o.geometry.attributes.aWear ? WORN : '')); mats.push(o.material); } });
      this.group.add(r.roof);
      // (almost always at once: each house has its materials, but they share a program; and if it is rebuilt on editing,
      // near the camera: also at once, without leaving the house without a roof)
      this.view.gate?.(r.roof, null, regionBox(r));
      this.stale(false, regionBox(r));
      // The ceiling from inside: boards and beams (it is only seen with the camera below, see updateFade)
      const floor = r.tiles.filter(([x, y]) => scene.at('floor', x, y) && !scene.glassRoofAt?.(x, y));
      if (floor.length && roofPitch(scene, r.tiles) === 1 ) { r.ceil = this.ceiling(floor, r.box, scene); r.ceil.position.y = L; this.group.add(r.ceil); }
      // (no chandelier of its own: it is hung like any other object; the one in the village houses, the hamlets and the
      // tavern goes in their plans, world/blueprints.js)
      // Roof height at (x, z), so the camera passes over it
      // (the same shape as the drawing: roof.js, gabled if it is rectangular, if not hipped)
      const shape = roofShape(r.tiles, (x, y) => this.regionOf.get(`${x},${y}`) === r.key, roofPitch(scene, r.tiles));
      r.top = (px, py) => L + WALL_H + ROOF.thick + shape.H(px, py) * ROOF.level;
    }
  }
  // A house's ceiling from inside: wooden boards (only seen from below) and a dark beam every
  // two rows, from wall to wall
  ceiling(floor, box, scene) {
    const g = new THREE.Group(), boards = new Builder(), beams = new Builder(), y = WALL_H - 0.01, has = new Set(floor.map(t => String(t)));
    for (const [x, z] of floor) {
      boards.wear(scene.wear?.leaksAt(x, z) ? 0.9 : 0);   // (a stain where it leaks)
      boards.box(x, y - 0.02, z, x + 1, y, z + 1, { skip: 'px nx py pz nz' });
      if ((z - box.y0) % 2 === 1) {
        const x0 = has.has(String([x - 1, z])) ? x : x + 0.02, x1 = has.has(String([x + 1, z])) ? x + 1 : x + 0.98;
        beams.box(x0, y - 0.18, z + 0.43, x1, y - 0.02, z + 0.57, { skip: 'py' });
      }
    }
    for (const [B, key] of [[boards, 'plank'], [beams, 'dark']]) if (!B.empty) { const m = B.mesh(this.mat(B.wr ? key + WORN : key)); m.castShadow = false; m.receiveShadow = false; g.add(m); }
    g.visible = false;
    return g;
  }
  // Boxes of the nearby houses (so the camera does not go behind a roof)
  houseBoxes() {
    const t = this.view.cam.target, out = [];
    for (const r of this.regions.values()) {
      const b = r.box;
      if (b.x1 < t.x - 50 || b.x0 > t.x + 50 || b.y1 < t.z - 50 || b.y0 > t.z + 50 || !r.top) continue;
      r.cam ||= { x0: b.x0 - ROOF.over, x1: b.x1 + ROOF.over, z0: b.y0 - ROOF.over, z1: b.y1 + ROOF.over, top: (x, z) => r.top(x, z), region: r };
      out.push(r.cam);
    }
    return out;
  }
  // The roofs with glass near a point, or null; and whether a point is under one of them
  panesNear(c) {
    const out = (this.panes ||= []);
    out.length = 0;
    for (const r of this.regions.values()) if (r.glass && r.top && r.box.x0 < c.x + 28 && r.box.x1 > c.x - 28 && r.box.y0 < c.z + 28 && r.box.y1 > c.z - 28) out.push(r);
    return out.length ? out : null;
  }
  underPanes(list, x, y, z) {
    for (const r of list) {
      const b = r.box;
      if (x < b.x0 || x > b.x1 || z < b.y0 || z > b.y1) continue;
      if (b.full ?? (b.full = (b.x1 - b.x0) * (b.y1 - b.y0) === r.tiles.length)) { if (y < r.top(x, z)) return true; } else if (this.regionOf.get(`${Math.floor(x)},${Math.floor(z)}`) === r.key && y < r.top(x, z)) return true;
    }
    return false;
  }
  // Is there a built floor here? (the player stands a little higher)
  floorAt(x, y) { return !!this.scene?.at('floor', Math.floor(x), Math.floor(y)); }

  // ---------- doors and houses inside ----------
  // What the outline and the aim of the cursor need (outline.js): the leaf of a door or gate as it is now, a moored boat
  // and the instances of a tree ([instanced mesh, index, part type]), or null
  doorLeaf(tile) { return this.doors.get(`${tile[0]},${tile[1]}`)?.leaf || null; }
  // (the side its leaf opens to, along the way through it: +1 or -1; doorwalk.js, to push it or pull it. Undefined if not drawn)
  doorSwing(tile) { return this.doors.get(`${tile[0]},${tile[1]}`)?.swing; }
  // What spins of the model placed at (x, y), as it turns (the wheel of a noria)
  spinningAt(x, y) {
    let out = null;
    for (const o of this.spin.children) { const p = o.userData.at; if (p && Math.abs(p[0] - x) < 1e-6 && Math.abs(p[1] - y) < 1e-6) (out ||= []).push(o); }
    return out;
  }
  boatObject(key) { for (const c of this.chunks.values()) { const b = c.boats?.get(key); if (b) return b; } return null; }
  natureParts(key) {
    for (const b of this.nature.values()) { const l = b.nat?.owners.get(key); if (l) return l; }
    return this.villageNat?.owners.get(key) || null;
  }
  // (a window about to be opened or closed, game.js windowAction: from now on its leaves are apart and swing, from how it is)
  windowSwing(tile, up, closed) {
    const k = uKey(up, ...tile);
    if (!this.liveWin.has(k)) { this.liveWin.add(k); this.winStart.set(k, closed ? 0 : 1); }
  }
  updateDoors(scene, dt) {
    for (const w of this.wins.values()) {
      const want = (w.up ? scene.storey(w.up) : scene).doorClosed(...w.tile) ? 0 : 1;
      if (Math.abs(want - w.amount) < 1e-3) continue;
      w.amount += (want - w.amount) * Math.min(1, dt * 5);
      if (Math.abs(want - w.amount) < 2e-3) w.amount = want;
      w.g.userData.setAngle(w.amount);
    }
    for (const d of this.doors.values()) {
      const want = (d.up ? scene.storey(d.up) : scene).doorClosed(...d.tile) && !(!d.up && this.passing?.has(`${d.tile[0]},${d.tile[1]}`)) ? 0 : 1;   // (passing: a neighbour goes through it, routine3d.js)
      // (the leaf casts shadow: while it turns, it goes with what moves (world.spin) and its shadow is painted every
      // frame without redoing the fixed things; at the start and at the end, the fixed things are repainted once, without
      // it and with it. The chunk's group is at the origin and unturned, so the leaf does not change place when passing
      // from one to the other)
      const box = [d.tile[0] - 1, d.tile[1] - 1, d.tile[0] + 2, d.tile[1] + 2];
      if (Math.abs(want - d.amount) < 1e-3) {
        if (d.leaf.parent === this.spin) { d.group.add(d.leaf); this.stale(true, box); }
        continue;
      }
      if (d.leaf.parent !== this.spin) { this.spin.add(d.leaf); delete d.leaf.userData.shS; this.stale(true, box); }
      d.amount += (want - d.amount) * Math.min(1, dt * 7);
      d.leaf.userData.setAngle(d.amount);
    }
  }
  updateFade(game, scene, dt) {
    // The ceiling from inside, only with the camera below it (in first person or very low): from above it does not
    // cover
    const camY = this.view.camera.position.y;
    for (const r of this.regions.values()) if (r.ceil) { const y = camY - (r.level || 0) - r.up * UP_H; r.ceil.visible = y < WALL_H && (!r.up || y > 0); }
    // The house the player is in: the roof region under their feet (if they are under cover)
    const p = game.player, up = (p && scene.upstairs?.(p.x, p.y, p.z)) || 0, inside = p && game.scene === scene && game.underRoof ? this.regionOf.get(uKey(up, Math.floor(p.x), Math.floor(p.y))) || null : null;
    const reg = inside ? this.regions.get(inside) : null;
    this.insideRegion = inside;   // (the key of their roof: whoever is under another is only seen through windows and doors; see Actors.grade)
    this.insideHouse = reg?.cam || (reg ? (this.houseBoxes(), reg.cam) : null);
    const toCam = [Math.sin(CAM.yaw), Math.cos(CAM.yaw)], N = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
    for (const [fk, mats] of this.fadeMats) {
      const [region, side] = fk.split('|');
      let goal = 1;
      if (region === inside && !closeView()) goal = side === 'roof' || side === 'top' ? 0 : N[side] && N[side][0] * toCam[0] + N[side][1] * toCam[1] > 0.12 ? 0 : 1;
      // (from inside, every storey over it: world/storey.js)
      else if (inside && region.charCodeAt(0) === 117 && !closeView()) { const u = this.regions.get(region); if (u && u.up > up && this.regionOf.get(uKey(up, ...u.tiles[0])) === inside) goal = 0; }
      const v = this.fade.get(fk) ?? 1;
      if (v === goal) continue;
      if (v === 1) this.wake(fk); else if (goal === 1) this.calmDue = performance.now() + CALM_MS;
      const o = goal > v ? Math.min(goal, v + dt * 4) : Math.max(goal, v - dt * 4);
      this.fade.set(fk, o);
      // Fully hidden: it is not painted, but it stays opaque for the shadow map (the roof casts shadow inside). Three's
      // depth material (r160, getDepthMaterial) does not copy colorWrite, opacity nor alphaHash: fading does not change the
      // shadow and there is no need to repaint the fixed things (stale) while it lasts
      for (const m of mats.values()) this.faint(m, o);
    }
    this.calm();
  }
  faint(m, o) { const on = o > 0.01; m.opacity = m.userData.base * (on ? o : 1); if (m.colorWrite !== on) { m.colorWrite = on; m.depthWrite = on && !m.transparent; } }

  // ---------- nearby lights, fires and smoke ----------
  lights() {
    const out = [];
    const dark = this.darkRegions?.size ? this.darkRegions : null;
    for (const c of this.chunks.values()) for (const l of c.lights) { if (dark && !l.flicker && dark.has(this.regionOf.get(l.tk ||= `${Math.floor(l.x)},${Math.floor(l.z)}`))) continue; out.push(l); }
    if (this.villageLights) for (const l of this.villageLights.lights) out.push(l);
    if (this.vehicleLights) for (const l of this.vehicleLights) out.push(l);   // (a vehicle's headlamps at night: one borrowed light at most, three/carlights3d.js)
    return out;
  }
  flames() {
    const out = [], dark = this.darkRegions?.size ? this.darkRegions : null;   // (the candles out with the rest of the house; the hearth's embers stay)
    for (const c of this.chunks.values()) for (const f of c.flames) { if (dark && f[3] < 0.3 && dark.has(this.regionOf.get(f[4] ||= `${Math.floor(f[0])},${Math.floor(f[2])}`))) continue; out.push(f); }
    if (this.villageLights) for (const f of this.villageLights.flames) out.push(f);
    return out;
  }
  smoke() {
    const out = [];
    for (const c of this.chunks.values()) for (const s of c.smoke) out.push(s);
    for (const r of this.regions.values()) if (r.roof) for (const s of r.roof.userData.chimneys) out.push(s);
    return out;
  }
}
// What a chunk, a block of nature (with what sticks out at the sides: crowns,
// willows) and a house (with the eave) span (world x0, z0, x1, z1), to know whether a change falls in the shadow area
// (see SunShadow.stale) (with what sticks out of the big models placed at the chunk's edge: the tavern, the animal
// houses, the waterwheel)
const chunkBox = (cx, cy) => [cx * CHUNK - 6, cy * CHUNK - 6, (cx + 1) * CHUNK + 6, (cy + 1) * CHUNK + 6];
const blockBox = b => [b.bx * NB * CHUNK - 6, b.by * NB * CHUNK - 6, (b.bx + 1) * NB * CHUNK + 6, (b.by + 1) * NB * CHUNK + 6];
const regionBox = r => [r.box.x0 - 3, r.box.y0 - 3, r.box.x1 + 3, r.box.y1 + 3];
const farBox = (fbx, fby) => [fbx * FAR_BLOCK * CHUNK, fby * FAR_BLOCK * CHUNK, (fbx + 1) * FAR_BLOCK * CHUNK, (fby + 1) * FAR_BLOCK * CHUNK];
// Key of a base material (to clone it for a region)
function matKeyOf(m) {
  const B = baseMaterials();
  if (m.userData.placeKey) return m.userData.placeKey;   // (the gable of a wall of places3d.js)
  for (const [k, v] of Object.entries(B)) { if (v === m) return k; if (k === 'roofs') for (const [rk, rv] of Object.entries(v)) if (rv === m) return 'roof:' + rk; }
  return 'stone';
}
// A footprint of the occupied tiles of each chunk of a block (if it changes, its tufts are rebuilt): how many there are
// and a sum of their positions (it does not depend on the order)
function occHashes(occ, datas) {
  const h = datas.map(() => [0, 0]);
  for (const k of occ) {
    const c = k.indexOf(','), x = +k.slice(0, c), y = +k.slice(c + 1), cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    const i = datas.findIndex(d => d[0] === cx && d[1] === cy);
    if (i >= 0) { h[i][0]++; h[i][1] = (h[i][1] + (Math.imul(x, 73856093) ^ Math.imul(y, 19349663))) | 0; }
  }
  return h.map(([n, s]) => n + ':' + s);
}
// Occupied tiles of some chunks (no grass grows there): what is built and placed, what is tilled, the crops, what is
// mown, what is dug and the places (which take 3 × 3 tiles). occ.stub: the mown or grazed ones that have nothing else
// (they carry stubble: see buildGround)
function occupied(scene, datas, today = 0) {
  const occ = new Set(), mown = [];
  for (const [cx, cy, d] of datas) {
    for (const o of d.objects.concat(d.flats, d.floors)) {
      if (o.tile && (o.layer || o.crop || o.treasure)) occ.add(`${o.tile[0]},${o.tile[1]}`);
      if (o.poi || o.fx) for (let y = Math.floor(o.fy?.[0] ?? o.y - 1.5); y < Math.ceil(o.fy?.[1] ?? o.y + 1.5); y++) for (let x = Math.floor(o.fx?.[0] ?? o.x - 1.5); x < Math.ceil(o.fx?.[1] ?? o.x + 1.5); x++) occ.add(`${x},${y}`);
    }
    for (const t of d.tilled) occ.add(`${t[0]},${t[1]}`);
    const dl = scene.delta(cx, cy);
    for (const k of Object.keys(dl?.crops || {})) occ.add(k);
    for (const [k, v] of Object.entries(dl?.mown || {})) if (today - v < GRASS_REGROW) mown.push(k);
    for (const k of Object.keys(dl?.dig || {})) occ.add(k);   // (what is dug and the piled earth: bare earth)
  }
  // (the plaza fountain: no grass under its stone and its paving, nor poking up through the bed of its basin)
  for (const o of scene.village?.objects || []) if (o.model === 'fountain') for (let y = Math.floor(o.fy[0]); y < Math.ceil(o.fy[1]); y++) for (let x = Math.floor(o.fx[0]); x < Math.ceil(o.fx[1]); x++) occ.add(`${x},${y}`);
  occ.stub = new Set(mown.filter(k => !occ.has(k)));
  for (const k of mown) occ.add(k);
  return occ;
}
// Walls and roofs of a chunk (if they change, the houses change)
// The key of a tile of the storey n floors up, in regionOf, doors and wins ('u' n times before it), and the storey of a region's key
const uKey = (n, x, y) => (n ? 'u'.repeat(n) : '') + `${x},${y}`;
const upsOf = key => { let n = 0; while (key.charCodeAt(n) === 117) n++; return n; };
const isUpper = (scene, x, y) => isDeck(scene.at?.('roof', x, y));
// The scene a roof region is drawn from: while the refit catalogue shows a new roof on some of its tiles (src/refit.js,
// scene.look.roof), a view of the scene that answers that roof there; else the scene itself (one test: no look, no cost)
function lookScene(scene, tiles) {
  const L = scene.look;
  if (!L || L.w !== scene || !L.roof.size || !tiles.some(([x, y]) => L.roof.has(`${x},${y}`))) return scene;
  return Object.create(scene, { at: { value: (layer, x, y) => (layer === 'roof' && L.roof.get(`${x},${y}`)) || scene.at(layer, x, y) } });
}
function structure(data) {
  let s = '';
  for (const o of data.objects) if (o.layer === 'roof' || (o.layer === 'placed' && PIECES[o.placed])) s += o.key + o.placed + ',';
  return s;
}

// Water lilies, stones and reeds of the village pond
function pondDecor() {
  const g = new THREE.Group(), P = village.POND, rnd = (() => { let a = 77; return () => ((a = (a * 9301 + 49297) % 233280) / 233280); })();
  const padGeo = new THREE.CircleGeometry(0.32, 16, 0.4, Math.PI * 2 - 0.5); padGeo.rotateX(-Math.PI / 2);
  const padMat = modelMat('leaf'), WY = village.HOME_H - 0.12;
  for (const [ax, ay, fl] of [[0.3, -0.2, 1], [-0.35, 0.25, 1], [0.1, 0.45, 0], [-0.5, -0.3, 0], [0.55, 0.2, 0], [-0.1, -0.5, 0]]) {
    const m = new THREE.Mesh(padGeo, padMat); m.position.set(P.x + ax * P.rx, WY + 0.012, P.y + ay * P.ry); m.rotation.y = rnd() * 6; m.receiveShadow = true; g.add(m);
    if (fl) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.12, 8, 1, true), modelMat('fruit:#ffb8d8')); f.rotation.x = Math.PI; f.position.set(m.position.x + 0.05, WY + 0.08, m.position.z); g.add(f); }
  }
  const rocks = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), modelMat('rock'), 30), o = new THREE.Object3D();
  for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2, s = 0.12 + rnd() * 0.12; o.position.set(P.x + Math.cos(a) * P.rx * 1.1, village.HOME_H + s * 0.2 - 0.02, P.y + Math.sin(a) * P.ry * 1.1); o.rotation.set(rnd(), rnd() * 6, rnd()); o.scale.set(s * 1.3, s * 0.7, s); o.updateMatrix(); rocks.setMatrixAt(i, o.matrix); }
  rocks.castShadow = rocks.receiveShadow = true; g.add(rocks);
  const reedGeo = new THREE.CylinderGeometry(0.008, 0.014, 1, 4); reedGeo.translate(0, 0.5, 0);
  const reeds = new THREE.InstancedMesh(reedGeo, modelMat('leafD'), 120);
  for (let i = 0; i < 120; i++) { const a = rnd() * Math.PI * 2, d = 0.96 + rnd() * 0.1; o.position.set(P.x + Math.cos(a) * P.rx * d + (rnd() - 0.5) * 0.12, WY, P.y + Math.sin(a) * P.ry * d + (rnd() - 0.5) * 0.12); o.rotation.set((rnd() - 0.5) * 0.25, 0, (rnd() - 0.5) * 0.25); o.scale.set(1, 0.5 + rnd() * 0.5, 1); o.updateMatrix(); reeds.setMatrixAt(i, o.matrix); }
  reeds.castShadow = true; g.add(reeds);
  return g;
}
