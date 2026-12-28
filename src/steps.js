// First steps: what Nilo used to tell all at once, one by one. At the top left shows what comes next, with a
// hint and what is missing; on doing it there is a reward and the next one shows, until one has a bench, a bed and a
// garden. It belongs to each player, not to the world. What is counted (bushes, trees…) is counted from when that step
// starts. Games from before this existed do not get it, but in the journal (J) it can be gone over again, without
// rewards by then.
import { CROPS } from './items.js';
import { seedOf } from './cropdata.js';
import { inTavern } from './world/village.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { Profile } from './accounts.js';
import { t, getLang } from './i18n.js';

const $ = id => document.getElementById(id);
// Seeds of something that grows now (in winter, the first of the winter crops: the broad beans)
const seedNow = g => { const c = Object.keys(CROPS).find(id => CROPS[id].seasons.includes(g.days.season)); return c ? seedOf(c) : null; };

// id, what must be done and a hint. It is met with stat + need (how many more than when the step started), or with
// done(g). money and items: the reward (items may depend on the moment). skip(g): this step cannot be done now
// (their texts: steps.<id> and steps.<id>.hint in the language files, read when shown)
export const STEPS = [
  { id: 'nilo', done: g => g.craft.taught.has('banco'), money: 2000 },
  { id: 'segar', stat: 'segados', need: 3, money: 3000, items: [['fibra', 4]] },
  { id: 'mochila', done: g => g.inv.equip.espalda?.id === 'mochila', money: 5000 },
  { id: 'talar', stat: 'talados', need: 1, money: 2000 },
  { id: 'tablas', done: g => g.inv.count('tablas') >= 6, money: 2000 },
  { id: 'picar', stat: 'picados', need: 1, money: 2000 },
  { id: 'taller', done: g => inTavern(g.player.x, g.player.y), money: 2000 },
  { id: 'banco', stat: 'estaciones', need: 1, money: 6000 },
  { id: 'obra', stat: 'obra', need: 4, money: 4000, skip: g => !g.plans?.on },
  { id: 'dormir', stat: 'dormido', need: 1, money: 3000 },
  { id: 'labrar', stat: 'labrados', need: 3, money: 4000, items: g => { const s = seedNow(g); return s ? [[s, 3]] : []; } },
  { id: 'sembrar', stat: 'sembrados', need: 1, money: 4000, skip: g => !seedNow(g) },
];
// (what is saved counts the steps: the ones from 'obra' on moved one place when it came. V says which count it is)
const V = 2, NEW_AT = STEPS.findIndex(s => s.id === 'obra');
// (inn: lodged at the inn, with no house: the bed is the room's, inn.js)
export const STEP_CTX = { inn: false };
// (a hint's _touch version, where there is one, on a phone: the buttons by their names instead of the keys and the cursor)
const touchText = k => { if (typeof document === 'undefined' || !document.body?.classList.contains('mobile')) return t(k); const v = t(k + '_touch'); return v === k + '_touch' ? t(k) : v; };
for (const st of STEPS) Object.defineProperties(st, { text: { get: () => t(`steps.${st.id}`), enumerable: true }, hint: { get: () => touchText(`steps.${st.id}.hint${STEP_CTX.inn && st.id === 'dormir' ? '_inn' : ''}`), enumerable: true } });

