// Encounters on the roads (the user, 2026-12-01: Rockstar's «encuentros en el camino»). Going along a road out of the village,
// now and then something is happening a little way ahead, on the road or by it:
//   cart:   a pedlar whose cart lies on its side in the ditch: E, and the two of you set it on its wheels (a moment pushing).
//   hurt:   somebody sitting on the ground, bitten by wolves, asking for something to eat: E gives them one thing of food.
//   ambush: somebody lying face down, as if hurt: go near or E, and they jump up and come at you for your purse (brawl.js). Knock
//           them out and search them; knocked out yourself, they take some of your coins and run.
//   fight:  two strangers at blows: punch the one you like least; when he is down the other thanks you. Leave them, and in a
//           while one is down and the other walks off.
// Any of them can be beaten to death (brawl.js: knocked out, then more blows on the ground): they simply die, nobody's record
// (deaths.js) and no law; the encounter ends with the body lying there a while, and a dead robber can still be searched.
// Helping gives a few coins and a little reputation (rep 'help'); nothing of it is a crime. Only in this game (the others do
// not see it) and never saved: it is gone when you go far. None on the world server, nor in caves; ?encuentros=0: none.
import { settled } from './world/settled.js';
import { Person } from './entities.js';
import { personOf } from './travellers.js';
import { BODY_S, BODY_FAR } from './deaths.js';
import { ITEMS } from './items.js';
import { inBounds } from './world/village.js';
import { nearX, dxOf } from './world/planet.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t, tList, formatMessage } from './i18n.js';
import { apagada } from './opciones.js';
import { landS } from './strikes.js';

const OFF = apagada('encuentros');
const FIRST = [80, 150], NEXT = [220, 420];   // s on the roads before the first one, and between one and the next
const AHEAD = [42, 60], NEAR_ROAD = 4, FAR = 140, LIFE = 300;   // m ahead it happens; how near a road you must be; gone this far; s at most
const CALL_R = 14, ACT_R = 2.4, JUMP_R = 2.2, LIFT_S = 2.6;
const KINDS = [['cart', 3], ['hurt', 2.5], ['ambush', 2], ['fight', 2.5]];
const REWARD = { cart: [1000, 2000], hurt: [500, 1500], fight: [500, 1500], loot: [1000, 4000] };
const TYPES = ['pedlar', 'pilgrim', 'woodcutter', 'fisher'];
const rnd = ([a, b]) => a + Math.random() * (b - a);
const pick = l => l[Math.floor(Math.random() * l.length)];
const any = key => { const l = tList(key); return l.length ? pick(l) : ''; };

let uid = 0;

export class Encounters {
  constructor(game) { this.game = game; this.reset(); }
  reset() { this.cur = null; this.people = []; this.wait = rnd(FIRST); this.lift = null; }
  get p() { return this.game.player; }
  get world() { return this.game.world; }
  get off() { return OFF || !!Profile.server; }

