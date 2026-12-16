// The light that gives the people volume (plan "personajes realistas", batch 1; ?peoplelight=0: as before). Four parts,
// all in the shaders of the MakeHuman people (src/three/mh: the near skin, eyes and teeth, and the middle level's one
// material), none with a texture of its own but the small roof mask:
//   - the baked occlusion (tools/mh_bake_light.py, the pack's light.* blobs): per vertex how much sky it does not see, as
//     the attribute `occ` (x; 0 open, what WebGL reads where it is missing), with the bent normal's offset from the vertex's
//     own (yzw; 0 none). It darkens the sky's light and its reflection in the eye sockets, the nostrils, the corners of the
//     mouth, under the chin, the ears; the sun only through the open cone round the bent normal, and only in the
//     directional light's loop (the 6 pooled point lights are always in theirs: what goes per light there is paid 7 times).
//     The middle level has it painted in its vertex colours (ingame.js), at no cost
//   - the sky reflected: in place of the scene's environment (a grey ball, and its diffuse part, which the hemisphere light
//     already gives), a sky worked out in the shader from the colours of the hour (look.js lightAt, through engine.js: the
//     same uniforms for everybody, written once a frame). Shown at the edges by Fresnel, times the occlusion
//   - where each one stands, by its own position in the world: under a tree (the contact atlas's canopy, contact3d.js) or a
//     roof (the roof mask here, 1 m a pixel, drawn from world3d.js's roof regions) less of the sky's light. Never a value
//     per person: the materials are shared (MhShape.parts, lowMaterial)
//   - with the sun low, and at night, what the ground and the sky facing it send back to the side in shade (plFill, plFillD:
//     a face against the light was flat and near black); and, on dark skin, more of that soft light (plFill.w), as eyes
//     used to the dark see it (indoors at night too). Nothing of either by day
//   - beyond the sun's shadows (24-30 m), the canopy also takes the sun, as it does on the ground
// Only the game's renderer has the sky and the place (the creator, its preview and the portraits draw with their own lights
// and other programs; peopleRenderer): there the occlusion alone. Nothing of this runs in the world server's Chrome, which
// has no view.
import * as THREE from 'three';
import { apagada } from '../opciones.js';
import { CONTACT, AO_ON, CONTACT_INV } from './contact3d.js';
import { joint } from './mh/shape.js';

export const PEOPLE_LIGHT = !apagada('peoplelight');
// (the tests switch it at run time, A/B in one page: the materials compiled after; the program key says which)
let ON = PEOPLE_LIGHT;
export const peopleLightOn = () => ON;
export function setPeopleLight(on) { ON = !!on && PEOPLE_LIGHT; }
export const peopleKey = () => (ON ? '-pl1' : '');

// The roof mask: one byte a tile over the same 320 m the contact atlas wraps over (CONTACT_INV), 255 under a roof
const SIDE = Math.round(1 / CONTACT_INV);   // (320)
const SKY_K = 0.5;        // the sky's reflection on the people by full day (the world's is 0.08: engine.js ENV_DAY)
const ROOF_DIM = 0.45;    // the sky's light left under a roof, seen from outside
const CANOPY_K = 0.85;    // how much of the canopy's shade the people take (the ground's is all of it)
const FILL = [0.12, 0.5, 0.2];   // with the sun low, what comes back to the shade: of the sun's light, the sky's over it, the horizon's
const NIGHT_FILL = 0.35, DUSK_LIFT = 0.25;   // at night, of the sky's light; and how much of the dark skins' lift there is with the sun low
let MAIN = null, roof = null, ROOF_PX = null;
// The uniforms every person shares: on (x: the sky's reflection, y: the place, while the world is drawn; z: the roof's
// dim; w: the canopy read, the contact atlas there), the sky (zenith, horizon, ground), the sun (colour and way, world)
export const PL = {
  plOn: { value: new THREE.Vector4(SKY_K, 0, ROOF_DIM, 0) },
  plTop: { value: new THREE.Color(0.3, 0.4, 0.55) }, plHor: { value: new THREE.Color(0.6, 0.62, 0.6) }, plGnd: { value: new THREE.Color(0.25, 0.22, 0.18) },
  plSunC: { value: new THREE.Color(1, 0.95, 0.85) }, plSun: { value: new THREE.Vector3(0.3, 0.8, 0.3).normalize() },
  plFill: { value: new THREE.Vector4(0, 0, 0, 0) }, plFillD: { value: new THREE.Vector3(0, 0, 1) },
  plRoof: { value: null }, plContact: CONTACT.map, plCOff: CONTACT.off,
};
// The game's renderer (engine.js, once): only its programs read the sky and the place
export function peopleRenderer(r) {
  if (MAIN || !PEOPLE_LIGHT) return;
  MAIN = r;
  ROOF_PX = new Uint8Array(SIDE * SIDE);
  roof = new THREE.DataTexture(ROOF_PX, SIDE, SIDE, THREE.RedFormat, THREE.UnsignedByteType);
  roof.wrapS = roof.wrapT = THREE.RepeatWrapping;
  roof.minFilter = roof.magFilter = THREE.LinearFilter; roof.generateMipmaps = false; roof.flipY = false;
  roof.needsUpdate = true;
  PL.plRoof.value = roof;
}
// While the world is drawn (engine.js draw: every pass, the player's too), not in a cave nor for anybody else
export const peopleOn = on => { PL.plOn.value.y = on && MAIN ? 1 : 0; };
export function peopleRestored() { if (roof) roof.needsUpdate = true; }

