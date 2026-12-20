// Trade between the hamlets and the village (ROADMAP FASE 6 «Comercio entre ellos»). Each hamlet keeps a small stock of two
// lines (hamletlife.js GOODS): its own goods ('own': up with what it makes, down with what it sells and what a trader carries
// out) and what it lacks ('want': down with what it eats and uses, up when the cart from the village brings it). Once a day a
// trader goes between the hamlet and the village: out with its surplus when it has piled up, back with what it is short of.
// A bad day on the road holds the delivery up: the day's real weather where the hamlet is (moreweather.js, or time.js
// weatherFor with ?masclima=0; at the cart's hour, CART_H): a storm or heavy snow; or wolves, only in winter (long nights on
// the road) or on a forest road: the shortage grows and the price with it, and its own goods,
// not carried out, pile up and go cheaper. Prices at its stall follow the stock, within bounds (STOCK_LOW..STOCK_HIGH).
// Nothing is saved or sent: the stock is worked out from the hamlet's id and the world's day (the last WINDOW days played
// through), once per hamlet and day, the same in every game, so a guest sees the host's prices.
//   The village keeps a small stock of what the hamlets send it, by trade (TRADES; villageStock): up when a cart comes in (not on a
// bad day on its own road), down with what it uses each day. It moves Rosa's prices of those goods a little (VILLAGE_LOW..
// VILLAGE_HIGH; the low end counts in economy.js's resale line: hamletlife.js setVillageLow) and gives the chatter a word.
//   Hamlets near each other (LINK_R) deal straight too, with no village between: when one makes what the other lacks (dealsOf), on
// some days (DEAL_P, by the pair and the day) a mule load goes from one to the other, if the road between them is open: DEAL less
// of its own goods at one, DEAL more of what it lacks at the other, on the same day for both.
// The weather is the world's (its seed, the host's day 0: game.days.base), so a guest works out the same delays.
// ?comercioaldeas=0: only hamletlife.js's fixed factors, as before.
import { ihash } from './util.js';
import { apagada } from './opciones.js';
import { seasonOf } from './time.js';
import { B, biomeAt } from './world/biomes.js';
import { southOf, dxOf } from './world/planet.js';

export const TRADE_ON = !apagada('comercioaldeas');
export const STOCK_LOW = 0.8, STOCK_HIGH = 1.3;    // the price factor of a glut and of a shortage
const SELL_LOW = 0.9, SELL_HIGH = 1.15;            // (on what it pays you: narrower)
const CAP = 20, MID = 10, SPAN = 0.3;              // the stock's top, its usual level, how far the price moves at 0 or 2·MID
const WINDOW = 12;                                 // days played through to reach today's stock
const SHIP_AT = 14, SHIP = 6;                      // its own goods: so many on hand, a trader carries so many out
const ORDER_AT = 6, ORDER = 7;                     // what it lacks: so few left, the cart brings so many
const BAD_P = 0.14;                                // the chance of a bad day on its road (before the world's weather is known)
const CART_H = 10;                                 // the local hour the cart is on the road
const HEAVY_SNOW = 0.5;                            // of the snowy days, those heavy enough to stop a cart
const WOLF_WINTER = 0.08, WOLF_FOREST = 0.04;      // the chance of wolves on the road: winter nights, a forest road
const STORMY = { tormenta: 1, granizo: 1, ventisca: 1 };
const SALT = 7411;
export const LINK_R = 800;                         // m between two hamlets that deal straight
const DEAL_P = 0.22, DEAL = 2, L_SALT = 7417;      // the chance of a deal on a day, and its load
// The village's stock of each trade's goods: its usual level and top, a cart's load, the chance a cart of that trade comes on a
// day, the level that is a shortage, and how far its price at Rosa's moves (bounded)
export const TRADES = ['fishing', 'shepherds', 'woodcutters', 'miners', 'farmers'];
const V_MID = 8, V_CAP = 16, V_LOAD = 4, V_ARRIVE = 0.42, V_SHORT = 3, V_SPAN = 0.08, V_SALT = 7413;
export const VILLAGE_LOW = 0.96, VILLAGE_HIGH = 1.06;
const V_SELL = [0.97, 1.04];                       // (on what Rosa pays you for them: narrower)
const VILLAGE = { x: 21, y: 30 };                  // (moreweather.js HOME)

