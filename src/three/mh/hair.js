// Our own hair and beards for the new creator (plan CR, P4): cards of strands made offline on MakeHuman's base body by
// tools/mh_hair.py (Blender, in the background) into assets/mh/hair.bin.gz, with our strand texture hair-strands.png.
// Each card point is bound to one body triangle: its barycentric point plus an offset in that triangle's own frame (edge,
// normal, their cross), so the hair follows the head's shape, age and weight. The clothes of P3 bind the same way
// (bind to skin); both will share one module later, this one only reads the head's and the face's triangles.
// Every style comes cut and grown (the same points): the hair's three growth steps and the beard's are a mix of the two.
// The colour is the shader's: the look's colour, darker roots, lighter ends, each strand a little different, grey hairs by
// age and highlights in streaks. Cards are drawn twice, cut out and then their soft edges, in the fixed order the tool
// wrote them (inner layers first): no sorting, so nothing flickers.
import * as THREE from 'three';
import { mhUrl } from './data.js';
import { yearsOf, joint } from './shape.js';
import { apagada } from '../../opciones.js';
import { lightPeople, peopleKey, PLACE } from '../peoplelight.js';

const M = 0.1;   // MakeHuman's decimetres to metres
// Plan «personajes realistas», batch 3 (hair without grain): the cut cards' edges by alpha-to-coverage in the game's MSAA
// (hairA2C), their highlight wider where a card is under a pixel, normals partly the head's volume (volumeNormals), the
// hair's shade on the skin (hairShadeSteps), the fur's hairs as strokes with a hair's highlight, and the middle level's hair
// with strands and a band of light (lowHairShader). ?hair2=0: the hair of before
export const HAIR2 = !apagada('hair2');

// ---- The pack ----
let pending = null;
export const loadHair = () => (pending ||= fetchHair().catch(err => { pending = null; console.warn('Miniverse: hair.bin.gz did not load', err); return null; }));
async function fetchHair() {
  const res = await fetch(mhUrl('hair.bin.gz'));
  if (!res.ok) throw new Error(`hair.bin.gz: HTTP ${res.status}`);
  let bytes = new Uint8Array(await res.arrayBuffer());
  const raw = bytes.length;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) bytes = new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const H = parseHair(bytes.buffer);
  H.downloaded = raw;
  return H;
}
export function parseHair(buf) {
  const u8 = new Uint8Array(buf);
  if (String.fromCharCode(...u8.subarray(0, 4)) !== 'MHH1') throw new Error('hair.bin: not a hair pack');
  const hlen = new DataView(buf).getUint32(4, true), head = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hlen))), start = 8 + hlen;
  const view = (name, T) => { const b = head.blobs[name]; return b ? new T(buf, start + b[0], b[1] / T.BYTES_PER_ELEMENT) : null; };
  return { head, view, styles: new Map() };
}
// A style, decoded the first time a look wears it
function style(H, name) {
  let s = H.styles.get(name);
  if (s !== undefined) return s;
  const info = H.head.styles[name];
  if (!info) { H.styles.set(name, null); return null; }
  const p = `s.${name}.`, q = 1 / H.head.offq, n = info.npts;
  const o0 = H.view(p + 'o0', Int16Array), o1 = H.view(p + 'o1', Int16Array), tn = H.view(p + 'tn', Int8Array), b = H.view(p + 'bary', Uint16Array);
  const off0 = new Float32Array(n * 3), off1 = new Float32Array(n * 3), tl = new Float32Array(n * 6), bary = new Float32Array(n * 2);
  for (let i = 0; i < n * 3; i++) { off0[i] = o0[i] * q; off1[i] = o1[i] * q; }
  for (let i = 0; i < n * 6; i++) tl[i] = tn[i] / 127;
  for (let i = 0; i < n * 2; i++) bary[i] = b[i] / 65535;
  s = { name, kind: info.kind, n, tris: info.tris, tri: H.view(p + 'tri', Uint16Array), bary, off0, off1, tl, wa: H.view(p + 'wa', Uint8Array), v: H.view(p + 'v', Uint16Array),
    cards: H.view(p + 'cards', Uint8Array), mi: H.view(p + 'mi', Uint16Array), mw: H.view(p + 'mw', Uint8Array), ms: H.view(p + 'ms', Uint16Array), wq: H.head.wq, vq: H.head.vq, cols: H.head.cols };
  H.styles.set(name, s);
  return s;
}

// ---- Which style a look wears ----
// The game's 23 names on our 15 styles (those without one of their own, on the nearest: as barber.js does with realHair)
export const HAIR_STYLE = {
  corto: 'corto', largo: 'largo', coleta: 'coleta', rizado: 'rizado', mono: 'mono', rapado: 'rapado', calvo: 'calvo', pinchos: 'pinchos',
  melena: 'melena', coletas: 'coletas', trenza: 'trenza', cresta: 'pinchos', tupe: 'tupe', afro: 'afro', rastas: 'ondas', coletaAlta: 'coleta',
  monos: 'mono', trenzas: 'trenza', ondas: 'ondas', flequillo: 'tazon', mullet: 'corto', tazon: 'tazon', samurai: 'mono',
};
// (under a headscarf, no hair at all: it covers it, P6)
export const hairStyleOf = look => (look.hairStyle === 'panuelo' || look.wear?.cabeza?.id === 'hijab' ? null : HAIR_STYLE[look.hairStyle] || 'corto');
// The beard and how far it has grown (look.beardGrow 0..4, body.js): a shape keeps its outline for two steps, growing a
// little, while stubble comes up round it; from the third it fills into a full beard, the long one at the fourth. With no
// shape: stubble, more stubble, then a short full beard. Returns { shape, k (0 cut .. 1 grown), stubble: [moustache,
// chin, jaw] 0..1 } for the skin's own layer
const ZONES = { bigote: [1, 0, 0], perilla: [0, 1, 0], candado: [1, 1, 0], completa: [1, 1, 1], larga: [1, 1, 1] };
export function beardOf(look) {
  if (look.sex !== 'chico') return { shape: null, k: 0, stubble: [0, 0, 0] };
  const g = Math.max(0, Math.min(4, look.beardGrow | 0)), s = ZONES[look.beard] ? look.beard : null;
  const all = k => [k, k, k], max = (a, b) => a.map((x, i) => Math.max(x, b[i]));
  if (!s) return [{ shape: null, k: 0, stubble: [0, 0, 0] }, { shape: null, k: 0, stubble: all(0.45) }, { shape: null, k: 0, stubble: all(0.9) },
    { shape: 'completa', k: 0, stubble: all(1) }, { shape: 'completa', k: 0.6, stubble: all(1) }][g];
  if (g <= 2) return { shape: s, k: g * 0.3, stubble: max(ZONES[s], all(g * 0.4)) };
  return { shape: s === 'larga' ? 'larga' : g === 4 ? 'completa' : 'completa', k: s === 'larga' ? 0.3 + 0.35 * (g - 2) : g === 3 ? 0.5 : 1, stubble: all(1) };
}
// Grey hairs: the look's own (look.mh.grey 0..100), or by age, none before forty and nearly all at eighty
export function greyOf(look) {
  const g = look.mh?.grey;
  if (Number.isFinite(g)) return Math.max(0, Math.min(1, g / 100));
  const y = yearsOf(look.mh);
  return Math.max(0, Math.min(0.95, (y - 40) / 42)) ** 1.3;
}
export const HIGHLIGHT_COLOURS = ['#e8c878', '#f0e0b0', '#c87a3a', '#a8442a', '#d8d4cc', '#e86aa0', '#4a7ae8'];