// Each frame (engine.js, after the light of the hour): the sky's colours from the world's (the sky dome's zenith and
// horizon, the hemisphere light's ground, all as dim as the hemisphere light is: indoors, under the water), the sun's; in a
// cave the hemisphere's own. And the roof mask when the roofs or the place change
export function peopleFrame(view, cave, indoors) {
  if (!MAIN) return;
  const h = view.hemi, k = h.intensity, U = PL;
  if (cave) { U.plTop.value.copy(h.color).multiplyScalar(k * 0.3); U.plHor.value.copy(U.plTop.value); U.plGnd.value.copy(h.groundColor).multiplyScalar(k * 0.3); }
  else {
    U.plTop.value.copy(view.skyU.top.value).multiplyScalar(k); U.plHor.value.copy(view.skyU.horizon.value).multiplyScalar(k);
    U.plGnd.value.copy(h.groundColor).multiplyScalar(k * 0.5);
  }
  U.plSunC.value.copy(view.sun.color).multiplyScalar(view.sun.intensity);
  if (view.sunDir) U.plSun.value.copy(view.sunDir);
  // (the light sent back, from where the sun shines on: opposite it and a little to a side, so a cheek keeps its shape)
  const night = view.night || 0, gold = cave || indoors ? 0 : (view.dusk || 0) * (1 - night), F = U.plFill.value, S = U.plSunC.value, T = U.plTop.value, H = U.plHor.value, soft = cave || indoors ? 0 : NIGHT_FILL * night * k;
  F.set(gold * (FILL[0] * S.r + FILL[1] * T.r + FILL[2] * H.r) + soft * h.color.r, gold * (FILL[0] * S.g + FILL[1] * T.g + FILL[2] * H.g) + soft * h.color.g, gold * (FILL[0] * S.b + FILL[1] * T.b + FILL[2] * H.b) + soft * h.color.b, cave ? 0 : Math.max(night, DUSK_LIFT * gold));
  const sx = U.plSun.value.x, sz = U.plSun.value.z;
  U.plFillD.value.set(-sx * 0.8 - sz * 0.6, 0.25 * Math.hypot(sx, sz), -sz * 0.8 + sx * 0.6).normalize();
  // (indoors the whole scene's sky light is halved already: under a roof, no more on top of that)
  U.plOn.value.z = indoors ? 1 : ROOF_DIM;
  U.plOn.value.w = AO_ON && CONTACT.map.value ? 1 : 0;
  if (!cave) roofMask(view.world, view.cam?.target);
}
// The roof regions near the camera (world3d.js: regionOf "tx,ty" → its region; a glass roof lets the sky in) painted
// again when they change (world3d regionsV) or the camera goes 60 m from where they were painted
let roofV = -1, roofAt = null;
function roofMask(w, at) {
  if (!w || !at) return;
  const moved = !roofAt || Math.hypot(at.x - roofAt[0], at.z - roofAt[1]) > 60;
  if (w.regionsV === roofV && !moved) return;
  roofV = w.regionsV; roofAt = [at.x, at.z];
  ROOF_PX.fill(0);
  const R = 150;
  for (const [k, key] of w.regionOf) {
    const c = k.indexOf(','), x = +k.slice(0, c), y = +k.slice(c + 1);
    if (Math.abs(x - at.x) > R || Math.abs(y - at.z) > R || w.regions.get(key)?.glass) continue;
    ROOF_PX[(((y % SIDE) + SIDE) % SIDE) * SIDE + (((x % SIDE) + SIDE) % SIDE)] = 255;
  }
  roof.needsUpdate = true;
}

