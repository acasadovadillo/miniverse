// The eagles and parrots of src/aves2.js, drawn as three/fauna3d.js draws the rest: one instanced mesh per shape (a body,
// and its wings two per bird), vertex-painted with the shared paint. A golden eagle (dark brown, a golden nape, a span of
// about 2 m); a parrot flock is macaws (scarlet, blue and yellow wings, a long tail) or amazons (green, a red wing patch).
// A grey heron (standing, about 0.95 m; in flight its neck drawn in and its legs trailing) and a griffon vulture (buff, a
// white ruff, dark flight feathers, a span of about 2.6 m; on the ground its wings folded along its back).
// What an eagle carries off (aves2.js load: a rabbit or a fish) hangs from its claws, the same shapes as the live ones'.
// LOD: past CULL not drawn; past FLAP the wings hold still. Matrices composed in reused objects: no allocation per frame.
import * as THREE from 'three';
import { mergeParts, paint } from './geo.js';

const CAP = { eagle: 4, parrot: 24, heron: 2, vulture: 6 }, CULL = { eagle: 280, parrot: 80, heron: 120, vulture: 300 }, FLAP = 45;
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

// A grey heron standing in the shallows (about 0.95 m), its feet at 0, facing +z: long yellow-brown legs, the grey body, the
// white S of its neck, a black stripe over the eye to the crest, the dagger bill
function heronStandGeo() {
  const grey = '#8d9397', leg = '#a8986a', white = '#e4e4de';
  return mergeParts([
    paint(at(new THREE.CylinderGeometry(0.011, 0.009, 0.46, 5), 0.035, 0.23, 0), leg), paint(at(new THREE.CylinderGeometry(0.011, 0.009, 0.46, 5), -0.035, 0.23, 0), leg),
    ball(grey, 0, 0.56, -0.02, -0.35, 0, 0, 0.09, 0.1, 0.2),
    ball('#5a5f63', 0.06, 0.57, -0.06, -0.35, 0, 0, 0.035, 0.07, 0.17), ball('#5a5f63', -0.06, 0.57, -0.06, -0.35, 0, 0, 0.035, 0.07, 0.17),   // (the folded wings, darker)
    paint(at(new THREE.CylinderGeometry(0.028, 0.034, 0.2, 6), 0, 0.71, 0.1, 0.5), white),     // (the neck: forward and up, then up)
    paint(at(new THREE.CylinderGeometry(0.024, 0.028, 0.16, 6), 0, 0.85, 0.12, -0.25), white),
    ball(white, 0, 0.93, 0.13, 0, 0, 0, 0.035, 0.035, 0.05),
    ball('#202224', 0, 0.95, 0.1, 0, 0, 0, 0.022, 0.018, 0.06),                                // (the black crest)
    paint(at(new THREE.ConeGeometry(0.014, 0.13, 6), 0, 0.925, 0.23, Math.PI / 2), '#d8a83a'),
    ball('#101010', 0.025, 0.94, 0.15, 0, 0, 0, 0.007), ball('#101010', -0.025, 0.94, 0.15, 0, 0, 0, 0.007),
  ]);
}
// A grey heron in flight, its middle at 0, facing +z: the neck drawn back into the shoulders, the legs trailing behind
function heronFlyGeo() {
  const grey = '#8d9397', leg = '#a8986a', white = '#e4e4de';
  return mergeParts([
    ball(grey, 0, 0, 0, 0, 0, 0, 0.08, 0.08, 0.2),
    ball(white, 0, 0.02, 0.17, 0, 0, 0, 0.05, 0.06, 0.07),                                     // (the neck, folded)
    ball(white, 0, 0.04, 0.24, 0, 0, 0, 0.032, 0.032, 0.045), ball('#202224', 0, 0.06, 0.22, 0, 0, 0, 0.02, 0.016, 0.05),
    paint(at(new THREE.ConeGeometry(0.013, 0.13, 6), 0, 0.03, 0.33, Math.PI / 2), '#d8a83a'),
    paint(at(new THREE.CylinderGeometry(0.01, 0.008, 0.42, 5), 0.025, -0.02, -0.36, Math.PI / 2), leg),
    paint(at(new THREE.CylinderGeometry(0.01, 0.008, 0.42, 5), -0.025, -0.02, -0.36, Math.PI / 2), leg),
  ]);
}
// One heron wing out to +x: broad and rounded, grey, its flight feathers dark (a span of about 1.8 m)
function heronWingGeo() { return mergeParts([box('#8d9397', 0, 0.55, 0.34, -0.02), box('#383c40', 0.5, 0.86, 0.26, -0.04), box('#383c40', 0.05, 0.55, 0.09, -0.17)]); }
// A griffon vulture (about 1 m long), its middle at 0, facing +z: buff, the white ruff, a small pale head, dark tail and feet
function vultureGeo() {
  const buff = '#a8845a';
  return mergeParts([
    ball(buff, 0, 0, 0, 0, 0, 0, 0.15, 0.13, 0.32),
    ball('#ece4d4', 0, 0.03, 0.27, 0, 0, 0, 0.1, 0.09, 0.07),                                 // (the ruff)
    ball('#d8ccb6', 0, 0.04, 0.36, 0, 0, 0, 0.04, 0.04, 0.08), ball('#d8ccb6', 0, 0.05, 0.44, 0, 0, 0, 0.045, 0.045, 0.055),
    paint(at(new THREE.ConeGeometry(0.02, 0.07, 6), 0, 0.04, 0.5, Math.PI / 2 + 0.35), '#3a3430'),
    ball('#101010', 0.03, 0.065, 0.46, 0, 0, 0, 0.008), ball('#101010', -0.03, 0.065, 0.46, 0, 0, 0, 0.008),
    paint(at(new THREE.BoxGeometry(0.24, 0.02, 0.24), 0, 0, -0.38), '#2e2418'),
    ball('#6a6058', 0.05, -0.11, -0.1, 0, 0, 0, 0.03, 0.03, 0.06), ball('#6a6058', -0.05, -0.11, -0.1, 0, 0, 0, 0.03, 0.03, 0.06),
  ]);
}
// One vulture wing out to +x: long and broad, buff coverts over the dark flight feathers, seven fingers at the tip
function vultureWingGeo() {
  const parts = [box('#9c7a50', 0, 0.85, 0.36, 0.04), box('#2e2418', 0.02, 0.95, 0.22, -0.2)];
  for (let i = 0; i < 7; i++) parts.push(box('#221a12', 0.9, 1.28 - i * 0.03, 0.055, 0.13 - i * 0.06));
  return mergeParts(parts);
}