// Whom each trade sells to: those that lack what it makes (hamletlife.js GOODS)
const SELLS = { fishing: ['shepherds', 'farmers'], shepherds: ['farmers'], woodcutters: ['fishing', 'miners'], miners: [], farmers: [] };
// The neighbours a hamlet deals with: [{ key, out (it sells to them; if not, they sell to it), x, y (half way), h (the pair's
// number) }], worked out once per hamlet and world (explore.js warmMore has their plans ready): the same in every game
const NONE = [], links = new Map();
let linksOf = null, linksAt = -1;
export function dealsOf(poi) {
  const P = game?.places;
  if (!P?.sites || !poi?.form || !poi.key) return NONE;
  if (linksOf !== P.sites || linksAt !== P.version) { links.clear(); linksOf = P.sites; linksAt = P.version; }
  let L = links.get(poi.key);
  if (L) return L;
  L = [];
  const sp = P.planOf(poi)?.specialty;
  for (const s of sp ? P.sites.near(poi.x, poi.y, LINK_R, ['aldea']) : NONE) {
    const q = s.key === poi.key ? null : P.poiOf(s.key);
    if (!q?.form || q.kind !== 'aldea') continue;
    const sq = P.planOf(q)?.specialty, out = !!SELLS[sp]?.includes(sq);
    if (!out && !SELLS[sq]?.includes(sp)) continue;
    const a = poi.key < q.key ? poi : q, b = a === poi ? q : poi;
    L.push({ key: q.key, out, x: a.x + dxOf(b.x, a.x) / 2, y: (a.y + b.y) / 2, h: Math.floor(ihash(a.id, 61, L_SALT) * 1e6) + Math.floor(ihash(b.id, 62, L_SALT) * 1e6) });
  }
  links.set(poi.key, L);
  return L;
}
// Does that pair deal on day d? (the same asked from either end: its number, the day, the road half way)
const dealOn = (K, d) => ihash(K.h, d, L_SALT) < DEAL_P && !badDay(K.x, K.y, d, k => ihash(K.h, d * 8 + k, L_SALT + 2), false, southOf(K.x, K.y));

// The game whose world and clock give the weather (explore.js); null: not yet, the old draws
let game = null;
export const tradeWith = g => { game = g; };
// What the day's states were worked out with: the world's seed and its day 0 (-1: no weather known)
const keyOf = () => (game?.days && game.world ? (game.world.seed | 0) * 100003 + game.days.base : -1);
// The weather on the road at (x, y) on the real day rd, at the cart's hour
function roadWx(x, y, rd) {
  const T = game.days, d = rd - T.base;
  if (d <= 0) return 'sol';   // (the first day, as time.js)
  return T.more ? T.more.weatherAt(d, CART_H, x, y) : T.weatherFor(d);
}
let seasonDay = NaN, seasonNow = 0;
const seasonAt = rd => { if (rd !== seasonDay) { seasonDay = rd; seasonNow = seasonOf(rd).season; } return seasonNow; };
// Why the road at (x, y) is shut on day rd ('storm', 'snow', 'wolves' or null): its weather, and wolves in winter or in a forest
function badDay(x, y, rd, r, forest, south) {
  const w = roadWx(x, y, rd);
  if (STORMY[w]) return 'storm';
  if (w === 'nieve' && r(1) < HEAVY_SNOW) return 'snow';
  const winter = (seasonAt(rd) + (south ? 2 : 0)) % 4 === 3;
  return (winter || forest) && r(0) < (winter ? WOLF_WINTER : WOLF_FOREST) ? 'wolves' : null;
}

