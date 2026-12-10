// The skin as flesh, not wax (plan "personajes realistas", batch 5; ?skin=0: as before). In the MakeHuman people's skin
// (mh/person.js skinMaterial, the creator's and the game's near level) and, as colours per vertex, in the middle level
// (mh/ingame.js lowGeometry):
//   - colour by zones: the cheeks, the nose, the ears, the lips, the knuckles and the knees a little redder, the forehead
//     a little yellower, from the attribute `flesh` (fleshSteps: x red, y yellow, z thin, the ears and the nose's wings;
//     0 where it is missing: no effect), and more of the photo's own colour kept; all softer on the darker tones. A
//     grey-blue shade where a grown man shaves (the beard's zones, beardZone)
//   - in the sun's loop only (the 6 pooled point lights are always in theirs: what goes per light there is paid 7 times):
//     the shadow's edge reddish (each channel its own curve of the shadow), the light through the ears and the nose's wings
//     worked out with the sun as it is before any shadow (a fixed thickness, and only with a strong sun: the moon does not
//     light them) but put out where something at least SELF_M nearer the sun keeps it off (a roof, a wall, a tree; not the
//     head itself), and in the game, where the skin has no sheen, a cheap rim at the edges facing the sun
//   - the roughness: 0.5 the face, 0.6 the body, a touch by the photo's detail
//   - in the game (no bump map there): relief from the photo's lightness the skin already reads, by the screen's
//     derivatives, deeper with age: the old get back the wrinkles they have in the creator. No texture read more
//   - the skin's own tone curve (look.js SKIN_TONE_GLSL): the half of a face in shade keeps its colour, it does not go ash
// Uniform sk5 (per look's material, colour()): x the shave's shade, y the photo's colour kept, z the zones' strength, w the
// relief. The Penner pre-integrated table (point 7 of the plan) is left for later, as the plan says.
import * as THREE from 'three';
import { apagada } from '../opciones.js';
import { joint } from './mh/shape.js';
import { SKIN_TONE_GLSL } from './look.js';

export const SKIN5 = !apagada('skin');
// (the tests switch it at run time, A/B in one page: the materials compiled after; the program key says which)
let ON = SKIN5;
export const skinOn = () => ON;
export function setSkin(on) { ON = !!on && SKIN5; }
export const skinKey = () => (ON ? '-sk5' : '');

const RED = [0.16, -0.11, -0.12], YELLOW = [0.03, 0.01, -0.08], SHAVE = [0.74, 0.8, 0.9];   // (per channel, at full strength)
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

// The look's numbers (person.js colour): tone and hair colours (linear), a grown man or not, the age 0..1 (30 to 75 years)
export function skinUniform(v, tone, hairC, man, age) {
  const dark = 1 - THREE.MathUtils.smoothstep(lum(tone), 0.03, 0.3), hairDark = 1 - Math.min(1, lum(hairC) * 3);
  v.set(man ? 0.75 * (0.45 + 0.55 * hairDark) * (1 - 0.5 * dark) : 0, 0.56 - 0.16 * dark, 1 - 0.65 * dark, 0.22 + 0.9 * age);
  return v;
}
// The colour a vertex of the middle level takes for its zones (tone: a THREE.Color, changed; fl the flesh bytes x and y
// 0..1; shave its beard zone times the shave's shade)
export function fleshTone(tone, red, yellow, shave, k) {
  red *= k; yellow *= k;
  tone.r *= (1 + RED[0] * red + YELLOW[0] * yellow) * (1 - (1 - SHAVE[0]) * shave);
  tone.g *= (1 + RED[1] * red + YELLOW[1] * yellow) * (1 - (1 - SHAVE[1]) * shave);
  tone.b *= (1 + RED[2] * red + YELLOW[2] * yellow) * (1 - (1 - SHAVE[2]) * shave);
  return tone;
}

