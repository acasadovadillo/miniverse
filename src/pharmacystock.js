// What the pharmacy counter has left for the player this week (medic.js; economy.js SHOPS.pharmacy): the counter is stocked each
// Monday, for you as for the neighbours (folkstate.js). The painkillers are the same boxes the neighbours buy: what they have
// taken by today is gone; the rest has a number a week of its own. What you bought is yours: game.combat.pharm, saved with
// the body, combat.js (an older save: nothing bought yet).
import { pharmacyLeft, weekStart } from './folkstate.js';

const WEEK = { bandage: 12, disinfectant: 4, suture_kit: 3, splint: 3, antibiotic: 3 };   // (antibiotics: one course)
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
  if (shop !== 'pharmacy') return Infinity;
  const all = id === 'painkiller' ? pharmacyLeft(g.days?.realDay ?? 0) : WEEK[id];
  return all === undefined ? Infinity : Math.max(0, all - count(record(g)?.n[id]));
}
export function bought(g, shop, id, n) {
  const R = shop === 'pharmacy' ? record(g) : null;
  if (R) R.n[id] = count(R.n[id]) + n;
}
