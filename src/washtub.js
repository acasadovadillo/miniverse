// The wash tub (B › Kitchen and bath, switch-free: a piece of furniture): washing oneself and one's clothes at home, with
// neither a river nor pipes. It is filled by hand, with the watering can or a canteen or jug, as the horses' trough, and its
// water is kept where a trough's is (d.trough of the chunk, horsecare.js; troughs.js tubModel): synced, saved and emptied when
// the tub is taken away. No horse drinks from it; the rain fills one under no roof, as it does the troughs (horsecare.js dawn).
// Each wash uses WASH of its water. Up on an upper floor it works the same (its water in up_trough).
//   tubAction(game, o, sc)  E on one (sc: the world, or its storey: game.js placedAction): the wash, the clothes' wash, or both
//                       asked (laundry.js); without enough water or with nothing to wash, filling it. X: the other of the two
import { ITEMS, itemNoun } from './items.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';
import { UP_H } from './world/storey.js';

const WASH = 5;          // of TROUGH.MAX (horsecare.js): a full tub washes twice
const UNWASHED = 75;     // hygiene under which a wash is worth it though no dirt shows (hygiene.js: sweat, days)

const zOf = sc => 0.4 + (sc?.isUp || 0) * UP_H;   // (the drops: at its floor)
export function tubAction(g, o, sc = g.world) {
  const H = g.horsecare, b = g.body, L = g.laundry;
  if (b?.scrubbing) return { text: t('body.scrub.stop'), run: () => b.stopScrub() };
  if (L?.washing) return { text: t('laundry.stop'), run: () => L.stop() };
  const n = H.troughAt(o.tile, sc), says = { n: Math.floor(n), max: H.TROUGH.MAX }, fill = fillAction(g, o, n, says, sc);
  if (n < WASH) return fill || { text: t('tub.low', says), run: () => Audio.error() };
  const spend = () => { H.setTrough(o.tile, H.troughAt(o.tile, sc) - WASH, sc); g.gather?.chips?.(o.x, o.y, 'water', 8, zOf(sc)); };
  const me = b?.counts && (b.washable() || (g.combat?.hyg?.hygiene() ?? 100) < UNWASHED) ? { text: t('tub.wash'), run: () => { if (!g.carry?.refuse?.() && b.scrub(o.x, o.y, true)) spend(); } } : null;
  const clothes = L?.canWash({ o }) ? { text: t('laundry.wash'), run: () => { if (L.start({ o })) spend(); } } : null;
  const wash = me && clothes ? { text: t('laundry.wash_either'), run: () => L.ask(me, clothes) } : me || clothes;
  if (wash) return fill ? { ...wash, alt: fill } : wash;
  return fill || { text: t('tub.ready', says), run: () => Audio.blip() };
}
// Filling it from what is at hand (as horsecare.troughAction), or null: full, or nothing with water
function fillAction(g, o, n, says, sc) {
  const H = g.horsecare, held = g.inv.held, hd = held && ITEMS[held.id], room = () => Math.ceil(H.TROUGH.MAX - H.troughAt(o.tile, sc));
  if (n >= H.TROUGH.MAX - 0.5) return null;
  const pour = k => { H.setTrough(o.tile, H.troughAt(o.tile, sc) + k, sc); g.gather.chips(o.x, o.y, 'water', 10, zOf(sc)); Audio.noiseHit(700, 0.35, 0.18); };
  if (hd?.canteen && held.sips >= H.TROUGH.SIP) return { text: t('tub.fill', { item: itemNoun(held.id), ...says }), run: () => {
    const it = g.inv.held, some = it === held ? Math.min(room(), Math.floor((it.sips || 0) / H.TROUGH.SIP)) : 0;
    if (some < 1) return;
    it.sips -= some * H.TROUGH.SIP;
    g.inv.changed?.();
    pour(some);
  } };
  if ((held?.id === 'regadera' || g.inv.count('regadera') > 0) && g.farm.can >= H.TROUGH.CAN) return { text: t('tub.fill', { item: itemNoun('regadera'), ...says }), run: () => {
    const some = Math.min(room(), Math.floor(g.farm.can / H.TROUGH.CAN));
    if (some < 1) return;
    g.farm.can -= some * H.TROUGH.CAN;
    pour(some);
  } };
  return null;
}
