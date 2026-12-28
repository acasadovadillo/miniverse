// A shop pays less for a lot of the same (ROADMAP FASE 3 «Economía realista»): what a shop buys of one thing on one day is
// written down, and past a few units (about FREE_COINS' worth, FREE_MIN..FREE_MAX units) each further one pays STEP less, never
// below FLOOR of its price. It wears off over the next days (AGE_K: what is left of a day's sales that day, the next and the
// one after; then it is gone). The price is the shop's (ui/shop.js sellPrice, resaleCap kept), then this.
//
// The record: v[key] = units, key `${day}|${shop}|${item}|${who}` (day: days.realDay; who: the player who sold them). Each
// player writes only their own keys, so two players selling at once never step on each other, and all of them count: playing
// together it is shared element by element (livesync.js COLLECTIONS and SHARED 'glut'), and only whoever runs the world clears
// the old days. Alone, it goes in the save. A save or a world from before, without it: nothing sold yet.
// A guest is not trusted (livesync.js guard, asked by whoever runs the world): only real things, of now, with their own name on the
// key, never less than before, and no more in a day than DAY_UNITS, over DAY_KEYS shops and things. And whatever somebody says
// they sold, it lowers what a shop pays the others by OTHERS_OVER steps at most (load): nobody can empty the others' purses.
// ?saturar=0: every shop pays its full price for any amount, as before; nothing is written (what is saved stays).
import { priceOf } from './economy.js';
import { ITEMS } from './items.js';
import { Profile } from './accounts.js';
import { apagada } from './opciones.js';

export const GLUT_ON = !apagada('saturar');
const FREE_COINS = 15000, FREE_MIN = 3, FREE_MAX = 60;   // what a shop takes of one thing in a day at its full price
const STEP = 0.05, FLOOR = 0.25;                       // each unit past those, 5 % less; never below a quarter
const AGE_K = [1, 0.5, 0.25];                          // today's sales, yesterday's, the day before's
const KEPT = 600, PRUNE_S = 5, N_MAX = 9999;
const KEY_UNITS = 600, DAY_UNITS = 2000, DAY_KEYS = 100;   // a guest's day: of one thing in one shop, of all, and in how many of them
const OTHERS_OVER = 4;                                     // one player's sales count for the others up to this many past the free ones (-20 %)
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const KEY = /^\d{1,7}\|[^|\u0000-\u001f]{1,60}\|[^|\u0000-\u001f]{1,60}\|[^|\u0000-\u001f]{1,80}$/u;
export const validKey = k => typeof k === 'string' && k.length <= 220 && KEY.test(k);
const dayOf = k => parseInt(k, 10);
// (a day that still counts: a guest's clock a moment ahead at midnight writes tomorrow's, counted as today's)
const ageOf = (k, today) => Math.max(0, today - dayOf(k));
const counts = (k, today) => today - dayOf(k) >= -1 && today - dayOf(k) < AGE_K.length;
const units = n => (Number.isFinite(n) && n > 0 ? Math.min(N_MAX, Math.round(n)) : 0);

// A record from outside (a save, the network): valid keys of the days that still count, within limits
export function cleanGlut(v, today) {
  const out = {};
  for (const [k, n] of Object.entries(isMap(v) ? v : {}).slice(-KEPT)) {
    if (validKey(k) && counts(k, today) && units(n)) out[k] = units(n);
  }
  return out;
}
// How many a shop takes of that at its full price in a day: about FREE_COINS' worth
export const freeUnits = id => Math.min(FREE_MAX, Math.max(FREE_MIN, Math.round(FREE_COINS / Math.max(1, priceOf(id) || 1))));

export class Glut {
  constructor(game) { this.game = game; this.v = {}; this.t = 0; this.said = new Map(); this.by = new Map(); }
  get today() { return this.game.days?.realDay ?? 0; }
  get who() { return String(Profile.id ?? '').replace(/[|\u0000-\u001f]/gu, '').slice(0, 80) || 'me'; }
  decides() { const L = this.game.live; return !L?.joined || L.role === 'host'; }
  reset(save) { this.t = 0; this.said.clear(); this.v = cleanGlut(save?.glut, this.today); }
  save(out) { out.glut = this.v; }
  // (livesync.js: the whole record, from a game that shares it whole)
  share(v) { this.v = cleanGlut(v, this.today); }
  // (livesync.js COLLECTIONS) Each key an element { n }
  netItems(v = this.v) { const m = new Map(); for (const k in v) if (own(v, k)) m.set(k, { n: v[k] }); return m; }
  wholeItems(v) { return this.netItems(cleanGlut(v, this.today)); }
  netApply(ops) {
    this.said.clear();   // (what guestMay let through is in the record from here on)
    for (const [kind, id, f, val] of ops) {
      if (!validKey(id)) continue;
      if (kind !== 'put' && kind !== 'drop' && f !== 'n') continue;
      const n = kind === 'put' ? units(f?.n) : kind === 'set' ? units(val) : 0;
      if (n > 0) this.v[id] = n;
      else delete this.v[id];
    }
  }
  // (livesync.js guard) A guest changes only what they sold
  guestKey(id, pid) { return typeof id === 'string' && id.endsWith(`|${String(pid).replace(/[|\u0000-\u001f]/gu, '').slice(0, 80)}`); }

