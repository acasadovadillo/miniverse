// Trades with the neighbours according to their trade, as with Minecraft's villagers: Rosa (farmer), Bruno
// (blacksmith), Lía (fisher) and Dani (craftsman) swap some things for others, almost always for emeralds or in
// exchange for them. Each trade can be done a few times a day. With each one the neighbour gains trade experience (from
// novice to master) and offers new trades, and you gain experience. It belongs to each one, like the friendship.
import { ITEMS, itemNoun } from './items.js';
import { t as tr } from './i18n.js';
import { roll } from './xp.js';
import { RESALE_ON, ROSA_DISCOUNT, lowestBuyPrice, resaleCap, priceOf } from './economy.js';

export const RANKS = ['novato', 'aprendiz', 'oficial', 'experto', 'maestro'];
const NEED = [0, 10, 70, 150, 250];   // the trade experience needed for each rank
// [rank, what you give, what they give you, times a day, the trade experience it earns]
const T = (rank, give, get, uses = 12, xp = 2) => ({ rank, give, get, uses, xp });
export const TRADES = {
  rosa: [
    T(0, [['trigo', 20]], [['esmeralda', 1]]), T(0, [['zanahoria', 22]], [['esmeralda', 1]]), T(0, [['esmeralda', 1]], [['pan', 6]], 16, 1),
    T(1, [['calabaza', 6]], [['esmeralda', 1]], 12, 10), T(1, [['esmeralda', 1]], [['tarta_calabaza', 2]], 12, 5),
    T(2, [['manzana', 4]], [['esmeralda', 1]], 12, 20), T(3, [['esmeralda', 3]], [['semilla_manzano', 2]], 12, 15),
    T(4, [['esmeralda', 6]], [['huevo_oro', 1]], 4, 30),
  ],
  bruno: [
    T(0, [['carbon', 15]], [['esmeralda', 1]]), T(0, [['esmeralda', 1]], [['antorcha', 8]], 16, 1),
    T(1, [['lingote_hierro', 4]], [['esmeralda', 1]], 12, 10), T(1, [['esmeralda', 5]], [['casco_hierro', 1]], 3, 5),
    T(2, [['esmeralda', 9]], [['peto_hierro', 1]], 3, 10), T(2, [['lingote_oro', 3]], [['esmeralda', 1]], 12, 20),
    T(3, [['diamante', 1]], [['esmeralda', 2]], 12, 30), T(4, [['esmeralda', 13]], [['espada_oro', 1]], 3, 30),
    T(0, [['lingote_oro', 1], ['esmeralda', 1]], [['ring', 1]], 4, 5),   // (the ring of a proposal and a wedding: missions/wedding.js; only at the end, the index is saved)
  ],
  lia: [
    T(0, [['cuerda', 6]], [['esmeralda', 1]]), T(0, [['esmeralda', 2]], [['sardina', 1]], 16, 1),
    T(1, [['trucha', 2]], [['esmeralda', 1]], 12, 10), T(2, [['esmeralda', 3]], [['cana', 1]], 3, 10),
    T(3, [['salmon', 1]], [['esmeralda', 1]], 12, 20), T(4, [['esmeralda', 8]], [['cana_fibra', 1]], 3, 30),
  ],
  dani: [
    T(0, [['tablas', 20]], [['esmeralda', 1]]), T(0, [['esmeralda', 1]], [['maceta', 1]], 12, 1),
    T(1, [['tela', 4]], [['esmeralda', 1]], 12, 10), T(2, [['esmeralda', 2]], [['cuadro_valle', 1]], 12, 10),
    T(3, [['esmeralda', 3]], [['lampara', 1]], 12, 15), T(4, [['esmeralda', 6]], [['estanteria', 2]], 6, 30),
  ],
};
const list = items => items.map(([id, n]) => `${n} × ${ITEMS[id].name.toLowerCase()}`).join(' y ');

// A neighbour's trade rank with you (0 to 4) according to their experience
export const rankOf = xp => NEED.reduce((r, need, i) => (xp >= need ? i : r), 0);

export class Trades {
  constructor(game) { this.game = game; }
  // A neighbour's trade data (in their friendship): { xp, day, uses }
  state(f) {
    const today = this.game.days.dayIndex;
    f.trade ||= { xp: 0, day: today, uses: {} };
    if (f.trade.day !== today) { f.trade.day = today; f.trade.uses = {}; }   // (they come back each day)
    return f.trade;
  }
  // What a trade asks for: with no resale for profit (economy.js, ?reventa=0 as before), what you give, when a stall sells it, never
  // costs less to buy than what you get sells for (6 ropes or 20 boards for an emerald did): then as many more as it takes
  giveOf(t) {
    if (!RESALE_ON || t.give.length !== 1) return t.give;
    const g = this.game, k = g.rep?.buyFactor() ?? 1, sk = g.rep?.sellFactor() ?? 1, rk = g.neighbors?.flags?.descuento ? ROSA_DISCOUNT : 1;
    const [[id, n]] = t.give, low = lowestBuyPrice(id, k, rk);
    if (low === Infinity) return t.give;
    // (what you get is worth what it sells for, or what it brings traded on, the better: an emerald for 2 pumpkin pies or 6
    // loaves sells for far more than the emerald itself, so 12 ropes bought for an emerald paid back threefold)
    const sell = gid => resaleCap(gid, Math.round(priceOf(gid) * sk), null, k, rk);
    const onward = gid => {
      let best = 0;
      for (const L of Object.values(TRADES)) for (const u of L) {
        if (u.give.length === 1 && u.give[0][0] === gid) best = Math.max(best, u.get.reduce((v, [x, m]) => v + sell(x) * m, 0) / u.give[0][1]);
      }
      return best;
    };
    const worth = t.get.reduce((v, [gid, m]) => v + Math.max(sell(gid), onward(gid)) * m, 0);
    return low * n > worth ? t.give : [[id, Math.floor(worth / low) + 1]];
  }
  // The trades they offer now: [{ i, t, text, left, why }] (why: why it cannot be done, or null)
  offers(id, f) {
    const s = this.state(f), rank = rankOf(s.xp), inv = this.game.inv;
    return (TRADES[id] || []).map((t, i) => ({ i, t })).filter(o => o.t.rank <= rank).map(({ i, t }) => {
      const give = this.giveOf(t), left = t.uses - (s.uses[i] || 0), short = give.find(([gid, n]) => !inv.infinite && inv.count(gid) < n);
      return { i, t, give, left, text: `${list(give)} → ${list(t.get)}${left > 0 ? '' : tr('trade.sold_out')}`, why: left <= 0 ? tr('trade.tomorrow') : short ? tr('craft.missing', { item: itemNoun(short[0]) }) : null };
    });
  }
  // Making a trade. Returns the text the neighbour says (or why it cannot be done)
  make(id, f, o, name) {
    const g = this.game, s = this.state(f), inv = g.inv;
    if (o.why) return o.why;
    const before = rankOf(s.xp);
    for (const [gid, n] of o.give || o.t.give) inv.remove(gid, n);
    for (const [gid, n] of o.t.get) { const left = inv.add(gid, n); if (left) g.gather.throwOut(gid, left); }
    s.uses[o.i] = (s.uses[o.i] || 0) + 1;
    s.xp += o.t.xp;
    g.xp?.add(roll(3, 6));
    g.stats?.add('tratos', 1);
    const after = rankOf(s.xp);
    return after > before ? tr('trade.done_rank', { rank: String(after) }) : tr('trade.done');
  }
  title(id, f, name) { return `${name} · ${tr('trade.rank.' + rankOf(this.state(f).xp))}`; }
}
