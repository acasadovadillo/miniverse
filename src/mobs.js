// Light and monsters outside, as in Minecraft. Each tile has its light, from 0 to 15: the sky's (15 by day, 4 at
// night; less in a storm, and none under a roof) or that of the lit lights nearby (torches, lamps,
// candles, hearths, ovens, lit windows, the street lamp), which loses 1 for each tile of distance. Where the light is
// 7 or less monsters appear (zombies and skeletons) around whoever plays in survival, neither too close nor too
// far, never on a floor or under a roof; with torches around, no. They chase whoever is near and bite;
// in the sun they burn away and, if they are left very far from everyone, they go away. How many there are and how hard
// they bite depends on the difficulty (/difficulty); in peaceful there are none. The village is the safe place: they do
// not appear there, those outside do not come in nor chase whoever is inside (those an op puts inside with /summon do
// move and bite).
//
// Playing together, they are run by whoever runs the world (the server's world): it makes them appear around each player,
// moves them and tells the others where they are; the others tell it whom they hit and it tells them when they are
// bitten.
//
// The guards of a job (missions/strongbox.js): m.guard (the job's id), m.post (where it stands), m.sleep. Asleep, a guard
// does nothing (no pathing); the job wakes it (wake). Awake, it goes to the nearest live lure first (a thrown rattle,
// lures), then after whoever is near as any other, and with nobody, back to its post, where it falls asleep again. The
// sleep travels as an optional 6th field of the 'mobs' message (an older game ignores it).
import { settled } from './world/settled.js';
import { madridMs, FIXED_SUN } from './time.js';
import { MONSTERS, DIFF } from './combat.js';
import { collide } from './physics.js';
import { CHUNK } from './world/gen.js';
import { inBounds } from './world/village.js';
import { Profile } from './accounts.js';
import { wrapX, dxOf, distOf } from './world/planet.js';

export const DARK = 7;                          // with this light or less monsters appear
const RING = [14, 26];                          // at what distance from whoever plays they appear
const AWAY = 12, FAR = 48, AROUND = 40;         // never closer to anyone; further from everyone, they go away; those that count
const CHASE = 10, BITE = 0.85, ARM = 0.72; // at what distance they chase and bite; and how near they come
export const LURE_S = 20, LURE_PULL = 22;       // (guards) how long a thrown rattle sounds, and from how far it pulls them
const RESLEEP = 20;
const GUARD_SEES = 4;                           // (guards) how near someone crouched must be to be noticed                             // (guards) the calm at their post before they sleep again
const SPAWN_EVERY = 1, SEND_EVERY = 0.15;
const NIGHT_TYPES = [['zombie', 0.6], ['esqueleto', 0.4]];
const GM = ['survival', 'creative', 'survival', 'spectator'];   // (the others' mode, by its number)
const r2 = v => Math.round(v * 100) / 100;

class Mob {
  constructor(type, x, y, id) {
    Object.assign(this, { id, type, x, y, hp: MONSTERS[type].hp, cool: 0, hurt: 0, sun: 0, step: Math.random() * 4, wander: 0, dir: [0, 0], world: true });
  }
  get def() { return MONSTERS[this.type]; }
}

