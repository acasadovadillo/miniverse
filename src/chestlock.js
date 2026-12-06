// One writer at a time for a chest of the world, playing together (the roadmap's phase 0, docs/auditoria-ampliacion.md b.1).
// Before, two players with the same chest open could both take the same stack (it doubled), or both put something in
// (the last write won and the other's things were lost). The lock is world data, like the saddlebags' bagsBy
// (saddlebags.js): d.chestBy[tile] = [playerId, worldClockSec], in the chest's chunk.
//   - Opening the window takes it. Whoever decides the world (the host or the world server) takes it at once; a guest
//     writes it and the window stays frozen until the host's changes bring it back as theirs (onHostOps). Held by
//     another, the window shows the chest but nothing moves («Ana is using this chest») until it is free. The holder
//     refreshes it every REFRESH s; whoever decides clears it when it is stale (STALE s) or its player has gone. Closing
//     the window gives it back, in the same message as the last change made in it (the same chunk: one diff).
//   - The host refuses a guest's change of a chest another holds, and a lock that is not free (arbitrateChests, called
//     by live.js 'w' with the guest's changes, like barrow.js arbitrate): it goes back as it is here.
//   - B and C (carry.js chests) and a crew (works.js chestsNear) never pay from a chest another holds; this game does not
//     take away, nor push, a backpack, wheelbarrow, cart or chest another holds (why), and whoever decides refuses it.
//   - The echo: whoever runs the world sends a guest's change back to everybody, the guest too. A guest's own earlier
//     contents of a chest, coming back after it has moved more, used to undo its newer move with the things already in
//     its backpack (a doubling). What this game sent of a chest comes back once, in the order it went: each content it
//     sent (in the last ECHO s) is waited for, and its echo, and that of any older one the host had already overtaken, is
//     not put back into its world (unecho, live.js applyChunk); what it knows of the host's (synced) still takes it. Any
//     other content is the host's word (a refusal, or someone else's change after this game's last one came back): it
//     goes in, and nothing more is waited for. (Before, anything equal to one of the last contents sent was left out, so
//     another's later change that happened to equal one of them was lost here and came back with this game's next change.)
//   - Alone nothing is locked or saved. ?chestlock=0 (opciones.js): no lock, no echo filter: last write wins, as before.
// Cost: nothing per frame without a chest window open; the sweep of whoever decides looks at every chunk every SWEEP s.
import { apagada } from './opciones.js';
import { Profile } from './accounts.js';
import { CHUNK } from './world/gen.js';
import { t } from './i18n.js';
import { ITEMS, knownItem } from './items.js';

export const CHESTLOCK = { STALE: 45, REFRESH: 15, WAIT: 6, SWEEP: 5, FUTURE: 60, ECHO: 6, SENT: 16 };
const FIELD = 'chestBy';
const me = () => Profile.id || 'me';
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const lockOk = L => Array.isArray(L) && L.length === 2 && typeof L[0] === 'string' && Number.isFinite(L[1]);
const tileOf = key => key.split(',').map(Number);
// The fields whose echo is filtered (below): the chests' contents, and what a motor vehicle keeps (carbox.js: one entry per vehicle)
const ECHOED = new Set(['chest', 'vehicleBox']);