// Per render vertex (rmap), as normalized bytes. The zones are found once, on MakeHuman's own base (D.pos, decimetres: the
// same vertices are the cheeks, the ears, the knuckles of everybody, so a child's or a wide face carries them where its
// own are), and shared by all (D.flesh; the bytes only, each body its own buffer). Soft blobs: the cheeks, the nose's tip
// and wings, the ears, the lips, the forehead (yellow), the knuckles (MakeHuman's hand-3 joint) and the front of the
// knees. late(): giving way (the first body alone, some ms)
export function* fleshSteps(D, rmap, late = () => false) {
  D.flesh ||= yield* fleshBytes(D, rmap, late);
  return new THREE.BufferAttribute(D.flesh, 4, true);
}
function* fleshBytes(D, rmap, late) {
  const v = D.pos, nb = D.head.nbody, f = new Float32Array(nb * 3);
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const band = (x, lo, hi, soft) => ss(lo - soft, lo + soft, x) * (1 - ss(hi - soft, hi + soft, x));
  const blob = (dx, dy, rx, ry) => Math.exp(-(dx * dx) / (rx * rx) - (dy * dy) / (ry * ry));
  const J = n => { try { return joint(D, v, n); } catch { return null; } };
  const knees = ['joint-l-knee', 'joint-r-knee'].map(J).filter(Boolean), hands = ['joint-l-hand-3', 'joint-r-hand-3'].map(J).filter(Boolean);
  // (the face's landmarks, as person.js faceMaps: the left eye, the tips of the nose and the chin, the mouth's height)
  const e = joint(D, v, 'joint-l-eye');
  const tip = (lo, hi) => { let best = -1; for (let i = 0; i < nb; i++) { const y = v[i * 3 + 1]; if (Math.abs(v[i * 3]) < 0.04 && y > lo && y < hi && (best < 0 || v[i * 3 + 2] > v[best * 3 + 2])) best = i; } return best < 0 ? [0, lo, 0] : [0, v[best * 3 + 1], v[best * 3 + 2]]; };
  const nose = tip(e[1] - 0.9, e[1] - 0.2), chin = tip(nose[1] - 1.3, nose[1] - 0.55), mouth = nose[1] - 0.27;
  for (let i = 0; i < nb; i++) {
    if ((i & 1023) === 0 && late()) yield;
    const x = v[i * 3], ax = Math.abs(x), y = v[i * 3 + 1], z = v[i * 3 + 2];
    let red = 0, yel = 0, thin = 0;
    if (y < e[1] + 1.6 && y > chin[1] - 0.6 && ax < 1.0) {
      const front = ss(e[2] - 0.75, e[2] - 0.35, z), dz = z - chin[2];
      // (the cheek's round, well under the lower lid: higher up it reads as a cold, or crying)
      const cheek = blob(ax - 0.4, y - e[1] + 0.37, 0.24, 0.21) * front * (1 - ss(e[1] - 0.2, e[1] - 0.1, y));
      const tip = blob(ax, y - nose[1] - 0.04, 0.16, 0.18) * ss(nose[2] - 0.55, nose[2] - 0.25, z);
      const wing = blob(ax - 0.14, y - nose[1] + 0.01, 0.08, 0.09) * ss(nose[2] - 0.65, nose[2] - 0.35, z);
      const ears = ss(0.6, 0.68, ax) * band(y, e[1] - 0.6, e[1] + 0.3, 0.08) * (1 - ss(-0.2, 0.2, z - e[2])), flap = ears * ss(0.72, 0.8, ax);   // (the ear's flap, off the head's side)
      const lips = (1 - ss(0.15, 0.24, ax)) * band(y, mouth - 0.1, mouth + 0.06, 0.025) * ss(-0.5, -0.25, dz);
      red = Math.max(cheek, 0.6 * tip, 0.35 * wing, 0.8 * ears, 0.6 * lips);
      yel = (1 - ss(0.35, 0.55, ax)) * band(y, e[1] + 0.35, e[1] + 1.15, 0.12) * front;
      thin = Math.max(flap, 0.2 * wing);
    }
    for (const k of knees) { const d = Math.abs(y - k[1]) < 1.2 ? Math.hypot(x - k[0], y - k[1], z - k[2]) : 9; if (d < 1.2) red = Math.max(red, 0.7 * Math.exp(-(d * d) / 0.3) * ss(k[2] - 0.25, k[2] + 0.15, z)); }
    for (const h of hands) { const d = Math.abs(y - h[1]) < 1 ? Math.hypot(x - h[0], y - h[1], z - h[2]) : 9; if (d < 1) red = Math.max(red, 0.75 * Math.exp(-(d * d) / 0.12)); }
    f[i * 3] = red; f[i * 3 + 1] = yel; f[i * 3 + 2] = thin;
  }
  const out = new Uint8Array(rmap.length * 4);
  for (let r = 0; r < rmap.length; r++) for (let c = 0; c < 3; c++) out[r * 4 + c] = Math.round(Math.min(1, f[rmap[r] * 3 + c]) * 255);
  return out;
}

