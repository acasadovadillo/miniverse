// The bow, as in Minecraft: holding down draws it (a second for full strength, and one walks slowly), on releasing the
// arrow comes out, which flies in a parabola: the more it is drawn, the further it goes and the more it hurts. It hits the
// shape of what is seen (the bars and posts of the fences, the walls, the trunks, the rocks, the furniture, the roofs: see
// world/shots.js) and sticks by its tip; where there is nothing, it keeps flying. It is picked up just by walking over it
// (or next to the wall or the trunk where it stuck, if within reach), also in creative. In first person it goes toward the
// crosshair; in third, toward the cursor (with just the angle to get there, if the strength allows); with no mouse, straight
// ahead.
// None is lost in an animal (Plan R3-3, docs/planes/realismo/PLAN-R3-caza.md §3.5): through the chest or the liver of a wild
// one, with enough of a draw and not head-on, it goes out on the other side and lands 2 to 6 m behind it, with blood (a.b:
// what it says of the hit when it is picked up, anatomy.js READING; tr: whose trail it locks); any other stays in a wild
// animal and comes back when it is cut up (hunt.js, e.arrows; or it is shed on the way, shed), and what only grazes, or hits
// a farm animal or a creature, falls by it. Each of these is a new arrow ('arrow', with b and tr, which an older game
// ignores: an ordinary arrow). The bodies of deer and boar are their parts (anatomy.js), not their whole box.
//
// Playing together, each arrow is run by whoever shoots it: they decide whom it hits. The others see it fly with the same
// data, and anyone can pick it up once it has stuck (also the other's): their own, at once; the other's is asked
// of whoever shot it, who gives it to the first who asks (so two do not pick it up at once), and everyone is told
// that it is gone. If they do not answer (they left, or their game is older), it is simply picked up. The creative ones
// (free) only give an arrow to whoever plays in creative: in survival they vanish without giving anything, as in Minecraft.
import { keys } from './input.js';
import { CAM, aimCenter, closeView } from './camera.js';
import { ITEMS } from './items.js';
import { Audio } from './audio.js';
import { Profile } from './accounts.js';
import { t } from './i18n.js';
import { rayHits, aabb } from './world/fit.js';
import { RATES } from './needs.js';
import { wrapX, nearX, WATER_Y } from './world/planet.js';
import { shotHit } from './world/shots.js';
import { WALL_H, ROOF } from './three/build3d.js';
import { bodyBox, PREY, zoneOf } from './hunt.js';
import { ANIMALS } from './art/farm.js';
import { Settings } from './settings.js';
import { trailKey } from './wildlife.js';
import { ZONE, READING, PASS, GRAZE_DMG, hasOrgans, hitBody, aimPoint, angleOf, HEAD_ON } from './anatomy.js';
import { EVENT, ARROW_R } from './senses.js';
import { waterY } from './world/rivers.js';

export const V = 24, G = 16;                    // how fast the arrow goes at full strength (tiles per second) and what pulls it down
const FULL_DRAW = 1, MIN_POWER = 0.1, MAX_DMG = 6, DRAW_WALK = 0.45;
const AIR_TTL = 12, STUCK_TTL = 300, FREE_TTL = 60, PICK_AFTER = 0.3, PICK_NEAR = 0.9, REACH = [-0.7, 2.3], ASK_WAIT = 1.5;
// (the arrow goes by its centre, a.x/a.h/a.y; the tip, TIP ahead. Stuck, the tip goes in SINK: more in the earth)
const TIP = 0.42, SINK = { ground: 0.18, solid: 0.09 };
const MAX_ARROWS = 60;
const BLOODY_TTL = 1200;                        // (s: one with blood waits longer than an ordinary one, you may come back to it)
const THROUGH = { k: 0.35, v: [6, 11] };        // what is left of its speed past the animal, and between what (tiles a second)
const FALL_V = 1.2, SHED_V = 0.6;
const HIT = {};
const r2 = v => Math.round(v * 100) / 100;

