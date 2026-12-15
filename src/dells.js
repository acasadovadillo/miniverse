// Depressions in the relief (ROADMAP «Relieve», Depresiones): dry hollows, dells and small sinkholes in the hills and the
// mountains, where the land already rises (biomes.js reliefOf). The relief itself is untouched (the sites, the caves and the
// roads are still sited on it, and homeroads.js stays good): a dell lowers what the ground looks like and what is walked on,
// as the flattening round what is built does (scenes.js padH, through a world layer's padTo), so it is in the mesh
// (terrain.js padded), in terrain.heightAt and in groundSmooth.
// Where: at most one per cell of CELL m (by the world's seed: the same dells in every game of the world), only where the hill
// at its middle is RISE m or more, never on a road, nor near something built, a place or a hamlet (their flattened ground:
// scenes.js padDist), and only out past the land the save had already seen when dells came (r: the farthest explored
// chunk from the village, plus SEEN_M; a new game, past FREE_R). So an old save looks the same wherever its player has been.
// A dell scales the hill down (h × (1 - k), k up to 0.92 at its floor): it never goes under 0, so it never makes water nor
// touches a shore, a river or the sea (the world's water comes from the climate: wetness).
// Ponds (ROADMAP «Depresiones»): half of the sinkholes, and some wide dells with a floor deep enough (DEEP m), hold a small
// still pond at the bottom, where the climate there is neither desert nor frozen: its water stands flat a little above the
// lowest of the floor (PUDDLE_M) and well under the lowest of the rim (no spill), decided with the dell (the same in every game
// of the world). Only past the land the save had seen when ponds came (pondR, as dellR), so an old save's dells it already
// walked stay dry. Drawn by three/ponds3d.js (the water's own 'charca' material) and drunk from or filled at through needs.js
// (pondDepth: still water, as the village pond's). Not yet in the world's waterDepth (wading, fishing, boats, the animals):
// the world's water stands at WATER_Y everywhere, and a pond's level is its own.
// Its level follows the weather there (pondShift: up to WET_M over what it was decided at after rainy days, down to DRY_M under
// it in a dry, hot spell, its edges dry), from the date and the past days' weather alone (nothing saved), once a game day per
// pond; and its bed is the ground as dug or filled with the spade (Pond.digs). Everything reads them here: d.pond.lv, groundIn.
// In a shared world (a guest, or a server's world) there are none yet: r is the host's own. While others play in the host's
// world (live.joined) they are off too, like the mesas, so host and guests stand on the same ground (dellR is not shared yet).
// A cell, once decided, sticks (so no ground rises or sinks under the player's eyes when the landmarks are hunted a few seconds
// in, or the roads come): a dell already made is only dropped if a road or a place's ground comes onto it (over), and a cell
// whose roads are not known here yet (explore.js roadsKnown: none is worked out on this thread for it) waits, with no dell, and
// is looked at again every RETRY ms; when it gets one, sig changes, so the mesh and the physics are made again.
// New cells are decided a few at a time (BUDGET ms of the main thread per frame, the first always: cellBudget), so nearing new
// land is no hitch: one not decided yet is as one that waits (no dell; its blocks are made again once it is, by sig), and the
// cells round the player are decided ahead in the frames that decide none (update: PREFETCH cells each way).
// Off with ?relieve=0 (opciones.js: the relief as it was).
import { CHUNK } from './world/gen.js';
import { CENTER } from './world/village.js';
import { distOf, wrapIndex } from './world/planet.js';
import { ihash, smoothstep } from './util.js';
import { climate } from './world/biomes.js';
import { Profile } from './accounts.js';
import { apagada } from './opciones.js';

