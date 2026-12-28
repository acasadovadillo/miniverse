// The traffic (src/traffic.js) as it is seen: seven kinds of car made here once, each a body lofted over its side view (with its wheel
// arches, its windows, its lights and its lines painted on one canvas for all of them), and drawn all those of a kind in one go. The
// wheels turn and steer in the shader; the lamps are lit at night, the red ones when it brakes, and the amber ones when it is going to
// turn. Farther than NEAR m, a plain one with a tenth of the triangles. And the lit lenses of the traffic lights. Metres, y up, +z ahead.
import * as THREE from 'three';
import { KINDS, COLOURS } from '../traffic.js';
import { postsIn, lampOf, clock } from '../world/streetnet.js';
import { Settings } from '../settings.js';
import { ihash } from '../util.js';

const CELL = 512, AW = 2048, AH = 1024, NEAR = { performance: 26, balanced: 38, quality: 55 };
// Of each kind: its outline from the side ([z, y] from the tail to the nose), where its belt line is, its wheels, the bottom of the
// windscreen and the rear window (z), its side windows ([from, to] with the pillars between), its lamps
const SPEC = [
  { top: [[-1.84, 0.8], [-1.77, 1.06], [-1.52, 1.38], [-1.12, 1.46], [0.1, 1.48], [0.5, 1.41], [1.1, 0.99], [1.64, 0.84], [1.84, 0.64]], belt: 0.93, wheels: [-1.17, 1.2], r: 0.3, ws: [0.46, 1.1], rw: [-1.77, -1.48], glass: [[-1.42, -0.42], [-0.34, 0.98]] },
  { top: [[-2.1, 0.8], [-2.02, 1.03], [-1.7, 1.34], [-1.25, 1.43], [0, 1.45], [0.42, 1.38], [1.17, 0.98], [1.88, 0.82], [2.1, 0.62]], belt: 0.93, wheels: [-1.28, 1.34], r: 0.32, ws: [0.38, 1.17], rw: [-2.02, -1.64], glass: [[-1.62, -0.52], [-0.44, 1.0]] },
  { top: [[-2.32, 0.78], [-2.27, 1.02], [-1.72, 1.07], [-1.02, 1.38], [-0.5, 1.43], [0.1, 1.42], [0.5, 1.35], [1.28, 0.97], [2.08, 0.81], [2.32, 0.62]], belt: 0.93, wheels: [-1.4, 1.44], r: 0.32, ws: [0.46, 1.28], rw: [-1.7, -1.0], glass: [[-1.42, -0.42], [-0.34, 1.1]] },
  { top: [[-2.2, 0.9], [-2.12, 1.2], [-1.88, 1.55], [-1.4, 1.63], [0.05, 1.64], [0.45, 1.57], [1.12, 1.12], [1.97, 0.98], [2.2, 0.74]], belt: 1.06, wheels: [-1.32, 1.36], r: 0.36, ws: [0.42, 1.12], rw: [-2.11, -1.84], glass: [[-1.78, -1.3], [-1.24, -0.46], [-0.38, 0.95]], sill: 0.3 },
  { top: [[-2.45, 1.1], [-2.42, 1.88], [-2.26, 1.94], [0.6, 1.95], [0.95, 1.87], [1.62, 1.16], [2.24, 0.98], [2.45, 0.7]], belt: 1.1, wheels: [-1.52, 1.6], r: 0.33, ws: [0.92, 1.62], rw: [-2.45, -2.4], glass: [[0.3, 1.42]] },
  null,
  { top: [[-5.6, 1.1], [-5.56, 2.86], [-5.34, 3.02], [5.24, 3.05], [5.46, 2.9], [5.56, 1.3], [5.6, 0.9]], belt: 1.2, wheels: [-2.85, 2.95], r: 0.48, ws: [5.42, 5.57], rw: [-5.58, -5.5], glass: [[-5.2, -3.6], [-3.5, -1.9], [-1.8, -0.2], [-0.1, 1.5], [1.6, 3.2], [3.3, 5.3]], sill: 0.3 },
];
SPEC[5] = SPEC[2];
const lerpAt = (P, z) => { if (z <= P[0][0]) return P[0][1]; for (let i = 1; i < P.length; i++) if (z <= P[i][0]) { const a = P[i - 1], b = P[i]; return a[1] + (b[1] - a[1]) * (z - a[0]) / ((b[0] - a[0]) || 1); } return P[P.length - 1][1]; };

