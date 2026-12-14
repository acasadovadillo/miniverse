// The main story (ROADMAP «Historia principal seria»): chapter 1, «The empty house». Grounded, no magic. Twelve years ago Tomás
// Ferrer, the boat carpenter who lived in the house north of the square (the one Anselmo sells), vanished on a Thursday night;
// his boat was found adrift off the lighthouse and the village says the sea took him, him and his debts. A letter that never
// reached him, his sister's sea chest in a hamlet and his ledger under the lighthouse say otherwise: he carried crates for his
// creditor at the cove, found what was in them and meant to tell the guard. Someone in Brotes still answers the boats.
//
// Per player, local (nothing shared, nothing placed in the world). Steps (STEPS, English ids): talk to Anselmo, Marta and
// Bruno (a talk option with each, talk.js talkOptions), reach the nearest hamlet and open the chest there, show the letter
// to Ramiro, and reach the nearest lighthouse after dark. Each step: its objective (the quest line, steps.js; the journal's
// Story page) and its place (missions.js goal: the gold mark and the maps; the journal's «Mark the way»: route.js).
// It starts on its own after Anselmo's first errand or the second day. A neighbour that is not in this world (the law office
// or the tavern regulars not there) is skipped.
// Switch: historia (?historia=0: nothing starts, is shown or offered; a chapter of a save is kept as it is)
// Save: out.tale = { step, docs: [ids read], since, hamlet?: { x, y, key, kind, name }, light?: { x, y, key, kind, name } }
import { talkOptions } from './talk.js';
import { CENTER, TAVERN, DOCK } from './world/village.js';
import { nearX } from './world/planet.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t, tHtml } from './i18n.js';
import { apagada } from './opciones.js';
import { reportFault } from './faults.js';

