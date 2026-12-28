// What a motor vehicle keeps (docs/planes/PLAN-coche-interior.md T6, as Project Zomboid's and RDR2's): the glovebox and the front
// doors' pockets, the boot with its side pockets, and up to LOADS big things (logs, carcasses, the strongbox) in its load bay.
//   - Where it lives: OUT of the record, in the chunk's own field d.vehicleBox[id] = { gb, bt, bl, gbBy, btBy }
//     (world/vehiclerec.js): gb the glovebox's GB stacks (4, then 2 in each front door: the driver's, the passenger's), bt the
//     boot's BT stacks (16 and two side pockets of 2), bl its big things ([[id, day, cq?]…], as the cart's: barrow.js
//     cleanLoads) and the two locks. Written only when what is in it changes, saved with the chunk, sent as any change of it (one
//     op per vehicle), and moved with the vehicle when whoever decides parks it in another chunk (putVehicle). The driver's
//     record, written again every few seconds, never carries it.
//   - Seated, G tapped (or the vehicle's menu, E held) opens what is in reach: from a front seat the glovebox and that seat's
//     door pocket (its lid opens in the model: the record's dr GLOVEBOX), from behind the boot. From outside, E at the tailgate
//     opens the boot (the tailgate lifts: dr TAIL) with the vehicle stopped; a big thing in the arms there is loaded instead
//     (no more «hands full» at a vehicle: it goes in the bay). The two-sided window of ui/chest.js, its compartments in
//     COMPARTMENTS (kind 'glovebox' / 'boot'), with a weight for each (CAP) and the bay's row of big things, each with its «Take».
//   - One writer at a time (as the saddlebags' bagsBy and the chests' chestBy, saddlebags.js and chestlock.js): gbBy and btBy =
//     [playerId, worldClockSec]. Whoever decides takes it at once; a guest writes it and the window opens once whoever decides
//     sends it back as theirs (onHostOps; WAIT s at most). The holder refreshes it every REFRESH s, closing the window gives it
//     back, whoever decides clears a stale one (STALE s, or its player gone: sweep, from vehicles.sweep). Whoever decides checks
//     every change a guest sends (arbitrateBox, from vehicles.arbitrate): a lock only free and in reach, contents only by the one
//     holding its lock (looked at as a chest's: chestlock.js cleanChest), the big things never (they go by the claim
//     vehicle_load). What a guest sends of it is not undone by its own echo (chestlock.js unecho). A locked vehicle (the record's
//     lk) opens only to its owners or whoever sits in it; the village's ones are never locked: open to everybody.
//   - B and C pay from the boot of an ours vehicle (the village's too) within BUILD_STATION_REACH, as from the saddlebags
//     (carry.js chests): a guest asks for its lock quietly while B or C is open.
//   - Its weight (stacks and big things) is the chassis' load (drive.js setCargo): a loaded vehicle is slower to speed up and to
//     stop. The big things are drawn in the bay (draw, from three/vehicles3d.js; three/carry3d.js models).
// Cost: nothing per frame with no vehicle near and no window open; drawn, a look at the record's dr and the entry per vehicle.
import { register } from './carkeys.js';
import { registerVehicleMenu } from './ui/vehiclewheel.js';
import { compartmentsOf } from './ui/chest.js';
import { VEHICLES, VEHICLE_BOX, DOOR, validVehicleId } from './world/vehiclerec.js';
import { BULKY, CART, stackKg } from './carry-items.js';
import { cleanLoads } from './barrow.js';
import { cleanChest } from './chestlock.js';
import { cleanCq, kgOf } from './quality.js';
import { CLAIMS } from './claims.js';
import { BUILD_STATION_REACH } from './build.js';
import { Profile } from './accounts.js';
import { t, noun } from './i18n.js';
import { Audio } from './audio.js';
import { dxOf } from './world/planet.js';
import { reportFault } from './faults.js';

// GB, BT: the stacks; PART: the field of each and its lock; STALE, REFRESH, WAIT, FUTURE: the locks' (as chestlock.js); STILL: m/s
// under which the boot opens from outside and big things go in or out; TAIL_REACH / TAIL_KEEP: m from the tailgate to open it
// and to keep its window; PAY: m to the vehicle for B and C (and whoever decides' leeway for a guest's lock of the boot)
export const BOX = { GB: 8, BT: 20, STALE: 45, REFRESH: 15, WAIT: 8, FUTURE: 60, STILL: 0.5, TAIL_REACH: 2.2, TAIL_KEEP: 3.2, PAY: BUILD_STATION_REACH };
const PART = { gb: { size: BOX.GB, lock: 'gbBy' }, bt: { size: BOX.BT, lock: 'btBy' } };
const KNOWN = new Set(['gb', 'bt', 'bl', 'gbBy', 'btBy']);
// kg each compartment takes (all: the whole container): the glovebox 5, a door pocket 3, the boot 120
export const CAP = { glovebox: { glovebox: 5, door_pocket: 3 }, boot: { all: 120 } };
// The big things each kind's bay takes (the 4x4's as the cart's; the supermini's boot, two; the sports cars', one)
export const LOADS = { offroad: CART.LOADS, hatch: 2, coupe: 1, supercar: 1 };
export const loadsMost = k => LOADS[k] ?? 2;
// Where they lie in the bay (model frame, m: x left, y up, z forwards): one place per load, the first ones on its floor
const BAY = {
  offroad: { y: 0.63, at: [[0, 0, -1.52], [0, 0, -1.98], [0, 0.22, -1.62], [0, 0.22, -1.9]] },
  hatch: { y: 0.46, at: [[0, 0, -1.3], [0, 0.2, -1.42]] },
  coupe: { y: 0.6, at: [[0, 0, -1.5]] }, supercar: { y: 0.42, at: [[0, 0, 1.55]] },
};
const BAY_HOLD = { shoulder: { rot: [0, 0, 0], s: 1 }, across: { rot: [0, Math.PI / 2, 0], s: 0.72 }, front: { rot: [0, 0, 0], s: 0.85 } };
const me = () => Profile.id || 'me';
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const lockOk = L => Array.isArray(L) && L.length === 2 && typeof L[0] === 'string' && Number.isFinite(L[1]);
const pad = (c, n) => { const out = Array.isArray(c) ? c.slice(0, n).map(s => (s ? { ...s } : null)) : []; while (out.length < n) out.push(null); return out; };
const hasAny = c => Array.isArray(c) && c.some(Boolean);
// The front seats' door pocket in gb (the driver's, then the passenger's), and the window's view of it from a front seat: the
// glovebox, then that seat's pocket
const POCKET = [4, 6];
const viewIdx = seat => [0, 1, 2, 3, POCKET[seat], POCKET[seat] + 1];