// ---------- the pictures ----------
// In the cell of a kind: its side (nose to the right) above, then its roof, and its front and its back below. In alpha what it is: 1 paint
// (the colour of the car), ½ its own colour, 0 glass
const SIDE_H = 190, TOP_H = 170, END_H = CELL - SIDE_H - TOP_H;
function maps(k) {
  const K = KINDS[k], cx = (k % 4) * CELL, cy = (k >> 2) * CELL, L = K.l + 0.03, W = K.w + 0.02, H = K.h + 0.05;
  return {
    side: (z, y) => [cx + (z + L) / (2 * L) * CELL, cy + SIDE_H - 2 - y / H * (SIDE_H - 4)], top: (z, x) => [cx + (z + L) / (2 * L) * CELL, cy + SIDE_H + TOP_H / 2 + x / W * (TOP_H / 2 - 2)],
    front: (x, y) => [cx + CELL / 4 + x / W * (CELL / 4 - 2), cy + CELL - 2 - y / H * (END_H - 4)], back: (x, y) => [cx + CELL * 3 / 4 + x / W * (CELL / 4 - 2), cy + CELL - 2 - y / H * (END_H - 4)],
  };
}
let atlas = null;
function paint() {
  const small = Settings.v.people === 'performance' ? 0.5 : 1, w = AW * small, h = AH * small, c = document.createElement('canvas'), k = document.createElement('canvas'); c.width = k.width = w; c.height = k.height = h;
  const g = c.getContext('2d', { willReadFrequently: true }), m = k.getContext('2d', { willReadFrequently: true });
  for (const q of [g, m]) { q.scale(small, small); q.lineJoin = 'round'; }
  g.fillStyle = '#fff'; g.fillRect(0, 0, AW, AH); m.fillStyle = '#fff'; m.fillRect(0, 0, AW, AH);
  const WHAT = ['#000', '#808080', '#fff'];
  // (what: 0 glass, 1 its own colour, 2 paint)
  const poly = (pts, f, what) => { for (const [q, s] of [[g, f], [m, WHAT[what]]]) { q.fillStyle = s; q.beginPath(); pts.forEach((p, i) => (i ? q.lineTo(...p) : q.moveTo(...p))); q.closePath(); q.fill(); } };
  const line = (pts, f, wd, what = 1) => { for (const [q, s] of [[g, f], [m, WHAT[what]]]) { q.strokeStyle = s; q.lineWidth = wd; q.beginPath(); pts.forEach((p, i) => (i ? q.lineTo(...p) : q.moveTo(...p))); q.stroke(); } };
  const glassOf = (a, b) => { const q = g.createLinearGradient(a[0], a[1], b[0], b[1]); q.addColorStop(0, '#46525a'); q.addColorStop(0.5, '#242c31'); q.addColorStop(1, '#151a1d'); return q; };
  KINDS.forEach((K, i) => {
    const S = SPEC[i], M = maps(i), T = z => lerpAt(S.top, z), L = K.l, W = K.w, B = S.belt, bus = K.id === 'bus', van = K.id === 'van', rect = (F, a, b, c0, d, f, what) => poly([F(a, b), F(c0, b), F(c0, d), F(a, d)], f, what), sill = S.sill || 0.22;
    // the side: the dirt and the shade low down, the black sills, the doors
    const q = g.createLinearGradient(0, M.side(0, B)[1], 0, M.side(0, sill)[1]); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(38,34,30,.4)'); g.fillStyle = q; { const a = M.side(-L, B), b = M.side(L, 0); g.fillRect(a[0], a[1], b[0] - a[0], b[1] - a[1]); }
    rect(M.side, -L, 0, L, sill + 0.09, '#1c1d1f', 1);
    for (const z of S.wheels) { const c0 = M.side(z, S.r), e = M.side(z + S.r + 0.09, S.r); for (const [Q, f] of [[g, '#0c0c0d'], [m, WHAT[1]]]) { Q.fillStyle = f; Q.beginPath(); Q.ellipse(c0[0], c0[1], e[0] - c0[0], c0[1] - M.side(0, S.r * 2 + 0.09)[1], 0, 0, 7); Q.fill(); } }
    line([M.side(-L, B - 0.2), M.side(L - 0.5, B - 0.21)], 'rgba(0,0,0,.18)', 1.6, 2);
    // (its windows: from the belt to under the roof, black between)
    const up = z => T(z) - (bus ? 0.42 : 0.1), lo = B + 0.05, win = (z0, z1, f, what) => { const P = []; for (let e = 0; e <= 12; e++) { const z = z0 + (z1 - z0) * e / 12; P.push(M.side(z, Math.max(lo, up(z)))); } P.push(M.side(z1, lo), M.side(z0, lo)); poly(P, f, what); };
    const a0 = S.glass[0][0], a1 = S.glass[S.glass.length - 1][1]; win(a0 - 0.05, a1 + 0.06, '#0e0f10', 1);
    for (const [z0, z1] of S.glass) win(z0, z1, glassOf(M.side(z0, up((z0 + z1) / 2)), M.side(z1, lo)), 0);
    if (bus) {
      rect(M.side, -L, B - 0.02, L, B - 0.2, '#f1efe8', 1); rect(M.side, -L, 0.66, L, 0.58, '#2c4f86', 1);
      for (const z of [-0.95, 4.1]) { rect(M.side, z - 0.6, 0.34, z + 0.6, 2.62, '#15181a', 1); for (const e of [-0.56, 0.03]) poly([M.side(z + e, 0.44), M.side(z + e + 0.53, 0.44), M.side(z + e + 0.53, 2.54), M.side(z + e, 2.54)], glassOf(M.side(z, 2.5), M.side(z, 0.4)), 0); }
    } else {
      const doors = van ? [0.22, 1.5] : S.glass.length > 1 ? [S.glass[S.glass.length - 1][0] - 0.04, S.glass[S.glass.length - 1][1] - 0.02] : [0, 1], gap = (z, y1) => line([M.side(z, y1), M.side(z, sill + 0.1)], 'rgba(12,12,12,.75)', 1.8);
      gap(doors[0], B); gap(doors[1], B - 0.06); if (!van) line([M.side(S.glass[S.glass.length - 2][0] + 0.08, B), M.side(S.wheels[0] + S.r + 0.16, 0.66), M.side(S.wheels[0] + S.r + 0.16, sill + 0.1)], 'rgba(12,12,12,.6)', 1.8);
      if (van) { line([M.side(-2.3, 1.72), M.side(0.1, 1.72)], 'rgba(0,0,0,.2)', 1.4, 2); line([M.side(-1.1, 1.72), M.side(-1.1, sill + 0.1)], 'rgba(12,12,12,.55)', 1.6); }
      for (const z of [doors[0] + 0.12, ...(van ? [-0.95] : [S.glass[S.glass.length - 2][0] + 0.2])]) rect(M.side, z, B - 0.1, z + 0.17, B - 0.065, '#2a2b2d', 1);
      if (K.id === 'taxi') { poly([M.side(-0.3, B - 0.08), M.side(0.62, B - 0.08), M.side(0.5, 0.42), M.side(-0.42, 0.42)], '#b3262b', 1); }
    }
    // (the ends of the lamps, round the corner)
    poly([M.side(L - 0.3, T(L - 0.3) - 0.13), M.side(L, T(L) - 0.03), M.side(L, T(L) - 0.17), M.side(L - 0.2, T(L) - 0.15)], '#59636a', 1); poly([M.side(L - 0.22, T(L - 0.3) - 0.14), M.side(L, T(L) - 0.05), M.side(L, T(L) - 0.15), M.side(L - 0.16, T(L) - 0.14)], '#b4c0c7', 1); rect(M.side, -L, bus ? 0.8 : B - 0.26, -L + (bus ? 0.05 : 0.2), bus ? 1.1 : B - 0.03, '#8f1a16', 1);
    // the roof, the windscreen, the rear window, the bonnet
    const wide = z => Math.max(0.3, W - 0.12 - 0.3 * Math.max(0, T(z) - B)), pane = (z0, z1) => { const f = glassOf(M.top(z0, -W), M.top(z1, W)); poly([M.top(z0, -wide(z0)), M.top(z1, -wide(z1)), M.top(z1, wide(z1)), M.top(z0, wide(z0))], f, 0); };
    pane(S.ws[0] + 0.05, S.ws[1] - 0.03); if (!van && !bus) pane(S.rw[0] + 0.02, S.rw[1] + 0.02);
    if (!bus) { for (const s of [-1, 1]) { line([M.top(S.ws[1] + 0.04, s * W * 0.78), M.top(L - 0.22, s * W * 0.62)], 'rgba(0,0,0,.28)', 1.6, 2); poly([M.top(L - 0.2, s * W * 0.93), M.top(L, s * W * 0.93), M.top(L, s * W * 0.48), M.top(L - 0.07, s * W * 0.52)], '#59636a', 1); poly([M.top(L - 0.15, s * W * 0.9), M.top(L, s * W * 0.9), M.top(L, s * W * 0.54), M.top(L - 0.05, s * W * 0.57)], '#b4c0c7', 1); } line([M.top(S.ws[1] + 0.03, -W * 0.8), M.top(S.ws[1] + 0.03, W * 0.8)], '#17181a', 4); }
    else { rect(M.top, -4, -0.6, -2.2, 0.6, '#d8d6d0', 1); rect(M.top, 1.4, -0.7, 3.4, 0.7, '#d8d6d0', 1); }
    // the front and the back: windows, grille, bumpers, lamps, plates
    const F = M.front, R = M.back, plate = (P, y) => { rect(P, -0.26, y, 0.26, y + 0.11, '#f4f4f0', 1); rect(P, -0.26, y, -0.215, y + 0.11, '#2447a8', 1); g.fillStyle = '#16181a'; const a = P(-0.19, y + 0.09), b = P(0.24, y + 0.02); for (let e = 0; e < 7; e++) g.fillRect(a[0] + (b[0] - a[0]) * (e + (e > 3 ? 0.4 : 0)) / 7.6, a[1], (b[0] - a[0]) / 11, b[1] - a[1]); };
    rect(F, -W, 0, W, sill + 0.12, '#1b1c1e', 1); rect(R, -W, 0, W, sill + 0.16, '#1b1c1e', 1);
    if (bus) {
      rect(F, -W * 0.94, 1.24, W * 0.94, 2.5, '#101315', 1); rect(F, -W * 0.9, 1.28, W * 0.9, 2.46, glassOf(F(-W, 2.5), F(W, 1.2)), 0); rect(F, -W * 0.8, 2.56, W * 0.8, 2.84, '#141414', 1); g.fillStyle = '#ffb02e'; { const a = F(-W * 0.6, 2.62); g.font = '600 13px Helvetica, Arial, sans-serif'; g.fillText('9  CENTRE', a[0], a[1]); }
      rect(R, -W * 0.8, 1.7, W * 0.8, 2.6, glassOf(R(-W, 2.6), R(W, 1.6)), 0); for (let y = 0.9; y < 1.5; y += 0.1) rect(R, -W * 0.6, y, W * 0.6, y + 0.04, '#5b1512', 1);
      for (const s of [-1, 1]) rect(F, s * W * 0.62, 0.66, s * W * 0.94, 0.9, '#d5dde2', 1); rect(F, -W, 1.2, W, 1.02, '#f1efe8', 1);
    } else {
      const y0 = T(L) - 0.03; rect(F, -W * 0.52, 0.33, W * 0.52, y0 - 0.1, '#141517', 1); for (let y = 0.36; y < y0 - 0.12; y += 0.05) line([F(-W * 0.5, y), F(W * 0.5, y)], '#3a3c3f', 1);
      for (const s of [-1, 1]) { rect(F, s * W * 0.48, y0 - 0.17, s * W * 0.98, y0 + 0.05, '#4a5359', 1); rect(F, s * W * 0.53, y0 - 0.15, s * W * 0.95, y0 + 0.03, '#b4c0c7', 1); rect(F, s * W * 0.66, 0.3, s * W * 0.86, 0.38, '#77797c', 1); }
      // (the rear window as it is seen from behind, and the boot lid under it)
      const zt = S.rw[1], yb = Math.max(B + 0.04, T(S.rw[0]) + (van ? -0.62 : 0.02)), yt = T(zt) - (van ? 0.14 : 0.02), wt = van ? W * 0.84 : wide(zt);
      if (van) { for (const s of [-1, 1]) poly([R(s * 0.05, yb), R(s * W * 0.82, yb), R(s * W * 0.8, yt), R(s * 0.05, yt)], glassOf(R(-W, yt), R(W, yb)), 0); line([R(0, 1.9), R(0, 0.4)], 'rgba(10,10,10,.8)', 2); }
      else { poly([R(-W * 0.82, yb), R(W * 0.82, yb), R(wt, yt), R(-wt, yt)], glassOf(R(-W, yt), R(W, yb)), 0); line([R(-W * 0.74, yb - 0.04), R(-W * 0.72, 0.5), R(W * 0.72, 0.5), R(W * 0.74, yb - 0.04)], 'rgba(10,10,10,.6)', 1.6); }
      for (const s of [-1, 1]) { const ya = van ? 0.8 : B - 0.26, yz = van ? 1.3 : B - 0.02; rect(R, s * W * (van ? 0.86 : 0.6), ya, s * W * 0.99, yz, '#9c1c18', 1); rect(R, s * W * (van ? 0.86 : 0.6), ya, s * W * 0.99, ya + 0.05, '#e8c9a8', 1); }
    }
    plate(F, bus ? 0.4 : 0.36); plate(R, bus ? 0.5 : van ? 0.62 : B - 0.28);
  });
  // The last cell: a wheel seen from outside, the tyre's tread, the lamps' glass, the sign on a taxi
  const X = 3 * CELL, Y = CELL, wc = 128, disc = (r, f) => { for (const [q, s] of [[g, f], [m, WHAT[1]]]) { q.fillStyle = s; q.beginPath(); q.arc(X + wc, Y + wc, r, 0, 7); q.fill(); } }; poly([[X, Y], [X + CELL, Y], [X + CELL, Y + CELL], [X, Y + CELL]], '#151515', 1);
  disc(126, '#17181a'); disc(88, '#0b0b0c'); disc(84, '#a9adb1'); disc(76, '#232426');
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, u = Math.cos(a), v = Math.sin(a), p = (r, s) => [X + wc + u * r - v * s, Y + wc + v * r + u * s]; poly([p(10, -13), p(80, -20), p(80, -4), p(20, 0), p(80, 4), p(80, 20), p(10, 13)], '#b9bdc1', 1); } disc(17, '#83878b'); disc(9, '#5b5f63');
  poly([[X + 260, Y], [X + 380, Y], [X + 380, Y + 120], [X + 260, Y + 120]], '#1a1b1c', 1); poly([[X + 390, Y], [X + 500, Y], [X + 500, Y + 60], [X + 390, Y + 60]], '#e9eef0', 1);
  poly([[X + 390, Y + 70], [X + 500, Y + 70], [X + 500, Y + 110], [X + 390, Y + 110]], '#f4f4ee', 1); g.fillStyle = '#1a1a1a'; g.font = '700 30px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.fillText('TAXI', X + 445, Y + 101);
  poly([[X + 260, Y + 140], [X + 380, Y + 140], [X + 380, Y + 250], [X + 260, Y + 250]], '#ffffff', 2);
  const p = g.getImageData(0, 0, w, h), a = m.getImageData(0, 0, w, h).data; for (let i = 0; i < a.length; i += 4) p.data[i + 3] = a[i];
  const t = new THREE.DataTexture(new Uint8Array(p.data.buffer), w, h); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (atlas = t);
}
const uvOf = p => [p[0] / AW, p[1] / AH], CELL8 = (x, y) => [(3 * CELL + x) / AW, (CELL + y) / AH];

