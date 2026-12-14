// Mesas in the relief (ROADMAP «Relieve», Depresiones: «faltan mesetas»): small table hills on the hills, a flat top of
// 20 to 36 m across (a little oval) standing 4 to 9 m over the ground round it, with steep sides (up to 45°: a short
// scramble on foot, and bare rock in their steepest middle, where terrain.js paints rock from 32° to 38°) and, on one side,
// a talus ramp of loose ground at half that (27°: a horse walks up it, a cart does not). Made as the dells are (dells.js):
// the relief itself is untouched, a mesa raises what the ground looks like and what is walked on through a world layer's
// padTo (scenes.js padH), so it is in the mesh (terrain.js), in terrain.heightAt, in groundSmooth and in the physics.
// Where: at most one per cell of CELL m (four of the dells' cells; by the world's seed), only where the ground at its
// middle is RISE m or more and stays dry and gentle under all of it (no water, no river: never under MIN_H; a hill rising
// less than RANGE_UP × its height across it, and falling less than RANGE_DN), never on a road, nor near something built, a
// place or a hamlet, nor on a dell; and only out past the land the save had already seen when mesas came (r, saved as
// mesaR, worked out as the dells' own: dells.js seenR). So an old save looks the same wherever its player has been.
// Its top follows the hill a little (TOP_K of it), so it is not a table; it never lowers the ground (no water, no shore).
// A cell, once decided, sticks, as the dells' do (dells.js): a mesa already made is only dropped if a road or a place's ground
// comes onto it, and a cell whose roads (explore.js roadsKnown) or dells are not known yet waits, with no mesa.
// In a shared world (a guest, or a server's world) there are none yet. Off with ?relieve=0 (opciones.js), as the dells.
import { CHUNK } from './world/gen.js';
import { CENTER } from './world/village.js';
import { distOf, wrapIndex } from './world/planet.js';
import { ihash, smoothstep } from './util.js';
import { Profile } from './accounts.js';
import { apagada } from './opciones.js';
import { seenR, cellKey, overRoad, overPad } from './dells.js';

const ON = !apagada('relieve');
export const CELL = 256;          // m a side of the grid of mesas (the planet's width is a whole number of them)
const EDGE = 64;                  // a mesa's middle stays this far into its cell; its reach L is less, so it never reaches the next one
const CHANCE = 0.8;               // cells with a mesa (if the land lets it)
const RISE = 2;                   // m of hill at its middle, at least (on the hills, not on the plain)
const MIN_H = 0.8;                // m of ground under all of it, at least (dry: no river, no pond, no shore)
const RANGE_UP = 0.7, RANGE_DN = 0.4;   // × its height: how far the hill under it may rise over, or fall under, its middle
const SIDE = 1.5, RAMP = 3;       // m of side per m it drops: up to 45° (1.5 × drop / width), on the ramp up to 27°
const TOP_K = 0.2;                // how much of the hill under it its top keeps
const DROP_MAX = 1 + RANGE_DN * (1 - TOP_K);   // × its height: the most a side can drop (to the lowest ground allowed)
const S = 9377;                   // (the seed offset of the mesas' hashes)
const NONE = null;
const WAIT = { wait: true };      // (make: its roads or its dells are not known here yet)
const RETRY = 1000;               // ms between looks at a cell that waits
// Contract: game.mesas; reset(save), save(out) (mesaR); layer padTo/padNear/padSig in world.layers; nearest(x, y) for the console

