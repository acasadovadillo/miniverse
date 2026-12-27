// The houses of the city (world/cityplan.js) as they are seen from the street: each block one mesh, all with one material and one picture
// (drawn here once, on a canvas: windows with their roller blinds, balcony doors, shop fronts, garages, the street doors), the colour
// of each wall in its vertices. Two looks of each block: near, with its balconies, railings, awnings, eaves and roofs; and far, bare
// boxes with the same picture. Metres; y up; a lot's front looks to its face (0 south, 1 east, 2 north, 3 west).
import * as THREE from 'three';
import { rng } from '../util.js';

const N = 8, S = 1024, C = S / N;   // (the picture: 8 × 8 cells)
const CELL = { wall: 0, window: 1, balcony: 2, blind: 3, door: 4, garage: 5, shop: [6, 7, 8, 9], rail: 10, tiles: 11, brick: 12, stone: 13, gravel: 14, old: 15, arch: 16, dark: 17, awning: 18, white: 19 };
let atlas = null;
function picture() {
  if (atlas) return atlas;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), R = rng(7);
  const cell = (i, draw) => { g.save(); g.translate((i % N) * C, Math.floor(i / N) * C); g.beginPath(); g.rect(0, 0, C, C); g.clip(); draw(); g.restore(); };
  const fill = (f, x = 0, y = 0, w = C, h = C) => { g.fillStyle = f; g.fillRect(x, y, w, h); };
  const speck = (n, a, dark = true) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${dark && R() < 0.6 ? '70,60,50' : '255,255,255'},${a * R()})`; g.fillRect(R() * C, R() * C, 1 + R() * 3, 1 + R() * 3); } };
  const glass = (x, y, w, h) => { const q = g.createLinearGradient(x, y, x + w * 0.4, y + h); q.addColorStop(0, '#6f8796'); q.addColorStop(0.45, '#39474f'); q.addColorStop(1, '#1f282d'); g.fillStyle = q; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(230,240,245,.13)'; g.beginPath(); g.moveTo(x + w * 0.1, y); g.lineTo(x + w * 0.42, y); g.lineTo(x + w * 0.1, y + h * 0.7); g.fill(); };
  const slats = (x, y, w, h, a, b) => { for (let i = 0; i < h; i += 4) { fill(a, x, y + i, w, 3); fill(b, x, y + i + 3, w, 1); } };
  const grain = (n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = R() < 0.5 ? `rgba(60,50,40,${a * R()})` : `rgba(255,255,255,${a * R()})`; g.fillRect(R() * C, R() * C, 1, 1); } };
  cell(CELL.wall, () => { fill('#f1efea'); grain(5000, 0.1); });
  cell(CELL.window, () => { fill('#e9e6df'); fill('#cfcac0', 8, 6, C - 16, C - 12); glass(14, 12, C - 28, C - 24); fill('#e7e4dc', C / 2 - 3, 12, 6, C - 24); slats(14, 12, C - 28, 28, '#dcd8cc', '#b3ae9f'); });
  cell(CELL.blind, () => { fill('#e9e6df'); fill('#cfcac0', 8, 6, C - 16, C - 12); slats(14, 12, C - 28, C - 24, '#d9d4c6', '#aca696'); });
  cell(CELL.balcony, () => { fill('#dcd7cc'); fill('#5d4636', 8, 4, C - 16, C - 4); for (const x of [14, C / 2 + 3]) { glass(x, 12, C / 2 - 20, 78); fill('#4b382b', x, 94, C / 2 - 20, 26); fill('#6b5140', x + 4, 98, C / 2 - 28, 18); fill('#5d4636', x, 48, C / 2 - 20, 4); } });
  cell(CELL.door, () => { fill('#cdc5b6'); fill('#3e2c20', 10, 4, C - 20, C - 4); for (const x of [16, C / 2 + 3]) for (const [y, h] of [[34, 38], [78, 42]]) { fill('#54402f', x, y, C / 2 - 21, h); fill('#46331f', x + 5, y + 5, C / 2 - 31, h - 10); } glass(16, 9, C - 32, 20); fill('#c9a85a', C / 2 - 8, 74, 4, 10); });
  cell(CELL.garage, () => { fill('#b9b4a8'); slats(6, 8, C - 12, C - 8, '#8d9499', '#6b7277'); });
  // The shops: their sign over the window, and what is seen in it: clothes on dummies, bread on shelves, books, bottles
  const signs = ['#6d2430', '#23464f', '#2f4d35', '#33333b'], names = ['Moda Enmig', 'Forn de Pa', 'Llibreria', 'Celler'];
  CELL.shop.forEach((id, i) => cell(id, () => {
    fill('#8d867a'); fill(signs[i], 3, 3, C - 6, 22); g.fillStyle = '#f3e6c4'; g.font = '600 15px Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(names[i], C / 2, 15);
    const q = g.createLinearGradient(0, 30, 0, 118); q.addColorStop(0, '#f0d9a8'); q.addColorStop(0.35, '#9c8562'); q.addColorStop(1, '#3d342b'); g.fillStyle = q; g.fillRect(6, 30, 76, 86);
    if (i === 0) for (let k = 0; k < 3; k++) { const x = 20 + k * 24, t = ['#7f2f3b', '#e6ded0', '#2f4660'][k]; g.fillStyle = '#d9b99a'; g.beginPath(); g.arc(x, 52, 4, 0, 7); g.fill(); g.fillStyle = t; g.beginPath(); g.moveTo(x - 7, 58); g.lineTo(x + 7, 58); g.lineTo(x + 5, 78); g.lineTo(x + 9, 100); g.lineTo(x - 9, 100); g.lineTo(x - 5, 78); g.fill(); fill('#2a2320', x - 1, 100, 2, 12); }
    else for (let y = 52; y < 116; y += i === 1 ? 21 : 16) { fill('#5a4330', 8, y, 72, 3); for (let x = 10; x < 78;) { const w = i === 1 ? 9 + R() * 5 : i === 2 ? 2 + R() * 3 : 4, h = i === 1 ? 5 + R() * 2 : i === 2 ? 9 + R() * 3 : 11; g.fillStyle = i === 1 ? `rgb(${190 + R() * 30},${130 + R() * 26},${66 + R() * 24})` : i === 2 ? ['#7d2f35', '#2e4d5e', '#c9b27a', '#45603f', '#d9d2c2'][Math.floor(R() * 5)] : ['#23402b', '#4a1c22', '#6b5a24'][Math.floor(R() * 3)]; if (i === 1) { g.beginPath(); g.ellipse(x + w / 2, y - h / 2, w / 2, h / 2, 0, 0, 7); g.fill(); } else g.fillRect(x, y - h, w, h); x += w + (i === 2 ? 0.4 : 2); } }
    g.fillStyle = 'rgba(210,228,238,.16)'; g.beginPath(); g.moveTo(12, 30); g.lineTo(40, 30); g.lineTo(14, 116); g.lineTo(6, 116); g.lineTo(6, 60); g.fill();
    fill('#3a332c', 6, 116, 76, 12); fill('#4d4136', 82, 28, 4, 100); fill('#6a4c34', 88, 30, 34, 98); glass(92, 34, 26, 66); fill('#5a3f2a', 92, 104, 26, 18); fill('#d2b266', 91, 76, 2, 12);
  }));
  cell(CELL.rail, () => { g.clearRect(0, 0, C, C); g.fillStyle = '#23211f'; g.fillRect(0, 2, C, 8); g.fillRect(0, C - 14, C, 7); for (let x = 3; x < C; x += 10) g.fillRect(x, 4, 4, C - 10); });
  cell(CELL.tiles, () => { for (let y = 0; y < C; y += 16) for (let x = 0; x < C; x += 13) { fill(`rgb(${172 + R() * 34},${96 + R() * 26},${66 + R() * 20})`, x, y, 13, 16); fill('rgba(60,25,15,.4)', x, y, 3, 16); fill('rgba(60,25,15,.35)', x, y + 13, 13, 3); } });
  cell(CELL.brick, () => { fill('#c9b8a4'); for (let y = 0, k = 0; y < C; y += 8, k++) for (let x = -(k % 2) * 8; x < C; x += 16) fill(`rgb(${168 + R() * 26},${92 + R() * 20},${68 + R() * 16})`, x, y, 15, 7); });
  cell(CELL.stone, () => { fill('#b8aa90'); for (let y = 0, k = 0; y < C; y += 21, k++) for (let x = -(k % 2) * 20; x < C; x += 42) { const v = R() * 18; fill(`rgb(${206 + v},${190 + v},${160 + v})`, x, y, 41, 20); } speck(500, 0.12); });
  cell(CELL.gravel, () => { fill('#a9a59c'); speck(1600, 0.3); });
  cell(CELL.old, () => { fill('#ece6d9'); grain(7000, 0.16); for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(110,90,70,${0.012 + R() * 0.018})`; g.beginPath(); g.ellipse(R() * C, R() * C, 6 + R() * 16, 6 + R() * 20, R() * 3, 0, 7); g.fill(); } });
  cell(CELL.arch, () => { fill('#d9cdb4'); g.fillStyle = '#2d2a28'; g.beginPath(); g.moveTo(22, C); g.lineTo(22, 58); g.arc(C / 2, 58, C / 2 - 22, Math.PI, 0); g.lineTo(C - 22, C); g.fill(); });
  cell(CELL.dark, () => fill('#2a2a2c'));
  cell(CELL.awning, () => { for (let x = 0, i = 0; x < C; x += 16, i++) fill(i % 2 ? '#f2ede2' : '#ffffff', x, 0, 16, C); for (let x = 0; x < C; x += 32) fill('#b7b0a4', x, 0, 16, C); });
  cell(CELL.white, () => fill('#ffffff'));
  atlas = new THREE.CanvasTexture(c); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 4;
  return atlas;
}
let mat = null;
export const cityMaterial = () => (mat ||= new THREE.MeshLambertMaterial({ map: picture(), vertexColors: true, alphaTest: 0.5 }));

