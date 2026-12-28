// Anselmo's inn (world/inn.js has where its rooms are; it is built of pieces: blueprints.js innUpperBlueprint). A new game starts lodged in room 1, upstairs: the
// room is paid with Anselmo's daily errand (missions/errand.js: each one done pays today and tomorrow). Days without an
// errand run up a debt of RENT a day; at LIMIT days owed he will not let you sleep until you pay him. Whoever has a house can
// rent room 2 for a night. Downstairs: the bath house behind the bar (a hot bath, BATH coins, free for the lodger) and the
// menu of the day from Anselmo (once a day). Save: inn { lodger, paidTo, night, meal, chest, told }
import { sited } from './world/homeat.js';
import { INN, inInn, innUp, roomAt, bedOf, chestOf } from './world/inn.js';
import { inTavern } from './world/village.js';
import { talkOptions } from './talk.js';
import { HUNGER_MAX } from './combat.js';
import { THIRST_MAX } from './needs.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';
import { STEP_CTX } from './steps.js';

export const LODGE = { HOUSE: 7800000, RENT: 2200, NIGHT: 4500, BATH: 400, MEAL: 1300, GRACE: 2, LIMIT: 3, CAP: 7, CHEST: 18, REACH: 1.2 };
// (where one comes down to: by the foot of the stairs, inside the tavern; for the respawn and «home» of a lodger)
export const INN_FOOT = sited([-93.5, -1.45]);
// (the wake spot set by sleeping at a foot of stairs, back to the default once that bed is no longer yours; true if it was)
export function unwake(p, foot) {
  const s = p?.spawn;
  if (!s || s.length !== 2 || s[0] !== foot[0] || s[1] !== foot[1]) return false;
  p.spawn = null; return true;
}
const pad = a => { const out = Array.from({ length: LODGE.CHEST }, (_, i) => (a[i] && a[i].id && a[i].n > 0 ? { ...a[i] } : null)); return out; };

export class Inn {
  constructor(game) { this.game = game; this.reset({}); }
  reset(save) {
    const s = save?.inn && typeof save.inn === 'object' ? save.inn : null, g = this.game;
    this.lodger = !!(s ? s.lodger : g.house?.lodger);
    this.paidTo = Number.isFinite(s?.paidTo) ? s.paidTo : (g.days?.realDay ?? 0) + LODGE.GRACE;
    this.night = Number.isFinite(s?.night) ? s.night : null;
    this.meal = Number.isFinite(s?.meal) ? s.meal : null;
    this.chest = pad(Array.isArray(s?.chest) ? s.chest : []);
    this.told = Number.isFinite(s?.told) ? s.told : null;
    this.hi = !!s?.hi || !this.lodger;   // (the welcome, once)
    STEP_CTX.inn = this.lodger;
  }
  save(out) { out.inn = { lodger: this.lodger, paidTo: this.paidTo, night: this.night, meal: this.meal, chest: this.chest, told: this.told, hi: this.hi }; }
  get today() { return this.game.days?.realDay ?? 0; }
  // (a night: from noon to the next noon, by the day it began)
  get nightKey() { const d = this.game.days; return (d?.realDay ?? 0) - ((d?.hour ?? 12) < 12 ? 1 : 0); }
  owedDays() { return this.lodger ? Math.min(LODGE.CAP, Math.max(0, this.today - this.paidTo)) : 0; }
  owed() { return this.owedDays() * LODGE.RENT; }
  // Which room is yours tonight: the lodger's, or the one rented
  myRoom() { if (this.lodger) return INN.rooms[0]; if (this.night === this.nightKey || this.game.rent?.roomOn()) return INN.rooms[1]; return null; }   // (rent.js: or rented by the week)

