// Wild horses and taming them (PENDIENTES.md #12). Out in the open meadows, far from the village, a few bands of wild horses
// (asturcones mostly, some of Spanish blood) graze round their own place: the same ones every time (by the seed), and a band
// a player took one from keeps it taken. They are drawn as the farm's horses (ranch.js Animal), with no owner.
// Taming, as it is done: first trust. Running or riding near them, they bolt; walking, they move off unless they know you;
// crouched you can come up to them. A carrot or an apple from the hand (hay or wheat, less), one at a time, and they trust you
// more (it is kept). Trusting you enough, with a rope in your pocket, you put it on and work it on the rope: it goes round
// you pulling one way and the other and you hold it (← →) until it gives in. Let it pull you over the edge and the rope
// slips (sometimes lost) and the band runs; held to the end, it is yours: a name, and a horse like one bought (level 1: it
// still throws you now and then, horse.js).
import { Animal } from './ranch.js';
import { ITEMS } from './items.js';
import { RACES, freshOf } from './horsebreeds.js';
import { B } from './world/biomes.js';
import { dxOf } from './world/planet.js';
import { keys } from './input.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';
import { talkOptions } from './talk.js';
import { dirOf8 } from './lookout.js';
import { Lasso } from './lasso.js';
import { bestKnife } from './knives.js';

export const BAND = 320;                  // m: the grid of the bands' places
export const WH = {
  CHANCE: 0.3, VILLAGE: 260,              // of a cell of the grid having a band (on meadow), and none nearer the village
  SIZE: [3, 6], ROAM: 18,                 // horses in a band, and how far round their place they graze
  NEAR: 90, GONE: 130, DRAWN: 80,         // m: a band this near is made; past GONE it goes; drawn this near
  BOLT_FAST: 26, BOLT_WALK: 8, CALM_AT: 60,   // running or riding this near, they bolt; walking, this near (less as they trust you, none at CALM_AT)
  FLEE: 6, FLEE_S: [4, 7],                // m/s and seconds of a bolt
  TREAT: { zanahoria: 30, manzana: 30, heno: 15, trigo: 12 }, CHEW: 45,   // trust a treat gives, and seconds before it takes another
  ROPE_AT: 60, ROPE: 'cuerda', LOSE_ROPE: 0.5,
  LASSO: 'lasso', LASSO_R: 14, LASSO_CD: 1.5, LASSO_DUR: 18,   // the lasso: how far it reaches, seconds between throws, and the longer work of a horse caught wild
  DUR: 15, R: 8,                          // s of work on the rope to tame it; the circle it goes round you
};
const COATS = ['castano', 'castano', 'negro', 'tordo', 'palomino', 'pio'];
const me = () => Profile.id || 'yo';

