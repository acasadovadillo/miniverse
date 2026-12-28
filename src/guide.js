// The missions that teach the game (the owner's ask, 2026-12-27): once the first steps are over (steps.js), a list of chapters,
// each about one thing one can do here (moving, the map, the body, the workshop, the horse, the car…), with a few short things
// to try and how they are done. One chapter is followed at a time: what comes next shows at the top left, as the first steps
// did, and it is ticked off by doing it, with a reward at the end of the chapter and the next one after it. In the journal (J,
// Missions) all of them can be seen, another one followed, one thing skipped or the lot put away. It belongs to each player.
//
// How a thing is known to be done (each step has one of these):
//   stat, need   what the statistics count (progress.js), from when the step starts
//   on, need     how many times something has happened since then: WATCH says which method of which system, and when it counts
//   done(g, m)   how things are right now (m: a place of its own to remember how they were when the step started)
// Nothing is written in the other systems: watch() wraps those few methods once, and looks at what they give back.
// Their texts: guide.<chapter>, guide.<chapter>.<step> and its .hint, with the keys as they are set (or the phone's buttons).
import { CAM } from './camera.js';
import { ANIMALS } from './art/farm.js';
import { ITEMS } from './items.js';
import { KINDS } from './citylook.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { Profile } from './accounts.js';
import { keyLabel } from './keymap.js';
import { t, getLang } from './i18n.js';

// [system, method, does it count? (what it gave back, its arguments, the system, what `was` said before it)], and was(system, args)
export const WATCH = {
  drink: ['needs', 'quench', (r, a) => a[0] > 0],
  eat: ['gather', 'eat', (r, a, s, was) => (s.game.inv.count(was[0]) < was[1]), (s, a) => { const id = s.game.inv.slots[a[0]]?.id; return [id, id ? s.game.inv.count(id) : 0]; }],
  canteen: ['gather', 'fillCanteen', r => r === true],
  fill: ['needs', 'fillHeld', () => true],
  wash: ['combat.hyg', 'washed', () => true],
  toilet: ['combat.hyg', 'relieve', () => true],
  craft: ['craft', 'craft', r => r > 0],
  water: ['farm', 'water', () => true, null],
  feed: ['farm', 'feedSoil', () => true],
  pet: ['ranch', 'pet', () => true],
  bait: ['fishing', 'cycleBait', () => true],
  track: ['tracks', 'study', () => true],
  bow: ['archery', 'fire', () => true],
  gut: ['carry', 'gutSpot', () => true],
  whistle: ['horse', 'whistle', () => true],
  care: ['horsecare', 'begin', () => true],
  lead: ['horselead', 'take', () => true],
  bags: ['saddlebags', 'open', () => true],
  lights: ['vehicles.lights', 'set', (r, a) => !!a[1]],
  radio: ['vehicles.radio', 'tap', () => true],
  seat: ['vehicles', 'moveTo', () => true],
  greet: ['social', 'act', (r, a) => !!a[1]],
  talk: ['talk', 'start', () => true],
  ask: ['talk', 'askWhere', () => true],
  askPlace: ['talk', 'askPlace', () => true],
  coach: ['coach', 'depart', r => r !== false],
  call: ['phone', 'call', () => true],
  open: ['business', 'open', () => true],
  kiss: ['couple', 'start', (r, a) => a[0] === 'kiss'],
  hug: ['couple', 'start', (r, a) => a[0] === 'hug'],
};
const showing = id => { const el = typeof document !== 'undefined' && document.getElementById(id); return !!el && el.offsetParent !== null; };
const stat = (id, k, need = 1, more) => ({ id, stat: k, need, ...more });
const on = (id, k = id, need = 1, more) => ({ id, on: [].concat(k), need, ...more });
const now = (id, done, more) => ({ id, done, ...more });