// ---- Fitting: the points on the blended body (decimetres), then the cards' two edges ----
// (k mixes the cut style into the grown one)
// (what hangs far off the skin, a ponytail, a braid, a bun, goes with the head as one piece, as a hat: bound
// to the skin, each point to its own triangle, a turn of that triangle moved it centimetres and neighbours bound to two
// triangles split apart, the tail zigzagging into X's. From RIGID[0] decimetres off the skin to RIGID[1], from one to the other)
const RIGID = [0.35, 0.9];
// (only the tied styles' tails and buns: loose hair lies on the shoulders and the back, and must follow them)
const TIED = new Set(['coleta', 'coletas', 'trenza', 'mono']);
function fitPoints(D, s, v, k, rigid = false) {
  const fp = fitOn(D, s, v, k);
  if (!rigid || v === D.pos) return fp;
  const base = fitOn(D, s, D.pos, k), H = headFrame(D, v), H0 = headFrame(D, D.pos), sc = H.size / H0.size, n = s.n;
  for (let i = 0; i < n; i++) {
    const o = i * 3, ox = s.off0[o] + (s.off1[o] - s.off0[o]) * k, oy = s.off0[o + 1] + (s.off1[o + 1] - s.off0[o + 1]) * k, oz = s.off0[o + 2] + (s.off1[o + 2] - s.off0[o + 2]) * k;
    const f = Math.hypot(ox, oy, oz), r = f <= RIGID[0] ? 0 : f >= RIGID[1] ? 1 : ((f - RIGID[0]) / (RIGID[1] - RIGID[0])) ** 2 * (3 - 2 * (f - RIGID[0]) / (RIGID[1] - RIGID[0]));
    if (!r) continue;
    for (let c = 0; c < 3; c++) {
      const rigid = H.at[c] + (base.P[o + c] - H0.at[c]) * sc;
      fp.P[o + c] += (rigid - fp.P[o + c]) * r; fp.T[o + c] += (base.T[o + c] - fp.T[o + c]) * r; fp.N[o + c] += (base.N[o + c] - fp.N[o + c]) * r;
    }
  }
  return fp;
}
// The head's place and size: its joint, and the eyes' distance
function headFrame(D, v) {
  const at = joint(D, v, 'joint-head'), l = joint(D, v, 'joint-l-eye'), r = joint(D, v, 'joint-r-eye');
  return { at, size: Math.hypot(l[0] - r[0], l[1] - r[1], l[2] - r[2]) || 1 };
}
function fitOn(D, s, v, k) {
  const n = s.n, P = new Float32Array(n * 3), T = new Float32Array(n * 3), N = new Float32Array(n * 3), O = new Float32Array(n), idx = D.body.idx, rm = D.body.rmap;
  for (let i = 0; i < n; i++) {
    const t = s.tri[i] * 3, a = rm[idx[t]] * 3, b = rm[idx[t + 1]] * 3, c = rm[idx[t + 2]] * 3;
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const nl = Math.hypot(nx, ny, nz) || 1, ul = Math.hypot(ux, uy, uz) || 1;
    nx /= nl; ny /= nl; nz /= nl;
    const ex = ux / ul, ey = uy / ul, ez = uz / ul, fx = ny * ez - nz * ey, fy = nz * ex - nx * ez, fz = nx * ey - ny * ex;
    const wb = s.bary[i * 2], wc = s.bary[i * 2 + 1], wa = 1 - wb - wc;
    const o = i * 3, ox = s.off0[o] + (s.off1[o] - s.off0[o]) * k, oy = s.off0[o + 1] + (s.off1[o + 1] - s.off0[o + 1]) * k, oz = s.off0[o + 2] + (s.off1[o + 2] - s.off0[o + 2]) * k;
    // (how open the point is: near the skin, under the rest of the hair, it is in shadow)
    const up = Math.hypot(ox, oy, oz);
    O[i] = Math.min(1, Math.max(0, (oy > 0 ? Math.max(oy, up * 0.5) : 0) / 0.05));
    P[o] = v[a] * wa + v[b] * wb + v[c] * wc + ex * ox + nx * oy + fx * oz;
    P[o + 1] = v[a + 1] * wa + v[b + 1] * wb + v[c + 1] * wc + ey * ox + ny * oy + fy * oz;
    P[o + 2] = v[a + 2] * wa + v[b + 2] * wb + v[c + 2] * wc + ez * ox + nz * oy + fz * oz;
    const l = i * 6;
    T[o] = ex * s.tl[l] + nx * s.tl[l + 1] + fx * s.tl[l + 2]; T[o + 1] = ey * s.tl[l] + ny * s.tl[l + 1] + fy * s.tl[l + 2]; T[o + 2] = ez * s.tl[l] + nz * s.tl[l + 1] + fz * s.tl[l + 2];
    N[o] = ex * s.tl[l + 3] + nx * s.tl[l + 4] + fx * s.tl[l + 5]; N[o + 1] = ey * s.tl[l + 3] + ny * s.tl[l + 4] + fy * s.tl[l + 5]; N[o + 2] = ez * s.tl[l + 3] + nz * s.tl[l + 4] + fz * s.tl[l + 5];
  }
  return { P, T, N, O };
}
// The cards' vertices: two per point, across the strand (T x N) by the card's width (wk times: a short beard's cards are
// narrower than a grown one's), the edges a little in towards the head (no flat sheet standing out)
function cardVerts(s, fp, wk = 1) {
  const { P, T, N } = fp, n = s.n, out = new Float32Array(n * 6), w = s.wa, q = wk / s.wq;
  for (let i = 0; i < n; i++) {
    const o = i * 3, tx = T[o], ty = T[o + 1], tz = T[o + 2], nx = N[o], ny = N[o + 1], nz = N[o + 2];
    let cx = ty * nz - tz * ny, cy = tz * nx - tx * nz, cz = tx * ny - ty * nx;
    const cl = Math.hypot(cx, cy, cz) || 1, h = w[i * 2] * q * 0.5;
    cx *= h / cl; cy *= h / cl; cz *= h / cl;
    const dip = h * 0.22;
    out[i * 6] = P[o] + cx - nx * dip; out[i * 6 + 1] = P[o + 1] + cy - ny * dip; out[i * 6 + 2] = P[o + 2] + cz - nz * dip;
    out[i * 6 + 3] = P[o] - cx - nx * dip; out[i * 6 + 4] = P[o + 1] - cy - ny * dip; out[i * 6 + 5] = P[o + 2] - cz - nz * dip;
  }
  return out;
}
// What does not change with the shape (made once per style): uv, the strand's attributes and the triangles
function statics(s) {
  if (s.static) return s.static;
  const n = s.n, uv = new Float32Array(n * 4), hk = new Float32Array(n * 8), idx = [], idxF = [], cols = s.cols;
  let p = 0;
  for (let c = 0; c < s.cards.length; c += 4) {
    const m = s.cards[c], col = s.cards[c + 1] & 127, burn = s.cards[c + 1] >> 7, rand = s.cards[c + 2] / 255, ao = s.cards[c + 3] / 255;
    const u0 = (col + 0.02) / cols, u1 = (col + 0.98) / cols;
    for (let i = 0; i < m; i++) {
      const j = p + i, v = s.v[j] / s.vq, al = s.wa[j * 2 + 1] / 255;
      uv[j * 4] = u0; uv[j * 4 + 1] = v; uv[j * 4 + 2] = u1; uv[j * 4 + 3] = v;
      for (const e of [0, 4]) { hk[j * 8 + e] = al; hk[j * 8 + e + 1] = rand; hk[j * 8 + e + 2] = ao; hk[j * 8 + e + 3] = e ? 1 : 0; }
      if (i) { const a = (j - 1) * 2, b = j * 2; idx.push(a, a + 1, b, a + 1, b + 1, b); if (!burn) idxF.push(a, a + 1, b, a + 1, b + 1, b); }
    }
    p += m;
  }
  // (a woman's: no sideburns)
  return (s.static = { uv, hk, index: new Uint16Array(idx), indexF: idxF.length < idx.length ? new Uint16Array(idxF) : null });
}

