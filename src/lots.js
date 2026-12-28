// Plots for sale (docs/planes/PLAN-construccion-realista.md §2.3; the code map: docs/planes/MAPA-parte2.md «plots»). A few plots
// with a «for sale» sign, in the village and out in the country. Building stays free almost anywhere, as always; buying one gives
// land nobody else may build on (only you and your couple: social.js areCouple), and in the village, land where today the village
// says no (never its paths, its plaza nor its pond: no plot takes them).
//
// The world's list (save.lots and the shared record 'lots': livesync.js), chosen only by whoever runs the world (alone, your game;
// together, the host or the world server: the wheelbarrow's decides()), never by a guest:
//   { v: 1, list: [{ id ('v<x>_<y>' in the village, 'w<i>' out in the country), k: 'village' | 'wild', x0, y0, x1, y1 (tiles,
//     x1 and y1 out), sign: [tx, ty] (a tile of its edge, by the path or the road), view: a key of lots.view or null, price }],
//     w?: 1 (the country's have been looked for) }
//   - in the village (at most V_MAX, 8×8): a deterministic scan of the village land, every tile clear of the houses, the inn,
//     the sited buildings (chosen or still to come: their candidates), the market, the dock, the pond, the plaza, the paths and
//     where the neighbours walk, the pump and the player's plot; the ones with more land the village keeps today first, by a path;
//   - in the country (at most W_MAX, 12×12): meadow, forest or pines, dry and nearly flat, far from the village and from any
//     place, with no road on it but one near; looked for a few a frame (the 8 GB Air), once, and kept;
//   - only where nothing of any player stands (villagesites.js siteBusy). A plot not sold that somebody builds on (or that the
//     village takes) is replaced by the next free one the next morning; a plot sold never moves.
// Whose each one is lives in its sign's chunk, as a business does (business.js): d.lot["tx,ty"] = { id, by (Profile.id), nm, day,
// pr (what was paid), q (the request) }. It is bought through a claim (claims.js: lot_buy) with the coins held back meanwhile, as
// a shop's; a guest's own changes of d.lot are always put back, and what a guest builds on somebody else's plot too (arbitrate).
// world.lotGate(tx, ty) → 'own' | 'no' | null (whose, as for world.lotWho || Profile.id) is what scenes.js asks before placing,
// digging or tilling; build.js before taking down, moving, swapping or painting. Creative and the ops: as if nobody's.
// ?lots=0: none chosen, no signs, no marks, nothing protected; the list and the deeds are kept as they are.
// Houses for sale (src/lothouses.js): a plot may carry a cottage, l.h (laid by whoever decides, houseStep); its price is then
// the plot's and the house's. Until sold, the plot is the village's (holderAt: VILLAGE, nobody's to touch); a house plot is
// never replaced in the morning (what stands on it is its house). One whose cottage was taken down to the last piece goes back
// at the notary's as a bare plot: it loses its l.h and its price is the plot's alone (CLAIMS.lot_sell with c.bare).
import { CHUNK } from './world/gen.js';
import { B } from './world/biomes.js';
import { INN } from './world/inn.js';
import { wrapIndex, inPlanet, nearX } from './world/planet.js';
import { BOUNDS, CENTER, POND, PLAZA, HOUSES, TAVERN, LOTS as BUILT, PUMP, SITES, SITE_ORDER, getVillage, siteOf, inBounds, inPlot, townDigWhy, pathToTile, houseStands } from './world/village.js';
import { siteArea, siteBusy } from './villagesites.js';
import { areCouple } from './social.js';
import { CLAIMS } from './claims.js';
import { randomId } from './carry-items.js';
import { ihash } from './util.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';
import { reportFault } from './faults.js';
import { hud } from './ui/hud.js';
import { blips } from './ui/blips.js';
import { setOwnLand } from './ui/landmask.js';
import { t } from './i18n.js';
import { groundAt } from './mesas.js';
import { apagada } from './opciones.js';
import { splitUp } from './world/storey.js';
import { HOUSES_ON, RESALE_ON, HOUSE_WANT, readHouse, layCottage, housePrice, cottageWhole, cottageOnly } from './lothouses.js';

const ON = !apagada('lots');
// (an unsold house's holder, for the gate and its sayings: the village's, nobody may build there)
const VILLAGE = Object.freeze({ id: '', by: '', nm: '', village: true });
const V_SIZE = 8, V_STEP = 2, V_MAX = 3, V_GAP = 6, V_PRICE = 480000, V_PATH = 3;   // the village's: side, scan step, how many, tiles apart, coins, how far a path
const W_SIZE = 12, W_MAX = 8, W_TRIES = 900, W_R0 = 120, W_R1 = 700, W_GAP = 24, W_PRICE = 36000, W_VIEW = 12000, W_ROAD = 20;   // the country's (W_R: from the village's centre; W_ROAD: tiles to a road)
const W_PER_FRAME = 4, W_MS = 5;      // candidates looked at in a frame, at most, and the time for them
const HOUR = 6;                        // (the morning look at the plots not sold, from this hour)
const LIMBO = 2, LIMBO_WAIT = 12;      // s: answers looked for; the least to wait for one
const REACH = 1.6;                     // tiles from a sign to use it without a mouse
const SKIP = new Set(['lot', 'claim']);   // (what a chunk keeps that is nobody's building: a deed, the requests)
// What a guest may not change on somebody else's plot (also up on an upper floor: up_…). (Not 'broke': a vehicle breaks anybody's
// fence, and anybody mends it, wreck.js; but the rubble of what was knocked down there is the plot's)
// (and its chests: a chest on somebody's plot, or in a house for sale, is not anybody else's to empty)
const GUARD = new Set(['placed', 'floor', 'roof', 'rug', 'hang', 'pos', 'plan', 'dig', 'lvl', 'tilled', 'crops', 'trees', 'paint', 'trim', 'signs', 'rubble', 'chest']);
const guarded = f => typeof f === 'string' && GUARD.has(splitUp(f)[1]);
const TILE = /(-?\d+),(-?\d+)$/;
const VIEWS = ['pond', 'plaza', 'sea', 'lake', 'river', 'hill', 'valley'];
const RING8 = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];
const BATHS = { x0: INN.annex.x0, y0: INN.annex.y0, x1: INN.annex.x1 + 1, y1: INN.annex.y1 };   // (as village.js: the inn's bath house)
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const me = () => Profile.id || 'me';
const keyOf = (x, y) => `${x},${y}`;
const xyOf = k => k.split(',').map(Number);
const chunkKey = (tx, ty) => `${wrapIndex(Math.floor(tx / CHUNK), CHUNK)},${Math.floor(ty / CHUNK)}`;
const cleanName = s => String(typeof s === 'string' ? s : '').replace(/[\u0000-\u001f<>]/g, '').slice(0, 24);
const overlaps = (a, b, gap) => a.x0 - gap < b.x1 && a.x1 + gap > b.x0 && a.y0 - gap < b.y1 && a.y1 + gap > b.y0;
const near = (tx, ty, r, m, front = m) => tx >= r.x0 - m && tx < r.x1 + m && ty >= r.y0 - m && ty < r.y1 + front;
const sound = r => isMap(r) && typeof r.by === 'string' && !!r.by && typeof r.id === 'string';
const soldKey = key => `sold ${key}`;   // (d.lot: the receipt of a home sold back, CLAIMS.lot_sell)
const free = c => ({ rect: c, annex: [], ways: [], margin: c.k === 'wild' ? 2 : 1 });   // (siteBusy: the plot and its margin)

