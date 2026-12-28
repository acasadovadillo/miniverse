// The monuments of the city, by hand over their real plans (src/city.js gives the outline of each; its number there, «cell/house»):
// the Fadrí, the co-cathedral, the town hall, the Central Market, the old Casino, the post office, the Teatro Principal and the
// bullring. They are drawn with the pictures and the material of the houses (three/city3d.js). Metres from CITY, y up.
import { BELL, BELL_WAYS, holeOf } from '../world/tower.js';

import { CHURCH, AXIS as AX, WINDOWS } from '../citygrand.js';
import { TURN } from '../world/city.js';
import { BRIDGE, DAM, deckY, archY } from '../world/gorge.js';
import { BULL, RUN, isStair, treadOf, stairAt, wayAt } from '../world/bullring.js';

const TAU = Math.PI * 2, LAST_ROW = BULL.R - 1 - RUN;
// What is drawn here of each house: 'all' (the houses' way draws nothing of it), or the numbers of its parts; look: how the rest looks (bare: with no balconies)
export const OWN = {
  '1185,1064/4': { parts: [0, 1, 2], look: { st: 'plain', tint: '#ecdfc4', shop: false } },
  '0,1/7': { all: true }, '-6,-10/6': { parts: BULL.parts, look: { st: 'old', tint: '#e2c79a', shop: false } },
  '-1,-1/8': { look: { st: 'old', tint: '#e9dcc0', shop: false } }, '-1,0/0': { look: { st: 'glass', tint: '#efe6d2', shop: true } },
  '-3,-1/1': { look: { st: 'modern', tint: '#efe2c4', shop: false } }, '0,-5/0': { look: { st: 'brick', tint: '#ffffff', shop: false } }, '-5,1/0': { look: { st: 'old', tint: '#ead9b8', shop: false } }, '0,2/10': { look: { st: 'brick', tint: '#ffffff', shop: false } }, '-5,1/1': { look: { st: 'today', tint: '#f1f2f1', shop: false, bare: true } },
};
export const FADRI = { x: 21.5, y: 19.5, r: 5, y0: 28, door: TAU * 3 / 8 - TURN };   // (its door, to the north-east)

// ---------- pieces ----------
// (w: the hall what is being drawn is the front of, city3d.js aL.w: it goes away while one may walk in; -1: always there)
export class Kit {
  constructor(B, L, ox = 0, oz = 0) { this.B = B; this.L = L; this.ox = ox; this.oz = oz; this.w = -1; }
  tint(c, k) { this.B.tint(c, k); return this; }
  // A frame on a wall from (ax, ay) to (bx, by), left to right as it is seen from outside: x along it, y up, z out of it
  wall(ax, ay, bx, by) { const l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uz = (by - ay) / l, n = [-uz, 0, ux]; return { l, n, left: [-ux, 0, -uz], right: [ux, 0, uz], at: (x, y, z) => [ax - this.ox + ux * x + n[0] * z, y, ay - this.oz + uz * x + n[2] * z] }; }
  quad(F, x0, x1, y0, y1, z, lay, k = 3, uv = null) { this.B.quad(F.at(x0, y0, z), F.at(x1, y0, z), F.at(x1, y1, z), F.at(x0, y1, z), F.n, uv || [x0 / k, y0 / k, x1 / k, y1 / k], [lay, 1, 0, this.w]); }
  box(F, x0, x1, y0, y1, z0, z1, lay, k = 3) {
    const B = this.B, s = [lay, 1, 0, this.w], w = (x1 - x0) / k, h = (y1 - y0) / k, d = (z1 - z0) / k;
    this.quad(F, x0, x1, y0, y1, z1, lay, k);
    B.quad(F.at(x0, y0, z0), F.at(x0, y0, z1), F.at(x0, y1, z1), F.at(x0, y1, z0), F.left, [0, 0, d, h], s); B.quad(F.at(x1, y0, z1), F.at(x1, y0, z0), F.at(x1, y1, z0), F.at(x1, y1, z1), F.right, [0, 0, d, h], s);
    B.quad(F.at(x0, y1, z1), F.at(x1, y1, z1), F.at(x1, y1, z0), F.at(x0, y1, z0), [0, 1, 0], [0, 0, w, d], s); B.quad(F.at(x0, y0, z0), F.at(x1, y0, z0), F.at(x1, y0, z1), F.at(x0, y0, z1), [0, -1, 0], [0, 0, w, d], s);
  }
  // An opening with its arch (round, or pointed), and its moulding standing out: xc its middle, w wide, h high to the top
  arch(F, xc, y0, w, h, { pointed = false, lay = this.L.glassy, z = 0.04, frame = 0.35, out = 0.25, tint = '#ffffff', stone = '#d8cbb0', gate = null, panel = true } = {}) {   // (gate: [the hall it is the door of, up to what height])
    const N = 10, r = w / 2, rise = pointed ? r * 1.6 : r, sp = y0 + h - rise, P = [], Q = [], B = this.B;
    const pt = (t, g) => { const R = r + g, H = rise + g; if (!pointed) return [Math.cos(Math.PI * (1 - t)) * R, Math.sin(Math.PI * (1 - t)) * H]; const s = t < 0.5 ? t * 2 : (1 - t) * 2; return [(t < 0.5 ? -1 : 1) * R * (1 - s * s * 0.35 - s * 0.65), H * Math.sin(s * Math.PI / 2)]; };
    for (let i = 0; i <= N; i++) { P.push(pt(i / N, 0)); Q.push(pt(i / N, frame)); }
    this.tint(tint); const s = [lay, 1, 0, this.w], k = B.p.length / 3, c = F.at(xc, sp, z);
    if (panel) { B.v(...c, F.n, 0.5, (sp - y0) / h, s); for (const [x, y] of P) B.v(...F.at(xc + x, sp + y, z), F.n, 0.5 + x / w, (sp + y - y0) / h, s); for (let i = 0; i < N; i++) B.i.push(k, k + i + 2, k + i + 1);
      const g = gate ? Math.min(sp, gate[1]) : sp;
      if (gate) this.w = gate[0]; if (g > y0) this.quad(F, xc - r, xc + r, y0, g, z, lay, 1, [0, 0, 1, (g - y0) / h]); this.w = -1; if (sp > g) this.quad(F, xc - r, xc + r, g, sp, z, lay, 1, [0, (g - y0) / h, 1, (sp - y0) / h]); }
    if (!frame) return;
    this.tint(stone); const st = [this.L.stone, 1, 0, this.w];
    for (let i = 0; i < N; i++) { const a = P[i], b = P[i + 1], c1 = Q[i], d = Q[i + 1]; B.quad(F.at(xc + a[0], sp + a[1], out), F.at(xc + b[0], sp + b[1], out), F.at(xc + d[0], sp + d[1], out), F.at(xc + c1[0], sp + c1[1], out), F.n, [0, 0, 0.2, 0.15], st); B.quad(F.at(xc + b[0], sp + b[1], out), F.at(xc + a[0], sp + a[1], out), F.at(xc + a[0], sp + a[1], 0), F.at(xc + b[0], sp + b[1], 0), [0, -1, 0], [0, 0, 0.2, 0.1], st); B.quad(F.at(xc + c1[0], sp + c1[1], out), F.at(xc + d[0], sp + d[1], out), F.at(xc + d[0], sp + d[1], 0), F.at(xc + c1[0], sp + c1[1], 0), [0, 1, 0], [0, 0, 0.2, 0.1], st); }
    for (const s1 of [-1, 1]) this.box(F, xc + (s1 < 0 ? -r - frame : r), xc + (s1 < 0 ? -r : r + frame), y0, sp, 0, out, this.L.stone);
  }
  // Any four corners [x, y] on a wall
  four(F, P, z, lay, k = 3) { const B = this.B, b = B.p.length / 3, s = [lay, 1, 0, this.w]; for (const [x, y] of P) B.v(...F.at(x, y, z), F.n, x / k, y / k, s); B.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  // The outline of the top of an opening h ({ c its middle, w, y its foot, h its height, pointed, flat }), from left to right
  curve(h, N = 8) {
    const r = h.w / 2, rise = h.flat ? 0 : h.pointed ? Math.min(h.h * 0.8, r * 1.6) : r, sp = h.y + h.h - rise, P = [];
    if (h.flat) return { sp, P: [[h.c - r, sp], [h.c + r, sp]] };
    for (let i = 0; i <= N; i++) { const t = i / N, s = t < 0.5 ? t * 2 : (1 - t) * 2; P.push(h.pointed ? [h.c + (t < 0.5 ? -1 : 1) * r * (1 - s * s * 0.35 - s * 0.65), sp + rise * Math.sin(s * Math.PI / 2)] : [h.c - Math.cos(Math.PI * t) * r, sp + Math.sin(Math.PI * t) * r]); }
    return { sp, P };
  }
  // A wall from x0 to x1 and y0 to y1 with openings in it, from left to right
  pierced(F, x0, x1, y0, y1, holes, lay, z = 0, k = 3) {
    let x = x0;
    for (const h of holes) {
      const a = h.c - h.w / 2, b = h.c + h.w / 2, { P } = this.curve(h);
      if (a > x + 1e-3) this.quad(F, x, a, y0, y1, z, lay, k);
      if (h.y > y0 + 1e-3) this.quad(F, a, b, y0, h.y, z, lay, k);
      for (let i = 0; i + 1 < P.length; i++) if (P[i][1] < y1 || P[i + 1][1] < y1) this.four(F, [P[i], P[i + 1], [P[i + 1][0], y1], [P[i][0], y1]], z, lay, k);
      x = b;
    }
    if (x1 > x + 1e-3) this.quad(F, x, x1, y0, y1, z, lay, k);
  }
  // The inside of an opening, as thick as from z0 to z1 (and its sill)
  soffit(F, h, z0, z1, lay, sill = false, k = 3) {
    const B = this.B, s = [lay, 1, 0, this.w], { sp, P } = this.curve(h), a = h.c - h.w / 2, b = h.c + h.w / 2, d = Math.abs(z1 - z0) / k;
    B.quad(F.at(a, h.y, z1), F.at(a, h.y, z0), F.at(a, sp, z0), F.at(a, sp, z1), F.right, [0, h.y / k, d, sp / k], s); B.quad(F.at(b, h.y, z0), F.at(b, h.y, z1), F.at(b, sp, z1), F.at(b, sp, z0), F.left, [0, h.y / k, d, sp / k], s);
    for (let i = 0; i + 1 < P.length; i++) { const [p, q] = [P[i], P[i + 1]], l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, c = (q[1] - p[1]) / l, e = -(q[0] - p[0]) / l; B.quad(F.at(...p, z1), F.at(...p, z0), F.at(...q, z0), F.at(...q, z1), [F.right[0] * c, e, F.right[2] * c], [0, i * 0.1, d, i * 0.1 + 0.1], s); }
    if (sill) B.quad(F.at(a, h.y, z1), F.at(b, h.y, z1), F.at(b, h.y, z0), F.at(a, h.y, z0), [0, 1, 0], [0, 0, h.w / k, d], s);
  }
  // A floor or a ceiling that goes round (x, z), from r0 to r1, less what cut(angle) says
  ring(x, z, r0, r1, y, up, lay, { n = 32, cut = null, k = 3, a0 = 0 } = {}) {
    const B = this.B, s = [lay, 1, 0, this.w], P = (a, r) => [x - this.ox + Math.sin(a) * r, y, z - this.oz + Math.cos(a) * r];
    for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, b = a0 + (i + 1) / n * TAU; if (cut?.((a + b) / 2)) continue; const Q = up ? [[a, r1], [b, r1], [b, r0], [a, r0]] : [[b, r1], [a, r1], [a, r0], [b, r0]], q = B.p.length / 3; for (const [e, r] of Q) B.v(...P(e, r), [0, up ? 1 : -1, 0], Math.sin(e) * r / k, Math.cos(e) * r / k, s); B.i.push(q, q + 1, q + 2, q, q + 2, q + 3); }
  }
  // A round wall seen from inside (or from outside), from the height from(angle) to y1
  round(x, z, r, y0, y1, out, lay, { n = 40, from = null, k = 3 } = {}) {
    const B = this.B, s = [lay, 1, 0, this.w], P = (a, y) => [x - this.ox + Math.sin(a) * r, y, z - this.oz + Math.cos(a) * r];
    for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, m = (a + b) / 2, spans = from ? from(m) : [[y0, y1]], [e, f, o] = out ? [a, b, 1] : [b, a, -1]; for (const [p, q] of spans) B.quad(P(e, p), P(f, p), P(f, q), P(e, q), [Math.sin(m) * o, 0, Math.cos(m) * o], [e * r / k, p / k, f * r / k, q / k], s); }
  }
  disc(F, xc, yc, r, z, lay, N = 20) { const B = this.B, k = B.p.length / 3, s = [lay, 1, 0, this.w]; B.v(...F.at(xc, yc, z), F.n, 0.5, 0.5, s); for (let i = 0; i <= N; i++) { const a = i / N * TAU; B.v(...F.at(xc + Math.cos(a) * r, yc + Math.sin(a) * r, z), F.n, 0.5 + Math.cos(a) / 2, 0.5 + Math.sin(a) / 2, s); } for (let i = 0; i < N; i++) B.i.push(k, k + i + 1, k + i + 2); }
  // A tower of n sides from a radius to another (r1 0: a spire)
  prism(x, z, r0, r1, y0, y1, n, lay, a0 = 0, k = 3) {
    const slope = (r0 - r1) / Math.max(0.01, y1 - y0);
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU, b = a0 + (i + 1) / n * TAU, m = (a + b) / 2, P = (q, r, y) => [x - this.ox + Math.sin(q) * r, y, z - this.oz + Math.cos(q) * r], w = 2 * Math.sin(Math.PI / n), N = Math.hypot(1, slope);
      this.B.quad(P(a, r0, y0), P(b, r0, y0), P(b, r1, y1), P(a, r1, y1), [Math.sin(m) / N, slope / N, Math.cos(m) / N], [i * w * r0 / k, 0, (i + 1) * w * r0 / k, (y1 - y0) / k], [lay, 1, 0, this.w]);
    }
  }
  top(x, z, r, y, n, lay, a0 = 0) { const B = this.B, k = B.p.length / 3, s = [lay, 1, 0, this.w]; B.v(x - this.ox, y, z - this.oz, [0, 1, 0], 0, 0, s); for (let i = 0; i <= n; i++) { const a = a0 + i / n * TAU; B.v(x - this.ox + Math.sin(a) * r, y, z - this.oz + Math.cos(a) * r, [0, 1, 0], Math.sin(a) * r / 3, Math.cos(a) * r / 3, s); } for (let i = 0; i < n; i++) B.i.push(k, k + i + 1, k + i + 2); }
  // The side s of a tower of n: a frame on it
  side(x, z, r, n, i, a0 = 0) { const a = a0 + i / n * TAU, b = a0 + (i + 1) / n * TAU; return this.wall(x + Math.sin(a) * r, z + Math.cos(a) * r, x + Math.sin(b) * r, z + Math.cos(b) * r); }
}
// A frame turned about (x, z): u along the axis, v to its right (seen from above, east and south when it is not turned)
const axis = (x, z, ux, uz) => (u, v) => [x + ux * u - uz * v, z + uz * u + ux * v];

