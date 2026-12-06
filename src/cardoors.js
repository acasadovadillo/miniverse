// Getting in and out of a motor vehicle through its door (docs/planes/PLAN-coche-interior.md T3, as GTA VI), its doors from
// outside and its lock. vehicles.js keeps the seats and the record; this is the way there and back:
//   - E at a door (tapped; or the whole body aimed at within REACH: its nearest door) gets in. The seat is asked for at once
//     (vehicle_seat: whoever runs the world holds it SEAT_HOLD s), the player walks to the door's handle round the vehicle's
//     corners (rest.js walkWay, at the stroll), turns to it and pulls (the 'pull' gesture); the door opens as the hand meets
//     it (doorwalk.js CONTACT), the body goes in ducking under the frame (three/actors.js VEH_S.car) and the door shuts behind
//     with a slam. A movement key before the door opens, the vehicle going faster than ENTER_V, the seat refused or taken,
//     stop it and the seat is let go.
//   - E seated gets out the same way backwards, by the seat's own door; with that side blocked, first over to the seat next
//     to it (vehicles.js switchSeat, the shuffle) and out by the other door: the body never goes through who sits there.
//   - The doors as drawn (three/vehicles3d.js asks shown()): open while the record's dr says so (left open from the menu), or
//     while somebody goes in or out: this game's own swings, and the others' deduced from their st.vs (a seat taken or left,
//     theirs or a child's): no network of its own. One left open shuts by itself once its driver goes faster than SHUT_V.
//   - From outside: E on the bonnet opens or shuts it (with the hammer in hand, the repair, as before); on the tailgate, the
//     boot's lid. E held on a door, the bonnet or the tailgate (input.js: an action with a hold acts on letting go, and opens
//     its hold) is a short menu (ui/vehiclewheel.js footPage): this one open or shut, get in, lock, unlock, shut them all.
//     Seated, the vehicle's menu (E held) has «Doors»: my door, lock, unlock, shut them all.
//   - The lock (the record's lk, vehicles.ctl): only its owner or their couple, never one of nobody's (the village's).
//     Locked, nobody else gets in nor opens anything of it from outside (vehicles.js cantSit and seatGrant; ctlAllowed). Every
//     game that sees it change flashes the indicators (twice locking, once unlocking: flashBits) and beeps if near.
// Cost: nothing with no vehicle near but a look at the list for the locks; the drawing eases six numbers per vehicle near.
import { t } from './i18n.js';
import { keys } from './input.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { Profile } from './accounts.js';
import { specOf } from './drive.js';
import { pointOf } from './vehicles.js';
import { DOOR, LAMP } from './world/vehiclerec.js';
import { CONTACT } from './doorwalk.js';
import { dxOf, wrapX } from './world/planet.js';
import { restEmpty } from './three/vehicle3d.js';
import { registerVehicleMenu } from './ui/vehiclewheel.js';

// The parts that open, by their bit's index in the record's dr (DOOR): their model's names (three/vehicle3d.js MOVES) and
// keys of their names. The glovebox (bit 6) is the glovebox's own (T6), not shown from here
export const PARTS = ['door_fl', 'door_fr', 'door_rl', 'door_rr', 'tailgate', 'bonnet'];
export const PARTS_MASK = DOOR.FL | DOOR.FR | DOOR.RL | DOOR.RR | DOOR.TAIL | DOOR.BONNET;
export const TAIL = 4, BONNET = 5;
const HANDLE = ['handle_out_fl', 'handle_out_fr', 'handle_out_rl', 'handle_out_rr'];
export const REACH = 2.5;        // m from its body: E (or the body aimed at) picks its nearest door
export const ENTER_V = 1;        // m/s: faster than this, nobody gets in (and a way in under way stops)
export const SHUT_V = 15 / 3.6;  // m/s: a door left open shuts by itself when its driver goes faster
const STAND_OUT = 0.42, STAND_BACK = 0.12;   // m: where one stands to pull a door: out from its handle, and behind it (its hinge is in front)
const CORNER = 0.6;              // m round its corners on the way to a door on its other side
const HANDLE_NEAR = 1.6;         // m: stopped farther than this from the handle (something in the way), the way in gives up
const WALK_GIVE_UP = 9;          // s walking at most
const HOLD_AGAIN = 3;            // s: walking and pulling, the seat asked for again (whoever decides holds it vehicles.js SEAT_HOLD s)
const SIT_AFTER = 0.2;           // s after the door opens, the body goes in
export const IN_S = 0.95;        // s from sitting down to the door shutting behind (three/actors.js VEH_S.car, and a moment)
export const OUT_S = 1.05;       // s from getting up to the door shutting behind
const OVER_S = 0.65;             // s moving over to the seat next to it before getting out on that side (three/actors.js SHUFFLE_S)
const OUT_LOCK = 600;            // ms: getting out, walking waits this much of the way out (entities.js riseUntil)
const HEAR = 30;                 // m: the slam and the lock's beep heard within this, fainter with the distance
const FLASH = 0.5, FLASH_ON = 0.25;   // s: the indicators' flash on locking (twice) or unlocking (once): each period, lit for its first part
const me = () => Profile.id || 'me';

