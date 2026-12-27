// The main story (ROADMAP «Historia principal seria»): chapter 1, «The empty house». Grounded, no magic. Twelve years ago Tomás
// Ferrer, the boat carpenter who lived in the house north of the square (the one Anselmo sells), vanished on a Thursday night;
// his boat was found adrift off the lighthouse and the village says the sea took him, him and his debts. A letter that never
// reached him, his sister's sea chest in a hamlet and his ledger under the lighthouse say otherwise: he carried crates for his
// creditor at the cove, found what was in them and meant to tell the guard. Someone in Torre de la Sal still answers the boats.
//
// Per player, local (nothing shared, nothing placed in the world). Steps (STEPS, English ids): talk to Anselmo, Marta and
// Bruno (a talk option with each, talk.js talkOptions), reach the nearest hamlet and open the chest there, show the letter
// to Ramiro, and reach the nearest lighthouse after dark. Each step: its objective (the quest line, steps.js; the journal's
// Story page) and its place (missions.js goal: the gold mark and the maps; the journal's «Mark the way»: route.js).
// It starts on its own after Anselmo's first errand or the second day. A neighbour that is not in this world (the law office
// or the tavern regulars not there) is skipped.
//
// Chapter 2, «The lantern on the cliff» (dialogue keys tale2.*), starts a little after chapter 1 ends (at once on loading a save
// with chapter 1 done). The scarf seen by the lantern is one of three Marta knitted, the winter of the big storm, for the three
// who sit by the tavern fire: herself, Anselmo and Eusebio. Steps (STEPS2): Inés tells you whose scarves they are, Eusebio's
// alibi (cards till closing) is checked with Paco, Anselmo's (behind his bar) with his own tavern book, which also shows Marta
// leaving early on Thursdays; Marta's alibi falls apart, a night watch at the cove below the lighthouse finds her answering the
// boats (Mora holds her late husband's debt on her roof), and she hands over the envelope that comes for her every autumn: Tomás's
// hand, postmarked in Benassal a few weeks ago. Ramiro reads the postmark; the notary who sorts that mail works for Mora.
//
// Chapter 3, «The race to Benassal» (keys tale3.*), starts a little after chapter 2 ends. Benassal is the post office up in
// the mountains; on this side of them the hamlet is the farthest one you know (not Remedios's: far, findFar), and the coach
// from the village board goes there. Steps (STEPS3): reach it, ask around (a cartwright who came from the coast twelve years
// ago), find him in his workshop: Tomás, as «Tobías Roig»; his side (Mora's debt, the rifles, Peral who sent Mora instead of
// the guard, the boat set adrift); then Valcárcel's morning coach (NOTARY_H, local hours, and a little after his story). A
// quiet standoff with the notary, and the player's choice (choice): hand the ledger to the law ('law': Ramiro at the law
// office) or keep Tomás hidden ('hide': tell Marta, and only her). Each its own end; the closing line points at chapter 4.
// Chapter 4, «Home» (keys tale4.*), starts a little after chapter 3 ends, by its choice. 'law' (LAW4): Ramiro wants witnesses,
// Marta agrees, Remedios comes down from her hamlet, the hearing in the village annuls Mora's claim on the debts, you fetch Tomás
// from Benassal's side and see him at the plaza one evening. 'hide' (HIDE4): Remedios kept copies of the letters the notary
// signed for, Marta dates them, Valcárcel's morning coach again (the letters against his own signature), Mora's word through
// Anselmo that he gives the claim up, then the same: Tomás fetched home and seen at the plaza. The last journal page closes it.
// Tomás himself is drawn (TOMAS: a Person of this system, as hamletfolk.js makes them): at his workshop spot in the far hamlet
// by day from chapter 3 on, at the plaza in the evening once he is home; E: a few words by the story's step. Never saved.
// Epilogue (tale4, once chapter 4 is done): Tomás lives in the village again. By day (WORK_H) he mends boats at the jetty's
// shore end (the dock), in the evening he sits at the plaza, at night he sleeps in the room over the tavern (not drawn). E: a
// few rotating lines about the past and thanks; at the jetty, once a real week, a small paid job (JOBS: planks, rope, charcoal
// for the pitch pot): taken, kept in the save until you bring it (job), and the week it was paid (jobW). Some weeks the job is
// an oar he mended, for the fisherman of the nearest coastal hamlet you know: he hands it over, you give it to any of its folk
// (hamletfolk.js talkTo → folkTalk), and he pays you when you are back at the jetty. Once, his boat keel up on its trestles
// (three/places3d.js boat_trestles, B › Outside too) is put by the jetty if the ground there is free (trestles: tried).
// A job not brought by the end of its week and JOB_GRACE days more lapses: the next time you talk to him (jetty or plaza) he says
// so kindly and it is cleared, so another can be offered; the oar not yet handed over he asks back (out of your bag if you have
// it; if not, only a line). An oar handed over is paid whenever you come, late or not.
// Switch: tale4 (?tale4=0: no chapter 4, no Tomás drawn; a step4 in a save is kept as it is)
// Switch: historia (?historia=0: nothing starts, is shown or offered; a chapter of a save is kept as it is)
// Save: out.tale = { step, docs: [ids read], since, hamlet?: { x, y, key, kind, name }, light?: { x, y, key, kind, name },
//   step2?: chapter 2's step or 'done' (only once step is 'done'; a save without it starts chapter 2 at its first step),
//   step3?: chapter 3's step or 'done' (only once step2 is 'done'), choice?: 'law' | 'hide', far?: { x, y, key, kind, name },
//   step4?: chapter 4's step or 'done' (only once step3 is 'done'; of LAW4 or HIDE4 by choice),
//   job?: { w, item, n, pay, to?: { x, y, key, kind, name } (the oar's hamlet), given?: true (the oar handed over) } (Tomás's
//   job taken), jobW?: the real week the last one was paid, trestles?: 1 (his boat on its trestles tried by the jetty) }
import { talkOptions } from './talk.js';
import { Person } from './entities.js';
import { dxOf } from './world/planet.js';
import { CENTER, TAVERN, DOCK, townDigWhy, isGrass } from './world/village.js';
import { nearX } from './world/planet.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t, tHtml, noun } from './i18n.js';
import { apagada } from './opciones.js';
import { reportFault } from './faults.js';
import { PEOPLE } from './neighbors.js';
import { titleWith } from './world/names.js';

