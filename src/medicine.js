// Medicines (ROADMAP FASE 3 Medicina, the switch medicinas): a painkiller and an antibiotic, bought at Rosa's stall and
// taken like food (the hand, the bag, or the health panel, key O). The game's clock is the real one, so the hours are real.
//   - painkiller: for PK.dur the pain is felt less (wounds.js pain: the mood, the aim, a bad hurt), and a hurt leg limps
//     less (legSlow, posture). A broken leg still cannot run. Taken again within PK.gap, or more than PK.day in a day, it
//     upsets the stomach for PK.upset (a bad mood reason, and a little hunger lost to the nausea).
//   - antibiotic: a course of AB.course doses, one every AB.gap at least (sooner is refused) and AB.cover at most (later,
//     the course starts again). While a dose covers you an infection stops growing and fades (AB_CLEAR an hour), and the
//     water illness (dysentery: nutrition.js poison, src 'water') runs out twice as fast; a dose also cuts what is left of
//     it. A finished course marks the wounds (w.ab) so a leftover infection keeps fading. Food poisoning (toxins) is not
//     helped. Per player, in the save (combat.js out.med); ?medicinas=0: nothing of this (the items do nothing).
// Contract: Medicine(game) on combat.med; take(id, slot) → '' or the reason key; painK(); limpK(); covered(); upsetNow();
// update(dt); status(); save(); reset(save); clear()
import { t } from './i18n.js';
import { apagada } from './opciones.js';

const HOUR = 3600, DAY = 24 * HOUR;
const PK = { dur: 4 * HOUR, gap: 4 * HOUR, day: 3, upset: 3 * HOUR };
const PK_PAIN = 0.4, PK_LIMP = 0.5;   // × the pain felt while it works; × a wound's limp
const AB = { gap: 6 * HOUR, cover: 12 * HOUR, course: 3 };
export const AB_CLEAR = 0.12;          // of an infection, an hour, while covered (wounds.js)
export const MED_ITEMS = ['painkiller', 'antibiotic'];
const now = () => Date.now() / 1000;

export class Medicine {
  constructor(game) { this.game = game; this.off = apagada('medicinas'); this.clear(); }
  clear() { this.pk = 0; this.pkd = []; this.upset = 0; this.ab = 0; this.abn = 0; this.told = 0; this.tick = 0; }
  save() { return { p: Math.round(this.pk), d: this.pkd.map(Math.round), u: Math.round(this.upset), a: Math.round(this.ab), n: this.abn }; }
  reset(s) {
    this.clear();
    if (!s) return;
    if (Number.isFinite(s.p)) this.pk = s.p;
    if (Array.isArray(s.d)) this.pkd = s.d.filter(Number.isFinite).slice(-8);
    if (Number.isFinite(s.u)) this.upset = s.u;
    if (Number.isFinite(s.a)) this.ab = s.a;
    if (Number.isFinite(s.n)) this.abn = Math.max(0, Math.min(AB.course, s.n | 0));
  }
  // ---- what the body reads ----
  relief() { return !this.off && now() < this.pk; }
  painK() { return this.relief() ? PK_PAIN : 1; }
  limpK() { return this.relief() ? PK_LIMP : 1; }
  covered() { return !this.off && this.abn > 0 && now() - this.ab < AB.cover; }
  upsetNow() { return !this.off && now() < this.upset; }
  // ---- taking one ----
  // id: 'painkiller' or 'antibiotic'; slot: the inventory slot it is in (else any). '' when taken; else why not (said)
  take(id, slot) {
    const g = this.game, inv = g.inv;
    if (!MED_ITEMS.includes(id) || !inv) return 'no';
    const has = Number.isInteger(slot) ? inv.slots[slot]?.id === id : inv.count(id) > 0;
    if (!has) return 'missing';
    const why = this.off || !g.combat?.survival ? 'med.no_effect' : id === 'painkiller' ? this.painkiller() : this.antibiotic();
    if (why) { this.say(why, '#ffb0a0'); return why; }
    g.gather?.gesture?.('bite', id);
    if (Number.isInteger(slot)) inv.take(slot, 1); else { inv.remove(id, 1); inv.changed?.(); }
    return '';
  }
  painkiller() {
    const W = this.game.combat?.wounds;
    if (!W?.list.length) return 'med.pk.no_pain';
    const T = now();
    this.pkd = this.pkd.filter(d => T - d < DAY);
    const last = this.pkd[this.pkd.length - 1] || 0, over = T - last < PK.gap || this.pkd.length >= PK.day;
    this.pkd.push(T);
    this.pk = T + PK.dur;
    if (over) {
      this.upset = T + PK.upset;
      const C = this.game.combat;
      if (C.hunger > 0) { C.hunger = Math.max(0, C.hunger - 2); C.paint?.(); }   // (the nausea)
      this.say('med.pk.upset', '#ffe0a0');
    } else this.say('med.pk.taken', '#c8f0c8');
    return '';
  }
  antibiotic() {
    const C = this.game.combat, W = C?.wounds, P = C?.nutri?.poison, T = now();
    const need = W?.list.some(w => w.g || (w.i || 0) > 0) || P?.src === 'water' || (this.abn > 0 && this.abn < AB.course && T - this.ab < AB.cover);
    if (!need) return 'med.ab.no_need';
    if (this.abn > 0 && T - this.ab < AB.gap) return 'med.ab.too_soon';
    if (this.abn > 0 && (T - this.ab >= AB.cover || this.abn >= AB.course)) this.abn = 0;   // (the course broken, or a new one)
    this.abn++; this.ab = T; this.told = 0;
    if (P?.src === 'water') { P.left *= 0.6; P.sev = Math.max(0.2, P.sev - 0.2); }
    if (this.abn >= AB.course) {
      for (const w of W?.list || []) if (w.g || (w.i || 0) > 0) { w.g = 0; w.ab = 1; }
      this.say('med.ab.done', '#c8f0c8');
    } else this.say('med.ab.dose', '#c8f0c8', { n: this.abn, of: AB.course });
    return '';
  }
  // ---- time ----
  update(dt) {
    if (this.off) return;
    const C = this.game.combat, P = C?.nutri?.poison;
    if (P?.src === 'water' && this.covered()) P.left -= dt;   // (twice as fast: nutrition.js takes the other dt)
    if ((this.tick += dt) < 5) return;
    this.tick = 0;
    // the next dose of a course: said once when it is due
    if (this.abn > 0 && this.abn < AB.course && !this.told) {
      const since = now() - this.ab;
      if (since >= AB.gap) { this.told = 1; this.say(since < AB.cover ? 'med.ab.due' : 'med.ab.broken', '#ffe0a0'); }
    }
  }
  // What the health panel shows: null, or { pk: minutes left of relief, ab: [doses, of, covered], upset }
  status() {
    if (this.off) return null;
    const T = now(), pk = this.pk > T ? Math.ceil((this.pk - T) / 60) : 0, ab = this.abn > 0 && T - this.ab < AB.cover ? this.abn : 0;
    if (!pk && !ab && !this.upsetNow()) return null;
    return { pk, ab, of: AB.course, next: ab && ab < AB.course ? Math.max(0, Math.ceil((this.ab + AB.gap - T) / 60)) : 0, upset: this.upsetNow() };
  }
  say(key, col = '#ffe0a0', p) { this.game.gather?.float(t(key, p), col); }
}