// The door a seat gets in and out by: its own (drive.js SPEC.doorOf); the rear middle one, the side given (+1 left, -1 right)
export function seatDoor(k, seat, side = 1) {
  const d = specOf(k).doorOf?.[seat] || [seat];
  return d.length > 1 ? (d.find(i => (i % 2 === 0) === (side >= 0)) ?? d[0]) : d[0];
}

export class CarDoors {
  constructor(V) {
    this.V = V;
    this.swings = new Map();   // vehicle id → [part] → [from, until] (game time): shown open meanwhile
    this.seq = null;           // this player's way in: { id, door, seat, phase ('walk', 'pull', 'in'), t, open }
    this.pending = null;       // getting out on the other side after moving over: { at, run }
    this.seen = new Map();     // 'p:' player id / 'k:' child id → 'vehicle|seat' last seen ('' none): their door deduced from it
    this.lkSeen = new Map();   // vehicle id → its lk last seen
    this.flashes = new Map();  // vehicle id → { t0, n }: its indicators flashed n times from t0 (the lock)
    menusOnce(this);
  }
  get game() { return this.V.game; }
  reset() { this.seq = null; this.pending = null; this.swings.clear(); this.seen.clear(); this.lkSeen.clear(); this.flashes.clear(); }

  // ---------- what is drawn ----------
  // One part shown open from `from` until `until` (game time)
  swing(id, i, from, until) { let S = this.swings.get(id); if (!S) this.swings.set(id, S = []); S[i] = [from, until]; }
  // The parts shown open now (PARTS' bits): the record's, and the swings
  shown(id) {
    let m = this.V.ctlOf(id, 'dr') & PARTS_MASK;
    const S = this.swings.get(id);
    if (!S) return m;
    const now = this.game.time;
    let any = false;
    for (let i = 0; i < S.length; i++) { const s = S[i]; if (!s) continue; if (now >= s[1]) { S[i] = null; continue; } any = true; if (now >= s[0]) m |= 1 << i; }
    if (!any) this.swings.delete(id);
    return m;
  }
  // The indicators flashed by the lock now (LAMP's bits, or 0)
  flashBits(id) {
    const f = this.flashes.get(id);
    if (!f) return 0;
    const dt = this.game.time - f.t0;
    if (dt < 0 || dt >= f.n * FLASH) { this.flashes.delete(id); return 0; }
    return dt % FLASH < FLASH_ON ? LAMP.IND_L | LAMP.IND_R : 0;
  }

