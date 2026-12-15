// Life and trade in the other places (ROADMAP FASE 6 «Dar vida a otros pueblos y majadas», «Comercio entre ellos»). Each hamlet
// lives off its trade, which its land gave it (world/hamlets.js hamletPlan: fish on the coast, wood in the forests, wool in the
// hills, ore by a mine, crops elsewhere): what it makes, its stall sells cheaper (SPECIAL_K), and what it lacks it pays more for
// (WANT_K). Once a week, on a day of its own, it holds its market in the morning (MARKET_H): a little cheaper still, a little
// more paid, and its people at the stall instead of at work. Its folk eat at their doorstep at midday, and in their talk they
// tell what goes on in the village (gossip.js, a day late: news walks) and what another hamlet sells and wants.
// Nothing of it is saved or sent: all of it comes from the hamlet's id and the world's day, the same in every game, so a guest
// sees the prices and the market its host does. The economy's rules stay: the glut (glut.js) on top, and nothing is bought at a
// stall to be sold back for more (economy.js setHamletLow: these discounts count in the resale line).
// ?aldeasvivas=0: prices, routines and talk as before.
import { ihash } from './util.js';
import { apagada } from './opciones.js';
import { classOf } from './bizrules.js';
import { setHamletLow, setVillageLow } from './economy.js';
import { someOf } from './talktopics.js';
import { DAY_MS } from './time.js';
import { dxOf } from './world/planet.js';
import { dirOf8 } from './lookout.js';
import { t, tList, formatMessage } from './i18n.js';
import { TRADE_ON, STOCK_LOW, TRADES, VILLAGE_LOW, stockOf, stockBuyK, stockSellK, levelOf, villageStock, villageBuyK, villageSellK } from './hamlettrade.js';

export const LIVELY = !apagada('aldeasvivas');
export const SPECIAL_K = 0.8, WANT_K = 1.25;        // its own goods, bought; what it lacks, sold to it
export const MARKET_BUY = 0.9, MARKET_SELL = 1.1;   // on its market day, on top
export const MARKET_H = [8, 14];                    // the market's hours (the hamlet's own hour)
const NEWS_LAG = DAY_MS / 4;                        // (how long the village's news takes to reach a hamlet)
const RUMOUR_R = 3000;                              // (how far they know of another hamlet)
// By trade: what it makes (kinds as bizrules.js classOf, and ids), what it lacks (only what its stall takes: bizrules.js BUYS),
// and the two things its people name (say: one cheap, one wanted)
export const GOODS = {
  fishing: { cheap: { kinds: ['fish'], ids: ['salt'] }, want: { kinds: [], ids: ['madera', 'cuerda'] }, say: ['sardina', 'madera'] },
  shepherds: { cheap: { kinds: ['dairy', 'cloth'], ids: ['lana', 'lana_fina', 'cuero', 'heno', 'fieltro'] }, want: { kinds: [], ids: ['salt'] }, say: ['lana', 'salt'] },
  woodcutters: { cheap: { kinds: [], ids: ['madera', 'tablas', 'carbon', 'bellota', 'pina'] }, want: { kinds: ['meat'], ids: ['cuerda'] }, say: ['madera', 'cuerda'] },
  miners: { cheap: { kinds: ['ore'], ids: ['piedra', 'carbon', 'lingote_cobre', 'lingote_hierro'] }, want: { kinds: ['dish'], ids: ['madera', 'tablas'] }, say: ['lingote_hierro', 'tablas'] },
  farmers: { cheap: { kinds: ['crop', 'fruit'], ids: ['semilla_manzano', 'semilla_calabaza'] }, want: { kinds: ['fish', 'meat'], ids: ['lana'] }, say: ['semilla_manzano', 'lana'] },
};
const of = (L, id) => !!L && (L.ids.includes(id) || L.kinds.includes(classOf(id)));
export const isCheap = (sp, id) => of(GOODS[sp]?.cheap, id);
export const isWanted = (sp, id) => !isCheap(sp, id) && of(GOODS[sp]?.want, id);
// The trade of a hamlet's stall (explore.js shopOf: the farmers' is the trader of always)
const tradeOfShop = sid => (sid === 'viajero' ? 'farmers' : sid.startsWith('hamlet_') ? sid.slice(7) : null);

