// The tattoos of the body (tattoos.js says what each is): drawn by the skin's one shader (person.js), with uniforms only, never a
// program of their own. Each is laid on the body as a sheet rolled round the limb, or bent over the chest or the back: where it is
// comes from the body's own vertices, always the same ones of MakeHuman's mesh, so it follows any build and any pose; and it is
// measured in metres over the skin, not in the photo's uv, whose seams (inside of the arms, the sides) would cut it and whose
// islands would stretch it. The drawings are one small texture made here by code the first time somebody has a tattoo (DRAW:
// red the lines, green the shading), 2.7 MB; until then, one of one pixel.
//
//   INK_GLSL                  the shader's part: vec3 inked(vec3 colour)
//   inkUniforms()             its uniforms, with none on
//   setInk(U, geometry, D, list, scale)   puts a look's tattoos on them (frames worked out once per geometry)
//   inkAt(frames, x, y, z, nx, ny, nz)    for the middle distance (ingame.js): the mean ink there, [r, g, b] to multiply by, or null
//   drawInk(g, design, size, colour)      one design on a flat canvas (the menu's little picture and the test sheets)
import * as THREE from 'three';
import { DESIGNS, PLACES, INKS, BANDS, MAX_INKS } from '../../tattoos.js';
import { apagada } from '../../opciones.js';

const CELL = 204, COLS = 5, SIDE = 1024, PAD = 10, IN = CELL - PAD * 2;

// ---------- the drawings ----------
// On a square from -1 to 1 (y down, as a canvas): L draws the lines, S the shading, both in white (how much ink). The line's
// width is the needle's: fine (0.028) or bold (0.05)
const FINE = 0.03, BOLD = 0.052;
const path = (g, pts, close) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); };
const curve = (g, d) => new Path2D(d);
const line = (g, d, w = FINE) => { g.lineWidth = w; g.stroke(curve(g, d)); };
const fill = (g, d, a = 1) => { g.globalAlpha = a; g.fill(curve(g, d)); g.globalAlpha = 1; };
const dot = (g, x, y, r, a = 1) => { g.globalAlpha = a; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.globalAlpha = 1; };
const ring = (g, x, y, r, w = FINE) => { g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); };
const turned = (g, a, f) => { g.save(); g.rotate(a); f(); g.restore(); };
const both = (g, f) => { f(); g.save(); g.scale(-1, 1); f(); g.restore(); };
const at = (g, x, y, a, k, f) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); f(); g.restore(); };
// (a leaf from the origin up, 1 long: its edge, its vein and half of it in shade)
const leaf = (L, S, x, y, a, k) => {
  at(L, x, y, a, k, () => { line(L, 'M0 0 C-.34 -.3 -.3 -.75 0 -1 C.3 -.75 .34 -.3 0 0', FINE / k); line(L, 'M0 0 L0 -.8', FINE * 0.7 / k); });
  at(S, x, y, a, k, () => fill(S, 'M0 0 C-.34 -.3 -.3 -.75 0 -1 Z', 0.6));
};
// (dots that thin out: the tattooist's shading by points)
const stipple = (S, n, f, r = 0.013) => { let s = 11; const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; for (let i = 0; i < n; i++) { const p = f(rnd(), rnd()); if (p) dot(S, p[0], p[1], r, 0.9); } };

