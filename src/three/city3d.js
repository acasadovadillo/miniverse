// The houses of the city (src/city.js) as they are seen: the square of 64 m by 64 of each one mesh, all with one material. A front is one
// flat piece as wide and as high as it is, however many windows it has: its picture (one bay of one floor, a layer of a stack of
// pictures drawn here once) goes over and over it, and the shader picks for each window whether its blind is down and whether there is
// a light behind it at night. So a street costs next to nothing. Within NEAR m, what stands out of the fronts besides: balconies with
// their railings, cornices, awnings, the walls round the terraces.
// Each house looks as those of its year and its use do in the city: the old plastered ones with iron balconies, the modernist ones, the
// blocks of the sixties and seventies with long balconies, brick, and the glass of today. Metres, y up.
import * as THREE from 'three';
import { RoomsView } from './cityrooms3d.js';
import { rng, ihash } from '../util.js';
import { GFX } from '../settings.js';
import { CITY } from '../world/city.js';
import { monuments } from './monuments3d.js';
import { SIDE, cellKey } from '../city.js';
import { isAway } from '../world/away.js';
import { besideLayer } from '../homes.js';
import { L, MORE, SIGNS, SIGNS_ES, LOCAL, isShop, isCivic, AWN, GROUND, FLOOR, heightOf, lookOf, realBay, realLayer, doorOf, frontLayer, windowLayer, PORTAL } from '../citylook.js';

const S = 256, NEAR = 58, FAR = 175, BUDGET = 3;   // px of a picture; m from which one sees what stands out, and the houses at all (by the view distance); ms a frame

