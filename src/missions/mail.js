// The mail (PENDIENTES.md: odd jobs): Nilo gives you the village's letters and you leave them at the doors before the time is
// up. A short job, once a day (daily: missions.js counts it by the day, not the week), and better between two: the crew
// shares the round, each door once, and each one of the crew there at the end is paid.
//   j.data: { doors: [[node, x, y]] (where they go: doors of the village of this world, world/village.js WALK_NODES), left: [i] }
// Posting is an event ('post', its door i) that whoever decides the world takes only from one of the crew at that door.
import { WALK_NODES, BOARD } from '../world/village.js';
import { dxOf, wrapX } from '../world/planet.js';
import { ihash } from '../util.js';
import { madridMs } from '../time.js';
import { Audio } from '../audio.js';
import { hud } from '../ui/hud.js';
import { t } from '../i18n.js';

export const PAY = 90, LETTERS = 4, WINDOW = 20 * 6e4, POST_R = 3, SPOT = [0.75, 2.3];   // (SPOT: the box the cursor aims at on a door waiting, half its side and its height)
const DOORS = ['door_rosa', 'door_bruno', 'tavern_door', 'shop_front', 'chapel_door', 'door_law', 'door_dani', 'door_clinic'];
const r2 = v => Math.round(v * 100) / 100;
const placeOf = node => t(`job.mail.place.${node}`);
const near = (p, d) => !!p && Math.hypot(dxOf(d[1], p.x), d[2] - p.y) <= POST_R;

export const mail = {
  id: 'mail', giver: 'nilo', pay: PAY, ms: WINDOW, daily: true, hearts: 0, rep: 'newcomer',   // (a one-day job: anybody not distrusted, missions.js locked)
  stages: ['deliver'],
  closed: () => false,
  params: (g, j) => ({ n: j.data.left?.length ?? LETTERS, m: LETTERS }),
  start(g, j) {
    const have = DOORS.filter(k => Array.isArray(WALK_NODES[k]));
    if (have.length < LETTERS) return false;
    const day = Math.floor(madridMs() / 864e5), seed = g.world?.seed | 0, pick = have.slice();
    for (let i = pick.length - 1; i > 0; i--) { const k = Math.floor(ihash(day, i, seed + 77) * (i + 1)); [pick[i], pick[k]] = [pick[k], pick[i]]; }
    const doors = pick.slice(0, LETTERS).map(k => [k, r2(WALK_NODES[k][0]), r2(WALK_NODES[k][1])]);
    j.site = { x: BOARD.x, y: BOARD.y };
    j.data = { doors, left: doors.map((_, i) => i) };
    return true;
  },
  // (whoever decides) A letter left at door i by one of the crew who is there
  onEvent(g, j, ev, by, c) {
    if (ev !== 'post' || j.done || !j.crew.includes(by)) return false;
    const i = c.i | 0, d = j.data.doors?.[i];
    if (!d || !j.data.left.includes(i) || !g.missions.near(by, d[1], d[2], POST_R + 1)) return false;
    j.data = { ...j.data, left: j.data.left.filter(k => k !== i) };
    if (!j.data.left.length) g.missions.finish(j, 'ok', {});
    return true;
  },
  reward: () => ({ coins: PAY }),
  // The door still waiting for its letter that you stand at, or -1
  spot(g, p) {
    const j = g.missions.active;
    if (j?.kind !== 'mail' || j.done || !p) return -1;
    for (const k of j.data.left) if (near(p, j.data.doors[k])) return k;
    return -1;
  },
  // (with a mouse) That door is aimed at: a box round its doorway, over the door's own, so E leaves the letter there
  aimables(g, p, box) {
    const i = this.spot(g, p), d = i >= 0 && g.missions.active.data.doors[i];
    return d ? [{ kind: 'sys', e: null, box: box(d[1], d[2], SPOT[0], SPOT[0], 0, SPOT[1]), act: () => this.interact(g, p) }] : null;
  },
  // E at a door still waiting for its letter: leave it
  interact(g, p) {
    const i = this.spot(g, p);
    if (i < 0) return null;
    const j = g.missions.active, d = j.data.doors[i];
    return { text: t('job.mail.post', { place: placeOf(d[0]) }), run: () => g.missions.event('post', { i }, ok => {
      if (!ok) { Audio.error(); return; }
      Audio.place?.();
      hud.feed?.push?.({ kind: 'world', key: 'mail', text: t('job.mail.posted', { place: placeOf(d[0]), n: Math.max(0, (g.missions.get(j.id)?.data.left.length ?? 0)) }) });
    }) };
  },
  // The nearest door still waiting
  goal(g, j) {
    const p = g.player, L = (j.data.left || []).map(i => j.data.doors[i]).filter(Boolean);
    if (!L.length) return null;
    const d = p ? L.reduce((a, b) => (Math.hypot(dxOf(a[1], p.x), a[2] - p.y) <= Math.hypot(dxOf(b[1], p.x), b[2] - p.y) ? a : b)) : L[0];
    return { x: wrapX(d[1]), y: d[2] };
  },
  line(g, j) {
    const G = this.goal(g, j), d = G && j.data.doors.find(q => wrapX(q[1]) === G.x && q[2] === G.y);
    return `${t('job.mail.stage.deliver')}${d ? ` · ${placeOf(d[0])}` : ''} · ${t('job.mail.left', { n: j.data.left.length, m: LETTERS })}`;
  },
};
