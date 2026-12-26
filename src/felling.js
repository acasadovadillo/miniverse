// Felling a tree as it goes (the user, 2026-12-26: «Quiero que la tala de árboles sea realista»; before, it vanished at the last
// blow and its log was there). The axe opens a notch on the side it is cut from, deeper at each blow (cuts; drawn by
// three/felling3d.js); a thicker tree takes more blows (blowsFor). At the last one it creaks, tips over away from whoever
// cuts it (or to one side, if there is something built there), gathers speed as a falling pole does, hits the ground, bounces
// a little and its butt slips off the stump; its log and what it bore are there when it lies (done), and the tree fades away.
// Its stump stays, saved in its chunk (d.stumps, world/scenes.js), one stands on it, and three more blows take it out.
// The tree is out of the world from the last blow (nobody else can cut it, nothing bumps into it); only what it leaves waits
// for the fall, FALL_S at most, and it is given at once if the game is saved or the scene left meanwhile (flush).
// In a shared game the others see it fall too (live.js 'fell'). ?tala=0: as before
import { dxOf } from './world/planet.js';
import { ageOf, broadDims, pineDims, palmDims } from './world/treedims.js';
import { Audio } from './audio.js';
import { apagada } from './opciones.js';

export const FELL = { on: !apagada('tala') };   // (the in-game tests turn it off, but for its own: what is left is there at once)
export const FELL_TREES = new Set(['oak', 'pine', 'snowPine', 'fruit', 'pear', 'cherry', 'swampTree', 'palm']);
export const CUT_H = 0.78;              // m over the ground the axe bites (three/toolpose3d.js chop), and the stump's height
export const CUT_K = 0.72;              // how far through the trunk the notch is when it gives way
const CRACK_S = 0.55, LEAN0 = 0.035;    // s it creaks before it goes, and how far it leans by then (rad)
const FALL_S = 6, SLIP_S = 0.55;        // (s: nothing takes longer to come down; its butt slipping off the stump)
export const LIE_S = 3.2, GONE_S = 1.4; // s it lies there, and s it takes to fade
const G = 9.8, SEEN = 90;               // (SEEN: m another player's fall is shown from)
const AROUND = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05];   // rad off straight away it may go, to miss what is built

// How many blows it takes, by its age (treedims.js): a young one 4, a grown one 5, an old one 6; a palm 4
export const blowsFor = o => (o.kind === 'palm' ? 4 : { 0.75: 4, 1: 5, 1.25: 6 }[ageOf(o)] || Math.max(3, Math.round(5 * ageOf(o))));
export const heightOf = o => (o.kind === 'palm' ? palmDims(o).H : o.kind === 'pine' || o.kind === 'snowPine' ? pineDims(o).H : broadDims(o, 0).H);

