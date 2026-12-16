// El hilo aparte que calcula el suelo (ver ground.js): las alturas de cada bloque de terreno, los biomas de sus
// casillas y los píxeles de la textura de cada trozo. El juego le pide los trabajos (terrain.js) con una prioridad
// (lo más cercano a la cámara, antes) y le avisa de los que ya no hacen falta; él los va haciendo de uno en uno y
// devuelve los números, sin copiarlos (transferidos). Así el hilo del juego no se para al estrenar terreno.
// El relieve ya calculado se guarda en el navegador (groundcache.js): un bloque guardado no pasa por la cola, sale en
// cuanto se lee (un par de milisegundos), y solo se calcula lo que nunca se ha visto.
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
import { readyKept, useKept, keptTag } from './keptland.js';

// (?relieve=0 en la dirección del hilo: sin guardar nada; ?relieve-max=N: cuántos bloques como mucho. Ver terrain.js y
// opciones.js)
const CACHE = !apagada('relieve'), MAX = +opcion('relieve-max') || 1024;
let gen = null, tag = '', genKept = '';
let cache = null, cacheDb = null, cacheTag = '', cleaned = false;   // (cache: la promesa de abrir la base; cacheDb: ya abierta)
const queue = [];   // trabajos pendientes: { t: 'block' | 'paint' | …, id, pri, … }
// (a igual prioridad, primero la forma, luego la pintura y luego lo demás: terrain.js da a los bloques que hacen falta
// para empezar a jugar una prioridad menor que la de cualquier pintura)
// (the maps' pictures, sat and thumb, last of all: terrain.js askMap also gives them a pri behind any other)
// (and what the 3D map stands on, satmesh and sattrees: satpixels.js; the whole map's, far and sites: ui/mapall.js; and the planet's
// pictures, globe: globepixels.js)
const RANK = { block: 0, paint: 1, ao: 2, lines: 2, satmesh: 3, far: 3, sites: 3, sat: 4, thumb: 4, sattrees: 5, globe: 6 };
const PART_MS = 12, GLOBE_MS = 20;   // (ms at a time of far and sites, and of globe, so that the ground never waits long)
const waiting = new Map(), reading = new Set(), gone = new Set();   // bloques esperando a la caché, los que se están leyendo y los quitados mientras
const stats = { calc: 0, msCalc: 0, hits: 0, msHit: 0 };
let pumping = false, batching = false;
// The last paints of the ground made here (16 KB each), for the maps' pictures of the same chunks: painting is most of what
// one costs, and the minimap only shows what has just been painted
const PAINTS = 160, paints = new Map(), paintKey = m => `${m.cx},${m.cy},${m.season}`;
function keepPaint(m, pixels) { const k = paintKey(m); paints.delete(k); paints.set(k, pixels.slice()); if (paints.size > PAINTS) paints.delete(paints.keys().next().value); }

// El mundo es siempre el mismo (WORLD_SEED): se prepara al arrancar el hilo y la base se abre ya, mientras el juego aún
// está empezando la partida; así, cuando llegan los primeros bloques, lo guardado se lee sin esperar a nada
useSeed(WORLD_SEED);

// (a game of before the Earth: its old generator is loaded first, and what is asked meanwhile waits its turn)
let hold = null;
onmessage = e => {
  const m = e.data;
  if (hold) { hold.push(e); return; }
  if (m.t === 'init' && m.kept && !m.ready) {
    hold = [];
    const go = ready => { const q = hold; hold = null; onmessage({ data: { ...m, kept: ready ? m.kept : null, ready: true } }); for (const x of q) onmessage(x); };
    readyKept(m.kept).then(() => go(true), err => { console.warn('Suelo: la tierra de antes no se ha cargado', err); setTimeout(() => { throw err; }, 0); });
    return;
  }
  if (m.t === 'init') {
    useKept(m.kept || null);
    setVillage(m.village); setFamilyHouse(m.family);
    useSeed(m.seed); useRoads(m.roads);
    // (el primer hilo limpia lo guardado de otras versiones del relieve, una vez y pasados unos segundos: ver cleanLater)
    if (m.owner && !cleaned && cache) { cleaned = true; cache.then(c => c?.cleanLater()).catch(() => {}); }
  } else if (m.t === 'village') { setVillage(m.village); setFamilyHouse(m.family); gen?.fields.clear(); gen?.satTrees?.clear(); paints.clear(); }
  else if (m.t === 'roads') useRoads(m.roads);
  else if (m.t === 'block') {
    if (cache) { waiting.set(m.id, m); if (!batching) { batching = true; setTimeout(readBatch, 0); } }
    else { queue.push(m); pump(); }
  } else if (m.t in RANK) { queue.push(m); pump(); }
  else if (m.t === 'drop') {
    const ids = new Set(m.ids);
    for (let i = queue.length - 1; i >= 0; i--) if (ids.has(queue[i].id)) queue.splice(i, 1);
    for (const id of ids) { waiting.delete(id); if (reading.has(id)) gone.add(id); }
  }
};

