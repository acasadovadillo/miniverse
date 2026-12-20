// Tiempo: hora del día, días, estaciones y clima. También la luz de la noche (farolas, ventanas,
// antorchas), la lluvia, la nieve, la niebla y las tormentas.
// La hora es la de Madrid (con el cambio de hora de verano e invierno) y la estación, la del calendario: si se
// juega de noche, en el juego es de noche. El admin puede adelantarla o atrasarla (/time set) y volver a la de
// Madrid (/time reset). Los días cuentan desde que empezó la partida; los que pasan sin jugar se viven al volver.
import { mk, ihash } from './util.js';
import { SEASONS } from './art/seasons.js';
import { Audio } from './audio.js';
import { Settings } from './settings.js';
import { hud } from './ui/hud.js';
import { realHeight, yearCode, SNOW_LINE } from './world/biomes.js';
import { latOf, southOf, zoneOf, PLANET } from './world/planet.js';
import { t as tr, onLangChange } from './i18n.js';
import { skyGlyph } from './ui/glyphs.js';
import { apagada } from './opciones.js';
import { MoreWeather } from './moreweather.js';

// (antes, un día duraba 20 minutos y empezaba a las 7: con eso se sabe en qué día iban las partidas de entonces)
const OLD_DAY_LEN = 1200, OLD_START_HOUR = 7;
const HELD_LIGHT = { antorcha: 64, lampara: 76 };   // lo que alumbra llevándolo en la mano, y cuánto
export const DAY_MS = 864e5;
const HOUR_MS = 36e5;
const MELT = 250;   // m the line of the fallen snow goes back up each day without more (snowFalls)
const CATCH_UP = 7;               // días sin jugar que se viven al volver, como mucho
// Cuándo empieza cada estación (mes, día): primavera el 20 de marzo, verano el 21 de junio, otoño el 22 de
// septiembre e invierno el 21 de diciembre
const SEASON_START = [[2, 20], [5, 21], [8, 22], [11, 21]];
export const WEATHER = {
  sol: { get name() { return tr('weather.name.sol'); }, icon: '☀' },
  nubes: { get name() { return tr('weather.name.nubes'); }, icon: '⛅' },
  lluvia: { get name() { return tr('weather.name.lluvia'); }, icon: '🌧', rain: 1 },
  tormenta: { get name() { return tr('weather.name.tormenta'); }, icon: '⛈', rain: 2 },
  niebla: { get name() { return tr('weather.name.niebla'); }, icon: '🌫' },
  nieve: { get name() { return tr('weather.name.nieve'); }, icon: '❄', snow: true },
  ventisca: { get name() { return tr('weather.name.ventisca'); }, icon: '🌨', snow: true, fog: true },   // (cerca de los polos, siempre)
};
// More weather (ROADMAP Phase 2 «Más tipos de clima», src/moreweather.js): hail (short bursts in a spring or summer storm
// afternoon: white pellets that bounce, a rattle; harmless) and sleet (cold rain with wet snow near freezing: it wets as rain
// and never settles). kind: the old weather it counts as where only the old ones are known (moods, talk).
// ?masclima=0: neither exists, nor the weather by region or the afternoon's weather: the weather of before
export const MORE_WEATHER = !apagada('masclima');
if (MORE_WEATHER) Object.assign(WEATHER, {
  granizo: { get name() { return tr('weather.name.granizo'); }, icon: '🧊', rain: 2, hail: true, kind: 'tormenta' },
  aguanieve: { get name() { return tr('weather.name.aguanieve'); }, icon: '🌨', rain: 1, sleet: true, kind: 'lluvia' },
});
// The old weather a weather counts as (granizo a storm, aguanieve rain; the others, themselves)
// (also with ?masclima=0, for an op's lock saved with one of them: never a weather no text knows)
const OLD_KIND = { granizo: 'tormenta', aguanieve: 'lluvia' };
export const wxKind = w => WEATHER[w]?.kind || OLD_KIND[w] || w;
const weekdayOf = realDay => (((realDay + 4) % 7) + 7) % 7;   // (as routines.js: 0 Sunday)
const POLAR = 86;   // a partir de esta latitud, ventisca
// The moon's phases (ROADMAP Phase 2): the real lunar month, 29.53 days from a known new moon (6 January 2000, 18:14 UTC), on
// the game's clock (the real one plus the admin's shift; a guest's is the host's), so every player sees the same moon.
// ?fasesluna=0: the full moon every night, as before, and no phase on the clock
const MOON_PHASES = !apagada('fasesluna');
const SYNODIC = 29.530588853, NEW_MOON0 = Date.UTC(2000, 0, 6, 18, 14) / DAY_MS;
export const MOON_NAMES = ['new', 'waxingCrescent', 'firstQuarter', 'waxingGibbous', 'full', 'waningGibbous', 'lastQuarter', 'waningCrescent'];
// How much of the disk is lit (0 new, 1 full) for a phase 0..1 (0 new, 0.25 first quarter, 0.5 full, 0.75 last quarter)
export const moonLit = phase => (1 - Math.cos(phase * 2 * Math.PI)) / 2;
// Day length by season and latitude (ROADMAP Phase 2 "Día y noche más realistas"): sunrise and sunset from the sun's
// declination on the game's calendar day and the latitude where one is, the solar noon at 12 plus Madrid's offset (13:00
// in winter, 14:00 in summer time, as the clock is Madrid's). Longer days in summer, shorter in winter, more so towards the
// poles and nearly 12 hours at the equator; clamped so there is always some day and some night. The same for everybody at
// the same place (the shared clock and the position only). ?duraciondia=0: the old fixed day, 6:00 to 20:00
export const DAY_LENGTH = !apagada('duraciondia');
export const FIXED_SUN = Object.freeze({ rise: 6, set: 20, len: 14, noon: 13, peak: 50 });
const MIN_DAY = 4;                                   // hours of day, and of night, at least (no polar night nor midnight sun)
const RAD = Math.PI / 180, TILT = 23.44 * RAD, HORIZON = Math.sin(-0.833 * RAD);   // (the sun's rim, with the air's refraction)
const sunCache = new Map();   // (lat in quarter degrees → { rise, set, len, noon, peak }, for one day and offset)
let sunKey = NaN;
// Sunrise and sunset (local hours, 0..24) on realDay (days since 1970) at lat (degrees), with Madrid's offset offH (hours);
// peak, the sun's height at noon (degrees), and south, how far north of the sun's own latitude one is (degrees: > 0, the noon
// sun is to the south; < 0, south of the tropics or in the southern hemisphere, to the north. engine.js updateSky)
export function sunTimesFor(realDay, lat, offH) {
  const key = realDay * 4 + offH;
  if (key !== sunKey) { sunKey = key; sunCache.clear(); }
  const q = Math.round(Math.max(-89, Math.min(89, lat)) * 4);
  let S = sunCache.get(q);
  if (S) return S;
  const y = new Date(realDay * DAY_MS).getUTCFullYear(), doy = realDay - Date.UTC(y, 0, 1) / DAY_MS;
  const dec = -TILT * Math.cos((2 * Math.PI * (doy + 10)) / 365.24), phi = (q / 4) * RAD;
  const c = (HORIZON - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  const len = Math.max(MIN_DAY, Math.min(24 - MIN_DAY, (2 * Math.acos(Math.max(-1, Math.min(1, c)))) / RAD / 15));
  const noon = 12 + Math.max(0, Math.min(2, offH));
  S = Object.freeze({ rise: noon - len / 2, set: Math.min(24, noon + len / 2), len, noon, peak: 90 - Math.abs(q / 4 - dec / RAD), south: q / 4 - dec / RAD });
  sunCache.set(q, S);
  return S;
}
// Probabilidades de cada tiempo por estación (lo que sobra es sol)
export const CHANCES = [
  [['lluvia', 0.28], ['tormenta', 0.05], ['niebla', 0.08], ['nubes', 0.15]],
  [['lluvia', 0.1], ['tormenta', 0.12], ['niebla', 0.03], ['nubes', 0.1]],
  [['lluvia', 0.28], ['tormenta', 0.07], ['niebla', 0.2], ['nubes', 0.15]],
  [['nieve', 0.45], ['niebla', 0.15], ['nubes', 0.15]],
];
// Luces fijas del pueblo: la farola (las ventanas de las casas dan luz por sí mismas, como piezas que son)
const VILLAGE_LIGHTS = [{ x: 19.5, y: 20.5, z: 52, r: 64 }];

// La hora de Madrid, en milisegundos como si fuera UTC (así el día y la hora salen con divisiones). La
// diferencia con UTC se vuelve a mirar cada minuto, por el cambio de hora.
const MADRID = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Madrid', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
let zone = { at: -Infinity, off: 0 };
export function madridMs(now = Date.now()) {
  if (Math.abs(now - zone.at) > 60000) {
    const p = Object.fromEntries(MADRID.formatToParts(now).map(x => [x.type, +x.value]));
    zone = { at: now, off: Date.UTC(p.year, p.month - 1, p.day, p.hour % 24, p.minute, p.second) - Math.floor(now / 1000) * 1000 };
  }
  return now + zone.off;
}
// La estación de un día (días desde el 1 de enero de 1970) y el día en que empezó
export function seasonOf(day) {
  const y = new Date(day * DAY_MS).getUTCFullYear();
  let best = null;
  for (const yy of [y - 1, y]) SEASON_START.forEach(([m, d], season) => { const start = Date.UTC(yy, m, d) / DAY_MS; if (start <= day && (!best || start > best.start)) best = { season, start }; });
  return best;
}

export const WEATHERS = Object.keys(WEATHER);   // (para /weather)
let langV = 0;   // (how many times the language has changed)
onLangChange(() => { langV++; });
export class TimeSystem {
  constructor(game) {
    this.game = game;
    this.day = -1;          // el último día (de los de verdad) que ya ha amanecido en la partida
    this.wday = -1;         // el día del tiempo que hace ahora
    this.dayBase = 0;       // el día de verdad en que empezó la partida (su día 0)
    this.shift = 0;         // horas que el admin ha adelantado (o atrasado) el reloj
    this.weather = 'sol';
    this.light = mk(1, 1);
    this.drops = [];
    this.flash = 0;
    this.bolts = 0;          // how many bolts have struck (horse.js counts them: the flash is too short to look at, and may be off)
    this.nextBolt = 5;
    this.shown = -1; this.shownSky = '';
    this.hereW = 'sol';      // (more weather: the weather where the player is, moreweather.js)
    this.more = MORE_WEATHER ? new MoreWeather(this, CHANCES, seasonOf) : null;
  }
  // Jugando en el mundo de otro, su día 0 y su reloj (los manda su juego con la hora)
  get remote() { return this.game.live?.guest ? this.game.live.clockBase : null; }
  get base() { return this.remote?.db ?? this.dayBase; }
  get now() { return madridMs() + (this.remote?.sh ?? this.shift) * HOUR_MS; }
  get realDay() { return Math.floor(this.now / DAY_MS); }
  get dayIndex() { return this.realDay - this.base; }              // días desde que empezó la partida
  get hour() { return (this.now % DAY_MS) / HOUR_MS; }
  // En el planeta, cada longitud tiene su hora (la del pueblo es la de Madrid: una hora más por cada 15° al este) y
  // en el hemisferio sur las estaciones van al revés. «Aquí» es donde está el jugador
  hourAt(x, y = this.here.y) { return (((this.hour + zoneOf(x, y)) % 24) + 24) % 24; }
  get here() { const p = this.game.player; return p && this.game.scene === this.game.world ? p : { x: 0, y: 30 }; }
  get localHour() { return this.hourAt(this.here.x); }
  get localSeason() { return southOf(this.here.x, this.here.y) ? (this.season + 2) % 4 : this.season; }
  get weatherHere() { return !this.locked && Math.abs(latOf(this.here.x, this.here.y)) > POLAR ? 'ventisca' : this.more && !this.locked ? this.hereW : this.weather; }   // (lo que manda un op, también en los polos)
  get t() { return this.dayIndex + this.hour / 24; }                // (con decimales)
  get season() { return seasonOf(this.realDay).season; }
  get year() { return new Date(this.realDay * DAY_MS).getUTCFullYear(); }
  get dayOfSeason() { return this.realDay - seasonOf(this.realDay).start + 1; }
  get info() { return WEATHER[this.weatherHere]; }
  get raining() { return !!this.info.rain && !this.game.indoors; }
  isNight() {
    const h = this.localHour;
    if (!DAY_LENGTH) return h >= 20 || h < 6;
    const S = this.sunTimes();
    return h >= S.set || h < S.rise;
  }
  // Today's sunrise and sunset ({ rise, set, len, noon, peak: the sun's height at noon, degrees }, local hours) at the
  // latitude of y (by default where the player is); with the switch off, always 6:00 and 20:00
  sunTimes(y = this.here.y, x = this.here.x) { return DAY_LENGTH ? sunTimesFor(this.realDay, latOf(x, y), Math.round(zone.off / HOUR_MS)) : FIXED_SUN; }
  // The village's (the village hour, days.hour, goes with it)
  villageSun() { return DAY_LENGTH ? sunTimesFor(this.realDay, PLANET.homeLat, Math.round(zone.off / HOUR_MS)) : FIXED_SUN; }
  // The moon's phase, 0..1 (0 new, 0.5 full), the same for everybody (with the switch off, always full: 0.5)
  moonPhase() {
    if (!MOON_PHASES) return 0.5;
    const d = (this.now - zone.off) / DAY_MS - NEW_MOON0;   // (now is Madrid's as if it were UTC: back to UTC)
    return (((d / SYNODIC) % 1) + 1) % 1;
  }
  // The phase, how much is lit, its id (MOON_NAMES) and its name in the player's language
  moon() { const phase = this.moonPhase(), key = MOON_NAMES[Math.floor(phase * 8 + 0.5) % 8]; return { phase, lit: moonLit(phase), key, name: tr('time.moon.' + key) }; }
  label() {
    const hl = this.localHour, h = Math.floor(hl), m = Math.floor((hl % 1) * 60);
    // (at night, the moon's phase after the time)
    const moon = MOON_PHASES && this.isNight() ? ` · ${this.moon().name}` : '';
    return `${tr(`time.weekday.${weekdayOf(this.realDay)}`)} · ${tr('big.day', { n: this.dayOfSeason, season: tr('nature.season.' + this.localSeason) })} · ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}${moon}`;
  }
  weatherFor(day) {
    if (day === 0) return 'sol';
    const season = seasonOf(day + this.base).season;
    let r = ihash(day, 77, this.game.world.seed);
    for (const [w, p] of CHANCES[season]) { if (r < p) return w === 'nieve' ? 'lluvia' : w; r -= p; }   // (it never snows on this coast: what would be snow is rain)
    return 'sol';
  }

  // dayBase: las partidas de antes siguen en el día en que iban. seenDay: el último día que amaneció jugando (antes se
  // guardaba como "seen", que es también lo que ha tenido el jugador: si no es un número, es eso, y se empieza hoy)
  reset(save = {}) {
    const today = Math.floor(madridMs() / DAY_MS);
    this.dayBase = save.dayBase ?? today - Math.floor((save.clock || 0) / OLD_DAY_LEN + OLD_START_HOUR / 24);
    this.shift = save.timeShift || 0;
    this.game.frozenHour = save.frozenHour ?? null;
    const last = Number.isFinite(save.seenDay) ? save.seenDay : Number.isFinite(save.seen) ? save.seen : null;
    this.day = last === null ? this.realDay : Math.min(this.realDay, Math.max(this.realDay - CATCH_UP, last));
    this.snowL = Number.isFinite(save.snowL) && save.snowL > 0 ? save.snowL : 0; this.snowD = Number.isFinite(save.snowD) ? Math.min(this.realDay, save.snowD) : this.realDay;   // (the snow that fell: its line and the day it last did: snowFalls)
    this.wday = -1;
    this.drops = [];
    this.shown = '';
    this.update(0);
  }
  save(out) { Object.assign(out, { dayBase: this.dayBase, timeShift: this.shift, seenDay: this.day, frozenHour: this.game.frozenHour ?? null }); if (this.snowL) { out.snowL = this.snowL; out.snowD = this.snowD; } else { delete out.snowL; delete out.snowD; } }

  // Cambia el aspecto del mundo según la estación (la vista rehace el suelo y las plantas al verlo)
  // (in winter there is snow on the high ground only, earth.js lookSeason: down here the land looks as at the end of the autumn)
  applySeason() { const gen = this.game.world.gen; gen.season = yearCode(this.localSeason, this.snowL || 0); gen.here = this.lookAt(this.here.x, this.here.y); }
  // (near the line it does not change at every step: 70 m between going up into the snow and out of it)
  lookAt(x, y) {
    const s = this.localSeason, L = this.snowL || (s === 3 ? SNOW_LINE : 0), H = L ? realHeight(x, y) : 0, k = Math.min(1, L / 300);
    if (L && (this.highUp = H > L - (this.highUp ? 100 : 30) * k)) return 3;
    return s === 3 ? 2 : s;
  }
  // The snow that falls where the player is lies: from a bit under there up, all the land is white (it is colder higher up); each day
  // without more, the line goes back up MELT m, till the winter's own one, or till there is none
  snowFalls() {
    if (this.weatherHere === 'nieve' || this.weatherHere === 'ventisca') {
      const H = Math.max(0, realHeight(this.here.x, this.here.y)), L = Math.max(1, Math.floor((H - 40) / 50) * 50), top = this.localSeason === 3 ? SNOW_LINE : 9999;
      if (L < top && !(this.snowL && this.snowL <= L)) { this.snowL = L; this.snowD = this.realDay; this.applySeason(); } else if (this.snowL) this.snowD = this.realDay;
    } else if (this.snowL && this.realDay > this.snowD) {
      const L = this.snowL + MELT * (this.realDay - this.snowD); this.snowD = this.realDay;
      this.snowL = L >= (this.localSeason === 3 ? SNOW_LINE : 1800) ? 0 : L; this.applySeason();
    }
  }

  update(dt) {
    const g = this.game, rd = this.realDay;
    if (rd !== this.wday) { this.wday = rd; this.weather = this.weatherFor(this.dayIndex); this.applySeason(); if (this.more && !this.locked) this.more.tick(0, true); }
    this.snowFalls();
    if (g.world.gen.here !== this.lookAt(this.here.x, this.here.y)) this.applySeason();   // (up to the snow, or down from it)
    // Amanece (ya jugando): un día nuevo, o los que han pasado sin jugar, cada uno con su tiempo
    if (rd > this.day && dt > 0) {
      const n = rd - this.day;
      for (let r = this.day + 1; r <= rd; r++) { this.weather = this.weatherFor(r - this.base); g.hook('onDay', r - this.base); }
      this.day = rd;
      this.weather = this.weatherFor(this.dayIndex);
      if (this.more && !this.locked) this.more.tick(0, true);
      const first = this.dayOfSeason === 1 ? tr('time.begins', { season: tr('nature.season.' + this.season) }) : '';
      const said = tr('nature.season.' + this.season), today = { season: said.charAt(0).toUpperCase() + said.slice(1), day: this.dayOfSeason, first, weather: this.info.name };
      if (n > 1 && !g.live.guest) hud.toast(tr('time.passed', { n, ...today }));
      else if (n === 1) hud.big({ title: tr('big.day', { n: this.dayOfSeason, season: tr('nature.season.' + this.season) }), sub: `${this.info.name}${first}`, kind: 'world', line: tr('time.day', today) });
    }
    // El tiempo que ha puesto un op (/weather, o /gamerule doWeatherCycle false): manda mientras dure; al acabar,
    // vuelve el del día
    const lock = g.weatherLock;
    if (lock && lock.until !== null && Date.now() >= lock.until) g.weatherLock = null;
    if (g.weatherLock && WEATHER[g.weatherLock.w]) { this.weather = g.weatherLock.w; this.locked = true; }
    else if (this.locked) { this.locked = false; this.weather = this.weatherFor(this.dayIndex); this.more?.tick(0, true); }
    if (this.more && !this.locked) {
      this.more.tick(dt, dt === 0);
      // (hail coming: said once, outdoors)
      const hail = this.hereW === 'granizo';
      if (hail && !this.hailSaid && !g.indoors && g.scene === g.world && dt > 0) hud.toast(tr('weather.hail.start'));
      this.hailSaid = hail;
    }
    // /gamerule doDaylightCycle false: el reloj se queda a la hora que era (lo lleva quien lleva el mundo)
    if (g.rules.doDaylightCycle === false && !g.live.guest) {
      if (g.frozenHour == null) g.frozenHour = this.hour;
      else { const d = ((g.frozenHour - this.hour + 36) % 24) - 12; if (Math.abs(d) > 1 / 240) this.shift += d; }
    } else if (g.frozenHour != null && !g.live.guest) g.frozenHour = null;
    // (the clock: the text is made only when the minute, the day, the sky or the language change)
    const minute = Math.floor(this.localHour * 60) + (this.dayOfSeason + this.localSeason * 100) * 1440, sky = skyGlyph(this.weatherHere, this.isNight());
    if (minute !== this.shown || sky !== this.shownSky || langV !== this.shownLang) { this.shown = minute; this.shownSky = sky; this.shownLang = langV; hud.clock(this.label(), sky); }
    // Lluvia, nieve y rayos
    // (in a vehicle with its windows up, carcabin.js: on its roof, a patter, as on a glass roof)
    const w = this.info, cab = !!g.player?.pose?.shelter?.shut, outside = !g.indoors && !cab, roof = g.underGlass || cab;
    Audio.rain(w.rain && (outside || roof) ? w.rain : 0, !outside && roof);
    // (hail: a rattle on the ground, on the roof over one's head, or muffled on the house's roof)
    if (MORE_WEATHER) Audio.hail(!w.hail ? 0 : outside || roof ? 1 : g.indoors && g.scene === g.world ? 0.45 : 0, !outside);
    Audio.quietBirds = this.isNight() || !!w.rain || !!w.snow;
    if (w.rain === 2 && (outside || roof)) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) { this.nextBolt = 7 + Math.random() * 10; this.flash = Settings.v.noFlash ? 0.15 : 1; this.bolts++; Audio.thunder(); }
    }
    this.flash = Math.max(0, this.flash - dt * 2.5);
  }

  // Poner una hora del día de hoy (en horas, con decimales: 18.5 son las 18:30), con el comando /time set: el
  // reloj sigue andando desde ahí. Y volver a la hora de Madrid (/time reset)
  setHour(hour) {
    const here = this.now - this.shift * HOUR_MS;
    this.shift = hour - (here % DAY_MS) / HOUR_MS;
    if (this.game.frozenHour != null) this.game.frozenHour = hour;   // (con el reloj parado, se para a la nueva)
    this.update(0);
  }
  realHour() { this.shift = 0; if (this.game.frozenHour != null) this.game.frozenHour = this.hour; this.update(0); }
  // Sleeping moved to needs.js (Needs.sleep: rest, the day nap, "well rested"). The time is still not skipped: it is the
  // real one. (Kept for old callers: o is the bed, or null)
  sleep(o = null) { return this.game.needs?.sleep(o); }

  // Oscuridad (0 a 1) según la hora de aquí
  darkness() {
    const h = this.localHour;
    let d;
    if (!DAY_LENGTH) d = h < 4.5 ? 0.72 : h < 7 ? 0.72 * (1 - (h - 4.5) / 2.5) : h < 18 ? 0 : h < 21 ? 0.72 * ((h - 18) / 3) : 0.72;
    else {
      // (the same ramps round today's sunrise and sunset: from 1.5 h before sunrise to 1 h after it, and from 2 h before
      // sunset to 1 h after it; the half of the day after noon goes with the sunset, the other with the sunrise)
      const S = this.sunTimes(), x = ((((h - S.noon + 12) % 24) + 24) % 24) - 12, half = S.len / 2;
      d = 0.72 * Math.max(0, Math.min(1, x >= 0 ? (x - half + 2) / 3 : 1 - (x + half + 1.5) / 2.5));
    }
    if (this.info.rain) d += 0.14 * this.info.rain;
    else if (['nubes', 'niebla', 'ventisca'].includes(this.weatherHere)) d += 0.06;
    return Math.min(0.85, d);
  }




}
