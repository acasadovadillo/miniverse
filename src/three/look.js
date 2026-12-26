// The game's light and colour (see src/arte.js and section 4.10 of docs/propuesta-arte.md). Without post-processing: the tone curve is Three's AgX with a little more contrast, and the light comes from a table
// per moment of the day (noon, dusk, night and rain) that is blended continuously according to the hour and the weather.
// The values come from the look tests (docs/pruebas-arte/look/base.js), calibrated on screenshots.
import * as THREE from 'three';
import { apagada } from '../opciones.js';
// The curve: exposure, power, contrast and saturation (with little light the colour dims: otherwise, the paint
// saturates in the shade and at night)
export const CURVA = { exp: 2.2, pot: 1.15, con: 0.4, sat: 1.08 };

// It is installed before any material is compiled (when this file loads): it replaces Three's empty tone function
// (CustomToneMapping) with the AgX with the adjustment, and makes the sun's shadow fade before the edge of
// its area, so that with the camera low the cut is not seen. Returns the tone the renderer must use.
let TONE = THREE.AgXToneMapping;
// The skin's own curve (plan "personajes realistas", batch 5; three/skinlook.js): the same, but in the shade the colour's
// floor is 0.75, not 0.62, so the half of a face in shadow keeps its colour instead of going ash. GLSL, SkinToneMapping
// (color); '' if three's chunk has changed. Only the skin's programs use it: the world keeps its curve
export let SKIN_TONE_GLSL = '';
export const SKIN_SAT = 0.75;
// Colour grading (ROADMAP «Corrección de color»; ?gradacion=0: the curve alone, as before): a small grade inside the curve
// itself, so it is applied once per pixel with no extra pass (bloom.js copies the finished canvas: never twice). gradeA: rgb,
// the tint's multiplier less 1 (luminance kept), a: saturation less 1; gradeB: x contrast (+ more S, - softer), y lift of the
// shadows. Float32Arrays, so three's uniform cloning shares them with every built-in material (all zero: untouched; a shader
// material without them, the same). gradeAt moves them each frame
export const GRADING = !apagada('gradacion');
export const GRADE = { gradeA: { value: new Float32Array(4) }, gradeB: { value: new Float32Array(4) } };
const GA = GRADE.gradeA.value, GB = GRADE.gradeB.value;
{
  const C = THREE.ShaderChunk, chunk = C.tonemapping_pars_fragment, m = chunk.match(/vec3 AgXToneMapping\( vec3 color \) \{[\s\S]*?\n\}/), hueco = /vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/;
  const sig = 'color = agxDefaultContrastApprox( color );', f = n => n.toFixed(4);
  if (m && hueco.test(chunk) && m[0].includes(sig)) {
    const ajuste = `${sig}
      float lkL = pow(max(dot(color, vec3(0.2126, 0.7152, 0.0722)), 0.0), ${f(CURVA.pot)});
      color = clamp(lkL + mix(0.62, ${f(CURVA.sat)}, smoothstep(0.12, 0.48, lkL)) * (pow(max(color, vec3(0.0)), vec3(${f(CURVA.pot)})) - lkL), 0.0, 1.0);
      color = mix(color, color * color * (3.0 - 2.0 * color), ${f(CURVA.con)});${GRADING ? '\n      color = lkGrade(color);' : ''}`;
    const grade = GRADING ? `
uniform vec4 gradeA;
uniform vec4 gradeB;
vec3 lkGrade(vec3 c) {
  c *= 1.0 + gradeA.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = clamp(mix(vec3(l), c, 1.0 + gradeA.a), 0.0, 1.0);
  c = mix(c, c * c * (3.0 - 2.0 * c), gradeB.x);
  return gradeB.y + c * (1.0 - gradeB.y);
}` : '';
    C.tonemapping_pars_fragment = chunk.replace(hueco, '') + grade + '\n' + m[0].replace('AgXToneMapping', 'CustomToneMapping').replace(sig, ajuste);
    SKIN_TONE_GLSL = m[0].replace('AgXToneMapping', 'SkinToneMapping').replace(sig, ajuste.replace('mix(0.62,', `mix(${f(SKIN_SAT)},`));
    TONE = THREE.CustomToneMapping;
    // (every built-in material's uniforms are cloned from ShaderLib when its program is made: the arrays go by reference)
    if (GRADING) for (const k in THREE.ShaderLib) if (THREE.ShaderLib[k].uniforms) Object.assign(THREE.ShaderLib[k].uniforms, GRADE);
  } else console.warn('La curva de tono de Three ha cambiado: se usa AgX tal cual');
  if (C.shadowmap_pars_fragment.includes('return shadow;'))
    C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.replace('return shadow;', 'vec2 lkB = abs(shadowCoord.xy * 2.0 - 1.0); return mix(shadow, 1.0, smoothstep(0.82, 1.0, max(lkB.x, lkB.y)));');
}
export const TONE_MAPPING = TONE;

