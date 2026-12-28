// A stranger's errand in parts (PENDIENTES.md #17). A pilgrim or a pedlar on the road, once a day, asks a favour: a sealed letter
// for a neighbour of the village. That one reads it and gives you a parcel for another neighbour; the other one pays you what
// the stranger left with them. Three steps, each in a talk (travellers.js offers it; the neighbours' talk options here). The
// letter and the parcel are items (sealed_letter, small_parcel): lost, the step cannot be done and the errand is dropped
// with a word. State in the save (stranger): { step: 1 | 2, a, b, day }; one finished or dropped a day.
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { talkOptions } from './talk.js';
import { ihash } from './util.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';

const WHO = ['rosa', 'bruno', 'ines', 'eusebio', 'dani', 'anselmo'], PAY = [3000, 6000];
const realDay = g => g.days?.realDay ?? Math.floor(Date.now() / 864e5);
const nameOf = id => PEOPLE[id]?.name || id;

export class StrangerJob {
  constructor(game) { this.game = game; this.v = null; this.done = -1; }
  reset(save) { const s = save.stranger; this.v = s?.step ? { ...s } : null; this.done = s?.done ?? -1; }
  save(out) { out.stranger = { ...(this.v || {}), done: this.done }; }
  canOffer() { return !this.v && this.done !== realDay(this.game); }
  // (travellers.js) The stranger asks: yes takes the letter
  async offer(T, e) {
    const g = this.game, talk = g.talk, day = realDay(g), s = e.slot?.seed * 1e6 | 0;
    const i = Math.floor(ihash(day, s, 31) * WHO.length), a = WHO[i], b = WHO[(i + 1 + Math.floor(ihash(day, s, 32) * (WHO.length - 1))) % WHO.length];
    await talk.say(T.id, [t('stranger.ask', { a: nameOf(a) })]);
    const k = await talk.menu(T, [{ id: 'yes', text: t('stranger.yes') }, { id: 'no', text: t('stranger.no') }]);
    if (k !== 'yes' || !T.live) return;
    if (g.inv.add('sealed_letter', 1)) { Audio.error?.(); await talk.say(T.id, [t('stranger.no_room')]); return; }
    this.v = { step: 1, a, b, day };
    Audio.pickup?.();
    await talk.say(T.id, [t('stranger.thanks', { a: nameOf(a) })]);
    g.onSave?.();
  }
  drop(c, key) { this.v = null; this.done = realDay(this.game); this.game.onSave?.(); return c.talk.say(c.id, [t(key)]); }
  async step(c) {
    const g = this.game, v = this.v;
    if (v.step === 1) {
      if (!g.inv.count('sealed_letter')) return this.drop(c, 'stranger.lost_letter');
      // (the parcel goes where the letter was: given for it, hand to hand)
      const i = g.inv.slots.findIndex(s => s?.id === 'sealed_letter');
      g.inv.slots[i] = { id: 'small_parcel', n: 1 };
      g.inv.changed();
      this.v = { ...v, step: 2 };
      Audio.pickup?.(); g.onSave?.();
      return c.talk.say(c.id, [t('stranger.read', { b: nameOf(v.b) })]);
    }
    if (!g.inv.count('small_parcel')) return this.drop(c, 'stranger.lost_parcel');
    g.inv.remove('small_parcel', 1);
    const pay = PAY[0] + Math.floor(Math.random() * (PAY[1] - PAY[0] + 1));
    g.addMoney(pay);
    g.neighbors.addPoints(c.id, 20);
    this.v = null; this.done = realDay(g);
    Audio.unlock?.(); g.onSave?.();
    return c.talk.say(c.id, [t('stranger.paid', { n: pay })]);
  }
}

talkOptions.add({
  id: 'stranger_errand', order: 41,
  when: c => { const v = c.game.stranger?.v; return !c.cold && !!v && c.id === (v.step === 1 ? v.a : v.b); },
  label: c => t(c.game.stranger.v.step === 1 ? 'stranger.opt_letter' : 'stranger.opt_parcel'),
  run: c => c.game.stranger.step(c),
});
