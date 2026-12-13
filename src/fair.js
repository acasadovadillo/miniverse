// The travelling fair (PENDIENTES.md #18). Every 12 days it stays 3 (and on the calendar's festivals, festivals.js), from 10 to
// 23, by the plaza: a shooting gallery, the horseshoes, the strength hammer and the prize stall. Each game is 5 coins and
// three goes at a bar (press when the mark is in the middle; the hammer, when it is at the top): tickets by how good. The
// tickets (kept) buy prizes. Drawn by three/fair3d.js: the market's stalls, and the hammer's post with its bell.
import { PLAZA } from './world/village.js';
import { festivalOn } from './festivals.js';
import { ITEMS } from './items.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';

export const FAIR = { EVERY: 12, STAYS: 3, HOURS: [10, 23], PRICE: 5, TRIES: 3, REACH: 2.4 };
export const GAMES = {
  shoot: { model: 'village:stall2', speed: 2.1, zone: 0.1 },
  shoes: { model: 'village:stall', speed: 1.6, zone: 0.13 },
  hammer: { model: null, speed: 1.3, zone: 0.06, up: true },
};
export const PRIZES = [['pelota', 3], ['lazo', 4], ['sidra', 5], ['rattle', 6], ['tarta_calabaza', 8], ['lasso', 12]];
// Where the four go, round the plaza (the first ones with room): [x, y, yaw]
const SPOTS = [[13.5, 27], [29.5, 27.5], [15, 31.5], [28, 32], [14, 20], [29, 20.5], [21.5, 34]];

