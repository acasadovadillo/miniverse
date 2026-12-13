// The pennants that mark the stunt jumps (src/jumps.js): the buildable pennant (places3d.js KIT.pennant), one beside each edge
// near the player. Made when first needed, then only shown or hidden and set on the ground; never more than the places there are
import * as THREE from 'three';
import { getModel, modelMat } from './models.js';

function pennant() {
  const g = new THREE.Group(), m = getModel('pennant');
  if (m) for (const [key, B] of m.parts) { const o = new THREE.Mesh(B.geometry(), modelMat(key)); o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}
export class JumpMarks {
  constructor(view) { this.view = view; this.marks = new Map(); }
  // list: [{ id, x, y, yaw }], those to show now; scene: the world
  sync(list, scene) {
    const want = new Set();
    for (const q of list) {
      want.add(q.id);
      let o = this.marks.get(q.id);
      if (!o) { o = pennant(); this.view.scene.add(o); this.marks.set(q.id, o); }
      o.position.set(q.x, this.view.groundY(scene, q.x, q.y), q.y);
      o.rotation.y = q.yaw;
      o.visible = true;
    }
    for (const [id, o] of this.marks) if (!want.has(id)) o.visible = false;
  }
}
