// Playing together live: the shared world. The host's game runs it (the first one who comes in). On
// coming in, the others receive its chunks with all their changes and what belongs to everyone (the time and the calendar, the
// house, where each village building is, the commissions and the animals). What is each one's (their character, what they carry, their money,
// their skills, the friendship with the neighbours, what they have discovered…) stays theirs and is saved in their saved game.
//
// While playing, each change in a chunk of the world (felling, mining, building, the garden, the doors, the
// chests…) is sent as the difference between how it was the last time it was sent and how it is, tile by
// tile. The guests send it to the host, who applies it and shares it out to everyone (also to whoever
// did it): so, if two touch the same thing at once, everyone ends up with what the host says. What happens by itself (the
// time, the crops growing, the animals giving their product and where they wander) is run by the host.

import { setFamilyHouse } from './world/village.js';

// What of the saved game belongs to the world (and not to each player)
// (dayBase, timeShift and seenDay: the world's calendar and the last day that dawned in it)
// (rules, worldSpawn, weatherLock and difficulty: the world's rules, where new players appear, the weather an op has
// set and the difficulty)
// (groundDrops: what lies on the world's ground, saved with it and given to whoever comes in; it has no blob: the drops go by
// 'drop' and 'take', live.js. See groundsave.js)
export const SHARED = ['clock', 'house', 'projects', 'boardDone', 'animals', 'farm', 'family', 'dayBase', 'timeShift', 'seenDay', 'wear', 'rules', 'worldSpawn', 'weatherLock', 'difficulty', 'maps', 'defaultGamemode', 'frozenHour', 'places1', 'law', 'missions', 'village', 'deaths', 'npcBones', 'groundDrops', 'lots', 'glut', 'relief', 'tenants', 'eurW'];

// What of the saved world this game does not know: from a newer version (a key that was added later). Whoever runs
// the world saves it again as it is (see worldOf in live.js), so as not to lose it. RETIRED: what was removed from the
// game (the museum), which is not carried along
const RETIRED_SHARED = new Set(['museum', 'oldLand']);
export const unknownShared = shared => Object.fromEntries(Object.entries(shared || {}).filter(([k]) => !SHARED.includes(k) && !RETIRED_SHARED.has(k)));

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
export const copy = v => (v === undefined ? v : structuredClone(v));

// What changed in a chunk: a list of [layer] (remove it), [layer, null, value] (set it whole),
// [layer, tile] (remove what is on that tile) and [layer, tile, value]. The layers are what is felled, what is tilled,
// what is built, the crops, the chests… (v, each computer's change counter, does not count).
export function diffChunk(prev = {}, cur = {}) {
  const ops = [];
  for (const f of new Set([...Object.keys(prev), ...Object.keys(cur)])) {
    if (f === 'v') continue;
    const a = prev[f], b = cur[f];
    if (isMap(a) && isMap(b)) {
      for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!(k in b)) ops.push([f, k]);
        else if (!(k in a) || !same(a[k], b[k])) ops.push([f, k, b[k]]);
      }
    } else if (a === undefined && isMap(b) && Object.keys(b).length) {
      // (a new map goes tile by tile: whole it would overwrite what someone else did in it at the same time)
      for (const k of Object.keys(b)) ops.push([f, k, b[k]]);
    } else if (!same(a, b)) ops.push(b === undefined ? [f] : [f, null, b]);
  }
  return ops;
}
export function applyOps(d, ops) {
  for (const [f, k, v] of ops) {
    if (k === undefined) delete d[f];
    else if (k === null) d[f] = copy(v);
    else if (v === undefined) { if (isMap(d[f])) delete d[f][k]; }
    else { if (!isMap(d[f])) d[f] = {}; d[f][k] = copy(v); }
  }
}

