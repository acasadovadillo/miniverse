// Puts the hamlets on the real Earth, and looks for the roads between them (run by tools/places.sh in JavaScriptCore's shell, with the
// game's own modules: the land is the one that is played). arguments: 'hamlets' or 'roads'. It prints the text of src/world/placesdata.js.
import { realHeight, reliefOf, toCoast } from '../src/world/earth.js';
import { riverAt } from '../src/world/rivers.js';
import { offTowns } from '../src/world/towns.js';
import { LIMIT, inPlanet } from '../src/world/planet.js';
import { ihash, smoothstep, lerp } from '../src/util.js';
import { WORLD_SEED } from '../src/world/gen.js';
import { B, BIOMES } from '../src/world/biomes.js';
import { Sites, HOME_HITOS } from '../src/world/sites.js';
import { Roads } from '../src/world/roads.js';
import { hamletPlan } from '../src/world/hamlets.js';
import { HAMLET_LIST, HAMLET_CELL, packPoints } from '../src/world/placed.js';
import { HAMLETS } from '../src/world/placesdata.js';

const S = new Sites(WORLD_SEED), CX = 0, CY = 30, FLAT = { f: 1 }, hyp = (x, y) => Math.sqrt(x * x + y * y);
const natural = (x, y) => S.probe(x, y);
const say = t => printErr(t);

// ---------- the hamlets ----------
// How far apart they are, by the height: many on the plain, few in the high mountains; and more of them round the village, where one walks
const spacing = (x, y, H) => { const far = H < 150 ? 2300 : H < 600 ? lerp(2300, 3100, (H - 150) / 450) : H < 1000 ? lerp(3100, 4600, (H - 600) / 400) : 6800; return lerp(950, far, smoothstep(1200, 7000, hyp(x - CX, y - CY))); };
function hamlets() {
  const list = [], land = { wet: (x, y) => { S.probe(x, y); return S.u > 0 || !!BIOMES[S.b].water; }, height: (x, y) => Math.max(0, S.height(x, y)), probe: (x, y) => { S.probe(x, y); return S.u > 0 ? -1 : Math.max(0, S.h); } };
  const R = Math.ceil(LIMIT / (HAMLET_CELL * 16)) + 1;
  for (let iy = -R; iy <= R; iy++) for (let ix = -R; ix <= R; ix++) {
    let best = null, fish = null;
    const mx = (ix + 0.5) * 640, my = (iy + 0.5) * 640;
    if (hyp(mx - CX, my - CY) > LIMIT + 400) continue;
    const sea = toCoast(mx, my, WORLD_SEED);
    if (sea < -500) continue;
    for (let j = 4; j < 36; j++) for (let i = 4; i < 36; i++) {
      const cx = ix * HAMLET_CELL + i, cy = iy * HAMLET_CELL + j, x = cx * 16 + 8.5, y = cy * 16 + 8.5, far = hyp(x - CX, y - CY);
      if (far > LIMIT - 400 || far < 240) continue;
      const d = sea > 700 ? 1600 : toCoast(x, y, WORLD_SEED);
      // (a fishing one: its middle just off the water's edge, on the beach)
      if (d > 8.5 && d < 16 && offTowns(x, y, 400)) {
        const r = riverAt(x, y);
        if (r && r.d < r.bed + 60) continue;
        const L = hamletPlan({ x, y, z: 0, id: Math.floor(ihash(cx, cy, WORLD_SEED + 701) * 1e6), biome: B.BEACH }, land, {});
        if (L.specialty === 'fishing' && L.homes.length >= 3) { const s = L.homes.length + ihash(cx, cy, 91); if (!fish || s > fish.s) fish = { cx, cy, x, y, z: 0, s, H: 1, fish: true }; }
        continue;
      }
      if ((i + j * 2) % 5 || d < 85) continue;   // (one chunk in five)
      const H = realHeight(x, y);
      if (H < 1.5 || !offTowns(x, y, 250)) continue;
      const r = riverAt(x, y);
      if (r && r.d < r.bed + 68) continue;
      const c0 = natural(x, y);
      if (S.u > 0 || S.b === B.ROCKY) continue;
      let lo = c0, hi = c0, sum = c0, bad = false;
      for (const [a, b] of [[-26, -26], [26, -26], [-26, 26], [26, 26], [0, -26], [0, 26], [-26, 0], [26, 0]]) { const h = natural(x + a, y + b); if (S.u > 0) bad = true; lo = Math.min(lo, h); hi = Math.max(hi, h); sum += h; if (hi - lo > 10) { bad = true; break; } }
      if (bad) continue;
      let round = 0;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; round += natural(x + Math.sin(a) * 330, y + Math.cos(a) * 330) / 8; }
      const s = -(hi - lo) * 0.3 + Math.max(-1.2, Math.min(1.5, (round - c0) / 25)) + (r ? 0.8 : 0) + (d < 1500 ? 0.5 : 0) + ihash(cx, cy, 92) * 0.5 - H / 900;
      if (!best || s > best.s) best = { cx, cy, x, y, z: Math.max(2, Math.round(sum / 9 * 4)) / 4, s, H, rough: hi - lo };
    }
    if (best) list.push(best);
    if (fish) { fish.other = best; list.push({ ...fish, s: fish.s + 100 }); }
  }
  // (the best first, and none too near another; the fishing ones, along the coast, first of all)
  list.sort((a, b) => b.s - a.s || a.cy - b.cy || a.cx - b.cx);
  const out = [], used = new Set();
  for (const q of list) {
    const k = `${Math.floor(q.cx / HAMLET_CELL)},${Math.floor(q.cy / HAMLET_CELL)}`, w = q.fish ? lerp(1500, 4200, smoothstep(1500, 9000, hyp(q.x - CX, q.y - CY))) : spacing(q.x, q.y, q.H);
    if (used.has(k) || out.some(p => Math.abs(p.x - q.x) < 7000 && hyp(p.x - q.x, p.y - q.y) < (p.fish && q.fish ? w : Math.min(w, p.fish ? 1300 : spacing(p.x, p.y, p.H))))) continue;
    used.add(k); out.push(q);
  }
  out.sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  say(`hamlets ${out.length}; fishing ${out.filter(q => q.fish).length}; by height <150 ${out.filter(q => q.H < 150).length}, <600 ${out.filter(q => q.H >= 150 && q.H < 600).length}, <1000 ${out.filter(q => q.H >= 600 && q.H < 1000).length}, over ${out.filter(q => q.H >= 1000).length}; worst ground ${Math.max(...out.map(q => q.rough || 0)).toFixed(1)} m`);
  say(`near the village: ${out.filter(q => hyp(q.x - CX, q.y - CY) < 3000).map(q => `${q.cx},${q.cy}${q.fish ? 'f' : ''} ${Math.round(hyp(q.x - CX, q.y - CY))}m z${q.z}`).join('; ')}`);
  return out.map(q => `${q.cx},${q.cy},${Math.round(q.z * 4)}`).join(';');
}

