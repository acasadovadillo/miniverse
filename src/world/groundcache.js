// The relief already computed, saved in the browser (IndexedDB) so as not to compute it again: on reloading, on going
// from the menu to the game, on returning to an area or on leaving a cave, the heights, the ring and the biomes of each
// block (ground.js: blockHeights) come from here in a couple of milliseconds instead of being computed. Only the separate
// thread uses it (genworker.js). It goes in a database of its own ('pueblo-brotes-relieve', with the game's prefix for
// the cleanup), not in that of the saved games (db.js): so it does not change its version nor close its connection to
// another tab in the middle of a game.
// The key carries the relief's fingerprint (groundTag: the seed and the code), and what is saved is bit-for-bit identical
// to what is computed (without rounding anything: otherwise, cracks would appear between a saved block and a new one).
// What is built never goes in here: the levelling is done by the main thread (terrain.js: padded). If something fails, it
// is computed as always.
import { BLOCK } from './ground.js';

const DB = 'pueblo-brotes-relieve', STORE = 'bloques';
const N = BLOCK + 1, M = N + 2;
// What a block takes uncompressed: heights and ring (float32) and biomes of the corners and the centres (one byte)
const FLOATS = N * N + 4 * N, BYTES = FLOATS * 4 + M * M + BLOCK * BLOCK;
const FLUSH_MS = 1000, FLUSH_N = 8;          // it is written in batches: every second or at 8 entries
const TOUCH_MS = 6 * 3600e3;                 // the date of use is only renewed if it is more than 6 hours old (almost without writes)
const QUOTA_MS = 60e3;                       // how often the disk space left is checked

// The heights, shuffled by bytes (all the first bytes of each number, then the second ones…): the exponent and the
// start of the mantissa repeat a lot, and so the compressor takes advantage of them. It is reversible and exact. If the
// block has water, after it goes the wetness of each point (wet: M × M numbers, shuffled the same), from which the shore
// comes (ground.js: blockShore); without water it is not saved (the land blocks, most of them, take the same as before)
const WET = M * M;
function shuffle(src, raw, at) {
  const b = new Uint8Array(src.buffer, src.byteOffset, src.length * 4), L = src.length;
  for (let k = 0; k < 4; k++) for (let i = 0; i < L; i++) raw[at + k * L + i] = b[i * 4 + k];
}
function unshuffle(raw, at, L) {
  const f = new Float32Array(L), b = new Uint8Array(f.buffer);
  for (let k = 0; k < 4; k++) for (let i = 0; i < L; i++) b[i * 4 + k] = raw[at + k * L + i];
  return f;
}
function pack(d) {
  const raw = new Uint8Array(BYTES + (d.wet ? WET * 4 : 0)), f = new Float32Array(FLOATS);
  f.set(d.heights, 0); f.set(d.edge, N * N);
  shuffle(f, raw, 0);
  raw.set(d.corners, FLOATS * 4); raw.set(d.centers, FLOATS * 4 + M * M);
  if (d.wet) shuffle(d.wet, raw, BYTES);
  return raw;
}
function unpack(raw) {
  if (raw.byteLength !== BYTES && raw.byteLength !== BYTES + WET * 4) return null;
  const f = unshuffle(raw, 0, FLOATS);
  const heights = f.slice(0, N * N), edge = f.slice(N * N);
  for (const v of heights) if (!Number.isFinite(v)) return null;
  const wet = raw.byteLength > BYTES ? unshuffle(raw, BYTES, WET) : null;
  return { heights, edge, corners: raw.slice(FLOATS * 4, FLOATS * 4 + M * M), centers: raw.slice(FLOATS * 4 + M * M, BYTES), wet, n: N, m: M };
}
// (does the browser compress in 'deflate-raw'? Chrome 80-102 has the classes but not that format, and then they throw on
// creating them)
const ZIP = (() => { try { new CompressionStream('deflate-raw'); new DecompressionStream('deflate-raw'); return true; } catch { return false; } })();
// The shape of what is saved (pack, unpack and its size) goes in the key alongside the relief's fingerprint: if it
// changes, what came before is no longer read as if it were current (and cleanOld's cleanup takes it away, like what is
// from another relief version)
const FORMAT = (() => { let h = 2166136261; for (const c of String(pack) + String(unpack) + String(shuffle) + String(unshuffle) + BYTES + ':' + WET) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); })();
const through = (u8, stream) => new Response(new Blob([u8]).stream().pipeThrough(stream)).arrayBuffer().then(b => new Uint8Array(b));
const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = tx => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); });

