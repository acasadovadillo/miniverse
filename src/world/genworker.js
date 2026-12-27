// The separate thread that computes the ground (see ground.js): the heights of each terrain block, the biomes of its
// tiles and the pixels of each chunk's texture. The game asks it for the jobs (terrain.js) with a priority
// (what is nearest to the camera, first) and tells it about those no longer needed; it does them one by one and
// returns the numbers, without copying them (transferred). So the game's thread does not stop on reaching new terrain.
// The relief already computed is saved in the browser (groundcache.js): a saved block does not go through the queue, it
// comes out as soon as it is read (a couple of milliseconds), and only what has never been seen is computed.
import { WorldGen, WORLD_SEED, CHUNK } from './gen.js';
import { setVillage, setFamilyHouse } from './village.js';
import { roadsFor } from './roads.js';
import { blockHeights, blockNormals, blockShore, shoreBiome, blockColors, paintPixels, groundTag, BLOCK } from './ground.js';
import { openGroundCache } from './groundcache.js';
import { rasterTile, TILE } from './contact.js';
import { satPixels, thumbPixels, farPixels, satHeights, satTrees, SAT_N } from './satpixels.js';
import { globeStart, globeRows } from './globepixels.js';
import { sitesFor, TIERS } from './sites.js';
import { opcion, apagada } from '../opciones.js';
import { needLand, fetchLand, landVersion } from './city.js';

// (?relieve=0 in the thread's address: saving nothing; ?relieve-max=N: how many blocks at most. See terrain.js and
// opciones.js)
const CACHE = !apagada('relieve'), MAX = +opcion('relieve-max') || 1024;
let gen = null, tag = '';
let cache = null, cacheDb = null, cacheTag = '', cleaned = false;   // (cache: the promise of opening the database; cacheDb: already open)
const queue = [];   // trabajos pendientes: { t: 'block' | 'paint' | …, id, pri, … }
// (at equal priority, first the shape, then the painting and then the rest: terrain.js gives the blocks needed
// to start playing a lower priority than that of any painting)
// (the maps' pictures, sat and thumb, last of all: terrain.js askMap also gives them a pri behind any other)
// (and what the 3D map stands on, satmesh and sattrees: satpixels.js; the whole map's, far and sites: ui/mapall.js; and the planet's
// pictures, globe: globepixels.js)
const RANK = { block: 0, paint: 1, ao: 2, lines: 2, satmesh: 3, far: 3, sites: 3, sat: 4, thumb: 4, sattrees: 5, globe: 6 };
const PART_MS = 12, GLOBE_MS = 20;   // (ms at a time of far and sites, and of globe, so that the ground never waits long)
const waiting = new Map(), reading = new Set(), gone = new Set();   // blocks waiting for the cache, those being read and those removed meanwhile
const stats = { calc: 0, msCalc: 0, hits: 0, msHit: 0 };
let pumping = false, batching = false;
// The last paints of the ground made here (16 KB each), for the maps' pictures of the same chunks: painting is most of what
// one costs, and the minimap only shows what has just been painted
const PAINTS = 160, paints = new Map(), paintKey = m => `${m.cx},${m.cy},${m.season}`;
function keepPaint(m, pixels) { const k = paintKey(m); paints.delete(k); paints.set(k, pixels.slice()); if (paints.size > PAINTS) paints.delete(paints.keys().next().value); }

// The world is always the same (WORLD_SEED): it is prepared when the thread starts and the database is opened right
// away, while the game is still starting the saved game; so, when the first blocks arrive, what is saved is read
// without waiting for anything
useSeed(WORLD_SEED);

