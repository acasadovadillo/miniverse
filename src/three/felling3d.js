// A tree being felled, as it is seen (src/felling.js says how it goes): from the first blow the tree is taken out of its block's
// shared meshes (hidden there) and drawn apart, the same pieces, so that its trunk can be cut and it can be turned. The notch: its
// bark is not painted inside a wedge (a line in the bark's shader), and the two faces of the wedge are drawn in pale wood. When
// it goes, the trunk is cut at the notch's height (the stump is already in its block, nature3d.js), its broken end is
// put on, and it all turns about the far edge of the stump. In the moving things' group (fx): its shadow goes each frame.
// Nothing is made while no tree is being cut
import * as THREE from 'three';
import { buildNatureChunk, trunkAt, cutTrunk, hideTree, nearFadeSet, releaseFadeSet, fadeMeshes, CUT_GEO, cutWood, NOTCH } from './nature3d.js';
import { CUT_H, CUT_K, LIE_S, GONE_S } from '../felling.js';
import { nearX, dxOf } from '../world/planet.js';

const TRUNKS = new Set(['trunk', 'trunkC', 'palmSeg']), AXIS = new THREE.Vector3(), POOL = new Map();

// The bark with its notch: base's material, with the wedge left out. uC the trunk's middle at the cut, uD towards the axe, uN how
// far from the middle its edge is (as much as the trunk's radius: none) and the trunk's radius
function notched(base) {
  const free = POOL.get(base)?.pop();
  if (free) return free;
  const m = base.clone(), prev = base.onBeforeCompile, key = base.customProgramCacheKey(), U = { uC: { value: new THREE.Vector3() }, uD: { value: new THREE.Vector2(1, 0) }, uN: { value: new THREE.Vector2(1, 1) } };
  m.onBeforeCompile = (sh, r) => {
    prev.call(base, sh, r);
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutP;')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vCutP = (instanceMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCutP; uniform vec3 uC; uniform vec2 uD, uN;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  { vec3 q = vCutP - uC; float w = dot(q.xz, uD) - uN.x;
    if (w > 0.0 && q.y < w * ${NOTCH.up.toFixed(2)} && q.y > -w * ${NOTCH.down.toFixed(2)} && dot(q.xz, q.xz) < uN.y * uN.y * 2.6) discard; }`);
  };
  m.customProgramCacheKey = () => key + ':notch';
  m.userData = { ...m.userData, U, base };
  return m;
}
const giveBack = m => { const b = m.userData.base; if (!POOL.has(b)) POOL.set(b, []); POOL.get(b).push(m); };

// The two faces of a notch in a trunk r thick whose edge is e from its middle, open towards +x: into the geometry's own arrays
const ARC = 9;
function wedgeGeo() {
  const g = new THREE.BufferGeometry(), idx = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ARC * 4 * 3), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ARC * 4 * 3), 3));
  for (const s of [0, 1]) for (let i = 0; i + 1 < ARC; i++) { const a = s * ARC * 2 + i * 2; if (s) idx.push(a, a + 1, a + 3, a, a + 3, a + 2); else idx.push(a, a + 3, a + 1, a, a + 2, a + 3); }
  g.setIndex(idx);
  return g;
}
function setWedge(g, r, e) {
  const P = g.attributes.position, C = g.attributes.color, R = r * 1.0, half = Math.acos(Math.max(-1, Math.min(1, e / R)));
  for (const s of [0, 1]) for (let i = 0; i < ARC; i++) {
    const a = -half + 2 * half * i / (ARC - 1), x = R * Math.cos(a), z = R * Math.sin(a), k = s ? NOTCH.up : -NOTCH.down, n = s * ARC * 2 + i * 2;
    P.setXYZ(n, e, 0, z); P.setXYZ(n + 1, Math.max(e, x), Math.max(0, x - e) * k, z);
    const t = 0.94 + 0.08 * ((i * 7 + s * 3) % 5) / 5;
    C.setXYZ(n, 0.62 * t, 0.4 * t, 0.2 * t); C.setXYZ(n + 1, 0.8 * t, 0.58 * t, 0.33 * t);   // (the heartwood, darker, at the bottom of the cut)
  }
  P.needsUpdate = C.needsUpdate = true;
  g.computeVertexNormals(); g.computeBoundingSphere();
}

export class FellingView {
  constructor(view) { this.view = view; this.shown = new Map(); }
  // The tree apart: { root (at its foot), turn (about the hinge), nat, trunks, T (its trunk at the cut) }
  make(o, scene) {
    const gy = (x, y) => this.view.groundY(scene, x, y), y0 = gy(o.x, o.y), season = scene.gen.here, nat = buildNatureChunk([o], season, () => y0, true);
    const T = trunkAt(o, season, CUT_H), root = new THREE.Group(), turn = new THREE.Group(), trunks = [];
    // (its pieces about its foot: the numbers small, and turned about it)
    for (const [im, i] of nat.owners.get(o.key) || []) { const A = im.instanceMatrix.array, B = im.userData.base; for (const L of [A, B]) { L[i * 16 + 12] -= o.x; L[i * 16 + 13] -= y0; L[i * 16 + 14] -= o.y; } }
    const seen = new Set();
    for (const [im, , type] of nat.owners.get(o.key) || []) { if (seen.has(im)) continue; seen.add(im); im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); if (TRUNKS.has(type)) trunks.push(im); }
    root.add(turn); turn.add(nat.group);
    const mats = new Map();
    for (const im of trunks) { let m = mats.get(im.material); if (!m) mats.set(im.material, (m = notched(im.material))); im.material = m; }
    const wedge = new THREE.Mesh(wedgeGeo(), cutWood()); wedge.position.set(T.x, CUT_H, T.z); wedge.receiveShadow = true; wedge.visible = false; turn.add(wedge);
    return { o, root, turn, nat, trunks, mats: [...mats.values()], wedge, T, y0, k: 0, rock: 0, hid: null, ready: false };
  }
  notch(R, k, nx, ny) {
    const r = R.T.r, e = r * (1 - 2 * CUT_K * Math.min(1, k));
    for (const m of R.mats) { const U = m.userData.U; U.uC.value.set(R.T.x, CUT_H, R.T.z); U.uD.value.set(nx, ny); U.uN.value.set(e, r); }
    setWedge(R.wedge.geometry, r, e);
    R.wedge.rotation.y = -Math.atan2(ny, nx); R.wedge.visible = true;
    R.k = k;
  }
  // The trunk cut through: the notch closed, the pieces under the cut taken away, and its broken end put on
  sever(R, f) {
    for (const im of R.trunks) im.material = im.userData.mat;
    R.mats.forEach(giveBack); R.mats = [];
    cutTrunk(R.nat, R.o.key, CUT_H + R.T.r * 0.9);
    R.wedge.visible = false;
    const end = new THREE.Mesh(CUT_GEO().end, cutWood()); end.userData.mat = cutWood(); end.castShadow = true; end.receiveShadow = true;
    end.position.set(R.T.x, CUT_H, R.T.z); end.scale.setScalar(R.T.r); end.rotation.y = -Math.atan2(f.ny, f.nx);
    R.nat.group.add(end);
    R.severed = true;
  }
  drop(key, R) {
    this.shown.delete(key);
    R.root.removeFromParent();
    if (R.set) { fadeMeshes(R.nat.group, R.set, false); releaseFadeSet(R.set); }
    R.mats.forEach(giveBack);
    R.wedge.geometry.dispose();
    R.nat.group.traverse(o => { if (o.isInstancedMesh) o.dispose(); });
    if (R.hid && R.ready) hideTree(R.hid, false);
    this.stale(R.o);
  }
  stale(o) { this.view.world.stale(false, [o.x - 4, o.y - 4, o.x + 4, o.y + 4]); }
  frame(game, scene, dt) {
    const F = game.felling;
    if (!F || (!this.shown.size && !F.cuts.size && !F.falls.length)) return;
    const p = game.player, on = scene === game.world && p, want = this.want ||= new Map();
    want.clear();
    if (on) {
      for (const [k, c] of F.cuts) if (Math.hypot(dxOf(c.o.x, p.x), c.o.y - p.y) < 60) want.set(k, c);
      for (const f of F.falls) want.set(f.o.key, f);
    }
    for (const [k, R] of this.shown) if (!want.has(k)) this.drop(k, R);
    for (const [k, c] of want) {
      let R = this.shown.get(k);
      const parts = this.view.world.natureParts(k);
      if (!R) {
        if (!parts && !c.phase) continue;
        this.shown.set(k, (R = this.make(c.o, scene)));
        this.notch(R, c.k ?? 1, c.phase ? c.nx : c.dx, c.phase ? c.ny : c.dy);
        this.view.fx.group.add(R.root); R.root.visible = false;
        // (the bark's shader with its notch, made the first time a tree is cut: until it is there, the tree as it was)
        const show = () => { R.ready = true; R.root.visible = true; };
        this.view.gate ? this.view.gate(R.root, show) : show();
      }
      R.root.position.set(nearX(c.o.x, p.x), R.y0, c.o.y);
      if (R.ready && parts !== R.hid) { if (parts) { hideTree(parts, true); this.stale(c.o); } R.hid = parts; }
      if (c.phase) this.fall(R, c, dt); else {
        if (c.k !== R.k) { this.notch(R, c.k, c.dx, c.dy); R.rock = 1; }
        // (each blow runs through it: it shivers from the foot up)
        R.rock *= Math.exp(-5 * dt);
        const q = R.rock > 0.01 ? 0.011 * R.rock * Math.sin(game.time * 34) : 0;
        R.turn.quaternion.setFromAxisAngle(AXIS.set(-c.dy, 0, c.dx), q);
      }
    }
  }
  fall(R, f, dt) {
    if (R.k !== 1) this.notch(R, 1, f.nx, f.ny);
    // (it waits, creaking, until its block has been made again with the stump in it: never a gap under it)
    f.waits ||= () => !this.view.world.natureParts('stump:' + f.stump) && !!f.stump;
    if (f.phase !== 'crack' && !R.severed) this.sever(R, f);
    // (turned about the far edge of the stump; then its butt off it, forward and down to the ground)
    const T = R.T, s = f.slip, a = f.lean + (f.flat - f.end) * s, hx = T.x + f.dx * T.r * 0.8, hz = T.z + f.dy * T.r * 0.8, Q = R.turn.quaternion;
    Q.setFromAxisAngle(AXIS.set(f.dy, 0, -f.dx), a);
    R.turn.position.set(-hx, -CUT_H, -hz).applyQuaternion(Q);
    R.turn.position.x += hx + f.dx * 0.42 * s; R.turn.position.y += CUT_H - (CUT_H - T.r * 0.9) * s; R.turn.position.z += hz + f.dy * 0.42 * s;
    if (f.phase === 'down' && f.down > LIE_S) {
      if (!R.set) { R.set = nearFadeSet(); fadeMeshes(R.nat.group, R.set, true); }
      R.set.u.value = Math.max(0, 1 - (f.down - LIE_S) / GONE_S);
    }
  }
}
