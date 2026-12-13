// The inn's (world/inn.js) own things in 3D: its storey is built of pieces now (2026-12-13.40, the village's: world3d.js draws
// it as any storey), so here are only the travellers asleep in the room for rent at night, and the «for sale» board by the
// empty house's door
import * as THREE from 'three';
import { INN, bedOf } from '../world/inn.js';
import { DOOR } from '../world/village.js';
import { t } from '../i18n.js';

const FAR = 60;
const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
let WOOD = null;
export class InnView {
  constructor(view) { this.view = view; this.group = null; this.sleepers = []; this.lights = []; }
  // (a traveller under the blanket: a body and a head on the pillow, in each room but the lodger's)
  make(scene) {
    const G = new THREE.Group(), base = this.view.groundY(scene, (INN.x0 + INN.x1) / 2, (INN.y0 + INN.y1) / 2);
    G.position.y = base;
    const sheet = new THREE.MeshStandardMaterial({ color: 0x8c6a5a, roughness: 0.95 }), hair = [0x3a2a1e, 0x6a4a2a, 0x2a2420, 0x9a8a7a];
    INN.rooms.forEach((r, i) => {
      if (i === 0) return;
      const b = bedOf(r), s = new THREE.Group(), toHead = b.head;
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.0, 4, 8), sheet); body.rotation.x = Math.PI / 2; body.scale.set(1.15, 1, 0.75); body.position.set(0, 0.62, 0.1 * -toHead); s.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: hair[i % hair.length], roughness: 0.9 })); head.position.set(0, 0.66, toHead * 0.72); s.add(head);
      s.position.set(b.x, INN.H, b.y); s.visible = false; s.userData.room = r.id; G.add(s); this.sleepers.push(s);
    });
    return G;
  }
  // The «for sale» board by the empty house's door (a new game lodged at the inn: game.buyHouse)
  sale(game, scene) {
    const want = !!game.house?.lodger && !game.house.built && scene === game.world;
    if (!want) { if (this.board) this.board.visible = false; return; }
    if (!this.board) {
      WOOD ||= new THREE.MeshStandardMaterial({ color: 0x5f4e3e, roughness: 0.85 });
      const G = new THREE.Group(), cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
      const x = cv.getContext('2d'); x.fillStyle = '#e8dcc0'; x.fillRect(0, 0, 256, 128); x.strokeStyle = '#5a3a22'; x.lineWidth = 8; x.strokeRect(4, 4, 248, 120);
      x.fillStyle = '#8a2a1e'; x.font = 'bold 46px serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t('inn.for_sale'), 128, 66);
      const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
      G.add(box(0.09, 1.6, 0.09, WOOD, 0, 0.8, 0));
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.45, 0.04), [WOOD, WOOD, WOOD, WOOD, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })]);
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
    if (!near) { if (this.group) this.group.visible = false; return; }
    if (!this.group) { this.group = this.make(scene); this.view.scene.add(this.group); }
    // (who sleeps here tonight: by the day, never in the room that is yours; seen only from up there, where the room is)
    const D = game.days, night = D && (D.hour >= 22 || D.hour < 7), day = (D?.realDay ?? 0) - (D && D.hour < 7 ? 1 : 0), mine = game.inn?.myRoom?.()?.id;
    this.group.visible = !!scene.upstairs?.(p.x, p.y, p.z);
    for (const [i, s] of this.sleepers.entries()) s.visible = !!night && s.userData.room !== mine && ((day * 7 + (i + 1) * 13) % 3) !== 0;
  }
}
