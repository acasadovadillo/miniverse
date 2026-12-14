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
// Contract: Phone(game) on game.phone (null with the switch off); open(slot) → whether it opened; close(); isOpen; slot();
// battery(); charging; signal() 0-4; contacts() [{ id, name, hearts, awake }]; call(id) → { ok, text }; update(dt)
import { Profile } from './accounts.js';
import { nearX } from './world/planet.js';
import { CENTER } from './world/village.js';
import { tList, t, formatMessage } from './i18n.js';
import { PEOPLE } from './neighbors.js';
import { Audio } from './audio.js';
import { openPhone } from './ui/phone.js';

const STANDBY_H = 72, SCREEN_MIN = 45, CHARGE_MIN = 90, CALL = 1.5;   // (hours to empty in a pocket; minutes with the screen on; minutes to charge; % a call takes)
const DRAIN_IDLE = 100 / (STANDBY_H * 3600), DRAIN_ON = 100 / (SCREEN_MIN * 60), CHARGE = 100 / (CHARGE_MIN * 60);
const HOME_R = 9, EVERY = 1;                     // (tiles from your bed that count as home; s between two looks)
const BARS = [400, 900, 1600, 2600];             // (tiles from the village: 4 bars within the first, none past the last)
const pocketed = s => s?.id === 'phone';

export class Phone {
  constructor(game) { this.game = game; this.ui = null; this.t = 0; this.charging = false; this.at = -1; }
  reset() { this.close(); this.t = 0; this.charging = false; this.at = -1; }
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
    return { ok: true, text: line };
  }
  update(dt) {
    if (Profile.server || (this.t += dt) < EVERY) return;
    const step = this.t;
    this.t = 0;
    const i = this.slot();
    if (i < 0) { this.charging = false; if (this.isOpen) this.close(); return; }
    const was = this.battery(i);
    this.charging = this.atHome();
    if (this.charging) { if (was < 100) this.setBattery(i, was + CHARGE * step); return; }
    const now = was - (this.isOpen ? DRAIN_ON : DRAIN_IDLE) * step;
    this.setBattery(i, now);
    if (now <= 0 && this.isOpen) { this.close(); this.game.gather?.float(t('phone.died'), '#ffb0a0'); }
  }
}
