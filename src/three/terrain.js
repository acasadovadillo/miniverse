// The world's ground in 3D, in blocks of 4 × 4 chunks (64 tiles a side) around the camera. Each block
// is a mesh of one vertex per tile, sunk where there is water (sea, lakes, the village pond), and a
// texture painted from above with the same colours as the game's 2D ground: the biome with its palette
// for the season, its patches, and the path and the edge of the village pond. On top, a detail of blades of grass
// or of pebbles that does not repeat to the eye. The water is a mesh per block level with WATER_Y with the depth
// at each vertex (for the colour, the foam and the soft edge) and, where there is no block yet, a plane that follows the
// camera.
// The numbers (heights, biomes and pixels: ground.js) are worked out by a separate thread (genworker.js), nearest
// first; here only the meshes are made (a few per frame) and the textures uploaded. Without separate threads, it is
// worked out here little by little. The computed relief is saved in the browser (groundcache.js) and on coming back it
// comes from there at once.
import { roadList } from '../world/roads.js';
import * as THREE from 'three';
import { CHUNK } from '../world/gen.js';
import * as village from '../world/village.js';
import { BLOCK, PX, groundSmooth, blockHeights, blockNormals, edgeAt, blockColors, paintPixels } from '../world/ground.js';
import { grassDetail, soilDetail, rockDetail, meanOf } from './textures.js';
import { matBare as mat } from './geo.js';
import { PAL, SUELO_V2 } from '../arte.js';
import { ContactField, injectContact, contactKey, contactIn, CONTACT_UV, LITTER } from './contact3d.js';
import { UNDER } from '../world/undergrowth.js';
import { digGeometry, digMaterial, digShadowMaterial, poolGeometry, SD_OPEN, POOL_R } from './dig3d.js';
// (only the separate thread uses it, but it is loaded here too so index.html counts it among what it asks for again
// without cache when another version is published: what a thread loads does not show in the list of what the page
// loaded. It does nothing on loading)
import '../world/groundcache.js';
import '../world/satpixels.js';   // (the same: the maps' pictures)
import { opcion, apagada, paraHilo } from '../opciones.js';
import { WATER_Y } from '../world/biomes.js';
import { VIEW_RINGS, viewRings, viewReach2, MIRROR_ON } from '../settings.js';
import { MIRROR_PARS, MIRROR_MIX, PUDDLE_MIRROR, mirrorUniforms } from './mirror3d.js';
import { waterY } from '../world/rivers.js';

export { BLOCK };
const RADIUS = VIEW_RINGS;              // blocks round the camera's at most (as made 2, 5 × 5; by the view distance: settings.js viewRings)
export { WATER_Y };   // (the world's: planet.js)
// The weather on the ground and the water: WET, from 0 to 1, how much it has rained (it darkens the ground and makes it
// shine, and dries slowly); RAIN, from 0 to 1, how much it is raining now (the drops' circles on the water). Set by
// engine.js
export const WET = { value: 0 }, RAIN = { value: 0 };
// Reflections (three/reflect3d.js; ?reflejos=0 or ?q=low: none, and these shaders as before): how glossy the wet ground gets
// (its roughness at full wetness, set by reflect3d.js) and, on the water, the cube of what is near over the painted sky
const REFL = !apagada('reflejos') && opcion('q') !== 'low';
// (and what stands behind the water and the puddles, mirrored: mirror3d.js; not on phones, whose shaders have none of it)
const MIR = REFL && MIRROR_ON;
export const WET_GLOSS = { value: 0.42 };
// The puddles (src/puddles.js, switch ?charcos=0: none, and the ground shader as before): PUDDLE, 0..1, their level (engine.js
// sets it from game.puddles.P). Where they lie is a noise of the place, the same one puddles.js reads (puddleNoise): only on
// flat ground, not on rock or snow, nor at the water's edge; gone far off (they would shimmer)
export const PUDDLE = { value: 0 };
// (1 where winter snow lies about the player, eased: the gravel floors' puddles fade out under it, as the ground's skip its
// snowy pixels. puddles3d.js sets it from tracks.js snowy)
export const FLOOR_SNOW = { value: 0 };
const PUDDLES = !apagada('charcos');
// The light the waves focus on the bed (caustics), seen only from under the water: k, from 0 to 1 (engine.js: 0 above the
// water and at night, so above it the ground pays one uniform branch), t the time, and map the small baked pattern
// (causticMap). ?caustica=0 takes the code out of the ground shader. Docs: docs/planes/gta/PLAN-D-barras-buceo.md §4.2
export const CAUST = { k: { value: 0 }, t: { value: 0 }, map: { value: null }, u: { value: 0 } };
const CAUSTICS = !apagada('caustica');
// (u: 1 with the camera under the water, by day and by night, else 0; the shore's paint below the waterline turns to wet
// mud then, BED_GLSL. ?fondo=0: not done)
const BEDFIX = !apagada('fondo');
// The snow on the flat parts of dug earth (dig3d.js), with the season
const DIG_SNOW = { value: 0 };
// The published version (index.html's meta; in the test pages without it, none)
const VERSION = (typeof document !== 'undefined' && document.querySelector('meta[name="miniverse-version"]')?.content) || '';
const WORKERS = Math.min(2, Math.max(1, (navigator.hardwareConcurrency || 2) - 1));
// The saved relief: ?relieve=0 turns it off (everything is computed, as before) and ?relieve-max=N changes how many
// blocks are saved at most (for the tests). See opciones.js
const CACHE = !apagada('relieve'), CACHE_MAX = +opcion('relieve-max') || 1024;
const PAD_SQ = 8;                       // (padded: the side of the squares asked about whether there is anything to level)
const BUILD_MS = 3;                     // the most spent on making meshes of new blocks each frame

const allChunks = () => { const l = []; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) l.push([i, j]); return l; };

export class Terrain {
  constructor(scene) {
    this.scene = scene;
    this.blocks = new Map();      // "bx,bz" → { mesh, tex, ctx, heights, season, todo, painted }
    this.pending = new Map();     // "bx,bz" → id of the job asked of the separate thread (and still unanswered)
    this.jobs = new Map();        // id → { kind, key, worker }
    this.gen = null;
    this.season = -1;
    this.nextId = 1;
    this.arrived = [];            // blocks that have already come from the separate thread, waiting for their mesh (a few per frame)
    this.stats = { calc: 0, msCalc: 0, hits: 0, msHit: 0, built: 0, msBuild: 0, padded: 0, msPad: 0 };   // (for F3 and the bench; padded: the levelled ones)
    this.workerStats = [];
    this.group = new THREE.Group();
    scene.add(this.group);
    this.water = makeWater();
    scene.add(this.water.group);
    this.world = null;            // the game's world (to level the ground next to what is built: padK); set by engine.js
    this.padCheck = 0;
    this.padV = 0;                // how many times a block's shape has been remade (remesh: what is on top looks at padStamp)
    this.workers = this.startWorkers();
    // (the contact shadow of what is on the ground: a world texture read by the ground, the grass and the
    // house floors; it is painted in these same threads and redone where something changes. See contact3d.js)
    this.contact = new ContactField(this);
    village.onVillageChange(() => this.villageChanged());
    // (what is dug with the shovel: the world the holes made belong to and its count of changes; see applyDigs)
    this.digWorld = null; this.digV = -1; this.digMat = null;
    this.onReshape = null;        // (reports a rectangle [x0, z0, x1, z1] that changed shape: the shadows; set by engine.js)
  }
  // The separate threads (if the browser has them; if not, everything is done here)
  startWorkers() {
    if (typeof Worker === 'undefined') return [];
    try {
      const list = [];
      for (let i = 0; i < WORKERS; i++) {
        // (with the version in the address: index.html only asks again without cache for what the page loads, and this file
        // is loaded only by the thread; an old cached one with the current code might not start)
        // (and the saved-relief settings, which the thread needs on starting: it opens the database before anything is asked
        // of it)
        const extra = paraHilo(['relieve', 'suelo', 'fondo', 'caminos']) + (CACHE_MAX !== 1024 ? `&relieve-max=${CACHE_MAX}` : '');   // (and the old ground: see arte.js)
        const w = new Worker(new URL('../world/genworker.js?v=' + encodeURIComponent(VERSION) + extra, import.meta.url), { type: 'module' });
        w.onmessage = e => this.onResult(e.data, i);
        w.onerror = e => { console.warn('Suelo: el hilo aparte ha fallado; se calcula aquí', e.message); this.workers = []; this.dropAll(); };
        list.push(w);
      }
      return list;
    } catch (e) { console.warn('Suelo: sin hilo aparte', e); return []; }
  }
  villageChanged() {
    const m = { t: 'village', village: village.getVillage(), family: village.familyHouse() };
    for (const w of this.workers) w.postMessage(m);
    this.gen?.fields.clear();
    for (const b of this.blocks.values()) b.stale = true;
    this.contact.villageChanged();   // (the village houses: other shapes)
  }
  // The world changed (another game, the menu): out with everything made
  reset(gen) {
    for (const b of this.blocks.values()) this.dispose(b);
    this.blocks.clear();
    this.dropAll();
    this.contact.reset();
    this.gen = gen;
    this.season = gen.season; this.roadsV = gen.roadsV;
    // (owner: the first thread is the one that cleans what was saved from other versions of the relief)
    this.workers.forEach((w, i) => w.postMessage({ t: 'init', seed: gen.seed, village: village.getVillage(), family: village.familyHouse(), roads: roadList(gen), owner: i === 0 }));
  }
  dispose(b) { this.group.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh.material.dispose(); b.tex.dispose(); if (b.waterMesh) { this.water.group.remove(b.waterMesh); b.waterMesh.geometry.dispose(); } this.dropPit(b); }
  dropAll() {
    const byWorker = new Map();
    for (const [id, j] of this.jobs) { if (!byWorker.has(j.worker)) byWorker.set(j.worker, []); byWorker.get(j.worker).push(id); }
    for (const [w, ids] of byWorker) w.postMessage({ t: 'drop', ids });
    const maps = [...this.jobs.values()].filter(j => j.done);
    this.jobs.clear(); this.pending.clear(); this.arrived.length = 0;
    for (const j of maps) j.done(null);
  }
  workerFor(bx, bz) { return this.workers[(((bx + bz) % WORKERS) + WORKERS) % WORKERS]; }
  // (transfer: what is handed to the thread without copying it)
  ask(kind, key, pri, m, transfer) {
    const id = this.nextId++, worker = this.workerFor(m.bx, m.bz);
    this.jobs.set(id, { kind, key, worker });
    worker.postMessage({ ...m, t: kind, id, pri }, transfer || []);
    return id;
  }