// Its market's weekday (0 Sunday, as time.js), from its id
export const marketDay = poi => Math.floor(ihash(poi.id, 43, 7177) * 7);
export const weekdayOf = realDay => (((realDay + 4) % 7) + 7) % 7;
// Is its market on now? (at its own hour)
export function marketOn(poi, days) {
  if (!LIVELY || !poi || !days) return false;
  const h = days.hourAt(poi.x);
  return weekdayOf(days.realDay) === marketDay(poi) && h >= MARKET_H[0] && h < MARKET_H[1];
}
// The factor on what one buys there (id) and on what one sells there; with poi and the world's day, its stock too (hamlettrade.js)
export const lineOf = (sp, id) => (isCheap(sp, id) ? 'own' : isWanted(sp, id) ? 'want' : null);
export const buyK = (sp, id, market, poi, day) => (isCheap(sp, id) ? SPECIAL_K : 1) * (market ? MARKET_BUY : 1) * (poi && day != null ? stockBuyK(poi, day, lineOf(sp, id)) : 1);
export const sellK = (sp, id, market, poi, day) => (isWanted(sp, id) ? WANT_K : 1) * (market ? MARKET_SELL : 1) * (poi && day != null ? stockSellK(poi, day, lineOf(sp, id)) : 1);
// (a glut can take a little more off: hamlettrade.js STOCK_LOW, on what it makes or lacks)
if (LIVELY) setHamletLow((sid, id) => { const sp = tradeOfShop(sid); return (sp && isCheap(sp, id) ? SPECIAL_K : 1) * MARKET_BUY * (TRADE_ON && sp && lineOf(sp, id) ? STOCK_LOW : 1); });

// The village's stock of what the hamlets send it (hamlettrade.js villageStock): the trade whose goods a thing is (null: none)
export const tradeOfItem = id => { for (const sp of TRADES) if (isCheap(sp, id)) return sp; return null; };
// Rosa's price of it today, and what she pays for it, by that stock (1: not the hamlets' goods, or ?comercioaldeas=0)
export const villageItemBuyK = (id, day) => (TRADE_ON && day != null ? villageBuyK(tradeOfItem(id), day) : 1);
export const villageItemSellK = (id, day) => (TRADE_ON && day != null ? villageSellK(tradeOfItem(id), day) : 1);
// (a glut at the village can take a little off Rosa's: it counts in the resale line, economy.js)
if (TRADE_ON) setVillageLow(id => (tradeOfItem(id) ? VILLAGE_LOW : 1));
// What the village says of the trade today, for the chatter: { k, what } or null: 'came' (a cart came in: after a shortage first),
// 'short_new' (a shortage hits today), 'short' (it goes on). One trade, starting from a different one each day
export function villageNews(day) {
  if (!TRADE_ON) return null;
  const V = villageStock(day), n = TRADES.length;
  for (let j = 0; j < n; j++) {
    const i = (((day + j) % n) + n) % n, G = GOODS[TRADES[i]];
    if (V.came[i] && V.wasShort[i]) return { k: 'came', what: someOf(G.say[0]) };
    if (V.short[i]) return { k: V.wasShort[i] ? 'short' : 'short_new', what: someOf(G.say[0]) };
  }
  for (let j = 0; j < n; j++) { const i = (((day + j) % n) + n) % n; if (V.came[i]) return { k: 'came', what: someOf(GOODS[TRADES[i]].say[0]) }; }
  return null;
}

// The line under a hamlet's shop: what is cheap and wanted, and its market
export function shopNote(sp, poi, days) {
  const G = GOODS[sp];
  if (!G) return '';
  const P = { cheap: someOf(G.say[0]), want: someOf(G.say[1]), day: t(`time.weekday.long.${marketDay(poi)}`) };
  const base = t(marketOn(poi, days) ? 'hamlet.shop.market' : 'hamlet.shop.note', P);
  if (!TRADE_ON || !days) return base;
  // (and how its stock stands today: the cart late, a shortage, a glut; hamlettrade.js)
  const S = stockOf(poi, days.realDay), short = levelOf(S.wantK) === 'scarce', glut = levelOf(S.ownK) === 'glut';
  const k = short && S.late && S.bad ? 'hamlet.trade.shop.late' : short ? 'hamlet.trade.shop.scarce' : glut ? 'hamlet.trade.shop.glut' : null;
  return k ? `${base} ${t(k, { ...P, why: S.bad ? t(`hamlet.trade.why.${S.bad}`) : '' })}` : base;
}
// A line of theirs about the trade with the village today (null: nothing to tell)
function tradeLine(pick, places, poi, sp, day) {
  const G = GOODS[sp];
  if (!TRADE_ON || !G) return null;
  const S = stockOf(poi, day), P = { cheap: someOf(G.say[0]), want: someOf(G.say[1]), why: S.bad ? t(`hamlet.trade.why.${S.bad}`) : '' };
  if (S.late && S.bad) return pick('hamlet.trade.folk.late', P);
  // (a deal with a hamlet near this one, no village between: hamlettrade.js dealsOf)
  const q = S.got || S.sold, o = q ? places.poiOf(q) : null;
  if (o) return pick(S.got ? 'hamlet.trade.folk.got' : 'hamlet.trade.folk.sold', { ...P, place: places.title(o) });
  if (S.came) return pick('hamlet.trade.folk.came', P);
  if (S.shipped) return pick('hamlet.trade.folk.shipped', P);
  if (levelOf(S.wantK) === 'scarce') return pick('hamlet.trade.folk.short', P);
  if (levelOf(S.ownK) === 'glut') return pick('hamlet.trade.folk.glut', P);
  return null;
}
// What a trader on the roads carries today between the village and a hamlet (poi, of trade sp), going to it (toward) or from it:
// { what, late, why } (null: not a trade road). Its surplus going out, what it lacks coming in (travellers.js)
export function cargoOf(poi, sp, toward, day) {
  const G = GOODS[sp];
  if (!TRADE_ON || !LIVELY || !G || !poi) return null;
  const S = stockOf(poi, day);
  return { what: someOf(G.say[toward ? 1 : 0]), late: toward && S.late > 0 && !!S.bad, why: S.bad ? t(`hamlet.trade.why.${S.bad}`) : '' };
}

