// The monuments of the city, by hand over their real plans (src/city.js gives the outline of each; its number there, «cell/house»):
// the Fadrí, the co-cathedral, the town hall, the Central Market, the old Casino, the post office, the Teatro Principal and the
// bullring. They are drawn with the pictures and the material of the houses (three/city3d.js). Metres from CITY, y up.
const TAU = Math.PI * 2;
// What is drawn here of each house: 'all' (the houses' way draws nothing of it), or the numbers of its parts; look: how the rest looks
export const OWN = {
  '1486/1': { all: true }, '1474/1': { parts: [5, 9], look: { st: 'old', tint: '#e2c79a', shop: false } },
  '1430/3': { look: { st: 'old', tint: '#e9dcc0', shop: false } }, '1485/8': { look: { st: 'glass', tint: '#efe6d2', shop: true } },
  '1590/3': { look: { st: 'modern', tint: '#efe2c4', shop: false } }, '1319/5': { look: { st: 'brick', tint: '#ffffff', shop: false } }, '1699/6': { look: { st: 'old', tint: '#ead9b8', shop: false } },
};
export const FADRI = { x: 27.2, y: -8.6, r: 5, y0: 28 };

// ---------- pieces ----------
class Kit {
  constructor(B, L, ox, oz) { this.B = B; this.L = L; this.ox = ox; this.oz = oz; }
  tint(c, k) { this.B.tint(c, k); return this; }
  // A frame on a wall from (ax, ay) to (bx, by), left to right as it is seen from outside: x along it, y up, z out of it
  wall(ax, ay, bx, by) { const l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uz = (by - ay) / l, n = [-uz, 0, ux]; return { l, n, left: [-ux, 0, -uz], right: [ux, 0, uz], at: (x, y, z) => [ax - this.ox + ux * x + n[0] * z, y, ay - this.oz + uz * x + n[2] * z] }; }
  quad(F, x0, x1, y0, y1, z, lay, k = 3, uv = null) { this.B.quad(F.at(x0, y0, z), F.at(x1, y0, z), F.at(x1, y1, z), F.at(x0, y1, z), F.n, uv || [x0 / k, y0 / k, x1 / k, y1 / k], [lay, 1, 0, -1]); }
  box(F, x0, x1, y0, y1, z0, z1, lay, k = 3) {
    const B = this.B, s = [lay, 1, 0, -1], w = (x1 - x0) / k, h = (y1 - y0) / k, d = (z1 - z0) / k;
    this.quad(F, x0, x1, y0, y1, z1, lay, k);
    B.quad(F.at(x0, y0, z0), F.at(x0, y0, z1), F.at(x0, y1, z1), F.at(x0, y1, z0), F.left, [0, 0, d, h], s); B.quad(F.at(x1, y0, z1), F.at(x1, y0, z0), F.at(x1, y1, z0), F.at(x1, y1, z1), F.right, [0, 0, d, h], s);
    B.quad(F.at(x0, y1, z1), F.at(x1, y1, z1), F.at(x1, y1, z0), F.at(x0, y1, z0), [0, 1, 0], [0, 0, w, d], s); B.quad(F.at(x0, y0, z0), F.at(x1, y0, z0), F.at(x1, y0, z1), F.at(x0, y0, z1), [0, -1, 0], [0, 0, w, d], s);
  }
  // An opening with its arch (round, or pointed), and its moulding standing out: xc its middle, w wide, h high to the top
  arch(F, xc, y0, w, h, { pointed = false, lay = this.L.glassy, z = 0.04, frame = 0.35, out = 0.25, tint = '#ffffff', stone = '#d8cbb0' } = {}) {
    const N = 10, r = w / 2, rise = pointed ? r * 1.6 : r, sp = y0 + h - rise, P = [], Q = [], B = this.B;
    const pt = (t, g) => { const R = r + g, H = rise + g; if (!pointed) return [Math.cos(Math.PI * (1 - t)) * R, Math.sin(Math.PI * (1 - t)) * H]; const s = t < 0.5 ? t * 2 : (1 - t) * 2; return [(t < 0.5 ? -1 : 1) * R * (1 - s * s * 0.35 - s * 0.65), H * Math.sin(s * Math.PI / 2)]; };
    for (let i = 0; i <= N; i++) { P.push(pt(i / N, 0)); Q.push(pt(i / N, frame)); }
    this.tint(tint); const s = [lay, 1, 0, -1], k = B.p.length / 3, c = F.at(xc, sp, z);
    B.v(...c, F.n, 0.5, (sp - y0) / h, s); for (const [x, y] of P) B.v(...F.at(xc + x, sp + y, z), F.n, 0.5 + x / w, (sp + y - y0) / h, s); for (let i = 0; i < N; i++) B.i.push(k, k + i + 2, k + i + 1);
    if (sp > y0) this.quad(F, xc - r, xc + r, y0, sp, z, lay, 1, [0, 0, 1, (sp - y0) / h]);
    if (!frame) return;
    this.tint(stone); const st = [this.L.stone, 1, 0, -1];
    for (let i = 0; i < N; i++) { const a = P[i], b = P[i + 1], c1 = Q[i], d = Q[i + 1]; B.quad(F.at(xc + a[0], sp + a[1], out), F.at(xc + b[0], sp + b[1], out), F.at(xc + d[0], sp + d[1], out), F.at(xc + c1[0], sp + c1[1], out), F.n, [0, 0, 0.2, 0.15], st); B.quad(F.at(xc + b[0], sp + b[1], out), F.at(xc + a[0], sp + a[1], out), F.at(xc + a[0], sp + a[1], 0), F.at(xc + b[0], sp + b[1], 0), [0, -1, 0], [0, 0, 0.2, 0.1], st); B.quad(F.at(xc + c1[0], sp + c1[1], out), F.at(xc + d[0], sp + d[1], out), F.at(xc + d[0], sp + d[1], 0), F.at(xc + c1[0], sp + c1[1], 0), [0, 1, 0], [0, 0, 0.2, 0.1], st); }
    for (const s1 of [-1, 1]) this.box(F, xc + (s1 < 0 ? -r - frame : r), xc + (s1 < 0 ? -r : r + frame), y0, sp, 0, out, this.L.stone);
  }
  disc(F, xc, yc, r, z, lay, N = 20) { const B = this.B, k = B.p.length / 3, s = [lay, 1, 0, -1]; B.v(...F.at(xc, yc, z), F.n, 0.5, 0.5, s); for (let i = 0; i <= N; i++) { const a = i / N * TAU; B.v(...F.at(xc + Math.cos(a) * r, yc + Math.sin(a) * r, z), F.n, 0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2, s); } for (let i = 0; i < N; i++) B.i.push(k, k + i + 1, k + i + 2); }
  // A tower of n sides from a radius to another (r1 0: a spire)
  prism(x, z, r0, r1, y0, y1, n, lay, a0 = 0, k = 3) {
    const slope = (r0 - r1) / Math.max(0.01, y1 - y0);
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU, b = a0 + (i + 1) / n * TAU, m = (a + b) / 2, P = (q, r, y) => [x - this.ox + Math.sin(q) * r, y, z - this.oz + Math.cos(q) * r], w = 2 * Math.sin(Math.PI / n), N = Math.hypot(1, slope);
      this.B.quad(P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), P(a, r1, y1), [Math.sin(m) / N, slope / N, Math.cos(m) / N], [i * w * r0 / k, 0, (i + 1) * w * r0 / k, (y1 - y0) / k], [lay, 1, 0, -1]);
    }
  }
  top(x, z, r, y, n, lay, a0 = 0) { const B = this.B, k = B.p.length / 3, s = [lay, 1, 0, -1]; B.v(x - this.ox, y, z - this.oz, [0, 1, 0], 0, 0, s); for (let i = 0; i <= n; i++) { const a = a0 + i / n * TAU; B.v(x - this.ox + Math.sin(a) * r, y, z - this.oz + Math.cos(a) * r, [0, 1, 0], Math.sin(a) * r / 3, Math.cos(a) * r / 3, s); } for (let i = 0; i < n; i++) B.i.push(k, k + i + 1, k + i + 2); }
  // The side s of a tower of n: a frame on it
  side(x, z, r, n, i, a0 = 0) { const a = a0 + i / n * TAU, b = a0 + (i + 1) / n * TAU; return this.wall(x + Math.sin(a) * r, z + Math.cos(a) * r, x + Math.sin(b) * r, z + Math.cos(b) * r); }
}
// A frame turned about (x, z): u along the axis, v to its right (seen from above, east and south when it is not turned)
const axis = (x, z, ux, uz) => (u, v) => [x + ux * u - uz * v, z + uz * u + ux * v];

