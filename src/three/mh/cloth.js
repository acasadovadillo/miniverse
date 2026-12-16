// The cloth of the new creator's clothes (plan CR, P3): a material per garment, tinted with its colours, with the weave of
// the cloth (or the grain of leather) in relief, its seams and their stitches, a stitched hem, the folds' shadows, the
// inside a little darker, and the wear of a worn or torn piece (faded patches, a frayed and then ragged hem). The weave and
// the grain are made here, once, by code (no download). The garment's vertex attribute `att` (tools/mh_garments.py) gives
// per vertex: its part (0 its colour, 1 the second), the distance to a seam and to its border (mm) and the occlusion.
import * as THREE from 'three';
import { lightPeople, peopleKey, PLACE } from '../peoplelight.js';
import { apagada } from '../../opciones.js';

// (no picture: one clear texel, shared)
let blank = null;
export const noPaint = () => { if (!blank) { blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 0]), 1, 1); blank.needsUpdate = true; } return blank; };

// Plan «personajes realistas», tanda 2 (?cloth=0: the cloth of before). A face is lit as the side its smooth normal shows:
// a triangle the fitting turned over showed its inside on the outside, dark as night (the patches of triangles on the
// shoulders and the chest); a sheen at grazing angles, by the weave (wool most, linen some, leather none), the leather's
// gloss by its grain, the creases' noise made once, and a dye a little less pure, faded by seams, hems, elbows and knees
export const CLOTH2 = !apagada('cloth');
// (how much each garment shows the sheen of its fibres: wool, the hairy ones, 1; linen and cotton, half; leather none)
const WOOL = /^(tunica|tunica_larga|abrigo|chaleco|medias|calzas|falda|cuello_lobo|gorro|jumper|long_coat|scarf|scarf_over)$/, LEATHERY = /^(botas|botas_forro|cinturon|casco|guantes)$/;
export const sheenOf = (name, leather) => (leather || LEATHERY.test(name) ? 0 : WOOL.test(name) ? 1 : name === 'sombrero' ? 0.3 : 0.55);
// The dye as the shader shows it (the middle distance paints its vertices with it too, ingame.js): a little less saturated
export const DYE_SAT = 0.8;
export function dyed(c) { if (!CLOTH2) return c; const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; c.r = l + (c.r - l) * DYE_SAT; c.g = l + (c.g - l) * DYE_SAT; c.b = l + (c.b - l) * DYE_SAT; return c; }

// A height map that tiles, made once: N x N, from f(x, y) in 0..1 (x, y in 0..1)
function heightTex(N, f) {
  const px = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = Math.max(0, Math.min(255, Math.round(f(x / N, y / N) * 255))), i = (y * N + x) * 4;
    px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255;
  }
  const t = new THREE.DataTexture(px, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
let weave = null, grain = null, knit = null, twill = null;
// Stocking stitch: columns of small V's, four across and four down a tile; and twill, its ribs on the slant (denim)
const knitTex = () => knit || (knit = heightTex(64, (x, y) => {
  const u = (x * 4) % 1, side = u < 0.5 ? 1 : -1, c = Math.abs(u < 0.5 ? u - 0.25 : u - 0.75) / 0.25, r = ((y * 4 + side * (u < 0.5 ? u : u - 1) * 1.2) % 1 + 1) % 1;
  return 0.1 + 0.85 * Math.sqrt(Math.max(0, 1 - c * c)) * (0.45 + 0.55 * Math.sin(Math.PI * r));
}));
const twillTex = () => twill || (twill = heightTex(64, (x, y) => 0.2 + 0.6 * Math.abs(Math.sin(Math.PI * (x + y) * 8)) * (0.8 + 0.2 * Math.sin(2 * Math.PI * x * 16))));
// The cloths of wardrobe.js, over the plain weave: their relief, threads a metre, how strong, how much it shows in the colour, and
// the thread of their seams. The same two programs as ever: all by uniforms
const FABRIC = {
  denim: { map: twillTex, rep: 130, bump: 5, show: 0.45, thread: '#b07a36', k: 0.9 },
  twill: { map: twillTex, rep: 110, bump: 5, show: 0.22 },
  knit: { map: knitTex, rep: 34, bump: 22, show: 0.55, k: 0 },
  wax: { map: weaveTex, rep: 170, bump: 1.2, show: 0 },
  canvas: { map: weaveTex, rep: 120, bump: 7, show: 0.2, thread: '#e8e2d4', k: 0.7 },
};
// Plain weave: threads over and under, eight each way per tile, a little uneven
function weaveTex() {
  if (weave) return weave;
  const n = 8, jitter = Array.from({ length: n * 2 }, (_, i) => 0.85 + 0.3 * ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1);
  return (weave = heightTex(64, (x, y) => {
    const cx = x * n, cy = y * n, ix = Math.floor(cx), iy = Math.floor(cy), fx = cx - ix, fy = cy - iy;
    const over = (ix + iy) % 2 === 0;   // (warp over weft, or under)
    const warp = Math.sin(Math.PI * fx) * jitter[ix], weft = Math.sin(Math.PI * fy) * jitter[n + iy];
    return 0.15 + 0.7 * (over ? Math.max(warp * (0.6 + 0.4 * Math.sin(Math.PI * fy)), weft * 0.55) : Math.max(weft * (0.6 + 0.4 * Math.sin(Math.PI * fx)), warp * 0.55));
  }));
}
// Leather: a soft cellular grain
function grainTex() {
  if (grain) return grain;
  const pts = [];
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < 70; i++) pts.push([rnd(), rnd()]);
  return (grain = heightTex(128, (x, y) => {
    let d1 = 9, d2 = 9;
    for (const [px, py] of pts) {
      const dx = Math.min(Math.abs(x - px), 1 - Math.abs(x - px)), dy = Math.min(Math.abs(y - py), 1 - Math.abs(y - py)), d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
    }
    return Math.min(1, 0.35 + (Math.sqrt(d2) - Math.sqrt(d1)) * 6);
  }));
}

