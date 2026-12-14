// The «for sale» boards of the hamlets' houses (src/hamlethouses.js) in 3D: the inn's board on its post (three/inn3d.js saleBoard,
// the same thing anyone could put up), with its price, or «yours» once bought. Only those round the player, looked at twice a second
import { saleBoard } from './inn3d.js';
import { nearX } from '../world/planet.js';

const EVERY = 30;   // frames between looks
export class HamletHousesView {
  constructor(view) { this.view = view; this.signs = new Map(); this.t = 0; this.want = new Set(); }
  drop(key) { const s = this.signs.get(key); if (!s) return; this.view.scene.remove(s.board.group); s.board.dispose(); this.signs.delete(key); }
  update(game, scene) {
    if ((this.t -= 1) > 0) return;
    this.t = EVERY;
    const H = game.hamletHouses, p = game.player, list = H?.on && p && scene === game.world ? H.around() : null, want = this.want;
    want.clear();
    if (list) for (const s of list) want.add(s.key);
    for (const key of [...this.signs.keys()]) if (!want.has(key)) this.drop(key);
    if (!list) return;
    for (const s of list) {
      const text = H.signText(s);
      let b = this.signs.get(s.key);
      if (!b) {
        b = { board: saleBoard(text) };
        b.board.group.rotation.y = s.yaw;
        this.view.scene.add(b.board.group);
        this.signs.set(s.key, b);
      } else b.board.setText(text);
      const x = nearX(s.sx, p.x);
      b.board.group.position.set(x, this.view.groundY(scene, x, s.sy), s.sy);
    }
  }
}
