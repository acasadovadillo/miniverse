// The small animals of src/fauna2.js, drawn cheaply: one instanced mesh per shape (the rabbits; the gulls' bodies and their
// wings, one mesh a side), their shapes from three/critters3d.js, with the shared paint, so all of them cost a handful of draw calls.
// LOD by distance from the player: past CULL they are not drawn at all; past FLAP a gull holds its wings out (no beat) and
// a rabbit does not bounce. Matrices are composed in reused objects: no allocation per frame.
import * as THREE from 'three';
import { mat as makeMat } from './geo.js';
import { critter } from './critters3d.js';
import { nearX } from '../world/planet.js';
import { Aves3D } from './aves3d.js';   // (the larger birds: src/aves2.js, src/small3.js)
import { apagada } from '../opciones.js';
import { RCAP, RCULL, reptileMeshes, reptilesBegin, reptileDraw, reptilesEnd } from './reptiles3d.js';
import { Sea3D } from './sealife3d.js';   // (fish, dolphins and monkeys: src/sealife.js; ?marina=0: none)
import { waterY } from '../world/rivers.js';

const CAP = { squirrel: 6, rabbit: 24, gull: 32 };          // (the most drawn of each)
const CULL = { squirrel: 45, rabbit: 55, gull: 130 }, FLAP = 45;
// (crabs, snakes and scorpions: three/reptiles3d.js; ?reptiles=0: none)
const REPT = !apagada('reptiles');
if (REPT) { Object.assign(CAP, RCAP); Object.assign(CULL, RCULL); }
const MARINA = !apagada('marina');
const M = new THREE.Matrix4(), W = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(0, 0, 0, 'YXZ'), SH = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);

export class Fauna3D {
  constructor(view) {
    this.view = view; this.group = new THREE.Group(); view.scene.add(this.group); this.meshes = null;
  }
  // (made the first time one is seen)
  // (their own copy of the shared paint, the same look: with the one the built things use too, Three worked the program out
  // again at each switch between a plain mesh and these instanced ones, some 30 times a frame. And one with none to draw is
  // hidden, not drawn with nothing: see shown)
  build() {
    const mat = makeMat({ vertexColors: true, roughness: 0.8, surf: 'plain' }), mk = (geo, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.userData.shared = true; this.group.add(m); return m; };
    this.meshes = { rabbit: mk(critter('rabbit'), CAP.rabbit), squirrel: mk(critter('squirrel'), CAP.squirrel), squirrelSit: mk(critter('squirrel_sit'), CAP.squirrel), gull: mk(critter('gull'), CAP.gull), gullFly: mk(critter('gull_fly'), CAP.gull), wing: mk(critter('gull_wing'), CAP.gull), wingL: mk(critter('gull_wing', true), CAP.gull) };
    this.aves = new Aves3D(this.group, mat);
    if (REPT) Object.assign(this.meshes, reptileMeshes(mk));
    if (MARINA) this.sea = new Sea3D(this.group, mat);
  }
  update(game, scene) {
    const F = game.fauna2, list = F && scene === game.world && game.player ? F.all() : null;
    if (!list?.length) { if (this.meshes) { for (const k in this.meshes) this.meshes[k].count = 0; this.aves?.clear(); this.sea?.clear(); this.shown(); } return; }
    if (!this.meshes) this.build();
    const { rabbit, squirrel, squirrelSit, gull, gullFly, wing, wingL } = this.meshes, p = game.player, view = this.view;
    let nr = 0, nq = 0, ns = 0, ng = 0, nf = 0;
    this.aves.begin(); this.sea?.begin();
    reptilesBegin();
    for (const a of list) {
      const x = nearX(a.x, p.x), d = Math.hypot(x - p.x, a.y - p.y);
      if (this.aves.has(a.kind)) { this.aves.put(a, x, d, view, scene); continue; }
      if (this.sea?.has(a.kind)) { this.sea.put(a, x, d, view, scene); continue; }   // (three/sealife3d.js)
      if (d > CULL[a.kind]) continue;
      const ground = view.groundY(scene, x, a.y);
      if (a.mode === 'crawl') { reptileDraw(this.meshes, a, x, ground, d); continue; }   // (three/reptiles3d.js)
      if (a.kind === 'rabbit') {
        if (nr >= CAP.rabbit) continue;
        const sq = a.st === 'sit' ? 1 : 1 + a.z * 0.8;   // (stretched out in the air)
        P.set(x, ground + (d > FLAP ? 0 : a.z), a.y); E.set(a.st === 'sit' || d > FLAP ? 0 : -a.z * 1.5, a.yaw, 0); Q.setFromEuler(E); S.set(1, 1 / sq, sq);
        rabbit.setMatrixAt(nr++, M.compose(P, Q, S));
        continue;
      }
      if (a.kind === 'squirrel') {   // (running or on a trunk, or up on its haunches)
        const sit = a.st === 'sit';
        if ((sit ? ns : nq) >= CAP.squirrel) continue;
        P.set(x, ground + a.z, a.y); E.set(sit ? 0 : -a.pitch, a.yaw, 0); M.compose(P, Q.setFromEuler(E), ONE);
        if (sit) squirrelSit.setMatrixAt(ns++, M); else squirrel.setMatrixAt(nq++, M);
        continue;
      }
      if (ng + nf >= CAP.gull) continue;
      const base = a.overW ? waterY(a.x, a.y) : a.z > 0.05 ? Math.max(ground, waterY(a.x, a.y)) : ground;
      P.set(x, base + a.z, a.y); E.set(-a.pitch, a.yaw, 0); Q.setFromEuler(E);
      M.compose(P, Q, ONE);
      if (a.st === 'sit') { gull.setMatrixAt(ng++, M); continue; }   // (on the ground, its wings folded)
      const beat = d > FLAP || a.glide ? 0.08 : Math.sin(a.wing) * 0.75 + 0.1;
      for (let s = 1; s >= -1; s -= 2) {
        SH.set(s * 0.05, 0.232, 0.05); E.set(0, 0, s * beat); Q.setFromEuler(E);
        W.compose(SH, Q, ONE).premultiply(M);
        (s > 0 ? wing : wingL).setMatrixAt(nf, W);
      }
      gullFly.setMatrixAt(nf++, M);
    }
    this.aves.end(); this.sea?.end();
    rabbit.count = nr; squirrel.count = nq; squirrelSit.count = ns; gull.count = ng; gullFly.count = wing.count = wingL.count = nf;
    reptilesEnd(this.meshes);
    rabbit.instanceMatrix.needsUpdate = squirrel.instanceMatrix.needsUpdate = squirrelSit.instanceMatrix.needsUpdate = gull.instanceMatrix.needsUpdate = gullFly.instanceMatrix.needsUpdate = wing.instanceMatrix.needsUpdate = wingL.instanceMatrix.needsUpdate = true;
    this.shown();
  }
  // Each instanced mesh, the rabbits', the birds', the fish's, the reptiles', shown only with something to draw
  shown() {
    const C = this.group.children;
    for (let i = 0; i < C.length; i++) { const m = C[i]; if (m.isInstancedMesh) m.visible = m.count > 0; }
  }
}
