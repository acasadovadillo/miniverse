// What one does in the city's great buildings besides buying (citygrand.js): at the town hall, the register of its flats and a plan of
// the city for one's map; at the post office, sending things to another player and picking up what has come; at the theatre, seeing the
// day's play; and in the co-cathedral, lighting a candle.
import { CITY } from './world/city.js';
import { dxOf } from './world/planet.js';
import { PORTAL, flatPlan } from './citylook.js';
import { priceOf, rentOf } from './cityflats.js';
import { ihash } from './util.js';
import { CARS } from './cardealer.js';
import { isAway } from './world/away.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { t, tList } from './i18n.js';

const TICKET = 1800, CANDLE = 100, REACH = 280, SHOWN = 5, PLAN_CHUNKS = 26;   // coins; m round the town hall whose flats are in the register, and how many it shows; how far the plan reaches
export class CityHalls {
  constructor(shops) { this.shops = shops; this.done = { ticket: 0, candle: 0, plan: 0 }; }
  get game() { return this.shops.city.game; }
  get flats() { return this.shops.flats; }
  serve(o, P, w) {
    const N = { name: w.name }, act = (text, run, alt) => ({ text, run, alt });
    if (P.act === 'registry') return act(t('city.hall.registry', N), () => { this.with(w, () => this.registry(o, w)); });
    if (P.act === 'police') return act(t('police.desk', N), () => { this.with(w, () => this.game.police?.desk(w)); });
    if (P.act === 'cars') return act(t('city.cars.talk', N), () => { this.with(w, () => this.game.dealer?.desk(o, w)); });   // (cardealer.js)
    if (P.act === 'plan') return act(t('city.hall.plan', N), () => { this.with(w, () => this.plan(w)); });
    if (P.act === 'tickets') return act(t('city.hall.tickets', { n: TICKET }), () => { this.with(w, () => this.play(o, w)); });
    if (P.act === 'mail') { const D = this.game.ranch?.dovecote?.(); return D && act(D.text === t('ranch.dove.idle') ? t('city.hall.mail', N) : D.text, () => { w.faceTo(...this.to(w)); D.text === t('ranch.dove.idle') ? hud.toast(t('city.hall.mail.how')) : D.run(); }); }
    return null;
  }
  to(w) { const p = this.game.player; return [dxOf(p.x, w.x), p.y - w.y]; }
  async with(w, f) {
    const g = this.game;
    if (g.busy || g.law?.jailed) return;
    w.faceTo(...this.to(w)); g.social?.emote?.(w, 'nod'); g.busy = true;
    try { await f(); } finally { g.busy = false; if (w.shop) this.shops.face(w); }
  }
  pay(n) { const g = this.game; if (g.gamemode === 'creative' || g.admin) return true; if (g.money < n) { hud.toast(t('city.flat.poor', { n })); Audio.error?.(); return false; } g.addMoney(-n); return true; }
  // Flats for sale round about, different ones each day
  register(o) {
    const F = this.flats, day = this.game.days?.dayIndex ?? 0, L = [];
    for (const q of this.shops.city.shops.values()) if (q.kind === PORTAL && Math.hypot(q.x - o.x, q.y - o.y) < REACH) L.push([ihash(q.n, day, 71), q]);
    L.sort((a, b) => a[0] - b[0]);
    const out = [];
    for (const [, q] of L) { const n = F.offers(q)[0]; if (n) out.push({ q, n, P: flatPlan(q.h, q) }); if (out.length >= SHOWN) break; }
    return out;
  }
  async registry(o, w) {
    const F = this.flats, L = this.register(o), own = Object.keys(F.mine).map(id => F.flat(id)).filter(Boolean);
    const said = own.length ? t('city.hall.registry.yours', { list: own.map(U => t('city.hall.registry.one', { street: F.address(U.o), n: U.n })).join('; ') }) : t('city.hall.registry.none');
    const i = await hud.ask(w.name, `${said} ${t('city.hall.registry.ask')}`, [...L.map(l => t('city.hall.registry.flat', { street: F.address(l.q), n: l.n, m: Math.round(l.P.w * l.P.d), price: priceOf(l.P) })), t('npc.nilo.not_now')]);
    const l = L[i]; if (!l) return;
    const price = priceOf(l.P), rent = rentOf(l.P), k = await hud.ask(F.address(l.q), t('city.flat.ask', { m: Math.round(l.P.w * l.P.d), price, rent }), [t('city.flat.buy', { price }), t('city.flat.rent', { rent }), t('npc.nilo.not_now')]);
    if (k !== 0 && k !== 1) return;
    const id = `${l.q.h.id}:${l.n}`;
    if (F.mine[id] || !this.pay(k ? rent : price)) return;
    F.keep(id, k ? 'rent' : 'own'); Audio.chime?.();
    hud.toast(t(k ? 'city.flat.rented' : 'city.flat.bought', { n: l.n, street: F.address(l.q) })); this.game.onSave?.();
  }
  // The plan of the city: what is round the Plaza Mayor, on the map
  async plan(w, o = null) {
    const g = this.game, vera = !!o && isAway(CITY.x + o.x, CITY.y + o.y), n = g.places?.look?.reveal?.(...(vera ? [CITY.x + o.x, CITY.y + o.y] : [CITY.x, CITY.y]), PLAN_CHUNKS) || 0;
    this.done.plan++;
    await hud.say(w.name, [t(n ? 'city.hall.plan.given' : 'city.hall.plan.had'), t(vera ? 'city.hall.plan.vera' : 'city.hall.plan.sights')], { e: w });
  }
  // The day's play: once a day it lifts one's spirits
  async play(o, w) {
    const g = this.game, day = g.days?.dayIndex ?? 0, PL = tList('city.hall.plays'), title = PL[day % (PL.length || 1)] || '';
    if (this.seen === day) { await hud.say(w.name, [t('city.hall.play.over', { title })], { e: w }); return; }
    const i = await hud.ask(w.name, t('city.hall.play.ask', { title, n: TICKET }), [t('city.hall.play.yes'), t('npc.nilo.not_now')]);
    if (i !== 0 || !this.pay(TICKET)) return;
    this.seen = day; this.done.ticket++;
    await hud.fade(true);
    try { await hud.say(t('city.place.theatre'), tList('city.hall.play.acts').map(s => s.replace('{title}', title))); } finally { await hud.fade(false); }
    g.combat?.mind?.feel('show', 15, 180); if (g.combat?.mind) g.combat.mind.boredom = 0;
    hud.toast(t('city.hall.play.end'));
  }
  spot(o, S) {
    // (a car on show: that one, there and then)
    if (S.act === 'car') { const g = this.game, C = CARS[S.car]; return C && g.vehicles && !g.vehicles.off ? { text: t('city.cars.look', { car: g.vehicles.name(S.car), price: C.price }), run: () => { if (g.busy || g.law?.jailed) return; g.busy = true; Promise.resolve(g.dealer?.buy(o, S.car)).finally(() => { g.busy = false; }); } } : null; }
    if (S.act !== 'candle') return null;
    return { text: t('city.hall.candle', { n: CANDLE }), run: () => { if (!this.pay(CANDLE)) return; this.done.candle++; const M = this.game.combat?.mind; M?.feel('candle', 8, 120); if (M) M.stress = Math.max(0, M.stress - 15); Audio.chime?.(); hud.toast(t('city.hall.candle.lit')); } };
  }
}