// Opens the database (at most 800 ms: if another tab blocks it or the browser does not allow it, it goes on without
// saving anything). tag: the current fingerprint (groundTag). owner: the thread that cleans up what is from other relief
// versions. max: how many blocks are kept at most (the least used go)
export function openGroundCache({ tag, owner = false, max = 1024 }) {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise(resolve => {
    let settled = false;
    const end = v => { if (!settled) { settled = true; resolve(v); } else if (v) v.close(); };
    setTimeout(() => end(null), 800);
    let r;
    try { r = indexedDB.open(DB, 1); } catch { end(null); return; }
    r.onupgradeneeded = () => { const s = r.result.createObjectStore(STORE, { keyPath: 'k' }); s.createIndex('t', 't'); };
    r.onblocked = () => end(null);
    r.onerror = () => end(null);
    r.onsuccess = () => {
      const db = r.result;
      if (settled) { db.close(); return; }
      end(new GroundCache(db, tag + '.f' + FORMAT, owner, max));
    };
  });
}

class GroundCache {
  constructor(db, tag, owner, max) {
    this.db = db; this.tag = tag; this.max = max; this.off = false;
    this.queue = []; this.timer = 0; this.writing = false;
    this.full = false; this.quotaAt = 0;
    this.stats = { hits: 0, misses: 0, puts: 0, bytes: 0, removed: 0 };
    db.onversionchange = () => { db.close(); this.off = true; };   // (another tab with another version of the database: it is left alone)
    if (owner) this.cleanLater();
  }
  key(bx, bz) { return `${this.tag}|${bx},${bz}`; }
  close() { this.off = true; try { this.db.close(); } catch {} }

