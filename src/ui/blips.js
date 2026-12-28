// What is on the maps (docs/planes/realismo/PLAN-R8-hud-mapa.md §3.7): the one registry both maps read (and, later, the
// compass strip, the quick places and the legend's filters). A part of the game that wants something on the maps registers a
// source in its own file; nobody edits map.js for a marker.
//
//   blips.source(id, fn)     fn(out, ctx): out.add(kind, x, y) gives a fresh blip to fill in (from a pool: nothing is made per
//                            turn), or out.push(blip) adds one of yours. At most four times a second, and when a map opens.
//                            ctx = { game, me (your player), time, partner(id) (your couple?), ours(owner) (yours or theirs) }
//   blips.static(id, list)   for what hardly changes: the list, put in as it is until it is replaced. null removes either
//   blips.refresh(game, now, force)   asks the sources; blips.list: the blips, higher pri first. blips.v: goes up when
//                            something in it changed (where things are, which, their names)
//   blips.hide               what the big map's filters hide, on both maps (setHide): layers (layerOf: a kind, 'place:cave'…) and whole
//                            groups ('g:animals'). The route and where a first step sends you are always shown
//
// blip = { kind, x, y (tiles, x inside the planet or not), z? (metres over the ground there), r? (an area: metres), glyph, color, name?, sub?, track?, pri,
//   filter, legend, who? (the owner's id), mini (on the minimap too), to? (where a route to it goes: { x, y, kind, id }),
//   dim? (drawn faded: a closed shop), pin? ('route' | 'shared': drawn as a pin), conn?, quick? (among the places near too), small?, mark?
//   (one of your own: src/mapmarks.js) }
// KINDS gives what each kind has unless the source says otherwise: its glyph, colour, legend group (filter), legend row (a
// text key), pri (what wins when two overlap: the maps drop the lower one closer than a blip) and mini. track holds it on
// the minimap's edge while it is farther.
//
// The couple rule lives here once (players with a child together): your partner's horses, pets and boats are blips of yours
// too; of any other player you see only where they are. Nothing here tells of what is not known: places only once
// discovered (places.found), nobody's boat only where you have been, nothing that lies on the sea bed.
import { Profile } from '../accounts.js';
import { t, getLang } from '../i18n.js';
import { SHOPS } from '../economy.js';
import { ROUTINES, shopState, hhmm } from '../routines.js';
import { HOUSE, HOUSES, TAVERN, CHAPEL, LAW_OFFICE, CLINIC, PHARMACY, NOTARY, DOOR, WALK_NODES, NILO, doorOf, hasBuilding, houseStands, siteOf, houseWho } from '../world/village.js';
import { PEOPLE } from '../neighbors.js';
import { CHUNK } from '../world/gen.js';
import { wrapIndex, distOf } from '../world/planet.js';
import { ACCENTS, accent } from './skin.js';
import { Settings } from '../settings.js';
import { reportFault } from '../faults.js';
import { signHours } from '../coachstop.js';
import { apagada } from '../opciones.js';

