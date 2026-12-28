// The car dealer of Castello (city phase 5): new cars for coins, in the colour one likes, delivered in the street by its door; and one's
// own bought back. Its hall is one more of the city's great buildings (citygrand.js 'dealer', with four cars on show:
// three/showroom3d.js) and who attends in it gets here by cityhalls.js. A car bought is a vehicle of the world like any other
// (vehicles.js), its record's o who bought it and cc its colour. Whoever runs the world makes it, or takes it away (the claims
// 'car_buy' and 'car_sell'), so everybody sees the same; the coins are the buyer's own affair, once they are told it is done.
import { CLAIMS } from './claims.js';
import { specOf } from './drive.js';
import { removeVehicle, vehicleBoxOf, vehicleChunk } from './world/vehiclerec.js';
import { obb } from './world/fit.js';
import { dxOf } from './world/planet.js';
import { CITY } from './world/city.js';
import { KINDS } from './citylook.js';
import { at, doorSpan } from './cityrooms.js';
import { garageBy } from './citytrades.js';
import { Profile } from './accounts.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { blips } from './ui/blips.js';
import { t } from './i18n.js';

// What is sold: its price in cents, that of one like it in Spain in 2026 and its colours (indexes of carshapes.js COLOURS, each with its name: city.cars.colour.N)
export const CARS = {
  st_small: { price: 1990000, own: [0, 10, 6, 9, 3] }, hatch: { price: 2150000, own: [15, 0, 2, 10, 11] }, st_sedan: { price: 4900000, own: [0, 1, 3, 4, 5] },
  st_van: { price: 4250000, own: [0, 1, 9, 5] }, st_suv: { price: 5700000, own: [0, 3, 5, 11, 8] }, offroad: { price: 7400000, own: [16, 0, 7, 3, 8] },
  coupe: { price: 12200000, sport: true, own: [12, 3, 0, 15, 16, 2] }, supercar: { price: 31220000, sport: true, own: [13, 14, 12, 3, 0] },
};
const BACK = 0.6, WRECK = 0.7, LEAST = 30000;                   // how much of its price one gets back, how much less a wreck, and the least of all
const REACH = 45, WAIT = 8, PLACE = { x: CITY.x - 266, y: CITY.y + 121 };   // m from its door a car is bought back; s for the word of whoever runs the world; where it is, for whoever answers a claim
const me = () => Profile.id || 'me';

// What a car of yours is worth there (r: its record), or 0
export function worthOf(r) {
  const C = r && CARS[r.k];
  if (!C || !r.o || r.sc) return 0;
  return Math.max(LEAST, Math.round(C.price * BACK * (1 - WRECK * Math.min(1, (r.dm || 0) / 1000)) / 10000) * 10000);
}
const close = (x, y) => Math.hypot(dxOf(x, PLACE.x), y - PLACE.y) < REACH + 15 || garageBy(x, y, REACH + 15);   // (or by a garage of a town, which orders them too)
// Is anything kept in it (its boot, its glovebox, its bay)?
const loaded = (w, id, r) => Object.values(vehicleBoxOf(w, id, vehicleChunk(r.x, r.y)) || {}).some(v => Array.isArray(v) && v.some(q => q && typeof q === 'object'));

// (whoever runs the world) A new car for c.by, of c.kind and colour c.col, at (c.x, c.y) looking to c.a
CLAIMS.car_buy = (g, c, d, k, extra) => {
  const V = g.vehicles, C = CARS[c.kind];
  if (!V || V.off || !C || !C.own.includes(c.col) || ![c.x, c.y, c.a].every(Number.isFinite) || !close(c.x, c.y) || typeof c.by !== 'string') return false;
  if (V.list.some(v => Math.hypot(dxOf(v.rec.x, c.x), v.rec.y - c.y) < 2)) return false;
  const id = V.spawn(c.kind, c.x, c.y, c.a);
  if (!id) return false;
  V.write(id, { ...V.raw(id), f: specOf(c.kind).tank, o: c.by, cc: c.col + 1 });
  extra.id = id;
  return true;
};
// (the same) One's own car bought back: gone, if nobody is in it and nothing is left in it
CLAIMS.car_sell = (g, c, d, k, extra) => {
  const V = g.vehicles, e = V?.find(c.id), r = e && V.raw(c.id), n = worthOf(r);
  if (!n || V.off || !V.ours(r.o, c.by) || !close(r.x, r.y) || r.by || V.occupants(c.id).some(Boolean) || loaded(g.world, c.id, r)) return false;
  if (!removeVehicle(g.world, c.id, e.key)) return false;
  V.touched(); extra.n = n;
  return true;
};

export class CarDealer {
  constructor(game) { this.game = game; this.done = { buy: 0, sell: 0 }; }
  reset() { this.done.buy = this.done.sell = 0; }
  // Its hall, once its block of houses is here
  get hall() { const S = this.game.city?.shops; if (!S) return null; if (this.o && S.get(this.o.n) === this.o) return this.o; this.o = null; for (const o of S.values()) if (o.grand && KINDS[o.kind] === 'dealer') { this.o = o; break; } return this.o; }