const ON = !apagada('relieve');
export const CELL = 128;          // m a side of the grid of dells (the planet's width is a whole number of them)
const EDGE = 28;                  // a dell's middle stays this far into its cell, so it never reaches the next one
const CHANCE = 0.55;              // cells with a dell (if the land lets it)
const RISE = 1.2;                 // m of hill at its middle, at least (lower, a dell would not show)
const FREE_R = 160;               // m round the village with no dells in a new game
const SEEN_M = 192;               // m past the farthest explored chunk of an old save (what was seen from there too)
const S = 9301;                   // (the seed offset of the dells' hashes)
const NONE = null;
const WAIT = { wait: true };      // (make: its roads are not known here yet)
const RETRY = 1000;               // ms between looks at a cell that waits
const BUDGET = 2;                 // ms of new cells decided per frame (also for the mesas, mesas.js)
const PREFETCH = 2;               // cells each way round the player decided ahead, in the frames that decide none
const RINGS = [0.5, 1], RINGS_MAKE = [0.5, 1, 1.35];   // (overPad and make: the rings looked at, made once)
const POND_SINK = 0.5;            // share of the sinkholes with a pond (if the climate lets it)
const POND_WIDE = 0.35;           // …and of the wide dells whose floor lies DEEP m or more under the hill round it
const DEEP = 1.6;
const PUDDLE_M = [0.35, 0.8];     // m of water over the lowest of the floor (the least and the most)
const FREEBOARD = 0.5;            // m from the water up to the lowest of the rim, at least
const MIN_POND = 0.2;             // m of water at its deepest, at least (less: no pond)
const WET_M = 0.15, DRY_M = 0.25; // m a pond's level rises at most over the one it was decided at, and falls at most under it
const LEFT_M = 0.12;              // m of water left at its deepest in the worst drought (or it would be gone)
const PAST = 24, EASE = 0.9;      // days of weather looked back at, and how much of their change is left a day later (springs, seepage)
// m a day of each kind of weather brings (its slopes drain to it; half from the morning's, half from the afternoon's)
const RAIN_M = { lluvia: 0.035, tormenta: 0.07, granizo: 0.07, aguanieve: 0.03, nieve: 0.012 };
// m a clear day dries per °C of its mean over DRY_C (a grey one, half; a rainy one, none)
const DRY_K = 0.0019, DRY_C = 4.5;
const CL = {};                    // (climate's out: no object per dell)
export const cellKey = (ix, iy) => (ix + 5e5) * 1e6 + iy + 5e5;   // (a number: no string made per height asked)
// The relief at (x, y) with the dells and the mesas (mesas.js), as the mesh has it (for what reads gen.groundAt: the animals, the
// birds, the jumps); under 0 (the water) as gen has it, and the relief as it was when they are off
export function reliefAt(game, x, y) {
  let h = game.world.gen.groundAt(x, y);
  if (!(h > 0)) return h;
  if (game.dells) h = game.dells.padTo(x, y, h);
  return game.mesas ? game.mesas.padTo(x, y, h) : h;
}
// A dell's ground at (x, y), from the relief's h there
function dip(d, x, y, h) {
  const dx = x - d.x, dy = y - d.y, u = (dx * d.c + dy * d.s) / d.e, v = -dx * d.s + dy * d.c, q = Math.sqrt(u * u + v * v) / d.R;
  if (q >= 1) return h;
  // (a wide dell: a broad floor and long gentle sides; a sinkhole: a small floor and steep sides)
  const p = d.soft ? smoothstep(1, 0.3, q) : smoothstep(1, 0.6, q);
  return h * (1 - d.k * p);
}
// May a new cell be decided now? (o: a layer's { frame, t0, spent }) The first of a frame always; then while the cells decided
// in it have taken less than BUDGET ms. A new frame by game.frameNo, or 100 ms on (when nothing is drawn, frameNo stays still)
export function cellBudget(o, game, now) {
  const f = game.frameNo ?? 0;
  if (f !== o.frame || now - o.t0 > 100) { o.frame = f; o.t0 = now; o.spent = 0; return true; }
  return o.spent < BUDGET;
}
// The cells round (x, y) not decided yet, nearest first: decides the first one that may be (the layer's cell(ix, iy)), and
// says whether all are (done: nothing to do there until the player crosses into another cell)
export function prefetch(L, x, y, n, CELL_M, now) {
  const cx = Math.floor(x / CELL_M), cy = Math.floor(y / CELL_M);
  let done = true;
  for (let r = 0; r <= n; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue;
    const key = cellKey(cx + i, cy + j);
    if (L.cells.has(key)) continue;
    done = false;
    const t = L.wait.get(key);
    if (t !== undefined && now - t < RETRY) continue;   // (waiting for its roads: looked at again later)
    L.cell(cx + i, cy + j);
    return false;
  }
  return done;
}
// The ground in dell d at (x, y) (as padTo lays it; the dell alone: nothing else is let onto it)
const groundIn = (d, gen, x, y) => dip(d, x, y, gen.groundAt(x, y));
// The bed of dell d's pond at (x, y): as groundIn, or the height its tile was dug or filled to
function bedIn(d, gen, x, y) {
  const g = d.pond?.digs(), h = g ? g.get(digKey(d, Math.floor(x), Math.floor(y))) : undefined;
  return h !== undefined ? h : groundIn(d, gen, x, y);
}
// (a tile near dell d as a number: no string per look)
const digKey = (d, tx, ty) => (ty - Math.floor(d.y) + 64) * 256 + tx - Math.floor(d.x) + 64;
// How far the level of a pond at (x, y) is on a game day from the one it was decided at, in m: the rain and the drying of the
// PAST days before it, oldest first, each day's change fading after it (EASE). A freezing day changes nothing (under its
// ice); the days before the game began (0 and earlier) count for nothing, so a new game starts at the ponds' own level.
const WX = {};                    // (fieldAt's out: no object per day)
function pondShift(game, day, x, y) {
  const F = game.farm, M = game.days.more;
  let s = 0;
  for (let q = Math.max(1, day - PAST); q < day; q++) {
    const mean = F.fieldAt(q, x, y, WX).mean;
    if (mean <= ICE_C) continue;
    const am = M ? M.weatherAt(q, 8, x, y) : WX.weather, pm = M ? M.weatherAt(q, 17, x, y) : am;
    const rain = ((RAIN_M[am] || 0) + (RAIN_M[pm] || 0)) / 2;
    s = s * EASE + rain;
    if (!rain) s -= Math.max(0, mean - DRY_C) * DRY_K * ((am === 'sol' ? 0.5 : 0.25) + (pm === 'sol' ? 0.5 : 0.25));
    s = Math.max(-DRY_M, Math.min(WET_M, s));
  }
  return s;
}
// A dell's pond: base (m: the level it was decided at), floor (m: the lowest of the dell's floor), rim (m: the lowest of its
// rim); lv (m: its water's level today, worked out once per game day) and ver (goes up when its level or its dug bed change:
// for what is kept of it, the sheet and the banks)
class Pond {
  constructor(D, d, base, floor, rim) {
    this.D = D; this.d = d; this.base = base; this.floor = floor; this.rim = rim;
    this.now = base; this.day = NaN;
    this.dug = null; this.dugSig = 0; this.digV = -1; this.digW = null;
    this.v = 0;
  }
  get lv() {
    const day = this.D.game.farm?.today;
    if (day !== this.day && Number.isFinite(day)) {
      this.day = day;
      const lv = Math.max(this.floor + LEFT_M, this.base + pondShift(this.D.game, day, this.d.x, this.d.y));
      if (lv !== this.now) { this.now = lv; this.v++; }
    }
    return this.now;
  }
  get ver() { this.lv; this.digs(); return this.v; }
  // The tiles dug or filled in its dell: digKey → the height of their ground, or null (none). Looked at again when something is
  // dug somewhere (world.digV). One dug across the oval's edge stays as dry ground (the water ends at the oval); one filled
  // counts always
  digs() {
    const w = this.D.world;
    if (w && (w.digV !== this.digV || w !== this.digW)) {
      this.digV = w.digV; this.digW = w; this.dug = null;
      const d = this.d, L = d.R * d.e;
      let sig = 0;
      if (w.digChunks?.size) for (const [tx, ty, h] of w.digList(Math.floor(d.x - L), Math.floor(d.y - L), Math.ceil(d.x + L), Math.ceil(d.y + L))) {
        const n = inside(d, tx, ty) + inside(d, tx + 1, ty) + inside(d, tx, ty + 1) + inside(d, tx + 1, ty + 1);
        if (!n || (n < 4 && h < groundIn(d, w.gen, tx + 0.5, ty + 0.5))) continue;
        const k = digKey(d, tx, ty);
        (this.dug ||= new Map()).set(k, h);
        sig = (sig + Math.imul(k * 4096 + Math.round(h * 100) + 2048, 2654435761)) | 0;   // (a sum: in any order)
      }
      if (sig !== this.dugSig) { this.dugSig = sig; this.v++; }
    }
    return this.dug;
  }
}
// Is (x, y) inside dell d's oval?
function inside(d, x, y) {
  const dx = x - d.x, dy = y - d.y, u = (dx * d.c + dy * d.s) / d.e, v = -dx * d.s + dy * d.c;
  return u * u + v * v < d.R * d.R;
}
// Contract: game.dells; reset(save), save(out) (dellR, pondR); pondDepth(x, y), pondOf(x, y) (needs.js, three/ponds3d.js); layer padTo/padNear/padSig in world.layers; each(x0, y0, x1, y1, fn) and onGrid (the maps); reliefAt(game, x, y); nearest(x, y) for the console