const PLACE_GLYPH = { cueva: 'cave', campamento: 'camp', torre: 'tower', barco: 'wreck', templo: 'temple', aldea: 'village', faro: 'lighthouse', mina: 'mine', manantial: 'spring', arbol: 'tree', risco: 'rock', salegar: 'rock', hito: 'star' };
const PLACE_COL = { cueva: '#cfcbd6', campamento: '#ffa860', torre: '#e6dfce', barco: '#d2a273', templo: '#f0cf86', aldea: '#9db8ee', faro: '#ff8a80', mina: '#cfcbd6', manantial: '#8fc8e8', arbol: '#9ccf8a', risco: '#cfc8bc', salegar: '#e8e6e0', hito: '#f0cf86' };
export const KINDS = {
  home: { glyph: 'home', color: '#ff9a72', filter: 'places', legend: 'gui.map.home', pri: 90, mini: true },
  tavern: { glyph: 'tavern', color: '#ffc46a', filter: 'village', legend: 'gui.map.tavern', pri: 62, mini: true },
  shop: { glyph: 'shop', color: '#9fd8a4', filter: 'village', legend: 'map.legend.shops', pri: 50, mini: true },
  house: { glyph: 'house', color: '#dcc59c', filter: 'village', legend: 'map.legend.houses', pri: 55, mini: false },
  lot: { glyph: 'flag', color: '#e8c27a', filter: 'places', legend: 'map.legend.lots', pri: 47, mini: true },   // (a plot for sale, or yours: lots.js)
  garage: { glyph: 'garage', color: '#ffb48a', filter: 'places', legend: 'map.legend.garages', pri: 46, mini: true },   // (yours or your couple's: garage.js)
  dealer: { glyph: 'garage', color: '#7fd0ff', filter: 'village', legend: 'city.place.dealer', pri: 48, mini: true },   // (where new cars are sold, in Castelló: cardealer.js)
  place: { glyph: 'place', color: '#ffffff', filter: 'places', legend: null, pri: 60, mini: true },
  rumour: { glyph: 'question', color: '#ffcf87', filter: 'places', legend: 'map.legend.rumours', pri: 57, mini: true },
  neighbor: { glyph: 'person', color: '#bfe3ff', filter: 'people', legend: 'gui.map.neighbors', pri: 20, mini: false },
  player: { glyph: 'player', color: '#8fb2ff', filter: 'people', legend: 'gui.players.title', pri: 75, mini: true },
  constable: { glyph: 'dot', color: '#ff4f42', filter: 'people', legend: 'map.legend.constable', pri: 92, mini: true, track: true },
  police: { glyph: 'dot', color: '#4d8dff', filter: 'people', legend: 'map.legend.police', pri: 91, mini: true, track: true },   // (those after you in a town: police.js)
  partner: { glyph: 'partner', color: '#ff8fbd', filter: 'people', legend: 'map.legend.partner', pri: 85, mini: true },
  horse: { glyph: 'horse', color: '#e0b27c', filter: 'animals', legend: 'map.legend.horse', pri: 70, mini: true },
  dog: { glyph: 'dog', color: '#e6cfa4', filter: 'animals', legend: 'map.legend.pets', pri: 40, mini: true },
  cat: { glyph: 'cat', color: '#e6cfa4', filter: 'animals', legend: 'map.legend.pets', pri: 39, mini: true },
  boat: { glyph: 'boat', color: '#7fd6d0', filter: 'boats', legend: 'map.legend.group.boats', pri: 45, mini: true },
  trap: { glyph: 'trap', color: '#e2b87a', filter: 'boats', legend: 'map.legend.traps', pri: 42, mini: true },
  goal: { glyph: 'goal', color: '#ffd77a', filter: 'jobs', legend: null, pri: 95, mini: true, track: true },
  bounty: { glyph: 'person', color: '#ff9466', filter: 'jobs', legend: 'map.legend.bounty', pri: 66, mini: true, track: true },   // (the outlaw of your bounty: where he was last seen, an area; bounty.js)
  route: { glyph: 'pin', color: ACCENTS[0], filter: 'markers', legend: 'map.legend.route', pri: 100, mini: true, track: true, pin: 'route' },
  mark: { glyph: 'star', color: ACCENTS[0], filter: 'markers', legend: 'map.legend.marks', pri: 88, mini: true },
  pin: { glyph: 'pin', color: '#5a8cff', filter: 'markers', legend: 'map.legend.pins', pri: 80, mini: true, pin: 'shared' },
};
const OTHER = { glyph: 'place', color: '#ffffff', filter: 'markers', legend: null, pri: 50, mini: true };
const EVERY = 0.25, BOATS_S = 2;
// What a filter of the big map hides together: a kind, or a kind of place
export const FIXED = new Set(['route', 'goal']);
// (the dog and the cat are one row of the legend, "Pets", and one filter; a saved filter of either is that one: oldLayer)
const LAYER = { dog: 'pets', cat: 'pets' };
export const layerOf = b => (b.kind === 'place' ? `place:${b.glyph}` : b.kind === 'premise' ? `premise:${b.group}` : LAYER[b.kind] || b.kind);
export const oldLayer = k => LAYER[k] || k;
// How big they are drawn (Settings › Interface › Icon size), on both maps
const SIZES = { s: 0.82, l: 1.24 };
// Two buildings' marks that would overlap are drawn a little apart (never a thing that moves, nor a mark or a pin). keepApart
// moves the point P ({ x, y, size, still }) off those of L already put, at most SPREAD of its size: the same way round however
// the map is turned
const STILL = new Set(['home', 'tavern', 'shop', 'house', 'garage', 'dealer', 'place', 'rumour']), SPREAD = 0.45;
export const stays = b => STILL.has(b.kind);
export function keepApart(P, L, n = L.length) {
  const x0 = P.x, y0 = P.y, most = P.size * SPREAD;
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const o = L[i];
    if (!o.still) continue;
    const dx = P.x - o.x, dy = P.y - o.y, d = Math.hypot(dx, dy), need = (P.size + o.size) / 2 + 1;
    if (d >= need || d < 0.01) continue;
    P.x += dx / d * (need - d); P.y += dy / d * (need - d);
    const mx = P.x - x0, my = P.y - y0, m = Math.hypot(mx, my);
    if (m > most) { P.x = x0 + mx / m * most; P.y = y0 + my / m * most; }
  }
  return P;
}
export const blipScale = () => SIZES[Settings.v.blipSize] || 1;
// The texts, made once per language (they are asked for four times a second)
let texts = new Map(), textsLang = '';
function say(key, what = '', params) {
  if (textsLang !== getLang()) { textsLang = getLang(); texts = new Map(); }
  const k = what ? `${key}|${what}` : key;
  let v = texts.get(k);
  if (v === undefined) texts.set(k, v = t(key, params));
  return v;
}