// Where one of the folk is at hour h (i: which of them, a little later each), with the market on today or not: 'home' (asleep
// or at the siesta), 'work', 'market' (at the stall), 'meal' (eating at the doorstep) or 'square'. As hamletfolk.js stopAt, and more
export function lifeStop(h, i, market) {
  h -= i * 0.4;
  if (h >= 21.5 || h < 6.5) return 'home';
  if (h < 13) return market && h >= MARKET_H[0] + 1 ? 'market' : 'work';
  if (h < 14) return 'meal';
  if (h < 14.75) return 'home';
  return h < 19 ? 'work' : 'square';
}
// Their two new stops, by their home and the stall: at the doorstep, looking out; in front of the stall (on the way from it to
// the hamlet's middle, mid, its open ground), side by side, looking at it
export function lifeStops(i, home, trader, mid) {
  const cx = home.x + home.w / 2, cy = home.y + home.h / 2, [dx, dy] = home.door, ox = dx - cx, oy = dy - cy, d = Math.hypot(ox, oy) || 1;
  const tx = mid[0] - trader[0], ty = mid[1] - trader[1], e = Math.hypot(tx, ty) || 1, ux = tx / e, uy = ty / e, side = (i - 1) * 0.9;
  const mx = trader[0] + ux * 1.5 - uy * side, my = trader[1] + uy * 1.5 + ux * side;
  return { meal: [dx - ox / d * 0.5, dy - oy / d * 0.5, Math.atan2(ox, oy)], market: [mx, my, Math.atan2(trader[0] - mx, trader[1] - my)] };
}

// A line of theirs about life here or elsewhere (null: none this time; n, how many times they have spoken to you)
export function lifeLine(places, poi, who, n) {
  if (!LIVELY) return null;
  const pick = (k, P) => { const l = tList(k); return l.length ? formatMessage(l[n % l.length], P) : null; };
  if (who.at === 'meal' && n % 2) return pick('hamlet.folk.meal');
  if (who.at === 'market' && n % 2) return pick('hamlet.folk.market');
  const m = n % 4;
  if (m === 1) {   // (another hamlet: what goes cheap there and what they pay for, and its market. Of those already laid out:
    // explore.js planOf, never worked out here, far from where the land is known)
    let q = null, G = null, bd = RUMOUR_R;
    for (const [k, L] of places.plans || []) {
      if (k === poi.key || !GOODS[L?.specialty]) continue;
      const o = places.poiOf(k), d = o?.kind === 'aldea' ? Math.hypot(dxOf(o.x, poi.x), o.y - poi.y) : Infinity;
      if (d < bd) { bd = d; q = o; G = GOODS[L.specialty]; }
    }
    if (!G) return null;
    // (short of what it lacks there just now: hamlettrade.js)
    const short = TRADE_ON && places.game.days && levelOf(stockOf(q, places.game.days.realDay).wantK) === 'scarce';
    return t(short ? 'hamlet.rumour.trade_short' : 'hamlet.rumour.trade', { place: places.title(q), dir: t(`place.dir.${dirOf8(dxOf(q.x, poi.x), q.y - poi.y)}`), cheap: someOf(G.say[0]), want: someOf(G.say[1]), day: t(`time.weekday.long.${marketDay(q)}`) });
  }
  if (m === 2) {   // (the village: its news, once it has walked this far)
    const Gs = places.game.gossip, now = Gs?.now ?? 0, e = Gs?.all?.().filter(x => now - x[1] > NEWS_LAG && Gs.label(x)).pop();
    return e ? pick('hamlet.news.village', { news: Gs.label(e) }) : pick('hamlet.news.none');
  }
  if (m === 0 && poi.kind === 'aldea' && places.game.days) return tradeLine(pick, places, poi, places.plans?.get(poi.key)?.specialty, places.game.days.realDay);
  if (m === 3 && poi.kind === 'aldea' && GOODS[who.trade]) return pick('hamlet.folk.ourmarket', { day: t(`time.weekday.long.${marketDay(poi)}`), cheap: someOf(GOODS[who.trade].say[0]) });
  return null;
}