// ---------- the record ----------
function readLot(l) {
  if (!isMap(l) || typeof l.id !== 'string' || !/^[vw][-\d_]{1,16}$/.test(l.id) || (l.k !== 'village' && l.k !== 'wild')) return null;
  const { x0, y0, x1, y1 } = l, s = l.sign;
  if (![x0, y0, x1, y1].every(Number.isInteger) || x1 - x0 < 2 || y1 - y0 < 2 || x1 - x0 > 24 || y1 - y0 > 24) return null;
  if (!Array.isArray(s) || !Number.isInteger(s[0]) || !Number.isInteger(s[1]) || s[0] < x0 || s[0] >= x1 || s[1] < y0 || s[1] >= y1) return null;
  if (!Number.isFinite(l.price) || l.price < 1) return null;
  const out = { id: l.id, k: l.k, x0, y0, x1, y1, sign: [s[0], s[1]], view: VIEWS.includes(l.view) ? l.view : null, price: Math.min(1e9, Math.round(l.price)) };
  const h = readHouse(l.h, out);   // (its house: lothouses.js. Kept even with ?casas=0, as it is)
  if (h && !(s[0] >= h.x0 && s[0] < h.x1 && s[1] >= h.y0 && s[1] < h.y1)) out.h = h;
  return out;
}
// The record as it is kept, or null (not there, or not valid)
export function readLots(v) {
  if (!isMap(v) || !Array.isArray(v.list)) return null;
  const list = [], ids = new Set();
  for (const raw of v.list) { const l = readLot(raw); if (l && !ids.has(l.id)) { ids.add(l.id); list.push(l); } }
  return { v: 1, list, ...(v.w === 1 ? { w: 1 } : {}) };
}

// ---------- buying, as whoever decides (claims.js) ----------
// c: { by, key (the sign's tile), id (the plot's), nm (the buyer's name), pr (the coins paid), q (the request) }
CLAIMS.lot_buy = (g, c, d, k) => {
  const L = g.lots;
  if (!ON || !L?.rec || typeof c.key !== 'string' || !/^-?\d+,-?\d+$/.test(c.key) || chunkKey(...xyOf(c.key)) !== k || typeof c.by !== 'string' || !c.by) return false;
  const lot = L.byId(c.id), q = typeof c.q === 'string' && c.q.length < 40 ? c.q : null;
  if (!lot || keyOf(...lot.sign) !== c.key) return false;
  const was = isMap(d.lot) ? d.lot[c.key] : null;
  if (sound(was)) return !!q && was.by === c.by && was.q === q;   // (the same request again: it was done)
  if (!Number.isFinite(c.pr) || Math.round(c.pr) !== lot.price) return false;   // (nor more: it was a house's price, and the house is gone)
  if (L.busy(lot)) return false;   // (somebody has built on it meanwhile: never sold over what another player has there)
  (d.lot ||= {})[c.key] = { id: lot.id, by: c.by, nm: cleanName(c.nm), day: g.days?.dayIndex ?? 0, pr: Math.round(c.pr), ...(q ? { q } : {}) };
  L.touched();
  return true;
};
// What a bare plot gives sold back at the notary's (notary.js): what was paid less a few percent and the notary's fee
const PLOT_BACK = 0.95, NOTARY_FEE = 6000;
// (a plot that came with a cottage, taken down: of half of its land's price, as Nilo gives half of a home's. With all of it,
// buying the house, taking it down and selling what comes of it and the land could end in a gain)
const HOUSE_LAND = 0.5;
// What a plot is worth without its cottage: its price less the house's share of it (lothouses.js housePrice)
export const landPrice = l => (l.h ? Math.max(1, l.price - housePrice(0, l.h.v)) : l.price);
export const plotBack = (l, deed) => Math.max(1, Math.floor(Math.min(landPrice(l), deed?.pr || l.price) * (l.h ? HOUSE_LAND : 1) * PLOT_BACK) - NOTARY_FEE);
// A house bought back by Nilo (lothouses.js Homes.offerSell): only whoever decides, for its own player (sellBack) or for a
// guest's request (askSell, a claim: c.by is the guest's own id, barrow.js arbitrate). c: { by, key, id }. The deed goes; the
// house is for sale again; extra.n: the coins the seller gets (half of what was paid: the guest adds them to its own save).
// A bare plot the same way (at the notary's), with nothing of anybody on it: plotBack. And (c.bare) one whose cottage is gone
// to the last piece: the same, and the record's plot loses the house
CLAIMS.lot_sell = (g, c, d, k, extra) => {
  const L = g.lots;
  // (a guest's only with ?recompra on; and only the deed's own buyer, for a cottage as it was sold, nothing else on its plot. A
  // second request for the same deed finds it gone: refused, so it is never paid twice)
  if (!ON || !L?.rec || typeof c.key !== 'string' || !/^-?\d+,-?\d+$/.test(c.key) || chunkKey(...xyOf(c.key)) !== k || typeof c.by !== 'string' || !c.by || (c.by !== me() && !RESALE_ON)) return false;
  const lot = L.byId(c.id), was = isMap(d.lot) ? d.lot[c.key] : null;
  if (!lot || keyOf(...lot.sign) !== c.key || !sound(was) || was.id !== lot.id || was.by !== c.by) return false;
  const cleared = !!lot.h && !!c.bare;
  if (!g.world || (cleared ? !L.cleared(lot) : lot.h ? !cottageWhole(g.world, lot) || !cottageOnly(g.world, lot) : L.busy(lot))) return false;
  if (RESALE_ON && isMap(extra)) extra.n = lot.h && !cleared ? Math.floor((was.pr || lot.price) / 2) : plotBack(lot, was);
  delete d.lot[c.key];
  // (and its receipt, the last sale's, by the deed's own key: a guest cut off before the answer is paid by it, and only by it.
  // Nothing reads d.lot but by a sign's tile, and a guest never writes d.lot: arbitrate)
  if (RESALE_ON) d.lot[soldKey(c.key)] = { id: lot.id, by: was.by, day: was.day, ...(was.q ? { q: was.q } : {}) };
  if (cleared) { const { h, ...land } = lot; L.set({ ...L.rec, list: L.rec.list.map(x => (x.id === lot.id ? { ...land, price: landPrice(lot) } : x)) }); }
  L.touched();
  return true;
};

