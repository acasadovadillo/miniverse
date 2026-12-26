// Nature in 3D: the trees, bushes, rocks, cacti, palms and tufts the generator puts in each
// chunk (and the trees and saplings the player plants), with the season's colours (blossom on the
// fruit trees in spring, orange leaves in autumn, snow in winter). Each piece (trunks, crowns, cones…)
// is an instanced mesh per chunk; for each object we remember which instances are its own so as to make it
// shake when it is hit. Also the tufts of grass, flowers, mushrooms, reeds and pebbles on the ground, and
// the far trees (simpler and without shadow) for the horizon.
import * as THREE from 'three';
import { matBare as mat, mat as matSurf, rockGeo, snowCap } from './geo.js';   // (what grows carries no surface code, surface3d.js; the big rocks do)
import { bark, rockFace } from './textures.js';
import { ihash, vnoise } from '../util.js';
import { tonos, SUELO_V2, HOJAS, SAUCE } from '../arte.js';
import { macroOf, MAC_K, grassKeep } from '../world/ground.js';
import { climate, wetness } from '../world/biomes.js';
import { FLOWER_GEO, FLOWER_FAR, FLOWER_COLORS } from './flowers3d.js';
import { ageOf, broadDims, pineDims, pineLook, palmDims, cactusK, torParts } from '../world/treedims.js';
import { injectContact, contactKey, LITTER } from './contact3d.js';
import { underOf, UNDER, FERN, BRAMBLE, SAPLING, HERB, REED, STICK, LEAVES } from '../world/undergrowth.js';
import { opcion, apagada } from '../opciones.js';
import { GFX } from '../settings.js';

