// A MakeHuman person for the new creator (plan CR, P1-P2, ?creador=nuevo): the hm08 body with the look's shapes blended
// once (shape.js), a photo skin shared by sex and age and tinted with the look's tone, with pores and the wrinkles of age
// in relief, shinier and matter zones, light that goes a little through the ears, nose and lips, and the look's skin
// layers (freckles, moles, a scar, vitiligo, blush, kohl, a tattoo); eyes with iris and cornea that blink and look, card
// brows and lashes, teeth and tongue, MakeHuman's expressions as morphs, and MakeHuman's own hair and provisional
// clothes, bound to the body. Standing still (no bones yet: that is P5). Only the creator draws it; the game's people are
// still persona.js.
import * as THREE from 'three';
import { mhUrl, proxy } from './data.js';
import { blend, blendSteps, fit, fitGarment, joint, armPose, poseInPlace, yearsOf, expressions, kidHeight, hasExpr } from './shape.js';
import { garment } from './data.js';
import { hairOf, browsOf, lashesOf, garmentsOf } from './looks.js';
import { clothMaterial, sheenOf, CLOTH2 } from './cloth.js';
import { follow } from './wardrobe.js';
import { skinLayers, layerUniforms } from './skin.js';
import { INK_GLSL, inkUniforms, setInk } from './ink.js';
import { inkOf } from '../../tattoos.js';
import { hairFits, hairKey, hairMeshes, scalpOf, hairColour, stubbleOf, shellMeshesSteps, shellOnly, furOf, HAIR2, hairShadeSteps, hairShadeShader } from './hair.js';
import { headwearOf, hatFrame, pressHair, capFur, hatFit, surfaceOf, accFit, HAT_COLOUR2, ACC_COLOUR2 } from './headwear.js';
import { costumed, costumeHat, costumePieces, costumeHatFit, costumeColour, paintUV, COSTUME_HATS } from './costume.js';
import { lightPeople, occAttribute, bakedLight, peopleKey } from '../peoplelight.js';
import * as SK from '../skinlook.js';
import { EYES, eyeOffsets, patchEyeVertex, EYE_PARS, EYE_UV, EYE_COLOUR, EYE_ROUGH, EYE_LIGHT, LID_COLOUR, LID_ROUGH, mouthBack, teethMaterial as teeth4 } from './eyes.js';

const M = 0.1;   // MakeHuman's decimetres to metres
const EXPR_CACHE = new Map(), EXPR_KEEP = 24;   // (the expressions per origin: MhPerson steps)
const BABY_THROAT = 0.7, BABY_MOUTH = 0.25;   // (decimetres below the neck's joint and the mouth's: see the skin under the clothes)

// ---- Textures: one copy each, shared by every person ----
const texCache = new Map();
// (the game draws its people smaller than the creator: from then on, a texture loaded is cut to the side this gives for its
// name; ingame.js)
let texMax = null;
export const limitTextures = f => { texMax = f; };
const fitSide = (t, name) => {
  const img = t.image, side = texMax?.(name) || 0;
  if (!side || !img || Math.max(img.width, img.height) <= side) return;
  const k = side / Math.max(img.width, img.height), c = document.createElement('canvas');
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  t.image = c;
};
function tex(name, { srgb = true, onLoad = null } = {}) {
  let t = texCache.get(name);
  if (!t) {
    t = new THREE.TextureLoader().load(mhUrl(name), () => { fitSide(t, name); t.userData.ready = true; for (const f of t.userData.wait) f(t.image); t.userData.wait = []; },
      undefined, () => { t.userData.failed = true; t.userData.wait = []; });   // (lost on the way: settled, so nobody waits for it; its material goes without)
    t.userData.wait = [];
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    texCache.set(name, t);
  }
  if (onLoad) { if (t.userData.ready) onLoad(t.image); else t.userData.wait.push(onLoad); }
  return t;
}
// Every texture asked for so far has arrived, or failed for good (portraits wait for it: one lost photo must not hold them all)
export const texturesReady = () => [...texCache.values()].every(t => t.userData.ready || t.userData.failed);
// The mean colour of a photo, linear (to take it out of the skin and keep only its detail); worked out once per image
const MEANS = new WeakMap();
function meanLinear(img) {
  if (!MEANS.has(img)) MEANS.set(img, meanOf(img));
  return MEANS.get(img).clone();
}
function meanOf(img) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 64, 64);
  const px = g.getImageData(0, 0, 64, 64).data, s = [0, 0, 0];
  const lin = x => { x /= 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  let n = 0;
  for (let i = 0; i < px.length; i += 4) { if (px[i] + px[i + 1] + px[i + 2] < 60) continue; s[0] += lin(px[i]); s[1] += lin(px[i + 1]); s[2] += lin(px[i + 2]); n++; }
  // (an all but black photo, the lashes': none counted, and 0/0 is NaN, drawn as whatever the graphics card makes of it)
  return n ? new THREE.Vector3(s[0] / n, s[1] / n, s[2] / n) : new THREE.Vector3(0.5, 0.5, 0.5);
}

// The pores: a height map made here, once (no download), that tiles: many small round dents of random size and depth
// over a faint grain, and a few fine creases. Tiled about fifty times over the skin's atlas, about a millimetre apart
let pores = null;
function poreMap() {
  if (pores) return pores;
  const N = 256, h = new Float32Array(N * N);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (let i = 0; i < h.length; i++) h[i] = 0.5 + (rnd() - 0.5) * 0.12;
  const dent = (cx, cy, r, d) => {
    const R = Math.ceil(r * 2);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const q = (x * x + y * y) / (r * r);
      if (q > 4) continue;
      const i = ((cy + y + N) % N) * N + ((cx + x + N) % N);
      h[i] -= d * Math.exp(-q * 1.6);
    }
  };
  for (let k = 0; k < 900; k++) dent(Math.floor(rnd() * N), Math.floor(rnd() * N), 0.8 + rnd() * 1.4, 0.18 + rnd() * 0.3);
  for (let k = 0; k < 40; k++) {   // (the fine creases: short soft lines)
    let x = rnd() * N, y = rnd() * N;
    const a = rnd() * Math.PI, dx = Math.cos(a), dy = Math.sin(a);
    for (let s = 0; s < 10 + rnd() * 14; s++) { dent(Math.floor(x), Math.floor(y), 0.9, 0.05); x += dx; y += dy; }
  }
  const px = new Uint8Array(N * N * 4);
  for (let i = 0; i < h.length; i++) { const v = Math.max(0, Math.min(255, Math.round(h[i] * 255))); px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = v; px[i * 4 + 3] = 255; }
  pores = new THREE.DataTexture(px, N, N);
  pores.wrapS = pores.wrapT = THREE.RepeatWrapping;
  pores.generateMipmaps = true; pores.minFilter = THREE.LinearMipmapLinearFilter; pores.magFilter = THREE.LinearFilter;
  pores.needsUpdate = true;
  return pores;
}

