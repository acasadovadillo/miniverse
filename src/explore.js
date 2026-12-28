// Exploring: the places the world has (cave mouths, camps, watchtowers, beached boats, temples, lighthouses on some coasts
// and far hamlets), their chests, the caves and dungeons they lead to, and the vehicles (boat and horse). Where each one
// goes and what it is called is decided elsewhere: world/sites.js (few, each on its spot), world/names.js (its name, its
// state and its history) and world/frozenplaces.js (what an old world keeps as it was).
import { ihash } from './util.js';
import { CHUNK } from './world/gen.js';
import { towerColliders, lighthouseColliders, chestSpot, poiModel, TOWER, GALLERY } from './world/tower.js';
import { wrapIndex, wrapX, dxOf } from './world/planet.js';
import { Lookout } from './lookout.js';
import { houseBlueprint, houseSize, byChunk } from './world/blueprints.js';
import { ROOMS_ON, villageRoom } from './world/rooms.js';
import { roomsSettled, markRooms, keepOut, chunkTouched } from './roomsettle.js';
import { hamletPlan, campPlan, campOf, wreckPlan, templePlan, keeperPlan, landmarkPlan, liveryOf, deckHeight, deckBox, deckColliders, JETTY_Y } from './world/hamlets.js';
import { HOUSES, houseStands } from './world/village.js';
import { placeBoxes, bounds, solidsOf, hull } from './world/fit.js';
import { torParts, greatR } from './world/treedims.js';
import { B, WATER_Y } from './world/biomes.js';
import { residentsOf, updateResidents, talkTo } from './hamletfolk.js';
import { LIVELY, buyK, sellK, marketOn, shopNote as lifeNote, villageItemBuyK, villageItemSellK } from './hamletlife.js';
import { tradeWith, TRADE_ON, LINK_R } from './hamlettrade.js';
import { makeCave, makeDungeon } from './world/underground.js';
import { caveScene } from './world/cavegen.js';
import { needLand, landAt, wayBits } from './world/city.js';
import { sitesFor, LegacyPlaces, hamletSlots, READY, LATER, SITE_SIZE as SIZE } from './world/sites.js';
import { nameOf, titleOf, stateOf, storyOf } from './world/names.js';
import { roadsFor } from './world/roads.js';
import { Roadside } from './roadside.js';
import { freeze, freezeMore, extend, bridgeRoom, roadCells, readPlaces, nearFrozen, kindOf, boxOf, gap, NEAR_FROZEN, FORM } from './world/frozenplaces.js';
import { Person } from './entities.js';
import { SHOPS } from './economy.js';
import { countOf } from './talktopics.js';
import { Audio } from './audio.js';
import { apagada } from './opciones.js';
import { ITEMS, PLACE_ITEMS, FIRE_MS, FIRE_FUEL } from './items.js';
import { hud } from './ui/hud.js';
import { t, fmt, getLang } from './i18n.js';
import { waterY, waterLift } from './world/rivers.js';
const DRINK_DECOR = /^(spring:|stone_trough|trough|abrevadero|fountain)/;   // (the things of a place that hold water to drink: formedAct)
const REGROW = 6;   // days a place's crop takes to grow again once taken (reap)
// What else of a place one takes (the user, 2026-11-29: «the settlements are inert: one has to be able to use their things»): the
// thing it is, what it gives, how many (from, to) and the days it takes to be there again (reap). A barrel gives what its folk live on
const TAKES = [[/^(hayrick|hay_pile)/, 'heno', 2, 3, 4], [/^firewood/, 'madera', 1, 2, 3], [/^log_pile/, 'madera', 2, 3, 5], [/^plank_stack/, 'tablas', 2, 3, 5], [/^charcoal_heap/, 'carbon', 2, 3, 5], [/^ore_cart:full/, 'hierro', 1, 2, 6], [/^colmena/, 'miel', 1, 1, 5], [/^hide_rack/, 'piel', 1, 1, 7], [/^spoil_heap/, 'piedra', 2, 3, 3], [/^barril/, null, 1, 2, 4]];
const BARREL = { farmers: 'potato', shepherds: 'lana', miners: 'carbon', fishing: 'manzana', woodcutters: 'manzana' };
const SHELF = { farmers: 'trigo', shepherds: 'lana', miners: 'cobre', fishing: 'cuerda', woodcutters: 'tablas' };
// (and the furniture of its houses, by its piece: what it gives (by the trade, or one thing), how many and in how many days)
// (a place's feeder: two of hay fill it, and it stays full this many days; what one gets for it, once a day: feed)
const FEED_HAY = 2, FEED_DAYS = 3, FEED_REP = 3;
const TRADER_WALK = 1.15;   // m/s: a hamlet's trader back to the stall after a fist fight (tendTraders)
// (sitting on a jetty's edge: how far in from it the hip goes, and how near one has to be)
const EDGE_IN = 0.15, EDGE_NEAR = 1.4;
const HOUSE_TAKES = { barril: [BARREL, 1, 2, 4], estanteria: [SHELF, 1, 2, 5], comoda: ['tela', 1, 1, 6], armario: ['tela', 1, 2, 6], mesita: ['cuerda', 1, 1, 6] };