export class Mesas {
  constructor(game) {
    this.game = game;
    this.r = Infinity;            // (saved) no mesa nearer the village than this: the land seen before them
    this.own = false;             // the game's own world (not shared)
    this.cells = new Map();       // cellKey(ix, iy) (not wrapped) → its mesa or NONE, once decided (it sticks)
    this.wait = new Map();        // …or when it was last looked at, while it waits (performance.now ms)
    this.rv = -1; this.pv = -1; this.v = 0;   // (the roads' and the places' versions; v, each time either changes: a mesa's m.v is when it was last checked)
    this.bumps = new Map();       // cellKey → how many times its cell changed once it may have been shown (sig)
    this.made = 0;                // (goes up when a cell that waited gets a mesa, or a mesa is dropped: in sig)
    this.layer = { add: () => {}, padTo: (x, y, h) => this.padTo(x, y, h), padNear: (x0, y0, x1, y1) => this.near(x0, y0, x1, y1), padSig: (x0, y0, x1, y1) => this.sig(x0, y0, x1, y1) };
  }
  get world() { return this.game.world; }
  get on() { return ON && this.own && Number.isFinite(this.r) && !this.game.live?.joined; }
  reset(save) {
    this.own = !save.sharedWorld && !Profile.server;
    this.cells.clear(); this.wait.clear(); this.bumps.clear(); this.rv = -1;
    this.r = Number.isFinite(save.mesaR) && save.mesaR >= 0 ? save.mesaR : seenR(save);
    const w = this.world;
    if (ON && this.own && w && !w.layers.includes(this.layer)) w.layers.push(this.layer);
  }
  save(out) { if (this.own && Number.isFinite(this.r)) out.mesaR = Math.round(this.r); }
  // (what the ground here is made with: a rectangle's, the changes of its cells alone, for the rest of the land not to be made again)
  sig(x0, y0, x1, y1) {
    if (!this.on) return 'm0';
    const s = `m${this.r},${this.world?.gen?.roadsV ?? 0},${this.game.places?.version ?? 0}`;
    if (x0 === undefined) return `${s},${this.made}`;
    if (!this.bumps.size) return s;
    let n = 0;
    for (let iy = Math.floor(y0 / CELL); iy <= Math.floor(y1 / CELL); iy++) for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) n += this.bumps.get(cellKey(ix, iy)) || 0;
    return n ? `${s},${n}` : s;
  }
  bump(key) { this.made++; this.bumps.set(key, (this.bumps.get(key) || 0) + 1); }

  // The mesa of a cell (ix, iy: cell indices, ix not wrapped), or NONE: { x, y, R, e, c, s, rc, rs, hc, T, L, v }
  cell(ix, iy) {
    const gen = this.world?.gen;
    if (!gen) return NONE;
    const pv = this.game.places?.version ?? 0;
    if (gen.roadsV !== this.rv || pv !== this.pv) { this.rv = gen.roadsV; this.pv = pv; this.v++; }
    const key = cellKey(ix, iy);
    let m = this.cells.get(key);
    if (m !== undefined) return m && m.v !== this.v ? this.keep(key, m, gen) : m;
    const t = this.wait.get(key), now = performance.now();
    if (t !== undefined && now - t < RETRY) return NONE;
    m = this.make(ix, iy, wrapIndex(ix, CELL), gen);
    if (m === WAIT) {
      this.wait.set(key, now);
      if (this.wait.size > 2000) this.wait.delete(this.wait.keys().next().value);
      return NONE;
    }
    if (t !== undefined) { this.wait.delete(key); if (m) this.bump(key); }   // (it may have been made flat meanwhile)
    if (m) m.v = this.v;
    this.cells.set(key, m);
    if (this.cells.size > 2000) this.cells.delete(this.cells.keys().next().value);
    return m;
  }
  // The roads or the places have changed since a mesa was made: it stays, unless one of them has come onto it (once its roads are
  // known here; until then it stays as it is)
  keep(key, m, gen) {
    const P = this.game.places;
    if (P?.roadsKnown && !P.roadsKnown(m.x, m.y, m.L)) return m;
    m.v = this.v;
    if (!overRoad(gen.roads, m.x, m.y, m.L) && !overPad(this.world, m.x, m.y, m.L)) return m;
    this.cells.set(key, NONE); this.bump(key);
    return NONE;
  }
  make(ix, iy, wi, gen) {
    const sd = gen.seed + S;
    if (ihash(wi, iy, sd) > CHANCE) return NONE;
    const span = CELL - 2 * EDGE, x = ix * CELL + EDGE + ihash(wi, iy, sd + 1) * span, y = iy * CELL + EDGE + ihash(wi, iy, sd + 2) * span;
    const R = 10 + ihash(wi, iy, sd + 3) * 6, H = 4 + ihash(wi, iy, sd + 4) * 5;   // (its top's short half; its height)
    const t = ihash(wi, iy, sd + 5) * Math.PI, e = 1 + ihash(wi, iy, sd + 6) * 0.12, a = ihash(wi, iy, sd + 7) * 2 * Math.PI;   // (the oval turned any way; the ramp facing any way)
    const L = (R + RAMP * DROP_MAX * H) * e;   // (its farthest reach: the foot of the ramp, at most EDGE - 6)
    if (distOf(x, y, CENTER.x, CENTER.y) - L < this.r) return NONE;
    const hc = gen.groundAt(x, y);
    if (!(hc >= RISE)) return NONE;
    // (its roads known here first, for none to be worked out on this thread)
    const P = this.game.places, M = L + CHUNK;
    if (P?.roadsKnown && !P.roadsKnown(x, y, L + 3)) return WAIT;
    // (no place nor hamlet in its chunks or the next ones)
    if (P?.entry) for (let cy = Math.floor((y - M) / CHUNK); cy <= Math.floor((y + M) / CHUNK); cy++) for (let cx = Math.floor((x - M) / CHUNK); cx <= Math.floor((x + M) / CHUNK); cx++) if (P.entry(cx, cy)) return NONE;
    // (no dell under it, nor one that may come: their cells decided first)
    const dl = this.game.dells?.near?.(x - L - 2, y - L - 2, x + L + 2, y + L + 2, true);
    if (dl === undefined) return WAIT;
    if (dl) return NONE;
    // (dry and gentle ground under all of it)
    const up = hc + RANGE_UP * H, dn = hc - RANGE_DN * H, Lg = L + 2;
    for (let j = -Lg; j <= Lg; j += 4) for (let i = -Lg; i <= Lg; i += 4) {
      if (i * i + j * j > Lg * Lg) continue;
      const g = gen.groundAt(x + i, y + j);
      if (!(g >= MIN_H) || g > up || g < dn) return NONE;
    }
    // (no road under it or by it)
    const roads = gen.roads, Rr = L + 3;
    if (overRoad(roads, x, y, Rr)) return NONE;
    // (nothing built near it, and no place's flattened ground)
    const w = this.world;
    if (w?.padDist) {
      if (w.padDist(x, y) < 7) return NONE;
      for (const f of [0.35, 0.7, 1, 1.1]) for (let k = 0; k < 12; k++) if (w.padDist(x + Math.cos(k * Math.PI / 6) * L * f, y + Math.sin(k * Math.PI / 6) * L * f) < 7) return NONE;
    }
    return { x, y, R, e, c: Math.cos(t), s: Math.sin(t), rc: Math.cos(a), rs: Math.sin(a), hc, T: hc + H, H, L };
  }
  padTo(x, y, h) {
    if (!this.on) return h;
    const m = this.cell(Math.floor(x / CELL), Math.floor(y / CELL));
    if (!m) return h;
    const dx = x - m.x, dy = y - m.y, r2 = dx * dx + dy * dy;
    if (r2 >= m.L * m.L) return h;
    const top = m.T + (h - m.hc) * TOP_K, drop = top - h;
    if (drop <= 0) return h;
    const u = (dx * m.c + dy * m.s) / m.e, v = -dx * m.s + dy * m.c, d = Math.sqrt(u * u + v * v) - m.R;
    if (d <= 0) return top;
    // (the side: its width in proportion to how far it drops here, so it is as steep on the low side as on the high one;
    // wider towards the ramp)
    const f = smoothstep(0.55, 0.9, (dx * m.rc + dy * m.rs) / Math.sqrt(r2));
    const W = drop * (SIDE + (RAMP - SIDE) * f);
    return d >= W ? h : h + drop * smoothstep(W, 0, d);
  }
  // Is a mesa within this rectangle?
  near(x0, y0, x1, y1) {
    if (!this.on) return false;
    for (let iy = Math.floor(y0 / CELL); iy <= Math.floor(y1 / CELL); iy++) for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) {
      const m = this.cell(ix, iy);
      if (m && m.x + m.L > x0 && m.x - m.L < x1 && m.y + m.L > y0 && m.y - m.L < y1) return true;
    }
    return false;
  }
  // (for the console) The nearest mesa to (x, y) within a few cells, or null
  nearest(x, y) {
    let best = null, bd = Infinity;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const m = this.cell(cx + i, cy + j), dd = m ? Math.hypot(m.x - x, m.y - y) : Infinity;
      if (dd < bd) { bd = dd; best = m; }
    }
    return best ? { x: Math.round(best.x), y: Math.round(best.y), across: Math.round(2 * best.R * best.e), high: +best.H.toFixed(1), top: +best.T.toFixed(1), far: Math.round(bd) } : null;
  }
}
