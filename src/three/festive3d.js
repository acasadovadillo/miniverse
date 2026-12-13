// The winter lights of the plaza (festivals.js): strings of coloured bulbs hung between thin poles round the plaza, while
// the festival lasts and the player is in the world near it. One group, made once; the bulbs twinkle slowly. And on the
// harvest, the plaza's dressing (three/harvest3d.js, which this drives)
import * as THREE from 'three';
import { festivalOn } from '../festivals.js';
import { WALK_NODES, FOUNTAIN } from '../world/village.js';
import { HarvestView } from './harvest3d.js';

const FAR = 90, HIGH = 3.1, SAG = 0.55, EVERY = 0.45;
const COLORS = [0xffd27a, 0xff5a4a, 0x6ad86a, 0x5aa8ff, 0xffa8e0];

export class FestiveView {
  constructor(view) { this.view = view; this.group = null; this.t = 0; this.check = 0; this.on = false; this.harvestOn = false; this.harvest = new HarvestView(view); }
  make(scene) {
    const g = new THREE.Group(), [px, py] = WALK_NODES.plaza, fx = FOUNTAIN.x, fy = FOUNTAIN.y;
    // (the poles: round the plaza and the fountain)
    const P = [[px - 4, py - 1.6], [px + 5.4, py - 1.6], [fx + 3.8, fy + 0.4], [fx - 4.6, fy + 0.4]];
    const pole = new THREE.CylinderGeometry(0.05, 0.06, HIGH, 6), wood = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 });
    const yAt = (x, y) => this.view.groundY(scene, x, y);
    for (const [x, y] of P) { const m = new THREE.Mesh(pole, wood); m.position.set(x, yAt(x, y) + HIGH / 2, y); m.castShadow = true; g.add(m); }
    // (the strings: round the four and across)
    const pairs = [[0, 1], [1, 2], [2, 3], [3, 0], [0, 2]], pts = [];
    const wire = new THREE.LineBasicMaterial({ color: 0x2a2a2a });
    for (const [a, b] of pairs) {
      const [x0, y0] = P[a], [x1, y1] = P[b], h0 = yAt(x0, y0) + HIGH - 0.05, h1 = yAt(x1, y1) + HIGH - 0.05, L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / EVERY));
      const line = [];
      for (let i = 0; i <= n; i++) { const k = i / n, h = h0 + (h1 - h0) * k - SAG * 4 * k * (1 - k); line.push(new THREE.Vector3(x0 + (x1 - x0) * k, h, y0 + (y1 - y0) * k)); if (i > 0 && i < n) pts.push([x0 + (x1 - x0) * k, h - 0.06, y0 + (y1 - y0) * k]); }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(line), wire));
    }
    const bulb = new THREE.SphereGeometry(0.06, 8, 6), mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const I = new THREE.InstancedMesh(bulb, mat, pts.length), M = new THREE.Matrix4(), C = new THREE.Color();
    pts.forEach(([x, y, z], i) => { M.makeTranslation(x, y, z); I.setMatrixAt(i, M); I.setColorAt(i, C.setHex(COLORS[i % COLORS.length])); });
    I.instanceColor.needsUpdate = true;
    g.add(I);
    this.bulbs = I; this.n = pts.length;
    return g;
  }
  update(game, scene, dt) {
    const p = game.player;
    if ((this.check -= dt) <= 0) { this.check = 5; const id = festivalOn()?.id; this.on = id === 'lights'; this.harvestOn = id === 'harvest'; }
    this.harvest.update(game, scene, dt, this.harvestOn);
    const show = this.on && !!p && scene === game.world && Math.hypot(p.x - WALK_NODES.plaza[0], p.y - WALK_NODES.plaza[1]) < FAR;
    if (!show) { if (this.group) this.group.visible = false; return; }
    if (!this.group) { this.group = this.make(scene); this.view.scene.add(this.group); }
    this.group.visible = true;
    // (a slow twinkle: a few bulbs dim and come back)
    if ((this.t += dt) > 0.6 && this.bulbs) {
      this.t = 0;
      const C = new THREE.Color();
      for (let k = 0; k < 4; k++) { const i = Math.floor(Math.random() * this.n), c = COLORS[i % COLORS.length]; C.setHex(c).multiplyScalar(Math.random() < 0.5 ? 0.35 : 1); this.bulbs.setColorAt(i, C); }
      this.bulbs.instanceColor.needsUpdate = true;
    }
  }
}