const cache = new Map();   // poi id → its day's state (one per hamlet and day)
// The day's state of a hamlet (poi: { id, x, y }): { day, own, want, bad ('storm' | 'snow' | 'wolves' | null, today), late (days
// the delivery is overdue), shipped (a trader carried its goods out today), came (the cart came today), sold / got (the key of
// the neighbour it sold a load to or got one from today, or null), ownK, wantK }
export function stockOf(poi, day) {
  const id = poi.id, key = keyOf();
  let S = cache.get(id);
  if (S?.day === day && S.key === key) return S;
  if (!S) { if (cache.size > 64) cache.delete(cache.keys().next().value); S = { day: 0, key: -1, own: 0, want: 0, bad: null, late: 0, shipped: false, came: false, sold: null, got: null, ownK: 1, wantK: 1 }; cache.set(id, S); }
  const W = key !== -1 ? game.world : null, forest = !!W && isForest(biomeAt(poi.x, poi.y, W.gen?.seed ?? W.seed)), south = southOf(poi.x, poi.y);
  const near = W ? dealsOf(poi) : NONE;
  let own = MID, want = MID, late = 0, bad = null, shipped = false, came = false, sold = null, got = null;
  for (let d = day - WINDOW; d <= day; d++) {
    const r = k => ihash(id, d * 8 + k, SALT);
    bad = W ? badDay(poi.x, poi.y, d, r, forest, south) : r(0) < BAD_P ? (r(1) < 0.6 ? 'storm' : 'wolves') : null;
    own = Math.min(CAP, own + 2 + (r(2) < 0.5 ? 1 : 0)) - 1 - (r(3) < 0.4 ? 1 : 0);
    want = Math.max(0, want - 1 - (r(4) < 0.5 ? 1 : 0));
    shipped = came = false;
    if (own >= SHIP_AT && !bad) { own -= SHIP; shipped = true; }
    if (want <= ORDER_AT) { if (bad) late++; else { want = Math.min(CAP, want + ORDER); came = true; late = 0; } }
    // (its deals with the neighbours: today's, whom with)
    sold = got = null;
    for (const K of near) if (dealOn(K, d)) { if (K.out) { own -= DEAL; sold = K.key; } else { want = Math.min(CAP, want + DEAL); got = K.key; } }
    own = Math.max(0, own);
  }
  S.day = day; S.key = key; S.own = own; S.want = want; S.bad = bad; S.late = late; S.shipped = shipped; S.came = came; S.sold = sold; S.got = got;
  S.ownK = kOf(own, STOCK_LOW, STOCK_HIGH); S.wantK = kOf(want, STOCK_LOW, STOCK_HIGH);
  return S;
}
const isForest = b => b === B.FOREST || b === B.PINES;
// Scarce dearer, a glut cheaper
const kOf = (s, lo, hi) => Math.max(lo, Math.min(hi, 1 + (MID - s) / MID * SPAN));
// The stock's factor on what one buys at its stall (poi): line 'own' or 'want' (null: neither, 1)
export const stockBuyK = (poi, day, line) => (!TRADE_ON || !line ? 1 : line === 'own' ? stockOf(poi, day).ownK : stockOf(poi, day).wantK);
// …and on what it pays you for it (narrower: a shortage pays a little more, a glut a little less)
export const stockSellK = (poi, day, line) => (!TRADE_ON || !line ? 1 : Math.max(SELL_LOW, Math.min(SELL_HIGH, stockBuyK(poi, day, line))));

// The village's stock of each trade's goods (as TRADES) on the real day `day`, reused: { day, s (levels), came (a cart of that
// trade came in today), short (below V_SHORT today), wasShort (yesterday), k (the price factor at Rosa's), bad (why its road
// was shut today, or null) }. Worked out once a day, the same in every game
const vill = { day: NaN, key: -2, s: TRADES.map(() => 0), came: TRADES.map(() => false), short: TRADES.map(() => false), wasShort: TRADES.map(() => false), k: TRADES.map(() => 1), bad: null };
export function villageStock(day) {
  const key = keyOf();
  if (vill.day === day && vill.key === key) return vill;
  vill.day = day; vill.key = key;
  const n = TRADES.length, south = southOf(VILLAGE.x, VILLAGE.y);
  for (let i = 0; i < n; i++) vill.s[i] = V_MID;
  for (let d = day - WINDOW; d <= day; d++) {
    const r = k => ihash(d, k, V_SALT), bad = key !== -1 ? badDay(VILLAGE.x, VILLAGE.y, d, r, false, south) : r(0) < BAD_P ? 'storm' : null;
    if (d === day) vill.bad = bad;
    for (let i = 0; i < n; i++) {
      const q = k => ihash(d, 16 + i * 4 + k, V_SALT), came = !bad && q(0) < V_ARRIVE;
      let s = vill.s[i] - 1 - (q(1) < 0.4 ? 1 : 0) + (came ? V_LOAD : 0);
      vill.s[i] = s = Math.max(0, Math.min(V_CAP, s));
      if (d === day - 1) vill.wasShort[i] = s <= V_SHORT;
      if (d === day) { vill.came[i] = came; vill.short[i] = s <= V_SHORT; vill.k[i] = Math.max(VILLAGE_LOW, Math.min(VILLAGE_HIGH, 1 + (V_MID - s) / V_MID * V_SPAN)); }
    }
  }
  return vill;
}
// Its factor at Rosa's on the goods of trade sp: on what she sells, and (narrower) on what she pays (1: not a trade's goods)
export const villageBuyK = (sp, day) => { const i = TRADE_ON && sp ? TRADES.indexOf(sp) : -1; return i < 0 ? 1 : villageStock(day).k[i]; };
export const villageSellK = (sp, day) => Math.max(V_SELL[0], Math.min(V_SELL[1], villageBuyK(sp, day)));
// How a line stands, in a word: 'scarce', 'glut' or 'normal'
export const levelOf = k => (k > 1.08 ? 'scarce' : k < 0.89 ? 'glut' : 'normal');
