// Survival S5 (docs/planes/PLAN-supervivencia.md): the bladder and the hygiene, as in The Sims 4.
//   bladder 0..100: fills slowly by itself (FILL_H hours) and with what you drink (DRINK_K per thirst unit, needs.quench).
//     Relief (relieve): sitting on a toilet (inodoro) empties it by itself; outdoors, crouched for RELIEF_S seconds.
//     Neighbours within SEEN_M who see it (stealth.watchers) remark it, and on village land it costs reputation. Indoors,
//     not on a toilet: no. At 100: an accident (wet trousers, dirt, shame, reputation if anyone sees it).
//   hygiene 0..100: the body's dirt, mud and blood (body.js), the sweat (heat, sprinting) and the hours since the last wash
//     (a bath: body.freshUntil; swimming washes a little). Under SMELLY the neighbours smell it (remarks 'smelly').
// Contract: Hygiene(game) on combat.hyg; update(dt); relieve() → '' or why not; hygiene(); smelly(); accidentToday();
// save(); reset(save)
import { t } from './i18n.js';

const FILL_H = 5, DRINK_K = 2.5, URGE = 80, RELIEF_S = 12, SEEN_M = 12, SMELLY = 35;
const SWEAT_H = 3;            // hours of steady sweating that make the sweat 100
const UNWASHED_PER_DAY = 25;  // hygiene points lost per real day without a wash
const now = () => Date.now();

export class Hygiene {
  constructor(game) { this.game = game; this.clear(); }
  clear() { this.bladder = 10; this.sweat = 0; this.washedAt = now(); this.accDay = -1; this.relief = null; this.lastThirst = null; this.urged = false; }
  save() { return { b: Math.round(this.bladder), s: Math.round(this.sweat), w: this.washedAt, a: this.accDay }; }
  reset(s) {
    this.clear();
    if (!s) return;
    if (Number.isFinite(s.b)) this.bladder = s.b;
    if (Number.isFinite(s.s)) this.sweat = s.s;
    if (Number.isFinite(s.w)) this.washedAt = s.w;
    if (Number.isFinite(s.a)) this.accDay = s.a;
  }
  // A bath (whole) or a scrub (half of the days off); soap takes the sweat too
  washed(soap, half = false) {
    this.washedAt = half ? Math.max(this.washedAt, (this.washedAt + now()) / 2) : now();
    this.sweat = soap ? 0 : this.sweat * 0.4;
    if (!half) this.game.combat?.mind?.feel('bathed', soap ? 20 : 12);
  }
  hygiene() {
    const b = this.game.body, days = (now() - this.washedAt) / 864e5;
    const dirt = b ? b.dirt * 0.35 + b.mud * 0.2 + b.blood * 0.3 : 0;
    const clothes = this.game.laundry?.smell() || 0;   // (dirty clothes smell too: laundry.js, ?ropasucia=0 none)
    return Math.max(0, Math.min(100, 100 - dirt - clothes - this.sweat * 0.3 - days * UNWASHED_PER_DAY));
  }
  smelly() { return !!this.game.combat?.survival && this.hygiene() < SMELLY; }
  accidentToday() { return this.accDay >= 0 && this.accDay === this.game.days?.dayIndex; }
  say(k, vars) { this.game.gather?.float(t(k, vars), '#ffe0a0'); }
  // The neighbours near enough to see you now
  seers() {
    const g = this.game, p = g.player, out = [];
    for (const [id, n] of g.stealth?.watchers?.() || []) if (Math.hypot(n.x - p.x, n.y - p.y) < SEEN_M) out.push(id);
    return out;
  }
  shame(why, pts) {
    const g = this.game, p = g.player, seen = this.seers();
    if (!seen.length) return false;
    g.reputation?.change?.(-pts, why);
    this.say('hyg.seen');
    g.combat?.mind?.feel('seen');
    return true;
  }
  onToilet() {
    const g = this.game, p = g.player, w = g.world;
    if (!p?.pose || g.scene !== w) return false;
    return (w.placedNear?.(p.x, p.y, 1.2) || []).some(o => o.placed === 'inodoro');
  }
  relieve() {
    const g = this.game, p = g.player;
    if (!p || !g.combat?.survival) return 'no';
    if (this.bladder < 15) return 'empty';
    if (this.onToilet()) { this.bladder = 0; this.urged = false; this.say('hyg.relieved_toilet'); return ''; }
    if (g.indoors || g.scene !== g.world) return 'indoors';
    if (p.mount || p.boat || p.aboard || p.swim) return 'no';
    p.crouch = true;
    this.relief = { t: RELIEF_S, x: p.x, y: p.y };
    this.say('hyg.relieving');
    return '';
  }
  update(dt) {
    const g = this.game, C = g.combat, p = g.player, b = g.body;
    if (!C?.survival || !p) { this.lastThirst = null; return; }
    // the bladder: by itself and with what is drunk
    this.bladder += dt * 100 / (FILL_H * 3600);
    const th = g.needs?.thirst;
    if (Number.isFinite(th)) { if (this.lastThirst !== null && th > this.lastThirst) this.bladder += (th - this.lastThirst) * DRINK_K; this.lastThirst = th; }
    // on a toilet it goes by itself
    if (this.bladder >= 15 && this.onToilet()) { this.bladder = 0; this.urged = false; this.say('hyg.relieved_toilet'); }
    // relieving outdoors: crouched and still
    if (this.relief) {
      const r = this.relief;
      if (Math.hypot(p.x - r.x, p.y - r.y) > 0.4 || !p.crouch) { this.relief = null; this.say('hyg.relief_stopped'); }
      else if ((r.t -= dt) <= 0) { this.relief = null; this.bladder = 0; this.urged = false; if (!this.shame('relief', 2)) this.say('hyg.relieved'); }
    }
    if (this.bladder >= URGE && (!this.urged || Date.now() - this.urged > 600e3)) { this.urged = Date.now(); this.say('hyg.urge'); }
    if (this.bladder >= 100) {
      this.bladder = 0; this.urged = false; this.relief = null;
      if (b) { b.wetLegs = 100; b.dirt = Math.min(100, b.dirt + 15); }
      this.accDay = g.days?.dayIndex ?? -1;
      g.combat?.mind?.feel('accident');
      this.say('hyg.accident');
      this.shame('accident', 4);
    }
    // the sweat: heat and sprinting; it dries off slowly
    const hot = (b?.heat || 0) > 0.3 || p.sprinting;
    this.sweat = Math.max(0, Math.min(100, this.sweat + (hot ? dt * 100 / (SWEAT_H * 3600) : -dt * 100 / (12 * 3600))));
    // (a bath or a scrub: washed, body.js) swimming washes a little
    if (p.swim) { this.washedAt = Math.max(this.washedAt, now() - 6 * 3600e3); this.sweat = Math.max(0, this.sweat - dt * 2); }
  }
}
