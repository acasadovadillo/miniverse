// The lasso seen (lasso.js): the noose flying from the casting hand in an arc to the animal's neck or to where it falls, with
// its rope behind it; missed, lying on the ground and pulled back to the hand. And the noose drawn tight round the neck of
// what is held with it: a wild horse being worked on the rope (wildhorses.js; its rope is lunge3d.js), a farm animal led or
// tied (its rope is reins3d.js, to the neck). One tube and a few rings whose points are written each frame (nothing is
// allocated); none in sight, nothing is done
import * as THREE from 'three';
import { nearX, dxOf } from '../world/planet.js';
import { Cord, neckPoint, handAt } from './reins3d.js';

const ROPE = { r: 0.0105, n: 22, sides: 5 }, RINGS = 6, FAR = 40;   // (n: at most reins3d's, whose points Cord.lay shares)
// The noose round the neck, m (at the model's own size): the horse's, its neck's (animals.js u.neckR)
const NECK_R = { vaca: 0.2, oveja: 0.125, cabra: 0.1, cerdo: 0.17, caballo: 0.19 };
const OPEN = 0.36, SHUT = 0.14;   // the noose open as it flies, and pulled shut on the ground
const BACK = 0.5;                 // s it is pulled back after a miss (lasso.js LASSO.BACK)
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), E = new THREE.Vector3(), M = new THREE.Vector3();
const AX = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), Q = new THREE.Quaternion();
const CT = new THREE.Vector3();
const ease = s => s * s * (3 - 2 * s);
// The noose shut round a neck (k: the neck's scale in the world, neckPoint)
const neckR = (a, m, k) => { const u = m.root.userData; return (a.def?.ride && u.neckR ? u.neckR + 0.012 : NECK_R[a.type] || 0.15) * k; };
// The control point of the rope's curve from a to e: so that it passes half way along the noose's arc behind it (k: how far
// the noose is on its way, H: the arc's height)
function ctrl(a, e, k, H) {
  const h = k * 0.5, mx = (a.x + e.x) / 2, mz = (a.z + e.z) / 2, my = (a.y + e.y) / 2 + H * 4 * h * (1 - h) * 0.6;
  return CT.set(2 * mx - (a.x + e.x) / 2, 2 * my - (a.y + e.y) / 2, 2 * mz - (a.z + e.z) / 2);
}