const DRAW = {
  swallow(L, S) {
    const body = 'M-.1 -.36 C.06 -.5 .22 -.44 .24 -.3 C.26 -.08 .1 .16 -.06 .34 C-.16 .1 -.2 -.18 -.1 -.36 Z';
    const w1 = 'M.2 -.2 C.4 -.5 .66 -.72 .94 -.8 C.84 -.5 .62 -.16 .2 .04 Z', w2 = 'M-.14 -.2 C-.36 -.3 -.66 -.28 -.94 -.1 C-.66 0 -.36 .06 -.12 .04 Z';
    fill(S, body, 0.75); fill(S, w1, 0.6); fill(S, w2, 0.6);
    for (const d of [body, w1, w2]) line(L, d, 0.036);
    for (let i = 0; i < 4; i++) { line(L, `M${0.3 + i * 0.13} ${-0.08 - i * 0.13} L${0.36 + i * 0.14} ${-0.36 - i * 0.1}`); line(L, `M${-0.28 - i * 0.14} ${0.02 - i * 0.02} L${-0.34 - i * 0.12} ${-0.2 + i * 0.02}`); }
    fill(L, 'M-.07 .3 C-.1 .5 -.26 .74 -.42 .9 C-.3 .62 -.22 .42 -.14 .24 Z'); fill(L, 'M-.05 .32 C.02 .54 .04 .78 -.04 .98 C-.1 .7 -.12 .5 -.12 .3 Z');
    fill(L, 'M.08 -.46 L.2 -.62 L.18 -.42 Z'); dot(L, 0.1, -0.36, 0.03);
  },
  anchor(L, S) {
    ring(L, 0, -0.72, 0.13, BOLD); line(L, 'M0 -.58 L0 .78', 0.085); line(L, 'M-.36 -.4 L.36 -.4', 0.075); dot(L, -0.36, -0.4, 0.055); dot(L, 0.36, -0.4, 0.055);
    line(L, 'M-.62 .28 C-.54 .64 -.28 .82 0 .84 C.28 .82 .54 .64 .62 .28', 0.085);
    both(L, () => fill(L, 'M.62 .12 L.8 .44 L.46 .4 Z'));
    line(L, 'M.1 -.66 C.5 -.6 .5 -.2 .08 -.12 C-.4 0 -.36 .3 .08 .34 C.42 .4 .36 .6 .2 .66', 0.04);
    S.lineWidth = 0.1; S.globalAlpha = 0.5; S.stroke(new Path2D('M.1 -.66 C.5 -.6 .5 -.2 .08 -.12 C-.4 0 -.36 .3 .08 .34')); S.globalAlpha = 1;
  },
  compass(L, S) {
    ring(L, 0, 0, 0.66, 0.04); ring(L, 0, 0, 0.56); ring(L, 0, 0, 0.16);
    for (let i = 0; i < 32; i++) turned(L, i * Math.PI / 16, () => line(L, `M0 -.56 L0 ${i % 4 ? -0.6 : -0.64}`, 0.018));
    for (let i = 0; i < 4; i++) turned(L, Math.PI / 4 + i * Math.PI / 2, () => { line(L, 'M0 -.5 L.1 -.1 L0 0 L-.1 -.1 Z'); fill(L, 'M0 -.5 L.1 -.1 L0 0 Z', 0.85); });
    for (let i = 0; i < 4; i++) turned(L, i * Math.PI / 2, () => { L.save(); L.globalCompositeOperation = 'destination-out'; fill(L, 'M0 -.94 L.14 -.14 L0 0 L-.14 -.14 Z'); L.restore(); line(L, 'M0 -.94 L.14 -.14 L0 0 L-.14 -.14 Z', 0.034); fill(L, 'M0 -.94 L.14 -.14 L0 0 Z'); });
    dot(S, 0, 0, 0.56, 0.22);
  },
  rose(L, S) {
    // (the petals one over another, from the back: each rubs out what it covers)
    const petal = (d, a) => { for (const g of [L, S]) { g.save(); g.globalCompositeOperation = 'destination-out'; fill(g, d); g.restore(); } fill(S, d, a); line(L, d, 0.034); };
    line(L, 'M0 .06 C.08 .4 .02 .7 -.1 .96', 0.042); leaf(L, S, 0.05, 0.5, 1.15, 0.44); leaf(L, S, 0.02, 0.66, -1.2, 0.42);
    const side = 'M0 .1 C-.42 .22 -.76 0 -.7 -.34 C-.68 -.5 -.54 -.6 -.4 -.56 C-.3 -.3 -.2 -.1 0 .1 Z';
    both(L, () => line(L, side, 0.034)); both(S, () => fill(S, side, 0.55));
    petal('M-.42 -.5 C-.42 -.84 -.12 -.98 .04 -.88 C.28 -.98 .5 -.76 .42 -.48 C.2 -.3 -.2 -.3 -.42 -.5 Z', 0.4);
    petal('M-.27 -.44 C-.28 -.72 .26 -.74 .27 -.44 C.26 -.22 .08 -.12 -.02 -.12 C-.14 -.14 -.27 -.26 -.27 -.44 Z', 0.75);
    line(L, 'M-.15 -.46 C-.13 -.62 .15 -.63 .15 -.46 C.14 -.34 -.04 -.33 -.05 -.43 C-.04 -.51 .05 -.52 .07 -.45', 0.032);
    petal('M0 .12 C-.3 .12 -.48 -.12 -.43 -.42 C-.28 -.46 -.14 -.34 -.05 -.2 C.02 -.08 .04 .02 0 .12 Z', 0.3);
    petal('M0 .12 C.3 .14 .5 -.12 .43 -.42 C.24 -.46 .04 -.32 -.1 -.12 C-.1 0 -.06 .08 0 .12 Z', 0.35);
    line(L, 'M.34 -.3 C.3 -.12 .2 0 .08 .05 M-.34 -.3 C-.32 -.16 -.24 -.04 -.14 .02', 0.02); line(L, 'M.05 .34 L.13 .3 M-.02 .78 L-.12 .74', 0.036);
  },
  sprig(L, S) {
    line(L, 'M-.1 .96 C.04 .5 .06 0 0 -.56', 0.04);
    [[-0.06, 0.72, -1, 0.42], [0.02, 0.56, 0.95, 0.46], [0.03, 0.32, -0.95, 0.5], [0.05, 0.14, 0.9, 0.5], [0.04, -0.1, -0.85, 0.46], [0.04, -0.28, 0.8, 0.42], [0, -0.52, 0.02, 0.44]].forEach(a => leaf(L, S, ...a));
  },
  wheat(L, S) {
    line(L, 'M-.2 .98 C-.06 .5 0 .2 0 -.5', 0.036);
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const y = 0.22 - i * 0.16; at(L, 0, y, s * 0.5, 1, () => line(L, 'M0 0 C-.1 -.08 -.1 -.2 0 -.28 C.1 -.2 .1 -.08 0 0', 0.03)); at(S, 0, y, s * 0.5, 1, () => fill(S, 'M0 0 C-.1 -.08 -.1 -.2 0 -.28 Z', 0.7)); at(L, 0, y, s * 0.36, 1, () => line(L, 'M.02 -.28 L.06 -.6', 0.016)); }
    line(L, 'M0 -.5 L0 -.98', 0.016); line(L, 'M-.1 .6 C.1 .5 .3 .5 .5 .66', 0.03);
  },
  mountain(L, S) {
    ring(L, 0, 0, 0.9, 0.036); L.save(); S.save(); for (const g of [L, S]) { g.beginPath(); g.arc(0, 0, 0.88, 0, 7); g.clip(); }
    line(L, 'M-.95 .3 L-.42 -.4 L-.2 -.12 L.14 -.6 L.95 .4', 0.04); line(L, 'M-.56 -.22 L-.42 -.14 L-.32 -.24 M-.02 -.38 L.1 -.26 L.2 -.36 L.32 -.36');
    fill(S, 'M.14 -.6 L.95 .4 L.3 .4 L.2 -.2 Z', 0.7); fill(S, 'M-.42 -.4 L-.2 -.12 L.02 .34 L-.3 .34 Z', 0.6); ring(L, -0.42, -0.62, 0.12);
    for (const [x, y, k] of [[-0.6, 0.6, 0.42], [-0.34, 0.66, 0.36], [0.42, 0.62, 0.44], [0.66, 0.6, 0.34]]) at(L, x, y, 0, k, () => { fill(L, 'M0 -1 L.22 -.6 L.1 -.62 L.34 -.2 L.16 -.24 L.44 .2 L-.44 .2 L-.16 -.24 L-.34 -.2 L-.1 -.62 L-.22 -.6 Z'); });
    line(L, 'M-.9 .76 C-.4 .62 .3 .8 .9 .72', 0.03); L.restore(); S.restore();
  },
  wave(L, S) {
    line(L, 'M-.96 .34 C-.6 .34 -.5 -.6 .12 -.62 C.5 -.62 .66 -.28 .44 -.1 C.5 -.34 .24 -.4 .1 -.26 C-.14 -.02 .1 .34 .96 .34', 0.045);
    fill(S, 'M-.96 .34 C-.6 .34 -.5 -.6 .12 -.62 C-.1 -.4 -.2 0 .3 .3 Z', 0.55);
    for (const k of [0.16, 0.3]) line(L, `M${-0.62 + k} .32 C${-0.44 + k} .1 ${-0.4 + k} -.26 ${-0.04 + k * 0.6} ${-0.48 + k * 0.4}`, 0.024);
    line(L, 'M-.9 .52 C-.6 .42 -.5 .62 -.2 .52 C.1 .42 .2 .62 .5 .52 C.64 .48 .76 .5 .9 .54'); line(L, 'M-.6 .7 C-.4 .62 -.3 .78 -.04 .7 C.2 .62 .3 .78 .6 .7'); dot(L, 0.62, -0.4, 0.035); dot(L, 0.74, -0.22, 0.025); dot(L, 0.56, -0.58, 0.022);
  },
  sunmoon(L, S) {
    ring(L, 0, 0, 0.44, 0.04); for (let i = 0; i < 16; i++) turned(L, i * Math.PI / 8, () => (i % 2 ? line(L, 'M0 -.54 L0 -.72') : (line(L, 'M-.07 -.5 L0 -.94 L.07 -.5 Z'), fill(L, 'M0 -.94 L.07 -.5 L0 -.5 Z'))));
    const moon = 'M.1 -.4 C-.5 -.36 -.5 .36 .1 .4 C-.16 .24 -.16 -.24 .1 -.4 Z'; fill(S, moon, 0.8); line(L, moon, 0.034); dot(L, 0.2, -0.12, 0.03); dot(L, 0.28, 0.1, 0.022); dot(L, 0.12, 0.14, 0.018);
  },
  feather(L, S) {
    const v = 'M.42 -.94 C.06 -.84 -.3 -.5 -.36 -.02 C-.38 .16 -.34 .34 -.26 .46 C.1 .4 .4 .06 .48 -.36 C.52 -.6 .5 -.8 .42 -.94 Z';
    line(L, v, 0.034); line(L, 'M.42 -.94 C.2 -.4 -.1 .1 -.5 .94', 0.04); fill(S, 'M.42 -.94 C.2 -.4 -.06 .02 -.26 .46 C.1 .4 .4 .06 .48 -.36 C.52 -.6 .5 -.8 .42 -.94 Z', 0.6);
    for (let i = 0; i < 9; i++) { const k = i / 9, x = 0.34 - k * 0.5, y = -0.72 + k * 1.02; line(L, `M${x} ${y} L${x - 0.24 + k * 0.1} ${y - 0.0}`, 0.02); line(L, `M${x} ${y} L${x + 0.14 + 0.1 * Math.sin(k * 3)} ${y - 0.2}`, 0.02); }
  },
  snake(L, S) {
    const d = 'M-.04 .94 C-.5 .78 -.5 .46 -.06 .36 C.5 .24 .56 -.1 .06 -.18 C-.4 -.26 -.42 -.58 -.04 -.64';
    L.lineCap = S.lineCap = 'round'; line(L, d, 0.2); L.save(); L.globalCompositeOperation = 'destination-out'; line(L, d, 0.135); L.restore(); S.setLineDash([0.05, 0.05]); line(S, d, 0.13); S.setLineDash([]);
    L.save(); L.globalCompositeOperation = 'destination-out'; fill(L, 'M-.14 -.74 C0 -.8 .24 -.78 .3 -.62 C.24 -.5 0 -.48 -.12 -.54 Z'); L.restore();
    line(L, 'M-.14 -.74 C0 -.8 .24 -.78 .3 -.62 C.24 -.5 0 -.48 -.12 -.54', 0.036); dot(L, 0.12, -0.66, 0.03); line(L, 'M.3 -.62 L.46 -.6 L.56 -.68 M.46 -.6 L.56 -.52', 0.022);
  },
  mandala(L, S) {
    ring(L, 0, 0, 0.1); dot(L, 0, 0, 0.04);
    for (let i = 0; i < 8; i++) turned(L, i * Math.PI / 4, () => { line(L, 'M0 -.1 C-.14 -.2 -.12 -.34 0 -.44 C.12 -.34 .14 -.2 0 -.1'); line(L, 'M0 -.2 L0 -.34', 0.02); });
    for (let i = 0; i < 8; i++) turned(S, i * Math.PI / 4, () => fill(S, 'M0 -.1 C-.14 -.2 -.12 -.34 0 -.44 Z', 0.6));
    ring(L, 0, 0, 0.5); for (let i = 0; i < 16; i++) turned(L, (i + 0.5) * Math.PI / 8, () => line(L, 'M-.1 -.5 C-.08 -.68 -.04 -.74 0 -.8 C.04 -.74 .08 -.68 .1 -.5'));
    for (let i = 0; i < 16; i++) { turned(S, (i + 0.5) * Math.PI / 8, () => fill(S, 'M-.1 -.5 C-.08 -.68 -.04 -.74 0 -.8 L0 -.5 Z', 0.55)); turned(L, i * Math.PI / 8, () => dot(L, 0, -0.86, 0.028)); }
  },
  key(L, S) {
    for (const [x, y] of [[0, -0.76], [-0.17, -0.5], [0.17, -0.5]]) ring(L, x, y, 0.15, BOLD); dot(S, 0, -0.6, 0.12, 0.7);
    line(L, 'M0 -.42 L0 .86', 0.1); line(L, 'M-.12 -.3 L.12 -.3 M-.1 -.2 L.1 -.2', 0.045);
    fill(L, 'M.04 .46 L.34 .46 L.34 .84 L.24 .84 L.24 .7 L.18 .7 L.18 .84 L.04 .84 Z'); leaf(L, S, -0.04, 0.4, -0.7, 0.46); leaf(L, S, -0.03, 0.12, -0.8, 0.36); leaf(L, S, 0.04, 0.2, 0.8, 0.36);
  },
  lighthouse(L, S) {
    const t = 'M-.17 -.36 L.17 -.36 L.28 .56 L-.28 .56 Z'; line(L, t, 0.036); line(L, 'M-.22 -.36 L.22 -.36 M-.13 -.36 L-.13 -.6 L.13 -.6 L.13 -.36', 0.036); fill(L, 'M-.18 -.6 L0 -.84 L.18 -.6 Z');
    fill(S, 'M-.2 -.12 L.2 -.12 L.225 .12 L-.225 .12 Z'); fill(S, 'M-.245 .34 L.245 .34 L.27 .56 L-.27 .56 Z'); fill(S, 'M.04 -.36 L.17 -.36 L.28 .56 L.1 .56 Z', 0.4); dot(L, 0, -0.48, 0.05);
    both(L, () => line(L, 'M.24 -.5 L.9 -.66 M.24 -.46 L.8 -.46 M.24 -.42 L.9 -.26', 0.022));
    line(L, 'M-.7 .58 C-.5 .5 -.4 .5 -.28 .56 L.28 .56 C.44 .5 .56 .52 .72 .6', 0.036); line(L, 'M-.92 .74 C-.7 .64 -.56 .84 -.3 .74 C-.06 .64 .08 .84 .32 .74 C.56 .64 .7 .84 .92 .74'); line(L, 'M-.56 .9 C-.36 .82 -.2 .98 .04 .9 C.26 .82 .4 .98 .6 .9');
  },
  trout(L, S) {
    const b = 'M-.82 -.02 C-.56 -.34 -.06 -.42 .5 -.1 L.56 .02 C.1 .34 -.5 .34 -.82 -.02 Z'; line(L, b, 0.038); fill(S, 'M-.82 -.02 C-.56 -.34 -.06 -.42 .5 -.1 L.5 -.04 C0 -.16 -.5 -.14 -.82 -.02 Z', 0.75);
    line(L, 'M.5 -.1 C.62 -.2 .78 -.36 .94 -.36 C.86 -.14 .86 .1 .94 .3 C.78 .28 .64 .16 .56 .02', 0.036); fill(S, 'M.56 -.06 L.9 -.3 L.86 0 L.9 .24 Z', 0.5); line(L, 'M-.18 -.34 C-.08 -.54 .1 -.54 .16 -.48 L.12 -.28 M-.24 .24 L-.12 .42 L-.04 .24 M.2 .2 L.3 .34 L.34 .14', 0.032);
    line(L, 'M-.54 -.2 C-.46 -.06 -.48 .1 -.56 .18'); dot(L, -0.66, -0.05, 0.04);
    for (const [x, y] of [[-0.34, -0.1], [-0.16, -0.18], [0, -0.08], [0.18, -0.14], [-0.22, 0.04], [0.34, -0.04], [0.08, 0.06]]) dot(L, x, y, 0.026); line(L, 'M-.8 .02 L-.66 .04', 0.024);
  },
  moth(L, S) {
    const up = 'M.06 -.3 C.3 -.66 .7 -.74 .96 -.62 C.92 -.3 .66 .04 .08 .02 Z', dn = 'M.08 .04 C.5 .04 .74 .22 .66 .52 C.6 .72 .36 .72 .08 .24 Z';
    both(L, () => { line(L, up, 0.036); line(L, dn, 0.036); line(L, 'M.1 -.2 C.4 -.3 .66 -.5 .9 -.58 M.1 -.06 C.4 -.1 .66 -.24 .82 -.36 M.12 .12 C.34 .2 .5 .36 .56 .56', 0.02); ring(L, 0.56, -0.38, 0.09); dot(L, 0.56, -0.38, 0.04); dot(L, 0.44, 0.34, 0.05); line(L, 'M.02 -.42 C.06 -.6 .16 -.72 .28 -.78', 0.024); });
    both(S, () => { fill(S, up, 0.4); fill(S, dn, 0.55); fill(S, 'M.96 -.62 C.92 -.3 .66 .04 .4 .02 C.64 -.1 .8 -.34 .84 -.6 Z', 0.6); });
    fill(L, 'M0 -.44 C.1 -.4 .1 -.26 .07 -.1 C.1 .14 .06 .44 0 .6 C-.06 .44 -.1 .14 -.07 -.1 C-.1 -.26 -.1 -.4 0 -.44 Z');
  },
  // (the two bands repeat across: what leaves by one side comes in by the other)
  braid(L, S) {
    line(L, 'M-1.2 -.4 L1.2 -.4 M-1.2 .4 L1.2 .4', 0.045);
    const a = k => { let d = ''; for (let i = 0; i <= 48; i++) { const x = -1.2 + i * 0.05; d += `${i ? 'L' : 'M'}${x.toFixed(3)} ${(0.22 * Math.sin(Math.PI * 2 * x + k)).toFixed(3)} `; } return d; };
    line(L, a(0), 0.17); L.save(); L.globalCompositeOperation = 'destination-out'; line(L, a(0), 0.1); line(L, a(Math.PI), 0.21); L.restore();
    L.save(); L.globalCompositeOperation = 'source-over'; line(L, a(Math.PI), 0.17); L.globalCompositeOperation = 'destination-out'; line(L, a(Math.PI), 0.1); L.restore();
    S.globalAlpha = 0.55; line(S, a(Math.PI), 0.08); S.globalAlpha = 1;
  },
  leaf_band(L, S) {
    line(L, 'M-1.2 0 L1.2 0', 0.04);
    for (let i = -3; i <= 2; i++) { const x = i * 0.5 + 0.05; leaf(L, S, x, 0, 0.75, 0.46); leaf(L, S, x + 0.25, 0, Math.PI - 0.75, 0.46); dot(L, x - 0.1, -0.24, 0.028); dot(L, x + 0.15, 0.24, 0.028); }
  },
};