const ON = !apagada('historia');
export const STEPS = ['anselmo', 'marta', 'bruno', 'hamlet', 'chest', 'ramiro', 'lighthouse'];
const TALKS = { anselmo: 'anselmo', marta: 'marta', bruno: 'bruno', ramiro: 'ramiro' };   // (step → the neighbour to talk to)
const DOCS = ['notary', 'sister', 'ledger'];
const HAMLET_R = 16, LIGHT_R = 14, SEARCH_R = 4000, CHECK_S = 0.5, START_DAYS = 2, LINE_S = 12;
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const okPlace = v => isMap(v) && Number.isFinite(v.x) && Number.isFinite(v.y);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class MainStory {
  constructor(game) { this.game = game; this.on = ON; this.reset({}); }
  reset(save) {
    const s = isMap(save?.tale) ? save.tale : null;
    this.raw = s;   // (kept as it came: with the switch off it is written back untouched)
    this.step = s && (STEPS.includes(s.step) || s.step === 'done') ? s.step : null;
    this.docs = Array.isArray(s?.docs) ? s.docs.filter(d => DOCS.includes(d)) : [];
    this.since = Number.isFinite(s?.since) ? s.since : null;
    this.hamlet = okPlace(s?.hamlet) ? { ...s.hamlet } : null;
    this.light = okPlace(s?.light) ? { ...s.light } : null;
    this.checkT = 0; this.sayT = -Infinity; this.busy = false; this.near = false;
  }
  save(out) {
    if (!this.on) { if (this.raw) out.tale = this.raw; return; }
    if (!this.step) { if (this.since !== null) out.tale = { since: this.since }; return; }   // (when you came: the days before it starts)
    out.tale = { step: this.step, docs: [...this.docs], since: this.since, ...(this.hamlet && { hamlet: this.hamlet }), ...(this.light && { light: this.light }) };
  }
  get active() { return this.on && !!this.step && this.step !== 'done'; }
  here(id) { return !!this.game.neighbors?.people.some(n => n.id === id); }
  // The step after one, skipping a talk with a neighbour who is not in this world
  after(step) {
    for (let i = STEPS.indexOf(step) + 1; i < STEPS.length; i++) { const s = STEPS[i], who = TALKS[s]; if (!who || this.here(who)) return s; }
    return 'done';
  }
  go(step, quiet = false) {
    const g = this.game;
    this.step = step; this.sayT = g.time; this.near = false;
    if (step === 'hamlet' && !this.hamlet) this.hamlet = this.findPlace(['aldea'], CENTER, 'hamlet');
    if (step === 'lighthouse' && !this.light) this.light = this.findPlace(['faro'], this.hamlet || CENTER, 'light') || this.findPlace(['barco'], CENTER, 'light');
    if (step === 'done') { Audio.unlock(); hud.toast(t('tale.end'), 'good'); }
    else if (quiet) hud.toast(t('tale.start'), 'good');
    else { Audio.blip(); hud.toast(t('tale.new_goal', { goal: this.goalText() }), 'social'); }
    const R = g.route;
    if (R?.active && R.target?.id === 'tale') { if (step === 'done') R.clear('user'); else this.markWay(); }
    g.smartHud?.want?.('journal');
    g.onSave?.();
  }
  findPlace(kinds, from, what) {
    const P = this.game.places;
    let p = null;
    try { p = P?.nearest?.(from.x, from.y, kinds, SEARCH_R) || P?.nearest?.(from.x, from.y, kinds, SEARCH_R * 2) || null; } catch (e) { reportFault(e, `MainStory.${what}`); }
    return p ? { x: p.x, y: p.y, key: p.key, kind: p.kind, name: String(P.nameOf(p) || '') } : null;
  }
  read(id) {
    if (!this.docs.includes(id)) { this.docs.push(id); this.game.onSave?.(); }
    return hud.say(t(`tale.doc.${id}.title`), t(`tale.doc.${id}`).split(' | '));
  }
  placeName(v) { return !v?.name ? t('tale.somewhere') : typeof v.kind === 'string' && v.kind ? t(`place.title.${v.kind}`, { name: v.name }) : v.name; }
  goalText() { return t(`tale.goal.${this.step}`, { hamlet: this.placeName(this.hamlet), light: this.placeName(this.light) }); }

  // ---------- where it sends you ----------
  goal() {
    const g = this.game;
    if (!this.active || g.scene !== g.world) return null;
    const who = TALKS[this.step];
    if (who) {
      const n = g.neighbors?.people.find(q => q.id === who);
      if (n && !n.hidden && Number.isFinite(n.x)) return { x: n.x, y: n.y };
      return { x: (TAVERN.x0 + TAVERN.x1) / 2, y: TAVERN.y1 + 0.5 };
    }
    if (this.step === 'hamlet' || this.step === 'chest') return this.hamlet ? { x: this.hamlet.x, y: this.hamlet.y } : { x: CENTER.x, y: CENTER.y };
    return this.light ? { x: this.light.x, y: this.light.y } : { x: (DOCK.x0 + DOCK.x1) / 2, y: DOCK.y1 };
  }
  markWay() {
    const G = this.goal(), R = this.game.route;
    if (G && R) R.set({ x: G.x, y: G.y, kind: 'mission', id: 'tale', name: t('tale.title') });
  }
  // (steps.js) The quest line: a while after each step, or always with the full interface
  line() {
    const g = this.game;
    if (!this.active || Profile.server) return '';
    if (g.smartHud && !g.smartHud.showAll && g.time - this.sayT > LINE_S) return '';
    return `${t('tale.title')}: ${this.goalText()}`;
  }

  // ---------- each frame (twice a second): the start, and the places reached ----------
  update(dt) {
    const g = this.game, p = g.player;
    if (!this.on || Profile.server || !p || this.busy || (this.checkT -= dt) > 0) return;
    this.checkT = CHECK_S;
    if (g.mode !== 'play' || g.busy || g.talk?.on || g.scene !== g.world || g.vehicles?.seat) return;   // (not at the wheel: a scene waits until you get out)
    if (!this.step) { this.maybeStart(); return; }
    const G = (this.step === 'hamlet' || this.step === 'chest' || this.step === 'lighthouse') && this.goal();
    if (!G) return;
    const d = Math.hypot(nearX(G.x, p.x) - p.x, G.y - p.y), r = this.step === 'lighthouse' ? LIGHT_R : HAMLET_R;
    if (d > r + 6) { this.near = false; return; }
    if (d > r || this.near) return;
    this.near = true;   // (once each time you come: walk away and back to be asked again)
    this.scene(this.step);
  }
  maybeStart() {
    const g = this.game, days = g.days?.dayIndex ?? 0;
    if (this.since === null) this.since = days;
    const errand = !!g.missions?.history?.some(h => h[1] === 'errand' && h[2] === 'ok');
    if (!(errand || days - this.since >= START_DAYS) || !(g.steps?.over || days - this.since >= START_DAYS * 2)) return;
    this.go(STEPS[0], true);
  }
  async scene(step) {
    const g = this.game;
    this.busy = true; g.busy = true; g.player.stop?.();
    try {
      if (step === 'hamlet') {
        await hud.say(t('tale.folk'), t('tale.say.hamlet', { hamlet: this.placeName(this.hamlet) }).split(' | '));
        this.go('chest');
        await this.chest();
      } else if (step === 'chest') await this.chest();
      else if (step === 'lighthouse') {
        if (!g.days.isNight()) { await hud.say(t('tale.title'), [t('tale.say.light_day')]); return; }
        await hud.say(t('tale.title'), t('tale.say.light_1').split(' | '));
        await this.read('ledger');
        await hud.say(t('tale.title'), t('tale.say.light_2').split(' | '));
        this.go('done');
      }
    } catch (e) { reportFault(e, 'MainStory.scene'); } finally { this.busy = false; g.busy = false; }
  }
  async chest() {
    const k = await hud.ask(t('tale.chest.title'), t('tale.chest.ask'), [t('tale.chest.open'), t('tale.chest.later')]);
    if (k !== 0) return;
    await this.read('sister');
    this.go(this.after('chest'));
  }

  // ---------- the journal (Story page, on top of the keeper's pages) ----------
  journal() {
    if (!this.on || !this.step) return '';
    const at = this.step === 'done' ? STEPS.length : STEPS.indexOf(this.step), P = { hamlet: this.placeName(this.hamlet), light: this.placeName(this.light) };
    const out = [`<h3>${tHtml('tale.chapter')}</h3><p class="j-note">${tHtml('tale.intro')}</p>`];
    for (let i = 0; i <= Math.min(at, STEPS.length - 1); i++) {
      const s = STEPS[i];
      if (TALKS[s] && i < at && !this.here(TALKS[s])) continue;   // (a talk skipped: that neighbour is not in this world)
      out.push(`<div class="j-row ach ${i < at ? 'done' : ''}"><b>${i < at ? '✓' : '▸'} ${tHtml(`tale.goal.${s}`, P)}</b></div>`);
    }
    if (this.step === 'done') out.push(`<p class="j-goal">${tHtml('tale.end')}</p>`);
    else out.push(`<p><button type="button" class="btn" data-tale-way style="width:auto">${tHtml('tale.mark_way')}</button></p>`);
    for (const d of DOCS) if (this.docs.includes(d)) out.push(`<div class="j-page"><b>${tHtml(`tale.doc.${d}.title`)}</b>${t(`tale.doc.${d}`).split(' | ').map(l => `<p>${esc(l)}</p>`).join('')}</div>`);
    return out.join('');
  }
  bind(el) { el.querySelectorAll('[data-tale-way]').forEach(b => { b.onclick = () => { this.markWay(); Audio.blip(); }; }); }
}

