// The fish, dolphins and monkeys of src/sealife.js, drawn as three/fauna3d.js draws the rest: one instanced mesh per shape,
// vertex-painted with the shared paint. A fish (a small silvery one, dark-backed, some 15-20 cm) a hand under the water's
// top; a bottlenose dolphin (some 2.4 m, grey, a paler belly, its fin and flukes) under the top, breathing and leaping; a
// capuchin monkey (brown, a cream face and shoulders, a long tail) on all fours, upright on a trunk or sitting in a crown.
// LOD: past CULL not drawn; past MOVE no tail beat nor gait. Matrices composed in reused objects: no allocation per frame.
import * as THREE from 'three';
import { mergeParts, paint } from './geo.js';
import { WATER_Y } from '../world/biomes.js';

const CAP = { fish: 24, dolphin: 6, monkey: 8 }, CULL = { fish: 35, dolphin: 320, monkey: 80 }, MOVE = 40;
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
const ball = (c, ...p) => paint(at(new THREE.SphereGeometry(1, 10, 8), ...p), c);
const stick = (c, r, h, ...p) => paint(at(new THREE.CylinderGeometry(r, r * 0.8, h, 5), ...p), c);

// A small fish, its middle at 0, facing +z
export function fishGeo() {
  return mergeParts([
    ball('#9aa49a', 0, 0, 0, 0, 0, 0, 0.026, 0.035, 0.085),
    ball('#3e4a44', 0, 0.014, -0.005, 0, 0, 0, 0.018, 0.02, 0.075),   // (the dark back, all that shows from above)
    paint(at(new THREE.BoxGeometry(0.004, 0.05, 0.04), 0, 0, -0.1), '#56625a'),   // (the tail)
    paint(at(new THREE.BoxGeometry(0.003, 0.022, 0.04), 0, 0.035, 0), '#3e4a44'),  // (the dorsal fin)
  ]);
}
// A bottlenose dolphin, its middle at 0, facing +z: the beak, the melon, the fin, the flippers and the flukes
function dolphinGeo() {
  const grey = '#6c757c', dark = '#4c555c', belly = '#c4c8c6';
  return mergeParts([
    ball(grey, 0, 0, 0, 0, 0, 0, 0.27, 0.3, 0.95),
    ball(dark, 0, 0.09, -0.05, 0, 0, 0, 0.2, 0.22, 0.85),             // (the darker cape)
    ball(belly, 0, -0.1, 0.1, 0, 0, 0, 0.2, 0.18, 0.75),
    ball(grey, 0, 0.02, 0.78, 0, 0, 0, 0.18, 0.18, 0.22),             // (the melon)
    paint(at(new THREE.ConeGeometry(0.06, 0.3, 8), 0, -0.04, 1.02, Math.PI / 2), grey),   // (the beak)
    ball('#141414', 0.14, 0.03, 0.72, 0, 0, 0, 0.018), ball('#141414', -0.14, 0.03, 0.72, 0, 0, 0, 0.018),
    paint(at(new THREE.ConeGeometry(0.11, 0.36, 4), 0, 0.38, -0.1, -0.55, 0, 0, 1, 1, 0.25), dark),   // (the fin, swept back)
    paint(at(new THREE.BoxGeometry(0.3, 0.025, 0.16), 0.3, -0.12, 0.35, 0, -0.5, -0.4), dark),          // (the flippers)
    paint(at(new THREE.BoxGeometry(0.3, 0.025, 0.16), -0.3, -0.12, 0.35, 0, 0.5, 0.4), dark),
    ball(grey, 0, 0.02, -0.95, 0, 0, 0, 0.1, 0.1, 0.3),                // (the tail stock)
    paint(at(new THREE.BoxGeometry(0.62, 0.025, 0.2), 0, 0.02, -1.22), dark),   // (the flukes)
  ]);
}
// A capuchin on all fours (some 0.4 m and its tail), feet at 0, facing +z; pitched up it climbs, and sits
function monkeyGeo() {
  const fur = '#4a3424', cream = '#e2cfa8', face = '#d8a890';
  const parts = [
    ball(fur, 0, 0.26, -0.02, 0, 0, 0, 0.1, 0.1, 0.17),
    ball(cream, 0, 0.29, 0.12, 0, 0, 0, 0.1, 0.09, 0.07),               // (the pale shoulders)
    ball(cream, 0, 0.36, 0.2, 0, 0, 0, 0.075, 0.075, 0.07),             // (the head)
    ball(fur, 0, 0.41, 0.19, 0, 0, 0, 0.06, 0.035, 0.06),               // (its dark cap)
    ball(face, 0, 0.34, 0.255, 0, 0, 0, 0.045, 0.045, 0.03),
    ball('#141010', 0.022, 0.36, 0.272, 0, 0, 0, 0.01), ball('#141010', -0.022, 0.36, 0.272, 0, 0, 0, 0.01),
  ];
  for (const s of [1, -1]) parts.push(stick(fur, 0.028, 0.24, s * 0.07, 0.12, 0.1), stick(fur, 0.03, 0.24, s * 0.07, 0.12, -0.12));   // (the legs)
  for (let i = 0; i < 6; i++) { const a = i * 0.32; parts.push(ball(fur, 0, 0.24 + Math.sin(a) * 0.22, -0.18 - Math.cos(a) * 0.08 - i * 0.04, 0, 0, 0, 0.022)); }   // (the tail, curled up)
  return mergeParts(parts);
}

