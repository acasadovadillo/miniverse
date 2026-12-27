// The houses of the city (src/city.js) as they are seen: the square of 64 m by 64 of each one mesh, all with one material. A front is one
// flat piece as wide and as high as it is, however many windows it has: its picture (one bay of one floor, a layer of a stack of
// pictures drawn here once) goes over and over it, and the shader picks for each window whether its blind is down and whether there is
// a light behind it at night. So a street costs next to nothing. Within NEAR m, what stands out of the fronts besides: balconies with
// their railings, cornices, awnings, the walls round the terraces.
// Each house looks as those of its year and its use do in the city: the old plastered ones with iron balconies, the modernist ones, the
// blocks of the sixties and seventies with long balconies, brick, and the glass of today. Metres, y up.
import * as THREE from 'three';
import { rng, ihash } from '../util.js';
import { GFX } from '../settings.js';
import { CITY } from '../world/city.js';
import { monuments } from './monuments3d.js';
import { SIDE, CELLS, EDGE, GROUND, FLOOR, heightOf } from '../city.js';

const S = 256, NEAR = 58, FAR = 175, BUDGET = 3;   // px of a picture; m from which one sees what stands out, and the houses at all (by the view distance); ms a frame
const L = { wall: 0, old: 1, modern: 3, plain: 5, brick: 7, long: 9, today: 11, glass: 13, court: 15, party: 17, shop: 18, door: 24, garage: 25, grille: 26, portal: 27, shut: 28, tile: 29, gravel: 30, teja: 31, sheet: 32, rail: 33, stone: 34, plant: 35, awning: 36, glassy: 37, dark: 38, door1: 39, french: 40, rose: 41, names: 42, none: 43, N: 50 };
// (the shops: the first six where they were, the rest at the end)
const MORE = 44;
const SIGNS = [['Moda Enmig', '#6d2430'], ['Forn de Pa', '#7a4a22'], ['Llibreria', '#23464f'], ['Farmàcia', '#1f6b45'], ['Celler', '#33333b'], ['Fruites', '#4b6a2c'], ['Sabateria', '#54402a'], ['Òptica', '#1f4d66'], ['Rellotgeria', '#3a3a3a'], ['Ferreteria', '#7a3b1d'], ['Cafeteria', '#5a3a28'], ['Floristeria', '#5c3d63']];

