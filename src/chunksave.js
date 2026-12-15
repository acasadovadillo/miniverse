// Saving by changed chunks (only on this computer). The whole game is one sealed blob (vault.js), and with a big world every
// autosave sealed and wrote all of it, whatever had changed. With this, each saved game (the account's file, and each
// single-player game: slots.js) has beside its blob a set of small sealed records, the parts: one per region of SIDE×SIDE
// chunks with changes, one per cave, one per big field of the save and one, the head, with the small ones; and a manifest that
// lists every part with its generation and the SHA-256 of its sealed bytes. Each save writes only the parts that changed and
// the manifest, all in one IndexedDB transaction: after a crash there is the save before or the new one, never a mix.
//
// The blob stays, as always, for GitHub, the copies, other computers and older versions of the game: it is made when it goes
// up, on leaving and at least every WHOLE_EVERY. On opening, the newest of the two is used; if the parts are the newest but
// one is missing or does not match the manifest, the blob is used and it is said (broken). A save from before needs nothing:
// its first save here makes the parts.
//
// Two tabs: the manifest carries a random mark (rev), and the one a tab wrote last has to be there still when it writes only
// its changes (looked at inside the transaction); if not, it writes all its parts, so nothing of two games is ever mixed.
// Every record is sealed like the blob, with the account's key and an IV of its own. In clear there is only what there
// was already (the time of the save), a number per part (what each one is, only the manifest says) and the mark.
//
// Keys, in 'vaults', beside the blob's: '<blob>#p:m' (the manifest) and '<blob>#p:<number>'. ?chunksave=0: saved as before (the
// whole blob each time, and the parts are removed with it: what they had is in it); a game saved last in parts still opens.
import { apagada } from './opciones.js';
import { sealText, unsealText, seal, unseal, toB64 } from './vault.js';