// ---------- the roads ----------
// First on a coarse grid of the whole land (a mean of the ground each 40 m), which finds the valleys and the passes; then along that, with
// the search of the game itself (roads.js way), which climbs no more than a cart can and bridges the streams; and roads.js make, which
// smooths it and takes it round the places by it.
const Q = 40;
function roads() {
  const R = new Roads(WORLD_SEED, false), N = Math.ceil(LIMIT * 2 / Q) + 2, X0 = CX - LIMIT - Q, Y0 = CY - LIMIT - Q, h = new Float32Array(N * N).fill(NaN);
  const nodes = [...HAMLET_LIST.map(q => R.hamletNode(R.sites.at(q.cx, q.cy))), R.node('home'), ...R.landmark()];
  // (NaN not looked at, -1e6 not to be gone through: the sea, a river too wide for a bridge)
  const at = (i, j) => {
    const k = j * N + i; let v = h[k];
    if (v === v) return v;
    const x = X0 + i * Q, y = Y0 + j * Q;
    v = natural(x, y);
    if (!inPlanet(x, y) || (S.u > 0 && S.c.C < 0.37) || S.c.C < 0.375) v = -1e6;
    else { const r = riverAt(x, y); if (r && r.hw > 3.6 && r.d < r.hw + Q * 0.75) v = -1e6; else if (r && r.hw > 0.5 && r.d < Q * 0.7) v = -5e3 - Math.max(0, v); else v = (v + Math.max(0, natural(x + 13, y + 9)) + Math.max(0, natural(x - 13, y - 9))) / 3; }
    return (h[k] = v);
  };
  const G = new Float32Array(N * N), from = new Int32Array(N * N), mark = new Int32Array(N * N), done = new Int32Array(N * N);
  let run = 0;
  const heap = [], hf = [];
  const push = (k, f) => { let i = heap.length; heap.push(k); hf.push(f); while (i > 0) { const p = (i - 1) >> 1; if (hf[p] <= f) break; heap[i] = heap[p]; hf[i] = hf[p]; i = p; } heap[i] = k; hf[i] = f; };
  const pop = () => { const top = heap[0], lk = heap.pop(), lf = hf.pop(), n = heap.length; if (n) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= n) break; if (c + 1 < n && hf[c + 1] < hf[c]) c++; if (hf[c] >= lf) break; heap[i] = heap[c]; hf[i] = hf[c]; i = c; } heap[i] = lk; hf[i] = lf; } return top; };
  const cellOf = n => [Math.round((n.x - X0) / Q), Math.round((n.y - Y0) / Q)];
  // (the other hamlets are gone round)
  const full = new Set(); for (const n of nodes) if (n.r > 20) { const [i, j] = cellOf(n); for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) full.add((j + b) * N + i + a); }
  function coarse(a, b) {
    run++; heap.length = hf.length = 0;
    const [ai, aj] = cellOf(a), [bi, bj] = cellOf(b), goal = bj * N + bi, near = (i, j) => (Math.abs(i - ai) < 3 && Math.abs(j - aj) < 3) || (Math.abs(i - bi) < 3 && Math.abs(j - bj) < 3), pad = 90;
    const i0 = Math.max(1, Math.min(ai, bi) - pad), i1 = Math.min(N - 2, Math.max(ai, bi) + pad), j0 = Math.max(1, Math.min(aj, bj) - pad), j1 = Math.min(N - 2, Math.max(aj, bj) + pad);
    const s = aj * N + ai; G[s] = 0; from[s] = -1; mark[s] = run; push(s, 0);
    while (heap.length) {
      const k = pop(); if (done[k] === run) continue; done[k] = run;
      if (k === goal) { const out = []; for (let q = k; q >= 0; q = from[q]) out.push([X0 + (q % N) * Q, Y0 + Math.floor(q / N) * Q]); out.cost = G[k] * Q; return out.reverse(); }
      const i = k % N, j = (k / N) | 0; let hk = at(i, j); const wetK = hk < -1e3; if (hk < -9e5) hk = 0; else if (wetK) hk = -hk - 5e3;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const a2 = i + di, c = j + dj, kk = c * N + a2;
        if (a2 < i0 || a2 > i1 || c < j0 || c > j1 || done[kk] === run) continue;
        let v = at(a2, c); const close = near(a2, c);
        if (v < -9e5) { if (!close) continue; v = hk; }
        if (full.has(kk) && !close) continue;
        const wet = v < -1e3; if (wet) v = -v - 5e3;
        const len = di && dj ? Math.SQRT2 : 1, sl = Math.abs(v - hk) / (len * Q), cost = G[k] + len * (1 + 22 * sl * sl + (sl > 0.16 ? (sl - 0.16) * 40 : 0)) * (wet ? 1.6 : 1) + (wet && !wetK ? 5 : 0);
        if (mark[kk] === run && cost >= G[kk]) continue;
        mark[kk] = run; G[kk] = cost; from[kk] = k; push(kk, cost + hyp(a2 - bi, c - bj));
      }
    }
    return null;
  }
  // (the pairs with no third one nearer to both)
  const dist = (p, q) => hyp(p.x - q.x, p.y - q.y), pairs = [];
  for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
    const a = nodes[i], b = nodes[j], d = dist(a, b);
    if (d > 14000 || nodes.some(c => c !== a && c !== b && c.r > 20 && Math.max(dist(a, c), dist(b, c)) < d)) continue;
    pairs.push([a, b, d]);
  }
  const raw = [];
  for (const [a, b, d] of pairs) { const w = coarse(a, b); if (!w) continue; let l = 0; for (let k = 1; k < w.length; k++) l += hyp(w[k][0] - w[k - 1][0], w[k][1] - w[k - 1][1]); raw.push({ a, b, d, w, l, cost: w.cost }); }
  say(`pairs ${pairs.length}, with a way ${raw.length}`);
  // (the cheapest first: one much longer than the straight line, or dear, only if nothing joins its two ends yet)
  raw.sort((p, q) => p.cost - q.cost);
  const boss = new Map(), root = n => { while (boss.get(n) && boss.get(n) !== n) n = boss.get(n); return n; };
  const out = []; let sum = 0, lost = 0, bridges = 0, gone = 0, dots = 0, steepest = 0;
  for (const q of raw) {
    const ra = root(q.a), rb = root(q.b);
    if (ra === rb && (q.cost > 2.1 * q.d || q.l > 1.7 * q.d)) continue;
    const [a, b] = q.a.id < q.b.id ? [q.a, q.b] : [q.b, q.a], via = a === q.a ? q.w : q.w.slice().reverse();
    // (its line, softened, every 8 m: the strip the search keeps to)
    let L = via.map(p => p.slice()); L[0] = [a.x, a.y]; L[L.length - 1] = [b.x, b.y];
    for (let t = 0; t < 2; t++) L = L.map((p, i) => i && i < L.length - 1 ? [(p[0] * 2 + L[i - 1][0] + L[i + 1][0]) / 4, (p[1] * 2 + L[i - 1][1] + L[i + 1][1]) / 4] : p);
    const V = []; for (let i = 0; i + 1 < L.length; i++) { const n = Math.ceil(hyp(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]) / 16); for (let k = 0; k < n; k++) V.push([L[i][0] + (L[i + 1][0] - L[i][0]) * k / n, L[i][1] + (L[i + 1][1] - L[i][1]) * k / n]); } V.push(L[L.length - 1]);
    let r = null;
    for (const wide of [64, 130, 260]) if ((r = R.trace({ id: `${a.id}>${b.id}`, a, b, len: q.d, wide, via: V }))) break;
    if (!r) { lost++; say(`no way: ${a.id} > ${b.id} (${Math.round(q.d)} m)`); continue; }
    boss.set(ra, rb);
    out.push(keep(r)); sum += r.len; bridges += r.bridges.length;
    for (let i = 0; i + 1 < r.n; i++) if (!r.dry[i]) gone += r.at[i + 1] - r.at[i];
    for (let i = 0; i + 4 < r.n; i += 2) { const s = Math.abs(S.height(r.pts[i * 2], r.pts[i * 2 + 1]) - S.height(r.pts[i * 2 + 8], r.pts[i * 2 + 9])) / (r.at[i + 4] - r.at[i]); if (s > 0.4) dots++; steepest = Math.max(steepest, s); }
  }
  const groups = new Map(); for (const n of nodes) { const r = root(n); groups.set(r, (groups.get(r) || 0) + 1); }
  say(`roads ${out.length}, ${Math.round(sum / 1000)} km, bridges ${bridges}, cut ${Math.round(gone)} m, not found ${lost}, pieces of the net ${[...groups.values()].sort((p, q) => q - p).slice(0, 12).join(' ')}; 16 m steeper than 0.4: ${dots}, steepest ${steepest.toFixed(2)}`);
  return `[\n${out.map(v => JSON.stringify(v)).join(',\n')}\n]`;
}
// A road as it is kept (placed.js): the points that make its line to a metre, always those of its bridges
function keep(r) {
  const P = []; for (let i = 0; i < r.n; i++) P.push([r.pts[i * 2], r.pts[i * 2 + 1]]);
  const must = i => i === 0 || i === r.n - 1, by = p => r.bridges.some(b => Math.abs(p[0] - b.x) < b.L / 2 + 3 && Math.abs(p[1] - b.y) < b.L / 2 + 3), on = new Uint8Array(r.n);
  const cut = (a, b) => { let w = -1, far = 1; const dx = P[b][0] - P[a][0], dy = P[b][1] - P[a][1], l = dx * dx + dy * dy || 1; for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, ((P[i][0] - P[a][0]) * dx + (P[i][1] - P[a][1]) * dy) / l)), d = hyp(P[i][0] - P[a][0] - t * dx, P[i][1] - P[a][1] - t * dy); if (d > far) { far = d; w = i; } } if (w > 0) { on[w] = 1; cut(a, w); cut(w, b); } else if (b - a > 200) { w = (a + b) >> 1; on[w] = 1; cut(a, w); cut(w, b); } };
  let last = 0; on[0] = on[r.n - 1] = 1;
  for (let i = 1; i < r.n; i++) if (must(i) || by(P[i])) { on[i] = 1; cut(last, i); last = i; }
  const pts = P.filter((_, i) => on[i]), gaps = [], x = Math.round(P[0][0]), y = Math.round(P[0][1]);
  for (let i = 0; i + 1 < r.n; i++) if (!r.dry[i]) { const g = gaps[gaps.length - 1], a = Math.round(r.at[i]), b = Math.round(r.at[i + 1]); if (g && a <= g[1] + 1) g[1] = b; else gaps.push([a, b]); }
  return [r.a.id, r.b.id, x, y, packPoints(pts, x, y), r.bridges.map(b => [b.x, b.y, b.yaw ? 1 : 0, b.L, b.w]), gaps];
}

// (are the landmarks of sites.js still what the land gives?)
function landmarks() {
  const L = new Sites(WORLD_SEED); L.anyway = true;
  while (!L.hunt());
  const is = JSON.stringify(Object.fromEntries([...L.hitos].map(([k, v]) => [k, v.site || v.id]).sort())), was = JSON.stringify(Object.fromEntries(Object.entries(HOME_HITOS).sort()));
  if (is !== was) say(`THE LANDMARKS HAVE CHANGED: put these in sites.js (HOME_HITOS) and run it again: ${is}`);
}

const head = '// Made by tools/places.sh: do not edit. The hamlets of the Earth (chunk, chunk, height in quarters of a metre) and the roads between\n// them, looked for on the land of earthdata.js and riverdata.js (their sources, there); what each thing is: placed.js\n';
if (arguments[0] === 'hamlets') print(`${head}export const HAMLETS = '${hamlets()}';\nexport const ROADS = [];`);
else { landmarks(); print(`${head}export const HAMLETS = '${HAMLETS}';\nexport const ROADS = ${roads()};`); }
