// The night light seen in the air and on the ground, without post-processing (no bloom nor another pass of the scene):
// - halos: a soft glow around each street lamp, lamp, pane and fire (hearths, candles, torches, bonfires),
//   as a light is seen in the air at night, bigger and stronger with rain or fog (the light scatters in the damp air);
// - windows: a card of warm light stuck to the facade of each open window, which is seen head-on and disappears
//   edge-on (and from inside the house it is not seen);
// - pools of light: a warm circle on the ground under each street lamp and in front of each window. The real lights (the six
//   PointLights of engine.js) only reach the nearest sources; with this the whole village is seen lit.
// Each thing is a single instanced mesh (three draws at most), additive, without writing depth and without a texture (the
// shape is computed in the shader). By day, with nothing glowing, nothing is drawn. The fog is applied by hand (Three's
// would add its colour) and very close up the halo fades, so as not to wash out the screen in first person. Only the
// sources around what the camera looks at are gathered (NEAR), and those at the edge fade out: they do not jump when crossing
// it.
import * as THREE from 'three';
import { DIG_LAMPS } from './dig3d.js';
import { GRADING, GRADE } from './look.js';

const LOW_Q = typeof location !== 'undefined' && new URLSearchParams(location.search).get('q') === 'low';
const MAX = { halo: 320, card: 192, pool: 128 };
const NEAR = 60;   // (metres around what the camera looks at; from 0.6 of this they fade out up to the edge)
const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// What the three share: the time (the flicker) and the current fog
const FOG_GLSL = `uniform float time;
uniform float fogNear;
uniform float fogFar;
float glowFog(float d) { return 1.0 - smoothstep(fogNear, fogFar, d); }`;
const OUT_GLSL = `#include <tonemapping_fragment>
  #include <colorspace_fragment>`;

function instanced(attrs, max) {
  const base = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
  g.index = base.index; g.setAttribute('position', base.attributes.position);
  for (const [name, size] of Object.entries(attrs)) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(max * size), size).setUsage(THREE.DynamicDrawUsage));
  g.instanceCount = 0;
  return g;
}
function material(U, vertexShader, fragmentShader, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms: U, vertexShader, fragmentShader, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending, fog: false, ...extra });
}