// ---- Materials ----
// The skin: the young and the old photo of the sex, mixed by age, divided by their mean colour (only the pores, veins,
// lips and wrinkles stay) and times the look's tone. Its relief: the photos' own lightness (the wrinkles, more with age)
// and the pores. Its zones (vertex attribute `zone`: the T of the face shiny, the lips, the thin parts and the face's
// front) and its layers (skin.js) are painted here too
function skinMaterial(sex) {
  const s = sex === 'chico' ? 'male' : 'female', U = {
    mapOld: { value: tex(`skin-${s}-old.jpg`) }, age: { value: 0 }, tone: { value: new THREE.Color('#e8b07a') },
    meanY: { value: new THREE.Vector3(0.5, 0.35, 0.28) }, meanO: { value: new THREE.Vector3(0.5, 0.35, 0.28) }, hairC: { value: new THREE.Color('#2a1e1e') },
    beard: { value: new THREE.Vector4(0, 0, 0, 0) }, poreMap: { value: poreMap() }, poreK: { value: 1 },
    sssTint: { value: new THREE.Color(1.0, 0.36, 0.24) },
    lay1: { value: new THREE.Vector4() }, lay2: { value: new THREE.Vector4() }, lay3: { value: new THREE.Vector4() },
    blushC: { value: new THREE.Color('#c85a5a') }, kohlC: { value: new THREE.Color('#1c1612') }, tatC: { value: new THREE.Color('#2a3a4a') },
    moles: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) }, eyesF: { value: new THREE.Vector2(0.3, 0.45) },
    sk5: { value: new THREE.Vector4(0, 0.35, 0, 0) },   // (batch 5, skinlook.js: colour())
    ...inkUniforms(),   // (the body's tattoos, ink.js: in this same program, with none on they cost one comparison)
  };
  const young = tex(`skin-${s}-young.jpg`, { onLoad: img => U.meanY.value.copy(meanLinear(img)) });
  tex(`skin-${s}-old.jpg`, { onLoad: img => U.meanO.value.copy(meanLinear(img)) });
  const m = new THREE.MeshPhysicalMaterial({ map: young, bumpMap: young, bumpScale: 1, roughness: 0.6, sheen: 0.25, sheenRoughness: 0.55, sheenColor: new THREE.Color('#a8442a'), specularIntensity: 0.5 });
  m.onBeforeCompile = (sh, r) => {
    Object.assign(sh.uniforms, U);
    const sk = SK.skinOn();   // (batch 5, skinlook.js: the skin as flesh)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float scalp; attribute vec3 beardZone; attribute vec4 zone; attribute vec3 face;
varying float vScalp; varying vec3 vBeard; varying vec4 vZone; varying vec3 vFace; varying vec3 vObj;${sk ? '\n' + SK.VERT : ''}`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScalp = scalp; vBeard = beardZone; vZone = zone; vFace = face; vObj = position;' + (sk ? SK.VERT_MAIN : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>
uniform sampler2D mapOld, poreMap; uniform float age, poreK; uniform vec3 tone, meanY, meanO, hairC, sssTint, blushC, kohlC, tatC;
uniform vec4 beard, lay1, lay2, lay3; uniform vec3 moles[6]; uniform vec2 eyesF;
varying float vScalp; varying vec3 vBeard; varying vec4 vZone; varying vec3 vFace; varying vec3 vObj;
${sk ? SK.FRAG_PARS : ''}
${INK_GLSL}
${skinLayers}`)
      .replace('#include <map_fragment>', `
vec3 ty = age < 0.97 ? texture2D(map, vMapUv).rgb / meanY : vec3(1.0), to = age > 0.03 ? texture2D(mapOld, vMapUv).rgb / meanO : vec3(1.0);
vec3 dt = mix(ty, to, age);
float dl = dot(dt, vec3(0.2126, 0.7152, 0.0722));
${sk ? SK.COLOUR : 'diffuseColor.rgb *= tone * mix(vec3(dl), dt, 0.35);'}
diffuseColor.rgb = inked(layers(diffuseColor.rgb, dl));
${sk ? SK.SHAVE_GLSL : ''}
// (the scalp under the hair: the roots' shade of the hair's colour, fading softly at the hairline, made of fine dots there)
float sn = fract(sin(dot(floor(vMapUv * vec2(3200.0, 1300.0)), vec2(12.9898, 78.233))) * 43758.5453);
float sk = smoothstep(0.05, 0.85, vScalp) * mix(0.55 + 0.45 * sn, 1.0, smoothstep(0.5, 0.95, vScalp));
diffuseColor.rgb = mix(diffuseColor.rgb, hairC * (0.5 + 0.45 * dl) * (0.8 + 0.4 * sn), sk * 0.7);   // (P4 polish: a lighter paint, short hair, not a dark slab)
// (the stubble (P4: the beard itself is of cards, hair.js): per zone, moustache, chin and jaw, how dense; the skin a little
// shadowed and the cut hairs as fine dots of the hair's colour)
float bz = clamp(max(max(vBeard.x * beard.x, vBeard.y * beard.y), vBeard.z * beard.z), 0.0, 1.0);
if (bz > 0.0) {
  vec2 hu = vMapUv * vec2(6400.0, 2600.0);
  float hn = fract(sin(dot(floor(hu), vec2(12.9898, 78.233))) * 43758.5453);
  vec3 shade = mix(vec3(1.0), hairC / max(0.04, dot(hairC, vec3(0.33))) * 0.3 + 0.55, 0.7);
  diffuseColor.rgb *= mix(vec3(1.0), shade * 0.82, bz * 0.7);
  diffuseColor.rgb = mix(diffuseColor.rgb, hairC * (0.6 + 0.3 * hn), smoothstep(1.0 - 0.7 * bz, 1.0 - 0.5 * bz, hn) * 0.55);
  // (under a beard of cards (density 1): the skin is the beard's own colour, no skin shows between its cards)
  diffuseColor.rgb = mix(diffuseColor.rgb, hairC * (0.5 + 0.3 * hn), smoothstep(0.9, 1.0, bz) * 0.72);
}${EYES ? LID_COLOUR : ''}`)
      // (the relief: the photos' lightness, the old one deeper, and the pores, strongest on the face's front)
      .replace('#include <bumpmap_pars_fragment>', `#ifdef USE_BUMPMAP
uniform sampler2D bumpMap; uniform float bumpScale;
float skinH(vec2 uv) {
  // (only the photos that count at this age: a young face reads one, an old one the other)
  float y = age < 0.97 ? dot(texture2D(bumpMap, uv).rgb, vec3(0.3, 0.59, 0.11)) : 0.0, o = age > 0.03 ? dot(texture2D(mapOld, uv).rgb, vec3(0.3, 0.59, 0.11)) : 0.0;
  float p = texture2D(poreMap, uv * 52.0).r;
  return mix(y * 0.6, o * 1.5, age) + (p - 0.5) * poreK * (0.35 + 0.65 * vZone.w);
}
vec2 dHdxy_fwd() {
  // (one height per pixel and the screen's own derivatives, not three: a third of the texture reads)
  float h = bumpScale * skinH(vBumpMapUv);
  return vec2(dFdx(h), dFdy(h));
}
vec3 perturbNormalArb(vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection) {
  vec3 vSigmaX = normalize(dFdx(surf_pos.xyz)), vSigmaY = normalize(dFdy(surf_pos.xyz)), vN = surf_norm;
  vec3 R1 = cross(vSigmaY, vN), R2 = cross(vN, vSigmaX);
  float fDet = dot(vSigmaX, R1) * faceDirection;
  vec3 vGrad = sign(fDet) * (dHdxy.x * R1 + dHdxy.y * R2);
  return normalize(abs(fDet) * surf_norm - vGrad);
}
#endif`)
      // (shinier on the forehead, nose and chin, and the lips; matter on the cheeks)
      .replace('#include <roughnessmap_fragment>', sk ? '#include <roughnessmap_fragment>\n' + SK.ROUGH + (EYES ? LID_ROUGH : '') : `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.36, vZone.x * 0.85);
roughnessFactor = mix(roughnessFactor, 0.3, vZone.y);${EYES ? LID_ROUGH : ''}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + (sk ? SK.RELIEF : ''))
      // (the scalp under the hair is not shiny: through the gaps between the cards it would show as white lines)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
float scalpDull = 1.0 - smoothstep(0.1, 0.6, vScalp);
material.specularColor *= scalpDull; material.specularF90 *= scalpDull;
#ifdef USE_SHEEN
material.sheenColor *= scalpDull;
#endif`)
      // (light that goes a little through: a wrapped, reddish diffuse, more in the thin parts, and the ears glowing against
      // the light)
      .replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment
        .replace('vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = dotNL * directLight.color;
	float ndlS = dot( geometryNormal, directLight.direction ), wrapS = 0.3 + 0.45 * vZone.z;
	vec3 sssIrr = ( saturate( ( ndlS + wrapS ) / ( 1.0 + wrapS ) ) - dotNL ) * directLight.color * sssTint * 0.55${sk ? ';' : `
		+ pow( saturate( -ndlS ), 1.5 ) * vZone.z * 0.45 * directLight.color * sssTint;`}`)
        .replace('reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );', 'reflectedLight.directDiffuse += ( irradiance + sssIrr ) * BRDF_Lambert( material.diffuseColor );'));
    hairShadeShader(sh);   // (under the hair, darker: batch 3)
    lightPeople(sh, r, { skin: ['1.0', 'tone'] });   // (the baked occlusion, the sky and the place: peoplelight.js)
    // (batch 5: the reddish shadow's edge, the light through the ears and the rim, in the sun's loop only; the skin's curve.
    // Off, the light through as before: shadowed, in every light's loop, above)
    if (sk) sh.fragmentShader = SK.skinTone(SK.skinSun(sh.fragmentShader), r);
  };
  m.customProgramCacheKey = () => (EYES ? 'mh-skin2w' : 'mh-skin2') + peopleKey() + SK.skinKey();
  m.userData.U = U;
  return m;
}
// An eye: MakeHuman's iris photo, its colour taken out and the look's put in (only where it is coloured: the white and the
// pupil stay). One material per eye, for eyes of two colours
function eyeMaterial() {
  const U = { iris: { value: new THREE.Color('#3a8a4a') } };
  const m = new THREE.MeshStandardMaterial({ map: tex('iris.png'), roughness: 0.3, alphaTest: 0.5 });
  m.onBeforeCompile = (sh, r) => {
    Object.assign(sh.uniforms, U);
    // (batch 4, eyes.js: the white, the lid's shadow, the pupil and, in the game, the glint)
    if (EYES) patchEyeVertex(sh);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\nuniform vec3 iris;${EYES ? EYE_PARS : ''}`).replace('#include <map_fragment>', `${EYES ? EYE_UV : 'vec2 eUv = vMapUv;'}
vec4 e4 = texture2D(map, eUv);
vec3 e = e4.rgb;
diffuseColor.a *= e4.a;
float hi = max(e.r, max(e.g, e.b)), lo = min(e.r, min(e.g, e.b)), l = dot(e, vec3(0.2126, 0.7152, 0.0722));
float k = smoothstep(0.03, 0.09, hi - lo) * (1.0 - smoothstep(0.35, 0.6, l));
diffuseColor.rgb *= mix(e, iris * (0.35 + 2.6 * l), k);${EYES ? EYE_COLOUR : ''}`);
    if (EYES) sh.fragmentShader = sh.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + EYE_ROUGH).replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + EYE_LIGHT);
    lightPeople(sh, r);
  };
  m.customProgramCacheKey = () => (EYES ? 'mh-eye4' : 'mh-eye') + peopleKey();
  m.userData.U = U;
  return m;
}
// The teeth: MakeHuman's photo, a little warm; their own sky reflection (engine.js setEnv); the baked light, darker the
// further back (peoplelight.js)
function teethMaterial() {
  // (batch 4, eyes.js: warmer, darker the further in by its own mouthAo, with the wall behind; that is its occlusion, so
  // not the bake's on top: the sky and the place only)
  if (EYES) {
    const m = teeth4(tex('teeth.jpg')), own = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { own(sh, r); lightPeople(sh, r, { occ: false }); };
    m.customProgramCacheKey = () => 'mh-teeth4' + peopleKey();
    return m;
  }
  const m = new THREE.MeshStandardMaterial({ map: tex('teeth.jpg'), color: '#e8dcc4', roughness: 0.42, envMapIntensity: 0.15 });
  m.userData.env = 0.15;
  m.onBeforeCompile = (sh, r) => lightPeople(sh, r);
  m.customProgramCacheKey = () => 'mh-teeth' + peopleKey();
  return m;
}
// Cards (brows, lashes), hair and the provisional clothes: the texture's lightness (its mean taken out) times the look's
// colour. Hair comes in two files, colour and alpha, and is drawn twice: cut out, and then its soft edges blended over
// (keep: how much of the texture's lightness shows, 0 a flat colour; env: its own sky reflection (engine.js setEnv), null the
// world's; shade: the 'color' attribute darkens it, the lashes' roots)
function tinted(file, { alpha = null, colour = '#2a1e1e', blendEdges = false, cutout = false, rough = 0.6, keep = 0.85, test = 0.5, edgeOnly = false, env = null, shade = false } = {}) {
  const U = { tint: { value: new THREE.Color(colour) }, meanL: { value: 0.3 } };
  const map = tex(file, { onLoad: img => { const v = meanLinear(img), l = 0.2126 * v.x + 0.7152 * v.y + 0.0722 * v.z; U.meanL.value = Number.isFinite(l) ? Math.max(0.02, l) : 0.3; } });
  const m = new THREE.MeshStandardMaterial({ map, alphaMap: alpha ? tex(alpha, { srgb: false }) : null, side: THREE.DoubleSide, roughness: rough, vertexColors: shade });
  if (env !== null) { m.envMapIntensity = env; m.userData.env = env; }
  if (blendEdges) Object.assign(m, { transparent: true, depthWrite: false, forceSinglePass: true });   // (one sheet: Three would draw it twice, back and front)
  else if (cutout) Object.assign(m, { alphaTest: test, alphaToCoverage: true });
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, U);
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nuniform vec3 tint; uniform float meanL;').replace('#include <map_fragment>', `
vec4 c4 = texture2D(map, vMapUv);
float cl = dot(c4.rgb, vec3(0.2126, 0.7152, 0.0722)) / meanL;
diffuseColor.rgb *= tint * clamp(mix(1.0, cl, ${keep.toFixed(2)}), 0.0, 3.0);
diffuseColor.a *= c4.a;`);
    // (the soft pass of the hair: only its edges, the rest was drawn cut out)
    if (edgeOnly) sh.fragmentShader = sh.fragmentShader.replace('#include <alphamap_fragment>', '#include <alphamap_fragment>\nif (diffuseColor.a > 0.6 || diffuseColor.a < 0.03) discard;');
  };
  m.customProgramCacheKey = () => 'mh-tint' + keep + edgeOnly;
  m.userData.U = U;
  return m;
}

// The lashes' roots: each vertex's distance from its eye's centre (the eyes' joints, in MakeHuman's decimetres), the nearest
// the root, as a 'color' that darkens the lash there (0.5 at the root to 1 at the tip)
function lashRoots(g, eyes, ground) {
  const p = g.attributes.position, n = p.count, d = new Float32Array(n), c = new Float32Array(n * 3);
  const E = eyes.map(e => [e[0] * M, (e[1] - ground) * M, e[2] * M]);
  let lo = Infinity, hi = 0;
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    d[i] = Math.min(...E.map(e => Math.hypot(x - e[0], y - e[1], z - e[2])));
    lo = Math.min(lo, d[i]); hi = Math.max(hi, d[i]);
  }
  for (let i = 0; i < n; i++) { const t = hi > lo ? (d[i] - lo) / (hi - lo) : 1; c[i * 3] = c[i * 3 + 1] = c[i * 3 + 2] = 0.5 + 0.5 * Math.min(1, t * 1.6); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

// ---- Geometry ----
// Normals on the shared vertices (so the uv seams do not show), copied to the render vertices
function normals(pos, nv, idx, rmap) {
  const n = new Float32Array(nv * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const a = rmap[idx[t]] * 3, b = rmap[idx[t + 1]] * 3, c = rmap[idx[t + 2]] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2];
    const vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    n[a] += x; n[a + 1] += y; n[a + 2] += z; n[b] += x; n[b + 1] += y; n[b + 2] += z; n[c] += x; n[c + 1] += y; n[c + 2] += z;   // (no array per triangle: a third of the time)
  }
  for (let i = 0; i < nv; i++) { const l = Math.hypot(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]) || 1; n[i * 3] /= l; n[i * 3 + 1] /= l; n[i * 3 + 2] /= l; }
  return n;
}
function geometry(pos, nv, idx, rmap, uv, ground) {
  const nr = rmap.length, p = new Float32Array(nr * 3), nn = new Float32Array(nr * 3), sn = normals(pos, nv, idx, rmap);
  for (let r = 0; r < nr; r++) {
    const i = rmap[r] * 3;
    p[r * 3] = pos[i] * M; p[r * 3 + 1] = (pos[i + 1] - ground) * M; p[r * 3 + 2] = pos[i + 2] * M;
    nn[r * 3] = sn[i]; nn[r * 3 + 1] = sn[i + 1]; nn[r * 3 + 2] = sn[i + 2];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nn, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  g.computeBoundingSphere();
  return g;
}
// The expressions as morphs of a geometry: per expression, the offset of each render vertex (metres, relative)
function morphs(g, rmap, deltas) {
  if (!deltas?.length) return;
  g.morphAttributes.position = deltas.map(d => {
    const a = new Float32Array(rmap.length * 3);
    for (let r = 0; r < rmap.length; r++) { const i = rmap[r] * 3; a[r * 3] = d[i] * M; a[r * 3 + 1] = d[i + 1] * M; a[r * 3 + 2] = d[i + 2] * M; }
    return new THREE.BufferAttribute(a, 3);
  });
  g.morphTargetsRelative = true;
}
// An expression's offsets as a full array over n vertices (decimetres)
function dense(e, n) {
  const a = new Float32Array(n * 3);
  for (let k = 0; k < e.idx.length; k++) { const i = e.idx[k] * 3; a[i] = e.d[k * 3]; a[i + 1] = e.d[k * 3 + 1]; a[i + 2] = e.d[k * 3 + 2]; }
  return a;
}

// Where the hair sits: the body vertices its cards are bound to, and those its cards lie close over (within 2 cm, softly),
// per render vertex. Never the face's front under 7 cm over the eyes (a fringe is bound to the forehead it hangs over);
// the shader breaks the edge into strands
function scalp(D, hair, rmap, v) {
  const nv = D.nv, s = new Float32Array(nv), out = new Float32Array(rmap.length), eye = joint(D, v, 'joint-l-eye');
  const face = i => v[i * 3 + 2] > eye[2] - 0.9 && v[i * 3 + 1] < eye[1] + 0.7;
  if (hair) {
    const { refs, w } = hair.d;
    for (let i = 0; i < refs.length; i++) if (Math.abs(w[i]) > 0.05 && refs[i] < D.head.nbody && !face(refs[i])) s[refs[i]] = 1;
    // (the cards over the skin: a grid of 0.2 dm cells of the hair's vertices, and each head vertex's nearest)
    const C = 0.11, grid = new Map(), hv = hair.v, cell = (a, b, c) => (a + 512) * 1048576 + (b + 512) * 1024 + (c + 512), key = (x, y, z) => cell(Math.floor(x / C), Math.floor(y / C), Math.floor(z / C));
    for (let i = 0; i < hv.length; i += 3) { const k = key(hv[i], hv[i + 1], hv[i + 2]); let c = grid.get(k); if (!c) grid.set(k, (c = [])); c.push(i); }
    for (let i = 0; i < D.head.nbody; i++) {
      const x = v[i * 3], y = v[i * 3 + 1], z = v[i * 3 + 2];
      if (y < eye[1] - 0.4 || s[i] === 1) continue;
      let best = 1;
      const cx = Math.floor(x / C), cy = Math.floor(y / C), cz = Math.floor(z / C);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        const near = grid.get(cell(cx + a, cy + b, cz + c));
        if (near) for (const j of near) { const dx = hv[j] - x, dy = hv[j + 1] - y, dz = hv[j + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < best) best = d; }
      }
      const near = Math.min(1, Math.max(0, (0.11 - Math.sqrt(best)) / 0.07));
      if (!face(i)) s[i] = Math.max(s[i], near);
    }
    const idx = D.body.idx;
    for (let pass = 0; pass < 2; pass++) {
      const t = s.slice();
      for (let k = 0; k < idx.length; k += 3) {
        const a = rmap[idx[k]], b = rmap[idx[k + 1]], c = rmap[idx[k + 2]];
        if (!face(a)) t[a] = Math.max(t[a], 0.6 * Math.max(s[b], s[c]));
        if (!face(b)) t[b] = Math.max(t[b], 0.6 * Math.max(s[a], s[c]));
        if (!face(c)) t[c] = Math.max(t[c], 0.6 * Math.max(s[a], s[b]));
      }
      s.set(t);
    }
  }
  for (let r = 0; r < rmap.length; r++) out[r] = s[rmap[r]];
  return out;
}

// The face's maps, measured on the blended head from its landmarks (the nose's tip, the most forward point of the face's
// middle; the mouth just under it; the chin's point; the eyes), soft at their edges, per render vertex:
//   beard: the beard's three zones (moustache, chin, jaw and cheeks)
//   zone:  the T of the face (shiny), the lips, the thin parts (ears, nose, lips: light goes through) and the face's front
//   face:  where on the face (across, in head halves; up from the nose's tip, in decimetres; depth from the nose's tip),
//          for the layers
function faceMaps(D, v, rmap) { const it = faceMapsSteps(D, v, rmap); let r; while (!(r = it.next()).done); return r.value; }
// (the same, giving way when late() says so)
function* faceMapsSteps(D, v, rmap, late = () => false) {
  const e = joint(D, v, 'joint-l-eye'), nb = D.head.nbody;
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const band = (x, lo, hi, soft) => ss(lo - soft, lo + soft, x) * (1 - ss(hi - soft, hi + soft, x));
  const tip = (lo, hi) => { let best = -1; for (let i = 0; i < nb; i++) { const y = v[i * 3 + 1]; if (Math.abs(v[i * 3]) < 0.04 && y > lo && y < hi && (best < 0 || v[i * 3 + 2] > v[best * 3 + 2])) best = i; } return best < 0 ? [0, lo, 0] : [0, v[best * 3 + 1], v[best * 3 + 2]]; };
  const nose = tip(e[1] - 0.9, e[1] - 0.2), chin = tip(nose[1] - 1.3, nose[1] - 0.55), mouth = nose[1] - 0.27;
  const bz = new Float32Array(nb * 3), zn = new Float32Array(nb * 4), fc = new Float32Array(nb * 3);
  for (let i = 0; i < nb; i++) {
    if ((i & 1023) === 0 && late()) yield;
    const sx = v[i * 3], x = Math.abs(sx), y = v[i * 3 + 1], z = v[i * 3 + 2], dz = z - chin[2];
    fc[i * 3] = sx / 0.7; fc[i * 3 + 1] = y - nose[1]; fc[i * 3 + 2] = z - nose[2];
    if (y > e[1] + 1.4 || y < chin[1] - 0.9 || x > 1.0 || dz < -2.2) continue;
    const front = ss(-0.9, -0.55, dz), lips = (1 - ss(0.2, 0.3, x)) * band(y, mouth - 0.1, mouth + 0.06, 0.025) * ss(-0.5, -0.25, dz);
    const noseZ = (1 - ss(0.16, 0.26, x)) * band(y, nose[1] - 0.18, e[1] - 0.05, 0.05) * ss(-0.6, -0.3, z - nose[2]);
    const ears = ss(0.6, 0.68, x) * band(y, e[1] - 0.6, e[1] + 0.3, 0.08) * (1 - ss(-0.2, 0.2, z - e[2]));
    zn[i * 4] = Math.max(noseZ, (1 - ss(0.3, 0.45, x)) * band(y, e[1] + 0.15, e[1] + 0.95, 0.1) * front, (1 - ss(0.16, 0.26, x)) * band(y, chin[1] - 0.15, mouth - 0.15, 0.05) * front);
    zn[i * 4 + 1] = lips;
    zn[i * 4 + 2] = Math.max(ears, noseZ * 0.7, lips * 0.6);
    zn[i * 4 + 3] = front * (1 - ss(e[1] + 0.9, e[1] + 1.3, y));
    if (y > e[1]) continue;
    const bare = Math.max(lips, (1 - ss(0.16, 0.24, x)) * ss(nose[1] - 0.16, nose[1] - 0.1, y)), keep = 1 - bare;
    bz[i * 3] = band(y, mouth + 0.07, nose[1] - 0.08, 0.025) * (1 - ss(0.24, 0.34, x)) * front * keep;
    bz[i * 3 + 1] = band(y, chin[1] - 0.28, mouth - 0.11, 0.04) * (1 - ss(0.2, 0.3, x)) * front * keep;
    bz[i * 3 + 2] = band(y, chin[1] - 0.6, e[1] - 0.62, 0.07) * (1 - ss(0.68, 0.82, x)) * ss(-1.25, -0.95, dz) * keep;
  }
  const per = (src, k) => { const out = new Float32Array(rmap.length * k); for (let r = 0; r < rmap.length; r++) for (let c = 0; c < k; c++) out[r * k + c] = src[rmap[r] * k + c]; return out; };
  return { beard: per(bz, 3), zone: per(zn, 4), face: per(fc, 3), eyes: [e[0] / 0.7, e[1] - nose[1]] };
}
// A garment's normals smoothed by place, not only along its triangles (tanda 2): with the arms down, the cloth of a shoulder
// or an armpit folds into itself and two sheets cross; each lit by its own normal, the inner one showed through as dark
// patches with straight edges (the crossing). Each vertex takes the normals round it within R, those facing its way.
// A dense grid at least R wide over the garment, its vertices counted into their cells (no sort, no lookup by key), their
// places and normals copied in cell order so a cell's are read in a row; late(): giving way
const FOLD_R = 0.03;
function* smoothFoldsSteps(g, late = () => false) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3, out = new Float32Array(N.length), R = FOLD_R, R2 = R * R;
  if (!n) return;
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < n * 3; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const S = Math.max(R, Math.cbrt(((x1 - x0) * (y1 - y0) * (z1 - z0)) / 4e5));   // (cells R wide, fewer if it is huge)
  const sx = Math.floor((x1 - x0) / S) + 1, sy = Math.floor((y1 - y0) / S) + 1, sz = Math.floor((z1 - z0) / S) + 1;
  const C = new Int32Array(n * 3), start = new Int32Array(sx * sy * sz + 1);
  for (let i = 0; i < n; i++) {
    const x = (C[i * 3] = Math.floor((P[i * 3] - x0) / S)), y = (C[i * 3 + 1] = Math.floor((P[i * 3 + 1] - y0) / S)), z = (C[i * 3 + 2] = Math.floor((P[i * 3 + 2] - z0) / S));
    start[(x * sy + y) * sz + z + 1]++;
  }
  for (let c = 1; c < start.length; c++) start[c] += start[c - 1];
  const fill = start.slice(0, -1), SP = new Float32Array(n * 3), SN = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const k = fill[(C[i * 3] * sy + C[i * 3 + 1]) * sz + C[i * 3 + 2]]++;
    SP[k * 3] = P[i * 3]; SP[k * 3 + 1] = P[i * 3 + 1]; SP[k * 3 + 2] = P[i * 3 + 2]; SN[k * 3] = N[i * 3]; SN[k * 3 + 1] = N[i * 3 + 1]; SN[k * 3 + 2] = N[i * 3 + 2];
  }
  if (late()) yield;
  for (let i = 0; i < n; i++) {
    if ((i & 511) === 511 && late()) yield;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2];
    const cx = C[i * 3], cy = C[i * 3 + 1], cz = C[i * 3 + 2];
    let sxx = 0, syy = 0, szz = 0;
    for (let a = Math.max(0, cx - 1); a <= Math.min(sx - 1, cx + 1); a++) for (let b = Math.max(0, cy - 1); b <= Math.min(sy - 1, cy + 1); b++) {
      const c0 = (a * sy + b) * sz, k0 = start[c0 + Math.max(0, cz - 1)], k1 = start[c0 + Math.min(sz - 1, cz + 1) + 1];   // (the three cells along z are one run)
      for (let k = k0; k < k1; k++) {
        const dx = SP[k * 3] - x, dy = SP[k * 3 + 1] - y, dz = SP[k * 3 + 2] - z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 >= R2) continue;
        const mx = SN[k * 3], my = SN[k * 3 + 1], mz = SN[k * 3 + 2];
        if (mx * nx + my * ny + mz * nz < 0.1) continue;
        const w = 1 - Math.sqrt(d2) / R;
        sxx += mx * w; syy += my * w; szz += mz * w;
      }
    }
    const L = Math.hypot(sxx, syy, szz) || 1;
    out[i * 3] = sxx / L; out[i * 3 + 1] = syy / L; out[i * 3 + 2] = szz / L;
  }
  g.attributes.normal.array.set(out);
}
// A garment's edges tidied (tanda 2). Its shoulders are the body's own triangles picked by distance, so an armhole's
// edge went in steps, triangle by triangle, and a lone pair of them could be left over the arm: as the shirt's sleeve
// showed between the steps, dark notches with straight edges. Islands of a few triangles are not drawn (f.hide); each
// vertex of an edge goes half way to its two neighbours' middle along it, on the cloth (not out of it, nor in), four times
const TIDY = /^(chaleco|zamarra|abrigo|camisa|camisa_corta|camiseta|tunica|tunica_larga|delantal|rolled_shirt|jumper|dress|denim_jacket|leather_jacket|raincoat|long_coat)$/;
const SEW = 0.15;   // (decimetres: how near another edge an edge vertex is sewn to it)
function* tidyEdgesSteps(f, late = () => false) {
  const nv = f.P.nv, P = f.v, d = f.d, up = new Int32Array(nv).map((_, i) => i), T = [];
  const root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < d.idx.length; t += 3) {
    const a = d.rmap[d.idx[t]], b = d.rmap[d.idx[t + 1]], c = d.rmap[d.idx[t + 2]];
    if (a === b || b === c || a === c || (d.lead && Math.max(a, b, c) >= d.base)) continue;   // (what is sewn on is no stray bit: wardrobe.js)
    T.push(a, b, c); up[root(a)] = root(b); up[root(b)] = root(c);
  }
  // (the islands)
  const size = new Map();
  for (let t = 0; t < T.length; t += 3) { const r = root(T[t]); size.set(r, (size.get(r) || 0) + 1); }
  for (let t = 0; t < T.length; t += 3) if (size.get(root(T[t])) <= 12) { const h = f.hide || (f.hide = new Uint8Array(nv)); h[T[t]] = h[T[t + 1]] = h[T[t + 2]] = 1; }
  // (the edges: those of one triangle only; each edge vertex with its two neighbours along it)
  const E = new Map(), ek = (a, b) => (a < b ? a * 65536 + b : b * 65536 + a);
  for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { const key = ek(T[t + k], T[t + (k + 1) % 3]); E.set(key, (E.get(key) || 0) + 1); }
  const nbr = new Map();
  for (const [key, n] of E) if (n === 1) { const a = Math.floor(key / 65536), b = key % 65536; for (const [x, y] of [[a, b], [b, a]]) { let l = nbr.get(x); if (!l) nbr.set(x, (l = [])); l.push(y); } }
  if (late()) yield;
  const N = normals(P, nv, d.idx, d.rmap);
  // (where two pieces are sewn edge to edge, the shoulders' to the body's, their edges are not hems: each vertex half way
  // onto the other's edge, closing the crack between, and not rounded. Only onto another piece's edge: a hem's or a cuff's
  // own next segments lie within SEW too, and sewn to them it bunched up along itself. The edge segments in a grid SEW
  // wide, each in every cell its box grown by SEW reaches: a vertex looks only in its own cell)
  const seg = [], cells = new Map(), cellK = (x, y, z) => ((x + 512) * 1024 + y + 512) * 1024 + z + 512;
  for (const [i, l] of nbr) for (const j of l) if (i < j) {
    const k = seg.length; seg.push(i, j);
    const lo = [0, 1, 2].map(c => Math.floor((Math.min(P[i * 3 + c], P[j * 3 + c]) - SEW) / SEW)), hi = [0, 1, 2].map(c => Math.floor((Math.max(P[i * 3 + c], P[j * 3 + c]) + SEW) / SEW));
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const c = cellK(x, y, z); let L = cells.get(c); if (!L) cells.set(c, (L = [])); L.push(k); }
  }
  if (late()) yield;
  const sewn = new Map();
  let n = 0;
  for (const [i, l] of nbr) {
    if ((++n & 127) === 0 && late()) yield;
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], L = cells.get(cellK(Math.floor(x / SEW), Math.floor(y / SEW), Math.floor(z / SEW)));
    if (!L) continue;
    let best = SEW * SEW, to = null;
    const ri = root(i);
    for (const k of L) {
      const a = seg[k], b = seg[k + 1];
      if (root(a) === ri || f.hide?.[a]) continue;   // (its own piece's, or a stray bit not drawn)
      const ax = P[a * 3], ay = P[a * 3 + 1], az = P[a * 3 + 2], ux = P[b * 3] - ax, uy = P[b * 3 + 1] - ay, uz = P[b * 3 + 2] - az;
      const t = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / (ux * ux + uy * uy + uz * uz || 1)));
      const cx = ax + ux * t - x, cy = ay + uy * t - y, cz = az + uz * t - z, dd = cx * cx + cy * cy + cz * cz;
      if (dd < best) { best = dd; to = [cx * 0.5, cy * 0.5, cz * 0.5]; }
    }
    if (to) sewn.set(i, to);
  }
  for (const [i, t] of sewn) { P[i * 3] += t[0]; P[i * 3 + 1] += t[1]; P[i * 3 + 2] += t[2]; }
  for (let pass = 0; pass < 4; pass++) {
    const to = [];
    for (const [i, l] of nbr) {
      if (l.length !== 2 || sewn.has(i)) continue;   // (a corner where edges meet stays; and a sewn edge)
      let dx = (P[l[0] * 3] + P[l[1] * 3]) / 2 - P[i * 3], dy = (P[l[0] * 3 + 1] + P[l[1] * 3 + 1]) / 2 - P[i * 3 + 1], dz = (P[l[0] * 3 + 2] + P[l[1] * 3 + 2]) / 2 - P[i * 3 + 2];
      const a = dx * N[i * 3] + dy * N[i * 3 + 1] + dz * N[i * 3 + 2];
      dx -= a * N[i * 3]; dy -= a * N[i * 3 + 1]; dz -= a * N[i * 3 + 2];
      to.push(i, dx * 0.5, dy * 0.5, dz * 0.5);
    }
    for (let k = 0; k < to.length; k += 4) { const i = to[k] * 3; P[i] += to[k + 1]; P[i + 1] += to[k + 2]; P[i + 2] += to[k + 3]; }
  }
}
// A garment over another on the chest (tanda 2): a waistcoat, a sheepskin or a coat over the shirt or the tunic, a coat or
// a sheepskin over the waistcoat. Each fitted on its own, the shirt stood out through the waistcoat's big triangles, by the
// sides and the shoulders, in patches with straight edges (the dark triangles on the shoulders and the chest). What of the
// inner one lies over or under a triangle of the outer, 2 cm or more in from its edges, facing its way and not more than
// LAY_HIDE out of it, is not drawn (f.hide: fewer triangles, and nothing to poke through as it moves); the outer stands
// 4 mm out over what is left of it close under it, or through it. What faces the other way is another sheet (the underside
// of a sleeve by the armpit, out past a sleeveless waistcoat's side): left as it is, since the body under the shirt is not
// drawn and a hole there showed as the arm went up. Decimetres, on the base still in its A pose
const TOPS = /^(chaleco|zamarra|abrigo|jumper|dungarees|denim_jacket|leather_jacket|raincoat|long_coat)$/, UNDER = /^(camisa|camisa_corta|camiseta|tunica|tunica_larga|chaleco|rolled_shirt|jumper|dress|dungarees)$/;
// (wardrobe.js: a jumper or one of its coats over any trousers, and its trousers under any coat: their top, not the legs)
const OVER_LEGS = /^(jumper|denim_jacket|leather_jacket|raincoat|long_coat)$/, LEGS = /^(jeans|cargo_trousers|shorts|long_skirt)$/;
// (and a shirt worn loose over the trousers, not tucked in: their waistband stood out through its back, over the hem)
const LOOSE = /^(camisa|camisa_corta|camiseta|rolled_shirt)$/, loose = f => LOOSE.test(f.name) && !f.wear?.tuck;
const under = (O, I) => (LOOSE.test(O) ? I === 'pantalon' || LEGS.test(I) : UNDER.test(I) || LEGS.test(I) || (I === 'pantalon' && OVER_LEGS.test(O)));
const LAY_C = 0.2, LAY_IN = 0.5, LAY_OUT = 0.6, LAY_HIDE = 0.06, LAY_M = 0.03, LAY_EDGE = 20, LOOSE_HIDE = 0.2, LOOSE_UNDER = 0.08;   // (the grid's cell; how far under and over a triangle it looks, and over it hides; its slab's margin; mm in from its edges to hide; for a loose shirt, over which it hides, and how far under it what is hidden goes)
function* layerTopsSteps(fitted, hipY, late = () => false) {
  const gs = fitted.filter(f => f.kind === 'garment');
  for (let o = 0; o < gs.length; o++) {
    const O = gs[o], inner = TOPS.test(O.name) || loose(O) ? gs.slice(0, o).filter(f => under(O.name, f.name)) : [];
    if (!inner.length) continue;
    if (late()) yield;
    const nv = O.P.nv, P = O.v, d = O.d, edge = new Uint8Array(nv).fill(255), T = [];
    for (let r = 0; r < d.rmap.length; r++) edge[d.rmap[r]] = Math.min(edge[d.rmap[r]], d.att[r * 4 + 2]);
    // (each triangle with its plane: the unit normal, and what the barycentric weights need, made once; and in every cell
    // of a grid over the garment that its slab reaches (the triangle moved from how far under it looks to how far over,
    // along its normal; boxed, a little wider): a dense grid of typed arrays, counted then filled, no array per cell)
    const F = new Float64Array((d.idx.length / 3) * 13), B = new Int32Array((d.idx.length / 3) * 6);
    const g0 = [Infinity, Infinity, Infinity], g1 = [-Infinity, -Infinity, -Infinity];
    for (let t = 0; t < d.idx.length; t += 3) {
      const a = d.rmap[d.idx[t]], b = d.rmap[d.idx[t + 1]], c = d.rmap[d.idx[t + 2]];
      if (a === b || b === c || a === c) continue;
      const ux = P[b * 3] - P[a * 3], uy = P[b * 3 + 1] - P[a * 3 + 1], uz = P[b * 3 + 2] - P[a * 3 + 2], vx = P[c * 3] - P[a * 3], vy = P[c * 3 + 1] - P[a * 3 + 1], vz = P[c * 3 + 2] - P[a * 3 + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, ln = Math.hypot(nx, ny, nz); if (ln < 1e-9) continue;
      const d00 = ux * ux + uy * uy + uz * uz, d01 = ux * vx + uy * vy + uz * vz, d11 = vx * vx + vy * vy + vz * vz, den = d00 * d11 - d01 * d01;
      if (!den) continue;
      const k = T.length / 3; T.push(a, b, c); F.set([nx / ln, ny / ln, nz / ln, ux, uy, uz, vx, vy, vz, d00, d01, d11, den], k * 13);
      for (let j = 0; j < 3; j++) {
        const nj = (j ? (j > 1 ? nz : ny) : nx) / ln, lo = Math.min(P[a * 3 + j], P[b * 3 + j], P[c * 3 + j]), hi = Math.max(P[a * 3 + j], P[b * 3 + j], P[c * 3 + j]);
        B[k * 6 + j] = Math.floor((lo + Math.min(-LAY_IN * nj, LAY_OUT * nj) - LAY_M) / LAY_C);
        B[k * 6 + 3 + j] = Math.floor((hi + Math.max(-LAY_IN * nj, LAY_OUT * nj) + LAY_M) / LAY_C);
        g0[j] = Math.min(g0[j], B[k * 6 + j]); g1[j] = Math.max(g1[j], B[k * 6 + 3 + j]);
      }
    }
    const nT = T.length / 3;
    if (!nT) continue;
    const sx = g1[0] - g0[0] + 1, sy = g1[1] - g0[1] + 1, sz = g1[2] - g0[2] + 1, start = new Int32Array(sx * sy * sz + 1);
    let list = null;
    for (let pass = 0; pass < 2; pass++) {
      const fill = pass ? start.slice() : null;
      if (pass) list = new Int32Array(start[start.length - 1]);
      for (let k = 0; k < nT; k++) {
        const b6 = k * 6;
        for (let x = B[b6]; x <= B[b6 + 3]; x++) for (let y = B[b6 + 1]; y <= B[b6 + 4]; y++) for (let z = B[b6 + 2]; z <= B[b6 + 5]; z++) {
          const c = ((x - g0[0]) * sy + y - g0[1]) * sz + z - g0[2];
          if (pass) list[fill[c]++] = k; else start[c + 1]++;
        }
      }
      if (!pass) for (let c = 1; c < start.length; c++) start[c] += start[c - 1];
      if (late()) yield;
    }
    // (the outer's triangle p lies over or under, nearest along its normal: its corners' weights for p, how far out
    // p is, and how far in from the edges)
    const hit = { t: -1, u: 0, v: 0, w: 0, along: 0, edge: 0 };
    const over = (x, y, z) => {
      hit.t = -1; let bestA = Infinity;
      const cx = Math.floor(x / LAY_C) - g0[0], cy = Math.floor(y / LAY_C) - g0[1], cz = Math.floor(z / LAY_C) - g0[2];
      if (cx < 0 || cy < 0 || cz < 0 || cx >= sx || cy >= sy || cz >= sz) return false;
      const c = (cx * sy + cy) * sz + cz;
      for (let e = start[c], e1 = start[c + 1]; e < e1; e++) {
        const k = list[e], a = T[k * 3] * 3, f = k * 13, nx = F[f], ny = F[f + 1], nz = F[f + 2];
        const px = x - P[a], py = y - P[a + 1], pz = z - P[a + 2], along = px * nx + py * ny + pz * nz;
        if (along < -LAY_IN || along > LAY_OUT || Math.abs(along) >= bestA) continue;
        // (the barycentric weights of p's foot on the triangle's plane)
        const qx = px - along * nx, qy = py - along * ny, qz = pz - along * nz;
        const d20 = qx * F[f + 3] + qy * F[f + 4] + qz * F[f + 5], d21 = qx * F[f + 6] + qy * F[f + 7] + qz * F[f + 8];
        const d00 = F[f + 9], d01 = F[f + 10], d11 = F[f + 11], den = F[f + 12];
        const v = (d11 * d20 - d01 * d21) / den, w = (d00 * d21 - d01 * d20) / den, u = 1 - v - w;
        if (u < -0.02 || v < -0.02 || w < -0.02) continue;
        bestA = Math.abs(along); hit.t = k * 3; hit.u = u; hit.v = v; hit.w = w; hit.along = along; hit.edge = u * edge[T[k * 3]] + v * edge[T[k * 3 + 1]] + w * edge[T[k * 3 + 2]];
      }
      return hit.t >= 0;
    };
    // (a loose shirt hides them farther out through it: a seat stands out more than a shirt under a coat)
    const push = new Float32Array(nv), hideOut = loose(O) ? LOOSE_HIDE : LAY_HIDE;
    for (const I of inner) {
      const iv = I.v, n = I.P.nv, hide = I.hide || (I.hide = new Uint8Array(n)), IN = normals(iv, n, I.d.idx, I.d.rmap);
      if (late()) yield;
      for (let i = 0; i < n; i++) {
        if ((i & 255) === 255 && late()) yield;
        if (!over(iv[i * 3], iv[i * 3 + 1], iv[i * 3 + 2])) continue;
        const f = (hit.t / 3) * 13;
        if (IN[i * 3] * F[f] + IN[i * 3 + 1] * F[f + 1] + IN[i * 3 + 2] * F[f + 2] <= 0) continue;   // (another sheet)
        if (hit.edge >= LAY_EDGE && hit.along <= hideOut && (iv[i * 3 + 1] > hipY || UNDER.test(I.name))) {
          hide[i] = 1; O.over = true;
          // (under a loose shirt, drawn in as well: the triangles half hidden, at its hem, still stood out through it)
          const inward = loose(O) ? hit.along + LOOSE_UNDER : 0;
          if (inward > 0) for (let j = 0; j < 3; j++) iv[i * 3 + j] -= F[f + j] * inward;
          continue;
        }
        // (left, by an edge, and close under it or through it: the outer's corners out over it)
        const need = Math.min(0.25, hit.along + 0.04);
        if (need > 0) for (const [j, s] of [[T[hit.t], hit.u], [T[hit.t + 1], hit.v], [T[hit.t + 2], hit.w]]) push[j] = Math.max(push[j], need * Math.min(1, s * 1.5));
      }
    }
    // (what is sewn on goes with the cloth under it, whole: no half a button)
    for (const I of inner) if (I.d.lead) for (let i = I.d.base; i < I.P.nv; i++) if (I.d.lead[i] !== i) I.hide[i] = I.hide[I.d.lead[i]];
    // (spread softly round, never less than each one's own, as looseCloth does; along the outer's own normals)
    const N = normals(P, nv, d.idx, d.rmap), nb = Array.from({ length: nv }, () => []);
    for (let t = 0; t < T.length; t += 3) for (let k = 0; k < 3; k++) { const a = T[t + k], b = T[t + (k + 1) % 3]; nb[a].push(b); nb[b].push(a); }
    let pu = push;
    for (let pass = 0; pass < 3; pass++) {
      const next = new Float32Array(nv);
      for (let i = 0; i < nv; i++) { let m = pu[i]; for (const j of nb[i]) m += pu[j]; next[i] = Math.max(push[i], m / (nb[i].length + 1)); }
      pu = next;
    }
    for (let i = 0; i < nv; i++) if (pu[i] > 0) for (let k = 0; k < 3; k++) P[i * 3 + k] += N[i * 3 + k] * pu[i];
  }
}
// Where a garment rubs most (tanda 2): round the elbows and the knees, 1 at the joint, none 11 cm off on a grown body, by
// the length of its thigh on a smaller one (a child's sleeves and legs were worn nearly whole); per render vertex, v the
// body, pos the garment's own vertices, both in decimetres. Missing, the shader reads 0: unworn
const RUB_AT = ['joint-l-elbow', 'joint-r-elbow', 'joint-l-knee', 'joint-r-knee'];
const thigh = (D, v) => { const a = joint(D, v, 'joint-l-upper-leg'), b = joint(D, v, 'joint-l-knee'); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
let thigh0 = null;
function rubZones(D, v, pos, rmap) {
  const J = RUB_AT.map(n => joint(D, v, n)), out = new Float32Array(rmap.length);
  const s = Math.min(1.15, thigh(D, v) / (thigh0 ||= thigh(D, D.pos)) || 1), R0 = 0.3 * s, R1 = 1.1 * s;
  for (let r = 0; r < rmap.length; r++) {
    const i = rmap[r] * 3;
    let z = 0;
    for (const j of J) { const d = Math.hypot(pos[i] - j[0], pos[i + 1] - j[1], pos[i + 2] - j[2]); if (d < R1) z = Math.max(z, 1 - Math.max(0, d - R0) / (R1 - R0)); }
    out[r] = z * z * (3 - 2 * z);
  }
  return new THREE.BufferAttribute(out, 1);
}
// What is sewn on a garment of wardrobe.js put back on its cloth, wherever the fitting took it
function sewn(D, f) {
  const d = f.d;
  if (!d.lead || d.base >= d.lead.length) return;
  const rest = restCloth.get(f.name) || fitGarment(D, D.pos, f.name);
  follow(d, f.v, rest, (d.n0 ||= normals(rest, f.P.nv, d.idx, d.rmap)), normals(f.v, f.P.nv, d.idx, d.rmap));
}
// A shirt tucked into the trousers: drawn in to the skin towards the waistband, not drawn under it (f.hide); a garment seen
// only over or under a height (wear.above, wear.below). By its place on the base body (decimetres)
const TUCK_Y = 1.585;
function tuckIn(D, f, body) {
  const { tuck, above, below } = f.wear, rest = restCloth.get(f.name) || fitGarment(D, D.pos, f.name), d = f.d, v = f.v, n = f.P.nv;
  for (let i = 0; i < n; i++) {
    const y = rest[i * 3 + 1];
    if ((above && y < above) || (below && y > below)) { (f.hide ||= new Uint8Array(n))[i] = 1; continue; }
    if (!tuck || y > TUCK_Y + 0.85 || Math.abs(rest[i * 3]) > 1.9) continue;
    if (y < TUCK_Y - 0.02) (f.hide ||= new Uint8Array(n))[i] = 1;
    const a = d.refs[i * 3] * 3, b = d.refs[i * 3 + 1] * 3, c = d.refs[i * 3 + 2] * 3, k = 1 - ramp(TUCK_Y + 0.22, TUCK_Y + 0.85, y);
    const ux = body[b] - body[a], uy = body[b + 1] - body[a + 1], uz = body[b + 2] - body[a + 2], wx = body[c] - body[a], wy = body[c + 1] - body[a + 1], wz = body[c + 2] - body[a + 2];
    const nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx, ln = Math.hypot(nx, ny, nz) || 1;
    let out = 0;
    for (let j = 0; j < 3; j++) out += (v[i * 3 + j] - d.w[i * 3] * body[a + j] - d.w[i * 3 + 1] * body[b + j] - d.w[i * 3 + 2] * body[c + j]) * [nx, ny, nz][j] / ln;
    const take = Math.max(0, out - 0.01) * k;
    v[i * 3] -= (nx / ln) * take; v[i * 3 + 1] -= (ny / ln) * take; v[i * 3 + 2] -= (nz / ln) * take;
  }
}
// And inside their waistband all round, on any body (the hollow of the back, a belly): by angle, no farther out than its nearest
// cloth less 4 mm, less and less up to 3.5 cm over it
function intoWaist(D, legs, shirt) {
  const A = 36, R = new Float32Array(A).fill(Infinity), lr = restCloth.get(legs.name) || fitGarment(D, D.pos, legs.name), sr = restCloth.get(shirt.name) || fitGarment(D, D.pos, shirt.name), lv = legs.v, v = shirt.v;
  let cz = 0, n = 0;
  for (let i = 0; i < (legs.d.base || legs.P.nv) * 3; i += 3) if (lr[i + 1] > TUCK_Y - 0.4 && lr[i + 1] < TUCK_Y + 0.2) { cz += lv[i + 2]; n++; }
  if (!n) return;
  cz /= n;
  const turn = (x, z) => (Math.atan2(x, z) / (2 * Math.PI) + 1) * A;
  for (let i = 0; i < (legs.d.base || legs.P.nv) * 3; i += 3) if (lr[i + 1] > TUCK_Y - 0.4 && lr[i + 1] < TUCK_Y + 0.2) { const b = Math.round(turn(lv[i], lv[i + 2] - cz)) % A; R[b] = Math.min(R[b], Math.hypot(lv[i], lv[i + 2] - cz)); }
  for (let pass = 0; pass < 3; pass++) for (let b = 0; b < A; b++) if (R[b] === Infinity) { const p = R[(b + A - 1) % A], q = R[(b + 1) % A]; if (p < Infinity || q < Infinity) R[b] = p === Infinity ? q : q === Infinity ? p : (p + q) / 2; }
  for (let i = 0; i < v.length; i += 3) {
    const w = 1 - ramp(TUCK_Y + 0.2, TUCK_Y + 0.55, sr[i + 1]);
    if (w <= 0 || Math.abs(sr[i]) > 1.9) continue;
    const x = v[i], z = v[i + 2] - cz, r = Math.hypot(x, z), a = turn(x, z), b = Math.floor(a), f = a - b, most = R[b % A] + (R[(b + 1) % A] - R[b % A]) * f - 0.04;
    if (r > most && most > 0.3) { const k = 1 + (most / r - 1) * w; v[i] = x * k; v[i + 2] = cz + z * k; }
  }
}
const BEARD = { bigote: [1, 0, 0], perilla: [0, 1, 0], candado: [1, 1, 0], completa: [1, 1, 1], larga: [1, 1, 1] };

// Cloth does not follow every bump of the skin: how far each garment vertex moved from where it sits on the base body is
// averaged with its neighbours' (three passes), so muscles and ribs do not show through a loose shirt. Not the boots
// nor the belt, which fit tight
const restCloth = new Map(), clothNb = new Map();
// But never into the skin: where the smoothing took a vertex in by more than its own ease over its skin triangle (less
// 2 mm), as over a very strong body's trapezius under the collar, it goes back out by the rest, softly round it
function looseCloth(D, name, v, body, cut = 0) {
  if (name === 'botas' || name === 'botas_forro' || name === 'cinturon' || name === 'guantes' || name === 'trainers') return v;
  let rest = restCloth.get(name), nb = clothNb.get(name);
  if (!rest) {
    restCloth.set(name, (rest = fitGarment(D, D.pos, name)));
    const d = garment(D, name), sets = Array.from({ length: rest.length / 3 }, () => new Set());
    for (let t = 0; t < d.idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = d.rmap[d.idx[t + k]], b = d.rmap[d.idx[t + (k + 1) % 3]]; if (a !== b) { sets[a].add(b); sets[b].add(a); } }
    clothNb.set(name, (nb = sets.map(x => Uint32Array.from(x))));
  }
  let dv = new Float32Array(v.length);
  for (let i = 0; i < v.length; i++) dv[i] = v[i] - rest[i];
  // (what hangs, bound far from the skin to the coarse skirt helper, more: its rows would show as ridges)
  const passes = /^(delantal|tunica_larga|abrigo|tunica|falda|dress|long_skirt|raincoat|long_coat)$/.test(name) ? 9 : 3;
  for (let pass = 0; pass < passes; pass++) {
    const next = new Float32Array(dv.length);
    for (let i = 0; i < nb.length; i++) {
      const n = nb[i];
      let x = 0, y = 0, z = 0;
      for (let k = 0; k < n.length; k++) { const j = n[k] * 3; x += dv[j]; y += dv[j + 1]; z += dv[j + 2]; }
      const m = n.length || 1, s = n.length ? 0.6 : 0;
      next[i * 3] = dv[i * 3] * (1 - s) + (x / m) * s; next[i * 3 + 1] = dv[i * 3 + 1] * (1 - s) + (y / m) * s; next[i * 3 + 2] = dv[i * 3 + 2] * (1 - s) + (z / m) * s;
    }
    dv = next;
  }
  const d = garment(D, name), n3 = nb.length;
  let push = new Float32Array(n3), any = false;
  for (let i = 0; i < n3; i++) {
    const a = d.refs[i * 3] * 3, b = d.refs[i * 3 + 1] * 3, c = d.refs[i * 3 + 2] * 3;
    const ux = body[b] - body[a], uy = body[b + 1] - body[a + 1], uz = body[b + 2] - body[a + 2], wx = body[c] - body[a], wy = body[c + 1] - body[a + 1], wz = body[c + 2] - body[a + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const ln = Math.hypot(nx, ny, nz) || 1;
    nx /= ln; ny /= ln; nz /= ln;
    const x = rest[i * 3] + dv[i * 3], y = rest[i * 3 + 1] + dv[i * 3 + 1], z = rest[i * 3 + 2] + dv[i * 3 + 2];
    const inward = (v[i * 3] - x) * nx + (v[i * 3 + 1] - y) * ny + (v[i * 3 + 2] - z) * nz, p = inward - Math.max(0, d.off[i * 3 + 2] - 0.02);
    if (p > 0) { push[i] = p; any = true; }
    v[i * 3] = x; v[i * 3 + 1] = y; v[i * 3 + 2] = z;
    dv[i * 3] = nx; dv[i * 3 + 1] = ny; dv[i * 3 + 2] = nz;   // (from here on, each vertex's skin normal)
  }
  if (any) {
    // (spread softly round, never less than each one's own: no step at the edge of what was pushed, and no peaks)
    const own = push.slice();
    for (let pass = 0; pass < 6; pass++) {
      const next = new Float32Array(n3);
      for (let i = 0; i < n3; i++) { const n = nb[i]; let m = push[i]; for (let k = 0; k < n.length; k++) m += push[n[k]]; next[i] = Math.max(own[i] * (pass < 2 ? 1 : 0.85), m / (n.length + 1)); }
      push = next;
    }
    for (let i = 0; i < n3; i++) if (push[i] > 0) for (let k = 0; k < 3; k++) v[i * 3 + k] += dv[i * 3 + k] * push[i];
  }
  if (cut) cutCloth(name, v, dv, d.off, cut);
  return v;
}
// A garment bought close (-1) or loose (1, clothing.js FITS): its cloth in or out along the skin's normals (N), never nearer the
// skin than 3 mm. Not where it meets another piece or its openings: the collar and the cuffs (the arms are still out, in the A
// pose); of a close shirt, the hem over the trousers; the trousers only from the hips to the knee (the shirt over the waist,
// the boots over the shins). Decimetres
const CUT_OUT = { pantalon: 0.11, jeans: 0.09, cargo_trousers: 0.12, abrigo: 0.14, zamarra: 0.12 }, CUT_SHIRT = 0.1, CUT_IN = 0.05, CUT_EASE = 0.03;
const ramp = (a, b, x) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
function cutCloth(name, v, N, off, cut) {
  let top = -Infinity, low = Infinity, wide = 0.01;
  for (let i = 0; i < v.length; i += 3) { top = Math.max(top, v[i + 1]); low = Math.min(low, v[i + 1]); wide = Math.max(wide, Math.abs(v[i])); }
  const legs = name === 'pantalon' || name === 'jeans' || name === 'cargo_trousers', shirt = name === 'camisa' || name === 'camisa_corta' || name === 'rolled_shirt', out = CUT_OUT[name] || CUT_SHIRT, tall = top - low || 1;
  for (let i = 0; i < v.length; i += 3) {
    const t = (top - v[i + 1]) / tall, w = legs ? ramp(0.2, 0.36, t) * (1 - ramp(0.5, 0.64, t)) : ramp(0.02, 0.14, t) * (1 - ramp(0.72, 0.9, Math.abs(v[i]) / wide)) * (shirt && cut < 0 ? 1 - ramp(0.5, 0.68, t) : 1);
    const k = w * (cut > 0 ? out : -Math.min(CUT_IN, Math.max(0, off[i + 2] - CUT_EASE)));
    v[i] += N[i] * k; v[i + 1] += N[i + 1] * k; v[i + 2] += N[i + 2] * k;
  }
}

// A built person: root (a Group, feet on y 0, facing +z), height, eyeY (for the camera), ms (how long it took), and the
// expressions (EXPR ids) to set with setExpression, the eyes to turn with setGaze
export class MhPerson {
  // (opts.restPose: the game's pose in place of the arms down, src/three/mh/rig.js; it may leave this.rig.squeeze, arrays
  // of decimetres squeezed with the rest)
  // (opts.expr: only these expressions, the game's few; opts.defer: not built here, the game runs steps() over frames)
  constructor(D, look, opts = {}) {
    this.D = D;
    this.opts = opts;
    this.root = new THREE.Group();
    this.mats = {};
    this.expr = opts.expr ? opts.expr.filter(id => hasExpr(D, id)) : D.head.expr || [];
    if (!opts.defer) this.build(look);
  }
  // The shape key: what needs the geometry made again (colours and the skin's layers only touch the materials)
  static shapeKey(look) {
    return JSON.stringify([look.sex, look.mh?.macro || null, look.mh?.face || null, look.hairStyle, look.brows, look.outfit, look.outer || null, look.hairAcc || null, look.wear ? Object.values(look.wear).map(w => (w?.low ? `${w.id}:low` : w?.f ? `${w.id}:${w.f}` : w?.id)).join() : null, hairKey(look)]);
  }
  build(look) { const it = this.steps(look); while (!it.next().done); }
  // The build, giving way (yield) when late() says so (the game's frames: ingame.js), at once otherwise
  *steps(look, late = () => false) {
    look = costumed(look);   // (a feast's costume: the clothes it changes, costume.js)
    const t0 = performance.now(), D = this.D, sex = look.sex === 'chico' ? 'chico' : 'chica';
    this.clear();
    const prof = this.prof = {}, lap = k => { prof[k] = performance.now(); };
    const v = yield* blendSteps(D, look.mh, sex, late), nb = D.head.nbody;
    // (the expressions depend only on the origin: kept while it stays, and copied, since a giant is squeezed below)
    const m0 = look.mh?.macro || {}, exKey = [m0.af, m0.as, m0.ca].join();
    // (and shared by everybody of that origin, the last EXPR_KEEP of them: each made them again, some 20 ms)
    if (this.exKey !== exKey) {
      this.exKey = exKey;
      const ck = exKey + '|' + this.expr.join();
      let c = EXPR_CACHE.get(ck);
      if (!c) {
        if (late()) yield;
        c = { ex0: expressions(D, look.mh, this.expr) };
        c.exDense = c.ex0.map(e => dense(e, D.nv));
        if (EXPR_CACHE.size >= EXPR_KEEP) EXPR_CACHE.delete(EXPR_CACHE.keys().next().value);
      } else EXPR_CACHE.delete(ck);
      EXPR_CACHE.set(ck, c);
      this.ex0 = c.ex0; this.exDense = c.exDense;
    }
    const ex = this.ex0.map(e => ({ id: e.id, idx: e.idx, d: e.d.slice() }));
    lap('blend');
    if (late()) yield;
    // The bound meshes first, on the base still in its A pose; those of the face also with each expression on
    // (a baby has no teeth, and its tongue, in its small mouth, would show through the chin)
    const parts = [['eyes', 'high-poly'], ['brows', browsOf(look)], ['lashes', lashesOf(look)], ...(look.mh?.baby ? [] : [['teeth', 'teeth_base'], ['tongue', 'tongue01']])];
    // (P4: our own hair and beard of cards, hair.js; MakeHuman's hair only if their pack did not load)
    const hair = D.hair ? null : hairOf(look);
    if (hair) parts.push(['hair', hair]);
    const fitted = parts.map(([kind, name]) => ({ kind, name, P: D.proxies.get(name), d: proxy(D, name), v: fit(D, v, name) })).filter(x => x.v);
    // (the clothes: our own garments, bound to the skin's triangles)
    for (const c of garmentsOf(look)) {
      if (late()) yield;
      const d = garment(D, c.name);
      if (late()) yield;   // (the first time one is worn it is cut and sewn here: wardrobe.js, a few hundredths of a second)
      if (d) fitted.push({ kind: 'garment', name: c.name, wear: c, P: D.garments.get(c.name), d, v: looseCloth(D, c.name, fitGarment(D, v, c.name), v, c.cut) });
    }
    if (late()) yield;
    for (const f of fitted) if (f.kind === 'garment' && (f.wear.tuck || f.wear.above || f.wear.below)) tuckIn(D, f, v);
    const waist = fitted.find(f => /^(pantalon|jeans|cargo_trousers|shorts|long_skirt|dungarees)$/.test(f.name));
    if (waist) for (const f of fitted) if (f.kind === 'garment' && f.wear.tuck) intoWaist(D, waist, f);
    for (const f of fitted) if (f.kind === 'garment') sewn(D, f);
    // (a skirt over the shirt tucked in it, on any belly; an apron over a flared skirt lies on it)
    const skirt = fitted.find(f => f.name === 'falda'), apron = fitted.find(f => f.name === 'delantal'), shirt = fitted.find(f => /^(camisa|camisa_corta|camiseta|rolled_shirt)$/.test(f.name)), long = fitted.find(f => /^(long_skirt|dress)$/.test(f.name));
    if (skirt && shirt) layOver(skirt.v, shirt.v, 0.6);
    // (a bib over what is worn under it, on a child's round chest too; not its straps, up over the shoulders)
    const bib = fitted.find(f => f.name === 'dungarees'), worn = bib && (shirt || fitted.find(f => f.name === 'jumper'));
    if (worn) { const hip = joint(D, v, 'joint-l-upper-leg')[1], sh = joint(D, v, 'joint-l-shoulder')[1]; layOver(bib.v, worn.v, 0.6, { lo: hip + 0.35 * (sh - hip), hi: sh - 0.45, turn: 0.75 }); }
    if ((skirt || long) && apron) layOver(apron.v, (skirt || long).v, 1.2);
    // (a costume's shirt, worn alone over the trousers: their waistband stood through it on a child's belly)
    const trousers = look.costumeOf && shirt && fitted.find(f => f.name === 'pantalon');
    if (trousers) layOver(shirt.v, trousers.v, 0.6);
    if (CLOTH2) { lap('prefit'); for (const f of fitted) if (f.kind === 'garment' && TIDY.test(f.name)) { if (late()) yield; yield* tidyEdgesSteps(f, late); } lap('tidy'); yield* layerTopsSteps(fitted, joint(D, v, 'joint-l-upper-leg')[1] - 0.2, late); for (const f of fitted) if (f.kind === 'garment') sewn(D, f); lap('layer'); }   // (the stages timed apart: F3's longest step says which)
    fitted.push(...hairFits(D, v, look));
    const facial = fitted.filter(f => ['brows', 'lashes', 'teeth', 'tongue', 'ownbeard'].includes(f.kind));
    for (const f of facial) f.morphs = [];
    const shift = (e, k) => { for (let n = 0; n < e.idx.length; n++) { const i = e.idx[n] * 3; v[i] += e.d[n * 3] * k; v[i + 1] += e.d[n * 3 + 1] * k; v[i + 2] += e.d[n * 3 + 2] * k; } };
    for (const e of ex) {
      shift(e, 1);
      for (const f of facial) { const w = f.refit ? f.refit(v) : fit(D, v, f.name); for (let i = 0; i < w.length; i++) w[i] -= f.v[i]; f.morphs.push(w); }
      shift(e, -1);
      if (late()) yield;
    }
    // (where each garment rubs, on the base still in its A pose: the joints' helpers are not posed with the body)
    if (CLOTH2) { lap('expr'); for (const f of fitted) if (f.kind === 'garment') f.rub = rubZones(D, v, f.v, f.d.rmap); }
    lap('fit');
    // Then the arms down: the body with its weights; each bound vertex with its three base vertices' weights (in the game,
    // its own rest pose instead: rig.js)
    if (this.opts.restPose) { const r = this.opts.restPose(this, D, v, fitted, late); if (r?.next) yield* r; }
    else {
      const mc = look.mh?.macro || {}, skirt = fitted.some(f => /^(tunica_larga|abrigo|dress|long_skirt|raincoat|long_coat)$/.test(f.name)) ? 1.5 : fitted.some(f => f.name === 'falda') ? 0.9 : fitted.some(f => f.name === 'tunica') ? 0.5 : 0;
      const pose = armPose(D, v, skirt + Math.max(0, (mc.weight || 0) + 0.6 * (mc.muscle || 0)) / 140), arm = D.body.arm;
      const wU = i => arm[i * 2] / 255, wL = i => arm[i * 2 + 1] / 255;
      for (const f of fitted) {
        if (!f.d) continue;   // (our hair: on the head, the arms do not move it)
        const { refs, w } = f.d, bw = (i, fn) => w[i * 3] * fn(refs[i * 3]) + w[i * 3 + 1] * fn(refs[i * 3 + 1]) + w[i * 3 + 2] * fn(refs[i * 3 + 2]);
        poseInPlace(f.v, f.P.nv, i => bw(i, wU), i => bw(i, wL), pose);
      }
      poseInPlace(v, nb, wU, wL, pose);
    }
    lap('pose');
    if (late()) yield;
    // Feet on the ground: the lowest of the body and the boots
    let ground = Infinity;
    for (let i = 0; i < nb; i++) ground = Math.min(ground, v[i * 3 + 1]);
    for (const f of fitted) if (f.kind === 'garment') for (let i = 0; i < f.P.nv; i++) ground = Math.min(ground, f.v[i * 3 + 1]);
    // (twice MakeHuman's range can make a giant: the person is kept under 1.95 m and 0.78 m across, door, bed and saddle)
    let top = -Infinity, wide = 0;
    for (let i = 0; i < nb; i++) { top = Math.max(top, v[i * 3 + 1]); wide = Math.max(wide, Math.abs(v[i * 3])); }
    // (a child, mh.kid: the whole of it scaled to a child's height, shape.js kidHeight)
    const kid = !!look.mh?.kid, ky = kid ? kidHeight(look.mh) / (top - ground) : Math.min(1, 19.5 / (top - ground)), kx = kid ? 1 : Math.min(1, 3.9 / (wide * ky));
    const squeezed = ky !== 1 || kx < 1;
    if (squeezed) {
      const squeeze = a => { for (let i = 0; i < a.length; i += 3) { a[i] *= ky * kx; a[i + 1] = ground + (a[i + 1] - ground) * ky; a[i + 2] *= ky; } };
      squeeze(v);
      for (const a of this.rig?.squeeze || []) squeeze(a);
      for (const f of fitted) { squeeze(f.v); for (const m of f.morphs || []) for (let i = 0; i < m.length; i += 3) { m[i] *= ky * kx; m[i + 1] *= ky; m[i + 2] *= ky; } }
      for (const e of ex) for (let n = 0; n < e.d.length; n += 3) { e.d[n] *= ky * kx; e.d[n + 1] *= ky; e.d[n + 2] *= ky; }
    }
    this.ground = ground;
    // What is worn on the head (P6, headwear.js): a hat measured on this head, the hair pressed into its crown; or an
    // accessory sat on this hair. Rigid pieces, made on the body as it now stands (the head does not move in the rest pose)
    const hw = costumeHat(look) || headwearOf(look), fur = furOf(look) / M;
    let hatF = null;
    if (hw.hat) { hatF = hatFrame(D, v, fitted, hw.hat, fur); pressHair(hatF, fitted); fitted.push(COSTUME_HATS.has(hatF.kind) ? costumeHatFit(hatF) : hatFit(hatF)); }
    else if (hw.acc) fitted.push(accFit(surfaceOf(D, v, fitted, look, fur), hw.acc));
    // (a costume's pieces: a sheet, a mask, a cape)
    const before = fitted.length, covers = look.costumeOf ? costumePieces(D, v, fitted, look, this.rig?.joints) : null;
    this.pieces = look.costumeOf ? new Map(fitted.filter((f, i) => i >= before || f.kind === 'hat').map(f => [f.name, f])) : null;
    if (covers) this.covers = (x, y, z) => covers(x / M, y / M + ground, z / M); else this.covers = null;
    if (late()) yield;
    // The skin under the clothes is not drawn (no poking through, fewer triangles)
    const hide = new Uint8Array(D.nv), lowY = joint(D, v, 'joint-spine-1')[1] + 0.12 * ky;
    for (const f of fitted) if (f.d?.del) for (const i of f.d.del) if (!f.wear?.low || v[i * 3 + 1] < lowY - 0.12) hide[i] = 1;
    // (an undershirt let down, looks.js low: cut level under the arms)
    for (const f of fitted) if (f.wear?.low) {
      const k = [], rm = f.d.rmap, ix = f.d.idx, y = i => f.v[rm[i] * 3 + 1], under = fitted.find(q => q.name === 'calzoncillos');
      // (its tail level too, a little over the shorts' waist and outside it: under them it came through)
      let waist = -Infinity, zc = 0, zn = 0;
      if (under) { for (let i = 0; i < under.P.nv; i++) waist = Math.max(waist, under.v[i * 3 + 1]); for (let i = 0; i < under.P.nv; i++) if (under.v[i * 3 + 1] > waist - 0.5 * ky) { zc += under.v[i * 3 + 2]; zn++; } zc /= zn; waist -= 0.35 * ky; }
      for (let t = 0; t < ix.length; t += 3) { const ys = [y(ix[t]), y(ix[t + 1]), y(ix[t + 2])]; if (Math.min(...ys) < lowY && Math.max(...ys) > waist) k.push(ix[t], ix[t + 1], ix[t + 2]); }
      for (let i = 0; i < f.v.length; i += 3) {
        const out = under ? 0.05 * Math.min(1, Math.max(0, 1 - (f.v[i + 1] - waist - 0.5 * ky) / (0.5 * ky))) : 0;
        f.v[i] *= 1 + out; f.v[i + 2] = zc + (f.v[i + 2] - zc) * (1 + out * 1.4);
        f.v[i + 1] = Math.max(waist, Math.min(f.v[i + 1], lowY));
      }
      f.lowIdx = Uint16Array.from(k);
    }
    // (but a baby's throat and the top of its chest stay, from under the chin (below the mouth's inside) down: its short
    // neck under the big head would leave the shirt's slit open to what is behind. ingame.js keeps it too)
    if (look.mh?.baby) {
      const [, ny, nz] = joint(D, v, 'joint-neck'), my = joint(D, v, 'joint-mouth')[1] - BABY_MOUTH;
      for (let i = 0; i < D.nv; i++) if (hide[i] && v[i * 3 + 1] > ny - BABY_THROAT && v[i * 3 + 1] < my && v[i * 3 + 2] > nz) hide[i] = 0;
    }
    if (covers) { const hand = armsOf(D); for (let i = 0; i < nb; i++) if (!hand[i] && covers(v[i * 3], v[i * 3 + 1], v[i * 3 + 2])) hide[i] = 1; }
    const bi = D.body.idx, rm = D.body.rmap, keep = [];
    // (a skin triangle goes when all of it is under cloth: the garments cover with a margin from their openings)
    for (let t = 0; t < bi.length; t += 3) if (!(hide[rm[bi[t]]] && hide[rm[bi[t + 1]]] && hide[rm[bi[t + 2]]])) keep.push(bi[t], bi[t + 1], bi[t + 2]);
    if (late()) yield;
    const uv = new Float32Array(D.body.uv.length);
    for (let i = 0; i < uv.length; i++) uv[i] = D.body.uv[i] / 65535;
    if (late()) yield;
    const bodyGeo = geometry(v, D.nv, new Uint16Array(keep), rm, uv, ground);
    lap('geo');
    if (late()) yield;
    const fm = yield* faceMapsSteps(D, v, rm, late);
    lap('maps');
    if (late()) yield;
    const own = fitted.find(f => f.kind === 'ownhair');
    bodyGeo.setAttribute('scalp', new THREE.BufferAttribute(D.hair ? scalpOf(own || shellOnly(D, look), D.nv, rm) : scalp(D, fitted.find(f => f.kind === 'hair'), rm, v), 1));
    lap('scalp');
    if (HAIR2 && D.hair) { const hs = yield* hairShadeSteps(bodyGeo, fitted, look, ground, (joint(D, v, 'joint-neck')[1] - ground) * M, late); if (hs) bodyGeo.setAttribute('hairShade', hs); lap('hairshade'); }
    if (late()) yield;
    bodyGeo.setAttribute('beardZone', new THREE.BufferAttribute(fm.beard, 3));
    bodyGeo.setAttribute('zone', new THREE.BufferAttribute(fm.zone, 4));
    bodyGeo.setAttribute('face', new THREE.BufferAttribute(fm.face, 3));
    if (SK.SKIN5) bodyGeo.setAttribute('flesh', yield* SK.fleshSteps(D, rm, late));   // (skinlook.js: 0 without it)
    if (peopleKey()) bodyGeo.setAttribute('occ', occAttribute(bakedLight(D, 'body'), rm));   // (peoplelight.js: 0 without the bake)
    morphs(bodyGeo, rm, squeezed ? ex.map(e => dense(e, D.nv)) : this.exDense);
    this.eyesF = fm.eyes; this.bodyGeo = bodyGeo;
    lap('body');
    if (late()) yield;
    // (a child's skin is the young woman's photo, for either sex: the young man's has the shadow of a beard)
    const body = new THREE.Mesh(bodyGeo, this.mat('skin:' + sex, () => skinMaterial(kid ? 'chica' : sex)));
    body.name = 'body';
    this.root.add(body);
    if (late()) yield;
    for (const sh of yield* shellMeshesSteps(bodyGeo, look, (k, make) => this.mat(k, make), hatF && capFur(hatF, ground), late)) this.root.add(sh);   // (P4: the fur of the beards and the short hair)
    lap('shells');
    this.eyes = [];
    for (const f of fitted) {
      if (late()) yield;
      if (f.s) { this.root.add(...hairMeshes(f, ground, (k, make) => this.mat(k, make))); continue; }
      if (f.kind === 'hat' || f.kind === 'acc' || f.kind === 'drape') {
        const g = geometry(f.v, f.nv, f.idx, f.rmap, f.uv, ground), key = `${f.kind === 'drape' ? 'garment' : f.kind}:${f.name}`;
        if (f.puv) g.setAttribute('puv', new THREE.BufferAttribute(f.puv, 3));
        if (f.skin) g.userData.skin = f.skin;   // (its own bones: ingame.js)
        g.setAttribute('att', new THREE.BufferAttribute(f.att, 4, true));
        // (unworn: a zero of its own, not whatever value an attribute missing from the buffers happens to read)
        if (CLOTH2) g.setAttribute('clothZ', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
        const mesh = new THREE.Mesh(g, this.mat(key, () => clothMaterial({ straw: f.name === 'sombrero' || !!f.straw, fleece: f.name === 'gorro' || !!f.fleece, leather: f.name === 'casco' || !!f.leather, sheen: sheenOf(f.name, f.name === 'casco' || !!f.leather) })));
        mesh.name = key;
        this.root.add(mesh);
        continue;
      }
      // (a garment drawn only from some way down: a skirt under a tunic)
      let idx = f.lowIdx || f.d.idx;
      if (f.wear?.from || f.wear?.upto) {
        const uv = f.d.uv, k = [], at = i => uv[idx[i] * 2 + 1], lo = f.wear.from || -Infinity, hi = f.wear.upto || Infinity;
        for (let t = 0; t < idx.length; t += 3) if (Math.max(at(t), at(t + 1), at(t + 2)) > lo && Math.min(at(t), at(t + 1), at(t + 2)) < hi) k.push(idx[t], idx[t + 1], idx[t + 2]);
        idx = Uint16Array.from(k);
      }
      // (what of it is under a garment over it: not drawn, layerTops)
      if (f.hide) {
        const k = [], h = f.hide, rm = f.d.rmap;
        for (let t = 0; t < idx.length; t += 3) if (!(h[rm[idx[t]]] && h[rm[idx[t + 1]]] && h[rm[idx[t + 2]]])) k.push(idx[t], idx[t + 1], idx[t + 2]);
        idx = Uint16Array.from(k);
      }
      let g = geometry(f.v, f.P.nv, idx, f.d.rmap, f.d.uv, ground);
      if (late()) yield;
      if (f.morphs) { morphs(g, f.d.rmap, f.morphs); if (late()) yield; }
      if (f.kind === 'teeth' && EYES) { g = mouthBack(g); if (late()) yield; }   // (batch 4: darker inside, and a wall behind; its own occlusion)
      else if ((f.kind === 'eyes' || f.kind === 'teeth') && peopleKey()) g.setAttribute('occ', occAttribute(bakedLight(D, f.name), f.d.rmap, null, f.kind === 'eyes' ? 0.5 : 1));
      let mesh;
      if (f.kind === 'eyes') { this.eyeBalls(g); continue; }
      if (f.kind === 'brows') mesh = new THREE.Mesh(g, this.mat('brows:' + f.name, () => tinted(`brow-${f.name}.png`, { blendEdges: true })));
      else if (f.kind === 'lashes') {
        // (a dark edge round the eye: one flat colour, matt, no sky in it, darker at the roots)
        lashRoots(g, [joint(D, v, 'joint-l-eye'), joint(D, v, 'joint-r-eye')], ground);
        mesh = new THREE.Mesh(g, this.mat('lashes:' + f.name, () => tinted(`lash-${f.name}.png`, { blendEdges: true, colour: '#1e1812', keep: 0, rough: 0.9, env: 0, shade: true })));
      }
      else if (f.kind === 'teeth') mesh = new THREE.Mesh(g, this.mat('teeth', teethMaterial));
      else if (f.kind === 'tongue') mesh = new THREE.Mesh(g, this.mat('tongue', () => new THREE.MeshStandardMaterial({ map: tex('tongue.jpg'), roughness: 0.4 })));
      else if (f.kind === 'hair') {
        mesh = new THREE.Mesh(g, this.mat('hair:' + f.name, () => tinted(`hair-${f.name}.jpg`, { alpha: `hair-${f.name}.a.png`, cutout: true, rough: 0.5, test: 0.5 })));
        // (its soft edges, over the cut-out cards: no hard line where the hair meets the forehead)
        const soft = new THREE.Mesh(g, this.mat('hairsoft:' + f.name, () => tinted(`hair-${f.name}.jpg`, { alpha: `hair-${f.name}.a.png`, blendEdges: true, edgeOnly: true, rough: 0.5 })));
        soft.renderOrder = 3; soft.name = 'hairsoft:' + f.name;
        this.root.add(soft);
      } else if (f.kind === 'garment') {
        g.setAttribute('att', new THREE.BufferAttribute(f.d.att, 4, true));
        if (f.rub) {
          g.setAttribute('clothZ', f.rub);
          const N = g.attributes.normal.array, own = f.d.lead ? N.slice() : null;
          yield* smoothFoldsSteps(g, late);
          if (own) for (let r = 0; r < f.d.rmap.length; r++) if (f.d.rmap[r] >= f.d.base) for (let k = r * 3; k < r * 3 + 3; k++) N[k] = own[k];   // (a button, a collar, a pocket's edge: crisp)
        }
        const pu = look.costumeOf && paintUV(D, v, f, look, this.rig?.joints, this.rig?.parts);   // (painted clothes, costume.js)
        if (pu) { const N = g.attributes.normal; for (let i = 0; i < N.count; i++) pu[i * 3 + 2] = N.getZ(i); g.setAttribute('puv', new THREE.BufferAttribute(pu, 3)); }
        mesh = new THREE.Mesh(g, this.mat(garmentKey(f.wear), () => clothMaterial({ leather: f.wear.leather, fleece: f.wear.fleece, fabric: f.wear.fabric, inside: f.name === 'delantal' ? 0.22 : 0.8, sheen: sheenOf(f.name, f.wear.leather) })));
        mesh.material.userData.U.hemCut.value = f.over ? 19 : 99;   // (its ragged hem not into what it hides, layerTops)
      }
      mesh.name = f.kind + ':' + f.name;
      if (f.kind === 'brows' || f.kind === 'lashes') mesh.renderOrder = 1;
      this.root.add(mesh);
      lap('item:' + f.kind);
    }
    lap('items');
    this.root.traverse(o => { if (o.isMesh) { o.castShadow = o.material.depthWrite !== false; o.receiveShadow = true; } });
    top = -Infinity;   // (a baby's head is under MakeHuman's origin: from no floor)
    for (let i = 0; i < nb; i++) top = Math.max(top, v[i * 3 + 1]);
    this.height = (top - ground) * M;
    this.eyeY = (joint(D, v, 'joint-l-eye')[1] - ground) * M;
    wide = 0;
    for (let i = 0; i < nb; i++) wide = Math.max(wide, Math.abs(v[i * 3]));
    this.width = wide * 2 * M;
    this.key = MhPerson.shapeKey(look);
    this.colour(look);
    lap('colour');
    this.setExpression(this.face || {});
    this.tris = 0;
    this.root.traverse(o => { if (o.isMesh && !/^\w*soft:/.test(o.name)) this.tris += o.geometry.index.count / 3; });
    lap('parts');
    this.ms = performance.now() - t0;
    let at = t0;
    for (const k in prof) { const x = prof[k]; prof[k] = +(x - at).toFixed(1); at = x; }
  }
  // The two eyeballs, each its own mesh turning round its centre (where it looks), with its cornea: the same ball a little
  // bigger, clear, only its shine added
  eyeBalls(g) {
    const p = g.attributes.position, C = {};
    for (const side of [1, -1]) {
      const box = new THREE.Box3();
      for (let i = 0; i < p.count; i++) if (Math.sign(p.getX(i)) === side) box.expandByPoint(new THREE.Vector3().fromBufferAttribute(p, i));
      C[side] = box.getCenter(new THREE.Vector3());
    }
    if (EYES) eyeOffsets(g, C[1], C[-1]);   // (batch 4: where on its eye each vertex is, eyes.js)
    for (const side of [1, -1]) {
      const keep = [], idx = g.index.array, c = C[side];
      for (let t = 0; t < idx.length; t += 3) if (Math.sign(p.getX(idx[t])) === side) keep.push(idx[t], idx[t + 1], idx[t + 2]);
      const eg = g.clone();
      eg.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1));
      eg.translate(-c.x, -c.y, -c.z);
      const cg = eg.clone().scale(1.012, 1.012, 1.012);
      const pivot = new THREE.Group();
      pivot.position.copy(c); pivot.name = side > 0 ? 'eye:l' : 'eye:r';
      const ball = new THREE.Mesh(eg, this.mat(side > 0 ? 'eye:l' : 'eye:r', eyeMaterial));
      const cornea = new THREE.Mesh(cg, this.mat('cornea', () => { const m = new THREE.MeshStandardMaterial({ color: '#000000', roughness: 0.05, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, envMapIntensity: 0.3 }); m.userData.env = 0.3; return m; }));
      cornea.renderOrder = 2; cornea.name = 'cornea'; ball.name = 'eyes';
      pivot.add(ball, cornea);
      this.root.add(pivot);
      this.eyes.push(pivot);
    }
  }
  // The face: { blink, smile, jaw_open, … } 0..1 (MakeHuman's expression units, shape.js); the rest stay at 0
  setExpression(w) {
    this.face = w;
    this.root.traverse(o => {
      if (!o.isMesh || !o.morphTargetInfluences) return;
      this.expr.forEach((id, k) => { o.morphTargetInfluences[k] = w[id] || 0; });
    });
  }
  // Where the eyes look: yaw (right is +) and pitch (up is +), radians
  setGaze(yaw, pitch) { for (const e of this.eyes || []) e.rotation.set(-pitch, yaw, 0, 'YXZ'); }
  // The colours (no new geometry): skin tone, age and layers, eyes, hair and brows, clothes
  colour(look) {
    look = costumed(look);
    const skinMat = this.mats[`skin:${look.sex === 'chico' ? 'chico' : 'chica'}`], S = skinMat?.userData.U, hairC = new THREE.Color(look.hair || '#4a2c1c');
    const bw = look.sex === 'chico' ? BEARD[look.beard] : null;
    if (skinMat) skinMat.sheenColor.set(look.skin || '#e8b07a').multiplyScalar(0.55);   // (the soft light at the edges, of the skin's own colour)
    if (S) {
      S.beard.value.set(...(this.D.hair ? stubbleOf(look) : bw || [0, 0, 0]), 1); S.hairC.value.copy(hairC); S.tone.value.set(look.skin || '#e8b07a');
      S.age.value = Math.min(1, Math.max(0, (yearsOf(look.mh) - 30) / 45));
      SK.skinUniform(S.sk5.value, S.tone.value, hairC, look.sex === 'chico' && !look.mh?.kid && !look.mh?.baby, S.age.value);
      S.eyesF.value.set(...(this.eyesF || [0.3, 0.45]));
      setLayers(S, look);
      this.ink = setInk(S, this.D, this.bodyGeo, inkOf(look), (this.height || 1.7) / 1.7);
    }
    this.mats['eye:l']?.userData.U.iris.value.set(look.eyes || '#3a2a1e');
    this.mats['eye:r']?.userData.U.iris.value.set(look.mh?.eye2 || look.eyes || '#3a2a1e');
    for (const [k, m] of Object.entries(this.mats)) {
      if (k.startsWith('hair:') || k.startsWith('hairsoft:')) m.userData.U.tint.value.copy(hairC);
      else if (k.startsWith('brows:')) m.userData.U.tint.value.copy(hairC).multiplyScalar(0.75);
    }
    for (const c of garmentsOf(look)) {
      const U = this.mats[garmentKey(c)]?.userData.U;
      if (U) { U.c1.value.set(c.colour); U.c2.value.set(c.colour2); U.tear.value = c.tear; U.fleece.value = c.fleece ? 1 : 0; U.skin.value.set(look.skin || '#c99d7b'); }
    }
    // (the hat's and the accessory's colours: their own and their second)
    const hw = costumeHat(look) || headwearOf(look), H = hw.hat && this.mats['hat:' + hw.hat]?.userData.U, A = hw.acc && this.mats['acc:' + hw.acc]?.userData.U;
    if (H) { H.c1.value.set(hw.hatColour); H.c2.value.set(HAT_COLOUR2[hw.hat] || hw.hatColour); }
    if (A) { A.c1.value.set(hw.accColour); A.c2.value.set(ACC_COLOUR2[hw.acc] || hw.accColour).multiplyScalar(ACC_COLOUR2[hw.acc] ? 1 : 0.8); }
    costumeColour(this.mats, look, this.pieces);
    hairColour(this.mats, look);
  }
  mat(key, make) { return (this.mats[key] ||= make()); }
  clear() {
    for (const o of [...this.root.children]) { this.root.remove(o); o.traverse(x => x.geometry?.dispose()); }
  }
  dispose() {
    this.clear();
    for (const m of Object.values(this.mats)) m.dispose();
    this.mats = {};
  }
}

// An outer garment pushed out to lie over an inner one (decimetres, both on the base as fitted): per band of height and of
// angle round the body's axis, the inner one's farthest point, and the outer one at least 7 mm beyond it there (never
// pushed more than most: what is much farther out is not under it, a sleeve). only: just between two heights, and no farther round from the front than turn)
function layOver(outer, inner, most, only = null) {
  const H = 0.15, A = 40, bins = new Map();
  let cz = 0;
  for (let i = 0; i < inner.length; i += 3) cz += inner[i + 2];
  cz /= inner.length / 3;
  const key = (y, a) => Math.floor(y / H) * 1000 + ((Math.floor((a + Math.PI) / (2 * Math.PI) * A) + A) % A);
  for (let i = 0; i < inner.length; i += 3) {
    const x = inner[i], z = inner[i + 2] - cz, k = key(inner[i + 1], Math.atan2(x, z)), r = Math.hypot(x, z);
    if (!(bins.get(k) >= r)) bins.set(k, r);
  }
  for (let i = 0; i < outer.length; i += 3) {
    const x = outer[i], z = outer[i + 2] - cz, a = Math.atan2(x, z), r = Math.hypot(x, z);
    if (only && (outer[i + 1] > only.hi || outer[i + 1] < only.lo || Math.abs(a) > only.turn)) continue;
    let need = 0;
    for (const da of [-1, 0, 1]) for (const dy of [-1, 0, 1]) need = Math.max(need, bins.get(key(outer[i + 1] + dy * H, a + da * 2 * Math.PI / A)) || 0);
    if (need && r < need + 0.07 && need + 0.07 - r < most) { const k = (need + 0.07) / Math.max(r, 1e-6); outer[i] = x * k; outer[i + 2] = cz + z * k; }
  }
}
// The skin's vertices of the hands and forearms (never under a sheet: they hold things, and the sheet lifts with the arm)
let ARMS = null;
function armsOf(D) {
  if (ARMS) return ARMS;
  const a = D.body.arm; ARMS = new Uint8Array(D.head.nbody);
  for (let i = 0; i < ARMS.length; i++) ARMS[i] = a[i * 2 + 1] > 200 ? 1 : 0;
  return ARMS;
}
// A garment's material: by its name, and leather apart (the apron is cloth or leather)
const garmentKey = c => 'garment:' + c.name + (c.leather && c.name === 'delantal' ? ':leather' : '');
// The layers' numbers into the skin's uniforms (skin.js says what each is)
function setLayers(S, look) { layerUniforms(S, look.mh?.skin || {}); }