  // (livesync.js guard) May that guest's change stand? f: null, a new key (val: { n }); or a field of it (val, as it would be; el,
  // the element as the changes of the same message leave it). Within what one can sell in a day; what is refused goes back
  guestMay(id, f, val, pid, el) {
    if (!validKey(id) || !this.guestKey(id, pid) || (f !== null && f !== 'n')) return false;
    const [d, , item] = id.split('|'), day = +d, n = f === null ? val?.n : val, was = f === null ? 0 : units(el?.n);
    if (!own(ITEMS, item) || Math.abs(day - this.today) > 1) return false;
    if (!Number.isInteger(n) || n < 1 || n < was || n > Math.max(was, KEY_UNITS)) return false;
    let all = 0, keys = 0;
    for (const k in this.v) if (dayOf(k) === day && this.guestKey(k, pid)) { all += this.v[k]; keys++; }
    // (let through in this same message, and not in the record yet)
    const q = `${day}|${pid}`, S = this.said.get(q) || { n: 0, k: 0 }, fresh = f === null ? 1 : 0;
    if (all + S.n + n - was > DAY_UNITS || keys + S.k + fresh > DAY_KEYS) return false;
    S.n += n - was; S.k += fresh;
    this.said.set(q, S);
    return true;
  }

  // How much of it that shop has taken lately, by everybody: today's whole, the days before less (each of the others' up to
  // OTHERS_OVER past the free ones; one's own, all of it)
  load(shop, id) {
    if (!GLUT_ON || !shop || !id) return 0;
    const d = this.today, tail = `|${shop}|${id}|`, me = this.who, by = this.by, most = freeUnits(id) + OTHERS_OVER;
    let L = 0;
    by.clear();
    for (const k in this.v) {
      const at = k.indexOf(tail);
      if (at < 0 || !counts(k, d)) continue;
      const n = this.v[k] * AGE_K[ageOf(k, d)], who = k.slice(at + tail.length);
      if (who === me) L += n; else by.set(who, (by.get(who) || 0) + n);
    }
    for (const n of by.values()) L += Math.min(most, n);
    return L;
  }
  // What is paid for one at p (its usual price), with `load` taken already: from FREE units on, STEP less each
  unitAt(id, p, load) {
    if (!GLUT_ON || !(p > 0)) return p;
    const over = load + 1 - freeUnits(id);
    return over <= 0 ? p : Math.max(1, Math.round(p * Math.max(FLOOR, 1 - STEP * over)));
  }
  // The next one's price there
  unit(shop, id, p) { return this.unitAt(id, p, this.load(shop, id)); }
  // n of them at once: each one less than the one before, once it is past the free ones
  total(shop, id, p, n) {
    const L = this.load(shop, id);
    let sum = 0;
    for (let i = 0; i < n; i++) sum += this.unitAt(id, p, L + i);
    return sum;
  }
  // Does that shop have plenty of it today? (the next one pays less than its usual price)
  glutted(shop, id) { return GLUT_ON && this.load(shop, id) + 1 > freeUnits(id); }
  // n sold there now, by this player
  add(shop, id, n) {
    if (!GLUT_ON || !shop || !id || !(n > 0)) return;
    const k = `${this.today}|${shop}|${id}|${this.who}`;
    if (!validKey(k)) return;
    this.v[k] = Math.min(N_MAX, (own(this.v, k) ? this.v[k] : 0) + Math.round(n));
  }
  // (an op, or a test) Forget everything sold
  clear() { if (this.decides()) this.v = {}; }
  update(dt) {
    if ((this.t -= dt) > 0) return;
    this.t = PRUNE_S;
    if (!this.decides()) return;   // (whoever runs the world clears the old days; a guest gets them dropped)
    const d = this.today;
    let n = 0;
    for (const k in this.v) { if (counts(k, d)) n++; else delete this.v[k]; }
    if (n > KEPT) for (const k of Object.keys(this.v).sort((a, b) => dayOf(a) - dayOf(b)).slice(0, n - KEPT)) delete this.v[k];
  }
}