// Pure: the kg of an entry (its stacks and big things)
export function boxKg(E) {
  if (!isMap(E)) return 0;
  let k = 0;
  for (const f of ['gb', 'bt']) if (Array.isArray(E[f])) for (const s of E[f]) k += stackKg(s);
  for (const [id, , cq] of cleanLoads(E.bl, 9)) k += kgOf(id, cleanCq(cq));
  return k;
}
// The kg the window's title says: the glovebox's own 4 stacks (not the pockets), or all the boot's stacks (not its big things)
const partKg = (E, part) => (isMap(E) && Array.isArray(E[part]) ? E[part].slice(0, part === 'gb' ? POCKET[0] : BOX.BT).reduce((k, s) => k + stackKg(s), 0) : 0);
// Pure: an entry tidied: the stacks padded (or gone when empty), the big things checked, nothing empty left (null: nothing in it)
export function tidyBox(E, most = CART.LOADS) {
  if (!isMap(E)) return null;
  const o = { ...E };
  for (const [f, P] of Object.entries(PART)) { if (hasAny(o[f])) o[f] = pad(o[f], P.size); else delete o[f]; if (!lockOk(o[P.lock])) delete o[P.lock]; }
  const l = cleanLoads(o.bl, most);
  if (l.length) o.bl = l; else delete o.bl;
  return Object.keys(o).length ? o : null;
}
// Pure (whoever runs the world): a guest's changes of one chunk's d.vehicleBox, d as it is here. by: the guest's id; ctx: { clock,
// present(pid), may(id, part, pid) (in reach: vehicles' seats and places) }. A lock only free (or theirs) and in reach; the
// contents of a part only by whoever already held its lock here (not one taken in this same message), looked at as a chest's; the big things
// and anything else as they are here. → { ok, back (what goes back to the guest: as it is here now), rest (other fields) }
export function arbitrateBox(d, ops, by, ctx) {
  const out = { ok: [], back: [], rest: [] }, B = isMap(d?.[VEHICLE_BOX]) ? d[VEHICLE_BOX] : {}, V = isMap(d?.[VEHICLES]) ? d[VEHICLES] : {};
  const fresh = L => lockOk(L) && ctx.clock - L[1] <= BOX.STALE && ctx.present(L[0]);
  const here = c => (B[c] === undefined ? [VEHICLE_BOX, c] : [VEHICLE_BOX, c, copy(B[c])]);
  for (const op of ops) {
    const [f, c, v] = op;
    if (f !== VEHICLE_BOX) { out.rest.push(op); continue; }
    if (typeof c !== 'string') { if (Object.keys(B).length) out.back.push([VEHICLE_BOX, null, copy(B)]); continue; }   // (the whole field: never from a guest)
    const cur = isMap(B[c]) ? B[c] : {}, nv = v === undefined || v === null ? {} : v;
    if (!by || !validVehicleId(c) || !isMap(V[c]) || !isMap(nv)) { out.back.push(here(c)); continue; }
    const res = copy(nv);
    for (const [p, P] of Object.entries(PART)) {
      const L = cur[P.lock], N = nv[P.lock], had = fresh(L) && L[0] === by;
      if (!same(L, N)) {
        const ok = N === undefined || N === null ? !lockOk(L) || L[0] === by   // (only your own: a stale one is whoever decides' to clear)
          : lockOk(N) && N[0] === by && N[1] <= ctx.clock + BOX.FUTURE && (!fresh(L) || L[0] === by) && ctx.may(c, p, by);
        if (!ok) { if (L === undefined) delete res[P.lock]; else res[P.lock] = copy(L); }
        else if (N === null) delete res[P.lock];
      }
      if (same(cur[p], nv[p])) continue;
      // (only by whoever already held its lock here: a lock taken in this same message comes with the guest's copy, maybe older
      // than what whoever decides wrote meanwhile without a lock, B, C or the kitchen; a guest's window opens on the answer)
      const C = had && (nv[p] === undefined || nv[p] === null ? { v: null } : Array.isArray(nv[p]) && nv[p].length <= P.size ? cleanChest(nv[p], cur[p]) : null);
      if (!C) { if (cur[p] === undefined) delete res[p]; else res[p] = copy(cur[p]); }
      else if (C.v === null) delete res[p]; else res[p] = C.v;
    }
    for (const k of new Set([...Object.keys(cur), ...Object.keys(res)])) if (!PART[k] && !KNOWN.has(k) || k === 'bl') { if (cur[k] === undefined) delete res[k]; else res[k] = copy(cur[k]); }
    const empty = !Object.keys(res).length;
    out.ok.push(empty ? [VEHICLE_BOX, c] : [VEHICLE_BOX, c, res]);
    if (!same(empty ? undefined : res, v === null ? undefined : v)) out.back.push(empty ? [VEHICLE_BOX, c] : [VEHICLE_BOX, c, copy(res)]);
  }
  return out;
}