// The bell tower, as the Fadrí of Castelló: x, z its middle; y, its foot; door, the angle its door looks to; foot, how far down its base
// goes. Its measures, world/tower.js BELL
export function bellTower(K, x, z, y, door, foot = 1.5) {
  const { L } = K, T = BELL, r = T.R, a0 = door - TAU / 16, ST = '#e2d3b2', SO = '#cdbd9a', DOOR = l => ({ c: l / 2, w: 1.3, y, h: 2.6 }), hexa = door - T.door + T.topDoor - TAU / 12;
  // (its foot and its body, side by side; the first has the door, and the arches of the bells are open)
  for (let i = 0; i < 8; i++) {
    const P = K.side(x, z, r + 0.3, 8, i, a0), F = K.side(x, z, r, 8, i, a0), m = F.l / 2, bell = { c: m, w: 1.9, y: y + 31, h: 6.6 }, d = i ? [] : [DOOR(F.l)];
    K.tint(ST);
    if (i) K.quad(P, 0, P.l, y - foot, y + 1.2, 0, L.stone, 2.6); else { K.quad(P, 0, P.l, y - foot, y, 0, L.stone, 2.6); K.quad(P, 0, P.l / 2 - 0.65, y, y + 1.2, 0, L.stone, 2.6); K.quad(P, P.l / 2 + 0.65, P.l, y, y + 1.2, 0, L.stone, 2.6); }
    K.pierced(F, 0, F.l, i ? y + 1 : y, y + 30, d, L.stone, 0, 2.6); K.pierced(F, 0, F.l, y + 30, y + 41, [bell], L.stone, 0, 2.6);
    K.soffit(F, bell, 0, -0.65, L.stone, true); K.arch(F, m, y + 31, 1.9, 6.6, { stone: SO, panel: false });
    if (!i) { K.tint(ST); K.soffit(F, d[0], 0.3, -2.45, L.stone); K.arch(F, m, y, 1.3, 2.6, { stone: SO, panel: false, frame: 0.3, out: 0.34 }); }
    if (i % 2 === 0) for (const h of [12.5, 22.5]) { K.tint('#2b2620'); K.quad(F, m - 0.4, m + 0.4, y + h, y + h + 1.6, 0.03, L.dark); }
    // (a bell in every other arch, from its beam)
    if (i % 2 === 1) { const c = F.at(m, 0, -0.35); K.tint('#5a4230'); K.box(F, m - 0.95, m + 0.95, y + 34.7, y + 34.95, -0.45, -0.25, L.wall); K.tint('#8a6d3a'); for (const [r0, r1, h0, h1] of [[0.62, 0.42, 33.3, 33.7], [0.42, 0.34, 33.7, 34.4], [0.34, 0.08, 34.4, 34.7]]) K.prism(c[0] + K.ox, c[2] + K.oz, r0, r1, y + h0, y + h1, 12, L.wall); }
    // (the parapet of the terrace, with a ball at each corner)
    const G = K.side(x, z, r + 0.45, 8, i, a0); K.tint(ST); K.box(G, 0, G.l, y + 40.8, y + 41.9, -0.3, 0, L.stone); const p = G.at(0, 0, -0.15); K.prism(p[0] + K.ox, p[2] + K.oz, 0.3, 0.22, y + 41.9, y + 43, 6, L.stone); K.prism(p[0] + K.ox, p[2] + K.oz, 0.3, 0, y + 43, y + 43.6, 6, L.stone);
  }
  K.tint(ST); K.ring(x, z, r - 0.1, r + 0.35, y + 1.2, true, L.stone, { n: 8, a0 });
  for (const [h, d] of [[9, 0.3], [19, 0.3], [29.4, 0.45], [40.4, 0.7]]) { K.prism(x, z, r, r + d, y + h - 0.3, y + h, 8, L.stone, a0); K.prism(x, z, r + d, r + d, y + h, y + h + 0.45, 8, L.stone, a0); K.ring(x, z, h > 40 ? T.shaft : r - 0.1, r + d, y + h + 0.45, true, L.stone, { n: 40, a0 }); }
  // (the little temple on top, where the stairs come out, with its blue and white tiles, and the weathervane)
  const R6 = 2.9, top = l => ({ c: l / 2, w: 1, y: y + T.H, h: 2.4 });
  for (let i = 0; i < 6; i++) {
    const S = K.side(x, z, R6, 6, i, hexa), I = K.wall(...[1, 0].flatMap(e => { const a = hexa + (i + e) / 6 * TAU; return [x + Math.sin(a) * (R6 - 0.25), z + Math.cos(a) * (R6 - 0.25)]; }));
    K.tint(ST); K.pierced(S, 0, S.l, y + 41 - 0.2, y + 48.4, i ? [] : [top(S.l)], L.stone, 0, 2.6); K.tint('#efe6d2'); K.pierced(I, 0, I.l, y + T.H, y + 46, i ? [] : [top(I.l)], L.wall);
    if (i) K.arch(S, S.l / 2, y + 42.3, 1.1, 4.2, { lay: L.dark, frame: 0.18, out: 0.12, stone: SO }); else { K.tint(ST); K.soffit(S, top(S.l), 0, -0.22, L.stone); K.arch(S, S.l / 2, y + T.H, 1, 2.4, { panel: false, frame: 0.18, out: 0.12, stone: SO }); }
  }
  K.tint(ST); K.prism(x, z, R6, 3.3, y + 48.4, y + 48.8, 6, L.stone, hexa); K.top(x, z, 3.3, y + 48.8, 6, L.stone, hexa); K.tint('#f3ecdc'); K.ring(x, z, 0, R6, y + 46, false, L.wall, { n: 12 });
  K.tint('#3f6f8c'); K.prism(x, z, 3, 1.7, y + 48.8, y + 51.2, 12, L.wall); K.prism(x, z, 1.7, 0.35, y + 51.2, y + 53.4, 12, L.wall); K.tint('#2b2620'); K.prism(x, z, 0.09, 0.05, y + 53.2, y + 58, 5, L.wall);
  { const F = K.wall(x - 0.9, z, x + 0.9, z), G = K.wall(x + 0.9, z, x - 0.9, z); for (const f of [F, G]) K.quad(f, 0.1, 1.7, y + 55.6, y + 55.75, 0.03, L.wall); K.quad(F, 0.95, 1.7, y + 56.1, y + 56.7, 0.02, L.wall); K.quad(G, 0.1, 0.85, y + 56.1, y + 56.7, 0.02, L.wall); }
}
// What is inside it: the shaft with its stairs, open to the way in, to the bells and to the terrace, and the chamber of the bells
export function bellTowerIn(K, x, z, y, door) {
  const { L } = K, T = BELL, yaw = door - T.door, a0 = door - TAU / 16, ST = '#ddd0b4', IN = '#e9dfca', B = K.B, ends = [2.95, 2.5, 2.7], top = y + T.H, s = [L.stone, 1, 0, -1];
  // (the shaft: round but at its openings, each in a flat piece of wall)
  const spans = (y0, y1) => m => { const S = []; let from = y0; BELL_WAYS.forEach(([c, h, z0], i) => { const d = Math.abs(((m - yaw - c) % TAU + TAU * 2.5) % TAU - Math.PI), lo = z0 > 0 ? y + z0 : y; if (d > h + 0.13) return; if (lo > from) S.push([from, Math.min(lo, y1)]); from = Math.max(from, lo + ends[i]); }); if (from < y1) S.push([from, y1]); return S; };
  K.tint(IN); K.round(x, z, T.inner, y, top, false, L.stone, { from: spans(y, top), n: 48 });
  K.tint(ST); K.round(x, z, T.shaft, y + T.bells, y + 39.9, true, L.stone, { from: spans(y + T.bells, y + 39.9), n: 48 });
  BELL_WAYS.forEach(([c, h, z0], i) => {
    if (i === 2) return;
    const a = yaw + c, e = h + 0.17, P = (r, q) => [x + Math.sin(a + q) * r, z + Math.cos(a + q) * r], lo = z0 > 0 ? y + z0 : y, I = K.wall(...P(T.inner, e), ...P(T.inner, -e)), hole = l => (i ? { c: l / 2, w: 0.95, y: lo, h: 2.15 } : { c: l / 2, w: 1.3, y: lo, h: 2.6 });
    K.tint(IN); K.pierced(I, 0, I.l, lo, lo + ends[i], [hole(I.l)], L.stone);
    if (i) { const O = K.wall(...P(T.shaft, -e), ...P(T.shaft, e)); K.tint(ST); K.pierced(O, 0, O.l, lo, lo + ends[i], [hole(O.l)], L.stone); K.soffit(O, hole(O.l), 0, -0.26, L.stone); }
  });
  { const a = door, F = K.side(x, z, T.R, 8, 0, a0), m = F.l / 2; void a; K.tint('#c9bda4'); B.quad(F.at(m - 0.65, y + 0.02, 0.35), F.at(m + 0.65, y + 0.02, 0.35), F.at(m + 0.65, y + 0.02, -2.6), F.at(m - 0.65, y + 0.02, -2.6), [0, 1, 0], [0, 0, 0.45, 1], [L.slab, 1, 0, -1]); K.ring(x, z, 0, T.inner + 0.1, y + 0.01, true, L.slab); }
  // (the pillar and the steps)
  K.tint(IN); K.round(x, z, T.r0, y, y + T.H + 1, true, L.stone, { n: 12 });
  const da = TAU / T.stepsPerTurn, n = Math.round(T.H / T.pitch * T.stepsPerTurn), ri = T.inner + 0.02, Q = (a, r, h) => [x - K.ox + Math.sin(a) * r, h, z - K.oz + Math.cos(a) * r];
  for (let k = 0; k < n; k++) {
    const a = yaw + k * da, b = a + da, h = Math.min(top, y + (k + 0.75) / T.stepsPerTurn * T.pitch), h0 = h - T.pitch / T.stepsPerTurn, m = (a + b) / 2;
    K.tint(k % 2 ? '#d8ccb2' : '#cfc2a6');
    B.quad(Q(a, ri, h), Q(b, ri, h), Q(b, T.r0, h), Q(a, T.r0, h), [0, 1, 0], [0, 0, 0.3, 0.7], s); B.quad(Q(a, T.r0, h0), Q(a, ri, h0), Q(a, ri, h), Q(a, T.r0, h), [-Math.cos(a), 0, Math.sin(a)], [0, 0, 0.7, 0.08], s);
    K.tint('#c4b799'); B.quad(Q(b, ri, h - 0.12), Q(a, ri, h0 - 0.12), Q(a, T.r0, h0 - 0.12), Q(b, T.r0, h - 0.12), [-Math.cos(m) * 0.2, -0.98, Math.sin(m) * 0.2], [0, 0, 0.3, 0.7], s);
  }
  // (the terrace round where they come out)
  const [p, q] = holeOf(T.H, T), cut = a => { const e = ((a - yaw - p) % TAU + TAU) % TAU; return e < q - p; };
  K.tint('#d9cdb2'); K.ring(x, z, T.r0 - 0.02, T.shaft + 0.05, top, true, L.stone, { n: 48, cut }); K.ring(x, z, T.r0 - 0.02, T.inner + 0.05, top - 0.25, false, L.stone, { n: 48, cut });
  // (the chamber of the bells)
  K.tint('#cdbfa2'); K.ring(x, z, T.shaft - 0.1, T.R - 0.4, y + T.bells, true, L.slab, { n: 40 }); K.tint(IN); K.ring(x, z, T.shaft - 0.1, T.R - 0.4, y + 39.9, false, L.wall, { n: 40 });
  for (let i = 0; i < 8; i++) { const P = e => { const a = a0 + (i + e) / 8 * TAU; return [x + Math.sin(a) * (T.R - 0.7), z + Math.cos(a) * (T.R - 0.7)]; }, F = K.wall(...P(1), ...P(0)); K.tint(ST); K.pierced(F, 0, F.l, y + T.bells, y + 39.9, [{ c: F.l / 2, w: 1.9, y: y + 31, h: 6.6 }], L.stone); }
}
function cathedral(K, h) {
  const O = h.shops?.[0], w = O?.n ?? -1, inU = p => { const x = p[0] - AX[0], z = p[1] - AX[1], u = x * AX[2] + z * AX[3], v = z * AX[2] - x * AX[3]; return u > -CHURCH.front - 3 && u < 21 && Math.abs(v) < (u > 12 ? 6.5 : 11.4); };   // (w: its nave, citygrand.js; what crosses it is not there while one may walk in)
  const { L } = K, y = h.y, ST = '#e6dabd', ROOF = '#e0d2ba', A = axis(...AX), W = (u0, v0, u1, v1) => K.wall(...A(u0, v0), ...A(u1, v1)), B = K.B;
  // its outline, one floor high: the chapels and the sacristy, as they are
  for (const p of h.parts) {
    const T = p.up === 1 ? 8.2 : p.up === 2 ? 0 : 4 + (p.up - 1) * 2.6;
    if (!T) continue;
    for (const r of p.rings) for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n, F = K.wall(r[j], r[j + 1], r[i], r[i + 1]); if (F.l < 0.05) continue; if (inU([(r[i] + r[j]) / 2, (r[i + 1] + r[j + 1]) / 2])) K.w = w; K.tint(ST); K.quad(F, 0, F.l, y - 1.6, y + T, 0, L.stone); K.quad(F, 0, F.l, y + T, y + T + 0.5, 0.12, L.stone); if (F.l > 3.4 && T > 7) for (let k = 0, m = Math.floor(F.l / 4.4) || 1; k < m; k++) K.arch(F, (k + 0.5) * F.l / m, y + 3.2, 0.95, 3.6, { pointed: true, frame: 0.2, out: 0.1 }); K.w = -1; }
    K.tint(p.up === 1 ? '#cdb79a' : ROOF); K.B.flat(p.rings, y + T + 0.02, K.ox, K.oz, p.up === 1 ? L.tile : L.teja, 0, p.up === 1 ? w : 0);
  }
  // a gabled roof over a body: u0..u1 long, w to each side, from the eaves e to the ridge
  const hall = w, body = (u0, u1, w, e, rise, across = false) => {
    const Q = (u, v) => (across ? A(v, u) : A(u, v)), at = (u, v, yy) => { const p = Q(u, v); return [p[0] - K.ox, yy, p[1] - K.oz]; }, wall = (a, b) => K.wall(...a, ...b), s = across ? -1 : 1;
    const S = [s > 0 ? wall(Q(u0, w), Q(u1, w)) : wall(Q(u1, w), Q(u0, w)), s > 0 ? wall(Q(u1, -w), Q(u0, -w)) : wall(Q(u0, -w), Q(u1, -w))];
    // (the walls up to the aisles' roofs, which are open to them inside; those of the crossing, all of them)
    const low = across ? 11.6 : 1e9, mid = across ? 6.4 : 0;
    for (const F of S) { const c = F.l / 2, cut = (a, b, y0, y1, t) => { if (b - a < 0.01) return; K.w = t ? hall : -1; K.quad(F, a, b, y0, y1, 0, L.stone); K.w = -1; }, a0 = Math.max(0, c - low), a1 = Math.min(F.l, c + low); K.tint(ST); cut(0, a0, y, y + e, false); cut(a1, F.l, y, y + e, false); cut(a0, a1, y, y + 11.5, true); cut(a0, c - mid, y + 11.5, y + e, false); cut(c + mid, a1, y + 11.5, y + e, false); if (mid) cut(c - mid, c + mid, y + 11.5, y + e, true); K.box(F, 0, F.l, y + e - 0.35, y + e, 0, 0.3, L.stone); const n = Math.max(1, Math.round(F.l / 6)); for (let i = 0; i < n; i++) { const x = (i + 0.5) * F.l / n; if (across && Math.abs(x - c) < 7) K.w = hall; K.arch(F, x, y + e - 6.2, 1.5, 4.8, { pointed: true, frame: 0.25, out: 0.12 }); K.w = -1; } for (let i = 0; i <= n; i++) { K.tint(ST); const x = i * F.l / n; if (across && Math.abs(x - c) < 7) continue; K.w = !across || Math.abs(x - c) < low ? hall : -1; K.box(F, x - 0.4, x + 0.4, y, y + 11.5, 0, 1, L.stone); K.w = -1; K.box(F, x - 0.4, x + 0.4, y + 11.5, y + e - 1.2, 0, 1, L.stone); K.box(F, x - 0.25, x + 0.25, y + e - 1.2, y + e + 1.4, 0.3, 0.8, L.stone); } }
    const N1 = (a, b) => { const l = Math.hypot(rise, w); return [a[0] * rise / l, w / l, a[2] * rise / l, b]; };
    K.tint(ROOF);
    for (const [F, v] of [[S[0], w], [S[1], -w]]) { const l = F.l, a = F.at(-0.3, y + e, 0.4), b = F.at(l + 0.3, y + e, 0.4), c = F.at(l + 0.3, y + e + rise, -w), d = F.at(-0.3, y + e + rise, -w); B.quad(a, b, c, d, N1(F.n).slice(0, 3), [0, 0, l / 3, Math.hypot(w, rise) / 3], [L.teja, 1, 0, -1]); }
    for (const u of [u0, u1]) { K.tint(ST); const p = at(u, -w, y + e), q = at(u, w, y + e), t = at(u, 0, y + e + rise), m = Q(u, 0), o = Q((u0 + u1) / 2, 0), nx = m[0] - o[0], nz = m[1] - o[1], nl = Math.hypot(nx, nz), n = [nx / nl, 0, nz / nl], k = B.p.length / 3, lay = [L.stone, 1, 0, across ? -1 : hall], f = [at(u, -w, y), at(u, w, y), q, t, p]; for (const [i, c] of f.entries()) B.v(...c, n, [0, w * 2 / 3, w * 2 / 3, w / 3, 0][i], (c[1] - y) / 3, lay); const flip = (u === u0) !== across; for (const [i, j, g] of [[0, 1, 2], [0, 2, 3], [0, 3, 4]]) flip ? B.i.push(k + i, k + j, k + g) : B.i.push(k + i, k + g, k + j); }
  };
  body(-34, 16, 6.4, 17, 3.4); body(-14.5, 14.5, 5.6, 17, 3, true);
  // the aisles
  for (const s of [-1, 1]) { const F = s > 0 ? W(-34, 11.6, 14, 11.6) : W(14, -11.6, -34, -11.6); K.tint(ST); K.quad(F, 0, F.l, y, y + 10.4, 0, L.stone); K.tint(ROOF); const n = F.n; B.quad(F.at(0, y + 10.4, 0.3), F.at(F.l, y + 10.4, 0.3), F.at(F.l, y + 12.2, -5.2), F.at(0, y + 12.2, -5.2), [n[0] * 0.3, 0.95, n[2] * 0.3], [0, 0, F.l / 3, 1.8], [L.teja, 1, 0, -1]); }
  // the apse and the lantern over the crossing
  { const [x, z] = A(16.5, 0); K.tint(ST); for (let i = 0; i < 10; i++) { const F = K.side(x, z, 6.6, 10, i), p = F.at(F.l / 2, 0, 0); if (inU([p[0] + K.ox, p[2] + K.oz])) K.w = w; K.quad(F, 0, F.l, y, y + 15.4, 0, L.stone); K.w = -1; } K.tint(ROOF); K.prism(x, z, 7, 0, y + 15.4, y + 18.6, 10, L.teja); for (let i = 0; i < 10; i++) { const F = K.side(x, z, 6.6, 10, i); K.arch(F, F.l / 2, y + 8.6, 1.2, 5, { pointed: true, frame: 0.2, out: 0.12 }); } }
  { const [x, z] = A(0, 0); K.tint(ST); K.prism(x, z, 5.4, 5.4, y + 16.5, y + 25.4, 8, L.stone, TAU / 16); K.prism(x, z, 5.4, 5.8, y + 25.4, y + 25.8, 8, L.stone, TAU / 16); for (let i = 0; i < 8; i++) { const F = K.side(x, z, 5.4, 8, i, TAU / 16); K.arch(F, F.l / 2, y + 20.3, 1.5, 4.4, { pointed: true, frame: 0.25, out: 0.12 }); const p = F.at(0, 0, 0.1); K.tint(ST); K.prism(p[0] + K.ox, p[2] + K.oz, 0.4, 0.35, y + 19, y + 26.4, 6, L.stone); K.prism(p[0] + K.ox, p[2] + K.oz, 0.42, 0, y + 26.4, y + 28.2, 6, L.stone); } K.tint(ROOF); K.prism(x, z, 5.8, 0.5, y + 25.8, y + 30.6, 8, L.teja, TAU / 16); K.tint(ST); K.prism(x, z, 0.6, 0.5, y + 30.4, y + 32.4, 6, L.stone); K.prism(x, z, 0.6, 0, y + 32.4, y + 34, 6, L.stone); }
  // the front on the Plaza Mayor: three doors, the rose window, the gable and its pinnacles
  { const F = W(-35.6, -12.4, -35.6, 12.4), c = F.l / 2; K.tint(ST); holed(K, F, y - 1.6, y + 11, -1.6, 0, O && [c - 1.4, c + 1.4, O.f + O.hole[2]], w, O?.f); K.box(F, c - 6.8, c + 6.8, y + 11, y + 17.4, -1.6, 0, L.stone);
    for (let i = 0; i < 7; i++) K.box(F, c - 6.8 + i * 0.97, c + 6.8 - i * 0.97, y + 17.4 + i * 0.62, y + 18.02 + i * 0.62, -1.3, 0, L.stone);
    K.arch(F, c, y, 3.6, 8, { pointed: true, lay: L.door1, frame: 0.5, out: 0.7, ...door(h, true) }); K.arch(F, c, y - 0.1, 5, 9.2, { pointed: true, lay: L.none, frame: 0.45, out: 0.4 });
    for (const x of [c - 8.9, c + 8.9]) { K.arch(F, x, y, 2.3, 5.4, { pointed: true, lay: L.door1, frame: 0.45, out: 0.5 }); K.tint('#ffffff'); K.disc(F, x, y + 8, 0.95, 0.05, L.rose); }
    K.tint('#ffffff'); K.disc(F, c, y + 13.4, 2.6, 0.06, L.rose, 28);
    for (const [x, t] of [[0.2, 15], [c - 6.8, 21], [c + 6.8, 21], [F.l - 0.2, 15]]) { K.tint(ST); K.box(F, x - 0.8, x + 0.8, y - 1.6, y + t - 4, 0, 0.9, L.stone); const p = F.at(x, 0, 0.1); K.prism(p[0] + K.ox, p[2] + K.oz, 0.85, 0.75, y + t - 4, y + t, 8, L.stone); K.prism(p[0] + K.ox, p[2] + K.oz, 0.95, 0, y + t, y + t + 3.4, 8, L.stone); }
    K.box(F, 0, F.l, y + 10.6, y + 11, 0, 0.35, L.stone); }
}
// The parish church of Madrigal de la Vera, of rough granite: its front to the street under its gable, with its rose window and a round
// arch, and its square tower behind it at the right, low and with two openings for the bells to each side. In metres along its front from
// its left (s) and in (q)
function parish(K, h) {
  const { L, B } = K, y = h.y, O = h.shops?.[0], w = O?.n ?? -1, f = O?.f ?? y, C = h.parts[2].rings[0], ST = '#f1efeb', CUT = '#c4bba9', S = [L.masonry, 1, 0, -1];
  const l = [], r = C.length; for (let i = 0; i < r; i += 2) l.push([C[i], C[i + 1]]);
  l.sort((a, b) => a[1] - b[1]); const [p0, p1] = l.slice(0, 2).sort((a, b) => b[0] - a[0]), len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), ux = (p1[0] - p0[0]) / len, uy = (p1[1] - p0[1]) / len, vx = uy < 0 ? -uy : uy, vy = -ux;
  const at = (s, q) => [p0[0] + ux * s + vx * q, p0[1] + uy * s + vy * q], W = (s0, q0, s1, q1) => K.wall(...at(s0, q0), ...at(s1, q1)), v3 = (s, q, yy) => { const p = at(s, q); return [p[0] - K.ox, y + yy, p[1] - K.oz]; };
  // a slope of a roof: its eaves from left to right as it is seen, and its ridge
  const slope = (a, b, c, d) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]], m = Math.hypot(...n); K.tint('#ffffff'); B.quad(a, b, c, d, n.map(k => k / m), [0, 0, Math.hypot(...u) / 3, Math.hypot(...t) / 3], [L.teja, 1, 0, -1]); };
  const E = 5.7, A = 8.9, G = 9.6, M = G / 2, T = 5.2, N = 12.08, R = 9.3, D = 20.35, e = 0.35;   // (eaves, ridge; the front's width and its middle; where the nave begins, its width, its ridge and its end)
  // the front, with its door: what fills the arch goes away while one may walk in
  const F = W(0, 0, G, 0), base = -1.6, d0 = O ? (O.hole[0] + O.hole[1]) / 2 + O.own.s0 : M, dw = 2, dh = 2.5;
  K.tint(ST); K.pierced(F, 0, G, y + base, y + E, [{ c: d0, w: dw, y: f, h: dh, flat: true }], L.masonry); K.four(F, [[0, y + E], [G, y + E], [M, y + A], [M, y + A]], 0, L.masonry);
  K.arch(F, d0, f, dw, dh + 1, { lay: L.door1, tint: '#8a6a4c', stone: CUT, frame: 0.5, out: 0.1, gate: O ? [w, f + dh] : null });
  K.tint(CUT); K.box(F, d0 - 2.1, d0 + 2.1, f + 4.05, f + 4.2, 0, 0.12, L.stone);
  K.disc(F, M, y + 6.2, 1.2, 0.05, L.stone, 24); K.tint('#4a4640'); K.disc(F, M, y + 6.2, 0.95, 0.08, L.rose, 24);
  K.tint(CUT); K.box(F, M - 0.4, M + 0.4, y + A - 0.1, y + A + 0.9, -0.75, 0.05, L.stone); { const p = at(M, 0.35); K.prism(...p, 0.62, 0, y + A + 0.9, y + A + 1.25, 4, L.teja, Math.atan2(vx, vy) + TAU / 8); }
  // the sides and the back, on their real plan
  const wall = (a, b, c, d, top, z0 = base) => { const X = W(a, b, c, d); K.tint(ST); K.quad(X, 0, X.l, y + z0, y + top, 0, L.masonry); return X; };
  wall(-0.45, D - 0.05, 0, 0, E); const V = wall(N, 0.3, 11.95, D, E), Z = wall(11.95, D, -0.45, D - 0.05, E);
  K.four(Z, [[0, y + E], [Z.l, y + E], [Z.l / 2, y + R], [Z.l / 2, y + R]], 0, L.masonry);
  const Q = W(0, T, N, T); K.w = w; K.tint(ST); K.quad(Q, 0, N, y + E - 0.3, y + E, 0, L.masonry); K.four(Q, [[0, y + E], [N, y + E], [N / 2, y + R], [N / 2, y + R]], 0, L.masonry); K.w = -1;   // (over the roof of the front; from inside, the choir is there)
  for (const x of [7.3, 11.5, 16]) { K.arch(V, x, y + 2.9, 0.75, 1.7, { stone: CUT, lay: L.dark, frame: 0.18, out: 0.08 }); } K.tint(ST); for (const x of [5.4, 9.4, 13.8, V.l - 0.5]) K.box(V, x - 0.4, x + 0.4, y + base, y + 4.4, 0, 0.75, L.masonry);
  slope(v3(-0.45 - e, D + e, E - 0.2), v3(-e, T - e, E - 0.2), v3(N / 2, T - e, R), v3(N / 2 - 0.3, D + e, R)); slope(v3(N + e, T - e, E - 0.2), v3(12 + e, D + e, E - 0.2), v3(N / 2 - 0.3, D + e, R), v3(N / 2, T - e, R));
  slope(v3(-e, T, E - 0.2), v3(-e, -e, E - 0.2), v3(M, -e, A), v3(M, T, A)); slope(v3(G + e, -e, E - 0.2), v3(G + e, T, E - 0.2), v3(M, T, A), v3(M, -e, A));
  { const u = [L.teja, 1, 0, -1], under = (a, b, c, d) => B.quad(a, b, c, d, [0, -1, 0], [0, 0, 1, 1], u); K.tint('#6d5a48'); under(v3(-e, -e, E - 0.21), v3(M, -e, A - 0.01), v3(M, 0, A - 0.01), v3(-e, 0, E - 0.21)); under(v3(M, -e, A - 0.01), v3(G + e, -e, E - 0.21), v3(G + e, 0, E - 0.21), v3(M, 0, A - 0.01)); }
  // the tower
  const t0 = 7.6, t1 = N, q0 = 0.3, q1 = q0 + t1 - t0, H = 13.4, sides = [[t0, q0, t1, q0], [t1, q0, t1, q1], [t1, q1, t0, q1], [t0, q1, t0, q0]], c = at((t0 + t1) / 2, (q0 + q1) / 2);
  for (const [i, s] of sides.entries()) {
    const X = W(...s), holes = [X.l * 0.28, X.l * 0.72].map(c => ({ c, w: 0.95, y: y + 11.2, h: 1.6, flat: true }));
    K.tint(ST); K.quad(X, 0, X.l, y + base, y + 10.9, 0, L.masonry); K.tint(CUT); K.pierced(X, 0, X.l, y + 10.9, y + H, holes, L.stone);
    for (const g of holes) { K.soffit(X, g, 0, -0.55, L.stone, true); K.tint('#1f1b18'); K.quad(X, g.c - 0.48, g.c + 0.48, g.y, g.y + 1.6, -0.55, L.dark); }
    K.tint(CUT); K.box(X, -0.08, X.l + 0.08, y + 10.75, y + 10.95, 0, 0.1, L.stone); K.box(X, -0.1, X.l + 0.1, y + H - 0.2, y + H, 0, 0.14, L.stone);
    if (i < 2) for (const g of holes) { const p = X.at(g.c, 0, -0.28); K.tint('#7d6334'); for (const [r0, r1, h0, h1] of [[0.34, 0.25, 11.75, 11.95], [0.25, 0.2, 11.95, 12.4], [0.2, 0.04, 12.4, 12.55]]) K.prism(p[0] + K.ox, p[2] + K.oz, r0, r1, y + h0, y + h1, 9, L.wall); }
    const a = [s[0], s[1]], b = [s[2], s[3]], cs = (t0 + t1) / 2, cq = (q0 + q1) / 2, k = 1.16, o = ([m, n]) => v3(cs + (m - cs) * k, cq + (n - cq) * k, H - 0.05);
    slope(o(a), o(b), v3(cs, cq, H + 0.95), v3(cs, cq, H + 0.95)); K.tint('#6d5a48'); B.quad(o(b), o(a), v3(...a, H - 0.05), v3(...b, H - 0.05), [0, -1, 0], [0, 0, 1, 0.3], S);
  }
  K.tint('#26231f'); K.prism(...c, 0.04, 0.03, y + H + 0.9, y + H + 2.7, 5, L.wall); { const X = K.wall(c[0] - 0.4, c[1], c[0] + 0.4, c[1]); K.box(X, 0, 0.8, y + H + 2.05, y + H + 2.12, -0.03, 0.03, L.wall); }
  // the sacristy, low, against its side
  for (const p of [h.parts[1]]) { const r = p.rings[0]; for (let i = 0, n = r.length; i < n; i += 2) { const j = (i + 2) % n, X = K.wall(r[j], r[j + 1], r[i], r[i + 1]); K.tint(ST); K.quad(X, 0, X.l, y + base, y + 3.4, 0, L.masonry); } K.tint('#ffffff'); B.flat(p.rings, y + 3.42, K.ox, K.oz, L.teja, 0, 0); }
}
// The old bridge over the Alardos and the dam of the pool under it (world/gorge.js): one arch of rough granite with its ring of cut stone,
// a deck that goes up to its middle, and low parapets with an iron rail
function bridge(K) {
  const { L, B } = K, G = BRIDGE, ST = '#e9e5dc', CUT = '#cbc2b0', FOOT = 357;
  const V = (t, s, y) => [G.x + G.ux * t - G.uy * s - K.ox, y, G.y + G.uy * t + G.ux * s - K.oz];
  const quad = (a, b, c, d, tint, lay, k = 3) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * t[2] - u[2] * t[1], u[2] * t[0] - u[0] * t[2], u[0] * t[1] - u[1] * t[0]], m = Math.hypot(...n) || 1; K.tint(tint); B.quad(a, b, c, d, n.map(v => v / m), [0, 0, Math.hypot(...u) / k, Math.hypot(...t) / k], [lay, 1, 0, -1]); };
  const P = 0.62, ts = []; for (let t = G.t0; t < G.t1; t += 1) ts.push(t); ts.push(G.t1); for (const t of [G.a, G.b]) ts.push(t, t + (t === G.a ? 0.25 : -0.25)); ts.sort((a, b) => a - b);
  for (let i = 0; i + 1 < ts.length; i++) {
    const a = ts[i], b = ts[i + 1], A = deckY(a), C = deckY(b), m = (a + b) / 2, open = m > G.a && m < G.b, pa = open ? archY(a) ?? G.y0 : FOOT, pb = open ? archY(b) ?? G.y0 : FOOT, h = m > -13 && m < 30 ? P : -0.05;
    for (const e of [-1, 1]) {
      const s = e * G.W, q = e * G.IN, face = (t0, t1, s1, y0, y1, y2, y3, tint, lay) => (e > 0 ? quad(V(t1, s1, y1), V(t0, s1, y0), V(t0, s1, y3), V(t1, s1, y2), tint, lay) : quad(V(t0, s1, y0), V(t1, s1, y1), V(t1, s1, y2), V(t0, s1, y3), tint, lay));
      face(a, b, s, pa, pb, C + h, A + h, ST, L.masonry);
      if (h > 0) { // (the parapet: its inner face and its top)
        if (e > 0) { quad(V(a, q, A), V(b, q, C), V(b, q, C + h), V(a, q, A + h), ST, L.masonry); quad(V(a, q, A + h), V(b, q, C + h), V(b, s, C + h), V(a, s, A + h), CUT, L.stone); }
        else { quad(V(b, q, C), V(a, q, A), V(a, q, A + h), V(b, q, C + h), ST, L.masonry); quad(V(a, s, A + h), V(b, s, C + h), V(b, q, C + h), V(a, q, A + h), CUT, L.stone); }
        const r = e * (G.W + G.IN) / 2; for (const [x, y] of [[a, b], [b, a]]) quad(V(x, r, deckY(x) + h), V(y, r, deckY(y) + h), V(y, r, deckY(y) + h + 0.55), V(x, r, deckY(x) + h + 0.55), '#3a3a3a', L.rail, 1.2);
      }
    }
    quad(V(a, -G.IN - 0.02, A), V(b, -G.IN - 0.02, C), V(b, G.IN + 0.02, C), V(a, G.IN + 0.02, A), '#d9d2c4', L.masonry, 2.4);
    if (open) quad(V(b, -G.W, pb), V(a, -G.W, pa), V(a, G.W, pa), V(b, G.W, pb), CUT, L.stone);   // (under the arch)
  }
  // the ends, the feet under the arch, and the ring of the arch, stone by stone
  for (const [t, e] of [[G.a, 1], [G.b, -1]]) { if (e > 0) quad(V(t, G.W, FOOT), V(t, -G.W, FOOT), V(t, -G.W, G.y0 + 0.02), V(t, G.W, G.y0 + 0.02), ST, L.masonry); else quad(V(t, -G.W, FOOT), V(t, G.W, FOOT), V(t, G.W, G.y0 + 0.02), V(t, -G.W, G.y0 + 0.02), ST, L.masonry); }
  const n = 25, c = (G.a + G.b) / 2, R = (G.b - G.a) / 2, E = (g, k) => [c - Math.cos(g) * (R + k), G.y0 + Math.sin(g) * (G.r + k)];
  for (const e of [-1, 1]) for (let i = 0; i < n; i++) { const g = i / n * Math.PI, h = (i + 0.93) / n * Math.PI, [t0, y0] = E(g, 0), [t1, y1] = E(h, 0), [t2, y2] = E(h, 0.62), [t3, y3] = E(g, 0.62), s = e * (G.W + 0.06), l = i % 2 ? '#d6cdbb' : '#c2b8a4'; if (e > 0) quad(V(t1, s, y1), V(t0, s, y0), V(t3, s, y3), V(t2, s, y2), l, L.stone, 2); else quad(V(t0, s, y0), V(t1, s, y1), V(t2, s, y2), V(t3, s, y3), l, L.stone, 2); }
  // the dam
  const D = DAM, F = K.wall(D.x + D.fy * D.l, D.y - D.fx * D.l, D.x - D.fy * D.l, D.y + D.fx * D.l), s = F.n[0] * D.fx + F.n[2] * D.fy > 0 ? 1 : -1, slab = (a, b, y) => K.box(F, 0, 2 * D.l, FOOT, y, Math.min(a * s, b * s), Math.max(a * s, b * s), L.stone);
  K.tint(CUT); slab(D.f0, D.f1, D.top); slab(D.f1 - D.wall, D.f1, D.top + 0.55);
}
// A box all along a front, less the door in it (hole: [from, to, its top]; w: the hall it is the door of; f: its floor)
function holed(K, F, y0, y1, z0, z1, hole, w, f, k = 3) {
  const { stone } = K.L;
  if (!hole) { K.box(F, 0, F.l, y0, y1, z0, z1, stone, k); return; }
  const [a, b, t] = hole;
  K.box(F, 0, a, y0, y1, z0, z1, stone, k); K.box(F, b, F.l, y0, y1, z0, z1, stone, k); K.box(F, a, b, t, y1, z0, z1, stone, k); K.box(F, a, b, y0, f - 0.01, z0, z1, stone, k);
  K.w = w; K.quad(F, a, b, f, t, z1, stone, k); K.w = -1;
}
function townHall(K, h) {
  const { L } = K, y = h.y, F = K.wall(6.4, -19.8, -15.4, -13.9), H = 15.4, n = 5, s = F.l / n, ST = '#eadfc6';
  const f = K.wall(-15.4, -13.9, 6.4, -19.8), G = f.l && F.n[0] * Math.cos(TURN) + F.n[2] * Math.sin(TURN) > 0 ? F : f;   // (the plaza is to the east of it)
  const O = h.shops?.[0], hole = O && [O.hole[0] + 0.3, O.hole[1] + 0.3, O.f + O.hole[2]], n0 = O?.n ?? -1;   // (its door: citygrand.js)
  K.tint(ST); holed(K, G, y - 1.6, y + H, -1, 0.35, hole, n0, O?.f, 2.8);
  for (let i = 0; i < n; i++) {
    const c = (i + 0.5) * s, Q = { ...G, at: (x, yy, z) => G.at(x, yy, z + 0.35) };
    K.arch(Q, c, y, s - 1.3, 5, { lay: L.dark, stone: '#d9cbaa', gate: hole && i === 2 ? [n0, hole[2]] : null });
    for (const [b, k] of [[6, 3.3], [10.8, 2.7]]) { K.tint('#ffffff'); K.quad(Q, c - 0.8, c + 0.8, y + b, y + b + k, 0.03, L.french, 1, [0, 0, 1, 1]); K.tint(ST); K.box(Q, c - 1.2, c + 1.2, y + b + k, y + b + k + 0.3, 0, 0.35, L.stone); K.box(Q, c - 1.1, c + 1.1, y + b - 0.15, y + b, 0, b < 7 ? 0.7 : 0.35, L.stone); K.quad(Q, c - 1.05, c + 1.05, y + b, y + b + 1, b < 7 ? 0.66 : 0.3, L.rail, 1, [0, 0, 1.8, 1]); }
  }
  K.tint(ST);
  for (let i = 0; i <= n; i++) { const x = Math.min(G.l - 0.35, Math.max(0.35, i * s)); K.box(G, x - 0.35, x + 0.35, y + 5.4, y + H, 0.35, 0.62, L.stone); K.box(G, x - 0.3, x + 0.3, y + H + 0.3, y + H + 1.7, -0.2, 0.35, L.stone); const p = G.at(x, 0, 0.1); K.prism(p[0] + K.ox, p[2] + K.oz, 0.3, 0, y + H + 1.7, y + H + 2.8, 6, L.stone); }
  for (const b of [5.35, 10.1, H]) K.box(G, -0.2, G.l + 0.2, y + b, y + b + 0.35, 0, 0.85, L.stone);
  K.quad(G, 0, G.l, y + H + 0.35, y + H + 1.35, 0.3, L.rail, 1, [0, 0, G.l / 1.2, 1]);
  K.tint('#ffffff'); K.quad(G, G.l / 2 - 3.2, G.l / 2 + 3.2, y + 9.3, y + 10.1, 0.66, L.names, 1, [0, 7 / 8, 1, 1]);
}
// The same drawing for a model anyone builds (three/models.js): what Kit asks of a Build, handed over to the model by materials. mats:
// the material of each picture (L), and whether it keeps the tint
export class Sheet {
  constructor() { this.p = []; this.n = []; this.u = []; this.l = []; this.c = []; this.i = []; this.t = '#ffffff'; }
  tint(c) { this.t = c; return this; }
  v(x, y, z, n, u, v, l) { this.p.push(x, y, z); this.n.push(n); this.u.push([u, v]); this.l.push(l[0]); this.c.push(this.t); }
  quad(a, b, c, d, n, [u0, v0, u1, v1], l) { const k = this.p.length / 3; this.v(...a, n, u0, v0, l); this.v(...b, n, u1, v0, l); this.v(...c, n, u1, v1, l); this.v(...d, n, u0, v1, l); this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  into(m, mats) {
    const P = k => [this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]];
    for (let k = 0; k < this.i.length; k += 3) {
      let [a, b, c] = [this.i[k], this.i[k + 1], this.i[k + 2]];
      const [key, tinted] = mats[this.l[a]] || mats[0], A = P(a), Q = P(b), C = P(c), n = this.n[a], u = [Q[0] - A[0], Q[1] - A[1], Q[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], B = m.B(key), out = (u[1] * v[2] - u[2] * v[1]) * n[0] + (u[2] * v[0] - u[0] * v[2]) * n[1] + (u[0] * v[1] - u[1] * v[0]) * n[2] >= 0;
      if (tinted) B.tint(this.c[a]);
      if (out) B.tri(A, Q, C, n, [this.u[a], this.u[b], this.u[c]]); else B.tri(A, C, Q, n, [this.u[a], this.u[c], this.u[b]]);
    }
  }
}
// The run of a house's front nearest to a place, long rather than short: a frame on it
function frontOf(K, h, x, z) { let best = -1, F = null; for (const p of h.parts) for (const w of p.walls) if (w[0] === 0 && w[1] === 0) { const l = Math.hypot(w[4] - w[2], w[5] - w[3]), v = l / (6 + Math.hypot((w[2] + w[4]) / 2 - x, (w[3] + w[5]) / 2 - z)); if (l > 4 && v > best) { best = v; F = K.wall(w[4], w[5], w[2], w[3]); F.up = p.up; } } return F; }
const sign = (K, F, y, w, k, z = 0.2) => { const c = F.l / 2; K.tint('#ffffff'); K.box(F, c - w / 2, c + w / 2, y, y + w / 7.5, 0, z, K.L.awning, 40); K.quad(F, c - w / 2, c + w / 2, y, y + w / 7.5, z + 0.02, K.L.names, 1, [0, (7 - k) / 8, 1, (8 - k) / 8]); };
// (the arch that has the door of its hall: what fills it goes away while that is open)
const door = (h, is) => { const o = is && h.shops?.[0]; return o ? { gate: [o.n, o.f + o.hole[2]] } : {}; };
function market(K, h) { const F = frontOf(K, h, -19.4, -9.4), G = frontOf(K, h, -52.0, 40.9); for (const f of [F, G]) if (f) { sign(K, f, h.y + 3.55, 7, 1); K.tint('#efe6d2'); K.box(f, 0, f.l, h.y + 3.3, h.y + 3.5, 0, 1.6, K.L.wall); }
  // (and over the door one goes in by, its name and its canopy on two brackets)
  const o = h.shops?.[0]; if (!o) return;
  const c = (o.hole[0] + o.hole[1]) / 2, P = s => [o.x + o.ux * s, o.y + o.uy * s], D = K.wall(...P(c - 3.6), ...P(c + 3.6)), y = o.f + o.hole[2];
  sign(K, D, y + 0.62, 6, 1); K.tint('#2f4f46'); K.box(D, 0.6, D.l - 0.6, y + 0.36, y + 0.5, 0, 1.7, K.L.wall); for (const x of [1, D.l - 1]) K.box(D, x - 0.05, x + 0.05, y + 0.1, y + 0.36, 0, 1.2, K.L.wall);
}
function casino(K, h) {
  const { L } = K, y = h.y, F = frontOf(K, h, -200.5, -34.2), t = h.parts.find(p => p.up === 6), r = t.rings[0];
  if (F) { const n = Math.max(1, Math.round(F.l / 3.4)); for (let i = 0; i < n; i++) K.arch(F, (i + 0.5) * F.l / n, y, F.l / n - 1, 3.6, { stone: '#efe2c4', out: 0.2, ...door(h, i === 1) }); sign(K, F, y + 13.4, Math.min(6, F.l - 0.5), 2); }
  let x = 0, z = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] / (r.length / 2); z += r[i + 1] / (r.length / 2); }
  const T = y + 4 + 5 * 3.05; K.tint('#efe2c4'); K.prism(x, z, 2.5, 2.4, T, T + 3.6, 8, L.wall); for (let i = 0; i < 8; i++) { const S = K.side(x, z, 2.45, 8, i); K.arch(S, S.l / 2, T + 0.6, 0.95, 2.5, { frame: 0.15, out: 0.1, stone: '#fbf3df', lay: L.dark }); } K.tint('#efe2c4'); K.prism(x, z, 2.4, 2.9, T + 3.6, T + 3.9, 8, L.wall); K.tint('#4f7f86'); K.prism(x, z, 2.8, 1.8, T + 3.9, T + 5.5, 12, L.wall); K.prism(x, z, 1.8, 0.2, T + 5.5, T + 6.8, 12, L.wall); K.tint('#2b2620'); K.prism(x, z, 0.07, 0.03, T + 6.8, T + 9, 5, L.wall);
}
function post(K, h) {
  const { L } = K, y = h.y, F = frontOf(K, h, 3.2, -237.4) || frontOf(K, h, 25.3, -242.9);
  for (const p of h.parts) if (p.up === 4) { const r = p.rings[0]; let x = 0, z = 0, m = 0; for (let i = 0; i < r.length; i += 2) { x += r[i] / (r.length / 2); z += r[i + 1] / (r.length / 2); } for (let i = 0; i < r.length; i += 2) m = Math.max(m, Math.hypot(r[i] - x, r[i + 1] - z)); const a = Math.atan2(r[0] - x, r[1] - z), T = y + 4 + 3 * 3.05; K.tint('#e8dcc2'); K.prism(x, z, m, m + 0.4, T + 0.9, T + 1.2, 4, L.stone, a); K.tint('#d8c8a8'); K.prism(x, z, m + 0.3, 0, T + 1.2, T + 3.6, 4, L.teja, a); }
  if (F) { sign(K, F, y + 4.1, Math.min(5.4, F.l - 0.4), 3); const n = Math.max(1, Math.round(F.l / 3)); for (let i = 0; i < n; i++) K.arch(F, (i + 0.5) * F.l / n, y, Math.min(2, F.l / n - 0.8), 3.4, { lay: i === (n >> 1) ? L.door1 : L.glassy, ...door(h, i === (n >> 1)) }); }
}
// (the police station: its band, its name and a blue lamp at each side of the door)
function police(K, h) {
  const o = h.shops?.[0], { L } = K; if (!o) return;
  const P = s => [o.x + o.ux * s, o.y + o.uy * s], c = (o.hole[0] + o.hole[1]) / 2, F = K.wall(...P(0), ...P(o.w)), y = o.f + o.hole[2];
  K.tint('#1f4fa3'); K.box(F, 0, F.l, y + 0.36, y + 0.5, 0, 0.12, L.paint, 4); K.box(F, c - 1.7, c + 1.7, y + 0.12, y + 0.24, 0, 1.2, L.paint, 4);
  const N = K.wall(...P(c - 3), ...P(c + 3)); sign(K, N, y + 0.62, 5.2, 6);
  for (const x of [c - 1.35, c + 1.35]) { K.tint('#2a2f36'); K.box(F, x - 0.05, x + 0.05, y - 0.62, y - 0.52, 0, 0.3, L.paint, 4); K.tint('#4d8dff'); K.box(F, x - 0.12, x + 0.12, y - 0.52, y - 0.18, 0.16, 0.4, L.paint, 4); }
}
// (the car dealer: its shop windows, dark while its hall is not drawn, the band over them and its name)
function dealer(K, h) {
  const o = h.shops?.[0], { L } = K; if (!o) return;
  const P = s => [o.x + o.ux * s, o.y + o.uy * s], c = (o.hole[0] + o.hole[1]) / 2, F = K.wall(...P(0), ...P(o.w)), y = o.f, top = o.h.y + 3;
  K.w = o.n; for (const [a, b, y0, y1] of [...WINDOWS, [...o.hole.slice(0, 2), 0, o.hole[2]]]) { K.tint('#8f9ba1'); K.quad(F, a, b, y + y0, y + y1, 0.03, L.glassy, 1, [0, 0, Math.max(1, Math.round((b - a) / 1.6)), 1]); }
  K.w = -1; K.tint('#4a535c'); K.box(F, -0.1, F.l + 0.1, y + 2.7, top + 0.42, 0, 0.16, L.paint, 4); K.box(F, c - 1.7, c + 1.7, y + 2.5, y + 2.62, 0, 1.3, L.paint, 4);
  const N = K.wall(...P(c - 4), ...P(c + 4)); sign(K, N, top - 0.38, 5.6, 7);
}
function theatre(K, h) {
  const { L } = K, y = h.y, F = frontOf(K, h, -258.7, 101.5); if (!F) return;
  const c = F.l / 2, T = y + 4 + ((F.up || 3) - 1) * 3.05, n = 3, w = Math.min(F.l, 13), s = w / n;
  for (let i = 0; i < n; i++) K.arch(F, c - w / 2 + (i + 0.5) * s, y, s - 1, 3.8, { lay: L.door1, stone: '#f3ead2', ...door(h, i === 1) });
  for (let i = 0; i <= n; i++) { K.tint('#f3ead2'); const x = c - w / 2 + i * s; K.box(F, x - 0.3, x + 0.3, y + 4.2, T, 0, 0.3, L.stone); }
  K.tint('#f3ead2'); for (let i = 0; i < 6; i++) K.box(F, c - w / 2 + i * w / 13, c + w / 2 - i * w / 13, T + 0.9 + i * 0.4, T + 1.3 + i * 0.4, -0.4, 0.3, L.stone);
  sign(K, F, T - 0.4, Math.min(8, w), 4, 0.35);
}
function bullring(K, h) {
  const { L } = K, y = h.y, { x, z, R, n, a0, r0, rows, gate, hole, sand, fence } = BULL, H = BULL.top - y, OCH = '#e6c997', RED = '#b5563c', B = K.B, st = [L.stone, 1, 0, -1], P = (a, r, yy) => [x - K.ox + Math.sin(a) * r, yy, z - K.oz + Math.cos(a) * r], f = wayAt(R), way = c => ({ c, w: hole[0], y: f, h: hole[1] });
  for (let i = 0; i < n; i++) {
    const F = K.side(x, z, R, n, i, a0), G = K.side(x, z, R + 0.12, n, i, a0), c = F.l / 2, e = c - hole[0] / 2;
    K.tint(OCH);
    if (i === gate) { K.pierced(F, 0, F.l, f, y + H, [way(c)], L.wall, 0, 4); K.quad(F, 0, F.l, y - 2, f, 0, L.wall, 4); K.tint('#d8b98a'); K.soffit(F, way(c), 0, -1, L.stone); K.tint(RED); K.box(G, 0, e - 0.35, y - 2, y + 0.9, -0.1, 0, L.wall); K.box(G, F.l - e + 0.35, F.l, y - 2, y + 0.9, -0.1, 0, L.wall); K.arch(F, c, f, hole[0], hole[1], { panel: false, stone: RED, frame: 0.35, out: 0.2 }); } else {
      K.quad(F, 0, F.l, y - 2, y + H, 0, L.wall, 4); K.tint(RED); K.quad(G, 0, G.l, y - 2, y + 0.9, 0, L.wall); K.arch(F, c, y, 2.7, 4.2, { lay: i % 6 === 0 ? L.door1 : L.dark, stone: RED, frame: 0.3, out: 0.12 });
    }
    K.tint(RED); K.quad(G, 0, G.l, y + 5.1, y + 5.7, 0, L.wall); K.arch(F, c, y + 6.4, 1.9, 3, { stone: RED, frame: 0.25, out: 0.1 });
  }
  K.tint(RED); K.prism(x, z, R, R + 0.5, y + H - 0.4, y + H, n, L.wall, a0); K.prism(x, z, R + 0.5, R + 0.5, y + H, y + H + 0.5, n, L.wall, a0);
  // (within: the stands, down to the ring of sand; their stairs, between them; and the passage from the gate)
  for (let i = 0; i < n; i++) {
    const a = a0 + i / n * TAU, b = a0 + (i + 1) / n * TAU, m = (a + b) / 2, N = [-Math.sin(m), 0, -Math.cos(m)], q = [L.wall, 1, 0, -1];
    const rise = (r, y0, y1, s = st) => B.quad(P(b, r, y0), P(a, r, y0), P(a, r, y1), P(b, r, y1), N, [0, 0, 1.4, (y1 - y0) / 2.4], s), flat = (ra, rb, ya, yb, s = st) => B.quad(P(a, ra, ya), P(a, rb, yb), P(b, rb, yb), P(b, ra, ya), [0, 1, 0], [0, 0, (rb - ra) / 2.4, 1.4], s);
    // (the wall's back, over what stands before it)
    K.tint(OCH); rise(R - 1, i === gate ? y + H - 3.2 : y + H - 1.1, y + H + 0.5, q); B.quad(P(a, R - 1, y + H + 0.5), P(a, R + 0.5, y + H + 0.5), P(b, R + 0.5, y + H + 0.5), P(b, R - 1, y + H + 0.5), [0, 1, 0], [0, 0, 0.5, 1], q);
    if (i === gate) {
      const I = K.wall(x + Math.sin(b) * (R - 1), z + Math.cos(b) * (R - 1), x + Math.sin(a) * (R - 1), z + Math.cos(a) * (R - 1)); K.tint(OCH); K.pierced(I, 0, I.l, f, y + H - 3.2, [way(I.l / 2)], L.wall, 0, 4);
      K.tint('#d9b877'); const W = BULL.way, D = [...W.slice(0, 3).map(w => w[0]), R - 1]; for (let k = 0; k + 1 < D.length; k++) flat(D[k], D[k + 1], wayAt(D[k]) + 0.01, wayAt(D[k + 1]) + 0.01, q);
      // (under the arch and out to the street, a ramp as wide as it)
      { const F = K.side(x, z, R, n, i, a0), c = F.l / 2, w = hole[0] / 2, u = F.l / 2 / Math.tan(Math.PI / n), Q = (s, r) => F.at(c + s, wayAt(r) + 0.02, r - u), end = W.at(-1)[0]; K.tint('#cdbf9f'); B.quad(Q(-w, end), Q(w, end), Q(w, R - 1.1), Q(-w, R - 1.1), [0, 1, 0], [0, 0, 1.2, 2.6], st); for (const e of [-1, 1]) { const T = (r, d) => { const p = Q(e * w, r); return [p[0], p[1] - d, p[2]]; }; B.quad(T(R, 0.8), T(end, 0.8), T(end, 0), T(R, 0), e > 0 ? F.right : F.left, [0, 0, 2, 0.3], st); } }
      for (const e of [0, 1]) for (let k = 0; k < rows; k++) {
        const g = e ? b : a, ra = r0 + RUN * k, rb = ra + RUN, V = e ? K.wall(x + Math.sin(g) * rb, z + Math.cos(g) * rb, x + Math.sin(g) * ra, z + Math.cos(g) * ra) : K.wall(x + Math.sin(g) * ra, z + Math.cos(g) * ra, x + Math.sin(g) * rb, z + Math.cos(g) * rb);
        K.tint('#dccaa4'); K.box(V, 0, V.l, sand - 0.4, treadOf(k) + 0.9, -0.12, 0.12, L.stone); }
      continue;
    }
    if (isStair(i)) {
      const S = 40, d = (LAST_ROW - r0) / S; K.tint('#cdbd9a');
      for (let k = 0; k < S; k++) { const r = r0 + d * k, y0 = stairAt(r), y1 = stairAt(r + d); rise(r, y0, y1); flat(r, r + d, y1, y1); }
      flat(LAST_ROW, R - 1, stairAt(R), stairAt(R));
      // (the sides of the stands, where they are over the stairs)
      for (const e of [0, 1]) for (let k = 0; k < rows - 1; k++) { const g = e ? b : a, ra = r0 + RUN * k, rb = ra + RUN, t = e ? [-Math.cos(g), 0, Math.sin(g)] : [Math.cos(g), 0, -Math.sin(g)]; K.tint('#d6c6a2'); B.quad(P(g, ra, stairAt(ra) - 0.3), P(g, rb, stairAt(rb) - 0.3), P(g, rb, treadOf(k)), P(g, ra, treadOf(k)), t, [0, 0, 0.6, 0.6], st); }
      continue;
    }
    for (let k = 0; k < rows; k++) { const ra = r0 + RUN * k; K.tint(k ? '#e4dac4' : '#dccaa4'); rise(ra, k ? treadOf(k - 1) : sand - 0.6, treadOf(k)); K.tint('#e4dac4'); flat(ra, ra + RUN, treadOf(k), treadOf(k)); }
    // (the wooden ring round the sand, with the step along it)
    const W = K.side(x, z, fence, n, i, a0); K.tint('#a3342c'); K.box(W, 0, W.l, sand - 0.3, sand + 1.35, -0.05, 0.05, L.planks, 2); K.tint('#f0e6d2'); K.box(W, 0, W.l, sand + 0.42, sand + 0.5, -0.2, 0.2, L.planks, 2);
  }
  K.tint('#d9b877'); K.top(x, z, r0, sand, n, L.wall, a0); K.tint('#f4ecdc'); for (const r of [14, 17]) K.ring(x, z, r, r + 0.12, sand + 0.012, true, L.paint, { n: 64 });
  for (const i of [11, gate]) { const F = K.side(x, z, R, n, i, a0); sign(K, { ...F, at: (u, v, w) => F.at(u, v, w + 0.3) }, y + 5, 5.4, 5); }
}
const MAKE = { '1185,1064/4': parish, '0,1/7': cathedral, '-6,-10/6': bullring, '-1,-1/8': townHall, '-1,0/0': market, '-3,-1/1': casino, '0,-5/0': post, '-5,1/0': theatre, '0,2/10': police, '-5,1/1': dealer };
// Every monument: [the name, make(B, L, ox, oz), its middle and how far from it it reaches, m]
export function monuments(houses) {
  const out = [{ id: 'fadri', x: FADRI.x, y: FADRI.y, r: 8, make: (B, L, ox, oz) => bellTower(new Kit(B, L, ox, oz), FADRI.x, FADRI.y, FADRI.y0, FADRI.door) }, { id: 'fadri:in', x: FADRI.x, y: FADRI.y, r: 5, far: 14, make: (B, L, ox, oz) => bellTowerIn(new Kit(B, L, ox, oz), FADRI.x, FADRI.y, FADRI.y0, FADRI.door) }];
  out.push({ id: 'alardos', x: BRIDGE.x + 3, y: BRIDGE.y + 4, r: 24, make: (B, L, ox, oz) => bridge(new Kit(B, L, ox, oz)) });
  for (const [id, f] of Object.entries(MAKE)) {
    const h = houses.get(id); if (!h) continue;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const p of h.parts) for (let i = 0, r = p.rings[0]; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); y0 = Math.min(y0, r[i + 1]); y1 = Math.max(y1, r[i + 1]); }
    out.push({ id, x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: Math.hypot(x1 - x0, y1 - y0) / 2, make: (B, L, ox, oz) => f(new Kit(B, L, ox, oz), h) });
  }
  return out;
}