// ---------- the shapes ----------
// aW: [x, z of its axle, its radius] of a wheel; else [0, 0, what lamp it is: 0 none, -1 ahead, -2 behind, -3 the amber ones, -4 always lit]
class Shape {
  constructor() { this.p = []; this.n = []; this.u = []; this.w = []; this.i = []; }
  v(x, y, z, n, u, w = [0, 0, 0]) { this.p.push(x, y, z); this.n.push(...n); this.u.push(...u); this.w.push(...w); return this.p.length / 3 - 1; }
  quad(P, n, U, w) { const k = P.map((q, i) => this.v(...q, n, U[i], w)); this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
  box(x0, y0, z0, x1, y1, z1, U) { const q = (a, b, c, d, n) => this.quad([a, b, c, d], n, [[U[0], U[3]], [U[2], U[3]], [U[2], U[1]], [U[0], U[1]]]); q([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); q([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]); q([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]); q([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]); q([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]); }
  geometry() {
    // (every triangle as its normals say)
    const { p, n, i } = this;
    for (let k = 0; k < i.length; k += 3) { const [a, b, c] = [i[k] * 3, i[k + 1] * 3, i[k + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], N = e => n[a + e] + n[b + e] + n[c + e]; if ((uy * vz - uz * vy) * N(0) + (uz * vx - ux * vz) * N(1) + (ux * vy - uy * vx) * N(2) < 0) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; } }
    const g = new THREE.BufferGeometry(), F = (k, a, s) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); F('position', p, 3); F('normal', n, 3); F('uv', this.u, 2); F('aW', this.w, 3); g.setIndex(i); return g;
  }
}
function car(k, far) {
  const K = KINDS[k], S = SPEC[k], M = maps(k), G = new Shape(), L = K.l, W = K.w, bus = K.id === 'bus', sill = S.sill || 0.22, T = z => lerpAt(S.top, z), R = S.r, ra = R + 0.07;
  // Its cuts across, from the tail to the nose
  const Z = new Set(S.top.map(p => p[0]));
  if (!far) { for (const w of S.wheels) for (const a of [-1, -0.97, -0.8, -0.5, 0, 0.5, 0.8, 0.97, 1]) Z.add(+(w + ra * a).toFixed(3)); for (const e of [-1, 1]) for (const d of [0.05, 0.16, 0.34]) Z.add(+(e * (L - d)).toFixed(3)); }
  const zs = [...Z].sort((a, b) => a - b).filter((z, i, A) => !i || z - A[i - 1] > 0.008), round = bus ? 0.05 : 0.17;
  const cut = z => {
    const d = L - Math.abs(z), w = W * (1 - (d < 0.5 ? round * Math.pow(1 - d / 0.5, 2.4) : 0)), t = T(z), b = Math.min(S.belt, t - 0.03), over = t - b, lean = bus ? 0.03 : K.id === 'van' ? 0.14 : 0.32;
    let a = sill + (d < 0.35 ? 0.05 * (1 - d / 0.35) : 0); if (!far) for (const q of S.wheels) { const e = Math.abs(z - q); if (e < ra) a = Math.max(a, R + Math.sqrt(ra * ra - e * e)); }
    const mid = Math.max(Math.min(0.6, b - 0.12), a + 0.05), wr = w - 0.03 - lean * over;
    if (far) return [[w - 0.06, sill], [w, 0.55], [w - 0.03, b], [wr - 0.04, t - 0.02], [0, t + 0.02]];
    return [[0, sill + 0.04], [w - 0.27, sill + 0.04], [w - 0.27, a], [w - 0.05, a], [w - 0.008, a + 0.03], [w, mid], [w - 0.012, b - 0.06], [w - 0.04, b], [wr + 0.012, b + over * 0.86], [wr - 0.07, t - 0.012], [wr * 0.55, t + (bus ? 0.02 : 0.018)], [0, t + (bus ? 0.025 : 0.03)]];
  };
  const C = zs.map(cut), m = C[0].length, N = zs.length, n = [];
  // (smooth all over: the normal of each corner from the four pieces round it)
  const P = (i, j) => [C[i][j][0], C[i][j][1], zs[i]], acc = C.map(c => c.map(() => [0, 0, 0]));
  for (let i = 0; i + 1 < N; i++) for (let j = 0; j + 1 < m; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1), u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const o = (j < (far ? 0 : 2)) ? 1 : (q[0] < 0 && Math.abs(q[0]) > Math.abs(q[1])) ? -1 : (q[1] < 0 && Math.abs(q[1]) >= Math.abs(q[0])) ? -1 : 1; for (const [x, y] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]]) for (let e = 0; e < 3; e++) acc[x][y][e] += q[e] * o; }
  for (const r of acc) for (const q of r) { const l = Math.hypot(...q) || 1; q[0] /= l; q[1] /= l; q[2] /= l; }
  const dark = CELL8(320, 60);
  for (let i = 0; i + 1 < N; i++) for (let j = 0; j + 1 < m; j++) {
    const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1), u = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]], q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...q); if (l < 1e-6) continue;
    const nx = Math.abs(q[0]) / l, nz = q[2] / l * (q[1] < 0 ? -1 : 1), under = !far && j < 3;
    const how = under ? null : nx > 0.55 ? (e => M.side(e[2], e[1])) : Math.abs(nz) > (bus ? 0.5 : 0.8) ? (zs[i] > 0 ? e => M.front(e[0], e[1]) : e => M.back(e[0], e[1])) : e => M.top(e[2], e[0]);
    for (const s of [1, -1]) {
      const Q = [a, b, c, d].map(e => [e[0] * s, e[1], e[2]]), nn = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([x, y]) => [acc[x][y][0] * s, acc[x][y][1], acc[x][y][2]]), ks = Q.map((e, h) => G.v(...e, under ? [s, -0.2, 0] : nn[h], how ? uvOf(how(e)) : dark));
      G.i.push(ks[0], ks[1], ks[2], ks[0], ks[2], ks[3]);
    }
  }
  // The flat ends
  for (const [i, F, s] of [[0, M.back, -1], [N - 1, M.front, 1]]) for (let j = far ? 0 : 4; j + 1 < m; j++) { const a = C[i][j], b = C[i][j + 1], z = zs[i]; if (Math.abs(b[1] - a[1]) < 1e-4) continue; const Q = [[-a[0], a[1], z], [a[0], a[1], z], [b[0], b[1], z], [-b[0], b[1], z]]; G.quad(Q, [0, 0, s], Q.map(e => uvOf(F(e[0], e[1])))); }
  // The wheels: outside the disc and the tread
  const seg = far ? 8 : bus ? 18 : 14, tw = bus ? 0.28 : 0.2;
  for (const zw of S.wheels) for (const s of [1, -1]) {
    const xo = s * (W - 0.015), pv = [s * (W - 0.1), zw * (1), R], c = G.v(xo, R, zw, [s, 0, 0], CELL8(128, 128), pv), ring = [];
    for (let e = 0; e <= seg; e++) { const a = e / seg * Math.PI * 2, y = R + Math.sin(a) * R, z = zw + Math.cos(a) * R; ring.push(G.v(xo, y, z, [s, 0, 0], CELL8(128 + Math.cos(a) * 125, 128 + Math.sin(a) * 125), pv)); }
    for (let e = 0; e < seg; e++) G.i.push(c, ring[e], ring[e + 1]);
    if (!far) for (let e = 0; e < seg; e++) { const A = e / seg * Math.PI * 2, B = (e + 1) / seg * Math.PI * 2, q = (a, x) => [x, R + Math.sin(a) * R, zw + Math.cos(a) * R], ks = [[A, xo], [B, xo], [B, xo - s * tw], [A, xo - s * tw]].map(([a, x]) => G.v(...q(a, x), [0, Math.sin(a), Math.cos(a)], dark, pv)); G.i.push(ks[0], ks[1], ks[2], ks[0], ks[2], ks[3]); }
  }
  // The lamps, a little out of the ends, and lit by the shader
  const lamp = CELL8(440, 30), at = (x0, x1, y0, y1, z, what) => { const s = Math.sign(z); G.quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], [0, 0, s], [lamp, lamp, lamp, lamp], [0, 0, what]); };
  const e = 0.012, yh = bus ? 0.7 : T(L) - 0.15, wf = W * (1 - round), van = K.id === 'van', yr = bus ? 0.82 : van ? 0.9 : S.belt - 0.24;
  for (const s of [1, -1]) {
    at(s * wf * 0.6, s * wf * 0.92, yh, yh + 0.12, L + e, -1); at(s * wf * (van ? 0.88 : 0.66), s * wf * 0.98, yr, yr + (van || bus ? 0.26 : 0.1), -L - e, -2);
    if (!far) { at(s * wf * 0.95, s * wf * 1.0, yh, yh + 0.12, L + e * 0.6, -3); at(s * wf * (van ? 0.88 : 0.66), s * wf * 0.98, yr - 0.07, yr - 0.015, -L - e, -3); }
  }
  // Mirrors, and the sign of a taxi
  const pt = CELL8(300, 190), pU = [...pt, ...pt];
  if (!far && !bus) for (const s of [1, -1]) { const z = S.ws[1] - 0.28, x = s * (W + 0.01); G.box(Math.min(x, x + s * 0.17), S.belt + 0.03, z - 0.05, Math.max(x, x + s * 0.17), S.belt + 0.17, z + 0.06, pU); }
  if (K.id === 'taxi') { const a = CELL8(392, 72), b = CELL8(498, 108); G.box(-0.3, 1.43, -0.22, 0.3, 1.6, -0.06, [...a, ...b]); }
  return G.geometry();
}