// The roads of the world (the list of what was built where they would go: roads.js setKept), or none
function useRoads(kept) {
  const r = kept ? roadsFor(gen.seed) : null, changed = r?.setKept(kept);
  if (gen.roads === r && !changed) return;
  gen.setRoads(r); paints.clear();
}
// El generador y la huella del relieve para una semilla, y su base abierta (una por huella: el menú y la partida tienen
// el mismo mundo y la comparten)
function useSeed(seed) {
  if (gen?.seed === (seed | 0) && genKept === keptTag()) return;
  genKept = keptTag(); gen = new WorldGen(seed); tag = groundTag(gen); paints.clear();
  if (!CACHE || cacheTag === tag) return;
  cache?.then(c => c?.close());
  cacheTag = tag; cacheDb = null;
  const c = openGroundCache({ tag, max: MAX });
  cache = c; c.then(v => { if (cache !== c) return; if (v) cacheDb = v; else cache = null; });
}

// Los bloques pedidos en el mismo momento se leen juntos (una transacción) y cada uno se manda en cuanto está; los que
// no están, a la cola de siempre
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
    d.shore = d.water && d.wet ? blockShore(d.wet, d.n, d.corners, shoreBiome(m.bx * BLOCK, m.bz * BLOCK, gen.seed)) : null;   // (la orilla, de lo mojado guardado)
    stats.hits++; stats.msHit += (d.ms || 0) + performance.now() - t1;   // (lo que cuesta: descomprimir y las normales)
    post(m, d, true);
  };
  c.then(db => db?.get(list, finish)).catch(() => {}).then(() => {
    for (const m of list) finish(m, null);   // (lo que no ha salido de la base, por lo que sea: a calcular)
  });
}

function post(m, d, cached) {
  const colors = blockColors(gen, m.bx, m.bz, m.season);
  const { heights, edge, normals, water, corners, centers, n, m: mm, shore } = d;
  postMessage({ t: 'block', id: m.id, bx: m.bx, bz: m.bz, heights, edge, normals, water, corners, m: mm, centers, w: BLOCK, n, colors, cached, stats, shore },
    [heights.buffer, edge.buffer, normals.buffer, corners.buffer, centers.buffer, colors.buffer, ...(shore ? [shore.buffer] : [])]);
}

// Un trabajo cada vez, dejando entre uno y otro que lleguen mensajes (para quitar trabajos o cambiar prioridades). Si
// uno falla, la cola sigue (si no, se quedaría parada para siempre y no llegaría nada más de este hilo)
function pump() { if (!pumping) { pumping = true; setTimeout(step, 0); } }
function step() {
  // (la sombra de contacto no necesita el generador: lo que no sea eso espera a que lo haya)
  if (!queue.length || (!gen && !queue.some(q => q.t === 'ao'))) { pumping = false; return; }
  let m = null;
  try {
    queue.sort((a, b) => a.pri - b.pri || RANK[a.t] - RANK[b.t]);
    m = gen ? queue.shift() : queue.splice(queue.findIndex(q => q.t === 'ao'), 1)[0];
    if (m.t === 'ao') {
      // La sombra de contacto de unos trozos de un bloque: las formas ya vienen juntas (contact3d.js); aquí, los píxeles
      const pixels = m.tiles.map(ti => rasterTile(m.shapes, m.x0 + (ti % 4) * CHUNK, m.z0 + ((ti / 4) | 0) * CHUNK, new Uint8Array(TILE * TILE * 2)));
      postMessage({ t: 'ao', id: m.id, bx: m.bx, bz: m.bz, tiles: m.tiles, seqs: m.seqs, pixels }, pixels.map(p => p.buffer));
    } else if (m.t === 'block') {
      const t0 = performance.now(), d = blockHeights(gen, m.bx, m.bz);
      stats.calc++; stats.msCalc += performance.now() - t0;
      // (a guardar: put copia los números en el momento, porque luego se transfieren al hilo principal y aquí se quedan
      // vacíos; si la base aún se está abriendo, se copian ya y se guardan al abrirse. Guardar nunca impide mandarlo)
      try {
        if (cacheDb) cacheDb.put(m.bx, m.bz, d);
        else if (cache) { const copy = { heights: d.heights.slice(), edge: d.edge.slice(), corners: d.corners.slice(), centers: d.centers.slice(), wet: d.wet && d.wet.slice() }; cache.then(c => c?.put(m.bx, m.bz, copy)).catch(() => {}); }
      } catch { /* (sin guardar) */ }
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
    // (el juego lo hace él: ver terrain.js, onResult)
    console.warn('Suelo (hilo aparte): un trabajo ha fallado', e);
    if (m) postMessage({ t: 'fallo', job: m.t, id: m.id, bx: m.bx, bz: m.bz, ci: m.ci, cj: m.cj, season: m.season, tiles: m.tiles });
  }
  finally { setTimeout(step, 0); }
}