// money and items: the reward at the end. when(g): only with it does the chapter come up by itself
const upstairs = g => { const p = g.player; return (g.scene === g.world && p && g.world.upstairs?.(p.x, p.y, p.z)) || 0; };   // (how many floors up: world/storey.js)
export const GUIDE = [
  { id: 'move', money: 4000, items: [['pan', 2]], steps: [
    now('sprint', g => g.player.sprinting || (onPhone() && g.player.jogging)), now('jump', g => g.player.vz > 0.5), now('crouch', g => g.player.crouch && !g.player.swim),
    now('sit', g => g.player.pose?.kind === 'floorSit'), now('vault', g => !!g.player.vault), now('climb', g => !!(g.player.climb || g.player.perch)),
    now('view', (g, m) => { m.first ??= CAM.first; return CAM.first !== m.first; })] },
  { id: 'map', money: 4000, items: [['antorcha', 2]], steps: [
    now('open', g => g.mode === 'map'), now('route', g => !!g.route?.target), now('wheel', () => typeof document !== 'undefined' && document.body.classList.contains('wheel-open')),
    now('journal', () => showing('j-body')), stat('place', 'lugares')] },
  { id: 'body', money: 6000, items: [['bandage', 2]], steps: [
    on('drink'), on('eat'), on('canteen', ['canteen', 'fill']), on('wash'), on('toilet'), now('health', () => showing('health-panel')), stat('sleep', 'dormido'),
    now('coat', g => !!g.inv.equip.outer), now('vitals', g => !!g.needsBar?.legendOn)] },
  { id: 'people', money: 5000, items: [['miel', 1]], steps: [on('greet'), on('talk'), on('ask', ['ask', 'askPlace']), stat('gift', 'regalos')] },
  { id: 'workshop', money: 6000, items: [['cuerda', 2]], steps: [on('craft', 'craft', 2), stat('cook', 'cocinados'), stat('sell', 'ventas'), stat('station', 'estaciones')] },
  { id: 'build', money: 8000, items: [['tablas', 10]], steps: [now('mode', g => !!g.build?.on), stat('plan', 'obra', 8), stat('pieces', 'piezas', 3), now('hammer', g => ITEMS[g.inv.held?.id]?.tool === 'hammer' || ITEMS[g.inv.held?.id]?.tool === 'martillo')] },
  { id: 'tall', money: 12000, items: [['tablas', 20]], steps: [now('up', g => upstairs(g) >= 1), now('second', g => upstairs(g) >= 2), now('lift', g => !!g.lifted)] },
  { id: 'garden', money: 6000, items: [['abono', 3]], steps: [stat('till', 'labrados', 4), stat('sow', 'sembrados', 4), on('water', 'water', 4), on('feed'), stat('harvest', 'cosechas'), stat('tree', 'arboles')] },
  { id: 'fishing', money: 6000, items: [['cuerda', 2]], steps: [now('seat', g => !!g.fishing?.canUse?.(g.player)), on('bait'), stat('catch', 'peces'), stat('trap', 'nasas')] },
  { id: 'horse', money: 8000, items: [['zanahoria', 4]], steps: [now('mount', g => !!g.player.mount), now('gallop', g => !!g.player.mount && g.player.gait === 2), on('whistle'), on('lead'), on('care'), on('bags')] },
  { id: 'car', money: 8000, items: [], steps: [now('seat', g => !!g.vehicles?.seat), now('engine', g => !!g.vehicles?.seat && !!g.vehicles.engineRuns?.()), now('drive', g => Math.abs(g.vehicles?.drive?.v || 0) > 8.33), on('lights'), on('radio'), on('move', 'seat')] },
  { id: 'ranch', money: 8000, items: [['heno', 6]], steps: [now('own', g => Object.keys(ANIMALS).some(k => !ANIMALS[k].def?.ride && !ANIMALS[k].ride && g.ranch.mine(k).length)), on('pet'), stat('product', 'productos'), now('shut', g => ['gallinero', 'conejera', 'establo'].some(k => g.ranch.placed(k).some(h => h.d.door?.[h.k] === 0)) || g.ranch.animals.some(a => a.type === 'perro' && !a.stray))] },
  { id: 'hunt', money: 8000, items: [['flecha', 10]], steps: [on('track'), stat('follow', 'trailsFollowed'), on('bow', 'bow', 3), stat('kill', 'cazados'), on('gut')] },
  { id: 'caves', money: 8000, items: [['antorcha', 4]], steps: [stat('dig', 'cavados', 3), now('enter', g => g.scene?.kind === 'grid'), stat('mine', 'picados', 5), stat('chest', 'cofres')] },
  { id: 'danger', money: 8000, items: [['bandage', 3]], steps: [now('arm', g => !!ITEMS[g.inv.held?.id]?.weapon || !!ITEMS[g.inv.held?.id]?.gun || !!ITEMS[g.inv.held?.id]?.bow), stat('kill', 'criaturas', 3)] },
  { id: 'water', money: 6000, items: [], steps: [now('swim', g => !!g.player.swim), now('dive', g => !!g.player.headUnder), now('boat', g => !!g.player.boat)] },
  { id: 'work', money: 6000, items: [], steps: [stat('order', 'encargos'), stat('job', 'jobs_done'), stat('deal', 'tratos')] },
  { id: 'fun', money: 5000, items: [], steps: [stat('game', 'games_played'), on('call')] },
  { id: 'travel', money: 8000, items: [], steps: [on('coach'), stat('tower', 'faros'), stat('places', 'lugares', 3), now('city', g => g.city?.rooms.sold > 0), now('flat', g => !!g.city?.rooms.flats.up || (upstairs(g) >= 1 && !!g.city?.rooms.here?.home)), now('halls', g => { const D = g.city?.rooms.halls.done; return !!D && D.ticket + D.candle + D.plan > 0; }), now('way', g => g.passers?.asked > 0)] },
  { id: 'police', money: 12000, items: [], when: g => !!g.police?.on, steps: [now('steal', g => !!g.vehicles?.seat && !!g.streetTheft?.got), now('stars', g => g.police?.stars > 0), now('away', g => !!g.police?.escaped), now('station', g => !!g.city?.rooms.here && (g.city.rooms.here.kind === 20 || KINDS[g.city.rooms.here.kind] === 'guards'))] },
  { id: 'dealer', money: 10000, items: [], when: g => !!g.dealer && !g.vehicles?.off, steps: [now('shop', g => !!g.city?.rooms.here && (g.city.rooms.here.kind === 21 || KINDS[g.city.rooms.here.kind] === 'garage')), now('bank', g => !!g.loans?.seen), now('buy', g => g.dealer?.done.buy > 0)] },
  { id: 'business', money: 10000, items: [], steps: [on('open')] },
  { id: 'couple', money: 5000, items: [], when: g => !!g.live?.joined, steps: [on('kiss'), on('hug')] },
].map(c => ({ ...c, items: c.items.filter(([id]) => ITEMS[id]) }));   // (an item of another version is left out)