// ---------- the pictures ----------
// The colour of each layer, and in its alpha what it is: 1 a wall (it takes the colour of its house), ½ anything else, 0 glass
let stack = null;
function* paintStack() {
  const c = document.createElement('canvas'), k = document.createElement('canvas'); c.width = c.height = k.width = k.height = S;
  const g = c.getContext('2d', { willReadFrequently: true }), m = k.getContext('2d', { willReadFrequently: true }), data = new Uint8Array(S * S * 4 * L.N);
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
  const rails = (y, h, x = 6, w = 116) => { fill('#26231f', x, y, w, 2.4); fill('#26231f', x, y + h - 3, w, 2); for (let i = x; i < x + w; i += 6) fill('#26231f', i, y, 1.5, h - 1); };
  const shopFront = i => {
    fill('#8d867a', 0, 0, 128, 128, 1); fill(SIGNS[i][1], 5, 14, 118, 18); g.fillStyle = '#f5ead0'; g.font = `600 ${13 * U}px ${i % 3 === 1 ? 'Helvetica, Arial, sans-serif' : 'Georgia, serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(SIGNS[i][0], 64 * U, 23.5 * U);
    const q = g.createLinearGradient(0, 36 * U, 0, 116 * U); q.addColorStop(0, '#d9c08e'); q.addColorStop(0.4, '#8a7454'); q.addColorStop(1, '#3a322a'); fill(q, 8, 36, 76, 80, 0);
    if (i === 11) { for (let y = 70; y < 116; y += 15) for (let x = 12; x < 80; x += 6) { fill('#3f6b35', x, y, 4, 9, null); fill(`hsl(${R() * 70 + 300},70%,65%)`, x, y - 4, 4, 5, null); } }
    else if (i === 10) { for (const x of [16, 48]) { fill('#6b4a30', x, 86, 24, 3, null); fill('#3a2a1e', x + 11, 89, 2, 24, null); fill('#e9e4d8', x + 8, 81, 6, 5, null); } fill('#f0d9a0', 40, 40, 8, 10, null); }
    else if (i === 0) for (let n = 0; n < 3; n++) { const x = 20 + n * 24; fill('#d8b898', x - 3, 50, 6, 7, null); fill(['#7f2f3b', '#e6ded0', '#2f4660'][n], x - 8, 58, 16, 26, null); fill('#2f2a26', x - 6, 84, 12, 28, null); }
    else for (let y = 56; y < 114; y += 18) { fill('#5a4330', 10, y, 72, 2.4, null); for (let x = 12; x < 78;) { const w = i === 1 ? 9 : i === 2 ? 3 : i === 5 ? 7 : 5, h = i === 1 ? 6 : i === 2 ? 11 : i === 5 ? 6 : 10; fill(i === 1 ? '#c58a45' : i === 5 ? ['#d98a2b', '#b8372e', '#7da23c', '#e0b73f'][(R() * 4) | 0] : `hsl(${R() * 360},${i === 2 ? 38 : i === 3 ? 12 : 20}%,${i === 3 ? 80 : 45}%)`, x, y - h, w, h, null); x += w + 2; } }
    g.fillStyle = 'rgba(210,228,238,.15)'; g.beginPath(); g.moveTo(14 * U, 36 * U); g.lineTo(44 * U, 36 * U); g.lineTo(18 * U, 116 * U); g.lineTo(8 * U, 116 * U); g.lineTo(8 * U, 66 * U); g.fill();
    fill('#3a332c', 8, 116, 76, 12); fill('#4d4136', 84, 34, 4, 94); fill('#6a4c34', 88, 36, 34, 92); glass(92, 40, 26, 62); fill('#d2b266', 91, 80, 2, 12);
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
    [L.names]: () => { ['AJUNTAMENT', 'MERCAT CENTRAL', 'CASINO ANTIC', 'CORREUS', 'TEATRE PRINCIPAL', 'PLAÇA DE BOUS'].forEach((s, i) => { const y = i * 128 / 6; fill(['#d9cbaa', '#2c4f58', '#efe2c4', '#d9b13c', '#6d2430', '#a33a2b'][i], 0, y, 128, 128 / 6 + 0.5); g.fillStyle = ['#3a2f20', '#f3ecd8', '#5a4326', '#23303c', '#f3e3b8', '#f6ead0'][i]; g.font = `700 ${11.5 * U}px Georgia, serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 64 * U, (y + 11) * U, 120 * U); }); },
    [L.none]: () => { fill('#000', 0, 0, 128, 128, 0); },
    [L.awning]: () => { for (let x = 0, i = 0; x < 128; x += 16, i++) fill(i % 2 ? '#e9e4d8' : '#ffffff', x, 0, 16, 128, i % 2 ? 0.5 : 1); },
  };
  for (let i = 0; i < L.N; i++) {
    R = rng(77 + i * 13);
    const pair = i >= L.old && i < L.party && (i - L.old) % 2 === 1;
    if (i >= L.shop && i < L.door) shopFront(i - L.shop); else if (i >= MORE) shopFront(6 + i - MORE); else D[pair ? i - 1 : i](pair);
    // (row 0 of a layer is its foot)
    const p = g.getImageData(0, 0, S, S).data, q = m.getImageData(0, 0, S, S).data, o0 = i * S * S * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = (y * S + x) * 4, o = o0 + ((S - 1 - y) * S + x) * 4; data[o] = p[a]; data[o + 1] = p[a + 1]; data[o + 2] = p[a + 2]; data[o + 3] = q[a]; }
    yield;
  }
  const t = new THREE.DataArrayTexture(data, S, S, L.N);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  stack = t;
}