  // ---------- the vehicle's frame ----------
  // A pose flat (no pitch nor roll): the ground plane's
  flat(P) { return { ...P, pitch: 0, roll: 0, q: null }; }
  // (x, y) in its footprint's frame: [u (its left), v (forwards)] from the footprint's middle
  toLocal(P, k, x, y) {
    const S = specOf(k), [cx, cy] = pointOf(this.flat(P), 0, 0, S.foot[2]), dx = dxOf(x, cx), dy = y - cy, a = P.yaw;
    return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)];
  }
  toWorld(P, k, u, v) { const [x, y] = pointOf(this.flat(P), u, 0, v + specOf(k).foot[2]); return [wrapX(x), y]; }
  // A door's handle in the model's frame ([x, y, z]): the model's own empty once its file is loaded, else by its door's spot
  handle(k, door) {
    const h = HANDLE[door] && restEmpty(k, HANDLE[door]);
    if (h) return h;
    const S = specOf(k), [zf, zr] = S.doorZ || [0.25, -0.5];
    return [(door % 2 ? -1 : 1) * S.foot[0], 1, door < 2 ? zf : zr];
  }
  // Where one stands to pull a door (the model's frame): beside its handle, a little behind it
  stand(k, door) { const h = this.handle(k, door), S = specOf(k), side = h[0] >= 0 ? 1 : -1; return [side * (S.foot[0] + STAND_OUT), h[2] - STAND_BACK]; }
  // The way there from where the player is: round the corners of its footprint (as rest.js toTent round a tent's), the
  // shorter way round; [[x, y], …] in the world
  route(P, k, door) {
    const S = specOf(k), [hx, hy, cz] = S.foot, p = this.game.player, [sx, sz0] = this.stand(k, door), sz = sz0 - cz, side = sx >= 0 ? 1 : -1;
    const [u, v] = this.toLocal(P, k, p.x, p.y), W = hx + CORNER, L = hy + CORNER, way = [];
    if (Math.abs(u) < hx + 0.1) way.push([side * W, (v >= 0 ? 1 : -1) * L]);   // (in front of it or behind it: to the corner on the door's side)
    else if (Math.sign(u) !== side) {   // (on its other side: round its front or its back, the shorter)
      const front = Math.abs(L - v) + 2 * W + Math.abs(L - sz), back = Math.abs(v + L) + 2 * W + Math.abs(sz + L), e = front <= back ? 1 : -1;
      way.push([Math.sign(u) * W, e * L], [side * W, e * L]);
    }
    way.push([sx, sz]);
    return way.map(([a, b]) => this.toWorld(P, k, a, b));
  }
  // The player turned to the door (from where they stand, to its middle)
  faceDoor(S) {
    const V = this.V, p = this.game.player, P = V.poseOf(S.id), k = V.find(S.id)?.rec.k;
    if (!p || !P) return;
    const d = V.doors(P, k)[S.door], dx = dxOf(d.x, p.x), dy = d.y - p.y, l = Math.hypot(dx, dy);
    if (l > 0.05) { p.face = { x: dx / l, y: dy / l }; p.dir = [dx, dy]; }
  }

  // ---------- getting in ----------
  // E at door `door` of vehicle id, for seat `seat` (vehicles.js doorAction picked it): the way in. false: not now (said why)
  enter(id, door, seat) {
    const V = this.V, g = this.game, p = g.player, e = V.find(id), why = V.cantEnter(id, seat);
    if (why) { V.say(why); return false; }
    if (Math.abs(V.speedOf(id)) > ENTER_V) { V.say(t('vehicle.too_fast_in')); return false; }
    // (sitting on something, or a game that draws nothing: in at once, as before)
    if (p.pose || !g.view3d || !g.rest?.walkWay) { V.getIn(id, seat); return true; }
    this.cancel();
    const S = this.seq = { id, door, seat, phase: 'walk', t: 0, open: false, held: g.time };
    if (!this.reserve(S)) return false;
    const P = V.poseOf(id) || V.parkedPose(id, e.rec);
    g.rest.walkWay(this.route(P, e.rec.k, door), () => this.faceDoor(S), WALK_GIVE_UP).then(there => {
      if (this.seq !== S) return;
      if (!there) { this.cancel(); return; }   // (a key, a dialogue, the scene: stopped)
      const P2 = V.poseOf(id), h = P2 && this.handle(e.rec.k, door), [hx, hy] = h ? pointOf(this.flat(P2), h[0], 0, h[2]) : [p.x, p.y];
      if (Math.hypot(dxOf(hx, p.x), hy - p.y) > HANDLE_NEAR) { this.cancel(); V.say(t('vehicle.no_way')); return; }
      this.faceDoor(S);
      p.vx = p.vy = 0;
      g.social?.emote?.(p, 'pull');
      S.phase = 'pull'; S.t = 0;
    });
    return true;
  }
  // The seat asked for (whoever runs the world holds it for this player): this game gives it if it decides; a guest asks and
  // gives up the way in if it is refused. false: refused at once
  reserve(S) {
    const V = this.V, g = this.game, e = V.find(S.id);
    if (V.decides()) {
      const who = V.seatGrant(S.id, S.seat, me());
      if (who) { this.cancel(); V.say(who === '-' ? t('vehicle.cant') : t('vehicle.seat_taken', { name: V.whoName(who) })); return false; }
      return true;
    }
    g.barrow?.claim('vehicle_seat', e.key, { id: S.id, seat: S.seat }, v => {
      if (this.seq !== S || !v || v.ok || !v.sv) return;
      this.cancel();
      V.say(v.who ? t('vehicle.seat_taken', { name: V.whoName(v.who) }) : t('vehicle.locked'));
    });
    return true;
  }
  // The way in stopped: the walk, the door shut again if it had opened, the seat let go (the one held here; a guest's lapses)
  cancel() {
    const S = this.seq, g = this.game;
    if (!S) return;
    this.seq = null;
    if (S.phase === 'in') return;
    if (S.phase === 'walk') g.rest?.cancelWalk?.(false);
    if (S.open) this.swing(S.id, S.door, g.time - 1, g.time);
    const held = this.V.seatHeld.get(S.id);
    if (held) held.forEach((h, s) => { if (h?.by === me()) held[s] = null; });
  }
  get entering() { return !!this.seq && this.seq.phase !== 'in'; }
  // Each step: the way in, getting out on the other side, the others' doors, the locks, doors shut at speed
  update(dt) {
    const S = this.seq, g = this.game;
    if (S) this.step(S, dt);
    if (this.pending && g.time >= this.pending.at) { const P = this.pending; this.pending = null; if (this.V.seat) P.run(); }
    this.watch();
    this.autoShut();
  }
  step(S, dt) {
    const V = this.V, g = this.game, p = g.player;
    if (!p || !V.find(S.id) || g.scene !== g.world || p.mount || p.swim || p.down || p.boat || (V.seat && S.phase !== 'in')) { this.cancel(); return; }
    if (S.phase !== 'in' && Math.abs(V.speedOf(S.id)) > ENTER_V) { this.cancel(); V.say(t('vehicle.too_fast_in')); return; }
    if (S.phase !== 'in' && g.time - S.held >= HOLD_AGAIN) { S.held = g.time; if (!this.reserve(S)) return; }   // (a long way round: still ours)
    if (S.phase === 'pull') {
      // (a movement key before the door opens stops it; after, the body is already on its way in)
      if (!S.open && (keys.up || keys.down || keys.left || keys.right || keys.space)) { this.cancel(); return; }
      S.t += dt;
      if (!S.open && S.t >= CONTACT.pull) { S.open = true; this.swing(S.id, S.door, g.time, Infinity); }
      if (S.open && S.t >= CONTACT.pull + SIT_AFTER) {
        const why = V.cantEnter(S.id, S.seat);
        if (why) { this.cancel(); V.say(why); return; }
        S.phase = 'in'; S.t = 0;
        V.getIn(S.id, S.seat);
        this.swing(S.id, S.door, g.time - 1, g.time + IN_S);
      }
      return;
    }
    if (S.phase === 'in' && (S.t += dt) >= IN_S) this.seq = null;
  }

  // ---------- getting out ----------
  // E seated, the exit's spot found (vehicles.js exitSpot: i 0 its own side, 1 the other side…): with its own side blocked and
  // the seat across free, over to it first and out on that side after (true: so it goes; false: out as it is, as before; 'no':
  // not out at all, the seat across taken or no moving over now: the body never goes through someone sitting beside it)
  across(S, spot, opt) {
    const V = this.V;
    if (!spot || spot.i !== 1 || S.seat > 3 || opt === true || opt?.across === false || opt?.now) return false;
    const to = [1, 0, 3, 2][S.seat];
    if (V.cantSit(S.id, to)) { V.say(t('vehicle.no_room')); return 'no'; }
    if (!V.switchSeat(to)) return 'no';
    this.pending = { at: this.game.time + OVER_S, run: () => V.getOut(false, { ...opt, across: false }) };
    return true;
  }
  // Out (not forced): the seat's door opens and shuts behind (left open if the record has it open); walking waits a moment
  out(S, spot, P, k) {
    const g = this.game, p = g.player, [u] = this.toLocal(P, k, spot.x, spot.y), door = seatDoor(k, S.seat, u >= 0 ? 1 : -1);
    if (!(this.V.ctlOf(S.id, 'dr') >> door & 1)) this.swing(S.id, door, g.time, g.time + OUT_S);
    if (p) p.riseUntil = performance.now() + OUT_LOCK;
  }

  // ---------- the others ----------
  // Each step: who took or left a seat (another player by their st, a child by family.js): their door opens and shuts. And the
  // locks that changed: flashed, beeped
  watch() {
    const g = this.game, L = g.live;
    if (L?.joined) for (const peer of L.peers.values()) { const e = peer.entity; this.saw('p:' + peer.id, peer.playing && peer.sc === 'world' ? e?.vseat : null, e); }
    if (g.family?.ents?.size) for (const [id, e] of g.family.ents) this.saw('k:' + id, e.vseat, e);
    for (const { id, rec } of this.V.list) {
      const lk = rec.lk || 0, was = this.lkSeen.get(id);
      if (was !== lk) { this.lkSeen.set(id, lk); if (was !== undefined) this.lockSeen(id, rec, !!lk); }
    }
  }
  saw(key, vs, e) {
    const k = Array.isArray(vs) ? vs[0] + '|' + vs[1] : '', was = this.seen.get(key);
    if (was === k) return;
    this.seen.set(key, k);
    if (was === undefined) return;
    const [wid, ws] = was ? was.split('|') : [], nid = vs?.[0];
    if (wid && wid !== nid) this.seatSwing(wid, +ws, e, OUT_S);
    if (nid && nid !== wid) this.seatSwing(nid, +vs[1], e, IN_S + 0.3);
  }
  seatSwing(id, seat, e, s) {
    const V = this.V, rec = V.find(id)?.rec, P = rec && V.poseOf(id);
    if (!P || !Number.isInteger(seat)) return;
    const u = e ? this.toLocal(P, rec.k, e.x, e.y)[0] : 1, door = seatDoor(rec.k, seat, u >= 0 ? 1 : -1), now = this.game.time;
    if (!(V.ctlOf(id, 'dr') >> door & 1)) this.swing(id, door, now, now + s);
  }
  lockSeen(id, rec, lk) {
    const p = this.game.player;
    this.flashes.set(id, { t0: this.game.time, n: lk ? 2 : 1 });
    const d = p ? Math.hypot(dxOf(rec.x, p.x), rec.y - p.y) : Infinity;
    if (d < HEAR) Audio.carLock?.(lk, 1 - d / HEAR);
  }
  // The driver's doors left open shut by themselves at speed
  autoShut() {
    const V = this.V, D = V.drive;
    if (!V.atWheel() || !D?.ok || Math.abs(D.v) < SHUT_V) return;
    const dr = V.ctlOf(V.driveId, 'dr');
    if (dr & PARTS_MASK) V.ctl(V.driveId, 'dr', dr & ~PARTS_MASK);
  }

  // ---------- from outside, and the menus ----------
  isOpen(id, i) { return !!(this.V.ctlOf(id, 'dr') >> i & 1); }
  partName(i) { return t('vehicle.part.' + i); }
  // A part opened or shut (its bit in the record's dr, by vehicles.ctl). false: not allowed (locked), said
  toggle(id, i, open = !this.isOpen(id, i)) {
    const V = this.V, dr = V.ctlOf(id, 'dr'), next = open ? dr | 1 << i : dr & ~(1 << i);
    if (next === dr) return true;
    if (!V.ctl(id, 'dr', next)) { V.say(V.find(id)?.rec.lk ? t('vehicle.locked') : t('vehicle.cant')); return false; }
    return true;
  }
  shutAll(id) { const V = this.V, dr = V.ctlOf(id, 'dr'); return !(dr & PARTS_MASK) || V.ctl(id, 'dr', dr & ~PARTS_MASK); }
  // Its owner's (or their couple's): the lock offered
  lockable(id) { const r = this.V.find(id)?.rec; return !!r?.o && this.V.ours(r.o); }
  lock(id, on) {
    const V = this.V;
    if (!this.lockable(id)) { V.say(t('vehicle.lock_not_yours')); return false; }
    if (on) this.shutAll(id);
    const ok = V.ctl(id, 'lk', on ? 1 : 0, ok => { if (!ok) V.say(t('vehicle.missed')); });
    if (ok) hud.toast(t(on ? 'vehicle.locked_now' : 'vehicle.unlocked_now'));
    return ok;
  }
  // E at the bonnet (no hammer in hand) or the tailgate: open or shut it, and its menu held
  partAction(id, i) {
    const open = this.isOpen(id, i), part = this.partName(i);
    return { text: t(open ? 'vehicle.shut_part' : 'vehicle.open_part', { part }), run: () => this.toggle(id, i), hold: this.holdOf(id, i) };
  }
  // The hold of a part's action from outside (E held: its menu)
  holdOf(id, i) { return { text: t('vehicle.doors'), run: () => this.footMenu(id, i) }; }
  footMenu(id, i) { const M = this.game.carMenu; return !!M && M.show(this.footPage(id, i)); }
  // The menu at a part from outside: this one open or shut, get in (a door), lock, unlock, all shut
  footPage(id, i) {
    const V = this.V, entries = [];
    entries.push({ id: 'door.toggle', label: () => t(this.isOpen(id, i) ? 'vehicle.shut_part' : 'vehicle.open_part', { part: this.partName(i) }), run: () => this.toggle(id, i) });
    if (i < 4 && V.find(id) && V.doorSeats(V.find(id).rec.k, i).length) entries.push({ id: 'door.get_in', label: () => V.doorAction(id, i)?.text || t('vehicle.get_in'), run: () => V.doorAction(id, i)?.run() });
    if (this.lockable(id)) entries.push({ id: 'door.lock', label: () => t(V.ctlOf(id, 'lk') ? 'vehicle.unlock' : 'vehicle.lock'), run: () => this.lock(id, !V.ctlOf(id, 'lk')) });
    if (V.ctlOf(id, 'dr') & PARTS_MASK & ~(1 << i)) entries.push({ id: 'door.shut_all', label: 'vehicle.shut_all', run: () => this.shutAll(id) });
    return { title: 'vehicle.doors', entries, foot: { id, part: i } };
  }
  // (the menu from outside stays open while the player stands near it, on foot)
  footOk(f) { const V = this.V, p = this.game.player, P = V.poseOf(f.id), k = V.find(f.id)?.rec.k; if (!p || !P || V.seat) return false; const [u, v] = this.toLocal(P, k, p.x, p.y), S = specOf(k); return Math.max(0, Math.abs(u) - S.foot[0]) < REACH + 1 && Math.max(0, Math.abs(v) - S.foot[1]) < REACH + 1; }
  // Seated: «Doors» in the vehicle's menu: my door, lock, unlock, all shut
  seatPage(ctx) {
    const V = this.V, id = ctx.id, k = ctx.rec?.k, mine = seatDoor(k, ctx.seat, specOf(k).seats[ctx.seat]?.[0] >= 0 ? 1 : -1);
    const entries = [{ id: 'doors.back', label: 'vehicle.back', run: () => this.game.carMenu?.show() }];
    entries.push({ id: 'doors.mine', label: () => t(this.isOpen(id, mine) ? 'vehicle.shut_part' : 'vehicle.open_part', { part: this.partName(mine) }), run: () => this.toggle(id, mine) });
    if (this.lockable(id)) entries.push({ id: 'doors.lock', label: () => t(V.ctlOf(id, 'lk') ? 'vehicle.unlock' : 'vehicle.lock'), run: () => this.lock(id, !V.ctlOf(id, 'lk')) });
    if (V.ctlOf(id, 'dr') & PARTS_MASK) entries.push({ id: 'doors.shut_all', label: 'vehicle.shut_all', run: () => this.shutAll(id) });
    return { title: 'vehicle.doors', entries };
  }
}

// «Doors» in the vehicle's menu, once (the game's vehicles: the last made)
let ON = null;
function menusOnce(cd) {
  ON = cd;
  if (menusOnce.done) return;
  menusOnce.done = true;
  registerVehicleMenu({ id: 'doors', label: 'vehicle.doors', show: c => c.seat >= 0, run: c => ON?.game.carMenu?.show(ON.seatPage(c)) });
}
