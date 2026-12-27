// Houses for sale, and living in one as a second home (PENDIENTES.md #19). A few of the plots for sale (src/lots.js) carry a
// small cottage instead of being bare: one in the village (6 × 6 on its 8 × 8) and two out in the country (8 × 7 on 12 × 12),
// laid with the game's own pieces (floor, walls, windows, a door, roof, a bed, a lamp, the hearth, a table and a chair and an
// empty chest: world/blueprints.js cottageBlueprint) by whoever runs the world, as it chooses the plots, only on a plot not
// sold where nothing of any player stands. They are ordinary world edits (the chunks' deltas), so they are saved and sent to
// the others as anything built is. The plot's record keeps it: l.h = { x0, y0, x1, y1 (the house, x1 and y1 out), q (its
// turn: 0 its door south, 1 east, 2 north, 3 west), s (what it is built of: a key of LOOKS), v (what its materials are worth),
// at: [x, y] (the spot inside by the door) }, and its price is the plot's and that value (a round number).
//   - Until it is sold the house is the village's: nobody may build, take down, dig, take from it, open its chest or lie in its
//     bed (lots.js gateFor: the plot answers 'no' to everybody but creative and the ops). Its doors and windows open: a viewing.
//   - Bought as a plot is (the claim lot_buy, from its sign), the deed covers the plot and so the house: its pieces are then
//     yours and your couple's as anything you built on your own plot (taken down, moved, swapped, painted, added to).
//   - Living there (Homes, below): sleeping in its bed keeps the game and makes it where you wake (and come round), unless you
//     chose your main house (the bed's question: «Wake up here» / «Wake up at your main house»). The maps mark your homes and your
//     couple's (lots.js, on the maps). /tp home and coming round go to the home chosen; the main house, the inn and Nilo's
//     house sale are as before (game.homeSpot is not changed: the children still live at the main house).
//   - Nilo buys a home back for half of what was paid, if its cottage still stands whole, its chest is empty and nothing else
//     stands on its plot (cottageOnly): the deed goes, the house is for sale again. Only whoever decides takes a deed away
//     (lots.js CLAIMS.lot_sell): alone or as the host at once; a guest asks it (lots.js askSell, a claim) and its coins come
//     with the answer, into its own save (or, cut off meanwhile, by the sale's receipt in the sign's chunk: lots.js sellLimbo).
//     ?recompra=0: a guest is never offered it, as before (RESALE_ON). Taken down to the last piece, it is the notary who
//     takes the land back (notary.js sellPlot, lots.js cleared).
// ?casas=0: no cottage is laid and there are no homes to wake in; a house already laid is sold as a plot is, still protected as
// the village's until then (lots.js holderOf; their record is kept as it is).
import { CHUNK } from './world/gen.js';
import { B } from './world/biomes.js';
import { inOwnHouse, inTavern } from './world/village.js';
import { STYLES, cottageBlueprint, turnBlueprint } from './world/blueprints.js';
import { PIECES, parsePlaced } from './pieces.js';
import { BUILDABLE } from './buildables.js';
import { priceOf } from './economy.js';
import { talkOptions } from './talk.js';
import { Profile } from './accounts.js';
import { Audio } from './audio.js';
import { hud } from './ui/hud.js';
import { splitUp } from './world/storey.js';
import { t } from './i18n.js';
import { apagada } from './opciones.js';

export const HOUSES_ON = !apagada('casas');
export const RESALE_ON = !apagada('recompra');           // (a guest may sell a home back too: Homes.offerSell, lots.js askSell)
export const HOUSE_WANT = { village: 1, wild: 2 };          // how many houses for sale there are of each kind, at most
const SIZE = { village: [6, 6], wild: [8, 7] };              // the cottage (w along its door wall, h deep)
const FRONT = { village: 2, wild: 3 };                       // free rows between its door and the plot's edge by the sign
export const LOOKS = { village: { wall: 'muro_entramado', window: 'ventana_contraventanas', roof: 'tejado_rojo' }, ...STYLES };
const INWARD = [[0, -1], [-1, 0], [0, 1], [1, 0]];           // (from the door to the inside, by q)
const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v);
const me = () => Profile.id || 'me';

