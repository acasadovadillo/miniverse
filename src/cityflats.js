// The flats of the city: over the shops, behind the street door of a house, one a floor. In its hall one goes up by the lift or the
// stairs to one's own, or sees those that are for sale or to let, looks round one, buys it (its price once) or rents it (each day).
// It is one's own then: furnished as any house, with B, up on its storey (world/storey.js: its things are the world's, on storey n of
// its tiles), its kitchen and its bath already in. While one is up in a flat the world there is its floor: the level of its ground is the
// house's (cityshops.js floorAt), what holds it up is a deck (roofAt), and its walls stop whoever is in it (add).
// Kept: { flats: { id: { m: 'own' | 'rent', d (the day paid up to, a rent), new (its first things are still to come) } }, in: the one one is in }
import { cityStreet, CITY } from './world/city.js';
import { cellKey } from './city.js';
import { CHUNK } from './world/gen.js';
import { dxOf, wrapIndex } from './world/planet.js';
import { bounds, obb } from './world/fit.js';
import { UP_H, STOREYS } from './world/storey.js';
import { flatPlan, PORTAL } from './citylook.js';
import { at, yawOf, roomOf, flatRoom, flatWalls } from './cityrooms.js';
import { upperOf } from './homes.js';
import { ihash } from './util.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';

const M2 = 145000, A_DAY = 1 / 5300, SHOWN = 3, OWING = 3;   // coins a m²; a day's rent, of its price; how many a hall offers; days unpaid till it is taken back
const nap = ms => new Promise(r => setTimeout(r, ms));
export const priceOf = P => Math.round(P.w * P.d * M2 / 50000) * 50000;
export const rentOf = P => Math.max(500, Math.round(priceOf(P) * A_DAY));

export class CityFlats {
  constructor(shops) { this.shops = shops; this.mine = {}; this.up = null; this.was = null; this.bought = 0; }
  get game() { return this.shops.city.game; }
  get world() { return this.game.world; }
  // Its floors, as layers of the storeys they are on (world/scenes.js): what holds one up, and the walls there
  join(w) {
    for (let n = 1; n < STOREYS; n++) {
      const S = w.storey(n);
      S.layers.push({ add: (cx, cy, d, out) => { if (this.up?.n === n) this.walls(cx, cy, c => out.colliders.push({ ...c, zmin: undefined, zmax: undefined, up: undefined, tall: undefined, camTop: c.tall })); }, baseAt: (layer, tx, ty) => (layer === 'roof' && this.up ? this.shops.roofAt(tx, ty, n) : null), inner: (tx, ty) => !!this.up && !!this.shops.roofAt(tx, ty, n), blocks: (tx, ty) => !this.up || !this.shops.flats.holds(this.up, tx + 0.5, ty + 0.5, 0.8) || this.up.look });
    }
  }
  walls(cx, cy, f) { for (const c of (this.up.cols ||= flatWalls(this.up.P, this.up.n))) if (Math.floor(c.obb.x / CHUNK) === cx && Math.floor(c.obb.y / CHUNK) === cy) f(c); }
  add(cx, cy, out) { if (this.up) this.walls(cx, cy, c => out.colliders.push(c)); }
  holds(U, x, y, m = 0) { const P = U.P, u = dxOf(x, CITY.x) - P.x, v = y - CITY.y - P.y, s = u * P.ux + v * P.uy, q = u * P.vx + v * P.vy; return s >= -m && s <= P.w + m && q >= -m && q <= P.d + m; }
  // (what is drawn and what stops one, made again: the chunks it is in)
  refresh(U) {
    const w = this.world, C = new Set();
    for (const [s, q] of [[0, 0], [U.P.w, 0], [0, U.P.d], [U.P.w, U.P.d], [U.P.w / 2, U.P.d / 2]]) { const [x, y] = at(U.P, s, q); C.add(`${Math.floor(x / CHUNK)},${Math.floor(y / CHUNK)}`); }
    for (let S = w, n = 0; n <= U.n + 1 && S; S = S.upper, n++) S.merged.clear();
    for (const k of C) { const [x, y] = k.split(',').map(Number); if (w.deltas.get(`${wrapIndex(x, CHUNK)},${y}`)) w.touch(x, y); }
    w.touches++;
  }
  // The flat of an id ("cell/house:n"), or null
  flat(id) {
    const [hid, n] = String(id).split(':'), [ci, cj] = hid.split('/')[0].split(',').map(Number), cell = this.shops.city.cells.get(cellKey(ci, cj)), h = cell?.houses.find(q => q.id === hid), o = h?.shops.find(q => q.kind === PORTAL), P = o && flatPlan(h, o);
    return P && +n >= 1 && +n <= P.floors ? { id, n: +n, P, o } : null;
  }
  // Those a hall offers: [n…], always the same; and one's own there
  offers(o) { const P = flatPlan(o.h, o), L = []; if (P) for (let n = 1; n <= P.floors; n++) if (!this.mine[`${o.h.id}:${n}`]) L.push([ihash(o.n, n, 57), n]); return L.sort((a, b) => a[0] - b[0]).slice(0, SHOWN).map(l => l[1]).sort((a, b) => a - b); }
  own(o) { return Object.keys(this.mine).filter(id => id.startsWith(`${o.h.id}:`)).map(id => +id.split(':')[1]).sort((a, b) => a - b); }
  address(o) { const [x, y] = at(o, o.w / 2, -2); return cityStreet(x, y) || t('city.flat.hall'); }
  title() { if (this.up.home) return this.address(this.up.o); return t(this.mine[this.up.id] ? 'city.flat.yours' : 'city.flat.for_sale', { n: this.up.n }); }
  ceiling() { const U = this.up; return (U.over ||= (() => { const P = U.P, [x, y] = at(P, P.w / 2, P.d / 2), b = obb(x, y, P.w / 2, P.d / 2, yawOf(P)); return { ...bounds(b), obb: b, wall: true, city: true, ceil: P.h.y + (U.n + 1) * UP_H - 0.1 }; })()); }

