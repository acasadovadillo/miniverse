// Roads: all of them are the real ones (city.js: every street, road and dirt track of the land, link by link). Here, what the game asks of
// them: what each tile is (nothing grows on a road, and it is trodden or driven on as such), the nearest one to a point (for the paint of the
// tracks), and the way by road from a town to another, however far: the net of the main ones between towns (roadnet.js), each worked out once
// along those real links by tools/towns/places.py. Pure, like sites.js: the same on the main thread, in the workers and on the server.
//   roads.mask(cx, cy)         what each tile of a chunk is (ON, CLEAR), or null
//   roads.onRoad(tx, ty)       is it one?
//   roads.inChunk, nearIn      the tracks of a chunk, and the nearest to a point: { d, side, half, cart, s }
//   roads.trip(ax, ay, bx, by) the points of the way by road
//   roads.armsOf, postOf       what a town's signpost says
//   roads.mapSegments(box)     the lines, to draw
import { CHUNK } from './gen.js';
import { sitesFor, SITE_TIERS } from './sites.js';
import { wrapIndex, wrapX, dxOf, nearX } from './planet.js';
import { unpackPoints, HAMLET_LIST } from './placed.js';
import { NET } from './roadnet.js';
import { CITY, ON, CLEAR, wayMask, wayBits, streetsIn, townAt, TRACK as DIRT } from './city.js';
const HOME_NODE = [15, 4.6];   // (the Torre de la Sal's street, where the coast's roads meet the sea)

export { ON, CLEAR };
export const DECK = 4;                   // (on a bridge: there are none by themselves, only those anyone builds)
export const CART = 3, TRACK = 1.4;      // (half the width of a road, and of a track)
export const MARGIN = 3, MAX_EDGE = 1400, STEP = 4;
const NONE = [], SQUARE = 512, squareOf = (x, y) => Math.floor(x / SQUARE) * 4096 + Math.floor(y / SQUARE);
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const segDist = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0; return hyp(px - ax - t * dx, py - ay - t * dy); };
function lruSet(m, k, v, max) { m.set(k, v); if (m.size > max) m.delete(m.keys().next().value); return v; }
const HOME = { id: 'home', kind: 'home', x: HOME_NODE[0], y: HOME_NODE[1], r: 0 }, TOWN = { id: 'city', kind: 'city', x: CITY.x, y: CITY.y, r: 0 };
let ATLAS = null, SIGNS = null;   // (opened once for the thread)

export class Roads {
  constructor(seed) {
    this.seed = seed | 0; this.sites = sitesFor(this.seed); this.baked = NET.length > 0;
    this.linesV = 0; this.keptV = 0; this.keptList = NONE;   // (keptList: what was built before there were roads: nothing, in this world)
    this.nodes = new Map(); this.links = new Map(); this.lines = new Map(); this.edges = new Map();
    this.hit = { d: 0, side: 0, half: 0, cart: false, s: 0, road: null };
  }
  setKept() { return false; }
  keptBy() { return false; }