export class Lots {
  constructor(game) {
    this.game = game;
    this.rec = null;            // the world's list, or null (a shared world whose runner has not chosen yet; ?lots=0 keeps it)
    this.v = 0;                 // goes up when the list changes
    this.deedV = 0;             // …and when a deed does (bought here, or come with a chunk)
    this.idx = null; this.idxV = -1;
    this.grid = null;           // (the village's tiles, for its plots: villageGrid)
    this.esc = [];              // what was paid and not answered yet: { q, key, id, pr, wk (worldTag), n }
    this.sells = [];            // (a guest) homes asked to be sold back, not answered yet: { key, id, pay, bare? (its cottage gone), dd, dq (the deed's day and q), wk, n }
    this.hunt = null;           // the country's being looked for: { i, found }
    this.look = -1; this.limboT = LIMBO; this.ownT = 0; this.ownSig = null; this.huntOff = false;
    // (world.layers: the sign's own tile takes nothing, as the post stands there)
    this.layer = { add: () => {}, blocks: (tx, ty) => this.signAt(tx, ty) };
  }
  get world() { return this.game.world; }
  get on() { return ON && !!this.rec; }
  decides() { return this.game.barrow?.decides?.() ?? true; }
  reset(save) {
    this.rec = readLots(save.lots);
    this.esc = Array.isArray(save.lotsEsc) ? save.lotsEsc.filter(e => isMap(e) && typeof e.q === 'string' && typeof e.key === 'string' && Number.isFinite(e.pr)).map(e => ({ ...e, at: 0, live: false })) : [];
    this.sells = Array.isArray(save.lotsSell) ? save.lotsSell.filter(e => isMap(e) && typeof e.key === 'string' && typeof e.id === 'string' && Number.isFinite(e.pay)).map(e => ({ ...e, at: 0, live: false })) : [];
    this.hunt = null; this.huntOff = false; this.look = -1; this.ownSig = null; this.ownT = 0; this.grid = null;
    this.changed();
    const w = this.world;
    if (!w) return;
    w.lotWho = null;
    w.lotGate = ON ? (tx, ty) => this.gateFor(tx, ty) : null;
    if (ON && !w.layers.includes(this.layer)) w.layers.push(this.layer);
  }
  save(out) {
    if (this.rec) out.lots = this.rec;
    if (this.esc.length) out.lotsEsc = this.esc.map(({ live, done, at, ...e }) => e);
    if (this.sells.length) out.lotsSell = this.sells.map(({ live, at, ...e }) => e);
  }
  // (a guest) The world's list, from whoever runs it
  share(v) { const r = readLots(v); if (JSON.stringify(r) !== JSON.stringify(this.rec)) { this.rec = r; this.changed(); } }
  set(rec) { this.rec = rec; this.changed(); this.game.onSave?.(); }
  changed() { this.v++; this.ownT = 0; }
  touched() { this.deedV++; this.ownT = 0; }
  // (live.js applyChunk) Changes of a chunk have come: a deed among them?
  onOps(k, ops) { if (ops.some(o => o[0] === 'lot')) this.touched(); }

  // ---------- where and whose ----------
  index() {
    if (this.idx && this.idxV === this.v) return this.idx;
    const m = new Map();
    for (const l of this.rec?.list || []) for (let cy = Math.floor(l.y0 / CHUNK); cy <= Math.floor((l.y1 - 1) / CHUNK); cy++) for (let cx = Math.floor(l.x0 / CHUNK); cx <= Math.floor((l.x1 - 1) / CHUNK); cx++) {
      const k = `${cx},${cy}`;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(l);
    }
    this.idxV = this.v;
    return (this.idx = m);
  }
  // The plot a tile is on, or null
  lotAt(tx, ty) {
    if (!this.on) return null;
    const list = this.index().get(`${Math.floor(tx / CHUNK)},${Math.floor(ty / CHUNK)}`);
    if (list) for (const l of list) if (tx >= l.x0 && tx < l.x1 && ty >= l.y0 && ty < l.y1) return l;
    return null;
  }
  signAt(tx, ty) { const l = this.lotAt(tx, ty); return !!l && l.sign[0] === tx && l.sign[1] === ty; }
  byId(id) { return this.rec?.list.find(l => l.id === id) || null; }
  // Its deed (who bought it), or null: not sold
  deedOf(l) {
    const r = this.world?.deltas.get(chunkKey(...l.sign))?.lot?.[keyOf(...l.sign)];
    return sound(r) && r.id === l.id ? r : null;
  }
  deedAt(tx, ty) { const l = this.lotAt(tx, ty); return l ? this.deedOf(l) : null; }
  // Whose a plot is to touch: its deed, the village's (VILLAGE: a house for sale, lothouses.js) or null (a bare plot not sold).
  // (A house already laid stays the village's with ?casas=0 too: the switch only stops new ones, never leaves one to loot)
  holderOf(l) { return this.deedOf(l) || (l.h ? VILLAGE : null); }
  holderAt(tx, ty) { const l = this.lotAt(tx, ty); return l ? this.holderOf(l) : null; }
  // A house for sale (laid, not sold)?
  forSale(l) { return !!l?.h && HOUSES_ON && !this.deedOf(l); }
  // Does anything of a player stand on its land now (not its margin)? Then it is not for sale until the morning replaces it.
  // (A house for sale: what stands there is its house, and nobody may build on it)
  busy(l) { return !l.h && this.landBusy(l); }
  landBusy(l) { return !!this.world && siteBusy(this.world, { rect: { x0: l.x0, y0: l.y0, x1: l.x1, y1: l.y1 - 1 }, annex: [], ways: [], margin: 0 }, SKIP) > 0; }
  // A plot that came with a cottage, and nothing of it nor of anybody's stands there any more?
  cleared(l) { return !!l.h && !!this.world && !this.landBusy(l); }
  // '' if this player may take, pick, harvest, sow or push away what is on this tile of the world; if not, why (somebody
  // else's plot: carry.js, farm.js, gather.js, barrow.js, cart.js. Creative, the ops and other scenes: '')
  why(tx, ty) {
    const g = this.game, w = this.world;
    if (!this.on || !w || g.scene !== w || w.buildAnywhere || w.lotGate?.(tx, ty) !== 'no') return '';
    const d = this.holderAt(tx, ty);
    return d ? this.whyOf(d) : '';
  }
  // What is said where a holder's plot says no (build.js lotNo, wreck.js too)
  whyOf(d) { return d.village ? t('homes.why_for_sale') : t('lots.why.owned', { name: this.nameOf(d) }); }
  mayBuildBy(deed, who) { return typeof who === 'string' && !!deed.by && (deed.by === who || areCouple(this.game.family?.v, deed.by, who)); }
  mineLot(l) { const d = this.deedOf(l); return !!d && this.mayBuildBy(d, me()); }
  // Building there, as world.lotWho (a crew's site: works.js) or this player: 'own' (a plot of theirs or their couple's), 'no'
  // (somebody else's, or a house for sale) or null (no plot, or not sold; and for creative and the ops, as nobody's)
  gateFor(tx, ty) {
    const l = this.lotAt(tx, ty), d = l && this.holderOf(l);
    if (!d) return null;
    const w = this.world, who = w.lotWho || me();
    if (this.mayBuildBy(d, who)) return 'own';
    if (!w.lotWho && (this.game.admin || this.game.live?.amOp)) return null;
    return 'no';
  }
  nameOf(d) { return d.by === me() ? this.game.player?.name || d.nm || '?' : this.game.live?.nameOf?.(d.by) || d.nm || '?'; }
  signText(l) {
    const d = this.deedOf(l), house = !!l.h && HOUSES_ON;
    return d ? t(house ? 'homes.sign_sold' : 'lots.sign_sold', { name: this.nameOf(d) }) : t(house ? 'homes.sign_sale' : 'lots.sign_sale', { n: l.price });
  }
  // What the maps show of the plots now (the console, the tests): [{ x, y, name, sub, color }]
  mapMarks() { return blips.refresh(this.game, this.game.time, true).filter(b => b.kind === 'lot' || (b.kind === 'home' && b.who)).map(({ kind, x, y, name, sub, color }) => ({ kind, x, y, name, sub, color })); }   // (a home: a house of yours, lothouses.js)
  // The houses (lothouses.js) of the list now (the console): [{ id, k, x, y (its door), price, sold (whose) }]
  houses() { return this.on ? this.rec.list.filter(l => l.h).map(l => ({ id: l.id, k: l.k, x: l.h.at[0], y: l.h.at[1], sign: l.sign, price: l.price, sold: this.deedOf(l)?.by || null })) : []; }
  // (villagesites.js) The village's plots, which no building of the village takes
  rects() { return this.on ? this.rec.list.filter(l => l.k === 'village') : []; }

