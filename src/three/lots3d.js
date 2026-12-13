// The signs of the plots for sale (src/lots.js) in 3D: on each, the inn's «for sale» board on its post (three/inn3d.js saleBoard,
// the same thing anyone could put up), with its price, or whose it is once bought. Only those near the player are made, and they
// are looked at twice a second, not every frame
import { saleBoard } from './inn3d.js';
import { nearX } from '../world/planet.js';

const FAR = 80, EVERY = 30;   // tiles; frames between looks
export class LotsView {
  constructor(view) { this.view = view; this.signs = new Map(); this.t = 0; }
  drop(id) { const s = this.signs.get(id); if (!s) return; this.view.scene.remove(s.board.group); s.board.dispose(); this.signs.delete(id); }
  update(game, scene) {
    if ((this.t -= 1) > 0) return;
    this.t = EVERY;
    const L = game.lots, p = game.player, want = new Map();
    if (L?.on && p && scene === game.world) for (const l of L.rec.list) { const x = nearX(l.sign[0] + 0.5, p.x); if (Math.hypot(x - p.x, l.sign[1] + 0.5 - p.y) < FAR) want.set(l.id, l); }
    for (const id of [...this.signs.keys()]) { const s = this.signs.get(id), l = want.get(id); if (!l || s.at !== `${l.sign}`) this.drop(id); }
    for (const [id, l] of want) {
      const text = L.signText(l);
      let s = this.signs.get(id);
      if (!s) {
        s = { board: saleBoard(text), at: `${l.sign}` };
        // (its faces across the plot's edge it stands on: read from the path or the road beside it)
        const sy = l.sign[1], side = sy === l.y1 - 1 || sy === l.y0 ? 0 : Math.PI / 2;
        s.board.group.rotation.y = side;
        this.view.scene.add(s.board.group);
        this.signs.set(id, s);
      } else s.board.setText(text);
      const x = nearX(l.sign[0] + 0.5, p.x), y = l.sign[1] + 0.5;
      s.board.group.position.set(x, this.view.groundY(scene, x, y), y);
    }
  }
}
