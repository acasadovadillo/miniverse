// The lasso in the hand (PENDIENTES.md #11; the item 'lasso', items.js). It was thrown at a wild horse and the roll was at once
// (wildhorses.js throwLasso); now it is seen: the arm casts it (gather.js strikeAt, the 'lanzar' gesture), the noose flies
// from the hand in an arc (FLY s, three/lasso3d.js draws it) and only where it lands is it known: round the neck, or on the
// ground, pulled back. And not only wild horses: a cow, a sheep, a goat or a pig that is out (loose, out grazing, one with no
// home) is caught too, and then it is led on the rope as a horse by the reins (horselead.js, which moves it on every game;
// the host's ranch.js leaves it alone meanwhile), tied to a post, a fence or a tree, and let go with E (or the lasso again).
// Whose: one's own, the couple's (horse.ours, the couple rule) or one nobody owns; another player's never (a message).
//
//   wildhorses.lasso = new Lasso(game) (WildHorses ticks it: update, reset). Off with ?lazo=0: the wild horse lasso of before.
//   lasso.target(p)        wildhorses.target with the lasso in the hand: the nearest wild horse or farm animal in reach
//   lasso.fly              the throw on its way, for the art: { a, kind, hit, t, dur, d, mx, my, back } (back >= 0: missed,
//                          the rope being pulled back for BACK s). Local: the others see the arm's gesture (live.js sk)
//   LASSO.KINDS            the farm animals a lasso catches (birds and rabbits, no)
// Playing together: the farm is the host's (livesync.js animals). Catching one writes its 'lead' as taking a horse's reins does
// (the host's guard checks only horses' fields: the rule of whose is this game's, in canRope); a game from before this one
// hosting moves a led cow as a loose one (it does not know a cow can be led): the leader sees it follow all the same
import { apagada } from './opciones.js';
import { t } from './i18n.js';
import { Audio } from './audio.js';
import { aimCenter } from './camera.js';
import { dxOf } from './world/planet.js';

