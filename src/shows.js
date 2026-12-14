// Shows in the plaza some nights (PENDIENTES.md #9). About two nights a week (by the village day, the same for everybody),
// from 21:00 to 22:30, a neighbour performs in the plaza (Eusebio tells stories, Inés sings, Dani juggles) and the others
// walk there and stand round in a half circle to watch; then their routine takes them home. neighbors.js whereAt asks here
// first (at). For the player: the evening before it is said in the feed, and close to it, the show is heard and seen (now
// and then the performer gestures and the crowd cheers).
import { WALK_NODES } from './world/village.js';
import { dxOf } from './world/planet.js';
import { SPEED, slotAt, roadBetween, makeSpot, along } from './routines.js';
import { PEOPLE } from './neighbors.js';   // (a cycle, read only inside functions)
import { ihash } from './util.js';
import { festivalOn, festivalForced } from './festivals.js';
import { HarvestContest } from './harvestdeco.js';
import { hud } from './ui/hud.js';
import { t } from './i18n.js';

const HOUR = 36e5, DAY = 864e5, FROM = 21, TO = 22.5, LEAVE = 0.5, CHANCE = 0.3;
const ACTS = [['eusebio', 'stories'], ['ines', 'songs'], ['dani', 'juggling']];
const CROWD = ['rosa', 'bruno', 'dani', 'ines', 'eusebio', 'paco', 'anselmo'];
const STAGE = () => WALK_NODES.plaza;

// The show of a village day, or null: [performer, act]
export function showOf(day) {
  const F = festivalOn(undefined, true);   // (by the calendar: a forced festival, ?fiesta, is a look only)
  if (F) return [ACTS[Math.floor(ihash(day, 10, 4242) * ACTS.length)][0], F.act];   // (on a festival, every night, its act)
  if (ihash(day, 9, 4242) >= CHANCE) return null;
  return ACTS[Math.floor(ihash(day, 10, 4242) * ACTS.length)];
}
const spots = new Map();
function spotOf(id, i, n, who) {
  const k = `show:${who}:${id}`;
  let s = spots.get(k);
  if (s) return s;
  const [x, y] = STAGE();
  if (id === who) s = makeSpot({ key: k, kind: 'show', goal: 'show', node: 'plaza', via: [[x, y - 1.6]], yaw: 0 });
  else {
    const a = Math.PI * (0.15 + 0.7 * (n > 1 ? i / (n - 1) : 0.5)), r = 3.4;
    s = makeSpot({ key: k, kind: 'show', goal: 'show', node: 'plaza', via: [[x + Math.cos(a) * r, y - 1.6 + Math.sin(a) * r]], yaw: Math.PI });
  }
  spots.set(k, s);
  return s;
}

export class Shows {
  constructor(game) { this.game = game; this.told = -1; this.t = 0; this.cache = new Map(); }
  // (neighbors.js whereAt) Where a neighbour is during a show (village ms), or null
  at(id, ms) {
    const day = Math.floor(ms / DAY), h = (ms - day * DAY) / HOUR, S = showOf(day);
    if (!S || h < FROM - LEAVE || h > TO) return null;
    const crowd = CROWD.filter(c => c !== S[0] && PEOPLE[c]);
    const i = id === S[0] ? -1 : crowd.indexOf(id);
    if (i < 0 && id !== S[0]) return null;
    const leave = day * DAY + (FROM - LEAVE) * HOUR + Math.max(0, i) * 40e3, key = `${day}:${id}`;
    let e = this.cache.get(key);
    if (!e) {
      const spot = spotOf(id, i, crowd.length, S[0]);
      let R = null;
      try { R = roadBetween(slotAt(id, leave).spot, spot); } catch (err) { R = null; }
      e = { spot, R };
      this.cache.set(key, e);
      if (this.cache.size > 64) this.cache.delete(this.cache.keys().next().value);
    }
    if (ms < leave) return null;
    const s = e.spot;
    if (e.R) { const d = (ms - leave) / 1000 * SPEED; if (d < e.R.len) { const [x, y, dx, dy, z] = along(e.R, d); return { x, y, z, dx, dy, spot: s, moving: true, yaw: null }; } }
    else if (h < FROM) return null;
    return { x: s.x, y: s.y, dx: 0, dy: 0, spot: s, moving: false, yaw: s.yaw };
  }
  update(dt) {
    const g = this.game, p = g.player, ms = g.days?.now;
    if (!p || !Number.isFinite(ms) || g.scene !== g.world || (this.t += dt) < 2) return;
    this.t = 0;
    const day = Math.floor(ms / DAY), h = (ms - day * DAY) / HOUR, S = showOf(day), F = festivalOn();
    const [x, y] = STAGE(), near = Math.hypot(dxOf(x, p.x), y - p.y) < 60;
    // (a festival: said once a real day, on coming to the village)
    const real = Math.floor(Date.now() / DAY);
    // (not for a forced one, ?fiesta: it has no nightly show, as showOf goes by the calendar)
    if (F && near && this.fest !== real && !festivalForced()) { this.fest = real; hud.feed?.push?.({ kind: 'world', key: 'fest', text: t(`fest.${F.id}`) }); }
    // (the harvest: the pumpkin contest at its table in the evening, harvestdeco.js)
    if (F?.id === 'harvest') { try { (this.contest ||= new HarvestContest()).update(g, ms); } catch (e) { console.warn('harvest contest', e); } }
    if (!S) return;
    // (said once, from 19:00, to who is in the village)
    if (this.told !== day && h >= 19 && h < TO && near) {
      this.told = day;
      hud.feed?.push?.({ kind: 'world', key: 'show', text: t('show.tonight', { who: PEOPLE[S[0]]?.name || S[0], act: t(`show.act.${S[1]}`) }) });
    }
    if (h < FROM || h > TO || Math.hypot(dxOf(x, p.x), y - p.y) > 18) return;
    const N = g.neighbors, list = N?.people || [];
    const actor = list.find(q => q.id === S[0]);
    if (actor && Math.random() < 0.5) N.gesture(S[0], actor.entity || actor, S[1] === 'songs' || S[1] === 'carols' || S[1] === 'dance' ? 'cheer' : S[1] === 'juggling' || S[1] === 'parade' ? 'point' : 'think');
    for (const q of list) if (q.id !== S[0] && CROWD.includes(q.id) && Math.random() < 0.12) N.gesture(q.id, q.entity || q, 'cheer');
  }
}