// What a monkey snatched, whatever it is: a small wrapped bundle, some 8 cm, its middle at 0
function bundleGeo() {
  return mergeParts([
    ball('#c9a468', 0, 0, 0, 0, 0, 0, 0.042, 0.036, 0.048),
    ball('#a98448', 0, 0.034, 0, 0, 0, 0.3, 0.014, 0.022, 0.014),       // (the twist that closes it)
    ball('#d8bc88', 0.012, 0.008, 0.02, 0, 0, 0, 0.032, 0.026, 0.03),
  ]);
}

const M = new THREE.Matrix4(), W = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ');
const IDX = { fish: 0, dolphin: 1, monkey: 2 }, LOOT = 3;
// Where it holds its bundle, on its body: sitting, in both hands before it; on the move, in one, clear of the ground
const HELD = new THREE.Matrix4().makeTranslation(0, 0.03, 0.15), CARRIED = new THREE.Matrix4().makeTranslation(0.075, 0.055, 0.16);

export class Sea3D {
  constructor(group, mat) {
    const mk = (geo, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.userData.shared = true; group.add(m); return m; };
    this.m = [mk(fishGeo(), CAP.fish), mk(dolphinGeo(), CAP.dolphin), mk(monkeyGeo(), CAP.monkey), mk(bundleGeo(), CAP.monkey)];
    this.n = [0, 0, 0, 0];
  }
  has(kind) { return IDX[kind] !== undefined; }
  begin() { this.n.fill(0); }
  // One of them (x: its x nearest the player; d: how far)
  put(a, x, d, view, scene) {
    const i = IDX[a.kind];
    if (d > CULL[a.kind] || this.n[i] >= CAP[a.kind]) return;
    const live = d < MOVE;
    if (a.kind === 'monkey') {
      const sit = a.st === 'sit' || a.st === 'beg', gait = live && !sit ? Math.abs(Math.sin(a.ph)) * 0.03 : 0;
      P.set(x, view.groundY(scene, x, a.y) + a.z + gait, a.y); E.set(sit ? -0.85 : -a.pitch, a.yaw, 0); S.set(a.sz, a.sz, a.sz);
    } else {
      const wag = live ? Math.sin(a.ph) * (a.kind === 'fish' ? 0.18 : 0.04) : 0;
      P.set(x, WATER_Y + a.z, a.y); E.set(-a.pitch + (a.kind === 'dolphin' ? wag : 0), a.yaw + (a.kind === 'fish' ? wag : 0), 0); S.set(a.sz, a.sz, a.sz);
    }
    Q.setFromEuler(E);
    this.m[i].setMatrixAt(this.n[i]++, M.compose(P, Q, S));
    if (a.carry) this.m[LOOT].setMatrixAt(this.n[LOOT]++, W.multiplyMatrices(M, a.st === 'sit' ? HELD : CARRIED));   // (a monkey with what it stole: sealife.js)
  }
  end() { for (let i = 0; i < this.m.length; i++) { this.m[i].count = this.n[i]; this.m[i].instanceMatrix.needsUpdate = true; } }
  clear() { for (const m of this.m) m.count = 0; }
}