// The house's record as it is kept, or null (not there, or not valid). l: the plot it must stand on
export function readHouse(h, l) {
  if (!isMap(h)) return null;
  const { x0, y0, x1, y1 } = h, at = h.at;
  if (![x0, y0, x1, y1].every(Number.isInteger) || x0 < l.x0 || y0 < l.y0 || x1 > l.x1 || y1 > l.y1 || x1 - x0 < 3 || y1 - y0 < 3) return null;
  if (!Array.isArray(at) || !Number.isFinite(at[0]) || !Number.isFinite(at[1])) return null;
  return { x0, y0, x1, y1, q: Number.isInteger(h.q) ? h.q & 3 : 0, s: LOOKS[h.s] ? h.s : 'meadow', v: Number.isFinite(h.v) ? Math.max(0, Math.round(h.v)) : 0, at: [+at[0], +at[1]] };
}
// What the land builds with, there (as the hamlets: world/hamlets.js styleOf)
function lookOf(w, l) {
  if (l.k === 'village') return 'village';
  const b = w.gen?.biomeAt?.((l.x0 + l.x1) / 2, (l.y0 + l.y1) / 2);
  return b === B.PINES || b === B.SNOW || b === B.ROCKY ? 'north' : b === B.FOREST ? 'woods' : b === B.BEACH || b === B.DESERT ? 'south' : 'meadow';
}
// The cottage of a plot: { bp (in the world's tiles), rect, q, s }. Its door faces the sign's edge (the path or the road), with
// FRONT rows free before it; across, in the middle. The same for the same plot (and, laid, as its record says)
export function cottagePlan(w, l) {
  const S = SIZE[l.k];
  if (!S) return null;
  const [sx, sy] = l.sign, q = l.h ? l.h.q : sy === l.y1 - 1 ? 0 : sy === l.y0 ? 2 : sx === l.x1 - 1 ? 1 : 3, s = l.h ? l.h.s : lookOf(w, l);
  const [cw, ch] = S, bw = q & 1 ? ch : cw, bh = q & 1 ? cw : ch, LW = l.x1 - l.x0, LH = l.y1 - l.y0, F = FRONT[l.k];
  if (bw + 2 > LW || bh + 2 > LH) return null;
  const back = (n, L) => Math.max(0, L - n - F), mid = (n, L) => (L - n) >> 1;
  const x0 = l.x0 + (q === 1 ? back(bw, LW) : q === 3 ? LW - bw - back(bw, LW) : mid(bw, LW));
  const y0 = l.y0 + (q === 0 ? back(bh, LH) : q === 2 ? LH - bh - back(bh, LH) : mid(bh, LH));
  const bp = turnBlueprint(cottageBlueprint(cw, ch, LOOKS[s] || LOOKS.meadow), q, x0, y0, [cw, ch]);
  return { bp, rect: { x0, y0, x1: x0 + bw, y1: y0 + bh }, q, s };
}
// What the materials of a plan are worth (as they sell: economy.js priceOf)
export function planValue(bp) {
  let v = 0;
  for (const layer of ['placed', 'floor', 'roof']) for (const raw of Object.values(bp[layer])) {
    const id = parsePlaced(raw)[0], cost = PIECES[id]?.cost || BUILDABLE[id]?.cost || [];
    for (const [m, n] of cost) v += (priceOf(m) || 0) * n;
  }
  return v;
}
// Lay the cottage of a plot (whoever runs the world, on a plot not sold and with nothing of anybody on it: lots.js). The trees,
// bushes and rocks on the house and a tile round it go first, as if felled. → its record, or null
export function layCottage(w, l) {
  const P = cottagePlan(w, l);
  if (!P || !w?.gen) return null;
  const R = P.rect, m = 1;
  for (let cy = Math.floor((R.y0 - m) / CHUNK); cy <= Math.floor((R.y1 + m - 1) / CHUNK); cy++) for (let cx = Math.floor((R.x0 - m) / CHUNK); cx <= Math.floor((R.x1 + m - 1) / CHUNK); cx++) {
    let d = null;
    for (const o of w.gen.content(cx, cy, false).objects) {
      if (o.x < R.x0 - m || o.x >= R.x1 + m || o.y < R.y0 - m || o.y >= R.y1 + m) continue;
      (d ||= w.delta(cx, cy, true)).removed[o.key] = w.clock ?? 0;
    }
    if (d) w.touch(cx, cy);
  }
  // (in the order a builder goes: the floor, the walls and the door, what goes inside, the roof)
  const put = (k, raw) => { const [tx, ty] = k.split(',').map(Number), [id, rot] = parsePlaced(raw); w.place(tx, ty, id, rot); };
  const inside = Object.entries(P.bp.placed);
  for (const [k, raw] of Object.entries(P.bp.floor)) put(k, raw);
  for (const [k, raw] of inside) if (PIECES[parsePlaced(raw)[0]]) put(k, raw);
  for (const [k, raw] of inside) if (!PIECES[parsePlaced(raw)[0]]) put(k, raw);
  for (const [k, raw] of Object.entries(P.bp.roof)) put(k, raw);
  const door = inside.find(([, raw]) => parsePlaced(raw)[0] === 'puerta'), [dx, dy] = door ? door[0].split(',').map(Number) : [(R.x0 + R.x1) >> 1, R.y1 - 1], [ix, iy] = INWARD[P.q];
  return { ...R, q: P.q, s: P.s, v: Math.round(planValue(P.bp)), at: [dx + 0.5 + ix, dy + 0.5 + iy] };
}
// Does the cottage still stand as it was laid (every piece in its place, painted or not) with its chest empty? (Nilo's buying back)
export function cottageWhole(w, l) {
  const P = l.h && cottagePlan(w, l);
  if (!P) return false;
  for (const layer of ['placed', 'floor', 'roof']) for (const [k, raw] of Object.entries(P.bp[layer])) {
    const [tx, ty] = k.split(',').map(Number), id = parsePlaced(raw)[0];
    if (parsePlaced(w.ownAt(layer, tx, ty) || '')[0] !== id) return false;
    if (id === 'cofre' && (w.chestAt(tx, ty) || []).some(Boolean)) return false;
  }
  return true;
}
// Does nothing but its cottage stand on a plot? (Nilo's buying back: whatever else is there, a chest with things in it (the
// couple's too), a room or furniture added, a garden, rubble, an upper floor, would go to the village with the plot.) The
// cottage's own pieces (as cottageWhole sees them), their paint, wear, doors and lights do not count; whatever stands up on
// an upper floor does
const EXTRA = new Set(['placed', 'floor', 'roof', 'rug', 'hang', 'chest', 'crops', 'tilled', 'trees', 'signs', 'rubble']);
const TILE = /(-?\d+),(-?\d+)$/;
export function cottageOnly(w, l) {
  const P = l.h && cottagePlan(w, l);
  if (!P || !w?.delta) return false;
  for (let cy = Math.floor(l.y0 / CHUNK); cy <= Math.floor((l.y1 - 1) / CHUNK); cy++) for (let cx = Math.floor(l.x0 / CHUNK); cx <= Math.floor((l.x1 - 1) / CHUNK); cx++) {
    const d = w.delta(cx, cy);
    if (!d) continue;
    for (const f of Object.keys(d)) {
      const [up, layer] = splitUp(f);
      if (!EXTRA.has(layer) || !isMap(d[f])) continue;
      for (const [k, v] of Object.entries(d[f])) {
        const m = v === undefined || v === null || v === false ? null : TILE.exec(k);
        if (!m || +m[1] < l.x0 || +m[1] >= l.x1 || +m[2] < l.y0 || +m[2] >= l.y1) continue;
        if (up) return false;
        if (layer === 'chest') { if (!Array.isArray(v) || v.some(Boolean)) return false; continue; }
        const plan = P.bp[layer]?.[k];
        if (!plan || typeof v !== 'string' || parsePlaced(v)[0] !== parsePlaced(plan)[0]) return false;
      }
    }
  }
  return true;
}
// A house price: the plot's and the materials', a round number
export const housePrice = (plot, v) => plot + Math.ceil(v / 50) * 50;