const ON = !apagada('historia'), ON4 = ON && !apagada('tale4');
export const STEPS = ['anselmo', 'marta', 'bruno', 'hamlet', 'chest', 'ramiro', 'lighthouse'];
export const STEPS2 = ['scarf', 'barber', 'cards', 'tally', 'alibi', 'cove', 'postmark'];
export const STEPS3 = ['road', 'folk', 'workshop', 'account', 'notary', 'law', 'hide'];   // (law and hide: one or the other, by choice)
export const LAW4 = ['office', 'witness', 'sister4', 'hearing', 'fetch', 'plaza'];   // (chapter 4, by chapter 3's choice)
export const HIDE4 = ['sister4', 'letters', 'notary4', 'mora', 'fetch', 'plaza'];
const STEPS4 = [...new Set([...LAW4, ...HIDE4])];
const CHOICES = ['law', 'hide'];
const TALKS = { anselmo: 'anselmo', marta: 'marta', bruno: 'bruno', ramiro: 'ramiro',   // (step → the neighbour to talk to)
  scarf: 'ines', barber: 'eusebio', cards: 'paco', tally: 'anselmo', alibi: 'marta', postmark: 'ramiro', law: 'ramiro', hide: 'marta',
  office: 'ramiro', witness: 'marta', hearing: 'ramiro', letters: 'marta', mora: 'anselmo' };
const DOCS1 = ['notary', 'sister', 'ledger'], DOCS2 = ['tavern', 'envelope'], DOCS3 = ['statement'], DOCS4 = ['ruling', 'withdrawal', 'last'], DOCS = [...DOCS1, ...DOCS2, ...DOCS3, ...DOCS4];
const AT_PLACE = { hamlet: 'hamlet', chest: 'hamlet', lighthouse: 'light', cove: 'light',   // (a step done by going somewhere → its place)
  road: 'far', folk: 'far', workshop: 'far', account: 'far', notary: 'far',
  sister4: 'hamlet', notary4: 'far', fetch: 'far', plaza: 'plaza' };
const HAMLET_R = 16, LIGHT_R = 14, SEARCH_R = 4000, CHECK_S = 0.5, START_DAYS = 2, LINE_S = 12, CH2_WAIT = 40;
const NOTARY_H = [7, 13], NOTARY_WAIT = 20;   // (the local hours Valcárcel's coach comes in, and the s after Tomás's story at least)
const EVENING = [18, 22], TOMAS_DAY = [7, 20.5], TOMAS_R = 2.2, PLAZA_R = 10;   // (local hours: Tomás at the plaza, at his workshop; m)
// (Tomás: grey-haired, careful hands, a carpenter's clothes; the same in every game)
const WORK_H = [8, 18], SHORE_N = 4, PLAZA_N = 4, JOB_GRACE = 3;   // (epilogue: his hours at the jetty; the rotating lines at each place)
const JOBS = [{ id: 'planks', item: 'tablas', n: 6, pay: 110 }, { id: 'rope', item: 'cuerda', n: 3, pay: 80 }, { id: 'pitch', item: 'carbon', n: 4, pay: 75 }, { id: 'oar', item: 'oar', n: 1, pay: 85 }];
// (his boat on its trestles: tried from this near the jetty (m), at the first of these spots [x, y, yaw] that is free)
const TRESTLE_NEAR = 40, TRESTLE_SPOTS = [[33.4, -27.2, 0], [47.4, -31.8, 0], [34.8, -26.6, Math.PI / 2], [46.6, -28.8, Math.PI / 2]];
const realDay = g => g.days?.realDay ?? Math.floor(Date.now() / 864e5);
const okJob = v => isMap(v) && Number.isFinite(v.w) && JOBS.some(J => J.item === v.item) && Number.isFinite(v.n) && v.n > 0 && Number.isFinite(v.pay) && v.pay >= 0
  && (v.item !== 'oar' || (okPlace(v.to) && typeof v.to.key === 'string'));   // (the oar: with the hamlet it goes to)
