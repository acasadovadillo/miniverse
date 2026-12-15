// The mechanic's workshop (ROADMAP FASE 6 «Taller mecánico»; ?averias=0, opciones.js: none, the hammer at the bonnet as before).
// The parts' faults are carparts.js's (the engine's wear, flat tyres, broken lamps); here they are mended:
//   - By hand: a spare part in hand (a spare tyre, a lamp unit, a set of engine parts: sold by Bruno at the smithy, or made at an
//     anvil) and E at the vehicle's bonnet, or the spare tyre at the flat wheel itself (nobody in it), with the spanners (wrench)
//     in the bag. A tyre and a lamp are changed
//     anywhere (at the roadside, as anybody does); the engine only overhauled at a workshop: the vehicle on a lift (car_lift,
//     within LIFT_NEAR of its middle) with a tool bench (tool_bench) within BENCH_NEAR of the lift. The part is used up.
//   - By the mechanic: E at the tool bench with a vehicle on the lift beside it: Bruno, the smith (the village's mechanic too),
//     mends all of it, parts, bodywork and dents, for his price (carparts.js mechanicPrice), paid from the player's own money.
//   - The bodywork (dm, dn) is still the hammer's at the bonnet (vehicles.js repair), as before.
//   - Tuning (carparts.js TUNE, PAINTS): with nothing left to mend, E at the bench offers the vehicle on the lift a tuned engine,
//     all-terrain tyres, stiffer springs (each once) or another colour, for materials (the chests and the boot near count, as in B)
//     and Bruno's coins. A guest asks with the claim vehicle_tune; kept in the vehicle's record (tu, pc), so everybody has it.
// The lift and the bench are built with B › Outside at an anvil (buildables.js, recipes.js; models: three/garage3d.js), as any
// furniture, so every workshop in the world is one a player built. Whoever runs the world mends the record (alone, the host,
// the world server); a guest asks with a claim (vehicle_part, vehicle_mechanic), checked there from the vehicle's place, and is
// paid back (the part) or pays (the mechanic) when the answer comes. Nothing of the player's save changes but the part and coins.
// Also, the smoke of a worn engine (carparts.js smokes) for three/fx.js: smoke(), cheap with no vehicle near (its list reused).
import { t } from './i18n.js';
import { Audio } from './audio.js';
import { CLAIMS } from './claims.js';
import { matText } from './build.js';
import { specOf } from './drive.js';
import { pointOf } from './vehicles.js';
import { VEHICLES, validVehicleId } from './world/vehiclerec.js';
import { nearX, dxOf } from './world/planet.js';
import { hud } from './ui/hud.js';
import { PARTS_ON, ITEM_PART, PART_ITEM, needsFix, flatAt, fixPart, fixAll, mechanicPrice, smokes, TUNE, TUNES, tuned, fitTune, PAINTS, PAINT_JOB } from './carparts.js';

export const LIFT_ID = 'car_lift', BENCH_ID = 'tool_bench', WRENCH = 'wrench';
const LIFT_NEAR = 2.2;     // m from the lift's middle to the vehicle's: on it
const BENCH_NEAR = 8;      // m from the bench to the lift: one workshop
const FIT_S = 1.2;         // s a part takes to fit (the use key does nothing else meanwhile)
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const recIn = (d, id) => (validVehicleId(id) && isMap(d?.[VEHICLES]) && Object.prototype.hasOwnProperty.call(d[VEHICLES], id) ? d[VEHICLES][id] : null);