// What belongs to everyone that does not go in the world's chunks: how to read it (without what changes all the time,
// like where each animal is going) and how to set it. RULE: a new one is named the same as its SHARED key, and its
// value is what is saved in it: so an older game that runs it, which does not know it, saves it as it is (unknownBlob
// in live.js)
export const BLOBS = {
  house: {
    get: g => g.house,
    set: (g, v) => {   // (if it is now the family house, the garden changes: the village is rebuilt)
      const was = !!g.house.family;
      Object.assign(g.house, v);
      if (!!v.family !== was) { setFamilyHouse(v.family); g.world.rebuildVillage(); }
    },
  },
  family: { get: g => g.family.v, set: (g, v) => g.family.share(v) },
  board: { get: g => ({ done: g.board.done }), set: (g, v) => g.board.share(v) },
  animals: { get: g => [...g.ranch.animals.map(a => { const { x, y, ...s } = a.toSave(); return s; }), ...g.ranch.unknown], set: (g, v) => g.ranch.share(v) },   // (unknown: those from a newer version, as they are)
  farm: { get: g => g.ranch.farm, set: (g, v) => g.ranch.shareFarm(v) },
  rules: { get: g => g.rules, set: (g, v) => { g.rules = { ...g.rules, ...v }; } },
  worldSpawn: { get: g => g.worldSpawn, set: (g, v) => { g.worldSpawn = v; } },
  weatherLock: { get: g => g.weatherLock, set: (g, v) => { g.weatherLock = v; } },
  difficulty: { get: g => g.difficulty, set: (g, v) => { g.difficulty = v; } },
  // (the places an old world keeps, explore.js: only whoever runs the world writes it, a guest's is never taken)
  places1: { get: g => g.places.places1, set: (g, v) => { if (g.live.role !== 'host') g.places.share(v); } },
  // (where the village's sited buildings stand, villagesites.js: only whoever runs the world chooses it, a guest's is never taken)
  village: { get: g => g.villageSites.v, set: (g, v) => { if (g.live.role !== 'host') g.villageSites.share(v); } },
  // (the plots for sale, lots.js: only whoever runs the world chooses them, a guest's is never taken. Whose each one is goes in
  // its sign's chunk, d.lot)
  lots: { get: g => g.lots?.rec ?? null, set: (g, v) => { if (g.live.role !== 'host') g.lots?.share(v); } },
  // (past which radii the dells, their ponds and the mesas begin, dells.js: only whoever runs the world works them out, a guest's are
  // never taken. The cells themselves come out the same in every game, from the seed, the roads and the places)
  relief: { get: g => g.dells?.rel ?? null, set: (g, v) => { if (g.live.role !== 'host') g.dells?.share(v); } },
  // (the clock of the wear of what is built, wear.js: only whoever runs the world writes it)
  wear: { get: g => ({ d: g.wear.v.d }), set: (g, v) => { if (g.live.role !== 'host') g.wear.share(v); } },
  // (who owes what to the law, law.js: only whoever runs the world writes it; as a list of elements, below)
  law: { get: g => g.law.v, set: (g, v) => { if (g.live.role !== 'host') g.law.share(v); } },
  // (who is dead of somebody's fists and until which day, deaths.js: only whoever runs the world writes it; a guest asks, 'dead')
  deaths: { get: g => g.deaths.v, set: (g, v) => { if (g.live.role !== 'host') g.deaths.share(v); } },
  // (the neighbours' broken limbs while they mend, brawl.js: only whoever runs the world writes it; the others say theirs, 'bw' lb)
  npcBones: { get: g => g.brawl.bones(), set: (g, v) => { if (g.live.role !== 'host') g.brawl.shareBones(v); } },
  // (the tenants living in the houses each player lets, rentout.js: only whoever runs the world writes it; a guest tells theirs, 'let')
  tenants: { get: g => g.rentout?.v ?? {}, set: (g, v) => { if (g.live.role !== 'host') g.rentout?.share(v); } },
  // (the jobs, missions.js: only whoever runs the world writes them; here whole, for a game from before)
  missions: { get: g => (g.missions ? [...g.missions.list.values()] : []), set: (g, v) => { if (g.live.role !== 'host') g.missions?.share(v); } },
  // (what each shop has bought of each thing lately, glut.js: whole only for a game from before; else element by element, below)
  glut: { get: g => g.glut?.v ?? {}, set: (g, v) => { if (g.live.role !== 'host') g.glut?.share(v); } },
  maps: { get: g => g.maps.data, set: (g, v) => { g.maps.data = v || {}; } },   // (what is drawn on the maps)
  defaultGamemode: { get: g => g.defaultGamemode, set: (g, v) => { g.defaultGamemode = v; } },
};