  // ---------- making one ----------
  // A stranger: a body of the roads' kind (travellers.js personOf), standing at (x, y)
  person(x, y, temper) {
    const q = personOf({ seed: Math.random(), type: pick(TYPES) }), e = new Person({ x, y, look: q.look });
    return Object.assign(e, { id: `enc:${++uid}`, eid: `enc:${uid}`, name: q.name, temper, encounter: true, hidden: false, step: 0, gait: 0 });
  }
  // A spot on a road ahead of where the player goes: [x, y, side of the road (±1), its direction (unit)] or null
  spot() {
    const g = this.game, p = this.p, R = this.world?.gen?.roads;
    if (!R) return null;
    const sp = Math.hypot(p.vx || 0, p.vy || 0), f0 = Math.atan2(sp > 0.5 ? p.vx : p.face?.x ?? 0, sp > 0.5 ? p.vy : p.face?.y ?? 1), ahead = rnd(AHEAD);
    // (ahead, or a little to either side where the road bends)
    let best = null;
    for (const da of [0, 0.5, -0.5, 1, -1]) {
      const cx = p.x + Math.sin(f0 + da) * ahead, cy = p.y + Math.cos(f0 + da) * ahead;
      for (let dy = -10; dy <= 10; dy += 2) for (let dx = -10; dx <= 10; dx += 2) {
        const x = cx + dx, y = cy + dy, H = R.near(x, y);
        if (!H || H.d > 0.8) continue;
        if (!best || Math.hypot(dx, dy) < best.k) best = { x, y, k: Math.hypot(dx, dy) };
      }
      if (best) break;
    }
    if (!best) return null;
    const w = this.world;
    if (settled(best.x, best.y) || w.water?.(best.x, best.y) || Math.hypot(dxOf(best.x, p.x), best.y - p.y) < 30) return null;
    // (which way the road goes: of eight, the one it stays on longest both ways)
    let dir = [1, 0], bd = Infinity;
    for (let a = 0; a < 8; a++) {
      const ux = Math.cos(a * Math.PI / 4), uy = Math.sin(a * Math.PI / 4), h1 = R.near(best.x + ux * 4, best.y + uy * 4), h2 = R.near(best.x - ux * 4, best.y - uy * 4);
      const s = (h1 ? h1.d : 9) + (h2 ? h2.d : 9);
      if (s < bd) { bd = s; dir = [ux, uy]; }
    }
    return { x: best.x, y: best.y, dir };
  }
  spawn() {
    const s = this.spot();
    if (!s) return false;
    const tot = KINDS.reduce((a, k) => a + k[1], 0);
    let r = Math.random() * tot, kind = 'cart';
    for (const [k, w] of KINDS) if ((r -= w) <= 0) { kind = k; break; }
    const [ux, uy] = s.dir, side = Math.random() < 0.5 ? -1 : 1, ox = -uy * side, oy = ux * side;
    const E = (this.cur = { kind, x: s.x, y: s.y, t: 0, said: false, done: false, ux, uy });
    if (kind === 'cart') {
      E.cart = { x: s.x + ox * 2.4, y: s.y + oy * 2.4, yaw: Math.atan2(ux, uy), tip: 1 };
      E.a = this.person(s.x + ox * 0.9 + ux * 1.6, s.y + oy * 0.9 + uy * 1.6, 'kind');
      E.a.faceTo(E.cart.x - E.a.x, E.cart.y - E.a.y);
    } else if (kind === 'hurt') {
      E.a = this.person(s.x + ox * 1.6, s.y + oy * 1.6, 'kind');
      E.a.pose = { kind: 'floorSit', yaw: Math.atan2(-ox, -oy), h: -0.28 };
    } else if (kind === 'ambush') {
      E.a = this.person(s.x + ox * 0.4, s.y + oy * 0.4, 'gruff');
      E.a.pose = { kind: 'floorLie', yaw: Math.atan2(ux, uy), h: 0.14 };
    } else {
      // (0.86 m apart: their straight blows meet the other's chin, strikes.js reach; plan B8)
      E.a = this.person(s.x - ux * 0.43, s.y - uy * 0.43, 'gruff');
      E.b = this.person(s.x + ux * 0.43, s.y + uy * 0.43, 'gruff');
      E.a.fight = E.b.fight = true; E.blowT = 0.8; E.turn = 0;
    }
    this.people = [E.a, E.b].filter(Boolean);
    return true;
  }
  clear() { this.cur = null; this.people = []; this.lift = null; }