const tmp = new THREE.Object3D(), col = new THREE.Color();
// The vegetation since 2026-12-17 (world/undergrowth.js has where things grow): crowns of small leaves on domed cards lit as one
// round mass, with the sun through them; firs of drooping boughs; grey-brown bark and roots that go into the ground; and the
// undergrowth (ferns, brambles, saplings, herbs, reeds, dead branches, fallen leaves). ?vegetation=0: as before, all of it
const VEG = UNDER;
const REFL = !apagada('reflejos') && opcion('q') !== 'low';   // (reflections: three/reflect3d.js)
// Wind: the time that moves the grass and the crowns (the drawing advances it)
export const WIND = { value: 0 };
// And the way it blows (Plan R3-4: x, z where it blows to, y its strength; the grass and the leaves lean that way): world3d.js
// sets it every frame (setLean, from game.wind). ?viento3d=0: the programs of before, without it
export const WIND_LEAN = { value: new THREE.Vector3(0, 0, 0) };
const LEAN = !apagada('viento3d');
export const setLean = game => { if (LEAN) { const V = game.wind; WIND_LEAN.value.set(V?.x ?? 1, (V?.s ?? 0.4) * 0.8, V?.y ?? 0); } };
// (the lean in an instance's own frame: the world's direction turned back by its rotation, and its scale taken out)
const LEAN_INST = `vec3 wl3 = transpose(mat3(instanceMatrix)) * vec3(windLean.x, 0.0, windLean.z); vec2 wl = wl3.xz / max(dot(wl3, wl3), 1e-4) * windLean.y;`;
// hang: what hangs (the willow's twigs): it sways more the lower it is, instead of the higher
function sway(material, amount, speed = 1, hang = false) {
  const move = sh => {
    sh.uniforms.windTime = WIND;
    if (LEAN) sh.uniforms.windLean = WIND_LEAN;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float windTime;' + (LEAN ? '\nuniform vec3 windLean;' : '')).replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 wp = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
      float t = windTime * ${speed.toFixed(2)};
      float s = sin(t * 1.6 + wp.x * 0.35 + wp.z * 0.25) * 0.6 + sin(t * 2.9 + wp.x * 0.9 - wp.z * 0.4) * 0.3;
      ${LEAN ? LEAN_INST : 'vec2 wl = vec2(0.0);'}
      transformed.xz += (vec2(s, s * 0.5) + wl) * ${amount.toFixed(3)} * max(${hang ? '-' : ''}position.y, 0.0);`);
  };
  const key = `sway${amount}:${speed}${hang ? ':cuelga' : ''}${LEAN ? ':lean' : ''}`;
  material.onBeforeCompile = move;
  material.customProgramCacheKey = () => key;
  // (the same sway for the screen occlusion's depth, made the first time it is asked for: three/ssao.js)
  let depth = null;
  material.ssaoDepth = () => {
    if (!depth) { depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: material.side }); depth.onBeforeCompile = move; depth.customProgramCacheKey = () => key; }
    return depth;
  };
  return material;
}

// Shared geometries and materials
const GEO = {
  trunk: trunkGeo(), lump: new THREE.IcosahedronGeometry(1, 1), cone: new THREE.ConeGeometry(1, 1.4, 8),
  ball: new THREE.SphereGeometry(1, 8, 6), gem: new THREE.IcosahedronGeometry(1, 0), rock: new THREE.DodecahedronGeometry(1, 0),
  twig: new THREE.CylinderGeometry(0.02, 0.03, 1, 4),
  // A tier of a pine: an open cone with a star-shaped rim that droops at the tips
  tier: (() => {
    const g = new THREE.ConeGeometry(1, 1, 14, 3, true), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i), t = (0.5 - y), a = Math.atan2(p.getZ(i), p.getX(i)), tip = Math.cos(a * 7) > 0 ? 1 : 0.6, fz = 1 + (Math.sin(a * 11 + y * 7) * 0.5) * 0.12 * t, ring = (t > 0.99 ? tip : 1 - 0.08 * t * Math.cos(a * 5)) * fz;
      p.setXYZ(i, p.getX(i) * ring, y - (t > 0.99 && tip === 1 ? 0.3 : 0) - 0.08 * Math.sin(a * 3) * t, p.getZ(i) * ring);
    }
    g.computeVertexNormals(); return g;
  })(),
  // A card of leaves (facing +z)
  card: VEG ? domeCard() : new THREE.PlaneGeometry(1, 1), bough: boughGeo(),
  palmSeg: new THREE.CylinderGeometry(0.94, 1.04, 1, 9),   // a stretch of palm trunk, wider at the bottom (the rings)
  frond2: frondGeo(),
  rib: (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 24, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + 0.1 * Math.cos(a * 10); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } g.computeVertexNormals(); return g; })(),
  ribTop: (() => { const g = new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), f = 1 + 0.1 * Math.cos(a * 10); p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } g.computeVertexNormals(); return g; })(),
  rock0: rockGeo(1), rock1: rockGeo(2), rock2: rockGeo(3),
  strand: strandGeo(),
  // (a pear: its neck up, its blossom end down, the point it hangs from at the origin; a cherry, small)
  pear: new THREE.LatheGeometry([[0, -1.9], [0.5, -1.82], [0.86, -1.4], [0.86, -1], [0.56, -0.5], [0.3, -0.12], [0, 0]].map(([x, y]) => new THREE.Vector2(x, y)), 8),
  cherry: new THREE.SphereGeometry(1, 6, 4),
};
// A piece of trunk or branch. Since 2026-12-17 without its bottom lid, that nobody sees (a quarter fewer triangles)
function trunkGeo() {
  const g = new THREE.CylinderGeometry(0.13, 0.2, 1, 7);
  if (VEG) { g.setIndex([...g.index.array].slice(0, -21)); g.clearGroups(); }
  return g;
}
// A leaf card, folded along one diagonal like a roof, with its normals turned out: it is never a flat sheet seen edge on, and
// neighbouring cards shade into one another as one round crown. Two triangles, as the flat one of before
function domeCard() {
  const g = new THREE.BufferGeometry(), pos = [], nor = [], uv = [], q = 1 / Math.hypot(0.5, 0.5, 1);
  for (const [a, b, z] of [[-1, -1, 0.08], [1, -1, -0.14], [1, 1, 0.08], [-1, 1, -0.14]]) { pos.push(a * 0.5, b * 0.5, z); nor.push(a * 0.5 * q, b * 0.5 * q, q); uv.push((a + 1) / 2, (b + 1) / 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
// A bough of a fir: from the trunk (the origin) out along +z, a little up and then drooping to its tip, folded along its spine
// like a roof, so from the side there is always something of it to see. Its picture is the atlas 'fir'; the colour of each vertex,
// the light that gets to it: little by the trunk, all at the tip. Six triangles
function boughGeo() {
  const pos = [0, 0, 0], nor = [0, 1, 0], uv = [0.5, 1], cl = [0.6, 0.6, 0.6], idx = [0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 5, 2, 5, 3, 3, 5, 6];
  for (const [z, y, fold, c] of [[0.52, 0.01, 0.23, 0.9], [1, -0.25, 0.18, 1.1]]) for (const sd of [-1, 0, 1]) {
    const n = new THREE.Vector3(sd * 0.65, 1, z * 0.55).normalize(), k = sd ? c : c * 0.92;
    pos.push(sd * 0.5, y - (sd ? fold : 0), z); nor.push(n.x, n.y, n.z); uv.push((sd + 1) / 2, 1 - z); cl.push(k, k, k);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3)); g.setIndex(idx);
  return g;
}
// A palm frond: the midrib, which arches downward, with its long leaflets on both sides (along +z)
function frondGeo() {
  const pos = [], N = 14, rib = z => [0, 0.32 * z - 0.62 * z * z, z];
  for (let i = 0; i < N; i++) {
    const z0 = (i + 0.5) / N, w = 0.26 * Math.sin(Math.PI * Math.min(1, z0 * 1.1)) ** 0.6 + 0.03, a = rib(z0), b = rib(z0 + 0.7 / N);
    for (const sd of [-1, 1]) { const t = [sd * w, a[1] - 0.1 * w - 0.05, a[2] + w * 0.55]; pos.push(...a, ...b, ...t); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
  return g;
}
// A hanging willow twig: a strip that leaves the top of the crown (the origin) outward (+z), arches over the
// dome (to z = 1, coming down ARCH) and falls plumb to y = -1, a little open at the end. Per instance it is scaled by its
// width (x), how far it falls (y) and how far it reaches out (z). So, from the high camera one sees the top part, lying on
// the crown like the twigs of a real willow, and from the side, what hangs: never a card seen edge on. Narrower at the
// start (all of them meet there) and slightly folded lengthwise; v: 1 at the top. The normals, outward (up at the top,
// sideways on what hangs) and barely opened toward the edges (with more, each strip looked like a palm frond); and the
// colour of each vertex, the sky light that reaches it: full at the top and less further down, where those above cover it
// (the same up close as in the impostor: it goes in the colour). Four rows (three in the arch and the one at the end of
// the fall, which is nearly straight): 12 vertices and 12 triangles, since a swamp has hundreds of willows of about 40
// twigs
function strandGeo() {
  const ARCH = 0.24, rows = [];
  for (let k = 0; k <= 2; k++) { const f = (k / 2) * Math.PI / 2; rows.push([Math.sin(f), -(1 - Math.cos(f)) * ARCH]); }
  rows.push([1.08, -1]);
  // (the length of the strip with willow measurements, 1.5 m outward and 3.5 m of fall: so the texture does not stretch)
  const len = [0];
  for (let i = 1; i < rows.length; i++) len.push(len[i - 1] + Math.hypot((rows[i][0] - rows[i - 1][0]) * 1.5, (rows[i][1] - rows[i - 1][1]) * 3.5));
  const L = len[len.length - 1], pos = [], nor = [], uv = [], cl = [], idx = [], FOLD = 0.16;
  rows.forEach(([zz, yy], i) => {
    const a = rows[Math.max(0, i - 1)], b = rows[Math.min(rows.length - 1, i + 1)], tz = b[0] - a[0], ty = b[1] - a[1], tl = Math.hypot(tz, ty);
    const ny = tz / tl, nz = -ty / tl, half = 0.5 * (0.5 + 0.5 * Math.min(1, len[i] / len[2])), q = len[i] / L, sky = 1 - 0.4 * q ** 1.3;
    // (three vertices per row: the strip is folded lengthwise, ridge outward, like a roof; so, seen edge on,
    // each half can still be seen a little and it is not a line)
    for (const sd of [-1, 0, 1]) {
      const lift = sd ? -FOLD * half : 0, n = new THREE.Vector3(sd * 0.22, ny, nz).normalize();
      pos.push(sd * half, yy + ny * lift, zz + nz * lift); nor.push(n.x, n.y, n.z); uv.push((sd + 1) / 2, 1 - q); cl.push(sky, sky, sky);
    }
    if (i) { const o = (i - 1) * 3; idx.push(o, o + 3, o + 1, o + 1, o + 3, o + 4, o + 1, o + 4, o + 2, o + 2, o + 4, o + 5); }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
  g.setIndex(idx);
  return g;
}
// The sun through the leaves: those that face away from it let some through, yellower, and more when one looks towards it. (Part of
// the leaves' programs, not another one; the far trees, impostor.js, have it too, or they would go darker on that side.) The
// leaves take no shadow, so there is nothing to hide here. Their glint, cut down: lit on both sides by the outer one's normal, a leaf
// seen from behind shone at the sharpest angle, and against a low sun the edge of every crown went beige
export const LEAF_LIGHT = `#if NUM_DIR_LIGHTS > 0
    { vec3 lfD = directionalLights[0].direction; float lfB = max(0.3 - dot(normal, lfD), 0.0), lfV = max(dot(-geometryViewDir, lfD), 0.0);
      reflectedLight.directDiffuse += directionalLights[0].color * diffuseColor.rgb * vec3(1.12, 1.16, 0.6) * (0.34 * lfB + 0.6 * lfV * lfV * lfV * lfV) * 0.3183;
      reflectedLight.directSpecular *= 0.1; }
  #endif`;
// The leaves, the boughs and the needles round the camera melt away (the user, 2026-12-24: the camera went inside a tree):
// what is nearer the lens than CAM_FADE[1] m is drawn on fewer and fewer pixels (DITHER, the same screen pattern as the blocks'
// fade), none nearer than CAM_FADE[0]. Only on the cards, which already leave pixels unpainted (alphaTest): the solid ones keep
// the graphics card's early depth test
const CAM_FADE = [0.45, 1.4];
function camFade(m) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    before?.(sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vCamD;').replace('#include <project_vertex>', '#include <project_vertex>\n  vCamD = length(mvPosition.xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCamD;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n  if (vCamD < ${CAM_FADE[1].toFixed(2)} && ${DITHER} >= smoothstep(${CAM_FADE[0].toFixed(2)}, ${CAM_FADE[1].toFixed(2)}, vCamD)) discard;`);
  };
  const key = m.customProgramCacheKey; m.customProgramCacheKey = () => key() + ':cf';
  return m;
}
// Leaf cards show both faces with the outer face's light (otherwise those turned away come out black)
function oneSided(m) {
  const before = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    before?.(sh, r); sh.fragmentShader = sh.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;');
    // (until 2026-12-17 the line above found nothing to change: the pieces of the shader are not put together yet here)
    if (VEG) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;')).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + LEAF_LIGHT);
  };
  const key = m.customProgramCacheKey; m.customProgramCacheKey = () => key() + ':una';
  return m;
}
// The leaf atlases, in grey on transparent (the colour goes per card): 'roble', a bunch of broad leaves with their
// twigs; 'fina', many small packed leaves (the bushes); 'sauce', hanging twigs with long narrow leaves
// on both sides (the weeping willow); 'ramillas', the willow's in winter, bare. Each leaf has the shape of a
// leaf (oval, with the base wider and the tip thinner), with its vein, the half facing the light lighter than the other and the base in
// shade; in the bunch, the inner ones darker and the ones on the rim on top and light: so the crown has depth, with the
// rim lit, and not an even grey (which, tinted ochre, looked like straw)
function leafAtlas(kind = 'roble') {
  const W = 256, tall = kind === 'sauce' || kind === 'ramillas', H = tall ? 512 : 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'); let seed = kind === 'fina' ? 11 : tall ? 23 : 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const g = v => { const k = Math.max(0, Math.min(255, Math.round(v))); return `rgb(${k},${k},${k})`; };
  const leaf = (px, py, ang, L, w, v) => {
    x.save(); x.translate(px, py); x.rotate(ang);
    for (const sd of [-1, 1]) {
      const k = sd < 0 ? 1.06 : 0.86, gr = x.createLinearGradient(-L, 0, L, 0);
      gr.addColorStop(0, g(v * k * 0.8)); gr.addColorStop(0.45, g(v * k)); gr.addColorStop(1, g(v * k * 1.04));
      x.fillStyle = gr; x.beginPath(); x.moveTo(-L, 0); x.bezierCurveTo(-L * 0.95, sd * w * 1.3, L * 0.55, sd * w * 1.35, L, 0); x.closePath(); x.fill();
    }
    x.strokeStyle = 'rgba(0,0,0,0.25)'; x.lineWidth = 1; x.beginPath(); x.moveTo(-L, 0); x.lineTo(L * 0.85, 0); x.stroke();
    x.restore();
  };
  if (tall) {
    const bare = kind === 'ramillas';
    // (the bare ones, more and thicker: otherwise from afar the mips erase them and the winter willow is left as a haze)
    for (let i = 0; i < (bare ? 38 : 22); i++) {
      // (those at the sides, shorter: the strip ends in a frayed point, not a straight edge)
      const u = rnd(), px = 12 + u * (W - 24), len = H * (0.5 + rnd() * 0.5) * (0.55 + 0.45 * (1 - Math.abs(2 * u - 1))), bend = (rnd() - 0.5) * 0.6, sv = (bare ? 175 : 150) + rnd() * 70;
      x.strokeStyle = bare ? g(sv) : 'rgb(120,110,90)'; x.lineWidth = bare ? 2.8 : 1.2; x.beginPath(); x.moveTo(px, 0);
      const pts = [];
      for (let t = 0; t <= len; t += 6) { const q = t / len, nx = px + Math.sin(q * 2.2 + i) * 9 + bend * t * 0.15; pts.push([nx, t]); x.lineTo(nx, t); }
      x.stroke();
      if (bare) { x.fillStyle = g(sv * 1.1); pts.forEach(([qx, qy], j) => { if (j > 1 && rnd() < 0.3) { x.beginPath(); x.ellipse(qx + (rnd() < 0.5 ? 2 : -2), qy, 1.8, 2.8, 0, 0, Math.PI * 2); x.fill(); } }); continue; }
      pts.forEach(([qx, qy], j) => { if (j > 1) { const sd = j % 2 ? 1 : -1, ang = Math.PI / 2 + sd * (0.35 + rnd() * 0.35); leaf(qx + sd * 5, qy + 4, ang, 9 + rnd() * 6, 2.2 + rnd() * 1.2, sv * (0.82 + rnd() * 0.3)); } });
    }
  } else {
    if (VEG) { twigAtlas(x, W, kind, leaf, g, rnd); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
    const fina = kind === 'fina', n = fina ? 260 : 90, Rm = W * (fina ? 0.45 : 0.4), list = [];
    x.strokeStyle = 'rgb(70,62,54)'; x.lineWidth = fina ? 1.2 : 2;
    for (let i = 0; i < (fina ? 9 : 5); i++) { x.beginPath(); x.moveTo(W / 2, H / 2); x.lineTo(W / 2 + (rnd() - 0.5) * W * 0.8, H / 2 + (rnd() - 0.5) * H * 0.8); x.stroke(); }
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2, L = fina ? 6 + rnd() * 5 : 16 + rnd() * 14, d = Math.min(W / 2 - L - 2, Math.sqrt(rnd()) * Rm * (fina ? 1 + 0.13 * Math.sin(a * 5) : 1)), f = Math.min(1, d / Rm);   // (those on the rim, inside the canvas: otherwise they were cut straight)
      // (turned any which way, since if they all face outward the bunch looks like a star; the inner ones, darker)
      list.push([d, W / 2 + Math.cos(a) * d, H / 2 + Math.sin(a) * d, rnd() * Math.PI * 2, L, L * (fina ? 0.5 : 0.42), 100 + 135 * f ** 0.8 + (rnd() - 0.5) * 44]);
    }
    list.sort((p, q) => p[0] - q[0]);
    for (const [, px, py, ang, L, w, v] of list) leaf(px, py, ang, L, w, v);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// The leaves since 2026-12-17: 'roble', some two hundred leaves of their true size (a card is about a metre and a half) in sprays,
// with gaps between them at the edge and the inner ones in shade; 'fina', smaller and closer. Under them, a faint veil that the
// cut takes away from near by, but that keeps the crown from thinning out far off, where the mipmaps average it in
function twigAtlas(x, W, kind, leaf, g, rnd) {
  const fine = kind === 'fina', C = W / 2, R = W * 0.47, list = [], sprays = fine ? 15 : 11;
  const veil = x.createRadialGradient(C, C, 0, C, C, R); veil.addColorStop(0, 'rgba(96,96,96,0.46)'); veil.addColorStop(0.7, 'rgba(96,96,96,0.4)'); veil.addColorStop(1, 'rgba(96,96,96,0)');
  x.fillStyle = veil; x.fillRect(0, 0, W, W);
  x.lineCap = 'round';
  for (let s = 0; s < sprays; s++) {
    // (a spray: a twig from near the middle outwards, bent, with its leaves to both sides and one at its tip)
    const a = (s / sprays) * Math.PI * 2 + (rnd() - 0.5) * 0.5, r0 = R * (0.08 + rnd() * 0.3), len = (R - 8 - r0) * (0.72 + rnd() * 0.28), bend = (rnd() - 0.5) * 0.9, n = fine ? 22 : 15, pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n, b = a + bend * t * 0.5, d = r0 + len * t; pts.push([C + Math.cos(b) * d, C + Math.sin(b) * d, b, t]); }
    x.strokeStyle = 'rgb(74,66,56)'; x.lineWidth = fine ? 1.2 : 1.8; x.beginPath(); pts.forEach(([px, py], i) => (i ? x.lineTo(px, py) : x.moveTo(px, py))); x.stroke();
    pts.forEach(([px, py, b, t], i) => {
      const L = (fine ? 5 + rnd() * 3.5 : 8.5 + rnd() * 5) * (1 - 0.25 * t), sd = i === n ? 0 : i % 2 ? 1 : -1, ang = b + sd * (0.7 + rnd() * 0.5), off = L * 0.9;
      const lx = Math.max(L + 2, Math.min(W - L - 2, px + Math.cos(ang) * off)), ly = Math.max(L + 2, Math.min(W - L - 2, py + Math.sin(ang) * off)), f = Math.min(1, Math.hypot(lx - C, ly - C) / R);
      list.push([f + rnd() * 0.25, lx, ly, ang, L, L * (fine ? 0.5 : 0.44), 130 + 124 * f ** 0.85 + (rnd() - 0.5) * 46]);
    });
  }
  // (and loose ones that fill the middle)
  for (let i = 0; i < (fine ? 130 : 75); i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * R * 0.72, L = fine ? 5 + rnd() * 4 : 8 + rnd() * 6, f = d / R; list.push([f + rnd() * 0.2, C + Math.cos(a) * d, C + Math.sin(a) * d, rnd() * 6.283, L, L * 0.46, 122 + 122 * f ** 0.85 + (rnd() - 0.5) * 44]); }
  list.sort((p, q) => p[0] - q[0]);
  for (const [, px, py, ang, L, w, v] of list) leaf(px, py, ang, L, w, v);
}
// A fir's bough seen from above: its stem from the top of the picture down, twigs to both sides that point forwards and, on them
// and on the stem, the needles, close; the young ones of the tips lighter
function firAtlas() {
  const W = 256, c = document.createElement('canvas'); c.width = c.height = W;
  const x = c.getContext('2d'); let seed = 31; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, C = W / 2;
  const grey = v => { const k = Math.max(0, Math.min(255, Math.round(v))); return `rgb(${k},${k},${k})`; };
  const wide = t => C * 0.94 * Math.min(1, 0.34 + t * 2.4) * Math.min(1, (1 - t) * 1.75) ** 0.8;
  x.lineCap = 'round';
  // (the veil, as in twigAtlas: the far mipmaps stay whole)
  x.fillStyle = 'rgba(96,96,96,0.42)'; x.beginPath(); x.moveTo(C, 0);
  for (const sd of [1, -1]) for (let i = 0; i <= 20; i++) { const t = sd > 0 ? i / 20 : 1 - i / 20; x.lineTo(C + sd * wide(t) * 0.86, t * W); }
  x.fill();
  const spray = (x0, y0, x1, y1, v0, v1, need) => {
    const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(3, Math.round(L / 2.6)), a = Math.atan2(y1 - y0, x1 - x0);
    x.strokeStyle = 'rgb(84,72,58)'; x.lineWidth = 2; x.beginPath(); x.moveTo(x0, y0); x.lineTo(x1, y1); x.stroke();
    for (let i = 0; i <= n; i++) {
      const t = i / n, px = x0 + (x1 - x0) * t, py = y0 + (y1 - y0) * t, l = need * (1 - 0.45 * t) * (0.8 + rnd() * 0.4);
      for (const sd of [-1, 1]) { const b = a + sd * (0.85 - 0.35 * t) + (rnd() - 0.5) * 0.3; x.strokeStyle = grey((v0 + (v1 - v0) * t) * (sd < 0 ? 1.06 : 0.88) * (0.86 + rnd() * 0.28)); x.lineWidth = 1.9; x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(b) * l, py + Math.sin(b) * l); x.stroke(); }
    }
  };
  for (let i = 0; i < 17; i++) for (const sd of [-1, 1]) {
    const t = (i + 0.4 + rnd() * 0.5) / 17.4, w = wide(Math.min(0.97, t + 0.08)) * (0.82 + rnd() * 0.2), y0 = t * W * 0.95, y1 = Math.min(W - 9, y0 + w * 0.62), x1 = C + sd * Math.max(4, w - 8);
    spray(C, y0, x1, y1, 120, 205, 11);
    if (w > 46) { const q = 0.55; spray(C + (x1 - C) * q, y0 + (y1 - y0) * q, C + (x1 - C) * (q + 0.16), Math.min(W - 8, y0 + (y1 - y0) * q + w * 0.4), 135, 215, 9); }
  }
  spray(C, 0, C, W - 9, 120, 225, 12);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// The needles of the Mediterranean pines (pines.js): a spray of twigs, each ending in its brush of long thin needles, open and
// with air between one brush and the next; the inner ones in shade. Drawn here, like the rest
function needleAtlas() {
  const W = 256, c = document.createElement('canvas'); c.width = c.height = W;
  const x = c.getContext('2d'); let seed = 47; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, C = W / 2, R = W * 0.47, tufts = [];
  const grey = v => { const k = Math.max(0, Math.min(255, Math.round(v))); return `rgb(${k},${k},${k})`; };
  const veil = x.createRadialGradient(C, C, 0, C, C, R); veil.addColorStop(0, 'rgba(104,104,104,0.46)'); veil.addColorStop(0.72, 'rgba(104,104,104,0.4)'); veil.addColorStop(1, 'rgba(104,104,104,0)');
  x.fillStyle = veil; x.fillRect(0, 0, W, W); x.lineCap = 'round';   // (as in twigAtlas: the far mipmaps stay whole)
  for (let i = 0; i < 40; i++) {
    const f = Math.sqrt((i + 0.5) / 40), a = i * 2.39996 + (rnd() - 0.5) * 0.5, d = R * 0.8 * f, px = C + Math.cos(a) * d, py = C + Math.sin(a) * d;
    x.strokeStyle = 'rgb(92,80,66)'; x.lineWidth = 2; x.beginPath(); x.moveTo(C + Math.cos(a + 0.4) * d * 0.35, C + Math.sin(a + 0.4) * d * 0.35); x.lineTo(px, py); x.stroke();
    tufts.push([f, px, py, a + (rnd() - 0.5) * 0.7]);
  }
  for (const [f, px, py, a] of tufts) for (let i = 0; i < 48; i++) {
    const b = a + (rnd() + rnd() - 1) * 1.75, L = Math.min(W * (0.09 + rnd() * 0.075), C - 3 - Math.hypot(px - C, py - C) * 0.72), q = rnd() * 5;
    x.strokeStyle = grey((118 + 112 * f) * (0.74 + rnd() * 0.42)); x.lineWidth = 1.15;
    x.beginPath(); x.moveTo(px + Math.cos(a) * q, py + Math.sin(a) * q); x.lineTo(px + Math.cos(a) * q + Math.cos(b) * L, py + Math.sin(a) * q + Math.sin(b) * L); x.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
let MATS;
const mats = () => (MATS ||= {
  // (the bark's photo is a reddish pine's: turned here to a grey-brown, each tree with its own tone on it, barkTone)
  bark: (() => { const t = bark(); t.repeat.set(2, 1); return mat(VEG ? { map: t, color: new THREE.Color().setRGB(0.9, 1.42, 1.95) } : { map: t }); })(),
  barkC: (() => { const t = bark(); t.repeat.set(1, 3); return mat({ map: t, color: '#b98878', roughness: 0.7 }); })(),   // (the cherry's: reddish, with its bands across)
  leaf: sway(mat({ flatShading: true, roughness: 0.95 }), 0.035, 0.7),
  solid: mat({ roughness: 0.6 }), rock: mat({ flatShading: true, roughness: 0.9 }), cactus: mat({ color: '#56704c', roughness: 0.7, flatShading: true }),
  palmTrunk: mat({ color: '#8f7a5c', roughness: 0.9 }), dry: mat({ color: '#7f6a4c', roughness: 1 }),
  snow: mat({ color: '#dfe4e6', roughness: 0.85 }),
  card: camFade(oneSided(sway(mat({ map: leafAtlas(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), 0.035, 0.7))),
  cardS: camFade(oneSided(sway(mat({ map: leafAtlas('fina'), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), 0.03, 0.8))),
  strand: camFade(oneSided(sway(mat({ map: leafAtlas('sauce'), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true }), 0.035, 0.6, true))),
  bough: VEG ? camFade(oneSided(sway(mat({ map: firAtlas(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85, vertexColors: true }), 0.035, 0.6, true))) : null,   // (the same program as the willow's strand)
  needle: VEG ? camFade(oneSided(sway(mat({ map: needleAtlas(), alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }), 0.03, 0.8))) : null,   // (the same program as cardS)
  strandB: camFade(oneSided(sway(mat({ map: leafAtlas('ramillas'), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.9, vertexColors: true }), 0.035, 0.6, true))),
  tier: sway(mat({ roughness: 0.95, side: THREE.DoubleSide, shadowSide: THREE.BackSide, flatShading: true }), 0.02, 0.6),
  rock2: matSurf({ map: rockFace(), flatShading: true, roughness: 0.92 }),
  frond2: sway(mat({ color: '#ffffff', side: THREE.DoubleSide, shadowSide: THREE.DoubleSide, roughness: 0.85 }), 0.05, 1.2),
  cactus2: mat({ color: '#ffffff', roughness: 0.75 }), snowRock: snowCap({ flatShading: true }),
  cutwood: mat({ vertexColors: true, roughness: 0.86, side: THREE.DoubleSide }),   // (a trunk cut: its stump's top, its broken end, the notch)
  petal: mat({ roughness: 0.8, side: THREE.DoubleSide }), puff: mat({ roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false, forceSinglePass: true }),
});
// Leaf colours by season (0 spring … 3 winter): the palette's (arte.js: HOJAS and SAUCE), by clumps.
// pickW: one of them, by how common each one is (u, from 0 to 1)
function pickW(P, u, w = P.w) {
  let sum = 0;
  for (const v of w) sum += v;
  let t = u * sum;
  for (let i = 0; i < w.length; i++) if ((t -= w[i]) < 0) return P.c[i];
  return P.c[P.c.length - 1];
}
// The tint of each broadleaf tree, by its spot: how far its crown strays from the season's colour, so they do not all come
// out the same. In spring, a little lighter or darker and more or less yellow; in summer, from bluish green to yellowish;
// in autumn, from those still green to those already reddish, and some brown, dull. The near tree uses it (in the
// colour of all its leaves, over each clump's) and the far one (impostor.js: the colour of its card), so they match; the
// atlas's samples go without it (o.neutral). It is a factor per channel, in linear space, like the instances' colour
const TINT = new THREE.Color();
export function leafTint(o, season, out = TINT) {
  if (o.neutral || season === 3) return out.setRGB(1, 1, 1);
  const a = ihash(Math.floor(o.x * 5) + 3, Math.floor(o.y * 5), 57), b = ihash(Math.floor(o.x * 5), Math.floor(o.y * 5) + 5, 59);
  let R = 1, G = 1, B = 1, v;
  if (season === 0) { v = 0.94 + 0.12 * b; R = 0.94 + 0.12 * a; B = 1.06 - 0.14 * a; }
  else if (season === 1) { v = 0.86 + 0.2 * b; R = 0.82 + 0.32 * a; G = 0.96 + 0.08 * a; B = 1.16 - 0.38 * a; }
  else {
    v = 0.9 + 0.16 * b;
    if (b < 0.16) { R = 0.9; G = 0.8; B = 0.78; }                                                  // pardo
    else if (a < 0.35) { const t = a / 0.35; R = 0.78 + 0.22 * t; G = 1.03 - 0.03 * t; B = 0.72 + 0.28 * t; }   // still green
    else if (a > 0.68) { const t = (a - 0.68) / 0.32; R = 1 + 0.08 * t; G = 1 - 0.26 * t; B = 1 - 0.22 * t; }   // reddish
  }
  // (the pear's leaves, a deeper green; in autumn it goes wine red and the cherry, orange)
  if (o.kind === 'pear') { if (season < 2) { R *= 0.9; B *= 0.92; } else { R *= 0.96; G *= 0.72; B *= 0.92; } }
  else if (o.kind === 'cherry') { if (season < 2) { R *= 1.03; G *= 1.02; B *= 0.86; } else { R *= 1.1; G *= 0.82; B *= 0.6; } }
  return out.setRGB(R * v, G * v, B * v);
}
// Which of the far atlas's two grown oaks it is (impostor.js, pick: the same sum): in autumn, each with its own mix
const variantOf = o => o.variant ?? (ihash(Math.floor(o.x * 3), Math.floor(o.y * 3), 91) < 0.5 ? 0 : 1);
// A leaf colour (hex) by f, tinted
const leafC = (c, f, tint) => col.set(c).multiplyScalar(f).multiply(tint).getHex();
// That of a crown's core: dark and a little dull, so what shows between the leaves reads as the shade inside the
// crown (the sun hits it full, and the leaves, with the atlas, come out at little more than half their colour: at 0.42
// orange or reddish balls showed through, and duller, grey ones, like stones)
const coreC = (c, f, tint) => { col.set(c).multiplyScalar(f).multiply(tint); const l = (col.r + col.g + col.b) / 3; return col.lerp(TINT2.setRGB(l, l, l), 0.25).getHex(); };
const TINT2 = new THREE.Color(), WHITE = new THREE.Color(1, 1, 1);
const PINE = tonos('#3f5240'), ALEPPO = ['#75834d', '#6a7a48', '#808c56', '#62734a'], STONE_PINE = ['#566b40', '#4c6039', '#607546', '#475a3a'];
// The blossom: how much of the crown's leaves it covers and its colours (the apple's, white with its pink buds; the pear's,
// white; the cherry's, before the leaves and pale pink). BURNT: after a frost
const BLOSSOM = {
  fruit: { k: 0.66, c: ['#f6e6e6', '#f2d2d6', '#faf3f0', '#ecc2ca'] }, pear: { k: 0.8, c: ['#f8f5ea', '#f3f0e2', '#fbfaf4'] }, cherry: { k: 0.92, c: ['#f6dde2', '#f2cdd6', '#f9e8ea'] },
};
const BURNT = ['#8f7c62', '#a08c70', '#7c6a54', '#94907a'];
const FRUIT_LOOK = {
  fruit: { n: 11, s: 0.085, c: ['#a8322a', '#b8402c', '#9c2c28', '#b86a30'], green: '#8a9a44' }, pear: { n: 11, s: 0.07, c: ['#b0a648', '#a39a3e', '#bca850', '#b28c40'], green: '#75863c' },
  cherry: { n: 10, s: 0.052, c: ['#8c1420', '#a01a26', '#78101c'], green: '#a8ac4a' },
};
const isFruit = kind => kind === 'fruit' || kind === 'pear' || kind === 'cherry';

// Instances of a piece: list = [{ p, s, r, c }]
function instanced(geo, material, list, { cast = true, receive = true } = {}) {
  const m = new THREE.InstancedMesh(geo, material, Math.max(1, list.length));
  m.count = list.length;
  list.forEach((it, i) => {
    tmp.position.set(...it.p);
    const s = typeof it.s === 'number' ? [it.s, it.s, it.s] : it.s || [1, 1, 1];
    tmp.scale.set(...s);
    tmp.rotation.set(...(it.r || [0, 0, 0]));
    tmp.updateMatrix();
    m.setMatrixAt(i, tmp.matrix);
    if (it.c) m.setColorAt(i, col.set(it.c));
  });
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
  m.castShadow = cast; m.receiveShadow = receive;
  m.computeBoundingSphere();
  return m;
}

// The pieces of a nature object, at (x, z) with the ground at height y. Returns the pieces by
// type in `out` ({ trunk: [], lump: [], … }), noting whose each one is (owner) so it can be shaken.
// A branch: a thin trunk from point a to point b
const XV = new THREE.Vector3(1, 0, 0), UP = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3(), turn = new THREE.Quaternion(), euler = new THREE.Euler();
function branch(push, a, b, w, type = 'trunk') {
  dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = dir.length();
  euler.setFromQuaternion(turn.setFromUnitVectors(UP, dir.normalize()));
  push(type, { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], s: [w, len, w], r: [euler.x, euler.y, euler.z] });
}

// The tone of a tree's bark, by its spot: from a pale grey to a dark brown, some greenish with moss; the pines', warmer
function barkTone(o) {
  if (o.neutral) return 0xffffff;
  const a = ihash(Math.floor(o.x * 5) + 9, Math.floor(o.y * 5), 63), b = ihash(Math.floor(o.x * 5), Math.floor(o.y * 5) + 9, 65), v = 0.72 + 0.5 * a, pine = o.kind === 'pine' || o.kind === 'snowPine' || o.kind === 'greatPine';
  return new THREE.Color().setRGB(v * (pine ? 1.12 : 1), v * (b > 0.75 ? 1.06 : 0.97), v * (pine ? 0.86 : b > 0.75 ? 0.84 : 0.96));
}
function pieces(o, season, out, owner, y = 0) {
  const x = o.x, z = o.y, h = ihash(Math.floor(x * 7), Math.floor(z * 7), 11), r = (k) => ihash(Math.floor(x * 13) + k, Math.floor(z * 13), 31 + k);
  const rot = r(1) * Math.PI * 2, tone = VEG ? barkTone(o.of || o) : null, push = (type, it) => { it.owner = owner; if (tone && type === 'trunk') it.c ||= tone; (out[type] ||= []).push(it); };
  const kind = o.kind;
  if (kind === 'swampTree') willow2(o, season, push, x, z, y, r, rot);
  else if (kind === 'oak' || isFruit(kind)) broadleaf2(o, season, push, x, z, y, r, rot);
  else if (kind === 'pine' || kind === 'snowPine') (!VEG ? pine2 : pineLook(o) === 'fir' ? fir : medPine)(o, season, push, x, z, y, r, rot);
  else if (kind === 'palm') palm2(o, season, push, x, z, y, r, rot);
  else if (kind === 'cactus') cactus2(o, season, push, x, z, y, r, rot);
  else if (kind === 'stump') stump(o, season, push, x, z, y);
  else if (kind === 'margarita' || kind === 'diente_leon') flower2(o, season, push, x, z, y, r);
  else if (kind === 'bush') bush2(o, season, push, x, z, y, r, rot, h);
  else if (kind === 'greatOak' || kind === 'greatChestnut' || kind === 'greatPine') greatTree(o, season, push, x, z, y, r, rot);
  else if (kind === 'tor' || kind === 'snowTor') tor(o, season, push, x, z, y, r);
  else if (kind === 'rock' || kind === 'boulder' || kind === 'snowBoulder') rock2(o, season, push, x, z, y, r, rot, h);
  else if (kind === 'deadBush') {
    for (let i = 0; i < 6; i++) { const a = rot + i * 1.05, t = 0.5 + r(i) * 0.4; push('twig', { p: [x + Math.cos(a) * 0.12, y + 0.22, z + Math.sin(a) * 0.12], s: [1, 0.5 + r(10 + i) * 0.2, 1], r: [Math.sin(a) * t, 0, -Math.cos(a) * t] }); }
  } else if (kind === 'sapling') {
    const tree = o.tree || 'oak';
    if (isFruit(tree)) return whip(tree, season, push, x, z, y, r, rot);
    push('twig', { p: [x, y + 0.25, z], s: [1.2, 0.5, 1.2] });
    const look = tree === 'pine' && VEG ? pineLook({ kind: tree, x, y: z }) : 'fir';
    if (look !== 'fir') {   // (a seedling of the Mediterranean ones: a few tufts of young needles on their stem, bluish)
      for (let i = 0; i < 6; i++) { dv.set(Math.cos(rot + i * 2.4), 0.5, Math.sin(rot + i * 2.4)).normalize(); euler.setFromQuaternion(qa.setFromUnitVectors(ZV, dv)); push('cardNeedle', { p: [x + dv.x * 0.07, y + 0.22 + i * 0.07, z + dv.z * 0.07], s: 0.32 - i * 0.025, r: [euler.x, euler.y, euler.z], c: darker(look === 'stone' ? '#5f7a52' : '#75874f', 1.05) }); }
    } else if (tree === 'pine') push('cone', { p: [x, y + 0.55, z], s: [0.22, 0.32, 0.22], c: PINE[0] });
    else for (let i = 0; i < 3; i++) push('lump', { p: [x + (i - 1) * 0.08, y + 0.5 + (i % 2) * 0.08, z], s: 0.12, c: HOJAS[season === 3 ? 1 : season].c[i] });
  }
}

// (each tree's age and measurements: world/treedims.js, the same for the near one and the far one)
const darker = (c, f) => col.set(c).multiplyScalar(f).getHex();
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), ZV = new THREE.Vector3(0, 0, 1), dv = new THREE.Vector3(), out3 = new THREE.Vector3();
// Oak and fruit tree: a trunk with its foot, branches that spread and a crown of several clumps, with a dark core and leaf
// cards outside (in winter they are left as branches). (The swamp willow goes apart: willow2)
function broadleaf2(o, season, push, x, z, y, r, rot) {
  const kind = o.kind, fruit = isFruit(kind), trunk = kind === 'cherry' ? 'trunkC' : 'trunk', { k, R, Ry, cy, th } = broadDims(o, y);
  // (how a fruit tree stands: farm.js, dress. Without one, as in its season, with no fruit: the far atlas's sample)
  const look = !fruit || season === 3 ? '' : o.look ?? (season === 0 ? 'b' : ''), bloom = look === 'b' || look === 'f' ? BLOSSOM[kind] : null;
  const pear = kind === 'pear', wk = pear ? 0.82 : 1, bare = season === 3, P = HOJAS[season], tint = leafTint(o, season).clone();
  // (in autumn, the grown oaks with the mix of their oak in the far atlas; the young ones and the rest, with the usual one)
  const wts = season === 2 && kind === 'oak' && ageOf(o) > 0.75 ? P.otono[variantOf(o)] : P.w;
  // (a slimmer trunk than before, that flares at its foot into roots going down into the ground, and leans a little)
  const wt = VEG ? 1.2 : 1.55, lx = VEG ? Math.cos(r(191) * 6.28) * R * 0.09 : 0, lz = VEG ? Math.sin(r(191) * 6.28) * R * 0.09 : 0;
  if (VEG) roots(push, trunk, x, z, y, r, rot, wt * k * wk, fruit ? 3 : 5);
  else push(trunk, { p: [x, y + 0.15, z], s: [2.3 * k * wk, 0.3, 2.3 * k * wk], r: [0, rot, 0] });   // the foot, wider
  // The trunk up to where the branches spread and, from there, the leader, thinner, up to the top of the crown
  const fork = y + th + (cy - y - th) * 0.5;
  if (VEG) branch(push, [x, y - 0.06, z], [x + lx, fork, z + lz], wt * k * wk, trunk);
  else push(trunk, { p: [x, (y + fork) / 2, z], s: [1.55 * k * wk, fork - y, 1.55 * k * wk], r: [0, rot, 0] });
  branch(push, [x + lx, fork - 0.05, z + lz], [x + Math.cos(rot) * R * 0.1, cy + Ry * 0.55, z + Math.sin(rot) * R * 0.1], (VEG ? 0.8 : 1.05) * k * wk, trunk);
  // The branches: 4 or 5 that leave the trunk and rise toward the crown, with their twigs (more, without leaves)
  const n = pear ? 5 : 4 + Math.floor(r(2) * 2), clumps = [[x, cy + Ry * (pear ? 0.62 : 0.25), z, R * 0.62]];
  for (let i = 0; i < n; i++) {
    const a = rot + (pear ? i * 2.4 : (i / n) * Math.PI * 2) + r(110 + i) * 0.5, d = R * (pear ? 0.42 - 0.06 * i / n : 0.5 + r(120 + i) * 0.15), by = th + (cy - y - th) * r(130 + i) * 0.6;
    // (the pear's boughs climb: one above another, up the whole of its crown)
    const end = [x + Math.cos(a) * d, pear ? cy + Ry * (-0.62 + 1.05 * (i + r(140 + i) * 0.4) / n) : cy + Ry * (r(140 + i) * 0.5 - 0.1), z + Math.sin(a) * d];
    { const q = VEG ? by / (fork - y) : 0; branch(push, [x + lx * q, y + by, z + lz * q], end, (VEG ? 0.6 : 0.75) * k, trunk); }
    clumps.push([...end, R * ((pear ? 0.58 : 0.45) + r(150 + i) * 0.12)]);
    for (let j = 0; j < (bare ? 3 : 2); j++) {
      const b = a + (j - 1) * 0.7 + r(160 + i * 3 + j) * 0.3, f = bare ? 0.38 : 0.22, e = [end[0] + Math.cos(b) * R * f, end[1] + R * (0.15 + r(170 + i * 3 + j) * 0.3) * f / 0.38, end[2] + Math.sin(b) * R * f];
      branch(push, end, e, 0.36 * k, trunk);
      if (bare) for (let m = 0; m < 2; m++) { const c = b + (m - 0.5) * 0.9; branch(push, e, [e[0] + Math.cos(c) * R * 0.22, e[1] + R * 0.2, e[2] + Math.sin(c) * R * 0.22], 0.16 * k, trunk); }
    }
  }
  if (bare) return;
  // (two or three clumps more, high up and to the sides, of different sizes: a crown with lobes and hollows, not a flat mushroom)
  if (VEG && !fruit) for (let i = 0, m = 2 + Math.floor(r(181) * 2); i < m; i++) { const a = rot + 0.7 + i * 2.2 + r(182 + i), d = R * (0.3 + r(185 + i) * 0.3); clumps.push([x + Math.cos(a) * d, cy + Ry * (0.3 + r(188 + i) * 0.35), z + Math.sin(a) * d, R * (0.36 + r(194 + i) * 0.16)]); }
  // The crown: each clump with its colour (nearly all its leaves of it and some of another: patches, as on a real tree),
  // with its dark core (the one that casts shadow) and the leaf cards around. Each card darker the deeper it is in its
  // clump, the more it faces down and the lower in the crown (the sky light that reaches it), and a little different from
  // the next one: the crown has depth, with the rim and the top lit. The colours of a tree's clumps are the palette's shared
  // out by how common each one is (by quantiles: with five or six clumps, at random whatever mix came out, and a far
  // tree's, from the atlas, did not match the near one's, which changed colour as one came closer), and each tree rotates
  // them: which clump gets each one. So the mix is the same near and far and from one tree to another, and what changes is
  // where each colour falls, and the tint (leafTint), which the far one carries too
  const nc = clumps.length, turnC = Math.floor(r(990) * nc), cc = clumps.map((_, i) => pickW(P, (((i + turnC) % nc) + 0.5) / nc, wts));
  // (the core, a little raised and squashed: under the clump there are hardly any leaves, and up close, looking up, it
  // showed as a dark ball; on top it goes no further than it used to. And small, well inside the leaves; the fruit trees',
  // more so, since they have fewer)
  const kl = fruit ? 0.75 : VEG ? 0.82 : 0.88;
  clumps.forEach(([cx, cY, cz, cr], i) => (!VEG || i <= n) && push('lump', { p: [cx, cY + cr * 0.06, cz], s: [cr * 0.48 * kl, cr * 0.36 * kl, cr * 0.48 * kl], r: [r(3) * 0.4, r(4), r(5) * 0.4], c: bloom ? coreC(look === 'f' ? '#6a5844' : '#b0a29c', 0.5, WHITE) : coreC(cc[i], VEG ? 0.62 : 0.28, tint) }));
  const cards = Math.round((fruit ? (VEG ? 50 : 70) : VEG ? 31 : 50) * ageOf(o) + (fruit ? 10 : 8));
  for (let i = 0; i < cards; i++) {
    const ci = i % clumps.length, [cx, cY, cz, cr] = clumps[ci], u = r(200 + i) * 1.5 - 0.5, f = r(300 + i) * Math.PI * 2, sq = Math.sqrt(1 - u * u);
    dv.set(sq * Math.cos(f), u, sq * Math.sin(f));
    const depth = r(400 + i), dist = cr * (0.5 + depth * 0.45);
    // (each card faces out of its clump and out of the whole crown, half and half, and a little up: the light goes round the tree)
    if (VEG) out3.set((cx + dv.x * dist - x) / R, (cY + dv.y * dist - cy) / Ry + 0.25, (cz + dv.z * dist - z) / R).normalize().lerp(dv, 0.5).normalize();
    qa.setFromUnitVectors(ZV, VEG ? out3 : dv); qb.setFromAxisAngle(ZV, r(500 + i) * 6.28); qa.multiply(qb); euler.setFromQuaternion(qa);
    const sz = cr * (VEG ? 1.14 + r(600 + i) * 0.72 : 1.1 + r(600 + i) * 0.6), hi = Math.max(0, Math.min(1, (cY - cy) / Ry + 0.5));
    // (the depth, from 0.82 to 1.08: with more, cards seen edge on came out as nearly black gashes; the atlas gives the rest)
    const light = (VEG ? 0.7 + 0.46 * depth : 0.82 + 0.26 * depth) * (0.86 + 0.18 * (u + 0.5) / 1.5) * (0.9 + 0.14 * hi) * (0.93 + 0.14 * r(800 + i));
    const at = { p: [cx + dv.x * dist, cY + dv.y * dist * 0.85, cz + dv.z * dist], s: [sz, sz, sz], r: [euler.x, euler.y, euler.z] };
    // (in blossom, most of the leaves are flowers: the same cards, of the small-leaved atlas, so it costs the same)
    if (bloom && r(900 + i) < bloom.k) { const B = look === 'f' ? BURNT : bloom.c; push('cardS', { ...at, c: new THREE.Color(B[Math.floor(r(850 + i) * B.length)]).multiplyScalar((look === 'f' ? 1.05 : 1.45) * light) }); continue; }   // (brighter than white: the leaves' picture is grey)
    push('card', { ...at, c: leafC(r(700 + i) < 0.75 ? cc[ci] : pickW(P, r(750 + i), wts), light, tint) });
  }
  if (look === 'r' || look === 'g') hangFruit(o, look === 'g', push, x, z, y, r, R, Ry, cy);
}
// The foot of a trunk (w times the model's): a short flare and its roots that come out of it and go down into the ground
function roots(push, type, x, z, y, r, rot, w, n = 5) {
  push(type, { p: [x, y + 0.04 * w, z], s: [w * 1.34, 0.5 * w, w * 1.34], r: [0, rot, 0] });
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * 6.283 + (r(960 + i) - 0.5) * 0.7, L = w * (0.36 + r(965 + i) * 0.2), h = w * (0.12 + r(970 + i) * 0.12);
    branch(push, [x + Math.cos(a) * w * 0.06, y + h, z + Math.sin(a) * w * 0.06], [x + Math.cos(a) * L, y - 0.1, z + Math.sin(a) * L], w * (0.4 + r(975 + i) * 0.24), type);
  }
}
// What hangs from a fruit tree, all round its crown: ripe or (green) small; the cherries, in pairs on their stalks
function hangFruit(o, green, push, x, z, y, r, R, Ry, cy) {
  const L = FRUIT_LOOK[o.kind], n = Math.round(L.n * Math.min(1, ageOf(o)) * (green ? 0.8 : 1));
  for (let i = 0; i < n; i++) {
    const a = r(60 + i) * Math.PI * 2, e = r(70 + i) * 1.25 - 0.62, d = R * (o.kind === 'pear' ? 0.86 : o.kind === 'cherry' ? 1 : 0.95), s = L.s * (green ? 0.6 : 0.88 + r(1100 + i) * 0.24), c = green ? L.green : L.c[i % L.c.length];
    const p = [x + Math.cos(a) * Math.cos(e) * d, cy + Ry * 0.1 + Math.sin(e) * Ry * 0.95, z + Math.sin(a) * Math.cos(e) * d];
    if (o.kind === 'fruit') { push('apple', { p, s, c }); continue; }
    if (o.kind === 'pear') { push('pear', { p, s, r: [(r(1120 + i) - 0.5) * 0.5, a, (r(1140 + i) - 0.5) * 0.5], c }); continue; }
    for (const q of [-1, 1]) {
      const b = a + 1.57, w = 0.045 + r(1120 + i) * 0.02, h = 0.11 + r(1140 + i * 2 + (q > 0 ? 1 : 0)) * 0.05;
      push('cherry', { p: [p[0] + Math.cos(b) * w * q, p[1] - h, p[2] + Math.sin(b) * w * q], s, c: green ? c : L.c[(i + (q > 0 ? 1 : 0)) % 3] });
      branch(push, [p[0] + Math.cos(b) * w * q, p[1] - h, p[2] + Math.sin(b) * w * q], p, 0.25, 'twig');
    }
  }
}
// A young fruit tree as it comes from Rosa's: a straight whip with its first leaves, tied to its stake
function whip(tree, season, push, x, z, y, r, rot) {
  const P = HOJAS[season === 3 ? 0 : season], H = tree === 'pear' ? 1.2 : 1.05, sx = Math.cos(rot) * 0.08, sz = Math.sin(rot) * 0.08;
  push('twig', { p: [x + sx, y + 0.36, z + sz], s: [0.95, 0.72, 0.95], r: [0.03, rot, -0.02] });
  push('twig', { p: [x, y + H / 2, z], s: [0.6, H, 0.6], r: [0.02, 0, 0.03] });
  push('twig', { p: [x + sx / 2, y + 0.6, z + sz / 2], s: [0.45, 0.1, 0.45], r: [Math.sin(rot) * 1.5, 0, -Math.cos(rot) * 1.5] });   // (its tie)
  const tips = [];
  for (let i = 0; i < 5; i++) {
    const a = rot + 0.8 + i * 2.4, t = tree === 'pear' ? 0.3 : 0.6, h = H * (0.5 + i * 0.1), l = 0.26 - i * 0.02, e = [x + Math.cos(a) * Math.sin(t) * l, y + h + Math.cos(t) * l, z + Math.sin(a) * Math.sin(t) * l];
    branch(push, [x, y + h, z], e, 0.3, 'twig'); tips.push(e);
  }
  if (season === 3) return;
  const tint = leafTint({ kind: tree, x, y: z }, season).clone();
  tips.push([x, y + H, z]);
  for (let i = 0; i < 18; i++) {
    const t = tips[i % tips.length], a = r(20 + i) * 6.28, u = r(40 + i) * 1.4 - 0.5, w = 0.2 + r(30 + i) * 0.1, q = Math.sqrt(1 - u * u * 0.8);
    dv.set(q * Math.cos(a), u, q * Math.sin(a)).normalize(); qa.setFromUnitVectors(ZV, dv); qb.setFromAxisAngle(ZV, r(60 + i) * 6.28); qa.multiply(qb); euler.setFromQuaternion(qa);
    push('cardS', { p: [t[0] + dv.x * 0.06, t[1] - 0.02 + dv.y * 0.06, t[2] + dv.z * 0.06], s: [w, w, w], r: [euler.x, euler.y, euler.z], c: leafC(pickW(P, r(50 + i)), 1.15 + 0.3 * r(80 + i), tint) });
  }
}
// Pine: a trunk straight to the top and seven tiers of branches that narrow, with drooping tips (and snow on top)
function pine2(o, season, push, x, z, y, r, rot) {
  const { k, H, th } = pineDims(o, y), snowy = o.kind === 'snowPine' || season === 3, n = 11;
  push('trunk', { p: [x, y + H * 0.37, z], s: [1.15 * k, H * 0.74, 1.15 * k], r: [0, rot, 0] });
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), cy = y + th + (H - th - 0.5 * k) * t + 0.3 * k, w = (1.05 * (1 - t) ** 1.1 + 0.2) * k, h = (0.75 - t * 0.3) * k;
    push('tier', { p: [x, cy, z], s: [w, h, w], r: [(r(95 + i) - 0.5) * 0.15, rot + i * 0.9, (r(97 + i) - 0.5) * 0.15], c: darker(PINE[Math.floor(r(80 + i) * PINE.length)], 0.85 + r(90 + i) * 0.25) });
    if (snowy) push('snowTier', { p: [x, cy + h * 0.16, z], s: [w * 0.82, h * 0.72, w * 0.82], r: [0, rot + i * 0.9, 0] });
  }
}

// The same pine, as a fir of boughs: they go up round the trunk as on a screw, closer and longer low down, the low ones drooping
// and those of the tip pointing up, none quite like the next; with snow, a white one lies on each (in the same mesh). Inside, two
// wide dark green pieces of trunk (the same mesh): what is between the boughs is dark, and what is behind is not painted. As tall and as wide as before
function fir(o, season, push, x, z, y, r, rot) {
  const { k, H, th } = pineDims(o, y), snowy = o.kind === 'snowPine' || season === 3, n = 62, lo = y + th * 0.9, hi = H - th * 0.9 - 0.42 * k;
  roots(push, 'trunk', x, z, y, r, rot, 0.95 * k);
  push('trunk', { p: [x, y + H * 0.41, z], s: [0.9 * k, H * 0.84, 0.9 * k], r: [0, rot, 0] });
  for (const [a, b, w] of [[0.02, 0.5, 1.7], [0.44, 0.82, 0.62]]) push('trunk', { p: [x, lo + hi * (a + b) / 2, z], s: [w * k, hi * (b - a), w * k], r: [0, rot, 0], c: new THREE.Color().setRGB(0.72, 1.02, 0.56) });
  for (let s = 0; s < n + 3; s++) {
    const tip = s >= n, t = tip ? 0.985 : 1 - (1 - s / n) ** 1.06, w = (1.1 * (1 - t) ** 0.88 + 0.22) * k;
    const a = rot + (tip ? s * 2.094 : s * 2.4) + (r(1200 + s) - 0.5) * 0.6, L = w * (tip ? 0.95 : 0.82 + r(1300 + s) * 0.38), pitch = tip ? -1.15 : 0.34 - 0.22 * t + (r(1400 + s) - 0.5) * 0.4, W = L * (tip ? 0.6 : 0.92 + r(1500 + s) * 0.24 + 0.25 * t) + 0.2 * k;   // (towards the top they droop too and are wider: level, seen from below or from the side they were thin shelves round a dark pole)
    qa.setFromAxisAngle(UP, a); qb.setFromAxisAngle(XV, pitch); qa.multiply(qb); qb.setFromAxisAngle(ZV, (r(1600 + s) - 0.5) * 0.5); qa.multiply(qb); euler.setFromQuaternion(qa);
    const it = { p: [x, lo + hi * t + (r(1700 + s) - 0.5) * 0.14 * k, z], s: [W, L, L], r: [euler.x, euler.y, euler.z] };
    push('cardBough', { ...it, c: darker(PINE[Math.floor(r(1800 + s) * PINE.length)], (1.35 + 0.35 * t) * (0.78 + r(1900 + s) * 0.44)) });
    if (snowy) push('cardBough', { ...it, p: [it.p[0], it.p[1] + 0.05 * k, it.p[2]], s: [W * 0.86, L, L * 0.94], c: SNOW_C });
  }
}
// The two Mediterranean pines (pines.js says where). The Aleppo pine: a trunk that bends and leans, limbs that leave it at uneven
// heights and a loose round crown of separate clumps, with light between them. The stone pine: a straight bare trunk that opens
// high up into ribs, like those of an umbrella, under a wide low dome of clumps, flat below. The leaves are cards of needles
// (two triangles each); they cost as much as the fir or less
function medPine(o, season, push, x, z, y, r, rot) {
  const { k, H, th, R, trunk, look } = pineDims(o), stone = look === 'stone', snowy = season === 3, pal = stone ? STONE_PINE : ALEPPO, clumps = [], nA = 12;
  const lean = stone ? 0.16 * k : (0.4 + r(191) * 0.35) * k, la = r(192) * 6.283, at = t => {   // (where the trunk's middle is, t of the way up)
    const s = stone ? t * t : Math.sin(t * 2.4) * 1.1 - t * 0.35, w = stone ? 0 : Math.sin(t * 5.2) * 0.09 * k;
    return [x + Math.cos(la) * lean * s - Math.sin(la) * w, y + trunk * t, z + Math.sin(la) * lean * s + Math.cos(la) * w];
  };
  roots(push, 'trunk', x, z, y, r, rot, (stone ? 0.95 : 0.88) * k, 4);
  const knots = stone ? [0, 1] : [0, 0.34, 0.68, 1];
  for (let i = 1; i < knots.length; i++) { const a = at(knots[i - 1]), b = at(knots[i]); const q = i === 1 ? 0.04 : 0.05; branch(push, a.map((v, j) => v - (b[j] - v) * q), b, (stone ? 0.95 : [0.95, 0.74, 0.58][i - 1]) * k); }   // (each piece about as thick as the one below ends)
  const top = at(1), n = stone ? 7 : 5, G = 2.39996;
  if (stone) {
    const base = y + th + 0.45 * k;
    clumps.push([top[0], y + H - 0.62 * k, top[2], 0.82 * k]);
    for (let i = 0; i < 12; i++) { const out = i >= 5, a = rot + (out ? (i - 5) * 0.8976 : i * 1.2566 + 0.4) + (r(110 + i) - 0.5) * 0.4, d = R * (out ? 0.68 + r(120 + i) * 0.1 : 0.36); clumps.push([top[0] + Math.cos(a) * d, base + (out ? 0.02 + r(130 + i) * 0.14 : 0.48 + r(130 + i) * 0.12) * k, top[2] + Math.sin(a) * d, (out ? 0.66 : 0.74) * k]); }
    for (let i = 0; i < n; i++) { const c = clumps[6 + i], f = at(0.84 + r(140 + i) * 0.14); branch(push, f, [c[0] + (f[0] - c[0]) * 0.1, c[1] - 0.04 * k, c[2] + (f[2] - c[2]) * 0.1], (0.3 + r(150 + i) * 0.12) * k); }
    branch(push, at(0.96), [top[0], y + H - 0.8 * k, top[2]], 0.6 * k);
  } else {
    const cy = y + (H + th) / 2 + 0.05 * k, Ry = (H - th) / 2;   // (an oval of clumps, each on its own, big ones and small ones)
    for (let i = 0; i < nA; i++) {
      const t = (i + 0.5) / nA, up = 0.94 - 1.66 * t, rr = Math.sqrt(Math.max(0.1, 1 - up * up)), a = rot + i * G + (r(110 + i) - 0.5) * 0.5, d = R * 0.7 * rr * (0.78 + r(120 + i) * 0.4);
      clumps.push([top[0] * 0.6 + x * 0.4 + Math.cos(a) * d, cy + Ry * 0.74 * up + (r(130 + i) - 0.5) * 0.4 * k, top[2] * 0.6 + z * 0.4 + Math.sin(a) * d, R * (0.29 + r(140 + i) * 0.15)]);
    }
    for (let i = 0; i < n; i++) { const c = clumps[nA - 1 - i * 2], f = at(0.6 + i * 0.09 + r(150 + i) * 0.05); branch(push, f, [c[0], c[1] - 0.1 * k, c[2]], (0.4 - i * 0.03) * k); }
    branch(push, at(0.97), [clumps[0][0], clumps[0][1], clumps[0][2]], 0.6 * k);
  }
  const per = Math.round(9 * Math.min(1, ageOf(o) + 0.1)), cx0 = top[0], cz0 = top[2], lo = y + th, hi = y + H;
  clumps.forEach(([cx, cY, cz, cr], ci) => {
    const tone = pal[Math.floor(r(700 + ci) * pal.length)];
    for (let j = 0; j < per; j++) {
      const s = ci * 17 + j, u = stone ? r(1200 + s) * 1.25 - 0.25 : r(1200 + s) * 1.6 - 0.6, f = (j + r(1400 + s)) * G, sq = Math.sqrt(1 - u * u), depth = r(1600 + s), d = cr * (0.42 + depth * 0.4), flat = stone ? 0.55 : 0.82;
      dv.set(sq * Math.cos(f), u, sq * Math.sin(f));
      const p = [cx + dv.x * d, cY + dv.y * d * flat, cz + dv.z * d];
      // (each card faces out of its clump and out of the whole crown, half and half, and up: the light goes round the tree)
      out3.set((p[0] - cx0) / R, stone ? 0.9 : (p[1] - (lo + hi) / 2) / (hi - lo) + 0.35, (p[2] - cz0) / R).normalize().lerp(dv, 0.5).normalize();
      qa.setFromUnitVectors(ZV, out3); qb.setFromAxisAngle(ZV, r(1800 + s) * 6.28); qa.multiply(qb); euler.setFromQuaternion(qa);
      const sz = cr * (1.12 + r(2000 + s) * 0.5), light = (0.78 + 0.34 * depth) * (0.8 + 0.28 * Math.max(0, Math.min(1, (p[1] - lo) / (hi - lo)))) * (0.9 + 0.2 * r(2200 + s)), it = { p, s: [sz, sz, sz], r: [euler.x, euler.y, euler.z] };
      const white = snowy && u > 0.45 && j % 2;
      push('cardNeedle', { ...it, c: white ? SNOW_C : darker(r(2400 + s) < 0.75 ? tone : pal[Math.floor(r(2600 + s) * pal.length)], light * 1.45) });
    }
  });
}
const SNOW_C = new THREE.Color('#dfe4e6').multiplyScalar(1.45);   // (brighter than white: the picture is grey)

// A great tree (PLAN-R7 §3.6.2): an old oak, chestnut or pine, two or three times as big as any other and of its own shape: a
// thick trunk on its roots, low limbs that go far out and bend, and a crown of many clumps of the usual leaves (the leaves are
// not bigger: there are more of them). o.k: how big (1: the great trees; 1.3: the council's oak)
function greatTree(o, season, push, x, z, y, r, rot) {
  const K = o.k || 1, pine = o.kind === 'greatPine', chest = o.kind === 'greatChestnut', bare = season === 3 && !pine, snowy = season === 3 || o.snow, P = HOJAS[season];
  const tint = leafTint(o, season).clone(); if (chest) tint.multiply(TINT2.setRGB(1.06, 1.02, 0.86));
  const limb = (a, b, w0, w1 = w0 * 0.8) => { dir.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = dir.length(); euler.setFromQuaternion(turn.setFromUnitVectors(UP, dir.normalize())); push('trunk', { p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], s: [w0, len * 1.04, w0], r: [euler.x, euler.y, euler.z] }); void w1; };
  // (the trunk of the models is 0.2 m across its foot: w is how many times that)
  const W = (pine ? 3.0 : 4.1) * K, th = (pine ? 5.2 : 2.5) * K;
  push('trunk', { p: [x, y - 0.28 * K, z], s: [W * 1.55, 1.5 * K, W * 1.5], r: [0, rot, 0] });   // (down into the ground, which may slope)
  push('trunk', { p: [x, y + 0.75 * K, z], s: [W * 1.18, 1.1 * K, W * 1.12], r: [0.02, rot + 0.6, 0.03] });
  push('trunk', { p: [x, y + th * 0.5, z], s: [W, th, W * 0.94], r: [0.02, rot, -0.03] });
  for (let i = 0; i < 8; i++) { const a = rot + i * 0.785 + r(30 + i) * 0.4, L = (1.0 + r(40 + i) * 0.7) * K; limb([x + Math.cos(a) * L, y - 0.3, z + Math.sin(a) * L], [x + Math.cos(a) * W * 0.13, y + (0.55 + r(50 + i) * 0.4) * K, z + Math.sin(a) * W * 0.13], 1.15 * K * (0.8 + r(60 + i) * 0.5)); }
  // The crown: a dome of clumps (the stone pine's, wide and flat, on a clean trunk), and the limbs that go to the outer ones,
  // each in two bends
  const clumps = [], R = (pine ? 3.9 : 4.3) * K, Ry = (pine ? 1.0 : 3.0) * K, base = y + th + (pine ? 1.6 : 1.5) * K, nC = pine ? 19 : 27, G = 2.39996;
  for (let i = 0; i < nC; i++) {
    const t = (i + 0.5) / nC, up = pine ? Math.sqrt(1 - t) : 0.95 - 1.32 * t, rr = pine ? Math.sqrt(t) : Math.sqrt(Math.max(0.05, 1 - up * up)), a = rot + i * G + r(70 + i) * 0.5, d = R * rr * (0.82 + r(80 + i) * 0.16), cr = (pine ? 0.95 + r(90 + i) * 0.3 : 1.15 + r(90 + i) * 0.4) * K;
    clumps.push([x + Math.cos(a) * d, base + Ry * up * (0.85 + r(100 + i) * 0.2), z + Math.sin(a) * d, cr, pine ? 0.55 : 0.9, rr, a]);
  }
  if (!pine) for (let i = 0; i < 4; i++) { const a = rot + i * 1.57 + 0.4; clumps.push([x + Math.cos(a) * R * 0.4, base + Ry * 0.25, z + Math.sin(a) * R * 0.4, 1.5 * K, 1, 0.4, a]); }
  for (const [i, [cx, cY, cz, , , rr, a]] of clumps.entries()) {
    if (rr < (pine ? 0.45 : 0.6) && i % 2) continue;
    const h0 = y + th * (pine ? 0.86 + r(110 + i) * 0.14 : 0.66 + r(110 + i) * 0.3), low = cY < base, f = 0.45 + r(120 + i) * 0.12, b = a + (r(130 + i) - 0.5) * 0.5, D = Math.hypot(cx - x, cz - z), m1 = [x + Math.cos(b) * D * f, lerp3(h0, cY, low ? 0.72 : 0.6), z + Math.sin(b) * D * f], end = [cx, cY - 0.25 * K, cz];
    limb([x + Math.cos(b) * 0.12 * K, h0, z + Math.sin(b) * 0.12 * K], m1, (1.15 + r(140 + i) * 0.6) * K * (pine ? 0.8 : 1)); limb(m1, end, (0.6 + r(150 + i) * 0.25) * K);
    if (bare) for (let j = 0; j < 4; j++) { const c = a + (j - 1.5) * 0.65 + r(160 + i + j) * 0.3, e = [end[0] + Math.cos(c) * 1.0 * K, end[1] + (0.35 + r(170 + i * 4 + j) * 0.7) * K, end[2] + Math.sin(c) * 1.0 * K]; limb(end, e, 0.3 * K); for (let g = 0; g < 3; g++) limb(e, [e[0] + Math.cos(c + g - 1) * 0.6 * K, e[1] + (0.2 + r(180 + g + j) * 0.4) * K, e[2] + Math.sin(c + g - 1) * 0.6 * K], 0.14 * K); }
  }
  limb([x, y + th * 0.9, z], [x + 0.25 * K, base + Ry * 0.35, z - 0.15 * K], W * 0.55); limb([x + 0.22 * K, base + Ry * 0.3, z - 0.13 * K], [x - 0.1 * K, base + Ry * 0.8, z + 0.2 * K], W * 0.26);
  if (bare) return;
  const wts = season === 2 && !pine ? P.otono?.[variantOf(o)] || P.w : P.w, nc = clumps.length, col1 = i => (pine ? PINE[Math.floor(r(700 + i) * PINE.length)] : pickW(P, (((i * 7 + 3) % nc) + 0.5) / nc, wts));
  clumps.forEach(([cx, cY, cz, cr, fl], i) => push('lump', { p: [cx, cY - cr * 0.05, cz], s: [cr * 0.5, cr * 0.4 * fl, cr * 0.5], r: [r(3) * 0.4, r(4) + i, r(5) * 0.4], c: coreC(col1(i), 0.3, pine ? TINT.setRGB(1, 1, 1) : tint) }));
  const per = pine ? 20 : 16, top = Math.max(...clumps.map(c => c[1])), bot = Math.min(...clumps.map(c => c[1]));
  clumps.forEach(([cx, cY, cz, cr, fl], ci) => {
    for (let i = 0; i < per; i++) {
      const s0 = ci * 41 + i, u = r(200 + s0) * 1.55 - 0.55, f = r(1300 + s0) * 6.283, sq = Math.sqrt(Math.max(0, 1 - u * u));
      dv.set(sq * Math.cos(f), u, sq * Math.sin(f));
      const depth = r(2400 + s0), dist = cr * (0.5 + depth * 0.45), hi = Math.max(0, Math.min(1, (cY - bot) / Math.max(0.5, top - bot)));
      qa.setFromUnitVectors(ZV, dv); qb.setFromAxisAngle(ZV, r(3500 + s0) * 6.28); qa.multiply(qb); euler.setFromQuaternion(qa);
      const sz = cr * (1.0 + r(4600 + s0) * 0.5) * (pine ? 0.85 : 1), light = (0.8 + 0.28 * depth) * (0.84 + 0.2 * (u + 0.55) / 1.55) * (0.88 + 0.16 * hi) * (0.93 + 0.14 * r(5700 + s0)), c = r(6800 + s0) < 0.75 ? col1(ci) : pine ? PINE[0] : pickW(P, r(7900 + s0), wts);
      push(pine ? 'cardS' : 'card', { p: [cx + dv.x * dist, cY + dv.y * dist * 0.8 * fl, cz + dv.z * dist], s: [sz, sz, sz], r: [euler.x, euler.y, euler.z], c: pine ? darker(c, light * 1.9) : leafC(c, light, tint) });
    }
    if (pine && snowy) push('snow', { p: [cx, cY + cr * 0.42, cz], s: [cr * 0.62, cr * 0.14, cr * 0.62], r: [0, ci, 0] });
  });
}
const lerp3 = (a, b, t) => a + (b - a) * t;
// A tor: big boulders one on another, that one can climb (o.k: how big)
function tor(o, season, push, x, z, y, r) {
  for (const p of torParts(o)) {
    const it = { p: [x + p.x, y + p.h + p.sy * 0.16, z + p.y], s: [p.sx, p.sy, p.sz], r: [(r(40 + p.i) - 0.5) * 0.16, p.rot + p.i * 1.9, (r(60 + p.i) - 0.5) * 0.16] };
    push('rock' + p.v, { ...it, c: ROCK_C[(p.i + Math.floor(r(2) * 3)) % 3] });
    if (o.kind === 'snowTor' || season === 3) push('snowrock' + p.v, { ...it, p: [it.p[0], it.p[1] + 0.02, it.p[2]], s: it.s.map(w => w * 1.035) });
  }
}

// Palm: the curved trunk of eight ringed stretches and, at the top, twelve long arching fronds (the inner ones
// straighter), with coconuts underneath (unless they have just been picked)
function palm2(o, season, push, x, z, y, r, rot) {
  const { k, H } = palmDims(o, y), segs = 8, len = H / segs;
  let px = x, py = y, pz = z;
  for (let i = 0; i < segs; i++) {
    const tilt = 0.04 + i * 0.045, nx = px + Math.cos(rot) * Math.sin(tilt) * len, nz = pz + Math.sin(rot) * Math.sin(tilt) * len, ny = py + Math.cos(tilt) * len, w = (0.2 - i * 0.008) * Math.sqrt(k);
    push('palmSeg', { p: [(px + nx) / 2, (py + ny) / 2, (pz + nz) / 2], s: [w, len + 0.03, w], r: [Math.sin(rot) * tilt, 0, -Math.cos(rot) * tilt] });
    px = nx; py = ny; pz = nz;
  }
  push('palmSeg', { p: [px, py + 0.05, pz], s: [0.2 * Math.sqrt(k), 0.25, 0.2 * Math.sqrt(k)] });   // the head, where the fronds come from
  const green = tonos('#5d7044');
  for (let i = 0; i < 12; i++) {
    const inner = i < 4, a = rot + (i / (inner ? 4 : 8)) * Math.PI * 2 + (inner ? 0.4 : 0) + r(210 + i) * 0.3, pitch = inner ? -0.55 + r(220 + i) * 0.2 : -0.15 + r(230 + i) * 0.35, L = (inner ? 1.6 : 2.3) * k * (0.9 + r(240 + i) * 0.2);
    qa.setFromAxisAngle(UP, a); qb.setFromAxisAngle(XV, pitch); qa.multiply(qb); euler.setFromQuaternion(qa);
    push('frond2', { p: [px, py + 0.1, pz], s: [L, L, L], r: [euler.x, euler.y, euler.z], c: darker(green[i % green.length], season === 2 ? 0.95 : 1 + r(250 + i) * 0.15) });
  }
  if (!o.bare) for (let i = 0; i < 4; i++) { const a = rot + i * 1.6; push('coconut', { p: [px + Math.cos(a) * 0.16, py - 0.12 - (i % 2) * 0.06, pz + Math.sin(a) * 0.16], s: 0.1, c: '#5a4228' }); }
}
// Cactus: a ribbed trunk with a round tip and one or two arms that leave sideways and rise, of the same thickness
function cactus2(o, season, push, x, z, y, r, rot) {
  const k = cactusK(o), th = 2.2 * k, w = 0.2 * Math.sqrt(k), c = tonos('#6a8058')[0];
  push('rib', { p: [x, y + th / 2, z], s: [w, th, w], r: [0, rot, 0], c });
  push('ribTop', { p: [x, y + th, z], s: [w, w * 0.8, w], r: [0, rot, 0], c });
  for (const sd of [1, -1]) {
    if (r(90 + sd) < 0.25) continue;
    const hy = y + th * (sd > 0 ? 0.38 : 0.5), out = 0.32 * k, up = th * (0.25 + r(95 + sd) * 0.15), aw = w * 0.75, cx = Math.cos(rot) * sd, cz = Math.sin(rot) * sd;
    push('rib', { p: [x + cx * out / 2, hy, z + cz * out / 2], s: [aw, out, aw], r: [Math.sin(rot) * 1.57 * sd, 0, -Math.cos(rot) * 1.57 * sd], c });
    push('cactusTop', { p: [x + cx * out, hy, z + cz * out], s: aw, c });   // the elbow
    push('rib', { p: [x + cx * out, hy + up / 2, z + cz * out], s: [aw, up, aw], c });
    push('ribTop', { p: [x + cx * out, hy + up, z + cz * out], s: [aw, aw * 0.8, aw], c });
  }
  if (season === 0) for (let i = 0; i < 3; i++) push('bloom', { p: [x + (i - 1) * w * 0.5, y + th + w * 0.7, z], s: 0.07, c: ['#e8607a', '#f0d040', '#e8607a'][i] });
}
// Weeping willow: a short thick trunk that soon opens into three or four arms that rise and arch outward, with a
// dark core (the shade inside) and, on top, the crown made of hanging twigs (GEO.strand): they leave the top, lie
// over the dome and fall, in three layers: those of the crown's top, short, which cover it from above; the middle ones, and
// the outer ones, the curtain, which fall nearly to the ground (some more than others), with a few clumps of small leaves
// covering the top. Seen from above it is a lobed dome of twigs spreading outward; from the side, a curtain. Each
// twig, in one of SAUCE's colours, with the tree's tint; in winter, bare: only the golden twigs, with no
// core or clumps
function willow2(o, season, push, x, z, y, r, rot) {
  const { k, H, Ry, cy } = broadDims(o, y), R = 2.1 * k, fork = y + 1.25 * k, bare = season === 3, P = SAUCE[season], tint = leafTint(o, season).clone();
  push('trunk', { p: [x, y + 0.15, z], s: [2.7 * k, 0.3, 2.7 * k], r: [0, rot, 0] });
  push('trunk', { p: [x, (y + fork) / 2, z], s: [2.1 * k, fork - y, 2.1 * k], r: [0.06, rot, 0.04] });
  const n = 3 + Math.floor(r(2) * 2), arms = [];
  for (let i = 0; i < n; i++) {
    const a = rot + (i / n) * Math.PI * 2 + r(110 + i) * 0.6, mid = [x + Math.cos(a) * R * 0.45, cy + Ry * 0.35, z + Math.sin(a) * R * 0.45], end = [x + Math.cos(a) * R * 0.8, cy + Ry * 0.2, z + Math.sin(a) * R * 0.8];
    branch(push, [x, fork - 0.1, z], mid, 1.2 * k); branch(push, mid, end, 0.65 * k);
    arms.push(a);
  }
  if (!bare) push('lump', { p: [x, cy + Ry * 0.02, z], s: [R * 0.58, Ry * 0.46, R * 0.58], r: [0, rot, 0], c: leafC(P.c[0], 0.5, tint) });   // (the colour of the twigs, a little dark: what shows between them, from above, makes no dark stripes, as in a palm)
  // Over each arm the crown bulges (higher and wider): seen from above it is not a smooth circle but lobed,
  // one lobe per arm, like a real willow's. lobe(f): from 0 (between two arms) to 1 (over one)
  const lobe = f => { let m = 0; for (const a of arms) m = Math.max(m, Math.cos(Math.atan2(Math.sin(f - a), Math.cos(f - a)) * n / 2)); return m * m; };
  // The colour, by lobes: each arm with one from the palette (shared out by how common each one is, in the order that falls
  // to this willow, like the oaks' clumps) and nearly all its twigs of it. Twig by twig, coloured stripes came out
  // from the centre and, from above, the willow looked like a palm
  const turnC = Math.floor(r(990) * n), armC = arms.map((_, j) => pickW(P, (((j + turnC) % n) + 0.5) / n));
  const colorAt = (f, u, u2) => { let best = 0, bd = 9; arms.forEach((a, j) => { const dd = Math.abs(Math.atan2(Math.sin(f - a), Math.cos(f - a))); if (dd < bd) { bd = dd; best = j; } }); return u < 0.72 ? armC[best] : pickW(P, u2); };
  // The twigs. Each layer: how many, how far from the centre and at what height (of H) they start, how far they reach out
  // (of R), down to what height above the ground they fall (of H; the outer one, see below), their width (of R) and how
  // much light reaches them. Those of the top start anywhere up high (not all from the centre: from above, that looked
  // like a palm) and outward more or less; those of the other two layers, in a ring, outward
  const age = ageOf(o), top = y + H, type = bare ? 'cardStrandB' : 'cardStrand', yaw = (dx, dz) => Math.atan2(dx, dz);
  // (the layers' heights overlap: staggered, the curtain's elbow fell below the dome and some willows,
  // from above, looked like a two-roofed pagoda)
  const layers = [
    { n: Math.round(11 + 5 * age), d: [0, 0.34], h: [0.95, 1.01], reach: [0.32, 0.48], low: [0.5, 0.66], w: [0.4, 0.54], light: 1.08, crown: true },
    { n: bare ? 0 : Math.round(9 + 4 * age), d: [0.2, 0.3], h: [0.86, 0.97], reach: [0.44, 0.58], low: [0.3, 0.48], w: [0.42, 0.54], light: 0.97 },
    { n: Math.round(14 + 5 * age), d: [0.34, 0.46], h: [0.84, 0.94], reach: [0.46, 0.62], low: null, w: [0.36, 0.5], light: 1 },
  ];
  let s = 0;
  layers.forEach((L, li) => {
    for (let i = 0; i < L.n; i++, s++) {
      // (each twig with its own numbers: b, in steps of 16; consecutive, the next one reused this one's for something
      // else)
      const b = 2000 + s * 16, q = (u, [a, c]) => a + (c - a) * u, ring = rot + ((i + (li % 2) * 0.5) / L.n) * Math.PI * 2 + (r(b) - 0.5) * (5 / L.n);
      // (the top's: any spot up high, by area, and outward from it by up to ±40°)
      const at = L.crown ? r(b + 1) * Math.PI * 2 : ring, rd = L.crown ? Math.sqrt(r(b + 2)) : r(b + 2), f = L.crown ? at + (r(b + 3) - 0.5) * 1.4 : ring, lb = lobe(at);
      const d = R * q(rd, L.d) * (0.85 + 0.25 * lb), dh = L.crown ? 0.1 * rd * rd : 0, ay = Math.min(top, y + H * (q(r(b + 4), L.h) - dh - 0.06 * (1 - lb))), reach = R * q(r(b + 5), L.reach) * (0.88 + 0.2 * lb);
      // (the curtain: some nearly to the ground and others to half height, so its edge is not an even skirt)
      const bottom = L.low ? y + H * q(r(b + 6), L.low) : y + 0.3 + (r(b + 7) < 0.45 ? r(b + 6) * 0.5 : 0.5 + r(b + 6) * 1.5);
      // (the light, from 0.9 to 1.1 from one to another: even, the crown looked like a thatched roof, and with more, from
      // above, rays came out, as in a palm; and lighter over the lobes)
      const light = L.light * (0.9 + 0.2 * r(b + 8)) * (0.93 + 0.12 * lb);
      // (turned outward, nodding a little up or down, so each one's elbow falls at another height and the dome's rim
      // is not a hard edge, and a little tilted)
      qa.setFromAxisAngle(UP, yaw(Math.cos(f), Math.sin(f))); qb.setFromAxisAngle(XV, (r(b + 10) - 0.5) * 0.16); qa.multiply(qb); qb.setFromAxisAngle(ZV, (r(b + 11) - 0.5) * 0.35); qa.multiply(qb); euler.setFromQuaternion(qa);
      push(type, { p: [x + Math.cos(at) * d, ay, z + Math.sin(at) * d], s: [R * q(r(b + 9), L.w), Math.max(0.6, ay - bottom), reach], r: [euler.x, euler.y, euler.z], c: leafC(colorAt(at, r(b + 12), r(b + 13)), light, tint) });
    }
  });
  // The top, covered: a few clumps of small leaves lying up high, where the twigs start (otherwise, from above,
  // the core showed through the centre, like a hole, with all the strips coming out of it)
  if (!bare) for (let i = 0, n = Math.round(6 + 5 * age); i < n; i++) {
    const b = 3000 + i * 10, a = r(b) * Math.PI * 2, d = R * 0.34 * Math.sqrt(r(b + 1)), u = 0.55 + r(b + 2) * 0.45, f = r(b + 3) * Math.PI * 2, sq = Math.sqrt(1 - u * u);
    dv.set(sq * Math.cos(f), u, sq * Math.sin(f)); qa.setFromUnitVectors(ZV, dv); qb.setFromAxisAngle(ZV, r(b + 4) * 6.28); qa.multiply(qb); euler.setFromQuaternion(qa);
    const sz = R * (0.36 + r(b + 5) * 0.16);
    push('cardS', { p: [x + Math.cos(a) * d, top - 0.3 - 0.3 * (d / R) - r(b + 6) * 0.15, z + Math.sin(a) * d], s: [sz, sz, sz], r: [euler.x, euler.y, euler.z], c: leafC(colorAt(a, r(b + 7), r(b + 9)), 1.05 + 0.1 * r(b + 8), tint) });
  }
}
// Bush: a few small clumps with their core and leaf cards, a little over a metre tall (with berries in summer or flowers
// in spring, and snow in winter)
function bush2(o, season, push, x, z, y, r, rot, h) {
  // Scrub of five clumps (one in the middle, taller, and four around), with the dark core, many small leaves
  // and a few twigs at the foot; with berries in summer or flowers in spring, and snow in winter
  const k = 1.1 + h * 0.35, P = HOJAS[season], tint = leafTint(o, season).clone(), clumps = [[x, y + 0.5 * k, z, 0.4 * k]];
  for (let i = 0; i < 4; i++) { const a = rot + i * 1.57 + r(10 + i) * 0.5, d = (0.3 + r(15 + i) * 0.1) * k; clumps.push([x + Math.cos(a) * d, y + (0.28 + r(20 + i) * 0.14) * k, z + Math.sin(a) * d, (0.28 + r(25 + i) * 0.08) * k]); }
  // (each clump of one colour, as in the trees)
  const cc = clumps.map((_, i) => pickW(P, r(1000 + i)));
  clumps.forEach(([cx, cY, cz, cr], i) => push('lump', { p: [cx, cY + cr * 0.06, cz], s: [cr * 0.36, cr * 0.28, cr * 0.36], r: [r(3) * 0.4, r(4), 0], c: leafC(cc[i], 0.6, tint) }));   // (small: it showed as a smooth ball)
  for (let i = 0; i < 4; i++) { const a = rot + i * 1.6 + 0.4; push('twig', { p: [x + Math.cos(a) * 0.12 * k, y + 0.12, z + Math.sin(a) * 0.12 * k], s: [1.4, 0.3, 1.4], r: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5] }); }
  for (let i = 0; i < 36; i++) {
    const ci = i % clumps.length, [cx, cY, cz, cr] = clumps[ci], u = r(200 + i) * 1.5 - 0.5, f = r(300 + i) * Math.PI * 2, sq = Math.sqrt(1 - u * u);
    dv.set(sq * Math.cos(f), u, sq * Math.sin(f)); qa.setFromUnitVectors(ZV, dv); qb.setFromAxisAngle(ZV, r(500 + i) * 6.28); qa.multiply(qb); euler.setFromQuaternion(qa);
    const depth = r(400 + i), dist = cr * (0.45 + depth * 0.5), sz = cr * (0.95 + r(600 + i) * 0.45), light = (0.92 + 0.36 * depth) * (0.9 + 0.2 * (u + 0.5) / 1.5) * (1.02 + r(800 + i) * 0.18);
    // (in winter the snow lies on the leaves that face up, as on the Aleppo pine's needles: most of the top of each clump white)
    const white = season === 3 && u > 0.5 && i % 3 !== 0;
    push('cardS', { p: [cx + dv.x * dist, Math.max(y + 0.08, cY + dv.y * dist * 0.85), cz + dv.z * dist], s: [sz, sz, sz], r: [euler.x, euler.y, euler.z], c: white ? SNOW_C : leafC(r(700 + i) < 0.75 ? cc[ci] : pickW(P, r(750 + i)), light, tint) });
  }
  if (season === 1 && h < 0.5) for (let i = 0; i < 12; i++) { const a = r(60 + i) * 6.28, d = (0.3 + r(90 + i) * 0.1) * k; push('apple', { p: [x + Math.cos(a) * d, y + (0.3 + r(80 + i) * 0.45) * k, z + Math.sin(a) * d], s: 0.03, c: '#2e2e6a' }); }
  if (season === 0 && h > 0.5) for (let i = 0; i < 14; i++) { const a = r(60 + i) * 6.28, d = (0.32 + r(90 + i) * 0.1) * k; push('bloom', { p: [x + Math.cos(a) * d, y + (0.32 + r(80 + i) * 0.5) * k, z + Math.sin(a) * d], s: 0.04, c: ['#e87aa0', '#f0d84a', '#f4f0e8', '#a888e8'][i % 4] }); }
  // (and a cushion of it on each clump, sunk into its leaves: the user, 2026-12-24, «discos planos de nieve flotando encima de los
  // arbustos, separados del arbusto»: there was one flat disc over the whole bush, above its leaves)
  if (season === 3) clumps.forEach(([cx, cY, cz, cr], i) => push('snow', { p: [cx, cY + cr * 0.48, cz], s: [cr * 0.6, cr * 0.24, cr * 0.6], r: [0, rot + i, 0] }));
}
// Rock and boulder: rocks with irregular faces, half buried, with the stone's texture; the boulders with another beside
// them and veins of ore showing
const ROCK_C = ['#aca69c', '#a09a90', '#b4aea4'];
function rock2(o, season, push, x, z, y, r, rot, h) {
  const big = o.kind !== 'rock', s = big ? 0.8 + h * 0.2 : 0.3 + h * 0.14, v = 'rock' + Math.floor(r(7) * 3);
  push(v, { p: [x, y + s * 0.12, z], s: [s * (1.05 + r(1) * 0.35), s * (big ? 0.95 : 0.8), s * (0.95 + r(8) * 0.2)], r: [(r(9) - 0.5) * 0.2, rot, (r(10) - 0.5) * 0.2], c: ROCK_C[Math.floor(r(2) * 3)] });
  if (big) {
    push('rock' + ((Math.floor(r(7) * 3) + 1) % 3), { p: [x + Math.cos(rot) * s * 0.75, y + s * 0.05, z + Math.sin(rot) * s * 0.75], s: [s * 0.55, s * 0.5, s * 0.5], r: [0, rot * 2, 0], c: ROCK_C[(Math.floor(r(2) * 3) + 1) % 3] });
    for (let i = 0; i < 4; i++) { const a = rot + 0.8 + i * 1.6, e = r(5 + i) * 0.4; push('gem', { p: [x + Math.cos(a) * s * 0.95, y + s * (0.25 + e * 0.3), z + Math.sin(a) * s * 0.92], s: 0.085, r: [r(i), r(i + 1), 0], c: ['#d8844a', '#b8c2ce', '#f0c840', '#d8844a'][i] }); }
  }
  // (the snow, stuck to the rock: the same shape a little bigger, only the top part)
  if (o.kind === 'snowBoulder' || season === 3) push('snow' + v, { p: [x, y + s * 0.12 + 0.015, z], s: [s * (1.05 + r(1) * 0.35) * 1.04, s * (big ? 0.95 : 0.8) * 1.04, s * (0.95 + r(8) * 0.2) * 1.04], r: [(r(9) - 0.5) * 0.2, rot, (r(10) - 0.5) * 0.2] });
}

