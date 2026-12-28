// The notary's office (2026-12-15; behind ?lots=0, lots.js: none, nothing is sold then). A sited building of the village
// (world/village.js SITES.notary, world/blueprints.js notaryBlueprint): E on its desk in office hours opens the land register, a
// second place to sign what is signed elsewhere too: the plots and houses for sale all over the world (lots.js offer, as at
// each one's sign), selling a home back (lothouses.js offerSell, as with Nilo) or a bare plot of yours with nothing on it (lots.js
// plotBack: what was paid less a few percent and the fee; it is for sale again; also one whose cottage was taken down
// completely, by half of its land's price), and the deeds in your name. The notary leaves the
// papers stamped and one signs at the desk: nobody lives here.
//   NOTARY_HOURS; notaryOpen(g); registerOf(g) → the plots not sold, the nearest first; openNotary(g) → Promise; notaryAction(g, o, pick)
import { dir8 } from './heading.js';
import { Audio } from './audio.js';
import { t } from './i18n.js';
import { hud } from './ui/hud.js';
import { apagada } from './opciones.js';
import { plotBack } from './lots.js';
import { RESALE_ON } from './lothouses.js';
import { reportFault } from './faults.js';
import { inNotary } from './world/village.js';
import { nearX } from './world/planet.js';
import { dayKind } from './routines.js';

export const NOTARY_ON = !apagada('lots');
const HOUSES_ON = !apagada('casas');   // (as lothouses.js)
export const NOTARY_HOURS = { work: [[9, 14], [16, 18]], sat: [[10, 13]], sun: [] };   // (by the kind of day: routines.js)
const PAGE = 4;   // plots a page
let busy = false;

export function notaryOpen(g) {
  const D = g.days, h = D?.hour ?? 12;
  return (NOTARY_HOURS[dayKind(D?.realDay ?? 0)] || []).some(([a, b]) => h >= a && h < b);
}
// How far and which way a plot's sign is from the player
function wayTo(g, l) {
  const p = g.player, dx = nearX(l.sign[0] + 0.5, p.x) - p.x, dy = l.sign[1] + 0.5 - p.y;
  return { d: Math.hypot(dx, dy), dir: dir8(dx, dy) };
}
export const registerOf = g => (g.lots?.on ? g.lots.rec.list.filter(l => !g.lots.deedOf(l)).map(l => ({ l, ...wayTo(g, l) })).sort((a, b) => a.d - b.d) : []);
const mineOf = g => (g.lots?.on ? g.lots.rec.list.filter(l => g.lots.mineLot(l)) : []);
const rowOf = (g, { l, d, dir }) => t(l.h && HOUSES_ON ? 'notary.row_house' : 'notary.row_plot', { w: l.x1 - l.x0, h: l.y1 - l.y0, d: Math.round(d), dir: t(`place.dir.${dir}`), n: l.price });

async function buy(g) {
  for (let from = 0; ;) {
    const all = registerOf(g);
    if (!all.length) { await hud.say(t('place.notary'), [t('notary.none')]); return; }
    if (from >= all.length) from = 0;
    const page = all.slice(from, from + PAGE), more = all.length > PAGE;
    const pick = await hud.ask(t('place.notary'), t('notary.which'), [...page.map(e => rowOf(g, e)), ...(more ? [t('notary.more')] : []), t('npc.nilo.not_now')]);
    if (page[pick]) { await g.lots.offer(page[pick].l); return; }
    if (!more || pick !== page.length) return;
    from += PAGE;
  }
}
// A bare plot of yours sold back: whoever decides takes the deed away (lots.js CLAIMS.lot_sell); a guest asks it, and the coins
// come with the answer (sellDone)
async function sellPlot(g) {
  const L = g.lots, who = t('place.notary'), list = L.barePlots();
  let l = list[0];
  if (list.length > 1) l = list[await hud.ask(who, t('notary.plot_which'), [...list.map(x => { const w = wayTo(g, x); return t('notary.row_plot', { w: x.x1 - x.x0, h: x.y1 - x.y0, d: Math.round(w.d), dir: t(`place.dir.${w.dir}`), n: plotBack(x, L.deedOf(x)) }); }), t('npc.nilo.not_now')])];
  if (!l) return;
  if (L.busy(l)) { await hud.say(who, [t('notary.plot_busy')]); return; }
  const n = plotBack(l, L.deedOf(l)), pick = await hud.ask(who, t(l.h ? 'notary.plot_offer_cleared' : 'notary.plot_offer', { w: l.x1 - l.x0, h: l.y1 - l.y0, n }), [t('notary.plot_yes', { n }), t('npc.nilo.not_now')]);
  if (pick !== 0 || !L.barePlots().some(x => x.id === l.id) || L.busy(l) || plotBack(l, L.deedOf(l)) !== n) return;
  if (RESALE_ON && !L.decides()) {
    if (L.askSell(l, n, !!l.h)) await hud.say(who, [t('notary.plot_sent', { n })]); else Audio.error();
    return;
  }
  if (!L.sellBack(l, !!l.h)) { Audio.error(); return; }
  g.addMoney(g.loans ? g.loans.sold(`lot ${l.id}`, n) : n);
  g.homes?.forget(l);
  Audio.coin?.();
  hud.toast(t('notary.plot_paid', { n }), 'good');
  g.onSave?.();
}
async function deeds(g) {
  const list = mineOf(g);
  await hud.say(t('place.notary'), list.length ? list.map(l => { const w = wayTo(g, l); return t(l.h && HOUSES_ON ? 'notary.deed_house' : 'notary.deed_plot', { w: l.x1 - l.x0, h: l.y1 - l.y0, d: Math.round(w.d), dir: t(`place.dir.${w.dir}`), name: g.lots.nameOf(g.lots.deedOf(l)) }); }) : [t('notary.no_deeds')]);
}
export async function openNotary(g) {
  if (busy || g.law?.jailed || !g.lots?.on) return false;
  if (!notaryOpen(g) && g.gamemode !== 'creative') { hud.toast(t('notary.closed')); Audio.error(); return false; }
  busy = true;
  try {
    const sell = !!g.homes?.sellable().length, opts = [[t('notary.buy'), buy], ...(sell ? [[t('notary.sell'), () => g.homes.offerSell(t('place.notary'))]] : []), ...(g.lots.barePlots().length ? [[t('notary.sell_plot'), sellPlot]] : []), [t('notary.deeds'), deeds], ...(g.loans ? [[t('loan.mine'), () => g.loans.desk(t('place.notary'))]] : [])];
    const pick = await hud.ask(t('place.notary'), t('notary.hello'), [...opts.map(o => o[0]), t('npc.nilo.not_now')]);
    if (opts[pick]) await opts[pick][1](g);
  } finally { busy = false; }
  return true;
}
// E on its desk (a desk of the village inside the office); null: as any other piece
export function notaryAction(g, o, pick) {
  if (!NOTARY_ON || g.scene !== g.world || !o.fixed || !inNotary(o.x, o.y)) return null;
  return { text: t('notary.desk'), run: () => { openNotary(g).catch(e => reportFault(e, 'Notary')); }, alt: pick };
}