// What a job needs of the towns' ground (city.js): the square of the world it works out, with some to spare; null: none (the pictures from
// afar know of the towns by themselves). It waits till that has come
const ROOM = 64, parked = new Map();   // (parked: a job's id → it)
function squareOf(m) {
  if (m.t === 'block') return [m.bx * BLOCK, m.bz * BLOCK, BLOCK];
  if (m.t === 'satmesh') return [m.x0, m.y0, m.s * m.n];
  return m.t === 'paint' || m.t === 'sat' || m.t === 'thumb' || m.t === 'sattrees' ? [m.cx * CHUNK, m.cy * CHUNK, CHUNK] : null;
}
const wants = m => { const q = squareOf(m); return q && needLand(q[0] - ROOM, q[1] - ROOM, q[0] + q[2] + ROOM, q[1] + q[2] + ROOM); };
function admit(m) {
  const need = wants(m);
  if (!need) { take(m); return; }
  parked.set(m.id, m);
  fetchLand(need).then(() => { if (landVersion() !== landV) { landV = landVersion(); gen?.fields.clear(); gen?.biomes.clear(); } if (parked.delete(m.id)) take(m); });
}
let landV = 0;
function take(m) {
  if (m.t === 'block' && cache) { waiting.set(m.id, m); if (!batching) { batching = true; setTimeout(readBatch, 0); } }
  else { queue.push(m); pump(); }
}

onmessage = e => {
  const m = e.data;
  if (m.t === 'init') {
    setVillage(m.village); setFamilyHouse(m.family);
    useSeed(m.seed); useRoads(m.roads);
    // (the first thread cleans up what is saved from other relief versions, once and after a few seconds: see cleanLater)
    if (m.owner && !cleaned && cache) { cleaned = true; cache.then(c => c?.cleanLater()).catch(() => {}); }
  } else if (m.t === 'village') { setVillage(m.village); setFamilyHouse(m.family); gen?.fields.clear(); gen?.satTrees?.clear(); paints.clear(); }
  else if (m.t === 'roads') useRoads(m.roads);
  else if (m.t in RANK) admit(m);
  else if (m.t === 'drop') {
    const ids = new Set(m.ids);
    for (let i = queue.length - 1; i >= 0; i--) if (ids.has(queue[i].id)) queue.splice(i, 1);
    for (const id of ids) { waiting.delete(id); parked.delete(id); if (reading.has(id)) gone.add(id); }
  }
};

// The roads of the world (the list of what was built where they would go: roads.js setKept), or none
function useRoads(kept) {
  const r = kept ? roadsFor(gen.seed) : null, changed = r?.setKept(kept);
  if (gen.roads === r && !changed) return;
  gen.setRoads(r); paints.clear();
}
// The generator and the relief's fingerprint for a seed, and its open database (one per fingerprint: the menu and the
// game have the same world and share it)
function useSeed(seed) {
  if (gen?.seed === (seed | 0)) return;
  gen = new WorldGen(seed); tag = groundTag(gen); paints.clear();
  if (!CACHE || cacheTag === tag) return;
  cache?.then(c => c?.close());
  cacheTag = tag; cacheDb = null;
  const c = openGroundCache({ tag, max: MAX });
  cache = c; c.then(v => { if (cache !== c) return; if (v) cacheDb = v; else cache = null; });
}

// The blocks requested at the same moment are read together (one transaction) and each one is sent as soon as it is
// ready; those not there, to the usual queue
function readBatch() {
  batching = false;
  const list = [...waiting.values()].sort((a, b) => a.pri - b.pri), c = cache, t = tag;
  waiting.clear();
  if (!list.length) return;
  if (!c) { for (const m of list) queue.push(m); pump(); return; }
  for (const m of list) reading.add(m.id);
  const finish = (m, d) => {
    if (!reading.delete(m.id)) return;
    if (gone.delete(m.id)) return;
    if (!d || t !== tag) { queue.push(m); pump(); return; }
    const t1 = performance.now();
    d.normals = blockNormals(d.heights, d.edge, d.n);
    d.water = d.heights.some(h => h < 0);
    d.shore = d.water && d.wet ? blockShore(d.wet, d.n, d.corners, shoreBiome(m.bx * BLOCK, m.bz * BLOCK, gen.seed)) : null;   // (the shore, from the saved wetness)
    stats.hits++; stats.msHit += (d.ms || 0) + performance.now() - t1;   // (what it costs: decompressing and the normals)
    post(m, d, true);
  };
  c.then(db => db?.get(list, finish)).catch(() => {}).then(() => {
    for (const m of list) finish(m, null);   // (what did not come out of the database, for whatever reason: to be computed)
  });
}

