// Mesas in the relief (ROADMAP «Relieve», Depresiones: «faltan mesetas»): small table hills on the hills, a flat top of
// 12 to 24 m across (a little oval) standing 3 to 7 m over the hilltop it sits on, with steep sides (up to 45°: a short
// scramble on foot, and bare rock in their steepest middle, where terrain.js paints rock from 32° to 38°) and, on one side,
// a talus ramp of loose ground at half that (27°: a horse walks up it, a cart does not). Made as the dells are (dells.js):
// the relief itself is untouched, a mesa raises what the ground looks like and what is walked on through a world layer's
// padTo (scenes.js padH), so it is in the mesh (terrain.js), in terrain.heightAt, in groundSmooth and in the physics.
// Where: at most one per cell of CELL m (four of the dells' cells; by the world's seed), on the highest hill of the cell (the
// best of a grid of points, then climbed to its top), when that hilltop is RISE m or more. Its size comes from the seed
// and fits the hill: if the hill is too small for it, a lower one is tried (down to H_MIN). Its top and the inner part of
// its sides stand on dry ground (MIN_H or more: no river, no pond, no shore) and no hill pokes through its top (UP); its
// sides run down to whatever ground there is and end where they meet it (scanned along RAYS rays from its middle); on the
// low ground by the water their toe tapers out (TAPER: never into water, no step at the shore), and never out of the cell. Never on
// a road, nor near something built, a place or a hamlet, nor on a dell; and only out past the land the save had already
// seen when mesas came (r: dells.js rel.m, worked out as the dells' own: dells.js seenR). So an old save looks the same
// wherever its player has been.
// Its top follows the hill a little (TOP_K of it), so it is not a table; it never lowers the ground (no water, no shore).
// A cell comes out the same each time it is decided, in every game of the world, as the dells' do (dells.js): when the roads or
// the places change it is looked at again by the same rules (again), and a cell whose roads (explore.js roadsKnown) or dells are not known yet waits, with no mesa.
// New cells are decided a few at a time, as the dells' (dells.js cellBudget: deciding one takes a few ms), and those round the
// player ahead (update); while one waits, the hill it found is kept (fitted), so looking at it again is cheap.
// In a shared world, from the radii of whoever runs it, as the dells (dells.js rel, its m: this.r). Off with ?relieve=0 (opciones.js), as the dells.
import { keptLand } from './world/keptland.js';
import { CHUNK } from './world/gen.js';
import { CENTER } from './world/village.js';
import { distOf, wrapIndex } from './world/planet.js';
import { ihash, smoothstep } from './util.js';
import { cellKey, overRoad, reliefAt, cellBudget, prefetch, evict, FAR_M, RELIEF_ON as ON } from './dells.js';
import { offRivers } from './world/rivers.js';