  // ---------- each frame ----------
  update(dt) {
    const g = this.game, w = this.world;
    if (!ON || !w) return;
    if ((this.limboT -= dt) <= 0) { this.limboT = LIMBO; this.limbo(); if (RESALE_ON && this.sells.length) this.sellLimbo(); }
    if ((this.ownT -= dt) <= 0) { this.ownT = 1; this.ownCheck(); }
    if (!this.decides() || !g.villageSites?.v) return;
    if (this.hunt) { try { this.huntStep(); } catch (e) { reportFault(e, 'Lots.hunt'); this.hunt = null; this.huntOff = true; } return; }
    if (!this.rec) { this.set({ v: 1, list: this.villagePick([]) }); return; }
    if (!this.rec.w && !this.huntOff && this.wildReady()) { this.hunt = { i: 0, found: [] }; return; }
    const D = g.days;
    if (!D || (D.hour < HOUR && this.look !== -1) || this.look === D.dayIndex) return;
    this.look = D.dayIndex;
    this.morning();
  }
  // Each morning (and as the game starts): a plot not sold that something stands on now, or that the village took, goes; the
  // village's are made up again from the next free ones, the country's looked for again
  morning() {
    const w = this.world, keep = [];
    let wild = 0;
    for (const l of this.rec.list) {
      if (this.deedOf(l) || l.h) { keep.push(l); continue; }   // (sold, or with its house on it: lothouses.js)
      const gone = l.k === 'village' ? !this.villageOk(l) || !!siteBusy(w, free(l), SKIP) : !!siteBusy(w, free(l), SKIP);
      if (!gone) keep.push(l);
      else if (l.k === 'wild') wild++;
    }
    const add = this.villagePick(keep);
    if (keep.length !== this.rec.list.length || add.length) this.set({ ...this.rec, list: [...keep, ...add] });
    if (wild && !this.huntOff) this.hunt = { i: 0, found: [] };
    this.houseStep();
  }
  // Houses for sale (lothouses.js): while there are fewer than HOUSE_WANT of a kind not sold, the next plots of that kind, not
  // sold, nobody paying for them meanwhile and with nothing of anybody on them, get their cottage, in the list's order (the same
  // plots for the same world). Whoever decides, in the morning look and when the country's plots have been found
  houseStep() {
    if (!HOUSES_ON || !this.rec || !this.world?.gen) return;
    let list = this.rec.list, n = 0;
    // (nobody standing on it either: the walls would go up round them)
    const who = [this.game.player, ...(this.game.live?.others || []).map(q => q.entity)].filter(e => e && Number.isFinite(e.x) && Number.isFinite(e.y));
    const standing = l => { const mx = (l.x0 + l.x1) / 2, my = (l.y0 + l.y1) / 2; return who.some(e => Math.abs(nearX(mx, e.x) - e.x) < (l.x1 - l.x0) / 2 + 1 && Math.abs(my - e.y) < (l.y1 - l.y0) / 2 + 1); };
    for (const k of Object.keys(HOUSE_WANT)) {
      let have = list.filter(l => l.k === k && l.h && !this.deedOf(l)).length;
      for (const l of [...list]) {
        if (have >= HOUSE_WANT[k]) break;
        if (l.k !== k || l.h || this.deedOf(l) || this.esc.some(e => e.id === l.id) || this.busy(l) || standing(l)) continue;
        let h = null;
        try { h = layCottage(this.world, l); } catch (e) { reportFault(e, 'Lots.house'); }
        if (!h) continue;
        list = list.map(x => (x === l ? { ...l, h, price: housePrice(l.price, h.v) } : x));
        have++; n++;
        console.log(`[lots] a house for sale on ${l.id} (${h.x0}, ${h.y0}): ${housePrice(l.price, h.v)} coins`);
      }
    }
    if (n) this.set({ ...this.rec, list });
  }
  // The bare plots bought by this player (not the couple's) that can be sold back (notary.js; a guest, none already asked for);
  // also the ones whose cottage was taken down completely
  barePlots() {
    if (!this.on || (!RESALE_ON && this.game.live?.guest)) return [];
    return this.rec.list.filter(l => this.deedOf(l)?.by === me() && !this.sells.some(e => e.id === l.id) && (!l.h || this.cleared(l)));
  }
  // (Nilo buying a house back: lothouses.js; a bare plot, notary.js; bare: its cottage is gone) Whoever decides takes the deed away. → done
  sellBack(l, bare = false) {
    if (!this.decides()) return false;
    const key = keyOf(...l.sign), k = chunkKey(...l.sign), [cx, cy] = xyOf(k), d = this.world?.delta(cx, cy, true);
    let done = false;
    try { done = !!d && !!CLAIMS.lot_sell(this.game, { by: me(), k: 'lot_sell', key, id: l.id, ...(bare ? { bare: 1 } : {}) }, d, k, {}); } catch (e) { reportFault(e, 'Lots.sell'); }
    if (done) { this.world.note(cx, cy); this.game.onSave?.(); }
    return done;
  }
  // (a guest, lothouses.js Homes.offerSell) Nilo's buying back, asked of whoever decides: the deed goes there and the coins
  // (pay, or what its answer says) come here with its answer. (bare: as sellBack; one that does not know it refuses, its
  // cottage not being whole.) → asked
  askSell(l, pay, bare = false) {
    const g = this.game, d = this.deedOf(l);
    if (!RESALE_ON || !g.barrow || !d || d.by !== me() || this.sells.some(e => e.id === l.id) || !Number.isFinite(pay)) return false;
    const key = keyOf(...l.sign), k = chunkKey(...l.sign);
    const e = { key, id: l.id, pay: Math.max(0, Math.floor(pay)), ...(bare ? { bare: 1 } : {}), dd: d.day, dq: d.q || null, wk: this.worldTag(), at: g.time, live: true };
    this.sells.push(e);
    e.n = g.barrow.claim('lot_sell', k, { key, id: l.id, ...(bare ? { bare: 1 } : {}) }, v => { if (v) this.sellDone(e, v); else { e.live = false; e.at = g.time; } });
    g.onSave?.();
    return true;
  }
  // A request to sell answered: sold (the coins, and it is no longer where you wake) or not
  sellDone(e, v) {
    const g = this.game, i = this.sells.indexOf(e);
    if (i < 0) return;
    this.sells.splice(i, 1);
    if (v.ok) {
      const n = Number.isFinite(v.n) && v.n >= 0 && v.n <= 1e9 ? Math.floor(v.n) : e.pay, l = this.byId(e.id);
      g.addMoney(n);
      if (l) g.homes?.forget(l);
      this.touched();
      Audio.coin?.();
      hud.toast(t(e.bare || (l && !l.h) ? 'notary.plot_paid' : 'homes.sold_back_paid', { n }), 'good');
    } else { const l = this.byId(e.id); hud.toast(t(e.bare || (l && !l.h) ? 'notary.plot_failed' : 'homes.sell_failed'), 'warn'); }
    g.onSave?.();
  }
  // Requests to sell whose answer did not come (cut off, a reload): its answer if it is still in the chunk; if not, the sale's
  // receipt (this very deed's: sold) or the deed itself (still yours: not). Never paid on a guess: without its chunk it waits;
  // with neither (another shared world, or sold and sold again since), not sold
  sellLimbo() {
    const g = this.game, L = g.live, w = this.world;
    if (!w || (L?.joined && !this.decides() && !L.hostConn)) return;
    const wk = this.worldTag();
    for (const e of [...this.sells]) {
      if (e.live || g.time - e.at < LIMBO_WAIT || (typeof e.wk === 'string' && e.wk !== wk)) continue;
      const d = w.deltas.get(chunkKey(...xyOf(e.key))), c = typeof e.n === 'string' ? d?.claim?.[e.n] : null;
      // (still to be answered: whoever decides will; if that is this game now, nobody will: by the deed, as with no claim)
      if (isMap(c) && (c.ok !== undefined || !this.decides())) { if (c.ok !== undefined) this.sellDone(e, c); continue; }
      if (!d) continue;
      const same = r => sound(r) && r.id === e.id && r.by === me() && r.day === e.dd && (r.q || null) === e.dq;
      const lot = isMap(d.lot) ? d.lot : {};
      this.sellDone(e, { ok: !same(lot[e.key]) && same(lot[soldKey(e.key)]) });
    }
  }
  // The plots of this player and their couple in the village, on the maps' land as their own (ui/landmask.js)
  ownCheck() {
    const mine = this.on ? this.rec.list.filter(l => l.k === 'village' && this.mineLot(l)).map(l => l.id).join(',') : '';
    if (mine === this.ownSig) return;
    this.ownSig = mine;
    const ids = new Set(mine ? mine.split(',') : []);
    setOwnLand(ids.size ? (tx, ty) => { const l = this.lotAt(tx, ty); return !!l && ids.has(l.id); } : null);
  }