// ---- The shaders: the skin material's (person.js), after its own patches and the people's light (peoplelight.js) ----
export const VERT = 'attribute vec4 flesh; varying vec4 vFlesh;';
export const VERT_MAIN = 'vFlesh = flesh;';
export const FRAG_PARS = `uniform vec4 sk5; varying vec4 vFlesh;
vec3 skPerturb(vec3 p, vec3 n, vec2 dH, float fd) {
  vec3 sx = normalize(dFdx(p)), sy = normalize(dFdy(p)), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * fd;
  return normalize(abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2));
}`;
// (in the skin's map part: dt the photo's detail, dl its lightness; in place of its tone line)
export const COLOUR = `diffuseColor.rgb *= tone * mix(vec3(dl), dt, sk5.y);
{
  float skR = vFlesh.x * sk5.z, skY = vFlesh.y * sk5.z;
  diffuseColor.rgb *= vec3(1.0) + skR * vec3(${RED.join(', ')}) + skY * vec3(${YELLOW.join(', ')});
}`;
// (after the layers: where a grown man shaves, the shade of the beard under the skin)
export const SHAVE_GLSL = `diffuseColor.rgb *= mix(vec3(1.0), vec3(${SHAVE.join(', ')}), sk5.x * max(max(vBeard.x, vBeard.y), vBeard.z));`;
export const ROUGH = `roughnessFactor = mix(0.6, 0.5, vZone.w) + (1.0 - dl) * 0.06;
roughnessFactor = mix(roughnessFactor, 0.38, vZone.x * 0.85);
roughnessFactor = mix(roughnessFactor, 0.32, vZone.y);`;
// (the game's free relief: the photo's lightness as height, by the screen's derivatives)
export const RELIEF = `#ifndef USE_BUMPMAP
{ float skH = dl * sk5.w * 0.5; normal = skPerturb(-vViewPosition, normal, vec2(dFdx(skH), dFdy(skH)), faceDirection); }
#endif`;
const DIR_HOOK = 'getDirectionalLightInfo( directionalLight, directLight );';
// (the sun as it comes, before the bent normal's cone and the shadow; declared once, before the loop: three unrolls it
// into one scope)
const SUN_RAW = '\n\t\tskC0 = directLight.color;';
// (the shadow's edge reddish: the cone and the shadow together as a fraction, each channel its curve)
const SUN_PRE = `{
			float skS = saturate( dot( directLight.color, vec3( 1.0 ) ) / max( dot( skC0, vec3( 1.0 ) ), 1e-5 ) );
			directLight.color = skC0 * pow( vec3( skS ), vec3( 0.62, 1.0, 1.12 ) );
		}
		`;
