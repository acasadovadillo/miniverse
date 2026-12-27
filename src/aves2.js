// Two more small kinds for the shared base of src/fauna2.js (ROADMAP phase 5 «10 animals»): golden eagles and parrots.
// - Eagles, over mountains and high pine woods: one soars in wide slow circles far up, banking into the turn, its wings
//   held out and only now and then a few deep beats; it climbs and sinks with the thermals and gives a thin yelping call.
//   Now and then it stoops on a rabbit in the open (fauna2's own, never near people) or, over water, on a fish: wings
//   swept back, down at speed, a grab, and up again; with a rabbit it carries it off and goes. Never hunted, never a target.
// - Parrots, in warm woods, swamps and palm shores (the world has no jungle: these are its warm places): a small loud
//   flock, macaws or amazons, perched in one tree's crown, chattering; every while it moves on to another tree, and if
//   someone comes near it bursts out screeching and flies off to a tree farther away. They never touch anybody.
// - Grey herons on the shores of swamp pools, lakes and rivers (never the sea's): one stands still in the shallows for long,
//   now and then stalks a few slow steps or stabs at a fish; when someone comes near it croaks and flies off low with slow
//   deep beats to another shore farther on (or away for good if there is none).
// - Griffon vultures over the rocky mountain and the desert by day: a kettle of 2 to 4 circling high on one thermal, all the
//   same way round. A carcass on the ground near (a hunted one, carry.js), or the gut pile left where one was gutted (carry.js
//   gut, until it is gone in a day), brings them down in spirals to land beside it and stay a while; anybody coming near
//   puts them up again. Never hunted, never a target.
// Like the rest of fauna2 they are each game's own: not world state, not saved nor sent. ?aves2=0 (opciones.js): none.
// Movement modes 'soar' (eagles), 'perch' (parrots), 'wade' (herons) and 'kettle' (vultures): fauna2.js calls MOVES2[mode].spawn / .step.
import { B, climate, WATER_Y } from './world/biomes.js';
import { wrapX, dxOf, distOf, wrapIndex } from './world/planet.js';
import { CHUNK } from './world/gen.js';
import { Gore, GUT_TTL } from './quality.js';
import { broadDims, pineDims, palmDims, canopyOf } from './world/treedims.js';
import { Audio } from './audio.js';
import { reliefAt } from './dells.js';
import { ROOF_CAP } from './world/roof.js';
import { UP_H } from './world/storey.js';
import { TOWER } from './world/tower.js';
import { waterY } from './world/rivers.js';

// As fauna2's SMALL (mode, biomes, hours, max, group, near, gone, fear, creep, r, cry, cryR), and: soar, its speed round
// the circle (m/s); alt, how high above the ground (m); ring, the circle's radius; reach, how far it sees a rabbit from;
// warm, the least warmth (climate T) a parrot lives in; fly, a parrot's flying speed; hop, how far it moves on to a tree
export const AVES2 = {
  eagle: { mode: 'soar', biomes: [B.ROCKY, B.PINES, B.SNOW], hours: [7, 19], max: 1, group: [1, 1], near: [40, 90], gone: 240,
    soar: 10, alt: [30, 55], ring: [22, 42], reach: 60, r: 0.5, cry: [30, 75], cryR: 150 },
  parrot: { mode: 'perch', biomes: [B.FOREST, B.SWAMP, B.BEACH], warm: 0.58, hours: [6, 19], max: 9, group: [4, 8], near: [14, 34], gone: 90,
    fear: 9, creep: 4.5, fly: 9, alt: [5, 9], hop: [15, 35], r: 0.12, cry: [5, 16], cryR: 42 },
  // (stalk: its wading pace, m/s; hop: how far it flies when flushed; the rest as above)
  heron: { mode: 'wade', biomes: [B.SWAMP, B.MEADOW, B.FOREST, B.PINES, B.SHALLOW, B.LAKE], hours: [5, 21], max: 1, group: [1, 1], near: [18, 45], gone: 150,
    fear: 16, creep: 8, stalk: 0.22, fly: 6.5, alt: [3, 6], hop: [35, 70], r: 0.3, cry: [70, 180], cryR: 60 },
  // (fear: how near anybody may come to one on the ground; look: s between two looks for a carcass; feed: s on the ground)
  vulture: { mode: 'kettle', biomes: [B.ROCKY, B.DESERT], hours: [9, 18], max: 4, group: [2, 4], near: [40, 90], gone: 280,
    soar: 9, alt: [40, 75], ring: [16, 32], fear: 18, look: 15, feed: [60, 180], r: 0.6 },
};
const EAGLE = { hunt: [25, 70], dive: 21, climb: 3.2, carry: 25, abort: 9, people: 9, newAlt: [20, 40] };
const PARROT = { stay: [25, 70], seek: 12, delay: 0.7, look: 0.5, ahead: 8, clear: 0.7, hold: [0.35, 0.1] };   // (look: s between two looks at what is built ahead, that many m of it; clear: m it passes above; hold: its pace while it climbs over, a little or much lower than it)
const BOOTH = { over: 0.2, stall: 2.5, hammer: 4.25 };   // (three/fair3d.js: m, a stall's awning, the strength hammer's post and bell, one tile)
const ROOF_Y = { wall: 2.94, level: 0.62, tower: 3 };   // (three/build3d.js: a wall and the roof's thickness, what a roof rises per tile in from its edge; what stands above a tower's deck)
const TREES = { oak: 1, fruit: 1, pear: 1, cherry: 1, swampTree: 1, palm: 1, pine: 1 };   // (what a parrot perches in)
const HERON = { stand: [8, 30], step: [0.6, 2.5], strike: [20, 60], land: 18 };
const SHORE = { [B.SWAMP]: 1, [B.MEADOW]: 1, [B.FOREST]: 1, [B.PINES]: 1 };   // (the land a heron's shallows may be beside: never a beach)
const VULT = { shy: 90, land: [1.2, 3], sink: 3, climb: 2.2, carcass: 30 };
const NONE = [];
const within = ([a, b]) => a + Math.random() * (b - a);
const C = {};   // (climate, reused)

