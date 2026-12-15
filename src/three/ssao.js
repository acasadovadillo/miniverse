// Screen-space ambient occlusion (ROADMAP «AO»; the switch ao, settings.js GFX.ao, Ultra only and never on phones): over the
// baked occlusion of ao3d.js, which only the chunks' meshes have, a cheap pass that darkens creases, corners and what stands close
// to something else, people and moving things included. No addon is vendored, so it is made here, on the lines of bloom.js:
//   1. the scene's depth again at half the resolution (one pass, a depth-only material for all; what does not write depth, is
//      transparent, alpha-tested, points, lines or sprites is hidden for it, so halos and leaves' quads leave no mark; the crowns and
//      fronds that sway go in after it with their own depth material, moved as they are drawn: nature3d.js sway)
//      only to FADE_FAR m, where the occlusion has faded out: what is beyond is not drawn at all
//   2. 8 samples in a spiral round each pixel (in view space, from that depth), RADIUS m round it at most: what a chair, a
//      car's belly, a foot or a corner keeps from the sky's light, at a person's scale; faded out with the distance and in the haze, less
//      where the sun itself falls (its shadow map, read once), and none where the depth is cut short (an outline in front of
//      something far, whose slope means nothing): no dark rims round people or hills. Nothing on the sky
//   3. a small blur, across and down, that keeps to similar depths: each texel carries its own depth with its occlusion, so a tap is
//      one read
//   4. multiplied over the finished canvas, before bloom (engine.js drawAo)
// Reads of a texture per half-resolution pixel: 1 + 8 (and 1 of the sun's) in step 2, 5 + 5 in step 3 and 4 in step 4 (its four
// canvas pixels, one each), 24 where there were 34; 1 + 1 + 1 + 4 where there is sky or it is far. There is no depth of field.
// Everything is made once and reused; the targets follow the canvas's size; dispose() frees it all when it is switched off.
import * as THREE from 'three';