// A big thing in or out of a vehicle's bay (a guest's claim, in whoever decides; this game's own too): { id, put, day, cq } or
// { id, take (its index), want (its id) }. The vehicle stopped, the player in reach, not locked to them, room in the bay
CLAIMS.vehicle_load = (g, c, d, k, extra) => {
  const B = g.vehicles?.box, r = validVehicleId(c.id) && isMap(d?.[VEHICLES]) ? d[VEHICLES][c.id] : null;
  if (!B || !isMap(r) || B.loadWhy(c.id, r, c.by)) return false;
  return B.loadIn(d, c, r, extra);
};

let ON = null;   // (the game's: the key and the menu's entry, registered once, act on it)
function keysOnce() {
  if (keysOnce.done) return;
  keysOnce.done = true;
  register('KeyG', { tap: () => ON?.key() });
  registerVehicleMenu({ id: 'box', label: c => t(c.seat <= 1 ? 'vehicle.glovebox' : 'vehicle.boot'), show: c => c.seat >= 0, run: () => ON?.key() });
}

export class CarBox {
  constructor(vehicles) {
    this.V = vehicles; ON = this;
    keysOnce();
    this.lock = null;     // this game's: { id, part ('gb' | 'bt'), ok (confirmed), since (g.time), at (world clock of its last write), open (the window once confirmed), quiet (for B and C), from }
    this.win = null;      // the window open: { id, part, seat (a front seat's view of the glovebox), tail (opened at the tailgate: it lifted it), view, from }
    this.quietAt = 0; this.massAt = 0;
    this.waits = new Set();   // (a guest) 'id|i' of the big things asked to take
    this.sigs = new Map();    // id → { E, sig } (the drawing's: what is in the bay)
  }
  get game() { return this.V.game; }
  get clock() { return this.game.world?.clock || 0; }
  decides() { return this.V.decides(); }
  guest() { return this.V.guest(); }
  reset() { this.lock = null; this.win = null; this.waits.clear(); this.sigs.clear(); }
  present(pid) { return this.game.chestlock ? this.game.chestlock.present(pid) : pid === me(); }
  nameOf(pid) { return this.V.whoName(pid); }

  // ---------- reading ----------
  // Its entry (the world's object, in the chunk where its record is) or null
  entry(id) { const e = this.V.find(id), B = e && this.game.world?.deltas.get(e.key)?.[VEHICLE_BOX]; return isMap(B) && isMap(B[id]) ? B[id] : null; }
  holder(id, part) { const L = this.entry(id)?.[PART[part].lock]; return lockOk(L) && this.clock - L[1] <= BOX.STALE && this.present(L[0]) ? L[0] : null; }
  kgOf(id) { return boxKg(this.entry(id)); }
  loads(id) { const r = this.V.find(id)?.rec; return cleanLoads(this.entry(id)?.bl, loadsMost(r?.k)); }
  // May this game write that part now (its window, B and C)
  canTouch(id, part) {
    const who = this.holder(id, part), L = this.lock;
    if (this.decides()) return !who || who === me();
    return !!L && L.ok && L.id === id && L.part === part && who === me();
  }
  // Writes its entry: f(a copy) gives the new one, tidied (none left: taken away; the field kept by a guest, which may not send it
  // whole). The chunk is saved and sent, not made again
  write(id, f) {
    const e = this.V.find(id), w = this.game.world;
    if (!e || !w) return null;
    const [cx, cy] = e.key.split(',').map(Number), d = w.delta(cx, cy, true), B = isMap(d[VEHICLE_BOX]) ? d[VEHICLE_BOX] : (d[VEHICLE_BOX] = {});
    const next = tidyBox(f(copy(B[id]) || {}), loadsMost(e.rec.k));
    if (next) B[id] = next; else delete B[id];
    if (!Object.keys(B).length && this.decides()) delete d[VEHICLE_BOX];
    w.note(cx, cy);
    return next;
  }

