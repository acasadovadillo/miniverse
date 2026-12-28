// Renting (ROADMAP «Mercado inmobiliario › Pisos»; ?alquiler=0: none of this, the inn and Bruno's house as before):
// - the inn's second room (world/inn.js r2) by the week, paid to Anselmo at the bar: WEEK coins, due every 7 days. Unpaid a
//   whole week past its day, Anselmo asks you to leave: the room is no longer yours and what was in its chest he keeps until
//   the week owed is paid (then it is back in the chest, and the room yours for that night to fetch it). The lodger of a new
//   game, once the free days are over, may pay a week ahead too, cheaper than day by day (inn.js RENT).
// - the flat over Bruno's house (world/flat.js), by the month (MONTH coins every MONTH_DAYS), from Bruno: he hands over the
//   key; upstairs its bed (sleeping keeps the game, as in the inn) and its chest. Unpaid a week past its day, the key goes
//   back and the chest's things are kept the same way. Bruno lives downstairs as always.
// - the phone's clock (ui/phone.js) shows when each rent is due.
// Save: rent { room, roomDebt, roomHeld, flat, flatDebt, flatHeld, flatChest, flatVisit, told } (days are realDay; room and
// flat: the day it is paid up to, or null)
import { FLAT, flatUp } from './world/flat.js';
import { UP_H } from './world/storey.js';
import { talkOptions } from './talk.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';
import { blips } from './ui/blips.js';
import { HOUSES, WALK_NODES, doorOf } from './world/village.js';
import { unwake } from './inn.js';

export const LET = { WEEK: 12000, MONTH: 32000, MONTH_DAYS: 30, NOTICE: 7, CHEST: 18 };
const items = a => (Array.isArray(a) ? a.filter(o => o && typeof o.id === 'string' && o.n > 0).map(o => ({ ...o })) : []);
const pad = a => { const s = items(a); return Array.from({ length: LET.CHEST }, (_, i) => s[i] || null); };
const day = v => (Number.isFinite(v) ? v : null);
// (what was held goes back into the free slots of a chest; what does not fit stays held)
function giveBack(held, chest) {
  const left = [];
  for (const o of held) { const i = chest.indexOf(null); if (i < 0) left.push(o); else chest[i] = o; }
  return left;
}
// (a chest emptied into what is held)
function takeAll(chest, held) { for (let i = 0; i < chest.length; i++) if (chest[i]) { held.push(chest[i]); chest[i] = null; } }

// (the flat's bed and chest, upstairs: made once, looked at each frame one stands up there)
const SPOTS = [{ kind: 'bed', x: FLAT.bed.x, y: FLAT.bed.y, r: 0.8, hx: 0.5, hy: 0.95 }, { kind: 'chest', x: FLAT.chest.x, y: FLAT.chest.y, r: 0.6 }];

export class Rent {
  constructor(game) { this.game = game; this.reset({}); }
  reset(save) {
    const s = save?.rent && typeof save.rent === 'object' ? save.rent : {};
    this.room = day(s.room); this.roomDebt = Math.max(0, Number(s.roomDebt) || 0); this.roomHeld = items(s.roomHeld);
    this.flat = day(s.flat); this.flatDebt = Math.max(0, Number(s.flatDebt) || 0); this.flatHeld = items(s.flatHeld);
    this.flatChest = pad(s.flatChest); this.flatVisit = day(s.flatVisit); this.told = day(s.told);
  }
  save(out) {
    out.rent = { room: this.room, roomDebt: this.roomDebt, roomHeld: this.roomHeld, flat: this.flat, flatDebt: this.flatDebt, flatHeld: this.flatHeld, flatChest: this.flatChest, flatVisit: this.flatVisit, told: this.told };
  }
  get today() { return this.game.days?.realDay ?? 0; }
  roomOn() { return this.room !== null && !this.game.inn?.lodger; }
  flatOn() { return this.flat !== null; }
  // Days left until each is due (0 or less: due), or null if not rented
  roomLeft() { return this.roomOn() ? this.room - this.today : null; }
  flatLeft() { return this.flat !== null ? this.flat - this.today : null; }
  pay(n) {
    const g = this.game;
    if (g.money < n) { Audio.error(); return false; }
    g.addMoney(-n); return true;
  }

  // ---------- once a day: the reminder, and whoever is a week behind is asked to leave ----------
  update() {
    const g = this.game, d = this.today;
    if (g.player?.spawn && this.flat === null) unwake(g.player, FLAT.foot);   // (the flat no longer yours, as an older game may have it: you wake at home)
    if (!g.player || g.mode !== 'play' || this.told === d) return;
    this.told = d;
    // (what a settling could not put back, the chest being full then: into it again as soon as there is room)
    if (!this.roomDebt && this.roomHeld.length && g.inn) this.roomHeld = giveBack(this.roomHeld, g.inn.chest);
    if (!this.flatDebt && this.flatHeld.length) this.flatHeld = giveBack(this.flatHeld, this.flatChest);
    if (this.roomOn() && d >= this.room + LET.NOTICE) {
      this.room = null; this.roomDebt += LET.WEEK; takeAll(g.inn.chest, this.roomHeld);
      hud.toast(t('rent.room_out', { n: this.roomDebt }), 'warn');
    } else if (this.roomOn() && d >= this.room) hud.toast(t('rent.room_due', { n: LET.WEEK }), 'social');
    if (this.flat !== null && d >= this.flat + LET.NOTICE) {
      this.flat = null; this.flatDebt += LET.MONTH; takeAll(this.flatChest, this.flatHeld); unwake(g.player, FLAT.foot);
      hud.toast(t('rent.flat_out', { n: this.flatDebt }), 'warn');
    } else if (this.flat !== null && d >= this.flat) hud.toast(t('rent.flat_due', { n: LET.MONTH }), 'social');
  }