// Pure (whoever runs the world): a guest's changes of one chunk, d as it is here. The changes of chests and their locks
// that cannot go are sent back as they are here; the rest pass. by: the guest's player id; ctx: { clock, present(id) }.
// → { ok, back }
export function arbitrateChests(d, ops, by, ctx) {
  const out = { ok: [], back: [] }, locks = { ...(isMap(d?.[FIELD]) ? d[FIELD] : {}) };
  const held = L => lockOk(L) && ctx.clock - L[1] <= CHESTLOCK.STALE && ctx.present(L[0]);   // (stale or gone: as good as free)
  const back = (f, c) => (d?.[f]?.[c] === undefined ? [f, c] : [f, c, copy(d[f][c])]);
  // First the locks (what this message leaves of them): a chest change in the same message as its lock goes with it
  for (const op of ops) {
    const [f, c, v] = op;
    if (f !== FIELD) continue;
    if (typeof c !== 'string') { out.back.push([FIELD, null, copy(d?.[FIELD] || {})]); continue; }   // (the whole field: never from a guest)
    const cur = locks[c], free = !held(cur) || cur[0] === by;
    if (v === undefined || v === null) {
      if (!cur || cur[0] === by) { delete locks[c]; out.ok.push(op); } else out.back.push(back(f, c));   // (only your own: stale ones are the host's to clear)
    } else if (lockOk(v) && v[0] === by && by && v[1] <= ctx.clock + CHESTLOCK.FUTURE && free) { locks[c] = v; out.ok.push(op); }
    else out.back.push(back(f, c));
  }
  const othersHold = c => held(locks[c]) && locks[c][0] !== by;
  // A tile another holds: its contents do not change, and its thing (a backpack, a wheelbarrow, a cart, a chest) is not
  // taken away nor changed either. The guest's changes of that tile all go back as they are here, the take refused whole
  // (as barrow.js arbitrate's refused): before, the thing went and its contents stayed, an orphan chest still open in the
  // holder's window, whose stacks it could take again. A wheelbarrow's or a cart's record (pushed) of a take refused here
  // is refused by barrow.js arbitrate, which sees the take without its tile (live.js calls this first)
  const tileIn = (f, c) => (f === 'pos' ? c.replace(/^placed:/, '') : c), whole = new Set(['chest', 'placed', 'barrow', 'pos']);
  const refused = new Set();
  for (const [f, c] of ops) if ((f === 'chest' || f === 'placed' || f === 'barrow') && typeof c === 'string' && othersHold(c)) refused.add(c);
  for (const op of ops) {
    const [f, c] = op;
    if (f === FIELD) continue;
    if (whole.has(f) && typeof c === 'string' && refused.has(tileIn(f, c))) { out.back.push(back(f, c)); continue; }
    if (f === 'chest' && typeof c !== 'string' && Object.keys(locks).some(othersHold)) { out.back.push(['chest', null, copy(d?.chest || {})]); continue; }
    out.ok.push(op);
  }
  return out;
}