// ---- The shaders ----
const INV = CONTACT_INV.toFixed(8);
// (where each one stands is read per vertex, not per pixel: the roof mask is 1 m a pixel and the canopy soft, and the
// clothes and the hair fill most of a near person's ~200 thousand pixels; x what it sees of the sky, y the canopy where
// the sun comes through to it, for beyond the shadows)
const VERT_PARS = `varying vec2 vPlSky;
#ifdef PL_MAIN
uniform vec4 plOn; uniform sampler2D plRoof, plContact; uniform vec2 plCOff;
#endif
#ifdef PL_OCC
attribute vec4 occ; varying float vPlOcc; varying vec3 vPlBent;
#endif`;
const VERT_SKY = `vPlSky = vec2(1.0);
#ifdef PL_MAIN
if (plOn.y > 0.5) {
  vec2 plW = ( modelMatrix * vec4( transformed, 1.0 ) ).xz, uv = plW * ${INV};
  float c = plOn.w > 0.5 ? textureLod(plContact, uv, 0.0).g : 1.0;
  vPlSky.x = mix(1.0, plOn.z, textureLod(plRoof, uv, 0.0).r) * mix(1.0, c, ${CANOPY_K.toFixed(2)});
  if (plOn.w > 0.5) vPlSky.y = mix(1.0, textureLod(plContact, (plW + plCOff) * ${INV}, 0.0).g, ${CANOPY_K.toFixed(2)});
}
#endif`;
const FRAG_PARS = `varying vec2 vPlSky;
#ifdef PL_OCC
varying float vPlOcc; varying vec3 vPlBent;
#endif
#ifdef PL_MAIN
uniform vec4 plOn, plFill; uniform vec3 plTop, plHor, plGnd, plSunC, plSun, plFillD;
#endif
// How much of the sky this point sees: a roof over it (the mask), the canopy (the contact atlas's G); 1 open. Only in the
// game's renderer (PL_MAIN): another's programs do not even name these textures, or it would take its own copy of them
float plSkyAt() { return vPlSky.x; }
// The sun's (or moon's) light let through, by the directional light's way (view space): the open cone round the bent
// normal (its cosine from the occlusion: a cosine-weighted cone sees 1 - cos² of the sky), and, beyond the shadows, the canopy
float plDir(vec3 L) {
  float v = 1.0;
#ifdef PL_OCC
  if (vPlOcc > 0.01) {
    float c = sqrt(saturate(vPlOcc));
    v = mix(1.0, smoothstep(c - 0.35, c + 0.12, dot(normalize(vPlBent), L)), smoothstep(0.03, 0.3, vPlOcc));
  }
#endif
#if defined( PL_MAIN ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if (plOn.y > 0.5 && plOn.w > 0.5) {
    vec4 sc = vDirectionalShadowCoord[ 0 ]; sc.xyz /= sc.w;
    vec2 bd = abs(sc.xy * 2.0 - 1.0);
    float o = sc.z > 1.0 ? 1.0 : smoothstep(0.82, 1.0, max(bd.x, bd.y));
    v *= mix(1.0, vPlSky.y, o);
  }
#endif
  return v;
}
// The sky reflected (view space in, a radiance out): zenith to horizon above, the ground's colour below, blurred towards
// their mean the rougher, and a halo round the sun
#ifdef PL_MAIN
vec3 plSkyLight(vec3 V, vec3 N, float rough) {
  vec3 R = normalize(mix(reflect(-V, N), N, rough * rough));
  vec3 Rw = inverseTransformDirection(R, viewMatrix);
  float y = Rw.y;
  vec3 c = y > 0.0 ? mix(plHor, plTop, pow(y, 0.7)) : mix(plHor, plGnd, smoothstep(0.0, 0.35, -y));
  c = mix(c, 0.35 * (plTop + plHor) + 0.3 * plGnd, rough * rough * 0.6);
  float s = max(dot(Rw, plSun), 0.0), e = mix(48.0, 3.0, rough);
  c += plSunC * pow(s, e) * (e + 2.0) * 0.004 * (1.0 - rough);
  return c * plOn.x;
}
#endif`;
// The sun's loop of three r160 (lights_fragment_begin), and what is added in it
const DIR_HOOK = 'getDirectionalLightInfo( directionalLight, directLight );';
const SKY_MAPS = `#if defined( RE_IndirectSpecular )
	radiance += plSkyLight( geometryViewDir, geometryNormal, material.roughness );
#endif`;
// (after everything has been lit: the sky's light and its reflection times what the point sees of the sky; a little of the
// direct, as the light round the person would not reach into a nostril; the reflection by Lagarde's specular occlusion)
const AO_FRAG = `{
#ifdef PL_MAIN
  if (plOn.y > 0.5) {
    float plW = 0.5 + 0.5 * dot(inverseTransformDirection(geometryNormal, viewMatrix), plFillD);
    reflectedLight.indirectDiffuse += plFill.rgb * plW * plW * BRDF_Lambert(material.diffuseColor);
#ifdef PL_SKIN
    reflectedLight.indirectDiffuse *= 1.0 + PL_SKIN * plFill.w * clamp(0.24 / max(dot(PL_TONE, vec3(0.2126, 0.7152, 0.0722)), 0.02) - 1.0, 0.0, 4.0);
#endif
  }
#endif
#ifdef PL_OCC
  float plV = 1.0 - vPlOcc;
#else
  float plV = 1.0;
#endif
  float plS = plSkyAt(), plNV = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectDiffuse *= plV * plS;
  reflectedLight.indirectSpecular *= plS * saturate(pow(plNV + plV, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + plV);
  reflectedLight.directDiffuse *= 1.0 - 0.25 * (1.0 - plV); reflectedLight.directSpecular *= 1.0 - 0.6 * (1.0 - plV);
}`;
let warned = false;
const swap = (s, a, b, what) => { if (s.includes(a)) return s.replace(a, b); if (!warned) { warned = true; console.warn('People light: three has changed, no hook for ' + what); } return s; };
// A people's material's shader (onBeforeCompile's sh, its renderer): occ, the mesh carries the `occ` attribute (the near
// skin, eyes and teeth; not the middle level, painted); sky, the sky reflected in place of the scene's (not the clothes'
// and the hair's, which keep their own: only where they stand, PLACE); skin, two GLSL
// expressions, how much of a pixel is skin and that skin's tone (plFill.w: by the tone, not the pixel, or a tattoo would
// fade at night). Call it after the material's own patches. Nothing when off
export const PLACE = { occ: false, sky: false };
export function lightPeople(sh, renderer, { occ = true, sky = true, skin = null } = {}) {
  const main = renderer === MAIN && !!MAIN;
  // (the uniforms even when off: a material keeps the uniforms of its last compile, and when it goes back to a program it
  // had, three does not ask again; switched at run time (the tests), the samplers would be left on the unit of its map)
  if (main) Object.assign(sh.uniforms, PL);
  if (!ON || (!main && !occ)) return;
  const def = (occ ? '#define PL_OCC\n' : '') + (main ? '#define PL_MAIN\n' : '') + (skin ? `#define PL_SKIN ${skin[0]}\n#define PL_TONE ${skin[1]}\n` : '');
  let v = sh.vertexShader, f = sh.fragmentShader;
  v = def + swap(v, '#include <common>', `#include <common>\n${VERT_PARS}`, 'vert common');
  if (occ) {
    v = swap(v, '#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 plBent = objectNormal + occ.yzw;', 'beginnormal');
    v = swap(v, '#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n#ifdef USE_SKINNING\nplBent = ( skinMatrix * vec4( plBent, 0.0 ) ).xyz;\n#endif', 'skinnormal');
    v = swap(v, '#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvPlBent = normalMatrix * plBent;\nvPlOcc = occ.x;', 'defaultnormal');
  }
  v = swap(v, '#include <project_vertex>', '#include <project_vertex>\n' + VERT_SKY, 'project');
  f = def + swap(f, 'void main() {', `${FRAG_PARS}\nvoid main() {`, 'main');
  f = swap(f, '#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(DIR_HOOK, DIR_HOOK + '\n\t\tdirectLight.color *= plDir( directLight.direction );'), 'sun loop');
  if (main && sky) f = swap(f, '#include <lights_fragment_maps>', SKY_MAPS, 'sky');
  f = swap(f, '#include <aomap_fragment>', '#include <aomap_fragment>\n' + AO_FRAG, 'occlusion');
  sh.vertexShader = v; sh.fragmentShader = f;
}

// A person's vertices' `occ` from the pack's bake (light: the pack's per vertex bytes, occlusion then the bent normal's
// offset as int8; rmap: render vertex → its vertex there), as normalized bytes: x 0..127 the occlusion, yzw the offset.
// Without the bake (an older pack) all 0: no effect. extra(r): more occlusion for render vertex r (0..1), or null; k, how
// much of the bake (the eyes take half: the lids' whole shade leaves the white grey and the iris black)
export function occAttribute(light, rmap, extra = null, k = 1) {
  const n = rmap.length, a = new Int8Array(n * 4);
  for (let r = 0; r < n; r++) {
    const i = rmap[r] * 4;
    let o = light ? k * light[i] / 255 : 0;
    if (extra) o = 1 - (1 - o) * (1 - extra(r));
    a[r * 4] = Math.round(Math.min(1, o) * 127);
    if (light) { a[r * 4 + 1] = (light[i + 1] << 24) >> 24; a[r * 4 + 2] = (light[i + 2] << 24) >> 24; a[r * 4 + 3] = (light[i + 3] << 24) >> 24; }
  }
  return new THREE.BufferAttribute(a, 4, true);
}
// The eye sockets' shade, less (the bake's whole, over a photo with its own, read as dark rings): a copy of the body's bytes,
// changed once for everybody
const SOCKET = 0.5;
function softSockets(D, L) {
  const v = D.pos, e = joint(D, v, 'joint-l-eye');
  for (let i = 0; i < D.head.nbody; i++) {
    const d = Math.hypot(Math.abs(v[i * 3]) - Math.abs(e[0]), (v[i * 3 + 1] - e[1]) * 1.3);
    if (d < 0.42 && v[i * 3 + 2] > e[2] - 0.3) L[i * 4] = Math.round(L[i * 4] * (1 - SOCKET * Math.min(1, (0.42 - d) / 0.2)));
  }
  return L;
}
// The pack's bake for a part ('body', or a proxy's name: 'high-poly', 'teeth_base'), or null
export function bakedLight(D, part) {
  if (!ON) return null;
  const c = (D.light ||= {});
  if (!(part in c)) { c[part] = D.view(part === 'body' ? 'light.body' : 'light.p.' + part, Uint8Array); if (part === 'body' && c[part]) c[part] = softSockets(D, c[part].slice()); }
  return c[part];
}
// A bound mesh's occlusion (a proxy: its three base vertices' by their weights), per its vertex, 0..1; null without the bake
export function proxyOcclusion(D, d, nv) {
  const L = bakedLight(D, 'body');
  if (!L) return null;
  const out = new Float32Array(nv);
  for (let i = 0; i < nv; i++) {
    let o = 0, w = 0;
    for (let k = 0; k < 3; k++) { const x = Math.abs(d.w[i * 3 + k]); o += x * L[d.refs[i * 3 + k] * 4] / 255; w += x; }
    out[i] = w > 0 ? o / w : 0;
  }
  return out;
}
