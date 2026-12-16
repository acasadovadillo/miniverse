// The hat comes off (queue K 15, Red Dead): the straw hat in a strong wind or at a gallop, any hat (but the headscarf and a
// helmet, tied on) with a blow to the head, a fall or a knock-out, or swimming. It lands on the ground, downwind if the
// wind took it, and is picked up as any dropped thing (gather.js drops: E or walking over it), with its colour and wear.
// Not in creative or as a spectator. Contract: Hats(game) as a system; update(dt); knock(why) takes it off now.
import { t } from './i18n.js';

const LOOSE = new Set(['sombrero', 'gorro', 'cap']);          // (what can come off: the hijab and the helmet are tied)
const BRIM = new Set(['sombrero']);                    // (what the wind and a gallop take: a wide brim)
const WIND_AT = 0.85, WIND_P = 0.03, GALLOP_P = 0.012, BLOW_P = { sombrero: 0.7, gorro: 0.35, cap: 0.5 };

export class Hats {
  constructor(game) { this.game = game; this.t = 0; this.nW = 0; this.wasDown = false; }
  reset() { this.t = 0; this.nW = this.game.combat?.wounds?.list?.length || 0; this.wasDown = false; }
  worn() { const it = this.game.inv?.equip?.cabeza; return it && LOOSE.has(it.id) ? it : null; }
  // Off it comes: onto the ground (downwind, blown, if the wind took it)
  knock(why) {
    const g = this.game, p = g.player, inv = g.inv, it = this.worn();
    if (!p || !it || !g.gather) return false;
    delete inv.equip.cabeza;
    inv.changed?.();
    const W = g.wind, far = why === 'wind' ? 3 + Math.random() * 4 : 0.6 + Math.random() * 0.6;
    const dx = why === 'wind' ? W.x : Math.random() - 0.5, dy = why === 'wind' ? W.y : Math.random() - 0.5, n = Math.hypot(dx, dy) || 1;
    const extra = { color: it.color, ...(it.tear > 0 && { tear: it.tear }), ...(it.soil > 0 && { soil: it.soil }), ...(it.dur !== undefined && { dur: it.dur }) };
    g.gather.addDrop({ id: it.id, extra, x: p.x + dx / n * far, y: p.y + dy / n * far, z: 6, vz: 40, t: -1.5, scene: g.scene });
    g.gather.float(t('hat.off.' + why), '#e8e0c8');
    g.onSave?.();
    return true;
  }
  update(dt) {
    const g = this.game, p = g.player;
    if (!p || g.mode !== 'play' || g.inv?.infinite || g.gamemode === 'spectator') return;
    const it = this.worn(), W = g.combat?.wounds;
    // (a blow to the head: a new head wound since the last look)
    const n = W?.list?.length || 0;
    if (n > this.nW && it) { for (let i = this.nW; i < n; i++) if (W.list[i]?.z === 'head' && Math.random() < (BLOW_P[it.id] ?? 0.3)) { this.knock('blow'); break; } }
    this.nW = n;
    const down = !!p.down;
    if (down && !this.wasDown && it) this.knock('fall');
    this.wasDown = down;
    if ((this.t -= dt) > 0 || !this.worn()) return;
    this.t = 1;
    const hat = this.worn().id;
    if (p.swim) { this.knock('swim'); return; }
    const outside = g.scene === g.world && !g.indoors && !g.underRoof && !p.inside && !p.pose?.vehicle;
    if (BRIM.has(hat) && outside && (g.wind?.s ?? 0) >= WIND_AT && Math.random() < WIND_P) { this.knock('wind'); return; }
    if (BRIM.has(hat) && p.mount && g.horse?.galloping && Math.random() < GALLOP_P) this.knock('gallop');
  }
}