// A lift with a tool bench near it, under a vehicle standing at (x, y): the lift (null: none)
export function workshopAt(w, x, y) {
  if (!w?.placedNear || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  for (const L of w.placedNear(x, y, LIFT_NEAR + 1)) {
    if (L.placed !== LIFT_ID || w.placedDist(L, x, y) >= LIFT_NEAR) continue;
    if (w.placedNear(L.x, L.y, BENCH_NEAR).some(o => o.placed === BENCH_ID)) return L;
  }
  return null;
}

// (whoever decides: a guest's part fitted, the engine only at a workshop; the mechanic's job, only at one)
CLAIMS.vehicle_part = (g, c, d, k, extra) => {
  const r = recIn(d, c.id), part = String(c.part);
  if (!r || !PART_ITEM[part] || (part === 'engine' && !workshopAt(g.world, r.x, r.y))) return false;
  const ok = fixPart(r, part, c.wheel);   // (wheel: the tyre's, 0-3; none from an older game: the first flat one)
  if (ok) g.vehicles?.touched();
  return ok;
};
CLAIMS.vehicle_mechanic = (g, c, d, k, extra) => {
  const r = recIn(d, c.id);
  if (!r || !workshopAt(g.world, r.x, r.y)) return false;
  extra.n = mechanicPrice(r);
  const ok = fixAll(r);
  if (ok) g.vehicles?.touched();
  return ok;
};

CLAIMS.vehicle_tune = (g, c, d, k, extra) => {
  const r = recIn(d, c.id);
  if (!r || !workshopAt(g.world, r.x, r.y) || (g.vehicles && !g.vehicles.ours(r.o, c.by))) return false;
  const ok = fitTune(r, String(c.what), c.v | 0);
  if (ok) g.vehicles?.touched();
  return ok;
};

export class Workshop {
  constructor(game) {
    this.game = game;
    this.off = !PARTS_ON;
    this.puffs = [];   // (smoke(): the bonnets smoking this frame, scene coordinates; reused)
    this.pool = [];
  }
  pays() { return !this.game.admin; }
  // Why this player cannot fit that part to the vehicle e ({ id, rec }; a tyre: to that wheel) now ('' if they can)
  cantFit(e, part, wheel = null) {
    const g = this.game, V = g.vehicles, p = g.player;
    if (V.off) return t('vehicle.off');
    if (!p || V.seat || g.gamemode === 'spectator' || g.scene !== g.world || p.mount || p.boat || p.aboard || p.swim || p.down) return t('vehicle.cant');
    if (e.rec.by || V.occupants(e.id)[0]) return t('vehicle.in_use');
    if (V.waits === e.id) return t('vehicle.cant');
    if (!needsFix(e.rec, part)) return t('parts.fine.' + part);
    if (wheel !== null && !flatAt(e.rec, wheel)) return t('parts.fine.wheel');
    if (this.pays() && !(g.inv?.count(WRENCH) > 0)) return t('parts.need_wrench');
    if (part === 'engine' && !workshopAt(g.world, e.rec.x, e.rec.y)) return t('parts.need_workshop');
    if (g.carry?.handsBusy?.()) return t('build.why.hands');
    return '';
  }
  // E at a vehicle's bonnet with a spare part in hand (vehicles.js frontAction; null with a tyre), or at one of its wheels with
  // a spare tyre (wheel 0-3: vehicles.js wheelAction)
  partAction(id, wheel = null) {
    const g = this.game, V = g.vehicles, e = V.find(id), part = ITEM_PART[g.inv?.held?.id];
    if (this.off || !e || !part || (part === 'tyre') !== (wheel !== null)) return null;
    const why = this.cantFit(e, part, wheel);
    return { text: why || t('parts.fit.' + part, { name: V.name(e.rec.k) }), run: () => this.fit(id, wheel) };
  }
  fit(id, wheel = null) {
    const g = this.game, V = g.vehicles, G = g.gather, e = V.find(id), held = g.inv?.held?.id, part = ITEM_PART[held];
    if (!e || !part || (wheel !== null && part !== 'tyre')) return false;
    const why = this.cantFit(e, part, wheel);
    if (why) { V.say(why); return false; }
    if (G && G.cooldown > 0) return false;
    const cost = [[held, 1]], pays = this.pays(), name = V.name(e.rec.k);
    if (pays && !g.build.spend(cost)) { V.say(t('build.why.lack', { what: matText(cost) })); return false; }
    if (G) G.cooldown = FIT_S;
    const p = g.player, P = V.shown.get(id) || V.parkedPose(id, e.rec), s = wheel === null ? V.spot(P, e.rec.k, 'fix') : V.wheelSpot(P, e.rec.k, wheel), dx = dxOf(s.x, p.x), dy = s.y - p.y, d = Math.hypot(dx, dy);
    if (d > 0.3) p.face = { x: dx / d, y: dy / d };
    Audio.hammer?.();
    const done = () => g.gather?.float(t('parts.fitted.' + part, { name }), '#c8f0b0');
    return V.service(id, e, 'vehicle_part', wheel === null ? { part } : { part, wheel }, r => fixPart(r, part, wheel), done, () => pays && g.build.giveBack(cost));
  }
  // The vehicle on a lift of this bench's workshop ({ id, key, rec }; null: none)
  carOnLift(o) {
    const g = this.game, w = g.world, V = g.vehicles;
    if (!V || V.off || !w?.placedNear) return null;
    for (const L of w.placedNear(o.x, o.y, BENCH_NEAR)) {
      if (L.placed !== LIFT_ID) continue;
      for (const e of V.list) if (Math.abs(dxOf(e.rec.x, L.x)) < LIFT_NEAR + 2 && Math.abs(e.rec.y - L.y) < LIFT_NEAR + 2 && w.placedDist(L, e.rec.x, e.rec.y) < LIFT_NEAR) return e;
    }
    return null;
  }
  // E at a tool bench (game.js): the mechanic for the vehicle on the lift
  benchAction(o, pick) {
    const g = this.game, V = g.vehicles, car = this.off ? null : this.carOnLift(o);
    if (!car) return { text: t('parts.bench_idle'), run: () => Audio.blip?.(), alt: pick };
    const price = mechanicPrice(car.rec), name = V.name(car.rec.k);
    if (!price) {
      const no = this.cantTune(car);
      return { text: no || t('parts.tune', { name }), run: () => (no ? V.say(no) : this.askTune(car.id)), alt: pick };
    }
    const why = car.rec.by || V.occupants(car.id)[0] ? t('vehicle.in_use') : V.waits === car.id ? t('vehicle.cant')
      : this.pays() && (g.money || 0) < price ? t('parts.mechanic_poor', { n: price }) : '';
    return { text: why || t(this.pays() ? 'parts.mechanic' : 'parts.mechanic_free', { name, n: price }), run: () => (why ? V.say(why) : this.mechanic(car.id)), alt: pick };
  }
  // Why the vehicle on the lift cannot be tuned now ('' if it can)
  cantTune(e) {
    const V = this.game.vehicles;
    return e.rec.by || V.occupants(e.id)[0] ? t('vehicle.in_use') : V.waits === e.id ? t('vehicle.cant') : !V.ours(e.rec.o) ? t('parts.tune_not_yours') : '';
  }
  // The dialog: what can still be fitted, or another colour (then which)
  async askTune(id) {
    const g = this.game, V = g.vehicles, e = V.find(id);
    if (!e || g.busy) return false;
    const name = V.name(e.rec.k), price = J => (this.pays() ? ` · ${matText(J.cost)} · ${t('parts.tune_coins', { n: J.coins })}` : '');
    const left = TUNES.filter(w => !tuned(e.rec, w)), has = TUNES.filter(w => tuned(e.rec, w)).map(w => t('parts.tuned.' + w));
    let what, v = 0;
    g.busy = true;
    try {
      const i = await hud.ask(t('item.tool_bench'), has.length ? t('parts.tune_q_has', { name, list: has.join(', ') }) : t('parts.tune_q', { name }), [...left.map(w => t('parts.tune.' + w) + price(TUNE[w])), t('parts.tune.paint') + price(PAINT_JOB), t('common.cancel')]);
      what = left[i] || (i === left.length ? 'paint' : null);
      if (what === 'paint') {
        const others = PAINTS.map((_, k) => k).filter(k => k !== (e.rec.pc || 0)), j = await hud.ask(t('item.tool_bench'), t('parts.paint_q', { name }), [...others.map(k => t('parts.paint.' + PAINTS[k][0])), t('common.cancel')]);
        if (j >= 0 && j < others.length) v = others[j]; else what = null;
      }
    } finally { g.busy = false; }
    return what ? this.tune(id, what, v) : false;
  }
  // One of them fitted (what: TUNE's, or 'paint' with v, its place in PAINTS): the materials at once, given back if it is refused;
  // the coins when it is done
  tune(id, what, v = 0) {
    const g = this.game, V = g.vehicles, e = V.find(id), J = what === 'paint' ? PAINT_JOB : TUNE[what], pays = this.pays();
    if (this.off || !e || !J) return false;
    const why = this.cantTune(e) || (!workshopAt(g.world, e.rec.x, e.rec.y) ? t('parts.need_lift') : !fitTune({ ...e.rec }, what, v) ? t('vehicle.cant') : pays && (g.money || 0) < J.coins ? t('parts.mechanic_poor', { n: J.coins }) : '');
    if (why) { V.say(why); Audio.error?.(); return false; }
    if (pays && !g.build.spend(J.cost)) { V.say(t('build.why.lack', { what: matText(J.cost) })); Audio.error?.(); return false; }
    const done = () => {
      const paid = pays ? Math.min(J.coins, g.money || 0) : 0;
      if (paid) g.addMoney(-paid);
      Audio.hammer?.(); g.gather?.float(what === 'paint' ? t('parts.painted', { name: V.name(e.rec.k) }) : t('parts.tuned_now', { name: V.name(e.rec.k), what: t('parts.tuned.' + what) }), '#c8f0b0');
      g.onSave?.();
    };
    return V.service(id, e, 'vehicle_tune', { what, v }, r => fitTune(r, what, v), done, () => pays && g.build.giveBack(J.cost));
  }
  // Bruno's whole job, paid when it is done (a guest: when the answer comes, at the price the host worked out)
  mechanic(id) {
    const g = this.game, V = g.vehicles, e = V.find(id);
    if (!e) return false;
    const price = mechanicPrice(e.rec), name = V.name(e.rec.k), pays = this.pays();
    if (pays && (g.money || 0) < price) { V.say(t('parts.mechanic_poor', { n: price })); return false; }
    const done = () => {
      const paid = pays ? Math.min(price, g.money || 0) : 0;
      if (paid) g.addMoney(-paid);
      Audio.hammer?.(); g.gather?.float(t('parts.mechanic_done', { name, n: paid }), '#c8f0b0');
      g.onSave?.();
    };
    return V.service(id, e, 'vehicle_mechanic', {}, r => fixAll(r), done, () => {});
  }
  // The bonnets of the vehicles drawn near with a worn engine running: [[x, y, z], …] in the scene's coordinates (three/fx.js)
  smoke() {
    const out = this.puffs;
    out.length = 0;
    const g = this.game, V = g.vehicles, p = g.player;
    if (this.off || !V || V.off || !p || !V.list.length) return out;
    for (const e of V.list) {
      const P = V.shown.get(e.id);
      if (!P) continue;
      const D = V.ownDrive?.(e.id), R = V.remote.get(e.id);
      const pe = D?.ok ? D.pe : e.rec.pe || 0, on = D?.ok ? D.running && D.rpm > 0 : !!e.rec.en || !!(R && g.time - R.at < 2.5 && R.rpm !== 0);
      if (!on || !smokes(pe)) continue;
      const S = specOf(e.rec.k), [x, y, h] = pointOf(P, 0, (S.height || 1.6) * 0.72, S.foot[2] + S.foot[1] * 0.7), q = this.pool[out.length] ||= [0, 0, 0];
      q[0] = nearX(x, p.x); q[1] = h; q[2] = y;
      out.push(q);
    }
    return out;
  }
}
