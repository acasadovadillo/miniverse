// The soft dark under the feet (plan "personajes realistas", batch 1.5; ?peoplelight=0: none): where a person stands the
// ground sees less sky, and nothing drew it, in the shade, at night or indoors. Two soft ellipses a person, one under each
// foot, fading as the foot lifts, and a long one under a horse: one draw for all, multiplied over what is drawn. How dark
// is not known from the sun's shadow map (the processor does not have it): it comes from the hour, and from the roof and
// the canopy over that spot, read in the shader from the people's roof mask and the contact atlas (peoplelight.js), as
// the people's own light. Up to 30 m from the camera, fading from 21.
import * as THREE from 'three';
import { PEOPLE_LIGHT, PL, peopleLightOn } from './peoplelight.js';
import { CONTACT_INV } from './contact3d.js';
import { warmVariant } from './warmup.js';

const MAX = 96;              // ellipses at once (two a person)
const FAR = 30;              // m from the camera: none beyond
const FOOT = [0.36, 0.56];   // m across and along a foot's (the foot is ~0.1 by 0.27: the dark shows round it, soft)
const HORSE = [0.8, 2.1];
const LIFT = 0.14;           // m over its rest height where a foot's is gone
const OPEN = [0.4, 0.22];    // how dark in the open, at night and with the sun high (its own shadow is there too)
const SHADED = 0.48;         // under a roof or a tree
const INV = CONTACT_INV.toFixed(8);

const VERT = `attribute float k; varying vec2 vUv; varying float vK;
uniform sampler2D plRoof, plContact; uniform vec4 fsK;
void main() {
  vUv = uv;
  vec4 c = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float shade = 0.0;
  if (fsK.z > 0.5) { vec2 u = c.xz * ${INV}; shade = max(textureLod(plRoof, u, 0.0).r, fsK.z > 1.5 ? 1.0 - textureLod(plContact, u, 0.0).g : 0.0); }
  vK = k * mix(fsK.x, fsK.y, shade) * (1.0 - smoothstep(fsK.w * 0.7, fsK.w, distance(c.xyz, cameraPosition)));
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
}`;
const FRAG = `varying vec2 vUv; varying float vK;
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float a = 1.0 - smoothstep(0.2, 1.0, length(p));
  gl_FragColor = vec4(vec3(1.0 - vK * a), 1.0);
}`;
let GEO = null, MAT = null;
const U = { fsK: { value: new THREE.Vector4(OPEN[0], SHADED, 0, FAR) } };
function parts() {
  if (!GEO) {
    GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    MAT = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { ...U, plRoof: PL.plRoof, plContact: PL.plContact },
      blending: THREE.MultiplyBlending, premultipliedAlpha: true, transparent: true, depthWrite: false, fog: false,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  return [GEO, MAT];
}
// (its program, compiled on entering with the rest: warmup.js)
if (PEOPLE_LIGHT) warmVariant('feet-shadow', () => { const [g, m] = parts(); const o = new THREE.InstancedMesh(g, m, 1); o.frustumCulled = false; return o; });

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
export class FeetShadow {
  constructor(view) {
    this.view = view;
    if (!PEOPLE_LIGHT) return;
    const [g, m] = parts();
    this.k = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1);
    this.k.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('k', this.k);
    this.mesh = new THREE.InstancedMesh(g, m, MAX);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = false;
    this.mesh.renderOrder = -1;   // (first of what is blended: under the people's own soft edges)
    this.mesh.name = 'feet-shadow';
    this.mesh.count = 0; this.mesh.visible = false;
    view.scene.add(this.mesh);
  }
  // Each frame, after the people are posed (engine.js render): the ellipses of who is near and standing on something
  update(game, scene, cave) {
    if (!this.mesh) return;
    if (!peopleLightOn()) { this.mesh.visible = false; return; }   // (switched off at run time: the tests' A/B)
    const v = this.view, cam = v.camera.position, A_ = v.actors, night = v.night || 0;
    const sunUp = (1 - night) * Math.min(1, Math.max(0, ((v.sunDir?.y || 0) - 0.05) / 0.35));
    U.fsK.value.set(OPEN[0] + (OPEN[1] - OPEN[0]) * sunUp, SHADED, cave || !PL.plRoof.value ? 0 : PL.plOn.value.w > 0.5 ? 2 : 1, FAR);
    let n = 0;
    const put = (x, y, z, yaw, w, l, k) => {
      if (n >= MAX || k <= 0.01) return;
      Q.setFromAxisAngle(UP, yaw); M4.compose(P.set(x, y, z), Q, S.set(w, 1, l));
      this.mesh.setMatrixAt(n, M4); this.k.array[n] = Math.min(1, k); n++;
    };
    for (const [e, m] of A_.models) {
      if (n >= MAX - 1) break;
      if (!m.root?.parent || !m.root.visible || m.tier === 3) continue;
      const x = m.root.position.x, z = m.root.position.z;
      if ((x - cam.x) ** 2 + (z - cam.z) ** 2 > FAR * FAR) continue;
      // (a horse: ridden, or on its own)
      const horse = m.horse?.visible ? m.horse : m.kind === 'animal' && m.aType === 'caballo' ? m.root : null;
      if (horse && !(e.swim || e.boat)) {
        horse.getWorldPosition(A); horse.getWorldDirection(B);
        put(A.x, v.groundY(scene, A.x, A.z) + 0.03, A.z, Math.atan2(B.x, B.z), HORSE[0], HORSE[1], 0.85);
      }
      if (m.kind !== 'person' || !m.person) continue;
      const pz = e.pose, lying = pz ? pz.kind === 'lie' || pz.kind === 'floorLie' : e.lying;
      if (lying || e.mount || e.boat || e.aboard || e.down || m.rag || e.vseat || m.swimK > 0.1 || (e.depth || 0) > 0.25 || e.tower) continue;
      const Pp = m.person, Bn = Pp.r?.bones;
      if (!Bn?.footL || !Bn.footR) continue;
      const ground = v.groundY(scene, x, z) + (e.floor || 0), k0 = Math.min(1, (Pp.height || 1.7) / 1.7), ankle = Pp.mhb?.shape?.J?.footL?.y ?? 0.08 * k0;
      const yaw = (Pp.root?.rotation.y || 0) + m.root.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
      for (const f of [Bn.footL, Bn.footR]) {
        f.getWorldPosition(A);
        const lift = A.y - ground - ankle, k = 1 - Math.min(1, Math.max(0, lift / LIFT));
        put(A.x + fx * 0.06 * k0, ground + 0.03, A.z + fz * 0.06 * k0, yaw, FOOT[0] * k0, FOOT[1] * k0, k);
      }
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) { this.mesh.instanceMatrix.needsUpdate = true; this.k.needsUpdate = true; }
  }
}
