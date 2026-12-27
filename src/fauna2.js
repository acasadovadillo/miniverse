// Small animals seen about the world (ROADMAP phase 5: a light base for animals that fly and hop, and its first two): wild
// rabbits in the fields and at the edges of the woods, and seagulls on the coast. One table (SMALL) says, for each kind,
// where and when it lives, how many, how far it lets you come and how it moves: 'hop' (on the ground, in short hops; it
// runs off in long ones) or 'fly' (a flock that circles over the shore, glides, lands on the sand and takes off when
// scared). They are light: plain records moved here, drawn with a few instanced meshes in three/fauna3d.js, only near you.
// A rabbit can be hunted with the bow (archery.js targets, shot): meat and a hide; a gull cannot, nor is it a target.
// Like the birds that come to the garden (visitors.js) they are each game's own: they are not world state, nor saved. The
// rabbits and the gulls are also seen by the other players near (faunashare.js); the rest, only by their own. Both flee from a
// dog as well as from people, and a player's dog runs after them a little (ranch.js chase). ?fauna2=0 (opciones.js): none of this, the game as before.
import { settled } from './world/settled.js';
import { B } from './world/biomes.js';
import { inBounds } from './world/village.js';
import { wrapX, dxOf, distOf, WATER_Y } from './world/planet.js';
import { CHUNK } from './world/gen.js';
import { Audio } from './audio.js';
import { Profile } from './accounts.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';
import { AVES2, MOVES2 } from './aves2.js';   // (eagles and parrots: their table and their 'soar' and 'perch' modes)
import { REPTILES, Crawl } from './reptiles.js';
import { FaunaShare } from './faunashare.js';
import { SMALL3, MOVES4 } from './small3.js';   // (squirrels, mallards and storks: their table and their 'scurry' and 'party' modes)
import { SEALIFE, MOVES3 } from './sealife.js';   // (fish, dolphins and monkeys: their table and their 'swim' and 'climb' modes)
import { waterY } from './world/rivers.js';

// mode: how it moves; biomes: where it is found; hours: when (local); max: the most near one player; group: how many come
// together; near: how far from the player they appear (m); gone: past this from everybody they go; fear: how near a
// standing walker may come (creep: a crouching one); r: its size for the walls
export const SMALL = {
  rabbit: { mode: 'hop', biomes: [B.MEADOW, B.FOREST, B.PINES], edge: [B.FOREST, B.PINES], hours: [5, 22], max: 5, group: [1, 2], near: [16, 38], gone: 60,
    fear: 9, creep: 3.5, hop: 1.1, run: 6.5, r: 0.18, hp: 2, game: true, drops: [['carne_conejo', 1, 2], ['piel', 1, 1]] },
  gull: { mode: 'fly', biomes: [B.BEACH], hours: [6, 21], max: 2, group: [3, 6], near: [18, 45], gone: 110,
    fear: 7, creep: 4, walk: 0.45, fly: 7.5, alt: [6, 15], ring: [7, 16], r: 0.2, cry: [7, 20], cryR: 45 },
};
if (!apagada('aves2')) Object.assign(SMALL, AVES2);   // (?aves2=0: no eagles nor parrots, as before)
// Crabs, snakes and scorpions (src/reptiles.js: mode 'crawl'); ?reptiles=0: none
const REPT = !apagada('reptiles');
if (REPT) Object.assign(SMALL, REPTILES);
// Fish, dolphins and monkeys (src/sealife.js: modes 'swim' and 'climb', run as aves2's through MOVES2); ?marina=0: none
if (!apagada('marina')) { Object.assign(SMALL, SEALIFE); Object.assign(MOVES2, MOVES3); }
// Squirrels, mallards and storks (src/small3.js); the hedgehogs are in REPTILES. ?small3=0: none
if (!apagada('small3')) { Object.assign(SMALL, SMALL3); Object.assign(MOVES2, MOVES4); }
const EVERY = 3;   // (s between two tries at bringing some)
const HOP = { wait: [1.5, 6], far: [1.2, 4], h: 0.11, runH: 0.2, runFor: [2, 3.5], clear: 2.2 };   // (a rabbit's hops)
const GULL = { flyFor: [25, 60], sitFor: [10, 30], spook: 25, up: 3.2, landR: 4, stroll: [3, 9], rockP: 0.4, rockR: 10, shore: [2.5, 5] };   // (a flock's rhythm; rockP: the share of landings on a rock by the water within rockR of the beach, shore: how near the water it must be (m))
const PERCH = { rock: 1, boulder: 1 };   // (what a gull stands on besides the sand: its top, the collider's col.top)
// Besides the rocks, a gull perches over the water, on a jetty or a bridge within r of the beach or on a moored boat's thwart
// (z over its waterline, back: m aft of its middle), p: how often it looks for one; look: s between two looks at whether it is still there
const PIER = { p: 0.45, r: 14, tries: 30, boatR: 25, z: 0.355, back: 0.1, look: 0.3 };
const DOG = { rabbit: 10, gull: 9, land: 14, quarry: 9 };   // m: how near a dog scares each (half, heeling), keeps a flock up, and sees one to run after
const within = ([a, b]) => a + Math.random() * (b - a);
const NONE = [];
const RABBIT_BOX = [0.18, 0.32];