  // ---------- reach ----------
  // The tailgate's place for the drawn or parked vehicle
  tail(id) { const e = this.V.find(id), P = e && (this.V.poseOf(id) || this.V.parkedPose(id, e.rec)); return P ? this.V.doors(P, e.rec.k)[4] : null; }
  // Why this player may not open that part of it now ('' if they may): seated in it (gb: a front seat; bt: behind), or the boot
  // from outside: at its tailgate, the vehicle stopped. Locked: only its owners from outside
  cantOpen(id, part) {
    const g = this.game, p = g.player, V = this.V, e = V.find(id), S = V.seat;
    if (!e || !p || g.scene !== g.world || g.gamemode === 'spectator' || p.down) return t('vehicle.cant');
    if (S) return S.id === id && (part === 'gb' ? S.seat <= 1 : S.seat >= 2) ? '' : t('vehicle.cant');
    if (part !== 'bt') return t('vehicle.cant');
    if (e.rec.lk && !V.ours(e.rec.o)) return t('vehicle.locked');
    if (Math.abs(V.speedOf(id)) > BOX.STILL) return t('vehicle.box_stop');
    const T = this.tail(id);
    return T && Math.hypot(dxOf(T.x, p.x), T.y - p.y) <= BOX.TAIL_REACH + 0.6 ? '' : t('vehicle.cant');
  }
  // (whoever decides) Is player pid in reach of that part: the glovebox from a front seat; the boot from behind, or near it (B and C
  // pay from it within PAY m); locked, only seated or its owners
  may(id, part, pid) {
    const V = this.V, r = V.find(id)?.rec, seat = V.seatOf(id, pid);
    if (!r) return false;
    if (seat >= 0) return part === 'gb' ? seat <= 1 : seat >= 2;
    if (part !== 'bt' || (r.lk && !V.ours(r.o, pid))) return false;
    const at = this.whereIs(pid), P = V.poseOf(id) || r;
    return !!at && !!P && Math.hypot(dxOf(P.x, at[0]), P.y - at[1]) <= BOX.PAY + 4;
  }
  whereIs(pid) {
    const g = this.game;
    if (pid === me()) return g.player && g.scene === g.world ? [g.player.x, g.player.y] : null;
    if (g.live?.joined) for (const peer of g.live.peers.values()) if (peer.id === pid && peer.sc === 'world') return Array.isArray(peer.at) ? peer.at : peer.entity ? [peer.entity.x, peer.entity.y] : null;
    return null;
  }
  // (whoever decides, a claim; this game before asking) Why a big thing may not go in or out ('' if it may)
  loadWhy(id, r, pid) {
    const V = this.V;
    if (!r) return 'gone';
    if (Math.abs(V.speedOf(id)) > BOX.STILL) return 'moving';
    if (r.lk && !V.ours(r.o, pid)) return 'locked';
    if (V.seatOf(id, pid) >= 0) return '';
    const at = this.whereIs(pid), T = this.tail(id);
    return at && T && Math.hypot(dxOf(T.x, at[0]), T.y - at[1]) <= BOX.TAIL_REACH + 2.5 ? '' : 'far';
  }

