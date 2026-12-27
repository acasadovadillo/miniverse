// Four more small kinds for the shared base of src/fauna2.js:
// - Red squirrels in the woods, by day: one or two about a tree; they dash and stop, sit up to nibble, now and then change trees,
//   and when anybody (or a dog) comes near they run up the trunk, keep to its far side and scold; calm again, down they come,
//   head first.
// - Mallards on lakes, pools and slow rivers (never the sea): a few drakes and hens paddling about, upending to feed; anybody
//   near puts the whole party up, quacking, to other water farther on (or away for good if there is none). They can be hunted:
//   meat and feathers.
// - White storks in the meadows, in the mild half of the year: one or two walking slowly, picking frogs and insects off the grass;
//   they have no voice, but clatter their bills. They fly off to another meadow when you come. Never hunted.
// - Hedgehogs in meadows and wood edges by night: they trot about and curl up into a ball when you come near. They move as the rest
//   of what creeps (src/reptiles.js, whose table takes this file's HEDGEHOG).
// Like the rest of fauna2 they are each game's own: not world state, not saved nor sent. ?small3=0 (opciones.js): none.
// Movement modes 'scurry' (squirrels) and 'party' (mallards and storks): fauna2.js calls MOVES2[mode].spawn / .step.
import { B, climate } from './world/biomes.js';
import { wrapX, dxOf, distOf } from './world/planet.js';
import { Audio } from './audio.js';
import { standing } from './sealife.js';

// As fauna2's SMALL (mode, biomes, hours, max, group, near, gone, fear, creep, r, hp, game, drops, taken, box, cry, cryR), and:
// run, climb: a squirrel's speeds (m/s); from: how far it strays from its tree (m); walk, step: a stork's or a duck's pace and how far it
// goes at a time; float: it lives on the water; fly, alt, hop: its speed, height and how far it flies off; feed: s between two
// pecks and how long one takes; dog: how near a dog scares it; warm: the least warmth of the place (climate T); mild: not in winter
export const SMALL3 = {
  squirrel: { mode: 'scurry', biomes: [B.FOREST, B.PINES], hours: [7, 20], max: 2, group: [1, 2], near: [14, 30], gone: 70,
    fear: 8, creep: 3.5, dog: 12, run: 3.4, climb: 2.4, from: [1.2, 5.5], r: 0.08, cry: [25, 70], cryR: 28 },
  duck: { mode: 'party', biomes: [B.LAKE, B.SWAMP, B.MEADOW, B.FOREST, B.PINES], hours: [6, 21], max: 6, group: [2, 5], near: [18, 45], gone: 120, float: true,
    fear: 13, creep: 6, dog: 16, walk: 0.35, step: [1.5, 6], fly: 11, alt: [5, 9], hop: [30, 70], feed: [[9, 30], 3.2], r: 0.15, cry: [12, 40], cryR: 45, voice: 'pato',
    hp: 1, game: true, drops: [['carne_ave', 1, 1], ['plumas', 1, 2]], taken: 'small3.duck.taken', box: [0.2, 0.5] },
  stork: { mode: 'party', biomes: [B.MEADOW], hours: [7, 20], max: 2, group: [1, 2], near: [28, 55], gone: 170, warm: 0.4, mild: true,
    fear: 15, creep: 8, dog: 20, walk: 0.55, step: [1.5, 5], fly: 9, alt: [9, 16], hop: [45, 90], feed: [[4, 14], 1.1], r: 0.35, cry: [50, 130], cryR: 60 },
};
// (its table is src/reptiles.js's: see its legend)
export const HEDGEHOG = { mode: 'crawl', biomes: [B.MEADOW, B.FOREST], hours: [0, 24], night: [20.5, 6], noSnow: true, max: 2, group: [1, 1], near: [12, 28], gone: 50,
  fear: 3.2, creep: 1.6, walk: 0.35, run: 0.8, runTo: [2, 4], rest: [2, 7], roam: [1, 4], gait: 26, r: 0.12, guard: true };