function cellOf(design, px = CELL, pad = PAD) {
  const out = [];
  for (let k = 0; k < 2; k++) {
    const c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    const s = (px - pad * 2) / 2;
    g.setTransform(s, 0, 0, s, px / 2, px / 2);
    out.push(g);
  }
  DRAW[design](out[0], out[1]);
  return out;
}
// The sheet: two channels, the lines and the shading, with its small versions (the far ones, and the softness of old ink)
let sheet = null;
const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.needsUpdate = true;
export function inkSheet() {
  if (sheet) return sheet;
  const px = new Uint8Array(SIDE * SIDE * 2);
  DESIGNS.forEach((id, i) => {
    const [L, S] = cellOf(id).map(g => g.getImageData(0, 0, CELL, CELL).data), x0 = (i % COLS) * CELL, y0 = Math.floor(i / COLS) * CELL;
    for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) { const a = ((y0 + y) * SIDE + x0 + x) * 2, b = (y * CELL + x) * 4 + 3; px[a] = L[b]; px[a + 1] = S[b]; }
  });
  sheet = new THREE.DataTexture(px, SIDE, SIDE, THREE.RGFormat);
  Object.assign(sheet, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 1, needsUpdate: true });
  return sheet;
}
// One design, flat: its ink on a clear canvas of size × size
export function drawInk(canvas, design, colour = '#23282b') {
  const n = canvas.width, [L, S] = cellOf(design, n, Math.round(n * 0.05)), g = canvas.getContext('2d');
  g.clearRect(0, 0, n, n);
  g.globalAlpha = 0.5; g.drawImage(S.canvas, 0, 0); g.globalAlpha = 1; g.drawImage(L.canvas, 0, 0);
  g.globalCompositeOperation = 'source-in'; g.fillStyle = colour; g.fillRect(0, 0, n, n); g.globalCompositeOperation = 'source-over';
}

