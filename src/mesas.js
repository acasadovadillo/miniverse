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
// In a shared world (a guest, or a server's world) there are none yet. Off with ?relieve=0 (opciones.js), as the dells.
import { CHUNK } from './world/gen.js';
import { CENTER } from './world/village.js';
import { distOf, wrapIndex } from './world/planet.js';
import { ihash, smoothstep } from './util.js';
import { Profile } from './accounts.js';
import { apagada } from './opciones.js';
import { seenR, reliefAt } from './dells.js';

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
// Contract: game.mesas; reset(save), save(out) (mesaR); layer padTo/padNear/padSig in world.layers; each and onGrid (the maps);
// groundAt(game, x, y); nearest(x, y) for the console

// The ground at (x, y) with the dells and the mesas, as the mesh has it, for what reads the relief (gen.groundAt) and should
// stand on what is walked: the lookouts (lookout.js), the country plots (lots.js). Under 0 (the water) as gen has it
export function groundAt(game, x, y) { const h = reliefAt(game, x, y); return h > 0 && game.mesas ? game.mesas.padTo(x, y, h) : h; }
// A mesa's ground at (x, y), from the ground's h there
function rise(m, x, y, h) {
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

export class Mesas {
  constructor(game) {
    this.game = game;
    this.r = Infinity;            // (saved) no mesa nearer the village than this: the land seen before them
    this.own = false;             // the game's own world (not shared)
    this.cells = new Map();       // "ix,iy" (not wrapped) → its mesa or NONE, for the roads and places of roadsV
    this.roadsV = '';
    this.layer = { add: () => {}, padTo: (x, y, h) => this.padTo(x, y, h), padNear: (x0, y0, x1, y1) => this.near(x0, y0, x1, y1), padSig: () => this.sig() };
  }
  get world() { return this.game.world; }
  get on() { return ON && this.own && Number.isFinite(this.r) && !this.game.live?.joined; }
  reset(save) {
    this.own = !save.sharedWorld && !Profile.server;
    this.cells.clear();
    this.r = Number.isFinite(save.mesaR) && save.mesaR >= 0 ? save.mesaR : seenR(save);
    const w = this.world;
    if (ON && this.own && w && !w.layers.includes(this.layer)) w.layers.push(this.layer);
  }
  save(out) { if (this.own && Number.isFinite(this.r)) out.mesaR = Math.round(this.r); }
  sig() { return this.on ? `m${this.r},${this.world?.gen?.roadsV ?? 0},${this.game.places?.version ?? 0}` : 'm0'; }

  // The mesa of a cell (ix, iy: cell indices, ix not wrapped), or NONE: { x, y, R, e, c, s, rc, rs, hc, T, L }
  cell(ix, iy) {
    const gen = this.world?.gen;
    if (!gen) return NONE;
    const pv = `${gen.roadsV},${this.game.places?.version ?? 0}`;
    if (pv !== this.roadsV) { this.roadsV = pv; this.cells.clear(); }
    const wi = wrapIndex(ix, CELL), key = `${ix},${iy}`;
    let m = this.cells.get(key);
    if (m === undefined) {
      m = this.make(ix, iy, wi, gen);
      this.cells.set(key, m);
      if (this.cells.size > 2000) this.cells.delete(this.cells.keys().next().value);
    }
    return m;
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
    // (no place nor hamlet in its chunks or the next ones)
    const P = this.game.places, M = L + CHUNK;
    if (P?.entry) for (let cy = Math.floor((y - M) / CHUNK); cy <= Math.floor((y + M) / CHUNK); cy++) for (let cx = Math.floor((x - M) / CHUNK); cx <= Math.floor((x + M) / CHUNK); cx++) if (P.entry(cx, cy)) return NONE;
    // (no dell under it)
    if (this.game.dells?.near?.(x - L - 2, y - L - 2, x + L + 2, y + L + 2)) return NONE;
    // (dry and gentle ground under all of it)
    const up = hc + RANGE_UP * H, dn = hc - RANGE_DN * H, Lg = L + 2;
    for (let j = -Lg; j <= Lg; j += 4) for (let i = -Lg; i <= Lg; i += 4) {
      if (i * i + j * j > Lg * Lg) continue;
      const g = gen.groundAt(x + i, y + j);
      if (!(g >= MIN_H) || g > up || g < dn) return NONE;
    }
    // (no road under it or by it)
    const roads = gen.roads, Rr = L + 3;
    if (roads) for (let j = -Rr; j <= Rr; j += 2) for (let i = -Rr; i <= Rr; i += 2) if (i * i + j * j <= Rr * Rr && roads.onRoad(Math.floor(x + i), Math.floor(y + j))) return NONE;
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
    return m ? rise(m, x, y, h) : h;
  }
  // Each mesa within this rectangle (raw x: not wrapped, its mesa's x on the same side), to fn(m); none when they are off
  each(x0, y0, x1, y1, fn) {
    if (!this.on) return;
    for (let iy = Math.floor(y0 / CELL); iy <= Math.floor(y1 / CELL); iy++) for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) {
      const m = this.cell(ix, iy);
      if (m && m.x + m.L > x0 && m.x - m.L < x1 && m.y + m.L > y0 && m.y - m.L < y1) fn(m);
    }
  }
  // The mesas on a grid of heights (the 3D map's, as dells.js onGrid): only the land above 0 changes
  onGrid(H, x0, y0, s, n) {
    const x1 = x0 + (n - 1) * s, y1 = y0 + (n - 1) * s;
    this.each(x0, y0, x1, y1, m => {
      const i0 = Math.max(0, Math.ceil((m.x - m.L - x0) / s)), i1 = Math.min(n - 1, Math.floor((m.x + m.L - x0) / s));
      const j0 = Math.max(0, Math.ceil((m.y - m.L - y0) / s)), j1 = Math.min(n - 1, Math.floor((m.y + m.L - y0) / s));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * n + i; if (H[q] > 0) H[q] = rise(m, x0 + i * s, y0 + j * s, H[q]); }
    });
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
