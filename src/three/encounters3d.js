// What an encounter on the road has that is not a person (../encounters.js): the pedlar's cart lying on its side in the ditch,
// and set on its wheels as the two of you push it (tip, 1 on its side, 0 standing), the driven cart's own model (cart3d.js).
import { cartDriven } from './cart3d.js';
import { nearX } from '../world/planet.js';

const TIP = 1.42;   // rad: on its side, a little past upright onto the ground

export class EncounterView {
  constructor(view) { this.view = view; this.cart = null; this.of = null; }
  update(game, scene) {
    const E = game.encounters?.cur, C = E?.cart, v = this.view;
    if (!C || scene !== game.world) { if (this.cart) { v.scene.remove(this.cart); this.cart = null; this.of = null; } return; }
    if (!this.cart || this.of !== E) {
      if (this.cart) v.scene.remove(this.cart);
      this.cart = cartDriven('cart::0:d'); this.of = E;
      v.scene.add(this.cart);
    }
    const g = this.cart, me = game.player, x = me ? nearX(C.x, me.x) : C.x;
    g.position.set(x, v.groundY(scene, C.x, C.y) + 0.45 * C.tip, C.y);
    g.rotation.set(0, C.yaw, TIP * C.tip, 'YXZ');
  }
}