export const CELL = 256;          // m a side of the grid of mesas (the planet's width is a whole number of them)
const EDGE = 24;                  // a mesa's middle stays this far into its cell, and its reach L stays 2 m inside it: never in the next one
const CHANCE = 0.8;               // cells with a mesa (if the land lets it)
const RISE = 2;                   // m of hill at its middle (the hilltop), at least (on the hills, not on the plain)
const MIN_H = 0.8;                // m of ground under its top and the inner part of its sides, at least (dry: no river, no pond, no shore)
const TAPER = 3;                  // m it lifts per m of ground under it, at most: its toe tapers out on low ground (and none on water)
const TOE = 1.3;                  // m down per m out (sampled every STEP m): the steepest its toe, where it tapers (52°, a short scramble)
const UP = 0.5;                   // × its height: how far the hill under its top may rise over the hilltop
const H_MIN = 3;                  // m: the lowest mesa (its height over the hilltop is 3 to 7 m, smaller where the hill is small)
const SIDE = 1.5, RAMP = 3;       // m of side per m it drops: up to 45° (1.5 × drop / width), on the ramp up to 27°
const TOP_K = 0.2;                // how much of the hill under it its top keeps
const FADE = 4;                   // m: its lift fades out over the last of its reach L (so its edge is never a step)
const GRID = 6, TOPS_N = 8, SIZES = 3;   // (the hilltop search: GRID × GRID points, its TOPS_N best tried; each at SIZES + 1 sizes)
const RAYS = 24, STEP = 2;        // (the sides: the ground along RAYS rays, sampled every STEP m)
const NR = Math.ceil(CELL / 2 / STEP) + 1;
const RAY_G = new Float32Array(RAYS * NR), TOPS = new Float64Array(3 * TOPS_N);
const RAY_C = Float64Array.from({ length: RAYS }, (_, q) => Math.cos(q * 2 * Math.PI / RAYS)), RAY_S = RAY_C.map((_, q) => Math.sin(q * 2 * Math.PI / RAYS));
const S = 9377;                   // (the seed offset of the mesas' hashes)
const NONE = null;
// How much a mesa m lifts the ground h at (dx, dy) from its middle (0: not at all)
function lift(m, dx, dy, h) {
  const top = m.T + (h - m.hc) * TOP_K, drop = top - h;
  if (drop <= 0) return 0;
  const u = (dx * m.c + dy * m.s) / m.e, v = -dx * m.s + dy * m.c, d = Math.sqrt(u * u + v * v) - m.R;
  if (d <= 0) return drop;
  // (the side: its width in proportion to how far it drops here, so it is as steep on the low side as on the high one;
  // wider towards the ramp)
  const f = smoothstep(0.55, 0.9, (dx * m.rc + dy * m.rs) / Math.sqrt(dx * dx + dy * dy));
  const W = drop * (SIDE + (RAMP - SIDE) * f);
  return d >= W ? 0 : drop * smoothstep(W, 0, d);
}
// The cell's highest hills (x0, y0: its corner): the TOPS_N best points of a GRID × GRID grid, each climbed to its top
// (inside the cell, EDGE m from its sides), highest first, the same top only once. Into TOPS (x, y, height); how many
function hilltops(x0, y0, gen) {
  const lo = EDGE, hi = CELL - EDGE, st = (hi - lo) / GRID;
  for (let k = 0; k < TOPS_N; k++) TOPS[3 * k + 2] = -Infinity;
  for (let b = 0; b < GRID; b++) for (let a = 0; a < GRID; a++) {
    const px = x0 + lo + (a + 0.5) * st, py = y0 + lo + (b + 0.5) * st, g = gen.groundAt(px, py);
    if (!(g >= RISE * 0.5) || g <= TOPS[3 * TOPS_N - 1]) continue;
    let k = TOPS_N - 1;
    for (; k > 0 && TOPS[3 * k - 1] < g; k--) { TOPS[3 * k] = TOPS[3 * k - 3]; TOPS[3 * k + 1] = TOPS[3 * k - 2]; TOPS[3 * k + 2] = TOPS[3 * k - 1]; }
    TOPS[3 * k] = px; TOPS[3 * k + 1] = py; TOPS[3 * k + 2] = g;
  }
  let n = 0;
  for (let k = 0; k < TOPS_N; k++) {
    let x = TOPS[3 * k], y = TOPS[3 * k + 1], hc = TOPS[3 * k + 2];
    if (!(hc > -Infinity)) break;
    for (let s = 16; s >= 2; s /= 2) for (let q = 0; q < 4; q++) {
      let bx = x, by = y;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const px = Math.min(x0 + hi, Math.max(x0 + lo, x + i * s)), py = Math.min(y0 + hi, Math.max(y0 + lo, y + j * s));
        if (px === x && py === y) continue;
        const g = gen.groundAt(px, py);
        if (g > hc) { hc = g; bx = px; by = py; }
      }
      if (bx === x && by === y) break;
      x = bx; y = by;
    }
    if (!(hc >= RISE)) continue;
    let dup = false;
    for (let j = 0; j < n && !dup; j++) dup = Math.abs(TOPS[3 * j] - x) < 8 && Math.abs(TOPS[3 * j + 1] - y) < 8;
    if (dup) continue;
    TOPS[3 * n] = x; TOPS[3 * n + 1] = y; TOPS[3 * n + 2] = hc; n++;
  }
  return n;
}
// The ground along RAYS rays from (x, y), every STEP m out to Lmax, into RAY_G (the rays q0 to q1 alone)
let rayN = 0;
function sampleRays(x, y, Lmax, gen, q0 = 0, q1 = RAYS) {
  rayN = Math.min(NR, Math.floor(Lmax / STEP) + 1);
  for (let q = q0; q < q1; q++) {
    const ca = RAY_C[q], sa = RAY_S[q];
    for (let n = 0; n < rayN; n++) RAY_G[q * NR + n] = gen.groundAt(x + ca * n * STEP, y + sa * n * STEP);
  }
}
// Does the mesa m fit the hill sampled in RAY_G? Its reach L if so (its sides end on dry ground, inside Lmax, and no hill
// pokes through its top), else 0
function fits(m, Lmax) {
  let last = 0;
  const inner = m.R * m.e + 0.5 * SIDE * m.H;   // (its top and the inner half of its sides, as they would be on flat ground)
  for (let q = 0; q < RAYS; q++) {
    const ca = RAY_C[q], sa = RAY_S[q];
    let gp = 0, sp = 0;
    for (let n = 0; n < rayN; n++) {
      const g = RAY_G[q * NR + n], r = n * STEP, up = lift(m, ca * r, sa * r, g), sf = g + Math.min(up, TAPER * g);
      if (r <= m.R && g > m.hc + UP * m.H) return 0;
      // (dry and whole under its top and the inner half of its sides; out of them, where it tapers on low ground, its toe
      // no steeper than TOE, or than the ground itself is there)
      if (up > 0.01) {
        if (r <= inner ? g < MIN_H || up > TAPER * g : sp - sf > Math.max(gp - g, STEP * TOE)) return 0;
        if (r > last) last = r;
      }
      gp = g; sp = sf;
    }
  }
  const L = last + STEP + FADE;
  return L <= Lmax ? L : 0;
}
const WAIT = { wait: true };      // (make: its roads or its dells are not known here yet)
const NOFIT = {};                 // (fitted: prefit found none that fits the cell's hill)
const RETRY = 1000;               // ms between looks at a cell that waits
const PREFETCH = 1;               // cells each way round the player decided ahead, in the frames that decide none
const RINGS = [0.35, 0.7, 1, 1.1];   // (make: the rings looked at for something built, made once)
// Contract: game.mesas; reset(), forget() (its radius is saved and shared by dells.js: rel.m); layer padTo/padNear/padSig in world.layers; each and onGrid (the maps);
// groundAt(game, x, y); nearest(x, y) for the console

