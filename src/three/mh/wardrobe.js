// More clothes for the MakeHuman people, cut by code from the garments of the pack (tools/mh_garments.py), no new asset: a
// new garment takes a parent's cloth (its vertices with the skin triangles they are bound to), cuts it clean where it ends
// (sleeves, hem, neck, an open front), lets it out or takes it in, and sews on what makes it what it is: collars that fold
// over, lapels, plackets, buttons, pockets with their flaps, waistbands, turn-ups, zips, soles, laces. Made once per
// garment, the first time somebody wears it (a few milliseconds), and kept: data.js garment() asks here for what the pack
// has not. Every sewn-on vertex has a `lead`, the vertex of the cloth it sits on: it goes where that one goes (follow), so
// a pocket never sinks into the cloth on another body. Decimetres on MakeHuman's base body, as the pack.
// What each is in the game (slot, warmth, price): items.js, clothing.js; which one a look wears: looks.js garmentsOf
import { setTailor, garment } from './data.js';
import { fitGarment } from './shape.js';

const M = 0.1, NECK = 5.89, WAIST = 1.585, CROTCH = -0.25, KNEE = -3.69, ANKLE = -7.45, GROUND = -8.18;
const SH = [1.68, 5.25, 0.15], EL = [3.13, 3.49, 0.13], HA = [4.31, 2.45, 1.76];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const lerp = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const UPPER = Math.hypot(...sub(EL, SH)), ARM_U = unit(sub(EL, SH)), ARM_F = unit(sub(HA, EL));
// (on the base the arms stand out in an A: what is out there and up there is a sleeve)
const isArm = p => Math.abs(p[0]) > 1.65 && p[1] > 1.7;
// How far down the arm a point is, from the shoulder (dm)
function armD(p) {
  const q = [Math.abs(p[0]), p[1], p[2]], u = dot(sub(q, SH), ARM_U);
  return u < UPPER ? u : UPPER + Math.max(0, dot(sub(q, EL), ARM_F));
}

// Round the neck at height y, room dm off its skin (it leans forward as it goes up): angle 0 in front
const neckRim = (a, room, y) => [Math.sin(a) * (0.55 + room), y, 0.21 + (y - NECK) * 0.2 + Math.cos(a) * (0.5 + room)];

// The cloth cut in a clean round about the neck, room dm off it, to sew a collar on: the pack's necklines go in and out
const neckHole = room => p => { if (isArm(p) || p[1] < 5.1) return 9; const z = p[2] - 0.21 - (p[1] - NECK) * 0.2, a = Math.atan2(p[0], z), q = room - 0.17 * ss(-0.2, -0.95, Math.cos(a)); return Math.hypot(p[0], z) - 1 / Math.hypot(Math.sin(a) / (0.55 + q), Math.cos(a) / (0.5 + q)); };   // (less behind: the back falls straight down there)
// (the sheepskin jacket's own stiff neck pressed down to its shoulders)
const level = p => (isArm(p) || p[1] < 5.79 ? p : [p[0], 5.79, p[2]]);