export class Fair {
  constructor(game) { this.game = game; this.tickets = 0; this.spots = null; this.play = null; this.told = -1; }
  reset(save) { this.tickets = save?.fair?.tickets || 0; this.spots = null; this.stop(); }
  save(out) { out.fair = { tickets: this.tickets }; }
  // Is it here now (day and hour)?
  on() {
    const D = this.game.days;
    if (!D) return false;
    const h = D.localHour, day = D.realDay ?? 0;
    return h >= FAIR.HOURS[0] && h < FAIR.HOURS[1] && (((day % FAIR.EVERY) + FAIR.EVERY) % FAIR.EVERY < FAIR.STAYS || !!festivalOn(undefined, true));
  }
  // Its booths: [{ kind, x, y, yaw }] (worked out once, where there is room)
  booths() {
    if (this.spots) return this.spots;
    const w = this.game.world, free = (x, y) => { for (const [dx, dy] of [[0, 0], [-1, 0], [1, 0], [0, 1.2], [-1, 1.2], [1, 1.2]]) if (w.blocked?.(x + dx, y + dy)) return false; return true; };
    const kinds = ['shoot', 'shoes', 'hammer', 'prizes'], out = [];
    for (const [x, y] of SPOTS) {
      if (out.length >= kinds.length) break;
      if (!free(x, y)) continue;
      // (facing the plaza's middle)
      out.push({ kind: kinds[out.length], x, y, yaw: Math.atan2(PLAZA.x - x, PLAZA.y - y) });
    }
    return (this.spots = out);
  }
  update(dt) {
    const g = this.game;
    if (this.play) return this.tick(dt);
    if (g.scene !== g.world || !this.on()) return;
    const day = g.days.realDay;
    if (this.told !== day) { this.told = day; hud.feed?.push?.({ kind: 'world', key: 'fair', text: t('fair.here') }); }
  }
  interact(p, scene) {
    const g = this.game;
    if (scene !== g.world || this.play || !this.on()) return null;
    let best = null, bd = FAIR.REACH;
    for (const b of this.booths()) { const d = Math.hypot(b.x + Math.sin(b.yaw) * 1.2 - p.x, b.y + Math.cos(b.yaw) * 1.2 - p.y); if (d < bd) { bd = d; best = b; } }
    if (!best) return null;
    if (best.kind === 'prizes') return { text: t('fair.prizes', { n: this.tickets }), run: () => this.prizes() };
    return { text: t(`fair.${best.kind}`, { n: FAIR.PRICE }), run: () => this.start(best) };
  }
  // ---------- a game ----------
  start(b) {
    const g = this.game, p = g.player, G = GAMES[b.kind];
    if (g.money < FAIR.PRICE) { Audio.error?.(); hud.toast?.(t('fair.poor', { n: FAIR.PRICE }), 'bad'); return; }
    g.addMoney(-FAIR.PRICE);
    this.play = { b, G, k: Math.random() * 6, left: FAIR.TRIES, pts: 0, wait: 0.3, ox: p.x, oy: p.y, shown: 0, last: null };
    const el = this.el = document.createElement('div');
    el.id = 'fair-bar';
    el.style.cssText = 'position:fixed;left:50%;bottom:22%;transform:translateX(-50%);width:min(340px,70vw);padding:10px 12px;background:rgba(20,16,12,.72);border-radius:10px;color:#f4ecd8;font:600 14px system-ui;text-align:center;z-index:40';
    const band = G.up ? 'linear-gradient(90deg,#555 0,#555 60%,#c9a23a 60%,#c9a23a 80%,#4a8a3a 80%,#4a8a3a 95%,#e0c040 95%)'
      : `linear-gradient(90deg,#555 0,#555 ${50 - G.zone * 200}%,#c9a23a ${50 - G.zone * 200}%,#c9a23a ${50 - G.zone * 100}%,#4a8a3a ${50 - G.zone * 100}%,#4a8a3a ${50 - G.zone * 50}%,#e0c040 ${50 - G.zone * 50}%,#e0c040 ${50 + G.zone * 50}%,#4a8a3a ${50 + G.zone * 50}%,#4a8a3a ${50 + G.zone * 100}%,#c9a23a ${50 + G.zone * 100}%,#c9a23a ${50 + G.zone * 200}%,#555 ${50 + G.zone * 200}%)`;
    el.innerHTML = `<div>${t('fair.how.' + b.kind)}</div><div style="position:relative;height:16px;margin:8px 0 6px;border-radius:8px;background:${band}"><div class="m" style="position:absolute;top:-3px;width:6px;height:22px;margin-left:-3px;background:#fff;border-radius:3px;left:50%"></div></div><div class="s"></div>`;
    document.body.appendChild(el);
    this.press = e => { if (e.type === 'keydown' && !['Space', 'KeyE', 'Enter'].includes(e.code)) return; e.preventDefault?.(); e.stopImmediatePropagation?.(); this.hit(); };
    addEventListener('keydown', this.press, true); addEventListener('pointerdown', this.press, true);
    this.show();
  }
  stop() { this.el?.remove(); this.el = null; this.play = null; if (this.press) { removeEventListener('keydown', this.press, true); removeEventListener('pointerdown', this.press, true); this.press = null; } }
  // Where the mark is: -1..1 (the hammer: 0..1)
  mark() { const P = this.play, s = Math.sin(P.k); return P.G.up ? (s + 1) / 2 : s; }
  tick(dt) {
    const g = this.game, p = g.player, P = this.play;
    p.x = P.ox; p.y = P.oy; p.vx = p.vy = 0;
    P.k += dt * P.G.speed * (1 + 0.25 * (FAIR.TRIES - P.left)); P.wait -= dt;
    const m = this.mark();
    if (this.el) this.el.querySelector('.m').style.left = `${P.G.up ? m * 100 : 50 + m * 50}%`;
  }
  hit() {
    const P = this.play;
    if (!P || P.wait > 0) return;
    const m = this.mark(), z = P.G.zone, off = P.G.up ? (1 - m) : Math.abs(m);
    const pts = P.G.up ? (m >= 0.95 ? 3 : m >= 0.8 ? 2 : m >= 0.6 ? 1 : 0) : (off <= z / 2 ? 3 : off <= z ? 2 : off <= z * 2 ? 1 : 0);
    P.pts += pts; P.left--; P.wait = 0.5; P.last = pts;
    this.game.fair3d = { kind: P.b.kind, pts, at: performance.now() };   // (fair3d.js: the hammer's puck goes up)
    pts === 3 ? Audio.chime?.() : pts ? Audio.blip?.() : Audio.dump?.();
    this.show();
    if (P.left <= 0) setTimeout(() => this.end(), 700);
  }
  show() { const P = this.play; if (this.el && P) this.el.querySelector('.s').textContent = t('fair.score', { left: P.left, n: P.pts, last: P.last == null ? '' : t('fair.last.' + P.last) }); }
  end() {
    const P = this.play;
    if (!P) return;
    this.stop();
    this.tickets += P.pts;
    hud.toast?.(t(P.pts >= 7 ? 'fair.end_great' : P.pts ? 'fair.end' : 'fair.end_none', { n: P.pts, all: this.tickets }), P.pts ? 'good' : 'bad');
    this.game.onSave?.();
  }
  async prizes() {
    const g = this.game;
    const rows = PRIZES.map(([id, n]) => t('fair.prize', { item: ITEMS[id]?.name || id, n }));
    const k = await hud.ask(t('fair.prizes_title'), t('fair.prizes_ask', { n: this.tickets }), [...rows, t('common.close')]);
    const pr = PRIZES[k];
    if (!pr) return;
    if (this.tickets < pr[1]) { Audio.error?.(); hud.toast?.(t('fair.few', { n: pr[1] }), 'bad'); return; }
    this.tickets -= pr[1];
    const left = g.inv.add(pr[0], 1);
    if (left) g.gather.throwOut(pr[0], left);   // (no room: it is put at your feet)
    Audio.chime?.();
    hud.toast?.(t('fair.got', { item: ITEMS[pr[0]]?.name || pr[0] }), 'good');
    g.onSave?.();
  }
}
