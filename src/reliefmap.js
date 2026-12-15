// The dells and the mesas of the whole land explored, for the maps (dells.js, mesas.js: a cell of theirs is decided as one nears it,
// and forgotten when the game is closed, so a map opened again showed only those near the player). While a map is open, its
// explored cells are decided here a few at a time, the nearest to what it looks at first: one thing a frame (a cell of dells, one
// of mesas, or a step of the roads there), within the cells' own budget (dells.js cellBudget). By their very same function
// (cell), so each comes out just as it would on getting there; nothing is saved. Where the roads are not known yet (explore.js
// roadsKnown), the ground worker works them out round there, a circle at a time (warmFar), as it does for the roads ahead.
// Off with the dells and mesas (?relieve=0).
// Contract: surveyRelief(game, x, y), once a frame (or a look) with the middle of the open map; returns whether all is decided
import { CHUNK } from './world/gen.js';
import { nearX, wrapIndex, wrapX, NORTH, SOUTH } from './world/planet.js';
import { CELL as DELL, cellKey } from './dells.js';
import { CELL as MESA } from './mesas.js';

const N = MESA / CHUNK, K = MESA / DELL;    // (chunks, and cells of dells, along a cell of mesas: 16 and 2)
const READ = 600, LOOKS = 60;               // explored chunks read, and cells looked at, at most in a frame
const MAX = 500;                            // mesas' cells decided at most, the nearest (2000 of dells: half of what is kept)
const ALL_R = 800;                          // m round the middle of the map that are looked at with the whole map shown
const MOVED = 400;                          // m the map moves for the nearest ones to be looked for again
const S = new WeakMap();                    // game → what is being done: { gen, n, it, set, list, i, left, x, y }

export function surveyRelief(game, x, y) {
  const D = game?.dells, M = game?.mesas, w = game?.world, gen = w?.gen, E = game?.mapSeen;
  if (!D?.on || !M || !gen || !E || !Number.isFinite(x) || !Number.isFinite(y)) return true;
  let s = S.get(game);
  const far = s && Math.hypot(nearX(x, s.x) - s.x, y - s.y) > MOVED;
  // (from the start: another world, the dells laid anew (D.rel), more explored once the last round is over, or the map gone elsewhere)
  if (!s || s.gen !== gen || s.rel !== D.rel || s.E !== E || (s.done && s.n !== E.size) || (far && s.list)) S.set(game, s = { gen, rel: D.rel, E, n: E.size, it: E.values(), set: new Set(), list: null, i: 0, left: false, done: false, x, y });
  if (s.done) return true;
  if (!s.list && E.all) {   // (the whole map, /map show: those round what it looks at)
    for (let ix = Math.floor((x - ALL_R) / MESA); ix <= Math.floor((x + ALL_R) / MESA); ix++) for (let iy = Math.floor((y - ALL_R) / MESA); iy <= Math.floor((y + ALL_R) / MESA); iy++) if ((iy + 1) * MESA > NORTH && iy * MESA < SOUTH) s.set.add(cellKey(Math.floor(wrapX((ix + 0.5) * MESA) / MESA), iy));
    s.list = order(s);
  }
  if (!s.list) {
    for (let k = 0; k < READ; k++) {
      const q = s.it.next();
      if (q.done) { s.list = order(s); break; }
      const c = typeof q.value === 'string' ? q.value.indexOf(',') : -1, cx = c > 0 ? +q.value.slice(0, c) : NaN, cy = c > 0 ? +q.value.slice(c + 1) : NaN;
      if (Number.isInteger(cx) && Number.isInteger(cy)) s.set.add(cellKey(Math.floor(wrapIndex(cx, CHUNK) / N), Math.floor(cy / N)));
    }
    return false;
  }
  const P = game.places, L = s.list;
  let asked = false;
  for (let k = 0; k < LOOKS; k++, s.i++) {
    if (s.i >= L.length) {   // (a round over: another one for those that wait, if there are)
      s.done = !s.left; s.i = 0; s.left = false;
      return s.done;
    }
    const ix = L[s.i][0], iy = L[s.i][1], mx = (ix + 0.5) * MESA, my = (iy + 0.5) * MESA;
    let todo = !M.cells.has(cellKey(ix, iy));
    for (let q = 0; q < K * K && !todo; q++) todo = !D.cells.has(cellKey(ix * K + q % K, iy * K + Math.floor(q / K)));
    if (!todo) continue;
    s.left = true;
    if (P?.roadsKnown && !P.roadsKnown(mx, my, MESA * 1.22)) {   // (its corners, and a mesa's reach out of its middle)
      if (!asked) { asked = true; if (P.warmFar?.(mx, my)) return false; }   // (a step of it done here: enough for this frame)
      continue;
    }
    const now = performance.now();
    for (let q = 0; q < K * K; q++) {
      const a = ix * K + q % K, b = iy * K + Math.floor(q / K);
      if (!D.cells.has(cellKey(a, b))) { if (D.ready(a, b, now)) { D.cell(a, b); return false; } todo = false; }   // (todo false: a dell there still waits)
    }
    if (todo && M.ready(ix, iy, now)) { if (M.prefit(ix, iy)) M.cell(ix, iy); return false; }   // (its dells first: it waits for them. Its hill, a step a frame)
  }
  return false;
}
// The cells of mesas with something explored, the nearest first, each by its index on the side of the seam the map looks at
function order(s) {
  const out = [];
  for (const k of s.set) {
    const ix = Math.floor(k / 1e6) - 5e5, iy = k % 1e6 - 5e5, mx = nearX((ix + 0.5) * MESA, s.x);
    out.push([Math.floor(mx / MESA), iy, Math.hypot(mx - s.x, (iy + 0.5) * MESA - s.y)]);
  }
  out.sort((a, b) => a[2] - b[2]);
  if (out.length > MAX) out.length = MAX;
  s.set = null;
  return out;
}