// RADIUS m: how far something can shade (over a chair's or a car's clearance; what is higher, the baked occlusion and the shadows have); BIAS m, and BIAS_Z m per m of
// distance: how high over its surface something must be to count (the depth's steps and the ground's facets are under it); STRENGTH;
// FLOOR: the darkest it gets; FADE m: faded out between them; MAX_R: the widest the spiral gets on screen, of its height (close up
// it would reach over half the picture, all noise and slow reads); SUN: how much of it the full sun takes away
const DOWN = 2, RADIUS = 0.7, BIAS = 0.01, BIAS_Z = 0.0015, STRENGTH = 1.7, FLOOR = 0.4, FADE_NEAR = 25, FADE_FAR = 60, MAX_R = 0.16, SUN = 0.55;
const N = 8;
const G = v => v.toFixed(6);
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// (view-space position from the depth: projInv; rs, the radius in uv at 1 m; a golden-angle spiral turned per pixel by a noise.
// fog: the haze's near and far; sunV: from here to the sun's shadow map; sunDir: to the sun, in view space; sunK: how strong it is.
// Out: the occlusion in r, the distance over FADE_FAR in g (its 255ths) and b (what is left), for the blur)
const AO = `uniform highp sampler2D tDepth; uniform sampler2D tSun; uniform mat4 projInv; uniform mat4 sunV; uniform vec3 sunDir; uniform vec2 rs; uniform vec2 fog; uniform float sunK; varying vec2 vUv;
#include <packing>
vec3 posAt(vec2 uv, float d) { vec4 v = projInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
vec4 pack(float ao, float z) { float k = clamp(z * ${G(1 / FADE_FAR)}, 0.0, 1.0) * 255.0, h = min(floor(k), 254.0); return vec4(ao, h / 255.0, k - h, 1.0); }
void main() {
  float d = texture2D(tDepth, vUv).x;
  vec3 p = posAt(vUv, d);
  // (before any way out: the differences between neighbouring pixels need all of them)
  vec3 n = cross(dFdx(p), dFdy(p));
  float z = -p.z, nl = length(n);
  float fade = d >= 1.0 ? 0.0 : (1.0 - smoothstep(${G(FADE_NEAR)}, ${G(FADE_FAR)}, z)) * (1.0 - smoothstep(fog.x, fog.y, z));
  if (fade <= 0.003 || nl <= 0.0) { gl_FragColor = pack(1.0, z); return; }
  n /= nl;
  // (seen this edge-on it is no surface but a jump between two)
  fade *= smoothstep(0.012, 0.05, dot(n, -p) / length(p));
  if (fade <= 0.003) { gl_FragColor = pack(1.0, z); return; }
  vec2 r = rs * ${G(RADIUS)} / z;
  float k = min(1.0, ${G(MAX_R)} / r.y), R2 = ${G(RADIUS)} * k, b = ${G(BIAS)} + ${G(BIAS_Z)} * z;
  r *= k; R2 *= R2;
  float a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float occ = 0.0;
  for (int i = 0; i < ${N}; i++) {
    float t = (float(i) + 0.5) / ${G(N)}, g = a + float(i) * 2.3999632;
    vec2 uv = vUv + vec2(cos(g), sin(g)) * r * t;
    vec3 q = posAt(uv, texture2D(tDepth, uv).x) - p;
    float l2 = dot(q, q);
    occ += max(0.0, dot(n, q) - b) * inversesqrt(l2 + 1e-5) * max(0.0, 1.0 - l2 / R2);
  }
  occ *= ${G(STRENGTH / N)} * fade;
  // (in the sun itself, the sky's light is the small part: less of it; beyond the sun's map, by which way it faces alone)
  if (occ > 0.02 && sunK > 0.0) {
    float lit = sunK * smoothstep(0.0, 0.35, dot(n, sunDir));
    if (lit > 0.0) {
      vec3 s = (sunV * vec4(p + n * 0.04, 1.0)).xyz;
      if (s.x > 0.0 && s.x < 1.0 && s.y > 0.0 && s.y < 1.0 && s.z < 1.0) lit *= step(s.z - 0.0012, unpackRGBAToDepth(texture2D(tSun, s.xy)));
      occ *= 1.0 - ${G(SUN)} * lit;
    }
  }
  gl_FragColor = pack(max(${G(FLOOR)}, 1.0 - occ), z);
}`;
// (5 taps along dir, weighted by how near their depth is to the middle's: the blur does not run over edges)
const BLUR = `uniform sampler2D src; uniform vec2 dir;
float dist(vec4 c) { return (c.g * 255.0 + c.b) * ${G(FADE_FAR / 255)}; }
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy), step1 = ivec2(dir), most = textureSize(src, 0) - 1;
  vec4 c = texelFetch(src, at, 0);
  float z = dist(c);
  if (z >= ${G(FADE_FAR * 0.998)}) { gl_FragColor = c; return; }
  float s = c.r * 0.34, w = 0.34, tol = 1.0 / (0.03 * z + 0.06);
  for (int i = -2; i <= 2; i++) {
    if (i == 0) continue;
    vec4 o = texelFetch(src, clamp(at + step1 * i, ivec2(0), most), 0);
    float k = (i == 1 || i == -1 ? 0.22 : 0.11) * max(0.0, 1.0 - abs(dist(o) - z) * tol);
    s += o.r * k; w += k;
  }
  gl_FragColor = vec4(s / w, c.gb, 1.0);
}`;
const MUL = 'uniform sampler2D src; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(src, vUv).rrr, 1.0); }';