// (first time: past all that was explored, or round the village in a new game; also for the mesas, mesas.js)
export function seenR(save) {
  let far = 0;
  for (const k of save.explored || []) {
    if (typeof k !== 'string') continue;
    const [a, b] = k.split(','), cx = +a, cy = +b;
    if (Number.isFinite(cx) && Number.isFinite(cy)) far = Math.max(far, distOf((cx + 0.5) * CHUNK, (cy + 0.5) * CHUNK, CENTER.x, CENTER.y));
  }
  return far > 0 ? Math.max(FREE_R, far + SEEN_M) : FREE_R;
}

// Is a road within L m of (x, y)? (on the tiles every 2 m; the roads must be known here: roadsKnown)
export function overRoad(roads, x, y, L) {
  if (roads) for (let j = -L; j <= L; j += 2) for (let i = -L; i <= L; i += 2) if (i * i + j * j <= L * L && roads.onRoad(Math.floor(x + i), Math.floor(y + j))) return true;
  return false;
}
// Is something built, or a place's flattened ground, within L m of (x, y)? (its middle, and two rings round it)
export function overPad(w, x, y, L) {
  if (!w?.padDist) return false;
  if (w.padDist(x, y) < 1) return true;
  for (const f of RINGS) for (let a = 0; a < 8; a++) if (w.padDist(x + Math.cos(a * Math.PI / 4) * L * f, y + Math.sin(a * Math.PI / 4) * L * f) < 1) return true;
  return false;
}