export class Felling {
  constructor(game) { this.game = game; this.cuts = new Map(); this.falls = []; }
  reset() { this.cuts.clear(); this.falls.length = 0; }
  save() {}
  takes(o) { const g = this.game; return FELL.on && FELL_TREES.has(o?.kind) && g.scene === g.world; }
  // A blow that has not brought it down: k, how far it is (0 to 1); (dx, dy) from the trunk to whoever cuts it. The notch stays on
  // the side it was begun
  cut(o, k, dx, dy) {
    let c = this.cuts.get(o.key);
    if (!c) this.cuts.set(o.key, (c = { o, dx, dy }));
    c.o = o; c.k = k; c.at = this.game.time;
    if (this.cuts.size > 4) this.cuts.delete(this.cuts.keys().next().value);
    return c;
  }
  // Which way it falls, from its notch: straight away, or the nearest side with nothing built where it would lie
  wayOf(o, dx, dy, L) {
    const w = this.game.world, base = Math.atan2(dy, dx);
    let best = base, least = Infinity;
    for (const q of AROUND) {
      const a = base + q; let n = 0;
      for (let d = 1.2; d < L; d += 0.8) { const x = Math.floor(o.x + Math.cos(a) * d), y = Math.floor(o.y + Math.sin(a) * d); if (w.at('placed', x, y) || w.at('roof', x, y)) n++; }
      if (n < least) { least = n; best = a; }
      if (!n) break;
    }
    return best;
  }
  // The last blow: it goes down. done(way): what it leaves, once it is down ([x, y] of the way it fell)
  fell(o, dx, dy, done) {
    const c = this.cuts.get(o.key), nx = c?.dx ?? dx, ny = c?.dy ?? dy, a = this.wayOf(o, -nx, -ny, heightOf(o));
    this.cuts.delete(o.key);
    const f = this.start(o, a, nx, ny, done), g = this.game;
    if (g.live?.joined) g.live.net?.send({ t: 'fell', k: o.kind, x: o.x, y: o.y, key: o.key, g: o.age, l: o.look, a: +a.toFixed(3), n: +Math.atan2(ny, nx).toFixed(3) });
    return f;
  }
  start(o, a, nx, ny, done) {
    const w = this.game.world, L = heightOf(o), dx = Math.cos(a), dy = Math.sin(a), g0 = w.surfaceAt(o.x, o.y), reach = L * 0.72, g1 = w.surfaceAt(o.x + dx * reach, o.y + dy * reach);
    // (it comes to rest on its crown, pressed flat to a third of its half: with its butt still on the stump, and then on the ground)
    const soft = L * (o.kind === 'palm' ? 0.02 : 0.085), rest = up => Math.PI / 2 + Math.max(-0.5, Math.min(0.6, Math.asin(Math.max(-1, Math.min(1, (up + g0 - g1 - soft) / reach)))));
    const f = { o, a, dx, dy, nx, ny, L, done, t: 0, lean: 0, w: 0, end: rest(CUT_H), flat: rest(0.16), slip: 0, down: 0, phase: 'crack' };
    this.falls.push(f);
    this.sound('creak', o);
    return f;
  }
  // Another player's tree comes down (live.js 'fell'): seen, and nothing else (what it leaves is theirs)
  heard(m) {
    const g = this.game, p = g.player;
    if (!FELL.on || !p || g.scene !== g.world || !FELL_TREES.has(m.k) || ![m.x, m.y, m.a, m.n].every(Number.isFinite) || Math.hypot(dxOf(m.x, p.x), m.y - p.y) > SEEN || this.falls.length > 6) return;
    const o = { kind: m.k, x: m.x, y: m.y, key: String(m.key).slice(0, 60) };
    if (Number.isFinite(m.g) && m.g > 0 && m.g < 3) o.age = m.g;
    if (typeof m.l === 'string' && m.l.length < 3) o.look = m.l;
    this.cuts.delete(o.key);
    this.start(o, m.a, Math.cos(m.n), Math.sin(m.n), null);
  }
  update(dt) {
    const g = this.game;
    if (g.scene !== g.world) { if (this.falls.length || this.cuts.size) { this.flush(); this.reset(); } return; }
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i];
      f.t += dt;
      if (f.phase === 'crack') {
        const u = Math.min(1, f.t / CRACK_S); f.lean = LEAN0 * u * u;
        if (u >= 1 && !(f.waits?.() && f.t < CRACK_S + 0.8)) { f.phase = 'fall'; f.w = 0.09; }
      } else if (f.phase === 'fall') {
        // (a pole turning on its foot: 3 g / 2 L · sin; in small steps, the same at any frame rate)
        for (let s = Math.ceil(dt / 0.01), h = dt / s; s > 0; s--) { f.w += 1.5 * G / f.L * Math.sin(Math.min(Math.PI / 2, f.lean)) * h; f.lean += f.w * h; }
        if (f.lean > 0.5 && !f.rushed) { f.rushed = true; this.sound('rush', f.o); }
        if (f.lean >= f.end || f.t > FALL_S) this.land(f);
      } else {
        f.down += dt;
        // (a bounce or two on its branches, and its butt slipping off the stump, forward and down)
        if (f.w || f.lean < f.end) { f.w += 14 * dt; f.lean += f.w * dt; if (f.lean >= f.end) { f.lean = f.end; f.w = f.w > 0.35 ? -f.w * 0.3 : 0; } }
        f.slip = Math.max(0, Math.min(1, (f.down - 0.12) / SLIP_S)); f.slip *= f.slip;
        if (f.down > LIE_S + GONE_S) this.falls.splice(i, 1);
      }
    }
  }
  land(f) {
    const G_ = this.game.gather, { o, dx, dy, L } = f;
    f.phase = 'down'; f.lean = f.end; f.w = -Math.min(0.55, f.w * 0.16);
    this.sound('thud', o);
    // (dust along it, and the leaves it loses)
    const leafy = o.kind !== 'palm';
    for (let k = 0.25; k < 1; k += 0.18) {
      const x = o.x + dx * L * k, y = o.y + dy * L * k;
      G_.chips(x, y, 'dirt', 4);
      if (leafy && k > 0.4) for (const s of [-1, 1]) G_.chips(x - dy * s * L * 0.16, y + dx * s * L * 0.16, 'leaf', 5, 0.5);
    }
    G_.chips(o.x, o.y, 'wood', 8, CUT_H);
    this.give(f);
  }
  give(f) { const d = f.done; f.done = null; d?.([f.dx, f.dy]); }
  // What is still to be given, now (the game being saved, the scene left)
  flush() { for (const f of this.falls) if (f.done) this.give(f); }
  sound(k, o) {
    const p = this.game.player, d = p ? Math.hypot(dxOf(o.x, p.x), o.y - p.y) : 0, v = Math.max(0, 1 - d / 60);
    if (v > 0.03) Audio.treeFall?.(k, v * v);
  }
}