export class Mobs {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.n = 0;
    this.timers = { spawn: 0, send: 0 };
    this.lastSent = '';
  }
  reset() { this.list = []; this.lastSent = ''; }
  get world() { return this.game.world; }

  // ---------- the light ----------
  // The sky's now at x (the hour is that of that longitude): 15 by day, 4 at night (at dawn and at dusk,
  // in between); with rain, somewhat less, and in a storm, little (monsters appear by day too, as in Minecraft)
  sky(x = this.game.player?.x ?? 0) {
    // (round today's sunrise and sunset where the player is, time.js sunTimes: 6:00 and 20:00 with ?duraciondia=0)
    const T = this.game.days, h = T.hourAt(x), S = T.sunTimes?.() || FIXED_SUN, r = S.rise, e = S.set;
    let s = h >= r + 0.5 && h < e - 1 ? 15 : h >= r - 1 && h < r + 0.5 ? 4 + (h - (r - 1)) / 1.5 * 11 : h >= e - 1 && h < e + 0.5 ? 15 - (h - (e - 1)) / 1.5 * 11 : 4;
    const rain = T.info?.rain || 0;
    if (rain >= 2) s = Math.min(s, 6); else if (rain) s -= 3;
    return Math.max(4, Math.round(s));
  }
  // That of the lit lights on a tile (the strongest, minus the distance in tiles)
  block(tx, ty) {
    const w = this.world, cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK);
    let best = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const c = w.contentFor(cx + dx, cy + dy);
      for (const l of c.lights) best = Math.max(best, Math.min(15, Math.round(l.r / 3.7)) - Math.abs(Math.floor(l.x) - tx) - Math.abs(Math.floor(l.y) - ty));
    }
    for (const o of w.village.objects) if (o.model === 'lamp') best = Math.max(best, 15 - Math.abs(Math.floor(o.x) - tx) - Math.abs(Math.floor(o.y) - ty));   // (the village street lamp)
    return Math.max(0, best);
  }
  lightAt(tx, ty) { return Math.max(this.world.roofAt(tx, ty) && !this.world.glassRoofAt?.(tx, ty) ? 0 : this.sky(tx), this.block(tx, ty)); }
  // Can a monster appear here? Outside the village, on land, with nothing built nor a roof, without colliding with anything and
  // in the dark
  canSpawn(tx, ty) {
    const w = this.world, x = tx + 0.5, y = ty + 0.5;
    if (settled(x, y) || w.water(x, y) || w.at('placed', tx, ty) || w.at('floor', tx, ty) || w.roofAt(tx, ty)) return false;
    const p = { x, y };
    collide(p, w.collidersNear(x, y), 0.3);
    return Math.hypot(p.x - x, p.y - y) < 0.05 && this.lightAt(tx, ty) <= DARK;
  }

  // ---------- who plays ----------
  // Those who are in the outside world: you (except the server's world) and the others, with their game mode (e: their
  // body, the player or a RemotePlayer: gait, posture, mount… the wild animals' senses read it, presence.js)
  players() {
    const g = this.game, p = g.player, out = [];
    if (p && !Profile.server && g.scene === g.world) out.push({ me: true, x: p.x, y: p.y, gm: g.gamemode, crouch: p.crouch, e: p });
    if (g.live.joined) for (const [conn, peer] of g.live.peers) {
      if (peer.playing && !peer.server && peer.sc === 'world' && peer.entity) out.push({ conn, x: peer.entity.x, y: peer.entity.y, gm: GM[peer.entity.gm || 0], crouch: peer.entity.crouch, e: peer.entity });
    }
    return out;
  }
  // Is there any monster within d of this point?
  near(x, y, d) { return this.list.some(m => distOf(m.x, m.y, x, y) < d); }

  // ---------- every step ----------
  update(dt) {
    const g = this.game;
    if (!g.world) return;
    if (g.live.guest) { this.follow(dt); return; }   // (in someone else's world, where their game says)
    const diff = DIFF[g.difficulty] || DIFF.normal, players = this.players(), fighters = players.filter(q => q.gm === 'survival');
    const on = g.rules.doMobSpawning && diff.cap > 0;
    if (!on && this.list.length) this.list = [];
    if (on && (this.timers.spawn += dt) >= SPAWN_EVERY) { this.timers.spawn = 0; for (const q of fighters) this.trySpawn(q, players, diff.cap); }
    for (const m of [...this.list]) {
      if (!players.some(q => distOf(q.x, q.y, m.x, m.y) < FAR)) { this.remove(m); continue; }
      // In the sun, after a while, they fall
      if (this.sky(m.x) > 11 && (!this.world.roofAt(Math.floor(m.x), Math.floor(m.y)) || this.world.glassRoofAt?.(Math.floor(m.x), Math.floor(m.y))) && (m.sun += dt) > 1 + (m.id % 7) * 0.6) { this.remove(m, true); continue; }
      this.move(m, fighters, dt, diff);
    }
    if (g.live.joined && (this.timers.send += dt) >= SEND_EVERY) {
      this.timers.send = 0;
      const m = this.list.map(m => (m.sleep ? [m.id, m.type, r2(m.x), r2(m.y), m.hurt > 0 ? 1 : 0, 1] : [m.id, m.type, r2(m.x), r2(m.y), m.hurt > 0 ? 1 : 0])), s = JSON.stringify(m);
      if (s !== this.lastSent) { this.lastSent = s; g.live.net?.send({ t: 'mobs', m }); }
    }
  }
  trySpawn(q, players, cap) {
    if (this.list.filter(m => distOf(m.x, m.y, q.x, q.y) < AROUND).length >= cap) return;
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2, r = RING[0] + Math.random() * (RING[1] - RING[0]);
      const tx = Math.floor(wrapX(q.x + Math.cos(a) * r)), ty = Math.floor(q.y + Math.sin(a) * r);
      if (players.some(o => distOf(o.x, o.y, tx + 0.5, ty + 0.5) < AWAY) || !this.canSpawn(tx, ty)) continue;
      let k = Math.random(), type = NIGHT_TYPES[0][0];
      for (const [t, w] of NIGHT_TYPES) { if ((k -= w) < 0) { type = t; break; } }
      this.list.push(new Mob(type, tx + 0.5, ty + 0.5, ++this.n));
      return;
    }
  }
  move(m, fighters, dt, diff) {
    const g = this.game, def = m.def;
    m.cool = Math.max(0, m.cool - dt); m.hurt = Math.max(0, m.hurt - dt);
    if (m.sleep) { m.dir = [0, 0]; return; }   // (a guard asleep: nothing at all)
    let t = null, td = CHASE;
    const outside = !inBounds(m.x, m.y);   // (from outside, whoever is in the village is not chased)
    for (const q of fighters) { const d = distOf(q.x, q.y, m.x, m.y); if (d < td && !(m.guard && q.crouch && d > GUARD_SEES) && !(outside && inBounds(q.x, q.y))) { td = d; t = q; } }   // (a guard does not go after someone crouched unless near: stealth.js)
    let vx = 0, vy = 0;
    // (a guard awake: to a lure before anybody; with nobody near, back to its post, and to sleep)
    const goal = m.guard ? this.lureFor(m) || (!t && m.post ? { x: m.post[0], y: m.post[1], post: true } : null) : null;
    if (goal) {
      t = null;
      const gd = distOf(goal.x, goal.y, m.x, m.y);
      if (gd > 0.7) { vx = dxOf(goal.x, m.x) / gd; vy = (goal.y - m.y) / gd; m.dir = [vx, vy]; m.calm = 0; }
      else { m.dir = [0, 0]; if (goal.post && (m.calm = (m.calm || 0) + dt) > RESLEEP) { m.sleep = true; m.calm = 0; } return; }
    }
    else if (t && td > 0.01) { vx = dxOf(t.x, m.x) / td; vy = (t.y - m.y) / td; m.dir = [vx, vy]; }
    else if ((m.wander -= dt) <= 0) { m.wander = 1 + Math.random() * 2; const a = Math.random() * 6.28; m.dir = Math.random() < 0.4 ? [0, 0] : [Math.cos(a) * 0.4, Math.sin(a) * 0.4]; }
    if (!vx && !vy) [vx, vy] = m.dir;
    if (t && td < ARM) vx = vy = 0;   // (an arm's length is near enough: from there it bites, it does not walk into them)
    if (m.hurt > 0.25 && m.from) { const dx = dxOf(m.x, m.from[0]), dy = m.y - m.from[1], d = Math.hypot(dx, dy) || 1; vx = dx / d * 2.5; vy = dy / d * 2.5; }   // (push on taking a blow)
    const sp = def.speed * dt, p = { x: m.x + vx * sp, y: m.y + vy * sp };
    collide(p, this.world.collidersNear(p.x, p.y), 0.25);
    // (the one outside does not enter the village: it stays at the boundary or goes along it)
    if (outside && inBounds(wrapX(p.x), p.y)) { if (!inBounds(wrapX(p.x), m.y)) p.y = m.y; else if (!inBounds(m.x, p.y)) p.x = m.x; else { p.x = m.x; p.y = m.y; } }
    if (!this.world.water(p.x, p.y)) { m.x = wrapX(p.x); m.y = p.y; }
    m.step += dt * 5;
    if (t && td < BITE && m.cool <= 0) {
      m.cool = 1.5;
      const dmg = Math.max(0.5, def.dmg * diff.dmg * 1.5);
      if (t.me) { if (g.combat.invuln <= 0) g.combat.hit(dmg, m); }
      else g.live.order(t.conn, { t: 'hurt', dmg, x: r2(m.x), y: r2(m.y), k: m.type });
    }
  }
  // (guards) Wakes one up; and the lures sounding now: thrown rattles on the ground, for LURE_S from when this game saw them land
  wake(m) { if (m?.sleep) { m.sleep = false; m.calm = 0; } }
  lures() {
    const g = this.game, now = g.time, out = [];
    for (const d of g.gather?.drops || []) {
      if (d.id !== 'rattle' || !d.extra?.lure || d.scene !== this.world || d.z > 0.05) continue;
      if (d.lureT === undefined) d.lureT = d.extra.lure > madridMs() - 6e4 ? now : -1e9;   // (an old one, from before: silent)
      if (now - d.lureT < LURE_S) out.push(d);
    }
    return out;
  }
  lureFor(m) {
    if (this.lureAt !== this.game.time) { this.lureAt = this.game.time; this.lureList = this.lures(); }
    let best = null, bd = LURE_PULL;
    for (const d of this.lureList) { const k = distOf(d.x, d.y, m.x, m.y); if (k < bd) { bd = k; best = d; } }
    return best;
  }
  remove(m, sun = false) {
    const i = this.list.indexOf(m);
    if (i >= 0) this.list.splice(i, 1);
    if (sun) { m.burnt = true; this.game.gather.chips(m.x, m.y, 'stone', 6); }   // (it falls: three/monsters3d.js)
  }
  // (guest) Where whoever runs the world has them: [[id, type, x, y, hurt]]
  netList(arr) {
    const old = new Map(this.list.map(m => [m.id, m]));
    this.list = arr.map(a => (a[1] === 'limo' ? [a[0], 'zombie', ...a.slice(2)] : a)).filter(([, type]) => MONSTERS[type]).map(([id, type, x, y, hurt, sleep]) => {   // (a creature from a newer version, which this game does not know, is not seen)
      const m = old.get(id) || new Mob(type, x, y, id);
      old.delete(id);
      m.netTo = [x, y]; m.sleep = sleep === 1;
      if (hurt && m.hurt <= 0) m.hurt = 0.4;
      return m;
    });
    // (one gone while hurt: killed, by someone else; its fall heard here, monstersounds.js)
    if (old.size && this.game.monsterSounds) for (const m of old.values()) if (m.hurt > 0) this.game.monsterSounds.died(m);
  }
  follow(dt) {
    const k = 1 - Math.exp(-dt * 10);
    for (const m of this.list) {
      m.hurt = Math.max(0, m.hurt - dt);
      if (!m.netTo) continue;
      const dx = dxOf(m.netTo[0], m.x) * k, dy = (m.netTo[1] - m.y) * k;
      if (Math.abs(dx) + Math.abs(dy) > 1e-3) { m.dir = [dx, dy]; m.step += dt * 5; }
      m.x = wrapX(m.x + dx); m.y += dy;
    }
  }

  // ---------- hitting them ----------
  // A blow to an outside monster (your game deals it): if you run the world, you deal it; if not, you ask whoever
  // runs it, who says whether you have killed it. Returns whether it is already dead
  strike(m, dmg, far = false) {
    const g = this.game, p = g.player;
    m.hurt = 0.4;
    if (g.live.guest) { g.live.net?.send({ t: 'hitm', id: m.id, dmg, x: r2(p.x), y: r2(p.y), far: far ? 1 : 0 }, g.live.hostConn); return false; }
    return this.damage(m, dmg, [p.x, p.y], null);
  }
  // (whoever runs the world) A blow from from; by: the connection of whoever dealt it (null: you)
  damage(m, dmg, from, by) {
    m.hp -= dmg; m.hurt = 0.4; m.from = from; this.wake(m);
    if (m.hp > 0) return false;
    this.remove(m);
    if (m.guard) this.game.missions?.guardDown?.(m);
    if (by === null) this.game.combat.reward(m);
    else { this.game.monsterSounds?.died(m); this.game.live.net?.send({ t: 'mobdead', id: m.id, x: r2(m.x), y: r2(m.y), type: m.type }, by); }   // (a peer's kill: its fall heard here too, monstersounds.js)
    return true;
  }
  hitBy(conn, peer, msg) {
    const m = this.list.find(m => m.id === msg.id);
    if (!m || !Number.isFinite(msg.dmg)) return;
    // (from close by: like what is touched in the world)
    if (peer.at && distOf(peer.at[0], peer.at[1], m.x, m.y) > (msg.far ? 60 : 4)) return;   // (with an arrow, from further away)
    this.damage(m, Math.min(10, Math.max(0, msg.dmg)), [msg.x, msg.y], conn);
  }
  // (guest) You have killed one: what it drops, for you
  killed(msg) {
    const m = this.list.find(m => m.id === msg.id) || new Mob(msg.type, msg.x, msg.y, msg.id);
    this.remove(m);
    if (MONSTERS[m.type]) this.game.combat.reward(m);
  }
  // /summon and /kill @e (whoever runs the world does them)
  summon(type, x, y) { const m = new Mob(type === 'limo' ? 'zombie' : type, wrapX(x), y, ++this.n); this.list.push(m); return m; }
  clearNear(x, y, r) { const before = this.list.length; this.list = this.list.filter(m => distOf(m.x, m.y, x, y) >= r); return before - this.list.length; }
  entities(scene) { return scene === this.world && this.list.length ? this.list : null; }
}