// ---------- the shader ----------
export const inkUniforms = () => ({
  inkMap: { value: blank }, inkN: { value: 0 },
  ...Object.fromEntries(['inkA', 'inkB', 'inkC', 'inkD', 'inkE'].map(k => [k, { value: Array.from({ length: MAX_INKS }, () => new THREE.Vector4()) }])),
});
// inkA: the middle of the roll and its radius; inkB: up along it and half the drawing's height; inkC: out, and its cell (+ 100: a
// band); inkD: the ink's colour and the stage; inkE: the turn (cosine, sine), how far in and out of the roll it reaches, and the
// mirror (-1) or a band's repeats. vObj is the body at rest, in metres
const INK_DRAWN = !apagada('tatuajes');   // (?tatuajes=0: the skin's program as it was before them, word for word but for one empty function)
export const INK_GLSL = !INK_DRAWN ? 'vec3 inked(vec3 col) { return col; }' : `
uniform sampler2D inkMap; uniform float inkN; uniform vec4 inkA[${MAX_INKS}], inkB[${MAX_INKS}], inkC[${MAX_INKS}], inkD[${MAX_INKS}], inkE[${MAX_INKS}];
vec3 inked(vec3 col) {
  if (inkN < 0.5) return col;
  vec3 ax = dFdx(vObj), ay = dFdy(vObj), face = normalize(cross(ax, ay)) * (gl_FrontFacing ? 1.0 : -1.0);   // (which way this bit of skin looks, at rest)
  float px = max(length(ax), length(ay));
  for (int i = 0; i < ${MAX_INKS}; i++) {
    if (float(i) + 0.5 > inkN) break;
    vec3 q = vObj - inkA[i].xyz, up = inkB[i].xyz, n = inkC[i].xyz;
    float hs = inkB[i].w, h = dot(q, up);
    if (abs(h) > hs * 1.45) continue;
    float x = dot(q, cross(up, n)), z = dot(q, n);
    if (abs(length(vec2(x, z)) - inkA[i].w) > inkE[i].z) continue;
    if (dot(face, q - up * h) < 0.0) continue;   // (skin that looks at the limb and not out from it: the side that the arm hangs by)
    float th = atan(x, z), cell = inkC[i].w;
    vec2 p = vec2(th * inkA[i].w, -h) / hs;
    if (cell > 99.5) { cell -= 100.0; p.x = fract(th * 0.15915494 * inkE[i].w + 0.5) * 2.0 - 1.0; }
    else { p = vec2(p.x * inkE[i].x + p.y * inkE[i].y, p.y * inkE[i].x - p.x * inkE[i].y); p.x *= inkE[i].w; }
    if (max(abs(p.x), abs(p.y)) > 0.995) continue;
    vec2 uv = (vec2(mod(cell, ${COLS}.0), floor(cell / ${COLS}.0)) * ${CELL}.0 + ${CELL / 2}.0 + p * ${IN / 2}.0) / ${SIDE}.0;
    float old = inkD[i].w, lod = max(log2(px * ${IN / 2}.0 / hs + 1e-6), 0.35 + 0.95 * max(old - 1.0, 0.0));   // (never sharp: the ink lies under the skin, and spreads with time)
    vec2 t = textureLod(inkMap, uv, lod).rg;
    float d = clamp(t.r * 1.45 + t.g * 0.62, 0.0, 1.0) * (0.95 - 0.17 * max(old - 1.0, 0.0));
    if (old < 0.5) {   // (fresh, two days: the skin red and a little swollen round the lines)
      float halo = textureLod(inkMap, uv, max(lod, 4.0)).r;
      col *= mix(vec3(1.0), vec3(1.1, 0.66, 0.62), min(1.0, halo * 1.7));
    }
    vec3 ink = mix(inkD[i].rgb, vec3(0.19, 0.25, 0.265), max(old - 1.0, 0.0) * 0.4);
    // (a filter over the light that the skin gives back, and over it the thin veil of the skin's outer layer)
    col = mix(col, col * ink + col * 0.05 + vec3(0.0035, 0.004, 0.0045), d);
  }
  return col;
}
`;