export class Dells {
  constructor(game) {
    this.game = game;
    this.r = Infinity;            // (saved) no dell nearer the village than this: the land seen before them
    this.pr = Infinity;           // (saved) no pond nearer the village than this: the land seen before ponds came
    this.own = false;             // the game's own world (not shared)
    this.cells = new Map();       // cellKey(ix, iy) (not wrapped) → its dell or NONE, once decided (it sticks)
    this.wait = new Map();        // …or when it was last looked at, while its roads are not known here (performance.now ms)
    this.rv = -1; this.pv = -1; this.v = 0;   // (the roads' and the places' versions; v, each time either changes: a dell's d.v is when it was last checked)
    this.bumps = new Map();       // cellKey → how many times its cell changed once it may have been shown (sig)
    this.made = 0;                // (goes up when a cell that waited gets a dell, or a dell is dropped: in sig)
    this.pending = false;         // (did a cell asked wait? near)
    this.bud = { frame: -1, t0: 0, spent: 0 };   // (the time spent deciding new cells this frame: cellBudget)
    this.busyF = -2;              // (the last frame a new cell was decided in: update prefetches only after one with none)
    this.pfKey = -1;              // (the player's cell when all round it were decided: update)
    this.lx = 0; this.ly = 0; this.lv = -1; this.ld = NONE;   // (the last cell asked and its dell, while v is lv: padTo asks the same cell many times)
    this.layer = { add: () => {}, padTo: (x, y, h) => this.padTo(x, y, h), padNear: (x0, y0, x1, y1) => this.near(x0, y0, x1, y1), padSig: (x0, y0, x1, y1) => this.sig(x0, y0, x1, y1) };
  }
  get world() { return this.game.world; }
  get on() { return ON && this.own && Number.isFinite(this.r) && !this.game.live?.joined; }
  reset(save) {
    this.own = !save.sharedWorld && !Profile.server;
    this.cells.clear(); this.wait.clear(); this.bumps.clear(); this.rv = -1; this.lv = -1; this.pfKey = -1;
    this.r = Number.isFinite(save.dellR) && save.dellR >= 0 ? save.dellR : seenR(save);
    this.pr = Number.isFinite(save.pondR) && save.pondR >= 0 ? save.pondR : seenR(save);
    const w = this.world;
    if (ON && this.own && w && !w.layers.includes(this.layer)) w.layers.push(this.layer);
  }
  save(out) {
    if (this.own && Number.isFinite(this.r)) out.dellR = Math.round(this.r);
    if (this.own && Number.isFinite(this.pr)) out.pondR = Math.round(this.pr);
  }
  // (what the ground here is made with: a rectangle's, the changes of its cells alone, for the rest of the land not to be made again)
  sig(x0, y0, x1, y1) {
    if (!this.on) return 'd0';
    const s = `d${this.r},${this.world?.gen?.roadsV ?? 0},${this.game.places?.version ?? 0}`;
    if (x0 === undefined) return `${s},${this.made}`;
    if (!this.bumps.size) return s;
    let n = 0;
    for (let iy = Math.floor(y0 / CELL); iy <= Math.floor(y1 / CELL); iy++) for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) n += this.bumps.get(cellKey(ix, iy)) || 0;
    return n ? `${s},${n}` : s;
  }
  // (and the world is told, only of the ground in dell d's rectangle: scenes.js groundChanged forgets the corners there and
  // groundV goes up, for the physics, physics3d.js, to look again; not touches, which empties every cache of what is built)
  bump(key, d) {
    this.made++; this.lv = -1; this.pfKey = -1; this.bumps.set(key, (this.bumps.get(key) || 0) + 1);
    const L = d.R * d.e;
    this.world?.groundChanged?.(d.x - L, d.y - L, d.x + L, d.y + L);
  }

  // The dell of a cell (ix, iy: cell indices, ix not wrapped), or NONE: { x, y, R, k, c, s, e, soft, v }. fresh: a cell that waits
  // is looked at now (not RETRY ms after the last time), and a new one decided now (not as the frame's budget lets it)
  cell(ix, iy, fresh = false) {
    const gen = this.world?.gen;
    if (!gen) return NONE;
    const pv = this.game.places?.version ?? 0;   // (the roads and the places it keeps clear of, as they are now)
    if (gen.roadsV !== this.rv || pv !== this.pv) { this.rv = gen.roadsV; this.pv = pv; this.v++; }
    if (ix === this.lx && iy === this.ly && this.lv === this.v) return this.ld;   // (the same cell as the last time: no key, no lookup)
    const key = cellKey(ix, iy);   // (by the raw index: its x is on the same side of the seam as the ground asked for)
    let d = this.cells.get(key);
    if (d !== undefined) {
      if (d && d.v !== this.v) d = this.keep(key, d, gen);
      if (!d || d.v === this.v) { this.lx = ix; this.ly = iy; this.lv = this.v; this.ld = d; }   // (not one whose roads are not known yet: keep looks again)
      return d;
    }
    const t = this.wait.get(key), now = performance.now();
    if (t !== undefined && !fresh && now - t < RETRY) { this.pending = true; return NONE; }
    // (a new cell, when the frame's budget lets it: else it waits, to be looked at again in the next frame)
    if (!cellBudget(this.bud, this.game, now) && !fresh) {
      if (t === undefined) { this.wait.set(key, now - RETRY); if (this.wait.size > 4000) this.wait.delete(this.wait.keys().next().value); }
      this.pending = true;
      return NONE;
    }
    d = this.make(ix, iy, wrapIndex(ix, CELL), gen);
    const took = performance.now() - now;
    this.bud.spent += took;
    if (took > 0.2) this.busyF = this.game.frameNo ?? 0;
    if (d === WAIT) {
      this.wait.set(key, now); this.pending = true;
      if (this.wait.size > 4000) this.wait.delete(this.wait.keys().next().value);
      return NONE;
    }
    if (t !== undefined) { this.wait.delete(key); if (d) this.bump(key, d); }   // (it may have been made flat meanwhile)
    if (d) d.v = this.v;
    this.cells.set(key, d);
    if (this.cells.size > 4000) { this.cells.delete(this.cells.keys().next().value); this.lv = -1; }
    return d;
  }
  // Each frame: in one that decided no new cell (nor did the last), the next cell round the player not decided yet
  update() {
    const p = this.game.player, f = this.game.frameNo ?? 0;
    if (!p || !this.on || this.busyF >= f - 1) return;
    const key = cellKey(Math.floor(p.x / CELL), Math.floor(p.y / CELL));
    if (key === this.pfKey) return;
    if (prefetch(this, p.x, p.y, PREFETCH, CELL, performance.now())) this.pfKey = key;
  }
  // The roads or the places have changed since a dell was made: it stays, unless one of them has come onto it (once its roads are
  // known here; until then it stays as it is)
  keep(key, d, gen) {
    const P = this.game.places;
    if (P?.roadsKnown && !P.roadsKnown(d.x, d.y, d.R * d.e)) return d;
    d.v = this.v;
    if (!overRoad(gen.roads, d.x, d.y, d.R * d.e) && !overPad(this.world, d.x, d.y, d.R * d.e)) return d;
    this.cells.set(key, NONE); this.bump(key, d);
    return NONE;
  }
  make(ix, iy, wi, gen) {
    const sd = gen.seed + S;
    if (ihash(wi, iy, sd) > CHANCE) return NONE;
    const span = CELL - 2 * EDGE, x = ix * CELL + EDGE + ihash(wi, iy, sd + 1) * span, y = iy * CELL + EDGE + ihash(wi, iy, sd + 2) * span;
    const sink = ihash(wi, iy, sd + 3) < 0.3;   // (a small sinkhole, steep, or a wide dell, soft)
    const R = sink ? 4 + ihash(wi, iy, sd + 4) * 4 : 10 + ihash(wi, iy, sd + 4) * 8;   // (× e at most EDGE - 1: inside its cell)
    const k = sink ? 0.8 + ihash(wi, iy, sd + 5) * 0.12 : 0.45 + ihash(wi, iy, sd + 5) * 0.3;
    const t = ihash(wi, iy, sd + 6) * Math.PI, e = 1 + ihash(wi, iy, sd + 7) * 0.5, L = R * e;   // (a little oval, turned any way; L: its long half)
    if (distOf(x, y, CENTER.x, CENTER.y) - L < this.r) return NONE;
    if (!(gen.groundAt(x, y) >= RISE)) return NONE;
    // (no road under it or by it: once they are known here, for none to be worked out on this thread)
    const Rr = L + 3, P = this.game.places, M = L + CHUNK;
    if (P?.roadsKnown && !P.roadsKnown(x, y, Rr)) return WAIT;
    if (overRoad(gen.roads, x, y, Rr)) return NONE;
    // (no place nor hamlet in its chunks or the next ones: those that stand at their own height level the ground round them)
    if (P?.entry) for (let cy = Math.floor((y - M) / CHUNK); cy <= Math.floor((y + M) / CHUNK); cy++) for (let cx = Math.floor((x - M) / CHUNK); cx <= Math.floor((x + M) / CHUNK); cx++) if (P.entry(cx, cy)) return NONE;
    // (nothing built near it, and no place's flattened ground)
    const w = this.world;
    if (w?.padDist) {
      if (w.padDist(x, y) < 7) return NONE;
      for (const f of RINGS_MAKE) for (let a = 0; a < 8; a++) if (w.padDist(x + Math.cos(a * Math.PI / 4) * L * f, y + Math.sin(a * Math.PI / 4) * L * f) < 7) return NONE;
    }
    const d = { x, y, R, k, c: Math.cos(t), s: Math.sin(t), e, soft: !sink, pond: null };
    if (distOf(x, y, CENTER.x, CENTER.y) - L >= this.pr) d.pond = this.pondFor(d, wi, iy, sd, gen);
    return d;
  }
  // A dell's pond (Pond), or null
  pondFor(d, wi, iy, sd, gen) {
    if (ihash(wi, iy, sd + 8) >= (d.soft ? POND_WIDE : POND_SINK)) return null;
    if (d.soft && gen.groundAt(d.x, d.y) * d.k < DEEP) return null;
    // (not in a desert, nor where the land is frozen: classify's own lines, biomes.js)
    climate(d.x, d.y, gen.seed, CL);
    if (CL.Tl < 0.32 || CL.Q > 0.5 || (CL.Tl > 0.62 && CL.Ml < 0.46)) return null;
    // (the lowest of the floor, the middle and two rings; the lowest of the rim, on its edge: the oval, turned)
    let floor = groundIn(d, gen, d.x, d.y), rim = Infinity;
    for (let a = 0; a < 16; a++) {
      const ca = Math.cos(a * Math.PI / 8), sa = Math.sin(a * Math.PI / 8), u = ca * d.e, v = sa;
      const ox = u * d.c - v * d.s, oy = u * d.s + v * d.c;   // (a unit of the oval's radius, in the world)
      for (const f of [0.3, 0.55]) floor = Math.min(floor, groundIn(d, gen, d.x + ox * d.R * f, d.y + oy * d.R * f));
      rim = Math.min(rim, gen.groundAt(d.x + ox * d.R, d.y + oy * d.R), groundIn(d, gen, d.x + ox * d.R * 0.85, d.y + oy * d.R * 0.85));
    }
    const want = PUDDLE_M[0] + ihash(wi, iy, sd + 9) * (PUDDLE_M[1] - PUDDLE_M[0]), lv = Math.min(floor + want, rim - FREEBOARD);
    return lv - floor >= MIN_POND ? new Pond(this, d, lv, floor, rim) : null;
  }
  // The dell with a pond whose oval holds (x, y), or null (a dell keeps inside its own cell: only that cell's)
  pondOf(x, y) {
    if (!this.on) return null;
    const d = this.cell(Math.floor(x / CELL), Math.floor(y / CELL));
    return d?.pond && inside(d, x, y) ? d : null;
  }
  // How deep a dell's pond is at (x, y), in m (0: none there, or dry ground on its banks)
  pondDepth(x, y) {
    const d = this.pondOf(x, y), gen = this.world?.gen;
    return d && gen ? Math.max(0, d.pond.lv - bedIn(d, gen, x, y)) : 0;
  }
  // (three/ponds3d.js) The ground under a pond's water at (x, y), as the mesh has it: dug and filled too, or not (raw)
  groundIn(d, x, y, raw = false) { const gen = this.world?.gen; return gen ? (raw ? groundIn : bedIn)(d, gen, x, y) : 0; }
  // (three/ponds3d.js) The height the tile (tx, ty) was dug or filled to in dell d's pond, or undefined (as it was)
  dugIn(d, tx, ty) { return d.pond.digs()?.get(digKey(d, tx, ty)); }
  // (herds.js, through wildlife.js) Goes up when some pond may have changed: a cell decided, the ground dug, a new day's level
  get waterV() { const w = this.world; return (w?.groundV ?? 0) + (w?.digV ?? 0) + Math.max(0, this.game.farm?.today || 0); }
  padTo(x, y, h) {
    if (!this.on) return h;
    const d = this.cell(Math.floor(x / CELL), Math.floor(y / CELL));
    return d ? dip(d, x, y, h) : h;
  }
  // Each dell within this rectangle (raw x: not wrapped, its dell's x on the same side), to fn(d); none when they are off
  each(x0, y0, x1, y1, fn) {
    if (!this.on) return;
    for (let iy = Math.floor(y0 / CELL); iy <= Math.floor(y1 / CELL); iy++) for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) {
      const d = this.cell(ix, iy);
      if (d && d.x + d.R * d.e > x0 && d.x - d.R * d.e < x1 && d.y + d.R * d.e > y0 && d.y - d.R * d.e < y1) fn(d);
    }
  }
  // The dells on a grid of heights (the 3D map's, satpixels.js satHeights: n × n, s m apart from (x0, y0), row by row): only
  // the land above 0 changes (not the water, nor NONE, what is not explored)
  onGrid(H, x0, y0, s, n) {
    const x1 = x0 + (n - 1) * s, y1 = y0 + (n - 1) * s;
    this.each(x0, y0, x1, y1, d => {
      const L = d.R * d.e, i0 = Math.max(0, Math.ceil((d.x - L - x0) / s)), i1 = Math.min(n - 1, Math.floor((d.x + L - x0) / s));
      const j0 = Math.max(0, Math.ceil((d.y - L - y0) / s)), j1 = Math.min(n - 1, Math.floor((d.y + L - y0) / s));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const q = j * n + i; if (H[q] > 0) H[q] = dip(d, x0 + i * s, y0 + j * s, H[q]); }
    });
  }
  // Is a dell within this rectangle? (the rectangle may cross a cell's edge: the cells it touches) undefined: none yet, but a cell
  // it touches waits for its roads (fresh: those are looked at now; mesas.js)
  near(x0, y0, x1, y1, fresh = false) {
    if (!this.on) return false;
    this.pending = false;
    for (let iy = Math.floor(y0 / CELL); iy <= Math.floor(y1 / CELL); iy++) for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) {
      const d = this.cell(ix, iy, fresh);
      if (d && d.x + d.R * d.e > x0 && d.x - d.R * d.e < x1 && d.y + d.R * d.e > y0 && d.y - d.R * d.e < y1) return true;
    }
    return this.pending ? undefined : false;
  }
  // (for the console) The nearest dell to (x, y) within a few cells, or null
  nearest(x, y) {
    let best = null, bd = Infinity;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const d = this.cell(cx + i, cy + j, true), dd = d ? Math.hypot(d.x - x, d.y - y) : Infinity;
      if (dd < bd) { bd = dd; best = d; }
    }
    return best ? { x: Math.round(best.x), y: Math.round(best.y), R: Math.round(best.R), k: +best.k.toFixed(2), sinkhole: !best.soft, pond: best.pond ? +(best.pond.lv - best.pond.floor).toFixed(2) : 0, shift: best.pond ? +(best.pond.lv - best.pond.base).toFixed(3) : 0, far: Math.round(bd) } : null;
  }
}