// ---------- what is everyone's, item by item ----------
// The animals, the family and the farm (the silo's hay and the dovecote's mail) do not go whole: whole, one's
// erased the other's (a calf born in the game of whoever runs the world just when the other sent their list,
// without it, vanished). Each one is a list of items with an id that does not change (each animal, each child, each
// dovecote sending; what is no one's, in '@') and only what changed of each item is sent, field by field:
//   ['put', id, all]           a new one
//   ['set', id, field, value]  ['del', id, field]  (a field that is no longer there)
//   ['add', id, field, n]      what is added (the hay, the affection): if two take hay at once, both count
//   ['drop', id]               it is gone (and does not come back: a change that arrives late does not resurrect it)
// As with the chunks' tiles, the guests send it to whoever runs the world, who applies it in the order in
// which it arrives and shares it out to everyone (also to whoever did it): what they say wins. So that something you
// just did is not undone for a moment by what they sent before receiving it, each guest sending carries a number (seq)
// and whoever runs the world says up to which one of each they have applied (ack): their own that does not include it
// yet does not overwrite your fields.
// The older games (without perItem in the greeting) keep to the whole BLOBS lists: see syncMode in live.js.
// In case something got lost on the way (whoever ran it left without applying or sharing it out), whoever runs the world
// sends now and then (and on starting to run it) the whole snapshot ('el' with full): whoever receives it adds what they
// lack, removes what is extra (except their own not yet applied there) and ends up the same. And the guest, if someone
// else starts running it, sends them again their own that the previous one did not get to apply (unsend).
// counters: the fields that are added, and between which values they stay. guestDrops: whether a guest may remove items
// (the animals and the children are only removed by whoever runs the world: if a guest lacks one, it is given back).
// whole: the items of the whole BLOBS list (the older games'), to start from what was last sent whole.
// Ids are not repeated: one removed does not come back (that is why each pregnancy has its own: see Family.netItems)
export const COLLECTIONS = {
  // (bx: a horse's progress to its next heart, Plan F §3.1: added like love, so two partners brushing at once both count;
  // whoever decides the world turns it into hearts)
  animals: { items: g => g.ranch.netItems(), whole: (g, v) => new Map((Array.isArray(v) ? v : []).filter(s => typeof s?.id === 'string').map(s => [s.id, s])), apply: (g, ops) => g.ranch.netApply(ops), counters: { love: [0, 10], bx: [0, 299] }, guestDrops: false,
    // guard(g, id, field, value, peerId, el) → may this guest's change of one field stand? el: the element as the guest's
    // batch leaves it so far. Plan F §3.2: the horses' rider, bagsBy, bags, bond and whistle fields (saddlebags.js
    // horseGuard); every other field and animal passes
    // (and a job's animal, missions/drive.js: nobody makes it theirs but by the job)
    guard: (g, id, f, v, pid, el) => (el?.drove && (f === 'drove' || f === 'owner' || f === 'home' || f === 'at' || f === 'ready' || f === 'expecting') ? false : g.saddlebags?.guard ? g.saddlebags.guard(id, f, v, pid, el) : true) },
  family: { items: g => g.family.netItems(), whole: (g, v) => g.family.netItems(v || {}), apply: (g, ops) => g.family.netApply(ops), guestDrops: false },
  // (hostOnly: a guest's change of it is never taken, whatever it is; it goes back as it is here)
  law: { items: g => g.law.netItems(), whole: (g, v) => new Map(Object.entries(isMap(v) ? v : {})), apply: (g, ops) => g.law.netApply(ops), guestDrops: false, hostOnly: true },
  // (guestWrites: false: a guest never writes it, whatever they send goes back as it is here; they ask with claims.js)
  missions: { items: g => (g.missions ? g.missions.netItems() : new Map()), whole: (g, v) => new Map((Array.isArray(v) ? v : []).filter(j => typeof j?.id === 'string').map(({ id, ...o }) => [id, o])), apply: (g, ops) => g.missions?.netApply(ops), guestDrops: false, guestWrites: false },
  // (what each shop has bought lately, glut.js: each player writes only their own keys, so nothing is summed; only whoever runs
  // the world drops the old days. guardNew: a guest's new key is checked as well, not only its changes)
  glut: { items: g => g.glut?.netItems() ?? new Map(), whole: (g, v) => g.glut?.wholeItems(v) ?? new Map(), apply: (g, ops) => g.glut?.netApply(ops), guestDrops: false, guardNew: true, guard: (g, id, f, v, pid, el) => !!g.glut?.guestMay(id, f, v, pid, el) },
  farm: { items: g => g.ranch.farmItems(), whole: (g, v) => g.ranch.farmItems(v || {}), apply: (g, ops) => g.ranch.farmApply(ops), counters: { hay: [0, Infinity] }, guestDrops: true },
};
const OPS = new Set(['put', 'set', 'del', 'add', 'drop']);
const BAD_FIELDS = new Set(['__proto__', 'constructor', 'prototype']);
const valid = op => Array.isArray(op) && OPS.has(op[0]) && typeof op[1] === 'string' && op[1].length <= 400 && !BAD_FIELDS.has(op[1])
  && (op[0] === 'drop' || (op[0] === 'put' ? isMap(op[2]) : typeof op[2] === 'string' && !BAD_FIELDS.has(op[2]) && (op[0] !== 'add' || Number.isFinite(op[3]))));