// ---------- A piece of sewing ----------
class Piece {
  // (from: the parent garment's name; its vertices on the base body)
  constructor(D, from = null) {
    this.D = D;
    if (!from) { Object.assign(this, { P: [], refs: [], w: [], lead: [], rv: [], tri: [], del: [], base: 0 }); return; }
    const d = garment(D, from), v = fitGarment(D, D.pos, from), n = v.length / 3;
    this.P = Array.from({ length: n }, (_, i) => [v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]);
    this.refs = Array.from({ length: n }, (_, i) => [d.refs[i * 3], d.refs[i * 3 + 1], d.refs[i * 3 + 2]]);
    this.w = Array.from({ length: n }, (_, i) => [d.w[i * 3], d.w[i * 3 + 1], d.w[i * 3 + 2]]);
    this.lead = Array.from({ length: n }, (_, i) => i);
    // (a render vertex: its vertex, uv in metres, part, mm to a seam, mm to the border, occlusion)
    this.rv = Array.from(d.rmap, (i, r) => [i, d.uv[r * 2], d.uv[r * 2 + 1], d.att[r * 4] / 255, d.att[r * 4 + 1], d.att[r * 4 + 2], d.att[r * 4 + 3] / 255]);
    this.tri = [];
    for (let t = 0; t < d.idx.length; t += 3) this.tri.push([d.idx[t], d.idx[t + 1], d.idx[t + 2]]);
    this.del = d.del ? Array.from(d.del) : [];
    this.base = 0;
  }
  // Cuts the cloth where f (signed distance in dm, kept where >= 0) says, clean; the skin there is drawn again
  // (raw: not a hem, something is sewn there)
  clip(f, raw = false, skin = 0.3) {
    const out = [], made = new Map(), val = this.P.map(f);
    const cut = (a, b) => {
      const key = a < b ? a * 1e5 + b : b * 1e5 + a;
      if (made.has(key)) return made.get(key);
      const A = this.rv[a], B = this.rv[b], fa = val[A[0]], fb = val[B[0]], k = fa / (fa - fb), near = k < 0.5 ? A[0] : B[0];
      const vk = 'v' + Math.min(A[0], B[0]) + ',' + Math.max(A[0], B[0]);   // (the two sides of a uv seam share their vertex)
      let i = made.get(vk);
      if (i === undefined) { i = this.P.length; made.set(vk, i); this.P.push(this.P[A[0]].map((x, c) => lerp(x, this.P[B[0]][c], k))); this.refs.push(this.refs[near]); this.w.push(this.w[near]); this.lead.push(i); }
      this.rv.push([i, lerp(A[1], B[1], k), lerp(A[2], B[2], k), lerp(A[3], B[3], k), lerp(A[4], B[4], k), raw ? lerp(A[5], B[5], k) : 0, lerp(A[6], B[6], k)]);
      made.set(key, this.rv.length - 1);
      return this.rv.length - 1;
    };
    if (!raw) for (const r of this.rv) if (val[r[0]] >= 0) r[5] = Math.min(r[5], val[r[0]] * 100);
    for (const t of this.tri) {
      const d = t.map(r => val[this.rv[r][0]]);
      if (Math.min(...d) >= 0) { out.push(t); continue; }
      if (Math.max(...d) < 0) continue;
      const poly = [];
      for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3]; if (d[k] >= 0) poly.push(a); if ((d[k] >= 0) !== (d[(k + 1) % 3] >= 0)) poly.push(cut(a, b)); }
      for (let k = 1; k + 1 < poly.length; k++) out.push([poly[0], poly[k], poly[k + 1]]);
    }
    this.tri = out;
    const v = this.D.pos;
    this.del = this.del.filter(i => f([v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]) > skin);
    return this;
  }
  normals() {
    const n = this.P.map(() => [0, 0, 0]);
    for (const t of this.tri) {
      const [a, b, c] = t.map(r => this.rv[r][0]), k = cross(sub(this.P[b], this.P[a]), sub(this.P[c], this.P[a]));
      for (const i of [a, b, c]) for (let j = 0; j < 3; j++) n[i][j] += k[j];
    }
    return n.map(unit);
  }
  // Lets the cloth out (in if negative) along its normals: a number or f(point)
  ease(k) { const N = this.normals(), f = typeof k === 'function' ? k : () => k; this.P = this.P.map((p, i) => add(p, N[i], f(p))); return this; }
  shape(f) { this.P = this.P.map(f); return this; }
  parts(f) { for (const r of this.rv) r[3] = f(this.P[r[0]]); return this; }
  // From here on what is sewn on: the cloth as it is now is what the rays meet and the patches copy
  sew() {
    const used = new Map(), P = [], refs = [], w = [];   // (only what is drawn: a cut leaves vertices behind)
    for (const t of this.tri) for (const r of t) { const i = this.rv[r][0]; if (!used.has(i)) { used.set(i, P.length); P.push(this.P[i]); refs.push(this.refs[i]); w.push(this.w[i]); } }
    const rmap = new Map(), rv = [];
    this.tri = this.tri.map(t => t.map(r => { if (!rmap.has(r)) { rmap.set(r, rv.length); const q = this.rv[r].slice(); q[0] = used.get(q[0]); rv.push(q); } return rmap.get(r); }));
    Object.assign(this, { P, refs, w, rv, lead: P.map((_, i) => i), base: P.length });
    this.S = { N: this.normals(), tri: this.tri.slice(), V: this.tri.map(t => t.map(r => rv[r][0])) };
    // (for the rays: each triangle's corner, its two edges, a ball round it and whether it is a sleeve's; and by height, the
    // ones a level ray can meet)
    const n = this.S.V.length, F = this.S.F = new Float64Array(n * 13), bins = this.S.bins = new Map();
    this.S.V.forEach((V, t) => {
      const [a, b, c] = V.map(i => P[i]), m = [0, 1, 2].map(j => (a[j] + b[j] + c[j]) / 3), arm = isArm(a) || isArm(b) || isArm(c) ? 1 : 0;
      F.set([...a, ...sub(b, a), ...sub(c, a), ...m, Math.max(...[a, b, c].map(q => Math.hypot(...sub(q, m)))) ** 2 * 1.02], t * 13);
      if (arm) F[t * 13 + 12] *= -1;
      for (let y = Math.floor(Math.min(a[1], b[1], c[1]) * 4); y <= Math.floor(Math.max(a[1], b[1], c[1]) * 4); y++) { if (!bins.has(y)) bins.set(y, []); bins.get(y).push(t); }
    });
    // (and for the others, the sleeves' and those about the neck)
    this.S.all = this.S.V.map((_, t) => t);
    this.S.sleeves = this.S.all.filter(t => F[t * 13 + 12] < 0);
    this.S.top = this.S.all.filter(t => F[t * 13 + 12] > 0 && F[t * 13 + 10] > 3.6);
    return this;
  }
  // Where the ray from o along d leaves the cloth (the farthest hit, up to far): { p, n, lead }; arms: the sleeves too; side:
  // only the cloth of that side (1 or -1)
  ray(o, d0, { arms = false, far = 1e9, side = 0, only = null } = {}) {
    const d = unit(d0);
    const { F, bins, all, V: TV, N } = this.S, list = Math.abs(d[1]) < 1e-9 ? bins.get(Math.floor(o[1] * 4)) || [] : only || all;
    let bt = 0, bi = -1, bu = 0, bv = 0;
    for (const i of list) {
      const k = i * 13, r2 = F[k + 12];
      if (r2 < 0 && !arms) continue;
      if (side && F[k + 9] * side < 0) continue;
      const mx = F[k + 9] - o[0], my = F[k + 10] - o[1], mz = F[k + 11] - o[2], al = mx * d[0] + my * d[1] + mz * d[2];
      if (mx * mx + my * my + mz * mz - al * al > Math.abs(r2)) continue;
      const e1x = F[k + 3], e1y = F[k + 4], e1z = F[k + 5], e2x = F[k + 6], e2y = F[k + 7], e2z = F[k + 8];
      const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
      if (Math.abs(det) < 1e-9) continue;
      const tx = o[0] - F[k], ty = o[1] - F[k + 1], tz = o[2] - F[k + 2], u = (tx * px + ty * py + tz * pz) / det;
      if (u < -1e-4 || u > 1.0001) continue;
      const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
      if (v < -1e-4 || u + v > 1.0001) continue;
      const t = (e2x * qx + e2y * qy + e2z * qz) / det;
      if (t > bt && t < far) { bt = t; bi = i; bu = u; bv = v; }
    }
    if (bi < 0) return null;
    const V = TV[bi], k = 1 - bu - bv, n = unit([0, 1, 2].map(j => N[V[0]][j] * k + N[V[1]][j] * bu + N[V[2]][j] * bv));
    return { p: add(o, d, bt), n, lead: k >= bu && k >= bv ? V[0] : bu >= bv ? V[1] : V[2], tri: bi, w: [k, bu, bv] };
  }
  front(x, y) { return this.ray([x, y, 0.1], [0, 0, 1]); }
  back(x, y) { return this.ray([x, y, 0.1], [0, 0, -1]); }
  // A sewn-on vertex over the cloth's vertex lead
  vert(p, lead, u, v, part = 0, edge = 255, ao = 1) {
    this.P.push(p); this.refs.push(this.refs[lead]); this.w.push(this.w[lead]); this.lead.push(lead);
    this.rv.push([this.P.length - 1, u, v, part, 255, edge, ao]);
    return this.rv.length - 1;
  }
  // Rows of render vertices joined; facing out: turned if it looks into the cloth (out: a direction, or nothing to check)
  grid(rows, closed = false, flip = false) {
    for (let k = 0; k + 1 < rows.length; k++) {
      const A = rows[k], B = rows[k + 1], n = A.length;
      for (let j = 0; j < (closed ? n : n - 1); j++) {
        const j2 = (j + 1) % n;
        if (flip) this.tri.push([A[j], A[j2], B[j]], [A[j2], B[j2], B[j]]); else this.tri.push([A[j], B[j], A[j2]], [A[j2], B[j], B[j2]]);
      }
    }
  }
  // A ribbon laid on the cloth: at(t, s) is where it lies (t along 0..1, s across -1..1), raised by lift, its edges down
  ribbon(at, n, lift, { part = 0, width = 0.3, length = 3, across = 2, edge = 255, flip = false } = {}) {
    const rows = [];
    for (let k = 0; k <= n; k++) {
      const row = [], t = k / n;
      for (let j = -1; j <= across + 1; j++) {
        const s = -1 + 2 * Math.max(0, Math.min(across, j)) / across, rim = j < 0 || j > across, h = at(t, s);
        if (!h) { row.length = 0; break; }
        const end = k === 0 || k === n;
        row.push(this.vert(add(h.p, h.n, rim ? 0.004 : lift * (Math.abs(s) === 1 || end ? 0.8 : 1)), h.lead, (s * 0.5 + 0.5) * width * M, t * length * M, typeof part === 'function' ? part(t, s) : part, rim ? 0 : edge < 255 ? (1 - Math.abs(s)) * width * 50 + 1 : 255, rim ? 0.7 : 1));
      }
      if (row.length) rows.push(row); else if (rows.length) break;
    }
    if (rows.length > 1) { this.face(rows, at(0.5, 0), flip); }
    return this;
  }
  // (the rows joined so that they look the way of the cloth under them, h)
  face(rows, h) {
    const t0 = this.tri.length;
    this.grid(rows);
    let votes = 0;
    for (let t = t0; t < this.tri.length; t++) { const [a, b, c] = this.tri[t].map(r => this.rv[r][0]), n = cross(sub(this.P[b], this.P[a]), sub(this.P[c], this.P[a])), o = this.S.N[this.lead[a]] || h?.n || [0, 0, 1]; votes += dot(n, o); }
    if (votes < 0) for (let t = t0; t < this.tri.length; t++) this.tri[t] = [this.tri[t][0], this.tri[t][2], this.tri[t][1]];
  }
  // A patch: the cloth itself where all the clips are >= 0 (dm), raised, with walls down to it and its hem to stitch
  patch(clips, lift, { part = 0, arms = false } = {}) {
    const verts = new Map(), tris = [], S = this.S;
    const put = (key, p, n, lead, uv, e) => { if (!verts.has(key)) verts.set(key, { r: this.vert(add(p, n, lift), lead, uv[0], uv[1], part, Math.min(255, e * 100)), p, n, lead, uv }); return key; };
    for (let t = 0; t < S.tri.length; t++) {
      const V = S.V[t];
      if (!arms && V.some(i => isArm(this.P[i]))) continue;
      let poly = S.tri[t].map(r => { const q = this.rv[r]; return { key: 'r' + r, p: this.P[q[0]], n: S.N[q[0]], lead: q[0], uv: [q[1], q[2]] }; });
      clips.forEach((f, c) => {
        if (poly.length < 3) return;
        const d = poly.map(q => f(q.p)), nx = [];
        for (let k = 0; k < poly.length; k++) {
          const a = poly[k], b = poly[(k + 1) % poly.length], da = d[k], db = d[(k + 1) % poly.length];
          if (da >= 0) nx.push(a);
          if ((da >= 0) !== (db >= 0)) { const x = da / (da - db); nx.push({ key: c + '(' + [a.key, b.key].sort().join('|') + ')', p: a.p.map((y, j) => lerp(y, b.p[j], x)), n: unit(a.n.map((y, j) => lerp(y, b.n[j], x))), lead: x < 0.5 ? a.lead : b.lead, uv: [lerp(a.uv[0], b.uv[0], x), lerp(a.uv[1], b.uv[1], x)] }); }
        }
        poly = nx;
      });
      if (poly.length < 3) continue;
      const ks = poly.map(q => put(q.key, q.p, q.n, q.lead, q.uv, Math.min(2.5, ...clips.map(f => Math.max(0, f(q.p))))));
      for (let k = 1; k + 1 < ks.length; k++) tris.push([ks[0], ks[k], ks[k + 1]]);
    }
    // (the walls, down from its border; by place, the uv's seam is not a border)
    const pk = k => verts.get(k).p.map(x => Math.round(x * 2000)).join(), edges = new Map();
    for (const t of tris) { this.tri.push(t.map(k => verts.get(k).r)); for (let k = 0; k < 3; k++) { const a = pk(t[k]), b = pk(t[(k + 1) % 3]), e = a < b ? a + '/' + b : b + '/' + a; edges.set(e, edges.has(e) ? null : [t[k], t[(k + 1) % 3]]); } }
    const low = new Map(), foot = (k, top) => { const id = k + (top ? 't' : 'f'); if (!low.has(id)) { const q = verts.get(k); low.set(id, this.vert(add(q.p, q.n, top ? lift : 0.002), q.lead, q.uv[0], q.uv[1], part, top ? 2 : 0, top ? 0.95 : 0.6)); } return low.get(id); };
    for (const e of edges.values()) if (e) { const [a, b] = e; this.tri.push([foot(a, 1), foot(a), foot(b, 1)], [foot(b, 1), foot(a), foot(b)]); }
    return this;
  }
  // A button (or a rivet, a snap): a low dome on the cloth, stiff (all of it on one vertex)
  button(h, r = 0.06, { part = 1, tall = 0.5, over = 0, sides = 8 } = {}) {
    if (!h) return this;
    const s = unit(cross([0, 1, 0.01], h.n)), u = cross(h.n, s), rows = [];
    for (const [f, t] of [[1, 0], [1, 0.55], [0.8, 0.95], [0.55, 0.75], [0.001, 0.7]]) rows.push(Array.from({ length: sides }, (_, j) => { const a = 2 * Math.PI * j / sides; return this.vert(add(add(add(h.p, h.n, over + r * tall * t), s, Math.cos(a) * r * f), u, Math.sin(a) * r * f), h.lead, Math.cos(a) * r * f * M, Math.sin(a) * r * f * M, part, 255, t ? 1 : 0.7); }));
    this.grid(rows, true, true);
    return this;
  }
  // A band round the body at the heights y(angle) (angle 0 in front), tall dm, raised; gap: open in front (radians)
  band(y, tall, lift, { part = 0, gap = 0, seg = 40, rows = 2, over = 0, zc = 0.1 } = {}) {
    const f = typeof y === 'function' ? y : () => y, out = [];
    for (let k = -1; k <= rows + 1; k++) {
      const t = Math.max(0, Math.min(rows, k)) / rows, rim = k < 0 || k > rows, row = [];
      for (let j = 0; j <= seg; j++) {
        const a = gap + (2 * Math.PI - 2 * gap) * j / seg, h = this.ray([0, f(a) - (t - 0.5) * tall, zc], [Math.sin(a), 0, Math.cos(a)]);
        if (!h) return this;
        row.push(this.vert(add(h.p, [Math.sin(a), 0, Math.cos(a)], rim ? over : over + lift), h.lead, a * 1.3 * M, t * tall * M, part, rim ? 0 : (t === 0 || t === 1 ? 3 : 40), rim ? 0.65 : 1));
      }
      out.push(row);
    }
    this.face(out);
    return this;
  }
  // The neck: from inside the chest the rays climb each meridian from the shoulder to the neckline; at(a, s) is the cloth s dm
  // down from the neckline at that angle
  neckline(open = 0) {
    const O = [0, NECK - 1.5, 0.02], cache = new Map();
    const line = a => {
      const key = Math.round(a * 1e4);
      if (cache.has(key)) return cache.get(key);
      const L = [];
      const cast = e => this.ray(O, [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], { only: this.S.top }), put = h => { h.s = L.length ? L[L.length - 1].s + Math.hypot(...sub(h.p, L[L.length - 1].p)) : 0; L.push(h); };
      for (let e = 1.5; e >= 0.25; e -= 0.09) {
        const h = cast(e);
        if (!h) continue;
        // (the neckline itself, between the last miss and the first hit)
        if (!L.length) { let lo = e, hi = e + 0.09, best = h; for (let k = 0; k < 5; k++) { const m = (lo + hi) / 2, q = cast(m); if (q) { lo = m; best = q; } else hi = m; } put(best); }
        put(h);
      }
      cache.set(key, L);
      return L;
    };
    const on = (a, s) => {
      const L = line(a);
      if (L.length < 2) return null;
      let k = 0;
      while (k + 2 < L.length && L[k + 1].s < s) k++;
      const A = L[k], B = L[k + 1], t = Math.max(0, Math.min(1, (s - A.s) / (B.s - A.s || 1)));
      return { p: A.p.map((x, j) => lerp(x, B.p[j], t)), n: A.n.map((x, j) => lerp(x, B.n[j], t)), lead: t < 0.5 ? A.lead : B.lead };
    };
    // (48 meridians, and between and over them a soft curve: the cloth's triangles made the neckline a saw)
    const STEP = 2 * Math.PI / 48;
    return (a, s) => {
      const g = a / STEP, i = Math.floor(g), t = g - i, W = [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6], p = [0, 0, 0], n = [0, 0, 0];
      let lead = -1;
      for (let k = 0; k < 4; k++) { const h = on((((i + k - 1) % 48) + 48) % 48 * STEP, s); if (!h) return null; for (let j = 0; j < 3; j++) { p[j] += h.p[j] * W[k]; n[j] += h.n[j] * W[k]; } if (k === (t < 0.5 ? 1 : 2)) lead = h.lead; }
      return { p, n: unit(n), lead };
    };
  }
  // What is laid by the neck, at least lift dm over the cloth, seen from inside the chest
  clear(p, lift) {
    const O = [0, NECK - 1.5, 0.02], d = sub(p, O), l = Math.hypot(...d), h = this.ray(O, d, { only: this.S.top }), k = h ? Math.hypot(...sub(h.p, O)) + lift : 0;
    return l < k ? add(O, d, k / l) : p;
  }
  // A collar that stands and folds over, open in front by gap radians each side; leaf(k): its fall (dm) from back (0) to front (1)
  // (its upper edge keeps room dm off the neck: the pack's necklines are wider than it and uneven, and a collar that only stood
  // on one showed every dent of it)
  collar({ gap = 0.35, stand = 0.26, leaf = k => 0.45 + 0.2 * k, lift = 0.06, part = 0, seg = 30, drop = 0.12, room = 0.1 } = {}) {
    const at = this.neckline(), cols = [];
    for (let j = 0; j <= seg; j++) {
      const a = gap + (2 * Math.PI - 2 * gap) * j / seg, k = Math.max(0, Math.cos(a) * 0.5 + 0.5) ** 2, out = [Math.sin(a), 0, Math.cos(a)], h0 = at(a, 0), L = leaf(k), up = stand - drop * k, col = [];
      if (!h0) return this;
      const put = (p, h, v, e, ao) => col.push(this.vert(p, h.lead, a * 0.75 * M, v * M, part, e, ao));
      const top = neckRim(a, room, NECK + stand - drop * k), keep = 0.75 * ss(gap + 0.9, gap, Math.PI - Math.abs(Math.PI - a)), rim = [lerp(top[0], h0.p[0], keep), lerp(top[1], h0.p[1] + up, keep * 0.6), lerp(top[2], h0.p[2], keep)], over = add([rim[0], rim[1] - 0.01, rim[2]], out, 0.07);
      put(add(h0.p, out, -0.01), h0, 0, 30, 0.6);
      put([0, 1, 2].map(c => lerp(h0.p[c], rim[c], 0.6)), h0, up * 0.6, 60, 0.8);
      put(rim, h0, up, 60, 1);
      put(over, h0, up + 0.06, 60, 1);
      for (const t of [0.2, 0.45, 0.72, 1]) {
        // (from the fold down onto the shoulder: a soft arch over the cloth)
        const h = at(a, L * t), q = add(h.p, h.n, lift + 0.03 * (1 - t)), w = (1 - t) ** 1.6;
        put([0, 1, 2].map(c => lerp(q[c], Math.max(c === 1 ? over[1] - 0.16 * t : -9, c === 1 ? q[1] : over[c]), c === 1 ? w : w)), h, up + 0.1 + L * t, (1 - t) * L * 100 + 1, 1);
        if (t === 1) put(add(h.p, h.n, 0.012), h, up + 0.12 + L, 0, 0.6);
      }
      cols.push(col);
    }
    // (evened along it: no kink of the cloth under it shows in its edge)
    for (let n = 0; n < 4; n++) for (let r = 1; r < cols[0].length; r++) { const Q = cols.map(c => this.P[this.rv[c[r]][0]]); cols.forEach((c, j) => { if (j && j < seg) this.P[this.rv[c[r]][0]] = Q[j].map((x, i) => (2 * x + Q[j - 1][i] + Q[j + 1][i]) / 4); }); }
    for (const c of cols) for (let r = 4; r < c.length; r++) { const i = this.rv[c[r]][0]; this.P[i] = this.clear(this.P[i], r === c.length - 1 ? 0.012 : lift * 0.8 + 0.02); }
    const rows = cols[0].map((_, r) => cols.map(c => c[r])), t0 = this.tri.length;
    this.grid(rows);
    // (the leaf looks out of the cloth: judged by its last rows)
    let votes = 0;
    for (let t = this.tri.length - seg * 6; t < this.tri.length - seg * 2; t++) { const [a, b, c] = this.tri[t].map(r => this.rv[r][0]); votes += dot(cross(sub(this.P[b], this.P[a]), sub(this.P[c], this.P[a])), this.S.N[this.lead[a]]); }
    if (votes < 0) for (let t = t0; t < this.tri.length; t++) this.tri[t] = [this.tri[t][0], this.tri[t][2], this.tri[t][1]];
    return this;
  }
  // A soft round of cloth about the neck (a jumper's ribbed neck, a scarf's turn, a hood lying down): r(a) how thick, up(a)
  // how high over the neckline, out(a) how far out of it
  neckRoll(r, up, out, { part = 0, seg = 32, sides = 8, flat = 1, wob = 0 } = {}) {
    const at = this.neckline(), rows = [];
    for (let j = 0; j <= seg; j++) {
      const a = 2 * Math.PI * j / seg, h = at(a, 0), o = [Math.sin(a), 0, Math.cos(a)], R = r(a);
      if (!h) return this;
      const c = add([h.p[0], h.p[1] + up(a), h.p[2]], o, out(a));
      rows.push(Array.from({ length: sides + 1 }, (_, k) => { const b = 2 * Math.PI * k / sides, q = R * (1 + wob * Math.sin(3 * b + 5 * a)); return this.vert(add([c[0], c[1] + Math.sin(b) * q, c[2]], o, Math.cos(b) * q * flat), h.lead, a * 0.75 * M, b * R * M, part, 255, Math.cos(b) < -0.3 ? 0.65 : 0.85 + 0.15 * Math.max(0, Math.sin(b))); }));
    }
    const t0 = this.tri.length;
    this.grid(rows);
    const mid = add([0, 0, 0], rows[0].slice(1).reduce((m, x) => add(m, this.P[this.rv[x][0]]), [0, 0, 0]), 1 / sides);
    let votes = 0;
    for (let k = t0; k < t0 + sides * 2; k++) { const q = this.tri[k].map(x => this.P[this.rv[x][0]]); votes += dot(cross(sub(q[1], q[0]), sub(q[2], q[0])), sub(q[0], mid)); }
    if (votes < 0) for (let k = t0; k < this.tri.length; k++) this.tri[k] = [this.tri[k][0], this.tri[k][2], this.tri[k][1]];
    return this;
  }
  // A jumper's ribbed neck: from the cloth round the neckline in and up to the neck itself, its edge turned over inside
  crew({ part = 1, seg = 36, room = 0.07, wide = 0.2, up = 0.1, dip = 0.16 } = {}) {
    const at = this.neckline(), rows = [];
    for (let j = 0; j <= seg; j++) {
      const a = 2 * Math.PI * j / seg, f = Math.max(0, Math.cos(a)), h = at(a, wide), e = at(a, 0), y = NECK + up - dip * f * f + 0.06 * (f - Math.cos(a)), T = neckRim(a, room, y), I = neckRim(a, room - 0.045, y - 0.02), B = neckRim(a, room - 0.03, y - 0.2);
      if (!h || !e) return this;
      const foot = add(h.p, h.n, 0.006), low = add(h.p, h.n, 0.04), mid = [0, 1, 2].map(c => lerp(lerp(low[c], T[c], 0.5), add(e.p, e.n, 0.05)[c], 0.35)), row = [foot, low, mid, [0, 1, 2].map(c => lerp(mid[c], T[c], 0.6) + (c === 1 ? 0.02 : 0)), T, I, B];
      rows.push(row.map((p, k) => ({ p, lead: (k < 2 ? h : e).lead, k })));
    }
    for (let n = 0; n < 5; n++) for (let k = 0; k < 7; k++) { const Q = rows.map(r => r[k].p); for (let j = 0; j < seg; j++) rows[j][k].p = Q[j].map((x, i) => (2 * x + Q[(j + seg - 1) % seg][i] + Q[(j + 1) % seg][i]) / 4); rows[seg][k].p = rows[0][k].p; }
    for (const r of rows) for (let k = 1; k < 4; k++) r[k].p = this.clear(r[k].p, 0.07);
    const R = rows[0].map((_, k) => rows.map((r, j) => this.vert(r[k].p, r[k].lead, j / seg * 0.36, k * 0.011, part, k ? 60 : 0, [0.7, 0.95, 1, 1, 1, 0.8, 0.55][k])));
    for (const r of R) this.rv[r[seg]][0] = this.rv[r[0]][0];   // (its two ends, one cloth)
    const t0 = this.tri.length;
    this.grid(R);
    let votes = 0;
    for (let t = t0; t < t0 + seg * 4; t++) { const [p, q, o] = this.tri[t].map(x => this.P[this.rv[x][0]]); votes += dot(cross(sub(q, p), sub(o, p)), sub(p, [0, NECK - 0.6, 0.2])); }
    if (votes < 0) for (let t = t0; t < this.tri.length; t++) this.tri[t] = [this.tri[t][0], this.tri[t][2], this.tri[t][1]];
    return this;
  }
  // A cuff round each sleeve (or a leg), between two distances along the limb, raised; prof: rows of [distance, lift]
  limbBand(limb, prof, { part = 0, seg = 18 } = {}) {
    for (const sg of [1, -1]) {
      const rows = [];
      for (const [d, lift, pt] of prof) {
        const [c, ax] = limb(d), o = [c[0] * sg, c[1], c[2]], x = [ax[0] * sg, ax[1], ax[2]], e1 = unit(cross(x, [0, 0, 1])), e2 = cross(x, e1), row = [];
        for (let j = 0; j <= seg; j++) {
          const a = 2 * Math.PI * j / seg, dir = unit(add(e1.map(q => q * Math.cos(a)), e2, Math.sin(a))), h = this.ray(o, dir, { arms: true, far: 1.25, side: sg, only: limb === sleeveAt ? this.S.sleeves : null });
          // (near the limb: not the other leg nor the body past the armpit)
          if (!h) { if (row.length) row.push(row[row.length - 1]); continue; }
          row.push(this.vert(add(h.p, dir, lift), h.lead, a * 0.5 * M, d * M, pt ?? part, lift < 0.02 ? 0 : 30, lift < 0.02 ? 0.7 : 1));
        }
        if (row.length === seg + 1) rows.push(row);
      }
      if (rows.length > 1) this.face(rows);
    }
    return this;
  }
  done(name) {
    const D = this.D, v = D.pos, nv = this.P.length, refs = new Uint16Array(nv * 3), w = new Float32Array(nv * 3), off = new Float32Array(nv * 3), lead = Int32Array.from(this.lead);
    for (let i = 0; i < nv; i++) {
      const [a, b, c] = this.refs[i], W = this.w[i], at = k => [v[k * 3], v[k * 3 + 1], v[k * 3 + 2]], A = at(a), B = at(b), C = at(c);
      // (shape.js fitGarment's frame: the first edge, across it, the normal)
      const u = unit(sub(B, A)), n = unit(cross(sub(B, A), sub(C, A))), f = cross(n, u), q = sub(this.P[i], A.map((x, j) => x * W[0] + B[j] * W[1] + C[j] * W[2]));
      refs.set([a, b, c], i * 3); w.set(W, i * 3); off.set([dot(q, u), dot(q, f), dot(q, n)], i * 3);
    }
    const nr = this.rv.length, rmap = new Uint16Array(nr), uv = new Float32Array(nr * 2), att = new Uint8Array(nr * 4), b = x => Math.max(0, Math.min(255, Math.round(x)));
    this.rv.forEach((r, k) => { rmap[k] = r[0]; uv[k * 2] = r[1]; uv[k * 2 + 1] = r[2]; att.set([b(r[3] * 255), b(r[4]), b(r[5]), b(r[6] * 255)], k * 4); });
    // (base: the cloth's own vertices; from there on, sewn on)
    // (the legs under a skirt stay from over the knee down: seen under its hem as one walks)
    if (/^(dress|long_skirt|long_coat)$/.test(name)) this.del = this.del.filter(i => v[i * 3 + 1] > KNEE + 1);
    // (the long skirt's, hidden down to the middle of the calf: astride a horse the thigh and the knee came through it)
    if (name === 'long_skirt') for (let i = 0; i < D.head.nbody; i++) if (v[i * 3 + 1] < CROTCH + 0.5 && v[i * 3 + 1] > KNEE - 1.4 && Math.abs(v[i * 3]) < 2.2) this.del.push(i);
    const data = { refs, w, off, uv, rmap, idx: Uint16Array.from(this.tri.flat()), att, del: this.del.length ? Uint16Array.from(this.del) : null, lead, base: this.base };
    D.garments.set(name, { name, nv, nr, ntri: this.tri.length, data });
    return data;
  }
}
// What is sewn on goes where the cloth under it went: its own place on the base body (R) from its lead's, turned with the
// cloth's normal there (N0 on the base body, N now), by no more than 15 mm of what it stands out: a collar's edge, far over its
// cloth, swung to and fro with each bit of it. v: the garment's vertices now; in place
export function follow(d, v, R, N0, N) {
  const { lead, base } = d;
  for (let i = base; i < lead.length; i++) {
    const a = i * 3, b = lead[i] * 3, x = R[a] - R[b], y = R[a + 1] - R[b + 1], z = R[a + 2] - R[b + 2], h = Math.max(-0.15, Math.min(0.15, x * N0[b] + y * N0[b + 1] + z * N0[b + 2]));
    v[a] = v[b] + x + (N[b] - N0[b]) * h; v[a + 1] = v[b + 1] + y + (N[b + 1] - N0[b + 1]) * h; v[a + 2] = v[b + 2] + z + (N[b + 2] - N0[b + 2]) * h;
  }
}