// (fishing.js) The dell with a pond in the cell of (x, y), whether (x, y) is in its oval or not, or null: a cast from its
// bank is aimed at its water's level (d.pond.lv), not at the world's (WATER_Y)
export function pondNear(dells, x, y) {
  if (!dells?.on) return null;
  const d = dells.cell(Math.floor(x / CELL), Math.floor(y / CELL));
  return d?.pond ? d : null;
}
// (fishing.js, entities.js through game.js) The level of a pond's water at (x, y), or NaN where there is none
export function pondLevel(dells, x, y) {
  const d = dells?.pondOf(x, y);
  return d ? d.pond.lv : NaN;
}

// Ice on a dell's pond: still and shallow, it freezes over once the days there have been freezing. From the field's climate
// at its place (farm.js fieldAt, fieldclimate.js: the day's mean, the same constants as the body's air): frozen while the
// mean of the day before and of today stands at or under ICE_C, so one hard night alone does not do it and a mild day thaws
// it again. Worked out once a day per dell (d.iceDay, d.ice: nothing saved; the clock and the weather are the shared ones).
// Its top stands at the water's level (d.pond.lv): walked on there (entities.js, through needs.js pondIce), neither drunk
// from nor filled at (needs.js waterKind 'ice'), drawn as ice (three/ponds3d.js). Off with the dells (?relieve=0)
const ICE_C = 0;                  // °C: the mean of the last two days at or under this, and the pond is frozen over
const ICE_DAY = {};               // (fieldAt's out: no object per look)
export function pondFrozen(game, d) {
  const F = game?.farm, day = F?.fieldAt ? F.today : NaN;
  if (!d?.pond || !Number.isFinite(day)) return false;
  if (d.iceDay !== day) {
    const a = F.fieldAt(day - 1, d.x, d.y, ICE_DAY).mean, b = F.fieldAt(day, d.x, d.y, ICE_DAY).mean;
    d.iceDay = day; d.ice = (a + b) / 2 <= ICE_C;
  }
  return d.ice;
}
// Is the pond at (x, y) frozen over? (false where there is none)
export function pondIceAt(game, x, y) {
  const d = game?.dells?.pondOf(x, y);
  return !!d && pondFrozen(game, d);
}