const M = new THREE.Matrix4(), W = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), EW = new THREE.Euler(), SH = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1), FOLD = new THREE.Vector3(0.42, 1, 0.5), EF = new THREE.Euler(0, 0, 0, 'YXZ');
const HS = 6, HF = 7, HW = 8, VB = 9, VW = 10;   // (the heron's standing and flying bodies and its wing; the vulture's body and wing)
// The prey in an eagle's claws: its mesh, and how it hangs under the bird (its back in the claws, limp, nose down; a fish
// head first, a good one: twice those of the schools)
const LOAD = { rabbit: 11, fish: 12 }, PREY_FAR = 160;
const HANG = { rabbit: new THREE.Matrix4().compose(new THREE.Vector3(0, -0.32, -0.12), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0, 0)), new THREE.Vector3(1, 1, 1)),
  fish: new THREE.Matrix4().compose(new THREE.Vector3(0, -0.17, -0.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0, 0)), new THREE.Vector3(2.2, 2.2, 2.2)) };

export class Aves3D {
  // rabbit, fish: those shapes (fauna3d.js, sealife3d.js)
  constructor(group, mat, rabbit, fish) {
    const mk = (geo, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.userData.shared = true; group.add(m); return m; };
    this.m = [mk(eagleGeo(), CAP.eagle), mk(eagleWingGeo(), CAP.eagle * 2), mk(parrotGeo(0), CAP.parrot), mk(parrotWingGeo(0), CAP.parrot * 2), mk(parrotGeo(1), CAP.parrot), mk(parrotWingGeo(1), CAP.parrot * 2),
      mk(heronStandGeo(), CAP.heron), mk(heronFlyGeo(), CAP.heron), mk(heronWingGeo(), CAP.heron * 2), mk(vultureGeo(), CAP.vulture), mk(vultureWingGeo(), CAP.vulture * 2),
      mk(rabbit, CAP.eagle), mk(fish, CAP.eagle)];
    this.n = this.m.map(() => 0);
  }
  has(kind) { return kind === 'eagle' || kind === 'parrot' || kind === 'heron' || kind === 'vulture'; }
  begin() { this.n.fill(0); }
  // One bird (x: its x nearest the player; d: how far); ground: the ground's height under it
  put(a, x, d, view, scene) {
    if (d > CULL[a.kind]) return;
    if (a.kind === 'heron' || a.kind === 'vulture') { this.putBig(a, x, d, view, scene); return; }
    const eagle = a.kind === 'eagle', bi = eagle ? 0 : a.sp ? 4 : 2, body = this.m[bi], wing = this.m[bi + 1];
    if (this.n[bi] >= (eagle ? CAP.eagle : CAP.parrot)) return;
    const ground = view.groundY(scene, x, a.y);
    // (an eagle keeps to its own smoothed height over the hills; near the ground, the ground's own)
    const h = eagle ? a.z + ground + Math.min(1, a.z / 8) * (a.base - ground) : ground + a.z;
    P.set(x, eagle ? Math.max(ground + 0.15, h) : h, a.y); E.set(-a.pitch, a.yaw, a.roll || 0); Q.setFromEuler(E);
    body.setMatrixAt(this.n[bi]++, M.compose(P, Q, ONE));
    const li = a.load && d < PREY_FAR ? LOAD[a.load] : 0;
    if (li) this.m[li].setMatrixAt(this.n[li]++, W.multiplyMatrices(M, HANG[a.load]));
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
  // A heron (standing: its stance, leaning in for a stab; flying: low, slow beats) or a vulture (as an eagle aloft; on the
  // ground, upright a little, its wings folded back along it)
  putBig(a, x, d, view, scene) {
    const heron = a.kind === 'heron', flying = heron ? a.st === 'fly' : a.st !== 'feed', bi = heron ? (flying ? HF : HS) : VB, wi = heron ? HW : VW, cap = CAP[a.kind];
    if (this.n[bi] >= cap) return;
    const ground = view.groundY(scene, x, a.y), body = this.m[bi], wing = this.m[wi];
    let y;
    if (heron) y = ground + a.z + (flying ? 0.55 : 0);   // (its middle, flying; its feet, standing)
    else y = flying ? Math.max(ground + 0.3, a.z + ground + Math.min(1, a.z / 8) * (a.base - ground)) : ground + 0.16;
    P.set(x, y, a.y); E.set(heron && !flying ? a.neck * 0.45 : -a.pitch, a.yaw, a.roll || 0); Q.setFromEuler(E);
    body.setMatrixAt(this.n[bi]++, M.compose(P, Q, ONE));
    if (heron && !flying) return;   // (wings folded: part of the body)
    const beat = !flying ? 0 : d > FLAP || (!heron && !a.flap) ? 0.08 : Math.sin(a.wing) * (heron ? 0.6 : 0.4) + 0.1;
    const sx = heron ? 0.06 : 0.11, sy = heron ? 0.03 : 0.05, sz = heron ? 0.04 : 0.06;
    for (let s = 1; s >= -1; s -= 2) {
      SH.set(s * sx, sy, sz);
      if (flying) { EW.set(0, s > 0 ? 0 : Math.PI, beat); W.compose(SH, Q.setFromEuler(EW), ONE); }
      else { EF.set(-1.25, s > 0 ? Math.PI / 2 - 0.12 : Math.PI / 2 + 0.12, 0); W.compose(SH, Q.setFromEuler(EF), FOLD); }   // (folded: back along its flanks, on edge)
      wing.setMatrixAt(this.n[wi]++, W.premultiply(M));
    }
  }
  end() { for (let i = 0; i < this.m.length; i++) { this.m[i].count = this.n[i]; this.m[i].instanceMatrix.needsUpdate = true; } }
  clear() { for (const m of this.m) m.count = 0; }
}
