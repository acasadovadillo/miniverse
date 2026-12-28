// The travelling fair (PENDIENTES.md #18). Every 12 days it stays 3 (and on the calendar's festivals, festivals.js), from 10 to
// 23, by the plaza: a shooting gallery, the horseshoes, the strength hammer and the prize stall. Each game is 5 coins and
// three goes at a bar (press when the mark is in the middle; the hammer, when it is at the top): tickets by how good. The
// tickets (kept) buy prizes. Drawn by three/fair3d.js: the market's stalls, and the hammer's post with its bell.
import { sited } from './world/homeat.js';
import { PLAZA } from './world/village.js';
import { festivalOn } from './festivals.js';
import { dressClearance, harvestTiles, harvestOff } from './harvestdeco.js';
import { ITEMS } from './items.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';

export const FAIR = { EVERY: 12, STAYS: 3, HOURS: [10, 23], PRICE: 300, TRIES: 3, REACH: 2.4 };
export const GAMES = {
  shoot: { model: 'village:stall2', speed: 2.1, zone: 0.1 },
  shoes: { model: 'village:stall', speed: 1.6, zone: 0.13 },
  hammer: { model: null, speed: 1.3, zone: 0.06, up: true },
};
export const PRIZES = [['pelota', 3], ['lazo', 4], ['sidra', 5], ['rattle', 6], ['tarta_calabaza', 8], ['lasso', 12]];
// Where the four go, round the plaza (the first ones with room, the nearest that fits to each of these): [x, y]
const SPOTS = sited([[7.5, -8], [26, -8], [6, -12.5], [27, -12.5], [6, -2], [22, -13.5], [11, -14]]);
// A booth's tiles along its counter (the stalls: 2, like the market's; the hammer: 1). Each stands on whole tiles, its front
// to the plaza, and is solid there (world.fairColliders, scenes.js collidersNear) while the fair is on
const SIZE = { shoot: 2, shoes: 2, hammer: 1, prizes: 2 };