export class Archery {
  constructor(game) { this.game = game; this.list = []; this.n = 0; this.drawT = null; }
  reset() { this.list = []; this.drawT = null; }
  // Let the string go without shooting (opening the tool wheel: releasing the click afterwards must not fire)
  cancel() { this.drawT = null; }
  // How drawn it is (from 0 to 1)
  get k() { return this.drawT === null ? 0 : Math.min(1, this.drawT / FULL_DRAW); }
  get walk() { return this.drawT === null ? 1 : DRAW_WALK; }
  arrows() { const inv = this.game.inv; return inv.infinite ? Infinity : inv.count('flecha'); }

  // What the help says with the bow in hand
  target(p, held, def) {
    if (!def?.bow) return null;
    const n = this.arrows();
    if (!n) return { tile: null, ok: false, label: t('archery.no_arrows') };
    if (this.drawT !== null) return { tile: null, ok: true, label: t('archery.drawing', { pct: Math.round(this.k * 100) }) };
    return { tile: null, ok: true, label: n === Infinity ? t('archery.hold_to_draw') : t('archery.hold_to_draw_n', { n }) };
  }
  // The button is pressed with the bow in hand
  press() {
    if (this.drawT !== null) return;
    if (!this.arrows()) { Audio.error(); return; }
    this.drawT = 0;
    Audio.swish();
  }
  // Let down without shooting (the pause opens: src/ui/pausehub.js)
  letDown() { this.drawT = null; if (this.game.player) this.game.player.drawing = false; }
  update(dt) {
    const g = this.game, p = g.player;
    if (!p) return;
    if (this.drawT !== null) {
      const able = ITEMS[g.inv.held?.id]?.bow && g.mode === 'play' && !g.busy && !p.pose && !p.swim && this.arrows();
      if (!able) this.drawT = null;
      else if (!keys.use) { this.fire(); this.drawT = null; }
      else { this.drawT += dt; this.turnTo(p); }
    }
    p.drawing = this.drawT !== null;
    this.step(dt);
    this.pickUp(p);
  }
  // A draw's strength (as in Minecraft: at first it grows fast)
  static power(k) { return (k * k + 2 * k) / 3; }
  // Where the arrow goes: { o, d, from } (o: where it comes out, [x, height, y]; d: direction with length 1; from: the body
  // or the eye of the shooter, to see whether there is already something between them and the arrow: see step)
  aim(p, speed) {
    const g = this.game, ground = g.view3d.groundY?.(g.scene, p.x, p.y) || 0, h = ground + (p.crouch ? 0.75 : 1.15) + (p.z || 0);
    const m = g.mouse;
    if (aimCenter()) {
      const ray = g.view3d.rayAt?.(innerWidth / 2, innerHeight / 2);
      if (ray) return { o: [ray.o[0] + ray.d[0] * 0.5, ray.o[1] + ray.d[1] * 0.5 - 0.1, ray.o[2] + ray.d[2] * 0.5], d: ray.d, from: [ray.o[0], ray.o[1] - 0.1, ray.o[2]] };
    }
    const at = m?.in ? this.cursorPoint(m) : null;
    if (!at) { const a = 0.14, c = Math.cos(a); return { o: [p.x + p.face.x * 0.4, h, p.y + p.face.y * 0.4], d: [p.face.x * c, Math.sin(a), p.face.y * c], from: [p.x, h, p.y] }; }
    const dx = at[0] - p.x, dy = at[2] - p.y, x = Math.hypot(dx, dy) || 0.01, ux = dx / x, uy = dy / x;
    // The low angle that reaches that point, if the strength allows; if not, the one that reaches furthest without
    // rising too much
    const yy = at[1] - h, v2 = speed * speed, root = v2 * v2 - G * (G * x * x + 2 * yy * v2), ang = root >= 0 ? Math.atan((v2 - Math.sqrt(root)) / (G * x)) : 0.6;
    const c = Math.cos(ang);
    return { o: [p.x + ux * 0.4, h, p.y + uy * 0.4], d: [ux * c, Math.sin(ang), uy * c], from: [p.x, h, p.y] };
  }
  // The point under the cursor: the body of an animal or a creature, if it is on the ray; if not, the ground
  cursorPoint(m) {
    const g = this.game, ray = g.view3d.rayAt?.(m.x, m.y);
    let best = null, near = Infinity;
    // (a deer or a boar, at the very part under the cursor)
    if (ray) for (const [e, b, gy] of this.targets()) {
      const t = rayHits(ray.o, ray.d, { ...b, y0: b.y0 + gy, y1: b.y1 + gy });
      if (t !== null && t < near) { near = t; best = hasOrgans(e) ? aimPoint(e, gy, ray.o, ray.d, t) : [b.x, gy + (b.y0 + b.y1) / 2, b.y]; }
    }
    if (best) return best;
    const pt = g.mousePoint?.();
    return pt && [pt[0], (g.view3d.groundY?.(g.scene, pt[0], pt[1]) || 0) + 0.3, pt[1]];
  }
  // Looking toward where one aims while drawing (in third person: in first it already looks there)
  turnTo(p) {
    if (aimCenter() || !this.game.mouse?.in) return;
    const at = this.cursorPoint(this.game.mouse);
    if (!at) return;
    const dx = at[0] - p.x, dy = at[2] - p.y, l = Math.hypot(dx, dy);
    if (l > 0.2) { p.face = { x: dx / l, y: dy / l }; p.dir = [dx, dy]; }
  }
  fire() {
    const g = this.game, p = g.player, k = this.k, power = Archery.power(k);
    if (power < MIN_POWER || !g.scene) return null;   // (barely drawn it does not come out)
    const speed = V * power, { o, d, from } = this.aim(p, speed), free = g.inv.infinite;
    // (pain and a hurt arm shake the aim: wounds.js aimShake)
    const sh = g.combat?.survival ? g.combat.wounds?.aimShake() || 0 : 0;
    if (sh > 0) {
      const a = (Math.random() * 2 - 1) * sh, c = Math.cos(a), s = Math.sin(a), x = d[0] * c - d[2] * s, z = d[0] * s + d[2] * c;
      d[0] = x; d[2] = z; d[1] += (Math.random() * 2 - 1) * sh * 0.6;
      const l = Math.hypot(d[0], d[1], d[2]) || 1; d[0] /= l; d[1] /= l; d[2] /= l;
    }
    if (!free) g.inv.remove('flecha', 1);
    g.gather.wearOut();
    g.combat.exert(0.1);
    g.needs?.spend(RATES.bow);   // (drawing the bow costs stamina, but does not delay its refill: needs.js)
    Audio.swish();
    const a = this.add({ id: `${Profile.id || 'yo'}-${++this.n}`, x: o[0], h: o[1], y: o[2], vx: d[0] * speed, vh: d[1] * speed, vy: d[2] * speed, dmg: Math.max(1, Math.round(MAX_DMG * power)), power, mine: true, free, scene: g.scene, from });
    this.tell(a);
    return a;
  }
  // (one of yours) The others see it too
  tell(a) {
    const g = this.game;
    if (a.scene === g.world) g.live.net?.send({ t: 'arrow', id: a.id, x: r2(a.x), h: r2(a.h), y: r2(a.y), vx: r2(a.vx), vh: r2(a.vh), vy: r2(a.vy), free: a.free ? 1 : 0, o: (a.from || [a.x, a.h, a.y]).map(r2), ...(a.b !== undefined ? { b: a.b } : {}), ...(a.tr ? { tr: a.tr } : {}) });
  }
  // Another of yours, where one that has hit something goes on (p: [x, height, y], v: its speed): it hits nobody else
  again(a, p, v, more = {}) {
    const g = this.game;
    const q = this.add({ id: `${Profile.id || 'yo'}-${++this.n}`, x: a.scene === g.world ? wrapX(p[0]) : p[0], h: p[1], y: p[2], vx: v[0], vh: v[1], vy: v[2], dmg: 1, power: 0, spent: true, mine: true, free: a.free, scene: a.scene, from: null, ...more });
    this.tell(q);
    return q;
  }
  // (whoever runs the world: wildlife.js) One that a fleeing animal sheds on its trail: it lies flat where it was
  shed(w) {
    const g = this.game;
    if (!g.world) return null;
    const gy = this.groundOf(g.world, w.x, w.y), l = Math.hypot(w.vx || 0, w.vy || 0) || 1, a = { free: false, scene: g.world };
    return this.again(a, [w.x, gy + 0.35, w.y], [(w.vx || 0) / l * SHED_V, -0.5, (w.vy || 0) / l * SHED_V], { b: w.shedZ ?? ZONE.body, tr: trailKey(w) });
  }
  add(a) {
    Object.assign(a, { age: 0, stuck: false });
    this.list.push(a);
    if (this.list.length > MAX_ARROWS) this.list.shift();
    return a;
  }
  // (from another player, conn) An arrow they shot: it is seen flying the same, without deciding whom it hits. It comes out
  // of their body (m.o; if their game is older and does not say, from 0.4 behind the arrow)
  ghost(m, conn = null) {
    const g = this.game;
    if (Profile.server || !g.player || g.scene !== g.world || ![m.x, m.h, m.y, m.vx, m.vh, m.vy].every(Number.isFinite)) return;
    const l = Math.hypot(m.vx, m.vy) || 1, from = Array.isArray(m.o) && m.o.length === 3 && m.o.every(Number.isFinite) ? m.o : [m.x - m.vx / l * 0.4, m.h, m.y - m.vy / l * 0.4];
    this.add({ id: m.id, x: m.x, h: m.h, y: m.y, vx: m.vx, vh: m.vh, vy: m.vy, dmg: 0, mine: false, free: !!m.free, scene: g.world, from, owner: conn, ...(READING[m.b] ? { b: m.b } : {}), ...(typeof m.tr === 'string' && m.tr.length < 60 ? { tr: m.tr } : {}) });
  }
  // (from another player) One that is gone: it hit something or they picked it up. If it was given to someone (to), and it is
  // you, to the backpack
  gone(id, to = null) {
    const a = this.list.find(q => q.id === id);
    if (a && to !== null && to === this.game.live.net?.me) this.give(a);
    this.list = this.list.filter(q => q.id !== id);
  }
  // (from another player, conn) They ask for one of yours they picked up: if it is still there, it is theirs (everyone
  // is told whom it goes to)
  asked(id, conn) {
    const a = this.list.find(q => q.id === id && q.mine && q.stuck);
    if (!a) return;
    this.list = this.list.filter(q => q !== a);
    this.game.live.net?.send({ t: 'arrowgone', id, to: conn });
  }
  // One picked up, to the backpack (if it does not fit, to the ground, at one's feet). The creative ones, only if
  // playing in creative
  give(a) {
    const g = this.game;
    Audio.pickup();
    if (a.b !== undefined) this.read(a);
    if (a.free && !g.inv.infinite) return;
    if (g.inv.add('flecha', 1)) g.gather.throwOut('flecha', 1);
  }