const col = new THREE.Color();
class Build {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.i = []; }
  // A quad from its corner o along a (its width) and b (its height); the cell of the picture, part [u0, v0, u1, v1] of it
  quad(o, a, b, cell, tint = '#ffffff', part = [0, 0, 1, 1], shade = 1) {
    const n0 = this.p.length / 3, nx = a[1] * b[2] - a[2] * b[1], ny = a[2] * b[0] - a[0] * b[2], nz = a[0] * b[1] - a[1] * b[0], l = Math.hypot(nx, ny, nz) || 1;
    col.set(tint);
    const e = 0.012, cx = (cell % N) / N, cy = 1 - Math.floor(cell / N) / N, U = q => cx + (e + q * (1 - 2 * e)) / N, W = q => cy - 1 / N + (e + q * (1 - 2 * e)) / N;
    for (const [s, t] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      this.p.push(o[0] + a[0] * s + b[0] * t, o[1] + a[1] * s + b[1] * t, o[2] + a[2] * s + b[2] * t); this.n.push(nx / l, ny / l, nz / l);
      this.u.push(U(s ? part[2] : part[0]), W(t ? part[3] : part[1])); const k = shade * (o[1] < 0.2 && !t ? 0.82 : 1); this.c.push(col.r * k, col.g * k, col.b * k);
    }
    this.i.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
  }
  // A wall w × h, its picture repeated about every 4 m
  wall(F, x, y, w, h, z, cell, tint) { const nx = Math.max(1, Math.round(w / 4)), ny = Math.max(1, Math.round(h / 4)); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) this.quad(F.at(x + w * i / nx, y + h * j / ny, z), F.a(w / nx), [0, h / ny, 0], cell, tint); }
  // A box in the frame of a front: x along it, y up, z out of it
  box(F, x, y, z, w, h, d, cell, tint) {
    this.quad(F.at(x, y, z + d), F.a(w), [0, h, 0], cell, tint); this.quad(F.at(x + w, y, z + d), F.d(-d), [0, h, 0], cell, tint, undefined, 0.92); this.quad(F.at(x, y, z), F.d(d), [0, h, 0], cell, tint, undefined, 0.92);
    this.quad(F.at(x, y + h, z + d), F.a(w), F.d(-d), cell, tint); this.quad(F.at(x, y, z), F.a(w), F.d(d), cell, tint, undefined, 0.6);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  }
}
// The frame of one side of a lot: x along it from its left (seen from outside), z out of it
function frame(l, face) {
  const w = face & 1 ? l.y1 - l.y0 : l.x1 - l.x0, o = [[l.x0, l.y1], [l.x1, l.y1], [l.x1, l.y0], [l.x0, l.y0]][face], a = [[1, 0], [0, -1], [-1, 0], [0, 1]][face], d = [[0, 1], [1, 0], [0, -1], [-1, 0]][face];
  return { w, at: (x, y, z) => [o[0] + a[0] * x + d[0] * z, y, o[1] + a[1] * x + d[1] * z], a: k => [a[0] * k, 0, a[1] * k], d: k => [d[0] * k, 0, d[1] * k] };
}
const PAINT = { old: ['#efe0c2', '#e8c9a0', '#dfb58e', '#f0ead9', '#d9c7a6', '#e3b9a0'], modernist: ['#e9d3a6', '#c9d2c0', '#e6bfae', '#b9c7cf', '#f1e6cf'], plain: ['#f1ede3', '#e7dcc6', '#dcd3c4', '#efd9b9'], seventies: ['#e9e4d8', '#d8cfbf', '#cfc4b2', '#e4d3b8'], brick: ['#ffffff', '#f0dfd2', '#e4cfc0'] };
const AWN = ['#8f2f36', '#2f5b45', '#2e4c6b', '#c79a43', '#d9d2c2'];
const FLOOR = 3.1, GROUND = 4;
export const heightOf = l => GROUND + (l.floors - 1) * FLOOR;

