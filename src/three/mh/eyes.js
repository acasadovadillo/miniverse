// Batch 4 of the people plan (docs/planes/PLAN-personajes-realistas.md): eyes, mouth and gaze. ?eyes=0: all as before.
//   the eye (every route: creator, portraits, game): the white less white and darker under the upper lid and into the
//     corners, pink at the inner corner, a dark ring round the iris, the pupil wider in the dark. Vertex attribute eyeD:
//     each vertex's offset from its eye's centre and the side (w: +1 left, -1 right; 0, or missing, is "no effect")
//   the eye in the game, where the cornea is not drawn: the iris with the normal of a cornea over it (MakeHuman's own
//     cornea shell, which the eye photo cuts out, gives it), shinier, and a sharp wet glint from above the camera, wide
//     enough never to be under a pixel; the shell's triangles left out; four morphs that turn each eye 20° (gaze)
//   the lid's edge: a narrow wet ring on the skin round the eye (the kohl's face coordinates, skin.js)
//   the mouth: the teeth darker towards the back and inside, warmer, and a dark wall behind them (no more seeing through an
//     open mouth); in the game the teeth are drawn only while the mouth is open (MhBody, ingame.js), if at rest it is shut
//   the gaze: where a near person looks (actors.js gives the target), small saccades, and a blink that shuts fast and opens
//     slowly, now and then twice
import * as THREE from 'three';
import { apagada } from '../../opciones.js';

export const EYES = !apagada('eyes');

// The iris photo (assets/mh/iris.png): each eye's iris centre in uv (left eye below the diagonal) and its radius; the
// transparent disc in its corner is MakeHuman's cornea shell, always cut out by the eye's alpha test
const IRIS_R = 0.113, IRIS_C = u => (u < 0.5 ? 0.293 : 0.707);
const isShell = (u, v) => u > 0.85 && v < 0.15;
const GAZE_MAX = 0.349;   // rad: what each gaze morph turns (20°)

// ---- The eye's geometry ----
// eyeD on a geometry with both eyes' vertices (person.js eyeBalls, before each eye is cut out of it): c1, c2 the left
// (x ≥ 0) and right eye's centres, in the geometry's own space
export function eyeOffsets(g, c1, c2) {
  const p = g.attributes.position, a = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) {
    const s = p.getX(i) >= 0 ? 1 : -1, c = s > 0 ? c1 : c2;
    a[i * 4] = p.getX(i) - c.x; a[i * 4 + 1] = p.getY(i) - c.y; a[i * 4 + 2] = p.getZ(i) - c.z; a[i * 4 + 3] = s;
  }
  g.setAttribute('eyeD', new THREE.BufferAttribute(a, 4));
}

