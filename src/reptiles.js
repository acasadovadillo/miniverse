// Crabs, snakes and scorpions (ROADMAP FASE 5 «10 animales»), on the small-fauna base (src/fauna2.js: its SMALL table, its
// list, its spawning round the player) with a movement of their own, 'crawl': low on the ground, short walks and long
// rests, a dash when someone comes near. Drawn by three/reptiles3d.js (through three/fauna3d.js).
//  · Shore crabs on beaches and rocky shores near the water: they scuttle sideways and, when you come close, dash off and
//    dig themselves into the sand (the top of the shell shows). Caught by hand (E): one dug in always, one in the open if you
//    creep up on it or are lucky. It is the item 'cangrejo' (food, cooked in the kitchen like a fish).
//  · Snakes by day in meadows, swamps and the desert, not on snow: a grass snake (harmless) or an asp viper (most in the
//    desert). They slither; near you they hiss. A grass snake then slips away; a viper holds its ground, coiled, and may bite
//    an adult who treads on it: a small bite wound on the foot or the shin (wounds.js).
//  · Scorpions in the desert at night only: they scuttle and, near you, freeze with the tail up; one trodden on may sting
//    an adult (rarely): a small puncture in the foot.
// Only the local player can be bitten or stung, and never a child (nor anyone in a saddle, a boat or a vehicle). Like the
// rest of fauna2 they are each game's own: not world state, not saved, not sent. ?reptiles=0 (opciones.js): none of this.
// On the same walk, for the biomes that had no animal: frogs in the swamp, seals and an arctic fox on the ice and the snowy
// tundra, ibex on the rocky mountain (see their entries below). None of them harms anybody. These four are game, as fauna2's
// rabbit (fauna2.js shot, the bow or a gun): each leaves what its size gives (a frog nothing worth taking; a seal its blubber
// and its hide; a fox its pelt; an ibex the carcass of a wild goat, carry.js, or its meat and hide without the weight).
import { B } from './world/biomes.js';
import { wrapX, dxOf, distOf } from './world/planet.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';
import { HEDGEHOG } from './small3.js';

