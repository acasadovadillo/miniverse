// What of a car lift moves (workshop.js, the lifts near the player): its two carriages up the posts and the four swing arms with
// their rubber pads, at the height the lift is at and swung where workshop.js armsTo says (folded along the posts, or in under
// a vehicle's sills). The rest of it, posts, beam, power unit and the lane on the floor, is the chunk's (garage3d.js carLift).
// A group of ten boxes of one shared geometry per lift near (none built until a lift is near); each frame only where it is
// drawn (round the planet's seam), and its parts placed again only when the lift changed (L.ver). No allocation each frame.
import * as THREE from 'three';
import { modelMat } from './models.js';
import { LIFT } from './garage3d.js';
import { nearX } from '../world/planet.js';

const CARRIAGE = [0.12, 0.62, 0.36];   // m: across, up, along (each one round its post's inner face)
const ARM_W = 0.1, PAD = [0.15, LIFT.pad, 0.15];

export class LiftView {
  constructor(view) { this.view = view; this.pool = []; this.geo = null; }
  update(game, scene) {
    const W = game.workshop, list = scene === game.world && W && !W.off ? W.near : null, me = game.player, n = list ? list.length : 0;
    for (let i = 0; i < this.pool.length; i++) {
      const G = this.pool[i], L = i < n ? list[i] : null;
      G.visible = !!L;
      if (L && G.userData.L !== L) { G.userData.L = L; G.userData.ver = -1; }
    }
    for (let i = 0; i < n; i++) {
      const L = list[i], G = this.pool[i] || this.make(i), o = L.o;
      G.visible = true;
      if (G.userData.L !== L) { G.userData.L = L; G.userData.ver = -1; }
      G.position.set(nearX(o.x, me?.x ?? o.x), G.userData.ver === L.ver ? G.position.y : this.view.groundY(scene, o.x, o.y), o.y);
      G.rotation.y = o.yaw ?? 0;
      if (G.userData.ver !== L.ver) { G.userData.ver = L.ver; this.pose(G, L); }
    }
  }
  make(i) {
    this.geo ||= new THREE.BoxGeometry(1, 1, 1);
    const G = new THREE.Group(), steel = modelMat('steel'), iron = modelMat('iron'), rubber = modelMat('soot');
    const box = m => { const b = new THREE.Mesh(this.geo, m); b.castShadow = true; b.receiveShadow = true; G.add(b); return b; };
    G.userData = { L: null, ver: -1, carriages: [box(steel), box(steel)], arms: [0, 1, 2, 3].map(() => box(iron)), pads: [0, 1, 2, 3].map(() => box(rubber)) };
    this.view.scene.add(G);
    this.pool[i] = G;
    return G;
  }
  // The parts where the lift L has them now (its frame: x across, z along, y up from its floor)
  pose(G, L) {
    const { carriages, arms, pads } = G.userData, h = Math.max(0, L.h), y0 = LIFT.arm0 + h, A = L.arms;
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1, c = carriages[s];
      c.scale.set(CARRIAGE[0], CARRIAGE[1], CARRIAGE[2]);
      c.position.set(side * (LIFT.x - LIFT.post - CARRIAGE[0] / 2), y0 - 0.06 + CARRIAGE[1] / 2, 0);
    }
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1, end = i % 2 ? 1 : -1, ang = A[i * 2], len = A[i * 2 + 1] || LIFT.fold, px = side * LIFT.pivotX, pz = end * LIFT.pivotZ;
      const dx = Math.sin(ang), dz = Math.cos(ang), a = arms[i], p = pads[i];
      a.scale.set(ARM_W, LIFT.armT, len);
      a.rotation.y = ang;
      a.position.set(px + dx * len / 2, y0 + LIFT.armT / 2, pz + dz * len / 2);
      p.scale.set(PAD[0], PAD[1], PAD[2]);
      p.rotation.y = ang;
      p.position.set(px + dx * (len - 0.04), y0 + LIFT.armT + PAD[1] / 2, pz + dz * (len - 0.04));
    }
  }
}
