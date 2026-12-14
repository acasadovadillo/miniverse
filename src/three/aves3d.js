// The eagles and parrots of src/aves2.js, drawn as three/fauna3d.js draws the rest: one instanced mesh per shape (a body,
// and its wings two per bird), vertex-painted with the shared paint. A golden eagle (dark brown, a golden nape, a span of
// about 2 m); a parrot flock is macaws (scarlet, blue and yellow wings, a long tail) or amazons (green, a red wing patch).
// LOD: past CULL not drawn; past FLAP the wings hold still. Matrices composed in reused objects: no allocation per frame.
import * as THREE from 'three';
import { mergeParts, paint } from './geo.js';

const CAP = { eagle: 4, parrot: 24 }, CULL = { eagle: 280, parrot: 80 }, FLAP = 45;
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
const ball = (c, ...p) => paint(at(new THREE.SphereGeometry(1, 10, 8), ...p), c);
const box = (c, x0, x1, w, z = 0) => paint(at(new THREE.BoxGeometry(x1 - x0, 0.014, w), (x0 + x1) / 2, 0, z), c);

// A golden eagle in flight (about 0.85 m long), its middle at 0, facing +z: the legs tucked under, the tail fanned
function eagleGeo() {
  const brown = '#4a3524', dark = '#33241a';
  return mergeParts([
    ball(brown, 0, 0, 0, 0, 0, 0, 0.12, 0.11, 0.3),
    ball('#b08a48', 0, 0.04, 0.26, 0, 0, 0, 0.075, 0.075, 0.09),         // (the head, its nape golden)
    ball(dark, 0, 0.02, 0.33, 0, 0, 0, 0.05, 0.05, 0.05),
    paint(at(new THREE.ConeGeometry(0.022, 0.07, 6), 0, 0.01, 0.39, Math.PI / 2 + 0.3), '#d8b440'),   // (the hooked bill)
    ball('#101010', 0.04, 0.05, 0.33, 0, 0, 0, 0.01), ball('#101010', -0.04, 0.05, 0.33, 0, 0, 0, 0.01),
    paint(at(new THREE.BoxGeometry(0.22, 0.02, 0.3), 0, 0, -0.38), dark),   // (the tail)
    ball('#d8b440', 0.04, -0.08, -0.12, 0, 0, 0, 0.025, 0.025, 0.05), ball('#d8b440', -0.04, -0.08, -0.12, 0, 0, 0, 0.025, 0.025, 0.05),
  ]);
}
// One eagle wing out to +x from the shoulder: broad, its long dark primaries spread like fingers at the tip
function eagleWingGeo() {
  const parts = [box('#4a3524', 0, 0.72, 0.42, -0.04), box('#5c432c', 0.05, 0.5, 0.14, 0.14)];
  for (let i = 0; i < 5; i++) parts.push(box('#241811', 0.7, 1.02 - i * 0.03, 0.06, 0.12 - i * 0.075));
  return mergeParts(parts);
}
// A parrot perched or flying (sp 0: a scarlet macaw, about 0.8 m with its tail; 1: an amazon, about 0.35 m), feet at 0
function parrotGeo(sp) {
  const macaw = sp === 0, body = macaw ? '#c81e24' : '#3f9a38', s = macaw ? 1 : 0.62;
  return mergeParts([
    ball(body, 0, 0.12 * s, 0, 0, 0, 0, 0.07 * s, 0.07 * s, 0.13 * s),
    ball(macaw ? '#c81e24' : '#e0c83a', 0, 0.17 * s, 0.12 * s, 0, 0, 0, 0.055 * s),                 // (the head: an amazon's yellow)
    ball(macaw ? '#f2ede4' : '#3f9a38', 0.025 * s, 0.175 * s, 0.15 * s, 0, 0, 0, 0.03 * s, 0.03 * s, 0.025 * s),   // (a macaw's bare white cheek)
    ball(macaw ? '#f2ede4' : '#3f9a38', -0.025 * s, 0.175 * s, 0.15 * s, 0, 0, 0, 0.03 * s, 0.03 * s, 0.025 * s),
    ball(macaw ? '#e8e0c8' : '#2a2a28', 0, 0.15 * s, 0.18 * s, 0, 0, 0, 0.025 * s, 0.035 * s, 0.03 * s),   // (the heavy curved bill)
    ball('#101010', 0.04 * s, 0.185 * s, 0.14 * s, 0, 0, 0, 0.008), ball('#101010', -0.04 * s, 0.185 * s, 0.14 * s, 0, 0, 0, 0.008),
    ball(macaw ? '#2a54b8' : '#2f7d2c', 0.06 * s, 0.13 * s, -0.03 * s, 0, 0, 0, 0.025 * s, 0.05 * s, 0.11 * s),   // (the folded wings)
    ball(macaw ? '#2a54b8' : '#2f7d2c', -0.06 * s, 0.13 * s, -0.03 * s, 0, 0, 0, 0.025 * s, 0.05 * s, 0.11 * s),
    paint(at(new THREE.BoxGeometry(0.05 * s, 0.015, macaw ? 0.42 : 0.16), 0, 0.1 * s, macaw ? -0.32 : -0.15), macaw ? '#b82030' : '#4aa040'),   // (the tail)
    paint(at(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 5), 0.025, 0.03, 0.01), '#6a6a66'),
    paint(at(new THREE.CylinderGeometry(0.008, 0.008, 0.06, 5), -0.025, 0.03, 0.01), '#6a6a66'),
  ]);
}
function parrotWingGeo(sp) {
  return sp === 0 ? mergeParts([box('#e8b820', 0, 0.12, 0.13), box('#2a54b8', 0.12, 0.38, 0.12, -0.01)])
    : mergeParts([box('#3f9a38', 0, 0.12, 0.09), box('#c8282a', 0.07, 0.12, 0.05, -0.02), box('#24508a', 0.12, 0.22, 0.07, -0.01)]);
}