// Daisy and dandelion (flowers3d.js): a rosette of lying leaves and three to five flowers, each on its stem
// slightly tilted, with the head facing the way it leans. In summer and autumn some of the dandelions are already
// clocks (the white ball), and in autumn fewer flowers are left. (In winter none come out: gen.js, flowerShows)
const FLOWER_PART = new Set(['petals', 'disc', 'dandelion', 'dome', 'cup', 'puff', 'leafD', 'leafT', 'stem']);
const qf = new THREE.Quaternion(), ef = new THREE.Euler(), vf = new THREE.Vector3(), FLOWER_K = 1.7;   // (the heads, a little bigger, so they can be seen)
function flower2(o, season, push, x, z, y, r) {
  const daisy = o.kind === 'margarita', C = FLOWER_COLORS, n = (season === 2 ? 2 : 3) + Math.floor(r(1) * 3);
  for (let i = 0, nl = daisy ? 8 : 6; i < nl; i++) push(daisy ? 'leafD' : 'leafT', { p: [x, y + 0.003, z], s: (0.85 + r(20 + i) * 0.45) * 1.4, r: [0, r(2) * 6.28 + i * 2.4, 0.1 + r(30 + i) * 0.3], c: C[daisy ? 'leafD' : 'leafT'] });
  for (let i = 0; i < n; i++) {
    const a = r(40 + i) * 6.28, d = 0.02 + r(50 + i) * 0.14, bx = x + Math.cos(a) * d, bz = z + Math.sin(a) * d;
    const h = (daisy ? 0.2 : 0.22) + r(60 + i) * (daisy ? 0.12 : 0.16), la = r(70 + i) * 6.28, lean = 0.06 + r(80 + i) * 0.2, k = FLOWER_K;
    vf.set(Math.cos(la) * Math.sin(lean), Math.cos(lean), Math.sin(la) * Math.sin(lean));
    ef.setFromQuaternion(qf.setFromUnitVectors(UP, vf));
    const R = [ef.x, ef.y, ef.z], top = [bx + vf.x * h, y + vf.y * h, bz + vf.z * h];
    push('stem', { p: [bx + vf.x * h / 2, y + vf.y * h / 2, bz + vf.z * h / 2], s: [0.008, h, 0.008], r: R, c: C.stem });
    if (daisy) { push('petals', { p: top, s: k, r: R, c: C.petals }); push('disc', { p: top, s: k, r: R, c: C.disc }); continue; }
    push('cup', { p: top, s: k, r: R, c: C.cup });
    const puff = season > 0 && r(90 + i) < (season === 1 ? 0.35 : 0.7);
    push(puff ? 'puff' : 'dandelion', { p: puff ? [top[0], top[1] + 0.022 * k, top[2]] : top, s: k, r: R, c: C[puff ? 'puff' : 'dandelion'] });
    if (!puff) push('dome', { p: top, s: k, r: R, c: C.dome });
  }
}