  // ---------- the window ----------
  // G tapped seated (or the menu): what is in reach of this seat, opened, or closed if it is open
  key() {
    const S = this.V.seat;
    if (!S) return false;
    const part = S.seat <= 1 ? 'gb' : 'bt';
    if (this.win && this.win.id === S.id && this.win.part === part) { this.game.windows?.close?.('s-chest'); return true; }
    return this.open(S.id, part);
  }
  open(id, part) {
    const g = this.game, why = this.cantOpen(id, part);
    if (why) { this.V.say(why); return false; }
    const who = this.holder(id, part);
    if (who && who !== me()) { this.V.say(t('gui.chest.in_use', { name: this.nameOf(who) })); return false; }
    const L = this.lock;
    if (L && !(L.id === id && L.part === part)) this.release();
    const from = this.V.seat ? 'seat' : 'tail';
    if (!this.lock) this.take(id, part, { open: true, from }); else { this.lock.open = true; this.lock.from = from; this.lock.quiet = false; }
    if (this.lock?.ok) { this.lock.open = false; this.show(); return !!this.win; }
    g.gather?.float?.(t('barrow.wait'), '#fff3c0');
    return false;
  }
  // Ask for (a guest) or take (whoever decides) the lock of that part
  take(id, part, { open = false, quiet = false, from = 'seat' } = {}) {
    const at = Math.round(this.clock), lk = PART[part].lock;
    this.lock = { id, part, ok: this.decides(), since: this.game.time, at, open, quiet, from };
    this.write(id, E => { E[lk] = [me(), at]; return E; });
    if (this.guest()) this.game.live?.flush?.();
  }
  release() {
    const L = this.lock;
    this.lock = null;
    if (!L) return;
    const lk = PART[L.part].lock, cur = this.entry(L.id)?.[lk];
    if (lockOk(cur) && cur[0] === me()) this.write(L.id, E => { delete E[lk]; return E; });
  }
  // The window on it: the two sides of ui/chest.js; a front seat sees the glovebox and its own door pocket
  show() {
    const g = this.game, L = this.lock, V = this.V, id = L.id, part = L.part, S = V.seat, k = V.find(id)?.rec.k;
    if (!g.onChest) return;
    const seat = part === 'gb' ? S?.seat ?? 0 : -1, kind = part === 'gb' ? 'glovebox' : 'boot', tail = L.from === 'tail';
    const W = { id, part, seat, tail, view: null, from: '' };
    this.win = null;
    g.onChest(() => this.viewOf(W), null, () => this.fromView(W), {
      kind, into: { noun: part === 'gb' ? 'vehicle.glovebox_noun' : 'vehicle.boot_noun' },
      // (the inventory window's Nearby part, ui/nearby.js: its header, "Boot · Land Cruiser", and the kg each compartment takes)
      name: () => t('near.vehicle_part', { part: t(part === 'gb' ? 'vehicle.glovebox' : 'vehicle.boot'), name: V.name(k) }), caps: CAP[kind],
      title: () => t(part === 'gb' ? 'vehicle.glovebox_kg' : 'vehicle.boot_kg', { kg: Math.round(partKg(this.entry(id), part) * 10) / 10, most: part === 'gb' ? CAP.glovebox.glovebox : CAP.boot.all }),
      may: () => this.canTouch(id, part),
      fits: (c, s, n, comp, out) => this.fits(kind, c, s, n, comp, out),
      loads: part === 'bt' ? { list: () => this.loads(id), most: loadsMost(k), take: i => this.takeLoad(id, i), wait: i => this.waits.has(id + '|' + i), sig: () => this.waits.size } : null,
      keep: () => this.keep(W),
      onClose: () => this.closed(W),
    });
    if (!g.windows?.isOpen?.('s-chest')) return;
    this.win = W;
    // (its lid or the tailgate opens: the record's dr; the reaching hand, or bending over the bay)
    const bit = part === 'gb' ? DOOR.GLOVEBOX : tail ? DOOR.TAIL : 0;
    if (bit && !(V.ctlOf(id, 'dr') & bit)) { W.opened = bit; V.ctl(id, 'dr', V.ctlOf(id, 'dr') | bit); }
    if (g.player && g.social?.canEmote?.(g.player)) g.social.emote(g.player, tail ? 'chest' : 'reach');
    Audio.creak?.(part === 'gb' ? 1.4 : 0.7);
  }
  // The window's array: the part as it is in the world (a front seat's view: the glovebox and its pocket), made again only when
  // the world's changed (another's change, whoever decides' word); the window moves stacks in it and fromView writes it back
  viewOf(W) {
    const E = this.entry(W.id), c = pad(E?.[W.part], PART[W.part].size), sig = JSON.stringify(c);
    if (W.view && W.from === sig) return W.view;
    W.from = sig;
    W.view = W.seat >= 0 ? viewIdx(W.seat).map(i => c[i]) : c;
    return W.view;
  }
  fromView(W) {
    if (!this.canTouch(W.id, W.part) || !W.view) return;
    const E = this.write(W.id, E => {
      const c = pad(E[W.part], PART[W.part].size);
      if (W.seat >= 0) viewIdx(W.seat).forEach((i, j) => { c[i] = W.view[j] ? { ...W.view[j] } : null; }); else W.view.forEach((s, i) => { c[i] = s ? { ...s } : null; });
      E[W.part] = c;
      return E;
    });
    W.from = JSON.stringify(pad(E?.[W.part], PART[W.part].size));
    this.massAt = 0;
  }
  // How many of the stack s (n wanted) a compartment takes by its weight (CAP; out: slots of the array whose stacks leave it)
  fits(kind, c, s, n, comp, out = -1) {
    const C = CAP[kind], most = C?.[comp] ?? C?.all;
    if (!most || !s) return n;
    const skip = new Set(Array.isArray(out) ? out : [out]), P = C[comp] !== undefined ? compartmentsOf(kind, c.length).find(p => p.id === comp) : { a: 0, b: c.length };
    let kg = 0;
    for (let i = P?.a ?? 0; i < (P?.b ?? c.length); i++) if (!skip.has(i)) kg += stackKg(c[i]);
    const one = stackKg(s) / (s.n || 1);
    return one > 0 ? Math.max(0, Math.min(n, Math.floor((most - kg) / one + 1e-6))) : n;
  }
  // Is the window still where it can be: in its seat (the glovebox, the same front seat), or at the tailgate of one stopped
  keep(W) {
    const g = this.game, p = g.player, V = this.V, S = V.seat;
    if (!p || g.scene !== g.world || !V.find(W.id)) return false;
    if (W.part === 'gb') return !!S && S.id === W.id && S.seat === W.seat;
    if (S) return S.id === W.id && S.seat >= 2;
    const T = this.tail(W.id);
    return !!T && Math.hypot(dxOf(T.x, p.x), T.y - p.y) <= BOX.TAIL_KEEP && Math.abs(V.speedOf(W.id)) <= BOX.STILL + 0.5;
  }
  closed(W) {
    if (this.win === W) this.win = null;
    if (this.lock?.id === W.id && this.lock.part === W.part && !this.lock.quiet) this.release();
    if (W.opened && this.V.find(W.id)) this.V.ctl(W.id, 'dr', this.V.ctlOf(W.id, 'dr') & ~W.opened);
  }
  // After B, C or the kitchen took from it (carry.js spend, freshness.js work): tidied IN PLACE, as saddlebags.changed, since
  // they keep reading the array payable() gave them (a second material, the fish after its salt); only an emptied part is
  // written away. The chunk is saved and sent
  changed(id, part = 'bt') {
    const e = this.V.find(id), w = this.game.world, c = this.entry(id)?.[part];
    this.massAt = 0;
    if (!e || !w || !Array.isArray(c)) return;
    for (let i = 0; i < c.length; i++) if (!c[i] || !(c[i].n > 0)) c[i] = null;
    if (!hasAny(c)) { this.write(id, E => E); return; }
    const [cx, cy] = e.key.split(',').map(Number);
    w.note(cx, cy);
  }

