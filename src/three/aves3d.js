// The larger birds of src/aves2.js (eagles, parrots, herons, vultures) and src/small3.js (storks, mallards), drawn as
// three/fauna3d.js draws the rest: one instanced mesh per shape (standing, flying, and a wing on each side), their shapes from
// three/critters3d.js with the shared paint. A parrot is a scarlet macaw or an amazon; a mallard, he or she.
// What an eagle carries off (aves2.js load: a rabbit or a fish) hangs from its claws, the same shapes as the live ones'.
// LOD: past CULL not drawn; past FLAP the wings hold still. Matrices composed in reused objects: no allocation per frame.
import * as THREE from 'three';
import { critter } from './critters3d.js';
import { waterY } from '../world/rivers.js';

const FLAP = 45;
// cap: the most drawn; cull: how far (m); looks: per variant its shapes [standing, flying, wing] and its shoulder (x, y, z);
// up: the height of its middle over its feet, where the flying shape has its own at its middle; feed: another shape while it feeds
const BIRDS = {
  eagle: { cap: 4, cull: 280, looks: [[null, 'eagle', 'eagle_wing', 0.075, 0.025, 0.09]] },
  parrot: { cap: 24, cull: 80, looks: [['macaw', 'macaw_fly', 'macaw_wing', 0.036, 0.145, 0.06], ['amazon', 'amazon_fly', 'amazon_wing', 0.026, 0.094, 0.04]] },
  heron: { cap: 2, cull: 120, up: 0.55, looks: [['heron', 'heron_fly', 'heron_wing', 0.05, 0.03, 0.06]] },
  vulture: { cap: 6, cull: 300, looks: [['vulture', 'vulture_fly', 'vulture_wing', 0.09, 0.045, 0.10]] },
  stork: { cap: 4, cull: 140, up: 0.62, feed: 'stork_feed', looks: [['stork', 'stork_fly', 'stork_wing', 0.065, 0.035, 0.07]] },
  duck: { cap: 10, cull: 110, looks: [['duck', 'duck_fly', 'duck_wing', 0.045, 0.03, 0.05], ['duck_hen', 'duck_hen_fly', 'duck_wing', 0.045, 0.03, 0.05]] },
};
const M = new THREE.Matrix4(), W = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), EW = new THREE.Euler(0, 0, 0, 'YXZ'), SH = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
// The prey in an eagle's claws: how it hangs under the bird (its back in the claws, limp, nose down; a fish head first, a good
// one: twice those of the schools)
const PREY_FAR = 160;
const HANG = { rabbit: new THREE.Matrix4().compose(new THREE.Vector3(0, -0.32, -0.12), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.35, 0, 0)), new THREE.Vector3(1, 1, 1)),
  fish: new THREE.Matrix4().compose(new THREE.Vector3(0, -0.17, -0.1), new THREE.Quaternion().setFromEuler(new THREE.Euler(0.1, 0, 0)), new THREE.Vector3(2.2, 2.2, 2.2)) };

export class Aves3D {
  constructor(group, mat) {
    this.group = group; this.mat = mat; this.m = []; this.n = []; this.of = new Map();   // (of: a kind's meshes, made the first time one is seen)
  }
  mesh(name, n, left = false) {
    const m = new THREE.InstancedMesh(critter(name, left), this.mat, n);
    m.count = 0; m.frustumCulled = false; m.userData.shared = true; this.group.add(m);
    this.n.push(0);
    return this.m.push(m) - 1;
  }
  // The meshes (their places in m) of a kind: per variant { stand, fly, right, left }, and feed
  look(kind, v) {
    let o = this.of.get(kind);
    if (!o) {
      const B = BIRDS[kind];
      o = B.looks.map(([stand, fly, w]) => ({ stand: stand ? this.mesh(stand, B.cap) : -1, fly: this.mesh(fly, B.cap), right: this.mesh(w, B.cap), left: this.mesh(w, B.cap, true), feed: -1 }));
      if (B.feed) o[0].feed = this.mesh(B.feed, B.cap);
      this.of.set(kind, o);
    }
    return o[v];
  }
  prey(kind) { let i = this.of.get('>' + kind); if (i === undefined) this.of.set('>' + kind, i = this.mesh(kind, BIRDS.eagle.cap)); return i; }
  has(kind) { return BIRDS[kind] !== undefined; }
  begin() { this.n.fill(0); }
  add(i, matrix) { if (this.n[i] < this.m[i].instanceMatrix.count) this.m[i].setMatrixAt(this.n[i]++, matrix); }
  // One bird (x: its x nearest the player; d: how far)
  put(a, x, d, view, scene) {
    const k = a.kind, B = BIRDS[k];
    if (d > B.cull) return;
    const v = a.sp ? 1 : 0, S = B.looks[v], L = this.look(k, v), high = k === 'eagle' || k === 'vulture', flying = k === 'eagle' || (k === 'vulture' ? a.st !== 'feed' : k === 'parrot' ? a.st !== 'sit' : a.st === 'fly');
    const ground = k === 'duck' ? waterY(a.x, a.y) : view.groundY(scene, x, a.y);
    // (an eagle or a vulture keeps to its own smoothed height over the hills; near the ground, the ground's own)
    let y = ground + a.z;
    if (high && flying) y = Math.max(ground + 0.15, y + Math.min(1, a.z / 8) * (a.base - ground));
    else if (high) y = ground;
    else if (flying && B.up) y += B.up;
    P.set(x, y, a.y); E.set(flying || high ? -a.pitch : k === 'duck' ? a.neck * 1.35 + (d < FLAP ? Math.sin(a.ph * 0.9) * 0.02 : 0) : k === 'stork' ? 0 : a.neck * 0.45, a.yaw, a.roll || 0);
    if (k === 'duck' && !flying && a.neck > 0.01) P.y -= a.neck * 0.03;   // (tail up, its head under)
    M.compose(P, Q.setFromEuler(E), ONE);
    if (!flying) { this.add(L.feed >= 0 && a.neck > 0.5 ? L.feed : L.stand, M); return; }
    this.add(L.fly, M);
    if (k === 'eagle' && a.load && d < PREY_FAR && HANG[a.load]) this.add(this.prey(a.load), W.multiplyMatrices(M, HANG[a.load]));
    // (the beat: an eagle and a vulture mostly hold their wings out, a little raised)
    const still = d > FLAP || (high && !a.flap), sweep = k === 'eagle' ? a.sweep : 0;
    const beat = still ? (high ? 0.1 - sweep * 0.15 : 0.1) : Math.sin(a.wing) * (k === 'eagle' ? 0.55 : k === 'vulture' ? 0.4 : k === 'parrot' || k === 'duck' ? 0.85 : 0.55) + 0.1;
    for (let s = 1; s >= -1; s -= 2) {
      SH.set(s * S[3], S[4], S[5]); EW.set(0, s * sweep * 0.9, s * beat);
      W.compose(SH, Q.setFromEuler(EW), ONE).premultiply(M);
      this.add(s > 0 ? L.right : L.left, W);
    }
  }
  end() { for (let i = 0; i < this.m.length; i++) { this.m[i].count = this.n[i]; if (this.n[i]) this.m[i].instanceMatrix.needsUpdate = true; } }
  clear() { for (const m of this.m) m.count = 0; }
}
