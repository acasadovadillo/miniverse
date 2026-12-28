// The mobile phone (switch telefono; ?telefono=0: none of this, and Rosa sells none). Bought at Rosa's stall (economy.js),
// carried in a pocket (carry-items.js: small, 0.1 L), used from the hand (gather.js use): its screen opens (src/ui/phone.js)
// with a map with your GPS dot and your marks, a route to a mark or a known place (route.js, the same route the HUD follows),
// a compass that points north, the clock and the weather with tomorrow's forecast, and your contacts: the neighbours who
// have met you, to call (a short line from them if they are awake and there is signal).
//   The battery is the phone's own (its slot's bat, 0-100; none: full), so a phone dropped and picked up again keeps it. It
// drains a little in a pocket (standby, STANDBY_H hours to empty) and much more with the screen on (SCREEN_MIN minutes), and
// charges at home (CHARGE_MIN minutes from empty): indoors, near the bed or the home you wake in (game.wakeSpot).
//   Signal: none in a cave or any scene that is not the world; out in the world it fades with the distance from the village
//   (BARS). The map and the compass do not need it (GPS and a magnet); calls do.
//   A call to a neighbour you are on good terms with (GOOD_HEARTS or more, and they would chat with you) adds a little to
// the friendship, once a day for each (CALL_PTS; their friend record's phoned, the day).
//   The tow app (only with ?garaje on, garage.js): a vehicle of yours remembered in your garage and left away from it is
// brought back there by a tow truck after TOW_WAIT s, paid on delivery (TOW_FEE coins; nothing for an admin). The order is
// saved (phoneTow: { id, name, t }): after a reload the truck is still on its way, with the seconds it had left.
//   The battery is shown on the phone's slot (ui/phone.js batBar), redrawn on the hotbar when its whole percent changes.
// Contract: Phone(game) on game.phone (null with the switch off); open(slot) → whether it opened; close(); isOpen; slot();
// battery(); charging; signal() 0-4; contacts() [{ id, name, hearts, awake }]; call(id) → { ok, text }; towList(); tow(id)
// → { ok, text }; towing ({ id, name, t } or null); update(dt)
import { Profile } from './accounts.js';
import { nearX, dxOf } from './world/planet.js';
import { CENTER } from './world/village.js';
import { tList, t, formatMessage } from './i18n.js';
import { PEOPLE } from './neighbors.js';
import { Audio } from './audio.js';
import { openPhone, batBar } from './ui/phone.js';
import { HOTBAR } from './inventory.js';

const STANDBY_H = 72, SCREEN_MIN = 45, CHARGE_MIN = 90, CALL = 1.5;   // (hours to empty in a pocket; minutes with the screen on; minutes to charge; % a call takes)
const DRAIN_IDLE = 100 / (STANDBY_H * 3600), DRAIN_ON = 100 / (SCREEN_MIN * 60), CHARGE = 100 / (CHARGE_MIN * 60);
const HOME_R = 9, EVERY = 1;                     // (tiles from your bed that count as home; s between two looks)
const BARS = [400, 900, 1600, 2600];             // (tiles from the village: 4 bars within the first, none past the last)
const GOOD_HEARTS = 2, CALL_PTS = 5;              // (hearts from which a call is a friendly one; the friendship it adds, once a day)
const TOW_FEE = 12000, TOW_WAIT = 45, TOW_FAR = 25;  // (coins the tow costs; s it takes to come; m from its garage a vehicle is away)
const pocketed = s => s?.id === 'phone';