export class Glow {
  constructor(view) {
    this.view = view;
    this.U = { time: { value: 0 }, fogNear: { value: 24 }, fogFar: { value: 90 }, ...(GRADING ? GRADE : null) };   // (+ look.js's colour grade: gradacion)
    this.group = new THREE.Group();
    // Halos: a square facing the camera (in the shader), moved toward it so as not to clip with the street lamp or the
    // wall behind. iCol: the colour already with its strength and, in a, a seed for the flicker; iSize: the radius and how much
    // it flickers
    this.halo = this.mesh(instanced({ iPos: 3, iCol: 4, iSize: 2 }, MAX.halo), `${FOG_GLSL}
      attribute vec3 iPos; attribute vec4 iCol; attribute vec2 iSize;
      varying vec3 vCol; varying vec2 vUv;
      void main() {
        vec4 mv = viewMatrix * vec4(iPos, 1.0);
        float d = -mv.z, fl = 1.0 + iSize.y * (sin(time * 13.0 + iCol.a * 7.0) * 0.07 + sin(time * 29.0 + iCol.a * 3.0) * 0.06), r = iSize.x * fl;
        mv.xyz += normalize(-mv.xyz) * min(r * 0.6, d * 0.5);
        mv.xy += position.xy * 2.0 * r;
        gl_Position = projectionMatrix * mv;
        vCol = iCol.rgb * fl * glowFog(d) * smoothstep(0.6, 2.2, d);
        vUv = position.xy;
      }`, `varying vec3 vCol; varying vec2 vUv;
      void main() {
        float q = length(vUv) * 2.0;
        float a = exp(-q * q * 4.0) * (1.0 - smoothstep(0.8, 1.0, q)) + exp(-q * q * 40.0) * 0.6;
        gl_FragColor = vec4(vCol, a);
        ${OUT_GLSL}
      }`, 4);
    // Windows: the card, 1.5 × 1.7 m in the facade's plane (iNrm: outward); the core the size of the pane and
    // around it a soft falloff. Edge-on or from behind (from inside), nothing
    this.card = this.mesh(instanced({ iPos: 3, iNrm: 2, iCol: 3 }, MAX.card), `${FOG_GLSL}
      attribute vec3 iPos; attribute vec2 iNrm; attribute vec3 iCol;
      varying vec3 vCol; varying vec2 vP;
      void main() {
        vec3 n = vec3(iNrm.x, 0.0, iNrm.y), t = vec3(-n.z, 0.0, n.x);
        vec3 w = iPos + t * position.x * 1.5 + vec3(0.0, position.y * 1.7, 0.0);
        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mv;
        vCol = iCol * smoothstep(0.0, 0.35, dot(normalize(cameraPosition - w), n)) * glowFog(-mv.z);
        vP = vec2(position.x * 1.5, position.y * 1.7);
      }`, `varying vec3 vCol; varying vec2 vP;
      void main() {
        vec2 q = abs(vP) - vec2(0.3, 0.475);
        float dd = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0);
        float a = (1.0 - smoothstep(-0.03, 0.03, dd)) * 0.3 + exp(-max(dd, 0.0) * 4.5) * 0.6;
        a *= (1.0 - smoothstep(0.55, 0.75, abs(vP.x))) * (1.0 - smoothstep(0.65, 0.85, abs(vP.y)));
        gl_FragColor = vec4(vCol, a);
        ${OUT_GLSL}
      }`, 3, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 });
    // Pools of light: a square lying on the ground, with its elliptical falloff (iAx: the forward axis and the two radii;
    // iCol: the colour with its strength and, in a, how much it flickers; iSl: the ground's slope, so that on a hillside
    // it is not half buried and half in the air). A little above the ground and moved forward in depth
    this.pool = LOW_Q ? null : this.mesh(instanced({ iPos: 3, iAx: 4, iCol: 4, iSl: 2 }, MAX.pool), `${FOG_GLSL}
      attribute vec3 iPos; attribute vec4 iAx; attribute vec4 iCol; attribute vec2 iSl;
      varying vec3 vCol; varying vec2 vQ;
      void main() {
        vec3 f = vec3(iAx.x, 0.0, iAx.y), s = vec3(-f.z, 0.0, f.x);
        vec3 w = iPos + s * position.x * 2.0 * iAx.z + f * position.y * 2.0 * iAx.w;
        w.y += iSl.x * (w.x - iPos.x) + iSl.y * (w.z - iPos.z);
        vec4 mv = viewMatrix * vec4(w, 1.0);
        gl_Position = projectionMatrix * mv;
        float fl = 1.0 + iCol.a * (sin(time * 11.0 + iPos.x * 3.0) * 0.08 + sin(time * 23.0 + iPos.z * 2.0) * 0.06);
        vCol = iCol.rgb * fl * glowFog(-mv.z);
        vQ = position.xy * 2.0;
      }`, `varying vec3 vCol; varying vec2 vQ;
      void main() {
        float r = length(vQ);
        float a = exp(-r * r * 3.2) * (1.0 - smoothstep(0.5, 1.0, r));
        gl_FragColor = vec4(vCol, a);
        ${OUT_GLSL}
      }`, 0.6, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    view.scene.add(this.group);
    this.col = new THREE.Color();
    this.warm = false;
  }
  mesh(geo, vs, fs, order, extra) {
    const m = new THREE.Mesh(geo, material(this.U, vs, fs, extra));
    m.frustumCulled = false; m.renderOrder = order; m.visible = false; m.matrixAutoUpdate = false;
    this.group.add(m);
    return m;
  }

  // The three programs, compiled without stopping the game the first time it passes here (by day they are not seen: without
  // this, they would be compiled all at once at dusk, on entering a house or on going down into a cave). With zero
  // instances nothing is drawn
  prewarm() {
    this.warm = true;
    const r = this.view.renderer;
    if (!r?.compileAsync) return;
    for (const m of this.group.children) m.visible = true;
    r.compileAsync(this.group, this.view.camera, this.view.scene).catch(() => {});
    for (const m of this.group.children) m.visible = m.geometry.instanceCount > 0;
  }