// One house. near: with all that stands out of it
function house(B, l, open, near) {
  const R = rng(l.seed + 1), st = l.style, tint = PAINT[st][Math.floor(R() * PAINT[st].length)], wallC = st === 'brick' ? CELL.brick : st === 'old' ? CELL.old : CELL.wall, H = heightOf(l), F = frame(l, l.face);
  const pitched = st === 'old' || (st === 'plain' && l.floors < 4), awn = AWN[Math.floor(R() * AWN.length)], trim = st === 'modernist' ? '#f7f0df' : '#d8cfbf', shut = R() < 0.35;
  for (let face = 0; face < 4; face++) {
    const G = frame(l, face), front = face === l.face, seen = open(l, face);
    if (!front && !seen && !near) { G.w && B.quad(G.at(0, 0, 0), G.a(G.w), [0, H, 0], wallC, tint); continue; }
    if (near) B.wall(G, 0, 0, G.w, H, 0, wallC, tint); else B.quad(G.at(0, 0, 0), G.a(G.w), [0, H, 0], wallC, tint);
    if (!front && !seen) continue;
    const n = Math.max(1, Math.floor(G.w / (st === 'seventies' ? 2.7 : 2.9))), step = G.w / n;
    // the ground floor
    if (front || seen === 2) {
      const doorAt = front ? Math.floor(R() * n) : -1;
      if (near && (l.use === 'shop' || st === 'modernist')) B.box(G, 0, 0, 0, G.w, 0.5, 0.05, CELL.stone, '#cfc6b6');
      for (let i = 0; i < n; i++) {
        const x = i * step;
        if (i === doorAt && (n > 1 || l.use === 'homes')) B.quad(G.at(x + step / 2 - 0.75, 0, 0.06), G.a(1.5), [0, 2.7, 0], CELL.door);
        else if (l.use === 'shop') { B.quad(G.at(x + 0.12, 0, 0.07), G.a(step - 0.24), [0, 3.4, 0], CELL.shop[(l.seed + (l.seed >> 3)) % 4]); if (near && l.seed % 3 === 0) { B.quad(G.at(x + 0.1, 2.65, 1.25), G.a(step - 0.2), [G.d(-1.18)[0], 0.55, G.d(-1.18)[2]], CELL.awning, awn); } }
        else if (l.use === 'garage' && front && i === (doorAt + 1) % n) B.quad(G.at(x + 0.1, 0, 0.06), G.a(step - 0.2), [0, 2.7, 0], CELL.garage);
        else { B.quad(G.at(x + step / 2 - 0.55, 1.1, 0.05), G.a(1.1), [0, 1.5, 0], CELL.window); if (near) B.quad(G.at(x + step / 2 - 0.6, 1.05, 0.12), G.a(1.2), [0, 1.6, 0], CELL.rail); }
      }
    }
    // the floors above: a balcony door or a window in each bay
    for (let f = 1; f < l.floors; f++) {
      const y = GROUND + (f - 1) * FLOOR, long = st === 'seventies' && front && f % 1 === 0;
      if (near && (st === 'modernist' || (st === 'old' && f === 1))) B.box(G, 0, y - 0.18, 0, G.w, 0.18, 0.12, CELL.wall, trim);
      for (let i = 0; i < n; i++) {
        const cx = (i + 0.5) * step, r = R(), bal = front && (st === 'old' || st === 'modernist' ? true : st === 'plain' ? i % 2 === 0 : st === 'brick' ? i % 3 !== 1 : false), closed = r < (shut ? 0.5 : 0.22);
        if (bal || long) B.quad(G.at(cx - 0.6, y + 0.02, 0.05), G.a(1.2), [0, 2.35, 0], closed ? CELL.blind : CELL.balcony); else B.quad(G.at(cx - 0.6, y + 0.95, 0.05), G.a(1.2), [0, 1.35, 0], closed ? CELL.blind : CELL.window);
        if (!near) continue;
        if (bal) { B.box(G, cx - 0.85, y - 0.1, 0, 1.7, 0.12, 0.55, CELL.stone, '#d9d2c4'); B.quad(G.at(cx - 0.85, y, 0.54), G.a(1.7), [0, 0.98, 0], CELL.rail); B.quad(G.at(cx - 0.85, y, 0), G.d(0.54), [0, 0.98, 0], CELL.rail, undefined, [0, 0, 0.35, 1]); B.quad(G.at(cx + 0.85, y, 0.54), G.d(-0.54), [0, 0.98, 0], CELL.rail, undefined, [0, 0, 0.35, 1]); }
        else if (!long) B.box(G, cx - 0.7, y + 0.85, 0, 1.4, 0.09, 0.12, CELL.wall, trim);
        if (!bal && !long && r > 0.86) B.box(G, cx + 0.72, y + 0.3, 0, 0.8, 0.55, 0.3, CELL.wall, '#dfe0de');   // (the air conditioning)
      }
      if (near && long && G.w > 5) { B.box(G, 0.4, y - 0.12, 0, G.w - 0.8, 0.14, 1.1, CELL.wall, '#d5cdbd'); B.box(G, 0.4, y, 1.02, G.w - 0.8, 0.95, 0.08, l.seed % 2 ? CELL.wall : CELL.brick, l.seed % 2 ? tint : '#ffffff'); }
    }
    if (near) B.box(G, -0.02, H - 0.25, 0, G.w + 0.04, 0.25, pitched ? 0.45 : 0.22, CELL.wall, trim);   // (the eaves)
  }
  // the roof: tiles falling to the front and to the back, or a flat one with its wall round it and the stairs' hut
  const w = F.w, d = l.face & 1 ? l.x1 - l.x0 : l.y1 - l.y0;
  if (pitched) {
    const rise = Math.min(2.2, d * 0.17), nx = near ? Math.max(1, Math.round(w / 3)) : 1;
    for (let i = 0; i < nx; i++) { const x = w * i / nx, k = w / nx, up = F.d(-d / 2); B.quad(F.at(x, H, 0.4), F.a(k), [up[0] * (1 + 0.8 / d), rise, up[2] * (1 + 0.8 / d)], CELL.tiles); const dn = F.d(d / 2); B.quad(F.at(x + k, H, -d), F.a(-k), [dn[0], rise, dn[2]], CELL.tiles); }
    for (const [x, s] of [[0, -1], [w, 1]]) { const n0 = B.p.length / 3; B.quad(F.at(x, H, s > 0 ? 0 : -d), F.d(s > 0 ? -d : d), [0, 0.001, 0], wallC, tint); const q = F.at(x, H + rise, -d / 2); for (const v of [2, 3]) { B.p[(n0 + v) * 3] = q[0]; B.p[(n0 + v) * 3 + 1] = q[1]; B.p[(n0 + v) * 3 + 2] = q[2]; } }
  } else {
    B.quad([l.x0, H, l.y1], [l.x1 - l.x0, 0, 0], [0, 0, l.y0 - l.y1], CELL.gravel);
    for (let face = 0; face < 4; face++) { const G = frame(l, face); if (near) B.box(G, 0, H, -0.2, G.w, 0.9, 0.2, CELL.wall, tint); else B.quad(G.at(0, H, 0), G.a(G.w), [0, 0.9, 0], CELL.wall, tint); }
    const cx = (l.x0 + l.x1) / 2, cy = (l.y0 + l.y1) / 2, hut = { x0: cx - 1.6, x1: cx + 1.6, y0: cy - 1.4, y1: cy + 1.4 };
    for (let face = 0; face < 4; face++) { const G = frame(hut, face); B.quad(G.at(0, H, 0), G.a(G.w), [0, 2.4, 0], CELL.wall, tint); }
    B.quad([hut.x0, H + 2.4, hut.y1], [3.2, 0, 0], [0, 0, -2.8], CELL.gravel);
  }
}
// Is that side of a lot seen? 2: it stands at the edge of its block (it looks on a street), 1: over a lower neighbour, 0: against another
const sideOf = b => (l, f) => ((f === 0 ? l.y1 === b.y1 : f === 1 ? l.x1 === b.x1 : f === 2 ? l.y0 === b.y0 : l.x0 === b.x0) ? 2 : 0);
export function blockGeometry(b, near = true) { const B = new Build(), open = sideOf(b); for (const l of b.lots) house(B, l, open, near); return B.geometry(); }