  // ---------- each frame ----------
  update(dt) {
    const g = this.game, p = this.p;
    if (this.off || !p || g.scene !== this.world || g.mode !== 'play') { if (this.cur && g.scene !== this.world) this.clear(); return; }
    const E = this.cur;
    if (!E) {
      const R = this.world.gen?.roads, H = R?.near(p.x, p.y);
      if (H && H.d < NEAR_ROAD && !inBounds(p.x, p.y) && !p.inside && !p.boat && g.gamemode !== 'spectator') this.wait -= dt;
      if (this.wait <= 0) { this.wait = this.spawn() ? rnd(NEXT) : 8; }
      return;
    }
    E.t += dt;
    const d = Math.hypot(dxOf(E.x, p.x), E.y - p.y);
    if (d > FAR || E.t > LIFE) { this.clear(); return; }
    for (const e of this.people) if (g.brawl?.drive(e, dt)) e.driven = true; else e.driven = false;
    if (E.kind === 'cart') this.runCart(E, dt, d);
    else if (E.kind === 'hurt') this.runHurt(E, dt, d);
    else if (E.kind === 'ambush') this.runAmbush(E, dt, d);
    else this.runFight(E, dt, d);
    if (E.leave) this.walkOff(E, dt);
  }
  say(e, key, more = {}) { if (e.dead) return; const s = any(key); if (s) this.game.social?.say(e, formatMessage(s, { name: this.p?.name || '', ...more }), { name: e.name }); }
  call(E, d, key) { if (!E.said && d < CALL_R) { E.said = true; this.say(E.a, key); Audio.blip?.(); } }
  pay(E, range, key, who = E.a) {
    const g = this.game, n = Math.round(rnd(range));
    g.addMoney?.(n);
    g.gather?.float?.(t('enc.coins', { n }), '#ffe08a');
    g.rep?.change?.(2, 'help');
    this.say(who, key);
    Audio.coin?.();
    E.done = true;
  }
  // (done: they go along the road, away from you, and are gone when far)
  walkOff(E, dt) {
    const p = this.p;
    for (const e of this.people) {
      if (e.driven || e.down || e.pose) continue;
      const s = Math.sign((e.x - p.x) * E.ux + (e.y - p.y) * E.uy) || 1;
      this.game.brawl?.step(e, e.x + E.ux * s * 6, e.y + E.uy * s * 6, 1.3, dt);
    }
    // (with somebody dead in it, the body lies there longer, or until you are far: as a neighbour's, deaths.js)
    const dead = E.deadAt !== undefined;
    if (E.t - (E.leftAt ?? E.t) > (dead ? BODY_S : 25) || (dead && Math.hypot(dxOf(E.x, p.x), E.y - p.y) > BODY_FAR)) this.clear();
  }
  leave(E) { if (!E.leave) { E.leave = true; E.leftAt = E.t; } }