export class Fair {
  constructor(game) { this.game = game; this.tickets = 0; this.spots = null; this.cols = null; this.play = null; this.told = -1; this.was = false; this.ver = 0; this.look = 5; }
  reset(save) { this.tickets = save?.fair?.tickets || 0; this.spots = null; this.cols = null; this.ver++; this.stop(); }
  save(out) { out.fair = { tickets: this.tickets }; }
  // Is it here now (day and hour)?
  on() {
    const D = this.game.days;
    if (!D) return false;
    const h = D.localHour, day = D.realDay ?? 0;
    return h >= FAIR.HOURS[0] && h < FAIR.HOURS[1] && (((day % FAIR.EVERY) + FAIR.EVERY) % FAIR.EVERY < FAIR.STAYS || !!festivalOn(undefined, true));
  }
  // The tiles of the harvest's dressing (harvestdeco.js) if it is up today, or null
  harvest(w) { return w?.village && !harvestOff() && festivalOn()?.id === 'harvest' ? harvestTiles(w) : null; }
  // Does the harvest's dressing stand on a booth? (it is laid out again when somebody builds round the plaza)
  clash() {
    const T = this.spots && this.harvest(this.game.world);
    return !!T && this.spots.some(({ col: c }) => { for (let y = c.y0; y < c.y1; y++) for (let x = c.x0; x < c.x1; x++) if (T.has(`${x},${y}`)) return true; return false; });
  }
  // Its booths: [{ kind, x, y, yaw, col }] (worked out each time it comes, where there is room). The same clearance as the
  // harvest's dressing (harvestdeco.js): its tiles village land off the path and the walks, clear of every village collider
  // and the show's ring; nothing of anybody's on them nor round them (a fence, a wall, a house); its awning clear of houses
  // and tall things; a free tile in front to play from. A booth that does not fit by its spot goes to the next with room
  booths() {
    if (this.spots) return this.spots;
    const w = this.game.world, out = [];
    if (!w?.village) return out;
    const C = dressClearance(w), cols = w.village.colliders.filter(c => !c.pond && !c.rx);
    // (while the harvest festival's dressing is up, its pieces keep their place: the booths go where there is none)
    const dressed = this.harvest(w), taken = new Set(dressed), K = (x, y) => `${x},${y}`, kinds = ['shoot', 'shoes', 'hammer', 'prizes'];
    // (does a box come within m of a village collider?)
    const hits = (x0, y0, x1, y1, m) => cols.some(c => c.r !== undefined
      ? Math.hypot(Math.max(x0 - c.x, 0, c.x - x1), Math.max(y0 - c.y, 0, c.y - y1)) < c.r + m
      : c.x0 !== undefined && c.x0 < x1 + m && c.x1 > x0 - m && c.y0 < y1 + m && c.y1 > y0 - m);
    // (n tiles from (tx, ty), along x or along y; null if it does not fit)
    const fit = (tx, ty, n, alongX) => {
      const x0 = tx, y0 = ty, x1 = tx + (alongX ? n : 1), y1 = ty + (alongX ? 1 : n), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const fx = alongX ? 0 : (Math.sign(PLAZA.x - cx) || 1), fy = alongX ? (Math.sign(PLAZA.y - cy) || 1) : 0;
      for (let i = 0; i < n; i++) { const a = tx + (alongX ? i : 0), b = ty + (alongX ? 0 : i); if (taken.has(K(a, b)) || !C.tileOk(a, b)) return null; }
      for (let b = y0 - 1; b <= y1; b++) for (let a = x0 - 1; a <= x1; a++) if (C.busy(a, b)) return null;
      if (hits(x0, y0, x1, y1, 0.35)) return null;
      for (let i = 0; i < n; i++) {
        const a = tx + (alongX ? i : 0) + fx, b = ty + (alongX ? 0 : i) + fy;
        if (taken.has(K(a, b)) || w.blocked?.(a + 0.5, b + 0.5) || hits(a + 0.1, b + 0.1, a + 0.9, b + 0.9, 0)) return null;
      }
      // (the awning: a little past the posts at the ends, 0.65 out in front and behind)
      const hx = alongX ? n / 2 + 0.2 : 0.65, hy = alongX ? 0.65 : n / 2 + 0.2;
      for (const sx of [-1, 1]) for (const sy of [-1, 1]) if (!C.overOk(cx + sx * hx, cy + sy * hy)) return null;
      if (out.some(o => Math.hypot(o.x - cx, o.y - cy) < 3)) return null;
      return { x0, y0, x1, y1, cx, cy, fx, fy };
    };
    const place = (kind, tx, ty) => {
      const n = SIZE[kind], first = Math.abs(ty + 0.5 - PLAZA.y) * PLAZA.rx >= Math.abs(tx + 0.5 - PLAZA.x) * PLAZA.ry;
      for (const alongX of [first, !first]) {
        const F = fit(tx, ty, n, alongX);
        if (!F) continue;
        for (let b = F.y0 - 1; b <= F.y1; b++) for (let a = F.x0 - 1; a <= F.x1; a++) taken.add(K(a, b));
        for (let i = 0; i < n; i++) taken.add(K(tx + (alongX ? i : 0) + F.fx * 2, ty + (alongX ? 0 : i) + F.fy * 2));
        // (the hammer's post a little back, so its pad stays on its tile)
        const back = kind === 'hammer' ? 0.2 : 0;
        out.push({ kind, x: F.cx - F.fx * back, y: F.cy - F.fy * back, yaw: Math.atan2(F.fx, F.fy), col: { x0: F.x0, y0: F.y0, x1: F.x1, y1: F.y1 } });
        return true;
      }
      return false;
    };
    const near = (ax, ay, R) => {
      const list = [];
      for (let ty = Math.floor(ay - R); ty <= Math.ceil(ay + R); ty++) for (let tx = Math.floor(ax - R); tx <= Math.ceil(ax + R); tx++) {
        const d = Math.hypot(tx + 0.5 - ax, ty + 0.5 - ay);
        if (d <= R) list.push([tx, ty, d]);
      }
      return list.sort((p, q) => p[2] - q[2]);
    };
    for (const [ax, ay] of SPOTS) {
      if (out.length >= kinds.length) break;
      for (const [tx, ty] of near(ax, ay, 3)) if (place(kinds[out.length], tx, ty)) break;
    }
    // (still short: anywhere round the plaza's rim; with the harvest's dressing there, a little farther out too)
    for (const far of dressed ? [1.8, 3] : [1.8]) if (out.length < kinds.length) for (const [tx, ty] of near(PLAZA.x, PLAZA.y, PLAZA.rx * (far + 0.1))) {
      if (out.length >= kinds.length) break;
      const k = Math.hypot((tx + 0.5 - PLAZA.x) / PLAZA.rx, (ty + 0.5 - PLAZA.y) / PLAZA.ry);
      if (k >= 1 && k <= far) place(kinds[out.length], tx, ty);
    }
    this.cols = out.map(b => b.col);
    return (this.spots = out);
  }
  update(dt) {
    const g = this.game, on = this.on();
    // (each time it comes, laid out again where there is room then: three/fair3d.js redraws on a new ver)
    if (on !== this.was) { this.was = on; if (on) { this.spots = null; this.cols = null; this.ver++; } }
    // (its booths are solid while it is here)
    if (g.world) { const want = on ? (this.booths(), this.cols) : null; if (g.world.fairColliders !== want) g.world.fairColliders = want; }
    if (this.play) return this.tick(dt);
    if (g.scene !== g.world || !on) return;
    // (the harvest's dressing laid out again where a booth is: the fair goes round it, every few seconds)
    if ((this.look -= dt) <= 0) { this.look = 5; if (Math.hypot(g.player.x - PLAZA.x, g.player.y - PLAZA.y) < 95 && this.clash()) { this.spots = null; this.cols = null; this.ver++; } }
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
