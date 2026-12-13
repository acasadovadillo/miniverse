// Paco's word on the legends (herds.js LEGEND): asked, he tells which way the nearest one lives (its group's bed) and how far,
// and the route is marked there. Not the animal itself: where it sleeps. Working out the herds' cells is slow (about a
// millisecond each), so the search goes a few cells a frame, ring after ring round where you asked, and stops at the
// first ring with one (or at RANGE): meanwhile Paco asks you to come back in a moment. The answer is kept for that place.
import { CELL, LEGEND } from './herds.js';
import { dxOf } from './world/planet.js';
import { dirOf8 } from './lookout.js';
import { talkOptions } from './talk.js';
import { t } from './i18n.js';

const RANGE = 25, PER_FRAME = 4, BUDGET_MS = 4;

export class Legends {
  constructor(game) { this.game = game; this.job = null; this.found = null; }
  // A search round cell (cx, cy): its rings as a list of cells to look at
  start(cx, cy) {
    const cells = [];
    for (let r = 0; r <= RANGE; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) cells.push([cx + dx, cy + dy, r]);
    this.job = { cx, cy, cells, i: 0, best: null, bd: Infinity, ring: -1 };
  }
  update() {
    const J = this.job, H = this.game.wildlife?.herds;
    if (!J || !H) return;
    const t0 = performance.now();
    for (let k = 0; k < PER_FRAME && J.i < J.cells.length && performance.now() - t0 < BUDGET_MS; k++) {
      const [x, y, r] = J.cells[J.i++];
      if (J.best && r > J.ring) { J.i = J.cells.length; break; }   // (a whole ring past the first find: that one is the nearest, near enough)
      let L;
      try { L = H.cell(x, y); } catch (e) { continue; }
      for (const gr of [].concat(L || [])) {
        if (!gr?.bed || !(gr.stags || gr.lone)) continue;
        // (as herds.js seeded decides it)
        if (H.roll(gr.cx, gr.cy, gr.s + (gr.lone ? 901 : 902)) >= (gr.lone ? LEGEND.boar : LEGEND.stag)) continue;
        const d = Math.hypot(gr.bed[0] - (J.cx + 0.5) * CELL, gr.bed[1] - (J.cy + 0.5) * CELL);
        if (d < J.bd) { J.bd = d; J.best = { x: gr.bed[0], y: gr.bed[1], kind: gr.lone ? 'boar' : 'stag' }; J.ring = r; }
      }
    }
    if (J.i >= J.cells.length) { this.found = { cx: J.cx, cy: J.cy, best: J.best }; this.job = null; }
  }
  // (Paco) The answer for where the player is: the legend, null (none near), or undefined (still thinking)
  ask() {
    const p = this.game.player, cx = Math.floor(p.x / CELL), cy = Math.floor(p.y / CELL);
    if (this.found && Math.abs(this.found.cx - cx) <= 2 && Math.abs(this.found.cy - cy) <= 2) return this.found.best;
    if (!this.job || Math.abs(this.job.cx - cx) > 2 || Math.abs(this.job.cy - cy) > 2) this.start(cx, cy);
    return undefined;
  }
}

talkOptions.add({
  id: 'paco_legend', order: 23,
  when: c => c.id === 'paco' && !c.cold && c.game.neighbors.introduced('paco') && !!c.game.legends && !!c.game.wildlife?.herds,
  label: () => t('legend.ask'),
  run: c => {
    const g = c.game, L = g.legends.ask(), p = g.player;
    if (L === undefined) return c.talk.say(c.id, [t('legend.think')]);
    if (!L) return c.talk.say(c.id, [t('legend.none')]);
    g.route?.set?.({ x: L.x, y: L.y, kind: 'point', name: t(`wild.legend_${L.kind}`) });
    const d = Math.hypot(dxOf(L.x, p.x), L.y - p.y), km = Math.max(0.5, Math.round(d / 500) / 2);
    return c.talk.say(c.id, [t(`legend.tell.${L.kind}`, { dir: t(`place.dir.${dirOf8(dxOf(L.x, p.x), L.y - p.y)}`), km })]);
  },
});