  runCart(E, dt, d) {
    this.call(E, d, 'enc.cart.call');
    const L = this.lift, p = this.p;
    if (L) {
      if (Math.hypot(dxOf(E.cart.x, p.x), E.cart.y - p.y) > 3.5) { this.lift = null; return; }
      L.t += dt;
      E.cart.tip = Math.max(0, 1 - L.t / LIFT_S);
      if (L.t > L.next) { L.next += 0.9; this.game.social?.emote(p, 'push', { local: false }); this.game.social?.emote(E.a, 'push', { local: true }); }
      if (L.t >= LIFT_S) { this.lift = null; E.cart.tip = 0; Audio.place?.(); this.pay(E, REWARD.cart, 'enc.cart.thanks'); E.cartGo = true; this.leave(E); }
    }
    // (righted: the pedlar takes it on, along the road)
    if (E.cartGo && E.leave) { const s = 1.3 * dt; E.cart.x += E.ux * s; E.cart.y += E.uy * s; }
  }
  runHurt(E, dt, d) {
    this.call(E, d, 'enc.hurt.call');
    if (E.fed && E.t - E.fed > 1.5 && E.a.pose) { E.a.pose = null; this.pay(E, REWARD.hurt, 'enc.hurt.thanks'); this.leave(E); }
  }
  runAmbush(E, dt, d) {
    const g = this.game, p = this.p, a = E.a;
    if (!E.sprung) {
      if (d < CALL_R && !E.said) { E.said = true; this.say(a, 'enc.ambush.call'); }
      if (Math.hypot(dxOf(a.x, p.x), a.y - p.y) < JUMP_R && !p.mount) this.spring(E);
      return;
    }
    const F = g.brawl?.npcs.get(a.id);
    if (F?.st === 'ko' || a.dead) E.beaten = true;
    // (you knocked out by him: he takes part of your purse and runs)
    if (!E.beaten && !E.robbed && p.down?.kind === 'ko') {
      E.robbed = true;
      const n = Math.min(10000, Math.floor((g.money || 0) * 0.15));
      if (n > 0) { g.addMoney?.(-n); hud.toast(t('enc.ambush.robbed', { n }), 'warn'); }
      this.say(a, 'enc.ambush.gloat');
      this.leave(E);
    }
    if (E.beaten && !F && !E.looted && !E.fled && !a.dead) { E.fled = true; this.say(a, 'enc.ambush.flee'); this.leave(E); }
  }
  spring(E) {
    const a = E.a;
    E.sprung = true; a.pose = null;
    this.say(a, 'enc.ambush.jump');
    Audio.error?.();
    this.game.brawl?.start(a, 'gruff');
  }
  runFight(E, dt, d) {
    const g = this.game, S = g.social;
    if (!E.player) {
      if (d < CALL_R && !E.said) { E.said = true; this.say(E.a, 'enc.fight.yell'); }
      // (the two at it: one swings, the other reels, turn about; after a while one is down)
      const [a, b] = E.turn ? [E.b, E.a] : [E.a, E.b];
      a.faceTo(b.x - a.x, b.y - a.y); b.faceTo(a.x - b.x, a.y - b.y);
      if ((E.blowT -= dt) <= 0 && !E.over) {
        E.blowT = 0.9 + Math.random() * 0.7; E.turn = Math.random() < 0.6 ? 1 - E.turn : E.turn;
        // (jab or cross, the straight ones that reach from where they stand; the other reels the moment the fist lands)
        const k = Math.random() < 0.5 ? 'punch' : 'cross';
        S?.emote(a, k, { local: true });
        setTimeout(() => { if (this.cur === E && !E.player) { S?.emote(b, 'stagger', { local: true }); Audio.noiseHit?.(180, 0.08, 0.25); } }, landS(k) * 1000);
      }
      if (E.t > 25 && !E.over) {
        E.over = true; E.a.fight = E.b.fight = false;
        const down = Math.random() < 0.5 ? E.a : E.b, up = down === E.a ? E.b : E.a;
        down.down = { seq: ++uid, kind: 'ko', v: [0, 0.2, 0], hit: 'head', hv: [(down.x - up.x) * 3, 0.6, (down.y - up.y) * 3] };
        E.loser = down;
        this.say(up, 'enc.fight.won');
        this.leave(E);
      }
      return;
    }
    // (you stepped in: whoever you hit fights you; when he is down, the other thanks you)
    const F = g.brawl?.npcs.get(E.foe.id);
    if (F?.st === 'ko' && !E.done) { this.pay(E, REWARD.fight, 'enc.fight.thanks', E.friend); E.friend.fight = false; this.leave(E); }
  }
  // brawl.js: a stranger of this encounter was punched by you (first: the first punch of that fight)
  hit(e, F, first) {
    const E = this.cur;
    if (!E || !this.people.includes(e)) return;
    if (E.kind === 'fight' && !E.player) {
      E.player = true; E.foe = e; E.friend = e === E.a ? E.b : E.a;
      E.friend.fight = false; E.friend.faceTo(e.x - E.friend.x, e.y - E.friend.y);
      if (F.st !== 'fight') F.st = 'fight';
      return;
    }
    if (E.kind === 'ambush') { if (!E.sprung) this.spring(E); return; }
    // (somebody who needed help, punched: no reward, and they run)
    if (first && !E.done) { E.done = true; E.spoiled = true; this.game.rep?.change?.(-3, 'assault'); this.leave(E); }
  }

