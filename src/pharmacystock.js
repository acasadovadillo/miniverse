// What the pharmacy counter has left for the player this week (medic.js; economy.js SHOPS.pharmacy): the counter is stocked each
// Monday, for you as for the neighbours (folkstate.js). The painkillers are the same boxes the neighbours buy: what they have
// taken by today is gone; the rest has a number a week of its own. What you bought is yours: game.combat.pharm, saved with
// the body, combat.js (an older save: nothing bought yet). Rosa's stall keeps a few of the same medicines, stocked the same
// day (ROSA; counted apart, as 'rosa:bandage').
import { pharmacyLeft, weekStart } from './folkstate.js';

const WEEK = { bandage: 12, disinfectant: 4, suture_kit: 3, splint: 3, antibiotic: 3 };   // (antibiotics: one course)
const ROSA = { bandage: 6, disinfectant: 2, suture_kit: 1, splint: 2, painkiller: 4, antibiotic: 3 };
const keyOf = (shop, id) => (shop === 'pharmacy' ? id : shop === 'rosa' && ROSA[id] ? `rosa:${id}` : null);
const count = v => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

// This week's record ({ w: its Monday, n: { item: bought } }), begun again each Monday
function record(g) {
  const C = g.combat, w = weekStart(g.days?.realDay ?? 0);
  if (!C) return null;
  if (C.pharm?.w !== w) C.pharm = { w, n: {} };
  return C.pharm;
}
// How many of id are left (Infinity: not counted, another shop's or another thing)
export function stockLeft(g, shop, id) {
  const key = keyOf(shop, id);
  if (!key) return Infinity;
  const all = shop === 'rosa' ? ROSA[id] : id === 'painkiller' ? pharmacyLeft(g.days?.realDay ?? 0) : WEEK[id];
  return all === undefined ? Infinity : Math.max(0, all - count(record(g)?.n[key]));
}
export function bought(g, shop, id, n) {
  const key = keyOf(shop, id), R = key ? record(g) : null;
  if (R) R.n[key] = count(R.n[key]) + n;
}