function fadri(K, y) {
  const { L } = K, { x, y: z, r } = FADRI, a0 = TAU / 16, ST = '#e2d3b2';
  K.tint(ST); K.prism(x, z, r + 0.35, r + 0.25, y - 1.5, y + 1.2, 8, L.stone, a0, 2.6); K.prism(x, z, r, r, y + 1, y + 41, 8, L.stone, a0, 2.6);
  for (const [h, d] of [[9, 0.3], [19, 0.3], [29.4, 0.45], [40.4, 0.7]]) { K.prism(x, z, r, r + d, y + h - 0.3, y + h, 8, L.stone, a0); K.prism(x, z, r + d, r + d, y + h, y + h + 0.45, 8, L.stone, a0); K.top(x, z, r + d, y + h + 0.45, 8, L.stone, a0); }
  for (let i = 0; i < 8; i++) {
    const F = K.side(x, z, r, 8, i, a0), m = F.l / 2;
    K.arch(F, m, y + 31, 1.9, 6.6, { stone: '#cdbd9a', lay: L.dark });
    if (i % 2 === 0) for (const h of [12.5, 22.5]) { K.tint('#2b2620'); K.quad(F, m - 0.4, m + 0.4, y + h, y + h + 1.6, 0.03, L.dark); }
    // (a bell in every other arch)
    if (i % 2 === 1) { const c = F.at(m, y + 33.4, -0.5); K.tint('#8a6d3a'); K.prism(c[0] + K.ox, c[2] + K.oz, 0.75, 0.42, y + 33, y + 34.2, 10, L.wall); K.prism(c[0] + K.ox, c[2] + K.oz, 0.42, 0.1, y + 34.2, y + 34.6, 10, L.wall); }
    // (the parapet of the terrace, with a ball at each corner)
    const G = K.side(x, z, r + 0.45, 8, i, a0); K.tint(ST); K.box(G, 0, G.l, y + 40.8, y + 41.9, -0.3, 0, L.stone); const p = G.at(0, 0, -0.15); K.prism(p[0] + K.ox, p[2] + K.oz, 0.3, 0.22, y + 41.9, y + 43, 6, L.stone); K.prism(p[0] + K.ox, p[2] + K.oz, 0.3, 0, y + 43, y + 43.6, 6, L.stone);
  }
  { const F = K.side(x, z, r, 8, 2, a0); K.arch(F, F.l / 2, y, 1.5, 2.9, { lay: L.door1, stone: '#cdbd9a' }); }
  // (the little temple on top, with its blue and white tiles, and the weathervane)
  K.tint(ST); K.prism(x, z, 2.5, 2.4, y + 41, y + 48.4, 6, L.stone, 0, 2.6); K.prism(x, z, 2.4, 2.9, y + 48.4, y + 48.8, 6, L.stone); K.top(x, z, 2.9, y + 48.8, 6, L.stone);
  for (let i = 0; i < 6; i++) K.arch(K.side(x, z, 2.46, 6, i), 1.22, y + 42.3, 1.1, 4.2, { lay: L.dark, frame: 0.18, out: 0.12, stone: '#cdbd9a' });
  K.tint('#3f6f8c'); K.prism(x, z, 2.6, 1.5, y + 48.8, y + 51.2, 12, L.wall); K.prism(x, z, 1.5, 0.35, y + 51.2, y + 53.4, 12, L.wall); K.tint('#2b2620'); K.prism(x, z, 0.09, 0.05, y + 53.2, y + 58, 5, L.wall);
  { const F = K.wall(x - 0.9, z, x + 0.9, z), G = K.wall(x + 0.9, z, x - 0.9, z); for (const f of [F, G]) K.quad(f, 0.1, 1.7, y + 55.6, y + 55.75, 0.03, L.wall); K.quad(F, 0.95, 1.7, y + 56.1, y + 56.7, 0.02, L.wall); K.quad(G, 0.1, 0.85, y + 56.1, y + 56.7, 0.02, L.wall); }
}
function cathedral(K, h) {
  const { L } = K, y = h.y, ST = '#e6dabd', ROOF = '#e0d2ba', A = axis(73.5, -8.4, 0.9934, -0.1147), W = (u0, v0, u1, v1) => K.wall(...A(u0, v0), ...A(u1, v1)), B = K.B;
  // its outline, one floor high: the chapels and the sacristy, as they are
  for (const p of h.parts) {
    const T = p.up === 1 ? 8.2 : p.up === 2 ? 0 : 4 + (p.up - 1) * 2.6;
    if (!T) continue;
    for (const r of p.rings) for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n, F = K.wall(r[j], r[j + 1], r[i], r[i + 1]); if (F.l < 0.05) continue; K.tint(ST); K.quad(F, 0, F.l, y - 1.6, y + T, 0, L.stone); K.quad(F, 0, F.l, y + T, y + T + 0.5, 0.12, L.stone); if (F.l > 3.4 && T > 7) for (let k = 0, m = Math.floor(F.l / 4.4) || 1; k < m; k++) K.arch(F, (k + 0.5) * F.l / m, y + 3.2, 0.95, 3.6, { pointed: true, frame: 0.2, out: 0.1 }); }
    K.tint(p.up === 1 ? '#cdb79a' : ROOF); K.B.flat(p.rings, y + T + 0.02, K.ox, K.oz, p.up === 1 ? L.tile : L.teja);
  }
  // a gabled roof over a body: u0..u1 long, w to each side, from the eaves e to the ridge
  const body = (u0, u1, w, e, rise, across = false) => {
    const Q = (u, v) => (across ? A(v, u) : A(u, v)), at = (u, v, yy) => { const p = Q(u, v); return [p[0] - K.ox, yy, p[1] - K.oz]; }, wall = (a, b) => K.wall(...a, ...b), s = across ? -1 : 1;
    const S = [s > 0 ? wall(Q(u0, w), Q(u1, w)) : wall(Q(u1, w), Q(u0, w)), s > 0 ? wall(Q(u1, -w), Q(u0, -w)) : wall(Q(u0, -w), Q(u1, -w))];
    for (const F of S) { K.tint(ST); K.quad(F, 0, F.l, y, y + e, 0, L.stone); K.box(F, 0, F.l, y + e - 0.35, y + e, 0, 0.3, L.stone); const n = Math.max(1, Math.round(F.l / 6)); for (let i = 0; i < n; i++) K.arch(F, (i + 0.5) * F.l / n, y + e - 6.2, 1.5, 4.8, { pointed: true, frame: 0.25, out: 0.12 }); for (let i = 0; i <= n; i++) { K.tint(ST); const x = i * F.l / n; K.box(F, x - 0.4, x + 0.4, y, y + e - 1.2, 0, 1, L.stone); K.box(F, x - 0.25, x + 0.25, y + e - 1.2, y + e + 1.4, 0.3, 0.8, L.stone); } }
    const N1 = (a, b) => { const l = Math.hypot(rise, w); return [a[0] * rise / l, w / l, a[2] * rise / l, b]; };
    K.tint(ROOF);
    for (const [F, v] of [[S[0], w], [S[1], -w]]) { const l = F.l, a = F.at(-0.3, y + e, 0.4), b = F.at(l + 0.3, y + e, 0.4), c = F.at(l + 0.3, y + e + rise, -w), d = F.at(-0.3, y + e + rise, -w); B.quad(a, b, c, d, N1(F.n).slice(0, 3), [0, 0, l / 3, Math.hypot(w, rise) / 3], [L.teja, 1, 0, -1]); }
    for (const u of [u0, u1]) { K.tint(ST); const p = at(u, -w, y + e), q = at(u, w, y + e), t = at(u, 0, y + e + rise), m = Q(u, 0), o = Q((u0 + u1) / 2, 0), nx = m[0] - o[0], nz = m[1] - o[1], nl = Math.hypot(nx, nz), n = [nx / nl, 0, nz / nl], k = B.p.length / 3, lay = [L.stone, 1, 0, -1], f = [at(u, -w, y), at(u, w, y), q, t, p]; for (const [i, c] of f.entries()) B.v(...c, n, [0, w * 2 / 3, w * 2 / 3, w / 3, 0][i], (c[1] - y) / 3, lay); const flip = (u === u0) !== across; for (const [i, j, g] of [[0, 1, 2], [0, 2, 3], [0, 3, 4]]) flip ? B.i.push(k + i, k + j, k + g) : B.i.push(k + i, k + g, k + j); }
  };
  body(-34, 16, 6.4, 17, 3.4); body(-14.5, 14.5, 5.6, 17, 3, true);
  // the aisles
  for (const s of [-1, 1]) { const F = s > 0 ? W(-34, 11.6, 14, 11.6) : W(14, -11.6, -34, -11.6); K.tint(ST); K.quad(F, 0, F.l, y, y + 10.4, 0, L.stone); K.tint(ROOF); const n = F.n; B.quad(F.at(0, y + 10.4, 0.3), F.at(F.l, y + 10.4, 0.3), F.at(F.l, y + 12.2, -5.2), F.at(0, y + 12.2, -5.2), [n[0] * 0.3, 0.95, n[2] * 0.3], [0, 0, F.l / 3, 1.8], [L.teja, 1, 0, -1]); }
  // the apse and the lantern over the crossing
  { const [x, z] = A(16.5, 0); K.tint(ST); K.prism(x, z, 6.6, 6.6, y, y + 15.4, 10, L.stone); K.tint(ROOF); K.prism(x, z, 7, 0, y + 15.4, y + 18.6, 10, L.teja); for (let i = 0; i < 10; i++) { const F = K.side(x, z, 6.6, 10, i); K.arch(F, F.l / 2, y + 8.6, 1.2, 5, { pointed: true, frame: 0.2, out: 0.12 }); } }
  { const [x, z] = A(0, 0); K.tint(ST); K.prism(x, z, 5.4, 5.4, y + 16.5, y + 25.4, 8, L.stone, TAU / 16); K.prism(x, z, 5.4, 5.8, y + 25.4, y + 25.8, 8, L.stone, TAU / 16); for (let i = 0; i < 8; i++) { const F = K.side(x, z, 5.4, 8, i, TAU / 16); K.arch(F, F.l / 2, y + 20.3, 1.5, 4.4, { pointed: true, frame: 0.25, out: 0.12 }); const p = F.at(0, 0, 0.1); K.tint(ST); K.prism(p[0] + K.ox, p[2] + K.oz, 0.4, 0.35, y + 19, y + 26.4, 6, L.stone); K.prism(p[0] + K.ox, p[2] + K.oz, 0.42, 0, y + 26.4, y + 28.2, 6, L.stone); } K.tint(ROOF); K.prism(x, z, 5.8, 0.5, y + 25.8, y + 30.6, 8, L.teja, TAU / 16); K.tint(ST); K.prism(x, z, 0.6, 0.5, y + 30.4, y + 32.4, 6, L.stone); K.prism(x, z, 0.6, 0, y + 32.4, y + 34, 6, L.stone); }
  // the front on the Plaza Mayor: three doors, the rose window, the gable and its pinnacles
  { const F = W(-35.6, -12.4, -35.6, 12.4), c = F.l / 2; K.tint(ST); K.box(F, 0, F.l, y - 1.6, y + 11, -1.6, 0, L.stone); K.box(F, c - 6.8, c + 6.8, y + 11, y + 17.4, -1.6, 0, L.stone);
    for (let i = 0; i < 7; i++) K.box(F, c - 6.8 + i * 0.97, c + 6.8 - i * 0.97, y + 17.4 + i * 0.62, y + 18.02 + i * 0.62, -1.3, 0, L.stone);
    K.arch(F, c, y, 3.6, 8, { pointed: true, lay: L.door1, frame: 0.5, out: 0.7 }); K.arch(F, c, y - 0.1, 5, 9.2, { pointed: true, lay: L.none, frame: 0.45, out: 0.4 });
    for (const x of [c - 8.9, c + 8.9]) { K.arch(F, x, y, 2.3, 5.4, { pointed: true, lay: L.door1, frame: 0.45, out: 0.5 }); K.tint('#ffffff'); K.disc(F, x, y + 8, 0.95, 0.05, L.rose); }
    K.tint('#ffffff'); K.disc(F, c, y + 13.4, 2.6, 0.06, L.rose, 28);
    for (const [x, t] of [[0.2, 15], [c - 6.8, 21], [c + 6.8, 21], [F.l - 0.2, 15]]) { K.tint(ST); K.box(F, x - 0.8, x + 0.8, y - 1.6, y + t - 4, 0, 0.9, L.stone); const p = F.at(x, 0, 0.1); K.prism(p[0] + K.ox, p[2] + K.oz, 0.85, 0.75, y + t - 4, y + t, 8, L.stone); K.prism(p[0] + K.ox, p[2] + K.oz, 0.95, 0, y + t, y + t + 3.4, 8, L.stone); }
    K.box(F, 0, F.l, y + 10.6, y + 11, 0, 0.35, L.stone); }
}
function townHall(K, h) {
  const { L } = K, y = h.y, F = K.wall(-14.5, -14.6, -20, 7.3), H = 15.4, n = 5, s = F.l / n, ST = '#eadfc6';
  const f = K.wall(-20, 7.3, -14.5, -14.6), G = f.l && F.n[0] > 0 ? F : f;   // (the plaza is to the east of it)
  K.tint(ST); K.box(G, 0, G.l, y - 1.6, y + H, -1, 0.35, L.stone, 2.8);
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) * s, Q = { ...G, at: (x, yy, z) => G.at(x, yy, z + 0.35) };
    K.arch(Q, c, y, s - 1.3, 5, { lay: L.dark, stone: '#d9cbaa' });
    for (const [b, k] of [[6, 3.3], [10.8, 2.7]]) { K.tint('#ffffff'); K.quad(Q, c - 0.8, c + 0.8, y + b, y + b + k, 0.03, L.french, 1, [0, 0, 1, 1]); K.tint(ST); K.box(Q, c - 1.2, c + 1.2, y + b + k, y + b + k + 0.3, 0, 0.35, L.stone); K.box(Q, c - 1.1, c + 1.1, y + b - 0.15, y + b, 0, b < 7 ? 0.7 : 0.35, L.stone); K.quad(Q, c - 1.05, c + 1.05, y + b, y + b + 1, b < 7 ? 0.66 : 0.3, L.rail, 1, [0, 0, 1.8, 1]); }
  }
  K.tint(ST);
  for (let i = 0; i <= n; i++) { const x = Math.min(G.l - 0.35, Math.max(0.35, i * s)); K.box(G, x - 0.35, x + 0.35, y + 5.4, y + H, 0.35, 0.62, L.stone); K.box(G, x - 0.3, x + 0.3, y + H + 0.3, y + H + 1.7, -0.2, 0.35, L.stone); const p = G.at(x, 0, 0.1); K.prism(p[0] + K.ox, p[2] + K.oz, 0.3, 0, y + H + 1.7, y + H + 2.8, 6, L.stone); }
  for (const b of [5.35, 10.1, H]) K.box(G, -0.2, G.l + 0.2, y + b, y + b + 0.35, 0, 0.85, L.stone);
  K.quad(G, 0, G.l, y + H + 0.35, y + H + 1.35, 0.3, L.rail, 1, [0, 0, G.l / 1.2, 1]);
  K.tint('#ffffff'); K.quad(G, G.l / 2 - 3.2, G.l / 2 + 3.2, y + 9.35, y + 10.05, 0.4, L.names, 1, [0, 5 / 6, 1, 1]);
}
// The run of a house's front nearest to a place, long rather than short: a frame on it
function frontOf(K, h, x, z) { let best = -1, F = null; for (const p of h.parts) for (const w of p.walls) if (w[0] === 0 && w[1] === 0) { const l = Math.hypot(w[4] - w[2], w[5] - w[3]), v = l / (6 + Math.hypot((w[2] + w[4]) / 2 - x, (w[3] + w[5]) / 2 - z)); if (l > 4 && v > best) { best = v; F = K.wall(w[4], w[5], w[2], w[3]); F.up = p.up; } } return F; }
const sign = (K, F, y, w, k, z = 0.2) => { const c = F.l / 2; K.tint('#ffffff'); K.box(F, c - w / 2, c + w / 2, y, y + w / 7.5, 0, z, K.L.awning, 40); K.quad(F, c - w / 2, c + w / 2, y, y + w / 7.5, z + 0.02, K.L.names, 1, [0, (5 - k) / 6, 1, (6 - k) / 6]); };
function market(K, h) { const F = frontOf(K, h, -18, 13), G = frontOf(K, h, 10, 66); for (const f of [F, G]) if (f) { sign(K, f, h.y + 3.55, 7, 1); K.tint('#efe6d2'); K.box(f, 0, f.l, h.y + 3.3, h.y + 3.5, 0, 1.6, K.L.wall); } }
function casino(K, h) {
  const { L } = K, y = h.y, F = frontOf(K, h, -128, 159), t = h.parts.find(p => p.up === 6), r = t.rings[0];
  if (F) { const n = Math.max(1, Math.round(F.l / 3.4)); for (let i = 0; i < n; i++) K.arch(F, (i + 0.5) * F.l / n, y, F.l / n - 1, 3.6, { stone: '#efe2c4', out: 0.2 }); sign(K, F, y + 13.4, Math.min(6, F.l - 0.5), 2); }
  let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] / (r.length / 2); z += r[i + 1] / (r.length / 2); }
  const T = y + 4 + 5 * 3.05; K.tint('#efe2c4'); K.prism(x, z, 2.5, 2.4, T, T + 3.6, 8, L.wall); for (let i = 0; i < 8; i++) { const S = K.side(x, z, 2.45, 8, i); K.arch(S, S.l / 2, T + 0.6, 0.95, 2.5, { frame: 0.15, out: 0.1, stone: '#fbf3df', lay: L.dark }); } K.tint('#efe2c4'); K.prism(x, z, 2.4, 2.9, T + 3.6, T + 3.9, 8, L.wall); K.tint('#4f7f86'); K.prism(x, z, 2.8, 1.8, T + 3.9, T + 5.5, 12, L.wall); K.prism(x, z, 1.8, 0.2, T + 5.5, T + 6.8, 12, L.wall); K.tint('#2b2620'); K.prism(x, z, 0.07, 0.03, T + 6.8, T + 9, 5, L.wall);
}
function post(K, h) {
  const { L } = K, y = h.y, F = frontOf(K, h, -206, -118) || frontOf(K, h, -200, -140);
  for (const p of h.parts) if (p.up === 4) { const r = p.rings[0]; let x = 0, z = 0, m = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] / (r.length / 2); z += r[i + 1] / (r.length / 2); } for (let i = 0; i < r.length; i += 2) m = Math.max(m, Math.hypot(r[i] - x, r[i + 1] - z)); const a = Math.atan2(r[0] - x, r[1] - z), T = y + 4 + 3 * 3.05; K.tint('#e8dcc2'); K.prism(x, z, m, m + 0.4, T + 0.9, T + 1.2, 4, L.stone, a); K.tint('#d8c8a8'); K.prism(x, z, m + 0.3, 0, T + 1.2, T + 3.6, 4, L.teja, a); }
  if (F) { sign(K, F, y + 4.1, Math.min(5.4, F.l - 0.4), 3); const n = Math.max(1, Math.round(F.l / 3)); for (let i = 0; i < n; i++) K.arch(F, (i + 0.5) * F.l / n, y, Math.min(2, F.l / n - 0.8), 3.4, { lay: i === (n >> 1) ? L.door1 : L.glassy }); }
}
function theatre(K, h) {
  const { L } = K, y = h.y, F = frontOf(K, h, -38, 276); if (!F) return;
  const c = F.l / 2, T = y + 4 + ((F.up || 3) - 1) * 3.05, n = 3, w = Math.min(F.l, 13), s = w / n;
  for (let i = 0; i < n; i++) K.arch(F, c - w / 2 + (i + 0.5) * s, y, s - 1, 3.8, { lay: L.door1, stone: '#f3ead2' });
  for (let i = 0; i <= n; i++) { K.tint('#f3ead2'); const x = c - w / 2 + i * s; K.box(F, x - 0.3, x + 0.3, y + 4.2, T, 0, 0.3, L.stone); }
  K.tint('#f3ead2'); for (let i = 0; i < 6; i++) K.box(F, c - w / 2 + i * w / 13, c + w / 2 - i * w / 13, T + 0.9 + i * 0.4, T + 1.3 + i * 0.4, -0.4, 0.3, L.stone);
  sign(K, F, T - 0.4, Math.min(8, w), 4, 0.35);
}
function bullring(K, h) {
  const { L } = K, y = h.y, x = -668.4, z = 12, R = 45.6, n = 48, H = 11, OCH = '#e6c997', a0 = TAU / 96;
  K.tint(OCH); K.prism(x, z, R, R, y - 2, y + H, n, L.wall, a0, 4); K.tint('#b5563c'); K.prism(x, z, R + 0.12, R + 0.12, y + 5.1, y + 5.7, n, L.wall, a0); K.prism(x, z, R, R + 0.5, y + H - 0.4, y + H, n, L.wall, a0); K.prism(x, z, R + 0.5, R + 0.5, y + H, y + H + 0.5, n, L.wall, a0); K.prism(x, z, R + 0.12, R + 0.12, y - 2, y + 0.9, n, L.wall, a0);
  for (let i = 0; i < n; i++) { const F = K.side(x, z, R, n, i, a0), c = F.l / 2; K.arch(F, c, y, 2.7, 4.2, { lay: i % 6 === 0 ? L.door1 : L.dark, stone: '#b5563c', frame: 0.3, out: 0.12 }); K.arch(F, c, y + 6.4, 1.9, 3, { stone: '#b5563c', frame: 0.25, out: 0.1 }); }
  // (the stands, down to the ring of sand; seen from inside and from the roofs)
  const rows = 11, r0 = 27.5, y1 = y + 1.6, B = K.B, P = (a, r, yy) => [x - K.ox + Math.sin(a) * r, yy, z - K.oz + Math.cos(a) * r], s = [L.stone, 1, 0, -1];
  for (let k = 0; k < rows; k++) for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, b = a0 + (i + 1) / n * TAU, m = (a + b) / 2, ra = r0 + (R - 1 - r0) * k / rows, rb = r0 + (R - 1 - r0) * (k + 1) / rows, ya = y1 + (H - 2.6) * k / rows, yb = y1 + (H - 2.6) * (k + 1) / rows; K.tint(i % 8 === 0 ? '#c9b894' : '#e4dac4'); B.quad(P(b, ra, ya), P(a, ra, ya), P(a, ra, yb), P(b, ra, yb), [-Math.sin(m), 0, -Math.cos(m)], [0, 0, 1, 0.3], s); B.quad(P(a, ra, yb), P(a, rb, yb), P(b, rb, yb), P(b, ra, yb), [0, 1, 0], [0, 0, 0.5, 1], s); }
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, b = a0 + (i + 1) / n * TAU, m = (a + b) / 2, N = [-Math.sin(m), 0, -Math.cos(m)], q = [L.wall, 1, 0, -1]; K.tint(OCH); B.quad(P(b, R - 1, y + H - 1), P(a, R - 1, y + H - 1), P(a, R - 1, y + H + 0.5), P(b, R - 1, y + H + 0.5), N, [0, 0, 1, 0.4], q); B.quad(P(a, R - 1, y + H + 0.5), P(a, R + 0.5, y + H + 0.5), P(b, R + 0.5, y + H + 0.5), P(b, R - 1, y + H + 0.5), [0, 1, 0], [0, 0, 0.4, 1], q); K.tint('#a33a2b'); B.quad(P(b, r0, y - 0.5), P(a, r0, y - 0.5), P(a, r0, y1), P(b, r0, y1), N, [0, 0, 1, 0.5], q); B.quad(P(b, r0 - 1.8, y - 0.5), P(a, r0 - 1.8, y - 0.5), P(a, r0 - 1.8, y + 1.5), P(b, r0 - 1.8, y + 1.5), N, [0, 0, 1, 0.5], q); }
  K.tint('#d9b877'); K.top(x, z, r0, y + 0.12, n, L.wall, a0);
  { const F = K.side(x, z, R, n, 11, a0); sign(K, { ...F, at: (u, v, w) => F.at(u, v, w + 0.3) }, y + 5, 5.4, 5); }
}
const MAKE = { '1486/1': cathedral, '1474/1': bullring, '1430/3': townHall, '1485/8': market, '1590/3': casino, '1319/5': post, '1699/6': theatre };
// Every monument: [the name, make(B, L, ox, oz), its middle and how far from it it reaches, m]
export function monuments(houses) {
  const out = [{ id: 'fadri', x: FADRI.x, y: FADRI.y, r: 8, make: (B, L, ox, oz) => fadri(new Kit(B, L, ox, oz), FADRI.y0) }];
  for (const [id, f] of Object.entries(MAKE)) {
    const h = houses.get(id); if (!h) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of h.parts) for (let i = 0, r = p.rings[0]; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
    out.push({ id, x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: Math.hypot(x1 - x0, y1 - y0) / 2, make: (B, L, ox, oz) => f(new Kit(B, L, ox, oz), h) });
  }
  return out;
}
