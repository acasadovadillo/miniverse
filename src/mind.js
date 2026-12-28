// Survival S6 (docs/planes/PLAN-supervivencia.md): the mind. Mood from reasons, as the Sims' emotions; stress, panic and
// boredom, as in Project Zomboid; and Focus, as in GTA 6, without slow motion (the game is realistic: it only steadies
// the aim).
//   mood -100..100: the sum of the reasons now. Two kinds: states read every second (pain, hunger, cold, smell, company…)
//     and moments with a duration (feel(id, v, minutes): a bath, a good meal, a good or bad night, an accident…).
//   stress 0..100: goes towards what threatens you (wolves near, a fight, low health, bleeding, freezing, starving) and
//     falls when calm, faster sitting, lying or indoors. Panic: stress ≥ PANIC with a threat near.
//   boredom 0..100: rises standing about awake, falls moving, working and in company.
//   focus 0..100: spent while the bow is drawn, back when not aiming; its top falls with stress and tiredness.
// Effects (small): the aim (shake), the sleep (sleepMul), the training (trainMul).
// Contract: Mind(game) on combat.mind; update(dt); feel(id, v, min); mood(); word(); reasons(n); panic; shake(s);
// sleepMul(); trainMul(); save(); reset(save); clear()
import { t } from './i18n.js';
import { trophyNear, TROPHY_MOOD } from './legendtrophy.js';

const PANIC = 80, THREAT_M = 30;
const MOMENTS = {   // the default value and minutes of each moment
  bathed: [15, 120], ate_well: [10, 60], slept_well: [15, 240], slept_badly: [-12, 180], accident: [-25, 360],
  seen: [-15, 120], hurt_bad: [-15, 120], scared: [-10, 30], loved: [12, 90], show: [15, 180], candle: [8, 120], teeth: [6, 180], massage: [14, 180],
};
const now = () => Date.now();

