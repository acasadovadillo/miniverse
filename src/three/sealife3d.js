// The fish, dolphins and monkeys of src/sealife.js, drawn as three/fauna3d.js draws the rest: one instanced mesh per shape,
// vertex-painted with the shared paint. A fish (a small silvery one, dark-backed, some 15-20 cm) a hand under the water's
// top; a bottlenose dolphin (some 2.4 m, grey, a paler belly, its fin and flukes) under the top, breathing and leaping; a
// capuchin monkey (brown, a cream face and shoulders, a long tail) on all fours, upright on a trunk or sitting in a crown.
// LOD: past CULL not drawn; past MOVE no tail beat nor gait. Matrices composed in reused objects: no allocation per frame.
import * as THREE from 'three';
import { mergeParts, paint } from './geo.js';
import { critter } from './critters3d.js';
import { WATER_Y } from '../world/biomes.js';

const CAP = { fish: 24, dolphin: 6, monkey: 8 }, CULL = { fish: 35, dolphin: 320, monkey: 80 }, MOVE = 40;
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
const ball = (c, ...p) => paint(at(new THREE.SphereGeometry(1, 10, 8), ...p), c);
const stick = (c, r, h, ...p) => paint(at(new THREE.CylinderGeometry(r, r * 0.8, h, 5), ...p), c);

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
    this.m = [mk(critter('fish'), CAP.fish), mk(critter('dolphin'), CAP.dolphin), mk(critter('monkey'), CAP.monkey), mk(bundleGeo(), CAP.monkey)];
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