// The keys in the hints: as they are set on the computer; on a phone, its buttons by their names (those of ⋯, with it before)
const KEYS = { e: 'KeyE', f: 'KeyF', x: 'KeyX', q: 'KeyQ', c: 'KeyC', b: 'KeyB', r: 'KeyR', y: 'KeyY', n: 'KeyN', o: 'KeyO', j: 'KeyJ', m: 'KeyM', z: 'KeyZ', i: 'KeyI', k: 'KeyK', l: 'KeyL', v: 'KeyV', w: 'KeyW', tab: 'Tab', space: 'Space', shift: 'ShiftLeft', ctrl: 'ControlLeft' };
const ON_PHONE = { space: 'touch.jump', shift: 'touch.shift', ctrl: 'touch.shift', tab: 'touch.f', i: 'touch.i', m: 'touch.m', c: 'touch.c', f: 'touch.ride' };
const IN_MORE = { b: 'touch.b', j: 'touch.j', o: 'touch.o', v: 'touch.z', q: 'touch.q', r: 'touch.r', n: 'touch.n' };
export const onPhone = () => typeof document !== 'undefined' && !!document.body?.classList.contains('mobile');
function keys() {
  const phone = onPhone(), out = {};
  // (E, X and Y are rows over the thing or the person, with that letter: ui/prompts.js)
  for (const [k, code] of Object.entries(KEYS)) out[k] = phone && (k === 'e' || k === 'x' || k === 'y') ? k.toUpperCase() : phone && ON_PHONE[k] ? t(ON_PHONE[k]) : phone && IN_MORE[k] ? `⋯ › ${t(IN_MORE[k])}` : keyLabel(code);
  return out;
}
export const nameOf = c => t(`guide.${c.id}`);
export const textOf = (c, s) => t(`guide.${c.id}.${s.id}`);
export function hintOf(c, s) {
  const k = `guide.${c.id}.${s.id}.hint`, K = keys();
  if (onPhone()) { const v = t(k + '_touch', K); if (v !== k + '_touch') return v; }
  return t(k, K);
}

