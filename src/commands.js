// The commands, as in Minecraft (in English; what is passed to them is also understood in Spanish). A
// player types them in the chat or, from the server's terminal, the server's world, which is op (see server.js). The
// coordinates are those the game shows (the village at 0, 0) and ~ is where whoever types it is (~5: five more).
// runCommand(game, text, say): say(text, kind) reports what happens.
import { dir8 } from './heading.js';
import { CITY } from './world/city.js';
import { Profile } from './accounts.js';
import { t, has, noun } from './i18n.js';
import { ITEMS, itemNoun } from './items.js';
import { GAMEMODES, RULES } from './game.js';
import { DIFFICULTIES, EFFECT_NAMES } from './combat.js';
import { DARK } from './mobs.js';
import { WORLD_SEED } from './world/gen.js';
import { B } from './world/biomes.js';
import { CENTER } from './world/village.js';
import { PIECES } from './pieces.js';
import { RECIPES } from './recipes.js';
import { ACH } from './progress.js';
import { placeKind } from './explore.js';
import { wrapX, dxOf, distOf, inPlanet } from './world/planet.js';
import { HAMLET_LIST } from './world/placed.js';
import { WEATHER } from './time.js';

// Named hours for /time set (besides HH:MM)
const NAMED_HOURS = { sunrise: 6, day: 7, noon: 12, sunset: 19, night: 21, midnight: 0, amanecer: 6, dia: 7, mediodia: 12, tarde: 17, noche: 21, medianoche: 0 };
const clockText = h => { const m = Math.round(h * 60) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

// The words in <> of the help and usage lines (<player>, <item>…), in the current language: t('cmd.give.usage', W). They go
// as parameters because tools/i18n_check.py compares what looks like markup between the languages
const W = Object.defineProperties({}, Object.fromEntries(['player', 'user', 'your_user', 'item', 'count', 'effect', 'text', 'action', 'minutes', 'piece', 'biome', 'achievement', 'rule'].map(k => [k, { enumerable: true, get: () => t('cmd.word.' + k) }])));
// /op and /deop (giving or removing the op commands) are only typed in the server's terminal, as in Minecraft
const opHere = (game, say, cmd) => say(`${t('cmd.op_here', { ...W, cmd })}${game.live.amOp ? ' ' + t('cmd.op_here.you') : ''}`, 'err');
// The op commands: if you are not one, it is said and nothing is done
const needOp = (game, say, cmd) => { if (game.live.amOp) return false; say(t('cmd.need_op', { cmd }), 'err'); return true; };
const plain = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
// An item by its name (without accents or capitals) or by its identifier (with _ or with spaces)
function findItem(text) {
  const want = plain(text), id = want.replace(/\s+/g, '_');
  // (the big things of the weight inventory, carry-items.js, are not given or cleared by name: they are carried)
  const ok = k => !ITEMS[k].bulky;
  if (ITEMS[id] && ok(id)) return id;
  return Object.keys(ITEMS).find(k => ok(k) && plain(ITEMS[k].name) === want) || Object.keys(ITEMS).find(k => ok(k) && plain(ITEMS[k].name).startsWith(want)) || null;
}
// What can be typed in each command (in English, as in Minecraft, and in Spanish)
const GM_NAMES = { supervivencia: 'survival', survival: 'survival', s: 'survival', 0: 'survival', creativo: 'creative', creative: 'creative', c: 'creative', 1: 'creative', espectador: 'spectator', spectator: 'spectator', sp: 'spectator', 3: 'spectator' };
const WEATHER_NAMES = { blizzard: 'ventisca', ventisca: 'ventisca', storm: 'tormenta', clear: 'sol', clouds: 'nubes', cloudy: 'nubes', rain: 'lluvia', thunder: 'tormenta', fog: 'niebla', snow: 'nieve', sol: 'sol', despejado: 'sol', nubes: 'nubes', nublado: 'nubes', lluvia: 'lluvia', tormenta: 'tormenta', niebla: 'niebla', nieve: 'nieve', hail: 'granizo', granizo: 'granizo', sleet: 'aguanieve', aguanieve: 'aguanieve' };
const weatherSaid = w => (has(`cmd.weather.word.${w}`) ? t(`cmd.weather.word.${w}`) : w);
const DIFF_NAMES = { pacifico: 'peaceful', peaceful: 'peaceful', p: 'peaceful', 0: 'peaceful', facil: 'easy', easy: 'easy', e: 'easy', 1: 'easy', normal: 'normal', n: 'normal', 2: 'normal', dificil: 'hard', hard: 'hard', h: 'hard', 3: 'hard' };
const EFFECTS = { speed: 'rapido', rapidez: 'rapido', strength: 'fuerza', fuerza: 'fuerza', resistance: 'resistencia', resistencia: 'resistencia', regeneration: 'regeneracion', regeneracion: 'regeneracion', tireless: 'incansable', incansable: 'incansable', instant_health: 'curacion', curacion: 'curacion' };
const PLACES = { village: 'aldea', aldea: 'aldea', temple: 'templo', templo: 'templo', lighthouse: 'faro', faro: 'faro', cave: 'cueva', cueva: 'cueva', camp: 'campamento', campamento: 'campamento', tower: 'torre', torre: 'torre', shipwreck: 'barco', barco: 'barco', mine: 'mina', mina: 'mina', spring: 'manantial', manantial: 'manantial', tree: 'arbol', arbol: 'arbol', tor: 'risco', risco: 'risco', salt_lick: 'salegar', salegar: 'salegar' };
const LOCATE_R = 6000;
const BIOME_IDS = { desert: B.DESERT, desierto: B.DESERT, ice: B.ICE, hielo: B.ICE, snowy_tundra: B.SNOW, tundra: B.SNOW, forest: B.FOREST, bosque: B.FOREST, taiga: B.PINES, pinos: B.PINES, swamp: B.SWAMP, pantano: B.SWAMP, plains: B.MEADOW, pradera: B.MEADOW, ocean: B.OCEAN, mar: B.OCEAN, beach: B.BEACH, playa: B.BEACH, mountains: B.ROCKY, montana: B.ROCKY, lake: B.LAKE, lago: B.LAKE };
// What can be made to appear with /summon: creatures (whoever runs the world runs them), wild animals (each
// player's own) and farm animals (the world's)
export const SUMMON = {
  zombie: ['mob', 'zombie'], zombi: ['mob', 'zombie'], skeleton: ['mob', 'esqueleto'], esqueleto: ['mob', 'esqueleto'], bat: ['mob', 'murcielago'], murcielago: ['mob', 'murcielago'],
  deer: ['wild', 'ciervo'], ciervo: ['wild', 'ciervo'], boar: ['wild', 'jabali'], jabali: ['wild', 'jabali'], swan: ['wild', 'cisne'], cisne: ['wild', 'cisne'],
  cow: ['farm', 'vaca'], vaca: ['farm', 'vaca'], sheep: ['farm', 'oveja'], oveja: ['farm', 'oveja'], pig: ['farm', 'cerdo'], cerdo: ['farm', 'cerdo'], chicken: ['farm', 'gallina'], gallina: ['farm', 'gallina'],
  duck: ['farm', 'pato'], pato: ['farm', 'pato'], rabbit: ['farm', 'conejo'], conejo: ['farm', 'conejo'], goat: ['farm', 'cabra'], cabra: ['farm', 'cabra'],
  // (a motor vehicle, a record of the world: whoever runs it makes it, its fuel full; vehicles.js)
  offroad: ['vehicle', 'offroad'], '4x4': ['vehicle', 'offroad'], car: ['vehicle', 'offroad'], todoterreno: ['vehicle', 'offroad'], coche: ['vehicle', 'offroad'],
  // (and the cars of the streets, carshapes.js)
  small_car: ['vehicle', 'st_small'], sedan: ['vehicle', 'st_sedan'], berlina: ['vehicle', 'st_sedan'], suv: ['vehicle', 'st_suv'], van: ['vehicle', 'st_van'], furgoneta: ['vehicle', 'st_van'], taxi: ['vehicle', 'st_taxi'], police_car: ['vehicle', 'st_police'], coche_policia: ['vehicle', 'st_police'],
  hatch: ['vehicle', 'hatch'], hatchback: ['vehicle', 'hatch'], supermini: ['vehicle', 'hatch'], utilitario: ['vehicle', 'hatch'],
  coupe: ['vehicle', 'coupe'], sports_car: ['vehicle', 'coupe'], deportivo: ['vehicle', 'coupe'], supercar: ['vehicle', 'supercar'], superdeportivo: ['vehicle', 'supercar'],
};
// What /tp takes for the marked route's end (route.js), in English and in Spanish
const MARK_WORDS = new Set(['destination', 'dest', 'marker', 'route', 'waypoint', 'destino', 'marcador', 'ruta']);
// … and for the city (its Plaza Mayor)
const CITY_WORDS = new Set(['city', 'castello', 'castellon', 'ciudad']);
// … and for any town, by its name or how it begins: /tp Madrigal, /tp Alcalà de Xivert
const townBy = s => { const q = plain(s); return q.length < 3 ? null : HAMLET_LIST.find(h => plain(h.name) === q) || HAMLET_LIST.find(h => plain(h.name).startsWith(q)) || null; };
const FILL_MAX = 4096;   // tiles a /fill can touch
const num = v => (v !== undefined && v !== '' && Number.isFinite(+v) ? +v : null);
const r2 = v => Math.round(v * 100) / 100;
const yes = v => ({ true: true, false: false, si: true, 'sí': true, no: false })[plain(v)];

// Coordinates: the game's (the village at 0, 0), or with ~ from where whoever types it is
const isCoord = v => v !== undefined && (v[0] === '~' ? v === '~' || num(v.slice(1)) !== null : num(v) !== null);
function coord(v, here, center) { if (v[0] === '~') return here + (v.length > 1 ? num(v.slice(1)) : 0); return center + num(v); }
const coords = (game, vx, vy) => { const p = game.player; return [wrapX(coord(vx, p.x, CENTER.x)), coord(vy, p.y, CENTER.y)]; };
const shown = (x, y) => `${Math.round(dxOf(x, CENTER.x))}, ${Math.round(y - CENTER.y)}`;
// Which way it lies (by the real north)
function heading(dx, dy) {
  return t(`place.dir.${dir8(dx, dy)}`);
}
// Asking something of some players (by their name, @a or @s): to you your game does it; to the others, theirs
function order(game, say, who, m) {
  const targets = game.live.playersNamed(who);
  if (!targets.length) { say(t('cmd.nobody', { who }), 'err'); return null; }
  return targets.map(x => { if (x.me) { const r = game.fromOp(m); if (r) say(r, 'ok'); return { me: true }; } game.live.order(x.conn, m); return { name: x.peer.name }; });
}
// What order() gives ([{ me: true } or { name }]), as a list to read
const named = list => list.map(x => (x.me ? t('cmd.you') : x.name)).join(', ');
// The player at the start, if it is a player (and what is left), or @s
function whoFirst(game, args) {
  if (args.length && (args[0][0] === '@' || game.live.playersNamed(args[0]).length)) return [args[0], args.slice(1)];
  return ['@s', args];
}
// Who runs the world, to name them
const runner = game => (game.live.host?.server ? t('cmd.runner.server') : game.live.hostName || t('cmd.runner'));
// What it asks of whoever runs the world when playing in someone else's (or your game does it if you run it)
function toHost(game, say, m) {
  if (!game.live.guest) { const r = game.fromHost(m); if (r) say(r, 'ok'); return; }
  game.live.order(game.live.hostConn, m);
  say(t('cmd.asked', { name: runner(game) }), 'ok');
}

export const COMMANDS = {
  op: { get help() { return t('cmd.op.help', W); }, run(game, say) { opHere(game, say, 'op'); } },
  deop: { get help() { return t('cmd.deop.help', W); }, run(game, say) { opHere(game, say, 'deop'); } },
  gamemode: {
    get help() { return t('cmd.gamemode.help'); },
    run(game, say, [mode = '', who = '@s']) {
      if (needOp(game, say, 'gamemode')) return;
      const gm = GM_NAMES[plain(mode)];
      if (!gm) { say(t('cmd.gamemode.usage'), 'err'); return; }
      const names = order(game, say, who, { t: 'gamemode', gm });
      if (names) say(t('cmd.gamemode.done', { mode: GAMEMODES[gm], names: named(names) }), 'ok');
    },
  },
  defaultgamemode: {
    get help() { return t('cmd.defaultgamemode.help'); },
    run(game, say, [mode = '']) {
      if (!mode) { say(t('cmd.defaultgamemode.now', { mode: GAMEMODES[game.defaultGamemode] }), 'sys'); return; }
      if (needOp(game, say, 'defaultgamemode')) return;
      const gm = GM_NAMES[plain(mode)];
      if (!gm) { say(t('cmd.defaultgamemode.usage'), 'err'); return; }
      game.defaultGamemode = gm;
      game.onSave?.();
      say(t('cmd.defaultgamemode.done', { mode: GAMEMODES[gm] }), 'ok');
    },
  },
  give: {
    get help() { return t('cmd.give.help', W); },
    run(game, say, args) {
      if (needOp(game, say, 'give')) return;
      let who = '@s', rest = args;
      if (args.length > 1 && game.live.playersNamed(args[0]).length && !findItem(args.join(' '))) [who, ...rest] = args;
      const n = rest.length > 1 && num(rest[rest.length - 1]) !== null ? Math.max(1, Math.min(9999, Math.floor(num(rest.pop())))) : 1;
      const id = rest.length && findItem(rest.join(' '));
      if (!id) { say(rest.length ? t('cmd.no_item', { name: rest.join(' ') }) : t('cmd.give.usage', W), 'err'); return; }
      const names = order(game, say, who, { t: 'give', id, n });
      if (names) say(t('cmd.give.done', { n, item: itemNoun(id), names: named(names) }), 'ok');
    },
  },
  clear: {
    get help() { return t('cmd.clear.help'); },
    run(game, say, args) {
      if (needOp(game, say, 'clear')) return;
      const [who, rest] = whoFirst(game, args);
      const n = rest.length > 1 && num(rest[rest.length - 1]) !== null ? Math.max(1, Math.floor(num(rest.pop()))) : null;
      const id = rest.length ? findItem(rest.join(' ')) : null;
      if (rest.length && !id) { say(t('cmd.no_item', { name: rest.join(' ') }), 'err'); return; }
      const names = order(game, say, who, { t: 'clear', id, n });
      if (names?.some(x => !x.me)) say(t(id ? 'cmd.clear.done' : 'cmd.clear.done_all', { item: id ? ITEMS[id].name : '', names: named(names.filter(x => !x.me)) }), 'ok');
    },
  },
  effect: {
    get help() { return t('cmd.effect.help', W); },
    run(game, say, [sub = '', who = '', kind = '', secs = '']) {
      if (needOp(game, say, 'effect')) return;
      sub = plain(sub);
      const e = kind ? EFFECTS[plain(kind)] : null;
      if (!['give', 'clear'].includes(sub) || !who || (sub === 'give' && !e) || (kind && !e)) { say(t('cmd.effect.usage', W), 'err'); return; }
      const s = Math.max(1, Math.min(3600, num(secs) ?? 30));
      const names = order(game, say, who, sub === 'give' ? { t: 'effect', give: e, secs: s } : { t: 'effect', clear: e || 'all' });
      if (names?.some(x => !x.me)) say(t(sub === 'give' ? 'cmd.effect.given' : 'cmd.effect.cleared', { effect: EFFECT_NAMES[e] || '', names: named(names.filter(x => !x.me)) }), 'ok');
    },
  },
  xp: {
    get help() { return t('cmd.xp.help', W); },
    run(game, say, [sub = '', who = '', n = '', unit = '']) {
      if (needOp(game, say, 'xp')) return;
      sub = plain(sub);
      if (!['add', 'set'].includes(sub) || !who || num(n) === null) { say(t('cmd.xp.usage', W), 'err'); return; }
      const levels = ['levels', 'level', 'l', 'niveles'].includes(plain(unit));
      const names = order(game, say, who, { t: 'xp', set: sub === 'set', n: Math.floor(num(n)), levels });
      if (names?.some(x => !x.me)) say(t('cmd.xp.done', { how: sub, names: named(names.filter(x => !x.me)) }), 'ok');
    },
  },
  kill: {
    get help() { return t('cmd.kill.help'); },
    run(game, say, [who = '@s']) {
      if (needOp(game, say, 'kill')) return;
      if (who === '@e') {
        const p = game.player;
        if (game.scene !== game.world) { const n = game.scene.monsters?.length || 0; if (game.scene.monsters) game.scene.monsters.length = 0; say(t('op.cleared_mobs', { n }), 'ok'); return; }
        toHost(game, say, { t: 'killmobs', x: r2(p.x), y: r2(p.y) });
        return;
      }
      const names = order(game, say, who, { t: 'kill' });
      if (names?.some(x => !x.me)) say(t('cmd.kill.done', { names: named(names.filter(x => !x.me)) }), 'ok');
    },
  },
  summon: {
    get help() { return t('cmd.summon.help'); },
    run(game, say, [kind = '', vx, vy]) {
      if (needOp(game, say, 'summon')) return;
      const s = SUMMON[plain(kind)], p = game.player;
      if (!s) { say(t('cmd.summon.usage'), 'err'); return; }
      if (game.scene !== game.world) { say(t('cmd.outside_only'), 'err'); return; }
      const [x, y] = isCoord(vx) && isCoord(vy) ? coords(game, vx, vy) : [wrapX(p.x + (p.face?.x || 0) * 2), p.y + (p.face?.y || 1) * 2];
      if (!inPlanet(x, y)) { say(t('cmd.off_planet'), 'err'); return; }
      // (a vehicle: 4 m ahead, facing the way you face, unless x y are given)
      if (s[0] === 'vehicle') { const a = Math.atan2(p.face?.x || 0, p.face?.y ?? 1), far = isCoord(vx) && isCoord(vy); toHost(game, say, { t: 'summon', kind: 'vehicle', type: s[1], x: r2(far ? x : wrapX(p.x + Math.sin(a) * 4.5)), y: r2(far ? y : p.y + Math.cos(a) * 4.5), a: r2(a) }); return; }
      toHost(game, say, { t: 'summon', kind: s[0], type: s[1], x: r2(x), y: r2(y) });
    },
  },
  spawnpoint: {
    get help() { return t('cmd.spawnpoint.help'); },
    run(game, say, args) {
      if (needOp(game, say, 'spawnpoint')) return;
      const [who, rest] = isCoord(args[0]) ? ['@s', args] : [args[0] || '@s', args.slice(1)];
      const p = game.player, at = isCoord(rest[0]) && isCoord(rest[1]) ? coords(game, rest[0], rest[1]) : [r2(p.x), r2(p.y)];
      const names = order(game, say, who, { t: 'spawn', x: r2(at[0]), y: r2(at[1]) });
      if (names) say(t('cmd.spawnpoint.done', { at: shown(...at), names: named(names) }), 'ok');
    },
  },
  setworldspawn: {
    get help() { return t('cmd.setworldspawn.help'); },
    run(game, say, [x, y]) {
      if (needOp(game, say, 'setworldspawn')) return;
      const p = game.player, at = isCoord(x) && isCoord(y) ? coords(game, x, y) : [p.x, p.y];
      game.worldSpawn = [r2(at[0]), r2(at[1])];
      game.onSave?.();
      say(t('cmd.setworldspawn.done', { at: shown(...game.worldSpawn) }), 'ok');
    },
  },
  list: {
    get help() { return t('cmd.list.help'); },
    run(game, say) {
      const live = game.live, me = Profile.server ? null : live.role === 'host' ? t('cmd.list.runs', { name: game.player.name }) : game.player.name;
      const others = live.joined ? live.others.filter(p => p.playing && !p.server).map(p => (p.host ? t('cmd.list.runs', { name: p.name }) : p.name)) : [];
      const all = me ? [me, ...others] : others;
      say(`${t('cmd.list.done', { n: all.length, names: all.join(', ') || t('cmd.list.nobody') })}${live.joined && (live.host?.server || Profile.server) ? ' ' + t('cmd.list.server') : ''}`, 'sys');
    },
  },
  msg: {
    get help() { return t('cmd.msg.help', W); },
    run(game, say, [who = '', ...words]) {
      const text = words.join(' ').trim(), to = who && game.live.playersNamed(who).find(x => !x.me);
      if (!who || !text) { say(t('cmd.msg.usage', W), 'err'); return; }
      if (!to) { say(t('cmd.nobody_else', { who }), 'err'); return; }
      game.live.chat(text, { dm: true }, to.conn);
      say(t('cmd.msg.done', { name: to.peer.name, text }), 'dm');
    },
  },
  me: {
    get help() { return t('cmd.me.help', W); },
    run(game, say, words) {
      const text = words.join(' ').trim();
      if (!text) { say(t('cmd.me.usage', W), 'err'); return; }
      game.live.chat(text, { me: true });
      say(`* ${game.player.name} ${text}`, 'me');
    },
  },
  say: {
    get help() { return t('cmd.say.help', W); },
    run(game, say, words) {
      if (needOp(game, say, 'say')) return;
      const text = words.join(' ').trim();
      if (!text) { say(t('cmd.say.usage', W), 'err'); return; }
      game.live.chat(text, { say: true });
      say(`[${game.player.name}] ${text}`, 'say');
    },
  },
  title: {
    get help() { return t('cmd.title.help', W); },
    run(game, say, [who = '', ...words]) {
      if (needOp(game, say, 'title')) return;
      const text = words.join(' ').trim();
      if (!who || !text) { say(t('cmd.title.usage', W), 'err'); return; }
      const names = order(game, say, who, { t: 'title', text: text.slice(0, 80) });
      if (names?.some(x => !x.me)) say(t('cmd.title.done', { names: named(names.filter(x => !x.me)) }), 'ok');
    },
  },
  weather: {
    get help() { return t('cmd.weather.help'); },
    run(game, say, [kind = '', mins = '']) {
      const T = game.days, lock = game.weatherLock, word = plain(kind);
      if (!word || word === 'query') {
        const left = lock?.until ? Math.max(1, Math.ceil((lock.until - Date.now()) / 60000)) : 0;
        say(t(!lock ? 'cmd.weather.day' : lock.until === null ? 'cmd.weather.endless' : 'cmd.weather.left', { w: weatherSaid(T.weatherHere), n: left }), 'sys');
        return;
      }
      if (needOp(game, say, 'weather')) return;
      if (word === 'reset' || word === 'auto' || word === 'cycle') {
        game.weatherLock = game.rules.doWeatherCycle === false ? { w: T.weatherFor(T.dayIndex), until: null } : null;
        game.onSave?.();
        say(t('cmd.weather.reset'), 'ok');
        return;
      }
      // (for good, until /weather reset: the user, 2026-12-26; before, 15 minutes. With a number, those minutes)
      const w = WEATHER[WEATHER_NAMES[word]] ? WEATHER_NAMES[word] : null, forever = !mins || ['forever', 'inf', 'infinite', 'siempre'].includes(plain(mins)), m = forever ? null : num(mins);
      if (!w || (!forever && !(m > 0))) { say(t('cmd.weather.usage'), 'err'); return; }
      game.weatherLock = { w, until: forever ? null : Date.now() + m * 60000 };
      game.onSave?.();
      say(forever ? t('cmd.weather.set_endless', { w: weatherSaid(w) }) : t('cmd.weather.set', { w: weatherSaid(w), n: m }), 'ok');
    },
  },
  toggledownfall: {
    get help() { return t('cmd.toggledownfall.help'); },
    run(game, say) {
      if (needOp(game, say, 'toggledownfall')) return;
      const info = game.days.info, w = info.rain || info.snow ? 'sol' : game.days.season === 3 ? 'nieve' : 'lluvia';
      game.weatherLock = { w, until: null };   // (for good, as /weather)
      game.onSave?.();
      say(t('cmd.weather.set_endless', { w: weatherSaid(w) }), 'ok');
    },
  },
  seed: { get help() { return t('cmd.seed.help'); }, run(game, say) { say(t('cmd.seed.done', { seed: String(WORLD_SEED) }), 'sys'); } },
  difficulty: {
    get help() { return t('cmd.difficulty.help'); },
    run(game, say, [level = '']) {
      if (!level) { say(t('cmd.difficulty.now', { level: DIFFICULTIES[game.difficulty] }), 'sys'); return; }
      if (needOp(game, say, 'difficulty')) return;
      const d = DIFF_NAMES[plain(level)];
      if (!d) { say(t('cmd.difficulty.usage'), 'err'); return; }
      game.difficulty = d;
      game.onSave?.();
      say(`${t('cmd.difficulty.now', { level: DIFFICULTIES[d] })}${d === 'peaceful' ? ` ${t('commands.difficulty.peaceful')}` : ''}`, 'ok');
    },
  },
  light: {
    get help() { return t('cmd.light.help', { dark: String(DARK) }); },
    run(game, say) {
      const p = game.player, m = game.mobs;
      if (game.scene !== game.world) { say(t('cmd.light.cave'), 'sys'); return; }
      const tx = Math.floor(p.x), ty = Math.floor(p.y), sky = game.world.roofAt(tx, ty) && !game.world.glassRoofAt(tx, ty) ? 0 : m.sky(), block = m.block(tx, ty);
      say(`${t('cmd.light.done', { n: Math.max(sky, block), sky, block })} ${t(Math.max(sky, block) <= DARK ? 'cmd.light.dark' : 'cmd.light.safe')}`, 'sys');
    },
  },
  locate: {
    get help() { return t('cmd.locate.help'); },
    run(game, say, [what = '', which = '']) {
      if (needOp(game, say, 'locate')) return;
      const p = game.player;
      if (plain(what) === 'biome' || plain(what) === 'bioma') {
        const b = BIOME_IDS[plain(which)];
        if (b === undefined) { say(t('cmd.locate.biome_usage'), 'err'); return; }
        // (in rings around you, further and further: the first that comes up)
        for (let r = 0; r <= 8000; r += 24) {
          const n = Math.max(1, Math.round((2 * Math.PI * r) / 24));
          let best = null;
          for (let i = 0; i < n; i++) {
            const a = (i / n) * Math.PI * 2, x = wrapX(p.x + Math.cos(a) * r), y = p.y + Math.sin(a) * r;
            if (inPlanet(x, y) && game.world.gen.biomeAt(x, y) === b) { best = [x, y]; break; }
          }
          if (best) { const d = Math.round(distOf(...best, p.x, p.y)); say(t('cmd.locate.place', { place: t(`biome.${b}`), n: d, dir: heading(dxOf(best[0], p.x), best[1] - p.y), at: shown(...best) }), 'ok'); return; }
        }
        say(t('cmd.locate.no_biome', { biome: noun('biome', b) }), 'sys');
        return;
      }
      const kind = PLACES[plain(what)];
      if (!kind) { say(t('cmd.locate.usage', W), 'err'); return; }
      const q = game.places.nearest(p.x, p.y, [kind], LOCATE_R);
      if (q) say(t('cmd.locate.place', { place: game.places.title(q), n: Math.round(distOf(q.x, q.y, p.x, p.y)), dir: heading(dxOf(q.x, p.x), q.y - p.y), at: shown(q.x, q.y) }), 'ok');
      else say(t('cmd.locate.none', { kind: placeKind(kind), n: LOCATE_R }), 'sys');
    },
  },
  setblock: {
    get help() { return t('cmd.setblock.help', W); },
    run(game, say, [x, y, ...name]) {
      if (needOp(game, say, 'setblock')) return;
      COMMANDS.fill.run(game, say, [x, y, x, y, ...name], 'setblock');
    },
  },
  fill: {
    get help() { return t('cmd.fill.help', { ...W, max: String(FILL_MAX) }); },
    run(game, say, [x1, y1, x2, y2, ...name], cmd = 'fill') {
      if (cmd === 'fill' && needOp(game, say, 'fill')) return;
      const usage = cmd === 'fill' ? t('cmd.fill.usage', W) : t('cmd.setblock.usage', W);
      if (![x1, y1, x2, y2].every(isCoord) || !name.length) { say(usage, 'err'); return; }
      const want = plain(name.join(' ')), key = want.replace(/\s+/g, '_'), id = ['air', 'aire'].includes(want) ? 'air' : PIECES[key] ? key : Object.keys(PIECES).find(k => plain(PIECES[k].name) === want);
      if (!id) { say(t('cmd.fill.no_piece', { name: name.join(' '), list: Object.keys(PIECES).join(', ') }), 'err'); return; }
      if (game.scene !== game.world) { say(t('cmd.outside_only'), 'err'); return; }
      const [ax, ay] = coords(game, x1, y1), [bx, by] = coords(game, x2, y2);
      const w = Math.abs(Math.round(dxOf(bx, ax))) + 1, h = Math.abs(Math.floor(by) - Math.floor(ay)) + 1;
      if (w * h > FILL_MAX) { say(t('cmd.fill.too_big', { n: String(w * h), max: String(FILL_MAX) }), 'err'); return; }
      const sx = Math.sign(dxOf(bx, ax)) || 1, sy = Math.sign(by - ay) || 1, x0 = Math.floor(ax), y0 = Math.floor(ay);
      let n = 0;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
        const tx = Math.floor(wrapX(x0 + i * sx + 0.5)), ty = y0 + j * sy;
        if (!inPlanet(tx + 0.5, ty + 0.5)) continue;
        game.world.setTile(tx, ty, id);
        n++;
      }
      game.onSave?.();
      say(id === 'air' ? t('cmd.fill.emptied', { n }) : t('cmd.fill.done', { n, piece: { name: PIECES[id].name } }), 'ok');
    },
  },
  recipe: {
    get help() { return t('cmd.recipe.help', W); },
    run(game, say, [sub = '', who = '', ...what]) {
      if (needOp(game, say, 'recipe')) return;
      sub = plain(sub);
      const all = what.join(' ') === '*', id = all ? '*' : findItem(what.join(' '));
      if (!['give', 'take'].includes(sub) || !who || !id || (!all && !RECIPES.some(r => r.out === id))) { say(id && !all ? t('cmd.recipe.none', { item: itemNoun(id) }) : t('cmd.recipe.usage', W), 'err'); return; }
      const names = order(game, say, who, { t: 'recipe', give: sub === 'give', id });
      if (names?.some(x => !x.me)) say(t(sub === 'give' ? 'cmd.recipe.given' : 'cmd.recipe.taken', { names: named(names.filter(x => !x.me)) }), 'ok');
    },
  },
  achievement: {
    get help() { return t('cmd.achievement.help', W); },
    run(game, say, [sub = '', who = '', ...what]) {
      if (needOp(game, say, 'achievement')) return;
      sub = plain(sub);
      const want = plain(what.join(' ')), id = want === '*' ? '*' : ACH.find(([k, name]) => k === want || plain(name) === want)?.[0];
      if (!['grant', 'revoke'].includes(sub) || !who || !id) { say(t('cmd.achievement.usage', { ...W, list: ACH.map(a => a[0]).join(', ') }), 'err'); return; }
      const names = order(game, say, who, { t: 'achievement', grant: sub === 'grant', id });
      if (names?.some(x => !x.me)) say(t(sub === 'grant' ? 'cmd.achievement.given' : 'cmd.achievement.taken', { names: named(names.filter(x => !x.me)) }), 'ok');
    },
  },
  spectate: {
    get help() { return t('cmd.spectate.help', W); },
    run(game, say, [who = '']) {
      if (needOp(game, say, 'spectate')) return;
      if (!who) { game.spectating = null; say(t('cmd.spectate.off'), 'ok'); return; }
      if (game.gamemode !== 'spectator') { say(t('cmd.spectate.need'), 'err'); return; }
      const to = game.live.playersNamed(who).find(x => !x.me);
      if (!to) { say(t('cmd.nobody_else', { who }), 'err'); return; }
      game.spectating = to.peer.id;
      say(t('cmd.spectate.on', { name: to.peer.name }), 'ok');
    },
  },
  gamerule: {
    get help() { return t('cmd.gamerule.help', { ...W, rules: Object.keys(RULES).join(', ') }); },
    run(game, say, [rule = '', value = '']) {
      const key = Object.keys(RULES).find(k => k.toLowerCase() === rule.toLowerCase());
      if (!rule) { for (const k of Object.keys(RULES)) say(`${k} = ${game.rules[k]}`, 'sys'); return; }
      if (!key) { say(t('cmd.gamerule.unknown', { rule, list: Object.keys(RULES).join(', ') }), 'err'); return; }
      if (!value) { say(`${key} = ${game.rules[key]}`, 'sys'); return; }
      if (needOp(game, say, 'gamerule')) return;
      const v = yes(value);
      if (v === undefined) { say(t('cmd.gamerule.usage', { rule: key }), 'err'); return; }
      game.rules = { ...game.rules, [key]: v };
      // (without the weather cycle, the current one stays until it is set again)
      if (key === 'doWeatherCycle') game.weatherLock = v ? (game.weatherLock?.until === null ? null : game.weatherLock) : { w: game.days.weather, until: null };
      game.onSave?.();
      say(`${key} = ${v}${key === 'doDaylightCycle' && !v ? ' ' + t('cmd.gamerule.clock') : ''}`, 'ok');
    },
  },
  tp: {
    get help() { return t('cmd.tp.help', W); },
    run(game, say, args) {
      if (needOp(game, say, 'tp')) return;
      let who, to, at = null;
      if (args.length === 2 && isCoord(args[0]) && isCoord(args[1])) { who = '@s'; at = args; }
      else if (args.length === 3 && isCoord(args[1]) && isCoord(args[2])) { who = args[0]; at = args.slice(1); }
      else [who = '', to = ''] = args.length === 1 ? ['@s', args[0]] : args;   // (with a single one, the one who goes is you: /tp home, /tp <player>)
      const live = game.live, town = at || live.playersNamed(args[0] || '').length || MARK_WORDS.has(plain(args[0] || '')) || CITY_WORDS.has(plain(args[0] || '')) || args[0]?.toLowerCase() === 'home' ? null : townBy(args.join(' '));
      if (town) { who = '@s'; to = town.name; }
      if (!who || (!to && !at)) { say(t('cmd.tp.usage', W), 'err'); return; }
      const movers = live.playersNamed(who), home = !at && to.toLowerCase() === 'home';
      const mark = !at && !home && MARK_WORDS.has(plain(to));   // (/tp destination: where your marked route goes, the pin on the map)
      const city = !at && !home && !mark && CITY_WORDS.has(plain(to)) && !live.playersNamed(to).length;
      if (!movers.length) { say(t('cmd.nobody', { who }), 'err'); return; }
      let where = { home: true }, dest = { to: 'home', at: '' };
      if (at) {
        const [x, y] = coords(game, at[0], at[1]);
        if (!inPlanet(x, y)) { say(t('cmd.off_planet'), 'err'); return; }
        where = { x: r2(x), y: r2(y) }; dest = { to: 'at', at: shown(x, y) };
      } else if (town) {
        const [x, y] = town.spots[0]; where = { x: r2(x), y: r2(y) }; dest = { to: 'at', at: town.name };
      } else if (city) {
        where = { x: CITY.x + 8.1, y: CITY.y + 5.0 }; dest = { to: 'at', at: CITY.name };
      } else if (mark) {
        const tg = game.route?.target;
        if (!tg) { say(t('cmd.tp.no_mark'), 'err'); return; }
        where = { x: r2(tg.x), y: r2(tg.y) }; dest = { to: 'at', at: tg.name || shown(tg.x, tg.y) };
      } else if (!home) {
        if (to === '@a') { say(t('cmd.tp.one_place'), 'err'); return; }
        const at1 = live.playersNamed(to)[0], e = at1 && (at1.me ? game.player : at1.peer.entity);
        if (!at1) { say(t('cmd.nobody', { who: to }), 'err'); return; }
        if (!e || (at1.me ? game.scene !== game.world : at1.peer.sc !== 'world')) { say(at1.me ? t('cmd.tp.you_inside') : t('cmd.tp.inside', { name: at1.peer.name }), 'err'); return; }
        where = { x: r2(e.x), y: r2(e.y) }; dest = { to: 'player', at: to };
      }
      const names = [];
      for (const m of movers) {
        if (m.me) { if (Profile.server) continue; if (home ? game.teleportHome(true) : game.teleport(where.x, where.y, true)) names.push({ me: true }); }   // (far away, in the dark: see Game.coverJump)
        else { live.sendTp(m.conn, where); names.push({ name: m.peer.name }); }
      }
      if (!names.length) say(t('cmd.tp.none'), 'err');
      else say(names.length === 1 && names[0].me ? t('cmd.tp.you', dest) : t('cmd.tp.done', { ...dest, n: names.length, names: named(names) }), 'ok');
    },
  },
  account: {
    get help() { return t('cmd.account.help', W); },
    async run(game, say, [sub = '', name = '']) {
      if (!Profile.admin || !game.live.amOp) { say(t('cmd.account.need', W), 'err'); return; }
      sub = sub.toLowerCase();
      try {
        if (sub === 'create' || sub === 'reset') {
          if (!name) { say(t('cmd.account.no_user', { ...W, sub }), 'err'); return; }
          const r = await game.onAccount?.(name, sub === 'reset');
          if (r) say(t(sub === 'reset' ? 'cmd.account.renewed' : 'cmd.account.created', { name: r.name, code: r.code }), 'ok');
        } else if (sub === 'delete') {
          if (!name) { say(t('cmd.account.no_user', { ...W, sub }), 'err'); return; }
          if (!confirm(t('cmd.account.confirm', { name }))) return;
          say(t('cmd.account.deleted', { name: await Profile.remove(name) }), 'ok');
        } else if (sub === 'list') {
          say(t('cmd.account.reading'), 'sys');
          for (const a of await Profile.list()) say(`${a.name}${a.admin ? ' (admin)' : ''}: ${t(a.pending ? 'cmd.account.pending' : 'cmd.account.active')}`, 'sys');
        } else say(t('cmd.account.usage', W), 'err');
      } catch (e) { say(e.message, 'err'); }
    },
  },
  time: {
    get help() { return t('cmd.time.help', W); },
    run(game, say, [sub = '', value = '']) {
      const T = game.days;
      if (!sub) { say(t(T.shift ? 'cmd.time.moved' : 'cmd.time.now', { time: clockText(T.hour) }), 'sys'); return; }
      sub = sub.toLowerCase();
      if (sub === 'madrid') sub = 'reset';
      if (!((sub === 'set' || sub === 'add') && value) && sub !== 'reset') { say(t('cmd.time.usage', W), 'err'); return; }
      // (the hour is the world's: playing in someone else's world, it is asked of whoever runs it, who changes it if
      // you are op)
      if (needOp(game, say, 'time')) return;
      const ask = m => { game.live.order(game.live.hostConn, { t: 'settime', ...m }); say(t('cmd.time.asked', { name: runner(game) }), 'ok'); };
      if (sub === 'reset' && game.live.guest) { ask({ madrid: true }); return; }
      if (sub === 'reset') {
        T.realHour();
        if (game.live.timers) game.live.timers.time = Infinity;
        game.onSave?.();
        say(t('cmd.time.reset', { time: clockText(T.hour) }), 'ok');
        return;
      }
      let h;
      if (sub === 'add') {
        if (num(value) === null) { say(t('cmd.time.add_usage', W), 'err'); return; }
        h = (((T.hour + num(value) / 60) % 24) + 24) % 24;
      } else {
        const m = /^(\d{1,2})(?::(\d{2}))?$/.exec(value), named = NAMED_HOURS[plain(value)];
        if (!m && named === undefined) { say(t('cmd.time.write'), 'err'); return; }
        if (m && (+m[1] > 23 || +(m[2] || 0) > 59)) { say(t('cmd.time.no_such'), 'err'); return; }
        h = named ?? +m[1] + +(m[2] || 0) / 60;
      }
      if (game.live.guest) { ask({ h }); return; }
      T.setHour(h);
      if (game.live.timers) game.live.timers.time = Infinity;   // (playing together, so the others see it at once)
      game.onSave?.();
      say(t('cmd.time.done', { time: clockText(h) }), 'ok');
    },
  },
  // The whole planet on your own maps, explored or not (ui/mapall.js). Only you see it, and nothing is explored by it
  map: {
    get help() { return t('cmd.map.help'); },
    run(game, say, [what = '']) {
      if (needOp(game, say, 'map')) return;
      const on = { show: true, mostrar: true, hide: false, ocultar: false }[plain(what)];
      if (Profile.server) { say(t('cmd.map.server'), 'err'); return; }
      if (!what) { say(`${t(game.mapAll ? 'cmd.map.is_on' : 'cmd.map.is_off')} ${t('cmd.map.usage')}`, 'sys'); return; }
      if (on === undefined) { say(t('cmd.map.usage'), 'err'); return; }
      game.mapAll = on;
      game.onSave?.();
      say(t(on ? 'cmd.map.shown' : 'cmd.map.hidden'), 'ok');
    },
  },
  // Plan E §2.5: hair and beard grow with real days and the surface with work, so an op can set them to test by playing
  body: {
    get help() { return t('cmd.body.help'); },
    run(game, say, [what = '', n = '']) {
      if (needOp(game, say, 'body')) return;
      const w = { hair: 'hair', pelo: 'hair', beard: 'beard', barba: 'beard', dirt: 'dirt', mugre: 'dirt', tear: 'tear', desgaste: 'tear', ropa: 'tear', wet: 'wet', mojado: 'wet', clean: 'clean', limpio: 'clean' }[plain(what)];
      const needN = w === 'hair' || w === 'beard' || w === 'dirt' || w === 'tear';
      const line = w && game.body && game.player && (!needN || num(n) !== null) ? game.body.testSet(w, num(n)) : null;
      if (line === null) { say(t('cmd.body.usage'), 'err'); return; }
      say(line, line === t('cmd.body.survival') ? 'err' : 'ok');
    },
  },
  sit: { get help() { return t('cmd.sit.help'); }, run(game) { game.rest.floor('floorSit'); } },
  lie: { get help() { return t('cmd.lie.help'); }, run(game) { game.rest.floor('floorLie'); } },
  stand: { get help() { return t('cmd.stand.help'); }, run(game) { game.rest.stand(); } },
  help: {
    get help() { return t('cmd.help.help'); },
    run(game, say) { for (const [name, c] of Object.entries(COMMANDS)) say(`/${name}: ${c.help}`, 'sys'); },
  },
};
const ALIASES = { tell: 'msg', w: 'msg', experience: 'xp', advancement: 'achievement', teleport: 'tp' };

// Running a typed command (with the slash)
export function runCommand(game, text, say) {
  const [name = '', ...args] = text.trim().slice(1).split(/\s+/), c = COMMANDS[ALIASES[name.toLowerCase()] || name.toLowerCase()];
  if (c) return c.run(game, say, args);
  say(t('cmd.unknown', { name }), 'err');
}
