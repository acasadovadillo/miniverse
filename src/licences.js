// Licences (ROADMAP FASE 4 «Licencias» and «Delito por no tener licencia»): paper documents bought from Ramiro, the constable
// (law.js; a talk option, only once the law office is built), each with a price and a short validity in real days, the game's
// days (time.js realDay; a guest's, its host's clock):
//   hunting   until the season ends (time.js seasonOf)        fishing  FISH_DAYS        weapons  a sword, a bow or a gun held openly in the village (not a knife)
//   driving   a motor vehicle at the wheel (vehicles.js)       boating  rowing a boat (crew.js; never as a passenger)
// Doing it without one is a minor offence ONLY when somebody sees it (stealth.js seenBy, within SEE_R): any neighbour in or near
// the village (VILLAGE_M tiles round it); far out in the wilds only an officer (PEOPLE[id].law: Ramiro). The first time a warning;
// then a fine through the law's own crimes ('no_licence', law.js crime → lawrules.js), larger each time, so repeating it reaches
// the wanted level; a weapon carried in the middle of a fist fight (brawl.js stance) is fined at the most at once (wanted).
// A child's fishing is never punished. Never in creative, peaceful, as a spectator, without the office (law.js counts).
// The checks: fishing.js landed and hunt.js reward call did(kind); driving, boating and weapons are looked at every POLL s here.
// Each kind is said at most once every GAP s. Per player, in its own save (save.licences: { lic: { kind: untilDay }, marks:
// { kind: [times, lastDay] } }): nothing is sent; the fines go to the host as every crime does.
// ?licencias=0: no licences offered or checked, nothing listed; a save's licences are kept as they are.
//   did(kind) → whether it counted; has(kind); daysLeft(kind); buy(kind); offer() (the choice, at Ramiro's); rows() (the list)
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { RAMIRO } from './law.js';
import { talkOptions } from './talk.js';
import { ITEMS } from './items.js';
import { seasonOf } from './time.js';
import { BOUNDS, inBounds, inOwnHouse } from './world/village.js';
import { nearX } from './world/planet.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';

export const LICENCES_ON = !apagada('licencias');
// price (cents), days valid (0: until the season ends), the first fine (each later one adds as much, up to FINE_MAX)
export const LICENCES = {
  hunting: { price: 3500, days: 0, fine: 15000 },
  fishing: { price: 1200, days: 30, fine: 7500 },
  weapons: { price: 11000, days: 30, fine: 20000 },
  driving: { price: 9405, days: 365, fine: 20000 },
  boating: { price: 9000, days: 60, fine: 10000 },
};
export const KINDS = Object.keys(LICENCES);
const FINE_MAX = 75000, FORGET_DAYS = 30, SEE_R = 20, VILLAGE_M = 30, GAP = 90, POLL = 1.5, DRIVE_V = 1.5, ROW_V = 0.3;
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const child = p => !!(p && (p.kid || p.child || p.look?.child || p.look?.age === 'child'));

export class Licences {
  constructor(game) { this.game = game; this.on = LICENCES_ON; this.raw = undefined; this.clear(); }
  clear() { this.v = { lic: {}, marks: {} }; this.gap = {}; this.pollT = 0; }
  reset(save) {
    this.clear();
    const s = save?.licences;
    this.raw = s;
    if (!this.on || !isMap(s)) return;
    for (const k of KINDS) {
      const u = s.lic?.[k], m = s.marks?.[k];
      if (Number.isFinite(u)) this.v.lic[k] = Math.round(u);
      if (Array.isArray(m) && Number.isFinite(m[0]) && Number.isFinite(m[1])) this.v.marks[k] = [Math.max(0, Math.min(99, Math.round(m[0]))), Math.round(m[1])];
    }
  }
  save(out) {
    if (!this.on) { if (this.raw !== undefined) out.licences = this.raw; return; }
    if (Object.keys(this.v.lic).length || Object.keys(this.v.marks).length) out.licences = this.v;
  }
  onEnd() { this.clear(); }
  get day() { return this.game.days?.realDay ?? 0; }
  has(kind) { return (this.v.lic[kind] ?? -Infinity) > this.day; }
  daysLeft(kind) { return Math.max(0, (this.v.lic[kind] ?? 0) - this.day); }
  // The day it would run out if bought today
  untilOf(kind) {
    const L = LICENCES[kind], d = this.day;
    if (L.days > 0) return d + L.days;
    const start = seasonOf(d)?.start;
    let e = d + 1;
    while (e < d + 120 && seasonOf(e)?.start === start) e++;
    return e;
  }
  // Can licences be bought and does lacking one count here?
  get counts() { return this.on && !!this.game.law?.counts; }