// Its call, heard near enough (as fauna2's gulls'); k: how loud it is at its source
function call(F, a, p, K, kind, scared, k0 = 0.5) {
  if (!p) return;
  const d = distOf(p.x, p.y, a.x, a.y);
  if (d > K.cryR) return;
  const g = F.game, inside = !!(g.indoors || p.inside || g.underRoof);
  const k = k0 * Math.pow(1 - d / K.cryR, 1.3) * (inside ? 0.35 : 1), pan = g.wildlife?.panOf ? g.wildlife.panOf(p, a.x, a.y) : 0;
  Audio.animal?.(kind, pan, k, scared);
}
// The ground (or the water's top) under a point, for an eagle's height (it flies far above what is built; down a dell too)
const groundOf = (F, x, y) => Math.max((F.world.gen ? reliefAt(F.game, x, y) : 0) || 0, waterY(x, y));

// ---------- eagles ----------
const soar = {
  // One eagle, its circle centred at (x, y), over the mountains or the pines (in the rain they keep to their crags)
  spawn(F, kind, K, x, y, force) {
    if (!force && (F.game.days?.info?.rain || F.count(kind) >= K.max || !K.biomes.includes(F.world.gen.biomeAt(x, y)))) return;
    const R = within(K.ring), ang = Math.random() * 6.28, gnd = groundOf(F, x, y), alt = within(K.alt);
    F.list.push({ id: ++F.n, small: true, kind, mode: K.mode, x: wrapX(x + Math.cos(ang) * R), y: y + Math.sin(ang) * R, z: alt, base: gnd, gnd, gT: 0,
      lx: x, ly: y, ca: Math.random() * 6.28, ang, R, dir: Math.random() < 0.5 ? 1 : -1, alt, altT: within(EAGLE.newAlt),
      st: 'soar', yaw: 0, pitch: 0, roll: 0, wing: 0, flapT: within([4, 9]), flap: 0, sweep: 0,
      hunt: within(EAGLE.hunt), prey: null, load: null, tx: 0, ty: 0, dT: 0, carry: 0, cry: within([3, 12]) });
  },
  step(F, a, dt, who, p) {
    const K = AVES2[a.kind];
    if ((a.cry -= dt) <= 0) { a.cry = within(K.cry); call(F, a, p, K, 'eagle', false, 0.45); }
    if ((a.gT -= dt) <= 0) { a.gT = a.st === 'dive' ? 0.25 : 0.6; a.gnd = groundOf(F, a.st === 'dive' ? a.tx : a.x, a.st === 'dive' ? a.ty : a.y); }
    a.base += (a.gnd - a.base) * Math.min(1, dt * (a.st === 'dive' ? 2.5 : 0.35));
    a.wing += dt * 3.4;
    if (a.st === 'dive') { this.dive(F, a, dt, who, K); return; }
    // (wide circles round a centre that drifts slowly; on leaving, straight on and up, out of sight)
    let dx, dy;
    if (a.st === 'leave') { dx = Math.sin(a.yaw); dy = Math.cos(a.yaw); }
    else {
      a.ca += dt * 0.012; a.ang += a.dir * K.soar / a.R * dt;
      const cx = wrapX(a.lx + Math.cos(a.ca) * 25 + Math.cos(a.ang) * a.R), cy = a.ly + Math.sin(a.ca) * 25 + Math.sin(a.ang) * a.R;
      dx = dxOf(cx, a.x); dy = cy - a.y;
    }
    const l = Math.hypot(dx, dy) || 1e-6, sp = a.st === 'leave' ? K.soar * 1.3 : Math.min(K.soar * 1.6, K.soar + l * 0.3), k = Math.min(1, sp * dt / l);
    a.x = wrapX(a.x + dx * k); a.y += dy * k;
    if (a.st !== 'leave') a.yaw = Math.atan2(dx, dy);
    if ((a.altT -= dt) <= 0) { a.altT = within(EAGLE.newAlt); a.alt = within(K.alt); }   // (a thermal, or sinking out of one)
    const want = a.st === 'leave' ? K.alt[1] + 20 : a.alt, climb = Math.max(-1.2, Math.min(a.st === 'soar' ? 0.9 : EAGLE.climb, (want - a.z) * 0.4));
    a.z += climb * dt;
    a.pitch = climb * 0.08; a.roll = a.st === 'soar' ? a.dir * 0.32 : 0; a.sweep += (0 - a.sweep) * Math.min(1, dt * 2);
    // (it soars: its wings held still; a few slow beats now and then, and always while climbing hard after a stoop)
    if ((a.flapT -= dt) <= 0) { a.flap = a.flap ? 0 : 1; a.flapT = a.flap ? within([1.5, 3]) : within([6, 14]); }
    if (a.st === 'climb') { a.flap = 1; if (a.z > a.alt * 0.8) { a.st = 'soar'; a.flapT = 2; } }
    if (a.carry && (a.carry -= dt) <= 0 && a.st === 'soar') { a.carry = 0; a.st = 'leave'; }   // (off to eat it where it nests)
    if (a.st === 'soar' && !a.carry && (a.hunt -= dt) <= 0) { a.hunt = within(EAGLE.hunt); this.seek(F, a, who, K); }
  },
  // A rabbit in the open, far from anybody, below it; or, over water, a fish near the top
  seek(F, a, who, K) {
    let best = null, bd = K.reach;
    for (const r of F.list) {
      if (r.kind !== 'rabbit' || r.st === 'run') continue;
      const d = distOf(r.x, r.y, a.x, a.y);
      if (d < bd && F.far(r.x, r.y, EAGLE.people, who)) { bd = d; best = r; }
    }
    if (best) { a.prey = best; a.tx = best.x; a.ty = best.y; }
    else {
      const tx = wrapX(a.x + Math.sin(a.yaw) * 18), ty = a.y + Math.cos(a.yaw) * 18;
      if (!F.world.water(tx, ty) || !F.far(tx, ty, EAGLE.people, who)) return;
      a.prey = null; a.tx = tx; a.ty = ty;
    }
    a.st = 'dive'; a.dT = 0; a.gT = 0;
  },
  dive(F, a, dt, who, K) {
    const r = a.prey;
    if (r) { if (F.list.indexOf(r) < 0) { this.pullUp(a); return; } a.tx = r.x; a.ty = r.y; }
    a.dT += dt; a.flap = 0; a.roll = 0;
    if (a.dT > EAGLE.abort || !F.far(a.tx, a.ty, EAGLE.people, who)) { this.pullUp(a); return; }   // (people near: it lets it be)
    const dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy), sp = Math.min(EAGLE.dive, 4 + l * 1.5);
    if (l < 0.7 && a.z < 1.2) {   // (the grab)
      if (r) { const i = F.list.indexOf(r); if (i >= 0) { F.drop(i); a.carry = EAGLE.carry; a.load = 'rabbit'; } }
      else if (Math.random() < 0.4) { a.carry = EAGLE.carry; a.load = 'fish'; }   // (load: what hangs from its claws, until it is out of sight: three/aves3d.js)
      this.pullUp(a); return;
    }
    const k = Math.min(1, sp * dt / Math.max(l, 1e-6)), down = Math.max(2, Math.min(24, (a.z - 0.4) / Math.max(0.2, l / sp)));
    a.x = wrapX(a.x + dx * k); a.y += dy * k; a.z = Math.max(0.4, a.z - down * dt);
    a.yaw = Math.atan2(dx, dy); a.pitch = -Math.min(0.9, down * 0.05); a.sweep += (1 - a.sweep) * Math.min(1, dt * 3);
  },
  pullUp(a) { a.st = 'climb'; a.prey = null; a.alt = within(AVES2[a.kind].alt); a.gT = 0; a.hunt = within(EAGLE.hunt); },
};