// ---------- the material ----------
// iD of each car: how far its wheels have turned, how much they steer, its brakes (-1: parked, all out), its indicators (-1 left, 1 right)
const U = { tNight: { value: 0 }, tBlink: { value: 0 }, tSky: { value: new THREE.Color() }, tLow: { value: new THREE.Color() } };
function material(map) {
  const m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    const turn = v => `if (aW.z > 0.0) { float a = iD.x / aW.z, s = sin(a), c = cos(a); ${v} }`;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aW; attribute vec4 iD; varying float vLamp; varying vec4 vD; varying vec3 vR; varying float vSide;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${turn('objectNormal.yz = vec2(objectNormal.y * c - objectNormal.z * s, objectNormal.y * s + objectNormal.z * c); if (aW.y > 0.0) { float p = sin(iD.y), q = cos(iD.y); objectNormal.xz = vec2(objectNormal.x * q + objectNormal.z * p, objectNormal.z * q - objectNormal.x * p); }')}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${turn('vec3 d = transformed - vec3(aW.x, aW.z, aW.y); d.yz = vec2(d.y * c - d.z * s, d.y * s + d.z * c); if (aW.y > 0.0) { float p = sin(iD.y), q = cos(iD.y); d.xz = vec2(d.x * q + d.z * p, d.z * q - d.x * p); } transformed = d + vec3(aW.x, aW.z, aW.y);')}
        vLamp = aW.z < 0.0 ? -aW.z : 0.0; vD = iD; vSide = sign(position.x);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec3 e = normalize(mvPosition.xyz), N = normalize(transformedNormal); vR = (vec4(reflect(e, N), 0.0) * viewMatrix).xyz; vR = vec3(vR.y, 1.0 - abs(dot(e, N)), aW.z > 0.0 ? 0.0 : 1.0); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float tNight, tBlink; uniform vec3 tSky, tLow; varying float vLamp; varying vec4 vD; varying vec3 vR; varying float vSide;')
      .replace('#include <map_fragment>', `vec4 ct = texture2D(map, vMapUv); float paint = smoothstep(0.6, 0.95, ct.a), pane = 1.0 - smoothstep(0.08, 0.4, ct.a);`)
      .replace('#include <color_fragment>', `diffuseColor.rgb = ct.rgb * mix(vec3(1.0), vColor.rgb, paint);`)
      .replace('#include <emissivemap_fragment>', `
        // (the sky in the paint and in the glass)
        float f = pow(clamp(vR.y, 0.0, 1.0), 3.0), k = vR.z * (paint * (0.03 + 0.3 * f) + pane * (0.07 + 0.5 * f)); vec3 sky = mix(tLow, tSky, smoothstep(-0.12, 0.35, vR.x)); diffuseColor.rgb *= 1.0 - k; totalEmissiveRadiance += sky * k * 0.75;
        float on = step(-0.5, vD.z);
        if (vLamp > 3.5) totalEmissiveRadiance += vec3(0.9, 0.95, 0.8) * tNight;
        else if (vLamp > 2.5) { float b = step(0.5, abs(vD.w)) * step(0.0, vD.w * -vSide) * tBlink * on; diffuseColor.rgb = vec3(0.55, 0.2, 0.03); totalEmissiveRadiance += vec3(1.2, 0.36, 0.01) * b; }
        else if (vLamp > 1.5) { diffuseColor.rgb = vec3(0.3, 0.02, 0.015); totalEmissiveRadiance += vec3(1.0, 0.012, 0.006) * on * (0.3 * tNight + 0.75 * clamp(vD.z, 0.0, 1.0)); }
        else if (vLamp > 0.5) totalEmissiveRadiance += vec3(2.4, 2.25, 1.9) * on * tNight;`);
  };
  m.customProgramCacheKey = () => 'traffic-cars';
  return m;
}
// A soft dark patch under them, and the light of their lamps on the road
function patch(draw, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const plane = (() => { const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); return g; });

