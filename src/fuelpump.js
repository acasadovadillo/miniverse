// The petrol station (ROADMAP Phase 6 «Gasolineras», first step): the fuel pump. The village has one from day one (a fixed
// piece by a lane, beside the bay where its 4x4 parks, clear of the sited buildings: world/village.js PUMP), and anyone may
// build more (B › Outside, at an anvil: buildables.js). Its model and its price panel: three/pump3d.js.
//   - E at a pump with a vehicle's filler cap within HOSE m of it (nobody in the vehicle): a small dialog with the litres (to
//     full first, or what one can pay; then 20 l and 10 l) and their price. The pump then runs at FLOW (0.5 s every 5 l, as
//     T8's can) with the watering can's gesture, the fuel needle and the % rising (shown(): three/carlights3d.js, the hint);
//     E again, walking away or running out of coins stops it, and only what went in is paid.
//   - With empty cans in the bag and no vehicle there, it fills them instead (10 l each, of diesel: the can is a can of
//     diesel), each can paid when full; also when the vehicle at the pump cannot be filled (full, or somebody in it). A can
//     still goes into any vehicle (vehicles.js refuel), the petrol one too: a hatch run dry far from a pump is never stranded.
//   - Each kind burns its own fuel (drive.js SPEC fuel: the 4x4 diesel, the supermini petrol), at a price a litre in cents
//     (prices.js FUEL_LITRE); the total is turned into whole coins once (prices.js coins: the game's money has no cents yet).
//     Paid from the player's own money (it is theirs, not the world's); an op in creative pays nothing, as for the cans.
//   - The fuel goes into the world's record as any refuelling: whoever runs the world writes it (alone, the host, the world
//     server); a guest asks with the claim vehicle_pump, which is only granted with a pump within reach of the vehicle there,
//     and pays when the answer comes for what went in (less if another filled it meanwhile, nothing if refused or never answered).
//   - What is paid goes to nobody for now (no owner's till: the village pump is nobody's, and a player's pump sells at the
//     same price to everybody, its builder too).
//   - The petrol station (?gasolinera, opciones.js; ROADMAP Phase 6): the same pump under a steel canopy (STATION_ID, its model
//     three/pump3d.js fuelStation), built with B › Outside at an anvil; the village's pump is one. Both are pumps here alike.
//     The stations and pumps a player builds are written in their own save (owned: their tiles, at most OWN_MAX); each day that
//     passes, the neighbours' vehicles fill up at each one still standing there and its owner gets the margin on what they
//     bought (SALES: a few dozen litres; a bare pump, half): a small income, no record in the world, so a guest keeps it in
//     their save and the host's world is untouched. Taken up, its tile leaves the list (lifted), and put down somewhere else the
//     new one goes in (placed): moved as often as one likes it still earns, and takes one place in the list. Whose each is is
//     also written in the world (the chunk's OWNER['x,y'] = the player's id; an older game ignores it), so one moved by another
//     player is still its owner's: the mark goes with it and the owner's game finds it where it stands now (findOwned).
// Costs nothing while nobody pumps (update returns at once, but for one look at whose each is); nothing is drawn but the pumps themselves.
import { t, fmt } from './i18n.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { FUEL_CAN_CL } from './items.js';
import { CLAIMS } from './claims.js';
import { fuelUp } from './vehicles.js';
import { specOf, fuelOf } from './drive.js';
import { VEHICLES, validVehicleId } from './world/vehiclerec.js';
import { CHUNK } from './world/gen.js';
import { Profile } from './accounts.js';
import { FUEL_LITRE, fuelCents, coins } from './prices.js';
import { dxOf } from './world/planet.js';
import { GESTURE_DUR } from './gestures.js';
import { apagada } from './opciones.js';
import { ihash } from './util.js';