export class Guide {
  constructor(game) {
    this.game = game;
    this.seen = {};        // what WATCH has counted since the game was opened: key → how many times
    this.at = {};          // chapter → which step it is on (its length: finished)
    this.follow = null;    // the chapter followed, or null
    this.off = false;      // put away: nothing at the top left, till one is followed again in the journal
    this.base = null; this.mem = {}; this.t = 0; this.watched = false;
  }
  // (a game from before the missions: what its statistics say it has done already counts, without a reward)
  reset(save) {
    const s = save.guide;
    this.at = {}; this.base = null; this.mem = {}; this.off = !!s?.off; this.follow = null;
    for (const c of GUIDE) { const n = s?.at?.[c.id]; if (Number.isInteger(n) && n > 0) this.at[c.id] = Math.min(n, c.steps.length); }
    if (s?.follow && this.chapter(s.follow) && !this.over(this.chapter(s.follow))) { this.follow = s.follow; this.base = Number.isFinite(s.base) ? s.base : null; }
    this.fresh = !s;
  }
  save(out) { const c = this.now, st = c && this.stepOf(c); out.guide = { at: { ...this.at }, follow: this.follow, off: this.off, ...(st?.stat && this.base !== null && { base: this.base }) }; }
  chapter(id) { return GUIDE.find(c => c.id === id) || null; }
  stepOf(c) { return c.steps[this.at[c.id] || 0]; }
  over(c) { return (this.at[c.id] || 0) >= c.steps.length; }
  get now() { return this.follow && !this.off ? this.chapter(this.follow) : null; }
  get finished() { return GUIDE.every(c => this.over(c) || (c.when && !c.when(this.game))); }

