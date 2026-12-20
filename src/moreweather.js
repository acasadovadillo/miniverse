// More weather (ROADMAP Phase 2 «Más tipos de clima», switch masclima): the weather by region and biome, a morning's and an
// afternoon's weather each day with clouds between them, short bursts of hail in the storms of spring and summer afternoons
// and sleet near freezing in late autumn and winter. All from the shared clock (time.js: a guest's is the host's), the
// world's seed and where one is, so players at the same place see the same; an op's /weather lock still overrides it all.
//   The world is cut into squares of REGION tiles; each has the biome and the large-scale temperature of its middle.
//   The village's squares (HOME_R round it) start each day with time.js weatherFor, the day of the farm and the forecasts;
//   the others roll their own with their local season (south of the equator, the other one).
//   Biomes: deserts rarely rain, snowy lands and mountains in the cold snow instead of raining, coasts and swamps have
//   misty mornings.
// TimeSystem (time.js) makes one when the switch is on (time.more) and calls tick(); it reads weatherHere from it
import { ihash } from './util.js';
import { B, climate, biomeAt, realHeight } from './world/biomes.js';
import { wrapX, southOf, zoneOf, distOf } from './world/planet.js';

const REGION = 128;                 // tiles: one weather over a square of this side
const HOME = { x: 21, y: 30 }, HOME_R = 150;   // the village (world/village.js CENTER, time.js here) and its squares
const CHANGE = [12, 4];             // the afternoon's weather comes in between 12:00 and 16:00, local
const GATHER = 0.4;                 // hours of clouds on each side of a change (rain does not start out of a clear sky)
const PM_SAME = 0.55;               // chance that the afternoon keeps the morning's weather
const PM_STORM = [0.06, 0.1, 0, 0]; // more afternoon storms in spring and summer (the heat of the day)
const HAIL = [0.6, 0.2];            // chance of a burst of hail in a spring or summer storm afternoon, and of a second one
const HAIL_MIN = [6, 10];           // a burst lasts 6 to 16 minutes
const LATE_AUTUMN = 50;             // from this day of autumn its rain may be sleet
const SLEET = { autumn: 0.45, winterRain: 0.6, mildSnow: 0.35, mildTl: 0.5, warmTl: 0.7 };
const FOG = { coast: 0.3, swamp: 0.15, lift: 10.5, clear: 11.2 };   // misty mornings: chance, and when the mist lifts (hours)
const DESERT_RAIN = 0.15;           // how often a desert keeps the rain or the storm of the day
const COLD_TL = 0.36, POLAR_TL = 0.2, HIGH_TL = 0.6;   // a land cold enough to snow instead of rain (out of summer; all year
                                                     // below POLAR_TL), and mountains that snow in the cold half of the year
const NO_SNOW = 400, WET_SNOW = 750;   // m over the sea
const EVERY = 1;                    // seconds between two looks
const WET = w => w === 'lluvia' || w === 'tormenta';