// The fauna2 SMALL entries (see its legend) and, for these: walk/run (m/s), runTo (m of a dash), rest (s still), guard: holds
// its ground near you instead of fleeing (viper, scorpion), shore: water within this (m), night: [from, to) local hours,
// noSnow, viper: the share of vipers per biome, tread: how near your feet count as treading on it, harm: what it does then
export const REPTILES = {
  crab: { mode: 'crawl', biomes: [B.BEACH, B.ROCKY], shore: 6, hours: [0, 24], max: 6, group: [2, 4], near: [12, 30], gone: 50,
    fear: 4, creep: 1.4, walk: 0.3, run: 2.4, runTo: [2, 4], rest: [2, 7], hide: [10, 25], r: 0.08, sideways: true, catch: 'cangrejo' },
  snake: { mode: 'crawl', biomes: [B.MEADOW, B.SWAMP, B.DESERT], hours: [8, 20], noSnow: true, max: 2, group: [1, 1], near: [14, 34], gone: 55,
    fear: 3, creep: 1.6, walk: 0.22, run: 1.1, runTo: [3, 5], rest: [6, 20], r: 0.1, viper: { [B.MEADOW]: 0.3, [B.SWAMP]: 0.15, [B.DESERT]: 0.8 },
    hiss: true, tread: 0.45, harm: { p: 0.5, wound: 'bite', dmg: 1, zones: ['foot_l', 'foot_r', 'shin_l', 'shin_r'], msg: 'reptiles.viper.bit' } },
  scorpion: { mode: 'crawl', biomes: [B.DESERT], hours: [0, 24], night: [20, 6], max: 3, group: [1, 2], near: [10, 26], gone: 45,
    fear: 1.5, creep: 0.7, walk: 0.25, run: 0.7, runTo: [0.6, 1.2], rest: [3, 9], r: 0.06, guard: true,
    tread: 0.35, harm: { p: 0.2, wound: 'puncture', dmg: 0.6, zones: ['foot_l', 'foot_r'], msg: 'reptiles.scorpion.stung' } },
  // (2026-12-14: the biomes that had none, on the same walk) roam: m of a stroll; gait: how fast its step cycles (per m/s);
  // dive: startled near the water it makes for it and slips in (gone, unless it has a swim; snort: with a snort); call/callR/callAt: a voice now and then (audio.js
  // VOICES: voice, else the kind), at those local hours only; hp, game, drops: as fauna2's rabbit (taken: the line shown, box:
// [half width, height] of what an arrow hits, m); carcass: the prey (hunt.js PREY) whose carcass it leaves, carry.js hunted
  //  · Common frogs by the swamp's pools: they sit, hop a little and plop into the water when you come; they croak at night.
  frog: { mode: 'crawl', biomes: [B.SWAMP], shore: 5, hours: [0, 24], noSnow: true, max: 4, group: [1, 3], near: [10, 26], gone: 45,
    fear: 3, creep: 1.2, walk: 0.15, run: 1.6, runTo: [1, 2.5], rest: [4, 14], r: 0.05, gait: 6, dive: true, call: [5, 15], callR: 30, callAt: [19, 7],
    hp: 1, game: true, drops: [], taken: 'reptiles.frog.taken', box: [0.1, 0.1] },
  //  · Ringed seals hauled out on the ice (or the snowy shore) beside open water: they lie still for long; startled, they
  //    hump to the edge and slide in, and now and then go in unhurried of their own accord (dip: how often, of its rests). A low moan or a snort now and then. swim: in the water it stays (Crawl.swim): v/dash/under,
  //    its speeds (m/s: at the top, scared, dived); deep: how far down it dives, sink: the least worth diving, least: the water it
  //    keeps to (m); stay/up/down: s in the water, at the top and under; fear/creep: as above, from the water; far: m from where it went in
  seal: { mode: 'crawl', biomes: [B.ICE, B.SNOW], shore: 5, hours: [0, 24], max: 3, group: [1, 3], near: [25, 50], gone: 90,
    fear: 14, creep: 8, walk: 0.2, run: 1.3, runTo: [4, 8], rest: [20, 60], roam: [0.5, 1.5], r: 0.5, gait: 5, dive: true, snort: true, dip: 0.25,
    swim: { v: 0.7, dash: 2.2, under: 1.4, deep: 2.2, sink: 0.8, least: 0.45, stay: [60, 150], up: [8, 25], down: [5, 14], fear: 9, creep: 5, far: 25 }, call: [25, 70], callR: 50,
    hp: 6, game: true, drops: [['seal_meat', 1, 3], ['seal_blubber', 2, 4], ['piel', 1, 1], ['hueso', 1, 1]], taken: 'reptiles.seal.taken', box: [0.45, 0.42] },
  //  · An arctic fox, alone, on the ice and the snowy tundra: it trots about nosing the snow and lopes off if you come near.
  arctic_fox: { mode: 'crawl', biomes: [B.ICE, B.SNOW], hours: [0, 24], max: 1, group: [1, 1], near: [20, 45], gone: 80,
    fear: 16, creep: 8, walk: 0.7, run: 5.5, runTo: [10, 18], rest: [4, 12], roam: [2, 6], r: 0.2, gait: 2.5, call: [40, 120], callR: 60, voice: 'zorro', callAt: [19, 7],
    hp: 2, game: true, drops: [['piel', 1, 1]], taken: 'reptiles.arctic_fox.taken', box: [0.2, 0.42] },
  //  · Iberian ibex on the rocky mountain, a small herd by day: they browse step by step and, wary, bound off up the rock.
  ibex: { mode: 'crawl', biomes: [B.ROCKY], hours: [5, 21], max: 4, group: [2, 4], near: [30, 60], gone: 110,
    fear: 22, creep: 12, walk: 0.5, run: 4.5, runTo: [12, 20], rest: [6, 20], roam: [1, 5], r: 0.4, gait: 2.5,
    hp: 6, game: true, drops: [['carne_cabra', 1, 3], ['piel', 1, 1], ['hueso', 1, 1]], carcass: 'cabra', taken: 'reptiles.ibex.taken', box: [0.4, 1.05] },
};
if (!apagada('small3')) REPTILES.hedgehog = HEDGEHOG;   // (by night, in meadows and wood edges: src/small3.js)
const REACH = 1.5;      // (m: a crab within hand's reach)
const HISS_R = 14;      // (m: a hiss is heard this far)
const TREAD_CD = 8;     // (s before the same one may bite again)
const within = ([a, b]) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const child = p => !!(p && (p.kid || p.child || p.look?.child || p.look?.age === 'child'));
const ROAM = [0.5, 2.5];   // (m: a stroll, unless the kind says otherwise)
const HAUL = [B.ICE, B.SNOW, B.BEACH, B.ROCKY];   // (where a seal hauls out)
const clamp = (v, m) => Math.max(-m, Math.min(m, v));
const inHours = (h, [a, b]) => (a <= b ? h >= a && h < b : h >= a || h < b);