// ---------- The garments ----------
const sleeveAt = d => (d < UPPER ? [add(SH, ARM_U, d), ARM_U] : [add(EL, ARM_F, d - UPPER), ARM_F]);
// (the leg, by height: its axis from the hip to the ankle)
const legAt = y => { const k = y > KNEE ? (0.49 - y) / (0.49 - KNEE) : (KNEE - y) / (KNEE - ANKLE), A = y > KNEE ? [1.1, 0.49, 0.12] : [1.58, KNEE, 0.32], B = y > KNEE ? [1.58, KNEE, 0.32] : [2.2, ANKLE, -0.01]; return [[lerp(A[0], B[0], k), y, lerp(A[2], B[2], k)], [0, -1, 0]]; };
// The skin of the feet, to fit a shoe on: a piece that is the body's own triangles there
function footSkin(D) {
  const g = new Piece(D), bi = D.body.idx, rm = D.body.rmap, v = D.pos, at = new Map();
  const put = i => { if (!at.has(i)) { at.set(i, g.P.length); g.P.push([v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]); g.refs.push([i, i, i]); g.w.push([1, 0, 0]); g.rv.push([g.P.length - 1, 0, 0, 0, 255, 255, 1]); } return at.get(i); };
  for (let t = 0; t < bi.length; t += 3) { const V = [rm[bi[t]], rm[bi[t + 1]], rm[bi[t + 2]]]; if (V.every(i => v[i * 3 + 1] < ANKLE + 0.6)) g.tri.push(V.map(put)); }
  return g.sew();
}
// Cut to a sleeve's length, or to a hem
const sleeves = d => p => (isArm(p) ? d - armD(p) : 9), hem = y => p => (isArm(p) ? 9 : p[1] - y);
// The front of the cloth opened in a V from y (or all the way down: from under the hem), w dm each side at the neck
const vee = (y, w, w0 = 0) => p => (isArm(p) || p[2] < 0.2 || p[1] < y ? 9 : (Math.abs(p[0]) - lerp(w0, w, Math.min(1, (p[1] - y) / (NECK - y)))) * 0.95);
const between = (a, b) => p => Math.min(p[1] - a, b - p[1]), front = p => p[2] - 0.25, back = p => -0.1 - p[2];
const box = (x0, x1) => p => Math.min(Math.abs(p[0]) - x0, x1 - Math.abs(p[0]));
// Down the middle of the front: a placket from y1 to y0 and its buttons
function placket(g, y1, y0, { w = 0.17, lift = 0.022, x = 0, n = 6, r = 0.055, part = 1, from = y1 - 0.2, to = y0 + 0.35, step = 18 } = {}) {
  g.ribbon((t, s) => g.front(x + s * w, lerp(y1, y0, t)), step, lift, { width: w * 2, length: y1 - y0, edge: 9 });
  for (let k = 0; k < n; k++) { const h = g.front(x, lerp(from, to, n > 1 ? k / (n - 1) : 0)); if (h) g.button(h, r, { part, over: lift }); }
  return g;
}
// A pocket on each side of the chest or the hips, square with a pointed or a level flap
function pockets(g, x0, x1, y0, y1, { lift = 0.03, flap = 0, point = 0.1, side = front, btn = 0.05, only = 0 } = {}) {
  const on = only ? p => p[0] * only : () => 9, tip = (p, y) => y + point * (Math.abs(Math.abs(p[0]) - (x0 + x1) / 2) / ((x1 - x0) / 2) - 1) ;
  g.patch([box(x0, x1), p => y1 - p[1], p => (p[1] - tip(p, y0 + point)) * 0.95, side, on], lift);
  if (flap) {
    g.patch([box(x0 - 0.03, x1 + 0.03), p => y1 + 0.05 - p[1], p => (p[1] - tip(p, y1 - flap + point)) * 0.95, side, on], lift + 0.035);
    if (btn) for (const sg of only ? [only] : [1, -1]) { const at = side === back ? g.back : g.front, h = at.call(g, sg * (x0 + x1) / 2, y1 - flap + 0.1); g.button(h, btn, { over: lift + 0.035 }); }
  }
  return g;
}
// The top of a pair of trousers: the waistband, its loops, the fly and its button, the front pockets' mouths
function trouserTop(g, { loops = true, fly = true, mouths = true, y = WAIST - 0.02, tall = 0.36 } = {}) {
  g.band(y, tall, 0.035, { zc: 0.1 });
  if (loops) for (const a of [0.55, 1.5, 2.6, -2.6, -1.5, -0.55]) g.ribbon((t, s) => { const h = g.ray([0, y + 0.22 - t * 0.44, 0.1], [Math.sin(a + s * 0.035), 0, Math.cos(a + s * 0.035)]); return h && { ...h, p: add(h.p, h.n, 0.03) }; }, 3, 0.035, { width: 0.1, length: 0.44 });
  if (fly) {
    g.ribbon((t, s) => g.front(0.07 + s * 0.16 * (t > 0.75 ? 1 - (t - 0.75) * 2 : 1), lerp(y - 0.18, CROTCH + 0.68, t)), 8, 0.016, { width: 0.3, length: 1, edge: 9 });
    g.button(g.front(0.04, y), 0.085, { over: 0.035 });
  }
  if (mouths) for (const sg of [1, -1]) g.ribbon((t, s) => { const u = t * Math.PI / 2, x = lerp(0.62, 1.22, Math.sin(u)), yy = lerp(y - 0.2, y - 0.95, 1 - Math.cos(u)), a = Math.atan2(x, 0.95); return g.ray([0, yy + s * 0.05, 0.1], [sg * Math.sin(a + (1 - t) * 0 + t * 0.35), 0, Math.cos(a + t * 0.35)]); }, 8, 0.018, { width: 0.1, length: 1, across: 1 });
  return g;
}
const noParts = g => g.parts(() => 0);
// The skin from the waist down, to cut a pair of trousers round it: the body's own triangles there (kept for the next pair)
function legSkin(D) {
  if (D.legSkin) return D.legSkin;
  const g = new Piece(D), bi = D.body.idx, rm = D.body.rmap, v = D.pos, at = new Map();
  const put = i => { if (!at.has(i)) { at.set(i, g.P.length); g.P.push([v[i * 3], v[i * 3 + 1], v[i * 3 + 2]]); g.refs.push([i, i, i]); g.w.push([1, 0, 0]); g.rv.push([g.P.length - 1, 0, 0, 0, 255, 255, 1]); } return at.get(i); };
  for (let t = 0; t < bi.length; t += 3) { const V = [rm[bi[t]], rm[bi[t + 1]], rm[bi[t + 2]]]; if (V.every(i => v[i * 3 + 1] < WAIST + 0.7 && Math.abs(v[i * 3]) < 3.1)) g.tri.push(V.map(put)); }
  return (D.legSkin = g.sew());
}
// A radius all round (r: by angle, n of them from 0 to 2 pi) as cloth pulled taut round it: its convex outline
function taut(r) {
  const n = r.length, p = r.map((q, j) => [Math.sin(2 * Math.PI * j / n) * q, Math.cos(2 * Math.PI * j / n) * q]);
  return r.map((q, j) => {
    const a = 2 * Math.PI * j / n, sx = Math.sin(a), sz = Math.cos(a);
    let m = q;
    // (the farthest any straight bit between two points round it crosses this angle)
    for (let i = 1; i < n / 2; i++) for (let k = 1; k < n / 2 - i; k++) { const A = p[(j - i + n) % n], B = p[(j + k) % n], ex = B[0] - A[0], ez = B[1] - A[1], den = sx * ez - sz * ex; if (Math.abs(den) > 1e-9) m = Math.max(m, (A[0] * ez - A[1] * ex) / den); }
    return m;
  });
}
// A pair of trousers cut as a tailor does, in one cloth from the waistband to the hem: round the hips, down to the line from
// the front to the back under the crotch, and each leg round from there. (The pack's pantalon is worn under a tunic: its seat
// is a short skirt over two separate legs, and without the tunic the join was a jagged step across the groin.)
// low: the hem's height; ease: how loose in the leg; wide: the leg's radius at the hem, at least. Dm
const OUT = 14, INN = 8, COLS = OUT + INN, SIDE = 7, INSEAM = OUT + INN / 2, HIP_Y = CROTCH + 0.62, EVEN_Y = -1.15;
function trousers(D, low = ANKLE + 0.42, { ease = 0.05, wide = 0.58 } = {}) {
  const g = new Piece(D), S = legSkin(D), ZC = 0.1, long = low < KNEE, del = Array.from(garment(D, 'pantalon').del).filter(i => D.pos[i * 3 + 1] > low + 0.04);
  const put = (p, h) => { const V = S.S.V[h.tri]; g.P.push(p); g.refs.push(V.map(x => S.refs[x][0])); g.w.push(h.w); g.lead.push(g.P.length - 1); return g.P.length - 1; };
  const other = h => h && (S.ray([-h.o[0], h.o[1], h.o[2]], [-h.d[0], h.d[1], h.d[2]], { side: h.side ? -1 : 0, far: h.far }) || h);   // (the same on the other leg's skin)
  const cast = (o, d, side, far) => { const h = S.ray(o, d, { side, far }); return h && Object.assign(h, { o, d, side, far }); };
  // (the hips: rows round the body, half of each, the other its mirror)
  const N = OUT * 2, rows = [WAIST + 0.16, WAIST - 0.12, 1.2, 0.95, 0.72, 0.53, HIP_Y], hips = rows.map(y => {
    const H = Array.from({ length: OUT + 1 }, (_, j) => cast([0, y, ZC], [Math.sin(Math.PI * j / OUT), 0, Math.cos(Math.PI * j / OUT)], 0, 2.4)), r = H.map(h => (h ? Math.hypot(h.p[0], h.p[2] - ZC) : 1));
    const R = taut(Array.from({ length: N }, (_, j) => r[j <= OUT ? j : N - j])), e = lerp(0.075, 0.06, ss(0.9, WAIST, y));
    return H.map((h, j) => { const a = Math.PI * j / OUT; return { h: h || H[j - 1] || H[j + 1], p: [Math.sin(a) * (R[j] + e), y, ZC + Math.cos(a) * (R[j] + e)] }; });
  });
  const last = hips[hips.length - 1], zf = last[0].p[2], zb = last[OUT].p[2], zm = (zf + zb) / 2, depth = HIP_Y - (CROTCH - 0.1);
  // (the line under the crotch, from behind to the front)
  const under = Array.from({ length: INN - 1 }, (_, k) => {
    const t = Math.PI * (k + 1) / INN, d = [0, -Math.sin(t), -Math.cos(t)], o = [0, HIP_Y - 0.05, zm], h = cast([1e-3, o[1], o[2]], d, 0, 2), r = h ? Math.hypot(h.p[1] - o[1], h.p[2] - o[2]) + 0.05 : 0;
    const q = [0, HIP_Y - depth * Math.sin(t) ** 0.85, zm - (zf - zb) / 2 * Math.cos(t)], l = Math.hypot(q[1] - o[1], q[2] - o[2]);
    return { h, p: l >= r ? q : [0, o[1] + d[1] * r, o[2] + d[2] * r] };
  });
  // (a leg: its rows, the first one the hips' last and that line; by angle round its bone, 0 in front, the side seam at a right one)
  const ring0 = [...last, ...under], heights = [];
  for (let y = EVEN_Y; y > low + 0.05;) { heights.push(y); y -= !long ? 0.3 : Math.abs(y - KNEE - 0.1) < 0.75 ? 0.22 : y < low + 1.5 ? 0.19 : 0.42; }
  heights.push(low);
  const TOP = 4, nr = TOP + heights.length, ANG = 2 * Math.PI / COLS, A0 = -SIDE * ANG + Math.PI / 2, Y = [], TH = [], R = [], HI = [], fix = [];
  for (let k = 0; k < nr; k++) for (let j = 0; j < COLS; j++) {
    const q = ring0[j], y = k < TOP ? lerp(q.p[1], EVEN_Y, k / TOP) : heights[k - TOP], [c] = legAt(y), [c0] = legAt(q.p[1]);
    let a0 = Math.atan2(q.p[0] - c0[0], q.p[2] - c0[2]); while (a0 < A0 + j * ANG - Math.PI) a0 += 2 * Math.PI;
    const a = lerp(a0, A0 + j * ANG, ss(0, TOP + 2, k)), h = k ? cast(c, [Math.sin(a), 0, Math.cos(a)], 1, 1.5) : q.h;
    Y.push(y); TH.push(a); HI.push(h); fix.push(!k);
    R.push(k ? (h ? Math.hypot(h.p[0] - c[0], h.p[2] - c[2]) : 0.5) + ease : Math.hypot(q.p[0] - c0[0], q.p[2] - c0[2]));
  }
  const at = (k, j) => k * COLS + ((j + COLS) % COLS);
  // (from the knee down it falls straight, to its hem's width)
  if (long) for (let i = 0; i < R.length; i++) R[i] = Math.max(R[i], lerp(0.5, wide, ss(KNEE + 1, KNEE - 1, Y[i])));
  const least = R.slice();
  for (let pass = 0; pass < 5; pass++) { const Q = R.slice(); for (let k = 1; k < nr; k++) for (let j = 0; j < COLS; j++) { const i = at(k, j), b = k + 1 < nr ? Q[at(k + 1, j)] : Q[i]; R[i] = Math.max(least[i] - 0.02, (2 * Q[i] + Q[at(k - 1, j)] + b + Q[at(k, j - 1)] + Q[at(k, j + 1)]) / 6); } }
  for (let k = 0; k < nr; k++) for (let j = 0; j < COLS; j++) HI[at(k, j)] ||= HI[at(k, j + 1)] || HI[at(k, j - 1)] || HI[at(k - 1, j)];
  const hipMid = hips.map(H => [put(H[0].p.map((x, c) => (c ? x : 0)), H[0].h), put(H[OUT].p.map((x, c) => (c ? x : 0)), H[OUT].h)]), line = under.map(q => put(q.p, q.h || HI[at(1, OUT)]));
  const sides = [1, -1].map(sg => {
    const G = hips.map((H, r) => H.map((q, j) => (j === 0 ? hipMid[r][0] : j === OUT ? hipMid[r][1] : put([sg * q.p[0], q.p[1], q.p[2]], sg > 0 ? q.h : other(q.h))))), L = [[...G[G.length - 1], ...line]], ph = sg > 0 ? 0 : 1.7;
    // (the folds: across the back of the knee, round the shin where the cloth rests on the shoe, pulled slantwise from the crotch)
    for (let k = 1; k < nr; k++) L.push(Array.from({ length: COLS }, (_, j) => {
      const i = at(k, j), y = Y[i], a = TH[i], [c] = legAt(y);
      let r = R[i] + 0.022 * ss(EVEN_Y - 1.2, EVEN_Y, y) * ss(0.3, -0.5, y) * Math.sin(y * 5 + (a - Math.PI / 2) ** 2 * 1.6 + ph);
      if (long) r += 0.03 * Math.exp(-(((y - KNEE) / 0.45) ** 2)) * Math.sin(y * 8 + a * 1.2 + ph) * (0.35 - 0.65 * Math.cos(a)) + 0.045 * ss(low + 1.5, low + 0.5, y) * ss(low, low + 0.35, y) * Math.sin((y - low) * 9 + Math.sin(a + ph) * 1.4);
      return put([sg * Math.max(0.012, c[0] + Math.sin(a) * r), y, c[2] + Math.cos(a) * r], sg > 0 ? HI[i] : other(HI[i]));
    }));
    return { G, L, sg };
  });
  // (its seams: down the outside, down the inside, and the one between the legs, from the front to the back)
  const seams = [], P = g.P, run = l => { for (let k = 0; k + 1 < l.length; k++) seams.push([l[k], l[k + 1]]); };
  run(hipMid.map(m => m[0])); run([...hipMid.map(m => m[1]), ...line, hipMid[hipMid.length - 1][0]]);
  for (const { G, L } of sides) { run([...G.map(r => r[SIDE]), ...L.slice(1).map(r => r[SIDE])]); run(L.map(r => r[INSEAM])); }
  const seamD = P.map(p => { let m = 2.5; for (const [a, b] of seams) { const A = P[a]; if (Math.abs(A[1] - p[1]) > m + 0.5) continue; const d = sub(P[b], A), q = sub(p, A), t = Math.max(0, Math.min(1, dot(q, d) / (dot(d, d) || 1))); m = Math.min(m, Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t)); } return m * 100; });
  for (const { G, L, sg } of sides) {
    // (uv in metres from the side seam)
    const row = (I, off = 0) => { const u = [0]; for (let j = 1; j < I.length; j++) u.push(u[j - 1] + Math.hypot(...sub(P[I[j]], P[I[j - 1]]))); return I.map((i, j) => { g.rv.push([i, (u[j] - u[SIDE]) * M, -P[i][1] * M + off, 0, seamD[i], Math.min(255, (P[i][1] - low) * 100), 1 - 0.14 * Math.exp(-((Math.hypot(P[i][0], P[i][1] - CROTCH - 0.05) / 0.42) ** 2))]); return g.rv.length - 1; }); };
    g.grid(G.map(I => row(I)), false, sg < 0);
    g.grid(L.map(I => row([...I, I[0]])), false, sg < 0);
  }
  g.del = del;
  return bareWaist(g);
}
// (the skin from the crotch to the waistband, under the cloth: not drawn)
function bareWaist(g, top = WAIST - 0.2) {
  const v = g.D.pos, on = new Set(g.del);
  for (let i = 0; i < g.D.head.nbody; i++) if (v[i * 3 + 1] < top && v[i * 3 + 1] > CROTCH - 0.3 && Math.abs(v[i * 3]) < 2.2) on.add(i);
  g.del = [...on];
  return g;
}

