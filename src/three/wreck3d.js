// What breaking and knocking down leaves (src/wreck.js, PLAN-construccion-realista §3.1): the rubble of a piece knocked down with
// the sledgehammer (d.rubble["x,y"] in the chunk: broken planks, broken stones, or both), at most SHOWN of them, the nearest,
// looked for once a second or when the world changes; and the planks flying off a fence a vehicle went through (game.wreck.debris,
// a few, local), one instanced mesh drawn only while there are some. The broken fence itself is the chunk's (build3d.js fenceTile).
import * as THREE from 'three';
import { CHUNK } from '../world/gen.js';
import { wrapIndex, nearX } from '../world/planet.js';
import { Builder, mat } from './geo.js';
import { wood, stone } from './textures.js';
import { WRECK_ON, DEBRIS_MAX } from '../wreckrules.js';

const SHOWN = 16, NEAR = 30, EVERY = 1;   // heaps shown at most, how far (m) they are looked for, and how often (s)
let MATS = null, GEOS = null, PLANK = null;
const mats = () => (MATS ||= { wood: mat({ map: wood('#7a6450'), roughness: 0.9 }), stone: mat({ map: stone('#8e887c'), roughness: 0.95, flatShading: true }) });
// A fixed pseudo-random number in [0, 1) for each i (the heaps come out the same every time)
const rnd = i => { const v = Math.sin(i * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
// The two heaps, round (0, 0) on the ground: splintered planks lying across each other, and broken stones in a low mound
function geos() {
  if (GEOS) return GEOS;
  const W = new Builder(), S = new Builder();
  for (let i = 0; i < 7; i++) {
    const a = rnd(i) * Math.PI, r = 0.08 + rnd(i + 9) * 0.22, y0 = (i % 3) * 0.032;
    W.orientedBox(Math.cos(a * 2) * r, Math.sin(a * 2) * r, 0.42 + rnd(i + 3) * 0.45, 0.09 + rnd(i + 5) * 0.04, y0, y0 + 0.03, a, { s: 0.5 });
  }
  for (let i = 0; i < 4; i++) { const a = rnd(i + 20) * 6.28, r = 0.3 + rnd(i + 30) * 0.15, s = 0.03 + rnd(i + 40) * 0.03; W.orientedBox(Math.cos(a) * r, Math.sin(a) * r, s * 4, s, 0, s, a * 1.7, { s: 0.5 }); }   // (splinters)
  for (let i = 0; i < 11; i++) {
    const a = rnd(i + 50) * 6.28, r = Math.sqrt(rnd(i + 60)) * 0.36, s = 0.06 + rnd(i + 70) * 0.08, x = Math.cos(a) * r, z = Math.sin(a) * r, up = (0.36 - r) * 0.35;
    S.orientedBox(x, z, s * 2.2, s * 1.7, Math.max(0, up - s * 0.4), up + s * 1.1, a * 2.3, { s: 0.5 });
  }
  return (GEOS = { wood: W.geometry(), stone: S.geometry() });
}

export class WreckView {
  constructor(view) { this.view = view; this.group = new THREE.Group(); view.scene.add(this.group); this.pool = []; this.list = []; this.t = 0; this.at = null; this.seen = -1; this.gv = -1; this.fly = null; }
  // Each frame: the nearest heaps looked for again when due (or when the world changed), set on the player's side of the
  // seam, and the flying planks
  update(game, scene) {
    if (!WRECK_ON) return;
    const now = performance.now() / 1000, w = game.world;
    if (scene !== this.at || now - this.t > EVERY || (w && w.touches !== this.seen)) { this.at = scene; this.t = now; this.seen = w?.touches ?? -1; this.gv = w?.groundV ?? -1; this.look(game, scene); }
    else if (w && w.groundV !== undefined && w.groundV !== this.gv) this.reseat(scene, w);
    const me = game.player;
    for (let i = 0; i < this.pool.length; i++) {
      const r = this.list[i], g = this.pool[i];
      g.visible = !!r;
      if (r) g.position.x = nearX(r.x, me?.x ?? r.x);
    }
    this.debris(game, scene);
  }
  // The rubble of the chunks around the player, the nearest SHOWN, each one put on a heap of the pool
  look(game, scene) {
    const L = this.list, p = game.player, w = game.world;
    L.length = 0;
    if (!p || !w || scene !== w) return;
    const cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK), R = Math.ceil(NEAR / CHUNK);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const M = w.deltas.get(`${wrapIndex(cx + i, CHUNK)},${cy + j}`)?.rubble;
      if (M) for (const k in M) {
        const r = M[k];
        if (!r || typeof r !== 'object') continue;
        const c = k.indexOf(','), x = +k.slice(0, c) + 0.5, y = +k.slice(c + 1) + 0.5, d = Math.hypot(nearX(x, p.x) - p.x, y - p.y);
        if (d < NEAR) L.push({ x, y, d, k: r.k === 'stone' || r.k === 'mixed' ? r.k : 'wood' });
      }
    }
    L.sort((a, b) => a.d - b.d);
    if (L.length > SHOWN) L.length = SHOWN;
    L.forEach((r, i) => {
      const g = this.pool[i] ||= this.make();
      g.children[0].visible = r.k !== 'stone'; g.children[1].visible = r.k !== 'wood';
      g.position.set(r.x, this.view.groundY(scene, r.x, r.y), r.y);
      g.rotation.y = (r.x * 7.3 + r.y * 3.1) % 6.28;
    });
  }
  // A dell or a mesa decided (scenes.js groundChanged): the heaps inside what changed sit on the ground as it is now
  reseat(scene, w) {
    const v = this.gv;
    this.gv = w.groundV;
    if (scene !== w) return;
    for (let i = 0; i < this.list.length; i++) {
      const r = this.list[i];
      if (w.groundMoved(v, r.x, r.y, 0.5)) this.pool[i].position.y = this.view.groundY(scene, r.x, r.y);
    }
  }
  // A new heap of the pool: the planks and the stones (each shown or hidden by what it is)
  make() {
    const G = geos(), M = mats(), g = new THREE.Group();
    for (const k of ['wood', 'stone']) { const m = new THREE.Mesh(G[k], M[k]); m.castShadow = m.receiveShadow = true; g.add(m); }
    this.group.add(g);
    return g;
  }
  // The planks in the air (game.wreck.debris: x, y, h, yaw, tilt), as they are now
  debris(game, scene) {
    const list = game.wreck?.debris, n = scene === game.world && list ? Math.min(list.length, DEBRIS_MAX) : 0;
    if (!n) { if (this.fly) this.fly.visible = false; return; }
    if (!this.fly) {
      PLANK ||= new THREE.BoxGeometry(0.55, 0.035, 0.1);
      this.fly = new THREE.InstancedMesh(PLANK, mats().wood, DEBRIS_MAX);
      this.fly.castShadow = true; this.fly.frustumCulled = false; this.fly.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(this.fly);
      this.o = new THREE.Object3D();
    }
    const o = this.o, me = game.player;
    for (let i = 0; i < n; i++) {
      const b = list[i], s = Math.max(0.01, Math.min(1, (b.life - b.t) / 0.5));
      o.position.set(nearX(b.x, me?.x ?? b.x), b.h, b.y); o.rotation.set(b.tilt, b.yaw, b.tilt * 0.5); o.scale.set(s, s, s); o.updateMatrix();
      this.fly.setMatrixAt(i, o.matrix);
    }
    this.fly.count = n; this.fly.visible = true; this.fly.instanceMatrix.needsUpdate = true;
  }
}