  // ---------- the inn's room by the week (Anselmo) ----------
  roomTake() {
    if (!this.pay(LET.WEEK)) return t('inn.poor', { n: LET.WEEK });
    this.room = this.today + 7; this.game.onSave?.();
    return t('rent.room_taken', { n: LET.WEEK });
  }
  roomPay() {
    if (!this.pay(LET.WEEK)) return t('inn.poor', { n: LET.WEEK });
    this.room += 7; this.game.onSave?.();
    return t('rent.room_paid', { n: this.room - this.today });
  }
  roomEnd() { this.room = null; this.game.onSave?.(); return t('rent.room_ended'); }
  roomSettle() {
    const g = this.game, n = this.roomDebt;
    if (!this.pay(n)) return t('inn.poor', { n });
    this.roomDebt = 0; this.roomHeld = giveBack(this.roomHeld, g.inn.chest);
    g.inn.night = g.inn.nightKey;   // (the room tonight, to fetch them)
    g.onSave?.();
    return t('rent.room_settled', { n });
  }
  // (the lodger, once the free days are over: a week ahead, cheaper than day by day)
  lodgerWeek() {
    const inn = this.game.inn, n = inn.owed() + LET.WEEK;
    if (!this.pay(n)) return t('inn.poor', { n });
    inn.paidTo = Math.max(inn.paidTo, this.today) + 7; this.game.onSave?.();
    return t('rent.lodger_paid', { n });
  }

  // ---------- the flat over Bruno's (Bruno) ----------
  flatTake() {
    if (!this.pay(LET.MONTH)) return t('inn.poor', { n: LET.MONTH });
    this.flat = this.today + LET.MONTH_DAYS; this.game.onSave?.();
    return t('rent.flat_taken', { n: LET.MONTH });
  }
  flatPay() {
    if (!this.pay(LET.MONTH)) return t('inn.poor', { n: LET.MONTH });
    this.flat += LET.MONTH_DAYS; this.game.onSave?.();
    return t('rent.flat_paid', { n: this.flat - this.today });
  }
  flatEnd() {
    if (this.flatChest.some(Boolean)) return t('rent.flat_end_chest');
    this.flat = null; unwake(this.game.player, FLAT.foot); this.game.onSave?.();
    return t('rent.flat_ended');
  }
  flatSettle() {
    const n = this.flatDebt;
    if (!this.pay(n)) return t('inn.poor', { n });
    this.flatDebt = 0; this.flatHeld = giveBack(this.flatHeld, this.flatChest); this.flatVisit = this.today;
    this.game.onSave?.();
    return t('rent.flat_settled', { n });
  }

  // ---------- upstairs in the flat: the bed and the chest ----------
  spots() { return SPOTS; }
  actionFor(s) {
    const mine = this.flatOn(), visit = this.flatVisit === this.today;
    if (s.kind === 'bed' && mine) return { text: t('inn.sleep'), run: () => this.sleep() };
    if (s.kind === 'chest' && (mine || visit)) return { text: t('inn.chest'), run: () => this.openChest() };
    return { text: t('inn.not_yours'), run: () => hud.toast(t('rent.flat_not_yours', { n: LET.MONTH }), 'social') };
  }
  interact(p, scene) {
    if (scene !== this.game.world || !flatUp(p.x, p.y, p.z)) return null;
    let best = null, bd = Infinity;
    for (const s of this.spots()) {
      const dx = Math.max(0, Math.abs(p.x - s.x) - (s.hx || 0)), dy = Math.max(0, Math.abs(p.y - s.y) - (s.hy || 0)), d = Math.hypot(dx, dy) / s.r;
      if (d < 1 && d < bd) { bd = d; best = s; }
    }
    return best ? this.actionFor(best) : null;
  }
  aimables(p, scene, box) {
    if (scene !== this.game.world || !flatUp(p.x, p.y, p.z)) return null;
    const H = UP_H, C = FLAT.chest;
    return this.spots().map(s => {
      const [x, y, hx, hy, h] = s.kind === 'bed' ? [s.x, s.y, 0.5, 0.95, 0.9] : [...C.at, 0.4, 0.4, 0.6];
      return { kind: 'sys', box: box(x, y, hx, hy, H, H + h), act: () => this.actionFor(s) };
    });
  }
  async sleep() {
    const g = this.game;
    g.player.spawn = [...FLAT.foot];   // (if anything happens, you come round at the foot of the stairs)
    const ok = await g.sleep(null);
    if (ok) g.onSave?.();
    return ok;
  }
  openChest() {
    const g = this.game, C = FLAT.chest;
    if (!g.onChest) return;
    g.onChest(() => this.flatChest, null, () => g.onSave?.(), {
      title: () => t('rent.flat_chest'),
      keep: () => { const q = g.player; return !!q && g.scene === g.world && flatUp(q.x, q.y, q.z) && Math.hypot(q.x - C.at[0], q.y - C.at[1]) < 2.2 && (this.flatOn() || this.flatVisit === this.today); },
    });
  }
}