  // ---------- the village's ----------
  // Each tile of the village's box: may a plot have it (ok), is it land the village keeps today (kept), how far the path is.
  // Made again only when the village's layout changes
  villageGrid() {
    const w = this.world, V = getVillage().sites, sig = `${JSON.stringify(V)}|${PUMP.on ? `${PUMP.x},${PUMP.y}` : '-'}|${w.gen?.roads ? 1 : 0}`;
    if (this.grid?.sig === sig) return this.grid;
    // (the box round the village land, and half a plot more: one may stand partly out of it, on the land round)
    const m = V_SIZE / 2, x0 = Math.floor(BOUNDS.x0) - m, y0 = Math.floor(BOUNDS.y0) - m, W = Math.ceil(BOUNDS.x1) + m - x0, H = Math.ceil(BOUNDS.y1) + m - y0;
    const ok = new Uint8Array(W * H), kept = new Uint8Array(W * H), out = new Uint8Array(W * H), path = new Float32Array(W * H);
    // (what the sited buildings stand on, with their margins, paths and land; and all the sites of one still to come)
    const held = new Set();
    for (const id of SITE_ORDER) for (const c of Number.isInteger(V[id]) ? [siteOf(id)] : SITES[id]) if (c) for (const q of siteArea(c)) held.add(q);
    const things = (this.world?.village?.objects || []).map(o => (o.fx ? { x0: o.fx[0], y0: o.fy[0], x1: o.fx[1], y1: o.fy[1] } : { x0: o.x, y0: o.y, x1: o.x, y1: o.y }));
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const tx = x0 + i, ty = y0 + j, cx = tx + 0.5, cy = ty + 0.5, town = inBounds(cx, cy);
      if (inPlot(tx, ty) || held.has(keyOf(tx, ty))) continue;
      // (out of the village land: dry, and no road on it)
      if (!town && (!inPlanet(cx, cy) || w.natWater(cx, cy) || w.gen?.roads?.bits(tx, ty))) continue;
      const why = townDigWhy(tx, ty);
      // (free grass, or the edges of a garden or of the inn's yard; nothing else of the village's)
      if (why && !why.startsWith('why.dig.garden') && why !== 'why.dig.tavern_yard') continue;
      if (Object.values(HOUSES).some(h => houseStands(h) && near(tx, ty, h, 1, 2)) || near(tx, ty, TAVERN, 1, 2) || near(tx, ty, BATHS, 1, 1)) continue;
      if (Object.values(BUILT).some(r => near(tx, ty, r, 1, 2))) continue;
      if (PUMP.on && (Math.hypot(cx - PUMP.x - 0.5, cy - PUMP.y - 0.5) < 2.5 || Math.hypot(cx - PUMP.bay.x, cy - PUMP.bay.y) < 3)) continue;
      if (things.some(r => cx > r.x0 - 1.5 && cx < r.x1 + 1.5 && cy > r.y0 - 1.5 && cy < r.y1 + 1.5)) continue;
      const n = j * W + i;
      ok[n] = 1; kept[n] = town && why ? 1 : 0; out[n] = town ? 0 : 1; path[n] = pathToTile(tx, ty);
    }
    // The candidates (at least half of each on the village land), the best first: more land the village keeps today, then by a
    // path (within V_PATH), then nearer one, then in the scan's order
    const cands = [];
    for (let y = y0; y + V_SIZE <= y0 + H; y += V_STEP) for (let x = x0; x + V_SIZE <= x0 + W; x += V_STEP) {
      let n = 0, o = 0, d = Infinity, good = true;
      for (let j = y - y0; j < y - y0 + V_SIZE && good; j++) for (let i = x - x0; i < x - x0 + V_SIZE; i++) { const q = j * W + i; if (!ok[q]) { good = false; break; } n += kept[q]; o += out[q]; d = Math.min(d, path[q]); }
      if (good && o * 2 <= V_SIZE * V_SIZE) cands.push({ x0: x, y0: y, x1: x + V_SIZE, y1: y + V_SIZE, k: 'village', n, d, by: d <= V_PATH ? 1 : 0, o: cands.length });
    }
    cands.sort((a, b) => b.n - a.n || b.by - a.by || a.d - b.d || a.o - b.o);
    return (this.grid = { sig, x0, y0, W, H, ok, path, cands });
  }
  // Is a village plot's land still clear of what the village has?
  villageOk(l) {
    const G = this.villageGrid();
    for (let ty = l.y0; ty < l.y1; ty++) for (let tx = l.x0; tx < l.x1; tx++) { const i = tx - G.x0, j = ty - G.y0; if (i < 0 || j < 0 || i >= G.W || j >= G.H || !G.ok[j * G.W + i]) return false; }
    return true;
  }
  // The village's plots to add to a list (up to V_MAX of them in all)
  villagePick(list) {
    const w = this.world, G = this.villageGrid(), out = [];
    let have = list.filter(l => l.k === 'village').length;
    for (const c of G.cands) {
      if (have >= V_MAX) break;
      const id = `v${c.x0}_${c.y0}`;
      if (list.some(l => l.id === id) || [...list, ...out].some(l => overlaps(l, c, V_GAP)) || siteBusy(w, free(c), SKIP)) continue;
      // (its sign on the edge nearest the path)
      let sign = null, best = Infinity;
      for (let ty = c.y0; ty < c.y1; ty++) for (let tx = c.x0; tx < c.x1; tx++) {
        if (tx !== c.x0 && tx !== c.x1 - 1 && ty !== c.y0 && ty !== c.y1 - 1) continue;
        const d = G.path[(ty - G.y0) * G.W + tx - G.x0];
        if (d < best) { best = d; sign = [tx, ty]; }
      }
      const mx = (c.x0 + c.x1) / 2, my = (c.y0 + c.y1) / 2;
      const view = Math.hypot((mx - POND.x) / (POND.rx + 9), (my - POND.y) / (POND.ry + 9)) < 1 ? 'pond' : Math.hypot((mx - PLAZA.x) / (PLAZA.rx + 9), (my - PLAZA.y) / (PLAZA.ry + 9)) < 1 ? 'plaza' : null;
      out.push({ id, k: 'village', x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, sign, view, price: V_PRICE });
      have++;
    }
    return out;
  }

  // ---------- the country's ----------
  wildReady() { const g = this.game; return !!(g.places?.places1 && g.places.sites && this.world.gen?.roads); }
  // A few candidates a frame; at the end the record has them (w: 1, even with fewer than W_MAX: never looked for again but to
  // replace one)
  huntStep() {
    const H = this.hunt, list = this.rec.list, t0 = performance.now();
    for (let n = 0; n < W_PER_FRAME && H.i < W_TRIES; n++) {
      if (list.filter(l => l.k === 'wild').length + H.found.length >= W_MAX) { H.i = W_TRIES; break; }
      const i = H.i++;
      if (list.some(l => l.id === `w${i}`)) continue;
      const c = this.wildCandidate(i, [...list, ...H.found]);
      if (c) H.found.push(c);
      if (performance.now() - t0 > W_MS) break;
    }
    if (H.i < W_TRIES) return;
    this.hunt = null;
    const now = this.rec.list;
    this.set({ ...this.rec, list: [...now, ...H.found.filter(c => !now.some(l => l.id === c.id || overlaps(l, c, W_GAP)))], w: 1 });
    this.houseStep();
  }
  // Candidate i of this world (the same for the same world): a plot, or null
  wildCandidate(i, taken) {
    const w = this.world, gen = w.gen, R = gen.roads, P = this.game.places, seed = w.seed | 0;
    const a = ihash(seed, i, 7311) * Math.PI * 2, r = W_R0 + ihash(seed, i, 7313) * (W_R1 - W_R0);
    const x0 = Math.round(CENTER.x + Math.cos(a) * r) - W_SIZE / 2, y0 = Math.round(CENTER.y + Math.sin(a) * r) - W_SIZE / 2, x1 = x0 + W_SIZE, y1 = y0 + W_SIZE;
    const c = { x0, y0, x1, y1, k: 'wild' }, mx = x0 + W_SIZE / 2, my = y0 + W_SIZE / 2;
    if (!inPlanet(x0 - 2, y0 - 2) || !inPlanet(x1 + 2, y1 + 2) || taken.some(l => overlaps(l, c, W_GAP))) return null;
    if (overlaps(c, BOUNDS, 30)) return null;   // (far from the village)
    // (firm, dry land: not marsh nor ice. Roads are few out there: one near is not needed, the sign then faces the village)
    const land = b => b === B.MEADOW || b === B.FOREST || b === B.PINES || b === B.BEACH || b === B.DESERT || b === B.ROCKY || b === B.SNOW;
    if (!land(gen.biomeAt(mx, my)) || P.sites.near(mx, my, 60).length) return null;
    let lo = Infinity, hi = -Infinity;   // (the ground as walked, with the dells and the mesas: mesas.js)
    for (let j = 0; j <= 4; j++) for (let k = 0; k <= 4; k++) { const h = groundAt(this.game, x0 + k * W_SIZE / 4, y0 + j * W_SIZE / 4); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    if (hi - lo > 1.5) return null;
    for (let ty = y0; ty < y1; ty++) for (let tx = x0; tx < x1; tx++) {
      if (!land(gen.biomeAt(tx + 0.5, ty + 0.5)) || w.water(tx + 0.5, ty + 0.5) || R.bits(tx, ty)) return null;
      if (w.layers.some(l => l !== this.layer && l.blocks?.(tx, ty))) return null;
    }
    if (siteBusy(w, free(c), SKIP)) return null;
    // (its sign on the edge nearest a road, which must be near)
    let sign = null, best = W_ROAD + 1;
    for (const [sx, sy, dx, dy] of [[mx, y1 - 1, 0, 1], [mx, y0, 0, -1], [x1 - 1, my, 1, 0], [x0, my, -1, 0]]) {
      for (let s = 1; s < best; s++) if (R.bits(sx + dx * s, sy + dy * s) & 1) { best = s; sign = [sx, sy]; break; }
    }
    if (!sign) {   // (no road near: on the edge that faces the village)
      const vx = CENTER.x - mx, vy = CENTER.y - my;
      sign = Math.abs(vx) > Math.abs(vy) ? [vx > 0 ? x1 - 1 : x0, my] : [mx, vy > 0 ? y1 - 1 : y0];
    }
    const view = this.viewOf(mx, my);
    return { id: `w${i}`, k: 'wild', x0, y0, x1, y1, sign, view, price: W_PRICE + (view ? W_VIEW : 0) };
  }
  // What one sees from there: water in two directions or more within 40 m (the sea, a lake, a river), high over the land 48 m
  // round (a hill), or low land below in three directions (a valley); or null
  viewOf(x, y) {
    const w = this.world, gen = w.gen, g = this.game, h0 = groundAt(g, x, y);   // (the ground as walked: mesas.js)
    let sum = 0, low = 0, sea = 0, lake = 0, river = 0;
    for (const [dx, dy] of RING8) {
      const h = groundAt(g, x + dx * 48, y + dy * 48);
      sum += h;
      if (h0 - h >= 6) low++;
      for (let d = 10; d <= 40; d += 10) {
        const px = x + dx * d, py = y + dy * d, b = gen.biomeAt(px, py);
        if (b === B.LAKE) { lake++; break; }
        if (b === B.SHALLOW && w.riverAt?.(px, py)) { river++; break; }
        if (b === B.OCEAN || b === B.SHALLOW) { sea++; break; }
      }
    }
    if (sea + lake + river >= 2) return sea >= lake && sea >= river ? 'sea' : lake >= river ? 'lake' : 'river';
    if (h0 - sum / 8 >= 4) return 'hill';
    return low >= 3 ? 'valley' : null;
  }

  // ---------- the sign ----------
  signNear(p, r) {
    let best = null, bd = r;
    for (const l of this.rec.list) { const d = Math.hypot(nearX(l.sign[0] + 0.5, p.x) - p.x, l.sign[1] + 0.5 - p.y); if (d < bd) { bd = d; best = l; } }
    return best;
  }
  action(l) {
    const d = this.deedOf(l), house = !!l.h && HOUSES_ON;
    if (!d) return { text: t(house ? 'homes.action_buy' : 'lots.action_buy', { n: l.price }), run: () => { this.offer(l).catch(e => reportFault(e, 'Lots.offer')); } };
    const mine = this.mayBuildBy(d, me());
    if (house) return { text: mine ? t('homes.action_yours') : t('homes.action_owned', { name: this.nameOf(d) }), run: () => { Audio.blip(); hud.toast(mine ? t('homes.yours_info') : t('homes.whose', { name: this.nameOf(d) })); } };
    return { text: mine ? t('lots.action_yours') : t('lots.action_owned', { name: this.nameOf(d) }), run: () => { Audio.blip(); hud.toast(mine ? t('lots.yours_info') : t('lots.whose', { name: this.nameOf(d) })); } };
  }
  // Without a mouse (touch, E): the sign in reach
  interact(p, sc) {
    if (!this.on || sc !== this.world || !p) return null;
    const l = this.signNear(p, REACH);
    return l ? this.action(l) : null;
  }
  // With a mouse: the signs near, aimed at
  aimables(p, sc, box) {
    if (!this.on || sc !== this.world || !p) return null;
    const out = [];
    for (const l of this.rec.list) {
      const x = nearX(l.sign[0] + 0.5, p.x), y = l.sign[1] + 0.5;
      if (Math.hypot(x - p.x, y - p.y) < 10) out.push({ kind: 'sys', box: box(x, y, 0.5, 0.5, 0, 1.7), act: () => this.action(l) });
    }
    return out;
  }
  // The offer, at the sign: how big, what it looks onto, and the price; bought, it is yours (alone, as the host or on the world
  // server, at once; a guest asks whoever decides, with the coins held back meanwhile)
  async offer(l) {
    const g = this.game, w = this.world;
    if (this.deedOf(l) || this.esc.some(e => e.live)) return;
    if (this.busy(l)) { Audio.error(); hud.toast(t('lots.busy'), 'warn'); return; }
    const price = l.price, ok = g.money >= price, H = HOUSES_ON ? l.h : null, T = this.decides() ? g.loans?.offerOf('home', price) : null;   // (a guest pays it whole: its request may take a while)
    const what = H ? t('homes.offer', { w: H.x1 - H.x0, h: H.y1 - H.y0, lw: l.x1 - l.x0, lh: l.y1 - l.y0, n: price }) : t('lots.offer', { w: l.x1 - l.x0, h: l.y1 - l.y0, n: price });
    const text = [what, l.view ? t(`lots.view.${l.view}`) : '', l.k === 'village' ? t('lots.offer_village') : '', ok ? '' : t('lots.poor', { n: price }), ok || T || !this.decides() ? '' : g.loans?.tell('home', price)].filter(Boolean).join(' ');
    const opts = [...(ok ? [['pay', t('lots.yes', { n: price })]] : []), ...(T ? [['loan', g.loans.label(T)]] : []), ['', t(ok || T ? 'npc.nilo.not_now' : 'npc.nilo.later')]];
    const pick = opts[await hud.ask(t('lots.sign'), text, opts.map(o => o[1]))]?.[0];
    if (!pick || this.deedOf(l) || (pick === 'pay' && g.money < price) || this.byId(l.id)?.price !== price || this.esc.some(e => e.live)) return;
    const key = keyOf(...l.sign), k = chunkKey(...l.sign), q = randomId(), c = { key, id: l.id, nm: g.player?.name || '', pr: price, q };
    if (this.decides()) {
      const [cx, cy] = xyOf(k), d = w.delta(cx, cy, true);
      let done = false;
      try { done = !!CLAIMS.lot_buy(g, { by: me(), k: 'lot_buy', ...c }, d, k, {}); } catch (e) { reportFault(e, 'Lots.buy'); }
      const L = done && pick === 'loan' ? g.loans.take('home', `lot ${l.id}`, t(H ? 'loan.of.cottage' : 'loan.of.plot'), price) : null;
      if (!done) { hud.toast(t(this.deedOf(l) || !this.busy(l) ? 'lots.taken' : 'lots.busy'), 'warn'); return; }
      w.note(cx, cy);
      g.addMoney(-price);
      this.bought(l.id); g.loans?.done(L);
      return;
    }
    g.addMoney(-price);
    const e = { q, key, id: l.id, pr: price, wk: this.worldTag(), at: g.time, live: true };
    this.esc.push(e);
    g.onSave?.();
    e.n = g.barrow.claim('lot_buy', k, c, v => { if (v) this.finish(e, v); else { e.live = false; e.at = g.time; } });
  }
  bought(id) { Audio.unlock(); hud.toast(t(HOUSES_ON && this.byId(id)?.h ? 'homes.bought' : 'lots.bought'), 'good'); this.touched(); this.game.onSave?.(); }
  // A request answered: bought, or the coins back (a house laid on it meanwhile: its price is another now)
  finish(e, v) {
    const g = this.game, i = this.esc.indexOf(e);
    if (i >= 0) this.esc.splice(i, 1);
    if (v.ok) this.bought(e.id);
    else { const l = this.byId(e.id), free = l && !this.deedOf(l); g.addMoney(e.pr); hud.toast(t(free && l.price > e.pr ? 'homes.price_back' : free && l.price < e.pr ? 'lots.price_less' : free && this.busy(l) ? 'lots.busy_back' : 'lots.taken'), 'warn'); g.onSave?.(); }
  }
  // Which world a request was made in: the shared one (playing together) or your own. Every world has the same seed, so
  // that cannot tell them apart; a request is only settled in its own (your own never refunds one the shared world sold)
  worldTag() { return this.game.live?.joined ? 'shared' : 'solo'; }
  // Requests whose answer did not come (cut off, a reload): what the deed says of them; with nothing, the coins back. Those of
  // another world wait for it
  limbo() {
    const g = this.game, L = g.live, w = this.world;
    if (!this.esc.length || !w || (L?.joined && !this.decides() && !L.hostConn)) return;
    const wk = this.worldTag();
    for (const e of [...this.esc]) {
      if (e.live || g.time - e.at < LIMBO_WAIT || (typeof e.wk === 'string' && e.wk !== wk)) continue;
      const d = w.deltas.get(chunkKey(...xyOf(e.key))), deed = d?.lot?.[e.key], c = e.n && d?.claim?.[e.n];
      if (sound(deed) && deed.q === e.q) this.finish(e, { ok: true });
      else if (c && c.ok === undefined && !this.decides()) continue;   // (whoever decides will still answer it)
      else this.finish(e, { ok: false });
    }
  }

  // ---------- playing together (whoever decides) ----------
  // A guest's changes of a chunk, before applying them: the deeds are not theirs to write, nor somebody else's plot theirs to
  // build on, dig, till, take from or paint (the ops may). → { ok, back }, or null when all of it goes
  arbitrate(peer, k, ops) {
    const d = this.world?.deltas.get(k), op = !!this.game.live?.isOp?.(peer?.id), who = peer?.id;
    let ok = null, back = null;
    const no = (i, f, c) => { ok ||= ops.slice(0, i); (back ||= []).push(typeof c !== 'string' ? (d?.[f] !== undefined ? [f, null, structuredClone(d[f])] : [f]) : d?.[f]?.[c] === undefined ? [f, c] : [f, c, structuredClone(d[f][c])]); };
    const foreign = key => { const m = TILE.exec(key); if (!m) return false; const deed = this.holderAt(+m[1], +m[2]); return !!deed && !this.mayBuildBy(deed, who); };   // (a house for sale: the village's)
    for (let i = 0; i < ops.length; i++) {
      const [f, c, v] = ops[i];
      let refuse = f === 'lot';
      if (!refuse && this.on && !op && guarded(f)) {
        if (typeof c === 'string') refuse = foreign(c);
        else {   // (a whole layer: refused if it changes anything on somebody else's plot)
          const was = isMap(d?.[f]) ? d[f] : {}, now = isMap(v) ? v : {};
          refuse = [...new Set([...Object.keys(was), ...Object.keys(now)])].some(q => JSON.stringify(was[q]) !== JSON.stringify(now[q]) && foreign(q));
        }
      }
      if (refuse) no(i, f, c);
      else ok?.push(ops[i]);
    }
    return back ? { ok, back } : null;
  }
}