// ---------- parrots ----------
// A tree for a perch near (x, y) within r (the nearest, its crown standing), or null. Rare: on arriving and moving on
function treeNear(F, x, y, r) {
  let best = null, bd = r;
  for (const o of F.world.harvestablesNear(x, y)) {
    if (!TREES[o.kind]) continue;
    const d = distOf(o.x, o.y, x, y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
// Where on that tree one perches (its slot: an angle round the crown): sets a.px, a.py, a.pz (above the ground)
function perchOn(a, o) {
  const k = o.kind, R = canopyOf(o) * 0.55;
  let z;
  if (k === 'pine') { const d = pineDims(o); z = d.H * (d.look === 'fir' ? 0.72 : 0.84); }
  else if (k === 'palm') z = palmDims(o).H - 0.25;
  else { const d = broadDims(o, 0); z = d.cy + d.Ry * 0.55; }
  const rr = k === 'palm' ? 0.5 : R * (0.6 + Math.random() * 0.4);
  a.px = wrapX(o.x + Math.cos(a.slot) * rr); a.py = o.y + Math.sin(a.slot) * rr; a.pz = z + (Math.random() - 0.5) * 0.4;
}
// How high what is built on a tile stands above the ground (m): a house's roof, its upper storey's, a tower; 0: nothing.
// A roof's rise is reckoned from how far in from its edges the tile is (never less than what is drawn; world/roof.js)
function builtTop(w, tx, ty) {
  // (the travelling fair's booths while it is here: world.fairColliders, their awnings a little past their tiles)
  for (const c of w.fairColliders || NONE) if (tx < c.x1 + BOOTH.over && tx + 1 > c.x0 - BOOTH.over && ty < c.y1 + BOOTH.over && ty + 1 > c.y0 - BOOTH.over) return (c.x1 - c.x0) * (c.y1 - c.y0) > 1 ? BOOTH.stall : BOOTH.hammer;
  const T = w.towerOf?.(tx, ty);
  if (T) return (T.h || TOWER.H) + ROOF_Y.tower;
  if (!w.roofAt(tx, ty)) return 0;
  let up = 0, S = w;
  while (S.upperAt?.(tx, ty)) { S = S.upper; up++; }
  if (up && !S.roofAt(tx, ty)) return up * UP_H + 1;   // (a roof terrace and its railing)
  let a = 1, b = 1, c = 1, d = 1;
  while (a < ROOF_CAP && S.roofAt(tx + a, ty)) a++;
  while (b < ROOF_CAP && S.roofAt(tx - b, ty)) b++;
  while (c < ROOF_CAP && S.roofAt(tx, ty + c)) c++;
  while (d < ROOF_CAP && S.roofAt(tx, ty - d)) d++;
  return up * UP_H + ROOF_Y.wall + Math.max(Math.min(a, b), Math.min(c, d)) * ROOF_Y.level;
}
// The highest of it on a parrot's way (dx, dy: to where it goes, l m off), from under it to PARROT.ahead m on; not the last
// metre (the tree it lands in may lean over a roof)
function topAhead(F, a, dx, dy, l) {
  const far = Math.min(PARROT.ahead, l - 1);
  let top = 0;
  for (let s = 0; s <= far; s += 1) top = Math.max(top, builtTop(F.world, Math.floor(wrapX(a.x + dx / l * s)), Math.floor(a.y + dy / l * s)));
  return top;
}
const perch = {
  // A flock in a warm wood's tree near (x, y): macaws or amazons (one kind each flock)
  spawn(F, kind, K, x, y, force) {
    if (!force) {
      if (F.count(kind) >= K.max || !K.biomes.includes(F.world.gen.biomeAt(x, y))) return;
      if (climate(x, y, F.world.gen.seed, C).T < K.warm) return;
    }
    const o = treeNear(F, x, y, force ? 30 : 10);
    if (!o) return;
    const f = { n: 0, tree: o, gen: 1, t: within(PARROT.stay), sx: 0, sy: 0, scared: 0, leave: 0 }, sp = Math.random() < 0.5 ? 0 : 1, n = Math.round(within(K.group));
    for (let i = 0; i < n; i++) {
      const a = { id: ++F.n, small: true, kind, mode: K.mode, sp, flock: f, gen: 1, slot: Math.random() * 6.28, x: 0, y: 0, z: 0, px: 0, py: 0, pz: 0,
        st: 'sit', yaw: Math.random() * 6.28, pitch: 0.75, wing: Math.random() * 6, delay: 0, turn: within([2, 8]), alt: within(K.alt), cry: within(K.cry), top: 0, topT: 0 };
      perchOn(a, o); a.x = a.px; a.y = a.py; a.z = a.pz;
      f.n++; F.list.push(a);
    }
  },
  step(F, a, dt, who, p) {
    const K = AVES2[a.kind], f = a.flock, q = F.nearest(a, who), d = F.nd;
    // (the flock's clock, shared out among its birds: n of them each take dt / n of it)
    if (f.scared > 0) f.scared -= dt / f.n;
    if (q && f.scared <= 0 && d < (q.crouch ? K.creep : K.fear)) { f.scared = 6; f.t = 0; f.sx = q.x; f.sy = q.y; }
    if ((f.t -= dt / f.n) <= 0) this.moveOn(F, f, K);
    if (a.gen !== f.gen) { a.gen = f.gen; a.delay = Math.random() * PARROT.delay; a.alt = within(K.alt); if (f.tree) perchOn(a, f.tree); else { a.px = f.hx; a.py = f.hy; a.pz = a.alt; } if (f.scared > 0) a.cry = Math.min(a.cry, Math.random() * 0.8); }
    if ((a.cry -= dt) <= 0) { a.cry = within(K.cry) * (a.st === 'sit' ? 1 : 0.4); call(F, a, p, K, 'parrot', f.scared > 0, a.st === 'sit' ? 0.3 : 0.5); }
    if (a.st === 'sit') {
      if (a.px !== a.x || a.py !== a.y) { if ((a.delay -= dt) <= 0) { a.st = 'fly'; a.topT = 0; } return; }
      if ((a.turn -= dt) <= 0) { a.turn = within([2, 8]); a.yaw += (Math.random() - 0.5) * 2; }   // (looking about, sidling)
      return;
    }
    a.wing += dt * 22;
    const dx = dxOf(a.px, a.x), dy = a.py - a.y, l = Math.hypot(dx, dy);
    if (l < 0.12 && Math.abs(a.z - a.pz) < 0.15) {
      if (!f.tree) { f.hx = wrapX(f.hx + Math.sin(a.yaw) * 40); f.hy += Math.cos(a.yaw) * 40; f.gen++; return; }   // (flying off: on and on)
      a.x = a.px; a.y = a.py; a.z = a.pz; a.st = 'sit'; a.pitch = 0.75; return;
    }
    // (a house on its way: it goes up over it, and hangs back while it is still lower than that)
    if ((a.topT -= dt) <= 0) { a.topT = PARROT.look; a.top = l > 1 ? topAhead(F, a, dx, dy, l) : 0; }
    const over = a.top && l > 1 ? a.top + PARROT.clear : 0, sp = Math.min(K.fly, 0.8 + l * 1.6) * (a.z < over - 2 ? PARROT.hold[1] : a.z < over - 0.3 ? PARROT.hold[0] : 1), k = l > 1e-6 ? Math.min(1, sp * dt / l) : 1;
    a.x = wrapX(a.x + dx * k); a.y += dy * k;
    const want = Math.max(l > 5 ? Math.max(a.pz, a.alt) : a.pz, over), vz = Math.max(-3, Math.min(4, (want - a.z) * 2));
    a.z += vz * dt;
    if (l > 0.05) a.yaw = Math.atan2(dx, dy);
    a.pitch = Math.max(-0.3, Math.min(0.4, vz * 0.1));
  },
  // The flock moves on to another tree (away from who scared it, farther then); with none near, it flies off for good
  moveOn(F, f, K) {
    const o0 = f.tree || { x: f.hx, y: f.hy };
    let ang = f.scared > 0 ? Math.atan2(o0.y - f.sy, dxOf(o0.x, f.sx)) : Math.random() * 6.28, o = null;
    const r = within(K.hop) * (f.scared > 0 ? 1.4 : 1);
    for (let i = 0; i < 3 && !o; i++, ang += (i % 2 ? 1 : -2) * 0.6) {
      o = treeNear(F, wrapX(o0.x + Math.cos(ang) * r), o0.y + Math.sin(ang) * r, PARROT.seek);
      if (o === f.tree) o = null;
    }
    f.tree = o; f.gen++; f.t = within(PARROT.stay);
    if (!o) { f.hx = wrapX(o0.x + Math.cos(ang) * r); f.hy = o0.y + Math.sin(ang) * r; f.t = 1e9; }
  },
};

// ---------- herons ----------
// Shallow water (a hand or two deep) of a pool, a lake or a river, its shore near; not the sea's
function wetSpot(F, x, y) {
  const w = F.world, gen = w.gen;
  if (w.water(x, y) !== 'shallow' || gen.depthAt(x, y) < -0.55) return false;
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, lx = wrapX(x + Math.cos(a) * 2), ly = y + Math.sin(a) * 2;
    if (!w.water(lx, ly)) return !!SHORE[gen.biomeAt(lx, ly)];
  }
  return false;
}
// Such a spot within r of (x, y), in SP (n tries); false if none
const SP = { x: 0, y: 0 };
function shallowsNear(F, x, y, r, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, d = i ? r * Math.sqrt(Math.random()) : 0, sx = wrapX(x + Math.cos(a) * d), sy = y + Math.sin(a) * d;
    if (wetSpot(F, sx, sy)) { SP.x = sx; SP.y = sy; return true; }
  }
  return false;
}
const wade = {
  // One heron in the shallows near (x, y), far enough from anybody
  spawn(F, kind, K, x, y, force) {
    if (!force && (F.count(kind) >= K.max || Math.random() < 0.6 || !K.biomes.includes(F.world.gen.biomeAt(x, y)))) return;
    if (!shallowsNear(F, x, y, force ? 35 : 12, force ? 80 : 10)) return;
    if (!force && !F.far(SP.x, SP.y, K.fear * 1.5, F.who)) return;
    F.list.push({ id: ++F.n, small: true, kind, mode: K.mode, x: SP.x, y: SP.y, z: 0, yaw: Math.random() * 6.28, pitch: 0, st: 'stand', t: within(HERON.stand),
      tx: SP.x, ty: SP.y, alt: 0, leave: 0, wing: 0, neck: 0, strike: within(HERON.strike), cry: within(K.cry) });
  },
  step(F, a, dt, who, p) {
    const K = AVES2[a.kind], q = F.nearest(a, who), d = F.nd;
    if ((a.cry -= dt) <= 0) { a.cry = within(K.cry); if (a.st !== 'fly') call(F, a, p, K, 'heron', false, 0.3); }
    if (a.st !== 'fly' && q && d < (q.crouch ? K.creep : K.fear)) { this.flush(F, a, q, K); call(F, a, p, K, 'heron', true, 0.55); }
    if (a.st === 'fly') { this.fly(F, a, dt, K); return; }
    a.neck += ((a.st === 'strike' ? 1 : 0) - a.neck) * Math.min(1, dt * 9);
    if (a.st === 'strike') { if ((a.t -= dt) <= 0) { a.st = 'stand'; a.t = within(HERON.stand); } return; }
    if (a.st === 'stalk') {   // (a few slow, high steps through the water)
      const dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy);
      if (l < 0.05) { a.st = 'stand'; a.t = within(HERON.stand); return; }
      const k = Math.min(1, K.stalk * dt / l);
      a.x = wrapX(a.x + dx * k); a.y += dy * k; a.yaw = Math.atan2(dx, dy);
      return;
    }
    if ((a.strike -= dt) <= 0) { a.strike = within(HERON.strike); a.st = 'strike'; a.t = 0.7; return; }   // (a stab at a fish)
    if ((a.t -= dt) <= 0) {
      const ang = a.yaw + (Math.random() - 0.5) * 2, r = within(HERON.step), x = wrapX(a.x + Math.sin(ang) * r), y = a.y + Math.cos(ang) * r;
      if (wetSpot(F, x, y)) { a.st = 'stalk'; a.tx = x; a.ty = y; } else { a.yaw += (Math.random() - 0.5) * 1.5; a.t = within([3, 8]); }
    }
  },
  // Up and away from who came, low, to other shallows farther on; with none there, off for good
  flush(F, a, q, K) {
    const ang = Math.atan2(a.y - q.y, dxOf(a.x, q.x)) + (Math.random() - 0.5) * 0.8, r = within(K.hop);
    const tx = wrapX(a.x + Math.cos(ang) * r), ty = a.y + Math.sin(ang) * r;
    a.leave = shallowsNear(F, tx, ty, HERON.land, 10) ? 0 : 1;
    a.tx = a.leave ? tx : SP.x; a.ty = a.leave ? ty : SP.y;
    a.st = 'fly'; a.alt = within(K.alt); a.neck = 0; a.wing = 0;
  },
  fly(F, a, dt, K) {
    a.wing += dt * 5.5;   // (slow, deep beats)
    let dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy);
    if (a.leave && l < 3) { a.tx = wrapX(a.tx + Math.sin(a.yaw) * 40); a.ty += Math.cos(a.yaw) * 40; dx = dxOf(a.tx, a.x); dy = a.ty - a.y; l = Math.hypot(dx, dy); }
    if (!a.leave && l < 0.15 && a.z < 0.05) { a.z = 0; a.pitch = 0; a.st = 'stand'; a.t = within(HERON.stand); return; }
    const sp = Math.min(K.fly, 0.5 + l * 0.9), k = l > 1e-6 ? Math.min(1, sp * dt / l) : 1;
    a.x = wrapX(a.x + dx * k); a.y += dy * k;
    const want = a.leave || l > 8 ? a.alt : 0, vz = Math.max(-1.5, Math.min(2.2, (want - a.z) * 1.2));
    a.z = Math.max(0, a.z + vz * dt);
    if (l > 0.05) a.yaw = Math.atan2(dx, dy);
    a.pitch = Math.max(-0.25, Math.min(0.3, vz * 0.12));
  },
};

