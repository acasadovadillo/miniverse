// Fish, dolphins and monkeys (ROADMAP phase 5 «10 animals»), on the small-fauna base of src/fauna2.js (its SMALL table,
// its list, its spawning round the player) with two movements of their own, hooked into fauna2's MOVES2:
//  · 'swim': small schools of fish under clear water near the shore and in lakes and rivers, a hand under the top; they
//    wander together and, when someone comes near, scatter at once and regroup farther off. Fishing stays as it is
//    (fishing.js): these are only seen. Dolphins, pods of two to five in the open sea, travelling; each surfaces to
//    breathe now and then (its back and fin roll over the top), and now and then one leaps clear. A pod comes over to a
//    boat near and swims along with it a while. Seen from the boats and from the coast.
//  · 'climb': a troop of capuchin monkeys in a warm wood's trees (warm as the parrots': src/aves2.js), sitting in the
//    crowns, chattering, climbing up and down the trunks, leaping to a tree near or crossing the ground to one farther.
//    A bold one may come down to an adult holding food and snatch it from the hand (never from a child, nor from someone
//    riding, in a boat or a vehicle), then flee up a tree with it. Only the local player's hand: each game's own.
// Like the rest of fauna2 they are each game's own: not world state, not saved nor sent. ?marina=0 (opciones.js): none.
// Drawn by three/sealife3d.js (through three/fauna3d.js).
import { B, climate, WATER_Y } from './world/biomes.js';
import { wrapX, dxOf, distOf } from './world/planet.js';
import { CHUNK } from './world/gen.js';
import { broadDims, palmDims, canopyOf } from './world/treedims.js';
import { ITEMS } from './items.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';

// As fauna2's SMALL (mode, biomes, hours, max, group, near, gone, fear, creep, r, cry, cryR), and: swim, cruising speed
// (m/s); dart, a scared one's; depth: [the least water it keeps to, how far under the top it swims] (m); shore: a fish in
// the sea keeps within this of the land (m); open: a dolphin keeps this far from any land; warm, as a parrot's; steal: how
// near a monkey must be to snatch; a dolphin's cry: the share of its breaths heard with a whistle; climb/walk/leap: a monkey's speeds
export const SEALIFE = {
  fish: { mode: 'swim', biomes: [B.SHALLOW, B.LAKE, B.OCEAN], hours: [5, 21], max: 21, group: [5, 8], near: [7, 24], gone: 45,
    fear: 4.5, creep: 2, swim: 0.6, dart: 4.2, depth: [0.4, 0.25], shore: 9, r: 0.1 },
  dolphin: { mode: 'swim', biomes: [B.OCEAN], hours: [6, 20], max: 5, group: [2, 5], near: [45, 120], gone: 260,
    swim: 4.5, dart: 8, depth: [3, 1.3], open: 20, r: 1, cry: 0.5, cryR: 70 },
  monkey: { mode: 'climb', biomes: [B.FOREST, B.SWAMP], warm: 0.58, hours: [6, 19], max: 6, group: [3, 6], near: [14, 32], gone: 85,
    fear: 3.2, creep: 1.6, climb: 1.4, walk: 2.6, leap: 4.5, steal: 1.3, r: 0.2, cry: [4, 12], cryR: 40 },
};
const SCHOOL = { turn: [2, 6], scare: 3.5, spread: 0.55, burst: 3.2 };
const POD = { turn: [8, 20], breathe: [5, 14], rise: 1.3, jump: 1.5, jumpP: 0.18, boat: 60, alongside: 9 };
const TROOP = { stay: [30, 80], fidget: [3, 9], hopR: 7, seek: 22, bold: [20, 50], beg: 14, tries: 2.2, snatchP: 0.35, eat: [25, 45] };
const TREES = { oak: 1, fruit: 1, pear: 1, cherry: 1, swampTree: 1, palm: 1 };   // (what monkeys climb: no pines in warm woods)
const BARK = 0.32;   // (how far from a trunk's middle a monkey on it is: on its bark)
const within = ([a, b]) => a + Math.random() * (b - a);
const C = {};   // (climate, reused)
const child = p => !!(p && (p.kid || p.child || p.look?.child || p.look?.age === 'child'));

