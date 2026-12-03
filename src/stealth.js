// Stealth (the user, 2026-11-29: GTA's «sigilo»). Each neighbour (Ramiro and Nilo too) notices you little by little, as
// the wild animals do (senses.js), by what they see and hear of you: how much of you there is to see (crouched or standing,
// still or moving: EXPO, here), the light (by night, outside, much less), how far, whether you are in front of them and
// not behind a wall, and the noise of your gait. Their awareness goes from 0 to 1; from SEEN on they have seen you.
// Witnesses (reputation.js witness: a theft from a house or a stall) are only those who have seen you; Ramiro sees you
// (law.js sees) only then too, so crouching in the dark round a corner loses him; the chest's guards (mobs.js) do not go
// after someone crouched unless they are very near. An eye in the middle above shows it while you go crouched: empty,
// nobody has noticed you; filling, somebody is; red, they have seen you. Only your own: each game works out its player's.
import { NOISE } from './senses.js';
import { nearX } from './world/planet.js';

export const SEEN = 0.5;
// (how much of you a person sees: more than an animal, which takes a still crouched shape for a bush)
const EXPO = { pose: 0.3, crouchStill: 0.3, crouch: 0.45, still: 0.6, walk: 0.8, jog: 0.9, sprint: 1 };
const SIGHT = 15, BASE = 3, CONE = Math.cos(65 * Math.PI / 180), NIGHT = 0.4, NIGHT_IN = 0.8;
const RISE = 1.8, HEAR = 0.8, HEAR_CAP = 0.45, DECAY = 0.3, EVERY = 0.1, AROUND = 24;

export class Stealth {
  constructor(game) { this.game = game; this.aware = new Map(); this.t = 0; this.max = 0; this.el = null; }
  reset() { this.aware.clear(); this.max = 0; this.paint(); }
  get p() { return this.game.player; }
  // How much of you there is to see (0..1) and how much is heard (0..1), as you go now
  exposure(p = this.p) {
    const moving = Math.hypot(p.vx || 0, p.vy || 0) > 0.3, gait = p.gait || 0;
    if (p.pose) return { expo: EXPO.pose, noise: 0 };
    if (p.crouch) return { expo: moving ? EXPO.crouch : EXPO.crouchStill, noise: moving ? NOISE.crouch : 0 };
    if (!moving) return { expo: EXPO.still, noise: 0 };
    return gait >= 2 ? { expo: EXPO.sprint, noise: NOISE.sprint } : gait === 1 ? { expo: EXPO.jog, noise: NOISE.jog } : { expo: EXPO.walk, noise: NOISE.walk };
  }
  light() { const g = this.game; return g.days?.isNight?.() ? (g.indoors || g.underRoof ? NIGHT_IN : NIGHT) : 1; }
  // Who can notice you: the neighbours out and awake, and Nilo
  watchers() {
    const g = this.game, w = g.world, out = [];
    if (!w || g.scene !== w) return out;
    if (w.nilo && !w.nilo.hidden && !w.nilo.down) out.push(['nilo', w.nilo]);
    for (const n of g.neighbors?.people || []) if (!n.hidden && !n.asleep && !n.down) out.push([n.id, n]);
    return out;
  }
  update(dt) {
    const g = this.game, p = this.p;
    if (!p || g.mode !== 'play') { this.paint(); return; }
    if ((this.t -= dt) > 0) return;
    const h = EVERY - this.t; this.t = EVERY;
    const { expo, noise } = this.exposure(p), lit = this.light(), range = BASE + SIGHT * expo * lit, hearR = 1.2 + 5 * noise;
    const w = g.world, seen = new Set();
    let max = 0;
    for (const [id, n] of this.watchers()) {
      const dx = nearX(p.x, n.x) - n.x, dy = p.y - n.y, d = Math.hypot(dx, dy);
      if (d > AROUND) continue;
      seen.add(id);
      let a = this.aware.get(id) || 0;
      const fx = n.dir?.[0] ?? 0, fy = n.dir?.[1] ?? 1, fl = Math.hypot(fx, fy) || 1;
      const front = d < 0.6 || (dx * fx + dy * fy) / (d * fl) >= CONE, clear = !w.reaches || w.reaches(n.x, n.y, n.x + dx, p.y);
      const sees = front && clear && d < range && !p.inside, hears = d < hearR && !p.inside;
      if (sees) a += (RISE * (1 - d / range) + 0.4) * h;
      else if (hears && a < HEAR_CAP) a = Math.min(HEAR_CAP, a + HEAR * h);
      else a -= DECAY * h;
      a = Math.max(0, Math.min(1, a));
      if (a > 0) this.aware.set(id, a); else this.aware.delete(id);
      max = Math.max(max, a);
    }
    for (const id of [...this.aware.keys()]) if (!seen.has(id)) this.aware.delete(id);
    this.max = max;
    this.paint();
  }
  // Has that one seen you (their id: 'nilo', 'rosa'…)?
  seenBy(id) { return (this.aware.get(id) || 0) >= SEEN; }
  // The eye: shown while crouched on foot (or while somebody is noticing you crouched)
  paint() {
    if (typeof document === 'undefined') return;
    const g = this.game, p = this.p, on = !!p && g.mode === 'play' && !!p.crouch && !p.mount && !p.swim && !p.boat && document.body.classList.contains('playing');
    if (!this.el) {
      if (!on) return;
      const st = document.createElement('style');
      st.textContent = `#stealth-eye{position:fixed;left:50%;top:64px;transform:translateX(-50%);width:44px;height:26px;pointer-events:none;z-index:30;opacity:0;transition:opacity .25s}
#stealth-eye.on{opacity:.92}#stealth-eye svg{width:100%;height:100%;filter:drop-shadow(0 1px 2px rgba(0,0,0,.6))}`;
      document.head.appendChild(st);
      const el = (this.el = document.createElement('div'));
      el.id = 'stealth-eye';
      el.innerHTML = `<svg viewBox="0 0 44 26"><defs><clipPath id="se-c"><path d="M2 13 Q22 -6 42 13 Q22 32 2 13Z"/></clipPath></defs>
<path d="M2 13 Q22 -6 42 13 Q22 32 2 13Z" fill="rgba(0,0,0,.35)" stroke="#fff" stroke-width="2"/>
<rect class="se-fill" x="0" y="26" width="44" height="26" clip-path="url(#se-c)" fill="#fff"/>
<circle cx="22" cy="13" r="4.5" fill="none" stroke="#fff" stroke-width="2"/></svg>`;
      document.body.appendChild(el);
    }
    this.el.classList.toggle('on', on);
    if (!on) return;
    const k = this.max, fill = this.el.querySelector('.se-fill'), col = k >= SEEN ? '#e0483c' : k > 0.2 ? '#f0b44a' : '#ffffff';
    fill.setAttribute('y', String(26 - 26 * Math.min(1, k / SEEN)));
    fill.setAttribute('fill', col);
    for (const s of this.el.querySelectorAll('path,circle')) s.setAttribute('stroke', k >= SEEN ? '#e0483c' : '#fff');
  }
}
