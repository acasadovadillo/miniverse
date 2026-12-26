// The boat is no longer an item carried in the hand: it is built (B, Outside tab) in the water, by the
// shore, and stays moored (world.moorBoat). With E one boards the one nearby, and rows; with E again, next to
// land, one gets off and the boat stays moored there. Aiming at it, X takes it apart and gives back its materials.
// The boat is for two: whoever is near another player's boat can board it (E). The passenger sits on the
// back bench, without rowing: their place is given by the boat (each game works it out with what it sees, so they are not left
// behind with the network's delay) and they get off with E if there is land nearby. If the rower goes ashore, they get off with
// them; if the rower leaves the world in the middle of the water, the boat stays for the passenger. Far from land, one can jump into
// the water (the boat stays moored there) and, swimming, board a boat.
// The boat while somebody rows it, playing together (BOATS_ON): it is not only in the rower's game. Its record stays in the world,
// d.rowed[rid] in the chunk where it was untied: { b: the moored boat it was, by: who rows it, x, y, a: where it was last, k, f: its
// kind and fuel (boats.js), l: the big thing in its bow, which goes with the rower }. As with the motor vehicles (vehicles.js
// arbitrateVehicles), only whoever runs the world writes it: a guest's untying, mooring or taking over comes with its rid
// and is taken or put back (arbitrate), so a message lost or repeated never makes two boats, or none. When the rower goes
// (out of the world, cut off and not back within CUT s, on foot), the boat is left moored where it was last (put), unless
// the passenger goes on with it. Saved with the world, so it also outlives whoever ran it. A guest only does this with a host that
// says it knows (live.js hello bo); without, as before
import { nearX, dxOf, wrapIndex } from './world/planet.js';
import { CHUNK } from './world/gen.js';
import { Profile } from './accounts.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { BUILDABLE } from './buildables.js';
import { randomId, BULKY } from './carry-items.js';
import { HOLD_X } from './input.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';
import { boatKind, boatItem, TANK } from './boats.js';
import { copy } from './livesync.js';

const REACH = 2.6, BEHIND = 0.7;   // from where one boards and at what distance from the rower one sits
const DEEP_BOARD = 0.3;   // (m of dive, entities.js: deeper than this, no boat is offered)
// Untying a moored boat, playing together: whoever runs the world says who got it (boatsLost, live.js 'boatno'), so two
// never row the same boat. ?boatlock=0: as before. LOST_WAIT: s after untying in which a «no» still counts
export const BOATS_ON = !apagada('boatlock');
const LOST_WAIT = 10;
// The records of the boats being rowed (the head). In s: CUT: a rower cut off may come back to it (live.js GRACE is 20); IDLE: a
// rower who is here but not in it (their mooring was lost); MATE: the passenger may go on with it; AGAIN: what was sent and not
// answered goes again. MOVE, EVERY: the record is written again after so many m, every so many s at most. BACK: m from a boat left here
const ROWED = 'rowed', CUT = 30, IDLE = 6, MATE = 5, AGAIN = 5, MOVE = 3, EVERY = 5, BACK = 8, LIST_EVERY = 10;
const RID = /^[a-z0-9]{8}$/, BOAT_ID = /^-?\d+_-?\d+$/;
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const r2 = v => Math.round(v * 100) / 100;
const chunkKey = (x, y) => `${wrapIndex(Math.floor(x / CHUNK), CHUNK)},${Math.floor(y / CHUNK)}`;
// (a moored boat's place is written rounded: at a chunk's edge it may read as the next one)
const inChunk = (x, y, k) => [0, 0.01].some(i => [0, 0.01].some(j => chunkKey(x - i, y - j) === k));
const xyOf = k => k.split(',').map(Number);
const litres = v => r2(Math.max(0, Math.min(TANK, +v || 0)));
// A moored boat's record as scenes.js moorBoat writes it
const mooredOf = (x, y, a, n, by, k, f) => [r2(x), r2(y), r2(+a || 0), n || 0, by || 0, ...(k ? [k, ...(k === 'motor' ? [litres(f)] : [])] : [])];
// The host, with the changes of a guest's chunk (k), before applying them (live.js 'w'): the records of the boats being rowed,
// and the moored boats untied or moored with one. Pure. find(rid) → its record or null; ended(rid): it was, and is over;
// mate(by): the guest went aboard by's boat, and by no longer rows it
// → { ok: ops to apply, rest: the others' ops, back: as it is here, for the guest, lost, lostR: the boats and the records not
// let go, end: the records that are over once applied, took: the one the guest rows now }
export function arbitrateRowed(world, peer, k, ops, { edit = true, find = () => null, ended = () => false, mate = () => false } = {}) {
  const out = { ok: [], rest: [], back: [], lost: [], lostR: [], end: [], took: null }, d = world.deltas.get(k) || {}, by = peer?.id, done = new Set();
  const asIs = (f, c) => out.back.push(d[f]?.[c] === undefined ? [f, c] : [f, c, copy(d[f][c])]);
  for (const [f, c, v] of ops) {
    if (f !== ROWED) continue;
    if (typeof c !== 'string' || !RID.test(c)) { out.back.push([ROWED, null, copy(isMap(d[ROWED]) ? d[ROWED] : {})]); continue; }
    const cur = d[ROWED]?.[c], b = isMap(v) && typeof v.b === 'string' && BOAT_ID.test(v.b) ? v.b : null, unties = b && ops.some(o => o[0] === 'boats' && o[1] === b && o[2] === undefined);
    if (unties) done.add(b);
    if (!isMap(v) || v.by !== by || !by) { asIs(ROWED, c); if (unties) asIs('boats', b); continue; }   // (only whoever decides ends one)
    if (cur) {
      // (theirs already: said twice. Another's: the passenger goes on with it)
      if (cur.by !== by && mate(cur.by)) { out.ok.push([ROWED, c, { ...copy(cur), by }]); out.took = c; }
      else { out.back.push([ROWED, c, copy(cur)]); if (cur.by !== by) out.lostR.push(c); }
      if (unties) asIs('boats', b);
      continue;
    }
    if (ended(c) || find(c)) { asIs(ROWED, c); if (unties) asIs('boats', b); out.lostR.push(c); continue; }   // (an old message come late)
    if (b) {
      // Untying it: the one that is here, as it is here
      const B = d.boats?.[b];
      if (!edit || !unties || !Array.isArray(B)) { out.back.push([ROWED, c]); if (unties) { asIs('boats', b); out.lost.push(b); } out.lostR.push(c); continue; }
      const kind = boatKind(B[5]);
      out.ok.push(['boats', b], [ROWED, c, { b, by, x: B[0], y: B[1], a: B[2] || 0, ...(kind ? { k: kind } : {}), ...(kind === 'motor' ? { f: litres(B[6]) } : {}) }]);
      out.took = c;
    } else if (v.nw && Number.isFinite(v.x) && Number.isFinite(v.y) && edit) {
      // Already rowing it when they came (a save from before the records, or a host from before)
      const kind = boatKind(v.k);
      out.ok.push([ROWED, c, { by, x: r2(v.x), y: r2(v.y), a: r2(+v.a || 0), ...(kind ? { k: kind } : {}), ...(kind === 'motor' ? { f: litres(v.f) } : {}) }]);
      out.took = c;
    } else { out.back.push([ROWED, c]); out.lostR.push(c); }
  }
  for (const o of ops) {
    const [f, c, v] = o;
    if (f === ROWED) continue;
    if (f !== 'boats' || typeof c !== 'string') { out.rest.push(o); continue; }
    if (v === undefined) { if (!done.has(c)) out.rest.push(o); continue; }
    const rid = Array.isArray(v) ? v[7] : undefined;
    if (rid === undefined) { out.rest.push(o); continue; }   // (a new one, built: gather.js)
    // Mooring the one they row, or the one they were a passenger of: its record must be alive, or it was moored already
    const R = typeof rid !== 'string' || !RID.test(rid) ? null : find(rid) || out.ok.find(q => q[0] === ROWED && q[1] === rid)?.[2];   // (taken in this same message)
    if (!R || !edit || out.end.includes(rid) || !(R.by === by || mate(R.by)) || d.boats?.[c] !== undefined || !BOAT_ID.test(c) || !Number.isFinite(v[0]) || !Number.isFinite(v[1]) || !inChunk(v[0], v[1], k)) { asIs('boats', c); continue; }
    const kind = boatKind(R.k);
    out.ok.push(['boats', c, mooredOf(v[0], v[1], v[2], typeof v[3] === 'string' && RID.test(v[3]) ? v[3] : 0, by, kind, Number.isFinite(v[6]) ? v[6] : R.f)]);
    out.end.push(rid);
  }
  // (taking it again and mooring it in one message: its record goes back as over, not as it was. Nobody would ever take it from there)
  if (out.end.length) out.back = out.back.map(o => (o[0] === ROWED && out.end.includes(o[1]) ? [ROWED, o[1]] : o));
  return out;
}
// Pure: the moored boats a guest's changes of a chunk (ops) untie that are not there to untie in d, that chunk as whoever
// runs the world has it: another took them first, or the guest may not touch that chunk (edit false). Their ids
export function boatsLost(d, ops, edit = true) {
  const out = [], have = d?.boats || {};
  for (const [f, c, v] of Array.isArray(ops) ? ops : []) if (f === 'boats' && typeof c === 'string' && v === undefined && (!edit || !have[c])) out.push(c);
  return out;
}