export class Mind {
  constructor(game) { this.game = game; this.clear(); this._why = []; }
  clear() { this.moments = {}; this.stress = 0; this.boredom = 0; this.focus = 100; this.panic = false; this.st = {}; this.mv = null; this.restLow = false; this.t = 0; }
  save() { return { m: this.moments, s: Math.round(this.stress), b: Math.round(this.boredom), f: Math.round(this.focus) }; }
  reset(s) {
    this.clear();
    if (!s) return;
    const T = now();
    for (const [k, v] of Object.entries(s.m || {})) if (v?.u > T && MOMENTS[k]) this.moments[k] = v;
    if (Number.isFinite(s.s)) this.stress = s.s;
    if (Number.isFinite(s.b)) this.boredom = s.b;
    if (Number.isFinite(s.f)) this.focus = s.f;
  }
  feel(id, v, min) {
    const d = MOMENTS[id] || [0, 30];
    this.moments[id] = { v: v ?? d[0], u: now() + (min ?? d[1]) * 60e3 };
  }
  // The threats near you now (a word for the panel), or ''
  threat() {
    const g = this.game, p = g.player;
    for (const a of g.wildlife?.list || []) if (a.type === 'lobo' && !a.dead && Math.hypot(a.x - p.x, a.y - p.y) < THREAT_M) return 'wolves';
    if (g.brawl?.stance && g.brawl.nearestFoe?.()) return 'fight';
    const W = g.combat?.wounds;
    if (W && !W.off && W.health?.() < 0.35) return 'dying';
    return '';
  }
  // The states, read each second: id → value
  states() {
    const g = this.game, C = g.combat, W = C.wounds, T = W?.temp, N = g.needs, H = C.hyg, p = g.player, s = this.st;
    for (const k in s) delete s[k];
    const pain = W && !W.off ? W.pain() : 0;
    if (pain > 0.15) s.pain = -Math.round(40 * pain);
    if (C.hunger <= 4) s.hungry = -15; else if (C.hunger >= 16 && C.nutri?.sat > 0) s.full = 5;
    if (N?.thirst <= 4) s.thirsty = -15;
    const st = T?.stage?.() || '';
    if (st.startsWith('hypo')) s.cold = -10 * +st.slice(4); else if (st.startsWith('heat')) s.hot = -10 * +st.slice(4);
    if (N?.rest < 15) s.tired = -12;
    if (H?.smelly()) s.smelly = -8;
    if (H?.bladder >= 80) s.bladder = -10;
    if (C.nutri?.poison) s.sick = -15; else if (C.cold?.state() === 'sick') s.sick = -10;
    if (C.med?.upsetNow()) s.upset = -10;   // (too many painkillers: medicine.js)
    if (C.nutri?.buff?.('tipsy')) s.tipsy = 8;
    if (g.body?.partnerNear?.(p)) s.company = 12;
    if (trophyNear(g)) s.trophy = TROPHY_MOOD;   // (a legend's trophy up near you: legendtrophy.js)
    if (this.boredom > 60) s.bored = -Math.round((this.boredom - 60) / 4);
    if (this.stress > 40) s.stressed = -Math.round((this.stress - 40) / 2);
    return s;
  }
  mood() {
    let m = 0;
    const T = now();
    for (const v of Object.values(this.st)) m += v;
    for (const [k, v] of Object.entries(this.moments)) if (v.u > T) m += v.v; else delete this.moments[k];
    return Math.max(-100, Math.min(100, m));
  }
  word() { const m = this.mood(); return m >= 30 ? 'happy' : m >= 10 ? 'fine' : m > -10 ? 'normal' : m > -35 ? 'sad' : 'miserable'; }
  // The n strongest reasons, as [id, value]
  reasons(n = 3) {
    const r = this._why; r.length = 0;
    for (const [k, v] of Object.entries(this.st)) r.push([k, v]);
    const T = now();
    for (const [k, v] of Object.entries(this.moments)) if (v.u > T) r.push([k, v.v]);
    return r.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).slice(0, n);
  }
  update(dt) {
    const g = this.game, C = g.combat, p = g.player;
    if (!C?.survival || !p) return;
    // focus: spent while the bow is drawn
    const top = 100 * (1 - this.stress / 200) * ((g.needs?.rest ?? 100) < 30 ? 0.7 : 1);
    const drawn = g.archery?.drawT != null;
    this.bar(drawn);
    if (drawn) this.focus = Math.max(0, this.focus - dt * 9);
    else this.focus = Math.min(top, this.focus + dt * (this.stress > 50 ? 1.2 : 2.5));
    if ((this.t -= dt) > 0) return;
    const h = 1 - this.t; this.t = 1;
    this.states();
    // stress
    const W = C.wounds, threat = this.threat(), calm = !!(p.pose || g.indoors);
    let aim = threat === 'wolves' ? 70 : threat === 'fight' ? 85 : threat === 'dying' ? 95 : 0;
    if (W && !W.off && W.blood < 0.8) aim = Math.max(aim, 55);
    if (this.st.cold <= -20 || C.hunger <= 0) aim = Math.max(aim, 50);
    if (aim > this.stress) this.stress = Math.min(aim, this.stress + h * 6);
    else this.stress = Math.max(aim, this.stress - h * (calm ? 0.25 : 0.1) * (this.st.company ? 2 : 1) * (this.st.tipsy ? 1.5 : 1));
    const was = this.panic;
    this.panic = this.stress >= PANIC && !!threat;
    if (this.panic && !was) { g.gather?.float(t('mind.panic'), '#ff9a5e'); this.feel('scared'); }
    // boredom: standing about awake
    const mv = this.mv || (this.mv = { x: p.x, y: p.y, t: 0 });
    mv.t += h;
    if (mv.t >= 20) {
      const moved = Math.hypot(p.x - mv.x, p.y - mv.y) > 3;
      const busy = moved || g.fishing?.cast || g.archery?.drawT != null || this.st.company || p.pose?.bed;
      this.boredom = Math.max(0, Math.min(100, this.boredom + (busy ? -4 : 2.5)));
      mv.x = p.x; mv.y = p.y; mv.t = 0;
    }
    // a night: rest from low to full
    const rest = g.needs?.rest;
    if (Number.isFinite(rest)) {
      if (rest < 60) this.restLow = true;
      else if (rest >= 95 && this.restLow) { this.restLow = false; this.feel((g.needs.quality?.(p) ?? 1) >= 0.8 ? 'slept_well' : 'slept_badly'); }
    }
    if (W && !W.off && W.pain() > 0.6 && !this.moments.hurt_bad) this.feel('hurt_bad');
  }
  // The aim's shake, with the mind: focus steadies it (up to half), none left or panic shake it more
  shake(s) {
    const g = this.game;
    if (!g.combat?.survival) return s;
    if (this.focus > 15) s *= 1 - 0.5 * Math.min(1, this.focus / 100);
    else s += 0.02;
    if (this.panic) s += 0.04; else if (this.stress > 60) s += 0.01;
    return s;
  }
  // The Focus bar, under the middle of the screen, only while the bow is drawn
  bar(on) {
    if (!on && !this._bar) return;
    if (!this._bar) {
      const el = this._bar = document.createElement('div');
      el.id = 'focus-bar';
      el.style.cssText = 'position:fixed;left:50%;bottom:22%;width:120px;height:5px;margin-left:-60px;border-radius:3px;background:rgba(0,0,0,.45);box-shadow:0 0 0 1px rgba(255,255,255,.18);pointer-events:none;z-index:5;transition:opacity .2s;opacity:0';
      el.innerHTML = '<div style="height:100%;width:100%;border-radius:3px;background:#f2f2f2;transform-origin:left;transition:transform .1s"></div>';
      document.body.append(el);
    }
    const v = on ? Math.round(this.focus) : -1;
    if (v === this._barV) return;
    this._barV = v;
    this._bar.style.opacity = on ? '0.9' : '0';
    if (on) { const f = this._bar.firstChild; f.style.transform = `scaleX(${v / 100})`; f.style.background = v <= 15 ? '#ff9a5e' : '#f2f2f2'; }
  }
  sleepMul() { return 1 - 0.3 * this.stress / 100; }
  trainMul() { const m = this.mood(); return m >= 30 ? 1.2 : m <= -30 ? 0.8 : 1; }
}
