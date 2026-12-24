// The small animals of src/fauna2.js, drawn cheaply: one instanced mesh per shape (the rabbits; the gulls' bodies and their
// wings, two per gull), painted by vertex with the shared paint (tints.js), so all of them cost a handful of draw calls.
// LOD by distance from the player: past CULL they are not drawn at all; past FLAP a gull holds its wings out (no beat) and
// a rabbit does not bounce. Matrices are composed in reused objects: no allocation per frame.
import * as THREE from 'three';
import { mergeParts, paint, mat as makeMat } from './geo.js';
import { nearX } from '../world/planet.js';
import { WATER_Y } from '../world/biomes.js';
import { Aves3D } from './aves3d.js';   // (the eagles and parrots: src/aves2.js)
import { apagada } from '../opciones.js';
import { RCAP, RCULL, reptileMeshes, reptilesBegin, reptileDraw, reptilesEnd } from './reptiles3d.js';
import { Sea3D, fishGeo } from './sealife3d.js';   // (fish, dolphins and monkeys: src/sealife.js; ?marina=0: none)
import { waterY } from '../world/rivers.js';

const CAP = { rabbit: 24, gull: 32 };          // (the most drawn of each)
const CULL = { rabbit: 55, gull: 130 }, FLAP = 45;
// (crabs, snakes and scorpions: three/reptiles3d.js; ?reptiles=0: none)
const REPT = !apagada('reptiles');
if (REPT) { Object.assign(CAP, RCAP); Object.assign(CULL, RCULL); }
const MARINA = !apagada('marina');
const at = (g, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz)));
const ball = (c, ...p) => paint(at(new THREE.SphereGeometry(1, 10, 8), ...p), c);
const stick = (c, r0, r1, h, ...p) => paint(at(new THREE.CylinderGeometry(r0, r1, h, 5), ...p), c);

// A wild rabbit (about 0.4 m, grey-brown, a white scut), facing +z, its feet at 0
function rabbitGeo() {
  const fur = '#7b6a55', dark = '#5e4f3e', belly = '#b9ab95';
  return mergeParts([
    ball(fur, 0, 0.13, -0.03, 0, 0, 0, 0.12, 0.11, 0.17),           // (the body, its haunches high)
    ball(belly, 0, 0.09, 0.03, 0, 0, 0, 0.09, 0.07, 0.11),
    ball(fur, 0, 0.21, 0.13, 0.3, 0, 0, 0.065, 0.065, 0.08),        // (the head)
    ball('#141010', 0.045, 0.23, 0.16, 0, 0, 0, 0.012),
    ball('#141010', -0.045, 0.23, 0.16, 0, 0, 0, 0.012),
    ball(dark, 0.025, 0.32, 0.09, -0.35, 0, 0.12, 0.022, 0.09, 0.012),   // (the ears, laid back a little)
    ball(dark, -0.025, 0.32, 0.09, -0.35, 0, -0.12, 0.022, 0.09, 0.012),
    ball('#ece8e0', 0, 0.15, -0.2, 0, 0, 0, 0.035),                  // (the scut)
    ball(fur, 0.07, 0.06, -0.08, 0, 0, 0, 0.045, 0.06, 0.09),       // (the hind legs, folded)
    ball(fur, -0.07, 0.06, -0.08, 0, 0, 0, 0.045, 0.06, 0.09),
    stick(fur, 0.015, 0.015, 0.1, 0.04, 0.05, 0.1),                 // (the forelegs)
    stick(fur, 0.015, 0.015, 0.1, -0.04, 0.05, 0.1),
  ]);
}
// A herring gull (about 0.6 m long): white, a grey mantle, a yellow bill, the folded wings' black tips; feet at 0, facing +z
function gullGeo() {
  const white = '#eeeeea', grey = '#9aa3a8';
  return mergeParts([
    ball(white, 0, 0.2, 0, 0, 0, 0, 0.09, 0.085, 0.24),
    ball(grey, 0, 0.245, -0.03, 0, 0, 0, 0.085, 0.045, 0.2),         // (the mantle)
    ball(grey, 0.07, 0.22, -0.08, 0, 0, 0, 0.03, 0.05, 0.2),          // (the folded wings, with their black tips)
    ball(grey, -0.07, 0.22, -0.08, 0, 0, 0, 0.03, 0.05, 0.2),
    ball('#1a1a1c', 0, 0.23, -0.3, 0, 0, 0, 0.05, 0.02, 0.09),
    ball(white, 0, 0.3, 0.2, 0, 0, 0, 0.06, 0.06, 0.07),              // (the head)
    paint(at(new THREE.ConeGeometry(0.018, 0.08, 6), 0, 0.29, 0.29, Math.PI / 2), '#e8c230'),
    ball('#c83a28', 0, 0.282, 0.28, 0, 0, 0, 0.008),                  // (the red spot on the bill)
    ball('#141414', 0.04, 0.315, 0.235, 0, 0, 0, 0.009),
    ball('#141414', -0.04, 0.315, 0.235, 0, 0, 0, 0.009),
    stick('#d8a898', 0.008, 0.008, 0.12, 0.03, 0.06, 0.02),           // (the pink legs)
    stick('#d8a898', 0.008, 0.008, 0.12, -0.03, 0.06, 0.02),
  ]);
}
// One wing held out to +x from the shoulder (0): grey, its tip black (0.7 m: a span of about 1.4 m)
function wingGeo() {
  const g = (c, x0, x1, w) => paint(at(new THREE.BoxGeometry(x1 - x0, 0.012, w), (x0 + x1) / 2, 0, -w * 0.15), c);
  return mergeParts([g('#a3abb0', 0, 0.48, 0.2), g('#1a1a1c', 0.48, 0.7, 0.13)]);
}

