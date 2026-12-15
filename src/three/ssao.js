// Screen-space ambient occlusion (ROADMAP «AO»; the switch ao, settings.js GFX.ao, Ultra only and never on phones): over the
// baked occlusion of ao3d.js, which only the chunks' meshes have, a cheap pass that darkens creases, corners and what stands close
// to something else, people and moving things included. No addon is vendored, so it is made here, on the lines of bloom.js:
//   1. the scene's depth again at half the resolution (one pass, a depth-only material for all; what does not write depth, is
//      transparent, alpha-tested, points, lines or sprites is hidden for it, so halos and leaves' quads leave no mark; the crowns and
//      fronds that sway go in after it with their own depth material, moved as they are drawn: nature3d.js sway)
//   2. 8 samples in a spiral round each pixel (in view space, from that depth), the occlusion faded out far off (the haze is there)
//   3. a small blur, across and down, that keeps to similar depths
//   4. multiplied over the finished canvas, before bloom (engine.js drawAo)
// Everything is made once and reused; the targets follow the canvas's size; dispose() frees it all when it is switched off.
import * as THREE from 'three';

const DOWN = 2, RADIUS = 0.9, BIAS = 0.06, STRENGTH = 1.25, FADE_NEAR = 30, FADE_FAR = 70;
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// (view-space position from the depth: projInv; rs, the radius in uv at 1 m; a golden-angle spiral turned per pixel by a noise)
const AO = `uniform sampler2D tDepth; uniform mat4 projInv; uniform vec2 rs; uniform float radius, bias, strength, fadeNear, fadeFar; varying vec2 vUv;
vec3 at(vec2 uv) { float d = texture2D(tDepth, uv).x; vec4 v = projInv * vec4(uv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
void main() {
  float d = texture2D(tDepth, vUv).x;
  if (d >= 1.0) { gl_FragColor = vec4(1.0); return; }
  vec3 p = at(vUv);
  float fade = 1.0 - smoothstep(fadeNear, fadeFar, -p.z);
  if (fade <= 0.0) { gl_FragColor = vec4(1.0); return; }
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  vec2 r = rs * radius / -p.z;
  float a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float occ = 0.0, r2 = radius * radius;
  for (int i = 0; i < 8; i++) {
    float t = (float(i) + 0.5) / 8.0, ang = a + float(i) * 2.3999632;
    vec3 q = at(vUv + vec2(cos(ang), sin(ang)) * r * t) - p;
    float l2 = dot(q, q);
    occ += max(0.0, dot(n, q) * inversesqrt(l2 + 1e-6) - bias) * max(0.0, 1.0 - l2 / r2);
  }
  gl_FragColor = vec4(vec3(clamp(1.0 - occ / 8.0 * strength * fade, 0.0, 1.0)), 1.0);
}`;
// (5 taps along dir, weighted by how near their depth is to the middle's: the blur does not run over edges)
const BLUR = `uniform sampler2D src, tDepth; uniform vec2 dir; uniform float near, far; varying vec2 vUv;
float lin(vec2 uv) { float d = texture2D(tDepth, uv).x; return near * far / (far - d * (far - near)); }
void main() {
  float z = lin(vUv), s = texture2D(src, vUv).r * 0.4, w = 0.4;
  for (int i = -2; i <= 2; i++) {
    if (i == 0) continue;
    vec2 uv = vUv + dir * float(i);
    float k = (i == 1 || i == -1 ? 0.24 : 0.06) * max(0.0, 1.0 - abs(lin(uv) - z) / (0.05 * z + 0.1));
    s += texture2D(src, uv).r * k; w += k;
  }
  gl_FragColor = vec4(vec3(s / w), 1.0);
}`;
const MUL = 'uniform sampler2D src; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(src, vUv).rgb, 1.0); }';

const SIZE = new THREE.Vector2();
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
    this.ao = mat(AO, { tDepth: { value: dt }, projInv: { value: new THREE.Matrix4() }, rs: { value: new THREE.Vector2() }, radius: { value: RADIUS }, bias: { value: BIAS },
      strength: { value: STRENGTH }, fadeNear: { value: FADE_NEAR }, fadeFar: { value: FADE_FAR } }, { extensions: { derivatives: true } });
    this.blur = mat(BLUR, { src: { value: null }, tDepth: { value: dt }, dir: { value: new THREE.Vector2() }, near: { value: 0.3 }, far: { value: 420 } });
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
  // Over what has just been drawn on the canvas, the occlusion of scene seen by camera
  draw(scene, camera) {
    if (document.hidden) return;
    const r = this.r;
    if (r.getRenderTarget() !== null) return;   // (only over the canvas)
    this.fit();
    if (this.w < 16 || this.h < 16) return;
    const auto = r.autoClear, sm = r.shadowMap.needsUpdate, bg = scene.background, over = scene.overrideMaterial, H = this.hidden;
    try {
      // 1. the depth (no shadow map, no background: only what hides what is behind)
      H.length = 0; this.sway.children.length = 0;
      scene.traverseVisible(this.hide);
      r.shadowMap.needsUpdate = false; scene.background = null; scene.overrideMaterial = this.only;
      r.autoClear = true;
      r.setRenderTarget(this.depth);
      r.render(scene, camera);
      scene.overrideMaterial = over; scene.background = bg;
      this.drawSway(r, camera);
      this.endSway();
      for (let i = 0; i < H.length; i++) H[i].visible = true;
      H.length = 0;
      r.autoClear = false;
      // 2. the occlusion
      const P = camera.projectionMatrix.elements, A = this.ao.uniforms;
      A.projInv.value.copy(camera.projectionMatrixInverse);
      A.rs.value.set(P[0] * 0.5, P[5] * 0.5);
      this.pass(this.ao, this.a);
      // 3. the blur, across and down
      const B = this.blur.uniforms;
      B.near.value = camera.near; B.far.value = camera.far;
      B.src.value = this.a.texture; B.dir.value.set(1 / this.a.width, 0); this.pass(this.blur, this.b);
      B.src.value = this.b.texture; B.dir.value.set(0, 1 / this.a.height); this.pass(this.blur, this.a);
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
