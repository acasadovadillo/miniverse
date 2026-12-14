// Trade between the hamlets and the village (ROADMAP FASE 6 «Comercio entre ellos»). Each hamlet keeps a small stock of two
// lines (hamletlife.js GOODS): its own goods ('own': up with what it makes, down with what it sells and what a trader carries
// out) and what it lacks ('want': down with what it eats and uses, up when the cart from the village brings it). Once a day a
// trader goes between the hamlet and the village: out with its surplus when it has piled up, back with what it is short of.
// A bad day on the road (a storm, wolves) holds the delivery up: the shortage grows and the price with it, and its own goods,
// not carried out, pile up and go cheaper. Prices at its stall follow the stock, within bounds (STOCK_LOW..STOCK_HIGH).
// Nothing is saved or sent: the stock is worked out from the hamlet's id and the world's day (the last WINDOW days played
// through), once per hamlet and day, the same in every game, so a guest sees the host's prices.
// ?comercioaldeas=0: only hamletlife.js's fixed factors, as before.
import { ihash } from './util.js';
import { apagada } from './opciones.js';

export const TRADE_ON = !apagada('comercioaldeas');
export const STOCK_LOW = 0.8, STOCK_HIGH = 1.3;    // the price factor of a glut and of a shortage
const SELL_LOW = 0.9, SELL_HIGH = 1.15;            // (on what it pays you: narrower)
const CAP = 20, MID = 10, SPAN = 0.3;              // the stock's top, its usual level, how far the price moves at 0 or 2·MID
const WINDOW = 12;                                 // days played through to reach today's stock
const SHIP_AT = 14, SHIP = 6;                      // its own goods: so many on hand, a trader carries so many out
const ORDER_AT = 6, ORDER = 7;                     // what it lacks: so few left, the cart brings so many
const BAD_P = 0.14;                                // the chance of a bad day on its road
const SALT = 7411;

const cache = new Map();   // poi id → its day's state (one per hamlet and day)
// The day's state of a hamlet: { day, own, want, bad ('storm' | 'wolves' | null, today), late (days the delivery is overdue),
// shipped (a trader carried its goods out today), came (the cart came today), ownK, wantK }
export function stockOf(id, day) {
  let S = cache.get(id);
  if (S?.day === day) return S;
  if (!S) { if (cache.size > 64) cache.delete(cache.keys().next().value); S = { day: 0, own: 0, want: 0, bad: null, late: 0, shipped: false, came: false, ownK: 1, wantK: 1 }; cache.set(id, S); }
  let own = MID, want = MID, late = 0, bad = null, shipped = false, came = false;
  for (let d = day - WINDOW; d <= day; d++) {
    const r = k => ihash(id, d * 8 + k, SALT);
    bad = r(0) < BAD_P ? (r(1) < 0.6 ? 'storm' : 'wolves') : null;
    own = Math.min(CAP, own + 2 + (r(2) < 0.5 ? 1 : 0)) - 1 - (r(3) < 0.4 ? 1 : 0);
    want = Math.max(0, want - 1 - (r(4) < 0.5 ? 1 : 0));
    shipped = came = false;
    if (own >= SHIP_AT && !bad) { own -= SHIP; shipped = true; }
    if (want <= ORDER_AT) { if (bad) late++; else { want = Math.min(CAP, want + ORDER); came = true; late = 0; } }
    own = Math.max(0, own);
  }
  S.day = day; S.own = own; S.want = want; S.bad = bad; S.late = late; S.shipped = shipped; S.came = came;
  S.ownK = kOf(own, STOCK_LOW, STOCK_HIGH); S.wantK = kOf(want, STOCK_LOW, STOCK_HIGH);
  return S;
}
// Scarce dearer, a glut cheaper
const kOf = (s, lo, hi) => Math.max(lo, Math.min(hi, 1 + (MID - s) / MID * SPAN));
// The stock's factor on what one buys at its stall: line 'own' or 'want' (null: neither, 1)
export const stockBuyK = (id, day, line) => (!TRADE_ON || !line ? 1 : line === 'own' ? stockOf(id, day).ownK : stockOf(id, day).wantK);
// …and on what it pays you for it (narrower: a shortage pays a little more, a glut a little less)
export const stockSellK = (id, day, line) => (!TRADE_ON || !line ? 1 : Math.max(SELL_LOW, Math.min(SELL_HIGH, stockBuyK(id, day, line))));
// How a line stands, in a word: 'scarce', 'glut' or 'normal'
export const levelOf = k => (k > 1.08 ? 'scarce' : k < 0.89 ? 'glut' : 'normal');