export class Fauna2 {
  constructor(game) { this.game = game; this.list = []; this.flocks = []; this.spawnT = EVERY; this.n = 0; this.who = []; this.nd = Infinity; this.dogs = []; this.dd = Infinity; this.seen = []; this.share = new FaunaShare(this); }
  get world() { return this.game.world; }
  reset() { this.list.length = this.flocks.length = 0; this.spawnT = EVERY; }

  update(dt) {
    const g = this.game, p = g.player;
    if (!p || Profile.server || !this.world) return;
    if (g.scene !== this.world) { if (this.list.length) this.reset(); this.share.update(dt, p); return; }
    const who = this.walkers();
    this.dogsAbout();
    if ((this.spawnT -= dt) <= 0) { this.spawnT = EVERY; this.spawn(p); }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const a = this.list[i];
      if (this.far(a.x, a.y, SMALL[a.kind].gone, who)) { this.drop(i); continue; }
      const X = MOVES2[a.mode];   // (aves2.js)
      if (X) { X.step(this, a, dt, who, p); continue; }
      if (a.mode === 'crawl') { if (this.crawler.step(a, dt, who, p)) this.drop(i); continue; }   // (src/reptiles.js)
      if (a.mode === 'hop') this.hop(a, dt, who); else this.fly(a, dt, who, p);
    }
    for (let i = this.flocks.length - 1; i >= 0; i--) {
      const f = this.flocks[i];
      if (!f.n) { this.flocks.splice(i, 1); continue; }
      f.a += dt * 0.02; f.cx = wrapX(f.lx + Math.cos(f.a) * 8); f.cy = f.ly + Math.sin(f.a) * 8;   // (the circle drifts along the shore)
    }
    this.share.update(dt, p);
  }
  get headless() { return !!Profile.server; }
  // Every one to draw or to aim at: this game's and, playing together, the others' (reused, no allocation)
  all() {
    if (!this.share.n) return this.list;
    const out = this.seen; out.length = 0;
    for (const a of this.list) out.push(a);
    this.share.into(out);
    return out;
  }
  // Another player's one, seen here (faunashare.js): ghost, the connection of whose it is
  ghost(kind, id, ghost, x, y, z, yaw) {
    const K = SMALL[kind];
    return { id, small: true, ghost, kind, mode: K.mode, x, y, z, yaw, pitch: 0, st: 'sit', hp: K.hp || 0, ph: 0, wing: Math.random() * 6, glide: 0, cry: K.cry ? within(K.cry) : 0, scared: 0, overW: false };
  }
  // The dogs up and about (everybody's, and the strays). Reused, no allocation
  dogsAbout() {
    const out = this.dogs; out.length = 0;
    for (const a of this.game.ranch?.animals || NONE) if (a.type === 'perro' && !a.inside && !a.sleep) out.push(a);
  }
  // The nearest dog that scares something at a (r: how near it may come; heeling or pointing, half), or null; this.dd: how far
  dogNear(a, r) {
    let best = null; this.dd = Infinity;
    for (const q of this.dogs) { const d = distOf(q.x, q.y, a.x, a.y); if (d < (q.dogK ? r / 2 : r) && d < this.dd) { this.dd = d; best = q; } }
    return best;
  }
  // (ranch.js chase) Something a dog at (x, y) would run after: a rabbit, or a gull standing on the sand; or null
  quarry(x, y) {
    let best = this.quarryIn(this.list, x, y, null);
    for (const P of this.share.peers.values()) if (this.share.fresh(P)) best = this.quarryIn(P.list, x, y, best);
    return best;
  }
  quarryIn(list, x, y, best) {
    for (const a of list) {
      if (!(a.kind === 'rabbit' || (a.kind === 'gull' && a.z < 0.1 && !a.overW))) continue;
      const d = distOf(a.x, a.y, x, y);
      if (d < DOG.quarry && (!best || d < distOf(best.x, best.y, x, y))) best = a;
    }
    return best;
  }
  // Is it still worth running after? (there, and not up in the air)
  chased(a) { return a.z < 2.5 && (a.ghost !== undefined ? this.share.has(a) : this.list.includes(a)); }
  // Who scares them: the players on foot or riding (not a spectator). Reused, no allocation
  walkers() {
    const out = this.who; out.length = 0;
    for (const q of this.game.mobs?.players?.() || NONE) if (q.gm !== 'spectator') out.push(q);
    return out;
  }
  far(x, y, r, who) { for (const q of who) if (distOf(q.x, q.y, x, y) < r) return false; return true; }
  nearest(a, who) {
    let best = null, bd = Infinity;
    for (const q of who) { const d = distOf(q.x, q.y, a.x, a.y); if (d < bd) { bd = d; best = q; } }
    this.nd = bd;
    return best;
  }
  drop(i) { const a = this.list[i]; if (a.flock) a.flock.n--; this.list.splice(i, 1); }
  count(kind) { let n = 0; for (const a of this.list) if (a.kind === kind) n++; return n; }
  // A place a hopping one may be: dry land, out of the village and of anything built or solid
  free(x, y, r) {
    const w = this.world;
    return !settled(x, y) && !w.water(x, y) && !w.blocked?.(x, y) && !this.game.wildlife?.built?.(x, y, r);
  }

  // ---------- bringing them ----------
  spawn(p) {
    const h = this.game.days?.localHour ?? 12, info = this.game.days?.info || {};
    const ang = Math.random() * Math.PI * 2;
    for (const kind in SMALL) {
      const K = SMALL[kind];
      if (h < K.hours[0] || h >= K.hours[1]) continue;
      if (MOVES2[K.mode]) { const r = within(K.near); MOVES2[K.mode].spawn(this, kind, K, wrapX(p.x + Math.cos(ang) * r), p.y + Math.sin(ang) * r); continue; }   // (aves2.js)
      if (K.mode === 'fly' ? this.flocks.length + Math.ceil(this.share.count(kind, p.x, p.y, K.gone) / K.group[1]) >= K.max || info.snow : this.count(kind) + this.share.count(kind, p.x, p.y, K.gone) >= K.max) continue;
      const r = within(K.near), x = wrapX(p.x + Math.cos(ang) * r), y = p.y + Math.sin(ang) * r;
      if (K.mode === 'crawl') this.crawler.spawn(kind, K, x, y);   // (src/reptiles.js)
      else if (K.mode === 'fly') this.flockAt(kind, K, x, y); else this.burrow(kind, K, x, y);
    }
  }
  // Rabbits: in a meadow, or in a wood only near its edge (a meadow within a few metres)
  burrow(kind, K, x, y) {
    const gen = this.world.gen, b = gen.biomeAt(x, y);
    if (!K.biomes.includes(b) || !this.free(x, y, K.r + 0.3)) return;
    if (K.edge.includes(b)) { let edge = false; for (let i = 0; i < 6 && !edge; i++) { const a = i * Math.PI / 3; edge = gen.biomeAt(wrapX(x + Math.cos(a) * 8), y + Math.sin(a) * 8) === B.MEADOW; } if (!edge) return; }
    const n = Math.round(within(K.group));
    for (let i = 0; i < n; i++) {
      const ax = wrapX(x + (Math.random() - 0.5) * 3), ay = y + (Math.random() - 0.5) * 3;
      if (this.free(ax, ay, K.r)) this.list.push({ id: ++this.n, small: true, kind, mode: K.mode, x: ax, y: ay, z: 0, yaw: Math.random() * 6.28, st: 'sit', wait: within(HOP.wait), tx: ax, ty: ay, ph: 0, hp: K.hp, run: 0 });
    }
  }
  // Gulls: a flock over a beach (the spot they land on), circling it
  flockAt(kind, K, x, y) {
    const gen = this.world.gen;
    let lx = null, ly = 0;
    for (let i = 0; i < 9 && lx === null; i++) {
      const a = i * 0.7, d = i ? 10 : 0, sx = wrapX(x + Math.cos(a) * d), sy = y + Math.sin(a) * d;
      if (gen.biomeAt(sx, sy) === B.BEACH && !this.world.water(sx, sy) && !inBounds(sx, sy)) { lx = sx; ly = sy; }
    }
    if (lx === null) return;
    const f = { lx, ly, cx: lx, cy: ly, a: Math.random() * 6.28, n: 0 }, n = Math.round(within(K.group));
    this.flocks.push(f);
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * 6.28, R = within(K.ring);
      f.n++;
      this.list.push({ id: ++this.n, small: true, kind, mode: K.mode, flock: f, x: wrapX(lx + Math.cos(ang) * R), y: ly + Math.sin(ang) * R, z: within(K.alt), yaw: 0, pitch: 0,
        st: 'fly', ang, R, dir: Math.random() < 0.5 ? 1 : -1, alt: within(K.alt), t: within(GULL.flyFor), wing: Math.random() * 6, glide: 0, flapT: 0, tx: lx, ty: ly, cry: within(K.cry), scared: 0 });
    }
  }

  // ---------- on the ground, hopping ----------
  hop(a, dt, who) {
    const K = SMALL[a.kind];
    let q = this.nearest(a, who), d = this.nd, near = q ? (q.crouch ? K.creep : K.fear) : 0;
    const h = this.dogNear(a, DOG.rabbit);
    if (h && (d >= near || this.dd < d)) { q = h; d = this.dd; near = Infinity; }   // (a dog, nearer than anybody who scares it)
    if (q && a.st !== 'run' && d < near) this.flee(a, q);
    if (a.st === 'sit') {
      a.z = 0;
      if ((a.wait -= dt) > 0) return;
      const ang = Math.random() * 6.28, r = within(HOP.far), x = wrapX(a.x + Math.cos(ang) * r), y = a.y + Math.sin(ang) * r;
      if (!this.free(x, y, K.r)) { a.wait = 1; return; }
      a.st = 'hop'; a.tx = x; a.ty = y; a.ph = 0;
    }
    const run = a.st === 'run', sp = run ? K.run : K.hop, dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy);
    a.ph += dt * (run ? 7 : 4.5);
    a.z = Math.abs(Math.sin(a.ph * Math.PI)) * (run ? HOP.runH : HOP.h);
    if (run && (a.run -= dt) <= 0 && (!q || d > K.fear * HOP.clear)) { a.st = 'sit'; a.wait = within(HOP.wait) + 2; return; }
    if (l < 0.15) { if (run) this.flee(a, q); else { a.st = 'sit'; a.wait = within(HOP.wait); } return; }
    const k = Math.min(1, sp * dt / l), nx = wrapX(a.x + dx * k), ny = a.y + dy * k;
    a.yaw = Math.atan2(dx, dy);
    const tile = Math.floor(nx) !== Math.floor(a.x) || Math.floor(ny) !== Math.floor(a.y);   // (looked at only on entering a new tile)
    if (tile && !this.free(nx, ny, K.r)) { if (run) this.flee(a, q, 1); else { a.st = 'sit'; a.wait = within(HOP.wait); } return; }
    a.x = nx; a.y = ny;
  }
  // Off, away from q (turn: a quarter more each time it meets something in the way), in long hops
  flee(a, q, turn = 0) {
    const ax = q ? dxOf(a.x, q.x) : Math.cos(a.yaw), ay = q ? a.y - q.y : Math.sin(a.yaw);
    let ang = Math.atan2(ay, ax) + (Math.random() - 0.5) * 0.8 + (turn ? (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2 : 0);
    for (let i = 0; i < 4; i++, ang += Math.PI / 2) {
      const x = wrapX(a.x + Math.cos(ang) * 5), y = a.y + Math.sin(ang) * 5;
      if (this.free(x, y, SMALL[a.kind].r)) { a.tx = x; a.ty = y; break; }
    }
    if (a.st !== 'run') { a.run = within(HOP.runFor); a.ph = 0; }
    a.st = 'run';
  }

  // ---------- in the air, a flock ----------
  fly(a, dt, who, p) {
    const K = SMALL[a.kind], f = a.flock, q = this.nearest(a, who), d = this.nd, g = this.game;
    a.wing += dt * 9;
    this.cries(a, dt, p);
    if (a.scared > 0) a.scared -= dt;
    if (a.overW && a.st !== 'fly' && a.st !== 'up' && (a.look -= dt) <= 0) { a.look = PIER.look; if (!this.holds(a)) { this.takeOff(a, true); return; } }   // (the boat left, or the boards were taken up)
    if (a.st === 'sit') {
      if (q && d < (q.crouch ? K.creep : K.fear) || this.dogNear(a, DOG.gull)) { this.takeOff(a, true); return; }
      if ((a.t -= dt) <= 0) { this.takeOff(a, false); return; }
      if (a.perch) { a.z = a.perch; a.pitch = 0; if ((a.wait -= dt) <= 0) { a.wait = within(GULL.stroll); a.yaw += (Math.random() - 0.5) * 2; } return; }   // (on a rock: it only turns about)
      if ((a.wait -= dt) <= 0) {   // (a few steps along the sand)
        a.wait = within(GULL.stroll);
        const ang = Math.random() * 6.28, x = wrapX(a.x + Math.cos(ang) * 1.2), y = a.y + Math.sin(ang) * 1.2;
        if (this.world.gen.biomeAt(x, y) === B.BEACH && this.free(x, y, K.r)) { a.tx = x; a.ty = y; }
      }
      const dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy);
      if (l > 0.05) { const k = Math.min(1, K.walk * dt / l); a.x = wrapX(a.x + dx * k); a.y += dy * k; a.yaw = Math.atan2(dx, dy); }
      a.z = 0; a.pitch = 0;
      return;
    }
    if (a.st === 'down') {
      const dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy);
      if (q && d < K.fear * 1.5 || this.dogNear(a, DOG.gull)) { this.takeOff(a, true); return; }
      if (l < 0.3 && a.z > (a.perch || 0) + 0.06) { a.z = Math.max(a.perch || 0, a.z - 2 * dt); a.glide = 0; a.pitch = 0.2; return; }   // (over its spot and still high: beating, straight down)
      if (l < 0.3) { a.st = 'sit'; a.z = a.perch || 0; a.t = within(GULL.sitFor); a.wait = within(GULL.stroll); a.tx = a.x; a.ty = a.y; return; }
      const sp = Math.max(1.2, Math.min(K.fly * 0.6, l * 0.8)), k = Math.min(1, sp * dt / l);
      a.x = wrapX(a.x + dx * k); a.y += dy * k; a.z = Math.max(a.perch || 0, a.z - Math.max(0.4, a.z / Math.max(0.5, l / sp)) * dt);
      a.yaw = Math.atan2(dx, dy); a.pitch = -0.15; a.glide = 1;
      return;
    }
    // (flying round the flock's circle: the point ahead on it pulls it, so leaving the ground or a scare joins it smoothly)
    a.ang += a.dir * K.fly / a.R * dt;
    const cx = wrapX(f.cx + Math.cos(a.ang) * a.R), cy = f.cy + Math.sin(a.ang) * a.R, dx = dxOf(cx, a.x), dy = cy - a.y, l = Math.hypot(dx, dy) || 1e-6;
    const sp = Math.min(K.fly * 1.5, K.fly + l * 0.4), k = Math.min(1, sp * dt / l);
    a.x = wrapX(a.x + dx * k); a.y += dy * k;
    const climb = (a.alt - a.z) * (a.st === 'up' ? 1.4 : 0.5);
    a.z += Math.max(-1.5, Math.min(GULL.up, climb)) * dt;
    a.yaw = Math.atan2(dx, dy); a.pitch = Math.max(-0.3, Math.min(0.5, climb * 0.15));
    // (beats in bursts, then holds its wings out and glides)
    if ((a.flapT -= dt) <= 0) {
      a.glide = a.st === 'up' || a.glide ? 0 : 1;   // (climbing, it always beats)
      a.flapT = a.glide ? within([2, 5]) : within([0.8, 1.8]);
    }
    if (a.st === 'up' && a.z > a.alt * 0.8) { a.st = 'fly'; if (a.overW) { a.overW = false; a.boat = null; a.z = Math.max(0.1, a.z - this.rise(a.x, a.y)); } }
    if (a.st === 'fly' && (a.t -= dt) <= 0) {
      a.t = within(GULL.flyFor);
      if (a.scared > 0 || g.days?.info?.rain) return;   // (scared, or in the rain, it stays up a while longer)
      if (!this.far(f.lx, f.ly, K.fear * 2, who)) return;
      for (const q of this.dogs) if (distOf(q.x, q.y, f.lx, f.ly) < DOG.land) return;
      a.perch = 0;
      if (Math.random() < PIER.p && this.overWater(a, f.lx, f.ly)) { a.st = 'down'; a.z += this.rise(a.x, a.y); a.overW = true; a.look = PIER.look; return; }
      if (Math.random() < GULL.rockP) { const o = this.perchNear(f.lx, f.ly); if (o) { a.st = 'down'; a.tx = o.x; a.ty = o.y; a.perch = o.col.top; return; } }
      for (let i = 0; i < 4; i++) {
        const x = wrapX(f.lx + (Math.random() - 0.5) * 2 * GULL.landR), y = f.ly + (Math.random() - 0.5) * 2 * GULL.landR;
        if (this.world.gen.biomeAt(x, y) === B.BEACH && this.free(x, y, K.r)) { a.st = 'down'; a.tx = x; a.ty = y; return; }
      }
    }
  }
  // A rock or boulder within GULL.rockR of (x, y) with the water near it and no gull on it (one of them, at random), or null
  perchNear(x, y) {
    const w = this.world;
    let best = null, n = 0;
    for (const o of w.harvestablesNear(x, y)) {
      if (!PERCH[o.kind] || !o.col?.top || Math.abs(dxOf(o.x, x)) > GULL.rockR || Math.abs(o.y - y) > GULL.rockR || inBounds(o.x, o.y)) continue;
      let wet = false;
      for (let i = 0; i < 8 && !wet; i++) { const a = i * Math.PI / 4, r = GULL.shore[i & 1]; wet = w.water(wrapX(o.x + Math.cos(a) * r), o.y + Math.sin(a) * r); }
      if (!wet) continue;
      let taken = false;
      for (const b of this.list) if (b.perch && b.kind === 'gull' && Math.abs(dxOf(b.tx, o.x)) < 0.5 && Math.abs(b.ty - o.y) < 0.5) { taken = true; break; }
      if (!taken && Math.random() * ++n < 1) best = o;
    }
    return best;
  }
  // How far what is under (x, y) stands over the water (a gull over it is as high over the water as a.z says: a.overW)
  rise(x, y) { return Math.max(0, this.world.surfaceAt(x, y) - waterY(x, y)); }
  // Sets where a gull goes to perch over the water near (x, y), a moored boat or a jetty (a.tx, a.ty, a.perch, over the water;
  // a.boat: which, or null); false if there is none, or only with people by it. Rare: when it comes down
  overWater(a, x, y) {
    const w = this.world, K = SMALL[a.kind];
    let n = 0;
    for (const b of w.boatsNear?.(x, y, PIER.boatR) || NONE) {
      const bx = wrapX(b.x - Math.sin(b.yaw) * PIER.back), by = b.y - Math.cos(b.yaw) * PIER.back;
      if (this.perched(bx, by) || !this.far(bx, by, K.fear * 1.5, this.who) || Math.random() * ++n >= 1) continue;
      a.tx = bx; a.ty = by; a.perch = PIER.z; a.boat = b.id; a.bcx = Math.floor(b.x / CHUNK); a.bcy = Math.floor(b.y / CHUNK);
    }
    if (n && Math.random() < 0.6) return true;
    for (let i = 0; i < PIER.tries; i++) {
      const r = Math.sqrt(Math.random()) * PIER.r, ang = Math.random() * 6.28, px = wrapX(x + Math.cos(ang) * r), py = y + Math.sin(ang) * r;
      if (!w.water(px, py)) continue;
      const L = w.levelAt(px, py);
      if (L === null || L <= waterY(px, py) || w.roofAt(Math.floor(px), Math.floor(py)) || this.perched(px, py) || !this.far(px, py, K.fear * 1.5, this.who) || this.post(px, py)) continue;
      a.tx = px; a.ty = py; a.perch = L - waterY(px, py); a.boat = null;
      return true;
    }
    return n > 0;
  }
  // Does another gull stand, or is it coming down, there?
  perched(x, y) { for (const b of this.list) if (b.perch && b.kind === 'gull' && Math.abs(dxOf(b.tx, x)) < 0.5 && Math.abs(b.ty - y) < 0.5) return true; return false; }
  // A mooring post, a lamp or a barrel there?
  post(x, y) {
    for (const c of this.world.collidersNear(x, y)) {
      if (c.deck !== undefined || c.pond || c.dig) continue;
      if (c.r !== undefined ? Math.hypot(dxOf(c.x, x), c.y - y) < c.r + 0.15 : c.x0 !== undefined && x > c.x0 - 0.15 && x < c.x1 + 0.15 && y > c.y0 - 0.15 && y < c.y1 + 0.15) return true;
    }
    return false;
  }
  // Is what it perches on over the water still there? (a boat somebody boards is no longer moored: scenes.js unmoorBoat)
  holds(a) {
    if (a.boat) return !!this.world.delta(a.bcx, a.bcy)?.boats?.[a.boat];
    const L = this.world.levelAt(a.tx, a.ty);
    return L !== null && Math.abs(L - waterY(a.tx, a.ty) - a.perch) < 0.3;
  }
  takeOff(a, scared) {
    a.perch = 0;
    a.st = 'up'; a.alt = within(SMALL[a.kind].alt); a.t = within(GULL.flyFor); a.glide = 0; a.flapT = 2;
    if (scared) { a.scared = GULL.spook; a.cry = Math.min(a.cry, Math.random() * 0.6); }
  }
  // (every few seconds, its own clock)
  cries(a, dt, p) { const K = SMALL[a.kind]; if ((a.cry -= dt) <= 0) { a.cry = within(K.cry); this.call(a, p, K); } }
  // Its cry, heard near enough (the panning as the wild ones': wildlife.js panOf)
  call(a, p, K) {
    if (!p) return;
    const d = distOf(p.x, p.y, a.x, a.y);
    if (d > K.cryR) return;
    const g = this.game, inside = !!(g.indoors || p.inside || g.underRoof);
    const k = 0.5 * Math.pow(1 - d / K.cryR, 1.3) * (inside ? 0.35 : 1), pan = g.wildlife?.panOf ? g.wildlife.panOf(p, a.x, a.y) : 0;
    Audio.animal?.('gull', pan, k, a.scared > GULL.spook - 3);
  }

  // ---------- the bow ----------
  // What an arrow may hit (archery.js targets): the rabbits (game), never a gull
  targets() { return this.all(); }
  huntable(a) { return !!a?.small && !!SMALL[a.kind]?.game && a.hp > 0; }
  // What an arrow hits of it: [half its width, its height] (m); a rabbit's unless its kind says (src/reptiles.js)
  boxOf(a) { return SMALL[a.kind]?.box || RABBIT_BOX; }
  // An arrow hit it (archery.js strike): it runs, or it falls and leaves its meat and its hide
  shot(a, dmg) {
    const K = SMALL[a.kind], g = this.game;
    if (a.ghost !== undefined) {   // (another player's: this game's from now on, faunashare.js)
      if (!K.game || !this.share.take(a)) return;
      a = { id: ++this.n, small: true, kind: a.kind, mode: a.mode, x: a.x, y: a.y, z: 0, yaw: a.yaw, st: 'sit', wait: 1, tx: a.x, ty: a.y, ph: 0, hp: a.hp, run: 0 };
      this.list.push(a);
    }
    const i = this.list.indexOf(a);
    if (!K.game || i < 0) return;
    a.hp -= Math.max(1, dmg || 1);
    if (a.hp > 0) { if (a.mode === 'crawl') this.crawler.hit(a, g.player, K); else if (MOVES2[a.mode]) MOVES2[a.mode].scare?.(this, a, g.player); else this.flee(a, g.player); return; }
    this.drop(i);
    // (an ibex leaves a wild goat's carcass, as the big game: carry.js; without the weight, its meat and hide as before)
    if (!K.carcass || !g.carry?.hunted?.(K.carcass, a.x, a.y)) g.gather?.spawnDrops({ x: a.x, y: a.y }, { drops: K.drops });
    if (a.sea) g.gather?.splash?.(a.x, a.y, 10, 1.2); else g.gather?.chips(a.x, a.y, 'dirt', 10);   // (a seal swimming: reptiles.js)
    g.gather?.float(t(K.taken || 'fauna2.rabbit.taken'), '#e8d8b0');
    g.skills?.gain('combate', 1);
    g.stats?.add('cazados', 1);
    g.licences?.did('hunting');
    g.onSave?.();
  }
  // (for the console and F3) how many of each are about
  summary() { const o = {}; for (const a of this.list) o[a.kind] = (o[a.kind] || 0) + 1; return o; }
  // (for the console) bring some now, round the player: kind 'rabbit' or 'gull' (gulls only where there is a beach), 'eagle' or 'parrot' (in a tree near),
  // 'heron' (in shallows of a pool, lake or river within 35 m), 'vulture' (a kettle over you),
  // 'fish' or 'dolphin' (in the water near / the open sea), 'monkey' (in a tree near); 'frog' (swamp, by water), 'seal' (ice or snow,
  // by water), 'arctic_fox' (ice or snow), 'ibex' (rocky mountain), 'hedgehog' (meadow or wood): only where they live, src/reptiles.js;
  // 'squirrel' (by a tree near), 'duck' (on a lake or a river near), 'stork' (a meadow): src/small3.js
  bring(kind = 'rabbit') {
    const p = this.game.player, K = SMALL[kind];
    if (!p || !K) return 0;
    const before = this.list.length;
    if (MOVES2[K.mode]) { MOVES2[K.mode].spawn(this, kind, K, p.x, p.y, true); return this.list.length - before; }   // (an eagle over you, parrots in a tree near: aves2.js)
    for (let i = 0; i < 40 && this.list.length === before; i++) {
      const ang = Math.random() * 6.28, r = K.mode === 'fly' ? Math.random() * 60 : within([8, 16]), x = wrapX(p.x + Math.cos(ang) * r), y = p.y + Math.sin(ang) * r;
      if (K.mode === 'crawl') this.crawler.spawn(kind, K, x, y, true);
      else if (K.mode === 'fly') this.flockAt(kind, K, x, y); else this.burrow(kind, K, x, y);
    }
    return this.list.length - before;
  }
  // ---------- crabs, snakes and scorpions (src/reptiles.js) ----------
  get crawler() { return this._crawl ||= new Crawl(this); }
  // E on a crab within reach: catch it by hand (without a mouse, the nearest; with one, the one aimed at)
  interact(p, sc) { return REPT ? this.crawler.interact(p, sc) : null; }
  aimables(p, sc, box) { return REPT ? this.crawler.aimables(p, sc, box) : null; }
}
