// The lift (item elevator, B › City; its model, three/citypieces3d.js): one on each storey, one over the other. E in front of it
// or in it asks which floor, and it takes you there: the doors, the hum, the bell. With only one, it goes nowhere: it says so.
// Which floors it reaches is read from what stands there (world/storey.js): nothing is kept
import { hud } from './ui/hud.js';
import { t } from './i18n.js';
import { Audio } from './audio.js';
import { STOREYS, UP_H } from './world/storey.js';
import { dirOf } from './world/fit.js';

export const LIFT = 'elevator';
const OVER = 1.2;          // m: one is over another within this
const FRONT = 1.15;        // m from its middle: where one steps out
const FLOOR_MS = 650;      // what each floor takes
const nap = ms => new Promise(r => setTimeout(r, ms));

// The lifts of the shaft of o, from the ground up: [{ n: the storey, o }] (on the ground, a thing upstairs says so in its upper)
export function shaftOf(world, o) {
  const out = [];
  for (let n = 0, S = world; n < STOREYS && S; n++) {
    const q = S.placedNear(o.x, o.y, OVER).find(p => p.placed === LIFT && (p.upper ?? n) === n);
    if (q) out.push({ n, o: q });
    if (!S.upperAt?.(Math.floor(o.x), Math.floor(o.y)) && n) break;   // (nothing stands over an open floor)
    S = S.upper;
  }
  return out;
}
export const floorName = n => (n ? t('lift.floor', { n }) : t('lift.ground'));

// up: how many floors up o is
export function liftAction(game, o, pick, up = 0) {
  return { text: t('lift.use'), run: () => useLift(game, o, up), alt: pick };
}
async function useLift(g, o, here) {
  if (g.busy || g.carry?.refuse?.()) return;
  const W = g.world, S = shaftOf(W, o), to = S.filter(s => s.n !== here).reverse();
  if (!to.length) { g.gather.float(t('lift.alone'), '#ffb0a0'); Audio.error(); return; }
  g.busy = true;
  try {
    const i = await hud.ask(t('lift.title'), t('lift.where', { floor: floorName(here) }), [...to.map(s => floorName(s.n)), t('lift.stay')]);
    const T = to[i], p = g.player;
    if (!T || g.scene !== W || !p) return;
    Audio.click?.();
    await hud.fade(true);
    Audio.noiseHit(180, 0.12, 0.5);
    await nap(Math.min(2200, 300 + Math.abs(T.n - here) * FLOOR_MS));
    if (g.scene !== W || g.player !== p) return;
    const [fx, fy] = dirOf(T.o.yaw || 0);
    Object.assign(p, { x: T.o.x + fx * FRONT, y: T.o.y + fy * FRONT, z: T.n * UP_H, vx: 0, vy: 0, vz: 0, climb: null, perch: null });
    g.view3d.snap?.();
    g.lifted = (g.lifted || 0) + 1;   // (src/guide.js)
    Audio.chime?.();
    await nap(120);
  } finally { g.busy = false; await hud.fade(false); g.onSave?.(); }
}