  // A picture for the maps (ui/sattiles.js): kind 'sat' or 'thumb', of the chunk (cx, cy). done(m): its answer ({ bmp } or
  // { pixels }), or null if it will not come (it failed, or the world changed). Behind everything else this thread has to
  // do, in the thread that makes the ground of that chunk (its biome field is at hand). Its id, or 0 without a worker
  askMap(kind, gen, cx, cy, pri, data, done) {
    if (!this.workers.length || gen !== this.gen) return 0;
    const id = this.ask(kind, null, 1e6 + pri, { ...data, bx: Math.floor(cx / 4), bz: Math.floor(cy / 4), cx, cy });
    this.jobs.get(id).done = done;
    return id;
  }
  // Puts the blocks due around (x, z) and removes the far ones. budget: milliseconds to make new blocks
  // (it only counts without a separate thread)
  // (fill: covered, on entering or in a jump, what arrives is made with that cap per frame instead of BUILD_MS; see engine.js)
  update(gen, x, z, budget = 8, fill = 0) {
    if (gen !== this.gen) this.reset(gen);
    // The season changed: everything is repainted (little by little, starting with what is near)
    if (gen.roadsV !== this.roadsV) { this.roadsV = gen.roadsV; for (const wk of this.workers) wk.postMessage({ t: 'roads', roads: roadList(gen) }); for (const b of this.blocks.values()) b.stale = true; }
    if (gen.season !== this.season) { this.season = gen.season; for (const b of this.blocks.values()) b.stale = true; }
    DIG_SNOW.value = gen.here === 3 ? 0.55 : 0;
    // (what is dug: if something changed, here or over the network, or it is another world, the holes of the blocks it
    // touches are remade)
    const w = this.world;
    if (w?.digList && (w !== this.digWorld || w.digV !== this.digV)) { this.digWorld = w; this.digV = w.digV; for (const b of this.blocks.values()) this.applyDigs(b); }
    const bx = Math.floor(x / BLOCK), bz = Math.floor(z / BLOCK), want = [];
    const R = viewRings(), reach2 = viewReach2(false), keep2 = viewReach2(true);
    for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
      if (reach2 < Infinity) {   // (nearer or farther than as made: those the haze hides are not made)
        const x0 = (bx + dx) * BLOCK, z0 = (bz + dz) * BLOCK, ex = Math.max(x0 - x, 0, x - x0 - BLOCK), ez = Math.max(z0 - z, 0, z - z0 - BLOCK), e = ex * ex + ez * ez;
        if (e > keep2 || (e > reach2 && !this.blocks.has(`${bx + dx},${bz + dz}`))) continue;
      }
      want.push([bx + dx, bz + dz, dx * dx + dz * dz]);
    }
    want.sort((a, b) => a[2] - b[2]);
    const keep = new Set(want.map(([a, b]) => `${a},${b}`));
    for (const [k, b] of this.blocks) if (!keep.has(k)) { this.dispose(b); this.blocks.delete(k); }
    // The meshes of what has come from the separate thread, from near to far: those of the camera's 3 × 3, all at once
    // (without them play does not start: see ready); those further out, at least one per frame and up to BUILD_MS (all at
    // once with snap). If many arrive together (on loading or coming back, from the saved relief), this way a frame does not
    // stall.
    // Covered (fill), all in batches of fill ms, also those of the 3 × 3: nobody sees them and whenReady waits until they
    // are there
    const tb = performance.now(), A = this.arrived, ring = m => Math.max(Math.abs(m.bx - bx), Math.abs(m.bz - bz));
    if (A.length > 1) A.sort((a, b) => ring(a) - ring(b));
    for (let n = 0; A.length && (budget > 1e8 || !n || (!fill && ring(A[0]) <= 1) || performance.now() - tb < (fill || BUILD_MS)); n++) {
      const m = A.shift(), k = `${m.bx},${m.bz}`;
      this.pending.delete(k);
      if (!keep.has(k) || this.blocks.has(k)) continue;
      this.gen.seedBiomes(m.bx * BLOCK, m.bz * BLOCK, m.corners, m.m, m.centers, m.w);
      const t1 = performance.now(), blk = this.build(m.bx, m.bz, m.heights, m.water, m.colors, m.edge, m.normals, m.shore);
      this.stats.built++; this.stats.msBuild += performance.now() - t1;
      this.blocks.set(k, blk);
      // (its 16 texture chunks, after the blocks needed to start: see ask)
      this.repaint(blk, Math.hypot(m.bx * BLOCK + BLOCK / 2 - x, m.bz * BLOCK + BLOCK / 2 - z) / BLOCK);
    }
    // (every half second: has something been built that levels the ground of a finished block?)
    if (this.world && performance.now() > this.padCheck) { this.padCheck = performance.now() + 500; for (const b of this.blocks.values()) if (b.raw && this.padSigOf(b.bx, b.bz) !== b.padSig) this.remesh(b); }
    // (the contact shadow: looks at what changed, gathers shapes, asks the thread for them and uploads what has
    // arrived)
    this.contact.update(x, z);
    this.water.mesh.position.set(x, WATER_Y, z);
    this.farDepth(gen, x, z);
    // (the background plane only where there is no block: the shader discards what falls on a finished block)
    const U = this.water.uniforms; U.origin.value.set((bx - RADIUS) * BLOCK, (bz - RADIUS) * BLOCK);
    for (let dz = -RADIUS; dz <= RADIUS; dz++) for (let dx = -RADIUS; dx <= RADIUS; dx++) U.built.value[(dz + RADIUS) * (2 * RADIUS + 1) + dx + RADIUS] = this.blocks.has(`${bx + dx},${bz + dz}`) ? 1 : 0;
    if (this.workers.length) {
      // What is no longer needed, out of the queue; what is missing, requested (nearest first: pri)
      const drop = [];
      for (const [id, j] of this.jobs) if (!j.done && !keep.has(j.key)) { drop.push(id); this.jobs.delete(id); this.pending.delete(j.key); }
      if (drop.length) for (const w of this.workers) w.postMessage({ t: 'drop', ids: drop });
      for (const [a, b, d] of want) {
        const k = `${a},${b}`, cur = this.blocks.get(k);
        if (cur) { if (cur.stale) { cur.stale = false; this.repaint(cur, Math.sqrt(d)); } continue; }
        // (pri: the camera's -1 and those around it below 0.5, before any painting. Those of the outer ring,
        // from 1.25 to 2.1: after painting the camera's block (its paintings go from 0.5 to 1.2: see repaint) and mixed
        // with those of the rest of the 3 × 3. With nothing saved, with the paintings at their same distance the outer ring
        // took 1.7 s longer to be there (meanwhile there is a gap there with the background water) and the 3 × 3 was only
        // painted 0.4 s earlier: the shape far away matters more than the flat colour nearby for a moment)
        if (!this.pending.has(k)) this.pending.set(k, this.ask('block', k, d <= 2 ? Math.sqrt(d) - 1 : Math.sqrt(d) - 0.75, { bx: a, bz: b, season: this.season }));
      }
      return;
    }
    // Without a separate thread: first the shape (one new block per frame) and then the texture, one chunk at a time
    const t0 = performance.now();
    let built = 0;
    for (const [a, b] of want) {
      const k = `${a},${b}`, cur = this.blocks.get(k);
      if (cur) { if (cur.stale) { cur.stale = false; cur.todo = allChunks(); cur.painted = 0; } continue; }
      if (built && performance.now() - t0 > budget) break;
      const d = blockHeights(gen, a, b);
      this.blocks.set(k, this.build(a, b, d.heights, d.water, blockColors(gen, a, b, this.season), d.edge, d.normals, d.shore));
      built++;
    }
    for (const [a, b] of want) {
      const blk = this.blocks.get(`${a},${b}`);
      while (blk?.todo.length && (performance.now() - t0 < budget || budget > 1e8)) {
        const [ci, cj] = blk.todo.shift();
        this.paste(blk, ci, cj, paintPixels(gen, blk.bx * 4 + ci, blk.bz * 4 + cj, this.season));
      }
      if (performance.now() - t0 > budget && budget < 1e8) break;
    }
  }
  // How deep the water of the plane beyond the blocks is (uFarDepth: it has no depth per vertex): the mean depth of the
  // water at eight points on the ring where the blocks end, once a second, eased. Over the deep sea that is some 8 m, and
  // its colour and alpha match the deep blocks next to it (with 1 m, a lighter seam showed at 130-190 m from a high camera)
  farDepth(gen, x, z) {
    const U = this.water.uniforms, now = performance.now();
    if (now > (this.farDepthAt || 0)) {
      this.farDepthAt = now + 1000;
      const r = (viewRings() + 0.5) * BLOCK;
      let sum = 0, n = 0;
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, g = gen.groundAt(px, pz), h = g > 0 && this.world?.gen === gen ? this.world.padH(px, pz, g) : g; const lv = waterY(px, pz); if (h < lv) { sum += lv - h; n++; } }
      this.farDepthGoal = n ? Math.max(1, Math.min(8, sum / n)) : 1;
    }
    U.uFarDepth.value += ((this.farDepthGoal ?? 1) - U.uFarDepth.value) * 0.05;
  }
  // Asking the separate thread for the 16 chunks of a block's texture (after its heights: pri + 0.5)
  repaint(blk, pri) {
    blk.season = this.season; blk.painted = 0;
    for (const [ci, cj] of allChunks()) this.ask('paint', `${blk.bx},${blk.bz}`, pri + 0.5, { bx: blk.bx, bz: blk.bz, ci, cj, cx: blk.bx * 4 + ci, cy: blk.bz * 4 + cj, season: this.season });
  }
  // What the separate thread returns (if still needed). The blocks wait in arrived for update to make their mesh (and stay
  // in pending until then: the bench and the tests look at pending to know whether the ground is made)
  onResult(m, wi = 0) {
    const j = this.jobs.get(m.id);
    if (!j) return;
    this.jobs.delete(m.id);
    if (j.done) { j.done(m.t === 'fallo' ? null : m); return; }   // (a map's picture: askMap)
    const k = `${m.bx},${m.bz}`;
    if (m.t === 'fallo') { this.failed(m, k); return; }
    if (m.t === 'ao') { this.contact.result(m); return; }
    if (m.t === 'block') {
      if (m.stats) { this.workerStats[wi] = m.stats; for (const f of ['calc', 'msCalc', 'hits', 'msHit']) this.stats[f] = this.workerStats.reduce((a, s) => a + (s?.[f] || 0), 0); }
      if (this.blocks.has(k) || !this.gen) { this.pending.delete(k); return; }
      this.arrived.push(m);
    } else {
      const blk = this.blocks.get(k);
      if (!blk || blk.season !== m.season) return;
      this.paste(blk, m.ci, m.cj, m.pixels);
    }
  }
  // A job that failed in the separate thread (it should not): it is done here, so no hole is left in the ground
  failed(m, k) {
    if (m.job === 'ao') { this.contact.failed(m); return; }   // (it paints it here: see contact3d.js)
    if (!this.gen) { this.pending.delete(k); return; }
    try {
      if (m.job === 'block') {
        if (this.blocks.has(k)) { this.pending.delete(k); return; }
        const d = blockHeights(this.gen, m.bx, m.bz);
        this.arrived.push({ ...d, t: 'block', bx: m.bx, bz: m.bz, w: BLOCK, colors: blockColors(this.gen, m.bx, m.bz, this.season) });
      } else {
        const blk = this.blocks.get(k);
        if (blk && blk.season === m.season) this.paste(blk, m.ci, m.cj, paintPixels(this.gen, blk.bx * 4 + m.ci, blk.bz * 4 + m.cj, m.season));
      }
    } catch (e) { this.pending.delete(k); console.warn('Suelo: no se ha podido hacer', k, e); }
  }
  // Is the ground around (x, z) made? (so as not to start playing over the void)
  ready(x, z) {
    const bx = Math.floor(x / BLOCK), bz = Math.floor(z / BLOCK);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (!this.blocks.has(`${bx + dx},${bz + dz}`)) return false;
    return true;
  }

  // A block's mesh with its heights and, to begin with, each chunk the mean colour of its biome (colors: 16 × rgb)
  // The heights levelled next to what is built (raw: the world's, with the water and the relief; edge: their ring), and
  // their normals, which are remade with the ring levelled alike (so the edge stays seamless). With nothing built
  // nearby (the usual case), the same heights and the normals that come from the separate thread
  // padK is expensive (it looks at what is built and at the 9-chunk places), so it is asked per square of PAD_SQ tiles
  // (padNear) and only checked vertex by vertex in those with something near; in the others it is 1 (the whole relief),
  // exactly what padK would give. If in the end nothing was levelled, the thread's normals hold
  padded(bx, bz, raw, edge, normals) {
    const w = this.world, n = BLOCK + 1, x0 = bx * BLOCK, z0 = bz * BLOCK;
    const plain = () => ({ heights: raw.slice(), normals: normals || blockNormals(raw, edge, n) });
    if (!w?.padK || (w.padNear && !w.padNear(x0, z0, x0 + BLOCK, z0 + BLOCK))) return plain();   // (nothing built nor any place nearby)
    const t0 = performance.now(), out = raw.slice(), e = edge.slice(), S = PAD_SQ;
    let any = false;
    // (the block's vertices and their ring: from -1 to n on each side, without the ring's four corners)
    for (let sj = -1; sj <= n; sj += S) for (let si = -1; si <= n; si += S) {
      const i1 = Math.min(n, si + S - 1), j1 = Math.min(n, sj + S - 1);
      if (w.padNear && !w.padNear(x0 + si, z0 + sj, x0 + i1, z0 + j1)) continue;
      for (let j = sj; j <= j1; j++) for (let i = si; i <= i1; i++) {
        const ii = i < 0 || i === n, jj = j < 0 || j === n;
        if (ii && jj) continue;
        const H = ii || jj ? e : out, v = ii || jj ? edgeAt(n, i, j) : j * n + i;
        if (H[v] <= 0.01) continue;
        const h = w.padH(x0 + i, z0 + j, H[v]);
        if (h !== H[v]) { H[v] = h; any = true; }
      }
    }
    this.stats.padded++; this.stats.msPad += performance.now() - t0;
    if (!any) return { heights: out, normals: normals || blockNormals(raw, edge, n) };
    return { heights: out, normals: blockNormals(out, e, n) };
  }
  padSigOf(bx, bz) { return this.world?.padSig ? this.world.padSig(bx * BLOCK, bz * BLOCK, (bx + 1) * BLOCK, (bz + 1) * BLOCK) : ''; }
  // The levelling with which heightAt now gives the height of a rectangle: per block, its mesh's, or this moment's if
  // it does not have one yet (heightAt works it out at once). What sits on top (nature, the bushes) is remade when it
  // changes: so it does not keep the old heights while the mesh waits for padCheck, nor lag behind when it finally changes
  padStamp(x0, z0, x1, z1) {
    let s = '';
    for (let bz = Math.floor(z0 / BLOCK); bz <= Math.floor((z1 - 1) / BLOCK); bz++) for (let bx = Math.floor(x0 / BLOCK); bx <= Math.floor((x1 - 1) / BLOCK); bx++) {
      const b = this.blocks.get(`${bx},${bz}`);
      s += (b ? b.padSig : this.padSigOf(bx, bz)) + ';';
    }
    return s;
  }
  // Remaking a block's shape (someone built nearby: the ground is levelled or goes back to its height)
  remesh(b) {
    const p = this.padded(b.bx, b.bz, b.raw, b.edge, b.normals0);
    b.heights = p.heights; b.padSig = this.padSigOf(b.bx, b.bz); this.padV++;
    const geo = b.mesh.geometry, pos = geo.attributes.position, nor = geo.attributes.normal;
    for (let v = 0; v < pos.count; v++) pos.setY(v, b.heights[v]);
    nor.array.set(p.normals);
    pos.needsUpdate = nor.needsUpdate = true; geo.computeBoundingSphere();
    this.applyDigs(b);   // (the holes' walls reach the mesh's corners: with it)
  }

  // ---------- what is dug with the shovel ----------
  // A block's holes and heaps of earth (see scenes.js, digH, and dig3d.js): the ground mesh leaves undrawn
  // the touched tiles (their two triangles out of the index list; only what is left is drawn) and another mesh puts their
  // flat floor and their walls. It is remade if what is touched in the block or its edge changes (the walls toward the next
  // block) or its levelling. With nothing touched nearby, it is not even looked at
  // What is dug and has filled with water (scenes.js, reflood) carries its water on top (poolGeometry in dig3d.js), with the
  // same material as the block's; the block's water leaves the dug tiles undrawn, like the ground, and next to what has
  // filled its shore stays open (no foam: the water goes on along the channel)
  applyDigs(b) {
    const w = this.world, list = w?.digList ? w.digList(b.x0 - 1, b.z0 - 1, b.x0 + BLOCK + 1, b.z0 + BLOCK + 1) : [];
    const wet = w?.floodAt ? (x, y) => w.floodAt(x, y) !== undefined : () => false;
    let sig = list.length ? list.map(([x, y, k]) => `${x},${y},${k}${wet(x, y) ? 'w' : ''}`).join(';') + '|' + b.padSig : '';
    // (with water in the block, also what is beyond its edge, as far as poolGeometry looks for the walls: POOL_R. If what is
    // dug there or its water changes, the distance to the wall and the bank the sheet reflects change)
    const R = POOL_R + 1;
    if (list.some(([x, y]) => x >= b.x0 && x < b.x0 + BLOCK && y >= b.z0 && y < b.z0 + BLOCK && wet(x, y))) sig += '|' + w.digList(b.x0 - R, b.z0 - R, b.x0 + BLOCK + R, b.z0 + BLOCK + R).map(([x, y, k]) => `${x},${y},${k}${wet(x, y) ? 'w' : ''}`).join(';');
    if (sig === (b.digSig || '')) return;
    b.digSig = sig;
    const own = list.filter(([x, y]) => x >= b.x0 && x < b.x0 + BLOCK && y >= b.z0 && y < b.z0 + BLOCK);
    // (the indices: the usual ones, without those of the touched tiles)
    const geo = b.mesh.geometry, idx = geo.index, a = idx.array, n = b.n, holes = new Set(own.map(([x, y]) => (y - b.z0) * BLOCK + x - b.x0));
    let q = 0;
    for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) {
      if (holes.has(j * BLOCK + i)) continue;
      const v = j * n + i;
      a[q++] = v; a[q++] = v + n; a[q++] = v + 1; a[q++] = v + 1; a[q++] = v + n; a[q++] = v + n + 1;
    }
    geo.setDrawRange(0, q); idx.needsUpdate = true;
    this.openWater(b, holes, list.filter(([x, y]) => wet(x, y)));
    this.dropPit(b);
    const pg = own.length ? digGeometry(own, b.x0, b.z0, n, b.heights, (x, y) => w.digH(x, y), wet) : null;
    const pool = own.some(([x, y]) => wet(x, y)) ? poolGeometry(own.filter(([x, y]) => wet(x, y)), b.x0, b.z0, n, b.heights, b.waterMesh?.geometry.attributes.shore.array || null, w) : null;
    if (pool) {
      const m = new THREE.Mesh(pool, this.water.pool);
      m.renderOrder = 2; m.receiveShadow = true; m.matrixAutoUpdate = false;
      this.water.group.add(m); b.pool = m;
    }
    if (pg) {
      const m = new THREE.Mesh(pg.geo, this.digMaterial());
      m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false;
      this.group.add(m); b.pit = m;
      if (pg.shadow) {
        const sm = new THREE.Mesh(pg.shadow, this.digShade ||= digShadowMaterial());
        sm.castShadow = true; sm.matrixAutoUpdate = false;
        this.group.add(sm); b.pitShade = sm;
      }
    }
    this.onReshape?.([b.x0, b.z0, b.x0 + BLOCK, b.z0 + BLOCK]);
  }
  // The block's water without the dug tiles (holes: their number in the block) and, at the corners of what has filled
  // (flooded: [[tx, ty]], of the block and its edge), with the shore open: no foam nor transparent edge, like the open
  // sea (SD_OPEN), to stay seamless with the water of what is dug (poolGeometry reads this same shore at those
  // corners). The previous one is kept to go back to it (shore0)
  openWater(b, holes, flooded) {
    const wm = b.waterMesh;
    if (!wm) return;
    const geo = wm.geometry, ia = geo.index.array, q = waterIndex(ia, wm.userData.cells, b.n, holes);
    geo.setDrawRange(0, q); geo.index.needsUpdate = true;
    const sh = geo.attributes.shore, a = sh.array, n = b.n;
    if (!flooded.length && !b.shore0) return;
    b.shore0 ||= a.slice();
    a.set(b.shore0);
    // (only the corners that are in the water, those poolGeometry takes from here: opening the land ones too, the river's
    // shore by the channel's mouth was cut into a wedge, from its foam to nothing along a straight edge)
    for (const [x, y] of flooded) for (const [cx, cy] of [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]]) {
      const i = cx - b.x0, j = cy - b.z0, v = j * n + i;
      if (i >= 0 && i < n && j >= 0 && j < n && b.heights[v] < waterY(cx, cy) && a[v * 4] < SD_OPEN) a[v * 4] = SD_OPEN;
    }
    sh.needsUpdate = true;
    if (!flooded.length) b.shore0 = null;
  }
  dropPit(b) {
    for (const k of ['pit', 'pitShade', 'pool']) if (b[k]) { b[k].parent?.remove(b[k]); b[k].geometry.dispose(); b[k] = null; }
  }
  digMaterial() {
    if (!this.digMat) this.digMat = digMaterial(WET, DIG_SNOW);
    else this.digMat.userData.tone();   // (the earth's photo may have arrived later: its mean)
    return this.digMat;
  }
  // edge: the ring of heights around (ground.js: blockHeights) and normals: the unlevelled normals (if they do not come,
  // they are computed); shore: the shore of each water vertex (ground.js: blockShore)
  build(bx, bz, raw, water, colors, edge, normals, shore) {
    const x0 = bx * BLOCK, z0 = bz * BLOCK, n = BLOCK + 1, { heights, normals: nor } = this.padded(bx, bz, raw, edge, normals);
    const pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const v = j * n + i;
      pos[v * 3] = x0 + i; pos[v * 3 + 1] = heights[v]; pos[v * 3 + 2] = z0 + j;
      uv[v * 2] = i / BLOCK; uv[v * 2 + 1] = 1 - j / BLOCK;
    }
    const idx = new Uint16Array(BLOCK * BLOCK * 6);   // (65 × 65 vertices: they fit in 16 bits, and it takes half the space)
    let q = 0;
    for (let j = 0; j < BLOCK; j++) for (let i = 0; i < BLOCK; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.computeBoundingSphere();
    const W = BLOCK * PX, c = document.createElement('canvas');
    c.width = c.height = W;
    const g = c.getContext('2d');
    for (let cj = 0; cj < 4; cj++) for (let ci = 0; ci < 4; ci++) {
      const o = (cj * 4 + ci) * 3;
      g.fillStyle = `rgb(${colors[o]},${colors[o + 1]},${colors[o + 2]})`; g.fillRect(ci * CHUNK * PX, cj * CHUNK * PX, CHUNK * PX, CHUNK * PX);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    const mesh = new THREE.Mesh(geo, groundMaterial(tex));
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    this.group.add(mesh);
    const waterMesh = water ? this.buildWater(pos, raw, n, shore, bx * BLOCK, bz * BLOCK) : null;
    // (normals0: the unlevelled ones, for when what is built is removed; apart from the mesh's, which remesh changes)
    const blk = { mesh, tex, ctx: g, heights, raw, edge, normals0: nor === normals ? normals.slice() : normals, padSig: this.padSigOf(bx, bz), x0, z0, n, bx, bz, season: this.season, todo: allChunks(), painted: 0, waterMesh };
    this.contact.added(blk);   // (its slot of the contact shadow, blank, and its 16 chunks to paint)
    this.applyDigs(blk);
    return blk;
  }
  // A dummy piece of ground and one of water, with their materials and the same attributes as the real ones: to compile
  // their programs before the first block comes from the other thread (see engine.js, prepare). They are never let go:
  // with them the programs would be let go too, if no block uses them yet
  proxies() {
    if (this.proxyGroup) return this.proxyGroup;
    const g = new THREE.Group(), geo = new THREE.BufferGeometry(), c = document.createElement('canvas');
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(6), 2));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3));
    c.width = c.height = 4;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = THREE.LinearMipmapLinearFilter;
    const ground = new THREE.Mesh(geo, groundMaterial(tex));
    ground.receiveShadow = true;
    const wgeo = new THREE.BufferGeometry();
    wgeo.setAttribute('position', geo.attributes.position); wgeo.setAttribute('normal', geo.attributes.normal);
    wgeo.setAttribute('depth', new THREE.BufferAttribute(new Float32Array(3), 1)); wgeo.setAttribute('shore', new THREE.BufferAttribute(new Float32Array(12), 4));
    const water = new THREE.Mesh(wgeo, this.water.material), pool = new THREE.Mesh(wgeo, this.water.pool);
    water.receiveShadow = pool.receiveShadow = true;
    // (and the dug earth, with its colour per vertex: the first hole does not wait to compile)
    const dgeo = new THREE.BufferGeometry();
    dgeo.setAttribute('position', geo.attributes.position); dgeo.setAttribute('normal', geo.attributes.normal); dgeo.setAttribute('uv', geo.attributes.uv);
    dgeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(9).fill(1), 3));
    dgeo.setAttribute('sky', new THREE.BufferAttribute(new Float32Array(3).fill(1), 1)); dgeo.setAttribute('wet', new THREE.BufferAttribute(new Float32Array(3), 1));
    const dug = new THREE.Mesh(dgeo, this.digMaterial());
    dug.castShadow = dug.receiveShadow = true;
    g.add(ground, water, pool, dug);
    return (this.proxyGroup = g);
  }
  // The block's water: the same grid level with WATER_Y, with how much ground is below at each vertex (depth), the
  // shore (shore: the distance in metres, > 0 in the water, which way the deep part and the high part of the shore lie), and only the tiles
  // that touch water. Without the shore (it should not happen: a separate thread of another version), one that resembles it, taken from the
  // depth: without it the shader reads 0 and the water would not be seen
  // (cells: the tiles with water, to remove the dug ones later: see applyDigs)
  buildWater(pos, heights, n, shore, x0 = 0, z0 = 0) {
    const wpos = new Float32Array(n * n * 3), depth = new Float32Array(n * n), nor = new Float32Array(n * n * 3), cells = [];
    for (let v = 0; v < n * n; v++) { wpos[v * 3] = pos[v * 3]; const lv = waterY(x0 + v % n, z0 + Math.floor(v / n)); wpos[v * 3 + 1] = lv; wpos[v * 3 + 2] = pos[v * 3 + 2]; depth[v] = lv - heights[v]; nor[v * 3 + 1] = 1; }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
      const a = j * n + i, b = a + 1, c = a + n, d = c + 1;
      if (depth[a] > 0 || depth[b] > 0 || depth[c] > 0 || depth[d] > 0) cells.push(j * (n - 1) + i);
    }
    if (!cells.length) return null;
    const idx = new Uint16Array(cells.length * 6);
    waterIndex(idx, cells, n, null);
    if (!shore || shore.length !== n * n * 4) { shore = new Float32Array(n * n * 4); for (let v = 0; v < n * n; v++) shore[v * 4] = depth[v] > 0 ? 0.4 + depth[v] * 3 : depth[v] * 4; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(wpos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    geo.setAttribute('shore', new THREE.BufferAttribute(shore, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, this.water.material);
    m.renderOrder = 2;
    m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    m.userData.cells = cells;
    this.water.group.add(m);
    return m;
  }
  // Puts a chunk's pixels into its block's texture; it is uploaded to the graphics card when all 16 are there (and, so
  // what is near does not wait, also at the fourth)
  paste(blk, ci, cj, pixels) {
    const N = CHUNK * PX;
    blk.ctx.putImageData(new ImageData(pixels, N, N), ci * N, cj * N);
    blk.painted++;
    if (blk.painted === 4 || blk.painted === 16) blk.tex.needsUpdate = true;
  }

  // The ground's height at (x, z): the mesh's if its block is made; if not, the unsmoothed one from the depth
  heightAt(x, z) {
    const b = this.blocks.get(`${Math.floor(x / BLOCK)},${Math.floor(z / BLOCK)}`);
    if (!b) return this.gen ? groundSmooth(this.gen, x, z, this.world) : 0;   // (no block yet: the same, worked out here)
    const u = x - b.x0, v = z - b.z0, i = Math.min(BLOCK - 1, Math.floor(u)), j = Math.min(BLOCK - 1, Math.floor(v)), fu = u - i, fv = v - j, H = b.heights, n = b.n;
    const a = H[j * n + i], bb = H[j * n + i + 1], c = H[(j + 1) * n + i], d = H[(j + 1) * n + i + 1];
    // (each tile is two triangles: a-c-b and b-c-d)
    return fu + fv <= 1 ? a + (bb - a) * fu + (c - a) * fv : d + (c - d) * (1 - fu) + (bb - d) * (1 - fv);
  }
  // The tile (tx, tz) as heightAt reads it, for whoever asks for many points of the same few tiles (engine.js camGround): its
  // block's corner and its four heights into out at o. false while its block is not made
  tileAt(tx, tz, out, o) {
    const b = this.blocks.get(`${Math.floor(tx / BLOCK)},${Math.floor(tz / BLOCK)}`);
    if (!b) return false;
    const H = b.heights, n = b.n, at = (tz - b.z0) * n + tx - b.x0;
    out[o] = b.x0; out[o + 1] = b.z0; out[o + 2] = H[at]; out[o + 3] = H[at + 1]; out[o + 4] = H[at + n]; out[o + 5] = H[at + n + 1];
    return true;
  }
}

// The indices of a block's water: two triangles per tile with water (cells: their number in the block), without those in
// holes (the dug ones; or none). Returns how many it wrote
function waterIndex(idx, cells, n, holes) {
  let q = 0;
  for (const c of cells) {
    if (holes?.has(c)) continue;
    const i = c % (n - 1), a = (c - i) / (n - 1) * n + i;
    idx[q++] = a; idx[q++] = a + n; idx[q++] = a + 1; idx[q++] = a + 1; idx[q++] = a + n; idx[q++] = a + n + 1;
  }
  return q;
}

// The ground material: the block's texture with the detail of grass blades (on green) or of pebbles (on earth,
// sand and snow), at two scales; on steep slopes, rock, and on medium ones the earth shows. With ?suelo=0, the old one
let DETAIL;
// (the detail textures, once for all blocks; engine.js loads them ahead in the menu, with the photos already here)
export const groundDetail = () => (DETAIL ||= { grass: { value: grassDetail() }, soil: { value: soilDetail() }, rock: { value: SUELO_V2 ? null : rockDetail() }, rockCol: { value: new THREE.Color(PAL.suelo.roca) } });
// (what multiplies the ground's colour at the end: the knob to calibrate it without touching the light or the tone
// curve)
export const GROUND_GAIN = { value: 1.0 };
// The floors of the homes that are open (cityrooms3d.js): inside them the ground is not drawn. Up to four: [corner, axis], [from, to, depth]
const FLOORS = 4, FLOOR_A = { value: Array.from({ length: FLOORS }, () => new THREE.Vector4()) }, FLOOR_B = { value: Array.from({ length: FLOORS }, () => new THREE.Vector4()) }, FLOOR_N = { value: 0 };
export function setFloors(list, at) { let n = 0; for (const o of list) if (o.home && o.drawn && n < FLOORS) { FLOOR_A.value[n].set(at.x + o.x, at.y + o.y, o.ux, o.uy); FLOOR_B.value[n++].set(o.i0 + 0.02, o.i1 - 0.02, o.d, 0); } FLOOR_N.value = n; }
const FLOOR_GLSL = `for (int i = 0; i < ${FLOORS}; i++) { if (i >= uFloorN) break; vec2 fd = vGP.xz - uFloorA[i].xy; float fs = dot(fd, uFloorA[i].zw), fq = dot(fd, vec2(uFloorA[i].w, -uFloorA[i].z)); if (fs > uFloorB[i].x && fs < uFloorB[i].y && fq > 0.0 && fq < uFloorB[i].z) discard; }\n`;
function groundMaterial(map) {
  const m = mat({ roughness: 0.96, map }), D = groundDetail();
  m.customProgramCacheKey = () => contactKey(SUELO_V2 ? 'suelo-mojado' : PUDDLES ? 'suelo-v3-charcos-d' : 'suelo-v3-d');
  m.onBeforeCompile = (sh, r) => {
    // (the contact shadow: it reads the world position the detail already declares, without another varying. Only in
    // the game's renderer; the order with what is below does not matter, each one leaves '#include <common>' before its
    // own)
    injectContact(sh, r, 'frag', SUELO_V2 ? 'vWorld' : 'vGP.xz');
    sh.uniforms.grassMap = D.grass; sh.uniforms.soilMap = D.soil; sh.uniforms.uWet = WET;
    if (REFL) sh.uniforms.uWetGloss = WET_GLOSS;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uWet;${REFL ? '\nuniform float uWetGloss;' : ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n        roughnessFactor = mix(roughnessFactor, ${REFL ? 'uWetGloss' : '0.42'}, uWet * 0.75);   // (mojado: brilla un poco)`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n        diffuseColor.rgb *= 1.0 - 0.24 * uWet;   // (y más oscuro)');
    if (SUELO_V2) { oldDetail(sh); return; }
    sh.uniforms.uFloorA = FLOOR_A; sh.uniforms.uFloorB = FLOOR_B; sh.uniforms.uFloorN = FLOOR_N;
    sh.uniforms.rockMap = D.rock; sh.uniforms.rockCol = D.rockCol; sh.uniforms.uGain = GROUND_GAIN;
    if (CAUSTICS) { CAUST.map.value ||= causticMap(); sh.uniforms.uCaust = CAUST.k; sh.uniforms.uCaustT = CAUST.t; sh.uniforms.caustMap = CAUST.map; }
    if (BEDFIX) sh.uniforms.uUnder = CAUST.u;
    if (PUDDLES) {
      sh.uniforms.uPud = PUDDLE;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uPud;')
        .replace('#include <normal_fragment_begin>', 'roughnessFactor = mix(roughnessFactor, 0.05, pudK);   // (a puddle: a mirror of the sky)\n#include <normal_fragment_begin>');
      if (MIR) puddleMirror(sh, 'vGP');
    }
    const lit = UNDER && contactIn(r);
    if (lit) { sh.uniforms.uLitter = LITTER; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLitter;'); }
    // (the mean of each detail, from its canvas or its photo, when it arrives: see meanOf. It is read when the uniforms
    // are uploaded, so it follows the photo without each pixel reading the last mipmap)
    sh.uniforms.uMean = (D.mean ||= { get value() { return (this.v ||= new THREE.Vector3()).set(meanOf(D.grass.value), meanOf(D.soil.value), meanOf(D.rock.value)); } });
    // (the position and the normal in the world, for the detail and to know how much slope there is)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGP;\nvarying vec3 vGN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGN = mat3(modelMatrix) * objectNormal;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec4 uFloorA[4];\nuniform vec4 uFloorB[4];\nuniform int uFloorN;\nuniform sampler2D grassMap;\nuniform sampler2D soilMap;\nuniform sampler2D rockMap;\nuniform vec3 rockCol;\nuniform float uGain;\nuniform vec3 uMean;\nvarying vec3 vGP;\nvarying vec3 vGN;\n' + NOISE + (CAUSTICS ? 'uniform float uCaust;\nuniform float uCaustT;\nuniform sampler2D caustMap;\n' : '') + (BEDFIX ? 'uniform float uUnder;\n' : ''))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n        roughnessFactor = mix(roughnessFactor, 0.82, rockK);   // (la roca, algo menos mate)')
      .replace('#include <map_fragment>', `${FLOOR_GLSL}#include <map_fragment>
        vec3 base = diffuseColor.rgb;
        // (what is laid in the city, by the alpha of its paint, ground.js: urb 1 slabs or tarmac, tarK 1 tarmac)
        float urb = 1.0 - smoothstep(0.93, 0.985, sampledDiffuseColor.a), tarK = 1.0 - smoothstep(0.85, 0.91, sampledDiffuseColor.a);
        // (lo verde: que no sea más rojo que verde ni tan azul)
        float green = smoothstep(-0.035, 0.015, base.g - base.r) * smoothstep(0.01, 0.06, base.g - base.b);
        vec2 P = vGP.xz;
        // El detalle, dividido por su media (uMean: la de lo que tenga en ese momento, el lienzo o la foto, cuando llega). Así
        // no aclara ni oscurece el color del suelo, solo le da grano
        float mG = uMean.x, mS = uMean.y;
        float g1 = texture2D(grassMap, P * 0.55).r / mG, g2 = texture2D(grassMap, mat2(0.8, -0.6, 0.6, 0.8) * P * 0.13 + 0.37).r / mG;
        float s1 = texture2D(soilMap, P * 0.6).r / mS, s2 = texture2D(soilMap, P * 0.11 + 0.71).r / mS;
        // La cuesta: de 32° a 38°, roca (con nieve, de 43° a 49°: la nieve se queda en lo que no es pared), con el borde roto
        // por un ruido; y de 14° a 30° la hierba clarea y asoma la tierra. Bajo el agua no hay roca (no
        // tapa el fondo que pinta ground.js). La nieve, por el color: clara y sin croma
        vec3 nW = normalize(vGN);
        float lum = dot(base, vec3(0.2126, 0.7152, 0.0722)), chroma = max(base.r, max(base.g, base.b)) - min(base.r, min(base.g, base.b));
        float snowy = smoothstep(0.40, 0.60, lum) * (1.0 - smoothstep(0.05, 0.14, chroma));
        // (el borde, roto con un ruido propio: el de las texturas lo promedian las mipmaps según la distancia, y con él solo, el
        // contorno de la roca cambiaba de forma al acercarse o girar. Este, de manchas de unos 3 m y de 1 m (giradas, para que
        // no se note su rejilla), es el mismo de cerca y de lejos, y es el que decide dónde va el borde; solo se apaga muy
        // lejos, donde un píxel ya abarca más que sus manchas, para que no centellee. Por la distancia y no por lo que mide un
        // píxel (dFdx), que cambia de golpe de un triángulo a otro. Encima, el grano de la tierra y de la hierba (s2 y g2, de
        // media 1) lo deshilacha de cerca, como antes; de lejos se va, pero el borde se queda donde estaba)
        vec3 dPx = dFdx(vGP), dPy = dFdy(vGP);
        float far = distance(vGP, cameraPosition);
        float ny = nW.y + (gNoise(P * 0.35) - 0.5) * 0.18 * (1.0 - smoothstep(500.0, 1000.0, far))
          + (gNoise(mat2(0.8, -0.6, 0.6, 0.8) * P * 1.1 + 7.3) - 0.5) * 0.1 * (1.0 - smoothstep(160.0, 320.0, far))
          + (s2 - 1.0) * 0.2 + (g2 - 1.0) * 0.08;
        float rockK = smoothstep(0.85 - 0.13 * snowy, 0.79 - 0.12 * snowy, ny) * smoothstep(-0.02, 0.12, vGP.y);
        float mid = smoothstep(0.97, 0.86, ny) * (1.0 - rockK);
        float dG = (1.0 + 0.8 * (g1 - 1.0)) * (1.0 + 0.45 * (g2 - 1.0)), dS = (1.0 + 0.75 * (s1 - 1.0)) * (1.0 + 0.3 * (s2 - 1.0));
        diffuseColor.rgb = base * mix(mix(dS, dG, green * (1.0 - 0.55 * mid)), 1.0 + (0.2 + 0.25 * tarK) * (s1 - 1.0), urb) * uGain;
        if (urb > 0.5 && tarK < 0.5) {   // (the joints of the slabs, near the camera)
          vec2 jq = abs(fract((P - floor(cameraPosition.xz / 2048.0) * 2048.0) * 2.0) - 0.5), jw = fwidth(P) * 2.0;
          float jl = 0.5 - max(jq.x, jq.y);
          diffuseColor.rgb *= 1.0 - 0.3 * (1.0 - smoothstep(0.012, 0.03 + max(jw.x, jw.y), jl)) * (1.0 - smoothstep(9.0, 26.0, far));
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.02, 0.93, 0.80) * 0.9, mid * green * 0.5);
${lit ? LITTER_GLSL : ''}
${PEBBLE_GLSL}
        // (los cambios del sitio entre píxeles, dPx y dPy, van fuera del if: dentro, con unos píxeles sí y otros no, la gráfica
        // no los sabe)
        if (rockK > 0.002) {
          // (la roca, proyectada en los tres planos según hacia dónde mire la cuesta, para que no se estire; encima,
          // bloques grandes vistos desde arriba y estratos: el ruido de tierra estirado en horizontal. Toma un poco del color
          // del bioma, más cálida en el desierto; con nieve, más fría y con nieve en los salientes que miran arriba)
          vec3 aN = abs(nW), w3 = aN * aN * aN;
          w3 /= w3.x + w3.y + w3.z;
          float mR = uMean.z;
          float r1 = (w3.x * textureGrad(rockMap, vGP.zy * 0.5, dPx.zy * 0.5, dPy.zy * 0.5).r + w3.y * textureGrad(rockMap, P * 0.5, dPx.xz * 0.5, dPy.xz * 0.5).r
            + w3.z * textureGrad(rockMap, vGP.xy * 0.5, dPx.xy * 0.5, dPy.xy * 0.5).r) / mR;
          float r3 = textureGrad(rockMap, P * 0.09 + 0.5, dPx.xz * 0.09, dPy.xz * 0.09).r / mR;
          // (los estratos, en las dos paredes de la proyección: con uno solo, (x + z), en las que miran a (1, 0, 1) no cambiaba a lo
          // largo de la pared y salían rayas rectas. Solo donde hay pared: en lo más tendido apenas se ven, y se apagan poco a
          // poco antes de dejar de leerlos, para que no quede una raya en el sitio del corte)
          float st = 1.0;
          if (w3.y < 0.9) {
            float sA = textureGrad(soilMap, vec2(vGP.z * 0.08, vGP.y * 0.35), vec2(dPx.z * 0.08, dPx.y * 0.35), vec2(dPy.z * 0.08, dPy.y * 0.35)).r;
            float sB = textureGrad(soilMap, vec2(vGP.x * 0.08, vGP.y * 0.35), vec2(dPx.x * 0.08, dPx.y * 0.35), vec2(dPy.x * 0.08, dPy.y * 0.35)).r;
            st = 1.0 + (mix(sB, sA, w3.x / (w3.x + w3.z + 1e-4)) / mS - 1.0) * (1.0 - w3.y) * smoothstep(0.9, 0.75, w3.y);
          }
          vec3 rock = mix(rockCol * 0.9, base * 0.8, 0.22 * (1.0 - snowy)) * max(0.25, (1.0 + 1.0 * (r1 - 1.0)) * (1.0 + 1.3 * (r3 - 1.0)) * (1.0 + 0.6 * (st - 1.0)));
          rock = mix(rock, rock * vec3(0.9, 0.95, 1.02), snowy);
          rock = mix(rock, base, snowy * 0.75 * smoothstep(0.62, 0.7, ny + (r1 - 1.0) * 0.6));
          diffuseColor.rgb = mix(diffuseColor.rgb, rock, rockK);
        }${BEDFIX ? BED_GLSL : ''}${CAUSTICS ? CAUSTIC_GLSL : ''}${PUDDLES ? PUDDLE_GLSL : ''}`);
  };
  return m;
}
// The stones of the gravel (the beds of the rivers, the bare rock's scree: what is grey, without being snow), near the camera: rounded
// pebbles of some 10 cm and, between them, cobbles of 35, each of its own tone, with the dark of the gaps. Further off, their mean
const PEBBLE_GLSL = `
        float gvK = (1.0 - urb) * (1.0 - smoothstep(0.065, 0.10, chroma)) * (1.0 - snowy) * (1.0 - rockK) * smoothstep(0.10, 0.16, lum) * (1.0 - smoothstep(22.0, 55.0, far));
        if (gvK > 0.01) {
          vec2 Q = P - floor(cameraPosition.xz / 2048.0) * 2048.0;
          float st2 = 1.0;
          for (int l = 0; l < 2; l++) {
            vec2 q = l == 0 ? Q * 9.0 : mat2(0.8, -0.6, 0.6, 0.8) * Q * 2.9, ci = floor(q), cf = fract(q);
            float bd = 9.0, bh = 0.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
              vec2 o = vec2(float(i), float(j)), c = ci + o; float h = gHash(c);
              vec2 d = o + 0.5 + (vec2(h, gHash(c + 17.3)) - 0.5) * 0.7 - cf; float e = dot(d, d) * (0.8 + 0.6 * fract(h * 7.0));
              if (e < bd) { bd = e; bh = fract(h * 13.0); }
            }
            float in1 = 1.0 - smoothstep(0.12, 0.30, bd);
            if (l == 0) st2 = mix(0.62, 0.78 + 0.55 * bh, in1); else if (bh > 0.62) st2 = mix(st2, mix(0.6, 0.95 + 0.5 * (bh - 0.62) / 0.38, 1.0 - smoothstep(0.10, 0.2, bd)), 1.0 - smoothstep(0.16, 0.24, bd));
          }
          diffuseColor.rgb *= mix(1.0, st2, gvK);
        }`;
// The floor of the woods: under the crowns (the canopy of the contact shadow's texture, with its edge broken by a noise) the green
// gives way to fallen leaves, rotten ones and bare earth, in flecks; and round the foot of each trunk or rock (its contact), earth.
// At any distance the same, so the near and the far woods match. One read of a small texture; no new program
const LITTER_GLSL = `
        {
          vec2 lG = texture2D(uContact, P * ${CONTACT_UV}).rg;
          if (lG.r + lG.g < 1.98) {   // (nothing to work out in the open)
          float lN = gNoise(P * 0.7 + 11.0), lF = smoothstep(0.35, 0.75, (s1 - 1.0) * 0.9 + gNoise(P * 3.1) * 0.6 + 0.25 * g1 - 0.05);
          float lK = smoothstep(0.04, 0.24, (1.0 - lG.g) * uCK.w + (lN - 0.5) * 0.22 * smoothstep(0.0, 0.08, 1.0 - lG.g)) * (1.0 - rockK) * (1.0 - snowy) * smoothstep(0.0, 0.25, vGP.y);
          float lT = smoothstep(0.12, 0.5, (1.0 - lG.r) * uCK.w) * green * (1.0 - snowy) * (1.0 - rockK);
          vec3 lC = uLitter * (0.55 + 0.75 * lF) * (0.75 + 0.5 * lN) * mix(1.0, dS, 0.7);
          diffuseColor.rgb = mix(diffuseColor.rgb, lC, max(lK * green * (0.54 + 0.36 * lF), lT * 0.75));
          }
        }`;
// The puddles (PUDDLE, uPud > 0: a uniform, one branch for every pixel; dry, they cost nothing): the noise of puddles.js
// puddleNoise over its threshold, on flat ground only (the normal nearly up), not on rock or snow, above the water's edge and
// nearer than some 200 m; a soaked rim round each, and the water dark and glossy (its roughness, at normal_fragment_begin)
const PUDDLE_GLSL = `
        float pudK = 0.0;
        if (uPud > 0.0) {
          float pn = gNoise(P * 0.21) * 0.65 + gNoise(mat2(0.8, -0.6, 0.6, 0.8) * P * 0.63 + 3.1) * 0.35, th = 1.02 - 0.27 * uPud;
          float pf = smoothstep(0.975, 0.992, nW.y) * (1.0 - rockK) * (1.0 - snowy) * (1.0 - smoothstep(120.0, 200.0, far))
            * smoothstep(${(WATER_Y + 0.04).toFixed(2)}, ${(WATER_Y + 0.12).toFixed(2)}, vGP.y);
          pudK = smoothstep(th, th + 0.03, pn) * pf;
          diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(th - 0.06, th, pn) * pf;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.32 + vec3(0.018, 0.022, 0.026), pudK * 0.9);
        }`;
// The same puddles on a laid gravel path outdoors (build3d.js 'floor_camino_wet': the streets and plots of the villages and
// hamlets, which cover the ground's own), so the ones drawn there are the ones puddles.js puddleAt() feels: the same noise and
// level (uPud), on its flat top only (not its edges), above the water's edge and nearer than some 200 m, and none under the
// snow (uPudSnow, FLOOR_SNOW). The floor has no vGP: its own world position and up-ness
export function puddleFloor(sh) {
  sh.uniforms.uPud = PUDDLE; sh.uniforms.uPudSnow = FLOOR_SNOW;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPdP;\nvarying float vPdUp;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPdP = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvPdUp = normalize(mat3(modelMatrix) * objectNormal).y;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uPud;\nuniform float uPudSnow;\nvarying vec3 vPdP;\nvarying float vPdUp;\n' + NOISE)
    .replace('#include <map_fragment>', `#include <map_fragment>
        float pudK = 0.0;
        if (uPud > 0.0 && uPudSnow < 0.999) {
          vec2 P = vPdP.xz;
          float pn = gNoise(P * 0.21) * 0.65 + gNoise(mat2(0.8, -0.6, 0.6, 0.8) * P * 0.63 + 3.1) * 0.35, th = 1.02 - 0.27 * uPud;
          float pf = smoothstep(0.975, 0.992, vPdUp) * (1.0 - uPudSnow) * (1.0 - smoothstep(120.0, 200.0, distance(vPdP, cameraPosition)))
            * smoothstep(${(WATER_Y + 0.04).toFixed(2)}, ${(WATER_Y + 0.12).toFixed(2)}, vPdP.y);
          pudK = smoothstep(th, th + 0.03, pn) * pf;
          diffuseColor.rgb *= 1.0 - 0.25 * smoothstep(th - 0.06, th, pn) * pf;
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.32 + vec3(0.018, 0.022, 0.026), pudK * 0.9);
        }`)
    .replace('#include <normal_fragment_begin>', 'roughnessFactor = mix(roughnessFactor, 0.05, pudK);   // (a puddle: a mirror of the sky)\n#include <normal_fragment_begin>');
  if (MIR) puddleMirror(sh, 'vPdP');
}
// The sky and what stands behind it in a puddle (mirror3d.js; at: the varying with the place in the world). On top of the shader's
// own light; its functions go after the noise's, which they use
function puddleMirror(sh, at) {
  mirrorUniforms(sh.uniforms);
  sh.fragmentShader = sh.fragmentShader.replace('void main() {', `${MIRROR_PARS}void main() {`)
    .replace('#include <opaque_fragment>', PUDDLE_MIRROR(at)).replace('#include <colorspace_fragment>', MIRROR_MIX);
}
// Seen from under the water, the paint of the shore (the pale water colour and the foam, painted to be seen through the
// surface from above) reads as a white wall wherever the bed below the waterline is steep, as on the sides of the big
// lakes: there the texture, laid from above, stretches down the slope. With the camera under the water (uUnder > 0, a
// uniform: one branch for every pixel), what is pale and not warm below the waterline turns to wet mud; warm sand and the
// painted deep bed stay. Above the water nothing changes (the water covers it anyway)
const BED_GLSL = `
        if (uUnder > 0.0) {
          float bk = 1.0 - smoothstep(${(WATER_Y - 0.8).toFixed(2)}, ${(WATER_Y - 0.15).toFixed(2)}, vGP.y);
          float lum = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), warm = diffuseColor.r - diffuseColor.b;
          bk *= smoothstep(0.16, 0.34, lum) * (1.0 - smoothstep(0.06, 0.14, warm)) * uUnder;
          if (bk > 0.0) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.125, 0.085) * (0.8 + 0.5 * lum), bk);
        }`;
// The caustics on the bed, only while the camera is under the water (uCaust > 0: a uniform, so the same branch for every
// pixel): the baked pattern twice, scrolled apart and joined with min(), brightest just under the surface and gone below
// some 8 m. Two texture reads: cheaper than procedural noise on the Intel GPU
const CAUSTIC_GLSL = `
        if (uCaust > 0.0) {
          float dk = (1.0 - smoothstep(${(WATER_Y - 0.8).toFixed(2)}, ${(WATER_Y - 0.1).toFixed(2)}, vGP.y)) * smoothstep(${(WATER_Y - 9).toFixed(2)}, ${(WATER_Y - 2.5).toFixed(2)}, vGP.y);
          if (dk > 0.0) {
            float c1 = texture2D(caustMap, P * 0.21 + vec2(uCaustT * 0.031, uCaustT * 0.017)).r;
            float c2 = texture2D(caustMap, mat2(0.8, -0.6, 0.6, 0.8) * P * 0.17 + vec2(0.43 - uCaustT * 0.022, 0.17 + uCaustT * 0.027)).r;
            diffuseColor.rgb *= 1.0 + 1.5 * min(c1, c2) * dk * uCaust;
          }
        }`;
// The caustic pattern: 128² one-channel texels that tile (bright thin lines along the edges of a cellular noise, as light
// through waves), made once when the first ground material compiles. 16 kB, mipmapped
function causticMap() {
  const N = 128, P = [], data = new Uint8Array(N * N);
  let q = 1234567;
  const rnd = () => ((q = Math.imul(q ^ (q >>> 15), 2246822519) + 1013904223 >>> 0) / 4294967296);
  for (let i = 0; i < 18; i++) P.push([rnd(), rnd()]);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N, v = (j + 0.5) / N;
    let d1 = 9, d2 = 9;
    for (const [px, py] of P) {
      let dx = Math.abs(u - px), dy = Math.abs(v - py);
      dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy);
      const d = Math.hypot(dx, dy);
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    const e = Math.max(0, 1 - (d2 - d1) / 0.06);
    data[j * N + i] = Math.round(255 * e * e);
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}
// Value noise for the rock's edge (terrain.js, suelo-v3): the randomness of each grid point and, in between, smooth
const NOISE = `float gHash(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float gNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(gHash(i), gHash(i + vec2(1.0, 0.0)), f.x), mix(gHash(i + vec2(0.0, 1.0)), gHash(i + vec2(1.0, 1.0)), f.x), f.y); }
`;
// The old detail (?suelo=0): no slopes, and divided by a fixed mean, which lightened the green (×1.5)
function oldDetail(sh) {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec2 vWorld;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWorld = (modelMatrix * vec4(transformed, 1.0)).xz;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform sampler2D grassMap;\nuniform sampler2D soilMap;\nvarying vec2 vWorld;')
    .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 base = diffuseColor.rgb;
        float green = smoothstep(-0.035, 0.015, base.g - base.r) * smoothstep(0.01, 0.06, base.g - base.b);
        float g1 = texture2D(grassMap, vWorld * 0.55).r / 0.85, g2 = texture2D(grassMap, vWorld * 0.13 + 0.37).r / 0.85;
        float s1 = texture2D(soilMap, vWorld * 0.6).r / 0.84;
        diffuseColor.rgb *= mix(mix(0.72, 1.2, s1), mix(0.62, 1.25, g1) * mix(0.68, 1.24, g2), green);`);
}

// Water: the material of the per-block meshes (block: with the depth and the shore per vertex) and that of the background
// plane (without them: like the open sea, and discarded where there is already a block). With no real reflections (the scene
// is not painted again):
// - the colour goes by how much it covers (Beer-Lambert): light and greenish where there is little water, dark where it is
//   deep; and where it covers little it lets the bottom show, which the ground paints (ground.js), transparent up to the
//   shore, with no hard line;
// - the foam goes by the distance to the shore (not by depth, which jumps suddenly at the first tile): a strip
//   at the edge and some waves that reach it, broken into patches by a moving noise;
// - the light of the sun and of nearby lights, as always (with their shadows and the glint of the sun or the moon on the
//   ripples), and on top the sky reflected by angle (Schlick's Fresnel): the gradient from horizon to zenith, the sun's
//   halo, the moon and the real clouds in that direction; near the shore, if the reflection points toward land, the dark
//   bank. It goes after the light: the sky is already light, it is not lit again. With the camera high, mostly the water is
//   seen; at water level, the sky, as in real water;
// - small ripples in the normal (five trains in unrelated directions, which fade in the distance so they do not twinkle)
//   and the drops' circles when it rains
const lin = c => { const k = new THREE.Color(c); return `vec3(${k.r.toFixed(4)}, ${k.g.toFixed(4)}, ${k.b.toFixed(4)})`; };
const WATER = { color: PAL.agua.media, shallow: lin(PAL.agua.orilla), deep: lin(PAL.agua.profunda), foam: lin(PAL.agua.espuma) };
const N_BUILT = Math.ceil((2 * RADIUS + 1) ** 2 / 4);   // (packed four to a vec4: an array of floats takes a whole one each)
const WATER_PARS = `uniform float time;
uniform vec3 sky;
uniform vec3 skyTop;
uniform vec3 sunDir;
uniform float glow;
uniform float night;
uniform float moon;
uniform float cloudy;
uniform float cloudK;
uniform vec3 bank;
${REFL ? 'uniform samplerCube uReflCube;\nuniform float uReflK;\n' : ''}${MIR ? MIRROR_PARS : ''}uniform vec2 origin;
uniform vec4 built[${N_BUILT}];
uniform float rainK;
uniform vec3 uMurk;
varying vec2 vW;
varying float vDepth;
varying vec4 vShore;
// (ruido de valor barato, para la espuma: cuatro azares por punto)
float wHash(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float wNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash(i), wHash(i + vec2(1.0, 0.0)), f.x), mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), f.x), f.y); }
// (las nubes del cielo, con su mismo azar y su misma proyección, en tres octavas: en el agua, onduladas, no hace falta más)
float cH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float cN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(cH(i), cH(i + vec2(1.0, 0.0)), f.x), mix(cH(i + vec2(0.0, 1.0)), cH(i + vec2(1.0, 1.0)), f.x), f.y); }
float cFbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 3; i++) { v += a * cN(p); p *= 2.03; a *= 0.5; } return v + 0.0625; }
// La pendiente de las ondas en p (dh/dx, dh/dz): cinco trenes de olas pequeñas en direcciones sin relación, con el sitio
// torcido por un ruido para que no se vea ninguna rejilla; las cortas se apagan a lo lejos (far: metros a la cámara)
vec2 wSlope(vec2 p, float t, float far) {
  float n = wNoise(p * 0.23 + t * 0.03);
  p += vec2(n, wNoise(p * 0.23 - 7.1)) * 2.2;
  float k2 = 1.0 - smoothstep(18.0, 70.0, far), k1 = 1.0 - smoothstep(60.0, 160.0, far) * 0.7;
  // (y una ondulación sin dirección, del mismo ruido: rompe las franjas que, a ras, dejarían los trenes largos)
  vec2 q = p * 0.45 + t * 0.04;
  float m0 = wNoise(q);
  vec2 g = vec2(wNoise(q + vec2(0.3, 0.0)) - m0, wNoise(q + vec2(0.0, 0.3)) - m0) * 0.25 * k1, d;
  d = vec2(0.86, 0.51);   g += d * cos(dot(d, p) * 1.9 - t * 1.5) * 0.026 * k1;
  d = vec2(-0.42, 0.91);  g += d * cos(dot(d, p) * 3.1 - t * 2.0 + 1.7) * 0.024 * k1;
  d = vec2(0.17, -0.98);  g += d * cos(dot(d, p) * 5.3 - t * 2.6 + 4.1) * 0.030 * k2;
  d = vec2(-0.93, -0.36); g += d * cos(dot(d, p) * 8.1 - t * 3.3 + 2.3) * 0.022 * k2;
  d = vec2(0.64, -0.77);  g += d * cos(dot(d, p) * 12.9 - t * 4.3 + 5.9) * 0.016 * k2;
  return g * (0.55 + 0.9 * n);
}
// (from below: only the two long trains, with no warp and no fade; enough to bend the edge of Snell's window)
vec2 wSlopeLong(vec2 p, float t) {
  vec2 d, g = vec2(0.0);
  d = vec2(0.86, 0.51);   g += d * cos(dot(d, p) * 1.9 - t * 1.5) * 0.026;
  d = vec2(-0.42, 0.91);  g += d * cos(dot(d, p) * 3.1 - t * 2.0 + 1.7) * 0.024;
  return g;
}`;
// kind: 'bloque' (each block's water), 'fondo' (the plane that follows the camera where there is no block yet) or 'charca'
// (that of what is dug and has filled: see poolGeometry in dig3d.js). The pool's is the same water, with the depth and the
// shore per vertex, but without foam or a transparent edge: it reaches the hole's earth walls, which cut it (vShore.x
// is truly the distance to the wall, for the reflected bank). Where it touches the real water it carries its shore, open
// (no foam: see applyDigs), and they match without a seam
// Seen from under the water (the back faces, since diving: docs/planes/gta/PLAN-D-barras-buceo.md §4.2), the surface is
// the murk mirrored (total internal reflection) except in Snell's window right overhead, where the sky shows through, its
// edge bent by the long waves; none of the foam, the short waves, the clouds or the bank. Double-sided but always in a
// single pass (forceSinglePass: in Three r160 a transparent double-sided material is otherwise drawn twice, back then
// front, with two programs that prepare() does not compile)
function waterMaterial(uniforms, kind) {
  const block = kind !== 'fondo', pool = kind === 'charca';
  const m = new THREE.MeshStandardMaterial({ color: WATER.color, roughness: 0.07, metalness: 0, transparent: true, opacity: 0.8, side: THREE.DoubleSide });
  m.forceSinglePass = true;
  m.customProgramCacheKey = () => (pool ? 'agua-charca-v2' : block ? 'agua-bloque-v3' : 'agua-fondo-v4');   // (otherwise Three gives both the same program: the onBeforeCompile text is the same)
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, { rainK: RAIN }, uniforms);
    if (MIR) mirrorUniforms(sh.uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec2 vW;\nvarying float vDepth;\nvarying vec4 vShore;${block ? '\nattribute float depth;\nattribute vec4 shore;' : '\nuniform float uFarDepth;'}`)
      // (vW from a corner near the camera, not from the village: tens of km away from it, the card's numbers are too coarse for the
      // waves, and each triangle showed)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xz - floor(cameraPosition.xz / 2048.0) * 2048.0;\nvDepth = ${block ? 'depth' : 'uFarDepth'};\nvShore = ${block ? 'shore' : 'vec4(50.0, 0.0, 0.0, 0.0)'};`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${WATER_PARS}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        ${block ? '' : `vec2 bq = floor((vW + floor(cameraPosition.xz / 2048.0) * 2048.0 - origin) / ${BLOCK}.0);
        if (bq.x >= 0.0 && bq.x < ${2 * RADIUS + 1}.0 && bq.y >= 0.0 && bq.y < ${2 * RADIUS + 1}.0 ){ int bi = int(bq.y) * ${2 * RADIUS + 1} + int(bq.x); if (built[bi / 4][bi % 4] > 0.5) discard; }`}
        if (vDepth <= 0.0) discard;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float dp = vDepth, sd = vShore.x, far = length(vViewPosition);
        bool wUp = gl_FrontFacing;   // (false: seen from under the water)
        // El color por lo que cubre: de la orilla (verdoso y claro) al de la paleta en un palmo, y a lo hondo pasado el medio metro
        vec3 wc = mix(${WATER.shallow}, diffuseColor.rgb, 1.0 - exp(-dp * 2.6));
        diffuseColor.rgb = mix(wc, ${WATER.deep}, (1.0 - exp(-max(dp - 0.45, 0.0) * 1.1)) * 0.85);
        // La espuma: la franja del borde y las olas que llegan a la orilla (del agua hacia tierra), rotas a manchas. Solo cerca
        // de la orilla (mar adentro no se calcula)
        float foam = 0.0;
        if (${pool ? 'false' : 'wUp && sd < 1.9'}) {
          float n1 = wNoise(vW * 1.7 + vec2(time * 0.07, -time * 0.05)), n2 = wNoise(vW * 4.3 - time * 0.11);
          float edge = smoothstep(0.55, 0.05, sd);
          float waves = smoothstep(0.55, 1.0, 0.5 + 0.5 * sin(sd * 5.5 + time * 1.4 + n1 * 3.0)) * smoothstep(1.8, 0.2, sd);
          foam = clamp(edge * 0.8 + waves * 0.55, 0.0, 1.0) * smoothstep(0.25, 0.75, n2 * 0.6 + n1 * 0.4 + 0.15);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, ${WATER.foam}, foam * 0.7);
        // Transparente donde cubre poco (se ve el fondo) y más opaca donde es honda; la espuma tapa. El borde, a cero junto a
        // la orilla: la de verdad (sd) y donde el suelo de la malla sale del agua (dp, que va recto de casilla a casilla: con
        // el agua aún visible ahí, se vería el corte en escalones). La línea de la orilla la pinta el suelo, más fino
        float wEdge = ${pool ? '1.0' : 'smoothstep(0.0, 0.18, sd)'} * smoothstep(0.0, 0.1, dp);
        diffuseColor.a = mix(min(0.92, 1.0 - 0.62 * exp(-dp * 1.6)), 0.95, foam * 0.6);   // (cuánto fondo deja ver: Beer-Lambert, como el color)`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.7, foam);   // (la espuma no brilla)`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec2 wg = wUp ? wSlope(vW, time, far) : wSlopeLong(vW, time);
        normal = normalize(normal + mat3(viewMatrix) * vec3(-wg.x, 0.0, -wg.y));
        // (la lluvia: en cada celda de medio metro, un círculo que se abre y se apaga, a destiempo)
        if (rainK > 0.0 && wUp) {
          vec2 cell = floor(vW * 2.2), f = fract(vW * 2.2) - 0.5;
          float h = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453), tt = fract(time * 1.1 + h);
          f -= (vec2(fract(h * 7.3), fract(h * 3.1)) - 0.5) * 0.4;
          float rr = length(f), ring = smoothstep(0.035, 0.0, abs(rr - tt * 0.42)) * (1.0 - tt) * step(h, 0.35 + rainK * 0.6);
          normal = normalize(normal + (mat3(viewMatrix) * vec3(f.x, 0.0, f.y) * ring * 2.5 * rainK));
          diffuseColor.rgb += vec3(0.05) * ring * rainK;
        }`)
      // (without Three's environment reflection: the reflected sky goes apart, below, and otherwise it would show
      // twice)
      .replace('#include <lights_fragment_maps>', '')
      .replace('#include <opaque_fragment>', `
        // El cielo reflejado, en el mundo: la normal y la dirección a la cámara (de la vista al mundo, con la traspuesta)
        vec3 Vw = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz);${MIR ? '\n        vec4 mirC = vec4(0.0);' : ''}
        if (!wUp) {
          // From below (Vw points down, to the camera): the sky inside Snell's window (the ray up within some 49° of the
          // vertical, its edge bent by the waves), darker at night; outside it the murk, opaque (what is above is not seen)
          vec3 upW = normalize(vec3(-wg.x * 4.0, 1.0, -wg.y * 4.0));
          float win = smoothstep(0.62, 0.7, dot(-Vw, upW));
          vec3 skyC = mix(sky, skyTop, 0.5) * (1.0 - 0.85 * night);
          outgoingLight = mix(uMurk, skyC, win * 0.8);
          diffuseColor.a = mix(1.0, 0.55, win) * wEdge;
        } else {
        vec3 Nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
        vec3 Rw = reflect(-Vw, Nw);
        // (seen at a grazing angle, the back of a wave reflects down, into the water: that ray meets the face of the next wave,
        // not the sky. With it clamped up to the bright horizon at full Fresnel, every such slope of one long wave lit up as a
        // thin light streak across the river (the user, 2026-12-24): it gives back much less instead)
        float rDown = 1.0 - smoothstep(-0.12, 0.02, Rw.y);
        Rw.y = max(Rw.y, 0.02);
        float F = mix(0.04, 1.0, pow(1.0 - clamp(dot(Vw, Nw), 0.0, 1.0), 5.0)) * (1.0 - 0.6 * rDown);
        vec3 refl = mix(sky, skyTop, pow(Rw.y, 0.55));
        float sr = max(dot(Rw, sunDir), 0.0);
        refl += vec3(1.0, 0.85, 0.6) * pow(sr, 24.0) * 0.35 * glow;
        refl += vec3(0.82, 0.87, 1.0) * (smoothstep(0.9985, 0.9995, sr) * 1.6 + pow(sr, 60.0) * 0.12) * night * moon;   // (la luna)
        vec2 cuv = Rw.xz / (Rw.y + 0.12) * 1.3 + vec2(time * 0.006, time * 0.003);
        float cl = smoothstep(0.62 - cloudy * 0.3, 0.86 - cloudy * 0.2, cFbm(cuv));
        refl = mix(refl, mix(vec3(1.0, 0.98, 0.95), vec3(0.62, 0.66, 0.74), 0.4 + cloudy * 0.3) * mix(1.0, 0.2, night) * cloudK, cl * smoothstep(0.0, 0.22, Rw.y) * 0.9);
        // La ribera: si el reflejo va hacia tierra (vShore.yz: hacia lo hondo) y la orilla está cerca, el rayo da en ella antes
        // de subir más de lo que es alta (vShore.w: la hierba, los juncos, los árboles; en la arena, casi nada): se refleja
        // oscura, con la luz de ahora. Hacia dónde va, con el agua lisa (con las ondas, el lado cambiaría de golpe de un píxel
        // a otro); lo alto que llega, con las ondas, que la ondulan
        vec3 Rf = reflect(-Vw, vec3(0.0, 1.0, 0.0));
        float toLand = -dot(normalize(Rf.xz + 1e-5), vShore.yz), run = max(vShore.x, 0.0) / max(toLand, 0.08), bh = max(vShore.w, 0.05);
        float hit = smoothstep(0.0, 0.3, toLand) * (1.0 - smoothstep(bh * 0.5, bh, run * Rw.y / max(length(Rw.xz), 1e-3))) * smoothstep(9.0, 3.0, vShore.x)
          * smoothstep(0.1, 0.4, vShore.w) * smoothstep(0.01, 0.2, dot(vShore.yz, vShore.yz));
        ${MIR ? `// (how much of what stands behind is in the mirror of mirror3d.js here: the painted bank and the cube give way to it)
        vec3 mirP = cameraPosition - Vw * far;
        float mirK = mirHere(mirP, far);
        hit *= 1.0 - 0.7 * mirK;` : ''}
        refl = mix(refl, bank, hit);
        ${REFL ? `// (what is near, from the cube of reflect3d.js: where it drew something, over the painted sky and bank)
        if (uReflK > 0.0) { vec4 nearC = textureCube(uReflCube, Rw); refl = mix(refl, nearC.rgb, uReflK * nearC.a${MIR ? ' * (1.0 - mirK)' : ''}); }` : ''}
        ${MIR ? `// (the mirror, read twice along the ray the waves reflect, the second a little up: the farther, the more it is smeared upright,
        // as the waves too small to draw would. Its part of the reflection is added after the tone curve)
        if (mirK > 0.0) {
          vec3 Rs = normalize(Rw + vec3(0.0, 0.012 + 0.04 * smoothstep(8.0, 60.0, far), 0.0));
          vec4 mA = mirAt(mirP, Rw, 2.5), mB = mirAt(mirP, Rs, 4.5);
          float mS = mA.a + mB.a;
          mirC = vec4((mA.rgb * mA.a + mB.rgb * mB.a) / max(mS, 1e-3), mS * 0.5 * mirK);
          refl *= 1.0 - mirC.a;
          mirC.a *= F * (1.0 - foam);
        }` : ''}
        // Lo de debajo (el color del agua con su luz) se cambia por el reflejo según Fresnel; el brillo del sol o de la luna
        // (la luz directa en las ondas, con su sombra) se queda encima. La espuma no refleja
        float rk = F * (1.0 - foam);
        outgoingLight = mix(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, refl, rk) + (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * (1.0 - foam) + totalEmissiveRadiance;
        diffuseColor.a = mix(diffuseColor.a, 1.0, rk * 0.6) * wEdge;
        }
        #include <opaque_fragment>`);
    if (MIR) sh.fragmentShader = sh.fragmentShader.replace('#include <colorspace_fragment>', MIRROR_MIX);
  };
  return m;
}
// The water's numbers that engine.js sets every frame: the time, the sky (horizon and zenith, the sun or the moon, its halo,
// the night and the clouds) and the colour of the reflected bank
function makeWater() {
  const uniforms = {
    time: { value: 0 }, sky: { value: new THREE.Color('#cfe6f4') }, skyTop: { value: new THREE.Color('#7f9fb8') }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
    glow: { value: 0.45 }, night: { value: 0 }, moon: { value: 0 }, cloudy: { value: 0.3 }, cloudK: { value: 1 }, bank: { value: new THREE.Color('#2a3320') },
    origin: { value: new THREE.Vector2() }, built: { value: new Float32Array(N_BUILT * 4) },
    // (the colour of the water seen from inside it, linear, and the depth of the far plane: engine.js and farDepth)
    uMurk: { value: new THREE.Color('#2f4a4f') }, uFarDepth: { value: 1 },
    ...(REFL ? { uReflCube: { value: null }, uReflK: { value: 0 } } : {}),
  };
  const geo = new THREE.PlaneGeometry(520, 520, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, waterMaterial(uniforms, 'fondo'));
  mesh.renderOrder = 1;
  mesh.receiveShadow = true;
  const group = new THREE.Group();
  group.add(mesh);
  return { mesh, group, material: waterMaterial(uniforms, 'bloque'), pool: waterMaterial(uniforms, 'charca'), uniforms };
}
