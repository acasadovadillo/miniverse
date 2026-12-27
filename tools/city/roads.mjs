// Writes src/world/cityroads.js: the roads from the city's outermost streets to the hamlets nearest to it on each side, looked for on the
// land as those between hamlets (tools/places.mjs). Run after data.py, with tools/city/roads.sh; the city's ground and streets as they are.
import '../../src/world/gen.js';
import { WORLD_SEED } from '../../src/world/gen.js';
import { CITY, allStreets, inCity } from '../../src/world/city.js';
import { HAMLET_LIST, packPoints } from '../../src/world/placed.js';
import { Roads } from '../../src/world/roads.js';

const R = new Roads(WORLD_SEED), hyp = Math.hypot, ends = [], HALF = CITY.half;
for (const s of allStreets()) if (s.kind > 0) {
  const p = s.pts, n = p.length;
  for (const [i, k, e] of [[0, 2, s.e0], [n - 2, n - 4, s.e1]]) {
    const x = p[i] - CITY.x, y = p[i + 1] - CITY.y;
    if (e !== 1 || Math.max(Math.abs(x), Math.abs(y)) < HALF - 260 || Math.max(Math.abs(x), Math.abs(y)) > HALF + 130) continue;
    const l = hyp(p[i] - p[k], p[i + 1] - p[k + 1]) || 1;
    ends.push({ x: p[i], y: p[i + 1], dx: (p[i] - p[k]) / l, dy: (p[i + 1] - p[k + 1]) / l, half: s.half, name: s.name });
  }
}
const keep = r => {
  const P = []; for (let i = 0; i < r.n; i++) P.push([r.pts[i * 2], r.pts[i * 2 + 1]]);
  const by = p => r.bridges.some(b => hyp(p[0] - b.x, p[1] - b.y) < b.L / 2 + 5), on = P.map((p, i) => i === 0 || i === r.n - 1 || by(p) || i % 3 === 0), pts = P.filter((_, i) => on[i]), gaps = [], x = Math.round(P[0][0]), y = Math.round(P[0][1]);
  for (let i = 0; i + 1 < r.n; i++) if (!r.dry[i]) { const g = gaps[gaps.length - 1], a = Math.round(r.at[i]), b = Math.round(r.at[i + 1]); if (g && a <= g[1] + 1) g[1] = b; else gaps.push([a, b]); }
  return [r.a.id, r.b.id, x, y, packPoints(pts, x, y), r.bridges.map(b => [b.x, b.y, b.yaw ? 1 : 0, b.L, b.w]), gaps];
};
const gates = [], roads = [], round = v => Math.round(v * 100) / 100;
for (const i of [419, 433, 416, 406]) {
  const h = HAMLET_LIST[i], node = R.node(`${h.cx},${h.cy}`);
  if (!node) { printErr(`no hamlet ${i}`); continue; }
  const best = ends.map(e => { const d = hyp(h.x - e.x, h.y - e.y); return [d * (1.25 - 0.35 * ((h.x - e.x) * e.dx + (h.y - e.y) * e.dy) / d), e]; }).sort((a, b) => a[0] - b[0]);
  for (const [, e] of best.slice(0, 5)) {
    const id = `g${gates.length}`, a = { id, kind: 'gate', x: e.x, y: e.y, ports: [[e.x, e.y, e.dx, e.dy]], r: 0 }, len = hyp(h.x - e.x, h.y - e.y);
    let r = null;
    for (const wide of [160, 320]) if ((r = R.trace({ id: `${id}>${node.id}`, a, b: node, len, wide, via: line(e, h) }))) break;
    if (!r) continue;
    gates.push([id, round(e.x), round(e.y), round(e.dx), round(e.dy)]); roads.push(keep(r));
    printErr(`${e.name || 'a street'} → hamlet ${i}: ${Math.round(r.len)} m, ${r.bridges.length} bridges, cut ${[...r.dry].filter(v => !v).length}`);
    break;
  }
}
function line(e, h) { const n = Math.ceil(hyp(h.x - e.x, h.y - e.y) / 16), o = []; for (let k = 0; k <= n; k++) o.push([e.x + (h.x - e.x) * k / n, e.y + (h.y - e.y) * k / n]); return o; }
print(`// Made by tools/city/roads.mjs: do not edit. Where the streets of the city go on as roads (GATES: id, x, y and which way out) and those roads\n// to the nearest hamlets, kept as those between hamlets (placed.js), found on the land of the game itself\nexport const GATES = ${JSON.stringify(gates)};\nexport const CITY_ROADS = [\n${roads.map(r => JSON.stringify(r)).join(',\n')}\n];`);