const TREES = { oak: 1, pine: 1, fruit: 1, pear: 1, cherry: 1 };
const SCURRY = { sit: [2, 7], cling: [6, 14], high: [2.6, 4.4], move: 0.18, seek: 14, bark: 0.05, dash: [0.5, 1.4], stop: [0.15, 0.7] };
const PARTY = { still: [3, 12], land: 25, tries: 14, least: 0.35 };
const within = ([a, b]) => a + Math.random() * (b - a);
const C = {}, SP = { x: 0, y: 0 };   // (reused)

// Its call, heard near enough (as fauna2's gulls'); k0: how loud at its source
function call(F, a, p, K, scared, k0 = 0.4) {
  if (!p) return;
  const d = distOf(p.x, p.y, a.x, a.y);
  if (d > K.cryR) return;
  const g = F.game, inside = !!(g.indoors || p.inside || g.underRoof);
  Audio.animal?.(K.voice || a.kind, g.wildlife?.panOf ? g.wildlife.panOf(p, a.x, a.y) : 0, k0 * Math.pow(1 - d / K.cryR, 1.3) * (inside ? 0.35 : 1), scared);
}

// ---------- squirrels ----------
function treeNear(F, x, y, r, not) {
  let best = null, bd = r;
  for (const o of F.world.harvestablesNear(x, y)) {
    if (!TREES[o.kind] || o === not || !o.col) continue;
    const d = distOf(o.x, o.y, x, y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
const barkOf = (o, z = 0) => (o.col?.r || 0.25) * Math.max(0.5, 1 - z * 0.1) + (z > 0.3 ? 0 : SCURRY.bark);   // (a trunk tapers)
const scurry = {
  spawn(F, kind, K, x, y, force) {
    if (!force && (F.count(kind) >= K.max || F.game.days?.info?.rain || !K.biomes.includes(F.world.gen.biomeAt(x, y)))) return;
    const o = treeNear(F, x, y, force ? 25 : 10);
    if (!o || (!force && !F.far(o.x, o.y, K.fear * 1.4, F.who))) return;
    for (let i = Math.round(within(K.group)); i > 0; i--) {
      const s = Math.random() * 6.28, r = within([1, 2.5]), ax = wrapX(o.x + Math.cos(s) * r), ay = o.y + Math.sin(s) * r;
      if (F.free(ax, ay, K.r)) F.list.push({ id: ++F.n, small: true, kind, mode: K.mode, tree: o, x: ax, y: ay, z: 0, yaw: Math.random() * 6.28, pitch: 0, st: 'sit', t: within(SCURRY.sit), tx: ax, ty: ay, ph: 0, dash: 0, side: 0, top: 0, chk: Math.random(), cry: within(K.cry) });
    }
  },
  step(F, a, dt, who, p) {
    const K = SMALL3.squirrel, o = a.tree;
    let q = F.nearest(a, who), d = F.nd, near = !!q && d < (q.crouch ? K.creep : K.fear);
    const h = F.dogNear(a, K.dog);
    if (h && (!near || F.dd < d)) { q = h; d = F.dd; near = true; }
    const up = a.st === 'up' || a.st === 'cling' || a.st === 'down';
    if ((a.cry -= dt) <= 0) { a.cry = within(K.cry) * (up ? 0.12 : 1); if (up) call(F, a, p, K, true, 0.3); }
    if ((a.chk -= dt) <= 0) { a.chk = 1; if (!standing(F, o)) { a.tree = treeNear(F, a.x, a.y, SCURRY.seek, o) || o; if (up) { a.z = 0; a.pitch = 0; } a.st = 'flee'; this.toTree(a, q); return; } }   // (its tree was felled: to another)
    if (up) { this.trunk(F, a, dt, K, q, d, near); return; }
    if (near && a.st !== 'flee') { a.st = 'flee'; call(F, a, p, K, true, 0.3); a.cry = within([2, 4]); }
    if (a.st === 'flee') this.toTree(a, q);
    if (a.st === 'sit') {
      if ((a.t -= dt) > 0) return;
      const other = Math.random() < SCURRY.move ? treeNear(F, wrapX(o.x + (Math.random() - 0.5) * 16), o.y + (Math.random() - 0.5) * 16, SCURRY.seek, o) : null;
      if (other) a.tree = other;
      const s = Math.random() * 6.28, r = within(K.from) + barkOf(a.tree), x = wrapX(a.tree.x + Math.cos(s) * r), y = a.tree.y + Math.sin(s) * r;
      if (!F.free(x, y, K.r)) { a.t = 0.5; return; }
      a.tx = x; a.ty = y; a.st = 'run'; a.dash = within(SCURRY.dash);
    }
    // (in dashes, with a stop between two; fleeing, without any)
    const flee = a.st === 'flee';
    if ((a.dash -= dt) <= 0) { if (!flee && a.dash > -a.t) return; a.dash = within(SCURRY.dash); a.t = within(SCURRY.stop); }
    const dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy);
    if (l < 0.06) {
      a.z = 0;
      if (flee) { a.st = 'up'; a.side = Math.atan2(a.y - a.tree.y, dxOf(a.x, a.tree.x)); a.top = within(SCURRY.high); } else { a.st = 'sit'; a.t = within(SCURRY.sit); a.yaw += (Math.random() - 0.5) * 2; }
      return;
    }
    const v = K.run * (flee ? 1.5 : 1), k = Math.min(1, v * dt / l);
    let nx = wrapX(a.x + dx * k), ny = a.y + dy * k;
    // (round the trunk of its own tree, not through it)
    const ox = dxOf(nx, a.tree.x), oy = ny - a.tree.y, od = Math.hypot(ox, oy), R = barkOf(a.tree);
    if (od < R && od > 1e-4) { const s = Math.atan2(oy, ox) + Math.sign(ox * dy - oy * dx || 1) * 0.12; nx = wrapX(a.tree.x + Math.cos(s) * R); ny = a.tree.y + Math.sin(s) * R; }
    a.yaw = Math.atan2(dxOf(nx, a.x), ny - a.y); a.x = nx; a.y = ny;
    a.ph += dt * v * 4.2; a.z = Math.abs(Math.sin(a.ph)) * 0.045; a.pitch = Math.cos(a.ph) * 0.22;
  },
  // To its trunk, on the side away from q
  toTree(a, q) {
    const o = a.tree, s = q ? Math.atan2(o.y - q.y, dxOf(o.x, q.x)) : Math.atan2(a.y - o.y, dxOf(a.x, o.x)), R = barkOf(o);
    a.tx = wrapX(o.x + Math.cos(s) * R); a.ty = o.y + Math.sin(s) * R;
  },
  // On the trunk: up, clinging to the side nobody is on, and down again head first once they are gone
  trunk(F, a, dt, K, q, d, near) {
    const o = a.tree, was = a.side;
    if (q && d < 25) { let w = Math.atan2(o.y - q.y, dxOf(o.x, q.x)) - a.side; w -= Math.round(w / 6.2832) * 6.2832; if (Math.abs(w) > 0.5) a.side += Math.sign(w) * Math.min(Math.abs(w), dt * 2.2); }
    if (near && a.st === 'down') a.st = 'up';
    if (a.st === 'up') { a.z = Math.min(a.top, a.z + K.climb * dt); if (a.z >= a.top) { a.st = 'cling'; a.t = within(SCURRY.cling); } }
    else if (a.st === 'cling') { if (near) a.t = Math.max(a.t, 4); else if ((a.t -= dt) <= 0) a.st = 'down'; }
    else { a.z -= K.climb * 0.6 * dt; if (a.z <= 0) { a.z = 0; a.pitch = 0; a.st = 'sit'; a.t = within(SCURRY.sit); return; } }
    if (a.st !== 'cling' || a.side !== was) a.ph += dt * 11;
    const R = barkOf(o, a.z);
    a.x = wrapX(o.x + Math.cos(a.side) * R); a.y = o.y + Math.sin(a.side) * R;
    // (its belly to the bark: facing the trunk and pitched up, or away from it and down)
    const down = a.st === 'down';
    a.yaw = Math.atan2(Math.cos(a.side), Math.sin(a.side)) + (down ? 0 : Math.PI); a.pitch = (down ? -1 : 1) * Math.PI / 2;
  },
};

// ---------- mallards and storks ----------
// Whether one may be at (x, y): afloat, water deep enough (not the sea, nothing built over it); on foot, a dry open meadow
function good(F, K, x, y) {
  const w = F.world, b = w.gen.biomeAt(x, y);
  if (!K.biomes.includes(b)) return false;
  return K.float ? !!w.natWater?.(x, y) && (w.waterDepth?.(x, y) || 0) >= PARTY.least && !F.game.wildlife?.built?.(x, y, 0.3) : F.free(x, y, K.r);
}
// Such a place within r of (x, y), in SP; false if none (n tries)
function place(F, K, x, y, r, n) {
  for (let i = 0; i < n; i++) {
    const s = Math.random() * 6.28, d = i ? r * Math.sqrt(Math.random()) : 0, sx = wrapX(x + Math.cos(s) * d), sy = y + Math.sin(s) * d;
    if (good(F, K, sx, sy)) { SP.x = sx; SP.y = sy; return true; }
  }
  return false;
}
// (one of a party's own: near its middle, not all on the same spot)
const about = (F, K, f, r) => place(F, K, wrapX(f.lx + (Math.random() - 0.5) * r), f.ly + (Math.random() - 0.5) * r, r, 6);
const party = {
  spawn(F, kind, K, x, y, force) {
    if (!force) {
      if (F.count(kind) > 0 || Math.random() < 0.5) return;
      if (K.mild && (F.game.days?.info?.snow || climate(x, y, F.world.gen.seed, C).T < K.warm || winter(F))) return;
    }
    if (!place(F, K, x, y, force ? 35 : 10, force ? 80 : 8) || (!force && !F.far(SP.x, SP.y, K.fear * 1.3, F.who))) return;
    const f = { n: 0, lx: SP.x, ly: SP.y, up: 0, sx: 0, sy: 0, leave: 0 }, n = Math.min(K.max, Math.round(within(K.group)));
    for (let i = 0; i < n; i++) {
      if (!about(F, K, f, 3.5)) continue;
      F.list.push({ id: ++F.n, small: true, kind, mode: K.mode, flock: f, sp: kind === 'duck' ? i & 1 : 0, x: SP.x, y: SP.y, z: 0, yaw: Math.random() * 6.28, pitch: 0, st: 'stand', t: within(PARTY.still), tx: SP.x, ty: SP.y,
        alt: 0, up: 0, delay: 0, wing: Math.random() * 6, neck: 0, ph: Math.random() * 6, feed: within(K.feed[0]), cry: within(K.cry), hp: K.hp || 0, sea: K.float ? 1 : 0 });
      f.n++;
    }
  },
  step(F, a, dt, who, p) {
    const K = SMALL3[a.kind], f = a.flock, q = F.nearest(a, who), d = F.nd;
    if ((a.cry -= dt) <= 0) { a.cry = within(K.cry); if (a.st !== 'fly') call(F, a, p, K, false, K.voice ? 0.3 : 0.4); }
    if (a.st === 'fly') { this.fly(F, a, dt, K); return; }
    const h = F.dogNear(a, K.dog), by = q && d < (q.crouch ? K.creep : K.fear) ? q : h;
    if (by && a.up === f.up) this.flush(F, f, by, K);
    if (a.up !== f.up) {   // (the party is off: each a moment after the other)
      if (!a.delay) a.delay = Math.random() * 0.7 + 0.01;
      if ((a.delay -= dt) > 0) return;
      a.delay = 0; a.up = f.up; a.st = 'fly'; a.alt = within(K.alt); a.neck = 0; a.wing = Math.random();
      if (f.leave || !about(F, K, f, 4)) { a.tx = f.lx; a.ty = f.ly; } else { a.tx = SP.x; a.ty = SP.y; }
      call(F, a, p, K, true, 0.5);
      if (K.float && d < 45) { F.game.gather?.splash?.(a.x, a.y, 8, 0.8); F.game.view3d?.fx?.rippleAt?.(a.x, a.y, 1, 0.5); }
      return;
    }
    a.ph += dt;
    a.neck += ((a.st === 'feed' ? 1 : 0) - a.neck) * Math.min(1, dt * (K.float ? 4 : 9));
    if (a.st === 'feed') { if ((a.t -= dt) <= 0) { a.st = 'stand'; a.t = within(PARTY.still); } return; }
    if ((a.feed -= dt) <= 0 && a.st === 'stand') { a.feed = within(K.feed[0]); a.st = 'feed'; a.t = K.feed[1]; return; }
    if (a.st === 'walk') {
      const dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy);
      if (l < 0.06) { a.st = 'stand'; a.t = within(PARTY.still); return; }
      let w = Math.atan2(dx, dy) - a.yaw; w -= Math.round(w / 6.2832) * 6.2832;
      a.yaw += Math.max(-dt * 2, Math.min(dt * 2, w));
      if (Math.abs(w) > 1) return;   // (it turns first)
      const k = Math.min(1, K.walk * dt / l), nx = wrapX(a.x + dx * k), ny = a.y + dy * k;
      if ((Math.floor(nx) !== Math.floor(a.x) || Math.floor(ny) !== Math.floor(a.y)) && !good(F, K, nx, ny)) { a.st = 'stand'; a.t = 1; return; }
      a.x = nx; a.y = ny;
      if (K.float && d < 25 && (a.rip = (a.rip || 0) - dt) <= 0) { a.rip = 1.4; F.game.view3d?.fx?.rippleAt?.(a.x, a.y, 0.6, 0.18); }   // (its wake)
      return;
    }
    if ((a.t -= dt) <= 0) {   // (on a little, not far from the others)
      a.t = 1;
      if (place(F, K, wrapX(f.lx + (Math.random() - 0.5) * 6), f.ly + (Math.random() - 0.5) * 6, within(K.step), 3)) { a.tx = SP.x; a.ty = SP.y; a.st = 'walk'; }
    }
  },
  // All of them up and away from who came, to such another place farther on; with none there, off for good
  flush(F, f, q, K) {
    const s0 = Math.atan2(f.ly - q.y, dxOf(f.lx, q.x));
    f.up++; f.leave = 1;
    for (let i = 0; i < 3 && f.leave; i++) {
      const s = s0 + (Math.random() - 0.5) * (0.8 + i), r = within(K.hop);
      if (place(F, K, wrapX(f.lx + Math.cos(s) * r), f.ly + Math.sin(s) * r, PARTY.land, PARTY.tries)) { f.leave = 0; f.lx = SP.x; f.ly = SP.y; }
    }
    if (f.leave) { f.lx = wrapX(f.lx + Math.cos(s0) * 90); f.ly += Math.sin(s0) * 90; }
  },
  fly(F, a, dt, K) {
    const f = a.flock;
    a.wing += dt * (K.float ? 22 : 7);
    let dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy);
    if (f.leave && l < 6) { a.tx = wrapX(a.tx + Math.sin(a.yaw) * 60); a.ty += Math.cos(a.yaw) * 60; dx = dxOf(a.tx, a.x); dy = a.ty - a.y; l = Math.hypot(dx, dy); }
    if (!f.leave && l < 0.2 && a.z < 0.06) {
      a.z = a.pitch = 0; a.st = 'stand'; a.t = within(PARTY.still);
      if (K.float && !F.far(a.x, a.y, 45, F.who)) { F.game.gather?.splash?.(a.x, a.y, 8, 0.8); F.game.view3d?.fx?.rippleAt?.(a.x, a.y, 1.2, 0.5); }
      return;
    }
    const sp = Math.min(K.fly, 0.8 + l * 0.8) * Math.min(1, 0.35 + a.z / 3), k = l > 1e-6 ? Math.min(1, sp * dt / l) : 1;
    a.x = wrapX(a.x + dx * k); a.y += dy * k;
    const want = f.leave || l > 14 ? a.alt : Math.min(a.alt, l * 0.5), vz = Math.max(-2.2, Math.min(3, (want - a.z) * 1.4));
    a.z = Math.max(0, a.z + vz * dt);
    if (l > 0.1) a.yaw = Math.atan2(dx, dy);
    a.pitch = Math.max(-0.2, Math.min(0.35, vz * 0.12));
  },
  // Shot at and missed (fauna2.js shot): the party goes
  scare(F, a, q) { if (a.st !== 'fly') this.flush(F, a.flock, q, SMALL3[a.kind]); },
};
// Winter here: the storks are in the south
const winter = F => F.game.days?.localSeason === 3;

export const MOVES4 = { scurry, party };
