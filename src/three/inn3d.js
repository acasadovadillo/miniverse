// The inn's upper storey (world/inn.js): the floor over the tavern, its outer walls with their windows, the rooms with their
// furniture, the balcony over the door, the gabled roof, and the staircase inside by the east wall. Outside, all of it; in
// the tavern, only the stairs (and the floor above as its ceiling, with the camera down low); upstairs, no roof, and the
// walls that face the camera drop to a low cut, as the houses' do
import * as THREE from 'three';
import { getModel, modelMat } from './models.js';
import { baseMaterials } from './build3d.js';
import { CAM, closeView } from '../camera.js';
import { INN, inInn, innUp, wallSegments, railSegment, furnitureOf, bedOf } from '../world/inn.js';
import { DOOR } from '../world/village.js';
import { t } from '../i18n.js';

const FAR = 90, PITCH = 1.9, CUT = 0.9;
// Its materials are the village's (three/build3d.js baseMaterials), the ones the tavern below is built of: the timber wall
// (muro_madera: boards outside, plaster inside), its timbers, a wooden floor (suelo_madera) and the bath house's thatch
// (tejado_paja). Nothing here is a material the player could not build with. Made the first time the inn is drawn
let M = null;
function mats() {
  if (M) return M;
  const B = baseMaterials(), roof = B.roofs.tejado_paja.clone(); roof.side = THREE.DoubleSide;
  return (M = { wall: B.siding, inner: B.plaster, beam: B.timber, frame: B.frame, floor: B.floor_madera, roof, glass: B.glass, stone: B.stone, step: B.floor_madera });
}
// A box's UVs in metres (the village's textures repeat by the metre: boards the same size as downstairs, not stretched)
function metres(o) {
  const g = o.geometry, { width: w, height: h, depth: d } = g.parameters, uv = g.attributes.uv, size = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * size[f][0], uv.getY(k) * size[f][1]); }
  uv.needsUpdate = true;
  return o;
}
const box = (w, h, d, m, x, y, z) => { const o = metres(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
function fromModel(name) {
  const g = new THREE.Group(), m = getModel(name);
  if (m) for (const [key, B] of m.parts) { const o = new THREE.Mesh(B.geometry(), modelMat(key)); o.castShadow = o.receiveShadow = true; g.add(o); }
  return g;
}
// A wall from (x0, y0) to (x1, y1), from height a to b, t thick
function wall(x0, y0, x1, y1, a, b, t, m) {
  const len = Math.hypot(x1 - x0, y1 - y0), o = box(x0 === x1 ? t : len + t, b - a, x0 === x1 ? len + t : t, m, (x0 + x1) / 2, (a + b) / 2, (y0 + y1) / 2);
  return o;
}
export class InnView {
  constructor(view) { this.view = view; this.group = null; this.parts = null; this.mode = ''; this.side = ''; this.lights = []; this.lamps = []; }
  make(scene) {
    mats();
    const G = new THREE.Group(), H = INN.H, W = INN.WALL, E = H + W, { x0, y0, x1, y1 } = INN, T = INN.T;
    const parts = { stairs: new THREE.Group(), slab: new THREE.Group(), upper: new THREE.Group(), roof: new THREE.Group(), sides: { n: [], s: [], e: [], w: [] }, cuts: [] };
    const base = this.view.groundY(scene, (x0 + x1) / 2, (y0 + y1) / 2);
    G.position.y = base;
    // The floor upstairs (with its hole over the stairs), seen from below as the tavern's ceiling with its beams
    const hole = INN.hole, sx0 = x0 - 0.06, sx1 = x1 + 0.06;
    parts.slab.add(box(hole[0] - sx0, 0.16, y1 - y0, M.floor, (sx0 + hole[0]) / 2, H - 0.08, (y0 + y1) / 2));
    parts.slab.add(box(sx1 - hole[0], 0.16, hole[1] - y0, M.floor, (hole[0] + sx1) / 2, H - 0.08, (y0 + hole[1]) / 2));
    for (let x = x0 + 1.5; x < x1; x += 1.5) parts.slab.add(box(0.14, 0.2, y1 - y0, M.beam, x, H - 0.26, (y0 + y1) / 2));
    // The outer walls upstairs, by side, from the tavern's top (2.8) to the eaves, with a beam at the floor's line
    const sides = [['n', x0, y0, x1, y0], ['s', x0, y1, x1, y1], ['w', x0, y0, x0, y1], ['e', x1, y0, x1, y1]];
    for (const [k, a0, b0, a1, b1] of sides) {
      const g = new THREE.Group();
      const face = { e: 0, w: 1, s: 4, n: 5 }[k], ms = [0, 1, 2, 3, 4, 5].map(i => i === face ? M.wall : i === (face ^ 1) ? M.inner : M.wall);
      g.add(wall(a0, b0, a1, b1, 2.8, E, T + 0.04, ms));
      g.add(wall(a0, b0, a1, b1, H - 0.1, H + 0.1, T + 0.12, M.beam));
      const out = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[k];
      // (the windows: one for each room on that side, and one at each end of the corridor)
      const at = [];
      if (k === 'n') for (const r of INN.rooms.filter(r => r.north)) at.push((r.x0 + r.x1) / 2);
      if (k === 's') for (const r of INN.rooms.filter(r => !r.north)) at.push((r.x0 + r.x1) / 2);
      if (k === 'w' || k === 'e') at.push((INN.corridor[1] + INN.corridor[3]) / 2);
      if (k === 'w') at.push((y0 + 35.2) / 2, (36.6 + y1) / 2);
      for (const c of at) {
        const along = k === 'n' || k === 's', px = along ? c : a0 + out[0] * 0.07, pz = along ? b0 + out[1] * 0.07 : c;
        g.add(box(along ? 0.8 : 0.06, 1.0, along ? 0.06 : 0.8, M.glass, px, H + 1.45, pz));
        g.add(box(along ? 1.0 : 0.1, 0.1, along ? 0.1 : 1.0, M.frame, px, H + 0.9, pz));
        g.add(box(along ? 1.0 : 0.1, 0.1, along ? 0.1 : 1.0, M.frame, px, H + 2.0, pz));
        for (const s of [-0.45, 0.45]) g.add(box(along ? 0.08 : 0.1, 1.1, along ? 0.1 : 0.08, M.frame, along ? px + s : px, H + 1.45, along ? pz : pz + s));
      }
      parts.sides[k].push(g); parts.upper.add(g);
    }
    // (the corner posts, as the timber wall has them downstairs)
    for (const [cx, cz, ks] of [[x0, y0, 'nw'], [x1, y0, 'ne'], [x0, y1, 'sw'], [x1, y1, 'se']]) {
      const o = box(0.2, E - 2.8, 0.2, M.beam, cx, (2.8 + E) / 2, cz);
      parts.sides[ks[0]].push(o); parts.upper.add(o);
    }
    // The rooms: their walls (they drop to a low cut from above), floors and furniture
    for (const [a0, b0, a1, b1] of [...wallSegments().slice(4), railSegment()]) {
      const full = wall(a0, b0, a1, b1, H, E, T, M.inner); parts.cuts.push(full); parts.upper.add(full);
    }
    for (const r of INN.rooms) for (const [name, x, y, yaw] of furnitureOf(r)) {
      const o = fromModel(name); o.position.set(x, H, y); o.rotation.y = yaw; parts.upper.add(o);
      // (each room's lamp lights it, with you upstairs: engine.js updateLights, the nearest ones)
      if (name === 'lampara') this.lamps.push({ x, y: base + H + 1.45, z: y, range: 5.5, intensity: 2.4, noRoom: true, color: '#ffc27a' });
    }
    // (travellers asleep in the other rooms at night: a body under the blanket and a head on the pillow, update says which)
    this.sleepers = [];
    const sheet = new THREE.MeshStandardMaterial({ color: 0x8c6a5a, roughness: 0.95 }), hair = [0x3a2a1e, 0x6a4a2a, 0x2a2420, 0x9a8a7a];
    INN.rooms.forEach((r, i) => {
      if (i === 0) return;
      const b = bedOf(r), s = new THREE.Group(), toHead = r.north ? -1 : 1;
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.0, 4, 8), sheet); body.rotation.x = Math.PI / 2; body.scale.set(1.15, 1, 0.75); body.position.set(0, 0.62, 0.1 * -toHead); s.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: hair[i % hair.length], roughness: 0.9 })); head.position.set(0, 0.66, toHead * 0.72); s.add(head);
      s.position.set(b.x, H, b.y); s.visible = false; s.userData.room = r.id; parts.upper.add(s); this.sleepers.push(s);
    });
    // The balcony over the door, on its brackets
    const bx0 = x0 + 1, bx1 = x1 - 1, by = y1 + 0.5;
    parts.upper.add(box(bx1 - bx0, 0.1, 1.0, M.floor, (bx0 + bx1) / 2, H - 0.05, by));
    parts.upper.add(box(bx1 - bx0, 0.06, 0.06, M.beam, (bx0 + bx1) / 2, H + 0.95, by + 0.47));
    for (let x = bx0; x <= bx1 + 0.01; x += 0.5) parts.upper.add(box(0.05, 0.95, 0.05, M.beam, x, H + 0.47, by + 0.47));
    for (let x = bx0 + 0.3; x < bx1; x += 1.6) parts.upper.add(box(0.1, 0.6, 0.1, M.beam, x, H - 0.4, y1 + 0.3));
    // The roof: two slopes from the eaves to the ridge (along x), the gable ends and a stone chimney
    const D = (y1 - y0) / 2 + 0.5, L = Math.hypot(D, PITCH), ang = Math.atan2(PITCH, D), mid = (y0 + y1) / 2, len = x1 - x0 + 1.0;
    for (const s of [-1, 1]) { const o = box(len, 0.14, L, M.roof, (x0 + x1) / 2, E + PITCH / 2, mid + s * D / 2); o.rotation.x = s * ang; parts.roof.add(o); }
    parts.roof.add(box(len + 0.1, 0.18, 0.22, M.beam, (x0 + x1) / 2, E + PITCH + 0.04, mid));
    const tri = new THREE.BufferGeometry(), dd = (y1 - y0) / 2;
    tri.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -dd, 0, 0, dd, 0, PITCH * dd / D, 0], 3)); tri.computeVertexNormals();
    tri.setAttribute('uv', new THREE.Float32BufferAttribute([-dd, 0, dd, 0, 0, PITCH * dd / D], 2));
    const gable = M.wall.clone(); gable.side = THREE.DoubleSide;
    for (const x of [x0, x1]) { const o = new THREE.Mesh(tri, gable); o.position.set(x, E, mid); parts.roof.add(o); }
    parts.roof.add(box(0.7, 2.6, 0.7, M.stone, x0 + 2.2, E + 1.0, y0 + 1.6));
    this.chimney = [x0 + 2.2, base + E + 2.35, y0 + 1.6];   // (its smoke, as the tavern's had: world3d.js smoke)
    // The stairs, by the east wall: up northwards, from the tavern's floor to the corridor (world/inn.js innFloor)
    const S = INN.stair, n = 14, run = (S.y0 - S.y1) / n;
    for (let i = 0; i < n; i++) { const h = H * (i + 1) / n; parts.stairs.add(box(S.w, 0.06, run + 0.02, M.step, S.x, h - 0.03, S.y0 - run * (i + 0.5))); parts.stairs.add(box(S.w, h - 0.06, 0.04, M.beam, S.x, (h - 0.06) / 2, S.y0 - run * i - 0.02)); }
    // (its banister on the open side, and the stringer under it)
    const bx = S.x - S.w / 2, rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, Math.hypot(S.y0 - S.y1, H)), M.beam);
    rail.position.set(bx, H / 2 + 0.9, (S.y0 + S.y1) / 2); rail.rotation.x = Math.atan2(H, S.y0 - S.y1); parts.stairs.add(rail);
    for (let i = 2; i < n; i += 3) { const h = H * i / n; parts.stairs.add(box(0.05, 0.9, 0.05, M.beam, bx, h + 0.45, S.y0 - run * i)); }
    G.add(parts.stairs, parts.slab, parts.upper, parts.roof);
    this.parts = parts;
    return G;
  }
  // The «for sale» board by the empty house's door (a new game lodged at the inn: game.buyHouse)
  sale(game, scene) {
    const want = !!game.house?.lodger && !game.house.built && scene === game.world;
    if (!want) { if (this.board) this.board.visible = false; return; }
    if (!this.board) {
      mats();
      const G = new THREE.Group(), cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
      const x = cv.getContext('2d'); x.fillStyle = '#e8dcc0'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#5a3a22'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 120);
      x.fillStyle = '#8a2a1e'; x.font = 'bold 46px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t('inn.for_sale'), 128, 66);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      G.add(box(0.09, 1.6, 0.09, M.beam, 0, 0.8, 0));
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.04), [M.beam, M.beam, M.beam, M.beam, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })]);
      b.position.set(0, 1.35, 0.06); b.castShadow = true; G.add(b);
      const sx = DOOR.x + 1.6, sy = DOOR.y + 1.2;
      G.position.set(sx, this.view.groundY(scene, sx, sy), sy);
      this.board = G; this.view.scene.add(G);
    }
    this.board.visible = true;
  }
  update(game, scene) {
    if ((this.saleT = (this.saleT || 0) - 1) <= 0) { this.saleT = 60; this.sale(game, scene); }
    const p = game.player;
    const near = !!p && scene === game.world && Math.hypot(p.x - (INN.x0 + INN.x1) / 2, p.y - (INN.y0 + INN.y1) / 2) < FAR;
    if (!near) { if (this.group) this.group.visible = false; this.lights = []; this.mode = ''; return; }
    if (!this.group) { this.group = this.make(scene); this.view.scene.add(this.group); }
    this.group.visible = true;
    // (who sleeps here tonight: by the day, never in the room that is yours)
    const D = game.days, night = D && (D.hour >= 22 || D.hour < 7), day = (D?.realDay ?? 0) - (D && D.hour < 7 ? 1 : 0), mine = game.inn?.myRoom?.()?.id;
    for (const [i, s] of this.sleepers.entries()) s.visible = !!night && s.userData.room !== mine && ((day * 7 + i * 13) % 3) !== 0;
    const P = this.parts, up = innUp(p.x, p.y, p.z), inside = !up && inInn(p.x, p.y, -0.1) && p.z < INN.UP + 0.5;
    const close = closeView(), low = this.view.camera.position.y - this.group.position.y < INN.H;
    const mode = up ? (close ? 'up-low' : 'up') : inside ? (close || low ? 'in-low' : 'in') : 'out';   // (-low: the camera close, under the roof or the floor: those stay, as a ceiling)
    if (mode !== this.mode) {
      this.mode = mode;
      this.lights = mode === 'up' || mode === 'up-low' ? this.lamps : [];
      P.roof.visible = mode === 'out' || mode === 'up-low';
      P.upper.visible = mode === 'out' || mode === 'up' || mode === 'up-low';
      P.slab.visible = mode !== 'in';
    }
    // (upstairs, from above: the walls that face the camera are cut low, the rooms' walls too, to see in)
    const toCam = [Math.sin(CAM.yaw), Math.cos(CAM.yaw)], N = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
    const key = mode === 'up' && !close ? Object.keys(N).filter(k => N[k][0] * toCam[0] + N[k][1] * toCam[1] > 0.12).join('') + '|cut' : '';
    if (key !== this.side) {
      this.side = key;
      for (const k of Object.keys(N)) for (const g of P.sides[k]) g.visible = !key.includes(k);
      for (const o of P.cuts) { const full = !key; o.scale.y = full ? 1 : CUT / INN.WALL; o.position.y = INN.H + (full ? INN.WALL : CUT) / 2; }
    }
  }
}