// ---- The materials ----
let strandTex = null;
function strands() {
  if (strandTex) return strandTex;
  strandTex = new THREE.TextureLoader().load(mhUrl('hair-strands.png'), () => { strandTex.userData.ready = true; }, undefined, () => { strandTex.userData.failed = true; });
  strandTex.colorSpace = THREE.NoColorSpace;
  strandTex.wrapS = THREE.ClampToEdgeWrapping; strandTex.wrapT = THREE.RepeatWrapping;
  strandTex.anisotropy = 4;
  return strandTex;
}
export const hairTextureReady = () => !strandTex || !!(strandTex.userData.ready || strandTex.userData.failed);   // (failed: nothing more to wait for)
// One material per pass and kind (hair, beard): the colour, roots, ends, grey and highlights from uniforms; the light as
// hair takes it, wrapped round and with two highlights along the strands (Kajiya and Kay: a white one, and a second of the
// hair's colour a little lower)
// (beard: its cards denser, BEARD_SOLID times their strands' alpha: a beard is a mass, and with the gaps of a head's locks
// its strands, cut one by one, read as dots)
const BEARD_SOLID = 1.8, BEARD_BIAS = '1.0';   // (and its texture read that many mip levels blurrier)
// (and most of it blended, the soft pass, not cut: only what is surer than BEARD_CUT is cut out; the cards are drawn inner
// first, so the blend needs no sorting)
const BEARD_CUT = 0.75;
// (batch 3: how round a straight lock's card still is (the curls' and the beards' keep 1): the volume's normals give the mass
// its shape now, and a tube per card broke its band of light into planks; and how much more the highlight, one band now)
const ROUND_K = 0.45, SPEC_UP = 1.35;
// (the sun's shadow read from 3.5 cm out along the mass's way out: at 2.3 cm a texel the hair's own cards shaded each other
// whole or not at all, so a few lit ones stood out as pale planks. A hat's brim, a roof, a tree are farther and still shade)
const SKY_WHITE = '0.026', SKY_TINT = '0.22';   // (the sky's band: how much white, how much of the hair's colour)
const SHADOW_OUT = 0.035, shadowOut = chunk => chunk.replaceAll('directionalLightShadows[ i ].shadowNormalBias', `( directionalLightShadows[ i ].shadowNormalBias + ${SHADOW_OUT} )`);
// Alpha-to-coverage for the cut cards: only in a renderer that draws with MSAA into a canvas that is not see-through (the
// game's; not with ?q=low, nor the creator's, the portraits' and the icons' canvases, whose partial alpha would show)
// (three asks the browser for a see-through canvas always, so the canvas itself does not tell: engine.js marks its renderer)
// (the coverage goes out as the pixel's alpha, and the canvas is laid over the page by its alpha: the blend keeps the colour
// as it is and lets no alpha go down, or the page would show through the hair's edges)
const COVERED = { alphaToCoverage: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor };
export const hairA2C = r => HAIR2 && !!r?.msaaOpaque;
// (the fur's hairs, the hairline's and the beard's grain: in the creator and the portraits too, where they are seen largest.
// Over the skin the pixel stays whole (COVERED); only the fur's own outline against nothing lets a little of the page in)
const furA2C = r => HAIR2 && (r?.msaaOpaque ?? !!r?.getContext().getContextAttributes()?.antialias);
function hairMaterial(soft, beard = false) {
  const U = {
    solidK: { value: beard ? BEARD_SOLID : 1 }, roundK: { value: 1.1 },
    hairC: { value: new THREE.Color('#4a2c1c') }, greyC: { value: new THREE.Color('#d6d2ca') }, hlC: { value: new THREE.Color('#e8c878') },
    greyK: { value: 0 }, hlK: { value: 0 }, rootK: { value: 0.62 }, specK: { value: 1 },
  };
  const m = new THREE.MeshStandardMaterial({ map: strands(), side: THREE.DoubleSide, roughness: 0.62, metalness: 0 });
  if (soft) Object.assign(m, { transparent: true, depthWrite: false });
  // (alphaTest stays: the depth material (the sun's shadow, the old outline) cuts by it; without it the cards cast planks)
  else Object.assign(m, { alphaTest: beard ? BEARD_CUT : 0.45, ...(HAIR2 ? COVERED : {}) });
  if (HAIR2) m.defines = { HAIR2: '' };
  m.userData.env = 0.05;
  m.onBeforeCompile = (sh, r) => {
    Object.assign(sh.uniforms, U);
    // (the cut pass's edges as coverage in the game's MSAA: 5 steps of edge, no grain; elsewhere cut as before)
    if (!soft && hairA2C(r)) sh.fragmentShader = '#ifdef HAIR2\n#define HAIR_A2C\n#endif\n' + sh.fragmentShader;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 hdir; attribute vec4 hk; varying vec3 vHDir; varying vec4 vHk;')
      .replace('#include <shadowmap_vertex>', `#ifdef HAIR2\n${shadowOut(THREE.ShaderChunk.shadowmap_vertex)}\n#else\n#include <shadowmap_vertex>\n#endif`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHk = hk; vHDir = normalize((modelViewMatrix * vec4(hdir, 0.0)).xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 hairC, greyC, hlC; uniform float greyK, hlK, rootK, specK, solidK, roundK; varying vec3 vHDir; varying vec4 vHk;
float hairSpec = 1.0, hairShift = 0.0, hairRound = 0.0, hairSpecW = 1.0, hairSky = 0.0;`)
      .replace('#include <map_fragment>', `
vec4 s4 = texture2D(map, vMapUv${beard ? ', ' + BEARD_BIAS : ''});   // (a beard's, a little blurred: its strands, thinner than a pixel, merge into locks)
float along = vHk.x, crand = vHk.y, ao = vHk.z, occ = vHk.w;
float colN = floor(vMapUv.x * 8.0), ul = fract(vMapUv.x * 8.0);
float sid = floor(ul * 44.0) + floor(crand * 61.0) * 45.0 + colN * 7.0;
float h1 = fract(sin(sid * 12.9898) * 43758.5453), h2 = fract(sin(sid * 78.233 + 3.1) * 43758.5453);
// (each strand ends somewhere in the card's last third, most near the tip: the ends feather out instead of stopping in a
// row; the root end fades into the skin)
float tipE = 1.0 - 0.34 * h2 * h2;
float a = s4.a * (1.0 - smoothstep(tipE - 0.14, tipE, along)) * smoothstep(0.0, 0.07, along);
// (far off the texture's small mips are fainter: their alpha is raised as they get smaller, so hair and beards do not
// thin out into holes with distance)
vec2 tdx = dFdx(vMapUv * vec2(1024.0, 512.0)), tdy = dFdy(vMapUv * vec2(1024.0, 512.0));
a *= 1.0 + 0.24 * max(0.0, 0.5 * log2(max(dot(tdx, tdx), dot(tdy, tdy))));
// (the inner layers (their cards a little shaded, ao under 0.95) are nearly solid: under the locks on top they are the
// hair's mass, so no gap between the outer cards shows the scalp, the neck or the sky)
a = min(1.0, a * solidK * (1.0 + 1.3 * smoothstep(0.95, 0.88, ao)));
// (between the strands not grey but a deeper shade of the same colour: light hair goes golden or rose in its shadows, so
// blond and pink read as a mass of hair, not as pale stripes on dark ones)
float hLum = dot(hairC, vec3(0.2126, 0.7152, 0.0722));
vec3 deep = mix(hairC * 0.5, hairC * hairC * 0.9, smoothstep(0.04, 0.4, hLum));
vec3 hc = mix(deep, hairC * 1.1, mix(smoothstep(0.15, 0.95, s4.r), 0.3 + 0.7 * s4.r, smoothstep(0.15, 0.45, hLum))) * (0.9 + 0.2 * h1);   // (light hair: softer strands)
hc *= mix(rootK, 1.0, smoothstep(0.0, 0.2, along)) * mix(1.0, 1.08, smoothstep(0.6, 1.0, along));
// (a card is a lock, round: its normal turns across it, so neighbouring cards do not shade as flat sheets)
#ifdef HAIR2
// (how many cards across a pixel: a card under a pixel neither turns across nor keeps a sharp highlight, which flickered)
float cardPx = fwidth(vMapUv.x * 8.0);
hairSpecW = 1.0 / (1.0 + 2.5 * cardPx);
hairRound = (ul - 0.5) * roundK * (1.0 - smoothstep(0.5, 1.5, cardPx));
#else
hairRound = (ul - 0.5) * 1.1;
#endif
float hs = fract(sin((floor(ul * 6.0) + floor(crand * 11.0) * 7.0 + colN * 3.0) * 45.164 + 7.0) * 43758.5453);
hc = mix(hc, hlC * (0.6 + 0.55 * s4.r), float(hs < hlK) * 0.85 * smoothstep(0.04, 0.3, along));
// (grey hairs one by one up close; far off, where a strand is under a pixel, their share as an even mix: no salt and pepper)
float gk = mix(float(h2 < greyK), greyK, smoothstep(0.35, 1.0, fwidth(ul * 44.0)));
hc = mix(hc, greyC * (0.5 + 0.6 * s4.r) * (0.86 + 0.28 * h1), gk * 0.94);
// (the shadow at the roots: under the rest of the hair, close to the skin, it is darker)
float shade = ao * ao * mix(colN == 7.0 ? 1.0 : 0.6, 1.0, smoothstep(0.0, 1.0, occ));   // (the short fuzz lies on the skin: it is not under anything)
#ifdef HAIR2
float sideK = 0.2 * min(1.0, roundK);   // (a straight lock's sides less: no stripes card by card)
shade *= 1.0 - sideK + sideK * sin(3.14159 * ul);
#else
shade *= 0.8 + 0.2 * sin(3.14159 * ul);   // (a lock's sides are under its neighbours)
#endif
diffuseColor.rgb *= hc * shade;
diffuseColor.a *= a;
// (the highlight: each strand's a little higher or lower, only on the strands, less in the shade; curls in small points)
#ifdef HAIR2
hairShift = (h1 - 0.5) * 0.06 + (crand - 0.5) * 0.14 * min(1.0, roundK);   // (straight hair: one band, a little broken)
#else
hairShift = (h1 - 0.5) * 0.08 + (crand - 0.5) * 0.14;   // (mostly per lock: the band of light runs across the hair, broken lock by lock)
#endif
hairSpec = (colN == 4.0 ? 0.35 : 1.0) * (0.55 + 0.45 * s4.r) * shade;
#ifdef HAIR2
hairSpec *= 0.45 + 0.9 * h1 * h1;   // (strand by strand, not the whole card alike)
hairSky = (0.4 + 0.6 * s4.r) * (0.35 + 0.65 * sqrt(shade));
#endif
${soft ? `if (diffuseColor.a > ${beard ? BEARD_CUT + 0.01 : 0.46} || diffuseColor.a < 0.03) discard;` : ''}`)
      // (cut out at a fixed threshold; what it leaves, the soft pass blends. A threshold changing from pixel to pixel (a
      // dither) was tried in the polish: it left grain at 1x, with no frames to average it over)
      // (alpha-to-coverage: the edge sharpened to a pixel's width (Golus), and under the cut the strand's own alpha as coverage, which the
      // soft pass drew blended: so the game draws no soft pass, ingame.js; what has none at all is not drawn)
      .replace('#include <alphatest_fragment>', soft ? '' : `#ifdef HAIR_A2C
float hairCov = max(clamp((diffuseColor.a - 0.45) / max(fwidth(diffuseColor.a) * 1.5, 0.12) + 0.5, 0.0, 1.0), diffuseColor.a);
if (hairCov < 0.04) discard;
#else
if (diffuseColor.a < 0.45) discard;
#endif`)
      // (the normal is the hair's way out, whichever side of the card is seen)
      .replace('#include <normal_fragment_begin>', `float faceDirection = gl_FrontFacing ? 1.0 : -1.0;
vec3 normal = normalize(vNormal);
normal = normalize(normal + normalize(cross(normalize(vHDir), normal)) * hairRound);
vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment
        .replace('vec3 irradiance = dotNL * directLight.color;', `float dotNLw = saturate((dot(geometryNormal, directLight.direction) + 0.55) / 1.55);
	vec3 irradiance = dotNLw * directLight.color;`)
        // (two Kajiya-Kay highlights along the strand: a sharp white one, and a broader one of the hair's own colour, shifted
        // towards the tip)
        .replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', `{
		vec3 Th = normalize(vHDir), Hh = normalize(directLight.direction + geometryViewDir);
		float t1 = dot(normalize(Th + geometryNormal * (hairShift - 0.1)), Hh), t2 = dot(normalize(Th + geometryNormal * (hairShift + 0.16)), Hh);
		float s1 = pow(max(0.0, 1.0 - t1 * t1), 48.0 * hairSpecW), s2 = pow(max(0.0, 1.0 - t2 * t2), 12.0 * hairSpecW);   // (pelo5: broader, so the sheen reads as one band over the mass)
		float vis = saturate(dot(geometryNormal, directLight.direction) * 1.6 + 0.35);
#ifdef HAIR2
		// (as wide as it gets, as bright in all; the broad band of the hair's colour up, the sharp white one down, most on dark
		// hair, whose few lit cards read as white planks)
		vis *= sqrt(hairSpecW);
		float k1 = 0.065 * mix(0.35, 1.0, smoothstep(0.01, 0.12, dot(material.diffuseColor, vec3(0.333)))), k2 = ${(0.16 * SPEC_UP).toFixed(3)};
#else
		float k1 = 0.1, k2 = 0.16;
#endif
		reflectedLight.directSpecular += directLight.color * vis * specK * hairSpec * (k1 * s1 + k2 * s2 * min(material.diffuseColor * 3.0, vec3(1.0)));
	}`));
    // (batch 3: and the sky's light along the strands, a soft band where they turn across the eye, also in the shade, where black hair was a hole:
    // once a pixel, as strong as the light from all round here (the hemisphere's), darkened after by the roofs and the trees)
    if (HAIR2) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  vec3 Ts = normalize(vHDir), Hs = normalize((viewMatrix * vec4(0.0, 0.6, 0.0, 0.0)).xyz + geometryViewDir);
  float ts = dot(normalize(Ts + geometryNormal * hairShift), Hs);
  reflectedLight.indirectSpecular += irradiance * hairSky * specK * pow(max(0.0, 1.0 - ts * ts), 5.0) * (${SKY_WHITE} + min(material.diffuseColor, vec3(0.5)) * ${SKY_TINT});
}`);
    // (the cut pass is opaque where it draws: a see-through canvas (the creator's) would show its partial alpha as white)
    if (!soft) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef HAIR_A2C\ngl_FragColor.a = hairCov;\n#else\ngl_FragColor.a = 1.0;\n#endif');
    lightPeople(sh, r, PLACE);   // (where it stands: peoplelight.js)
  };
  m.customProgramCacheKey = () => 'mh-hair4' + (soft ? 's' : 'c') + (beard ? 'b' : '') + peopleKey();
  m.userData.U = U;
  return m;
}

// ---- What person.js asks for ----
// The look's own hair and beard as entries of its bound meshes: { kind, name, v (the vertices, decimetres), morphs?,
// refit(v) (the vertices again on a moved body: the beard follows the face's expressions), mesh(ground, mat) }. With no
// pack (it did not load) an empty list: person.js then keeps MakeHuman's hair
export function hairFits(D, v, look) {
  const H = D.hair;
  if (!H) return [];
  const out = [], hs = hairStyleOf(look), bd = beardOf(look);
  const add = (kind, name, k) => {
    const s = style(H, name);
    if (!s) return;
    const wk = kind === 'ownbeard' ? 0.7 + 0.3 * k : 1, rigid = TIED.has(name), fit = w => cardVerts(s, fitPoints(D, s, w, k, rigid), wk);
    const f = { kind, name, s, k, v: fit(v), refit: fit, fp: null, female: look.sex !== 'chico', curly: CURLY_CARDS.has(name) };
    f.fp = fitPoints(D, s, v, k, rigid);
    if (HAIR2) f.vol = volumeNormals(D, v, f.fp, s.n, kind === 'ownbeard' ? VOL.beard : f.curly ? VOL.curly : VOL.hair);
    out.push(f);
  };
  if (hs && !(SHELLS && SHELL_HAIR[hs]?.only)) add('ownhair', hs, Math.max(0, Math.min(3, look.hairGrow | 0)) / 3);   // (the afro: shells alone)
  if (bd.shape && (!SHELLS || bd.shape === 'larga')) add('ownbeard', 'beard_' + bd.shape, bd.k);   // (the others: shells, below)
  return out;
}
// (batch 3) Each card's normal partly the way out of the head's volume: from its middle for what is on the head, from an axis
// down from there for what hangs (long hair on the back and the shoulders). Each card lit its own way read as sheets and
// planks; turned towards the mass's own way out, the light makes one band round the head. The curls keep more of their own
// (VOL: how much of the volume's way, per kind). The head's middle: from the eyes, 0.4 of their distance up and 1.4 back
const VOL = { hair: 0.6, curly: 0.3, beard: 0.35 }, CURLY_CARDS = new Set(['rizado', 'ondas']);
function volumeNormals(D, v, fp, n, w) {
  const l = joint(D, v, 'joint-l-eye'), r = joint(D, v, 'joint-r-eye'), e = Math.hypot(l[0] - r[0], l[1] - r[1], l[2] - r[2]) || 0.6;
  const c = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2 + 0.4 * e, (l[2] + r[2]) / 2 - 1.4 * e], ax = [0, -0.995, -0.0995], len = 9 * e;
  const { P, N } = fp, out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const o = i * 3, px = P[o] - c[0], py = P[o + 1] - c[1], pz = P[o + 2] - c[2], t = Math.max(0, Math.min(len, px * ax[0] + py * ax[1] + pz * ax[2]));
    let dx = px - ax[0] * t, dy = py - ax[1] * t, dz = pz - ax[2] * t;
    const dl = Math.hypot(dx, dy, dz) || 1;
    dx /= dl; dy /= dl; dz /= dl;
    // (a card's normal turned in, as some are: the mass's way out is outwards)
    const s = N[o] * dx + N[o + 1] * dy + N[o + 2] * dz < 0 ? -1 : 1;
    let x = N[o] * s * (1 - w) + dx * w, y = N[o + 1] * s * (1 - w) + dy * w, z = N[o + 2] * s * (1 - w) + dz * w;
    const ln = Math.hypot(x, y, z) || 1;
    out[o] = x / ln; out[o + 1] = y / ln; out[o + 2] = z / ln;
  }
  return out;
}
// How far the short hair's fur stands out (metres; 0 for a style of cards alone): headwear.js sits a hat over it
export function furOf(look) {
  const H = SHELLS && SHELL_HAIR[hairStyleOf(look)];
  return H ? H.L[0] + (H.L[1] - H.L[0]) * Math.max(0, Math.min(3, look.hairGrow | 0)) / 3 : 0;
}
// A style drawn by shells alone (no cards fitted): its scalp mask is still the style's (scalpOf)
export function shellOnly(D, look) {
  const hs = hairStyleOf(look);
  return D.hair && SHELLS && SHELL_HAIR[hs]?.only ? { s: style(D.hair, hs), female: look.sex !== 'chico', k: growOf(look) } : null;
}
// The key of what the hair needs made again (person.js shapeKey adds it)
export const hairKey = look => [hairStyleOf(look), look.hairGrow | 0, look.sex === 'chico' ? [look.beard, look.beardGrow | 0] : 0].join();