  // Every frame, with the sources engine.js has already gathered (src: the nearby lights of the world or the cave; lit: those
  // that currently have one of the six real lights; flames: the fires; extra: more sources with a halo or a pool and no light
  // of their own, a vehicle's lamps: three/carlights3d.js)
  update(game, scene, src, lit, flames, t, extra = null) {
    if (!this.warm) this.prewarm();
    const v = this.view, cave = !!v.cave, night = v.night || 0, target = v.cam.target, fog = v.scene.fog;
    this.U.time.value = t; this.U.fogNear.value = fog.near; this.U.fogFar.value = fog.far;
    const kNight = Math.max(ss(0.25, 0.85, night), cave ? 1 : 0);
    // Inside the house, by day, its fires and its lamps are seen lit (the house is in half-light), but only those of that
    // house: those of the street, which are seen around when the roof is removed, stay in daytime
    const home = !cave && game.indoors && !game.underGlass ? v.world?.insideRegion : null, regionOf = v.world?.regionOf;
    const kAt = (x, z) => home && regionOf.get(`${Math.floor(x)},${Math.floor(z)}`) === home ? Math.max(kNight, 0.5) : kNight;
    // (with rain or fog, the light scatters in the damp air: bigger and somewhat stronger halos)
    const wet = !cave && (v.weather?.rain || v.fogNow) ? 1 : 0, rK = 1 + 0.35 * wet, iK = 1 + 0.2 * wet;
    // (how much is left of each thing by its distance to what the camera looks at: whole up to 0.6 of NEAR and nothing
    // at the edge)
    const near = (x, z) => 1 - ss(NEAR * 0.6, NEAR, Math.max(Math.abs(x - target.x), Math.abs(z - target.z)));
    // Halos and pools of the lights
    const H = this.halo.geometry.attributes, P = this.pool?.geometry.attributes;
    let n = 0, np = 0;
    const lamps = this.lamps ||= [];
    lamps.length = 0;
    for (const s of extra?.length ? src.concat(extra) : src) {
      const d = near(s.x, s.z);
      if (d <= 0) continue;
      // (the panes always glow, more at night; in the cave, the same at any hour, like its light)
      const k = (s.always ? (cave ? 1 : 0.35 + 0.65 * night) : kAt(s.x, s.z)) * d;
      if (k < 0.01) continue;
      const I = s.intensity ?? 3;
      if (!s.flicker && s.halo !== 0 && n < MAX.halo) {   // (the fires carry their halo with the flame: see below)
        const r = (s.halo ?? Math.max(0.25, Math.min(1.6, 0.15 * Math.sqrt(I * (s.range || 8))))) * rK;
        this.col.set(s.color || '#ffb870').multiplyScalar((0.16 + 0.03 * I) * k * iK);
        H.iPos.setXYZ(n, s.x, s.y, s.z); H.iCol.setXYZW(n, this.col.r, this.col.g, this.col.b, (s.x * 0.37 + s.z * 0.61) % 7); H.iSize.setXY(n, r, 0); n++;
      }
      // (a torch inside a closed room: its puddle would come out under the walls; its own light does the floor, engine.js)
      if (P && s.pool && !cave && np < MAX.pool && !v.lightBoxes?.(s, scene, game)) {
        const half = lit?.has(s) ? 0.5 : 1, [sx, sz] = s.sl || ZERO;
        this.col.set(s.color || '#ffc070').multiplyScalar(0.22 * k * half);
        P.iPos.setXYZ(np, s.x, (s.gy ?? v.groundY(scene, s.x, s.z)) + 0.04, s.z); P.iSl.setXY(np, sx, sz);
        if (s.ax) P.iAx.setXYZW(np, s.ax[0], s.ax[1], s.pr[0], s.pr[1]); else P.iAx.setXYZW(np, 1, 0, s.pool, s.pool);   // (ax, pr: an ellipse's axis and its radii, across and along: a vehicle's beam)
        P.iCol.setXYZW(np, this.col.r, this.col.g, this.col.b, s.flicker ? 1 : 0); np++;
        lamps.push([(s.x - target.x) ** 2 + (s.z - target.z) ** 2, s, 0.22 * k]);
      }
    }
    // The fires: an orange halo somewhat above the flame, which flickers with it
    for (const [x, y, z, s] of flames) {
      if (n >= MAX.halo) break;
      const kf = kAt(x, z) * near(x, z);
      if (kf < 0.01) continue;
      this.col.set(s < 0.3 ? '#ffa040' : '#ff8a30').multiplyScalar(0.25 * kf * iK);
      H.iPos.setXYZ(n, x, y + 0.12 * s, z); H.iCol.setXYZW(n, this.col.r, this.col.g, this.col.b, (x * 0.53 + z * 0.29) % 7); H.iSize.setXY(n, (0.28 + 0.5 * s) * rK, 1); n++;
    }
    this.flush(this.halo, n);
    // (the pools of the six nearest lights, for what is dug: see dig3d.js)
    lamps.sort((a, b) => a[0] - b[0]);
    const L = DIG_LAMPS;
    L.n.value = Math.min(6, lamps.length);
    for (let i = 0; i < L.n.value; i++) {
      const [, s, k] = lamps[i];
      this.col.set(s.color || '#ffc070').multiplyScalar(k);
      L.p.value[i].set(s.x, s.y, s.z, s.pool); L.c.value[i].set(this.col.r, this.col.g, this.col.b, s.gy ?? v.groundY(scene, s.x, s.z));
    }
    // The windows, only outside (the caves have none) and at night: their card and their pool in front
    const C = this.card.geometry.attributes;
    let nc = 0;
    if (!cave && kNight > 0.01) {
      const w = v.world;
      this.col.set('#ffb050');
      const cr = this.col.r * 0.5 * kNight, cg = this.col.g * 0.5 * kNight, cb = this.col.b * 0.5 * kNight, pk = 0.11 * kNight;
      for (const c of w.chunks.values()) if (c.windows) for (const win of c.windows) {
        const d = near(win.p[0], win.p[2]);
        if (d <= 0) continue;
        if (w.darkRegions?.size && w.darkRegions.has(w.regionOf.get(win.tk ||= `${win.tile[0]},${win.tile[1]}`))) continue;   // (nobody awake in there: routine3d.js)
        if (w.faded(win.tile[0], win.tile[1], win.side, win.up)) continue;   // (the wall that is hidden with the player inside)
        if (nc < MAX.card) { C.iPos.setXYZ(nc, win.p[0], win.p[1], win.p[2]); C.iNrm.setXY(nc, win.n[0], win.n[1]); C.iCol.setXYZ(nc, cr * d, cg * d, cb * d); nc++; }
        if (P && np < MAX.pool) {
          const [sx, sz] = win.sl || ZERO;
          P.iPos.setXYZ(np, win.p[0] + win.n[0] * 1.0, win.gy + 0.04, win.p[2] + win.n[1] * 1.0); P.iAx.setXYZW(np, win.n[0], win.n[1], 1.3, 1.05); P.iSl.setXY(np, sx, sz);
          P.iCol.setXYZW(np, this.col.r * pk * d, this.col.g * pk * d, this.col.b * pk * d, 0); np++;
        }
      }
    }
    this.flush(this.card, nc);
    if (this.pool) this.flush(this.pool, np);
  }
  flush(mesh, n) {
    mesh.geometry.instanceCount = n;
    mesh.visible = n > 0;
    if (!n) return;
    for (const a of Object.values(mesh.geometry.attributes)) if (a.isInstancedBufferAttribute) { a.clearUpdateRanges?.(); a.addUpdateRange?.(0, n * a.itemSize); a.needsUpdate = true; }
  }
}
const ZERO = [0, 0];

// The ground under a pool of light (o: a street lamp, a bonfire, a window; x, z: the pool's centre), when assembling its
// chunk (world3d.js), so that it is rebuilt with it if the ground changes: o.gy, the height, and o.sl, the slope (dy/dx,
// dy/dz), with a cap: at the edge of a built floor or a step the difference is not a hillside, and the pool stays flat
export function poolGround(o, x, z, gy) {
  const y = gy(x, z), D = 0.8, ax = gy(x + D, z), bx = gy(x - D, z), az = gy(x, z + D), bz = gy(x, z - D);
  o.gy = y;
  const step = Math.max(Math.abs(ax - y), Math.abs(bx - y), Math.abs(az - y), Math.abs(bz - y)) > 0.45;
  const cl = v => Math.max(-0.5, Math.min(0.5, v));
  o.sl = step ? [0, 0] : [cl((ax - bx) / (2 * D)), cl((az - bz) / (2 * D))];
}