// (through the ears and the nose's wings: the sun from behind, a fixed thickness, only with a strong sun; not where
// something else keeps the sun off this person, a roof, a wall, a tree: the shadow map again, this time against what is
// SELF_M nearer the sun, so not the head's own shadow, which would put out every ear; only those few pixels read it. And
// in the game, a rim of the skin's colour where the sun grazes)
const SELF_M = 0.4, SUN_DEPTH = 66;   // (metres; the depth of the sun's shadow camera, engine.js: far less near)
// (and in a close-up, HERO, mh/tiers.js: the T's second, sharper shine, the skin's oil over the first)
const HERO_SHINE = '0.22';
const SUN_POST = `
		if ( vFlesh.z > 0.02 ) {
			float skV = 1.0;
#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
			if ( receiveShadow ) skV = getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias - ${(SELF_M / SUN_DEPTH).toFixed(5)}, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] );
#endif
			float skL = dot( skC0, vec3( 0.2126, 0.7152, 0.0722 ) ), skN = dot( geometryNormal, directLight.direction );
			vec3 skH = normalize( directLight.direction + geometryNormal * 0.3 );
			float skT = ( pow( saturate( dot( geometryViewDir, -skH ) ), 3.0 ) * 0.9 + 0.3 * saturate( -skN ) ) * vFlesh.z * smoothstep( 0.6, 1.4, skL ) * skV;
			reflectedLight.directDiffuse += skT * 1.1 * skC0 * sssTint * BRDF_Lambert( material.diffuseColor );
		}
#ifndef USE_SHEEN
		{
			float skN = dot( geometryNormal, directLight.direction );
			float skRim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 4.0 ) * saturate( skN + 0.35 );
			reflectedLight.directDiffuse += skRim * 0.5 * directLight.color * material.diffuseColor;
		}
#endif
#ifdef HERO
		if ( vZone.x > 0.02 ) {
			vec3 hrH = normalize( directLight.direction + geometryViewDir );
			float hrL = saturate( dot( geometryNormal, directLight.direction ) ), hrV = saturate( dot( geometryNormal, geometryViewDir ) ), hrF = 0.028 + 0.972 * pow( 1.0 - saturate( dot( geometryViewDir, hrH ) ), 5.0 );
			reflectedLight.directSpecular += vZone.x * ${HERO_SHINE} * hrL * directLight.color * hrF * V_GGX_SmithCorrelated( 0.06, hrL, hrV ) * D_GGX( 0.06, saturate( dot( geometryNormal, hrH ) ) );
		}
#endif`;
// The middle level's skin (mh/ingame.js lowMaterial; mask, a GLSL expression: how much of a pixel is skin) lit as the near
// one's, so that nobody changes colour where one gives way to the other (plan, batch 6): its curve, its shine, its wrap
// of the sun and its rim. Nothing in the other lights
export function lowSkin(sh, r, mask) {
  let f = sh.fragmentShader;
  const hook = (a, b) => { if (f.includes(a)) f = f.replace(a, b); else console.warn('Skin: three has changed, no ' + a); };
  hook('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nfloat lowSk = ${mask};\nroughnessFactor = mix(roughnessFactor, 0.56, lowSk);`);
  hook('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 1.0 - 0.5 * lowSk; material.specularF90 *= 1.0 - 0.5 * lowSk;');
  if (f.includes('#include <lights_fragment_begin>')) f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin);
  const at = f.indexOf(DIR_HOOK), b = at < 0 ? -1 : f.indexOf('RE_Direct(', at), e = b < 0 ? -1 : f.indexOf(';', b);
  if (e < 0) console.warn('Skin: three has changed, no sun RE_Direct');
  else f = f.slice(0, e + 1) + `
		{
			float lkN = dot( geometryNormal, directLight.direction );
			float lkRim = pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 4.0 ) * saturate( lkN + 0.35 );
			reflectedLight.directDiffuse += lowSk * directLight.color * ( ( saturate( ( lkN + 0.3 ) / 1.3 ) - saturate( lkN ) ) * vec3( 0.55, 0.198, 0.132 ) * BRDF_Lambert( material.diffuseColor ) + lkRim * 0.5 * material.diffuseColor );
		}` + f.slice(e + 1);
  if (SKIN_TONE_GLSL && r?.toneMapping === THREE.CustomToneMapping) {
    f = f.replace('void main() {', '#ifdef TONE_MAPPING\n' + SKIN_TONE_GLSL + '\n#endif\nvoid main() {');
    hook('#include <tonemapping_fragment>', '#if defined( TONE_MAPPING )\n\tgl_FragColor.rgb = mix( toneMapping( gl_FragColor.rgb ), SkinToneMapping( gl_FragColor.rgb ), lowSk );\n#endif');
  }
  sh.fragmentShader = f;
}
// The sun's loop of the skin's fragment shader (its include expanded if the people's light has not done it)
export function skinSun(f) {
  if (f.includes('#include <lights_fragment_begin>')) f = f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin);
  const a = f.indexOf(DIR_HOOK);
  if (a < 0) { console.warn('Skin: three has changed, no sun loop'); return f; }
  const at = a + DIR_HOOK.length, b = f.indexOf('RE_Direct(', at), e = b < 0 ? -1 : f.indexOf(';', b);
  if (e < 0) { console.warn('Skin: three has changed, no sun RE_Direct'); return f; }
  f = f.slice(0, at) + SUN_RAW + f.slice(at, b) + SUN_PRE + f.slice(b, e + 1) + SUN_POST + f.slice(e + 1);
  return f.replace('void main() {', 'void main() {\n\tvec3 skC0 = vec3( 0.0 );');
}
// The skin's own tone curve, if the game's renderer draws with look.js's (the creator and the portraits too)
export function skinTone(f, r) {
  if (!SKIN_TONE_GLSL || r?.toneMapping !== THREE.CustomToneMapping) return f;
  // (three puts the curves' functions in the shader's prefix, before all of it: so before main is after them)
  // (and none of it where three draws with no curve, to a texture: there are no curve's functions there to lean on)
  return f.replace('void main() {', '#ifdef TONE_MAPPING\n' + SKIN_TONE_GLSL + '\n#endif\nvoid main() {')
    .replace('#include <tonemapping_fragment>', '#if defined( TONE_MAPPING )\n\tgl_FragColor.rgb = SkinToneMapping( gl_FragColor.rgb );\n#endif');
}