// A garment's material: colour and second colour, leather or cloth
// inside: how dark its inside is (an apron's back, between the legs, is in their shade)
// fleece: the second colour is sheepskin's wool (the zamarra's collar, cuffs, hem and front), fluffy in relief
// straw: a coarser plait in stronger relief (the straw hat, P6); the same program as the cloth
// sheen: how much the fibres catch the light at grazing angles (sheenOf)
export function clothMaterial({ leather = false, fleece = false, inside = 0.8, straw = false, sheen = 0.55, fabric = null } = {}) {
  const K = FABRIC[fabric];
  const U = {
    c1: { value: new THREE.Color('#8a7a6a') }, c2: { value: new THREE.Color('#5a4a3a') }, tear: { value: 0 },
    rep: { value: leather ? 60 : straw ? 95 : 210 }, bumpK: { value: leather ? 4.0 : straw ? 10.0 : 6.0 }, skin: { value: new THREE.Color('#c99d7b') }, fleece: { value: fleece ? 1 : 0 }, inside: { value: inside },
    paint: { value: noPaint() }, paintK: { value: 0 },   // (a picture on it, costume.js: 1 painted on clothes, 2 a mask's or a sheet's, with its holes; 0 none, and nothing is read)
    sheenK: { value: sheen }, showK: { value: K?.show || 0 }, thread: { value: new THREE.Color(K?.thread || '#000000') }, threadK: { value: K?.thread ? 1 : 0 }, stitchK: { value: K?.k ?? 0.8 }, hemCut: { value: 99 },   // (hemCut: mm a ragged hem may reach in, person.js: 19 over a garment hidden under it)
  };
  const m = new THREE.MeshStandardMaterial({ roughness: leather ? 0.55 : straw ? 0.8 : 0.93, side: THREE.DoubleSide, bumpMap: leather ? grainTex() : weaveTex(), bumpScale: 1 });
  if (K) { m.bumpMap = K.map(); U.rep.value = K.rep; U.bumpK.value = K.bump; }
  m.defines = { ...(CLOTH2 ? { CLOTH2: '' } : {}), ...(leather ? { LEATHER: '' } : {}) };
  m.onBeforeCompile = (sh, r) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 att; varying vec4 vAtt; varying vec2 vCloth; attribute vec3 puv; varying vec3 vPuv;\n#ifdef CLOTH2\nattribute float clothZ; varying float vZ;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAtt = att; vCloth = uv; vPuv = puv;\n#ifdef CLOTH2\nvZ = clothZ;\n#endif');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 c1, c2, skin; uniform float tear, rep, bumpK, fleece, inside, paintK; uniform sampler2D paint; varying vec4 vAtt; varying vec2 vCloth; varying vec3 vPuv;
float paintHole = 0.0;
#ifdef CLOTH2
uniform float sheenK, hemCut, showK, threadK, stitchK; uniform vec3 thread; varying float vZ;
float clothFace = 1.0, clothWr = 0.0, clothFl = 0.0;   // (the side it is lit as; the creases and the fleece's tufts, made once)
#endif
float hashC(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float noiseC(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hashC(i), hashC(i + vec2(1, 0)), f.x), mix(hashC(i + vec2(0, 1)), hashC(i + vec2(1, 1)), f.x), f.y); }
// (seam in mm, border in mm: the stitches; 1 on a stitch, 0 off)
float stitches() {
  float seam = vAtt.y * 255.0, edge = vAtt.z * 255.0, along = (vCloth.x + vCloth.y) * 260.0;
  float dash = step(0.45, fract(along));
  float s = (1.0 - smoothstep(0.7, 1.3, abs(seam - 2.5))) * dash;
  s = max(s, (1.0 - smoothstep(0.6, 1.2, abs(edge - 9.0))) * step(0.45, fract(vCloth.x * 260.0)));
  return s;
}`)
      .replace('#include <map_fragment>', `
