// The pieces of a city one can build (2026-12-27): a brick wall, a shop window, a French window with its iron railing, a rose
// window, a stone arch to walk through, a glazed door and a street door, a balcony of stone and iron, and a floor of hydraulic
// tiles. Their data, src/pieces.js CITY_PIECES; the walls round them are the houses' (build3d.js run and doorTile, which call
// here for what goes in the opening). Metres; y up
import * as THREE from 'three';
import { Builder, mat } from './geo.js';
import { bricks, awning } from './textures.js';
import { WALL_H, DOOR, T, beamGeo } from './build3d.js';   // (a cycle, read only inside functions)
import { UP_H, RAIL_H } from '../world/storey.js';

// ---------- materials ----------
const canvasTex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};
// Hydraulic tiles, five to the metre, with the pattern of the flats of the Eixample: an eight-pointed star, a quarter of a
// flower in each corner, in ochre, red and slate over cream. (one square of the texture: 0.4 m, 2 × 2 tiles)
const tilesTex = () => canvasTex(256, 256, (g, W) => {
  const s = W / 2;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
    const x = i * s, y = j * s, k = ((i * 7 + j * 3) % 4) * 2;
    g.fillStyle = `rgb(${216 + k},${204 + k},${180 + k})`; g.fillRect(x, y, s, s);
    g.save(); g.beginPath(); g.rect(x, y, s, s); g.clip();
    g.fillStyle = '#9c5244'; for (const [a, b] of [[0, 0], [s, 0], [0, s], [s, s]]) { g.beginPath(); g.arc(x + a, y + b, s * 0.34, 0, 7); g.fill(); }
    g.fillStyle = '#d8c9a4'; for (const [a, b] of [[0, 0], [s, 0], [0, s], [s, s]]) { g.beginPath(); g.arc(x + a, y + b, s * 0.24, 0, 7); g.fill(); }
    g.fillStyle = '#4d5a63'; for (const [a, b] of [[0, 0], [s, 0], [0, s], [s, s]]) { g.beginPath(); g.arc(x + a, y + b, s * 0.13, 0, 7); g.fill(); }
    g.translate(x + s / 2, y + s / 2);
    g.fillStyle = '#4d5a63'; for (let q = 0; q < 2; q++) { g.rotate(Math.PI / 4); g.fillRect(-s * 0.2, -s * 0.2, s * 0.4, s * 0.4); }
    g.fillStyle = '#c08a3e'; g.rotate(Math.PI / 4); g.fillRect(-s * 0.12, -s * 0.12, s * 0.24, s * 0.24);
    g.restore();
    g.strokeStyle = 'rgba(60,50,40,.5)'; g.lineWidth = 1.5; g.strokeRect(x + 0.7, y + 0.7, s - 1.4, s - 1.4);
  }
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(${i % 2 ? '40,34,28' : '255,250,240'},.05)`; g.fillRect((i * 97) % W, (i * 57 + (i >> 3) * 31) % W, 3, 2); }
});
export const TILE_M = 0.4;   // (what a turn of its texture covers, m)
export const CITY_MATS = {
  // (a shop's plate glass, seen through from both sides; the greenhouse's shows mostly the sky)
  shopGlass: () => new THREE.MeshStandardMaterial({ color: '#a9bfc2', roughness: 0.06, metalness: 0.2, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
  awningCloth: () => mat({ map: awning('#7e2b33', '#ece5d6'), side: THREE.DoubleSide, roughness: 0.95 }),
  velvet: () => mat({ color: '#74202a', roughness: 0.95 }),
  brickFace: () => mat({ map: bricks('#94523f'), roughness: 0.93 }),
};
export const tilesMaterial = () => mat({ map: tilesTex(), roughness: 0.42 });   // (a floor's: build3d.js gives it the contact shadow)

// ---------- openings in a wall ----------
// What fills the opening h of a wall (build3d.js run): h.city says which. c: { box(key, u0, u1, y0, y1, k0, k1, skip), P(u, y, k),
// emit, side, out: the way the street is (±1), X }
const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
export function cityOpening(h, c) { FILL[h.city](h, c); }
const pane = (c, key, u0, u1, y0, y1, k = 0) => { const n = c.X ? [0, 0, c.out] : [c.out, 0, 0], a = c.P(u0, y0, k), b = c.P(u1, y0, k), d = c.P(u1, y1, k), e = c.P(u0, y1, k); c.emit(key, c.side).quadN(a, b, d, e, n, UV); };
const FILL = {
  // A shop window: a stone riser (the wall's plinth), the glass between thin dark bars from riser to fascia, and the fascia board
  // over it. Side by side they make one long window, with only a bar at each joint
  shop(h, c) {
    const { box, out } = c, h0 = h.u - h.half, h1 = h.u + h.half, { y0, y1 } = h, k = out * T;
    box('shopDark', h0, h1, y0, y0 + 0.055, -0.045, 0.045); box('shopDark', h0, h1, y1 - 0.06, y1, -0.045, 0.045);
    for (const [a, b] of [[h0, h0 + 0.03], [h1 - 0.03, h1]]) box('shopDark', a, b, y0 + 0.055, y1 - 0.06, -0.04, 0.04);
    pane(c, 'shopGlass', h0 + 0.03, h1 - 0.03, y0 + 0.055, y1 - 0.06);
    // (the sill inside, where the goods are shown; the board and its cornice outside)
    box('stone', h0, h1, y0 - 0.05, y0, k, k + out * 0.09);
    box('light', h0, h1, y0 - 0.03, y0 + 0.001, -out * T, -out * (T + 0.22));
    box('shopDark', h0, h1, y1 + 0.03, WALL_H - 0.1, k, k + out * 0.06);
    box('shopTrim', h0, h1, y1 + 0.005, y1 + 0.03, k, k + out * 0.075); box('shopTrim', h0, h1, WALL_H - 0.1, WALL_H - 0.055, k, k + out * 0.11);
  },
  // A French window: two glazed leaves down to the floor, a stone moulding round it and, a hand out from the wall, its railing
  french(h, c) {
    const { box, P, emit, side, out, X } = c, h0 = h.u - h.half, h1 = h.u + h.half, { y1 } = h, k = out * T;
    for (const o of [1, -1]) { const q = o * T, key = o === out ? 'ashlarV' : 'white'; box(key, h0 - 0.09, h0, 0, y1 + 0.09, q, q + o * 0.04); box(key, h1, h1 + 0.09, 0, y1 + 0.09, q, q + o * 0.04); box(key, h0, h1, y1, y1 + 0.09, q, q + o * 0.04); }
    box('ashlarV', h0 - 0.13, h1 + 0.13, y1 + 0.09, y1 + 0.15, k, k + out * 0.1);
    for (const [a, b] of [[h0, h.u], [h.u, h1]]) {
      box('white', a, a + 0.045, 0.03, y1, -0.03, 0.03); box('white', b - 0.045, b, 0.03, y1, -0.03, 0.03);
      for (const [v0, v1] of [[0.03, 0.09], [0.52, 0.58], [1.4, 1.43], [y1 - 0.05, y1]]) box('white', a + 0.045, b - 0.045, v0, v1, -0.03, 0.03);
      box('white', a + 0.045, b - 0.045, 0.09, 0.52, -0.012, 0.012);
      box('glass', a + 0.045, b - 0.045, 0.58, y1 - 0.05, -0.006, 0.006);
    }
    box('stone', h0, h1, 0, 0.03, -T, T);
    // (the slab it stands on and the railing: two rails, a bar every nine centimetres, and its returns to the wall)
    box('ashlarV', h0 - 0.12, h1 + 0.12, -0.02, 0.05, k, k + out * 0.2);
    const I = emit('iron', side), r = 0.007, K = k + out * 0.17, a = h0 - 0.08, b = h1 + 0.08, top = 0.98, bar = (u, q, v0, v1) => { const p = P(u, v0, q); I.box(p[0] - r, v0, p[2] - r, p[0] + r, v1, p[2] + r, { skip: 'ny py' }); };
    for (const y of [0.09, top]) { box('iron', a, b, y, y + 0.022, K - 0.012, K + 0.012); for (const u of [a, b]) box('iron', u - 0.012, u + 0.012, y, y + 0.022, k, K); }
    for (let i = 0, n = 10; i <= n; i++) bar(a + (b - a) * i / n, K, i % n ? 0.11 : 0.05, top);
    box('brass', a, b, top + 0.022, top + 0.036, K - 0.016, K + 0.016);
    void X;
  },
  // A rose window: a round of coloured glass in stone tracery, in a square of dressed stone
  rose(h, c) {
    const { P, emit, side, out, X } = c, R = h.half - 0.03, cy = (h.y0 + h.y1) / 2, N = 24, S = emit('ashlarV', side), pt = (a, r, k) => P(h.u + Math.cos(a) * r, cy + Math.sin(a) * r, k);
    const sq = a => { const m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return h.half / m; };
    for (const o of [1, -1]) {
      const k = o * T, n = X ? [0, 0, o] : [o, 0, 0], B = o === out ? S : emit('plaster', side), k2 = k + o * 0.045;
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2, m = (a + b) / 2, uv = [a, b, b, a].map((q, j) => { const r = j < 2 ? R : sq(q); return [Math.cos(q) * r, Math.sin(q) * r]; });
        B.quadN(pt(a, R, k), pt(b, R, k), pt(b, sq(b), k), pt(a, sq(a), k), n, uv);
        // (the moulded ring that stands out round it, and the splay inside)
        const e = (q, r) => pt(q, r, k2), sd = X ? [Math.cos(m), Math.sin(m), 0] : [0, Math.sin(m), Math.cos(m)];
        S.quadN(e(a, R - 0.02), e(b, R - 0.02), e(b, R + 0.05), e(a, R + 0.05), n, UV);
        S.quadN(pt(a, R + 0.05, k), pt(b, R + 0.05, k), e(b, R + 0.05), e(a, R + 0.05), sd, UV);
        S.quadN(pt(a, R - 0.02, 0), pt(b, R - 0.02, 0), e(b, R - 0.02), e(a, R - 0.02), sd.map(v => -v), UV);
      }
    }
    const q = 8, r1 = 0.1, seg = 3, GL = ['glassRed', 'glassBlue', 'glassGold', 'glassGreen'];
    for (let i = 0; i < q; i++) for (let j = 0; j < seg; j++) {
      const a = (i + j / seg) / q * Math.PI * 2, b = (i + (j + 1) / seg) / q * Math.PI * 2, n = X ? [0, 0, out] : [out, 0, 0];
      for (const [r0, rr, key] of [[0.004, r1, 'glassGold'], [r1, R * 0.62, GL[i % 2]], [R * 0.62, R - 0.02, GL[2 + (i % 2)]]]) for (const o of [1, -1]) emit(key, side).quadN(pt(a, r0, o * 0.004), pt(b, r0, o * 0.004), pt(b, rr, o * 0.004), pt(a, rr, o * 0.004), n.map(v => v * o * out), UV);
    }
    const nrm = X ? [0, 0, 1] : [1, 0, 0], rib = (p, s, w) => { const d = [s[0] - p[0], s[1] - p[1], s[2] - p[2]], L = Math.hypot(...d), t = d.map(v => v / L), b = [nrm[1] * t[2] - nrm[2] * t[1], nrm[2] * t[0] - nrm[0] * t[2], nrm[0] * t[1] - nrm[1] * t[0]]; for (const o of [1, -1]) beamGeo(S, p, s, b, nrm.map(v => v * o), w, 0.035); };
    for (let i = 0; i < q; i++) { const a = i / q * Math.PI * 2; rib(pt(a, r1, 0), pt(a, R, 0), 0.03); for (const rr of [r1, R * 0.62]) rib(pt(a, rr, 0), pt(a + Math.PI * 2 / q, rr, 0), 0.028); }
  },
};

// ---------- the arch ----------
// The round top of a stone arch in a doorway of width 2·half (its square opening up to y1, left by build3d.js run): the stone
// between the arch and the square, its underside, and its voussoirs standing out a little
export function archTop({ emit, side, X, c: k0, u, half, y1 }) {
  const N = 14, cy = y1 - half, S = emit('ashlarW', side), V = emit('ashlarV', side), pt = (a, r, k) => { const s = u + Math.cos(a) * r, y = cy + Math.sin(a) * r; return X ? [s, y, k0 + k] : [k0 + k, y, s]; };
  const edge = a => { const m = Math.max(Math.abs(Math.cos(a)), Math.sin(a)); return half / m; };
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI, b = (i + 1) / N * Math.PI, m = (a + b) / 2, inward = X ? [-Math.cos(m), -Math.sin(m), 0] : [0, -Math.sin(m), -Math.cos(m)];
    for (const o of [1, -1]) S.quadN(pt(a, half, o * T), pt(b, half, o * T), pt(b, edge(b), o * T), pt(a, edge(a), o * T), X ? [0, 0, o] : [o, 0, 0], [[Math.cos(a), Math.sin(a)], [Math.cos(b), Math.sin(b)], [Math.cos(b) * 1.2, Math.sin(b) * 1.2], [Math.cos(a) * 1.2, Math.sin(a) * 1.2]]);
    S.quadN(pt(a, half, -T), pt(b, half, -T), pt(b, half, T), pt(a, half, T), inward, [[0, 0], [0.1, 0], [0.1, 0.24], [0, 0.24]]);
  }
  const n = 9, w = 0.13;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI + 0.012, b = (i + 1) / n * Math.PI - 0.012, K = T + (i === 4 ? 0.055 : 0.035), r1 = half + w + (i === 4 ? 0.04 : 0), m = (a + b) / 2, up = X ? [Math.cos(m), Math.sin(m), 0] : [0, Math.sin(m), Math.cos(m)], dn = up.map(v => -v);
    for (const o of [1, -1]) {
      V.quadN(pt(a, half - 0.012, o * K), pt(b, half - 0.012, o * K), pt(b, r1, o * K), pt(a, r1, o * K), X ? [0, 0, o] : [o, 0, 0], [[0, 0], [0.16, 0], [0.16, 0.13], [0, 0.13]]);
      V.quadN(pt(a, r1, o * T), pt(b, r1, o * T), pt(b, r1, o * K), pt(a, r1, o * K), up, UV); V.quadN(pt(a, half - 0.012, 0), pt(b, half - 0.012, 0), pt(b, half - 0.012, o * K), pt(a, half - 0.012, o * K), dn, UV);
    }
  }
}

// ---------- the balcony ----------
// A tile of it, at UP_H: a stone slab with a moulded edge, tiled on top, and iron bars round its open sides (mask as the upper
// floor's: build3d.js upperTile)
export function balconyTile(tx, ty, mask, emit, wood = false) {
  const x0 = tx, x1 = tx + 1, z0 = ty, z1 = ty + 1, y = UP_H, uv = (x, z) => [x / TILE_M, -z / TILE_M];
  if (wood) {   // (of boards on their joists, a railing of turned balusters and a post at each corner of it)
    const T = emit('timber', 'roof'), top = y + RAIL_H, f = v => v * 0.5;
    emit('floor_madera', 'roof').quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [[f(x0), -f(z1)], [f(x1), -f(z1)], [f(x1), -f(z0)], [f(x0), -f(z0)]]);
    T.box(x0, y - 0.05, z0, x1, y - 0.002, z1, { skip: 'py' }); for (const u of [0.18, 0.72]) T.box(x0 + u, y - 0.17, z0, x0 + u + 0.1, y - 0.05, z1, { skip: 'py' });
    for (const [bit, alongZ, at, o] of [[1, true, x1, 1], [2, true, x0, -1], [4, false, z1, 1], [8, false, z0, -1]]) {
      if (!(mask & bit)) continue;
      const bx = (a, b, v0, v1, k0, k1) => { const lo = at + Math.min(o * k0, o * k1), hi = at + Math.max(o * k0, o * k1); if (alongZ) T.box(lo, v0, z0 + a, hi, v1, z0 + b); else T.box(x0 + a, v0, lo, x0 + b, v1, hi); };
      bx(0, 1, y - 0.12, y - 0.002, -0.05, 0.02); bx(0, 1, top - 0.06, top, -0.1, -0.01); bx(0, 1, y + 0.08, y + 0.13, -0.085, -0.025);
      for (let i = 0; i < 6; i++) { const u = (i + 0.5) / 6; bx(u - 0.02, u + 0.02, y + 0.13, top - 0.06, -0.075, -0.035); bx(u - 0.034, u + 0.034, y + 0.28, y + 0.5, -0.089, -0.021); bx(u - 0.03, u + 0.03, top - 0.2, top - 0.14, -0.085, -0.025); }
      for (const u of [0, 0.93]) bx(u, u + 0.07, y, top + 0.04, -0.09, -0.02);
    }
    return;
  }
  emit('floor_tiles', 'roof').quad([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], [0, 1, 0], [uv(x0, z1), uv(x1, z1), uv(x1, z0), uv(x0, z0)]);
  const S = emit('ashlarV', 'roof'), I = emit('iron', 'roof'), top = y + RAIL_H;
  S.box(x0, y - 0.13, z0, x1, y - 0.002, z1, { skip: 'py' });
  if (!mask) return;
  for (const [bit, alongZ, at, o] of [[1, true, x1, 1], [2, true, x0, -1], [4, false, z1, 1], [8, false, z0, -1]]) {
    if (!(mask & bit)) continue;
    const bx = (B, a, b, v0, v1, k0, k1, m) => { const lo = at + Math.min(o * k0, o * k1), hi = at + Math.max(o * k0, o * k1); if (alongZ) B.box(lo, v0, z0 + a, hi, v1, z0 + b, m); else B.box(x0 + a, v0, lo, x0 + b, v1, hi, m); };
    bx(S, 0, 1, y - 0.13, y - 0.05, 0, 0.05); bx(S, 0, 1, y - 0.05, y + 0.02, -0.03, 0.08);   // (the moulding, stepped)
    bx(I, 0, 1, top - 0.03, top, -0.075, -0.025); bx(I, 0, 1, y + 0.07, y + 0.09, -0.06, -0.04); bx(I, 0, 1, top - 0.16, top - 0.145, -0.058, -0.042);
    for (let i = 0; i < 9; i++) { const u = (i + 0.5) / 9; bx(I, u - 0.007, u + 0.007, y + 0.02, top - 0.03, -0.057, -0.043, { skip: 'py ny' }); }
    for (const u of [0.012, 0.988]) bx(I, u - 0.014, u + 0.014, y + 0.02, top + 0.025, -0.066, -0.034);
  }
}

// ---------- the street door's leaf ----------
// A tall leaf of four raised panels under a small grille, with its brass knob in the middle and its letter slot. In the house's
// paint. B, bars, iron, brass: Builders of paint, paint, iron and brass; lw: its width
export function panelLeaf(lw) {
  const B = new Builder(), P = new Builder(), I = new Builder(), K = new Builder(), H = DOOR.y1 - 0.04, s = 0.1, m = lw / 2;
  for (const [a, b] of [[0, s], [m - 0.05, m + 0.05], [lw - s, lw]]) B.box(a, 0.03, -0.03, b, H, 0.03);
  for (const [a, b] of [[0.03, 0.2], [0.86, 1.0], [1.5, 1.58], [H - 0.09, H]]) B.box(s, a, -0.028, lw - s, b, 0.028);
  for (const [a, b] of [[s, m - 0.05], [m + 0.05, lw - s]]) {
    for (const [v0, v1] of [[0.2, 0.86], [1.0, 1.5]]) { P.box(a, v0, -0.012, b, v1, 0.012); P.box(a + 0.04, v0 + 0.05, -0.024, b - 0.04, v1 - 0.05, 0.024); }
    I.box(a, 1.58, -0.006, b, H - 0.09, 0.006);
    for (let i = 1; i < 4; i++) { const x = a + (b - a) * i / 4; I.box(x - 0.007, 1.58, -0.022, x + 0.007, H - 0.09, 0.022); }
  }
  for (const z of [-0.055, 0.055]) K.addGeometry(new THREE.SphereGeometry(0.035, 10, 8), new THREE.Matrix4().makeTranslation(m, 1.24, z));
  K.box(m - 0.09, 0.91, -0.036, m + 0.09, 0.95, 0.036);
  return { B, P, I, K };
}

// ---------- what stands in a street (B › City) ----------
const DISC = new THREE.CircleGeometry(1, 20);
export const CITY_THINGS = {
  // A shop's awning, fixed to the wall behind it (its back, z = -0.55) over one's head: its striped cloth falling to the street,
  // the valance hanging from its edge, and two arms folded under it
  awning(m) {
    const W = 1, Z0 = -0.55, Z1 = 0.62, y0 = 2.72, y1 = 2.2, C = m.B('awningCloth'), n = [0, 0.914, 0.406], V = 0.2;
    C.quadN([-W, y1, Z1], [W, y1, Z1], [W, y0, Z0], [-W, y0, Z0], n, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    C.quadN([-W, y1 - V, Z1], [W, y1 - V, Z1], [W, y1, Z1], [-W, y1, Z1], [0, 0, 1], [[0, 0.8], [1, 0.8], [1, 1], [0, 1]]);
    m.box('white', -W - 0.03, y0 - 0.05, Z0, W + 0.03, y0 + 0.05, Z0 + 0.1).box('iron', -W, y1 - 0.025, Z1 - 0.03, W, y1 + 0.012, Z1 + 0.004);
    for (const x of [-W + 0.12, W - 0.12]) { const L = Math.hypot(Z1 - Z0 - 0.1, 0.42); m.box('iron', x - 0.05, 2.18, Z0, x + 0.05, 2.38, Z0 + 0.03); m.cyl('iron', x, 2.24, Z0 + 0.02, 0.013, 0.013, L - 0.06, 6, [Math.PI / 2, 0, 0]); }
    m.solids.push([-W, y1 - V, Z0, W, y0 + 0.05, Z1]);
  },
  // A parasol of a café's terrace, on its iron foot
  parasol(m) {
    m.cyl('iron', 0, 0, 0, 0.26, 0.24, 0.07, 14).cyl('light', 0, 0.07, 0, 0.024, 0.02, 2.45, 8).ball('brass', 0, 2.55, 0, 0.035);
    const R = 1.25, N = 8, C = m.B('canvasRaw'), P = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, b = (i + 1) / N * Math.PI * 2, k = (a + b) / 2; C.quadN(P(a, R, 2.06), P(b, R, 2.06), P(b, 0.02, 2.5), P(a, 0.02, 2.5), [Math.sin(k) * 0.35, 0.93, Math.cos(k) * 0.35], UV); C.quadN(P(a, R, 1.92), P(b, R, 1.92), P(b, R, 2.06), P(a, R, 2.06), [Math.sin(k), 0, Math.cos(k)], UV); }
    m.solids.push([-0.9, 1.95, -0.9, 0.9, 2.5, 0.9]);
  },
  // A bench of slats on two iron feet, with its back (sat on: rest.js)
  iron_bench(m) {
    for (const x of [-0.78, 0.78]) { m.box('iron', x - 0.03, 0, -0.27, x + 0.03, 0.05, 0.27).box('iron', x - 0.025, 0.05, -0.2, x + 0.025, 0.4, -0.14).box('iron', x - 0.025, 0.05, 0.14, x + 0.025, 0.4, 0.2).box('iron', x - 0.025, 0.37, -0.22, x + 0.025, 0.42, 0.24).box('iron', x - 0.025, 0.4, -0.27, x + 0.025, 0.86, -0.22).box('iron', x - 0.025, 0.6, -0.24, x + 0.025, 0.64, 0.2).box('iron', x - 0.025, 0.4, 0.16, x + 0.025, 0.62, 0.2); }
    for (const z of [-0.17, -0.07, 0.03, 0.13]) m.box('wood', -0.92, 0.42, z, 0.92, 0.455, z + 0.08);
    for (const y of [0.54, 0.65, 0.76]) m.box('wood', -0.92, y, -0.235, 0.92, y + 0.08, -0.205);
  },
  // A cast-iron litter bin on its post
  litter_bin(m) {
    m.cyl('iron', 0, 0, 0, 0.13, 0.11, 0.04, 12).cyl('iron', 0, 0.04, 0, 0.025, 0.025, 0.36, 8).cyl('shopDark', 0, 0.38, 0, 0.17, 0.21, 0.46, 14).cyl('iron', 0, 0.83, 0, 0.225, 0.225, 0.035, 14);
    m.geo('dark0', DISC, 0, 0.867, 0, [-Math.PI / 2, 0, 0], [0.18, 0.18, 1]);
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; m.box('iron', Math.sin(a) * 0.2 - 0.008, 0.4, Math.cos(a) * 0.2 - 0.008, Math.sin(a) * 0.2 + 0.008, 0.83, Math.cos(a) * 0.2 + 0.008); }
  },
  // A traffic light: its post, the head with the three lenses for the cars (+z), and that of the people on foot, to its side. The lens
  // that is lit: traffic3d.js (LENS), at the city's time
  traffic_light(m) {
    m.cyl('iron', 0, 0, 0, 0.12, 0.1, 0.12, 12).cyl('iron', 0, 0.12, 0, 0.055, 0.05, 3.2, 10);
    m.box('soot', -0.15, 2.38, -0.08, 0.15, 3.22, 0.115).box('soot', -0.255, 1.96, -0.1, -0.05, 2.42, 0.1);
    for (const y of [3.06, 2.8, 2.54]) { m.geo('iron', new THREE.CylinderGeometry(0.115, 0.115, 0.11, 14, 1, true, -Math.PI * 0.62, Math.PI * 1.24), 0, y, 0.165, [Math.PI / 2, 0, 0]); m.cyl('soot', 0, y, 0.115, 0.001, 0.001, 0.001, 3); }
  },
  // A bollard: no car goes past it
  bollard(m) { m.cyl('iron', 0, 0, 0, 0.13, 0.11, 0.1, 12).cyl('iron', 0, 0.1, 0, 0.07, 0.06, 0.62, 12).cyl('iron', 0, 0.72, 0, 0.085, 0.085, 0.05, 12).ball('iron', 0, 0.8, 0, 0.075); },
  // ---------- what is in its great buildings (citygrand.js) ----------
  // A stone column, from the floor to the ceiling of a storey: its base, its shaft and its capital
  stone_column(m) {
    m.box('temple', -0.26, 0, -0.26, 0.26, 0.12, 0.26).cyl('temple', 0, 0.12, 0, 0.24, 0.21, 0.1, 16).cyl('temple', 0, 0.22, 0, 0.19, 0.165, 2.26, 16).cyl('temple', 0, 2.48, 0, 0.17, 0.25, 0.2, 16).box('temple', -0.27, 2.68, -0.27, 0.27, 2.8, 0.27);
  },
  // An altar: a marble table on its two feet, its cloth, a cross and two candles
  altar(m) {
    for (const x of [-0.62, 0.62]) m.box('marble', x - 0.17, 0, -0.26, x + 0.17, 0.86, 0.26);
    m.box('marble', -0.9, 0, -0.32, 0.9, 0.08, 0.32).box('marble', -0.95, 0.86, -0.38, 0.95, 0.96, 0.38).box('white', -0.5, 0.962, -0.385, 0.5, 0.968, 0.385).box('white', -0.5, 0.55, 0.381, 0.5, 0.966, 0.388);
    m.box('brass', -0.09, 0.968, -0.2, 0.09, 0.995, -0.08).box('brass', -0.014, 0.995, -0.155, 0.014, 1.44, -0.125).box('brass', -0.12, 1.27, -0.155, 0.12, 1.3, -0.125);
    for (const x of [-0.7, 0.7]) m.cyl('brass', x, 0.96, -0.1, 0.07, 0.03, 0.05, 10).cyl('brass', x, 1.01, -0.1, 0.018, 0.018, 0.12, 8).cyl('candle', x, 1.13, -0.1, 0.022, 0.022, 0.26, 8);
  },
  // A theatre's seat, of red velvet with its arms (sat on: rest.js); side by side they make a row
  theatre_seat(m) {
    for (const x of [-0.27, 0.27]) m.box('dark', x - 0.02, 0, -0.2, x + 0.02, 0.6, 0.18).box('wood', x - 0.03, 0.6, -0.2, x + 0.03, 0.635, 0.2);
    m.box('velvet', -0.24, 0.32, -0.17, 0.24, 0.45, 0.24).box('velvet', -0.24, 0.42, -0.27, 0.24, 0.98, -0.16).box('wood', -0.25, 0.98, -0.28, 0.25, 1.02, -0.15).box('dark', -0.24, 0.27, -0.17, 0.24, 0.32, 0.2);
  },
  // A piece of stage, a metre square and as high as one can climb: side by side they make one
  stage_deck(m) {
    m.box('dark', -0.48, 0, -0.48, 0.48, 0.56, 0.48); for (let i = 0; i < 5; i++) m.box('wood', -0.5 + i * 0.2 + 0.004, 0.56, -0.5, -0.3 + i * 0.2 - 0.004, 0.61, 0.5);
    for (const z of [-0.5, 0.48]) m.box('wood', -0.5, 0.48, z, 0.5, 0.56, z + 0.02); for (const x of [-0.5, 0.48]) m.box('wood', x, 0.48, -0.48, x + 0.02, 0.56, 0.48);
  },
  // A theatre's curtain, a metre of it, in its folds, hung from its rail
  stage_curtain(m) {
    m.cyl('brass', -0.5, 2.8, 0, 0.022, 0.022, 1, 8, [0, 0, -Math.PI / 2]).box('velvet', -0.5, 2.56, -0.07, 0.5, 2.79, 0.09).box('brass', -0.5, 2.53, 0.075, 0.5, 2.57, 0.095);
    for (let i = 0; i < 8; i++) m.cyl('velvet', -0.4375 + i * 0.125, 0.02, 0, 0.076, 0.062, 2.7, 8); m.box('brass', -0.5, 0.05, 0.062, 0.5, 0.1, 0.08);
  },
  // A low platform to show things on, a metre square: side by side they make the one a car stands on
  show_platform(m) { m.box('shopDark', -0.47, 0, -0.47, 0.47, 0.1, 0.47).box('white', -0.5, 0.1, -0.5, 0.5, 0.13, 0.5); },
  // A stand of candles, in three tiers, for whoever wants to light one
  candle_stand(m) {
    m.box('iron', -0.5, 0, -0.24, -0.46, 0.7, 0.24).box('iron', 0.46, 0, -0.24, 0.5, 0.7, 0.24).box('iron', -0.5, 0, -0.28, -0.46, 1.1, -0.24).box('iron', 0.46, 0, -0.28, 0.5, 1.1, -0.24);
    for (let k = 0; k < 3; k++) { const y = 0.7 + k * 0.17, z = 0.14 - k * 0.18; m.box('iron', -0.52, y, z - 0.09, 0.52, y + 0.02, z + 0.09); for (let i = 0; i < 7; i++) { const x = -0.42 + i * 0.14; m.cyl('red', x, y + 0.02, z, 0.032, 0.038, 0.07, 8).cyl('candle', x, y + 0.03, z, 0.026, 0.026, 0.055, 8); if ((i + k) % 3) m.ball('shade', x, y + 0.115, z, 0.011, 0.02, 0.011, 6); } }
  },
  // The lift: a cabin of glass and dark steel in its frame, its doors of brushed steel to the front (+z), the button beside
  // them and the arrow over them
  elevator(m) {
    const W = 0.72, H = 2.62, D = 0.72, t = 0.05;
    for (const [x, z] of [[-W, -D], [W - t, -D], [-W, D - t], [W - t, D - t]]) m.box('shopDark', x, 0, z, x + t, H, z + t);
    m.box('shopDark', -W, 0, -D, W, 0.05, D).box('shopDark', -W, H - 0.16, -D, W, H, D);
    for (const s of [-1, 1]) { const x = s * (W - 0.02), a = m.B('shopGlass'); a.quadN([x, 0.05, -D + t], [x, 0.05, D - t], [x, H - 0.16, D - t], [x, H - 0.16, -D + t], [s, 0, 0], UV); m.box('shopDark', x - 0.012, 1.02, -D + t, x + 0.012, 1.07, D - t); }
    m.box('shopSteel', -W + t, 0.05, -D, W - t, H - 0.16, -D + 0.03);
    m.box('white', -W + 0.16, H - 0.18, -0.4, W - 0.16, H - 0.16, 0.4);
    for (const s of [-1, 1]) m.box('shopSteel', s > 0 ? 0.004 : -0.5, 0.05, D - 0.07, s > 0 ? 0.5 : -0.004, 2.16, D - 0.035);
    for (const s of [-1, 1]) m.box('shopDark', s > 0 ? 0.5 : -W + t, 0.05, D - 0.08, s > 0 ? W - t : -0.5, 2.16, D - 0.01);
    m.box('shopDark', -W + t, 2.16, D - 0.08, W - t, H - 0.16, D - 0.01);
    m.box('shopSteel', 0.545, 1.0, D - 0.01, 0.635, 1.22, D + 0.004); for (const y of [1.07, 1.15]) m.cyl('candle', 0.59, y, D + 0.002, 0.017, 0.017, 0.012, 10, [Math.PI / 2, 0, 0]);
    m.box('dark0', -0.13, 2.25, D - 0.01, 0.13, 2.36, D + 0.002).box('candle', -0.02, 2.28, D + 0.002, 0.02, 2.33, D + 0.006);
  },
};