  // ---------- up and down ----------
  put(U, s, q, z) { const p = this.game.player, [x, y] = at(U.P || U, s, q); Object.assign(p, { x, y, z, floor: z, vx: 0, vy: 0, vz: 0, climb: null, perch: null }); }
  enter(U) {
    this.up = U; U.look = !this.mine[U.id];
    const [s, q] = flatRoom(U.P).exit;
    this.put(U, s + 0.7, q, U.n * UP_H); this.game.player.faceTo?.(U.P.ux, U.P.uy);
    if (this.mine[U.id]?.new) { this.fit(U); delete this.mine[U.id].new; }
    this.refresh(U);
  }
  // Up a home's own stair to its floor n, or down to its ground floor (n 0): no more than a moment (homes.js)
  climb(o, n) {
    const P = n ? upperOf(o, n) : null, was = this.up;
    if (n && !P) return;
    return this.ride(() => {
      if (was) this.leave(was);
      if (!P) { const f = roomOf(o).foot; this.put(o, f[0], f[1], 0); this.game.player.faceTo?.(-o.vx, -o.vy); return; }
      const U = { id: `${o.h.id}:h${n}`, n, P, o, home: true, look: true }, R = flatRoom(P);
      this.up = U; this.put(U, R.land[0], R.land[1], n * UP_H); this.game.player.faceTo?.(-o.vx, -o.vy); this.refresh(U);
    }, 0);
  }
  leave(U = this.up) { this.up = null; if (U) this.refresh(U); }
  async ride(go, floors) {
    const g = this.game, p = g.player;
    if (g.busy || g.carry?.refuse?.()) return;
    g.busy = true;
    try {
      await hud.fade(true); Audio.noiseHit(180, 0.12, 0.5); await nap(Math.min(1800, 250 + floors * 350));
      if (g.player !== p || g.scene !== this.world) return;
      go(); g.view3d.snap?.(); g.updatePlace?.(); Audio.chime?.(); await nap(450);
    } finally { g.busy = false; await hud.fade(false); g.onSave?.(); }
  }
  goUp(o, n) { const U = this.flat(`${o.h.id}:${n}`); if (U) return this.ride(() => this.enter(U), n); }
  goDown() {
    const U = this.up; if (!U) return;
    return this.ride(() => { this.leave(U); const w = roomOf(U.o).way; this.put(U.o, w[0], Math.max(0.8, w[1] - 0.7), 0); this.game.player.faceTo?.(-U.o.vx, -U.o.vy); }, U.n);
  }