export class LassoView {
  constructor(fx) { this.fx = fx; this.view = fx.view; this.cord = null; this.loop = null; this.rings = []; this.n = 0; this.on = false; }
  mat() {
    return (this.m ||= new THREE.MeshStandardMaterial({ color: '#b39463', roughness: 0.95, vertexColors: true }));
  }
  ringMesh() {
    this.geo ||= (() => { const g = new THREE.TorusGeometry(1, 0.06, 5, 22); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.9), 3)); return g; })();
    const o = new THREE.Mesh(this.geo, this.mat());
    o.visible = false; o.castShadow = false; o.userData.shared = true; o.frustumCulled = false;
    this.fx.group.add(o);
    return o;
  }
  update(game, scene, playing) {
    const L = game.wildhorses?.lasso, p = game.player, X = this.view.actors;
    let flying = false;
    this.n = 0;
    if (playing && L && !L.off && p && scene === game.world && !this.view.cave && X) {
      if (L.fly) flying = this.flight(game, scene, L.fly, p, X);
      this.held(game, p, X);
    } else if (!this.on) return;
    this.on = flying || this.n > 0;
    if (!flying) { if (this.cord) this.cord.mesh.visible = false; if (this.loop) this.loop.visible = false; }
    for (let i = this.n; i < this.rings.length; i++) this.rings[i].visible = false;
  }
  // The throw on its way (F: lasso.fly)
  flight(game, scene, F, p, X) {
    const P = X.player?.person, gy = (x, y) => this.view.groundY(scene, x, y);
    if (!handAt(P, P?.toolArm || 0, A)) A.set(p.x, gy(p.x, p.y) + 1.3, p.y);   // (no bones: about where the hand is)
    if (!this.cord) { this.cord = new Cord(this.mat(), 1, ROPE, (i, j) => 0.8 + 0.25 * (((i + j * 2) % 5) / 4)); this.cord.mesh.frustumCulled = false; this.cord.mesh.castShadow = false; this.fx.group.add(this.cord.mesh); this.loop = this.ringMesh(); }   // (its arc rises over the sphere Cord gives it)
    const loop = this.loop, a = F.a, m = a && X.models.get(a);
    let r = OPEN, s;
    if (F.back < 0) {
      // Out: towards the neck (hit) or where it falls
      s = Math.min(1, F.t / F.dur);
      let k = 0;
      if (F.hit && m?.root.visible && (k = neckPoint(m, B, AX))) r = neckR(a, m, k);
      else if (F.hit) { B.set(nearX(a.x, p.x), gy(a.x, a.y) + 1.1, a.y); AX.copy(UP); r = 0.18; }
      else { B.set(nearX(F.mx, p.x), gy(F.mx, F.my) + 0.03, F.my); AX.copy(UP); }
      const H = 0.45 + 0.05 * Math.min(F.d, 14), e = ease(s);
      C.lerpVectors(A, B, e); C.y += H * 4 * e * (1 - e);
      // (the noose opens as it leaves the hand, flat and a little tipped up at the front; over the last of it, round the neck)
      const close = F.hit ? Math.max(0, (s - 0.8) / 0.2) : 0, open = Math.min(1, s * 5);
      const rr = (0.1 + (OPEN - 0.1) * open) * (1 - close) + r * close;
      M.subVectors(B, A).setY(0).normalize();
      E.copy(UP).addScaledVector(M, -0.35 * (1 - close)).normalize();
      if (close > 0) E.lerp(AX, close).normalize();
      loop.position.copy(C); loop.quaternion.setFromUnitVectors(Z, E); loop.scale.setScalar(rr); loop.visible = true;
      // (the rope from the hand to the noose's near side, along the arc behind it: through its point half way)
      E.copy(C).addScaledVector(M, -rr * (1 - close));
      this.cord.lay(0, A, E, 0, -1e9, ctrl(A, E, e, H));
      this.cord.done();
      return true;
    }
    // Missed: on the ground, pulled back to the feet, the noose closing; the rope from the hand, slack along the ground
    s = ease(Math.min(1, F.back / BACK));
    const fx = nearX(F.mx, p.x), dx = fx - p.x, dy = F.my - p.y, d = Math.hypot(dx, dy) || 1, tx = p.x + dx / d * 0.7, ty = p.y + dy / d * 0.7;
    const x = fx + (tx - fx) * s, y = F.my + (ty - F.my) * s, g = gy(x, y);
    C.set(x, g + 0.03, y);
    loop.position.copy(C); loop.quaternion.setFromUnitVectors(Z, UP); loop.scale.setScalar(OPEN + (SHUT - OPEN) * s); loop.visible = true;
    E.set(x - dx / d * loop.scale.x, g + 0.03, y - dy / d * loop.scale.x);
    this.cord.lay(0, A, E, A.distanceTo(E) * 1.25 + 0.4, Math.min(g, gy(p.x, p.y)) + 0.02);
    this.cord.done();
    return true;
  }
  // The noose round the necks of what the lasso holds now
  held(game, p, X) {
    const T = game.wildhorses?.tame;
    if (T && T.rope === 'lasso') this.ring(T.a, X);
    for (const a of game.ranch?.animals || []) {
      if (this.n >= RINGS) break;
      if ((!a.lead && !a.tie) || a.def.ride || !NECK_R[a.type] || Math.abs(dxOf(a.x, p.x)) > FAR || Math.abs(a.y - p.y) > FAR) continue;
      this.ring(a, X);
    }
  }
  ring(a, X) {
    const m = X.models.get(a);
    if (!m?.root.visible) return;
    const k = neckPoint(m, B, AX);
    if (!k) return;
    const r = neckR(a, m, k), o =this.rings[this.n] || (this.rings[this.n] = this.ringMesh());
    this.n++;
    o.position.copy(B); o.quaternion.setFromUnitVectors(Z, AX); o.scale.setScalar(r); o.visible = true;
  }
}