function call(F, a, p, K, kind, scared, k0) {
  if (!p) return;
  const d = distOf(p.x, p.y, a.x, a.y);
  if (d > K.cryR) return;
  const g = F.game, inside = !!(g.indoors || p.inside || g.underRoof);
  const k = k0 * Math.pow(1 - d / K.cryR, 1.3) * (inside ? 0.35 : 1), pan = g.wildlife?.panOf ? g.wildlife.panOf(p, a.x, a.y) : 0;
  Audio.animal?.(kind, pan, k, scared);
}
// Water a fish may swim in: deep enough, and in the sea only near the land (and never the village pond)
function fishWater(F, x, y, K) {
  const w = F.world, b = w.gen.biomeAt(x, y);
  if (!K.biomes.includes(b) || w.natWater?.(x, y) == null || (w.waterDepth?.(x, y) || 0) < K.depth[0]) return false;
  if (b !== B.OCEAN) return true;
  for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; if (!w.water(wrapX(x + Math.cos(a) * K.shore), y + Math.sin(a) * K.shore)) return true; }
  return false;
}
// Open sea for a dolphin: the sea here and all round within K.open
function openSea(F, x, y, K) {
  const gen = F.world.gen;
  if (gen.biomeAt(x, y) !== B.OCEAN) return false;
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; if (gen.biomeAt(wrapX(x + Math.cos(a) * K.open), y + Math.sin(a) * K.open) !== B.OCEAN) return false; }
  return true;
}

