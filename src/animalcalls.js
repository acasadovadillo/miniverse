// The farm and the wild call (ROADMAP FASE 2 «Sonidos que faltan → Otras entidades»): cows, sheep, goats, pigs, hens, ducks,
// swans, foxes and rabbits near you make their sound now and then, played by audio.js (Audio.animal: synthesized, panned, as
// loud as near). Cheap: the animals within NEAR of you are listed every LIST s (one pass over the ranch's and the wildlife's
// lists), and only that short list is looked at, every SCAN s; at most one call every GAP s in all, the nearest due first.
// Each animal its own interval (its species', a few seconds more the farther it is, shorter hungry, a few seconds startled or
// fleeing); asleep at night (shut in, or any once it is dark) none calls but the fox, which calls only then. A rabbit only
// thumps, fleeing. Indoors, as through the walls. Only sound, only here: nothing is saved or sent, and nothing it picks
// changes the world, so its chance is the local Math.random (as the ambience's). Off with ?sonidosanimales=0
import { Audio } from './audio.js';
import { Profile } from './accounts.js';
import { apagada } from './opciones.js';
import { nearX } from './world/planet.js';

export const CALLS = { LIST: 2, SCAN: 0.5, GAP: 0.7, NEAR: 65, FAR_S: 8, HUNGRY: 0.55, SCARED: [2, 5], INDOORS: 0.35 };
// Per species: how far it is heard (m), the seconds between calls, how loud at its loudest; night: calls only at night (the
// fox); flee: calls only startled (the rabbit)
export const VOICE = {
  vaca: { R: 30, every: [30, 90], v: 0.9 },
  oveja: { R: 25, every: [20, 70], v: 0.8 },
  cabra: { R: 25, every: [20, 70], v: 0.8 },
  cerdo: { R: 22, every: [15, 55], v: 0.8 },
  gallina: { R: 20, every: [15, 50], v: 0.7 },
  pato: { R: 22, every: [18, 60], v: 0.75 },
  cisne: { R: 30, every: [40, 120], v: 0.7 },
  zorro: { R: 60, every: [60, 180], v: 0.8, night: true },
  conejo: { R: 10, every: [1.5, 3], v: 0.35, flee: true },
};
const rnd = (a, b) => a + Math.random() * (b - a);

export class AnimalCalls {
  constructor(game) { this.game = game; this.reset(); }
  reset() { this.near = []; this.listT = 0; this.scanT = 0; this.lastAt = -1e9; this.next = new WeakMap(); }
  // Startled or fleeing now
  scared(e, wild) { const t = this.game.time; return wild ? !!(e.flight || e.scared > t) : e.panic > t; }
  // (every LIST s) The animals with a voice within NEAR of the player: [animal, wild?]
  list(p) {
    const g = this.game, out = [], N = CALLS.NEAR;
    const look = (e, wild) => { if (VOICE[e.type] && Math.abs(nearX(e.x, p.x) - p.x) < N && Math.abs(e.y - p.y) < N) out.push([e, wild]); };
    for (const a of g.ranch?.animals || []) look(a, false);
    for (const w of g.wildlife?.list || []) look(w, true);
    this.near = out;
  }
  update(dt) {
    const g = this.game, p = g.player;
    if (Profile.server || apagada('sonidosanimales')) return;
    if ((this.scanT -= dt) > 0) return;
    this.scanT = CALLS.SCAN;
    if (!p || g.mode !== 'play' || !g.world || g.scene !== g.world) { this.near = []; return; }
    if ((this.listT -= CALLS.SCAN) <= 0) { this.listT = CALLS.LIST; this.list(p); }
    const t = g.time || 0, night = !!g.days?.isNight?.(), today = g.ranch?.today;
    let best = null, bestD = Infinity;
    for (const [e, wild] of this.near) {
      const V = VOICE[e.type], d = Math.hypot(nearX(e.x, p.x) - p.x, e.y - p.y), scared = !V.night && this.scared(e, wild);
      if (e.lying) continue;   // (a wild one down, wounded)
      // (asleep: at night, or shut in at night; the fox only at night; the rabbit only fleeing)
      const quiet = V.night ? !night : V.flee ? !scared : night && !scared;
      let at = this.next.get(e);
      if (quiet || d > V.R) { if (at !== undefined && at < t) this.next.delete(e); continue; }
      const gap = scared ? rnd(...CALLS.SCARED) : rnd(...V.every) * (!wild && today !== undefined && e.fedDay !== today ? CALLS.HUNGRY : 1) + (d / V.R) * CALLS.FAR_S;
      // (first heard: somewhere in its interval, so a field of them does not all call at once; startled, soon)
      if (at === undefined || (scared && at > t + CALLS.SCARED[1])) { this.next.set(e, at = t + (scared ? rnd(0, 1) : Math.random() * gap)); }
      if (at > t) continue;
      if (d < bestD) { best = [e, wild, d, scared, gap]; bestD = d; }
    }
    if (!best || t - this.lastAt < CALLS.GAP) return;
    const [e, wild, d, scared, gap] = best, V = VOICE[e.type];
    this.next.set(e, t + gap);
    const inside = !!(g.indoors || p.inside || g.underRoof || p.pose?.shelter?.shut) || (!wild && e.inside);
    const k = V.v * Math.pow(1 - d / V.R, 1.3) * (inside ? CALLS.INDOORS : 1);
    const pan = g.wildlife?.panOf ? g.wildlife.panOf(p, e.x, e.y) : 0;
    if (Audio.animal?.(e.type, pan, k, scared)) this.lastAt = t;
  }
}