export class Crew {
  constructor(game) { this.game = game; this.mate = null; this.took = null; this.clear(); }
  get p() { return this.game.player; }
  clear() {
    this.rid = null;           // the record of the boat this player rows
    this.src = null;           // (a guest) how it was asked for, to ask again: { k, c, v (the moored boat), prev (the record it was), rec }
    this.ok = false;           // (a guest) whoever runs the world has said it is theirs
    this.late = null;          // (a guest) a mooring not answered yet: { rid, k, id, n, untold (nor was its record) }
    this.recs = []; this.dirty = true; this.listT = 0;   // [{ rid, k }]: the records in the world
    this.last = new Map();     // rid → where it was seen last, rowed: { x, y, a, f }
    this.left = new Map();     // player id → when they left the world saying so
    this.idle = new Map();     // (whoever decides) rid → since when nobody rows it
    this.ended = new Map();    // (whoever decides) rid → when it was over: a late message does not bring it back
    this.tt = 0; this.wait = 0; this.bad = 0; this.loose = 0; this.cutT = -1e9; this.hostKnows = false; this.back = false;
    this.with = false;         // (a passenger) does that boat have a record? (if its rower's game keeps them: live.js hello bo)
  }
  reset(save) {
    if (this.p) this.p.aboard = null;
    this.mate = null; this.took = null;
    this.clear();
    const s = save?.player;
    if (!BOATS_ON || !s) return;
    this.rid = this.p?.boat && RID.test(s.br || '') ? s.br : null;
    this.back = !!(this.rid || (s.bw && !this.p?.boat));
  }
  // (with the game saved: which record is the boat rowed. A passenger is not saved as if the boat were theirs: there were two)
  save(out) {
    const p = this.p;
    if (!BOATS_ON || !p || !out.player) return;
    if (p.aboard) { out.player.boat = false; delete out.player.bk; delete out.player.bf; if (!p.cartSeat) out.player.bw = 1; }
    if (p.boat && this.rid) { out.player.br = this.rid; if (this.decides()) this.write(this.rid, p.x, p.y, this.turn(p), p.boatFuel, this.game.carry?.held, true); }
  }
  // The player who has the boat, by their id (null if they are no longer in the world)
  driver(id) {
    const g = this.game;
    if (id === Profile.id) return g.player;
    for (const peer of g.live.others) if (peer.id === id && peer.sc === 'world' && peer.entity) return peer.entity;
    return null;
  }
  // Where the boat in view points (it turns gradually: that turn is used, and so the passenger always sits on their
  // bench)
  turn(d) {
    const m = this.game.view3d?.actors.models.get(d);
    return m?.person ? m.person.root.rotation.y : d.remote ? d.yaw ?? 0 : Math.atan2(d.face.x, d.face.y);
  }
  seat(e, d) {
    const a = this.turn(d), sx = Math.sin(a), sy = Math.cos(a);
    e.x = nearX(d.x, e.x) - sx * BEHIND; e.y = d.y - sy * BEHIND;
    if (e.remote) { e.yaw = a; e.to = [e.x, e.y, 0]; }
    else { e.faceTo(sx, sy); e.face = { x: sx, y: sy }; }
  }
  update(dt = 0) {
    const g = this.game, p = this.p;
    if (BOATS_ON && p && !g.live.joined) this.tick(dt);   // (playing together, live.js tick calls it: also with the game paused)
    if (!p || !g.live.joined) { if (p?.aboard) this.leave(); return; }
    let mate = null;
    for (const peer of g.live.others) {
      const e = peer.entity;
      if (!e?.aboard) continue;
      const d = this.driver(e.aboard);
      if (e.aboard === Profile.id && d?.boat) mate = peer.name;   // (beside you on a cart's bench: cart.js says so)
      if (d?.boat) { this.seat(e, d); e.cartSeat = false; }
      else if (d?.driving && g.cart?.seat(e, d)) { /* on the bench of a cart: cart.js */ }
    }
    if (mate !== this.mate) { if (mate) { hud.toast(t('crew.joins', { name: mate })); Audio.door(); } this.mate = mate; }
    if (!p.aboard) { p.cartSeat = false; return; }
    const d = this.driver(p.aboard);
    if (d?.boat) { this.seat(p, d); p.cartSeat = false; }
    else if (d?.driving && g.cart?.seat(p, d)) { /* beside the driver of a cart (Plan R4-5): the cart takes you */ }
    // (this game's own connection is cut: whoever rows has not gone, live.js cutOff)
    else if (BOATS_ON && !d && (g.live.cut || g.time - this.cutT < 3)) { p.stop(); return; }
    else this.leave(d);
  }
  // A spot on land, near the boat (or null)
  land(cx = this.p.x, cy = this.p.y) {
    const w = this.game.world;
    for (const r of [1, 1.5, 2, 2.5, 3, 3.5]) for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, x = cx + Math.sin(a) * r, y = cy + Math.cos(a) * r;
      if (w.boatWater(x, y) || w.blocked(x, y)) continue;
      if (w.collidersNear(x, y).some(c => c.r !== undefined && Math.hypot(c.x - x, c.y - y) < c.r + 0.3)) continue;
      return [x, y];
    }
    return null;
  }
  // Getting off: onto land if there is any nearby (d: the rower, if they have got off: beside them). If not, the boat
  // stays for you
  leave(d) {
    const g = this.game, p = this.p, spot = (d && this.land(nearX(d.x, p.x), d.y)) || this.land();
    const R = !p.cartSeat && this.active() && !this.driver(p.aboard)?.boat ? this.recOf(p.aboard) : null;   // (nobody rows it any more)
    p.aboard = null;
    // (from a cart's bench: down to the ground beside it, never into a boat, even fording a river)
    if (p.cartSeat) { p.cartSeat = false; if (spot) [p.x, p.y] = spot; Audio.door(); return; }
    const kept = this.with;
    this.with = false;
    // (its record: moored here, or it is yours now)
    if (R) {
      if (!spot) this.takeOver(R);
      else { if (g.world.boatWater(p.x, p.y)) this.moorFor(R, p.x, p.y, d ? this.turn(d) : Math.atan2(p.face.x, p.face.y)); [p.x, p.y] = spot; }
      Audio.door();
      return;
    }
    // (it had one, and it is over: the boat is moored already, by here)
    if (kept && this.active() && !d?.boat && (d || !spot)) { if (spot) [p.x, p.y] = spot; else this.settle(true); Audio.door(); return; }
    // (the rower has gone ashore and you too: the boat stays moored where you were going; they did not moor it, since
    // you were aboard) (which boat it was and its fuel, the driver's: boats.js, told in their state, live.js bk bf)
    if (spot && d && !d.boat && g.world.boatWater(p.x, p.y)) g.world.moorBoat(p.x, p.y, this.turn(d), undefined, undefined, d.boatKind, d.boatFuel ?? p.boatFuel);
    if (spot) [p.x, p.y] = spot;
    else if (g.world.boatWater(p.x, p.y)) { p.boat = true; p.boatKind = boatKind(d?.boatKind); p.boatFuel = d?.boatFuel ?? 0; hud.toast(t('crew.you_row')); }
    Audio.door();
  }
  // ---------- your boat ----------
  hasMate() { const g = this.game; return g.live.joined && g.live.others.some(q => q.entity?.aboard === Profile.id); }
  // Rowing: E goes ashore (ahead, or the nearest there is) and leaves the boat moored
  ownAction() {
    const p = this.p, w = this.game.world, ax = p.x + p.face.x * 1.1, ay = p.y + p.face.y * 1.1;
    const free = (x, y) => !w.boatWater(x, y) && !w.blocked(x, y) && !w.collidersNear(x, y).some(c => c.r !== undefined && Math.hypot(c.x - x, c.y - y) < c.r + 0.3);
    const spot = free(ax, ay) ? [ax, ay] : this.land();
    if (!spot) { const alt = this.game.boats?.refuelAlt(); return this.hasMate() ? { text: t('crew.in_boat'), run: () => hud.toast(t('crew.shore')), ...(alt ? { alt } : {}) } : { text: t('crew.jump_in'), run: () => this.dive(), ...(alt ? { alt } : {}) }; }
    const alt = this.game.boats?.refuelAlt();   // (a can of diesel into a motorboat's tank: boats.js)
    return { text: t('crew.ashore'), run: () => this.disembark(spot), ride: true, ...(alt ? { alt } : {}) };
  }
  // Far from land: into the water, over the side (to one side), and the boat stays moored where it is (one swims back to
  // it) (rowing with a big thing in the bow: it stays in the moored boat, with its mark, d.boatLoad: carry.js toBoat)
  dive() {
    const g = this.game, p = this.p, yaw = this.turn(p), sx = Math.cos(yaw), sy = -Math.sin(yaw);
    if (p.aboard) p.aboard = null;
    else {
      const n = g.carry?.held ? randomId() : undefined, id = this.moor(p.x, p.y, yaw, n);
      p.boat = false;
      if (n) g.carry.toBoat(id, n, p.x, p.y);
      g.carry?.syncArms();
    }
    p.x += sx * 1.6; p.y += sy * 1.6; p.vx = p.vy = 0;   // (beyond the oars)
    // (one falls from the side: the feet, a little above the water, and the height is over the bottom; see entities.js,
    // inWater)
    p.depth = g.world.waterDepth(p.x, p.y); p.z = g.world.wetDepth(p.x, p.y) + 0.3; p.vz = 0.5;
    g.onSave?.();
  }
  disembark(spot) {
    const g = this.game, p = this.p, at = [p.x, p.y], yaw = this.turn(p);
    p.boat = false; [p.x, p.y] = spot; p.vx = p.vy = 0;
    if (!this.hasMate()) this.moor(at[0], at[1], yaw);   // (with a passenger, they keep it: see leave)
    g.carry?.syncArms();   // (a big thing in the bow: back to the arms)
    Audio.door();
    g.onSave?.();
  }
  // (with a big thing in the arms, yes: it goes in the bow; pushing the wheelbarrow, no. A boat with someone else's big thing
  // in it is boarded only by them or their partner: carry.js boatGuard, fromBoat)
  embark(b) {
    const g = this.game, p = this.p;
    if (g.carry?.refuse('boat') || g.carry?.boatGuard(b)) return;
    const load = g.carry?.loadOf(b), at = [p.x, p.y], was = BOATS_ON ? copy(g.world.delta(Math.floor(b.x / CHUNK), Math.floor(b.y / CHUNK))?.boats?.[b.id]) : null;
    if (!g.world.unmoorBoat(b)) return;   // (someone else has taken it)
    this.rid = null;
    if (was && this.active()) this.take(b, was);
    this.untied(b, 'row', at);
    Object.assign(p, { boat: true, boatKind: boatKind(b.kind), boatFuel: b.fuel || 0, x: b.x, y: b.y, vx: 0, vy: 0, z: 0, vz: 0, crouch: false, wading: false });
    if (load) g.carry.fromBoat(b, false, load);
    g.carry?.syncArms();
    Audio.door();
    g.onSave?.();
  }
  dismantle(b) {
    const g = this.game;
    if (g.carry?.boatGuard(b)) return;
    const load = g.carry?.loadOf(b);
    if (!g.world.unmoorBoat(b)) return;
    this.untied(b, 'parts');
    if (load) g.carry.fromBoat(b, true, load);   // (its big thing, on the shore: never lost)
    for (const [m, n] of BUILDABLE[boatItem(b.kind)]?.cost || BUILDABLE.barca?.cost || []) { const left = g.inv.add(m, n); if (left) g.gather.throwOut(m, left); }
    Audio.pickup();
    g.onSave?.();
  }
  // (a guest) A moored boat untied here, to row it or take it apart: remembered a moment, in case whoever runs the world says
  // another took it first (lost)
  untied(b, kind, at = null) { const L = this.game.live; this.took = BOATS_ON && L?.guest && L.joined ? { id: b.id, kind, at, t: this.game.time, bk: b.kind, rid: kind === 'row' ? this.rid : null } : null; }
  // (a guest) Whoever runs the world says these boats were not there to untie (live.js 'boatno'): rowing one, back to where
  // you stood; taken apart, its materials go back (what is left of them)
  // (rids: the records it does not give, from a host that keeps them: the boat rowed goes back however long it took to say)
  lost(ids, rids = null) {
    const g = this.game, p = this.p, T = this.took;
    if (rids?.length && this.rid && rids.includes(this.rid)) {
      const at = T?.rid === this.rid && g.time - T.t <= LOST_WAIT ? T.at : null;
      this.took = null;
      this.off(at, !!this.src?.prev);   // (gone on with as its passenger, too late: it is moored by here)
      hud.toast(t('boat.taken_first'), 'warn'); Audio.error?.();
      return true;
    }
    if (rids && T?.rid) return false;   // (an earlier one's)
    if (!T || !Array.isArray(ids) || !ids.includes(T.id) || !(g.time - T.t <= LOST_WAIT)) return false;
    this.took = null;
    if (T.kind === 'row' && p?.boat && !p.aboard) { p.boat = false; if (T.at) [p.x, p.y] = T.at; p.vx = p.vy = 0; g.carry?.syncArms(); }
    else if (T.kind === 'parts') for (const [m, n] of BUILDABLE[boatItem(T.bk)]?.cost || BUILDABLE.barca?.cost || []) g.inv.remove(m, Math.min(n, g.inv.count(m)));
    else return false;
    hud.toast(t('boat.taken_first'), 'warn'); Audio.error?.();
    return true;
  }
  mooredAction(b) { const C = this.game.carry, k = boatKind(b.kind); return { text: C?.dropFirst('boat') || C?.boatGuardText(b) || (k ? t(`boat.board.${k}`) : t('crew.board')), run: () => this.embark(b), ride: true, alt: { text: k ? t(`boat.dismantle.${k}`) : t('crew.dismantle'), hold: HOLD_X, run: () => this.dismantle(b) } }; }
  // Dying while rowing (combat.js, before keepInventory is looked at): the boat stays moored where you are (it used to be
  // lost). Without keep, a big thing stays in it (not into the water); with keep, it stays in your arms
  onDeath(keep) {
    const g = this.game, p = this.p;
    if (!p?.boat || p.aboard || g.scene !== g.world) return;
    if (this.hasMate()) { p.boat = false; return; }   // (the passenger gets it: see leave)
    const n = !keep && g.carry?.held ? randomId() : undefined, id = this.moor(p.x, p.y, this.turn(p), n);
    p.boat = false;
    if (n) g.carry.toBoat(id, n, p.x, p.y, true);
    g.carry?.syncArms();
  }
  // (diving, no: a boat is boarded from the surface, not from 3 m under it; entities.js dive)
  canRow(p, scene) { return scene === this.game.world && !p.boat && !p.mount && !p.aboard && !p.inside && !((p.dive || 0) >= DEEP_BOARD); }
  // ---------- the records of the boats being rowed ----------
  decides() { const L = this.game.live; return !L?.joined || L.role === 'host'; }
  // Are there records? Playing together, with a host that keeps them (while there is none, as the last one was)
  active() {
    const L = this.game.live;
    if (!BOATS_ON || !L?.joined) return false;
    if (L.role === 'host') return true;
    const h = L.host;
    if (h) this.hostKnows = !!h.bo;
    return this.hostKnows;
  }
  // Every record of the world (looked for again when one changes, and now and then)
  list() {
    if (this.dirty) {
      this.dirty = false; this.listT = 0; this.recs.length = 0;
      for (const [k, d] of this.game.world.deltas) if (d?.[ROWED]) for (const rid in d[ROWED]) this.recs.push({ rid, k });
    }
    return this.recs;
  }
  // rid's → { rid, k, r }, or null; and the one id rows
  rec(rid) { for (const e of this.list()) if (e.rid === rid) { const r = this.game.world.deltas.get(e.k)?.[ROWED]?.[rid]; return isMap(r) ? { rid, k: e.k, r } : null; } return null; }
  recOf(id) { if (id) for (const e of this.list()) { const r = this.game.world.deltas.get(e.k)?.[ROWED]?.[e.rid]; if (isMap(r) && r.by === id) return { rid: e.rid, k: e.k, r }; } return null; }
  setRec(k, rid, r) { const w = this.game.world, [cx, cy] = xyOf(k), d = w.delta(cx, cy, true); (d[ROWED] ||= {})[rid] = r; w.note(cx, cy); this.dirty = true; }
  endRec(rid) {
    const R = this.rec(rid), now = this.game.time;
    this.ended.set(rid, now); this.idle.delete(rid); this.last.delete(rid);
    if (this.ended.size > 128) for (const id of this.ended.keys()) { this.ended.delete(id); if (this.ended.size <= 64) break; }
    if (!R) return;
    delete this.game.world.deltas.get(R.k)[ROWED][rid];
    this.game.world.note(...xyOf(R.k)); this.dirty = true;
  }
  // (whoever decides) Where it is now, into its record: only when it has moved enough and not too often (now: at once)
  write(rid, x, y, a, f, l, now = false) {
    const R = this.rec(rid), g = this.game;
    if (!R) return;
    const r = R.r, load = typeof l === 'string' && BULKY[l] ? l : undefined;
    if (!now && (g.time - (this.last.get(rid)?.wrote ?? -1e9) < EVERY || (Math.hypot(dxOf(x, r.x), y - r.y) < MOVE && r.l === load && Math.abs((r.f || 0) - (r.k === 'motor' ? f || 0 : 0)) < 0.3))) return;
    Object.assign(r, { x: r2(x), y: r2(y), a: r2(+a || 0) });
    if (r.k === 'motor') r.f = litres(f);
    if (load) r.l = load; else delete r.l;
    this.seen(rid, x, y, a, f).wrote = g.time;
    g.world.note(...xyOf(R.k));
  }
  seen(rid, x, y, a, f) {
    let q = this.last.get(rid);
    if (!q) this.last.set(rid, (q = { x, y, a, f, wrote: -1e9 }));
    q.x = x; q.y = y; q.a = +a || 0; q.f = f || 0;
    return q;
  }
  // Untied here, to row it (b: the moored boat; was: its value, scenes.js moorBoat)
  take(b, was) {
    const k = chunkKey(b.x, b.y), kind = boatKind(b.kind), rec = { b: b.id, by: Profile.id, x: was[0], y: was[1], a: was[2] || 0, ...(kind ? { k: kind } : {}), ...(kind === 'motor' ? { f: litres(b.fuel) } : {}) };
    this.rid = randomId(); this.ok = this.decides(); this.wait = this.bad = 0;
    this.src = { k, c: b.id, v: was, prev: null, rec: copy(rec) };
    this.setRec(k, this.rid, rec);
  }
  // The passenger goes on with it (R: rec)
  takeOver(R) {
    const p = this.p, rec = { ...copy(R.r), by: Profile.id };
    Object.assign(p, { boat: true, boatKind: boatKind(rec.k), boatFuel: this.last.get(R.rid)?.f ?? rec.f ?? 0 });
    this.rid = R.rid; this.ok = this.decides(); this.wait = this.bad = 0;
    this.src = { k: R.k, c: null, v: null, prev: copy(R.r), rec: copy(rec) };
    this.setRec(R.k, R.rid, rec); this.idle.delete(R.rid);
    this.game.carry?.syncArms();
    hud.toast(t('crew.you_row'));
  }
  // Moored where this player leaves it: the boat rowed. Its id, back (n: the mark of a big thing left in it)
  moor(x, y, yaw, n) {
    const g = this.game, w = g.world, p = this.p, rid = this.rid;
    if (rid && !this.ok && !this.decides() && this.active() && this.src) this.askAgain();   // (not answered yet: its taking goes first, again)
    while (w.delta(Math.floor(x / CHUNK), Math.floor(y / CHUNK))?.boats?.[`${Math.round(x * 10)}_${Math.round(y * 10)}`]) x += 0.3;   // (never over another)
    const id = w.moorBoat(x, y, yaw, n, undefined, p.boatKind, p.boatFuel);
    this.rid = this.src = null;
    if (rid) { if (this.decides()) this.endRec(rid); else if (this.active()) this.mark(rid, x, y, id, !this.ok); }
    return id;
  }
  // (a guest) The boat just moored here says which record it was: whoever runs the world takes it only with that one alive
  mark(rid, x, y, id, untold = false) {
    const k = chunkKey(x, y), B = this.game.world.delta(...xyOf(k)).boats[id];
    while (B.length < 7) B.push(0);
    B[7] = rid;
    this.late = { rid, k, id, n: 0, untold };
  }
  // Another's boat, left with nobody rowing it, moored by its passenger
  moorFor(R, x, y, yaw) {
    if (this.decides()) { this.seen(R.rid, x, y, yaw, this.last.get(R.rid)?.f ?? R.r.f); this.put(R.rid); return; }
    const w = this.game.world;
    while (w.delta(Math.floor(x / CHUNK), Math.floor(y / CHUNK))?.boats?.[`${Math.round(x * 10)}_${Math.round(y * 10)}`]) x += 0.3;
    this.mark(R.rid, x, y, w.moorBoat(x, y, yaw, undefined, undefined, R.r.k, this.last.get(R.rid)?.f ?? R.r.f));
  }
  // Water for it by (x, y), with no other boat there: [x, y], or null
  berth(x, y) {
    const w = this.game.world;
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    const free = (bx, by) => {
      if (!w.boatFits(bx, by)) return false;
      const cx = Math.floor(bx / CHUNK), cy = Math.floor(by / CHUNK);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const B = w.delta(cx + i, cy + j)?.boats; if (B) for (const id in B) if (Array.isArray(B[id]) && Math.hypot(dxOf(B[id][0], bx), B[id][1] - by) < 1.8) return false; }
      return true;
    };
    if (free(x, y)) return [x, y];
    for (let r = 1; r <= 6; r++) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, bx = x + Math.sin(a) * r, by = y + Math.cos(a) * r; if (free(bx, by)) return [bx, by]; }
    return null;
  }
  // (whoever decides) Nobody rows it any more: moored where it was last; if it does not fit there, close by, or where it was untied
  put(rid) {
    const R = this.rec(rid), w = this.game.world;
    if (!R) return null;
    const r = R.r, q = this.last.get(rid), o = typeof r.b === 'string' && BOAT_ID.test(r.b) ? r.b.split('_').map(v => v / 10) : null;
    let [x, y] = (q && this.berth(q.x, q.y)) || this.berth(r.x, r.y) || (o && this.berth(o[0], o[1])) || (Number.isFinite(r.x) && Number.isFinite(r.y) ? [r.x, r.y] : o || [NaN, NaN]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) { this.endRec(rid); return null; }   // (a broken record: nowhere)
    while (w.delta(Math.floor(x / CHUNK), Math.floor(y / CHUNK))?.boats?.[`${Math.round(x * 10)}_${Math.round(y * 10)}`]) x += 0.3;
    const id = w.moorBoat(x, y, q ? q.a : r.a, undefined, r.by, r.k, litres(q ? q.f : r.f));
    this.endRec(rid);
    return id;
  }
  // live.js 'w' (whoever decides): a guest's changes of chunk k
  arbitrate(peer, k, ops, edit) {
    if (!ops.some(o => o[0] === ROWED || (o[0] === 'boats' && Array.isArray(o[2]) && o[2][7] !== undefined))) return null;
    const g = this.game, mate = by => by !== peer.id && peer.mateOf === by && g.time - peer.mateAt < CUT && !this.rowing(by);
    return arbitrateRowed(g.world, peer, k, ops, { edit, find: rid => this.rec(rid)?.r || null, ended: rid => this.ended.has(rid), mate });
  }
  // …and once applied: the ones moored are over, and one person rows one boat
  arbitrated(peer, A) {
    this.dirty = true;
    for (const rid of A.end) this.endRec(rid);
    if (A.took) { this.idle.delete(A.took); for (const e of [...this.list()]) if (e.rid !== A.took && this.rec(e.rid)?.r.by === peer.id) this.put(e.rid); }
  }
  // Is that player rowing now?
  rowing(id) {
    if (id === Profile.id) return !!this.p?.boat && !!this.rid;
    for (const q of this.game.live.peers.values()) if (q.id === id && q.playing && q.sc === 'world' && q.entity?.boat) return true;
    return false;
  }
  // Changes of a chunk came (live.js applyChunk): a guest's boat or mooring, answered?
  onOps(ops) {
    for (const [f, c, v] of ops) {
      if (f === ROWED) { this.dirty = true; if (c === this.rid && isMap(v) && v.by === Profile.id) this.ok = true; }
      else if (f === 'boats' && this.late && c === this.late.id && !(Array.isArray(v) && v[7] !== undefined)) this.answered();
    }
  }
  // (a guest) The mooring is answered. A record that game never spoke of does not stay here (it would be moored again, the day
  // this game runs the world)
  answered() {
    const L = this.late, R = L.untold ? this.rec(L.rid) : null, s = R && this.game.live.synced.get(R.k);
    this.late = null;
    if (!R) return;
    delete this.game.world.deltas.get(R.k)[ROWED][L.rid]; this.dirty = true;
    if (s?.[ROWED]) delete s[ROWED][L.rid];
  }
  // (a guest) The whole world again, after a cut (live.js resync): deltas, as whoever runs it has them
  resynced(deltas) {
    this.dirty = true;
    const of = k => deltas.find(e => e?.[0] === k)?.[1], S = this.src, L = this.late;
    if (this.rid) this.ok = !!S && of(S.k)?.[ROWED]?.[this.rid]?.by === Profile.id || !S && this.rec(this.rid)?.r.by === Profile.id;
    if (L) {
      // (a chunk that game has nothing of does not come: what was moored in it is not there)
      const w = this.game.world, B = w.delta(...xyOf(L.k))?.boats;
      if (!of(L.k) && B?.[L.id]?.[7] === L.rid) { delete B[L.id]; const s = this.game.live.synced.get(L.k); if (s?.boats) delete s.boats[L.id]; w.touch(...xyOf(L.k)); }
      this.late = null;
    }
  }
  // A player leaves the world (live.js gone). cut: without a word, they may come back
  peerGone(peer, cut) {
    if (!BOATS_ON) return;
    const R = this.recOf(peer.id);
    if (R && peer.entity?.boat && Array.isArray(peer.at)) this.seen(R.rid, peer.at[0], peer.at[1], peer.entity.yaw, peer.entity.boatFuel);
    if (!cut) { this.left.set(peer.id, this.game.time); this.tt = 1; }
  }
  // Every step; the work, once a second
  tick(dt) {
    const g = this.game, p = this.p, L = g.live;
    if (!BOATS_ON || !p || !g.world?.deltas) return;
    if (L.cut) this.cutT = g.time;
    if (L.joined) for (const q of L.peers.values()) if (q.entity?.aboard) { q.mateOf = q.entity.aboard; q.mateAt = g.time; }
    if ((this.tt += dt) < 1) return;
    this.tt = 0;
    if ((this.listT += 1) >= LIST_EVERY) this.dirty = true;
    if (!p.aboard) this.with = false; else if (!p.cartSeat && !this.with) this.with = !!this.recOf(p.aboard);
    // (does the host of now keep records? Remembered for when there is none. One that does not, a server from before that took
    // the world over: the record goes, as it would stay there for good and leave a second boat the day that server is updated)
    if (!this.active() && this.rid && L.joined && !L.cut && L.hostConn !== null) { this.endRec(this.rid); this.rid = this.src = null; }
    if (this.back && (this.decides() || (!L.cut && L.hostConn !== null))) { this.back = false; this.resume(); }
    if (this.rid && !p.boat) this.rid = this.src = null;   // (out of it some other way: whoever decides leaves it moored)
    // (rowing one with no record: from a save of before, or from playing alone)
    this.loose = p.boat && !p.aboard && !this.rid && this.active() && (this.decides() || L.hostConn !== null) ? this.loose + 1 : 0;
    if (this.loose >= 2) this.enrol();
    if (L.joined) for (const q of L.peers.values()) {
      if (!q.playing || q.sc !== 'world' || !q.id) continue;
      this.left.delete(q.id);
      if (q.entity?.boat && Array.isArray(q.at) && this.list().length) { const R = this.recOf(q.id); if (R) this.seen(R.rid, q.at[0], q.at[1], q.entity.yaw, q.entity.boatFuel); }
    }
    if (p.boat && this.rid) this.seen(this.rid, p.x, p.y, this.turn(p), p.boatFuel);
    if (this.decides()) this.sweep(); else if (!L.cut && L.hostConn !== null && this.active()) this.check();
  }
  // A boat rowed with no record gets one
  enrol() {
    const p = this.p, k = chunkKey(p.x, p.y), kind = boatKind(p.boatKind);
    const rec = { by: Profile.id, x: r2(p.x), y: r2(p.y), a: r2(this.turn(p)), ...(kind ? { k: kind } : {}), ...(kind === 'motor' ? { f: litres(p.boatFuel) } : {}) };
    this.loose = 0; this.wait = this.bad = 0;
    this.rid = randomId(); this.ok = this.decides();
    if (!this.ok) rec.nw = 1;
    this.src = { k, c: null, v: null, prev: null, rec: copy(rec) };
    this.setRec(k, this.rid, rec);
  }
  // Does another record say it is the same moored boat as rid's? (two untied it at once, and the host that gave it to the other went)
  rival(rid) {
    const R = this.rec(rid);
    return !!R?.r.b && this.list().some(e => e.rid !== rid && e.k === R.k && this.rec(e.rid)?.r.b === R.r.b);
  }
  // (whoever decides) Who rows each one, and the ones nobody rows any more
  sweep() {
    const g = this.game, L = g.live, p = this.p;
    if (this.late) {   // (moored as a guest of somebody who went without answering: it stands)
      const { rid, k, id, untold } = this.late, D = g.world.delta(...xyOf(k)), B = D?.boats?.[id];
      this.late = null;
      if (B?.[7] === rid && untold && this.rival(rid)) { delete D.boats[id]; g.world.touch(...xyOf(k)); this.endRec(rid); }   // (that boat was another's)
      else if (B?.[7] === rid) { B.length = 7; if (!B[5]) B.length = 5; else if (B[5] !== 'motor') B.length = 6; g.world.touch(...xyOf(k)); this.endRec(rid); }
    }
    // (rowing one that the host before this one had already left moored, or never heard of)
    // (alone too, with the world somebody else ran last: it is moored in it, and keeping it as well would make two)
    if (p.boat && !p.aboard && this.rid && !this.rec(this.rid)) { if (L.joined) this.over(); else this.off(null, true); }
    if (!this.list().length) return;
    for (const { rid } of [...this.list()]) {
      const r = this.rec(rid)?.r;
      if (!r) continue;
      if (r.by === Profile.id) {
        if (p.boat && !p.aboard && (this.rid === rid || !this.rid)) {
          if (!L.joined) { this.endRec(rid); this.rid = null; continue; }   // (alone: it goes in the player's save, as always)
          this.rid = rid; this.idle.delete(rid);
          if (!this.ok) {   // (asked of a host that went without answering: the others are told, unless that host gave the same boat to another)
            if (this.rival(rid)) { this.endRec(rid); this.lost([], [rid]); } else { this.askAgain(); this.ok = true; }
            continue;
          }
          delete r.nw;
          this.write(rid, p.x, p.y, this.turn(p), p.boatFuel, g.carry?.held);
          continue;
        }
        this.unrowed(rid, this.mateOf(r.by) ? IDLE : 0);
        continue;
      }
      let q = null;
      if (L.joined) for (const e of L.peers.values()) if (e.id === r.by && e.playing && (!q || e.sc === 'world')) q = e;
      if (q?.sc === 'world') {
        if (!q.entity || q.entity.boat) { this.idle.delete(rid); const s = this.last.get(rid); if (q.entity && s) this.write(rid, s.x, s.y, s.a, s.f, q.entity.carrying); }
        else this.unrowed(rid, IDLE);
      } else this.unrowed(rid, !L.joined ? 0 : this.left.has(r.by) ? (this.mateOf(r.by) ? MATE : 0) : CUT);
    }
  }
  unrowed(rid, wait) {
    const now = this.game.time;
    if (!this.idle.has(rid)) this.idle.set(rid, now);
    if (now - this.idle.get(rid) >= wait) this.put(rid);
  }
  // Is there somebody who was just aboard id's boat?
  mateOf(id) {
    const L = this.game.live;
    if (this.p?.aboard === id) return true;
    if (L.joined) for (const q of L.peers.values()) if (q.playing && q.mateOf === id && this.game.time - q.mateAt < CUT) return true;
    return false;
  }
  // (a guest) Is the boat rowed still this player's, for whoever runs the world? And the one moored?
  check() {
    const w = this.game.world, L = this.late;
    if (L) {
      const B = w.delta(...xyOf(L.k))?.boats?.[L.id];
      if (B?.[7] !== L.rid) this.late = null;
      else if (++L.n >= AGAIN) { L.n = 0; const s = this.game.live.synced.get(L.k); if (s?.boats) delete s.boats[L.id]; w.note(...xyOf(L.k)); }   // (not answered: again)
    }
    const p = this.p, rid = this.rid;
    if (!rid || !p.boat) return;
    const R = this.rec(rid);
    if (R?.r.by === Profile.id) { this.bad = 0; if (!this.ok && ++this.wait >= AGAIN) this.askAgain(); return; }
    if (++this.bad < 2) return;
    this.bad = 0;
    // (taking it over never got there, or joining its record: again)
    if (R && this.src?.prev?.by === R.r.by && !this.rowing(R.r.by)) { this.askAgain(); return; }
    // (the passenger went on with it while this game was cut off: back aboard, beside them)
    if (R) {
      const d = this.driver(R.r.by), full = this.game.live.others.some(q => q.entity?.aboard === R.r.by);
      if (d?.boat && !full) { p.boat = false; this.rid = this.src = null; Object.assign(p, { aboard: R.r.by, vx: 0, vy: 0 }); this.with = true; this.game.carry?.syncArms(); this.seat(p, d); }   // (with: it has a record, so it is not theirs too when the other gets off)
      else this.off(null);
      return;
    }
    // (it never got there: again, if the boat is still where it was untied. Otherwise it was left moored)
    this.over();
  }
  over() {
    const S = this.src;
    if (S?.rec.nw || (S?.c && this.game.world.delta(...xyOf(S.k))?.boats?.[S.c])) this.askAgain(); else this.off(null, true);
  }
  // (a guest) What was asked and not answered, sent again: what is here goes, as a change over what that game had then
  askAgain() {
    const S = this.src, w = this.game.world, L = this.game.live;
    this.wait = 0;
    if (!S) { this.ok = true; return; }
    const [cx, cy] = xyOf(S.k), d = w.delta(cx, cy, true), s = L.synced.get(S.k) || {};
    if (S.c) { if (d.boats) delete d.boats[S.c]; (s.boats ||= {})[S.c] = copy(S.v); }
    if (S.prev) (s[ROWED] ||= {})[this.rid] = copy(S.prev); else if (s[ROWED]) delete s[ROWED][this.rid];
    L.synced.set(S.k, s);
    this.setRec(S.k, this.rid, copy(S.rec));
    w.touch(cx, cy);
  }
  // Out of the boat, which is not this player's any more: where they stood (at), into one of theirs left right there (row),
  // ashore, or into the water
  off(at, row = false) {
    const p = this.p;
    p.boat = false; this.rid = this.src = null; p.vx = p.vy = 0;
    if (at) [p.x, p.y] = at;
    else this.settle(row);
    this.game.carry?.syncArms();
  }
  settle(row) {
    const g = this.game, p = this.p, w = g.world;
    if (g.scene !== w || !w.boatWater(p.x, p.y)) return;
    const b = row && w.boatsNear(p.x, p.y, BACK).find(q => { const o = w.delta(Math.floor(q.x / CHUNK), Math.floor(q.y / CHUNK))?.boats?.[q.id]?.[4]; return (!o || g.carry?.mineOrPartner(o) !== false) && !g.carry?.boatGuardText(q); });
    if (b) { this.embark(b); if (p.boat) return; }
    const spot = this.land();
    if (spot) { [p.x, p.y] = spot; return; }
    p.depth = w.waterDepth(p.x, p.y); p.z = w.wetDepth(p.x, p.y) + 0.3; p.vz = 0.5;
  }
  // Just come into the world, having left it rowing (its record: this.rid) or as a passenger: the boat still waits for this
  // player, or it was left moored close by
  resume() {
    const p = this.p;
    if (!this.game.live.joined) return;   // (alone, the boat comes with the player: sweep)
    if (!this.active()) { this.rid = null; return; }
    if (p.boat && this.rid) { if (this.rec(this.rid)?.r.by === Profile.id) { this.ok = true; return; } this.off(null, true); }
    else if (!p.boat && !p.mount) this.settle(true);
  }
  // What E does in someone else's boat
  action() {
    const d = this.driver(this.p.aboard), name = d?.name || 'otro';
    if (this.p.cartSeat) return { text: t('cart.get_down'), run: () => this.leave(), ride: true };   // (beside a cart's driver)
    if (this.land()) return { text: t('crew.ashore'), run: () => this.leave(), ride: true };
    return { text: t('crew.in_boat_of', { name }), run: () => hud.toast(t('crew.shore_both')), alt: { text: t('crew.jump_in'), run: () => this.dive() } };
  }
  // Near someone else's boat: boarding it, if no one is already on it
  canBoard(p, scene) { const g = this.game; return scene === g.world && g.live.joined && !p.boat && !p.mount && !p.aboard && !p.inside && !((p.dive || 0) >= DEEP_BOARD); }
  actionOn(peer) {
    if (this.game.live.others.some(q => q.entity?.aboard === peer.id)) return { text: t('crew.full', { name: peer.name }), run: () => hud.toast(t('crew.two'), 'warn') };
    return { text: this.game.carry?.dropFirst() || t('crew.board_of', { name: peer.name }), run: () => this.board(peer), ride: true };
  }
  interact(p, scene) {
    if (this.canRow(p, scene)) { const b = this.game.world.boatsNear(p.x, p.y, REACH)[0]; if (b) return this.mooredAction(b); }
    if (!this.canBoard(p, scene)) return null;
    for (const peer of this.game.live.others) {
      const e = peer.entity;
      if (e?.boat && peer.sc === 'world' && Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y) <= REACH) return this.actionOn(peer);
    }
    return null;
  }
  // (a boat on a dell's still pond, dells.js: its box from the pond's own level, not from the bed under it)
  onPond(b, B) { const lv = this.game.world.stillLv?.(b.x, b.y); return Number.isFinite(lv) ? { ...B, y0: lv - 0.3, y1: lv + 0.9, abs: true } : B; }
  aimables(p, scene, box) {
    const moored = this.canRow(p, scene) ? this.game.world.boatsNear(p.x, p.y, 5).map(b => ({ kind: 'sys', e: b, boat: b.key, exact: true, box: this.onPond(b, box(nearX(b.x, p.x), b.y, 0.9, 0.9, -0.3, 0.9)), act: () => this.mooredAction(b) })) : [];
    if (!this.canBoard(p, scene)) return moored.length ? moored : null;
    return moored.concat(this.game.live.others.filter(q => q.entity?.boat && q.sc === 'world').map(peer => ({ kind: 'sys', e: peer.entity, box: this.onPond(peer.entity, box(peer.entity.x, peer.entity.y, 0.9, 0.9, 0, 1.6)), act: () => this.actionOn(peer) })));
  }
  board(peer) {
    if (this.game.carry?.refuse()) return;
    const p = this.p;
    Object.assign(p, { aboard: peer.id, vx: 0, vy: 0, z: 0, vz: 0, crouch: false, wading: false });
    this.with = this.active() && !!peer.bo;
    Audio.door();
  }
}
