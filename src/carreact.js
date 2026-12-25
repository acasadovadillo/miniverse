// The neighbours (and the players' children) react to motor vehicles (ROADMAP Phase 2, NPC routines: react to vehicles).
//   - Somebody standing or walking within AHEAD m in front of a vehicle going faster than MOVING m/s, in its path, steps
//     aside: a visual offset only (e.vox, e.voy: three/actors.js adds it where the person is drawn), eased in quickly and
//     back slowly. Their x and y, their routine, their schedule and where every game has them are never touched, so the
//     routines stay the same in every game. They look at it meanwhile (lookTarget, as chatter.js: only if nobody else's).
//     The stagecoach (coach.js) asks the same of anybody in its way, further: off the road (coachStep).
//   - Children step further (KID_STEP) and always to the side away from its path. Nothing here hurts anybody: a vehicle
//     only ever knocks players (vehicles.js 'vhit'); neighbours and children are obstacles to its physics (drive.js movers).
//   - A vehicle passing fast (> FAST m/s within SHOUT m) now and then makes a neighbour say a line by their character
//     (npc.car.<temper>, else npc.car: social.js say, a bubble, no stop): once per neighbour every OWN_GAP s, GAP s between
//     two anywhere. Only in this game (local: nothing is sent).
// Cost: nothing unless a vehicle drawn here (vehicles.js shown, the ones within its DRAW_NEAR) moves; then TICK times a
// second the neighbours (a few dozen) and children are looked at, a box test each; the easing runs only over those moved.
// ?reaccionvehiculos=0 (opciones.js) turns it all off.
import { PEOPLE } from './neighbors.js';
import { tList } from './i18n.js';
import { nearX } from './world/planet.js';
import { apagada } from './opciones.js';
import { Settings } from './settings.js';
import { Profile } from './accounts.js';
import { hud } from './ui/hud.js';

const OFF = apagada('reaccionvehiculos');
const TICK = 0.1;          // s between two looks while a vehicle moves
const MOVING = 2;          // m/s: slower, nobody minds it
const FAST = 8;            // m/s: fast enough to be told off
const AHEAD = 3;           // m in front of its bonnet that count as in its way
const HALF_L = 2.35, HALF_W = 0.95;   // m: about half a vehicle's length and width (drive.js SPEC foot)
const CLEAR = 1.3;         // m beyond its side that count as in its path
const STEP = 0.8, KID_STEP = 1.3;     // m at most stepped aside (a child to the edge of the road)
const IN_V = 2.6, OUT_V = 0.7;        // m/s: the step aside, quick; the way back, slow
const HOLD = 1.2;          // s the step is kept after the vehicle last threatened them
const SHOUT = 6;           // m: near enough to call out at it
const OWN_GAP = 120;       // s (game time) between two lines of the same neighbour
const GAP = 25;            // s between two lines of anybody
const LIFE = 3;            // s a line's bubble stays
const GESTURE = { kind: 'flinch', cheerful: 'wave', shy: 'flinch', gruff: 'fist', wry: 'shrug' };

export class CarReact {
  constructor(game) {
    this.game = game;
    this.off = OFF;
    this.acc = 0;
    this.moved = new Set();   // the people with a step aside on (or easing back)
    this.saidAt = {};         // neighbour id → game.time of their last line
    this.lastSay = -Infinity;
    this.cars = [];           // (reused) the moving ones this look: { x, y, fx, fy, v }
  }
  reset() { for (const e of this.moved) this.clear(e); this.moved.clear(); this.saidAt = {}; this.lastSay = -Infinity; this.acc = 0; }

  update(dt) {
    if (this.off) return;
    const g = this.game, w = g.world;
    if (this.moved.size) this.ease(dt);
    if ((this.acc += dt) < TICK) return;
    this.acc %= TICK;
    const shown = g.vehicles?.shown, p = g.player;
    if (!shown?.size || !w || !p || g.scene !== w || Profile.server) return;
    const cars = this.cars;
    cars.length = 0;
    for (const P of shown.values()) {
      const v = P.v || 0;
      if (!(Math.abs(v) > MOVING) || !Number.isFinite(P.x) || !Number.isFinite(P.yaw)) continue;
      const s = Math.sign(v);
      cars.push({ x: P.x, y: P.y, fx: Math.sin(P.yaw) * s, fy: Math.cos(P.yaw) * s, v: Math.abs(v) });
    }
    if (!cars.length) return;
    for (const n of g.neighbors?.people || []) {
      if (n.hidden || n.asleep || n.down || n.dead || n.buried || n.pose || n.talkWith || n.fight) continue;
      this.look(n, false);
    }
    for (const e of g.family?.ents?.values?.() || []) {
      if (!e.kid || e.baby || e.vseat || e.held || e.carried || e.down) continue;
      this.look(e, true);
    }
  }