// A fitted entry into its two meshes (cut out, and the soft edges after everything), ground and squeeze already in f.v
export function hairMeshes(f, ground, mat) {
  const st = statics(f.s), n = f.s.n, p = new Float32Array(n * 6), nn = new Float32Array(n * 6), td = new Float32Array(n * 6);
  for (let i = 0; i < n * 2; i++) { p[i * 3] = f.v[i * 3] * M; p[i * 3 + 1] = (f.v[i * 3 + 1] - ground) * M; p[i * 3 + 2] = f.v[i * 3 + 2] * M; }
  const { T } = f.fp, N = f.vol || f.fp.N;
  for (let i = 0; i < n; i++) for (const e of [0, 3]) for (let c = 0; c < 3; c++) { nn[i * 6 + e + c] = N[i * 3 + c]; td[i * 6 + e + c] = T[i * 3 + c]; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  g.setAttribute('hdir', new THREE.BufferAttribute(td, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(st.uv, 2));
  const hk = st.hk.slice();
  for (let i = 0; i < n; i++) hk[i * 8 + 3] = hk[i * 8 + 7] = f.fp.O[i];
  g.setAttribute('hk', new THREE.BufferAttribute(hk, 4));
  g.setIndex(new THREE.BufferAttribute(f.female && st.indexF ? st.indexF : st.index, 1));
  g.computeBoundingSphere();
  if (f.morphs?.length) {
    g.morphAttributes.position = f.morphs.map(d => { const a = new Float32Array(n * 6); for (let i = 0; i < a.length; i++) a[i] = d[i] * M; return new THREE.BufferAttribute(a, 3); });
    g.morphTargetsRelative = true;
  }
  const bd = f.kind === 'ownbeard', cut = new THREE.Mesh(g, mat(`${f.kind}:cut`, () => hairMaterial(false, bd)));
  const soft = new THREE.Mesh(g, mat(`${f.kind}:soft`, () => hairMaterial(true, bd)));
  cut.name = `${f.kind}:${f.name}`; soft.name = `${f.kind}soft:${f.name}`;
  if (HAIR2) for (const m of [cut.material, soft.material]) m.userData.U.roundK.value = f.curly || bd ? 1 : ROUND_K;   // (curls and beards keep their locks round)
  soft.renderOrder = 3; soft.castShadow = false;
  return [cut, soft];
}

// Where the hair grows, per render vertex of the body (0..1), for the skin's scalp paint: the style's own mask, soft at
// the hairline. A beard has none (its stubble is the skin's beard layer)
export function scalpOf(f, nv, rmap) {
  const s = new Float32Array(nv), out = new Float32Array(rmap.length), pk = f ? paintOf(f.s.name, f.k || 0) : 1;
  if (f?.s.mi) for (let i = 0; i < f.s.mi.length; i++) s[f.s.mi[i]] = f.s.mw[i] / 255 * pk;
  if (f?.female && f.s.ms) for (const i of f.s.ms) s[i] = 0;
  for (let r = 0; r < rmap.length; r++) out[r] = s[rmap[r]];
  return out;
}

// How much of the scalp's paint a style keeps (0..1): a shaved head shows its skin between the hairs, less as it grows
// (the pack's own mask is already lighter for it). The shells undo it for their density (shellMesh wMul)
const paintOf = (name, k) => (name === 'rapado' ? 0.6 + 0.4 * k : 1);
const growOf = look => Math.max(0, Math.min(3, look.hairGrow | 0)) / 3;

// The colours of a person's hair, beard and brows (no new geometry)
export function hairColour(mats, look) {
  const c = new THREE.Color(look.hair || '#4a2c1c'), grey = greyOf(look), hl = Math.max(0, Math.min(1, (look.mh?.hl || 0) / 100));
  const hlc = new THREE.Color(look.mh?.hlC || HIGHLIGHT_COLOURS[0]);
  for (const [k, m] of Object.entries(mats)) {
    const U = m.userData.U;
    if (k.startsWith('ownshell:')) {
      U.hairC.value.copy(c); U.greyK.value = k.startsWith('ownshell:beard') ? Math.min(1, grey * 1.15) : grey;
    } else if (k.startsWith('ownhair:') || k.startsWith('ownbeard:')) {
      U.hairC.value.copy(c); U.greyK.value = k.startsWith('ownbeard') ? Math.min(1, grey * 1.15) : grey;
      U.hlK.value = k.startsWith('ownbeard') ? 0 : hl * 0.55; U.hlC.value.copy(hlc);
      U.rootK.value = k.startsWith('ownbeard') ? 0.9 : 0.62;
    } else if (k.startsWith('skin:')) {
      U.hairC.value.copy(c).lerp(new THREE.Color('#bdb8b0'), grey * 0.8);   // (the scalp's and the stubble's paint greys too)
    } else if (k.startsWith('brows:')) {
      // (the brows: the hair's own colour, a little darker, greying later than the hair)
      U.tint.value.copy(c).multiplyScalar(0.82).lerp(new THREE.Color('#bdb8b0'), grey * 0.55);
    }
  }
}
// The skin's stubble layer: per beard zone (moustache, chin, jaw) how dense, 0..1
export const stubbleOf = look => beardOf(look).stubble;

// ---- Shells (P4, second pass): fur made of copies of the skin ----
// The beards (all their steps), the short hair of the men's styles with their temples, and under the afro and the curls:
// up to eight copies of the skin's triangles there, each a little further out along the skin's normal (and leaning the way
// the hair falls), drawn with hairs cut out by a pattern in the skin's uv: a hair is a dot, the same in every copy, thinner
// and rarer further out. Dense up close; from afar, where a hair is under a pixel, the dots widen until each copy is solid,
// so a beard is a clean mass, never specks. Only the near people (person.js meshes); the middle level of the game
// (ingame.js) leaves them out as it leaves the cards' soft pass. ?capas=0: off, the cards of before.
export const SHELLS = (() => { try { return new URLSearchParams(location.search).get('capas') !== '0'; } catch { return true; } })();
// Per hairstyle: layers, length (metres, cut and grown), how many hairs, how thick, which way they lean
const BASE_FUR = { n: 5, L: [0.004, 0.007], den: 1, r: 0.4, lean: 1.3, base: true };
const SHELL_HAIR = {
  rapado: { n: 6, L: [0.003, 0.012], den: 0.95, r: 0.38, lean: 0.4, only: true, far: 0.5, fine: 1.7 }, calvo: { n: 5, L: [0.005, 0.011], den: 0.85, r: 0.36, lean: 0.8 },
  corto: { n: 5, L: [0.006, 0.012], den: 0.9, r: 0.38, lean: 0.9 }, tupe: { n: 5, L: [0.006, 0.012], den: 0.9, r: 0.38, lean: 0.9 },
  pinchos: { n: 5, L: [0.006, 0.012], den: 0.9, r: 0.38, lean: 0.7 }, afro: { n: 8, L: [0.042, 0.052], den: 1, r: 0.55, lean: 0.05, only: true, puff: 1 },
  rizado: { n: 6, L: [0.012, 0.016], den: 1, r: 0.48, lean: 0.3 },
  // (and under the cards of the long and the tied styles, a short combed base over the scalp: between their cards the scalp
  // showed, and the cards over a pulled-back head read as tiles)
  ...Object.fromEntries(['coleta', 'coletas', 'mono', 'monos', 'trenza', 'trenzas', 'coletaAlta', 'largo', 'melena', 'ondas', 'tazon', 'rastas'].map(k => [k, BASE_FUR])),
  // (batch 3: under loose hair no longer than that even grown: longer, it stood out through the cards on the crown in patches)
  ...(HAIR2 ? Object.fromEntries(['largo', 'melena', 'ondas', 'tazon', 'rastas'].map(k => [k, { ...BASE_FUR, L: [0.003, 0.003] }])) : {}),
};
const SHELL_BEARD = { n: 6, den: 1, r: 0.42, lean: 1.1 };
// (batch 3: each hair a stroke along the way it falls, vFdir in the dots' own space, FUR_LONG times as long as wide (the
// same area as the dot); its root end darker; and the light as a hair's, a band along it (Kajiya-Kay), not the skin's sheen)
const FUR_LONG = 2.25, FUR_UV = [2600, 1050];   // (and the dots' space: the skin's uv times FUR_UV, fallInDots)
function furMaterial() {
  const U = { hairC: { value: new THREE.Color('#4a2c1c') }, greyC: { value: new THREE.Color('#d6d2ca') }, greyK: { value: 0 }, furR: { value: 0.4 }, furFar: { value: 1 }, furS: { value: 1 }, furFall: { value: new THREE.Vector3(0, -1, 0) } };
  const m = new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, side: THREE.FrontSide });
  if (HAIR2) Object.assign(m, COVERED).defines = { HAIR2: '' };
  m.userData.env = 0.05;
  m.onBeforeCompile = (sh, r) => {
    Object.assign(sh.uniforms, U);
    // (in MSAA each hair covers what of the pixel it does: a hair under a pixel is faint, not a whole dot. At a
    // zone's edge, where the hairs are few and fine, the sand of dots was the hairline's and the beard's grain)
    if (furA2C(r)) sh.fragmentShader = '#ifdef HAIR2\n#define HAIR_A2C\n#endif\n' + sh.fragmentShader;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 fur; varying vec3 vFur; varying vec2 vFuv;\n#ifdef HAIR2\nattribute vec2 fdir; uniform vec3 furFall; varying vec2 vFdir; varying vec3 vFT;\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vFur = fur; vFuv = uv;
#ifdef HAIR2
vFdir = fdir;
// (the way the hair falls along the skin here, turned with the head as the normal is)
vec3 ftan = furFall - normal * dot(furFall, normal) + vec3(0.0, -1e-4, 0.0);
#ifdef USE_SKINNING
ftan = (skinMatrix * vec4(ftan, 0.0)).xyz;
#endif
vFT = normalize((modelViewMatrix * vec4(ftan, 0.0)).xyz);
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 hairC, greyC; uniform float greyK, furR, furFar, furS; varying vec3 vFur; varying vec2 vFuv;
#ifdef HAIR2
varying vec2 vFdir; varying vec3 vFT;
#endif
float furSpec = 0.0;
vec3 hash3(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }`)
      .replace('#include <map_fragment>', `
// (vFur: x how far out this copy is (0..1), y how dense the hair is here, z the hair's own length scale here)
vec2 fu = vFuv * vec2(${FUR_UV[0]}.0, ${FUR_UV[1]}.0) * furS;   // (furS: finer and more hairs, a shaved head's)
vec2 cell = floor(fu), side = sign(fract(fu) - 0.5);
float far = smoothstep(0.7, 1.8, length(fwidth(fu)));
float best = 9.0, hid = 0.0, bestAl = 0.0;
#ifdef HAIR2
// (up close a stroke along vFdir; far off, and where no way was given, the dots of before)
float el = (1.0 - smoothstep(0.35, 0.9, length(fwidth(fu)))) * step(0.1, length(vFdir));   // (gone before the dots are: half seen, the strokes read as knitting)
vec2 fd = vFdir / max(length(vFdir), 1e-3), fq = vec2(-fd.y, fd.x), sq = vec2(mix(1.0, sqrt(${FUR_LONG.toFixed(2)}), el), mix(1.0, 1.0 / sqrt(${FUR_LONG.toFixed(2)}), el));
#endif
// (the hair nearest: in this cell and the three towards the corner it is nearest to; a hair sits in the middle 70% of its
// cell, so farther ones never win)
for (int j = 0; j <= 1; j++) for (int i = 0; i <= 1; i++) {
  vec2 cc = cell + vec2(float(i), float(j)) * side;
  vec3 h = hash3(cc);
  if (h.z > vFur.y) continue;
  vec2 d = cc + 0.15 + 0.7 * h.xy - fu;
#ifdef HAIR2
  d = vec2(dot(d, fq), dot(d, fd));
  d = (d + vec2(-d.y, d.x) * (h.x - 0.5) * 0.9) * sq;   // (across, along, each turned a little its own way, or they read as bricks: the stroke at most ~0.6 of a cell from its middle, inside the cells looked at)
#endif
  float dd = dot(d, d);
  if (dd < best) { best = dd; hid = h.z / max(vFur.y, 0.001); bestAl = d.y; }
}
// (vFur.z: shorter towards the edge of the zone, so a beard's or a hairline's border thins out into stubble, not a cut line)
float len = mix(0.55, 1.0, fract(hid * 7.13)) * vFur.z;
// (far off, the hairs merge into tufts of their own length, three cells across: the visible copy changes from tuft to tuft,
// so the mass keeps its light and shade instead of becoming a smooth mask)
vec3 tuft = hash3(floor(fu * 0.33) + 17.0);
float r = mix(furR * (0.55 + 0.45 * vFur.z) * (1.0 - 0.7 * vFur.x / len), 0.9, far);   // (finer hairs at the edge too)
#ifdef HAIR_A2C
// (up close, the hair's own edge over a pixel's width; far off, where a hair is under a pixel, none is seen alone: what
// covers the pixel is the zone's density, so a sparse edge (the hairline, a beard's border) is faint, not dotted)
float furCov = mix(clamp((r - sqrt(best)) / max(0.6 * length(fwidth(fu)), 1e-3) + 0.5, 0.0, 1.0), min(1.0, vFur.y * 1.25) * furFar, far);
// (a shaved head covers only that part of each pixel, the skin shows through; and uneven by tufts, or the few samples of a
// pixel draw its hairline in steps)
if (furFar < 1.0) furCov += (tuft.z - 0.5) * 0.55 * far * (1.0 - smoothstep(0.5, 2.0, length(fwidth(fu)) * 0.33)) * min(1.0, furCov * 4.0);
if (vFur.x > mix(len, mix(0.4, 1.0, tuft.x) * vFur.z, far) || furCov < 0.04) discard;
#else
if (vFur.x > mix(len, mix(0.4, 1.0, tuft.x) * vFur.z, far) || best > r * r) discard;
#endif
// (far off, a shaved head keeps only part of its tufts: the skin's paint shows between them, no dark helmet. With
// coverage, that much of every pixel instead, no speckle)
#ifndef HAIR_A2C
if (tuft.z > mix(1.0, furFar, far)) discard;
#endif
vec3 fc = hairC * mix(0.38, 1.05, vFur.x) * mix(0.75 + 0.5 * fract(hid * 13.1), 0.85 + 0.3 * tuft.y, far);
#ifdef HAIR2
fc *= 1.0 - 0.14 * el * clamp(bestAl / max(r, 0.05), -1.0, 1.0);   // (the root end of the stroke (towards where it grows) darker)
furSpec = vFur.x * (1.0 - 0.6 * far);
#endif
fc = mix(fc, greyC * mix(0.55, 1.0, vFur.x), step(fract(hid * 3.7), greyK) * (1.0 - far) + greyK * far);
diffuseColor.rgb *= fc;`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#ifdef HAIR_A2C\ngl_FragColor.a = furCov;\n#else\ngl_FragColor.a = 1.0;\n#endif');
    // (a hair's light: a band along the way it falls, brighter on the tips, in place of the skin's broad sheen)
    if (HAIR2) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment
      .replace('reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );', `#ifdef HAIR2
	{
		vec3 Hf = normalize(directLight.direction + geometryViewDir);
		float tf = dot(normalize(vFT + geometryNormal * 0.12), Hf);
		reflectedLight.directSpecular += directLight.color * saturate(dot(geometryNormal, directLight.direction) * 1.6 + 0.3) * furSpec * 0.16 * pow(max(0.0, 1.0 - tf * tf), 20.0) * min(material.diffuseColor * 3.0 + 0.2, vec3(1.0));
	}
#else
	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );
#endif`));
    lightPeople(sh, r, PLACE);
  };
  m.customProgramCacheKey = () => 'mh-fur3' + peopleKey();
  m.userData.U = U;
  return m;
}
// The shells of a person: its body geometry (metres, ground at 0; with the 'scalp' and 'beardZone' it was given), the look,
// and the materials' cache. Returns the meshes (none with ?capas=0 or nothing to cover)
// (cap: a hat's, P6: the hair's copies pressed into its crown, headwear.js capFur)
export function shellMeshes(bodyGeo, look, mat, cap = null) {
  const it = shellMeshesSteps(bodyGeo, look, mat, cap, () => false);
  let r;
  while (!(r = it.next()).done);
  return r.value;
}
// The same, giving way (yield) when late() says so, between the two and inside each (its weights, every layer, every
// expression of a beard): a whole one was 20-100 ms at once, a stumble (person.js builds in the game's frames)
export function* shellMeshesSteps(bodyGeo, look, mat, cap = null, late = () => false) {
  if (!SHELLS) return [];
  const out = [], hs = hairStyleOf(look), bd = beardOf(look), grow = Math.max(0, Math.min(3, look.hairGrow | 0)) / 3;
  const H = SHELL_HAIR[hs];
  if (H) { out.push(yield* shellMeshSteps(bodyGeo, 'hair', bodyGeo.attributes.scalp, null, H.n, H.L[0] + (H.L[1] - H.L[0]) * grow, H.den, H.r, H.lean, [0, -0.6, -0.8], false, mat, cap, 1 / paintOf(hs, grow), H.far ? H.far + (0.95 - H.far) * grow : 1, H.fine ?? 1, late)); if (late()) yield; }
  if (bd.shape) {
    const z = ZONES[bd.shape], L = bd.shape === 'larga' ? 0.014 : 0.004 + 0.011 * bd.k;
    out.push(yield* shellMeshSteps(bodyGeo, 'beard', bodyGeo.attributes.beardZone, z, SHELL_BEARD.n, L, SHELL_BEARD.den, SHELL_BEARD.r, SHELL_BEARD.lean, [0, -1, 0.15], true, mat, null, 1, 1, 1, late));
  }
  return out.filter(Boolean);
}
// The zone's weights spread over the skin a few edges each way (an average with the neighbours, the seams' twin vertices
// as one): the source masks change in a few millimetres, and a cut that sharp shows as a jagged line of hairs. Spread
// outwards, the hairs thin and shorten over a centimetre or two past it
// (the seams' twins found once: every body has the same vertices, in the same order, and the twins stand together in any
// shape; found by position for the first, then kept by count)
const WELD = new Map();
function* weldOf(pos, late = () => false) {
  const nv = pos.count;
  let weld = WELD.get(nv);
  if (weld) return weld;
  weld = new Int32Array(nv);
  const keys = new Map();
  for (let i = 0; i < nv; i++) {
    if ((i & 2047) === 0 && late()) yield;   // (the first time only, some 20-60 ms at once: given way)
    const k = `${Math.round(pos.getX(i) * 4000)},${Math.round(pos.getY(i) * 4000)},${Math.round(pos.getZ(i) * 4000)}`;
    let g = keys.get(k);
    if (g === undefined) keys.set(k, (g = i));
    weld[i] = g;
  }
  WELD.set(nv, weld);
  return weld;
}
function* blurWeights(w, idx, pos, iters, late = () => false) {
  const nv = w.length, weld = yield* weldOf(pos, late);
  // (only the triangles near the zone: those with any weight, and their neighbours as the weights spread)
  const sum = new Float32Array(nv), cnt = new Float32Array(nv);
  let cur = new Float32Array(nv);
  for (let i = 0; i < nv; i++) cur[weld[i]] = Math.max(cur[weld[i]], w[i]);
  for (let it = 0; it < iters; it++) {
    if (late()) yield;
    sum.fill(0); cnt.fill(0);
    for (let t = 0; t < idx.length; t += 3) {
      const a = weld[idx[t]], b = weld[idx[t + 1]], c = weld[idx[t + 2]], wa = cur[a], wb = cur[b], wc = cur[c];
      if (wa + wb + wc === 0) continue;
      sum[a] += wb + wc; sum[b] += wa + wc; sum[c] += wa + wb; cnt[a] += 2; cnt[b] += 2; cnt[c] += 2;
    }
    const next = new Float32Array(nv);
    for (let i = 0; i < nv; i++) if (cnt[i]) next[i] = 0.5 * cur[i] + 0.5 * sum[i] / cnt[i];
    cur = next;
  }
  for (let i = 0; i < nv; i++) w[i] = Math.max(w[i], cur[weld[i]]);   // (only outwards: inside, a narrow moustache stays full)
}
// (batch 3) The way the hair falls (f along the skin) in the fur's dots' own space (the skin's uv times FUR_UV) per vertex
// of the zone (sel), as two signed bytes: the gradients of the dots' two coordinates over each triangle, summed at its
// corners, then f along the skin measured by them
function* fallInDots(pos, nor, uv, sel, tri, f, late) {
  const m = sel.length, gu = new Float32Array(m * 3), gv = new Float32Array(m * 3), out = new Int8Array(m * 2);
  const P = k => [pos.getX(sel[k]), pos.getY(sel[k]), pos.getZ(sel[k])], Q = k => [uv.getX(sel[k]) * FUR_UV[0], uv.getY(sel[k]) * FUR_UV[1]];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  for (let t = 0; t < tri.length; t += 3) {
    if ((t & 4095) === 0 && late()) yield;
    const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]], p0 = P(a), p1 = P(b), p2 = P(c), q0 = Q(a), q1 = Q(b), q2 = Q(c);
    const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]], e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]], Nn = cross(e1, e2), nn2 = Nn[0] ** 2 + Nn[1] ** 2 + Nn[2] ** 2;
    if (nn2 < 1e-16) continue;
    // (the gradient of a value linear over the triangle: its change along e1 times (e2 x N) and along e2 times (N x e1), over |N|²)
    const A = cross(e2, Nn), B = cross(Nn, e1);
    for (const [g, d1, d2] of [[gu, q1[0] - q0[0], q2[0] - q0[0]], [gv, q1[1] - q0[1], q2[1] - q0[1]]]) {
      const x = (d1 * A[0] + d2 * B[0]) / nn2, y = (d1 * A[1] + d2 * B[1]) / nn2, z = (d1 * A[2] + d2 * B[2]) / nn2;
      for (const k of [a, b, c]) { g[k * 3] += x; g[k * 3 + 1] += y; g[k * 3 + 2] += z; }
    }
  }
  for (let k = 0; k < m; k++) {
    const i = sel[k], nx = nor.getX(i), ny = nor.getY(i), nz = nor.getZ(i), fn = f.x * nx + f.y * ny + f.z * nz;
    const dx = f.x - nx * fn, dy = f.y - ny * fn, dz = f.z - nz * fn;
    const u = gu[k * 3] * dx + gu[k * 3 + 1] * dy + gu[k * 3 + 2] * dz, v = gv[k * 3] * dx + gv[k * 3 + 1] * dy + gv[k * 3 + 2] * dz, l = Math.hypot(u, v);
    // (where the hair falls straight out of the skin (the crown's whorl): no way, dots there)
    if (l > 1e-9 && Math.hypot(dx, dy, dz) > 0.2) { out[k * 2] = Math.round(u / l * 127); out[k * 2 + 1] = Math.round(v / l * 127); }
  }
  return out;
}
function* shellMeshSteps(bg, kind, wAttr, zones, n, L, den, r, lean, fall, withMorphs, mat, cap = null, wMul = 1, far = 1, fine = 1, late = () => false) {
  if (!wAttr) return null;
  const pos = bg.attributes.position, nor = bg.attributes.normal, uv = bg.attributes.uv, idx = bg.index.array, nv = pos.count;
  const w = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    if (!zones) w[i] = Math.min(1, wAttr.getX(i) * wMul);
    else w[i] = Math.max(wAttr.getX(i) * zones[0], wAttr.getY(i) * zones[1], wAttr.getZ(i) * zones[2]);
  }
  if (late()) yield;
  yield* blurWeights(w, idx, pos, 2, late);
  if (late()) yield;
  const tri = [], map = new Int32Array(nv).fill(-1), sel = [];
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2];
    if (Math.max(w[a], w[b], w[c]) < 0.12) continue;
    for (const k of [a, b, c]) if (map[k] < 0) { map[k] = sel.length; sel.push(k); }
    tri.push(map[a], map[b], map[c]);
  }
  if (!tri.length) return null;
  const m = sel.length, P = new Float32Array(m * n * 3), N = new Float32Array(m * n * 3), UVs = new Float32Array(m * n * 2), F = new Float32Array(m * n * 3);
  const f = new THREE.Vector3(...fall).normalize(), nn = new THREE.Vector3(), d = new THREE.Vector3();
  const FD = HAIR2 && lean > 0.1 ? yield* fallInDots(pos, nor, uv, sel, tri, f, late) : null;
  for (let l = 0; l < n; l++) {
    if (late()) yield;
    const h = (l + 1) / n;
    for (let k = 0; k < m; k++) {
      const i = sel[k], o = (l * m + k) * 3;
      nn.fromBufferAttribute(nor, i);
      // (the lean: the hair falls along the skin, more the further out)
      d.copy(f).addScaledVector(nn, -f.dot(nn));
      const off = L * h, sl = L * lean * h * h;
      P[o] = pos.getX(i) + nn.x * off + d.x * sl; P[o + 1] = pos.getY(i) + nn.y * off + d.y * sl; P[o + 2] = pos.getZ(i) + nn.z * off + d.z * sl;
      N[o] = nn.x; N[o + 1] = nn.y; N[o + 2] = nn.z;
      UVs[(l * m + k) * 2] = uv.getX(i); UVs[(l * m + k) * 2 + 1] = uv.getY(i);
      // (density and length both fall towards the zone's edge: sparser and shorter hairs, a border that fades)
      const e = Math.min(1, Math.max(0, (w[i] - 0.08) / 0.7));
      F[o] = h; F[o + 1] = Math.min(1, w[i] * 1.1) * den; F[o + 2] = 0.3 + 0.7 * e * e * (3 - 2 * e);
    }
  }
  if (cap) cap(P);
  const index = new (m * n > 65535 ? Uint32Array : Uint16Array)(tri.length * n);
  // (outermost copy first: where its hairs are, the inner copies fail the depth test before they are shaded)
  for (let l = 0; l < n; l++) for (let t = 0; t < tri.length; t++) index[l * tri.length + t] = tri[t] + (n - 1 - l) * m;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(UVs, 2));
  g.setAttribute('fur', new THREE.BufferAttribute(F, 3));
  if (FD) { const a = new Int8Array(m * n * 2); for (let l = 0; l < n; l++) a.set(FD, l * m * 2); g.setAttribute('fdir', new THREE.BufferAttribute(a, 2, true)); }
  g.setIndex(new THREE.BufferAttribute(index, 1));
  // (a beard follows the mouth: the skin's own expressions, the same for every copy)
  if (withMorphs && bg.morphAttributes.position?.length) {
    const list = [];
    for (const a of bg.morphAttributes.position) {
      if (late()) yield;
      const out = new Float32Array(m * n * 3);
      for (let l = 0; l < n; l++) for (let k = 0; k < m; k++) { const i = sel[k], o = (l * m + k) * 3; out[o] = a.getX(i); out[o + 1] = a.getY(i); out[o + 2] = a.getZ(i); }
      list.push(new THREE.BufferAttribute(out, 3));
    }
    g.morphAttributes.position = list;
    g.morphTargetsRelative = true;
  }
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, mat(`ownshell:${kind}`, furMaterial));
  mesh.material.userData.U.furR.value = r; mesh.material.userData.U.furFar.value = far; mesh.material.userData.U.furS.value = fine;
  mesh.material.userData.U.furFall.value.copy(f);   // (the same for every mesh of a kind: the hair's, the beard's)
  mesh.name = `ownshell:${kind}`;
  mesh.castShadow = false; mesh.receiveShadow = false;   // (no shadow lookups: eight layers of them cost most)
  return mesh;
}

