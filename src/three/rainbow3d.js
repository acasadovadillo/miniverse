// A rainbow after the rain (ROADMAP Phase 2, switch ?arcoiris=0). Drawing only: nothing is saved or sent.
// When: the weather is per day (time.js), so the rain "ends" in two ways, both the same in every game sharing the world:
//   - live: it was raining here and it stops (an op's /weather or /toggledownfall running out, or changed). The lock's end
//     is a shared absolute time, so every game sees it end together
//   - the morning after a rainy day: the last showers pass at a time of the morning drawn from the world's seed and the day
//     (ihash, as weatherFor), on most such mornings
// And only by day with the sun fairly low (5–40° up, morning or afternoon), outdoors, above ground and out of the water, with
// no rain, snow or fog falling. It fades in over 20 s, lasts 3–8 minutes and fades out over the last two and a half.
// How: one mesh, made the first time it is needed and hidden after: the upper half of a ring round the point opposite the sun
// (42° the primary bow, red outside; a faint secondary at 50–53°, colours reversed), drawn at the far plane like the sky, so
// anything solid covers it and it only tints the sky; faded out at the horizon. Checked twice a second, not each frame
import * as THREE from 'three';
import { ihash } from '../util.js';
import { GRADING, GRADE } from './look.js';

const R = 100, TH0 = 39, TH1 = 54.5, NT = 8, NP = 96;   // (radius, the band's inner and outer angle in degrees, its rings and steps)
const FADE_IN = 20, FADE_OUT = 150;                      // seconds
const ramp = (a, b, x) => Math.max(0, Math.min(1, (x - a) / (b - a)));
const env = (t, dur) => (t < 0 || t > dur ? 0 : Math.min(1, t / FADE_IN) * Math.min(1, (dur - t) / FADE_OUT));
const RAINY = w => w === 'lluvia' || w === 'tormenta' || w === 'granizo' || w === 'aguanieve';