// (?alquiler=0) Nothing is rented, but the rents a save brings go back into it as they were, not read nor changed
export class RentKeeper {
  constructor() { this.kept = undefined; }
  reset(save) { this.kept = save?.rent && typeof save.rent === 'object' ? structuredClone(save.rent) : undefined; }
  save(out) { if (this.kept) out.rent = this.kept; }
}

// ---------- Anselmo, at the bar ----------
const anselmo = c => c.id === 'anselmo' && !c.cold && !!c.game.inn && !!c.game.rent;
const R = c => c.game.rent;
talkOptions.add({ id: 'rent_room', order: 24, when: c => anselmo(c) && !c.game.inn.lodger && R(c).room === null && !R(c).roomDebt, label: () => t('rent.room_ask', { n: LET.WEEK }), run: c => c.talk.say(c.id, [R(c).roomTake()]) });
talkOptions.add({ id: 'rent_room_pay', order: 24, when: c => anselmo(c) && R(c).roomOn() && R(c).roomLeft() <= 1, label: () => t('rent.room_pay_ask', { n: LET.WEEK }), run: c => c.talk.say(c.id, [R(c).roomPay()]) });
talkOptions.add({ id: 'rent_room_end', order: 25, when: c => anselmo(c) && R(c).roomOn() && R(c).roomLeft() > 0, label: () => t('rent.room_end_ask'), run: c => c.talk.say(c.id, [R(c).roomEnd()]) });
talkOptions.add({ id: 'rent_room_settle', order: 22, when: c => anselmo(c) && R(c).roomDebt > 0, label: c => t('rent.settle_ask', { n: R(c).roomDebt }), run: c => c.talk.say(c.id, [R(c).roomSettle()]) });
talkOptions.add({ id: 'rent_lodger_week', order: 23, when: c => anselmo(c) && c.game.inn.lodger && c.game.inn.paidTo - R(c).today <= 1, label: c => t('rent.lodger_ask', { n: c.game.inn.owed() + LET.WEEK }), run: c => c.talk.say(c.id, [R(c).lodgerWeek()]) });
// ---------- Bruno, who lets the flat over his house ----------
const bruno = c => c.id === FLAT.owner && !c.cold && !!c.game.rent;
talkOptions.add({ id: 'rent_flat', order: 61, when: c => bruno(c) && R(c).flat === null && !R(c).flatDebt, label: () => t('rent.flat_ask', { n: LET.MONTH }), run: c => c.talk.say(c.id, [R(c).flatTake()]) });
talkOptions.add({ id: 'rent_flat_pay', order: 61, when: c => bruno(c) && R(c).flat !== null && R(c).flatLeft() <= 3, label: () => t('rent.flat_pay_ask', { n: LET.MONTH }), run: c => c.talk.say(c.id, [R(c).flatPay()]) });
talkOptions.add({ id: 'rent_flat_end', order: 62, when: c => bruno(c) && R(c).flat !== null && R(c).flatLeft() > 0, label: () => t('rent.flat_end_ask'), run: c => c.talk.say(c.id, [R(c).flatEnd()]) });
talkOptions.add({ id: 'rent_flat_settle', order: 60, when: c => bruno(c) && R(c).flatDebt > 0, label: c => t('rent.settle_ask', { n: R(c).flatDebt }), run: c => c.talk.say(c.id, [R(c).flatSettle()]) });

// ---------- on the maps: the room and the flat you rent ----------
// (the room inside the inn, under the tavern's mark when they come close: lower than it; the flat over Bruno's, over his house's)
const ROOM_AT = [7, 37.5], FLAT_AT = [(FLAT.x0 + FLAT.x1) / 2, (FLAT.y0 + FLAT.y1) / 2], TO = { room: null, flat: null };
blips.source('rent', (out, { game }) => {
  const R = game.rent;
  if (!R) return;
  if (R.roomOn()) {
    const D = WALK_NODES.tavern_door, b = out.add('home', ROOM_AT[0], ROOM_AT[1]);
    b.name = t('map.rent.room'); b.pri = 61;
    if (D) b.to = TO.room && TO.room.x === D[0] && TO.room.y === D[1] ? TO.room : (TO.room = { x: D[0], y: D[1], kind: 'point' });
  }
  if (R.flatOn()) {
    const b = out.add('home', FLAT_AT[0], FLAT_AT[1]);
    b.name = t('map.rent.flat');
    b.to = TO.flat ||= { ...doorOf(HOUSES.bruno), kind: 'point' };
  }
});
