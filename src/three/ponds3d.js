// The ponds at the bottom of the deepest dells drawn (src/dells.js pondFor; off with ?relieve=0, as the dells). Drawing only:
// nothing is saved or sent. Each pond is a flat sheet at its own level (not WATER_Y), with the water's own 'charca' material
// (terrain.js waterMaterial: no foam, the colour and the clearness by the depth per vertex, the bank mirrored by the shore
// per vertex), on spokes from the middle of the dell out a little past where its floor comes out of the water: the material
// drops what is over dry ground (depth <= 0), so the shoreline follows the ground between two rings.
// Looked at every LOOK s, the ponds within REACH m of the player; a sheet is made once per dell and dropped when it goes
// out of reach or its dell is dropped (a road came onto it).
// Frozen over (dells.js pondFrozen: the last two days freezing there), the same sheet takes the ice's look instead (the ice
// land's own colour, biomes.js B.ICE, a little glossy and opaque): what is over dry ground stays under the ground's mesh.
// The holes broken in it (dells.js pondHoles: needs.js chipIce) on it: a dark disc of open water each, in a ring of crushed
// ice, children of the sheet, made again only when their number changes (a geometry and a material shared by all).
import * as THREE from 'three';
import { BIOMES, B } from '../world/biomes.js';
import { pondFrozen, pondHoles, HOLE_R } from '../dells.js';

const LOOK = 0.5;                 // s between looks for ponds near
const REACH = 170;                // m from the player to a pond drawn
const SPOKES = 28;
const RINGS = [0.2, 0.4, 0.6, 0.75, 0.88, 1, 1.12];   // (× the spoke's waterline: the last one is over dry ground)
const STEP = 0.04;                // (of the oval's radius: the march along a spoke to its waterline)