  // ---------- the net ----------
  hamletNode(s) { let n = this.nodes.get(s.key); if (!n) this.nodes.set(s.key, (n = { id: s.key, kind: 'aldea', site: s, x: s.x, y: s.y, r: 27 })); return n; }
  node(id) {
    if (id === HOME.id) return HOME;
    if (id === TOWN.id) return TOWN;
    if (id[0] === 'j') return this.atlas().cross.get(id) || null;
    const [cx, cy] = id.split(',').map(Number), c = SITE_TIERS.hamlet.cell, s = this.sites.inCell('hamlet', Math.floor(cx / c), Math.floor(cy / c));
    return s && s.key === id ? this.hamletNode(s) : null;
  }
  nodesNear(x, y, r) {
    const out = this.sites.near(x, y, r, null, 'hamlet').map(s => this.hamletNode(s));
    for (const n of [HOME, TOWN]) if (hyp(dxOf(n.x, x), n.y - y) <= r) out.push(n);
    return out;
  }
  // Its roads: { byNode: a node's id → its records, cells: a square of SQUARE m → those that pass by it, byId }. A record: { id, ia, ib, p (its
  // line, [x, y…]), at (metres along, when wanted) }
  atlas() {
    if (ATLAS) return ATLAS;
    const byNode = new Map(), cells = new Map(), byId = new Map(), cross = new Map();
    for (const [ia, ib, x, y, s] of NET) {
      const r = { id: `${ia}>${ib}`, ia, ib, p: unpackPoints(s, x, y), at: null };
      while (byId.has(r.id)) r.id += '+';   // (two ways between the same two)
      byId.set(r.id, r);
      for (const [k, i] of [[ia, 0], [ib, r.p.length - 2]]) if (k[0] === 'j' && !cross.has(k)) cross.set(k, { id: k, kind: 'cross', x: r.p[i], y: r.p[i + 1], r: 0 });   // (a crossing)
      for (const k of [ia, ib]) { const l = byNode.get(k); if (l) l.push(r); else byNode.set(k, [r]); }
      let last = -1;
      for (let i = 0; i + 3 < r.p.length; i += 2) {
        const dx = r.p[i + 2] - r.p[i], dy = r.p[i + 3] - r.p[i + 1], n = Math.max(1, Math.ceil(hyp(dx, dy) / 100));
        for (let k = 0; k < n; k++) { const c = squareOf(r.p[i] + dx * k / n, r.p[i + 1] + dy * k / n); if (c === last) continue; last = c; const l = cells.get(c); if (!l) cells.set(c, [r]); else if (!l.includes(r)) l.push(r); }
      }
    }
    return (ATLAS = { byNode, cells, byId, cross });
  }
  edgeFrom(r) {
    let e = this.edges.get(r.id);
    if (e !== undefined) return e;
    const a = this.node(r.ia), b = this.node(r.ib);
    this.edges.set(r.id, (e = a && b ? { id: r.id, a, b, len: hyp(a.x - b.x, a.y - b.y), wide: 0, rec: r } : null));
    return e;
  }
  // The edges of a node: [{ id, a, b, len, wide, rec }]
  edgesOf(n) { let l = this.links.get(n.id); if (!l) this.links.set(n.id, (l = (this.atlas().byNode.get(n.id) || NONE).map(r => this.edgeFrom(r)).filter(Boolean))); return l; }
  // Those that pass within reach of a point: [[edge, how far]…]
  edgesBy(x, y, reach) {
    const out = [], seen = new Set(), C = this.atlas().cells;
    for (let j = Math.floor((y - reach) / SQUARE); j <= Math.floor((y + reach) / SQUARE); j++) for (let i = Math.floor((x - reach) / SQUARE); i <= Math.floor((x + reach) / SQUARE); i++) for (const r of C.get(i * 4096 + j) || NONE) {
      if (seen.has(r)) continue;
      seen.add(r);
      let d = Infinity;
      for (let k = 0; k + 3 < r.p.length; k += 2) d = Math.min(d, segDist(x, y, r.p[k], r.p[k + 1], r.p[k + 2], r.p[k + 3]));
      const e = d <= reach + 4 && this.edgeFrom(r);
      if (e) out.push([e, d]);
    }
    return out;
  }
  // The way by road from one point to another, however far (the marked route past what is searched tile by tile: route.js): its points
  // [x, y…] from the road nearest to the one to that nearest to the other, or null. A few ms.
  // joins (an array, optional): where it goes from one road onto the next, through a node (a town's street, the village's end),
  // [the node's id, the index in the list of the first point after it] each (the stagecoach drives through those: coach.js route)
  trip(ax, ay, bx, by, joins = null) {
    if (!this.baked) return null;
    const A = this.atlas(), lenOf = r => { if (!r.at) { r.at = [0]; for (let i = 2; i < r.p.length; i += 2) r.at.push(r.at[r.at.length - 1] + hyp(r.p[i] - r.p[i - 2], r.p[i + 1] - r.p[i - 1])); } return r.at[r.at.length - 1]; };
    const atOf = (r, k) => { const i = Math.floor(k), t = k - i; return t ? r.at[i] + (r.at[i + 1] - r.at[i]) * t : r.at[i]; };   // (k: a point's number, and how far on to the next)
    // (the roads near a point, with where on them one gets on: [road, the number of its point, how far it is])
    const on = (x, y) => {
      for (const reach of [400, 1500, 5000]) {
        const l = this.edgesBy(x, y, reach).map(([e]) => { const p = e.rec.p; let k = 0, d = Infinity; for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dy = p[i + 3] - p[i + 1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - p[i]) * dx + (y - p[i + 1]) * dy) / l)) : 0, q = hyp(p[i] + t * dx - x, p[i + 1] + t * dy - y); if (q < d) { d = q; k = i / 2 + t; } } return [e.rec, k, d]; }).sort((p, q) => p[2] - q[2]);
        if (l.length) return l.slice(0, 4);
      }
      return NONE;
    };
    const from = on(ax, ay), to = on(bx, by), best = new Map(), open = [];
    if (!from.length || !to.length) return null;
    const put = (id, d, back) => { const q = best.get(id); if (q && q.d <= d) return; const n = { id, d, back, done: false }; best.set(id, n); open.push(n); };
    let end = null;
    const finish = (d, how) => { if (!end || d < end.d) end = { d, ...how }; };
    for (const f of from) { const [r, k, d] = f, L = lenOf(r); put(r.ia, d * 2 + atOf(r, k), { f }); put(r.ib, d * 2 + L - atOf(r, k), { f }); for (const g of to) if (g[0] === r) finish((d + g[2]) * 2 + Math.abs(atOf(r, k) - atOf(r, g[1])), { f, g, one: true }); }
    const goals = new Map(); for (const g of to) for (const id of [g[0].ia, g[0].ib]) { const l = goals.get(id); if (l) l.push(g); else goals.set(id, [g]); }
    while (open.length) {
      let i = 0; for (let k = 1; k < open.length; k++) if (open[k].d < open[i].d) i = k;
      const n = open[i]; open[i] = open[open.length - 1]; open.pop();
      if (n.done || best.get(n.id) !== n) continue;
      n.done = true;
      if (end && n.d >= end.d) break;
      for (const g of goals.get(n.id) || NONE) { const L = lenOf(g[0]); finish(n.d + (g[0].ia === n.id ? atOf(...g) : L - atOf(...g)) + g[2] * 2, { g, n }); }
      for (const r of A.byNode.get(n.id) || NONE) { const L = lenOf(r); put(r.ia === n.id ? r.ib : r.ia, n.d + L, { r, n }); }
    }
    if (!end) return null;
    const out = [], pt = (r, k) => { const i = Math.floor(k), t = k - i, p = r.p; if (t) out.push(p[i * 2] + (p[i * 2 + 2] - p[i * 2]) * t, p[i * 2 + 1] + (p[i * 2 + 3] - p[i * 2 + 1]) * t); else out.push(p[i * 2], p[i * 2 + 1]); },
      run = (r, i, j) => { pt(r, i); if (i <= j) for (let k = Math.floor(i) + 1; k < j; k++) pt(r, k); else for (let k = Math.ceil(i) - 1; k > j; k--) pt(r, k); if (i !== j) pt(r, j); }, last = r => r.p.length / 2 - 1;
    if (end.one) { run(end.f[0], end.f[1], end.g[1]); return out; }
    const legs = []; let n = end.n;
    while (n.back.r) { legs.push([n.back.r, n.id]); n = n.back.n; }
    const f = n.back.f;
    run(f[0], f[1], f[0].ia === n.id ? 0 : last(f[0]));
    joins?.push([n.id, out.length]);
    for (const [r, id] of legs.reverse()) { r.ib === id ? run(r, 0, last(r)) : run(r, last(r), 0); joins?.push([id, out.length]); }
    run(end.g[0], end.g[0].ia === end.n.id ? 0 : last(end.g[0]), end.g[1]);
    return out;
  }
  // The road of an edge: { id, kind, cart, half, a, b (its nodes), pts: Float64Array [x, y…], a point every STEP or so, n, at: Float32Array
  // (metres from the start), len, box, bridges, dry (per point: does it go on?) }
  line(e) {
    const had = this.lines.get(e.id);
    if (had) return had;
    const r = e.rec, P = [], box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let i = 0; i + 1 < r.p.length; i += 2) {
      const x = r.p[i], y = r.p[i + 1]; P.push(x, y);
      if (i + 3 >= r.p.length) break;
      const dx = r.p[i + 2] - x, dy = r.p[i + 3] - y, n = Math.max(1, Math.round(hyp(dx, dy) / STEP));
      for (let k = 1; k < n; k++) P.push(x + dx * k / n, y + dy * k / n);
    }
    const N = P.length / 2, pts = Float64Array.from(P), at = new Float32Array(N), dry = new Uint8Array(N).fill(1);
    for (let i = 0; i < N; i++) { const x = pts[i * 2], y = pts[i * 2 + 1]; if (i) at[i] = at[i - 1] + hyp(x - pts[i * 2 - 2], y - pts[i * 2 - 1]); if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y; }
    dry[N - 1] = 0; this.linesV++;
    return lruSet(this.lines, e.id, { id: r.id, kind: 'cart', cart: true, half: CART, a: e.a, b: e.b, pts, n: N, at, len: at[N - 1], box, bridges: NONE, dry, cut: dry, sign: null }, 500);
  }
  lineById(id) { const r = this.atlas().byId.get(id), e = r && this.edgeFrom(r); return e ? this.line(e) : null; }
  open(r) { return r.dry; }

  // ---------- by chunk ----------
  mask(cx, cy) { return wayMask(cx, cy); }
  bits(tx, ty) { return wayBits(tx, ty); }
  onRoad(tx, ty) { return (wayBits(tx, ty) & ON) !== 0; }
  nearby(cx, cy) { for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (streetsIn(cx + i, cy + j)) return true; return false; }
  // The dirt tracks of a chunk (city.js streetsIn), or null
  inChunk(cx, cy) { const L = streetsIn(wrapIndex(cx, CHUNK), cy); return L && L.some(q => q[0].kind === DIRT) ? L.filter(q => q[0].kind === DIRT) : null; }
  near(x, y) { const C = this.inChunk(Math.floor(x / CHUNK), Math.floor(y / CHUNK)); return C ? this.nearIn(C, wrapX(x), y) : null; }
  // …and the nearest of them within MARGIN of (x, y) (this.hit, reused), or null. side: to its left (-) or its right (+), going along it
  nearIn(C, x, y) {
    const H = this.hit; H.d = MARGIN; H.road = null;
    for (const q of C) {
      const dx = q[3] - q[1], dy = q[4] - q[2], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - q[1]) * dx + (y - q[2]) * dy) / l)) : 0, ex = x - q[1] - t * dx, ey = y - q[2] - t * dy, d = hyp(ex, ey);
      if (d < H.d) { H.d = d; H.side = Math.sign(dx * ey - dy * ex) * d; H.half = q[0].half; H.cart = q[0].half > 1.1; H.s = q[5] + Math.sqrt(l) * t; H.road = q[0]; }
    }
    return H.road ? H : null;
  }
  bridgesIn() { return NONE; }

  // ---------- the signposts ----------
  // Those of a chunk: a town's stands in its square already (postOf)
  postsIn() { return NONE; }
  // The arms of a node's roads: { yaw, to, m }: by each way out, the next town along it, the nearest first
  armsOf(n) {
    const out = [], open = [];
    for (const e of this.edgesOf(n)) {
      const r = this.line(e), first = r.a.id === n.id, k = Math.min(17, r.n >> 1), i = first ? k : r.n - 1 - k, j = first ? 0 : r.n - 1;
      // (to where the road is some 60 m on: several may leave by the same street)
      open.push({ id: (first ? r.b : r.a).id, d: r.len, yaw: Math.atan2(r.pts[i * 2] - r.pts[j * 2], r.pts[i * 2 + 1] - r.pts[j * 2 + 1]), way: r.id });
    }
    const A = this.atlas(), done = new Set([n.id]), had = new Set();
    while (open.length && out.length < 4) {
      let i = 0; for (let k = 1; k < open.length; k++) if (open[k].d < open[i].d) i = k;
      const q = open.splice(i, 1)[0];
      if (done.has(q.id) || q.d > 40000) continue;
      done.add(q.id);
      if (q.id[0] !== 'j') { if (!had.has(q.way)) { had.add(q.way); out.push({ yaw: q.yaw, to: q.id, m: q.d }); } continue; }
      for (const r of A.byNode.get(q.id) || NONE) { const to = r.ia === q.id ? r.ib : r.ia; if (!done.has(to)) { const l = this.edgeFrom(r); if (l) open.push({ id: to, d: q.d + this.line(l).len, yaw: q.yaw, way: q.way }); } }
    }
    return out;
  }
  // The ways out of a node, each of another side: [{ yaw, pts: [[x, y]…] (from its middle, a point every 4 m or so, up to far m), line }]
  exitsOf(n, far = 40) {
    const out = [];
    for (const e of this.edgesOf(n)) {
      const r = this.line(e);
      for (const first of r.a.id === r.b.id ? [true, false] : [r.a.id === n.id]) {
        const pts = [];
        for (let k = 0, s = 0; k < r.n; k++) { const i = first ? k : r.n - 1 - k, x = r.pts[i * 2], y = r.pts[i * 2 + 1], q = pts[pts.length - 1]; if (q) s += hyp(x - q[0], y - q[1]); pts.push([x, y]); if (s >= far) break; }
        if (pts.length < 3) continue;
        const q = pts[Math.min(3, pts.length - 1)], yaw = Math.atan2(q[0] - pts[0][0], q[1] - pts[0][1]);
        if (!out.some(o => Math.cos(o.yaw - yaw) > 0.8)) out.push({ yaw, pts, line: r });
      }
    }
    return out;
  }
  // The name signs: on each road into a town, where its houses begin: [{ key, x, y (the middle of the road), yaw (into it) }] of a chunk
  signsIn(cx, cy) {
    if (!SIGNS) {
      SIGNS = new Map();
      for (const h of [...HAMLET_LIST, TOWN]) for (const o of this.exitsOf(this.node(h.key || h.id), 4000)) {
        let i = o.pts.length;
        for (let k = 2, open = 0; k < o.pts.length; k++) { if (townAt(o.pts[k][0], o.pts[k][1])) open = 0; else if (++open === 12) { i = k - 11; break; } }
        if (i + 1 >= o.pts.length) continue;
        const [x, y] = o.pts[i], k = Math.floor(x / CHUNK) * 65536 + Math.floor(y / CHUNK), s = { key: h.key || h.id, x, y, yaw: Math.atan2(o.pts[i - 1][0] - x, o.pts[i - 1][1] - y) }, l = SIGNS.get(k);
        if (l) l.push(s); else SIGNS.set(k, [s]);
      }
    }
    return SIGNS.get(cx * 65536 + cy) || NONE;
  }
  postOf(key) { const n = this.node(key); return n ? this.armsOf(n) : null; }

  // ---------- for the maps ----------
  // The lines that touch a box [x0, y0, x1, y1] (x0 < x1, not wrapped): [{ id, kind, pts, off (what to add to its x), open, bridges }]
  mapSegments([x0, y0, x1, y1]) {
    const out = [], x = (x0 + x1) / 2, seen = new Set(), C = this.atlas().cells, off = nearX(wrapX(x), x) - wrapX(x), a0 = x0 - off, a1 = x1 - off, big = (x1 - x0) * (y1 - y0) > 4e8;
    const add = r => { if (seen.has(r)) return; seen.add(r); const e = this.edgeFrom(r); if (!e) return; const l = this.line(e); if (l.box[2] >= a0 && l.box[0] <= a1 && l.box[3] >= y0 && l.box[1] <= y1) out.push({ id: l.id, kind: l.kind, pts: l.pts, off, open: l.dry, bridges: l.bridges }); };
    if (big) { for (const r of this.atlas().byId.values()) add(r); return out; }
    for (let j = Math.floor(y0 / SQUARE); j <= Math.floor(y1 / SQUARE); j++) for (let i = Math.floor(a0 / SQUARE); i <= Math.floor(a1 / SQUARE); i++) for (const r of C.get(i * 4096 + j) || NONE) add(r);
    return out;
  }
  // (nothing is worked out little by little any more: all of it is known)
  warm() { return false; }
  pack() { return NONE; }
  packCells() { return NONE; }
  adopt() {}
  // The lines within R of a point: [[id, how to have it, its ends]…]
  around(x, y, R) { return this.edgesBy(x, y, R).map(([e]) => [e.id, () => this.line(e), [e.a, e.b]]); }
}

const made = new Map();
// The roads of a seed (one for all who ask in this thread)
export function roadsFor(seed) { const k = seed | 0; let r = made.get(k); if (!r) { made.clear(); r = new Roads(seed); made.set(k, r); } return r; }
// (what a worker has to know of them: that there are)
export const roadList = gen => (gen?.roads ? NONE : null);
