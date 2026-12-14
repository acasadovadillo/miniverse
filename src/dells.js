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
// touches a shore, a river or the sea; with no water of its own (the water comes from the climate: wetness), no ponds yet.
// In a shared world (a guest, or a server's world) there are none yet: r is the host's own. While others play in the host's
// world (live.joined) they are off too, like the mesas, so host and guests stand on the same ground (dellR is not shared yet).
// Off with ?relieve=0 (opciones.js: the relief as it was).
import { CHUNK } from './world/gen.js';
import { CENTER } from './world/village.js';
import { distOf, wrapIndex } from './world/planet.js';
import { ihash, smoothstep } from './util.js';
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
// Contract: game.dells; reset(save), save(out) (dellR); layer padTo/padNear/padSig in world.layers; each(x0, y0, x1, y1, fn) and onGrid (the maps); reliefAt(game, x, y); nearest(x, y) for the console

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

export class Dells {
  constructor(game) {
    this.game = game;
    this.r = Infinity;            // (saved) no dell nearer the village than this: the land seen before them
    this.own = false;             // the game's own world (not shared)
    this.cells = new Map();       // "ix,iy" (not wrapped) → its dell or NONE, for the roads of roadsV
    this.roadsV = '';            // (the roads' and the places' versions the cells were made with)
    this.layer = { add: () => {}, padTo: (x, y, h) => this.padTo(x, y, h), padNear: (x0, y0, x1, y1) => this.near(x0, y0, x1, y1), padSig: () => this.sig() };
  }
  get world() { return this.game.world; }
  get on() { return ON && this.own && Number.isFinite(this.r) && !this.game.live?.joined; }
  reset(save) {
    this.own = !save.sharedWorld && !Profile.server;
    this.cells.clear();
    this.r = Number.isFinite(save.dellR) && save.dellR >= 0 ? save.dellR : seenR(save);
    const w = this.world;
    if (ON && this.own && w && !w.layers.includes(this.layer)) w.layers.push(this.layer);
  }
  save(out) { if (this.own && Number.isFinite(this.r)) out.dellR = Math.round(this.r); }
  sig() { return this.on ? `d${this.r},${this.world?.gen?.roadsV ?? 0},${this.game.places?.version ?? 0}` : 'd0'; }

  // The dell of a cell (ix, iy: cell indices, ix not wrapped), or NONE: { x, y, R, k, c, s, e, soft }
  cell(ix, iy) {
    const gen = this.world?.gen;
    if (!gen) return NONE;
    const pv = `${gen.roadsV},${this.game.places?.version ?? 0}`;   // (the roads and the places it keeps clear of, as they are now)
    if (pv !== this.roadsV) { this.roadsV = pv; this.cells.clear(); }
    const wi = wrapIndex(ix, CELL), key = `${ix},${iy}`;   // (by the raw index: its x is on the same side of the seam as the ground asked for)
    let d = this.cells.get(key);
    if (d === undefined) {
      d = this.make(ix, iy, wi, gen);
      this.cells.set(key, d);
      if (this.cells.size > 4000) this.cells.delete(this.cells.keys().next().value);
    }
    return d;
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
    // (no road under it or by it)
    const roads = gen.roads, Rr = L + 3;
    if (roads) for (let j = -Rr; j <= Rr; j += 2) for (let i = -Rr; i <= Rr; i += 2) if (i * i + j * j <= Rr * Rr && roads.onRoad(Math.floor(x + i), Math.floor(y + j))) return NONE;
    // (no place nor hamlet in its chunks or the next ones: those that stand at their own height level the ground round them)
    const P = this.game.places, M = L + CHUNK;
    if (P?.entry) for (let cy = Math.floor((y - M) / CHUNK); cy <= Math.floor((y + M) / CHUNK); cy++) for (let cx = Math.floor((x - M) / CHUNK); cx <= Math.floor((x + M) / CHUNK); cx++) if (P.entry(cx, cy)) return NONE;
    // (nothing built near it, and no place's flattened ground)
    const w = this.world;
    if (w?.padDist) {
      if (w.padDist(x, y) < 7) return NONE;
      for (const f of [0.5, 1, 1.35]) for (let a = 0; a < 8; a++) if (w.padDist(x + Math.cos(a * Math.PI / 4) * L * f, y + Math.sin(a * Math.PI / 4) * L * f) < 7) return NONE;
    }
    return { x, y, R, k, c: Math.cos(t), s: Math.sin(t), e, soft: !sink };
  }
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
  // Is a dell within this rectangle? (the rectangle may cross a cell's edge: the cells it touches)
  near(x0, y0, x1, y1) {
    if (!this.on) return false;
    for (let iy = Math.floor(y0 / CELL); iy <= Math.floor(y1 / CELL); iy++) for (let ix = Math.floor(x0 / CELL); ix <= Math.floor(x1 / CELL); ix++) {
      const d = this.cell(ix, iy);
      if (d && d.x + d.R * d.e > x0 && d.x - d.R * d.e < x1 && d.y + d.R * d.e > y0 && d.y - d.R * d.e < y1) return true;
    }
    return false;
  }
  // (for the console) The nearest dell to (x, y) within a few cells, or null
  nearest(x, y) {
    let best = null, bd = Infinity;
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
    for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
      const d = this.cell(cx + i, cy + j), dd = d ? Math.hypot(d.x - x, d.y - y) : Infinity;
      if (dd < bd) { bd = dd; best = d; }
    }
    return best ? { x: Math.round(best.x), y: Math.round(best.y), R: Math.round(best.R), k: +best.k.toFixed(2), sinkhole: !best.soft, far: Math.round(bd) } : null;
  }
}