// The ground at (x, y) with the dells and the mesas, as the mesh has it, for what reads the relief (gen.groundAt) and should
// stand on what is walked: the lookouts (lookout.js), the country plots (lots.js). Under 0 (the water) as gen has it
export function groundAt(game, x, y) { return reliefAt(game, x, y); }   // (dells.js reliefAt lays both)
// A mesa's ground at (x, y), from the ground's h there (as padTo: it tapers out on the low ground by the water, never into
// it, and fades over the last of its reach)
function rise(m, x, y, h) {
  if (!(h > 0)) return h;
  const dx = x - m.x, dy = y - m.y, r2 = dx * dx + dy * dy;
  if (r2 >= m.L * m.L) return h;
  const up = lift(m, dx, dy, h);
  return up > 0 ? h + Math.min(up, TAPER * h) * smoothstep(m.L, m.L - FADE, Math.sqrt(r2)) : h;
}

export class Mesas {
  constructor(game) {
    this.game = game;
    this.cells = new Map();       // cellKey(ix, iy) (not wrapped) → its mesa, NONE (the land or the seed lets none) or { off, m } (a road, a place or a dell is there: again), once decided
    this.wait = new Map();        // …or when it was last looked at, while it waits (performance.now ms)
    this.rv = -1; this.pv = -1; this.v = 0;   // (the roads' and the places' versions; v, each time either changes: a mesa's m.v is when it was last checked)
    this.bumps = new Map();       // cellKey → how many times its cell changed once it may have been shown (sig)
    this.made = 0;                // (goes up when a cell that waited gets a mesa, or a mesa is dropped: in sig)
    this.fitted = new Map();      // cellKey → the mesa that fits its hill, while the cell waits (make: not looked for again)
    this.bud = { frame: -1, t0: 0, spent: 0 };   // (the time spent deciding new cells this frame: dells.js cellBudget)
    this.busyF = -2;              // (the last frame a new cell was decided in: update prefetches only after one with none)
    this.pfKey = -1;              // (the player's cell when all round it were decided: update)
    this.lx = 0; this.ly = 0; this.lv = -1; this.lm = NONE;   // (the last cell asked and its mesa, while v is lv: padTo asks the same cell many times)
    this.layer = { add: () => {}, padTo: (x, y, h) => this.padTo(x, y, h), padNear: (x0, y0, x1, y1) => this.near(x0, y0, x1, y1), padSig: (x0, y0, x1, y1) => this.sig(x0, y0, x1, y1) };
  }
  get world() { return this.game.world; }
  get r() { return this.game.dells?.rel?.m ?? Infinity; }   // no mesa nearer the village than this: the land seen before them
  get on() { return ON && !!this.game.dells?.on; }
  reset() {
    this.forget();
    const w = this.world;
    if (ON && w && !w.layers.includes(this.layer)) w.layers.push(this.layer);
  }
  forget() { this.cells.clear(); this.wait.clear(); this.bumps.clear(); this.fitted.clear(); this.pre = null; this.rv = -1; this.lv = -1; this.pfKey = -1; this.made++; }
  // (what the ground here is made with: a rectangle's, the changes of its cells alone, for the rest of the land not to be made again)
  sig(x0, y0, x1, y1) {
    if (!this.on) return 'm0';
    const s = `m2,${this.r},${this.world?.gen?.roadsV ?? 0},${this.game.places?.version ?? 0}`;
    if (x0 === undefined) return `${s},${this.made}`;
    if (!this.bumps.size) return s;
    let n = 0;
    for (let iy = Math.floor(y0 / CELL); iy <= Math.floor(y1 / CELL); iy++) for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) n += this.bumps.get(cellKey(ix, iy)) || 0;
    return n ? `${s},${n}` : s;
  }
  // (and the world is told, only of the ground in mesa m's rectangle: as dells.js bump, scenes.js groundChanged)
  bump(key, m) {
    this.made++; this.lv = -1; this.pfKey = -1; this.bumps.set(key, (this.bumps.get(key) || 0) + 1);
    this.world?.groundChanged?.(m.x - m.L, m.y - m.L, m.x + m.L, m.y + m.L);
  }

  // The mesa of a cell (ix, iy: cell indices, ix not wrapped), or NONE: { x, y, R, e, c, s, rc, rs, hc, T, L, v }. fresh: a new
  // one decided now (not as the frame's budget lets it)
  cell(ix, iy, fresh = false) {
    const gen = this.world?.gen;
    if (!gen) return NONE;
    const pv = this.game.places?.version ?? 0;
    if (gen.roadsV !== this.rv || pv !== this.pv) { this.rv = gen.roadsV; this.pv = pv; this.v++; }
    if (ix === this.lx && iy === this.ly && this.lv === this.v) return this.lm;   // (the same cell as the last time: no key, no lookup)
    const key = cellKey(ix, iy);
    let m = this.cells.get(key);
    if (m !== undefined) {
      if (m && m.v !== this.v) m = this.again(key, m, ix, iy, gen);
      const M = m && !m.off ? m : NONE;
      if (!m || m.v === this.v) { this.lx = ix; this.ly = iy; this.lv = this.v; this.lm = M; }   // (not one whose roads are not known here now: again looks once more)
      return M;
    }
    const t = this.wait.get(key), now = performance.now();
    if (t !== undefined && now - t < RETRY) return NONE;
    // (a new cell, when the frame's budget lets it: else it waits, to be looked at again in the next frame)
    if (!cellBudget(this.bud, this.game, now) && !fresh) {
      if (t === undefined) { this.wait.set(key, now - RETRY); if (this.wait.size > 2000) this.wait.delete(this.wait.keys().next().value); }
      return NONE;
    }
    m = this.make(ix, iy, wrapIndex(ix, CELL), gen, key, fresh);
    const took = performance.now() - now;
    this.bud.spent += took;
    if (took > 0.2) this.busyF = this.game.frameNo ?? 0;
    if (m === WAIT) {
      this.wait.set(key, now);
      if (this.wait.size > 2000) this.wait.delete(this.wait.keys().next().value);
      return NONE;
    }
    if (t !== undefined) { this.wait.delete(key); if (m && !m.off) this.bump(key, m); }   // (it may have been made flat meanwhile)
    if (m) m.v = this.v;
    this.cells.set(key, m);
    if (evict(this.cells, 2000, this.game.player, CELL)) this.lv = -1;
    return m && !m.off ? m : NONE;
  }
  // (reliefmap.js) May this cell, not decided yet, be looked at now? (one that waits, RETRY ms after the last time)
  ready(ix, iy, now) { const t = this.wait.get(cellKey(ix, iy)); return t === undefined || now - t >= RETRY; }
  // Each frame: in one that decided no new cell (nor did the last), the next cell round the player not decided yet
  update() {
    const p = this.game.player, f = this.game.frameNo ?? 0;
    if (!p || !this.on || this.busyF >= f - 1) return;
    const key = cellKey(Math.floor(p.x / CELL), Math.floor(p.y / CELL));
    if (key === this.pfKey) return;
    if (prefetch(this, p.x, p.y, PREFETCH, CELL, performance.now())) this.pfKey = key;
  }
  // The roads or the places have changed since a cell was decided (c: its mesa, or { off, m }): decided again by the same rules, the
  // same mesa on the same hill, once its roads and its dells are known here (until then it stays as it is)
  again(key, c, ix, iy, gen) {
    const P = this.game.places, m = c.off ? c.m : c;
    if (P?.roadsKnown && !P.roadsKnown(m.x, m.y, m.L + 3)) return c;
    // (far from the player, decided for a map (reliefmap.js): a few a frame, as the new ones; until then it stays as it is)
    const p = this.game.player, t0 = performance.now(), far = !!p && Math.hypot(m.x - p.x, m.y - p.y) > FAR_M;
    if (far && !cellBudget(this.bud, this.game, t0)) return c;
    this.fitted.set(key, m);
    const n = this.make(ix, iy, wrapIndex(ix, CELL), gen, key);
    if (far) this.bud.spent += performance.now() - t0;
    if (n === WAIT) return c;
    this.fitted.delete(key);
    if (!n || !!n.off === !!c.off) { c.v = this.v; return c; }
    n.v = this.v; this.cells.set(key, n); this.bump(key, m);
    return n;
  }
  // (a cell that waits: the mesa that fits its hill is kept, for the hill not to be looked for again)
  waits(key, m) {
    this.fitted.set(key, m);
    if (this.fitted.size > 500) this.fitted.delete(this.fitted.keys().next().value);
    return WAIT;
  }
  make(ix, iy, wi, gen, key, fresh = false) {
    const sd = gen.seed + S;
    if (ihash(wi, iy, sd) > CHANCE) return NONE;
    const x0 = ix * CELL, y0 = iy * CELL;
    if (distOf(x0 + CELL / 2, y0 + CELL / 2, CENTER.x, CENTER.y) + CELL * 0.71 < this.r) return NONE;   // (all of the cell in the land seen)
    let m = this.fitted.get(key);
    if (m) { this.fitted.delete(key); if (m === NOFIT) return NONE; }
    else if (!(m = this.fit(x0, y0, wi, iy, gen, sd))) return NONE;
    const x = m.x, y = m.y, L = m.L;
    if (!offRivers(x, y, L)) return NONE;
    if (distOf(x, y, CENTER.x, CENTER.y) - L < this.r) return NONE;
    if (keptLand()?.weight(x, y) > 0) return NONE;   // (the land of before the Earth stays as it was: world/keptland.js)
    // (its roads known here first, for none to be worked out on this thread)
    const P = this.game.places, M = L + CHUNK;
    if (P?.roadsKnown && !P.roadsKnown(x, y, L + 3)) return this.waits(key, m);
    // (no place nor hamlet in its chunks or the next ones)
    if (P?.entry) for (let cy = Math.floor((y - M) / CHUNK); cy <= Math.floor((y + M) / CHUNK); cy++) for (let cx = Math.floor((x - M) / CHUNK); cx <= Math.floor((x + M) / CHUNK); cx++) if (P.entry(cx, cy)) return { off: true, m, v: 0 };
    // (no dell under it, nor one that may come: their cells decided first, as the dells' frame budget lets them (else it
    // waits, and is looked at again RETRY ms on); fresh, the console's nearest, at once)
    const dl = this.game.dells?.near?.(x - L - 2, y - L - 2, x + L + 2, y + L + 2, fresh, true);
    if (dl === undefined) return this.waits(key, m);
    if (dl) return { off: true, m, v: 0 };
    // (no road under it or by it)
    const roads = gen.roads, Rr = L + 3;
    if (overRoad(roads, x, y, Rr)) return { off: true, m, v: 0 };
    // (nothing built near it, and no place's flattened ground)
    const w = this.world;
    if (w?.padDist) {
      if (w.padDist(x, y) < 7) return { off: true, m, v: 0 };
      for (const f of RINGS) for (let k = 0; k < 12; k++) if (w.padDist(x + Math.cos(k * Math.PI / 6) * L * f, y + Math.sin(k * Math.PI / 6) * L * f) < 7) return { off: true, m, v: 0 };
    }
    return m;
  }
  // The mesa that fits the cell's hill (its corner x0, y0), or NONE: on its highest hills, the largest size that fits
  fit(x0, y0, wi, iy, gen, sd) {
    const F = this.fitStart(x0, y0, wi, iy, gen, sd);
    while (F.k < F.n) if (this.fitTop(F, gen)) return F.m;
    return NONE;
  }
  // (reliefmap.js, with a map open) The same a step at a time, for no frame to take it whole: the hilltops, then a third of the rays
  // round one of them a call; what fits is kept for make (fitted). true: it is done, make has nothing to look for
  prefit(ix, iy) {
    const gen = this.world?.gen, key = cellKey(ix, iy), wi = wrapIndex(ix, CELL), P = this.pre;
    if (!gen || this.fitted.has(key)) return true;
    if (!P || P.key !== key || P.gen !== gen) {
      const sd = gen.seed + S, x0 = ix * CELL, y0 = iy * CELL;
      if (ihash(wi, iy, sd) > CHANCE || distOf(x0 + CELL / 2, y0 + CELL / 2, CENTER.x, CENTER.y) + CELL * 0.71 < this.r) return true;   // (make's own first two: none, at once)
      this.pre = { key, gen, F: this.fitStart(x0, y0, wi, iy, gen, sd) };
      return false;
    }
    const F = P.F, ok = F.k < F.n && this.fitTop(F, gen, RAYS / 3);
    if (!ok && F.k < F.n) return false;
    this.pre = null;
    this.waits(key, ok ? F.m : NOFIT);
    return true;
  }
  // (F: the mesa being fitted, m; the cell's highest hills, tops (x, y, height) × n, and the next one to try, k)
  fitStart(x0, y0, wi, iy, gen, sd) {
    const Rh = 6 + ihash(wi, iy, sd + 3) * 6, Hh = H_MIN + ihash(wi, iy, sd + 4) * 4;   // (its top's short half: 12 to 24 m across; its height)
    const t = ihash(wi, iy, sd + 5) * Math.PI, e = 1 + ihash(wi, iy, sd + 6) * 0.12, a = ihash(wi, iy, sd + 7) * 2 * Math.PI;   // (the oval turned any way; the ramp facing any way)
    const m = { x: 0, y: 0, R: 0, e, c: Math.cos(t), s: Math.sin(t), rc: Math.cos(a), rs: Math.sin(a), hc: 0, T: 0, H: 0, L: 0 };
    // (the cell's highest hills, then on the first that fits it the largest size that fits, down to the smallest)
    const n = hilltops(x0, y0, gen);
    return { m, Rh, Hh, x0, y0, tops: TOPS.slice(0, 3 * n), n, k: 0, q: 0, g: null };
  }
  // Does a mesa fit the next of them? (then F.m is it) part: so many of its rays a call (kept in F.g; false till the last of them)
  fitTop(F, gen, part = 0) {
    const { m, Rh, Hh, x0, y0, tops } = F, k = F.k, x = tops[3 * k], y = tops[3 * k + 1], hc = tops[3 * k + 2];
    const Lmax = Math.min(x - x0, x0 + CELL - x, y - y0, y0 + CELL - y) - 2;
    let L = 0;
    if (part) {
      sampleRays(x, y, Lmax, gen, F.q, F.q + part);
      (F.g ||= new Float32Array(RAY_G.length)).set(RAY_G.subarray(F.q * NR, (F.q + part) * NR), F.q * NR);
      if ((F.q += part) < RAYS) return false;
      F.q = 0; RAY_G.set(F.g);   // (others may have used it meanwhile)
    } else sampleRays(x, y, Lmax, gen);
    F.k++;
    m.x = x; m.y = y; m.hc = hc;
    for (let z = SIZES; z >= 0 && !L; z--) {
      const f = z / SIZES;
      m.R = 6 + (Rh - 6) * f; m.H = H_MIN + (Hh - H_MIN) * f; m.T = hc + m.H;
      L = fits(m, Lmax);
    }
    m.L = L;
    return L > 0;
  }
  padTo(x, y, h) {
    if (!this.on || !(h > 0)) return h;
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
      const m = this.cell(cx + i, cy + j, true), dd = m ? Math.hypot(m.x - x, m.y - y) : Infinity;
      if (dd < bd) { bd = dd; best = m; }
    }
    return best ? { x: Math.round(best.x), y: Math.round(best.y), across: Math.round(2 * best.R * best.e), high: +best.H.toFixed(1), top: +best.T.toFixed(1), far: Math.round(bd) } : null;
  }
}