export class Crawl {
  constructor(F) { this.F = F; }
  get game() { return this.F.game; }
  night(K) { const h = this.game.days?.localHour ?? 12; return h >= K.night[0] || h < K.night[1]; }
  shore(x, y, r) {
    const w = this.F.world;
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, d = i & 1 ? r : r * 0.5; if (w.water(wrapX(x + Math.cos(a) * d), y + Math.sin(a) * d)) return true; }
    return false;
  }
  // A few of a kind round (x, y), if the place and the hour suit it (force: the console's, at any hour)
  spawn(kind, K, x, y, force = false) {
    const F = this.F, g = this.game, b = F.world.gen.biomeAt(x, y);
    if (!force && K.night && !this.night(K)) return;
    if (K.noSnow && g.days?.info?.snow) return;
    if (!K.biomes.includes(b) || !F.free(x, y, K.r + 0.2) || (K.shore && !this.shore(x, y, K.shore))) return;
    const n = Math.round(within(K.group));
    for (let i = 0; i < n; i++) {
      const ax = wrapX(x + (Math.random() - 0.5) * 3), ay = y + (Math.random() - 0.5) * 3;
      if (!F.free(ax, ay, K.r)) continue;
      F.list.push({ id: ++F.n, small: true, kind, mode: 'crawl', x: ax, y: ay, z: 0, yaw: Math.random() * 6.28, st: 'rest', wait: within(K.rest), tx: ax, ty: ay,
        ph: Math.random() * 6, run: 0, cd: 0, hissT: 0, hp: K.hp || 0, cry: K.call ? within(K.call) : 0, viper: !!K.viper && Math.random() < (K.viper[b] || 0) });
    }
  }

  // One step; true: it is gone (a night one back under its stone by day, unseen)
  step(a, dt, who, p) {
    const F = this.F, K = REPTILES[a.kind], q = F.nearest(a, who), d = F.nd;
    if (K.night && d > 25 && !this.night(K)) return true;
    if (a.cd > 0) a.cd -= dt;
    if (a.hissT > 0) a.hissT -= dt;
    if (K.call && (a.cry -= dt) <= 0) { a.cry = within(K.call); if (a.st !== 'dive' && (!K.callAt || inHours(this.game.days?.localHour ?? 12, K.callAt))) this.call(a, p, K, false); }
    if (a.sea) { this.swim(a, dt, who, q, d, p, K); return false; }
    const near = !!q && d < (q.crouch ? K.creep : K.fear);
    if (a.st === 'hide') {   // (dug into the sand: it comes out when nobody is near)
      a.z = Math.max(-0.045, a.z - dt * 0.12);
      if ((a.wait -= dt) <= 0 && (!q || d > K.fear * 1.5)) { a.st = 'rest'; a.z = 0; a.wait = within(K.rest); }
      return false;
    }
    if (near && a.st !== 'run' && a.st !== 'guard') {
      if (K.hiss && a.hissT <= 0) { a.hissT = within([4, 7]); this.hiss(a, p); }
      if (K.guard || a.viper) { a.st = 'guard'; a.wait = within([2, 4]); }
      else if (!K.dive || !this.toWater(a, K)) this.flee(a, q, K);
      else if (K.snort) this.call(a, p, K, true);   // (a seal snorts as it goes)
    }
    if (K.harm) this.tread(a, K, p);
    if (a.st === 'guard') {   // (coiled, or the tail up, facing whoever it is)
      if (q) a.yaw = Math.atan2(dxOf(q.x, a.x), q.y - a.y);
      if (near) { a.wait = Math.max(a.wait, 1.5); if (K.hiss && a.hissT <= 0) { a.hissT = within([4, 7]); this.hiss(a, p); } }
      else if ((a.wait -= dt) <= 0) this.flee(a, q, K, 1);   // (and then it slides away, unhurried)
      return false;
    }
    if (a.st === 'rest') {
      if ((a.wait -= dt) > 0) return false;
      if (K.dip && Math.random() < K.dip && this.toWater(a, K, true)) return false;   // (a seal off for a swim, nobody about)
      const ang = Math.random() * 6.28, r = within(K.roam || ROAM), x = wrapX(a.x + Math.cos(ang) * r), y = a.y + Math.sin(ang) * r;
      if (!F.free(x, y, K.r) || (K.shore && !this.shore(x, y, K.shore))) { a.wait = 1; return false; }
      a.st = 'walk'; a.tx = x; a.ty = y;
    }
    const run = a.st === 'run', sp = run ? (a.slow ? K.walk * 1.6 : K.run) : a.wet ? K.walk * 2 : K.walk, dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy);
    a.ph += dt * sp * (K.gait || 14);
    if (run && (a.run -= dt) <= 0) { this.stop(a, K); return false; }
    if (l < 0.08) { if (run) this.stop(a, K); else { a.st = 'rest'; a.wet = 0; a.wait = within(K.rest); } return false; }
    const k = Math.min(1, sp * dt / l), nx = wrapX(a.x + dx * k), ny = a.y + dy * k;
    a.yaw = Math.atan2(dx, dy) + (K.sideways ? Math.PI / 2 : 0);   // (a crab goes sideways)
    const tile = Math.floor(nx) !== Math.floor(a.x) || Math.floor(ny) !== Math.floor(a.y);
    if (tile && !F.free(nx, ny, K.r)) {
      if (a.wet && F.world.water(nx, ny)) { this.splash(a, p, K); if (!K.swim) return true; this.enter(a, nx, ny, K, !run); return false; }   // (into the water: gone, or swimming)
      if (run) this.stop(a, K); else { a.st = 'rest'; a.wet = 0; a.wait = within(K.rest); } return false; }
    a.x = nx; a.y = ny;
    return false;
  }
  // The end of a dash: a crab digs in, the rest lie still
  stop(a, K) {
    a.slow = a.wet = 0;
    if (K.hide) { a.st = 'hide'; a.wait = within(K.hide); } else { a.st = 'rest'; a.wait = within(K.rest); }
  }
  // Hit but not down (fauna2.js shot): a diver makes for the water, the rest run from whoever shot it
  hit(a, q, K) { if (a.sea) this.bolt(a, q); else if (!K.dive || !this.toWater(a, K)) this.flee(a, q, K); }
  flee(a, q, K, slow = 0) {
    let ang = (q ? Math.atan2(a.y - q.y, dxOf(a.x, q.x)) : Math.random() * 6.28) + (Math.random() - 0.5) * 0.8;
    const r = within(K.runTo);
    for (let i = 0; i < 4; i++, ang += Math.PI / 2) {
      const x = wrapX(a.x + Math.cos(ang) * r), y = a.y + Math.sin(ang) * r;
      if (this.F.free(x, y, K.r)) { a.tx = x; a.ty = y; break; }
    }
    a.st = 'run'; a.slow = slow; a.wet = 0; a.run = r / (slow ? K.walk * 1.6 : K.run) + 0.5;
  }
  // A diver's dash for the water near (frogs, seals): the nearest open water within its shore, false if there is none.
  // calm: at its own pace (a walk), and only to water close by
  toWater(a, K, calm = false) {
    const w = this.F.world, R = K.shore + (K.swim && !calm ? 4 : 0);   // (a swimmer: water deep enough to swim in)
    for (let d = 1; d <= R; d++) for (let i = 0; i < 8; i++) {
      const ang = i * Math.PI / 4, x = wrapX(a.x + Math.cos(ang) * d), y = a.y + Math.sin(ang) * d;
      if (!w.water(x, y) || (K.swim && !this.sea(x, y, K.swim.least))) continue;
      a.tx = wrapX(a.x + Math.cos(ang) * (d + 1)); a.ty = a.y + Math.sin(ang) * (d + 1);
      a.st = calm ? 'walk' : 'run'; a.slow = 0; a.wet = 1; a.run = (d + 1) / K.run + 1;
      return true;
    }
    return false;
  }
  // ---------- in the water (a seal) ----------
  // The same record, marked sea: st 'swim' (at the top, only its back and head out: z 0, three/engine.js groundY being 0.3 m
  // under the water there), 'dive' (z down to -deep) and 'out' (making for a place to haul out, tx, ty). h: where it heads,
  // yaw following; wait: s to the next change; stay: s before it wants out; dep: the water's depth there (looked at per tile)
  // (calm: it went in of its own accord, unhurried)
  enter(a, x, y, K, calm = false) {
    a.hx = a.x; a.hy = a.y;   // (the edge it left: it keeps near, and may come back out there)
    a.x = x; a.y = y; a.sea = 1; a.st = 'swim'; a.slow = a.wet = a.z = a.pitch = a.look = a.blow = a.wake = 0;
    a.h = a.yaw; a.sp = calm ? K.swim.v : K.run; a.fast = calm ? 0 : 4; a.wait = within([1.5, 4]); a.stay = within(K.swim.stay); a.dep = this.F.world.waterDepth(x, y);
  }
  // Whether it can swim at (x, y): open water of the world's (not dug, nothing built over it) at least so deep
  sea(x, y, least) {
    const w = this.F.world;
    return !!w.natWater(x, y) && w.digH(Math.floor(x), Math.floor(y)) === null && !this.game.wildlife?.built?.(x, y, 0) && (!least || w.waterDepth(x, y) >= least);
  }
  // Scared or hit in the water: off away from q, fast, and under as soon as it is deep enough
  bolt(a, q) {
    if (q) a.h = Math.atan2(dxOf(a.x, q.x), a.y - q.y);
    a.fast = 4; a.stay = Math.max(a.stay, 25); a.look = 0;
    if (a.st !== 'dive') { a.st = 'swim'; a.wait = 0; } else a.wait = Math.max(a.wait, 4);
  }
  swim(a, dt, who, q, d, p, K) {
    const S = K.swim, F = this.F, low = Math.max(0, Math.min(S.deep, a.dep - 0.4)), seen = p && distOf(p.x, p.y, a.x, a.y) < 45;
    a.stay -= dt; a.wait -= dt; a.look -= dt;
    if (a.fast > 0) a.fast -= dt;
    if (q && a.st !== 'dive' && (a.fast <= 0 || a.st === 'out') && d < (q.crouch ? S.creep : S.fear)) this.bolt(a, q);
    if (a.wait <= 0) {
      if (a.st === 'dive') { a.st = 'swim'; a.wait = within(S.up); a.blow = 1; }
      else if (a.st === 'out') { a.st = 'swim'; a.wait = 2; a.stay = 10; }   // (it did not get there: another try later)
      else if (low >= S.sink) { a.st = 'dive'; a.wait = within(S.down); if (seen) this.ripple(a, 1.1, 0.5); }
      else a.wait = 1;   // (too shallow to dive)
    }
    // (down and up, the nose first; as it comes up, its breath)
    const vz = clamp(((a.st === 'dive' ? -low : 0) - a.z) * 1.5, 0.8);
    a.z = Math.min(0, a.z + vz * dt);
    a.pitch += (-0.06 - vz * 0.7 - a.pitch) * Math.min(1, dt * 3);
    if (a.blow && a.z > -0.12) { a.blow = 0; if (seen) this.ripple(a, 1.1, 0.5); this.call(a, p, K, true); }
    if (seen && a.z > -0.12 && (a.wake -= dt) <= 0) { a.wake = 1.6; this.ripple(a, 0.8, 0.25); }
    // (where to: wandering about near where it went in, turning off from the land and the shallows; or out)
    if (a.look <= 0) {
      a.look = 0.5;
      if (a.st === 'swim' && a.stay <= 0) this.haul(a, K, who);
      if (a.st === 'out') a.h = Math.atan2(dxOf(a.tx, a.x), a.ty - a.y);
      else {
        if (a.fast <= 0) { if (distOf(a.hx, a.hy, a.x, a.y) > S.far) a.h = Math.atan2(dxOf(a.hx, a.x), a.hy - a.y); else a.h += (Math.random() - 0.5) * 0.6; }
        this.steer(a, S);
      }
    }
    let dh = a.h - a.yaw; dh -= Math.round(dh / (Math.PI * 2)) * Math.PI * 2;
    a.yaw += clamp(dh, dt * (a.fast > 0 ? 2.5 : 1.2));
    a.sp += ((a.fast > 0 ? S.dash : a.st === 'dive' ? S.under : S.v) - a.sp) * Math.min(1, dt * 1.5);
    a.ph += dt * (2 + a.sp * 2);
    const nx = wrapX(a.x + Math.sin(a.yaw) * a.sp * dt), ny = a.y + Math.cos(a.yaw) * a.sp * dt;
    if (Math.floor(nx) !== Math.floor(a.x) || Math.floor(ny) !== Math.floor(a.y)) {
      if (!this.sea(nx, ny, 0)) {
        if (a.st === 'out' && F.free(nx, ny, K.r)) this.land(a, nx, ny, K, seen);
        return;   // (against the edge: it turns, and goes on when the way is clear)
      }
      a.dep = Math.min(F.world.waterDepth(nx, ny), F.world.waterDepth(wrapX(nx + Math.sin(a.yaw) * 1.5), ny + Math.cos(a.yaw) * 1.5));   // (and just ahead: it rises with the bed)
    }
    a.x = nx; a.y = ny;
  }
  // Its heading, turned the least that has water to swim in ahead (a little pool: as far as it goes)
  steer(a, S) {
    for (let r = 2.5; r > 1; r -= 1.3) for (let i = 0; i < 8; i++) {
      const h = a.h + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * Math.PI / 4;
      if (this.sea(wrapX(a.x + Math.sin(h) * r), a.y + Math.cos(h) * r, S.least)) { a.h = h; return; }
    }
    a.h += Math.PI / 2;
  }
  // Enough of the water: the nearest ice, snow, rock or beach with nobody about (else where it went in), or it waits a while
  haul(a, K, who) {
    const F = this.F, gap = K.fear + 3, a0 = Math.random() * 6.28;
    a.stay = 15;
    for (let d = 2; d <= 14; d += 1.5) for (let i = 0; i < 8; i++) {
      const ang = a0 + i * Math.PI / 4, x = wrapX(a.x + Math.cos(ang) * d), y = a.y + Math.sin(ang) * d;
      if (F.free(x, y, K.r + 0.2) && HAUL.includes(F.world.gen.biomeAt(x, y)) && F.far(x, y, gap, who)) { a.tx = x; a.ty = y; a.st = 'out'; a.wait = 40; return; }
    }
    if (F.far(a.hx, a.hy, gap, who)) { a.tx = a.hx; a.ty = a.hy; a.st = 'out'; a.wait = 60; }
  }
  // Up onto the edge at (x, y), and a little way in to lie down
  land(a, x, y, K, seen) {
    if (seen) { this.ripple(a, 1.2, 0.5); this.game.gather?.splash?.(a.x, a.y, 6); }
    a.x = x; a.y = y; a.sea = a.z = a.pitch = 0; a.st = 'walk';
    a.tx = wrapX(x + Math.sin(a.yaw) * 1.6); a.ty = y + Math.cos(a.yaw) * 1.6;
  }
  ripple(a, size, k) { this.game.view3d?.fx?.rippleAt?.(a.x, a.y, size, k); }
  // It slips into the water: a plop (a frog's) or a heavier splash (a seal's), heard near enough
  splash(a, p, K) {
    if (!p) return;
    const d = distOf(p.x, p.y, a.x, a.y);
    if (K.swim && d < 45) { this.game.gather?.splash?.(a.x, a.y, 10, 1.2); this.ripple(a, 1.4, 0.6); }
    if (d < 20) Audio.noiseHit?.(K.r > 0.2 ? 900 : 2200, K.r > 0.2 ? 0.35 : 0.12, 0.2 * (1 - d / 20), 'lowpass');
  }
  // Its call, heard near enough (the panning as the wild ones': wildlife.js panOf)
  call(a, p, K, scared) {
    if (!p) return;
    const d = distOf(p.x, p.y, a.x, a.y);
    if (d > K.callR) return;
    const g = this.game, inside = !!(g.indoors || p.inside || g.underRoof), pan = g.wildlife?.panOf ? g.wildlife.panOf(p, a.x, a.y) : 0;
    Audio.animal?.(K.voice || a.kind, pan, 0.5 * Math.pow(1 - d / K.callR, 1.3) * (inside ? 0.35 : 1), scared);
  }
  // The local player's feet on it: a viper may bite, a scorpion may sting (an adult on foot only)
  tread(a, K, p) {
    const g = this.game;
    if (a.cd > 0 || a.st === 'hide' || !p || p.mount || p.swim || p.boat || p.aboard || p.inside || g.vehicles?.seat || (p.z || 0) > 0.3) return;
    if (distOf(p.x, p.y, a.x, a.y) > K.tread) return;
    a.cd = TREAD_CD;
    if (a.kind === 'snake' && !a.viper) { this.flee(a, p, K); return; }   // (a grass snake only slips away)
    if (Math.random() < K.harm.p) this.hurt(K.harm);
    this.flee(a, p, K, 1);
  }
  hurt(H) {
    const g = this.game, p = g.player, C = g.combat;
    if (!C?.wounds || !C.survival || g.dying || child(p)) return;
    C.wounds.add(pick(H.zones), H.wound, H.dmg);
    C.sync();
    g.flashHurt = g.time + 0.2;
    Audio.noiseHit?.(200, 0.12, 0.3);
    g.gather?.float(t(H.msg), '#ffb0a0');
    if (C.hp <= 0) C.die(t(H.msg));
  }
  // A snake's hiss, heard near enough (its own voice in audio.js: short sharp puffs; a viper's harder)
  hiss(a, p) {
    if (!p) return;
    const d = distOf(p.x, p.y, a.x, a.y);
    if (d > HISS_R) return;
    const g = this.game, pan = g.wildlife?.panOf ? g.wildlife.panOf(p, a.x, a.y) : 0;
    Audio.animal?.('snake', pan, 0.4 * Math.pow(1 - d / HISS_R, 1.2), !!a.viper);
  }

  // ---------- catching a crab by hand ----------
  crabNear(p) {
    let best = null, bd = REACH;
    for (const a of this.F.list) if (a.kind === 'crab') { const d = distOf(p.x, p.y, a.x, a.y); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  offer(a) { return { text: t(a.st === 'hide' ? 'reptiles.crab.dig' : 'reptiles.crab.catch'), run: () => this.grab(a) }; }
  interact(p, sc) {
    if (sc !== this.F.world || p.swim || p.mount || p.boat || p.aboard) return null;
    const a = this.crabNear(p);
    return a && this.offer(a);
  }
  aimables(p, sc, box) {
    if (sc !== this.F.world || p.swim || p.mount) return null;
    let out = null;
    for (const a of this.F.list) if (a.kind === 'crab' && distOf(p.x, p.y, a.x, a.y) < REACH + 1) (out ||= []).push({ kind: 'sys', box: box(a.x, a.y, 0.14, 0.14, -0.05, 0.12), act: () => this.offer(a) });
    return out;
  }
  grab(a) {
    const F = this.F, g = this.game, p = g.player, i = F.list.indexOf(a);
    if (i < 0 || !p || distOf(p.x, p.y, a.x, a.y) > REACH + 0.5) return;
    if (g.gather) { g.gather.swing = 0.25; g.gather.swingItem = null; }
    const hidden = a.st === 'hide', still = a.st === 'rest' || a.st === 'walk';
    if (!hidden && Math.random() > (p.crouch && still ? 0.85 : still ? 0.45 : 0.15)) {
      this.flee(a, p, REPTILES.crab);
      g.gather?.float(t('reptiles.crab.escaped'), '#e8d8b0');
      return;
    }
    F.drop(i);
    const id = REPTILES.crab.catch, left = g.inv?.add(id, 1) ?? 1;
    if (left > 0) g.gather?.spawnDrops({ x: a.x, y: a.y }, { drops: [[id, 1, 1]] });
    if (hidden) g.gather?.chips?.(a.x, a.y, 'dirt', 6);
    g.gather?.float(t('reptiles.crab.caught'), '#e8d8b0');
    Audio.blip?.();
    g.onSave?.();
  }
}
