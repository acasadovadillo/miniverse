// The way from one place to another by the streets of a town (streetnet.js): for the police cars that go after somebody (police.js).
// A search by the junctions, shortest first towards where it goes, that gives up after MANY of them with the best it has got to.
//   nearestLink(x, y, r)          { l, m (along it), d } of the street nearest to a place, or null
//   routeTo(x0, y0, x1, y1)       [[x, y], …] every few metres, on its right side of each street, or null
import { linksNear, nodeOf, at, FOOT } from './streetnet.js';

const MANY = 420, STEP = 6, O = { x: 0, y: 0, ux: 0, uy: 0 };
export function nearestLink(x, y, r = 30, foot = true) {
  let b = null, bd = r;
  for (const l of linksNear(x, y, r)) {
    if (l.shut || l.len < 2 || (!foot && l.kind === FOOT)) continue;
    for (let m = 0; ; m += 4) { const q = Math.min(m, l.len); at(l, q, 0, O); const d = Math.hypot(O.x - x, O.y - y); if (d < bd) { bd = d; b = { l, m: q, d }; } if (q >= l.len) break; }
  }
  return b;
}
const costOf = l => l.len * (l.kind === FOOT ? 2.2 : l.half < 2 ? 1.4 : 1);
export function routeTo(x0, y0, x1, y1) {
  const A = nearestLink(x0, y0, 30), Z = nearestLink(x1, y1, 45);
  if (!A || !Z) return null;
  const out = [];
  const walk = (l, m0, m1) => { const s = m1 >= m0 ? 1 : -1, off = Math.min(l.half * 0.4, 1.5) * s; for (let m = m0 + s * 3; (m1 - m) * s > 1; m += s * STEP) { at(l, m, l.kind === FOOT ? 0 : off, O); out.push([O.x, O.y]); } };
  if (A.l === Z.l) { walk(A.l, A.m, Z.m); at(Z.l, Z.m, 0, O); out.push([O.x, O.y]); return out; }
  const far = n => Math.hypot(n.x - x1, n.y - y1), seen = new Map(), open = [];
  const put = (n, g, from, q) => { const S = seen.get(n); if (S && S.g <= g) return; const e = { n, g, f: g + far(n), from, q, shut: false }; seen.set(n, e); open.push(e); };
  put(nodeOf(A.l, 0), A.m, null, null); put(nodeOf(A.l, 1), A.l.len - A.m, null, null);
  const g0 = nodeOf(Z.l, 0), g1 = nodeOf(Z.l, 1); let end = null, best = null;
  for (let i = 0; i < MANY && open.length; i++) {
    let k = 0; for (let j = 1; j < open.length; j++) if (open[j].f < open[k].f) k = j;
    const e = open[k]; open[k] = open[open.length - 1]; open.pop();
    if (e.shut || seen.get(e.n) !== e) { i--; continue; }
    e.shut = true;
    if (!best || far(e.n) < far(best.n)) best = e;
    if (e.n === g0 || e.n === g1) { end = e; break; }
    for (const q of e.n.L) if (!q.l.shut) put(nodeOf(q.l, 1 - q.end), e.g + costOf(q.l), e, q);
  }
  const last = end || best; if (!last) return null;
  const legs = []; let e = last; while (e.from) { legs.unshift(e.q); e = e.from; }
  walk(A.l, A.m, nodeOf(A.l, 0) === e.n ? 0 : A.l.len);
  for (const q of legs) walk(q.l, q.end ? q.l.len : 0, q.end ? 0 : q.l.len);
  if (end) { walk(Z.l, end.n === g0 ? 0 : Z.l.len, Z.m); at(Z.l, Z.m, 0, O); out.push([O.x, O.y]); }
  return out.length ? out : null;
}
