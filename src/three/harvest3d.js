// The harvest festival's dressing drawn (harvestdeco.js says what goes where; three/places3d.js has the models, the same as
// the pieces one builds): all of it merged by material, a mesh for each (a dozen draws for the whole village), made when the
// festival starts or what is built round the plaza changes, and shown only in the world near the plaza. Between the garland
// posts, the long swags (places3d.js harvest_swag) from top to top. Nothing moves: no work a frame but a distance
import * as THREE from 'three';
import { getModel, modelMat } from './models.js';
import { addB, HARVEST_POST } from './places3d.js';
import { Builder } from './geo.js';
import { harvestLayout, harvestOff } from '../harvestdeco.js';
import { PLAZA } from '../world/village.js';

const FAR = 95, CHECK = 4;
// (what addB fills: the parts of a model, by material)
class Bag { constructor() { this.parts = new Map(); } B(k) { let b = this.parts.get(k); if (!b) this.parts.set(k, (b = new Builder())); return b; } }
const UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);

export class HarvestView {
  constructor(view) { this.view = view; this.group = null; this.sig = ''; this.check = 0; }
  build(scene, L) {
    const bag = new Bag(), gy = (x, y) => this.view.groundY(scene, x, y), M = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion();
    const add = (name, x, y, z, yaw) => {
      const m = getModel(name);
      if (!m) return;
      M.compose(P.set(x, y, z), Q.setFromAxisAngle(UP, yaw), ONE);
      for (const [key, B] of m.parts) if (B.pos.length) addB(bag, key, B, M);
    };
    for (const it of L.items) add(it.name, it.x, gy(it.x, it.y) + it.up, it.y, it.yaw);
    // (a swag along +x from post i's top, turned towards post j's)
    for (const [i, j] of L.swags) {
      const [x0, y0] = L.posts[i], [x1, y1] = L.posts[j], h0 = gy(x0, y0) + HARVEST_POST - 0.1, h1 = gy(x1, y1) + HARVEST_POST - 0.1;
      add(`harvest_swag:${Math.round(Math.hypot(x1 - x0, y1 - y0) * 10) / 10}:${Math.round((h1 - h0) * 20) / 20}:${i + 1}`, x0, h0, y0, Math.atan2(-(y1 - y0), x1 - x0));
    }
    const g = new THREE.Group();
    g.name = 'harvest';
    for (const [key, B] of bag.parts) {
      if (!B.pos.length) continue;
      const o = new THREE.Mesh(B.geometry(), modelMat(key));
      o.castShadow = o.receiveShadow = true;
      o.matrixAutoUpdate = false;
      g.add(o);
    }
    return g;
  }
  drop() {
    if (!this.group) return;
    this.view.scene.remove(this.group);
    for (const o of this.group.children) o.geometry.dispose();
    this.group = null; this.sig = '';
  }
  // (festive3d.js, every frame): on, the harvest is today
  update(game, scene, dt, on) {
    if (!on || harvestOff()) { this.drop(); return; }
    const p = game.player, near = !!p && scene === game.world && Math.hypot(p.x - PLAZA.x, p.y - PLAZA.y) < FAR;
    if (!near) { if (this.group) this.group.visible = false; return; }
    if ((this.check -= dt) <= 0 || !this.group) {
      this.check = CHECK;
      const L = harvestLayout(scene);
      if (!this.group || L.sig !== this.sig) { this.drop(); this.group = this.build(scene, L); this.sig = L.sig; this.view.scene.add(this.group); }
    }
    this.group.visible = true;
  }
}
