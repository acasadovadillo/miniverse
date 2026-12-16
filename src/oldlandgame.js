// The old land of a game brought from the world before the Earth, while it is played (toearth.js makes it, world/keptland.js has the
// generator use it). Here: it goes on in the save (oldLand, shared by all in a shared world: livesync.js SHARED), with which copy the game
// came from (fromBefore) and what there is to tell its player the first time (earthNews, told by ui/menus.js); and the ground is
// levelled to the floors it was not the generator's under (oldLand.pads). game.oldLandGame; reset(save), save(out).
import { CHUNK } from './world/gen.js';
const R = 7;   // (m a floor levels the ground round it: scenes.js PAD_R)

export class OldLandGame {
  constructor(game) {
    this.game = game; this.land = this.from = this.news = null; this.pads = new Map();
    this.layer = { add: () => {}, padTo: (x, y, h, curve) => this.padTo(x, y, h, curve), padNear: (x0, y0, x1, y1) => this.near(x0, y0, x1, y1) };
  }
  reset(save) {
    this.land = save.oldLand || null; this.from = save.fromBefore || null; this.news = save.earthNews || null;
    this.pads.clear();
    for (const q of this.land?.pads || []) { const k = `${Math.floor(q[0] / CHUNK)},${Math.floor(q[1] / CHUNK)}`; if (this.pads.has(k)) this.pads.get(k).push(q); else this.pads.set(k, [q]); }
    const w = this.game.world;
    if (this.pads.size && w && !w.layers.includes(this.layer)) w.layers.push(this.layer);
  }
  save(out) {
    if (this.land) out.oldLand = this.land;
    if (this.from) out.fromBefore = this.from;
    if (this.news) out.earthNews = this.news;
  }
  near(x0, y0, x1, y1) { for (let j = Math.floor((y0 - R) / CHUNK); j <= Math.floor((y1 + R) / CHUNK); j++) for (let i = Math.floor((x0 - R) / CHUNK); i <= Math.floor((x1 + R) / CHUNK); i++) if (this.pads.has(`${i},${j}`)) return true; return false; }
  padTo(x, y, h, curve) {
    let best = R, at = 0;
    for (let j = Math.floor((y - R) / CHUNK); j <= Math.floor((y + R) / CHUNK); j++) for (let i = Math.floor((x - R) / CHUNK); i <= Math.floor((x + R) / CHUNK); i++) for (const [tx, ty, lv] of this.pads.get(`${i},${j}`) || []) {
      const d = Math.hypot(Math.max(0, tx - x, x - tx - 1), Math.max(0, ty - y, y - ty - 1));
      if (d < best) { best = d; at = lv; }
    }
    if (best >= R) return h;
    const g = Math.max(0, at - 0.05);
    return g + (h - g) * curve(best);
  }
}