// The game's eye geometry (ingame.js, in the body's space): the iris's normals from the cornea over it, the shell's
// triangles out, and the gaze morphs (left, right, up, down: each eye turned GAZE_MAX round its centre). Returns the
// eyes' middle (for the gaze), or null without eyeD
export function gameEyes(g) {
  const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv, D = g.attributes.eyeD;
  if (!D || !uv || !nr) return null;
  const n = p.count, shell = new Uint8Array(n), dir = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    shell[i] = isShell(uv.getX(i), uv.getY(i)) ? 1 : 0;
    const x = D.getX(i), y = D.getY(i), z = D.getZ(i), l = Math.hypot(x, y, z) || 1;
    dir[i * 3] = x / l; dir[i * 3 + 1] = y / l; dir[i * 3 + 2] = z / l;
  }
  // (each iris vertex: the normal of the cornea over it, a sphere of two thirds of the eye's front as MakeHuman's shell
  // reaches, round the iris's axis; softly to the white's own at the iris's edge. The shell's own normals, nearest vertex
  // by vertex, came out faceted: the sun's shine broke into specks)
  const rrOf = i => { const u = uv.getX(i), v = uv.getY(i); return Math.hypot(u - IRIS_C(u), v - IRIS_C(u)) / IRIS_R; };
  for (const side of [1, -1]) {
    const ax = new THREE.Vector3();
    for (let i = 0; i < n; i++) if (D.getW(i) === side && !shell[i] && rrOf(i) < 0.5) ax.x += dir[i * 3], ax.y += dir[i * 3 + 1], ax.z += dir[i * 3 + 2];
    if (ax.lengthSq() < 1e-9) continue;
    ax.normalize();
    let apex = 0;
    for (let i = 0; i < n; i++) if (D.getW(i) === side && shell[i]) apex = Math.max(apex, D.getX(i) * ax.x + D.getY(i) * ax.y + D.getZ(i) * ax.z);
    const back = apex / 3;   // (the cornea's centre in front of the eye's: its radius two thirds of the apex's distance)
    for (let i = 0; i < n; i++) {
      if (D.getW(i) !== side || shell[i]) continue;
      const w = 1 - smooth(0.85, 1.2, rrOf(i));
      if (w <= 0) continue;
      let cx = D.getX(i) - ax.x * back, cy = D.getY(i) - ax.y * back, cz = D.getZ(i) - ax.z * back;
      const lc = Math.hypot(cx, cy, cz) || 1; cx /= lc; cy /= lc; cz /= lc;
      const x = nr.getX(i) + (cx - nr.getX(i)) * w, y = nr.getY(i) + (cy - nr.getY(i)) * w, z = nr.getZ(i) + (cz - nr.getZ(i)) * w, l = Math.hypot(x, y, z) || 1;
      nr.setXYZ(i, x / l, y / l, z / l);
    }
  }
  nr.needsUpdate = true;
  // (the shell's triangles never show: the photo is clear there)
  const ix = g.index.array, keep = [];
  for (let t = 0; t < ix.length; t += 3) if (!(shell[ix[t]] && shell[ix[t + 1]] && shell[ix[t + 2]])) keep.push(ix[t], ix[t + 1], ix[t + 2]);
  if (keep.length < ix.length) g.setIndex(new THREE.BufferAttribute(new Uint16Array(keep), 1));
  // (the gaze: relative offsets of each vertex turned round its eye's centre)
  // (the normals turned too, so the cornea's glint keeps its place on an eye that looks at you)
  const c = Math.cos(GAZE_MAX), s = Math.sin(GAZE_MAX), arr = () => [0, 1, 2, 3].map(() => new Float32Array(n * 3)), M = arr(), MN = arr();
  const turn = (T, o, x, y, z) => {
    T[0][o] = x * c + z * s - x; T[0][o + 2] = -x * s + z * c - z;
    T[1][o] = x * c - z * s - x; T[1][o + 2] = x * s + z * c - z;
    T[2][o + 1] = y * c + z * s - y; T[2][o + 2] = -y * s + z * c - z;
    T[3][o + 1] = y * c - z * s - y; T[3][o + 2] = y * s + z * c - z;
  };
  const mid = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const x = D.getX(i), y = D.getY(i), z = D.getZ(i);
    turn(M, i * 3, x, y, z); turn(MN, i * 3, nr.getX(i), nr.getY(i), nr.getZ(i));
    mid.x += p.getX(i) - x; mid.y += p.getY(i) - y; mid.z += p.getZ(i) - z;
  }
  mid.divideScalar(n);
  g.morphAttributes.position = M.map(a => new THREE.BufferAttribute(a, 3));
  g.morphAttributes.normal = MN.map(a => new THREE.BufferAttribute(a, 3));
  g.morphTargetsRelative = true;
  return mid;
}
// The game's eye material: no alpha test (the shell is gone: no discard, so the depth test can go first), and the
// glint and the wet roughness (EYE_GAME)
export function gameEyeMaterial(m) {
  if (m.userData.eyeGame) return;
  m.userData.eyeGame = true;
  m.alphaTest = 0;
  m.defines = { ...(m.defines || {}), EYE_GAME: '' };
  m.needsUpdate = true;
}

