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
  // dive: startled near the water it makes for it and slips in (gone; snort: with a snort); call/callR/callAt: a voice now and then (audio.js
  // VOICES: voice, else the kind), at those local hours only; hp, game, drops: as fauna2's rabbit (taken: the line shown, box:
// [half width, height] of what an arrow hits, m); carcass: the prey (hunt.js PREY) whose carcass it leaves, carry.js hunted
  //  · Common frogs by the swamp's pools: they sit, hop a little and plop into the water when you come; they croak at night.
  frog: { mode: 'crawl', biomes: [B.SWAMP], shore: 5, hours: [0, 24], noSnow: true, max: 4, group: [1, 3], near: [10, 26], gone: 45,
    fear: 3, creep: 1.2, walk: 0.15, run: 1.6, runTo: [1, 2.5], rest: [4, 14], r: 0.05, gait: 6, dive: true, call: [5, 15], callR: 30, callAt: [19, 7],
    hp: 1, game: true, drops: [], taken: 'reptiles.frog.taken', box: [0.1, 0.1] },
  //  · Ringed seals hauled out on the ice (or the snowy shore) beside open water: they lie still for long; startled, they
  //    hump to the edge and slide in. A low moan or a snort now and then.
  seal: { mode: 'crawl', biomes: [B.ICE, B.SNOW], shore: 5, hours: [0, 24], max: 3, group: [1, 3], near: [25, 50], gone: 90,
    fear: 14, creep: 8, walk: 0.2, run: 1.3, runTo: [4, 8], rest: [20, 60], roam: [0.5, 1.5], r: 0.5, gait: 5, dive: true, snort: true, call: [25, 70], callR: 50,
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
const REACH = 1.5;      // (m: a crab within hand's reach)
const HISS_R = 14;      // (m: a hiss is heard this far)
const TREAD_CD = 8;     // (s before the same one may bite again)
const within = ([a, b]) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const child = p => !!(p && (p.kid || p.child || p.look?.child || p.look?.age === 'child'));
const ROAM = [0.5, 2.5];   // (m: a stroll, unless the kind says otherwise)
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
    if (K.call && (a.cry -= dt) <= 0) { a.cry = within(K.call); if (!K.callAt || inHours(this.game.days?.localHour ?? 12, K.callAt)) this.call(a, p, K, false); }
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
      const ang = Math.random() * 6.28, r = within(K.roam || ROAM), x = wrapX(a.x + Math.cos(ang) * r), y = a.y + Math.sin(ang) * r;
      if (!F.free(x, y, K.r) || (K.shore && !this.shore(x, y, K.shore))) { a.wait = 1; return false; }
      a.st = 'walk'; a.tx = x; a.ty = y;
    }
    const run = a.st === 'run', sp = run ? (a.slow ? K.walk * 1.6 : K.run) : K.walk, dx = dxOf(a.tx, a.x), dy = a.ty - a.y, l = Math.hypot(dx, dy);
    a.ph += dt * sp * (K.gait || 14);
    if (run && (a.run -= dt) <= 0) { this.stop(a, K); return false; }
    if (l < 0.08) { if (run) this.stop(a, K); else { a.st = 'rest'; a.wait = within(K.rest); } return false; }
    const k = Math.min(1, sp * dt / l), nx = wrapX(a.x + dx * k), ny = a.y + dy * k;
    a.yaw = Math.atan2(dx, dy) + (K.sideways ? Math.PI / 2 : 0);   // (a crab goes sideways)
    const tile = Math.floor(nx) !== Math.floor(a.x) || Math.floor(ny) !== Math.floor(a.y);
    if (tile && !F.free(nx, ny, K.r)) {
      if (run && a.wet && F.world.water(nx, ny)) { this.splash(a, p, K); return true; }   // (into the water: gone)
      if (run) this.stop(a, K); else { a.st = 'rest'; a.wait = within(K.rest); } return false; }
    a.x = nx; a.y = ny;
    return false;
  }
  // The end of a dash: a crab digs in, the rest lie still
  stop(a, K) {
    a.slow = a.wet = 0;
    if (K.hide) { a.st = 'hide'; a.wait = within(K.hide); } else { a.st = 'rest'; a.wait = within(K.rest); }
  }
  // Hit but not down (fauna2.js shot): a diver makes for the water, the rest run from whoever shot it
  hit(a, q, K) { if (!K.dive || !this.toWater(a, K)) this.flee(a, q, K); }
  flee(a, q, K, slow = 0) {
    let ang = (q ? Math.atan2(a.y - q.y, dxOf(a.x, q.x)) : Math.random() * 6.28) + (Math.random() - 0.5) * 0.8;
    const r = within(K.runTo);
    for (let i = 0; i < 4; i++, ang += Math.PI / 2) {
      const x = wrapX(a.x + Math.cos(ang) * r), y = a.y + Math.sin(ang) * r;
      if (this.F.free(x, y, K.r)) { a.tx = x; a.ty = y; break; }
    }
    a.st = 'run'; a.slow = slow; a.wet = 0; a.run = r / (slow ? K.walk * 1.6 : K.run) + 0.5;
  }
  // A diver's dash for the water near (frogs, seals): the nearest open water within its shore, false if there is none
  toWater(a, K) {
    const w = this.F.world;
    for (let d = 1; d <= K.shore; d++) for (let i = 0; i < 8; i++) {
      const ang = i * Math.PI / 4, x = wrapX(a.x + Math.cos(ang) * d), y = a.y + Math.sin(ang) * d;
      if (!w.water(x, y)) continue;
      a.tx = wrapX(a.x + Math.cos(ang) * (d + 1)); a.ty = a.y + Math.sin(ang) * (d + 1);
      a.st = 'run'; a.slow = 0; a.wet = 1; a.run = (d + 1) / K.run + 1;
      return true;
    }
    return false;
  }
  // It slips into the water: a plop (a frog's) or a heavier splash (a seal's), heard near enough
  splash(a, p, K) {
    if (!p) return;
    const d = distOf(p.x, p.y, a.x, a.y);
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