const NINE = [[0, 0], [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const AROUND = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const BIG_PLACES = new Set(['aldea', 'torre', 'cueva', 'templo', 'faro', 'hito']);
// What a place of now takes up, as a circle (its ground is level and no tree grows in it)
const SIZE3 = { campamento: 5.6, barco: 4.6, manantial: 2.4, arbol: 4.2, risco: 3.2, salegar: 2.4, mina: 6, hito: 12 };
const HITO_R = { roble: 6, majada: 12.5, santuario: 9, puente: 6.5 };
const NATURAL = new Set(['arbol', 'risco']);   // (they stand on the land as it is)
export const sizeOf = p => p.size ?? SIZE[p.kind];
const ROADS_R = 420;                     // …and the roads
const FAR_MS = 2, FAR_N = 8;             // (ms a call of warmFar at most, and the circles far off kept as known)
const WARM_R = 520, WARM_EVERY = 0.12;   // the sites are worked out this far ahead, a cell at a time (and how often)
const SOLID3 = new Set(['torre', 'faro', 'cueva']);   // (the places of now that still are one model with its own ways: climbed, entered)
const FIRE_GLOW = 1;
const FOUND_MAX = 1500;                  // (how many places found before a guest tells its host)
const OLD = apagada('sitios');           // (?sitios=1: the places of before, to compare)
const byTile = t => { const c = t.indexOf(','); return `${Math.floor(+t.slice(0, c) / CHUNK)},${Math.floor(+t.slice(c + 1) / CHUNK)}`; };
const NO_ROADS = apagada('caminos');     // (?caminos=0: no roads)
const ART_OLD = apagada('lugares');      // (?lugares=1: the sites with the shapes they had before R7-3, to compare; nothing is saved of it)
SHOPS.viajero = { get title() { return t('shop.title.viajero'); }, hours: [7, 21], stock: [{ id: 'semilla_manzano' }, { id: 'pocion' }, { id: 'espada' }, { plan: 'barca', price: 5000 }, { id: 'caballo' }, { id: 'lasso' }, { id: 'lingote_oro' }, { id: 'semilla_calabaza' }] };
// What a kind of place is called, whichever it is («Cave»)
export const placeKind = kind => t(`place.kind.${kind}`);

// The tiles of a place no tree grows on (and nobody builds on): a little map of them, 64 to a side
class Clear {
  constructor(box, p) { const ok = Number.isFinite(box[0]); this.x0 = Math.floor(ok ? (box[0] + box[2]) / 2 : p.x) - 32; this.y0 = Math.floor(ok ? (box[1] + box[3]) / 2 : p.y) - 32; this.a = new Uint8Array(4096); }
  add(x0, y0, x1, y1) { const a = Math.max(0, Math.floor(x0) - this.x0), b = Math.max(0, Math.floor(y0) - this.y0), c = Math.min(63, Math.floor(x1) - this.x0), d = Math.min(63, Math.floor(y1) - this.y0); for (let y = b; y <= d; y++) if (c >= a) this.a.fill(1, y * 64 + a, y * 64 + c + 1); }
  has(x, y) { const i = x - this.x0, j = y - this.y0; return i >= 0 && j >= 0 && i < 64 && j < 64 && this.a[j * 64 + i] === 1; }
}

export class Explore {
  constructor(game) {
    this.game = game;
    tradeWith(game);             // (the hamlets' trade reads the world's weather from it: hamlettrade.js)
    this.cache = new Map();      // "cx,cy" → the place there, a bare clearing ({ pad: true }) or null
    this.nines = new Map();      // chunk → the places of its nine (see nine)
    this.layer = { add: (cx, cy, d, out) => this.addContent(cx, cy, d, out), hides: o => this.hides(o), far: (cx, cy) => this.farTree(cx, cy), farV: () => this.version, pad: (x, y) => this.padDist(x, y), padTo: (x, y, h, curve) => this.padTo(x, y, h, curve), padSig: () => this.version, padNear: (x0, y0, x1, y1) => this.padNear(x0, y0, x1, y1), blocks: (tx, ty) => this.blocks(tx, ty), baseAt: (layer, tx, ty) => this.baseAt(layer, tx, ty), lvlAt: (x, y, tx, ty) => this.lvlAt(x, y, tx, ty), deckAt: (x, y) => this.deckAt(x, y) };
    this.plans = new Map();      // what each place of now is laid out like (hamlets.js), by its key
    this.marks2 = {};
    this.traders = new Map();
    this.aldeas = new Map();     // piece plans of the houses of each hamlet
    this.found = new Set();      // places discovered (for the map and the achievements)
    this.oldFound = new Set();   // those of them found when the places were others (a place of now in that chunk is another)
    this.foundAt = {};           // key → the real day it was found
    this.places1 = null;         // what an old world keeps (frozenplaces.js), or null: not known yet (the places of before, meanwhile)
    this.marks = {};
    this.version = 0; this.warmAt = 0;
    this.look = new Lookout(this);   // (looking from above, and what is spotted: lookout.js)
    this.roadside = new Roadside(this);   // (the signposts and the bridges of the roads)
  }
  get world() { return this.game.world; }
  reset(save) {
    this.sites = sitesFor(this.world.seed);
    const gen = this.world.gen;
    this.legacy = new LegacyPlaces(this.world.seed, (x, y) => gen.biomeAt(x, y));
    this.found = new Set(save.found || []);
    this.oldFound = new Set(Array.isArray(save.oldFound) ? save.oldFound : save.placesV === 2 ? [] : save.found || []);
    this.foundAt = save.foundAt && typeof save.foundAt === 'object' ? { ...save.foundAt } : {};
    this.start = { x: save.player?.x, y: save.player?.y, spawn: save.worldSpawn, animals: save.animals };
    this.toldHost = null; this.warmAt = 0; this.roomsDone = this.roomsLeft = null;
    this.look.reset(save);
    this.setPlaces(readPlaces(save.places1));
    // (your own world, or the server's: its list is made now, before any land is. A shared world that came without one, 0
    // (live.js, enter): in update, if it is your game that runs it; if not, the places of before, as its host sees them)
    if (save.places1 !== 0 && !save.sharedWorld) { if (!this.places1) this.settle(); else this.resettle(); }
    if (!this.world.layers.includes(this.layer)) this.world.layers.push(this.layer);
    this.roadside.join(this.world);
    this.game.city?.join(this.world); this.game.boundary?.join(this.world);   // (the city: city.js)
  }
  save(out) {
    out.found = [...this.found]; out.placesV = 2; out.foundAt = this.foundAt;
    if (this.oldFound.size) out.oldFound = [...this.oldFound];
    if (this.places1) out.places1 = this.places1;
    this.look.save(out);
  }

  // ---------- what the world keeps of before ----------
  setPlaces(v) {
    this.places1 = v; this.marks = v?.k || {}; this.marks2 = v?.s || {};
    this.version++;
    this.cache.clear(); this.nines.clear(); this.aldeas.clear(); this.traders.clear(); this.described?.clear(); this.plans.clear(); this.lvls?.clear(); this.folk?.clear();
    this.found = new Set(this.found);   // (so that the maps make their list again: ui/blips.js)
    this.foundN = -1;
    const w = this.world;
    this.useRoads(); this.roadside?.clear();   // (the hamlets' name signs too)
    if (w?.merged) { w.merged.clear(); w.touches++; }   // (what is drawn of each chunk, and the ground round the places)
  }
  // The roads of this world: none until it is known what was built in their way (places1.c)
  useRoads() {
    const w = this.world, c = !NO_ROADS && !OLD && this.places1?.r === FORM ? this.places1.c : null, R = Array.isArray(c) && w?.gen ? roadsFor(w.seed) : null;
    const changed = R?.setKept(c);
    if (w?.gen && (w.gen.roads !== R || changed)) { w.gen.setRoads(R); this.roadside?.clear(); this.posts?.clear(); }
  }
  // (whoever runs the world) …and the first time, that is worked out
  withRoads(list) {
    if (NO_ROADS || OLD || ART_OLD || list.r !== FORM || Array.isArray(list.c)) return list;
    const boxes = [];
    for (const [k, mark] of Object.entries(list.k)) { const kind = kindOf(mark); if (kind && kind !== '-') { const [cx, cy] = k.split(',').map(Number); boxes.push(boxOf(this.legacy.place(cx, cy, kind))); } }
    return { ...list, c: roadCells({ deltas: this.world.deltas, boxes }) };
  }
  // Whoever runs the world (or plays alone) writes the list of an old world, once. A guest waits for the host's
  settle() {
    if (OLD || this.places1) return;
    const points = this.points(), list = freeze({ sites: this.sites, legacy: this.legacy, deltas: this.world.deltas, found: this.oldFound, points });
    this.setPlaces(ART_OLD ? list : this.withRoads(extend(list, { sites: this.sites, deltas: this.world.deltas, points })));
  }
  // …and a list of before R7-3 is looked at once more (frozenplaces.js, extend)
  resettle() {
    if (OLD || ART_OLD || !this.places1 || !this.unsettled) return;
    this.setPlaces(this.withRoads(this.places1.r === FORM ? this.places1 : extend(this.places1, { sites: this.sites, deltas: this.world.deltas, points: this.points() })));
  }
  // Is there anything of the list to look at yet? (what came with R7-3, or the roads)
  get unsettled() { return this.places1.r !== FORM || (!NO_ROADS && !Array.isArray(this.places1.c)); }
  points() {
    const { x, y, spawn, animals } = this.start || {}, at = Array.isArray(spawn) ? spawn : [spawn?.x, spawn?.y];
    return [[x, y], at, ...(Array.isArray(animals) ? animals : []).map(a => [a?.x, a?.y])];
  }
  // (whoever runs the world) The stone bridge, once it is known where it would go: is there room for it? Once and for ever
  bridgeSettle() {
    const h = this.sites.hitos && [...this.sites.hitos.values()].find(q => q.id === 'puente');
    if (!h || this.places1?.r !== FORM || this.places1.b !== undefined) return;
    this.setPlaces({ ...this.places1, b: bridgeRoom(h.site, this.world.deltas) ? 1 : 0 });
  }
  // (guest) The list of the world, from its host
  share(v) { const r = readPlaces(v); if (r && JSON.stringify(r) !== JSON.stringify(this.places1)) this.setPlaces(r); }
  // (guest, on joining) The places this player had found before, for the host to keep them (frozenplaces.js). Once per host
  tellHost() {
    const L = this.game.live;
    if (!L?.joined || !L.guest || L.hostConn === null || L.hostConn === undefined || this.toldHost === L.hostConn || !this.places1) return;
    this.toldHost = L.hostConn;
    const keys = [...this.oldFound].filter(k => !this.marks[k] || this.marks[k] === '-').slice(0, FOUND_MAX);
    if (keys.length) L.net?.send({ t: 'places', k: keys }, L.hostConn);
  }
  // (host) …and here they come
  keepFound(keys) {
    if (!this.places1 || OLD || !Array.isArray(keys)) return;
    const siteNear = p => { const b = boxOf(p); return this.sites.near(p.x, p.y, NEAR_FROZEN + 64, READY).some(s => this.poiOf(s.key)?.kind === s.kind && gap(boxOf(s), b) < NEAR_FROZEN); };
    const v = freezeMore(this.places1, { legacy: this.legacy, deltas: this.world.deltas, found: keys.slice(0, FOUND_MAX), siteNear });
    if (v) this.setPlaces(v);
  }

  // ---------- the places ----------
  // What there is in this chunk (the same for the same seed and the same list): the place that stays from before, or the
  // site of now. A clearing ({ pad: true }) is the flat ground where ruins were
  entry(cx, cy) {
    cx = wrapIndex(cx, CHUNK);   // (the chunk, within the planet)
    const k = `${cx},${cy}`, hit = this.cache.get(k);
    if (hit !== undefined && !(hit?.far && !needLand(hit.x - 70, hit.y - 70, hit.x + 70, hit.y + 70))) return hit;
    let p = null;
    if (!this.places1) p = this.legacy.at(cx, cy);
    else {
      const kind = kindOf(this.marks[k]);
      if (kind && kind !== '-') p = this.legacy.place(cx, cy, kind);
      else if (kind !== '-') {
        const s = this.sites.at(cx, cy), now = this.places1.r === FORM, mark = this.marks2[k];
        if (s && (READY.has(s.kind) || (now && LATER.has(s.kind) && mark !== '-')) && !nearFrozen(s, this.marks, this.legacy)) p = now && mark !== 'o' ? this.formed(s) : s;
        // (the bridge has no site of its own)
        else if (now && this.places1.b === 1) { const h = this.sites.hitos?.get(k); if (h?.site && !nearFrozen({ ...h.site, kind: 'barco' }, this.marks, this.legacy)) p = { ...h.site, hito: 'puente', form: FORM, size: HITO_R.puente }; }
      }
    }
    if (p?.kind === 'ruinas') p = { ...p, pad: true };
    // (a lighthouse left behind is not lit; those of before, always, as they were)
    if (p?.kind === 'faro' && !p.legacy) { p = { ...p, lit: p.hito === 'faro' || stateOf(p) !== 'empty' }; if (p.form) p.lived = p.hito === 'faro' || stateOf(p) === 'lived'; }
    if (p && !p.legacy) p = this.grounded(p);
    if (this.cache.size > 30000) this.cache.clear(); this.nines.clear();
    this.cache.set(k, p);
    return p;
  }
  // A site on the ground as it is, with its towns and its roads (sites.js knows only the country): its height there; and none of the small ones
  // on a road or against a house. far: that ground has not come yet (city.js): looked at again when it has
  grounded(p) {
    if (needLand(p.x - 70, p.y - 70, p.x + 70, p.y + 70)) return { ...p, far: true };
    if (p.kind !== 'aldea' && p.tier !== 'major' && !p.hito) { const r = Math.ceil(sizeOf(p)); for (let j = -r; j <= r; j += 2) for (let i = -r; i <= r; i += 2) if (landAt(p.x + i, p.y + j) || wayBits(Math.floor(p.x + i), Math.floor(p.y + j))) return null; }
    const gen = this.world?.gen;
    return gen ? { ...p, z: Math.max(0, Math.round(gen.groundAt(p.x, p.y) * 100) / 100) } : p;
  }
  // A site with what it has been since R7-3: form, how much it takes up (size) and what tells it from the others. A landmark that
  // was the spot of a small place (the oak, the fold, the sanctuary) is of its own kind: 'hito'
  formed(s) {
    const hito = this.sites.hitos?.get(s.key)?.id || null, p = { ...s, form: FORM };
    if (hito === 'roble' || hito === 'majada' || hito === 'santuario') return Object.assign(p, { kind: 'hito', hito, was: s.kind, size: HITO_R[hito] });
    if (hito) p.hito = hito;
    if (SIZE3[s.kind]) p.size = SIZE3[s.kind];
    if (s.kind === 'faro') p.livery = hito ? 'red' : liveryOf(s);
    if (s.kind === 'templo') p.size = [7, 8, 9.5][[4, 6, 8].indexOf(this.planOf(p).columns)];
    return p;
  }
  // The place in this chunk, or null
  poi(cx, cy) { const p = this.entry(cx, cy); return p && !p.pad ? p : null; }
  poiOf(key) { const [cx, cy] = key.split(',').map(Number); return Number.isFinite(cx) && Number.isFinite(cy) ? this.poi(cx, cy) : null; }
  // Does this player know this place? (an old key may be of a place that is no more, with another one in its chunk now)
  known(p) { return this.found.has(p.key) && (!!p.legacy || !this.oldFound.has(p.key)); }
  // The places this player knows
  knownPlaces() { const out = []; for (const k of this.found) { const p = this.poiOf(k); if (p && this.known(p)) out.push(p); } return out; }
  // What is at a site that the ground worker worked out, as a marker of the maps, or null: as entry() says of it, with nothing kept
  // nor found (the whole map: ui/mapall.js)
  siteMark(s) {
    const L = this.places1, k = s.key;
    if (!L || kindOf(this.marks[k])) return null;
    const now = L.r === FORM, mark = this.marks2[k];
    if (!(READY.has(s.kind) || (now && LATER.has(s.kind) && mark !== '-')) || nearFrozen(s, this.marks, this.legacy)) return null;
    const hito = (now && mark !== 'o' && this.sites.hitos?.get(k)?.id) || null;
    const p = !hito ? s : hito === 'roble' || hito === 'majada' || hito === 'santuario' ? { ...s, kind: 'hito', hito } : { ...s, hito };
    return { x: p.x, y: p.y, kind: p.kind, key: k, name: this.title(p), legend: placeKind(p.kind), site: null };
  }
  // …and the places that are of no cell: those that stay from before, and the stone bridge
  keptMarks() {
    const keys = Object.keys(this.marks).filter(k => kindOf(this.marks[k]));
    if (this.places1?.b === 1 && this.sites.hitos) for (const [k, h] of this.sites.hitos) if (h.id === 'puente') keys.push(k);
    const out = [];
    for (const k of keys) { const p = this.poiOf(k); if (p && (p.legacy || p.hito === 'puente')) out.push({ x: p.x, y: p.y, kind: p.kind, key: p.key, name: this.title(p), legend: placeKind(p.kind), site: null }); }
    return out;
  }
  // …and the pieces of a hamlet of those, by chunk (its plan is not kept, unless it was)
  chunksOfSite(s) {
    const had = this.plans.has(s.key), L = this.planOf(this.formed(s));
    if (!had) this.plans.delete(s.key);
    return L?.chunks || {};
  }
  // The nearest place of a kind within r that is not in skip (a Set of keys), or null: for /locate, rumours… Those that stay
  // from before count too
  nearest(x, y, kinds, r = 4000, skip = null) {
    let best = null, bd = r;
    const try1 = p => { const d = Math.hypot(p.x - x, p.y - y); if (d < bd && kinds.includes(p.kind) && !skip?.has(p.key)) { bd = d; best = p; } };
    if (!this.places1) {
      const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
      for (let q = 0; q <= 150 && (q - 1) * CHUNK <= bd; q++) for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i += Math.abs(j) === q ? 1 : Math.max(1, 2 * q)) { const p = this.poi(cx + i, cy + j); if (p) try1(p); }
      return best;
    }
    for (const [k, mark] of Object.entries(this.marks)) if (mark !== '-') { const p = this.poiOf(k); if (p?.legacy) try1(p); }
    const s = this.sites.nearest(x, y, kinds.filter(q => READY.has(q) || LATER.has(q)), bd, skip, q => { const p = this.poiOf(q.key); return !!p && !p.legacy && p.kind === q.kind; });
    return s ? this.poiOf(s.key) : best;
  }
  // ---------- who they are ----------
  nameOf(p) { return nameOf(p); }
  title(p) { return p.hito && !p.name ? t(`landmark.${p.hito}`, { name: nameOf(p) }) : titleOf(p, t); }
  // { title, kind, state (its name, or null), story, at (the real day, or undefined) }: for the journal and the maps
  describe(p) {
    const C = (this.described ||= new Map());
    let q = C.get(p.key);
    if (!q) {
      const h = p.kind === 'aldea' ? null : this.nearest(p.x, p.y, ['aldea'], 1500), d = h ? Math.hypot(h.x - p.x, h.y - p.y) : Infinity;
      C.set(p.key, (q = { state: p.hito === 'faro' ? 'lived' : stateOf(p, d), ...storyOf(p, h && nameOf(h)) }));
    }
    const story = p.hito ? t(`landmark.${p.hito}.story`) : t(`place.story.${p.kind}.${q.line}`, { year: String(q.year), name: nameOf(p), builder: t(`place.builder.${q.builder}`, { name: q.hamlet || '' }) });
    return { title: this.title(p), kind: placeKind(p.kind), state: q.state && t(`place.state.${q.state}`), story, at: this.foundAt[p.key], end: !!this.game.caves?.ends.has(p.key) };
  }
  // What a place of now is laid out like (hamlets.js), worked out once: { …its plan, chunks, objs: "cx,cy" → [things], clear (a Set of
  // the tiles no tree grows on) }, or null
  planOf(p) {
    if (!p.form) return null;
    let L = this.plans.get(p.key);
    if (L !== undefined && (!L?.far || p.far)) return L;
    const S = this.sites, wet = (x, y) => !!this.world.natWater(x, y), gen = this.world.gen, land = { wet, height: (x, y) => Math.max(0, gen.groundAt(x, y)), probe: (x, y) => { S.probe(x, y); return S.u > 0 ? -1 : Math.max(0, S.h); } };
    L = null;
    if (p.kind === 'aldea') {
      L = hamletPlan(p, { height: (x, y) => gen.groundAt(x, y) }, { mine: this.sites.near(p.x, p.y, 1500, ['mina']).length > 0 });
      const R = roadsFor(this.world.seed), n = R.node(p.key);
      L.exits = n ? R.exitsOf(n, 110) : [];
    }
    else if (p.kind === 'campamento') { L = campPlan(p, this.stateOfCamp(p)); L.lvl = p.z || null; }
    else if (p.kind === 'barco') { L = wreckPlan(p); L.lvl = p.z || null; }
    else if (p.kind === 'templo') L = templePlan(p, wet);
    else if (p.kind === 'hito') L = landmarkPlan(p, p.hito);
    else if (p.kind === 'faro') { L = (p.lived && keeperPlan(p, land)) || this.empty(p); L.chest = [p.x - 1.9, p.y + 1.6, 0.4]; }   // (the keeper's locker, by the door)
    else if (p.kind === 'torre') L = this.single(p, `tower_dress:${p.hito ? 'beacon' : this.stateOfTower(p)}:${p.h}:${p.snow ? 'snow' : p.biome === B.DESERT ? 'sand' : 'green'}`, p.yaw);
    else if (p.kind === 'manantial') L = this.single(p, `spring:${this.sites.near(p.x, p.y, 700, ['aldea']).length ? 'trough' : 'seep'}${p.snow ? ':snow' : ''}`, ihash(p.id, 37, 7177) * 6.28);
    else if (p.kind === 'salegar') L = this.single(p, `salt_lick${p.snow ? ':snow' : ''}`, ihash(p.id, 37, 7177) * 6.28);
    else if (p.kind === 'mina') { const yaw = this.downhill(p, wet); L = this.single(p, `mine_mouth${p.snow ? ':snow' : ''}`, yaw); L.mine = [p.x + Math.sin(yaw) * 0.9, p.y + Math.cos(yaw) * 0.9]; }
    if (p.kind === 'hito' && p.hito === 'roble' || p.kind === 'arbol') {
      const wild = p.hito ? L.nature[0].kind : p.biome === B.PINES ? 'greatPine' : p.biome === B.FOREST && ihash(p.id, 38, 7177) < 0.5 ? 'greatChestnut' : 'greatOak', k = p.hito ? 1.3 : p.kind === 'arbol' && p.biome === B.PINES ? 1 : 0.9 + ihash(p.id, 39, 7177) * 0.2;
      L ||= this.empty(p);
      L.nature = [{ wild, x: p.x, y: p.y, k }];
    } else if (p.kind === 'risco') { L = this.empty(p); L.nature = [{ wild: p.snow ? 'snowTor' : 'tor', x: p.x, y: p.y, k: 1.05 + ihash(p.id, 39, 7177) * 0.2 }]; }
    if (L) { L.far = !!p.far; this.finish(p, L); }
    this.plans.set(p.key, L);
    return L;
  }
  empty(p) { return { placed: {}, floor: {}, roof: {}, props: [], nature: [], crops: [], decks: [], work: [], homes: [], boats: [], box: [p.x - 2, p.y - 2, p.x + 2, p.y + 2], lvl: null }; }
  single(p, m, yaw = 0) { const L = this.empty(p); L.props.push({ m, x: p.x, y: p.y, yaw, z: 0 }); return L; }
  // The side the land goes down to (wet: and with as little water before it as can be)
  downhill(p, wet) {
    let low = Infinity, yaw = 0;
    for (let k = 0; k < 4; k++) {
      const a = k * Math.PI / 2, s = Math.sin(a), c = Math.cos(a);
      let h = Math.max(0, this.sites.height(p.x + s * 6, p.y + c * 6));
      for (let z = 1; z <= 6; z++) for (let u = -1; u <= 1; u++) if (wet(p.x + s * z + c * u, p.y + c * z - s * u)) h += 2;
      if (h < low - 0.05) { low = h; yaw = a; }
    }
    return yaw;
  }
  hamletFar(p, r) { for (const s of this.sites.near(p.x, p.y, r, ['aldea'])) if (this.poiOf(s.key)?.kind === 'aldea') return Math.hypot(s.x - p.x, s.y - p.y); return Infinity; }
  stateOfTower(p) { return stateOf(p, this.hamletFar(p, 1000)); }
  stateOfCamp(p) { return stateOf(p, this.hamletFar(p, 1500)); }
  // The plan in its chunks: its pieces, and its things as objects of the world with what one bumps into. z: the ground they stand on
  finish(p, L) {
    const z = L.lvl ?? p.z ?? 0, objs = (L.objs = new Map()), clear = (L.clear = new Clear(L.box, p));
    const put = o => { const k = `${wrapIndex(Math.floor(o.x / CHUNK), CHUNK)},${Math.floor(o.y / CHUNK)}`; let l = objs.get(k); if (!l) objs.set(k, (l = [])); l.push(o); };
    const tiles = (x0, y0, x1, y1, m = 1.5) => clear.add(x0 - m, y0 - m, x1 + m, y1 + m);
    L.z = z;
    const apart = this.takeApart(p, L);   // (the things of an empty place that are put as anyone's: they come apart)
    L.chunks = byChunk(L, CHUNK);
    for (const [t, pos, m] of apart.values()) { const c = L.chunks[byTile(t)]; (c.pos ||= {})[`placed:${t}`] = pos; (c.models ||= {})[`placed:${t}`] = m; }
    for (const l of ['placed', 'floor', 'roof']) for (const k of Object.keys(L[l])) { const c = k.indexOf(','), x = +k.slice(0, c), y = +k.slice(c + 1); if (l !== 'roof' || !L.placed[k]) tiles(x, y, x, y, l === 'floor' ? 2.2 : 3); }
    L.props.forEach((o, i) => {
      if (apart.has(i)) { const q = bounds(placeBoxes([hull(solidsOf(o.m))], o.x, o.y, o.yaw)[0]); tiles(q.x0, q.y0, q.x1, q.y1, 2.5); return; }
      const local = solidsOf(o.m), box = placeBoxes([hull(local)], o.x, o.y, o.yaw)[0], q = bounds(box), low = local.every(b => b[4] < 0.14), fire = /^(campfire|brazier):/.test(o.m);
      // (a fire that can be lit: its place's, by its number; fireOf)
      put({ x: o.x, y: o.y, yaw: o.yaw, z: (/^(jetty|stone_bridge)/.test(o.m) ? waterLift(o.x, o.y) || z : z) + (o.z || 0), decor: o.m, key: `pl:${p.key}:${i}`, fireId: fire ? `${p.key}#${i}` : null, fx: [q.x0, q.x1], fy: [q.y0, q.y1], walk: low || /^(jetty|stone_bridge|tower_dress)/.test(o.m), box });
      if (!/^(jetty|stone_bridge)/.test(o.m)) tiles(q.x0, q.y0, q.x1, q.y1, o.m === 'rail' ? 1.5 : 2.5);
      if (o.m.startsWith('mine_mouth')) tiles(o.x + Math.sin(o.yaw) * 3 - 2, o.y + Math.cos(o.yaw) * 3 - 2, o.x + Math.sin(o.yaw) * 3 + 2, o.y + Math.cos(o.yaw) * 3 + 2, 1.5);
      L.props[i].boxes = low ? null : local;
    });
    L.crops.forEach(([x, y, id, st]) => { put({ x: x + 0.5, y: y + 0.5, z, yaw: 0, decor: 'tilled:0', key: `pt:${x},${y}`, fx: [x, x + 1], fy: [y, y + 1], walk: true }); put({ x: x + 0.5, y: y + 0.5, z, yaw: ((x * 7 + y * 3) % 4) * 1.57, decor: `crop:${id}:${st}`, key: `pc:${x},${y}`, fx: [x, x + 1], fy: [y, y + 1], walk: true }); tiles(x, y, x, y); });
    for (const [i, [x, y, a]] of (L.boats || []).entries()) put({ x, y, yaw: a, z: waterY(x, y) - 0.12, decor: 'row_boat', key: `pb:${p.key}:${i}`, fx: [x - 1, x + 1], fy: [y - 1, y + 1], walk: true });
    for (const [i, o] of L.nature.entries()) put({ x: o.x, y: o.y, wild: o.wild, k: o.k, key: `pn:${p.key}:${i}` });
    if (L.chest) { const [x, y, a] = L.chest; put({ x, y, yaw: a, z, treasure: p, tile: [Math.floor(x), Math.floor(y)], key: `pch:${p.key}` }); tiles(x, y, x, y, 1); }
    if (p.kind === 'aldea') { L.all = { placed: L.placed, floor: L.floor, roof: L.roof }; }
  }
  // The things of an empty camp, or of a wreck, that anyone can build too (items.js, PLACE_ITEMS): put as theirs, so they come apart with
  // B › Remove, and give back what they cost. i (of L.props) → [tile, [x, y, yaw], how it is]; they are added to L.placed
  deserted(p) { return p.kind === 'barco' || (p.kind === 'campamento' && this.stateOfCamp(p) === 'empty'); }
  takeApart(p, L) {
    const out = new Map();
    if (!this.deserted(p)) return out;
    L.props.forEach((o, i) => {
      const [kind, how] = o.m.split(':'), id = kind === 'beached' ? `beached_${how}` : kind, t = `${Math.floor(o.x)},${Math.floor(o.y)}`;
      if (!Object.hasOwn(PLACE_ITEMS, id) || L.placed[t] || o.z) return;
      L.placed[t] = id; out.set(i, [t, [o.x, o.y, o.yaw || 0], o.m]);
    });
    return out;
  }
  // The places of now whose things reach this chunk
  formedAround(cx, cy) {
    const out = [];
    for (const [dx, dy] of [[0, 0], ...AROUND]) { const p = this.poi(cx + dx, cy + dy); if (p?.form) out.push(p); }
    return out;
  }
  // What the pieces of a place stand at, and the decks: by chunk, worked out once
  levelsOf(cx, cy) {
    const C = (this.lvls ||= new Map()), k = (wrapIndex(cx, CHUNK) + 100000) * 200003 + cy, hit = C.get(k);
    if (hit !== undefined) return hit;
    let out = null;
    for (const p of this.formedAround(cx, cy)) {
      const L = this.planOf(p);
      if (!L) continue;
      for (const d of L.decks) { const b = deckBox(d); if (b[2] >= cx * CHUNK && b[0] < (cx + 1) * CHUNK && b[3] >= cy * CHUNK && b[1] < (cy + 1) * CHUNK) ((out ||= { decks: [], lvl: null }).decks).push(d); }
      const c = L.lvl ? L.chunks[`${wrapIndex(cx, CHUNK)},${cy}`] : null;
      if (c) { out ||= { decks: [], lvl: null }; out.lvl ||= new Map(); for (const l of ['floor', 'placed', 'roof']) for (const t of Object.keys(c[l])) if (l !== 'roof' || !out.lvl.has(t)) out.lvl.set(t, l === 'roof' && !c.floor[t] && !c.placed[t] ? -L.lvl : L.lvl); }
    }
    if (C.size > 6000) C.clear();
    C.set(k, out);
    return out;
  }
  lvlAt(x, y, tx, ty) {
    const q = this.levelsOf(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK));
    if (!q) return null;
    for (const d of q.decks) { const h = deckHeight(d, x, y); if (h !== null) return h; }
    const v = q.lvl?.get(`${tx},${ty}`);
    return v === undefined || v < 0 ? null : v;
  }
  deckAt(x, y) {
    const q = this.levelsOf(Math.floor(x / CHUNK), Math.floor(y / CHUNK));
    if (q) for (const d of q.decks) { const h = deckHeight(d, x, y); if (h !== null) return h; }
    return null;
  }
  // Is this tile part of something where somebody lives ('lived'), or of a place that is everybody's, a temple or a landmark ('kept')?
  // It is not taken apart (build.js). The empty houses of a hamlet can be, and the hamlets of before, as always
  livedAt(tx, ty) {
    for (const p of this.formedAround(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))) {
      const L = this.planOf(p), k = `${tx},${ty}`;
      if (!L || !(L.placed[k] || L.floor[k] || L.roof[k]) || this.deserted(p)) continue;
      const sale = p.kind === 'aldea' ? this.game.hamletHouses?.gate(p, tx, ty) : null;   // (a house for sale is the hamlet's; bought, yours: hamlethouses.js)
      if (sale === 'own') continue;
      if (sale === 'sale') return 'lived';
      if (p.kind === 'aldea' && L.homes.some(h => h.empty && tx >= h.x && tx < h.x + h.w && ty >= h.y && ty < h.y + h.h)) continue;
      return p.kind === 'aldea' || p.kind === 'faro' || p.hito === 'majada' ? 'lived' : 'kept';
    }
    return null;
  }
  aldeaSlots(cx, cy) { return hamletSlots(cx, cy, (x, y) => !!this.world.natWater(x, y)); }   // (the world's: the places do not change with what is dug)
  // The hamlet whose houses reach this chunk (that of the chunk itself or of a neighbouring one)
  aldeasAround(cx, cy) {
    const out = [];
    for (const [dx, dy] of [[0, 0], ...AROUND]) { const p = this.poi(cx + dx, cy + dy); if (p?.kind === 'aldea') out.push(p); }
    return out;
  }
  // (of those of before, for which trees keep off the whole of its box)
  oldAldeasAround(x, y, m) { return this.aldeasAround(Math.floor(x / CHUNK), Math.floor(y / CHUNK)).some(p => { if (p.form) return false; const [x0, y0, x1, y1] = this.aldea(p).box; return x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m; }); }
  // Does this tile fall in a hamlet's area (its houses and a margin)?
  inAldea(x, y, m) {
    return this.aldeasAround(Math.floor(x / CHUNK), Math.floor(y / CHUNK)).some(p => { const [x0, y0, x1, y1] = this.aldea(p).box; return x > x0 - m && x < x1 + m && y > y0 - m && y < y1 + m; });
  }
  // Place near a point of the world
  poiNear(x, y, r) {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const p = this.poi(cx + dx, cy + dy); if (p && Math.hypot(p.x - x, p.y - y) < r + sizeOf(p)) return p; }
    return null;
  }
  // Is there a place or a hamlet that reaches this rectangle? (scenes.js already enlarges it with what the levelling
  // reaches: here, if what the place takes up touches it, its box or its size, per axis so as not to fall short). The same
  // places padDist looks at, those of the neighbouring chunks
  padNear(x0, y0, x1, y1) {
    for (let cy = Math.floor(y0 / CHUNK) - 1; cy <= Math.floor(y1 / CHUNK) + 1; cy++) for (let cx = Math.floor(x0 / CHUNK) - 1; cx <= Math.floor(x1 / CHUNK) + 1; cx++) {
      const p = this.entry(cx, cy);
      if (!p) continue;
      if (p.kind === 'aldea') { const [a0, b0, a1, b1] = this.aldea(p).box; if (a0 <= x1 && a1 >= x0 && b0 <= y1 && b1 >= y0) return true; }
      else if (!NATURAL.has(p.kind)) { const r = sizeOf(p) || 2; if (Math.max(0, x0 - p.x, p.x - x1) <= r && Math.max(0, y0 - p.y, p.y - y1) <= r) return true; }
    }
    return false;
  }
  // The places there are in a chunk and the eight round it, kept (the ground's height asks for them thousands of times a
  // frame, and there is hardly ever any). While the ground of one has not come yet, not kept: see entry
  nine(cx, cy) {
    const k = cx * 131072 + cy, hit = this.nines.get(k);
    if (hit) return hit;
    const L = [];
    let far = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const p = this.entry(cx + dx, cy + dy); if (p) { L.push(p); if (p.far) far = true; } }
    if (!far) { if (this.nines.size > 4000) this.nines.clear(); this.nines.set(k, L); }
    return L;
  }
  // How far (x, y) is from a place or from the houses of a hamlet (to level the ground to 0: see scenes.js, padK). Only
  // those whose ground is at 0: the hamlets and the places of before
  padDist(x, y) {
    let best = 99;
    for (const p of this.nine(Math.floor(x / CHUNK), Math.floor(y / CHUNK))) {
      if (p.kind === 'aldea') { if (p.z) continue; const [x0, y0, x1, y1] = this.aldea(p).box, ex = Math.max(0, x0 - x, x - x1), ey = Math.max(0, y0 - y, y - y1); best = Math.min(best, Math.hypot(ex, ey)); }
      else if (!p.z && !NATURAL.has(p.kind) && p.hito !== 'puente') best = Math.min(best, Math.max(0, Math.hypot(x - p.x, y - p.y) - (sizeOf(p) || 2)));
    }
    return best;
  }
  // The ground (h, as it is) next to the places that stand at their own height (p.z): flat there, and back to its own
  // height round them. curve(d): from 0 (flat) to 1 (as it is), at d from the place (scenes.js)
  padTo(x, y, h, curve) {
    for (const p of this.nine(Math.floor(x / CHUNK), Math.floor(y / CHUNK))) {
      if (p && p.z && !NATURAL.has(p.kind) && p.hito !== 'roble') { const k = curve(Math.max(0, Math.hypot(x - p.x, y - p.y) - (sizeOf(p) || 2))); if (k < 1) h = p.z + (h - p.z) * k; }
    }
    return h;
  }
  // The great tree of that chunk, for far off (world3d.js: the card of a tree of its kind, as big as it is), or null
  farTree(cx, cy) {
    const p = this.poi(cx, cy);
    if (!p?.form || (p.kind !== 'arbol' && p.hito !== 'roble')) return null;
    const o = this.planOf(p)?.nature[0];
    if (!o) return null;
    return o.far ||= { kind: o.wild === 'greatPine' ? 'pine' : 'oak', x: o.x, y: o.y, age: 1, pine: 'stone', key: `pf:${p.key}`, farK: (o.wild === 'greatPine' ? 1.45 : 1.75) * o.k, farW: o.wild === 'greatPine' ? 1.5 : 1.35 };
  }
  hides(o) {
    if (!o.kind) return false;
    if (this.oldAldeasAround(o.x, o.y, 1.5)) return true;
    // (a place of now: no tree on its tiles; and none round what is small)
    const F = this.formedAround(Math.floor(o.x / CHUNK), Math.floor(o.y / CHUNK));
    for (const q of F) { if (this.planOf(q)?.clear.has(Math.floor(o.x), Math.floor(o.y)) || (q.kind !== 'aldea' && Math.hypot(o.x - q.x, o.y - q.y) < sizeOf(q) + 0.5)) return true; }
    const p = this.entry(Math.floor(o.x / CHUNK), Math.floor(o.y / CHUNK));
    // (entry: the clearing where ruins were has no trees either: something is built there)
    return !!p && !p.form && p.kind !== 'aldea' && Math.hypot(o.x - p.x, o.y - p.y) < SIZE[p.kind] + 1.5;
  }
  blocks(tx, ty) {
    const p = this.poi(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK));
    if (p?.form && p.kind !== 'aldea') return p.hito === 'puente' ? this.deckAt(tx + 0.5, ty + 0.5) !== null : Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y) < Math.min(8, sizeOf(p)) + 0.5 || !!this.planOf(p)?.clear.has(tx, ty);
    return !!p && p.kind !== 'aldea' && Math.hypot(tx + 0.5 - p.x, ty + 0.5 - p.y) < SIZE[p.kind] + 1;   // (one can build in the hamlets: their houses can also be taken apart)
  }
  // The houses of a hamlet: two or three piece plans (like the village's) around a square, where the
  // merchant is. They reach the neighbouring chunks. box: what they take up [x0, y0, x1, y1].
  aldea(p) {
    if (p.form) return this.planOf(p);
    let a = this.aldeas.get(p.key);
    if (!a) {
      const all = { placed: {}, floor: {}, roof: {} }, cx = Math.floor(p.x), cy = Math.floor(p.y), box = [Infinity, Infinity, -Infinity, -Infinity];
      const roofs = ['tejado_azul', 'tejado_gris', 'tejado_verde'];
      for (const [i, [dx, dy]] of this.aldeaSlots(Math.floor(p.x / CHUNK), Math.floor(p.y / CHUNK)).entries()) {
        const roof = roofs[i];
        const x0 = cx + dx, y0 = cy + dy, { w, h } = houseSize(false), bp = houseBlueprint({ x0, y0, roof, furnish: 'npc' });
        for (const layer of ['placed', 'floor', 'roof']) Object.assign(all[layer], bp[layer]);
        box[0] = Math.min(box[0], x0); box[1] = Math.min(box[1], y0); box[2] = Math.max(box[2], x0 + w); box[3] = Math.max(box[3], y0 + h);
      }
      a = { all, box, chunks: byChunk(all, CHUNK) };
      this.aldeas.set(p.key, a);
    }
    return a;
  }
  // A hamlet's fixed piece on a tile (for doors, fences, roofs and placing things)
  // For the maps (ui/mapoverlay.js, ui/sattiles.js), of the discovered places only: the pieces of the hamlets in the chunk of
  // key k ("cx,cy"), or undefined; and the boxes [x0, y0, x1, y1] round a chunk where places keep the trees away (hides)
  builtIn(k) {
    if (this.foundN !== this.found.size) {
      this.foundN = this.found.size;
      this.foundBuilt = new Map(); this.foundBoxes = [];
      for (const p of this.knownPlaces()) {
        if (p.kind !== 'aldea') { const r = Math.min(9, sizeOf(p)) + (p.form ? 0.5 : 1.5), L = this.planOf(p); this.foundBoxes.push([p.x - r, p.y - r, p.x + r, p.y + r]); if (L) for (const [c, v] of Object.entries(L.chunks)) this.foundBuilt.set(c, v); continue; }
        const a = this.aldea(p), [x0, y0, x1, y1] = a.box;
        this.foundBoxes.push([x0 - 1.5, y0 - 1.5, x1 + 1.5, y1 + 1.5]);
        for (const [c, v] of Object.entries(a.chunks)) this.foundBuilt.set(c, v);
      }
    }
    return this.foundBuilt.get(k);
  }
  clearings(cx, cy) {
    this.builtIn('');
    const x0 = (cx - 1) * CHUNK, y0 = (cy - 1) * CHUNK, d = CHUNK * 3;
    return this.foundBoxes.filter(b => b[2] > x0 && b[0] < x0 + d && b[3] > y0 && b[1] < y0 + d);
  }
  baseAt(layer, tx, ty) {
    const cx = Math.floor(tx / CHUNK), cy = Math.floor(ty / CHUNK);
    for (const [dx, dy] of NINE) {
      const p = this.poi(cx + dx, cy + dy);
      if (!p || (!p.form && p.kind !== 'aldea')) continue;
      const v = p.form ? this.planOf(p)?.[layer]?.[`${tx},${ty}`] : this.aldea(p).all[layer]?.[`${tx},${ty}`];
      if (v) return v;
    }
    return undefined;
  }

  addContent(cx, cy, d, out) {
    // The houses of the hamlets that reach this chunk; their windows give light by themselves
    for (const q of this.aldeasAround(cx, cy)) if (!q.form) { const a = this.aldea(q).chunks[`${cx},${cy}`]; if (a) this.world.addBuilt(a, out, true); }
    for (const q of this.formedAround(cx, cy)) this.addFormed(q, cx, cy, d, out);
    const p = this.poi(cx, cy);
    if (!p || p.kind === 'aldea' || (p.form && !SOLID3.has(p.kind))) return;
    const opened = d?.opened?.[p.key];
    // All the places take 3×3 whole tiles around their own (the centre is a tile)
    if (p.kind === 'cueva') {
      out.objects.push({ x: p.x, y: p.y, poi: p, fx: [p.x - 1.5, p.x + 1.5], fy: [p.y - 1.5, p.y + 1.5] });
      out.colliders.push({ x0: p.x - 1.5, y0: p.y - 1.5, x1: p.x + 1.5, y1: p.y + 0.5 });
      return;
    }
    if (p.kind === 'faro') {
      out.objects.push({ x: p.x, y: p.y, poi: p, fx: [p.x - 1.5, p.x + 1.5], fy: [p.y - 1.5, p.y + 1.5] });
      out.colliders.push(...lighthouseColliders(p.x, p.y, p.key));
      if (p.lit !== false) out.lights.push({ x: p.x, y: p.y, z: 160, r: 120 });
      return;
    }
    // Camp, tower, ship and temple: the site and a chest beside it (except the temple, which keeps its treasure inside)
    const half = p.kind === 'torre' ? TOWER.R : 1.5;
    out.objects.push({ x: p.x, y: p.y, poi: p, fx: [p.x - half, p.x + half], fy: [p.y - half, p.y + half] });
    if (p.kind === 'torre') out.colliders.push(...towerColliders(p.x, p.y, { h: p.h, yaw: p.yaw, key: p.key }));   // (one goes in and climbs up inside: see world/tower.js)
    else if (p.kind === 'campamento') { out.colliders.push({ x0: p.x - 1.5, y0: p.y - 1.5, x1: p.x + 0.5, y1: p.y + 0.5 }); out.colliders.push({ x: p.x + 1, y: p.y + 1, r: 0.4 }); }
    else out.colliders.push({ x0: p.x - 1.4, y0: p.y - 1.4, x1: p.x + 1.4, y1: p.y + 1.4 });
    if (p.kind === 'campamento') out.lights.push({ x: p.x + 1, y: p.y + 1, z: 6, r: 60 });
    // (the watchman's chest, up on the terrace; that of a tower of before, where it was)
    if (p.kind === 'torre' && p.h) {
      const c = chestSpot(p);
      out.objects.push({ x: c.x, y: c.y, yaw: c.yaw, up: c.z, treasure: p, tile: [Math.floor(c.x), Math.floor(c.y)], open: !!opened });
      out.colliders.push({ x: c.x, y: c.y, r: 0.35, zmin: c.z - 1 });
    } else if (p.kind !== 'templo') {
      const at = [Math.floor(p.x) + (p.kind === 'torre' ? 5 : 2), Math.floor(p.y)];   // the tile beside it, to the right of the place (of the tower, outside)
      out.objects.push({ x: at[0] + 0.5, y: at[1] + 0.5, treasure: p, tile: at, open: !!opened });
      out.colliders.push({ x: at[0] + 0.5, y: at[1] + 0.5, r: 0.35 });
    }
  }

  // The pieces and the things of a place of now that fall in this chunk
  addFormed(p, cx, cy, d, out) {
    const L = this.planOf(p);
    if (!L) return;
    const k = `${cx},${cy}`, a = L.chunks[k], list = L.objs.get(k);
    // (a camp where a traveller of the roads sleeps tonight: its fire lit and its tent shut; in the morning, cold ashes: travellers.js)
    const camp = p.kind === 'campamento' && !this.deserted(p) ? this.game.travellers?.campState(p) || 0 : 0;
    if (a) this.world.addBuilt(a, out, true);
    for (const o of list || []) {
      if (o.treasure) { out.objects.push({ ...o, treasure: p, open: !!this.world.delta(Math.floor(p.x / CHUNK), Math.floor(p.y / CHUNK))?.opened?.[p.key] }); out.colliders.push({ x: o.x, y: o.y, r: 0.35 }); continue; }
      if (o.wild) {
        out.objects.push(o);
        if (o.wild === 'tor' || o.wild === 'snowTor') for (const q of torParts(o)) { const top = q.h + q.sy * 0.82; if (q.sx > 0.7 * (o.k || 1)) out.colliders.push({ x: o.x + q.x, y: o.y + q.y, r: Math.min(q.sx, q.sz) * 0.86, top }); else out.colliders.push({ x: o.x + q.x, y: o.y + q.y, r: Math.min(q.sx, q.sz) * 0.7, top: q.h + q.sy * 0.7 }); }
        else out.colliders.push({ x: o.x, y: o.y, r: greatR({ kind: o.wild, k: o.k }) });
        continue;
      }
      // (a fire that somebody has lit; and what a lit fire is for the cold: body.js)
      if (o.fireId) {
        // (lit by somebody: its tile drawn again when it burns out, as a fire of a scene: world/scenes.js fireWake)
        const end = this.fireEnd(o.fireId, p), burns = end > Date.now();
        if (burns) this.world.fireWake(Math.floor(o.x), Math.floor(o.y), end);
        const lit = burns || o.decor.includes(':lit') || camp === 1, m = lit ? o.decor.replace(/:(laid|cold)/, ':lit') : camp === 2 ? o.decor.replace(':laid', ':cold') : o.decor;
        out.objects.push({ ...o, decor: m, key: `${o.key}:${lit ? 1 : camp === 2 ? 2 : 0}`, glow: lit ? FIRE_GLOW : null });
        if (lit) out.lights.push({ x: o.x, y: o.y, z: 6, r: 60 });
      } else if (o.decor.startsWith('signpost')) { const m = this.postOf(p, o); out.objects.push(m ? { ...o, decor: m } : o); }
      else if (camp === 1 && o.decor.startsWith('tent:')) out.objects.push({ ...o, decor: o.decor.replace(':open', ':shut'), key: `${o.key}:shut` });
      else if (o.decor.startsWith('crop:') && this.reaped(p, o)) continue;   // (taken: the bare tilled earth stays, reap)
      else if (o.decor === 'comedero') { const f = this.fed(p, o); out.objects.push({ ...o, decor: f ? 'comedero:2' : 'comedero:0', key: `${o.key}:${f ? 1 : 0}` }); }   // (empty but for a few strands, till somebody fills it: feed)
      else out.objects.push(o);
      if (o.walk) continue;
      const m = o.decor, local = solidsOf(m);
      // (a house of rock is not one box: its parts)
      const parts = /^(mine_mouth|sawpit|spring|bell_frame)/.test(m) ? placeBoxes(local.filter(b => b[1] < 1.2), o.x, o.y, o.yaw) : [o.box];
      for (const s of parts) { out.colliders.push({ ...bounds(s), obb: s, free: true }); out.solids.push({ ...s, y0: s.y0 ?? 0, y1: s.y1 ?? 2 }); }
    }
    for (const q of L.decks) if (Math.floor(q.x / CHUNK) === cx && Math.floor(q.y / CHUNK) === cy) for (const c of deckColliders(q)) out.colliders.push({ ...c, free: true });
  }
  // The signpost of a hamlet (or of the council's oak), with the names of where its roads go: its model, or null (no road comes)
  postOf(p, o) {
    if (!this.world.gen.roads || (p.kind !== 'aldea' && p.hito !== 'roble') || o.decor === 'signpost:180') return null;
    const C = (this.posts ||= new Map()), k = `${o.key}:${getLang()}`;
    let m = C.get(k);
    if (m === undefined) { const a = this.roadside.placePost(p); C.set(k, (m = a ? this.roadside.model(a, o.yaw) : null)); }
    return m;
  }
  // Is this fire of a place (its key, '#' and its number) burning? Lit by somebody, for a while: d.fire of the place's chunk
  fireLit(id, p) { return this.fireEnd(id, p) > Date.now(); }
  // What the houses have inside since 2026-12 (world/rooms.js) put in this world, once, by the game that runs it: nothing of it
  // in a house where somebody put, took or left anything. The village's houses at once, then a place a frame (each may have
  // to be planned), those with something done near them; then the world's mark, and never again
  roomsIn() {
    const w = this.world, D = this.game.gather?.drops;
    if (this.roomsDone === w || (!ART_OLD && this.unsettled)) return;
    if (roomsSettled(w)) { this.roomsDone = w; this.roomsLeft = null; return; }
    if (!this.roomsLeft || this.roomsLeft.w !== w) {
      for (const [id, h] of Object.entries(HOUSES)) if (houseStands(h)) keepOut(w, { x0: h.x0, y0: h.y0, x1: h.x1 - 1, y1: h.y1 - 1, tiles: Object.keys(villageRoom(id, h.x0, h.y0)) }, D);
      const chunks = new Set();
      for (const [k, d] of w.deltas) if (/^-?\d+,-?\d+$/.test(k) && chunkTouched(d)) chunks.add(k);
      for (const o of D || []) if (o.scene === w) chunks.add(`${wrapIndex(Math.floor(o.x / CHUNK), CHUNK)},${Math.floor(o.y / CHUNK)}`);
      this.roomsLeft = { w, list: [...chunks], seen: new Set() };
    }
    const Q = this.roomsLeft;
    for (let n = 0; n < 40 && Q.list.length; n++) {
      const [cx, cy] = Q.list[Q.list.length - 1].split(',').map(Number), q = this.formedAround(cx, cy).find(o => !Q.seen.has(o.key) && (o.kind === 'aldea' || o.kind === 'faro' || o.hito === 'majada'));
      if (!q) { Q.list.pop(); continue; }
      Q.seen.add(q.key);
      for (const r of this.planOf(q)?.rooms || []) keepOut(w, r, D);
      return;
    }
    if (!Q.list.length) { markRooms(w); this.roomsDone = w; this.roomsLeft = null; }
  }
  // …and until when (Date.now ms; 0, never lit)
  fireEnd(id, p) { const v = this.world.delta(Math.floor(p.x / CHUNK), Math.floor(p.y / CHUNK))?.fire?.[id]; return typeof v === 'number' ? v : 0; }
  lightFire(o, p) {
    const g = this.game, cx = Math.floor(p.x / CHUNK), cy = Math.floor(p.y / CHUNK);
    g.lightFire(() => { const d = this.world.delta(cx, cy, true); (d.fire ||= {})[o.fireId] = Date.now() + FIRE_MS.campfire; const ox = Math.floor(o.x / CHUNK), oy = Math.floor(o.y / CHUNK); this.world.delta(ox, oy, true); this.world.touch(ox, oy); this.world.touch(cx, cy); });   // (the fire's own chunk may have no delta yet: touch needs one)
  }

  update(dt) {
    const g = this.game, p = g.player, L = g.live;
    if (!OLD && (!L?.joined || L.role === 'host')) { if (!this.places1) this.settle(); else if (!ART_OLD && this.unsettled) this.resettle(); else if (this.places1.b === undefined) this.bridgeSettle(); if (ROOMS_ON && this.places1) this.roomsIn(); }
    if (L?.joined && L.guest) this.tellHost();
    if (g.scene !== this.world) return;
    // (the cells ahead, one at a time, so that none has to be worked out when the land is made)
    this.warmRoads(p);
    if (this.places1 && !(g.time - this.warmAt < WARM_EVERY)) { this.warmAt = g.time; if (!this.sites.warm(p.x, p.y, WARM_R) && !this.warmMore(p)) this.warmAt = g.time + 1; }
    this.look.update();
    updateResidents(this, Math.min(0.1, dt || 0));
    if (this.traders.size) this.tendTraders(Math.min(0.1, dt || 0));
    const near = this.poiNear(p.x, p.y, 12);
    if (near && !this.known(near)) {
      const again = this.oldFound.delete(near.key);
      this.found.add(near.key);
      if (again) this.found = new Set(this.found);   // (the maps count them: ui/blips.js)
      this.foundAt[near.key] = g.days?.realDay ?? Math.floor(Date.now() / 86400000);
      this.foundN = -1;
      // (the big places, a message in the middle; the rest, a line of the feed)
      const title = this.title(near), line = t('feed.discovered', { place: title });
      if (BIG_PLACES.has(near.kind)) hud.big({ title, sub: t('big.discovered'), kind: 'place', line }); else hud.toast(line, 'place');
      g.stats?.add('lugares', 1);
      this.look.visited(near);
      g.skills?.gain('explore', near.kind === 'aldea' ? 60 : 25);
    }
  }
  // The roads ahead: worked out in the ground worker (terrain.js askMap) and handed over; here, only their graph, a node at a time
  warmRoads(p) {
    const g = this.game, R = this.world.gen.roads, W = (this.roadsWarm ||= { at: 0, x: 1e9, y: 0, asked: false });
    if (!R || g.time - W.at < WARM_EVERY) return;
    W.at = g.time;
    if (W.asked) return;
    if (W.roads === R && Math.hypot(dxOf(p.x, W.x), p.y - W.y) < 90) { if (!W.done) W.done = !R.warm(W.x, W.y, ROADS_R, false); return; }
    const T = g.view3d?.terrain, x = p.x, y = p.y, done = () => { W.asked = W.done = false; W.roads = R; W.x = x; W.y = y; };
    if (!T?.workers?.length || T.gen !== this.world.gen) { if (!R.warm(x, y, ROADS_R)) done(); return; }
    W.asked = !!T.askMap('lines', this.world.gen, Math.floor(x / CHUNK), Math.floor(y / CHUNK), -1e6 + 8, { x, y, r: ROADS_R, have: [...R.lines.keys()] }, m => { W.asked = false; if (this.world?.gen.roads !== R || !m?.list) return; R.adopt(m.list, m.cells); done(); });
  }
  // Are the roads within r of (x, y) all known here (warmRoads: worked out, or handed over by the ground worker), so that onRoad
  // there works nothing out on this thread? (what waits for them: dells.js, mesas.js) With no roads, once it is known there are none
  roadsKnown(x, y, r) {
    const R = this.world?.gen?.roads, W = this.roadsWarm;
    if (!R) return OLD || NO_ROADS || !!this.places1;
    if (W && W.roads === R && W.done && Math.hypot(dxOf(x, W.x), y - W.y) + r <= ROADS_R) return true;
    const F = this.roadsFar;   // (and those worked out far from the player, for an open map: warmFar)
    if (F && F.roads === R) for (const c of F.known) if (Math.hypot(dxOf(x, c.x), y - c.y) + r <= ROADS_R) return true;
    return false;
  }
  // (reliefmap.js, with a map open) The roads round (x, y), far from the player, known too: the same as warmRoads, one circle at a
  // time, its lines from the ground worker and the rest here, FAR_MS at most in a call. true if something was worked out on this thread
  warmFar(x, y) {
    const R = this.world?.gen?.roads, F = (this.roadsFar ||= { roads: null, known: [], cur: null }), now = performance.now();
    if (!R) return false;
    if (F.roads !== R) { F.roads = R; F.known.length = 0; F.cur = null; }
    let c = F.cur;
    if (c && !c.got && !c.local && now - c.at > 20000) c = F.cur = null;   // (its answer lost)
    if (!c) {
      const T = this.game.view3d?.terrain, gen = this.world.gen;
      c = F.cur = { x: wrapX(x), y, at: now, got: false, local: !T?.workers?.length || T.gen !== gen };
      if (!c.local) c.local = !T.askMap('lines', gen, Math.floor(c.x / CHUNK), Math.floor(y / CHUNK), -5e5 + 1, { x: c.x, y, r: ROADS_R, have: [...R.lines.keys()] }, m => {
        if (F.cur !== c) return;
        if (this.world?.gen.roads !== R || !m?.list) { F.cur = null; return; }
        R.adopt(m.list, m.cells); c.got = true;
      });
      return true;
    }
    if (!c.got && !c.local) return false;
    do {
      if (!(c.got ? this.sites?.warm(c.x, c.y, ROADS_R) || R.warm(c.x, c.y, ROADS_R, false) : R.warm(c.x, c.y, ROADS_R))) {
        if (!c.got) { c.got = true; return true; }
        F.known.push(c); F.cur = null;
        if (F.known.length > FAR_N) F.known.shift();   // (roads.js keeps so many lines)
        return true;
      }
    } while (performance.now() - now < FAR_MS);
    return true;
  }
  // (and then the landmarks, and what the hamlets ahead are laid out like: one thing at a time) false: nothing left to do
  warmMore(p) {
    if (this.places1?.r !== FORM) return false;
    if (!this.sites.hitos) { if (this.sites.hunt()) { this.version++; this.roadside.clear(); this.posts?.clear(); this.cache.clear(); this.nines.clear(); this.plans.clear(); this.lvls?.clear(); this.described?.clear(); this.foundN = -1; const w = this.world; if (w?.merged) { w.merged.clear(); w.touches++; } } return true; }
    for (const s of this.sites.near(p.x, p.y, 420, ['aldea', 'templo', 'faro'])) { const q = this.poiOf(s.key); if (q?.form && q.kind === s.kind && !this.plans.has(q.key)) { this.planOf(q); return true; } }
    // (and those the hamlet you are by may deal with, so that its stall opens at once: hamlettrade.js dealsOf)
    const H = TRADE_ON ? this.hamletNear(p.x, p.y, 60) : null;
    if (H?.form && H.kind === 'aldea') for (const s of this.sites.near(H.x, H.y, LINK_R, ['aldea'])) { const q = this.poiOf(s.key); if (q?.form && q.kind === 'aldea' && !this.plans.has(q.key)) { this.planOf(q); return true; } }
    return false;
  }
  entities(scene) {
    if (scene !== this.world) return null;
    const p = this.game.player, poi = this.hamletNear(p.x, p.y, 25);
    if (poi?.form && (poi.kind === 'faro' || poi.hito === 'majada')) { const F = residentsOf(this, poi); return F ? F.filter(q => q.here) : null; }
    if (poi?.kind !== 'aldea') return null;
    if (!this.traders.has(poi.key)) {
      const r = k => ihash(poi.id, k, 1);
      const look = { sex: r(1) < 0.5 ? 'chico' : 'chica', skin: ['#f6c9a0', '#c98a5a', '#8a5234', '#e8b07a'][Math.floor(r(2) * 4)], hair: ['#2a1e1e', '#a8442a', '#e8c060', '#f0e6c8'][Math.floor(r(3) * 4)], eyes: '#3a2a1e', cloth: ['#b84a8a', '#2e8a8a', '#d8742a'][Math.floor(r(4) * 3)], pants: '#3a3a3a', hairStyle: ['corto', 'largo', 'mono'][Math.floor(r(5) * 3)], outfit: 'larga' };
      const L = this.planOf(poi), at = L ? L.shop?.post || L.trader : [poi.x, poi.y];   // (shop: behind the counter of the hamlet's smithy, yard or barn, world/hamlets.js)
      // (fid: their key in a fist fight and among the dead, as a resident's: brawl.js, deaths.js; post: their place at the stall)
      // (common: «the trader» is no name of their own, brawl.js murdered; place: their hamlet, whose memory of you they share, reputation.js hamlets)
      this.traders.set(poi.key, Object.assign(new Person({ x: at[0], y: at[1], look }), { name: t('place.trader.name'), common: true, fid: `hf:${poi.key}:t`, post: [at[0], at[1]], place: poi.key, hold: 0 }));
    }
    const who = this.traders.get(poi.key), folk = poi.form ? residentsOf(this, poi) : null, list = who.hidden ? [] : [who];
    return folk ? [...list, ...folk.filter(q => q.here)] : list;
  }
  // Somebody of the hamlets (a resident or a trader) by their fid, if this game has made them: whom another player greeted (social.js heard)
  folkById(fid) {
    for (const l of this.folk?.values() || []) for (const e of l || []) if (e.fid === fid) return e;
    for (const e of this.traders.values()) if (e.fid === fid) return e;
    return null;
  }
  // The trader of a hamlet, if there is anybody to trade with: at the stall, not dead of somebody's fists (deaths.js), nor
  // lying on the ground or run off from a fight (brawl.js)
  // A hamlet's trader: the shop, or (coach.js) the stagecoach back to the village
  traderAct(poi) { const C = this.game.coach; if (C) C.trader(poi, () => this.openShop(poi)); else this.openShop(poi); }
  // Near enough to trade: by the trader, or (a hamlet's shop) at the front of its counter, across which they serve
  atTrader(poi, who, p) { if (Math.hypot(p.x - who.x, p.y - who.y) < 1.6) return true; const c = this.planOf(poi)?.shop?.counter; return !!c && Math.hypot(dxOf(p.x, c[0]), p.y - c[1]) < 1.2; }
  traderOf(poi) { const who = this.traders.get(poi.key); return who && !who.hidden && !who.down && !this.game.brawl?.holds(who.fid) && Math.hypot(who.x - who.post[0], who.y - who.post[1]) < 0.6 ? who : null; }
  // The traders, each at their stall. In a fist fight brawl.js moves them (and their body, dead of one, while it lies); dead,
  // nobody is at the stall until the next day (deaths.js); left off their place by a fight, they walk back to it
  tendTraders(dt) {
    const g = this.game, p = g.player, D = g.deaths?.any() ? g.deaths : null;
    for (const who of this.traders.values()) {
      if (g.brawl?.drive(who, dt)) continue;
      if (D?.gone(who.fid)) { who.hidden = who.dead = true; who.down = null; who.fight = false; who.vx = who.vy = 0; continue; }
      const [x, y] = who.post, dx = x - who.x, dy = y - who.y, d = Math.hypot(dx, dy), step = TRADER_WALK * dt;
      if (who.dead || who.hidden) { who.dead = who.hidden = false; who.x = x; who.y = y; }   // (back, or never written by whoever runs the world: as they were)
      else if (d > 0.02 && d > step && Math.hypot(dxOf(who.x, p.x), who.y - p.y) < 70) { who.vx = dx / d * TRADER_WALK; who.vy = dy / d * TRADER_WALK; who.x += who.vx * dt; who.y += who.vy * dt; who.step += step * 3.2; who.faceTo(dx, dy); continue; }
      else if (d > 0) { who.x = x; who.y = y; }
      else {   // (at the stall: turned to answer somebody a moment, social.js reply, and back to how they stood)
        if (who.hold > 0 && (who.hold -= dt) <= 0) { if (who.faceOld) who.faceTo(...who.faceOld); else { delete who.dir; who.view = 'front'; who.flip = false; } who.faceOld = null; }
        continue;
      }
      who.hold = 0; who.vx = who.vy = 0; delete who.dir; who.view = 'front'; who.flip = false;   // (at the stall, looking as they did)
    }
  }
  // What a hamlet's trader sells: by its trade (the farmers', what the trader always had)
  shopOf(poi) { const sp = poi.form && this.planOf(poi)?.specialty; return sp && sp !== 'farmers' ? `hamlet_${sp}` : 'viajero'; }
  openShop(poi) {
    // (by region: hunted, as this hamlet hears of it, they will not trade with you; law.js)
    if (this.game.law?.refusesAt?.(poi.key)) { hud.toast(t('law.refused_far'), 'warn'); Audio.error(); return; }
    // (each hamlet has its own prices, 15 % up or down)
    // (and, hamletlife.js, its own goods cheaper, what it lacks paid more, and its market day: sp, its trade)
    this.shopK = { id: this.shopOf(poi), k: poi.form ? 0.85 + ihash(poi.id, 41, 7177) * 0.3 : 1, sp: LIVELY && poi.form ? this.planOf(poi)?.specialty || null : null, poi };
    this.game.onShop?.(this.shopK.id);
  }
  // The price factor of the shop that is open (ui/shop.js): of item, if given, what it sells cheaper or on its market day (and,
  // hamlettrade.js, by its stock today)
  // (Rosa's: the goods the hamlets send the village, a little by the village's stock of them; hamlettrade.js villageStock)
  shopFactor(id, item) { if (id === 'rosa') return item ? villageItemBuyK(item, this.game.days?.realDay) : 1; const K = this.shopK; return K?.id !== id ? 1 : K.sp && item ? K.k * buyK(K.sp, item, marketOn(K.poi, this.game.days), K.poi, this.game.days?.realDay) : K.k; }
  // …and on what it buys from you: what it lacks, and on its market day (1: as before)
  sellFactor(id, item) { if (id === 'rosa') return item ? villageItemSellK(item, this.game.days?.realDay) : 1; const K = this.shopK; return K?.id === id && K.sp && item ? sellK(K.sp, item, marketOn(K.poi, this.game.days), K.poi, this.game.days?.realDay) : 1; }
  // The line under its shop: what is cheap there, what it wants and its market ('' none)
  shopNote(id) { const K = this.shopK; return K?.id === id && K.sp ? lifeNote(K.sp, K.poi, this.game.days) : ''; }

  // The lighthouses people have built near (x, y): up to the gallery (or down), and the lamp
  ownLights(p, r) {
    const out = [], w = this.world;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) for (const q of w.towersIn(Math.floor(p.x / CHUNK) + dx, Math.floor(p.y / CHUNK) + dy)) if (q.light && Math.hypot(p.x - q.x, p.y - q.y) < r) out.push(q);
    return out;
  }
  ownLightAction(q) {
    const act = this.lighthouseAction(q), w = this.world, [m, n] = FIRE_FUEL.lighthouse;
    if (!w.fireAt(q.tx, q.ty)) act.alt = { text: t('lighthouse.lamp', { n, item: ITEMS[m].name.toLowerCase() }), run: () => this.game.lightFire(() => { const d = w.delta(Math.floor(q.tx / CHUNK), Math.floor(q.ty / CHUNK), true); (d.fire ||= {})[`${q.tx},${q.ty}`] = Date.now() + FIRE_MS.lighthouse; w.touchAround(q.tx, q.ty); }, m, n) };
    return act;
  }
  // The hamlet (or any other place with people) near (x, y), or whatever place there is
  hamletNear(x, y, r) {
    const cx = Math.floor(x / CHUNK), cy = Math.floor(y / CHUNK);
    let other = null;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const p = this.poi(cx + dx, cy + dy); if (!p || Math.hypot(p.x - x, p.y - y) >= r + (p.form && p.kind === 'aldea' ? 24 : sizeOf(p))) continue; if (p.kind === 'aldea') return p; other ||= p; }
    return other;
  }
  // A crop of a place taken (d.reaped of the place's chunk, by its key: the day): it grows again in REGROW days
  reapRec(poi, create = false) { return this.world.delta(Math.floor(poi.x / CHUNK), Math.floor(poi.y / CHUNK), create); }
  reaped(poi, o, days = REGROW) { const day = this.reapRec(poi)?.reaped?.[`${poi.key}|${o.key}`]; return day !== undefined && this.game.days.dayIndex - day < days; }
  reap(poi, o, id, [lo, hi, days] = [1, 2, REGROW]) {
    const g = this.game, d = this.reapRec(poi, true), n = lo + Math.floor(ihash(Math.floor(o.x), Math.floor(o.y), g.days.dayIndex) * (hi - lo + 1));
    if (this.reaped(poi, o, days)) return;
    (d.reaped ||= {})[`${poi.key}|${o.key}`] = g.days.dayIndex;
    g.bend?.();   // (down to it: game.js bend)
    const left = g.inv.add(id, n);
    if (left) g.gather.throwOut(id, left);
    g.gather.float(`+${n} ${ITEMS[id].name}`, '#fff3c0');
    Audio.blip();
    this.world.delta(Math.floor(o.x / CHUNK), Math.floor(o.y / CHUNK), true);   // (its chunk drawn again without it)
    this.world.touch(Math.floor(o.x / CHUNK), Math.floor(o.y / CHUNK));
    g.onSave?.();
    // (somebody of the place a few steps off sees it)
    const who = (residentsOf(this, poi) || []).find(q => q.here && !q.down && !q.asleep && Math.hypot(q.x - o.x, q.y - o.y) < 12);   // (not lying knocked out or dead: brawl.js)
    if (who) g.gather.float(t('place.crop.seen', { name: who.name }), '#ffb0a0');
  }
  // Is the tile (tx, ty) a piece of a place of now (a hamlet's, the majada's)? Their lamps are lit and put out by anybody (game.js)
  placeTile(tx, ty) {
    for (const q of this.formedAround(Math.floor(tx / CHUNK), Math.floor(ty / CHUNK))) if (this.planOf(q)?.placed?.[`${tx},${ty}`]) return true;
    return false;
  }
  // A place's feeder filled with hay (d.fed of the place's chunk, by its key: the day): full for FEED_DAYS. Filling it is
  // thanked: the reputation, once a day, and whoever of the place is near says so
  fed(poi, o) { const day = this.reapRec(poi)?.fed?.[`${poi.key}|${o.key}`]; return day !== undefined && this.game.days.dayIndex - day < FEED_DAYS; }
  feed(poi, o) {
    const g = this.game;
    if (this.fed(poi, o)) return;
    if (g.gamemode === 'survival' && g.inv.count('heno') < FEED_HAY) { g.gather.float(t('place.feed.need', { n: FEED_HAY }), '#ffb0a0'); Audio.error(); return; }
    if (g.gamemode === 'survival') g.inv.remove('heno', FEED_HAY);
    const d = this.reapRec(poi, true), today = g.days.dayIndex, fed = (d.fed ||= {});
    const first = !Object.entries(fed).some(([k, v]) => k.startsWith(`${poi.key}|`) && v === today);   // (the thanks, once a day for the place)
    fed[`${poi.key}|${o.key}`] = today;
    Audio.place();
    this.world.delta(Math.floor(o.x / CHUNK), Math.floor(o.y / CHUNK), true);
    this.world.touch(Math.floor(o.x / CHUNK), Math.floor(o.y / CHUNK));
    if (first) g.rep?.change(FEED_REP, 'feed');
    const who = (residentsOf(this, poi) || []).find(q => q.here && !q.down && !q.asleep && Math.hypot(q.x - o.x, q.y - o.y) < 14);
    g.gather.float(who ? t('place.feed.thanks', { name: who.name }) : t('place.feed.done'), '#bdf0a0');
    g.onSave?.();
  }
  // Where one would sit on the edge of a jetty d (a place's or one built), from p standing on it: the nearest of its far end and
  // its two sides that has water under the legs, with the hip EDGE_IN from it, facing out; or null (not on it, or too far)
  // (boats: [[x, y]] moored by it, none under the legs)
  jettyEdge(p, d, boats = null) {
    if (!d || d.kind !== 'jetty') return null;
    const s = Math.sin(d.yaw), c = Math.cos(d.yaw), dx = p.x - d.x, dy = p.y - d.y, z = dx * s + dy * c, u = dx * c - dy * s;
    if (Math.abs(u) > 0.97 || z < -0.55 || z > d.L - 0.36) return null;
    const cl = (v, a, b) => Math.max(a, Math.min(b, v)), W = 0.97 - EDGE_IN, far = d.L - 0.36 - EDGE_IN;
    // (local u, z of the spot and the way it faces, local too)
    const spots = [[cl(u, -0.6, 0.6), far, 0, 1], [W, cl(z, 1.5, far - 0.4), 1, 0], [-W, cl(z, 1.5, far - 0.4), -1, 0]];
    let best = null;
    for (const [su, sz, fu, fz] of spots) {
      const r = Math.hypot(su - u, sz - z);
      if (r > EDGE_NEAR || (best && r >= best.r)) continue;
      const x = d.x + su * c + sz * s, y = d.y - su * s + sz * c, wx = fu * c + fz * s, wy = -fu * s + fz * c;
      if (!this.world.natWater(x + wx * 0.6, y + wy * 0.6) || boats?.some(b => Math.hypot(b[0] - x - wx * 0.6, b[1] - y - wy * 0.6) < 1.5)) continue;
      best = { r, x, y, yaw: Math.atan2(wx, wy) };
    }
    return best;
  }
  edgeAct(e) { return { x: e.x, y: e.y, hx: 0.45, hy: 0.45, h: 0.5, lift: JETTY_Y + waterLift(e.x, e.y), act: () => ({ text: t('place.jetty.sit'), run: () => this.game.rest.edge(e.x, e.y, e.yaw) }) }; }
  // The edge of a jetty one has built, under p (game.js aim and E): its act, or null
  builtEdge(p) { const d = this.world.deckOf?.(Math.floor(p.x), Math.floor(p.y)), e = d && this.jettyEdge(p, d); return e ? this.edgeAct(e) : null; }
  // Is there a seat of a place at (x, y), a stone bench or a log? (another player seen sitting there: three/actors.js)
  seatAt(x, y) {
    for (const q of this.formedAround(Math.floor(x / CHUNK), Math.floor(y / CHUNK))) { const L = this.planOf(q); if (L) for (const list of L.objs.values()) for (const o of list) if (/^(stone_bench|log$)/.test(o.decor || '') && Math.hypot(o.x - x, o.y - y) < 1.1) return true; }
    return false;
  }
  // Sitting on a place's stone bench: on the side of it one comes from (it has no back)
  sitOn(o) {
    const p = this.game.player, s = Math.sin(o.yaw || 0), c = Math.cos(o.yaw || 0), z = (p.x - o.x) * s + (p.y - o.y) * c;
    this.game.rest.sit({ placed: 'stone_bench', x: o.x, y: o.y, yaw: (o.yaw || 0) + (z < 0 ? Math.PI : 0) });
  }
  // What there is to do with what a place of now has near (x, y): its fires, its mine, its hatch, its people
  formedAct(p, poi) {
    const L = this.planOf(poi), out = [];
    if (!L) return out;
    const near = (x, y, r) => Math.hypot(p.x - x, p.y - y) < r;
    if (L.mine && near(...L.mine, 2.4)) out.push({ x: L.mine[0], y: L.mine[1], hx: 0.9, hy: 0.9, h: 2, act: () => ({ text: t('place.mine.enter'), run: () => this.enterCave({ ...poi, kind: 'mina', x: L.mine[0], y: L.mine[1], mouth: L.props.find(o => o.m.startsWith('mine_mouth')) }, 1) }) });
    if (L.hatch && near(L.hatch[0], L.hatch[1], 2.6)) out.push({ x: L.hatch[0], y: L.hatch[1], hx: 0.85, hy: 0.85, h: 0.4, lift: L.lvl || 0, act: () => ({ text: t('place.temple.enter'), run: () => this.enterDungeon(poi) }) });
    if (poi.kind === 'faro' && L.chest && near(...L.chest, 1.6)) { const d = this.world.delta(Math.floor(poi.x / CHUNK), Math.floor(poi.y / CHUNK)), open = !!d?.opened?.[poi.key]; out.push({ x: L.chest[0], y: L.chest[1], hx: 0.45, hy: 0.45, h: 0.7, act: () => (open ? { text: t('place.chest.empty'), run: () => Audio.error() } : { text: t('place.chest.open'), run: () => this.openPoiChest(poi, this.world.delta(Math.floor(poi.x / CHUNK), Math.floor(poi.y / CHUNK), true)) }) }); }
    for (const list of L.objs.values()) for (const o of list) if (o.fireId && near(o.x, o.y, 2.6) && !o.decor.includes(':lit') && !this.fireLit(o.fireId, poi)) out.push({ x: o.x, y: o.y, hx: 0.5, hy: 0.5, h: o.decor.startsWith('brazier') ? 1.2 : 0.5, act: () => ({ text: t('fire.light'), run: () => this.lightFire(o, poi) }) });
    // (what a place has to drink from: a spring's trough, a stone trough (the user's list, 2026-11-29: «the majada's trough
    // cannot be drunk from»); and its ripe crops, taken: the folk of the place who see it say so)
    for (const list of L.objs.values()) for (const o of list) {
      if (!o.decor || !near(o.x, o.y, 2.4)) continue;
      if (DRINK_DECOR.test(o.decor) && this.game.needs) out.push({ x: o.x, y: o.y, hx: 0.6, hy: 0.6, h: 0.9, lift: o.z || 0, act: () => ({ text: t('needs.drink_water'), run: () => this.game.needs.drinkAt(o.x, o.y) }) });
      const c = /^crop:([^:]+):(\d)$/.exec(o.decor);
      if (c && +c[2] >= 3 && ITEMS[c[1]] && !this.reaped(poi, o)) out.push({ x: o.x, y: o.y, hx: 0.5, hy: 0.5, h: 0.6, lift: o.z || 0, act: () => ({ text: t('place.crop.take', { item: ITEMS[c[1]].name.toLowerCase() }), run: () => this.reap(poi, o, c[1]) }) });
      const k = TAKES.find(r => r[0].test(o.decor)), id = k && (k[1] || BARREL[L.specialty] || 'manzana');
      if (k && ITEMS[id] && !this.reaped(poi, o, k[4])) out.push({ x: o.x, y: o.y, hx: 0.6, hy: 0.6, h: 1, lift: o.z || 0, act: () => ({ text: t('place.take', { item: ITEMS[id].name.toLowerCase() }), run: () => this.reap(poi, o, id, k.slice(2)) }) });
      if (o.decor === 'stone_bench') out.push({ x: o.x, y: o.y, hx: 0.9, hy: 0.4, h: 0.5, lift: o.z || 0, act: () => ({ text: t('place.sit'), run: () => this.sitOn(o) }) });
      // (a tent: lie in it, or sleep, as in a bed; shut with a traveller asleep in it, taken: travellers.js. A deserted camp's,
      // shut, one may still crawl in)
      if (o.decor.startsWith('tent:')) {
        const taken = poi.kind === 'campamento' && !this.deserted(poi) && this.game.travellers?.campState(poi) === 1;
        out.push({ x: o.x, y: o.y, hx: 1, hy: 1, h: 1.5, lift: o.z || 0, act: () => (taken ? { text: t('place.tent.taken'), run: () => Audio.error() } : { text: this.game.carry?.dropFirst?.() || t('place.tent.use'), run: () => this.game.bed({ tent: true, fixed: true, x: o.x, y: o.y, yaw: o.yaw || 0 }) }) });
      }
      if (o.decor === 'comedero' && !this.fed(poi, o)) out.push({ x: o.x, y: o.y, hx: 0.55, hy: 0.35, h: 0.5, lift: o.z || 0, act: () => ({ text: t('place.feed.fill'), run: () => this.feed(poi, o) }) });
      if (o.decor.startsWith('bell_frame')) out.push({ x: o.x, y: o.y, hx: 0.8, hy: 0.6, h: 2.4, lift: o.z || 0, act: () => ({ text: t('bell.ring'), run: () => Audio.bell?.() ?? Audio.clink() }) });
    }
    // (its jetty: sitting on the edge, the legs over the water; with the rod, one fishes seated: fishing.js)
    for (const d of L.decks) { const e = this.jettyEdge(p, d, L.boats); if (e) out.push(this.edgeAct(e)); }
    // (the barrels, the chests of drawers and the shelves inside its houses: pieces, not things of its own; each by its tile)
    for (const [key, v] of Object.entries(L.placed)) {
      const k = HOUSE_TAKES[v.split('@')[0]];
      if (!k) continue;
      const [tx, ty] = key.split(',').map(Number), o = { x: tx + 0.5, y: ty + 0.5, key: `b:${key}` }, id = typeof k[0] === 'string' ? k[0] : k[0][L.specialty] || 'manzana';
      if (!near(o.x, o.y, 1.8) || !ITEMS[id] || this.reaped(poi, o, k[3]) || this.world.fixedGone?.(tx, ty)) continue;
      const text = v.startsWith('barril') ? t('place.barrel.take', { item: ITEMS[id].name.toLowerCase() }) : t('place.take', { item: ITEMS[id].name.toLowerCase() });
      out.push({ x: o.x, y: o.y, hx: 0.4, hy: 0.4, h: 0.9, lift: L.lvl || 0, act: () => ({ text, run: () => this.reap(poi, o, id, k.slice(1)) }) });
    }
    // (nobody talks lying on the ground, knocked out or dead, nor in the middle of a fist fight, running off or getting up: brawl.js)
    for (const who of residentsOf(this, poi) || []) if (who.here && !who.down && !who.asleep && !this.game.brawl?.holds(who.fid) && near(who.x, who.y, 2.2)) out.push({ x: who.x, y: who.y, hx: 0.35, hy: 0.35, h: 1.6, who, act: () => ({ text: t('place.resident.talk', { name: who.name }), run: () => talkTo(this, poi, who), alt: (who.guard && this.game.law?.settleAlt?.(poi, who.name)) || undefined }) });   // (alt: the guard takes what his hamlet is owed, as the trader)
    return out;
  }
  interact(p, scene) {
    const g = this.game;
    if (scene === this.world) {
      for (const q of this.formedAround(Math.floor(p.x / CHUNK), Math.floor(p.y / CHUNK))) { const list = this.formedAct(p, q), who = this.traderOf(q); if (who && this.atTrader(q, who, p)) list.push({ x: who.x, y: who.y, act: () => ({ text: t('place.trader.talk'), run: () => this.openShop(q), alt: this.game.law?.settleAlt?.(q) || undefined }) }); if (list.length) { list.sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y)); return list[0].act(); } }
      for (const q of this.ownLights(p, 2.6)) return this.ownLightAction(q);
      { const e = this.builtEdge(p); if (e) return e.act(); }
      const H = this.hamletNear(p.x, p.y, 2.2), poi = H?.kind === 'aldea' ? H : this.poiNear(p.x, p.y, 2.2);
      if (!poi) return null;
      if (poi.kind === 'cueva' && Math.hypot(p.x - poi.x, p.y - poi.y) < 2.2) return { text: t('place.cave.enter'), run: () => this.enterCave(poi, 1) };
      if (poi.kind === 'templo' && !poi.form && p.y > poi.y + 1.2 && Math.abs(p.x - poi.x) < 1.6) return { text: t('place.temple.enter'), run: () => this.enterDungeon(poi) };
      if (poi.kind === 'faro') return this.lighthouseAction(poi);
      if (poi.kind === 'aldea') {
        const who = this.traderOf(poi);
        if (who && this.atTrader(poi, who, p)) return { text: t('place.trader.talk'), run: () => this.traderAct(poi), alt: this.game.law?.settleAlt?.(poi) || undefined };   // (alt: what this hamlet is owed, law.js)
        return null;
      }
      const c = this.chestOf(poi);
      if (c && this.level(c, p) && Math.hypot(p.x - c.x, p.y - c.y) < 1.4) {
        const job = g.missions?.chestAct?.(poi);   // (a half of the strongbox's map in it: missions/strongbox.js)
        if (job) return job;
        const d = this.world.delta(Math.floor(poi.x / CHUNK), Math.floor(poi.y / CHUNK), true);
        if (d.opened?.[poi.key]) return { text: t('place.chest.empty'), run: () => Audio.error() };
        return { text: t('place.chest.open'), run: () => this.openPoiChest(poi, d) };
      }
      return null;
    }
    if (scene.kind !== 'grid') return null;
    for (const o of scene.live()) {
      if (!o.tile || Math.hypot(p.x - o.x, p.y - o.y) > 1.3) continue;
      const act = this.gridAction(scene, o, p);
      if (act) return act;
    }
    return null;
  }
  // Its chest, as it is in the world (it may be in the chunk beside), or undefined
  chestOf(poi) {
    const L = this.planOf(poi), [x, y] = L?.chest || [poi.x, poi.y];
    return this.world.contentFor(Math.floor(x / CHUNK), Math.floor(y / CHUNK)).objects.find(o => o.treasure && o.treasure.key === poi.key) || this.world.contentFor(Math.floor(poi.x / CHUNK), Math.floor(poi.y / CHUNK)).objects.find(o => o.treasure);
  }
  // What is done with something in a cave or a temple (or null)
  gridAction(scene, o, p) {
    if (o.mouth) return { text: t('cave.out'), run: () => this.climb(scene, -1) };
    if (o.pit) return this.game.caves?.pitAction(scene, o) || null;
    if (o.rope === 'up') return { text: t('cave.rope.up'), run: () => this.climb(scene, -1) };
    if (o.ladder === 'up') return { text: scene.depth > 1 ? t('cave.up', { n: scene.depth - 1 }) : t('cave.out'), run: () => this.climb(scene, -1) };
    if (o.ladder === 'down') return { text: t('cave.down', { n: scene.depth + 1 }), run: () => this.climb(scene, 1) };
    if (o.chest) return scene.state.opened[o.key] ? null : { text: t('place.chest.open'), run: () => this.openGridChest(scene, o) };
    if (o.lever !== undefined) return { text: t('temple.lever'), run: () => { scene.state.flags['g' + o.lever] = true; scene.touched(); Audio.clink(); hud.toast(t('temple.gate_heard')); } };
    if (o.gate !== undefined && !o.open && o.lock) {
      if (scene.state.flags['k' + o.gate]) return { text: t('temple.gate_key'), run: () => { scene.state.flags['g' + o.gate] = true; scene.touched(); Audio.unlock(); } };
      return { text: t('temple.gate_locked'), run: () => Audio.error() };
    }
    if (o.gate !== undefined && !o.open) return { text: t('temple.gate_shut'), run: () => Audio.error() };
    if (o.block) {
      const dx = o.x - p.x, dy = o.y - p.y, [mx, my] = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)];
      return { text: t('temple.block'), run: () => { if (scene.push(o, mx, my)) { Audio.place(); if (scene.state.flags['g' + o.block.room]) hud.toast(t('temple.gate_click')); } else Audio.error(); } };
    }
    return null;
  }
  // What can be aimed at with the cursor: the entrance of whatever is nearby, and what is inside
  aimables(p, scene, box) {
    const g = this.game, out = [];
    if (scene === this.world) {
      for (const q of this.formedAround(Math.floor(p.x / CHUNK), Math.floor(p.y / CHUNK))) for (const a of this.formedAct(p, q)) out.push({ kind: 'sys', e: a.who || null, box: box(a.x, a.y, a.hx, a.hy, 0, a.who ? g.view3d?.personHeight?.(a.who, 1.6) ?? 1.6 : a.h), act: a.act });
      { const e = this.builtEdge(p); if (e) out.push({ kind: 'sys', e: null, box: box(e.x, e.y, e.hx, e.hy, 0, e.h), act: e.act }); }
      for (const q of this.ownLights(p, 4)) { if (p.tower?.gallery && p.floor > 4) out.push({ kind: 'sys', e: null, box: box(q.x, q.y + 1.14, 0.42, 0.4, GALLERY.H - 0.06, GALLERY.H + 0.16), act: () => this.ownLightAction(q) }); else out.push({ kind: 'sys', e: null, box: box(q.x, q.y, 1.2, 1.2, 0, 4), act: () => this.ownLightAction(q) }); }
      const H = this.hamletNear(p.x, p.y, 4), poi = H?.kind === 'aldea' ? H : this.poiNear(p.x, p.y, 4);
      if (!poi) return out.length ? out : null;
      // (shape: the model it draws, for the outline and, with exact, for the aim; see game.js aimTargets)
      const add = (x, y, hx, hy, h, act, e, shape) => out.push({ kind: 'sys', e, box: box(x, y, hx, hy, 0, h), act, ...shape });
      const model = { name: poiModel(poi), x: poi.x, y: poi.y, yaw: poi.yaw || 0, lift: poi.z || 0 };
      if (poi.kind === 'cueva') add(poi.x, poi.y, 1.1, 1.1, 1.5, () => ({ text: t('place.cave.enter'), run: () => this.enterCave(poi, 1) }), null, { model, exact: true });
      // (the temple is entered by its door: that is what is aimed at, and the outline is the temple)
      else if (poi.kind === 'templo') { if (!poi.form) add(poi.x, poi.y + 1.2, 0.9, 0.25, 2, () => ({ text: t('place.temple.enter'), run: () => this.enterDungeon(poi) }), null, { model, keepBox: true }); }
      else if (poi.kind === 'faro') {
        // (from below, its door and its walls; on the gallery, the hatch)
        if (p.tower?.gallery && p.floor > 4) out.push({ kind: 'sys', e: null, box: box(poi.x, poi.y + 1.14, 0.42, 0.4, GALLERY.H - 0.06, GALLERY.H + 0.16), act: () => this.lighthouseAction(poi) });
        else add(poi.x, poi.y, 1, 1, 4, () => this.lighthouseAction(poi), null, { model, exact: true });
      }
      else if (poi.kind === 'aldea') { const who = this.traderOf(poi); if (who) add(who.x, who.y, 0.35, 0.35, g.view3d?.personHeight?.(who, 1.5) ?? 1.5, () => ({ text: t('place.trader.talk'), run: () => this.traderAct(poi), alt: this.game.law?.settleAlt?.(poi) || undefined }), who); }
      else {
        const c = this.chestOf(poi);
        if (c && this.level(c, p)) out.push({ kind: 'sys', e: null, box: box(c.x, c.y, 0.45, 0.45, c.up || 0, (c.up || 0) + 0.7), model: { name: `treasure:${c.open ? 1 : 0}`, x: c.x, y: c.y, yaw: c.yaw || 0, lift: (poi.z || 0) + (c.up || 0) }, exact: true, act: () => {
          const job = g.missions?.chestAct?.(poi);   // (a half of the strongbox's map in it: missions/strongbox.js)
          if (job) return job;
          const d = this.world.delta(Math.floor(poi.x / CHUNK), Math.floor(poi.y / CHUNK), true);
          return d.opened?.[poi.key] ? { text: t('place.chest.empty'), run: () => Audio.error() } : { text: t('place.chest.open'), run: () => this.openPoiChest(poi, d) };
        } });
      }
      return out;
    }
    if (scene.kind !== 'grid') return null;
    for (const o of scene.live()) {
      if (!o.tile || Math.abs(o.x - p.x) > 4 || Math.abs(o.y - p.y) > 4 || !this.gridAction(scene, o, p)) continue;
      out.push({ kind: 'sys', grid: o.tile, box: box(o.x, o.y, o.pit ? 0.7 : 0.48, o.pit ? 0.7 : 0.48, 0, o.ladder || o.rope || o.mouth ? 2 : o.gate !== undefined ? 1.8 : 1), act: () => this.gridAction(scene, o, g.player) });   // (grid: its outline is what the cave draws on that tile)
    }
    return out;
  }

  // (pushing the wheelbarrow, no: park it first. A big thing in the arms goes down with you, as before: carry.js refuse)
  async enterCave(poi, depth) {
    if (this.game.carry?.refuse('cave')) return;
    const g = this.game, sc = caveScene(g, poi, depth);   // (a natural cave or a mine, world/cavegen.js; with ?cuevas=1, the blob of before)
    const M = poi.mouth, a = M?.yaw || 0;
    sc.exitTo = M ? { x: M.x + Math.sin(a) * 2.2, y: M.y + Math.cos(a) * 2.2 } : { x: poi.x, y: poi.y + 2.2 };
    g.combat.spawn(sc);
    this.current = poi;
    await g.goTo(sc, sc.entry.x, sc.entry.y);
    this.deeper(depth);
  }
  // (a level never reached before is exploring)
  deeper(depth) {
    const g = this.game;
    if (depth > (g.stats?.get('profundidad') || 0)) g.skills?.gain('explore', 15);
    g.stats?.max('profundidad', depth);
  }
  async enterDungeon(poi) {
    if (this.game.carry?.refuse('cave')) return;
    const g = this.game, sc = makeDungeon(g, poi.id);
    const H = this.planOf(poi)?.hatch;
    sc.exitTo = H ? { x: H[0], y: H[1] + 1.7 } : { x: poi.x, y: poi.y + 2.4 };
    sc.depth = 1;
    g.combat.spawn(sc);
    this.current = poi;
    await g.goTo(sc, sc.entry.x, sc.entry.y);
  }
  // The ladders of a cave (dir 1, go down a level; -1, go up) and the temple's exit (its level is 1).
  // (the lighthouse's is climbLighthouse: with the same name, the one below shadowed this one and one could neither go
  // down nor get out)
  async climb(scene, dir) {
    const g = this.game;
    if (g.carry?.refuse('cave')) return;
    if (dir < 0 && scene.depth <= 1) { scene.flushSeen?.(); await g.goTo(this.world, scene.exitTo.x, scene.exitTo.y, { inside: false }); g.onSave?.(); return; }
    const sc = scene.next ? scene.next(scene.depth + dir) : makeCave(g, scene.caveId, scene.depth + dir, scene.style === 'ice');
    sc.exitTo = scene.exitTo;
    scene.flushSeen?.();   // (what you saw of the level you leave: caves.js)
    g.combat.spawn(sc);
    const at = dir > 0 ? sc.entry : sc.fromBelow;
    await g.goTo(sc, at.x, at.y);
    this.deeper(sc.depth);
    const k = this.current?.kind === 'mina' ? 'mina' : 'cueva';
    hud.toast(t(k === 'mina' ? 'mine.level' : 'cave.level', { title: this.current?.kind === k ? this.title(this.current) : placeKind(k), n: sc.depth }));
  }

  // Chest loot
  loot(table) {
    const g = this.game, r = Math.random, out = [];
    if (table === 'templo') {
      out.push(['lingote_oro', 3], ['rubi', 1], ['esmeralda', 1], ['moneda_antigua', 3]);
      if (r() < 0.35) out.push(['espada_oro', 1]);
      g.addMoney(50000);
    } else if (table === 'campamento') {
      // (what travellers leave for the next one)
      out.push(['pan', 1 + Math.floor(r() * 2)], ['cuerda', 1 + Math.floor(r() * 2)], ['antorcha', 2 + Math.floor(r() * 3)]);
      g.addMoney((30 + Math.floor(r() * 60)) * 100);
    } else if (table === 'barco') {
      out.push(['tela', 1 + Math.floor(r() * 2)], ['cuerda', 2 + Math.floor(r() * 2)], ...(r() < 0.5 ? [['moneda_antigua', 1]] : []));
      g.addMoney((40 + Math.floor(r() * 100)) * 100);
    } else if (table === 'faro') {
      out.push(['cuerda', 2], ['sardina', 1 + Math.floor(r() * 2)], ['carbon', 2 + Math.floor(r() * 3)]);
      g.addMoney((40 + Math.floor(r() * 80)) * 100);
    } else if (table === 'torre') {
      // (what a watchman keeps: light, coal and what he was paid)
      out.push(['antorcha', 4 + Math.floor(r() * 4)], ['carbon', 3 + Math.floor(r() * 4)], ['moneda_antigua', 1 + Math.floor(r() * 2)]);
      g.addMoney((60 + Math.floor(r() * 140)) * 100);
    } else if (typeof table === 'number') {
      const pool = [['carbon', 4], ['lingote_cobre', 2], ['pocion', 1], ['moneda_antigua', 1], ['antorcha', 5], ...(table >= 3 ? [['lingote_hierro', 2], ['amatista', 1]] : []), ...(table >= 6 ? [['lingote_oro', 1], ['rubi', 1]] : [])];
      for (let i = 0; i < 3; i++) out.push(pool[Math.floor(r() * pool.length)]);
      g.addMoney((20 + table * 15) * 100);
    } else {
      const pool = [['moneda_antigua', 1], ['pocion', 1], ['semilla_manzano', 1], ['lingote_hierro', 1], ['antorcha', 4], ['tela', 2], ['fosil_concha', 1], ['treasure_map', 1]];
      for (let i = 0; i < 2; i++) out.push(pool[Math.floor(r() * pool.length)]);
      g.addMoney((60 + Math.floor(r() * 140)) * 100);
    }
    for (const [id, n] of out) { const left = g.inv.add(id, n); if (left) g.gather.throwOut(id, left); }
    Audio.unlock();
    g.stats?.add('cofres', 1);
    return out;
  }
  async openPoiChest(poi, d) {
    d.opened ||= {};
    d.opened[poi.key] = true;
    this.world.touchAround(Math.floor(poi.x), Math.floor(poi.y));
    this.world.touch(Math.floor(poi.x / CHUNK), Math.floor(poi.y / CHUNK));
    const got = this.loot(poi.kind);
    await this.showLoot(got);
    await this.game.story?.found(poi.kind);
  }
  async openGridChest(scene, o) {
    scene.state.opened[o.key] = true;
    scene.touched();
    if (o.keyFor !== undefined) { scene.state.flags['k' + o.keyFor] = true; hud.toast(t('temple.key')); Audio.unlock(); return; }
    const got = this.loot(o.loot);
    await this.showLoot(got);
    if (o.loot === 'templo') await this.game.story?.found('templo');
  }
  async showLoot(got) {
    const g = this.game;
    g.busy = true;
    await hud.say(t('place.chest.title'), [t('place.chest.in', { list: fmt.list(got.map(([id, n]) => countOf(id, n))) })]);
    g.busy = false;
  }

  // ---------- Vehicles ----------
  target(p, held, def) {
    const g = this.game;
    if (g.scene !== this.world) return null;
    if (def?.vehicle === 'barca') {
      // (it is no longer carried in the hand: building it with B, where it is moored: in the water, nearby, where the
      // mouse points)
      if (!g.build.on) return null;
      const mp = g.mousePoint?.(), pt = mp || [p.x + p.face.x * 1.6, p.y + p.face.y * 1.6];
      // (en un canal cavado, solo si cabe: ver scenes.js, boatFits; in a dell's still pond too, only the rowing one: too small to sail)
      const wet = !!(def.boat ? this.world.water(pt[0], pt[1]) : this.world.boatWater(pt[0], pt[1])), fits = !wet || this.world.boatFits(pt[0], pt[1]), far = Math.hypot(pt[0] - p.x, pt[1] - p.y) > 5, taken = this.world.boatsNear(pt[0], pt[1], 1.8).length > 0;
      return { tile: [Math.floor(pt[0]), Math.floor(pt[1])], moor: [pt[0], pt[1], g.gather.angle || 0, undefined, undefined, def.boat], place: held?.id || 'barca', ok: wet && fits && !far && !taken && !p.boat && !p.aboard, far, why: !wet ? t('place.boat.water') : !fits ? t('place.boat.fits') : taken ? t('place.boat.taken') : '' };
    }
    if (def?.vehicle === 'caballo' && !p.boat && !p.aboard) return g.ranch.whistle(p);   // (the horse is a real animal: see the farm)
    return null;
  }
  // Is the chest c at the height of p? (that of a tower is up on its terrace)
  level(c, p) { return Math.abs((p.z || 0) - (c.up || 0)) < 1.5; }
  // A lighthouse: up to the gallery, or down from it (the stairs inside are too narrow to walk: a fade). What one sees from up
  // there, lookout.js
  lighthouseAction(poi) {
    const p = this.game.player, up = !!p.tower?.gallery && p.floor > 4;
    return up ? { text: t('place.lighthouse.down'), run: () => this.climbLighthouse(poi, false) } : { text: t('place.lighthouse.up'), run: () => this.climbLighthouse(poi) };
  }
  async climbLighthouse(poi, up = true) {
    const g = this.game, p = g.player;
    if (g.carry?.refuse('cave')) return;
    if (p.mount) { hud.toast(t('place.lighthouse.afoot')); Audio.error(); return; }
    g.busy = true;
    p.stop?.();
    Audio.door();
    await hud.fade(true);
    Object.assign(p, { x: poi.x, y: poi.y + (up ? 1.16 : 2.3), z: up ? GALLERY.H : 0, floor: up ? GALLERY.H : 0, vz: 0, vx: 0, vy: 0 });
    g.view3d?.snap?.();
    await hud.fade(false);
    g.busy = false;
  }
  // Marks for the map: places discovered
  markers() { return this.knownPlaces().map(p => ({ x: p.x, y: p.y, kind: p.kind, key: p.key, name: this.title(p), legend: placeKind(p.kind) })); }
}
