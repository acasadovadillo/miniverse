// Time trials with records on the board (PENDIENTES.md #7). From the village board you start a course: a countdown, then a
// clock, and a string of flags to pass in order (the marked route points at the next one; within FLAG_R of it it counts).
// On foot or on horseback (each with its own record); in a car, a cart or a boat it does not count. The best times are
// written on the board, beside the village's (some neighbours have run it before you: the time to beat). Records are of
// this player: the save (races). A bet against the village's best can go on a run: double back if it is beaten.
import { WALK_NODES } from './world/village.js';
import { PEOPLE } from './neighbors.js';
import { dxOf } from './world/planet.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';
import { Jumps } from './jumps.js';

const FLAG_R = 3, MAX_S = 600, LOST_M = 160, STAKES = [1000, 2500, 5000, 10000];
// The courses: the flags (village nodes, or [x, y]) and the village's best (who, seconds) on foot and on horseback
export const COURSES = {
  loop: { flags: ['plaza', 'p29', 'p37', 'tavern_door', 'p46', 'door_bruno', 'road_s', 'door_dani', 'door_rosa', 'pond_s', 'board'], best: { foot: ['dani', 74], horse: ['paco', 41] } },
  sprint: { flags: ['p29', 'p37', 'p46', 'p55', 'road_s'], best: { foot: ['lia', 31], horse: ['bruno', 19] } },
};
const at = f => (Array.isArray(f) ? f : WALK_NODES[f]);
export const clock = s => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;

export class Races {
  // (jumps: the stunt jumps by the roads, src/jumps.js; their records go in best.jumps, saved with these. ?jumps=0: none)
  constructor(game) { this.game = game; this.best = {}; this.run = null; this.el = null; this.jumps = apagada('jumps') ? null : new Jumps(game, this); }
  reset(save) { this.best = { ...(save.races || {}) }; this.stop(); this.jumps?.reset(); }
  save(out) { out.races = this.best; }

