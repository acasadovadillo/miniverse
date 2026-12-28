// What is done for one in a town's premises besides selling (citylook.js LOCAL): the hair cut at the hairdresser's, one's loans at the bank, the
// doctor's care, the dentist's and the physiotherapist's, a room for the night at the hostel, the day's menu at a restaurant, the car mended
// at the garage, and a scratch card at the lottery office. What each sells is asked for apart (the other option).
import { dxOf } from './world/planet.js';
import { CITY } from './world/city.js';
import { PREMISES } from './premises.js';
import { MEDICO_ON, checkupPrice, checkupLines, curable, curePrice, cure, warmable, warmPrice, warm } from './medic.js';
import { surgeryFactor } from './surgeon.js';
import { mechanicPrice } from './carparts.js';
import { FARE, SCRATCH } from './realprices.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';

export const TRADE_ACTS = { bank: 'bank', hairdresser: 'hair', restaurant: 'menu', hostel: 'room', clinic: 'doctor', dentist: 'teeth', physio: 'massage', garage: 'mend', lottery: 'scratch', council: 'council', guards: 'guards' };
const PLAIN = new Set(['bank', 'council', 'guards']);   // (they sell nothing)
const BY_GARAGE = 30;   // (m from its door a car may be left to be mended)
// Is there a garage of a town by (x, y)? (Whoever runs the world asks it too, for a guest's car: workshop.js)
let garages = null;
export function garageBy(x, y, m = BY_GARAGE) {
  if (!garages) { garages = []; for (const id in PREMISES) { const a = PREMISES[id].split(' '); for (let i = 0; i < a.length; i += 3) if (a[i] === 'garage') garages.push([+a[i + 1] + CITY.x, +a[i + 2] + CITY.y]); } }
  return garages.some(G => Math.hypot(dxOf(G[0], x), G[1] - y) < m);
}