  // ---------- the errand pays the room (missions.js settle) ----------
  jobDone(giver) {
    if (giver !== 'anselmo' || !this.lodger) return;
    this.paidTo = Math.max(this.paidTo, this.today + 1);
    hud.toast(t('inn.paid_errand'), 'good');
  }
  // ---------- each frame: Anselmo's reminder, once a day, coming into the tavern ----------
  update() {
    const g = this.game, p = g.player;
    if (!this.hi && p && g.mode === 'play') { this.hi = true; hud.toast(t('inn.welcome', { days: LODGE.GRACE }), 'good'); }
    if (p?.spawn && !this.lodger && !this.myRoom()) unwake(p, INN_FOOT);   // (the night, the week or the lodging over: you wake at home again)
    if (!p || g.scene !== g.world || !this.lodger || this.told === this.today || !inTavern(p.x, p.y)) return;
    const n = this.owedDays();
    if (n < 1) return;
    this.told = this.today;
    hud.toast(t(n >= LODGE.LIMIT ? 'inn.remind_hard' : 'inn.remind', { n: this.owed() }), n >= LODGE.LIMIT ? 'warn' : 'social');
  }
  // ---------- upstairs: your bed, your chest, your basin ----------
  spots(p) {
    const r = this.myRoom(), out = [];
    if (!r) return out;
    const b = bedOf(r), c = chestOf(r);
    // (the bed by its edge: 0.95 long each way from its middle, 0.5 wide; the chest and the basin from where one stands)
    out.push({ kind: 'bed', x: b.x, y: b.y, r: 0.8, hx: 0.5, hy: 0.95 }, { kind: 'chest', x: c.x, y: c.y, r: 0.6 });
    if (r.basin) out.push({ kind: 'basin', x: r.basin.x, y: r.basin.y, r: 0.7 });
    return out;
  }
  actionFor(s) {
    if (s.kind === 'bed') return { text: t('inn.sleep'), run: () => this.sleep() };
    if (s.kind === 'chest') return { text: t('inn.chest'), run: () => this.openChest() };
    return { text: t('body.basin.use'), run: () => this.game.onBasin?.() };
  }
  interact(p, scene) {
    const g = this.game;
    if (scene !== g.world || !innUp(p.x, p.y, p.z)) return null;
    let best = null, bd = Infinity;
    for (const s of this.spots(p)) {
      const dx = Math.max(0, Math.abs(p.x - s.x) - (s.hx || 0)), dy = Math.max(0, Math.abs(p.y - s.y) - (s.hy || 0)), d = Math.hypot(dx, dy) / s.r;
      if (d < 1 && d < bd) { bd = d; best = s; }
    }
    if (best) return this.actionFor(best);
    const r = roomAt(p.x, p.y);
    if (r && r !== this.myRoom()) return { text: t('inn.not_yours'), run: () => hud.toast(t(this.lodger || this.myRoom() ? 'inn.not_yours_long' : 'inn.rent_hint', { n: LODGE.NIGHT }), 'social') };
    return null;
  }
  aimables(p, scene, box) {
    if (scene !== this.game.world || !innUp(p.x, p.y, p.z)) return null;
    const H = INN.H;
    const r = this.myRoom(), c = r && chestOf(r);
    return this.spots(p).map(s => {
      const [x, y, hx, hy, h] = s.kind === 'bed' ? [s.x, s.y, 0.5, 0.95, 0.9] : s.kind === 'chest' ? [...c.at, 0.4, 0.4, 0.6] : [...r.basin.at, 0.35, 0.35, 1.7];
      return { kind: 'sys', box: box(x, y, hx, hy, H, H + h), act: () => this.actionFor(s) };
    });
  }
  async sleep() {
    const g = this.game, p = g.player;
    if (this.lodger && this.owedDays() >= LODGE.LIMIT) { Audio.error(); return hud.toast(t('inn.no_sleep', { n: this.owed() }), 'warn'); }
    p.spawn = [...INN_FOOT];   // (if anything happens, you come round downstairs)
    const ok = await g.sleep(null);
    if (ok) g.onSave?.();   // (a night in your room keeps the game, as in a bed of your own)
    return ok;
  }
  openChest() {
    const g = this.game, r = this.myRoom(), c = r && chestOf(r);
    if (!c || !g.onChest) return;
    g.onChest(() => this.chest, null, () => g.onSave?.(), {
      title: () => t('inn.chest_title'),
      keep: () => { const q = g.player; return !!q && g.scene === g.world && innUp(q.x, q.y, q.z) && Math.hypot(q.x - c.at[0], q.y - c.at[1]) < 2.2 && this.myRoom() === r; },
    });
  }
  // ---------- downstairs: the bath, the menu ----------
  inBath(x, y) { const A = INN.annex; return x > A.x0 && x < A.x1 + 1 && y > A.y0 && y < A.y1; }
  bath(o) {
    const g = this.game;
    if (!this.lodger) {
      if (g.money < LODGE.BATH) { Audio.error(); return hud.toast(t('inn.poor', { n: LODGE.BATH }), 'bad'); }
      if (g.body?.bathe(o)) { g.addMoney(-LODGE.BATH); hud.toast(t('inn.bath_paid', { n: LODGE.BATH }), 'money'); }
      return;
    }
    g.body?.bathe(o);
  }
  meal_() {
    const g = this.game;
    if (this.meal === this.today) return t('inn.meal_done');
    if (g.money < LODGE.MEAL) { Audio.error(); return t('inn.poor', { n: LODGE.MEAL }); }
    g.addMoney(-LODGE.MEAL); this.meal = this.today;
    const c = g.combat; if (c) c.feed(HUNGER_MAX - c.hunger);
    g.needs?.quench?.(THIRST_MAX);
    Audio.eat?.();
    g.onSave?.();
    return t('inn.meal_eaten', { dish: t(`inn.dish.${this.today % 5}`) });
  }
  pay() {
    const g = this.game, n = this.owed();
    if (!n) return t('inn.nothing_owed');
    if (g.money < n) { Audio.error(); return t('inn.poor', { n }); }
    g.addMoney(-n); this.paidTo = this.today; g.onSave?.();
    return t('inn.paid', { n });
  }
  rent() {
    const g = this.game;
    if (this.night === this.nightKey) return t('inn.rented_already');
    if (g.money < LODGE.NIGHT) { Audio.error(); return t('inn.poor', { n: LODGE.NIGHT }); }
    g.addMoney(-LODGE.NIGHT); this.night = this.nightKey; g.onSave?.();
    return t('inn.rented', { n: LODGE.NIGHT });
  }
  // (a lodger who bought a house: no more room)
  leave() { this.lodger = false; STEP_CTX.inn = false; if (!this.myRoom()) unwake(this.game.player, INN_FOOT); }
}