  // ---------- the big things ----------
  // E at the tailgate: { text, run } (a big thing in the arms: loaded; else the boot opened)
  tailAction(id) {
    const g = this.game, C = g.carry, e = this.V.find(id);
    if (!e) return null;
    const held = C?.held, name = this.V.name(e.rec.k);
    if (held) {
      const why = this.cantLoad(id);
      return { text: why || t('vehicle.load_boot', { item: noun('item', held), name }), run: () => this.loadHeld(id) };
    }
    const why = this.cantOpen(id, 'bt'), who = !why && this.holder(id, 'bt');
    return { text: why || (who && who !== me() ? t('gui.chest.in_use', { name: this.nameOf(who) }) : t('vehicle.open_boot', { name })), run: () => this.open(id, 'bt') };
  }
  cantLoad(id) {
    const e = this.V.find(id), r = e?.rec;
    if (!r || this.V.seat) return t('vehicle.cant');
    const why = this.loadWhy(id, r, me());
    if (why) return t(why === 'locked' ? 'vehicle.locked' : why === 'moving' ? 'vehicle.box_stop' : 'vehicle.cant');
    return this.loads(id).length >= loadsMost(r.k) ? t('vehicle.boot_full') : '';
  }
  // The one in the arms, into the bay: whoever decides at once; a guest asks (out of the arms meanwhile, back if refused)
  loadHeld(id) {
    const g = this.game, C = g.carry, held = C?.held, why = held ? this.cantLoad(id) : t('vehicle.cant');
    if (why) { this.V.say(why); return false; }
    const day = C.day ?? null, cq = C.cq, c = { id, put: held, day, ...(cq && { cq }), by: me() };
    C.set(null);
    if (g.social?.canEmote?.(g.player)) g.social.emote(g.player, 'pickup');
    if (this.decides()) {
      const e = this.V.find(id), d = g.world.deltas.get(e.key), ok = this.loadIn(d, c, e.rec, {});
      if (ok) { const [cx, cy] = e.key.split(',').map(Number); g.world.note(cx, cy); Audio.place?.(); this.massAt = 0; g.onSave?.(); } else this.giveBack(held, day, cq, id);
      return ok;
    }
    g.barrow.claim('vehicle_load', this.V.find(id).key, c, v => {
      if (v?.ok) { Audio.place?.(); this.massAt = 0; g.onSave?.(); return; }
      this.V.say(t(v ? 'vehicle.boot_full' : 'vehicle.missed'));
      this.giveBack(held, day, cq, id);
    });
    return true;
  }
  // The window's «Take»: big thing i of the bay to the arms (creative or the slot inventory: its parts)
  takeLoad(id, i) {
    const g = this.game, C = g.carry, l = this.loads(id), it = l[i], e = this.V.find(id);
    if (!it || !e || !C) return false;
    if (C.held || g.barrow?.rec) { this.V.say(t('carry.hands_full')); return false; }
    if (this.V.seat) { this.V.say(t('vehicle.box_from_tail')); return false; }
    const why = this.loadWhy(id, e.rec, me());
    if (why) { this.V.say(t(why === 'locked' ? 'vehicle.locked' : why === 'moving' ? 'vehicle.box_stop' : 'vehicle.cant')); return false; }
    const give = (bid, day, cq) => { if (C.bigNow) C.set(bid, Number.isFinite(day) ? C.dayOf(day) : BULKY[bid]?.prey ? C.today() : null, cleanCq(cq)); else C.giveParts(bid, cleanCq(cq)); Audio.pickup?.(); this.massAt = 0; g.onSave?.(); };
    const c = { id, take: i, want: it[0], by: me() };
    if (this.decides()) {
      const d = g.world.deltas.get(e.key), extra = {};
      if (!this.loadIn(d, c, e.rec, extra)) { this.V.say(t('barrow.missed')); return false; }
      const [cx, cy] = e.key.split(',').map(Number); g.world.note(cx, cy);
      give(extra.id, extra.day, extra.cq);
      return true;
    }
    const key = id + '|' + i;
    if (this.waits.has(key)) return false;
    this.waits.add(key);
    g.barrow.claim('vehicle_load', e.key, c, v => {
      this.waits.delete(key);
      if (!v) return;
      if (!v.ok) { this.V.say(t('barrow.missed')); return; }
      if (C.held || g.barrow?.rec) { this.giveBack(v.id, v.day ?? null, v.cq, id); return; }
      give(v.id, v.day ?? null, v.cq);
    });
    return true;
  }
  // (a claim's: whoever decides writes the bay, in chunk delta d) In, or out (extra: what came out)
  loadIn(d, c, r, extra) {
    if (!d) return false;
    const B = isMap(d[VEHICLE_BOX]) ? d[VEHICLE_BOX] : (d[VEHICLE_BOX] = {}), E = isMap(B[c.id]) ? B[c.id] : {}, most = loadsMost(r.k), l = cleanLoads(E.bl, most);
    if (typeof c.put === 'string') {
      if (!BULKY[c.put] || l.length >= most) return false;
      l.push(cleanLoads([[c.put, Number.isFinite(c.day) ? c.day : null, c.cq]], 1)[0]);
    } else if (Number.isInteger(c.take)) {
      const it = l[c.take];
      if (!it || it[0] !== c.want) return false;
      l.splice(c.take, 1);
      extra.id = it[0]; extra.day = it[1]; if (it[2]) extra.cq = it[2];
    } else return false;
    const next = tidyBox({ ...E, bl: l }, most);
    if (next) B[c.id] = next; else delete B[c.id];
    if (!Object.keys(B).length) delete d[VEHICLE_BOX];
    return true;
  }
  // (a big thing back to whoever had it: to the arms if they are free, else beside the tailgate, never lost)
  giveBack(id, day, cq, vid) {
    const C = this.game.carry;
    if (!C || !BULKY[id]) return;
    if (!C.bigNow) C.giveParts(id, cleanCq(cq));
    else if (!C.held && !this.game.barrow?.rec) C.set(id, day, cleanCq(cq));
    else { const T = this.tail(vid) || this.game.player; C.toShore([id, me(), day, T.x, T.y, 0, cleanCq(cq)], T.x, T.y, true); }
    this.game.onSave?.();
  }