function post(m, d, cached) {
  const colors = blockColors(gen, m.bx, m.bz, m.season);
  const { heights, edge, normals, water, corners, centers, n, m: mm, shore } = d;
  postMessage({ t: 'block', id: m.id, bx: m.bx, bz: m.bz, heights, edge, normals, water, corners, m: mm, centers, w: BLOCK, n, colors, cached, stats, shore },
    [heights.buffer, edge.buffer, normals.buffer, corners.buffer, centers.buffer, colors.buffer, ...(shore ? [shore.buffer] : [])]);
}

// One job at a time, letting messages arrive between one and the next (to remove jobs or change priorities). If
// one fails, the queue goes on (otherwise, it would stay stuck forever and nothing more would arrive from this thread)
function pump() { if (!pumping) { pumping = true; setTimeout(step, 0); } }
function step() {
  // (the contact shadow does not need the generator: what is not that waits until there is one)
  if (!queue.length || (!gen && !queue.some(q => q.t === 'ao'))) { pumping = false; return; }
  let m = null;
  try {
    queue.sort((a, b) => a.pri - b.pri || RANK[a.t] - RANK[b.t]);
    m = gen ? queue.shift() : queue.splice(queue.findIndex(q => q.t === 'ao'), 1)[0];
    if (m.t === 'ao') {
      // The contact shadow of some chunks of a block: the shapes come already gathered (contact3d.js); here, the pixels
      const pixels = m.tiles.map(ti => rasterTile(m.shapes, m.x0 + (ti % 4) * CHUNK, m.z0 + ((ti / 4) | 0) * CHUNK, new Uint8Array(TILE * TILE * 2)));
      postMessage({ t: 'ao', id: m.id, bx: m.bx, bz: m.bz, tiles: m.tiles, seqs: m.seqs, pixels }, pixels.map(p => p.buffer));
    } else if (m.t === 'block') {
      const t0 = performance.now(), d = blockHeights(gen, m.bx, m.bz);
      stats.calc++; stats.msCalc += performance.now() - t0;
      // (to be saved: put copies the numbers at that moment, because later they are transferred to the main thread and
      // here they are left empty; if the database is still opening, they are copied now and saved when it opens. Saving
      // never prevents sending it)
      try {
        if (cacheDb) cacheDb.put(m.bx, m.bz, d);
        else if (cache) { const copy = { heights: d.heights.slice(), edge: d.edge.slice(), corners: d.corners.slice(), centers: d.centers.slice(), wet: d.wet && d.wet.slice() }; cache.then(c => c?.put(m.bx, m.bz, copy)).catch(() => {}); }
      } catch { /* (without saving) */ }
      post(m, d, false);
    } else if (m.t === 'satmesh' || m.t === 'sattrees') {
      const t0 = performance.now(), data = m.t === 'satmesh' ? satHeights(gen, m) : satTrees(gen, m.cx, m.cy, m.season, { gone: m.gone && new Set(m.gone), clear: m.clear });
      postMessage({ t: m.t, id: m.id, ms: performance.now() - t0, data }, [data.buffer]);
    } else if (m.t === 'globe') {
      const t0 = performance.now(), done = globeRows(gen, (m.J ||= globeStart(m)), GLOBE_MS);
      m.ms = (m.ms || 0) + performance.now() - t0;
      if (!done) queue.push(m);
      else postMessage({ t: 'globe', id: m.id, ms: m.ms, data: m.J.out }, [m.J.out.buffer]);
    } else if (m.t === 'lines') {
      // The roads ahead (roads.js), worked out a thing at a time, for the game not to have to
      if (gen.roads?.warm(m.x, m.y, m.r)) queue.push(m);
      else postMessage({ t: 'lines', id: m.id, list: gen.roads ? gen.roads.pack(m.x, m.y, m.r, new Set(m.have)) : [], cells: gen.roads ? gen.roads.packCells(m.x, m.y, m.r) : [] });
    } else if (m.t === 'far') {
      // The picture of a big square of land (satpixels.js, farPixels), a few rows at a time
      const t0 = performance.now(), part = (m.part ||= farPixels(gen, m.x, m.y, m.stride, m.n, m.season));
      let r;
      do r = part.next(); while (!r.done && performance.now() - t0 < PART_MS);
      if (!r.done) queue.push(m);
      else {
        const pixels = r.value, id = m.id, bare = () => postMessage({ t: 'far', id, pixels }, [pixels.buffer]);
        if (typeof createImageBitmap !== 'function') bare();
        else createImageBitmap(new ImageData(pixels, m.n, m.n)).then(bmp => postMessage({ t: 'far', id, bmp }, [bmp]), bare);
      }
    } else if (m.t === 'sites') {
      // The places of a square of land (sites.js), a few cells at a time: for who has not been there (the whole map)
      const t0 = performance.now(), S = sitesFor(gen.seed), half = m.size / 2, mx = m.x + half, my = m.y + half;
      if (!m.todo) { m.todo = []; m.list = []; for (const t of TIERS) S.eachCell(t, mx, my, half, (ix, iy) => m.todo.push([t, ix, iy])); m.todo.reverse(); }
      while (m.todo.length && performance.now() - t0 < PART_MS) {
        const s = S.inCell(...m.todo.pop());
        if (s && s.x >= m.x && s.x < m.x + m.size && s.y >= m.y && s.y < m.y + m.size) m.list.push(s);
      }
      if (m.todo.length) queue.push(m); else postMessage({ t: 'sites', id: m.id, list: m.list });
    } else if (m.t === 'sat' || m.t === 'thumb') {
      // A picture for the maps (satpixels.js): made into an ImageBitmap here, so the game only receives it
      const t0 = performance.now(), big = m.t === 'sat', n = big ? SAT_N : CHUNK, paint = big && paints.get(paintKey(m))?.slice();
      const pixels = big ? satPixels(gen, m.cx, m.cy, m.season, { gone: m.gone && new Set(m.gone), clear: m.clear, paint }) : thumbPixels(gen, m.cx, m.cy, m.season);
      const ms = performance.now() - t0, out = { t: m.t, id: m.id, ms };
      const bare = () => postMessage({ ...out, pixels }, [pixels.buffer]);   // (no bitmaps in this thread: the numbers, and the game makes it)
      if (typeof createImageBitmap !== 'function') bare();
      else createImageBitmap(new ImageData(pixels, n, n)).then(bmp => postMessage({ ...out, bmp }, [bmp]), bare);
    } else {
      const pixels = paintPixels(gen, m.cx, m.cy, m.season);
      keepPaint(m, pixels);
      postMessage({ t: 'paint', id: m.id, bx: m.bx, bz: m.bz, ci: m.ci, cj: m.cj, season: m.season, pixels }, [pixels.buffer]);
    }
  } catch (e) {
    // (the game does it itself: see terrain.js, onResult)
    console.warn('Suelo (hilo aparte): un trabajo ha fallado', e);
    if (m) postMessage({ t: 'fallo', job: m.t, id: m.id, bx: m.bx, bz: m.bz, ci: m.ci, cj: m.cj, season: m.season, tiles: m.tiles });
  }
  finally { setTimeout(step, 0); }
}
