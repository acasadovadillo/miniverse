// On the ground, the body loose (the user, 2026-11-29: GTA's «cuerpo con física»): knocked out in a fight (brawl.js), dying
// (combat.js die), a fall from high up (entities.js onFall: here, with its harm in survival) and thrown off a horse
// (horse.js throwOff). The player's p.down says it ({ seq, kind, v, hit, hv, until }); three/ragdoll.js draws the fall and
// three/actors.js runs it, for anyone whose state says so (the others: live.js st.dn; a neighbour: brawl.js). While down
// nothing is done and nobody walks; then up, where the hips lay, getting up over a moment.
import { Audio } from './audio.js';
import { mattressAt } from './entities.js';
import { fallBreak } from './toolwear.js';

export const DOWN_KINDS = ['ko', 'dead', 'fall', 'thrown'];
const GRAVITY = 15;              // (entities.js)
export const FALL_HURT = 3.5;    // m: from this high a landing hurts and throws you down
const FALL_DMG = 2;              // health (of 20) a metre over 3
export const RISE_S = 1.4;       // s getting up (three/ragdoll.js rise)

export class Down {
  constructor(game) { this.game = game; this.seq = 0; }
  get p() { return this.game.player; }
  // kind: DOWN_KINDS. v: the body's speed, [x, up, y] in the game's axes (m/s); s: how long on the ground (dead: until the
  // game says); hit: the point a blow hit ('head', 'torso'…) and hv its speed. False when it cannot be (swimming, riding…)
  knock(kind, { v = [0, 0, 0], s = 3, hit = null, hv = null } = {}) {
    const g = this.game, p = this.p;
    if (!p || !g.scene || p.ghost || g.gamemode === 'spectator' || p.swim || p.boat || p.aboard || p.mount) return false;
    g.doorWalk?.cancel(); g.rest?.cancelWalk?.(); g.prompts?.stop?.();
    if (p.pose) { p.pose = null; p.sleeping = false; p.bathing = false; if (g.rest) { g.rest.back = null; g.rest.hipAt = null; } }
    // (something big in the arms falls with you)
    if (g.carry?.held) { try { const tile = g.carry.dropTile() || [Math.floor(p.x), Math.floor(p.y)]; g.carry.putAt(tile); } catch { /* left as it is */ } }
    p.down = { seq: ++this.seq, kind, v: [v[0], v[1], v[2]], hit, hv, until: kind === 'dead' ? Infinity : g.time + s };
    p.vx = p.vy = 0; p.steer = null; p.crouch = false;
    return true;
  }
  // A landing (entities.js onFall: speed down, m/s): over FALL_HURT, it hurts (survival) and throws you down
  fell(speed) {
    const g = this.game, p = this.p, h = speed * speed / (2 * GRAVITY);
    if (!p || h < FALL_HURT || p.mount || p.swim || p.depth > 0.3 || g.dying || p.down) return;
    Audio.noiseHit(120, 0.25, 0.5);
    if (g.gamemode === 'survival') {
      const dmg = Math.round((h - 3) * FALL_DMG);
      g.combat?.hurt?.(dmg, 'fell', 0);
      if (g.dying) return;
      fallBreak(g, h);   // (eggs, jars and bottles carried may break: toolwear.js)
    }
    this.knock('fall', { v: [p.vx * 0.7, -1.5, p.vy * 0.7], s: 1.2 + Math.min(2.5, h / 4) });
  }
  update() {
    const g = this.game, p = this.p, D = p?.down;
    if (!D || D.kind === 'dead') return;
    if (g.time >= D.until || p.swim) this.getUp();
  }
  // Up where the hips lay (three/ragdoll.js), still for a moment while getting up
  getUp() {
    const g = this.game, p = this.p;
    if (!p?.down) return;
    const R = g.view3d?.actors?.player?.rag, h = R?.ok && !R.up ? R.hip : null;
    if (h && Math.hypot(h.x - p.x, h.z - p.y) < 8 && !g.scene?.blocked?.(h.x, h.z)) {
      p.x = h.x; p.y = h.z;
      // (fallen onto a bed's quilt, ragdoll.js: up on it, not inside it, where its wall would throw one out)
      const M = mattressAt(g.scene?.collidersNear?.(p.x, p.y), p.x, p.y);
      if (M) { p.z = M.h; p.vz = 0; }
    }
    p.down = null;
    p.riseUntil = performance.now() + RISE_S * 1000 * 0.85;
  }
  // (dead and come back somewhere else: no getting up there)
  clear() { const p = this.p; if (p) p.down = null; }
  reset() { this.clear(); }
  get on() { return !!this.p?.down; }
}