float part = step(0.5, vAtt.x);   // (a fraction: the border of a part falls between vertices)
// (the creases of the cloth: long soft wrinkles that follow how it hangs, and the light catches; finer on the inside of a
// bend. In the colour too: a little darker in their hollows)
float wr = noiseC(vec2(vCloth.x * 16.0, vCloth.y * 3.2)) * 0.65 + noiseC(vec2(vCloth.x * 38.0 + 3.0, vCloth.y * 9.0)) * 0.35;
vec3 col = mix(c1, c2, part);
// (a costume's picture, costume.js: on clothes, its left half on what faces forward and its right one behind, the paint where
// it is not clear; on a mask or a sheet, its own place, half clear the piece's colour, all clear a hole)
if (paintK > 0.5) {
  bool worn = paintK < 1.5;
  vec2 pu = worn ? vec2(clamp(vPuv.x, 0.0, 1.0) * 0.5 + (vPuv.z > 0.0 ? 0.0 : 0.5), vPuv.y) : vPuv.xy, pk = vec2(worn ? 0.5 : 1.0, 1.0);
  vec4 pc = textureGrad(paint, pu, dFdx(vPuv.xy) * pk, dFdy(vPuv.xy) * pk);
  if (!worn && pc.a < 0.25) paintHole = 1.0;
  col = mix(col, pc.rgb, worn ? pc.a : clamp(pc.a * 2.0 - 1.0, 0.0, 1.0));
}
#ifdef CLOTH2
// (a face turned over by the fitting, whose smooth normal still looks this way, is the outside: only a real inside, seen
// through an opening, is lit from within. Not by a hem, the cloth's edge as it folds round: lit as the outside, no dark
// sliver round an armhole or in a collar; an apron's back stays in the shade)
clothFace = gl_FrontFacing || dot(vNormal, vViewPosition) > 0.0 || (inside > 0.6 && vAtt.z * 255.0 < 15.0) ? 1.0 : -1.0;
clothWr = wr; clothFl = fleece > 0.5 && part > 0.5 ? noiseC(vCloth * 160.0) : 0.0;
// (the dye, a little less pure; faded where cloth rubs: by the seams, at the hems, the elbows and the knees, in patches)
col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, ${DYE_SAT.toFixed(2)});
float rub = max(max(1.0 - smoothstep(1.5, 7.0, vAtt.y * 255.0), 1.0 - smoothstep(3.0, 16.0, vAtt.z * 255.0)) * 0.55, vZ) * (0.35 + 0.65 * noiseC(vCloth * 23.0));
col = mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * 1.2 + 0.015, 0.32 * rub);
#endif
// (a seam: the cloth folds into it, a little darker; and the stitches over it, of a lighter thread)
float seamD = vAtt.y * 255.0;
col *= mix(0.72, 1.0, smoothstep(0.0, 2.0, seamD));
#ifdef CLOTH2
col *= 1.0 + showK * (texture2D(bumpMap, vCloth * rep).x - 0.5);
col = mix(col, mix(col * 1.35 + 0.04, thread, threadK), stitches() * stitchK);
#else
col = mix(col, col * 1.35 + 0.04, stitches() * 0.8);
#endif
// (the folds' shadows, the creases, and slow variation of the dye, a little warmer and cooler)
col *= vAtt.w * (0.9 + 0.2 * noiseC(vCloth * 9.0)) * (0.9 + 0.16 * wr);
col *= vec3(1.0 + 0.04 * (noiseC(vCloth * 4.0 + 7.0) - 0.5), 1.0, 1.0 - 0.04 * (noiseC(vCloth * 4.0 + 7.0) - 0.5));
// (sheepskin's wool, where it shows: lighter, in tufts)
#ifdef CLOTH2
if (fleece > 0.5 && part > 0.5) col *= 0.85 + 0.3 * clothFl;
#else
if (fleece > 0.5 && part > 0.5) col *= 0.85 + 0.3 * noiseC(vCloth * 160.0);
#endif
// (a worn piece: faded, uneven patches; torn: more of them, darker grime)
if (tear > 0.0) {
  float w = noiseC(vCloth * 5.0) * 0.6 + noiseC(vCloth * 13.0) * 0.4;
  col = mix(col, mix(col, vec3(dot(col, vec3(0.3, 0.59, 0.11))) * 1.25, 0.6), smoothstep(0.62 - 0.12 * tear, 0.75, w));
  if (tear > 1.5) col *= mix(1.0, 0.7, smoothstep(0.5, 0.8, noiseC(vCloth * 7.0 + 3.1)));
}
// (a torn piece: holes at the worn places, the skin under them, their frayed rim darker)
if (tear > 1.5) {
  float hole = noiseC(vCloth * 11.0 + 5.3) * 0.7 + noiseC(vCloth * 31.0) * 0.3;
  if (hole > 0.79) col = skin * (0.55 + 0.25 * noiseC(vCloth * 60.0));
  else col *= mix(1.0, 0.55, smoothstep(0.72, 0.79, hole));
}
diffuseColor.rgb *= col;
// (the inside, a little darker: only a deep fold shows it)
#ifdef CLOTH2
if (clothFace < 0.0)
#else
if (!gl_FrontFacing)
#endif
  diffuseColor.rgb *= mix(1.0, inside, inside < 0.6 ? 1.0 : smoothstep(10.0, 40.0, vAtt.z * 255.0));   // (by a hem, as light as the outside; an apron's all in shade)`)
      // (a worn hem frays; a torn one is ragged, up to 2 cm in)
      .replace('#include <alphatest_fragment>', `#include <alphatest_fragment>
if (paintHole > 0.5) discard;
if (tear > 0.0) {
  float edge = vAtt.z * 255.0, rag = tear > 1.5 ? 22.0 : 5.0;
  float cut = rag * noiseC(vec2(vCloth.x * 90.0, 0.5)) * noiseC(vec2(vCloth.x * 23.0, 7.0)) * 1.6;
#ifdef CLOTH2
  cut = min(cut, hemCut);   // (over a garment not drawn 2 cm in from its edges, person.js layerTops: no hole into it)
#endif
  if (edge < cut) discard;
}`)
      // (the weave in relief: from the tiling map, at the cloth's own scale, by the screen's derivatives)
      .replace('#include <bumpmap_pars_fragment>', `#ifdef USE_BUMPMAP
uniform sampler2D bumpMap; uniform float bumpScale;
vec2 dHdxy_fwd() {
#ifdef CLOTH2
  float wr2 = clothWr, fl = clothFl * 3.0;
#else
  float wr2 = noiseC(vec2(vCloth.x * 16.0, vCloth.y * 3.2)) * 0.65 + noiseC(vec2(vCloth.x * 38.0 + 3.0, vCloth.y * 9.0)) * 0.35;
  float fl = (fleece > 0.5 && vAtt.x > 0.5) ? noiseC(vCloth * 160.0) * 3.0 : 0.0;
#endif
  float h = bumpScale * (bumpK * 0.02 * texture2D(bumpMap, vCloth * rep).x + 0.5 * wr2 + 0.05 * fl);
  return vec2(dFdx(h), dFdy(h));
}
vec3 perturbNormalArb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
  vec3 vSigmaX = normalize(dFdx(surf_pos.xyz)), vSigmaY = normalize(dFdy(surf_pos.xyz)), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
#endif`);
    // (all of it behind the define, CLOTH2: without it, the program of before)
    const nb = THREE.ShaderChunk.normal_fragment_begin, face = 'float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;';
    if (nb.includes(face)) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', nb.replace(face, `#ifdef CLOTH2
float faceDirection = clothFace;
#else
${face}
#endif`));
    // (leather: glossier on the smooth of its grain, duller in its creases)
    sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
#if defined(CLOTH2) && defined(LEATHER)
roughnessFactor = mix(0.65, 0.45, texture2D(bumpMap, vCloth * rep).x);
#endif`)
      // (the sheen: fibres standing off the cloth catch the light at grazing angles, the more lit, the more; once per pixel,
      // after all the lights. Off the smooth normal, not the weave's: no glitter at the rim)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
#ifdef CLOTH2
{ float nv = min(abs(dot(normalize(vNormal), normalize(vViewPosition))), 1.0), rim = 1.0 - nv;
  vec3 lit = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
  reflectedLight.directDiffuse += mix(lit, vec3(dot(lit, vec3(0.3333))), 0.35) * (rim * rim * rim) * 0.9 * (clothFl > 0.0 ? 1.2 : sheenK); }
#endif`);
    lightPeople(sh, r, PLACE);   // (where it stands: under a roof or a tree, less sky; peoplelight.js)
  };
  m.customProgramCacheKey = () => 'mh-cloth5' + leather + peopleKey();
  m.userData.U = U;
  return m;
}