  // One person against the moving vehicles: a step aside if one is coming at them, a line if one passes fast
  look(e, kid) {
    const g = this.game;
    for (const c of this.cars) {
      const dx = nearX(e.x, c.x) - c.x, dy = e.y - c.y;
      if (Math.abs(dx) > 14 || Math.abs(dy) > 14) continue;
      const along = dx * c.fx + dy * c.fy, side = dx * c.fy - dy * c.fx, d = Math.hypot(dx, dy);
      // (in its way: in front of it, within AHEAD of its bonnet, and not clear of its sides)
      if (along > 0 && along < HALF_L + AHEAD && Math.abs(side) < HALF_W + CLEAR) this.aside(e, c, side, kid ? KID_STEP : STEP, HALF_W + CLEAR, kid);
      if (!kid && c.v > FAST && d < SHOUT) this.shout(e);
    }
  }
  // A step aside of e from the way of c ({ x, y, fx, fy }: where it is and where it goes), on the side of it they are on
  // (side: how far off its middle line, + to its right), as far as clear (m from that line) or most m; and they look at it
  aside(e, c, side, most, clear, kid = false) {
    const way = side >= 0 ? 1 : -1, want = Math.min(most, Math.max(0.35, clear - Math.abs(side) + (kid ? 0.4 : 0)));
    // (the side of its path they are on: (fy, -fx) is its right)
    const T = (e.carStep ||= { x: 0, y: 0, until: 0, to: { x: 0, y: 0 } });
    T.x = c.fy * way * want; T.y = -c.fx * way * want;
    T.until = this.game.time + HOLD;
    T.to.x = c.x; T.to.y = c.y;
    if (!e.lookTarget) { e.lookTarget = T.to; }
    this.moved.add(e);
  }
  // The stagecoach (coach.js makeWay) coming at somebody standing or walking in its way: off the road by (ox, oy), worked out
  // there (to the side they are on, clear of its whole way); c: where it is, which they look at. A neighbour chatting steps
  // aside too (a vehicle's look leaves them); one sitting, asleep or down, no. false: nobody this moves
  coachStep(e, ox, oy, c) {
    if (this.off || e.pose || e.asleep || e.down || e.dead || e.sleeping || e.fight || e.remote) return false;
    const T = (e.carStep ||= { x: 0, y: 0, until: 0, to: { x: 0, y: 0 } });
    T.x = ox; T.y = oy;
    T.until = this.game.time + HOLD;
    T.to.x = c.x; T.to.y = c.y;
    if (!e.lookTarget) { e.lookTarget = T.to; }
    this.moved.add(e);
    return true;
  }


  // The step aside eased in, held while the vehicle threatens them, then eased back to nothing
  ease(dt) {
    const g = this.game, k = Math.min(dt, 0.1);
    for (const e of this.moved) {
      const T = e.carStep;
      if (!T) { this.moved.delete(e); continue; }
      const on = g.time < T.until, tx = on ? T.x : 0, ty = on ? T.y : 0;
      const ox = e.vox || 0, oy = e.voy || 0, dx = tx - ox, dy = ty - oy, d = Math.hypot(dx, dy), go = (on ? IN_V : OUT_V) * k;
      if (d <= go) { e.vox = tx; e.voy = ty; } else { e.vox = ox + dx / d * go; e.voy = oy + dy / d * go; }
      if (!on && e.lookTarget === T.to) delete e.lookTarget;
      if (!on && !e.vox && !e.voy) { this.clear(e); this.moved.delete(e); }
    }
  }
  clear(e) { if (e.carStep && e.lookTarget === e.carStep.to) delete e.lookTarget; delete e.carStep; e.vox = e.voy = 0; }

  // A line at it, by their character, now and then
  shout(n) {
    const g = this.game, id = n.id, now = g.time;
    if (Settings.v.remarks === false || apagada('comentarios')) return;
    if (now - this.lastSay < GAP || now - (this.saidAt[id] ?? -Infinity) < OWN_GAP) return;
    if (g.mode !== 'play' || hud.dialogOpen || g.talk?.on || g.windowsOpen || g.gamemode === 'spectator' || !g.social) return;
    if (g.social.bubbles?.some(b => b.e === n)) return;
    const temper = PEOPLE[id]?.temper || 'kind', own = tList(`npc.car.${temper}`), all = tList('npc.car');
    const list = own.length ? own.concat(all) : all;
    if (!list.length) return;
    this.saidAt[id] = now; this.lastSay = now;
    const text = list[Math.floor(Math.random() * list.length)];
    g.social.emote(n, GESTURE[temper] || 'flinch', { local: true });
    g.social.say(n, text, { name: PEOPLE[id]?.name || '', life: LIFE });
  }
}