// What a guest puts in a chest is looked at too (the roadmap's phase 0: «validar en el anfitrión lo que entra en cofres»).
// Before, any array went into the world as it came. A slot is { id, n, … } or null; what cannot be one is put right, never
// refused whole, so the guest's other stacks are not lost with it:
//   - a slot that is no item (not an object, an id that is no id, a count that is not a count or not above 0): empty;
//     a count with a fraction: its whole part
//   - an id this game does not know: kept as it is (one of a newer version, items.js knownItem), up to UNKNOWN_N
//   - a stack over its item's size (and over the biggest one of it the chest already had here: one from before a size
//     changed) is split into the chest's empty slots, then into new ones past its end (the window shows those in its last
//     compartment, ui/chest.js compartmentsOf) up to SLOTS; only what does not fit even there goes, and is counted
//   - not an array, or longer than SLOTS (and than what was here), or bigger than BYTES once written: refused, back as here
export const CHEST_CHECK = { SLOTS: 64, BYTES: 65536, UNKNOWN_N: 999 };
const ID_RE = /^[A-Za-z0-9_:.-]{1,64}$/;
// Pure: one chest's contents v from a guest, had what is there now. → { v, fixed (slots put right), lost (items over) } or null (refused)
export function cleanChest(v, had) {
  const C = CHEST_CHECK, prev = Array.isArray(had) ? had : [];
  if (!Array.isArray(v) || v.length > Math.max(C.SLOTS, prev.length)) return null;
  let size = 0;
  try { size = JSON.stringify(v).length; } catch { return null; }
  if (size > C.BYTES) return null;
  const out = v.map(s => (s === undefined ? null : s)), over = [];
  let fixed = 0, lost = 0;
  for (let i = 0; i < out.length; i++) {
    const s = out[i];
    if (s === null) continue;
    if (!isMap(s) || typeof s.id !== 'string' || !ID_RE.test(s.id) || !Number.isFinite(s.n) || !(s.n >= 1)) { out[i] = null; fixed++; continue; }
    let n = Math.floor(s.n);
    const known = knownItem(s.id), most = known ? Math.max(ITEMS[s.id]?.stack || 1, ...prev.filter(q => q?.id === s.id && Number.isInteger(q.n)).map(q => q.n)) : C.UNKNOWN_N;
    if (n !== s.n) fixed++;
    if (n > most) { over.push([i, n - most]); n = most; fixed++; }
    if (n !== s.n) out[i] = { ...s, n };
  }
  for (const [i, k] of over) {
    let left = k;
    const most = out[i].n;
    for (let j = 0; left > 0 && j < C.SLOTS; j++) {
      if (j >= out.length) out.push(null);
      if (out[j] !== null) continue;
      const n = Math.min(left, most);
      out[j] = { ...out[i], n }; left -= n;
    }
    lost += left;
  }
  return { v: out, fixed, lost };
}
// Pure: a guest's changes of one chunk (d as it is here) with every chest's contents looked at (cleanChest). → { ok, back, fixed, lost }
export function checkChests(d, ops) {
  const out = { ok: [], back: [], fixed: 0, lost: 0 }, here = isMap(d?.chest) ? d.chest : {};
  const one = (c, v) => { const r = cleanChest(v, here[c]); if (r) { out.fixed += r.fixed; out.lost += r.lost; } return r; };
  for (const op of ops) {
    const [f, c, v] = op;
    if (f !== 'chest' || v === undefined || v === null) { out.ok.push(op); continue; }
    if (typeof c === 'string') { const r = one(c, v); if (r) out.ok.push(r.fixed ? ['chest', c, r.v] : op); else out.back.push(here[c] === undefined ? ['chest', c] : ['chest', c, copy(here[c])]); continue; }
    if (!isMap(v)) { out.back.push(['chest', null, copy(here)]); continue; }
    const all = {};
    let bad = false;
    for (const [k, w] of Object.entries(v)) { const r = one(k, w); if (r) all[k] = r.v; else if (here[k] !== undefined) all[k] = copy(here[k]); else bad = true; }
    out.ok.push(['chest', c, all]);
    if (bad) out.fixed++;
  }
  return out;
}

