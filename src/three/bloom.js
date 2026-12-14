// Bloom (?bloom=0: none; settings.js GFX.bloom, 0 off): a soft glow round what is much brighter than the rest of the
// picture (lamps, lit windows, fire, the sun on the water). Cheap on purpose, for integrated graphics: the finished frame
// (already through the tone curve of look.js, so the curve is applied once and only once) is copied off the canvas, its
// bright parts kept at a quarter of the resolution, blurred across and down there, and added back over the canvas.
// Everything is made once and reused; the targets follow the canvas's size. Nothing is drawn while the page is hidden.
import * as THREE from 'three';

// The quarter (DOWN); where the bright part starts by day and at night (max of r, g, b after the curve) and how wide the
// knee is; how far the blur reaches (texels of the quarter) at each strength's end
const DOWN = 4, THR_DAY = 0.9, THR_NIGHT = 0.74, KNEE = 0.16, SPREAD = { soft: 1, normal: 1.6 };
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
// (four bilinear taps one texel out: each is the mean of 2×2, so together the 4×4 block the quarter's texel covers)
const BRIGHT = `uniform sampler2D src; uniform vec2 texel; uniform float thr, knee; varying vec2 vUv;
vec3 pick(vec2 o) { vec3 c = texture2D(src, vUv + o * texel).rgb; return c * smoothstep(thr, thr + knee, max(c.r, max(c.g, c.b))); }
void main() { gl_FragColor = vec4(0.25 * (pick(vec2(-1.0, -1.0)) + pick(vec2(1.0, -1.0)) + pick(vec2(-1.0, 1.0)) + pick(vec2(1.0, 1.0))), 1.0); }`;
// (a 9-tap Gaussian in five fetches, with the linear filter between pairs)
const BLUR = `uniform sampler2D src; uniform vec2 dir; varying vec2 vUv;
void main() {
  vec3 c = texture2D(src, vUv).rgb * 0.2270270270;
  vec2 a = dir * 1.3846153846, b = dir * 3.2307692308;
  c += (texture2D(src, vUv + a).rgb + texture2D(src, vUv - a).rgb) * 0.3162162162;
  c += (texture2D(src, vUv + b).rgb + texture2D(src, vUv - b).rgb) * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;
const ADD = 'uniform sampler2D src; uniform float k; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(src, vUv).rgb * k, 1.0); }';

const SIZE = new THREE.Vector2(), ORIGIN = new THREE.Vector2();
const mat = (frag, uniforms, extra) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, toneMapped: false, fog: false, ...extra });
const target = () => new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false, stencilBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });

export class Bloom {
  constructor(renderer) {
    this.r = renderer;
    this.w = 0; this.h = 0;
    this.frame = null;   // (the canvas's copy: a FramebufferTexture is fixed in size, so it is remade when the canvas changes)
    this.a = target(); this.b = target();
    this.bright = mat(BRIGHT, { src: { value: null }, texel: { value: new THREE.Vector2() }, thr: { value: THR_DAY }, knee: { value: KNEE } });
    this.blur = mat(BLUR, { src: { value: null }, dir: { value: new THREE.Vector2() } });
    this.add = mat(ADD, { src: { value: this.a.texture }, k: { value: 0 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bright);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  // The targets at the canvas's size (in real pixels); called every frame, it only remakes them when it has changed
  fit() {
    this.r.getDrawingBufferSize(SIZE);
    const w = SIZE.x | 0, h = SIZE.y | 0;
    if (w === this.w && h === this.h && this.frame) return;
    this.w = w; this.h = h;
    this.frame?.dispose();
    this.frame = new THREE.FramebufferTexture(w, h);
    this.frame.minFilter = this.frame.magFilter = THREE.LinearFilter;
    const qw = Math.max(1, Math.ceil(w / DOWN)), qh = Math.max(1, Math.ceil(h / DOWN));
    this.a.setSize(qw, qh); this.b.setSize(qw, qh);
    this.bright.uniforms.src.value = this.frame;
    this.bright.uniforms.texel.value.set(1 / w, 1 / h);
  }
  pass(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.camera); }
  // Over what has just been drawn on the canvas: k how strong (0: nothing), night 0..1 (the threshold drops at night, when
  // the lamps are what stands out), spread 'soft' or 'normal'
  draw(k, night, spread) {
    if (!(k > 0) || document.hidden) return;
    const r = this.r;
    if (r.getRenderTarget() !== null) return;   // (only over the canvas)
    this.fit();
    if (this.w < 8 || this.h < 8) return;
    const auto = r.autoClear, s = SPREAD[spread] || 1, U = this.blur.uniforms;
    r.copyFramebufferToTexture(ORIGIN, this.frame);   // (three r160: position, texture)
    r.autoClear = false;
    try {
      this.bright.uniforms.thr.value = THR_DAY + (THR_NIGHT - THR_DAY) * Math.max(0, Math.min(1, night || 0));
      this.pass(this.bright, this.a);
      U.src.value = this.a.texture; U.dir.value.set(s / this.a.width, 0); this.pass(this.blur, this.b);
      U.src.value = this.b.texture; U.dir.value.set(0, s / this.a.height); this.pass(this.blur, this.a);
      this.add.uniforms.k.value = k;
      this.pass(this.add, null);
    } finally { r.setRenderTarget(null); r.autoClear = auto; }
  }
  dispose() {
    this.frame?.dispose(); this.frame = null; this.w = this.h = 0;
    this.a.dispose(); this.b.dispose();
    for (const m of [this.bright, this.blur, this.add]) m.dispose();
    this.quad.geometry.dispose();
  }
}