export class Steps {
  constructor(game) {
    this.game = game;
    this.i = 0;           // the step it is on (STEPS.length: finished)
    this.base = null;     // how much of what is counted there was when this step started
    this.pay = true;      // whether they give a reward (going over them again, no)
    this.t = 0;
    this.shown = null;
    $('quest-x')?.addEventListener('click', e => { e.stopPropagation(); if (this.over && this.game.guide?.box()) this.game.guide.askLeave(); else this.askLeave(); });
  }
  get over() { return this.i >= STEPS.length; }
  get step() { return STEPS[this.i]; }
  reset(save) {
    const s = save.steps;
    if (s) { this.i = Math.min((s.v || 1) < V && s.i >= NEW_AT ? s.i + 1 : s.i, STEPS.length); this.base = s.base ?? null; this.pay = s.pay !== false; }
    else { this.i = save.inventory ? STEPS.length : 0; this.base = null; this.pay = !save.inventory; }   // (a game from before this: they already know how to play)
    this.shown = null;
    this.paint();
  }
  save(out) { out.steps = { i: this.i, base: this.base, pay: this.pay, v: V }; }
  // How far this step has gone: [done, out of how many] (if it is one of those that are counted)
  progress(st = this.step) {
    const g = this.game;
    if (!st?.stat) return null;
    return [Math.min(st.need, g.stats.get(st.stat) - (this.base ?? 0)), st.need];
  }
  update(dt) {
    const g = this.game;
    if (!g.player || g.mode !== 'play' || Profile.server) return;
    if ((this.t += dt) < 0.25) return;
    this.t = 0;
    if (this.over) this.paint(); else this.check();   // (over, its place is the site's: plans.js line)
  }
  // Checks whether the current step is done and, if so, moves to the next. Those that cannot be done now are skipped
  check() {
    const g = this.game;
    for (let n = 0; n <= STEPS.length && !this.over; n++) {
      const st = this.step;
      if (st.skip?.(g)) { this.next(); continue; }
      if (st.stat && this.base === null) this.base = g.stats.get(st.stat);
      const p = this.progress(st);
      if (!(st.stat ? p[0] >= p[1] : st.done(g))) break;
      this.complete(st);
    }
    this.paint();
  }
  complete(st) {
    const g = this.game, items = typeof st.items === 'function' ? st.items(g) : st.items || [];
    if (this.pay) {
      if (st.money) g.addMoney(st.money);
      for (const [id, n] of items) { const left = g.inv.add(id, n); if (left) g.gather.throwOut(id, left); }
      Audio.unlock();
    }
    hud.toast(t('steps.done', { what: st.text, money: this.pay && st.money ? st.money : 0 }), 'good');
    this.next();
    if (this.over) { hud.toast(t('steps.over'), 'good'); g.onSave?.(); }
  }
  next() { this.i++; this.base = null; }
  // Starting again from the journal (without rewards by then)
  restart() { this.i = 0; this.base = null; this.pay = false; this.shown = null; this.paint(); }
  leave() { this.i = STEPS.length; this.base = null; this.shown = null; this.paint(); }
  async askLeave() {
    const g = this.game;
    if (g.busy || hud.dialogOpen) return;
    g.busy = true;
    const pick = await hud.ask(t('journal.tab.steps'), t('steps.leave'), [t('steps.leave.yes'), t('steps.leave.no')]);
    g.busy = false;
    if (pick === 0) this.leave();
  }
  // What is seen at the top left (the page is only touched if it has changed)
  paint() {
    const el = $('quest');
    if (!el) return;
    // (with the steps done, the job you are in, or the building site around: what is left and what is missing)
    const job = this.over && !Profile.server ? this.game.missions?.line() || '' : '', G = this.over && !job && !Profile.server ? this.game.guide?.box() : null;   // (a mission of guide.js: after the job in hand, before the rest)
    if (G) {
      if (G.key === this.shown) return;
      this.shown = G.key; el.hidden = false; el.classList.remove('site');
      $('quest-title').textContent = G.title; $('quest-text').textContent = G.text; $('quest-hint').textContent = G.hint;
      return;
    }
    const site = job || this.over && !Profile.server ? this.game.missions?.line() || this.game.works?.line() || this.game.plans?.line() || this.game.tale?.line() || '' : '';
    const st = this.step, p = st && this.progress(st), hide = (this.over && !site) || Profile.server;
    const key = hide ? '' : site || `${this.i}|${p || ''}|${getLang()}`;   // (and the language: it follows a switch)
    if (key === this.shown) return;
    this.shown = key;
    el.hidden = hide;
    el.classList.toggle('site', !!site);
    if (hide) return;
    if (site) { $('quest-title').textContent = ''; $('quest-text').textContent = site; $('quest-hint').textContent = ''; return; }
    $('quest-title').textContent = t('steps.title', { n: this.i + 1, total: STEPS.length });
    $('quest-text').textContent = st.text + (p ? ` (${Math.max(0, p[0])}/${p[1]})` : '');
    $('quest-hint').textContent = this.hintOf(st);
  }
  // A step's hint: felling, with the weight inventory (the default: carry.js), says what to do with the log it leaves
  hintOf(st) { return st.id === 'talar' && this.game.carry?.bigNow ? t('steps.fell_carry') : st.hint; }
  journal() {
    const rows = STEPS.map((st, i) => `<div class="j-row ach ${i < this.i ? 'done' : ''}"><b>${i < this.i ? '✓' : i === this.i ? '▸' : '·'} ${st.text}</b><small>${this.hintOf(st)}</small></div>`).join('');
    return `<p class="j-note">${this.over ? t('steps.finished') : t('steps.at', { n: this.i + 1, total: STEPS.length })} <button type="button" class="btn" data-steps-restart style="width:auto;display:inline-block;margin:0 0 0 8px;padding:2px 10px;font-size:14px">${t('steps.again')}</button></p>${rows}`;
  }
}
