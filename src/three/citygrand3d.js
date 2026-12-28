// The halls of the city's great buildings, inside (citygrand.js: where each is and what is in it): their floor, their walls, their columns and
// their ceilings, in one mesh with the pictures of the houses (city3d.js), by the same Kit as the monuments outside
// (monuments3d.js). In the hall's own axes, as a shop's (cityrooms3d.js): x along its front from its left, y up from its floor, z out.
import * as THREE from 'three';
import { Builder } from './geo.js';
import { Build } from './city3d.js';
import { Kit } from './monuments3d.js';
import { L, KINDS } from '../citylook.js';
import { roomOf } from '../cityrooms.js';
import { CHURCH, WINDOWS } from '../citygrand.js';

const TAU = Math.PI * 2, geo = B => B.geometry();
// The stained glass: bright by itself, dimmed at night
let GLASS = null;
export const stained = () => (GLASS ||= new THREE.MeshBasicMaterial({ vertexColors: true }));
export function dayGlass(night) { if (GLASS) GLASS.color.setScalar(0.12 + 0.88 * (1 - Math.min(1, Math.max(0, night)))); }

class Hall {
  constructor(o) { this.o = o; this.B = new Build(); this.K = new Kit(this.B, L); this.G = new Builder(); this.Z = new Builder(); this.W = new Builder(); }
  // A wall, from (s0, q0) to (s1, q1), left to right as it is seen: a frame on it
  F(s0, q0, s1, q1) { return this.K.wall(s0, -q0, s1, -q1); }
  face(s0, q0, s1, q1, y0, y1, tint, lay = L.paint, k = 4) { const F = this.F(s0, q0, s1, q1); this.K.tint(tint); this.K.quad(F, 0, F.l, y0, y1, 0, lay, k); return F; }
  // A wall with its skirting, its wainscot up to d (its picture and its tint) and its cornice
  wall(s0, q0, s1, q1, H, tint, { d = 0, lay = L.planks, wood = '#7a5236', k = 2, y0 = 0, cornice = '#f4efe2' } = {}) {
    const F = this.face(s0, q0, s1, q1, Math.max(y0, d), H, tint), K = this.K;
    if (d) { K.tint(wood); K.quad(F, 0, F.l, 0, d, 0, lay, k); K.box(F, 0, F.l, d - 0.05, d + 0.04, 0, 0.05, L.paint, 4); }
    K.tint(d ? wood : '#8a7a66'); if (!y0) K.box(F, 0, F.l, 0, 0.14, 0, 0.03, L.paint, 4);
    if (cornice) { K.tint(cornice); K.box(F, 0, F.l, H - 0.16, H, 0, 0.12, L.paint, 4); }
    return F;
  }
  // A floor (up) or a ceiling, a rectangle of the plan
  flat(s0, s1, q0, q1, y, up, tint, lay = L.paint, k = 4) { const n = [0, up ? 1 : -1, 0]; this.B.tint(tint); this.B.quad([s0, y, -q0], [s1, y, -q0], [s1, y, -q1], [s0, y, -q1], n, [s0 / k, q0 / k, s1 / k, q1 / k], [lay, 1, 0, 0]); }
  column(s, q, r, H, tint = '#efe8d8', lay = L.stone, n = 12) {
    const K = this.K; K.tint(tint); K.prism(s, -q, r * 1.45, r * 1.45, 0, 0.18, 4, lay, TAU / 8); K.top(s, -q, r * 1.45, 0.18, 4, lay, TAU / 8); K.prism(s, -q, r * 1.15, r, 0.18, 0.32, n, lay); K.prism(s, -q, r, r * 0.88, 0.32, H - 0.5, n, lay); K.prism(s, -q, r * 0.88, r * 1.35, H - 0.5, H - 0.2, n, lay); K.prism(s, -q, r * 1.6, r * 1.6, H - 0.2, H, 4, lay, TAU / 8);
  }
  lamp(s, q, y, w = 1.1, d = 0.18) { this.Z.box(s - w / 2, y - 0.05, -q - d / 2, s + w / 2, y - 0.01, -q + d / 2, { skip: 'py' }); }
  // Its front: outside, the piece of it drawn as its own (its lid), with its door cut in it; the thickness of the wall; and its back
  // (opts.windows: [from, to, sill, top]…, its shop windows)
  front(tint, opts = {}) {
    const wins = (opts.windows || []).map(([a, b, y0, y1]) => ({ c: (a + b) / 2, w: b - a, y: y0, h: y1 - y0, flat: true }));
    const { o, K } = this, [a, b, t] = o.hole, top = o.h.y + 3 - o.f, r = o.rects[0];
    if (o.layer !== undefined) {
      const F = this.F(o.ls, 0, o.ls + o.lw, 0), h = { c: (a + b) / 2 - o.ls, w: b - a, y: 0, h: t, flat: true };
      K.tint(o.front); K.pierced(F, 0, o.lw, -0.3, top, [{ ...h, y: 0 }, ...wins.map(q => ({ ...q, c: q.c - o.ls }))].sort((p, q) => p.c - q.c), L.wall);
    }
    const D = this.F(0, 0, o.w, 0), h = { c: (a + b) / 2, w: b - a, y: 0, h: t, flat: true };
    K.tint(opts.jamb || '#d9cbaa'); K.soffit(D, h, 0, -o.T, opts.jamb ? L.stone : L.paint); this.flat(a, b, 0, o.T, 0.004, true, '#d8cfc0', L.slab, 1.6);
    // (from inside its left is the greater s)
    const I = this.F(r[1], o.T, r[0], o.T), hi = { ...h, c: r[1] - h.c }; const H = opts.H || o.H, d = opts.d || 0;
    K.tint(tint); K.pierced(I, 0, I.l, 0, H, [hi, ...wins.map(q => ({ ...q, c: r[1] - q.c }))].sort((p, q) => p.c - q.c), opts.lay || L.paint, 0, opts.k || 4);
    if (d) { K.tint(opts.wood || '#7a5236'); for (const [x0, x1] of [[0, hi.c - hi.w / 2], [hi.c + hi.w / 2, I.l]]) { K.quad(I, x0, x1, 0, d, 0.02, opts.dado || L.planks, 2); K.box(I, x0, x1, d - 0.05, d + 0.04, 0, 0.06, L.paint, 4); } }
    K.tint(opts.wood || '#6d5238'); for (const [x0, x1, y0, y1] of [[-0.14, 0, 0, t + 0.14], [hi.w, hi.w + 0.14, 0, t + 0.14], [0, hi.w, t, t + 0.14]]) K.box(I, hi.c - hi.w / 2 + x0, hi.c - hi.w / 2 + x1, y0, y1, 0, 0.06, L.paint, 4);
    return I;
  }
  // A window of coloured glass, w wide and h high to the point of its arch, on the wall F at x and y, with its moulding
  window(F, x, y, w, h, seed = 1) {
    const { K, G } = this, P = { c: x, w, y, h, pointed: true }, { sp, P: C } = K.curve(P), n = 4, rows = Math.round(h / 0.42), COL = ['#2f62b8', '#3f86d6', '#b8323c', '#d8a53a', '#3f9a5c', '#7a4aa8', '#e8d9a8', '#2f62b8'];
    const wide = yy => { if (yy <= sp) return w / 2; for (let i = 0; i + 1 < C.length / 2; i++) if (C[i + 1][1] >= yy) { const k = (yy - C[i][1]) / Math.max(1e-6, C[i + 1][1] - C[i][1]); return x - (C[i][0] + (C[i + 1][0] - C[i][0]) * k); } return 0; };
    for (let r = 0; r < rows; r++) { const y0 = y + h * r / rows, y1 = y + h * (r + 1) / rows, w0 = wide(y0), w1 = wide(y1); for (let i = 0; i < n; i++) { const a = -1 + i * 2 / n, b = -1 + (i + 1) * 2 / n, q = Math.abs(Math.sin((r * 7.3 + i * 3.1 + seed * 5.7) * 12.9898) * 43758.5) % 1; G.tint(COL[Math.floor(q * COL.length)]); G.quadN(F.at(x + a * w0 + 0.012, y0 + 0.012, 0.03), F.at(x + b * w0 - 0.012, y0 + 0.012, 0.03), F.at(x + b * w1 - 0.012, y1 - 0.012, 0.03), F.at(x + a * w1 + 0.012, y1 - 0.012, 0.03), F.n, [[0, 0], [1, 0], [1, 1], [0, 1]]); } }
    K.tint('#2a2420'); K.quad(F, x - w / 2, x + w / 2, y, sp, 0.01, L.dark); for (let i = 0; i + 1 < C.length; i++) K.four(F, [[x, sp], C[i + 1], C[i], [x, sp]], 0.01, L.dark);
    K.arch(F, x, y, w, h, { pointed: true, panel: false, frame: 0.18, out: 0.14 });
  }
  leaves(solid) {
    const { o } = this, [a, b, t] = o.hole, w = (b - a) / 2 - 0.015, h = t - 0.03, out = [];
    for (const e of [-1, 1]) {
      const P = new Builder(), G = new Builder(), K = new Builder(), bx = (B, x0, x1, y0, y1, z0, z1) => B.box(e > 0 ? -x1 : x0, y0, z0, e > 0 ? -x0 : x1, y1, z1);
      if (solid) { bx(P, 0, w, 0.02, h, -0.09, 0); for (const y of [0.35, 1.6, 2.9]) if (y < h - 0.5) for (const c of [0.12, w / 2 + 0.05]) bx(P, c, c + w / 2 - 0.17, y, Math.min(h - 0.2, y + 1.05), -0.115, 0.025); for (const y of [0.9, 2.2, 3.5]) if (y < h) bx(K, 0, w * 0.86, y, y + 0.06, -0.12, 0.03); bx(K, w - 0.2, w - 0.12, 1.15, 1.4, -0.16, 0.07); } else {
        bx(P, 0, 0.1, 0.01, h, -0.05, 0); bx(P, w - 0.1, w, 0.01, h, -0.05, 0); bx(P, 0.1, w - 0.1, h - 0.12, h, -0.05, 0); bx(P, 0.1, w - 0.1, 0.01, 0.5, -0.05, 0);
        const x0 = e > 0 ? -w + 0.1 : 0.1, x1 = e > 0 ? -0.1 : w - 0.1; G.quad([x0, 0.5, -0.025], [x1, 0.5, -0.025], [x1, h - 0.12, -0.025], [x0, h - 0.12, -0.025], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
        bx(K, w - 0.075, w - 0.035, 0.9, 1.3, 0, 0.06); bx(K, w - 0.075, w - 0.035, 0.9, 1.3, -0.11, -0.05);
      }
      out.push({ wood: geo(P), pane: solid ? null : geo(G), knob: geo(K), hinge: e > 0 ? b - 0.005 : a + 0.005, sign: e });
    }
    return out;
  }
}

const DRAW = {
  market(H, o, R) {
    const { K } = H, W = o.w, D = o.d, h = o.H, WALL = '#f1ead8', dado = { d: 1.5, lay: L.tile, wood: '#cfe0dc', k: 1.6 }, top = 5.8, IRON = '#2f4f46';
    H.flat(0, W, 0, D, 0, true, '#e9e4d8', L.tile, 1.6);
    H.front(WALL, { d: 1.5, dado: L.tile, wood: '#cfe0dc' }); H.wall(0, 0, 0, D, h, WALL, dado); H.wall(W, D, W, 0, h, WALL, dado); H.wall(0, D, W, D, h, WALL, dado);
    // (its roof, low, and over each row of stalls a high one with windows all round)
    let s = 0;
    for (const [a, b, c, d] of o.wells) {
      H.flat(s, a, 0, D, h, false, '#ece6d8'); H.flat(a, b, 0, c, h, false, '#ece6d8'); H.flat(a, b, d, D, h, false, '#ece6d8'); s = b;
      for (const F of [H.F(a, c, a, d), H.F(b, d, b, c), H.F(b, c, a, c), H.F(a, d, b, d)]) { K.tint(WALL); K.quad(F, 0, F.l, h, 3.6, 0, L.paint, 4); K.quad(F, 0, F.l, 5.2, top, 0, L.paint, 4); K.tint('#ffffff'); K.quad(F, 0, F.l, 3.6, 5.2, 0, L.glassy, 1, [0, 0, Math.round(F.l / 1.8), 1]); K.tint(IRON); K.box(F, 0, F.l, h - 0.18, h + 0.05, 0, 0.1, L.paint, 4); }
      H.flat(a, b, c, d, top, false, '#f4f1e8');
      for (let q = c + 1; q < d; q += (d - c - 2) / 6) { const F = H.F(a, q, b, q); K.tint(IRON); K.box(F, 0, F.l, top - 0.35, top - 0.05, -0.05, 0.05, L.paint, 4); }
      for (let q = c + 2; q < d - 1; q += 4.4) for (const x of [a + (b - a) * 0.28, a + (b - a) * 0.72]) H.lamp(x, q, 4.6, 0.2, 1.6);
    }
    H.flat(s, W, 0, D, h, false, '#ece6d8');
    for (const [x, q, r] of R.cols) { K.tint(IRON); K.prism(x, -q, r * 1.6, r * 1.3, 0, 0.35, 8, L.paint); K.prism(x, -q, r, r * 0.8, 0.35, h - 0.35, 8, L.paint); K.prism(x, -q, r * 0.8, r * 1.8, h - 0.35, h, 8, L.paint); }
    for (let x = 3; x < W; x += 6) for (const q of [1.6, D - 1.6]) H.lamp(x, q, h);
  },
  town_hall(H, o, R) {
    const { K } = H, W = o.w, D = o.d, h = o.H, m = (o.hole[0] + o.hole[1]) / 2, WALL = '#e6d9b8', dado = { d: 1.25 };
    H.flat(0, W, 0, D, 0, true, '#efe9dc', L.slab, 1.8);
    H.front(WALL, dado); H.wall(0, 0, 0, D, h, WALL, dado); H.wall(W, D, W, 0, h, WALL, dado); const F = H.wall(0, D, W, D, h, WALL, dado);
    H.flat(m - 1.2, m + 1.2, o.T, 9.6, 0.012, true, '#7d1f29'); H.flat(m - 1.08, m + 1.08, o.T, 9.48, 0.016, true, '#9a2a34');
    H.flat(0, W, 0, D, h, false, '#f5f0e2');
    for (let i = 1; i < 6; i++) { const B = H.F(i * W / 6, D, i * W / 6, 0); K.tint('#7a5236'); K.box(B, 0, B.l, h - 0.28, h, -0.14, 0.14, L.planks, 2); }
    for (const q of [4.6]) { const B = H.F(0, q, W, q); K.tint('#efe8d8'); K.box(B, 0, W, h - 0.42, h, -0.22, 0.22, L.paint, 4); }
    for (const [s, q, r] of R.cols) H.column(s, q, r, h - 0.4);
    // (at the back, its name, and the flags of the town at both sides)
    K.tint('#ffffff'); K.quad(F, m - 2.4, m + 2.4, 3.1, 3.75, 0.03, L.names, 1, [0, 7 / 8, 1, 1]); K.tint('#7a5236'); K.box(F, m - 2.5, m + 2.5, 3.02, 3.1, 0, 0.08, L.planks, 2); K.box(F, m - 2.5, m + 2.5, 3.75, 3.83, 0, 0.08, L.planks, 2);
    for (const e of [-1, 1]) { const x = m + e * 1.5; for (let i = 0; i < 9; i++) { K.tint(i % 2 ? '#b8323c' : '#e3b43a'); K.quad(F, x - 0.45 + i * 0.1, x - 0.35 + i * 0.1, 1.5, 2.9, 0.05, L.paint, 4); } }
  },
  casino(H, o) {
    const { K } = H, W = o.w, D = o.d, h = o.H, WALL = '#3f5a4c', dado = { d: 1.35, wood: '#5e3d28', cornice: '#c9a45a' };
    H.flat(0, W, 0, D, 0, true, '#a9774c', L.planks, 2.4);
    H.front(WALL, dado); H.wall(0, 0, 0, D, h, WALL, dado); const E = H.wall(W, D, W, 0, h, WALL, dado), F = H.wall(0, D, W, D, h, WALL, dado);
    H.flat(0, W, 0, D, h, false, '#efe6d0'); for (const i of [1, 2]) { const B = H.F(0, i * D / 3, W, i * D / 3); K.tint('#c9a45a'); K.box(B, 0, W, h - 0.14, h, -0.1, 0.1, L.paint, 4); }
    // (its mirrors, in gilt frames)
    for (const [G, x] of [[F, 2.2], [F, W / 2], [F, W - 2.2], [E, 4.6]]) { K.tint('#b98f3e'); K.box(G, x - 0.85, x + 0.85, 1.6, 3.4, 0, 0.05, L.paint, 4); K.tint('#a9bcc0'); K.quad(G, x - 0.75, x + 0.75, 1.7, 3.3, 0.06, L.paint, 4); K.tint('#c4d2d4'); K.four(G, [[x - 0.75, 2.1], [x + 0.2, 3.3], [x + 0.5, 3.3], [x - 0.75, 1.75]], 0.065, L.paint); }
    H.flat(W - 0.9 - 4, W - 3.2, 3, 9, 0.01, true, '#6d2a30');
  },
  post(H, o) {
    const { K } = H, W = o.w, D = o.d, h = o.H, WALL = '#efe7d3', dado = { d: 1.1, wood: '#d9b13c', lay: L.paint, k: 4 };
    H.flat(0, W, 0, D, 0, true, '#ddd6c8', L.slab, 1.8);
    H.front(WALL, { d: 1.1, wood: '#d9b13c', dado: L.paint }); H.wall(0, 0, 0, D, h, WALL, dado); H.wall(W, D, W, 0, h, WALL, dado); const F = H.wall(0, D, W, D, h, WALL, dado);
    H.flat(0, W, 0, D, h, false, '#f6f2e8');
    void F;
    for (let s = W / 8; s < W; s += W / 4) for (const q of [2.4, 5]) H.lamp(s, q, h);
    // (the band over the counter, and its pillars)
    const B = H.F(0, 4.6, W, 4.6); K.tint('#d9b13c'); K.box(B, 0, W, 2.7, 3.36, -0.1, 0.1, L.paint, 4); K.tint('#ffffff'); K.quad(B, W / 2 - 2.4, W / 2 + 2.4, 2.71, 3.35, 0.12, L.names, 1, [0, 4 / 8, 1, 5 / 8]); for (const s of [0.4, W * 0.33 + 0.2, W * 0.72, W - 0.4]) { K.tint('#efe8d8'); K.box(B, s - 0.1, s + 0.1, 0, h, -0.1, 0.1, L.stone, 3); }
  },
  police(H, o) {
    const { K } = H, W = o.w, D = o.d, h = o.H, WALL = '#e8ebee', BLUE = '#2d5aa0', dado = { d: 1.1, wood: BLUE, lay: L.paint, k: 4 };
    H.flat(0, W, 0, D, 0, true, '#c9ced2', L.slab, 1.8);
    H.front(WALL, { d: 1.1, wood: BLUE, dado: L.paint }); H.wall(0, 0, 0, D, h, WALL, dado); H.wall(W, D, W, 0, h, WALL, dado); H.wall(0, D, W, D, h, WALL, dado);
    H.flat(0, W, 0, D, h, false, '#f4f5f4'); for (let s = W / 6; s < W; s += W / 3) for (const q of [2.4, 5.4]) H.lamp(s, q, h);
    // (its name behind the counter, on the band)
    const B = H.F(0, 6.55, 9.2, 6.55), S = H.F(4.4, D - 0.02, 9, D - 0.02); K.tint(BLUE); K.box(B, 0, 9.2, h - 0.62, h, -0.08, 0.08, L.paint, 4); K.tint('#ffffff'); K.quad(B, 4.6, 8.8, h - 0.61, h - 0.01, 0.1, L.names, 1, [0, 1 / 8, 1, 2 / 8]); void S;
    // (the cell: a wall at its side, and bars before it with their door)
    for (const A of [H.F(9.2, 6.6, 9.2, D), H.F(9.2 - 0.12, D, 9.2 - 0.12, 6.6)]) { K.tint('#cfd4d8'); K.quad(A, 0, A.l, 0, h, 0, L.paint, 4); }
    const C = H.F(9.08, 6.6, W, 6.6); K.tint('#3a4048'); for (const y of [0.04, 1.1, 2.3, h - 0.1]) K.box(C, 0, C.l, y, y + 0.06, -0.04, 0.04, L.paint, 4);
    for (let x = 0.06; x < C.l; x += 0.14) K.box(C, x - 0.013, x + 0.013, 0, h, -0.013, 0.013, L.paint, 4);
    for (const x of [2, 3]) K.box(C, x - 0.05, x + 0.05, 0, h, -0.05, 0.05, L.paint, 4); K.box(C, 2.78, 2.94, 0.98, 1.24, 0.03, 0.09, L.paint, 4);
  },
  // (white and dark, with its shop windows; its cars on show are put in by showroom3d.js)
  dealer(H, o) {
    const { K } = H, W = o.w, D = o.d, h = o.H, WALL = '#eef0f0', DARK = '#4a535c';
    H.flat(0, W, 0, D, 0, true, '#d3d6d8', L.slab, 2.4);
    H.front(WALL, { jamb: DARK, wood: DARK, windows: WINDOWS }); H.wall(0, 0, 0, D, h, WALL, { cornice: '' }); H.wall(W, D, W, 0, h, WALL, { cornice: '' }); const F = H.wall(0, D, W, D, h, DARK, { cornice: '' });
    H.flat(0, W, 0, D, h, false, '#f7f8f8');
    for (const s of [2.75, W / 2, W - 2.75]) for (const q of [2.2, 4.8, 7.6, 10.2]) H.lamp(s, q, h, 1.6, 0.16);
    K.tint('#ffffff'); K.quad(F, W / 2 - 2.6, W / 2 + 2.6, 2.2, 2.85, 0.03, L.names, 1, [0, 0, 1, 1 / 8]);
    for (const s of [0.16, W - 0.16]) { K.tint('#b3261e'); const A = s < 1 ? H.F(0, 0, 0, D) : H.F(W, D, W, 0); K.box(A, 0.4, A.l - 0.1, 1.2, 1.34, 0, 0.02, L.paint, 4); }
    for (const [a, b, y0, y1] of WINDOWS) H.W.quad([a, y0, -o.T / 2], [b, y0, -o.T / 2], [b, y1, -o.T / 2], [a, y1, -o.T / 2], [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]);
    K.tint(DARK); const O = H.F(0, 0, W, 0); for (const [a, b, y0, y1] of WINDOWS) for (const [x0, x1, u, v] of [[a, a + 0.06, y0, y1], [b - 0.06, b, y0, y1], [a, b, y0, y0 + 0.07], [a, b, y1 - 0.07, y1]]) K.box(O, x0, x1, u, v, -o.T / 2 - 0.03, -o.T / 2 + 0.03, L.paint, 4);
  },
  theatre(H, o, R) {
    const { K } = H, W = o.w, D = o.d, q0 = 7.5, lo = 3.5, h = o.H, RED = '#7d2430', GOLD = '#c9a45a', CREAM = '#efe3c8', dado = { d: 1.1, wood: '#8f6a3a' };
    // the foyer
    H.flat(4.9, 15.1, 0, q0, 0, true, '#e9e0d0', L.slab, 1.8); H.flat(4.9, 15.1, 0, q0, lo, false, '#f5eedd'); H.front(CREAM, { ...dado, H: lo });
    H.wall(4.9, 0, 4.9, q0, lo, CREAM, dado); H.wall(15.1, q0, 15.1, 0, lo, CREAM, dado);
    H.flat(5.7, 7.9, o.T, q0 + 0.1, 0.012, true, '#8e1f2a'); for (const s of [7.4, 12.6]) for (const q of [2.4, 5.2]) H.lamp(s, q, lo, 0.7, 0.7);
    // the wall between them, with the way in, seen from both sides
    const w = { c: 6.8 - 4.9, w: 2.4, y: 0, h: 2.6, flat: true }, A = H.F(4.9, q0 - 0.12, 15.1, q0 - 0.12), I = H.F(W, q0 + 0.12, 0, q0 + 0.12), wi = { ...w, c: W - 6.8 };
    K.tint(CREAM); K.pierced(A, 0, A.l, 0, lo, [w], L.paint, 0, 4); K.tint(RED); K.pierced(I, 0, W, 0, h, [wi], L.paint, 0, 4); K.tint(GOLD); K.soffit(A, w, 0, -0.24, L.paint); H.flat(5.6, 8, q0 - 0.12, q0 + 0.12, 0.004, true, '#8e1f2a');
    // the house
    H.flat(0, W, q0, D, 0.002, true, '#8a2530', L.paint, 4); H.wall(0, q0, 0, D, h, RED, dado); H.wall(0, D, W, D, h, RED, dado); H.wall(W, D, W, q0, h, '#2b2320', { cornice: '' });
    H.flat(0, W, q0, D, h, false, '#e9dcc0');
    { const [c, z] = [6.2, 11]; K.tint(GOLD); K.ring(c, -z, 2.5, 2.7, h - 0.02, false, L.paint, { n: 28 }); K.ring(c, -z, 0.5, 0.6, h - 0.02, false, L.paint, { n: 16 }); K.tint('#b9cdd8'); K.ring(c, -z, 0.6, 2.5, h - 0.012, false, L.paint, { n: 28 }); }
    // (its boxes, in two tiers along both sides: their gilt fronts, and the dark behind)
    for (const [F, back] of [[H.F(0, D, 13, D), false], [H.F(13, q0 + 0.12, 0, q0 + 0.12), true]]) for (const y of [2.7, 5]) {
      if (back && y < 3) { K.tint(GOLD); K.box(F, 0, 13, y, y + 0.16, 0, 0.45, L.paint, 4); }
      for (let i = 0; i < 6; i++) { const x0 = 0.2 + i * 2.13, x1 = x0 + 1.95; K.tint('#ffffff'); K.quad(F, x0, x1, y + 0.9, y + 2.05, 0.02, L.dark, 1, [0, 0, 1, 1]); K.tint(CREAM); K.box(F, x0, x1, y + 0.1, y + 0.85, 0, 0.55, L.paint, 4); K.tint(GOLD); K.box(F, x0 - 0.03, x1 + 0.03, y + 0.85, y + 0.93, 0, 0.6, L.paint, 4); K.box(F, x0 + 0.6, x1 - 0.6, y + 0.3, y + 0.65, 0.55, 0.58, L.paint, 4); K.tint(RED); for (const e of [x0, x1 - 0.3]) K.box(F, e, e + 0.3, y + 0.93, y + 2.1, 0.03, 0.12, L.paint, 4); }
      K.tint(GOLD); K.box(F, 0, 13, y + 2.08, y + 2.2, 0, 0.3, L.paint, 4);
    }
    // the stage, and the arch over it with its curtain
    { const F = H.F(14, D, 14, q0), l = F.l, b = { c: l / 2, w: l - 1.5, y: 0.9, h: 5.2, flat: true }; K.tint('#6a4a30'); K.quad(F, 0, l, 0, 0.9, 0, L.planks, 2); H.flat(14, W, q0, D, 0.9, true, '#a87c52', L.planks, 2.4);
      K.tint(CREAM); K.pierced(F, 0, l, 0.9, h, [b], L.paint, -0.05, 4); K.soffit(F, b, -0.05, -0.4, L.paint); K.tint(GOLD); K.box(F, 0.55, 0.8, 0.9, 6.3, 0, 0.12, L.paint, 4); K.box(F, l - 0.8, l - 0.55, 0.9, 6.3, 0, 0.12, L.paint, 4); K.box(F, 0.55, l - 0.55, 6.1, 6.4, 0, 0.14, L.paint, 4);
      for (let i = 0; i < 28; i++) { const x = 0.75 + (i + 0.5) * (l - 1.5) / 28, r = (l - 1.5) / 56 * 1.15, p = F.at(x, 0, -0.55); K.tint(i % 2 ? '#7a1c27' : '#8e2430'); K.prism(p[0], p[2], r, r, i % 14 < 3 || i % 14 > 10 ? 4.6 : 4.85, 6.1, 6, L.paint); }
      K.tint('#5a7f98'); const S = H.F(W - 0.15, D, W - 0.15, q0); K.quad(S, 0, S.l, 0.9, 6.4, 0, L.paint, 4); 
      // (the painted cloth at the back: a low sun, and hills one behind another)
      K.tint('#f0c987'); K.disc(S, S.l * 0.68, 4.1, 0.5, 0.01, L.paint, 20);
      for (const [j, [tint, y, h, f]] of [['#7f9fae', 3, 0.7, 1.1], ['#7d9a6a', 2.3, 0.5, 1.7], ['#54734a', 1.6, 0.35, 2.3]].entries()) { const n = 18, H2 = i => y + h * (Math.sin(i / n * TAU * f / 2 + j * 1.9) + 0.35 * Math.sin(i / n * TAU * f * 1.6 + j)); K.tint(tint); for (let i = 0; i < n; i++) K.four(S, [[i * S.l / n, 0.9], [(i + 1) * S.l / n, 0.9], [(i + 1) * S.l / n, H2(i + 1)], [i * S.l / n, H2(i)]], 0.02 + j * 0.01, L.paint); } }
    for (let i = 0; i < 6; i++) H.lamp(14.4, 8.4 + i, 1.0, 0.12, 0.3);
    void R;
  },
  // (a village's church: whitewashed walls, arches of granite across it that carry a roof of wood, a choir over the door and a gilt altarpiece)
  parish(H, o, R) {
    const { K } = H, W = o.w, D = o.d, m = W / 2, E = 5.4, A = 8.6, WH = '#efe8d9', GR = '#a79d8c', WO = '#d2a878', GO = '#c39a4c', roof = s => A - Math.abs(s - m) / m * (A - E);
    H.flat(0, 7, 0, 5.3, 0, true, '#b9ae9c', L.slab, 1.8); H.flat(0, W, 5.3, D, 0, true, '#b9ae9c', L.slab, 1.8); H.flat(m - 0.6, m + 0.6, 5.6, D - 3.6, 0.012, true, '#7d1f29');
    // under the choir: its ceiling of beams, its front with a rail
    H.front(WH, { jamb: '#b7ad9b', H: 3.6 }); H.wall(0, 0, 0, 5.3, 3.6, WH, { cornice: '' }); H.wall(7, 5.3, 7, 0, 3.6, WH, { cornice: '' }); H.flat(0, 7, 0, 5.3, 3.6, false, WO, L.planks, 2);
    { const I = H.F(W, 5.3, 0, 5.3); K.tint(WH); K.quad(I, 0, W - 7, 0, E, 0, L.paint, 4); K.four(I, [[0, E], [W - 7, E], [W - 7, roof(7)], [0, E]], 0, L.paint, 4);
      K.tint(WO); K.box(I, W - 7, W, 3.45, 3.75, -0.2, 0.05, L.planks, 2); K.box(I, W - 7, W, 4.6, 4.7, -0.1, 0, L.planks, 2); for (let x = W - 6.85; x < W; x += 0.28) K.box(I, x - 0.03, x + 0.03, 3.75, 4.6, -0.08, -0.02, L.planks, 2);
      const B = H.F(7, 0.9, 0, 0.9); K.tint(WH); K.quad(B, 0, 7, 3.6, E, 0, L.paint, 4); K.four(B, [[0, E], [7, E], [7 - m, A], [0, roof(7)]], 0, L.paint, 4); K.tint('#ffffff'); K.disc(B, 7 - 4.45, 6.3, 0.8, 0.03, L.rose, 24);
      H.flat(0, 7, 0.9, 5.3, 3.75, true, WO, L.planks, 2); for (const [a, b, c, d] of [[0, 0.9, 0, 5.3], [7, 5.3, 7, 0.9]]) { const F = H.F(a, b, c, d); K.tint(WH); K.quad(F, 0, F.l, 3.6, a ? roof(7) : E, 0, L.paint, 4); } }
    // the nave: its walls, with their windows high up, and the granite below
    for (const e of [0, 1]) { const F = e ? H.wall(W, D, W, 5.3, E, WH, { d: 1.05, lay: L.stone, wood: '#b3a998', cornice: '' }) : H.wall(0, 5.3, 0, D, E, WH, { d: 1.05, lay: L.stone, wood: '#b3a998', cornice: '' }); if (e) for (const x of [1.7, 5.9, 10.4]) H.window(F, x, 2.6, 0.75, 1.7, x); }
    { const F = H.wall(0, D, W, D, E, WH, { cornice: '' }); K.tint(WH); K.four(F, [[0, E], [W, E], [m, A], [m, A]], 0, L.paint, 4);
      // the altarpiece: its foot, three panels between gilt columns, and its top
      K.tint('#8a6a34'); K.box(F, m - 2.5, m + 2.5, 0, 1.35, 0, 0.45, L.planks, 1.4); K.tint(GO); K.box(F, m - 2.6, m + 2.6, 1.35, 1.5, 0, 0.5, L.paint); K.box(F, m - 2.5, m + 2.5, 1.5, 4.5, 0, 0.12, L.paint); K.box(F, m - 2.7, m + 2.7, 4.5, 4.75, 0, 0.55, L.paint); K.box(F, m - 1.1, m + 1.1, 4.75, 6.1, 0, 0.2, L.paint); K.box(F, m - 1.25, m + 1.25, 6.1, 6.25, 0, 0.4, L.paint);
      for (const [c, w, t] of [[m - 1.6, 1.15, '#41586f'], [m, 1.5, '#5c2430'], [m + 1.6, 1.15, '#41586f']]) K.arch(F, c, 1.7, w, 2.6, { lay: L.paint, z: 0.16, tint: t, stone: '#e0bd6d', frame: 0.09, out: 0.26 });
      for (const x of [m - 2.35, m - 0.88, m + 0.88, m + 2.35]) { const p = F.at(x, 0, 0.34); K.tint('#d8b25c'); K.prism(p[0], p[2], 0.11, 0.09, 1.5, 4.5, 8, L.paint); }
      K.tint('#efe3c4'); K.box(F, m - 0.05, m + 0.05, 4.95, 5.95, 0.2, 0.26, L.paint); K.box(F, m - 0.32, m + 0.32, 5.5, 5.6, 0.2, 0.26, L.paint); }
    // the roof of wood, its rafters, and the arches of granite under it
    for (const e of [-1, 1]) { const x = e < 0 ? 0 : W, n = [-e * (A - E), -m, 0], l = Math.hypot(n[0], n[1]); K.tint(WO); H.B.quad([x, E, -0.9], [x, E, -D], [m, A, -D], [m, A, -0.9], [n[0] / l, n[1] / l, 0], [0, 0, D / 2, l / 2], [L.planks, 1, 0, 0]);
      for (let q = 1.5; q < D; q += 0.9) { const g = 0.07, d = 0.14, P = (u, z, k) => { const s = x + (m - x) * u; return [s + n[0] / l * k, E + (A - E) * u + n[1] / l * k, -q + z]; }; K.tint('#a9825a'); H.B.quad(P(0, g, d), P(0, -g, d), P(1, -g, d), P(1, g, d), [n[0] / l, n[1] / l, 0], [0, 0, 0.1, 2], [L.planks, 1, 0, 0]); for (const z of [-1, 1]) H.B.quad(P(0, z * g, 0), P(0, z * g, d), P(1, z * g, d), P(1, z * g, 0), [0, 0, z], [0, 0, 0.1, 2], [L.planks, 1, 0, 0]); } }
    for (const q of [6.1, 10.6, D - 4]) {
      const h = { c: m, w: W - 1, y: 0, h: 7.6 }, hole = { ...h, h: 7.4 }, { P, sp } = K.curve(hole, 14);
      for (const s of [-1, 1]) { const Y = s > 0 ? H.F(0, q - 0.3, W, q - 0.3) : H.F(W, q + 0.3, 0, q + 0.3); K.tint(GR); K.quad(Y, 0, 0.5, 0, sp, 0, L.stone); K.quad(Y, W - 0.5, W, 0, sp, 0, L.stone); K.four(Y, [[0, sp], [0.5, sp], [0.5, sp], [0, E]], 0, L.stone);
        for (let i = 0; i + 1 < P.length; i++) K.four(Y, [P[i], P[i + 1], [P[i + 1][0], Math.max(P[i + 1][1], roof(P[i + 1][0]))], [P[i][0], Math.max(P[i][1], roof(P[i][0]))]], 0, L.stone); K.four(Y, [[W - 0.5, sp], [W, sp], [W, E], [W - 0.5, roof(0.5)]], 0, L.stone); K.four(Y, [[0, sp], [0.5, sp], [0.5, roof(0.5)], [0, E]], 0, L.stone);
        if (s > 0) K.soffit(Y, hole, 0, -0.6, L.stone); }
    }
    H.flat(0, W, D - 3.9, D, 0.15, true, '#a79d8c', L.slab, 1.4); { const S = H.F(0, D - 3.9, W, D - 3.9); K.tint('#a79d8c'); K.quad(S, 0, W, 0, 0.15, 0, L.stone); }
    void R;
  },
  church(H, o, R) {
    const { K } = H, C = CHURCH, m = o.w / 2, F0 = C.front, N = C.nave, W = o.w, ST = '#e4d8be', DK = '#d3c6aa', q = u => u + F0, sp = C.spring, top = C.top, t = C.wall / 2;
    H.flat(0, W, 0, 47.6, 0, true, '#e6dfd0', L.slab, 2.2); H.flat(5.6, 16.8, 47.6, o.d, 0, true, '#e6dfd0', L.slab, 2.2);
    H.flat(m - 0.75, m + 0.75, o.T, q(12.6), 0.012, true, '#7d1f29');
    // (the curve of the vault: half of it, from its springing to its ridge)
    const V = Array.from({ length: 7 }, (_, i) => { const a = i / 6; return [N * (1 - a * a * 0.4 - a * 0.6), sp + (top - sp) * Math.sin(a * Math.PI / 2)]; });
    // a stretch of vault along the nave, and its ribs
    const vault = (u0, u1) => { for (const e of [-1, 1]) for (let i = 0; i < 6; i++) { const [a, ya] = V[i], [b, yb] = V[i + 1], l = Math.hypot(b - a, yb - ya), n = [-e * (yb - ya) / l, -(a - b) / l, 0]; K.tint('#ece2cb'); H.B.quad([m + e * a, ya, -q(u0)], [m + e * a, ya, -q(u1)], [m + e * b, yb, -q(u1)], [m + e * b, yb, -q(u0)], n, [q(u0) / 3, i * 0.4, q(u1) / 3, i * 0.4 + 0.4], [L.stone, 1, 0, 0]); } };
    const rib = u => { for (const e of [-1, 1]) for (let i = 0; i < 6; i++) { const [a, ya] = V[i], [b, yb] = V[i + 1], l = Math.hypot(b - a, yb - ya), n = [-e * (yb - ya) / l, -(a - b) / l, 0], g = 0.28, s = [L.stone, 1, 0, 0], P = (r, y, z, k) => [m + e * r + n[0] * k, y + n[1] * k, -q(u) + z]; K.tint(DK); H.B.quad(P(a, ya, g, g), P(a, ya, -g, g), P(b, yb, -g, g), P(b, yb, g, g), n, [0, 0, 0.2, l / 3], s); for (const d of [-1, 1]) H.B.quad(P(a, ya, d * g, 0), P(a, ya, d * g, g), P(b, yb, d * g, g), P(b, yb, d * g, 0), [0, 0, d], [0, 0, 0.1, l / 3], s); } };
    // the wall over the nave's arches, seen from the nave and from the aisle, with the thickness of its arches
    for (const [u0, u1, n] of C.bays) {
      vault(u0 - (u0 < -30 ? 0.1 : 0), u1); for (let i = 0; i <= n; i++) rib(Math.max(-33.6, Math.min(11.7, u0 + (u1 - u0) * i / n)));
      const w = (u1 - u0) / n;
      for (const e of [-1, 1]) {
        const I = e < 0 ? H.F(m - N + t, q(u0), m - N + t, q(u1)) : H.F(m + N - t, q(u1), m + N - t, q(u0)), O = e < 0 ? H.F(m - N - t, q(u1), m - N - t, q(u0)) : H.F(m + N + t, q(u0), m + N + t, q(u1)), holes = Array.from({ length: n }, (_, i) => ({ c: (i + 0.5) * w, w: w - 1.25, y: 0, h: 8.6, pointed: true }));
        K.tint(ST); K.pierced(I, 0, I.l, 0, sp + 0.05, holes, L.stone); K.pierced(O, 0, O.l, 0, C.aisle, holes, L.stone); K.tint(DK); for (const h of holes) { K.soffit(I, h, 0, -C.wall, L.stone); H.window(I, h.c, 10.1, 1.15, 2.2, h.c + e); }
        K.tint(DK); K.box(I, 0, I.l, 9.3, 9.6, 0, 0.18, L.stone);
        for (let i = 0; i <= n; i++) { const x = Math.max(0.3, Math.min(I.l - 0.3, i * w)); K.tint(DK); K.box(I, x - 0.22, x + 0.22, 0, sp, 0, 0.24, L.stone); }
        // (the aisle: its ceiling with its ribs, and its outer wall with its windows)
        const s0 = e < 0 ? 0 : m + N + t, s1 = e < 0 ? m - N - t : W, X = e < 0 ? H.F(0, q(u0), 0, q(u1)) : H.F(W, q(u1), W, q(u0));
        H.flat(s0, s1, q(u0) - 0.2, q(u1), C.aisle, false, '#e9dfc8', L.stone, 3); K.tint(ST); K.quad(X, -0.2, X.l + 0.2, 0, C.aisle, 0, L.stone);
        for (let i = 0; i <= n; i++) { const a = Math.max(-33.7, u0 + (u1 - u0) * i / n), Y = H.F(s0, q(a), s1, q(a)); K.tint(DK); K.box(Y, 0, Y.l, C.aisle - 0.35, C.aisle, -0.2, 0.2, L.stone); if (i < n) H.window(X, (e < 0 ? i + 0.5 : n - i - 0.5) * w, 3, 1.5, 4.8, i * 2 + e); }
      }
    }
    // the front, from inside: the rose window over the door
    { const I = H.front(ST, { jamb: ST, H: C.aisle, lay: L.stone, k: 3 }), c = I.l / 2; K.tint(ST); K.quad(I, c - N, c + N, C.aisle, top, 0, L.stone); K.tint('#ffffff'); K.disc(I, c, 13, 2.2, 0.05, L.rose, 28);
      const n = 16; for (let r = 0; r < 3; r++) for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 0.86) / n * TAU, r0 = 0.45 + r * 0.55, r1 = r0 + 0.47; H.G.tint(['#2f62b8', '#b8323c', '#d8a53a', '#3f9a5c', '#7a4aa8'][(i + r * 2) % 5]); const P = (g, k) => I.at(c + Math.cos(g) * k, 13 + Math.sin(g) * k, 0.08); H.G.quadN(P(a, r0), P(a, r1), P(b, r1), P(b, r0), I.n, [[0, 0], [1, 0], [1, 1], [0, 1]]); } }
    // the crossing: its arms, as high as the nave, and the lantern over the middle
    const k = 4, L1 = 21;
    for (const e of [-1, 1]) {
      const X = e < 0 ? H.F(0, q(-N), 0, q(N)) : H.F(W, q(N), W, q(-N)); K.tint(ST); K.quad(X, 0, X.l, 0, top, 0, L.stone); H.window(X, X.l / 2, 4.6, 2.6, 8.4, 9 + e);
      const s0 = e < 0 ? 0 : m + N, s1 = e < 0 ? m - N : W, l = s1 - s0, c = l / 2 - e * 0.2, hole = c => ({ c, w: 4, y: 0, h: 8.6, pointed: true });
      // (the arch from each aisle into the arm: both its faces)
      for (const u of [-N, N]) { const Y = H.F(s0, q(u), s1, q(u)), Z = H.F(s1, q(u), s0, q(u)); K.tint(ST); K.pierced(Y, 0, l, 0, u < 0 ? C.aisle : top, [hole(c)], L.stone, 0.2); K.pierced(Z, 0, l, 0, u < 0 ? top : C.aisle, [hole(l - c)], L.stone, 0.2); K.tint(DK); K.soffit(Y, hole(c), 0.2, -0.2, L.stone); }
    }
    for (const u of [-N, N]) { const e = u < 0 ? 1 : -1, Y = e > 0 ? H.F(m + N, q(u), m - N, q(u)) : H.F(m - N, q(u), m + N, q(u)); K.tint(ST); for (const d of [-1, 1]) for (let i = 0; i < 6; i++) { const [a, ya] = V[i], [b, yb] = V[i + 1], P = [[N + d * a, ya], [N + d * b, yb], [N + d * b, top], [N + d * a, top]]; K.four(Y, d < 0 ? P : P.reverse(), 0.01, L.stone); } }
    H.flat(0, W, q(-N), q(-k), top, false, '#e9dfc8', L.stone, 3); H.flat(0, W, q(k), q(N), top, false, '#e9dfc8', L.stone, 3); H.flat(0, m - k, q(-k), q(k), top, false, '#e9dfc8', L.stone, 3); H.flat(m + k, W, q(-k), q(k), top, false, '#e9dfc8', L.stone, 3);
    for (const X of [H.F(m - k, q(-k), m - k, q(k)), H.F(m + k, q(k), m + k, q(-k)), H.F(m + k, q(-k), m - k, q(-k)), H.F(m - k, q(k), m + k, q(k))]) { K.tint(ST); K.quad(X, 0, X.l, top, L1, 0, L.stone); K.tint(DK); K.box(X, 0, X.l, top, top + 0.3, 0, 0.2, L.stone); for (const x of [X.l * 0.28, X.l * 0.72]) H.window(X, x, top + 1, 1.2, 3, x); K.tint('#ece2cb'); const a = X.at(0, L1, 0), b = X.at(X.l, L1, 0), c = [m, L1 + 2.4, -F0], n = [X.n[0] * 0.5, -0.86, X.n[2] * 0.5]; H.B.quad(a, b, c, c, n, [0, 0, 2, 1], [L.stone, 1, 0, 0]); }
    for (const e of [-1, 1]) for (const f of [-1, 1]) H.column(m + e * N, q(f * N), 0.62, 9.4, ST);
    // the ends of the aisles, and the apse with its windows
    for (const e of [-1, 1]) { const Y = e < 0 ? H.F(0, 47.6, m - N, 47.6) : H.F(m + N, 47.6, W, 47.6); K.tint(ST); K.quad(Y, 0, Y.l, 0, C.aisle, 0, L.stone); H.window(Y, Y.l / 2, 3.4, 1.4, 4.4, 4 + e); const X = e < 0 ? H.F(m - N, 47.6, m - N, q(C.apse)) : H.F(m + N, q(C.apse), m + N, 47.6); K.tint(ST); K.quad(X, 0, X.l, 0, sp + 0.05, 0, L.stone); }
    vault(11.9, C.apse); rib(C.apse);
    for (let i = 0; i < 5; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5, b = a + Math.PI / 5, P = g => [m + Math.sin(g) * N, q(C.apse) + Math.cos(g) * N], [x0, z0] = P(a), [x1, z1] = P(b), X = H.F(x0, z0, x1, z1), c = [m, top, -q(C.apse)], g = (a + b) / 2;
      K.tint(ST); K.quad(X, 0, X.l, 0, sp, 0, L.stone); H.window(X, X.l / 2, 4.2, 1.5, 6.6, 20 + i); K.tint(DK); K.box(X, -0.12, 0.12, 0, sp, 0, 0.2, L.stone); K.box(X, 0, X.l, sp - 0.3, sp, 0, 0.2, L.stone);
      K.tint('#7f9cb8'); H.B.quad(X.at(0, sp, 0), X.at(X.l, sp, 0), c, c, [-Math.sin(g) * 0.55, -0.62, Math.cos(g) * 0.55], [0, 0, 1, 1.6], [L.paint, 1, 0, 0]);
    }
    for (const [s, z, r] of R.cols) H.column(s, z, r, 6.3, ST);
  },
};

// The shell of a hall, as cityrooms3d.js shell: { main, lamps, leaves, stained, lights }
export function grandShell(o) {
  const H = new Hall(o), R = roomOf(o), k = KINDS[o.kind];
  DRAW[o.own.style || k](H, o, R);
  H.B.wind();
  return { main: H.B.geometry(), lamps: H.Z.empty ? null : geo(H.Z), stained: H.G.empty ? null : geo(H.G), glass: H.W.empty ? null : geo(H.W), leaves: H.leaves(k === 'church'), lights: R.lights };
}