  // ---------- buying (at Ramiro's) ----------
  buy(kind) {
    const g = this.game, L = LICENCES[kind];
    if (!L || !this.counts) return false;
    // (one still valid is renewed from its end; a season's one, only once that season is over)
    const until = L.days > 0 ? Math.max(this.day, this.v.lic[kind] ?? 0) + L.days : this.untilOf(kind);
    if (until <= (this.v.lic[kind] ?? -Infinity)) { hud.toast(t('licence.already', { what: t(`licence.title.${kind}`), n: this.daysLeft(kind) })); return false; }
    if (g.money < L.price) { hud.toast(t('licence.money', { price: L.price })); Audio.error?.(); return false; }
    g.addMoney(-L.price);
    this.v.lic[kind] = until;
    hud.toast(t('licence.bought', { what: t(`licence.title.${kind}`), n: this.daysLeft(kind) }));
    Audio.pickup?.();
    g.onSave?.();
    return true;
  }
  async offer() {
    if (!this.counts) return;
    const rows = KINDS.map(k => (this.has(k) ? t('licence.row_has', { what: t(`licence.title.${k}`), price: LICENCES[k].price, n: this.daysLeft(k) }) : t('licence.row', { what: t(`licence.title.${k}`), price: LICENCES[k].price })));
    // (talk.js handoff holds the game busy while it is asked)
    const pick = await hud.ask(PEOPLE[RAMIRO]?.name || '', t('licence.q'), [...rows, t('licence.none')]);
    if (Number.isInteger(pick) && pick >= 0 && pick < KINDS.length) this.buy(KINDS[pick]);
  }
  // What the character page lists: [{ kind, name, n (days left) }], the valid ones
  rows() { return this.on ? KINDS.filter(k => this.has(k)).map(k => ({ kind: k, name: t(`licence.title.${k}`), n: this.daysLeft(k) })) : []; }

  // ---------- the offence ----------
  near(x, y) {
    if (inBounds(x, y)) return true;
    const B = BOUNDS, xx = nearX(x, (B.x0 + B.x1) / 2);
    return Math.hypot(Math.max(B.x0 - xx, 0, xx - B.x1), Math.max(B.y0 - y, 0, y - B.y1)) < VILLAGE_M;
  }
  // Who has seen you do it: an officer first, else (near the village) the nearest neighbour or Nilo. { id, n, officer } or null
  witness(x, y) {
    const g = this.game, S = g.stealth, w = g.world, near = this.near(x, y);
    let best = null, bd = Infinity;
    for (const [id, n] of S?.watchers?.() || []) {
      const officer = !!PEOPLE[id]?.law;
      if (!officer && !near) continue;
      const d = Math.hypot(nearX(x, n.x) - n.x, y - n.y);
      if (d > SEE_R || !(S.seenBy ? S.seenBy(id) : true) || (w.reaches && !w.reaches(n.x, n.y, nearX(x, n.x), y))) continue;
      const score = d - (officer ? 1000 : 0);
      if (score < bd) { bd = score; best = { id, n, officer }; }
    }
    return best;
  }
  // You just did it (fishing.js, hunt.js) or are doing it (poll). Whether it counted
  did(kind) {
    const g = this.game, p = g.player;
    if (!this.counts || !LICENCES[kind] || !p || g.scene !== g.world || this.has(kind)) return false;
    if (kind === 'fishing' && (child(p) || g.view3d?.actors?.player?.person?.kid)) return false;   // (a child fishing: never)
    if ((this.gap[kind] ?? -Infinity) > g.time) return false;
    const { x, y } = p, seen = this.witness(x, y);   // (what is seen is you: where you are)
    if (!seen) return false;
    this.gap[kind] = g.time + GAP;
    const day = this.day, m = this.v.marks[kind], fresh = !m || day - m[1] > FORGET_DAYS, violent = kind === 'weapons' && !!g.brawl?.stance;
    const what = t(`licence.name.${kind}`), name = PEOPLE[seen.id]?.name || '';
    if (fresh && !violent) {
      this.v.marks[kind] = [1, day];
      g.social?.say(seen.n, t(seen.officer ? 'licence.warn_officer' : 'licence.warn', { what }), { name });
      hud.toast(t('licence.warned', { what }));
      g.onSave?.();
      return true;
    }
    const times = fresh ? 1 : m[0], n = violent ? FINE_MAX : Math.min(FINE_MAX, LICENCES[kind].fine * times);
    if (!g.law.crime('no_licence', { x, y, n })) return false;
    this.v.marks[kind] = [Math.min(99, times + 1), day];
    g.social?.say(seen.n, t(seen.officer ? 'licence.fine_officer' : 'licence.fine_seen', { what }), { name });
    hud.toast(t('licence.fined', { what, n }));
    Audio.error?.();
    g.onSave?.();
    return true;
  }
  // Driving, rowing and a weapon in the village, looked at every POLL s
  update(dt) {
    if (!this.on || (this.pollT -= dt) > 0) return;
    this.pollT = POLL;
    const g = this.game, p = g.player;
    if (!p || !this.counts || g.scene !== g.world) return;
    const V = g.vehicles;
    if (V && !V.off && V.atWheel?.() && Math.abs(V.drive?.v || 0) > DRIVE_V) this.did('driving');
    if (p.boat && !p.aboard && Math.hypot(p.vx || 0, p.vy || 0) > ROW_V) this.did('boating');
    const held = g.inv?.held, it = held && ITEMS[held.id];
    if (it && ((it.weapon && !it.knife) || it.bow || it.gun) && !p.inside && !p.boat && !V?.seat && inBounds(p.x, p.y) && !inOwnHouse(p.x, p.y)) this.did('weapons');
  }
}

// ---------- at Ramiro's (talk.js) ----------
talkOptions.add({
  id: 'licence_buy', order: 14,
  when: c => LICENCES_ON && c.id === RAMIRO && !!c.game.licences?.counts && !c.game.law.jailed && !c.game.law.refuses(),
  label: () => t('licence.opt'),
  run: c => ({ modal: true, open: () => c.game.licences.offer() }),
});
