// The errand against the clock (PENDIENTES.md: odd jobs): Anselmo has run short at the tavern and needs something before his
// customers come; ten minutes to bring it to his door. Once a day (daily), what he needs chosen by the day and the world, so
// it is the same for everybody; between two, either of the crew may hand it over.
//   j.data: { item, n, door: [x, y] (the tavern's door: world/village.js WALK_NODES) }
// Handing it over: this player's game checks it has enough and asks ('give'); whoever decides takes it only from one of the
// crew at the door, and this game takes the things out of the inventory once the answer is yes.
import { WALK_NODES } from '../world/village.js';
import { dxOf, wrapX } from '../world/planet.js';
import { ITEMS } from '../items.js';
import { ihash } from '../util.js';
import { madridMs } from '../time.js';
import { Audio } from '../audio.js';
import { hud } from '../ui/hud.js';
import { t, noun } from '../i18n.js';

export const PAY = 70, WINDOW = 10 * 6e4, GIVE_R = 3, SPOT = [0.75, 2.3];   // (SPOT: the box the cursor aims at on his door, half its side and its height)
const POOL = [['pan', 3], ['manzana', 6], ['huevo', 4], ['leche', 2], ['madera', 10], ['carbon', 4], ['miel', 1], ['sardina', 3]];
const r2 = v => Math.round(v * 100) / 100;
const nm = id => (t('item.' + id) !== 'item.' + id ? noun('item', id) : { name: ITEMS[id]?.name || id });

export const errand = {
  id: 'errand', giver: 'anselmo', pay: PAY, ms: WINDOW, daily: true, hearts: 1, rep: 'newcomer',   // (a one-day job: missions.js locked)
  stages: ['bring'],
  closed: () => false,
  params: (g, j) => ({ n: j.data.n, item: nm(j.data.item) }),
  start(g, j) {
    const door = WALK_NODES.tavern_door;
    if (!Array.isArray(door)) return false;
    const pool = POOL.filter(([id]) => ITEMS[id]), [item, n] = pool[Math.floor(ihash(Math.floor(madridMs() / 864e5), 3, (g.world?.seed | 0) + 211) * pool.length)];
    j.site = { x: r2(door[0]), y: r2(door[1]) };
    j.data = { item, n, door: [r2(door[0]), r2(door[1])] };
    return true;
  },
  onEvent(g, j, ev, by) {
    if (ev !== 'give' || j.done || !j.crew.includes(by) || !g.missions.near(by, j.data.door[0], j.data.door[1], GIVE_R + 1)) return false;
    g.missions.finish(j, 'ok', { by });
    return true;
  },
  reward: () => ({ coins: PAY }),
  // The tavern's door, if you stand at it with the errand on (null)
  spot(g, p) {
    const j = g.missions.active;
    if (j?.kind !== 'errand' || j.done || !p) return null;
    const d = j.data.door;
    return Math.hypot(dxOf(d[0], p.x), d[1] - p.y) <= GIVE_R ? d : null;
  },
  // (with a mouse) The door aimed at: a box round its doorway, over the door's own, so E hands it over there
  aimables(g, p, box) { const d = this.spot(g, p); return d ? [{ kind: 'sys', e: null, box: box(d[0], d[1], SPOT[0], SPOT[0], 0, SPOT[1]), act: () => this.interact(g, p) }] : null; },
  interact(g, p) {
    if (!this.spot(g, p)) return null;
    const j = g.missions.active, { item, n } = j.data, have = g.inv.count(item);
    if (have < n) return { text: t('job.errand.short', { item: nm(item), n: n - have }), run: () => Audio.error() };
    return { text: t('job.errand.give', { item: nm(item), n }), run: () => g.missions.event('give', {}, ok => {
      if (!ok) { Audio.error(); return; }
      g.inv.remove(item, n);
      Audio.place?.();
      hud.feed?.push?.({ kind: 'world', key: 'errand', text: t('job.errand.given') });
    }) };
  },
  goal(g, j) { return { x: wrapX(j.data.door[0]), y: j.data.door[1] }; },
  line(g, j) {
    const have = Math.min(g.inv.count(j.data.item), j.data.n);
    return `${t('job.errand.stage.bring', { item: nm(j.data.item), n: j.data.n })} · ${have}/${j.data.n}`;
  },
};
