// Bruno's meadow (PENDIENTES.md: odd jobs): the grass round his house has grown; mow the patch he points at with the scythe
// before the time is up. Once a day (daily), better between two: whoever of the crew mows a tile of the patch counts it.
//   j.data: { tiles: [[tx, ty]] (the patch: the grass tiles nearest his door, outside the house, chosen when it starts),
//     cut: [i] (those mown) }
// Mowing is the scythe's own (gather.js: world.mow); this player's game then tells the job (Missions.mowed), and whoever
// decides counts a tile only from one of the crew near it.
import { HOUSES, WALK_NODES } from '../world/village.js';
import { dxOf, wrapX } from '../world/planet.js';
import { t } from '../i18n.js';

export const PAY = 4500, TILES = 12, WINDOW = 15 * 6e4, R = 9, MOW_R = 4;

export const lawn = {
  id: 'lawn', giver: 'bruno', pay: PAY, ms: WINDOW, daily: true, hearts: 1, rep: 'newcomer',   // (a one-day job: missions.js locked)
  stages: ['mow'],
  closed: () => false,
  params: (g, j) => ({ n: j.data.cut?.length ?? 0, m: TILES }),
  start(g, j) {
    const h = HOUSES.bruno, door = WALK_NODES.door_bruno, w = g.world, day = g.days.dayIndex;
    if (!h || !Array.isArray(door) || !w?.grassAt) return false;
    const found = [];
    for (let dx = -R; dx <= R; dx++) for (let dy = -R; dy <= R; dy++) {
      const tx = Math.floor(door[0] + dx), ty = Math.floor(door[1] + dy);
      if (tx >= h.x0 - 1 && tx <= h.x1 && ty >= h.y0 - 1 && ty <= h.y1) continue;   // (not the house, nor its wall)
      const d = Math.hypot(tx + 0.5 - door[0], ty + 0.5 - door[1]);
      if (d <= R && d >= 1.5 && w.grassAt(tx, ty, day)) found.push([d, tx, ty]);
    }
    if (found.length < TILES) return false;
    found.sort((a, b) => a[0] - b[0]);
    const tiles = found.slice(0, TILES).map(([, tx, ty]) => [tx, ty]);
    j.site = { x: door[0], y: door[1] };
    j.data = { tiles, cut: [] };
    return true;
  },
  onEvent(g, j, ev, by, c) {
    if (ev !== 'mow' || j.done || !j.crew.includes(by)) return false;
    const i = j.data.tiles.findIndex(([x, y]) => x === (c.tx | 0) && y === (c.ty | 0));
    if (i < 0 || j.data.cut.includes(i) || !g.missions.near(by, j.data.tiles[i][0] + 0.5, j.data.tiles[i][1] + 0.5, MOW_R)) return false;
    j.data = { ...j.data, cut: [...j.data.cut, i] };
    if (j.data.cut.length >= TILES) g.missions.finish(j, 'ok', {});
    return true;
  },
  // (this player's game, after the scythe mowed a tile) One of the patch: tell the job
  mowed(g, j, tx, ty) {
    const i = j.data.tiles.findIndex(([x, y]) => x === tx && y === ty);
    if (i >= 0 && !j.data.cut.includes(i)) g.missions.event('mow', { tx, ty });
  },
  reward: () => ({ coins: PAY }),
  // The nearest tile of the patch still to mow
  goal(g, j) {
    const p = g.player, L = j.data.tiles.filter((_, i) => !j.data.cut.includes(i));
    if (!L.length) return null;
    const d = p ? L.reduce((a, b) => (Math.hypot(dxOf(a[0] + 0.5, p.x), a[1] + 0.5 - p.y) <= Math.hypot(dxOf(b[0] + 0.5, p.x), b[1] + 0.5 - p.y) ? a : b)) : L[0];
    return { x: wrapX(d[0] + 0.5), y: d[1] + 0.5 };
  },
  line(g, j) { return `${t('job.lawn.stage.mow')} · ${t('job.lawn.left', { n: j.data.cut.length, m: TILES })}`; },
};