export class MoreWeather {
  // T: the TimeSystem; chances: time.js CHANCES (by season); seasonOf: time.js seasonOf
  constructor(T, chances, seasonOf) {
    this.T = T; this.chances = chances; this.seasonOf = seasonOf;
    this.cache = new Map(); this.seed = null;
    this.acc = EVERY; this.day = NaN;
    this.sKey = NaN; this.sVal = null;   // (the calendar of the last day asked)
    this.clim = {}; this.c = { s: 0, dos: 1 };
  }
  // The square of (x, y): { x, y (its middle), b (biome), Tl, home, h (its own salt) }
  region(x, y) {
    const W = this.T.game.world;
    if (W?.seed !== this.seed) { this.seed = W?.seed; this.cache.clear(); }
    const rx = Math.floor(wrapX(x) / REGION), ry = Math.floor(y / REGION), k = (rx + 4096) * 8192 + (ry + 4096);
    let R = this.cache.get(k);
    if (R) return R;
    if (this.cache.size > 64) this.cache.clear();
    const cx = (rx + 0.5) * REGION, cy = (ry + 0.5) * REGION, seed = W?.seed | 0;
    const gs = W?.gen?.seed ?? seed, c = climate(cx, cy, gs, this.clim), b = biomeAt(cx, cy, gs);   // (pure: no chunk's grid kept for it)
    R = { x: cx, y: cy, b, Tl: c.Tl, H: realHeight(cx, cy), home: distOf(cx, cy, HOME.x, HOME.y) < HOME_R, h: (ihash(rx, ry, 7177) * 1e6) | 0 };
    this.cache.set(k, R);
    return R;
  }
  // The season there (0 spring … 3 winter) and the day of it, for the game's day `day` ({ s, dos }, reused)
  cal(day, R) {
    const rd = day + this.T.base;   // (the real day: a guest's day 0 is the host's, so the game's day alone is not enough)
    if (rd !== this.sKey) { this.sKey = rd; this.sVal = this.seasonOf(rd); }
    const S = this.sVal, c = this.c;
    c.s = southOf(R.x, R.y) ? (S.season + 2) % 4 : S.season; c.dos = day + this.T.base - S.start + 1;
    return c;
  }
  roll(day, sd, s, salt, extraStorm = 0) {
    let r = ihash(day, salt, sd);
    if (r < extraStorm) return 'tormenta';
    r -= extraStorm;
    for (const [w, p] of this.chances[s]) { if (r < p) return w; r -= p; }
    return 'sol';
  }
  // The weather of a square on a day as its biome turns it, at local hour h (u: the day's own roll for the twists)
  shape(w, R, s, dos, h, u) {
    // (low down there is no snow nor sleet on this coast, and a bit higher up the snow is wet: by its real height)
    const v = this.turn(w, R, s, dos, h, u);
    return R.H < NO_SNOW ? (v === 'nieve' || v === 'aguanieve' ? 'lluvia' : v) : R.H < WET_SNOW && v === 'nieve' ? 'aguanieve' : v;
  }
  turn(w, R, s, dos, h, u) {
    const b = R.b, snowy = b === B.SNOW || b === B.ICE || R.Tl < COLD_TL, cold = snowy && (s !== 1 || R.Tl < POLAR_TL);
    const chill = s === 3 || (s === 2 && dos >= LATE_AUTUMN), high = (b === B.ROCKY || b === B.PINES) && R.Tl < HIGH_TL;
    if (b === B.DESERT) {
      if (WET(w) && u < DESERT_RAIN) return w;
      return WET(w) || w === 'nieve' ? 'nubes' : w === 'niebla' ? 'sol' : w;
    }
    if (WET(w) && (cold || (high && chill))) return 'nieve';                // snow lands and cold mountains: snow, not rain
    if (w === 'nieve' && !snowy && (s !== 3 || R.Tl > SLEET.warmTl)) return 'lluvia';   // (warm lands, or not winter there)
    if (R.Tl <= SLEET.warmTl) {   // (near freezing: never in warm lands)
      if (w === 'lluvia' && s === 2 && dos >= LATE_AUTUMN && u < SLEET.autumn) return 'aguanieve';
      if (w === 'lluvia' && s === 3 && u < SLEET.winterRain) return 'aguanieve';
      if (w === 'nieve' && s === 3 && R.Tl >= SLEET.mildTl && u < SLEET.mildSnow) return 'aguanieve';   // mild lands: wet snow
    }
    if ((w === 'sol' || w === 'nubes') && h < FOG.clear) {
      const coast = b === B.BEACH || b === B.OCEAN || b === B.SHALLOW, swamp = b === B.SWAMP;
      if ((coast && u < FOG.coast) || (swamp && u < FOG.swamp)) return h < FOG.lift ? 'niebla' : 'nubes';
    }
    return w;
  }
  // Is it hailing at local hour h? (a storm afternoon of spring or summer, from hc on)
  hail(day, sd, h, hc) {
    const r = ihash(day, 82, sd);
    if (r >= HAIL[0]) return false;
    const t1 = hc + 0.3 + ihash(day, 83, sd) * 2.5, d1 = (HAIL_MIN[0] + ihash(day, 84, sd) * HAIL_MIN[1]) / 60;
    if (h >= t1 && h < t1 + d1) return true;
    if (r >= HAIL[1]) return false;
    const t2 = t1 + d1 + 0.5 + ihash(day, 85, sd) * 1.5, d2 = (HAIL_MIN[0] + ihash(day, 86, sd) * HAIL_MIN[1]) / 60;
    return h >= t2 && h < t2 + d2;
  }
  // The weather of square R on the game's day `day` at local hour h
  at(day, h, R) {
    if (day <= 0) return 'sol';   // (the first day, as weatherFor)
    const T = this.T, seed = T.game.world?.seed | 0, sd = R.home ? seed : (seed + R.h) | 0;
    const { s, dos } = this.cal(day, R);
    const am = R.home ? T.weatherFor(day) : this.roll(day, sd, s, 77);
    const pm = ihash(day, 78, sd) < PM_SAME ? am : this.roll(day, sd, s, 79, PM_STORM[s]);
    const hc = CHANGE[0] + ihash(day, 80, sd) * CHANGE[1];
    const A = this.shape(am, R, s, dos, h, ihash(day, 81, sd)), P = this.shape(pm, R, s, dos, h, ihash(day, 87, sd));
    if (A !== P && A !== 'nubes' && P !== 'nubes' && Math.abs(h - hc) < GATHER) return 'nubes';
    if (h < hc) return A;
    if (P === 'tormenta' && s <= 1 && this.hail(day, sd, h, hc)) return 'granizo';
    return P;
  }
  // Did it hail (or will it) at (x, y) on the game's day `day`? The same rolls as at: a spring or summer storm afternoon with
  // a burst (farm.js: the young crops it hits)
  hailedOn(day, x, y) {
    if (day <= 0) return false;
    const R = this.region(x, y), T = this.T, seed = T.game.world?.seed | 0, sd = R.home ? seed : (seed + R.h) | 0;
    const { s, dos } = this.cal(day, R);
    if (s > 1 || ihash(day, 82, sd) >= HAIL[0]) return false;
    const am = R.home ? T.weatherFor(day) : this.roll(day, sd, s, 77);
    const pm = ihash(day, 78, sd) < PM_SAME ? am : this.roll(day, sd, s, 79, PM_STORM[s]);
    return this.shape(pm, R, s, dos, 15, ihash(day, 87, sd)) === 'tormenta';
  }
  // The weather now in square R (its local hour and day)
  now(R) {
    const T = this.T, lon = zoneOf(R.x, R.y), d = T.dayIndex + Math.floor((T.hour + lon) / 24);
    return this.at(d, T.hourAt(R.x, R.y), R);
  }
  // The village's at its hour `hour` (time.js hour, 0..24) of the game's day `day`: what tick() will give then (routines.js: the
  // neighbours take cover when the rain starts and come out when it is over)
  villageAt(day, hour) {
    const R = this.region(HOME.x, HOME.y), h = hour + zoneOf(R.x, R.y), d = Math.floor(h / 24);
    return this.at(day + d, h - d * 24, R);
  }
  // Once a second (or at once with force): the weather where the player is (T.hereW) and in the village (T.weather)
  tick(dt, force = false) {
    const T = this.T;
    if (!T.game.world) return;
    if (!force && T.dayIndex === this.day && (this.acc += dt) < EVERY) return;
    this.acc = 0; this.day = T.dayIndex;
    const p = T.here;
    T.hereW = this.now(this.region(p.x, p.y));
    T.weather = this.now(this.region(HOME.x, HOME.y));
  }
  // For puddles.js: the weather at (x, y) on the game's day `day` at local hour h
  weatherAt(day, h, x, y) { return this.at(day, h, this.region(x, y)); }
}