  // ---------- B and C (carry.js chests) ----------
  // The boots this game may pay from, within r m of (x, y): those of ours vehicles (the village's too) with something in them
  payable(x, y, r = BOX.PAY) {
    const g = this.game, V = this.V, out = [];
    if (V.off || g.scene !== g.world) return out;
    for (const { id, rec } of V.list) {
      if (!V.ours(rec.o) || Math.abs(dxOf(rec.x, x)) > r + 30 || Math.abs(rec.y - y) > r + 30) continue;
      const E = this.entry(id);
      if (!hasAny(E?.bt) || !this.canTouch(id, 'bt')) continue;
      const P = V.poseOf(id) || rec, d = V.seat?.id === id ? 0 : Math.hypot(dxOf(P.x, x), P.y - y);
      if (d <= r) out.push({ o: { tile: null, placed: 'boot', x: P.x, y: P.y, vbox: id }, c: E.bt, d });
    }
    return out;
  }
  buildOpen() { const g = this.game; return !!g.build?.on || !!g.windows?.isOpen?.('s-craft'); }
  // (a guest) B or C open: the nearest such boot's lock, asked quietly
  quiet() {
    const g = this.game, p = g.player, V = this.V;
    if (this.lock || !p || g.scene !== g.world || !this.buildOpen()) return;
    let best = null, bd = Infinity;
    for (const { id, rec } of V.list) {
      if (!V.ours(rec.o) || (rec.lk && !V.ours(rec.o)) || !hasAny(this.entry(id)?.bt)) continue;
      const who = this.holder(id, 'bt'), P = V.poseOf(id) || rec, d = V.seat?.id === id ? 0 : Math.hypot(dxOf(P.x, p.x), P.y - p.y);
      if ((!who || who === me()) && d <= BOX.PAY && d < bd) { bd = d; best = id; }
    }
    if (best) this.take(best, 'bt', { quiet: true });
  }
  wantsQuiet(id) {
    const g = this.game, p = g.player, V = this.V, r = V.find(id)?.rec;
    if (!p || !r || g.scene !== g.world || !this.buildOpen()) return false;
    const P = V.poseOf(id) || r;
    return V.seat?.id === id || Math.hypot(dxOf(P.x, p.x), P.y - p.y) <= BOX.PAY;
  }

  // ---------- each step (vehicles.js update) ----------
  update(dt) {
    const g = this.game;
    if (this.lock) try { this.follow(); } catch (e) { reportFault(e, 'CarBox.follow'); }
    if (this.guest() && (this.quietAt += dt) >= 0.5) { this.quietAt = 0; this.quiet(); }
    // (the one this game simulates: its load, the chassis' weight)
    const D = this.V.drive;
    if (D?.ok && D.setCargo && (this.massAt -= dt) <= 0) { this.massAt = 0.5; const kg = this.kgOf(this.V.driveId); if (Math.abs(kg - (D.cargo || 0)) > 0.25) D.setCargo(kg); }
  }
  // This game's lock: its answer (a guest), keeping it fresh, losing it, giving it back when nothing needs it
  follow() {
    const g = this.game, L = this.lock, mine = me();
    if (!this.V.find(L.id)) { if (this.win?.id === L.id) g.windows?.close?.('s-chest'); this.lock = null; return; }
    const cur = () => this.entry(L.id)?.[PART[L.part].lock];
    if (!L.ok) {
      if (this.decides()) L.ok = true;
      else if (g.time - L.since > BOX.WAIT) {
        if (lockOk(cur()) && cur()[0] === mine) this.write(L.id, E => { delete E[PART[L.part].lock]; return E; });
        this.lock = null;
        if (L.open) this.V.say(t('vehicle.box_no_answer'));
        return;
      }
      if (!L.ok) return;
    }
    // (confirmed, here or by onHostOps: the window asked for opens now, if it still may)
    if (L.open) { L.open = false; if (this.cantOpen(L.id, L.part)) this.release(); else this.show(); if (this.lock !== L) return; }
    const c = cur();
    if (!lockOk(c) || c[0] !== mine) {   // (lost: cleared as stale, or another's now)
      const had = this.win?.id === L.id;
      this.lock = null;
      if (had) { g.windows?.close?.('s-chest'); this.V.say(t('gui.chest.in_use', { name: this.nameOf(c?.[0]) })); }
      return;
    }
    if (!(this.win?.id === L.id && this.win.part === L.part) && !(L.quiet && this.wantsQuiet(L.id))) { this.release(); return; }
    if (this.clock - L.at >= BOX.REFRESH) { L.at = Math.round(this.clock); this.write(L.id, E => { E[PART[L.part].lock] = [mine, L.at]; return E; }); }
  }
  // (a guest, live.js applyChunk, before they are applied) Whoever decides' changes of chunk k with the part whose lock this game
  // holds (confirmed, and still ours in them) kept as it is here: the entry travels whole, so a late answer to an older write
  // (one whose bl changed meanwhile, which the echo filter does not match) would roll this game's newer stacks back for a
  // moment. Whoever decides never writes a part another holds; the lock lost (cleared, another's): its word, whole
  own(k, ops) {
    const L = this.lock;
    if (!L?.ok || !this.guest() || this.V.find(L.id)?.key !== k) return ops;
    const part = L.part, lk = PART[part].lock, E = this.entry(L.id);
    if (!E) return ops;
    return ops.map(op => {
      const [f, c, v] = op;
      if (f !== VEHICLE_BOX || c !== L.id || !isMap(v) || !lockOk(v[lk]) || v[lk][0] !== me() || same(v[part], E[part])) return op;
      const nv = { ...v };
      if (E[part] === undefined) delete nv[part]; else nv[part] = copy(E[part]);
      return [f, c, nv];
    });
  }
  // (a guest) Whoever decides' changes of chunk k: its word on this game's lock
  onHostOps(k, ops) {
    const L = this.lock;
    if (!L || L.ok) return;
    for (const [f, c, v] of ops) {
      if (f !== VEHICLE_BOX) continue;
      const E = c === L.id ? v : (c === null || c === undefined) && isMap(v) ? v[L.id] : undefined;
      if (c !== L.id && !(c === null || c === undefined)) continue;
      const lk = isMap(E) ? E[PART[L.part].lock] : undefined;
      if (lockOk(lk) && lk[0] === me()) L.ok = true;
      else if (lockOk(lk)) { this.lock = null; if (L.open) this.V.say(t('gui.chest.in_use', { name: this.nameOf(lk[0]) })); return; }
    }
  }
  // (whoever decides, from vehicles.sweep) Stale locks cleared; a glovebox's lid nobody has open, or a boot's tailgate left open, shut
  sweep() {
    const V = this.V, w = this.game.world, mine = me();
    for (const { id, key, rec } of V.list) {
      const E = isMap(w.deltas.get(key)?.[VEHICLE_BOX]) ? w.deltas.get(key)[VEHICLE_BOX][id] : null;
      let boot = false;   // (a boot's lock cleared here: its window's player went without closing it)
      if (E) for (const [part, P] of Object.entries(PART)) {
        const L = E[P.lock];
        if (L === undefined || (lockOk(L) && L[0] === mine && this.lock?.id === id)) continue;
        if (!lockOk(L) || !(this.clock - L[1] <= BOX.STALE) || !this.present(L[0])) { this.write(id, X => { delete X[P.lock]; return X; }); if (part === 'bt') boot = true; }
      }
      // (the tailgate only with that lock: the window lifted it. One lifted from the doors' menu, cardoors.js, has no lock and stays)
      const shut = ((rec.dr & DOOR.GLOVEBOX) && !rec.by && !this.holder(id, 'gb') ? DOOR.GLOVEBOX : 0) | (boot && (rec.dr & DOOR.TAIL) ? DOOR.TAIL : 0);
      if (shut) { const r = V.raw(id); if (r) { const next = { ...r, dr: (r.dr || 0) & ~shut }; if (!next.dr) delete next.dr; V.ctlAt.set(id + '|dr', this.game.time); V.write(id, next); } }   // (stamped: a guest driver's older copy does not put it back)
    }
  }
  // (whoever rots the world: carry.js rot) The carcasses in a bay old enough there (old(day, x, y), by the food's own rates) go: their bones and arrows beside the tailgate
  rot(old) {
    const g = this.game;
    for (const { id, rec } of this.V.list) {
      const l = this.loads(id), gone = l.filter(([bid, day]) => BULKY[bid]?.prey && Number.isFinite(day) && old(day, rec.x, rec.y));
      if (!gone.length) continue;
      this.write(id, X => ({ ...X, bl: l.filter(e => !gone.includes(e)) }));
      const T = this.tail(id) || this.V.find(id)?.rec;
      if (T && g.carry) for (const [, , cq] of gone) g.carry.bones(T.x - 0.5, T.y - 0.5, g.world, cq);
    }
  }
  // (whoever runs the world, from vehicles.arbitrate) A guest's changes of what vehicles keep, out of A.rest into A.ok and A.back
  arbitrate(peer, k, A) {
    if (!A.rest.some(o => o[0] === VEHICLE_BOX)) return;
    const d = this.game.world.deltas.get(k) || {};
    const R = arbitrateBox(d, A.rest, peer?.id, { clock: this.clock, present: pid => this.present(pid), may: (id, part, pid) => this.may(id, part, pid) });
    A.rest = R.rest; A.ok.push(...R.ok); A.back.push(...R.back);
  }

