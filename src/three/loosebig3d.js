// The big loose things on their way (src/loosebig.js): a log rolling, a sack or a carcass sliding, drawn along the way worked out
// when they set off, until their chunk shows them on their tile. Nothing is made while none moves; the geometries are the
// shared ones of the carried things (carry3d.js)
import * as THREE from 'three';
import { modelMeshes } from './carry3d.js';
import { LOG } from './models.js';
import { nearX } from '../world/planet.js';

const AT = { x: 0, y: 0, h: 0 };

export class LooseBigView {
  constructor(view) { this.view = view; this.shown = new Map(); }
  frame(game, scene) {
    const L = game.loosebig;
    if (!L || (!L.rolling.length && !this.shown.size)) return;
    const on = scene === game.world;
    for (const [e, o] of this.shown) if (!on || !L.rolling.includes(e)) { this.view.scene.remove(o.root); this.shown.delete(e); }
    if (!on) return;
    for (const e of L.rolling) {
      let o = this.shown.get(e);
      const yaw = e.r * Math.PI / 2;
      if (!o) {
        const root = new THREE.Group(), turn = new THREE.Group(), m = modelMeshes(e.id), up = e.roll ? LOG.r : 0;
        m.position.y = -up; turn.add(m); root.add(turn); root.rotation.y = yaw;
        this.view.scene.add(root);
        this.shown.set(e, (o = { root, turn, up, x: NaN, y: 0 }));
      }
      L.at(e, AT);
      if (e.roll && o.x === o.x) o.turn.rotation.x += ((AT.x - o.x) * Math.sin(yaw) + (AT.y - o.y) * Math.cos(yaw)) / LOG.r;
      o.x = AT.x; o.y = AT.y;
      o.root.position.set(game.player ? nearX(AT.x, game.player.x) : AT.x, AT.h + o.up, AT.y);
    }
  }
}