// ---------- the material ----------
// aL: [its layer, how many it may be, the house's own number, the bay with the street door (+ ½: of today; -1 none)]
const U = { cityMap: { value: null }, cLit: { value: 0 }, cShop: { value: 0 } };
function material(side) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aU;\nattribute vec4 aL;\nvarying vec2 vU;\nflat varying vec4 vL;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = aU; vL = aL;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray cityMap; uniform float cLit; uniform float cShop; varying vec2 vU; flat varying vec4 vL;
      float cHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`)
      .replace('#include <map_fragment>', `
      vec2 cc = floor(vU); float ch = cHash(cc + vL.z), lay = floor(vL.x + 0.5), many = floor(vL.y + 0.5);
      if (many > 2.5) { lay += floor(cHash(vec2(cc.x * 7.3 + 3.1, vL.z + 0.5)) * many); if (lay > ${L.door - 0.5}) lay = lay < ${L.shop + 11.5} ? lay + ${MORE - L.shop - 6}.0 : ${L.shut}.0; } else if (many > 1.5) lay += step(0.68, ch);
      if (vL.w >= 0.0 && abs(cc.x - floor(vL.w)) < 0.5) lay = fract(vL.w) > 0.25 ? ${L.portal}.0 : ${L.door}.0;
      vec4 ct = texture(cityMap, vec3(vU, lay));
      bool rail = abs(lay - ${L.rail}.0) < 0.5;
      if (rail && ct.a < 0.3) discard;
      diffuseColor.rgb = ct.rgb * mix(vec3(1.0), diffuseColor.rgb, rail ? 0.0 : smoothstep(0.6, 0.95, ct.a));
      float pane = rail ? 0.0 : 1.0 - smoothstep(0.08, 0.4, ct.a);
      bool shop = (lay > ${L.shop - 0.5} && lay < ${L.door - 0.5}) || lay > ${MORE - 0.5};
      if (abs(lay - ${L.none}.0) < 0.5) discard;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float on = shop ? cShop : step(1.0 - cLit, fract(ch * 7.31 + vL.z * 0.137));
      totalEmissiveRadiance += pane * on * mix(vec3(1.0, 0.72, 0.38), vec3(0.95, 0.86, 0.68), fract(ch * 13.7)) * (shop ? 0.7 * ct.rgb + 0.12 : vec3(0.32 + 0.3 * fract(ch * 5.1)));`);
  };
  m.customProgramCacheKey = () => 'city-houses';
  return m;
}
let MAT = null, MAT2 = null;

// ---------- the shapes ----------
const col = new THREE.Color();
class Build {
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
  flat(rings, T, ox, oz, roof, id = 0) {
    const ring = r => { const o = []; for (let k = 0; k < r.length; k += 2) o.push(new THREE.Vector2(r[k], r[k + 1])); return o; }, out = ring(rings[0]), holes = rings.slice(1).map(ring), all = out.concat(...holes), k0 = this.p.length / 3, z = roof === L.gravel ? 5 : 3;
    let F = []; try { F = THREE.ShapeUtils.triangulateShape(out, holes); } catch { F = []; }
    for (const q of all) this.v(q.x - ox, T, q.y - oz, [0, 1, 0], q.x / z, q.y / z, [roof, 1, id, -1]);
    for (const [r, s, t] of F) { const A = all[r], C = all[s], E = all[t], up = (C.x - A.x) * (E.y - A.y) - (C.y - A.y) * (E.x - A.x) < 0; if (up) this.i.push(k0 + r, k0 + s, k0 + t); else this.i.push(k0 + r, k0 + t, k0 + s); }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    F('position', this.p, 3); F('normal', this.n, 3); F('aU', this.u, 2); F('color', this.c, 3); F('aL', this.l, 4); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}
const PAINT = {
  old: ['#efdfbf', '#e8c79c', '#dfb48c', '#f0ead9', '#d9c6a4', '#e2b59b', '#e9e2d0'], modern: ['#e9d3a6', '#c9d2c0', '#e6bfae', '#b9c7cf', '#f1e6cf'], plain: ['#f1ede3', '#e7dcc6', '#dcd3c4', '#efd9b9', '#e4d2b4'],
  long: ['#e9e4d8', '#d8cfbf', '#cfc4b2', '#e4dac8', '#d9c3a8'], brick: ['#ffffff'], today: ['#f2f1ed', '#dcdad4', '#c9c3b8', '#e9e2d6'], glass: ['#ffffff'], plant: ['#dcd9cf', '#cfd3d2', '#d8cdb8'],
};
const BAY = { old: 3, modern: 3, plain: 3.2, long: 4.2, brick: 3.4, today: 3.8, glass: 3.4, plant: 6 }, AWN = ['#8f2f36', '#2f5b45', '#2e4c6b', '#c79a43', '#d9d2c2'], plainL = [L.wall, 1, 0, -1];
// How a house looks, by its year, its use and its height: { st (its style), tint, bay, seed, shop (shops below), roof }
export function lookOf(h) {
  if (h.look) return h.look;
  const s = h.seed, r = ihash(s, 1, 9), top = h.parts.reduce((m, p) => Math.max(m, p.up), 0), y = h.year;
  const st = h.use === 1 || h.use === 2 ? 'plant' : h.use >= 4 && y > 1985 ? 'glass' : y < 1900 ? 'old' : y < 1942 ? (top > 2 && r < 0.45 ? 'modern' : 'old') : y < 1960 ? 'plain' : y < 1984 ? (top < 3 ? 'plain' : r < 0.42 ? 'long' : r < 0.72 ? 'brick' : 'plain') : y < 2002 ? (r < 0.5 ? 'brick' : r < 0.75 ? 'long' : 'today') : 'today';
  const P = PAINT[st], centre = 1;
  if (h.own?.look) { const o = h.own.look; return (h.look = { top, bay: BAY[o.st], seed: s % 977, roof: o.st === 'glass' ? L.gravel : L.teja, ...o }); }
  return (h.look = { st, top, tint: P[Math.floor(ihash(s, 2, 9) * P.length)], bay: BAY[st], seed: s % 977, shop: st !== 'plant' && centre && (h.use === 3 || (top > 2 && ihash(s, 3, 9) < 0.72)), roof: st === 'plant' ? L.sheet : (st === 'old' || (st === 'plain' && top < 3)) && top < 5 ? L.teja : ihash(s, 4, 9) < 0.55 ? L.tile : L.gravel });
}
const wallL = K => (K.st === 'brick' ? L.brick : K.st === 'glass' ? L.wall : L.wall);

// The houses of a cell as they are always drawn: fronts, courts, party walls and roofs. x, z from (ox, oz)
function shell(cell, ox, oz) {
  const B = new Build();
  for (const h of cell.houses) {
    if (h.own?.all) continue;
    const K = lookOf(h), Y = h.y, id = K.seed;
    for (const p of h.parts) {
      if (h.own?.parts?.includes(h.parts.indexOf(p))) continue;
      const T = Y + heightOf(p.up);
      let front = -1, best = 0;
      p.walls.forEach((w, i) => { if (w[0] === 0 && w[1] === 0) { const l = Math.hypot(w[4] - w[2], w[5] - w[3]); if (l > best) { best = l; front = i; } } });
      p.walls.forEach(([from, kind, ax, ay, bx, by], i) => {
        const l = Math.hypot(bx - ax, by - ay), n = [(by - ay) / l, 0, -(bx - ax) / l], a = [bx - ox, by - oz], b = [ax - ox, ay - oz], nb = Math.max(1, Math.round(l / K.bay)), blank = l < 1.7;
        const wall = (y0, y1, uv, lay) => B.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]], n, uv, lay);
        B.tint(K.tint);
        if (kind === 2 || (blank && kind !== 3)) {   // (over a lower neighbour: a blind wall)
          const y0 = from ? Y + heightOf(from) - 1.2 : Y - 1.6; B.tint(K.st === 'brick' && !blank ? '#d9cfbf' : K.tint, kind === 2 ? 0.94 : 1);
          wall(y0, T, [0, 0, l / 4, (T - y0) / 4], [kind === 2 ? L.party : L.wall, 1, id, -1]); return;
        }
        if (kind === 3) { wall(Y + heightOf(from) - 0.05, T, [0, from, nb, p.up], [K.st === 'plant' ? L.sheet : K.st === 'glass' ? L.glass : K.st === 'brick' ? L.brick : L.plain, K.st === 'plant' ? 1 : 2, id, -1]); return; }
        // (its foot, down into the slope)
        B.tint(K.st === 'plant' ? K.tint : '#ffffff', 0.9); wall(Y - 1.6, Y + 0.02, [0, 0, l / 2.6, 0.62], [L.stone, 1, id, -1]); B.tint(K.tint);
        if (kind === 1) { wall(Y, T, [0, 0, nb, p.up], K.st === 'plant' ? [L.sheet, 1, id, -1] : [L.court, 2, id, -1]); return; }
        if (K.st === 'plant') { wall(Y, Y + GROUND, [0, 0, Math.max(1, Math.round(l / 8)), 1], [L.plant, 1, id, -1]); if (p.up > 1) wall(Y + GROUND, T, [0, 0, l / 4, p.up - 1], [L.sheet, 1, id, -1]); return; }
        const door = i === front ? Math.floor(ihash(id, i, 3) * nb) + (K.st === 'old' || K.st === 'modern' || K.st === 'plain' ? 0 : 0.5) : -1;
        wall(Y, Y + GROUND, [0, 0, nb, 1], K.shop ? [L.shop, 14, (id * 13 + i * 37) % 991, door] : [ihash(id, i, 4) < 0.35 ? L.garage : L.grille, 1, id, door]);
        if (p.up > 1) wall(Y + GROUND, T, [0, 1, nb, p.up], [L[K.st], 2, id, -1]);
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
        const box = (x0, x1, y0, y1, z0, z1, lay, top = true) => { const s = [lay, 1, id, -1], w = (x1 - x0) / 3, t = (y1 - y0) / 3, d = (z1 - z0) / 3; B.quad(at(x0, y0, z1), at(x1, y0, z1), at(x1, y1, z1), at(x0, y1, z1), n, [0, 0, w, t], s); B.quad(at(x0, y0, z0), at(x0, y0, z1), at(x0, y1, z1), at(x0, y1, z0), left, [0, 0, d, t], s); B.quad(at(x1, y0, z1), at(x1, y0, z0), at(x1, y1, z0), at(x1, y1, z1), right, [0, 0, d, t], s); if (top) B.quad(at(x0, y1, z1), at(x1, y1, z1), at(x1, y1, z0), at(x0, y1, z0), [0, 1, 0], [0, 0, w, d], s); B.quad(at(x0, y0, z0), at(x1, y0, z0), at(x1, y0, z1), at(x0, y0, z1), [0, -1, 0], [0, 0, w, d], s); };
        if (flat && (kind === 0 || kind === 1)) { B.tint(K.st === 'brick' ? '#cdb9a2' : K.tint); B.quad(at(0, T, 0), at(l, T, 0), at(l, T + 0.95, 0), at(0, T + 0.95, 0), n, [0, 0, l / 4, 0.24], [L.wall, 1, id, -1]); B.quad(at(l, T, -0.14), at(0, T, -0.14), at(0, T + 0.95, -0.14), at(l, T + 0.95, -0.14), [-n[0], 0, -n[2]], [0, 0, l / 4, 0.24], [L.wall, 1, id, -1]); B.quad(at(0, T + 0.95, 0.03), at(l, T + 0.95, 0.03), at(l, T + 0.95, -0.17), at(0, T + 0.95, -0.17), [0, 1, 0], [0, 0, l / 3, 0.1], [L.stone, 1, id, -1]); }
        if (kind !== 0 || from || l < 1.7) continue;
        B.tint(K.st === 'modern' ? '#f7f0df' : K.st === 'brick' ? '#d8cbb8' : '#e2dac9');
        if (K.st !== 'glass') box(-0.04, l + 0.04, T - 0.28, T, 0, K.roof === L.teja ? 0.5 : 0.26, L.wall);   // (the eaves)
        const nb = Math.max(1, Math.round(l / K.bay)), s = l / nb, rail = (x0, x1, y, z0, z1) => { const q = [L.rail, 1, id, -1]; B.quad(at(x0, y, z1), at(x1, y, z1), at(x1, y + 1, z1), at(x0, y + 1, z1), n, [0, 0, (x1 - x0) / 1.2, 1], q); B.quad(at(x0, y, z0), at(x0, y, z1), at(x0, y + 1, z1), at(x0, y + 1, z0), left, [0, 0, (z1 - z0) / 1.2, 1], q); B.quad(at(x1, y, z1), at(x1, y, z0), at(x1, y + 1, z0), at(x1, y + 1, z1), right, [0, 0, (z1 - z0) / 1.2, 1], q); };
        if (K.shop) for (let b = 0; b < nb; b++) if (ihash(id, b, 21) < 0.22) { B.tint(AWN[Math.floor(ihash(id, b, 22) * AWN.length)]); B.quad(at(b * s + 0.2, Y + 2.75, 1.25), at((b + 1) * s - 0.2, Y + 2.75, 1.25), at((b + 1) * s - 0.2, Y + 3.3, 0.02), at(b * s + 0.2, Y + 3.3, 0.02), [n[0] * 0.4, 0.9, n[2] * 0.4], [0, 0, 1.4, 1], [L.awning, 1, id, -1]); B.quad(at(b * s + 0.2, Y + 2.55, 1.25), at((b + 1) * s - 0.2, Y + 2.55, 1.25), at((b + 1) * s - 0.2, Y + 2.75, 1.25), at(b * s + 0.2, Y + 2.75, 1.25), n, [0, 0, 1.4, 0.2], [L.awning, 1, id, -1]); }
        for (let f = 1; f < p.up; f++) {
          const y = Y + GROUND + (f - 1) * FLOOR;
          if (K.st === 'old' || K.st === 'modern') for (let b = 0; b < nb; b++) { const c = (b + 0.5) * s; B.tint('#d9d0bd'); box(c - 0.95, c + 0.95, y - 0.02, y + 0.12, 0, 0.55, L.wall); rail(c - 0.92, c + 0.92, y + 0.1, 0.02, 0.52); }
          else if (K.st === 'long') { const e = Math.min(0.4, l * 0.1); B.tint('#ded6c6'); box(e, l - e, y - 0.12, y + 0.06, 0, 1.15, L.wall); if (id % 3) { B.tint(K.tint); box(e, l - e, y + 0.06, y + 0.95, 1.05, 1.15, id % 3 === 1 ? L.wall : L.stone); } else rail(e, l - e, y + 0.02, 0.02, 1.12); }
          else if (K.st === 'today') { for (let b = f % 2; b < nb; b += 2) { B.tint('#e6e4de'); box(b * s + 0.15, (b + 1) * s - 0.15, y - 0.1, y + 0.08, 0, 1.2, L.wall); rail(b * s + 0.17, (b + 1) * s - 0.17, y + 0.06, 0.02, 1.17); } }
          else for (let b = 0; b < nb; b++) if (ihash(id + f, b, 31) < 0.13) { B.tint('#e4e4e0'); box((b + 1) * s - 0.75, (b + 1) * s - 0.05, y + 0.35, y + 0.9, 0.02, 0.32, L.wall); }   // (the air conditioning)
        }
      }
    }
  }
  return B.geometry();
}

export class CityView {
  constructor(view) {
    this.view = view; this.group = new THREE.Group(); this.group.matrixAutoUpdate = false; view.scene.add(this.group);
    this.cells = new Map(); this.stats = { cells: 0, tris: 0, ms: 0 };
  }
  update(game, scene) {
    const city = game.city, on = !!city?.ready && scene === game.world, t = this.view.cam.target;
    const reach = FAR * Math.max(0.6, GFX.viewK), x = t.x - CITY.x, y = t.z - CITY.y;
    this.group.visible = on;
    if (!on) { if (this.cells.size && !city?.near(game.player, 600)) this.clear(); return; }
    if (Math.max(Math.abs(x), Math.abs(y)) > CITY.half + reach) { if (this.cells.size) this.clear(); return; }
    // (the pictures, a layer a frame, or all at once on arriving in the middle of it)
    const t0 = performance.now(), snap = t0 - (this.view.snapT ?? -1e9) < 2500;
    if (!stack) { this.job ||= paintStack(); do if (this.job.next().done) break; while (snap || performance.now() - t0 < BUDGET); if (!stack) return; U.cityMap.value = stack; MAT = material(THREE.FrontSide); MAT2 = material(THREE.DoubleSide); this.view.renderer.initTexture?.(stack); }
    const night = this.view.night || 0, hour = ((game.days?.hour ?? 12) + 24) % 24, late = hour > 23 || hour < 6.5;
    U.cLit.value = night * (late ? 0.06 : 0.42); U.cShop.value = night * (hour > 21.5 || hour < 7 ? 0.12 : 1);
    const want = [], R = Math.ceil(reach / SIDE) + 1, ci = Math.floor((x + EDGE) / SIDE), cj = Math.floor((y + EDGE) / SIDE);
    for (let j = Math.max(0, cj - R); j <= Math.min(CELLS - 1, cj + R); j++) for (let i = Math.max(0, ci - R); i <= Math.min(CELLS - 1, ci + R); i++) {
      const k = j * CELLS + i, c = city.cells[k];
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
    if (made) { this.view.shadows?.stale?.(false); this.stats.ms = performance.now() - t0; }
    this.stats.cells = this.cells.size;
  }
  // (the monuments: seen from further, one mesh each)
  monumentsNear(city, x, y) {
    const M = this.monuments ||= monuments(city.monuments), far = Math.min(400, FAR * 2.2 * Math.max(0.6, GFX.viewK));
    for (const m of M) {
      const d = Math.hypot(m.x - x, m.y - y) - m.r;
      if (d > far) { if (m.mesh) m.mesh.visible = false; continue; }
      if (!m.mesh) { const B = new Build(), ox = Math.round(m.x), oz = Math.round(m.y); m.make(B, L, ox, oz); m.mesh = new THREE.Mesh(B.geometry(), MAT2); m.mesh.position.set(CITY.x + ox, 0, CITY.y + oz); m.mesh.updateMatrix(); m.mesh.matrixAutoUpdate = false; m.mesh.castShadow = m.mesh.receiveShadow = true; this.group.add(m.mesh); m.mesh.updateMatrixWorld(true); this.view.shadows?.stale?.(false); return; }
      m.mesh.visible = true;
    }
  }
  mesh(make, c, k, mat) {
    const ox = (k % CELLS) * SIDE - EDGE, oz = Math.floor(k / CELLS) * SIDE - EDGE, m = new THREE.Mesh(make(c, ox, oz), mat);
    m.position.set(CITY.x + ox, 0, CITY.y + oz); m.updateMatrix(); m.matrixAutoUpdate = false; m.castShadow = make === shell; m.receiveShadow = true;
    this.group.add(m); m.updateMatrixWorld(true);
    return m;
  }
  drop(o) { for (const m of [o.shell, o.near]) if (m) { this.group.remove(m); m.geometry.dispose(); } }
  clear() { for (const o of this.cells.values()) this.drop(o); this.cells.clear(); for (const m of this.monuments || []) if (m.mesh) { this.group.remove(m.mesh); m.mesh.geometry.dispose(); m.mesh = null; } }
}