export const LASSO = {
  ID: 'lasso', R: 14, CD: 1.5,            // m it reaches, s between throws (wildhorses.js WH.LASSO_R, LASSO_CD)
  FLY: [0.4, 0.7], BACK: 0.5,             // s the noose flies (by how far), and pulling it back after a miss
  KINDS: new Set(['vaca', 'oveja', 'cabra', 'cerdo']),
  STARTLE: 1.6,                           // s a farm animal missed runs off (whoever runs the world)
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Lasso {
  constructor(game) { this.game = game; this.off = apagada('lazo'); this.fly = null; this.at = -99; }
  reset() { this.fly = null; this.at = -99; }
  get LD() { const L = this.game.horselead; return L && !L.off ? L : null; }
  // (from WildHorses.target, the lasso in the hand, nothing being tamed)
  target(p) {
    const g = this.game, W = g.wildhorses, LD = this.LD;
    if (this.fly) return { tile: null, ok: false, label: '', use: () => {} };   // (the loop in the air: a second press does nothing)
    if (p.mount || p.aboard) return { tile: null, ok: false, label: t('wh.get_down') };
    const led = LD?.mine;
    if (led && !led.def.ride) return { tile: null, ok: true, label: t('lasso.release', { name: led.name }), use: () => LD.letGo() };
    let best = null, bd = LASSO.R, kind = null, refuse = null, rd = LASSO.R;
    for (const b of W?.bands.values() || []) for (const a of b.list) { const d = Math.hypot(dxOf(a.x, p.x), a.y - p.y); if (d < bd) { bd = d; best = a; kind = 'wild'; } }
    if (LD) for (const a of g.ranch?.animals || []) {
      if (!LASSO.KINDS.has(a.type) || a.inside || a.drove || a.rider || a.tie || a.lead) continue;
      const d = Math.hypot(dxOf(a.x, p.x), a.y - p.y);
      if (d >= bd && d >= rd) continue;
      if (!LD.canRope(a)) { if (d < rd && a.owner) { rd = d; refuse = a; } continue; }
      if (d < bd) { bd = d; best = a; kind = 'farm'; }
    }
    if (!best && refuse) {
      const label = t('lasso.not_yours', { name: refuse.name, who: LD.nameOf(refuse.owner) });
      return { tile: null, ok: false, label, use: () => { g.gather.float(label, '#ffb0a0'); Audio.error?.(); } };
    }
    if (!best) return { tile: null, ok: false, label: t('lasso.none') };
    const m = Math.round(bd), a = best;
    return { tile: null, ok: true, label: kind === 'wild' ? t('wh.lasso', { m }) : t('lasso.at', { name: a.name, m }), use: () => this.throw(a, kind) };
  }
  // The arm casts it; the noose leaves the hand at the gesture's moment (HIT_K of 'lanzar')
  throw(a, kind) {
    const g = this.game, p = g.player, now = g.time ?? performance.now() / 1000;
    if (!p || this.fly || now - this.at < LASSO.CD) return;
    if (kind === 'farm') {
      const why = this.LD?.handsFull();
      if (why) { if (why === 'hands') g.gather.float(t('lasso.hands'), '#ffb0a0'); Audio.error?.(); return; }
    }
    this.at = now;
    const dx = dxOf(a.x, p.x), dy = a.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (!p.moving && !p.pose && !aimCenter()) { p.face = { x: dx / d, y: dy / d }; p.dir = [dx / d, dy / d]; }   // (facing it, as a tool's use: gather.js faceUse)
    g.gather.strikeAt(LASSO.ID, () => this.release(a, kind), {}, 'lanzar');
  }
  chance(a, d, kind) {
    if (kind === 'wild') return clamp(1 - d / 16 - (a.flee > 0 ? 0.15 : 0), 0.15, 0.9);
    const v = Math.hypot(a.vx || 0, a.vy || 0);
    return clamp(1.05 - d / 18 - (v > 1.5 ? 0.15 : 0), 0.3, 0.95);
  }
  release(a, kind) {
    const g = this.game, p = g.player;
    if (!p || g.scene !== g.world || p.mount || p.aboard) return;
    const dx = dxOf(a.x, p.x), dy = a.y - p.y, d = Math.hypot(dx, dy) || 1;
    Audio.swish?.();
    const hit = d <= LASSO.R + 2 && Math.random() < this.chance(a, d, kind);
    let mx = a.x, my = a.y;
    if (!hit) {   // (where it falls: to one side of it, short or long)
      const side = (Math.random() < 0.5 ? -1 : 1) * (0.8 + Math.random() * 0.9), along = (Math.random() - 0.6) * 1.6;
      mx = a.x + (-dy / d) * side + (dx / d) * along; my = a.y + (dx / d) * side + (dy / d) * along;
    }
    this.fly = { a, kind, hit, t: 0, dur: clamp(0.36 + d * 0.025, LASSO.FLY[0], LASSO.FLY[1]), d, mx, my, back: -1 };
  }
  update(dt) {
    const g = this.game, p = g.player, LD = this.LD, led = LD?.mine;
    if (led && !led.def.ride && !g.inv.count(LASSO.ID)) LD.letGo();   // (the rope is the lasso: gone from the pockets, let go)
    const F = this.fly;
    if (!F) return;
    if (!p || g.scene !== g.world || p.mount || p.aboard) { this.fly = null; return; }
    if (F.back >= 0) { if ((F.back += dt) >= LASSO.BACK) this.fly = null; return; }
    if ((F.t += dt) < F.dur) return;
    if (F.hit && this.landOn(F)) { this.fly = null; return; }
    F.hit = false; F.back = 0;
    this.missed(F);
  }
  // Round its neck: the wild horse to be worked on the rope (wildhorses.js), the farm animal led
  landOn(F) {
    const g = this.game, a = F.a;
    if (F.kind === 'wild') {
      const W = g.wildhorses;
      if (!W || W.tame || !W.bands.get(a.band)?.list.includes(a)) return false;
      g.gather.float(t('wh.lasso_hit'), '#c8f0b0');
      W.startTame(a, LASSO.ID);
      return !!W.tame;
    }
    const LD = this.LD;
    if (!LD || !g.ranch.animals.includes(a) || a.lead || a.tie || a.inside || a.rider) return false;
    return LD.take(a);
  }
  missed(F) {
    const g = this.game, p = g.player, a = F.a;
    if (F.kind === 'wild') {
      g.gather.float(t('wh.lasso_miss'), '#fff3c0');
      const W = g.wildhorses, b = W?.bands.get(a.band);
      for (const o of b?.list || [a]) if (o.flee <= 0) W.bolt(o);
      return;
    }
    g.gather.float(t('lasso.miss', { name: a.name }), '#fff3c0');
    if (g.live?.guest || a.lead || a.tie) return;   // (the host's: its game moves it)
    const dx = dxOf(a.x, p.x), dy = a.y - p.y, d = Math.hypot(dx, dy) || 1;
    a.panic = g.time + LASSO.STARTLE; a.tx = a.x + dx / d * 4; a.ty = a.y + dy / d * 4; a.wait = 0;
    g.ranch.stopGrazing?.(a);
  }
}