// ---------- your homes (each player's: save.homes { last, wake }) ----------
export class Homes {
  constructor(game) { this.game = game; this.last = null; this.wake = 'last'; }
  reset(save) {
    const s = isMap(save?.homes) ? save.homes : {};
    this.last = typeof s.last === 'string' && s.last.length < 24 ? s.last : null;
    this.wake = s.wake === 'main' ? 'main' : 'last';
  }
  save(out) { if (this.last || this.wake !== 'last') out.homes = { last: this.last, wake: this.wake }; }
  get L() { return this.game.lots; }
  get on() { return HOUSES_ON && !!this.L?.on; }
  // The plot with a house of yours or your couple's that a tile is on, or null
  homeAt(tx, ty) { if (!this.on) return null; const l = this.L.lotAt(tx, ty); return l?.h && this.L.mineLot(l) ? l : null; }
  // Your homes (and your couple's) on the plots: [plot]
  mine() { return this.on ? this.L.rec.list.filter(l => l.h && this.L.mineLot(l)) : []; }
  // The home you wake in, if it is not the main house: the last one you slept in (still yours), unless you chose the main one
  chosen() {
    if (!this.on || this.wake !== 'last' || !this.last) return null;
    const l = this.L.byId(this.last);
    return l?.h && this.L.mineLot(l) ? l : null;
  }
  spot() { const l = this.chosen(); return l ? [...l.h.at] : null; }
  // (needs.js sleep) A night or a nap: in one of your homes, it is the last one; in the main house or at the inn, that
  slept(o) {
    const g = this.game, p = g.player;
    if (!HOUSES_ON || !p || g.scene !== g.world) return;
    const x = o?.tile ? o.tile[0] + 0.5 : p.x, y = o?.tile ? o.tile[1] + 0.5 : p.y, l = this.homeAt(Math.floor(x), Math.floor(y));
    if (l) { if (this.last !== l.id) { this.last = l.id; if (this.wake === 'last') hud.toast(t('homes.wake_here'), 'good'); } return; }
    if (inOwnHouse(x, y) || inTavern(x, y)) this.last = null;
  }
  // (game.bedSpawn) Using a bed of one of your homes does not move where you come round if you chose to wake at the main house
  keepsSpawn(tx, ty) { return this.wake === 'main' && !!this.homeAt(tx, ty); }
  // The bed's question, in one of your homes: where you wake. { text, run } or null
  wakeOption(o) {
    const g = this.game, l = o?.tile && g.scene === g.world ? this.homeAt(o.tile[0], o.tile[1]) : null;
    if (!l) return null;
    if (this.wake === 'main') return { text: t('homes.opt_here'), run: () => { this.wake = 'last'; this.last = l.id; g.bedSpawn(o); hud.toast(t('homes.wake_here'), 'good'); g.onSave?.(); } };
    return { text: t('homes.opt_main'), run: () => {
      this.wake = 'main';
      const s = g.player?.spawn;
      if (s?.length === 4 && this.homeAt(s[2], s[3])) g.player.spawn = null;   // (a bed of a second home was where you came round)
      hud.toast(t('homes.wake_main'), 'good'); g.onSave?.();
    } };
  }

