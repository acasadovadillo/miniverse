// The undergrowth: the ferns, brambles, saplings, tall herbs, reeds, dead branches and fallen leaves between the trees. Where
// each one stands comes from the world's seed and its own trees alone, so it is the same for everybody, and nothing of it is
// saved or sent. It is only for the eye: no collision, nothing to gather. Drawn by three/nature3d.js (buildGround), which leaves
// out what stands where something is built, tilled, dug or mown. Plants gather where they would: ferns in the shade of the
// woods, brambles and saplings at their edges and round the bushes, herbs in patches of the open meadow, reeds along the water.
// No Three here. ?vegetation=0: none of it, and the trees of before
import { cityOwn } from './city.js';
import { CHUNK } from './gen.js';
import { canopyOf } from './treedims.js';
import * as village from './village.js';
import { ihash, vnoise } from '../util.js';
import { apagada } from '../opciones.js';

export const UNDER = !apagada('vegetation');
export const FERN = 0, BRAMBLE = 1, SAPLING = 2, HERB = 3, REED = 4, STICK = 5, LEAVES = 6;
const B = { MEADOW: 3, FOREST: 4, PINES: 5, SWAMP: 6, SNOW: 8, ROCKY: 9 };
const GREEN = new Set([B.MEADOW, B.FOREST, B.PINES, B.SWAMP]), NEEDLE = new Set(['pine', 'snowPine']);
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const REACH = 4.2, SH = new Float32Array(CHUNK * CHUNK), ND = new Float32Array(CHUNK * CHUNK), FT = new Float32Array(CHUNK * CHUNK);

// What grows in a chunk: { list: [{ kind, tx, ty, x, y, s (size), rot, u (0-1), needle }], shade: how much of each tile its trees
// cover (0 none, 1 under one, more where crowns meet) }. Kept on the generator (as its own cache), some 200 chunks
export function underOf(gen, cx, cy) {
  const cache = (gen.under ||= new Map()), key = `${cx},${cy},${gen.roadsV || 0}`, had = cache.get(key);
  if (had) return had;
  const X0 = cx * CHUNK, Y0 = cy * CHUNK, S = gen.seed, list = [];
  SH.fill(0); ND.fill(0); FT.fill(0);
  // (the crowns of this chunk and of the ones round it that reach it; FT: too near a trunk, a rock or a bush for a plant)
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of gen.content(cx + i, cy + j).objects) {
    const R = canopyOf(o) * 1.3, solid = o.col ? 0.75 + o.col.r * 0.5 : 0, bush = o.kind === 'bush', reach = R || (bush ? 2.4 : solid);
    if (!reach || o.x < X0 - REACH || o.y < Y0 - REACH || o.x > X0 + CHUNK + REACH || o.y > Y0 + CHUNK + REACH) continue;
    const x0 = Math.max(0, Math.floor(o.x - reach - X0)), x1 = Math.min(CHUNK - 1, Math.floor(o.x + reach - X0)), y0 = Math.max(0, Math.floor(o.y - reach - Y0)), y1 = Math.min(CHUNK - 1, Math.floor(o.y + reach - Y0));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(X0 + x + 0.5 - o.x, Y0 + y + 0.5 - o.y), q = y * CHUNK + x;
      if (d < solid) FT[q] = 1;
      if (d >= reach) continue;
      const v = R ? 1 - ss(0.45 * R, R, d) : bush ? 0.4 * (1 - d / reach) : 0;
      SH[q] += v; if (NEEDLE.has(o.kind)) ND[q] += v;
    }
  }
  const near = gen.nearVillage(cx, cy), f = gen.field(cx, cy), res = (f.n - 1) / CHUNK;
  for (let y = 0; y < CHUNK; y++) for (let x = 0; x < CHUNK; x++) {
    const tx = X0 + x, ty = Y0 + y, q = y * CHUNK + x, sh = SH[q];
    if (FT[q] || gen.roads?.onRoad(tx, ty) || cityOwn(tx, ty)) continue;
    const b = gen.biomeAt(tx + 0.5, ty + 0.5), green = GREEN.has(b);
    if (!green && b !== B.ROCKY) continue;
    const jx = tx + 0.2 + ihash(tx, ty, S + 301) * 0.6, jy = ty + 0.2 + ihash(tx, ty, S + 302) * 0.6;
    const open = near ? village.clearing(jx, jy) : 1;
    if (open < 1 || (near && village.keepClear(jx, jy))) continue;
    const wet = f.wet[Math.round((y + 0.5) * res) * f.n + Math.round((x + 0.5) * res)], a = ihash(tx, ty, S + 303), u = ihash(tx, ty, S + 304);
    const P = vnoise(tx * 0.13, ty * 0.13, S + 305), Q = vnoise(tx * 0.27 + 9, ty * 0.27, S + 306), needle = sh > 0 && ND[q] > sh * 0.5;
    const put = (kind, s) => list.push({ kind, tx, ty, x: jx, y: jy, s: s * (0.78 + 0.5 * u), rot: ihash(tx, ty, S + 307) * Math.PI * 2, u, needle });
    // The bank: reeds in stands, thick where they are and none between (more of them in a swamp)
    if (green && wet > -0.9) { if (wet < 0.35 && a < (b === B.SWAMP ? 0.75 : 0.85) * ss(0.42, 0.6, P * 0.6 + Q * 0.4)) put(REED, 1); continue; }
    if (b === B.SWAMP) { if (a < 0.1 + 0.4 * ss(0.5, 0.7, Q)) put(REED, 0.9); else if (a > 0.9) put(FERN, 0.9); continue; }
    if (b === B.ROCKY) { if (a < 0.05 * ss(0.4, 0.6, Q)) put(HERB, 0.6); continue; }
    const wood = ss(0.25, 0.8, sh), edge = ss(0.05, 0.3, sh) * (1 - ss(0.55, 1.1, sh));
    let t = a;   // (one roll for all of them: at most one plant a tile)
    if ((t -= wood * (needle ? 0.26 : 0.46) * ss(0.32, 0.56, P)) < 0) put(FERN, 1);
    else if ((t -= (edge * 0.46 + wood * 0.07) * ss(0.42, 0.62, Q)) < 0) put(BRAMBLE, 1);
    else if ((t -= edge * 0.05 + wood * 0.018) < 0) put(SAPLING, 1);
    else if ((t -= wood * 0.035) < 0) put(STICK, 1);
    else if ((t -= wood * (needle ? 0.07 : 0.2)) < 0) put(LEAVES, 1);
    else if (b !== B.PINES && (t -= (1 - wood) * (0.02 + 0.3 * ss(0.56, 0.74, Q * 0.6 + P * 0.4)) + edge * 0.06) < 0) put(HERB, 1);
  }
  const out = { list, shade: Float32Array.from(SH) };
  cache.set(key, out);
  if (cache.size > 220) cache.delete(cache.keys().next().value);
  return out;
}
// Which of a chunk's plants stand on a tile of the set (the mown ones: world3d.js makes the cover again when that changes)
export function underCut(gen, cx, cy, tiles) {
  let s = '';
  if (UNDER && tiles.size) for (const p of underOf(gen, cx, cy).list) if (tiles.has(`${p.tx},${p.ty}`)) s += `${p.tx},${p.ty};`;
  return s;
}
