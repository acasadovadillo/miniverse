// The people of the places of now (docs/planes/realismo/PLAN-R7-mundo.md §3.6.3; R7-3): one to three residents in a hamlet, the keeper
// of a lighthouse where somebody lives, the shepherd of the fold. Always the same ones for the same place (their names and looks
// come from its id), each with a day of its own by the hour: at work by day, in the square at evening, home at night. Nothing of them is
// saved or sent: every game works out the same. They greet and tell of the land; they have no friendship. Y greets or
// provokes them as it does a neighbour (social.js folkReply, by their temper here: folkTemper), and their hamlet remembers
// being provoked (reputation.js hamlets: cold for a few days, and the third time in a day nobody there chats with you).
import { ihash } from './util.js';
import { Person } from './entities.js';
import { dxOf } from './world/planet.js';
import { dirOf8 } from './lookout.js';
import { hud } from './ui/hud.js';
import { t, tList } from './i18n.js';
import { makeGuard, driveGuard, ON_DUTY } from './hamletguard.js';
import { ROOMS_ON } from './world/rooms.js';
import { LIVELY, lifeStop, lifeStops, lifeLine, marketDay, weekdayOf } from './hamletlife.js';

const NAMES = { chico: ['Aurelio', 'Benito', 'Celso', 'Donato', 'Eladio', 'Fermín', 'Gaspar', 'Hilario', 'Isidro', 'Julián', 'Laureano', 'Matías', 'Nicasio', 'Pascual', 'Quintín', 'Ramiro', 'Saturnino', 'Teófilo', 'Valentín', 'Zacarías'], chica: ['Águeda', 'Benita', 'Casilda', 'Dorotea', 'Eulalia', 'Felisa', 'Gregoria', 'Herminia', 'Jacinta', 'Leonor', 'Martina', 'Nicolasa', 'Obdulia', 'Petra', 'Remedios', 'Sabina', 'Teodora', 'Úrsula', 'Vicenta', 'Zoila'] };
const SKIN = ['#f6c9a0', '#c98a5a', '#8a5234', '#e8b07a', '#f0c8a8'], HAIR = ['#2a1e1e', '#5a3a24', '#a8442a', '#c9a060', '#8a8480'], CLOTH = { fishing: ['#3f5f7a', '#6a7d86', '#8a8f86'], shepherds: ['#8a7458', '#6f5c48', '#9a8a70'], woodcutters: ['#8a4438', '#5c6b48', '#7a5a3c'], miners: ['#5a5a58', '#6f5f4c', '#4d5560'], farmers: ['#8a7a4c', '#a0664a', '#6c7a58'], keeper: ['#2e4460'] };
const WALK = 1.15, NEAR = 70;    // m/s; how far their walking is looked at
const LINES = 3;                 // lines of each trade; and any
const NIGHT = [21.5, 6.5];
const BED_FROM = 20, BED_TO = 9;  // at home from that hour till this one, in bed; at any other, at their table
const IN_SEE = 14, LOOK_IN = 1;   // m: how near the player has to be for them to be drawn indoors; s between looks at whether their bed is there
const LIE = 1.05, LIE_H = 0.6, SIT_H = 0.14, TUCK_IN = 0.12;   // (as the neighbours lie and sit: neighbors.js drawAt, routines.js)
// Their answers to a greeting or a provocation (social.js folkReply): only add at the end, they travel by index (the 'greet'
// message's fk, social.js heard)
export const FOLK_REPLIES = ['folk.reply.greet', 'folk.reply.greet.gruff', 'folk.reply.greet.cold', 'folk.reply.greet.rain', 'folk.reply.insult', 'folk.reply.insult.gruff', 'folk.reply.insult.cold'];
const GRUFF = new Set(['shepherds', 'woodcutters', 'miners']);   // (the trades that hit back in a fist fight too, brawl.js TOUGH)
// Their temper (social.js TEMPERS): the same brawl.js gives them, so who answers a provocation gruffly is who fights back
export const folkTemper = who => who.temper || (GRUFF.has(who.trade) ? 'gruff' : 'kind');