  // ---------- Nilo buys a home back ----------
  // The homes you bought yourself (not your couple's), with something still standing (and, a guest, none already asked for)
  sellable() {
    if (!this.on || (!RESALE_ON && this.game.live?.guest)) return [];
    const L = this.L, asked = RESALE_ON && L.sells.length ? L.sells : null;
    return L.rec.list.filter(l => l.h && L.deedOf(l)?.by === me() && !asked?.some(e => e.id === l.id) && !L.cleared(l));
  }
  // A home sold back: it is no longer where you wake nor where you come round
  forget(l) {
    const g = this.game, s = g.player?.spawn;
    if (this.last === l.id) this.last = null;
    if (s?.length === 4 && this.L.lotAt(s[2], s[3])?.id === l.id) g.player.spawn = null;
  }
  // (who: whose window it is; Nilo, or the notary's desk: notary.js)
  async offerSell(who = 'Nilo') {
    const g = this.game, L = this.L, list = this.sellable();
    if (!list.length) return;
    const l = list.length === 1 ? list[0] : list[await hud.ask(who, t('homes.sell_which'), list.map(x => t('homes.sell_one', { n: Math.round(x.x0), m: Math.round(x.y0), k: t(x.k === 'village' ? 'homes.in_village' : 'homes.in_country') })))] ;
    if (!l) return;
    if (!cottageWhole(g.world, l)) { await hud.say(who, [t('homes.sell_not_whole'), t('homes.sell_land')]); return; }
    if (!cottageOnly(g.world, l)) { await hud.say(who, [t('homes.sell_not_bare')]); return; }   // (nothing of yours, nor of your couple's, goes with it)
    const d = L.deedOf(l), n = Math.floor((d?.pr || l.price) / 2);
    const pick = await hud.ask(who, t('homes.sell_offer', { n }), [t('homes.sell_yes', { n }), t('npc.nilo.not_now')]);
    if (pick !== 0 || !L.deedOf(l) || L.deedOf(l).by !== me() || !cottageWhole(g.world, l) || !cottageOnly(g.world, l)) return;
    // (a guest: whoever decides takes the deed away, and the coins come with its answer)
    if (RESALE_ON && !L.decides()) {
      if (!L.askSell(l, n)) { Audio.error(); return; }
      await hud.say(who, [t('homes.sell_sent', { n })]);
      return;
    }
    if (!L.sellBack(l)) { Audio.error(); return; }
    g.addMoney(n);
    this.forget(l);
    Audio.coin?.();
    await hud.say(who, [t('homes.sold_back', { n })]);
    g.onSave?.();
  }
}

talkOptions.add({ id: 'home_sell', order: 60, when: c => c.id === 'nilo' && !c.cold && HOUSES_ON && !!c.game.homes?.sellable().length, label: () => t('homes.sell_ask'), run: c => ({ modal: true, open: () => c.game.homes.offerSell() }) });