  // One that has been in an animal: what it says of the hit, and its trail is followed from here
  read(a) {
    const g = this.game, k = READING[a.b];
    if (!k) return;
    g.gather.float(t(`hunt.arrow.${k}${Settings.v.blood === false ? '.plain' : ''}`), '#f0d0b8');
    if (a.tr && g.wildlife?.list.some(w => trailKey(w) === a.tr)) g.tracks?.lock(a.tr, 'blood');
  }

  // Whom it can hit: [thing, its box, the ground's height] of the animals and creatures of this scene
  targets() {
    const g = this.game, sc = g.scene, out = [], gy = e => g.view3d.groundY?.(sc, e.x, e.y) || 0;
    for (const m of g.combat.monsters || []) {
      const fly = g.combat.flies(m), tall = m.type === 'esqueleto' ? 1.4 : 0.7;
      out.push([m, { ...aabb(m.x - 0.4, m.y - 0.4, m.x + 0.4, m.y + 0.4), y0: fly ? 0.9 : 0, y1: fly ? 1.7 : tall }, gy(m)]);
    }
    if (sc === g.world) {
      for (const e of g.ranch.animals) if (PREY[e.type] && (!e.inside || g.ranch.stall(e)) && !e.rider && g.hunt.canHit(e)) out.push([e, bodyBox(e), gy(e)]);
      for (const e of g.wildlife.list) out.push([e, bodyBox(e), gy(e)]);
      for (const e of g.fauna2?.targets() || []) if (g.fauna2.huntable(e)) { const [w, h] = g.fauna2.boxOf(e); out.push([e, { ...aabb(e.x - w, e.y - w, e.x + w, e.y + w), y0: e.z, y1: e.z + h }, gy(e)]); }   // (a wild rabbit, a seal, an ibex: fauna2.js)
    }
    return out;
  }
  // The ground for the arrow: the walking one, except on the tiles with only a fence on a slope, where what is built
  // rises to its height for walking but what is seen is the earth (and, under the post, its stone footing: see
  // world/shots.js); and at the mouth of a well, its water (under the slab: see three/models.js, pozo, and WELLS in
  // world/scenes.js), where it sinks
  ground(x, y) { return this.groundOf(this.game.scene, x, y); }
  groundOf(sc, x, y) {
    const g = this.game, v = g.view3d.groundY?.(sc, x, y) || 0;
    if (sc !== g.world || !sc.groundRaw) return v;
    const well = sc.wellMouth?.(x, y);   // (how far down its water is: see world/scenes.js, WELLS)
    if (well) return v - well;
    const tx = Math.floor(x), ty = Math.floor(y), kind = sc.pieceAt(tx, ty)?.kind;
    return (kind === 'fence' || kind === 'gate') && !sc.at('floor', tx, ty) ? Math.min(v, sc.groundRaw(x, y)) : v;
  }
  step(dt) {
    const g = this.game, gy = (x, y) => this.ground(x, y);
    let targets = null;
    const struck = [];   // (who was hit, after the loop: an arrow may go on as another)
    if (g.scene === g.world && g.world.digV !== this.digV) { this.digV = g.world.digV; this.settle(); }   // (outside a cave: ground looks at the scene's ground)
    this.list = this.list.filter(a => {
      a.age += dt;
      if (a.stuck) return a.age < (a.free ? FREE_TTL : a.b !== undefined ? BLOODY_TTL : STUCK_TTL);
      if (a.age > AIR_TTL) return false;
      if (a.scene !== g.scene) return a.scene === g.world;   // (while one is in a cave, those outside stay still)
      const nx = a.x + a.vx * dt, ny = a.y + a.vy * dt, nh = a.h + a.vh * dt - G * dt * dt / 2, len = Math.hypot(nx - a.x, ny - a.y, nh - a.h) || 1e-6;
      const d = [(nx - a.x) / len, (nh - a.h) / len, (ny - a.y) / len], tip = [a.x + d[0] * TIP, a.h + d[1] * TIP, a.y + d[2] * TIP];
      // (on coming out: what is between the shooter and the tip, which is already almost a metre from them. Up against a
      // wall, a trunk or an animal, the arrow hits there and does not appear on the other side)
      if (a.from) {
        const f = a.from, v = [tip[0] - f[0], tip[1] - f[1], tip[2] - f[2]], l = Math.hypot(...v) || 1e-6, u = v.map(c => c / l);
        a.from = null;
        if (a.mine && !a.spent) {
          let hit = null, near = l;
          for (const q of (targets ||= this.targets())) {
            const t = this.meets(a, q, f, u, near);
            if (t !== null && t <= near) { near = t; hit = q[0]; }
          }
          if (hit) { struck.push([a, hit, [f[0] + u[0] * near, f[1] + u[1] * near, f[2] + u[2] * near], d]); return false; }
        }
        const t = this.hit(g.scene, f, u, l, gy);
        if (t !== null) { this.stick(a, f[0] + u[0] * t, f[1] + u[1] * t, f[2] + u[2] * t, d, SINK.solid); return true; }
      }
      if (a.mine && !a.spent) {
        let hit = null, near = len;
        for (const q of (targets ||= this.targets())) {
          const t = this.meets(a, q, tip, d, near);
          if (t !== null && t <= near) { near = t; hit = q[0]; }
        }
        if (hit) { struck.push([a, hit, [tip[0] + d[0] * near, tip[1] + d[1] * near, tip[2] + d[2] * near], d]); return false; }
      }
      a.vh -= G * dt;
      // (the tip: where it touches the ground, if it does in this step, and the first thing it meets before)
      const tx = tip[0] + d[0] * len, ty = tip[2] + d[2] * len, th = tip[1] + d[1] * len, over0 = tip[1] - gy(tip[0], tip[2]), over1 = th - gy(tx, ty);
      let t = over1 <= 0 ? len * Math.max(0, over0) / Math.max(1e-6, over0 - over1) : null, into = 'ground';
      // (by what is dug with the shovel the ground rises suddenly, at the walls of a hole or a heap: there, by eye between
      // two points, the arrow would stay in the air in front of the wall or go into it. Where it really goes in is looked
      // for)
      if (over0 > 0 && g.scene === g.world && g.world.digNear(tip[0], tip[2], 1)) t = this.groundHit(tip, d, len, gy);
      const solid = this.hit(g.scene, tip, d, t ?? len, gy);
      if (solid !== null) { t = solid; into = 'solid'; }
      // (into water: it sinks. Its height: that of the ground under real water does not go below 0.3 under it, see
      // engine.js groundY; that of a dug channel is its bottom, and the arrow sinks on reaching the water, not the bottom)
      else if (g.scene === g.world && th - Math.max(gy(tx, ty), waterY(tx, ty) - 0.3) <= 0.25 && g.world.water(tx, ty)) { g.gather.chips(tx, ty, 'water', 6); return false; }
      if (t !== null && into === 'ground' && g.scene === g.world && g.world.wellMouth?.(tip[0] + d[0] * t, tip[2] + d[2] * t)) { g.gather.chips(tip[0] + d[0] * t, tip[2] + d[2] * t, 'water', 6); return false; }   // (into the well's water)
      if (t !== null) { this.stick(a, tip[0] + d[0] * t, tip[1] + d[1] * t, tip[2] + d[2] * t, d, SINK[into]); return true; }
      a.x = g.scene === g.world ? wrapX(nx) : nx; a.y = ny; a.h = nh;
      return true;
    });
    for (const s of struck) this.strike(...s);
  }
  // Where the ray o, d meets target q ([it, its box, the ground under it]) within max, or null: a deer or a boar, by its parts
  meets(a, [e, b, gy], o, d, max) {
    if (Math.abs(b.x - o[0]) > max + 3 || Math.abs(b.y - o[2]) > max + 3) return null;   // (far from this step: most of them)
    if (hasOrgans(e)) { const h = hitBody(e, gy, o, d, max, HIT); return h ? h.t : null; }
    return rayHits(o, d, { ...b, y0: b.y0 + gy, y1: b.y1 + gy });
  }
  // Where the tip goes into the ground going from o toward d, before len (or null): the first quarter of the step that
  // ends under the ground, and within it, refining (it also works for ground that rises suddenly)
  groundHit(o, d, len, gy) {
    const under = s => o[1] + d[1] * s <= gy(o[0] + d[0] * s, o[2] + d[2] * s);
    let lo = 0, hi = null;
    for (let k = 1; k <= 4 && hi === null; k++) { const s = len * k / 4; if (under(s)) hi = s; else lo = s; }
    if (hi === null) return null;
    for (let i = 0; i < 10; i++) { const m = (lo + hi) / 2; if (under(m)) hi = m; else lo = m; }
    return hi;
  }
  // The first thing the tip hits going from o toward d, before len (or null). In the world, the shape of what is seen
  // (world/shots.js) and the roofs (from inside, the ceiling); in a cave, its walls
  hit(sc, o, d, len, gy) {
    if (sc !== this.game.world) {
      for (let t = 0.1; t <= len; t += 0.1) if (sc.blocked?.(o[0] + d[0] * t, o[2] + d[2] * t)) return t;
      return null;
    }
    const best = shotHit(sc, o, d, len, gy), end = best ?? len;
    // (the roof: from the top of the wall to its top face, with the shape it is drawn with: see three/world3d.js, r.top; and
    // its eave, which sticks out ROOF.over from the tiles and drops outward. It is checked at three points of the step and,
    // if any is inside, where it goes in is looked for)
    const W = this.game.view3d.world;
    if (!W?.regionOf || !W.regions.size) return best;
    const inRoof = t => {
      const x = o[0] + d[0] * t, y = o[2] + d[2] * t, h = o[1] + d[1] * t, tx = Math.floor(x), ty = Math.floor(y), r = W.regions.get(W.regionOf.get(`${tx},${ty}`));
      if (r) return !!r.top && h > (r.level || 0) + WALL_H - 0.05 && h < r.top(x, y);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const q = (dx || dy) && W.regions.get(W.regionOf.get(`${tx + dx},${ty + dy}`));
        if (!q?.top) continue;
        const out = Math.hypot(Math.max(tx + dx - x, 0, x - tx - dx - 1), Math.max(ty + dy - y, 0, y - ty - dy - 1));
        if (out > ROOF.over) continue;
        const top = (q.level || 0) + WALL_H + ROOF.thick - out * ROOF.level;   // (the eave's top face, at that distance)
        if (h < top && h > top - ROOF.thick - 0.06) return true;
      }
      return false;
    };
    if (inRoof(0)) return best;   // (already inside: it comes out of there)
    for (let i = 1; i <= 3; i++) {
      let hi = end * i / 3;
      if (!inRoof(hi)) continue;
      let lo = end * (i - 1) / 3;
      for (let k = 0; k < 6; k++) { const m = (lo + hi) / 2; if (inRoof(m)) hi = m; else lo = m; }
      return hi;
    }
    return best;
  }
  // Stuck: with the tip SINK inside what it touched (at p), in the direction it was going
  stick(a, px, ph, py, d, sink) {
    const back = TIP - sink, g = this.game;
    a.stuck = true; a.age = 0;
    a.x = g.scene === g.world ? wrapX(px - d[0] * back) : px - d[0] * back; a.h = ph - d[1] * back; a.y = py - d[2] * back;
    a.vx = d[0]; a.vh = d[1]; a.vy = d[2];   // (where it points when stuck)
    a.bed = sink === SINK.ground && g.scene === g.world ? this.bedOf(a) : null;
    const me = g.player, dist = me ? Math.hypot(nearX(a.x, me.x) - me.x, a.y - me.y) : 0;
    if (dist < 25) Audio.noiseHit(1200, 0.05, 0.15);
    if (a.mine && g.scene === g.world && Number.isFinite(a.x)) g.wildlife?.noise(a.x, a.y, EVENT.arrow, ARROW_R);   // (landing close to a wild animal, it hears it)
  }
  // The ground where an arrow stuck in the earth is: under the tip and under its centre (see settle)
  bedOf(a) { return [this.ground(a.x + a.vx * TIP, a.y + a.vy * TIP), this.ground(a.x, a.y)]; }
  // What is dug with the shovel has changed (here or over the network): the ones stuck in ground no longer at their height
  // (it was dug underneath, or earth was dropped on top) come loose and fall to the current ground, where they stick again.
  // So they do not stay in the air over a hole nor buried in a heap
  settle() {
    const w = this.game.world;
    for (const a of this.list) {
      if (!a.stuck || !a.bed || a.scene !== w) continue;
      const [tip, mid] = this.bedOf(a);
      if (Math.abs(tip - a.bed[0]) < 0.05 && Math.abs(mid - a.bed[1]) < 0.05) continue;
      a.stuck = false; a.age = 0; a.bed = null; a.from = null;
      a.h = Math.max(a.h, mid + 0.3);   // (buried: it comes out on top)
      a.vx *= 0.3; a.vy *= 0.3; a.vh = -1;
    }
  }
  // It hit e at the point hit ([x, height, y], where the ray met it; null from an old caller), flying in direction d: an animal
  // is told where (the zone of a wild one: hunt.js zoneOf), a creature only how hard. And where the arrow goes: through it,
  // left in it, or to the ground beside it
  strike(a, e, hit = null, d = null) {
    if (e.small && this.game.fauna2?.huntable(e)) {   // (a wild rabbit, fauna2.js: the arrow falls beside it)
      const g = this.game;
      if (a.scene === g.world) g.live.net?.send({ t: 'arrowgone', id: a.id });
      if (hit && d) this.again(a, [hit[0] - d[0] * 0.3, hit[1] + 0.1, hit[2] - d[2] * 0.3], [-d[0] * FALL_V, 0.3, -d[2] * FALL_V], {});
      g.fauna2.shot(e, a.dmg); Audio.chop();
      return;
    }
    const g = this.game, prey = !!PREY[e.type], gy = g.view3d.groundY?.(g.scene, e.x, e.y) || 0, zone = prey ? zoneOf(e, hit, gy, a.dmg, d) : ZONE.body;
    const organs = prey && hasOrgans(e), angle = organs && d ? angleOf(e, d) : null, power = a.power ?? a.dmg / MAX_DMG;
    const through = !!angle && angle.c >= HEAD_ON && PASS[zone] !== undefined && power >= PASS[zone];
    const stays = !through && prey && !!ANIMALS[e.type].wild && zone !== ZONE.graze;
    if (a.scene === g.world) g.live.net?.send({ t: 'arrowgone', id: a.id });
    if (hit && d && a.scene) {
      const tr = organs && a.scene === g.world ? trailKey(e) : undefined;
      if (through) {
        const h = hitBody(e, gy, [hit[0] - d[0] * 0.01, hit[1] - d[1] * 0.01, hit[2] - d[2] * 0.01], d, 1, HIT), out = (h ? h.exit : 0.5) + TIP, v = Math.hypot(a.vx, a.vh, a.vy) * THROUGH.k, s = Math.max(THROUGH.v[0], Math.min(THROUGH.v[1], v));
        this.again(a, [hit[0] + d[0] * out, Math.max(hit[1] + d[1] * out, gy + 0.15), hit[2] + d[2] * out], [d[0] * s, Math.max(0.6, d[1] * s), d[2] * s], { b: zone, tr, from: hit });
      } else if (zone === ZONE.graze && a.dmg > GRAZE_DMG) this.again(a, [hit[0] + d[0] * 0.5, Math.max(hit[1] + d[1] * 0.5, gy + 0.15), hit[2] + d[2] * 0.5], [d[0] * THROUGH.v[0], d[1] * THROUGH.v[0], d[2] * THROUGH.v[0]], { b: zone, tr, from: hit });   // (it only touched it)
      else if (!stays) this.again(a, [hit[0] - d[0] * 0.5, Math.max(hit[1] - d[1] * 0.5, gy + 0.2), hit[2] - d[2] * 0.5], [-d[0] * FALL_V, 0.3, -d[2] * FALL_V], organs ? { b: zone, tr } : {});
    }
    if (prey) g.hunt.shot(e, a.dmg, zone, stays && !a.free); else g.combat.shot(e, a.dmg);
    Audio.chop();
  }
  // Walking over a stuck one, or next to the wall or the trunk where it is if within reach (at the top of a wall or a
  // roof, no; through a wall, neither): it goes back to the backpack, also in creative and also the other player's.
  // The other's is asked of them (see asked); one's own, at once, and everyone is told that it is gone
  pickUp(p) {
    const g = this.game, sc = g.scene, net = g.live.net;
    if (g.gamemode === 'spectator' || g.busy) return;
    const feet = (g.view3d.groundY?.(sc, p.x, p.y) || 0) + (p.z || 0);
    this.list = this.list.filter(a => {
      if (!a.stuck || a.age < PICK_AFTER || a.scene !== sc) return true;
      const up = a.h - feet, x = sc === g.world ? nearX(a.x, p.x) : a.x;
      if (Math.hypot(x - p.x, a.y - p.y) > PICK_NEAR || up < REACH[0] || up > REACH[1]) return true;
      if (sc.reaches && !sc.reaches(p.x, p.y, x, a.y)) return true;
      if ((!a.free || g.inv.infinite) && !g.inv.room('flecha')) return true;   // (if it does not fit, it stays)
      // (the other's, if they are still here: it is asked of them, and their answer is awaited a while; if it does not
      // come, it is simply taken)
      if (!a.mine && a.owner !== null && a.owner !== undefined && net?.peers?.has(a.owner) && sc === g.world) {
        if (a.asked === undefined) { a.asked = g.time; net.send({ t: 'arrowtake', id: a.id }, a.owner); return true; }
        if (g.time - a.asked < ASK_WAIT) return true;
      }
      this.give(a);
      if (a.scene === g.world) net?.send({ t: 'arrowgone', id: a.id });
      return false;
    });
  }
}
