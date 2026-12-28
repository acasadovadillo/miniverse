// The bank: a home or a vehicle paid by instalments, as in Spain in 2026 (the user's rule: a real economy, realprices.js). Whoever
// has not the whole price, but has the down payment, is offered it where the thing is sold (offerOf, take): the house of the inn's
// lodger (game.js buyHouse), a cottage or a plot (lots.js), a house in a town (hamlethouses.js), a flat (cityflats.js) and a car
// (cardealer.js).
//   - KINDS: the part paid at once, the yearly rate and the months. A home: 80 % lent, at 3.03 % over 25 years (the average of the
//     new mortgages, INE, 2026); a vehicle, at 7.59 % (the average of the new consumer loans, Bank of Spain, 2026) over 6 years.
//   - The instalment is the same every month (French amortization), and is taken MONTH days after the last one. What cannot be
//     paid is owed: from then on the bank keeps KEEP of whatever comes in until it is settled, and lends nothing more meanwhile.
//   - Selling the thing back pays first what is left of its loan (sold). Any loan can be paid off early, whole, with no charge: at
//     the notary's and in the phone's Bank (rows, payOff).
// Each player's own, in their save: loans { list: [{ id, k, ref (what was bought), nm, p (the capital left), fee, n (instalments
// left), due (the day of the next), o (owed) }], seen }. Nothing of it is sent.
// ?prestamos=0: nobody lends; a loan already taken is still paid.
import { t } from './i18n.js';
import { hud } from './ui/hud.js';
import { Audio } from './audio.js';
import { apagada } from './opciones.js';

export const LOANS_ON = !apagada('prestamos');
export const KINDS = { home: { down: 0.2, rate: 0.0303, months: 300 }, car: { down: 0.2, rate: 0.0759, months: 72 } };
export const LEAST = 300000, MOST = 3, MONTH = 30, KEEP = 0.3;   // the smallest price financed (cents); loans at once; days; the part of the income kept
const num = Number.isFinite, isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);

// What a price comes to: { down, fee, n, total (all that is paid in the end) }
export function termsOf(kind, price) {
  const K = KINDS[kind], down = Math.ceil(price * K.down / 100) * 100, i = K.rate / 12, p = price - down;
  const fee = Math.max(1, Math.round(p * i / (1 - (1 + i) ** -K.months)));
  return { down, p, fee, n: K.months, total: down + fee * K.months };
}
// One instalment of a loan: the interest of the month and the rest of it off the capital. → what it is
export function instalment(L) {
  const i = Math.round(L.p * KINDS[L.k].rate / 12), all = L.p + i, pay = L.n <= 1 ? all : Math.min(L.fee, all);
  L.p = all - pay; L.n = L.p > 0 ? L.n - 1 : 0; L.due += MONTH;
  return pay;
}
function readLoan(v) {
  if (!isMap(v) || !KINDS[v.k] || ![v.p, v.fee, v.n, v.due].every(num) || v.p < 0 || v.fee <= 0) return null;
  return { id: v.id | 0, k: v.k, ref: String(v.ref || '').slice(0, 60), nm: String(v.nm || '').slice(0, 60), p: Math.min(1e11, Math.round(v.p)), fee: Math.round(v.fee), n: Math.max(0, Math.min(400, Math.round(v.n))), due: Math.round(v.due), o: num(v.o) && v.o > 0 ? Math.round(v.o) : 0 };
}