// ---- The hair's shade on the skin (batch 3) ----
// Per render vertex of the body, 0..1, as the attribute hairShade (0: none; a geometry without it reads 0). The hair's points
// (its cards', and the long fur's: the curls', the afro's) splatted into a grid of HS_CELL round the head; each vertex of
// the head and the neck adds up what lies over it along its normal, from HS_STEPS. The forehead under a fringe, the temples,
// the nape under long hair darker: the hair sits on the head instead of floating over it. Made once per shape, given way
const HS_CELL = 0.01, HS_STEPS = [0.004, 0.009, 0.015, 0.022, 0.03], HS_K = 0.09, HS_DARK = 0.5;   // (HS_DARK: how much darker at most)
export function* hairShadeSteps(bodyGeo, fitted, look, ground, neckY, late = () => false) {
  const pts = [];
  for (const f of fitted) if (f.kind === 'ownhair' && f.s) for (let i = 0; i < f.v.length; i += 3) pts.push(f.v[i] * M, (f.v[i + 1] - ground) * M, f.v[i + 2] * M, 1);
  const pos = bodyGeo.attributes.position, nor = bodyGeo.attributes.normal, sc = bodyGeo.attributes.scalp, nv = pos.count;
  const H = SHELLS && SHELL_HAIR[hairStyleOf(look)], L = H ? H.L[0] + (H.L[1] - H.L[0]) * growOf(look) : 0;
  if (L >= 0.01 && sc) for (let i = 0; i < nv; i++) {
    const w = sc.getX(i);
    if (w > 0.3) for (const k of [0.3, 0.65, 1]) pts.push(pos.getX(i) + nor.getX(i) * L * k, pos.getY(i) + nor.getY(i) * L * k, pos.getZ(i) + nor.getZ(i) * L * k, w * 2);
  }
  if (!pts.length) return null;
  if (late()) yield;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < pts.length; i += 4) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], pts[i + c]); hi[c] = Math.max(hi[c], pts[i + c]); }
  for (let c = 0; c < 3; c++) { lo[c] -= 0.04; hi[c] += 0.04; }
  const nx = Math.ceil((hi[0] - lo[0]) / HS_CELL), ny = Math.ceil((hi[1] - lo[1]) / HS_CELL), nz = Math.ceil((hi[2] - lo[2]) / HS_CELL);
  if (nx * ny * nz > 4e6) return null;
  const G = new Float32Array(nx * ny * nz);
  // (each point over its eight cells, by how near: a smooth density, no steps of a centimetre)
  for (let i = 0; i < pts.length; i += 4) {
    if ((i & 32767) === 0 && late()) yield;
    const x = (pts[i] - lo[0]) / HS_CELL - 0.5, y = (pts[i + 1] - lo[1]) / HS_CELL - 0.5, z = (pts[i + 2] - lo[2]) / HS_CELL - 0.5;
    const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z), fx = x - x0, fy = y - y0, fz = z - z0, w = pts[i + 3];
    for (let c = 0; c < 8; c++) {
      const X = x0 + (c & 1), Y = y0 + ((c >> 1) & 1), Z = z0 + (c >> 2);
      if (X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz) continue;
      G[(Z * ny + Y) * nx + X] += w * (c & 1 ? fx : 1 - fx) * ((c >> 1) & 1 ? fy : 1 - fy) * (c >> 2 ? fz : 1 - fz);
    }
  }
  const out = new Uint8Array(nv), at = (x, y, z) => {
    const X = Math.floor((x - lo[0]) / HS_CELL), Y = Math.floor((y - lo[1]) / HS_CELL), Z = Math.floor((z - lo[2]) / HS_CELL);
    return X < 0 || Y < 0 || Z < 0 || X >= nx || Y >= ny || Z >= nz ? 0 : G[(Z * ny + Y) * nx + X];
  };
  let any = 0;
  for (let i = 0; i < nv; i++) {
    if ((i & 2047) === 0 && late()) yield;
    const y = pos.getY(i);
    if (y < neckY - 0.03) continue;
    const x = pos.getX(i), z = pos.getZ(i), a = nor.getX(i), b = nor.getY(i), c = nor.getZ(i);
    let sum = 0;
    for (const t of HS_STEPS) sum += at(x + a * t, y + b * t, z + c * t);
    const k = 1 - Math.exp(-HS_K * sum);
    if (k > 0.01) { out[i] = Math.round(k * 255); any = 1; }
  }
  return any ? new THREE.BufferAttribute(out, 1, true) : null;
}
// The skin's shader (person.js skinMaterial, the creator's too): its colour and its shine darker under the hair
export function hairShadeShader(sh) {
  if (!HAIR2) return;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float hairShade; varying float vHairShade;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHairShade = hairShade;');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHairShade;')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