// ---------- vultures ----------
// A carcass on the ground within VULT.carcass of (x, y) (carry.js: a hunted one), or null. Rare: each kettle's look
function carcassNear(F, x, y) {
  for (const o of F.world.placedNear?.(x, y, VULT.carcass) || NONE) if (typeof o.placed === 'string' && o.placed.startsWith('carcass_')) return o;
  return null;
}
// A gut pile within r of (x, y) (carry.js gut: d.gut["tx,ty"] = when, in the world's chunk deltas, gone in GUT_TTL), its
// middle in GUT, or null. None with Settings › blood off (no piles are drawn then: three/gut3d.js)
const GUT = { x: 0, y: 0 };
function gutNear(F, x, y, r) {
  const w = F.world, now = F.game.days?.now;
  if (!Gore.on || !w?.deltas || now == null) return null;
  const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK), n = Math.ceil(r / CHUNK);
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    const M = w.deltas.get(`${wrapIndex(cx + i, CHUNK)},${cy + j}`)?.gut;
    if (M) for (const k in M) {
      if (!(now - M[k] < GUT_TTL)) continue;
      const c = k.indexOf(','), gx = +k.slice(0, c) + 0.5, gy = +k.slice(c + 1) + 0.5;
      if (distOf(gx, gy, x, y) <= r) { GUT.x = gx; GUT.y = gy; return GUT; }
    }
  }
  return null;
}
const kettle = {
  // A kettle of 2 to 4 over the rocks or the desert, all on one thermal centred at (x, y); none in the rain
  spawn(F, kind, K, x, y, force) {
    if (!force && (F.game.days?.info?.rain || F.count(kind) > 0 || !K.biomes.includes(F.world.gen.biomeAt(x, y)))) return;
    const f = { n: 0, lx: x, ly: y, ca: Math.random() * 6.28, dir: Math.random() < 0.5 ? 1 : -1, look: within([2, 6]), food: 0, fx: 0, fy: 0, shy: 0 };
    const n = Math.min(K.max, Math.round(within(K.group))), gnd = groundOf(F, x, y);
    for (let i = 0; i < n; i++) {
      const R = within(K.ring), ang = Math.random() * 6.28, alt = within(K.alt);
      F.list.push({ id: ++F.n, small: true, kind, mode: K.mode, flock: f, x: wrapX(x + Math.cos(ang) * R), y: y + Math.sin(ang) * R, z: alt, base: gnd, gnd, gT: 0,
        ang, R, alt, st: 'soar', yaw: 0, pitch: 0, roll: 0, wing: Math.random() * 6, flap: 0, flapT: within([5, 12]), sweep: 0, gx: 0, gy: 0, t: 0 });
      f.n++;
    }
  },
  step(F, a, dt, who, p) {
    const K = AVES2[a.kind], f = a.flock;
    // (the kettle's clocks, shared out among its birds: n of them each take dt / n)
    if (f.shy > 0) f.shy -= dt / f.n;
    if ((f.look -= dt / f.n) <= 0) { f.look = K.look; this.look(F, f, p); }
    if ((a.gT -= dt) <= 0) { a.gT = 0.6; a.gnd = groundOf(F, a.x, a.y); }
    a.base += (a.gnd - a.base) * Math.min(1, dt * (a.z < 8 ? 2 : 0.35));
    a.wing += dt * 3;
    if (a.st === 'feed') {   // (on the ground by it, a hop and a turn now and then)
      a.z = 0; a.flap = 0;
      if (!F.far(a.x, a.y, K.fear, who)) { f.shy = VULT.shy; f.food = 0; }
      if (!f.food || (a.t -= dt) <= 0) { a.st = 'up'; return; }
      if (Math.random() < dt * 0.3) a.yaw = Math.atan2(dxOf(f.fx, a.x), f.fy - a.y) + (Math.random() - 0.5) * 1.2;
      return;
    }
    let cx = f.lx, cy = f.ly, R = a.R, sp = K.soar;
    if (a.st === 'down') {   // (spiralling down to its spot beside the carcass, the circle closing as it sinks)
      if (!f.food) { a.st = 'up'; return; }
      a.z = Math.max(0, a.z - dt * (a.z > 6 ? VULT.sink : 1.2));
      cx = a.gx; cy = a.gy; R = Math.min(a.R, a.z * 0.6); sp = a.z < 3 ? 3.5 : K.soar;
      a.flap = a.z < 4 ? 1 : 0;
      if (a.z <= 0 && distOf(a.x, a.y, a.gx, a.gy) < 0.3) { a.st = 'feed'; a.t = within(K.feed); a.pitch = 0.3; a.roll = 0; return; }
    } else {
      f.ca += dt * 0.004; cx = wrapX(f.lx + Math.cos(f.ca) * 15); cy = f.ly + Math.sin(f.ca) * 15;
      if (a.st === 'up') { a.flap = 1; a.z += VULT.climb * dt; if (a.z > a.alt * 0.6) { a.st = 'soar'; a.flapT = 3; } }
      else {
        if ((a.flapT -= dt) <= 0) { a.flap = a.flap ? 0 : 1; a.flapT = a.flap ? within([1, 2]) : within([8, 18]); }
        a.z += Math.max(-0.8, Math.min(0.8, (a.alt - a.z) * 0.3)) * dt;
        if (f.food && f.shy <= 0 && Math.random() < dt * 0.06 && F.far(f.fx, f.fy, K.fear, who)) {   // (one by one they come down)
          const g = Math.random() * 6.28, r = within(VULT.land);
          a.gx = wrapX(f.fx + Math.cos(g) * r); a.gy = f.fy + Math.sin(g) * r; a.st = 'down';
        }
      }
    }
    a.ang += f.dir * sp / Math.max(R, 3) * dt;
    const tx = wrapX(cx + Math.cos(a.ang) * R), ty = cy + Math.sin(a.ang) * R, dx = dxOf(tx, a.x), dy = ty - a.y, l = Math.hypot(dx, dy);
    const v = Math.min(sp * 1.6, sp + l * 0.3), k = l > 1e-6 ? Math.min(1, v * dt / l) : 1;
    a.x = wrapX(a.x + dx * k); a.y += dy * k;
    if (l > 0.05) a.yaw = Math.atan2(dx, dy);
    a.pitch = a.st === 'down' ? -0.15 : a.st === 'up' ? 0.15 : 0; a.roll = a.z > 2 ? f.dir * 0.3 : 0;
  },
  // A look for a carcass or a gut pile near the player (the kettle drifts over to it); a known one still there, or gone
  look(F, f, p) {
    if (f.food) { const o = carcassNear(F, f.fx, f.fy); if ((!o || distOf(o.x, o.y, f.fx, f.fy) > 1.5) && !gutNear(F, f.fx, f.fy, 1.5)) f.food = 0; return; }
    if (!p || f.shy > 0 || distOf(p.x, p.y, f.lx, f.ly) > 150) return;
    const o = carcassNear(F, p.x, p.y) || gutNear(F, p.x, p.y, VULT.carcass);
    if (o) { f.food = 1; f.fx = o.x; f.fy = o.y; f.lx = o.x; f.ly = o.y; }
  },
};

export const MOVES2 = { soar, perch, wade, kettle };