// Holes broken in a frozen pond's ice (needs.js: a pick or an axe, a few blows): drunk from, filled at and fished through
// (fishing.js, fishwater.js 'hielo'), drawn as dark discs on the ice (three/ponds3d.js). Kept on the dell for the day they
// were broken (d.holes: [x, y, …], d.holeDay; nothing saved): the next frozen day the pond has frozen over them again.
// Off with the dells (?relieve=0)
export const HOLE_R = 0.3;        // m: a hole's radius
const HOLE_REACH = 0.55;          // m from a hole's middle where it is still the hole (aimed at, cast into)
const HOLES_MAX = 6;              // holes in one pond's ice at most (an older one freezes again)
// The holes in dell d's ice today, as [x, y, …], or null (none, or not frozen: the ice has gone with them)
export function pondHoles(game, d) {
  if (!d?.holes || !pondFrozen(game, d) || d.holeDay !== d.iceDay) return null;
  return d.holes.length ? d.holes : null;
}
// The index (into pondHoles) of the hole at (x, y) in the ice, or -1
export function iceHoleAt(game, x, y) {
  const d = game?.dells?.pondOf(x, y), h = d && pondHoles(game, d);
  if (!h) return -1;
  for (let i = 0; i < h.length; i += 2) if (Math.hypot(h[i] - x, h[i + 1] - y) <= HOLE_REACH) return i;
  return -1;
}
// A hole broken through dell d's ice at (x, y) (one there already: none more)
export function breakIce(game, d, x, y) {
  if (!pondFrozen(game, d)) return false;
  if (d.holeDay !== d.iceDay || !d.holes) { d.holes = []; d.holeDay = d.iceDay; }
  if (iceHoleAt(game, x, y) >= 0) return true;
  if (d.holes.length >= HOLES_MAX * 2) d.holes.splice(0, 2);
  d.holes.push(x, y);
  return true;
}