  // ---------- drawn (three/vehicles3d.js, each vehicle near, each frame) ----------
  // Its glovebox's lid opening and shutting (the record's dr), and its big things in the bay. made(id) gives
  // a big thing's meshes (three/carry3d.js loadModel), open(m, piece, k) moves a piece (three/vehicle3d.js setOpen)
  draw(m, id, dt, made, open) {
    const u = m.userData, dr = this.V.ctlOf(id, 'dr');
    const O = u.boxOpen ||= { gb: 0 };   // (the tailgate is cardoors.js's: three/vehicles3d.js doors eases it, with its slam)
    const gb = dr & DOOR.GLOVEBOX ? 1 : 0;
    if (O.gb !== gb) { O.gb = gb > O.gb ? Math.min(gb, O.gb + dt * 3) : Math.max(gb, O.gb - dt * 3); open(m, 'glovebox_lid', O.gb); }
    const E = this.entry(id);
    let S = this.sigs.get(id);
    if (!S || S.E !== E) this.sigs.set(id, S = { E, sig: (E?.bl || []).map(q => q?.[0]).join() });
    if (u.baySig === S.sig) return;
    u.baySig = S.sig;
    if (u.bay) { m.remove(u.bay); u.bay = null; }
    if (!S.sig) return;
    const k = u.id, Bk = BAY[k] || BAY.hatch, g = u.bay = made(null);
    S.sig.split(',').slice(0, Bk.at.length).forEach((bid, i) => {
      if (!BULKY[bid]) return;
      const o = made(bid), H = BAY_HOLD[BULKY[bid].hold] || BAY_HOLD.across, [x, y, z] = Bk.at[i];
      o.position.set(x, Bk.y + y, z); o.rotation.set(...H.rot, 'YXZ'); o.scale.setScalar(H.s);
      g.add(o);
    });
    m.add(g);
  }
  forget(id) { this.sigs.delete(id); }
}
// (the tests) the slots of gb a front seat's window shows
export const frontView = viewIdx;