export class ChestLock {
  constructor(game) {
    this.game = game;
    this.off = apagada('chestlock');
    this.lock = null;          // this game's: { key 'tx,ty', tile, ok (confirmed), since (g.time), at (world clock of its last write), busy (who holds it) }
    this.win = null;           // the tile whose window is open (also alone: joining with it open takes the lock then)
    this.sent = new Map();     // 'chunk|tile' → [{ s: JSON of what this game sent, t }], oldest first, not come back yet: the echo filter
    this.sweepAt = 0;
  }
  get clock() { return this.game.world?.clock || 0; }
  get world() { return this.game.world; }
  on() { const L = this.game.live; return !this.off && !!L?.joined; }
  decides() { const L = this.game.live; return !L?.joined || L.role === 'host'; }
  present(id) {
    if (!id) return false;
    if (id === me()) return !!this.game.player && this.game.scene === this.game.world;
    return !!this.game.ranch?.player?.(id);
  }
  nameOf(id) { return (id && this.game.live?.nameOf?.(id)) || '?'; }
  dOf(tile) { return this.world?.delta(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK)); }
  // Who holds the chest at tile now (a stale lock, or one of a player gone, is nobody)
  holder(tile) {
    const L = this.dOf(tile)?.[FIELD]?.[`${tile[0]},${tile[1]}`];
    return lockOk(L) && this.clock - L[1] <= CHESTLOCK.STALE && this.present(L[0]) ? L[0] : null;
  }
  // Another player holds it: B, C and the crews leave it alone. sc: the scene the tile is of (the locks are only the world's;
  // a tile of a house or a cave is another place)
  busy(tile, sc = this.game.scene) { if (!this.on() || !Array.isArray(tile) || sc !== this.world) return false; const h = this.holder(tile); return !!h && h !== me(); }
  // Why this game may not take away (or push) the thing at tile of the current scene: another has its window open. '' if it may
  why(tile) { return this.busy(tile) ? t('gui.chest.in_use', { name: this.nameOf(this.holder(tile)) }) : ''; }
  // May this game move the stacks of the chest at tile (its window)? Alone, always
  mine(tile) { if (!this.on() || !Array.isArray(tile) || this.game.scene !== this.world) return true; const L = this.lock; return !!L && L.key === `${tile[0]},${tile[1]}` && L.ok; }
  // For the window: 'ok', 'wait' or the name of whoever holds it
  state(tile) {
    if (this.mine(tile)) return 'ok';
    const L = this.lock, h = this.holder(tile);
    return L?.busy || (h && h !== me()) ? this.nameOf(L?.busy || h) : 'wait';
  }
  write(tile, v) {
    const w = this.world, d = w.delta(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK), true), key = `${tile[0]},${tile[1]}`;
    if (v) (d[FIELD] ||= {})[key] = v;
    else if (d[FIELD]) delete d[FIELD][key];   // (the field stays, empty: gone whole, the diff would send it whole, and a guest may not)
    w.note(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK));
  }
  // The window opens on the chest at tile (or on another one: the one before is given back)
  take(tile) {
    if (!Array.isArray(tile)) return;
    const key = `${tile[0]},${tile[1]}`;
    if (this.lock?.key === key) return;
    this.release();
    this.win = [...tile];
    if (!this.on() || this.game.scene !== this.world) return;
    this.lock = { key, tile: [...tile], ok: false, since: this.game.time, at: 0, busy: null };
    this.ask();
  }
  // Writes the lock if the chest is free (whoever decides has it then and there; a guest waits for the host's word)
  ask() {
    const L = this.lock, h = this.holder(L.tile);
    if (h && h !== me()) { L.busy = h; L.ok = false; return; }
    L.busy = null; L.since = this.game.time; L.at = Math.round(this.clock);
    this.write(L.tile, [me(), L.at]);
    L.ok = this.decides();
  }
  // The window closes: the lock goes (in the same diff as the last change made in it)
  release() {
    const L = this.lock;
    this.lock = null; this.win = null;
    if (!L || !this.world) return;
    const cur = this.dOf(L.tile)?.[FIELD]?.[L.key];
    if (lockOk(cur) && cur[0] === me()) this.write(L.tile, null);
  }
  // (a guest) The host's changes of chunk k: its word on this game's lock
  onHostOps(k, ops) {
    const L = this.lock;
    if (!L || L.ok) return;
    for (const [f, c, v] of ops) {
      if (f === FIELD && c === L.key) { if (lockOk(v) && v[0] === me()) { L.ok = true; L.busy = null; } else { L.busy = lockOk(v) ? v[0] : null; L.since = this.game.time; } }
      else if (f === FIELD && (c === null || c === undefined)) { const v2 = isMap(v) ? v[L.key] : undefined; if (lockOk(v2) && v2[0] === me()) L.ok = true; }
    }
  }
  // (whoever runs the world) live.js 'w': a guest's changes of chunk k
  // (the contents are looked at also with ?chestlock=0: checkChests)
  arbitrate(peer, k, ops) {
    if (!Array.isArray(ops) || !ops.some(([f]) => f === FIELD || f === 'chest')) return null;
    const d = this.world.deltas.get(k), V = checkChests(d, ops);
    if (V.fixed || V.back.length) this.game.live?.warn?.(peer || {}, t('net.chest_fixed', { name: peer?.name || '?', n: V.fixed + V.back.length }));
    if (this.off) return V;
    const A = arbitrateChests(d, V.ok, peer?.id, { clock: this.clock, present: id => this.present(id) });
    return { ok: A.ok, back: [...V.back, ...A.back] };
  }
  // (a guest) What this game sends of chests (live.js flush), for the echo filter
  noteSent(k, ops) {
    if (!this.on()) return;
    const now = this.game.time;
    for (const [f, c, v] of ops) {
      if (!ECHOED.has(f) || typeof c !== 'string') continue;
      const id = `${k}|${f}|${c}`, list = (this.sent.get(id) || []).filter(e => now - e.t <= CHESTLOCK.ECHO);
      list.push({ s: JSON.stringify(v ?? null), t: now });
      if (list.length > CHESTLOCK.SENT) list.shift();
      this.sent.set(id, list);
    }
    if (this.sent.size > 64) for (const [id, list] of this.sent) if (!list.some(e => now - e.t <= CHESTLOCK.ECHO)) this.sent.delete(id);
  }
  // (a guest) The host's changes of chunk k without the ones that only bring back what this game sent of a chest a moment
  // ago (its own echo): those go to what it knows of the host's, not into its world. Each content sent is matched once,
  // the oldest first (the host sends them back in the order they came; one that it overtook before sending is matched
  // with the newer one). Any other content of that chest: the host's word, nothing of this game's is waited for any more
  unecho(k, ops) {
    if (!this.on() || !this.sent.size) return ops;
    const now = this.game.time;
    return ops.filter(([f, c, v]) => {
      if (!ECHOED.has(f) || typeof c !== 'string') return true;
      const id = `${k}|${f}|${c}`, list = this.sent.get(id)?.filter(e => now - e.t <= CHESTLOCK.ECHO);
      if (!list?.length) { this.sent.delete(id); return true; }
      const s = JSON.stringify(v ?? null), i = list.findIndex(e => e.s === s);
      if (i < 0) { this.sent.delete(id); return true; }
      list.splice(0, i + 1);
      if (list.length) this.sent.set(id, list); else this.sent.delete(id);
      return false;
    });
  }
  update() {
    if (!this.on()) { this.lock = null; if (this.sent.size) this.sent.clear(); return; }
    const g = this.game;
    if (this.win && !this.lock && g.scene === this.world) { const t = this.win; this.win = null; this.take(t); }   // (the window was open before playing together)
    const L = this.lock;
    if (L) {
      if (g.scene !== this.world) this.release();
      else if (L.ok) {
        const h = this.holder(L.tile);
        if (h !== me()) { L.ok = false; L.busy = h; L.since = g.time; }   // (cleared by whoever decides, or taken: frozen again)
        else if (this.clock - L.at >= CHESTLOCK.REFRESH) { L.at = Math.round(this.clock); this.write(L.tile, [me(), L.at]); }
      } else if (L.busy ? !this.holder(L.tile) || this.holder(L.tile) === me() : g.time - L.since > CHESTLOCK.WAIT) this.ask();   // (free again, or no word yet: ask again)
    }
    if (this.decides() && g.time - this.sweepAt >= CHESTLOCK.SWEEP) { this.sweepAt = g.time; this.sweep(); }
  }
  // (whoever decides) Stale locks are cleared: too old, or their player has gone
  sweep() {
    const w = this.world, mine = me();
    if (!w?.deltas) return;
    for (const [k, d] of w.deltas) {
      const M = d?.[FIELD];
      if (M === undefined || k.startsWith('u:')) continue;
      if (!isMap(M)) { delete d[FIELD]; continue; }
      for (const [key, L] of Object.entries(M)) {
        if (L?.[0] === mine && this.lock?.key === key) continue;   // (this game's own: kept fresh by update)
        if (!lockOk(L) || !(this.clock - L[1] <= CHESTLOCK.STALE) || !this.present(L[0])) this.write(tileOf(key), null);
      }
    }
  }
}