function ringGeometry() {
  const pos = [], idx = [];
  for (let i = 0; i <= NT; i++) {
    const th = THREE.MathUtils.degToRad(TH0 + (TH1 - TH0) * i / NT), s = Math.sin(th), c = Math.cos(th);
    for (let j = 0; j <= NP; j++) { const f = Math.PI * j / NP; pos.push(s * Math.cos(f) * R, s * Math.sin(f) * R, c * R); }
  }
  for (let i = 0; i < NT; i++) for (let j = 0; j < NP; j++) {
    const a = i * (NP + 1) + j, b = a + NP + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export class Rainbow {
  constructor(view) {
    this.view = view;
    this.mesh = null;
    this.k = 0; this.want = 0; this.next = 0;
    this.wasRain = null;    // (null until the first look: joining a dry world is not the rain ending)
    this.endAt = null;      // the game clock (ms) when the rain stopped here, live
    this.lockUntil = null;  // the op weather lock's end (Date.now ms) at the last look
    this.basis = new THREE.Matrix4(); this.ax = new THREE.Vector3(); this.ay = new THREE.Vector3(); this.az = new THREE.Vector3();
  }
  // How strong it should be now (0–1)
  target(game, cave) {
    const T = game.days, v = this.view;
    if (!T || !game.player || !game.world) return 0;
    const info = T.info || {}, rain = !!info.rain, dry = !rain && !info.snow && !info.fog && T.weatherHere !== 'niebla';
    // (an op's lock running out ends at its shared `until`, turned to this clock, so every game starts it together)
    const until = this.lockUntil;
    this.lockUntil = game.weatherLock?.until ?? null;
    if (this.wasRain && !rain && dry) this.endAt = until !== null && Date.now() >= until - 2000 ? until + (T.now - Date.now()) : T.now;
    this.wasRain = rain;
    if (!dry || cave || game.scene !== game.world || (game.indoors && !game.underGlass) || v.under) return 0;
    const s = v.skyU?.sunDir.value;
    if (!s || (v.night ?? 0) > 0.3) return 0;
    const el = THREE.MathUtils.radToDeg(Math.asin(Math.min(1, s.y))), ek = ramp(5, 8, el) * (1 - ramp(36, 40, el));
    if (ek <= 0) return 0;
    const seed = game.world.seed;
    let k = 0;
    if (this.endAt !== null) {
      const t = (T.now - this.endAt) / 1000, dur = 180 + 300 * ihash(T.dayIndex, 7, seed);   // (by the day, not the moment noticed)
      if (t > dur || t < 0) this.endAt = null; else k = env(t, dur);
    }
    // (more weather: yesterday's where the player is, not the village's: moreweather.js)
    const d = T.dayIndex, at = T.here, was = T.more && !T.locked ? T.more.weatherAt(d - 1, 17, at.x, at.y) : T.weatherFor(d - 1);
    if (RAINY(was) && ihash(d, 131, seed) < 0.7) {
      const h0 = 7 + 1.7 * ihash(d, 132, seed), dur = 180 + 300 * ihash(d, 133, seed);
      k = Math.max(k, env((T.localHour - h0) * 3600, dur));
    }
    return k * ek * (T.weatherHere === 'nubes' ? 0.7 : 1);
  }
  update(game, cave, dt) {
    // (a cave or the water hides it at once, not after a slow fade over their dark background)
    if (cave || this.view.under || (game.indoors && !game.underGlass)) {
      this.k = this.want = 0; this.next = 0;
      if (this.mesh) this.mesh.visible = false;
      return;
    }
    if ((this.next -= dt) <= 0) { this.next = 0.5; this.want = this.target(game, cave); }
    this.k += (this.want - this.k) * Math.min(1, dt * 0.8);
    if (this.k < 0.003 && !this.want) { if (this.mesh) this.mesh.visible = false; return; }
    const v = this.view, m = this.mesh || this.make(), s = v.skyU.sunDir.value;
    // (its local z, the point opposite the sun; x level; y up-ish: the half ring built with y ≥ 0 holds all that is above the horizon)
    this.az.copy(s).negate().normalize();
    this.ax.set(0, 1, 0).cross(this.az);
    if (this.ax.lengthSq() < 1e-6) { m.visible = false; return; }
    this.ax.normalize(); this.ay.crossVectors(this.az, this.ax);
    m.quaternion.setFromRotationMatrix(this.basis.makeBasis(this.ax, this.ay, this.az));
    m.position.copy(v.camera.position);
    m.material.uniforms.k.value = this.k;
    m.visible = true;
  }
  make() {
    const mat = new THREE.ShaderMaterial({
      uniforms: { k: { value: 0 }, ...(GRADING ? GRADE : null) }, transparent: true,   // (+ look.js's colour grade: gradacion)
      depthWrite: false, fog: false,
      vertexShader: `varying vec3 vLocal; varying float vUp;
        void main(){ vLocal = position; vUp = normalize((modelMatrix * vec4(position, 0.0)).xyz).y;
          vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); p.z = p.w; gl_Position = p; }`,
      fragmentShader: `uniform float k; varying vec3 vLocal; varying float vUp;
        vec3 spec(float x) {   // 0 violet … 1 red
          return vec3(smoothstep(0.42, 0.8, x) + 0.4 * (1.0 - smoothstep(0.0, 0.16, x)), max(0.0, 1.0 - abs(x - 0.52) * 2.6), 1.0 - smoothstep(0.12, 0.5, x)); }
        void main(){
          float th = degrees(acos(clamp(normalize(vLocal).z, -1.0, 1.0)));
          float x1 = clamp((th - 40.2) / 2.4, 0.0, 1.0), a1 = pow(sin(3.14159 * x1), 0.8);
          float x2 = clamp(1.0 - (th - 50.0) / 3.4, 0.0, 1.0), a2 = pow(sin(3.14159 * x2), 0.8) * 0.3;
          float in1 = smoothstep(33.0, 40.0, th) * (1.0 - smoothstep(40.0, 40.8, th)) * 0.06;
          float a = a1 + a2 + in1;
          float alpha = min(a, 1.0) * k * smoothstep(0.0, 0.08, vUp) * 0.42;
          if (alpha < 0.002) discard;
          vec3 c = (spec(x1) * a1 + spec(x2) * a2 + vec3(in1)) / max(a, 0.001) * 1.25;
          gl_FragColor = vec4(c, alpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = (this.mesh = new THREE.Mesh(ringGeometry(), mat));
    m.frustumCulled = false;
    m.renderOrder = -1e6;   // (the first of what is see-through: it is the furthest of all, though its middle is the camera)
    m.matrixAutoUpdate = true;
    this.view.scene.add(m);
    return m;
  }
}