  // Several blocks at once (a single transaction): each(b, data) for each { bx, bz } of the list, in its order (that of
  // the list: the nearest, first) and as soon as it is ready; null if it is not there or not valid (then it is computed)
  async get(list, each) {
    if (this.off || !list.length) return;
    const tx = this.db.transaction(STORE, 'readonly'), st = tx.objectStore(STORE), now = Date.now();
    const recs = await Promise.all(list.map(b => req(st.get(this.key(b.bx, b.bz))).catch(() => null)));
    // (they are decompressed one by one: so the first comes out straight away, instead of all at once at the end)
    for (let i = 0; i < list.length; i++) {
      const rec = recs[i], b = list[i];
      if (!rec) { this.stats.misses++; each(b, null); continue; }
      let d = null;
      const t0 = performance.now();
      try { d = unpack(rec.z ? await through(new Uint8Array(rec.b), new DecompressionStream('deflate-raw')) : new Uint8Array(rec.b)); } catch { d = null; }
      if (!d) { this.stats.misses++; this.enqueue({ k: rec.k, del: true }); each(b, null); continue; }   // (broken or of another shape: out, and it is computed)
      this.stats.hits++;
      if (now - rec.t > TOUCH_MS) this.enqueue({ ...rec, t: now });   // (it has been used: it is not among the first to go)
      d.ms = performance.now() - t0;   // (what it cost to get it out: decompressing and undoing the shuffle)
      each(b, d);
    }
  }
  // Saving a newly computed block (d: what blockHeights gives; it is copied here, before it is transferred to the main
  // thread) It never throws: if saving fails, the block is sent anyway (genworker.js) and next time it is computed
  put(bx, bz, d) {
    if (this.off || this.full) return;
    try {
      const raw = pack(d), k = this.key(bx, bz), t = Date.now();
      (ZIP ? through(raw, new CompressionStream('deflate-raw')) : Promise.resolve(raw))
        .then(b => this.enqueue({ k, t, z: ZIP ? 1 : 0, b: b.buffer.byteLength === b.byteLength ? b.buffer : b.slice().buffer }), () => {});
    } catch { /* (it goes on without saving this one) */ }
  }
  enqueue(rec) {
    this.queue.push(rec);
    if (this.queue.length >= FLUSH_N) this.flush();
    else if (!this.timer) this.timer = setTimeout(() => this.flush(), FLUSH_MS);
  }
  // Writing what is pending in a single transaction (already compressed: if one waits for something outside the database
  // inside a transaction, it closes by itself), and then removing the least used if there is too much
  async flush() {
    clearTimeout(this.timer); this.timer = 0;
    if (this.writing || !this.queue.length || this.off) return;
    this.writing = true;
    try {
      await this.checkQuota();
      const list = this.queue.splice(0), tx = this.db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
      for (const r of list) {
        if (r.del) { st.delete(r.k); continue; }
        if (this.full) continue;
        st.put(r); this.stats.puts++; this.stats.bytes += r.b.byteLength;
      }
      await done(tx);
      await this.evict();
    } catch { /* (no room or the database closed: it goes on without saving) */ } finally {
      this.writing = false;
      if (this.queue.length && !this.timer) this.timer = setTimeout(() => this.flush(), FLUSH_MS);
    }
  }
  // The origin (github.io) is shared with other projects and the space the browser gives is «if it fits»: if it fills
  // up, it takes the whole origin away, saved games included. That is why, with more than half used, no more relief is
  // saved
  async checkQuota() {
    if (performance.now() < this.quotaAt || !navigator.storage?.estimate) return;
    this.quotaAt = performance.now() + QUOTA_MS;
    const e = await navigator.storage.estimate().catch(() => null);
    this.full = !!(e && e.quota && e.usage > e.quota * 0.5);
  }
  // If there are more than max blocks, those unused for longest go, until it is down to 90 %
  async evict() {
    const tx0 = this.db.transaction(STORE, 'readonly'), count = await req(tx0.objectStore(STORE).count());
    if (count <= this.max) return;
    let extra = count - Math.floor(this.max * 0.9);
    const tx = this.db.transaction(STORE, 'readwrite'), cur = tx.objectStore(STORE).index('t').openKeyCursor();
    cur.onsuccess = () => { const c = cur.result; if (!c || extra <= 0) return; tx.objectStore(STORE).delete(c.primaryKey); this.stats.removed++; extra--; c.continue(); };
    await done(tx);
  }
  // What is from other relief versions with this same seed will never be valid again: out (what is from other seeds is
  // left: it goes into the cap like the rest). The keys are sorted and start with the fingerprint: they are the two
  // stretches of this seed before and after mine, two range deletions without walking anything
  async cleanOld() {
    if (this.off) return;
    const seed = this.tag.slice(0, this.tag.indexOf('.') + 1), mine = this.tag + '|', END = '\uffff';
    const tx = this.db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
    st.delete(IDBKeyRange.bound(seed, mine, false, true));
    st.delete(IDBKeyRange.bound(mine + END, seed + END, true, false));
    await done(tx);
  }
  // (a few seconds after opening: a write to the table would make the start-up reads wait, which are the ones
  // in a hurry)
  cleanLater(ms = 8000) { setTimeout(() => this.cleanOld().catch(() => {}), ms); }
  async count() { return req(this.db.transaction(STORE, 'readonly').objectStore(STORE).count()); }
}
