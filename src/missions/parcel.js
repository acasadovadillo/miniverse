// Paid day jobs (ROADMAP FASE 3 «Trabajos con jornal»; ?jornal=0: none of this): a delivery. Rosa knows of a parcel waiting at
// one door of the village for another; pick it up and carry it across before the time is up. Paid on arrival, with a tip if
// it got there quickly. A job of missions.js like the mail: one every few hours (every), better between two.
//   j.data: { from: [node, x, y], to: [node, x, y] (doors of world/village.js WALK_NODES), t0 (ms it began), carrier (who has it) }
// Picking it up and handing it over are events ('pickup', 'drop') that whoever decides takes only from one of the crew at that
// door, and the drop only from whoever carries it.
import { WALK_NODES } from '../world/village.js';
import { dxOf, wrapX } from '../world/planet.js';
import { ihash } from '../util.js';
import { madridMs } from '../time.js';
import { Profile } from '../accounts.js';
import { Audio } from '../audio.js';
import { hud } from '../ui/hud.js';
import { t } from '../i18n.js';

export const PAY = 35, TIP = 12, WINDOW = 12 * 6e4, FAST = 5 * 6e4, EVERY = 3 * 36e5, AT_R = 3, MIN_D = 12, SPOT = [0.75, 2.3];   // (SPOT: the box the cursor aims at on the door)
const DOORS = ['door_rosa', 'door_bruno', 'tavern_door', 'shop_front', 'chapel_door', 'door_law', 'door_dani', 'door_clinic'];
const r2 = v => Math.round(v * 100) / 100;
const me = () => Profile.id || 'me';
const placeOf = node => t(`job.mail.place.${node}`);   // (the mail's names of the doors)
const at = (p, d) => !!p && !!d && Math.hypot(dxOf(d[1], p.x), d[2] - p.y) <= AT_R;
const fastLeft = j => j.data.t0 + FAST - madridMs();

export const parcel = {
  id: 'parcel', giver: 'rosa', pay: PAY, ms: WINDOW, daily: true, every: EVERY, hearts: 1, rep: 'newcomer',   // (a one-day job: missions.js locked)
  stages: ['pickup', 'deliver'],
  closed: () => false,
  payText: () => t('job.parcel.pay', { n: PAY, tip: TIP }),
  params: (g, j) => ({ from: placeOf(j.data.from?.[0]), to: placeOf(j.data.to?.[0]) }),
  start(g, j) {
    const have = DOORS.filter(k => Array.isArray(WALK_NODES[k]));
    if (have.length < 2) return false;
    const slot = Math.floor(madridMs() / EVERY), seed = g.world?.seed | 0;
    const a = have[Math.floor(ihash(slot, 1, seed + 313) * have.length)];
    const far = have.filter(k => k !== a && Math.hypot(dxOf(WALK_NODES[k][0], WALK_NODES[a][0]), WALK_NODES[k][1] - WALK_NODES[a][1]) >= MIN_D);
    const L = far.length ? far : have.filter(k => k !== a), b = L[Math.floor(ihash(slot, 2, seed + 313) * L.length)];
    const from = [a, r2(WALK_NODES[a][0]), r2(WALK_NODES[a][1])], to = [b, r2(WALK_NODES[b][0]), r2(WALK_NODES[b][1])];
    j.site = { x: from[1], y: from[2] };
    j.data = { from, to, t0: madridMs(), carrier: null };
    return true;
  },
  onEvent(g, j, ev, by) {
    if (j.done || !j.crew.includes(by)) return false;
    const D = j.data;
    if (ev === 'pickup') {
      if (j.stage !== 'pickup' || !g.missions.near(by, D.from[1], D.from[2], AT_R + 1)) return false;
      j.data = { ...D, carrier: by };
      g.missions.stage(j, 'deliver');
      return true;
    }
    if (ev === 'drop') {
      if (j.stage !== 'deliver' || D.carrier !== by || !g.missions.near(by, D.to[1], D.to[2], AT_R + 1)) return false;
      g.missions.finish(j, 'ok', { by, fast: madridMs() - D.t0 <= FAST });
      return true;
    }
    return false;
  },
  // (whoever carries it leaves the job: the parcel is left back where it was, for the others)
  quitted(g, j, by) { if (j.data.carrier === by) { j.data = { ...j.data, carrier: null }; j.stage = 'pickup'; } },
  inHands: (j, id) => j.stage === 'deliver' && j.data.carrier === id,
  reward: j => ({ coins: PAY + (j.done?.fast ? TIP : 0) }),
  // The door you stand at where the parcel is to be picked up or left by you, or null
  spot(g, p) {
    const j = g.missions.active;
    if (j?.kind !== 'parcel' || j.done || !p) return null;
    const D = j.data;
    return j.stage === 'pickup' && at(p, D.from) ? D.from : j.stage === 'deliver' && D.carrier === me() && at(p, D.to) ? D.to : null;
  },
  // (with a mouse) That door aimed at: a box round its doorway, over the door's own, so E picks it up or leaves it there
  aimables(g, p, box) { const d = this.spot(g, p); return d ? [{ kind: 'sys', e: null, box: box(d[1], d[2], SPOT[0], SPOT[0], 0, SPOT[1]), act: () => this.interact(g, p) }] : null; },
  interact(g, p) {
    if (!this.spot(g, p)) return null;
    const j = g.missions.active, D = j.data;
    if (j.stage === 'pickup' && at(p, D.from)) return { text: t('job.parcel.pick', { place: placeOf(D.from[0]) }), run: () => g.missions.event('pickup', {}, ok => {
      if (!ok) { Audio.error(); return; }
      Audio.place?.();
      g.inv?.hand();   // (what was in the hand, put away: the parcel takes both, carry.js parcel)
      hud.feed?.push?.({ kind: 'world', key: 'parcel', text: t('job.parcel.picked', { place: placeOf(D.to[0]) }) });
    }) };
    if (j.stage === 'deliver' && D.carrier === me() && at(p, D.to)) return { text: t('job.parcel.drop', { place: placeOf(D.to[0]) }), run: () => g.missions.event('drop', {}, ok => {
      if (!ok) { Audio.error(); return; }
      Audio.place?.();
      hud.feed?.push?.({ kind: 'world', key: 'parcel', text: t('job.parcel.dropped') });
    }) };
    return null;
  },
  goal(g, j) { const d = j.stage === 'pickup' ? j.data.from : j.data.to; return d ? { x: wrapX(d[1]), y: d[2] } : null; },
  line(g, j) {
    const D = j.data, m = Math.ceil(fastLeft(j) / 6e4);
    if (j.stage === 'pickup') return t('job.parcel.stage.pickup', { from: placeOf(D.from[0]) });
    const text = t('job.parcel.stage.deliver', { to: placeOf(D.to[0]) });
    return D.carrier !== me() ? `${text} · ${t('job.parcel.other')}` : m > 0 ? `${text} · ${t('job.parcel.tip_left', { m })}` : text;
  },
};