// ---------- the pictures ----------
// The colour of each layer, and in its alpha what it is: 1 a wall (it takes the colour of its house), ½ anything else, 0 glass
let stack = null, spanish = false;   // (spanish: the shops' signs, in Spanish)
function* paintStack(only = false) {
  const c = document.createElement('canvas'), k = document.createElement('canvas'); c.width = c.height = k.width = k.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }), m = k.getContext('2d', { willReadFrequently: true }), data = only ? stack.image.data : new Uint8Array(S * S * 4 * L.N);   // (only: no more than the shops' fronts, again)
  let R = rng(7);
  const U = S / 128, fill = (f, x = 0, y = 0, w = 128, h = 128, what = 0.5) => { g.fillStyle = f; g.fillRect(x * U, y * U, w * U, h * U); if (what !== null) { m.fillStyle = what === 1 ? '#fff' : what === 0 ? '#000' : '#808080'; m.fillRect(x * U, y * U, w * U, h * U); } };
  const grain = (n, a, x = 0, y = 0, w = 128, h = 128) => { for (let i = 0; i < n; i++) { g.fillStyle = R() < 0.55 ? `rgba(60,50,40,${a * R()})` : `rgba(255,255,255,${a * R()})`; g.fillRect((x + R() * w) * U, (y + R() * h) * U, 1 + R() * 2, 1 + R() * 2); } };
  const blot = (n, a, r = 20) => { for (let i = 0; i < n; i++) { g.fillStyle = `rgba(95,80,62,${a * R()})`; g.beginPath(); g.ellipse(R() * S, R() * S, (4 + R() * r) * U, (6 + R() * r * 1.4) * U, R() * 3, 0, 7); g.fill(); } };
  const glass = (x, y, w, h) => { const q = g.createLinearGradient(x * U, y * U, (x + w * 0.5) * U, (y + h) * U); q.addColorStop(0, '#8fa5b1'); q.addColorStop(0.4, '#4a5b65'); q.addColorStop(1, '#262f35'); fill(q, x, y, w, h, 0); g.fillStyle = 'rgba(225,238,245,.13)'; g.beginPath(); g.moveTo((x + w * 0.15) * U, y * U); g.lineTo((x + w * 0.5) * U, y * U); g.lineTo((x + w * 0.2) * U, (y + h) * U); g.lineTo(x * U, (y + h) * U); g.fill(); };
  const slats = (x, y, w, h, a, b, s = 4) => { for (let i = 0; i < h; i += s) { fill(a, x, y + i, w, s - 0.8); fill(b, x, y + i + s - 0.8, w, 0.8); } };
  const plaster = (stains = 14) => { fill('#f2efe8', 0, 0, 128, 128, 1); blot(stains, 0.05); grain(2600, 0.09); };
  const bricks = () => { fill('#cdbfae', 0, 0, 128, 128, 0.5); const h = 128 / 40, w = 128 / 13; for (let y = 0, q = 0; q < 40; y += h, q++) for (let x = -(q % 2) * w / 2; x < 128; x += w) fill(`rgb(${158 + R() * 30},${88 + R() * 24},${64 + R() * 18})`, x + 0.3, y + 0.3, w - 0.6, h - 0.6, null); };
  const shade = (x, y, w, h, a = 0.35) => { const q = g.createLinearGradient(0, y * U, 0, (y + h) * U); q.addColorStop(0, `rgba(20,16,12,${a})`); q.addColorStop(1, 'rgba(20,16,12,0)'); g.fillStyle = q; g.fillRect(x * U, y * U, w * U, h * U); };
  // (a balcony door, shut in part of the houses: two leaves with their panes, a frame, louvred shutters)
  const doorWin = (x, y, w, h, shut, wood = '#5d4636') => { fill('#d6cfc0', x - 5, y - 6, w + 10, h + 6); fill(wood, x, y, w, h); if (shut) { slats(x + 2, y + 2, w / 2 - 3, h - 2, '#7c6a52', '#4f4130', 3); slats(x + w / 2 + 1, y + 2, w / 2 - 3, h - 2, '#7c6a52', '#4f4130', 3); } else for (const s of [x + 3, x + w / 2 + 1.5]) { glass(s, y + 4, w / 2 - 4.5, h * 0.68); fill('#46341f', s, y + h * 0.76, w / 2 - 4.5, h * 0.2); fill(wood, s, y + h * 0.36, w / 2 - 4.5, 2); } shade(x, y, w, 9); };
  const win = (x, y, w, h, shut, frame = '#ece9e2') => { fill('#c9c3b6', x - 3, y - 3, w + 6, h + 6); fill('#d9d4c8', x - 5, y + h + 2, w + 10, 4); if (shut) slats(x, y, w, h, '#ddd8cb', '#b2ac9c'); else { glass(x, y, w, h); fill(frame, x + w / 2 - 1.5, y, 3, h); fill(frame, x, y, w, 2); fill(frame, x, y + h - 2, w, 2); fill(frame, x, y, 2, h); fill(frame, x + w - 2, y, 2, h); slats(x, y, w, h * 0.22, '#ddd8cb', '#b2ac9c'); } shade(x, y, w, 7); };
  // (courses of stones of all sizes, each with its corners knocked off, and lime between)
  const rubble = (y0, h) => {
    fill('#a69a86', 0, y0, 128, h); grain(900, 0.2, 0, y0, 128, h);
    for (let y = y0 + 0.6; y < y0 + h - 1.5;) {
      const t = Math.min(y0 + h - 0.6 - y, 6 + R() * 7);
      for (let x = -R() * 8, x0 = x; x < 128 + x0;) {
        const w = Math.min(7 + R() * 17, 128 + x0 - x), v = R() * 42, warm = R() * 10, k = Math.min(t, w) * (0.18 + R() * 0.16), J = () => (R() - 0.5) * 1.3;
        const pts = [[x + k + 0.5, y + J() * 0.4], [x + w - k, y + J() * 0.4 + 0.3], [x + w - 0.7, y + k], [x + w - 0.7 + J() * 0.5, y + t - k], [x + w - k, y + t - 0.7], [x + k, y + t - 0.7 + J() * 0.3], [x + 0.5, y + t - k], [x + 0.5 + J() * 0.4, y + k]];
        for (const X of [0, 128]) { g.beginPath(); pts.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo']((a + X) * U, b * U)); g.closePath(); g.fillStyle = `rgb(${128 + v + warm},${122 + v + warm * 0.5},${112 + v})`; g.fill(); g.strokeStyle = 'rgba(58,48,38,.35)'; g.lineWidth = 0.7 * U; g.stroke(); }
        x += w;
      }
      y += t;
    }
    blot(10, 0.07);
  };
  const granite = (x, y, w, h) => { fill('#b9b4aa', x, y, w, h); for (let q = y; q < y + h; q += 15) { fill('rgba(70,64,56,.4)', x, q, w, 0.8, null); } fill('rgba(70,64,56,.35)', x, y + 11, w, 1, null); grain(500, 0.25, x, y, w, h); };
  const boards = (x, y, w, h, nails) => { for (let i = 0, n = Math.round(w / 7), b = w / n; i < n; i++) { const v = R() * 18; fill(`rgb(${98 + v},${68 + v},${44 + v})`, x + i * b, y, b - 0.7, h); fill('#3b2919', x + (i + 1) * b - 0.7, y, 0.7, h); if (nails) for (const q of [0.1, 0.45, 0.62, 0.94]) fill('#2b2622', x + i * b + b / 2 - 0.8, y + h * q, 1.8, 1.8); } };
  const rails = (y, h, x = 6, w = 116) => { fill('#26231f', x, y, w, 2.4); fill('#26231f', x, y + h - 3, w, 2); for (let i = x; i < x + w; i += 6) fill('#26231f', i, y, 1.5, h - 1); };
  const shopFront = (i, door = true) => {
    fill('#8d867a', 0, 0, 128, 128, 1); fill(SIGNS[i][1], door ? 5 : 0, 14, door ? 118 : 128, 18); if (door) { g.fillStyle = '#f5ead0'; g.font = `600 ${13 * U}px ${i % 3 === 1 ? 'Helvetica, Arial, sans-serif' : 'Georgia, serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(spanish ? SIGNS_ES[i] : SIGNS[i][0], 64 * U, 23.5 * U); }
    const W = door ? 72 : 112;   // (how wide its window is)
    const q = g.createLinearGradient(0, 36 * U, 0, 116 * U); q.addColorStop(0, '#d9c08e'); q.addColorStop(0.4, '#8a7454'); q.addColorStop(1, '#3a322a'); fill(q, 8, 36, W, 80, 0);
    if (i === 11) { for (let y = 70; y < 116; y += 15) for (let x = 12; x < 4 + W; x += 6) { fill('#3f6b35', x, y, 4, 9, null); fill(`hsl(${R() * 70 + 300},70%,65%)`, x, y - 4, 4, 5, null); } }
    else if (i === 10) { for (const x of door ? [14, 46] : [14, 46, 80]) { fill('#6b4a30', x, 86, 24, 3, null); fill('#3a2a1e', x + 11, 89, 2, 24, null); fill('#e9e4d8', x + 8, 81, 6, 5, null); } fill('#f0d9a0', 40, 40, 8, 10, null); }
    else if (i === 12) { fill('#26262c', 8, 36, W, 80, null); for (let y = 46; y < 100; y += 20) for (let x = 14; x < W - 8; x += 18) { fill('#e8e2d4', x, y, 13, 16, null); fill(`hsl(${R() * 360},${R() < 0.6 ? 0 : 60}%,28%)`, x + 3 + R() * 2, y + 3, 6, 9, null); } }
    else if (i === 0) for (let n = 0; n < (door ? 3 : 4); n++) { const x = 20 + n * 24; fill('#d8b898', x - 3, 50, 6, 7, null); fill(['#7f2f3b', '#e6ded0', '#2f4660'][n], x - 8, 58, 16, 26, null); fill('#2f2a26', x - 6, 84, 12, 28, null); }
    else for (let y = 56; y < 114; y += 18) { fill('#5a4330', 10, y, W - 4, 2.4, null); for (let x = 12; x < W + 2;) { const w = i === 1 ? 9 : i === 2 ? 3 : i === 5 ? 7 : 5, h = i === 1 ? 6 : i === 2 ? 11 : i === 5 ? 6 : 10; fill(i === 1 ? '#c58a45' : i === 5 ? ['#d98a2b', '#b8372e', '#7da23c', '#e0b73f'][(R() * 4) | 0] : `hsl(${R() * 360},${i === 2 ? 38 : i === 3 ? 12 : 20}%,${i === 3 ? 80 : 45}%)`, x, y - h, w, h, null); x += w + 2; } }
    g.fillStyle = 'rgba(210,228,238,.15)'; g.beginPath(); g.moveTo(14 * U, 36 * U); g.lineTo(44 * U, 36 * U); g.lineTo(18 * U, 116 * U); g.lineTo(8 * U, 116 * U); g.lineTo(8 * U, 66 * U); g.fill();
    fill('#3a332c', 8, 116, W, 12); if (door) { fill('#4d4136', 80, 34, 4, 94); fill('#6a4c34', 84, 36, 40, 92); glass(88, 40, 32, 72); fill('#d2b266', 86, 74, 2, 12); }
  };
  // (the premises of a real town, citylook.js LOCAL: their sign, and what is in their window. -1: another bay of one, with a blind half down)
  const localFront = i => {
    const [name, colour, goods] = i < 0 ? ['', '#6f6a60', 'blind'] : LOCAL[i], door = i >= 0, W = door ? 72 : 112, any = L => L[(R() * L.length) | 0];
    fill('#e9e2d4', 0, 0, 128, 128, 1); grain(900, 0.08); fill('#a9a08f', 0, 116, 128, 12, 1);
    if (door) { fill(colour, 5, 13, 118, 20); fill('rgba(255,255,255,.18)', 5, 13, 118, 1.2, null); fill('rgba(0,0,0,.25)', 5, 32, 118, 1.2, null); g.fillStyle = '#f7f1e2'; g.font = `600 ${(name.length > 13 ? 10.5 : 13) * U}px ${i % 3 === 1 ? 'Helvetica, Arial, sans-serif' : 'Georgia, serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 64 * U, 23.4 * U, 112 * U); }
    if (goods === 'gate') { fill('#55504a', 8, 36, 112, 92); slats(10, 36, 108, 92, '#8f9492', '#666b69', 5); fill('#3a3632', 10, 120, 108, 8, null); fill('#d8d2c4', 60, 108, 8, 3, null); shade(10, 36, 108, 14, 0.6); return; }
    const q = g.createLinearGradient(0, 36 * U, 0, 116 * U); q.addColorStop(0, '#dfd2ae'); q.addColorStop(0.45, '#97856a'); q.addColorStop(1, '#3e362e'); fill(q, 8, 36, W, 80, 0);
    const shelf = (y, f) => { fill('#5a4a3a', 9, y, W - 2, 2, null); for (let x = 11; x < W + 3;) x += f(x, y) + 1.6; };
    if (goods === 'packets') for (let y = 58; y < 114; y += 18) shelf(y, (x, y0) => { const w = 4 + R() * 5, t = 7 + R() * 7; fill(`hsl(${any([4, 30, 48, 120, 205, 350])},${45 + R() * 30}%,${42 + R() * 24}%)`, x, y0 - t, w, t, null); return w; });
    else if (goods === 'sweets') for (let y = 60; y < 114; y += 17) shelf(y, (x, y0) => { fill('rgba(235,240,240,.6)', x, y0 - 11, 8, 11, null); fill(`hsl(${R() * 360},72%,58%)`, x + 1, y0 - 8, 6, 7.5, null); return 8; });
    else if (goods === 'books') for (let y = 56; y < 114; y += 19) shelf(y, (x, y0) => { const w = 2 + R() * 3, t = 9 + R() * 5; fill(`hsl(${R() * 360},42%,${40 + R() * 25}%)`, x, y0 - t, w, t, null); return w - 1; });
    else if (goods === 'tins') for (let y = 60; y < 114; y += 18) shelf(y, (x, y0) => { fill('#a8231c', x, y0 - 10, 8, 10, null); fill('#e8d9a8', x, y0 - 7, 8, 4, null); return 8; });
    else if (goods === 'pots') for (let y = 66; y < 114; y += 24) shelf(y, (x, y0) => { const w = 9 + R() * 6; fill(any(['#b8643c', '#8a4a2c', '#d8cdb8', '#3f6a8a']), x, y0 - w, w, w, null); fill('rgba(30,18,10,.35)', x + w * 0.7, y0 - w, w * 0.3, w, null); fill('#efe6d2', x + 1, y0 - w * 0.6, w - 2, 1.4, null); return w; });
    else if (goods === 'meat') { fill('#f1efe9', 8, 36, W, 80, null); for (let x = 16; x < W + 2; x += 13) { fill('#3a3632', x + 3, 40, 1, 6, null); fill(any(['#8f2f28', '#a8483a', '#7a261f']), x, 46, 7, 22 + R() * 8, null); fill('#e8c9b8', x + 1, 48, 2, 16, null); } fill('#d9dcdb', 8, 86, W, 30, null); for (let x = 12; x < W; x += 15) fill(any(['#b0453a', '#d88a78', '#8f2f28']), x, 90, 12, 7, null); }
    else if (goods === 'hair') { fill('#cfc3d8', 8, 36, W, 80, null); for (const x of [16, 48]) { fill('#5a4636', x - 2, 48, 26, 36, null); fill('#e4eef2', x, 50, 22, 32, null); fill('#2f2a30', x + 4, 88, 14, 14, null); fill('#2f2a30', x + 9, 102, 4, 12, null); } }
    else if (goods === 'tables') { for (const x of [14, 46]) { fill('#f1ead8', x, 88, 26, 4, null); fill('#4a3222', x + 12, 92, 2, 22, null); fill('#ffffff', x + 6, 85, 5, 3, null); fill('#8a2f2f', x + 16, 81, 3, 7, null); } fill('#f0d9a0', 40, 40, 9, 9, null); fill('rgba(240,230,205,.55)', 8, 62, W, 6, null); }
    else if (goods === 'frames') for (const [x, y, w, t] of [[13, 44, 26, 20], [44, 42, 30, 24], [13, 70, 18, 26], [36, 74, 38, 26]]) { fill(any(['#b08a3f', '#4a3222', '#2a2622']), x, y, w, t, null); fill(`hsl(${any([30, 95, 205, 25])},35%,${50 + R() * 20}%)`, x + 3, y + 3, w - 6, t - 6, null); fill('rgba(60,80,50,.5)', x + 3, y + t * 0.6, w - 6, t * 0.4 - 3, null); }
    else if (goods === 'cloth') { for (let k = 0; k < 3; k++) { const x = 18 + k * 22; fill('#6a4c34', x + 4, 50, 1.5, 60, null); fill(any(['#7a3f5a', '#d8cdb8', '#2f4f6a', '#a8762f']), x - 3, 58, 16, 30, null); } for (let x = 12; x < W; x += 9) fill(`hsl(${R() * 360},50%,55%)`, x, 104, 7, 9, null); }
    else if (goods === 'machines') { fill('#eef0f0', 14, 66, 22, 48, null); fill('#c6ccce', 16, 84, 18, 1.5, null); fill('#eef0f0', 40, 82, 24, 32, null); fill('#3a4348', 45, 90, 14, 14, null); fill('#1d2226', 40, 50, 34, 22, null); fill('#4d7f9f', 42, 52, 30, 18, null); }
    else { fill('#e4e2da', 8, 36, W, 46, null); for (let y = 40; y < 82; y += 5) fill('rgba(120,115,105,.35)', 8, y, W, 0.8, null); fill('#f7f6f0', 14, 88, 15, 20, null); fill(colour, 14, 88, 15, 5, null); fill('#f7f6f0', 34, 88, 15, 20, null); fill('#c79a43', 34, 88, 15, 5, null); }
    g.fillStyle = 'rgba(210,228,238,.16)'; g.beginPath(); g.moveTo(14 * U, 36 * U); g.lineTo(44 * U, 36 * U); g.lineTo(18 * U, 116 * U); g.lineTo(8 * U, 116 * U); g.lineTo(8 * U, 66 * U); g.fill();
    if (door) { fill('#4d4136', 80, 34, 4, 94); fill(colour, 84, 36, 40, 92); glass(88, 40, 32, 72); fill('#d2b266', 86, 74, 2, 12); }
  };
  const D = {
    [L.wall]: () => plaster(26),
    [L.old]: s => { plaster(20); doorWin(40, 26, 48, 100, s); fill('#cfc7b6', 24, 121, 80, 7); rails(84, 38, 26, 76); },
    [L.modern]: s => { plaster(8); fill('#fbf6ea', 0, 0, 128, 5); fill('#e0d8c6', 0, 5, 128, 2); fill('#f7f0df', 28, 12, 72, 9); fill('#f7f0df', 32, 20, 6, 104); fill('#f7f0df', 90, 20, 6, 104); fill('#e9dfc8', 58, 8, 12, 14); doorWin(42, 26, 44, 100, s, '#4c5a4a'); rails(84, 38, 24, 80); },
    [L.plain]: s => { plaster(18); win(34, 30, 60, 60, s); },
    [L.brick]: s => { bricks(); win(28, 30, 72, 60, s); },
    [L.long]: s => { plaster(12); win(12, 26, 40, 58, s); fill('#d8d2c4', 62, 20, 56, 106); glass(65, 23, 24, 100); if (s) slats(65, 23, 50, 60, '#ddd8cb', '#b2ac9c'); else glass(92, 23, 24, 100); fill('#e9e6df', 89, 20, 3, 106); shade(0, 0, 128, 40, 0.5); fill('#e6e0d2', 0, 90, 128, 38, 1); fill('#b9b1a1', 0, 88, 128, 3); },
    [L.today]: s => { plaster(3); fill('#8f8b84', 0, 0, 128, 3); fill('#5b5f63', 14, 18, 100, 104); if (s) slats(17, 21, 94, 98, '#c9c6bf', '#a3a099', 5); else { glass(17, 21, 45, 98); glass(66, 21, 45, 98); } fill('rgba(190,215,220,.35)', 14, 84, 100, 38, null); },
    [L.glass]: s => { fill('#5a646b'); for (let i = 0; i < 2; i++) { glass(i * 64 + 2, 22, 60, 104); } fill('#77828a', 0, 0, 128, 20); if (s) slats(66, 22, 60, 60, '#cfd2d0', '#aeb2b0', 5); },
    [L.court]: s => { plaster(30); win(46, 36, 36, 48, s); fill('#a9a295', 12, 0, 5, 128); if (s) { fill('#dcdad4', 92, 60, 24, 18); fill('#8c8a86', 95, 63, 13, 12); } },
    [L.party]: () => { plaster(60); for (let i = 0; i < 9; i++) { const x = R() * 128, w = 1 + R() * 5; g.fillStyle = `rgba(80,66,50,${0.04 + R() * 0.06})`; g.fillRect(x * U, 0, w * U, S); } fill('rgba(120,108,92,.16)', 0, 126, 128, 2, null); },
    [L.door]: () => { plaster(14); fill('#cdc2ac', 32, 12, 64, 116); fill('#3e2c20', 38, 18, 52, 110); for (const x of [41, 66]) { fill('#54402f', x, 44, 21, 36); fill('#54402f', x, 86, 21, 38); fill('#46331f', x + 4, 49, 13, 26); fill('#46331f', x + 4, 91, 13, 28); } glass(41, 21, 46, 18); fill('#c9a860', 62, 78, 3, 6); },
    [L.garage]: () => { plaster(14); fill('#a8a297', 8, 22, 112, 106); slats(12, 26, 104, 102, '#8f969b', '#6d7479', 7); },
    [L.grille]: () => { plaster(16); win(36, 40, 56, 54, false); for (let x = 36; x < 94; x += 7) fill('#25221f', x, 36, 1.6, 62); fill('#25221f', 33, 52, 62, 1.6); fill('#25221f', 33, 80, 62, 1.6); fill('#b3a995', 0, 104, 128, 24); },
    [L.portal]: () => { plaster(8); fill('#74624e', 14, 14, 100, 114); fill('#8b8b88', 26, 24, 76, 104); glass(29, 27, 33, 100); glass(66, 27, 33, 100); fill('#d5d2ca', 63, 72, 2, 24); fill('#cfcabd', 104, 52, 7, 22); for (let i = 0; i < 5; i++) fill('#4c4a46', 105.5, 55 + i * 3.6, 4, 1.4); },
    [L.shut]: () => { fill('#8d867a', 0, 0, 128, 128, 1); fill('#5d5850', 5, 14, 118, 18); slats(8, 36, 112, 90, '#9aa0a3', '#777d80', 5); g.strokeStyle = 'rgba(60,70,120,.5)'; g.lineWidth = 2.5 * U; g.beginPath(); g.moveTo(24 * U, 96 * U); for (let i = 0; i < 9; i++) g.quadraticCurveTo((28 + i * 9) * U, (70 + R() * 34) * U, (32 + i * 9) * U, (84 + R() * 22) * U); g.stroke(); },
    [L.tile]: () => { fill('#8f5a44'); for (let y = 0; y < 128; y += 16) for (let x = 0; x < 128; x += 8) fill(`rgb(${152 + R() * 26},${92 + R() * 18},${70 + R() * 14})`, x + 0.4, y + 0.4, 7.2, 15.2); blot(12, 0.1); },
    [L.gravel]: () => { fill('#a29d93'); grain(9000, 0.3); blot(14, 0.08); },
    [L.teja]: () => { fill('#8a4c36'); for (let x = 0; x < 128; x += 8) for (let y = 0; y < 128; y += 16) { fill(`rgb(${166 + R() * 34},${98 + R() * 26},${70 + R() * 20})`, x, y, 5.4, 14.5); fill('rgba(60,26,16,.45)', x + 5.4, y, 2.6, 16); fill('rgba(60,26,16,.4)', x, y + 14.5, 8, 1.5); } },
    [L.sheet]: () => { fill('#c9ccca', 0, 0, 128, 128, 1); for (let x = 0; x < 128; x += 8) { fill('rgba(70,76,80,.35)', x, 0, 1.6, 128, null); fill('rgba(255,255,255,.35)', x + 3, 0, 2, 128, null); } blot(6, 0.06); },
    [L.rail]: () => { m.fillStyle = '#000'; m.fillRect(0, 0, S, S); g.fillStyle = '#26231f'; g.fillRect(0, 0, S, S); fill('#26231f', 0, 1, 128, 7); fill('#26231f', 0, 116, 128, 6); for (let x = 2; x < 128; x += 10.67) fill('#26231f', x, 4, 3.2, 116); },
    [L.stone]: () => { fill('#a99c84', 0, 0, 128, 128, 0.5); for (let y = 0, q = 0; q < 6; y += 21.33, q++) for (let x = -(q % 2) * 21; x < 128; x += 42.67) { const v = R() * 20; fill(`rgb(${200 + v},${190 + v},${170 + v})`, x + 0.6, y + 0.6, 41.4, 20.1); } blot(12, 0.1); grain(2500, 0.12); },
    [L.plant]: () => { plaster(24); fill('#9aa2a5', 10, 40, 60, 88); slats(13, 43, 54, 85, '#8d979b', '#6c767a', 6); win(82, 34, 36, 22, false); },
    [L.glassy]: () => { fill('#6a5a48'); glass(5, 3, 56, 122); glass(67, 3, 56, 122); fill('#6a5a48', 0, 62, 128, 4); },
    [L.dark]: () => { const q = g.createLinearGradient(0, 0, 0, S); q.addColorStop(0, '#15110e'); q.addColorStop(1, '#3a322a'); fill(q); },
    [L.door1]: () => { fill('#4a3322'); for (const x of [4, 67]) for (let y = 6; y < 122; y += 29) { fill('#5d432e', x, y, 57, 25); fill('#432e1e', x + 6, y + 5, 45, 15); } fill('#2c1d12', 62, 0, 4, 128); for (let y = 12; y < 124; y += 14.5) for (const x of [7, 57, 70, 120]) fill('#8d7a58', x, y, 2, 2); },
    [L.french]: () => { fill('#6b5138'); for (const x of [7, 67]) { glass(x, 6, 54, 84); fill('#5a432e', x, 94, 54, 28); fill('#6b5138', x, 34, 54, 4); fill('#6b5138', x, 62, 54, 4); } },
    [L.rose]: () => { fill('#cbbb98'); glass(4, 4, 120, 120); g.save(); g.translate(64 * U, 64 * U); for (let i = 0; i < 12; i++) { g.fillStyle = `hsla(${[210, 20, 350, 45][i % 4]},55%,45%,.55)`; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 56 * U, i * Math.PI / 6, (i + 1) * Math.PI / 6); g.fill(); } for (const [z, f] of [[g, '#d8cbb0'], [m, '#808080']]) { if (z === m) { m.save(); m.translate(64 * U, 64 * U); } z.strokeStyle = f; z.lineWidth = 4 * U; for (let i = 0; i < 12; i++) { z.beginPath(); z.moveTo(0, 0); z.lineTo(Math.cos(i * Math.PI / 6) * 60 * U, Math.sin(i * Math.PI / 6) * 60 * U); z.stroke(); } for (const r of [14, 38, 60]) { z.beginPath(); z.arc(0, 0, r * U, 0, 7); z.stroke(); } if (z === m) m.restore(); } g.restore(); },
    [L.names]: () => { ['AJUNTAMENT', 'MERCAT CENTRAL', 'CASINO ANTIC', 'CORREUS', 'TEATRE PRINCIPAL', 'PLAÇA DE BOUS', 'POLICIA', 'AUTOMÒBILS'].forEach((s, i) => { const y = i * 128 / 8; fill(['#d9cbaa', '#2c4f58', '#efe2c4', '#d9b13c', '#6d2430', '#a33a2b', '#1f4fa3', '#4a535c'][i], 0, y, 128, 128 / 8 + 0.5); g.fillStyle = ['#3a2f20', '#f3ecd8', '#5a4326', '#23303c', '#f3e3b8', '#f6ead0', '#ffffff', '#f2f4f5'][i]; g.font = `700 ${11 * U}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 64 * U, (y + 8.2) * U, 120 * U); }); },
    // (inside the shops: a painted wall, floorboards, and big pale tiles)
    [L.paint]: () => { fill('#f6f5f1', 0, 0, 128, 128, 1); grain(3000, 0.05); },
    [L.planks]: () => { fill('#6b4a30'); for (let y = 0; y < 128; y += 16) { const cut = R() * 128; for (const x of [cut - 128, cut]) { const v = R() * 26; fill(`rgb(${188 + v},${152 + v},${112 + v})`, x + 0.5, y + 0.5, 127, 15); for (let k = 0; k < 7; k++) fill('rgba(90,58,30,.13)', x + R() * 90, y + 1 + R() * 13, 20 + R() * 50, 0.7); } } },
    [L.slab]: () => { fill('#b9b6ae'); for (let y = 0; y < 128; y += 64) for (let x = 0; x < 128; x += 64) { const v = R() * 7; fill(`rgb(${232 + v},${229 + v},${222 + v})`, x + 0.6, y + 0.6, 62.8, 62.8); } grain(5000, 0.06); },
    [L.none]: () => { fill('#000', 0, 0, 128, 128, 0); },
    // (of the villages: rough stone in lime; the front whitewashed over a foot of stone, with its door and window in granite; a frame of chestnut
    // with adobe between, whitewashed; a barn's door; and the brick lattice of the tobacco sheds, with the dark behind it)
    [L.masonry]: () => rubble(0, 128),
    [L.vbare]: () => { plaster(24); rubble(98, 30); },
    [L.vdoor]: () => { plaster(20); rubble(98, 30); granite(30, 20, 68, 108); boards(38, 32, 52, 96, true); fill('#33251a', 38, 78, 52, 2); fill('#a58a52', 84, 86, 3, 7); },
    [L.vwin]: () => { plaster(20); rubble(98, 30); granite(33, 29, 62, 62); fill('#4a3526', 40, 36, 48, 48); for (const x of [43, 66]) glass(x, 39, 19, 42); for (let x = 42; x < 88; x += 7.5) fill('#1f1c19', x, 34, 1.5, 52); fill('#1f1c19', 38, 58, 52, 1.6); },
    [L.vera]: s => {
      plaster(26); const beam = (x, y, w, h) => { const v = R() * 14; fill(`rgb(${92 + v},${66 + v},${45 + v})`, x, y, w, h); for (let k = 0; k < 5; k++) fill('rgba(30,18,8,.25)', w > h ? x + R() * w * 0.6 : x + R() * w, w > h ? y + R() * h : y + R() * h * 0.6, w > h ? w * 0.3 : 0.7, w > h ? 0.7 : h * 0.3, null); };
      beam(0, 0, 128, 7); beam(0, 119, 128, 9); beam(0, 7, 7, 112); beam(63, 7, 6, 18); beam(28, 24, 74, 5); beam(28, 24, 6, 95); beam(96, 24, 6, 95); beam(7, 66, 21, 5); beam(102, 66, 26, 5);
      if (s) { fill('#4a3526', 40, 34, 50, 60); slats(42, 36, 22, 56, '#6b4c33', '#3a281a', 5); slats(66, 36, 22, 56, '#6b4c33', '#3a281a', 5); } else { fill('#4a3526', 40, 34, 50, 60); glass(43, 37, 20, 54); glass(67, 37, 20, 54); fill('#4a3526', 43, 62, 44, 2.5); }
    },
    [L.barn]: () => { rubble(0, 128); granite(14, 14, 100, 114); boards(22, 24, 84, 104, false); fill('#241a12', 63, 24, 2, 104); for (const y of [38, 100]) fill('#2b2622', 24, y, 80, 3); fill('#8d8a84', 60, 78, 8, 5); },
    [L.lattice]: () => { fill('#1c1613'); const h = 128 / 32, w = 128 / 12; for (let q = 0; q < 32; q++) for (let x = -(q % 2) * w * 0.5; x < 128; x += w) { const v = R() * 26, solid = q % 16 > 12; fill(`rgb(${162 + v},${92 + v * 0.7},${62 + v * 0.5})`, x, q * h + 0.3, solid ? w - 0.5 : w * 0.66, h - 0.6); } blot(10, 0.08); },
    [L.gate]: () => { fill('#c9ccca', 0, 0, 128, 128, 1); for (let x = 0; x < 128; x += 8) { fill('rgba(70,76,80,.35)', x, 0, 1.6, 128, null); fill('rgba(255,255,255,.35)', x + 3, 0, 2, 128, null); } fill('#4d5a55', 20, 22, 88, 106); fill('#5f6f68', 22, 24, 41, 104); fill('#5f6f68', 65, 24, 41, 104); for (const y of [50, 88]) fill('#4d5a55', 22, y, 84, 2.5); fill('#24292a', 58, 76, 4, 8); },
    // (of the real fronts of Madrigal: citylook.js realLook)
    [L.bdoor]: s => { plaster(18); fill('#cfc8ba', 38, 32, 52, 96); if (s) slats(42, 36, 44, 92, '#d8cfb8', '#a89f88', 3.5); else { fill('#5a3d28', 42, 36, 44, 92); glass(45, 40, 18, 54); glass(65, 40, 18, 54); fill('#6d4b32', 45, 98, 18, 27); fill('#6d4b32', 65, 98, 18, 27); } shade(42, 36, 44, 14); },
    [L.gwin]: s => { plaster(18); granite(34, 28, 60, 66); if (s) slats(42, 36, 44, 50, '#7a5638', '#50361f', 3.5); else { fill('#5a3d28', 42, 36, 44, 50); glass(45, 39, 18, 44); glass(65, 39, 18, 44); } shade(42, 36, 44, 12); },
    [L.owin]: s => { plaster(18); fill('#b06a45', 35, 29, 58, 64); if (s) slats(42, 36, 44, 50, '#ddd8cb', '#b2ac9c', 3.5); else { fill('#efece4', 42, 36, 44, 50); glass(45, 39, 18, 44); glass(65, 39, 18, 44); } shade(42, 36, 44, 12); },
    [L.attic]: () => { plaster(26); fill('#b9b0a0', 47, 42, 34, 34); fill('#4a3526', 50, 45, 28, 28); glass(53, 48, 22, 22); shade(50, 45, 28, 10); },
    [L.loggia]: () => { plaster(14); fill('#6f675b', 8, 14, 112, 114); shade(8, 14, 112, 60, 0.7); fill('#5a3d28', 22, 40, 40, 88); glass(26, 45, 14, 60); glass(44, 45, 14, 60); fill('#d8cfb8', 76, 46, 32, 40); slats(78, 48, 28, 36, '#d8cfb8', '#a89f88', 3.5); fill('#cbbfa9', 6, 10, 116, 4); },
    ...Object.fromEntries(['#6b4628', '#2f6b48', '#35618c', '#8c2f2b', '#3a3d40'].map((c, i) => [L.pdoor + i, () => {
      plaster(20); fill('#b7ab97', 33, 26, 62, 102); fill(c, 38, 32, 52, 96); if (i === 4) { glass(43, 38, 19, 52); glass(66, 38, 19, 52); for (let x = 42; x < 88; x += 5.5) fill('#24272a', x, 34, 1.2, 92); }
      else { for (const x of [42, 66]) { fill('rgba(0,0,0,.28)', x, 38, 20, 34); fill(c, x + 2, 40, 16, 30); fill('rgba(0,0,0,.28)', x, 80, 20, 40); fill(c, x + 2, 82, 16, 36); } }
      fill('rgba(15,10,6,.7)', 63.2, 32, 1.4, 96); fill('#b9954f', 58, 78, 3, 6); shade(38, 32, 52, 14); }])),
    [L.pwin]: () => { plaster(20); fill('#b7ab97', 35, 30, 58, 60); fill('#4a3526', 40, 36, 48, 48); for (const x of [43, 66]) glass(x, 39, 19, 42); for (let x = 42; x < 88; x += 6.4) fill('#1f1c19', x, 34, 1.4, 52); for (const y of [46, 60, 74]) fill('#1f1c19', 38, y, 52, 1.4); },
    ...Object.fromEntries(['#7a5232', '#5d6468', '#3f6c94'].map((c, i) => [L.pgar + i, () => { plaster(16); fill('#b7ab97', 12, 20, 104, 108); fill(c, 17, 26, 94, 102); for (let x = 17; x < 111; x += i ? 6 : 9.4) fill('rgba(0,0,0,.3)', x, 26, 1.2, 102); fill('rgba(0,0,0,.55)', 63, 26, 1.6, 102); shade(17, 26, 94, 16); }])),
    [L.mdoor]: () => { rubble(0, 128); granite(28, 18, 72, 110); boards(38, 32, 52, 96, true); fill('#33251a', 38, 78, 52, 2); fill('#a58a52', 84, 86, 3, 7); shade(38, 32, 52, 14); },
    [L.mwin]: () => { rubble(0, 128); granite(33, 29, 62, 62); fill('#4a3526', 40, 36, 48, 48); for (const x of [43, 66]) glass(x, 39, 19, 42); for (let x = 42; x < 88; x += 7.5) fill('#1f1c19', x, 34, 1.5, 52); fill('#1f1c19', 38, 58, 52, 1.6); },
    [L.mgar]: () => { rubble(0, 128); fill('#5b4029', 8, 16, 112, 10); boards(16, 26, 96, 102, false); fill('#241a12', 63, 26, 2, 102); shade(16, 26, 96, 16); },
    [L.arch]: () => { plaster(12); const arc = (r, c, w) => { for (const [x, k] of [[g, c], [m, w]]) { x.fillStyle = k; x.beginPath(); x.arc(64 * U, 62 * U, r * U, Math.PI, 0); x.lineTo((64 + r) * U, 128 * U); x.lineTo((64 - r) * U, 128 * U); x.fill(); } }; arc(54, '#c9bda6', '#808080'); arc(48, '#3b332b', '#808080'); fill('#4a3526', 46, 58, 36, 70); glass(50, 62, 13, 40); glass(66, 62, 13, 40); shade(18, 20, 92, 70, 0.75); },
    [L.wrail]: () => { fill('#94663f', 0, 0, 128, 128, 0); const wood = (x, y, w, h) => { fill('#a2714a', x, y, w, h); fill('rgba(255,220,170,.22)', x, y, w * 0.3, h, null); fill('rgba(20,10,4,.35)', x + w * 0.75, y, w * 0.25, h, null); }; for (let x = 4; x < 128; x += 18.28) { wood(x, 8, 6, 112); wood(x - 1.6, 34, 9.2, 26); wood(x - 1, 78, 8, 14); } wood(0, 0, 128, 9); wood(0, 117, 128, 8); },
    [L.blind]: () => localFront(-1), [L.works]: () => { plaster(24); fill('#6b6660', 8, 36, 112, 92); slats(8, 36, 112, 92, '#a7a8a4', '#7d7e7a', 5); fill('#5b564f', 60, 116, 8, 3, null); shade(8, 36, 112, 12, 0.5); },
    [L.awning]: () => { for (let x = 0, i = 0; x < 128; x += 16, i++) fill(i % 2 ? '#e9e4d8' : '#ffffff', x, 0, 16, 128, i % 2 ? 0.5 : 1); },
  };
  for (let i = 0; i < L.N; i++) {
    if (only && !((i >= L.shop && i < L.door) || (i >= MORE && i <= L.tattoo))) continue;
    R = rng(77 + i * 13);
    const pair = (i >= L.old && i < L.party && (i - L.old) % 2 === 1) || i === L.vera + 1 || i === L.bdoor + 1 || i === L.gwin + 1 || i === L.owin + 1;
    if (i >= L.local && i < L.blind) localFront(i - L.local); else if (i >= L.window && i < L.paint) shopFront(i - L.window, false); else if (i === L.tattoo) shopFront(12); else if (i >= L.shop && i < L.door) shopFront(i - L.shop); else if (i >= MORE && i < L.tattoo) shopFront(6 + i - MORE); else D[pair ? i - 1 : i](pair);
    // (row 0 of a layer is its foot)
    const p = g.getImageData(0, 0, S, S).data, q = m.getImageData(0, 0, S, S).data, o0 = i * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = (y * S + x) * 4, o = o0 + ((S - 1 - y) * S + x) * 4; data[o] = p[a]; data[o + 1] = p[a + 1]; data[o + 2] = p[a + 2]; data[o + 3] = q[a]; }
    yield;
  }
  if (only) { stack.needsUpdate = true; return; }
  const t = new THREE.DataArrayTexture(data, S, S, L.N);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  stack = t;
}

// ---------- the material ----------
// aL: [its layer, how many it may be, the house's own number, the shop it is the front of (0: none)]. cOpen: the shops one is by, whose
// real fronts are drawn instead (cityrooms3d.js)
export const OPEN = 6;
export const U = { cOpen: { value: new Float32Array(OPEN).fill(-9) }, cityMap: { value: null }, cLit: { value: 0 }, cShop: { value: 0 } };
function material(side) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aU;\nattribute vec4 aL;\nvarying vec2 vU;\nflat varying vec4 vL;\nuniform float cOpen[' + OPEN + '];').replace('#include <project_vertex>', '#include <project_vertex>\nif (aL.w > 0.5) for (int i = 0; i < ' + OPEN + '; i++) if (abs(cOpen[i] - aL.w) < 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU; vL = aL;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray cityMap; uniform float cLit; uniform float cShop; varying vec2 vU; flat varying vec4 vL;
      float cHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <map_fragment>', `
      vec2 cc = floor(vU); float ch = cHash(cc + vL.z), lay = floor(vL.x + 0.5), many = floor(vL.y + 0.5);
      if (many > 1.5) lay += step(0.68, ch);
      vec4 ct = texture(cityMap, vec3(vU, lay));
      bool rail = abs(lay - ${L.rail}.0) < 0.5 || abs(lay - ${L.wrail}.0) < 0.5;
      if (rail && ct.a < 0.3) discard;
      diffuseColor.rgb = ct.rgb * mix(vec3(1.0), diffuseColor.rgb, rail ? 0.0 : smoothstep(0.6, 0.95, ct.a));
      float pane = rail ? 0.0 : 1.0 - smoothstep(0.08, 0.4, ct.a);
      bool shop = (lay > ${L.shop - 0.5} && lay < ${L.door - 0.5}) || (lay > ${MORE - 0.5} && lay < ${L.paint - 0.5}) || (lay > ${L.local - 0.5} && lay < ${L.works - 0.5});
      if (abs(lay - ${L.none}.0) < 0.5) discard;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float on = shop ? cShop : step(1.0 - cLit, fract(ch * 7.31 + vL.z * 0.137));
      totalEmissiveRadiance += pane * on * mix(vec3(1.0, 0.72, 0.38), vec3(0.95, 0.86, 0.68), fract(ch * 13.7)) * (shop ? 0.7 * ct.rgb + 0.12 : vec3(0.32 + 0.3 * fract(ch * 5.1)));`);
  };
  m.customProgramCacheKey = () => 'city-houses';
  return m;
}
let MAT = null, MAT2 = null;
export const cityMat = () => MAT;

// ---------- the shapes ----------
const col = new THREE.Color();
export class Build {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.l = []; this.i = []; }
  tint(hex, k = 1) { col.set(hex); this.t = [col.r * k, col.g * k, col.b * k]; return this; }
  v(x, y, z, n, u, v, l) { this.p.push(x, y, z); this.n.push(n[0], n[1], n[2]); this.u.push(u, v); this.c.push(...this.t); this.l.push(l[0], l[1], l[2], l[3]); }
  // Four corners as they are seen from outside, against the clock from the lower left one
  quad(a, b, c, d, n, uv, l) {
    const k = this.p.length / 3, [u0, v0, u1, v1] = uv;
    this.v(...a, n, u0, v0, l); this.v(...b, n, u1, v0, l); this.v(...c, n, u1, v1, l); this.v(...d, n, u0, v1, l);
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3);
  }
  // A flat roof over an outline with its holes ([[x, y…]…]), at height T
  flat(rings, T, ox, oz, roof, id = 0, shop = 0) {
    const ring = r => { const o = []; for (let k = 0; k < r.length; k += 2) o.push(new THREE.Vector2(r[k], r[k + 1])); return o; }, out = ring(rings[0]), holes = rings.slice(1).map(ring), all = out.concat(...holes), k0 = this.p.length / 3, z = roof === L.gravel ? 5 : 3;
    let F = []; try { F = THREE.ShapeUtils.triangulateShape(out, holes); } catch { F = []; }
    for (const q of all) this.v(q.x - ox, T, q.y - oz, [0, 1, 0], q.x / z, q.y / z, [roof, 1, id, shop]);
    for (const [r, s, t] of F) { const A = all[r], C = all[s], E = all[t], up = (C.x - A.x) * (E.y - A.y) - (C.y - A.y) * (E.x - A.x) < 0; if (up) this.i.push(k0 + r, k0 + s, k0 + t); else this.i.push(k0 + r, k0 + t, k0 + s); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    F('position', this.p, 3); F('normal', this.n, 3); F('aU', this.u, 2); F('color', this.c, 3); F('aL', this.l, 4); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  // Every triangle turned to where its corners say it looks (for what is made without minding their order)
  wind() {
    const { p, n, i } = this;
    for (let k = 0; k < i.length; k += 3) {
      const [a, b, c] = [i[k] * 3, i[k + 1] * 3, i[k + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      if ((uy * vz - uz * vy) * n[a] + (uz * vx - ux * vz) * n[a + 1] + (ux * vy - uy * vx) * n[a + 2] < 0) { const t = i[k + 1]; i[k + 1] = i[k + 2]; i[k + 2] = t; }
    }
    return this;
  }
}
// The houses of a cell as they are always drawn: fronts, courts, party walls and roofs. x, z from (ox, oz)
function shell(cell, ox, oz) {
  const B = new Build();
  for (const h of cell.houses) {
    if (h.own?.all) continue;
    const K = lookOf(h), Y = h.y, id = K.seed;
    for (const p of h.parts) {
      if (h.own?.parts?.includes(h.parts.indexOf(p))) continue;
      const T = Y + heightOf(p.up);
      const D = h.shops?.some(o => o.home) ? null : doorOf(h, p), pi = h.parts.indexOf(p);   // (a home's door is its own: homes.js)
      p.walls.forEach(([from, kind, ax, ay, bx, by], i) => {
        const l = Math.hypot(bx - ax, by - ay), n = [(by - ay) / l, 0, -(bx - ax) / l], a = [bx - ox, by - oz], b = [ax - ox, ay - oz], nb = Math.max(1, Math.round(l / K.bay)), blank = l < 1.7;
        const wall = (y0, y1, uv, lay) => B.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, uv, lay);
        // (a stretch of it, from s0 to s1 of its length as it is seen from the street, from the left)
        const bit = (s0, s1, y0, y1, uv, lay) => { const P = (s, y) => [a[0] + (b[0] - a[0]) * s, y, a[1] + (b[1] - a[1]) * s]; B.quad(P(s0, y0), P(s1, y0), P(s1, y1), P(s0, y1), n, uv, lay); };
        const dado = (s0, s1, y, no = 0) => { const D = K.real?.dado; if (!D || s1 - s0 < 0.002) return; const P = (s, h) => [a[0] + (b[0] - a[0]) * s + n[0] * 0.014, h, a[1] + (b[1] - a[1]) * s + n[2] * 0.014], k = 2.6; B.tint(D[1]); B.quad(P(s0, y - 0.05), P(s1, y - 0.05), P(s1, y + D[2]), P(s0, y + D[2]), n, [s0 * l / k, 0, s1 * l / k, D[2] / k], [D[0], 1, id, no]); B.tint(K.tint); };   // (a real front's, along its foot)
        B.tint(K.tint);
        if (kind === 2 || (blank && kind !== 3)) {   // (over a lower neighbour: a blind wall)
          const y0 = from ? Y + heightOf(from) - 1.2 : Y - 1.6; B.tint(K.st === 'brick' && !blank ? '#d9cfbf' : K.tint, kind === 2 ? 0.94 : 1);
          wall(y0, T, [0, 0, l / 4, (T - y0) / 4], [kind === 2 ? L.party : L.wall, 1, id, 0]); return;
        }
        if (kind === 3 && K.real) { for (let f = from; f < p.up; f++) for (let q = 0; q < nb; q++) { const [lay, many] = realLayer(K, f, q, nb); bit(q / nb, (q + 1) / nb, Y + heightOf(f) - 0.05, Y + heightOf(f + 1), [q, f, q + 1, f + 1], [lay, many, id, 0]); } return; }
        if (kind === 3) { wall(Y + heightOf(from) - 0.05, T, [0, from, nb, p.up], [K.st === 'plant' ? K.hi ?? L.sheet : K.st === 'glass' ? L.glass : K.st === 'brick' ? L.brick : L.plain, K.st === 'plant' ? 1 : 2, id, 0]); return; }
        // (its foot, down into the slope)
        const foot = (s0, s1, y) => { const y0 = Math.min(y - 1.6, h.base ?? y); B.tint(K.st === 'plant' ? K.tint : '#ffffff', 0.9); bit(s0, s1, y0, y + 0.02, [s0 * l / 2.6, 0, s1 * l / 2.6, (y - y0) / 2.6], [K.st === 'vera' || K.low === L.masonry ? L.masonry : L.stone, 1, id, 0]); B.tint(K.tint); };
        if (kind || K.st === 'plant') foot(0, 1, Y);
        // (a wall with a home's door in it, of those that are otherwise all one: what is beside it, its bays, and what is over)
        const hm = (kind === 1 || K.st === 'plant') && (h.shops || []).find(o => o.home && o.part === pi && o.wall === i);
        if (hm) {
          const s0 = hm.b0 * hm.bay / l, s1 = (hm.b0 + hm.bays) * hm.bay / l, plant = K.st === 'plant', low = plant ? [K.low ?? L.plant, 1, id, 0] : [L.court, 2, id, 0], w = plant ? (K.low ? K.step : 8) : K.bay, side = (a, b) => { const n = (b - a) * l / w; if (n > 0.02) bit(a, b, Y, Y + GROUND, [0, 0, plant && K.low ? n : Math.max(1, Math.round(n)), 1], low); };
          side(0, s0); side(s1, 1);
          for (let e = 0; e < hm.bays; e++) bit((hm.b0 + e) * hm.bay / l, (hm.b0 + e + 1) * hm.bay / l, hm.f, Y + GROUND, hm.layers[e] === L.masonry || hm.layers[e] === L.wall ? [0, 0, 0.8, 0.8] : [0, 0, 1, 1], [hm.layers[e], 1, id, hm.n]);
          foot(s0, s1, hm.f);
          if (p.up > 1) { if (plant) wall(Y + GROUND, T, [0, 1, l / (K.low ? K.step : 4), p.up], [K.hi ?? L.sheet, 1, id, 0]); else wall(Y + GROUND, T, [0, 1, nb, p.up], [L.court, 2, id, 0]); }
          return;
        }
        if (kind === 1) { wall(Y, T, [0, 0, nb, p.up], K.st === 'plant' ? [K.hi ?? L.sheet, 1, id, 0] : [L.court, 2, id, 0]); return; }
        if (K.st === 'plant' && K.low) { wall(Y, T, [0, 0, l / K.step, p.up], [K.low, 1, id, 0]); return; }
        if (K.st === 'plant') { wall(Y, Y + GROUND, [0, 0, Math.max(1, Math.round(l / 8)), 1], [L.plant, 1, id, 0]); if (p.up > 1) wall(Y + GROUND, T, [0, 0, l / 4, p.up - 1], [L.sheet, 1, id, 0]); return; }
        // (bay by bay: the street door, the shops, each with its floor at the street's, and what is shut)
        const door = D && D[0] === i ? D[1] : -1, shops = (h.shops || []).filter(o => o.part === pi && o.wall === i), village = h.rural && !h.own, under = K.shop && !h.own && !village ? L.shut : ihash(id, i, 4) < 0.35 ? L.garage : L.grille;
        const low = K.tint0 ?? K.tint;
        for (let q = 0; q < nb;) {
          B.tint(low); const o = shops.find(o => o.b0 === q);
          if (o) {
            for (let e = 0; e < o.bays; e++) bit((q + e) / nb, (q + e + 1) / nb, o.f, Y + GROUND, o.layer === L.wall ? [0, 0, 0.8, 0.75] : o.layers?.[e] === L.wall || o.layers?.[e] === L.masonry ? [0, 0, 0.8, 0.8] : [0, 0, 1, 1], [o.layers?.[e] ?? o.layer ?? (e === o.at ? frontLayer(o.kind) : windowLayer(o.kind)), 1, id, o.n]);
            if (K.real?.dado) { if (o.home) { dado(q / nb, (q * o.bay + o.hole[0]) / l, o.f, o.n); dado((q * o.bay + o.hole[1]) / l, (q + o.bays) / nb, o.f, o.n); } }
            foot(q / nb, (q + o.bays) / nb, o.f); q += o.bays; continue;
          }
          let e = q + 1; if (q !== door && !village) while (e < nb && e !== door && !shops.some(o => o.b0 === e)) e++;   // (as many alike as there are)
          bit(q / nb, e / nb, Y, Y + GROUND, [0, 0, e - q, 1], [q === door ? (K.st === 'old' || K.st === 'modern' || K.st === 'plain' ? L.door : K.st === 'vera' ? L.vdoor : L.portal) : village ? besideLayer(h, K, i, q) : under, 1, id, 0]);
          if (q !== door) dado(q / nb, e / nb, Y); foot(q / nb, e / nb, Y); q = e;
        }
        if (K.real) {   // (floor by floor, and as many bays alike as there are)
          for (let f = 1; f < p.up; f++) for (let q = 0; q < nb;) { const [lay, many] = realLayer(K, f, q, nb); let e = q + 1; while (e < nb && realLayer(K, f, e, nb)[0] === lay) e++; bit(q / nb, e / nb, Y + heightOf(f), Y + heightOf(f + 1), [q, f, e, f + 1], [lay, many, id, 0]); q = e; }
          return;
        }
        if (p.up > 1) wall(Y + GROUND, T, [0, 1, nb, p.up], [L[K.st], 2, id, 0]);
      });
      // its roof
      const roof = K.roof === L.teja && p.up < K.top - 1 ? L.tile : K.roof;
      B.tint(roof === L.sheet ? '#c9c4b8' : '#ffffff'); B.flat(p.rings, T, ox, oz, roof, id);
    }
  }
  return B.geometry();
}
// What stands out of them, seen from near
function relief(cell, ox, oz) {
  const B = new Build();
  for (const h of cell.houses) {
    if (h.own?.all) continue;
    const K = lookOf(h), Y = h.y, id = K.seed, flat = K.roof !== L.teja && K.roof !== L.sheet;
    if (K.st === 'plant') continue;
    for (const p of h.parts) {
      if (h.own?.parts?.includes(h.parts.indexOf(p))) continue;
      const T = Y + heightOf(p.up);
      for (const [from, kind, ax, ay, bx, by] of p.walls) {
        const l = Math.hypot(bx - ax, by - ay);
        if (l < 0.5) continue;
        // (x along the wall from its left as it is seen, y up, z out of it)
        const ux = (ax - bx) / l, uz = (ay - by) / l, n = [(by - ay) / l, 0, -(bx - ax) / l], at = (x, y, z) => [bx - ox + ux * x + n[0] * z, y, by - oz + uz * x + n[2] * z], left = [-ux, 0, -uz], right = [ux, 0, uz];
        const box = (x0, x1, y0, y1, z0, z1, lay, top = true) => { const s = [lay, 1, id, 0], w = (x1 - x0) / 3, t = (y1 - y0) / 3, d = (z1 - z0) / 3; B.quad(at(x0, y0, z1), at(x1, y0, z1), at(x1, y1, z1), at(x0, y1, z1), n, [0, 0, w, t], s); B.quad(at(x0, y0, z0), at(x0, y0, z1), at(x0, y1, z1), at(x0, y1, z0), left, [0, 0, d, t], s); B.quad(at(x1, y0, z1), at(x1, y0, z0), at(x1, y1, z0), at(x1, y1, z1), right, [0, 0, d, t], s); if (top) B.quad(at(x0, y1, z1), at(x1, y1, z1), at(x1, y1, z0), at(x0, y1, z0), [0, 1, 0], [0, 0, w, d], s); B.quad(at(x0, y0, z0), at(x1, y0, z0), at(x1, y0, z1), at(x0, y0, z1), [0, -1, 0], [0, 0, w, d], s); };
        if (flat && (kind === 0 || kind === 1)) { B.tint(K.st === 'brick' ? '#cdb9a2' : K.tint); B.quad(at(0, T, 0), at(l, T, 0), at(l, T + 0.95, 0), at(0, T + 0.95, 0), n, [0, 0, l / 4, 0.24], [L.wall, 1, id, 0]); B.quad(at(l, T, -0.14), at(0, T, -0.14), at(0, T + 0.95, -0.14), at(l, T + 0.95, -0.14), [-n[0], 0, -n[2]], [0, 0, l / 4, 0.24], [L.wall, 1, id, 0]); B.quad(at(0, T + 0.95, 0.03), at(l, T + 0.95, 0.03), at(l, T + 0.95, -0.17), at(0, T + 0.95, -0.17), [0, 1, 0], [0, 0, l / 3, 0.1], [L.stone, 1, id, 0]); }
        if (kind !== 0 || from || l < 1.7) continue;
        B.tint(K.st === 'modern' ? '#f7f0df' : K.st === 'brick' ? '#d8cbb8' : '#e2dac9');
        const nb = Math.max(1, Math.round(l / K.bay)), s = l / nb, rail = (x0, x1, y, z0, z1) => { const q = [L.rail, 1, id, 0]; B.quad(at(x0, y, z1), at(x1, y, z1), at(x1, y + 1, z1), at(x0, y + 1, z1), n, [0, 0, (x1 - x0) / 1.2, 1], q); B.quad(at(x0, y, z0), at(x0, y, z1), at(x0, y + 1, z1), at(x0, y + 1, z0), left, [0, 0, (z1 - z0) / 1.2, 1], q); B.quad(at(x1, y, z1), at(x1, y, z0), at(x1, y + 1, z0), at(x1, y + 1, z1), right, [0, 0, (z1 - z0) / 1.2, 1], q); };
        const over = K.real && p.up < K.top && 'lwi'.includes(K.real.floors[p.up - 1] || '-');   // (a lower part one walks out onto from the floor over it: a terrace with its railing, on an arcade or a shop)
        if (over) { B.tint('#d3cab8'); box(-0.04, l + 0.04, T - 0.14, T + 0.05, 0, 0.3, L.wall); rail(0.02, l - 0.02, T + 0.04, 0.02, 0.2); }
        else if (K.real) { const z = K.real.floors[p.up - 2] === 'w' ? 1.08 : 0.62; B.tint('#5f432c'); box(-0.04, l + 0.04, T - 0.16, T - 0.02, 0, z, L.wall); B.tint('#ffffff'); box(-0.06, l + 0.06, T - 0.02, T + 0.1, 0, z + 0.08, L.teja); }
        else if (K.st !== 'glass') box(-0.04, l + 0.04, T - 0.28, T, 0, K.roof === L.teja ? 0.5 : 0.26, L.wall);   // (the eaves)
        // (the shops' awnings, from the foot of their sign)
        for (const o of h.shops || []) if (o.part === h.parts.indexOf(p) && p.walls[o.wall][2] === ax && p.walls[o.wall][3] === ay && isShop(o.kind) && !isCivic(o.kind) && !o.gate && ihash(id, o.n, 21) < 0.3) { const x0 = o.b0 * s + 0.12, x1 = (o.b0 + o.bays) * s - 0.12, y = o.f + (Y + GROUND - o.f) * 0.74, r = (x1 - x0) / 2; B.tint(AWN[Math.floor(ihash(id, o.n, 22) * AWN.length)]); B.quad(at(x0, y - 0.45, 1.15), at(x1, y - 0.45, 1.15), at(x1, y, 0.03), at(x0, y, 0.03), [n[0] * 0.4, 0.9, n[2] * 0.4], [0, 0, r, 1], [L.awning, 1, id, 0]); B.quad(at(x0, y - 0.64, 1.15), at(x1, y - 0.64, 1.15), at(x1, y - 0.45, 1.15), at(x0, y - 0.45, 1.15), n, [0, 0, r, 0.2], [L.awning, 1, id, 0]); }
        for (let f = 1; f < p.up && !K.bare; f++) {
          const y = Y + GROUND + (f - 1) * FLOOR;
          if (K.real) {   // (as it is noted down that it has: citylook.js)
            const k = K.real.floors[f - 1] || '-', e = Math.min(0.3, l * 0.05);
            if (k === 'i') { for (let b = 0; b < nb; b++) if (realBay(K, f, b, nb) === 'i') { const c = (b + 0.5) * s; B.tint('#cfc6b4'); box(c - 0.85, c + 0.85, y - 0.04, y + 0.08, 0, 0.5, L.wall); rail(c - 0.82, c + 0.82, y + 0.06, 0.02, 0.47); } }
            else if (k === 'l') { B.tint('#d3cab8'); box(e, l - e, y - 0.1, y + 0.05, 0, 0.9, L.wall); rail(e + 0.03, l - e - 0.03, y + 0.03, 0.02, 0.86); }
            else if (k === 't') { for (let b = 0; b < nb; b++) rail(b * s + 0.18, (b + 1) * s - 0.18, y + 0.04, 0.02, 0.05); }
            else if (k === 'w') {
              const q = [L.wrail, 1, id, 0], z = 0.92, y0 = y + 0.08, post = Math.max(1, Math.round((l - 2 * e) / 2.4)), side = (x, n0) => (n0 === left ? B.quad(at(x, y0, 0.02), at(x, y0, z), at(x, y0 + 0.95, z), at(x, y0 + 0.95, 0.02), n0, [0, 0, z / 1.1, 1], q) : B.quad(at(x, y0, z), at(x, y0, 0.02), at(x, y0 + 0.95, 0.02), at(x, y0 + 0.95, z), n0, [0, 0, z / 1.1, 1], q));
              B.tint('#6a4a31'); box(e, l - e, y0 - 0.1, y0, 0, z + 0.04, L.wall);
              for (let x = e; x < l - e; x += 0.8) box(x, x + 0.12, y0 - 0.26, y0 - 0.1, 0, z + 0.12, L.wall, false);
              B.quad(at(e, y0, z), at(l - e, y0, z), at(l - e, y0 + 0.95, z), at(e, y0 + 0.95, z), n, [0, 0, (l - 2 * e) / 1.1, 1], q); side(e, left); side(l - e, right);
              B.tint('#6a4a31'); box(e, l - e, y0 + 0.93, y0 + 1, z - 0.04, z + 0.05, L.wall);
              for (let i = 0; i <= post; i++) { const x = e + (l - 2 * e - 0.13) * i / post; box(x, x + 0.13, y0, y + FLOOR - 0.12, z - 0.07, z + 0.06, L.wall, false); }
            }
            continue;
          }
          if (K.st === 'old' || K.st === 'modern') for (let b = 0; b < nb; b++) { const c = (b + 0.5) * s; B.tint('#d9d0bd'); box(c - 0.95, c + 0.95, y - 0.02, y + 0.12, 0, 0.55, L.wall); rail(c - 0.92, c + 0.92, y + 0.1, 0.02, 0.52); }
          else if (K.st === 'long') { const e = Math.min(0.4, l * 0.1); B.tint('#ded6c6'); box(e, l - e, y - 0.12, y + 0.06, 0, 1.15, L.wall); if (id % 3) { B.tint(K.tint); box(e, l - e, y + 0.06, y + 0.95, 1.05, 1.15, id % 3 === 1 ? L.wall : L.stone); } else rail(e, l - e, y + 0.02, 0.02, 1.12); }
          else if (K.st === 'today') { for (let b = f % 2; b < nb; b += 2) { B.tint('#e6e4de'); box(b * s + 0.15, (b + 1) * s - 0.15, y - 0.1, y + 0.08, 0, 1.2, L.wall); rail(b * s + 0.17, (b + 1) * s - 0.17, y + 0.06, 0.02, 1.17); } }
          else if (K.st === 'vera') {   // (a balcony of wood along some of them, on its brackets)
            if ((id + f) % 3 && l > 3) { const e = Math.min(0.5, l * 0.08), y0 = y + 0.12; B.tint('#7a5a3e'); box(e, l - e, y0 - 0.1, y0, 0, 0.95, L.wall); for (let x = e + 0.05; x < l - e; x += 1.2) { box(x, x + 0.09, y0 - 0.24, y0 - 0.1, 0, 0.9, L.wall, false); } box(e, l - e, y0 + 0.86, y0 + 0.94, 0.86, 0.94, L.wall); for (let x = e; x < l - e; x += 0.34) box(x, x + 0.045, y0, y0 + 0.86, 0.88, 0.925, L.wall, false); for (const x of [e, l - e - 0.1]) { box(x, x + 0.1, y0, y0 + 2.4, 0.85, 0.95, L.wall, false); } }
          } else for (let b = 0; b < nb; b++) if (!h.rural && ihash(id + f, b, 31) < 0.13) { B.tint('#e4e4e0'); box((b + 1) * s - 0.75, (b + 1) * s - 0.05, y + 0.35, y + 0.9, 0.02, 0.32, L.wall); }   // (the air conditioning)
        }
      }
    }
  }
  return B.geometry();
}

export class CityView {
  constructor(view) {
    this.view = view; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; view.scene.add(this.group);
    this.rooms = new RoomsView(view, this.group);   // (the shops one is by, inside: cityrooms3d.js)
    this.cells = new Map(); this.stats = { cells: 0, tris: 0, ms: 0 };
  }
  update(game, scene) {
    const city = game.city, on = !!city?.ready && scene === game.world, t = this.view.cam.target;
    const reach = FAR * Math.max(0.6, GFX.viewK), x = t.x - CITY.x, y = t.z - CITY.y;
    this.group.visible = on;
    if (!on) { if (this.cells.size && !city?.near(game.player, 600)) this.clear(); return; }
    if (!city.near(game.player, reach + 60)) { if (this.cells.size) this.clear(); return; }
    // (the pictures, a layer a frame, or all at once on arriving in the middle of it)
    const t0 = performance.now(), snap = t0 - (this.view.snapT ?? -1e9) < 2500;
    if (!stack) { if (!this.job) { spanish = isAway(t.x, t.z); this.job = paintStack(); } do if (this.job.next().done) break; while (snap || performance.now() - t0 < BUDGET); if (!stack) return; U.cityMap.value = stack; MAT = material(THREE.FrontSide); MAT2 = material(THREE.DoubleSide); this.view.renderer.initTexture?.(stack); }
    // (the shops' signs, in the language of the place)
    if (stack && isAway(t.x, t.z) !== spanish) { spanish = !spanish; this.job = paintStack(true); }
    if (stack && this.job && this.job.next().done) this.job = null;
    const night = this.view.night || 0, hour = ((game.days?.hour ?? 12) + 24) % 24, late = hour > 23 || hour < 6.5;
    U.cLit.value = night * (late ? 0.06 : 0.42); U.cShop.value = night * (hour > 21.5 || hour < 7 ? 0.12 : 1);
    const want = [], R = Math.ceil(reach / SIDE) + 1, ci = Math.floor(x / SIDE), cj = Math.floor(y / SIDE);
    for (let j = cj - R; j <= cj + R; j++) for (let i = ci - R; i <= ci + R; i++) {
      const k = cellKey(i, j), c = city.cells.get(k);
      if (!c) continue;
      const d = Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.y0 - y, 0, y - c.y1));
      if (d < reach + (this.cells.has(k) ? 30 : 0)) want.push([d, k, c]);
    }
    want.sort((a, b) => a[0] - b[0]);
    const keep = new Set();
    let made = 0;
    this.monumentsNear(city, x, y, snap);
    for (const [d, k, c] of want) {
      keep.add(k);
      let o = this.cells.get(k);
      const near = d < NEAR + (o?.near ? 14 : 0), room = !made || performance.now() - t0 < (snap ? 40 : BUDGET);
      if (!o && room) { this.cells.set(k, (o = { shell: this.mesh(shell, c, k, MAT), near: null })); made++; }
      if (o && near && !o.near && (performance.now() - t0 < (snap ? 40 : BUDGET) || !made)) { o.near = this.mesh(relief, c, k, MAT2); made++; }
      if (o?.near) o.near.visible = near;
    }
    for (const [k, o] of this.cells) if (!keep.has(k)) { this.drop(o); this.cells.delete(k); }
    if (this.rooms.update(game, city.rooms, MAT, U.cOpen.value)) this.view.shadows?.stale?.(false);
    if (made) { this.view.shadows?.stale?.(false); this.stats.ms = performance.now() - t0; }
    this.stats.cells = this.cells.size;
  }
  // (the monuments: seen from further, one mesh each)
  monumentsNear(city, x, y) {
    const M = this.monuments ||= monuments(city.monuments), far = Math.min(400, FAR * 2.2 * Math.max(0.6, GFX.viewK));
    for (const m of M) {
      const d = Math.hypot(m.x - x, m.y - y) - m.r;
      if (d > (m.far || far)) { if (m.mesh) m.mesh.visible = false; continue; }
      if (!m.mesh) { const B = new Build(), ox = Math.round(m.x), oz = Math.round(m.y); m.make(B, L, ox, oz); B.wind(); m.mesh = new THREE.Mesh(B.geometry(), m.far ? MAT : MAT2); m.mesh.position.set(CITY.x + ox, 0, CITY.y + oz); m.mesh.updateMatrix(); m.mesh.matrixAutoUpdate = false; m.mesh.castShadow = m.mesh.receiveShadow = true; this.group.add(m.mesh); m.mesh.updateMatrixWorld(true); this.view.shadows?.stale?.(false); return; }
      m.mesh.visible = true;
    }
  }
  mesh(make, c, k, mat) {
    const ox = c.ox, oz = c.oy, m = new THREE.Mesh(make(c, ox, oz), mat);
    m.position.set(CITY.x + ox, 0, CITY.y + oz); m.updateMatrix(); m.matrixAutoUpdate = false; m.castShadow = make === shell; m.receiveShadow = true;
    this.group.add(m); m.updateMatrixWorld(true);
    return m;
  }
  drop(o) { for (const m of [o.shell, o.near]) if (m) { this.group.remove(m); m.geometry.dispose(); } }
  clear() { this.rooms.clear(); for (const o of this.cells.values()) this.drop(o); this.cells.clear(); for (const m of this.monuments || []) if (m.mesh) { this.group.remove(m.mesh); m.mesh.geometry.dispose(); m.mesh = null; } }
}