diffuseColor.rgb *= 1.0 - ${HS_DARK.toFixed(2)} * vHairShade;   // (the hair's shade, batch 3)`)
    // (the scalp's paint and the stubble made of dots a texel each: where a dot is under a pixel, its mean, not a speckle)
    .replace('float sk = smoothstep(0.05, 0.85, vScalp) * mix(0.55 + 0.45 * sn, 1.0, smoothstep(0.5, 0.95, vScalp));', 'sn = mix(sn, 0.5, smoothstep(0.6, 1.6, length(fwidth(vMapUv * vec2(3200.0, 1300.0)))));\nfloat sk = smoothstep(0.05, 0.85, vScalp) * mix(0.55 + 0.45 * sn, 1.0, smoothstep(0.5, 0.95, vScalp));')
    .replace('float hn = fract(sin(dot(floor(hu), vec2(12.9898, 78.233))) * 43758.5453);', 'float hn = fract(sin(dot(floor(hu), vec2(12.9898, 78.233))) * 43758.5453), hnFar = smoothstep(0.6, 1.6, length(fwidth(hu)));')
    .replace('smoothstep(1.0 - 0.7 * bz, 1.0 - 0.5 * bz, hn) * 0.55);', 'mix(smoothstep(1.0 - 0.7 * bz, 1.0 - 0.5 * bz, hn), 0.6 * bz, hnFar) * 0.55);')   // (0.6 bz: that step's mean)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