const SIZE = new THREE.Vector2();
const lum = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const mat = (frag, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, fog: false, ...extra });
const target = () => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
// (what the depth pass leaves out: anything that would not hide what is behind it; cut-outs by alpha to coverage (hair, the
// impostors' cards, turned to the camera in their own shader) and what moves its vertices in its own shader, marked noSsao
// (the grass's sway and its far blades sunk: nature3d.js wind), which the plain depth material would draw where they are not)
const skipMat = m => m.transparent || m.depthWrite === false || m.colorWrite === false || m.alphaTest > 0 || m.alphaToCoverage || !m.visible || m.userData.noSsao === true;
const skips = o => {
  if (o.isPoints || o.isLine || o.isSprite) return true;
  const m = o.material;
  if (!m) return false;
  if (Array.isArray(m)) { for (let i = 0; i < m.length; i++) if (skipMat(m[i])) return true; return false; }
  return skipMat(m);
};

export class SSAO {
  constructor(renderer) {
    this.r = renderer;
    this.w = 0; this.h = 0;
    this.depth = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: true, stencilBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false });
    this.depth.depthTexture = new THREE.DepthTexture(1, 1);
    this.depth.depthTexture.type = THREE.UnsignedIntType;
    this.a = target(); this.b = target();
    this.only = new THREE.MeshBasicMaterial({ colorWrite: false });   // (depth only: the scene's override in step 1)
    const dt = this.depth.depthTexture;
    this.ao = mat(AO, { tDepth: { value: dt }, tSun: { value: null }, projInv: { value: new THREE.Matrix4() }, sunV: { value: new THREE.Matrix4() }, sunDir: { value: new THREE.Vector3(0, 1, 0) },
      rs: { value: new THREE.Vector2() }, fog: { value: new THREE.Vector2(1e4, 2e4) }, sunK: { value: 0 } });
    this.blur = mat(BLUR, { src: { value: null }, dir: { value: new THREE.Vector2() } });
    // (the game's camera cut short at FADE_FAR, for step 1)
    this.eye = new THREE.PerspectiveCamera();
    this.eye.matrixAutoUpdate = this.eye.matrixWorldAutoUpdate = false;
    // (dst × src: the canvas times the occlusion, its alpha kept)
    this.mul = mat(MUL, { src: { value: this.a.texture } }, { transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.ao);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.hidden = [];   // (what step 1 hid this frame: reused, never remade)
    // (those that sway: hidden for the common depth material and drawn apart, as the children of a scene of their own, never taken
    // out of theirs; mats: their materials meanwhile)
    this.sway = new THREE.Scene();
    this.sway.matrixWorldAutoUpdate = false;
    this.mats = [];
    this.hide = o => {
      if (skips(o)) { o.visible = false; this.hidden.push(o); }
      else if (o.material?.ssaoDepth && !o.children.length) { o.visible = false; this.hidden.push(o); this.sway.children.push(o); }
    };
  }
  // The targets at half the canvas's size (in real pixels); called every frame, it only remakes them when it has changed
  fit() {
    this.r.getDrawingBufferSize(SIZE);
    const w = SIZE.x | 0, h = SIZE.y | 0;
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    const hw = Math.max(1, Math.ceil(w / DOWN)), hh = Math.max(1, Math.ceil(h / DOWN));
    this.depth.setSize(hw, hh); this.a.setSize(hw, hh); this.b.setSize(hw, hh);
  }
  // Over the depth just drawn, what sways (visible again for it), each with the depth material of its own
  drawSway(r, camera) {
    const L = this.sway.children, M = this.mats;
    if (!L.length) return;
    M.length = 0;
    for (let i = 0; i < L.length; i++) { const o = L[i]; M.push(o.material); o.material = o.material.ssaoDepth(); o.visible = true; }
    r.autoClear = false;
    r.render(this.sway, camera);
  }
  // …and all as it was (also after a fault)
  endSway() {
    const L = this.sway.children, M = this.mats;
    for (let i = 0; i < M.length; i++) L[i].material = M[i];
    L.length = M.length = 0;
  }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.camera); }
  // The camera of step 1: cam as it is, but seeing no farther than the occlusion goes
  near(cam) {
    const e = this.eye, n = cam.near, f = Math.min(cam.far, FADE_FAR + 2), P = e.projectionMatrix.copy(cam.projectionMatrix).elements;
    P[10] = -(f + n) / (f - n); P[14] = -2 * f * n / (f - n);
    e.projectionMatrixInverse.copy(e.projectionMatrix).invert();
    e.near = n; e.far = f; e.layers.mask = cam.layers.mask;
    e.matrixWorld.copy(cam.matrixWorld); e.matrixWorldInverse.copy(cam.matrixWorldInverse);
    e.position.setFromMatrixPosition(e.matrixWorld);
    return e;
  }
  // The sun for step 2 (a DirectionalLight with its shadow map, or none): where it is, how strong beside the sky's light (hemi)
  // and the way into its map
  sunTo(sun, hemi, camera) {
    const A = this.ao.uniforms, map = sun?.shadow?.map?.texture || null;
    const s = map && sun.castShadow ? sun.intensity * lum(sun.color) : 0, k = s / (s + (hemi ? hemi.intensity * lum(hemi.color) : 0) + 1e-3);
    A.sunK.value = k > 0.05 ? k : 0;
    A.tSun.value = A.sunK.value ? map : null;
    if (!A.sunK.value) return;
    A.sunDir.value.copy(sun.position).sub(sun.target.position).normalize().transformDirection(camera.matrixWorldInverse);
    A.sunV.value.multiplyMatrices(sun.shadow.matrix, camera.matrixWorld);
  }
  // Over what has just been drawn on the canvas, the occlusion of scene seen by camera (sun, hemi: its lights)
  draw(scene, camera, sun = null, hemi = null) {
    if (document.hidden) return;
    const r = this.r;
    if (r.getRenderTarget() !== null) return;   // (only over the canvas)
    this.fit();
    if (this.w < 16 || this.h < 16) return;
    const auto = r.autoClear, sm = r.shadowMap.needsUpdate, bg = scene.background, over = scene.overrideMaterial, H = this.hidden, eye = this.near(camera), fog = scene.fog;
    try {
      // 1. the depth (no shadow map, no background: only what hides what is behind)
      H.length = 0; this.sway.children.length = 0;
      scene.traverseVisible(this.hide);
      r.shadowMap.needsUpdate = false; scene.background = null; scene.overrideMaterial = this.only;
      r.autoClear = true;
      r.setRenderTarget(this.depth);
      r.render(scene, eye);
      scene.overrideMaterial = over; scene.background = bg;
      this.drawSway(r, eye);
      this.endSway();
      for (let i = 0; i < H.length; i++) H[i].visible = true;
      H.length = 0;
      r.autoClear = false;
      // 2. the occlusion
      const P = eye.projectionMatrix.elements, A = this.ao.uniforms;
      A.projInv.value.copy(eye.projectionMatrixInverse);
      A.rs.value.set(P[0] * 0.5, P[5] * 0.5);
      if (fog?.isFog) A.fog.value.set(fog.near, Math.max(fog.near + 0.1, fog.far)); else A.fog.value.set(1e4, 2e4);
      this.sunTo(sun, hemi, camera);
      this.pass(this.ao, this.a);
      // 3. the blur, across and down
      const B = this.blur.uniforms;
      B.src.value = this.a.texture; B.dir.value.set(1, 0); this.pass(this.blur, this.b);
      B.src.value = this.b.texture; B.dir.value.set(0, 1); this.pass(this.blur, this.a);
      // 4. over the canvas
      this.pass(this.mul, null);
    } finally {
      scene.overrideMaterial = over; scene.background = bg;
      this.endSway();
      for (let i = 0; i < H.length; i++) H[i].visible = true;
      H.length = 0;
      r.shadowMap.needsUpdate = sm; r.setRenderTarget(null); r.autoClear = auto;
    }
  }
  dispose() {
    this.w = this.h = 0;
    this.depth.depthTexture.dispose(); this.depth.dispose(); this.a.dispose(); this.b.dispose();
    for (const m of [this.only, this.ao, this.blur, this.mul]) m.dispose();
    this.quad.geometry.dispose();
  }
}
