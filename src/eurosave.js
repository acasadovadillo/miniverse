// The games saved before the euro (2026-12-28.11), turned into it once when they are started (game.js start). Their money and all that
// was paid or owed was in whole coins; now everything is in cents (realprices.js), a coin being a euro. Two marks in the save, because
// a guest's own things and the world they enter come from different places (live.js enter): eur, the character's own; eurW, the
// world's (shared with it: livesync.js SHARED). What is of the law goes by its new fines (lawrules.js), so that whoever was wanted
// still is and nobody becomes so.
import { houseValue, housePrice } from './lothouses.js';
import { moneyOf } from './realprices.js';

const isMap = v => !!v && typeof v === 'object' && !Array.isArray(v), num = Number.isFinite;
const times = (o, k, n) => { if (isMap(o) && num(o[k])) o[k] = Math.round(o[k] * n); };
const COIN = 100, FINE = 500, LAND = { village: 480000, wild: 36000 }, VIEW = 12000;

// The character's own
function ownThings(save) {
  save.money = moneyOf(save);
  for (const k of ['ganado', 'ventas', 'games_coins']) times(save.stats, k, COIN);
  for (const h of isMap(save.hamletHouses) && Array.isArray(save.hamletHouses.list) ? save.hamletHouses.list : []) times(h, 'pr', COIN);
  for (const r of isMap(save.rentOut) && Array.isArray(save.rentOut.list) ? save.rentOut.list : []) times(r, 'rent', COIN);
  if (isMap(save.tg) && isMap(save.tg.escrow)) for (const e of Object.values(save.tg.escrow)) times(e, 'stake', COIN);
  if (isMap(save.tale) && isMap(save.tale.step4)) times(save.tale.step4.job, 'pay', 50);
  times(save.bountyJob, 'n', 300);
  times(save.worldNews, 'refund', COIN);
}
// The world's: the plots for sale, what is owed to the law, and in the chunks the deeds, the businesses' tills and the crews' pay
function worldThings(save, deltas) {
  for (const l of isMap(save.lots) && Array.isArray(save.lots.list) ? save.lots.list : []) {
    if (!isMap(l)) continue;
    l.price = (LAND[l.k] || LAND.wild) + (l.k !== 'village' && l.view ? VIEW : 0);
    if (isMap(l.h)) { l.h.v = houseValue(l.h); l.price = housePrice(l.price, l.h.v); }
  }
  if (isMap(save.law)) for (const r of Object.values(save.law)) {
    if (!isMap(r)) continue;
    times(r, 'bounty', FINE);
    if (Array.isArray(r.crimes)) for (const c of r.crimes) if (Array.isArray(c) && num(c[2])) c[2] *= FINE;
    if (isMap(r.regions)) for (const a of Object.values(r.regions)) if (Array.isArray(a) && num(a[0])) a[0] *= FINE;
  }
  for (const d of deltas.values()) {
    if (isMap(d?.lot)) for (const r of Object.values(d.lot)) times(r, 'pr', COIN);
    if (isMap(d?.site)) for (const s of Object.values(d.site)) times(s, 'coins', COIN);
    if (isMap(d?.shop)) for (const b of Object.values(d.shop)) {
      times(b, 'till', COIN);
      for (const q of Array.isArray(b?.log) ? b.log : []) if (Array.isArray(q) && num(q[4])) q[4] *= COIN;
      for (const q of [...Object.values(isMap(b?.hist) ? b.hist : {}), ...Object.values(isMap(b?.best) ? b.best : {})]) if (Array.isArray(q) && num(q[1])) q[1] *= COIN;
    }
  }
}
// save: changed in place. A save from the shared world without the mark is of a world before the euro
export function toEuro(save, deltas) {
  if (!save.eur && save.player) ownThings(save);
  if (!save.eurW) worldThings(save, deltas);
  save.eur = 1; save.eurW = 1;
  return save;
}
