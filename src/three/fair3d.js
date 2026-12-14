// The travelling fair's booths (fair.js): the market's stalls under striped canvas awnings (red and white, green and white,
// gold and red in the winter lights), and the strength hammer's post with its bell and its puck
import * as THREE from 'three';
import { getModel, modelMat } from './models.js';
import { mat } from './geo.js';
import { awning } from './textures.js';
import { GAMES } from '../fair.js';
import { festivalOn } from '../festivals.js';

const FAR = 70, POST = 4;
const STRIPES = { lights: [['#b8202a', '#f6f0e4'], ['#2a6e36', '#f6f0e4'], ['#d8a42a', '#b8202a']], plain: [['#c8342a', '#f0e8d8'], ['#3a6ab8', '#f0e8d8'], ['#e0a020', '#f0e8d8']] };
const AWN = new Map();
const awningMat = (a, b) => AWN.get(a + b) || (AWN.set(a + b, mat({ map: awning(a, b), side: THREE.DoubleSide, roughness: 0.9 })), AWN.get(a + b));
// The model's pieces and, for a stall, its awning (the model's own cloth, in the fair's stripes)
function fromModel(name, stripes) {
  const g = new THREE.Group(), m = getModel(name);
  if (m) {
    for (const [key, B] of m.parts) { const o = new THREE.Mesh(B.geometry(), modelMat(key)); o.castShadow = o.receiveShadow = true; g.add(o); }
    for (const e of m.extras) { const o = e.clone(); if (stripes && o.isMesh) o.material = awningMat(...stripes); g.add(o); }
  }
  return g;
}
export class FairView {
  constructor(view) { this.view = view; this.group = null; this.check = 0; this.on = false; this.puck = null; this.ver = -1; }
  make(game, scene) {
    const look = STRIPES[festivalOn()?.id === 'lights' ? 'lights' : 'plain'];
    let n = 0;
    const G = new THREE.Group(), wood = new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.85 }), red = new THREE.MeshStandardMaterial({ color: 0xc8342a, roughness: 0.6 });
    for (const b of game.fair.booths()) {
      let o;
      if (b.kind === 'hammer') {
        o = new THREE.Group();
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, POST, 0.12), red); post.position.y = POST / 2; o.add(post);
        for (let i = 1; i < 8; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.14), wood); r.position.y = i * POST / 8; o.add(r); }
        const bell = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe0c040, metalness: 0.6, roughness: 0.3 })); bell.position.y = POST + 0.02; o.add(bell);
        const pad = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.18, 0.6), wood); pad.position.set(0, 0.09, 0.4); o.add(pad);
        this.puck = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 0.08), new THREE.MeshStandardMaterial({ color: 0xf0ece4 })); this.puck.position.set(0, 0.2, 0.08); o.add(this.puck);
        o.traverse(c => { if (c.isMesh) c.castShadow = c.receiveShadow = true; });
      } else o = fromModel(b.kind === 'prizes' ? 'village:stall3' : GAMES[b.kind].model, look[n++ % look.length]);
      o.position.set(b.x, this.view.groundY(scene, b.x, b.y), b.y);
      o.rotation.y = b.yaw;
      G.add(o);
    }
    return G;
  }
  update(game, scene) {
    const p = game.player, F = game.fair;
    if ((this.check -= 1 / 60) <= 0) { this.check = 3; this.on = !!F?.on(); }
    const show = this.on && !!p && scene === game.world && Math.hypot(p.x - 21.5, p.y - 25.5) < FAR;
    if (!show) { if (this.group) this.group.visible = false; return; }
    // (laid out again each time it comes: fair.js ver)
    if (this.group && this.ver !== F.ver) { this.view.scene.remove(this.group); this.group = null; this.puck = null; }
    if (!this.group) { this.ver = F.ver; this.group = this.make(game, scene); this.view.scene.add(this.group); }
    this.group.visible = true;
    // (the puck: up as far as the blow, and down again)
    const H = game.fair3d;
    if (this.puck) {
      const k = H?.kind === 'hammer' ? (performance.now() - H.at) / 1000 : 9, top = [0.25, 0.55, 0.8, 1][H?.pts ?? 0] * (POST - 0.2);
      this.puck.position.y = 0.2 + (k < 0.5 ? top * Math.sin(k / 0.5 * Math.PI / 2) : k < 1.5 ? top * (1 - (k - 0.5)) : 0);
    }
  }
}