// (a text's number, remembered: they are the same ones every time)
const hashes = new Map();
function hashOf(s) {
  let h = hashes.get(s);
  if (h === undefined) { h = 17; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; if (hashes.size > 2000) hashes.clear(); hashes.set(s, h); }
  return h;
}

// The list the sources fill: its blips are kept and used again
class Out extends Array {
  pool = []; n = 0;
  start() { this.length = 0; this.n = 0; }
  add(kind, x, y) {
    const b = this.pool[this.n] || (this.pool[this.n] = {}), K = KINDS[kind] || OTHER;
    this.n++;
    b.kind = kind; b.x = x; b.y = y; b.z = undefined; b.r = 0; b.glyph = K.glyph; b.color = K.color; b.name = ''; b.sub = ''; b.track = !!K.track; b.pri = K.pri;
    b.filter = K.filter; b.legend = K.legend; b.who = ''; b.mini = K.mini; b.to = null; b.dim = false; b.pin = K.pin || ''; b.conn = undefined;
    b.quick = b.small = b.town = b.unfound = false; b.mark = 0;
    this.push(b);
    return b;
  }
}

export class Blips {
  constructor() {
    this.sources = new Map();
    this.statics = new Map();
    this.out = new Out();
    this.list = [];
    this.hide = new Set();
    this.v = 0; this.key = 0; this.at = -Infinity; this.game = null;
    this.ctx = { game: null, me: null, time: 0, partner: id => this.partner(id), ours: id => this.ours(id) };
    this.stats = { n: 0, ms: 0, max: 0 };
  }
  source(id, fn) { if (fn) this.sources.set(id, fn); else this.sources.delete(id); this.at = -Infinity; }
  static(id, list) { if (list) this.statics.set(id, list); else this.statics.delete(id); this.at = -Infinity; }
  // Your couple, by their id (a child together: social.js); yours or theirs, by the owner's id
  partner(id) { const S = this.game?.social; return !!id && id !== Profile.id && !!(S?.areCouple?.(id, Profile.id) || S?.isPartnerId?.(id)); }
  ours(id) { return !!id && (id === (Profile.id || 'yo') || this.partner(id)); }
  refresh(game, now, force = false) {
    if (!force && game === this.game && Math.abs(now - this.at) < EVERY) return this.list;
    const t0 = performance.now(), O = this.out, C = this.ctx;
    this.game = game; this.at = now;
    O.start();
    C.game = game; C.me = game.player; C.time = game.time;
    for (const [id, fn] of this.sources) { try { fn(O, C); } catch (e) { reportFault(e, `blips.${id}`); } }
    for (const l of this.statics.values()) for (const b of l) O.push(b);
    const L = this.list;
    L.length = 0;
    for (const b of O) if (Number.isFinite(b.x) && Number.isFinite(b.y)) L.push(b);
    L.sort((a, b) => b.pri - a.pri);
    let h = 17;
    const mix = v => { h = (Math.imul(h, 31) + (v | 0)) | 0; }, text = s => mix(hashOf(s));
    for (const b of L) { mix(b.x * 2); mix(b.y * 2); mix(b.dim ? 3 : b.track ? 2 : 1); text(b.kind); text(b.name || ''); text(b.glyph); text(b.color); }
    text(getLang());
    if (h !== this.key) { this.key = h; this.v++; }
    const ms = performance.now() - t0;
    this.stats.n++; this.stats.ms += ms; this.stats.max = Math.max(this.stats.max, ms);
    return L;
  }
  shown(b) { const H = this.hide; return !H.size || FIXED.has(b.kind) || !(H.has(layerOf(b)) || H.has('g:' + b.filter)); }
  setHide(list) { this.hide = new Set([...list].map(oldLayer)); this.v++; this.at = -Infinity; }
}
export const blips = new Blips();

