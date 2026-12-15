// The village pharmacy (2026-12-15; behind ?medico=0, medic.js: none, Octavio sells only at his desk). A sited building of the
// village (world/village.js SITES.pharmacy, world/blueprints.js pharmacyBlueprint): shelves of jars (jar_shelf, anybody can build
// one) and a counter. Octavio goes over from his clinic on weekday afternoons and stands behind it (routines.js '@pharmacy'); the rest
// of its hours it is served by the counter itself, the money in the tin. What it sells is his counter's: economy.js SHOPS.pharmacy.
//   PHARMACY_HOURS; pharmacyOpen(g); octavioThere(g); openPharmacy(g) → opened; pharmacyAction(g, o, pick) (game.js) → an action or null
import { Audio } from './audio.js';
import { t } from './i18n.js';
import { hud } from './ui/hud.js';
import { MEDICO_ON } from './medic.js';
import { inPharmacy } from './world/village.js';
import { dayKind } from './routines.js';

export const PHARMACY_HOURS = { work: [[9, 14], [16, 19]], sat: [[10, 14]], sun: [] };   // (by the kind of day: routines.js)
export const octavioThere = g => !!g.neighbors?.people.some(n => n.id === 'octavio' && n.spot?.kind === 'pharmacy' && !n.path.length && !n.buried && inPharmacy(n.x, n.y));
export function pharmacyOpen(g) {
  const D = g.days, h = D?.hour ?? 12;
  return octavioThere(g) || (PHARMACY_HOURS[dayKind(D?.realDay ?? 0)] || []).some(([a, b]) => h >= a && h < b);
}
export function openPharmacy(g) {
  if (g.law?.jailed) return false;
  if (!pharmacyOpen(g) && g.gamemode !== 'creative') { hud.toast(t('pharmacy.closed')); Audio.error(); return false; }
  g.onShop?.('pharmacy');
  return true;
}
// E on its counter (a kitchen counter of the village inside the pharmacy); null: as any other piece
export function pharmacyAction(g, o, pick) {
  if (!MEDICO_ON || g.scene !== g.world || !o.fixed || !inPharmacy(o.x, o.y)) return null;
  return { text: t('pharmacy.counter'), run: () => openPharmacy(g), alt: pick };
}