// ---------- in the water ----------
const swim = {
  spawn(F, kind, K, x, y, force) {
    const dol = kind === 'dolphin';
    if (!force && (F.count(kind) >= K.max || (dol && F.game.days?.info?.storm))) return;
    if (force) {   // (from the console: the nearest good water round (x, y))
      let ok = false;
      for (let i = 0; i < 60 && !ok; i++) {
        const a = Math.random() * 6.28, r = dol ? within([30, 90]) : within([4, 20]), sx = wrapX(x + Math.cos(a) * r), sy = y + Math.sin(a) * r;
        if (dol ? openSea(F, sx, sy, K) : fishWater(F, sx, sy, K)) { x = sx; y = sy; ok = true; }
      }
      if (!ok) return;
    } else if (dol ? !openSea(F, x, y, K) : !fishWater(F, x, y, K)) return;
    const f = { n: 0, cx: x, cy: y, h: Math.random() * 6.28, turn: within(dol ? POD.turn : SCHOOL.turn), scared: 0, sp: K.swim }, n = Math.round(within(K.group));
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * 6.28, R = dol ? 2 + i * 1.6 : 0.3 + Math.random() * SCHOOL.spread;
      const a = { id: ++F.n, small: true, kind, mode: K.mode, flock: f, ox: Math.cos(ang) * R, oy: Math.sin(ang) * R, x: wrapX(x + Math.cos(ang) * R), y: y + Math.sin(ang) * R,
        z: -K.depth[1], dz: K.depth[1] * (0.8 + Math.random() * 0.4), yaw: f.h, pitch: 0, ph: Math.random() * 6.28, sz: 0.8 + Math.random() * 0.4,
        st: 'swim', arc: 0, arcT: 0, jump: 0, breathe: within(POD.breathe) };
      f.n++; F.list.push(a);
    }
  },
  step(F, a, dt, who, p) {
    const K = SEALIFE[a.kind], f = a.flock, q = F.nearest(a, who), d = F.nd, dol = a.kind === 'dolphin';
    // (the group's clock and its centre, shared out among its members: n of them each take dt / n of it)
    const dn = dt / Math.max(1, f.n);
    if (f.scared > 0) f.scared -= dn;
    if (dol) this.pod(F, f, dn, q, d, K); else this.school(F, f, dn, q, d, K);
    // (each one keeps to its place in the group: wider, and faster, when the school bursts apart)
    const spread = !dol && f.scared > 0 ? SCHOOL.burst : 1;
    const tx = wrapX(f.cx + a.ox * spread), ty = f.cy + a.oy * spread, dx = dxOf(tx, a.x), dy = ty - a.y, l = Math.hypot(dx, dy);
    const sp = (f.scared > 0 ? K.dart : f.sp) + l * 1.2, k = l > 1e-6 ? Math.min(1, sp * dt / l) : 0;
    const nx = wrapX(a.x + dx * k), ny = a.y + dy * k;
    if (dol || Math.floor(nx) === Math.floor(a.x) && Math.floor(ny) === Math.floor(a.y) || fishWater(F, nx, ny, K)) { a.x = nx; a.y = ny; }
    if (l > 0.02) { const want = Math.atan2(dx, dy); let dyaw = want - a.yaw; dyaw -= Math.round(dyaw / 6.283) * 6.283; a.yaw += dyaw * Math.min(1, dt * (dol ? 2 : 8)); }
    a.ph += dt * (f.scared > 0 ? 22 : dol ? 3 : 9);   // (a fish's tail; a dolphin's flukes)
    if (!dol) { a.z = -a.dz * (f.scared > 0 ? 1.25 : 1); return; }
    this.breath(F, a, dt, p, K);
  },
  // A school's centre: wandering, turning off from the shallows and the land; a scare sends it off away from who came
  school(F, f, dt, q, d, K) {
    if (q && f.scared <= 0 && d < (q.crouch ? K.creep : K.fear)) { f.scared = SCHOOL.scare; f.h = Math.atan2(dxOf(f.cx, q.x), f.cy - q.y) + (Math.random() - 0.5); }
    if ((f.turn -= dt) <= 0) { f.turn = within(SCHOOL.turn); f.h += (Math.random() - 0.5) * 2; f.sp = K.swim * (0.3 + Math.random()); }
    const sp = f.scared > 0 ? K.dart * 0.8 : f.sp, nx = wrapX(f.cx + Math.sin(f.h) * sp * dt), ny = f.cy + Math.cos(f.h) * sp * dt;
    if ((Math.floor(nx) !== Math.floor(f.cx) || Math.floor(ny) !== Math.floor(f.cy)) && !fishWater(F, nx, ny, K)) { f.h += Math.PI * (0.5 + Math.random() * 0.5); return; }
    f.cx = nx; f.cy = ny;
  },
  // A pod's centre: on through the open sea; it turns from the coast, and comes over to a boat near to swim along with it
  pod(F, f, dt, q, d, K) {
    const boat = q && (q.boat || q.aboard) && d < POD.boat ? q : null;
    if (boat) {
      const want = Math.atan2(dxOf(boat.x, f.cx), boat.y - f.cy), dd = distOf(boat.x, boat.y, f.cx, f.cy);
      let dh = want - f.h; dh -= Math.round(dh / 6.283) * 6.283;
      f.h += (dd > POD.alongside ? dh : dh * 0.2 + 0.4) * Math.min(1, dt * 0.8);   // (alongside: it curves round the boat)
      f.sp = Math.min(K.dart, K.swim + dd * 0.08);
    } else if ((f.turn -= dt) <= 0) { f.turn = within(POD.turn); f.h += (Math.random() - 0.5) * 1.2; f.sp = K.swim * (0.7 + Math.random() * 0.6); }
    const nx = wrapX(f.cx + Math.sin(f.h) * f.sp * dt), ny = f.cy + Math.cos(f.h) * f.sp * dt;
    if ((Math.floor(nx / 4) !== Math.floor(f.cx / 4) || Math.floor(ny / 4) !== Math.floor(f.cy / 4)) && F.world.gen.biomeAt(wrapX(nx + Math.sin(f.h) * K.open), ny + Math.cos(f.h) * K.open) !== B.OCEAN) { f.h += 0.8 + Math.random(); return; }
    f.cx = nx; f.cy = ny;
  },
  // A dolphin under the top, and now and then its breath: the back and fin roll over the top, or a leap clear of it
  breath(F, a, dt, p, K) {
    if (a.st === 'swim') {
      a.z += (-a.dz - a.z) * Math.min(1, dt);
      a.pitch *= 1 - Math.min(1, dt * 2);
      if ((a.breathe -= dt) <= 0) { a.st = 'arc'; a.arc = 0; a.jump = Math.random() < POD.jumpP ? 1 : 0; a.arcT = a.jump ? POD.jump : POD.rise; }
      return;
    }
    const was = a.arc;
    a.arc += dt / a.arcT;
    if (a.arc >= 1) { a.st = 'swim'; a.breathe = within(POD.breathe); a.z = -0.4; return; }
    const s = Math.sin(a.arc * Math.PI), top = a.jump ? 1.7 : 0.15;
    a.z = -0.6 + s * (top + 0.6);   // (from under, up through the top and back down)
    a.pitch = Math.cos(a.arc * Math.PI) * (a.jump ? 0.9 : 0.45);
    if (was < 0.5 && a.arc >= 0.5 && (a.jump || Math.random() < K.cry)) call(F, a, p, K, 'dolphin', !!a.jump, 0.45);   // (its blow, and a whistle)
  },
};