export class WildHorses {
  constructor(game) {
    this.game = game; this.bands = new Map(); this.sites = new Map(); this.trust = {}; this.taken = {}; this.look = 0;
    this.tame = null; this.chew = new Map();
    this.lasso = new Lasso(game);   // (the lasso seen flying, and farm animals caught with it: lasso.js)
  }
  reset(save) {
    const s = save?.wildhorses || {};
    this.trust = { ...(s.trust || {}) }; this.taken = { ...(s.taken || {}) };
    this.bands.clear(); this.sites.clear(); this.chew.clear(); this.stopTame(); this.lasso.reset();
  }
  save(out) { out.wildhorses = { trust: this.trust, taken: this.taken }; }
  roll(bx, by, n) { return this.game.wildlife.herds.roll(bx * 7 + 3, by * 7 - 5, 7000 + n); }
  // The band's place in a cell of the grid: [x, y], or null
  site(bx, by) {
    const k = bx + ',' + by;
    if (this.sites.has(k)) return this.sites.get(k);
    let at = null;
    const H = this.game.wildlife?.herds;
    if (H && this.roll(bx, by, 1) < WH.CHANCE) {
      for (let i = 0; i < 4 && !at; i++) {
        const x = (bx + 0.2 + 0.6 * this.roll(bx, by, 10 + i)) * BAND, y = (by + 0.2 + 0.6 * this.roll(bx, by, 20 + i)) * BAND;
        if (Math.hypot(x - 20, y - 24) < WH.VILLAGE) continue;
        if (H.goodLand(x, y, b => b === B.MEADOW)) at = [x, y];
      }
    }
    this.sites.set(k, at);
    if (this.sites.size > 400) this.sites.delete(this.sites.keys().next().value);
    return at;
  }
  // Its horses (but the taken ones)
  makeBand(k, bx, by, at) {
    const n = WH.SIZE[0] + Math.floor(this.roll(bx, by, 2) * (WH.SIZE[1] - WH.SIZE[0] + 1)), gone = this.taken[k] || [], list = [], w = this.game.world;
    for (let i = 0; i < n; i++) {
      if (gone.includes(i)) continue;
      let s = 1;
      const rand = () => this.roll(bx, by, 100 + i * 10 + s++);
      const race = rand() < 0.6 ? 'asturcon' : 'espanol', coat = COATS[Math.floor(rand() * COATS.length)];
      let x = at[0], y = at[1];
      for (let tries = 0; tries < 6; tries++) { const ang = rand() * 6.283, r = 2 + rand() * 10; x = at[0] + Math.cos(ang) * r; y = at[1] + Math.sin(ang) * r; if (!w.blocked?.(x, y)) break; }
      const a = new Animal({ type: 'caballo', id: `wh:${k}:${i}`, name: '', named: false, owner: null, breed: coat, x, y, born: -9999, ...freshOf(RACES[race] ? race : 'asturcon', rand) });
      Object.assign(a, { wild: true, band: k, i, home: null, flee: 0 });
      list.push(a);
    }
    return { k, at, list };
  }
  update(dt) {
    const g = this.game, p = g.player;
    this.lasso.update(dt);
    if (!p || g.scene !== g.world || !g.wildlife?.herds) return;
    const T = this.tame;
    if (T) this.work(dt);
    if ((this.look -= dt) <= 0) {
      this.look = 2;
      const bx0 = Math.floor(p.x / BAND), by0 = Math.floor(p.y / BAND);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const bx = bx0 + i, by = by0 + j, k = bx + ',' + by;
        if (this.bands.has(k)) continue;
        const at = this.site(bx, by);
        if (at && Math.hypot(dxOf(at[0], p.x), at[1] - p.y) < WH.NEAR) this.bands.set(k, this.makeBand(k, bx, by, at));
      }
      for (const [k, b] of this.bands) if (b.list.every(a => Math.hypot(dxOf(a.x, p.x), a.y - p.y) > WH.GONE)) this.bands.delete(k);
    }
    const fast = !!p.mount || !!p.aboard || g.vehicles?.seat || keys.run || keys.sprint, w = g.world;
    for (const b of this.bands.values()) {
      let bolt = null;
      for (const a of b.list) {
        const d = Math.hypot(dxOf(a.x, p.x), a.y - p.y), tr = this.trust[a.id] || 0;
        const thr = fast ? WH.BOLT_FAST : p.crouch ? 0 : WH.BOLT_WALK * Math.max(0, 1 - tr / WH.CALM_AT);
        if (d < thr && a.flee <= 0 && !T) bolt = a;
      }
      if (bolt) { Audio.neigh?.(); for (const a of b.list) if (a.flee <= 0) this.bolt(a); }
      for (const a of b.list) {
        if (a === this.tame?.a) continue;   // (on the rope: work() moves it)
        if (a.flee > 0) {
          a.flee -= dt;
          const dx = dxOf(a.x, p.x), dy = a.y - p.y, d = Math.hypot(dx, dy) || 1;
          a.tx = a.x + dx / d * 12; a.ty = a.y + dy / d * 12;
          a.walk(dt, w, WH.FLEE); a.step += dt * 4;
          if (a.flee <= 0) a.wait = 3;
        } else a.roam(dt, w, b.at[0], b.at[1], WH.ROAM);
      }
      // (their place follows them a little where they fled to: they settle there)
      if (bolt) { const L = b.list; b.at = [b.at[0] * 0.7 + L.reduce((s, a) => s + a.x, 0) / L.length * 0.3, b.at[1] * 0.7 + L.reduce((s, a) => s + a.y, 0) / L.length * 0.3]; }
    }
  }
  bolt(a) { const [s0, s1] = WH.FLEE_S; a.flee = s0 + Math.random() * (s1 - s0); a.wait = 0; }
  entities(scene) {
    const g = this.game, p = g.player;
    if (scene !== g.world || !p) return null;
    const out = [];
    for (const b of this.bands.values()) for (const a of b.list) if (Math.abs(dxOf(a.x, p.x)) + Math.abs(a.y - p.y) < WH.DRAWN) out.push(a);
    if (this.tame && !out.includes(this.tame.a)) out.push(this.tame.a);
    return out;
  }
  nearest(p, scene) {
    let best = null, bd = 1.8;
    for (const b of this.bands.values()) for (const a of b.list) {
      const d = Math.hypot(dxOf(a.x, p.x), a.y - p.y);
      if (d < bd && a.flee <= 0 && (!scene?.reaches || scene.reaches(p.x, p.y, p.x + dxOf(a.x, p.x), a.y))) { bd = d; best = a; }
    }
    return best;
  }
  // The nearest band's place from (x, y) (6 cells of the grid each way): { x, y, d }, or null
  nearestSite(x, y) {
    const bx0 = Math.floor(x / BAND), by0 = Math.floor(y / BAND);
    let best = null;
    for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
      const at = this.site(bx0 + i, by0 + j);
      if (!at) continue;
      const d = Math.hypot(dxOf(at[0], x), at[1] - y);
      if (!best || d < best.d) best = { x: at[0], y: at[1], d };
    }
    return best;
  }
  // (gather.js) The lasso in the hand: thrown at the nearest wild horse in reach, running or not
  target(p, held) {
    const g = this.game;
    if (held?.id !== WH.LASSO || g.scene !== g.world || this.tame) return null;
    if (!this.lasso.off) return this.lasso.target(p);   // (?lazo=0: as before, the roll at once and wild horses only)
    if (p.mount || p.aboard) return { tile: null, ok: false, label: t('wh.get_down') };
    let best = null, bd = WH.LASSO_R;
    for (const b of this.bands.values()) for (const a of b.list) { const d = Math.hypot(dxOf(a.x, p.x), a.y - p.y); if (d < bd) { bd = d; best = a; } }
    if (!best) return { tile: null, ok: false, label: t('wh.lasso_none') };
    return { tile: null, ok: true, label: t('wh.lasso', { m: Math.round(bd) }), use: () => this.throwLasso(best, bd) };
  }
  throwLasso(a, d) {
    const g = this.game, now = g.time ?? performance.now() / 1000;
    if (now - (this.thrownAt ?? -99) < WH.LASSO_CD) return;
    this.thrownAt = now;
    Audio.swish?.();
    const chance = Math.max(0.15, Math.min(0.9, 1 - d / 16 - (a.flee > 0 ? 0.15 : 0)));
    if (Math.random() < chance) { g.gather.float(t('wh.lasso_hit'), '#c8f0b0'); this.startTame(a, WH.LASSO); return; }
    g.gather.float(t('wh.lasso_miss'), '#fff3c0');
    const b = this.bands.get(a.band);
    for (const o of b?.list || [a]) if (o.flee <= 0) this.bolt(o);
  }
  treatOf() { const inv = this.game.inv; return Object.keys(WH.TREAT).find(id => inv.count(id) > 0) || null; }
  interact(p, scene) {
    const g = this.game;
    if (scene !== g.world || this.tame) return null;
    const a = this.nearest(p, scene);
    if (!a) return null;
    const tr = Math.round(this.trust[a.id] || 0), head = t('wh.name', { n: tr });
    if (tr >= WH.ROPE_AT) {
      if (p.mount || p.aboard) return { text: `${head} — ${t('wh.get_down')}`, run: () => g.gather.float(t('wh.get_down'), '#fff3c0') };
      if (g.inv.count(WH.ROPE) > 0) return { text: `${head} — ${t('wh.rope')}`, run: () => this.startTame(a) };
      const it = this.treatOf();
      if (!it) return { text: `${head} — ${t('wh.need_rope')}`, run: () => g.gather.float(t('wh.need_rope'), '#fff3c0') };
    }
    const it = this.treatOf();
    if (!it) return { text: `${head} — ${t('wh.no_treat')}`, run: () => g.gather.float(t('wh.no_treat'), '#fff3c0') };
    return { text: `${head} — ${t('wh.treat', { item: (ITEMS[it]?.name || it).toLowerCase() })}`, run: () => this.give(a, it) };
  }
  give(a, it) {
    const g = this.game, now = g.time ?? performance.now() / 1000, last = this.chew.get(a.id);
    if (last != null && now - last < WH.CHEW) { g.gather.float(t('wh.chewing'), '#fff3c0'); return; }
    if (!g.inv.count(it)) return;
    g.inv.remove(it, 1);
    this.chew.set(a.id, now);
    this.trust[a.id] = Math.min(100, (this.trust[a.id] || 0) + WH.TREAT[it]);
    a.wait = 4; a.vx = a.vy = 0;
    Audio.neigh?.();
    g.gather.float(t(this.trust[a.id] >= WH.ROPE_AT ? 'wh.trusts' : 'wh.ate', { n: Math.round(this.trust[a.id]) }), '#c8f0b0');
  }
  // ---------- on the rope ----------
  startTame(a, rope = WH.ROPE) {
    const g = this.game, p = g.player;
    if (!g.inv.count(rope) || p.mount || p.aboard) return;
    a.flee = 0;
    this.tame = { a, rope, dur: rope === WH.LASSO ? WH.LASSO_DUR : WH.DUR, t: 0, x: 0, pull: 0, next: 0, ang: Math.atan2(a.y - p.y, dxOf(a.x, p.x)), ox: p.x, oy: p.y };
    Audio.neigh?.();
    const el = this.el = document.createElement('div');
    el.id = 'tame-bar';
    el.style.cssText = 'position:fixed;left:50%;bottom:22%;transform:translateX(-50%);width:min(340px,70vw);padding:10px 12px;background:rgba(20,16,12,.72);border-radius:10px;color:#f4ecd8;font:600 14px system-ui;text-align:center;z-index:40;pointer-events:none';
    el.innerHTML = `<div>${t('wh.hold')}</div><div style="position:relative;height:16px;margin:8px 0 6px;border-radius:8px;background:linear-gradient(90deg,#a33 0,#a33 12%,#c9a23a 12%,#c9a23a 28%,#4a8a3a 28%,#4a8a3a 72%,#c9a23a 72%,#c9a23a 88%,#a33 88%)"><div class="m" style="position:absolute;top:-3px;width:6px;height:22px;margin-left:-3px;background:#fff;border-radius:3px;left:50%"></div></div><div style="height:5px;border-radius:3px;background:#0006"><div class="f" style="height:100%;width:0;background:#e8d8a8;border-radius:3px"></div></div>`;
    document.body.appendChild(el);
  }
  // The knife carried cuts the rope it is worked on (X held: game.js nearest), giving it up: off it goes with a length of it round
  // its neck, the rope lost, and trusting you no less. The act, or null (no knife)
  cutAct() {
    const T = this.tame;
    if (!T || !bestKnife(this.game.inv)) return null;
    return (T.cut ||= { text: t('wh.hold'), run: () => {}, alt: { text: t('wh.cut'), hold: 0.6, run: () => this.cutRope() } });
  }
  cutRope() {
    const g = this.game, T = this.tame, k = bestKnife(g.inv);
    if (!T || !k) return;
    this.stopTame();
    if (!g.inv.infinite && g.inv.count(T.rope)) g.inv.remove(T.rope, 1);
    g.gather.wearOut(k.slot);
    Audio.noiseHit(420, 0.08, 0.15);
    g.gather.float(t('wh.was_cut'), '#fff3c0');
    for (const o of this.bands.get(T.a.band)?.list || [T.a]) this.bolt(o);
    g.onSave?.();
  }
  stopTame() { this.el?.remove(); this.el = null; this.tame = null; }
  work(dt) {
    const g = this.game, p = g.player, T = this.tame, a = T.a, tr = this.trust[a.id] || 0;
    T.t += dt;
    // (it pulls one way and the other, harder as it goes on, and less the more it trusts you)
    if ((T.next -= dt) <= 0) { T.next = 0.5 + Math.random() * 0.8; T.pull = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.55) * (0.8 + 0.5 * T.t / T.dur) * (1.15 - tr / 250); }
    const inp = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    T.x += (T.pull * 0.85 + inp * 1.05) * dt;
    // (you stand; it goes round you, faster the harder it pulls)
    p.x = T.ox; p.y = T.oy; p.vx = p.vy = 0;
    const step = dt * (1.1 + Math.abs(T.pull) * 1.2) * (T.pull >= 0 ? 1 : -1);
    let nx = T.ox + Math.cos(T.ang + step) * WH.R, ny = T.oy + Math.sin(T.ang + step) * WH.R;
    // (a rock, a tree, a wall, water in its way: it shies back the other way and pulls that way)
    if (g.world.blocked?.(nx, ny)) { T.pull = -T.pull; nx = a.x; ny = a.y; } else T.ang += step;
    a.faceTo(nx - a.x, ny - a.y); a.vx = (nx - a.x) / dt; a.vy = (ny - a.y) / dt; a.x = a.tx = nx; a.y = a.ty = ny; a.step += dt * 9;
    if (this.el) { this.el.querySelector('.m').style.left = `${50 + Math.max(-1, Math.min(1, T.x)) * 50}%`; this.el.querySelector('.f').style.width = `${Math.min(100, T.t / T.dur * 100)}%`; }
    if (Math.abs(T.x) >= 1) return this.fail();
    if (T.t >= T.dur) return this.done();
  }
  fail() {
    const g = this.game, a = this.tame.a, rope = this.tame.rope, b = this.bands.get(a.band);
    this.stopTame();
    this.trust[a.id] = Math.max(0, (this.trust[a.id] || 0) - 25);
    const lost = Math.random() < WH.LOSE_ROPE && g.inv.count(rope) > 0;
    if (lost) g.inv.remove(rope, 1);
    Audio.error?.();
    hud.toast?.(t(lost ? 'wh.fail_rope' : 'wh.fail'), 'bad');
    for (const o of b?.list || [a]) this.bolt(o);
  }
  async done() {
    const g = this.game, a = this.tame.a, R = g.ranch, b = this.bands.get(a.band);
    this.stopTame();
    if (b) b.list = b.list.filter(o => o !== a);
    (this.taken[a.band] ||= []).push(a.i);
    delete this.trust[a.id];
    Audio.neigh?.();
    let name = '';
    g.busy = true;
    try { name = (await hud.askText(t('wh.title'), t('wh.name_q'), R.freeName('caballo')) || '').trim().slice(0, 18); } finally { g.busy = false; }
    name ||= R.freeName('caballo');
    const home = R.homes('cuadra').find(h => h.free > 0);
    const h = new Animal({ type: 'caballo', name, owner: me(), breed: a.breed, home: home?.tile || null, x: a.x, y: a.y, born: R.today - 900, at: [a.x, a.y], race: a.race, gene: a.gene, love: 1 });
    R.animals.push(h);
    if (!g.inv.count('caballo')) { const left = g.inv.add('caballo', 1); if (left) g.gather.throwOut('caballo', left); }
    g.gossip?.news?.('new_horse', '*', name);
    g.stats && (g.stats.tamed = (g.stats.tamed || 0) + 1);
    hud.toast?.(t('wh.done', { name }), 'good');
    g.onSave?.();
  }
}

// Paco, who knows the country: where the nearest wild horses graze (the route is marked there)
talkOptions.add({
  id: 'paco_horses', order: 24,
  when: c => c.id === 'paco' && !c.cold && c.game.neighbors.introduced('paco') && !!c.game.wildhorses && !!c.game.wildlife?.herds,
  label: () => t('wh.ask'),
  run: c => {
    const g = c.game, p = g.player, S = g.wildhorses.nearestSite(p.x, p.y);
    if (!S) return c.talk.say(c.id, [t('wh.tell_none')]);
    g.route?.set?.({ x: S.x, y: S.y, kind: 'point', name: t('wh.place') });
    const km = Math.max(0.5, Math.round(S.d / 500) / 2);
    return c.talk.say(c.id, [t('wh.tell', { dir: t(`place.dir.${dirOf8(dxOf(S.x, p.x), S.y - p.y)}`), km }), t('wh.tell2')]);
  },
});