// ---------- the talks: one option with the neighbour of the step ----------
const talkStep = (step, run) => talkOptions.add({
  id: `tale_${step}`, order: 44,
  when: c => ON && !!c.game.tale?.active && c.game.tale.step === step && c.id === TALKS[step] && !c.game.tale.busy,
  label: () => t(`tale.opt.${step}`),
  run: async c => {
    const S = c.game.tale;
    if (step === 'bruno' && !S.hamlet) S.hamlet = S.findPlace(['aldea'], CENTER, 'hamlet');   // (he names the hamlet the chest went to)
    await c.talk.mine(t(`tale.ask.${step}`));
    if (!c.T.live) return 'end';
    await c.talk.say(c.id, t(`tale.say.${step}`, { name: c.game.player?.name || '', hamlet: S.placeName(S.hamlet) }).split(' | '), { wait: true });
    if (!c.T.live || S.step !== step) return 'end';
    return run(c, S);
  },
});
talkStep('anselmo', (c, S) => { S.go(S.after('anselmo')); return { modal: true, open: () => S.read('notary') }; });
talkStep('marta', (c, S) => { S.go(S.after('marta')); return 'end'; });
talkStep('bruno', (c, S) => { S.go(S.after('bruno')); return 'end'; });
talkStep('ramiro', (c, S) => { S.go(S.after('ramiro')); return 'end'; });