export const CHUNKSAVE = !apagada('chunksave');
export const WHOLE_EVERY = 4 * 60 * 1000;   // at most this between whole blobs (a bit over accounts.js UPLOAD_EVERY, which makes one too)
const SIDE = 4;                // chunks per side of a region
const BIG = 4096;              // a field of the save longer than this is a part of its own
const AT_ONCE = 32;            // parts sealed at the same time
const FORMAT = 'miniverse-partes', VERSION = 1;
const MARK = '#p:';
const STORE = 'vaults';
const timeOf = d => d?.save?.savedAt || 0;
const asBytes = b => (b instanceof Uint8Array ? b : new Uint8Array(b));
const sumOf = async bytes => toB64(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
const newRev = () => toB64(crypto.getRandomValues(new Uint8Array(12)));
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

function regionOf(k) {
  const m = /^(-?\d+),(-?\d+)$/.exec(k);
  return m ? `r:${Math.floor(m[1] / SIDE)},${Math.floor(m[2] / SIDE)}` : `k:${k}`;
}

// The game as texts, all at once (so that the parts and the blob are the same moment of it), compared with the last ones
// written (base, or null): { top, saveKeys, texts (part → text: the head and the big fields), chunks (key → { s, ord, region }),
// regions (region → its keys), changed (regions with something new), nextOrd }
export function cut(data, base = null) {
  const top = [], small = [], saveSmall = [], texts = new Map(), chunks = new Map(), regions = new Map(), changed = new Set();
  const fields = [];   // [key, text or null (the save, the deltas)], in order, for the whole text
  let saveKeys = null, saveFields = null, nextOrd = base?.nextOrd || 0, known = 0;
  for (const k of Object.keys(data)) {
    if (k === 'deltas' && Array.isArray(data.deltas)) {
      for (const [ck, d] of data.deltas) {
        if (typeof ck !== 'string' || chunks.has(ck)) throw new Error('odd deltas');
        const s = JSON.stringify(d) ?? 'null', was = base?.chunks.get(ck), region = was ? was.region : regionOf(ck);
        if (was) known++;
        if (was && was.s === s) chunks.set(ck, was); else { chunks.set(ck, { s, ord: was ? was.ord : nextOrd++, region }); changed.add(region); }
        const r = regions.get(region);
        if (r) r.push(ck); else regions.set(region, [ck]);
      }
      top.push(k); fields.push([k, null]);
    } else if (k === 'save' && isObject(data.save)) {
      saveKeys = []; saveFields = [];
      for (const f of Object.keys(data.save)) {
        const s = JSON.stringify(data.save[f]);
        if (s === undefined) continue;
        saveKeys.push(f); saveFields.push([f, s]);
        if (s.length > BIG) texts.set('s:' + f, s); else saveSmall.push(`${JSON.stringify(f)}:${s}`);
      }
      top.push(k); fields.push([k, null]);
    } else {
      const s = JSON.stringify(data[k]);
      if (s === undefined) continue;
      top.push(k); fields.push([k, s]);
      if (s.length > BIG) texts.set('t:' + k, s); else small.push(`${JSON.stringify(k)}:${s}`);
    }
  }
  // (a chunk that is no more: its region is written again, or goes)
  if (base && known < base.chunks.size) for (const [ck, c] of base.chunks) if (!chunks.has(ck)) changed.add(c.region);
  texts.set('head', `{"top":${JSON.stringify(top)},"saveKeys":${JSON.stringify(saveKeys)},"t":{${small.join()}},"s":{${saveSmall.join()}}}`);
  return { texts, chunks, regions, changed, nextOrd, fields, saveFields };
}
const regionText = (c, region) => `[${c.regions.get(region).map(k => { const { s, ord } = c.chunks.get(k); return `[${ord},${JSON.stringify(k)},${s}]`; }).join()}]`;
// The whole game's text: what JSON.stringify(data) gives, without going through it all again
export function wholeText(c) {
  const save = () => `{${c.saveFields.map(([f, s]) => `${JSON.stringify(f)}:${s}`).join()}}`;
  const deltas = () => { const out = []; for (const [k, v] of c.chunks) out.push(`[${JSON.stringify(k)},${v.s}]`); return `[${out.join()}]`; };
  return `{${c.fields.map(([k, s]) => `${JSON.stringify(k)}:${s ?? (k === 'save' ? save() : deltas())}`).join()}}`;
}
// Back from the parts' texts (part → parsed): the game, as it was cut, in the same order
function join(parts) {
  const head = parts.get('head'), data = {};
  if (!head || !Array.isArray(head.top)) throw new Error('head');
  const entries = [];
  for (const [name, v] of parts) if (name.startsWith('r:') || name.startsWith('k:')) for (const e of v) entries.push(e);
  entries.sort((a, b) => a[0] - b[0]);
  const field = (from, k, name) => { if (Object.hasOwn(from, k)) return from[k]; if (!parts.has(name)) throw new Error(name); return parts.get(name); };
  for (const k of head.top) {
    if (k === 'deltas' && !Object.hasOwn(head.t, k) && !parts.has('t:deltas')) data.deltas = entries.map(([, key, d]) => [key, d]);
    else if (k === 'save' && head.saveKeys) { data.save = {}; for (const f of head.saveKeys) data.save[f] = field(head.s, f, 's:' + f); }
    else data[k] = field(head.t, k, 't:' + k);
  }
  return { data, entries };
}

// db: src/db.js (or a test's: without batch, or with on false, everything goes as before, in the whole blob). a: the account, {
// id, key, salt }; key: the blob's in 'vaults'
export function makeLocal(db, { on = CHUNKSAVE } = {}) {
  // What is known of the game being saved: { acc, base (what its parts hold, or null), wholeAt, wholeTime, fails, off }. Only one
  // at a time (the others' texts would stay in memory for nothing)
  let cur = null, curKey = null;
  const parted = !!db.batch;
  const info = { on: on && parted, parts: 0, last: null };
  const stateOf = (a, key) => {
    if (!cur || curKey !== key || cur.acc !== a) { cur = { acc: a, base: null, wholeAt: -Infinity, wholeTime: -Infinity, fails: 0, off: false }; curKey = key; }
    return cur;
  };

  // The parts of a game: null (there are none, or they are another account's), { broken (why), at (when they are from) } or { data, base }
  async function readParts(a, key, newerThan) {
    const pre = key + MARK, rows = new Map(await db.entries(STORE, pre));   // (one transaction: another tab cannot write halfway)
    if (!rows.size) return null;
    const row = rows.get(pre + 'm');
    if (!row?.bytes) return { broken: 'manifest', at: Infinity };
    const savedAt = row.savedAt || 0;
    if (savedAt < newerThan) return null;   // (an older version, or ?chunksave=0, saved the blob after them)
    let m;
    try { m = JSON.parse(await unsealText(asBytes(row.bytes), a.key, a.salt)); } catch (e) { return e.code === 'other_account' ? null : { broken: 'manifest', at: savedAt }; }
    if (m.format !== FORMAT || m.version !== VERSION || m.key !== key || m.rev !== row.rev || m.savedAt !== savedAt) return { broken: 'manifest', at: savedAt };
    const parts = new Map();
    try {
      const list = Object.entries(m.parts);
      for (let i = 0; i < list.length; i += AT_ONCE) await Promise.all(list.slice(i, i + AT_ONCE).map(async ([name, [n, gen, sum]]) => {
        const r = rows.get(pre + n);
        if (!r?.bytes || r.gen !== gen) throw new Error(`${name}: missing`);
        const bytes = asBytes(r.bytes);
        if (await sumOf(bytes) !== sum) throw new Error(`${name}: checksum`);
        parts.set(name, JSON.parse(await unsealText(bytes, a.key, a.salt)));
      }));
      const { data, entries } = join(parts), chunks = new Map(), texts = new Map();
      for (const [ord, k, d] of entries) chunks.set(k, { s: JSON.stringify(d), ord, region: regionOf(k) });
      for (const [name, v] of parts) if (/^[st]:/.test(name)) texts.set(name, JSON.stringify(v));
      return { data, base: { chunks, texts, parts: m.parts, gen: m.gen, next: m.next, rev: m.rev, nextOrd: m.nextOrd } };
    } catch (e) { return { broken: e.message, at: savedAt }; }
  }

  // Writes what changed since base (or all of it) and the manifest, in one transaction: the new base, or null if somebody else
  // wrote in between (then all of it has to be written). It throws if it cannot
  async function writeParts(a, key, c, base, savedAt) {
    const pre = key + MARK, gen = (base?.gen || 0) + 1, parts = {}, todo = [], puts = [], dels = [];
    let next = base?.next || 0;
    const want = (name, same, text) => { const was = base?.parts[name]; if (was && same) parts[name] = was; else todo.push([name, was ? was[0] : next++, text]); };
    for (const [name, s] of c.texts) want(name, base?.texts.get(name) === s, () => s);
    for (const region of c.regions.keys()) want(region, !c.changed.has(region), () => regionText(c, region));
    for (let i = 0; i < todo.length; i += AT_ONCE) await Promise.all(todo.slice(i, i + AT_ONCE).map(async ([name, n, text]) => {
      const bytes = await sealText(a.key, a.salt, text());
      parts[name] = [n, gen, await sumOf(bytes)];
      puts.push([pre + n, { bytes, gen }]);
    }));
    if (base) for (const [name, p] of Object.entries(base.parts)) if (!parts[name]) dels.push(pre + p[0]);
    const rev = newRev(), bytes = await sealText(a.key, a.salt, JSON.stringify({ format: FORMAT, version: VERSION, key, gen, next, nextOrd: c.nextOrd, rev, savedAt, parts }));
    let done = false;
    await db.batch(STORE, (s, range) => {
      const write = () => {
        for (const k of dels) s.delete(k);
        for (const [k, v] of puts) s.put(v, k);
        s.put({ bytes, rev, savedAt }, pre + 'm');
        done = true;
      };
      if (!base) { s.delete(range(pre)); write(); return; }
      const r = s.get(pre + 'm');
      r.onsuccess = () => { if (r.result?.rev === base.rev) write(); };
    });
    if (!done) return null;
    let size = bytes.length;
    for (const [, v] of puts) size += v.bytes.length;
    info.parts = Object.keys(parts).length;
    Object.assign(info.last, { written: puts.length, bytes: info.last.bytes + size, all: !base });
    // (the head is never compared: it has the time of the save)
    const texts = new Map(c.texts); texts.delete('head');
    return { chunks: c.chunks, texts, parts, gen, next, rev, nextOrd: c.nextOrd };
  }
  // The blob (clean: and without its parts, in the same transaction). null, or the error
  async function putWhole(key, bytes, savedAt, clean) {
    try {
      if (parted) await db.batch(STORE, (s, range) => { if (clean) s.delete(range(key + MARK)); s.put({ bytes, savedAt }, key); });
      else await db.put(STORE, { bytes, savedAt }, key);
      info.last.bytes += bytes.length; info.last.whole = true;
      return null;
    } catch (e) { return e || new Error('IndexedDB'); }
  }

  // No room even in the parts' place: they are removed first, apart. They may be the newest save there is, so if the blob does not
  // fit even so they go back (unless another tab has saved its own meanwhile). null, or the error
  async function makeRoom(key, bytes, savedAt, err) {
    const pre = key + MARK;
    let rows = [];
    try { rows = await db.entries(STORE, pre); if (rows.length) { await db.delPrefix(STORE, pre); err = await putWhole(key, bytes, savedAt, false); } } catch { /* (as it was) */ }
    if (err && rows.length) {
      await db.batch(STORE, s => { const r = s.get(pre + 'm'); r.onsuccess = () => { if (!r.result) for (const [k, v] of rows) s.put(v, k); }; })
        .catch(e => console.warn('Saving by chunks:', e));
    }
    return err;
  }

  return {
    info,
    // The newest whole game there is here: { data (or null), broken (why what was newest could not be used, or null), at (when that was saved) }
    async read(a, key) {
      const st = stateOf(a, key);
      st.base = null;
      const row = await db.get(STORE, key).catch(() => null), blobAt = row?.bytes ? row.savedAt || 0 : -Infinity;
      st.wholeTime = blobAt;
      const tryParts = newerThan => (parted ? readParts(a, key, newerThan).catch(e => ({ broken: e?.message || 'IndexedDB', at: Infinity })) : null);
      const use = (p, broken) => {
        if (on) { st.base = p.base; info.parts = Object.keys(p.base.parts).length; }
        return { data: p.data, broken, at: blobAt };
      };
      let p = await tryParts(blobAt);
      if (p?.data) return use(p, null);
      const blob = row?.bytes ? await unseal(asBytes(row.bytes), a.key, a.salt).catch(() => null) : null;
      // (the blob is the newest, but it does not open: the parts of before, if there are)
      if (row?.bytes && !blob && !p) { p = await tryParts(-Infinity); if (p?.data) return use(p, 'blob'); }
      if (p?.broken) console.warn(`The parts of the save (${p.broken}): the whole copy is used`);
      return { data: blob, broken: p?.broken || null, at: p?.at };
    },
    // Saves it here: { local (whether it was), bytes (the sealed blob, if one was made: whole asks for it) }
    async write(a, key, data, { whole = false, savedAt = timeOf(data) } = {}) {
      const t0 = Date.now();
      info.last = { written: 0, bytes: 0, all: false, whole: false, ms: 0 };
      const st = stateOf(a, key), by = on && parted && !st.off;
      // (texts now, before waiting for anything: the game goes on and changes them)
      let c = null;
      if (by) { try { c = cut(data, st.base); } catch (e) { console.warn('Saving by chunks:', e); } }
      if (!c) {
        st.base = null;
        const bytes = await seal(a.key, a.salt, data), err = await putWhole(key, bytes, savedAt, parted);
        info.last.ms = Date.now() - t0;
        return { local: !err, bytes };
      }
      const due = whole || !(t0 >= st.wholeAt && t0 - st.wholeAt < WHOLE_EVERY) || savedAt < st.wholeTime;   // (or the clock went back: the newest has to be the blob too)
      let ok = false;
      try {
        let base = await writeParts(a, key, c, st.base, savedAt);
        if (!base) base = await writeParts(a, key, c, null, savedAt);   // (another tab wrote: all of it)
        st.base = base; st.fails = 0; ok = true;
      } catch (e) { st.fails++; console.warn('Saving by chunks:', e); }   // (nothing was written: what there was, and base, still hold)
      if (ok && !due) { info.last.ms = Date.now() - t0; return { local: true, bytes: null }; }
      const bytes = await sealText(a.key, a.salt, wholeText(c));
      // (no room for both, or the parts fail again: only the blob from here on, as before)
      let giveUp = st.fails > 1, err = await putWhole(key, bytes, savedAt, giveUp);
      if (err && !giveUp) { giveUp = true; err = await putWhole(key, bytes, savedAt, true); }
      if (err && !ok && err.name === 'QuotaExceededError') err = await makeRoom(key, bytes, savedAt, err);
      if (!err) { st.wholeAt = t0; st.wholeTime = savedAt; if (giveUp) { st.off = true; st.base = null; } }
      info.last.ms = Date.now() - t0;
      // (only the parts, and a blob with a later time is still there, the clock went back: that one would be opened, so it is not saved)
      return { local: !err || (ok && savedAt >= st.wholeTime), bytes };
    },
    // The parts of a game that is removed
    drop: key => { if (curKey === key) cur = curKey = null; return db.delPrefix ? db.delPrefix(STORE, key + MARK) : Promise.resolve(); },
    // And all those of an account that is deleted, its single-player games' too
    async dropAccount(id) {
      if (!parted) return;
      await db.batch(STORE, (s, range) => {
        for (const pre of [id + MARK, `${id}#slot:`]) { const r = s.getAllKeys(range(pre)); r.onsuccess = () => { for (const k of r.result) if (k.includes(MARK)) s.delete(k); }; }
      });
    },
    forget() { cur = curKey = null; info.parts = 0; },
  };
}