export function lookOf(id, i, trade, named) {   // (a tenant too: rentout.js)
  const r = k => ihash(id, 60 + i * 20 + k, 7177), sex = named || r(1) < 0.5 ? 'chico' : 'chica', of = (l, k) => l[Math.floor(r(k) * l.length)];
  return { name: of(NAMES[sex], 2), look: { sex, skin: of(SKIN, 3), hair: of(HAIR, 4), eyes: '#3a2a1e', cloth: of(CLOTH[trade] || CLOTH.farmers, 5), pants: r(6) < 0.5 ? '#3a3a3a' : '#4a3f33', hairStyle: sex === 'chico' ? 'corto' : of(['largo', 'mono'], 7), outfit: 'larga' } };
}
// Their way in to their bed and their chair, by the door (world/rooms.js; R: the ways of their house), and out again the other way
// round; second: the guard, who has the second bed of the house. Their spots go with their stops: 'bed' and 'seat'
function moveIn(who, R, second = false) {
  const bed = R && (second ? R.bed2 : R.bed);
  if (!ROOMS_ON || !bed) return who;
  const to = (f, kind) => {
    if (!f) return null;
    const yaw = f.r * Math.PI / 2, way = [who.stops.home, R.door, R.hall, ...f.way];
    return { kind, x: f.x, y: f.y, tile: [Math.floor(f.x), Math.floor(f.y)], way, out: [...way].reverse(), pose: kind === 'bed' ? { kind: 'lie', yaw, h: LIE_H } : { kind: 'sit', yaw, h: SIT_H } };
  };
  who.room = { bed: to(bed, 'bed'), seat: second ? null : to(R.chair, 'seat') };   // (his landlord's chair is taken)
  who.room.seat ||= who.room.bed;
  who.stops.bed = who.room.bed.way[who.room.bed.way.length - 1]; who.stops.seat = who.room.seat.way[who.room.seat.way.length - 1]; who.stops.out = who.stops.home;
  who.lookT = 0; who.asleep = false; who.rested = false;
  return who;
}
// Up from the bed or the chair
function getUp(who) { if (!who.rested) return; who.rested = false; who.pose = null; who.asleep = false; delete who.yaw; }
// At home, there already: drawn only with the player by; lying or sitting if their bed or their chair is still there and nobody is
// in it, if not standing by it
function indoors(g, who, dt) {
  const p = g.player, S = who.room[who.at], at = who.stops[who.at];
  who.vx = who.vy = 0;
  who.here = g.scene === g.world && Math.hypot(dxOf(who.x, p.x), who.y - p.y) < IN_SEE;
  if (!who.here) { who.lookT = 0; return; }
  if ((who.lookT -= dt) > 0) return;
  who.lookT = LOOK_IN;
  const o = furnitureAt(g.world, S), lie = S.kind === 'bed';
  // (a chair is drawn pushed under the table: one sits by its tile's middle, as the neighbours do)
  const x = o ? (lie ? o.x + Math.sin(S.pose.yaw) * LIE : S.x + Math.sin(S.pose.yaw) * TUCK_IN) : 0, y = o ? (lie ? o.y + Math.cos(S.pose.yaw) * LIE : S.y + Math.cos(S.pose.yaw) * TUCK_IN) : 0;
  if (o && (who.rested || !someoneAt(g, o.x + Math.sin(S.pose.yaw) * 0.4, o.y + Math.cos(S.pose.yaw) * 0.4, 0.7))) { if (!who.rested) who.pose = { ...S.pose }; who.rested = true; who.x = x; who.y = y; who.yaw = S.pose.yaw; who.asleep = lie; return; }
  getUp(who);
  who.x = at[0]; who.y = at[1]; who.faceTo(Math.sin(S.pose.yaw), Math.cos(S.pose.yaw));
}
function furnitureAt(w, S) {
  const raw = w.at('placed', S.tile[0], S.tile[1]);
  if (!raw || !raw.startsWith(S.kind === 'bed' ? 'cama' : 'silla')) return null;
  for (const o of w.placedNear(S.x, S.y, 1.6)) if (o.tile && !o.upper && o.layer === 'placed' && o.tile[0] === S.tile[0] && o.tile[1] === S.tile[1]) return o;
  return null;
}
function someoneAt(g, x, y, r) {
  const p = g.player;
  if (Math.hypot(dxOf(p.x, x), p.y - y) < r) return true;
  if (g.live?.joined) for (const q of g.live.peers.values()) if (q.entity && q.sc === 'world' && Math.hypot(dxOf(q.entity.x, x), q.entity.y - y) < r) return true;
  return false;
}
// Those of a place (made the first time), or null. here: is it outdoors now?
export function residentsOf(places, poi) {
  const F = (places.folk ||= new Map());
  let list = F.get(poi.key);
  if (list !== undefined) return list;
  const L = places.planOf(poi);
  list = null;
  const make = (i, trade, stops, name) => { const q = lookOf(poi.id, i, trade, name), who = new Person({ x: stops.work[0], y: stops.work[1], look: q.look }); return Object.assign(who, { name: name || q.name, trade, stops, here: false, resident: true, place: poi.key, fid: `hf:${poi.key}:${i}`, at: null, path: [], hold: 0 }); };   // (fid: their key in a fist fight and among the dead, brawl.js, deaths.js)
  if (poi.kind === 'aldea' && poi.form && L) {
    const homes = L.homes.filter(h => !h.empty), n = Math.min(3, homes.length, L.work.length, 1 + Math.floor(ihash(poi.id, 51, 7177) * 3));
    list = [];
    for (let i = 0; i < n; i++) {
      const sq = [[-2.4, 1.6], [3.2, 1.2], [0.4, 3.2]][i], q = L.q || 0, [a, b] = q === 1 ? [sq[1], -sq[0]] : q === 2 ? [-sq[0], -sq[1]] : q === 3 ? [-sq[1], sq[0]] : sq;
      const who = make(i, L.specialty, { work: L.work[i], home: homes[i].door, square: [Math.floor(poi.x) + a, Math.floor(poi.y) + b, 0], mid: [Math.floor(poi.x) + 0.5, Math.floor(poi.y)] });
      // (their day with more in it: a meal at the doorstep, the market at the stall; hamletlife.js)
      if (LIVELY) { Object.assign(who.stops, lifeStops(i, homes[i], L.trader, who.stops.mid)); who.mday = marketDay(poi); }
      list.push(moveIn(who, homes[i].ways));
    }
    // (and its guard, the last of them: hamletguard.js; ?aldeasvivas=0: none, as before)
    const guard = LIVELY ? makeGuard(poi, L, lookOf(poi.id, 7, 'guard')) : null;
    if (guard) list.push(moveIn(guard, homes[0]?.ways, true));
  } else if (poi.kind === 'faro' && poi.form && poi.lived) {
    const door = [poi.x + 2.2, poi.y + 3.5, 0], home = L?.homes?.[0]?.door || [poi.x, poi.y + 1.9];
    list = [make(0, 'keeper', { work: door, home, square: [poi.x - 1.6, poi.y + 3.2, 2.6], mid: null }, poi.hito ? 'Tomás' : null)];
    moveIn(list[0], L?.homes?.[0]?.ways);
  } else if (poi.hito === 'majada' && L) list = [moveIn(make(0, 'shepherds', { work: L.work[0], home: [poi.x - 5.5, poi.y + 1.2], square: [poi.x - 3.4, poi.y + 2.4, 0.4], mid: null }), L.hut)];
  F.set(poi.key, list);
  return list;
}
// Are two points (a person or a stop) more than 9 m apart?
const far9 = (a, b) => Math.hypot((a.x ?? a[0]) - b[0], (a.y ?? a[1]) - b[1]) > 9;
// Where one is at this hour: 'work', 'square' or 'home' (indoors)
export function stopAt(h, i = 0) { h -= i * 0.4; return h >= NIGHT[0] || h < NIGHT[1] ? 'home' : h < 13 ? 'work' : h < 14.5 ? 'home' : h < 19 ? 'work' : 'square'; }
export function updateResidents(places, dt) {
  const g = places.game, p = g.player, h = g.days?.localHour ?? 12;
  const B = g.brawl, D = g.deaths?.any() ? g.deaths : null, wd = LIVELY ? weekdayOf(g.days?.realDay ?? 0) : -1;
  for (const list of places.folk?.values() || []) for (const [i, who] of (list || []).entries()) {
    if (B?.drive(who, dt)) { if (who.rested) { who.rested = who.asleep = false; delete who.yaw; } if (who.at === 'bed' || who.at === 'seat') who.at = 'home'; continue; }   // (in a fist fight, or lying dead of one: brawl.js moves them)
    // (dead of somebody's fists, deaths.js: nowhere until the next day; back, where their hour has them)
    if (D?.gone(who.fid)) { getUp(who); who.here = false; who.dead = true; who.hidden = false; who.down = null; who.vx = who.vy = 0; continue; }
    if (who.dead || who.hidden) { getUp(who); who.dead = who.hidden = false; who.at = null; }
    const far = Math.hypot(dxOf(who.x, p.x), who.y - p.y) > NEAR;
    // (the guard, on duty: hamletguard.js; up in the morning, first out of the house by its door)
    const leaving = who.guard && !far && who.room && h >= ON_DUTY[0] && h < ON_DUTY[1] && (who.at === 'bed' || who.at === 'seat' || (who.at === 'out' && who.path.length > 0));
    if (who.guard && !leaving) { if (h >= ON_DUTY[0] && h < ON_DUTY[1]) getUp(who); if (driveGuard(places, who, h, far, dt)) continue; }
    const stop = leaving ? 'out' : who.mday !== undefined ? lifeStop(h, i, who.mday === wd) : stopAt(h, i), want = stop === 'home' && who.room ? (h >= BED_FROM || h < BED_TO ? 'bed' : 'seat') : stop, to = who.stops[want], inside = want === 'bed' || want === 'seat';
    if (who.at === null || (far && who.at !== want)) { getUp(who); who.lookT = 0; who.x = to[0]; who.y = to[1]; who.at = want; who.path.length = 0; who.here = want !== 'home'; who.vx = who.vy = 0; if (to[2] !== undefined) who.faceTo(Math.sin(to[2]), Math.cos(to[2])); continue; }
    if (who.at !== want) {
      // (from their bed or their table, out by the door; to them, in by it)
      const from = who.at === 'bed' || who.at === 'seat' ? who.room[who.at] : null, a = from ? who.stops.home : who, b = inside ? who.stops.home : to;
      getUp(who);
      who.at = want; who.here = true; who.lookT = 0;
      who.path = [...(from ? from.out : []), ...(who.stops.mid && far9(a, b) ? [who.stops.mid] : []), ...(inside ? who.room[want].way : [to])];
    }
    if (who.hold > 0) {   // (stopped a moment to answer you: social.js reply; then back to how they stood: at a stop, its way, if not as before)
      who.hold -= dt; who.vx = who.vy = 0;
      if (who.hold <= 0 && !who.path.length) { if (to[2] !== undefined) who.faceTo(Math.sin(to[2]), Math.cos(to[2])); else if (who.faceOld) who.faceTo(...who.faceOld); }
      if (who.hold <= 0) who.faceOld = null;
      continue;
    }
    if (!who.path.length) { if (inside) indoors(g, who, dt); else who.vx = who.vy = 0; continue; }
    const q = who.path[0], dx = q[0] - who.x, dy = q[1] - who.y, d = Math.hypot(dx, dy), step = WALK * dt;
    if (who.talking || Math.hypot(p.x - who.x - dx / (d || 1) * 0.6, p.y - who.y - dy / (d || 1) * 0.6) < 0.5) { who.vx = who.vy = 0; continue; }   // (one does not walk through you)
    if (d <= Math.max(0.05, step)) {
      who.x = q[0]; who.y = q[1]; who.path.shift();
      if (!who.path.length) { who.vx = who.vy = 0; if (want === 'home') who.here = false; else if (inside) who.lookT = 0; else if (q[2] !== undefined) who.faceTo(Math.sin(q[2]), Math.cos(q[2])); }
      continue;
    }
    who.vx = dx / d * WALK; who.vy = dy / d * WALK; who.x += who.vx * dt; who.y += who.vy * dt; who.faceTo(dx, dy);
    who.step += step * 3.2;
  }
}
// A few words with one of them: of their trade, of anything or of a place they know (the nearest you have not been to)
export async function talkTo(places, poi, who) {
  const g = places.game, p = g.player, n = (who.said = (who.said ?? Math.floor(ihash(poi.id, Math.floor(p.x * 3), 9) * 3)) + 1), old = who.dir;
  who.talking = true;
  who.faceTo(p.x - who.x, p.y - who.y);
  // (provoked three times today in their hamlet: not a word, reputation.js hamletSnubs)
  const no = g.rep?.hamletSnubs?.(who.place) ? tList('folk.snub') : null;
  let line = no?.length ? no[n % no.length] : null;
  if (line) g.social?.emote(who, 'dismiss');
  // (wanted, as this hamlet hears of it: wary of you, law.js wary)
  const wary = !line && g.law?.wary?.(poi.key) ? tList('law.folk.wary') : null;
  if (wary?.length) line = wary[n % wary.length];
  else if (!line && LIVELY && (line = lifeLine(places, poi, who, n))) { /* (life here and elsewhere: hamletlife.js) */ }
  else if (!line && n % 3 === 0) {
    const q = places.nearest(poi.x, poi.y, ['torre', 'faro', 'templo', 'cueva', 'campamento', 'manantial', 'arbol', 'mina', 'barco'], 1200, new Set([...places.found, poi.key]));
    if (q) line = t('folk.rumour', { place: places.title(q), dir: t(`place.dir.${dirOf8(dxOf(q.x, poi.x), q.y - poi.y)}`) });
  }
  line ||= n % 2 ? t(`folk.${who.trade}.${1 + (n >> 1) % LINES}`) : t(`folk.any.${1 + (n >> 1) % LINES}`);
  g.busy = true;
  await hud.say(who.name, [line], { e: who });   // (their voice too)
  if (!no?.length && !wary?.length) { try { await g.hamletHouses?.folkTalk(poi, who); } catch (e) { console.warn(e); } }   // (the house for sale here: hamlethouses.js)
  if (!no?.length && !wary?.length) { try { await g.tale?.folkTalk?.(poi, who); } catch (e) { console.warn(e); } }   // (Tomás's mended oar, for this hamlet: mainstory.js)
  g.busy = false;
  who.talking = false;
  if (old && !who.path.length) who.faceTo(...old);
}