const CARD_DEPTH = {};
// A chunk's meshes from its nature objects. shadows: whether they cast shadow (what is near)
export function buildNatureChunk(objs, season, groundY, shadows = true) {
  const steps = buildNatureSteps(objs, season, groundY, shadows);
  let r = steps.next();
  while (!r.done) r = steps.next();
  return r.value;
}
// The same by steps (World3D.updateNature, with its time a frame): a yield after each object's pieces and after each kind's
// instanced mesh, and at the end the same { group, owners, flowers }. A block of trees came in some 20-40 ms at once on the Air,
// riding; so it goes over a few frames, and nothing of it is shown until it is all made
export function* buildNatureSteps(objs, season, groundY, shadows = true) {
  const M = mats(), out = {}, owners = new Map(), group = new THREE.Group(), flowers = [];
  for (const o of objs) { const owner = o.key; pieces(o, season, out, owner, groundY(o.x, o.y)); yield; }
  const spec = {
    trunk: [GEO.trunk, M.bark], trunkC: [GEO.trunk, M.barkC], pear: [GEO.pear, M.solid], cherry: [GEO.cherry, M.solid], lump: [GEO.lump, M.leaf], cone: [GEO.cone, M.leaf], snow: [GEO.lump, M.snow],
    apple: [GEO.ball, M.solid], bloom: [GEO.gem, M.solid], coconut: [GEO.ball, M.solid], gem: [GEO.gem, M.solid],
    cactusTop: [GEO.ball, M.cactus], twig: [GEO.twig, M.dry],
    card: [GEO.card, M.card], cardS: [GEO.card, M.cardS], cardStrand: [GEO.strand, M.strand], cardBough: [GEO.bough, M.bough], cardNeedle: [GEO.card, M.needle], cardStrandB: [GEO.strand, M.strandB], tier: [GEO.tier, M.tier], snowTier: [GEO.tier, M.snow],
    palmSeg: [GEO.palmSeg, M.palmTrunk], frond2: [GEO.frond2, M.frond2], rib: [GEO.rib, M.cactus2], ribTop: [GEO.ribTop, M.cactus2],
    rock0: [GEO.rock0, M.rock2], rock1: [GEO.rock1, M.rock2], rock2: [GEO.rock2, M.rock2],
    stumpTop: [CUT_GEO().top, M.cutwood],
    ...Object.fromEntries([...FLOWER_PART].map(k => [k, [FLOWER_GEO()[k], k === 'puff' ? M.puff : M.petal]])),
    snowrock0: [GEO.rock0, M.snowRock], snowrock1: [GEO.rock1, M.snowRock], snowrock2: [GEO.rock2, M.snowRock],
  };
  for (const [type, list] of Object.entries(out)) {
    const [geo, m] = spec[type];
    const small = type === 'bloom' || type === 'apple' || type === 'pear' || type === 'cherry' || type === 'gem' || type === 'coconut' || type.startsWith('card') || FLOWER_PART.has(type);   // (the leaf cards, without shadow: the core casts it)
    const card = type.startsWith('card'), im = instanced(geo, m, list, { cast: shadows && (!small || card), receive: !card });   // (not receiving: otherwise the whole crown darkens with its own shadow)
    // (the leaf cards cast a dappled shadow: their silhouette, with the texture's cut-out)
    if (card) im.customDepthMaterial = (CARD_DEPTH[type] ||= new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.map, alphaTest: 0.5 }));
    im.userData.cast = !small || card;
    im.userData.mat = m;   // (its usual material: the fade swaps it for a copy for a moment, see nearFadeSet)
    im.userData.base = im.instanceMatrix.array.slice(0, list.length * 16);   // (where each piece stands, for shake: one array, not a Matrix4 a piece; fewer objects for the collector)
    list.forEach((it, i) => { if (!owners.has(it.owner)) owners.set(it.owner, []); owners.get(it.owner).push([im, i, type]); });   // (the type: the outline skips the flat leaf cards)
    if (FLOWER_PART.has(type)) flowers.push([im, geo, FLOWER_FAR()[type]]);
    group.add(im);
    yield;
  }
  return { group, owners, flowers };
}
// The fade between the near tree and the far one (World3D): while a nature block appears or goes, its meshes
// use copies of the materials that leave part of the pixels unpainted, with a dither fixed on the screen (DITHER,
// interleaved gradient noise): the near one shows where DITHER < fade. The far one (impostor.js) skips exactly the
// others, so between the two they cover each pixel once: neither twice nor a hole. The copies are kept apart because a
// discard in the usual material would take away the card's early rejection of what is covered in every tree; so
// only the blocks that are fading pay for it, during FADE_MS. The sets of copies are not thrown away: they go back to a
// pool, with their programs already compiled (copies with the same key share a program; each one, its uniform)
export const DITHER = 'fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))';
const FADE_POOL = [];
function makeFadeSet() {
  const u = { value: 1 }, map = new Map();
  for (const m of Object.values(mats())) {
    if (!m) continue;
    // (clone() copies neither onBeforeCompile nor the key: they go by hand; the key before wrapping, because the default
    // one is the text of onBeforeCompile and all the copies would end up sharing one program)
    const c = m.clone(), prevKey = m.customProgramCacheKey(), prev = m.onBeforeCompile;
    c.onBeforeCompile = (sh, r) => {
      prev.call(m, sh, r);
      sh.uniforms.uNearFade = u;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNearFade;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n  if (${DITHER} >= uNearFade) discard;`);
    };
    c.customProgramCacheKey = () => prevKey + ':nf';
    if (m.ssaoDepth) c.ssaoDepth = m.ssaoDepth;   // (clone() does not copy it either)
    map.set(m, c);
  }
  return { u, mats: map };
}
export const nearFadeSet = () => FADE_POOL.pop() || makeFadeSet();
export const releaseFadeSet = s => { FADE_POOL.push(s); };
// Puts (on) or removes the fade set on a nature block's meshes
export function fadeMeshes(group, set, on) {
  for (const im of group.children) {
    const base = im.userData.mat;
    if (!base) continue;
    const c = on && set.mats.get(base);
    if (c) { c.envMapIntensity = base.envMapIntensity; im.material = c; } else im.material = base;
  }
}

// ---------- a tree felled (src/felling.js, felling3d.js) ----------
// The notch the axe opens: how steep its upper and its lower face are (m up or down per m in)
export const NOTCH = { up: 0.75, down: 0.35 };
export const cutWood = () => mats().cutwood;
const TRUNK_R = { trunk: [0.2, 0.13], trunkC: [0.2, 0.13], palmSeg: [1.04, 0.94] };   // (GEO.trunk's and palmSeg's radii, at the bottom and at the top)
const AX = new THREE.Vector3(), EU = new THREE.Euler();
// The trunk's pieces of a tree about its foot, as pieces() makes them: [type, it, its bottom, its axis, its length]
function trunkPieces(o, season) {
  const out = {}; pieces(o, season, out, '', 0);
  const list = [];
  for (const type in TRUNK_R) for (const it of out[type] || []) {
    AX.set(0, 1, 0).applyEuler(EU.set(...(it.r || [0, 0, 0])));
    const l = it.s[1], up = [AX.x, AX.y, AX.z], p = [it.p[0] - o.x, it.p[1], it.p[2] - o.y];
    list.push([type, it, p.map((v, j) => v - up[j] * l / 2), up, l]);
  }
  return list;
}
// Its trunk h m over its foot: { x, z (from the foot), r, type, c }
export function trunkAt(o, season, h) {
  let best = null;
  for (const [type, it, b, up, l] of trunkPieces(o, season)) {
    const t = (h - b[1]) / (up[1] * l);
    if (!(t >= 0 && t <= 1)) continue;
    const [r0, r1] = TRUNK_R[type], r = (r0 + (r1 - r0) * t) * it.s[0];
    if (!best || r > best.r) best = { x: b[0] + up[0] * l * t, z: b[2] + up[2] * l * t, r, type, c: it.c };
  }
  return best || { x: 0, z: 0, r: 0.16, type: 'trunk' };
}
// What stays of a tree felled: its roots and the foot of its trunk as they were, cut a little under the notch, and the cut on top,
// facing where it was cut from (o.a)
const STUMP_H = 0.78;
function stump(o, season, push, x, z, y) {
  const of = o.of, T = trunkAt(of, 1, STUMP_H), h = STUMP_H - T.r * 0.5;
  for (const [type, it, b, up, l] of trunkPieces(of, 1)) {
    const top = b[1] + up[1] * l;
    if (Math.min(b[1], top) > h - 0.02 || (up[1] > 0.6 && b[1] > 0.3 && type !== 'palmSeg')) continue;
    const n = top > h && up[1] > 0.2 ? (h - b[1]) / up[1] : l, [r0, r1] = TRUNK_R[type], w = it.s[0] * (n < l ? (r0 + r0 + (r1 - r0) * n / l) / (r0 + r1) : 1);   // (as thick halfway as it was there)
    push(type, { ...it, p: [x + b[0] + up[0] * n / 2, y + b[1] + up[1] * n / 2, z + b[2] + up[2] * n / 2], s: [w, n, w] });
  }
  push('stumpTop', { p: [x + T.x, y + STUMP_H, z + T.z], s: T.r, r: [0, -(o.a || 0), 0] });
}
// The two ends of a trunk cut and broken, 1 of radius, the notch towards +x: the stump's top and the fallen tree's end. The cut's
// face goes in to NOTCH_E; past it the wood tore, in splinters. Its sides, of bark, go down (or up) to where the trunk is cut
let CUTS;
export function CUT_GEO() {
  if (CUTS) return CUTS;
  const E = -0.44, N = 18, RINGS = [0, 0.3, 0.55, 0.78, 0.94, 1], one = (up) => {
    const pos = [], col = [], idx = [], s = up ? 1 : -1, k = up ? NOTCH.up : NOTCH.down;
    const hAt = (x, z, i, j) => (x > E ? s * (x - E) * k : 0) + (x < E + 0.12 ? (up ? 0.6 : 1) * 0.5 * Math.pow(Math.abs(Math.sin(i * 2.7 + j * 4.1)), 3) * Math.min(1, (E + 0.12 - x) * 5) : 0);
    RINGS.forEach((q, j) => { for (let i = 0; i < N; i++) {
      const a = i / N * Math.PI * 2, x = Math.cos(a) * q, z = Math.sin(a) * q, tear = x < E;
      pos.push(x, hAt(x, z, i, j), z);
      const g = q > 0.99 ? 0.34 : (tear ? 1.04 : 0.94) * (0.9 + 0.12 * ((i * 5 + j * 3) % 4) / 3), c = q < 0.4 ? [0.56, 0.34, 0.17] : q > 0.99 ? [0.5, 0.38, 0.28] : [0.8, 0.57, 0.32];   // (the heart, the sapwood, the bark's edge)
      col.push(c[0] * g, c[1] * g, c[2] * g);
    } });
    const M = RINGS.length;
    for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, x = Math.cos(a), z = Math.sin(a), y = hAt(x, z, i, M - 1); pos.push(x, y, z, x * (up ? 0.97 : 1.03), up ? 1.12 : -0.62, z * (up ? 0.97 : 1.03)); for (const q of [0.5, 0.42]) col.push(0.28 * q, 0.2 * q, 0.13 * q); }
    const tri = (a, b, c) => (up ? idx.push(a, c, b) : idx.push(a, b, c));
    for (let j = 0; j + 1 < M; j++) for (let i = 0; i < N; i++) { const n = (i + 1) % N, a = j * N + i, b = j * N + n, c = a + N, d = b + N; tri(a, d, c); tri(a, b, d); }
    for (let i = 0; i < N; i++) { const a = M * N + i * 2, b = M * N + ((i + 1) % N) * 2; tri(a, b, b + 1); tri(a, b + 1, a + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  return (CUTS = { top: one(false), end: one(true) });
}
// The pieces of a tree's trunk under h (m over its foot, the tree about its foot) taken away, and the one that goes through it cut there
const CM = new THREE.Matrix4(), CP = new THREE.Vector3(), CQ = new THREE.Quaternion(), CS = new THREE.Vector3(), CU = new THREE.Vector3();
export function cutTrunk(nat, key, h) {
  for (const [im, i, type] of nat.owners.get(key) || []) {
    const R = TRUNK_R[type];
    if (!R) continue;
    CM.fromArray(im.instanceMatrix.array, i * 16).decompose(CP, CQ, CS); CU.set(0, 1, 0).applyQuaternion(CQ);
    const l = CS.y, y0 = CP.y - CU.y * l / 2, y1 = CP.y + CU.y * l / 2;
    if (Math.max(y0, y1) <= h || (y0 < 0.3 && y1 < h + 0.15)) CS.setScalar(0);
    else if (y0 < h && CU.y > 0.2) { const c = (h - y0) / CU.y, n = l - c, m = (R[0] + R[1]) / 2, t = (c + n / 2) / l; CP.addScaledVector(CU, c / 2); CS.set(CS.x * (R[0] + (R[1] - R[0]) * t) / m, n, CS.z * (R[0] + (R[1] - R[0]) * t) / m); }
    else continue;
    im.setMatrixAt(i, CM.compose(CP, CQ, CS)); im.instanceMatrix.needsUpdate = true;
  }
}
// A tree's pieces in its block hidden (it is drawn apart, felling3d.js), or as they were
export function hideTree(parts, on) {
  for (const [im, i] of parts) { im.setMatrixAt(i, on ? CM.makeScale(0, 0, 0) : CM.fromArray(im.userData.base, i * 16)); im.instanceMatrix.needsUpdate = true; }
}

// Shakes what is being hit (a little from side to side) and leaves the rest still
const shakeM = new THREE.Matrix4(), baseM = new THREE.Matrix4();
export function shake(chunk, key, amount) {
  for (const [im, i] of chunk.owners.get(key) || []) {
    const base = baseM.fromArray(im.userData.base, i * 16);
    if (!amount) im.setMatrixAt(i, base);
    else { shakeM.makeTranslation(amount, 0, amount * 0.5).multiply(base); im.setMatrixAt(i, shakeM); }
    im.instanceMatrix.needsUpdate = true;
  }
}

// The grass, mushrooms, reeds, shells and pebbles on the ground of some chunks, by each tile's
// biome. Grass goes by tiles, as in Minecraft (gen.grassAt): each tile with grass carries a tuft that fills it
// whole, of many thin blades (TUFT), in instances tilted with the slope; each chunk's tufts go in their own
// instanced mesh (it culls better, carries its level of detail and, on mowing, only that chunk's is redone). The
// rest (the cover) goes in a single mesh for all the chunks, with colours per vertex (and how much each vertex sways).
// free(x, y): whether there can be something there (not built, tilled, sown or mown)
const B_ = { BEACH: 2, MEADOW: 3, FOREST: 4, PINES: 5, SWAMP: 6, DESERT: 7, SNOW: 8, ROCKY: 9 };
let GROUND;
// The tufts follow the ground's big patches (ground.js, macroOf): which colour they lean to where dry and where lush, by
// season (in winter, nothing: only the value)
const TUFT_DRY = ['#7d7a3e', '#9a8a44', '#9c7a3a'].map(c => new THREE.Color(c)), TUFT_LUSH = ['#4f7034', '#4a6630', '#6a6c34'].map(c => new THREE.Color(c)), TM = {};
// The stubble of what was mown or eaten: how tall the tuft stays and which colour it leans to
const STUB_H = 0.3, STUB_C = new THREE.Color('#a39a5c');
// Wetness (wetness) for the lush strip along the shores, as the ground paints it: each chunk's climate on a grid of
// 5 × 5 (every 4 m) and, in between, interpolated, as gen.js does (computeField) per tile. Per tile it would cost 1-2 ms
// per chunk; this way, 25 climate sums, and only in the chunks that have grass
const WK = ['T', 'C', 'R', 'f', 'L', 'M', 'P', 'Q'], WG = WK.map(() => new Float32Array(25)), WC = {}, WV = {};
function wetGrid(X0, Y0, seed) {
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { climate(X0 + i * 4, Y0 + j * 4, seed, WC); for (let q = 0; q < WK.length; q++) WG[q][j * 5 + i] = WC[WK[q]]; }
}
function wetAt(x, y, X0, Y0) {
  const fx = (x - X0) / 4, fy = (y - Y0) / 4, i0 = Math.min(3, fx | 0), j0 = Math.min(3, fy | 0), u = fx - i0, v = fy - j0, b = j0 * 5 + i0;
  for (let q = 0; q < WK.length; q++) { const a = WG[q]; WV[WK[q]] = a[b] + (a[b + 1] - a[b]) * u + (a[b + 5] - a[b]) * v + (a[b] - a[b + 1] - a[b + 5] + a[b + 6]) * u * v; }
  return wetness(WV);
}
// More grass ('lots', settings.js GRASS_Q dens above 1): at most this share of the grassy tiles get a second tuft, this far (m)
// from the tile's centre
const EXTRA_MAX = 0.25, EXTRA_OFF = 0.3;
// The share of the undergrowth's plants that stand with the normal grass
const UNDER_K = 0.76;
// chunks: [[cx, cy, i, tufts]], the chunks walked and whether their tufts are made; cover: whether the cover is made (on
// mowing it is not needed: a tile with grass only carries its tuft, so mowing does not change the cover). It is done in
// steps: one yield per chunk, with { i, parts: [{ im (the mesh of the tufts of a quarter of it), box and bounds (its boxes,
// for the detail and for culling) }] }; at the end it returns the cover (or null). stub(x, y): whether the tile is mown or
// grazed: it carries stubble, the same tuft very short and more straw-coloured (so what was mown and what the animals grazed
// shows)
export function* buildGround(chunks, CHUNK, gen, season, free, groundY, cover = true, stub = null) {
  const s = gen.seed, out = VEG ? { pos: [], col: [], nor: [], uv: [], root: [], idx: [] } : { pos: [], col: [], sway: [] };
  if (VEG) LITTER.value.set(LITTER_C[season]);
  const GRASS = [['#5f7a3a', '#6a8442', '#56703a'], ['#56692f', '#5f7336', '#4d6130'], ['#8f7d42', '#9c8a4a', '#86743c'], ['#a4ac9e', '#b2b8ae', '#98a094']][season];
  const A = (GROUND ||= groundShapes()), K = MAC_K[season], M = new THREE.Matrix4(), c = new THREE.Color();
  const REACH = A.tuft[0].userData.reach, TOP = A.tuft[0].userData.top, dens = GFX.grass;   // (dens: the grass setting, settings.js; 1 all)
  const extra = Math.min(dens - 1, EXTRA_MAX);   // (above 1: the share of tiles with a second tuft)
  // (besides the yield of each chunk's tufts, an empty one after what grows in it, undergrowth.js underOf, which works out its
  // land when it is new, and every 4 rows of tiles: steps of a few ms, not one of 10-25 ms, World3D.updateNature's time)
  for (const [kx, ky, idx, want] of chunks) {
    const X0 = kx * CHUNK, Y0 = ky * CHUNK, tufts = [], U = VEG ? underOf(gen, kx, ky) : null;
    if (VEG) yield null;
    let wet = false;
    for (let ty = Y0; ty < Y0 + CHUNK; ty++) for (let tx = X0; tx < X0 + CHUNK; tx++) {
      if (tx === X0 && ty > Y0 && !((ty - Y0) & 3)) yield null;
      const cx = tx + 0.5, cy = ty + 0.5, tall = gen.grassAt(tx, ty);
      if (tall) {
        // (a tile with grass only carries its tuft: nothing of the cover)
        if (!want) continue;
        const cut = !free(cx, cy);
        if (cut && !stub?.(cx, cy)) continue;
        const gy = groundY(cx, cy);
        if (gy <= -0.05) continue;
        // (the tuft, at the height of the centre and with the tile's slope: the blades stay upright)
        const sx = (groundY(cx + 0.5, cy) - groundY(cx - 0.5, cy)), sz = (groundY(cx, cy + 0.5) - groundY(cx, cy - 0.5));
        // (on steep slopes, where the ground is rock, there are none; on medium ones, fewer: grassKeep, like the
        // shader)
        if (ihash(tx, ty, s + 24) > grassKeep(Math.hypot(sx, sz))) continue;
        if (dens < 1 && ihash(tx, ty, s + 25) > dens) continue;   // (less grass: the same tiles go bare each time)
        // (the patches, with the shore's strip)
        if (!SUELO_V2 && !wet) { wet = true; wetGrid(X0, Y0, s); }
        const mac = SUELO_V2 ? null : macroOf(cx, cy, s, wetAt(cx, cy, X0, Y0), TM);
        // (in the shade of the trees, shorter and paler: it gives way to the leaves and the earth there, terrain.js LITTER_GLSL)
        const dim = U ? Math.min(1, U.shade[(ty - Y0) * CHUNK + tx - X0]) : 0;
        tufts.push([cx, gy, cy, ihash(tx, ty, s + 21) * Math.PI * 2, tall * (1 - 0.45 * dim) * (season === 3 ? 0.6 : 1) * (cut ? STUB_H : 1), sx, sz, GRASS[Math.floor(ihash(tx, ty, s + 22) * 3)], 0.9 + ihash(tx, ty, s + 23) * 0.2, (mac ? mac.dry : 0) + 0.6 * dim, mac ? mac.lush : 0, mac ? mac.v : 1, cut]);
        // (more grass, 'lots': some tiles get a second, smaller tuft off their centre, the same every time; at most EXTRA_MAX
        // of them, and never off the tile)
        if (extra > 0 && ihash(tx, ty, s + 26) < extra) {
          const a = ihash(tx, ty, s + 27) * Math.PI * 2, ex = cx + Math.cos(a) * EXTRA_OFF, ez = cy + Math.sin(a) * EXTRA_OFF, ey = groundY(ex, ez);
          if (ey > -0.05) {
            const h2 = tall * (season === 3 ? 0.6 : 1) * (cut ? STUB_H : 1) * 0.75;
            tufts.push([ex, ey, ez, ihash(tx, ty, s + 28) * Math.PI * 2, h2, sx, sz, GRASS[Math.floor(ihash(tx, ty, s + 29) * 3)], 0.88 + ihash(tx, ty, s + 23) * 0.2, mac ? mac.dry : 0, mac ? mac.lush : 0, mac ? mac.v : 1, cut]);
          }
        }
        continue;
      }
      if (!cover) continue;
      const b = gen.biomeAt(cx, cy), x = tx + ihash(tx, ty, s + 20), y = ty + ihash(tx, ty, s + 30), roll = ihash(tx, ty, s + 10);
      if (!free(x, y)) continue;
      const gy = groundY(x, y);
      if (gy < -0.05) continue;
      if (b === B_.SWAMP && roll < 0.9) { if (!VEG) put(out, A.reed, x, gy, y, roll * 9, 0.6 + roll * 0.5, '#5e6f44', true); }   // (since 2026-12-17, in stands: undergrowth.js)
      else if (b === B_.DESERT && roll < 0.08) put(out, A.blade, x, gy, y, roll * 9, 0.7, '#a08a62', true);
      else if (b === B_.BEACH && roll < 0.04) put(out, A.pebble, x, gy, y, roll * 9, 0.5, '#ffffff');
      else if (b === B_.ROCKY && roll < 0.3) put(out, A.pebble, x, gy, y, roll * 9, 0.8 + roll, '#8a867e');
      else if (b === B_.SNOW && roll < 0.05) put(out, A.pebble, x, gy, y, roll * 9, 1.2, '#ffffff');
      else if (b === B_.FOREST && season !== 3 && ihash(tx, ty, s + 43) < 0.05 && free(cx, cy)) { const g2 = groundY(cx, cy); put(out, A.shroomStem, cx, g2, cy, 0, 1, '#f2ecd8'); put(out, A.shroomCap, cx, g2, cy, 0, 1, '#c83a2a'); }
    }
    if (U && cover) for (const p of U.list) {
      if (ihash(p.tx, p.ty, s + 308) > dens * UNDER_K) continue;   // (by the grass setting: all of it with lots, High and Ultra)
      const w = p.kind === LEAVES || p.kind === HERB ? 0.3 : 0.5, gy = groundY(p.x, p.y);
      if (gy < (p.kind === REED ? -0.45 : 0) || !free(p.x, p.y)) continue;
      // (nor leaning through what is built, tilled or dug beside it; and not on a steep slope)
      if (!free(p.x - w, p.y) || !free(p.x + w, p.y) || !free(p.x, p.y - w) || !free(p.x, p.y + w)) continue;
      if (Math.hypot(groundY(p.x + 0.5, p.y) - groundY(p.x - 0.5, p.y), groundY(p.x, p.y + 0.5) - groundY(p.x, p.y - 0.5)) > 0.6) continue;
      plant(out, p, gy, season, groundY);
    }
    // (in quarters of the chunk, each its own mesh: what is out of sight or far is drawn with fewer blades by quarter, not by
    // chunk, World3D.updateGrass. box, the one of its tufts' centres, which is what the shader looks at for the detail; bounds, the
    // one of all that is drawn, for culling)
    const parts = [];
    if (tufts.length) for (let q = 0; q < 4; q++) {
      const list = tufts.filter(t => (t[0] - X0 >= CHUNK / 2) + 2 * (t[2] - Y0 >= CHUNK / 2) === q);
      if (!list.length) continue;
      const im = new THREE.InstancedMesh(A.tuft[0], A.tuftMat, list.length), box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, y0: Infinity, y1: -Infinity };
      let lo = Infinity, hi = -Infinity;
      list.forEach(([x, y, z, rot, h, sx, sz, color, light, dry, lush, v, cut], i) => {
        // turned, with its height and width, and with the slope: each point rises as much as the ground under it (the blades,
        // upright)
        const co = Math.cos(rot), sn = Math.sin(rot), w = 1;
        M.set(co * w, 0, sn * w, x, sx * co * w - sz * sn * w, h, sx * sn * w + sz * co * w, y, -sn * w, 0, co * w, z, 0, 0, 0, 1);
        im.setMatrixAt(i, M);
        c.set(color);
        if (season < 3) c.lerp(TUFT_DRY[season], dry * K[0] * 0.7).lerp(TUFT_LUSH[season], lush * K[1] * 0.6);
        if (cut) c.lerp(STUB_C, 0.55).multiplyScalar(0.92);   // (the stubble, straw-coloured: what is cut dries)
        im.setColorAt(i, c.multiplyScalar(light * (1 + (v - 1) * K[2])));
        // (what it covers: the blades reach up to REACH from the centre, with their bending, the wind and how much they widen from afar,
        // and with the slope they rise or fall up to its gradient by REACH: the matrix's Y row is the turned slope, which measures the
        // same)
        const S = Math.hypot(sx, sz) * REACH;
        box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.z0 = Math.min(box.z0, z); box.z1 = Math.max(box.z1, z); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
        lo = Math.min(lo, y - S); hi = Math.max(hi, y + S + h * TOP);
      });
      im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
      im.receiveShadow = true;
      im.computeBoundingSphere();
      im.frustumCulled = false;   // (World3D.updateGrass culls it with its box, tighter than the sphere)
      if (REFL) im.layers.set(3);   // (seen by the main camera, which sees every layer, but not by the reflections' cube: reflect3d.js)
      parts.push({ im, box, bounds: new THREE.Box3(new THREE.Vector3(box.x0 - REACH, lo - 0.05, box.z0 - REACH), new THREE.Vector3(box.x1 + REACH, hi + 0.05, box.z1 + REACH)) });
    }
    yield { i: idx, parts };
  }
  if (!cover || !out.pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.pos, 3));
  if (VEG) {
    // (small numbers for what needs no more: some 44 bytes a vertex)
    const bytes = (list, A, k) => { const a = new A(list.length); for (let i = 0; i < a.length; i++) a[i] = Math.round(Math.max(-1, Math.min(1, list[i])) * k); return a; };
    geo.setAttribute('normal', new THREE.BufferAttribute(bytes(out.nor, Int8Array, 127), 4, true)); geo.setAttribute('color', new THREE.BufferAttribute(bytes(out.col, Uint16Array, 65535), 4, true));
    geo.setAttribute('uv', new THREE.BufferAttribute(bytes(out.uv, Uint16Array, 65535), 2, true)); geo.setAttribute('root', new THREE.Float32BufferAttribute(out.root, 4));
    geo.setIndex(new THREE.BufferAttribute(out.pos.length / 3 > 65535 ? new Uint32Array(out.idx) : new Uint16Array(out.idx), 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, A.underMat ||= underMat());
    mesh.receiveShadow = true; mesh.userData.own = true;
    if (REFL) mesh.layers.set(3);
    return mesh;
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(out.col, 3));
  geo.setAttribute('sway', new THREE.Float32BufferAttribute(out.sway, 1));
  // (all facing up: the cover is lit like the ground, without odd glints on the thin blades)
  const nor = new Float32Array(out.pos.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, A.mat);
  mesh.receiveShadow = true;
  mesh.userData.own = true;
  return mesh;
}
// Copies a shape (positions without indices) turned, scaled and moved, with its colour; bends: whether it sways in the
// wind (more the higher it is); lift: the height it already has when put (for the flowers' heads)
const _c = new THREE.Color();
function put(out, shape, x, y, z, rot, s, color, bends = false, lift = 0) {
  const c = Math.cos(rot), sn = Math.sin(rot), p = shape.pos, sh = shape.shade;
  _c.set(color);
  for (let i = 0; i < p.length; i += 3) {
    const px = p[i] * s, py = p[i + 1] * s, pz = p[i + 2] * s;
    if (VEG) { const k = sh ? sh[i / 3] : 1; out.idx.push(out.pos.length / 3); vert(out, x + px * c + pz * sn, y + py, z - px * sn + pz * c, 0, 1, 0, k, WHITE_UV, WHITE_UV, x, y, z, bends ? 1 : 0); continue; }
    out.pos.push(x + px * c + pz * sn, y + py, z - px * sn + pz * c);
    const k = sh ? sh[i / 3] : 1;
    out.col.push(_c.r * k, _c.g * k, _c.b * k);
    out.sway.push(bends ? (py + lift) : 0);
  }
}
// ---------- the undergrowth (world/undergrowth.js) ----------
// All of it goes in the block's one cover mesh, cut out of one picture (underAtlas), each plant a few cards or boards in its own
// colour; what has no picture (pebbles, mushrooms, sticks) reads its white corner. Each vertex knows the foot of its plant (root)
// and how much the wind moves it, with the same wind as the grass; and far from the player each plant sinks into its foot, so none
// appears or goes at once. A vertex: at (x, y, z), its normal, its light k on the colour in _c, its place in the picture
const WHITE_UV = 0, CELL = { fern: [0, 0, 128, 256], reed: [128, 0, 256, 256], bramble: [256, 0, 512, 256], sapling: [0, 256, 128, 512], herb: [128, 256, 256, 512], leaves: [256, 256, 486, 486] };
const CUV = Object.fromEntries(Object.entries(CELL).map(([k, [a, b, c, d]]) => [k, [(a + 2) / 512, 1 - (d - 1) / 512, (c - 2) / 512, 1 - (b + 2) / 512]]));
const WHITE_AT = [500 / 512, 1 - 500 / 512];
function vert(out, x, y, z, nx, ny, nz, k, u, v, rx, ry, rz, bend) {
  const l = Math.hypot(nx, ny, nz) || 1;
  if (u === WHITE_UV && v === WHITE_UV) [u, v] = WHITE_AT; else k *= PIC_K;
  out.pos.push(x, y, z); out.nor.push(nx / l, ny / l, nz / l, 0); out.col.push(_c.r * k * COL_K, _c.g * k * COL_K, _c.b * k * COL_K, 1); out.uv.push(u, v); out.root.push(rx, ry, rz, bend);
}
const COL_K = 1 / 3.4, PIC_K = 1.7;   // (the picture is grey: its plants' colours go up by PIC_K; and all of them kept under 1 here, undone in the shader)
const LITTER_C = ['#64563a', '#594c34', '#8a5f32', '#574b3c'];
const UNDER_C = {
  [FERN]: ['#7c963e', '#627d35', '#a37c3c', '#80623e'], [BRAMBLE]: ['#6b803c', '#526630', '#84683a', '#6a5a46'], [HERB]: ['#a6b266', '#aaa866', '#b69a5e', '#94866a'],
  [REED]: ['#9aa25c', '#82944f', '#b8a25e', '#ad9c70'], [STICK]: ['#6f6252', '#6f6252', '#6a5c4c', '#665c50'], [LEAVES]: ['#7c6743', '#6f5e3f', '#c98538', '#7a6448'],
};
const quad4 = (out, n) => out.idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
// A standing card through the foot of a plant: its width and height, turned yaw, leaning (lx, lz) at its top
function stand(out, p, gy, C, w, h, yaw, lx, lz, k0, k1) {
  const n = out.pos.length / 3, dx = Math.cos(yaw) * w / 2, dz = Math.sin(yaw) * w / 2, x = p.x, z = p.y;
  vert(out, x - dx, gy - 0.03, z - dz, 0, 1, 0, k0, C[0], C[1], x, gy, z, 0); vert(out, x + dx, gy - 0.03, z + dz, 0, 1, 0, k0, C[2], C[1], x, gy, z, 0);
  vert(out, x + dx + lx, gy + h, z + dz + lz, lx, 1, lz, k1, C[2], C[3], x, gy, z, h); vert(out, x - dx + lx, gy + h, z - dz + lz, lx, 1, lz, k1, C[0], C[3], x, gy, z, h);
  quad4(out, n);
}
// A stick: a board of three sides from a to b
function stick(out, p, gy, a, b, w) {
  const n = out.pos.length / 3, dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1, sx = -dz / l * w, sz = dx / l * w;
  for (const [q, f] of [[a, 1], [b, 0.5]]) { vert(out, q[0] - sx * f, q[1], q[2] - sz * f, -sx * 9, 0.6, -sz * 9, 0.75, 0, 0, p.x, gy, p.y, 0); vert(out, q[0], q[1] + w * 1.6 * f, q[2], 0, 1, 0, 1.15, 0, 0, p.x, gy, p.y, 0); vert(out, q[0] + sx * f, q[1], q[2] + sz * f, sx * 9, 0.6, sz * 9, 0.75, 0, 0, p.x, gy, p.y, 0); }
  out.idx.push(n, n + 1, n + 4, n, n + 4, n + 3, n + 1, n + 2, n + 5, n + 1, n + 5, n + 4);
}
function plant(out, p, gy, season, groundY) {
  const h = k => ihash(p.tx * 7 + k, p.ty * 11 - k, 471 + k), K = p.kind, s = p.s, winter = season === 3;
  if (winter && (K === LEAVES || (K === FERN && p.u > 0.35) || (K === HERB && p.u > 0.45))) return;   // (under the snow)
  if (K === SAPLING) _c.set(pickW(HOJAS[winter ? 2 : season], winter ? 0.99 : h(1))); else _c.set(UNDER_C[K][season]);
  if (K === LEAVES && p.needle) _c.set('#86603c');
  // (each its own tone: lighter or darker, yellower or bluer)
  const v = 0.8 + 0.4 * h(2), q = (h(3) - 0.5) * 0.26; _c.setRGB(_c.r * v * (1 + q), _c.g * v, _c.b * v * (1 - q));
  if (K === FERN) {
    // (a crown of arching fronds)
    const C = CUV.fern, n = p.u > 0.5 ? 7 : 6, flat = winter ? 0.35 : 1;
    for (let i = 0; i < n; i++) {
      const a = p.rot + (i / n) * 6.283 + (h(10 + i) - 0.5) * 0.6, L = s * (0.5 + h(20 + i) * 0.24), up = (0.95 + h(30 + i) * 0.5) * flat, w = L * 0.24, ca = Math.cos(a), sa = Math.sin(a), n0 = out.pos.length / 3;
      for (const [t, k] of [[0, 0.5], [0.55, 0.9], [1, 1.2]]) {
        const d = L * t, y = gy + L * (up * t - (up - 0.12) * t * t) + 0.02, e = t ? w : w * 0.5;
        for (const sd of [-1, 1]) vert(out, p.x + ca * d - sa * e * sd, y, p.y + sa * d + ca * e * sd, ca * 0.45, 1, sa * 0.45, k, sd < 0 ? C[0] : C[2], C[1] + (C[3] - C[1]) * t, p.x, gy, p.y, L * t * 0.7);
      }
      out.idx.push(n0, n0 + 1, n0 + 3, n0, n0 + 3, n0 + 2, n0 + 2, n0 + 3, n0 + 5, n0 + 2, n0 + 5, n0 + 4);
    }
  } else if (K === BRAMBLE) {
    // (a low heap of leafy canes: cards that face out and up, round and over its middle)
    const C = CUV.bramble, n = 8;
    for (let i = 0; i < n; i++) {
      const top = i > 5, a = p.rot + i * 2.4, d = s * (top ? 0.12 : 0.34 + h(10 + i) * 0.14), cy = gy + s * (top ? 0.42 : 0.16 + h(20 + i) * 0.16), el = top ? 1.1 : 0.35 + h(30 + i) * 0.4, z = s * (0.3 + h(40 + i) * 0.1), k = top ? 1.2 : 0.85 + h(50 + i) * 0.25;
      const ca = Math.cos(a), sa = Math.sin(a), ce = Math.cos(el), se = Math.sin(el), n0 = out.pos.length / 3, fl = h(60 + i) < 0.5;
      for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const x = p.x + ca * d - sa * u * z - ca * se * w * z, y = Math.max(gy - 0.02, cy + ce * w * z), zz = p.y + sa * d + ca * u * z - sa * se * w * z;
        vert(out, x, y, zz, ca * ce * 0.8, 1, sa * ce * 0.8, k * (w < 0 ? 0.6 : 1.1), (u < 0) !== fl ? C[0] : C[2], w < 0 ? C[1] : C[3], p.x, gy, p.y, (y - gy) * 0.5);
      }
      quad4(out, n0);
    }
  } else if (K === SAPLING) {
    const H = s * (0.75 + h(4) * 0.6), lx = (h(5) - 0.5) * 0.3, lz = (h(6) - 0.5) * 0.3;
    for (let i = 0; i < 3; i++) stand(out, p, gy, CUV.sapling, H * 0.64, H, p.rot + i * 1.047, lx, lz, 0.75, 1.2);
  } else if (K === HERB) {
    const H = s * (0.5 + h(4) * 0.3), lx = (h(5) - 0.5) * 0.2, lz = (h(6) - 0.5) * 0.2;
    for (let i = 0; i < 2; i++) stand(out, p, gy, CUV.herb, H * 0.62, H, p.rot + i * 1.57, lx, lz, 0.6, 1.25);
  } else if (K === REED) {
    const H = s * (0.95 + h(4) * 0.5);
    for (let i = 0; i < 3; i++) stand(out, p, gy, CUV.reed, H * 0.55, H * (0.86 + h(7 + i) * 0.22), p.rot + i * 1.047, (h(10 + i) - 0.5) * 0.22, (h(13 + i) - 0.5) * 0.22, 0.6, 1.2);
  } else if (K === STICK) {
    const L = s * 0.75, w = 0.022 + 0.018 * h(4), a = p.rot, ca = Math.cos(a), sa = Math.sin(a), at = (d, o, up) => { const x = p.x + ca * d - sa * o, z = p.y + sa * d + ca * o; return [x, groundY(x, z) + up, z]; };
    stick(out, p, gy, at(-L, 0, 0), at(0, 0.06 * L, 0.03), w); stick(out, p, gy, at(0, 0.06 * L, 0.03), at(L, -0.04, 0.05), w * 0.6);
    stick(out, p, gy, at(-L * 0.2, 0.04, 0.02), at(L * 0.35, 0.42 * L, 0.11), w * 0.5); stick(out, p, gy, at(L * 0.15, 0.02, 0.02), at(L * 0.6, -0.36 * L, 0.02), w * 0.45);
  } else {
    // (fallen leaves: a patch that lies on the ground as it goes)
    const C = CUV.leaves, w = s * 0.62, ca = Math.cos(p.rot) * w, sa = Math.sin(p.rot) * w, n0 = out.pos.length / 3;
    for (const [u, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const x = p.x + ca * u - sa * t, z = p.y + sa * u + ca * t; vert(out, x, groundY(x, z) + 0.03, z, 0, 1, 0, 1, u < 0 ? C[0] : C[2], t < 0 ? C[1] : C[3], p.x, gy, p.y, 0); }
    quad4(out, n0);
  }
}
// The picture of all of them, in greys (the colour is each plant's)
function underAtlas() {
  const W = 512, c = document.createElement('canvas'); c.width = c.height = W;
  const x = c.getContext('2d'); let seed = 47; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const raw = v => { const k = Math.max(0, Math.min(255, Math.round(v))); return `rgb(${k},${k},${k})`; }, g = v => raw(108 + v * 0.58);   // (the leaves light: their colour is the plant's; the stems as they are)
  const leaf = (px, py, a, L, w, v) => { for (const sd of [-1, 1]) { x.fillStyle = g(v * (sd < 0 ? 1.07 : 0.85)); x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a + sd * 0.6) * L * 0.6 * (w / 0.4), py + Math.sin(a + sd * 0.6) * L * 0.6 * (w / 0.4), px + Math.cos(a) * L, py + Math.sin(a) * L); x.closePath(); x.fill(); } };
  const line = (pts, w, v) => { x.strokeStyle = raw(v); x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); pts.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.stroke(); };
  const cell = (k, draw) => { const [a, b, e, d] = CELL[k]; x.save(); x.beginPath(); x.rect(a, b, e - a, d - b); x.clip(); x.translate(a, b); draw(e - a, d - b); x.restore(); };
  cell('fern', (w, h) => {
    // (pinnae to both sides, longest a third of the way up, each with its teeth)
    line([[w / 2, h], [w / 2, 6]], 2.4, 110);
    for (let i = 0; i < 25; i++) for (const sd of [-1, 1]) {
      const t = (i + (sd > 0 ? 0.5 : 0)) / 25, y = h - 12 - t * (h - 20), l = (w / 2 - 5) * Math.min(1, 0.45 + t * 2) * (1 - t) ** 0.72 + 3, a = -0.35 - 0.3 * t, n = Math.max(2, Math.round(l / 5));
      for (let j = 0; j < n; j++) { const q = j / n, px = w / 2 + sd * Math.cos(a) * l * q, py = y + Math.sin(a) * l * q, m = 6.5 * (1 - 0.6 * q) * (0.6 + 0.4 * (1 - t)); for (const e of [-1, 1]) leaf(px, py, sd > 0 ? a + e * 1.0 : Math.PI - a - e * 1.0, m, 0.5, 135 + 80 * t + 25 * q + (rnd() - 0.5) * 24); }
      line([[w / 2, y], [w / 2 + sd * Math.cos(a) * l, y + Math.sin(a) * l]], 1.6, 150 + 60 * t);
    }
  });
  cell('reed', (w, h) => {
    for (let i = 0; i < 21; i++) {
      const px = w * (0.16 + 0.68 * rnd()), top = h * (0.04 + rnd() * rnd() * 0.6), lean = (px - w / 2) * 0.3 + (rnd() - 0.5) * 26, v = 120 + rnd() * 90, bw = 2.4 + rnd() * 2.4, kx = Math.max(6, Math.min(w - 6, px + lean));
      x.fillStyle = g(v); x.beginPath(); x.moveTo(px - bw, h); x.quadraticCurveTo(px - bw * 0.8 + lean * 0.2, (h + top) / 2, kx, top); x.quadraticCurveTo(px + bw * 0.8 + lean * 0.2, (h + top) / 2, px + bw, h); x.fill();
      if (i % 5 === 0) { const hy = h * 0.06 + rnd() * 18, hx = Math.max(10, Math.min(w - 10, px + lean * 0.5)); line([[px, h], [hx, hy + 4]], 2, 150); line([[hx, hy + 8], [hx, hy + 34]], 7, 62); }
    }
  });
  cell('bramble', (w, h) => {
    const veil = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.45); veil.addColorStop(0, 'rgba(80,80,80,0.45)'); veil.addColorStop(1, 'rgba(80,80,80,0)'); x.fillStyle = veil; x.fillRect(0, 0, w, h);
    const list = [];
    for (let s = 0; s < 13; s++) {
      const a0 = (s / 13) * 6.283 + rnd() * 0.5, pts = []; let px = w / 2 + (rnd() - 0.5) * 50, py = h / 2 + (rnd() - 0.5) * 50, a = a0;
      for (let i = 0; i < 9; i++) { pts.push([px, py]); px = Math.max(16, Math.min(w - 16, px + Math.cos(a) * 12)); py = Math.max(16, Math.min(h - 16, py + Math.sin(a) * 12)); a += (rnd() - 0.5) * 0.7; }
      line(pts, 2, 84);
      pts.forEach(([qx, qy], i) => { if (i) for (const e of [-0.9, 0, 0.9]) list.push([qx, qy, a0 + (i % 2 ? 1.1 : -1.1) + e, 13 + rnd() * 7, 100 + 120 * Math.min(1, Math.hypot(qx - w / 2, qy - h / 2) / (w * 0.42)) + (rnd() - 0.5) * 50]); });   // (leaves in threes)
    }
    list.sort((p, q) => p[4] - q[4]); for (const [a, b, e, l, v] of list) leaf(a, b, e, l, 0.5, v);
  });
  cell('sapling', (w, h) => {
    const list = [];
    line([[w / 2, h], [w / 2 + 3, h * 0.55], [w / 2 - 1, 12]], 2.6, 118);
    for (let i = 0; i < 24; i++) {
      const t = 0.16 + (i / 24) * 0.8, y = h * (1 - t), sd = i % 2 ? 1 : -1, l = (w / 2 - 8) * (1 - 0.6 * t) * (0.6 + rnd() * 0.45), a = -0.35 - rnd() * 0.65, ex = w / 2 + sd * Math.cos(a) * l, ey = y + Math.sin(a) * l, to = sd > 0 ? a : Math.PI - a;
      line([[w / 2, y], [ex, ey]], 1.3, 125);
      for (let j = 0; j < 10; j++) { const q = 0.2 + j * 0.088; list.push([w / 2 + (ex - w / 2) * q, Math.max(10, y + (ey - y) * q), to + (j === 9 ? 0 : (j % 2 ? 0.95 : -0.95) + (rnd() - 0.5) * 0.5), 7 + rnd() * 4.5, 95 + rnd() * 130]); }
    }
    for (let i = 0; i < 6; i++) list.push([w / 2, 16, -Math.PI / 2 + (i - 2.5) * 0.5, 10, 215]);
    list.sort((p, q) => p[4] - q[4]); for (const [a, b, e, l, v] of list) leaf(a, b, e, l, 0.5, v);
  });
  cell('herb', (w, h) => {
    // (cow parsley and dry stalks: thin stems that fork into flat heads, and some blades at the foot)
    for (let i = 0; i < 16; i++) { const px = w / 2 + (rnd() - 0.5) * w * 0.4, lean = (rnd() - 0.5) * 60, top = h * (0.5 + rnd() * 0.3), v = 95 + rnd() * 70; x.fillStyle = g(v); x.beginPath(); x.moveTo(px - 2.6, h); x.quadraticCurveTo(px, (h + top) / 2, px + lean, top); x.quadraticCurveTo(px + 3, (h + top) / 2, px + 2.6, h); x.fill(); }
    for (let i = 0; i < 6; i++) {
      const px = w / 2 + (rnd() - 0.5) * 26, hx = w * (0.16 + 0.68 * (i + 0.5) / 6), hy = 20 + rnd() * h * 0.32, fy = hy + 22;
      line([[px, h], [(px + hx) / 2 + 2, (h + fy) / 2], [hx, fy]], 2, 120);
      for (let j = 0; j < 7; j++) { const ux = Math.max(5, Math.min(w - 5, hx + (j - 3) * 5.4)), uy = hy + Math.abs(j - 3) * 1.6; line([[hx, fy], [ux, uy + 3]], 1.2, 140); for (let d = 0; d < 5; d++) { x.fillStyle = g(205 + rnd() * 50); x.beginPath(); x.arc(ux + (rnd() - 0.5) * 6, uy + (rnd() - 0.5) * 5, 1.9, 0, 6.283); x.fill(); } }
    }
  });
  cell('leaves', (w, h) => {
    for (let i = 0; i < 78; i++) { const a = rnd() * 6.283, d = Math.sqrt(rnd()) * w * 0.43, l = 13 + rnd() * 9; leaf(w / 2 + Math.cos(a) * d - Math.cos(a) * l * 0.4, h / 2 + Math.sin(a) * d, rnd() * 6.283, Math.min(l, w * 0.47 - d + 6), 0.55, 105 + rnd() * 130); }
  });
  x.fillStyle = '#fff'; x.fillRect(488, 488, 24, 24);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
// Its material: the ground cover's of before (it takes its place: no more programs), with the picture, the foot and the fading
function underMat() {
  const m = mat({ map: underAtlas(), alphaTest: 0.42, vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 });
  m.userData.noSsao = true;
  m.onBeforeCompile = (sh, r) => {
    sh.uniforms.windTime = WIND; if (LEAN) sh.uniforms.windLean = WIND_LEAN;
    sh.uniforms.grassCenter = GRASS.center; sh.uniforms.underFade = GRASS.under;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float windTime;${LEAN ? '\nuniform vec3 windLean;' : ''}\nattribute vec4 root;\nuniform vec2 grassCenter;\nuniform vec2 underFade;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float uf = 1.0 - smoothstep(underFade.x, underFade.y, length(root.xz - grassCenter) + 2.0 * sin(root.x * 12.9 + root.z * 7.3) + 2.0);
        transformed = root.xyz + (transformed - root.xyz) * uf;
        float s = sin(windTime * 1.6 + root.x * 0.35 + root.z * 0.25) * 0.6 + sin(windTime * 2.9 + position.x * 0.9 - position.z * 0.4) * 0.3;
        transformed.xz += (vec2(s, s * 0.5)${LEAN ? ' + windLean.xz * windLean.y' : ''}) * 0.2 * root.w * uf;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'))
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 3.4;');
    injectContact(sh, r, 'vert');
  };
  m.customProgramCacheKey = () => contactKey('undergrowth');
  return m;
}
// A tile's tuft of grass: TUFT_N thin long blades spread over the whole tile (a little beyond, so those
// next to it join), each of three stretches that narrow to the tip and bend outward; dark
// at the bottom, light at the top and each of a slightly different shade. With the normal facing up, like the ground
const TUFT_N = 72, TUFT_STEP = 4;   // (TUFT_STEP: what a chunk draws goes up and down by so many blades: World3D.updateGrass)
export { TUFT_STEP };
// The tufts' levels of detail. From afar a blade is less than a pixel wide: it flickers and costs without being seen.
// So the blades are sorted by importance (the first ones well spread over the tile and the tallest) and, with
// distance, the shader sinks the last ones into their root and widens those left (the same coverage with fewer
// blades): N, how many are left at each level; G0, G1 and G2, at what distance (that of a camera with FOV 30: with more
// FOV things look smaller and count as further) it starts to thin, N[1] are left and N[2] are left. When the shader has
// already sunk the spare blades, the chunk's mesh switches to drawing only the first ones (drawRange): the picture is
// the same, so the change is not seen. JMIN: the noise per tuft (so no ring shows), which only brings closer: from JMIN
// to 1. SW: from what distance (in JS, with the chunk's box) the mesh is switched; it comes from the same numbers so
// there are no jumps.
// ?q=low thins earlier; ?hierba=0 (or =sinlod) always keeps them all (to compare in the same code; the soft end
// remains. See opciones.js)
export const TUFT_LOD = (() => {
  const k = opcion('q') === 'low' ? 0.75 : 1, G = apagada('hierba') ? [1e9, 1e9, 1e9] : [30 * k, 44 * k, 60 * k], JMIN = 0.92;
  return { N: [TUFT_N, 28, 10], G0: G[0], G1: G[1], G2: G[2], JMIN, WMAX: 3.2, SW: [G[1] / JMIN + 0.5, G[2] / JMIN + 0.5] };
})();
// What moves the tufts' shader from outside (World3D.updateGrass, every frame): lodK, how much smaller everything
// looks than with FOV 30; center and fade, the circle (centre, and from where to where) in which the grass ends little by
// little
export const GRASS = { lodK: { value: 1 }, center: { value: new THREE.Vector2() }, fade: { value: new THREE.Vector2(38, 47) }, under: { value: new THREE.Vector2(19, 31) } };   // (under: the same for the undergrowth, round the same centre)
// The tuft's meshes per level of detail (the three share the same buffers)
export const tuftLods = () => (GROUND ||= groundShapes()).tuft;
const BLADE_V = 5, BLADE_I = [0, 1, 3, 0, 3, 2, 2, 3, 4];   // (a blade of grass: its corners, two at the foot, two in the bend and its tip, and its three triangles)
function tuftGeometry() {
  let a = 9001;
  const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const blades = [];
  for (let i = 0; i < TUFT_N; i++) {
    const bx = (rnd() - 0.5) * 1.12, bz = (rnd() - 0.5) * 1.12;
    const h = 0.08 + rnd() * 0.08 + rnd() * rnd() * 0.14, w = 0.01 + rnd() * 0.008, yaw = rnd() * Math.PI, lean = 0.25 + rnd() * 0.45, ld = rnd() * Math.PI * 2;
    const tone = 0.82 + rnd() * 0.3, ux = Math.cos(yaw), uz = Math.sin(yaw), dx = Math.cos(ld), dz = Math.sin(ld);
    // the blade's points along its height (t from 0 to 1): the width shrinks and it bends more and more; apart, how far
    // it moves sideways (side, how much it widens from afar)
    const at = (t, side) => { const bend = lean * h * t * t, ww = w * (1 - t) * side; return [bx + dx * bend + ux * ww, h * t, bz + dz * bend + uz * ww, ux * ww, uz * ww]; };
    const shade = t => (0.38 + 0.72 * t) * tone;
    const T = [0, 0.55, 1], B = { pos: [], col: [], sway: [], side: [], bx, bz, h };
    for (let k = 0; k < 2; k++) {
      const t0 = T[k], t1 = T[k + 1], a0 = at(t0, -1), b0 = at(t0, 1), a1 = at(t1, -1), b1 = at(t1, 1);
      const put = (p, t) => { B.pos.push(p[0], p[1], p[2]); const c = shade(t); B.col.push(c, c, c); B.sway.push(p[1]); B.side.push(p[3], p[4]); };
      if (!k) { put(a0, t0); put(b0, t0); put(a1, t1); put(b1, t1); } else put(a1, t1);   // (each corner once: BLADE_V of them, and BLADE_I says the triangles; the card works out 5 corners a blade and not 9)
    }
    blades.push(B);
  }
  // The order: each time, the blade furthest from those already placed (those inside the tile and the tall ones count
  // more), so any start of the list is well spread over the tile
  const order = [], used = new Array(TUFT_N).fill(false), dmin = new Array(TUFT_N).fill(Infinity);
  for (let r = 0; r < TUFT_N; r++) {
    let best = -1, bs = -1;
    for (let i = 0; i < TUFT_N; i++) if (!used[i]) {
      const B = blades[i], inside = Math.max(Math.abs(B.bx), Math.abs(B.bz)) < 0.5 ? 1 : 0.55;
      const sc = (r ? Math.min(dmin[i], 0.5) : 1) * inside * (0.75 + B.h / 0.6);
      if (sc > bs) { bs = sc; best = i; }
    }
    used[best] = true; order.push(best);
    for (let i = 0; i < TUFT_N; i++) dmin[i] = Math.min(dmin[i], Math.hypot(blades[i].bx - blades[best].bx, blades[i].bz - blades[best].bz));
  }
  const pos = [], col = [], sway = [], side = [], blade = [], index = [];
  order.forEach((bi, rank) => {
    const B = blades[bi];
    for (const v of BLADE_I) index.push(rank * BLADE_V + v);
    pos.push(...B.pos); col.push(...B.col); sway.push(...B.sway); side.push(...B.side);
    for (let v = 0; v < BLADE_V; v++) blade.push(rank, B.bx, B.bz, B.h);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(index);
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  g.setAttribute('blade', new THREE.Float32BufferAttribute(blade, 4));   // (its place in the list and its root: x, z and height)
  g.setAttribute('bside', new THREE.Float32BufferAttribute(side, 2));    // (how far each point moves sideways)
  const nor = new Float32Array(pos.length); for (let i = 1; i < nor.length; i += 3) nor[i] = 1;
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.computeBoundingSphere(); g.computeBoundingBox();
  // (how far the tuft reaches, for each chunk's box: the furthest from its centre, with what it widens from afar
  // and what the wind moves it, as in the shader; and the highest, before its height)
  let far = 0, sd = 0, top = 0, sw = 0;
  for (let i = 0; i < pos.length; i += 3) { far = Math.max(far, Math.hypot(pos[i], pos[i + 2])); top = Math.max(top, pos[i + 1]); }
  for (let i = 0; i < side.length; i += 2) sd = Math.max(sd, Math.hypot(side[i], side[i + 1]));
  for (const v of sway) sw = Math.max(sw, v);
  g.userData.reach = far + sd * (TUFT_LOD.WMAX - 1) + 0.9 * 0.35 * Math.hypot(1, 0.5) * sw;
  g.userData.top = top;
  // (the other levels, with the same attributes: nothing is copied or uploaded to the card again; they only draw less)
  const first = n => {
    if (n >= TUFT_N) return g;
    const l = new THREE.BufferGeometry();
    for (const [name, at] of Object.entries(g.attributes)) l.setAttribute(name, at);
    l.setIndex(g.index); l.setDrawRange(0, n * BLADE_I.length);
    l.boundingSphere = g.boundingSphere; l.boundingBox = g.boundingBox;
    return l;
  };
  const lods = TUFT_LOD.N.map(first);
  // (and one for every TUFT_STEP blades more: a chunk draws only the blades the shader leaves standing at its nearest tuft, tuftBlades)
  lods.steps = Array.from({ length: Math.ceil(TUFT_N / TUFT_STEP) }, (_, i) => first((i + 1) * TUFT_STEP));
  return lods;
}
// How many blades of a tuft the shader below leaves standing (its gn, LOD): at de, the distance to the camera by lodK (the jitter, which
// only brings them closer, already taken: × JMIN), and fo, the soft end of the grass's circle. With the values of a chunk's nearest
// tuft, the most any of its tufts keeps: World3D.updateGrass draws that many and no more (the rest are sunk in their root, the same picture)
export function tuftBlades(de, fo) {
  const L = TUFT_LOD, f1 = L.N[1] / L.N[0], f2 = L.N[2] / L.N[0], cl = v => Math.min(1, Math.max(0, v)) || 0, t = cl((de - L.G0) / (L.G1 - L.G0));
  const f = de < L.G0 ? 1 : de < L.G1 ? 1 + (f1 - 1) * t : f1 + (f2 - f1) * cl((de - L.G1) / (L.G2 - L.G1));
  return fo * (f * L.N[0] + 2.5 * (1 - t));
}
function groundShapes() {
  const flat = g => { const n = g.index ? g.toNonIndexed() : g; return Array.from(n.attributes.position.array); };
  // A small dry tuft (the desert's): three thin crossed blades, darker at the bottom (each blade with its two faces: so
  // both are lit like the ground, with the normal facing up)
  const blade = [], shade = [];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI, w = 0.045, h = 0.17 + (i % 2) * 0.06, dx = Math.cos(a) * w, dz = Math.sin(a) * w, lean = 0.04 * (i - 1);
    blade.push(-dx, 0, -dz, dx, 0, dz, lean, h, lean, dx, 0, dz, -dx, 0, -dz, lean, h, lean);
    shade.push(0.72, 0.72, 1.12, 0.72, 0.72, 1.12);
  }
  const reed = flat(new THREE.CylinderGeometry(0.008, 0.014, 1, 3).translate(0, 0.5, 0));
  const pebble = flat(new THREE.OctahedronGeometry(0.07, 0).scale(1, 0.5, 0.8));
  const shroomStem = flat(new THREE.CylinderGeometry(0.025, 0.03, 0.1, 5).translate(0, 0.05, 0));
  const shroomCap = flat(new THREE.SphereGeometry(0.08, 6, 3, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.09, 0));
  const L = TUFT_LOD, f1 = (L.N[1] / L.N[0]).toFixed(5), f2 = (L.N[2] / L.N[0]).toFixed(5), F = v => v.toFixed(2);
  const inv = v => (1 / Math.max(v, 1e-3)).toFixed(5);   // (with ?hierba=0 the stretches measure 0: no dividing by 0)
  // The tufts, before the wind: how many blades are left at this distance (f, from 1 to N[2]/N[0]) and the soft end (fo,
  // from 1 to 0 in GRASS.fade's circle); each blade sinks into its root when its turn comes (gk, a ramp of 2.5 places that
  // ends at gn) and those left widen (wmul). Up close (de < G0), gn goes past N[0] by the ramp's length, so
  // they all come out whole, and wmul = 1: the usual tuft. That margin runs out at G1, where gn is exactly N[1] (and then
  // N[2]): there the mesh is switched and those no longer drawn are already sunk. jit, a stable noise per tuft, only
  // brings closer
  const LOD = `
        vec3 ip = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec3 hq = fract(ip.xzx * 0.1031); hq += dot(hq, hq.yzx + 33.33);
        float jit = fract((hq.x + hq.y) * hq.z);
        float de = distance(cameraPosition, ip) * grassLodK * (${F(L.JMIN)} + ${F(1 - L.JMIN)} * jit);
        float f = de < ${F(L.G0)} ? 1.0 : de < ${F(L.G1)} ? mix(1.0, ${f1}, (de - ${F(L.G0)}) * ${inv(L.G1 - L.G0)}) : mix(${f1}, ${f2}, clamp((de - ${F(L.G1)}) * ${inv(L.G2 - L.G1)}, 0.0, 1.0));
        float fo = 1.0 - smoothstep(grassFade.x, grassFade.y, length(ip.xz - grassCenter));
        float gn = fo * (f * ${L.N[0].toFixed(1)} + 2.5 * (1.0 - clamp((de - ${F(L.G0)}) * ${inv(L.G1 - L.G0)}, 0.0, 1.0)));
        float gk = clamp((gn - blade.x) / 2.5, 0.0, 1.0) * mix(0.4, 1.0, fo);
        float wmul = min(${F(L.WMAX)}, 1.0 / max(f, 0.05));
        vec3 sv = vec3(bside.x, 0.0, bside.y), root = vec3(blade.y, 0.0, blade.z);
        transformed = root + (transformed - sv - root) * gk + sv * (gk * wmul);`;
  const wind = (m, key, inst) => {
    m.userData.noSsao = true;   // (moved in its shader: out of the screen occlusion's depth, three/ssao.js)
    m.onBeforeCompile = (sh, r) => {
      sh.uniforms.windTime = WIND;
      if (LEAN) sh.uniforms.windLean = WIND_LEAN;
      if (inst) { sh.uniforms.grassLodK = GRASS.lodK; sh.uniforms.grassCenter = GRASS.center; sh.uniforms.grassFade = GRASS.fade; }
      // (with instances, the wind's phase comes from each tuft's spot)
      const at = inst ? 'vec3 wp = (instanceMatrix * vec4(position, 1.0)).xyz;' : 'vec3 wp = position;';
      const head = '#include <common>\nuniform float windTime;\nattribute float sway;' + (LEAN ? '\nuniform vec3 windLean;' : '') + (inst ? '\nattribute vec4 blade;\nattribute vec2 bside;\nuniform float grassLodK;\nuniform vec2 grassCenter;\nuniform vec2 grassFade;' : '');
      sh.vertexShader = sh.vertexShader.replace('#include <common>', head).replace('#include <begin_vertex>', `#include <begin_vertex>
        ${inst ? LOD : ''}
        ${at}
        float s = sin(windTime * 1.6 + wp.x * 0.35 + wp.z * 0.25) * 0.6 + sin(windTime * 2.9 + wp.x * 0.9 - wp.z * 0.4) * 0.3;
        ${!LEAN ? 'vec2 wl = vec2(0.0);' : inst ? LEAN_INST : 'vec2 wl = windLean.xz * windLean.y;'}
        transformed.xz += (vec2(s, s * 0.5) + wl) * ${inst ? '0.35' : '0.3'} * sway${inst ? ' * gk' : ''};`);
      // (the tufts, both faces with the light from above: the back face does not flip the normal)
      if (inst) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', THREE.ShaderChunk.normal_fragment_begin.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.0;'));
      // (the same contact shadow as the ground underneath, read at the vertex: see contact3d.js)
      injectContact(sh, r, inst ? 'vertInst' : 'vert');
    };
    m.customProgramCacheKey = () => contactKey(key);
    return m;
  };
  const m = wind(mat({ vertexColors: true, roughness: 0.95 }), 'groundcover', false);
  const tuftMat = wind(mat({ vertexColors: true, roughness: 0.95, side: THREE.DoubleSide }), 'grasstuft-lod', true);
  return { blade: { pos: blade, shade }, reed: { pos: reed }, pebble: { pos: pebble }, shroomStem: { pos: shroomStem }, shroomCap: { pos: shroomCap }, mat: m, tuft: tuftGeometry(), tuftMat };
}
// Joins geometries without indices, painting each one a colour (it multiplies the instance's)
export function mergeColored(list) {
  const pos = [], nor = [], c = [];
  for (const [g, rgb] of list) {
    pos.push(...g.attributes.position.array);
    if (!g.attributes.normal) g.computeVertexNormals();
    nor.push(...g.attributes.normal.array);
    for (let i = 0; i < g.attributes.position.count; i++) c.push(...rgb);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return out;
}

// A block's far trees and rocks: a trunk and one or two balls (or two cones), without shadows
let FAR_MATS;
export function buildFarNature(objs, season, groundY) {
  const M = (FAR_MATS ||= { bark: mats().bark.clone(), leaf: mat({ flatShading: true, roughness: 0.95 }), rock: mats().rock.clone(), snow: mats().snow.clone() }), trunks = [], lumps = [], cones = [], rocks = [], snow = [];
  for (const o of objs) {
    const x = o.x, z = o.y, y = groundY(x, z), h = ihash(Math.floor(x * 7), Math.floor(z * 7), 11), s = 0.85 + h * 0.35, rot = h * 6.28;
    if (o.kind === 'oak' || isFruit(o.kind) || o.kind === 'swampTree') {
      const { k, R, Ry, cy } = broadDims(o, y), P = o.kind === 'swampTree' ? SAUCE[season] : HOJAS[season], tint = leafTint(o, season), pal = season === 0 && isFruit(o.kind) && o.look === 'b' ? BLOSSOM[o.kind].c : P.c.map(c => leafC(c, 0.85, tint));
      trunks.push({ p: [x, (y + cy) / 2, z], s: [1.5 * k, cy - y, 1.5 * k] });
      if (season < 3) {   // (in winter, bare branches: the willow too, which up close and in the impostor are bare twigs)
        lumps.push({ p: [x, cy + Ry * 0.2, z], s: [R * 0.95, Ry * 0.9, R * 0.95], r: [h, h * 2, 0], c: pal[Math.floor(h * pal.length)] });
        lumps.push({ p: [x + Math.cos(rot) * R * 0.45, cy - Ry * 0.1, z + Math.sin(rot) * R * 0.45], s: R * 0.6, c: pal[(Math.floor(h * 9)) % pal.length] });
      }
    } else if (o.kind === 'pine' || o.kind === 'snowPine') {
      const { k, H, R, look } = pineDims(o);
      if (look !== 'fir') {
        trunks.push({ p: [x, y + H * 0.4, z], s: [k, H * 0.8, k] });
        lumps.push({ p: [x, y + H - (look === 'stone' ? 0.7 : 1.45) * k, z], s: [R * 0.9, (look === 'stone' ? 0.62 : 1.35) * k, R * 0.9], r: [0, rot, 0], c: (look === 'stone' ? STONE_PINE : ALEPPO)[0] });
        continue;
      }
      trunks.push({ p: [x, y + H * 0.3, z], s: [k, H * 0.6, k] });
      for (let i = 0; i < 3; i++) cones.push({ p: [x, y + (0.25 + i * 0.25) * H, z], s: [(1.35 - i * 0.4) * k, H * 0.32, (1.35 - i * 0.4) * k], r: [0, rot, 0], c: PINE[i % PINE.length] });
      if (o.kind === 'snowPine' || season === 3) snow.push({ p: [x, y + H * 0.85, z], s: [0.35 * k, 0.5 * k, 0.35 * k] });
    } else if (o.kind === 'palm') {
      const { k, H } = palmDims(o, y);
      trunks.push({ p: [x + Math.cos(rot) * 0.4 * k, y + H / 2, z + Math.sin(rot) * 0.4 * k], s: [0.9, H, 0.9] });
      lumps.push({ p: [x + Math.cos(rot) * 0.9 * k, y + H - 0.1, z + Math.sin(rot) * 0.9 * k], s: [1.8 * k, 0.35 * k, 1.8 * k], c: '#5d7044' });
    } else if (o.kind === 'cactus') {
      const k = cactusK(o);
      trunks.push({ p: [x, y + 1.1 * k, z], s: [1.2, 2.2 * k, 1.2] });
    } else if (o.kind === 'boulder' || o.kind === 'snowBoulder') rocks.push({ p: [x, y + 0.25, z], s: [0.9 * s, 0.55 * s, 0.75 * s], r: [0, rot, 0], c: '#9a958c' });
  }
  const group = new THREE.Group();
  for (const [geo, m, list] of [[GEO.trunk, M.bark, trunks], [GEO.lump, M.leaf, lumps], [GEO.cone, M.leaf, cones], [GEO.rock, M.rock, rocks], [GEO.cone, M.snow, snow]]) if (list.length) group.add(instanced(geo, m, list, { cast: false, receive: false }));
  return group;
}
