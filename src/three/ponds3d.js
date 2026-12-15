// The ponds at the bottom of the deepest dells drawn (src/dells.js pondFor; off with ?relieve=0, as the dells). Drawing only:
// nothing is saved or sent. Each pond is a flat sheet at its own level (not WATER_Y), with the water's own 'charca' material
// (terrain.js waterMaterial: no foam, the colour and the clearness by the depth per vertex, the bank mirrored by the shore
// per vertex), on spokes from the deepest of the dell out a little past where its floor comes out of the water: the material
// drops what is over dry ground (depth <= 0), so the shoreline follows the ground between two rings.
// Looked at every LOOK s, the ponds within REACH m of the player; a sheet is made once per dell, again when its level or its
// dug bed change (d.pond.ver; one sheet a frame, the old one stays till then), and dropped when it goes out of reach or its
// dell is dropped (a road came onto it). One with tiles dug or filled in it is made of tiles instead (makeDug).
// Frozen over (dells.js pondFrozen: the last two days freezing there), the same sheet takes the ice's look instead (the ice
// land's own colour, biomes.js B.ICE, a little glossy and opaque): what is over dry ground stays under the ground's mesh.
// From under it (diving: entities.js) the ice is seen too, and its holes as pale discs. The holes broken in it (dells.js pondHoles: needs.js chipIce) on it: a dark disc of open water each, in a ring of crushed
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
      const ver = d.pond.ver;
      let m = this.sheets.get(d);
      if (!m || m.userData.ver !== ver) {
        if (!this.made) {
          if (m) this.drop(d, m);
          m = d.pond.digs() ? this.makeDug(this.D, d) : this.make(this.D, d);
          m.userData.ver = ver; this.sheets.set(d, m); this.group.add(m); this.made = true;
        } else { this.more = true; if (!m) return; }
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
    this.dayMat?.color.setHex(0xbfe0e8).multiplyScalar(1 - 0.85 * (this.view.night || 0));
    this.D = D; this.game = game; this.made = this.more = false;
    const stamp = ++this.seen;
    D.each(p.x - REACH, p.y - REACH, p.x + REACH, p.y + REACH, this.visit);
    // (a pond not made yet in this look is not dropped: it was never in sheets. The next one, in the next frame)
    if (this.more) this.acc = LOOK;
    for (const [d, m] of this.sheets) if (m.userData.seen !== stamp) this.drop(d, m);
    this.floatBoats(game);
  }
  // The boats moored on a pond (world3d.js boats), at its level today (or once its dell is decided: till then at the world's)
  floatBoats(game) {
    const C = this.view.world?.chunks;
    if (C) for (const c of C.values()) if (c.boats) for (const b of c.boats.values()) {
      const y = game.world.boatLv(b.position.x, b.position.z) - 0.12;
      if (Math.abs(b.position.y - y) > 1e-4) { b.position.y = y; b.updateMatrix(); b.updateMatrixWorld(true); }
    }
  }
  // (the ice's material, made once and shared by every frozen sheet: never disposed with a sheet)
  ice() { return (this.iceMat ||= new THREE.MeshStandardMaterial({ color: BIOMES[B.ICE].base, roughness: 0.22, metalness: 0, side: THREE.DoubleSide })); }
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
      this.dayMat = new THREE.MeshBasicMaterial({ color: 0xbfe0e8, side: THREE.BackSide });   // (seen from under the ice: the daylight through the hole; darker at night, update)
    }
    for (let i = 0; i < n * 2; i += 2) {
      for (const [geo, mat, up] of [[this.rimGeo, this.rimMat, 0.008], [this.holeGeo, this.holeMat, 0.012], [this.holeGeo, this.dayMat, -0.015]]) {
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
  // Where the natural bed is lowest, from the middle of dell d: [x, y]. On a slope the water lies to one side, and the middle
  // may be dry
  deepest(D, d) {
    let bx = 0, by = 0, low = D.groundIn(d, d.x, d.y, true);
    for (let f = 0.1; f < 0.95; f += 0.1) for (let a = 0; a < SPOKES; a++) {
      const u = Math.cos(a * 2 * Math.PI / SPOKES) * d.e, v = Math.sin(a * 2 * Math.PI / SPOKES);
      const x = (u * d.c - v * d.s) * d.R * f, y = (u * d.s + v * d.c) * d.R * f, h = D.groundIn(d, d.x + x, d.y + y, true);
      if (h < low) { low = h; bx = x; by = y; }
    }
    return [bx, by];
  }
  // m from (cx, cy) (from the dell's middle) along (ux, uy) to where the ground comes out of the water, or the dell's oval ends
  waterline(D, d, cx, cy, ux, uy, step, raw) {
    const lv = d.pond.lv;
    let l = step;
    for (; l < d.R * 4; l += step) {
      const x = cx + ux * l, y = cy + uy * l, p = (x * d.c + y * d.s) / d.e, q = -x * d.s + y * d.c;
      if (p * p + q * q >= d.R * d.R * 0.96 || D.groundIn(d, d.x + x, d.y + y, raw) >= lv) break;
    }
    return l;
  }
  // The sheet of dell d's pond, at (d.x, lv, d.y)
  make(D, d) {
    const lv = d.pond.lv, bank = Math.min(4, Math.max(0.3, d.pond.rim - lv)), NR = RINGS.length, n = 1 + SPOKES * NR;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), depth = new Float32Array(n), shore = new Float32Array(n * 4);
    for (let v = 0; v < n; v++) nor[v * 3 + 1] = 1;
    const [cx, cy] = this.deepest(D, d), step = STEP * d.R;
    pos[0] = cx; pos[2] = cy;
    depth[0] = lv - D.groundIn(d, d.x + cx, d.y + cy);
    shore[0] = d.R; shore[3] = bank;
    for (let a = 0; a < SPOKES; a++) {
      const ux = Math.cos(a * 2 * Math.PI / SPOKES), uy = Math.sin(a * 2 * Math.PI / SPOKES);
      const lw = this.waterline(D, d, cx, cy, ux, uy, step, false);   // (m out to its waterline)
      for (let r = 0; r < NR; r++) {
        const l = lw * RINGS[r], x = cx + ux * l, y = cy + uy * l, i = 1 + a * NR + r;
        pos[i * 3] = x; pos[i * 3 + 2] = y;
        depth[i] = lv - D.groundIn(d, d.x + x, d.y + y);
        shore[i * 4] = Math.max(0, lw - l); shore[i * 4 + 1] = -ux; shore[i * 4 + 2] = -uy; shore[i * 4 + 3] = bank;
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
    return this.sheet(d, lv, pos, nor, depth, shore, idx);
  }
  // The same with tiles dug or filled in it (Pond.digs): by tiles, each with its own corners, for the depth to change at once
  // at a dug one's walls: a dug one flat and at one depth, a natural one in 2 × 2 (its heights on a grid of half metres, each
  // asked once). Only those with water; none over a filled one that comes out of it. The bank (shore) by the waterline along
  // the spokes, as make's
  makeDug(D, d) {
    const lv = d.pond.lv, bank = Math.min(4, Math.max(0.3, d.pond.rim - lv)), L = d.R * d.e;
    const lws = new Float32Array(SPOKES), [cx, cy] = this.deepest(D, d), step = STEP * d.R;
    for (let a = 0; a < SPOKES; a++) lws[a] = this.waterline(D, d, cx, cy, Math.cos(a * 2 * Math.PI / SPOKES), Math.sin(a * 2 * Math.PI / SPOKES), step, true);
    const x0 = Math.floor(d.x - L), y0 = Math.floor(d.y - L), nx = Math.ceil(d.x + L) - x0, ny = Math.ceil(d.y + L) - y0, W = nx * 2 + 1;
    const H = new Float32Array(W * (ny * 2 + 1)).fill(NaN);   // (the depth over the natural ground at each half metre)
    const deep = (i, j) => { const k = j * W + i; return Number.isNaN(H[k]) ? (H[k] = lv - D.groundIn(d, x0 + i / 2, y0 + j / 2, true)) : H[k]; };
    const pos = [], depth = [], shore = [], idx = [];
    const vert = (x, y, dp) => {
      const dx = x - d.x - cx, dy = y - d.y - cy, r = Math.hypot(dx, dy);   // (from the deepest)
      const a = ((Math.atan2(dy, dx) / (2 * Math.PI) + 1) % 1) * SPOKES, i = Math.floor(a) % SPOKES, f = a - Math.floor(a), lw = lws[i] * (1 - f) + lws[(i + 1) % SPOKES] * f;
      pos.push(x - d.x, 0, y - d.y); depth.push(dp);
      shore.push(r > 1e-6 ? Math.max(0, lw - r) : d.R, r > 1e-6 ? -dx / r : 0, r > 1e-6 ? -dy / r : 0, bank);
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const tx = x0 + i, ty = y0 + j, h = D.dugIn(d, tx, ty), at = depth.length;
      if (h !== undefined) {
        if (h >= lv) continue;
        vert(tx, ty, lv - h); vert(tx + 1, ty, lv - h); vert(tx, ty + 1, lv - h); vert(tx + 1, ty + 1, lv - h);
        idx.push(at, at + 2, at + 1, at + 1, at + 2, at + 3);   // (facing up, as make's)
        continue;
      }
      const dx = tx + 0.5 - d.x, dy = ty + 0.5 - d.y;
      if (Math.hypot((dx * d.c + dy * d.s) / d.e, -dx * d.s + dy * d.c) > d.R) continue;   // (out of its oval)
      let wet = false;
      for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) if (deep(i * 2 + a, j * 2 + b) > 0) wet = true;
      if (!wet) continue;
      for (let b = 0; b < 3; b++) for (let a = 0; a < 3; a++) vert(tx + a / 2, ty + b / 2, deep(i * 2 + a, j * 2 + b));
      for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) { const k = at + b * 3 + a; idx.push(k, k + 3, k + 1, k + 1, k + 3, k + 4); }
    }
    const n = depth.length, nor = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) nor[v * 3 + 1] = 1;
    return this.sheet(d, lv, new Float32Array(pos), nor, new Float32Array(depth), new Float32Array(shore), n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx));
  }
  // The mesh of a sheet from its arrays
  sheet(d, lv, pos, nor, depth, shore, idx) {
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