export const PUMP_ID = 'fuel_pump', STATION_ID = 'fuel_station';
export const isPump = id => id === PUMP_ID || id === STATION_ID;
const STATIONS_ON = !apagada('gasolinera');   // (?gasolinera=0: no station built, no village canopy, no neighbours' sales)
export const OWNER = 'pumpOwn';   // (the chunk's field: whose each built pump is)
const OWN_MAX = 8;               // the most pumps and stations of one's own that sell to the neighbours
const SALES = { min: 20, max: 60, margin: 0.12, pump: 0.5 };   // litres the neighbours buy a day at one; the owner's share of the price; a bare pump's part
const HOSE = 4;                  // m from the pump's middle to a vehicle's filler cap
const FLOW = 1000;               // cl a second: 5 l every 0.5 s
const MOVE = 0.6;                // m: walking farther from where the pumping began stops it
const LESS = [2000, 1000];       // cl offered below a full tank (20 l, 10 l)
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const litres = cl => fmt.num(Math.round(cl / 10) / 10, { maximumFractionDigits: 1 });
export const litrePrice = fuel => fmt.num((FUEL_LITRE[fuel] ?? FUEL_LITRE.diesel) / 100, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// What cl of a fuel cost in coins (the cents rounded once)
export const fuelCoins = (fuel, cl) => coins(fuelCents(fuel, cl));
// The most cl (up to room) whose price is within money coins
export function affordable(fuel, room, money) {
  const price = FUEL_LITRE[fuel] ?? FUEL_LITRE.diesel;
  let cl = Math.max(0, Math.min(room, Math.floor(Math.max(0, money) * 10000 / price)));
  while (cl < room && fuelCoins(fuel, cl + 1) <= money) cl++;
  while (cl > 0 && fuelCoins(fuel, cl) > money) cl--;
  return cl;
}
// The pump within reach of a vehicle's filler cap (its pose P, its kind k), or null
export function pumpNear(world, V, P, k) {
  const s = V.spot(P, k, 'fuel');
  return world?.placedNear?.(s.x, s.y, HOSE + 0.5).find(o => isPump(o.placed) && !o.unknown && Math.hypot(dxOf(o.x, s.x), o.y - s.y) <= HOSE) || null;
}
// A guest's pumped fuel (barrow.js resolve, in whoever decides): only with nobody at its wheel and a pump within reach where it
// stands; what went in comes back in got
CLAIMS.vehicle_pump = (g, c, d, k, extra) => {
  const V = g.vehicles, r = validVehicleId(c.id) && isMap(d?.[VEHICLES]) && Object.prototype.hasOwnProperty.call(d[VEHICLES], c.id) ? d[VEHICLES][c.id] : null;
  if (!isMap(r) || r.by || !V || !pumpNear(g.world, V, V.parkedPose(c.id, r), r.k)) return false;
  const T = specOf(r.k).tank, f0 = Number.isFinite(r.f) ? r.f : T;
  if (!fuelUp(r, c.cl, T)) return false;
  extra.f = r.f; extra.got = r.f - f0; V.touched();
  return true;
};

export class FuelPump {
  constructor(game) {
    this.game = game;
    this.run = null;   // the pumping now: { kind: 'car' | 'can', id, fuel, want, got, f0, x, y, gest, cans }
    this.wait = null;  // (a guest) what it pumped into a vehicle, shown until the word comes: { id, f, owe (its coins, paid then) }
    this.owned = [];   // the tiles ('x,y') of the pumps and stations this player built in the world (save.fuelOwned)
  }
  // Whose the pump on a tile is: a player's id, or null (not said: from an older game, or nobody's)
  ownerOf(tile) {
    const v = this.game.world?.delta(Math.floor(tile[0] / CHUNK), Math.floor(tile[1] / CHUNK))?.[OWNER]?.[`${tile[0]},${tile[1]}`];
    return typeof v === 'string' && v ? v : this.owned.includes(`${tile[0]},${tile[1]}`) ? Profile.id || null : null;
  }
  mark(tile, id) {
    const W = this.game.world, cx = Math.floor(tile[0] / CHUNK), cy = Math.floor(tile[1] / CHUNK), k = `${tile[0]},${tile[1]}`;
    if (!id || !W?.delta || W.delta(cx, cy)?.[OWNER]?.[k] === id) return;
    const d = W.delta(cx, cy, true);
    (isMap(d[OWNER]) ? d[OWNER] : (d[OWNER] = {}))[k] = id;
    W.note(cx, cy);
  }
  // Ours in the world: the ones in our list that stand and say nothing (an older game's) are marked, those another player moved
  // go in the list where they are now, and a tile where somebody else's stands leaves it
  findOwned() {
    const W = this.game.world, me = Profile.id;
    if (!STATIONS_ON || !me || !W?.deltas || !W.placedObjectAt) return;
    for (const k of this.owned) {
      if (!this.standing(k)) continue;
      const tile = k.split(',').map(Number), who = this.ownerOf(tile);
      if (who && who !== me) this.owned = this.owned.filter(q => q !== k); else this.mark(tile, me);
    }
    const found = [];
    for (const d of W.deltas.values()) if (isMap(d?.[OWNER])) for (const k in d[OWNER]) if (d[OWNER][k] === me && !this.owned.includes(k) && /^-?\d+,-?\d+$/.test(k)) found.push(k);
    for (const k of found) if (this.standing(k)) this.placed(k.split(',').map(Number));
  }
  // One of ours, just built (gather.js place, in the world). owner: whose it was, if it was being moved: another player's stays theirs
  placed(tile, owner = null) {
    if (!STATIONS_ON || !Array.isArray(tile)) return;
    const k = `${tile[0]},${tile[1]}`;
    this.mark(tile, owner || Profile.id);
    if (owner && owner !== Profile.id) { this.lifted(tile); return; }
    if (this.owned.includes(k)) return;
    const own = [...this.owned, k];
    // (over the most: first out, a tile with no pump on it any more, as the ones moved in older saves left behind; else the oldest)
    if (own.length > OWN_MAX) own.splice(Math.max(0, this.owned.findIndex(q => !this.standing(q))), 1);
    this.owned = own;
  }
  // One taken up, to move it or for good (game.js pickUp): its old tile earns no more
  lifted(tile) {
    const k = `${tile[0]},${tile[1]}`;
    if (this.owned.includes(k)) this.owned = this.owned.filter(q => q !== k);
  }
  // The pump or station a player built standing on a tile ('x,y'), or null
  standing(k) {
    const [tx, ty] = k.split(',').map(Number), o = this.game.world?.placedObjectAt?.(tx, ty);
    return o && !o.fixed && !o.unknown && isPump(o.placed) ? o : null;
  }
  // A day passed (time.js): the neighbours filled up at each of ours still standing, and its owner got the margin
  onDay(day) {
    const g = this.game, W = g.world;
    if (!STATIONS_ON || !W?.placedObjectAt) return;
    this.findOwned();
    if (!this.owned.length) return;
    let cents = 0, l = 0;
    for (const k of this.owned) {
      const [tx, ty] = k.split(',').map(Number), o = this.standing(k);
      if (!o) continue;
      const fuel = ihash(tx, ty, day) < 0.6 ? 'diesel' : 'petrol', part = o.placed === STATION_ID ? 1 : SALES.pump;
      const cl = Math.round((SALES.min + ihash(ty, tx, day) * (SALES.max - SALES.min)) * part) * 100;
      l += cl / 100; cents += fuelCents(fuel, cl) * SALES.margin;
    }
    const n = Math.round(cents / 100);
    if (!n) return;
    g.addMoney(n);
    g.gather?.float(t('pump.sold', { l: fmt.num(l), n }), '#c8f0b0');
  }
  save(out) { if (this.owned.length) out.fuelOwned = [...this.owned]; }
  pays() { return !this.game.admin; }
  // The coins one may pump for: one's money less what a guest's pumping still waiting for its answer will cost
  purse() { return Math.max(0, this.game.money - (this.wait?.owe || 0)); }
  // The vehicle whose filler cap is nearest the pump o, within HOSE: { id, rec, P } or null
  carAt(o) {
    const V = this.game.vehicles;
    if (!V || V.off) return null;
    let best = null, bd = HOSE;
    for (const { id, rec } of V.list) {
      if (Math.abs(rec.y - o.y) > HOSE + 4 || Math.abs(dxOf(rec.x, o.x)) > HOSE + 4) continue;
      const P = V.shown.get(id) || V.parkedPose(id, rec), s = V.spot(P, rec.k, 'fuel'), d = Math.hypot(dxOf(s.x, o.x), s.y - o.y);
      if (d < bd) { bd = d; best = { id, rec, P }; }
    }
    return best;
  }
  // E at a pump (game.js placedAction); pick: taking it down, in build mode (a player's own)
  action(o, pick) {
    const g = this.game;
    if (this.run) return { text: t('pump.stop'), run: () => this.stop(), alt: pick };
    const car = this.carAt(o), empties = g.inv?.count('fuel_can_empty') || 0;
    // (a vehicle there that cannot be filled, full or somebody in it, gives way to the cans: the village's 4x4 parks by its pump full)
    const why = car ? g.vehicles.cantService(car.id, 'fuel') : '';
    if (car && !(why && empties)) {
      const V = g.vehicles, S = specOf(car.rec.k), pct = Math.round(100 * (car.rec.f ?? S.tank) / S.tank);
      return { text: why || t('pump.fill', { name: V.name(car.rec.k), pct }), run: () => (why ? V.say(why) : this.askCar(o, car.id)), alt: pick };
    }
    if (empties) return { text: t('pump.fill_cans', { n: empties }), run: () => this.askCans(o), alt: pick };
    return { text: t('pump.nothing'), run: () => Audio.blip(), alt: pick };
  }
  // The dialog for a vehicle: to full (or what one can pay), 20 l, 10 l, nothing; then the pumping
  async askCar(o, id) {
    const g = this.game, V = g.vehicles, e = V.find(id);
    if (!e || this.run || this.wait || g.busy) return false;
    const S = specOf(e.rec.k), fuel = fuelOf(e.rec.k), f = e.rec.f ?? S.tank, room = Math.max(0, S.tank - f), can = this.pays() ? affordable(fuel, room, this.purse()) : room;
    if (can < 100) { V.say(t('pump.poor', { price: litrePrice(fuel) })); return false; }
    const opts = [can], labels = [t(can >= room ? 'pump.opt.full' : 'pump.opt.most', { l: litres(can), n: this.price(fuel, can) })];
    for (const cl of LESS) if (cl < can - 50) { opts.push(cl); labels.push(t('pump.opt.litres', { l: litres(cl), n: this.price(fuel, cl) })); }
    labels.push(t('common.cancel'));
    const q = t('pump.q', { name: V.name(e.rec.k), fuel: t(`pump.fuel.${fuel}`), price: litrePrice(fuel), pct: Math.round(100 * f / S.tank) });
    g.busy = true;
    let pick;
    try { pick = await hud.ask(t('item.fuel_pump'), q, labels); } finally { g.busy = false; }
    if (!(pick < opts.length)) return false;
    return this.start({ kind: 'car', id, fuel, want: opts[pick], f0: f }, o);
  }
  // The dialog for the empty cans: all of them (or as many as one can pay), one, nothing
  async askCans(o) {
    const g = this.game, fuel = 'diesel', have = g.inv?.count('fuel_can_empty') || 0;
    if (!have || this.run || this.wait || g.busy) return false;
    const most = this.pays() ? Math.floor(affordable(fuel, have * FUEL_CAN_CL, this.purse()) / FUEL_CAN_CL) : have;
    if (!most) { g.vehicles?.say(t('pump.poor', { price: litrePrice(fuel) })); return false; }
    const opts = [most], labels = [t('pump.opt.cans', { n: most, l: litres(most * FUEL_CAN_CL), c: this.price(fuel, most * FUEL_CAN_CL) })];
    if (most > 1) { opts.push(1); labels.push(t('pump.opt.cans', { n: 1, l: litres(FUEL_CAN_CL), c: this.price(fuel, FUEL_CAN_CL) })); }
    labels.push(t('common.cancel'));
    g.busy = true;
    let pick;
    try { pick = await hud.ask(t('item.fuel_pump'), t('pump.q_cans', { fuel: t(`pump.fuel.${fuel}`), price: litrePrice(fuel), n: have }), labels); } finally { g.busy = false; }
    if (!(pick < opts.length)) return false;
    return this.start({ kind: 'can', id: null, fuel, want: opts[pick] * FUEL_CAN_CL, cans: opts[pick] }, o);
  }
  price(fuel, cl) { return this.pays() ? fuelCoins(fuel, cl) : 0; }
  // The pumping begins: facing the vehicle's filler (or the pump, for a can)
  start(run, o) {
    const g = this.game, p = g.player;
    if (!p || this.run) return false;
    const e = run.kind === 'car' ? g.vehicles.find(run.id) : null;
    const s = e ? g.vehicles.spot(g.vehicles.shown.get(run.id) || g.vehicles.parkedPose(run.id, e.rec), e.rec.k, 'fuel') : o, dx = dxOf(s.x, p.x), dy = s.y - p.y, d = Math.hypot(dx, dy);
    if (d > 0.3) p.face = { x: dx / d, y: dy / d };
    this.run = { ...run, got: 0, x: p.x, y: p.y, gest: 0, at: g.time };
    Audio.place?.();
    return true;
  }
  // The fuel this player sees in a vehicle now: while pumping into it, what has gone in so far (else null: its record's)
  shown(id) {
    const R = this.run;
    if (R && R.kind === 'car' && R.id === id) return Math.min(specOf(this.game.vehicles.find(id)?.rec.k).tank, R.f0 + R.got);
    return this.wait?.id === id ? this.wait.f : null;
  }
  update(dt) {
    if (this.findIn > 0 && (this.findIn -= dt) <= 0) this.findOwned();   // (once, with the world in: each new day too)
    const R = this.run;
    if (!R) return;
    const g = this.game, p = g.player, V = g.vehicles, G = g.gather;
    // (stopped by walking away, leaving the world, the vehicle taken or moved, the cans gone, or the coins run out)
    if (!p || g.scene !== g.world || Math.hypot(dxOf(p.x, R.x), p.y - R.y) > MOVE || p.mount || p.boat || p.swim || p.down || V?.seat) { this.stop(); return; }
    if (R.kind === 'car' && (!V.find(R.id) || V.find(R.id).rec.by || V.occupants(R.id).some(Boolean))) { this.stop(); return; }
    if (R.kind === 'can' && (g.inv?.count('fuel_can_empty') || 0) < R.cans) { this.stop(); return; }
    let got = Math.min(R.want, R.got + FLOW * dt);
    if (this.pays() && fuelCoins(R.fuel, got) > this.purse()) { got = affordable(R.fuel, R.want, this.purse()); R.got = got; this.stop(); return; }
    R.got = got;
    if (g.time >= R.gest && G) { G.cooldown = GESTURE_DUR.regar; G.swing = 0.25; G.swingItem = null; G.swingKind = 'regar'; G.swingDur = GESTURE_DUR.regar; R.gest = g.time + GESTURE_DUR.regar; }
    if (R.got >= R.want) this.stop();
  }
  hint() {
    const R = this.run;
    if (!R) return '';
    const stop = { key: '', key2: 'E', text2: t('pump.stop') };
    if (R.kind === 'can') return { text: t('pump.running_cans', { l: litres(R.got), want: litres(R.want), n: this.price(R.fuel, Math.floor(R.got / FUEL_CAN_CL) * FUEL_CAN_CL) }), ...stop };
    const T = specOf(this.game.vehicles.find(R.id)?.rec.k).tank;
    return { text: t('pump.running', { l: litres(R.got), pct: Math.round(100 * Math.min(T, R.f0 + R.got) / T), n: this.price(R.fuel, R.got) }), ...stop };
  }
  // The pumping ends (done, or stopped): what went in is paid and written
  stop() {
    const R = this.run;
    this.run = null;
    if (!R) return false;
    const g = this.game;
    if (R.kind === 'can') {
      const n = Math.min(R.cans, Math.floor(R.got / FUEL_CAN_CL + 1e-6)), paid = this.price(R.fuel, n * FUEL_CAN_CL);
      if (!n || !g.build.spend([['fuel_can_empty', n]])) return false;
      g.addMoney(-paid); g.build.giveBack([['fuel_can', n]]);
      Audio.plop?.(); g.gather?.float(t('pump.cans_done', { n, c: paid }), '#c8f0b0');
      g.onSave?.();
      return true;
    }
    const cl = Math.round(R.got);
    if (cl < 1) return false;
    return this.commit(R, cl);
  }
  // The fuel into the record (whoever decides, here) or asked for (a guest: vehicle_pump), and what went in paid. A guest pays
  // when the answer comes, for what went in: a word lost (leaving, the host gone) costs nothing (Barrow.reset never answers)
  commit(R, cl) {
    const g = this.game, V = g.vehicles, e = V.find(R.id), S = specOf(e?.rec.k);
    const done = (f, got) => {
      const paid = Math.min(this.price(R.fuel, Math.max(0, got)), g.money);
      if (paid) g.addMoney(-paid);
      Audio.plop?.(); g.gather?.float(t('pump.done', { l: litres(got), fuel: Math.round(f / 100), tank: Math.round(S.tank / 100), n: paid }), '#c8f0b0');
      g.onSave?.();
    };
    const undo = () => { V.say(t('vehicle.missed')); };
    if (!e) { undo(); return false; }
    if (V.decides()) {
      const r = V.raw(R.id), next = r && JSON.parse(JSON.stringify(r)), f0 = Number.isFinite(next?.f) ? next.f : S.tank;
      if (!next || !fuelUp(next, cl, S.tank)) { undo(); return false; }
      V.write(R.id, next); V.dirty = true;
      done(next.f, next.f - f0);
      return true;
    }
    V.waits = R.id;
    const W = this.wait = { id: R.id, f: Math.min(S.tank, R.f0 + cl), owe: this.price(R.fuel, cl) };   // (meanwhile the needle stays where the pumping left it)
    g.barrow.claim('vehicle_pump', e.key, { id: R.id, cl }, v => {
      if (V.waits === R.id) V.waits = null;
      if (this.wait === W) this.wait = null;
      V.dirty = true;
      if (v?.ok && Number.isFinite(v.got)) done(v.f, v.got); else undo();
    });
    return true;
  }
  // A new game (another slot, joining or leaving a session): nothing of the last one's pumping is left
  reset(save) {
    this.run = null; this.wait = null; this.findIn = 20;
    const o = save?.fuelOwned;
    this.owned = Array.isArray(o) ? o.filter(k => typeof k === 'string' && /^-?\d+,-?\d+$/.test(k)).slice(-OWN_MAX) : [];
  }
  // Leaving the world (game.end, after the save): a pumping under way is dropped, nothing written and nothing paid
  onEnd() { this.run = null; this.wait = null; }
  onDeath() { if (this.run) this.stop(); }
}