  // Wraps the methods of WATCH, once, on this game's own systems
  watch() {
    this.watched = true;
    for (const [key, [sys, method, counts, was]] of Object.entries(WATCH)) {
      const S = sys.split('.').reduce((o, k) => o?.[k], this.game), fn = S?.[method];
      if (typeof fn !== 'function') continue;
      const G = this;
      S[method] = function (...a) {
        let before = null;
        try { before = was ? was(this, a) : null; } catch { before = null; }
        const r = fn.apply(this, a);
        try { if (counts(r, a, this, before)) G.seen[key] = (G.seen[key] || 0) + 1; } catch { /* (a count missed is no reason to stop what was being done) */ }
        return r;
      };
    }
  }
  update(dt) {
    const g = this.game;
    if (!g.player || Profile.server) return;
    if (!this.watched) this.watch();
    if ((this.t += dt) < 0.1) return;
    this.t = 0;
    if (!g.steps?.over) return;   // (the first steps go first)
    if (this.fresh) { this.fresh = false; this.already(); }
    if (this.off) return;
    if (!this.follow) { this.next(); if (!this.follow) return; }
    this.check();
  }
  // What an old game has done already, by its statistics: those steps at the front of each chapter are ticked off
  already() {
    for (const c of GUIDE) {
      let i = this.at[c.id] || 0;
      while (i < c.steps.length && c.steps[i].stat && this.game.stats.get(c.steps[i].stat) >= c.steps[i].need) i++;
      if (i) this.at[c.id] = i;
    }
  }
  // The next chapter still to do, in the order of the list
  next() {
    const c = GUIDE.find(o => !this.over(o) && (!o.when || o.when(this.game)));
    this.follow = c?.id || null; this.base = null; this.mem = {};
  }
  countOf(s) { return s.stat ? this.game.stats.get(s.stat) : s.on.reduce((n, k) => n + (this.seen[k] || 0), 0); }
  progress() {
    const c = this.now, s = c && this.stepOf(c);
    if (!s || s.done || this.base === null) return null;
    return [Math.max(0, Math.min(s.need, this.countOf(s) - this.base)), s.need];
  }
  check() {
    const c = this.now, s = c && this.stepOf(c);
    if (!s) return;
    if (!s.done && this.base === null) this.base = this.countOf(s);
    const p = this.progress();
    let ok = false;
    try { ok = s.done ? !!s.done(this.game, this.mem) : p[0] >= p[1]; } catch { ok = false; }
    if (ok) this.tick(c, s, true);
  }
  // A step done (or skipped: done false, which pays nothing by itself; the chapter still pays if anything in it was done)
  tick(c, s, done) {
    const g = this.game, i = (this.at[c.id] || 0) + 1;
    this.at[c.id] = i; this.base = null; this.mem = {};
    if (done) this.did = c.id;
    if (i < c.steps.length) { if (done) { Audio.pickup?.(); hud.toast(t('guide.done', { what: textOf(c, s) }), 'good'); } return; }
    if (this.did === c.id) {
      g.addMoney?.(c.money);
      for (const [id, n] of c.items) { const left = g.inv.add(id, n); if (left) g.gather.throwOut(id, left); }
      Audio.unlock();
      hud.toast(t('guide.chapter_done', { name: nameOf(c), money: c.money }), 'good');
    }
    this.did = null;
    this.next();
    if (!this.follow) hud.toast(t('guide.all_done'), 'good');
    g.onSave?.();
  }
  // From the journal or the box at the top left
  choose(id) { const c = this.chapter(id); if (!c) return; if (this.over(c)) this.at[c.id] = 0; this.off = false; this.follow = id; this.base = null; this.mem = {}; this.did = null; }
  skip() { const c = this.now, s = c && this.stepOf(c); if (s) this.tick(c, s, false); }
  leave() { this.off = true; this.base = null; this.mem = {}; }
  async askLeave() {
    const g = this.game;
    if (g.busy || hud.dialogOpen) return;
    g.busy = true;
    const pick = await hud.ask(t('guide.title'), t('guide.leave'), [t('guide.leave.skip'), t('guide.leave.off'), t('guide.leave.no')]);
    g.busy = false;
    if (pick === 0) this.skip(); else if (pick === 1) this.leave();
  }
  // What the box at the top left shows (steps.js paint): { key, title, text, hint }, or null
  box() {
    const c = this.game.steps?.over ? this.now : null, s = c && this.stepOf(c);
    if (!s) return null;
    const p = this.progress(), n = (this.at[c.id] || 0) + 1;
    return { key: `guide|${c.id}|${n}|${p || ''}|${getLang()}|${onPhone()}`, title: t('guide.box', { name: nameOf(c), n, total: c.steps.length }), text: textOf(c, s) + (p && p[1] > 1 ? ` (${p[0]}/${p[1]})` : ''), hint: hintOf(c, s) };
  }
  journal() {
    const done = GUIDE.filter(c => this.over(c)).length, cur = this.now;
    const btn = (what, text) => `<button type="button" class="btn" ${what} style="width:auto;display:inline-block;margin:4px 6px 0 0;padding:2px 10px;font-size:14px">${text}</button>`;
    const rows = [...GUIDE].sort((a, b) => (b === cur) - (a === cur)).map(c => {   // (the one followed, on top and open)
      const i = this.at[c.id] || 0, over = this.over(c), here = cur === c;
      const list = c.steps.map((s, k) => `<div style="margin:2px 0 2px 14px${k < i ? ';opacity:.6' : ''}">${k < i ? '✓' : here && k === i ? '▸' : '·'} ${textOf(c, s)}<br><small>${hintOf(c, s)}</small></div>`).join('');
      const go = here ? btn('data-guide-skip', t('guide.leave.skip')) + btn('data-guide-off', t('guide.leave.off')) : btn(`data-guide-on="${c.id}"`, t(over ? 'guide.again' : 'guide.follow'));
      return `<details class="j-row ach ${over ? 'done' : ''}" style="display:block"${here ? ' open' : ''}><summary style="cursor:pointer"><b>${over ? '✓' : here ? '▸' : '·'} ${nameOf(c)}</b> <small>${Math.min(i, c.steps.length)}/${c.steps.length} · ${t('guide.pays', { money: c.money })}</small></summary>${list}${go}</details>`;
    }).join('');
    return `<h3>${t('guide.title')}</h3><p class="j-note">${t('guide.note', { n: done, total: GUIDE.length })}</p>${rows}`;
  }
  // A click in that page: true if it was one of its buttons
  clicked(el) {
    const on = el.closest?.('[data-guide-on]');
    if (on) { this.choose(on.dataset.guideOn); return true; }
    if (el.closest?.('[data-guide-skip]')) { this.skip(); return true; }
    if (el.closest?.('[data-guide-off]')) { this.leave(); return true; }
    return false;
  }
}