export class PondFx {
  constructor(view) {
    this.view = view;
    this.group = new THREE.Group();
    this.group.name = 'ponds';
    view.terrain.water.group.add(this.group);   // (hidden in caves with the rest of the water: engine.js)
    this.sheets = new Map();      // dell → its mesh
    this.acc = LOOK;
    this.seen = 0;
    this.world = null;            // (the world the sheets are of: another one loaded, they go at once)
    this.made = false;            // (a sheet made in this look: one per look, make asks the ground some 900 times)
    this.more = false;            // (…and another one waits: looked at again in the next frame)
    this.visit = d => {           // (each's callback, made once: no closure per look)
      if (!d.pond) return;
      let m = this.sheets.get(d);
      if (!m) {
        if (this.made) { this.more = true; return; }
        m = this.make(this.D, d); this.sheets.set(d, m); this.group.add(m); this.made = true;
      }
      m.userData.seen = this.seen;
      const frozen = pondFrozen(this.game, d), mat = frozen ? this.ice() : this.view.terrain.water.pool;
      if (m.material !== mat) m.material = mat;
      const h = frozen ? pondHoles(this.game, d) : null, n = h ? h.length / 2 : 0;
      if ((m.userData.holes || 0) !== n || (n && m.userData.hx !== h[h.length - 2])) this.holes(m, d, h, n);
    };
  }
  update(game, scene, dt) {
    const D = game.dells, p = game.player;
    if (game.world !== this.world) { this.world = game.world; if (this.sheets.size) this.clear(); this.acc = LOOK; }
    const on = !!(D?.on && p && game.world && scene === game.world);
    this.group.visible = on;
    if (!on) { if (this.sheets.size && !D?.on) this.clear(); return; }
    if ((this.acc += dt) < LOOK) return;
    this.acc = 0;
    this.D = D; this.game = game; this.made = this.more = false;
    const stamp = ++this.seen;
    D.each(p.x - REACH, p.y - REACH, p.x + REACH, p.y + REACH, this.visit);
    // (a pond not made yet in this look is not dropped: it was never in sheets. The next one, in the next frame)
    if (this.more) this.acc = LOOK;
    for (const [d, m] of this.sheets) if (m.userData.seen !== stamp) this.drop(d, m);
  }
  // (the ice's material, made once and shared by every frozen sheet: never disposed with a sheet)
  ice() { return (this.iceMat ||= new THREE.MeshStandardMaterial({ color: BIOMES[B.ICE].base, roughness: 0.22, metalness: 0 })); }
  // The holes in a frozen sheet's ice (h: [x, y, …] in the world, n of them), as children of its mesh (at the sheet's level)
  holes(m, d, h, n) {
    for (let i = m.children.length - 1; i >= 0; i--) m.remove(m.children[i]);
    m.userData.holes = n; m.userData.hx = n ? h[h.length - 2] : NaN;
    if (!n) return;
    if (!this.holeGeo) {
      this.holeGeo = new THREE.CircleGeometry(HOLE_R, 18).rotateX(-Math.PI / 2);
      this.rimGeo = new THREE.RingGeometry(HOLE_R * 0.95, HOLE_R * 1.45, 18).rotateX(-Math.PI / 2);
      this.holeMat = new THREE.MeshStandardMaterial({ color: 0x142630, roughness: 0.08, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      this.rimMat = new THREE.MeshStandardMaterial({ color: 0xe6f0f4, roughness: 0.6, metalness: 0, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    }
    for (let i = 0; i < n * 2; i += 2) {
      for (const [geo, mat, up] of [[this.rimGeo, this.rimMat, 0.008], [this.holeGeo, this.holeMat, 0.012]]) {
        const o = new THREE.Mesh(geo, mat);
        o.position.set(h[i] - d.x, up, h[i + 1] - d.y);
        o.renderOrder = 3; o.receiveShadow = true;
        o.matrixAutoUpdate = false; o.updateMatrix();
        m.add(o);
      }
    }
  }
  drop(d, m) { this.group.remove(m); m.geometry.dispose(); this.sheets.delete(d); }
  clear() { for (const [d, m] of this.sheets) this.drop(d, m); }
  // The sheet of dell d's pond, at (d.x, lv, d.y)
  make(D, d) {
    const lv = d.pond.lv, bank = Math.min(4, Math.max(0.3, d.pond.rim - lv)), NR = RINGS.length, n = 1 + SPOKES * NR;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), depth = new Float32Array(n), shore = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) nor[v * 3 + 1] = 1;
    depth[0] = lv - D.groundIn(d, d.x, d.y);
    shore[0] = d.R; shore[3] = bank;
    for (let a = 0; a < SPOKES; a++) {
      const ca = Math.cos(a * 2 * Math.PI / SPOKES), sa = Math.sin(a * 2 * Math.PI / SPOKES), u = ca * d.e, v = sa;
      const ox = (u * d.c - v * d.s) * d.R, oy = (u * d.s + v * d.c) * d.R, len = Math.hypot(ox, oy);   // (the spoke at q = 1, in the world)
      // (its waterline: the first q where the ground comes out of the water)
      let qw = STEP;
      while (qw < 0.98 && D.groundIn(d, d.x + ox * qw, d.y + oy * qw) < lv) qw += STEP;
      for (let r = 0; r < NR; r++) {
        const q = Math.min(0.99, qw * RINGS[r]), x = ox * q, y = oy * q, i = 1 + a * NR + r;
        pos[i * 3] = x; pos[i * 3 + 2] = y;
        depth[i] = lv - D.groundIn(d, d.x + x, d.y + y);
        shore[i * 4] = Math.max(0, (qw - q) * len); shore[i * 4 + 1] = -ox / len; shore[i * 4 + 2] = -oy / len; shore[i * 4 + 3] = bank;
      }
    }
    const idx = new Uint16Array(SPOKES * (3 + (NR - 1) * 6));
    let k = 0;
    for (let a = 0; a < SPOKES; a++) {
      const b = (a + 1) % SPOKES, A = 1 + a * NR, Bq = 1 + b * NR;
      idx[k++] = 0; idx[k++] = Bq; idx[k++] = A;   // (facing up: counter-clockwise seen from above, x east and z south)
      for (let r = 0; r < NR - 1; r++) {
        const a0 = A + r, a1 = A + r + 1, b0 = Bq + r, b1 = Bq + r + 1;
        idx[k++] = a0; idx[k++] = b0; idx[k++] = a1; idx[k++] = a1; idx[k++] = b0; idx[k++] = b1;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    geo.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    geo.setAttribute('shore', new THREE.BufferAttribute(shore, 4));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, this.view.terrain.water.pool);
    m.position.set(d.x, lv, d.y);
    m.renderOrder = 2; m.receiveShadow = true;
    m.matrixAutoUpdate = false; m.updateMatrix();
    return m;
  }
}
