// Puddles and mud (ROADMAP Phase 2, "mud and puddles that affect driving"; switch ?charcos=0).
//   - The soil's wetness, W 0..1: it builds up while it rains (RAIN_UP an hour) and dries slowly after (DRY an hour by the
//     weather, faster in summer and by day, slower in winter and at night). It is worked out from the shared clock and the
//     weather of each day (time.js weatherFor: the world's seed), the last BACK days hour by hour, so every game sharing the
//     world has the same W without sending anything. While an op's weather lock is on, it goes on from there step by step.
//   - The puddles' level, P 0..1 (none under PUD_FROM of W, all of them at PUD_FULL): where they lie is a noise of the place
//     (puddleNoise, the same as the ground shader's in three/terrain.js PUDDLE_GLSL), so they are where they are drawn.
//   - slick 0..1: the wet film on the surface (1 while it rains here, then by W, drying before the soil does): roads and
//     rock lose grip by it at once.
//   - grip(ground, Gd, x, y): what the wet does to a vehicle's grip (×mu) and rolling resistance (crrK), drive.js: soft
//     ground (grass, forest, mud) turns muddy by W, a puddle under it slips more and drags.
//   - horseGround(base): a horse's ground (horseride.js GROUND) a little slower and less sure in the turns on wet soft
//     ground, more in mud (no chance: the same each time).
// Cost: the wetness is worked out once every EVERY s (some 100 steps of arithmetic); grip() reads one noise when P > 0.
// Console: pueblo.puddles.force = 0..1 (a wetness to try, local; null to go back), pueblo.puddles.state()
import { apagada } from './opciones.js';
import { latOf, zoneOf } from './world/planet.js';
import { smoothstep, clamp } from './util.js';
import { snowy } from './tracks.js';
import { lookSeason } from './world/biomes.js';

export const PUDDLES_OFF = apagada('charcos');
const EVERY = 2;                         // s between two looks at the wetness
const BACK = 4;                          // days looked back (a soaked soil dries within them, even in winter)
const RAIN_UP = [0, 0.6, 1.2];           // wetness an hour: none, rain, storm
const DRY = { sol: 0.05, nubes: 0.025, niebla: 0.01, nieve: 0.004, ventisca: 0.002 };   // dried an hour (by day, spring: a soaked soil
// loses its puddles by the next evening, in summer by midday, in winter in two or three days)
const SEASON_DRY = [1, 1.7, 0.8, 0.45];  // spring, summer, autumn, winter
const NIGHT_DRY = 0.35;                  // at night (20:00 to 7:00, local), this much of it
export const PUD_FROM = 0.3, PUD_FULL = 0.9;
const POLAR = 86;
// What wet soft ground does to a vehicle: [mu lost, crr gained] at W 1 (on top of GROUNDS' wet, drive.js; mud gains no more
// rolling resistance than GROUNDS gives it soaked: a small car would stall in it)
const SOFT = { grass: [0.1, 0.2], forest: [0.08, 0.15], mud: [0.25, 0] };
const PUD_MU = 0.2, PUD_CRR = 0.3;       // in a puddle: grip lost, rolling resistance gained (at its deepest; not in mud or sand)
// A horse on wet soft ground (horseride.js GROUND ids): [speed lost, turn lost] at W 1
const HORSE = { open: [0.05, 0.08], forest: [0.04, 0.06], mud: [0.12, 0.16] };

// The ground shader's noise (three/terrain.js NOISE gHash/gNoise), in float32 like the graphics card, so the puddles felt
// are the ones seen
const f = Math.fround, fr = v => f(v - Math.floor(v));
function hash(x, y) {
  let a = fr(f(x * 0.1031)), b = fr(f(y * 0.1031)), c = a;   // (p.xyx)
  const d = f(f(a * f(b + 33.33)) + f(f(b * f(c + 33.33)) + f(c * f(a + 33.33))));   // dot(q, q.yzx + 33.33)
  a = f(a + d); b = f(b + d); c = f(c + d);
  return fr(f(f(a + b) * c));
}
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fy;
}
// The puddle noise at (x, y) (0..1, about 0.5 on average); a puddle where it is over the threshold puddleTh(P)
export const puddleNoise = (x, y) => noise(x * 0.21, y * 0.21) * 0.65 + noise((0.8 * x + 0.6 * y) * 0.63 + 3.1, (-0.6 * x + 0.8 * y) * 0.63 + 3.1) * 0.35;
export const puddleTh = P => 1.02 - 0.27 * P;
// (the shader's mat2(0.8, -0.6, 0.6, 0.8) * P is column-major: (0.8x + 0.6y, -0.6x + 0.8y))