// ---- The eye's shader (person.js eyeMaterial, after its own patch: its map code is given here) ----
export function patchEyeVertex(sh) {
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 eyeD; varying vec4 vEyeR; varying vec3 vEyeC;')
    .replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\nvEyeR = eyeD; vEyeC = transformed - position + eyeD.xyz;');
}
// (declarations; the photo's uv with the pupil wider in the dark (the hemisphere light's sky: the day outdoors about 0.75,
// indoors 0.37, the night 0.19); the colour after the iris's tint; the light after it is summed)
export const EYE_PARS = `
varying vec4 vEyeR; varying vec3 vEyeC;
float eyeLid = 0.0, eyeIris = 0.0, eyeRR = 9.0;`;
export const EYE_UV = `
vec2 eUv = vMapUv;
if (vEyeR.w != 0.0) {
  vec2 ic = vec2(vMapUv.x < 0.5 ? 0.293 : 0.707), dq = (vMapUv - ic) / ${IRIS_R};
  eyeRR = length(dq);
  eyeIris = 1.0 - smoothstep(0.93, 1.05, eyeRR);
  float skyL = 0.75;
#if NUM_HEMI_LIGHTS > 0
  skyL = dot(hemisphereLights[0].skyColor, vec3(0.3, 0.59, 0.11));
#endif
  float pr = 0.25 + 0.17 * (1.0 - smoothstep(0.15, 0.6, skyL));
  if (eyeRR < 1.0) eUv = ic + dq * ${IRIS_R} * (eyeRR < pr ? 0.31 / pr : (0.31 + (eyeRR - pr) * 0.69 / (1.0 - pr)) / max(eyeRR, 1e-4));
}`;
export const EYE_COLOUR = `
if (vEyeR.w != 0.0) {
  vec3 cd = normalize(vEyeC);
  // (the iris's band lighter: the photo's is near black, a real one some 15-25 %; the ring at its edge darker)
  diffuseColor.rgb *= (1.0 + 0.7 * smoothstep(0.3, 0.42, eyeRR) * (1.0 - smoothstep(0.8, 0.95, eyeRR))) * (1.0 - 0.22 * smoothstep(0.86, 0.99, eyeRR) * eyeIris);
  float white = 1.0 - eyeIris, inner = smoothstep(0.3, 0.75, -vEyeR.w * cd.x) * white;
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.86, 0.83, 0.78), white);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(1.12, 0.66, 0.64), inner * 0.6);
  eyeLid = clamp(smoothstep(0.2, 0.6, cd.y) * 0.38 + smoothstep(0.55, 0.9, abs(cd.x)) * 0.2, 0.0, 0.45);
  diffuseColor.rgb *= 1.0 - eyeLid;
}`;
export const EYE_ROUGH = `
#ifdef EYE_GAME
if (vEyeR.w != 0.0) roughnessFactor = mix(0.18, 0.06, eyeIris);
#endif`;
// (the glint: a light a little above and right of the camera in view space (not higher: a narrow eye's lid hid it), its width
// from how much the normal turns per pixel, so it is never a single flickering pixel, nor a blot over the pupil from
// afar; the sky's colour, so dim at night; a little less from afar)
export const EYE_LIGHT = `
if (vEyeR.w != 0.0) {
  float open = 1.0 - eyeLid;
  reflectedLight.directSpecular *= open; reflectedLight.indirectSpecular *= open;
#ifdef EYE_GAME
  vec3 Hf = normalize(normalize(vec3(0.14, 0.2, 1.0)) + geometryViewDir);
  float fw = max(length(fwidth(normal)), 1e-3), ex = clamp(1.4 / (fw * fw), 70.0, 700.0);
  vec3 sky = vec3(0.6, 0.7, 0.8);
#if NUM_HEMI_LIGHTS > 0
  sky = hemisphereLights[0].skyColor;
#endif
  float far = smoothstep(3.5, 9.0, length(vViewPosition));
  reflectedLight.directSpecular += sky * (1.15 - 0.6 * far) * pow(max(dot(normal, Hf), 0.0), ex) * open * mix(0.5, 1.0, eyeIris);
#endif
}`;