  // brawl.js: one of this encounter's strangers died of your fists. It is over, with them lying there (walkOff clears it)
  died(e) {
    const E = this.cur;
    if (!E || !this.people.includes(e)) return;
    E.deadAt = E.t; E.done = true; this.lift = null;
    for (const o of this.people) if (o !== e) o.fight = false;
    E.leave = true; E.leftAt = E.t;
  }

  // ---------- what E does ----------
  entities(scene) { return scene === this.world && this.people.length ? this.people : null; }
  aimables(p, sc, box) {
    const E = this.cur, g = this.game;
    if (!E || sc !== this.world) return null;
    const out = [];
    for (const e of this.people) if (Math.hypot(dxOf(e.x, p.x), e.y - p.y) < 4) out.push({ kind: 'sys', e, box: box(nearX(e.x, p.x), e.y, 0.4, 0.4, 0, g.view3d?.personHeight?.(e, 1.6) ?? 1.6), act: () => this.action(e) });
    if (E.cart && Math.hypot(dxOf(E.cart.x, p.x), E.cart.y - p.y) < 4) out.push({ kind: 'sys', e: null, box: box(nearX(E.cart.x, p.x), E.cart.y, 1.2, 1.2, 0, 1.2), act: () => this.action(E.a) });
    return out.length ? out : null;
  }
  interact(p, sc) {
    if (!this.cur || sc !== this.world) return null;
    let best = null, bd = ACT_R;
    for (const e of this.people) { const d = Math.hypot(dxOf(e.x, p.x), e.y - p.y); if (d < bd) { bd = d; best = e; } }
    const C = this.cur.cart;
    if (!best && C && Math.hypot(dxOf(C.x, p.x), C.y - p.y) < 3) best = this.cur.a;
    return best ? this.action(best) : null;
  }
  action(e) {
    const E = this.cur, g = this.game, p = this.p;
    if (!E || E.spoiled) return null;
    if (e?.dead && !(E.kind === 'ambush' && E.beaten && !E.looted)) return null;   // (the dead: only a robber, to be searched)
    if (E.kind === 'cart' && !E.done && !this.lift) return { text: t('enc.cart.act'), run: () => { this.lift = { t: 0, next: 0 }; p.riseUntil = performance.now() + LIFT_S * 1000; this.say(E.a, 'enc.cart.together'); } };
    if (E.kind === 'hurt' && !E.fed) return { text: t('enc.hurt.act'), run: () => this.feed(E) };
    if (E.kind === 'ambush' && !E.sprung) return { text: t('enc.ambush.act'), run: () => this.spring(E) };
    if (E.kind === 'ambush' && E.beaten && !E.looted && e.down) return { text: t('enc.ambush.loot'), run: () => { E.looted = true; this.pay(E, REWARD.loot, 'enc.ambush.loser'); g.social?.emote(p, 'inspect', { local: false }); } };
    return null;
  }
  feed(E) {
    const g = this.game, inv = g.inv, i = inv.slots.findIndex(s => s && ITEMS[s.id]?.food);
    if (i < 0) { g.gather?.float?.(t('enc.hurt.no_food'), '#ffb0a0'); Audio.error?.(); return; }
    const id = inv.slots[i].id;
    inv.take(i, 1);
    g.gather?.float?.(t('enc.hurt.gave', { what: ITEMS[id].name }), '#fff3c0');
    g.social?.emote(this.p, 'pay', { local: false });
    E.fed = E.t;
  }
  // Their answer to a greeting or to being provoked (social.js): { text, gesture }
  answer(e, a) {
    const E = this.cur, k = !E ? 'enc.greet' : a ? 'enc.insulted' : `enc.${E.kind}.greet`, l = tList(k).length ? k : 'enc.greet';
    return { text: formatMessage(any(l), { name: this.p?.name || '' }), gesture: a ? 'dismiss' : 'nod' };
  }
}