  // ---------- at the desk ----------
  async desk(o, w) {
    const nil = t('npc.nilo.not_now');
    if (!this.game.vehicles || this.game.vehicles.off) { hud.toast(t('city.cars.none')); return; }
    const i = await hud.ask(w.name, t('city.cars.hello'), [t('city.cars.everyday'), t('city.cars.sports'), t('city.cars.sell'), nil]);
    if (i === 2) return this.sell(o, w);
    if (i !== 0 && i !== 1) return;
    const V = this.game.vehicles, L = Object.keys(CARS).filter(k => !!CARS[k].sport === (i === 1));
    const j = await hud.ask(w.name, t('city.cars.which', { n: this.game.money }), [...L.map(k => t('city.cars.one', { car: V.name(k), kind: t(`city.cars.kind.${k}`), price: CARS[k].price })), nil]);
    if (L[j]) await this.buy(o, L[j], w.name);
  }
  // One of them: its colour, and it is paid for and brought to the door
  async buy(o, kind, name) {
    const g = this.game, V = g.vehicles, C = CARS[kind], free = g.gamemode === 'creative' || g.admin, nil = t('npc.nilo.not_now');
    if (!C || !V || V.off) return;
    const T = free ? null : g.loans?.offerOf('car', C.price);
    if (!free && g.money < C.price && !T) { hud.toast([t('city.cars.poor', { car: V.name(kind), price: C.price, n: C.price - g.money }), g.loans?.tell('car', C.price)].filter(Boolean).join(' ')); Audio.error?.(); return; }
    // (how it is paid: whole, or by instalments)
    let loan = false;
    if (T) {
      const ways = [...(g.money >= C.price ? [['', t('city.cars.whole', { price: C.price })]] : []), ['loan', g.loans.label(T)]], k = await hud.ask(name || V.name(kind), t('city.cars.how', { car: V.name(kind), price: C.price }), [...ways.map(q => q[1]), nil]);
      if (!ways[k]) return;
      loan = ways[k][0] === 'loan';
    }
    const i = await hud.ask(name || V.name(kind), t('city.cars.colour', { car: V.name(kind), kind: t(`city.cars.kind.${kind}`), price: C.price, top: Math.round(specOf(kind).vmax * 3.6) }), [...C.own.map(c => t(`city.cars.colour.${c}`)), nil]);
    const col = C.own[i];
    if (col === undefined) return;
    const S = this.place(o, kind);
    if (!S) { hud.toast(t('city.cars.no_room')); Audio.error?.(); return; }
    const v = await this.claim('car_buy', { kind, col, ...S });
    if (!v?.ok) { hud.toast(t('city.cars.failed')); Audio.error?.(); return; }
    const L = loan ? g.loans.take('car', `car ${kind}`, V.name(kind), C.price) : null;
    if (!free) g.addMoney(-C.price);
    this.done.buy++; g.stats?.add?.('cars_bought', 1); Audio.chime?.();
    hud.toast(t('city.cars.yours', { car: V.name(kind) })); g.loans?.done(L); g.onSave?.();
  }
  // Those of yours by the door, and what is given for each
  async sell(o, w) {
    const g = this.game, V = g.vehicles, [x, y] = at(o, o.w / 2, 0);
    const L = V.list.filter(v => worthOf(v.rec) && V.ours(v.rec.o) && Math.hypot(dxOf(v.rec.x, x), v.rec.y - y) < REACH).slice(0, 5);
    if (!L.length) { await hud.say(w.name, [t('city.cars.bring')], { e: w }); return; }
    const i = await hud.ask(w.name, t('city.cars.offer'), [...L.map(v => t('city.cars.offer.one', { car: V.name(v.rec.k), n: worthOf(v.rec) })), t('npc.nilo.not_now')]), v = L[i];
    if (!v) return;
    if (v.rec.by || V.occupants(v.id).some(Boolean)) { hud.toast(t('vehicle.in_use')); return; }
    if (loaded(g.world, v.id, v.rec)) { hud.toast(t('city.cars.empty_it')); return; }
    const r = await this.claim('car_sell', { id: v.id });
    if (!r?.ok) { hud.toast(t('city.cars.failed')); return; }
    g.addMoney(g.loans ? g.loans.sold(`car ${v.rec.k}`, r.n) : r.n); this.done.sell++; Audio.chime?.(); hud.toast(t('city.cars.sold', { car: V.name(v.rec.k), n: r.n })); g.onSave?.();
  }
  // Asked of whoever runs the world: { ok, ... }, or null
  claim(kind, data) {
    const g = this.game, p = g.player;
    if (g.vehicles.decides()) { const extra = {}; let ok = false; try { ok = CLAIMS[kind](g, { by: me(), ...data }, null, null, extra); } catch (e) { console.warn(e); } return Promise.resolve({ ok, ...extra }); }
    return new Promise(done => { const T = setTimeout(() => done(null), WAIT * 1000); g.barrow.claim(kind, vehicleChunk(p.x, p.y), data, v => { clearTimeout(T); done(v); }); });
  }
  // Where a car of a kind fits in the street before its hall: on the pavement at either side of its door, or at the kerb. { x, y, a } or null
  place(o, kind) {
    const V = this.game.vehicles, w = this.game.world, [hx, hy, cz] = specOf(kind).foot, a = Math.atan2(-o.ux, -o.uy), [h0, h1] = doorSpan(o), c = (h0 + h1) / 2;
    for (const q of [-1.75, -4.4]) for (const s of [c + 4.6, c - 4.6, c + 10, c - 10, c + 15.5, c - 15.5, c + 21, c - 21]) {
      const [x, y] = at(o, s, q);
      if (V.list.some(v => Math.hypot(dxOf(v.rec.x, x), v.rec.y - y) < 5) || V.free(w, obb(x, y, hx + 0.15, hy + 0.15, a), x, y)) continue;
      return { x: Math.round((x - Math.sin(a) * cz) * 100) / 100, y: Math.round((y - Math.cos(a) * cz) * 100) / 100, a: Math.round(a * 100) / 100 };
    }
    return null;
  }
}

// On the map, while one is in its town
blips.source('dealer', (out, { game }) => { const o = game.dealer?.hall; if (!o || !game.city.ready) return; const [x, y] = at(o, (o.hole[0] + o.hole[1]) / 2, 0), b = out.add('dealer', x, y); if (b) b.name = t('city.place.dealer'); });
