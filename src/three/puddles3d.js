// The puddles drawn (src/puddles.js; switch ?charcos=0: nothing here runs and the ground is as before). Drawing only: nothing
// is saved or sent.
//   - The ground shader's levels (terrain.js): WET, the soil's darkness and gloss, is at least the soil's wetness (so it stays
//     dark while it dries, hours after the rain, and not only the five minutes of before); PUDDLE, the puddles' level. Both
//     eased (EASE a second), as an op's weather ending moves the wetness at once.
//   - Splashes: a vehicle drawn here going faster than SPRAY_V m/s with a wheel in a puddle throws a few drops up and leaves
//     a ring on it, and is heard within HEAR m (once in a while per vehicle); so does the horse you ride, at a trot or faster.
//     Looked at SPRAY_EVERY s, only with puddles about, within SPRAY_R m of you.
import { apagada } from '../opciones.js';
import { nearX, dxOf } from '../world/planet.js';
import { lookSeason } from '../world/biomes.js';
import { Audio } from '../audio.js';
import { snowy } from '../tracks.js';
import { FLOOR_SNOW } from './terrain.js';

export const PUDDLES_ON = !apagada('charcos');
const EASE = 0.2;
const SPRAY_EVERY = 0.08, SPRAY_V = 2.5, SPRAY_R = 45, HEAR = 25, SOUND_GAP = 0.7, DROPS_MAX = 26;
const WHEEL_X = 0.78, WHEEL_Z = 1.35;    // (about a car's wheels from its middle, m: drive.js SPEC track and base)

export class PuddleFx {
  constructor(view) {
    this.view = view;
    this.w = null; this.p = 0;
    this.acc = 0; this.heard = new Map();   // vehicle id → the view's time it was last heard splashing
  }
  update(game, scene, cave, dt, WET, PUDDLE) {
    const Pz = game.puddles;
    if (!Pz || Pz.off || !Pz.ready || !game.world || scene !== game.world) { PUDDLE.value = 0; return; }   // (the menu's world: dry)
    if (this.w === null) { this.w = Pz.W; this.p = Pz.P; }
    const k = Math.min(1, dt * EASE);
    this.w += (Pz.W - this.w) * k; this.p += (Pz.P - this.p) * k;
    if (this.w > WET.value) WET.value = this.w;
    PUDDLE.value = this.p < 0.002 ? 0 : this.p;
    // (snow lying where you are, the ground painter's own test: the gravel floors' puddles fade out, terrain.js FLOOR_SNOW)
    const me0 = game.player, gen = game.world.gen;
    if (me0 && gen?.biomeAt && Number.isFinite(me0.x)) {
      const tx = Math.floor(me0.x), ty = Math.floor(me0.y);
      if (tx !== this.snowX || ty !== this.snowY || gen.season !== this.snowS) { this.snowX = tx; this.snowY = ty; this.snowS = gen.season; this.snowT = snowy(gen.biomeAt(tx + 0.5, ty + 0.5), lookSeason(gen.season, tx, ty)) ? 1 : 0; }
      FLOOR_SNOW.value = this.snowW === gen ? FLOOR_SNOW.value + (this.snowT - FLOOR_SNOW.value) * k : this.snowT;   // (a new world or game: at once)
      this.snowW = gen;
    }
    if (!PUDDLE.value || cave || !game.player) return;
    if ((this.acc += dt) < SPRAY_EVERY) return;
    this.acc = 0;
    const me = game.player, fx = this.view.fx, now = this.view.clock.elapsedTime;
    if (!fx?.falling) return;
    for (const [id, V] of game.vehicles?.shown || []) {
      const v = Math.abs(V.v || 0);
      if (v < SPRAY_V || !Number.isFinite(V.x) || !Number.isFinite(V.yaw)) continue;
      const dx = dxOf(V.x, me.x), dy = V.y - me.y;
      if (dx * dx + dy * dy > SPRAY_R * SPRAY_R) continue;
      const s = Math.sin(V.yaw), c = Math.cos(V.yaw);
      let hit = 0;
      for (let i = 0; i < 4; i++) {
        const lx = i & 1 ? WHEEL_X : -WHEEL_X, lz = i & 2 ? -WHEEL_Z : WHEEL_Z;
        const wx = V.x + c * lx + s * lz, wy = V.y - s * lx + c * lz, p = Pz.puddleAt(wx, wy);
        if (!p) continue;
        hit = Math.max(hit, p);
        this.spray(fx, nearX(wx, me.x), wy, V.h || 0, v, p);
      }
      if (hit && Math.sqrt(dx * dx + dy * dy) < HEAR && now - (this.heard.get(id) ?? -Infinity) > SOUND_GAP) {
        this.heard.set(id, now);
        Audio.noiseHit(700 + v * 40, 0.25, Math.min(0.3, 0.05 + v * 0.015) * hit * (1 - Math.sqrt(dx * dx + dy * dy) / HEAR), 'lowpass');
      }
    }
    if (this.heard.size > 32) this.heard.clear();
    // (the horse you ride)
    const R = me.ride;
    if (R?.on && Math.abs(R.v || 0) > SPRAY_V && !game.indoors) {
      const p = Pz.puddleAt(me.x, me.y);
      if (p) {
        const gy = this.view.terrain?.heightAt?.(me.x, me.y) ?? 0;
        this.spray(fx, me.x, me.y, gy, Math.abs(R.v), p * 0.6);
        if (now - (this.heard.get('ride') ?? -Infinity) > SOUND_GAP * 0.6) { this.heard.set('ride', now); Audio.noiseHit(900, 0.16, 0.06 * p, 'lowpass'); }
      }
    }
  }
  // A few drops thrown up from (x, z) on the ground at gy, by the speed v (m/s) and the puddle's depth p, and a ring on it
  spray(fx, x, z, gy, v, p) {
    fx.rippleAt?.(x, z, 0.35 + Math.min(0.6, v * 0.04), 0.45 * p, gy + 0.02);
    const D = fx.falling, n = Math.min(3, 1 + Math.floor(v / 6));
    for (let i = 0; i < n && D.length < DROPS_MAX; i++) {
      D.push({ x: x + (Math.random() - 0.5) * 0.5, z: z + (Math.random() - 0.5) * 0.5, y: gy + 0.04, vy: (0.8 + Math.random() * 0.7) * Math.min(3.2, 0.9 + v * 0.18) * (0.6 + 0.4 * p), gy });
    }
  }
}
