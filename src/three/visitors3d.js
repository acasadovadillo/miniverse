// The birds that come down to the garden (src/visitors.js): sparrows, blackbirds and crows. One shape each (body, head and
// wing, merged and painted by vertex: the shared paint of tints.js, no program of their own), made the first time one is seen;
// folded on the ground, where they peck and hop, and beating in the air. At most a handful, near the player only.
import * as THREE from 'three';
import { tintMats } from './tints.js';
import { critter } from './critters3d.js';
import { nearX } from '../world/planet.js';

// From bill to tail (m); the shapes are three/critters3d.js's (modelled 0.78 long, scaled here)
const SIZE = { sparrow: 0.2, blackbird: 0.28, crow: 0.5 };

export function birdModel(kind) {
  const mat = tintMats().paint, root = new THREE.Group(), tilt = new THREE.Group(), mesh = (piece, parent, left) => { const o = new THREE.Mesh(critter(`${kind}_${piece}`, left), mat); o.userData.shared = true; parent.add(o); return o; };
  root.add(tilt); tilt.position.y = 0.36;
  mesh('body', tilt);
  const legs = mesh('legs', root); legs.position.y = 0.36;
  const folded = mesh('folded', tilt), head = new THREE.Group(), wings = [1, -1].map(s => { const w = new THREE.Group(); w.position.set(s * 0.09, 0.08, 0.10); mesh('wing', w, s < 0); tilt.add(w); return w; });
  head.position.set(0, 0.17, 0.24); tilt.add(head); mesh('head', head);
  root.scale.setScalar(SIZE[kind] / 0.78);
  root.userData = { tilt, legs, folded, head, wings };
  return root;
}
// How it stands or flies: st 'down' | 'hop' | 'in' | 'out'; peck: seconds on the ground; wing: the beat's phase
export function poseBird(root, st, peck, wing, glide = 0) {
  const u = root.userData, fly = st === 'in' || st === 'out';
  for (const w of u.wings) w.visible = fly;
  u.folded.visible = u.legs.visible = !fly;
  if (fly) {
    const a = Math.sin(wing) * 0.95 * (1 - glide * 0.7) + 0.15;
    u.wings[0].rotation.z = a; u.wings[1].rotation.z = -a;
    u.tilt.rotation.x = st === 'out' ? -0.35 : 0.1 - glide * 0.5; u.head.rotation.x = 0.1;
    return;
  }
  // (three or four quick pecks, then up, looking round)
  const c = peck % 3.4, down = st === 'hop' ? 0 : c < 1.5 ? Math.max(0, Math.sin(c * Math.PI * 4.2)) * 0.85 + 0.15 : 0;
  u.tilt.rotation.x = 0.12 + down * 0.75; u.head.rotation.x = down * 0.7 - 0.1; u.head.rotation.y = down > 0.1 ? 0 : Math.sin(Math.floor(peck * 1.6) * 2.4) * 0.8;
}

export class VisitorsView {
  constructor(view) { this.view = view; this.group = new THREE.Group(); view.scene.add(this.group); this.models = new Map(); }
  update(game, scene) {
    const V = game.visitors, list = V && scene === game.world ? V.birds : null;
    if (!list?.length) { if (this.models.size) { for (const m of this.models.values()) this.group.remove(m); this.models.clear(); } return; }
    for (const [id, m] of this.models) if (!list.some(b => b.id === id)) { this.group.remove(m); this.models.delete(id); }
    for (const b of list) {
      let m = this.models.get(b.id);
      if (!m) { m = birdModel(b.kind); this.models.set(b.id, m); this.group.add(m); }
      const x = game.player ? nearX(b.x, game.player.x) : b.x;
      m.visible = b.st !== 'in' || b.t > 0;
      m.position.set(x, this.view.groundY(scene, x, b.y) + b.z + 0.05 * (b.st === 'down' ? 1 : 0), b.y);
      m.rotation.y = b.yaw;
      poseBird(m, b.st, b.peck, b.wing, b.st === 'in' ? Math.max(0, Math.min(1, b.t / 1.9)) : 0);
    }
  }
}