const MAKE = {
  // A shirt with its sleeves turned up to just over the elbow (all the roll on the upper arm: on the joint it folded into the sleeve), a collar with points, a placket and a chest pocket
  rolled_shirt(D) {
    const d = UPPER - 0.12, g = noParts(new Piece(D, 'camisa')).clip(neckHole(0.17), true).clip(sleeves(d)).sew();
    g.limbBand(sleeveAt, [[d - 0.02, 0.0], [d + 0.0, 0.1], [d - 0.12, 0.15], [d - 0.28, 0.15], [d - 0.31, 0.12], [d - 0.33, 0.13], [d - 0.46, 0.12], [d - 0.5, 0.0]]);
    placket(g, NECK - 0.62, WAIST - 1.52, { n: 7, from: NECK - 0.75, to: WAIST - 1.2 });
    pockets(g, 0.42, 1.02, 3.35, 4.1, { lift: 0.02, only: 1 });
    return g.collar({ gap: 0.3, leaf: k => 0.36 + 0.3 * k ** 3, stand: 0.24 });
  },
  // A jumper knitted in one: the sheepskin jacket's cut taken in, ribbed at the neck, the cuffs and the hem
  jumper(D) {
    const g = new Piece(D, 'zamarra').ease(p => (isArm(p) ? -0.1 : -0.13)).shape(level).clip(neckHole(0.34), true);
    g.parts(p => (isArm(p) ? ss(3.95, 4.05, armD(p)) : 1 - ss(WAIST - 0.64, WAIST - 0.56, p[1]))).sew();
    return g.crew();
  },
  // A dress to under the knee: short sleeves, a round neck, a sash at the waist and its bow behind, the skirt in folds
  dress(D) {
    const neck = p => (isArm(p) || p[2] < -0.1 ? 9 : (Math.hypot(p[0] / 0.82, (p[1] - (NECK + 0.02)) / 0.62) - 1) * 0.62);
    const g = noParts(new Piece(D, 'tunica_larga')).clip(sleeves(0.95)).clip(hem(KNEE - 0.75)).clip(neck);
    g.ease(p => (isArm(p) ? 0.05 * ss(0.3, 0.95, armD(p)) : -0.05 * Math.exp(-(((p[1] - WAIST - 0.1) / 0.7) ** 2)))).sew();
    g.band(WAIST + 0.06, 0.4, 0.045, { part: 1 });
    const h = g.back(0, WAIST + 0.06);
    if (h) for (const sg of [1, -1]) {
      g.ribbon((t, s) => ({ ...h, p: [h.p[0] + sg * 0.42 * Math.sin(t * Math.PI), h.p[1] + 0.02 + s * 0.14 * (0.35 + Math.sin(t * Math.PI)) + 0.12 * Math.sin(t * Math.PI), h.p[2] - 0.08 - 0.07 * Math.sin(t * Math.PI)] }), 8, 0.02, { part: 1, width: 0.28, length: 0.9 });
      g.ribbon((t, s) => { const q = g.back(sg * (0.06 + 0.16 * t) + s * (0.07 + 0.05 * t), WAIST - t * 1.5); return q && { ...q, p: add(q.p, q.n, 0.05) }; }, 8, 0.02, { part: 1, width: 0.2, length: 1.5 });
    }
    return g.limbBand(sleeveAt, [[0.95, 0], [0.96, 0.03], [0.8, 0.035], [0.78, 0]]);
  },
  // Work dungarees: loose trousers with a bib in front and two straps crossed behind, worn over the shirt
  dungarees(D) {
    const g = trousers(D, undefined, { ease: 0.08, wide: 0.64 }).ease(p => 0.05 * ss(CROTCH - 0.6, WAIST - 1, p[1])).clip(p => WAIST + 0.12 - p[1]);
    // (the bib and the straps lie on the shirt: its cloth, as a piece of its own)
    const s = new Piece(D, 'camisa').ease(0.07), bib = p => Math.min(1.02 - Math.max(0, p[1] - 2.5) * 0.18 - Math.abs(p[0]), 4.12 - p[1]);
    s.sew();
    const sheet = new Piece(D, 'camisa').ease(0.07);
    sheet.clip(p => (isArm(p) ? -1 : p[1] - (WAIST - 0.12))).clip(p => Math.max(p[2] > 0.1 ? bib(p) : -9, p[2] < 0.1 ? Math.min(1.3 - Math.abs(p[0]), WAIST + 0.5 + 0.35 * (1 - Math.abs(p[0]) / 1.3) - p[1]) : -9, WAIST + 0.24 - p[1]));
    const at = g.P.length, ra = g.rv.length;
    g.P.push(...sheet.P); g.refs.push(...sheet.refs); g.w.push(...sheet.w); g.lead.push(...sheet.lead.map(i => i + at));
    g.rv.push(...sheet.rv.map(r => [r[0] + at, r[1], r[2], 0, 255, r[5], r[6]])); g.tri.push(...sheet.tri.map(t => t.map(r => r + ra)));
    noParts(g).sew();
    trouserTop(g, { loops: false, fly: false, y: WAIST - 0.05, tall: 0.3 });
    pockets(g, -1, 0.62, 2.75, 3.6, { lift: 0.025, point: 0.08 });
    pockets(g, 0.42, 1.2, 0.1, 0.95, { side: back, point: 0.12 });
    for (const sg of [1, -1]) {
      // (a strap: over the shoulder in the plane that goes from the bib's corner to the middle of the back)
      const O = [0.55, 4.3, 0.05], path = (t, w) => {
        // (round the shoulder from the chest by the angle, then straight down the back to the waist's panel)
        const a = lerp(-0.28, Math.PI, Math.min(1, t / 0.6)), k = Math.max(0, (t - 0.6) / 0.4), x = lerp(0.64, 0.78, Math.min(1, t * 2)) - 0.56 * k + w * 0.14;
        const h = k ? s.ray([sg * x, lerp(O[1], WAIST + 0.62, k), O[2]], [0, 0, -1]) : s.ray([sg * x, O[1], O[2]], [0, Math.sin(a), Math.cos(a)]);
        return h && { p: h.p, n: h.n, from: h.lead };
      };
      const rows = [];
      for (let k = 0; k <= 24; k++) {
        const row = [];
        for (const [w, l] of [[-1, 0], [-1, 0.035], [1, 0.035], [1, 0]]) {
          const h = path(k / 24, w);
          if (!h) break;
          const r = g.vert(add(h.p, h.n, 0.015 + l), 0, (w + 1) * 0.014, k * 0.03, 0, 5, l ? 1 : 0.7), i = g.rv[r][0];
          g.refs[i] = s.refs[h.from]; g.w[i] = s.w[h.from]; g.lead[i] = i;   // (bound as the shirt under it, by itself)
          row.push(r);
        }
        if (row.length === 4) rows.push(row);
      }
      const t0 = g.tri.length;
      g.grid(rows, false, sg > 0);
      const b = g.front(sg * 0.64, 3.98);   // (its button on the bib)
      g.button(b, 0.11, { over: 0.05 });
      if (g.tri.length === t0) continue;
    }
    for (const sg of [1, -1]) for (const y of [0.95, 0.6]) g.button(g.ray([0, y, 0.1], [sg, 0, 0.15]), 0.07, { over: 0.01 });
    return g.limbBand(legAt, [[ANKLE + 0.43, 0], [ANKLE + 0.43, 0.035], [ANKLE + 0.75, 0.035], [ANKLE + 0.77, 0]]);
  },
  // Jeans: close in the leg, five pockets, rivets, a turn-up that shows the inside of the denim
  jeans(D) {
    const g = trousers(D).sew();
    trouserTop(g);
    pockets(g, 0.32, 1.08, -0.15, 0.8, { side: back, point: 0.14, lift: 0.022 });
    for (const sg of [1, -1]) for (const [x, y] of [[0.64, 1.28], [1.15, 0.72]]) g.button(g.ray([0, y, 0.1], [sg * x, 0, 0.9]), 0.032, { over: 0.02, sides: 6 });
    return g.limbBand(legAt, [[ANKLE + 0.43, 0], [ANKLE + 0.43, 0.05], [ANKLE + 0.5, 0.065], [ANKLE + 0.76, 0.06], [ANKLE + 0.79, 0]]);
  },
  // Cargo trousers: loose, a big pocket with its flap on the side of each thigh, knees doubled, gathered at the ankle
  cargo_trousers(D) {
    const g = trousers(D, undefined, { ease: 0.13, wide: 0.56 }).sew();
    trouserTop(g);
    const out = p => { const [c] = legAt(Math.max(ANKLE, p[1])); return Math.abs(p[0]) - c[0] - 0.12; };
    const wide = z => p => { const [c] = legAt(p[1]); return z - Math.abs(p[2] - c[2] + 0.05); };
    g.patch([between(-2.85, -1.55), out, wide(0.55)], 0.07).patch([between(-1.92, -1.5), out, wide(0.6)], 0.115);
    for (const sg of [1, -1]) for (const z of [-0.3, 0.3]) g.button(g.ray([sg * 1.35, -1.78, 0.2], unit([sg, 0, z]), { side: sg }), 0.06, { over: 0.115 });
    g.patch([between(KNEE - 0.6, KNEE + 0.65), p => p[2] - legAt(p[1])[0][2] - 0.1], 0.022);
    pockets(g, 0.35, 1.1, -0.1, 0.8, { side: back, flap: 0.28, point: 0.02 });
    return g.limbBand(legAt, [[ANKLE + 0.43, 0], [ANKLE + 0.43, 0.04], [ANKLE + 0.52, 0.055], [ANKLE + 0.66, 0.045], [ANKLE + 0.7, 0]]);
  },
  // Shorts to over the knee, with a turned hem
  shorts(D) {
    const y = KNEE + 0.95, g = trousers(D, y, { ease: 0.15 }).sew();
    trouserTop(g);
    pockets(g, 0.35, 1.1, -0.1, 0.78, { side: back, point: 0.05 });
    return g.limbBand(legAt, [[y + 0.01, 0], [y + 0.01, 0.035], [y + 0.28, 0.035], [y + 0.31, 0]]);
  },
  // A skirt to the ankles, gathered into its waistband, buttoned down a side
  long_skirt(D) {
    const g = noParts(new Piece(D, 'tunica_larga')).clip(p => (isArm(p) ? -1 : WAIST + 0.2 - p[1]), true);
    g.ease(p => 0.03 * Math.exp(-(((p[1] - WAIST) / 0.5) ** 2))).sew();
    bareWaist(g).band(WAIST + 0.04, 0.34, 0.04, { part: 1 });
    for (let k = 0; k < 5; k++) g.button(g.ray([0, WAIST - 0.35 - k * 0.5, 0.1], [Math.sin(0.75), 0, Math.cos(0.75)]), 0.075);
    return g;
  },
  // A denim jacket to the waist: copper buttons, two chest pockets with pointed flaps, the yoke's seam, a band at the hem
  denim_jacket(D) {
    const g = noParts(new Piece(D, 'zamarra')).ease(-0.1).shape(level).clip(neckHole(0.32), true).clip(hem(WAIST - 0.5)).clip(vee(4.95, 0.42)).sew();
    g.band(WAIST - 0.3, 0.38, 0.035);
    placket(g, 4.95, WAIST - 0.48, { w: 0.2, lift: 0.028, n: 6, r: 0.085, from: 4.75, to: WAIST - 0.3 });
    pockets(g, 0.42, 1.12, 3.2, 4.02, { lift: 0.02, flap: 0.34, point: 0.13, btn: 0.07 });
    for (const sg of [1, -1]) g.ribbon((t, s) => g.front(sg * lerp(0.22, 1.45, t), 4.16 + s * 0.035), 8, 0.016, { width: 0.07, length: 1.2, across: 1 });
    g.limbBand(sleeveAt, [[4.12, 0], [4.13, 0.045], [3.82, 0.045], [3.8, 0]]);
    return g.collar({ gap: 0.42, leaf: k => 0.5 + 0.28 * k ** 3, stand: 0.2, lift: 0.07 });
  },
  // A leather jacket worn open: wide lapels, the zip's teeth down both edges, a belt at the hem, slanted pockets
  leather_jacket(D) {
    const y0 = WAIST - 0.72, g = noParts(new Piece(D, 'zamarra')).ease(-0.08).shape(level).clip(neckHole(0.32), true).clip(hem(y0)).clip(vee(y0 - 0.2, 0.62, 0.24)).sew();
    const edge = y => lerp(0.24, 0.62, (y - y0 + 0.2) / (NECK - y0 + 0.2));
    for (const sg of [1, -1]) g.ribbon((t, s) => { const y = lerp(y0 + 0.02, 3.5, t); return g.front(sg * (edge(y) + 0.05 + s * 0.035), y); }, 14, 0.022, { part: 1, width: 0.07, length: 2.6, across: 1 });
    // (the lapels: turned back from the edge, wide at the chest, a notch under the collar)
    g.patch([p => p[1] - 3.35, p => (5.02 - 0.2 * Math.abs(p[0]) - p[1]) * 0.95, front, p => (edge(p[1]) + 0.1 + 0.62 * ss(3.35, 4.75, p[1]) - Math.abs(p[0])) * 0.9], 0.065);
    for (const sg of [1, -1]) {
      g.ribbon((t, s) => g.front(sg * lerp(0.72, 1.28, t) + s * 0.03, lerp(2.75, 2.05, t) + s * 0.03), 6, 0.025, { part: 1, width: 0.08, length: 0.9, across: 1 });
      g.ribbon((t, s) => { const x = sg * lerp(0.75, 1.5, t), h = g.ray([x, 4.2, 0.02 + s * 0.17], [0, 1, 0]); return h; }, 6, 0.035, { width: 0.34, length: 0.8, edge: 9 });
      g.button(g.ray([sg * 0.84, 4.2, 0.02], [0, 1, 0]), 0.055, { over: 0.035 });
    }
    g.band(y0 + 0.2, 0.36, 0.04, { gap: 0.3 });
    g.limbBand(sleeveAt, [[4.12, 0], [4.13, 0.03], [3.95, 0.03], [3.93, 0]]);
    return g.collar({ gap: 0.6, leaf: k => 0.55 + 0.18 * k ** 2, stand: 0.16, lift: 0.085, drop: 0.08 });
  },
  // A raincoat of waxed cloth to mid-thigh: its hood lying behind, a wide flap over the snaps, two big pockets
  raincoat(D) {
    const y0 = lerp(CROTCH, KNEE, 0.5), g = noParts(new Piece(D, 'abrigo')).clip(hem(y0)).ease(p => (isArm(p) ? 0.03 : 0.02 + 0.07 * ss(1, y0, p[1]))).sew();
    placket(g, NECK - 0.2, y0 + 0.04, { w: 0.24, lift: 0.04, n: 5, r: 0.085, from: 5.2, to: y0 + 0.7, step: 24 });
    pockets(g, 0.5, 1.35, -0.75, 0.35, { lift: 0.035, flap: 0.34, point: 0.0, btn: 0.075 });
    g.limbBand(sleeveAt, [[4.2, 0], [4.21, 0.04], [3.95, 0.045], [3.92, 0]]);
    // (the hood: a thick soft roll, deep behind, thin by the throat)
    const b = a => 0.5 - 0.5 * Math.cos(a);
    g.neckRoll(a => 0.1 + 0.2 * b(a) ** 1.5, a => 0.06 + 0.02 * b(a), a => 0.06 + 0.2 * b(a) ** 1.5, { flat: 1.15, sides: 10, wob: 0.06 });
    return g.neckRoll(a => 0.07 + 0.14 * b(a) ** 2, a => -0.02 - 0.28 * b(a) ** 2, a => 0.14 + 0.42 * b(a) ** 2, { flat: 1.2, sides: 8, wob: 0.08 });
  },
  // A long coat to the shins: double-breasted, notched lapels, a belt of its cloth, flapped pockets, a tab on each cuff
  long_coat(D) {
    const y0 = KNEE - 1.5, g = noParts(new Piece(D, 'tunica_larga')).clip(hem(y0));
    g.ease(p => (isArm(p) ? 0.13 : 0.2)).shape(p => { if (isArm(p) || p[1] > 0.4) return p; const k = 1 - 0.1 * ss(0.4, y0, p[1]); return [p[0] * k, p[1], (p[2] - 0.1) * k + 0.1]; });
    g.clip(neckHole(0.28), true).clip(vee(3.35, 0.6)).sew();
    const edge = y => 0.6 * Math.max(0, (y - 3.35) / (NECK - 3.35));
    g.patch([p => p[1] - 3.35, p => (4.98 - 0.22 * Math.abs(p[0]) - p[1]) * 0.95, front, p => (edge(p[1]) + 0.06 + 0.72 * ss(3.35, 4.7, p[1]) - Math.abs(p[0])) * 0.9], 0.07);
    // (the overlap's edge down one side, and its two rows of buttons)
    g.ribbon((t, s) => g.front(0.45 + s * 0.05, lerp(3.3, y0 + 0.03, t)), 26, 0.03, { width: 0.1, length: 9, across: 1 });
    for (const x of [0.28, -0.42]) for (const y of [3.05, 2.35, 0.75]) g.button(g.front(x, y), 0.115, { over: 0.01, sides: 10 });
    g.band(WAIST + 0.02, 0.44, 0.05, {});
    for (const [x, w] of [[-0.02, 0.05], [0.4, 0.05]]) g.ribbon((t, s) => { const h = g.front(x + s * w, WAIST + 0.29 - t * 0.54); return h && { ...h, p: add(h.p, h.n, 0.05) }; }, 3, 0.04, { part: 1, width: 0.1, length: 0.5, across: 1 });
    for (const y of [WAIST + 0.27, WAIST - 0.23]) g.ribbon((t, s) => { const h = g.front(lerp(-0.07, 0.45, t), y + s * 0.045); return h && { ...h, p: add(h.p, h.n, 0.05) }; }, 4, 0.04, { part: 1, width: 0.1, length: 0.5, across: 1 });
    pockets(g, 0.62, 1.4, 0.15, 0.5, { lift: 0.03, point: 0 });
    g.limbBand(sleeveAt, [[4.2, 0], [4.22, 0.04], [3.85, 0.045], [3.82, 0]]);
    return g.collar({ gap: 0.62, leaf: k => 0.62 + 0.16 * k ** 2, stand: 0.22, lift: 0.09, drop: 0.1 });
  },
  // Trainers: the boots cut under the ankle, on a thick rubber sole, with a toe cap, a padded top and laces
  trainers(D) {
    const g = new Piece(D), skin = footSkin(D), top = ANKLE + 0.2;
    for (const sg of [1, -1]) {
      // (the upper: round the foot's own skin from the ankle's axis, let out, a little smoothed over the toes)
      const NC = 32, NR = 13, c = [sg * 2.2, 0, -0.02], R = [], H = [];
      for (let k = 0; k < NR; k++) {
        const y = lerp(GROUND + 0.02, top, (k / (NR - 1)) ** 0.9);
        for (let j = 0; j < NC; j++) { const a = 2 * Math.PI * j / NC, h = skin.ray([c[0], Math.min(y, ANKLE + 0.3), c[2]], [Math.sin(a), 0, Math.cos(a)], { side: sg, far: 2.6 }); H.push(h); R.push(h ? Math.hypot(h.p[0] - c[0], h.p[2] - c[2]) : 0.3); }
      }
      const at = (k, j) => Math.max(0, Math.min(NR - 1, k)) * NC + ((j + NC) % NC);
      let Q = R.map((r, i) => Math.max(r, R[at(Math.floor(i / NC), i % NC - 1)] * 0.97, R[at(Math.floor(i / NC), i % NC + 1)] * 0.97));
      for (let n = 0; n < 3; n++) Q = Q.map((r, i) => { const k = Math.floor(i / NC), j = i % NC; return Math.max(R[i], (2 * r + Q[at(k, j - 1)] + Q[at(k, j + 1)] + 0.6 * (Q[at(k - 1, j)] + Q[at(k + 1, j)])) / 5.2); });
      const rows = [];
      for (let k = 0; k < NR; k++) {
        const row = [], y = lerp(GROUND + 0.02, top, (k / (NR - 1)) ** 0.9);
        for (let j = 0; j < NC; j++) {
          const i = at(k, j), a = 2 * Math.PI * j / NC, h = H[i], q = [c[0] + Math.sin(a) * (Q[i] + 0.12), y, c[2] + Math.cos(a) * (Q[i] + 0.12)];
          let V = h && skin.S.V[h.tri];
          // (where the foot is not round there, under the arch: the nearest skin)
          if (!h) { let b = Infinity; const F = skin.S.F; skin.S.V.forEach((T, t) => { const d = (F[t * 13 + 9] - q[0]) ** 2 + (F[t * 13 + 10] - q[1]) ** 2 + (F[t * 13 + 11] - q[2]) ** 2; if (d < b) { b = d; V = T; } }); }
          g.P.push(q); g.refs.push(V.map(x => skin.refs[x][0])); g.w.push(h ? h.w : [1 / 3, 1 / 3, 1 / 3]); g.lead.push(g.P.length - 1);
          g.rv.push([g.P.length - 1, a * 0.6 * M, y * M, 0, 255, Math.min(255, (top - y) * 100), 1]); row.push(g.rv.length - 1);
        }
        rows.push(row);
      }
      g.grid(rows, true, true);
    }
    const v = D.pos;
    for (let i = 0; i < D.head.nbody; i++) if (v[i * 3 + 1] < top - 0.12) g.del.push(i);
    g.sew();
    for (const sg of [1, -1]) {
      const c = [sg * 2.2, GROUND + 0.2, 0.45], rows = [], prof = [[GROUND - 0.09, -0.05], [GROUND - 0.09, 0.05], [GROUND - 0.03, 0.085], [GROUND + 0.13, 0.085], [GROUND + 0.2, 0.06], [GROUND + 0.21, 0.0]];
      const ring = Array.from({ length: 29 }, (_, j) => { const a = 2 * Math.PI * j / 28; return [g.ray(c, [Math.sin(a), 0, Math.cos(a)], { side: sg, far: 2.6 }), [Math.sin(a), 0, Math.cos(a)]]; });
      if (ring.some(([h]) => !h)) continue;
      for (const [y, o] of prof) rows.push(ring.map(([h, d], j) => { const q = add(h.p, d, o); return g.vert([q[0], y, q[2]], h.lead, j * 0.02, (y - GROUND) * M, 1, 255, y < GROUND ? 0.75 : 1); }));
      g.face(rows, null);
      // (the sole underneath)
      const m = g.vert([c[0], GROUND - 0.09, c[2]], ring[0][0].lead, 0, 0, 1, 255, 0.6);
      for (let j = 0; j < 28; j++) g.tri.push([rows[0][j], m, rows[0][j + 1]]);
      // (the laces: across the instep, from under its top to near the toes)
      for (let k = 0; k < 5; k++) {
        const z = 0.52 + k * 0.17, half = 0.2 - k * 0.008;
        g.ribbon((t, s) => { const x = lerp(-half, half, t) * sg; return g.ray([sg * 2.22 + x, GROUND + 0.2, z + s * 0.028 + (k % 2 ? 1 : -1) * 0.03 * (t - 0.5)], [0, 1, 0.12], { side: sg }); }, 5, 0.04, { part: 1, width: 0.05, length: 0.4, across: 1 });
      }
    }
    g.patch([p => p[2] - 1.48, p => p[1] - (GROUND + 0.05)], 0.02, { part: 1 });
    // (the padded top: the heel's tab)
    g.patch([p => -0.35 - p[2], p => p[1] - (ANKLE - 0.35)], 0.03);
    return g;
  },
};
// A scarf: two soft turns round the neck and its two ends down the chest, over what is worn (a shirt, or a coat: scarf_over)
function scarf(D, under, ease) {
  const g = new Piece(D, under).ease(ease).sew(), n0 = g.tri.length, b = a => 0.5 - 0.5 * Math.cos(a);
  g.neckRoll(a => 0.2 - 0.02 * b(a), a => 0.2 + 0.1 * b(a), a => 0.03, { sides: 10, flat: 0.75, wob: 0.07 });
  g.neckRoll(a => 0.21 - 0.02 * b(a), a => -0.08 + 0.12 * b(a), a => 0.17, { sides: 10, flat: 0.75, wob: 0.07, part: 0 });
  for (const [x, len, tilt] of [[0.2, 3.0, 0.1], [-0.16, 2.4, -0.12]]) {
    g.ribbon((t, s) => { const y = NECK - 0.55 - t * len, h = g.front(x + tilt * t + s * (0.24 + 0.1 * ss(0, 0.2, t)), y); return h && { ...h, p: add(h.p, h.n, 0.03 + 0.06 * (1 - ss(0, 0.15, t)) + 0.02 * Math.sin(s * 5 + t * 9)) }; }, 16, 0.06, { width: 0.7, length: len, across: 4, part: t => (t > 0.8 ? (Math.floor(t * 25) % 2) : 0), edge: 60 });
  }
  // (the cloth under it is not its own: only what was sewn is kept, each bound by itself to the skin)
  g.tri = g.tri.slice(n0);
  g.sew();
  return Object.assign(g, { base: 0, del: [] });
}
MAKE.scarf = D => scarf(D, 'zamarra', -0.15);
MAKE.scarf_over = D => scarf(D, 'zamarra', 0.06);

export const TAILORED = Object.keys(MAKE);
export const isTailored = name => name in MAKE;
setTailor((D, name) => { const make = MAKE[name]; return make ? make(D).done(name) : null; });