  modeOf(p) { return p.aboard || p.boat || p.drive ? null : p.mount ? 'horse' : 'foot'; }
  rows() {
    const name = id => PEOPLE[id]?.name || id;
    return Object.entries(COURSES).map(([k, C]) => {
      const mine = this.best[k] || {}, line = m => {
        const [who, s] = C.best[m], me = mine[m];
        return t('race.rec', { mode: t(`race.mode.${m}`), who: name(who), t: clock(s), me: me ? clock(me) : '—' });
      };
      return { k, text: t(`race.${k}`), more: [line('foot'), line('horse')] };
    });
  }
  // (board.js) The board's page of the courses: read the records, start one
  async board() {
    const R = this.rows(), opts = [...R.map(r => t('race.row', { name: r.text })), ...(this.jumps ? [t('jump.board')] : []), t('common.back')];
    const pick = await hud.ask(t('race.board'), R.map(r => `${r.text}: ${r.more.join(' · ')}`).join('\n'), opts);
    if (this.jumps && pick === R.length) return this.jumps.board();   // (the stunt jumps: jumps.js)
    if (pick < 0 || pick >= R.length) return false;
    // (a bet against the village's best, Anselmo keeps the money: double back if it is beaten, as one goes now)
    const g = this.game, mode = g.player && this.modeOf(g.player), C = COURSES[R[pick].k];
    if (mode) {
      const can = STAKES.filter(n => n <= g.money), [who, s] = C.best[mode];
      // (on foot, the record's holder may run it with you: PENDIENTES.md #13)
      let vs = null;
      if (mode === 'foot' && PEOPLE[who] && g.neighbors?.introduced?.(who)) {
        const v = await hud.ask(t('race.vs_title'), t('race.vs_text', { who: PEOPLE[who].name }), [t('race.vs_alone'), t('race.vs_who', { who: PEOPLE[who].name })]);
        if (v < 0) return false;
        if (v === 1) vs = who;
      }
      const b = await hud.ask(t('race.bet_title'), t(vs ? 'race.bet_text_vs' : 'race.bet_text', { who: PEOPLE[who]?.name || who, t: clock(s), mode: t(`race.mode.${mode}`) }), [t('race.bet_none'), ...can.map(n => t('race.bet_n', { n }))]);
      if (b < 0) return false;
      if (b > 0) { if (g.money < can[b - 1]) return false; g.addMoney(-can[b - 1]); }
      return this.start(R[pick].k, b > 0 ? can[b - 1] : 0, vs);
    }
    return this.start(R[pick].k);
  }
  start(k, bet = 0, vs = null) {
    const g = this.game, p = g.player, mode = p && this.modeOf(p);
    if (!mode) { Audio.error?.(); hud.toast?.(t('race.no_vehicle'), 'bad'); if (bet) this.game.addMoney(bet); return false; }
    const flags = COURSES[k].flags.map(at).filter(Boolean);
    this.run = { k, mode, flags, i: 0, t: -3, x: p.x, y: p.y, beep: 3, bet };
    // (the rival: off beside you, along the flags in straight lines, a little slower than their record or so)
    if (vs) {
      const pts = [[p.x + 1.2, p.y], ...flags], seg = [];
      let len = 0;
      for (let i = 1; i < pts.length; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); seg.push(l); len += l; }
      this.run.rival = { id: vs, pts, seg, len, T: Math.round(COURSES[k].best.foot[1] * (1.02 + Math.random() * 0.14) * 10) / 10, told: false };
    }
    this.show();
    return true;
  }
  stop(why) {
    if (this.run && why) hud.toast?.(t(`race.${why}`) + (this.run.bet ? ` · ${t('race.bet_lost', { n: this.run.bet })}` : ''), 'bad');
    if (this.run?.routed) this.game.route?.clear?.();
    this.run = null;
    if (this.el) this.el.hidden = true;
  }
  show() {
    if (!this.el) {
      this.el = document.createElement('div');
      this.el.id = 'race-clock';
      this.el.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);font:700 22px/1.2 system-ui,sans-serif;color:#fff;background:rgba(20,16,12,.62);padding:6px 16px;border-radius:10px;z-index:9;pointer-events:none;text-align:center;text-shadow:0 1px 2px #000';
      document.body.appendChild(this.el);
    }
    this.el.hidden = false;
    this.paint();
  }
  paint() {
    const r = this.run;
    if (!r || !this.el) return;
    this.el.textContent = r.t < 0 ? String(Math.ceil(-r.t)) : `${clock(r.t)} · ${t('race.flag', { n: r.i + 1, m: r.flags.length })}`;
  }
  aim() {
    const r = this.run, f = r.flags[r.i];
    r.routed = !!this.game.route?.set?.({ x: f[0], y: f[1], kind: 'point', name: t('race.flag', { n: r.i + 1, m: r.flags.length }) });
  }
  // (neighbors.js whereAt) Where the rival is, running beside you: null for anyone else
  at(id) {
    const R = this.run?.rival;
    if (!R || R.id !== id) return null;
    const t = this.run.t;
    let d = Math.max(0, Math.min(R.len, t / R.T * R.len)), i = 0;
    while (i < R.seg.length - 1 && d > R.seg[i]) { d -= R.seg[i]; i++; }
    const [x0, y0] = R.pts[i], [x1, y1] = R.pts[i + 1], k = R.seg[i] ? Math.min(1, d / R.seg[i]) : 1, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1;
    const x = x0 + dx * k, y = y0 + dy * k, moving = t >= 0 && t < R.T;
    return { x, y, dx: dx / L, dy: dy / L, spot: { x, y, yaw: null }, moving, yaw: null };
  }
  update(dt) {
    const r = this.run, g = this.game, p = g.player;
    this.jumps?.update(dt);
    if (!r) return;
    if (r.rival && !r.rival.told && r.t >= r.rival.T) { r.rival.told = true; hud.toast?.(t('race.vs_in', { who: PEOPLE[r.rival.id]?.name || r.rival.id, t: clock(r.rival.T) }), 'bad'); }
    if (!p || g.scene !== g.world || g.dying || p.down) return this.stop('lost');
    if (r.t < 0) {
      // (the countdown: standing where it began)
      r.t += dt;
      if (-r.t < r.beep - 1 && r.beep > 0) { r.beep--; Audio.tick?.(); }
      if (Math.hypot(dxOf(p.x, r.x), p.y - r.y) > 2) { r.x = p.x; r.y = p.y; }
      if (r.t >= 0) { r.t = 0; Audio.unlock?.(); this.aim(); }
      return this.paint();
    }
    r.t += dt;
    if (this.modeOf(p) !== r.mode) return this.stop('changed');
    if (r.t > MAX_S) return this.stop('slow');
    const f = r.flags[r.i], d = Math.hypot(dxOf(f[0], p.x), f[1] - p.y);
    if (d > LOST_M) return this.stop('lost');
    if (d <= FLAG_R) {
      r.i++;
      Audio.pickup?.();
      if (r.i >= r.flags.length) return this.finish();
      this.aim();
    }
    this.paint();
  }
  finish() {
    const r = this.run, s = Math.round(r.t * 10) / 10, mine = (this.best[r.k] ||= {}), old = mine[r.mode], town = COURSES[r.k].best[r.mode][1];
    if (!old || s < old) mine[r.mode] = s;
    const key = s < town ? 'race.done_town' : !old || s < old ? 'race.done_best' : 'race.done';
    if (r.routed) this.game.route?.clear?.();
    this.run = null;
    if (this.el) this.el.hidden = true;
    Audio.unlock?.();
    hud.toast?.(t(key, { t: clock(s), old: old ? clock(old) : '—' }), 'good');
    // (against a rival: whoever came in first; they like the run either way)
    const goal = r.rival ? r.rival.T : town, won = s < goal;
    if (r.rival) { const who = PEOPLE[r.rival.id]?.name || r.rival.id; hud.toast?.(t(won ? 'race.vs_won' : 'race.vs_lost', { who, t: clock(r.rival.T) }), won ? 'good' : 'bad'); this.game.neighbors?.addPoints?.(r.rival.id, 6); }
    if (r.bet) { if (won) this.game.addMoney(r.bet * 2); hud.toast?.(t(won ? 'race.bet_won' : 'race.bet_lost', { n: won ? r.bet * 2 : r.bet }), won ? 'good' : 'bad'); }
    this.game.onSave?.();
  }
}