// ---- The lid's wet edge, on the skin (person.js skinMaterial; vFace, vZone and eyesF as the kohl, skin.js) ----
export const LID_COLOUR = `
float lidWet = 0.0;
{
  vec2 wP = vec2(vFace.x * 0.7, vFace.y), wE = vec2(sign(wP.x) * abs(eyesF.x) * 0.7, eyesF.y);
  float wr = length((wP - wE) / vec2(0.15, 0.062));
  lidWet = exp(-pow((wr - 0.86) / 0.1, 2.0)) * step(0.5, vZone.w);
  diffuseColor.rgb *= mix(vec3(1.0), vec3(0.94, 0.74, 0.72), lidWet * 0.45);
  // (the photo's own shade round the eye, over the light's, read as dark rings: half of it)
  diffuseColor.rgb /= mix(1.0, clamp(dl, 0.45, 1.0), 0.55 * (1.0 - smoothstep(1.3, 3.2, wr)) * step(0.5, vZone.w));
}`;
export const LID_ROUGH = `
roughnessFactor = mix(roughnessFactor, 0.14, lidWet * 0.8);`;

// ---- The mouth ----
// The teeth (person.js): mouthAo per vertex, how dark (0 nothing: the back teeth and their inner sides dark), and behind
// them a wall of dark vertices (mouthAo near 1) a little inside the teeth's arch, between the back teeth, its foot at the
// lower teeth's middle (wider or lower, a child's poked out under the jaw), that follows the jaw (each of its vertices the
// morphs of the nearest tooth vertex, the lower ones less). A new geometry; morphs in the same order
export function mouthBack(g) {
  const p = g.attributes.position, nr = g.attributes.normal, uv = g.attributes.uv, n = p.count;
  if (!n) return g;
  const box = new THREE.Box3().setFromBufferAttribute(p), lo = box.min, hi = box.max, deep = hi.z - lo.z || 1;
  const NX = 6, NY = 5, nd = NX * NY, N = n + nd;
  const pos = new Float32Array(N * 3), nor = new Float32Array(N * 3), uvs = new Float32Array(N * 2), ao = new Float32Array(N);
  pos.set(p.array.subarray(0, n * 3)); nor.set(nr.array.subarray(0, n * 3)); uvs.set(uv.array.subarray(0, n * 2));
  for (let i = 0; i < n; i++) {
    const t = (hi.z - p.getZ(i)) / deep, back = Math.max(0, -nr.getZ(i));
    ao[i] = Math.min(0.88, 0.8 * smooth(0.12, 0.85, t) + 0.35 * back);
  }
  const wx = hi.x - lo.x, hy = hi.y - lo.y;
  const near = new Int32Array(nd), x0 = lo.x + 0.12 * wx, x1 = hi.x - 0.12 * wx, y0 = lo.y + 0.2 * hy, y1 = hi.y - 0.05 * hy, z = lo.z + 0.25 * deep;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const k = j * NX + i, r = n + k, x = x0 + (x1 - x0) * i / (NX - 1), y = y0 + (y1 - y0) * j / (NY - 1);
    pos[r * 3] = x; pos[r * 3 + 1] = y; pos[r * 3 + 2] = z; nor[r * 3 + 2] = 1; ao[r] = 0.94;
    let bd = Infinity;
    for (let q = 0; q < n; q++) { const d = (p.getX(q) - x) ** 2 + (p.getY(q) - y) ** 2 + 0.25 * (p.getZ(q) - z) ** 2; if (d < bd) { bd = d; near[k] = q; } }
    uvs[r * 2] = uv.getX(near[k]); uvs[r * 2 + 1] = uv.getY(near[k]);
  }
  const ix = Array.from(g.index.array);
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) { const a = n + j * NX + i, b = a + 1, c = a + NX, d = c + 1; ix.push(a, b, c, b, d, c); }   // (facing out of the mouth, +z)
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  o.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  o.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  o.setAttribute('mouthAo', new THREE.BufferAttribute(ao, 1));
  o.setIndex(new THREE.BufferAttribute(N > 65535 ? new Uint32Array(ix) : new Uint16Array(ix), 1));
  const mo = g.morphAttributes.position;
  if (mo?.length) {
    o.morphAttributes.position = mo.map(m => {
      const a = new Float32Array(N * 3);
      a.set(m.array.subarray(0, n * 3));
      for (let k = 0; k < nd; k++) { const f = 0.65 + 0.35 * Math.floor(k / NX) / (NY - 1); for (let c = 0; c < 3; c++) a[(n + k) * 3 + c] = f * m.array[near[k] * 3 + c]; }   // (its low rows go down less than the teeth: a child's poked out under the jaw)
      return new THREE.BufferAttribute(a, 3);
    });
    o.morphTargetsRelative = g.morphTargetsRelative;
  }
  o.computeBoundingSphere();
  g.dispose();
  return o;
}
// The teeth's material: warmer, and darkened by mouthAo (diffuse and shine; the wall a deep red-brown, dim but not black:
// a black hole read as a gap in the head); inside the mouth little of the sky reaches them, nor all of the sun
export function teethMaterial(map) {
  const m = new THREE.MeshStandardMaterial({ map, color: '#d8ccb0', roughness: 0.42, envMapIntensity: 0.15 });
  m.userData.env = 0.15;
  m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float mouthAo; varying float vMAo;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMAo = mouthAo;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_pars_fragment>', '#include <map_pars_fragment>\nvarying float vMAo;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.1, 0.08), smoothstep(0.9, 0.93, vMAo));')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ float tA = max(1.0 - vMAo, 0.3 * smoothstep(0.9, 0.93, vMAo)); reflectedLight.directDiffuse *= tA * 0.9; reflectedLight.indirectDiffuse *= tA * 0.7; reflectedLight.directSpecular *= tA * tA; reflectedLight.indirectSpecular *= tA * tA; }`);
  };
  m.customProgramCacheKey = () => 'mh-teeth4';
  return m;
}
// Whether the lips are shut at rest (ingame.js: then the teeth may go while the mouth does not move): rays straight into the
// face over the teeth's front, a grid round the line where the teeth meet; shut if every one meets the skin in front of the
// teeth. body, teeth: the shape's geometries (the same space)
export function mouthShut(body, teeth) {
  const tb = new THREE.Box3().setFromBufferAttribute(teeth.attributes.position), w = (tb.max.x - tb.min.x) / 2, h = tb.max.y - tb.min.y;
  const cx = (tb.max.x + tb.min.x) / 2, cy = (tb.max.y + tb.min.y) / 2, zf = tb.max.z - 0.004;
  const xa = cx - 0.45 * w, xb = cx + 0.45 * w, ya = cy - 0.3 * h, yb = cy + 0.3 * h;
  const p = body.attributes.position.array, ix = body.index.array, tris = [];
  for (let t = 0; t < ix.length; t += 3) {
    const a = ix[t] * 3, b = ix[t + 1] * 3, c = ix[t + 2] * 3;
    if (Math.max(p[a + 2], p[b + 2], p[c + 2]) < zf || Math.max(p[a], p[b], p[c]) < xa || Math.min(p[a], p[b], p[c]) > xb || Math.max(p[a + 1], p[b + 1], p[c + 1]) < ya || Math.min(p[a + 1], p[b + 1], p[c + 1]) > yb) continue;
    tris.push(a, b, c);
  }
  for (let j = 0; j < 5; j++) for (let i = 0; i < 7; i++) {
    const x = xa + (xb - xa) * i / 6, y = ya + (yb - ya) * j / 4;
    let hit = false;
    for (let k = 0; k < tris.length && !hit; k += 3) {
      const a = tris[k], b = tris[k + 1], c = tris[k + 2];
      // (the point inside the triangle seen from the front, and the triangle there in front of the teeth)
      const d = (p[b + 1] - p[c + 1]) * (p[a] - p[c]) + (p[c] - p[b]) * (p[a + 1] - p[c + 1]);
      if (Math.abs(d) < 1e-12) continue;
      const l1 = ((p[b + 1] - p[c + 1]) * (x - p[c]) + (p[c] - p[b]) * (y - p[c + 1])) / d, l2 = ((p[c + 1] - p[a + 1]) * (x - p[c]) + (p[a] - p[c]) * (y - p[c + 1])) / d, l3 = 1 - l1 - l2;
      if (l1 < -1e-4 || l2 < -1e-4 || l3 < -1e-4) continue;
      hit = l1 * p[a + 2] + l2 * p[b + 2] + l3 * p[c + 2] > zf;
    }
    if (!hit) return false;
  }
  return true;
}