const M = new THREE.Matrix4(), W = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), EW = new THREE.Euler(), SH = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);

export class Aves3D {
  constructor(group, mat) {
    const mk = (geo, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.userData.shared = true; group.add(m); return m; };
    this.m = [mk(eagleGeo(), CAP.eagle), mk(eagleWingGeo(), CAP.eagle * 2), mk(parrotGeo(0), CAP.parrot), mk(parrotWingGeo(0), CAP.parrot * 2), mk(parrotGeo(1), CAP.parrot), mk(parrotWingGeo(1), CAP.parrot * 2)];
    this.n = [0, 0, 0, 0, 0, 0];
  }
  has(kind) { return kind === 'eagle' || kind === 'parrot'; }
  begin() { this.n.fill(0); }
  // One bird (x: its x nearest the player; d: how far); ground: the ground's height under it
  put(a, x, d, view, scene) {
    if (d > CULL[a.kind]) return;
    const eagle = a.kind === 'eagle', bi = eagle ? 0 : a.sp ? 4 : 2, body = this.m[bi], wing = this.m[bi + 1];
    if (this.n[bi] >= (eagle ? CAP.eagle : CAP.parrot)) return;
    const ground = view.groundY(scene, x, a.y);
    // (an eagle keeps to its own smoothed height over the hills; near the ground, the ground's own)
    const h = eagle ? a.z + ground + Math.min(1, a.z / 8) * (a.base - ground) : ground + a.z;
    P.set(x, eagle ? Math.max(ground + 0.15, h) : h, a.y); E.set(-a.pitch, a.yaw, a.roll || 0); Q.setFromEuler(E);
    body.setMatrixAt(this.n[bi]++, M.compose(P, Q, ONE));
    if (a.st === 'sit') return;   // (perched: its wings folded, part of the body)
    let beat;
    if (eagle) beat = d > FLAP || !a.flap ? 0.1 - a.sweep * 0.15 : Math.sin(a.wing) * 0.55 + 0.1;
    else beat = d > FLAP ? 0.1 : Math.sin(a.wing) * 0.9 + 0.1;
    const sw = eagle ? a.sweep * 0.9 : 0, sx = eagle ? 0.09 : a.sp ? 0.035 : 0.06, sy = eagle ? 0.03 : a.sp ? 0.09 : 0.14, sz = eagle ? 0.06 : 0.02;
    for (let s = 1; s >= -1; s -= 2) {
      SH.set(s * sx, sy, sz); EW.set(0, s > 0 ? sw : Math.PI - sw, beat); Q.setFromEuler(EW);
      W.compose(SH, Q, ONE);
      wing.setMatrixAt(this.n[bi + 1]++, W.premultiply(M));
    }
  }
  end() { for (let i = 0; i < 6; i++) { this.m[i].count = this.n[i]; this.m[i].instanceMatrix.needsUpdate = true; } }
  clear() { for (const m of this.m) m.count = 0; }
}