const M = new THREE.Matrix4(), W = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), SH = new THREE.Vector3();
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
    this.meshes = { rabbit: mk(rabbitGeo(), CAP.rabbit), gull: mk(gullGeo(), CAP.gull), wing: mk(wingGeo(), CAP.gull * 2) };
    this.aves = new Aves3D(this.group, mat, this.meshes.rabbit.geometry, fishGeo());
    if (REPT) Object.assign(this.meshes, reptileMeshes(mk));
    if (MARINA) this.sea = new Sea3D(this.group, mat);
  }
  update(game, scene) {
    const F = game.fauna2, list = F && scene === game.world && game.player ? F.all() : null;
    if (!list?.length) { if (this.meshes) { for (const k in this.meshes) this.meshes[k].count = 0; this.aves?.clear(); this.sea?.clear(); this.shown(); } return; }
    if (!this.meshes) this.build();
    const { rabbit, gull, wing } = this.meshes, p = game.player, view = this.view;
    let nr = 0, ng = 0, nw = 0;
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
      if (ng >= CAP.gull) continue;
      const base = a.overW ? waterY(a.x, a.y) : a.z > 0.05 ? Math.max(ground, waterY(a.x, a.y)) : ground;
      P.set(x, base + a.z, a.y); E.set(-a.pitch, a.yaw, 0); Q.setFromEuler(E);
      gull.setMatrixAt(ng++, M.compose(P, Q, ONE));
      if (a.st === 'sit') continue;   // (on the ground, its wings are folded: part of the body)
      const beat = d > FLAP || a.glide ? 0.08 : Math.sin(a.wing) * 0.75 + 0.1;
      for (let s = 1; s >= -1; s -= 2) {
        SH.set(s * 0.07, 0.25, 0.03); E.set(0, s > 0 ? 0 : Math.PI, beat); Q.setFromEuler(E);
        W.compose(SH, Q, ONE);
        wing.setMatrixAt(nw++, W.premultiply(M));
      }
    }
    this.aves.end(); this.sea?.end();
    rabbit.count = nr; gull.count = ng; wing.count = nw;
    reptilesEnd(this.meshes);
    rabbit.instanceMatrix.needsUpdate = gull.instanceMatrix.needsUpdate = wing.instanceMatrix.needsUpdate = true;
    this.shown();
  }
  // Each instanced mesh, the rabbits', the birds', the fish's, the reptiles', shown only with something to draw
  shown() {
    const C = this.group.children;
    for (let i = 0; i < C.length; i++) { const m = C[i]; if (m.isInstancedMesh) m.visible = m.count > 0; }
  }
}