// ---------- on the maps ----------
// The plots for sale (only in land you have explored) and yours or your couple's. (Where a route to each goes: kept apart, by
// id, the same object while its sign stays: the record itself is the world's, saved and sent as it is)
const TO = new Map();
blips.source('lots', (out, { game, ours }) => {
  const L = game.lots;
  if (!L?.on) return;
  for (const l of L.rec.list) {
    const d = L.deedOf(l), x = (l.x0 + l.x1) / 2, y = (l.y0 + l.y1) / 2;
    if (d ? !ours(d.by) : !game.mapSeen?.has(chunkKey(x, y))) continue;
    // (a house: yours or your couple's, a home on the maps, by its door; for sale, a house's mark. lothouses.js)
    const H = HOUSES_ON ? l.h : null, home = !!H && !!d, b = out.add(home ? 'home' : 'lot', home ? (H.x0 + H.x1) / 2 : x, home ? (H.y0 + H.y1) / 2 : y);
    if (!home) b.r = (l.x1 - l.x0) / 2;
    if (home) { b.name = d.by === me() ? t('map.home_second') : t('map.home_partner', { name: L.nameOf(d) }); b.who = d.by; }
    else if (d) { b.color = '#8fd6a8'; b.name = t('map.lot_yours'); b.who = d.by; }
    else { b.name = t(H ? 'map.house_sale' : 'map.lot_sale'); b.sub = t('lots.price', { n: l.price }); if (H) b.glyph = 'house'; }
    const [tx, ty] = home ? H.at : [l.sign[0] + 0.5, l.sign[1] + 0.5];
    let to = TO.get(l.id);
    if (!to || to.x !== tx || to.y !== ty) TO.set(l.id, (to = { x: tx, y: ty, kind: 'point' }));
    b.to = to;
  }
});