// The light of each moment: the sky's zenith and horizon (by «cielo», before the curve, so that the colour seen
// comes close to the table's), sun (colour and intensity), hemispheric (sky, ground, intensity), fog and clouds. The
// intensities are those calibrated in the tests (in r160 the lights are divided by π and AgX flattens).
const H = {
  dia: { cenit: '#7f9fb8', horiz: '#c9d2d0', sol: '#fff0dc', solI: 2.4, hemiC: '#b9c6cf', hemiS: '#6b5f4e', hemiI: 2.1, niebla: [60, 150], cielo: 1.3, nube: 0.82 },
  tarde: { cenit: '#6f7f9a', horiz: '#d9b08c', sol: '#ffc48f', solI: 3.2, hemiC: '#a9a7ae', hemiS: '#5e4e40', hemiI: 2.2, niebla: [50, 140], cielo: 1.15, nube: 0.75 },
  noche: { cenit: '#111a2e', horiz: '#263450', sol: '#8aa2cc', solI: 1.4, hemiC: '#2b3a56', hemiS: '#1c1a18', hemiI: 7, niebla: [24, 90], cielo: 1, nube: 0.5 },   // (bluish: with little light the curve dims the colour, and with the grey of before the night came out dirty)
  lluvia: { cenit: '#7c858b', horiz: '#a3a9aa', sol: '#d9dedf', solI: 0.8, hemiC: '#9aa3a8', hemiS: '#5a5247', hemiI: 2.6, niebla: [40, 120], cielo: 1.1, nube: 0.6 },   // (greyer than in the tests: in the game it came out almost like noon)
};
// (each moment in numbers ready to blend: the colours in linear and multiplied by their intensity). In the game,
// the sun goes at 85 % of the table and the sky light at 65 %: with the same colour, the ground came out lighter than in
// the tests (V69 against 55) and, with so much sky, the shadows were hardly seen at noon
const SOL = 0.85, CIELO = 0.65, lin = c => new THREE.Color(c);
const READY = Object.fromEntries(Object.entries(H).map(([k, h]) => [k, {
  top: lin(h.cenit).multiplyScalar(h.cielo), horizon: lin(h.horiz).multiplyScalar(h.cielo), sun: lin(h.sol).multiplyScalar(h.solI * SOL),
  hemiC: lin(h.hemiC).multiplyScalar(h.hemiI * CIELO), hemiS: lin(h.hemiS).multiplyScalar(h.hemiI * CIELO), near: h.niebla[0], far: h.niebla[1], cloud: h.nube,
}]));
// The light for a given moment: night and dusk from 0 to 1 (as engine.js computes them), wet from 0 to 1 (rain or fog)
const OUT = { top: new THREE.Color(), horizon: new THREE.Color(), sun: new THREE.Color(), hemiC: new THREE.Color(), hemiS: new THREE.Color(), near: 0, far: 0, cloud: 0 };
const WEIGHTS = {};
export function lightAt(night, dusk, wet) {
  const d = dusk * (1 - night), w = WEIGHTS;
  w.dia = (1 - night) * (1 - d); w.tarde = (1 - night) * d; w.noche = night;
  // (with rain or fog, everything goes to the rain's grey, which also darkens at night)
  const k = wet;
  for (const n of ['dia', 'tarde', 'noche']) w[n] *= 1 - k;
  w.lluvia = k * (1 - night); w.noche += k * night;
  for (const key of ['top', 'horizon', 'sun', 'hemiC', 'hemiS']) OUT[key].setRGB(0, 0, 0);
  OUT.near = OUT.far = OUT.cloud = 0;
  for (const n in w) {
    const p = READY[n], x = w[n];
    if (!x) continue;
    for (const key of ['top', 'horizon', 'sun', 'hemiC', 'hemiS']) OUT[key].r += p[key].r * x, OUT[key].g += p[key].g * x, OUT[key].b += p[key].b * x;
    OUT.near += p.near * x; OUT.far += p.far * x; OUT.cloud += p.cloud * x;
  }
  return OUT;
}