export class Phone {
  constructor(game) { this.game = game; this.ui = null; this.t = 0; this.charging = false; this.at = -1; this.towing = null; this.shown = -1; }
  reset(save) {
    this.close(); this.t = 0; this.charging = false; this.at = -1; this.towing = null; this.shown = -1;
    // (a tow ordered before the reload: still coming, with the time it had left; a bad record, none)
    const T = save?.phoneTow;
    if (T && T.id != null && Number.isFinite(T.t)) this.towing = { id: T.id, name: String(T.name || ''), t: Math.max(1, Math.min(TOW_WAIT, T.t)) };
  }
  save(out) { if (this.towing) out.phoneTow = { id: this.towing.id, name: this.towing.name, t: Math.round(this.towing.t * 10) / 10 }; }
  get isOpen() { return !!this.ui?.isOpen; }
  // The slot of the phone in use: the one in the hand, else the first carried (-1: none)
  slot() {
    const I = this.game.inv;
    if (!I) return -1;
    if (pocketed(I.slots[I.selected])) return I.selected;
    if (this.at >= 0 && pocketed(I.slots[this.at])) return this.at;
    return (this.at = I.slots.findIndex(pocketed));
  }
  battery(i = this.slot()) { const s = this.game.inv?.slots[i]; return pocketed(s) ? Math.max(0, Math.min(100, s.bat ?? 100)) : 0; }
  setBattery(i, v) { const s = this.game.inv?.slots[i]; if (pocketed(s)) s.bat = Math.round(Math.max(0, Math.min(100, v)) * 100) / 100; }
  // At home: indoors near the bed you wake in (a socket by it)
  atHome() {
    const g = this.game, p = g.player;
    if (!p || !g.indoors) return false;
    const w = g.wakeSpot?.();
    return !!w && Math.hypot(nearX(w[0], p.x) - p.x, w[1] - p.y) < HOME_R;
  }
  // Bars of signal, 0-4: none off the world (a cave, a dungeon); out in it, by the distance from the village
  signal() {
    const g = this.game, p = g.player;
    if (!p || g.scene !== g.world) return 0;
    const d = Math.hypot(nearX(CENTER.x, p.x) - p.x, CENTER.y - p.y);
    let n = 4;
    for (const b of BARS) { if (d < b) break; n--; }
    return n;
  }
  open(slot = this.slot()) {
    const g = this.game;
    if (Profile.server || typeof document === 'undefined' || !pocketed(g.inv?.slots[slot])) return false;
    if (this.isOpen) { this.close(); return false; }
    this.at = slot;
    if (this.battery(slot) <= 0) { g.gather?.float(t('phone.dead'), '#ffb0a0'); Audio.error?.(); return false; }
    (this.ui ||= openPhone(g, this)).open();
    Audio.blip?.();
    return true;
  }
  close() { this.ui?.close(); }
  // The neighbours who know you (talked to you once at least), and whether they would answer now
  contacts() {
    const g = this.game, N = g.neighbors;
    if (!N) return [];
    const out = [];
    for (const id of ['nilo', ...N.people.map(n => n.id)]) {
      if (!PEOPLE[id] || g.deaths?.gone?.(id) || !N.introduced(id)) continue;
      out.push({ id, name: PEOPLE[id].name, hearts: N.hearts(id), awake: this.awake(id) });
    }
    return out.sort((a, b) => b.hearts - a.hearts || a.name.localeCompare(b.name));
  }
  awake(id) {
    const g = this.game, N = g.neighbors, h = g.days?.hour ?? 12;
    const e = id === 'nilo' ? g.world?.nilo : N.people.find(n => n.id === id);
    if (e?.down) return false;
    return e && 'asleep' in e ? !e.asleep && !(id === 'nilo' && (h >= 23 || h < 7)) : !(h >= 23 || h < 7);
  }
  // A call: a short line from them, or why not
  call(id) {
    const g = this.game, N = g.neighbors, i = this.slot();
    if (i < 0 || !PEOPLE[id]) return { ok: false, text: '' };
    if (this.battery(i) <= 0) return { ok: false, text: t('phone.dead') };
    this.setBattery(i, this.battery(i) - CALL);
    const name = PEOPLE[id].name;
    if (!this.signal()) return { ok: false, text: t('phone.call.no_signal') };
    if (!this.awake(id)) return { ok: false, text: t('phone.call.asleep', { name }) };
    const list = tList(`npc.chat.${id}.misc`);
    const line = list.length ? formatMessage(list[Math.floor(Math.random() * list.length)], N.params()).split(' | ')[0] : t('phone.call.hello', { name });
    // (on good terms: a little more friendship, once a day for each; not while the village will not chat with you)
    const f = N.friend(id);
    if (N.hearts(id) >= GOOD_HEARTS && f.phoned !== N.today && (!g.rep?.canTalk || g.rep.canTalk(id))) { f.phoned = N.today; N.addPoints(id, CALL_PTS); }
    return { ok: true, text: line };
  }
  // The vehicles a tow could bring home: yours (or nobody's), remembered in a garage. [{ id, name, d (m from it), home, busy }]
  towList() {
    const g = this.game, G = g.garage, V = g.vehicles;
    if (!G || G.off || !V || V.off) return [];
    const out = [];
    for (const { id, rec } of G.cars()) {
      if (rec.o && !V.ours(rec.o)) continue;
      const H = G.homeOf(id);
      if (!H) continue;
      const d = Math.hypot(dxOf(rec.x, H.o.x), rec.y - H.o.y);
      out.push({ id, name: V.name(rec.k), d, home: d < TOW_FAR || G.carIn(H.o) === id, busy: !!rec.by });
    }
    return out.sort((a, b) => b.d - a.d);
  }
  get towFee() { return this.game.admin ? 0 : TOW_FEE; }
  // Calls the tow truck for that vehicle: it comes in TOW_WAIT s and is paid then
  tow(id) {
    const g = this.game, i = this.slot(), c = this.towList().find(v => v.id === id);
    if (i < 0 || !c) return { ok: false, text: '' };
    if (this.towing) return { ok: false, text: t('phone.tow.busy', { name: this.towing.name }) };
    if (this.battery(i) <= 0) return { ok: false, text: t('phone.dead') };
    if (c.home) return { ok: false, text: t('phone.tow.home', { name: c.name }) };
    if (c.busy) return { ok: false, text: t('phone.tow.driven', { name: c.name }) };
    if ((g.money || 0) < this.towFee) return { ok: false, text: t('phone.tow.poor', { n: this.towFee }) };
    this.setBattery(i, this.battery(i) - CALL);
    if (!this.signal()) return { ok: false, text: t('phone.call.no_signal') };
    this.towing = { id, name: c.name, t: TOW_WAIT };
    return { ok: true, text: t('phone.tow.ordered', { name: c.name, n: this.towFee }) };
  }
  towArrive() {
    const g = this.game, T = this.towing, fee = this.towFee;
    this.towing = null;
    if (!T) return;
    if ((g.money || 0) < fee) { g.gather?.float(t('phone.tow.poor', { n: fee }), '#ffb0a0'); Audio.error?.(); return; }
    if (!g.garage?.towHome(T.id)) { g.gather?.float(t('phone.tow.failed', { name: T.name }), '#ffb0a0'); Audio.error?.(); return; }
    if (fee) g.addMoney(-fee);
    g.gather?.float(t('phone.tow.done', { name: T.name, n: fee }), '#c8f0b0');
    Audio.coins ? Audio.coins() : Audio.pickup?.();
  }
  // The battery on the phone's hotbar slot, redrawn when its whole percent changes (the hotbar repaints only on changes)
  showBattery(i) {
    const v = i >= 0 && i < HOTBAR ? Math.round(this.battery(i)) * 10 + i : -1;
    if (v === this.shown || typeof document === 'undefined') return;
    this.shown = v;
    if (i < 0 || i >= HOTBAR) return;
    const el = document.getElementById('hotbar-slots')?.children[i];
    if (el) batBar(el, this.game.inv.slots[i]);
  }
  update(dt) {
    if (Profile.server || (this.t += dt) < EVERY) return;
    const step = this.t;
    this.t = 0;
    if (this.towing && (this.towing.t -= step) <= 0) this.towArrive();
    const i = this.slot();
    if (i < 0) { this.charging = false; if (this.isOpen) this.close(); return; }
    const was = this.battery(i);
    this.charging = this.atHome();
    if (this.charging) { if (was < 100) this.setBattery(i, was + CHARGE * step); this.showBattery(i); return; }
    const now = was - (this.isOpen ? DRAIN_ON : DRAIN_IDLE) * step;
    this.setBattery(i, now);
    this.showBattery(i);
    if (now <= 0 && this.isOpen) { this.close(); this.game.gather?.float(t('phone.died'), '#ffb0a0'); }
  }
}
