// Paid day jobs (ROADMAP FASE 3 «Trabajos con jornal»; ?jornal=0: none of this): a fisherman's day. Lía cannot keep up with
// the tavern's order; fish for her and bring Anselmo N fish (any kind, not gone off) before 20:00. He pays each fish as it
// comes, at its price (stackPrice: its weight and how fresh it is), and Lía the day's wage at the end, to each of the crew.
// Once a day, offered only from early morning to the afternoon (why 'late').
//   j.data: { n (how many), got (how many he has), door: [x, y] (the tavern's door: world/village.js WALK_NODES) }
// Handing them over is an event ('give', n) that whoever decides takes only from one of the crew at the door, up to what is
// still missing (extra.took); this game then takes that many out of the inventory and is paid for them.
import { WALK_NODES } from '../world/village.js';
import { dxOf, wrapX } from '../world/planet.js';
import { isFish, plain, stateOf } from '../catch.js';
import { stackPrice } from '../economy.js';
import { madridMs } from '../time.js';
import { Audio } from '../audio.js';
import { hud } from '../ui/hud.js';
import { t } from '../i18n.js';

export const WAGE = 60, FISH_N = 4, FROM_H = 5, LAST_H = 17, END_H = 20, GIVE_R = 3, SPOT = [0.75, 2.3];   // (SPOT: the box the cursor aims at on the door)
const r2 = v => Math.round(v * 100) / 100;
const good = s => isFish(s.id) && plain(s) && stateOf(s) !== 'rotten';
function have(g) { let n = 0; for (const s of g.inv.slots) if (s && good(s)) n += s.n; return n; }
// Takes k good fish out (the oldest first, inventory.js) and returns what they are worth
function takeFish(g, k) {
  let worth = 0;
  const took = (s, q) => { worth += stackPrice(s) * q; };
  for (let guard = 0; k > 0 && guard < 64; guard++) {
    const s = g.inv.slots.find(x => x && good(x));
    if (!s) break;
    const m = Math.min(k, g.inv.count(s.id, good));
    if (m <= 0) break;
    g.inv.remove(s.id, m, good, took);
    k -= m;
  }
  return Math.round(worth);
}
const hourOf = g => g.days?.hour ?? 12;

export const fishday = {
  id: 'fishday', giver: 'lia', pay: WAGE, ms: (END_H - FROM_H) * 36e5, daily: true, hearts: 1, rep: 'newcomer',   // (a one-day job: missions.js locked)
  stages: ['bring'],
  closed: () => false,
  payText: () => t('job.fishday.pay', { n: WAGE }),
  windowText: () => t('job.fishday.window', { h: END_H }),
  params: (g, j) => ({ n: j.data.n, got: j.data.got | 0, h: END_H }),
  why(g) { const h = hourOf(g); return h < FROM_H || h >= LAST_H ? 'late' : null; },
  start(g, j) {
    const door = WALK_NODES.tavern_door, h = hourOf(g);
    if (!Array.isArray(door) || h < FROM_H || h >= LAST_H) return false;
    j.until = madridMs() + Math.round((END_H - h) * 36e5);
    j.site = { x: r2(door[0]), y: r2(door[1]) };
    j.data = { n: FISH_N, got: 0, door: [r2(door[0]), r2(door[1])] };
    return true;
  },
  onEvent(g, j, ev, by, c, extra) {
    if (ev !== 'give' || j.done || !j.crew.includes(by) || !g.missions.near(by, j.data.door[0], j.data.door[1], GIVE_R + 1)) return false;
    const got = j.data.got | 0, k = Math.min(Math.max(0, c.n | 0), j.data.n - got);
    if (k <= 0) return false;
    j.data = { ...j.data, got: got + k };
    extra.took = k;
    if (got + k >= j.data.n) g.missions.finish(j, 'ok', { by });
    return true;
  },
  reward: () => ({ coins: WAGE }),
  // The tavern's door, if you stand at it with the day on (null)
  spot(g, p) {
    const j = g.missions.active;
    if (j?.kind !== 'fishday' || j.done || !p) return null;
    const d = j.data.door;
    return Math.hypot(dxOf(d[0], p.x), d[1] - p.y) <= GIVE_R ? d : null;
  },
  // (with a mouse) The door aimed at: a box round its doorway, over the door's own, so E hands the fish over there
  aimables(g, p, box) { const d = this.spot(g, p); return d ? [{ kind: 'sys', e: null, box: box(d[0], d[1], SPOT[0], SPOT[0], 0, SPOT[1]), act: () => this.interact(g, p) }] : null; },
  interact(g, p) {
    if (!this.spot(g, p)) return null;
    const j = g.missions.active, need = j.data.n - (j.data.got | 0), n = Math.min(have(g), need);
    if (n <= 0) return { text: t('job.fishday.short', { n: need }), run: () => Audio.error() };
    return { text: t('job.fishday.give', { n }), run: () => g.missions.event('give', { n }, (ok, extra) => {
      if (!ok) { Audio.error(); return; }
      const worth = takeFish(g, Math.min(n, (extra?.took | 0) || n));
      if (worth > 0) { g.addMoney(worth); hud.toast(t('job.fishday.sold', { n: worth }), 'money'); }
      Audio.place?.();
      g.onSave?.();
    }) };
  },
  goal(g, j) { return { x: wrapX(j.data.door[0]), y: j.data.door[1] }; },
  line(g, j) { return `${t('job.fishday.stage.bring', { n: j.data.n, h: END_H })} · ${j.data.got | 0}/${j.data.n} · ${t('job.fishday.carry', { n: have(g) })}`; },
};