export class Puddles {
  constructor(game) {
    this.game = game;
    this.off = PUDDLES_OFF;
    this.W = 0; this.P = 0; this.slick = 0; this.snowy = false;
    this.ver = 0;              // (goes up when W moves by a step: horse.js looks at its ground again then)
    this.force = null;         // (console: a wetness to try)
    this.acc = EVERY; this.locked = false; this.wasRaining = false;
    this.crrK = 1;             // (grip()'s second answer)
    this.ready = false;        // (worked out once at least: three/puddles3d.js starts from it)
  }
  reset() { this.W = this.P = this.slick = 0; this.acc = EVERY; this.locked = false; this.ver++; }
  update(dt) {
    if (this.off) return;
    if ((this.acc += dt) < EVERY) return;
    const T = this.game.days, step = this.acc;
    this.acc = 0;
    if (!T || !this.game.world) return;
    const y = T.here.y, x = T.here.x, polar = Math.abs(latOf(x, y)) > POLAR;
    let W;
    if (this.force !== null && Number.isFinite(+this.force)) W = clamp(+this.force, 0, 1);
    else if (polar) W = 0;
    else if (T.locked) W = this.stepW(this.W, T.weather, T.localHour, T.localSeason, step / 3600);   // (an op's weather: on from where it was)
    else W = this.wetness(T, x);
    this.locked = !!T.locked;
    // (winter snow lying where you are, the ground painter's own test: the puddles are not drawn there, three/terrain.js and
    // puddles3d.js FLOOR_SNOW, so none is felt or splashed either; sleet can wet a snowy land)
    const gen = this.game.world.gen;
    this.snowy = !!gen?.biomeAt && snowy(gen.biomeAt(Math.floor(x) + 0.5, Math.floor(y) + 0.5), lookSeason(gen.season, x, y));
    const raining = !!T.info?.rain && !polar;
    const old = this.W;
    this.W = W; this.P = smoothstep(PUD_FROM, PUD_FULL, W); this.slick = raining ? 1 : clamp((W - 0.2) / 0.6, 0, 1); this.ready = true;
    if (Math.abs(Math.round(old * 20) - Math.round(W * 20)) > 0 || raining !== this.wasRaining) { this.ver++; this.wasRaining = raining; }
  }
  // One stretch of h hours of weather wName at local hour lh (season s) from wetness W
  stepW(W, wName, lh, s, h) {
    const up = RAIN_UP[wName === 'tormenta' || wName === 'granizo' ? 2 : wName === 'lluvia' || wName === 'aguanieve' ? 1 : 0];   // (hail and sleet: time.js more weather)
    if (up) return Math.min(1, W + up * h);
    const k = (DRY[wName] ?? DRY.nubes) * SEASON_DRY[s] * (lh >= 7 && lh < 20 ? 1 : NIGHT_DRY);
    return Math.max(0, W - k * h);
  }
  // The wetness now at longitude x: the last BACK days and today up to now, an hour at a time, each day with its weather
  // (more weather, time.js: hour by hour the weather of the place, its afternoon, its biome; y: where, then)
  wetness(T, x, y = T.here.y) {
    const today = T.dayIndex, hourNow = T.hour, lon = zoneOf(x, y), s = T.localSeason, M = T.more;
    let W = 0;
    for (let d = today - BACK; d <= today; d++) {
      const day = d <= 0 ? 'sol' : T.weatherFor(d), end = d === today ? hourNow : 24;
      for (let h = 0; h < end; h++) {
        const len = Math.min(1, end - h), lh = (((h + len / 2 + lon) % 24) + 24) % 24;
        W = this.stepW(W, M && d > 0 ? M.weatherAt(d + Math.floor((h + len / 2 + lon) / 24), lh, x, y) : day, lh, s, len);
      }
    }
    return W;
  }
  // 0..1: how deep a puddle is at (x, y) now (0: none)
  puddleAt(x, y) {
    if (this.off || this.P <= 0 || this.snowy) return 0;
    const n = puddleNoise(x, y), th = puddleTh(this.P);
    return n <= th ? 0 : Math.min(1, (n - th) / 0.06);
  }
  // A vehicle's grip on ground (drive.js GROUNDS id; Gd its numbers, with wet: [×mu, ×crr] when soaked) at (x, y): returns
  // the ×mu, and leaves the ×crr in this.crrK. Indoors (a shed): dry
  grip(ground, Gd, x, y) {
    const sl = this.slick, W = this.W, soft = SOFT[ground];
    let mu = 1 + (Gd.wet[0] - 1) * sl, crr = 1 + (Gd.wet[1] - 1) * Math.max(sl * 0.5, W);
    if (soft) { mu *= 1 - soft[0] * W; crr *= 1 + soft[1] * W; }
    if (ground !== 'snow' && ground !== 'ice') {
      const p = this.puddleAt(x, y);
      if (p) { mu *= 1 - PUD_MU * p; if (ground !== 'mud' && ground !== 'sand') crr *= 1 + PUD_CRR * p; }
    }
    this.crrK = crr;
    return mu;
  }
  // A horse's ground (a horseride.js GROUND entry, base, whose id is key) on wet soil: a copy of it, slower and less sure in
  // the turns, into out (reused). base itself when dry or not soft
  horseGround(base, key, out) {
    const H = HORSE[key], W = this.W;
    if (this.off || !H || W < 0.05) return base;
    Object.assign(out, base);
    const k = 1 - H[0] * W;
    out.k = base.k * k;
    if (base.kShod) out.kShod = base.kShod * k;
    if (base.kBare) out.kBare = base.kBare * k;
    out.turn = base.turn * (1 - H[1] * W);
    out.drain = base.drain * (1 + 0.15 * W);
    return out;
  }
  state() { return { W: +this.W.toFixed(3), P: +this.P.toFixed(3), slick: +this.slick.toFixed(2), force: this.force, here: this.game.player ? this.puddleAt(this.game.player.x, this.game.player.y) : 0 }; }
}