  // ---------- the hall's and the flat's own actions ----------
  aimables(p, here) {
    const B = (o, s, q, hs, hq, y0, y1) => { const [x, y] = at(o, s, q); return { ...obb(x, y, hs, hq, yawOf(o)), y0, y1 }; };
    if (this.up) {
      const U = this.up, [s, q] = flatRoom(U.P).exit;
      if (U.home) {
        const R = flatRoom(U.P), H = R.hole || [R.way[0] - 0.5, R.way[1] - 0.3, R.way[0] + 0.5, R.way[1] + 0.3], z = U.n * UP_H, down = { text: t('city.home.down'), run: () => { this.climb(U.o, U.n - 1); } };
        const L = [{ kind: 'sys', o: U, box: B(U.P, (H[0] + H[2]) / 2, (H[1] + H[3]) / 2, (H[2] - H[0]) / 2, (H[3] - H[1]) / 2, z, z + 1), act: () => (R.more ? { text: t('city.home.up'), run: () => { this.climb(U.o, U.n + 1); }, alt: down } : down) }];
        for (const e of R.seats) L.push({ kind: 'sys', o: e, box: B(U.P, e.m ?? e.s, e.q, 0.3, 0.3, z, z + 0.9), act: () => this.shops.seat(U.P, e) });
        return L;
      }
      return [{ kind: 'sys', o: U, box: B(U.P, s, q, 0.12, 0.5, U.n * UP_H, U.n * UP_H + 2.1), act: () => ({ text: t('city.flat.down'), run: () => { this.goDown(); }, alt: this.mine[U.id] ? undefined : { text: t('city.flat.terms'), run: () => { this.deal(U); } } }) }];
    }
    if (here?.home) { const w = here.on && roomOf(here).way; return w ? [{ kind: 'sys', o: here.h, box: B(here, w[0], w[1], w[2], w[3], 0, 2.1), act: () => ({ text: t('city.home.up'), run: () => { this.climb(here, 1); } }) }] : null; }
    if (here?.kind !== PORTAL || !here.on) return null;
    const w = roomOf(here).way;
    return [{ kind: 'sys', o: here, box: B(here, w[0], w[1] + 0.1, w[2], w[3], 0, 2.1), act: () => {
      const mine = this.own(here), menu = () => { this.menu(here); };
      return mine.length === 1 ? { text: t('city.flat.home', { n: mine[0] }), run: () => { this.goUp(here, mine[0]); }, alt: { text: t('city.flat.board'), run: menu } } : { text: t(mine.length ? 'city.flat.floors' : 'city.flat.board'), run: menu };
    } }];
  }
  async ask(title, text, opts) { const g = this.game; if (g.busy) return -1; g.busy = true; try { return await hud.ask(title, text, opts); } finally { g.busy = false; } }
  async menu(o) {
    const mine = this.own(o), L = this.offers(o), P = flatPlan(o.h, o);
    if (!P || !(mine.length + L.length)) { hud.toast(t('city.flat.none')); return; }
    const opts = [...mine.map(n => t('city.flat.home', { n })), ...L.map(n => t('city.flat.offer', { n, m: Math.round(P.w * P.d), price: priceOf(P), rent: rentOf(P) })), t('lift.stay')];
    const i = await this.ask(this.address(o), t(L.length ? 'city.flat.menu' : 'lift.where', { floor: t('lift.ground') }), opts);
    if (i >= 0 && i < mine.length + L.length) await this.goUp(o, i < mine.length ? mine[i] : L[i - mine.length]);
  }
  async deal(U) {
    const g = this.game, P = U.P, price = priceOf(P), rent = rentOf(P), free = g.gamemode === 'creative' || g.admin, T = free ? null : g.loans?.offerOf('home', price);
    const i = await this.ask(t('city.flat.for_sale', { n: U.n }), t('city.flat.ask', { m: Math.round(P.w * P.d), price, rent }), [t('city.flat.buy', { price }), t('city.flat.rent', { rent }), ...(T ? [g.loans.label(T)] : []), t('npc.nilo.not_now')]);
    if ((i !== 0 && i !== 1 && !(T && i === 2)) || this.up !== U) return;
    const cost = i === 1 ? rent : price, L = i === 2 ? g.loans.take('home', `flat ${U.id}`, t('loan.of.flat', { street: this.address(U.o) }), price) : null;
    if (!free && g.money < cost) { hud.toast(t('city.flat.poor', { n: cost })); Audio.error(); return; }
    if (!free) g.addMoney(-cost);
    this.take(U, i === 1 ? 'rent' : 'own'); g.loans?.done(L);
    hud.toast(t(i === 1 ? 'city.flat.rented' : 'city.flat.bought', { n: U.n, street: this.address(U.o) })); Audio.chime?.();
    g.onSave?.();
  }
  take(U, m) { this.mine[U.id] = { m, ...(m === 'rent' && { d: this.game.days?.dayIndex ?? 0 }) }; this.bought++; U.look = false; this.fit(U); this.refresh(U); this.game.updatePlace?.(); }
  // (signed for at the town hall, cityhalls.js: fitted the first time one goes up)
  keep(id, m) { this.mine[id] = { m, new: 1, ...(m === 'rent' && { d: this.game.days?.dayIndex ?? 0 }) }; this.bought++; }
  // Its kitchen and its bath, the first time: things of one's own from then on
  fit(U) {
    const S = this.world.storey(U.n), P = U.P, used = new Set();
    for (const it of flatRoom(P).items) {
      const [x, y] = at(P, it.s, it.q), T = [Math.floor(x), Math.floor(y)], k = T.join();
      if (used.has(k) || S.at('placed', ...T)) continue;
      used.add(k); S.placeFree(it.id, { anchor: T, ox: x, oy: y, a: yawOf(P) + it.a, k: 0 });
    }
  }