const slot = (id, f) => `${id}\u0000${f}`;
// (in inflight, besides the fields: that the item is new, PUT, or that you removed it, DROP)
const PUT = '\u0001put', DROP = '\u0001drop';

// A collection as it was last shared out (base: id → its JSON), what has been removed (gone) and, in the guest, their
// own that they sent and have not yet seen applied by whoever runs the world (inflight: id + field → the seq it was sent
// with)
export class ItemSync {
  constructor(name) {
    this.name = name; this.def = COLLECTIONS[name];
    this.base = new Map(); this.gone = new Set(); this.inflight = new Map(); this.redrop = new Set();
    this.resend = new Map();   // (whoever runs the world) id → fields its guard refused: the next diff sends them to all, as they are
  }
  // From what there is now, without sending anything (on entering the world), or from the whole list just sent or
  // received (whole: playing with an older game; on coming back to this, what changed since then is sent)
  reset(g, whole) {
    this.base.clear(); this.inflight.clear(); this.redrop.clear(); this.resend.clear();
    for (const [id, o] of whole === undefined ? this.def.items(g) : this.def.whole(g, whole)) this.base.set(id, JSON.stringify(o));
  }
  // (guest) You sent it to whoever ran the world and do not know whether they applied it (they left, or someone else runs
  // it): it is left to send again. The fields go with what they are worth (not what was added: whoever runs it now may
  // already have it), what is new whole again and what was removed removed again
  unsend() {
    for (const k of this.inflight.keys()) {
      const [id, f] = k.split('\u0000'), was = this.base.get(id);
      if (f === DROP) this.redrop.add(id);
      else if (f === PUT) this.base.delete(id);
      else if (was !== undefined) { const o = JSON.parse(was); delete o[f]; this.base.set(id, JSON.stringify(o)); }
    }
    this.inflight.clear();
  }
  // (guest) Whether it is yours and not yet applied there: what is new, what was removed or any of its fields
  mine(id) { for (const k of this.inflight.keys()) if (k.startsWith(`${id}\u0000`)) return true; return false; }
  // (a guest) That one field of it is sent and not yet applied by whoever runs the world (saddlebags.js: the lock's answer)
  pending(id, f) { return this.inflight.has(slot(id, f)); }
  // (a guest) That field went out as v, or came from whoever runs the world as v: what was last shared has it
  synced(id, f, v) {
    const was = this.base.get(id);
    if (was === undefined) return false;
    try { return JSON.stringify(JSON.parse(was)[f]) === JSON.stringify(v); } catch { return false; }
  }
  // (whoever runs the world) The whole snapshot: what changed stays as shared out (and what was removed, in gone) and
  // everything goes as put
  full(g) {
    this.diff(g);
    return [...this.def.items(g)].map(([id, o]) => ['put', id, o]);
  }
  // What changed since last time, and it stays as shared out. seq: the sending's number, if you are a guest (your
  // counters go as what you added; those of whoever runs the world, with what they are worth)
  diff(g, seq = null) {
    const ops = [], seen = new Set(), counters = this.def.counters || {};
    for (const [id, o] of this.def.items(g)) {
      seen.add(id);
      const s = JSON.stringify(o), was = this.base.get(id), fx = this.resend.size ? this.resend.get(id) : undefined;
      if (was === s && !fx) continue;
      this.base.set(id, s);
      if (was === undefined) {
        const all = JSON.parse(s); ops.push(['put', id, all]); this.gone.delete(id);
        if (seq !== null) { this.inflight.set(slot(id, PUT), seq); for (const f in all) this.inflight.set(slot(id, f), seq); }
        continue;
      }
      const a = JSON.parse(was), b = JSON.parse(s);
      // (a refused field goes again as it is, also when it did not change here: the guest that was refused may hold
      // something this game never shared, see apply)
      for (const f of new Set([...Object.keys(a), ...Object.keys(b), ...(fx || [])])) {
        if (!(f in b)) { if (f in a || fx?.has(f)) ops.push(['del', id, f]); else continue; }
        else if (!(f in a) || fx?.has(f) || JSON.stringify(a[f]) !== JSON.stringify(b[f])) ops.push(seq !== null && counters[f] && typeof a[f] === 'number' && typeof b[f] === 'number' && !fx?.has(f) ? ['add', id, f, b[f] - a[f]] : ['set', id, f, b[f]]);
        else continue;
        if (seq !== null) this.inflight.set(slot(id, f), seq);
      }
    }
    for (const id of [...this.base.keys()]) if (!seen.has(id)) {
      this.base.delete(id); this.gone.add(id); ops.push(['drop', id]);
      if (seq !== null) { for (const k of [...this.inflight.keys()]) if (k.startsWith(`${id}\u0000`)) this.inflight.delete(k); this.inflight.set(slot(id, DROP), seq); }
    }
    for (const id of this.redrop) if (!seen.has(id) && !ops.some(op => op[1] === id)) { ops.push(['drop', id]); if (seq !== null) this.inflight.set(slot(id, DROP), seq); }
    this.redrop.clear(); this.resend.clear();
    return ops;
  }
  // Changes arrive. fromHost: from whoever runs the world (ack: up to which of your sendings they applied; full: it is the
  // whole snapshot); if not, from a guest and you apply them, since you run it: returns what is not allowed, to give it
  // back as it is here. trusted: from whoever ran it until they handed it to you (the server's world, while it is handed
  // over): it may remove peer: the guest who sent them ({ id, old }). With it, the collection's guard is asked for every
  // field change (set, del, add, and each field a put changes on one that is already here); a refused one goes back as it
  // is here. Without a peer (a caller from before) or with an old one, nothing is asked, as before
  apply(g, ops, fromHost, ack = null, { full = false, trusted = false, peer = null } = {}) {
    const cur = this.def.items(g), out = [], back = [], counters = this.def.counters || {}, sums = new Map();
    const guard = !fromHost && !trusted && this.def.guard && typeof peer?.id === 'string' && peer.id && !peer.old ? this.def.guard : null;
    const staged = guard ? new Map() : null;   // (id → the element as this batch leaves it so far: what the guard reads)
    const view = id => { let o = staged.get(id); if (!o) staged.set(id, (o = { ...cur.get(id) })); return o; };
    // May this field change stand? If not, it goes back to the guest as it is here (as this batch leaves it)
    const allow = (id, f, v) => {
      if (!guard) return true;
      const el = view(id);
      let yes = true;
      try { yes = guard(g, id, f, v, peer.id, el) !== false; } catch (e) { console.warn('guard', this.name, f, e); }   // (a broken rule must not stop the world: as before)
      if (yes) { if (v === undefined) delete el[f]; else el[f] = v; }
      else {
        back.push(f in el ? ['set', id, f, copy(el[f])] : ['del', id, f]);
        // (what is sent back may be newer than what this game last shared, a lock taken here a moment ago: the next diff
        // sends that field to everybody again, so nobody keeps a value that is no longer here)
        let fs = this.resend.get(id); if (!fs) this.resend.set(id, (fs = new Set())); fs.add(f);
      }
      return yes;
    };
    if (fromHost) for (const [k, seq] of this.inflight) if (ack !== null && seq <= ack) this.inflight.delete(k);
    const held = (id, f) => fromHost && this.inflight.has(slot(id, f));   // (yours and not yet applied there: yours stays)
    for (const op of ops) {
      if (!valid(op)) continue;
      const [kind, id, f, v] = op, have = cur.get(id);
      if (!fromHost && !trusted && (this.def.hostOnly || this.def.guestWrites === false)) { back.push(have ? ['put', id, copy(have)] : ['drop', id]); continue; }
      if (kind === 'drop') {
        if (!fromHost && !trusted && !this.def.guestDrops) { if (have) back.push(['put', id, JSON.parse(JSON.stringify(have))]); continue; }   // (so they have it again)
        this.gone.add(id);
        if (fromHost) for (const k of this.inflight.keys()) if (k.startsWith(`${id}\u0000`)) this.inflight.delete(k);
        if (have) { out.push(op); cur.delete(id); }
        continue;
      }
      if (kind === 'put') {
        if (!fromHost && this.gone.has(id)) { back.push(['drop', id]); continue; }   // (it is gone: it is not resurrected)
        // (guardNew: a new element is asked of the guard too, field null: glut.js, a guest writes only keys of its own)
        if (!have && guard && this.def.guardNew) { let yes = true; try { yes = guard(g, id, null, f, peer.id, null) !== false; } catch (e) { console.warn('guard', this.name, e); } if (!yes) { back.push(['drop', id]); continue; } }
        if (!have) { if (held(id, DROP)) continue; out.push(['put', id, f]); cur.set(id, f); if (fromHost) this.gone.delete(id); continue; }   // (you just removed it: it does not come back)
        // (one that is already here: field by field, as if they were set and del; the guard sees each of them, so a put does not
        // get past it)
        for (const k of new Set([...Object.keys(have), ...Object.keys(f)])) {
          if (held(id, k) || BAD_FIELDS.has(k)) continue;
          if (!(k in f)) { if (allow(id, k, undefined)) out.push(['del', id, k]); }
          else if (JSON.stringify(have[k]) !== JSON.stringify(f[k]) && allow(id, k, f[k])) out.push(['set', id, k, f[k]]);
        }
        continue;
      }
      if (!have) { if (!fromHost) back.push(['drop', id]); continue; }   // (of one that is gone)
      if (held(id, f)) continue;
      if (kind === 'add') {
        const range = counters[f] || [-Infinity, Infinity], k = slot(id, f), now = sums.has(k) ? sums.get(k) : Number(have[f]) || 0;
        const n = Math.min(range[1], Math.max(range[0], now + v));
        if (!allow(id, f, n)) continue;
        sums.set(k, n); out.push(['set', id, f, n]);
      } else if (allow(id, f, kind === 'set' ? v : undefined)) out.push(kind === 'set' ? ['set', id, f, v] : ['del', id, f]);
    }
    // (the whole snapshot: what is extra here is removed, except yours that they have not applied there yet)
    if (full) {
      const there = new Set(ops.filter(valid).map(op => op[1]));
      for (const id of cur.keys()) if (!there.has(id) && !this.mine(id)) { out.push(['drop', id]); this.gone.add(id); }
    }
    if (out.length) this.def.apply(g, out);
    // (the guest: what has just arrived stays as shared out, so it is not sent again)
    if (fromHost && out.length) {
      const now = this.def.items(g);
      for (const id of new Set(out.map(op => op[1]))) { const o = now.get(id); if (o) this.base.set(id, JSON.stringify(o)); else this.base.delete(id); }
    }
    return back;
  }
}