// The colour a scene colour (linear) comes out with after the curve, already in sRGB: it is needed for the fog, which
// Three blends after the tone, and so the far ground matches the sky's horizon
const M3 = (m, v) => [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
const A_IN = [0.6274, 0.0691, 0.0164, 0.3293, 0.9195, 0.0880, 0.0433, 0.0113, 0.8956];
const A_OUT = [1.6605, -0.1246, -0.0182, -0.5876, 1.1329, -0.1006, -0.0728, -0.0083, 1.1187];
const AGX_I = [0.856627153315983, 0.137318972929847, 0.11189821299995, 0.0951212405381588, 0.761241990602591, 0.0767994186031903, 0.0482516061458583, 0.101439036467562, 0.811302368396859];
const AGX_O = [1.1271005818144368, -0.1413297634984383, -0.14132976349843826, -0.11060664309660323, 1.157823702216272, -0.11060664309660294, -0.016493938717834573, -0.016493938717834257, 1.2519364065950405];
const sigmoide = x => { const x2 = x * x, x4 = x2 * x2; return 15.5 * x4 * x2 - 40.14 * x4 * x + 31.96 * x4 - 6.868 * x2 * x + 0.4298 * x2 + 0.1191 * x - 0.00232; };
const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const srgb = x => { x = Math.max(0, Math.min(1, x)); return x < 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055; };
export function toneOut(c, exposure, out) {
  let v = M3(AGX_I, M3(A_IN, [c.r * exposure, c.g * exposure, c.b * exposure])).map(x => sigmoide(Math.max(0, Math.min(1, (Math.log2(Math.max(x, 1e-10)) + 12.47393) / (4.026069 + 12.47393)))));
  if (TONE === THREE.CustomToneMapping) {
    const L = Math.pow(Math.max(0, 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]), CURVA.pot), sat = 0.62 + (CURVA.sat - 0.62) * smooth(0.12, 0.48, L);
    v = v.map(x => { const s = Math.max(0, Math.min(1, L + sat * (Math.pow(Math.max(0, x), CURVA.pot) - L))); return s + (s * s * (3 - 2 * s) - s) * CURVA.con; });
    if (GRADING) {   // (the same grade as lkGrade: the fog, mixed after the curve, keeps matching the graded sky)
      for (let i = 0; i < 3; i++) v[i] *= 1 + GA[i];
      const l = 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
      for (let i = 0; i < 3; i++) { const c = Math.max(0, Math.min(1, l + (1 + GA[3]) * (v[i] - l))); v[i] = GB[1] + (c + (c * c * (3 - 2 * c) - c) * GB[0]) * (1 - GB[1]); }
    }
  }
  const o = M3(A_OUT, M3(AGX_O, v).map(x => Math.pow(Math.max(0, x), 2.2))).map(srgb);
  return out.setRGB(o[0], o[1], o[2], THREE.SRGBColorSpace);
}

// A studio picture (portrait.js, preview.js: another renderer, the same shared arrays) is drawn ungraded: render(r, scene,
// camera) puts the grade by, draws and puts it back
const KEEP = new Float32Array(8);
export function renderUngraded(r, scene, camera) {
  if (!GRADING) { r.render(scene, camera); return; }
  KEEP.set(GA, 0); KEEP.set(GB, 4); GA.fill(0); GB.fill(0);
  try { r.render(scene, camera); } finally { GA.set(KEEP.subarray(0, 4)); GB.set(KEEP.subarray(4, 8)); }
}
// The grade for this moment (GRADING only; engine.js updateSky, each frame). dusk and night as lightAt; noon, 0-1 how near
// midday; rain 0-2, fog, snow, cloud (overcast) 0-1; inside: indoors or in a cave (nothing graded, the warm lamps rule).
// Each look is a target mixed by weight, then eased (weather turns at once in time.js: here it takes a few seconds)
const GT = new Float32Array(8), TINT = new Float32Array(3);
// (strength: how much of it, 0..1, the player's choice: settings.js GFX.grade)
export function gradeAt(night, dusk, noon, rain, fog, snow, cloud, inside, dt, strength = 1) {
  const out = inside ? 0 : strength, day = 1 - night, wet = Math.min(1, rain), gold = dusk * day * (1 - wet) * (1 - fog);
  const blue = 4 * night * day * (1 - wet) * (1 - fog), mid = noon * day * (1 - dusk) * (1 - wet) * (1 - fog) * (1 - cloud * 0.7);
  const grey = Math.max(wet, cloud * 0.6) * day, cold = snow * (0.5 + 0.5 * day);
  // tint (r, g, b offsets), then saturation, contrast and lift
  TINT[0] = (0.05 * gold - 0.045 * blue - 0.02 * cold - 0.01 * grey) * out;
  TINT[1] = (0.012 * gold - 0.01 * blue + 0.004 * cold) * out;
  TINT[2] = (-0.07 * gold + 0.075 * blue + 0.045 * cold + 0.02 * grey) * out;
  const l = 1 + 0.2126 * TINT[0] + 0.7152 * TINT[1] + 0.0722 * TINT[2];
  for (let i = 0; i < 3; i++) GT[i] = (1 + TINT[i]) / l - 1;
  GT[3] = (0.07 * gold - 0.04 * blue - 0.16 * grey - 0.1 * fog - 0.05 * snow) * out;
  GT[4] = (0.07 * mid - 0.1 * wet - 0.14 * fog) * out;
  GT[5] = (0.035 * fog + 0.012 * snow) * (0.4 + 0.6 * day) * out;   // (less at night: the dark stays dark)
  const k = Math.min(1, dt / 2.5);
  for (let i = 0; i < 4; i++) GA[i] += (GT[i] - GA[i]) * k;
  GB[0] += (GT[4] - GB[0]) * k; GB[1] += (GT[5] - GB[1]) * k;
}