export class CityTrades {
  constructor(shops) { this.shops = shops; this.done = {}; }
  get game() { return this.shops.city.game; }
  serve(o, P, w) {
    const N = { name: w.name }, act = P.act, S = this.shops;
    const run = { bank: () => this.bank(w), hair: () => this.hair(w), menu: () => this.menu(w), room: () => this.room(w), doctor: () => this.doctor(w), teeth: () => this.care(w, 'teeth'), massage: () => this.care(w, 'massage'), mend: () => this.mend(o, w), scratch: () => this.scratch(w), council: () => S.halls.plan(w, o), guards: () => this.game.police?.desk(w) }[act];
    const what = { menu: { price: FARE.menu }, room: { price: FARE.room }, teeth: { price: FARE.teeth }, massage: { price: FARE.massage }, scratch: { price: FARE.scratch } }[act] || {};
    return { text: t('city.trade.' + act, { ...N, ...what }), run: () => { if (!S.isOpen(o)) { hud.toast(t('city.shop.closing', N)); S.tellHours(o); return; } this.done[act] = (this.done[act] || 0) + 1; S.halls.with(w, run); }, alt: PLAIN.has(act) ? undefined : { text: t('city.shop.things', N), run: () => { S.buy(o, w, false); } } };
  }
  pay(n) { return this.shops.halls.pay(n); }
  say(w, ...L) { return hud.say(w.name, L, { e: w }); }
  // (these open windows of their own, once this talk is over)
  after(f) { setTimeout(() => { if (!this.game.busy) f(); }, 60); }
  hair(w) { this.after(() => { if (!this.game.onMirror || this.game.onMirror('barber') === false) hud.toast(t('city.trade.not_now', { name: w.name })); }); }
  async bank(w) { await this.game.loans?.desk(w.name); }
  // The day's menu: two courses, bread, a drink and a pudding
  async menu(w) {
    const g = this.game, c = g.combat;
    if (c?.hunger >= 95) { await this.say(w, t('city.trade.menu.full')); return; }
    if (!this.pay(FARE.menu)) return;
    await hud.fade(true);
    try { c?.feed(70); g.needs?.quench?.(60); c?.mind?.feel('ate_well', 15, 120); Audio.eat?.(); } finally { await hud.fade(false); }
    await this.say(w, t('city.trade.menu.done'));
  }
  // A room: paid when one has slept
  room(w) {
    this.after(async () => {
      const g = this.game;
      if (g.gamemode !== 'creative' && !g.admin && g.money < FARE.room) { this.pay(FARE.room); return; }
      if (await g.needs?.sleep?.(null)) this.pay(FARE.room);
    });
  }
  // The dentist's cleaning and the massage: they ease one
  async care(w, k) {
    if (!this.pay(FARE[k])) return;
    await hud.fade(true);
    try { const M = this.game.combat?.mind; if (M) { M.feel(k === 'teeth' ? 'teeth' : 'massage'); M.stress = Math.max(0, M.stress - (k === 'teeth' ? 5 : 35)); } } finally { await hud.fade(false); }
    await this.say(w, t(`city.trade.${k}.done`));
  }
  async doctor(w) {
    const g = this.game, W = g.combat?.wounds, L = [];
    const wounds = W && !W.off && W.list.some(x => x.k !== 'tattoo') ? Math.max(1000, Math.round(100 * W.surgeonCost() * surgeryFactor(g))) : 0;
    if (MEDICO_ON) L.push([t('medic.opt.checkup', { price: checkupPrice(g) }), checkupPrice(g), () => checkupLines(g)]);
    if (wounds) L.push([t('npc.opt.treat', { price: wounds }), wounds, () => { W.surgeon(); g.combat.sync(); return [t('surgeon.wounds_done')]; }]);
    if (MEDICO_ON && curable(g)) L.push([t('medic.opt.cure', { price: curePrice(g) }), curePrice(g), () => [t(cure(g) ? 'medic.cure_done' : 'medic.check.fine')]]);
    if (MEDICO_ON && warmable(g)) L.push([t('medic.opt.warm', { price: warmPrice(g) }), warmPrice(g), () => [t(warm(g) ? 'medic.warm_done' : 'medic.check.fine')]]);
    const i = await hud.ask(w.name, t('city.trade.doctor.ask'), [...L.map(l => l[0]), t('npc.nilo.not_now')]), l = L[i];
    if (!l || !this.pay(l[1])) return;
    await this.say(w, ...l[2]());
  }
  // At the garage: one's car mended, a new one asked for, or one's own sold (cardealer.js: as at the dealer's of the city)
  async mend(o, w) {
    const D = this.game.dealer, V = this.game.vehicles;
    if (!D || !V || V.off) return this.repair(o, w);
    const i = await hud.ask(w.name, t('city.trade.garage.ask'), [t('city.trade.garage.mend'), t('city.trade.garage.cars'), t('npc.nilo.not_now')]);
    if (i === 0) await this.repair(o, w); else if (i === 1) await D.desk(o, w);
  }
  // One's car, left by the door: all that is wrong with it
  async repair(o, w) {
    const g = this.game, V = g.vehicles, [x, y] = this.shops.doorOf(o), L = [];
    for (const { id, rec } of V && !V.off ? V.list : []) if (V.ours(rec.o) && !V.occupants(id)[0] && Math.hypot(dxOf(rec.x, x), rec.y - y) < BY_GARAGE - 4) L.push([id, rec, mechanicPrice(rec)]);
    if (!L.length) { await this.say(w, t('city.trade.mend.none')); return; }
    const bad = L.filter(l => l[2] > 0);
    if (!bad.length) { await this.say(w, t('city.trade.mend.fine')); return; }
    const i = await hud.ask(w.name, t('city.trade.mend.ask'), [...bad.map(l => t('city.trade.mend.one', { car: V.name(l[1].k), price: l[2] })), t('npc.nilo.not_now')]);
    if (bad[i]) g.workshop?.mechanic(bad[i][0]);
  }
  // A scratch card: most give nothing
  async scratch(w) {
    const g = this.game;
    if (!this.pay(FARE.scratch)) return;
    let r = Math.random(); const won = SCRATCH.find(([p]) => (r -= p) < 0)?.[1] || 0;
    if (won) { g.addMoney(won); Audio.chime?.(); await this.say(w, t('city.trade.scratch.won', { n: won })); } else await this.say(w, t('city.trade.scratch.lost'));
  }
}
