// Experience and levels, as in Minecraft: mining coal and gems, killing creatures, taking what is smelted out of the
// furnace, fishing, feeding the animals so they have young, cooking and trading with the neighbours give
// experience, and each level costs more than the previous one. The levels are spent at the anvil.
// On dying they are lost (except with keepInventory). It belongs to each one, like the health; the green bar, in
// survival.
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';

// What it costs to go from level l to the next, and what one must have in total to reach l
export const xpFor = l => (l >= 31 ? 9 * l - 158 : l >= 16 ? 5 * l - 38 : 2 * l + 7);
export const xpTo = l => (l <= 16 ? l * l + 6 * l : l <= 31 ? 2.5 * l * l - 40.5 * l + 360 : 4.5 * l * l - 162.5 * l + 2220);
export const roll = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
// What each thing gives: on mining (if it drops this), on killing and, for each one, on taking it out of the furnace or
// the still
export const XP_ORE = { carbon: [0, 2], amatista: [3, 7], esmeralda: [3, 7], rubi: [3, 7], diamante: [3, 7] };
export const XP_MOB = { zombie: [3, 5], murcielago: [1, 2], esqueleto: [5, 5] };

export class Experience {
  constructor(game) {
    this.game = game;
    this.points = 0; this.level = 0; this.into = 0;
    this.part = 0;   // (what is earned in pieces: smelting an ingot gives 0.7)
  }
  reset(save) { this.set(save.xp || 0); this.part = 0; }
  save(out) { out.xp = this.points; }
  set(points) {
    this.points = Math.max(0, Math.floor(points));
    let l = 0;
    while (xpTo(l + 1) <= this.points) l++;
    this.level = l; this.into = this.points - xpTo(l);
    this.paint();
  }
  // Earning experience (n may have decimals: they add up)
  add(n) {
    if (!(n > 0) || !this.game.player) return;
    this.part += n;
    const whole = Math.floor(this.part);
    if (!whole) return;
    this.part -= whole;
    const was = this.level;
    this.set(this.points + whole);
    this.game.gather.float(`+${whole} XP`, '#e8d48a');
    if (this.level > was) { Audio.unlock(); hud.big({ title: t('big.level', { n: this.level }), line: t('xp.level', { n: this.level }) }); }
  }
  // Spending levels (what was carried of the current level is kept). In creative they are not spent
  spend(levels) {
    if (this.game.inv.infinite) return true;
    if (this.level < levels) return false;
    this.set(xpTo(this.level - levels) + Math.min(this.into, xpFor(this.level - levels) - 1));
    return true;
  }
  lose() { this.set(0); this.part = 0; }
  paint() {
    const el = document.getElementById('xp');
    if (!el) return;
    el.querySelector('i').style.width = `${Math.min(100, (this.into / xpFor(this.level)) * 100)}%`;
    el.querySelector('b').textContent = this.level || '';
    el.title = t('xp.bar', { n: String(this.level), into: String(this.into), of: String(xpFor(this.level)) });
  }
}