export class TrafficView {
  constructor(view) { this.view = view; this.made = false; this.stats = { cars: 0, tris: 0 }; }
  make() {
    this.made = true; const map = paint(), mat = (this.mat = material(map)), scene = this.view.scene, many = 170;
    this.group = new THREE.Group(); this.group.name = 'traffic'; scene.add(this.group);
    const inst = (g, n) => { const b = new THREE.InstancedMesh(g, mat, n); b.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3); b.instanceColor.setUsage(THREE.DynamicDrawUsage); b.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const d = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); d.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iD', d); b.frustumCulled = false; b.receiveShadow = true; b.count = 0; b.visible = false; this.group.add(b); return b; };
    this.sets = KINDS.map((K, i) => { const near = inst(car(i, false), 48), far = inst(car(i, true), K.id === 'bus' ? 24 : many); near.castShadow = true; return [near, far]; });
    const flat = (tex, add, n) => { const b = new THREE.InstancedMesh(plane(), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, fog: !add }), n); b.frustumCulled = false; b.count = 0; b.visible = false; b.renderOrder = 1; this.group.add(b); return b; };
    this.shade = flat(patch((g, w, h) => { g.filter = 'blur(9px)'; g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(16, 16, w - 32, h - 32); }, 96, 160), false, 220);
    this.beam = flat(patch((g, w, h) => { for (const x of [0.36, 0.64]) { const q = g.createRadialGradient(w * x, h * 0.78, 2, w * x, h * 0.6, h * 0.6); q.addColorStop(0, 'rgba(255,240,205,.3)'); q.addColorStop(0.5, 'rgba(255,236,200,.09)'); q.addColorStop(1, 'rgba(255,236,200,0)'); g.fillStyle = q; g.beginPath(); g.moveTo(w * x - 8, h); g.lineTo(w * (x - 0.36), 0); g.lineTo(w * (x + 0.36), 0); g.lineTo(w * x + 8, h); g.fill(); } }, 96, 160), true, 60);
    const L = (this.lens = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), 128)); L.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(128 * 3), 3); L.frustumCulled = false; L.count = 0; this.group.add(L);
  }
  update(game, scene) {
    const T = game.traffic, on = !!T && scene === game.world && (T.cars.length > 0 || T.parked.length > 0 || !!T.on);
    if (!on) { if (this.made) this.group.visible = false; return; }
    if (!this.made) this.make();
    const v = this.view, cam = v.camera, p = game.player, G = this.group, ox = Math.round(p.x / 32) * 32, oz = Math.round(p.y / 32) * 32; G.visible = true; G.position.set(ox, 0, oz);
    U.tNight.value = v.night || 0; U.tBlink.value = (clock() * 1.5) % 1 < 0.5 ? 1 : 0; if (v.skyU) { U.tSky.value.copy(v.skyU.top.value).lerp(v.skyU.horizon.value, 0.45); U.tLow.value.copy(v.skyU.horizon.value).multiplyScalar(0.22); }
    M4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); FR.setFromProjectionMatrix(M4);
    const near = (NEAR[Settings.v.people] || 38) ** 2, cx = cam.position.x, cz = cam.position.z, n = this.sets.map(() => [0, 0]); let sh = 0, be = 0, tris = 0;
    const put = (c, parked) => {
      const dx = c.x - cx, dz = c.y - cz, d2 = dx * dx + dz * dz, K = c.K;
      SP.center.set(c.x, c.h + 0.8, c.y); SP.radius = K.l + 0.6; const seen = FR.intersectsSphere(SP);
      if (!seen && d2 > 400) return;
      const lod = d2 < near ? 0 : 1, S = this.sets[c.k][lod], i = n[c.k][lod]; if (i >= S.instanceMatrix.count) return; n[c.k][lod]++;
      EU.set(-c.pitch, c.yaw, 0); Q4.setFromEuler(EU); V1.set(c.x - ox, c.h, c.y - oz); M4.compose(V1, Q4, ONE); M4.toArray(S.instanceMatrix.array, i * 16);
      CO.set(COLOURS[c.col]); CO.toArray(S.instanceColor.array, i * 3);
      const D = S.geometry.attributes.iD.array, o = i * 4; D[o] = parked ? c.x : c.spin % 1000; D[o + 1] = parked ? 0 : c.turn; D[o + 2] = parked ? -1 : c.brake ? 1 : 0; D[o + 3] = parked ? 0 : turnOf(c);
      if (d2 < 3600 && sh < 220) { M4.compose(V1.set(c.x - ox, c.h + 0.03, c.y - oz), Q4, V2.set(K.w * 2.55, 1, K.l * 2.3)); M4.toArray(this.shade.instanceMatrix.array, sh++ * 16); }
      if (!parked && U.tNight.value > 0.25 && d2 < 6400 && be < 60) { V1.set(c.x - ox + Math.sin(c.yaw) * (K.l + 4.2), c.h + 0.06 + Math.sin(c.pitch) * (K.l + 4.2), c.y - oz + Math.cos(c.yaw) * (K.l + 4.2)); EU.set(-c.pitch, c.yaw + Math.PI, 0); Q4.setFromEuler(EU); M4.compose(V1, Q4, V2.set(5.5, 1, 9)); M4.toArray(this.beam.instanceMatrix.array, be++ * 16); }
    };
    for (const c of T.cars) put(c, false); for (const c of T.parked) put(c, true);
    this.sets.forEach((S, k) => S.forEach((b, l) => { const c = n[k][l]; b.count = c; b.visible = c > 0; if (!c) return; tris += c * b.geometry.index.count / 3; for (const a of [b.instanceMatrix, b.instanceColor, b.geometry.attributes.iD]) { a.clearUpdateRanges(); a.addUpdateRange(0, c * a.itemSize); a.needsUpdate = true; } }));
    for (const [b, c] of [[this.shade, sh], [this.beam, be]]) { b.count = c; b.visible = c > 0; if (c) { b.instanceMatrix.clearUpdateRanges(); b.instanceMatrix.addUpdateRange(0, c * 16); b.instanceMatrix.needsUpdate = true; } }
    this.beam.material.opacity = U.tNight.value;
    this.stats.cars = T.cars.length; this.stats.tris = tris;
    this.lights(game, ox, oz, cx, cz);
  }
  // The lit lens of each traffic light: the cars' (red, amber or green) and that of the people on foot
  lights(game, ox, oz, cx, cz) {
    const L = this.lens, now = clock(), p = game.player; let i = 0;
    const put = (x, h, y, yaw, s) => {
      if (i + 2 > 128) return;
      const f = [Math.sin(yaw), Math.cos(yaw)], r = [-f[1], f[0]], red = s === 2;   // (r: towards the road)
      const one = (dx, dy, up, a, size, c) => { V1.set(x + dx - ox, h + up, y + dy - oz); EU.set(0, a, 0); Q4.setFromEuler(EU); M4.compose(V1, Q4, V2.set(size, size, size)); L.setMatrixAt(i, M4); L.setColorAt(i++, CO.set(c)); };
      one(f[0] * 0.128, f[1] * 0.128, LENS[s === 2 ? 0 : s === 1 ? 1 : 2], yaw, 0.1, ['#23f07a', '#ffae1e', '#ff2a1a'][s]);
      one(r[0] * 0.262, r[1] * 0.262, red ? 2.07 : 2.29, Math.atan2(r[0], r[1]), 0.075, red ? '#2ef08a' : '#ff3322');
    };
    const c0 = Math.floor(p.x / 16), c1 = Math.floor(p.y / 16);
    for (let y = c1 - 5; y <= c1 + 5; y++) for (let x = c0 - 5; x <= c0 + 5; x++) for (const P of postsIn(x, y) || []) if (!P.gone && Math.hypot(P[0] - cx, P[1] - cz) < 85) put(P[0], (P[5] ??= game.world.gen.groundAt(P[0], P[1])), P[1], P[2], lampOf(P[3], P[4], now)[0]);
    for (const q of game.traffic.own || []) if (Math.hypot(q.x - cx, q.y - cz) < 85) put(q.x, q.h, q.y, q.yaw, lampOf(ihash(Math.floor(q.x), Math.floor(q.y), 5), 0, now)[0]);
    L.count = i; L.visible = i > 0; if (i) { L.instanceMatrix.needsUpdate = true; L.instanceColor.needsUpdate = true; }
  }
}
export const LENS = [3.06, 2.8, 2.54];
// (which way it is about to turn: the indicators, from some way before)
function turnOf(c) { if (c.far != null) return c.tb || 0; const B = c.curve || (c.next && c.l.len - c.m < 26 ? c.path : null); return !B || B.on > 0.8 ? 0 : B.turn > 0 ? 1 : -1; }
const M4 = new THREE.Matrix4(), FR = new THREE.Frustum(), SP = new THREE.Sphere(), V1 = new THREE.Vector3(), V2 = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), Q4 = new THREE.Quaternion(), EU = new THREE.Euler(0, 0, 0, 'YXZ'), CO = new THREE.Color();