const TOMAS_LOOK = { sex: 'chico', skin: '#e8b07a', hair: '#8a8480', eyes: '#3a2a1e', cloth: '#6f5c48', pants: '#4a3f33', hairStyle: 'corto', outfit: 'larga' };
const SHOWN3 = new Set(['road', 'folk', 'workshop', 'account', 'notary', 'law', 'hide', 'done']);
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const okPlace = v => isMap(v) && Number.isFinite(v.x) && Number.isFinite(v.y);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class MainStory {
  constructor(game) { this.game = game; this.on = ON; this.tomas = null; this.tomasL = null; this.tomasAt = null; this.reset({}); }
  reset(save) {
    const s = isMap(save?.tale) ? save.tale : null;
    this.raw = s;   // (kept as it came: with the switch off it is written back untouched)
    this.step = s && (STEPS.includes(s.step) || s.step === 'done') ? s.step : null;
    this.docs = Array.isArray(s?.docs) ? s.docs.filter(d => DOCS.includes(d)) : [];
    this.since = Number.isFinite(s?.since) ? s.since : null;
    this.hamlet = okPlace(s?.hamlet) ? { ...s.hamlet } : null;
    this.light = okPlace(s?.light) ? { ...s.light } : null;
    this.step2 = this.step === 'done' && (STEPS2.includes(s.step2) || s.step2 === 'done') ? s.step2 : null;
    this.step3 = this.step2 === 'done' && (STEPS3.includes(s.step3) || s.step3 === 'done') ? s.step3 : null;
    this.choice = this.step3 && CHOICES.includes(s.choice) ? s.choice : null;
    if ((this.step3 === 'law' || this.step3 === 'hide') && this.step3 !== this.choice) this.choice = this.step3;   // (a branch step is its choice)
    if (this.step3 === 'done' && !this.choice) this.choice = 'hide';
    this.far = okPlace(s?.far) ? { ...s.far } : null;
    this.raw4 = this.step3 === 'done' && s?.step4 !== undefined ? s.step4 : null;   // (as it came: with tale4 off it is written back untouched)
    const L4 = this.list4;
    this.step4 = ON4 && this.step3 === 'done' && (STEPS4.includes(s.step4) || s.step4 === 'done') ? (s.step4 === 'done' || L4.includes(s.step4) ? s.step4 : L4[0]) : null;
    this.job = s && okJob(s.job) ? { w: s.job.w, item: s.job.item, n: s.job.n, pay: s.job.pay, ...(s.job.item === 'oar' && { to: { ...s.job.to } }), ...(s.job.given === true && { given: true }) } : null;
    this.jobW = Number.isFinite(s?.jobW) ? s.jobW : null;
    this.trestles = !!s?.trestles;
    this.rawJob = s ? { job: s.job, jobW: s.jobW, trestles: s.trestles } : null;   // (as they came: with tale4 off they are written back untouched)
    if (this.tomas) this.tomas.shown = false;
    this.tomasAt = null; this.lifeI = null;
    this.checkT = 0; this.sayT = -Infinity; this.busy = false; this.near = false; this.early = null;
  }
  save(out) {
    if (!this.on) { if (this.raw) out.tale = this.raw; return; }
    if (!this.step) { if (this.since !== null) out.tale = { since: this.since }; return; }   // (when you came: the days before it starts)
    out.tale = { step: this.step, docs: [...this.docs], since: this.since, ...(this.hamlet && { hamlet: this.hamlet }), ...(this.light && { light: this.light }), ...(this.step2 && { step2: this.step2 }),
      ...(this.step3 && { step3: this.step3 }), ...(this.choice && { choice: this.choice }), ...(this.far && { far: this.far }),
      ...(ON4 ? this.step4 && { step4: this.step4 } : this.raw4 !== null && { step4: this.raw4 }),
      ...(ON4 ? { ...(this.job && { job: { ...this.job } }), ...(this.jobW !== null && { jobW: this.jobW }), ...(this.trestles && { trestles: 1 }) }
        : { ...(this.rawJob?.job !== undefined && { job: this.rawJob.job }), ...(this.rawJob?.jobW !== undefined && { jobW: this.rawJob.jobW }), ...(this.rawJob?.trestles !== undefined && { trestles: this.rawJob.trestles }) }) };
  }
  // (chapter 2 once chapter 1 is done and it has started, chapter 3 the same after 2; now: the step of the chapter being played)
  get two() { return this.step === 'done' && !!this.step2; }
  get three() { return this.two && this.step2 === 'done' && !!this.step3; }
  get four() { return ON4 && this.three && this.step3 === 'done' && !!this.step4; }
  get list4() { return this.choice === 'law' ? LAW4 : HIDE4; }
  get now() { return this.four ? this.step4 : this.three ? this.step3 : this.two ? this.step2 : this.step; }
  get active() { const s = this.now; return this.on && !!s && s !== 'done'; }
  here(id) { return !!this.game.neighbors?.people.some(n => n.id === id); }
  // Somebody to talk to who is surely not in this world: only once the neighbours are there (a list, after loading), and never
  // one who moves in with a building still to come (neighbors.js site: the law office)
  gone(id) { const N = this.game.neighbors?.people; return !!id && !!N?.length && !PEOPLE[id]?.site && !this.here(id); }
  // The step after one, skipping a talk with a neighbour who is not in this world
  after(step) {
    if (step === 'notary') { const b = this.choice === 'law' ? 'law' : 'hide'; return this.here(TALKS[b]) ? b : 'done'; }   // (the branch chosen)
    if (step === 'law' || step === 'hide') return 'done';
    if (STEPS4.includes(step)) {
      const L = this.list4;
      for (let i = L.indexOf(step) + 1; i < L.length; i++) { const s = L[i], who = TALKS[s]; if (!who || this.here(who)) return s; }
      return 'done';
    }
    const L = STEPS3.includes(step) ? STEPS3 : STEPS2.includes(step) ? STEPS2 : STEPS;
    for (let i = L.indexOf(step) + 1; i < L.length; i++) { const s = L[i], who = TALKS[s]; if (!who || this.here(who)) return s; }
    return 'done';
  }
  go(step, quiet = false) {
    const g = this.game, four = STEPS4.includes(step) || (step === 'done' && this.four);
    const three = !four && (STEPS3.includes(step) || (step === 'done' && this.three));
    const two = !four && !three && (STEPS2.includes(step) || (step === 'done' && this.step === 'done'));
    if (four) this.step4 = step; else if (three) this.step3 = step; else if (two) this.step2 = step; else this.step = step;
    const pre = four ? 'tale4' : three ? 'tale3' : two ? 'tale2' : 'tale';
    this.sayT = g.time; this.near = false; this.early = null;
    if (step === 'hamlet' && !this.hamlet) this.hamlet = this.findPlace(['aldea'], CENTER, 'hamlet');
    if (step === 'lighthouse' && !this.light) this.light = this.findPlace(['faro'], this.hamlet || CENTER, 'light') || this.findPlace(['barco'], CENTER, 'light');
    if (step === 'cove' && !this.light) this.light = this.findPlace(['faro'], this.hamlet || CENTER, 'light') || this.findPlace(['barco'], CENTER, 'light');
    if ((three || four) && AT_PLACE[step] === 'far' && !this.far) this.far = this.findFar();
    if (four && AT_PLACE[step] === 'hamlet' && !this.hamlet) this.hamlet = this.findPlace(['aldea'], CENTER, 'hamlet');
    if (step === 'done') { Audio.unlock(); hud.toast(t(this.endKey(pre)), 'good'); }
    else if (quiet) hud.toast(t(`${pre}.start`, { far: this.placeName(this.far) }), 'good');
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
  // (chapter 3) Benassal's side of the mountains: the farthest hamlet you know that is not Remedios's; else the nearest other
  findFar() {
    const P = this.game.places, skip = this.hamlet?.key;
    let best = null, bd = -1;
    try {
      for (const p of P?.knownPlaces?.() || []) {
        if (p.kind !== 'aldea' || p.key === skip) continue;
        const d = Math.hypot(nearX(p.x, CENTER.x) - CENTER.x, p.y - CENTER.y);
        if (d > bd) { bd = d; best = p; }
      }
      if (!best) best = P?.nearest?.(CENTER.x, CENTER.y, ['aldea'], SEARCH_R * 2, skip ? new Set([skip]) : null) || null;
    } catch (e) { reportFault(e, 'MainStory.far'); }
    return best ? { x: best.x, y: best.y, key: best.key, kind: best.kind, name: String(P.nameOf(best) || '') } : this.hamlet ? { ...this.hamlet } : null;
  }
  endKey(pre) { return pre === 'tale3' || pre === 'tale4' ? `${pre}.end.${this.choice === 'law' ? 'law' : 'hide'}` : `${pre}.end`; }
  // (the hours a scene waits for; with the clock stopped, /gamerule doDaylightCycle false, any hour will do: it never comes)
  frozen() { return this.game.rules?.doDaylightCycle === false; }
  night() { return this.frozen() || !!this.game.days?.isNight?.(); }
  evening() { const h = this.game.days?.localHour; return this.frozen() || (Number.isFinite(h) && h >= EVENING[0] && h < EVENING[1]); }
  morning() { const h = this.game.days?.localHour; return this.frozen() || (Number.isFinite(h) && h >= NOTARY_H[0] && h < NOTARY_H[1]); }
  timeOk(step) { return step === 'lighthouse' || step === 'cove' ? this.night() : step === 'plaza' ? this.evening() : true; }
  read(id) {
    if (!this.docs.includes(id)) { this.docs.push(id); this.game.onSave?.(); }
    return hud.say(t(`tale.doc.${id}.title`), t(`tale.doc.${id}`).split(' | '));
  }
  placeName(v) { return !v?.name ? t('tale.somewhere') : typeof v.kind === 'string' && v.kind ? titleWith(v.kind, v.name, t) : v.name; }
  get pre() { return this.four ? 'tale4' : this.three ? 'tale3' : this.two ? 'tale2' : 'tale'; }   // (the current chapter's text keys)
  get names() { return { hamlet: this.placeName(this.hamlet), light: this.placeName(this.light), far: this.placeName(this.far) }; }
  goalText() { return t(`${this.pre}.goal.${this.now}`, this.names); }

  // ---------- where it sends you ----------
  goal() {
    const g = this.game;
    if (!this.active || g.scene !== g.world) return null;
    const now = this.now, who = TALKS[now], at = AT_PLACE[now];
    if (who) {
      const n = g.neighbors?.people.find(q => q.id === who);
      if (n && !n.hidden && Number.isFinite(n.x)) return { x: n.x, y: n.y };
      return { x: (TAVERN.x0 + TAVERN.x1) / 2, y: TAVERN.y1 + 0.5 };
    }
    if (at === 'hamlet') return this.hamlet ? { x: this.hamlet.x, y: this.hamlet.y } : { x: CENTER.x, y: CENTER.y };
    if (at === 'far') return this.far ? { x: this.far.x, y: this.far.y } : { x: CENTER.x, y: CENTER.y };
    if (at === 'plaza') return { x: CENTER.x, y: CENTER.y };
    return this.light ? { x: this.light.x, y: this.light.y } : { x: (DOCK.x0 + DOCK.x1) / 2, y: DOCK.y1 };
  }
  markWay() {
    const G = this.goal(), R = this.game.route;
    if (G && R) R.set({ x: G.x, y: G.y, kind: 'mission', id: 'tale', name: t(`${this.pre}.title`) });
  }
  // (steps.js) The quest line: a while after each step, or always with the full interface
  line() {
    const g = this.game;
    if (Profile.server) return '';
    if (!this.active) {   // (the epilogue: Tomás's job taken, until it is brought)
      const J = ON4 && this.on && this.step4 === 'done' ? this.job : null;
      if (!J || this.jobLapsed(J) || (g.smartHud && !g.smartHud.showAll && g.time - this.sayT > LINE_S)) return '';   // (lapsed: no line, though he only says so when you next talk to him)
      if (J.to) return `${t('tale3.tomas')}: ${J.given ? t('tale4.job.line_back') : t('tale4.job.line_oar', { place: this.placeName(J.to) })}`;   // (the oar)
      return `${t('tale3.tomas')}: ${t('tale4.job.line', { n: J.n, item: noun('item', J.item) })} · ${Math.min(g.inv?.count(J.item) || 0, J.n)}/${J.n}`;
    }
    if (g.smartHud && !g.smartHud.showAll && g.time - this.sayT > LINE_S) return '';
    return `${t(`${this.pre}.title`)}: ${this.goalText()}`;
  }

  // ---------- each frame (twice a second): the start, and the places reached ----------
  update(dt) {
    const g = this.game, p = g.player;
    if (!this.on || Profile.server || !p || this.busy || (this.checkT -= dt) > 0) return;
    this.checkT = CHECK_S;
    this.tendTomas();
    if (g.mode !== 'play' || g.busy || g.talk?.on || g.scene !== g.world || g.vehicles?.seat) return;   // (not at the wheel: a scene waits until you get out)
    if (ON4 && this.step4 === 'done' && !this.trestles) this.tendTrestles();
    if (!this.step) { this.maybeStart(); return; }
    if (this.step === 'done' && !this.step2) { if (g.time - this.sayT >= CH2_WAIT) this.go(this.here(TALKS[STEPS2[0]]) ? STEPS2[0] : this.after(STEPS2[0]), true); return; }   // (chapter 2, a little after the first)
    if (this.step2 === 'done' && !this.step3) { if (g.time - this.sayT >= CH2_WAIT) this.go(STEPS3[0], true); return; }   // (chapter 3, the same)
    if (ON4 && this.step3 === 'done' && !this.step4) {   // (chapter 4, the same: its first step by the choice, or the next with somebody here)
      if (g.time - this.sayT >= CH2_WAIT) { const L = this.list4, f = L[0]; this.go(!TALKS[f] || this.here(TALKS[f]) ? f : this.after(f), true); }
      return;
    }
    const now = this.now;
    if (this.gone(TALKS[now])) { this.go(this.after(now)); return; }   // (an old game's talk with somebody no longer in this world: the next step)
    const G = AT_PLACE[now] && this.goal();
    if (!G) return;
    if ((now === 'notary' || now === 'notary4') && (!this.morning() || g.time - this.sayT < NOTARY_WAIT)) { this.near = false; return; }   // (his coach: in the morning)
    const d = Math.hypot(nearX(G.x, p.x) - p.x, G.y - p.y), r = AT_PLACE[now] === 'light' ? LIGHT_R : AT_PLACE[now] === 'plaza' ? PLAZA_R : HAMLET_R;
    if (d > r + 6) { this.near = false; return; }
    if (this.near && this.early === now && d <= r && this.timeOk(now)) this.near = false;   // (told to come back at its hour, and still here when it comes)
    if (d > r || this.near) return;
    this.near = true;   // (once each time you come: walk away and back to be asked again)
    this.scene(now);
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
    this.busy = true; g.busy = true; g.player.stop?.(); this.early = null;
    try {
      if (step === 'hamlet') {
        await hud.say(t('tale.folk'), t('tale.say.hamlet', { hamlet: this.placeName(this.hamlet) }).split(' | '));
        this.go('chest');
        await this.chest();
      } else if (step === 'chest') await this.chest();
      else if (step === 'lighthouse') {
        if (!this.night()) { this.early = step; await hud.say(t('tale.title'), [t('tale.say.light_day')]); return; }
        await hud.say(t('tale.title'), t('tale.say.light_1').split(' | '));
        await this.read('ledger');
        await hud.say(t('tale.title'), t('tale.say.light_2').split(' | '));
        this.go('done');
      } else if (step === 'cove') await this.cove();
      else if (step === 'road') {
        await hud.say(t('tale3.title'), t('tale3.say.road', this.names).split(' | '));
        this.go('folk');
        await this.folk();
      } else if (step === 'folk') await this.folk();
      else if (step === 'workshop') await this.workshop();
      else if (step === 'account') await this.account();
      else if (step === 'notary') await this.notary();
      else if (step === 'sister4') await this.sister4();
      else if (step === 'notary4') await this.notary4();
      else if (step === 'fetch') await this.fetch();
      else if (step === 'plaza') await this.plaza();
    } catch (e) { reportFault(e, 'MainStory.scene'); } finally { this.busy = false; g.busy = false; this.near = true; }   // (near: walk away and back to be asked again)
  }
  // (chapter 3) Asking around the hamlet, the workshop, Tomás's side, and the notary's coach
  async folk() {
    const k = await hud.ask(t('tale3.folk.title'), t('tale3.folk.ask', this.names), [t('tale3.folk.inn'), t('tale3.folk.later')]);
    if (k !== 0) return;
    await hud.say(t('tale3.innkeeper'), t('tale3.say.folk', this.names).split(' | '));
    this.go('workshop');
    await this.workshop();
  }
  async workshop() {
    const k = await hud.ask(t('tale3.shop.title'), t('tale3.shop.ask'), [t('tale3.shop.knock'), t('tale3.shop.later')]);
    if (k !== 0) return;
    await hud.say(t('tale3.title'), t('tale3.say.shop_1').split(' | '));
    await hud.say(t('tale3.tomas'), t('tale3.say.shop_2', { name: this.game.player?.name || '' }).split(' | '));
    this.go('account');
    await this.account();
  }
  async account() {
    await hud.say(t('tale3.tomas'), t('tale3.say.account_1').split(' | '));
    await this.read('statement');
    await hud.say(t('tale3.tomas'), t('tale3.say.account_2').split(' | '));
    this.go('notary');
  }
  async notary() {
    await hud.say(t('tale3.title'), t('tale3.say.notary_1').split(' | '));
    await hud.say(t('tale3.valcarcel'), t('tale3.say.notary_2').split(' | '));
    const k = await hud.ask(t('tale3.valcarcel'), t('tale3.choice.ask'), [t('tale3.choice.law'), t('tale3.choice.hide')]);
    this.choice = k === 0 ? 'law' : 'hide';
    await hud.say(t('tale3.title'), t(`tale3.say.chose_${this.choice}`).split(' | '));
    this.go(this.after('notary'));
  }
  // (chapter 4) Remedios in her hamlet, Valcárcel's coach again, Tomás fetched, the evening at the plaza
  async sister4() {
    const k = await hud.ask(t('tale4.sister.title'), t('tale4.sister.ask', this.names), [t('tale4.sister.knock'), t('tale4.sister.later')]);
    if (k !== 0) return;
    await hud.say(t('tale4.remedios'), t(`tale4.say.sister_${this.choice === 'law' ? 'law' : 'hide'}`, this.names).split(' | '));
    this.go(this.after('sister4'));
  }
  async notary4() {
    await hud.say(t('tale4.title'), t('tale4.say.notary_1').split(' | '));
    await hud.say(t('tale3.valcarcel'), t('tale4.say.notary_2').split(' | '));
    this.go(this.after('notary4'));
  }
  async fetch() {
    const k = await hud.ask(t('tale4.fetch.title'), t(`tale4.fetch.ask_${this.choice === 'law' ? 'law' : 'hide'}`), [t('tale4.fetch.go'), t('tale4.fetch.later')]);
    if (k !== 0) return;
    await hud.say(t('tale3.tomas'), t('tale4.say.fetch', { name: this.game.player?.name || '' }).split(' | '));
    this.go(this.after('fetch'));
  }
  async plaza() {
    if (!this.evening()) { this.early = 'plaza'; await hud.say(t('tale4.title'), [t('tale4.say.plaza_day')]); return; }
    await hud.say(t('tale4.title'), t('tale4.say.plaza_1').split(' | '));
    await hud.say(t('tale3.tomas'), t('tale4.say.plaza_2', { name: this.game.player?.name || '' }).split(' | '));
    await this.read('last');
    this.go('done');
  }
  // ---------- Tomás, seen (tale4): at his workshop spot in the far hamlet, home at the plaza in the evening ----------
  // (where he is now, or null: the far hamlet by day from chapter 3 on until you fetch him; the plaza in the evening after)
  tomasWhere() {
    const g = this.game, h = g.days?.localHour ?? 12;
    if (!ON4 || !this.three || !SHOWN3.has(this.step3)) return null;
    if (this.step4 === 'done') return h >= WORK_H[0] && h < WORK_H[1] ? 'shore' : h >= EVENING[0] && h < EVENING[1] ? 'plaza' : null;   // (night: the tavern's room)
    if (this.step4 === 'plaza') return h >= EVENING[0] && h < EVENING[1] ? 'plaza' : null;
    return this.far?.key && h >= TOMAS_DAY[0] && h < TOMAS_DAY[1] ? 'far' : null;
  }
  tendTomas() {
    const g = this.game, p = g.player, at = this.tomasWhere();
    if (at && !this.tomas) { this.tomas = Object.assign(new Person({ x: CENTER.x, y: CENTER.y, look: TOMAS_LOOK }), { tale: true, shown: false }); this.tomasL = [this.tomas]; }
    const T = this.tomas;
    if (!T) return;
    if (at !== this.tomasAt) {   // (moved: put where he stands, once)
      this.tomasAt = at; T.shown = false;
      const spot = at === 'plaza' ? [CENTER.x + 1.5, CENTER.y + 2.5] : at === 'far' ? this.workshopSpot() : at === 'shore' ? [DOCK.x0 - 0.9, DOCK.y0 + 0.5] : null;
      if (spot) { T.x = spot[0]; T.y = spot[1]; T.vx = T.vy = 0; T.shown = true; if (at === 'shore') T.faceTo(1, 0); else T.faceTo(0, 1); }   // (at the jetty: facing the boats)
    }
    T.name = this.step3 === 'road' || this.step3 === 'folk' || this.step3 === 'workshop' ? t('tale4.tobias') : t('tale3.tomas');
    if (T.shown && p && Math.hypot(dxOf(T.x, p.x), T.y - p.y) < 4) T.faceTo(dxOf(p.x, T.x), p.y - T.y);   // (he looks at you when you come close)
  }
  // (his workshop: the hamlet's fourth work spot if it has one, else a corner of its square; hamletfolk.js residentsOf's plan)
  workshopSpot() {
    const P = this.game.places, F = this.far;
    let poi = null, L = null;
    try { poi = P?.poiOf?.(F.key) || null; L = poi?.form && poi.kind === 'aldea' ? P.planOf(poi) : null; } catch (e) { reportFault(e, 'MainStory.tomas'); }
    if (L?.work?.length > 3) return [L.work[3][0], L.work[3][1]];
    const x = Math.floor(poi?.x ?? F.x), y = Math.floor(poi?.y ?? F.y), q = L?.q || 0, sq = [-3.0, -1.4];
    const [a, b] = q === 1 ? [sq[1], -sq[0]] : q === 2 ? [-sq[0], -sq[1]] : q === 3 ? [-sq[1], sq[0]] : sq;
    return [x + a, y + b];
  }
  entities(scene) { return ON4 && scene === this.game.world && this.tomas?.shown && !Profile.server ? this.tomasL : null; }
  interact(p, sc) {
    const T = this.tomas;
    if (!ON4 || !T?.shown || sc !== this.game.world || this.busy || Math.hypot(dxOf(T.x, p.x), T.y - p.y) > TOMAS_R) return null;
    return { text: t('place.resident.talk', { name: T.name }), run: () => this.talkTomas() };
  }
  async talkTomas() {
    const g = this.game, T = this.tomas, s3 = this.step3, s4 = this.step4;
    if (s4 === 'done') {   // (the epilogue: his life in the village)
      g.busy = true; T.talking = true;
      try { await this.talkLife(); } catch (e) { reportFault(e, 'MainStory.talkLife'); } finally { g.busy = false; T.talking = false; }
      return;
    }
    const key = this.tomasAt === 'plaza' ? 'home' : s3 === 'road' || s3 === 'folk' || s3 === 'workshop' ? 'stranger' : s3 === 'account' || s3 === 'notary' ? 'wait'
      : !s4 ? 'after' : s4 === 'fetch' ? 'ready' : `wait_${this.choice === 'law' ? 'law' : 'hide'}`;
    g.busy = true; T.talking = true;
    try { await hud.say(T.name, t(`tale4.tomas.${key}`, { name: g.player?.name || '', ...this.names }).split(' | '), { e: T }); }
    catch (e) { reportFault(e, 'MainStory.talkTomas'); } finally { g.busy = false; T.talking = false; }
  }
  // (epilogue) A rotating line by where he is; at the jetty, the week's job: offered, reminded, or handed over and paid
  async talkLife() {
    const g = this.game, T = this.tomas, at = this.tomasAt === 'shore' ? 'shore' : 'plaza', wk = Math.floor(realDay(g) / 7), name = g.player?.name || '';
    if (this.lifeI === null) this.lifeI = realDay(g);   // (a different first line each day)
    const i = this.lifeI++ % (at === 'shore' ? SHORE_N : PLAZA_N);
    await hud.say(T.name, t(`tale4.life.${at}_${i}`, { name }).split(' | '), { e: T });
    if (await this.lapseJob()) return;
    if (at !== 'shore') return;
    const J = this.job;
    if (J?.to) {   // (the oar: not yet with its fisherman, or handed over and paid here)
      if (!J.given) { await hud.say(T.name, [t('tale4.job.oar_short', { place: this.placeName(J.to) })], { e: T }); return; }
      g.addMoney(J.pay);
      this.job = null; this.jobW = wk;
      Audio.unlock?.(); g.onSave?.();
      await hud.say(T.name, t('tale4.job.oar_paid', { n: J.pay, name }).split(' | '), { e: T });
      return;
    }
    if (J) {
      const item = noun('item', J.item), have = g.inv?.count(J.item) || 0;
      if (have < J.n) { await hud.say(T.name, [t('tale4.job.short', { item, n: J.n - have })], { e: T }); return; }
      const k = await hud.ask(T.name, t('tale4.job.give_ask', { item, n: J.n }), [t('tale4.job.give'), t('tale4.job.later')]);
      if (k !== 0 || this.job !== J || (g.inv?.count(J.item) || 0) < J.n) return;
      g.inv.remove(J.item, J.n);
      g.addMoney(J.pay);
      this.job = null; this.jobW = wk;
      Audio.unlock?.(); g.onSave?.();
      await hud.say(T.name, t('tale4.job.paid', { n: J.pay, name }).split(' | '), { e: T });
      return;
    }
    if (this.jobW !== null && this.jobW >= wk) return;   // (one a week)
    let D = JOBS[((wk % JOBS.length) + JOBS.length) % JOBS.length], to = null;
    if (D.id === 'oar' && !(to = this.findCoast())) D = JOBS[0];   // (no coastal hamlet known yet: the boards instead)
    const k = await hud.ask(T.name, t(`tale4.job.ask_${D.id}`, { n: D.n, item: noun('item', D.item), pay: D.pay, place: to ? this.placeName(to) : '' }), [t(to ? 'tale4.job.yes_oar' : 'tale4.job.yes'), t('tale4.job.no')]);
    if (k !== 0 || this.job) return;
    this.job = { w: wk, item: D.item, n: D.n, pay: D.pay, ...(to && { to }) };
    if (to) { const left = g.inv.add('oar', 1); if (left) g.gather?.throwOut?.('oar', left); }   // (his mended oar, in your hands)
    this.sayT = g.time;   // (the quest line shows the job a while)
    g.onSave?.();
    await hud.say(T.name, [to ? t('tale4.job.taken_oar', { place: this.placeName(to) }) : t('tale4.job.taken')], { e: T });
  }
  // (epilogue) Whether job J is past its week and grace and not brought (nothing changed: the quest line asks it too)
  jobLapsed(J) {
    const g = this.game;
    if (!J || J.given || realDay(g) < (J.w + 1) * 7 + JOB_GRACE) return false;
    return !!J.to || (g.inv?.count(J.item) || 0) < J.n;   // (all of it with you: brought late, still taken at the jetty)
  }
  // (epilogue) A job past its week and JOB_GRACE days, not brought: Tomás lets it go kindly (the oar: asked back). True if so
  async lapseJob() {
    const g = this.game, T = this.tomas, J = this.job;
    if (!this.jobLapsed(J)) return false;
    let key = 'lapsed';
    if (J.to) { if ((g.inv?.count('oar') || 0) > 0) { g.inv.remove('oar', 1); key = 'lapsed_oar'; } else key = 'lapsed_oar_none'; }
    this.job = null;
    g.onSave?.();
    await hud.say(T.name, t(`tale4.job.${key}`, { name: g.player?.name || '', item: noun('item', J.item), place: J.to ? this.placeName(J.to) : '' }).split(' | '), { e: T });
    return true;
  }
  // (epilogue) The nearest coastal hamlet you know (its trade, fishing: world/hamlets.js), for the oar; or null
  findCoast() {
    const P = this.game.places;
    let best = null, bd = Infinity;
    try {
      for (const p of P?.knownPlaces?.() || []) {
        if (p.kind !== 'aldea' || !p.form || P.planOf(p)?.specialty !== 'fishing') continue;
        const d = Math.hypot(nearX(p.x, CENTER.x) - CENTER.x, p.y - CENTER.y);
        if (d < bd) { bd = d; best = p; }
      }
    } catch (e) { reportFault(e, 'MainStory.coast'); }
    return best ? { x: best.x, y: best.y, key: best.key, kind: best.kind, name: String(P.nameOf(best) || '') } : null;
  }
  // (epilogue, hamletfolk.js talkTo) The oar handed to whoever of its hamlet you talk to; paid by Tomás at the jetty
  async folkTalk(poi, who) {
    const g = this.game, J = this.job;
    if (!ON4 || !this.on || this.step4 !== 'done' || !J?.to || J.given || !poi || J.to.key !== poi.key) return;
    if (!(g.inv?.count('oar') > 0)) { await hud.say(who.name, [t('tale4.oar.none')], { e: who }); return; }
    const k = await hud.ask(who.name, t('tale4.oar.ask'), [t('tale4.job.give'), t('tale4.job.later')]);
    if (k !== 0 || this.job !== J || J.given || !(g.inv?.count('oar') > 0)) return;
    g.inv.remove('oar', 1);
    J.given = true; this.sayT = g.time;
    Audio.blip?.(); g.onSave?.();
    await hud.say(who.name, t('tale4.oar.thanks', { name: g.player?.name || '' }).split(' | '), { e: who });
  }
  // (epilogue) Tomás's boat keel up on its trestles by the jetty: once, at the first spot whose ground is free (not on a path,
  // a neighbour's walk, a garden or a plot; nothing there), as B › Outside builds it, so it comes apart the same way
  tendTrestles() {
    const g = this.game, w = g.world, p = g.player;
    if (g.live?.guest || !w?.fitFree || Math.hypot(nearX(DOCK.x0, p.x) - p.x, DOCK.y0 - p.y) > TRESTLE_NEAR) return;
    const ground = (x, y) => { const tx = Math.floor(x), ty = Math.floor(y), why = townDigWhy(tx, ty); return (why === 'why.dig.dock' || (!why && isGrass(x, y))) && !w.lotGate?.(tx, ty); };
    for (const [x, y, a] of TRESTLE_SPOTS) {
      if (Math.hypot(dxOf(x, p.x), y - p.y) < 2.6) return;   // (not on top of you: tried again when you step away)
      let f = null;
      const was = w.buildAnywhere;   // (the village's own rules, checked here instead: the dock's margin is his workplace)
      try { w.buildAnywhere = true; f = w.fitFree('boat_trestles', x, y, a, 0, p); } catch (e) { reportFault(e, 'MainStory.trestles'); } finally { w.buildAnywhere = was; }
      if (!f?.ok || !f.anchor || Math.hypot(f.cx - (DOCK.x0 - 0.9), f.cy - (DOCK.y0 + 0.5)) < 1.8) continue;   // (and clear of where he stands)
      if (![[0, 0], [1.3, 0], [-1.3, 0], [0, 1.3], [0, -1.3]].every(([i, j]) => ground(f.cx + i, f.cy + j))) continue;
      w.placeFree('boat_trestles', f);
      break;
    }
    this.trestles = true;   // (once: with no free ground by the jetty, none)
    g.onSave?.();
  }
  // (chapter 2) The night watch at the cove: Marta and her lantern, and the envelope she has kept
  async cove() {
    if (!this.night()) { this.early = 'cove'; await hud.say(t('tale2.title'), [t('tale2.say.cove_day')]); return; }
    const k = await hud.ask(t('tale2.cove.title'), t('tale2.cove.ask'), [t('tale2.cove.wait'), t('tale2.cove.later')]);
    if (k !== 0) return;
    await hud.say(t('tale2.title'), t('tale2.say.cove_1').split(' | '));
    await hud.say(t('tale2.marta'), t('tale2.say.cove_2').split(' | '));
    await this.read('envelope');
    await hud.say(t('tale2.marta'), t('tale2.say.cove_3').split(' | '));
    this.go(this.after('cove'));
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
    const P = this.names, out = [];
    this.chapterHtml(out, 'tale', STEPS, DOCS1, this.step, P);
    if (this.two) this.chapterHtml(out, 'tale2', STEPS2, DOCS2, this.step2, P);   // (chapter 2 under chapter 1)
    if (this.three) this.chapterHtml(out, 'tale3', STEPS3, DOCS3, this.step3, P);   // (and chapter 3 under it)
    if (this.four) this.chapterHtml(out, 'tale4', this.list4, DOCS4, this.step4, P);   // (and chapter 4, by the choice)
    return out.join('');
  }
  chapterHtml(out, pre, list, docs, step, P) {
    const at = step === 'done' ? list.length : list.indexOf(step);
    out.push(`<h3>${tHtml(`${pre}.chapter`)}</h3><p class="j-note">${tHtml(`${pre}.intro`)}</p>`);
    for (let i = 0; i <= Math.min(at, list.length - 1); i++) {
      const s = list[i];
      if (TALKS[s] && i < at && !this.here(TALKS[s])) continue;   // (a talk skipped: that neighbour is not in this world)
      if (CHOICES.includes(s) && s !== this.choice) continue;   // (the branch not chosen)
      out.push(`<div class="j-row ach ${i < at ? 'done' : ''}"><b>${i < at ? '✓' : '▸'} ${tHtml(`${pre}.goal.${s}`, P)}</b></div>`);
    }
    if (step === 'done') out.push(`<p class="j-goal">${tHtml(this.endKey(pre))}</p>`);
    else out.push(`<p><button type="button" class="btn" data-tale-way style="width:auto">${tHtml('tale.mark_way')}</button></p>`);
    for (const d of docs) if (this.docs.includes(d)) out.push(`<div class="j-page"><b>${tHtml(`tale.doc.${d}.title`)}</b>${t(`tale.doc.${d}`).split(' | ').map(l => `<p>${esc(l)}</p>`).join('')}</div>`);
  }
  bind(el) { el.querySelectorAll('[data-tale-way]').forEach(b => { b.onclick = () => { this.markWay(); Audio.blip(); }; }); }
}

// ---------- the talks: one option with the neighbour of the step ----------
const talkStep = (step, run, pre = 'tale') => talkOptions.add({
  id: `tale_${step}`, order: 44,
  when: c => ON && !!c.game.tale?.active && c.game.tale.now === step && c.id === TALKS[step] && !c.game.tale.busy,
  label: () => t(`${pre}.opt.${step}`),
  run: async c => {
    const S = c.game.tale;
    if (step === 'bruno' && !S.hamlet) S.hamlet = S.findPlace(['aldea'], CENTER, 'hamlet');   // (he names the hamlet the chest went to)
    await c.talk.mine(t(`${pre}.ask.${step}`));
    if (!c.T.live) return 'end';
    await c.talk.say(c.id, t(`${pre}.say.${step}`, { name: c.game.player?.name || '', ...S.names }).split(' | '), { wait: true });
    if (!c.T.live || S.now !== step) return 'end';
    return run(c, S);
  },
});
talkStep('anselmo', (c, S) => { S.go(S.after('anselmo')); return { modal: true, open: () => S.read('notary') }; });
talkStep('marta', (c, S) => { S.go(S.after('marta')); return 'end'; });
talkStep('bruno', (c, S) => { S.go(S.after('bruno')); return 'end'; });
talkStep('ramiro', (c, S) => { S.go(S.after('ramiro')); return 'end'; });
// (chapter 2: the three scarves, the alibis, the postmark)
const next2 = (c, S) => { S.go(S.after(S.now)); return 'end'; };
talkStep('scarf', next2, 'tale2');
talkStep('barber', next2, 'tale2');
talkStep('cards', next2, 'tale2');
talkStep('tally', (c, S) => { S.go(S.after('tally')); return { modal: true, open: () => S.read('tavern') }; }, 'tale2');
talkStep('alibi', (c, S) => { S.go(S.after('alibi')); return 'end'; }, 'tale2');
talkStep('postmark', next2, 'tale2');
// (chapter 3: the ledger to Ramiro, or Tomás's secret to Marta)
talkStep('law', (c, S) => { S.go(S.after('law')); return 'end'; }, 'tale3');
talkStep('hide', (c, S) => { S.go(S.after('hide')); return 'end'; }, 'tale3');
// (chapter 4: the law office and the hearing, or the letters and Mora's word through Anselmo)
talkStep('office', next2, 'tale4');
talkStep('witness', next2, 'tale4');
talkStep('hearing', (c, S) => { S.go(S.after('hearing')); return { modal: true, open: () => S.read('ruling') }; }, 'tale4');
talkStep('letters', next2, 'tale4');
talkStep('mora', (c, S) => { S.go(S.after('mora')); return { modal: true, open: () => S.read('withdrawal') }; }, 'tale4');