  // ---------- the days, and what is kept ----------
  update() {
    const g = this.game, p = g.player, day = g.days?.dayIndex ?? 0, U = this.up;
    if (this.back) { const V = this.flat(this.back); this.back = null; if (V && this.mine[V.id] && this.holds(V, p.x, p.y, 0.6)) { const at0 = [p.x, p.y]; this.enter(V); if (this.holds(V, ...at0, -0.3)) { p.x = at0[0]; p.y = at0[1]; } g.updatePlace?.(); } return; }
    // (gone from it some other way: a /tp, waking up elsewhere)
    if (U && !g.busy && (!this.holds(U, p.x, p.y, 0.6) || (p.z || 0) < U.n * UP_H - 1.6)) this.leave(U);
    if (this.day === day) return;
    this.day = day;
    for (const id in this.mine) {
      const F = this.mine[id], V = F.m === 'rent' && day > F.d ? this.flat(id) : null;
      if (!V) continue;
      const rent = rentOf(V.P);
      while (F.d < day && g.money >= rent) { g.addMoney(-rent); F.d++; }
      if (day - F.d >= OWING) { delete this.mine[id]; hud.toast(t('city.flat.lost', { n: V.n })); if (this.up?.id === id) this.goDown(); } else if (F.d < day) hud.toast(t('city.flat.owing', { n: rent * (day - F.d) }));
    }
  }
  save(out) { if (Object.keys(this.mine).length || this.up || this.back) out.city = { flats: this.mine, ...((this.up || this.back) && { in: this.up?.id || this.back }) }; }
  reset(save) {
    this.up = null; this.back = null; this.mine = {}; this.day = undefined;
    const S = save?.city;
    if (S?.flats && typeof S.flats === 'object') for (const [id, F] of Object.entries(S.flats)) if (/^-?\d+,-?\d+\/\d+:\d+$/.test(id) && (F?.m === 'own' || (F?.m === 'rent' && Number.isFinite(F.d)))) this.mine[id] = { m: F.m, ...(F.m === 'rent' && { d: F.d }), ...(F.new && { new: 1 }) };
    if (typeof S?.in === 'string' && this.mine[S.in]) this.back = S.in;
  }
}