export class Loans {
  constructor(game) { this.game = game; this.list = []; this.seen = false; this.day = undefined; }
  reset(save) {
    const s = isMap(save?.loans) ? save.loans : {};
    this.list = (Array.isArray(s.list) ? s.list : []).map(readLoan).filter(Boolean); this.seen = !!s.seen; this.day = undefined;
  }
  save(out) { if (this.list.length || this.seen) out.loans = { list: this.list.map(L => ({ ...L })), ...(this.seen && { seen: 1 }) }; }
  get today() { return this.game.days?.realDay ?? 0; }
  get owed() { return this.list.reduce((s, L) => s + L.o, 0); }
  // ---------- taking one ----------
  // The offer for a thing one cannot pay whole: its terms, or null (nobody lends that, nor to whom owes, nor without the down payment)
  offerOf(kind, price) {
    const g = this.game;
    if (!LOANS_ON || !g.player || price < LEAST || this.owed > 0 || this.list.length >= MOST) return null;
    const T = termsOf(kind, price);
    return g.money >= T.down ? T : null;
  }
  // Its option in a list of answers. (Only shown when it can be taken: whoever lacks the down payment is told how much it is: tell)
  label(T) { this.seen = true; return t('loan.option', { down: T.down, fee: T.fee, y: Math.round(T.n / 12) }); }
  tell(kind, price) { return LOANS_ON && price >= LEAST && !this.owed && this.list.length < MOST ? t('loan.down', { down: termsOf(kind, price).down }) : ''; }
  // Taken: the bank's part comes in, so that the seller is paid the whole price as ever. → the loan (undo it if the sale fails)
  take(kind, ref, nm, price) {
    const T = this.offerOf(kind, price);
    if (!T) return null;
    const L = { id: 1 + Math.max(0, ...this.list.map(x => x.id)), k: kind, ref, nm: nm.slice(0, 60), p: T.p, fee: T.fee, n: T.n, due: this.today + MONTH, o: 0 };
    this.list.push(L); this.cash(T.p);
    return L;
  }
  undo(L) { const i = this.list.indexOf(L); if (i < 0) return; this.list.splice(i, 1); this.cash(-L.p); }
  done(L) { if (L) hud.toast(t('loan.taken', { fee: L.fee, n: L.n }), 'info'); }
  // (the bank's money, not earned: outside the statistics)
  cash(n) { const g = this.game; g.money = Math.max(0, g.money + n); hud.money(g.money); }
  // ---------- paying ----------
  update() {
    const day = this.today;
    if (this.day === day || !this.game.player) return;
    this.day = day;
    const g = this.game;
    for (const L of this.list.slice()) {
      let due = 0, k = 0;
      while (L.p > 0 && L.due <= day && k++ < 24) due += instalment(L);
      if (!due) continue;
      const pay = Math.min(due, g.money);
      if (pay) this.cash(-pay);
      L.o += due - pay;
      hud.toast(t(L.o ? 'loan.missed' : L.p > 0 ? 'loan.paid' : 'loan.finished', { n: L.o || pay, name: L.nm }), L.o ? 'warn' : 'info');
    }
    this.tidy();
  }
  // (what comes in, while something is owed: game.js addMoney) → what the bank keeps of it
  withhold(n) {
    let kept = Math.min(this.owed, Math.floor(n * KEEP));
    const all = kept;
    for (const L of this.list) { const q = Math.min(L.o, kept); L.o -= q; kept -= q; }
    if (all) this.tidy();
    return all;
  }
  tidy() { this.list = this.list.filter(L => L.p > 0 || L.o > 0); }
  left(L) { return L.p + L.o; }
  // All of one, paid now. → true if it was
  payOff(id) {
    const g = this.game, L = this.list.find(x => x.id === id), n = L ? this.left(L) : 0;
    if (!L || g.money < n) return false;
    this.cash(-n); this.list.splice(this.list.indexOf(L), 1);
    hud.toast(t('loan.cleared', { name: L.nm }), 'good'); Audio.coin?.(); g.onSave?.();
    return true;
  }
  // The thing was sold back for n: its loan is paid first with it. → what is left for whoever sold it
  sold(ref, n) {
    for (const L of this.list.filter(x => x.ref === ref)) {
      const q = Math.min(n, this.left(L)), o = Math.min(L.o, q);
      L.o -= o; L.p -= q - o; n -= q;
      hud.toast(t(this.left(L) ? 'loan.part' : 'loan.cleared', { n: q, left: this.left(L), name: L.nm }), 'info');
    }
    this.tidy();
    return n;
  }
  // The loans one has, at a desk: each of them, and paying one off
  async desk(who) {
    this.seen = true;
    if (!this.list.length) { await hud.say(who, [t('loan.none')]); return; }
    const g = this.game, line = L => t(L.o ? 'loan.line_owed' : 'loan.line', { name: L.nm, left: this.left(L), fee: L.fee, n: L.n, o: L.o, d: Math.max(0, L.due - this.today) });
    const i = await hud.ask(who, this.list.map(line).join(' '), [...this.list.map(L => t('loan.pay_off', { name: L.nm, n: this.left(L) })), t('npc.nilo.not_now')]), L = this.list[i];
    if (!L) return;
    if (!this.payOff(L.id)) { Audio.error?.(); await hud.say(who, [t('loan.poor', { n: this.left(L), have: g.money })]); }
  }
}