// ---- Where a near person looks and how they blink (MhBody.face) ----
const AIM = new THREE.Matrix4(), TV = new THREE.Vector3();
export class Gaze {
  constructor() {
    this.yaw = 0; this.pitch = 0; this.sy = 0; this.sp = 0; this.next = 0.6 + Math.random();   // (a portrait poses it 0.5 s: straight ahead)
    this.blinkAt = 1 + Math.random() * 3; this.bt = -1; this.again = false;
  }
  // dt; head: the head bone (its world matrix of the last frame); joint: the head's joint at rest and mid the eyes' middle,
  // both in the body's space at rest; at: where to look (world) or null. Returns [yaw, pitch] (rad)
  look(dt, head, joint, mid, at) {
    if ((this.next -= dt) < 0) {
      // (saccades: with someone to look at, small hops round their face; with nobody, the eyes wander a little more,
      // mostly sideways, a touch down; a big hop is often a blink too)
      const big = !at && Math.random() < 0.3;
      this.sy = (Math.random() - 0.5) * (at ? 0.07 : big ? 0.45 : 0.16);
      this.sp = (Math.random() - 0.5) * (at ? 0.05 : 0.12) - (at ? 0 : 0.03);
      this.next = 0.4 + Math.random() * 1.6;
      if (big && Math.random() < 0.5 && this.bt < 0) this.blinkAt = Math.min(this.blinkAt, 0.02);
    }
    let wy = this.sy, wp = this.sp;
    if (at && head && mid) {
      // (into the body's space at rest: the bone's world matrix undoes the pose; its rest is a pure translation, joint)
      TV.copy(at).applyMatrix4(AIM.copy(head.matrixWorld).invert()).add(joint).sub(mid);
      const y = Math.atan2(TV.x, TV.z), p = Math.atan2(TV.y, Math.hypot(TV.x, TV.z));
      if (TV.z > 0.05 && Math.abs(y) < 1.2) { wy += y; wp += p; }   // (behind them, or too far round: the eyes do not go)
    }
    wy = Math.max(-GAZE_MAX, Math.min(GAZE_MAX, wy)); wp = Math.max(-GAZE_MAX * 0.7, Math.min(GAZE_MAX * 0.6, wp));
    const k = Math.min(1, dt * 28);   // (a saccade is fast: some 50 ms)
    this.yaw += (wy - this.yaw) * k; this.pitch += (wp - this.pitch) * k;
    return [this.yaw, this.pitch];
  }
  // The blink, 0..1: shut in 70 ms, held a moment, open in 150 ms; every 2-6 s, one in five twice
  blink(dt) {
    if (this.bt < 0) {
      if ((this.blinkAt -= dt) > 0) return 0;
      this.bt = 0;
    }
    this.bt += dt;
    const t = this.bt, v = t < 0.07 ? t / 0.07 : t < 0.1 ? 1 : 1 - (t - 0.1) / 0.15;
    if (t >= 0.25) {
      this.bt = -1;
      if (!this.again && Math.random() < 0.2) { this.again = true; this.blinkAt = 0.12; }
      else { this.again = false; this.blinkAt = 2 + Math.random() * 4; }
      return 0;
    }
    return v * v * (3 - 2 * v);
  }
  // Its influences on an eye mesh (the four gaze morphs: left, right, up, down)
  static set(inf, yaw, pitch) {
    inf[0] = Math.max(0, yaw) / GAZE_MAX; inf[1] = Math.max(0, -yaw) / GAZE_MAX;
    inf[2] = Math.max(0, pitch) / GAZE_MAX; inf[3] = Math.max(0, -pitch) / GAZE_MAX;
  }
}

function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