// ---------- Anselmo, at the bar ----------
const anselmo = c => c.id === 'anselmo' && !c.cold && !!c.game.inn;
talkOptions.add({ id: 'inn_meal', order: 21, when: c => anselmo(c) && c.game.inn.meal !== c.game.inn.today, label: () => t('inn.meal_ask', { n: LODGE.MEAL }), run: c => c.talk.say(c.id, [c.game.inn.meal_()]) });
talkOptions.add({ id: 'inn_pay', order: 22, when: c => anselmo(c) && c.game.inn.owed() > 0, label: c => t('inn.pay_ask', { n: c.game.inn.owed() }), run: c => c.talk.say(c.id, [c.game.inn.pay()]) });
talkOptions.add({ id: 'inn_rent', order: 22, when: c => anselmo(c) && !c.game.inn.lodger && c.game.inn.night !== c.game.inn.nightKey && !c.game.rent?.roomOn(), label: () => t('inn.rent_ask', { n: LODGE.NIGHT }), run: c => c.talk.say(c.id, [c.game.inn.rent()]) });
talkOptions.add({ id: 'inn_room', order: 23, when: c => anselmo(c) && c.game.inn.lodger, label: () => t('inn.room_ask'), run: c => c.talk.say(c.id, [t('inn.room_tell', { n: LODGE.RENT, days: LODGE.LIMIT, owed: c.game.inn.owed() })]) });
// ---------- Nilo sells the house north of the square (game.buyHouse) ----------
talkOptions.add({ id: 'house_buy', order: 59, when: c => c.id === 'nilo' && !c.cold && !!c.game.house?.lodger && !c.game.house.built && !c.game.live?.guest, label: () => t('inn.house_ask', { n: LODGE.HOUSE }), run: c => ({ modal: true, open: () => c.game.buyHouse() }) });