// ---------- what there is at launch ----------
blips.source('home', out => {
  // (lodged at the inn with no house yet: home is your room there, inn.js)
  const H = blips.game?.house, inn = !!H?.lodger && !H.built;
  const b = inn ? out.add('home', TAVERN.x0 + 5.5, (TAVERN.y0 + TAVERN.y1) / 2) : out.add('home', (HOUSE.x0 + HOUSE.x1) / 2, (HOUSE.y0 + HOUSE.y1) / 2);
  b.name = say(inn ? 'place.inn' : 'gui.map.home'); b.to = inn ? TAVERN_TO : HOME_TO;
});
// (where the chapel and the law office stand in this world: the same object while they do not move)
const toOf = (k, x, y, id) => { const o = toOf[k]; return o && o.x === x && o.y === y ? o : (toOf[k] = { x, y, kind: 'place', id }); };
const HOME_TO = { ...DOOR, kind: 'place', id: 'home' }, TAVERN_TO = { x: TAVERN.x0 + 5.5, y: TAVERN.y1 + 1, kind: 'place', id: 'tavern' };
let COACH_H = '';
blips.source('village', (out, { game }) => {
  const T = out.add('tavern', (TAVERN.x0 + TAVERN.x1) / 2, (TAVERN.y0 + TAVERN.y1) / 2);
  T.name = say('gui.map.tavern'); T.to = TAVERN_TO;
  for (const k in HOUSES) {
    const q = HOUSES[k];
    if (!houseStands(q)) continue;
    const b = out.add('house', (q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2), D = doorOf(q);
    b.name = say('gui.map.house_of', q.name, { name: houseWho(q, t) }); b.to = toOf('house:' + k, D.x, D.y, 'house:' + k);
  }
  if (hasBuilding('chapel')) {
    const b = out.add('place', (CHAPEL.x0 + CHAPEL.x1) / 2, (CHAPEL.y0 + CHAPEL.y1) / 2);
    b.glyph = 'temple'; b.color = '#e8e2d2'; b.name = say('place.chapel'); b.to = toOf('chapel', CHAPEL.x0 + 3.5, CHAPEL.y1 + 0.8, 'chapel');
  }
  if (hasBuilding('law_office')) {
    const b = out.add('place', (LAW_OFFICE.x0 + LAW_OFFICE.x1) / 2, (LAW_OFFICE.y0 + LAW_OFFICE.y1) / 2);
    b.glyph = 'law'; b.color = '#c9d4e8'; b.name = say('place.law_office'); b.to = toOf('law_office', LAW_OFFICE.x0 + 4.5, LAW_OFFICE.y1 + 0.9, 'law_office');
  }
  if (hasBuilding('clinic')) {
    const b = out.add('place', (CLINIC.x0 + CLINIC.x1) / 2, (CLINIC.y0 + CLINIC.y1) / 2);
    b.glyph = 'clinic'; b.color = '#f0d8d4'; b.name = say('place.clinic'); b.to = toOf('clinic', CLINIC.x0 + 4.5, CLINIC.y1 + 0.9, 'clinic');
  }
  // (the pharmacy and the notary's office, faded while they are closed: pharmacy.js, notary.js)
  if (hasBuilding('pharmacy')) {
    const b = out.add('place', PHARMACY.x0 + 3.5, PHARMACY.y0 + 3.5);
    b.glyph = 'pharmacy'; b.color = '#a8e0b4'; b.name = say('place.pharmacy'); b.dim = !game.officeOpen?.('pharmacy'); b.to = toOf('pharmacy', PHARMACY.x0 + 3.5, PHARMACY.y1 + 0.9, 'pharmacy');
  }
  if (hasBuilding('notary')) {
    const b = out.add('place', NOTARY.x0 + 3.5, NOTARY.y0 + 3.5);
    b.glyph = 'notary'; b.color = '#e6d6a8'; b.name = say('place.notary'); b.dim = !game.officeOpen?.('notary'); b.to = toOf('notary', NOTARY.x0 + 3.5, NOTARY.y1 + 0.9, 'notary');
  }
  // (the windmill, reached from the north, and the coach stop's shelter, from the street, with its hours)
  const M = siteOf('mill')?.rect, C = siteOf('coach_stop')?.rect;
  if (M) { const b = out.add('place', M.x0 + 1.5, M.y0 + 1.5); b.glyph = 'mill'; b.color = '#e8dcc0'; b.name = say('place.mill'); b.to = toOf('mill', M.x0 + 1.5, M.y0 - 0.6, 'mill'); }
  if (C) {
    const b = out.add('place', C.x0 + 1.5, C.y0 + 1.5), h = COACH_H ||= signHours().join(' · ');
    b.glyph = 'coach'; b.color = '#e0b890'; b.name = say('place.coach_stop'); b.sub = say(apagada('viajerapido') ? 'coach.sign.day' : 'coach.sign.times', h, { h }); b.to = toOf('coach_stop', C.x1 + 0.4, C.y0 + 1.5, 'coach_stop');
  }
  // The shops, where their keeper works (not those inside the tavern: it has its own), faded while they are closed
  const hour = game.days?.hour ?? 12;
  for (const id in PEOPLE) {
    const def = PEOPLE[id], S = def.shop && SHOPS[def.shop], R = ROUTINES && id !== 'nilo' && S && WALK_NODES[def.work] ? shopState(id, def.shop, game.days?.now ?? 0) : null, at = id === 'nilo' ? [NILO.x, NILO.y] : R?.at || WALK_NODES[def.work];
    if (!S || !at || (def.site && !hasBuilding(def.site))) continue;
    const b = out.add('shop', at[0], at[1]), h = S.hours[1] > 24 && hour < 6 ? hour + 24 : hour, open = R ? R.open : h >= S.hours[0] && h < S.hours[1], when = R ? hhmm(R.change % 864e5 / 36e5) : '';
    b.name = say('map.shop_of', def.name, def); b.dim = !open;
    if (def.mapGlyph) b.glyph = def.mapGlyph;   // (the bakery's loaf: neighbors.js)
    if (R) b.sub = say(open ? 'map.card.open_until' : 'map.card.closed', when, { h: when });
    else if (S.hours[1] - S.hours[0] < 24) b.sub = open ? say('map.card.open_until', `${S.hours[1] % 24}:00`, { h: `${S.hours[1] % 24}:00` }) : say('map.card.closed', `${S.hours[0]}:00`, { h: `${S.hours[0]}:00` });
    b.to = def.mapTo && def.mapTo.x === at[0] && def.mapTo.y === at[1] ? def.mapTo : (def.mapTo = { x: at[0], y: at[1], kind: 'point' });
  }
});
// The discovered places (their list is made again only when there is another one)
const found = { of: null, n: -1, lang: '', list: [] };
blips.source('places', (out, { game }) => {
  const F = game.places?.found;
  if (!F) return;
  if (F !== found.of || F.size !== found.n || getLang() !== found.lang) { found.of = F; found.n = F.size; found.lang = getLang(); found.list = game.places.markers(); for (const m of found.list) m.to = { x: m.x, y: m.y, kind: 'place', id: `poi:${m.key}` }; }
  for (const m of found.list) {
    const b = out.add('place', m.x, m.y);
    b.glyph = PLACE_GLYPH[m.kind] || 'place'; b.color = PLACE_COL[m.kind] || '#ffffff'; b.name = m.name; b.legend = m.row ||= 'poi:' + m.legend; b.sub = say('map.card.explored');
    b.to = m.to; b.town = m.kind === 'aldea';
    if (b.town) b.pri = 61;   // (a hamlet, before any other place)
  }
});
// The tall places seen from afar and not visited yet (lookout.js): a grey question mark, with what they are and no name
blips.source('spotted', (out, { game }) => {
  for (const m of game.places?.look?.marks() || []) {
    if (game.wholeMap?.has(m.key)) continue;   // (on the whole map, it is there with its name)
    const b = out.add('place', m.x, m.y);
    b.glyph = 'question'; b.color = '#b9bcc4'; b.pri = 58; b.legend = 'map.legend.spotted'; b.sub = say('map.card.spotted');
    b.name = say(`map.spotted.${m.kind}`); b.to = (m.to ||= { x: m.x, y: m.y, kind: 'place', id: `poi:${m.key}` });
  }
});
// With /map show, the places in sight that have not been found yet (mapall.js)
blips.source('unfound', (out, { game }) => {
  if (game.mapAll) for (const m of game.wholeMap.places()) {
    const b = out.add('place', m.x, m.y);
    b.glyph = PLACE_GLYPH[m.kind] || 'place'; b.color = PLACE_COL[m.kind] || '#ffffff'; b.name = m.name; b.legend = m.row ||= 'poi:' + m.legend; b.sub = say('map.card.unfound');
    b.to = m.to; b.town = m.kind === 'aldea'; b.unfound = true;
    if (b.town) b.pri = 61;
  }
});
// Ramiro, while he is after you (or your couple): law.js
blips.source('law', (out, { game, partner }) => {
  const L = game.law, who = L?.active && L.after, n = who && (who === (Profile.id || 'me') || partner(who)) ? L.man : null;
  if (!n) return;
  const b = out.add('constable', n.x, n.y);
  b.name = PEOPLE.ramiro.name; b.track = true; b.to = { x: n.x, y: n.y, kind: 'point' };
});
// The other players in the world (not who watches as a spectator, nor who is in a cave), and the neighbours in sight
blips.source('players', (out, { game, partner }) => {
  const L = game.live;
  if (L?.joined) for (const q of L.peers?.values() || []) {
    if (!q.playing || q.server || !q.entity || q.sc !== 'world' || q.entity.gm === 3) continue;
    const mine = partner(q.id), b = out.add(mine ? 'partner' : 'player', q.entity.x, q.entity.y);
    b.name = q.name || ''; b.who = q.id || ''; b.track = mine; b.z = q.entity.z || 0;
    if (Number.isInteger(q.entity.accent)) b.color = ACCENTS[q.entity.accent] || b.color;
    b.to = { x: q.entity.x, y: q.entity.y, kind: 'point' };
  }
  for (const q of game.map?.people || []) { const b = out.add('neighbor', q.x, q.y); b.name = q.name; b.to = { x: q.x, y: q.y, kind: 'point' }; }
});
// Horses, dogs and cats: yours and your partner's (a horse held on the edge while it comes to a whistle, or just out of earshot)
blips.source('animals', (out, { game, me, ours }) => {
  for (const m of game.horse?.marks?.() || []) { const b = out.add('horse', m.x, m.y); b.name = m.name; b.track = !!m.mini; b.to = { x: m.x, y: m.y, kind: 'point' }; }
  for (const a of game.ranch?.animals || []) {
    if ((a.type !== 'perro' && a.type !== 'gato') || !ours(a.owner)) continue;
    const b = out.add(a.type === 'perro' ? 'dog' : 'cat', a.x, a.y);
    b.name = a.name || ''; b.who = a.owner; b.to = { x: a.x, y: a.y, kind: 'point' };
    b.mini = !me || distOf(a.x, a.y, me.x, me.y) > 10;   // (at your feet it would only cover you)
  }
});
// Moored boats: yours and your partner's, and nobody's (from before boats had an owner) only where you have been
const boats = { at: -Infinity, world: null, list: [] };
blips.source('boats', (out, { game, time, ours, partner }) => {
  const w = game.world;
  if (!w?.deltas) return;
  if (w !== boats.world || Math.abs(time - boats.at) > BOATS_S || boats.touches !== w.touches) {
    boats.at = time; boats.world = w; boats.touches = w.touches; boats.list.length = 0;
    for (const d of w.deltas.values()) if (d?.boats) for (const id in d.boats) { const q = d.boats[id]; if (Array.isArray(q)) boats.list.push(q); }
  }
  for (const q of boats.list) {
    const who = typeof q[4] === 'string' ? q[4] : '';
    if (who ? !ours(who) : !game.mapSeen.has(`${wrapIndex(Math.floor(q[0] / CHUNK), CHUNK)},${Math.floor(q[1] / CHUNK)}`)) continue;
    const b = out.add('boat', q[0], q[1]);
    b.who = who; b.name = !who ? say('map.boat.any') : partner(who) ? say('map.boat.partner') : say('map.boat.mine'); b.to = { x: q[0], y: q[1], kind: 'point' };
  }
});
// The fish traps in the water, yours and your partner's (traps.js)
blips.source('traps', (out, { game }) => {
  if (game.traps && game.world?.deltas) for (const e of game.traps.mine()) { const b = out.add('trap', e.x, e.y); b.name = say(e.own ? 'map.trap.mine' : 'map.trap.partner'); b.to = { x: e.x, y: e.y, kind: 'point' }; }
});
// Where a first step sends you (smarthud.js puts it in map.goal), the marked route's target and the pins others shared
blips.source('marks', (out, { game }) => {
  const R = game.route, G = game.map?.goal || (!game.smartHud && game.steps?.over ? game.missions?.goal() : null);   // (the full interface has no gold mark: the job's place, on the maps)
  if (G) out.add('goal', G.x, G.y);
  if (R?.active) { const b = out.add('route', R.target.x, R.target.y); b.name = R.target.name || ''; b.color = accent.route; }   // (in its colour, like its line)
  if (R?.pins) for (const [conn, q] of R.pins) { const b = out.add('pin', q.x, q.y); b.name = q.own ? q.name : q.name ? `${q.by}: ${q.name}` : q.by; b.conn = conn; b.to = { x: q.x, y: q.y, kind: 'point' }; }
});