// ---------- where each place is on the body ----------
const len = a => Math.hypot(a[0], a[1], a[2]) || 1, sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = a => { const l = len(a); return [a[0] / l, a[1] / l, a[2] / l]; }, flat = (a, n) => { const k = dot3(a, n); return unit([a[0] - n[0] * k, a[1] - n[1] * k, a[2] - n[2] * k]); };
// Limbs: between two joints of MakeHuman's base (t of the way), and which way out (its base stands in an A, palms to the ground);
// the rest: a point of the base (decimetres, its left side) and how round the skin is there (radius, metres)
const LIMB = { arm: ['shoulder', 'elbow', 0.5, [0.75, 0.6, 0.45]], forearm: ['elbow', 'hand', 0.46, [0.8, 0.55, 0.15]], forearm_in: ['elbow', 'hand', 0.46, [-0.8, -0.45, 0.35]], calf: ['knee', 'ankle', 0.3, [0.45, 0, -0.9]] };
const SPOT = { shoulder: [[2.05, 5.0, 0.2], [1, 0.35, 0.25], 0.058, 0.35], hand: [null, null, 0.07, 0.3], chest: [[0.85, 4.75, 1.3], [0.15, 0.3, 1], 0.17, 0.4], back: [[0, 4.3, -1.2], [0, 0.1, -1], 0.42, 0.7], blade: [[0.85, 4.55, -1.1], [0.1, 0.1, -1], 0.24, 0.45], nape: [[0, 5.85, -0.6], [0, 0.1, -1], 0.06, 0.28], neck: [[0.6, 6.2, 0.25], [1, 0.1, 0.1], 0.058, 0.28] };
const jointOf = (D, name) => { const ids = D.head.joints[name], p = [0, 0, 0]; for (const i of ids) for (let k = 0; k < 3; k++) p[k] += D.pos[i * 3 + k] / ids.length; return p; };
let sets = null, setsOf = null;
// Which vertices say where a place is, chosen once on the base body: a limb's, its two rings (above and below) and the ones facing
// out; a spot's, its patch of skin and the ones up and down of it. As render vertices (the first of each)
function setFor(D, place, side) {
  if (setsOf !== D) { setsOf = D; sets = new Map(); const r = sets.rOf = new Int32Array(D.nv).fill(-1), rm = D.body.rmap; for (let i = rm.length - 1; i >= 0; i--) r[rm[i]] = i; }
  const key = place + side;
  if (sets.has(key)) return sets.get(key);
  const s = side === 'r' ? -1 : 1, P = D.pos, nb = D.head.nbody, lr = side === 'r' ? 'r' : 'l', out = { up: [], down: [], face: [], patch: [], limb: !!LIMB[place] };
  const add = (list, i) => { if (sets.rOf[i] >= 0) list.push(sets.rOf[i]); }, arm = D.body.arm;
  if (LIMB[place]) {
    const [j1, j2, t, dir] = LIMB[place], A = jointOf(D, `joint-${lr}-${j1}`), B = jointOf(D, `joint-${lr}-${j2}`), ax = unit(sub(B, A)), L = len(sub(B, A)), O = flat([dir[0] * s, dir[1], dir[2]], ax), best = [];
    for (let i = 0; i < nb; i++) {
      const v = [P[i * 3] - A[0], P[i * 3 + 1] - A[1], P[i * 3 + 2] - A[2]];
      if (place !== 'calf' && arm[i * 2] + arm[i * 2 + 1] < 150) continue;   // (the arm's own, never the chest's side by it)
      const h = dot3(v, ax), r = [v[0] - ax[0] * h, v[1] - ax[1] * h, v[2] - ax[2] * h], R = len(r);
      if (R > 1.1 || R < 0.12 || Math.abs(h - t * L) > 0.7) continue;
      if (Math.abs(h - t * L + 0.4) < 0.3) add(out.up, i); if (Math.abs(h - t * L - 0.4) < 0.3) add(out.down, i);
      best.push([Math.abs(h - t * L) * 0.8 + (1 - dot3(r, O) / R) * 3, i]);
    }
    best.sort((a, b) => a[0] - b[0]);
    for (const [, i] of best.slice(0, 6)) add(out.face, i);
  } else {
    let [p, n, , reach] = SPOT[place], upv = [0, 1, 0];
    if (place === 'hand') {   // (the back of the hand: past the wrist, on the side away from the palm)
      const E = jointOf(D, `joint-${lr}-elbow`), W = jointOf(D, `joint-${lr}-hand`), d = unit(sub(W, E)); upv = [-d[0], -d[1], -d[2]];
      n = flat([0.8 * s, 0.6, 0], d); p = [W[0] + d[0] * 0.55 + n[0] * 0.2, W[1] + d[1] * 0.55 + n[1] * 0.2, W[2] + d[2] * 0.55 + n[2] * 0.2];
    } else { p = [p[0] * s, p[1], p[2]]; n = unit([n[0] * s, n[1], n[2]]); }
    const N = baseNormals(D);
    let at = -1, bd = 1e9;
    for (let i = 0; i < nb; i++) { const v = [P[i * 3] - p[0], P[i * 3 + 1] - p[1], P[i * 3 + 2] - p[2]], f = N[i * 3] * n[0] + N[i * 3 + 1] * n[1] + N[i * 3 + 2] * n[2]; if (f < 0.4 || sets.rOf[i] < 0) continue; const d = len(v) + (1 - f) * 0.3; if (d < bd) { bd = d; at = i; } }
    const c = [P[at * 3], P[at * 3 + 1], P[at * 3 + 2]];
    out.face.push(sets.rOf[at]);
    for (let i = 0; i < nb; i++) {
      const v = [P[i * 3] - c[0], P[i * 3 + 1] - c[1], P[i * 3 + 2] - c[2]], d = len(v), f = N[i * 3] * n[0] + N[i * 3 + 1] * n[1] + N[i * 3 + 2] * n[2];
      if (d > reach || f < 0.35) continue;
      add(out.patch, i);
      const h = dot3(v, upv) / reach; if (h > 0.35) add(out.up, i); else if (h < -0.35) add(out.down, i);
    }
  }
  sets.set(key, out);
  return out;
}
let baseN = null;
function baseNormals(D) {
  if (baseN?.D === D) return baseN.n;
  const P = D.pos, n = new Float32Array(D.nv * 3), ix = D.body.idx, rm = D.body.rmap;
  for (let t = 0; t < ix.length; t += 3) {
    const a = rm[ix[t]] * 3, b = rm[ix[t + 1]] * 3, c = rm[ix[t + 2]] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const k of [a, b, c]) { n[k] += x; n[k + 1] += y; n[k + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  baseN = { D, n };
  return n;
}
// The roll a place's drawing is laid on, on this body as it stands: { C middle, up, n, rho, deep }
function frameOf(D, geo, place, side) {
  const s = setFor(D, place, side), P = geo.attributes.position, N = geo.attributes.normal;
  const mean = (list, a = P) => { const p = [0, 0, 0]; for (const i of list) { p[0] += a.getX(i); p[1] += a.getY(i); p[2] += a.getZ(i); } const k = list.length || 1; return [p[0] / k, p[1] / k, p[2] / k]; };
  const U = mean(s.up), W = mean(s.down), F = mean(s.face);
  let up = unit(sub(U, W));
  if (s.limb) {
    const mid = [(U[0] + W[0]) / 2, (U[1] + W[1]) / 2, (U[2] + W[2]) / 2], h = dot3(sub(F, mid), up), C = [mid[0] + up[0] * h, mid[1] + up[1] * h, mid[2] + up[2] * h], n = flat(sub(F, C), up);
    let rho = 0, k = 0;
    for (const i of [...s.up, ...s.down]) { const q = sub([P.getX(i), P.getY(i), P.getZ(i)], C), a = dot3(q, up); rho += Math.hypot(q[0] - up[0] * a, q[1] - up[1] * a, q[2] - up[2] * a); k++; }
    rho /= k || 1;
    return { C, up, n, rho, deep: rho * 0.6 };
  }
  const n = unit(mean(s.patch, N)), [, , rho] = SPOT[place];
  up = flat(up, n);
  return { C: [F[0] - n[0] * rho, F[1] - n[1] * rho, F[2] - n[2] * rho], up, n, rho, deep: place === 'hand' ? 0.016 : Math.min(0.045, rho * 0.5) };
}
// A look's tattoos on this body: [{ …frame, half, x }]
export function inkFrames(D, geo, list, scale = 1) {
  return list.map(x => {
    const key = `${x.place}.${x.side}`, all = (geo.userData.ink ||= {}), f = (all[key] ||= frameOf(D, geo, x.place, x.side));
    return { ...f, x, half: PLACES[x.place].half * scale * (x.size / 100) * (BANDS.has(x.design) ? 0.5 : 1) };
  });
}
export function setInk(U, D, geo, list, scale) {
  U.inkN.value = list.length;
  if (!list.length || !INK_DRAWN) return null;
  U.inkMap.value = inkSheet();
  const frames = inkFrames(D, geo, list, scale);
  frames.forEach((f, i) => {
    const { x } = f, band = BANDS.has(x.design), a = x.turn * Math.PI / 180, c = INKS[x.ink];
    U.inkA.value[i].set(...f.C, f.rho); U.inkB.value[i].set(...f.up, f.half); U.inkC.value[i].set(...f.n, DESIGNS.indexOf(x.design) + (band ? 100 : 0));
    U.inkD.value[i].set(...c, x.stage); U.inkE.value[i].set(Math.cos(a), Math.sin(a), f.deep, band ? Math.max(2, Math.round(Math.PI * f.rho / f.half)) : x.flip ? -1 : 1);
  });
  return frames;
}
// From the middle distance the low body has a vertex every few centimetres: the drawing's mean, a soft patch of shade
export function inkAt(frames, x, y, z, nx, ny, nz) {
  let out = null;
  for (const f of frames) {
    const q = [x - f.C[0], y - f.C[1], z - f.C[2]], h = dot3(q, f.up);
    if (Math.abs(h) > f.half || q[0] * nx + q[1] * ny + q[2] * nz - h * (f.up[0] * nx + f.up[1] * ny + f.up[2] * nz) < 0) continue;
    const a = dot3(q, [f.up[1] * f.n[2] - f.up[2] * f.n[1], f.up[2] * f.n[0] - f.up[0] * f.n[2], f.up[0] * f.n[1] - f.up[1] * f.n[0]]), b = dot3(q, f.n), band = BANDS.has(f.x.design);
    if (Math.abs(Math.hypot(a, b) - f.rho) > f.deep + 0.01) continue;
    const u = band ? 0 : Math.abs(Math.atan2(a, b) * f.rho) / f.half;
    if (u > 1) continue;
    const k = 0.6 * (1 - u * u * 0.6) * (1 - (h / f.half) ** 2 * 0.5), c = INKS[f.x.ink];
    out ||= [1, 1, 1];
    for (let j = 0; j < 3; j++) out[j] *= 1 - k * (1 - c[j]);
  }
  return out;
}
