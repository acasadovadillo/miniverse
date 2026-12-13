// The rope while you tame a wild horse on it (wildhorses.js): from your hand to its head, sagging less the harder it pulls
import * as THREE from 'three';
import { dxOf } from '../world/planet.js';

const N = 14;
export class LungeView {
  constructor(view) { this.view = view; this.line = null; }
  update(game, scene) {
    const T = game.wildhorses?.tame, p = game.player;
    if (!T || !p || scene !== game.world) { if (this.line) this.line.visible = false; return; }
    if (!this.line) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
      this.line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xcdb88e }));
      this.line.frustumCulled = false;
      this.view.scene.add(this.line);
    }
    const a = T.a, d = a.dir || [1, 0], k = Math.hypot(d[0], d[1]) || 1;
    const ax = p.x + dxOf(a.x, p.x) + d[0] / k * 1.05, ay = a.y + d[1] / k * 1.05;
    const y0 = this.view.groundY(scene, p.x, p.y) + 1.05, y1 = this.view.groundY(scene, a.x, a.y) + 1.45;
    const sag = 0.75 * (1 - Math.min(1, Math.abs(T.pull))) + 0.1, P = this.line.geometry.attributes.position;
    for (let i = 0; i < N; i++) {
      const s = i / (N - 1);
      P.setXYZ(i, p.x + (ax - p.x) * s, y0 + (y1 - y0) * s - sag * 4 * s * (1 - s), p.y + (ay - p.y) * s);
    }
    P.needsUpdate = true;
    this.line.visible = true;
  }
}