material.specularColor *= 1.0 - 0.7 * vHairShade; material.specularF90 *= 1.0 - 0.7 * vHairShade;`);
}

// ---- The middle level's hair (batch 3, ingame.js lowMaterial): its vertices have lc.a -2 (painted on the body, cards)
// or -3 (the curls' hull, a sheet: its inside in shade as the robe's -1). On those pixels only: strands, running down,
// fading where they would be under a pixel; and a band of the sun's light along them (Kajiya-Kay, once a pixel, the
// way being the world's down along the surface), as strong as the light that reaches it directly (shade, porch, night)
export const LOW_HAIR = -2, LOW_HULL = -3;
export function lowHairShader(sh) {
  if (!HAIR2) return;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n#ifdef HAIR2\nvarying vec3 vHairP;\n#endif')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef HAIR2\nvHairP = position;\n#endif');
  sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n#ifdef HAIR2\nvarying vec3 vHairP;\nfloat hairW = 0.0;\n#endif')
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#ifdef HAIR2
hairW = clamp(-vLc.a - 1.0, 0.0, 1.0);
if (hairW > 0.0) {
  float hu = atan(vHairP.x, vHairP.z) * 34.0 + vHairP.y * 3.0, hf = floor(hu);
  float hs = mix(fract(sin(hf * 12.9898) * 43758.5453), fract(sin((hf + 1.0) * 12.9898) * 43758.5453), smoothstep(0.0, 1.0, fract(hu)));
  diffuseColor.rgb *= 1.0 + (hs - 0.5) * 0.36 * hairW * (1.0 - smoothstep(0.35, 0.9, fwidth(hu)));
}
#endif`)
    .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#if defined( HAIR2 ) && NUM_DIR_LIGHTS > 0
if (hairW > 0.0) {
  vec3 dv = (viewMatrix * vec4(0.0, -1.0, 0.0, 0.0)).xyz, Tl = normalize(dv - geometryNormal * dot(dv, geometryNormal) + vec3(0.0, 1e-4, 0.0));
  float tl = dot(normalize(Tl - geometryNormal * 0.1), normalize(directionalLights[0].direction + geometryViewDir));
  float lumD = dot(material.diffuseColor, vec3(0.2126, 0.7152, 0.0722)), lit = PI * dot(reflectedLight.directDiffuse, vec3(0.2126, 0.7152, 0.0722)) / max(lumD, 0.02);
  reflectedLight.directSpecular += hairW * lit * 0.09 * pow(max(0.0, 1.0 - tl * tl), 28.0) * min(material.diffuseColor * 3.0 + 0.05, vec3(0.6));   // (narrow and of the hair's colour: wide and white it read as a bald crown)
}
#endif`);
}