// ---------- in the trees ----------
function treeNear(F, x, y, r, not) {
  let best = null, bd = r;
  for (const o of F.world.harvestablesNear(x, y)) {
    if (!TREES[o.kind] || o === not) continue;
    const d = distOf(o.x, o.y, x, y);
    if (d < bd) { bd = d; best = o; }
  }
  return best;
}
// Whether tree o still stands (not felled: still in its chunk's content, by its key; a planted one's key too)
export function standing(F, o) {
  for (const k of F.world.contentFor(Math.floor(o.x / CHUNK), Math.floor(o.y / CHUNK)).objects) if (k === o || (o.key !== undefined && k.key === o.key)) return true;
  return false;
}
// How high a monkey sits in a tree, and how far out from the trunk
function crown(o) {
  if (o.kind === 'palm') return [palmDims(o).H - 0.4, 0.35];
  const d = broadDims(o, 0); return [d.cy + d.Ry * (Math.random() - 0.3) * 0.8, canopyOf(o) * (0.25 + Math.random() * 0.45)];
}
// The way somewhere: up to 5 legs of (x, y, z above the ground, speed) in a.wp, walked in turn
function legs(a) { a.nw = 0; a.iw = 0; }
function leg(a, x, y, z, v) { const i = a.nw++ * 4; a.wp[i] = x; a.wp[i + 1] = y; a.wp[i + 2] = z; a.wp[i + 3] = v; }
// From where it is to a place in tree o (or to the ground at (gx, gy) when o is null), by the trunks and the ground,
// or with a leap when the crowns are near each other
function route(a, K, o, gx, gy, fast) {
  const from = a.tree, k = fast ? 1.6 : 1;
  legs(a);
  if (o && from && a.z > 1 && distOf(o.x, o.y, from.x, from.y) < TROOP.hopR) { const [h, r] = crown(o), s = Math.random() * 6.28; leg(a, wrapX(o.x + Math.cos(s) * r), o.y + Math.sin(s) * r, h, K.leap); a.tree = o; return; }
  if (a.z > 0.05 && from) {   // (in to the trunk on its own side, and down it)
    const s = Math.atan2(a.y - from.y, dxOf(a.x, from.x)), bx = wrapX(from.x + Math.cos(s) * BARK), by = from.y + Math.sin(s) * BARK;
    leg(a, bx, by, a.z, K.climb * k); leg(a, bx, by, 0, K.climb * 1.6 * k);
  }
  if (!o) { leg(a, gx, gy, 0, K.walk * k); a.tree = null; return; }
  const [h, r] = crown(o), s = Math.random() * 6.28, bx = wrapX(o.x + Math.cos(s) * BARK), by = o.y + Math.sin(s) * BARK;
  leg(a, bx, by, 0, K.walk * k); leg(a, bx, by, h, K.climb * k); leg(a, wrapX(o.x + Math.cos(s) * r), o.y + Math.sin(s) * r, h, K.climb);
  a.tree = o;
}
const climb = {
  // A troop in a warm wood's trees near (x, y)
  spawn(F, kind, K, x, y, force) {
    if (!force) {
      if (F.count(kind) >= K.max || !K.biomes.includes(F.world.gen.biomeAt(x, y))) return;
      if (climate(x, y, F.world.gen.seed, C).T < K.warm) return;
    }
    const o = treeNear(F, x, y, force ? 30 : 10);
    if (!o) return;
    const f = { n: 0, tree: o, t: within(TROOP.stay), bold: within(TROOP.bold), scared: 0, sx: 0, sy: 0, gen: 1 }, n = Math.round(within(K.group));
    for (let i = 0; i < n; i++) {
      const [h, r] = crown(o), s = Math.random() * 6.28;
      const a = { id: ++F.n, small: true, kind, mode: K.mode, flock: f, gen: 1, tree: o, x: wrapX(o.x + Math.cos(s) * r), y: o.y + Math.sin(s) * r, z: h, yaw: Math.random() * 6.28, pitch: 0,
        st: 'sit', ph: Math.random() * 6, wp: new Float32Array(20), nw: 0, iw: 0, fidget: within(TROOP.fidget), cry: within(K.cry), delay: 0, carry: null, eat: 0, beg: 0, tries: 0, sz: i ? 0.85 + Math.random() * 0.2 : 1 };
      f.n++; F.list.push(a);
    }
  },
  step(F, a, dt, who, p) {
    const K = SEALIFE[a.kind], f = a.flock, g = F.game, q = F.nearest(a, who), d = F.nd, dn = dt / Math.max(1, f.n);
    if (f.scared > 0) f.scared -= dn;
    if ((f.t -= dn) <= 0) this.moveOn(F, f, K);
    if (f.bold > 0) f.bold -= dn;
    if ((a.cry -= dt) <= 0) { a.cry = within(K.cry) * (f.scared > 0 ? 0.3 : 1); call(F, a, p, K, 'monkey', f.scared > 0, 0.4); }
    if (a.carry && (a.eat -= dt) <= 0) a.carry = null;   // (eaten)
    if (a.tree && (a.chk = (a.chk || Math.random()) - dt) <= 0) { a.chk = 1; if (!standing(F, a.tree)) this.felled(F, a.tree, K, q); }   // (its tree is gone: down and off)
    // (someone comes too near one low down: the whole troop scrambles off up and away, shrieking)
    if (q && f.scared <= 0 && a.st !== 'come' && a.st !== 'beg' && a.z < 2 && d < (q.crouch ? K.creep : K.fear)) { f.scared = 8; f.sx = q.x; f.sy = q.y; f.t = 0; }
    if (a.gen !== f.gen) { a.gen = f.gen; a.delay = Math.random() * 1.2; if (a.st !== 'come' && a.st !== 'beg') { route(a, K, f.tree, a.x, a.y, f.scared > 0); a.st = 'wait'; } }
    if (a.st === 'wait') { if ((a.delay -= dt) <= 0) a.st = 'go'; else return; }
    // (a bold one comes down to an adult holding food)
    if (a.st === 'sit' && f.bold <= 0 && f.scared <= 0 && !a.carry && p && distOf(p.x, p.y, a.x, a.y) < TROOP.beg && this.tempting(g, p)) {
      f.bold = within(TROOP.bold); route(a, K, null, wrapX(p.x + (a.x > p.x ? 1 : -1) * 0.9), p.y, false); a.st = 'come'; a.beg = 15; a.tries = TROOP.tries;
    }
    if (a.st === 'beg') { this.beg(F, a, dt, p, K); return; }
    if (a.st === 'sit') {
      if ((a.fidget -= dt) <= 0) {   // (looking about, scratching, shifting along the bough)
        a.fidget = within(TROOP.fidget); a.yaw += (Math.random() - 0.5) * 2.4;
        if (a.tree && Math.random() < 0.4) { const [h, r] = crown(a.tree), s = Math.random() * 6.28; legs(a); leg(a, wrapX(a.tree.x + Math.cos(s) * r), a.tree.y + Math.sin(s) * r, h, K.climb * 0.6); a.st = 'go'; }
      }
      return;
    }
    this.walk(a, dt);
    if (a.iw >= a.nw) {
      if (a.st === 'come') { a.st = 'beg'; return; }
      if (!a.tree) { route(a, K, f.tree || treeNear(F, a.x, a.y, TROOP.seek), a.x, a.y, true); if (!a.tree) { f.t = 1e9; a.st = 'sit'; } return; }   // (off the ground again)
      a.st = 'sit'; a.pitch = 0;
    }
  },
  // Tree o was felled under them: every monkey of the troop in it (or climbing it) drops to the ground and runs off, away
  // from who is nearest (q), shrieking; the troop then makes for another tree near, if there is one
  felled(F, o, K, q) {
    const f = F.list.find(m => m.tree === o && m.mode === 'climb')?.flock;
    if (!f) return;
    if (f.tree === o || !f.tree) { f.tree = treeNear(F, o.x, o.y, TROOP.seek, o); f.gen++; f.t = within(TROOP.stay); }
    f.scared = 8; f.sx = q ? q.x : o.x; f.sy = q ? q.y : o.y;
    for (const m of F.list) {
      if (m.tree !== o || m.flock !== f) continue;
      const away = Math.atan2(m.y - f.sy, dxOf(m.x, f.sx)) + (Math.random() - 0.5) * 0.8, r = within([1, 1.8]), run = within([8, 13]);
      const gx = wrapX(m.x + Math.cos(away) * r), gy = m.y + Math.sin(away) * r;
      m.tree = null; m.gen = f.gen; m.pitch = 0; m.cry = Math.min(m.cry, Math.random() * 0.8);   // (and soon a shriek)
      legs(m);
      if (m.z > 0.05) leg(m, gx, gy, 0, K.leap * 1.4);   // (a jump down from the bough)
      leg(m, wrapX(gx + Math.cos(away) * run), gy + Math.sin(away) * run, 0, K.walk * 1.6);
      m.st = 'wait'; m.delay = Math.random() * 0.4;
    }
  },
  // Along its legs: a.pitch tells how it holds itself (0 on all fours, up a trunk upright), a.ph its gait
  walk(a, dt) {
    if (a.iw >= a.nw) return;
    const i = a.iw * 4, tx = a.wp[i], ty = a.wp[i + 1], tz = a.wp[i + 2], v = a.wp[i + 3];
    const dx = dxOf(tx, a.x), dy = ty - a.y, dz = tz - a.z, l = Math.hypot(dx, dy), L = Math.hypot(l, dz);
    if (L < 0.05) { a.x = tx; a.y = ty; a.z = tz; a.iw++; return; }
    const k = Math.min(1, v * dt / L);
    a.x = wrapX(a.x + dx * k); a.y += dy * k; a.z += dz * k;
    if (l > 0.05) a.yaw = Math.atan2(dx, dy);
    a.pitch = Math.abs(dz) > l ? 1.3 * Math.sign(dz) : 0;
    a.ph += dt * v * 5;
    if (v >= SEALIFE.monkey.leap && l > 0.2) a.z += Math.sin(Math.max(0, Math.min(1, 1 - l / 7)) * Math.PI) * 0.6 * dt * v;   // (a leap's arc)
  },
  // Holding food, an adult on foot, not busy elsewhere
  tempting(g, p) {
    if (!p || child(p) || p.mount || p.boat || p.aboard || p.swim || p.inside || g.vehicles?.seat || g.dying || g.build?.on) return false;
    const h = g.inv?.held;
    return !!(h && ITEMS[h.id]?.food);
  },
  // Near the one with food: it waits, looks, reaches; now and then it snatches it and is off up a tree to eat it
  beg(F, a, dt, p, K) {
    const f = a.flock, g = F.game;
    if (!p) { this.home(F, a, K, false); return; }
    const d = distOf(p.x, p.y, a.x, a.y);
    a.yaw = Math.atan2(dxOf(p.x, a.x), p.y - a.y); a.pitch = 0;
    if (d > 4 || (a.beg -= dt) <= 0 || f.scared > 0 || !this.tempting(g, p)) { this.home(F, a, K, false); return; }
    if (d > K.steal) { const k = Math.min(1, K.walk * 0.5 * dt / d); a.x = wrapX(a.x + dxOf(p.x, a.x) * k); a.y += (p.y - a.y) * k; a.ph += dt * 6; return; }
    if ((a.tries -= dt) > 0) return;
    a.tries = TROOP.tries;
    if (Math.random() > TROOP.snatchP) return;
    const inv = g.inv, h = inv.held;
    if (!h || child(p)) return;
    const got = inv.take(inv.selected, 1);
    if (!got) return;
    a.carry = got.id; a.eat = within(TROOP.eat);
    g.gather?.float(t('sealife.monkey.stole'), '#f0d8a0');
    call(F, a, p, K, 'monkey', true, 0.6);
    g.onSave?.();
    this.home(F, a, K, true);
  },
  home(F, a, K, fast) { const f = a.flock; route(a, K, f.tree || treeNear(F, a.x, a.y, TROOP.seek), a.x, a.y, fast); a.st = 'go'; a.beg = 0; if (!a.tree) { a.st = 'sit'; f.t = 1e9; } },
  // The troop moves on to another tree (away from who scared it); with none near, it stays on the ground's edge and goes
  moveOn(F, f, K) {
    const o0 = f.tree;
    if (!o0) { f.t = 1e9; return; }
    let ang = f.scared > 0 ? Math.atan2(o0.y - f.sy, dxOf(o0.x, f.sx)) : Math.random() * 6.28, o = null;
    const r = f.scared > 0 ? 14 : within([5, 16]);
    for (let i = 0; i < 3 && !o; i++, ang += (i % 2 ? 1 : -2) * 0.7) o = treeNear(F, wrapX(o0.x + Math.cos(ang) * r), o0.y + Math.sin(ang) * r, 9, o0);
    f.t = within(TROOP.stay);
    if (!o) return;
    f.tree = o; f.gen++;
  },
};

export const MOVES3 = { swim, climb };
